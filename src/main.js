import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { clock } from './materials.js';
import { envUniforms, envState } from './env-state.js';
import { CellPass } from './cellpass.js';
import { Water } from './water.js';
import { Bacterium } from './bacterium.js';
import { Neighbours } from './neighbours.js';
import { Player } from './player.js';
import { Metabolism } from './metabolism.js';
import { Feeding } from './feeding.js';
import { Hud } from './hud.js';
import { composeLook } from './lens.js';
import { ORGANELLE } from './palette.js';
import { DayNightSystem } from './daynight.js';
import { DewWorld, DEW_CATALOG } from './dew-world.js';
import { EvolutionSystem, FORMS } from './evolution.js';
import { EvolutionUI } from './evolution-ui.js';
import { Ecosystem, SPECIES_CATALOG } from './ecosystem.js';
import { CombatSystem } from './combat.js';
import { DiscoverySystem } from './discovery.js';
import { DiscoveryUI } from './discovery-ui.js';
import { GameAudio } from './game-audio.js';
import './style.css';

const params = new URLSearchParams(location.search);
const app = document.getElementById('app');
const iconUrl = `${import.meta.env.BASE_URL}brand/cell-icon.svg`;

// Lightweight first-launch intro check so intro.js (~270 KB) is lazy-loaded only when needed.
function shouldPlayIntro(searchParams) {
  if (searchParams.has('nointro')) return false;
  if (searchParams.has('intro')) return true;
  if (searchParams.has('frames') || searchParams.has('hour') || searchParams.has('unlockall')) return false;
  try {
    return localStorage.getItem('codon.intro.seen') !== '1';
  } catch {
    return false;
  }
}

// ----------------------------------------------------------------------------- Renderer & Software GPU Detection
const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance', antialias: false });
// Keep KHR_parallel_shader_compile non-blocking unless ?shaderdebug is explicitly requested;
// synchronous getProgramInfoLog flushes serialize D3D11/FXC shader compilation onto 1 thread.
renderer.debug.checkShaderErrors = params.has('shaderdebug');
const gl = renderer.getContext();
const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
const gpuRendererName = String(
  (debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : null) ||
    gl.getParameter(gl.RENDERER) ||
    '',
);
const isSoftwareGpu = /swiftshader|llvmpipe|mesa|software|microsoft basic|lavapipe/i.test(gpuRendererName);

const nativeDpr = () => Math.max(1, window.devicePixelRatio || 1);
let appliedDpr = isSoftwareGpu ? 1.0 : Math.min(nativeDpr(), 1.5);
renderer.setPixelRatio(appliedDpr);
renderer.setSize(innerWidth, innerHeight);
renderer.info.autoReset = false;
app.appendChild(renderer.domElement);

let tabWasHidden = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) tabWasHidden = true;
});

let contextLostBanner = null;
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  renderer.setAnimationLoop(null);
  if (!contextLostBanner) {
    contextLostBanner = document.createElement('div');
    contextLostBanner.style.cssText =
      'position:fixed;inset:0;z-index:999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(8,20,28,0.92);color:#eaf6f5;font:500 15px/1.5 var(--font);text-align:center;padding:24px;';
    contextLostBanner.innerHTML =
      '<div>Graphics connection was interrupted. Waiting for the display driver to recover…</div>' +
      '<button type="button" style="padding:8px 18px;border-radius:999px;border:1px solid rgba(76,224,192,0.5);background:rgba(16,34,46,0.95);color:#eaf6f5;font:600 13px/1 var(--font);cursor:pointer;">Reload page</button>';
    contextLostBanner.querySelector('button').addEventListener('click', () => location.reload());
    document.body.appendChild(contextLostBanner);
  }
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  if (contextLostBanner) {
    contextLostBanner.remove();
    contextLostBanner = null;
  }
  resize();
  timer.reset();
  renderer.setAnimationLoop(frame);
});

const labels = new CSS2DRenderer();
labels.setSize(innerWidth, innerHeight);
labels.domElement.className = 'labels';
app.appendChild(labels.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.02, 800);
camera.position.set(5.6, 1.8, 2.1);

// ----------------------------------------------------------------------------- Core World & Cell Pipeline
const water = new Water(scene);

