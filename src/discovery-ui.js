import {
  DISCOVERY_STAGES,
  EVOLUTION_NODE_LABELS,
  HONESTY_META,
  STAGE_LABELS,
  codonCipherFor,
  formatCodonRibbon,
  generateSpecimenPlateSvg,
} from './discovery.js';
import {
  getHonestyGem,
  getHudGlyph,
  getNodeGlyph,
} from './ui-glyphs.js';

// Codon Archival Plate Cabinet Codex, Interactive Drop Web & Quiet Optical Scanner UI.
// Etched Glass & Light optical language (ZERO backdrop-filter, ZERO 999px pills),
// zero per-frame drawer work when closed, and dirty-checked GPU transforms on reticle & tracker.

const STYLE_ID = 'codon-discovery-ui-styles';
const RING_RADIUS = 27;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const TOAST_DURATION_MS = 2500;
const SHUTTER_GLINT_MS = 120;

const TAB_ORDER = ['all', 'organism', 'dew', 'phenomenon', 'web', 'cheated'];

const BASE_COLORS = Object.freeze({
  A: '#6ad4bc',
  U: '#e5ba62',
  G: '#72cfe3',
  C: '#b394e6',
});

const FLOW_META = Object.freeze({
  o2: { label: 'O₂', color: '#72cfe3' },
  nutrient: { label: 'Nutrients', color: '#e5ba62' },
  predation: { label: 'Predation', color: '#e06c75' },
  symbiosis: { label: 'Symbiosis', color: '#6ad4bc' },
});

// Interactive Drop Web node layout (740 x 520 viewBox, 4 ecological strata, all 23 catalog entries).
const DROP_WEB_STRATA = Object.freeze([
  { y: 64, label: 'SUN & MENISCUS' },
  { y: 192, label: 'PHOTOTROPHS & BASE' },
  { y: 326, label: 'FORAGERS & SCHOOLS' },
  { y: 452, label: 'PREDATORS & PHAGES' },
]);

const DROP_WEB_NODES = Object.freeze([
  // Stratum 1 — Sun, Meniscus & Micro-Optics
  { id: 'solar_uv_focus', x: 86, y: 64, short: 'UV Focus' },
  { id: 'leaf_trichome', x: 204, y: 64, short: 'Trichome' },
  { id: 'pollen_grain', x: 322, y: 64, short: 'Pollen' },
  { id: 'mineral_crystal', x: 440, y: 64, short: 'Quartz' },
  { id: 'air_bubble', x: 558, y: 64, short: 'Air Bubble' },
  { id: 'nocturnal_anoxia', x: 668, y: 64, short: 'Anoxia' },

  // Stratum 2 — Phototrophs & Botanical Habitat Base
  { id: 'spirogyra_algae', x: 102, y: 192, short: 'Spirogyra' },
  { id: 'cyanobacterium', x: 224, y: 192, short: 'Synechococcus' },
  { id: 'pennate_diatom', x: 348, y: 192, short: 'Navicula' },
  { id: 'leaf_fragment', x: 468, y: 192, short: 'Leaf Cuticle' },
  { id: 'cellulose_fibre', x: 576, y: 192, short: 'Cellulose' },
  { id: 'organic_detritus', x: 676, y: 192, short: 'Biofilm' },

  // Stratum 3 — Foragers, Mutualists & Nocturnal Schools
  { id: 'endocytic_seal', x: 76, y: 326, short: 'Endocytosis' },
  { id: 'ecoli_rod', x: 186, y: 326, short: 'E. coli' },
  { id: 'coccus_cluster', x: 296, y: 326, short: 'Micrococcus' },
  { id: 'methylobacterium', x: 406, y: 326, short: 'Methylobact.' },
  { id: 'spirillum', x: 512, y: 326, short: 'Spirillum' },
  { id: 'vibrio_lux', x: 612, y: 326, short: 'Vibrio lux' },
  { id: 'quorum_bioluminescence', x: 696, y: 326, short: 'Quorum lux' },

  // Stratum 4 — Predators, Grazers & Parasites
  { id: 'bdellovibrio', x: 162, y: 452, short: 'Bdellovibrio' },
  { id: 'tetrahymena', x: 326, y: 452, short: 'Tetrahymena' },
  { id: 'amoeba', x: 488, y: 452, short: 'Amoeba' },
  { id: 'lytic_phage', x: 634, y: 452, short: 'T4 Phage' },
]);

const DROP_WEB_NODE_MAP = new Map(DROP_WEB_NODES.map((n) => [n.id, n]));

const DROP_WEB_EDGES = Object.freeze([
  // O₂ flows
  { from: 'solar_uv_focus', to: 'spirogyra_algae', type: 'o2' },
  { from: 'solar_uv_focus', to: 'cyanobacterium', type: 'o2' },
  { from: 'solar_uv_focus', to: 'pennate_diatom', type: 'o2' },
  { from: 'spirogyra_algae', to: 'ecoli_rod', type: 'o2' },
  { from: 'cyanobacterium', to: 'ecoli_rod', type: 'o2' },
  { from: 'pennate_diatom', to: 'methylobacterium', type: 'o2' },
  { from: 'air_bubble', to: 'nocturnal_anoxia', type: 'o2' },

  // Nutrient flows
  { from: 'pollen_grain', to: 'ecoli_rod', type: 'nutrient' },
  { from: 'pollen_grain', to: 'coccus_cluster', type: 'nutrient' },
  { from: 'leaf_fragment', to: 'methylobacterium', type: 'nutrient' },
  { from: 'organic_detritus', to: 'coccus_cluster', type: 'nutrient' },
  { from: 'organic_detritus', to: 'amoeba', type: 'nutrient' },
  { from: 'methylobacterium', to: 'ecoli_rod', type: 'nutrient' },
  { from: 'coccus_cluster', to: 'ecoli_rod', type: 'nutrient' },

  // Predation & parasitism flows
  { from: 'bdellovibrio', to: 'ecoli_rod', type: 'predation' },
  { from: 'bdellovibrio', to: 'spirillum', type: 'predation' },
  { from: 'tetrahymena', to: 'ecoli_rod', type: 'predation' },
  { from: 'tetrahymena', to: 'coccus_cluster', type: 'predation' },
  { from: 'tetrahymena', to: 'vibrio_lux', type: 'predation' },
  { from: 'amoeba', to: 'methylobacterium', type: 'predation' },
  { from: 'amoeba', to: 'coccus_cluster', type: 'predation' },
  { from: 'lytic_phage', to: 'ecoli_rod', type: 'predation' },
  { from: 'lytic_phage', to: 'vibrio_lux', type: 'predation' },

  // Symbiosis, shelter & signaling flows
  { from: 'leaf_trichome', to: 'solar_uv_focus', type: 'symbiosis' },
  { from: 'leaf_trichome', to: 'methylobacterium', type: 'symbiosis' },
  { from: 'cyanobacterium', to: 'endocytic_seal', type: 'symbiosis' },
  { from: 'cellulose_fibre', to: 'spirillum', type: 'symbiosis' },
  { from: 'mineral_crystal', to: 'spirillum', type: 'symbiosis' },
  { from: 'vibrio_lux', to: 'quorum_bioluminescence', type: 'symbiosis' },
  { from: 'nocturnal_anoxia', to: 'vibrio_lux', type: 'symbiosis' },
]);

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDist(d) {
  if (!Number.isFinite(d)) return '—';
  return d < 10 ? `${d.toFixed(1)} µm` : `${Math.round(d)} µm`;
}

function fmtSizeShort(sz) {
  if (sz === null || sz === undefined || sz === '') return '';
  if (typeof sz === 'number') return `${sz} µm`;
  const s = String(sz);
  const idx = s.indexOf('·');
  const head = (idx > 0 ? s.slice(0, idx) : s).trim();
  const m = head.match(/[\d.–-]+\s*µm/);
  return m ? m[0] : head.slice(0, 14);
}

