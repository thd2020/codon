// Headless automated test suite covering Codon's core game systems and performance budgets.
// Runs directly in Node (zero WebGL): node test/systems.test.mjs
import * as THREE from 'three';
import { envUniforms, envState } from '../src/env-state.js';
import {
  SUBDOMAINS,
  SUBDOMAIN_MAP,
  HONESTY_BADGES,
  FORMS,
  EVOLUTION_NODES,
  EVOLUTION_NODE_MAP,
  WEAPON_NODES,
  EvolutionSystem,
} from '../src/evolution.js';
import { DayNightSystem, getPhaseForHour, formatHour } from '../src/daynight.js';
import { sampleDayPalette, DAY_PALETTES } from '../src/lens.js';
import { DEW_CATALOG, DewWorld } from '../src/dew-world.js';
import { SPECIES_CATALOG, SISTER_SPECIES, SPECIES_MAP, SpatialHash, Ecosystem } from '../src/ecosystem.js';
import { CombatSystem, WEAPONS, AUTOPSY_HINTS } from '../src/combat.js';
import {
  DiscoverySystem,
  DISCOVERY_STAGES,
  BUILT_IN_PHENOMENA,
  WHERE_WE_CHEATED,
  generateSpecimenPlateSvg,
} from '../src/discovery.js';
import { Bacterium } from '../src/bacterium.js';
import { Feeding } from '../src/feeding.js';
import { Player } from '../src/player.js';
import { Metabolism } from '../src/metabolism.js';
import { setDent, dentShift } from '../src/materials.js';
import { IntroAudio } from '../src/audio.js';
import { GameAudio } from '../src/game-audio.js';
import { LivingPulse } from '../src/pulse.js';

let passed = 0;
let failed = 0;

const okLog = (name, detail) => {
  passed++;
  console.log(`ok   ${name}${detail !== undefined ? `: ${detail}` : ''}`);
};

const failLog = (name, detail) => {
  failed++;
  console.log(`FAIL ${name}${detail !== undefined ? `: ${detail}` : ''}`);
};

const check = (name, got, want, tol = 0) => {
  const ok = Number.isFinite(got) && Number.isFinite(want) && Math.abs(got - want) <= tol;
  const fmt = (v) => (tol > 0 && tol < 1e-3 ? +v.toPrecision(6) : +v.toFixed(3));
  if (ok) okLog(name, fmt(got));
  else failLog(name, `${Number.isFinite(got) ? fmt(got) : got} (want ${want}${tol ? ` ± ${tol}` : ''})`);
};

const between = (name, got, lo, hi) => {
  const ok = Number.isFinite(got) && got >= lo && got <= hi;
  if (ok) okLog(name, `${+got.toFixed(3)} (${lo}..${hi})`);
  else failLog(name, `${Number.isFinite(got) ? +got.toFixed(3) : got} (want ${lo}..${hi})`);
};

const assert = (name, cond, detail = '') => {
  if (cond) okLog(name, detail || undefined);
  else failLog(name, detail || 'assertion failed');
};

const section = (title) => console.log(`\n# ${title}`);

function geomTris(geo) {
  if (!geo) return 0;
  if (geo.index) return Math.round(geo.index.count / 3);
  const pos = geo.attributes?.position;
  return pos ? Math.round(pos.count / 3) : 0;
}

function countSceneStats(root, { includeHidden = false } = {}) {
  let drawCalls = 0;
  let triangles = 0;
  root.traverse((obj) => {
    if (!includeHidden && obj.visible === false) return;
    if (obj.isInstancedMesh) {
      if (obj.count > 0) {
        drawCalls++;
        triangles += geomTris(obj.geometry) * obj.count;
      }
    } else if (obj.isMesh) {
      drawCalls++;
      triangles += geomTris(obj.geometry);
    }
  });
  return { drawCalls, triangles };
}

function reindexEco(eco) {
  eco.spatialHash.clear();
  for (let i = 0; i < eco.agents.length; i++) {
    const a = eco.agents[i];
    if (a.alive && !a.engulfed) eco.spatialHash.insert(a);
  }
}

function makeCamera(pos = [0, 0, 6], target = [0, 0, 0]) {
  const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 120);
  cam.position.set(pos[0], pos[1], pos[2]);
  cam.lookAt(target[0], target[1], target[2]);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

// Measure cold boot of hero Bacterium & low-detail rod immediately before any other Bacterium caches geometries.
const heroColdT0 = performance.now();
const coldHero = new Bacterium({ hero: true, seed: 42 });
const heroColdMs = performance.now() - heroColdT0;
const lowDetailRod = new Bacterium({ hero: false, detail: 'low', seed: 7 });

// ============================================================================
// 1. Evolution Tree (EvolutionSystem)
// ============================================================================
section('1. Evolution Tree (EvolutionSystem)');
{
  const expectedSubdomains = ['movement', 'membrane', 'organelles', 'weapons', 'senses', 'defence'];
  assert(
    '6 subdomains present with expected IDs',
    SUBDOMAINS.length === 6 && expectedSubdomains.every((id) => Boolean(SUBDOMAIN_MAP[id])),
    SUBDOMAINS.map((s) => s.id).join(', '),
  );
  check('total unique evolution nodes', EVOLUTION_NODES.length, 48);
  check('node map unique size', Object.keys(EVOLUTION_NODE_MAP).length, 48);
  assert('4 morphological forms defined', FORMS.length === 4);
  assert('8 weapon nodes defined', WEAPON_NODES.length === 8);

  // Per-subdomain count, unique grid coords, valid Honesty Badges, non-empty date stamps, valid acyclic DAG
  let badMeta = 0;
  let badPrereq = 0;
  const subCounts = Object.fromEntries(expectedSubdomains.map((id) => [id, 0]));
  const coordSet = new Set();
  for (const n of EVOLUTION_NODES) {
    if (!SUBDOMAIN_MAP[n.subdomain]) badMeta++;
    else subCounts[n.subdomain]++;
    if (!HONESTY_BADGES[n.honesty]) badMeta++;
    if (typeof n.dateStamp !== 'string' || n.dateStamp.trim().length === 0) badMeta++;
    const coordKey = `${n.subdomain}:${n.tier}:${n.col}`;
    if (coordSet.has(coordKey)) badMeta++;
    coordSet.add(coordKey);
    for (const req of n.requires) {
      if (!EVOLUTION_NODE_MAP[req]) badPrereq++;
    }
  }
  assert(
    'every subdomain has 8 nodes',
    expectedSubdomains.every((id) => subCounts[id] === 8),
    JSON.stringify(subCounts),
  );
  check('metadata / Honesty Badge / dateStamp / coordinate errors', badMeta, 0);
  check('missing prerequisite references', badPrereq, 0);

  // Acyclic DAG verification via 3-color DFS
  const color = new Map(); // 0=unvisited, 1=visiting, 2=done
  let hasCycle = false;
  const dfs = (id) => {
    color.set(id, 1);
    const n = EVOLUTION_NODE_MAP[id];
    for (const req of n.requires) {
      const c = color.get(req) || 0;
      if (c === 1) hasCycle = true;
      else if (c === 0) dfs(req);
    }
    color.set(id, 2);
  };
  for (const n of EVOLUTION_NODES) if (!color.get(n.id)) dfs(n.id);
  assert('evolution prerequisite graph is acyclic DAG', !hasCycle && color.size === 48);

  // Prerequisite gating, DNA spending, Knowledge Gate 25% discount, zero-alloc stats identity
  const evo = new EvolutionSystem({ initialDna: 35 });
  const statsRef = evo.stats;
  const visualsRef = evo.stats.visuals;

  check('starting unlocked count', evo.state.unlockedCount, 6);
  assert('tier-2 node blocked before prerequisite', !evo.canUnlock('reverse_flick') && evo.getUnlockStatus('reverse_flick').status === 'locked');
  assert('unlock() refuses locked node', evo.unlock('reverse_flick') === false);

  // Unlock motor_array (cost 20)
  const unlockEvents = [];
  evo.on('unlock', (e) => unlockEvents.push(e));
  assert('unlock motor_array succeeds', evo.unlock('motor_array') === true);
  check('DNA after spending 20 on motor_array', evo.state.dna, 15);
  check('extraFlagella visual trait after motor_array', evo.stats.visuals.extraFlagella, 4);
  assert('insufficient DNA blocks reverse_flick (cost 35, have 15)', evo.getUnlockStatus('reverse_flick').status === 'insufficient_dna');
  assert('unlock event emitted', unlockEvents.length === 1 && unlockEvents[0].node.id === 'motor_array');

  // Knowledge Gate 25% discount via revealKnowledge & revealBySpecimen
  check('shape_program base cost', evo.getNodeCost('shape_program'), 25);
  const revOne = evo.revealKnowledge('shape_program');
  assert('revealKnowledge marks shape_program observed', revOne.length === 1 && evo.isObserved('shape_program'));
  check('shape_program 25% discounted cost', evo.getNodeCost('shape_program'), Math.round(25 * 0.75));

  const revCyano = evo.revealBySpecimen('cyanobacterium');
  assert('revealBySpecimen(cyanobacterium) reveals >= 3 nodes', revCyano.length >= 3 && evo.isObserved('thylakoid_centre') && evo.isObserved('keep_symbiont'));
  check('thylakoid_centre 25% discounted cost (60 -> 45)', evo.getNodeCost('thylakoid_centre'), 45);
  check('keep_symbiont 25% discounted cost (85 -> 64)', evo.getNodeCost('keep_symbiont'), 64);

  evo.addDna(4, 'generic'); // 15 + 4 = 19, exact discounted cost of shape_program
  assert('unlock discounted shape_program with exact discounted DNA', evo.unlock('shape_program') === true);
  check('DNA spent matches discounted cost', evo.state.dna, 0);

  // Forms 1–4 before and after shape_program
  const evoNoForms = new EvolutionSystem({ initialDna: 0 });
  assert('cannot shift to sphere before shape_program', !evoNoForms.canUseForm('sphere') && evoNoForms.setForm('sphere') === false);
  for (const formId of ['sphere', 'sheet', 'tendril', 'rod']) {
    assert(`form shift to ${formId} succeeds`, evo.setForm(formId) === true && evo.state.form === formId && evo.stats.form === formId);
  }
  evo.setForm('sphere');
  between('sphere armour bonus', evo.stats.armour, 0.25, 0.35);
  evo.setForm('sheet');
  check('sheet reachMul', evo.stats.reachMul, 1.3, 1e-3);
  check('sheet uptakeMul', evo.stats.uptakeMul, 1.25, 1e-3);
  evo.setForm('tendril');
  check('tendril reachMul', evo.stats.reachMul, 1.45, 1e-3);

  // rebuild_wall toggle locking Rod & disabling live engulfment then restoring cleanly
  evo.addDna(500, 'generic');
  for (const id of ['whole_cell_swallow', 'excess_membrane', 'hopanoid_stiffener', 'mscl_valves']) {
    assert(`unlock prerequisite ${id}`, evo.unlock(id) === true);
  }
  evo.setForm('sheet');
  assert('pre-wall: canEnvelopCells & canShapeShift true', evo.stats.canEnvelopCells && evo.stats.canShapeShift && evo.state.form === 'sheet');
  const proteomeBeforeWall = evo.state.proteomeUsed;
  assert('unlock rebuild_wall activates wall', evo.unlock('rebuild_wall') === true && evo.state.wallActive === true);
  assert('active wall locks form to rod & disables engulfment', evo.state.form === 'rod' && evo.stats.hasWall && !evo.stats.canEnvelopCells && !evo.stats.canShapeShift);
  assert('setForm blocked while wall active', evo.setForm('tendril') === false && evo.state.form === 'rod');
  check('active wall adds 12P proteome load', evo.state.proteomeUsed - proteomeBeforeWall, 12);

  assert('toggleWall(false) sheds wall cleanly', evo.toggleWall(false) === false && !evo.state.wallActive && !evo.stats.hasWall);
  assert('shedding wall restores engulfment & form shifting', evo.stats.canEnvelopCells && evo.stats.canShapeShift && evo.setForm('tendril') === true);
  check('shedding wall reclaims 12P proteome', evo.state.proteomeUsed, proteomeBeforeWall);
  assert('toggleWall(true) re-engages wall & snaps back to rod', evo.toggleWall(true) === true && evo.state.form === 'rod' && !evo.stats.canEnvelopCells);
  evo.toggleWall(false);

  // Weapon equip & cycle
  assert('no weapon equipped initially', evo.state.equippedWeapon === null);
  assert('unlock secreted_hydrolase auto-equips it', evo.unlock('secreted_hydrolase') === true && evo.state.equippedWeapon === 'secreted_hydrolase');
  assert('unlock t6ss_spear & colicin_cloud', evo.unlock('t6ss_spear') && evo.unlock('colicin_cloud'));
  check('unlocked weapon count', evo.getUnlockedWeapons().length, 3);
  assert('equipWeapon(t6ss_spear)', evo.equipWeapon('t6ss_spear') === true && evo.state.equippedWeapon === 't6ss_spear');
  const cyc1 = evo.cycleWeapon(1);
  const cyc2 = evo.cycleWeapon(1);
  const cyc3 = evo.cycleWeapon(1);
  assert('cycleWeapon cycles & wraps cleanly across all 3 weapons', cyc1 !== 't6ss_spear' && cyc2 !== cyc1 && cyc3 === 't6ss_spear');

  // Proteome budget, overcharm penalty, and ribosome_fleet cap expansion (100 -> 135)
  const evoProt = new EvolutionSystem({ initialDna: 2000 });
  check('baseline proteome cap', evoProt.state.proteomeCap, 100);
  assert('not overcharmed initially', !evoProt.state.overcharmed && evoProt.stats.proteomePenalty === 0);
  // Unlock high-proteome nodes (excluding ribosome_fleet) until proteomeUsed > 100
  const fillOrder = [
    'motor_array', 'shape_program', 'pili_grapple', 'reverse_flick', 'kink_swimming', 'gliding_motility', 'gas_vesicles',
    'storage_granules', 'atp_synthase_gear', 'proteorhodopsin', 'thylakoid_centre', 'carboxysome',
    'secreted_hydrolase', 't6ss_spear', 'tailocin_dart', 'flagellar_harpoon',
  ];
  for (const id of fillOrder) evoProt.unlock(id);
  between('overcharmed proteomeUsed > 100', evoProt.state.proteomeUsed, 101, 220);
  assert('overcharmed flag active', evoProt.state.overcharmed === true);
  between('overcharm proteomePenalty > 0 and <= 0.28', evoProt.stats.proteomePenalty, 0.001, 0.28);
  const penBeforeFleet = evoProt.stats.proteomePenalty;
  evoProt.unlock('carotenoid_shield');
  assert('unlock ribosome_fleet expands cap to 135', evoProt.unlock('ribosome_fleet') === true && evoProt.state.proteomeCap === 135);
  assert('ribosome_fleet reduces overcharm penalty', evoProt.stats.proteomePenalty < penBeforeFleet);

  // Endosymbiont addition (up to 3, 4th gives DNA dividend)
  const symEvo = new EvolutionSystem({ initialDna: 50 });
  const photo0 = symEvo.stats.photoRate;
  symEvo.addEndosymbiont('cyanobacterium');
  symEvo.addEndosymbiont('cyanobacterium');
  symEvo.addEndosymbiont('cyanobacterium');
  check('endosymbionts capped at 3', symEvo.state.endosymbionts.length, 3);
  assert('endosymbionts increase photoRate & visuals', symEvo.stats.photoRate > photo0 && symEvo.stats.visuals.endosymbionts === 3);
  const dnaBefore4th = symEvo.state.dna;
  symEvo.addEndosymbiont('cyanobacterium');
  check('4th endosymbiont stays at 3 & grants +20 DNA', symEvo.state.endosymbionts.length, 3);
  check('4th endosymbiont DNA dividend', symEvo.state.dna - dnaBefore4th, 20);

  // CRISPR adaptive resistance
  assert('CRISPR resistance 0 before unlock', evo.getCrisprResistance('lytic_phage') === 0 && evo.recordCrisprHit('lytic_phage') === 0);
  evo.addDna(200, 'generic');
  evo.unlock('restriction_mod');
  evo.unlock('crispr_memory');
  check('CRISPR hit 1 -> 0.20', evo.recordCrisprHit('lytic_phage'), 0.2, 1e-6);
  check('CRISPR hit 2 -> 0.40', evo.recordCrisprHit('lytic_phage'), 0.4, 1e-6);
  check('CRISPR hit 3 -> 0.60', evo.recordCrisprHit('lytic_phage'), 0.6, 1e-6);
  check('CRISPR hit 4 -> capped 0.70', evo.recordCrisprHit('lytic_phage'), 0.7, 1e-6);
  check('CRISPR hit 5 -> stays 0.70', evo.recordCrisprHit('lytic_phage'), 0.7, 1e-6);

  // Cell division (biomass 100 -> 15, generation++, +30 DNA)
  const divEvo = new EvolutionSystem({ initialDna: 10 });
  assert('divide() blocked below 100 biomass', divEvo.divide() === null && !divEvo.state.canDivide);
  divEvo.addBiomass(100);
  assert('canDivide true at 100 biomass', divEvo.state.biomass === 100 && divEvo.state.canDivide === true);
  const divPayload = divEvo.divide();
  assert('divide() succeeded', divPayload !== null);
  check('post-divide biomass reset to 15', divEvo.state.biomass, 15);
  check('post-divide generation incremented to 2', divEvo.state.generation, 2);
  check('post-divide DNA awarded (+30)', divEvo.state.dna, 40);
  assert('post-divide canDivide cleared', divEvo.state.canDivide === false);

  // Zero-alloc stats & visuals reference identity across all mutations + unlockAll
  evo.unlockAll({ silent: true });
  assert('zero-alloc stats object identity preserved', evo.stats === statsRef && evo.stats.visuals === visualsRef);
}

