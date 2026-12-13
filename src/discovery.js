import * as THREE from 'three';

// Codon Field Codex & Live Optical Discovery System.
// Pure dependency-injected architecture (zero imports of ecosystem.js / dew-world.js / evolution.js)
// so it runs identically in WebGL gameplay and headless Node unit tests.

export const DISCOVERY_STAGES = Object.freeze({
  UNDISCOVERED: 0,
  SIGHTED: 1,
  SCANNED: 2,
  SEQUENCED: 3,
});

export const STAGE_LABELS = Object.freeze([
  'Undiscovered',
  'Sighted',
  'Scanned',
  'Sequenced',
]);

// Five player-facing Honesty Badges from docs/design/gameplay.md §0.
export const HONESTY_META = Object.freeze({
  Established: {
    label: 'Established',
    short: 'Established',
    tone: 'established',
    color: '#6ad4bc',
    note: 'Real biology in E. coli-like cells or documented horizontal gene transfer.',
  },
  'Established · laboratory': {
    label: 'Established · laboratory',
    short: 'Lab-built',
    tone: 'established',
    color: '#72cfe3',
    note: 'Demonstrated in a laboratory, not yet observed in wild bacteria.',
  },
  Debated: {
    label: 'Debated',
    short: 'Debated',
    tone: 'debated',
    color: '#e5ba62',
    note: 'Real phenomenon whose limits or ecological generality remain contested.',
  },
  Hypothesis: {
    label: 'Hypothesis',
    short: 'Hypothesis',
    tone: 'hypothesis',
    color: '#b394e6',
    note: 'Published scientific proposal that has not yet been settled.',
  },
  'Codon staging': {
    label: 'Codon staging',
    short: 'Scaled',
    tone: 'staging',
    color: '#d69868',
    note: 'Real biology compressed in time or scaled for microscope readability.',
  },
  'Codon invention': {
    label: 'Codon invention',
    short: 'Invention',
    tone: 'invention',
    color: '#e06c75',
    note: 'Extrapolated bacterial design placed beside its real biological analogue.',
  },
  'Codon invention · road not taken': {
    label: 'Codon invention · road not taken',
    short: 'Road not taken',
    tone: 'road',
    color: '#c78cc0',
    note: 'Real in another clade of life, never observed in a cell like ours.',
  },
});

// Readable fallback names for all 48 evolutionary nodes so Knowledge Gate chips stay crisp
// even when DiscoverySystem is inspected without an EvolutionSystem attached.
export const EVOLUTION_NODE_LABELS = Object.freeze({
  flagellar_bundle: 'Flagellar Bundle',
  motor_array: 'Polar & Lateral Motor Array',
  reverse_flick: 'Reverse-and-Flick Tumble',
  shape_program: 'Morphological Forms (1–4)',
  pili_grapple: 'Type IV Pili Grapple',
  gliding_motility: 'Surface Gliding',
  kink_swimming: 'Helical Kink-Swimming',
  gas_vesicles: 'Gas Vesicles & Magnetosome Chain',
  naked_jelly: 'Naked Jelly Envelope',
  excess_membrane: 'Excess Membrane',
  mscl_valves: 'MscL/MscS Relief Valves',
  hopanoid_stiffener: 'Hopanoid Stiffener',
  porin_enrichment: 'Maltose & Sugar Porins',
  o_antigen_remodel: 'O-Antigen Remodel',
  capsule_cloak: 'Polysaccharide Capsule Cloak',
  rebuild_wall: 'Rebuild Peptidoglycan Wall',
  pts_glycolysis: 'PTS & Glycolysis',
  respiration_chain: 'Respiration Chain',
  atp_synthase_gear: 'ATP Synthase c-Ring Tuning',
  storage_granules: 'Glycogen & PolyP Granules',
  proteorhodopsin: 'Proteorhodopsin Proton Pump',
  thylakoid_centre: 'Photosynthetic Thylakoids',
  carboxysome: 'Carboxysome Microcompartments',
  photolyase: 'Blue-Light Photolyase',
  secreted_hydrolase: 'Secreted Hydrolases',
  tethered_hydrolase: 'Tethered Hydrolases',
  t6ss_spear: 'Type VI Secretion Spear',
  colicin_cloud: 'Colicin Toxin Cloud',
  tailocin_dart: 'Tailocin PMF Dart',
  vesicle_decoys: 'Outer-Membrane Decoy Vesicles',
  ros_burst: 'Oxidative Burst',
  flagellar_harpoon: 'Flagellar Harpoon',
  chemoreceptor_array: 'Chemoreceptor Array',
  nutrient_noses: 'Expanded Chemotaxis Noses',
  redox_o2_sense: 'O₂ & Redox Aerotaxis',
  uv_thermosense: 'UV & Thermosense',
  spherical_microlens: 'Spherical Microlens Focus',
  predator_chatter: 'Predator & Phage Chatter',
  quorum_lux: 'Quorum Bioluminescence (lux)',
  e_dna_resonance: 'Natural Competence & eDNA Sense',
  endocytic_sip: 'Endocytic Sip',
  whole_cell_swallow: 'Whole-Cell Swallow',
  dissect_sequence: 'Dissect & Sequence',
  keep_symbiont: 'Keep-Not-Digest Endosymbiosis',
  restriction_mod: 'Restriction-Modification',
  crispr_memory: 'CRISPR Spacer Array',
  carotenoid_shield: 'Carotenoid Sunscreen & Catalase',
  ribosome_fleet: 'Expanded Ribosome Fleet',
});

// 4 built-in Dew-Drop World Phenomena automatically registered by DiscoverySystem.
export const BUILT_IN_PHENOMENA = Object.freeze([
  {
    id: 'solar_uv_focus',
    name: 'Hair-Held Bead UV Focus',
    latin: 'Caustica solaris',
    category: 'phenomenon',
    sizeUm: '18–45 µm caustic',
    honesty: 'Codon staging',
    dateStamp: 'Optical physics',
    summary: 'A hair-held dew bead acts as a ball lens, focusing midday sunlight and UV downward.',
    ecology: 'Pure water transmits ~97% of UV, so real shade inside a drop is strictly lateral.',
    gameplayTip: 'Shelter behind a trichome or algal strand at noon, or express Carotenoids and Photolyase.',
    dayActivity: 1.0,
    nightActivity: 0.0,
    threat: 'Midday UV stress',
    dnaReward: 30,
    iconColor: '#e5ba62',
    accentColor: '#b394e6',
    knowledgeUnlocks: ['uv_thermosense', 'carotenoid_shield', 'photolyase'],
    sourceLabel: 'Ball-lens leaf optics',
  },
  {
    id: 'nocturnal_anoxia',
    name: 'Nocturnal Micro-Anoxia',
    latin: 'Hypoxia nocturna',
    category: 'phenomenon',
    sizeUm: '6–20 µm pocket',
    honesty: 'Codon staging',
    dateStamp: 'Pre-LUCA',
    summary: 'After sunset, algal O₂ stops while crowded microbes respire into local low-O₂ pockets.',
    ecology: 'When local respiration outpaces meniscus diffusion, cells fall back to low-yield fermentation.',
    gameplayTip: 'Rise toward the upper meniscus or air bubbles at night, or express O₂ Aerotaxis.',
    dayActivity: 0.15,
    nightActivity: 0.95,
    threat: 'PMF & ATP slowdown',
    dnaReward: 30,
    iconColor: '#72cfe3',
    accentColor: '#e06c75',
    knowledgeUnlocks: ['redox_o2_sense', 'atp_synthase_gear', 'storage_granules'],
    sourceLabel: 'Oxygen diffusion in dense crowds',
  },
  {
    id: 'endocytic_seal',
    name: 'Clean Endocytic Seal',
    latin: 'Endocytosis',
    category: 'phenomenon',
    sizeUm: '0.2–1.2 µm cup',
    honesty: 'Codon invention · road not taken',
    dateStamp: 'Road not taken',
    summary: 'Without a rigid wall, the bilayer folds inward around food or prey and pinches shut.',
    ecology: 'Planctomycetes show bacteria can evolve endocytosis; going wall-less trades armour for reach.',
    gameplayTip: 'Time the closing seal cleanly to speed digestion and keep scent plumes contained.',
    dayActivity: 0.8,
    nightActivity: 0.8,
    threat: 'Brief membrane exposure',
    dnaReward: 35,
    iconColor: '#6ad4bc',
    accentColor: '#d892b4',
    knowledgeUnlocks: ['whole_cell_swallow', 'dissect_sequence', 'keep_symbiont'],
    sourceLabel: 'Planctomycete bacterial endocytosis',
  },
  {
    id: 'quorum_bioluminescence',
    name: 'Nocturnal Quorum lux Glow',
    latin: 'Bioluminescentia',
    category: 'phenomenon',
    sizeUm: '8–30 µm school',
    honesty: 'Established',
    dateStamp: 'Vibrio fischeri',
    summary: 'Dense nocturnal schools cross an autoinducer threshold and switch on cyan luciferase.',
    ecology: 'Quorum sensing spares lone cells from spending ATP and O₂ on light nobody can see.',
    gameplayTip: 'Follow glowing Vibrio schools after dusk to scan and unlock Quorum Bioluminescence.',
    dayActivity: 0.1,
    nightActivity: 1.0,
    threat: 'Visibility to night hunters',
    dnaReward: 35,
    iconColor: '#6ad4bc',
    accentColor: '#72cfe3',
    knowledgeUnlocks: ['quorum_lux', 'predator_chatter', 'e_dna_resonance'],
    sourceLabel: 'Vibrio fischeri lux operon',
  },
]);

// Curated "Where We Cheated" registry per docs/design/gameplay.md §0, §2.1, §2.3, §4.1 & §4.3.
export const WHERE_WE_CHEATED = Object.freeze([
  {
    id: 'wallless_flagellar_motor',
    title: 'Wall-Less Flagellar Motor Brace',
    badge: 'Codon staging',
    code: 'RX',
    whereInGame: 'Default swimming, burst sprint, and tumble',
    whatWeDid: 'The wall-less hero runs rear flagella immediately at reduced unbraced speed.',
    realBiology: 'Real MotB stators bolt onto rigid peptidoglycan; wall-less cells cannot brace rotary flagella.',
    honestAlternative: 'Rebuild the cell wall for braced speed, or switch to gliding or kink-swimming.',
    sourceLabel: 'MotB stator anchoring',
  },
  {
    id: 'compressed_gene_install',
    title: 'Compressed Gene Installation',
    badge: 'Codon staging',
    code: 'RX',
    whereInGame: 'Genome expression and trait installation',
    whatWeDid: 'Expressed genes build new organelles, coats, and weapons within seconds.',
    realBiology: 'Real prokaryotic translation takes tens of seconds per protein and minutes per fleet.',
    honestAlternative: 'Every expressed trait permanently claims Proteome share until ribosome capacity expands.',
    sourceLabel: 'Prokaryotic translation rates',
  },
  {
    id: 'compact_ciliate_scale',
    title: 'Compact Micro-Grazer Scale',
    badge: 'Codon staging',
    code: 'RX',
    whereInGame: 'Tetrahymena grazers and amoebae in the drop',
    whatWeDid: 'Predatory ciliates swim at 2–4× your length to share one readable frame.',
    realBiology: 'Real Tetrahymena span 50–200 µm, roughly 25–100× a bacterium’s length.',
    honestAlternative: 'Each specimen plate prints its true biological micron size.',
    sourceLabel: 'Tetrahymena vorax morphometrics',
  },
  {
    id: 'wallless_bacterial_engulfment',
    title: 'Wall-Less Bacterial Engulfment',
    badge: 'Codon invention · road not taken',
    code: 'RN',
    whereInGame: 'Endocytosis, whole-cell swallow, and endosymbiosis',
    whatWeDid: 'Losing the wall unlocks phagocytosis, whole-cell swallow, and living symbiont partners.',
    realBiology: 'Bacterial phagocytosis occurs in walled planctomycetes, never in wall-less E. coli L-forms.',
    honestAlternative: 'Rebuilding the peptidoglycan wall disables engulfment while active.',
    sourceLabel: 'Planctomycete endocytosis',
  },
  {
    id: 'local_oxygen_scaling',
    title: 'Local Oxygen & Shade Gradients',
    badge: 'Codon staging',
    code: 'RX',
    whereInGame: 'Nocturnal anoxia, algal O₂ auras, and trichome shade',
    whatWeDid: 'Crowds carve local anoxic pockets across tens of micrometres beside algal O₂ auras.',
    realBiology: 'Steep oxygen gradients need 100+ µm biofilms, while pure water shade stays strictly lateral.',
    honestAlternative: 'Light and UV drop only behind real physical structures, never by fake water depth.',
    sourceLabel: 'Micro-scale oxygen diffusion',
  },
  {
    id: 'codon_chimera_tools',
    title: 'Flagellar Harpoon & Gene Dissection',
    badge: 'Codon invention',
    code: 'INV',
    whereInGame: 'Flagellar Harpoon and post-engulf gene dissection',
    whatWeDid: 'Flagellar Harpoon reels prey on a pilus line; Dissect extracts targeted gene discounts.',
    realBiology: 'Flagella and Type IV pili are real separately, and natural competence samples random DNA.',
    honestAlternative: 'Both sit alongside real bacterial weapons: Type VI spears, colicins, and tailocins.',
    sourceLabel: 'Type IV pili and natural competence',
  },
  {
    id: 'visible_lux_and_caustics',
    title: 'Readable Nocturnal Glow & Caustics',
    badge: 'Codon staging',
    code: 'RX',
    whereInGame: 'Nocturnal Vibrio schools, lux glow, and water caustics',
    whatWeDid: 'Small nocturnal Vibrio schools glow softly and gentle caustics mark sunlight direction.',
    realBiology: 'Bioluminescence needs dense colonies to see, and calm micro-drops stay nearly ripple-free.',
    honestAlternative: 'Glow stays dimmed by day and scales dynamically with darkness.',
    sourceLabel: 'Quorum threshold and capillary damping',
  },
]);