// Every raymarched cell (hero + any intro cells) is drawn as one volume by CellPass, lit and
// fogged with the same live Day/Night environment uniforms as the water.
const cellPass = new CellPass(scene, camera);
cellPass.setColors({
  dna: ORGANELLE.dna,
  plasmid: ORGANELLE.plasmid,
  glycogen: ORGANELLE.glycogen,
  polyP: ORGANELLE.polyphosphate,
  receptor: ORGANELLE.receptor,
  vesicle: ORGANELLE.vesicle,
});

const hero = new Bacterium({ hero: true, seed: 42 });
hero.group.rotation.set(0, -0.35, 0);
scene.add(hero.group);
cellPass.add(hero);

const evolution = new EvolutionSystem({ params });
hero.applyEvolution(evolution.stats);

const dewWorld = new DewWorld(scene);
const ecosystem = new Ecosystem(scene, hero);
const neighbours = new Neighbours(scene, hero, camera, cellPass, { rods: 0, cocci: 0, ecosystem });

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = false;
controls.minDistance = 2.4;
controls.maxDistance = 18;
controls.minPolarAngle = 0.2;
controls.maxPolarAngle = Math.PI - 0.2;
controls.rotateSpeed = 0.6;
controls.target.set(0, 0, 0);

const player = new Player(hero, camera, controls);
player.inspect = params.has('inspect');
// ?keys=KeyW,KeyD holds keys from the start, for testing without a keyboard.
for (const k of (params.get('keys') || '').split(',').filter(Boolean)) player.keys.add(k);

const metabolism = new Metabolism(hero);
const feeding = new Feeding(scene, hero, metabolism, camera, { evolution });

// Lean post-processing pipeline: zero MSAA FBO resolves, depth texture for CellPass + WaterFront.
const size = new THREE.Vector2();
renderer.getDrawingBufferSize(size);
const target = new THREE.WebGLRenderTarget(size.x, size.y, {
  type: THREE.HalfFloatType,
  samples: 0,
  depthTexture: new THREE.DepthTexture(size.x, size.y),
});
const composer = new EffectComposer(renderer, target);
let composerDpr = renderer.getPixelRatio();
// scene -> cells -> water in front -> lightweight 2-mip bloom -> fused Neutral tone map + lens grade
const look = composeLook(composer, renderer, { scene, camera, cellPass, water });
const lens = look.lens;

// ----------------------------------------------------------------------------- Wave 1 Game Systems
const playIntro = shouldPlayIntro(params);
const dayNight = new DayNightSystem({ params, water, cellPass, lens, look });
const discovery = new DiscoverySystem({ catalogs: [SPECIES_CATALOG, DEW_CATALOG], evolution, renderer });
const combat = new CombatSystem(scene, { hero, metabolism, ecosystem, evolution, feeding, dewWorld, look, discovery });
const gameAudio = new GameAudio({ bindKey: false, enabled: !playIntro });
if (playIntro) gameAudio.enabled = false;

let intro = null;
let introHandedOff = false;
let modalOpen = false;

function syncModalPause() {
  modalOpen = Boolean(evolutionUI.isOpen() || discoveryUI.isOpen() || combat.state.dead);
  player.paused = modalOpen;
  if (!intro?.active) {
    controls.enabled = !modalOpen;
  }
}

const evolutionUI = new EvolutionUI(evolution, { audio: null, bindEsc: false, onToggle: syncModalPause });

// Dedicated wrapper for DiscoveryUI so reticle/Sensor+/toasts hide cleanly during the Intro.
const discoveryHost = document.createElement('div');
discoveryHost.id = 'discovery-host';
document.body.appendChild(discoveryHost);
const discoveryUI = new DiscoveryUI(discovery, {
  container: discoveryHost,
  evolution,
  audio: null,
  bindKeys: false,
  showCornerChip: false,
  onBeforeOpen: () => {
    if (evolutionUI.isOpen()) evolutionUI.close();
  },
  onToggleOpen: syncModalPause,
  onOpenTree: (nodeId) => {
    discoveryUI.close();
    if (nodeId) evolutionUI.selectNode(nodeId);
    evolutionUI.open();
  },
});