function scaleLabelFor(entry) {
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

function firstSentence(text) {
  if (!text || typeof text !== 'string') return '';
  const clean = text.trim();
  const re = /([.!?])(?:\s+(?=[A-Z0-9“"'])|$)/g;
  let m;
  while ((m = re.exec(clean)) !== null) {
    const before = clean.slice(Math.max(0, m.index - 6), m.index);
    if (m[1] === '.' && /(?:^|[\s(])(?:[A-Z]|al|sp|spp|vs|ca|approx|dr|fig)$/i.test(before)) {
      continue;
    }
    return clean.slice(0, m.index + 1).trim();
  }
  return clean;
}

function categoryLabel(cat) {
  if (cat === 'dew') return 'Dew';
  if (cat === 'phenomenon') return 'Phenomenon';
  return 'Organism';
}

function visibleDateStamp(stamp) {
  const s = String(stamp || '').trim();
  if (!s || /^age unknown$/i.test(s)) return '';
  return s;
}

// 24h Circular Diurnal Clock Dial (SVG) in restrained optical hairlines.
function buildDiurnalDialSvg(dayAct, nightAct, unlocked) {
  const d = unlocked ? Math.max(0, Math.min(1, dayAct ?? 0.5)) : 0;
  const n = unlocked ? Math.max(0, Math.min(1, nightAct ?? 0.5)) : 0;
  const cx = 42;
  const cy = 42;
  const r = 29;

  const arcPath = (centerDeg, frac) => {
    if (frac <= 0.01) return '';
    const span = Math.max(18, frac * 162);
    const a0 = ((centerDeg - span * 0.5) * Math.PI) / 180;
    const a1 = ((centerDeg + span * 0.5) * Math.PI) / 180;
    const x0 = cx + r * Math.cos(a0);
    const y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy + r * Math.sin(a1);
    return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };

  const dayArc = arcPath(-90, d);
  const nightArc = arcPath(90, n);
  const dayPct = unlocked ? `${Math.round(d * 100)}%` : '—';
  const nightPct = unlocked ? `${Math.round(n * 100)}%` : '—';

  return `<svg class="cdx-dial-svg" viewBox="0 0 84 84" width="76" height="76" role="img" aria-label="Diurnal activity: Day ${dayPct}, Night ${nightPct}">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(4,10,15,0.8)" stroke="rgba(214,236,232,0.14)" stroke-width="2.6"/>
    <line x1="9" y1="${cy}" x2="14" y2="${cy}" stroke="rgba(214,236,232,0.28)" stroke-width="1"/>
    <line x1="70" y1="${cy}" x2="75" y2="${cy}" stroke="rgba(214,236,232,0.28)" stroke-width="1"/>
    ${dayArc ? `<path d="${dayArc}" fill="none" stroke="#e5ba62" stroke-width="3" stroke-linecap="butt" opacity="0.9"/>` : ''}
    ${nightArc ? `<path d="${nightArc}" fill="none" stroke="#b394e6" stroke-width="3" stroke-linecap="butt" opacity="0.88"/>` : ''}
    <circle cx="${cx}" cy="23.5" r="2.2" fill="#e5ba62" opacity="${unlocked ? '0.9' : '0.28'}"/>
    <path d="M43.4 58.2 A2.8 2.8 0 1 1 40.6 61.5 A2.2 2.2 0 0 0 43.4 58.2 Z" fill="#b394e6" opacity="${unlocked ? '0.88' : '0.28'}"/>
    <text x="${cx}" y="39" text-anchor="middle" font-size="9.5" font-weight="500" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#e5ba62">${dayPct}</text>
    <text x="${cx}" y="50" text-anchor="middle" font-size="9.5" font-weight="500" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#b394e6">${nightPct}</text>
  </svg>`;
}

// Visual A/U/G/C Codon Triplet Blocks (sharp 2px optical tiles).
function buildCodonBlocksHtml(codons, stage) {
  return codons
    .map((triplet, idx) => {
      const unlocked = idx === 0 || (idx === 1 && stage >= 1) || (idx === 2 && stage >= 2);
      if (!unlocked) {
        return `<div class="cdx-triplet locked">
          <div class="cdx-triplet-bars">
            <span class="cdx-nt-bar dim"></span>
            <span class="cdx-nt-bar dim"></span>
            <span class="cdx-nt-bar dim"></span>
          </div>
          <span class="cdx-triplet-txt">···</span>
        </div>`;
      }
      const chars = String(triplet).slice(0, 3).split('');
      return `<div class="cdx-triplet" title="Codon ${esc(triplet)}">
        <div class="cdx-triplet-bars">
          ${chars
            .map((ch) => {
              const col = BASE_COLORS[ch] || '#9ab2b6';
              return `<span class="cdx-nt-bar" style="--nt:${col}"><i>${esc(ch)}</i></span>`;
            })
            .join('')}
        </div>
      </div>`;
    })
    .join('');
}

// Visual 5-pip Threat Gauge.
function buildThreatGaugeHtml(entry, scanned) {
  if (!scanned) {
    return `<div class="cdx-threat-gauge locked">
      <div class="cdx-threat-pips">${'<span class="cdx-tpip"></span>'.repeat(5)}</div>
      <span class="cdx-threat-lbl">—</span>
    </div>`;
  }

  let pips = 0;
  let label = entry.category === 'dew' ? 'Habitat' : 'Benign';
  let tone = 'safe';

  if (typeof entry.threat === 'number') {
    if (entry.threat > 0) {
      pips = Math.max(1, Math.min(5, Math.round(entry.threat * 5)));
      if (pips >= 5) { label = 'Apex'; tone = 'danger'; }
      else if (pips === 4) { label = 'High'; tone = 'danger'; }
      else if (pips === 3) { label = 'Moderate'; tone = 'warn'; }
      else { label = 'Low'; tone = 'mild'; }
    }
  } else if (typeof entry.threat === 'string' && entry.threat.trim() && entry.threat.trim().toLowerCase() !== 'none') {
    pips = 3;
    tone = 'warn';
    const raw = entry.threat.trim();
    label = raw.length > 20 ? `${raw.slice(0, 19)}…` : raw;
  }

  const pipColors = ['#6ad4bc', '#8cc9a8', '#e5ba62', '#de9258', '#e06c75'];
  const bars = pipColors
    .map((c, i) => `<span class="cdx-tpip ${i < pips ? 'on' : ''}" style="--pc:${c};height:${6 + i * 2}px"></span>`)
    .join('');

  return `<div class="cdx-threat-gauge ${tone}">
    <div class="cdx-threat-pips">${bars}</div>
    <span class="cdx-threat-lbl">${esc(label)}</span>
  </div>`;
}

// Visual Split Diagrams (In Codon <-> Real Biology) for the Notes (Honesty) tab.
function buildCheatedDiagramSvg(id, side) {
  const isCodon = side === 'codon';
  const stroke = isCodon ? '#6ad4bc' : '#e5ba62';
  const accent = isCodon ? '#72cfe3' : '#b394e6';
  let art = '';

  switch (id) {
    case 'wallless_flagellar_motor':
      art = isCodon
        ? `<path d="M12 24 C20 14, 28 32, 36 22" fill="none" stroke="${accent}" stroke-width="1.6" stroke-linecap="round"/>
           <rect x="36" y="13" width="32" height="20" rx="10" fill="rgba(106,212,188,0.14)" stroke="${stroke}" stroke-width="1.4" stroke-dasharray="3 2"/>
           <circle cx="37" cy="23" r="4" fill="none" stroke="${accent}" stroke-width="1.3"/>`
        : `<path d="M12 24 C20 16, 28 30, 36 22" fill="none" stroke="${accent}" stroke-width="1.6" stroke-linecap="round"/>
           <rect x="35" y="11" width="34" height="24" rx="11" fill="none" stroke="${stroke}" stroke-width="2.2"/>
           <rect x="39" y="15" width="26" height="16" rx="8" fill="rgba(229,186,98,0.12)" stroke="${stroke}" stroke-width="0.9"/>
           <rect x="33" y="18" width="6" height="10" rx="1" fill="${accent}"/>`;
      break;
    case 'compressed_gene_install':
      art = isCodon
        ? `<circle cx="38" cy="23" r="13.5" fill="rgba(106,212,188,0.10)" stroke="${stroke}" stroke-width="1.3"/>
           <path d="M38 11.5 A11.5 11.5 0 0 1 49.5 23" fill="none" stroke="${accent}" stroke-width="2.1" stroke-linecap="round"/>
           <line x1="38" y1="23" x2="45" y2="17" stroke="#e6f0ee" stroke-width="1.5" stroke-linecap="round"/>
           <text x="58" y="26.5" font-size="8.5" font-weight="500" font-family="ui-monospace,monospace" fill="${stroke}">5s</text>`
        : `<path d="M12 25 Q26 17, 40 25 T68 23" fill="none" stroke="${stroke}" stroke-width="1.5"/>
           <circle cx="24" cy="22" r="4.8" fill="rgba(229,186,98,0.18)" stroke="${stroke}" stroke-width="1.15"/>
           <circle cx="40" cy="24" r="4.8" fill="rgba(229,186,98,0.18)" stroke="${stroke}" stroke-width="1.15"/>
           <circle cx="56" cy="22" r="4.8" fill="rgba(179,148,230,0.22)" stroke="${accent}" stroke-width="1.15"/>
           <text x="40" y="40" text-anchor="middle" font-size="7.8" font-family="ui-monospace,monospace" fill="#9ab2b6">~20 aa/s</text>`;
      break;
    case 'compact_ciliate_scale':
      art = isCodon
        ? `<rect x="14" y="20" width="14" height="7" rx="3.5" fill="${accent}" opacity="0.88"/>
           <ellipse cx="52" cy="23" rx="16" ry="10" fill="rgba(106,212,188,0.15)" stroke="${stroke}" stroke-width="1.4"/>
           <text x="40" y="41" text-anchor="middle" font-size="7.8" font-family="ui-monospace,monospace" fill="${stroke}">~3× frame</text>`
        : `<rect x="12" y="22" width="4" height="2" rx="1" fill="${accent}"/>
           <path d="M28 5 C56 2, 74 10, 76 23 C74 36, 56 44, 28 41 C22 34, 22 12, 28 5 Z" fill="rgba(229,186,98,0.15)" stroke="${stroke}" stroke-width="1.5"/>
           <text x="52" y="26" text-anchor="middle" font-size="8.2" font-weight="500" font-family="ui-monospace,monospace" fill="${stroke}">50×–100×</text>`;
      break;
    case 'wallless_bacterial_engulfment':
      art = isCodon
        ? `<path d="M16 23 C16 11, 34 9, 44 15 C38 19, 38 27, 44 31 C34 37, 16 35, 16 23 Z" fill="rgba(106,212,188,0.15)" stroke="${stroke}" stroke-width="1.4" stroke-dasharray="3 2"/>
           <circle cx="52" cy="23" r="8" fill="rgba(114,207,227,0.22)" stroke="${accent}" stroke-width="1.3"/>`
        : `<path d="M18 23 C18 11, 36 9, 46 15 C40 19, 40 27, 46 31 C36 37, 18 35, 18 23 Z" fill="rgba(229,186,98,0.14)" stroke="${stroke}" stroke-width="2"/>
           <circle cx="54" cy="23" r="7" fill="none" stroke="${accent}" stroke-width="1.4"/>
           <text x="40" y="42" text-anchor="middle" font-size="7.4" font-family="ui-monospace,monospace" fill="#9ab2b6">Planctomycetes</text>`;
      break;
    case 'local_oxygen_scaling':
      art = isCodon
        ? `<circle cx="28" cy="22" r="10" fill="rgba(114,207,227,0.16)" stroke="${accent}" stroke-width="1.3"/>
           <circle cx="54" cy="26" r="11" fill="rgba(224,108,117,0.16)" stroke="#e06c75" stroke-width="1.2" stroke-dasharray="3 2"/>
           <text x="28" y="25" text-anchor="middle" font-size="7.8" font-weight="500" fill="${accent}">O₂</text>`
        : `<line x1="12" y1="22" x2="68" y2="22" stroke="${stroke}" stroke-width="1.4" stroke-dasharray="4 3"/>
           <circle cx="22" cy="22" r="2.8" fill="${accent}"/>
           <circle cx="40" cy="22" r="2.8" fill="${accent}" opacity="0.58"/>
           <circle cx="58" cy="22" r="2.8" fill="${accent}" opacity="0.28"/>
           <text x="40" y="38" text-anchor="middle" font-size="7.4" font-family="ui-monospace,monospace" fill="${stroke}">100+ µm biofilm</text>`;
      break;
    case 'codon_chimera_tools':
      art = isCodon
        ? `<circle cx="18" cy="23" r="6" fill="rgba(106,212,188,0.18)" stroke="${stroke}" stroke-width="1.3"/>
           <line x1="24" y1="23" x2="58" y2="23" stroke="${accent}" stroke-width="1.5"/>
           <polygon points="58,18.5 67,23 58,27.5" fill="${accent}"/>`
        : `<path d="M14 25 Q24 14, 34 25" fill="none" stroke="${stroke}" stroke-width="1.5"/>
           <line x1="40" y1="12" x2="40" y2="34" stroke="rgba(214,236,232,0.26)" stroke-width="0.9" stroke-dasharray="2 2"/>
           <path d="M48 18 L54 15 M56 26 L64 24 M49 30 L57 31" stroke="${accent}" stroke-width="1.5" stroke-linecap="round"/>`;
      break;
    case 'visible_lux_and_caustics':
      art = isCodon
        ? `<circle cx="40" cy="23" r="16" fill="rgba(114,207,227,0.14)" stroke="${accent}" stroke-width="1" stroke-dasharray="3 3"/>
           <rect x="26" y="18" width="12" height="5" rx="2.5" fill="${stroke}"/>
           <rect x="42" y="24" width="12" height="5" rx="2.5" fill="${accent}"/>`
        : `<g fill="${stroke}" opacity="0.82">
             <circle cx="28" cy="18" r="1.9"/><circle cx="34" cy="16" r="1.9"/><circle cx="40" cy="18" r="1.9"/>
             <circle cx="46" cy="16" r="1.9"/><circle cx="52" cy="19" r="1.9"/><circle cx="31" cy="24" r="1.9"/>
             <circle cx="37" cy="23" r="1.9"/><circle cx="43" cy="24" r="1.9"/><circle cx="49" cy="25" r="1.9"/>
             <circle cx="34" cy="29" r="1.9"/><circle cx="41" cy="30" r="1.9"/><circle cx="47" cy="29" r="1.9"/>
           </g>
           <text x="40" y="42" text-anchor="middle" font-size="7.4" font-family="ui-monospace,monospace" fill="${stroke}">10⁶+ quorum</text>`;
      break;
    default:
      art = `<circle cx="40" cy="23" r="11" fill="rgba(106,212,188,0.16)" stroke="${stroke}" stroke-width="1.4"/>`;
      break;
  }

  return `<svg viewBox="0 0 80 46" width="68" height="39" aria-hidden="true">${art}</svg>`;
}

function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = /* css */ `
/* Etched Glass & Light Optical Codex Tokens */
.cdx-overlay,
.cdx-toast-host,
.cdx-corner-chip,
.cdx-drawer-backdrop {
  --c-ink: var(--ink, #e6f0ee);
  --c-dim: var(--ink-dim, #9ab2b6);
  --c-quiet: var(--ink-quiet, #6b838a);
  --c-line: var(--hairline, rgba(214, 236, 232, 0.16));
  --c-line-hi: var(--hairline-hi, rgba(214, 236, 232, 0.48));
  --c-plate: var(--plate, rgba(6, 13, 19, 0.90));
  --c-plate-soft: var(--plate-soft, rgba(6, 13, 19, 0.72));
  --c-plate-deep: color-mix(in srgb, var(--plate, rgba(6, 13, 19, 0.90)) 94%, #02060a);
  --c-atp: var(--accent-atp, #6ad4bc);
  --c-dna: var(--accent-dna, #e5ba62);
  --c-pmf: var(--accent-pmf, #b394e6);
  --c-danger: var(--accent-danger, #e06c75);
  --c-cyan: var(--accent-cyan, #72cfe3);
  --c-font: var(--font, "Avenir Next", "Helvetica Neue", Inter, "DejaVu Sans", sans-serif);
  --c-serif: var(--serif, "Iowan Old Style", Georgia, "Times New Roman", serif);
  --c-mono: var(--mono, ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace);
  --c-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --c-shadow: 0 1px 4px rgba(2, 7, 11, 0.92);
}

/* ----------------------------------------------------- Quiet Optical Reticle (Zero Box at Rest) */
.cdx-overlay {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 24;
  font-family: var(--c-font);
  color: var(--c-ink);
}

.cdx-reticle {
  position: fixed;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  will-change: transform, opacity;
  opacity: 0;
  transition: opacity 0.18s var(--c-ease);
}
.cdx-reticle.vis { opacity: 1; }

.cdx-reticle-core {
  position: absolute;
  left: -32px;
  top: -32px;
  width: 64px;
  height: 64px;
  pointer-events: auto;
  cursor: pointer;
  background: none;
  border: 0;
  padding: 0;
  outline: none;
}
.cdx-reticle-core svg {
  display: block;
  width: 64px;
  height: 64px;
  overflow: visible;
}
.cdx-reticle-brackets {
  stroke: rgba(230, 240, 238, 0.42);
  stroke-width: 0.9;
  fill: none;
  stroke-linecap: square;
  transition: stroke 0.16s var(--c-ease), stroke-width 0.16s var(--c-ease);
}
.cdx-reticle-core:hover .cdx-reticle-brackets {
  stroke: rgba(230, 240, 238, 0.78);
}
.cdx-reticle.scanning .cdx-reticle-brackets {
  stroke: var(--c-atp);
  stroke-width: 1.05;
}
.cdx-reticle-ring {
  fill: none;
  stroke: var(--c-atp);
  stroke-width: 1.25;
  stroke-linecap: butt;
  transform: rotate(-90deg);
  transform-origin: 32px 32px;
  opacity: 0;
  transition: opacity 0.14s var(--c-ease);
}
.cdx-reticle.scanning .cdx-reticle-ring {
  opacity: 0.92;
}

/* Single frameless monospace label — revealed ONLY while actively scanning */
.cdx-reticle-label {
  position: absolute;
  left: 0;
  top: 36px;
  transform: translateX(-50%);
  white-space: nowrap;
  pointer-events: none;
  font-family: var(--c-mono);
  font-size: 10.5px;
  font-weight: 400;
  letter-spacing: 0.05em;
  color: var(--c-ink);
  text-shadow: var(--c-shadow);
  opacity: 0;
  transition: opacity 0.16s var(--c-ease);
}
.cdx-reticle.scanning .cdx-reticle-label {
  opacity: 0.94;
}

/* Subtle 120ms optical shutter glint on photo retakes (zero toast spam) */
.cdx-shutter-glint {
  position: fixed;
  left: var(--gx, -9999px);
  top: var(--gy, -9999px);
  width: 56px;
  height: 56px;
  margin: -28px 0 0 -28px;
  border: 1px solid rgba(230, 240, 238, 0.88);
  border-radius: 2px;
  pointer-events: none;
  opacity: 0;
  transform: scale(1.08);
  transition: opacity 0.12s ease-out, transform 0.12s ease-out;
}
.cdx-shutter-glint.flash {
  opacity: 0.92;
  transform: scale(0.95);
}

/* ----------------------------------------------------- Whisper Hairline Tracker */
.cdx-sensor {
  position: fixed;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  opacity: 0;
  will-change: transform, opacity;
  transition: opacity 0.2s var(--c-ease);
}
.cdx-sensor.vis { opacity: 1; }

.cdx-sensor-ring {
  position: absolute;
  left: -14px;
  top: -14px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid var(--c-atp);
  transform-origin: center;
}
.cdx-sensor-arrow {
  position: absolute;
  left: -9px;
  top: -9px;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  transform-origin: center;
}
.cdx-sensor-arrow svg {
  width: 14px;
  height: 14px;
  fill: var(--c-atp);
}
.cdx-sensor-label {
  position: absolute;
  left: 18px;
  top: -8px;
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  font-family: var(--c-mono);
  font-size: 10.5px;
  font-weight: 400;
  color: var(--c-ink);
  white-space: nowrap;
  text-shadow: var(--c-shadow);
  font-variant-numeric: tabular-nums;
}
.cdx-sensor.flip-x .cdx-sensor-label {
  left: auto;
  right: 18px;
}
.cdx-sensor-label .cdx-s-dist {
  color: var(--c-atp);
}

.cdx-sensor-search {
  position: fixed;
  bottom: 18px;
  right: 18px;
  display: none;
  align-items: center;
  gap: 7px;
  padding: 2px 0 3px;
  border-bottom: 1px solid var(--c-line);
  font-family: var(--c-mono);
  font-size: 10.5px;
  font-weight: 400;
  letter-spacing: 0.04em;
  color: var(--c-dim);
  text-shadow: var(--c-shadow);
}
.cdx-sensor-search.vis { display: inline-flex; }
.cdx-pulse-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--c-atp);
  animation: cdx-pulse 2.2s ease-in-out infinite;
}
@keyframes cdx-pulse {
  0%, 100% { opacity: 0.36; }
  50% { opacity: 0.95; }
}

/* ----------------------------------------------------- Quiet Frameless Film-Plate Whisper Toast */
.cdx-toast-host {
  position: fixed;
  top: 48px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 32;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  pointer-events: none;
  font-family: var(--c-font);
}

.cdx-toast {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 4px 10px 5px 4px;
  border: 0;
  border-bottom: 1px solid var(--c-line-hi);
  background: var(--c-plate-soft);
  border-radius: 2px;
  color: var(--c-ink);
  cursor: pointer;
  pointer-events: auto;
  transform: translateY(-8px);
  opacity: 0;
  transition: transform 0.24s var(--c-ease), opacity 0.22s var(--c-ease);
}
.cdx-toast.show {
  transform: translateY(0);
  opacity: 1;
}
.cdx-toast-thumb {
  width: 36px;
  height: 36px;
  border-radius: 2px;
  overflow: hidden;
  flex: none;
  background: #060d13;
  border: 1px solid var(--c-line);
}
.cdx-toast-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cdx-toast-name {
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: 0.01em;
  color: var(--c-ink);
  white-space: nowrap;
  text-shadow: var(--c-shadow);
}
.cdx-toast-dna {
  font-family: var(--c-mono);
  font-size: 11px;
  font-weight: 500;
  color: var(--c-dna);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* ----------------------------------------------------- Corner Trigger (hidden when HUD owns dock) */
.cdx-corner-chip {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 26;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px;
  border-radius: 2px;
  border: 1px solid var(--c-line);
  background: var(--c-plate);
  color: var(--c-ink);
  font: 500 11px/1 var(--c-font);
  letter-spacing: 0.06em;
  cursor: pointer;
  pointer-events: auto;
  transition: border-color 0.16s var(--c-ease);
}
.cdx-corner-chip:hover { border-color: var(--c-line-hi); }
.cdx-corner-chip .cdx-chip-count {
  font-family: var(--c-mono);
  color: var(--c-atp);
  font-variant-numeric: tabular-nums;
}
.cdx-corner-chip .cdx-chip-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--c-dna);
  display: none;
}
.cdx-corner-chip.has-new .cdx-chip-dot { display: inline-block; }

/* ----------------------------------------------------- Sharp 2px Honesty Tag */
.cdx-honesty-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 6px 2px 5px;
  border-radius: 2px;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.03em;
  white-space: nowrap;
  border: 1px solid var(--c-line);
  background: rgba(6, 13, 19, 0.72);
  color: var(--c-dim);
}
.cdx-honesty-tag svg { display: block; flex: none; }
.cdx-honesty-tag.established { border-color: rgba(106, 212, 188, 0.34); color: var(--c-atp); }
.cdx-honesty-tag.debated { border-color: rgba(229, 186, 98, 0.36); color: var(--c-dna); }
.cdx-honesty-tag.hypothesis { border-color: rgba(179, 148, 230, 0.36); color: var(--c-pmf); }
.cdx-honesty-tag.staging { border-color: rgba(214, 152, 104, 0.38); color: #dfb18c; }
.cdx-honesty-tag.invention { border-color: rgba(224, 108, 117, 0.38); color: #e89aa1; }
.cdx-honesty-tag.road { border-color: rgba(199, 140, 192, 0.38); color: #d8a8d2; }

/* ----------------------------------------------------- Archival Plate Cabinet Modal */
.cdx-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 75;
  display: none;
  place-items: center;
  padding: 16px;
  background: var(--plate-veil, rgba(4, 9, 14, 0.74));
  font-family: var(--c-font);
  font-weight: 400;
  color: var(--c-ink);
  user-select: none;
}
.cdx-drawer-backdrop.open { display: grid; }

.cdx-drawer {
  width: min(1180px, 100%);
  height: min(748px, calc(100vh - 32px));
  display: flex;
  flex-direction: column;
  border-radius: 2px;
  background: var(--c-plate);
  border: 1px solid var(--c-line);
  overflow: hidden;
}

/* Single 44px Hairline Header Bar (Title · Tabs · Replay · Close) */
.cdx-header {
  height: 44px;
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  gap: 14px;
  padding: 0 16px;
  border-bottom: 1px solid var(--c-line);
  background: var(--c-plate-deep);
  flex: none;
}
.cdx-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}
.cdx-kicker {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--c-ink);
}
.cdx-dot-sep {
  color: var(--c-quiet);
  font-size: 11px;
}
.cdx-count {
  font-family: var(--c-mono);
  font-size: 11px;
  color: var(--c-dim);
  font-variant-numeric: tabular-nums;
}

.cdx-tabs {
  display: flex;
  align-items: stretch;
  gap: 2px;
  overflow-x: auto;
  scrollbar-width: none;
}
.cdx-tabs::-webkit-scrollbar { display: none; }

.cdx-tab {
  display: inline-flex;
  align-items: center;
  padding: 0 10px;
  border: 0;
  border-bottom: 1.5px solid transparent;
  background: transparent;
  color: var(--c-quiet);
  font: 400 11.5px/1 var(--c-font);
  letter-spacing: 0.04em;
  cursor: pointer;
  white-space: nowrap;
  transition: color 0.16s var(--c-ease), border-color 0.16s var(--c-ease);
}
.cdx-tab:hover { color: var(--c-dim); }
.cdx-tab.active {
  color: var(--c-ink);
  font-weight: 500;
  border-bottom-color: var(--c-atp);
}

.cdx-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: none;
}
.cdx-active-track {
  display: none;
  align-items: center;
  gap: 6px;
  font-family: var(--c-mono);
  font-size: 10.5px;
  color: var(--c-atp);
}
.cdx-active-track.vis { display: inline-flex; }
.cdx-active-track button {
  border: 0;
  background: none;
  color: var(--c-quiet);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  padding: 0 2px;
}
.cdx-active-track button:hover { color: var(--c-ink); }

.cdx-morning-btn {
  display: none;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 9px;
  border-radius: 2px;
  border: 1px solid var(--c-line);
  background: transparent;
  color: var(--c-dim);
  font: 400 10.5px/1 var(--c-font);
  letter-spacing: 0.04em;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.16s var(--c-ease), color 0.16s var(--c-ease);
}
.cdx-morning-btn.vis { display: inline-flex; }
.cdx-morning-btn:hover {
  border-color: var(--c-line-hi);
  color: var(--c-ink);
}

.cdx-close-btn {
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 2px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--c-dim);
  font: 300 19px/1 var(--c-font);
  cursor: pointer;
  transition: color 0.16s var(--c-ease), border-color 0.16s var(--c-ease);
}
.cdx-close-btn:hover {
  color: var(--c-ink);
  border-color: var(--c-line);
}

/* Main Split Workspace */
.cdx-main {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.54fr) minmax(308px, 0.88fr);
}

.cdx-grid-pane {
  overflow-y: auto;
  padding: 16px 18px 20px;
  border-right: 1px solid var(--c-line);
}
.cdx-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 10px;
}
.cdx-empty {
  padding: 36px 20px;
  text-align: center;
  color: var(--c-quiet);
  font-size: 12px;
}

/* Archival Specimen Plate Card (Zero Corner Badges — Only 3 Tiny Stage Dots) */
.cdx-card {
  position: relative;
  display: flex;
  flex-direction: column;
  text-align: left;
  padding: 0;
  border-radius: 2px;
  border: 1px solid var(--c-line);
  background: var(--c-plate-deep);
  color: var(--c-ink);
  overflow: hidden;
  cursor: pointer;
  transition: border-color 0.16s var(--c-ease), transform 0.16s var(--c-ease);
}
.cdx-card:hover {
  border-color: var(--c-line-hi);
  transform: translateY(-1px);
}
.cdx-card.selected {
  border-color: var(--c-atp);
}
.cdx-card-plate {
  position: relative;
  width: 100%;
  aspect-ratio: 160 / 112;
  background: #060d13;
  overflow: hidden;
}
.cdx-card-plate img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cdx-stage-dots {
  position: absolute;
  top: 6px;
  right: 6px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  pointer-events: none;
}
.cdx-sdot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: rgba(214, 236, 232, 0.16);
}
.cdx-sdot.s1 { background: var(--c-cyan); }
.cdx-sdot.s2 { background: var(--c-atp); }
.cdx-sdot.s3 { background: var(--c-pmf); }

.cdx-card-foot {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  background: var(--c-plate-deep);
  border-top: 1px solid rgba(214, 236, 232, 0.08);
}
.cdx-card-name {
  font-size: 11px;
  font-weight: 500;
  color: var(--c-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.cdx-card-name.muted {
  font-weight: 400;
  color: var(--c-quiet);
  letter-spacing: 0.04em;
}
.cdx-card-um {
  font-family: var(--c-mono);
  font-size: 9.5px;
  color: var(--c-quiet);
  white-space: nowrap;
  flex: none;
}

/* ----------------------------------------------------- Interactive Drop Web Pane */
.cdx-web-pane {
  display: none;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--c-line);
  background: radial-gradient(circle at 48% 36%, rgba(12, 26, 36, 0.88), rgba(4, 10, 15, 0.98));
}
.cdx-web-bar {
  display: flex;
  align-items: center;
  padding: 8px 16px;
  border-bottom: 1px solid var(--c-line);
  background: var(--c-plate-deep);
}
.cdx-web-legend {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
.cdx-flow-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 0;
  border: 0;
  border-bottom: 1px solid transparent;
  background: transparent;
  color: var(--c-quiet);
  font: 400 11px/1 var(--c-font);
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: color 0.15s var(--c-ease), border-color 0.15s var(--c-ease);
}
.cdx-flow-btn:hover { color: var(--c-dim); }
.cdx-flow-btn.active {
  color: var(--c-ink);
  border-bottom-color: var(--fc, var(--c-atp));
}
.cdx-flow-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--fc, var(--c-atp));
}
.cdx-web-canvas {
  flex: 1;
  min-height: 0;
  padding: 8px 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: auto;
}
.cdx-web-svg {
  width: 100%;
  height: 100%;
  max-height: 580px;
  display: block;
}
.cdx-web-node { cursor: pointer; }
.cdx-web-node:hover .cdx-web-node-ring {
  stroke: var(--c-atp);
  stroke-width: 1.8;
}
.cdx-web-node.selected .cdx-web-node-ring {
  stroke: var(--c-ink);
  stroke-width: 2;
}
.cdx-web-edge { transition: opacity 0.16s var(--c-ease); }

/* ----------------------------------------------------- Archival Specimen Inspector */
.cdx-inspector {
  overflow-y: auto;
  padding: 16px 18px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--c-plate-deep);
}
.cdx-inspector > * { flex-shrink: 0; }

.cdx-plate-hero {
  position: relative;
  width: 100%;
  aspect-ratio: 160 / 112;
  max-height: 206px;
  border-radius: 2px;
  overflow: hidden;
  border: 1px solid var(--c-line);
  background: #060d13;
}
.cdx-plate-hero img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.cdx-plate-hero.live-photo img { object-fit: cover; }

.cdx-plate-scale {
  position: absolute;
  right: 10px;
  bottom: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  pointer-events: none;
  font-family: var(--c-mono);
  font-size: 9px;
  font-weight: 500;
  color: var(--c-ink);
  text-shadow: var(--c-shadow);
}
.cdx-plate-scale-bar {
  width: 26px;
  height: 4px;
  border: 1px solid rgba(230, 240, 238, 0.8);
  border-top: 0;
}

.cdx-insp-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cdx-insp-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.cdx-insp-name {
  margin: 0;
  font-size: 16.5px;
  font-weight: 500;
  color: var(--c-ink);
  line-height: 1.22;
  letter-spacing: 0.01em;
}
.cdx-insp-size {
  font-family: var(--c-mono);
  font-size: 10.5px;
  font-weight: 400;
  color: var(--c-dim);
  white-space: nowrap;
}
.cdx-insp-subrow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}
.cdx-insp-latin {
  font-family: var(--c-serif);
  font-size: 13px;
  font-style: italic;
  color: var(--c-dim);
}

/* Telemetry Strip (24h Dial + Codon Triplets + Threat) */
.cdx-telemetry {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 12px;
  padding: 10px;
  border-radius: 2px;
  background: rgba(6, 13, 19, 0.72);
  border: 1px solid var(--c-line);
  align-items: center;
}
.cdx-dial-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.cdx-dial-svg { display: block; }
.cdx-mini-lbl {
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--c-quiet);
}

.cdx-tele-right {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
}
.cdx-codon-blocks {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.cdx-triplet {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 5px;
  border-radius: 2px;
  background: rgba(4, 10, 15, 0.85);
  border: 1px solid var(--c-line);
}
.cdx-triplet.locked { opacity: 0.42; border-style: dashed; }
.cdx-triplet-bars {
  display: flex;
  align-items: flex-end;
  gap: 3px;
}
.cdx-nt-bar {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.cdx-nt-bar::before {
  content: '';
  display: block;
  width: 9px;
  height: 4px;
  border-radius: 1px;
  background: var(--nt, var(--c-cyan));
}
.cdx-nt-bar.dim::before { background: rgba(214, 236, 232, 0.18); }
.cdx-nt-bar i {
  font-style: normal;
  font-family: var(--c-mono);
  font-size: 9px;
  font-weight: 500;
  color: var(--nt, var(--c-ink));
  line-height: 1;
}
.cdx-triplet-txt {
  font-family: var(--c-mono);
  font-size: 9px;
  color: var(--c-quiet);
  line-height: 1;
}

.cdx-threat-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cdx-threat-gauge {
  display: flex;
  align-items: center;
  gap: 7px;
}
.cdx-threat-pips {
  display: flex;
  align-items: flex-end;
  gap: 2.5px;
  height: 14px;
}
.cdx-tpip {
  width: 4px;
  height: 8px;
  border-radius: 1px;
  background: rgba(214, 236, 232, 0.14);
}
.cdx-tpip.on { background: var(--pc, var(--c-dna)); }
.cdx-threat-lbl {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--c-dim);
}
.cdx-threat-gauge.safe .cdx-threat-lbl { color: var(--c-atp); }
.cdx-threat-gauge.warn .cdx-threat-lbl { color: var(--c-dna); }
.cdx-threat-gauge.danger .cdx-threat-lbl { color: var(--c-danger); }

.cdx-role-plain {
  font-size: 10.5px;
  color: var(--c-quiet);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Concise 1-line summary / quiet unresolved cue */
.cdx-obs-line {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--c-ink);
}
.cdx-unresolved-cue {
  margin: 0;
  padding-top: 6px;
  border-top: 1px solid var(--c-line);
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--c-quiet);
}

/* Collapsible Field Notes */
.cdx-details {
  border-radius: 2px;
  border: 1px solid var(--c-line);
  background: rgba(6, 13, 19, 0.55);
  overflow: hidden;
}
.cdx-details summary {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  font-size: 11px;
  font-weight: 500;
  color: var(--c-dim);
  cursor: pointer;
  list-style: none;
}
.cdx-details summary::-webkit-details-marker { display: none; }
.cdx-details summary:hover { color: var(--c-ink); }
.cdx-details summary svg { display: block; width: 12px; height: 12px; color: var(--c-atp); flex: none; }
.cdx-details-caret {
  margin-left: auto;
  font-size: 9px;
  color: var(--c-quiet);
  transition: transform 0.16s var(--c-ease);
}
.cdx-details[open] .cdx-details-caret { transform: rotate(90deg); }
.cdx-details-body {
  padding: 0 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  border-top: 1px solid var(--c-line);
}
.cdx-detail-block {
  padding-top: 7px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.cdx-detail-block strong {
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--c-atp);
}
.cdx-detail-block p {
  margin: 0;
  font-size: 11px;
  line-height: 1.48;
  color: var(--c-dim);
}

/* Clickable Knowledge-Gate Evolution Links */
.cdx-kg-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cdx-kg-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.cdx-evo-medallion {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px 6px 6px;
  border-radius: 2px;
  border: 1px solid var(--c-line);
  background: rgba(6, 13, 19, 0.72);
  color: var(--c-ink);
  text-align: left;
  cursor: default;
  transition: border-color 0.16s var(--c-ease);
}
.cdx-evo-medallion.clickable { cursor: pointer; }
.cdx-evo-medallion.clickable:hover { border-color: var(--c-dna); }
.cdx-evo-medallion.unlocked {
  border-color: rgba(229, 186, 98, 0.36);
  background: rgba(229, 186, 98, 0.06);
}
.cdx-evo-icon {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #060d13;
  border: 1px solid var(--c-line);
  flex: none;
}
.cdx-evo-medallion:not(.unlocked) .cdx-evo-icon { opacity: 0.48; filter: grayscale(0.8); }
.cdx-evo-medallion.unlocked .cdx-evo-icon { border-color: rgba(229, 186, 98, 0.55); }
.cdx-evo-icon svg { display: block; width: 20px; height: 20px; }
.cdx-evo-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.cdx-evo-lbl {
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1.2;
  color: var(--c-ink);
  overflow-wrap: break-word;
}
.cdx-evo-disc {
  font-family: var(--c-mono);
  font-size: 9px;
  color: var(--c-dna);
}

.cdx-actions {
  margin-top: auto;
  padding-top: 4px;
}
.cdx-track-btn {
  width: 100%;
  padding: 8px 12px;
  border-radius: 2px;
  border: 1px solid var(--c-atp);
  background: rgba(106, 212, 188, 0.12);
  color: var(--c-ink);
  font: 500 11.5px/1 var(--c-font);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background 0.16s var(--c-ease), border-color 0.16s var(--c-ease);
}
.cdx-track-btn:hover { background: rgba(106, 212, 188, 0.22); }
.cdx-track-btn.tracking {
  border-color: var(--c-danger);
  background: rgba(224, 108, 117, 0.12);
  color: var(--c-ink);
}

/* ----------------------------------------------------- Notes (Honesty) Tab */
.cdx-cheated-pane {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 16px 14px;
  display: flex;
  flex-direction: column;
}
.cdx-cheated-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 9px;
}
.cdx-cheat-card {
  padding: 9px 12px;
  border-radius: 2px;
  background: var(--c-plate-deep);
  border: 1px solid var(--c-line);
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.cdx-cheat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cdx-cheat-head h3 {
  margin: 0;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--c-ink);
}
.cdx-cheat-split {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 2px;
  background: #060d13;
  border: 1px solid rgba(214, 236, 232, 0.10);
}
.cdx-cheat-side {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.cdx-cheat-side svg { display: block; }
.cdx-cheat-side span {
  font-size: 8.5px;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--c-quiet);
}
.cdx-cheat-side.codon span { color: var(--c-atp); }
.cdx-cheat-side.bio span { color: var(--c-dna); }
.cdx-cheat-bridge {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  color: var(--c-quiet);
  font-size: 11px;
}
.cdx-cheat-bullets {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cdx-cheat-bullets li {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr);
  align-items: baseline;
  gap: 8px;
  font-size: 10.8px;
  line-height: 1.38;
  color: var(--c-dim);
}
.cdx-cb-tag {
  font-family: var(--c-mono);
  font-size: 9.2px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.cdx-cb-tag.codon { color: var(--c-atp); }
.cdx-cb-tag.bio { color: var(--c-dna); }

@media (max-height: 675px) {
  .cdx-cheated-pane {
    padding-bottom: 24px;
    -webkit-mask-image: linear-gradient(to bottom, #000 91%, transparent 100%);
    mask-image: linear-gradient(to bottom, #000 91%, transparent 100%);
  }
}

@media (max-width: 960px), (max-height: 620px) {
  .cdx-drawer-backdrop { padding: 8px; }
  .cdx-drawer { height: min(748px, calc(100vh - 16px)); }
  .cdx-header { padding: 0 10px; gap: 8px; }
  .cdx-main {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto;
    overflow-y: auto;
  }
  .cdx-grid-pane,
  .cdx-web-pane {
    border-right: 0;
    border-bottom: 1px solid var(--c-line);
    min-height: 150px;
    max-height: 250px;
  }
  .cdx-inspector {
    min-height: 0;
    overflow-y: visible;
    padding: 14px 16px 18px;
  }
  .cdx-plate-hero { max-height: 165px; }
  .cdx-cheated-grid { grid-template-columns: 1fr; }
}
`;
  document.head.appendChild(style);
}

export class DiscoveryUI {
  constructor(discovery, options = {}) {
    this.discovery = discovery;
    this.evolution = options.evolution || discovery?.evolution || null;
    this.audio = options.audio || null;
    this.onBeforeOpen = typeof options.onBeforeOpen === 'function' ? options.onBeforeOpen : null;
    this.onToggleOpen = typeof options.onToggleOpen === 'function' ? options.onToggleOpen : null;
    this.onScanRequest = typeof options.onScanRequest === 'function' ? options.onScanRequest : null;
    this.onOpenTree = typeof options.onOpenTree === 'function' ? options.onOpenTree : null;
    this.onPlayMorning = typeof options.onPlayMorning === 'function' ? options.onPlayMorning : null;
    this.bindKeys = options.bindKeys !== false;
    this.showCornerChip = options.showCornerChip !== false;

    this._container = options.container || (typeof document !== 'undefined' ? document.body : null);
    this._open = false;
    this._activeTab = 'all'; // 'all' | 'organism' | 'dew' | 'phenomenon' | 'web' | 'cheated'
    this._webFlowFilter = 'all'; // 'all' | 'o2' | 'nutrient' | 'predation' | 'symbiosis'
    this._selectedId = null;
    this._unreadCount = 0;

    // Reticle & tracker dirty-check state (zero DOM writes when stationary/hidden)
    this._rVis = false;
    this._rx = -9999;
    this._ry = -9999;
    this._rLabel = '';
    this._rProg = -1;
    this._rScanning = false;

    this._tVis = false;
    this._tx = -9999;
    this._ty = -9999;
    this._tAngle = -9999;
    this._tKey = '';
    this._tDist = '';
    this._tOffscreen = null;
    this._tFlip = false;
    this._tSearchVis = false;
    this._tSearchName = '';
    this._tLastPulse = -1;

    // Toast queue & shutter glint timer
    this._toastQueue = [];
    this._activeToast = null;
    this._toastTimer = null;
    this._toastExitTimer = null;
    this._shutterTimer = null;

    this._unsubs = [];
    this._dom = {};

    if (this._container && typeof document !== 'undefined') {
      injectStyles();
      this._buildDom();
      this._bindEvents();
      this._refreshCornerChip();
    }
  }

  setAudio(audio) {
    this.audio = audio || null;
  }

  setOnPlayMorning(fn) {
    this.onPlayMorning = typeof fn === 'function' ? fn : null;
    if (this._open) this.renderDrawer();
  }

  _buildDom() {
    // 1. Live world overlay: quiet hairline 4-corner bracket + shutter glint + tracker
    const overlay = document.createElement('div');
    overlay.className = 'cdx-overlay';
    overlay.innerHTML = `
      <div class="cdx-reticle" aria-hidden="true">
        <button type="button" class="cdx-reticle-core" title="Scan specimen (V)">
          <svg viewBox="0 0 64 64">
            <path class="cdx-reticle-brackets" d="M12 20 V12 H20 M44 12 H52 V20 M12 44 V52 H20 M44 52 H52 V44"/>
            <circle class="cdx-reticle-ring" cx="32" cy="32" r="${RING_RADIUS}" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${RING_CIRCUMFERENCE.toFixed(2)}"/>
          </svg>
        </button>
        <div class="cdx-reticle-label"></div>
      </div>
      <div class="cdx-shutter-glint" aria-hidden="true"></div>
      <div class="cdx-sensor" aria-hidden="true">
        <div class="cdx-sensor-ring"></div>
        <div class="cdx-sensor-arrow">
          <svg viewBox="0 0 24 24"><path d="M18 12 L7 5 L10 12 L7 19 Z"/></svg>
        </div>
        <div class="cdx-sensor-label">
          <span class="cdx-s-name"></span>
          <span class="cdx-s-dist"></span>
        </div>
      </div>
      <div class="cdx-sensor-search" aria-live="polite">
        <span class="cdx-pulse-dot"></span>
        <span class="cdx-ss-text"></span>
      </div>`;
    this._container.appendChild(overlay);

    // 2. Top-center Frameless Film-Plate Whisper Toast Host (zero sight ping!)
    const toastHost = document.createElement('div');
    toastHost.className = 'cdx-toast-host';
    toastHost.setAttribute('aria-live', 'polite');
    this._container.appendChild(toastHost);

    // 3. Optional Corner Codex trigger (hidden when hud.js owns the bottom dock)
    const cornerChip = document.createElement('button');
    cornerChip.type = 'button';
    cornerChip.className = 'cdx-corner-chip';
    cornerChip.innerHTML = `
      <span class="cdx-chip-dot"></span>
      ${getHudGlyph('codex', 15)}
      <span>Codex</span>
      <span class="cdx-chip-count">0/0</span>`;
    if (!this.showCornerChip) cornerChip.style.display = 'none';
    this._container.appendChild(cornerChip);

    // 4. Archival Plate Cabinet Modal (Single 44px Hairline Header — zero search/filter chrome)
    const backdrop = document.createElement('div');
    backdrop.className = 'cdx-drawer-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Field Codex');
    backdrop.innerHTML = `
      <div class="cdx-drawer">
        <header class="cdx-header">
          <div class="cdx-header-left">
            <span class="cdx-kicker">Codex</span>
            <span class="cdx-dot-sep">·</span>
            <span class="cdx-count"></span>
          </div>
          <nav class="cdx-tabs" role="tablist"></nav>
          <div class="cdx-header-right">
            <span class="cdx-active-track">
              <span class="cdx-pulse-dot"></span>
              <span class="cdx-at-text"></span>
              <button type="button" class="cdx-at-clear" title="Stop tracking" aria-label="Stop tracking">×</button>
            </span>
            <button type="button" class="cdx-morning-btn" title="Replay First Morning">First Morning</button>
            <button type="button" class="cdx-close-btn" aria-label="Close Codex" title="Close (J / Esc)">×</button>
          </div>
        </header>
        <div class="cdx-main">
          <div class="cdx-grid-pane"><div class="cdx-grid"></div></div>
          <div class="cdx-web-pane"></div>
          <div class="cdx-inspector"></div>
        </div>
        <div class="cdx-cheated-pane" style="display:none"></div>
      </div>`;
    this._container.appendChild(backdrop);

    this._dom = {
      overlay,
      reticle: overlay.querySelector('.cdx-reticle'),
      reticleCore: overlay.querySelector('.cdx-reticle-core'),
      reticleRing: overlay.querySelector('.cdx-reticle-ring'),
      reticleLabel: overlay.querySelector('.cdx-reticle-label'),
      shutterGlint: overlay.querySelector('.cdx-shutter-glint'),
      sensor: overlay.querySelector('.cdx-sensor'),
      sensorRing: overlay.querySelector('.cdx-sensor-ring'),
      sensorArrow: overlay.querySelector('.cdx-sensor-arrow'),
      sensorName: overlay.querySelector('.cdx-s-name'),
      sensorDist: overlay.querySelector('.cdx-s-dist'),
      sensorSearch: overlay.querySelector('.cdx-sensor-search'),
      sensorSearchText: overlay.querySelector('.cdx-ss-text'),
      toastHost,
      cornerChip,
      chipCount: cornerChip.querySelector('.cdx-chip-count'),
      backdrop,
      drawer: backdrop.querySelector('.cdx-drawer'),
      count: backdrop.querySelector('.cdx-count'),
      tabs: backdrop.querySelector('.cdx-tabs'),
      activeTrack: backdrop.querySelector('.cdx-active-track'),
      activeTrackText: backdrop.querySelector('.cdx-at-text'),
      activeTrackClear: backdrop.querySelector('.cdx-at-clear'),
      morningBtn: backdrop.querySelector('.cdx-morning-btn'),
      closeBtn: backdrop.querySelector('.cdx-close-btn'),
      mainSplit: backdrop.querySelector('.cdx-main'),
      gridPane: backdrop.querySelector('.cdx-grid-pane'),
      grid: backdrop.querySelector('.cdx-grid'),
      webPane: backdrop.querySelector('.cdx-web-pane'),
      inspector: backdrop.querySelector('.cdx-inspector'),
      cheatedPane: backdrop.querySelector('.cdx-cheated-pane'),
    };
  }

  _bindEvents() {
    this._onReticlePointerDown = (e) => {
      e.stopPropagation();
    };
    this._onReticleClick = (e) => {
      e.stopPropagation();
      if (this.onScanRequest) this.onScanRequest(this.discovery?._lockedTarget?.catalogId || null);
      this.discovery?.triggerClickScan?.();
    };
    this._dom.reticleCore.addEventListener('pointerdown', this._onReticlePointerDown);
    this._dom.reticleCore.addEventListener('click', this._onReticleClick);

    this._onCornerClick = () => this.toggle();
    this._dom.cornerChip.addEventListener('click', this._onCornerClick);

    this._onCloseClick = () => this.close();
    this._dom.closeBtn.addEventListener('click', this._onCloseClick);

    this._onBackdropClick = (e) => {
      if (e.target === this._dom.backdrop) this.close();
    };
    this._dom.backdrop.addEventListener('click', this._onBackdropClick);

    this._onClearTrack = () => {
      this.discovery?.setTracked?.(null);
      this.audio?.playUiTick?.();
      if (this._open) this.renderDrawer();
    };
    this._dom.activeTrackClear.addEventListener('click', this._onClearTrack);

    this._onMorningClick = () => {
      if (!this.onPlayMorning) return;
      this.audio?.playUiTick?.();
      this.close();
      this.onPlayMorning();
    };
    this._dom.morningBtn.addEventListener('click', this._onMorningClick);

    // Keyboard: modal Arrow/Enter/[ ] navigation whenever open; J/K/Escape when bindKeys is true.
    this._onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (this.bindKeys) {
        if (e.code === 'KeyJ' || e.code === 'KeyK') {
          e.preventDefault();
          this.toggle();
          return;
        }
        if (e.code === 'Escape' && this._open) {
          e.preventDefault();
          e.stopPropagation();
          this.close();
          return;
        }
      }

      if (!this._open) return;

      if (e.key === '[') {
        e.preventDefault();
        const idx = TAB_ORDER.indexOf(this._activeTab);
        this._activeTab = TAB_ORDER[(idx - 1 + TAB_ORDER.length) % TAB_ORDER.length];
        this.audio?.playUiTick?.('select');
        this.renderDrawer();
        return;
      }
      if (e.key === ']') {
        e.preventDefault();
        const idx = TAB_ORDER.indexOf(this._activeTab);
        this._activeTab = TAB_ORDER[(idx + 1) % TAB_ORDER.length];
        this.audio?.playUiTick?.('select');
        this.renderDrawer();
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (this._activeTab === 'cheated') return;
        e.preventDefault();
        this._navigateArrow(e.key);
        return;
      }

      if (e.key === 'Enter') {
        const inModal = Boolean(this._dom.drawer && this._dom.drawer.contains(e.target));
        // Allow native clicks ONLY when the user specifically focused a non-card button INSIDE the drawer
        if (tag === 'BUTTON' && inModal && !e.target.dataset.id) return;
        if (!inModal && typeof e.target?.blur === 'function') {
          e.target.blur();
        }
        e.preventDefault();
        e.stopPropagation();
        if (!this._selectedId || this._activeTab === 'cheated') return;
        const entry = this.discovery?.getEntry?.(this._selectedId);
        if (!entry) return;
        const canTrack = entry.stage >= DISCOVERY_STAGES.SIGHTED && entry.category !== 'phenomenon';
        if (canTrack) {
          this.discovery.setTracked(entry.tracked ? null : entry.id);
          this.audio?.playUiTick?.('select');
          this.renderDrawer();
        }
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this._onKeyDown);
    }

    // Subscribe to DiscoverySystem events (zero sight pings, zero photo retake toasts).
    if (this.discovery?.on) {
      this._unsubs.push(
        this.discovery.on('discover', (payload) => {
          this._unreadCount++;
          this._refreshCornerChip();
          this.audio?.playDiscover?.(Boolean(payload.isSequenced));
          this.showToast(payload);
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('photo', () => {
          // Subtle 120ms shutter glint instead of toast spam on retakes
          this._flashShutterGlint();
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('sight', () => {
          this._refreshCornerChip();
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('snapshot', (payload) => {
          if (this._activeToast && this._activeToast.catalogId === payload.catalogId && this._activeToast.imgEl) {
            this._activeToast.imgEl.src = payload.thumbnail;
          }
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('track', () => {
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('catalog', () => {
          this._refreshCornerChip();
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('reset', () => {
          this._unreadCount = 0;
          this._refreshCornerChip();
          if (this._open) this.renderDrawer();
        }),
      );
    }
  }

  _navigateArrow(key) {
    if (this._activeTab === 'web') {
      const ids = DROP_WEB_NODES.map((n) => n.id).filter((id) => Boolean(this.discovery?.getEntry?.(id)));
      if (!ids.length) return;
      const curIdx = Math.max(0, ids.indexOf(this._selectedId));
      const step = (key === 'ArrowRight' || key === 'ArrowDown') ? 1 : -1;
      const nextId = ids[(curIdx + step + ids.length) % ids.length];
      if (nextId !== this._selectedId) {
        this._selectedId = nextId;
        this.audio?.playUiTick?.();
        this._renderDropWeb();
      }
      return;
    }

    const entries = this._getFilteredEntries();
    if (!entries.length) return;
    const curIdx = Math.max(0, entries.findIndex((e) => e.id === this._selectedId));

    let cols = 1;
    if (this._dom.grid) {
      const style = typeof getComputedStyle === 'function' ? getComputedStyle(this._dom.grid) : null;
      const tpl = style?.gridTemplateColumns || '';
      const count = tpl.split(/\s+/).filter(Boolean).length;
      if (count > 0) cols = count;
    }

    let nextIdx = curIdx;
    if (key === 'ArrowRight') nextIdx = (curIdx + 1) % entries.length;
    else if (key === 'ArrowLeft') nextIdx = (curIdx - 1 + entries.length) % entries.length;
    else if (key === 'ArrowDown') nextIdx = Math.min(entries.length - 1, curIdx + cols);
    else if (key === 'ArrowUp') nextIdx = Math.max(0, curIdx - cols);

    if (nextIdx !== curIdx) {
      this._selectedId = entries[nextIdx].id;
      this.audio?.playUiTick?.();
      for (const c of this._dom.grid.querySelectorAll('.cdx-card')) {
        const isSel = c.dataset.id === this._selectedId;
        c.classList.toggle('selected', isSel);
        if (isSel) c.scrollIntoView?.({ block: 'nearest' });
      }
      this._renderInspector(entries[nextIdx]);
    }
  }

  _flashShutterGlint() {
    const el = this._dom.shutterGlint;
    if (!el || this._open) return;
    const x = this._rx > -1000 ? this._rx : (typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640);
    const y = this._ry > -1000 ? this._ry : (typeof window !== 'undefined' ? window.innerHeight * 0.5 : 360);
    el.style.setProperty('--gx', `${x.toFixed(1)}px`);
    el.style.setProperty('--gy', `${y.toFixed(1)}px`);
    el.classList.add('flash');
    if (this._shutterTimer) clearTimeout(this._shutterTimer);
    this._shutterTimer = setTimeout(() => {
      el.classList.remove('flash');
      this._shutterTimer = null;
    }, SHUTTER_GLINT_MS);
  }

  setCornerChipVisible(visible) {
    this.showCornerChip = Boolean(visible);
    if (this._dom.cornerChip) {
      this._dom.cornerChip.style.display = this.showCornerChip ? '' : 'none';
    }
  }

  isOpen() {
    return this._open;
  }

  open(catalogId = null) {
    if (!this._dom.backdrop) return;
    this.onBeforeOpen?.(catalogId);
    if (catalogId) {
      const entry = this.discovery?.getEntry?.(catalogId);
      if (entry) {
        this._selectedId = catalogId;
        if (this._activeTab === 'cheated') this._activeTab = 'all';
      }
    }
    const wasOpen = this._open;
    this._open = true;
    this._unreadCount = 0;
    this._refreshCornerChip();
    this._dom.backdrop.classList.add('open');
    if (typeof document !== 'undefined' && document.activeElement && !this._dom.drawer?.contains(document.activeElement)) {
      document.activeElement.blur?.();
    }
    this.renderDrawer();
    if (!wasOpen) {
      this.audio?.playUiTick?.('open');
      this.onToggleOpen?.(true);
    }
  }

  close() {
    if (!this._open) return;
    this._open = false;
    if (this._dom.backdrop) this._dom.backdrop.classList.remove('open');
    this.audio?.playUiTick?.('close');
    this.onToggleOpen?.(false);
  }

  toggle() {
    if (this._open) this.close();
    else this.open();
  }

  _hideOverlay() {
    if (this._rVis) {
      this._rVis = false;
      this._rScanning = false;
      this._dom.reticle.classList.remove('vis', 'scanning');
    }
    if (this._tVis) {
      this._tVis = false;
      this._dom.sensor.classList.remove('vis');
    }
    if (this._tSearchVis) {
      this._tSearchVis = false;
      this._dom.sensorSearch.classList.remove('vis');
    }
  }

  // Per-frame live overlay updater (reticle + tracker only; ZERO drawer work when closed!).
  update(state, { inspect = false, hidden = false } = {}) {
    if (!this._dom.reticle) return;
    if (hidden) {
      this._hideOverlay();
      return;
    }
    const s = state || this.discovery?._updateResult;
    if (!s) return;

    this._updateReticle(s.lockedTarget, Boolean(s.scanning), inspect);
    this._updateSensor(s.trackerState);
  }

  _updateReticle(lt, scanning, inspect) {
    const prog = lt?.progress || 0;
    const activeScan = Boolean(scanning || prog > 0.01);

    // Exclude hero cell's screen-space ellipse from passive reticle targeting (never deface hero!).
    let inHeroEllipse = false;
    if (lt && lt.active && !activeScan) {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
      const hx = Number.isFinite(lt.heroScreenX) ? lt.heroScreenX : vw * 0.5;
      const hy = Number.isFinite(lt.heroScreenY) ? lt.heroScreenY : vh * 0.5;
      const ex = (lt.screenX - hx) / (vw * 0.19);
      const ey = (lt.screenY - hy) / (vh * 0.21);
      inHeroEllipse = ex * ex + ey * ey < 1.0;
    }

    const show = Boolean(
      !this._open
      && lt
      && lt.active
      && !inHeroEllipse
      && (!inspect || activeScan)
      && (lt.stage < DISCOVERY_STAGES.SCANNED || activeScan),
    );

    if (!show) {
      if (this._rVis) {
        this._rVis = false;
        this._rScanning = false;
        this._dom.reticle.classList.remove('vis', 'scanning');
      }
      return;
    }

    if (!this._rVis) {
      this._rVis = true;
      this._dom.reticle.classList.add('vis');
    }

    if (this._rScanning !== activeScan) {
      this._rScanning = activeScan;
      this._dom.reticle.classList.toggle('scanning', activeScan);
    }

    // Dirty-check position (> 0.5px threshold prevents compositor churn).
    if (Math.abs(lt.screenX - this._rx) > 0.5 || Math.abs(lt.screenY - this._ry) > 0.5) {
      this._rx = lt.screenX;
      this._ry = lt.screenY;
      this._dom.reticle.style.transform = `translate3d(${lt.screenX.toFixed(1)}px, ${lt.screenY.toFixed(1)}px, 0)`;
    }

    // Dirty-check progress ring stroke (visible ONLY while actively scanning).
    if (Math.abs(prog - this._rProg) > 0.005) {
      this._rProg = prog;
      const offset = RING_CIRCUMFERENCE * (1 - prog);
      this._dom.reticleRing.style.strokeDashoffset = offset.toFixed(2);
    }

    // Single frameless monospace label updated ONLY while actively scanning.
    if (activeScan) {
      const scanned = lt.stage >= DISCOVERY_STAGES.SCANNED;
      const name = scanned ? lt.entry.name : formatCodonRibbon(lt.catalogId, lt.stage);
      const label = `${name} · ${fmtDist(lt.dist)}`;
      if (label !== this._rLabel) {
        this._rLabel = label;
        this._dom.reticleLabel.textContent = label;
      }
    }
  }

  _updateSensor(ts) {
    const active = Boolean(!this._open && ts && ts.active && ts.entry);
    if (!active) {
      if (this._tVis) {
        this._tVis = false;
        this._dom.sensor.classList.remove('vis');
      }
      if (this._tSearchVis) {
        this._tSearchVis = false;
        this._dom.sensorSearch.classList.remove('vis');
      }
      return;
    }

    const stage = this.discovery?._records?.get?.(ts.catalogId)?.stage ?? 0;
    const displayName = stage >= DISCOVERY_STAGES.SCANNED ? ts.entry.name : formatCodonRibbon(ts.catalogId, stage);

    if (!ts.found) {
      if (this._tVis) {
        this._tVis = false;
        this._dom.sensor.classList.remove('vis');
      }
      if (!this._tSearchVis || this._tSearchName !== displayName) {
        this._tSearchVis = true;
        this._tSearchName = displayName;
        this._dom.sensorSearchText.textContent = `Tracking · ${displayName}`;
        this._dom.sensorSearch.classList.add('vis');
      }
      return;
    }

    if (this._tSearchVis) {
      this._tSearchVis = false;
      this._dom.sensorSearch.classList.remove('vis');
    }

    if (!this._tVis) {
      this._tVis = true;
      this._dom.sensor.classList.add('vis');
    }

    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const clampedX = Math.max(28, Math.min(Math.max(28, vw - 28), ts.screenX));
    const clampedY = Math.max(64, Math.min(Math.max(64, vh - 76), ts.screenY));

    if (Math.abs(clampedX - this._tx) > 0.5 || Math.abs(clampedY - this._ty) > 0.5) {
      this._tx = clampedX;
      this._ty = clampedY;
      this._dom.sensor.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;

      const flip = clampedX > Math.max(210, vw - 240);
      if (flip !== this._tFlip) {
        this._tFlip = flip;
        this._dom.sensor.classList.toggle('flip-x', flip);
      }
    }

    if (this._tOffscreen !== ts.offscreen) {
      this._tOffscreen = ts.offscreen;
      this._dom.sensorArrow.style.display = ts.offscreen ? 'grid' : 'none';
    }

    if (ts.offscreen && Math.abs(ts.offscreenAngle - this._tAngle) > 0.02) {
      this._tAngle = ts.offscreenAngle;
      this._dom.sensorArrow.style.transform = `rotate(${ts.offscreenAngle.toFixed(2)}rad)`;
    }

    const pulseQ = Math.round(ts.pulse * 32) / 32;
    if (pulseQ !== this._tLastPulse) {
      this._tLastPulse = pulseQ;
      const sc = (0.82 + pulseQ * 0.36).toFixed(3);
      const op = (0.24 + (1 - pulseQ) * 0.58).toFixed(2);
      this._dom.sensorRing.style.transform = `scale(${sc})`;
      this._dom.sensorRing.style.opacity = op;
    }

    if (displayName !== this._tKey) {
      this._tKey = displayName;
      this._dom.sensorName.textContent = displayName;
    }

    const distStr = fmtDist(ts.dist);
    if (distStr !== this._tDist) {
      this._tDist = distStr;
      this._dom.sensorDist.textContent = distStr;
    }
  }

  showToast(payload) {
    if (!this._dom.toastHost || !payload?.entry || payload.type === 'photo') return;
    this._toastQueue.push(payload);
    if (!this._activeToast) this._drainToastQueue();
  }

  _drainToastQueue() {
    if (!this._dom.toastHost || this._toastQueue.length === 0) {
      this._activeToast = null;
      return;
    }

    const payload = this._toastQueue.shift();
    const { entry, dnaAwarded = 0, thumbnail } = payload;
    const liveEntry = this.discovery?.getEntry?.(entry.id);
    const thumbSrc = thumbnail || liveEntry?.thumbnail || '';

    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'cdx-toast';
    el.title = 'Open in Codex';
    el.innerHTML = `
      <span class="cdx-toast-thumb"><img alt="${esc(entry.name)}" src="${esc(thumbSrc)}" /></span>
      <span class="cdx-toast-name">${esc(entry.name)}</span>
      ${dnaAwarded > 0 ? `<span class="cdx-toast-dna">+${dnaAwarded} DNA</span>` : ''}`;

    const imgEl = el.querySelector('img');
    el.addEventListener('click', () => this.open(entry.id));

    this._dom.toastHost.appendChild(el);
    this._activeToast = { el, imgEl, catalogId: entry.id };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => el.classList.add('show'));
    } else {
      el.classList.add('show');
    }

    this._toastTimer = setTimeout(() => {
      el.classList.remove('show');
      this._toastExitTimer = setTimeout(() => {
        el.remove();
        this._toastExitTimer = null;
        this._drainToastQueue();
      }, 240);
    }, TOAST_DURATION_MS);
  }

  _refreshCornerChip() {
    if (!this._dom.cornerChip || !this.discovery) return;
    const stats = this.discovery.getStats();
    this._dom.chipCount.textContent = `${stats.scanned}/${stats.total}`;
    this._dom.cornerChip.classList.toggle('has-new', this._unreadCount > 0);
  }

  _nodeLabel(nodeId) {
    const evoNode = this.evolution?.getNode?.(nodeId) || this.evolution?.nodes?.get?.(nodeId);
    if (evoNode?.name) return evoNode.name;
    return EVOLUTION_NODE_LABELS[nodeId] || String(nodeId).replace(/_/g, ' ');
  }

  renderDrawer() {
    if (!this._open || !this.discovery) return;
    const stats = this.discovery.getStats();

    this._dom.count.textContent = `${stats.scanned}/${stats.total}`;

    const tracked = this.discovery.getTracked();
    if (tracked) {
      const tStage = tracked.record?.stage ?? 0;
      const tName = tStage >= DISCOVERY_STAGES.SCANNED ? tracked.entry.name : formatCodonRibbon(tracked.catalogId, tStage);
      this._dom.activeTrackText.textContent = `Tracking · ${tName}`;
      this._dom.activeTrack.classList.add('vis');
    } else {
      this._dom.activeTrack.classList.remove('vis');
    }

    this._dom.morningBtn.classList.toggle('vis', Boolean(this.onPlayMorning));

    // Hairline underline tabs (keeps data-tab="web" and data-tab="cheated" for verification hooks)
    const tabs = [
      { id: 'all', label: 'All' },
      { id: 'organism', label: 'Organisms' },
      { id: 'dew', label: 'Dew' },
      { id: 'phenomenon', label: 'Phenomena' },
      { id: 'web', label: 'Web' },
      { id: 'cheated', label: 'Notes' },
    ];

    this._dom.tabs.innerHTML = tabs
      .map(
        (t) => `<button type="button" class="cdx-tab ${this._activeTab === t.id ? 'active' : ''}" data-tab="${t.id}" role="tab" aria-selected="${this._activeTab === t.id}">${esc(t.label)}</button>`,
      )
      .join('');

    for (const btn of this._dom.tabs.querySelectorAll('.cdx-tab')) {
      btn.addEventListener('click', () => {
        if (this._activeTab !== btn.dataset.tab) {
          this._activeTab = btn.dataset.tab;
          this.audio?.playUiTick?.();
          this.renderDrawer();
        }
      });
    }

    const isCheated = this._activeTab === 'cheated';
    const isWeb = this._activeTab === 'web';
    this._dom.mainSplit.style.display = isCheated ? 'none' : 'grid';
    this._dom.gridPane.style.display = isCheated || isWeb ? 'none' : 'block';
    this._dom.webPane.style.display = isWeb ? 'flex' : 'none';
    this._dom.cheatedPane.style.display = isCheated ? 'flex' : 'none';

    if (isCheated) {
      this._renderWhereWeCheated();
    } else if (isWeb) {
      this._renderDropWeb();
    } else {
      this._renderGrid();
    }
  }

  _getFilteredEntries() {
    return this.discovery.getEntries(this._activeTab === 'all' ? null : this._activeTab);
  }

  _renderGrid() {
    const entries = this._getFilteredEntries();
    if (entries.length === 0) {
      this._dom.grid.innerHTML = `<div class="cdx-empty">No plates recorded in this category.</div>`;
      this._renderInspector(null);
      return;
    }

    const selected = entries.find((e) => e.id === this._selectedId)
      || entries.find((e) => e.stage >= DISCOVERY_STAGES.SCANNED)
      || entries[0];
    this._selectedId = selected.id;

    this._dom.grid.innerHTML = entries
      .map((entry) => {
        const scanned = entry.stage >= DISCOVERY_STAGES.SCANNED;
        const sighted = entry.stage >= DISCOVERY_STAGES.SIGHTED;
        const stageLabel = STAGE_LABELS[entry.stage] || 'Undiscovered';
        // Avoid duplicating [AUG ···] beneath SVG plates that already print the codon cipher
        const footTitle = scanned ? entry.name : categoryLabel(entry.category);
        const umText = sighted ? fmtSizeShort(entry.sizeUm) : '';

        return `<button type="button" class="cdx-card ${entry.id === selected.id ? 'selected' : ''}" data-id="${esc(entry.id)}" title="${esc(scanned ? entry.name : stageLabel)}">
          <div class="cdx-card-plate">
            <img alt="${esc(scanned ? entry.name : entry.codonCipher)}" src="${esc(entry.thumbnail)}" />
            <span class="cdx-stage-dots" aria-label="${esc(stageLabel)}">
              <i class="cdx-sdot ${entry.stage >= 1 ? 's1' : ''}"></i>
              <i class="cdx-sdot ${entry.stage >= 2 ? 's2' : ''}"></i>
              <i class="cdx-sdot ${entry.stage >= 3 ? 's3' : ''}"></i>
            </span>
          </div>
          <div class="cdx-card-foot">
            <span class="cdx-card-name ${scanned ? '' : 'muted'}">${esc(footTitle)}</span>
            ${umText ? `<span class="cdx-card-um">${esc(umText)}</span>` : ''}
          </div>
        </button>`;
      })
      .join('');

    for (const card of this._dom.grid.querySelectorAll('.cdx-card')) {
      card.addEventListener('click', () => {
        if (this._selectedId !== card.dataset.id) {
          this._selectedId = card.dataset.id;
          this.audio?.playUiTick?.();
          for (const c of this._dom.grid.querySelectorAll('.cdx-card')) {
            c.classList.toggle('selected', c === card);
          }
          const picked = this.discovery.getEntry(this._selectedId);
          this._renderInspector(picked);
        }
      });
    }

    this._renderInspector(selected);
  }

  _renderDropWeb() {
    const allEntries = this.discovery.getEntries();
    const entryMap = new Map(allEntries.map((e) => [e.id, e]));
    const activeNodes = DROP_WEB_NODES.filter((n) => entryMap.has(n.id));

    if (!this._selectedId || !entryMap.has(this._selectedId)) {
      this._selectedId = activeNodes[0]?.id || allEntries[0]?.id || null;
    }
    const selId = this._selectedId;
    const flowFilter = this._webFlowFilter;

    const nodeR = 23;
    const edgesSvg = DROP_WEB_EDGES
      .map((edge, idx) => {
        const a = DROP_WEB_NODE_MAP.get(edge.from);
        const b = DROP_WEB_NODE_MAP.get(edge.to);
        if (!a || !b || !entryMap.has(a.id) || !entryMap.has(b.id)) return '';
        const meta = FLOW_META[edge.type] || FLOW_META.symbiosis;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;

        const sx = a.x + ux * (nodeR + 3);
        const sy = a.y + uy * (nodeR + 3);
        const ex = b.x - ux * (nodeR + 6);
        const ey = b.y - uy * (nodeR + 6);

        const bendSign = idx % 2 === 0 ? 1 : -1;
        const bow = Math.min(28, len * 0.14) * bendSign;
        const mx = (sx + ex) * 0.5 - uy * bow;
        const my = (sy + ey) * 0.5 + ux * bow;

        const matchesFlow = flowFilter === 'all' || flowFilter === edge.type;
        if (!matchesFlow) return '';
        const touchesSel = selId && (edge.from === selId || edge.to === selId);
        let opacity = 0.5;
        let width = 1.25;
        if (selId) {
          opacity = touchesSel ? 0.92 : flowFilter === 'all' ? 0.14 : 0.42;
          width = touchesSel ? 1.85 : 1.15;
        }

        return `<path class="cdx-web-edge" data-from="${esc(edge.from)}" data-to="${esc(edge.to)}" data-flow="${edge.type}"
          d="M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}"
          fill="none" stroke="${meta.color}" stroke-width="${width}" opacity="${opacity}"
          marker-end="url(#cdx_arr_${edge.type})" />`;
      })
      .join('');

    const clipsSvg = activeNodes
      .map((n) => `<clipPath id="cdx_clip_${esc(n.id)}"><circle cx="${n.x}" cy="${n.y}" r="${nodeR - 2}"/></clipPath>`)
      .join('');

    const strataLinesSvg = DROP_WEB_STRATA
      .map(
        (s) => `<line x1="14" y1="${s.y}" x2="728" y2="${s.y}" stroke="rgba(214,236,232,0.07)" stroke-width="0.9" stroke-dasharray="2 5" pointer-events="none"/>`,
      )
      .join('');

    // Clean unstroked strata labels
    const strataLabelsSvg = DROP_WEB_STRATA
      .map(
        (s) => `<text x="16" y="${s.y - 34}" font-size="8.5" font-weight="500" letter-spacing="1.6" fill="rgba(154,178,182,0.56)" pointer-events="none">${esc(s.label)}</text>`,
      )
      .join('');

    const nodesSvg = activeNodes
      .map((n) => {
        const entry = entryMap.get(n.id);
        const scanned = entry.stage >= DISCOVERY_STAGES.SCANNED;
        const sequenced = entry.stage >= DISCOVERY_STAGES.SEQUENCED;
        const sighted = entry.stage >= DISCOVERY_STAGES.SIGHTED;
        const isSel = n.id === selId;
        const ringColor = sequenced
          ? '#b394e6'
          : scanned
            ? '#6ad4bc'
            : sighted
              ? '#72cfe3'
              : 'rgba(214,236,232,0.22)';
        const label = scanned ? n.short : '';
        const nodeTip = scanned
          ? `${entry.name}${entry.role ? ` · ${entry.role}` : ''}`
          : `${STAGE_LABELS[entry.stage]} · ${categoryLabel(entry.category)}`;
        const imgW = (nodeR - 2) * 2.85;
        const imgH = (nodeR - 2) * 2.02;

        return `<g class="cdx-web-node ${isSel ? 'selected' : ''}" data-id="${esc(n.id)}" role="button" tabindex="0" aria-label="${esc(scanned ? entry.name : 'Unresolved specimen')}">
          <title>${esc(nodeTip)}</title>
          ${isSel ? `<circle cx="${n.x}" cy="${n.y}" r="${nodeR + 4.5}" fill="none" stroke="#e6f0ee" stroke-width="1.1" stroke-dasharray="3 3" opacity="0.82"/>` : ''}
          <circle cx="${n.x}" cy="${n.y}" r="${nodeR}" fill="#060d13"/>
          <image href="${esc(entry.thumbnail)}" x="${(n.x - imgW * 0.5).toFixed(1)}" y="${(n.y - imgH * 0.5).toFixed(1)}" width="${imgW.toFixed(1)}" height="${imgH.toFixed(1)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#cdx_clip_${esc(n.id)})"/>
          <circle class="cdx-web-node-ring" cx="${n.x}" cy="${n.y}" r="${nodeR}" fill="none" stroke="${ringColor}" stroke-width="${isSel ? 1.8 : 1.25}"/>
          ${label ? `<text x="${n.x}" y="${n.y + nodeR + 12}" text-anchor="middle" font-size="9.5" font-weight="${isSel ? '500' : '400'}" fill="${isSel ? '#e6f0ee' : '#9ab2b6'}">${esc(label)}</text>` : ''}
        </g>`;
      })
      .join('');

    const flowChipsHtml = [
      `<button type="button" class="cdx-flow-btn ${flowFilter === 'all' ? 'active' : ''}" data-flow="all">All</button>`,
      ...Object.entries(FLOW_META).map(
        ([k, m]) => `<button type="button" class="cdx-flow-btn ${flowFilter === k ? 'active' : ''}" data-flow="${k}" style="--fc:${m.color}">
          <span class="cdx-flow-dot"></span>${esc(m.label)}
        </button>`,
      ),
    ].join('');

    this._dom.webPane.innerHTML = `
      <div class="cdx-web-bar">
        <div class="cdx-web-legend">${flowChipsHtml}</div>
      </div>
      <div class="cdx-web-canvas">
        <svg class="cdx-web-svg" viewBox="0 0 740 520" role="img" aria-label="Dew Drop Ecological Web">
          <defs>
            ${Object.entries(FLOW_META)
              .map(
                ([k, m]) => `<marker id="cdx_arr_${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
                  <path d="M 0 1.8 L 8.5 5 L 0 8.2 z" fill="${m.color}"/>
                </marker>`,
              )
              .join('')}
            ${clipsSvg}
          </defs>
          <g class="cdx-web-strata-lines">${strataLinesSvg}</g>
          <g class="cdx-web-edges">${edgesSvg}</g>
          <g class="cdx-web-strata-labels">${strataLabelsSvg}</g>
          <g class="cdx-web-nodes">${nodesSvg}</g>
        </svg>
      </div>`;

    for (const btn of this._dom.webPane.querySelectorAll('.cdx-flow-btn')) {
      btn.addEventListener('click', () => {
        this._webFlowFilter = btn.dataset.flow || 'all';
        this.audio?.playUiTick?.();
        this._renderDropWeb();
      });
    }

    for (const node of this._dom.webPane.querySelectorAll('.cdx-web-node')) {
      const pick = () => {
        if (this._selectedId !== node.dataset.id) {
          this._selectedId = node.dataset.id;
          this.audio?.playUiTick?.();
          this._renderDropWeb();
        }
      };
      node.addEventListener('click', pick);
      node.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick();
        }
      });
    }

    this._renderInspector(selId ? entryMap.get(selId) : null);
  }

  _renderInspector(entry) {
    if (!entry) {
      this._dom.inspector.innerHTML = `<div class="cdx-empty">Select a plate to inspect.</div>`;
      return;
    }

    const stage = entry.stage;
    const scanned = stage >= DISCOVERY_STAGES.SCANNED;
    const sequenced = stage >= DISCOVERY_STAGES.SEQUENCED;
    const sighted = stage >= DISCOVERY_STAGES.SIGHTED;
    const honesty = HONESTY_META[entry.honesty] || HONESTY_META.Established;
    const codons = codonCipherFor(entry.id);
    const stampText = visibleDateStamp(entry.dateStamp);

    const plateSrc = !entry.hasLivePhoto
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(generateSpecimenPlateSvg(entry, stage))}`
      : entry.thumbnail;

    const unresolvedCue = !sighted
      ? 'Observe in the drop to resolve.'
      : !scanned
        ? 'Press V or click the bracket to scan.'
        : '';

    const seqCue = scanned && !sequenced
      ? entry.category === 'organism'
        ? 'Engulf, dissect, or lyse to sequence (+30 DNA).'
        : entry.category === 'dew'
          ? 'Forage, shelter, or grapple beside it to sequence (+30 DNA).'
          : 'Experience directly in the drop to sequence (+30 DNA).'
      : '';

    // Omit the Track button completely when inapplicable (no disabled button + excuse sentence!)
    const canTrack = sighted && entry.category !== 'phenomenon';
    const trackBtnHtml = canTrack
      ? `<div class="cdx-actions">
          <button type="button" class="cdx-track-btn ${entry.tracked ? 'tracking' : ''}">
            ${entry.tracked ? 'Stop Tracking' : 'Track'}
          </button>
        </div>`
      : '';

    const knowledgeHtml = entry.knowledgeUnlocks.length > 0
      ? `<div class="cdx-kg-section">
          <div class="cdx-mini-lbl">Knowledge Gate</div>
          <div class="cdx-kg-grid">
            ${entry.knowledgeUnlocks
              .map((nid) => {
                const label = this._nodeLabel(nid);
                const clickable = Boolean(this.onOpenTree);
                return `<button type="button" class="cdx-evo-medallion ${scanned ? 'unlocked' : ''} ${clickable ? 'clickable' : ''}" data-node-id="${esc(nid)}">
                  <span class="cdx-evo-icon">${getNodeGlyph(nid, 20)}</span>
                  <span class="cdx-evo-text">
                    <span class="cdx-evo-lbl">${esc(label)}</span>
                    ${scanned ? '<span class="cdx-evo-disc">−25% DNA</span>' : ''}
                  </span>
                </button>`;
              })
              .join('')}
          </div>
        </div>`
      : '';

    // Collapsible <details> holds Field Tip, Ecology, and Honesty note when scanned.
    const detailsBlocks = [];
    if (scanned && entry.gameplayTip) {
      detailsBlocks.push(`<div class="cdx-detail-block"><strong>Field Note</strong><p>${esc(entry.gameplayTip)}</p></div>`);
    }
    if (sequenced && entry.ecology) {
      detailsBlocks.push(`<div class="cdx-detail-block"><strong>Ecology</strong><p>${esc(entry.ecology)}</p></div>`);
    } else if (seqCue) {
      detailsBlocks.push(`<div class="cdx-detail-block"><strong>Sequencing</strong><p>${esc(seqCue)}</p></div>`);
    }
    if (scanned) {
      detailsBlocks.push(`<div class="cdx-detail-block">
        <strong>${esc(honesty.short)}${stampText ? ` · ${esc(stampText)}` : ''}</strong>
        <p>${esc(honesty.note)}</p>
      </div>`);
    }

    const detailsHtml = detailsBlocks.length > 0
      ? `<details class="cdx-details">
          <summary>${getHudGlyph('info', 12)}<span>Field Notes</span><span class="cdx-details-caret">▸</span></summary>
          <div class="cdx-details-body">${detailsBlocks.join('')}</div>
        </details>`
      : '';

    const titleText = scanned ? entry.name : sighted ? 'Sighted Specimen' : 'Unresolved Plate';
    const subText = scanned ? (entry.latin || categoryLabel(entry.category)) : categoryLabel(entry.category);

    this._dom.inspector.innerHTML = `
      <div class="cdx-plate-hero ${entry.hasLivePhoto ? 'live-photo' : ''}">
        <img alt="${esc(scanned ? entry.name : 'Unresolved specimen')}" src="${esc(plateSrc)}" />
        ${entry.hasLivePhoto && scanned ? `<div class="cdx-plate-scale"><span>${esc(scaleLabelFor(entry))}</span><span class="cdx-plate-scale-bar"></span></div>` : ''}
      </div>

      <div class="cdx-insp-head">
        <div class="cdx-insp-title-row">
          <h3 class="cdx-insp-name">${esc(titleText)}</h3>
          ${sighted && fmtSizeShort(entry.sizeUm) ? `<span class="cdx-insp-size">${esc(fmtSizeShort(entry.sizeUm))}</span>` : ''}
        </div>
        <div class="cdx-insp-subrow">
          <span class="cdx-insp-latin">${esc(subText)}</span>
          ${scanned ? `<span class="cdx-honesty-tag ${honesty.tone}" title="${esc(honesty.note)}">${getHonestyGem(honesty.tone, 11)}<span>${esc(honesty.short)}</span></span>` : ''}
        </div>
      </div>

      <div class="cdx-telemetry">
        <div class="cdx-dial-wrap">
          ${buildDiurnalDialSvg(entry.dayActivity, entry.nightActivity, scanned && (entry.dayActivity !== null || entry.nightActivity !== null))}
          <span class="cdx-mini-lbl">24h</span>
        </div>
        <div class="cdx-tele-right">
          <div class="cdx-codon-blocks">${buildCodonBlocksHtml(codons, stage)}</div>
          <div class="cdx-threat-row">
            ${buildThreatGaugeHtml(entry, scanned)}
            ${scanned && entry.role ? `<span class="cdx-role-plain">${esc(entry.role)}</span>` : ''}
          </div>
        </div>
      </div>

      ${scanned && entry.summary
        ? `<p class="cdx-obs-line">${esc(firstSentence(entry.summary))}</p>`
        : `<p class="cdx-unresolved-cue">${esc(unresolvedCue)}</p>`}

      ${knowledgeHtml}
      ${detailsHtml}
      ${trackBtnHtml}`;

    const trackBtn = this._dom.inspector.querySelector('.cdx-track-btn');
    if (trackBtn && canTrack) {
      trackBtn.addEventListener('click', () => {
        if (entry.tracked) this.discovery.setTracked(null);
        else this.discovery.setTracked(entry.id);
        this.audio?.playUiTick?.();
        this.renderDrawer();
      });
    }

    if (this.onOpenTree) {
      for (const med of this._dom.inspector.querySelectorAll('.cdx-evo-medallion[data-node-id]')) {
        med.addEventListener('click', () => {
          const nid = med.dataset.nodeId;
          this.audio?.playUiTick?.();
          if (nid) this.onOpenTree?.(nid);
        });
      }
    }
  }

  _renderWhereWeCheated() {
    const items = this.discovery.getWhereWeCheated();
    this._dom.cheatedPane.innerHTML = `
      <div class="cdx-cheated-grid">
        ${items
          .map((item) => {
            const meta = HONESTY_META[item.badge] || HONESTY_META['Codon staging'];
            return `<article class="cdx-cheat-card">
              <div class="cdx-cheat-head">
                <h3>${esc(item.title)}</h3>
                <span class="cdx-honesty-tag ${meta.tone}" title="${esc(meta.note)}">${getHonestyGem(meta.tone, 11)}<span>${esc(meta.short)}</span></span>
              </div>
              <div class="cdx-cheat-split">
                <div class="cdx-cheat-side codon">
                  ${buildCheatedDiagramSvg(item.id, 'codon')}
                  <span>In Codon</span>
                </div>
                <div class="cdx-cheat-bridge">
                  <span>↔</span>
                  ${getHonestyGem(meta.tone, 13)}
                </div>
                <div class="cdx-cheat-side bio">
                  ${buildCheatedDiagramSvg(item.id, 'bio')}
                  <span>Real Biology</span>
                </div>
              </div>
              <ul class="cdx-cheat-bullets">
                <li><span class="cdx-cb-tag codon">Codon</span><span>${esc(firstSentence(item.whatWeDid))}</span></li>
                <li><span class="cdx-cb-tag bio">Biology</span><span>${esc(firstSentence(item.realBiology))}</span></li>
              </ul>
            </article>`;
          })
          .join('')}
      </div>`;
  }

  dispose() {
    if (this._toastTimer) clearTimeout(this._toastTimer);
    if (this._toastExitTimer) clearTimeout(this._toastExitTimer);
    if (this._shutterTimer) clearTimeout(this._shutterTimer);
    for (const unsub of this._unsubs) {
      try { unsub(); } catch {}
    }
    this._unsubs.length = 0;

    if (typeof window !== 'undefined' && this._onKeyDown) {
      window.removeEventListener('keydown', this._onKeyDown);
    }
    this._dom.reticleCore?.removeEventListener('pointerdown', this._onReticlePointerDown);
    this._dom.reticleCore?.removeEventListener('click', this._onReticleClick);
    this._dom.cornerChip?.removeEventListener('click', this._onCornerClick);
    this._dom.closeBtn?.removeEventListener('click', this._onCloseClick);
    this._dom.backdrop?.removeEventListener('click', this._onBackdropClick);
    this._dom.activeTrackClear?.removeEventListener('click', this._onClearTrack);
    this._dom.morningBtn?.removeEventListener('click', this._onMorningClick);

    this._dom.overlay?.remove();
    this._dom.toastHost?.remove();
    this._dom.cornerChip?.remove();
    this._dom.backdrop?.remove();
    this._dom = {};
  }
}

export default DiscoveryUI;
