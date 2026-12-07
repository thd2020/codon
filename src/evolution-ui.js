// Visual-first dark-field microscopy UI for Codon's Evolution Trees & Living Codon Wheel.
// Pure DOM + inline procedural SVG (zero external libraries, zero backdrop-filter blur, zero per-frame work when closed).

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
const TIER_PCT = [12.5, 37, 61.5, 86];

// Coordinates on a 720x620 SVG canvas for the radial Living Codon Wheel overview.
const WHEEL_W = 720;
const WHEEL_H = 620;
const WHEEL_CX = 360;
const WHEEL_CY = 310;
const WHEEL_RADII = [106, 144, 182, 220];

// Curated visual effect delta bars for all 48 evolution nodes (green +, amber -, cyan feature).
const NODE_DELTAS = Object.freeze({
  // Movement
  flagellar_bundle: [
    { label: 'Swim & Burst', val: 'RMB', pct: 68, kind: 'feat' },
    { label: 'Tumble', val: 'F', pct: 55, kind: 'feat' },
    { label: 'Unbraced Stators', val: 'slow', pct: 42, kind: 'neg' },
  ],
  motor_array: [
    { label: 'Swim Speed', val: '+22%', pct: 64, kind: 'pos' },
    { label: 'Turn Rate', val: '+25%', pct: 68, kind: 'pos' },
    { label: 'Detection', val: '+20%', pct: 48, kind: 'neg' },
  ],
  shape_program: [
    { label: 'Live Morph Forms', val: '1–4', pct: 88, kind: 'feat' },
    { label: 'Stance Trade-offs', val: 'active', pct: 45, kind: 'neg' },
  ],
  pili_grapple: [
    { label: 'Grapple Tether', val: '12 µm', pct: 76, kind: 'feat' },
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
    { label: 'Endocytosis', val: 'R', pct: 66, kind: 'feat' },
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
    { label: 'Enzyme Cloud', val: '18 dmg', pct: 52, kind: 'pos' },
    { label: 'Pulse Range', val: '4.5 µm', pct: 58, kind: 'feat' },
    { label: 'Public Good', val: 'shared', pct: 44, kind: 'neg' },
  ],
  tethered_hydrolase: [
    { label: 'Contact Dmg', val: '24 dmg', pct: 64, kind: 'pos' },
    { label: 'Sugar Uptake', val: '+20%', pct: 58, kind: 'pos' },
    { label: 'Strike Bonus', val: '+15%', pct: 50, kind: 'pos' },
    { label: 'Short Reach', val: '2.8 µm', pct: 44, kind: 'neg' },
  ],
  t6ss_spear: [
    { label: 'Lance Impact', val: '42 dmg', pct: 88, kind: 'pos' },
    { label: 'Front Spear', val: '3.6 µm', pct: 62, kind: 'feat' },
    { label: 'Reload Cost', val: '7 ATP', pct: 52, kind: 'neg' },
  ],
  colicin_cloud: [
    { label: 'Toxin Plume', val: '30 dmg', pct: 72, kind: 'pos' },
    { label: 'Corrosive Area', val: '5.5 µm', pct: 70, kind: 'feat' },
    { label: 'Energy & Alert', val: '8 ATP', pct: 56, kind: 'neg' },
  ],
  vesicle_decoys: [
    { label: 'Hijacks Locks', val: 'lure', pct: 84, kind: 'feat' },
    { label: 'Decoy Radius', val: '6.5 µm', pct: 72, kind: 'feat' },
    { label: 'Direct Damage', val: '6 dmg', pct: 32, kind: 'neg' },
  ],
  tailocin_dart: [
    { label: 'Ballistic Dart', val: '34 dmg', pct: 78, kind: 'pos' },
    { label: 'Range & Stall', val: '11 µm', pct: 86, kind: 'feat' },
    { label: 'Aimed Shot', val: '8 ATP', pct: 50, kind: 'neg' },
  ],
  ros_burst: [
    { label: '360° Shockwave', val: '38 dmg', pct: 82, kind: 'pos' },
    { label: 'Repels Swarms', val: '6.2 µm', pct: 76, kind: 'feat' },
    { label: 'Heavy H⁺ Drain', val: '12 PMF', pct: 68, kind: 'neg' },
  ],
  flagellar_harpoon: [
    { label: 'Harpoon Dmg', val: '44 dmg', pct: 92, kind: 'pos' },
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

// Outer RNA nucleotide quadrants & codon ticks for the Living Codon Wheel.
const RNA_QUADRANTS = Object.freeze([
  { base: 'A', color: '#4ce0c0', startDeg: -86, endDeg: -4, labelDeg: -45, codons: ['AUG', 'AAC', 'AGG'] },
  { base: 'U', color: '#f2ba49', startDeg: 4, endDeg: 86, labelDeg: 45, codons: ['UGG', 'UUC', 'UAC'] },
  { base: 'G', color: '#45d6f0', startDeg: 94, endDeg: 176, labelDeg: 135, codons: ['GCA', 'GGU', 'GAU'] },
  { base: 'C', color: '#b78bfa', startDeg: 184, endDeg: 266, labelDeg: 225, codons: ['CAG', 'CUC', 'CGA'] },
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

function firstSentence(text, maxLen = 116) {
  const clean = String(text || '').trim();
  if (clean.length <= maxLen) return clean;
  const idx = clean.indexOf('.');
  if (idx > 24 && idx <= maxLen) return clean.slice(0, idx + 1);
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function renderMiniRing(frac, color, size = 24, strokeWidth = 2.6, track = 'rgba(130, 224, 212, 0.16)') {
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, frac));
  const dash = `${(c * clamped).toFixed(1)} ${c.toFixed(1)}`;
  const half = size / 2;
  return `<svg class="evo-mini-ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle cx="${half}" cy="${half}" r="${r.toFixed(1)}" fill="none" stroke="${track}" stroke-width="${strokeWidth}"/>
    <circle cx="${half}" cy="${half}" r="${r.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-dasharray="${dash}" transform="rotate(-90 ${half} ${half})"/>
  </svg>`;
}

function renderRadialGauge(label, valueText, frac, color) {
  const size = 48;
  const r = 19;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0.04, Math.min(1, frac));
  const dash = `${(c * clamped).toFixed(1)} ${c.toFixed(1)}`;
  return `<div class="evo-gauge">
    <div class="evo-gauge-ring">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
        <circle cx="24" cy="24" r="${r}" fill="rgba(7, 17, 26, 0.72)" stroke="rgba(130, 224, 212, 0.14)" stroke-width="3"/>
        <circle cx="24" cy="24" r="${r}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${dash}" transform="rotate(-90 24 24)"/>
      </svg>
      <strong class="evo-gauge-val">${esc(valueText)}</strong>
    </div>
    <span class="evo-gauge-lbl">${esc(label)}</span>
  </div>`;
}

function injectStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.evo-overlay {
  --evo-bg: linear-gradient(155deg, rgba(10, 22, 32, 0.96), rgba(6, 14, 22, 0.98));
  --evo-surface: rgba(13, 27, 39, 0.92);
  --evo-surface-2: rgba(18, 36, 50, 0.88);
  --evo-stage-bg: radial-gradient(circle at 50% 48%, rgba(22, 54, 68, 0.42), rgba(7, 16, 24, 0.92) 72%);
  --evo-backdrop: rgba(4, 10, 16, 0.68);
  --evo-border: rgba(130, 224, 212, 0.17);
  --evo-border-strong: rgba(130, 224, 212, 0.32);
  --evo-ink: #eaf4f6;
  --evo-ink-soft: #94b6be;
  --evo-ink-muted: #658690;
  --evo-mint: #4ce0c0;
  --evo-mint-deep: #1fb595;
  --evo-cyan: #45d6f0;
  --evo-plum: #b78bfa;
  --evo-gold: #f2ba49;
  --evo-gold-bg: rgba(242, 186, 73, 0.15);
  --evo-warn: #f2934b;
  --evo-warn-bg: rgba(242, 147, 75, 0.16);
  --evo-rose: #f06a7a;
  --evo-rose-bg: rgba(240, 106, 122, 0.16);
  --evo-shadow: 0 28px 80px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(168, 240, 232, 0.12);
  position: fixed;
  inset: 0;
  z-index: 70;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 14px;
  box-sizing: border-box;
  background: var(--evo-backdrop);
  color: var(--evo-ink);
  font-family: var(--font, "Avenir Next", "Helvetica Neue", Inter, sans-serif);
  user-select: none;
}

:root[data-theme="dusk"] .evo-overlay {
  --evo-bg: linear-gradient(155deg, rgba(18, 20, 32, 0.96), rgba(11, 13, 22, 0.98));
  --evo-border: rgba(235, 190, 152, 0.20);
  --evo-stage-bg: radial-gradient(circle at 50% 48%, rgba(56, 38, 52, 0.34), rgba(10, 14, 22, 0.94) 72%);
}

:root[data-theme="night"] .evo-overlay {
  --evo-bg: linear-gradient(155deg, rgba(8, 17, 27, 0.97), rgba(4, 10, 18, 0.99));
  --evo-backdrop: rgba(2, 7, 13, 0.76);
}

.evo-overlay.is-open { display: flex; }

.evo-shell {
  width: min(1240px, 100%);
  height: min(760px, 100%);
  display: flex;
  flex-direction: column;
  background: var(--evo-bg);
  border: 1px solid var(--evo-border);
  border-radius: 18px;
  box-shadow: var(--evo-shadow);
  overflow: hidden;
}

/* --- Top Instrument Bar --- */
.evo-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--evo-border);
  background: rgba(10, 21, 31, 0.88);
  flex: none;
}

.evo-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.evo-brand-emblem {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: rgba(76, 224, 192, 0.10);
  border: 1px solid rgba(76, 224, 192, 0.28);
  flex: none;
}

.evo-title-wrap {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.evo-title {
  font-size: 14.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--evo-ink);
}

.evo-subtitle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--evo-ink-soft);
  font-variant-numeric: tabular-nums;
}