// ----------------------------------------------------------------------------- 5-Level Quality Governor & Tiers
const GOVERN_LEVELS = [
  { id: 'high', label: 'High', dpr: () => Math.min(nativeDpr(), 1.5), cellQ: 1.0, cellScale: 1.0, envQ: 1.0, tier: 'high' },
  { id: 'balanced', label: 'Balanced', dpr: () => Math.min(nativeDpr(), 1.25), cellQ: 0.8, cellScale: 0.85, envQ: 0.85, tier: 'balanced' },
  { id: 'eco', label: 'Eco', dpr: () => 1.0, cellQ: 0.65, cellScale: 0.7, envQ: 0.5, tier: 'eco' },
  { id: 'eco-low', label: 'Eco', dpr: () => 0.9, cellQ: 0.5, cellScale: 0.58, envQ: 0.4, tier: 'eco' },
  { id: 'potato', label: 'Potato', dpr: () => 0.75, cellQ: 0.4, cellScale: 0.48, envQ: 0.25, tier: 'potato' },
];
const TIER_TO_LEVEL = { high: 0, balanced: 1, eco: 2, potato: 4 };
const QUALITY_CYCLE = [null, 'high', 'balanced', 'eco', 'potato'];

const maxFrames = +params.get('frames') || Infinity;
const governor = { level: 0, ema: 1 / 60, wait: 0.6, cooldown: 0.6, manualTier: null };
let introDprCapped = playIntro && maxFrames === Infinity && !params.has('tier') && !params.has('govern');
const perf = {
  fps: 60,
  frameMs: 16.7,
  calls: 0,
  triangles: 0,
  tierLabel: 'Auto',
  manualTier: null,
  level: 0,
  isSoftwareGpu,
};

function syncComposerDepthTextures() {
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
    const dt = rt?.depthTexture;
    if (!dt) continue;
    const w = Math.max(1, Math.floor(rt.width));
    const h = Math.max(1, Math.floor(rt.height));
    if (dt.image?.width !== w || dt.image?.height !== h) {
      dt.dispose();
      rt.depthTexture = new THREE.DepthTexture(w, h);
      rt.dispose();
    }
  }
}

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(appliedDpr);
  renderer.setSize(innerWidth, innerHeight);
  if (Math.abs(composerDpr - appliedDpr) > 0.001) {
    composerDpr = appliedDpr;
    composer.setPixelRatio(appliedDpr);
  }
  composer.setSize(innerWidth, innerHeight);
  syncComposerDepthTextures();
  labels.setSize(innerWidth, innerHeight);
  renderer.getDrawingBufferSize(size);
  water.resize(size.y, camera.fov);
}

function applyLevel(level) {
  const idx = THREE.MathUtils.clamp(Math.round(level) || 0, 0, GOVERN_LEVELS.length - 1);
  const cfg = GOVERN_LEVELS[idx];
  governor.level = idx;
  perf.level = idx;
  perf.manualTier = governor.manualTier;
  perf.tierLabel = governor.manualTier ? cfg.label : 'Auto';

  // Apply Look tier first (toggles FastBloomPass cleanly), then set exact fine-grained budgets.
  look.setQualityTier(cfg.tier);
  envUniforms.uQuality.value = cfg.envQ;
  cellPass.quality = cfg.cellQ;

  const rawDpr = cfg.dpr();
  const targetDpr = introDprCapped && governor.manualTier === null ? Math.min(rawDpr, 1.25) : rawDpr;
  const dprChanged = Math.abs(targetDpr - appliedDpr) > 0.01;
  const scaleChanged = cellPass.resolutionScale !== cfg.cellScale;
  cellPass.resolutionScale = cfg.cellScale;

  if (dprChanged) {
    appliedDpr = targetDpr;
    resize();
  } else if (scaleChanged) {
    renderer.getDrawingBufferSize(size);
    cellPass.setSize(size.x, size.y);
  }
}

function setQualityTier(tier) {
  if (!tier || tier === 'auto') {
    governor.manualTier = null;
    governor.cooldown = governor.wait = 0.6;
    applyLevel(isSoftwareGpu ? 3 : governor.level);
    return;
  }
  const key = String(tier).toLowerCase();
  if (key in TIER_TO_LEVEL) {
    governor.manualTier = key;
    introDprCapped = false;
    applyLevel(TIER_TO_LEVEL[key]);
  }
}

function cycleQualityTier() {
  const curIdx = QUALITY_CYCLE.indexOf(governor.manualTier);
  const next = QUALITY_CYCLE[(curIdx + 1) % QUALITY_CYCLE.length];
  setQualityTier(next);
}

