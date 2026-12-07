import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clock, mulberry32 } from './materials.js';
import { envUniforms, envState } from './env-state.js';

// Multi-species AI Ecosystem & Tier-2 Instanced Thin-Film Shell Renderer.
//
// Renders 40+ diverse living organisms simultaneously in <=10 draw calls (~11k triangles total)
// using custom translucent sea-glass thin-film InstancedMeshes linked directly to envUniforms and
// clock.uTime. Zero extra raymarched cells are added to CellPass during normal play.
//
// Every species follows authentic microbial roles and ecological rules:
//   - SpatialHash (6 µm cells, pre-allocated Map + pooled arrays, zero GC per frame)
//   - Utility AI states: FORAGE, FLOCK, PHOTOTAXIS, SEEK_SHADE, STALK, TELEGRAPH, ATTACK, FLEE, ASSIST_KIN
//   - Live NPC <-> NPC predation, scavenging, Kill-the-Winner phage pressure, mutualist cross-feeding,
//     cyanobacterial daytime O2 production, and radiant nocturnal quorum bioluminescence.

const TAU = Math.PI * 2;
const DEFAULT_SHEAR = { value: new THREE.Vector3(0.68, 0.56, 0.47).normalize() };

const hexCss = (n) => '#' + n.toString(16).padStart(6, '0');

// ------------------------------------------------------------------------------------- Species Catalog
export const SPECIES_CATALOG = [
  {
    id: 'ecoli_rod',
    name: 'E. coli Walled Rod',
    latin: 'Escherichia coli',
    category: 'organism',
    role: 'Forager',
    sizeUm: 2.0,
    speed: 1.55,
    maxIntegrity: 55,
    threat: 0,
    honesty: 'Established',
    dateStamp: '~1.5 Ga',
    summary: 'A rigid peptidoglycan-walled rod swimming in classic run-and-tumble bursts toward drifting sugar plumes.',
    ecology: 'Competes directly for dissolved glucose patches and flees swiftly from predatory vibrios and grazers.',
    gameplayTip: 'Easy prey when weakened or engulfed once you unlock Whole-Cell Swallow.',
    dayActivity: 0.85,
    nightActivity: 0.65,
    dnaReward: 18,
    biomassReward: 16,
    edible: true,
    symbiontEligible: false,
    bodyArchetype: 'rod',
    tintHex: 0x8ad4c0,
    glowHex: 0xc2f0e2,
    accentHex: 0x35967f,
    iconColor: hexCss(0x8ad4c0),
    accentColor: hexCss(0x35967f),
    knowledgeUnlocks: ['colicin_cloud', 'motor_array', 'porin_enrichment', 'rebuild_wall'],
  },
  {
    id: 'coccus_cluster',
    name: 'Micrococcus Diplococci',
    latin: 'Micrococcus luteus',
    category: 'organism',
    role: 'Drifter',
    sizeUm: 1.1,
    speed: 0.42,
    maxIntegrity: 45,
    threat: 0,
    honesty: 'Established',
    dateStamp: '~2.1 Ga',
    summary: 'Golden-pearl spherical cells paired in non-motile clusters that ride the drop currents together.',
    ecology: 'Conserves energy by drifting and slowly releasing organic exudate that enriches nearby water.',
    gameplayTip: 'Small enough to engulf right away without a wall — rich starter meal for biomass and DNA.',
    dayActivity: 0.75,
    nightActivity: 0.55,
    dnaReward: 16,
    biomassReward: 14,
    edible: true,
    symbiontEligible: false,
    bodyArchetype: 'coccus',
    tintHex: 0xe6ce92,
    glowHex: 0xf7e7b8,
    accentHex: 0xc99c42,
    iconColor: hexCss(0xe6ce92),
    accentColor: hexCss(0xc99c42),
    knowledgeUnlocks: ['shape_program', 'storage_granules', 'capsule_cloak'],
  },
  {
    id: 'methylobacterium',
    name: 'Methylobacterium Leaf-Native',
    latin: 'Methylobacterium extorquens',
    category: 'organism',
    role: 'Mutualist',
    sizeUm: 1.9,
    speed: 1.25,
    maxIntegrity: 50,
    threat: 0,
    honesty: 'Established',
    dateStamp: '~1.0 Ga',
    summary: 'A slender rose-pink phyllosphere native shielded by carotenoid pigments, grazing methanol near leaf hairs.',
    ecology: 'Leaks cross-feeding organic acids and vitamins into the water around trichomes; killing it dries up local passive food.',
    gameplayTip: 'Keep them alive near your hunting grounds for steadier passive nutrients and shade companions.',
    dayActivity: 0.9,
    nightActivity: 0.5,
    dnaReward: 20,
    biomassReward: 15,
    edible: true,
    symbiontEligible: false,
    bodyArchetype: 'rod',
    tintHex: 0xe096ae,
    glowHex: 0xf5c8d8,
    accentHex: 0xc45e82,
    iconColor: hexCss(0xe096ae),
    accentColor: hexCss(0xc45e82),
    knowledgeUnlocks: ['nutrient_noses', 'carotenoid_shield', 'secreted_hydrolase'],
  },
  {
    id: 'spirillum',
    name: 'Spirillum Corkscrew',
    latin: 'Spirillum volutans',
    category: 'organism',
    role: 'Agile Swimmer',
    sizeUm: 2.4,
    speed: 2.45,
    maxIntegrity: 60,
    threat: 0.15,
    honesty: 'Established',
    dateStamp: '~1.8 Ga',
    summary: 'An unmistakable helical swimmer driven by polar flagellar tufts that corkscrews swiftly through viscous water.',
    ecology: 'Phototactic by day and evasive by reflex, darting away from slow grabs and rival bursts.',
    gameplayTip: 'Stall its proton motive force with a Tailocin Dart or reel it in with Pili Grapple before engulfing.',
    dayActivity: 0.95,
    nightActivity: 0.45,
    dnaReward: 24,
    biomassReward: 18,
    edible: true,
    symbiontEligible: false,
    bodyArchetype: 'spiral',
    tintHex: 0x7dc2de,
    glowHex: 0xbee4f5,
    accentHex: 0x3b84bf,
    iconColor: hexCss(0x7dc2de),
    accentColor: hexCss(0x3b84bf),
    knowledgeUnlocks: ['kink_swimming', 'reverse_flick', 'pili_grapple'],
  },
  {
    id: 'cyanobacterium',
    name: 'Synechococcus Cyanobacterium',
    latin: 'Synechococcus elongatus',
    category: 'organism',
    role: 'Phototroph',
    sizeUm: 2.2,
    speed: 0.58,
    maxIntegrity: 65,
    threat: 0,
    honesty: 'Established',
    dateStamp: '~2.7 Ga',
    summary: 'An emerald-jade beaded phototroph packed with glowing chlorophyll thylakoids that splits water in sunlight.',
    ecology: 'Steers into bright sunbeams by day to pump dissolved O₂ into the drop, then rests quietly after dusk.',
    gameplayTip: 'Unlock Keep-Not-Digest, engulf one live, and choose Keep to gain a permanent photosynthetic endosymbiont!',
    dayActivity: 1.0,
    nightActivity: 0.25,
    dnaReward: 28,
    biomassReward: 20,
    edible: true,
    symbiontEligible: true,
    bodyArchetype: 'filament',
    tintHex: 0x52c490,
    glowHex: 0x86ebba,
    accentHex: 0x269164,
    iconColor: hexCss(0x52c490),
    accentColor: hexCss(0x269164),
    knowledgeUnlocks: ['thylakoid_centre', 'carboxysome', 'keep_symbiont', 'photolyase'],
  },
  {
    id: 'bdellovibrio',
    name: 'Bdellovibrio Stalker',
    latin: 'Bdellovibrio bacteriovorus',
    category: 'organism',
    role: 'Predator',
    sizeUm: 1.3,
    speed: 2.95,
    maxIntegrity: 60,
    threat: 0.85,
    honesty: 'Established',
    dateStamp: '~1.2 Ga',
    summary: 'A sleek amber-crimson comma predator that rockets across the drop to bore into Gram-negative prey and drain Δp.',
    ecology: 'Stalks wounded or rapid swimmers, orbits with a bright 0.9 s shimmer telegraph, then lunges at blistering speed.',
    gameplayTip: 'Hit F to tumble when its amber halo flares, or stun its motors with Tailocin Dart / T6SS Spear.',
    dayActivity: 0.8,
    nightActivity: 0.9,
    dnaReward: 32,
    biomassReward: 20,
    edible: true,
    symbiontEligible: false,
    bodyArchetype: 'comma',
    tintHex: 0xd96e4e,
    glowHex: 0xf5a87a,
    accentHex: 0xb83f2e,
    iconColor: hexCss(0xd96e4e),
    accentColor: hexCss(0xb83f2e),
    knowledgeUnlocks: ['t6ss_spear', 'o_antigen_remodel', 'tailocin_dart', 'flagellar_harpoon'],
  },
  {
    id: 'tetrahymena',
    name: 'Tetrahymena Ciliate Grazer',
    latin: 'Tetrahymena vorax',
    category: 'organism',
    role: 'Apex Grazer',
    sizeUm: 2.3,
    speed: 1.75,
    maxIntegrity: 135,
    threat: 0.95,
    honesty: 'Codon staging',
    dateStamp: '~0.8 Ga',
    summary: 'A compactly staged translucent lavender-aqua ciliate propelled by rippling rows of rim cilia and a sweeping oral groove.',
    ecology: 'Hunts smaller bacteria across the drop; telegraphs its lunge by pivoting its oral groove toward prey with a bright pulse.',
    gameplayTip: 'Capsule Cloak, Sphere form, or ROS Burst break its grab; weaken it with weapons before engulfing.',
    dayActivity: 0.75,
    nightActivity: 0.85,
    dnaReward: 42,
    biomassReward: 32,
    edible: true,
    symbiontEligible: false,
    bodyArchetype: 'ciliate',
    tintHex: 0xa999dc,
    glowHex: 0xa2e0eb,
    accentHex: 0x765ec2,
    iconColor: hexCss(0xa999dc),
    accentColor: hexCss(0x765ec2),
    knowledgeUnlocks: ['capsule_cloak', 'whole_cell_swallow', 'ros_burst', 'vesicle_decoys'],
  },
  {
    id: 'amoeba',
    name: 'Amoeba Micro-Drifter',
    latin: 'Acanthamoeba castellanii',
    category: 'organism',
    role: 'Engulfer',
    sizeUm: 2.1,
    speed: 0.68,
    maxIntegrity: 120,
    threat: 0.75,
    honesty: 'Codon staging',
    dateStamp: '~1.1 Ga',
    summary: 'A morphing translucent golden-sage protist extending flowing lobose pseudopods to wrap around unwary microbes.',
    ecology: 'Patrols detritus clumps and cellulose fibres where prey congregate; slow to turn but relentless in close quarters.',
    gameplayTip: 'Easy to outswim once spotted, and yields huge biomass and membrane insights if lysed or dissected.',
    dayActivity: 0.65,
    nightActivity: 0.85,
    dnaReward: 38,
    biomassReward: 28,
    edible: true,
    symbiontEligible: false,
    bodyArchetype: 'amoeba',
    tintHex: 0xbcc47a,
    glowHex: 0xe0e8a6,
    accentHex: 0x829140,
    iconColor: hexCss(0xbcc47a),
    accentColor: hexCss(0x829140),
    knowledgeUnlocks: ['excess_membrane', 'whole_cell_swallow', 'dissect_sequence', 'mscl_valves'],
  },
  {
    id: 'vibrio_lux',
    name: 'Vibrio fischeri Luminescer',
    latin: 'Aliivibrio fischeri',
    category: 'organism',
    role: 'Nocturnal Flocker',
    sizeUm: 1.7,
    speed: 1.85,
    maxIntegrity: 50,
    threat: 0.1,
    honesty: 'Established',
    dateStamp: '~0.9 Ga',
    summary: 'Tight schooling rods that stay ghostly sea-glass by day and ignite radiant cyan-blue lux bioluminescence at dusk and night.',
    ecology: 'Coordinates through quorum autoinducers; the denser the school after sunset, the brighter their living lantern.',
    gameplayTip: 'Scan a glowing nocturnal school to discount Quorum Bioluminescence (lux) in the Senses tree.',
    dayActivity: 0.4,
    nightActivity: 1.0,
    dnaReward: 26,
    biomassReward: 16,
    edible: true,
    symbiontEligible: false,
    bodyArchetype: 'rod',
    tintHex: 0x6cd0e3,
    glowHex: 0x4ae8fa,
    accentHex: 0x22a6c4,
    iconColor: hexCss(0x6cd0e3),
    accentColor: hexCss(0x22a6c4),
    knowledgeUnlocks: ['quorum_lux', 'proteorhodopsin', 'redox_o2_sense'],
  },
  {
    id: 'lytic_phage',
    name: 'T4-Class Lytic Phage',
    latin: 'Tevenvirinae (T4-class)',
    category: 'organism',
    role: 'Parasite',
    sizeUm: 0.85,
    speed: 1.70,
    maxIntegrity: 28,
    threat: 0.8,
    honesty: 'Codon staging',
    dateStamp: '~3.5 Ga',
    summary: 'A faceted crystalline violet-teal icosahedral hunter drawn to dense bacterial blooms — Kill the Winner in action.',
    ecology: 'Hovers near thriving clusters and locks onto exposed high-porin surfaces with a 1.2 s violet pulse before injecting.',
    gameplayTip: 'Countered by CRISPR Memory, Restriction-Modification, Capsule Cloak, O-Antigen Remodel, or Vesicle Decoys.',
    dayActivity: 0.85,
    nightActivity: 0.7,
    dnaReward: 30,
    biomassReward: 6,
    edible: false,
    symbiontEligible: false,
    bodyArchetype: 'phage',
    tintHex: 0x9170df,
    glowHex: 0x6cdcd2,
    accentHex: 0x6644c2,
    iconColor: hexCss(0x9170df),
    accentColor: hexCss(0x6644c2),
    knowledgeUnlocks: ['crispr_memory', 'restriction_mod', 'predator_chatter', 'e_dna_resonance'],
  },
];

export const SISTER_SPECIES = {
  id: 'hero_sister',
  name: 'Kin Sister Clone',
  latin: 'Escherichia coli (L-form kin)',
  category: 'organism',
  role: 'Kin Ally',
  sizeUm: 2.0,
  speed: 2.35,
  maxIntegrity: 95,
  threat: 0,
  honesty: 'Established',
  dateStamp: 'Generation kin',
  summary: 'A daughter cell born from your division that swims beside you, engages hostile threats, and preserves your lineage.',
  ecology: 'Shares your evolved resilience; if your own membrane lyses, consciousness continues seamlessly in your surviving sister.',
  gameplayTip: 'Reach 100% biomass and divide in the Evolution screen (T) to spawn another living extra life.',
  dayActivity: 1.0,
  nightActivity: 1.0,
  dnaReward: 0,
  biomassReward: 0,
  edible: false,
  symbiontEligible: false,
  bodyArchetype: 'rod',
  tintHex: 0x9fe6d4,
  glowHex: 0x74f2d8,
  accentHex: 0x2f9982,
  iconColor: hexCss(0x9fe6d4),
  accentColor: hexCss(0x2f9982),
  knowledgeUnlocks: [],
};

export const SPECIES_MAP = new Map(SPECIES_CATALOG.map((s) => [s.id, s]));
SPECIES_MAP.set(SISTER_SPECIES.id, SISTER_SPECIES);

