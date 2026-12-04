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
    color: '#2a9d84',
    note: 'Real biology in E. coli-like cells, or a real gene cluster with a documented transfer precedent.',
  },
  'Established · laboratory': {
    label: 'Established · laboratory',
    short: 'Lab-built',
    tone: 'established',
    color: '#1f8a9c',
    note: 'Built and demonstrated in a real laboratory, not yet observed in wild bacteria.',
  },
  Debated: {
    label: 'Debated',
    short: 'Debated',
    tone: 'debated',
    color: '#b07a1a',
    note: 'The phenomenon is real, while its exact numbers, generality, or evolutionary role remain contested.',
  },
  Hypothesis: {
    label: 'Hypothesis',
    short: 'Hypothesis',
    tone: 'hypothesis',
    color: '#7a52c7',
    note: 'A published scientific proposal or open question that has not yet been settled.',
  },
  'Codon staging': {
    label: 'Codon staging',
    short: 'Codon staging',
    tone: 'staging',
    color: '#c2692b',
    note: 'A real mechanism that Codon compressed in time, scaled for frame readability, or placed deliberately.',
  },
  'Codon invention': {
    label: 'Codon invention',
    short: 'Codon invention',
    tone: 'invention',
    color: '#b03a5b',
    note: 'Codon’s own design, grounded beside its real biological analogue.',
  },
  'Codon invention · road not taken': {
    label: 'Codon invention · road not taken',
    short: 'Road not taken',
    tone: 'road',
    color: '#8f3f7b',
    note: 'Real in another branch of life (archaea, protists, or rare bacteria), never seen in a cell like ours.',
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
    latin: 'Caustica solaris (Ball-Lens Optics)',
    category: 'phenomenon',
    sizeUm: '18–45 µm caustic',
    honesty: 'Codon staging',
    dateStamp: 'Optical physics (Egri et al. 2010)',
    summary:
      'A spherical dew bead perched on hydrophobic leaf hairs acts as a liquid ball lens, focusing midday sunlight and UV through clear water onto the bead’s underside.',
    ecology:
      'Pure water transmits roughly 97% of UV across millimetres, so shade inside a dew drop is strictly lateral, never deeper. Unprotected DNA takes direct UV damage that triggers RecA/SOS repair and can wake silent prophages.',
    gameplayTip:
      'Slip behind a fluted leaf trichome or algal strand at solar noon, or express Carotenoid Sunscreen and blue-light Photolyase to swim through open midday sun.',
    dayActivity: 1.0,
    nightActivity: 0.0,
    threat: 'Midday UV stress',
    dnaReward: 30,
    iconColor: '#f2b830',
    accentColor: '#9c6ce8',
    knowledgeUnlocks: ['uv_thermosense', 'carotenoid_shield', 'photolyase'],
    sourceLabel: 'Egri et al. 2010 · Ball-lens leaf optics',
  },
  {
    id: 'nocturnal_anoxia',
    name: 'Nocturnal Micro-Anoxia',
    latin: 'Hypoxia nocturna (Respiration Sink)',
    category: 'phenomenon',
    sizeUm: '6–20 µm pocket',
    honesty: 'Codon staging',
    dateStamp: 'Pre-LUCA (fermentation)',
    summary:
      'After sunset, algal oxygen production halts while dense microbial crowds keep respiring, carving local low-oxygen pockets where respiration stalls into fermentation.',
    ecology:
      'Oxygen enters a dew drop at its curved air-water meniscus and rises around sunlit phototrophs and trapped bubbles. When local consumption outpaces diffusion, cells switch to acidic fermentation at a fraction of aerobic ATP yield.',
    gameplayTip:
      'Rise toward the upper meniscus or hover beside suspended air bubbles at night, and express O₂ Aerotaxis or Storage Granules before dark.',
    dayActivity: 0.15,
    nightActivity: 0.95,
    threat: 'PMF & ATP slowdown',
    dnaReward: 30,
    iconColor: '#4888b8',
    accentColor: '#b03a5b',
    knowledgeUnlocks: ['redox_o2_sense', 'atp_synthase_gear', 'storage_granules'],
    sourceLabel: 'Stewart 2003 · Oxygen penetration in crowds',
  },
  {
    id: 'endocytic_seal',
    name: 'Clean Endocytic Seal',
    latin: 'Endocytosis (Membrane Scission)',
    category: 'phenomenon',
    sizeUm: '0.2–1.2 µm cup',
    honesty: 'Codon invention · road not taken',
    dateStamp: 'Not taken (Gemmata / Uabimicrobium)',
    summary:
      'Without a rigid peptidoglycan wall, your sea-glass envelope folds inward around food clumps or weakened microbes and pinches cleanly shut into an internal vesicle.',
    ecology:
      'Walled planctomycetes prove bacteria can evolve protein uptake (Gemmata) and whole-cell phagocytosis (Uabimicrobium). Taking the wall-less route trades rigid osmotic safety for fluid shape-shifting, whole-cell engulfment, and potential endosymbiosis.',
    gameplayTip:
      'Close the cup cleanly around prey or protein clumps to cut digestion time and avoid leaking a scent trail to opportunistic stalkers.',
    dayActivity: 0.8,
    nightActivity: 0.8,
    threat: 'Membrane vulnerability during wrap',
    dnaReward: 35,
    iconColor: '#2a9d84',
    accentColor: '#f59ac4',
    knowledgeUnlocks: ['whole_cell_swallow', 'dissect_sequence', 'keep_symbiont'],
    sourceLabel: 'Lonhienne 2010; Uabimicrobium amorphum',
  },
  {
    id: 'quorum_bioluminescence',
    name: 'Nocturnal Quorum lux Glow',
    latin: 'Bioluminescentia (luxCDABE Operon)',
    category: 'phenomenon',
    sizeUm: '8–30 µm school',
    honesty: 'Established',
    dateStamp: 'Age unknown (Vibrio fischeri)',
    summary:
      'When luminescent bacteria school closely after dusk, shared autoinducer signals cross a density threshold and switch on luciferase, lighting the dark drop in cool cyan-emerald.',
    ecology:
      'Quorum sensing prevents lonely cells from wasting ATP and oxygen on light nobody can see. The lux operon transfers cleanly into laboratory E. coli, making bioluminescence one of synthetic biology’s oldest living reporters.',
    gameplayTip:
      'Track glowing Vibrio schools at night to gather high-value scans and unlock Quorum Bioluminescence, lighting the dark drop and coordinating sister clones.',
    dayActivity: 0.1,
    nightActivity: 1.0,
    threat: 'Visibility to night hunters',
    dnaReward: 35,
    iconColor: '#28d8d0',
    accentColor: '#7be8ff',
    knowledgeUnlocks: ['quorum_lux', 'predator_chatter', 'e_dna_resonance'],
    sourceLabel: 'Vibrio fischeri quorum lux transfer (PMC2944500)',
  },
]);