function govern(raw) {
  if (!(raw > 0) || document.hidden) return;
  if (tabWasHidden) {
    tabWasHidden = false;
    return; // skip the single large delta right after returning from a background tab
  }
  const sample = Math.min(raw, 0.25); // cap spikes so genuine slow frames still drive down-scaling
  governor.ema += (sample - governor.ema) * 0.16;
  perf.frameMs = governor.ema * 1000;
  perf.fps = 1 / Math.max(governor.ema, 1e-4);

  const inIntro = Boolean(intro?.active);
  if (governor.manualTier !== null || maxFrames < Infinity || modalOpen) return;
  if (inIntro && !intro.drawing) return; // don't govern during preroll or opaque dawn veil
  governor.cooldown = Math.max(0, governor.cooldown - sample);
  governor.wait = governor.cooldown;
  if (governor.cooldown > 0) return;

  // After steady gameplay settles post-intro, lift the 1.25x intro DPR cap if frame pacing is fast.
  if (!inIntro && introDprCapped) {
    introDprCapped = false;
    if (governor.ema < 1 / 52) {
      governor.cooldown = governor.wait = 2.0;
      applyLevel(governor.level);
      return;
    }
  }

  let next = governor.level;
  const dropThresh = inIntro ? 1 / 34 : 1 / 42;
  if (governor.ema > dropThresh && next < GOVERN_LEVELS.length - 1) next++;
  else if (!inIntro && governor.ema < 1 / 56 && next > 0) next--;
  if (next === governor.level) return;
  governor.cooldown = governor.wait = next > governor.level ? 1.0 : 3.5;
  applyLevel(next);
}

// Initial quality tier selection (?tier=..., ?govern=..., or auto-eco on software WebGL)
const rawTier = (params.get('tier') || '').toLowerCase();
if (rawTier && rawTier in TIER_TO_LEVEL) {
  governor.manualTier = rawTier;
  applyLevel(TIER_TO_LEVEL[rawTier]);
} else if (params.has('govern')) {
  const lvl = THREE.MathUtils.clamp(Math.round(+params.get('govern')) || 0, 0, GOVERN_LEVELS.length - 1);
  governor.manualTier = GOVERN_LEVELS[lvl].id;
  applyLevel(lvl);
} else if (isSoftwareGpu && maxFrames === Infinity) {
  governor.manualTier = null;
  applyLevel(3); // Boot briskly in eco-low on software renderers
} else {
  applyLevel(0);
}

addEventListener('resize', resize);
resize();

// ----------------------------------------------------------------------------- HUD & Action Callbacks
const FORM_ORDER = FORMS.map((f) => f.id);
function cycleForm() {
  if (!evolution.stats.canShapeShift) return;
  const idx = FORM_ORDER.indexOf(evolution.state.form);
  const next = FORM_ORDER[(idx + 1) % FORM_ORDER.length];
  evolution.setForm(next);
}

const hud = new Hud(scene, hero, iconUrl, {
  metabolism,
  feeding,
  callbacks: {
    onOpenTree(nodeId = null) {
      if (intro?.active) return;
      if (discoveryUI.isOpen()) discoveryUI.close();
      if (nodeId) {
        evolutionUI.selectNode(nodeId);
        evolutionUI.open();
      } else {
        evolutionUI.toggle();
      }
    },
    onOpenCodex(catalogId = null) {
      if (intro?.active) return;
      if (evolutionUI.isOpen()) evolutionUI.close();
      if (catalogId) discoveryUI.open(catalogId);
      else discoveryUI.toggle();
    },
    onCycleQuality() {
      cycleQualityTier();
    },
    onToggleMute() {
      gameAudio.toggleMute();
    },
    onSetHour(hour) {
      dayNight.setHour(hour);
    },
    onSetLiveClock() {
      dayNight.setLive(true);
    },
    onTriggerWeapon() {
      if (!modalOpen && !intro?.active && !combat.state.dead) combat.fireWeapon();
    },
    onTriggerScan() {
      if (!modalOpen && !intro?.active && !combat.state.dead) discovery.triggerClickScan();
    },
    onTriggerDivide() {
      if (!intro?.active && !combat.state.dead && evolution.state.canDivide) evolution.divide();
    },
    onChooseEngulf(action) {
      if (!intro?.active && !combat.state.dead) combat.chooseEngulfAction(action);
    },
    onRespawn() {
      combat.respawn();
      syncModalPause();
    },
    onCycleForm() {
      if (!modalOpen && !intro?.active && !combat.state.dead) cycleForm();
    },
    onToggleInspect() {
      if (!modalOpen && !intro?.active) player.inspect = !player.inspect;
    },
  },
});
hud.placePlaque(camera, controls.target);