// ============================================================================
// 2. Real-Time 1:1 Day/Night Cycle (DayNightSystem & lens.js palettes)
// ============================================================================
section('2. Real-Time 1:1 Day/Night Cycle (DayNightSystem & lens.js)');
{
  // Default 1:1 live clock matches wall-clock Date() within 0.05 h
  const liveDN = new DayNightSystem();
  const nowDate = new Date();
  const wallHour =
    nowDate.getHours() +
    nowDate.getMinutes() / 60 +
    nowDate.getSeconds() / 3600 +
    nowDate.getMilliseconds() / 3600000;
  const rawDiff = Math.abs(envState.hour - wallHour);
  const circDiff = Math.min(rawDiff, 24 - rawDiff);
  assert('default liveClock === true & timeScale === 1', envState.liveClock === true && envState.timeScale === 1);
  between('default live clock matches Date() within 0.05 h', circDiff, 0, 0.05);

  // Deterministic ?hour= overrides across all phases & themes
  const cases = [
    { hour: 0, phase: 'Midnight', theme: 'night', minNight: 0.9, maxUv: 0.01, str: '00:00' },
    { hour: 6.2, phase: 'Dawn', theme: 'dusk', minNight: 0.05, maxUv: 0.35, str: '06:12' },
    { hour: 12.5, phase: 'Midday', theme: 'day', minNight: 0, maxUv: 1.0, minUv: 0.75, str: '12:30' },
    { hour: 18.5, phase: 'Dusk', theme: 'dusk', minNight: 0.1, maxUv: 0.3, str: '18:30' },
    { hour: 23.5, phase: 'Midnight', theme: 'night', minNight: 0.9, maxUv: 0.01, str: '23:30' },
  ];
  for (const c of cases) {
    const params = new URLSearchParams(`hour=${c.hour}`);
    const dn = new DayNightSystem({ params });
    assert(
      `?hour=${c.hour}: phase=${envState.phase} theme=${envState.theme} time=${dn.getTimeString()}`,
      envState.liveClock === false &&
        envState.timeScale === 0 &&
        envState.phase === c.phase &&
        envState.theme === c.theme &&
        dn.getTimeString() === c.str &&
        getPhaseForHour(c.hour) === c.phase &&
        formatHour(c.hour) === c.str,
    );
    assert(
      `?hour=${c.hour}: envUniforms synced (light=${envUniforms.uLight.value.toFixed(2)}, night=${envUniforms.uNight.value.toFixed(2)}, uv=${envUniforms.uUv.value.toFixed(2)})`,
      Math.abs(envUniforms.uLight.value - envState.light) < 1e-6 &&
        Math.abs(envUniforms.uNight.value - envState.night) < 1e-6 &&
        Math.abs(envUniforms.uUv.value - envState.uv) < 1e-6 &&
        envState.night >= c.minNight &&
        envState.uv <= c.maxUv &&
        (c.minUv === undefined || envState.uv >= c.minUv),
    );
  }

  // Accelerated timescale progression
  const fastDN = new DayNightSystem({ params: new URLSearchParams('hour=10&timescale=3600') });
  fastDN.update(1.5); // +1.5 simulated hours
  check('timescale=3600 advances 1.5s -> 11.5h', envState.hour, 11.5, 1e-4);

  // sampleDayPalette continuous 24h wrapping (0h === 24h, smooth across midnight seam, zero alloc)
  assert('DAY_PALETTES exposes all 6 optical keyframes', Object.keys(DAY_PALETTES).length === 6);
  const p0 = sampleDayPalette(0);
  const p24 = sampleDayPalette(24);
  const pNeg = sampleDayPalette(-0.001);
  const pPos = sampleDayPalette(0.001);
  const colorKeys = ['meniscus', 'sky', 'horizon', 'haze', 'deep', 'abyss', 'sun', 'film'];
  assert(
    'sampleDayPalette(0) exactly matches sampleDayPalette(24)',
    colorKeys.every((k) => p0[k] === p24[k]) &&
      Math.abs(p0.light - p24.light) < 1e-9 &&
      Math.abs(p0.night - p24.night) < 1e-9 &&
      Math.abs(p0.uv - p24.uv) < 1e-9 &&
      p0.sunDir.distanceTo(p24.sunDir) < 1e-9,
  );
  assert(
    'sampleDayPalette wraps continuously across 23.999h -> 0.001h',
    Math.abs(pNeg.light - pPos.light) < 0.01 &&
      Math.abs(pNeg.night - pPos.night) < 0.01 &&
      pNeg.sunDir.distanceTo(pPos.sunDir) < 0.01,
  );
  const reuseBuf = {};
  assert('sampleDayPalette reuses out buffer (zero alloc)', sampleDayPalette(13, reuseBuf) === reuseBuf);

  // Biological impact: Midday UV in open water vs DewWorld trichome lateral shade + O2 ecology
  const bioScene = new THREE.Scene();
  const bioDew = new DewWorld(bioScene, { seed: 2026 });
  const bioDN = new DayNightSystem({ params: new URLSearchParams('hour=12.8') });

  const openSample = bioDN.sampleAt(new THREE.Vector3(0, 0, 0), bioDew, null, {});
  between('midday open water UV > 0.7', openSample.uv, 0.71, 1.0);
  between('midday open water inShade < 0.1', openSample.inShade, 0, 0.1);

  const trichome = bioDew.structures.find((s) => s.catalogId === 'leaf_trichome');
  const shadedPos = trichome.position.clone().addScaledVector(envUniforms.uSunDir.value, -2.5);
  const shadeSample = bioDN.sampleAt(shadedPos, bioDew, null, {});
  between('midday trichome lateral shade drops UV < 0.25', shadeSample.uv, 0, 0.249);
  between('midday trichome lateral shade factor > 0.75', shadeSample.inShade, 0.75, 1.0);

  // Sunlit algae raises local O2 at midday (test at same y so meniscus gradient is identical)
  const algae = bioDew.structures.find((s) => s.catalogId === 'spirogyra_algae');
  const nearAlgae = algae.position.clone().add(new THREE.Vector3(algae.radius + 0.5, 0, 0));
  const farSameY = new THREE.Vector3(60, nearAlgae.y, 60);
  const algaeDay = bioDN.sampleAt(nearAlgae, bioDew, null, {});
  const emptyDay = bioDN.sampleAt(farSameY, bioDew, null, {});
  assert(
    `midday sunlit algae raises local O2 (${algaeDay.oxygen.toFixed(3)} > ${emptyDay.oxygen.toFixed(3)})`,
    algaeDay.oxygen > emptyDay.oxygen + 0.08,
  );

  // Nocturnal dense crowd lowers local O2 while air bubbles raise local O2
  bioDN.setHour(0.5); // midnight
  const crowdCenter = new THREE.Vector3(60, -6, 60);
  const uncrowdedNight = bioDN.sampleAt(crowdCenter, bioDew, { agents: [] }, {});
  const denseCrowd = {
    agents: Array.from({ length: 10 }, (_, idx) => ({
      speciesId: 'ecoli_rod',
      dead: false,
      position: crowdCenter.clone().add(new THREE.Vector3((idx % 3) * 0.6, 0, Math.floor(idx / 3) * 0.6)),
    })),
  };
  const crowdedNight = bioDN.sampleAt(crowdCenter, bioDew, denseCrowd, {});
  assert(
    `nocturnal dense crowd lowers local O2 (${crowdedNight.oxygen.toFixed(3)} < ${uncrowdedNight.oxygen.toFixed(3)})`,
    crowdedNight.oxygen < uncrowdedNight.oxygen - 0.35,
  );

  const bubble = bioDew.structures.find((s) => s.catalogId === 'air_bubble');
  const nearBubble = bubble.position.clone().add(new THREE.Vector3(bubble.radius + 0.4, 0, 0));
  const farBubbleY = new THREE.Vector3(60, nearBubble.y, 60);
  const bubbleAura = bioDew.sampleAura(nearBubble, {});
  between('nocturnal air bubble O2 aura > 0.20', bubbleAura.oxygen, 0.2, 0.55);
  // Compare with identical moderate crowd so neither reading saturates at 1.0
  const bubbleCrowd = {
    agents: Array.from({ length: 4 }, (_, idx) => ({
      speciesId: 'ecoli_rod',
      dead: false,
      position: nearBubble.clone().add(new THREE.Vector3(idx * 0.4, 0, 0)),
    })),
  };
  const openCrowd = {
    agents: Array.from({ length: 4 }, (_, idx) => ({
      speciesId: 'ecoli_rod',
      dead: false,
      position: farBubbleY.clone().add(new THREE.Vector3(idx * 0.4, 0, 0)),
    })),
  };
  const bubbleNight = bioDN.sampleAt(nearBubble, bioDew, bubbleCrowd, {});
  const openBubbleY = bioDN.sampleAt(farBubbleY, bioDew, openCrowd, {});
  assert(
    `nocturnal air bubble raises local O2 (${bubbleNight.oxygen.toFixed(3)} > ${openBubbleY.oxygen.toFixed(3)})`,
    bubbleNight.oxygen > openBubbleY.oxygen + 0.2,
  );

  bioDew.dispose();
}

