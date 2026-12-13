import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { clock } from './materials.js';
import { envUniforms, envState } from './env-state.js';
import { LivingPulse } from './pulse.js';
import { CellPass } from './cellpass.js';
import { Water } from './water.js';
import { Bacterium } from './bacterium.js';
import { Neighbours } from './neighbours.js';
import { Player } from './player.js';
import { Metabolism } from './metabolism.js';
import { Feeding } from './feeding.js';
import { Hud } from './hud.js';
import { composeLook, LOOK } from './lens.js';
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

const playMorning = params.has('morning') && !params.has('nointro');
const playIntro = !playMorning && shouldPlayIntro(params);
const playOpening = playMorning || playIntro;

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
      'position:fixed;inset:0;z-index:999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:rgba(6,13,19,0.92);color:#e6f0ee;font:300 14px/1.6 var(--font);letter-spacing:0.03em;text-align:center;padding:24px;';
    contextLostBanner.innerHTML =
      '<div style="max-width:340px;color:#e6f0ee;">Display connection interrupted.</div>' +
      '<button type="button" style="padding:8px 20px;border-radius:2px;border:1px solid rgba(214,236,232,0.34);background:rgba(8,17,24,0.88);color:#e6f0ee;font:400 12px/1 var(--font);letter-spacing:0.1em;text-transform:uppercase;cursor:pointer;">Reload</button>';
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

// ----------------------------------------------------------------------------- Shared Living Pulse & Core Pipeline
const livingPulse = new LivingPulse({ baseBpm: 54, syncEnv: true });
const water = new Water(scene);

// Every raymarched cell (hero + any intro cells) is drawn as one volume by CellPass, lit and
// fogged with the same live Day/Night & LivingPulse environment uniforms as the water.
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

// Lean post-processing pipeline: zero MSAA FBO resolves, depth texture for CellPass + WaterFront + Lens DoF.
const size = new THREE.Vector2();
renderer.getDrawingBufferSize(size);
const target = new THREE.WebGLRenderTarget(size.x, size.y, {
  type: THREE.HalfFloatType,
  samples: 0,
  depthTexture: new THREE.DepthTexture(size.x, size.y),
});
const composer = new EffectComposer(renderer, target);
let composerDpr = renderer.getPixelRatio();
// scene -> cells -> water in front -> lightweight 2-mip bloom -> fused Neutral tone map + DoF + lens grade
const look = composeLook(composer, renderer, { scene, camera, cellPass, water });
const lens = look.lens;

// ----------------------------------------------------------------------------- Game Systems & Musical Audio
const dayNight = new DayNightSystem({ params, water, cellPass, lens, look });
const discovery = new DiscoverySystem({ catalogs: [SPECIES_CATALOG, DEW_CATALOG], evolution, renderer });
const combat = new CombatSystem(scene, { hero, metabolism, ecosystem, evolution, feeding, dewWorld, look, discovery });
const gameAudio = new GameAudio({ bindKey: false, enabled: !playOpening });
if (playOpening) gameAudio.enabled = false;

let intro = null;
let lastIntroAudio = null;
let introHandedOff = false;
let introPreserveWorld = false;
let modalOpen = false;
let morningLoading = false;

function syncModalPause() {
  modalOpen = Boolean(evolutionUI.isOpen() || discoveryUI.isOpen() || combat.state.dead);
  player.paused = modalOpen;
  livingPulse.setModal(modalOpen);
  gameAudio.setModalDamp(modalOpen);
  if (!intro?.active) {
    controls.enabled = !modalOpen;
  }
}

const evolutionUI = new EvolutionUI(evolution, { audio: gameAudio, bindEsc: false, onToggle: syncModalPause });