// ----------------------------------------------------------------------------- Cross-System Event Subscriptions
evolution.on('unlock', () => {
  hero.applyEvolution(evolution.stats);
  gameAudio.playEvolve();
});
evolution.on('form', () => {
  hero.applyEvolution(evolution.stats);
  gameAudio.playFormShift();
});
evolution.on('wall', () => {
  hero.applyEvolution(evolution.stats);
  gameAudio.playFormShift();
});
evolution.on('symbiont', () => {
  hero.applyEvolution(evolution.stats);
  gameAudio.playDiscover(true);
});
evolution.on('divide', () => {
  ecosystem.spawnSister(hero.group.position, evolution.stats);
  gameAudio.playDivide();
});

combat.on('weapon', (ev) => gameAudio.playWeapon(ev.kind || ev.weaponId));
combat.on('grapple', () => gameAudio.playWeapon('grapple'));
combat.on('engulf_seal', (ev) => {
  gameAudio.playEngulfSeal(Boolean(ev.clean));
  discovery.recordSequenced('endocytic_seal', { timePhase: envState.phase, evoStats: evolution.stats });
});
combat.on('engulf_digest', () => gameAudio.playDiscover(false));
combat.on('engulf_dissect', () => gameAudio.playDiscover(true));
combat.on('engulf_keep', () => gameAudio.playDiscover(true));
combat.on('hero_hit', (ev) => gameAudio.playHit(ev.strength ?? 0.65));
combat.on('lysis', () => gameAudio.playLysis());
combat.on('telegraph', () => gameAudio.playTelegraph());
combat.on('edna_pickup', () => gameAudio.playScanTick(0.85));
combat.on('sister_transfer', () => gameAudio.playDivide());
combat.on('hero_death', () => {
  gameAudio.playLysis();
  if (evolutionUI.isOpen()) evolutionUI.close();
  if (discoveryUI.isOpen()) discoveryUI.close();
  syncModalPause();
});
combat.on('respawn', () => {
  syncModalPause();
});

discovery.on('scan', () => gameAudio.playDiscover(false));
discovery.on('sequence', () => gameAudio.playDiscover(true));
discovery.on('photo', () => gameAudio.playDiscover(false));

// ----------------------------------------------------------------------------- Coordinated Keyboard Dispatch
addEventListener('keydown', (e) => {
  if (intro?.active) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

  switch (e.code) {
    case 'KeyM':
      gameAudio.toggleMute();
      return;
    case 'KeyT':
      e.preventDefault();
      if (discoveryUI.isOpen()) discoveryUI.close();
      evolutionUI.toggle();
      return;
    case 'KeyJ':
    case 'KeyK':
      e.preventDefault();
      if (evolutionUI.isOpen()) evolutionUI.close();
      discoveryUI.toggle();
      return;
    case 'Escape':
      if (evolutionUI.isOpen()) {
        e.preventDefault();
        evolutionUI.close();
      } else if (discoveryUI.isOpen()) {
        e.preventDefault();
        discoveryUI.close();
      } else if (combat.state.dead) {
        return; // Autopsy requires explicit Respawn (or Genome button)
      } else if (hud.closeTimePopover()) {
        e.preventDefault();
      }
      return;
    default:
      break;
  }

  if (modalOpen || combat.state.dead) return;

  switch (e.code) {
    case 'KeyX':
      combat.fireWeapon();
      return;
    case 'KeyG':
      combat.tryGrapple(evolution.stats);
      return;
    case 'KeyB':
      evolution.cycleWeapon();
      return;
    case 'KeyU':
      if (evolution.state.canDivide) evolution.divide();
      return;
    case 'Digit1':
      if (combat.state.choicePending) combat.chooseEngulfAction('digest');
      else if (evolution.stats.canShapeShift) evolution.setForm('rod');
      return;
    case 'Digit2':
      if (combat.state.choicePending) combat.chooseEngulfAction('dissect');
      else if (evolution.stats.canShapeShift) evolution.setForm('sphere');
      return;
    case 'Digit3':
      if (combat.state.choicePending) combat.chooseEngulfAction('keep');
      else if (evolution.stats.canShapeShift) evolution.setForm('sheet');
      return;
    case 'Digit4':
      if (!combat.state.choicePending && evolution.stats.canShapeShift) evolution.setForm('tendril');
      return;
    default:
      break;
  }
});