// ============================================================================
// 3. Real-Life Dew Structures (DewWorld)
// ============================================================================
section('3. Real-Life Dew Structures (DewWorld)');
{
  check('DEW_CATALOG distinct structure count', new Set(DEW_CATALOG.map((c) => c.id)).size, 9);
  const scene = new THREE.Scene();
  const dew = new DewWorld(scene, { seed: 2026 });

  const meshStats = countSceneStats(dew.group);
  between('DewWorld draw calls (<= 10)', meshStats.drawCalls, 1, 10);
  check('DewWorld stats.drawCalls matches scene graph', dew.stats.drawCalls, meshStats.drawCalls);
  between('DewWorld total triangles (<= 75,000)', meshStats.triangles, 1000, 75000);
  check('DewWorld stats.totalTriangles matches scene graph', dew.stats.totalTriangles, meshStats.triangles);

  const placedTypes = new Set(dew.structures.map((s) => s.catalogId));
  check('all 9 DEW_CATALOG types instantiated in world', placedTypes.size, 9);

  // Clear 6 µm spawn radius around origin
  let minOriginDist = Infinity;
  for (const s of dew.structures) {
    const d = s.position.length() - s.radius;
    if (d < minOriginDist) minOriginDist = d;
  }
  between('clear >= 6 µm spawn radius around origin (edge dist)', minOriginDist, 5.99, 100);
  const push = new THREE.Vector3();
  assert('origin sphere (r=0.65) has no collision', dew.resolveCollision(new THREE.Vector3(0, 0, 0), 0.65, push) === false);

  // resolveCollision pushes overlapping sphere cleanly out of both spherical & capsule structures
  const pollen = dew.structures.find((s) => s.catalogId === 'pollen_grain');
  const overlapSphere = pollen.position.clone().add(new THREE.Vector3(pollen.radius * 0.5, 0, 0));
  const hitSphere = dew.resolveCollision(overlapSphere, 0.65, push);
  assert('resolveCollision detects sphere overlap & computes push-out', hitSphere === true && push.length() > 0.2);
  const pushedSphere = overlapSphere.clone().add(push);
  assert(
    'sphere pushed clear of pollen grain',
    pushedSphere.distanceTo(pollen.position) >= pollen.radius + 0.65 - 1e-3,
  );

  const trichome = dew.structures.find((s) => s.catalogId === 'leaf_trichome');
  const overlapCap = trichome.position.clone().add(new THREE.Vector3(trichome.radius * 0.4, 0, 0));
  const hitCap = dew.resolveCollision(overlapCap, 0.65); // in-place mode
  assert('resolveCollision in-place pushes sphere clear of trichome capsule', hitCap === true && overlapCap.distanceTo(trichome.position) > trichome.radius * 0.9);

  // isShaded detects trichome lateral shadow vs sunward clear spot
  const sunDir = new THREE.Vector3(0.15, 0.95, 0.27).normalize();
  const behindTrichome = trichome.position.clone().addScaledVector(sunDir, -3.0);
  const sunwardTrichome = trichome.position.clone().addScaledVector(sunDir, 3.0);
  between('isShaded behind trichome > 0.75', dew.isShaded(behindTrichome, sunDir), 0.75, 1.0);
  between('isShaded sunward of trichome < 0.1', dew.isShaded(sunwardTrichome, sunDir), 0, 0.1);

  // findNearestGrapple locates grappleable anchor ahead of player
  const fibre = dew.structures.find((s) => s.catalogId === 'cellulose_fibre');
  const testOrigin = fibre.position.clone().add(new THREE.Vector3(0, 0, 6.0));
  const toFibre = fibre.position.clone().sub(testOrigin).normalize();
  const anchor = dew.findNearestGrapple(testOrigin, toFibre, 14);
  assert(
    'findNearestGrapple locates grappleable structure ahead',
    anchor !== null && anchor.structure.grappleable === true && anchor.dist > 0 && anchor.dist <= 14,
    anchor ? `${anchor.catalogId} @ ${anchor.dist.toFixed(2)} µm` : 'null',
  );
  const anchor2 = dew.findNearestGrapple(testOrigin, toFibre, 14);
  assert('findNearestGrapple reuses result object (zero alloc)', anchor === anchor2);

  dew.update(1 / 30, new THREE.Vector3(0, 0, 0));
  dew.update(1 / 30, new THREE.Vector3(0, 0, 0));
  dew.dispose();
}

// ============================================================================
// 4. Diverse AI Ecosystem (Ecosystem)
// ============================================================================
section('4. Diverse AI Ecosystem (Ecosystem)');
{
  check('SPECIES_CATALOG wild species count', new Set(SPECIES_CATALOG.map((s) => s.id)).size, 10);
  assert('SISTER_SPECIES registered as hero_sister', SISTER_SPECIES.id === 'hero_sister' && SPECIES_MAP.get('hero_sister') === SISTER_SPECIES);
  check('SPECIES_MAP total (10 wild + hero_sister)', SPECIES_MAP.size, 11);

  // Standalone SpatialHash O(1) accuracy check vs brute force
  const hash = new SpatialHash(6);
  const pts = [];
  for (let i = 0; i < 180; i++) {
    const a = {
      id: i,
      alive: i % 11 !== 0, // include dead entries to verify filtering
      radius: 0.4 + (i % 4) * 0.2,
      position: new THREE.Vector3(
        ((i * 37) % 50) - 25,
        ((i * 53) % 30) - 15,
        ((i * 71) % 50) - 25,
      ),
    };
    pts.push(a);
    hash.insert(a);
  }
  const qPos = new THREE.Vector3(3.5, -2.1, 4.2);
  const qRad = 8.0;
  const hashOut = [];
  hash.queryRadius(qPos, qRad, hashOut);
  const bruteIds = new Set(
    pts
      .filter((a) => a.alive && a.position.distanceTo(qPos) <= qRad + a.radius)
      .map((a) => a.id),
  );
  const hashIds = new Set(hashOut.map((a) => a.id));
  assert(
    'SpatialHash queryRadius matches brute-force scan exactly',
    hashIds.size === bruteIds.size && [...bruteIds].every((id) => hashIds.has(id)),
    `${hashIds.size} matches`,
  );
  hash.clear();
  assert('SpatialHash clear() pools buckets & empties map', hash.buckets.size === 0 && hash._pool.length > 0);

  // Full Ecosystem draw calls, triangles, AI state coverage, day/night & sisters
  const scene = new THREE.Scene();
  const hero = new Bacterium({ hero: true, seed: 42 });
  const dew = new DewWorld(scene, { seed: 2026 });
  const eco = new Ecosystem(scene, hero, { seed: 2026 });

  const wildSpeciesSpawned = new Set(eco.agents.map((a) => a.speciesId));
  check('all 10 wild species spawned in Ecosystem', wildSpeciesSpawned.size, 10);
  between('initial wild population >= 40', eco.agents.length, 40, 60);

  // Check draw calls & triangle budgets (day and night with 4 sisters)
  const dayMeshStats = countSceneStats(eco.group);
  between('Ecosystem draw calls (<= 10)', dayMeshStats.drawCalls, 1, 10);
  between('Ecosystem daytime triangles (<= 60,000)', dayMeshStats.triangles, 2000, 60000);

  // Exercise multiple AI states deterministically across simulated frames
  const observedStates = new Set();
  const dn = new DayNightSystem({ params: new URLSearchParams('hour=12.8') });

  // Place a predator near hero to exercise STALK -> TELEGRAPH, and prey near predator for FLEE
  const bdello = eco.agents.find((a) => a.speciesId === 'bdellovibrio');
  const prey = eco.agents.find((a) => a.speciesId === 'ecoli_rod');
  const cyano = eco.agents.find((a) => a.speciesId === 'cyanobacterium');
  const vibrio = eco.agents.find((a) => a.speciesId === 'vibrio_lux');

  bdello.position.set(0, 0, 5.5);
  bdello.attackCooldown = 0;
  prey.position.set(0, 0, 7.2);

  // Spawn sister to also exercise ASSIST_KIN
  const sis1 = eco.spawnSister(new THREE.Vector3(1.5, 0, 2.0));
  assert('spawnSister creates living kin sister', sis1.isSister && eco.getSisterCount() === 1);

  for (let f = 0; f < 45; f++) {
    eco.update(1 / 30, { hero, dewWorld: dew, dayState: envState });
    for (let i = 0; i < eco.agents.length; i++) {
      if (eco.agents[i].alive) observedStates.add(eco.agents[i].state);
    }
  }
  assert(
    `multiple AI states exercised (${[...observedStates].join(', ')})`,
    observedStates.size >= 5 &&
      observedStates.has('FLOCK') &&
      observedStates.has('PHOTOTAXIS') &&
      observedStates.has('FLEE') &&
      observedStates.has('ASSIST_KIN'),
  );

  // Day vs night phototroph O2 delta & Vibrio bioluminescence response
  const cyanoDayO2 = eco.getLocalO2Delta(cyano.position, 1.0);
  const cyanoNightO2 = eco.getLocalO2Delta(cyano.position, 0.0);
  assert(
    `cyanobacterium daytime O2 delta > nighttime (${cyanoDayO2.toFixed(3)} vs ${cyanoNightO2.toFixed(3)})`,
    cyanoDayO2 > 0.1 && cyanoDayO2 > cyanoNightO2 + 0.12,
  );

  // Cluster all Vibrio together (clear of predators so none flee) to verify quorum glow jumps at night vs day
  for (let i = 0; i < eco.agents.length; i++) {
    const a = eco.agents[i];
    if (a.species.threat > 0.2) a.position.set(-22, 0, -22);
  }
  const vibrios = eco.agents.filter((a) => a.speciesId === 'vibrio_lux');
  for (let i = 0; i < vibrios.length; i++) {
    vibrios[i].position.set(16 + i * 0.7, 2, 16);
  }
  dn.setHour(12.5);
  eco.update(1 / 30, { hero, dewWorld: dew, dayState: envState });
  const vibrioDayGlow = vibrio.flockGlow;
  const dayHaloCount = eco.haloBatch.mesh.count;

  dn.setHour(0.5); // midnight
  eco.update(1 / 30, { hero, dewWorld: dew, dayState: envState });
  const vibrioNightGlow = vibrio.flockGlow;
  const nightHaloCount = eco.haloBatch.mesh.count;
  assert(
    `Vibrio nocturnal quorum glow > daytime (${vibrioNightGlow.toFixed(2)} vs ${vibrioDayGlow.toFixed(2)})`,
    vibrioNightGlow > vibrioDayGlow * 3 && nightHaloCount > dayHaloCount,
  );

  // Sister cap at 4 + consumeSister nearest selection & cleanup
  eco.spawnSister(new THREE.Vector3(10, 0, 0));
  eco.spawnSister(new THREE.Vector3(0.8, 0, 0.4)); // closest to hero at (0,0,0)
  eco.spawnSister(new THREE.Vector3(-8, 0, 0));
  eco.spawnSister(new THREE.Vector3(12, 0, 0)); // 5th attempt refreshes oldest, stays capped at 4
  check('live sister count capped at 4', eco.getSisterCount(), 4);

  eco.update(1 / 30, { hero, dewWorld: dew, dayState: envState });
  const nightMeshStats = countSceneStats(eco.group);
  between('Ecosystem night + 4 sisters triangles (<= 60,000)', nightMeshStats.triangles, 2000, 60000);

  const consumed = eco.consumeSister();
  assert('consumeSister returns position/quaternion and removes sister', consumed !== null && consumed.position.isVector3 && eco.getSisterCount() === 3);
  while (eco.getSisterCount() > 0) eco.consumeSister();
  assert('consumeSister returns null when 0 sisters remain', eco.consumeSister() === null && eco.getSisterCount() === 0);

  eco.dispose();
  dew.dispose();
}