// Dedicated wrapper for DiscoveryUI so reticle/tracker/toasts hide cleanly during the Intro.
const discoveryHost = document.createElement('div');
discoveryHost.id = 'discovery-host';
document.body.appendChild(discoveryHost);
const discoveryUI = new DiscoveryUI(discovery, {
  container: discoveryHost,
  evolution,
  audio: gameAudio,
  bindKeys: false,
  showCornerChip: false,
  onPlayMorning: () => startFirstMorningReplay(),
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
  { id: 'potato', label: 'Minimal', dpr: () => 0.75, cellQ: 0.4, cellScale: 0.48, envQ: 0.25, tier: 'potato' },
];
const TIER_TO_LEVEL = { high: 0, balanced: 1, eco: 2, potato: 4, minimal: 4 };
const QUALITY_CYCLE = [null, 'high', 'balanced', 'eco', 'potato'];

const maxFrames = +params.get('frames') || Infinity;
const governor = { level: 0, ema: 1 / 60, wait: 0.6, cooldown: 0.6, manualTier: null };
let introDprCapped = playOpening && maxFrames === Infinity && !params.has('tier') && !params.has('govern');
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
    governor.manualTier = key === 'minimal' ? 'potato' : key;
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
  governor.manualTier = rawTier === 'minimal' ? 'potato' : rawTier;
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

// ----------------------------------------------------------------------------- Blended Aim Direction (Zero GC)
const _camFwd = new THREE.Vector3();
const _heroFwd = new THREE.Vector3();
const _aimDir = new THREE.Vector3(0, 0, 1);

function getAimDir(out = _aimDir) {
  camera.getWorldDirection(_camFwd);
  _heroFwd.set(0, 0, 1).applyQuaternion(hero.group.quaternion).normalize();
  const align = _camFwd.dot(_heroFwd);
  // Favor camera sightline strongly, gently blending hero heading when already facing forward.
  const heroWeight = align > 0.1 ? 0.28 * align : 0;
  out.copy(_camFwd).multiplyScalar(1 - heroWeight).addScaledVector(_heroFwd, heroWeight);
  if (out.lengthSq() < 1e-5) out.copy(_camFwd);
  else out.normalize();
  return out;
}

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
      hud.wakeDock(1.6);
    },
    onOpenCodex(catalogId = null) {
      if (intro?.active) return;
      if (evolutionUI.isOpen()) evolutionUI.close();
      if (catalogId) discoveryUI.open(catalogId);
      else discoveryUI.toggle();
      hud.wakeDock(1.6);
    },
    onCycleQuality() {
      cycleQualityTier();
    },
    onSetQualityTier(tier) {
      setQualityTier(tier);
    },
    onToggleMute() {
      const nextMuted = gameAudio.toggleMute();
      intro?.audio?.setMuted?.(nextMuted);
    },
    onSetHour(hour) {
      dayNight.setHour(hour);
      combat.resetTransientStress();
    },
    onSetLiveClock() {
      dayNight.setLive(true);
      combat.resetTransientStress();
    },
    onSetDropCycle(enabled) {
      dayNight.setDropCycle(enabled);
      combat.resetTransientStress();
    },
    onTriggerWeapon() {
      if (!modalOpen && !intro?.active && !combat.state.dead) {
        combat.fireWeapon(getAimDir());
      }
    },
    onTriggerScan() {
      if (!modalOpen && !intro?.active && !combat.state.dead) {
        discovery.triggerClickScan();
      }
    },
    onTriggerDivide() {
      if (!intro?.active && !combat.state.dead && evolution.state.canDivide) {
        evolution.divide();
      }
    },
    onChooseEngulf(action) {
      if (!intro?.active && !combat.state.dead) {
        combat.chooseEngulfAction(action);
      }
    },
    onRespawn() {
      combat.respawn();
      syncModalPause();
    },
    onCycleForm() {
      if (!modalOpen && !intro?.active && !combat.state.dead) cycleForm();
    },
    onToggleInspect() {
      if (!modalOpen && !intro?.active) {
        player.inspect = !player.inspect;
        hud.wakeDock(1.4);
      }
    },
  },
});
// Keep plaque positioned API-compatibly while remaining hidden until Shot 8 emerges organically.
hud.placePlaque(camera, controls.target);

// ----------------------------------------------------------------------------- Cross-System Musical & Pulse Subscriptions
const _camRight = new THREE.Vector3();
const _toTelegraph = new THREE.Vector3();

player.onTumble = () => {
  gameAudio.playTumble(false);
};

feeding.setOnEvent((type, payload) => {
  if (type === 'engulf_start') {
    gameAudio.playFoodEngulf('start', payload?.kind || 'protein');
  } else if (type === 'engulf_seal') {
    const isClean = Boolean(payload?.clean);
    gameAudio.playFoodEngulf('seal', payload?.kind || 'protein', isClean);
    livingPulse.trigger(isClean ? 'engulf_seal' : 'food_seal');
  } else if (type === 'monomer') {
    gameAudio.playFoodEngulf('monomer', payload?.foodKind || payload?.kind || 'protein');
  }
});

evolution.on('unlock', () => {
  hero.applyEvolution(evolution.stats);
  gameAudio.playEvolve();
  livingPulse.trigger('evolve');
  hud.wakeDock(1.8);
});
evolution.on('form', () => {
  hero.applyEvolution(evolution.stats);
  gameAudio.playFormShift(evolution.state.form);
  hud.wakeDock(1.6);
});
evolution.on('wall', () => {
  hero.applyEvolution(evolution.stats);
  gameAudio.playFormShift('wall');
  hud.wakeDock(1.6);
});
evolution.on('weapon', () => {
  gameAudio.playUiTick('select');
  hud.wakeDock(1.6);
});
evolution.on('symbiont', () => {
  hero.applyEvolution(evolution.stats);
  hud.wakeDock(1.8);
});
evolution.on('divide', () => {
  ecosystem.spawnSister(hero.group.position, evolution.stats);
  gameAudio.playDivide();
  livingPulse.trigger('divide');
  hud.wakeDock(1.8);
});
evolution.on('blocked', () => {
  gameAudio.playUiTick('hover');
});