// Initial population counts (42 living wild organisms total; sisters spawned dynamically up to 4).
const POPULATION = [
  ['ecoli_rod', 7],
  ['coccus_cluster', 5],
  ['methylobacterium', 4],
  ['spirillum', 4],
  ['cyanobacterium', 4],
  ['bdellovibrio', 4],
  ['tetrahymena', 2],
  ['amoeba', 2],
  ['vibrio_lux', 5],
  ['lytic_phage', 5],
];

const ARCHETYPE_FLAG = {
  rod: 0,
  spiral: 1,
  ciliate: 2,
  amoeba: 3,
  filament: 4,
  phage: 5,
  coccus: 6,
  comma: 7,
};

const HAS_FLAGELLUM = new Set(['ecoli_rod', 'methylobacterium', 'spirillum', 'bdellovibrio', 'vibrio_lux', 'hero_sister']);
const PREDATORS = new Set(['bdellovibrio', 'tetrahymena', 'amoeba', 'lytic_phage']);

// ------------------------------------------------------------------------------------- SpatialHash
// 6 µm spatial hash grid using packed 30-bit integer keys and pooled bucket arrays (zero GC/frame).
export class SpatialHash {
  constructor(cellSize = 6) {
    this.cellSize = cellSize;
    this.invCell = 1 / cellSize;
    this.buckets = new Map();
    this._usedKeys = [];
    this._pool = [];
  }

  _key(ix, iy, iz) {
    const x = Math.min(Math.max(ix + 512, 0), 1023);
    const y = Math.min(Math.max(iy + 512, 0), 1023);
    const z = Math.min(Math.max(iz + 512, 0), 1023);
    return x | (y << 10) | (z << 20);
  }

  clear() {
    const used = this._usedKeys;
    for (let i = 0; i < used.length; i++) {
      const arr = this.buckets.get(used[i]);
      if (arr) {
        arr.length = 0;
        this._pool.push(arr);
      }
      this.buckets.delete(used[i]);
    }
    used.length = 0;
  }

  insert(agent) {
    const inv = this.invCell;
    const p = agent.position;
    const k = this._key(Math.floor(p.x * inv), Math.floor(p.y * inv), Math.floor(p.z * inv));
    let arr = this.buckets.get(k);
    if (!arr) {
      arr = this._pool.length > 0 ? this._pool.pop() : [];
      this.buckets.set(k, arr);
      this._usedKeys.push(k);
    }
    arr.push(agent);
  }

  queryRadius(pos, r, out = []) {
    out.length = 0;
    const inv = this.invCell;
    const pad = r + 1.6; // cover largest organism radius
    const x0 = Math.floor((pos.x - pad) * inv);
    const x1 = Math.floor((pos.x + pad) * inv);
    const y0 = Math.floor((pos.y - pad) * inv);
    const y1 = Math.floor((pos.y + pad) * inv);
    const z0 = Math.floor((pos.z - pad) * inv);
    const z1 = Math.floor((pos.z + pad) * inv);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iy = y0; iy <= y1; iy++) {
        for (let iz = z0; iz <= z1; iz++) {
          const arr = this.buckets.get(this._key(ix, iy, iz));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const a = arr[i];
            if (!a.alive) continue;
            const dx = a.position.x - pos.x;
            const dy = a.position.y - pos.y;
            const dz = a.position.z - pos.z;
            const lim = r + a.radius;
            if (dx * dx + dy * dy + dz * dz <= lim * lim) out.push(a);
          }
        }
      }
    }
    return out;
  }
}

// ------------------------------------------------------------------------------------- Crafted Low-Poly Archetype Geometries
const _gUp = new THREE.Vector3(0, 1, 0);
const _gDir = new THREE.Vector3();
const _gMid = new THREE.Vector3();
const _gQuat = new THREE.Quaternion();

function setSmoothRadialNormals(geo, cx = 0, cy = 0, cz = 0, sx = 1, sy = 1, sz = 1) {
  const pos = geo.attributes.position;
  const norms = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let nx = (pos.getX(i) - cx) * sx;
    let ny = (pos.getY(i) - cy) * sy;
    let nz = (pos.getZ(i) - cz) * sz;
    const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
    norms[i * 3] = nx * inv;
    norms[i * 3 + 1] = ny * inv;
    norms[i * 3 + 2] = nz * inv;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(norms, 3));
  return geo;
}

function weldCoincidentNormals(geo) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  if (!pos || !norm) return geo;
  const accum = new Map();
  const keys = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    keys[i] = k;
    let sum = accum.get(k);
    if (!sum) {
      sum = [0, 0, 0];
      accum.set(k, sum);
    }
    sum[0] += norm.getX(i);
    sum[1] += norm.getY(i);
    sum[2] += norm.getZ(i);
  }
  for (let i = 0; i < pos.count; i++) {
    const s = accum.get(keys[i]);
    const inv = 1 / (Math.hypot(s[0], s[1], s[2]) || 1);
    norm.setXYZ(i, s[0] * inv, s[1] * inv, s[2] * inv);
  }
  norm.needsUpdate = true;
  return geo;
}

function makeStrut(pA, pB, rA, rB, radialSegments = 3) {
  _gDir.subVectors(pB, pA);
  const len = _gDir.length();
  const geo = new THREE.CylinderGeometry(rB, rA, len, radialSegments, 1, true);
  _gQuat.setFromUnitVectors(_gUp, _gDir.normalize());
  geo.applyQuaternion(_gQuat);
  _gMid.addVectors(pA, pB).multiplyScalar(0.5);
  geo.translate(_gMid.x, _gMid.y, _gMid.z);
  geo.computeVertexNormals();
  return geo;
}

function prepForMerge(geo) {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}

function safeMerge(geos) {
  const prepped = geos.map(prepForMerge);
  const merged = mergeGeometries(prepped, false);
  for (const g of prepped) g.dispose();
  merged.computeBoundingSphere();
  return merged;
}

function buildArchetypeGeometries() {
  // 1. Rod: Lathe-sculpted slightly asymmetric organic capsule along +Z (160 tris)
  const rodPts = [
    new THREE.Vector2(0.001, -0.88),
    new THREE.Vector2(0.255, -0.78),
    new THREE.Vector2(0.388, -0.56),
    new THREE.Vector2(0.415, -0.26),
    new THREE.Vector2(0.402, 0.02),
    new THREE.Vector2(0.424, 0.30),
    new THREE.Vector2(0.390, 0.57),
    new THREE.Vector2(0.252, 0.78),
    new THREE.Vector2(0.001, 0.88),
  ];
  const rod = new THREE.LatheGeometry(rodPts, 10);
  rod.rotateX(Math.PI / 2);
  {
    const pos = rod.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const u = THREE.MathUtils.clamp((z + 0.88) / 1.76, 0, 1);
      // Subtle organic bend so rods never read as rigid machine cylinders
      pos.setX(i, pos.getX(i) + Math.sin(u * Math.PI) * 0.022);
    }
    rod.computeVertexNormals();
    weldCoincidentNormals(rod);
  }
  rod.deleteAttribute('uv');

  // 2. Coccus cluster: dividing diplococcus pair (flattened contact septum) + triad sphere (240 tris)
  const makeCoccusLobe = (r, septSign, tx, ty, tz) => {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      if (septSign !== 0 && x * septSign > 0) {
        pos.setX(i, x * 0.72);
      }
    }
    // Smooth outward normals respecting septum flattening before translating
    setSmoothRadialNormals(g, 0, 0, 0, septSign !== 0 ? 1.12 : 1.0, 1.0, 1.0);
    g.translate(tx, ty, tz);
    return g;
  };
  const c1 = makeCoccusLobe(0.32, 1, -0.21, 0.01, 0.06);
  const c2 = makeCoccusLobe(0.31, -1, 0.21, -0.02, -0.05);
  const c3 = makeCoccusLobe(0.25, 0, -0.02, 0.25, -0.17);
  const coccus = safeMerge([c1, c2, c3]);

  // 3. Spiral (Spirillum): tapered 2.8-turn smooth corkscrew along Z with pinched tips (240 tris)
  const spiralPts = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const ang = u * TAU * 2.8;
    const taper = Math.sin(u * Math.PI);
    const rr = 0.22 * (0.38 + 0.62 * taper);
    spiralPts.push(new THREE.Vector3(Math.cos(ang) * rr, Math.sin(ang) * rr, (u - 0.5) * 2.12));
  }
  const spiralCurve = new THREE.CatmullRomCurve3(spiralPts);
  const spiralSegs = 20;
  const spiralRadSegs = 6;
  const spiral = new THREE.TubeGeometry(spiralCurve, spiralSegs, 0.118, spiralRadSegs, false);
  {
    const pos = spiral.attributes.position;
    const ringVerts = spiralRadSegs + 1;
    for (let r = 0; r <= spiralSegs; r++) {
      const u = r / spiralSegs;
      const center = spiralCurve.getPointAt(u);
      const s = r === 0 || r === spiralSegs ? 0.06 : 0.36 + 0.7 * Math.pow(Math.sin(u * Math.PI), 0.52);
      for (let j = 0; j < ringVerts; j++) {
        const idx = r * ringVerts + j;
        pos.setXYZ(
          idx,
          center.x + (pos.getX(idx) - center.x) * s,
          center.y + (pos.getY(idx) - center.y) * s,
          center.z + (pos.getZ(idx) - center.z) * s,
        );
      }
    }
    spiral.computeVertexNormals();
    weldCoincidentNormals(spiral);
  }
  spiral.deleteAttribute('uv');

  // 4. Comma (Bdellovibrio): sleek curved vibrio with translucent boring anterior nose (168 tris)
  const commaPts = [
    new THREE.Vector3(-0.08, -0.01, -0.64),
    new THREE.Vector3(0.11, 0.04, -0.26),
    new THREE.Vector3(0.17, 0.05, 0.10),
    new THREE.Vector3(0.10, 0.01, 0.42),
    new THREE.Vector3(-0.06, -0.04, 0.68),
  ];
  const commaCurve = new THREE.CatmullRomCurve3(commaPts);
  const commaSegs = 14;
  const commaRadSegs = 6;
  const comma = new THREE.TubeGeometry(commaCurve, commaSegs, 0.205, commaRadSegs, false);
  {
    const pos = comma.attributes.position;
    const ringVerts = commaRadSegs + 1;
    for (let r = 0; r <= commaSegs; r++) {
      const u = r / commaSegs;
      const center = commaCurve.getPointAt(u);
      const s =
        r === 0
          ? 0.06
          : r === commaSegs
            ? 0.04
            : 0.34 + 0.76 * Math.sin(Math.pow(u, 0.72) * Math.PI);
      for (let j = 0; j < ringVerts; j++) {
        const idx = r * ringVerts + j;
        pos.setXYZ(
          idx,
          center.x + (pos.getX(idx) - center.x) * s,
          center.y + (pos.getY(idx) - center.y) * s,
          center.z + (pos.getZ(idx) - center.z) * s,
        );
      }
    }
    comma.computeVertexNormals();
    weldCoincidentNormals(comma);
  }
  comma.deleteAttribute('uv');

  // 5. Ciliate (Tetrahymena): sculpted pyriform ovoid (18x12 = 396 tris) with ±Z aligned poles, oral groove & kinety ribs
  const ciliate = new THREE.SphereGeometry(0.62, 18, 12);
  ciliate.rotateX(Math.PI * 0.5); // align sphere poles to ±Z swimming axis (eliminates broad-flank polar pinch)
  {
    const pos = ciliate.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const zn = THREE.MathUtils.clamp(z / 0.62, -1, 1);
      const theta = Math.atan2(y, x);
      // Graceful pyriform silhouette: pointed anterior (+Z), fuller rounded posterior (-Z)
      const pear = 1.02 - 0.22 * zn - 0.08 * zn * zn + 0.04 * zn * zn * zn;
      const kinety = 1.0 + 0.01 * Math.cos(theta * 14.0) * (1.0 - zn * zn);
      x *= 0.85 * pear * kinety;
      y *= 0.78 * pear * kinety;
      z *= 1.44;
      // Deeply carved curved peristomial oral groove on the upper-anterior flank + subtle raised lip
      const gx = x - (0.06 - 0.10 * zn);
      const gy = y - 0.32;
      const gz = z - 0.34;
      const groove = Math.exp(-(gx * gx * 13.5 + gy * gy * 10.5 + gz * gz * 5.2));
      const lipRing = Math.exp(-(gx * gx * 5.5 + gy * gy * 5.0 + gz * gz * 2.8)) - groove;
      x -= groove * 0.11 - lipRing * 0.025;
      y -= groove * 0.21 - lipRing * 0.032;
      z -= groove * 0.05;
      pos.setXYZ(i, x, y, z);
    }
    ciliate.computeVertexNormals();
    weldCoincidentNormals(ciliate);
  }
  ciliate.deleteAttribute('uv');

  // 6. Amoeba (Acanthamoeba): smooth 18x14 sphere (468 tris) sculpted dynamically by 4 lobose pseudopods
  const amoeba = new THREE.SphereGeometry(0.66, 18, 14);
  amoeba.scale(1.0, 0.84, 1.0);
  amoeba.computeVertexNormals();
  weldCoincidentNormals(amoeba);
  amoeba.deleteAttribute('uv');

  // 7. Filament (Cyanobacterium): continuous 8x20 Lathe-sculpted 5-cell beaded trichome (320 tris)
  const filPts = [];
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    const y = (u - 0.5) * 2.16;
    let r;
    if (i === 0 || i === 20) {
      r = 0.002;
    } else {
      const endTaper = 0.88 + 0.12 * Math.sin(u * Math.PI);
      const mod = i % 4;
      if (mod === 0) r = 0.148 * endTaper;       // pinched intercellular cross-septum
      else if (mod === 2) r = 0.268 * endTaper;  // plump barrel cell equator
      else r = 0.236 * endTaper;                 // rounded cell shoulder
    }
    filPts.push(new THREE.Vector2(r, y));
  }
  const filament = new THREE.LatheGeometry(filPts, 8);
  filament.rotateX(Math.PI / 2);
  {
    const pos = filament.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = THREE.MathUtils.clamp((pos.getZ(i) + 1.08) / 2.16, 0, 1);
      pos.setX(i, pos.getX(i) + Math.sin(u * Math.PI) * 0.045);
    }
    filament.computeVertexNormals();
    weldCoincidentNormals(filament);
  }
  filament.deleteAttribute('uv');

  // 8. Phage (T4-class): faceted prolate capsid + collar + ribbed sheath + hex baseplate + 6 jointed fibres (152 tris)
  const pParts = [];
  const head = new THREE.IcosahedronGeometry(0.28, 0);
  head.scale(0.90, 0.90, 1.24);
  head.translate(0, 0, 0.36);
  head.computeVertexNormals(); // intentional crisp crystalline capsid facets
  pParts.push(head);

  const collar = new THREE.CylinderGeometry(0.095, 0.085, 0.055, 6, 1, true);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 0, 0.045);
  collar.computeVertexNormals();
  pParts.push(collar);

  const sheath = new THREE.CylinderGeometry(0.056, 0.050, 0.36, 6, 2, true);
  {
    const pos = sheath.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getY(i)) < 0.05) {
        pos.setX(i, pos.getX(i) * 1.16);
        pos.setZ(i, pos.getZ(i) * 1.16);
      }
    }
  }
  sheath.rotateX(Math.PI / 2);
  sheath.translate(0, 0, -0.15);
  sheath.computeVertexNormals();
  pParts.push(sheath);

  const baseplate = new THREE.CylinderGeometry(0.115, 0.095, 0.05, 6, 1, false);
  baseplate.rotateX(Math.PI / 2);
  baseplate.translate(0, 0, -0.345);
  baseplate.computeVertexNormals();
  pParts.push(baseplate);

  const hip = new THREE.Vector3();
  const knee = new THREE.Vector3();
  const foot = new THREE.Vector3();
  for (let k = 0; k < 6; k++) {
    const ang = (k / 6) * TAU;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    hip.set(ca * 0.095, sa * 0.095, -0.34);
    knee.set(ca * 0.24, sa * 0.24, -0.22);
    foot.set(ca * 0.34, sa * 0.34, -0.56);
    pParts.push(makeStrut(hip, knee, 0.015, 0.012, 3));
    pParts.push(makeStrut(knee, foot, 0.012, 0.006, 3));
  }
  const phage = safeMerge(pParts);

  // 9. Shared helical flagellum: smooth tapered 4-sided sinuous whip along -Z (80 tris)
  const flagPts = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    const ang = u * TAU * 2.1;
    const amp = 0.02 + 0.125 * u;
    flagPts.push(new THREE.Vector3(Math.cos(ang) * amp, Math.sin(ang) * amp, -u * 1.95));
  }
  const flagCurve = new THREE.CatmullRomCurve3(flagPts);
  const flagSegs = 10;
  const flagRadSegs = 4;
  const flagellum = new THREE.TubeGeometry(flagCurve, flagSegs, 0.024, flagRadSegs, false);
  {
    const pos = flagellum.attributes.position;
    const ringVerts = flagRadSegs + 1;
    for (let r = 0; r <= flagSegs; r++) {
      const u = r / flagSegs;
      const center = flagCurve.getPointAt(u);
      const taper = 1.15 * (1.0 - 0.84 * u);
      for (let j = 0; j < ringVerts; j++) {
        const idx = r * ringVerts + j;
        pos.setXYZ(
          idx,
          center.x + (pos.getX(idx) - center.x) * taper,
          center.y + (pos.getY(idx) - center.y) * taper,
          center.z + (pos.getZ(idx) - center.z) * taper,
        );
      }
    }
    flagellum.computeVertexNormals();
  }
  flagellum.deleteAttribute('uv');

  // 10. Shared soft optical halo sphere with smooth radial normals (80 tris)
  const halo = new THREE.IcosahedronGeometry(1.0, 1);
  setSmoothRadialNormals(halo);
  halo.deleteAttribute('uv');

  return { rod, coccus, spiral, comma, ciliate, amoeba, filament, phage, flagellum, halo };
}

