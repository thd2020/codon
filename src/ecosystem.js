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
    speed: 3.8,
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
    tintHex: 0x7edec4,
    glowHex: 0xc2fae8,
    accentHex: 0x2a9d84,
    iconColor: hexCss(0x7edec4),
    accentColor: hexCss(0x2a9d84),
    knowledgeUnlocks: ['colicin_cloud', 'motor_array', 'porin_enrichment', 'rebuild_wall'],
  },
  {
    id: 'coccus_cluster',
    name: 'Micrococcus Diplococci',
    latin: 'Micrococcus luteus',
    category: 'organism',
    role: 'Drifter',
    sizeUm: 1.1,
    speed: 1.1,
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
    tintHex: 0xf2d99a,
    glowHex: 0xfff0c4,
    accentHex: 0xd9a843,
    iconColor: hexCss(0xf2d99a),
    accentColor: hexCss(0xd9a843),
    knowledgeUnlocks: ['shape_program', 'storage_granules', 'capsule_cloak'],
  },
  {
    id: 'methylobacterium',
    name: 'Methylobacterium Leaf-Native',
    latin: 'Methylobacterium extorquens',
    category: 'organism',
    role: 'Mutualist',
    sizeUm: 1.9,
    speed: 3.1,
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
    tintHex: 0xf29cb8,
    glowHex: 0xffcce0,
    accentHex: 0xd95f89,
    iconColor: hexCss(0xf29cb8),
    accentColor: hexCss(0xd95f89),
    knowledgeUnlocks: ['nutrient_noses', 'carotenoid_shield', 'secreted_hydrolase'],
  },
  {
    id: 'spirillum',
    name: 'Spirillum Corkscrew',
    latin: 'Spirillum volutans',
    category: 'organism',
    role: 'Agile Swimmer',
    sizeUm: 2.4,
    speed: 6.4,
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
    tintHex: 0x72c8f0,
    glowHex: 0xb8eeff,
    accentHex: 0x2f8ad9,
    iconColor: hexCss(0x72c8f0),
    accentColor: hexCss(0x2f8ad9),
    knowledgeUnlocks: ['kink_swimming', 'reverse_flick', 'pili_grapple'],
  },
  {
    id: 'cyanobacterium',
    name: 'Synechococcus Cyanobacterium',
    latin: 'Synechococcus elongatus',
    category: 'organism',
    role: 'Phototroph',
    sizeUm: 2.2,
    speed: 1.6,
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
    tintHex: 0x4cd69c,
    glowHex: 0x7effc6,
    accentHex: 0x1ea36e,
    iconColor: hexCss(0x4cd69c),
    accentColor: hexCss(0x1ea36e),
    knowledgeUnlocks: ['thylakoid_centre', 'carboxysome', 'keep_symbiont', 'photolyase'],
  },
  {
    id: 'bdellovibrio',
    name: 'Bdellovibrio Stalker',
    latin: 'Bdellovibrio bacteriovorus',
    category: 'organism',
    role: 'Predator',
    sizeUm: 1.3,
    speed: 7.4,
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
    tintHex: 0xe86b4a,
    glowHex: 0xffaa7a,
    accentHex: 0xc93b2b,
    iconColor: hexCss(0xe86b4a),
    accentColor: hexCss(0xc93b2b),
    knowledgeUnlocks: ['t6ss_spear', 'o_antigen_remodel', 'tailocin_dart', 'flagellar_harpoon'],
  },
  {
    id: 'tetrahymena',
    name: 'Tetrahymena Ciliate Grazer',
    latin: 'Tetrahymena vorax',
    category: 'organism',
    role: 'Apex Grazer',
    sizeUm: 2.3,
    speed: 4.2,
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
    tintHex: 0xb59ef2,
    glowHex: 0x9be9f5,
    accentHex: 0x7c5fd9,
    iconColor: hexCss(0xb59ef2),
    accentColor: hexCss(0x7c5fd9),
    knowledgeUnlocks: ['capsule_cloak', 'whole_cell_swallow', 'ros_burst', 'vesicle_decoys'],
  },
  {
    id: 'amoeba',
    name: 'Amoeba Micro-Drifter',
    latin: 'Acanthamoeba castellanii',
    category: 'organism',
    role: 'Engulfer',
    sizeUm: 2.1,
    speed: 2.0,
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
    tintHex: 0xc6cf7a,
    glowHex: 0xeaf2a6,
    accentHex: 0x8c9e3e,
    iconColor: hexCss(0xc6cf7a),
    accentColor: hexCss(0x8c9e3e),
    knowledgeUnlocks: ['excess_membrane', 'whole_cell_swallow', 'dissect_sequence', 'mscl_valves'],
  },
  {
    id: 'vibrio_lux',
    name: 'Vibrio fischeri Luminescer',
    latin: 'Aliivibrio fischeri',
    category: 'organism',
    role: 'Nocturnal Flocker',
    sizeUm: 1.7,
    speed: 4.5,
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
    tintHex: 0x5ce0f5,
    glowHex: 0x3ef4ff,
    accentHex: 0x16b8d8,
    iconColor: hexCss(0x5ce0f5),
    accentColor: hexCss(0x16b8d8),
    knowledgeUnlocks: ['quorum_lux', 'proteorhodopsin', 'redox_o2_sense'],
  },
  {
    id: 'lytic_phage',
    name: 'T4-Class Lytic Phage',
    latin: 'Tevenvirinae (T4-class)',
    category: 'organism',
    role: 'Parasite',
    sizeUm: 0.85,
    speed: 5.4,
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
    tintHex: 0x9b6cf7,
    glowHex: 0x64f0df,
    accentHex: 0x6b3fd9,
    iconColor: hexCss(0x9b6cf7),
    accentColor: hexCss(0x6b3fd9),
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
  speed: 5.6,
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
  tintHex: 0xa4f5e2,
  glowHex: 0x70ffe0,
  accentHex: 0x2a9d84,
  iconColor: hexCss(0xa4f5e2),
  accentColor: hexCss(0x2a9d84),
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
  coccus: 0,
  comma: 0,
  spiral: 1,
  ciliate: 2,
  amoeba: 3,
  filament: 4,
  phage: 5,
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

// ------------------------------------------------------------------------------------- Low-Poly Archetype Geometries
function prepForMerge(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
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
  // 1. Rod: capsule along +Z (~192 tris)
  const rod = new THREE.CapsuleGeometry(0.42, 0.92, 5, 10);
  rod.rotateX(Math.PI / 2);
  rod.deleteAttribute('uv');

  // 2. Coccus cluster: 3 merged pearly spheres (~240 tris)
  const c1 = new THREE.IcosahedronGeometry(0.32, 1);
  c1.translate(-0.21, 0.04, 0.14);
  const c2 = new THREE.IcosahedronGeometry(0.30, 1);
  c2.translate(0.22, -0.05, -0.08);
  const c3 = new THREE.IcosahedronGeometry(0.27, 1);
  c3.translate(-0.02, 0.19, -0.21);
  const coccus = safeMerge([c1, c2, c3]);

  // 3. Spiral (Spirillum): 2.5-turn corkscrew along Z (~240 tris)
  const spiralPts = [];
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    const ang = u * TAU * 2.4;
    const taper = Math.sin(u * Math.PI);
    const rr = 0.21 * (0.45 + 0.55 * taper);
    spiralPts.push(new THREE.Vector3(Math.cos(ang) * rr, Math.sin(ang) * rr, (u - 0.5) * 2.1));
  }
  const spiral = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiralPts), 24, 0.115, 5, false);
  spiral.deleteAttribute('uv');

  // 4. Comma (Bdellovibrio): sleek curved vibrio with tapered boring nose (~144 tris)
  const commaPts = [
    new THREE.Vector3(-0.06, 0.0, -0.62),
    new THREE.Vector3(0.14, 0.05, -0.18),
    new THREE.Vector3(0.16, 0.03, 0.24),
    new THREE.Vector3(-0.04, -0.04, 0.66),
  ];
  const comma = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(commaPts), 12, 0.20, 6, false);
  {
    const pos = comma.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const t = THREE.MathUtils.clamp((z + 0.65) / 1.32, 0, 1);
      // Sleek sharp anterior tip at +Z, smooth rounded tail at -Z
      const s = 0.45 + 0.72 * Math.sin(Math.pow(t, 0.75) * Math.PI);
      const cx = 0.12 * Math.sin(t * Math.PI);
      pos.setX(i, cx + (pos.getX(i) - cx) * s);
      pos.setY(i, pos.getY(i) * s);
    }
    comma.computeVertexNormals();
  }
  comma.deleteAttribute('uv');

  // 5. Ciliate (Tetrahymena): pear-shaped ovoid with recessed oral groove (~280 tris)
  const ciliate = new THREE.SphereGeometry(0.62, 14, 10);
  {
    const pos = ciliate.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      // Taper slightly forward (+Z) and widen slightly mid-rear
      const zn = z / 0.62;
      const pear = 1.0 - 0.18 * zn - 0.08 * zn * zn;
      x *= 0.86 * pear;
      y *= 0.78 * pear;
      z *= 1.42;
      // Subtle oral-groove depression on the upper-front flank
      const dx = x - 0.08;
      const dy = y - 0.36;
      const dz = z - 0.38;
      const groove = Math.exp(-(dx * dx * 12 + dy * dy * 10 + dz * dz * 6));
      x -= groove * 0.08;
      y -= groove * 0.16;
      pos.setXYZ(i, x, y, z);
    }
    ciliate.computeVertexNormals();
  }
  ciliate.deleteAttribute('uv');

  // 6. Amoeba: icosphere sculpted dynamically by pseudopod vertex shader (~320 tris)
  const amoeba = new THREE.IcosahedronGeometry(0.68, 2);
  amoeba.deleteAttribute('uv');

  // 7. Filament (Cyanobacterium): beaded 4-cell jade chain (~320 tris)
  const fPieces = [];
  const fOffsets = [
    [-0.04, 0.02, -0.78, 0.24],
    [0.04, -0.02, -0.26, 0.26],
    [-0.03, 0.03, 0.26, 0.26],
    [0.03, -0.02, 0.78, 0.24],
  ];
  for (const [fx, fy, fz, fr] of fOffsets) {
    const b = new THREE.IcosahedronGeometry(fr, 1);
    b.scale(0.92, 0.92, 1.18);
    b.translate(fx, fy, fz);
    fPieces.push(b);
  }
  const filament = safeMerge(fPieces);

  // 8. Phage (T4-class): icosahedral capsid + tail sheath + 4 splayed tail fibres (~84 tris)
  const pParts = [];
  const head = new THREE.IcosahedronGeometry(0.28, 0);
  head.scale(0.95, 0.95, 1.18);
  head.translate(0, 0, 0.30);
  pParts.push(head);
  const sheath = new THREE.CylinderGeometry(0.055, 0.048, 0.42, 6, 1);
  sheath.rotateX(Math.PI / 2);
  sheath.translate(0, 0, -0.10);
  pParts.push(sheath);
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * TAU + Math.PI / 4;
    const leg = new THREE.CylinderGeometry(0.015, 0.008, 0.38, 4, 1);
    leg.rotateX(Math.PI / 2 + 0.62);
    leg.rotateZ(ang);
    leg.translate(Math.cos(ang) * 0.14, Math.sin(ang) * 0.14, -0.40);
    pParts.push(leg);
  }
  const phage = safeMerge(pParts);

  // 9. Shared helical flagellum extending backward along -Z (~72 tris)
  const flagPts = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    const ang = u * TAU * 2.2;
    const amp = 0.03 + 0.12 * u;
    flagPts.push(new THREE.Vector3(Math.cos(ang) * amp, Math.sin(ang) * amp, -u * 1.95));
  }
  const flagellum = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(flagPts), 12, 0.022, 3, false);
  flagellum.deleteAttribute('uv');

  // 10. Shared halo sphere (~80 tris)
  const halo = new THREE.IcosahedronGeometry(1.0, 1);
  halo.deleteAttribute('uv');

  return { rod, coccus, spiral, comma, ciliate, amoeba, filament, phage, flagellum, halo };
}