// ----------------------------------------------------------------------------- Automatic Ecological Phenomena Detection
let phenomenaWait = 0.4;
function checkPhenomena(dt, dayState, env) {
  phenomenaWait -= dt;
  if (phenomenaWait > 0) return;
  phenomenaWait = 0.45;

  const phase = dayState.phase;
  const stats = evolution.stats;

  // 1. Midday Solar UV focus
  if (combat.state.uvStress > 0.2 && !combat.state.inShade) {
    discovery.sight('solar_uv_focus', { timePhase: phase });
    if (combat.state.uvStress > 0.55) {
      discovery.recordSequenced('solar_uv_focus', { timePhase: phase, evoStats: stats });
    }
  }

  // 2. Nocturnal micro-anoxia
  if (dayState.night > 0.5 && env.oxygen < 0.25) {
    discovery.sight('nocturnal_anoxia', { timePhase: phase });
    if (env.oxygen < 0.14) {
      discovery.recordSequenced('nocturnal_anoxia', { timePhase: phase, evoStats: stats });
    }
  }

  // 3. Nocturnal Quorum Bioluminescence (own lux operon or glowing Vibrio colony nearby)
  if (dayState.night > 0.48) {
    if (stats.hasQuorumLux) {
      discovery.recordSequenced('quorum_bioluminescence', { timePhase: phase, evoStats: stats });
    } else {
      const hp = hero.group.position;
      const agents = ecosystem.agents;
      let nearestD2 = Infinity;
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (!a.alive || a.speciesId !== 'vibrio_lux') continue;
        const d2 = a.position.distanceToSquared(hp);
        if (d2 < nearestD2) nearestD2 = d2;
      }
      if (nearestD2 < 121) {
        discovery.sight('quorum_bioluminescence', { timePhase: phase });
        if (nearestD2 < 36) {
          discovery.recordSequenced('quorum_bioluminescence', { timePhase: phase, evoStats: stats });
        }
      }
    }
  }
}

// ----------------------------------------------------------------------------- Dew World Stage 3 Sequencing (All 9 Structures)
let dewSeqWait = 0.25;
let dewSeqAccum = 0;
const _dewDwell = Object.create(null);
const _dewNearNow = new Set();
const _dewSeqMeta = { timePhase: 'Morning', evoStats: evolution.stats };

function checkDewSequencing(dt, dayState) {
  dewSeqAccum += dt;
  dewSeqWait -= dt;
  if (dewSeqWait > 0) return;
  const step = dewSeqAccum;
  dewSeqAccum = 0;
  dewSeqWait = 0.25;

  const list = dewWorld.structures;
  if (!list || !list.length) return;
  const hp = hero.group.position;
  const px = hp.x;
  const py = hp.y;
  const pz = hp.z;

  _dewNearNow.clear();
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const cid = s.catalogId;
    if (!cid || _dewNearNow.has(cid)) continue;
    if ((discovery._records?.get?.(cid)?.stage ?? 0) >= 3) continue;

    const reach = s.radius + 2.4;
    const dx = px - s.position.x;
    const dy = py - s.position.y;
    const dz = pz - s.position.z;
    const maxCheck = reach + (s.halfHeight || 0);
    if (dx * dx + dy * dy + dz * dz > maxCheck * maxCheck) continue;

    let d2;
    if (s.halfHeight > 0 && !s._isPlate) {
      const ax = s.axis.x;
      const ay = s.axis.y;
      const az = s.axis.z;
      const proj = THREE.MathUtils.clamp(dx * ax + dy * ay + dz * az, -s.halfHeight, s.halfHeight);
      const vx = dx - ax * proj;
      const vy = dy - ay * proj;
      const vz = dz - az * proj;
      d2 = vx * vx + vy * vy + vz * vz;
    } else {
      d2 = dx * dx + dy * dy + dz * dz;
    }

    if (d2 <= reach * reach) {
      _dewNearNow.add(cid);
    }
  }

  for (const cid in _dewDwell) {
    if (!_dewNearNow.has(cid)) {
      _dewDwell[cid] = Math.max(0, _dewDwell[cid] - step * 0.5);
    }
  }
  _dewSeqMeta.timePhase = dayState.phase;
  _dewSeqMeta.evoStats = evolution.stats;
  for (const cid of _dewNearNow) {
    const next = (_dewDwell[cid] || 0) + step;
    _dewDwell[cid] = next;
    if (next >= 1.2) {
      _dewDwell[cid] = 0;
      discovery.recordSequenced(cid, _dewSeqMeta);
    }
  }
}

