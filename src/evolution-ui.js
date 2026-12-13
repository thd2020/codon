// Etched Glass & Light optical UI for Codon's Living Codon Wheel & Evolution Trees.
// Pure DOM + inline procedural SVG (zero external libraries, zero backdrop-filter, zero work when closed).

import {
  SUBDOMAINS,
  SUBDOMAIN_MAP,
  EVOLUTION_NODES,
  EVOLUTION_NODE_MAP,
  FORMS,
  HONESTY_BADGES,
} from './evolution.js';

import {
  getNodeGlyph,
  getSubdomainGlyph,
  getFormGlyph,
  getHudGlyph,
  getHonestyGem,
  buildCellPortraitSvg,
} from './ui-glyphs.js';

const STYLE_ID = 'codon-evo-styles';

// Coordinates on a 900x520 SVG canvas for the 4-tier x 3-col Subdomain Tree layout.
const TREE_W = 900;
const TREE_H = 520;
const COL_PCT = [17.5, 50, 82.5];
const TIER_PCT = [13, 37.5, 62, 86.5];

// Coordinates on a 720x600 SVG canvas for the radial Living Codon Wheel overview.
const WHEEL_W = 720;
const WHEEL_H = 600;
const WHEEL_CX = 360;
const WHEEL_CY = 300;
const WHEEL_RADII = [104, 141, 178, 215];

const TAB_ORDER = ['wheel', ...SUBDOMAINS.map((s) => s.id)];

// Curated visual effect delta bars for all 48 evolution nodes (updated for 6-DOF ergonomic controls).
const NODE_DELTAS = Object.freeze({
  // Movement
  flagellar_bundle: [
    { label: 'Proton Burst', val: 'Shift', pct: 68, kind: 'feat' },
    { label: 'Evade Tumble', val: 'F', pct: 55, kind: 'feat' },
    { label: 'Unbraced Stators', val: 'slow', pct: 42, kind: 'neg' },
  ],
  motor_array: [
    { label: 'Swim Speed', val: '+22%', pct: 64, kind: 'pos' },
    { label: 'Turn Rate', val: '+25%', pct: 68, kind: 'pos' },
    { label: 'Detection', val: '+20%', pct: 48, kind: 'neg' },
  ],
  shape_program: [
    { label: 'Morph Forms', val: '1–4', pct: 88, kind: 'feat' },
    { label: 'Stance Trade-offs', val: 'active', pct: 45, kind: 'neg' },
  ],
  pili_grapple: [
    { label: 'Grapple Tether', val: 'G · 12 µm', pct: 76, kind: 'feat' },
    { label: 'Pull Force', val: '110 pN', pct: 68, kind: 'pos' },
    { label: 'ATP per Pull', val: 'spend', pct: 38, kind: 'neg' },
  ],
  reverse_flick: [
    { label: 'Tumble Cooldown', val: '−45%', pct: 78, kind: 'pos' },
    { label: 'Turn Agility', val: '+20%', pct: 58, kind: 'pos' },
    { label: 'Anti-Grab', val: '+15%', pct: 48, kind: 'pos' },
    { label: 'H⁺ Spike', val: 'brief', pct: 34, kind: 'neg' },
  ],
  kink_swimming: [
    { label: 'Swim Speed', val: '+20%', pct: 62, kind: 'pos' },
    { label: 'Turn Agility', val: '+25%', pct: 68, kind: 'pos' },
    { label: 'Drag & Burst H⁺', val: '−15%', pct: 52, kind: 'pos' },
    { label: 'Proteome Share', val: '9P', pct: 48, kind: 'neg' },
  ],
  gliding_motility: [
    { label: 'Stealth Radius', val: '−35%', pct: 74, kind: 'pos' },
    { label: 'Motor Efficiency', val: '+15%', pct: 52, kind: 'pos' },
    { label: 'Open-Water Sprint', val: 'modest', pct: 36, kind: 'neg' },
  ],
  gas_vesicles: [
    { label: 'Buoyancy Trim', val: '0-thrust', pct: 84, kind: 'feat' },
    { label: 'Magnetic Compass', val: 'vertical', pct: 70, kind: 'feat' },
    { label: 'Proteome Load', val: '10P', pct: 54, kind: 'neg' },
  ],

  // Membrane
  naked_jelly: [
    { label: 'Flexible Morph', val: 'enabled', pct: 74, kind: 'feat' },
    { label: 'Engulf / Action', val: 'R', pct: 66, kind: 'feat' },
    { label: 'Rigid Armour', val: '0%', pct: 56, kind: 'neg' },
  ],
  excess_membrane: [
    { label: 'Engulf Reach', val: '+35%', pct: 76, kind: 'pos' },
    { label: 'Growth & Repair', val: '+15%', pct: 52, kind: 'pos' },
    { label: 'Impact Armour', val: '−5%', pct: 28, kind: 'neg' },
  ],
  mscl_valves: [
    { label: 'Impact Shock', val: '+12%', pct: 48, kind: 'pos' },
    { label: 'Toxin & Osmotic', val: '+20%', pct: 60, kind: 'pos' },
    { label: 'Solute Venting', val: 'minor', pct: 30, kind: 'neg' },
  ],
  porin_enrichment: [
    { label: 'Glucose Uptake', val: '+65%', pct: 88, kind: 'pos' },
    { label: 'Phage Exposure', val: '+25%', pct: 56, kind: 'neg' },
  ],
  hopanoid_stiffener: [
    { label: 'Membrane Armour', val: '+30%', pct: 72, kind: 'pos' },
    { label: 'UV & Toxin Res', val: '+20%', pct: 58, kind: 'pos' },
    { label: 'Form Shift Time', val: '0.75 s', pct: 52, kind: 'neg' },
  ],
  o_antigen_remodel: [
    { label: 'Stealth Radius', val: '−35%', pct: 74, kind: 'pos' },
    { label: 'Phage Exposure', val: '−35%', pct: 74, kind: 'pos' },
    { label: 'Phage Defence', val: '+25%', pct: 62, kind: 'pos' },
    { label: 'Proteome Cost', val: '7P', pct: 38, kind: 'neg' },
  ],
  capsule_cloak: [
    { label: 'Phage Block', val: '+40%', pct: 80, kind: 'pos' },
    { label: 'Anti-Grab', val: '+35%', pct: 74, kind: 'pos' },
    { label: 'Armour', val: '+18%', pct: 52, kind: 'pos' },
    { label: 'Speed / Reach', val: '−8/−15%', pct: 44, kind: 'neg' },
  ],
  rebuild_wall: [
    { label: 'Braced Speed', val: '+20%', pct: 62, kind: 'pos' },
    { label: 'Wall Armour', val: '+42%', pct: 84, kind: 'pos' },
    { label: 'Locks Rod & No R', val: 'toggle', pct: 66, kind: 'neg' },
  ],

  // Organelles
  pts_glycolysis: [
    { label: 'Glucose Import', val: 'core', pct: 72, kind: 'feat' },
    { label: 'Cytosol ATP', val: 'steady', pct: 62, kind: 'pos' },
    { label: 'Needs Food', val: 'sugar', pct: 38, kind: 'neg' },
  ],
  respiration_chain: [
    { label: 'Aerobic ATP', val: 'high', pct: 82, kind: 'pos' },
    { label: 'H⁺ PMF Pump', val: 'active', pct: 76, kind: 'pos' },
    { label: 'Anoxic Stall', val: 'low O₂', pct: 50, kind: 'neg' },
  ],
  storage_granules: [
    { label: 'ATP & H⁺ Reserve', val: '+45%', pct: 82, kind: 'pos' },
    { label: 'Low-O₂ Endurance', val: '+20%', pct: 58, kind: 'pos' },
    { label: 'Viscous Drag', val: '+5%', pct: 28, kind: 'neg' },
  ],
  atp_synthase_gear: [
    { label: 'ATP Yield', val: '+25%', pct: 68, kind: 'pos' },
    { label: 'Low-O₂ Res', val: '+35%', pct: 76, kind: 'pos' },
    { label: 'Burst H⁺ Draw', val: '−15%', pct: 52, kind: 'pos' },
  ],
  proteorhodopsin: [
    { label: 'Daylight H⁺ Pump', val: '+0.55', pct: 64, kind: 'pos' },
    { label: 'Burst Cost', val: '−8%', pct: 38, kind: 'pos' },
    { label: 'Shade / Night', val: 'idle', pct: 46, kind: 'neg' },
  ],
  photolyase: [
    { label: 'Daylight Repair', val: '+30%', pct: 72, kind: 'pos' },
    { label: 'UV Buffer', val: '+15%', pct: 50, kind: 'pos' },
    { label: 'Darkness', val: 'paused', pct: 44, kind: 'neg' },
  ],
  thylakoid_centre: [
    { label: 'Solar H⁺ Flow', val: '+1.15', pct: 92, kind: 'pos' },
    { label: 'Jade Discs', val: 'visible', pct: 76, kind: 'feat' },
    { label: 'Proteome / Night', val: '12P', pct: 64, kind: 'neg' },
  ],
  carboxysome: [
    { label: 'Day Glucose', val: '+0.35/s', pct: 84, kind: 'pos' },
    { label: 'CO₂ Shells', val: 'visible', pct: 74, kind: 'feat' },
    { label: 'Autotroph Pace', val: 'slow', pct: 42, kind: 'neg' },
  ],

  // Weapons
  secreted_hydrolase: [
    { label: 'Enzyme Cloud', val: 'X · 18 dmg', pct: 52, kind: 'pos' },
    { label: 'Pulse Range', val: '4.5 µm', pct: 58, kind: 'feat' },
    { label: 'Public Good', val: 'shared', pct: 44, kind: 'neg' },
  ],
  tethered_hydrolase: [
    { label: 'Contact Strike', val: 'X · 24 dmg', pct: 64, kind: 'pos' },
    { label: 'Sugar Uptake', val: '+20%', pct: 58, kind: 'pos' },
    { label: 'Strike Bonus', val: '+15%', pct: 50, kind: 'pos' },
    { label: 'Short Reach', val: '2.8 µm', pct: 44, kind: 'neg' },
  ],
  t6ss_spear: [
    { label: 'Lance Impact', val: 'X · 42 dmg', pct: 88, kind: 'pos' },
    { label: 'Front Spear', val: '3.6 µm', pct: 62, kind: 'feat' },
    { label: 'Reload Cost', val: '7 ATP', pct: 52, kind: 'neg' },
  ],
  colicin_cloud: [
    { label: 'Toxin Plume', val: 'X · 30 dmg', pct: 72, kind: 'pos' },
    { label: 'Corrosive Area', val: '5.5 µm', pct: 70, kind: 'feat' },
    { label: 'Energy & Alert', val: '8 ATP', pct: 56, kind: 'neg' },
  ],
  vesicle_decoys: [
    { label: 'Hijacks Locks', val: 'X · lure', pct: 84, kind: 'feat' },
    { label: 'Decoy Radius', val: '6.5 µm', pct: 72, kind: 'feat' },
    { label: 'Direct Damage', val: '6 dmg', pct: 32, kind: 'neg' },
  ],
  tailocin_dart: [
    { label: 'Ballistic Dart', val: 'X · 34 dmg', pct: 78, kind: 'pos' },
    { label: 'Range & Stall', val: '11 µm', pct: 86, kind: 'feat' },
    { label: 'Aimed Shot', val: '8 ATP', pct: 50, kind: 'neg' },
  ],
  ros_burst: [
    { label: '360° Shockwave', val: 'X · 38 dmg', pct: 82, kind: 'pos' },
    { label: 'Repels Swarms', val: '6.2 µm', pct: 76, kind: 'feat' },
    { label: 'Heavy H⁺ Drain', val: '12 PMF', pct: 68, kind: 'neg' },
  ],
  flagellar_harpoon: [
    { label: 'Harpoon Strike', val: 'X · 44 dmg', pct: 92, kind: 'pos' },
    { label: 'Reel & Skewer', val: '16 µm', pct: 94, kind: 'feat' },
    { label: 'Proteome Load', val: '11P', pct: 60, kind: 'neg' },
  ],

  // Senses
  chemoreceptor_array: [
    { label: 'Temporal Memory', val: '~4 s', pct: 66, kind: 'feat' },
    { label: 'Sugar Sensing', val: 'core', pct: 60, kind: 'pos' },
    { label: 'Narrow Band', val: 'basic', pct: 38, kind: 'neg' },
  ],
  nutrient_noses: [
    { label: 'Sense Radius', val: '2.0×', pct: 86, kind: 'pos' },
    { label: 'Food & eDNA', val: 'plumes', pct: 74, kind: 'feat' },
    { label: 'Polar Raft Area', val: '6P', pct: 34, kind: 'neg' },
  ],
  redox_o2_sense: [
    { label: 'O₂ Aerotaxis', val: 'live', pct: 78, kind: 'feat' },
    { label: 'Anoxia Bounds', val: 'clear', pct: 72, kind: 'feat' },
    { label: 'Proteome', val: '5P', pct: 28, kind: 'neg' },
  ],
  uv_thermosense: [
    { label: 'UV Dodge', val: '+10%', pct: 46, kind: 'pos' },
    { label: 'Shade Refuges', val: 'marked', pct: 74, kind: 'feat' },
    { label: 'No Direct Block', val: 'alert', pct: 42, kind: 'neg' },
  ],
  e_dna_resonance: [
    { label: 'DNA Yield', val: '+50%', pct: 86, kind: 'pos' },
    { label: 'Sense / Scan', val: '+35/+15%', pct: 70, kind: 'pos' },
    { label: 'Proteome', val: '7P', pct: 38, kind: 'neg' },
  ],
  predator_chatter: [
    { label: 'Scan Range', val: '+35%', pct: 76, kind: 'pos' },
    { label: 'Scan Speed', val: '+30%', pct: 72, kind: 'pos' },
    { label: 'Telegraphs', val: 'clear', pct: 68, kind: 'feat' },
  ],
  spherical_microlens: [
    { label: 'Sphere Photo', val: '+50%', pct: 84, kind: 'pos' },
    { label: 'Scan Speed', val: '+65%', pct: 90, kind: 'pos' },
    { label: 'Scan Range', val: '+55%', pct: 84, kind: 'pos' },
    { label: 'Out of Sphere', val: '+25%', pct: 42, kind: 'neg' },
  ],
  quorum_lux: [
    { label: 'Nocturnal Glow', val: 'lux', pct: 90, kind: 'feat' },
    { label: 'Kin & Lure', val: 'active', pct: 76, kind: 'pos' },
    { label: 'Predator Sight', val: '+20%', pct: 50, kind: 'neg' },
  ],

  // Defence
  endocytic_sip: [
    { label: 'Engulf Clumps', val: 'R', pct: 72, kind: 'feat' },
    { label: 'Abiotic Food', val: 'enabled', pct: 64, kind: 'pos' },
    { label: 'No Live Prey', val: 'clumps', pct: 46, kind: 'neg' },
  ],
  whole_cell_swallow: [
    { label: 'Live Swallow', val: 'R', pct: 88, kind: 'feat' },
    { label: 'Digest Harvest', val: 'biomass', pct: 76, kind: 'pos' },
    { label: 'Off With Wall', val: 'un-walled', pct: 54, kind: 'neg' },
  ],
  restriction_mod: [
    { label: 'Phage Defence', val: '+35%', pct: 76, kind: 'pos' },
    { label: 'Toxin Defence', val: '+35%', pct: 76, kind: 'pos' },
    { label: 'Phage Exposure', val: '−25%', pct: 64, kind: 'pos' },
    { label: 'Raw eDNA Cleave', val: '−10%', pct: 34, kind: 'neg' },
  ],
  carotenoid_shield: [
    { label: 'Midday UV Block', val: '+75%', pct: 92, kind: 'pos' },
    { label: 'Amber Shimmer', val: 'visible', pct: 68, kind: 'feat' },
    { label: 'Visibility', val: '+15%', pct: 42, kind: 'neg' },
  ],
  dissect_sequence: [
    { label: 'Dissect Choice', val: '2.5× DNA', pct: 90, kind: 'pos' },
    { label: 'Passive DNA', val: '+20%', pct: 60, kind: 'pos' },
    { label: 'Calorie Trade', val: 'no sugar', pct: 48, kind: 'neg' },
  ],
  crispr_memory: [
    { label: 'Base Phage Def', val: '+20%', pct: 56, kind: 'pos' },
    { label: 'Adaptive Immunity', val: 'up to +70%', pct: 92, kind: 'pos' },
    { label: 'First Contact', val: 'survive', pct: 42, kind: 'neg' },
  ],
  ribosome_fleet: [
    { label: 'Proteome Cap', val: '100→135', pct: 92, kind: 'pos' },
    { label: 'Repair Rate', val: '+40%', pct: 80, kind: 'pos' },
    { label: 'Biomass Growth', val: '+35%', pct: 76, kind: 'pos' },
  ],
  keep_symbiont: [
    { label: 'Keep Partner', val: 'up to 3', pct: 94, kind: 'feat' },
    { label: 'Passive Energy', val: 'O₂ & H⁺', pct: 86, kind: 'pos' },
    { label: 'Capture Limit', val: 'un-walled', pct: 50, kind: 'neg' },
  ],
});