combat.on('weapon', (ev) => {
  gameAudio.playWeapon(ev.kind || ev.weaponId);
  hud.wakeDock(1.4);
});
combat.on('grapple', () => {
  gameAudio.playWeapon('grapple');
});
combat.on('engulf_start', () => {
  gameAudio.playFoodEngulf('start', 'protein');
});
combat.on('seal_window', () => {
  gameAudio.playSealWindowReady();
});
combat.on('engulf_seal', (ev) => {
  gameAudio.playEngulfSeal(Boolean(ev.clean));
  livingPulse.trigger('engulf_seal');
  discovery.recordSequenced('endocytic_seal', { timePhase: envState.phase, evoStats: evolution.stats });
});
combat.on('engulf_digest', () => gameAudio.playEngulfResolve('digest'));
combat.on('engulf_dissect', () => {
  gameAudio.playEngulfResolve('dissect');
  livingPulse.trigger('discover');
});
combat.on('engulf_keep', () => {
  gameAudio.playEngulfResolve('keep');
  livingPulse.trigger('evolve');
});
combat.on('hero_hit', (ev) => {
  gameAudio.playHit(ev.strength ?? 0.65);
  livingPulse.trigger('hero_hit');
});
combat.on('lysis', () => {
  gameAudio.playLysis();
  livingPulse.trigger('lysis');
});
combat.on('telegraph', (ev) => {
  let pan = 0;
  const pos = ev?.agent?.position;
  if (pos) {
    camera.updateMatrixWorld();
    _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    _toTelegraph.subVectors(pos, hero.group.position);
    const dist = Math.max(_toTelegraph.length(), 0.5);
    pan = THREE.MathUtils.clamp(_toTelegraph.dot(_camRight) / dist, -0.9, 0.9);
  }
  gameAudio.playTelegraph(pan);
});
combat.on('telegraph_broken', () => {
  gameAudio.playTumble(true);
  livingPulse.trigger('tumble_break');
});
combat.on('edna_pickup', () => gameAudio.playEdnaPickup());
combat.on('low_energy', () => {
  gameAudio.playUiTick('hover');
  hud.wakeDock(1.2);
});
combat.on('need_pili', () => {
  gameAudio.playUiTick('hover');
  hud.wakeDock(1.2);
});
combat.on('sister_transfer', () => {
  gameAudio.playDivide();
  livingPulse.trigger('divide');
  livingPulse.triggerBlink(0.62, 1.5);
});
combat.on('hero_death', () => {
  gameAudio.playLysis();
  livingPulse.trigger('hero_hit');
  livingPulse.triggerBlink(0.85, 1.2);
  if (evolutionUI.isOpen()) evolutionUI.close();
  if (discoveryUI.isOpen()) discoveryUI.close();
  syncModalPause();
});
combat.on('respawn', () => {
  syncModalPause();
});

discovery.on('sight', () => gameAudio.playSight());
discovery.on('scan', () => {
  gameAudio.playDiscover(false);
  livingPulse.trigger('discover');
  hud.wakeDock(1.8);
});
discovery.on('sequence', () => {
  gameAudio.playDiscover(true);
  livingPulse.trigger('discover');
  hud.wakeDock(1.8);
});
discovery.on('photo', () => gameAudio.playUiTick('select'));

// ----------------------------------------------------------------------------- Smart Context Action (R / Enter)
let smartEngulfHeld = false;
let smartActionConsumedR = false;
let prevFoodSealWindow = false;
const _feedKeys = {
  has(code) {
    if (code === 'KeyR') {
      return (player.keys.has('KeyR') && !smartActionConsumedR) || smartEngulfHeld;
    }
    return player.keys.has(code);
  },
};
const _smartAnchor = new THREE.Vector3();
const _smartPrompt = { key: 'R', label: '', anchor: _smartAnchor, sealWindow: 0 };

function handleSmartContextPress(code) {
  // Priority 1: Engulf food clump or weakened/edible live organism (supports hold-release Clean Seal).
  const hasEngulfAction = Boolean(
    feeding.state.prompt ||
      combat.state.engulfTarget ||
      feeding.state.engulfing ||
      combat.state.engulfActive,
  );
  if (hasEngulfAction) {
    smartEngulfHeld = true;
    smartActionConsumedR = false;
    // Direct organism engulf fallback if feeding has no food prompt active yet.
    if (!feeding.state.prompt && combat.state.engulfTarget && !combat.state.engulfActive) {
      combat.tryEngulfOrganism(evolution.stats, { holdSeal: true });
    }
    return true;
  }

  // Priority 2: Toggle or latch Type IV Pili Grapple (live prey or dew structure ahead).
  // (Cell division stays dedicated cleanly to U so R never accidentally divides mid-grapple.)
  const aim = getAimDir();
  if (combat.state.grappleActive || combat.getGrapplePreview(evolution.stats, aim)) {
    if (code === 'KeyR') smartActionConsumedR = true;
    combat.tryGrapple(evolution.stats, aim);
    return true;
  }

  // Priority 3: Tap-to-lock Optical Scan on specimen currently in the optical reticle.
  if (discovery._updateResult?.lockedTarget?.active) {
    if (code === 'KeyR') smartActionConsumedR = true;
    discovery.triggerClickScan();
    return true;
  }

  return false;
}