// ----------------------------------------------------------------------------- Pre-Allocated Frame Scratch Objects (Zero GC)
const _envSample = { light: 1, uv: 0, inShade: 0, oxygen: 1, tempC: 18, nutrients: 0 };
const _discoverableGroups = [null, null];
const _playerOpts = { evoStats: evolution.stats, dewWorld, combat };
const _metabOpts = { thrust: 0, oxygen: 1, light: 1, evoStats: evolution.stats };
const _feedOpts = { keys: player.keys, inspect: false, oxygen: 1, evoStats: evolution.stats, evolution, combat, ecosystem };
const _ecoOpts = { hero, player, feeding, dewWorld, dayState: envState, evolution, evoStats: evolution.stats, combat, camera };
const _combatOpts = { hero, player, metabolism, ecosystem, evolution, evoStats: evolution.stats, feeding, dewWorld, look, discovery, dayState: envState };
const _discOpts = { camera, heroPos: hero.group.position, discoverables: _discoverableGroups, scanning: false, evoStats: evolution.stats, timePhase: 'Morning' };
const _discUiOpts = { inspect: false, hidden: false };
const _audioOpts = { speed: 0, bursting: false, night: 0, scanning: false, scanProgress: 0 };
const _hudExtra = { dayNight, dayState: envState, evolution, combat, discovery, ecosystem, perf, audio: gameAudio };

// ----------------------------------------------------------------------------- Main Animation Loop
let frames = 0;
let gameAudioPrewarmed = false;
const timer = new THREE.Timer();
let t = 0;

function completeIntroHandoff() {
  if (introHandedOff) return;
  introHandedOff = true;
  gameAudio.enabled = true;
  if (!gameAudio.on) {
    const sharedCtx = intro?.audio?.getSharedContext?.();
    if (sharedCtx) {
      gameAudio.attachContext(sharedCtx, intro.audio);
    } else {
      intro?.audio?.releaseAmbience?.(1.2);
    }
  }
  dewWorld.group.visible = true;
  ecosystem.setVisible(true);
  if (combat.group) combat.group.visible = true;
  discoveryHost.style.display = '';
  hud.show(true, 0.8);
  dayNight.update(0);
  syncModalPause();
  // Reset governor after intro so any transition work never causes an immediate post-handoff tier drop.
  governor.ema = 1 / 60;
  governor.cooldown = 2.0;
  governor.wait = 2.0;
  perf.frameMs = 16.7;
  perf.fps = 60;
}