// Standard sense codons (excluding UAA/UAG/UGA stop codons) for deterministic mRNA ciphers.
const SENSE_CODONS = [
  'UUU', 'UUC', 'UUA', 'UUG', 'CUU', 'CUC', 'CUA', 'CUG',
  'AUU', 'AUC', 'AUA', 'GUU', 'GUC', 'GUA', 'GUG',
  'UCU', 'UCC', 'UCA', 'UCG', 'CCU', 'CCC', 'CCA', 'CCG',
  'ACU', 'ACC', 'ACA', 'ACG', 'GCU', 'GCC', 'GCA', 'GCG',
  'UAU', 'UAC', 'CAU', 'CAC', 'CAA', 'CAG', 'AAU', 'AAC',
  'AAA', 'AAG', 'GAU', 'GAC', 'GAA', 'GAG', 'UGU', 'UGC',
  'UGG', 'CGU', 'CGC', 'CGA', 'CGG', 'AGU', 'AGC', 'AGA',
  'AGG', 'GGU', 'GGC', 'GGA', 'GGG',
];

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function codonCipherFor(id) {
  const h = hashString(String(id || 'codon'));
  const c2 = SENSE_CODONS[h % SENSE_CODONS.length];
  const c3 = SENSE_CODONS[((h >>> 8) ^ (h >>> 16)) % SENSE_CODONS.length];
  return ['AUG', c2, c3];
}

export function formatCodonRibbon(id, stage = 0) {
  const [c1, c2, c3] = codonCipherFor(id);
  if (stage <= 0) return `[${c1} ···]`;
  if (stage === 1) return `[${c1} · ${c2} ···]`;
  return `[${c1} · ${c2} · ${c3}]`;
}

function toCssColor(value, fallback = '#2a9d84') {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `#${(value >>> 0).toString(16).padStart(6, '0')}`;
  }
  return fallback;
}