// Curated "Where We Cheated" registry per docs/design/gameplay.md §0, §2.1, §2.3, §4.1 & §4.3.
export const WHERE_WE_CHEATED = Object.freeze([
  {
    id: 'wallless_flagellar_motor',
    title: 'Naked Wall-Less Flagellar Motor Brace',
    badge: 'Codon staging',
    code: 'RX',
    whereInGame: 'Default swimming, Tumble (F), and Proton Burst (right-click)',
    whatWeDid:
      'Your naked, wall-less hero turns a rear flagellar bundle from frame one, letting you swim, tumble, and sprint immediately without waiting to evolve locomotion.',
    realBiology:
      'In E. coli, the MotA/MotB stator complexes bolt onto the rigid peptidoglycan cell wall so their torque pushes the filament instead of spinning freely in fluid membrane. Real wall-less bacteria do not drive standard rotary flagella.',
    honestAlternative:
      'Naked motors run slightly below full braced speed. Evolve Rebuild Peptidoglycan Wall (+20% honest braced speed) or switch to real wall-less propulsion: Surface Gliding (Mycoplasma) or Helical Kink-Swimming (Spiroplasma).',
    sourceLabel: 'UniProt MotB (P0AF06); Sasajima & Miyata 2021',
  },
  {
    id: 'compressed_gene_install',
    title: 'Compressed 3–8 Second Gene Installation',
    badge: 'Codon staging',
    code: 'RX',
    whereInGame: 'Evolution Tree expression & live trait installation',
    whatWeDid:
      'Expressing a newly unlocked gene installs its organelles, coats, or weapons in seconds so build choices pay off within a single morning drop.',
    realBiology:
      'Prokaryotic RNA polymerase elongates at ~10–100 nt/s and ribosomes translate ~17–21 amino acids/s. Making the first copy of a 1 kb protein takes tens of seconds, and building a functional enzyme fleet takes minutes. We keep the commitment honest through the Proteome Budget.',
    honestAlternative:
      'Every expressed gene permanently consumes Proteome share (~3% growth burden per 1% unneeded protein, Bienick et al. 2014) until you expand ribosome capacity.',
    sourceLabel: 'Bienick et al. 2014 (PLoS ONE); prokaryotic translation rates',
  },
  {
    id: 'compact_ciliate_scale',
    title: 'Compact Scale of Micro-Grazers (Tetrahymena)',
    badge: 'Codon staging',
    code: 'RX',
    whereInGame: 'Tetrahymena ciliate grazers and amoebae in the drop',
    whatWeDid:
      'Predatory ciliates swim at roughly 2–4× your rod length so hunter, prey, and telegraph animations share the same readable microscope frame.',
    realBiology:
      'Real Tetrahymena vorax microstomes span ~50–60 µm (and carnivorous macrostomes reach ~200 µm) — roughly 25–100× the length of a 2 µm bacterium. At true 1:1 scale a ciliate would fill the entire viewport like a whale.',
    honestAlternative:
      'Every specimen card prints its true biological micron size alongside its staged in-drop presence.',
    sourceLabel: 'Tetrahymena vorax morphometrics (50–200 µm)',
  },
  {
    id: 'wallless_bacterial_engulfment',
    title: 'Wall-Less Bacterial Engulfment & Endosymbiosis',
    badge: 'Codon invention · road not taken',
    code: 'RN',
    whereInGame: 'Envelop (R), Whole-Cell Swallow, and Keep-Not-Digest',
    whatWeDid:
      'Losing the cell wall unlocks inward membrane folding, whole-cell engulfment of weakened microbes, and keeping a captured cyanobacterium alive inside your cytoplasm.',
    realBiology:
      'True bacterial endocytosis and phagocytosis occur in walled Planctomycetota (Gemmata takes up proteins; Uabimicrobium swallows whole cells), and rare nested endosymbionts exist in insects (Tremblaya/Moranella). A wall-less E. coli L-form doing all three is an unwalked evolutionary road.',
    honestAlternative:
      'Rebuild the Peptidoglycan Wall disables whole-cell engulfment while active, honouring the physical trade-off between rigid armour and flexible feeding.',
    sourceLabel: 'Lonhienne et al. 2010; Uabimicrobium amorphum; Husnik & McCutcheon 2016',
  },
  {
    id: 'local_oxygen_scaling',
    title: 'Local Oxygen Pockets & Tight Dew Gradients',
    badge: 'Codon staging',
    code: 'RX',
    whereInGame: 'Nocturnal anoxia pockets, algal O₂ auras, and trichome shade cones',
    whatWeDid:
      'Dense nocturnal crowds carve noticeable low-oxygen pockets across tens of micrometres, while single algal strands and bubbles refresh O₂ cleanly right beside them.',
    realBiology:
      'Dissolved oxygen diffuses rapidly across 10–20 µm in open water; steep anoxic gradients normally develop across 100+ µm inside dense biofilms or crowded shrinking drops. Conversely, pure water barely absorbs UV by depth (<3% across 4 mm), so our shade is strictly lateral behind physical structures.',
    honestAlternative:
      'No fake "deep dark twilight zone" by water depth: light and UV only drop when a real trichome, algal strand, or leaf fragment sits between you and the sun.',
    sourceLabel: 'Stewart 2003 (PMC148055); optical absorption of pure water',
  },
  {
    id: 'codon_chimera_tools',
    title: 'Flagellar Harpoon & Targeted Gene Dissection',
    badge: 'Codon invention',
    code: 'INV',
    whereInGame: 'Flagellar Harpoon weapon & Dissect post-engulf choice',
    whatWeDid:
      'Flagellar Harpoon marries a flagellar export base with a retracting pilus line, and Dissect lets you pull targeted genetic discounts directly out of an engulfed catch.',
    realBiology:
      'Bacterial flagella and Type III injectisomes genuinely share evolutionary ancestry, and Type IV pili pull with >100 pN of force, but no known microbe combines them into a projectile harpoon. Natural transformation takes up random DNA fragments rather than picking one gene cleanly.',
    honestAlternative:
      'Both tools sit transparently under Codon invention and stand beside real bacterial weapons (Type VI Spear, Colicin, Tailocin, Natural Competence).',
    sourceLabel: 'Maier et al. (>100 pN pilus retraction); Kapteijn et al. 2022',
  },
  {
    id: 'visible_lux_and_caustics',
    title: 'Readable Nocturnal lux Glow & Gentle Dew Caustics',
    badge: 'Codon staging',
    code: 'RX',
    whereInGame: 'Nighttime Vibrio schools, Quorum lux coat, and water dome light',
    whatWeDid:
      'Loose nocturnal Vibrio schools and lux-expressing heroes cast a soft readable cyan shimmer, and delicate moving caustics drift across the drop so light direction stays readable.',
    realBiology:
      'Single bioluminescent bacteria emit too few photons for a human eye to resolve without millions of neighbours at high density, and surface tension keeps tiny calm dew drops almost ripple-free unless wind or movement disturbs them.',
    honestAlternative:
      'Bioluminescence remains dimmed by day and scales dynamically with darkness so night shifts genuinely transform visibility and risk.',
    sourceLabel: 'Vibrio fischeri quorum threshold; capillary damping in micro-drops',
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

// Bespoke microscopy SVG artwork for every specimen, dew structure, and phenomenon.
// Renders darkfield silhouettes for Undiscovered (0) and Sighted (1), and luminous sea-glass
// scientific microscopy plates for Scanned (2) and Sequenced (3) — also serves as a clean
// fallback whenever WebGL preserveDrawingBuffer is unavailable or running headless.
export function generateSpecimenPlateSvg(entry, stage = 2) {
  const id = entry?.id || 'unknown';
  const category = entry?.category || 'organism';
  const primary = toCssColor(entry?.iconColor ?? entry?.tintHex, '#2a9d84');
  const accent = toCssColor(entry?.accentColor ?? entry?.accentHex ?? entry?.glowHex, '#5e3a8c');
  const discovered = stage >= DISCOVERY_STAGES.SCANNED;
  const sighted = stage === DISCOVERY_STAGES.SIGHTED;

  const bgA = discovered ? '#eef7f5' : sighted ? '#e7e4f1' : '#dfdbe9';
  const bgB = discovered ? '#cfe9e6' : sighted ? '#d4d0e6' : '#ccc7dc';
  const fillMain = discovered ? primary : sighted ? '#655783' : '#4a3f63';
  const fillAccent = discovered ? accent : sighted ? '#8c7cb2' : '#5f527c';
  const fillOpacity = discovered ? '0.88' : sighted ? '0.58' : '0.38';
  const uid = `p_${hashString(`${id}_${stage}`).toString(36)}`;

  let art = '';
  switch (id) {
    case 'ecoli_rod':
    case 'hero_sister':
      art = `
        <path d="M36 58 Q18 46 8 56 M38 64 Q20 68 6 62 M38 52 Q22 36 10 42" fill="none" stroke="${fillAccent}" stroke-width="2.1" stroke-linecap="round" opacity="0.65"/>
        <rect x="44" y="34" width="76" height="44" rx="22" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
        <rect x="50" y="40" width="64" height="32" rx="16" fill="#ffffff" fill-opacity="${discovered ? '0.32' : '0.08'}"/>
        <path d="M62 56 C68 45, 78 67, 86 54 C94 42, 102 64, 108 55" fill="none" stroke="${fillAccent}" stroke-width="3.2" stroke-linecap="round" opacity="${discovered ? '0.85' : '0.35'}"/>
        <circle cx="56" cy="49" r="2.6" fill="${fillAccent}" opacity="0.7"/>
        <circle cx="106" cy="62" r="2.6" fill="${fillAccent}" opacity="0.7"/>`;
      break;
    case 'coccus_cluster':
      art = `
        <circle cx="66" cy="50" r="19" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
        <circle cx="94" cy="48" r="18" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
        <circle cx="78" cy="70" r="17" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
        <circle cx="101" cy="69" r="14" fill="${fillAccent}" fill-opacity="${discovered ? '0.72' : '0.32'}"/>
        <circle cx="61" cy="44" r="5" fill="#fff" opacity="${discovered ? '0.45' : '0.12'}"/>
        <circle cx="89" cy="42" r="4.5" fill="#fff" opacity="${discovered ? '0.45' : '0.12'}"/>
        <circle cx="74" cy="65" r="4" fill="#fff" opacity="${discovered ? '0.4' : '0.1'}"/>`;
      break;
    case 'methylobacterium':
      art = `
        <g transform="rotate(-14 80 56)">
          <rect x="34" y="43" width="90" height="26" rx="13" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
          <rect x="40" y="48" width="78" height="16" rx="8" fill="#fff" fill-opacity="${discovered ? '0.28' : '0.07'}"/>
          <circle cx="58" cy="56" r="4.5" fill="${fillAccent}" opacity="0.8"/>
          <circle cx="82" cy="56" r="5.5" fill="${fillAccent}" opacity="0.75"/>
          <circle cx="103" cy="56" r="4" fill="${fillAccent}" opacity="0.8"/>
        </g>
        <circle cx="128" cy="34" r="3" fill="${fillMain}" opacity="0.45"/>
        <circle cx="136" cy="46" r="2" fill="${fillAccent}" opacity="0.5"/>
        <circle cx="28" cy="74" r="2.5" fill="${fillMain}" opacity="0.4"/>`;
      break;
    case 'spirillum':
      art = `
        <path d="M16 58 Q26 42 36 52 M16 64 Q24 72 34 62 M126 52 Q138 42 146 50 M126 60 Q138 70 148 60" fill="none" stroke="${fillAccent}" stroke-width="2" stroke-linecap="round" opacity="0.65"/>
        <path d="M34 58 C46 28, 62 28, 72 56 C82 84, 98 84, 110 54 C116 40, 122 44, 126 56" fill="none" stroke="${fillMain}" stroke-width="11" stroke-linecap="round" opacity="${fillOpacity}"/>
        <path d="M34 58 C46 28, 62 28, 72 56 C82 84, 98 84, 110 54 C116 40, 122 44, 126 56" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity="${discovered ? '0.4' : '0.1'}"/>`;
      break;
    case 'cyanobacterium':
      art = `
        <g transform="rotate(-10 80 56)">
          <rect x="26" y="42" width="24" height="28" rx="12" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
          <rect x="52" y="42" width="24" height="28" rx="12" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
          <rect x="78" y="42" width="24" height="28" rx="12" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
          <rect x="104" y="42" width="24" height="28" rx="12" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
          <ellipse cx="38" cy="56" rx="6" ry="9" fill="none" stroke="${fillAccent}" stroke-width="2.2" opacity="0.75"/>
          <ellipse cx="64" cy="56" rx="6" ry="9" fill="none" stroke="${fillAccent}" stroke-width="2.2" opacity="0.75"/>
          <ellipse cx="90" cy="56" rx="6" ry="9" fill="none" stroke="${fillAccent}" stroke-width="2.2" opacity="0.75"/>
          <ellipse cx="116" cy="56" rx="6" ry="9" fill="none" stroke="${fillAccent}" stroke-width="2.2" opacity="0.75"/>
        </g>
        <circle cx="54" cy="24" r="3.5" fill="#fff" opacity="${discovered ? '0.75' : '0.2'}"/>
        <circle cx="96" cy="22" r="4.5" fill="#fff" opacity="${discovered ? '0.7' : '0.18'}"/>
        <circle cx="116" cy="28" r="2.5" fill="#fff" opacity="${discovered ? '0.65' : '0.18'}"/>`;
      break;
    case 'bdellovibrio':
      art = `
        <path d="M22 68 Q38 82 54 66" fill="none" stroke="${fillAccent}" stroke-width="3" stroke-linecap="round" opacity="0.75"/>
        <path d="M54 66 C66 36, 98 28, 122 44 C104 48, 86 58, 72 78 C62 84, 50 76, 54 66 Z" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
        <circle cx="112" cy="43" r="4" fill="#fff" opacity="${discovered ? '0.65' : '0.15'}"/>
        <path d="M126 38 L138 33 M128 46 L140 46" stroke="${fillAccent}" stroke-width="2" stroke-linecap="round" opacity="0.55"/>`;
      break;
    case 'tetrahymena':
      art = `
        <ellipse cx="82" cy="56" rx="44" ry="29" fill="${fillMain}" fill-opacity="${discovered ? '0.68' : '0.35'}"/>
        <ellipse cx="82" cy="56" rx="34" ry="20" fill="#fff" fill-opacity="${discovered ? '0.26' : '0.07'}"/>
        <path d="M36 56 L28 56 M40 42 L32 37 M52 31 L46 24 M70 25 L68 17 M90 25 L93 17 M108 31 L114 24 M120 42 L128 37 M126 56 L134 56 M120 70 L128 75 M108 81 L114 88 M90 87 L93 95 M70 87 L68 95 M52 81 L46 88 M40 70 L32 75" stroke="${fillAccent}" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
        <circle cx="72" cy="52" r="8" fill="${fillAccent}" opacity="${discovered ? '0.72' : '0.3'}"/>
        <circle cx="96" cy="61" r="6" fill="${fillMain}" opacity="0.7"/>
        <path d="M112 48 Q124 54 114 63" fill="none" stroke="${fillAccent}" stroke-width="3" stroke-linecap="round"/>`;
      break;
    case 'amoeba':
      art = `
        <path d="M52 36 C64 20, 88 26, 98 34 C118 28, 134 46, 122 60 C130 76, 108 92, 90 82 C74 96, 48 88, 48 72 C28 70, 28 44, 52 36 Z" fill="${fillMain}" fill-opacity="${discovered ? '0.72' : '0.36'}"/>
        <path d="M58 44 C68 34, 86 38, 94 44 C108 40, 116 52, 108 62 C112 72, 98 78, 86 72 C74 80, 58 76, 58 66 C46 64, 46 48, 58 44 Z" fill="#fff" fill-opacity="${discovered ? '0.24' : '0.07'}"/>
        <circle cx="80" cy="56" r="10" fill="${fillAccent}" opacity="${discovered ? '0.72' : '0.28'}"/>
        <circle cx="62" cy="64" r="4.5" fill="#fff" opacity="${discovered ? '0.55' : '0.12'}"/>
        <circle cx="100" cy="50" r="4" fill="#fff" opacity="${discovered ? '0.5' : '0.12'}"/>`;
      break;
    case 'vibrio_lux':
      art = `
        ${discovered ? `<circle cx="80" cy="56" r="40" fill="${fillMain}" opacity="0.18"/>` : ''}
        <path d="M44 48 Q58 34 74 42" fill="none" stroke="${fillMain}" stroke-width="9" stroke-linecap="round" opacity="${fillOpacity}"/>
        <path d="M74 68 Q90 54 106 62" fill="none" stroke="${fillMain}" stroke-width="9" stroke-linecap="round" opacity="${fillOpacity}"/>
        <path d="M88 40 Q104 30 118 40" fill="none" stroke="${fillAccent}" stroke-width="8" stroke-linecap="round" opacity="${fillOpacity}"/>
        <circle cx="58" cy="70" r="3" fill="${fillAccent}" opacity="0.7"/>
        <circle cx="122" cy="58" r="2.5" fill="${fillMain}" opacity="0.75"/>
        <circle cx="40" cy="34" r="2.5" fill="${fillAccent}" opacity="0.65"/>`;
      break;
    case 'lytic_phage':
      art = `
        <polygon points="80,18 100,30 100,52 80,64 60,52 60,30" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
        <polygon points="80,24 94,32 94,50 80,58 66,50 66,32" fill="#fff" fill-opacity="${discovered ? '0.24' : '0.07'}"/>
        <rect x="76" y="64" width="8" height="22" rx="2" fill="${fillAccent}" opacity="0.88"/>
        <path d="M72 86 L88 86 M76 86 L54 96 L46 102 M78 86 L62 100 M84 86 L106 96 L114 102 M82 86 L98 100" fill="none" stroke="${fillAccent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
      break;
    case 'spirogyra_algae':
      art = `
        <path d="M22 98 C44 74, 58 34, 80 54 C102 74, 118 36, 138 16" fill="none" stroke="${fillMain}" stroke-width="18" stroke-linecap="round" opacity="${discovered ? '0.52' : '0.32'}"/>
        <path d="M22 98 C34 80, 50 76, 62 56 C74 36, 88 68, 102 52 C116 36, 128 32, 138 16" fill="none" stroke="${fillAccent}" stroke-width="4.5" stroke-linecap="round" opacity="${discovered ? '0.9' : '0.4'}"/>
        <circle cx="64" cy="34" r="3" fill="#fff" opacity="${discovered ? '0.75' : '0.2'}"/>
        <circle cx="110" cy="70" r="3.5" fill="#fff" opacity="${discovered ? '0.7' : '0.2'}"/>`;
      break;
    case 'leaf_trichome':
      art = `
        <polygon points="56,108 74,10 86,10 104,108" fill="${fillMain}" fill-opacity="${discovered ? '0.58' : '0.35'}"/>
        <line x1="76" y1="14" x2="66" y2="106" stroke="#fff" stroke-width="2.2" opacity="${discovered ? '0.75' : '0.2'}"/>
        <line x1="80" y1="12" x2="80" y2="106" stroke="${fillAccent}" stroke-width="1.8" opacity="0.5"/>
        <line x1="84" y1="14" x2="94" y2="106" stroke="#fff" stroke-width="1.8" opacity="${discovered ? '0.55' : '0.15'}"/>`;
      break;
    case 'pennate_diatom':
      art = `
        <g transform="rotate(-12 80 56)">
          <path d="M20 56 Q80 22 140 56 Q80 90 20 56 Z" fill="${fillMain}" fill-opacity="${discovered ? '0.64' : '0.35'}"/>
          <path d="M32 56 Q80 32 128 56 Q80 80 32 56 Z" fill="#fff" fill-opacity="${discovered ? '0.36' : '0.08'}"/>
          <line x1="30" y1="56" x2="130" y2="56" stroke="${fillAccent}" stroke-width="2" opacity="0.8"/>
          <path d="M52 46 V66 M64 42 V70 M76 40 V72 M88 40 V72 M100 42 V70 M112 46 V66" stroke="${fillAccent}" stroke-width="1.3" opacity="0.45"/>
          <ellipse cx="64" cy="56" rx="10" ry="5" fill="${fillAccent}" opacity="${discovered ? '0.65' : '0.22'}"/>
          <ellipse cx="96" cy="56" rx="10" ry="5" fill="${fillAccent}" opacity="${discovered ? '0.65' : '0.22'}"/>
        </g>`;
      break;
    case 'pollen_grain':
      art = `
        <circle cx="80" cy="56" r="32" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
        <circle cx="80" cy="56" r="24" fill="none" stroke="${fillAccent}" stroke-width="2.5" stroke-dasharray="6 5" opacity="0.72"/>
        <circle cx="68" cy="46" r="7" fill="none" stroke="#fff" stroke-width="2" opacity="${discovered ? '0.6' : '0.18'}"/>
        <circle cx="90" cy="50" r="8" fill="none" stroke="#fff" stroke-width="2" opacity="${discovered ? '0.55' : '0.16'}"/>
        <circle cx="78" cy="68" r="7" fill="none" stroke="#fff" stroke-width="2" opacity="${discovered ? '0.55' : '0.16'}"/>
        <circle cx="80" cy="56" r="37" fill="none" stroke="${fillMain}" stroke-width="2" stroke-dasharray="3 7" opacity="0.6"/>`;
      break;
    case 'leaf_fragment':
      art = `
        <path d="M22 86 Q40 24 136 28 Q126 90 22 86 Z" fill="${fillMain}" fill-opacity="${discovered ? '0.66' : '0.35'}"/>
        <ellipse cx="80" cy="58" rx="22" ry="13" fill="${fillAccent}" fill-opacity="${discovered ? '0.65' : '0.3'}"/>
        <ellipse cx="80" cy="58" rx="11" ry="4.5" fill="${bgA}" opacity="0.9"/>
        <path d="M40 72 L56 46 M106 42 L120 72" stroke="#fff" stroke-width="1.6" opacity="0.35"/>`;
      break;
    case 'cellulose_fibre':
      art = `
        <path d="M12 84 C44 64, 72 48, 108 38 C126 33, 140 26, 150 22" fill="none" stroke="${fillMain}" stroke-width="14" stroke-linecap="round" opacity="${discovered ? '0.62' : '0.34'}"/>
        <path d="M16 82 C48 62, 76 46, 112 36 C128 32, 140 26, 148 23" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity="${discovered ? '0.65' : '0.18'}"/>
        <path d="M22 86 C54 66, 82 52, 116 42" fill="none" stroke="${fillAccent}" stroke-width="1.8" stroke-dasharray="8 6" opacity="0.5"/>`;
      break;
    case 'mineral_crystal':
      art = `
        <polygon points="80,14 116,44 102,94 56,94 44,44" fill="${fillMain}" fill-opacity="${discovered ? '0.64' : '0.34'}"/>
        <polygon points="80,14 116,44 80,58 44,44" fill="#fff" fill-opacity="${discovered ? '0.45' : '0.12'}"/>
        <polygon points="80,58 116,44 102,94" fill="${fillAccent}" fill-opacity="${discovered ? '0.42' : '0.18'}"/>
        <line x1="80" y1="14" x2="80" y2="94" stroke="#fff" stroke-width="1.4" opacity="0.55"/>`;
      break;
    case 'air_bubble':
      art = `
        <circle cx="80" cy="56" r="34" fill="${fillMain}" fill-opacity="${discovered ? '0.28' : '0.22'}" stroke="${fillAccent}" stroke-width="3.2" stroke-opacity="${discovered ? '0.75' : '0.4'}"/>
        <path d="M58 40 A26 26 0 0 1 88 31" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" opacity="${discovered ? '0.88' : '0.28'}"/>
        <circle cx="96" cy="70" r="5" fill="#fff" opacity="${discovered ? '0.55' : '0.16'}"/>`;
      break;
    case 'organic_detritus':
      art = `
        <path d="M36 62 C32 42, 58 28, 78 36 C96 28, 126 40, 120 62 C116 82, 86 88, 66 80 C48 86, 38 74, 36 62 Z" fill="${fillMain}" fill-opacity="${discovered ? '0.62' : '0.34'}"/>
        <circle cx="58" cy="54" r="6" fill="${fillAccent}" opacity="0.55"/>
        <circle cx="88" cy="60" r="8" fill="${fillAccent}" opacity="0.45"/>
        <circle cx="106" cy="44" r="3.5" fill="#fff" opacity="0.5"/>`;
      break;
    case 'solar_uv_focus':
      art = `
        <path d="M36 12 L78 72 L124 12" fill="${fillMain}" fill-opacity="${discovered ? '0.32' : '0.16'}"/>
        <line x1="50" y1="10" x2="78" y2="72" stroke="${fillMain}" stroke-width="2" opacity="0.7"/>
        <line x1="110" y1="10" x2="78" y2="72" stroke="${fillMain}" stroke-width="2" opacity="0.7"/>
        <circle cx="78" cy="74" r="16" fill="${fillAccent}" fill-opacity="${discovered ? '0.55' : '0.28'}"/>
        <circle cx="78" cy="74" r="7" fill="#fff" opacity="${discovered ? '0.9' : '0.25'}"/>
        <path d="M24 94 Q80 82 136 94" fill="none" stroke="${fillAccent}" stroke-width="2.2" opacity="0.45"/>`;
      break;
    case 'nocturnal_anoxia':
      art = `
        <path d="M12 28 Q80 18 148 28 L148 50 L12 50 Z" fill="${fillMain}" fill-opacity="${discovered ? '0.28' : '0.15'}"/>
        <ellipse cx="80" cy="76" rx="46" ry="22" fill="${fillAccent}" fill-opacity="${discovered ? '0.45' : '0.26'}"/>
        <circle cx="54" cy="28" r="3.5" fill="#fff" opacity="${discovered ? '0.85' : '0.25'}"/>
        <circle cx="84" cy="24" r="4" fill="#fff" opacity="${discovered ? '0.85' : '0.25'}"/>
        <circle cx="112" cy="29" r="3" fill="#fff" opacity="${discovered ? '0.8' : '0.25'}"/>
        <path d="M54 76 Q80 64 106 76 Q80 88 54 76 Z" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="4 4" opacity="0.5"/>`;
      break;
    case 'endocytic_seal':
      art = `
        <path d="M26 56 C26 24, 62 18, 86 30 C74 40, 74 72, 86 82 C62 94, 26 88, 26 56 Z" fill="${fillMain}" fill-opacity="${fillOpacity}"/>
        <circle cx="100" cy="56" r="17" fill="${fillAccent}" fill-opacity="${discovered ? '0.84' : '0.4'}"/>
        <circle cx="95" cy="50" r="4.5" fill="#fff" opacity="${discovered ? '0.6' : '0.16'}"/>
        <path d="M84 34 Q96 42 96 56 Q96 70 84 78" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 3" opacity="0.65"/>`;
      break;
    case 'quorum_bioluminescence':
      art = `
        <circle cx="80" cy="56" r="42" fill="none" stroke="${fillMain}" stroke-width="1.8" stroke-dasharray="5 5" opacity="${discovered ? '0.65' : '0.28'}"/>
        <circle cx="80" cy="56" r="26" fill="${fillMain}" fill-opacity="${discovered ? '0.28' : '0.14'}"/>
        <rect x="52" y="42" width="22" height="9" rx="4.5" transform="rotate(-18 63 46)" fill="${fillMain}" opacity="${fillOpacity}"/>
        <rect x="86" y="44" width="22" height="9" rx="4.5" transform="rotate(20 97 48)" fill="${fillAccent}" opacity="${fillOpacity}"/>
        <rect x="68" y="64" width="24" height="9" rx="4.5" transform="rotate(-6 80 68)" fill="${fillMain}" opacity="${fillOpacity}"/>`;
      break;
    default:
      art = category === 'dew'
        ? `<polygon points="80,20 118,56 80,92 42,56" fill="${fillMain}" fill-opacity="${fillOpacity}"/><circle cx="80" cy="56" r="12" fill="${fillAccent}" opacity="0.6"/>`
        : `<ellipse cx="80" cy="56" rx="34" ry="22" fill="${fillMain}" fill-opacity="${fillOpacity}"/><circle cx="80" cy="56" r="9" fill="${fillAccent}" opacity="0.7"/>`;
      break;
  }

  const reticleOverlay = !discovered
    ? `<g opacity="${sighted ? '0.52' : '0.32'}" stroke="#5e3a8c" stroke-width="1.4" fill="none">
         <path d="M18 28 V16 H30 M130 16 H142 V28 M18 84 V96 H30 M130 96 H142 V84"/>
         ${sighted ? '<circle cx="80" cy="56" r="38" stroke-dasharray="4 4"/>' : ''}
       </g>`
    : '';

  const cipherText = !discovered
    ? `<text x="80" y="102" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9.5" font-weight="700" fill="#4f4366" opacity="0.88">${escapeXml(formatCodonRibbon(id, stage))}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 112" width="160" height="112" role="img" aria-label="${escapeXml(discovered ? entry?.name || id : 'Undiscovered specimen')}">
    <defs>
      <radialGradient id="${uid}_bg" cx="46%" cy="38%" r="68%">
        <stop offset="0%" stop-color="${bgA}"/>
        <stop offset="100%" stop-color="${bgB}"/>
      </radialGradient>
    </defs>
    <rect width="160" height="112" fill="url(#${uid}_bg)"/>
    <circle cx="26" cy="22" r="18" fill="#ffffff" opacity="${discovered ? '0.26' : '0.1'}"/>
    <circle cx="136" cy="88" r="24" fill="${fillAccent}" opacity="${discovered ? '0.1' : '0.06'}"/>
    ${art}
    ${reticleOverlay}
    ${cipherText}
  </svg>`;
}

function svgToDataUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const MAX_STORED_THUMBNAILS = 24;
const MAX_STORAGE_BYTES = 240_000;
const BASE_SCAN_DURATION = 1.1; // seconds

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
        summary: raw.summary || '',
        ecology: raw.ecology || '',
        gameplayTip: raw.gameplayTip || '',
        dayActivity: Number.isFinite(raw.dayActivity) ? clamp(raw.dayActivity, 0, 1) : null,
        nightActivity: Number.isFinite(raw.nightActivity) ? clamp(raw.nightActivity, 0, 1) : null,
        threat: raw.threat ?? null,
        dnaReward,
        iconColor: toCssColor(raw.iconColor ?? raw.tintHex, '#2a9d84'),
        accentColor: toCssColor(raw.accentColor ?? raw.accentHex ?? raw.glowHex, '#5e3a8c'),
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

          // Optical Reticle Lock candidate: within inner reticle cone.
          const radial = Math.hypot(ndcX, ndcY);
          const coneLimit = activeScanInput ? 0.62 : 0.46;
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