.evo-sym-dots {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.evo-sym-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #2ee098;
  box-shadow: 0 0 6px rgba(46, 224, 152, 0.75);
}

.evo-meters {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.evo-meter-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 11px 4px 7px;
  border-radius: 999px;
  background: var(--evo-surface-2);
  border: 1px solid var(--evo-border);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--evo-ink);
}

.evo-dna-orb {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 35% 30%, rgba(242, 186, 73, 0.34), rgba(242, 186, 73, 0.08));
  border: 1px solid rgba(242, 186, 73, 0.48);
  color: var(--evo-gold);
}

.evo-meter-pill strong {
  font-weight: 700;
  font-size: 13px;
  color: var(--evo-ink);
}

.evo-meter-pill span {
  font-size: 10.5px;
  color: var(--evo-ink-soft);
}

.evo-proteome-pill.is-over {
  background: var(--evo-warn-bg);
  border-color: rgba(242, 147, 75, 0.55);
}

.evo-proteome-pill.is-over strong,
.evo-proteome-pill.is-over span {
  color: var(--evo-warn);
}

.evo-mini-ring {
  flex: none;
  display: block;
}

.evo-divide-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 12px 4px 6px;
  border-radius: 999px;
  border: 1px solid var(--evo-border);
  background: var(--evo-surface-2);
  color: var(--evo-ink-soft);
  font: 600 11.5px/1 var(--font, sans-serif);
  font-variant-numeric: tabular-nums;
  cursor: default;
  transition: transform 0.14s ease, border-color 0.2s ease, background 0.2s ease, color 0.2s ease;
}

.evo-divide-btn.is-ready {
  background: linear-gradient(135deg, rgba(31, 181, 149, 0.92), rgba(76, 224, 192, 0.88));
  border-color: #8ff5e0;
  color: #05181c;
  cursor: pointer;
  animation: evoDividePulse 2s ease-in-out infinite;
}

.evo-divide-btn.is-ready:hover {
  transform: translateY(-1px);
}

@keyframes evoDividePulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(76, 224, 192, 0.46); }
  50% { box-shadow: 0 0 0 7px rgba(76, 224, 192, 0); }
}

.evo-close-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 10px;
  border: 1px solid var(--evo-border);
  background: rgba(18, 36, 50, 0.55);
  color: var(--evo-ink);
  font: 600 11.5px/1 var(--font, sans-serif);
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.evo-close-btn:hover {
  background: var(--evo-surface-2);
  border-color: var(--evo-border-strong);
}

.evo-kbd {
  display: inline-block;
  padding: 2px 5px;
  border-radius: 5px;
  background: rgba(7, 17, 26, 0.72);
  border: 1px solid var(--evo-border);
  font-size: 10px;
  font-weight: 700;
  color: var(--evo-mint);
}

/* --- Visual-First Form & Weapon Chip Strip --- */
.evo-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 16px;
  border-bottom: 1px solid var(--evo-border);
  background: rgba(8, 18, 27, 0.76);
  flex-wrap: nowrap;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  flex: none;
}

.evo-controls::-webkit-scrollbar { display: none; }

.evo-ctrl-group {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: nowrap;
  flex: none;
}

.evo-ctrl-label {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: var(--evo-ink-muted);
  margin-right: 2px;
  white-space: nowrap;
}

.evo-chip {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px 4px 7px;
  border-radius: 999px;
  border: 1px solid var(--evo-border);
  background: rgba(15, 31, 44, 0.85);
  color: var(--evo-ink);
  font: 600 11px/1 var(--font, sans-serif);
  white-space: nowrap;
  flex: none;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease, transform 0.12s ease;
}

.evo-chip--icon-only {
  padding: 4px 7px;
}

.evo-chip .ui-glyph {
  display: block;
  flex: none;
}

.evo-chip-key {
  display: inline-grid;
  place-items: center;
  min-width: 15px;
  height: 15px;
  padding: 0 3px;
  border-radius: 4px;
  background: rgba(7, 17, 26, 0.72);
  border: 1px solid rgba(130, 224, 212, 0.22);
  font-size: 9.5px;
  font-weight: 700;
  color: var(--evo-ink-soft);
}

.evo-chip:hover:not(:disabled) {
  border-color: var(--evo-mint);
  transform: translateY(-1px);
}

.evo-chip.is-active {
  background: rgba(76, 224, 192, 0.18);
  border-color: var(--evo-mint);
  color: #dffef7;
  box-shadow: 0 0 14px rgba(76, 224, 192, 0.22);
}

.evo-chip.is-active .evo-chip-key {
  background: var(--evo-mint);
  border-color: var(--evo-mint);
  color: #06181c;
}

.evo-chip--weapon:hover:not(:disabled) {
  border-color: var(--evo-rose);
}

.evo-chip--weapon.is-active {
  background: rgba(240, 106, 122, 0.18);
  border-color: var(--evo-rose);
  color: #ffe5ea;
  box-shadow: 0 0 14px rgba(240, 106, 122, 0.24);
}

.evo-chip.is-wall-on {
  background: rgba(183, 139, 250, 0.22);
  border-color: var(--evo-plum);
  color: #f3e8ff;
  box-shadow: 0 0 14px rgba(183, 139, 250, 0.25);
}

.evo-chip:disabled {
  opacity: 0.36;
  cursor: not-allowed;
}

.evo-chip-hint {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--evo-ink-muted);
}

/* --- Subdomain Emblem Tabs --- */
.evo-tabs {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 5px 14px 0;
  border-bottom: 1px solid var(--evo-border);
  background: rgba(11, 23, 34, 0.88);
  overflow-x: auto;
  flex: none;
}

.evo-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 11px 9px;
  border: none;
  border-bottom: 2.5px solid transparent;
  background: transparent;
  color: var(--evo-ink-soft);
  font: 600 12px/1 var(--font, sans-serif);
  cursor: pointer;
  white-space: nowrap;
  transition: color 0.15s ease, border-color 0.15s ease;
}

.evo-tab .ui-glyph {
  display: block;
  flex: none;
  opacity: 0.78;
}

.evo-tab:hover {
  color: var(--evo-ink);
}

.evo-tab:hover .ui-glyph,
.evo-tab.is-active .ui-glyph {
  opacity: 1;
}