function updateSmartActionIndicator() {
  const sealWindow = Math.max(feeding.state.sealWindow || 0, combat.state.sealWindow || 0);
  _hudExtra.sealWindow = sealWindow;

  if (modalOpen || combat.state.dead || player.inspect) {
    hud.setSmartActionPrompt(null);
    return;
  }

  // Active Clean Seal window (food or live organism): drive brass-gold contraction ring directly on the pocket.
  if (sealWindow > 0.05) {
    const orgPos = combat.state.sealWindow > 0.05 ? combat.state.engulfActive?.agent?.position : null;
    if (orgPos) {
      _smartAnchor.copy(orgPos);
      _smartPrompt.anchor = _smartAnchor;
    } else if (feeding.vesicleTag?.visible) {
      _smartPrompt.anchor = feeding.vesicleTag;
    } else if (feeding.state.promptAnchor) {
      _smartPrompt.anchor = feeding.state.promptAnchor;
    } else {
      _smartPrompt.anchor = hero.group;
    }
    _smartPrompt.key = 'R';
    _smartPrompt.label = 'engulf';
    _smartPrompt.sealWindow = sealWindow;
    hud.setSmartActionPrompt(_smartPrompt);
    return;
  }

  // Priority 1 (Engulf) lets Hud fall back directly to feeding.state.prompt / promptAnchor.
  if (feeding.state.prompt || combat.state.engulfTarget) {
    hud.setSmartActionPrompt(null);
    return;
  }

  // Priority 2 (Grapple preview): show a delicate diegetic ring on the grappleable target ahead.
  if (!combat.state.grappleActive) {
    const preview = combat.getGrapplePreview(evolution.stats, getAimDir());
    if (preview && preview.point) {
      _smartAnchor.copy(preview.point);
      _smartPrompt.key = 'R';
      _smartPrompt.label = 'grapple';
      _smartPrompt.anchor = _smartAnchor;
      _smartPrompt.sealWindow = 0;
      hud.setSmartActionPrompt(_smartPrompt);
      return;
    }
  }
  hud.setSmartActionPrompt(null);
}

// ----------------------------------------------------------------------------- Coordinated Keyboard Dispatch
// Capture-phase authoritative Escape stack so Hud's probe listener never races with exiting Tab Inspect,
// and Escape on <input type="range"> (clock slider) cleanly closes & blurs the Time/Optics popover.
addEventListener(
  'keydown',
  (e) => {
    if (e.code !== 'Escape' || intro?.active) return;
    const tag = e.target?.tagName;
    const isRange = tag === 'INPUT' && e.target?.type === 'range';
    if (!isRange && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

    if (evolutionUI.isOpen()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      evolutionUI.close();
    } else if (discoveryUI.isOpen()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      discoveryUI.close();
    } else if (combat.state.dead) {
      return; // Autopsy uses Enter / Space (Continue) or T (Genome)
    } else if (hud.closeTimePopover()) {
      // Handles both Time/Optics popover (blurring range slider) AND unpinning a locked Probe organelle.
      if (isRange) e.target?.blur?.();
      e.preventDefault();
      e.stopImmediatePropagation();
    } else if (player.inspect) {
      e.preventDefault();
      e.stopImmediatePropagation();
      player.inspect = false;
    }
  },
  true,
);

addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

  // Global mute toggle works seamlessly during both live play and opening / First Morning replay.
  if (e.code === 'KeyM') {
    const nextMuted = gameAudio.toggleMute();
    intro?.audio?.setMuted?.(nextMuted);
    return;
  }

  if (intro?.active) return;

  switch (e.code) {
    case 'KeyT':
      e.preventDefault();
      if (discoveryUI.isOpen()) discoveryUI.close();
      evolutionUI.toggle();
      hud.wakeDock(1.8);
      return;
    case 'KeyJ':
    case 'KeyK':
      e.preventDefault();
      if (evolutionUI.isOpen()) evolutionUI.close();
      discoveryUI.toggle();
      hud.wakeDock(1.8);
      return;
    default:
      break;
  }

  // Mouseless keyboard respawn on Lysis Autopsy veil (Continue · Enter / Space).
  if (combat.state.dead && !evolutionUI.isOpen() && !discoveryUI.isOpen()) {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      combat.respawn();
      syncModalPause();
    }
    return;
  }

  if (modalOpen || combat.state.dead || player.inspect) return;

  switch (e.code) {
    case 'KeyR':
    case 'Enter':
      if (e.code === 'Enter') e.preventDefault();
      handleSmartContextPress(e.code);
      return;
    case 'KeyV':
      discovery.triggerClickScan();
      return;
    case 'KeyX':
      combat.fireWeapon(getAimDir());
      return;
    case 'KeyG':
      combat.tryGrapple(evolution.stats, getAimDir());
      return;
    case 'KeyB':
      evolution.cycleWeapon();
      hud.wakeDock(1.6);
      return;
    case 'KeyU':
      if (evolution.state.canDivide) evolution.divide();
      return;
    case 'Digit1':
      if (combat.state.choiceModalActive) combat.chooseEngulfAction('digest');
      else if (evolution.stats.canShapeShift) evolution.setForm('rod');
      return;
    case 'Digit2':
      if (combat.state.choiceModalActive) {
        if (combat.state.choicePending?.canDissect) combat.chooseEngulfAction('dissect');
      } else if (evolution.stats.canShapeShift) {
        evolution.setForm('sphere');
      }
      return;
    case 'Digit3':
      if (combat.state.choiceModalActive) {
        if (combat.state.choicePending?.canKeep) combat.chooseEngulfAction('keep');
      } else if (evolution.stats.canShapeShift) {
        evolution.setForm('sheet');
      }
      return;
    case 'Digit4':
      if (!combat.state.choiceModalActive && evolution.stats.canShapeShift) evolution.setForm('tendril');
      return;
    default:
      break;
  }
});

addEventListener('keyup', (e) => {
  if (e.code === 'KeyR' || e.code === 'Enter') {
    if (smartEngulfHeld || e.code === 'KeyR') {
      combat.releaseEngulfSeal();
    }
    smartEngulfHeld = false;
    if (e.code === 'KeyR') smartActionConsumedR = false;
  }
});