// ------------------------------------------------------------------------------------- Wet-Mount Translucent Microbe Shaders
const SHELL_VERT = /* glsl */ `
  uniform float uTime;
  attribute vec3 aTint;
  attribute vec3 aGlow;
  attribute vec4 aState; // x: phase, y: dmgFlash, z: telegraph, w: glowStrength
  attribute vec4 aMorph; // x: thrust, y: archFlag, z: integrityRatio, w: squish

  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vTint;
  varying vec3 vGlow;
  varying vec4 vState;
  varying vec3 vLocalPos;
  varying vec3 vLocalRay;
  varying float vArch;
  varying float vDist;
  varying float vExtra;

  // Flowing 4-lobe lobose pseudopod field for Acanthamoeba (used for finite-difference normals)
  float amoebaDisp(vec3 dir, float t, float ph) {
    vec3 d1 = normalize(vec3(sin(t * 0.48 + ph), cos(t * 0.36 + ph * 1.3), sin(t * 0.42 - ph)));
    vec3 d2 = normalize(vec3(cos(t * 0.54 - ph), sin(t * 0.32 + ph), cos(t * 0.46 + ph)));
    vec3 d3 = normalize(vec3(-sin(t * 0.40 + ph), -cos(t * 0.44 - ph), 0.72));
    vec3 d4 = normalize(vec3(cos(t * 0.35 + ph * 0.7), -sin(t * 0.50 + ph), -0.68));
    float l1 = max(0.0, dot(dir, d1));
    float l2 = max(0.0, dot(dir, d2));
    float l3 = max(0.0, dot(dir, d3));
    float l4 = max(0.0, dot(dir, d4));
    float lobes = pow(l1, 3.2) * 0.42 + pow(l2, 3.2) * 0.36 + pow(l3, 3.4) * 0.30 + pow(l4, 3.4) * 0.25;
    float tipMask = smoothstep(0.10, 0.34, lobes);
    float rimTremor = sin(dir.x * 22.0 + dir.y * 19.0 + t * 7.2 + ph) * 0.011 * tipMask;
    return lobes + rimTremor;
  }

  // Metachronal ciliary ripple field for Tetrahymena (tapered smoothly near ±Z poles)
  float ciliateWave(vec3 q, float t, float ph) {
    float poleDamp = 1.0 - smoothstep(0.58, 0.88, abs(q.z));
    float az = atan(q.y, q.x + 1e-5);
    float w1 = sin(q.z * 16.0 - t * 9.5 + ph + az * 2.0) * 0.017;
    float w2 = sin(q.z * 28.0 - t * 14.5 + ph * 1.7 - az * 3.0) * 0.006;
    return (w1 + w2) * poleDamp;
  }

  void main() {
    vec3 p = position;
    vec3 n = normal;
    float ph = aState.x;
    float dmg = aState.y;
    float tel = aState.z;
    float thrust = aMorph.x;
    float arch = aMorph.y;
    float squish = aMorph.w;
    float t = uTime;
    float extra = 0.0;

    // Multi-frequency Brownian cortical micro-tremble (damped on rigid crystalline phage capsid)
    float isPhage = (arch > 4.5 && arch < 5.5) ? 1.0 : 0.0;
    float flex = mix(1.0, 0.14, isPhage);
    float wob = sin(t * 2.0 + ph + p.z * 3.1) * 0.014 * flex;
    float tr1 = sin(p.x * 16.0 + p.z * 19.0 + t * 5.6 + ph * 1.7);
    float tr2 = cos(p.y * 18.0 - p.z * 14.0 + t * 7.3 - ph * 1.3);
    float tr3 = sin((p.x - p.y) * 23.0 + t * 9.1 + ph * 2.3);
    float tremble = (tr1 * 0.45 + tr2 * 0.35 + tr3 * 0.20) * 0.008 * flex;
    p += n * tremble;

    // Subtle hydrodynamic elongation on motile cells (skip rigid phage and spherical coccus)
    float streamMask = (arch > 4.5 && arch < 6.5) ? 0.0 : 1.0;
    p.xy *= 1.0 + wob - 0.055 * thrust * streamMask * smoothstep(0.0, -0.9, p.z);
    p.z *= 1.0 + 0.065 * thrust * streamMask;

    // Per-archetype kinematics (finite-difference displaced normals ONLY for ciliate & amoeba per perf guardrail)
    if (arch > 0.15 && arch < 0.5) {
      // Vibrio subtle curved banana-rod flex
      p.x += (0.08 + 0.025 * sin(t * 2.6 + ph)) * (p.z * p.z - 0.24);
    } else if (arch > 0.5 && arch < 1.5) {
      // Spirillum calm corkscrew rotation
      float ang = t * (2.6 + thrust * 3.8) + ph;
      float c = cos(ang), s = sin(ang);
      p.xy = mat2(c, -s, s, c) * p.xy;
      n.xy = mat2(c, -s, s, c) * n.xy;
    } else if (arch > 1.5 && arch < 2.5) {
      // Tetrahymena metachronal longitudinal kinety ripple + finite-difference displaced normal
      vec3 upRef = abs(n.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 t1 = normalize(cross(upRef, n));
      vec3 t2 = cross(n, t1);
      float eps = 0.045;
      float w0 = ciliateWave(p, t, ph);
      float w1 = ciliateWave(p + t1 * eps, t, ph);
      float w2 = ciliateWave(p + t2 * eps, t, ph);
      vec3 p0 = p + n * w0;
      vec3 p1 = (p + t1 * eps) + n * w1;
      vec3 p2 = (p + t2 * eps) + n * w2;
      vec3 dn = normalize(cross(p1 - p0, p2 - p0) + vec3(1e-5));
      if (dot(dn, n) < 0.0) dn = -dn;
      p = p0;
      n = dn;
      extra = w0;
    } else if (arch > 2.5 && arch < 3.5) {
      // Acanthamoeba 4 flowing lobose pseudopods + analytical finite-difference displaced normal
      vec3 dir = normalize(p + vec3(1e-5));
      float r0 = length(p);
      float disp = amoebaDisp(dir, t, ph);
      vec3 upRef = abs(dir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 t1 = normalize(cross(upRef, dir));
      vec3 t2 = cross(dir, t1);
      float eps = 0.06;
      vec3 dir1 = normalize(dir + t1 * eps);
      vec3 dir2 = normalize(dir + t2 * eps);
      vec3 p0 = dir * (r0 + disp);
      vec3 p1 = dir1 * (r0 + amoebaDisp(dir1, t, ph));
      vec3 p2 = dir2 * (r0 + amoebaDisp(dir2, t, ph));
      vec3 dn = normalize(cross(p1 - p0, p2 - p0) + vec3(1e-5));
      if (dot(dn, dir) < 0.0) dn = -dn;
      p = p0;
      n = dn;
      extra = disp;
    } else if (arch > 3.5 && arch < 4.5) {
      // Cyanobacterial filament serene S-sway
      p.x += sin(p.z * 2.5 + t * 1.15 + ph) * 0.055;
      p.y += cos(p.z * 2.1 - t * 0.95 + ph) * 0.038;
    } else if (arch > 4.5 && arch < 5.5) {
      // Phage tail sheath & jointed fibre spring vibration when homing/telegraphing
      float tailMask = smoothstep(0.08, -0.32, p.z);
      p.xy *= 1.0 + tailMask * (0.04 + 0.16 * tel) * sin(t * 14.0 + ph);
    } else if (arch > 6.5) {
      // Bdellovibrio comma predatory membrane tremor during telegraph
      p += n * sin(p.z * 24.0 - t * 22.0 + ph) * tel * 0.018;
    }

    // Telegraph pulse & combat damage quiver
    if (tel > 0.01) {
      p *= 1.0 + tel * 0.055 * sin(t * 14.0 + ph);
    }
    if (dmg > 0.01) {
      p += n * sin(p.z * 9.0 + t * 34.0) * dmg * 0.05;
    }
    // Endocytic squish as prey is drawn into hero membrane cup
    if (squish > 0.01) {
      p.xy *= mix(1.0, 0.72, squish);
      p.z *= mix(1.0, 0.82, squish);
    }

    mat3 instRotScale = mat3(modelMatrix) * mat3(instanceMatrix);
    vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vN = normalize(instRotScale * n);
    vV = cameraPosition - wp.xyz;
    vDist = length(vV);
    // Inward local view ray direction (row-vector * mat3 = transpose(M) * v, GLSL ES 1.00 safe)
    vLocalRay = normalize(((wp.xyz - cameraPosition) * instRotScale) + vec3(1e-6));
    vTint = aTint;
    vGlow = aGlow;
    vState = aState;
    vLocalPos = p;
    vArch = arch;
    vExtra = extra;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SHELL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSky;
  uniform vec3 uMid;
  uniform vec3 uDeep;
  uniform vec3 uFog;
  uniform vec3 uShearDir;
  uniform float uLight;
  uniform float uNight;
  uniform float uEmit;

  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vTint;
  varying vec3 vGlow;
  varying vec4 vState;
  varying vec3 vLocalPos;
  varying vec3 vLocalRay;
  varying float vArch;
  varying float vDist;
  varying float vExtra;

  // Muted pearlescent thin-film interference tint
  vec3 thinFilm(float f) {
    float p = 6.28318 * (1.25 * (1.0 - f) + 0.15);
    return 0.5 + 0.5 * cos(p + vec3(0.0, 2.1, 4.2));
  }

  // Analytic 3D internal ellipsoid intersection along inward local view ray (real 3D parallax)
  float rayEllipsoid(vec3 ro, vec3 rd, vec3 center, vec3 radii, out vec3 hitN, out vec3 hitP) {
    vec3 oc = center - ro;
    float t = dot(oc, rd);
    vec3 pClosest = ro + rd * max(t, 0.0);
    vec3 q = (pClosest - center) / radii;
    float d2 = dot(q, q);
    float inFront = smoothstep(-0.14, 0.04, t);
    float zLift = sqrt(max(1.0 - d2, 0.0));
    hitP = pClosest - rd * zLift * min(radii.x, min(radii.y, radii.z));
    hitN = normalize(q - rd * zLift + vec3(1e-5));
    return smoothstep(1.04, 0.20, d2) * inFront;
  }

  // Soft volumetric 3D Gaussian cloud along inward local view ray (chromatin / endoplasm / core)
  float rayCloud(vec3 ro, vec3 rd, vec3 center, vec3 radii, float sharpness, out vec3 pMid) {
    vec3 oc = center - ro;
    float t = dot(oc, rd);
    pMid = ro + rd * max(t, 0.0);
    vec3 q = (pMid - center) / radii;
    return exp(-dot(q, q) * sharpness) * smoothstep(-0.14, 0.04, t);
  }

  // Non-orthogonal organic protoplasm granulation (zero axis-aligned plaid grid)
  float organicGranules(vec3 q, float t, float ph) {
    float a = sin(dot(q, vec3(13.1, 17.7, -9.3)) - t * 1.15 + ph);
    float b = cos(dot(q, vec3(-11.4, 15.2, 19.8)) + t * 0.95 - ph * 1.3);
    float c = sin(dot(q, vec3(18.5, -12.9, 14.1)) - t * 1.35 + a * 0.9);
    float d = cos(dot(q, vec3(-24.2, -16.8, 21.4)) + t * 1.5 + b * 0.8 + ph);
    return clamp(0.5 + 0.24 * a * b + 0.18 * c + 0.14 * d, 0.0, 1.0);
  }

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(vV);
    if (!gl_FrontFacing) n = -n;
    vec3 ro = vLocalPos;
    vec3 rd = normalize(vLocalRay + vec3(1e-6));

    float ph = vState.x;
    float dmg = vState.y;
    float tel = vState.z;
    float glowAmt = vState.w;
    float isPhage = (vArch > 4.5 && vArch < 5.5) ? 1.0 : 0.0;
    float dayScale = 0.34 + 0.66 * uLight;

    // Subtle fragment-level cortical micro-shimmer on living lipid membranes
    if (isPhage < 0.5) {
      vec3 ripple = vec3(
        sin(dot(ro, vec3(28.0, 14.0, -19.0)) + uTime * 4.1 + ph),
        cos(dot(ro, vec3(-17.0, 29.0, 15.0)) - uTime * 3.7 + ph * 1.3),
        sin(dot(ro, vec3(16.0, -18.0, 27.0)) + uTime * 4.5 - ph)
      );
      n = normalize(n + ripple * 0.048);
    }

    float facing = clamp(abs(dot(n, v)), 0.0, 1.0);
    float fres = pow(max(1.0 - facing, 0.0), 2.3);
    float rimBand = pow(max(1.0 - facing, 0.0), 3.15);
    // Double-contour periplasmic optical band echoing the hero bilayer
    float innerRim = smoothstep(0.16, 0.34, facing) * smoothstep(0.56, 0.34, facing) * 0.26;

    // Nomarski DIC optical shear relief (concentrated along curved edges, crystal-clear face-on)
    vec3 shear = normalize(uShearDir + vec3(1e-5));
    float dic = dot(n, shear) * (0.18 + 0.82 * (1.0 - facing));

    // Glassy wet-mount membrane shading: strongly attenuate face-on diffuse fill so centers stay jewel-clear
    float sunWrap = dot(n, uSunDir) * 0.5 + 0.5;
    vec3 hemi = mix(uDeep, uSky, n.y * 0.5 + 0.5);
    float rimWeight = mix(0.22, 1.0, fres);
    vec3 baseLit = vTint * (0.34 * hemi + 0.68 * uSunColor * sunWrap * sunWrap) * dayScale * rimWeight;
    vec3 gelTint = mix(uMid, vTint, 0.45) * dayScale * 0.24;

    // Warm backlit subsurface scattering through translucent cytoplasm
    float backDot = pow(max(dot(-v, uSunDir), 0.0), 2.4);
    float sssMask = backDot * (0.28 + 0.72 * pow(max(1.0 - facing, 0.0), 1.45)) * (0.22 + 0.78 * uLight);
    vec3 sssCol = mix(vTint, vec3(1.0, 0.90, 0.68), 0.44) * sssMask * 0.72;

    // Subtle muted pearlescent thin-film (0.22 weight) on outer + inner bilayer rims
    vec3 film = mix(vec3(1.0), thinFilm(facing), 0.22) * mix(uSunColor, uSky, 0.48) * (0.26 + 0.54 * uLight);

    vec3 col = baseLit + gelTint + sssCol + film * (fres * 0.68 + innerRim * 0.48);
    col += mix(uSky, uSunColor, 0.55) * dic * 0.34 * (0.38 + 0.62 * uLight);

    // Per-archetype 3D volumetric internal anatomy floating inside glass-clear membranes
    float core = pow(max(facing, 0.001), 1.9);
    float centerAlpha = 0.17;
    float orgAlpha = 0.0;
    float emitBand = 1.0;
    vec3 hN = vec3(0.0, 1.0, 0.0);
    vec3 hP = vec3(0.0);
    vec3 pMid = vec3(0.0);

    if (vArch < 0.5) {
      // ROD (E. coli, Methylobacterium, Vibrio, Kin Sister): floating coiled ochre nucleoid + polar storage pearls
      float drift = sin(uTime * 0.55 + ph) * 0.03;
      float n1 = rayCloud(ro, rd, vec3(drift, -0.02, -0.18), vec3(0.18, 0.18, 0.34), 1.55, pMid);
      float n2 = rayCloud(ro, rd, vec3(-drift, 0.03, 0.20), vec3(0.17, 0.17, 0.32), 1.65, hP);
      float fib = 0.58 + 0.42 * sin(dot(pMid, vec3(14.0, -11.0, 19.0)) + uTime * 0.8 + ph)
                * cos(dot(pMid, vec3(-12.0, 17.0, 13.0)) - ph);
      float nuc = clamp((n1 + n2 * 0.85) * fib, 0.0, 1.0);
      vec3 nucCol = mix(vec3(0.88, 0.65, 0.28), vTint * 0.92, 0.25) * (0.48 + 0.62 * uLight);
      col = mix(col, nucCol, nuc * 0.72);
      orgAlpha += nuc * 0.30;

      // Pair of refractile polar storage granules (poly-P / glycogen pearls)
      float g1 = rayEllipsoid(ro, rd, vec3(0.08, -0.05, 0.46), vec3(0.095, 0.095, 0.095), hN, hP);
      float g2 = rayEllipsoid(ro, rd, vec3(-0.07, 0.06, -0.44), vec3(0.085, 0.085, 0.085), hN, hP);
      float granPearls = clamp(g1 + g2, 0.0, 1.0);
      float pearlLit = 0.55 + 0.45 * max(dot(hN, vec3(0.4, 0.8, 0.4)), 0.0);
      col = mix(col, vec3(0.86, 0.78, 0.96) * pearlLit * dayScale + vec3(0.18, 0.16, 0.22) * uLight, granPearls * 0.68);
      orgAlpha += granPearls * 0.26;

      if (vArch > 0.15) {
        // Vibrio diffuse internal cyan-aqua lux cytoplasm
        emitBand = 0.82 + 0.42 * nuc;
      }
      centerAlpha = 0.16;
    } else if (vArch > 5.5 && vArch < 6.5) {
      // COCCUS (Micrococcus): crisp hyaline dividing septation ring + 3D golden lipid droplets in each sphere
      float sept = exp(-abs(ro.x) * 20.0) * smoothstep(0.34, 0.05, abs(ro.y));
      col += mix(uSunColor, vec3(0.95, 0.99, 0.95), 0.55) * sept * 0.56 * dayScale;
      orgAlpha += sept * 0.22;

      float d1 = rayEllipsoid(ro, rd, vec3(-0.22, 0.02, 0.06), vec3(0.13, 0.13, 0.13), hN, hP);
      float d2 = rayEllipsoid(ro, rd, vec3(0.22, -0.02, -0.05), vec3(0.125, 0.125, 0.125), hN, hP);
      float d3 = rayEllipsoid(ro, rd, vec3(-0.02, 0.25, -0.17), vec3(0.10, 0.10, 0.10), hN, hP);
      float lipids = clamp(d1 + d2 + d3, 0.0, 1.0);
      float lipLit = 0.55 + 0.45 * max(dot(hN, vec3(0.4, 0.8, 0.4)), 0.0);
      col = mix(col, vec3(0.96, 0.80, 0.38) * lipLit * (0.45 + 0.65 * uLight), lipids * 0.78);
      orgAlpha += lipids * 0.34;
      centerAlpha = 0.17;
    } else if (vArch > 0.5 && vArch < 1.5) {
      // SPIRAL (Spirillum): glass-clear corkscrew with luminous axial cytoplasm & sparkling polar flagellar tufts
      float helixCore = pow(max(facing, 0.001), 1.35) * (0.62 + 0.38 * sin(ro.z * 16.0 + ph));
      float polarTuft = smoothstep(0.74, 1.04, abs(ro.z));
      col = mix(col, mix(vTint, vec3(0.90, 0.82, 0.52), 0.35) * dayScale, helixCore * 0.42);
      col += mix(vGlow, uSunColor, 0.45) * polarTuft * (0.35 + 0.28 * sin(uTime * 11.0 + ph)) * dayScale;
      orgAlpha += helixCore * 0.22 + polarTuft * 0.16;
      centerAlpha = 0.18;
    } else if (vArch > 6.5) {
      // COMMA (Bdellovibrio): crystalline clear boring anterior tip + coiled terracotta-ochre rear nucleoid
      float nose = smoothstep(0.22, 0.62, ro.z);
      float rearNuc = rayCloud(ro, rd, vec3(0.10, 0.03, -0.10), vec3(0.14, 0.14, 0.28), 1.65, pMid);
      col = mix(col, vec3(0.84, 0.44, 0.22) * (0.48 + 0.62 * uLight), rearNuc * 0.72);
      col += mix(vGlow, vec3(0.98, 0.96, 0.90), 0.52) * nose * (0.25 + 0.48 * fres) * dayScale;
      orgAlpha += rearNuc * 0.32 + nose * 0.08;
      centerAlpha = mix(0.18, 0.13, nose);
    } else if (vArch > 1.5 && vArch < 2.5) {
      // CILIATE (Tetrahymena): beating translucent cilia-halo fringe + 3D bean macronucleus, pulsing CV & food vacuoles
      float poleDamp = 1.0 - smoothstep(0.62, 0.90, abs(ro.z));
      float az = atan(ro.y, ro.x + 1e-5);
      float ciliaBeat = 0.52 + 0.48 * sin(ro.z * 32.0 - uTime * 13.5 + ph + az * 14.0);
      col += mix(vGlow, vec3(0.92, 0.98, 1.0), 0.55) * rimBand * (0.55 + 0.75 * ciliaBeat) * poleDamp * (0.45 + 0.55 * uLight);

      // Subtle optical recess inside upper-anterior peristomial oral groove
      float grooveShade = exp(-dot((ro - vec3(0.02, 0.26, 0.34)) / vec3(0.22, 0.18, 0.30), (ro - vec3(0.02, 0.26, 0.34)) / vec3(0.22, 0.18, 0.30)));
      col *= 1.0 - grooveShade * 0.22;

      // 3D bean-shaped macronucleus (two overlapping curved chromatin lobes floating in mid-body)
      vec3 mN1, mN2, mP1, mP2;
      float m1 = rayEllipsoid(ro, rd, vec3(-0.04, -0.06, -0.08), vec3(0.18, 0.15, 0.22), mN1, mP1);
      float m2 = rayEllipsoid(ro, rd, vec3(0.07, -0.02, 0.12), vec3(0.16, 0.14, 0.19), mN2, mP2);
      float macroNuc = clamp(max(m1, m2 * 0.92), 0.0, 1.0);
      vec3 mN = normalize(mix(mN1, mN2, step(m1, m2)));
      float mShade = 0.52 + 0.48 * max(dot(mN, vec3(0.4, 0.8, 0.4)), 0.0);
      float mChrom = 0.78 + 0.22 * organicGranules(mP1 * 1.4, uTime * 0.2, ph);
      vec3 macroCol = vec3(0.62, 0.50, 0.78) * mShade * mChrom * (0.46 + 0.64 * uLight);
      col = mix(col, macroCol, macroNuc * 0.76);
      orgAlpha += macroNuc * 0.36;

      // Rhythmic pulsing posterior contractile vacuole (crystal-clear bubble + fine refractive membrane ring)
      float cvCycle = fract(uTime * 0.22 + ph * 0.17);
      float cvRad = 0.07 + 0.105 * smoothstep(0.0, 0.84, cvCycle) * (1.0 - smoothstep(0.84, 1.0, cvCycle));
      vec3 cvC = vec3(0.0, 0.04, -0.46);
      vec3 cvOc = cvC - ro;
      float cvT = dot(cvOc, rd);
      float cvPerp = length(ro + rd * max(cvT, 0.0) - cvC);
      float cvIn = smoothstep(-0.12, 0.04, cvT);
      float cvVoid = smoothstep(cvRad * 0.96, cvRad * 0.38, cvPerp) * cvIn;
      float cvRing = exp(-pow((cvPerp - cvRad) / max(cvRad * 0.14, 0.011), 2.0)) * cvIn;
      col = mix(col, mix(uSky, vec3(0.90, 0.98, 1.0), 0.58) * dayScale, cvVoid * 0.26);
      col += vec3(0.88, 0.98, 1.0) * cvRing * 0.42 * (0.45 + 0.55 * uLight);
      orgAlpha += cvRing * 0.20 - cvVoid * 0.06;

      // 4 drifting 3D food vacuoles in mid-posterior endoplasm (olive, emerald, amber)
      float f1 = rayEllipsoid(ro, rd, vec3(0.18, -0.09, -0.22 + 0.05 * sin(uTime * 0.5 + ph)), vec3(0.085, 0.085, 0.085), hN, hP);
      float f2 = rayEllipsoid(ro, rd, vec3(-0.20, -0.04, 0.06 + 0.05 * cos(uTime * 0.45 + ph)), vec3(0.075, 0.075, 0.075), hN, hP);
      float f3 = rayEllipsoid(ro, rd, vec3(-0.12, 0.14, -0.20), vec3(0.072, 0.072, 0.072), hN, hP);
      float f4 = rayEllipsoid(ro, rd, vec3(0.14, 0.10, 0.24), vec3(0.065, 0.065, 0.065), hN, hP);
      float fvShade = 0.55 + 0.45 * max(dot(hN, vec3(0.4, 0.8, 0.4)), 0.0);
      col = mix(col, vec3(0.48, 0.72, 0.36) * fvShade * dayScale, clamp(f1 + f3, 0.0, 1.0) * 0.78);
      col = mix(col, vec3(0.84, 0.66, 0.30) * fvShade * dayScale, clamp(f2 + f4, 0.0, 1.0) * 0.76);
      orgAlpha += clamp(f1 + f2 + f3 + f4, 0.0, 1.0) * 0.32;

      centerAlpha = 0.16;
    } else if (vArch > 2.5 && vArch < 3.5) {
      // AMOEBA (Acanthamoeba): glass-clear hyaline ectoplasm tips vs 3D streaming granular golden-olive endoplasm + nucleus + CV
      float hyaline = smoothstep(0.09, 0.32, vExtra);
      float endoCore = rayCloud(ro, rd, vec3(0.0, 0.0, 0.0), vec3(0.42, 0.34, 0.42), 1.35, pMid) * (1.0 - hyaline * 0.85);
      float gran = organicGranules(pMid * 1.15, uTime * 0.85, ph);
      vec3 endoCol = mix(vec3(0.46, 0.50, 0.24), vec3(0.86, 0.76, 0.38), gran) * (0.45 + 0.62 * uLight);
      col = mix(col, endoCol, endoCore * 0.76);
      orgAlpha += endoCore * 0.34;

      // Crisp aqueous glass sheen on extended hyaline pseudopod tips
      col = mix(col, mix(uSky, vec3(0.92, 0.98, 0.94), 0.58) * dayScale + sssCol, hyaline * 0.38);

      // Floating 3D spherical nucleus + pulsing clear contractile vacuole inside central endoplasm
      float nucA = rayEllipsoid(ro, rd, vec3(0.14, 0.03, 0.11), vec3(0.14, 0.13, 0.14), hN, hP);
      float nLit = 0.52 + 0.48 * max(dot(hN, vec3(0.4, 0.8, 0.4)), 0.0);
      col = mix(col, vec3(0.68, 0.56, 0.36) * nLit * dayScale, nucA * 0.74);
      orgAlpha += nucA * 0.30;

      float cvCycle = fract(uTime * 0.18 + ph * 0.23);
      float cvRad = 0.08 + 0.085 * smoothstep(0.0, 0.85, cvCycle) * (1.0 - smoothstep(0.85, 1.0, cvCycle));
      vec3 cvC = vec3(-0.16, 0.04, -0.15);
      vec3 cvOc = cvC - ro;
      float cvT = dot(cvOc, rd);
      float cvPerp = length(ro + rd * max(cvT, 0.0) - cvC);
      float cvIn = smoothstep(-0.12, 0.04, cvT);
      float cvRing = exp(-pow((cvPerp - cvRad) / max(cvRad * 0.14, 0.011), 2.0)) * cvIn;
      float cvVoid = smoothstep(cvRad * 0.95, cvRad * 0.38, cvPerp) * cvIn;
      col += vec3(0.92, 0.98, 0.90) * cvRing * 0.40 * dayScale;
      orgAlpha += cvRing * 0.18 - cvVoid * 0.09;

      centerAlpha = mix(0.19, 0.13, hyaline);
    } else if (vArch > 3.5 && vArch < 4.5) {
      // CYANOBACTERIUM (5-cell trichome): glass mucilage sheath, crisp cross-septa, peripheral jade thylakoids & carboxysomes
      float cellU = (ro.z / 2.16 + 0.5) * 5.0;
      float septa = pow(abs(cos(cellU * 3.14159265)), 16.0) * smoothstep(1.06, 0.85, abs(ro.z));
      float peri = smoothstep(0.12, 0.74, 1.0 - facing) * (1.0 - septa);
      float lam = 0.62 + 0.38 * sin(cellU * 12.56637 + uTime * 1.1 + ph);
      vec3 thylakoidCol = vec3(0.14, 0.66, 0.44) * lam * (0.42 + 0.62 * uLight);
      col = mix(col, thylakoidCol + vec3(0.32, 0.94, 0.56) * sssMask * 0.65, peri * 0.76);
      col += mix(uSunColor, vec3(0.88, 0.99, 0.94), 0.55) * septa * 0.56 * dayScale;

      // Tiny golden-emerald carboxysome core along each barrel cell axis
      float cellIdx = clamp(floor(cellU), 0.0, 4.0);
      float cellZ = ((cellIdx + 0.5) / 5.0 - 0.5) * 2.16;
      float cbx = rayEllipsoid(ro, rd, vec3(0.02, 0.0, cellZ), vec3(0.085, 0.085, 0.11), hN, hP);
      col = mix(col, vec3(0.76, 0.84, 0.44) * dayScale, cbx * 0.58);
      orgAlpha += peri * 0.26 + septa * 0.24 + cbx * 0.24;
      emitBand = 0.65 + 0.48 * lam * (1.0 - 0.5 * septa);
      centerAlpha = 0.18;
    } else if (vArch > 4.5 && vArch < 5.5) {
      // T4 PHAGE: crystalline birefringent glass capsid + floating glowing viral DNA spool + chitin sheath/fibres
      float capsidMask = smoothstep(0.06, 0.22, ro.z);
      vec3 refl = reflect(-v, n);
      float crystalGlint = pow(max(dot(refl, uSunDir), 0.0), 14.0) * (0.35 + 0.65 * uLight);
      vec3 biref = thinFilm(facing * 1.35 + 0.22) * vec3(0.76, 0.72, 1.0);
      col = mix(col, col * 0.78 + biref * (0.34 + 0.52 * fres) * dayScale, 0.62);
      col += mix(uSunColor, vGlow, 0.45) * crystalGlint * 0.62;

      // Densely coiled luminous viral DNA core suspended inside prolate capsid
      float vDna = rayEllipsoid(ro, rd, vec3(0.0, 0.0, 0.36), vec3(0.145, 0.145, 0.21), hN, hP) * capsidMask;
      float spool = 0.72 + 0.28 * sin(hP.z * 48.0 + uTime * 2.2 + ph);
      col = mix(col, mix(vGlow, vec3(0.76, 0.62, 1.0), 0.45) * spool * (0.55 + 0.55 * uLight), vDna * 0.74);
      orgAlpha += vDna * 0.34;
      centerAlpha = mix(0.24, 0.20, capsidMask);
    }

    // Nocturnal bioluminescence & organelle self-glow (radiant yet translucent at dusk & night)
    float emitBoost = mix(0.14, 1.15, uNight) + uEmit * 0.48;
    col += vGlow * (core * 0.30 + fres * 0.44) * glowAmt * emitBand * emitBoost;

    // Telegraph shimmer (pulsing edge wave for clear threat readability)
    if (tel > 0.01) {
      float pulse = 0.55 + 0.45 * sin(uTime * 15.0 + ph);
      col += mix(vGlow, vec3(1.0, 0.82, 0.55), 0.4) * (0.32 + fres * 1.15) * tel * pulse;
    }

    // Brief warm-white damage flare
    if (dmg > 0.01) {
      col = mix(col, vec3(1.20, 1.10, 0.94), dmg * 0.62);
    }

    // Dissolve seamlessly into wet-mount water dome fog
    float fogF = 1.0 - exp(-vDist * vDist * 0.00058);
    vec3 viewDir = -v;
    vec3 waterBg = mix(mix(uDeep, uMid, smoothstep(-0.5, 0.1, viewDir.y)), uSky, smoothstep(0.05, 0.55, viewDir.y));
    vec3 fogCol = mix(uFog, waterBg, 0.5);
    col = mix(col, fogCol, clamp(fogF, 0.0, 0.96));

    // Glass-clear wet-mount translucency: crystal hyaline center (0.15..0.24) + visible organelles -> crisp Fresnel/DIC rim (0.80..0.93)
    float edgeOpacity = clamp(fres * 0.66 + innerRim * 0.16 + abs(dic) * (1.0 - facing) * 0.24, 0.0, 0.72);
    float alpha = clamp(centerAlpha + orgAlpha + edgeOpacity + 0.14 * tel + 0.14 * clamp(glowAmt * uNight, 0.0, 1.0), 0.14, 0.93);
    alpha *= (1.0 - smoothstep(34.0, 44.0, vDist));
    alpha *= smoothstep(0.35, 0.95, vDist);

    gl_FragColor = vec4(col, alpha);
  }
`;