// Outer RNA nucleotide quadrants & codon ticks for the Living Codon Wheel (harmonized optical palette).
const RNA_QUADRANTS = Object.freeze([
  { base: 'A', color: '#6ad4bc', startDeg: -86, endDeg: -4, labelDeg: -45, codons: ['AUG', 'AAC', 'AGG'] },
  { base: 'U', color: '#e5ba62', startDeg: 4, endDeg: 86, labelDeg: 45, codons: ['UGG', 'UUC', 'UAC'] },
  { base: 'G', color: '#72cfe3', startDeg: 94, endDeg: 176, labelDeg: 135, codons: ['GCA', 'GGU', 'GAU'] },
  { base: 'C', color: '#b394e6', startDeg: 184, endDeg: 266, labelDeg: 225, codons: ['CAG', 'CUC', 'CGA'] },
]);

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function pct(val) {
  return `${Math.round(val * 100)}%`;
}

function mulLabel(val) {
  return `${val.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}×`;
}

function embedSvg(svgStr, x, y) {
  return svgStr.replace('<svg ', `<svg x="${x.toFixed(1)}" y="${y.toFixed(1)}" `);
}

function polarToXY(cx, cy, r, deg) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + Math.cos(rad) * r, y: cy + Math.sin(rad) * r };
}