// ------------------------------------------------------------------------------------- Thin-Film Shell Shaders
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
  varying float vArch;
  varying float vDist;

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

    // Gentle organic flow wobble
    float wob = sin(t * 2.3 + ph + p.z * 3.1) * 0.018;
    p.xy *= 1.0 + wob - 0.07 * thrust * smoothstep(0.0, -0.9, p.z);
    p.z *= 1.0 + 0.08 * thrust;

    // Archetype animations
    if (arch > 0.5 && arch < 1.5) {
      // Spiral corkscrew spin
      float ang = t * (4.5 + thrust * 7.0) + ph;
      float c = cos(ang), s = sin(ang);
      p.xy = mat2(c, -s, s, c) * p.xy;
      n.xy = mat2(c, -s, s, c) * n.xy;
    } else if (arch > 1.5 && arch < 2.5) {
      // Ciliate metachronal rim-cilia ripple
      float wave = sin(p.z * 14.0 - t * 11.0 + ph) * 0.022;
      p += n * wave;
    } else if (arch > 2.5 && arch < 3.5) {
      // Amoeba flowing lobose pseudopods
      vec3 dir = normalize(p + vec3(1e-5));
      float l1 = max(0.0, dot(dir, normalize(vec3(sin(t * 0.9 + ph), cos(t * 0.7 + ph * 1.3), sin(t * 0.8 - ph)))));
      float l2 = max(0.0, dot(dir, normalize(vec3(cos(t * 1.1 - ph), sin(t * 0.6 + ph), cos(t * 0.9 + ph)))));
      float l3 = max(0.0, dot(dir, normalize(vec3(-sin(t * 0.75 + ph), -cos(t * 0.85 - ph), 0.7))));
      float disp = pow(l1, 3.0) * 0.42 + pow(l2, 3.0) * 0.36 + pow(l3, 3.0) * 0.28;
      p += dir * disp;
    } else if (arch > 3.5 && arch < 4.5) {
      // Cyanobacterial filament gentle S-sway
      p.x += sin(p.z * 2.8 + t * 1.8 + ph) * 0.06;
      p.y += cos(p.z * 2.4 - t * 1.5 + ph) * 0.04;
    } else if (arch > 4.5) {
      // Phage subtle tail vibration when locked/telegraphing
      float tailMask = smoothstep(0.05, -0.35, p.z);
      p.xy *= 1.0 + tailMask * (0.08 + 0.22 * tel) * sin(t * 18.0 + ph);
    }

    // Telegraph pulse & combat damage quiver
    if (tel > 0.01) {
      p *= 1.0 + tel * 0.07 * sin(t * 16.0 + ph);
    }
    if (dmg > 0.01) {
      p += n * sin(p.z * 9.0 + t * 38.0) * dmg * 0.055;
    }
    // Endocytic squish as prey is pulled into hero pocket
    if (squish > 0.01) {
      p.xy *= mix(1.0, 0.72, squish);
      p.z *= mix(1.0, 0.82, squish);
    }

    vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * n);
    vV = cameraPosition - wp.xyz;
    vDist = length(vV);
    vTint = aTint;
    vGlow = aGlow;
    vState = aState;
    vLocalPos = p;
    vArch = arch;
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
  uniform float uLight;
  uniform float uNight;
  uniform float uEmit;

  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vTint;
  varying vec3 vGlow;
  varying vec4 vState;
  varying vec3 vLocalPos;
  varying float vArch;
  varying float vDist;

  // Thin-film interference tint (matches CellPass sea-glass iridescence cheaply)
  vec3 thinFilm(float f) {
    float p = 6.28318 * (1.25 * (1.0 - f) + 0.15);
    return 0.5 + 0.5 * cos(p + vec3(0.0, 2.1, 4.2));
  }

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(vV);
    if (!gl_FrontFacing) n = -n;
    float facing = clamp(abs(dot(n, v)), 0.0, 1.0);
    float fres = pow(1.0 - facing, 2.1);

    float ph = vState.x;
    float dmg = vState.y;
    float tel = vState.z;
    float glowAmt = vState.w;

    // Wrap solar lighting + sky/deep hemisphere fill
    float sunWrap = dot(n, uSunDir) * 0.5 + 0.5;
    vec3 hemi = mix(uDeep, uSky, n.y * 0.5 + 0.5);
    vec3 dayLit = vTint * (0.34 * hemi + 0.72 * uSunColor * sunWrap * sunWrap) * (0.38 + 0.62 * uLight);

    // Translucent sea-glass thin-film rim shimmer
    vec3 film = thinFilm(facing) * mix(uSunColor, uSky, 0.45) * (0.28 + 0.52 * uLight);
    vec3 col = dayLit + film * fres * 0.65;

    // Internal glowing core / nucleoid / thylakoid bands
    float core = pow(facing, 2.6);
    float band = 1.0;
    if (vArch > 3.5 && vArch < 4.5) {
      // Cyanobacterium glowing thylakoid stacks
      band = 0.65 + 0.55 * sin(vLocalPos.z * 16.0 + uTime * 2.0 + ph);
    } else if (vArch > 1.5 && vArch < 2.5) {
      // Ciliate shimmering rim cilia accent
      col += vGlow * fres * (0.45 + 0.35 * sin(vLocalPos.z * 26.0 - uTime * 14.0 + ph));
    }

    // Nocturnal bioluminescence & organelle self-glow (radiant at dusk & night!)
    float emitBoost = mix(0.28, 1.65, uNight) + uEmit * 0.75;
    col += vGlow * (core * 0.55 + fres * 0.35) * glowAmt * band * emitBoost;

    // Telegraph shimmer (shape + pulsing edge wave for clear threat readability)
    if (tel > 0.01) {
      float pulse = 0.55 + 0.45 * sin(uTime * 18.0 + ph);
      col += mix(vGlow, vec3(1.0, 0.82, 0.55), 0.4) * (0.35 + fres * 1.15) * tel * pulse;
    }

    // Brief warm-white damage flare
    if (dmg > 0.01) {
      col = mix(col, vec3(1.25, 1.12, 0.95), dmg * 0.65);
    }

    // Dissolve seamlessly into water dome fog (no hard edges anywhere)
    float fogF = 1.0 - exp(-vDist * vDist * 0.00058);
    vec3 viewDir = -v;
    vec3 waterBg = mix(mix(uDeep, uMid, smoothstep(-0.5, 0.1, viewDir.y)), uSky, smoothstep(0.05, 0.55, viewDir.y));
    vec3 fogCol = mix(uFog, waterBg, 0.5);
    col = mix(col, fogCol, clamp(fogF, 0.0, 0.96));

    // Sea-glass translucency: crisper core & Fresnel rim, softer mid-band
    float alpha = clamp(0.68 + 0.24 * fres + 0.14 * core + 0.16 * tel + 0.12 * clamp(glowAmt * uNight, 0.0, 1.0), 0.55, 0.96);
    alpha *= (1.0 - smoothstep(34.0, 44.0, vDist));
    // Gentle near-lens fade
    alpha *= smoothstep(0.35, 0.95, vDist);

    gl_FragColor = vec4(col, alpha);
  }