const FLAGELLA_VERT = /* glsl */ `
  uniform float uTime;
  attribute vec3 aTint;
  attribute vec4 aState; // x: phase, y: thrust, z: glow, w: unused
  varying vec3 vTint;
  varying vec3 vN;
  varying vec3 vV;
  varying float vDist;
  varying float vU;
  varying float vGlow;

  void main() {
    vec3 p = position;
    vec3 n = normal;
    float u = clamp(-p.z / 1.95, 0.0, 1.0);
    float ph = aState.x;
    float thrust = aState.y;
    // Calm low-Reynolds helical rotation + gentle distal Brownian whip-flutter
    float ang = uTime * (4.5 + thrust * 9.5) + ph - u * 5.8;
    float c = cos(ang), s = sin(ang);
    p.xy = mat2(c, -s, s, c) * p.xy;
    n.xy = mat2(c, -s, s, c) * n.xy;
    p.x += sin(u * 4.8 - uTime * (3.5 + thrust * 5.5) + ph) * 0.062 * u;
    p.y += cos(u * 13.0 - uTime * 8.2 + ph * 1.9) * 0.015 * u * u;
    vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * n);
    vV = cameraPosition - wp.xyz;
    vTint = aTint;
    vDist = length(vV);
    vU = u;
    vGlow = aState.z;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FLAGELLA_FRAG = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uFog;
  uniform vec3 uShearDir;
  uniform float uLight;
  uniform float uNight;
  varying vec3 vTint;
  varying vec3 vN;
  varying vec3 vV;
  varying float vDist;
  varying float vU;
  varying float vGlow;

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(vV);
    float facing = clamp(abs(dot(n, v)), 0.0, 1.0);
    float fres = pow(max(1.0 - facing, 0.0), 1.9);
    float dic = dot(n, normalize(uShearDir + vec3(1e-5))) * 0.22;
    float back = pow(max(dot(-v, uSunDir), 0.0), 2.2) * (0.25 + 0.75 * uLight);

    // Translucent pearlescent protein filament (opal-tinted, soft distal taper fade)
    vec3 opal = mix(vTint, vec3(0.80, 0.90, 0.88), 0.55);
    vec3 col = opal * (0.40 + 0.56 * uLight) + uSunColor * (fres * 0.28 + back * 0.30 + dic) * (0.35 + 0.65 * uLight);
    col += vTint * vGlow * (0.24 + 0.85 * uNight);
    float fogF = 1.0 - exp(-vDist * vDist * 0.00062);
    col = mix(col, uFog, clamp(fogF, 0.0, 0.96));
    float tipFade = 1.0 - smoothstep(0.05, 1.0, vU);
    float a = tipFade * (0.26 + 0.42 * fres) * (1.0 - smoothstep(22.0, 32.0, vDist));
    gl_FragColor = vec4(col, a);
  }
`;