addEventListener('blur', () => {
  smartEngulfHeld = false;
  smartActionConsumedR = false;
});

// ----------------------------------------------------------------------------- Ecological Telemetry (Zero GC)
const _ecoTelemetry = { threat: 0, biolum: 0 };
function sampleEcosystemTelemetry(dayState) {
  let threat = 0;
  let biolum = 0;
  const hp = hero.group.position;
  const agents = ecosystem.agents;

  if (evolution.stats.hasQuorumLux && dayState.night > 0.35) {
    biolum = 0.85 * dayState.night;
  }

  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (!a.alive || a.engulfed || a.isSister) continue;
    const d2 = a.position.distanceToSquared(hp);
    if (a.species.threat > 0 && d2 < 225) {
      const dist = Math.sqrt(d2);
      let tVal = THREE.MathUtils.clamp((13 - dist) / 10, 0, 1) * a.species.threat;
      if (a.telegraph > 0) tVal = Math.max(tVal, 0.72 + 0.28 * Math.min(1, a.telegraph));
      else if (a.targetHero) tVal = Math.max(tVal, 0.55);
      if (tVal > threat) threat = tVal;
    }
    if (dayState.night > 0.35 && a.speciesId === 'vibrio_lux' && d2 < 256) {
      const glow = THREE.MathUtils.clamp((16 - Math.sqrt(d2)) / 12, 0, 1) * (a.flockGlow ?? 0.5) * dayState.night;
      if (glow > biolum) biolum = glow;
    }
  }

  _ecoTelemetry.threat = THREE.MathUtils.clamp(threat, 0, 1);
  _ecoTelemetry.biolum = THREE.MathUtils.clamp(biolum, 0, 1);
  return _ecoTelemetry;
}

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

// ----------------------------------------------------------------------------- Shot 8, Watcher Rhythm & Post-Intro World Emergence
const WORLD_REVEAL_DUR = 1.8;
let worldReveal = 1; // 0..1 smooth misty depth emergence after intro handoff (1 immediately on ?nointro/?frames)
const _revealDir = new THREE.Vector3();
const _baseFogDensity = LOOK.cellEnvironment.fogDensity;

const shot8 = {
  shown: false,
  swimSec: 0,
  initialGlucose: metabolism.ledger.made.glucose,
  firstBlinkTimer: -1,
  ambientBlinkTimer: 82 + Math.random() * 28,
};

function stepWorldReveal(real) {
  if (worldReveal >= 1) return;
  worldReveal = Math.min(1, worldReveal + real / WORLD_REVEAL_DUR);
  const inv = 1 - worldReveal;
  const easeOut = inv * inv * inv; // cubic ease-out into resting place
  dewWorld.group.position.copy(_revealDir).multiplyScalar(24 * easeOut);
  ecosystem.group.position.copy(_revealDir).multiplyScalar(18 * easeOut);
  const fogD = _baseFogDensity + 0.036 * easeOut;
  water.setFogDensity(fogD);
  cellPass.setEnvironment({ fogDensity: fogD });
  if (worldReveal >= 1) {
    dewWorld.group.position.set(0, 0, 0);
    ecosystem.group.position.set(0, 0, 0);
    water.setFogDensity(_baseFogDensity);
    cellPass.setEnvironment({ fogDensity: _baseFogDensity });
  }
}

function stepShot8AndWatcher(real, dayState) {
  if (maxFrames < Infinity || modalOpen || combat.state.dead) return;

  // Shot 8 ("First Play"): pure etched wordmark emerges 9 µm ahead after first meaningful act.
  if (!shot8.shown) {
    if (player.speed > 0.35) shot8.swimSec += real;
    const ateGlucose = metabolism.ledger.made.glucose > shot8.initialGlucose;
    if (shot8.swimSec >= 2.5 || ateGlucose) {
      shot8.shown = true;
      hud.showShot8Title(hero, camera);
      shot8.firstBlinkTimer = 12.0;
    }
    return;
  }

  // First Blink: 12 s after Shot 8, the child's shadow sweeps gently overhead across the meniscus.
  if (shot8.firstBlinkTimer > 0) {
    shot8.firstBlinkTimer -= real;
    if (shot8.firstBlinkTimer <= 0) {
      shot8.firstBlinkTimer = -1;
      livingPulse.triggerBlink(0.52, 3.2);
      shot8.ambientBlinkTimer = 75 + Math.random() * 35;
    }
    return;
  }

  // Daylight ambient watcher rhythm: every 75–110 s during sunlit hours, a quiet shadow pass drifts overhead.
  if (dayState.night < 0.45) {
    shot8.ambientBlinkTimer -= real;
    if (shot8.ambientBlinkTimer <= 0) {
      livingPulse.triggerBlink(0.42, 4.0);
      shot8.ambientBlinkTimer = 75 + Math.random() * 35;
    }
  }
}