.evo-tab.is-active {
  color: var(--evo-ink);
  border-bottom-color: var(--tab-c, var(--evo-mint));
}

.evo-tab-count {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--evo-ink-muted);
  font-variant-numeric: tabular-nums;
}

.evo-tab.is-active .evo-tab-count {
  color: var(--tab-c, var(--evo-mint));
}

/* --- Split Body: Canvas + Slim 292px Visual Focus Drawer --- */
.evo-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 292px;
  flex: 1 1 auto;
  min-height: 0;
}

.evo-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  padding: 10px 16px 12px;
  background: var(--evo-stage-bg);
  overflow: hidden;
}

.evo-stage-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
  flex: none;
}

.evo-stage-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--evo-ink);
}

.evo-stage-hint {
  font-size: 11px;
  color: var(--evo-ink-muted);
}

.evo-canvas-wrap {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
}

/* --- Subdomain Tree: Biological Medallions + Animated Bézier Energy Edges --- */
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
  stroke: rgba(130, 224, 212, 0.20);
  stroke-width: 2;
  stroke-dasharray: 4 5;
  vector-effect: non-scaling-stroke;
}

.evo-edge.is-met {
  stroke: rgba(76, 224, 192, 0.45);
  stroke-width: 2.2;
  stroke-dasharray: none;
}

.evo-edge.is-ready-flow {
  stroke: var(--evo-mint);
  stroke-width: 2.6;
  stroke-dasharray: 8 10;
  opacity: 0.92;
  animation: evoEdgeFlow 1.6s linear infinite;
}

.evo-edge.is-both-glow {
  stroke: var(--sub-c, var(--evo-mint));
  stroke-width: 6;
  stroke-dasharray: none;
  opacity: 0.20;
}

.evo-edge.is-both {
  stroke: var(--sub-c, var(--evo-mint));
  stroke-width: 2.6;
  stroke-dasharray: none;
  opacity: 0.96;
}

@keyframes evoEdgeFlow {
  from { stroke-dashoffset: 36; }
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
  color: var(--evo-ink);
  cursor: pointer;
  z-index: 2;
  outline: none;
}

.evo-medallion-slot:focus-visible .evo-medallion-disc {
  box-shadow: 0 0 0 3px rgba(76, 224, 192, 0.55);
}

.evo-medallion-disc {
  position: relative;
  width: 66px;
  height: 66px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 38% 32%, rgba(22, 46, 62, 0.96), rgba(9, 20, 30, 0.98));
  border: 2px solid rgba(130, 224, 212, 0.24);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.evo-medallion-slot.is-keystone .evo-medallion-disc {
  width: 78px;
  height: 78px;
  border-radius: 0;
  border: none;
  background: transparent;
  box-shadow: none;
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
  transition: transform 0.16s ease, filter 0.16s ease, opacity 0.16s ease;
}

.evo-medallion-slot:hover .evo-medallion-disc {
  transform: scale(1.06);
}

.evo-medallion-slot:hover .evo-medallion-art {
  transform: scale(1.05);
}

/* Medallion States */
.evo-medallion-slot:not(.is-keystone).is-locked .evo-medallion-disc {
  border-style: dashed;
  border-color: rgba(148, 182, 190, 0.24);
  background: rgba(10, 20, 29, 0.88);
}

.evo-medallion-slot.is-locked .evo-medallion-art {
  filter: grayscale(1) brightness(0.76);
  opacity: 0.42;
}

.evo-medallion-slot:not(.is-keystone).is-insufficient .evo-medallion-disc {
  border-color: rgba(130, 224, 212, 0.28);
}

.evo-medallion-slot:not(.is-keystone).is-ready .evo-medallion-disc {
  border-color: var(--evo-mint);
  background: radial-gradient(circle at 42% 35%, rgba(28, 68, 72, 0.96), rgba(10, 26, 34, 0.98));
  animation: evoReadyBreath 2.2s ease-in-out infinite;
}

.evo-medallion-slot.is-keystone.is-ready .evo-medallion-disc {
  animation: none;
  filter: drop-shadow(0 0 11px rgba(76, 224, 192, 0.56));
}

@keyframes evoReadyBreath {
  0%, 100% { box-shadow: 0 0 0 2px rgba(76, 224, 192, 0.26), 0 0 18px rgba(76, 224, 192, 0.28); }
  50% { box-shadow: 0 0 0 5px rgba(76, 224, 192, 0.12), 0 0 26px rgba(76, 224, 192, 0.48); }
}