const HALO_VERT = /* glsl */ `
  attribute vec3 aGlow;
  attribute vec4 aState; // x: phase, y: intensity, z: unused, w: unused
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vGlow;
  varying float vInt;
  varying float vDist;

  void main() {
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    vV = cameraPosition - wp.xyz;
    vDist = length(vV);
    vGlow = aGlow;
    vInt = aState.y;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const HALO_FRAG = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vGlow;
  varying float vInt;
  varying float vDist;

  void main() {
    float facing = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
    // Soft diffused optical glow aura: smooth feathered perimeter with zero hard sphere edge
    float softEdge = smoothstep(0.02, 0.58, facing);
    float glowShape = (pow(max(facing, 0.001), 2.0) * 0.48 + pow(max(1.0 - facing, 0.0), 1.7) * 0.58) * softEdge;
    float fade = 1.0 - smoothstep(26.0, 38.0, vDist);
    float a = clamp(glowShape * vInt * fade, 0.0, 0.72);
    gl_FragColor = vec4(vGlow * a, a);
  }
`;

function createShellMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: clock.uTime,
      uSunDir: envUniforms.uSunDir,
      uSunColor: envUniforms.uSunColor,
      uSky: envUniforms.uSky,
      uMid: envUniforms.uMid,
      uDeep: envUniforms.uDeep,
      uFog: envUniforms.uFog,
      uShearDir: envUniforms.uShearDir ?? DEFAULT_SHEAR,
      uLight: envUniforms.uLight,
      uNight: envUniforms.uNight,
      uEmit: envUniforms.uEmit,
    },
    vertexShader: SHELL_VERT,
    fragmentShader: SHELL_FRAG,
    transparent: true,
    depthWrite: true,
  });
}

function createFlagellaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: clock.uTime,
      uSunDir: envUniforms.uSunDir,
      uSunColor: envUniforms.uSunColor,
      uFog: envUniforms.uFog,
      uShearDir: envUniforms.uShearDir ?? DEFAULT_SHEAR,
      uLight: envUniforms.uLight,
      uNight: envUniforms.uNight,
    },
    vertexShader: FLAGELLA_VERT,
    fragmentShader: FLAGELLA_FRAG,
    transparent: true,
    depthWrite: false,
  });
}

function createHaloMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {},
    vertexShader: HALO_VERT,
    fragmentShader: HALO_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// ------------------------------------------------------------------------------------- Scratch Vectors (Zero GC)
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _sep = new THREE.Vector3();
const _ali = new THREE.Vector3();
const _coh = new THREE.Vector3();
const _steer = new THREE.Vector3();
const _push = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _cTele = new THREE.Color(0xffc978);
const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _neighbors = [];
const _frustum = new THREE.Frustum();
const _pv = new THREE.Matrix4();
const _sphere = new THREE.Sphere();

// ------------------------------------------------------------------------------------- Ecosystem
export class Ecosystem {
  constructor(scene, hero, { seed = 2026 } = {}) {
    this.scene = scene;
    this.hero = hero;
    this.rng = mulberry32(seed);
    this.time = 0;
    this.visible = true;
    this.spatialHash = new SpatialHash(6);
    this.agents = [];
    this.sisters = [];
    this._discoverables = [];
    this._nextUid = 1;
    // Reusable scratch env objects for AI step methods (zero per-agent per-frame allocations)
    this._predEnv = {
      heroPos: null,
      heroRadius: 0.65,
      heroDead: false,
      heroCapsule: false,
      heroDetectMul: 1,
      heroPorinExposed: false,
      heroTumbling: false,
      maxSpeed: 1,
      combat: null,
      dewWorld: null,
      uv: 0,
      sunDir: null,
    };
    this._preyEnv = {
      heroPos: null,
      heroRadius: 0.65,
      heroWeaponThreat: 0,
      heroBiolum: false,
      night: 0,
      uv: 0,
      sunDir: null,
      maxSpeed: 1,
      feeding: null,
      dewWorld: null,
      combat: null,
    };

    this.group = new THREE.Group();
    this.group.name = 'ecosystem';
    if (scene) scene.add(this.group);

    this._buildAgents();
    if (scene) this._buildRenderers();
  }

  _buildAgents() {
    const heroPos = this.hero?.group?.position ?? _v0.set(0, 0, 0);
    for (const [speciesId, count] of POPULATION) {
      const sp = SPECIES_MAP.get(speciesId);
      for (let i = 0; i < count; i++) {
        const agent = this._createAgent(sp, false);
        this._placeRandom(agent, heroPos, 8.5, 29);
        this.agents.push(agent);
        this.spatialHash.insert(agent);
      }
    }
  }

  _createAgent(sp, isSister = false) {
    const uid = this._nextUid++;
    const scaleJitter = isSister ? 0.96 : 0.88 + this.rng() * 0.24;
    const baseScale = (sp.sizeUm / 2.0) * scaleJitter;
    const radius = Math.max(0.32, sp.sizeUm * 0.34 * scaleJitter);
    const quat = new THREE.Quaternion().random();
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
    const tint = new THREE.Color(sp.tintHex);
    tint.offsetHSL((this.rng() - 0.5) * 0.025, (this.rng() - 0.5) * 0.04, (this.rng() - 0.5) * 0.04);
    const glow = new THREE.Color(sp.glowHex);

    return {
      id: `${sp.id}_${uid}`,
      uid,
      speciesId: sp.id,
      species: sp,
      isSister,
      alive: true,
      respawnTimer: 0,
      engulfed: false,
      engulfSquish: 0,
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      forward: fwd,
      quaternion: quat,
      radius,
      baseScale,
      integrity: sp.maxIntegrity,
      maxIntegrity: sp.maxIntegrity,
      pmf: 1.0,
      state: isSister ? 'ASSIST_KIN' : sp.id === 'vibrio_lux' || sp.id === 'coccus_cluster' ? 'FLOCK' : 'FORAGE',
      stateTimer: 0,
      shadeTimer: 0,
      targetAgent: null,
      targetHero: false,
      targetDecoy: null,
      targetPos: new THREE.Vector3(),
      telegraph: 0,
      telegraphDur: sp.id === 'lytic_phage' ? 1.2 : sp.id === 'bdellovibrio' ? 0.9 : 1.0,
      telegraphEmitted: false,
      attackCooldown: 0.6 + this.rng() * 1.4,
      damageFlash: 0,
      slowTimer: 0,
      thrust: 0.4,
      phase: this.rng() * TAU * 8,
      runTimer: 2.2 + this.rng() * 2.8,
      tumbleTimer: 0,
      tumbleAxis: new THREE.Vector3().randomDirection(),
      exudateTimer: 5 + this.rng() * 10,
      tint,
      glow,
      flockGlow: 0,
    };
  }