`;

const FLAGELLA_VERT = /* glsl */ `
  uniform float uTime;
  attribute vec3 aTint;
  attribute vec4 aState; // x: phase, y: thrust, z: glow, w: unused
  varying vec3 vTint;
  varying float vDist;
  varying float vU;
  varying float vGlow;

  void main() {
    vec3 p = position;
    float u = clamp(-p.z / 1.95, 0.0, 1.0);
    float ph = aState.x;
    float thrust = aState.y;
    float ang = uTime * (8.0 + thrust * 18.0) + ph - u * 6.0;
    float c = cos(ang), s = sin(ang);
    p.xy = mat2(c, -s, s, c) * p.xy;
    p.x += sin(u * 5.0 - uTime * (6.0 + thrust * 10.0) + ph) * 0.07 * u;
    vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vTint = aTint;
    vDist = length(cameraPosition - wp.xyz);
    vU = u;
    vGlow = aState.z;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FLAGELLA_FRAG = /* glsl */ `
  uniform vec3 uFog;
  uniform float uLight;
  uniform float uNight;
  varying vec3 vTint;
  varying float vDist;
  varying float vU;
  varying float vGlow;

  void main() {
    vec3 col = vTint * (0.45 + 0.55 * uLight) + vTint * vGlow * (0.3 + 0.9 * uNight);
    float fogF = 1.0 - exp(-vDist * vDist * 0.00062);
    col = mix(col, uFog, clamp(fogF, 0.0, 0.96));
    float a = (1.0 - vU * 0.85) * 0.65 * (1.0 - smoothstep(24.0, 34.0, vDist));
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
    float ring = pow(1.0 - facing, 1.6) * 0.7 + pow(facing, 2.2) * 0.45;
    float fade = 1.0 - smoothstep(26.0, 38.0, vDist);
    float a = clamp(ring * vInt * fade, 0.0, 0.85);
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
      uFog: envUniforms.uFog,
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
      runTimer: 1.0 + this.rng() * 3.0,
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

      // Viscous low-Reynolds steering: velocity tracks target direction rapidly with zero elastic bounce
      if (_steer.lengthSq() > 1e-6) {
        _steer.normalize();
        const turnLerp = 1 - Math.exp(-step * (a.speciesId === 'amoeba' ? 2.2 : 5.5));
        a.forward.lerp(_steer, turnLerp).normalize();
      }
      const targetVx = a.forward.x * desiredSpeed;
      const targetVy = a.forward.y * desiredSpeed;
      const targetVz = a.forward.z * desiredSpeed;
      const velLerp = 1 - Math.exp(-step * 6.5);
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
        _q2.setFromAxisAngle(_up, step * 0.45);
        a.quaternion.premultiply(_q2);
      } else if (a.forward.lengthSq() > 1e-6) {
        _q.setFromUnitVectors(_zAxis, a.forward);
        a.quaternion.slerp(_q, 1 - Math.exp(-step * 8.0));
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
    // Escort hero in a gentle flanking orbit
    const ang = this.time * 0.55 + a.phase;
    a.targetPos.set(heroPos.x + Math.cos(ang) * 3.4, heroPos.y + Math.sin(ang * 0.7) * 1.1, heroPos.z + Math.sin(ang) * 3.4);
    outSteer.subVectors(a.targetPos, a.position);
    const d = outSteer.length();
    return d > 1.2 ? Math.min(maxSpeed, d * 1.4) : maxSpeed * 0.22;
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
      return maxSpeed * 1.05;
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
      return maxSpeed * 1.38;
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
      return maxSpeed * (a.speciesId === 'spirillum' ? 1.25 : 1.05);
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
      outSteer.x += Math.sin(this.time * 0.6 + a.phase) * 0.45;
      outSteer.y += Math.cos(this.time * 0.45 + a.phase * 1.3) * 0.22;
      outSteer.z += Math.cos(this.time * 0.55 + a.phase) * 0.45;
      return maxSpeed * (a.speciesId === 'coccus_cluster' ? 0.55 : 0.85);
    }

    // 3. Cyanobacterium & daytime Spirillum: PHOTOTAXIS (seek sunlit, unshaded zones by day!)
    if (a.speciesId === 'cyanobacterium' || (a.speciesId === 'spirillum' && night < 0.35)) {
      a.state = 'PHOTOTAXIS';
      const shaded = dewWorld?.isShaded ? dewWorld.isShaded(a.position, sunDir) : 0;
      if (shaded > 0.35) {
        // Swim laterally out of shadow toward sunlight
        outSteer.set(Math.cos(a.phase + this.time * 0.5), 0.35, Math.sin(a.phase + this.time * 0.5));
        return maxSpeed * 0.9;
      }
      outSteer.set(
        Math.sin(this.time * 0.45 + a.phase) * 0.8 + sunDir.x * 0.25,
        (heroPos.y + 3.0 - a.position.y) * 0.08 + sunDir.y * 0.15,
        Math.cos(this.time * 0.42 + a.phase) * 0.8 + sunDir.z * 0.25,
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
        outSteer.x += Math.sin(this.time + a.phase) * 0.4;
        outSteer.z += Math.cos(this.time + a.phase) * 0.4;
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
        outSteer.x += Math.sin(this.time * 1.2 + a.phase) * 0.35;
        outSteer.y += Math.cos(this.time * 0.9 + a.phase) * 0.25;
        outSteer.z += Math.cos(this.time * 1.1 + a.phase) * 0.35;
        return maxSpeed * 0.78;
      }
    }
    return this._wanderRunTumble(a, dt, maxSpeed * 0.65, outSteer);
  }

  _wanderRunTumble(a, dt, speed, outSteer) {
    if (a.tumbleTimer > 0) {
      a.tumbleTimer -= dt;
      _q2.setFromAxisAngle(a.tumbleAxis, 3.6 * dt);
      a.forward.applyQuaternion(_q2).normalize();
      outSteer.copy(a.forward);
      if (a.tumbleTimer <= 0) a.runTimer = 1.2 + this.rng() * 2.8;
      return speed * 0.2;
    }
    a.runTimer -= dt;
    if (a.runTimer <= 0) {
      a.tumbleTimer = 0.35 + this.rng() * 0.45;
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
      batch.morphArr[o4 + 1] = ARCHETYPE_FLAG[arch] ?? 0;
      batch.morphArr[o4 + 2] = a.integrity / a.maxIntegrity;
      batch.morphArr[o4 + 3] = a.engulfSquish;

      // Shared instanced flagellum for motile species (skip while engulfed)
      if (!a.engulfed && HAS_FLAGELLUM.has(a.speciesId) && fBatch.count < fBatch.cap) {
        const fi = fBatch.count++;
        // Anchor flagellum behind rear pole (-0.75 * s along local Z)
        _v1.set(0, 0, -0.78 * s).applyQuaternion(a.quaternion).add(a.position);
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