// ----------------------------------------------------------------------------- Pre-Allocated Frame Scratch Objects (Zero GC)
const _envSample = { light: 1, uv: 0, inShade: 0, oxygen: 1, tempC: 18, nutrients: 0 };
const _discoverableGroups = [null, null];
const _playerOpts = { evoStats: evolution.stats, dewWorld, ecosystem, combat };
const _metabOpts = { thrust: 0, oxygen: 1, light: 1, evoStats: evolution.stats };
const _feedOpts = { keys: _feedKeys, inspect: false, oxygen: 1, evoStats: evolution.stats, evolution, combat, ecosystem };
const _ecoOpts = { hero, player, feeding, dewWorld, dayState: envState, evolution, evoStats: evolution.stats, combat, camera };
const _combatOpts = { hero, player, metabolism, ecosystem, evolution, evoStats: evolution.stats, feeding, dewWorld, look, discovery, dayState: envState };
const _discOpts = { camera, heroPos: hero.group.position, discoverables: _discoverableGroups, scanning: false, evoStats: evolution.stats, timePhase: 'Morning' };
const _discUiOpts = { inspect: false, hidden: false };
const _pulseInputs = {
  hour: 10,
  night: 0,
  pmfFraction: 0.75,
  atp: 0.7,
  atpPerSec: 0,
  oxygen: 1,
  speed: 0,
  bursting: false,
  scanning: false,
  uvStress: 0,
  inShade: false,
  threat: 0,
  integrityFrac: 1,
  biolum: 0,
  modalOpen: false,
  inspect: false,
  choiceSlow: false,
  disableTimeDip: false,
};
const _audioOpts = {
  speed: 0,
  bursting: false,
  night: 0,
  hour: 10,
  scanning: false,
  scanProgress: 0,
  pulse: livingPulse.state,
  oxygen: 1,
  metabMode: 'respiration',
  uvStress: 0,
  inShade: false,
  threat: 0,
  wonder: 0.5,
  biolum: 0,
  inspect: false,
  modalOpen: false,
};
const _hudExtra = { dayNight, dayState: envState, evolution, combat, discovery, ecosystem, perf, audio: gameAudio, pulse: livingPulse.state, sealWindow: 0 };
const _modalIdleDrive = { thrust: 0, bundle: 0.55, omega: 4.2 };

// ----------------------------------------------------------------------------- Intro & First Morning Lifecycle
let frames = 0;
let gameAudioPrewarmed = false;
const timer = new THREE.Timer();
let t = 0;

function hideGameplayForOpening() {
  dewWorld.group.visible = false;
  ecosystem.setVisible(false);
  if (combat.group) combat.group.visible = false;
  discoveryHost.style.display = 'none';
  hud.show(false, 0);
  look.setDofEnabled(false);
}

function completeIntroHandoff({ preserveWorld = introPreserveWorld } = {}) {
  if (introHandedOff) return;
  introHandedOff = true;
  introPreserveWorld = false;
  prevFoodSealWindow = false;

  if (intro?.audio) lastIntroAudio = intro.audio;

  // Carry any held swim/orbit keys cleanly across the opening-to-gameplay seam (zero stall).
  const heldKeys = intro?.getHeldKeys?.() || intro?.keys;
  if (heldKeys) player.seedHeldKeys?.(heldKeys);

  // Seamless shared-context audio handoff: zero ambience dropout across the crossing/glide.
  gameAudio.enabled = true;
  if (!gameAudio.on) {
    const sharedCtx = intro?.audio?.getSharedContext?.();
    if (sharedCtx) {
      gameAudio.attachContext(sharedCtx, intro.audio, { deferHandoff: true });
    }
  }
  if (gameAudio.on) {
    if (gameAudio.master && !gameAudio.muted) {
      const now = gameAudio.now;
      gameAudio.master.gain.setTargetAtTime(0.82, now, 0.35);
    }
    if (intro?.audio && gameAudio._introAudio !== intro.audio) {
      intro.audio.retire?.(1.4);
    }
    gameAudio.activateHandoff(1.8);
  } else {
    intro?.audio?.releaseAmbience?.(1.4);
  }

  // Smoothly crossfade from Intro Morning (9.5h) into live clock unless returning to preserved world or pinned ?hour.
  if (!preserveWorld && !params.has('hour') && maxFrames === Infinity) {
    dayNight.transitionFrom(9.5, 3.5);
  } else {
    dayNight.update(0);
  }

  // Smooth 1.8 s misty depth emergence on fresh intro handoff; instant visibility on replay/headless.
  if (!preserveWorld && maxFrames === Infinity) {
    camera.getWorldDirection(_revealDir);
    ecosystem.scatter(camera);
    worldReveal = 0;
    dewWorld.group.position.copy(_revealDir).multiplyScalar(24);
    ecosystem.group.position.copy(_revealDir).multiplyScalar(18);
    water.setFogDensity(_baseFogDensity + 0.036);
    cellPass.setEnvironment({ fogDensity: _baseFogDensity + 0.036 });
  } else {
    worldReveal = 1;
    dewWorld.group.position.set(0, 0, 0);
    ecosystem.group.position.set(0, 0, 0);
  }

  dewWorld.group.visible = true;
  ecosystem.setVisible(true);
  if (combat.group) combat.group.visible = true;
  discoveryHost.style.display = '';
  look.setDofEnabled(true);
  hud.show(true, 0.8);
  syncModalPause();

  // Reset governor after opening so transition work never triggers an immediate post-handoff tier drop.
  governor.ema = 1 / 60;
  governor.cooldown = 2.0;
  governor.wait = 2.0;
  perf.frameMs = 16.7;
  perf.fps = 60;
}