// ============================================================================
// 5. Battle & Whole-Cell Endocytosis (CombatSystem & Feeding)
// ============================================================================
section('5. Battle & Whole-Cell Endocytosis (CombatSystem & Feeding)');
{
  const scene = new THREE.Scene();
  const cam = makeCamera([0, 0, 6], [0, 0, 0]);
  const hero = new Bacterium({ hero: true, seed: 42 });
  hero.group.position.set(0, 0, 0);
  hero.group.quaternion.identity(); // faces +Z
  hero.group.updateMatrixWorld(true);

  const met = new Metabolism(hero);
  const evo = new EvolutionSystem({ initialDna: 100 });
  evo.unlockAll({ silent: true }); // all weapons, pili, engulf, dissect, keep; wallActive stays false
  const dew = new DewWorld(scene, { seed: 2026 });
  const eco = new Ecosystem(scene, hero, { seed: 2026 });
  const feeding = new Feeding(scene, hero, met, cam, { evolution: evo });
  const disc = new DiscoverySystem({ catalogs: [SPECIES_CATALOG, DEW_CATALOG], evolution: evo, storageKey: 'codon.test.combat.codex' });
  disc.reset();
  const combat = new CombatSystem(scene, {
    hero,
    metabolism: met,
    ecosystem: eco,
    evolution: evo,
    feeding,
    dewWorld: dew,
    discovery: disc,
  });

  // Move all wild agents far away so each weapon/engulf test is isolated and deterministic
  for (let i = 0; i < eco.agents.length; i++) {
    eco.agents[i].position.set(28, (i % 5) * 2 - 4, -25);
  }
  reindexEco(eco);

  // Test all 6 weapons: T6SS, Colicin, Tailocin, Harpoon, Decoy, ROS
  const weaponTargets = [
    { id: 't6ss_spear', dist: 2.0, ranged: false, dealsDamage: true },
    { id: 'colicin_cloud', dist: 2.4, ranged: false, dealsDamage: true, spawnsCloud: true },
    { id: 'tailocin_dart', dist: 4.0, ranged: true, dealsDamage: true, slowsTarget: true },
    { id: 'flagellar_harpoon', dist: 8.0, ranged: true, dealsDamage: true, latchesGrapple: true },
    { id: 'vesicle_decoys', dist: 3.0, ranged: false, dealsDamage: false, spawnsDecoy: true },
    { id: 'ros_burst', dist: 2.6, ranged: false, dealsDamage: true, spawnsCloud: true },
  ];
  const dummy = eco.agents.find((a) => a.speciesId === 'tetrahymena'); // 135 HP tank for weapon checks
  for (const wt of weaponTargets) {
    evo.equipWeapon(wt.id);
    combat.state.weaponCooldown = 0;
    combat._endGrapple();
    // Top up energy & dummy integrity
    met.ledger.atp = met.ledger.maxAtp;
    met.ledger.protons = 320;
    dummy.alive = true;
    dummy.engulfed = false;
    dummy.integrity = dummy.maxIntegrity;
    dummy.pmf = 1.0;
    dummy.slowTimer = 0;
    dummy.position.set(0, 0, wt.dist);
    reindexEco(eco);

    const atp0 = met.ledger.atp;
    const h0 = met.ledger.protons;
    const fired = combat.fireWeapon();
    const spec = WEAPONS[wt.id];
    assert(`weapon ${wt.id} fires cleanly`, fired === true);
    check(`weapon ${wt.id} spends ATP`, atp0 - met.ledger.atp, spec.atpCost, 1e-6);
    if (spec.protonCost > 0) {
      check(`weapon ${wt.id} spends PMF protons`, h0 - met.ledger.protons, spec.protonCost, 1e-6);
    }

    if (wt.ranged) {
      for (let k = 0; k < 30; k++) {
        combat.update(0.02, { dayState: { uv: 0, light: 0.8 } });
        if (dummy.integrity < dummy.maxIntegrity) break;
      }
    }
    if (wt.dealsDamage) {
      assert(`weapon ${wt.id} damages rival cell (${dummy.integrity.toFixed(1)} < ${dummy.maxIntegrity})`, dummy.integrity < dummy.maxIntegrity);
    }
    if (wt.slowsTarget) {
      assert('tailocin_dart collapses rival PMF & applies slowTimer', dummy.slowTimer > 0 && dummy.pmf <= 0.25);
    }
    if (wt.latchesGrapple) {
      assert('flagellar_harpoon latches prey grapple', combat.state.grappleActive === true && combat.grapple.mode === 'prey');
      const dLatched = dummy.position.distanceTo(hero.group.position);
      for (let k = 0; k < 6; k++) combat.update(0.03, { dayState: { uv: 0, light: 0.8 } });
      assert('flagellar_harpoon reels latched prey closer', dummy.position.distanceTo(hero.group.position) < dLatched - 1.0);
      combat._endGrapple();
    }
    if (wt.spawnsDecoy) {
      assert('vesicle_decoys spawns decoy detectable by findNearestDecoy', combat.findNearestDecoy(hero.group.position, 10) !== null);
    }
    if (wt.spawnsCloud) {
      assert(`${wt.id} spawns hazard cloud detectable by findNearestHazard`, combat.findNearestHazard(hero.group.position, 8) !== null);
    }
  }
  dummy.position.set(28, 0, -25);

  // Low-energy refusal check
  combat.state.weaponCooldown = 0;
  met.ledger.atp = 0;
  assert('fireWeapon refuses when ATP depleted', combat.fireWeapon() === false);
  met.ledger.atp = met.ledger.maxAtp;

  // Lysis triggers feeding.spawnBurst + collectible eDNA motes
  const victim = eco.agents.find((a) => a.speciesId === 'ecoli_rod');
  victim.alive = true;
  victim.integrity = victim.maxIntegrity;
  victim.position.set(0, 0, 1.8);
  reindexEco(eco);

  const burstsBefore = feeding.burstPool.filter((f) => f.burstAlive).length;
  const ednaBefore = combat.particles.filter((p) => p.active && p.kind === 'edna').length;
  const killsBefore = combat.state.kills;
  const lysed = combat.damageAgent(victim, 999, { isHero: true, weaponId: 't6ss_spear' });
  const burstsAfter = feeding.burstPool.filter((f) => f.burstAlive).length;
  const ednaAfter = combat.particles.filter((p) => p.active && p.kind === 'edna').length;
  assert('lethal damage lyses rival cell', lysed === true && victim.alive === false && combat.state.kills === killsBefore + 1);
  assert('lysis triggers feeding.spawnBurst clumps', burstsAfter > burstsBefore, `${burstsBefore} -> ${burstsAfter}`);
  assert('lysis spawns collectible eDNA motes', ednaAfter > ednaBefore, `${ednaBefore} -> ${ednaAfter}`);

  // Collect eDNA motes by stepping combat near them
  const dnaBeforePickup = evo.state.dna;
  for (let k = 0; k < 60; k++) combat.update(0.05, { dayState: { uv: 0, light: 0.8 } });
  assert('hero collects drifted eDNA motes', combat.state.ednaCollected > 0 && evo.state.dna > dnaBeforePickup, `+${evo.state.dna - dnaBeforePickup} DNA`);

  // Whole-cell endocytosis: digest, dissect, keep (cyanobacterium), and auto-digest timeout
  const engulfToChoice = (agent) => {
    agent.alive = true;
    agent.engulfed = false;
    agent.integrity = agent.maxIntegrity;
    agent.position.set(0, 0, 1.35);
    reindexEco(eco);
    const started = combat.tryEngulfOrganism(evo.stats);
    if (!started) return false;
    for (let k = 0; k < 45 && !combat.state.choicePending; k++) {
      combat.update(0.05, { dayState: { uv: 0, light: 0.8 } });
    }
    return combat.state.choicePending !== null;
  };

  // (a) Digest
  const meal1 = eco.agents.find((a) => a.speciesId === 'methylobacterium');
  assert('tryEngulfOrganism progresses to choicePending (digest)', engulfToChoice(meal1));
  const bioBefore = evo.state.biomass;
  const dnaDigest0 = evo.state.dna;
  assert('chooseEngulfAction(digest) succeeds', combat.chooseEngulfAction('digest') === true);
  assert('digest clears choicePending & awards biomass + DNA', combat.state.choicePending === null && evo.state.biomass > bioBefore && evo.state.dna > dnaDigest0);

  // (b) Dissect (DNA + knowledge discount)
  const freshEvo = new EvolutionSystem({ initialDna: 0 });
  freshEvo.unlock('whole_cell_swallow', { free: true, silent: true });
  freshEvo.unlock('dissect_sequence', { free: true, silent: true });
  freshEvo.unlock('keep_symbiont', { free: true, silent: true });
  freshEvo.unlock('pili_grapple', { free: true, silent: true });
  combat.evolution = freshEvo;

  const meal2 = eco.agents.find((a) => a.speciesId === 'spirillum');
  assert('tryEngulfOrganism progresses to choicePending (dissect)', engulfToChoice(meal2) && combat.state.choicePending.canDissect === true);
  assert('kink_swimming not observed before dissect', !freshEvo.isObserved('kink_swimming'));
  assert('chooseEngulfAction(dissect) succeeds', combat.chooseEngulfAction('dissect') === true);
  assert(
    'dissect grants rich DNA & reveals knowledge discounts',
    freshEvo.state.dna >= Math.round(meal2.species.dnaReward * 2.5) && freshEvo.isObserved('kink_swimming'),
    `DNA=${freshEvo.state.dna}`,
  );

  // (c) Keep endosymbiont on cyanobacterium
  const meal3 = eco.agents.find((a) => a.speciesId === 'cyanobacterium');
  assert('tryEngulfOrganism on cyanobacterium enables canKeep', engulfToChoice(meal3) && combat.state.choicePending.canKeep === true);
  assert('chooseEngulfAction(keep) adds living endosymbiont', combat.chooseEngulfAction('keep') === true && freshEvo.state.endosymbionts.includes('cyanobacterium'));
  assert('endosymbiont boosts hero photoRate', freshEvo.stats.photoRate > 0);

  // (d) Auto-digest timeout (> 4.5 s)
  const meal4 = eco.agents.find((a) => a.speciesId === 'coccus_cluster');
  assert('tryEngulfOrganism progresses to choicePending (timeout)', engulfToChoice(meal4));
  combat.consumeEvents();
  for (let k = 0; k < 105; k++) combat.update(0.05, { dayState: { uv: 0, light: 0.8 } });
  const timeoutEvents = combat.consumeEvents();
  assert(
    'choicePending auto-digests after timeout',
    combat.state.choicePending === null && timeoutEvents.some((e) => e.type === 'engulf_digest'),
  );

  // Type IV Pili Grapple: prey latch & structure latch
  const preyTarget = eco.agents.find((a) => a.speciesId === 'vibrio_lux');
  preyTarget.alive = true;
  preyTarget.engulfed = false;
  preyTarget.position.set(0, 0, 7.0);
  reindexEco(eco);
  assert('tryGrapple latches onto live prey ahead', combat.tryGrapple(freshEvo.stats) === true && combat.grapple.mode === 'prey');
  const preyDist0 = preyTarget.position.distanceTo(hero.group.position);
  for (let k = 0; k < 5; k++) combat.update(0.05, { dayState: { uv: 0, light: 0.8 } });
  assert('prey grapple reels target closer', preyTarget.position.distanceTo(hero.group.position) < preyDist0 - 1.5);
  combat.tryGrapple(freshEvo.stats); // toggle release
  assert('second tryGrapple releases tether', !combat.state.grappleActive);

  // Move prey out of the way and grapple onto a DewWorld trichome
  preyTarget.position.set(28, 0, -25);
  reindexEco(eco);
  const trich = dew.structures.find((s) => s.catalogId === 'leaf_trichome');
  hero.group.position.copy(trich.position).add(new THREE.Vector3(0, 0, 7.0));
  hero.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), trich.position.clone().sub(hero.group.position).normalize());
  hero.group.updateMatrixWorld(true);
  assert('tryGrapple latches onto DewWorld structure', combat.tryGrapple(freshEvo.stats) === true && combat.grapple.mode === 'structure');
  const heroDist0 = hero.group.position.distanceTo(combat.grapple.targetPos);
  for (let k = 0; k < 5; k++) combat.update(0.05, { dayState: { uv: 0, light: 0.8 } });
  assert('structure grapple pulls hero closer', hero.group.position.distanceTo(combat.grapple.targetPos) < heroDist0 - 1.5);
  combat._endGrapple();

  // Hero damage, sister extra-life transfer, lethal autopsy, and respawn()
  hero.group.position.set(0, 0, 0);
  hero.group.quaternion.identity();
  hero.group.updateMatrixWorld(true);
  combat.state.integrity = combat.state.maxIntegrity;
  met.ledger.protons = 300;

  combat.damageHero(25, { kind: 'bdellovibrio', sourceSpecies: SPECIES_MAP.get('bdellovibrio'), protonDrain: 24 });
  assert('non-lethal damageHero reduces integrity & drains protons', combat.state.integrity < 100 && met.ledger.protons < 300 && hero._hitAmp > 0);

  const sisPos = new THREE.Vector3(4.5, 1.5, -3.5);
  eco.spawnSister(sisPos);
  combat.damageHero(500, { kind: 'bdellovibrio', sourceSpecies: SPECIES_MAP.get('bdellovibrio') });
  assert(
    'lethal hit with sister triggers extra-life transfer',
    combat.state.dead === false &&
      combat.state.sistersUsed === 1 &&
      eco.getSisterCount() === 0 &&
      combat.state.integrity >= 70 &&
      hero.group.position.distanceTo(sisPos) < 2.5,
  );

  // Lethal hit with 0 sisters -> honest autopsy
  combat.damageHero(500, { kind: 'lytic_phage', sourceSpecies: SPECIES_MAP.get('lytic_phage') });
  assert('lethal hit without sisters sets dead=true', combat.state.dead === true);
  assert(
    'autopsy records causeOfDeath & species counterHint',
    typeof combat.state.causeOfDeath === 'string' &&
      combat.state.causeOfDeath.length > 10 &&
      combat.state.counterHint === AUTOPSY_HINTS.lytic_phage,
  );

  // Place predator right next to hero before respawn to confirm breathing-room clearance
  const nearPred = eco.agents.find((a) => a.speciesId === 'bdellovibrio');
  nearPred.alive = true;
  nearPred.position.copy(hero.group.position).add(new THREE.Vector3(2, 0, 0));
  combat.respawn();
  assert(
    'respawn() restores integrity, clears death/autopsy & clears nearby predators',
    combat.state.dead === false &&
      combat.state.integrity === combat.state.maxIntegrity &&
      combat.state.causeOfDeath === null &&
      combat.state.counterHint === null &&
      nearPred.position.distanceTo(hero.group.position) >= 12,
  );

  combat.dispose();
  eco.dispose();
  dew.dispose();
}