function arcPath(cx, cy, r, startDeg, endDeg) {
  const p1 = polarToXY(cx, cy, r, startDeg);
  const p2 = polarToXY(cx, cy, r, endDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
}

// Player-facing optical honesty label (strips internal meta phrases like "Codon staging").
function displayHonestyLabel(node, badge) {
  if (node.honesty === 'Codon staging') return 'Scaled';
  if (node.honesty === 'Codon invention') {
    if (node.honestySub && /^road not taken/i.test(node.honestySub)) return 'Road not taken';
    return 'Invention';
  }
  return badge?.label || 'Established';
}

// Hide dev placeholder date stamps ("age unknown", "invented") while keeping meaningful deep-time stamps.
function visibleDateStamp(stamp) {
  const s = String(stamp || '').trim();
  if (!s) return '';
  if (/^(age unknown|invented)$/i.test(s)) return '';
  return s.replace(/;\s*age unknown/i, '').trim();
}

function injectStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = /* css */ `
.evo-overlay {
  --e-ink: var(--ink, #e6f0ee);
  --e-dim: var(--ink-dim, #9ab2b6);
  --e-quiet: var(--ink-quiet, #6b838a);
  --e-line: var(--hairline, rgba(214, 236, 232, 0.16));
  --e-line-hi: var(--hairline-hi, rgba(214, 236, 232, 0.48));
  --e-plate: var(--plate, rgba(6, 13, 19, 0.90));
  --e-plate-deep: color-mix(in srgb, var(--plate, rgba(6, 13, 19, 0.90)) 94%, #02060a);
  --e-atp: var(--accent-atp, #6ad4bc);
  --e-dna: var(--accent-dna, #e5ba62);
  --e-pmf: var(--accent-pmf, #b394e6);
  --e-danger: var(--accent-danger, #e06c75);
  --e-cyan: var(--accent-cyan, #72cfe3);
  --e-font: var(--font, "Avenir Next", "Helvetica Neue", Inter, "DejaVu Sans", sans-serif);
  --e-serif: var(--serif, "Iowan Old Style", Georgia, "Times New Roman", serif);
  --e-mono: var(--mono, ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace);
  --e-ease: cubic-bezier(0.22, 1, 0.36, 1);

  position: fixed;
  inset: 0;
  z-index: 70;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  background: var(--plate-veil, rgba(4, 9, 14, 0.74));
  color: var(--e-ink);
  font-family: var(--e-font);
  font-weight: 400;
  user-select: none;
}

.evo-overlay.is-open { display: flex; }

.evo-shell {
  width: min(1220px, 100%);
  height: min(748px, 100%);
  display: flex;
  flex-direction: column;
  background: var(--e-plate);
  border: 1px solid var(--e-line);
  border-radius: 2px;
  overflow: hidden;
}

/* --- Single 44px Hairline Header Bar --- */
.evo-topbar {
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 0 16px;
  border-bottom: 1px solid var(--e-line);
  background: var(--e-plate-deep);
  flex: none;
}

.evo-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.evo-kicker {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--e-ink);
}

.evo-dot-sep {
  color: var(--e-quiet);
  font-size: 11px;
}

.evo-gen-meta {
  font-family: var(--e-mono);
  font-size: 11px;
  font-weight: 400;
  color: var(--e-dim);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.evo-sym-dots {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: 4px;
}

.evo-sym-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--e-atp);
}

.evo-meters {
  display: flex;
  align-items: center;
  gap: 14px;
}

.evo-inline-stat {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--e-mono);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: var(--e-ink);
}

.evo-inline-stat em {
  font-style: normal;
  font-family: var(--e-font);
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--e-quiet);
}

.evo-inline-stat--dna {
  color: var(--e-dna);
}

.evo-inline-stat--prot {
  color: var(--e-dim);
}

.evo-inline-stat--prot.is-over {
  color: var(--e-danger);
}

.evo-prot-track {
  width: 34px;
  height: 2px;
  background: var(--e-line);
  overflow: hidden;
  display: inline-block;
}

.evo-prot-track i {
  display: block;
  height: 100%;
  background: var(--e-pmf);
}

.evo-inline-stat--prot.is-over .evo-prot-track i {
  background: var(--e-danger);
}

.evo-vdiv {
  width: 1px;
  height: 14px;
  background: var(--e-line);
}

.evo-divide-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border-radius: 2px;
  border: 1px solid var(--e-atp);
  background: rgba(106, 212, 188, 0.12);
  color: var(--e-atp);
  font: 500 11px/1 var(--e-font);
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: background 0.18s var(--e-ease), color 0.18s var(--e-ease);
}

.evo-divide-btn:hover {
  background: rgba(106, 212, 188, 0.22);
  color: var(--e-ink);
}

.evo-close-btn {
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 2px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--e-dim);
  font: 300 19px/1 var(--e-font);
  cursor: pointer;
  transition: color 0.16s var(--e-ease), border-color 0.16s var(--e-ease);
}

.evo-close-btn:hover {
  color: var(--e-ink);
  border-color: var(--e-line);
}

/* --- Slim Hairline Underline Tabs (32px) --- */
.evo-tabs {
  height: 32px;
  display: flex;
  align-items: stretch;
  gap: 2px;
  padding: 0 14px;
  border-bottom: 1px solid var(--e-line);
  background: rgba(5, 11, 17, 0.85);
  overflow-x: auto;
  scrollbar-width: none;
  flex: none;
}

.evo-tabs::-webkit-scrollbar { display: none; }

.evo-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border: none;
  border-bottom: 1.5px solid transparent;
  background: transparent;
  color: var(--e-quiet);
  font: 400 11.5px/1 var(--e-font);
  letter-spacing: 0.03em;
  cursor: pointer;
  white-space: nowrap;
  transition: color 0.16s var(--e-ease), border-color 0.16s var(--e-ease);
}

.evo-tab .ui-glyph {
  display: block;
  flex: none;
  opacity: 0.62;
  transition: opacity 0.16s var(--e-ease);
}

.evo-tab:hover {
  color: var(--e-dim);
}

.evo-tab:hover .ui-glyph,
.evo-tab.is-active .ui-glyph {
  opacity: 0.96;
}

.evo-tab.is-active {
  color: var(--e-ink);
  font-weight: 500;
  border-bottom-color: var(--tab-c, var(--e-atp));
}

.evo-tab-count {
  font-family: var(--e-mono);
  font-size: 10px;
  color: var(--e-quiet);
  font-variant-numeric: tabular-nums;
}

.evo-tab.is-active .evo-tab-count {
  color: var(--tab-c, var(--e-atp));
}

/* --- Split Body: Sculptural Stage + Slim 286px Inspector --- */
.evo-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 286px;
  flex: 1 1 auto;
  min-height: 0;
}

.evo-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  padding: 8px 16px 8px;
  background: radial-gradient(circle at 50% 48%, rgba(16, 36, 46, 0.34), rgba(4, 10, 15, 0.92) 74%);
  overflow: hidden;
}

.evo-canvas-wrap {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
}

/* --- Docked Slim Form / Wall / Weapon Hairline Bar (Wheel & Tree Footer) --- */
.evo-dock-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 24px;
  padding-top: 6px;
  margin-top: 4px;
  border-top: 1px solid rgba(214, 236, 232, 0.08);
  flex: none;
  overflow-x: auto;
  scrollbar-width: none;
}

.evo-dock-bar::-webkit-scrollbar { display: none; }

.evo-dock-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: nowrap;
}

.evo-dock-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.evo-dock-lbl {
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--e-quiet);
  margin-right: 3px;
}

.evo-dock-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 6px;
  border-radius: 2px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--e-dim);
  font: 400 10.5px/1 var(--e-font);
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.15s var(--e-ease), color 0.15s var(--e-ease), background 0.15s var(--e-ease);
}

.evo-dock-btn .ui-glyph {
  display: block;
  flex: none;
}

.evo-dock-btn:hover:not(:disabled) {
  color: var(--e-ink);
  border-color: var(--e-line);
}

.evo-dock-btn.is-active {
  color: var(--e-ink);
  border-color: var(--e-atp);
  background: rgba(106, 212, 188, 0.10);
}

.evo-dock-btn--weapon.is-active {
  color: var(--e-ink);
  border-color: var(--e-danger);
  background: rgba(224, 108, 117, 0.12);
}

.evo-dock-btn.is-wall-on {
  color: var(--e-ink);
  border-color: var(--e-pmf);
  background: rgba(179, 148, 230, 0.14);
}

.evo-dock-btn:disabled {
  opacity: 0.34;
  cursor: not-allowed;
}

.evo-dock-key {
  font-family: var(--e-mono);
  font-size: 9.5px;
  color: var(--e-quiet);
}

.evo-dock-btn.is-active .evo-dock-key {
  color: var(--e-atp);
}

.evo-wheel-legend {
  display: inline-flex;
  align-items: center;
  gap: 11px;
  margin-left: auto;
  font-size: 10px;
  color: var(--e-quiet);
  white-space: nowrap;
}

.evo-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.evo-legend-swatch {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  box-sizing: border-box;
}

/* --- Subdomain Tree: Etched Medallions + Hairline Branches --- */
.evo-tree-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 1;
}

.evo-edge {
  fill: none;
  stroke: rgba(214, 236, 232, 0.14);
  stroke-width: 1.2;
  stroke-dasharray: 3 5;
  vector-effect: non-scaling-stroke;
}

.evo-edge.is-met {
  stroke: rgba(214, 236, 232, 0.30);
  stroke-width: 1.4;
  stroke-dasharray: none;
}

.evo-edge.is-ready-flow {
  stroke: var(--e-atp);
  stroke-width: 1.65;
  stroke-dasharray: 7 9;
  opacity: 0.88;
  animation: evoEdgeFlow 1.8s linear infinite;
}

.evo-edge.is-both {
  stroke: var(--sub-c, var(--e-atp));
  stroke-width: 1.75;
  stroke-dasharray: none;
  opacity: 0.86;
}

@keyframes evoEdgeFlow {
  from { stroke-dashoffset: 32; }
  to { stroke-dashoffset: 0; }
}

.evo-medallion-slot {
  position: absolute;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--e-ink);
  cursor: pointer;
  z-index: 2;
  outline: none;
}

.evo-medallion-slot:focus-visible .evo-medallion-disc {
  outline: 1px solid var(--e-ink);
  outline-offset: 4px;
}

.evo-medallion-disc {
  position: relative;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: rgba(7, 15, 22, 0.92);
  border: 1.25px solid var(--e-line);
  transition: transform 0.18s var(--e-ease), border-color 0.18s var(--e-ease), background 0.18s var(--e-ease);
}

.evo-medallion-slot.is-keystone .evo-medallion-disc {
  width: 76px;
  height: 76px;
  border-radius: 0;
  border: none;
  background: transparent;
}

.evo-hex-frame {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.evo-medallion-art {
  position: relative;
  z-index: 2;
  display: grid;
  place-items: center;
  transition: transform 0.18s var(--e-ease), opacity 0.18s var(--e-ease);
}

.evo-medallion-slot:hover .evo-medallion-disc {
  transform: scale(1.04);
}

.evo-medallion-slot:not(.is-keystone).is-locked .evo-medallion-disc {
  border-style: dashed;
  border-color: rgba(214, 236, 232, 0.15);
  background: rgba(6, 13, 19, 0.86);
}

.evo-medallion-slot.is-locked .evo-medallion-art {
  filter: grayscale(1) brightness(0.75);
  opacity: 0.36;
}

.evo-medallion-slot:not(.is-keystone).is-insufficient .evo-medallion-disc {
  border-color: rgba(214, 236, 232, 0.24);
}

.evo-medallion-slot.is-insufficient .evo-medallion-art {
  opacity: 0.72;
}

.evo-medallion-slot:not(.is-keystone).is-ready .evo-medallion-disc {
  border-color: var(--e-atp);
  background: rgba(14, 34, 38, 0.92);
}

.evo-medallion-slot:not(.is-keystone).is-unlocked .evo-medallion-disc {
  border-color: var(--sub-c, var(--e-atp));
  background: color-mix(in srgb, var(--sub-c, #6ad4bc) 12%, rgba(7, 15, 22, 0.94));
}

.evo-medallion-slot:not(.is-keystone).is-selected .evo-medallion-disc {
  border-color: var(--e-ink);
  box-shadow: 0 0 0 3px var(--e-plate), 0 0 0 4.2px var(--e-line-hi);
}

.evo-ring-overlay {
  position: absolute;
  inset: -6px;
  width: calc(100% + 12px);
  height: calc(100% + 12px);
  pointer-events: none;
  z-index: 3;
}

.evo-medallion-cap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  max-width: 146px;
  pointer-events: none;
}

.evo-medallion-name {
  font-size: 11px;
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: 0.01em;
  color: var(--e-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 146px;
}

.evo-medallion-slot.is-locked .evo-medallion-name {
  color: var(--e-quiet);
  font-weight: 400;
}

.evo-medallion-cost {
  min-height: 13px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: var(--e-mono);
  font-size: 10px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  color: var(--e-dim);
}

.evo-medallion-slot.is-ready .evo-medallion-cost {
  color: var(--e-atp);
}

.evo-medallion-slot.is-observed:not(.is-unlocked) .evo-medallion-cost {
  color: var(--e-dna);
}

.evo-medallion-slot.is-unlocked .evo-medallion-cost {
  color: var(--sub-c, var(--e-atp));
}

.evo-cost-strike {
  text-decoration: line-through;
  opacity: 0.5;
  margin-right: 2px;
}

/* --- Living Codon Wheel View --- */
.evo-wheel-wrap {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.evo-wheel-svg {
  width: 100%;
  height: 100%;
  max-width: 710px;
  max-height: 595px;
}

.evo-wheel-svg svg {
  pointer-events: none;
}

.evo-wheel-sector {
  cursor: pointer;
}

.evo-wheel-sector:hover .evo-wheel-sector-ring {
  stroke: var(--e-line-hi);
}

.evo-wheel-node {
  cursor: pointer;
}

.evo-wheel-node:hover .evo-wheel-node-rim {
  stroke: var(--e-ink);
}

/* --- Slim Optical Focus Drawer (286px) --- */
.evo-inspector {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 14px 10px;
  border-left: 1px solid var(--e-line);
  background: var(--e-plate-deep);
  overflow-y: auto;
  min-height: 0;
}

.evo-insp-main {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.evo-hero-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 86px;
  padding: 8px 10px;
  border-radius: 2px;
  background: radial-gradient(circle at 50% 48%, color-mix(in srgb, var(--sub-c, #6ad4bc) 10%, #061018), rgba(4, 10, 15, 0.96) 78%);
  border: 1px solid var(--e-line);
}

.evo-hero-meta-top {
  position: absolute;
  top: 7px;
  left: 8px;
  right: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.evo-hero-tier {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: var(--e-mono);
  font-size: 9.5px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--sub-c, var(--e-atp));
}

.evo-honesty-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px 2px 5px;
  border-radius: 2px;
  background: rgba(6, 13, 19, 0.85);
  border: 1px solid var(--e-line);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.03em;
  color: var(--e-dim);
  cursor: help;
}

.evo-hero-ring {
  width: 60px;
  height: 60px;
  margin-top: 12px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: rgba(6, 13, 19, 0.92);
  border: 1px solid color-mix(in srgb, var(--sub-c, #6ad4bc) 54%, var(--e-line));
}

.evo-hero-obs-tag {
  position: absolute;
  bottom: 5px;
  right: 8px;
  font-family: var(--e-mono);
  font-size: 9.5px;
  font-weight: 500;
  color: var(--e-dna);
}

.evo-insp-name {
  margin: 0;
  font-size: 15.5px;
  font-weight: 500;
  line-height: 1.24;
  letter-spacing: 0.01em;
  color: var(--e-ink);
}

/* Visual Effect Delta Hairline Bars */
.evo-deltas {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.evo-delta-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 56px auto;
  align-items: center;
  gap: 8px;
  font-size: 11px;
}

.evo-delta-lbl {
  color: var(--e-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.evo-delta-track {
  height: 2px;
  border-radius: 1px;
  background: var(--e-line);
  overflow: hidden;
}

.evo-delta-fill {
  height: 100%;
  border-radius: 1px;
}

.evo-delta-row--pos .evo-delta-fill { background: var(--e-atp); }
.evo-delta-row--pos .evo-delta-val  { color: var(--e-atp); }
.evo-delta-row--neg .evo-delta-fill { background: var(--e-dna); }
.evo-delta-row--neg .evo-delta-val  { color: var(--e-dna); }
.evo-delta-row--feat .evo-delta-fill { background: var(--e-cyan); }
.evo-delta-row--feat .evo-delta-val  { color: var(--e-cyan); }

.evo-delta-val {
  font-family: var(--e-mono);
  font-size: 10.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  text-align: right;
  min-width: 48px;
}

/* Collapsible Biology Notes */
.evo-details {
  border-radius: 2px;
  border: 1px solid var(--e-line);
  background: rgba(6, 13, 19, 0.55);
  overflow: hidden;
}

.evo-details summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 9px;
  font-size: 11px;
  font-weight: 500;
  color: var(--e-dim);
  cursor: pointer;
  list-style: none;
  transition: color 0.15s var(--e-ease);
}

.evo-details summary:hover { color: var(--e-ink); }
.evo-details summary::-webkit-details-marker { display: none; }

.evo-details-summary-l {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.evo-details-stamp {
  font-family: var(--e-mono);
  font-size: 9.5px;
  color: var(--e-quiet);
}

.evo-details-body {
  padding: 7px 9px 8px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 11px;
  line-height: 1.48;
  color: var(--e-dim);
  border-top: 1px solid var(--e-line);
}

.evo-details-body p { margin: 0; }
.evo-details-sub { font-family: var(--e-serif); font-style: italic; color: var(--e-pmf); font-size: 11px; }
.evo-details-trade { color: var(--e-dna); }

/* DNA Cost + Segmented Proteome Hairline Panel */
.evo-cost-panel {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 7px 9px;
  border-radius: 2px;
  background: rgba(6, 13, 19, 0.65);
  border: 1px solid var(--e-line);
}

.evo-cost-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.evo-cost-left {
  color: var(--e-quiet);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  font-size: 9.5px;
  font-weight: 500;
}

.evo-cost-num {
  font-family: var(--e-mono);
  font-weight: 500;
  color: var(--e-dna);
}

.evo-cost-num.is-installed { color: var(--e-atp); }
.evo-cost-prot { font-family: var(--e-mono); color: var(--e-dim); font-size: 10.5px; }

.evo-seg-bar {
  position: relative;
  height: 3px;
  border-radius: 1px;
  background: var(--e-line);
  overflow: hidden;
  display: flex;
}

.evo-seg-cur { height: 100%; background: var(--e-pmf); }
.evo-seg-add { height: 100%; background: var(--e-cyan); }
.evo-seg-add.is-over { background: var(--e-danger); }
.evo-seg-add.is-cap { background: var(--e-atp); }

/* Prerequisite Hairline Chips */
.evo-prereqs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.evo-prereq-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 7px 3px 5px;
  border-radius: 2px;
  border: 1px solid var(--e-line);
  background: transparent;
  color: var(--e-dim);
  font: 400 10.5px/1 var(--e-font);
  cursor: pointer;
  transition: border-color 0.15s var(--e-ease), color 0.15s var(--e-ease);
}

.evo-prereq-chip:hover {
  border-color: var(--e-line-hi);
  color: var(--e-ink);
}

.evo-prereq-chip.is-met {
  border-color: rgba(106, 212, 188, 0.42);
  color: var(--e-atp);
}

/* Sharp 2px Optical Action Buttons */
.evo-action-stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.evo-primary-btn {
  width: 100%;
  padding: 8px 11px;
  border-radius: 2px;
  border: 1px solid var(--e-atp);
  background: rgba(106, 212, 188, 0.14);
  color: var(--e-ink);
  font: 500 11.5px/1.1 var(--e-font);
  letter-spacing: 0.05em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background 0.16s var(--e-ease), border-color 0.16s var(--e-ease);
}

.evo-primary-btn:hover:not(:disabled) {
  background: rgba(106, 212, 188, 0.24);
}

.evo-primary-btn:disabled {
  background: transparent;
  color: var(--e-quiet);
  border-color: var(--e-line);
  cursor: not-allowed;
}

.evo-secondary-btn {
  width: 100%;
  padding: 7px 10px;
  border-radius: 2px;
  border: 1px solid var(--e-line);
  background: transparent;
  color: var(--e-dim);
  font: 500 11px/1.1 var(--e-font);
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: border-color 0.16s var(--e-ease), color 0.16s var(--e-ease), background 0.16s var(--e-ease);
}

.evo-secondary-btn:hover {
  border-color: var(--e-line-hi);
  color: var(--e-ink);
  background: rgba(214, 236, 232, 0.05);
}

.evo-secondary-btn.is-active {
  border-color: var(--e-pmf);
  background: rgba(179, 148, 230, 0.16);
  color: var(--e-ink);
}

/* Sleek 1-Line Tabular Metrics Readout */
.evo-metrics-line {
  padding-top: 8px;
  border-top: 1px solid var(--e-line);
  font-family: var(--e-mono);
  font-size: 10px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.03em;
  color: var(--e-dim);
  text-align: center;
  white-space: nowrap;
}

.evo-metrics-line strong {
  font-weight: 500;
  color: var(--e-ink);
}

.evo-metrics-line i {
  font-style: normal;
  color: var(--e-quiet);
  margin: 0 3px;
}

@media (max-width: 960px), (max-height: 620px) {
  .evo-overlay { padding: 8px; }
  .evo-topbar { padding: 0 10px; gap: 8px; }
  .evo-tabs { padding: 0 8px; }
  .evo-body {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto;
    overflow-y: auto;
  }
  .evo-stage { min-height: 310px; padding: 8px 10px; overflow: visible; }
  .evo-canvas-wrap { min-height: 280px; }
  .evo-canvas-wrap--tree { min-height: 360px; }
  .evo-wheel-svg { max-height: 310px; }
  .evo-medallion-disc { width: 54px; height: 54px; }
  .evo-medallion-slot.is-keystone .evo-medallion-disc { width: 64px; height: 64px; }
  .evo-inspector {
    border-left: none;
    border-top: 1px solid var(--e-line);
    overflow-y: visible;
  }
}
`;
  document.head.appendChild(style);
}