// Mid-game Codex replay of The First Morning (preserves live camera, hero, and world pose cleanly).
function startFirstMorningReplay() {
  if (intro?.active || morningLoading) return;
  morningLoading = true;
  if (evolutionUI.isOpen()) evolutionUI.close();
  if (discoveryUI.isOpen()) discoveryUI.close();
  hud.closePopovers();
  player.inspect = false;
  syncModalPause();

  introHandedOff = false;
  introPreserveWorld = true;
  gameAudioPrewarmed = false;

  // Softly fade live gameplay audio down while The First Morning plays its own dawn score.
  gameAudio.enabled = false;
  if (gameAudio.on && gameAudio.master) {
    gameAudio.master.gain.setTargetAtTime(0, gameAudio.now, 0.22);
  }
  hideGameplayForOpening();

  import('./morning.js')
    .then(({ playFirstMorning }) => {
      morningLoading = false;
      intro = playFirstMorning({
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
        preroll: false,
        autoDive: false,
        replay: true,
        preserveWorld: true,
        audio: lastIntroAudio,
        onFinish: () => completeIntroHandoff({ preserveWorld: true }),
      });
      intro.audio?.setMuted?.(gameAudio.muted);
      window.codon.intro = intro;
    })
    .catch((err) => {
      morningLoading = false;
      console.warn('First Morning failed to load; returning to drop.', err);
      completeIntroHandoff({ preserveWorld: true });
    });
}

// ----------------------------------------------------------------------------- Main Animation Loop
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
  if (opening) {
    const dtOpening = real * intro.timeScale;
    t += dtOpening;
    clock.uTime.value = t;
    if (lens.uniforms.uTime) lens.uniforms.uTime.value = t;

    intro.update(real);
    if (!intro.active && !introHandedOff) {
      completeIntroHandoff();
      opening = false;
    }
  }

  if (opening) {
    // Pre-warm GameAudio's procedural aquatic reverb & Brownian water buffers on an idle tick during
    // the final MicroIntro glide (~2 s before handoff) with deferHandoff so intro tide never drops out.
    if (!gameAudioPrewarmed && intro.state === 'micro' && intro.micro?.glideAt != null && intro.audio?.on) {
      gameAudioPrewarmed = true;
      const warmAudio = () => {
        if (gameAudio.on) return;
        const sharedCtx = intro?.audio?.getSharedContext?.();
        if (sharedCtx) gameAudio.attachContext(sharedCtx, intro.audio, { deferHandoff: true });
      };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(warmAudio, { timeout: 200 });
      else setTimeout(warmAudio, 16);
    }
    if (!intro.inGarden) {
      const dtMicro = real * intro.timeScale;
      neighbours.update(dtMicro);
      water.update(camera, intro.focus ?? camera.position.distanceTo(hero.group.position));
      hud.update(real, camera, player, metabolism.state, feeding.state);
    }
  } else {
    const dayState = dayNight.update(real);
    const env = dayNight.sampleAt(hero.group.position, dewWorld, ecosystem, _envSample);
    const ecoTel = sampleEcosystemTelemetry(dayState);
    const discResPrev = discovery._updateResult;

    // Step unified Living Pulse & viscous time-dilation envelope before world simulation.
    _pulseInputs.hour = dayState.hour;
    _pulseInputs.night = dayState.night;
    _pulseInputs.pmfFraction = metabolism.state.pmfFraction ?? 0.75;
    _pulseInputs.atp = metabolism.state.atp ?? 0.7;
    _pulseInputs.atpPerSec = metabolism.state.rates?.atpPerSec ?? 0;
    _pulseInputs.oxygen = env.oxygen;
    _pulseInputs.speed = modalOpen ? 0 : player.speed;
    _pulseInputs.bursting = !modalOpen && player.bursting;
    _pulseInputs.scanning = !modalOpen && Boolean(discResPrev?.scanning);
    _pulseInputs.uvStress = combat.state.uvStress ?? 0;
    _pulseInputs.inShade = Boolean(combat.state.inShade);
    _pulseInputs.threat = ecoTel.threat;
    _pulseInputs.integrityFrac = combat.state.integrity / Math.max(1, combat.state.maxIntegrity || 100);
    _pulseInputs.biolum = ecoTel.biolum;
    _pulseInputs.modalOpen = modalOpen;
    _pulseInputs.inspect = player.inspect;
    _pulseInputs.choiceSlow = Boolean(combat.state.choiceModalActive);
    _pulseInputs.disableTimeDip = maxFrames < Infinity;

    const pulseStep = livingPulse.update(real, _pulseInputs);
    const dt =
      maxFrames < Infinity
        ? (modalOpen ? 0 : real * (player.inspect ? 0.25 : 1))
        : pulseStep.simDt;

    t += dt;
    clock.uTime.value = t;
    if (lens.uniforms.uTime) lens.uniforms.uTime.value = t;

    stepWorldReveal(real);
    stepShot8AndWatcher(real, dayState);
    water.setShade(livingPulse.state.blink, livingPulse.state.blinkDir);

    if (!modalOpen) {
      _playerOpts.dewWorld = worldReveal >= 1 ? dewWorld : null;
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
      const foodSealNow = (feeding.state.sealWindow || 0) > 0.05;
      if (foodSealNow && !prevFoodSealWindow) gameAudio.playSealWindowReady();
      prevFoodSealWindow = foodSealNow;
      neighbours.update(dt);

      dewWorld.update(dt, hero.group.position, dayState);
      const worldSettled = worldReveal >= 0.95;
      _ecoOpts.dayState = dayState;
      _ecoOpts.combat = worldSettled ? combat : null;
      ecosystem.update(dt, _ecoOpts);
      if (!worldSettled) {
        // Hold predator hero-locks during the 1.8 s post-intro misty emergence.
        const agents = ecosystem.agents;
        for (let i = 0; i < agents.length; i++) {
          agents[i].targetHero = false;
          agents[i].telegraph = 0;
        }
      } else {
        _combatOpts.dayState = dayState;
        combat.update(dt, _combatOpts);
      }

      player.follow(real);
      hud.zoom(real, camera, controls.target, player.inspect);
      controls.update();
      if (worldSettled) {
        checkPhenomena(real, dayState, env);
        checkDewSequencing(real, dayState);
      }
    } else if (dt > 0) {
      // Serene 0.05× living suspension behind Genome/Codex optical glass (zero lethal combat ticks).
      hero.update(dt, _modalIdleDrive);
      dewWorld.update(dt, hero.group.position, dayState);
      neighbours.update(dt);
    }

    const discActive = !modalOpen && worldReveal >= 0.9;
    _discoverableGroups[0] = discActive ? ecosystem.getDiscoverables() : null;
    _discoverableGroups[1] = discActive ? dewWorld.getDiscoverables() : null;
    _discOpts.scanning = discActive && !player.inspect && player.keys.has('KeyV');
    _discOpts.timePhase = dayState.phase;
    const discState = discovery.update(discActive ? real : 0, _discOpts);
    _discUiOpts.inspect = player.inspect;
    _discUiOpts.hidden = modalOpen || player.inspect || worldReveal < 0.9;
    discoveryUI.update(discState, _discUiOpts);

    updateSmartActionIndicator();

    // Rich biological & musical telemetry into GameAudio
    gameAudio.setModalDamp(modalOpen);
    gameAudio.setInspect(player.inspect);
    _audioOpts.speed = modalOpen ? 0 : player.speed;
    _audioOpts.bursting = !modalOpen && player.bursting;
    _audioOpts.night = dayState.night;
    _audioOpts.hour = dayState.hour;
    _audioOpts.scanning = Boolean(discState.scanning);
    _audioOpts.scanProgress = discState.scanProgress || 0;
    _audioOpts.pulse = livingPulse.state;
    _audioOpts.oxygen = env.oxygen;
    _audioOpts.metabMode = metabolism.state.mode || 'respiration';
    _audioOpts.uvStress = combat.state.uvStress ?? 0;
    _audioOpts.inShade = Boolean(combat.state.inShade);
    _audioOpts.threat = ecoTel.threat;
    _audioOpts.wonder = livingPulse.state.wonder;
    _audioOpts.biolum = ecoTel.biolum;
    _audioOpts.inspect = player.inspect;
    _audioOpts.modalOpen = modalOpen;
    gameAudio.update(real, _audioOpts);

    // Sync water focus & Microscope Optical DoF depth/focus distance
    const focusDist = camera.position.distanceTo(hero.group.position);
    water.update(camera, focusDist);
    look.setDepthTexture(look.scenePass.depthTexture, camera.near, camera.far);
    look.setFocusDistance(focusDist, player.inspect ? 1.15 : 1.6);

    hud.setNight(dayState.night);
    _hudExtra.dayState = dayState;
    _hudExtra.pulse = livingPulse.state;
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
  livingPulse,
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
  playFirstMorning: startFirstMorningReplay,
};