// ============================================================================
// 6. AAA Discovery & Compendium (DiscoverySystem)
// ============================================================================
section('6. AAA Discovery & Compendium (DiscoverySystem)');
{
  // Temporary in-memory localStorage mock to verify persistence & error safety cleanly
  const prevDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const memStore = new Map();
  let throwStorage = false;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem: (k) => {
        if (throwStorage) throw new Error('storage blocked');
        return memStore.has(k) ? memStore.get(k) : null;
      },
      setItem: (k, v) => {
        if (throwStorage) throw new Error('QuotaExceededError');
        memStore.set(k, String(v));
      },
      removeItem: (k) => {
        if (throwStorage) throw new Error('storage blocked');
        memStore.delete(k);
      },
    },
  });

  try {
    const storageKey = 'codon.test.discovery.v1';
    const evo = new EvolutionSystem({ initialDna: 0 });
    const disc = new DiscoverySystem({
      catalogs: [SPECIES_CATALOG, DEW_CATALOG],
      evolution: evo,
      storageKey,
    });

    check('total registered codex entries (10 + 9 + 4)', disc.getEntries().length, 23);
    check('organism entries', disc.getEntries('organism').length, 10);
    check('dew structure entries', disc.getEntries('dew').length, 9);
    check('built-in phenomena entries', disc.getEntries('phenomenon').length, BUILT_IN_PHENOMENA.length);
    check('WHERE_WE_CHEATED registry count', disc.getWhereWeCheated().length, 7);
    check('WHERE_WE_CHEATED constant count', WHERE_WE_CHEATED.length, 7);

    // 4-stage lifecycle: undiscovered (0) -> sighted (1) -> scanned (2) -> sequenced (3)
    const id = 'vibrio_lux';
    check('initial stage is UNDISCOVERED (0)', disc.getEntry(id).stage, DISCOVERY_STAGES.UNDISCOVERED);
    check('quorum_lux full cost before scan', evo.getNodeCost('quorum_lux'), 70);

    const s1 = disc.sight(id, { timePhase: 'Night' });
    assert('sight() upgrades 0 -> 1', s1.upgraded === true && disc.getEntry(id).stage === DISCOVERY_STAGES.SIGHTED);
    assert('repeat sight() is idempotent', disc.sight(id).upgraded === false);

    const s2 = disc.completeScan(id, { timePhase: 'Night' });
    assert('completeScan() upgrades 1 -> 2 & awards DNA', s2.upgraded === true && disc.getEntry(id).stage === DISCOVERY_STAGES.SCANNED && s2.dnaAwarded > 0);
    check('EvolutionSystem received scan DNA', evo.state.dna, s2.dnaAwarded);
    assert('Knowledge Gate discount wired into EvolutionSystem (quorum_lux)', evo.isObserved('quorum_lux') && evo.getNodeCost('quorum_lux') === Math.round(70 * 0.75));
    const retake = disc.completeScan(id);
    assert('retake photo awards 0 extra DNA', retake.upgraded === false && retake.dnaAwarded === 0);

    const dnaBeforeSeq = evo.state.dna;
    const s3 = disc.recordSequenced(id);
    assert('recordSequenced() upgrades 2 -> 3 & awards +30 DNA', s3.upgraded === true && disc.getEntry(id).stage === DISCOVERY_STAGES.SEQUENCED && evo.state.dna === dnaBeforeSeq + 30);
    assert('repeat recordSequenced() is idempotent', disc.recordSequenced(id).upgraded === false);

    // Live camera scan loop via update()
    const cam = makeCamera([0, 0, 5], [0, 0, -5]);
    const targetItem = { catalogId: 'pennate_diatom', position: new THREE.Vector3(0, 0, -4), alive: true };
    let scanRes = null;
    for (let k = 0; k < 30; k++) {
      scanRes = disc.update(0.05, {
        camera: cam,
        heroPos: new THREE.Vector3(0, 0, 0),
        discoverables: [targetItem],
        scanning: true,
        timePhase: 'Midday',
        viewport: { width: 1280, height: 720 },
      });
    }
    assert('live update() locks & completes optical scan', scanRes.lockedTarget.active && disc.getEntry('pennate_diatom').stage === DISCOVERY_STAGES.SCANNED);

    // Sensor+ tracker (setTracked)
    assert('setTracked refuses undiscovered specimen', disc.setTracked('bdellovibrio') === false);
    disc.sight('bdellovibrio');
    assert('setTracked succeeds on sighted specimen', disc.setTracked('bdellovibrio') === true && disc.getTracked().catalogId === 'bdellovibrio');
    const trackTick = disc.update(0.05, {
      camera: cam,
      heroPos: new THREE.Vector3(0, 0, 0),
      discoverables: [{ catalogId: 'bdellovibrio', position: new THREE.Vector3(0, 0, -10), alive: true }],
      viewport: { width: 1280, height: 720 },
    });
    assert(
      'Sensor+ tracker reports distance & proximity',
      trackTick.trackerState.active && trackTick.trackerState.found && Math.abs(trackTick.trackerState.dist - 10) < 0.01 && trackTick.trackerState.proximity > 0.7,
    );

    // Procedural SVG specimen plates (undiscovered cipher vs discovered plate)
    const entryMeta = disc.getEntry('cyanobacterium');
    const svgLocked = generateSpecimenPlateSvg(entryMeta, DISCOVERY_STAGES.UNDISCOVERED);
    const svgScanned = generateSpecimenPlateSvg(entryMeta, DISCOVERY_STAGES.SCANNED);
    assert('procedural SVG plate (locked) is valid SVG with AUG cipher', svgLocked.startsWith('<svg') && svgLocked.includes('</svg>') && svgLocked.includes('[AUG'));
    assert('procedural SVG plate (scanned) is valid SVG without locked cipher', svgScanned.startsWith('<svg') && svgScanned.includes('</svg>') && !svgScanned.includes('···]'));
    assert('entry thumbnail uses data:image/svg+xml fallback headless', disc.getEntry(id).thumbnail.startsWith('data:image/svg+xml'));

    // Persistence round-trip across instances
    const discReloaded = new DiscoverySystem({
      catalogs: [SPECIES_CATALOG, DEW_CATALOG],
      evolution: evo,
      storageKey,
    });
    check('persisted stage survives reload (vibrio_lux)', discReloaded.getEntry(id).stage, DISCOVERY_STAGES.SEQUENCED);
    assert('persisted Sensor+ tracked target survives reload', discReloaded.getTracked()?.catalogId === 'bdellovibrio');

    // Reset clears records, tracked target, and storage
    discReloaded.reset();
    check('reset() clears all discovered counts', discReloaded.getStats().discovered, 0);
    assert('reset() clears tracked & storage entry', discReloaded.getTracked() === null && !memStore.has(storageKey));

    // Persistence safety when localStorage throws (private mode / quota error)
    throwStorage = true;
    let threw = false;
    try {
      discReloaded.completeScan('air_bubble');
      discReloaded.reset();
    } catch {
      threw = true;
    }
    assert('DiscoverySystem handles throwing localStorage safely', !threw);
  } finally {
    if (prevDesc) Object.defineProperty(globalThis, 'localStorage', prevDesc);
    else delete globalThis.localStorage;
  }
}