function frame(now) {
  timer.update(now);
  const raw = timer.getDelta();
  govern(raw);
  const real = maxFrames < Infinity ? 1 / 60 : Math.min(raw, 1 / 20);
  if (++frames >= maxFrames) renderer.setAnimationLoop(null);
  window.__frames = frames;

  // Seamless hand-off if the Intro finished between frames (e.g., via input or external call).
  if (intro && !intro.active && !introHandedOff) {
    completeIntroHandoff();
  }

  let opening = Boolean(intro?.active);
  const dt = opening ? real * intro.timeScale : modalOpen ? 0 : real * (player.inspect ? 0.25 : 1);
  t += dt;
  clock.uTime.value = t;
  if (lens.uniforms.uTime) lens.uniforms.uTime.value = t;

  if (opening) {
    intro.update(real);
    if (!intro.active && !introHandedOff) {
      completeIntroHandoff();
      opening = false;
    }
  }

  if (opening) {
    // Pre-warm GameAudio's procedural noise & Brownian water buffers on an idle tick during the
    // final MicroIntro glide (~2 s before handoff) so Frame 1 of gameplay stays stall-free.
    if (!gameAudioPrewarmed && intro.state === 'micro' && intro.micro?.glideAt != null && intro.audio?.on) {
      gameAudioPrewarmed = true;
      const warmAudio = () => {
        if (gameAudio.on) return;
        const sharedCtx = intro?.audio?.getSharedContext?.();
        if (sharedCtx) gameAudio.attachContext(sharedCtx, intro.audio);
      };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(warmAudio, { timeout: 200 });
      else setTimeout(warmAudio, 16);
    }
    if (!intro.inGarden) {
      neighbours.update(dt);
      water.update(camera, intro.focus ?? camera.position.distanceTo(hero.group.position));
      hud.update(real, camera, player, metabolism.state, feeding.state);
    }
  } else {
    const dayState = dayNight.update(real);
    const env = dayNight.sampleAt(hero.group.position, dewWorld, ecosystem, _envSample);

    if (!modalOpen) {
      const drive = player.update(dt, _playerOpts);
      _metabOpts.thrust = player.requested;
      _metabOpts.oxygen = env.oxygen;
      _metabOpts.light = env.light;
      metabolism.update(dt, _metabOpts);
      player.motorPower = metabolism.state.motorPower;
      hero.update(dt, drive);

      _feedOpts.inspect = player.inspect;
      _feedOpts.oxygen = env.oxygen;
      feeding.update(dt, _feedOpts);
      neighbours.update(dt);

      dewWorld.update(dt, hero.group.position, dayState);
      _ecoOpts.dayState = dayState;
      ecosystem.update(dt, _ecoOpts);
      _combatOpts.dayState = dayState;
      combat.update(dt, _combatOpts);

      player.follow(real);
      hud.zoom(real, camera, controls.target, player.inspect);
      controls.update();
      checkPhenomena(real, dayState, env);
      checkDewSequencing(real, dayState);
    }

    _discoverableGroups[0] = ecosystem.getDiscoverables();
    _discoverableGroups[1] = dewWorld.getDiscoverables();
    _discOpts.scanning = !modalOpen && player.keys.has('KeyV');
    _discOpts.timePhase = dayState.phase;
    const discState = discovery.update(modalOpen ? 0 : real, _discOpts);
    _discUiOpts.inspect = player.inspect;
    _discUiOpts.hidden = modalOpen;
    discoveryUI.update(discState, _discUiOpts);

    _audioOpts.speed = modalOpen ? 0 : player.speed;
    _audioOpts.bursting = !modalOpen && player.bursting;
    _audioOpts.night = dayState.night;
    _audioOpts.scanning = Boolean(discState.scanning);
    _audioOpts.scanProgress = discState.scanProgress || 0;
    gameAudio.update(real, _audioOpts);

    water.update(camera, camera.position.distanceTo(hero.group.position));
    hud.setNight(dayState.night);
    _hudExtra.dayState = dayState;
    hud.update(real, camera, player, metabolism.state, feeding.state, _hudExtra);
  }

  renderer.info.reset();
  composer.render();
  if (!opening) discovery.afterRender();
  perf.calls = renderer.info.render.calls;
  perf.triangles = renderer.info.render.triangles;
  if (!opening || !intro.inGarden) labels.render(scene, camera);
}

// Expose complete live API for console inspection, screenshots, and automated verification.
window.codon = {
  scene,
  camera,
  hero,
  player,
  controls,
  metabolism,
  feeding,
  cellPass,
  water,
  look,
  renderer,
  intro,
  governor,
  perf,
  dayNight,
  envState,
  dewWorld,
  ecosystem,
  neighbours,
  evolution,
  evolutionUI,
  combat,
  discovery,
  discoveryUI,
  gameAudio,
  hud,
  setQualityTier,
};

// Boot: lazy-load Intro only when first-launch or explicitly requested (?intro).
if (playIntro) {
  dewWorld.group.visible = false;
  ecosystem.setVisible(false);
  if (combat.group) combat.group.visible = false;
  discoveryHost.style.display = 'none';
  hud.show(false, 0);

  import('./intro.js')
    .then(({ Intro }) => {
      intro = new Intro({
        renderer,
        composer,
        look,
        scene,
        camera,
        controls,
        cellPass,
        water,
        hero,
        neighbours,
        player,
        hud,
        feeding,
        params,
        iconUrl,
      });
      window.codon.intro = intro;
      renderer.setAnimationLoop(frame);
    })
    .catch((err) => {
      console.warn('Intro failed to load; starting gameplay directly.', err);
      gameAudio.enabled = true;
      dewWorld.group.visible = true;
      ecosystem.setVisible(true);
      if (combat.group) combat.group.visible = true;
      discoveryHost.style.display = '';
      hud.show(true, 0);
      renderer.setAnimationLoop(frame);
    });
} else {
  // Kick off CellPass's compact shaders in parallel before Frame 1 so HeroInterior & HeroEnvelope
  // compile concurrently on background threads (KHR_parallel_shader_compile) instead of serially.
  for (const step of cellPass.warmUpSteps(renderer)) step();
  renderer.setAnimationLoop(frame);
}