// Boot: lazy-load Opening (?morning or first-launch / ?intro) only when requested.
if (playMorning) {
  hideGameplayForOpening();
  import('./morning.js')
    .then(({ playFirstMorning }) => {
      intro = playFirstMorning({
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
        preroll: maxFrames === Infinity,
        autoDive: false,
        replay: true,
        onFinish: () => completeIntroHandoff(),
      });
      intro.audio?.setMuted?.(gameAudio.muted);
      window.codon.intro = intro;
      renderer.setAnimationLoop(frame);
    })
    .catch((err) => {
      console.warn('First Morning failed to load; starting gameplay directly.', err);
      completeIntroHandoff({ preserveWorld: true });
      renderer.setAnimationLoop(frame);
    });
} else if (playIntro) {
  hideGameplayForOpening();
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
        onFinish: () => completeIntroHandoff(),
      });
      intro.audio?.setMuted?.(gameAudio.muted);
      window.codon.intro = intro;
      renderer.setAnimationLoop(frame);
    })
    .catch((err) => {
      console.warn('Intro failed to load; starting gameplay directly.', err);
      completeIntroHandoff({ preserveWorld: true });
      renderer.setAnimationLoop(frame);
    });
} else {
  // Kick off CellPass's compact shaders in parallel before Frame 1 so HeroInterior & HeroEnvelope
  // compile concurrently on background threads (KHR_parallel_shader_compile) instead of serially.
  for (const step of cellPass.warmUpSteps(renderer)) step();
  renderer.setAnimationLoop(frame);
}