// ============================================================================
// 7. Engine Performance & Regression Guards (+ Headless Audio)
// ============================================================================
section('7. Engine Performance & Regression Guards');
{
  // Bacterium boot time & triangle budgets
  between('Bacterium hero cold boot time (< 250 ms)', heroColdMs, 0, 250);
  const heroTris = countSceneStats(coldHero.group).triangles;
  const lowRodTris = countSceneStats(lowDetailRod.group).triangles;
  between('Bacterium hero triangle count (< 40,000)', heroTris, 1000, 40000);
  between('Bacterium low-detail rod triangle count (< 3,000)', lowRodTris, 200, 3000);

  // Evolution visuals & getRadius form adaptation
  const evoVis = new EvolutionSystem({ initialDna: 0 });
  evoVis.unlockAll({ silent: true });
  coldHero.applyEvolution(evoVis.stats);
  coldHero.update(1 / 30, { thrust: 0.6, bundle: 0.9, omega: 24 });
  const rodR = coldHero.getRadius();
  evoVis.setForm('sphere');
  coldHero.applyEvolution(evoVis.stats);
  for (let k = 0; k < 25; k++) coldHero.update(0.05, {});
  const sphereR = coldHero.getRadius();
  assert(`Bacterium applyEvolution & form shift updates radius (${rodR.toFixed(2)} -> ${sphereR.toFixed(2)})`, Math.abs(sphereR - rodR) > 0.02);

  // Feeding boot time & low-poly food triangles (< 3,000 tris)
  const fScene = new THREE.Scene();
  const fHero = new Bacterium({ hero: true, seed: 42 });
  const fMet = new Metabolism(fHero);
  const fCam = makeCamera([0, 0, 6], [0, 0, 0]);
  const feedT0 = performance.now();
  const feeding = new Feeding(fScene, fHero, fMet, fCam);
  const feedBootMs = performance.now() - feedT0;
  between('Feeding boot time (< 100 ms)', feedBootMs, 0, 100);

  const uniqueFoodTris =
    feeding.foodGeos.protein.reduce((s, g) => s + geomTris(g), 0) +
    feeding.foodGeos.glycogen.reduce((s, g) => s + geomTris(g), 0);
  const visibleFoodTris = feeding.food
    .filter((f) => f.mesh.visible)
    .reduce((s, f) => s + geomTris(f.mesh.geometry), 0);
  between('Feeding unique sculpted food geometries (< 6,000 tris)', uniqueFoodTris, 300, 6000);
  between('Feeding visible food clumps (< 6,000 tris)', visibleFoodTris, 300, 6000);

  // Player 3D Brownian jitter (including Z), Right-Click Burst Sprint (requested > 1.5), and dispose()
  const pHero = new Bacterium({ hero: true, seed: 42 });
  pHero.group.position.set(0, 0, 0);
  pHero.group.quaternion.identity(); // forward = +Z
  const pCam = makeCamera([0, 0, -6], [0, 0, 6]); // camera worldDirection = +Z
  const domListeners = new Map();
  const mockDom = {
    addEventListener(type, fn) {
      if (!domListeners.has(type)) domListeners.set(type, new Set());
      domListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      domListeners.get(type)?.delete(fn);
    },
    emit(type, ev) {
      for (const fn of domListeners.get(type) ?? []) fn(ev);
    },
  };
  const controls = { target: new THREE.Vector3(), domElement: mockDom };
  const player = new Player(pHero, pCam, controls);

  let sumAbsDx = 0, sumAbsDy = 0, sumAbsDz = 0;
  let px0 = 0, py0 = 0, pz0 = 0;
  for (let i = 0; i < 30; i++) {
    player.update(1 / 30);
    sumAbsDx += Math.abs(pHero.group.position.x - px0);
    sumAbsDy += Math.abs(pHero.group.position.y - py0);
    sumAbsDz += Math.abs(pHero.group.position.z - pz0);
    px0 = pHero.group.position.x;
    py0 = pHero.group.position.y;
    pz0 = pHero.group.position.z;
  }
  assert(
    'Player applies 3D Brownian jitter across X, Y, and Z',
    sumAbsDx > 1e-4 && sumAbsDy > 1e-4 && sumAbsDz > 1e-4,
    `dx=${sumAbsDx.toFixed(4)} dy=${sumAbsDy.toFixed(4)} dz=${sumAbsDz.toFixed(4)}`,
  );

  // Right-Click Burst Sprint
  pHero.group.quaternion.identity();
  mockDom.emit('pointerdown', { button: 2 });
  player.update(1 / 30);
  assert('Right-Click activates Burst Sprint', player.bursting === true);
  between('Right-Click Burst Sprint requested > 1.5', player.requested, 1.51, 2.0);
  player._onPointerUp({ button: 2 });
  player.update(1 / 30);
  assert('Releasing Right-Click ends Burst Sprint', player.bursting === false && player.requested === 0);

  // Player.dispose() cleans listeners & state
  assert('Player attached DOM pointerdown & contextmenu listeners', domListeners.get('pointerdown')?.size === 1 && domListeners.get('contextmenu')?.size === 1);
  player.keys.add('KeyW');
  player.dispose();
  assert(
    'Player.dispose() removes DOM listeners & clears keys/burst state',
    domListeners.get('pointerdown')?.size === 0 &&
      domListeners.get('contextmenu')?.size === 0 &&
      player.keys.size === 0 &&
      !player.bursting &&
      !player._rmbDown,
  );

  // Metabolism phototrophy (photoRate * light increases PMF), spendAtp/spendProtons, dentShift alignment
  const dt = 1 / 30;
  const hSun = new Bacterium({ hero: true, seed: 42 });
  const mSun = new Metabolism(hSun);
  const hDark = new Bacterium({ hero: true, seed: 42 });
  const mDark = new Metabolism(hDark);
  mSun.ledger.protons = 220;
  mDark.ledger.protons = 220;
  const photoEvo = { photoRate: 1.7, storageMul: 1, atpYieldMul: 1, lowO2Resilience: 0 };
  for (let k = 0; k < 5 / dt; k++) {
    mSun.update(dt, { thrust: 0, oxygen: 0.02, light: 1.0, evoStats: photoEvo });
    mDark.update(dt, { thrust: 0, oxygen: 0.02, light: 0.0, evoStats: photoEvo });
  }
  assert(
    `Metabolism phototrophy boosts PMF in daylight (${mSun.state.pmf.toFixed(1)} mV vs dark ${mDark.state.pmf.toFixed(1)} mV)`,
    mSun.ledger.made.protonsPhoto > 50 && mSun.ledger.protons > mDark.ledger.protons + 30 && mSun.state.pmf < mDark.state.pmf - 10,
  );

  // spendAtp / spendProtons clamping & return values
  const mSpend = new Metabolism(new Bacterium({ hero: true, seed: 42 }));
  const atpStart = mSpend.ledger.atp;
  const pStart = mSpend.ledger.protons;
  assert('spendAtp(12) returns true & deducts cleanly', mSpend.spendAtp(12) === true && Math.abs(mSpend.ledger.atp - (atpStart - 12)) < 1e-6);
  assert('spendAtp(99999) returns false & clamps to 0', mSpend.spendAtp(99999) === false && mSpend.ledger.atp === 0);
  assert('spendProtons(30) returns true & deducts cleanly', mSpend.spendProtons(30) === true && Math.abs(mSpend.ledger.protons - (pStart - 30)) < 1e-6);
  assert('spendProtons(99999) returns false & clamps to 0', mSpend.spendProtons(99999) === false && mSpend.ledger.protons === 0);

  // dentShift alignment between materials.dentShift, Bacterium complex placement, and Metabolism bead
  const hDent = new Bacterium({ hero: true, seed: 42 });
  const mDent = new Metabolism(hDent);
  const c = hDent.complexes.find((x) => x.places.length && x.mesh);
  const pl = c.places[0];
  setDent(hDent.shape, 0, {
    center: pl.pos.clone().addScaledVector(pl.normal, 0.07),
    normal: pl.normal,
    radius: 0.2,
    depth: 0.14,
    pinch: 0.25,
  });
  c.place();
  const complexPos = new THREE.Vector3().setFromMatrixPosition(c.mesh.getMatrixAt(0, new THREE.Matrix4()));
  const shiftedPos = dentShift(hDent.shape, pl.pos, pl.pos.clone());
  const bi = mDent.spawn(7, 17, pl.pos);
  mDent.hold(bi, 10, 0);
  mDent.wob[bi] = 0;
  mDent.dents = true;
  mDent.mesh = {
    instanceMatrix: { array: new Float32Array(16 * mDent.capacity) },
    instanceColor: { array: new Float32Array(3 * mDent.capacity) },
  };
  mDent.shapeAttr = { array: new Float32Array(2 * mDent.capacity) };
  mDent.put(bi, 0.01, 1, [0, 0.01, 0, 1, 0, 0]);
  const arr = mDent.mesh.instanceMatrix.array;
  const beadPos = new THREE.Vector3(arr[bi * 16 + 12], arr[bi * 16 + 13], arr[bi * 16 + 14]);
  between('dentShift displaces complex into pocket (µm)', shiftedPos.distanceTo(pl.pos), 0.02, 1.0);
  check('dentShift matches placed complex (µm)', shiftedPos.distanceTo(complexPos), 0, 1e-6);
  check('Metabolism bead matches dentShift (µm)', beadPos.distanceTo(shiftedPos), 0, 1e-4);

  // Headless Audio safety + mock AudioContext handoff (IntroAudio -> GameAudio)
  const silentIntro = new IntroAudio();
  const silentGame = new GameAudio({ bindKey: false });
  silentIntro.resume();
  silentGame.resume();
  silentGame.update(1 / 30, { speed: 4, bursting: true, night: 0.5, scanning: true, scanProgress: 0.4 });
  silentGame.playWeapon('t6ss_spear');
  silentGame.playDiscover(true);
  silentGame.dispose();
  silentIntro.dispose();
  assert('IntroAudio & GameAudio run cleanly headless without WebAudio', !silentIntro.on && !silentGame.on);

  // Mock WebAudio context to verify shared context handoff, night filter shift, mute & SFX
  let mockTime = 1.0;
  const makeParam = (val = 0) => ({
    value: val,
    setValueAtTime(v) { this.value = v; },
    linearRampToValueAtTime(v) { this.value = v; },
    exponentialRampToValueAtTime(v) { this.value = v; },
    setTargetAtTime(v) { this.value = v; },
    cancelScheduledValues() {},
  });
  const makeNode = (extra = {}) => ({
    connect(dest) { return dest; },
    disconnect() {},
    start() {},
    stop() {},
    ...extra,
  });
  const mockCtx = {
    state: 'running',
    sampleRate: 4000, // small rate for instant noise/impulse buffer generation
    get currentTime() { return mockTime; },
    destination: makeNode(),
    closed: false,
    resume() {},
    close() { this.closed = true; this.state = 'closed'; },
    createDynamicsCompressor: () => makeNode({ threshold: makeParam(), knee: makeParam(), ratio: makeParam(), attack: makeParam(), release: makeParam() }),
    createGain: () => makeNode({ gain: makeParam(1) }),
    createBiquadFilter: () => makeNode({ type: 'lowpass', frequency: makeParam(440), Q: makeParam(1), gain: makeParam(0) }),
    createConvolver: () => makeNode({ buffer: null }),
    createOscillator: () => makeNode({ type: 'sine', frequency: makeParam(440), detune: makeParam(0), setPeriodicWave() {} }),
    createPeriodicWave: () => ({}),
    createBufferSource: () => makeNode({ buffer: null, loop: false, playbackRate: makeParam(1) }),
    createStereoPanner: () => makeNode({ pan: makeParam(0) }),
    createPanner: () => makeNode({ panningModel: 'HRTF', distanceModel: 'linear', refDistance: 1, positionX: makeParam(0), positionY: makeParam(0), positionZ: makeParam(0) }),
    createBuffer: (ch, len, sr) => {
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: (i) => data[i] };
    },
  };

  const prevAC = globalThis.AudioContext;
  globalThis.AudioContext = function MockAC() { return mockCtx; };
  try {
    const intro = new IntroAudio();
    intro.resume();
    const shared = intro.getSharedContext();
    assert('IntroAudio.getSharedContext() returns live AudioContext', shared === mockCtx);

    const ga = new GameAudio({ context: shared, introAudio: intro, bindKey: false });
    assert('GameAudio attaches shared AudioContext cleanly', ga.on === true);
    ga.setNight(0);
    const dayCut = ga.ambFilter.frequency.value;
    ga.setNight(1);
    const nightCut = ga.ambFilter.frequency.value;
    assert(`GameAudio night filter deepens (${nightCut} Hz < ${dayCut} Hz)`, nightCut < dayCut);

    ga.setMuted(false);
    for (const kind of ['t6ss_spear', 'colicin_cloud', 'tailocin_dart', 'vesicle_decoys', 'flagellar_harpoon', 'ros_burst']) {
      mockTime += 0.25;
      ga.playWeapon(kind);
    }
    mockTime += 0.5;
    ga.playEngulfSeal(true);
    ga.playHit(0.8);
    ga.playLysis();
    ga.playEvolve();
    ga.playDivide();
    ga.playFormShift();
    ga.playTelegraph();
    ga.update(0.05, { speed: 6, bursting: true, night: 0.7, scanning: true, scanProgress: 0.5 });

    assert('GameAudio toggleMute toggles state cleanly', ga.toggleMute() === true && ga.muted === true && ga.toggleMute() === false);
    intro.dispose();
    assert('IntroAudio.dispose() preserves shared AudioContext for GameAudio', !mockCtx.closed && ga.on === true);
    ga.dispose();
    assert('GameAudio.dispose() tears down cleanly', !ga.on);
  } finally {
    if (prevAC === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = prevAC;
  }
}