.evo-medallion-slot:not(.is-keystone).is-unlocked .evo-medallion-disc {
  border-color: var(--sub-c, var(--evo-mint));
  background: radial-gradient(circle at 38% 30%, color-mix(in srgb, var(--sub-c, #4ce0c0) 28%, #102634), rgba(9, 22, 32, 0.98));
  box-shadow: 0 0 18px color-mix(in srgb, var(--sub-c, #4ce0c0) 32%, transparent), inset 0 0 12px color-mix(in srgb, var(--sub-c, #4ce0c0) 18%, transparent);
}

.evo-medallion-slot.is-keystone.is-unlocked .evo-medallion-disc {
  filter: drop-shadow(0 0 10px color-mix(in srgb, var(--sub-c, #4ce0c0) 48%, transparent));
}

.evo-medallion-slot:not(.is-keystone).is-selected .evo-medallion-disc {
  box-shadow: 0 0 0 3px #ffffff, 0 0 22px color-mix(in srgb, var(--sub-c, #4ce0c0) 55%, transparent);
}

.evo-medallion-slot.is-keystone.is-selected .evo-medallion-disc {
  filter: drop-shadow(0 0 10px color-mix(in srgb, var(--sub-c, #4ce0c0) 65%, transparent));
}

.evo-ring-overlay {
  position: absolute;
  inset: -6px;
  width: calc(100% + 12px);
  height: calc(100% + 12px);
  pointer-events: none;
  z-index: 3;
}

.evo-corner-gem {
  position: absolute;
  top: -3px;
  right: -3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #081520;
  border: 1px solid rgba(130, 224, 212, 0.26);
  z-index: 4;
}

.evo-obs-pip {
  position: absolute;
  top: -5px;
  left: -9px;
  padding: 2px 5px;
  border-radius: 999px;
  background: #221908;
  border: 1px solid var(--evo-gold);
  color: var(--evo-gold);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.02em;
  z-index: 4;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
}

.evo-status-pip {
  position: absolute;
  bottom: -3px;
  right: -3px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 999px;
  display: inline-grid;
  place-items: center;
  background: var(--sub-c, var(--evo-mint));
  color: #06181c;
  border: 1.5px solid #07141f;
  font-size: 10px;
  font-weight: 800;
  z-index: 4;
}

.evo-status-pip--weapon {
  background: var(--evo-rose);
  color: #ffffff;
}

.evo-status-pip--wall {
  background: var(--evo-plum);
  color: #ffffff;
}

.evo-medallion-cap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  max-width: 142px;
  pointer-events: none;
}

.evo-medallion-name {
  font-size: 11px;
  font-weight: 700;
  line-height: 1.15;
  color: var(--evo-ink);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 142px;
}

.evo-medallion-slot.is-locked .evo-medallion-name {
  color: var(--evo-ink-muted);
}

.evo-medallion-cost {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--evo-ink-soft);
}

.evo-orb-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--evo-gold);
  box-shadow: 0 0 6px rgba(242, 186, 73, 0.65);
}

.evo-medallion-slot.is-ready .evo-medallion-cost {
  color: var(--evo-mint);
}

.evo-medallion-slot.is-observed:not(.is-unlocked) .evo-medallion-cost {
  color: var(--evo-gold);
}

.evo-medallion-slot.is-unlocked .evo-medallion-cost {
  color: var(--sub-c, var(--evo-mint));
}

.evo-cost-strike {
  text-decoration: line-through;
  opacity: 0.55;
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
  max-width: 680px;
  max-height: 550px;
}

.evo-wheel-svg svg {
  pointer-events: none;
}

.evo-wheel-sector {
  cursor: pointer;
}

.evo-wheel-sector:hover .evo-wheel-sector-ring {
  stroke-width: 2.6;
}

.evo-wheel-node {
  cursor: pointer;
}

.evo-wheel-node:hover .evo-wheel-node-rim {
  stroke-width: 2.6;
}

.evo-wheel-legend {
  position: absolute;
  left: 6px;
  bottom: 2px;
  display: flex;
  align-items: center;
  gap: 11px;
  font-size: 10.5px;
  color: var(--evo-ink-muted);
}

.evo-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.evo-legend-swatch {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

/* --- Slim Visual-First Focus Drawer (292px) --- */
.evo-inspector {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
  padding: 9px 13px;
  border-left: 1px solid var(--evo-border);
  background: linear-gradient(180deg, rgba(12, 26, 38, 0.96), rgba(8, 18, 27, 0.98));
  overflow-y: auto;
  min-height: 0;
}

.evo-insp-main {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* Top Hero Showcase Stage */
.evo-hero-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 84px;
  padding: 5px 9px 5px;
  border-radius: 13px;
  background: radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--sub-c, #4ce0c0) 18%, #0d2230), rgba(7, 16, 24, 0.96) 76%);
  border: 1px solid color-mix(in srgb, var(--sub-c, #4ce0c0) 30%, rgba(130, 224, 212, 0.14));
  overflow: hidden;
}

.evo-hero-meta-top {
  position: absolute;
  top: 6px;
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
  font-size: 9.6px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.09em;
  color: var(--sub-c, var(--evo-mint));
}

.evo-honesty-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px 2px 5px;
  border-radius: 999px;
  background: rgba(7, 17, 26, 0.78);
  border: 1px solid rgba(130, 224, 212, 0.22);
  font-size: 9.6px;
  font-weight: 700;
  color: var(--evo-ink-soft);
  cursor: help;
}

.evo-hero-ring {
  width: 66px;
  height: 66px;
  margin-top: 11px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 40% 35%, rgba(20, 46, 62, 0.92), rgba(7, 17, 26, 0.98));
  border: 1.5px solid color-mix(in srgb, var(--sub-c, #4ce0c0) 58%, transparent);
  box-shadow: 0 0 22px color-mix(in srgb, var(--sub-c, #4ce0c0) 26%, transparent);
}

.evo-hero-obs-tag {
  position: absolute;
  bottom: 5px;
  right: 7px;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(242, 186, 73, 0.16);
  border: 1px solid rgba(242, 186, 73, 0.55);
  color: var(--evo-gold);
  font-size: 9.2px;
  font-weight: 700;
}

.evo-insp-head {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.evo-insp-name {
  margin: 0;
  font-size: 15.5px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--evo-ink);
}

.evo-insp-hook {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.38;
  color: var(--evo-ink-soft);
}

/* Visual Effect Delta Bars */
.evo-deltas {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.evo-delta-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 68px auto;
  align-items: center;
  gap: 7px;
  font-size: 11px;
}

.evo-delta-lbl {
  color: var(--evo-ink-soft);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.evo-delta-track {
  height: 5px;
  border-radius: 999px;
  background: rgba(130, 224, 212, 0.11);
  overflow: hidden;
}

.evo-delta-fill {
  height: 100%;
  border-radius: 999px;
}

.evo-delta-row--pos .evo-delta-fill { background: var(--evo-mint); }
.evo-delta-row--pos .evo-delta-val  { color: var(--evo-mint); }
.evo-delta-row--neg .evo-delta-fill { background: var(--evo-warn); }
.evo-delta-row--neg .evo-delta-val  { color: var(--evo-warn); }
.evo-delta-row--feat .evo-delta-fill { background: var(--evo-cyan); }
.evo-delta-row--feat .evo-delta-val  { color: var(--evo-cyan); }

.evo-delta-val {
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: right;
  min-width: 44px;
}

/* Collapsible Biology Notes Disclosure */
.evo-details {
  border-radius: 10px;
  border: 1px solid var(--evo-border);
  background: rgba(8, 19, 28, 0.65);
  overflow: hidden;
}

.evo-details summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5.5px 9px;
  font-size: 11px;
  font-weight: 600;
  color: var(--evo-ink-soft);
  cursor: pointer;
  list-style: none;
}

.evo-details summary::-webkit-details-marker { display: none; }

.evo-details-summary-l {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.evo-details-stamp {
  font-size: 10px;
  color: var(--evo-ink-muted);
}

.evo-details-body {
  padding: 0 9px 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 11.2px;
  line-height: 1.44;
  color: var(--evo-ink-soft);
  border-top: 1px solid rgba(130, 224, 212, 0.10);
  padding-top: 7px;
}

.evo-details-body p { margin: 0; }
.evo-details-sub { font-style: italic; color: var(--evo-plum); font-size: 10.5px; }
.evo-details-trade { color: var(--evo-warn); }

/* DNA Cost + Segmented Proteome Bar */
.evo-cost-panel {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 6.5px 9px;
  border-radius: 10px;
  background: rgba(16, 33, 46, 0.72);
  border: 1px solid var(--evo-border);
}

.evo-cost-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.evo-cost-left {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--evo-ink-soft);
}

.evo-cost-num {
  font-weight: 700;
  color: var(--evo-gold);
}

.evo-cost-num.is-installed { color: var(--evo-mint); }

.evo-seg-bar {
  position: relative;
  height: 7px;
  border-radius: 999px;
  background: rgba(7, 16, 24, 0.85);
  border: 1px solid rgba(130, 224, 212, 0.14);
  overflow: hidden;
  display: flex;
}

.evo-seg-cur {
  height: 100%;
  background: var(--evo-plum);
}

.evo-seg-add {
  height: 100%;
  background: var(--evo-cyan);
}

.evo-seg-add.is-over {
  background: var(--evo-warn);
}

.evo-seg-add.is-cap {
  background: var(--evo-mint);
}

/* Prerequisite Mini-Chips */
.evo-prereqs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.evo-prereq-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px 3px 5px;
  border-radius: 999px;
  border: 1px solid var(--evo-border);
  background: rgba(14, 30, 42, 0.85);
  color: var(--evo-ink-soft);
  font: 600 10.5px/1 var(--font, sans-serif);
  cursor: pointer;
}

.evo-prereq-pill:hover {
  border-color: var(--evo-cyan);
  color: var(--evo-ink);
}

.evo-prereq-pill.is-met {
  border-color: rgba(76, 224, 192, 0.45);
  color: var(--evo-mint);
}

/* Primary & Secondary CTA Buttons */
.evo-action-stack {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.evo-primary-btn {
  width: 100%;
  padding: 8px 11px;
  border-radius: 10px;
  border: 1px solid #8ff5e0;
  background: linear-gradient(135deg, #1fb595, #4ce0c0);
  color: #05181c;
  font: 800 12px/1.1 var(--font, sans-serif);
  letter-spacing: 0.02em;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(76, 224, 192, 0.25);
  transition: transform 0.12s ease, box-shadow 0.15s ease;
}

.evo-primary-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 8px 22px rgba(76, 224, 192, 0.38);
}

.evo-primary-btn:disabled {
  background: rgba(18, 36, 50, 0.72);
  color: var(--evo-ink-muted);
  border-color: var(--evo-border);
  box-shadow: none;
  cursor: not-allowed;
}

.evo-secondary-btn {
  width: 100%;
  padding: 6.5px 10px;
  border-radius: 9px;
  border: 1px solid rgba(183, 139, 250, 0.48);
  background: rgba(183, 139, 250, 0.10);
  color: #e4d4ff;
  font: 700 11.4px/1.1 var(--font, sans-serif);
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.evo-secondary-btn:hover {
  background: rgba(183, 139, 250, 0.22);
  border-color: var(--evo-plum);
}

.evo-secondary-btn.is-active {
  background: var(--evo-plum);
  color: #0c0718;
}

/* 4 Mini Radial Stat Gauges */
.evo-gauges-footer {
  padding-top: 7px;
  border-top: 1px solid var(--evo-border);
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
}

.evo-gauge {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.evo-gauge-ring {
  position: relative;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
}

.evo-gauge-ring svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.evo-gauge-val {
  position: relative;
  z-index: 1;
  font-size: 10.4px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--evo-ink);
}

.evo-gauge-lbl {
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--evo-ink-muted);
}

@media (max-width: 960px), (max-height: 620px) {
  .evo-overlay { padding: 8px; }
  .evo-topbar { padding: 7px 10px; gap: 8px; flex-wrap: wrap; }
  .evo-controls {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding: 5px 10px;
    scrollbar-width: thin;
  }
  .evo-ctrl-group { flex-wrap: nowrap; flex: none; }
  .evo-chip { white-space: nowrap; flex: none; }
  .evo-tabs { padding: 4px 10px 0; scrollbar-width: thin; }
  .evo-body {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto;
    overflow-y: auto;
  }
  .evo-stage { min-height: 300px; padding: 8px 10px 10px; overflow: visible; }
  .evo-canvas-wrap { min-height: 280px; }
  .evo-canvas-wrap--tree { min-height: 360px; }
  .evo-wheel-svg { max-height: 310px; }
  .evo-wheel-legend { position: static; justify-content: center; flex-wrap: wrap; margin-top: 6px; }
  .evo-medallion-disc { width: 54px; height: 54px; }
  .evo-medallion-slot.is-keystone .evo-medallion-disc { width: 64px; height: 64px; }
  .evo-inspector {
    border-left: none;
    border-top: 1px solid var(--evo-border);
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
    this._onKeyDown = (e) => {
      if (!this.bindEsc || !this.visible) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    };

    this.root.addEventListener('click', this._onBackdropClick);
    this.root.addEventListener('click', this._onRootClick);
    this.root.addEventListener('dblclick', this._onRootDblClick);
    if (this.bindEsc) {
      window.addEventListener('keydown', this._onKeyDown);
    }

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
    this.render();
    if (changed && typeof this.onToggle === 'function') {
      this.onToggle(true);
    }
  }

  close() {
    if (this._disposed || !this.root || !this.visible) return;
    this.visible = false;
    this.root.classList.remove('is-open');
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
    this.activeTab = tabId;
    if (tabId !== 'wheel') {
      const cur = EVOLUTION_NODE_MAP[this.selectedNodeId];
      if (!cur || cur.subdomain !== tabId) {
        this._selectBestNodeInSubdomain(tabId);
      }
    }
    if (this.visible) this.render();
  }

  selectNode(nodeId) {
    const node = EVOLUTION_NODE_MAP[nodeId];
    if (!node) return;
    this.selectedNodeId = nodeId;
    if (this.activeTab !== 'wheel' && this.activeTab !== node.subdomain) {
      this.activeTab = node.subdomain;
    }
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

  render() {
    if (!this.root || !this.visible) return;
    const evo = this.evolution;
    const st = evo.state;
    const stats = evo.stats;

    const proteomeFrac = Math.min(1, st.proteomeUsed / Math.max(1, st.proteomeCap));
    const overTaxPct = Math.round(stats.proteomePenalty * 100);
    const bioPct = Math.round(st.biomass);
    const bioFrac = Math.min(1, st.biomass / 100);
    const unlockedWeapons = evo.getUnlockedWeapons();
    const hasWallNode = evo.isUnlocked('rebuild_wall');

    const symDots = st.endosymbionts.length > 0
      ? `<span class="evo-sym-dots" title="${st.endosymbionts.length} living endosymbiont(s)">${st.endosymbionts.map(() => '<i class="evo-sym-dot"></i>').join('')}</span>`
      : '';

    this.root.innerHTML = `
      <div class="evo-shell">
        <header class="evo-topbar">
          <div class="evo-brand">
            <div class="evo-brand-emblem">${getSubdomainGlyph('wheel', 22)}</div>
            <div class="evo-title-wrap">
              <span class="evo-title">Genome &amp; Evolution</span>
              <span class="evo-subtitle">Gen ${st.generation} · ${st.unlockedCount}/${st.totalNodes} expressed ${symDots}</span>
            </div>
          </div>

          <div class="evo-meters">
            <div class="evo-meter-pill" title="Available genetic material for expressing genes">
              <span class="evo-dna-orb">${getHudGlyph('dna', 14)}</span>
              <strong>${st.dna}</strong>
              <span>DNA</span>
            </div>

            <div class="evo-meter-pill evo-proteome-pill ${st.overcharmed ? 'is-over' : ''}" title="Ribosome proteome budget. Exceeding cap applies a mild growth and speed tax.">
              ${renderMiniRing(proteomeFrac, st.overcharmed ? '#f2934b' : '#b78bfa', 24, 2.6)}
              <strong>${st.proteomeUsed}/${st.proteomeCap}P</strong>
              ${st.overcharmed ? `<span>${overTaxPct > 0 ? `−${overTaxPct}%` : 'Over'}</span>` : '<span>Proteome</span>'}
            </div>

            <button type="button" class="evo-divide-btn ${st.canDivide ? 'is-ready' : ''}" data-action="divide" ${st.canDivide ? '' : 'disabled'} title="${st.canDivide ? 'Divide into a cooperative sister clone (+30 DNA)' : 'Reach 100% biomass to divide'}">
              ${st.canDivide
                ? getHudGlyph('divide', 18)
                : renderMiniRing(bioFrac, '#4ce0c0', 22, 2.5)}
              <span>${st.canDivide ? 'Divide · +30 DNA' : `${bioPct}% Biomass`}</span>
            </button>

            <button type="button" class="evo-close-btn" data-action="close">
              Close <span class="evo-kbd">T</span>
            </button>
          </div>
        </header>

        <div class="evo-controls">
          <div class="evo-ctrl-group">
            <span class="evo-ctrl-label">Form</span>
            ${FORMS.map((f) => {
              const allowed = evo.canUseForm(f.id);
              const active = st.form === f.id;
              const reason = !allowed
                ? (st.wallActive ? 'Shed Peptidoglycan Wall to shift form' : 'Express Morphological Forms to shift shape')
                : `${f.name}: ${f.gain}`;
              return `<button type="button" class="evo-chip ${active ? 'is-active' : ''}" data-action="set-form" data-form="${f.id}" ${allowed ? '' : 'disabled'} title="${esc(reason)}">
                ${getFormGlyph(f.id, 18)}
                <span>${esc(f.name)}</span>
                <span class="evo-chip-key">${f.key}</span>
              </button>`;
            }).join('')}
            ${hasWallNode ? `<button type="button" class="evo-chip ${st.wallActive ? 'is-wall-on' : ''}" data-action="toggle-wall" title="Toggle peptidoglycan cell wall">
              ${getHudGlyph('wall', 16)}
              <span>Wall ${st.wallActive ? 'On' : 'Off'}</span>
            </button>` : ''}
          </div>

          <div class="evo-ctrl-group">
            <span class="evo-ctrl-label">Weapon · X</span>
            ${unlockedWeapons.length === 0
              ? `<span class="evo-chip-hint">${getHudGlyph('weapon_none', 15)}<span>Express in Weapons</span></span>`
              : unlockedWeapons.map((w) => {
                  const active = st.equippedWeapon === w.id;
                  const compact = unlockedWeapons.length > 3 && !active;
                  return `<button type="button" class="evo-chip evo-chip--weapon ${active ? 'is-active' : ''} ${compact ? 'evo-chip--icon-only' : ''}" data-action="equip-weapon" data-weapon="${w.id}" aria-label="${esc(w.shortName)}" title="${esc(`${w.name} — ${w.effectText}`)}">
                    ${getNodeGlyph(w.id, 18)}
                    ${compact ? '' : `<span>${esc(w.shortName)}</span>`}
                  </button>`;
                }).join('')}
          </div>
        </div>

        <nav class="evo-tabs" role="tablist">
          <button type="button" role="tab" class="evo-tab ${this.activeTab === 'wheel' ? 'is-active' : ''}" style="--tab-c:var(--evo-mint)" data-action="tab" data-tab="wheel">
            ${getSubdomainGlyph('wheel', 18)}
            <span>All Wheel</span>
            <span class="evo-tab-count">${st.unlockedCount}/${st.totalNodes}</span>
          </button>
          ${SUBDOMAINS.map((sub) => {
            const prog = evo.getSubdomainProgress(sub.id);
            const active = this.activeTab === sub.id;
            return `<button type="button" role="tab" class="evo-tab ${active ? 'is-active' : ''}" style="--tab-c:${sub.color}" data-action="tab" data-tab="${sub.id}">
              ${getSubdomainGlyph(sub.id, 18)}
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

    // 2. Outer RNA Nucleotide Ring (A/U/G/C quadrants + subtle codon ticks)
    let rnaMarkup = '';
    const rnaR = 256;
    for (let i = 0; i < RNA_QUADRANTS.length; i++) {
      const q = RNA_QUADRANTS[i];
      rnaMarkup += `<path d="${arcPath(WHEEL_CX, WHEEL_CY, rnaR, q.startDeg, q.endDeg)}" fill="none" stroke="${q.color}" stroke-width="5" stroke-linecap="round" opacity="0.28"/>`;
      const lp = polarToXY(WHEEL_CX, WHEEL_CY, rnaR + 16, q.labelDeg);
      rnaMarkup += `<text x="${lp.x.toFixed(1)}" y="${lp.y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="${q.color}" font-size="11.5" font-weight="800" opacity="0.86">${q.base}</text>`;

      // Subtle codon triplet ticks spaced inside each quadrant away from sector clasps
      const offsets = [16, 41, 66];
      for (let k = 0; k < q.codons.length; k++) {
        const tDeg = q.startDeg + offsets[k];
        const pIn = polarToXY(WHEEL_CX, WHEEL_CY, rnaR - 4, tDeg);
        const pOut = polarToXY(WHEEL_CX, WHEEL_CY, rnaR + 4, tDeg);
        const pTxt = polarToXY(WHEEL_CX, WHEEL_CY, rnaR - 13, tDeg);
        rnaMarkup += `<line x1="${pIn.x.toFixed(1)}" y1="${pIn.y.toFixed(1)}" x2="${pOut.x.toFixed(1)}" y2="${pOut.y.toFixed(1)}" stroke="${q.color}" stroke-width="1.2" opacity="0.45"/>`;
        rnaMarkup += `<text x="${pTxt.x.toFixed(1)}" y="${pTxt.y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="${q.color}" font-size="7.2" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" opacity="0.42">${q.codons[k]}</text>`;
      }
    }

    // 3. Concentric optical reticle guide rings
    const ringsMarkup = WHEEL_RADII.map((r) =>
      `<circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${r}" fill="none" stroke="rgba(130, 224, 212, 0.11)" stroke-width="1" stroke-dasharray="2 5"/>`,
    ).join('');

    // 4. Sector radial dividers + clickable Subdomain Emblem clasps mounted on the RNA ring
    let sectorMarkup = '';
    for (let i = 0; i < SUBDOMAINS.length; i++) {
      const sub = SUBDOMAINS[i];
      const divDeg = -90 + i * sectorDeg - sectorDeg / 2;
      const d1 = polarToXY(WHEEL_CX, WHEEL_CY, 90, divDeg);
      const d2 = polarToXY(WHEEL_CX, WHEEL_CY, 250, divDeg);
      sectorMarkup += `<line x1="${d1.x.toFixed(1)}" y1="${d1.y.toFixed(1)}" x2="${d2.x.toFixed(1)}" y2="${d2.y.toFixed(1)}" stroke="rgba(130, 224, 212, 0.13)" stroke-width="1"/>`;

      const midDeg = -90 + i * sectorDeg;
      const sp = polarToXY(WHEEL_CX, WHEEL_CY, 258, midDeg);
      const prog = evo.getSubdomainProgress(sub.id);
      const progFrac = prog.total > 0 ? prog.unlocked / prog.total : 0;
      const badgeR = 16;
      const badgeC = 2 * Math.PI * badgeR;
      const badgeDash = `${(badgeC * progFrac).toFixed(1)} ${badgeC.toFixed(1)}`;
      const emblemSvg = embedSvg(getSubdomainGlyph(sub.id, 20), sp.x - 10, sp.y - 10);

      // Compact sector label cleanly outside the emblem clasp
      const lblR = midDeg === -90 || midDeg === 90 ? 290 : 286;
      const lblP = polarToXY(WHEEL_CX, WHEEL_CY, lblR, midDeg);
      const anchor = Math.cos((midDeg * Math.PI) / 180) > 0.25 ? 'start' : Math.cos((midDeg * Math.PI) / 180) < -0.25 ? 'end' : 'middle';

      sectorMarkup += `<g class="evo-wheel-sector" data-action="tab" data-tab="${sub.id}">
        <title>Open ${esc(sub.name)} (${prog.unlocked}/${prog.total})</title>
        <circle cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="${badgeR + 3}" fill="#07121c"/>
        <circle cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="${badgeR}" fill="#0c1e2b" stroke="rgba(130, 224, 212, 0.22)" stroke-width="1.6" class="evo-wheel-sector-ring"/>
        <circle cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="${badgeR}" fill="none" stroke="${sub.color}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="${badgeDash}" transform="rotate(-90 ${sp.x.toFixed(1)} ${sp.y.toFixed(1)})"/>
        ${emblemSvg}
        <text x="${lblP.x.toFixed(1)}" y="${lblP.y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" fill="${sub.color}" font-size="11" font-weight="700" letter-spacing="0.03em">${esc(sub.shortName)} ${prog.unlocked}/${prog.total}</text>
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
          edgesMarkup += `<path d="${d}" fill="none" stroke="${sub.color}" stroke-width="4.5" opacity="0.18"/>`;
          edgesMarkup += `<path d="${d}" fill="none" stroke="${sub.color}" stroke-width="2.2" opacity="0.92"/>`;
        } else if (fromUnlocked && toReady) {
          edgesMarkup += `<path d="${d}" fill="none" stroke="#4ce0c0" stroke-width="2" stroke-dasharray="5 5" opacity="0.9"/>`;
        } else if (fromUnlocked) {
          edgesMarkup += `<path d="${d}" fill="none" stroke="rgba(76, 224, 192, 0.42)" stroke-width="1.6"/>`;
        } else {
          edgesMarkup += `<path d="${d}" fill="none" stroke="rgba(130, 224, 212, 0.16)" stroke-width="1.2" stroke-dasharray="2.5 3.5"/>`;
        }
      }
    }

    // 6. All 48 radial nodes showing miniature unique glyphs inside glowing rings
    let nodesMarkup = '';
    for (let i = 0; i < EVOLUTION_NODES.length; i++) {
      const node = EVOLUTION_NODES[i];
      const p = posMap.get(node.id);
      const sub = SUBDOMAIN_MAP[node.subdomain];
      const info = evo.getUnlockStatus(node.id);
      const selected = node.id === this.selectedNodeId;
      const r = node.keystone ? 14.5 : 12.2;
      const glyphSize = node.keystone ? 19 : 16;

      let fill = '#0b1b28';
      let stroke = 'rgba(130, 224, 212, 0.22)';
      let strokeW = 1.4;
      let glyphOpacity = 0.34;
      let extraRings = '';

      if (info.status === 'unlocked') {
        fill = '#102c38';
        stroke = sub.color;
        strokeW = 2.1;
        glyphOpacity = 1;
        extraRings += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r + 2.6).toFixed(1)}" fill="none" stroke="${sub.color}" stroke-width="1" opacity="0.35"/>`;
      } else if (info.status === 'ready') {
        fill = '#113038';
        stroke = '#4ce0c0';
        strokeW = 2.2;
        glyphOpacity = 0.96;
        extraRings += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r + 3.4).toFixed(1)}" fill="none" stroke="#4ce0c0" stroke-width="1.3" opacity="0.45"/>`;
      } else if (info.status === 'insufficient_dna') {
        fill = '#0c202e';
        stroke = 'rgba(130, 224, 212, 0.30)';
        strokeW = 1.4;
        glyphOpacity = 0.78;
        const affFrac = info.cost > 0 ? Math.min(1, st.dna / info.cost) : 1;
        const c = 2 * Math.PI * r;
        extraRings += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="none" stroke="${sub.color}" stroke-width="2" stroke-dasharray="${(c * affFrac).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${p.x.toFixed(1)} ${p.y.toFixed(1)})"/>`;
      }

      if (info.observed && info.status !== 'unlocked') {
        extraRings += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r + 4.4).toFixed(1)}" fill="none" stroke="#f2ba49" stroke-width="1.4" stroke-dasharray="2.5 2.5"/>`;
      }

      if (selected) {
        extraRings += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r + 5.8).toFixed(1)}" fill="none" stroke="#ffffff" stroke-width="1.8" opacity="0.95"/>`;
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

    // 7. Center Living Cell Portrait inside dual Proteome (inner) + Biomass (outer) rings
    const bioR = 82;
    const bioC = 2 * Math.PI * bioR;
    const bioDash = `${(bioC * Math.min(1, st.biomass / 100)).toFixed(1)} ${bioC.toFixed(1)}`;
    const protR = 73;
    const protC = 2 * Math.PI * protR;
    const protDash = `${(protC * Math.min(1, st.proteomeUsed / Math.max(1, st.proteomeCap))).toFixed(1)} ${protC.toFixed(1)}`;
    const portraitSize = 130;
    const portraitSvg = embedSvg(
      buildCellPortraitSvg(st, stats, portraitSize),
      WHEEL_CX - portraitSize / 2,
      WHEEL_CY - portraitSize / 2,
    );

    return `
      <div class="evo-stage-head">
        <span class="evo-stage-title">${getSubdomainGlyph('wheel', 16)}<span>Living Codon Wheel</span></span>
        <span class="evo-stage-hint">Click any medallion to inspect · Double-click ready gene to express · Click sector emblem for tree</span>
      </div>
      <div class="evo-canvas-wrap">
        <div class="evo-wheel-wrap">
          <svg class="evo-wheel-svg" viewBox="0 0 ${WHEEL_W} ${WHEEL_H}" role="img" aria-label="Living Codon Genome Wheel">
            ${rnaMarkup}
            ${ringsMarkup}
            ${sectorMarkup}
            ${edgesMarkup}

            <circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${bioR}" fill="none" stroke="rgba(76, 224, 192, 0.14)" stroke-width="4"/>
            <circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${bioR}" fill="none" stroke="#4ce0c0" stroke-width="4" stroke-linecap="round" stroke-dasharray="${bioDash}" transform="rotate(-90 ${WHEEL_CX} ${WHEEL_CY})"/>

            <circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${protR}" fill="none" stroke="rgba(183, 139, 250, 0.16)" stroke-width="4.5"/>
            <circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${protR}" fill="none" stroke="${st.overcharmed ? '#f2934b' : '#b78bfa'}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${protDash}" transform="rotate(-90 ${WHEEL_CX} ${WHEEL_CY})"/>

            ${portraitSvg}

            <rect x="${WHEEL_CX - 46}" y="${WHEEL_CY + 42}" width="92" height="17" rx="8.5" fill="rgba(6, 15, 24, 0.86)" stroke="rgba(130, 224, 212, 0.22)" stroke-width="1"/>
            <text x="${WHEEL_CX}" y="${WHEEL_CY + 51}" text-anchor="middle" dominant-baseline="middle" fill="#eaf4f6" font-size="9" font-weight="700" letter-spacing="0.06em">${esc(st.form.toUpperCase())} · ${st.proteomeUsed}/${st.proteomeCap}P</text>

            ${nodesMarkup}
          </svg>
        </div>
        <div class="evo-wheel-legend">
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="background:#4ce0c0"></i>Expressed</span>
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="border:2px solid #4ce0c0"></i>Ready</span>
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="border:2px dashed #f2ba49"></i>Observed −25%</span>
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="border:1.5px solid rgba(130,224,212,0.3)"></i>Locked</span>
        </div>
      </div>
    `;
  }

  _renderTreeView(subdomainId) {
    const evo = this.evolution;
    const st = evo.state;
    const sub = SUBDOMAIN_MAP[subdomainId];
    const nodes = evo.getNodesBySubdomain(subdomainId);

    // 1. Organic curved SVG Bézier connectors with animated energy flow for ready/expressed links
    let paths = '';
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const x2 = (COL_PCT[node.col] / 100) * TREE_W;
      const y2 = (TIER_PCT[node.tier] / 100) * TREE_H - (node.keystone ? 42 : 38);
      const toUnlocked = evo.isUnlocked(node.id);
      const toReady = evo.canUnlock(node.id);

      for (let j = 0; j < node.requires.length; j++) {
        const req = EVOLUTION_NODE_MAP[node.requires[j]];
        if (!req || req.subdomain !== subdomainId) continue;
        const x1 = (COL_PCT[req.col] / 100) * TREE_W;
        const y1 = (TIER_PCT[req.tier] / 100) * TREE_H + (req.keystone ? 58 : 54);
        const fromUnlocked = evo.isUnlocked(req.id);
        const midY = (y1 + y2) * 0.5;
        const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;

        if (fromUnlocked && toUnlocked) {
          paths += `<path class="evo-edge is-both-glow" style="--sub-c:${sub.color}" d="${d}"/>`;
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

    // 2. Sculpted circular / hexagonal Biological Medallions
    const medallions = nodes.map((node) => {
      const info = evo.getUnlockStatus(node.id);
      const badge = HONESTY_BADGES[node.honesty] || HONESTY_BADGES.Established;
      const selected = node.id === this.selectedNodeId;
      const isKeystone = Boolean(node.keystone);
      const glyphSize = isKeystone ? 48 : 42;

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

      // Sculpted SVG hexagonal frame for keystones (with crisp outer hex ring when selected)
      let hexFrame = '';
      if (isKeystone) {
        const hexStroke = info.status === 'unlocked'
          ? sub.color
          : info.status === 'ready'
            ? '#4ce0c0'
            : info.status === 'insufficient_dna'
              ? sub.color
              : 'rgba(148, 182, 190, 0.34)';
        const hexFill = info.status === 'unlocked'
          ? 'rgba(18, 46, 56, 0.96)'
          : info.status === 'ready'
            ? 'rgba(18, 54, 58, 0.96)'
            : 'rgba(10, 22, 32, 0.94)';
        const hexDash = info.status === 'locked' ? 'stroke-dasharray="4 3"' : '';
        hexFrame = `<svg class="evo-hex-frame" viewBox="0 0 84 84" aria-hidden="true">
          ${selected ? '<polygon points="42,2 78,22.5 78,61.5 42,82 6,61.5 6,22.5" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round"/>' : ''}
          <polygon points="42,6 74,24 74,60 42,78 10,60 10,24" fill="${hexFill}" stroke="${hexStroke}" stroke-width="2.4" stroke-linejoin="round" ${hexDash}/>
          <polygon points="42,11 69,26.5 69,57.5 42,73 15,57.5 15,26.5" fill="none" stroke="${hexStroke}" stroke-width="0.9" opacity="0.34" stroke-linejoin="round"/>
        </svg>`;
      }

      // Overlay SVG rings: DNA affordability arc + golden orbital spore ring for observed nodes
      let ringSvgInner = '';
      if (info.status === 'insufficient_dna' && info.cost > 0) {
        const frac = Math.min(1, st.dna / info.cost);
        const r = 36;
        const c = 2 * Math.PI * r;
        ringSvgInner += `<circle cx="40" cy="40" r="${r}" fill="none" stroke="${sub.color}" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="${(c * frac).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 40 40)"/>`;
      }
      if (info.observed && info.status !== 'unlocked') {
        ringSvgInner += `
          <circle cx="40" cy="40" r="38" fill="none" stroke="#f2ba49" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.88"/>
          <circle cx="40" cy="2" r="2.2" fill="#f2ba49"/>
          <circle cx="78" cy="40" r="1.8" fill="#ffe49c"/>
          <circle cx="40" cy="78" r="2" fill="#f2ba49"/>
        `;
      }
      const ringOverlay = ringSvgInner
        ? `<svg class="evo-ring-overlay" viewBox="0 0 80 80" aria-hidden="true">${ringSvgInner}</svg>`
        : '';

      // Corner Honesty micro-gem
      const gemTooltip = `${badge.label} (${node.dateStamp})${node.honestySub ? ` · ${node.honestySub}` : ''}`;
      const gemHtml = `<span class="evo-corner-gem" title="${esc(gemTooltip)}">${getHonestyGem(badge.tone, 12)}</span>`;

      // Observed -25% golden rim pip
      const obsPip = info.observed && info.status !== 'unlocked'
        ? '<span class="evo-obs-pip">−25%</span>'
        : '';

      // Expressed / Equipped / Wall Active rim pip
      let statusPip = '';
      if (info.status === 'unlocked') {
        if (node.id === 'rebuild_wall' && st.wallActive) {
          statusPip = '<span class="evo-status-pip evo-status-pip--wall" title="Wall Active">W</span>';
        } else if (node.weaponId && st.equippedWeapon === node.weaponId) {
          statusPip = '<span class="evo-status-pip evo-status-pip--weapon" title="Equipped on X">X</span>';
        } else {
          statusPip = '<span class="evo-status-pip" title="Expressed">✓</span>';
        }
      }

      // Minimal 1-line cost / status line beneath short label
      let costLine = '';
      if (info.status === 'unlocked') {
        if (node.id === 'rebuild_wall') {
          costLine = st.wallActive ? 'Wall On' : '✓ Off';
        } else if (node.weaponId && st.equippedWeapon === node.weaponId) {
          costLine = 'Equipped X';
        } else {
          costLine = '✓';
        }
      } else if (info.observed && info.baseCost > info.cost) {
        costLine = `<i class="evo-orb-dot"></i><span class="evo-cost-strike">${info.baseCost}</span>${info.cost}`;
      } else {
        costLine = `<i class="evo-orb-dot"></i>${info.cost}`;
      }

      const slotTitle = info.status === 'ready'
        ? `${node.name} · ${info.cost} DNA (double-click to express)`
        : `${node.name} · ${info.status === 'unlocked' ? 'Expressed' : `${info.cost} DNA`}`;

      return `<button type="button" class="${cls}" style="left:${COL_PCT[node.col]}%;top:${TIER_PCT[node.tier]}%;--sub-c:${sub.color}" data-action="select-node" data-node="${node.id}" title="${esc(slotTitle)}">
        <div class="evo-medallion-disc">
          ${hexFrame}
          ${ringOverlay}
          <span class="evo-medallion-art">${getNodeGlyph(node.id, glyphSize)}</span>
          ${obsPip}
          ${gemHtml}
          ${statusPip}
        </div>
        <div class="evo-medallion-cap">
          <span class="evo-medallion-name">${esc(node.shortName)}</span>
          <span class="evo-medallion-cost">${costLine}</span>
        </div>
      </button>`;
    }).join('');

    return `
      <div class="evo-stage-head">
        <span class="evo-stage-title" style="color:${sub.color}">${getSubdomainGlyph(sub.id, 18)}<span>${esc(sub.name)}</span></span>
        <span class="evo-stage-hint">Double-click a glowing ready medallion to express</span>
      </div>
      <div class="evo-canvas-wrap evo-canvas-wrap--tree">
        <svg class="evo-tree-svg" viewBox="0 0 ${TREE_W} ${TREE_H}" preserveAspectRatio="none" aria-hidden="true">
          ${paths}
        </svg>
        ${medallions}
      </div>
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
          ${st.wallActive ? 'Shed Wall · Unlock Forms & R' : 'Rebuild Wall · +42% Armour'}
        </button>`;
      } else if (node.weaponId) {
        const equipped = st.equippedWeapon === node.weaponId;
        actionsHtml += `<button type="button" class="evo-primary-btn" data-action="equip-weapon" data-weapon="${node.weaponId}" ${equipped ? 'disabled' : ''}>
          ${equipped ? 'Equipped on X' : 'Equip Weapon (X)'}
        </button>`;
      } else if (node.id === 'shape_program') {
        actionsHtml += '<button type="button" class="evo-primary-btn" disabled>Expressed · Keys 1–4</button>';
      } else {
        actionsHtml += '<button type="button" class="evo-primary-btn" disabled>Gene Expressed ✓</button>';
      }
    } else if (info.status === 'ready') {
      actionsHtml += `<button type="button" class="evo-primary-btn" data-action="unlock-node" data-node="${node.id}">
        Express · ${info.cost} DNA
      </button>`;
    } else if (info.status === 'insufficient_dna') {
      const deficit = info.cost - st.dna;
      actionsHtml += `<button type="button" class="evo-primary-btn" disabled>
        Need ${deficit} more DNA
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
            return `<button type="button" class="evo-prereq-pill ${met ? 'is-met' : ''}" data-action="jump-node" data-node="${reqId}" title="Jump to prerequisite">
              ${getNodeGlyph(reqId, 14)}
              <span>${met ? '✓ ' : ''}${esc(req ? req.shortName : reqId)}</span>
            </button>`;
          }).join('')}
        </div>`;

    const honestyTitle = `${badge.label} · ${node.dateStamp}${node.honestySub ? `\n${node.honestySub}` : ''}\n${badge.meaning}`;
    const dnaCostHtml = info.status === 'unlocked'
      ? '<span class="evo-cost-num is-installed">Expressed</span>'
      : info.observed && info.baseCost > info.cost
        ? `<span class="evo-cost-num"><span class="evo-cost-strike">${info.baseCost}</span>${info.cost} DNA</span>`
        : `<span class="evo-cost-num">${info.cost} DNA</span>`;

    return `
      <div class="evo-insp-main" style="--sub-c:${sub.color}">
        <div class="evo-hero-stage">
          <div class="evo-hero-meta-top">
            <span class="evo-hero-tier">${getSubdomainGlyph(sub.id, 13)}<span>T${node.tier}${node.keystone ? ' · Keystone' : ''}</span></span>
            <span class="evo-honesty-chip" title="${esc(honestyTitle)}">
              ${getHonestyGem(badge.tone, 11)}
              <span>${esc(badge.label)}</span>
            </span>
          </div>
          <div class="evo-hero-ring">
            ${getNodeGlyph(node.id, 46)}
          </div>
          ${info.observed && info.status !== 'unlocked' ? '<span class="evo-hero-obs-tag">Observed · −25%</span>' : ''}
        </div>

        <div class="evo-insp-head">
          <h2 class="evo-insp-name">${esc(node.name)}</h2>
          <p class="evo-insp-hook">${esc(firstSentence(node.effectText))}</p>
        </div>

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
            <span class="evo-details-summary-l">${getHudGlyph('info', 13)}<span>Biology &amp; notes</span></span>
            <span class="evo-details-stamp">${esc(node.dateStamp)}</span>
          </summary>
          <div class="evo-details-body">
            ${node.honestySub ? `<p class="evo-details-sub">${esc(node.honestySub)}</p>` : ''}
            <p>${esc(node.summary)}</p>
            <p class="evo-details-trade"><strong>Trade-off:</strong> ${esc(node.tradeoff)}</p>
          </div>
        </details>

        <div class="evo-cost-panel">
          <div class="evo-cost-row">
            <span class="evo-cost-left">${getHudGlyph('dna', 13)}<span>Cost</span></span>
            ${dnaCostHtml}
          </div>
          <div class="evo-cost-row">
            <span class="evo-cost-left"><span>Proteome</span></span>
            <span>${esc(proteomeLabel)}</span>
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

      <div class="evo-gauges-footer" title="Live cell metrics including active form and proteome load">
        ${renderRadialGauge('Speed', mulLabel(stats.speedMul), stats.speedMul / 1.8, '#4ce0c0')}
        ${renderRadialGauge('Armour', pct(stats.armour), stats.armour / 0.85, '#45d6f0')}
        ${renderRadialGauge('Reach', mulLabel(stats.reachMul), stats.reachMul / 2.0, '#b78bfa')}
        ${renderRadialGauge('Uptake', mulLabel(stats.uptakeMul), stats.uptakeMul / 2.2, '#f2ba49')}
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
    if (typeof window !== 'undefined' && this._onKeyDown && this.bindEsc) {
      window.removeEventListener('keydown', this._onKeyDown);
    }
  }
}