  _placeRandom(agent, center, minR, maxR, camera = null) {
    const tries = camera ? 24 : 6;
    if (camera) {
      camera.updateMatrixWorld?.();
      _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_pv);
    }
    for (let k = 0; k < tries; k++) {
      const theta = this.rng() * TAU;
      const u = this.rng() * 2 - 1;
      const rad = Math.sqrt(1 - u * u);
      _v1.set(Math.cos(theta) * rad, u * 0.52, Math.sin(theta) * rad).normalize();
      const dist = minR + this.rng() * (maxR - minR);
      agent.position.copy(center).addScaledVector(_v1, dist);
      // Keep cyanobacteria higher in lit zones, amoebae slightly lower
      if (agent.speciesId === 'cyanobacterium') agent.position.y += 2.2;
      else if (agent.speciesId === 'amoeba') agent.position.y -= 2.0;
      if (!camera || !_frustum.intersectsSphere(_sphere.set(agent.position, agent.radius + 1.5))) break;
    }
    agent.velocity.set(0, 0, 0);
    agent.quaternion.random();
    agent.forward.set(0, 0, 1).applyQuaternion(agent.quaternion);
    agent.targetPos.copy(agent.position);
  }

  _buildRenderers() {
    this.geos = buildArchetypeGeometries();
    this.shellMat = createShellMaterial();
    this.flagellaMat = createFlagellaMaterial();
    this.haloMat = createHaloMaterial();

    const capacities = {
      rod: 24,       // ecoli(7) + methylo(4) + vibrio(5) + sisters(4) + headroom
      coccus: 8,
      spiral: 6,
      comma: 6,
      ciliate: 4,
      amoeba: 4,
      filament: 6,
      phage: 8,
    };

    this.batches = {};
    for (const [arch, cap] of Object.entries(capacities)) {
      const geo = this.geos[arch].clone();
      const tintArr = new Float32Array(cap * 3);
      const glowArr = new Float32Array(cap * 3);
      const stateArr = new Float32Array(cap * 4);
      const morphArr = new Float32Array(cap * 4);
      const aTint = new THREE.InstancedBufferAttribute(tintArr, 3);
      const aGlow = new THREE.InstancedBufferAttribute(glowArr, 3);
      const aState = new THREE.InstancedBufferAttribute(stateArr, 4);
      const aMorph = new THREE.InstancedBufferAttribute(morphArr, 4);
      aTint.setUsage(THREE.DynamicDrawUsage);
      aGlow.setUsage(THREE.DynamicDrawUsage);
      aState.setUsage(THREE.DynamicDrawUsage);
      aMorph.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aTint', aTint);
      geo.setAttribute('aGlow', aGlow);
      geo.setAttribute('aState', aState);
      geo.setAttribute('aMorph', aMorph);

      const mesh = new THREE.InstancedMesh(geo, this.shellMat, cap);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      this.group.add(mesh);
      this.batches[arch] = { mesh, cap, count: 0, tintArr, glowArr, stateArr, morphArr, aTint, aGlow, aState, aMorph };
    }

    // 9th draw call: shared flagella InstancedMesh
    const flagCap = 36;
    const fGeo = this.geos.flagellum.clone();
    const fTintArr = new Float32Array(flagCap * 3);
    const fStateArr = new Float32Array(flagCap * 4);
    const faTint = new THREE.InstancedBufferAttribute(fTintArr, 3);
    const faState = new THREE.InstancedBufferAttribute(fStateArr, 4);
    faTint.setUsage(THREE.DynamicDrawUsage);
    faState.setUsage(THREE.DynamicDrawUsage);
    fGeo.setAttribute('aTint', faTint);
    fGeo.setAttribute('aState', faState);
    const fMesh = new THREE.InstancedMesh(fGeo, this.flagellaMat, flagCap);
    fMesh.count = 0;
    fMesh.frustumCulled = false;
    fMesh.renderOrder = 2;
    this.group.add(fMesh);
    this.flagBatch = { mesh: fMesh, cap: flagCap, count: 0, tintArr: fTintArr, stateArr: fStateArr, aTint: faTint, aState: faState };

    // 10th draw call: shared additive telegraph / nocturnal bioluminescence halo InstancedMesh
    const haloCap = 48;
    const hGeo = this.geos.halo.clone();
    const hGlowArr = new Float32Array(haloCap * 3);
    const hStateArr = new Float32Array(haloCap * 4);
    const haGlow = new THREE.InstancedBufferAttribute(hGlowArr, 3);
    const haState = new THREE.InstancedBufferAttribute(hStateArr, 4);
    haGlow.setUsage(THREE.DynamicDrawUsage);
    haState.setUsage(THREE.DynamicDrawUsage);
    hGeo.setAttribute('aGlow', haGlow);
    hGeo.setAttribute('aState', haState);
    const hMesh = new THREE.InstancedMesh(hGeo, this.haloMat, haloCap);
    hMesh.count = 0;
    hMesh.frustumCulled = false;
    hMesh.renderOrder = 3;
    this.group.add(hMesh);
    this.haloBatch = { mesh: hMesh, cap: haloCap, count: 0, glowArr: hGlowArr, stateArr: hStateArr, aGlow: haGlow, aState: haState };
    this._syncInstances(envState.night ?? 0, false);
  }

  // ------------------------------------------------------------------------------------- Public Helpers
  setVisible(vis) {
    this.visible = Boolean(vis);
    this.group.visible = this.visible;
  }

  scatter(camera = null) {
    const heroPos = this.hero?.group?.position ?? _v0.set(0, 0, 0);
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.isSister || a.engulfed) continue;
      this._placeRandom(a, heroPos, 13, 28, camera);
      a.telegraph = 0;
      a.state = a.speciesId === 'vibrio_lux' || a.speciesId === 'coccus_cluster' ? 'FLOCK' : 'FORAGE';
    }
    this._syncInstances();
  }

  // Spawns a cooperative kin sister clone when player divides (max 4 live sisters).
  spawnSister(pos, evoStats = null) {
    // Cap live sisters at 4 (refresh oldest if already 4)
    let liveSisters = 0;
    let oldest = null;
    for (let i = 0; i < this.sisters.length; i++) {
      if (this.sisters[i].alive) {
        liveSisters++;
        if (!oldest) oldest = this.sisters[i];
      }
    }
    if (liveSisters >= 4 && oldest) {
      oldest.integrity = oldest.maxIntegrity;
      oldest.position.copy(pos).add(_v1.set((this.rng() - 0.5) * 1.4, (this.rng() - 0.5) * 0.8, (this.rng() - 0.5) * 1.4));
      return oldest;
    }

    const sister = this._createAgent(SISTER_SPECIES, true);
    if (evoStats?.integrityMul) {
      sister.maxIntegrity = Math.round(SISTER_SPECIES.maxIntegrity * evoStats.integrityMul);
      sister.integrity = sister.maxIntegrity;
    }
    sister.position.copy(pos).add(_v1.set((this.rng() - 0.5) * 1.6, (this.rng() - 0.5) * 0.8, (this.rng() - 0.5) * 1.6));
    this.agents.push(sister);
    this.sisters.push(sister);
    return sister;
  }

  // Consumes the nearest living sister clone when hero lyses (extra life transfer).
  consumeSister() {
    const heroPos = this.hero?.group?.position ?? _v0.set(0, 0, 0);
    let best = null;
    let bestD2 = Infinity;
    for (let i = 0; i < this.sisters.length; i++) {
      const s = this.sisters[i];
      if (!s.alive) continue;
      const d2 = s.position.distanceToSquared(heroPos);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = s;
      }
    }
    if (!best) return null;
    best.alive = false;
    const result = { position: best.position.clone(), quaternion: best.quaternion.clone(), agent: best };
    // Prune dead sister from lists
    const si = this.sisters.indexOf(best);
    if (si >= 0) this.sisters.splice(si, 1);
    const ai = this.agents.indexOf(best);
    if (ai >= 0) this.agents.splice(ai, 1);
    return result;
  }

  getSisterCount() {
    let n = 0;
    for (let i = 0; i < this.sisters.length; i++) if (this.sisters[i].alive) n++;
    return n;
  }

  // Called by CombatSystem when an organism is lysed or fully digested.
  markDead(agent, respawnDelay = 8.5) {
    if (!agent) return;
    agent.alive = false;
    agent.engulfed = false;
    agent.engulfSquish = 0;
    agent.telegraph = 0;
    agent.targetAgent = null;
    agent.targetHero = false;
    agent.respawnTimer = agent.isSister ? Infinity : respawnDelay + this.rng() * 4;
    if (agent.isSister) {
      const si = this.sisters.indexOf(agent);
      if (si >= 0) this.sisters.splice(si, 1);
      const ai = this.agents.indexOf(agent);
      if (ai >= 0) this.agents.splice(ai, 1);
    }
  }

  // Mutualist nutrient bonus (0..1) from nearby living Methylobacterium leaf-natives.
  getMutualistBonus(pos) {
    let bonus = 0;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a.alive || a.speciesId !== 'methylobacterium') continue;
      const d2 = a.position.distanceToSquared(pos);
      if (d2 < 144) bonus += Math.exp(-d2 / 42) * 0.35;
    }
    return Math.min(1, bonus);
  }

  // Local O2 adjustment from sunlit cyanobacteria (+) and respiring nocturnal crowds (-).
  getLocalO2Delta(pos, light = envState.light) {
    let delta = 0;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a.alive || a.engulfed) continue;
      const d2 = a.position.distanceToSquared(pos);
      if (d2 > 144) continue;
      const w = Math.exp(-d2 / 36);
      if (a.speciesId === 'cyanobacterium') {
        delta += w * (0.24 * light - 0.03 * (1 - light));
      } else if (a.speciesId !== 'lytic_phage') {
        delta -= w * 0.032;
      }
    }
    return THREE.MathUtils.clamp(delta, -0.45, 0.35);
  }

  getNearbyCount(pos, r = 10) {
    let n = 0;
    const r2 = r * r;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.alive && !a.engulfed && a.position.distanceToSquared(pos) <= r2) n++;
    }
    return n;
  }

  // Zero-alloc discoverables list for DiscoverySystem (updated in place!).
  getDiscoverables() {
    let n = 0;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a.alive || a.engulfed || a.isSister) continue;
      let item = this._discoverables[n];
      if (!item) {
        item = {
          id: a.id,
          catalogId: a.speciesId,
          speciesId: a.speciesId,
          name: a.species.name,
          latin: a.species.latin,
          category: 'organism',
          position: a.position,
          radius: a.radius,
          agent: a,
        };
        this._discoverables[n] = item;
      } else {
        item.id = a.id;
        item.catalogId = a.speciesId;
        item.speciesId = a.speciesId;
        item.name = a.species.name;
        item.latin = a.species.latin;
        item.position = a.position;
        item.radius = a.radius;
        item.agent = a;
      }
      n++;
    }
    this._discoverables.length = n;
    return this._discoverables;
  }

  // ------------------------------------------------------------------------------------- AI & Simulation Tick
  update(dt, ctx = {}) {
    if (!this.visible) return;
    const step = Math.min(dt, 0.05);
    this.time += step;

    const hero = ctx.hero ?? this.hero;
    const heroPos = hero?.group?.position ?? _v0.set(0, 0, 0);
    const heroRadius = hero?.getRadius?.() ?? 0.65;
    const player = ctx.player ?? null;
    const feeding = ctx.feeding ?? null;
    const dewWorld = ctx.dewWorld ?? null;
    const combat = ctx.combat ?? null;
    const evolution = ctx.evolution ?? null;
    const evoStats = evolution?.stats ?? ctx.evoStats ?? null;
    const dayState = ctx.dayState ?? envState;
    const camera = ctx.camera ?? null;
    const heroDead = Boolean(combat?.state?.dead);

    const night = dayState?.night ?? envState.night ?? 0;
    const uv = dayState?.uv ?? envState.uv ?? 0;
    const sunDir = envUniforms.uSunDir.value;

    // Hero trait queries for AI perception
    const heroCapsule = Boolean(evoStats?.hasCapsule || evoStats?.visuals?.hasCapsule || evolution?.isUnlocked?.('capsule_cloak'));
    const heroOAntigen = Boolean(evoStats?.hasOAntigen || evolution?.isUnlocked?.('o_antigen_remodel'));
    // detectionRadiusMul already folds in o_antigen_remodel, gliding_motility, motor_array, quorum_lux & carotenoid_shield.
    const heroDetectMul =
      typeof evoStats?.detectionRadiusMul === 'number'
        ? evoStats.detectionRadiusMul
        : (heroOAntigen ? 0.65 : 1);
    const heroPorinExposed = Boolean(evoStats?.phageExposure > 1.05 || evolution?.isUnlocked?.('porin_enrichment'));
    const heroWeaponThreat = (evoStats?.weaponThreat ?? 0) + (evolution?.state?.equippedWeapon ? 0.55 : 0);
    const heroTumbling = Boolean(player && player.tumble > 0);
    const heroBiolum = Boolean(evoStats?.hasQuorumLux || evoStats?.biolum || evoStats?.visuals?.biolum || evolution?.isUnlocked?.('quorum_lux'));

    const predEnv = this._predEnv;
    predEnv.heroPos = heroPos;
    predEnv.heroRadius = heroRadius;
    predEnv.heroDead = heroDead;
    predEnv.heroCapsule = heroCapsule;
    predEnv.heroDetectMul = heroDetectMul;
    predEnv.heroPorinExposed = heroPorinExposed;
    predEnv.heroTumbling = heroTumbling;
    predEnv.combat = combat;
    predEnv.dewWorld = dewWorld;
    predEnv.uv = uv;
    predEnv.sunDir = sunDir;

    const preyEnv = this._preyEnv;
    preyEnv.heroPos = heroPos;
    preyEnv.heroRadius = heroRadius;
    preyEnv.heroWeaponThreat = heroWeaponThreat;
    preyEnv.heroBiolum = heroBiolum;
    preyEnv.night = night;
    preyEnv.uv = uv;
    preyEnv.sunDir = sunDir;
    preyEnv.feeding = feeding;
    preyEnv.dewWorld = dewWorld;
    preyEnv.combat = combat;

    // Rebuild spatial hash (zero GC)
    this.spatialHash.clear();
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.alive && !a.engulfed) this.spatialHash.insert(a);
    }

    // Update each agent
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];

      // Respawn timer for lysed wild organisms
      if (!a.alive) {
        if (!a.isSister) {
          a.respawnTimer -= step;
          if (a.respawnTimer <= 0) {
            a.alive = true;
            a.engulfed = false;
            a.engulfSquish = 0;
            a.integrity = a.maxIntegrity;
            a.pmf = 1.0;
            a.slowTimer = 0;
            a.shadeTimer = 0;
            a.damageFlash = 0;
            a.telegraph = 0;
            a.attackCooldown = 1.5;
            this._placeRandom(a, heroPos, 18, 32, camera);
          }
        }
        continue;
      }

      // Engulfed organisms are positioned directly by CombatSystem
      if (a.engulfed) {
        a.damageFlash = Math.max(0, a.damageFlash - step * 3.0);
        continue;
      }

      // Soft recycle wild organisms >38 µm from hero
      if (!a.isSister && a.position.distanceToSquared(heroPos) > 38 * 38) {
        this._placeRandom(a, heroPos, 20, 32, camera);
        a.integrity = a.maxIntegrity;
        a.telegraph = 0;
        a.shadeTimer = 0;
        a.targetAgent = null;
        a.targetHero = false;
      }

      // Decay timers
      a.damageFlash = Math.max(0, a.damageFlash - step * 3.2);
      a.attackCooldown = Math.max(0, a.attackCooldown - step);
      if (a.slowTimer > 0) {
        a.slowTimer = Math.max(0, a.slowTimer - step);
        a.pmf = Math.max(0.22, a.pmf - step * 0.4);
      } else {
        a.pmf = Math.min(1.0, a.pmf + step * 0.22);
      }

      // Activity multiplier by time of day
      const sp = a.species;
      const activity = THREE.MathUtils.lerp(sp.dayActivity, sp.nightActivity, night);
      const maxSpeed = sp.speed * (0.45 + 0.55 * activity) * (0.3 + 0.7 * a.pmf);

      // Query local neighborhood once
      this.spatialHash.queryRadius(a.position, 9.0, _neighbors);

      _steer.set(0, 0, 0);
      let desiredSpeed = maxSpeed * 0.65;

      // ---- Kin Sister AI ----
      if (a.isSister) {
        desiredSpeed = this._stepSister(a, step, heroPos, maxSpeed, combat, _steer);
      }
      // ---- Predator / Parasite AI (Bdellovibrio, Tetrahymena, Amoeba, Lytic Phage) ----
      else if (PREDATORS.has(a.speciesId)) {
        predEnv.maxSpeed = maxSpeed;
        desiredSpeed = this._stepPredator(a, step, predEnv, _steer);
      }
      // ---- Prey / Flocker / Mutualist / Phototroph AI ----
      else {
        preyEnv.maxSpeed = maxSpeed;
        desiredSpeed = this._stepNonPredator(a, step, preyEnv, _steer);
      }

      // Soft separation from overlapping neighbors + hero body (unless actively lunging/attacking)
      _sep.set(0, 0, 0);
      for (let j = 0; j < _neighbors.length; j++) {
        const b = _neighbors[j];
        if (b === a || !b.alive || b.engulfed) continue;
        _v1.subVectors(a.position, b.position);
        const d2 = _v1.lengthSq();
        const minSep = a.radius + b.radius + 0.35;
        if (d2 > 1e-6 && d2 < minSep * minSep) {
          const d = Math.sqrt(d2);
          _sep.addScaledVector(_v1, ((minSep - d) / (minSep * d)) * 2.8);
        }
      }
      // Keep respectful clearance from hero unless actively attacking hero
      if (!(a.state === 'ATTACK' && a.targetHero)) {
        _v1.subVectors(a.position, heroPos);
        const hd = _v1.length();
        const minH = a.radius + heroRadius + (a.isSister ? 1.8 : 0.4);
        if (hd > 1e-5 && hd < minH) {
          _sep.addScaledVector(_v1, ((minH - hd) / (minH * hd)) * 3.0);
        }
      }
      _steer.add(_sep);

      // Gentle vertical bounds inside dew drop (-24..+12 µm relative to hero)
      const relY = a.position.y - heroPos.y;
      if (relY > 12) _steer.y -= (relY - 12) * 0.4;
      else if (relY < -20) _steer.y += (-20 - relY) * 0.4;

      // Viscous low-Reynolds steering: calm weighted turns & velocity tracking with zero elastic bounce
      if (_steer.lengthSq() > 1e-6) {
        _steer.normalize();
        const turnLerp = 1 - Math.exp(-step * (a.speciesId === 'amoeba' ? 1.1 : 2.5));
        a.forward.lerp(_steer, turnLerp).normalize();
      }
      const targetVx = a.forward.x * desiredSpeed;
      const targetVy = a.forward.y * desiredSpeed;
      const targetVz = a.forward.z * desiredSpeed;
      const velLerp = 1 - Math.exp(-step * 3.2);
      a.velocity.x += (targetVx - a.velocity.x) * velLerp;
      a.velocity.y += (targetVy - a.velocity.y) * velLerp;
      a.velocity.z += (targetVz - a.velocity.z) * velLerp;

      a.position.addScaledVector(a.velocity, step);

      // Smooth obstacle avoidance against DewWorld structures
      if (dewWorld?.resolveCollision) {
        _push.set(0, 0, 0);
        if (dewWorld.resolveCollision(a.position, a.radius, _push)) {
          a.position.add(_push);
          if (_push.lengthSq() > 1e-6) {
            _push.normalize();
            a.forward.addScaledVector(_push, 0.5).normalize();
          }
        }
      }

      // Align quaternion smoothly to forward vector
      if (a.speciesId === 'coccus_cluster') {
        _q2.setFromAxisAngle(_up, step * 0.18);
        a.quaternion.premultiply(_q2);
      } else if (a.forward.lengthSq() > 1e-6) {
        _q.setFromUnitVectors(_zAxis, a.forward);
        a.quaternion.slerp(_q, 1 - Math.exp(-step * 4.0));
      }

      a.thrust = THREE.MathUtils.clamp(a.velocity.length() / Math.max(0.5, sp.speed), 0, 1.4);
    }

    if (this.scene) this._syncInstances(night, heroBiolum);
  }

  _stepSister(a, dt, heroPos, maxSpeed, combat, outSteer) {
    // Look for nearby predators threatening the hero
    let threat = null;
    let bestD2 = 144; // 12 µm assist radius
    for (let j = 0; j < _neighbors.length; j++) {
      const b = _neighbors[j];
      if (!b.alive || b.engulfed || !PREDATORS.has(b.speciesId)) continue;
      const d2 = b.position.distanceToSquared(heroPos);
      if (d2 < bestD2) {
        bestD2 = d2;
        threat = b;
      }
    }
    if (threat) {
      a.state = 'ASSIST_KIN';
      outSteer.subVectors(threat.position, a.position);
      const dist = outSteer.length();
      if (dist < a.radius + threat.radius + 0.85 && a.attackCooldown <= 0) {
        a.attackCooldown = 1.1;
        combat?.resolveNpcAttack?.(a, threat, { damage: 26, isSister: true });
      }
      return maxSpeed;
    }
    // Escort hero in a calm flanking orbit
    const ang = this.time * 0.28 + a.phase;
    a.targetPos.set(heroPos.x + Math.cos(ang) * 3.4, heroPos.y + Math.sin(ang * 0.7) * 1.1, heroPos.z + Math.sin(ang) * 3.4);
    outSteer.subVectors(a.targetPos, a.position);
    const d = outSteer.length();
    return d > 1.2 ? Math.min(maxSpeed, d * 0.95) : maxSpeed * 0.22;
  }

  _stepPredator(a, dt, env, outSteer) {
    const {
      heroPos, heroRadius, heroDead, heroCapsule, heroDetectMul, heroPorinExposed,
      heroTumbling, maxSpeed, combat, dewWorld, uv, sunDir,
    } = env;

    if (a.shadeTimer > 0) a.shadeTimer = Math.max(0, a.shadeTimer - dt);

    // Active vesicle decoy pulls predator/phage locks right onto itself!
    const decoy = combat?.findNearestDecoy?.(a.position, 11);
    if (decoy) {
      a.targetDecoy = decoy;
      a.targetHero = false;
      a.targetAgent = null;
      a.state = 'STALK';
      a.shadeTimer = 0;
      a.telegraph = Math.max(0, a.telegraph - dt * 2.0);
      outSteer.subVectors(decoy.pos, a.position);
      if (outSteer.lengthSq() < 0.9) {
        combat.consumeDecoy(decoy);
        a.attackCooldown = 2.0;
        a.telegraph = 0;
      }
      return maxSpeed * 0.9;
    }
    a.targetDecoy = null;

    // Flee briefly from hero colicin/ROS toxin clouds
    const hazard = combat?.findNearestHazard?.(a.position, 5.5);
    if (hazard) {
      a.state = 'FLEE';
      a.shadeTimer = 0;
      a.telegraph = Math.max(0, a.telegraph - dt * 3.0);
      outSteer.subVectors(a.position, hazard.pos);
      return maxSpeed * 1.0;
    }

    // If hero tumbles (F) during telegraph, break lock on hero!
    if (a.targetHero && heroTumbling && a.state === 'TELEGRAPH') {
      a.targetHero = false;
      a.telegraph = 0;
      a.state = 'FORAGE';
      a.attackCooldown = 1.6;
    }

    // Hold midday SEEK_SHADE cleanly until the hysteresis timer elapses or shade is reached
    if (a.state === 'SEEK_SHADE') {
      if (uv > 0.72 && !a.targetHero && !a.targetAgent && dewWorld?.isShaded) {
        const shaded = dewWorld.isShaded(a.position, sunDir);
        if (shaded < 0.45 && a.shadeTimer > 0) {
          a.telegraph = Math.max(0, a.telegraph - dt * 2.5);
          a.telegraphEmitted = false;
          outSteer.set(-sunDir.x, -0.35, -sunDir.z);
          return maxSpeed * 0.55;
        }
      }
      a.state = 'FORAGE';
      a.shadeTimer = 0;
    }

    // Target acquisition if none or dead/far
    let hasValidTarget = false;
    if (a.targetHero && !heroDead) {
      const detectR = (a.speciesId === 'lytic_phage' ? (heroPorinExposed ? 14 : 9.5) : 13.5) * heroDetectMul * (heroCapsule ? 0.75 : 1);
      if (a.position.distanceToSquared(heroPos) < detectR * detectR * 1.4) {
        hasValidTarget = true;
        a.targetPos.copy(heroPos);
      } else {
        a.targetHero = false;
      }
    } else if (a.targetAgent && a.targetAgent.alive && !a.targetAgent.engulfed) {
      if (a.position.distanceToSquared(a.targetAgent.position) < 16 * 16) {
        hasValidTarget = true;
        a.targetPos.copy(a.targetAgent.position);
      } else {
        a.targetAgent = null;
      }
    }

    if (!hasValidTarget && a.attackCooldown <= 0) {
      // Score nearby NPC prey + hero (Kill-the-Winner for phages; wounded/small prey for others)
      let bestScore = Infinity;
      let bestNpc = null;
      let pickHero = false;

      // Check NPC prey (enables live NPC <-> NPC ecology!)
      for (let j = 0; j < _neighbors.length; j++) {
        const b = _neighbors[j];
        if (b === a || !b.alive || b.engulfed) continue;
        if (b.speciesId === a.speciesId || b.speciesId === 'lytic_phage') continue;
        // Amoeba & Tetrahymena eat smaller bacteria; Bdellovibrio hunts rods/spirilla/vibrio
        if (a.speciesId === 'bdellovibrio' && (b.speciesId === 'tetrahymena' || b.speciesId === 'amoeba')) continue;
        if (a.speciesId === 'tetrahymena' && b.radius > a.radius * 0.85) continue;
        const d = a.position.distanceTo(b.position);
        const woundedBonus = (1 - b.integrity / b.maxIntegrity) * 4.0;
        const score = d - woundedBonus;
        if (score < bestScore && d < 12.5) {
          bestScore = score;
          bestNpc = b;
        }
      }

      // Check hero
      if (!heroDead) {
        const hd = a.position.distanceTo(heroPos);
        const detectR = (a.speciesId === 'lytic_phage' ? (heroPorinExposed ? 13 : 8.5) : 12.0) * heroDetectMul * (heroCapsule ? 0.72 : 1);
        const phageDensityBias = a.speciesId === 'lytic_phage' && heroPorinExposed ? -3.0 : 0.8;
        if (hd < detectR && hd + phageDensityBias < bestScore) {
          bestScore = hd + phageDensityBias;
          pickHero = true;
          bestNpc = null;
        }
      }

      if (pickHero) {
        a.targetHero = true;
        a.targetAgent = null;
        a.targetPos.copy(heroPos);
        a.state = 'STALK';
        hasValidTarget = true;
      } else if (bestNpc) {
        a.targetAgent = bestNpc;
        a.targetHero = false;
        a.targetPos.copy(bestNpc.position);
        a.state = 'STALK';
        hasValidTarget = true;
      }
    }

    if (!hasValidTarget) {
      a.telegraph = Math.max(0, a.telegraph - dt * 2.5);
      a.telegraphEmitted = false;
      // Midday shade seeking when UV is extreme and no active target (commits for 2.0 s)
      if (uv > 0.72 && dewWorld?.isShaded && dewWorld.isShaded(a.position, sunDir) < 0.2) {
        a.state = 'SEEK_SHADE';
        a.shadeTimer = 2.0;
        outSteer.set(-sunDir.x, -0.35, -sunDir.z);
        return maxSpeed * 0.55;
      }
      a.state = 'FORAGE';
      return this._wanderRunTumble(a, dt, maxSpeed * 0.58, outSteer);
    }

    // Distance to target
    const targetR = a.targetHero ? heroRadius : a.targetAgent.radius;
    _v1.subVectors(a.targetPos, a.position);
    const dist = _v1.length();
    const telegraphDist = a.speciesId === 'bdellovibrio' ? 4.4 : a.speciesId === 'lytic_phage' ? 3.2 : 3.6;

    if (a.state === 'STALK') {
      a.telegraph = Math.max(0, a.telegraph - dt * 2.0);
      a.telegraphEmitted = false;
      outSteer.copy(_v1);
      if (dist <= telegraphDist && a.attackCooldown <= 0) {
        a.state = 'TELEGRAPH';
        a.stateTimer = 0;
        a.telegraph = 0.05;
        if (a.targetHero && !a.telegraphEmitted) {
          a.telegraphEmitted = true;
          combat?.emitEvent?.('telegraph', { agent: a, speciesId: a.speciesId, dist });
        }
      }
      return maxSpeed * 0.82;
    }

    if (a.state === 'TELEGRAPH') {
      a.stateTimer += dt;
      a.telegraph = Math.min(1.0, a.stateTimer / a.telegraphDur);
      // Visible telegraph motion: Bdellovibrio & Phage orbit/shimmer; Tetrahymena turns its oral groove squarely toward prey!
      if (a.speciesId === 'bdellovibrio' || a.speciesId === 'lytic_phage') {
        _v2.crossVectors(_v1, _up);
        if (_v2.lengthSq() < 1e-4) _v2.set(1, 0, 0);
        _v2.normalize();
        outSteer.copy(_v2).addScaledVector(_v1, 0.25);
      } else {
        // Ciliate / Amoeba poise and turn face-on before lunging
        outSteer.copy(_v1);
      }
      if (dist > telegraphDist * 1.9) {
        a.state = 'STALK';
        a.telegraph = 0;
        return maxSpeed * 0.85;
      }
      if (a.stateTimer >= a.telegraphDur) {
        a.state = 'ATTACK';
        a.stateTimer = 0;
      }
      return maxSpeed * (a.speciesId === 'bdellovibrio' ? 0.55 : 0.28);
    }

    if (a.state === 'ATTACK') {
      a.stateTimer += dt;
      a.telegraph = Math.max(0.25, 1.0 - a.stateTimer * 1.4);
      outSteer.copy(_v1);
      const hitRange = a.radius + targetR + (a.speciesId === 'tetrahymena' ? 0.55 : 0.35);
      if (dist <= hitRange) {
        // Execute strike!
        if (a.targetHero) {
          const baseDmg = a.speciesId === 'tetrahymena' ? 22 : a.speciesId === 'amoeba' ? 20 : a.speciesId === 'lytic_phage' ? 18 : 16;
          const protonDrain = a.speciesId === 'bdellovibrio' ? 38 : a.speciesId === 'lytic_phage' ? 22 : 16;
          _v2.subVectors(heroPos, a.position).normalize();
          combat?.damageHero?.(baseDmg, {
            sourceAgent: a,
            sourceSpecies: a.species,
            hitDir: _v2,
            protonDrain,
            kind: a.speciesId,
          });
        } else if (a.targetAgent) {
          const npcDmg = a.speciesId === 'tetrahymena' ? 36 : a.speciesId === 'amoeba' ? 30 : 28;
          combat?.resolveNpcAttack?.(a, a.targetAgent, { damage: npcDmg });
        }
        a.attackCooldown = a.speciesId === 'bdellovibrio' ? 2.4 : a.speciesId === 'lytic_phage' ? 2.8 : 2.6;
        a.state = 'FLEE'; // brief viscous pull-back after contact
        a.stateTimer = 0.65;
        a.telegraph = 0;
        a.telegraphEmitted = false;
        outSteer.copy(_v1).negate();
        return maxSpeed * 0.6;
      }
      if (a.stateTimer > 1.15) {
        // Lunge window expired cleanly
        a.state = 'STALK';
        a.attackCooldown = 1.6;
        a.telegraph = 0;
        a.telegraphEmitted = false;
      }
      const lungeMul =
        a.speciesId === 'bdellovibrio'
          ? 1.27
          : a.speciesId === 'tetrahymena'
            ? 1.23
            : a.speciesId === 'amoeba' || a.speciesId === 'lytic_phage'
              ? 1.29
              : 1.27;
      return maxSpeed * lungeMul;
    }

    // Post-strike brief recovery
    a.stateTimer -= dt;
    if (a.stateTimer <= 0) a.state = 'FORAGE';
    outSteer.copy(_v1).negate();
    return maxSpeed * 0.5;
  }

  _stepNonPredator(a, dt, env, outSteer) {
    const {
      heroPos, heroWeaponThreat, heroBiolum, night, uv, sunDir, maxSpeed, feeding, dewWorld, combat,
    } = env;

    // 1. Check nearby predators or toxin clouds -> FLEE
    let fleeFrom = null;
    let fleeD2 = 7.5 * 7.5;
    for (let j = 0; j < _neighbors.length; j++) {
      const b = _neighbors[j];
      if (b === a || !b.alive || b.engulfed || !PREDATORS.has(b.speciesId)) continue;
      const d2 = a.position.distanceToSquared(b.position);
      if (d2 < fleeD2) {
        fleeD2 = d2;
        fleeFrom = b.position;
      }
    }
    const hazard = combat?.findNearestHazard?.(a.position, 5.5);
    if (hazard) fleeFrom = hazard.pos;
    // Small prey also gets skittish near a heavily armed hero
    if (!fleeFrom && heroWeaponThreat > 0.7 && a.speciesId !== 'methylobacterium') {
      const hd2 = a.position.distanceToSquared(heroPos);
      if (hd2 < 5.5 * 5.5 && a.speciesId !== 'vibrio_lux') fleeFrom = heroPos;
    }
    if (fleeFrom) {
      a.state = 'FLEE';
      outSteer.subVectors(a.position, fleeFrom);
      return maxSpeed * (a.speciesId === 'spirillum' ? 1.15 : 1.0);
    }

    // 2. Vibrio fischeri & Micrococcus: tight Boids FLOCK!
    if (a.speciesId === 'vibrio_lux' || a.speciesId === 'coccus_cluster') {
      a.state = 'FLOCK';
      _ali.set(0, 0, 0);
      _coh.set(0, 0, 0);
      let flockCount = 0;
      for (let j = 0; j < _neighbors.length; j++) {
        const b = _neighbors[j];
        if (b === a || !b.alive || b.speciesId !== a.speciesId) continue;
        _ali.add(b.forward);
        _coh.add(b.position);
        flockCount++;
      }
      if (flockCount > 0) {
        _ali.divideScalar(flockCount).normalize();
        _coh.divideScalar(flockCount).sub(a.position).normalize();
        outSteer.addScaledVector(_ali, 1.35).addScaledVector(_coh, 0.95);
      }
      // At night, curious Vibrio schools drift gently toward bioluminescent hero or orbit softly
      if (a.speciesId === 'vibrio_lux') {
        a.flockGlow = THREE.MathUtils.clamp((0.35 + flockCount * 0.28) * Math.max(0.1, night * 1.4), 0, 2.2);
        if (night > 0.25 && heroBiolum) {
          _v1.subVectors(heroPos, a.position);
          const d = _v1.length();
          if (d > 4.5 && d < 18) outSteer.addScaledVector(_v1.normalize(), 0.7);
        }
      }
      // Subtle gentle cruise + orbital sway
      outSteer.x += Math.sin(this.time * 0.45 + a.phase) * 0.42;
      outSteer.y += Math.cos(this.time * 0.35 + a.phase * 1.3) * 0.2;
      outSteer.z += Math.cos(this.time * 0.42 + a.phase) * 0.42;
      return maxSpeed * (a.speciesId === 'coccus_cluster' ? 0.55 : 0.85);
    }

    // 3. Cyanobacterium & daytime Spirillum: PHOTOTAXIS (seek sunlit, unshaded zones by day!)
    if (a.speciesId === 'cyanobacterium' || (a.speciesId === 'spirillum' && night < 0.35)) {
      a.state = 'PHOTOTAXIS';
      const shaded = dewWorld?.isShaded ? dewWorld.isShaded(a.position, sunDir) : 0;
      if (shaded > 0.35) {
        // Swim laterally out of shadow toward sunlight
        outSteer.set(Math.cos(a.phase + this.time * 0.38), 0.35, Math.sin(a.phase + this.time * 0.38));
        return maxSpeed * 0.9;
      }
      outSteer.set(
        Math.sin(this.time * 0.34 + a.phase) * 0.8 + sunDir.x * 0.25,
        (heroPos.y + 3.0 - a.position.y) * 0.08 + sunDir.y * 0.15,
        Math.cos(this.time * 0.32 + a.phase) * 0.8 + sunDir.z * 0.25,
      );
      return maxSpeed * (a.speciesId === 'spirillum' ? 0.95 : 0.6);
    }

    // 4. Midday UV shade seeking for sensitive rods (E. coli)
    if (a.speciesId === 'ecoli_rod' && uv > 0.65 && dewWorld?.isShaded && dewWorld.isShaded(a.position, sunDir) < 0.25) {
      a.state = 'SEEK_SHADE';
      outSteer.set(-sunDir.x * 0.6 + Math.sin(a.phase) * 0.4, -0.25, -sunDir.z * 0.6 + Math.cos(a.phase) * 0.4);
      return maxSpeed * 0.72;
    }

    // 5. Methylobacterium: hover near leaf trichomes / cuticle fragments in DewWorld
    if (a.speciesId === 'methylobacterium' && dewWorld?.structures?.length) {
      a.state = 'FORAGE';
      let nearest = null;
      let bestD2 = 22 * 22;
      const list = dewWorld.structures;
      for (let k = 0; k < list.length; k++) {
        const st = list[k];
        if (st.catalogId !== 'leaf_trichome' && st.catalogId !== 'leaf_fragment' && st.catalogId !== 'spirogyra_algae') continue;
        const d2 = a.position.distanceToSquared(st.position);
        if (d2 < bestD2) {
          bestD2 = d2;
          nearest = st;
        }
      }
      if (nearest && bestD2 > 4.5 * 4.5) {
        outSteer.subVectors(nearest.position, a.position).normalize();
        outSteer.x += Math.sin(this.time * 0.7 + a.phase) * 0.4;
        outSteer.z += Math.cos(this.time * 0.7 + a.phase) * 0.4;
        return maxSpeed * 0.72;
      }
    }

    // 6. Default FORAGE: seek real feeding glucose patches or drifting food clumps!
    a.state = 'FORAGE';
    if (feeding?.patches?.length) {
      let bestP = null;
      let bestD2 = 18 * 18;
      for (let k = 0; k < feeding.patches.length; k++) {
        const pa = feeding.patches[k];
        if (pa.alive <= 2) continue;
        const d2 = a.position.distanceToSquared(pa.c);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestP = pa.c;
        }
      }
      if (bestP && bestD2 > 1.8 * 1.8) {
        outSteer.subVectors(bestP, a.position).normalize();
        outSteer.x += Math.sin(this.time * 0.8 + a.phase) * 0.35;
        outSteer.y += Math.cos(this.time * 0.65 + a.phase) * 0.25;
        outSteer.z += Math.cos(this.time * 0.75 + a.phase) * 0.35;
        return maxSpeed * 0.78;
      }
    }
    return this._wanderRunTumble(a, dt, maxSpeed * 0.65, outSteer);
  }

  _wanderRunTumble(a, dt, speed, outSteer) {
    if (a.tumbleTimer > 0) {
      a.tumbleTimer -= dt;
      _q2.setFromAxisAngle(a.tumbleAxis, 1.7 * dt);
      a.forward.applyQuaternion(_q2).normalize();
      outSteer.copy(a.forward);
      if (a.tumbleTimer <= 0) a.runTimer = 2.2 + this.rng() * 2.8;
      return speed * 0.2;
    }
    a.runTimer -= dt;
    if (a.runTimer <= 0) {
      a.tumbleTimer = 0.65 + this.rng() * 0.45;
      a.tumbleAxis.randomDirection();
    }
    outSteer.copy(a.forward);
    return speed;
  }

  // ------------------------------------------------------------------------------------- GPU Instanced Sync
  _syncInstances(night = envState.night ?? 0, heroBiolum = false) {
    if (!this.batches) return;
    for (const key in this.batches) this.batches[key].count = 0;
    this.flagBatch.count = 0;
    this.haloBatch.count = 0;

    const fBatch = this.flagBatch;
    const hBatch = this.haloBatch;

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a.alive) continue;
      const arch = a.species.bodyArchetype;
      const batch = this.batches[arch];
      if (!batch || batch.count >= batch.cap) continue;

      const idx = batch.count++;
      const s = a.baseScale * (a.engulfed ? Math.max(0.18, 1 - a.engulfSquish * 0.55) : 1);
      _s.set(s, s, s);
      _m.compose(a.position, a.quaternion, _s);
      batch.mesh.setMatrixAt(idx, _m);

      // Compute glow strength by species & Day/Night
      let glowStr = 0.35;
      if (a.speciesId === 'vibrio_lux') {
        glowStr = 0.25 + (a.flockGlow || 0.4) * (0.2 + night * 1.9);
      } else if (a.speciesId === 'cyanobacterium') {
        glowStr = 0.55 + (1 - night) * 0.55 + night * 0.45;
      } else if (a.isSister) {
        glowStr = heroBiolum ? 0.8 + night * 1.4 : 0.45 + night * 0.55;
      } else if (a.speciesId === 'lytic_phage') {
        glowStr = 0.65 + a.telegraph * 1.2;
      } else if (a.speciesId === 'bdellovibrio') {
        glowStr = 0.45 + a.telegraph * 1.3;
      } else if (a.speciesId === 'tetrahymena') {
        glowStr = 0.45 + a.telegraph * 0.9;
      }

      const o3 = idx * 3;
      const o4 = idx * 4;
      batch.tintArr[o3] = a.tint.r;
      batch.tintArr[o3 + 1] = a.tint.g;
      batch.tintArr[o3 + 2] = a.tint.b;
      batch.glowArr[o3] = a.glow.r;
      batch.glowArr[o3 + 1] = a.glow.g;
      batch.glowArr[o3 + 2] = a.glow.b;
      batch.stateArr[o4] = a.phase;
      batch.stateArr[o4 + 1] = a.damageFlash;
      batch.stateArr[o4 + 2] = a.telegraph;
      batch.stateArr[o4 + 3] = glowStr;
      batch.morphArr[o4] = a.thrust;
      batch.morphArr[o4 + 1] = a.speciesId === 'vibrio_lux' ? 0.25 : (ARCHETYPE_FLAG[arch] ?? 0);
      batch.morphArr[o4 + 2] = a.integrity / a.maxIntegrity;
      batch.morphArr[o4 + 3] = a.engulfSquish;

      // Shared instanced flagellum for motile species (skip while engulfed)
      if (!a.engulfed && HAS_FLAGELLUM.has(a.speciesId) && fBatch.count < fBatch.cap) {
        const fi = fBatch.count++;
        // Anchor flagellum snugly behind each archetype's rear pole
        const rearOff = arch === 'spiral' ? -1.02 : arch === 'comma' ? -0.62 : -0.84;
        _v1.set(0, 0, rearOff * s).applyQuaternion(a.quaternion).add(a.position);
        _s.set(s * 0.9, s * 0.9, s * 0.95);
        _m.compose(_v1, a.quaternion, _s);
        fBatch.mesh.setMatrixAt(fi, _m);
        const fo3 = fi * 3;
        const fo4 = fi * 4;
        fBatch.tintArr[fo3] = a.tint.r;
        fBatch.tintArr[fo3 + 1] = a.tint.g;
        fBatch.tintArr[fo3 + 2] = a.tint.b;
        fBatch.stateArr[fo4] = a.phase;
        fBatch.stateArr[fo4 + 1] = a.thrust;
        fBatch.stateArr[fo4 + 2] = a.speciesId === 'vibrio_lux' ? glowStr * 0.5 : 0.15;
        fBatch.stateArr[fo4 + 3] = 0;
      }

      // Shared additive halo for telegraphs, nocturnal Vibrio lux glow, cyanobacterial shimmer, or kin sisters
      const haloInt =
        a.telegraph > 0.05
          ? 0.25 + a.telegraph * 0.65
          : a.speciesId === 'vibrio_lux' && night > 0.22
            ? night * Math.min(0.68, 0.2 + (a.flockGlow || 0.3) * 0.35)
            : a.isSister && (night > 0.3 || heroBiolum)
              ? 0.28 + night * 0.32
              : a.damageFlash > 0.2
                ? a.damageFlash * 0.55
                : 0;

      if (!a.engulfed && haloInt > 0.03 && hBatch.count < hBatch.cap) {
        const hi = hBatch.count++;
        const hs = a.radius * (1.45 + a.telegraph * 0.55 + Math.sin(this.time * 8 + a.phase) * 0.08);
        _s.set(hs, hs, hs);
        _m.compose(a.position, a.quaternion, _s);
        hBatch.mesh.setMatrixAt(hi, _m);
        const ho3 = hi * 3;
        const ho4 = hi * 4;
        if (a.telegraph > 0.05) {
          _c.copy(a.glow).lerp(_cTele, 0.25);
          hBatch.glowArr[ho3] = _c.r;
          hBatch.glowArr[ho3 + 1] = _c.g;
          hBatch.glowArr[ho3 + 2] = _c.b;
        } else {
          hBatch.glowArr[ho3] = a.glow.r;
          hBatch.glowArr[ho3 + 1] = a.glow.g;
          hBatch.glowArr[ho3 + 2] = a.glow.b;
        }
        hBatch.stateArr[ho4] = a.phase;
        hBatch.stateArr[ho4 + 1] = haloInt;
        hBatch.stateArr[ho4 + 2] = 0;
        hBatch.stateArr[ho4 + 3] = 0;
      }
    }

    for (const key in this.batches) {
      const b = this.batches[key];
      b.mesh.count = b.count;
      if (b.count > 0) {
        b.mesh.instanceMatrix.needsUpdate = true;
        b.aTint.needsUpdate = true;
        b.aGlow.needsUpdate = true;
        b.aState.needsUpdate = true;
        b.aMorph.needsUpdate = true;
      }
    }
    fBatch.mesh.count = fBatch.count;
    if (fBatch.count > 0) {
      fBatch.mesh.instanceMatrix.needsUpdate = true;
      fBatch.aTint.needsUpdate = true;
      fBatch.aState.needsUpdate = true;
    }
    hBatch.mesh.count = hBatch.count;
    if (hBatch.count > 0) {
      hBatch.mesh.instanceMatrix.needsUpdate = true;
      hBatch.aGlow.needsUpdate = true;
      hBatch.aState.needsUpdate = true;
    }
  }

  getTelemetry() {
    const heroPos = this.hero?.group?.position ?? _v0.set(0, 0, 0);
    let totalAlive = 0;
    let predatorsNearby = 0;
    let nearestThreatDist = Infinity;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a.alive) continue;
      totalAlive++;
      if (PREDATORS.has(a.speciesId)) {
        const d = a.position.distanceTo(heroPos);
        if (d < 14) predatorsNearby++;
        if (d < nearestThreatDist) nearestThreatDist = d;
      }
    }
    return {
      totalAlive,
      predatorsNearby,
      nearestThreatDist,
      sisterCount: this.getSisterCount(),
      mutualistBonus: this.getMutualistBonus(heroPos),
    };
  }

  dispose() {
    if (this.scene) this.scene.remove(this.group);
    if (this.batches) {
      for (const key in this.batches) this.batches[key].mesh.geometry.dispose();
    }
    this.flagBatch?.mesh.geometry.dispose();
    this.haloBatch?.mesh.geometry.dispose();
    if (this.geos) {
      for (const key in this.geos) this.geos[key].dispose();
    }
    this.shellMat?.dispose();
    this.flagellaMat?.dispose();
    this.haloMat?.dispose();
  }
}