export class EvolutionUI {
  constructor(evolution, { container = null, onToggle = null, onAction = null, audio = null, bindKeys = true, bindEsc = true } = {}) {
    this.evolution = evolution;
    this.onToggle = onToggle;
    this.onAction = onAction;
    this.audio = audio;
    this.bindEsc = bindKeys !== false && bindEsc !== false;

    this.visible = false;
    this.activeTab = 'wheel'; // 'wheel' | subdomain id
    this.selectedNodeId = 'motor_array';
    this._unsubs = [];
    this._disposed = false;
    this._lastNodeClickId = null;
    this._lastNodeClickAt = 0;

    if (typeof document === 'undefined') {
      this.root = null;
      return;
    }

    injectStyles();

    this.root = document.createElement('div');
    this.root.className = 'evo-overlay';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Codon Genome and Evolution Trees');

    this._onBackdropClick = (e) => {
      if (e.target === this.root) this.close();
    };
    this._onRootClick = (e) => this._handleClick(e);
    this._onRootDblClick = (e) => this._handleDblClick(e);
    this._onKeyDown = (e) => this._handleKeyDown(e);

    this.root.addEventListener('click', this._onBackdropClick);
    this.root.addEventListener('click', this._onRootClick);
    this.root.addEventListener('dblclick', this._onRootDblClick);
    window.addEventListener('keydown', this._onKeyDown);

    const mount = container || document.body;
    mount.appendChild(this.root);

    // Subscribe to EvolutionSystem discrete updates; zero work while closed.
    const refreshIfOpen = () => {
      if (this.visible) this.render();
    };
    for (const ev of ['unlock', 'dna', 'biomass', 'divide', 'form', 'wall', 'weapon', 'knowledge', 'symbiont', 'crispr']) {
      this._unsubs.push(this.evolution.on(ev, refreshIfOpen));
    }
  }

  setAudio(audio) {
    this.audio = audio || null;
  }