// ============================================================================
// 8. Living Pulse, Diurnal Continuity, 6-Dir Controls, Combat & Musical Audio
// ============================================================================
section('8. Living Pulse, Diurnal Continuity, 6-Dir Controls, Combat & Musical Audio');
{
  // 8a. LivingPulse: BPM bounds, waveforms, envUniforms sync, viscous time-dips, modes, watcher Blink
  const lp = new LivingPulse({ baseBpm: 54, syncEnv: true });
  assert('LivingPulse links envState.pulse on construction', envState.pulse === lp.state);
  let sawBeat = false;
  let sawBar = false;
  let sawPhrase = false;
  for (let i = 0; i < 320; i++) {
    const out = lp.update(0.05, { hour: 10, night: 0, pmfFraction: 0.8, atp: 0.75, atpPerSec: 6, oxygen: 1, speed: 2.0 });
    if (lp.state.beatCrossed) sawBeat = true;
    if (lp.state.barCrossed) sawBar = true;
    if (lp.state.phraseCrossed) sawPhrase = true;
    if (i === 10) {
      between('LivingPulse BPM within 42..72', lp.state.bpm, 42, 72);
      between('LivingPulse breath waveform in 0..1', lp.state.breath, 0, 1);
      between('LivingPulse beat pulse waveform in 0..1', lp.state.pulse, 0, 1);
      assert(
        'LivingPulse syncs envUniforms scalars',
        Math.abs(envUniforms.uBreath.value - lp.state.breath) < 1e-6 &&
          Math.abs(envUniforms.uPulse.value - lp.state.pulse) < 1e-6,
      );
      assert('LivingPulse returns valid simDt & timeScale', out.simDt > 0 && out.timeScale <= 1.0);
    }
  }
  assert('LivingPulse fires beat, bar, and 8-beat phrase crossings', sawBeat && sawBar && sawPhrase);

  // Viscous climax time-dip (never a dead 0 freeze) + bloom impulse + disableTimeDip override
  assert('LivingPulse.trigger(engulf_seal) returns true', lp.trigger('engulf_seal') === true);
  lp.update(0.04, { disableTimeDip: false });
  between('LivingPulse engulf_seal dips timeScale cleanly (0.20..0.45)', lp.state.timeScale, 0.20, 0.45);
  between('LivingPulse engulf_seal lifts bloomImpulse', lp.state.bloomImpulse, 0.35, 1.0);

  lp.trigger('divide');
  const dipDisabled = lp.update(0.04, { disableTimeDip: true });
  between('LivingPulse disableTimeDip keeps timeScale at 1.0', dipDisabled.timeScale, 0.99, 1.0);

  // Smooth modal (0.05x), Inspect (0.25x), and choiceSlow (0.38x) envelopes
  lp.setModal(true);
  for (let i = 0; i < 30; i++) lp.update(0.05, { disableTimeDip: true });
  between('LivingPulse modal gently suspends near 0.05x (never 0)', lp.state.timeScale, 0.049, 0.075);
  lp.setModal(false);
  lp.setInspect(true);
  for (let i = 0; i < 30; i++) lp.update(0.05, { disableTimeDip: true });
  between('LivingPulse inspect eases to 0.25x', lp.state.timeScale, 0.23, 0.28);
  lp.setInspect(false);
  lp.setChoiceSlow(true);
  for (let i = 0; i < 30; i++) lp.update(0.05, { disableTimeDip: true });
  between('LivingPulse choiceSlow eases to 0.38x', lp.state.timeScale, 0.35, 0.41);
  lp.setChoiceSlow(false);

  // Watcher Blink ("The Blink")
  lp.triggerBlink(0.52, 3.2);
  let peakBlink = 0;
  for (let i = 0; i < 80; i++) {
    lp.update(0.05);
    if (lp.state.blink > peakBlink) peakBlink = lp.state.blink;
  }
  between('LivingPulse triggerBlink peaks near strength 0.52', peakBlink, 0.45, 0.55);
  check('LivingPulse blink settles back to 0', lp.state.blink, 0, 1e-6);

  // 8b. DayNightSystem: strict zero UV outside 08:30-16:30, transitionFrom, setDropCycle
  const dn = new DayNightSystem({ params: new URLSearchParams('hour=6.2') });
  check('Dawn (06:12) has strict zero UV', envState.uv, 0, 1e-6);
  dn.setHour(8.0);
  check('Early morning (08:00) has strict zero UV', envState.uv, 0, 1e-6);
  dn.setHour(12.5);
  between('Solar noon (12:30) peaks UV >= 0.95', envState.uv, 0.95, 1.0);
  dn.setHour(17.0);
  check('Late afternoon (17:00) has strict zero UV', envState.uv, 0, 1e-6);
  dn.setHour(23.5);
  check('Midnight (23:30) has strict zero UV', envState.uv, 0, 1e-6);

  dn.transitionFrom(9.5, 3.5);
  assert('DayNightSystem.transitionFrom() activates crossfade', dn.isTransitioning === true);
  dn.update(1.75);
  assert('DayNightSystem stays smoothly transitioning mid-crossfade', dn.isTransitioning === true);
  dn.update(2.0);
  assert('DayNightSystem finishes transitionFrom cleanly', dn.isTransitioning === false);

  const hourBeforeCycle = envState.hour;
  dn.setDropCycle(true);
  assert('DayNightSystem.setDropCycle(true) sets ~18-min cycle (timeScale=80)', dn.isDropCycle() === true && envState.dropCycle === true && envState.timeScale === 80 && envState.liveClock === false);
  dn.update(1.8);
  assert('DropCycle advances simulated clock cleanly', Math.abs(envState.hour - hourBeforeCycle) > 0.03);
  dn.setDropCycle(false);
  assert('DayNightSystem.setDropCycle(false) restores Live 1:1 clock', dn.isDropCycle() === false && envState.liveClock === true && envState.timeScale === 1);

  // 8c. Player: 6-direction instant low-Re kinematics, Shift Burst, Arrow orbit, crisp Tumble & single pointerdown listener
  const pHero = new Bacterium({ hero: true, seed: 42 });
  pHero.group.position.set(0, 0, 0);
  pHero.group.quaternion.identity(); // forward = +Z
  // Pitch camera slightly downward looking toward +Z so we verify true world-Y vertical movement
  const pCam = makeCamera([0, 2.5, -6], [0, 0, 0]);
  const domListeners = new Map();
  const mockDom = {
    addEventListener(type, fn) {
      if (!domListeners.has(type)) domListeners.set(type, new Set());
      domListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      domListeners.get(type)?.delete(fn);
    },
  };
  const pControls = { target: new THREE.Vector3(0, 0, 0), domElement: mockDom };
  let tumbleFired = 0;
  const p6 = new Player(pHero, pCam, pControls, { onTumble: () => { tumbleFired++; } });

  assert('Player maintains single pointerdown listener on domElement', domListeners.get('pointerdown')?.size === 1);

  const stepMove = (code, steps = 10) => {
    pHero.group.position.set(0, 0, 0);
    pHero.group.quaternion.identity();
    p6.thrust = 0;
    p6.keys.clear();
    p6.keys.add(code);
    for (let i = 0; i < steps; i++) p6.update(1 / 30);
    p6.keys.clear();
    return pHero.group.position.clone();
  };

  const posFwd = stepMove('KeyW');
  const posBack = stepMove('KeyS');
  const posRight = stepMove('KeyD');
  const posLeft = stepMove('KeyA');
  const posUp = stepMove('KeyE');
  const posDown = stepMove('KeyQ');

  assert('6-Dir W moves forward (+Z) immediately', posFwd.z > 0.35, `z=${posFwd.z.toFixed(2)}`);
  assert('6-Dir S back-pedals (-Z) immediately without 180° stall', posBack.z < -0.25, `z=${posBack.z.toFixed(2)}`);
  assert('6-Dir D & A strafe opposite lateral axes immediately', posRight.x * posLeft.x < -0.05 && Math.abs(posRight.x) > 0.25, `R=${posRight.x.toFixed(2)} L=${posLeft.x.toFixed(2)}`);
  assert('6-Dir E rises along true world +Y even under downward camera pitch', posUp.y > 0.28, `y=${posUp.y.toFixed(2)}`);
  assert('6-Dir Q sinks along true world -Y', posDown.y < -0.28, `y=${posDown.y.toFixed(2)}`);

  // Shift keyboard Proton Burst
  pHero.group.position.set(0, 0, 0);
  pHero.group.quaternion.identity();
  p6.keys.add('ShiftLeft');
  p6.update(1 / 30);
  assert('ShiftLeft activates keyboard Proton Burst sprint', p6.bursting === true && p6.requested > 1.5);
  p6.keys.delete('ShiftLeft');
  p6.update(1 / 30);
  assert('Releasing ShiftLeft ends Proton Burst cleanly', p6.bursting === false && p6.requested === 0);

  // Arrow-key camera orbit
  pHero.group.position.set(0, 0, 0);
  pControls.target.set(0, 0, 0);
  const camAz0 = Math.atan2(pCam.position.x, pCam.position.z);
  p6.keys.add('ArrowRight');
  for (let i = 0; i < 12; i++) p6.follow(1 / 30);
  p6.keys.delete('ArrowRight');
  const camAz1 = Math.atan2(pCam.position.x, pCam.position.z);
  assert('ArrowRight smoothly orbits camera azimuth', Math.abs(camAz1 - camAz0) > 0.08, `dAz=${(camAz1 - camAz0).toFixed(3)}`);

  // Crisp evade tumble + onTumble callback
  p6.tumble = 0;
  p6.tumbleCooldown = 0;
  p6.startTumble();
  assert('startTumble fires onTumble & uses crisp evade duration (<= 0.5 s)', tumbleFired === 1 && p6.tumble > 0.15 && p6.tumble <= 0.5);
  p6.dispose();

  // 8d. Combat: resetTransientStress, early auto-digest (choiceModalActive=false), getGrapplePreview
  const cScene = new THREE.Scene();
  const cHero = new Bacterium({ hero: true, seed: 42 });
  cHero.group.position.set(0, 0, 0);
  cHero.group.quaternion.identity();
  cHero.group.updateMatrixWorld(true);
  const cMet = new Metabolism(cHero);
  const cEvo = new EvolutionSystem({ initialDna: 0 }); // early game: NO dissect_sequence, NO keep_symbiont
  const cDew = new DewWorld(cScene, { seed: 2026 });
  const cEco = new Ecosystem(cScene, cHero, { seed: 2026 });
  const cCombat = new CombatSystem(cScene, {
    hero: cHero,
    metabolism: cMet,
    ecosystem: cEco,
    evolution: cEvo,
    dewWorld: cDew,
  });

  // Ghost UV reset on clock scrub & strict night zero
  cCombat.state.uvStress = 0.72;
  cCombat._uvWarnWait = 1.5;
  cCombat.resetTransientStress();
  cCombat.update(0.05, { dayState: { uv: 0, night: 0.95, light: 0.14 } });
  assert('Combat.resetTransientStress() clears uvStress & _uvWarnWait cleanly', cCombat.state.uvStress === 0 && cCombat._uvWarnWait === 0);

  // Early-game organism engulf auto-digests without modal (choiceModalActive === false)
  for (let i = 0; i < cEco.agents.length; i++) cEco.agents[i].position.set(28, 0, -28);
  const earlyMeal = cEco.agents.find((a) => a.speciesId === 'methylobacterium');
  earlyMeal.alive = true;
  earlyMeal.engulfed = false;
  earlyMeal.integrity = earlyMeal.maxIntegrity;
  earlyMeal.position.set(0, 0, 1.3);
  reindexEco(cEco);
  assert('Early-game organism engulf starts', cCombat.tryEngulfOrganism(cEvo.stats) === true);
  for (let k = 0; k < 40 && !cCombat.state.choicePending; k++) {
    cCombat.update(0.05, { dayState: { uv: 0, night: 0, light: 0.9 } });
  }
  assert(
    'Early-game organism engulf sets autoDigest=true & choiceModalActive=false',
    cCombat.state.choicePending?.autoDigest === true && cCombat.state.choiceModalActive === false,
  );
  for (let k = 0; k < 14; k++) cCombat.update(0.05, { dayState: { uv: 0, night: 0, light: 0.9 } });
  assert('Early-game autoDigest resolves swiftly without modal stall', cCombat.state.choicePending === null);

  // Grapple preview zero-alloc check
  cEvo.unlock('pili_grapple', { free: true, silent: true });
  const gPrey = cEco.agents.find((a) => a.speciesId === 'vibrio_lux');
  gPrey.alive = true;
  gPrey.engulfed = false;
  gPrey.position.set(0, 0, 6.5);
  reindexEco(cEco);
  const aimFwd = new THREE.Vector3(0, 0, 1);
  const gp1 = cCombat.getGrapplePreview(cEvo.stats, aimFwd);
  const gp2 = cCombat.getGrapplePreview(cEvo.stats, aimFwd);
  assert('Combat.getGrapplePreview() locates prey ahead & reuses buffer', gp1 !== null && gp1 === gp2 && gp1.mode === 'prey');
  cCombat.dispose();
  cEco.dispose();
  cDew.dispose();

  // 8e. GameAudio: deferred handoff (deferHandoff + activateHandoff) + new musical Foley at 4000 Hz
  let mockT = 2.0;
  const mkParam = (val = 0) => ({
    value: val,
    setValueAtTime(v) { this.value = v; },
    linearRampToValueAtTime(v) { this.value = v; },
    exponentialRampToValueAtTime(v) { this.value = v; },
    setTargetAtTime(v) { this.value = v; },
    cancelScheduledValues() {},
  });
  const mkNode = (extra = {}) => ({
    connect(dest) { return dest; },
    disconnect() {},
    start() {},
    stop() {},
    ...extra,
  });
  const mCtx = {
    state: 'running',
    sampleRate: 4000,
    get currentTime() { return mockT; },
    destination: mkNode(),
    closed: false,
    resume() {},
    close() { this.closed = true; this.state = 'closed'; },
    createDynamicsCompressor: () => mkNode({ threshold: mkParam(), knee: mkParam(), ratio: mkParam(), attack: mkParam(), release: mkParam() }),
    createGain: () => mkNode({ gain: mkParam(1) }),
    createBiquadFilter: () => mkNode({ type: 'lowpass', frequency: mkParam(440), Q: mkParam(1), gain: mkParam(0) }),
    createConvolver: () => mkNode({ buffer: null }),
    createOscillator: () => mkNode({ type: 'sine', frequency: mkParam(440), detune: mkParam(0), setPeriodicWave() {} }),
    createPeriodicWave: () => ({}),
    createBufferSource: () => mkNode({ buffer: null, loop: false, playbackRate: mkParam(1) }),
    createStereoPanner: () => mkNode({ pan: mkParam(0) }),
    createPanner: () => mkNode({ panningModel: 'HRTF', distanceModel: 'linear', refDistance: 1, positionX: mkParam(0), positionY: mkParam(0), positionZ: mkParam(0) }),
    createBuffer: (ch, len, sr) => {
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: (i) => data[i] };
    },
  };

  const prevAC2 = globalThis.AudioContext;
  globalThis.AudioContext = function MockAC2() { return mCtx; };
  try {
    const iAud = new IntroAudio();
    iAud.resume();
    const shared2 = iAud.getSharedContext();
    const gAud = new GameAudio({ bindKey: false, enabled: false });
    assert('GameAudio.attachContext({ deferHandoff: true }) prepares silently', gAud.attachContext(shared2, iAud, { deferHandoff: true }) === true && !iAud._tideStopped);
    gAud.enabled = true;
    gAud.activateHandoff(1.8);
    assert('GameAudio.activateHandoff() releases IntroAudio ambience cleanly', iAud._tideStopped === true && gAud.on === true);

    gAud.setMuted(false);
    gAud.setModalDamp(true);
    gAud.setModalDamp(false);
    gAud.setInspect(true);
    gAud.setInspect(false);
    gAud.playTumble(false);
    mockT += 0.25;
    gAud.playTumble(true);
    mockT += 0.25;
    gAud.playFoodEngulf('start', 'protein');
    mockT += 0.25;
    gAud.playFoodEngulf('seal', 'glycogen');
    mockT += 0.25;
    gAud.playFoodEngulf('monomer', 'protein');
    mockT += 0.25;
    gAud.playFoodEngulf('seal', 'protein', true);
    mockT += 0.25;
    gAud.playSealWindowReady();
    mockT += 0.25;
    gAud.playEngulfResolve('digest');
    mockT += 0.25;
    gAud.playEngulfResolve('dissect');
    mockT += 0.25;
    gAud.playEngulfResolve('keep');
    mockT += 0.25;
    gAud.playSight();
    mockT += 0.25;
    gAud.playEdnaPickup();
    mockT += 0.25;
    gAud.playUiTick('select');
    lp.update(0.05, { hour: 23.2, night: 0.95, biolum: 0.8 });
    gAud.update(0.05, {
      speed: 3.2,
      bursting: false,
      night: 0.95,
      hour: 23.2,
      scanning: true,
      scanProgress: 0.52,
      pulse: lp.state,
      oxygen: 0.2,
      metabMode: 'low-oxygen',
      uvStress: 0,
      inShade: false,
      threat: 0.35,
      wonder: lp.state.wonder,
      biolum: 0.8,
      inspect: false,
      modalOpen: false,
    });
    assert('IntroAudio.setMuted() toggles muted cleanly', iAud.setMuted(true) === true && iAud.muted === true && iAud.setMuted(false) === false && iAud.muted === false);
    assert('GameAudio Clean Seal, playSealWindowReady & rich LivingPulse update run cleanly at 4000 Hz', gAud.on === true);
    iAud.dispose();
    gAud.dispose();
  } finally {
    if (prevAC2 === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = prevAC2;
  }

  // 8f. Wave 3 Regressions: Combat holdSeal/sealWindow, Player buoyancy/seedHeldKeys/FOV
  const w3Scene = new THREE.Scene();
  const w3Hero = new Bacterium({ hero: true, seed: 42 });
  w3Hero.group.position.set(0, 0, 0);
  w3Hero.group.quaternion.identity();
  w3Hero.group.updateMatrixWorld(true);
  const w3Met = new Metabolism(w3Hero);
  const w3Evo = new EvolutionSystem({ initialDna: 0 });
  const w3Eco = new Ecosystem(w3Scene, w3Hero, { seed: 2026 });
  const w3Combat = new CombatSystem(w3Scene, { hero: w3Hero, metabolism: w3Met, ecosystem: w3Eco, evolution: w3Evo });

  for (let i = 0; i < w3Eco.agents.length; i++) w3Eco.agents[i].position.set(28, 0, -28);
  const sealPrey = w3Eco.agents.find((a) => a.speciesId === 'methylobacterium');
  sealPrey.alive = true;
  sealPrey.engulfed = false;
  sealPrey.integrity = sealPrey.maxIntegrity;
  sealPrey.position.set(0, 0, 1.3);
  reindexEco(w3Eco);

  let sealWindowEvents = 0;
  w3Combat.on('seal_window', () => { sealWindowEvents++; });
  assert('Combat holdSeal starts clean === false', w3Combat.tryEngulfOrganism(w3Evo.stats, { holdSeal: true }) === true && w3Combat.engulf?.clean === false);
  let peakSealWin = 0;
  let releasedClean = false;
  for (let k = 0; k < 40 && w3Combat.engulf; k++) {
    w3Combat.update(0.05, { dayState: { uv: 0, night: 0, light: 0.9 } });
    if (w3Combat.state.sealWindow > peakSealWin) peakSealWin = w3Combat.state.sealWindow;
    if (!releasedClean && w3Combat.state.sealWindow > 0.2) {
      releasedClean = w3Combat.releaseEngulfSeal() && w3Combat.engulf?.clean === true;
    }
  }
  assert(
    'Combat holdSeal raises sealWindow, emits seal_window, and releaseEngulfSeal marks clean',
    peakSealWin > 0.2 && sealWindowEvents === 1 && releasedClean === true && w3Combat.state.choicePending?.clean === true,
  );
  w3Combat.dispose();
  w3Eco.dispose();

  // Player Gas Vesicles buoyancy (requested === 0, updates speed even at motorPower === 0), seedHeldKeys, non-double-counted FOV
  const w3Cam = makeCamera([0, 0, -6], [0, 0, 0]);
  const w3Ctrl = { target: new THREE.Vector3(0, 0, 0), mouseButtons: { MIDDLE: 1 } };
  const w3Player = new Player(w3Hero, w3Cam, w3Ctrl);

  w3Player.seedHeldKeys(new Set(['KeyW', 'ShiftLeft', 'KeyT']));
  assert(
    'Player.seedHeldKeys() carries swim/burst keys and ignores modal keys',
    w3Player.keys.has('KeyW') && w3Player.keys.has('ShiftLeft') && !w3Player.keys.has('KeyT'),
  );
  w3Player.keys.clear();

  // Gas Vesicles pure vertical lift: zero motor proton draw + speed > 0 even at motorPower === 0
  w3Hero.group.position.set(0, 0, 0);
  w3Player.motorPower = 0;
  w3Player.keys.add('KeyE');
  for (let i = 0; i < 15; i++) w3Player.update(1 / 30, { evoStats: { buoyancy: 1.0 } });
  assert(
    'Gas Vesicles pure vertical rise uses requested === 0 and updates player.speed at motorPower === 0',
    w3Player.requested === 0 && w3Player.speed > 0.5 && w3Hero.group.position.y > 0.4,
    `speed=${w3Player.speed.toFixed(2)} y=${w3Hero.group.position.y.toFixed(2)}`,
  );
  w3Player.keys.clear();
  w3Player.motorPower = 1;

  // Non-double-counted FOV when envState.pulse is active
  const fovPulse = new LivingPulse({ baseBpm: 54, syncEnv: true });
  w3Player.keys.add('ShiftLeft');
  w3Player.update(1 / 30);
  for (let i = 0; i < 40; i++) {
    fovPulse.update(0.05, { bursting: true, inspect: false });
    w3Player.follow(0.05);
  }
  between('Burst FOV with LivingPulse does not double-count (43.5..45.2 deg)', w3Cam.fov, 43.5, 45.2);

  w3Player.keys.clear();
  w3Player.update(1 / 30);
  w3Player.inspect = true;
  for (let i = 0; i < 40; i++) {
    fovPulse.update(0.05, { bursting: false, inspect: true });
    w3Player.follow(0.05);
  }
  between('Inspect FOV with LivingPulse does not double-count (37.5..39.0 deg)', w3Cam.fov, 37.5, 39.0);
  w3Player.dispose();
}

console.log(failed ? `\n${failed} FAILED (${passed} passed)` : `\nall passed (${passed} checks)`);
process.exit(failed ? 1 : 0);