function normalizeHonesty(raw) {
  if (!raw || typeof raw !== 'string') return 'Established';
  const s = raw.trim();
  if (HONESTY_META[s]) return s;
  const low = s.toLowerCase();
  if (low.includes('road not taken') || low === 'rn') return 'Codon invention · road not taken';
  if (low.includes('lab') || low === 'rs') return 'Established · laboratory';
  if (low.includes('staging') || low === 'rx') return 'Codon staging';
  if (low.includes('invention') || low === 'inv') return 'Codon invention';
  if (low.includes('debated')) return 'Debated';
  if (low.includes('hypothesis') || low === 'h') return 'Hypothesis';
  return 'Established';
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseHexRgb(hex, fallback = [76, 224, 192]) {
  if (typeof hex !== 'string') return fallback;
  const s = hex.trim().replace(/^#/, '');
  if (s.length === 3) {
    return [
      parseInt(s[0] + s[0], 16) || fallback[0],
      parseInt(s[1] + s[1], 16) || fallback[1],
      parseInt(s[2] + s[2], 16) || fallback[2],
    ];
  }
  if (s.length >= 6) {
    const r = parseInt(s.slice(0, 2), 16);
    const g = parseInt(s.slice(2, 4), 16);
    const b = parseInt(s.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
  }
  return fallback;
}

function rgbToHex([r, g, b]) {
  const c = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function mixHex(hexA, hexB, t) {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  return rgbToHex([
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]);
}

function plateScaleLabel(entry) {
  const sz = entry?.sizeUm;
  if (typeof sz === 'number' && Number.isFinite(sz)) {
    if (sz < 1.0) return '0.5 µm';
    if (sz < 1.6) return '1 µm';
    return '2 µm';
  }
  if (typeof sz === 'string' && sz.trim()) {
    const m = sz.match(/(\d+(?:\.\d+)?)/);
    if (m) {
      const n = parseFloat(m[1]);
      if (n >= 20) return '20 µm';
      if (n >= 10) return '10 µm';
      if (n >= 4) return '5 µm';
      if (n >= 1) return '2 µm';
      return '0.5 µm';
    }
  }
  return entry?.category === 'dew' ? '10 µm' : '2 µm';
}

function buildPlateBokeh(h, discovered, sighted, glowHex, accentHex) {
  const b1x = 18 + (h % 34);
  const b1y = 16 + ((h >>> 5) % 26);
  const b1r = 9 + ((h >>> 10) % 10);
  const b2x = 114 + ((h >>> 13) % 32);
  const b2y = 66 + ((h >>> 18) % 28);
  const b2r = 12 + ((h >>> 22) % 12);
  const b3x = 112 + ((h >>> 7) % 36);
  const b3y = 16 + ((h >>> 15) % 24);
  const b3r = 5 + ((h >>> 25) % 7);
  const b4x = 22 + ((h >>> 11) % 28);
  const b4y = 74 + ((h >>> 20) % 22);
  const b4r = 6 + ((h >>> 3) % 8);
  const op = discovered ? 0.14 : sighted ? 0.09 : 0.06;
  const ringOp = discovered ? 0.18 : sighted ? 0.11 : 0.07;

  return `<g pointer-events="none">
    <circle cx="${b1x}" cy="${b1y}" r="${b1r}" fill="${glowHex}" opacity="${(op * 0.65).toFixed(3)}"/>
    <circle cx="${b1x}" cy="${b1y}" r="${b1r}" fill="none" stroke="${glowHex}" stroke-width="0.8" opacity="${ringOp.toFixed(3)}"/>
    <circle cx="${b2x}" cy="${b2y}" r="${b2r}" fill="${accentHex}" opacity="${(op * 0.55).toFixed(3)}"/>
    <circle cx="${b2x}" cy="${b2y}" r="${b2r}" fill="none" stroke="${accentHex}" stroke-width="0.7" opacity="${(ringOp * 0.85).toFixed(3)}"/>
    <circle cx="${b3x}" cy="${b3y}" r="${b3r}" fill="none" stroke="#9be8f2" stroke-width="0.7" opacity="${(ringOp * 0.9).toFixed(3)}"/>
    <circle cx="${b4x}" cy="${b4y}" r="${b4r}" fill="#8ad8ec" opacity="${(op * 0.45).toFixed(3)}"/>
    <circle cx="${(b1x + 28) % 150}" cy="${(b4y + 12) % 98}" r="1.1" fill="#d4f6ff" opacity="${discovered ? '0.45' : '0.18'}"/>
    <circle cx="${(b2x - 19 + 160) % 150}" cy="${(b3y + 14) % 98}" r="0.9" fill="#d4f6ff" opacity="${discovered ? '0.38' : '0.14'}"/>
  </g>`;
}

// Bespoke dark-field / phase-contrast photomicrography SVG artwork for every specimen,
// dew structure, and phenomenon.
// Stage 0 = ghostly unfocused silhouette + [AUG ···]
// Stage 1 = crisp rim-lit dark-field silhouette + viewfinder brackets
// Stage 2 = full luminous dark-field microscopy plate + bottom-right µm scale tick
// Stage 3 = full luminous plate + iridescent sequenced diffraction halo
export function generateSpecimenPlateSvg(entry, stage = 2) {
  const id = entry?.id || 'unknown';
  const category = entry?.category || 'organism';
  const rawPrimary = toCssColor(entry?.iconColor ?? entry?.tintHex, '#4ce0c0');
  const rawAccent = toCssColor(entry?.accentColor ?? entry?.accentHex ?? entry?.glowHex, '#84d8f2');
  const discovered = stage >= DISCOVERY_STAGES.SCANNED;
  const sequenced = stage >= DISCOVERY_STAGES.SEQUENCED;
  const sighted = stage === DISCOVERY_STAGES.SIGHTED;
  const locked = stage <= DISCOVERY_STAGES.UNDISCOVERED;

  const h = hashString(id);
  const uid = `p_${hashString(`${id}_${stage}`).toString(36)}`;

  // Optical dark-field condenser palette (#081520 -> #112737)
  const bgCenter = discovered ? '#112737' : sighted ? '#0d2030' : '#0a1824';
  const bgEdge = discovered ? '#081520' : '#060f18';
  const luminousMain = mixHex(rawPrimary, '#e6fffb', 0.14);
  const luminousAccent = mixHex(rawAccent, '#f4fbff', 0.18);

  const fillMain = discovered ? luminousMain : sighted ? '#1b384c' : '#243a4d';
  const fillCore = discovered ? mixHex(luminousMain, '#091b28', 0.56) : sighted ? '#0f2332' : '#182b3b';
  const fillAccent = discovered ? luminousAccent : sighted ? '#4c8ca4' : '#415b70';
  const rim = discovered
    ? mixHex(luminousMain, '#ffffff', 0.48)
    : sighted
      ? mixHex(luminousMain, '#7ce8f5', 0.62)
      : '#5b7891';
  const spec = discovered ? '#effcff' : sighted ? '#a8e8f2' : '#738fa8';
  const bodyOp = discovered ? '0.84' : sighted ? '0.68' : '0.32';
  const orgOp = discovered ? '0.88' : sighted ? '0.26' : '0.10';
  const rimW = discovered ? '1.65' : sighted ? '1.8' : '1.15';
  const rimOp = discovered ? '0.92' : sighted ? '0.88' : '0.36';
  const glowOp = discovered ? '0.22' : sighted ? '0.12' : '0.07';

  // Reusable gradient fills for Fresnel glass bodies
  const bodyGrad = `url(#${uid}_body)`;
  const haloGrad = `url(#${uid}_halo)`;

  let art = '';
  switch (id) {
    case 'ecoli_rod':
      art = `
        <g opacity="${discovered ? '0.88' : sighted ? '0.65' : '0.32'}">
          <path d="M44 54 C30 44, 20 62, 7 51 M45 60 C31 66, 19 52, 6 61 M45 48 C32 34, 20 46, 10 38" fill="none" stroke="${rim}" stroke-width="${discovered ? '1.7' : '1.4'}" stroke-linecap="round" opacity="${discovered ? '0.72' : '0.45'}"/>
        </g>
        <rect x="43" y="33" width="79" height="46" rx="23" fill="${luminousMain}" opacity="${glowOp}"/>
        <rect x="45" y="35" width="75" height="42" rx="21" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
        <rect x="50" y="40" width="65" height="32" rx="16" fill="none" stroke="${fillAccent}" stroke-width="1" stroke-dasharray="3 2.5" opacity="${discovered ? '0.52' : '0.18'}"/>
        <path d="M56 43 A18 14 0 0 1 108 43" fill="none" stroke="${spec}" stroke-width="1.8" stroke-linecap="round" opacity="${discovered ? '0.55' : '0.18'}"/>
        <g opacity="${orgOp}">
          <path d="M60 56 C66 44, 74 68, 82 54 C90 42, 97 66, 105 55 C108 51, 111 54, 111 57" fill="none" stroke="${fillAccent}" stroke-width="3.2" stroke-linecap="round" opacity="0.88"/>
          <path d="M60 56 C66 44, 74 68, 82 54 C90 42, 97 66, 105 55" fill="none" stroke="${spec}" stroke-width="1" stroke-linecap="round" opacity="0.72"/>
          <circle cx="57" cy="49" r="2.2" fill="${spec}" opacity="0.75"/>
          <circle cx="66" cy="64" r="1.8" fill="${rim}" opacity="0.8"/>
          <circle cx="94" cy="46" r="1.9" fill="${spec}" opacity="0.72"/>
          <circle cx="107" cy="63" r="2.2" fill="${rim}" opacity="0.82"/>
          <circle cx="84" cy="65" r="1.4" fill="${spec}" opacity="0.68"/>
        </g>`;
      break;
    case 'hero_sister':
      art = `
        <path d="M43 56 C27 42, 18 68, 6 54 M44 62 C29 72, 16 56, 8 66 M44 50 C28 32, 18 44, 9 36" fill="none" stroke="${rim}" stroke-width="1.8" stroke-linecap="round" opacity="${discovered ? '0.78' : '0.42'}"/>
        <ellipse cx="83" cy="56" rx="44" ry="26" fill="${haloGrad}" opacity="${discovered ? '0.42' : '0.16'}"/>
        <rect x="44" y="35" width="76" height="42" rx="21" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
        <rect x="48" y="39" width="68" height="34" rx="17" fill="none" stroke="${spec}" stroke-width="0.9" opacity="${discovered ? '0.42' : '0.15'}"/>
        <g opacity="${orgOp}">
          <ellipse cx="70" cy="56" rx="11" ry="8" fill="none" stroke="${fillAccent}" stroke-width="2.4" opacity="0.86"/>
          <ellipse cx="95" cy="56" rx="11" ry="8" fill="none" stroke="${spec}" stroke-width="2" opacity="0.78"/>
          <circle cx="70" cy="56" r="2.6" fill="#ffe89c" opacity="0.9"/>
          <circle cx="95" cy="56" r="2.6" fill="#ffe89c" opacity="0.9"/>
          <circle cx="57" cy="49" r="1.8" fill="${spec}" opacity="0.8"/>
          <circle cx="108" cy="62" r="1.8" fill="${spec}" opacity="0.8"/>
        </g>`;
      break;
    case 'coccus_cluster':
      art = `
        <circle cx="82" cy="56" r="42" fill="${haloGrad}" opacity="${discovered ? '0.32' : '0.14'}"/>
        <g>
          <circle cx="64" cy="47" r="19" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
          <circle cx="95" cy="46" r="18" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
          <circle cx="76" cy="70" r="17.5" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
          <circle cx="102" cy="69" r="14.5" fill="${bodyGrad}" fill-opacity="${discovered ? '0.78' : bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
        </g>
        <g opacity="${orgOp}">
          <line x1="64" y1="30" x2="64" y2="64" stroke="${fillAccent}" stroke-width="1.2" stroke-dasharray="2.5 2" opacity="0.58"/>
          <line x1="80" y1="46" x2="110" y2="46" stroke="${fillAccent}" stroke-width="1.2" stroke-dasharray="2.5 2" opacity="0.58"/>
          <circle cx="64" cy="47" r="7.5" fill="${fillAccent}" fill-opacity="0.34" stroke="${spec}" stroke-width="0.9" opacity="0.65"/>
          <circle cx="95" cy="46" r="6.8" fill="${fillAccent}" fill-opacity="0.34" stroke="${spec}" stroke-width="0.9" opacity="0.65"/>
          <circle cx="76" cy="70" r="6.5" fill="${fillAccent}" fill-opacity="0.34" stroke="${spec}" stroke-width="0.9" opacity="0.65"/>
          <path d="M54 39 A11 11 0 0 1 67 34" fill="none" stroke="${spec}" stroke-width="2.1" stroke-linecap="round" opacity="0.72"/>
          <path d="M86 38 A10 10 0 0 1 98 34" fill="none" stroke="${spec}" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
          <path d="M67 63 A10 10 0 0 1 78 58" fill="none" stroke="${spec}" stroke-width="1.8" stroke-linecap="round" opacity="0.68"/>
          <circle cx="102" cy="69" r="4" fill="${spec}" opacity="0.52"/>
        </g>`;
      break;
    case 'methylobacterium':
      art = `
        <g transform="rotate(-14 80 56)">
          <path d="M32 56 Q18 47 8 57" fill="none" stroke="${rim}" stroke-width="1.5" stroke-linecap="round" opacity="${discovered ? '0.68' : '0.35'}"/>
          <rect x="33" y="42" width="94" height="28" rx="14" fill="${luminousMain}" opacity="${glowOp}"/>
          <rect x="35" y="44" width="90" height="24" rx="12" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
          <path d="M46 48 H114" fill="none" stroke="${spec}" stroke-width="1.5" stroke-linecap="round" opacity="${discovered ? '0.52' : '0.16'}"/>
          <g opacity="${orgOp}">
            <circle cx="56" cy="56" r="5.2" fill="${spec}" fill-opacity="0.38" stroke="${rim}" stroke-width="1.2"/>
            <circle cx="80" cy="56" r="6.2" fill="${spec}" fill-opacity="0.44" stroke="${rim}" stroke-width="1.3"/>
            <circle cx="104" cy="56" r="4.8" fill="${spec}" fill-opacity="0.38" stroke="${rim}" stroke-width="1.2"/>
            <circle cx="55" cy="54.5" r="1.6" fill="#ffffff" opacity="0.85"/>
            <circle cx="78.5" cy="54.2" r="2" fill="#ffffff" opacity="0.88"/>
            <circle cx="103" cy="54.5" r="1.4" fill="#ffffff" opacity="0.85"/>
          </g>
        </g>
        <g opacity="${discovered ? '0.72' : '0.22'}">
          <circle cx="129" cy="31" r="2.4" fill="${rim}"/>
          <circle cx="137" cy="45" r="1.6" fill="${spec}"/>
          <circle cx="28" cy="76" r="2.2" fill="${fillAccent}"/>
        </g>`;
      break;
    case 'spirillum':
      art = `
        <g opacity="${discovered ? '0.82' : '0.45'}">
          <path d="M12 53 Q23 41 33 54 M10 61 Q22 71 33 59 M15 46 Q25 38 34 51" fill="none" stroke="${rim}" stroke-width="1.5" stroke-linecap="round"/>
          <path d="M127 54 Q138 41 149 51 M127 59 Q138 71 150 61 M126 51 Q136 37 146 44" fill="none" stroke="${rim}" stroke-width="1.5" stroke-linecap="round"/>
        </g>
        <path d="M32 57 C44 24, 62 24, 73 56 C84 88, 102 88, 113 54 C118 41, 123 46, 127 56" fill="none" stroke="${luminousMain}" stroke-width="17" stroke-linecap="round" opacity="${glowOp}"/>
        <path d="M32 57 C44 24, 62 24, 73 56 C84 88, 102 88, 113 54 C118 41, 123 46, 127 56" fill="none" stroke="${rim}" stroke-width="12.5" stroke-linecap="round" opacity="${rimOp}"/>
        <path d="M32 57 C44 24, 62 24, 73 56 C84 88, 102 88, 113 54 C118 41, 123 46, 127 56" fill="none" stroke="${fillCore}" stroke-width="8.5" stroke-linecap="round" opacity="${discovered ? '0.82' : '0.78'}"/>
        <path d="M32 57 C44 24, 62 24, 73 56 C84 88, 102 88, 113 54 C118 41, 123 46, 127 56" fill="none" stroke="${spec}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="10 6" opacity="${discovered ? '0.76' : '0.2'}"/>
        <g opacity="${orgOp}">
          <circle cx="52" cy="34" r="2.2" fill="${spec}"/>
          <circle cx="73" cy="56" r="2.4" fill="${fillAccent}"/>
          <circle cx="94" cy="78" r="2.2" fill="${spec}"/>
          <circle cx="115" cy="50" r="2" fill="${spec}"/>
        </g>`;
      break;
    case 'cyanobacterium':
      art = `
        <g transform="rotate(-10 80 58)">
          <rect x="21" y="40" width="114" height="32" rx="16" fill="${luminousMain}" opacity="${glowOp}"/>
          <rect x="24" y="42" width="25" height="28" rx="12" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
          <rect x="51" y="42" width="25" height="28" rx="12" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
          <rect x="78" y="42" width="25" height="28" rx="12" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
          <rect x="105" y="42" width="25" height="28" rx="12" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
          <g opacity="${orgOp}">
            <ellipse cx="36.5" cy="56" rx="7.5" ry="9.5" fill="none" stroke="${fillAccent}" stroke-width="1.8"/>
            <ellipse cx="36.5" cy="56" rx="4.2" ry="6" fill="none" stroke="${spec}" stroke-width="1.1" opacity="0.8"/>
            <ellipse cx="63.5" cy="56" rx="7.5" ry="9.5" fill="none" stroke="${fillAccent}" stroke-width="1.8"/>
            <ellipse cx="63.5" cy="56" rx="4.2" ry="6" fill="none" stroke="${spec}" stroke-width="1.1" opacity="0.8"/>
            <ellipse cx="90.5" cy="56" rx="7.5" ry="9.5" fill="none" stroke="${fillAccent}" stroke-width="1.8"/>
            <ellipse cx="90.5" cy="56" rx="4.2" ry="6" fill="none" stroke="${spec}" stroke-width="1.1" opacity="0.8"/>
            <ellipse cx="117.5" cy="56" rx="7.5" ry="9.5" fill="none" stroke="${fillAccent}" stroke-width="1.8"/>
            <ellipse cx="117.5" cy="56" rx="4.2" ry="6" fill="none" stroke="${spec}" stroke-width="1.1" opacity="0.8"/>
            <polygon points="36.5,53 39,55 38,58.5 35,58.5 34,55" fill="#d8fff0" opacity="0.85"/>
            <polygon points="63.5,53 66,55 65,58.5 62,58.5 61,55" fill="#d8fff0" opacity="0.85"/>
            <polygon points="90.5,53 93,55 92,58.5 89,58.5 88,55" fill="#d8fff0" opacity="0.85"/>
            <polygon points="117.5,53 120,55 119,58.5 116,58.5 115,55" fill="#d8fff0" opacity="0.85"/>
          </g>
        </g>
        <g opacity="${discovered ? '0.88' : '0.25'}">
          <circle cx="52" cy="24" r="3.8" fill="none" stroke="#a6f4ff" stroke-width="1.3"/>
          <path d="M50 22.5 A2.2 2.2 0 0 1 53.5 21.8" fill="none" stroke="#ffffff" stroke-width="1.1"/>
          <circle cx="96" cy="20" r="4.8" fill="none" stroke="#a6f4ff" stroke-width="1.4"/>
          <path d="M93.5 18 A3 3 0 0 1 98 17" fill="none" stroke="#ffffff" stroke-width="1.2"/>
          <circle cx="118" cy="27" r="2.6" fill="none" stroke="#a6f4ff" stroke-width="1.1"/>
        </g>`;
      break;
    case 'bdellovibrio':
      art = `
        <path d="M16 74 C28 86, 40 80, 52 67" fill="none" stroke="${rim}" stroke-width="3.2" stroke-linecap="round" opacity="${discovered ? '0.82' : '0.45'}"/>
        <path d="M16 74 C28 86, 40 80, 52 67" fill="none" stroke="${spec}" stroke-width="1" stroke-linecap="round" opacity="${discovered ? '0.68' : '0.2'}"/>
        <path d="M51 67 C63 32, 99 24, 125 43 C106 47, 87 58, 72 79 C61 86, 47 77, 51 67 Z" fill="${luminousMain}" opacity="${glowOp}"/>
        <path d="M53 66 C65 34, 98 27, 123 43 C105 47, 87 58, 73 78 C62 84, 49 76, 53 66 Z" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
        <g opacity="${orgOp}">
          <path d="M62 66 C72 48, 92 40, 111 43" fill="none" stroke="${spec}" stroke-width="1.6" stroke-linecap="round" opacity="0.72"/>
          <ellipse cx="83" cy="54" rx="11" ry="5" transform="rotate(-24 83 54)" fill="${fillAccent}" fill-opacity="0.58" stroke="${spec}" stroke-width="0.9"/>
          <circle cx="114" cy="43" r="4.2" fill="#ffe1a8" opacity="0.9"/>
          <circle cx="114" cy="43" r="1.8" fill="#ffffff"/>
          <path d="M128 36 L142 30 M130 44 L145 44 M128 52 L140 57" stroke="${rim}" stroke-width="1.5" stroke-linecap="round" opacity="0.72"/>
        </g>`;
      break;
    case 'tetrahymena':
      art = `
        <ellipse cx="82" cy="56" rx="48" ry="33" fill="${haloGrad}" opacity="${discovered ? '0.36' : '0.14'}"/>
        <path d="M34 56 L24 56 M38 41 L29 35 M50 30 L43 21 M68 24 L65 14 M88 24 L91 14 M107 29 L114 21 M120 40 L129 35 M128 56 L138 56 M120 72 L129 77 M107 83 L114 91 M88 88 L91 98 M68 88 L65 98 M50 82 L43 91 M38 71 L29 77 M42 49 L33 47 M42 63 L33 65 M123 48 L132 45 M123 64 L132 67" stroke="${rim}" stroke-width="1.45" stroke-linecap="round" opacity="${discovered ? '0.78' : '0.45'}"/>
        <path d="M38 56 C38 36, 62 25, 86 27 C112 29, 128 42, 127 56 C128 70, 112 83, 86 85 C62 87, 38 76, 38 56 Z" fill="${bodyGrad}" fill-opacity="${discovered ? '0.72' : bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
        <path d="M46 56 C46 42, 66 34, 86 35 C106 36, 118 45, 118 56 C118 67, 106 76, 86 77 C66 78, 46 70, 46 56 Z" fill="none" stroke="${spec}" stroke-width="0.9" stroke-dasharray="4 3" opacity="${discovered ? '0.42' : '0.14'}"/>
        <g opacity="${orgOp}">
          <path d="M62 49 C64 41, 76 41, 79 49 C82 57, 74 63, 66 60 C60 58, 60 53, 62 49 Z" fill="${fillAccent}" fill-opacity="0.72" stroke="${spec}" stroke-width="1.1"/>
          <circle cx="83" cy="48" r="2.6" fill="${spec}" opacity="0.88"/>
          <circle cx="96" cy="64" r="6.2" fill="${luminousMain}" fill-opacity="0.45" stroke="${rim}" stroke-width="1.2"/>
          <circle cx="54" cy="61" r="4.6" fill="none" stroke="${spec}" stroke-width="1.1" stroke-dasharray="2 1.8"/>
          <path d="M110 46 C121 51, 121 61, 108 66 C114 60, 114 52, 110 46 Z" fill="#9be9f5" fill-opacity="0.52" stroke="${spec}" stroke-width="1.5" stroke-linejoin="round"/>
        </g>`;
      break;
    case 'amoeba':
      art = `
        <path d="M51 35 C63 18, 88 24, 98 33 C120 26, 136 46, 123 61 C131 78, 108 94, 89 83 C73 98, 46 89, 46 72 C26 70, 26 43, 51 35 Z" fill="${luminousMain}" opacity="${glowOp}"/>
        <path d="M52 36 C64 20, 88 26, 98 34 C118 28, 134 46, 122 60 C130 76, 108 92, 90 82 C74 96, 48 88, 48 72 C28 70, 28 44, 52 36 Z" fill="${bodyGrad}" fill-opacity="${discovered ? '0.68' : bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
        <path d="M60 44 C69 34, 85 38, 93 44 C106 40, 114 51, 107 61 C111 71, 97 77, 86 71 C75 79, 59 75, 59 65 C48 63, 48 48, 60 44 Z" fill="${fillCore}" fill-opacity="${discovered ? '0.52' : '0.28'}" stroke="${fillAccent}" stroke-width="1.1" stroke-opacity="${discovered ? '0.65' : '0.2'}"/>
        <g opacity="${orgOp}">
          <circle cx="80" cy="56" r="9.5" fill="${fillAccent}" fill-opacity="0.55" stroke="${spec}" stroke-width="1.4"/>
          <circle cx="80" cy="56" r="4" fill="${spec}" opacity="0.82"/>
          <circle cx="62" cy="64" r="5" fill="none" stroke="${spec}" stroke-width="1.3"/>
          <circle cx="101" cy="49" r="4.2" fill="${rim}" fill-opacity="0.45" stroke="${spec}" stroke-width="1"/>
          <circle cx="94" cy="70" r="2.2" fill="${spec}" opacity="0.72"/>
          <circle cx="66" cy="46" r="1.9" fill="${spec}" opacity="0.65"/>
        </g>`;
      break;
    case 'vibrio_lux':
      art = `
        <circle cx="80" cy="56" r="44" fill="${haloGrad}" opacity="${discovered ? '0.55' : '0.18'}"/>
        <g>
          <path d="M40 48 Q56 32 74 42" fill="none" stroke="${rim}" stroke-width="10.5" stroke-linecap="round" opacity="${rimOp}"/>
          <path d="M40 48 Q56 32 74 42" fill="none" stroke="${fillCore}" stroke-width="6.5" stroke-linecap="round" opacity="${discovered ? '0.78' : '0.7'}"/>
          <path d="M72 68 Q89 52 108 62" fill="none" stroke="${rim}" stroke-width="10.5" stroke-linecap="round" opacity="${rimOp}"/>
          <path d="M72 68 Q89 52 108 62" fill="none" stroke="${fillCore}" stroke-width="6.5" stroke-linecap="round" opacity="${discovered ? '0.78' : '0.7'}"/>
          <path d="M88 39 Q104 28 119 39" fill="none" stroke="${fillAccent}" stroke-width="9" stroke-linecap="round" opacity="${rimOp}"/>
          <path d="M88 39 Q104 28 119 39" fill="none" stroke="${fillCore}" stroke-width="5.2" stroke-linecap="round" opacity="${discovered ? '0.76' : '0.7'}"/>
        </g>
        <g opacity="${orgOp}">
          <path d="M42 47 Q56 34 72 41" fill="none" stroke="#c8ffff" stroke-width="2" stroke-linecap="round"/>
          <path d="M74 67 Q89 54 106 61" fill="none" stroke="#c8ffff" stroke-width="2" stroke-linecap="round"/>
          <path d="M90 38 Q104 30 117 38" fill="none" stroke="#e4ffff" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M36 51 Q28 57 22 53 M68 71 Q60 77 54 74 M84 41 Q76 44 72 40" fill="none" stroke="${rim}" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>
          <circle cx="56" cy="70" r="2.6" fill="#7ff8ff"/>
          <circle cx="123" cy="57" r="2.2" fill="#c8ffff"/>
          <circle cx="38" cy="32" r="2" fill="#7ff8ff"/>
          <circle cx="114" cy="24" r="1.5" fill="#ffffff"/>
        </g>`;
      break;
    case 'lytic_phage':
      art = `
        <circle cx="80" cy="41" r="30" fill="${haloGrad}" opacity="${discovered ? '0.42' : '0.15'}"/>
        <polygon points="80,15 102,28 102,52 80,65 58,52 58,28" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-linejoin="round" stroke-opacity="${rimOp}"/>
        <g opacity="${orgOp}">
          <polygon points="80,22 95,31 95,49 80,58 65,49 65,31" fill="none" stroke="${spec}" stroke-width="1" opacity="0.72"/>
          <line x1="80" y1="15" x2="80" y2="65" stroke="${spec}" stroke-width="0.9" opacity="0.45"/>
          <line x1="58" y1="28" x2="102" y2="52" stroke="${spec}" stroke-width="0.8" opacity="0.38"/>
          <line x1="102" y1="28" x2="58" y2="52" stroke="${spec}" stroke-width="0.8" opacity="0.38"/>
          <path d="M72 34 C76 28, 86 30, 87 38 C88 45, 74 44, 73 50 C73 54, 83 55, 87 50" fill="none" stroke="#70ffea" stroke-width="2" stroke-linecap="round" opacity="0.88"/>
        </g>
        <rect x="74" y="64" width="12" height="4" rx="1.5" fill="${rim}" opacity="${rimOp}"/>
        <rect x="76" y="68" width="8" height="19" rx="2" fill="${bodyGrad}" stroke="${rim}" stroke-width="1.3" stroke-opacity="${rimOp}"/>
        <path d="M76 72 H84 M76 76 H84 M76 80 H84 M76 84 H84" stroke="${spec}" stroke-width="1" opacity="${discovered ? '0.68' : '0.2'}"/>
        <path d="M71 87 H89 M76 87 L56 94 L46 102 M78 87 L62 99 L57 104 M84 87 L104 94 L114 102 M82 87 L98 99 L103 104" fill="none" stroke="${rim}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="${rimOp}"/>`;
      break;
    case 'spirogyra_algae':
      art = `
        <path d="M18 100 C40 76, 56 32, 80 54 C104 76, 120 34, 142 12" fill="none" stroke="${luminousMain}" stroke-width="25" stroke-linecap="round" opacity="${glowOp}"/>
        <path d="M18 100 C40 76, 56 32, 80 54 C104 76, 120 34, 142 12" fill="none" stroke="${rim}" stroke-width="19" stroke-linecap="round" opacity="${discovered ? '0.78' : rimOp}"/>
        <path d="M18 100 C40 76, 56 32, 80 54 C104 76, 120 34, 142 12" fill="none" stroke="${fillCore}" stroke-width="15" stroke-linecap="round" opacity="0.85"/>
        <g opacity="${orgOp}">
          <path d="M22 96 C34 78, 50 72, 62 52 C74 34, 88 68, 102 52 C116 36, 128 28, 138 16" fill="none" stroke="${fillAccent}" stroke-width="4.2" stroke-linecap="round"/>
          <path d="M26 98 C39 82, 54 64, 67 48 C81 36, 94 70, 108 50 C120 32, 130 24, 141 13" fill="none" stroke="${spec}" stroke-width="1.4" stroke-linecap="round" opacity="0.72"/>
          <line x1="48" y1="53" x2="61" y2="67" stroke="${spec}" stroke-width="1.2" opacity="0.65"/>
          <line x1="94" y1="45" x2="107" y2="59" stroke="${spec}" stroke-width="1.2" opacity="0.65"/>
          <circle cx="59" cy="30" r="3.4" fill="none" stroke="#b6f8ff" stroke-width="1.3"/>
          <circle cx="112" cy="72" r="4" fill="none" stroke="#b6f8ff" stroke-width="1.3"/>
          <circle cx="101" cy="79" r="2.1" fill="#d8fbff" opacity="0.7"/>
        </g>`;
      break;
    case 'leaf_trichome':
      art = `
        <polygon points="50,108 72,8 88,8 110,108" fill="${luminousMain}" opacity="${glowOp}"/>
        <polygon points="55,108 74,10 86,10 105,108" fill="${bodyGrad}" fill-opacity="${discovered ? '0.68' : bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-linejoin="round" stroke-opacity="${rimOp}"/>
        <g opacity="${orgOp}">
          <line x1="75" y1="12" x2="64" y2="106" stroke="${spec}" stroke-width="2" opacity="0.82"/>
          <line x1="80" y1="11" x2="80" y2="106" stroke="${fillAccent}" stroke-width="1.6" opacity="0.68"/>
          <line x1="85" y1="12" x2="96" y2="106" stroke="${spec}" stroke-width="1.5" opacity="0.62"/>
          <path d="M68 38 Q80 34 92 38 M63 66 Q80 61 97 66 M59 92 Q80 87 101 92" fill="none" stroke="${spec}" stroke-width="1" opacity="0.34"/>
        </g>`;
      break;
    case 'pennate_diatom':
      art = `
        <g transform="rotate(-12 80 56)">
          <path d="M16 56 Q80 18 144 56 Q80 94 16 56 Z" fill="${luminousMain}" opacity="${glowOp}"/>
          <path d="M20 56 Q80 22 140 56 Q80 90 20 56 Z" fill="${bodyGrad}" fill-opacity="${discovered ? '0.66' : bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
          <path d="M30 56 Q80 30 130 56 Q80 82 30 56 Z" fill="none" stroke="${spec}" stroke-width="1.1" opacity="${discovered ? '0.68' : '0.2'}"/>
          <g opacity="${orgOp}">
            <line x1="28" y1="56" x2="132" y2="56" stroke="${spec}" stroke-width="1.6"/>
            <circle cx="80" cy="56" r="3.4" fill="${fillCore}" stroke="${spec}" stroke-width="1.3"/>
            <path d="M44 48 V64 M54 44 V68 M64 41 V71 M72 40 V72 M88 40 V72 M96 41 V71 M106 44 V68 M116 48 V64" stroke="${fillAccent}" stroke-width="1.25" opacity="0.68"/>
            <ellipse cx="62" cy="56" rx="11" ry="5.5" fill="${luminousMain}" fill-opacity="0.72" stroke="${spec}" stroke-width="0.9"/>
            <ellipse cx="98" cy="56" rx="11" ry="5.5" fill="${luminousMain}" fill-opacity="0.72" stroke="${spec}" stroke-width="0.9"/>
          </g>
        </g>`;
      break;
    case 'pollen_grain':
      art = `
        <circle cx="80" cy="56" r="38" fill="${haloGrad}" opacity="${discovered ? '0.45' : '0.15'}"/>
        <circle cx="80" cy="56" r="35.5" fill="none" stroke="${rim}" stroke-width="2.4" stroke-dasharray="2 5.2" stroke-linecap="round" opacity="${rimOp}"/>
        <circle cx="80" cy="56" r="31.5" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
        <circle cx="80" cy="56" r="24.5" fill="none" stroke="${fillAccent}" stroke-width="1.6" stroke-dasharray="5 4" opacity="${discovered ? '0.78' : '0.28'}"/>
        <g opacity="${orgOp}">
          <circle cx="68" cy="46" r="7" fill="none" stroke="${spec}" stroke-width="1.6"/>
          <circle cx="91" cy="49" r="7.8" fill="none" stroke="${spec}" stroke-width="1.6"/>
          <circle cx="78" cy="68" r="7" fill="none" stroke="${spec}" stroke-width="1.6"/>
          <circle cx="68" cy="46" r="2.2" fill="${fillAccent}" opacity="0.8"/>
          <circle cx="91" cy="49" r="2.5" fill="${fillAccent}" opacity="0.8"/>
          <circle cx="78" cy="68" r="2.2" fill="${fillAccent}" opacity="0.8"/>
          <circle cx="122" cy="36" r="2" fill="${spec}" opacity="0.7"/>
          <circle cx="38" cy="76" r="1.8" fill="${rim}" opacity="0.65"/>
        </g>`;
      break;
    case 'leaf_fragment':
      art = `
        <path d="M20 86 Q39 22 138 26 Q128 92 20 86 Z" fill="${bodyGrad}" fill-opacity="${discovered ? '0.68' : bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
        <g opacity="${orgOp}">
          <path d="M36 74 L56 44 M54 80 L76 30 M98 28 L114 78 M112 34 L124 62" stroke="${spec}" stroke-width="1" opacity="0.34"/>
          <ellipse cx="80" cy="58" rx="23" ry="14" fill="${fillAccent}" fill-opacity="0.52" stroke="${rim}" stroke-width="1.6"/>
          <path d="M62 58 Q80 46 98 58 Q80 70 62 58 Z" fill="${bgEdge}" stroke="${spec}" stroke-width="1.3"/>
          <circle cx="71" cy="53" r="1.8" fill="${spec}" opacity="0.8"/>
          <circle cx="89" cy="63" r="1.8" fill="${spec}" opacity="0.8"/>
        </g>`;
      break;
    case 'cellulose_fibre':
      art = `
        <path d="M10 86 C42 64, 72 48, 108 38 C126 33, 140 26, 152 20" fill="none" stroke="${luminousMain}" stroke-width="20" stroke-linecap="round" opacity="${glowOp}"/>
        <path d="M12 85 C44 64, 72 48, 108 38 C126 33, 140 26, 150 22" fill="none" stroke="${rim}" stroke-width="14.5" stroke-linecap="round" opacity="${discovered ? '0.72' : rimOp}"/>
        <path d="M12 85 C44 64, 72 48, 108 38 C126 33, 140 26, 150 22" fill="none" stroke="${fillCore}" stroke-width="10.5" stroke-linecap="round" opacity="0.82"/>
        <g opacity="${orgOp}">
          <path d="M16 83 C48 62, 76 46, 112 36 C128 32, 140 26, 148 23" fill="none" stroke="${spec}" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>
          <path d="M22 87 C54 67, 82 52, 116 42" fill="none" stroke="${fillAccent}" stroke-width="1.5" stroke-dasharray="7 5" opacity="0.72"/>
          <path d="M46 58 L54 67 M78 42 L86 52 M110 32 L117 42" stroke="${spec}" stroke-width="1.1" opacity="0.52"/>
        </g>`;
      break;
    case 'mineral_crystal':
      art = `
        <polygon points="80,12 118,44 103,96 55,96 42,44" fill="${haloGrad}" opacity="${discovered ? '0.35' : '0.14'}"/>
        <polygon points="80,14 116,44 102,94 56,94 44,44" fill="${bodyGrad}" fill-opacity="${discovered ? '0.62' : bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-linejoin="round" stroke-opacity="${rimOp}"/>
        <g opacity="${orgOp}">
          <polygon points="80,14 116,44 80,58 44,44" fill="${spec}" fill-opacity="0.28"/>
          <polygon points="80,58 116,44 102,94" fill="${fillAccent}" fill-opacity="0.32"/>
          <line x1="80" y1="14" x2="80" y2="94" stroke="${spec}" stroke-width="1.4" opacity="0.82"/>
          <line x1="44" y1="44" x2="80" y2="58" stroke="${spec}" stroke-width="1.2" opacity="0.7"/>
          <line x1="116" y1="44" x2="80" y2="58" stroke="${spec}" stroke-width="1.2" opacity="0.7"/>
          <path d="M80 6 V22 M72 14 H88" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity="0.85"/>
        </g>`;
      break;
    case 'air_bubble':
      art = `
        <circle cx="80" cy="56" r="39" fill="none" stroke="${rim}" stroke-width="0.9" stroke-dasharray="3 4" opacity="${discovered ? '0.45' : '0.18'}"/>
        <circle cx="80" cy="56" r="33" fill="${bgEdge}" fill-opacity="0.72" stroke="${rim}" stroke-width="4.2" stroke-opacity="${rimOp}"/>
        <circle cx="80" cy="56" r="29" fill="none" stroke="${spec}" stroke-width="1.2" opacity="${discovered ? '0.88' : '0.36'}"/>
        <g opacity="${orgOp}">
          <path d="M56 41 A26 26 0 0 1 91 31" fill="none" stroke="#ffffff" stroke-width="3.8" stroke-linecap="round" opacity="0.92"/>
          <path d="M98 73 A24 24 0 0 1 70 79" fill="none" stroke="${rim}" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/>
          <circle cx="98" cy="67" r="3.4" fill="#ffffff" opacity="0.68"/>
          <circle cx="38" cy="36" r="2" fill="#9cf2ff" opacity="0.72"/>
          <circle cx="122" cy="76" r="1.8" fill="#9cf2ff" opacity="0.68"/>
        </g>`;
      break;
    case 'organic_detritus':
      art = `
        <path d="M35 62 C31 41, 58 27, 78 35 C97 27, 127 40, 121 63 C117 83, 86 89, 65 81 C47 87, 37 74, 35 62 Z" fill="${bodyGrad}" fill-opacity="${discovered ? '0.58' : bodyOp}" stroke="${rim}" stroke-width="1.4" stroke-dasharray="6 3" stroke-opacity="${rimOp}"/>
        <g opacity="${orgOp}">
          <path d="M44 58 C56 46, 72 68, 86 52 C98 40, 108 62, 114 55" fill="none" stroke="${fillAccent}" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
          <circle cx="58" cy="54" r="6" fill="${fillAccent}" fill-opacity="0.52" stroke="${spec}" stroke-width="0.9"/>
          <circle cx="88" cy="61" r="7.5" fill="${fillAccent}" fill-opacity="0.44" stroke="${spec}" stroke-width="0.9"/>
          <circle cx="105" cy="45" r="3.2" fill="${spec}" opacity="0.78"/>
          <circle cx="48" cy="69" r="2.2" fill="${rim}" opacity="0.72"/>
          <circle cx="76" cy="43" r="2" fill="#96f2de" opacity="0.76"/>
        </g>`;
      break;
    case 'solar_uv_focus':
      art = `
        <path d="M18 16 Q80 4 142 16" fill="none" stroke="${rim}" stroke-width="1.8" opacity="${discovered ? '0.72' : '0.35'}"/>
        <path d="M32 14 L79 75 L128 14 Z" fill="${haloGrad}" opacity="${discovered ? '0.55' : '0.2'}"/>
        <line x1="48" y1="12" x2="79" y2="75" stroke="${luminousMain}" stroke-width="1.6" opacity="${discovered ? '0.82' : '0.35'}"/>
        <line x1="112" y1="12" x2="79" y2="75" stroke="${luminousMain}" stroke-width="1.6" opacity="${discovered ? '0.82' : '0.35'}"/>
        <circle cx="79" cy="74" r="19" fill="${fillAccent}" fill-opacity="${discovered ? '0.45' : '0.22'}" stroke="${rim}" stroke-width="1.4" stroke-opacity="${rimOp}"/>
        <circle cx="79" cy="74" r="10.5" fill="${luminousMain}" fill-opacity="${discovered ? '0.78' : '0.26'}"/>
        <circle cx="79" cy="74" r="4.8" fill="#ffffff" opacity="${discovered ? '0.96' : '0.3'}"/>
        <path d="M24 95 Q80 82 136 95" fill="none" stroke="${fillAccent}" stroke-width="1.8" stroke-dasharray="4 3" opacity="${discovered ? '0.68' : '0.28'}"/>`;
      break;
    case 'nocturnal_anoxia':
      art = `
        <path d="M12 27 Q80 17 148 27 L148 48 L12 48 Z" fill="${luminousMain}" fill-opacity="${discovered ? '0.26' : '0.12'}"/>
        <path d="M12 27 Q80 17 148 27" fill="none" stroke="${rim}" stroke-width="1.8" opacity="${rimOp}"/>
        <ellipse cx="80" cy="75" rx="48" ry="23" fill="${fillAccent}" fill-opacity="${discovered ? '0.38' : '0.2'}" stroke="${fillAccent}" stroke-width="1.5" stroke-opacity="${rimOp}"/>
        <ellipse cx="80" cy="75" rx="30" ry="13" fill="none" stroke="${spec}" stroke-width="1.2" stroke-dasharray="4 3.5" opacity="${discovered ? '0.62' : '0.22'}"/>
        <g opacity="${discovered ? '0.9' : '0.3'}">
          <circle cx="52" cy="28" r="3.6" fill="none" stroke="#a6f4ff" stroke-width="1.3"/>
          <circle cx="82" cy="23" r="4.4" fill="none" stroke="#a6f4ff" stroke-width="1.4"/>
          <circle cx="112" cy="28" r="3.2" fill="none" stroke="#a6f4ff" stroke-width="1.3"/>
        </g>`;
      break;
    case 'endocytic_seal':
      art = `
        <path d="M25 56 C25 22, 63 16, 88 30 C74 41, 74 71, 88 82 C63 96, 25 90, 25 56 Z" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/>
        <circle cx="102" cy="56" r="17" fill="${fillAccent}" fill-opacity="${discovered ? '0.65' : '0.28'}" stroke="${spec}" stroke-width="1.6" stroke-opacity="${rimOp}"/>
        <path d="M92 48 A11 11 0 0 1 105 43" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="${discovered ? '0.78' : '0.22'}"/>
        <path d="M85 32 Q97 41 97 56 Q97 71 85 80" fill="none" stroke="${spec}" stroke-width="1.8" stroke-dasharray="3.5 3" opacity="${discovered ? '0.82' : '0.34'}"/>`;
      break;
    case 'quorum_bioluminescence':
      art = `
        <circle cx="80" cy="56" r="42" fill="none" stroke="${rim}" stroke-width="1.3" stroke-dasharray="4 4" opacity="${discovered ? '0.68' : '0.26'}"/>
        <circle cx="80" cy="56" r="29" fill="${haloGrad}" opacity="${discovered ? '0.58' : '0.18'}"/>
        <circle cx="80" cy="56" r="27" fill="none" stroke="${fillAccent}" stroke-width="1.1" opacity="${discovered ? '0.56' : '0.22'}"/>
        <rect x="49" y="40" width="24" height="9.5" rx="4.75" transform="rotate(-18 61 45)" fill="${bodyGrad}" stroke="${rim}" stroke-width="1.4" opacity="${rimOp}"/>
        <rect x="86" y="42" width="24" height="9.5" rx="4.75" transform="rotate(20 98 47)" fill="${bodyGrad}" stroke="${spec}" stroke-width="1.4" opacity="${rimOp}"/>
        <rect x="67" y="64" width="26" height="9.5" rx="4.75" transform="rotate(-6 80 68)" fill="${bodyGrad}" stroke="${rim}" stroke-width="1.4" opacity="${rimOp}"/>
        <g opacity="${discovered ? '0.88' : '0.24'}">
          <circle cx="44" cy="30" r="2" fill="#88ffff"/>
          <circle cx="118" cy="34" r="1.8" fill="#88ffff"/>
          <circle cx="112" cy="80" r="2.2" fill="#c8ffff"/>
          <circle cx="48" cy="78" r="1.6" fill="#88ffff"/>
        </g>`;
      break;
    default:
      art = category === 'dew'
        ? `<polygon points="80,18 118,56 80,94 42,56" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/><circle cx="80" cy="56" r="11" fill="${fillAccent}" fill-opacity="${orgOp}" stroke="${spec}" stroke-width="1.2"/>`
        : `<ellipse cx="80" cy="56" rx="35" ry="22" fill="${bodyGrad}" fill-opacity="${bodyOp}" stroke="${rim}" stroke-width="${rimW}" stroke-opacity="${rimOp}"/><circle cx="80" cy="56" r="9" fill="${fillAccent}" fill-opacity="${orgOp}" stroke="${spec}" stroke-width="1.2"/>`;
      break;
  }

  // Stage 3: iridescent thin-film sequenced diffraction halo + prism corner pip
  const sequencedHalo = sequenced
    ? `<g pointer-events="none">
         <ellipse cx="80" cy="56" rx="68" ry="46" fill="none" stroke="url(#${uid}_seq)" stroke-width="1.75" stroke-dasharray="18 7 5 7" opacity="0.82"/>
         <ellipse cx="80" cy="56" rx="62" ry="41" fill="none" stroke="url(#${uid}_seq)" stroke-width="0.75" opacity="0.45"/>
         <path d="M144 12 L146 16 L150 18 L146 20 L144 24 L142 20 L138 18 L142 16 Z" fill="url(#${uid}_seq)" opacity="0.95"/>
       </g>`
    : '';

  // Optical framing reticles: subtle etched brackets on Stage 0/1, minimal hairline marks on Stage 2/3
  const reticleOverlay = !discovered
    ? `<g opacity="${sighted ? '0.68' : '0.38'}" stroke="${sighted ? '#6ad4bc' : '#9ab2b6'}" stroke-width="0.95" fill="none" stroke-linecap="square">
         <path d="M14 23 V12 H25 M135 12 H146 V23 M14 89 V100 H25 M135 100 H146 V89"/>
         ${sighted ? '<circle cx="80" cy="56" r="39" stroke-dasharray="2.5 5" opacity="0.58"/>' : '<circle cx="80" cy="56" r="34" stroke-dasharray="1.5 6" opacity="0.34"/>'}
       </g>`
    : `<g opacity="0.22" stroke="#d6ece8" stroke-width="0.85" fill="none">
         <path d="M10 17 V10 H17 M143 10 H150 V17 M10 95 V102 H17"/>
       </g>`;

  // Bottom-right calibrated µm scale tick on discovered plates
  const scaleTick = discovered
    ? `<g opacity="0.82" pointer-events="none">
         <path d="M126 101 V104 H150 V101" fill="none" stroke="#d6ece8" stroke-width="0.95" stroke-linecap="square"/>
         <text x="138" y="98" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="7.2" font-weight="500" fill="#e6f0ee">${escapeXml(plateScaleLabel(entry))}</text>
       </g>`
    : '';

  // Stage 0 & 1 locked codon cipher ([AUG ···] / [AUG · XXX ···]) — NEVER emitted on Stage >= 2
  const cipherText = !discovered
    ? `<text x="80" y="102" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="8.8" font-weight="500" letter-spacing="0.06em" fill="${sighted ? '#6ad4bc' : '#9ab2b6'}" opacity="${sighted ? '0.9' : '0.78'}">${escapeXml(formatCodonRibbon(id, stage))}</text>`
    : '';

  const bokeh = buildPlateBokeh(h, discovered, sighted, luminousMain, luminousAccent);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 112" width="160" height="112" role="img" aria-label="${escapeXml(discovered ? entry?.name || id : 'Undiscovered specimen')}">
    <defs>
      <radialGradient id="${uid}_bg" cx="48%" cy="44%" r="72%">
        <stop offset="0%" stop-color="${bgCenter}"/>
        <stop offset="100%" stop-color="${bgEdge}"/>
      </radialGradient>
      <radialGradient id="${uid}_body" cx="38%" cy="32%" r="74%">
        <stop offset="0%" stop-color="${discovered ? mixHex(fillMain, '#ffffff', 0.25) : fillMain}"/>
        <stop offset="52%" stop-color="${fillMain}"/>
        <stop offset="100%" stop-color="${fillCore}"/>
      </radialGradient>
      <radialGradient id="${uid}_halo" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${luminousMain}" stop-opacity="0.65"/>
        <stop offset="65%" stop-color="${luminousAccent}" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="${bgEdge}" stop-opacity="0"/>
      </radialGradient>
      ${sequenced ? `<linearGradient id="${uid}_seq" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#6ad4bc"/>
        <stop offset="35%" stop-color="#72cfe3"/>
        <stop offset="68%" stop-color="#b394e6"/>
        <stop offset="100%" stop-color="#e5ba62"/>
      </linearGradient>` : ''}
    </defs>
    <rect width="160" height="112" fill="url(#${uid}_bg)"/>
    <ellipse cx="80" cy="56" rx="72" ry="48" fill="none" stroke="#d6ece8" stroke-width="0.55" opacity="${discovered ? '0.10' : '0.06'}"/>
    ${bokeh}
    <g opacity="${locked ? '0.72' : '1'}">${art}</g>
    ${sequencedHalo}
    ${reticleOverlay}
    ${scaleTick}
    ${cipherText}
  </svg>`;
}

function svgToDataUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const MAX_STORED_THUMBNAILS = 24;
const MAX_STORAGE_BYTES = 240_000;
const BASE_SCAN_DURATION = 1.1; // seconds

// Concise <=95-char fallback copy applied in registerCatalog() if an upstream catalog string
// exceeds 95 chars or embeds hardcoded keybinds / exclamation marks.
const CODEX_CONCISE_COPY = Object.freeze({
  ecoli_rod: {
    summary: 'Walled rod swimming in run-and-tumble bursts toward drifting sugar plumes.',
    ecology: 'Competes for dissolved glucose patches and flees swiftly from predators and grazers.',
    gameplayTip: 'Track sugar plumes to outrace walled competitors and harvest lysis debris.',
  },
  coccus_cluster: {
    summary: 'Golden-pearl spherical cells in non-motile clusters drifting on drop currents.',
    ecology: 'Forms passive clusters around pollen and biofilm, feeding opportunists.',
    gameplayTip: 'Easy target for early whole-cell engulfment and steady biomass.',
  },
  methylobacterium: {
    summary: 'Rose-pink phyllosphere native shielded by carotenoids, grazing methanol near trichomes.',
    ecology: 'Leaks organic acids and vitamins around leaf hairs; sparing it sustains passive food.',
    gameplayTip: 'Forage beside its colonies for steady nutrients, or scan for carotenoid insights.',
  },
  spirillum: {
    summary: 'Helical swimmer driven by polar flagellar tufts corkscrewing swiftly through water.',
    ecology: 'Darts between cellulose fibres and quartz facets, evading slow grazers.',
    gameplayTip: 'Stall its motors with a Tailocin Dart or reel it in with a pilus grapple.',
  },
  cyanobacterium: {
    summary: 'Emerald beaded phototroph packed with thylakoid discs that split water in sunlight.',
    ecology: 'Steers into midday sunbeams to release dissolved O₂, then rests after dusk.',
    gameplayTip: 'Express Keep-Not-Digest, engulf one live, and keep it as a photosynthetic partner.',
  },
  bdellovibrio: {
    summary: 'Amber-crimson comma predator that rockets across the drop to bore into prey and drain Δp.',
    ecology: 'Stalks wounded or rapid swimmers, orbits with an amber shimmer, then lunges.',
    gameplayTip: 'Tumble cleanly when its amber halo flares, or stun it with Tailocin Dart or T6SS.',
  },
  tetrahymena: {
    summary: 'Translucent lavender-aqua ciliate propelled by rippling rim cilia and an oral groove.',
    ecology: 'Hunts smaller microbes across the drop, telegraphing lunges with a bright oral pulse.',
    gameplayTip: 'Capsule Cloak, Sphere form, or Oxidative Burst break its grab; weaken before engulfing.',
  },
  amoeba: {
    summary: 'Translucent golden-sage protist extending flowing pseudopods around unwary microbes.',
    ecology: 'Patrols detritus and cellulose fibres where prey gather; slow to turn, relentless up close.',
    gameplayTip: 'Outswim once spotted, or lyse and dissect for rich biomass and membrane blueprints.',
  },
  vibrio_lux: {
    summary: 'Schooling rods staying glassy by day and igniting cyan-blue bioluminescence at night.',
    ecology: 'Coordinates via quorum autoinducers; denser schools burn brighter after sunset.',
    gameplayTip: 'Follow glowing nocturnal schools to scan and discount Quorum Bioluminescence.',
  },
  lytic_phage: {
    summary: 'Crystalline violet-teal icosahedral hunter drawn to dense bacterial blooms.',
    ecology: 'Hovers near thriving clusters and locks onto exposed sugar porins before injecting.',
    gameplayTip: 'Countered by CRISPR Memory, Restriction-Mod, Capsule Cloak, O-Antigen, or Decoys.',
  },
});

function normalizeCodexCopy(id, field, raw) {
  const cleaned = typeof raw === 'string' ? raw.replace(/!/g, '.').trim() : '';
  const hasStaleKey = /\b(?:Hit F|Hold V|Right-click)\b|\([FGKRTXV]\)/i.test(cleaned);
  if ((!cleaned || cleaned.length > 95 || hasStaleKey) && CODEX_CONCISE_COPY[id]?.[field]) {
    return CODEX_CONCISE_COPY[id][field];
  }
  return cleaned;
}

export class DiscoverySystem {
  constructor({ catalogs = [], evolution = null, renderer = null, storageKey = 'codon.codex.v1' } = {}) {
    this.evolution = evolution;
    this.renderer = renderer;
    this.storageKey = storageKey;

    this._entries = new Map();       // catalogId -> normalized catalog entry
    this._entryOrder = [];           // insertion-ordered catalogId[]
    this._records = new Map();       // catalogId -> discovery record
    this._listeners = new Map();     // event -> Set<fn>

    this._trackedId = null;
    this._trackerPhase = 0;

    // Active scanning state
    this._scanTargetId = null;
    this._scanProgress = 0;
    this._scanCompleteLockId = null; // prevents repeating on the same hold after completion
    this._clickScanId = null;        // active click-triggered scan target
    this._clickScanTimer = 0;
    this._pendingSnapshot = null;    // deferred post-render WebGL capture if immediate read was blank

    // Reusable offscreen canvas for 160x112 snapshots
    this._snapCanvas = null;
    this._snapCtx = null;

    // Zero-allocation scratch vectors & result structs for update()
    this._proj = new THREE.Vector3();
    this._heroProj = new THREE.Vector3();
    this._camFwd = new THREE.Vector3();
    this._toItem = new THREE.Vector3();
    this._camQuat = new THREE.Quaternion();

    this._lockedTarget = {
      active: false,
      item: null,
      entry: null,
      catalogId: null,
      screenX: 0,
      screenY: 0,
      heroScreenX: 640,
      heroScreenY: 360,
      dist: 0,
      progress: 0,
      stage: 0,
      inRange: false,
      canScan: false,
    };

    this._trackerState = {
      active: false,
      catalogId: null,
      entry: null,
      found: false,
      screenX: 0,
      screenY: 0,
      offscreen: false,
      offscreenAngle: 0,
      dist: Infinity,
      proximity: 0,
      pulse: 0,
    };

    this._updateResult = {
      lockedTarget: this._lockedTarget,
      trackerState: this._trackerState,
      scanning: false,
      scanProgress: 0,
    };

    // Load persisted state first so registered catalogs automatically inherit saved progress.
    this._load();

    // Register built-in world phenomena.
    this.registerCatalog(BUILT_IN_PHENOMENA);

    // Register any catalogs passed to constructor (supports array of entries or array of arrays).
    if (Array.isArray(catalogs)) {
      for (let i = 0; i < catalogs.length; i++) {
        const item = catalogs[i];
        if (Array.isArray(item)) this.registerCatalog(item);
        else if (item && typeof item === 'object') this.registerCatalog([item]);
      }
    }
  }

  setRenderer(renderer) {
    this.renderer = renderer || null;
  }

  setEvolution(evolution) {
    this.evolution = evolution || null;
  }

  // Register catalog entries (organisms, dew structures, or phenomena).
  registerCatalog(entries) {
    if (!Array.isArray(entries)) return 0;
    let added = 0;
    for (let i = 0; i < entries.length; i++) {
      const raw = entries[i];
      if (!raw || !raw.id) continue;
      const id = String(raw.id);
      const category = raw.category === 'dew' || raw.category === 'phenomenon' ? raw.category : 'organism';
      const defaultDna = category === 'phenomenon' ? 30 : category === 'dew' ? 22 : 28;
      const dnaReward = clamp(
        Number.isFinite(raw.dnaReward) ? Math.round(raw.dnaReward) : defaultDna,
        20,
        45,
      );

      const entry = {
        id,
        name: raw.name || id,
        latin: raw.latin || '',
        category,
        role: raw.role || '',
        sizeUm: raw.sizeUm ?? '',
        honesty: normalizeHonesty(raw.honesty),
        dateStamp: raw.dateStamp || 'Age unknown',
        summary: normalizeCodexCopy(id, 'summary', raw.summary),
        ecology: normalizeCodexCopy(id, 'ecology', raw.ecology),
        gameplayTip: normalizeCodexCopy(id, 'gameplayTip', raw.gameplayTip),
        dayActivity: Number.isFinite(raw.dayActivity) ? clamp(raw.dayActivity, 0, 1) : null,
        nightActivity: Number.isFinite(raw.nightActivity) ? clamp(raw.nightActivity, 0, 1) : null,
        threat: raw.threat ?? null,
        dnaReward,
        iconColor: toCssColor(raw.iconColor ?? raw.tintHex, '#6ad4bc'),
        accentColor: toCssColor(raw.accentColor ?? raw.accentHex ?? raw.glowHex, '#b394e6'),
        knowledgeUnlocks: Array.isArray(raw.knowledgeUnlocks) ? raw.knowledgeUnlocks.slice() : [],
        sourceLabel: raw.sourceLabel || '',
        symbiontEligible: Boolean(raw.symbiontEligible),
        codonTriplets: codonCipherFor(id),
      };

      if (!this._entries.has(id)) {
        this._entryOrder.push(id);
        added++;
      }
      this._entries.set(id, entry);

      if (!this._records.has(id)) {
        this._records.set(id, this._createEmptyRecord());
      }
    }

    if (added > 0) this._emit('catalog', { count: this._entries.size });
    return added;
  }

  _createEmptyRecord() {
    return {
      stage: DISCOVERY_STAGES.UNDISCOVERED,
      encounters: 0,
      firstSeenAt: null,
      firstSeenPhase: null,
      scannedAt: null,
      sequencedAt: null,
      photoTs: null,
      thumbnail: null, // raster data URL captured from live WebGL canvas (null -> use procedural SVG plate)
    };
  }

  _ensureRecord(catalogId) {
    let rec = this._records.get(catalogId);
    if (!rec) {
      rec = this._createEmptyRecord();
      this._records.set(catalogId, rec);
    }
    return rec;
  }

  // Trigger a click-initiated scan (e.g. clicking the in-world optical reticle).
  triggerClickScan(catalogId = null) {
    const targetId = catalogId || this._lockedTarget.catalogId;
    if (!targetId || !this._entries.has(targetId)) return false;
    this._clickScanId = targetId;
    this._clickScanTimer = BASE_SCAN_DURATION * 1.4;
    this._scanCompleteLockId = null;
    return true;
  }

  cancelClickScan() {
    this._clickScanId = null;
    this._clickScanTimer = 0;
  }

  // Sight a specimen/structure passively (stage 0 -> 1).
  sight(catalogId, meta = {}) {
    const entry = this._entries.get(catalogId);
    if (!entry) return { upgraded: false, record: null, entry: null };

    const rec = this._ensureRecord(catalogId);
    let upgraded = false;
    if (rec.stage < DISCOVERY_STAGES.SIGHTED) {
      rec.stage = DISCOVERY_STAGES.SIGHTED;
      rec.firstSeenAt = Date.now();
      rec.firstSeenPhase = meta.timePhase || null;
      rec.encounters = Math.max(1, rec.encounters);
      upgraded = true;
      this._save();
      this._emit('sight', {
        type: 'sighted',
        entry,
        record: rec,
        stats: this.getStats(),
      });
    }
    return { upgraded, record: rec, entry };
  }

  // Complete an active Optical Scan (stage < 2 -> 2, or retake live photo if already >= 2).
  completeScan(catalogId, opts = {}) {
    const entry = this._entries.get(catalogId);
    if (!entry) {
      return { upgraded: false, record: null, entry: null, dnaAwarded: 0, knowledgeUnlocks: [], thumbnail: null };
    }

    const rec = this._ensureRecord(catalogId);
    const screenX = Number.isFinite(opts.screenX) ? opts.screenX : this._lockedTarget.screenX;
    const screenY = Number.isFinite(opts.screenY) ? opts.screenY : this._lockedTarget.screenY;

    const snap = this._captureSnapshotInternal(screenX, screenY, entry);
    if (snap.isRaster) {
      rec.thumbnail = snap.dataUrl;
      rec.photoTs = Date.now();
    } else if (this.renderer?.domElement) {
      // Queue a one-shot post-render capture in case WebGL drawing buffer was already cleared before update().
      this._pendingSnapshot = { catalogId, screenX, screenY };
    }

    const wasScanned = rec.stage >= DISCOVERY_STAGES.SCANNED;
    let upgraded = false;
    let dnaAwarded = 0;
    const unlockedKnowledge = [];

    if (!wasScanned) {
      if (!rec.firstSeenAt) {
        rec.firstSeenAt = Date.now();
        rec.firstSeenPhase = opts.timePhase || null;
      }
      rec.stage = DISCOVERY_STAGES.SCANNED;
      rec.scannedAt = Date.now();
      rec.encounters = Math.max(1, rec.encounters + 1);
      upgraded = true;

      const dnaMul = this._getDnaMultiplier(opts.evoStats);
      dnaAwarded = Math.round(entry.dnaReward * dnaMul);
      this.evolution?.addDna?.(dnaAwarded, `codex:scan:${catalogId}`);

      for (let i = 0; i < entry.knowledgeUnlocks.length; i++) {
        const nodeId = entry.knowledgeUnlocks[i];
        this.evolution?.revealKnowledge?.(nodeId);
        unlockedKnowledge.push(nodeId);
      }
      this.evolution?.revealBySpecimen?.(catalogId);

      this._save();
      const payload = {
        type: 'scanned',
        entry,
        record: rec,
        dnaAwarded,
        knowledgeUnlocks: unlockedKnowledge,
        thumbnail: rec.thumbnail || snap.dataUrl,
        stats: this.getStats(),
        isNew: true,
        isSequenced: false,
      };
      this._emit('scan', payload);
      this._emit('discover', payload);
    } else {
      rec.encounters += 1;
      this._save();
      const payload = {
        type: 'photo',
        entry,
        record: rec,
        dnaAwarded: 0,
        knowledgeUnlocks: [],
        thumbnail: rec.thumbnail || snap.dataUrl,
        stats: this.getStats(),
        isNew: false,
        isSequenced: rec.stage >= DISCOVERY_STAGES.SEQUENCED,
      };
      this._emit('photo', payload);
    }

    return {
      upgraded,
      record: rec,
      entry,
      dnaAwarded,
      knowledgeUnlocks: unlockedKnowledge,
      thumbnail: rec.thumbnail || snap.dataUrl,
    };
  }

  // Record direct interaction (engulf/lyse/dissect/grapple/shelter/experience phenomenon -> stage 3).
  recordSequenced(catalogId, meta = {}) {
    const entry = this._entries.get(catalogId);
    if (!entry) {
      return { upgraded: false, record: null, entry: null, dnaAwarded: 0, knowledgeUnlocks: [] };
    }

    const rec = this._ensureRecord(catalogId);
    rec.encounters += 1;

    if (rec.stage >= DISCOVERY_STAGES.SEQUENCED) {
      this._save();
      return { upgraded: false, record: rec, entry, dnaAwarded: 0, knowledgeUnlocks: [] };
    }

    const skippedScan = rec.stage < DISCOVERY_STAGES.SCANNED;
    if (!rec.firstSeenAt) {
      rec.firstSeenAt = Date.now();
      rec.firstSeenPhase = meta.timePhase || null;
    }
    if (!rec.scannedAt) rec.scannedAt = Date.now();
    rec.stage = DISCOVERY_STAGES.SEQUENCED;
    rec.sequencedAt = Date.now();

    const dnaMul = this._getDnaMultiplier(meta.evoStats);
    const baseBonus = 30;
    const dnaAwarded = Math.round((skippedScan ? baseBonus + Math.round(entry.dnaReward * 0.5) : baseBonus) * dnaMul);
    this.evolution?.addDna?.(dnaAwarded, `codex:sequence:${catalogId}`);

    const unlockedKnowledge = [];
    for (let i = 0; i < entry.knowledgeUnlocks.length; i++) {
      const nodeId = entry.knowledgeUnlocks[i];
      this.evolution?.revealKnowledge?.(nodeId);
      unlockedKnowledge.push(nodeId);
    }
    this.evolution?.revealBySpecimen?.(catalogId);

    this._save();
    const thumbnail = rec.thumbnail || svgToDataUrl(generateSpecimenPlateSvg(entry, DISCOVERY_STAGES.SEQUENCED));
    const payload = {
      type: 'sequenced',
      entry,
      record: rec,
      dnaAwarded,
      knowledgeUnlocks: unlockedKnowledge,
      thumbnail,
      stats: this.getStats(),
      isNew: true,
      isSequenced: true,
    };
    this._emit('sequence', payload);
    this._emit('discover', payload);

    return {
      upgraded: true,
      record: rec,
      entry,
      dnaAwarded,
      knowledgeUnlocks: unlockedKnowledge,
    };
  }

  // Optional hook main.js can call immediately after composer.render() so live WebGL crops
  // succeed even when preserveDrawingBuffer is false.
  afterRender() {
    if (!this._pendingSnapshot) return false;
    const { catalogId, screenX, screenY } = this._pendingSnapshot;
    this._pendingSnapshot = null;

    const entry = this._entries.get(catalogId);
    const rec = this._records.get(catalogId);
    if (!entry || !rec) return false;

    const snap = this._captureSnapshotInternal(screenX, screenY, entry);
    if (snap.isRaster) {
      rec.thumbnail = snap.dataUrl;
      rec.photoTs = Date.now();
      this._save();
      this._emit('snapshot', { catalogId, entry, record: rec, thumbnail: snap.dataUrl });
      return true;
    }
    return false;
  }

  // Capture a 160x112 live crop from renderer.domElement around (screenX, screenY),
  // falling back cleanly to a bespoke procedural SVG microscopy specimen plate.
  captureSnapshot(screenX, screenY, entryOrId = null) {
    const entry = typeof entryOrId === 'string'
      ? this._entries.get(entryOrId)
      : entryOrId || this._lockedTarget.entry || null;
    return this._captureSnapshotInternal(screenX, screenY, entry).dataUrl;
  }

  _captureSnapshotInternal(screenX, screenY, entry) {
    const fallbackUrl = svgToDataUrl(
      generateSpecimenPlateSvg(entry || { id: 'specimen', name: 'Specimen', category: 'organism' }, DISCOVERY_STAGES.SCANNED),
    );

    const srcCanvas = this.renderer?.domElement;
    if (!srcCanvas || typeof document === 'undefined' || !srcCanvas.width || !srcCanvas.height) {
      return { dataUrl: fallbackUrl, isRaster: false };
    }

    try {
      if (!this._snapCanvas) {
        this._snapCanvas = document.createElement('canvas');
        this._snapCanvas.width = 160;
        this._snapCanvas.height = 112;
        this._snapCtx = this._snapCanvas.getContext('2d', { willReadFrequently: true });
      }
      const ctx = this._snapCtx;
      if (!ctx) return { dataUrl: fallbackUrl, isRaster: false };

      const cssW = srcCanvas.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : srcCanvas.width) || 1;
      const cssH = srcCanvas.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : srcCanvas.height) || 1;
      const scaleX = srcCanvas.width / cssW;
      const scaleY = srcCanvas.height / cssH;

      const cx = Number.isFinite(screenX) ? screenX * scaleX : srcCanvas.width * 0.5;
      const cy = Number.isFinite(screenY) ? screenY * scaleY : srcCanvas.height * 0.5;

      const aspect = 160 / 112;
      const minDim = Math.min(srcCanvas.width, srcCanvas.height);
      const cropH = clamp(minDim * 0.34, 112, Math.min(srcCanvas.height, 420));
      const cropW = Math.min(srcCanvas.width, cropH * aspect);
      const sx = clamp(cx - cropW * 0.5, 0, Math.max(0, srcCanvas.width - cropW));
      const sy = clamp(cy - cropH * 0.5, 0, Math.max(0, srcCanvas.height - cropH));

      ctx.clearRect(0, 0, 160, 112);
      ctx.drawImage(srcCanvas, sx, sy, cropW, cropH, 0, 0, 160, 112);

      // Verify WebGL buffer wasn't cleared (all transparent or completely uniform black).
      const img = ctx.getImageData(24, 16, 112, 80).data;
      let nonZeroAlpha = 0;
      let lumaMin = 255;
      let lumaMax = 0;
      for (let i = 0; i < img.length; i += 44) {
        const a = img[i + 3];
        if (a > 10) nonZeroAlpha++;
        const luma = (img[i] * 77 + img[i + 1] * 150 + img[i + 2] * 29) >> 8;
        if (luma < lumaMin) lumaMin = luma;
        if (luma > lumaMax) lumaMax = luma;
      }
      if (nonZeroAlpha < 4 || (lumaMax <= 2 && lumaMin <= 2) || lumaMax - lumaMin < 2) {
        return { dataUrl: fallbackUrl, isRaster: false };
      }

      let dataUrl = this._snapCanvas.toDataURL('image/webp', 0.76);
      if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
        dataUrl = this._snapCanvas.toDataURL('image/jpeg', 0.78);
      }
      return { dataUrl, isRaster: true };
    } catch {
      return { dataUrl: fallbackUrl, isRaster: false };
    }
  }

  getSpecimenPlateSvg(entryOrId, overrideStage = null) {
    const entry = typeof entryOrId === 'string' ? this._entries.get(entryOrId) : entryOrId;
    if (!entry) return '';
    const stage = overrideStage !== null ? overrideStage : (this._records.get(entry.id)?.stage ?? 0);
    return generateSpecimenPlateSvg(entry, stage);
  }

  // BotW Sensor+ Chemotactic Tracker
  setTracked(catalogId) {
    if (!catalogId) {
      if (this._trackedId !== null) {
        this._trackedId = null;
        this._save();
        this._emit('track', { catalogId: null, entry: null });
      }
      return true;
    }

    const entry = this._entries.get(catalogId);
    const rec = this._records.get(catalogId);
    if (!entry || !rec || rec.stage < DISCOVERY_STAGES.SIGHTED) {
      return false;
    }

    if (this._trackedId !== catalogId) {
      this._trackedId = catalogId;
      this._trackerPhase = 0;
      this._save();
      this._emit('track', { catalogId, entry });
    }
    return true;
  }

  getTracked() {
    if (!this._trackedId) return null;
    const entry = this._entries.get(this._trackedId);
    if (!entry) return null;
    return {
      catalogId: this._trackedId,
      entry,
      record: this._records.get(this._trackedId) || this._createEmptyRecord(),
    };
  }

  _getScanSpeedMultiplier(evoStats) {
    if (Number.isFinite(evoStats?.scanSpeedMul) && evoStats.scanSpeedMul > 0) {
      return evoStats.scanSpeedMul;
    }
    let mul = 1.0;
    const evo = this.evolution;
    const hasMicrolens = Boolean(
      evoStats?.hasMicrolens || evoStats?.microlens
      || evo?.isUnlocked?.('spherical_microlens') || evo?.has?.('spherical_microlens')
      || evo?.state?.unlocked?.has?.('spherical_microlens'),
    );
    const hasChatter = Boolean(
      evoStats?.hasPredatorChatter || evoStats?.predatorChatter
      || evo?.isUnlocked?.('predator_chatter') || evo?.has?.('predator_chatter')
      || evo?.state?.unlocked?.has?.('predator_chatter'),
    );
    if (hasMicrolens) {
      const form = evoStats?.visuals?.form || evo?.state?.form || 'rod';
      mul *= form === 'sphere' ? 1.65 : 1.35;
    }
    if (hasChatter) mul *= 1.25;
    return mul;
  }

  _getScanRangeMultiplier(evoStats) {
    if (Number.isFinite(evoStats?.scanRangeMul) && evoStats.scanRangeMul > 0) {
      return evoStats.scanRangeMul;
    }
    let mul = 1.0;
    const evo = this.evolution;
    const hasMicrolens = Boolean(
      evoStats?.hasMicrolens || evoStats?.microlens
      || evo?.isUnlocked?.('spherical_microlens') || evo?.has?.('spherical_microlens')
      || evo?.state?.unlocked?.has?.('spherical_microlens'),
    );
    const hasChatter = Boolean(
      evoStats?.hasPredatorChatter || evoStats?.predatorChatter
      || evo?.isUnlocked?.('predator_chatter') || evo?.has?.('predator_chatter')
      || evo?.state?.unlocked?.has?.('predator_chatter'),
    );
    if (hasMicrolens) mul *= 1.3;
    if (hasChatter) mul *= 1.25;
    return mul;
  }

  _getDnaMultiplier(evoStats) {
    const raw = evoStats?.dnaYieldMul ?? evoStats?.dnaMul ?? this.evolution?.stats?.dnaYieldMul;
    if (Number.isFinite(raw) && raw > 0) return raw;
    const evo = this.evolution;
    const hasEdna = Boolean(
      evoStats?.ednaResonance
      || evo?.isUnlocked?.('e_dna_resonance') || evo?.has?.('e_dna_resonance')
      || evo?.state?.unlocked?.has?.('e_dna_resonance'),
    );
    return hasEdna ? 1.5 : 1.0;
  }

  // Zero-allocation per-frame scanner & Sensor+ update.
  update(dt, ctx = {}) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
    const {
      camera = null,
      heroPos = null,
      discoverables = null,
      scanning = false,
      evoStats = null,
      timePhase = null,
      viewport = null,
    } = ctx;

    const vw = viewport?.width
      || this.renderer?.domElement?.clientWidth
      || (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const vh = viewport?.height
      || this.renderer?.domElement?.clientHeight
      || (typeof window !== 'undefined' ? window.innerHeight : 720);

    const rangeMul = this._getScanRangeMultiplier(evoStats);
    const speedMul = this._getScanSpeedMultiplier(evoStats);

    const sightOrgMax = 18 * rangeMul;
    const sightDewMax = 22 * rangeMul;
    const scanOrgMax = 23 * rangeMul;
    const scanDewMax = 28 * rangeMul;

    const hx = heroPos ? heroPos.x : 0;
    const hy = heroPos ? heroPos.y : 0;
    const hz = heroPos ? heroPos.z : 0;

    // Derive camera forward vector once (works for THREE.Camera and headless mock cameras).
    let hasCam = Boolean(camera && camera.position);
    if (hasCam) {
      if (typeof camera.getWorldDirection === 'function') {
        camera.getWorldDirection(this._camFwd);
      } else if (camera.forward) {
        this._camFwd.set(camera.forward.x, camera.forward.y, camera.forward.z).normalize();
      } else {
        this._camFwd.set(0, 0, -1);
      }
    }

    // Track click-scan timeout
    if (this._clickScanId) {
      this._clickScanTimer -= safeDt;
      if (this._clickScanTimer <= 0) {
        this._clickScanId = null;
        this._clickScanTimer = 0;
      }
    }

    const activeScanInput = Boolean(scanning || this._clickScanId);
    if (!activeScanInput) {
      this._scanCompleteLockId = null;
    }

    // Project hero position so passive reticle targeting never stamps onto the hero cell silhouette.
    let heroNdcX = 0;
    let heroNdcY = 0;
    if (hasCam && heroPos && this._projectPoint(hx, hy, hz, camera, this._heroProj)) {
      heroNdcX = this._heroProj.x;
      heroNdcY = this._heroProj.y;
    }
    const heroScreenX = (heroNdcX * 0.5 + 0.5) * vw;
    const heroScreenY = (-heroNdcY * 0.5 + 0.5) * vh;

    let bestItem = null;
    let bestEntry = null;
    let bestCatalogId = null;
    let bestScore = Infinity;
    let bestScreenX = 0;
    let bestScreenY = 0;
    let bestDist = Infinity;
    let bestInRange = false;

    let trackedItem = null;
    let trackedDistSq = Infinity;

    const list = Array.isArray(discoverables) ? discoverables : null;
    if (list && hasCam) {
      const cx = camera.position.x;
      const cy = camera.position.y;
      const cz = camera.position.z;
      const isNested = list.length > 0 && Array.isArray(list[0]);
      const outerLen = isNested ? list.length : 1;

      for (let g = 0; g < outerLen; g++) {
        const group = isNested ? list[g] : list;
        if (!Array.isArray(group)) continue;

        for (let i = 0; i < group.length; i++) {
          const item = group[i];
          if (!item || !item.position) continue;
          // Skip dead/inactive agents if flagged by ecosystem
          if (item.alive === false || item.agent?.alive === false) continue;

          const catalogId = item.catalogId || item.speciesId || item.id;
          const entry = this._entries.get(catalogId);
          if (!entry) continue;

          const px = item.position.x;
          const py = item.position.y;
          const pz = item.position.z;
          const dxH = px - hx;
          const dyH = py - hy;
          const dzH = pz - hz;
          const distSq = dxH * dxH + dyH * dyH + dzH * dzH;

          // Track closest instance for BotW Sensor+ regardless of view frustum.
          if (this._trackedId && catalogId === this._trackedId && distSq < trackedDistSq) {
            trackedDistSq = distSq;
            trackedItem = item;
          }

          const isDew = entry.category === 'dew';
          const maxScanRange = isDew ? scanDewMax : scanOrgMax;
          if (distSq > maxScanRange * maxScanRange) continue;

          // Check in front of camera before projecting.
          const toCamX = px - cx;
          const toCamY = py - cy;
          const toCamZ = pz - cz;
          const fwdDot = toCamX * this._camFwd.x + toCamY * this._camFwd.y + toCamZ * this._camFwd.z;
          if (fwdDot <= 0.15) continue;

          // Project world position into NDC [-1..1].
          if (!this._projectPoint(px, py, pz, camera, this._proj)) continue;
          const ndcX = this._proj.x;
          const ndcY = this._proj.y;
          const ndcZ = this._proj.z;
          if (ndcZ < -1 || ndcZ > 1.02) continue;

          const dist = Math.sqrt(distSq);
          const rec = this._records.get(catalogId);
          const stage = rec ? rec.stage : 0;

          // Passive Sighting: clear view inside central 78% of screen within sighting range.
          const maxSightRange = isDew ? sightDewMax : sightOrgMax;
          if (stage === DISCOVERY_STAGES.UNDISCOVERED && dist <= maxSightRange && Math.abs(ndcX) <= 0.78 && Math.abs(ndcY) <= 0.78) {
            this.sight(catalogId, { timePhase });
          }

          // Never passively stamp a reticle over the hero cell's screen-space silhouette.
          if (!activeScanInput && this._scanProgress <= 0.01) {
            const ex = (ndcX - heroNdcX) / 0.38;
            const ey = (ndcY - heroNdcY) / 0.42;
            if (ex * ex + ey * ey < 1.0) continue;
          }

          // Optical Reticle Lock candidate: within inner reticle cone.
          const radial = Math.hypot(ndcX, ndcY);
          const coneLimit = activeScanInput ? 0.62 : 0.66;
          if (radial > coneLimit) continue;

          // Score favors center proximity, reasonable distance, hysteresis on current scan target,
          // and unscanned specimens over already-sequenced clutter.
          const currentStage = rec ? rec.stage : 0;
          let score = radial * 2.1 + (dist / maxScanRange) * 0.75;
          if (currentStage < DISCOVERY_STAGES.SCANNED) score -= 0.28;
          else if (currentStage === DISCOVERY_STAGES.SCANNED) score -= 0.06;
          if (this._clickScanId && catalogId === this._clickScanId) score -= 0.75;
          else if (this._scanTargetId && catalogId === this._scanTargetId && this._scanProgress > 0.02) score -= 0.4;

          if (score < bestScore) {
            bestScore = score;
            bestItem = item;
            bestEntry = entry;
            bestCatalogId = catalogId;
            bestScreenX = (ndcX * 0.5 + 0.5) * vw;
            bestScreenY = (-ndcY * 0.5 + 0.5) * vh;
            bestDist = dist;
            bestInRange = dist <= maxScanRange;
          }
        }
      }
    }

    // Update lockedTarget & active scan progression.
    const lt = this._lockedTarget;
    lt.heroScreenX = heroScreenX;
    lt.heroScreenY = heroScreenY;
    if (bestItem && bestEntry) {
      const rec = this._records.get(bestCatalogId);
      const stage = rec ? rec.stage : 0;
      const isRetake = stage >= DISCOVERY_STAGES.SCANNED;
      const canScan = bestInRange && this._scanCompleteLockId !== bestCatalogId;

      if (activeScanInput && canScan) {
        if (this._scanTargetId !== bestCatalogId) {
          this._scanTargetId = bestCatalogId;
          this._scanProgress = 0;
        }
        const dur = (isRetake ? BASE_SCAN_DURATION * 0.85 : BASE_SCAN_DURATION) / speedMul;
        this._scanProgress = Math.min(1, this._scanProgress + safeDt / Math.max(0.2, dur));

        if (this._scanProgress >= 1) {
          this.completeScan(bestCatalogId, {
            screenX: bestScreenX,
            screenY: bestScreenY,
            item: bestItem,
            timePhase,
            evoStats,
          });
          this._scanProgress = 0;
          this._scanCompleteLockId = bestCatalogId;
          this._clickScanId = null;
          this._clickScanTimer = 0;
        }
      } else if (this._scanProgress > 0) {
        this._scanProgress = Math.max(0, this._scanProgress - safeDt * 2.4);
        if (this._scanProgress === 0) this._scanTargetId = null;
      }

      lt.active = true;
      lt.item = bestItem;
      lt.entry = bestEntry;
      lt.catalogId = bestCatalogId;
      lt.screenX = bestScreenX;
      lt.screenY = bestScreenY;
      lt.dist = bestDist;
      lt.progress = this._scanTargetId === bestCatalogId ? this._scanProgress : 0;
      lt.stage = rec ? rec.stage : 0;
      lt.inRange = bestInRange;
      lt.canScan = canScan;
    } else {
      lt.active = false;
      lt.item = null;
      lt.entry = null;
      lt.catalogId = null;
      lt.progress = 0;
      lt.stage = 0;
      lt.inRange = false;
      lt.canScan = false;
      if (this._scanProgress > 0) {
        this._scanProgress = Math.max(0, this._scanProgress - safeDt * 2.8);
        if (this._scanProgress === 0) this._scanTargetId = null;
      }
    }

    // Update BotW Sensor+ Chemotactic Tracker state.
    const ts = this._trackerState;
    if (this._trackedId && this._entries.has(this._trackedId)) {
      const trackedEntry = this._entries.get(this._trackedId);
      ts.active = true;
      ts.catalogId = this._trackedId;
      ts.entry = trackedEntry;

      if (trackedItem && hasCam) {
        const dist = Math.sqrt(trackedDistSq);
        const proximity = clamp(1 - dist / 42, 0, 1);
        this._trackerPhase = (this._trackerPhase + safeDt * (0.95 + proximity * 3.4)) % 1;
        const pulse = 0.5 + 0.5 * Math.sin(this._trackerPhase * Math.PI * 2);

        const px = trackedItem.position.x;
        const py = trackedItem.position.y;
        const pz = trackedItem.position.z;
        const toCamX = px - camera.position.x;
        const toCamY = py - camera.position.y;
        const toCamZ = pz - camera.position.z;
        const fwdDot = toCamX * this._camFwd.x + toCamY * this._camFwd.y + toCamZ * this._camFwd.z;

        this._projectPoint(px, py, pz, camera, this._proj);
        let nx = this._proj.x;
        let ny = this._proj.y;
        const behind = fwdDot <= 0.05;
        if (behind) {
          nx = -nx;
          ny = -ny;
          if (Math.hypot(nx, ny) < 0.001) {
            nx = 0;
            ny = -1;
          }
        }

        const sx = (nx * 0.5 + 0.5) * vw;
        const sy = (-ny * 0.5 + 0.5) * vh;
        const margin = 44;
        const offscreen = behind || sx < margin || sx > vw - margin || sy < margin || sy > vh - margin;

        ts.found = true;
        ts.dist = dist;
        ts.proximity = proximity;
        ts.pulse = pulse;
        ts.offscreen = offscreen;
        ts.offscreenAngle = Math.atan2(sy - vh * 0.5, sx - vw * 0.5);

        if (offscreen) {
          const halfW = vw * 0.5 - margin;
          const halfH = vh * 0.5 - margin;
          const cosA = Math.cos(ts.offscreenAngle);
          const sinA = Math.sin(ts.offscreenAngle);
          const scale = Math.min(
            Math.abs(cosA) > 1e-4 ? halfW / Math.abs(cosA) : Infinity,
            Math.abs(sinA) > 1e-4 ? halfH / Math.abs(sinA) : Infinity,
          );
          ts.screenX = vw * 0.5 + cosA * scale;
          ts.screenY = vh * 0.5 + sinA * scale;
        } else {
          ts.screenX = sx;
          ts.screenY = sy;
        }
      } else {
        this._trackerPhase = (this._trackerPhase + safeDt * 0.55) % 1;
        ts.found = false;
        ts.dist = Infinity;
        ts.proximity = 0;
        ts.pulse = 0.5 + 0.5 * Math.sin(this._trackerPhase * Math.PI * 2);
        ts.offscreen = false;
        ts.screenX = vw * 0.5;
        ts.screenY = vh * 0.5;
      }
    } else {
      ts.active = false;
      ts.catalogId = null;
      ts.entry = null;
      ts.found = false;
      ts.dist = Infinity;
      ts.proximity = 0;
      ts.pulse = 0;
      ts.offscreen = false;
    }

    this._updateResult.scanning = Boolean(activeScanInput && lt.active && lt.canScan);
    this._updateResult.scanProgress = lt.progress;
    return this._updateResult;
  }

  _projectPoint(x, y, z, camera, out) {
    out.set(x, y, z);
    if (typeof out.project === 'function' && camera?.matrixWorldInverse && camera?.projectionMatrix) {
      out.project(camera);
      return Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z);
    }
    if (typeof camera?.projectPoint === 'function') {
      camera.projectPoint(out);
      return Number.isFinite(out.x) && Number.isFinite(out.y);
    }
    // Simple pinhole fallback for minimal mock cameras in unit tests.
    const dx = x - (camera.position?.x || 0);
    const dy = y - (camera.position?.y || 0);
    const dz = z - (camera.position?.z || 0);
    const fwd = this._camFwd;
    const depth = dx * fwd.x + dy * fwd.y + dz * fwd.z;
    if (Math.abs(depth) < 1e-4) return false;
    // Right = fwd x up(0,1,0)
    let rx = -fwd.z;
    let rz = fwd.x;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl;
    rz /= rl;
    const ux = -fwd.y * rz;
    const uy = fwd.z * rx - fwd.x * rz;
    const uz = fwd.y * rx;
    const f = 1.6;
    out.set(((dx * rx + dz * rz) / depth) * f, ((dx * ux + dy * uy + dz * uz) / depth) * f, clamp(depth / 100, -1, 1));
    return true;
  }

  getEntry(catalogId) {
    const entry = this._entries.get(catalogId);
    if (!entry) return null;
    const rec = this._records.get(catalogId) || this._createEmptyRecord();
    return {
      ...entry,
      stage: rec.stage,
      record: { ...rec },
      codonCipher: formatCodonRibbon(entry.id, rec.stage),
      thumbnail: rec.thumbnail || svgToDataUrl(generateSpecimenPlateSvg(entry, rec.stage)),
      hasLivePhoto: Boolean(rec.thumbnail),
      tracked: this._trackedId === entry.id,
    };
  }

  getEntries(category = null) {
    const filter = category && category !== 'all' ? category : null;
    const out = [];
    for (let i = 0; i < this._entryOrder.length; i++) {
      const id = this._entryOrder[i];
      const entry = this._entries.get(id);
      if (!entry) continue;
      if (filter && entry.category !== filter) continue;
      out.push(this.getEntry(id));
    }
    return out;
  }

  getStats() {
    const byCategory = {
      organism: { discovered: 0, sighted: 0, scanned: 0, sequenced: 0, total: 0 },
      dew: { discovered: 0, sighted: 0, scanned: 0, sequenced: 0, total: 0 },
      phenomenon: { discovered: 0, sighted: 0, scanned: 0, sequenced: 0, total: 0 },
    };

    let discovered = 0;
    let sighted = 0;
    let scanned = 0;
    let sequenced = 0;
    const total = this._entryOrder.length;

    for (let i = 0; i < total; i++) {
      const id = this._entryOrder[i];
      const entry = this._entries.get(id);
      const rec = this._records.get(id);
      const stage = rec ? rec.stage : 0;
      const bucket = byCategory[entry.category] || (byCategory[entry.category] = {
        discovered: 0, sighted: 0, scanned: 0, sequenced: 0, total: 0,
      });

      bucket.total++;
      if (stage >= DISCOVERY_STAGES.SIGHTED) {
        discovered++;
        bucket.discovered++;
      }
      if (stage === DISCOVERY_STAGES.SIGHTED) {
        sighted++;
        bucket.sighted++;
      }
      if (stage >= DISCOVERY_STAGES.SCANNED) {
        scanned++;
        bucket.scanned++;
      }
      if (stage >= DISCOVERY_STAGES.SEQUENCED) {
        sequenced++;
        bucket.sequenced++;
      }
    }

    return {
      discovered,
      sighted,
      scanned,
      sequenced,
      total,
      completionPct: total > 0 ? Math.round((scanned / total) * 100) : 0,
      byCategory,
    };
  }

  getWhereWeCheated() {
    return WHERE_WE_CHEATED.map((item) => ({ ...item }));
  }

  on(event, fn) {
    if (typeof fn !== 'function') return () => {};
    let set = this._listeners.get(event);
    if (!set) {
      set = new Set();
      this._listeners.set(event, set);
    }
    set.add(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    const set = this._listeners.get(event);
    if (set) set.delete(fn);
  }

  _emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set || set.size === 0) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch (err) {
        // Never allow a UI listener exception to break the simulation loop.
        if (typeof console !== 'undefined' && console.error) {
          console.error(`[DiscoverySystem:${event}]`, err);
        }
      }
    }
  }

  reset() {
    for (const id of this._entryOrder) {
      this._records.set(id, this._createEmptyRecord());
    }
    this._trackedId = null;
    this._scanTargetId = null;
    this._scanProgress = 0;
    this._scanCompleteLockId = null;
    this._clickScanId = null;
    this._clickScanTimer = 0;
    this._pendingSnapshot = null;

    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(this.storageKey);
      }
    } catch {
      // Ignore storage access errors.
    }

    this._emit('track', { catalogId: null, entry: null });
    this._emit('reset', { stats: this.getStats() });
  }

  _load() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return;

      if (data.records && typeof data.records === 'object') {
        for (const [id, saved] of Object.entries(data.records)) {
          if (!saved || typeof saved !== 'object') continue;
          const thumb = typeof saved.thumbnail === 'string' && saved.thumbnail.startsWith('data:image/') && !saved.thumbnail.startsWith('data:image/svg')
            ? saved.thumbnail
            : null;
          this._records.set(id, {
            stage: clamp(Number(saved.stage) || 0, 0, DISCOVERY_STAGES.SEQUENCED),
            encounters: Math.max(0, Number(saved.encounters) || 0),
            firstSeenAt: Number.isFinite(saved.firstSeenAt) ? saved.firstSeenAt : null,
            firstSeenPhase: typeof saved.firstSeenPhase === 'string' ? saved.firstSeenPhase : null,
            scannedAt: Number.isFinite(saved.scannedAt) ? saved.scannedAt : null,
            sequencedAt: Number.isFinite(saved.sequencedAt) ? saved.sequencedAt : null,
            photoTs: Number.isFinite(saved.photoTs) ? saved.photoTs : null,
            thumbnail: thumb,
          });
        }
      }

      if (typeof data.tracked === 'string' && data.tracked) {
        const rec = this._records.get(data.tracked);
        if (rec && rec.stage >= DISCOVERY_STAGES.SIGHTED) {
          this._trackedId = data.tracked;
        }
      }
    } catch {
      // Ignore corrupt storage or restricted privacy modes.
    }
  }

  _save() {
    try {
      if (typeof localStorage === 'undefined') return;

      // Enforce clean thumbnail cap so localStorage never bloats.
      const withThumb = [];
      for (const [id, rec] of this._records.entries()) {
        if (rec.thumbnail) {
          withThumb.push({ id, ts: rec.photoTs || rec.scannedAt || 0 });
        }
      }
      if (withThumb.length > MAX_STORED_THUMBNAILS) {
        withThumb.sort((a, b) => a.ts - b.ts);
        const dropCount = withThumb.length - MAX_STORED_THUMBNAILS;
        for (let i = 0; i < dropCount; i++) {
          const rec = this._records.get(withThumb[i].id);
          if (rec) rec.thumbnail = null;
        }
      }

      const serialize = (includeThumbs) => {
        const records = {};
        for (const [id, rec] of this._records.entries()) {
          if (rec.stage === 0 && rec.encounters === 0 && !rec.thumbnail) continue;
          records[id] = {
            stage: rec.stage,
            encounters: rec.encounters,
            firstSeenAt: rec.firstSeenAt,
            firstSeenPhase: rec.firstSeenPhase,
            scannedAt: rec.scannedAt,
            sequencedAt: rec.sequencedAt,
            photoTs: rec.photoTs,
            thumbnail: includeThumbs ? rec.thumbnail : null,
          };
        }
        return JSON.stringify({ v: 1, tracked: this._trackedId, records });
      };

      let json = serialize(true);
      if (json.length > MAX_STORAGE_BYTES) {
        // Trim oldest thumbnails until under budget.
        withThumb.sort((a, b) => a.ts - b.ts);
        for (let i = 0; i < withThumb.length && json.length > MAX_STORAGE_BYTES; i++) {
          const rec = this._records.get(withThumb[i].id);
          if (rec) rec.thumbnail = null;
          json = serialize(true);
        }
      }

      try {
        localStorage.setItem(this.storageKey, json);
      } catch {
        // QuotaExceeded fallback: preserve all stages & stats without raster thumbnails.
        localStorage.setItem(this.storageKey, serialize(false));
      }
    } catch {
      // Ignore storage errors cleanly (private mode / headless).
    }
  }
}

export default DiscoverySystem;