  isOpen() {
    return this.visible;
  }

  open(tab = null) {
    if (this._disposed || !this.root) return;
    if (tab && (tab === 'wheel' || SUBDOMAIN_MAP[tab])) {
      this.activeTab = tab;
      if (tab !== 'wheel') {
        const cur = EVOLUTION_NODE_MAP[this.selectedNodeId];
        if (!cur || cur.subdomain !== tab) {
          this._selectBestNodeInSubdomain(tab);
        }
      }
    }
    const changed = !this.visible;
    this.visible = true;
    this.root.classList.add('is-open');
    if (typeof document !== 'undefined' && document.activeElement && !this.root.contains(document.activeElement)) {
      document.activeElement.blur?.();
    }
    this.render();
    if (changed) {
      this.audio?.playUiTick?.('open');
      if (typeof this.onToggle === 'function') this.onToggle(true);
    }
  }

  close() {
    if (this._disposed || !this.root || !this.visible) return;
    this.visible = false;
    this.root.classList.remove('is-open');
    this.audio?.playUiTick?.('close');
    if (typeof this.onToggle === 'function') {
      this.onToggle(false);
    }
  }

  toggle() {
    if (this.visible) this.close();
    else this.open();
    return this.visible;
  }

  selectTab(tabId) {
    if (tabId !== 'wheel' && !SUBDOMAIN_MAP[tabId]) return;
    const changed = this.activeTab !== tabId;
    this.activeTab = tabId;
    if (tabId !== 'wheel') {
      const cur = EVOLUTION_NODE_MAP[this.selectedNodeId];
      if (!cur || cur.subdomain !== tabId) {
        this._selectBestNodeInSubdomain(tabId);
      }
    }
    if (changed) this.audio?.playUiTick?.('select');
    if (this.visible) this.render();
  }

  selectNode(nodeId) {
    const node = EVOLUTION_NODE_MAP[nodeId];
    if (!node) return;
    const changed = this.selectedNodeId !== nodeId;
    this.selectedNodeId = nodeId;
    if (this.activeTab !== 'wheel' && this.activeTab !== node.subdomain) {
      this.activeTab = node.subdomain;
    }
    if (changed) this.audio?.playUiTick?.('select');
    if (this.visible) this.render();
  }

  _selectBestNodeInSubdomain(subdomainId) {
    const nodes = this.evolution.getNodesBySubdomain(subdomainId);
    const ready = nodes.find((n) => this.evolution.canUnlock(n.id));
    if (ready) {
      this.selectedNodeId = ready.id;
      return;
    }
    const available = nodes.find((n) => !this.evolution.isUnlocked(n.id) && this.evolution.hasPrerequisites(n.id));
    if (available) {
      this.selectedNodeId = available.id;
      return;
    }
    if (nodes[0]) this.selectedNodeId = nodes[0].id;
  }

  _tryExpressNode(id) {
    if (this.evolution.unlock(id)) {
      this.audio?.playEvolve?.();
      this.onAction?.('unlock', { nodeId: id });
      return true;
    }
    return false;
  }

  _handleKeyDown(e) {
    if (!this.visible) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'Escape' && this.bindEsc) {
      e.preventDefault();
      e.stopPropagation();
      this.close();
      return;
    }

    if (e.key === '[' || e.key === ']') {
      e.preventDefault();
      const idx = TAB_ORDER.indexOf(this.activeTab);
      const step = e.key === ']' ? 1 : -1;
      const next = TAB_ORDER[(idx + step + TAB_ORDER.length) % TAB_ORDER.length];
      this.selectTab(next);
      return;
    }

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      this._navigateArrow(e.key);
      return;
    }

    if (e.key === 'Enter') {
      const inModal = Boolean(this.root && this.root.contains(e.target));
      // Allow native clicks ONLY when the user specifically focused a non-medallion button INSIDE the modal
      if (tag === 'BUTTON' && inModal && !e.target.dataset.node) return;
      if (!inModal && typeof e.target?.blur === 'function') {
        e.target.blur();
      }
      e.preventDefault();
      e.stopPropagation();
      const node = EVOLUTION_NODE_MAP[this.selectedNodeId];
      if (!node) return;
      if (this.evolution.canUnlock(node.id)) {
        this._tryExpressNode(node.id);
      } else if (this.evolution.isUnlocked(node.id)) {
        if (node.id === 'rebuild_wall') {
          const next = this.evolution.toggleWall();
          this.audio?.playFormShift?.();
          this.onAction?.('wall', { wallActive: next });
        } else if (node.weaponId && this.evolution.state.equippedWeapon !== node.weaponId) {
          if (this.evolution.equipWeapon(node.weaponId)) {
            this.audio?.playUiTick?.('select');
            this.onAction?.('weapon', { weaponId: node.weaponId });
          }
        }
      }
    }
  }

  _navigateArrow(key) {
    if (this.activeTab === 'wheel') {
      const idx = EVOLUTION_NODES.findIndex((n) => n.id === this.selectedNodeId);
      const step = (key === 'ArrowRight' || key === 'ArrowDown') ? 1 : -1;
      const next = EVOLUTION_NODES[(idx < 0 ? 0 : idx + step + EVOLUTION_NODES.length) % EVOLUTION_NODES.length];
      if (next) this.selectNode(next.id);
      return;
    }

    const nodes = this.evolution.getNodesBySubdomain(this.activeTab);
    if (!nodes.length) return;
    const cur = nodes.find((n) => n.id === this.selectedNodeId) || nodes[0];
    const dxWant = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
    const dyWant = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0;

    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.id === cur.id) continue;
      const dx = n.col - cur.col;
      const dy = n.tier - cur.tier;
      if (dxWant !== 0 && Math.sign(dx) !== dxWant) continue;
      if (dyWant !== 0 && Math.sign(dy) !== dyWant) continue;
      const primary = dxWant !== 0 ? Math.abs(dx) : Math.abs(dy);
      const ortho = dxWant !== 0 ? Math.abs(dy) : Math.abs(dx);
      const score = primary * 2.2 + ortho * 3.5;
      if (score < bestScore) {
        bestScore = score;
        best = n;
      }
    }

    if (!best) {
      const idx = nodes.indexOf(cur);
      const step = (key === 'ArrowRight' || key === 'ArrowDown') ? 1 : -1;
      best = nodes[(idx + step + nodes.length) % nodes.length];
    }
    if (best) this.selectNode(best.id);
  }

  _handleDblClick(e) {
    const target = e.target.closest('[data-action="select-node"]');
    if (!target) return;
    const id = target.dataset.node;
    if (id && this.evolution.canUnlock(id)) {
      this._tryExpressNode(id);
    }
  }

  _handleClick(e) {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;

    if (action === 'close') {
      this.close();
      return;
    }
    if (action === 'tab') {
      this.selectTab(target.dataset.tab);
      return;
    }
    if (action === 'select-node') {
      const id = target.dataset.node;
      const now = Date.now();
      const isDoubleTap = this._lastNodeClickId === id && now - this._lastNodeClickAt < 380;
      this._lastNodeClickId = id;
      this._lastNodeClickAt = now;

      if (isDoubleTap && this.evolution.canUnlock(id)) {
        this._lastNodeClickId = null;
        this._tryExpressNode(id);
        return;
      }

      if (this.selectedNodeId !== id) {
        this.selectedNodeId = id;
        this.audio?.playUiTick?.();
        this.render();
      }
      return;
    }
    if (action === 'jump-node') {
      this.selectNode(target.dataset.node);
      return;
    }
    if (action === 'unlock-node') {
      this._tryExpressNode(target.dataset.node);
      return;
    }
    if (action === 'set-form') {
      const formId = target.dataset.form;
      if (this.evolution.setForm(formId)) {
        this.audio?.playFormShift?.();
        this.onAction?.('form', { form: formId });
      }
      return;
    }
    if (action === 'toggle-wall') {
      const next = this.evolution.toggleWall();
      this.audio?.playFormShift?.();
      this.onAction?.('wall', { wallActive: next });
      return;
    }
    if (action === 'equip-weapon') {
      const wid = target.dataset.weapon;
      if (this.evolution.equipWeapon(wid)) {
        this.audio?.playUiTick?.();
        this.onAction?.('weapon', { weaponId: wid });
      }
      return;
    }
    if (action === 'divide') {
      const res = this.evolution.divide();
      if (res) {
        this.audio?.playDivide?.();
        this.onAction?.('divide', res);
      }
    }
  }

  _renderDockedControls(includeLegend = false) {
    const evo = this.evolution;
    const st = evo.state;
    const hasForms = evo.isUnlocked('shape_program');
    const hasWall = evo.isUnlocked('rebuild_wall');
    const unlockedWeapons = evo.getUnlockedWeapons();

    const showFormsGroup = hasForms || hasWall;
    const showWeaponsGroup = unlockedWeapons.length > 0;

    if (!showFormsGroup && !showWeaponsGroup && !includeLegend) return '';

    const formsHtml = showFormsGroup
      ? `<div class="evo-dock-group">
          <span class="evo-dock-lbl">Form</span>
          ${hasForms
            ? FORMS.map((f) => {
                const allowed = evo.canUseForm(f.id);
                const active = st.form === f.id;
                return `<button type="button" class="evo-dock-btn ${active ? 'is-active' : ''}" data-action="set-form" data-form="${f.id}" ${allowed ? '' : 'disabled'} title="${esc(`${f.name} (${f.key})`)}">
                  ${getFormGlyph(f.id, 14)}
                  <span class="evo-dock-key">${f.key}</span>
                </button>`;
              }).join('')
            : ''}
          ${hasWall
            ? `<button type="button" class="evo-dock-btn ${st.wallActive ? 'is-wall-on' : ''}" data-action="toggle-wall" title="Toggle Peptidoglycan Wall">
                ${getHudGlyph('wall', 13)}
                <span>${st.wallActive ? 'Wall On' : 'Wall'}</span>
              </button>`
            : ''}
        </div>`
      : '';

    const weaponsHtml = showWeaponsGroup
      ? `<div class="evo-dock-group">
          <span class="evo-dock-lbl">X</span>
          ${unlockedWeapons.map((w) => {
            const active = st.equippedWeapon === w.id;
            return `<button type="button" class="evo-dock-btn evo-dock-btn--weapon ${active ? 'is-active' : ''}" data-action="equip-weapon" data-weapon="${w.id}" aria-label="${esc(w.shortName)}" title="${esc(w.name)}">
              ${getNodeGlyph(w.id, 14)}
              ${active ? `<span>${esc(w.shortName)}</span>` : ''}
            </button>`;
          }).join('')}
        </div>`
      : '';

    const legendHtml = includeLegend
      ? `<div class="evo-wheel-legend">
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="background:var(--e-atp)"></i>Expressed</span>
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="border:1.5px solid var(--e-atp)"></i>Ready</span>
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="border:1.5px dashed var(--e-dna)"></i>Observed</span>
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="border:1px solid var(--e-quiet)"></i>Locked</span>
        </div>`
      : '';

    return `<div class="evo-dock-bar">
      <div class="evo-dock-controls">
        ${formsHtml}
        ${showFormsGroup && showWeaponsGroup ? '<span class="evo-vdiv"></span>' : ''}
        ${weaponsHtml}
      </div>
      ${legendHtml}
    </div>`;
  }

  render() {
    if (!this.root || !this.visible) return;
    const evo = this.evolution;
    const st = evo.state;
    const stats = evo.stats;

    const proteomeFrac = Math.min(1, st.proteomeUsed / Math.max(1, st.proteomeCap));
    const overTaxPct = Math.round(stats.proteomePenalty * 100);

    const symDots = st.endosymbionts.length > 0
      ? `<span class="evo-sym-dots" title="${st.endosymbionts.length} living endosymbiont(s)">${st.endosymbionts.map(() => '<i class="evo-sym-dot"></i>').join('')}</span>`
      : '';

    this.root.innerHTML = `
      <div class="evo-shell">
        <header class="evo-topbar">
          <div class="evo-brand">
            <span class="evo-kicker">Genome</span>
            <span class="evo-dot-sep">·</span>
            <span class="evo-gen-meta">Gen ${st.generation} (${st.unlockedCount}/${st.totalNodes})</span>
            ${symDots}
          </div>

          <div class="evo-meters">
            <span class="evo-inline-stat evo-inline-stat--dna" title="Available DNA">
              ${st.dna} <em>DNA</em>
            </span>

            <span class="evo-vdiv"></span>

            <span class="evo-inline-stat evo-inline-stat--prot ${st.overcharmed ? 'is-over' : ''}" title="Ribosome proteome budget">
              <span>${st.proteomeUsed}/${st.proteomeCap}P</span>
              <span class="evo-prot-track"><i style="width:${(proteomeFrac * 100).toFixed(1)}%"></i></span>
              ${st.overcharmed && overTaxPct > 0 ? `<span>−${overTaxPct}%</span>` : '<em>Proteome</em>'}
            </span>

            ${st.canDivide
              ? `<span class="evo-vdiv"></span>
                 <button type="button" class="evo-divide-btn" data-action="divide" title="Divide into a cooperative sister clone (+30 DNA)">
                   Divide · +30
                 </button>`
              : ''}

            <button type="button" class="evo-close-btn" data-action="close" aria-label="Close Genome" title="Close (T / Esc)">×</button>
          </div>
        </header>

        <nav class="evo-tabs" role="tablist">
          <button type="button" role="tab" class="evo-tab ${this.activeTab === 'wheel' ? 'is-active' : ''}" style="--tab-c:var(--e-atp)" data-action="tab" data-tab="wheel" aria-selected="${this.activeTab === 'wheel'}">
            ${getSubdomainGlyph('wheel', 14)}
            <span>Wheel</span>
            <span class="evo-tab-count">${st.unlockedCount}/${st.totalNodes}</span>
          </button>
          ${SUBDOMAINS.map((sub) => {
            const prog = evo.getSubdomainProgress(sub.id);
            const active = this.activeTab === sub.id;
            return `<button type="button" role="tab" class="evo-tab ${active ? 'is-active' : ''}" style="--tab-c:${sub.color}" data-action="tab" data-tab="${sub.id}" aria-selected="${active}">
              ${getSubdomainGlyph(sub.id, 14)}
              <span>${esc(sub.shortName)}</span>
              <span class="evo-tab-count">${prog.unlocked}/${prog.total}</span>
            </button>`;
          }).join('')}
        </nav>

        <div class="evo-body">
          <section class="evo-stage">
            ${this.activeTab === 'wheel' ? this._renderWheelView() : this._renderTreeView(this.activeTab)}
          </section>
          <aside class="evo-inspector">
            ${this._renderInspector()}
          </aside>
        </div>
      </div>
    `;
  }

  _renderWheelView() {
    const evo = this.evolution;
    const st = evo.state;
    const stats = evo.stats;

    // 1. Precompute polar coordinates for all 48 nodes across 6 60-degree sectors.
    const posMap = new Map();
    const sectorDeg = 60;
    const colOffsets = [-16.5, 0, 16.5];

    for (let i = 0; i < EVOLUTION_NODES.length; i++) {
      const node = EVOLUTION_NODES[i];
      const sub = SUBDOMAIN_MAP[node.subdomain];
      const baseAngleDeg = -90 + sub.sectorIndex * sectorDeg;
      const angleDeg = baseAngleDeg + colOffsets[node.col];
      const p = polarToXY(WHEEL_CX, WHEEL_CY, WHEEL_RADII[node.tier], angleDeg);
      posMap.set(node.id, { x: p.x, y: p.y, angleDeg, r: WHEEL_RADII[node.tier] });
    }

    // 2. Outer RNA Nucleotide Ring (etched thin A/U/G/C arcs + delicate codon ticks)
    let rnaMarkup = '';
    const rnaR = 250;
    for (let i = 0; i < RNA_QUADRANTS.length; i++) {
      const q = RNA_QUADRANTS[i];
      rnaMarkup += `<path d="${arcPath(WHEEL_CX, WHEEL_CY, rnaR, q.startDeg, q.endDeg)}" fill="none" stroke="${q.color}" stroke-width="2.2" stroke-linecap="butt" opacity="0.34"/>`;
      const lp = polarToXY(WHEEL_CX, WHEEL_CY, rnaR + 15, q.labelDeg);
      rnaMarkup += `<text x="${lp.x.toFixed(1)}" y="${lp.y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="${q.color}" font-size="10.5" font-weight="500" opacity="0.78">${q.base}</text>`;

      const offsets = [16, 41, 66];
      for (let k = 0; k < q.codons.length; k++) {
        const tDeg = q.startDeg + offsets[k];
        const pIn = polarToXY(WHEEL_CX, WHEEL_CY, rnaR - 3.5, tDeg);
        const pOut = polarToXY(WHEEL_CX, WHEEL_CY, rnaR + 3.5, tDeg);
        const pTxt = polarToXY(WHEEL_CX, WHEEL_CY, rnaR - 12, tDeg);
        rnaMarkup += `<line x1="${pIn.x.toFixed(1)}" y1="${pIn.y.toFixed(1)}" x2="${pOut.x.toFixed(1)}" y2="${pOut.y.toFixed(1)}" stroke="${q.color}" stroke-width="0.9" opacity="0.38"/>`;
        rnaMarkup += `<text x="${pTxt.x.toFixed(1)}" y="${pTxt.y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="${q.color}" font-size="7" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" opacity="0.38">${q.codons[k]}</text>`;
      }
    }

    // 3. Concentric optical reticle guide rings
    const ringsMarkup = WHEEL_RADII.map((r) =>
      `<circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${r}" fill="none" stroke="rgba(214, 236, 232, 0.08)" stroke-width="0.9" stroke-dasharray="2 5"/>`,
    ).join('');

    // 4. Sector radial dividers + clickable Subdomain Emblem clasps mounted on the RNA ring
    let sectorMarkup = '';
    for (let i = 0; i < SUBDOMAINS.length; i++) {
      const sub = SUBDOMAINS[i];
      const divDeg = -90 + i * sectorDeg - sectorDeg / 2;
      const d1 = polarToXY(WHEEL_CX, WHEEL_CY, 86, divDeg);
      const d2 = polarToXY(WHEEL_CX, WHEEL_CY, 244, divDeg);
      sectorMarkup += `<line x1="${d1.x.toFixed(1)}" y1="${d1.y.toFixed(1)}" x2="${d2.x.toFixed(1)}" y2="${d2.y.toFixed(1)}" stroke="rgba(214, 236, 232, 0.10)" stroke-width="0.9"/>`;

      const midDeg = -90 + i * sectorDeg;
      const sp = polarToXY(WHEEL_CX, WHEEL_CY, 252, midDeg);
      const prog = evo.getSubdomainProgress(sub.id);
      const progFrac = prog.total > 0 ? prog.unlocked / prog.total : 0;
      const badgeR = 15;
      const badgeC = 2 * Math.PI * badgeR;
      const badgeDash = `${(badgeC * progFrac).toFixed(1)} ${badgeC.toFixed(1)}`;
      const emblemSvg = embedSvg(getSubdomainGlyph(sub.id, 18), sp.x - 9, sp.y - 9);

      const lblR = midDeg === -90 || midDeg === 90 ? 282 : 278;
      const lblP = polarToXY(WHEEL_CX, WHEEL_CY, lblR, midDeg);
      const anchor = Math.cos((midDeg * Math.PI) / 180) > 0.25 ? 'start' : Math.cos((midDeg * Math.PI) / 180) < -0.25 ? 'end' : 'middle';

      sectorMarkup += `<g class="evo-wheel-sector" data-action="tab" data-tab="${sub.id}">
        <title>${esc(sub.name)} (${prog.unlocked}/${prog.total})</title>
        <circle cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="${badgeR + 2.5}" fill="#050c12"/>
        <circle cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="${badgeR}" fill="#08131c" stroke="rgba(214, 236, 232, 0.16)" stroke-width="1" class="evo-wheel-sector-ring"/>
        <circle cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="${badgeR}" fill="none" stroke="${sub.color}" stroke-width="1.6" stroke-linecap="butt" stroke-dasharray="${badgeDash}" transform="rotate(-90 ${sp.x.toFixed(1)} ${sp.y.toFixed(1)})"/>
        ${emblemSvg}
        <text x="${lblP.x.toFixed(1)}" y="${lblP.y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" fill="${sub.color}" font-size="10.5" font-weight="500" letter-spacing="0.04em">${esc(sub.shortName)} ${prog.unlocked}/${prog.total}</text>
      </g>`;
    }

    // 5. Curved radial prerequisite branches
    let edgesMarkup = '';
    for (let i = 0; i < EVOLUTION_NODES.length; i++) {
      const node = EVOLUTION_NODES[i];
      const to = posMap.get(node.id);
      const sub = SUBDOMAIN_MAP[node.subdomain];
      const toUnlocked = evo.isUnlocked(node.id);
      const toReady = evo.canUnlock(node.id);

      for (let j = 0; j < node.requires.length; j++) {
        const reqId = node.requires[j];
        const from = posMap.get(reqId);
        if (!from || !to) continue;
        const fromUnlocked = evo.isUnlocked(reqId);
        const midR = (from.r + to.r) * 0.5;
        const midDeg = (from.angleDeg + to.angleDeg) * 0.5;
        const ctrl = polarToXY(WHEEL_CX, WHEEL_CY, midR, midDeg);
        const d = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;

        if (fromUnlocked && toUnlocked) {
          edgesMarkup += `<path d="${d}" fill="none" stroke="${sub.color}" stroke-width="1.6" opacity="0.82"/>`;
        } else if (fromUnlocked && toReady) {
          edgesMarkup += `<path d="${d}" fill="none" stroke="#6ad4bc" stroke-width="1.4" stroke-dasharray="4 4" opacity="0.85"/>`;
        } else if (fromUnlocked) {
          edgesMarkup += `<path d="${d}" fill="none" stroke="rgba(214, 236, 232, 0.28)" stroke-width="1.15"/>`;
        } else {
          edgesMarkup += `<path d="${d}" fill="none" stroke="rgba(214, 236, 232, 0.12)" stroke-width="0.95" stroke-dasharray="2 3.5"/>`;
        }
      }
    }

    // 6. All 48 radial nodes showing miniature unique glyphs inside engraved rings
    let nodesMarkup = '';
    for (let i = 0; i < EVOLUTION_NODES.length; i++) {
      const node = EVOLUTION_NODES[i];
      const p = posMap.get(node.id);
      const sub = SUBDOMAIN_MAP[node.subdomain];
      const info = evo.getUnlockStatus(node.id);
      const selected = node.id === this.selectedNodeId;
      const r = node.keystone ? 14 : 11.8;
      const glyphSize = node.keystone ? 18 : 15;

      let fill = '#071018';
      let stroke = 'rgba(214, 236, 232, 0.16)';
      let strokeW = 1.05;
      let glyphOpacity = 0.30;
      let extraRings = '';

      if (info.status === 'unlocked') {
        fill = '#0a1b24';
        stroke = sub.color;
        strokeW = 1.45;
        glyphOpacity = 0.96;
      } else if (info.status === 'ready') {
        fill = '#0c2026';
        stroke = '#6ad4bc';
        strokeW = 1.5;
        glyphOpacity = 0.92;
        extraRings += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r + 3).toFixed(1)}" fill="none" stroke="#6ad4bc" stroke-width="0.9" opacity="0.48"/>`;
      } else if (info.status === 'insufficient_dna') {
        fill = '#08141e';
        stroke = 'rgba(214, 236, 232, 0.24)';
        strokeW = 1.05;
        glyphOpacity = 0.72;
        const affFrac = info.cost > 0 ? Math.min(1, st.dna / info.cost) : 1;
        const c = 2 * Math.PI * r;
        extraRings += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="none" stroke="${sub.color}" stroke-width="1.5" stroke-dasharray="${(c * affFrac).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${p.x.toFixed(1)} ${p.y.toFixed(1)})"/>`;
      }

      if (info.observed && info.status !== 'unlocked') {
        extraRings += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r + 3.8).toFixed(1)}" fill="none" stroke="#e5ba62" stroke-width="1.05" stroke-dasharray="3 3" opacity="0.86"/>`;
      }

      if (selected) {
        extraRings += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r + 5.2).toFixed(1)}" fill="none" stroke="#e6f0ee" stroke-width="1.35" opacity="0.94"/>`;
      }

      const glyphSvg = embedSvg(getNodeGlyph(node.id, glyphSize), p.x - glyphSize / 2, p.y - glyphSize / 2);

      nodesMarkup += `<g class="evo-wheel-node" data-action="select-node" data-node="${node.id}">
        <title>${esc(node.name)} (${info.status === 'unlocked' ? 'Expressed' : `${info.cost} DNA`})</title>
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r + 4).toFixed(1)}" fill="transparent"/>
        ${extraRings}
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" class="evo-wheel-node-rim"/>
        <g opacity="${glyphOpacity}">${glyphSvg}</g>
      </g>`;
    }

    // 7. Center Living Cell Portrait inside razor-thin Biomass + Proteome hairline rings
    const bioR = 79;
    const bioC = 2 * Math.PI * bioR;
    const bioDash = `${(bioC * Math.min(1, st.biomass / 100)).toFixed(1)} ${bioC.toFixed(1)}`;
    const protR = 72;
    const protC = 2 * Math.PI * protR;
    const protDash = `${(protC * Math.min(1, st.proteomeUsed / Math.max(1, st.proteomeCap))).toFixed(1)} ${protC.toFixed(1)}`;
    const portraitSize = 116;
    const portraitSvg = embedSvg(
      buildCellPortraitSvg(st, stats, portraitSize),
      WHEEL_CX - portraitSize / 2,
      WHEEL_CY - portraitSize / 2 - 7,
    );

    return `
      <div class="evo-canvas-wrap">
        <div class="evo-wheel-wrap">
          <svg class="evo-wheel-svg" viewBox="0 0 ${WHEEL_W} ${WHEEL_H}" role="img" aria-label="Living Codon Genome Wheel">
            ${rnaMarkup}
            ${ringsMarkup}
            ${sectorMarkup}
            ${edgesMarkup}

            <circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${bioR}" fill="none" stroke="rgba(106, 212, 188, 0.14)" stroke-width="1.6"/>
            <circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${bioR}" fill="none" stroke="#6ad4bc" stroke-width="1.8" stroke-linecap="butt" stroke-dasharray="${bioDash}" transform="rotate(-90 ${WHEEL_CX} ${WHEEL_CY})"/>

            <circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${protR}" fill="none" stroke="rgba(179, 148, 230, 0.15)" stroke-width="1.8"/>
            <circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${protR}" fill="none" stroke="${st.overcharmed ? '#e06c75' : '#b394e6'}" stroke-width="2" stroke-linecap="butt" stroke-dasharray="${protDash}" transform="rotate(-90 ${WHEEL_CX} ${WHEEL_CY})"/>

            ${portraitSvg}

            <text x="${WHEEL_CX}" y="${WHEEL_CY + 51}" text-anchor="middle" dominant-baseline="middle" fill="#9ab2b6" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="8.5" font-weight="500" letter-spacing="0.09em">${esc(st.form.toUpperCase())} · ${st.proteomeUsed}/${st.proteomeCap}P</text>

            ${nodesMarkup}
          </svg>
        </div>
      </div>
      ${this._renderDockedControls(true)}
    `;
  }

  _renderTreeView(subdomainId) {
    const evo = this.evolution;
    const st = evo.state;
    const sub = SUBDOMAIN_MAP[subdomainId];
    const nodes = evo.getNodesBySubdomain(subdomainId);

    // 1. Etched SVG Bézier connectors
    let paths = '';
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const x2 = (COL_PCT[node.col] / 100) * TREE_W;
      const y2 = (TIER_PCT[node.tier] / 100) * TREE_H - (node.keystone ? 42 : 36);
      const toUnlocked = evo.isUnlocked(node.id);
      const toReady = evo.canUnlock(node.id);

      for (let j = 0; j < node.requires.length; j++) {
        const req = EVOLUTION_NODE_MAP[node.requires[j]];
        if (!req || req.subdomain !== subdomainId) continue;
        const x1 = (COL_PCT[req.col] / 100) * TREE_W;
        const y1 = (TIER_PCT[req.tier] / 100) * TREE_H + (req.keystone ? 54 : 50);
        const fromUnlocked = evo.isUnlocked(req.id);
        const midY = (y1 + y2) * 0.5;
        const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;

        if (fromUnlocked && toUnlocked) {
          paths += `<path class="evo-edge is-both" style="--sub-c:${sub.color}" d="${d}"/>`;
        } else if (fromUnlocked && toReady) {
          paths += `<path class="evo-edge is-met" style="--sub-c:${sub.color}" d="${d}"/>`;
          paths += `<path class="evo-edge is-ready-flow" style="--sub-c:${sub.color}" d="${d}"/>`;
        } else if (fromUnlocked) {
          paths += `<path class="evo-edge is-met" style="--sub-c:${sub.color}" d="${d}"/>`;
        } else {
          paths += `<path class="evo-edge" d="${d}"/>`;
        }
      }
    }

    // 2. Clean Engraved Biological Medallions (zero corner Honesty Gems, zero -25% pills, zero duplicate checks)
    const medallions = nodes.map((node) => {
      const info = evo.getUnlockStatus(node.id);
      const selected = node.id === this.selectedNodeId;
      const isKeystone = Boolean(node.keystone);
      const glyphSize = isKeystone ? 44 : 38;

      const cls = [
        'evo-medallion-slot',
        isKeystone ? 'is-keystone' : '',
        selected ? 'is-selected' : '',
        info.status === 'unlocked' ? 'is-unlocked' : '',
        info.status === 'ready' ? 'is-ready' : '',
        info.status === 'insufficient_dna' ? 'is-insufficient' : '',
        info.status === 'locked' ? 'is-locked' : '',
        info.observed ? 'is-observed' : '',
      ].filter(Boolean).join(' ');

      let hexFrame = '';
      if (isKeystone) {
        const hexStroke = info.status === 'unlocked'
          ? sub.color
          : info.status === 'ready'
            ? '#6ad4bc'
            : info.status === 'insufficient_dna'
              ? 'rgba(214, 236, 232, 0.30)'
              : 'rgba(214, 236, 232, 0.16)';
        const hexFill = info.status === 'unlocked'
          ? 'rgba(12, 26, 34, 0.94)'
          : info.status === 'ready'
            ? 'rgba(13, 30, 34, 0.94)'
            : 'rgba(6, 13, 19, 0.92)';
        const hexDash = info.status === 'locked' ? 'stroke-dasharray="3 3"' : '';
        hexFrame = `<svg class="evo-hex-frame" viewBox="0 0 84 84" aria-hidden="true">
          ${selected ? '<polygon points="42,2 78,22.5 78,61.5 42,82 6,61.5 6,22.5" fill="none" stroke="#e6f0ee" stroke-width="1.35" stroke-linejoin="miter"/>' : ''}
          <polygon points="42,6 74,24 74,60 42,78 10,60 10,24" fill="${hexFill}" stroke="${hexStroke}" stroke-width="1.4" stroke-linejoin="miter" ${hexDash}/>
          <polygon points="42,11 69,26.5 69,57.5 42,73 15,57.5 15,26.5" fill="none" stroke="${hexStroke}" stroke-width="0.7" opacity="0.28" stroke-linejoin="miter"/>
        </svg>`;
      }

      // Overlay SVG rings: affordability arc + thin brass-gold outer arc for observed Knowledge Gate discount
      let ringSvgInner = '';
      if (info.status === 'insufficient_dna' && info.cost > 0) {
        const frac = Math.min(1, st.dna / info.cost);
        const r = 35;
        const c = 2 * Math.PI * r;
        ringSvgInner += `<circle cx="40" cy="40" r="${r}" fill="none" stroke="${sub.color}" stroke-width="1.6" stroke-linecap="butt" stroke-dasharray="${(c * frac).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 40 40)"/>`;
      }
      if (info.observed && info.status !== 'unlocked') {
        const r = 38;
        const c = 2 * Math.PI * r;
        ringSvgInner += `<circle cx="40" cy="40" r="${r}" fill="none" stroke="#e5ba62" stroke-width="1.15" stroke-dasharray="${(c * 0.72).toFixed(1)} ${(c * 0.28).toFixed(1)}" transform="rotate(-135 40 40)" opacity="0.88"/>`;
      }
      const ringOverlay = ringSvgInner
        ? `<svg class="evo-ring-overlay" viewBox="0 0 80 80" aria-hidden="true">${ringSvgInner}</svg>`
        : '';

      // Single crisp caption line beneath short name (zero duplicate checkmarks!)
      let costLine = '';
      if (info.status === 'unlocked') {
        if (node.id === 'rebuild_wall') {
          costLine = st.wallActive ? 'Wall On' : 'Wall Off';
        } else if (node.weaponId && st.equippedWeapon === node.weaponId) {
          costLine = 'Active · X';
        }
      } else if (info.observed && info.baseCost > info.cost) {
        costLine = `<span class="evo-cost-strike">${info.baseCost}</span>${info.cost}`;
      } else {
        costLine = `${info.cost}`;
      }

      return `<button type="button" class="${cls}" style="left:${COL_PCT[node.col]}%;top:${TIER_PCT[node.tier]}%;--sub-c:${sub.color}" data-action="select-node" data-node="${node.id}" title="${esc(node.name)}">
        <div class="evo-medallion-disc">
          ${hexFrame}
          ${ringOverlay}
          <span class="evo-medallion-art">${getNodeGlyph(node.id, glyphSize)}</span>
        </div>
        <div class="evo-medallion-cap">
          <span class="evo-medallion-name">${esc(node.shortName)}</span>
          <span class="evo-medallion-cost">${costLine}</span>
        </div>
      </button>`;
    }).join('');

    return `
      <div class="evo-canvas-wrap evo-canvas-wrap--tree">
        <svg class="evo-tree-svg" viewBox="0 0 ${TREE_W} ${TREE_H}" preserveAspectRatio="none" aria-hidden="true">
          ${paths}
        </svg>
        ${medallions}
      </div>
      ${this._renderDockedControls(false)}
    `;
  }

  _renderInspector() {
    const evo = this.evolution;
    const st = evo.state;
    const stats = evo.stats;
    const node = EVOLUTION_NODE_MAP[this.selectedNodeId] || EVOLUTION_NODES[0];
    const sub = SUBDOMAIN_MAP[node.subdomain];
    const info = evo.getUnlockStatus(node.id);
    const badge = HONESTY_BADGES[node.honesty] || HONESTY_BADGES.Established;
    const deltas = NODE_DELTAS[node.id] || [];
    const honestyDisplay = displayHonestyLabel(node, badge);
    const stampText = visibleDateStamp(node.dateStamp);

    // Segmented Proteome projection bar
    const isCapBoost = node.id === 'ribosome_fleet';
    const curPct = Math.min(100, (st.proteomeUsed / Math.max(1, st.proteomeCap)) * 100);
    let addPct = 0;
    let addCls = 'evo-seg-add';
    let proteomeLabel = isCapBoost ? '+35 Cap' : `+${node.proteome}P`;

    if (info.status === 'unlocked') {
      proteomeLabel = isCapBoost ? '135 Cap' : `${node.proteome}P used`;
    } else if (isCapBoost) {
      addPct = 24;
      addCls = 'evo-seg-add is-cap';
    } else if (node.proteome > 0) {
      const projected = st.proteomeUsed + node.proteome;
      const projOver = projected > st.proteomeCap;
      addPct = Math.min(100 - curPct, (node.proteome / Math.max(1, st.proteomeCap)) * 100);
      if (projOver) {
        const excess = projected - st.proteomeCap;
        const projTax = Math.round(Math.min(0.28, (excess / st.proteomeCap) * 0.22) * 100);
        addCls = 'evo-seg-add is-over';
        proteomeLabel = `+${node.proteome}P (−${projTax}% tax)`;
      }
    } else {
      proteomeLabel = '0P';
    }

    // Primary & secondary CTA buttons
    let actionsHtml = '';
    if (info.status === 'unlocked') {
      if (node.toggleable && node.id === 'rebuild_wall') {
        actionsHtml += `<button type="button" class="evo-secondary-btn ${st.wallActive ? 'is-active' : ''}" data-action="toggle-wall">
          ${st.wallActive ? 'Shed Wall' : 'Rebuild Wall · +42% ARM'}
        </button>`;
      } else if (node.weaponId) {
        const equipped = st.equippedWeapon === node.weaponId;
        actionsHtml += `<button type="button" class="evo-primary-btn" data-action="equip-weapon" data-weapon="${node.weaponId}" ${equipped ? 'disabled' : ''}>
          ${equipped ? 'Active · X' : 'Equip · X'}
        </button>`;
      } else {
        actionsHtml += '<button type="button" class="evo-primary-btn" disabled>Expressed</button>';
      }
    } else if (info.status === 'ready') {
      actionsHtml += `<button type="button" class="evo-primary-btn" data-action="unlock-node" data-node="${node.id}">
        Express · ${info.cost} DNA
      </button>`;
    } else if (info.status === 'insufficient_dna') {
      const deficit = info.cost - st.dna;
      actionsHtml += `<button type="button" class="evo-primary-btn" disabled>
        Need ${deficit} DNA
      </button>`;
    } else {
      const firstMissing = EVOLUTION_NODE_MAP[info.missingRequires[0]];
      actionsHtml += `<button type="button" class="evo-primary-btn" disabled>
        Requires ${esc(firstMissing ? firstMissing.shortName : info.missingRequires[0])}
      </button>`;
    }

    if (this.activeTab === 'wheel') {
      actionsHtml += `<button type="button" class="evo-secondary-btn" data-action="tab" data-tab="${sub.id}">
        Open ${esc(sub.shortName)} Tree
      </button>`;
    }

    const prereqHtml = node.requires.length === 0
      ? ''
      : `<div class="evo-prereqs">
          ${node.requires.map((reqId) => {
            const req = EVOLUTION_NODE_MAP[reqId];
            const met = evo.isUnlocked(reqId);
            return `<button type="button" class="evo-prereq-chip ${met ? 'is-met' : ''}" data-action="jump-node" data-node="${reqId}">
              ${getNodeGlyph(reqId, 13)}
              <span>${esc(req ? req.shortName : reqId)}</span>
            </button>`;
          }).join('')}
        </div>`;

    const honestyTitle = `${honestyDisplay}${stampText ? ` · ${stampText}` : ''}${node.honestySub ? `\n${node.honestySub}` : ''}\n${badge.meaning}`;
    const dnaCostHtml = info.status === 'unlocked'
      ? '<span class="evo-cost-num is-installed">Expressed</span>'
      : info.observed && info.baseCost > info.cost
        ? `<span class="evo-cost-num"><span class="evo-cost-strike">${info.baseCost}</span>${info.cost} DNA</span>`
        : `<span class="evo-cost-num">${info.cost} DNA</span>`;

    return `
      <div class="evo-insp-main" style="--sub-c:${sub.color}">
        <div class="evo-hero-stage">
          <div class="evo-hero-meta-top">
            <span class="evo-hero-tier">${getSubdomainGlyph(sub.id, 12)}<span>T${node.tier}${node.keystone ? ' · Keystone' : ''}</span></span>
            <span class="evo-honesty-tag" title="${esc(honestyTitle)}">
              ${getHonestyGem(badge.tone, 11)}
              <span>${esc(honestyDisplay)}</span>
            </span>
          </div>
          <div class="evo-hero-ring">
            ${getNodeGlyph(node.id, 40)}
          </div>
          ${info.observed && info.status !== 'unlocked' ? '<span class="evo-hero-obs-tag">−25% observed</span>' : ''}
        </div>

        <h2 class="evo-insp-name">${esc(node.name)}</h2>

        <div class="evo-deltas">
          ${deltas.map((d) => `
            <div class="evo-delta-row evo-delta-row--${d.kind}">
              <span class="evo-delta-lbl">${esc(d.label)}</span>
              <div class="evo-delta-track"><div class="evo-delta-fill" style="width:${d.pct}%"></div></div>
              <span class="evo-delta-val">${esc(d.val)}</span>
            </div>
          `).join('')}
        </div>

        <details class="evo-details">
          <summary>
            <span class="evo-details-summary-l">${getHudGlyph('info', 12)}<span>Notes</span></span>
            ${stampText ? `<span class="evo-details-stamp">${esc(stampText)}</span>` : ''}
          </summary>
          <div class="evo-details-body">
            ${node.honestySub ? `<p class="evo-details-sub">${esc(node.honestySub)}</p>` : ''}
            <p>${esc(node.summary)}</p>
            <p class="evo-details-trade">Trade-off: ${esc(node.tradeoff)}</p>
          </div>
        </details>

        <div class="evo-cost-panel">
          <div class="evo-cost-row">
            <span class="evo-cost-left">Cost</span>
            ${dnaCostHtml}
          </div>
          <div class="evo-cost-row">
            <span class="evo-cost-left">Proteome</span>
            <span class="evo-cost-prot">${esc(proteomeLabel)}</span>
          </div>
          <div class="evo-seg-bar" title="Proteome load: ${st.proteomeUsed}/${st.proteomeCap}P">
            <div class="evo-seg-cur" style="width:${curPct.toFixed(1)}%"></div>
            ${addPct > 0 ? `<div class="${addCls}" style="width:${addPct.toFixed(1)}%"></div>` : ''}
          </div>
        </div>

        ${prereqHtml}

        <div class="evo-action-stack">
          ${actionsHtml}
        </div>
      </div>

      <div class="evo-metrics-line" title="Live cell metrics">
        <strong>${esc(mulLabel(stats.speedMul))}</strong> SPD<i>·</i><strong>${esc(pct(stats.armour))}</strong> ARM<i>·</i><strong>${esc(mulLabel(stats.reachMul))}</strong> RCH<i>·</i><strong>${esc(mulLabel(stats.uptakeMul))}</strong> UPT
      </div>
    `;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.visible = false;
    for (let i = 0; i < this._unsubs.length; i++) {
      this._unsubs[i]();
    }
    this._unsubs.length = 0;
    if (this.root) {
      this.root.removeEventListener('click', this._onBackdropClick);
      this.root.removeEventListener('click', this._onRootClick);
      this.root.removeEventListener('dblclick', this._onRootDblClick);
      this.root.remove();
      this.root = null;
    }
    if (typeof window !== 'undefined' && this._onKeyDown) {
      window.removeEventListener('keydown', this._onKeyDown);
    }
  }
}
