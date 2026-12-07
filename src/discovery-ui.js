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

// Codon Visual-First Field Codex, Interactive Drop Web & Live Optical Scanner UI.
// Unified dark-field optical glass chrome (ZERO backdrop-filter: blur), zero per-frame
// drawer work when closed, and dirty-checked GPU transforms on reticle & Sensor+.

const STYLE_ID = 'codon-discovery-ui-styles';
const RING_RADIUS = 27;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const TOAST_DURATION_MS = 4200;
const SIGHT_PING_DURATION_MS = 2300;

const BASE_COLORS = Object.freeze({
  A: '#4ce0c0',
  U: '#f2ba49',
  G: '#5ee4f5',
  C: '#c092ff',
});

const FLOW_META = Object.freeze({
  o2: { label: 'O₂', color: '#4ce6ff' },
  nutrient: { label: 'Nutrients', color: '#f2ba49' },
  predation: { label: 'Predation', color: '#f06a7a' },
  symbiosis: { label: 'Symbiosis', color: '#4ce0c0' },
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
  // O₂ flows (cyan)
  { from: 'solar_uv_focus', to: 'spirogyra_algae', type: 'o2' },
  { from: 'solar_uv_focus', to: 'cyanobacterium', type: 'o2' },
  { from: 'solar_uv_focus', to: 'pennate_diatom', type: 'o2' },
  { from: 'spirogyra_algae', to: 'ecoli_rod', type: 'o2' },
  { from: 'cyanobacterium', to: 'ecoli_rod', type: 'o2' },
  { from: 'pennate_diatom', to: 'methylobacterium', type: 'o2' },
  { from: 'air_bubble', to: 'nocturnal_anoxia', type: 'o2' },

  // Nutrient flows (amber)
  { from: 'pollen_grain', to: 'ecoli_rod', type: 'nutrient' },
  { from: 'pollen_grain', to: 'coccus_cluster', type: 'nutrient' },
  { from: 'leaf_fragment', to: 'methylobacterium', type: 'nutrient' },
  { from: 'organic_detritus', to: 'coccus_cluster', type: 'nutrient' },
  { from: 'organic_detritus', to: 'amoeba', type: 'nutrient' },
  { from: 'methylobacterium', to: 'ecoli_rod', type: 'nutrient' },
  { from: 'coccus_cluster', to: 'ecoli_rod', type: 'nutrient' },

  // Predation & parasitism flows (coral)
  { from: 'bdellovibrio', to: 'ecoli_rod', type: 'predation' },
  { from: 'bdellovibrio', to: 'spirillum', type: 'predation' },
  { from: 'tetrahymena', to: 'ecoli_rod', type: 'predation' },
  { from: 'tetrahymena', to: 'coccus_cluster', type: 'predation' },
  { from: 'tetrahymena', to: 'vibrio_lux', type: 'predation' },
  { from: 'amoeba', to: 'methylobacterium', type: 'predation' },
  { from: 'amoeba', to: 'coccus_cluster', type: 'predation' },
  { from: 'lytic_phage', to: 'ecoli_rod', type: 'predation' },
  { from: 'lytic_phage', to: 'vibrio_lux', type: 'predation' },

  // Symbiosis, shelter & signaling flows (jade)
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

function fmtSize(sz) {
  if (sz === null || sz === undefined || sz === '') return '';
  if (typeof sz === 'number') return `${sz} µm`;
  return String(sz);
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
  // Walk sentence-ending punctuation without breaking on biological abbreviations ("E. coli", "et al.", "sp.")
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
  if (cat === 'dew') return 'Dew World';
  if (cat === 'phenomenon') return 'Phenomenon';
  return 'Organism';
}

function trophicMeta(entry) {
  if (!entry) return { glyph: 'trophic_forager', tone: 'forager', title: 'Organism' };
  if (entry.category === 'dew') {
    if (entry.id === 'spirogyra_algae' || entry.id === 'pennate_diatom') {
      return { glyph: 'trophic_photo', tone: 'photo', title: 'Phototrophic Structure' };
    }
    return { glyph: 'trophic_struct', tone: 'struct', title: 'Dew Structure' };
  }
  if (entry.category === 'phenomenon') {
    if (entry.id === 'solar_uv_focus') return { glyph: 'uv', tone: 'phenom', title: 'Solar Phenomenon' };
    if (entry.id === 'nocturnal_anoxia') return { glyph: 'moon', tone: 'phenom', title: 'Nocturnal Phenomenon' };
    if (entry.id === 'endocytic_seal') return { glyph: 'keep', tone: 'photo', title: 'Membrane Phenomenon' };
    return { glyph: 'trophic_photo', tone: 'forager', title: 'Bioluminescent Phenomenon' };
  }
  const role = String(entry.role || '').toLowerCase();
  if (role.includes('photo')) return { glyph: 'trophic_photo', tone: 'photo', title: entry.role };
  if (role.includes('mutual') || role.includes('kin')) return { glyph: 'trophic_mutualist', tone: 'photo', title: entry.role };
  if (role.includes('parasit') || role.includes('phage')) return { glyph: 'trophic_phage', tone: 'phage', title: entry.role };
  if (role.includes('predat') || role.includes('grazer') || role.includes('engulf')) {
    return { glyph: 'trophic_predator', tone: 'predator', title: entry.role };
  }
  return { glyph: 'trophic_forager', tone: 'forager', title: entry.role || 'Organism' };
}

// 3-segment circular optical completion ring (Stage 1 = Sighted, 2 = Scanned, 3 = Sequenced).
function buildStageRingSvg(stage, size = 22) {
  const s1 = stage >= 1 ? '#5ee4f5' : 'rgba(148, 184, 194, 0.24)';
  const s2 = stage >= 2 ? '#4ce0c0' : 'rgba(148, 184, 194, 0.24)';
  const s3 = stage >= 3 ? '#c89bff' : 'rgba(148, 184, 194, 0.24)';
  const core = stage >= 3 ? '#f2ba49' : stage >= 2 ? '#4ce0c0' : stage >= 1 ? '#5ee4f5' : 'rgba(148, 184, 194, 0.32)';
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="12" cy="12" r="10.2" fill="rgba(7,16,25,0.78)" stroke="rgba(130,224,212,0.18)" stroke-width="0.8"/>
    <path d="M12 3.8 A8.2 8.2 0 0 1 19.1 7.9" fill="none" stroke="${s1}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M19.8 11.4 A8.2 8.2 0 0 1 12.6 20.2" fill="none" stroke="${s2}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M8.8 19.6 A8.2 8.2 0 0 1 4.4 9.0" fill="none" stroke="${s3}" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="${stage >= 3 ? '2.5' : '1.9'}" fill="${core}"/>
  </svg>`;
}

// 24h Circular Diurnal Clock Dial (SVG) replacing flat Day/Night bars.
function buildDiurnalDialSvg(dayAct, nightAct, unlocked) {
  const d = unlocked ? Math.max(0, Math.min(1, dayAct ?? 0.5)) : 0;
  const n = unlocked ? Math.max(0, Math.min(1, nightAct ?? 0.5)) : 0;
  const cx = 44;
  const cy = 44;
  const r = 30;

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

  return `<svg class="cdx-dial-svg" viewBox="0 0 88 88" width="84" height="84" role="img" aria-label="Diurnal activity: Day ${dayPct}, Night ${nightPct}">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(7,16,25,0.72)" stroke="rgba(130,224,212,0.16)" stroke-width="5"/>
    <line x1="10" y1="${cy}" x2="16" y2="${cy}" stroke="rgba(148,184,194,0.38)" stroke-width="1.2" stroke-linecap="round"/>
    <line x1="72" y1="${cy}" x2="78" y2="${cy}" stroke="rgba(148,184,194,0.38)" stroke-width="1.2" stroke-linecap="round"/>
    <line x1="${cx}" y1="8" x2="${cx}" y2="12" stroke="rgba(242,186,73,0.55)" stroke-width="1.2" stroke-linecap="round"/>
    <line x1="${cx}" y1="76" x2="${cx}" y2="80" stroke="rgba(136,180,255,0.55)" stroke-width="1.2" stroke-linecap="round"/>
    ${dayArc ? `<path d="${dayArc}" fill="none" stroke="#f2ba49" stroke-width="5.2" stroke-linecap="round" opacity="0.94"/>` : ''}
    ${nightArc ? `<path d="${nightArc}" fill="none" stroke="#6c8cff" stroke-width="5.2" stroke-linecap="round" opacity="0.92"/>` : ''}
    <circle cx="${cx}" cy="24.5" r="2.6" fill="#f2ba49" opacity="${unlocked ? '0.95' : '0.35'}"/>
    <path d="M45.5 60.8 A3.2 3.2 0 1 1 42.3 64.5 A2.5 2.5 0 0 0 45.5 60.8 Z" fill="#82b4ff" opacity="${unlocked ? '0.92' : '0.35'}"/>
    <text x="${cx}" y="41" text-anchor="middle" font-size="10" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#f8d886">${dayPct}</text>
    <text x="${cx}" y="53" text-anchor="middle" font-size="10" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#9bc2ff">${nightPct}</text>
  </svg>`;
}

// Visual A/U/G/C Codon Triplet Blocks.
function buildCodonBlocksHtml(codons, stage) {
  return codons
    .map((triplet, idx) => {
      const unlocked = idx === 0 || (idx === 1 && stage >= 1) || (idx === 2 && stage >= 2);
      if (!unlocked) {
        return `<div class="cdx-triplet locked" title="Scan to resolve codon ${idx + 1}">
          <div class="cdx-triplet-bars">
            <span class="cdx-nt-bar dim"></span>
            <span class="cdx-nt-bar dim"></span>
            <span class="cdx-nt-bar dim"></span>
          </div>
          <span class="cdx-triplet-txt">···</span>
        </div>`;
      }
      const chars = String(triplet).slice(0, 3).split('');
      return `<div class="cdx-triplet" title="Codon triplet ${esc(triplet)}">
        <div class="cdx-triplet-bars">
          ${chars
            .map((ch) => {
              const col = BASE_COLORS[ch] || '#94b8c2';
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
      <span class="cdx-threat-lbl">Unscanned</span>
    </div>`;
  }

  let pips = 0;
  let label = entry.category === 'dew' ? 'Habitat' : 'Harmless';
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
    label = raw.length > 18 ? `${raw.slice(0, 17)}…` : raw;
  }

  const pipColors = ['#4ce0c0', '#8ee080', '#f2ba49', '#f28a49', '#f06a7a'];
  const bars = pipColors
    .map((c, i) => `<span class="cdx-tpip ${i < pips ? 'on' : ''}" style="--pc:${c};height:${8 + i * 2}px"></span>`)
    .join('');

  return `<div class="cdx-threat-gauge ${tone}" title="${esc(typeof entry.threat === 'string' ? entry.threat : label)}">
    <div class="cdx-threat-pips">${bars}</div>
    <span class="cdx-threat-lbl">${esc(label)}</span>
  </div>`;
}

// Visual Split Diagrams (In Codon <-> Real Biology) for the Honesty Ledger tab.
function buildCheatedDiagramSvg(id, side) {
  const isCodon = side === 'codon';
  const stroke = isCodon ? '#4ce0c0' : '#f2ba49';
  const accent = isCodon ? '#5ee4f5' : '#b78bfa';
  let art = '';

  switch (id) {
    case 'wallless_flagellar_motor':
      art = isCodon
        ? `<path d="M12 24 C20 14, 28 32, 36 22" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>
           <rect x="36" y="13" width="32" height="20" rx="10" fill="rgba(76,224,192,0.22)" stroke="${stroke}" stroke-width="1.6" stroke-dasharray="3 2"/>
           <circle cx="37" cy="23" r="4" fill="none" stroke="${accent}" stroke-width="1.5"/>`
        : `<path d="M12 24 C20 16, 28 30, 36 22" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>
           <rect x="35" y="11" width="34" height="24" rx="11" fill="none" stroke="${stroke}" stroke-width="2.6"/>
           <rect x="39" y="15" width="26" height="16" rx="8" fill="rgba(242,186,73,0.18)" stroke="${stroke}" stroke-width="1"/>
           <rect x="33" y="18" width="6" height="10" rx="1.5" fill="${accent}"/>`;
      break;
    case 'compressed_gene_install':
      art = isCodon
        ? `<circle cx="38" cy="23" r="14" fill="rgba(76,224,192,0.14)" stroke="${stroke}" stroke-width="1.5"/>
           <path d="M38 11 A12 12 0 0 1 50 23" fill="none" stroke="${accent}" stroke-width="2.6" stroke-linecap="round"/>
           <line x1="38" y1="23" x2="45" y2="17" stroke="#eaf6f5" stroke-width="1.8" stroke-linecap="round"/>
           <text x="58" y="27" font-size="9" font-weight="700" font-family="ui-monospace,monospace" fill="${stroke}">5s</text>`
        : `<path d="M12 25 Q26 17, 40 25 T68 23" fill="none" stroke="${stroke}" stroke-width="1.8"/>
           <circle cx="24" cy="22" r="5" fill="rgba(242,186,73,0.25)" stroke="${stroke}" stroke-width="1.3"/>
           <circle cx="40" cy="24" r="5" fill="rgba(242,186,73,0.25)" stroke="${stroke}" stroke-width="1.3"/>
           <circle cx="56" cy="22" r="5" fill="rgba(183,139,250,0.3)" stroke="${accent}" stroke-width="1.3"/>
           <text x="40" y="40" text-anchor="middle" font-size="8" font-family="ui-monospace,monospace" fill="#96bac4">~20 aa/s</text>`;
      break;
    case 'compact_ciliate_scale':
      art = isCodon
        ? `<rect x="14" y="20" width="14" height="7" rx="3.5" fill="${accent}" opacity="0.9"/>
           <ellipse cx="52" cy="23" rx="16" ry="10" fill="rgba(76,224,192,0.24)" stroke="${stroke}" stroke-width="1.6"/>
           <text x="40" y="41" text-anchor="middle" font-size="8" font-family="ui-monospace,monospace" fill="${stroke}">~3× frame</text>`
        : `<rect x="12" y="22" width="4" height="2" rx="1" fill="${accent}"/>
           <path d="M28 5 C56 2, 74 10, 76 23 C74 36, 56 44, 28 41 C22 34, 22 12, 28 5 Z" fill="rgba(242,186,73,0.22)" stroke="${stroke}" stroke-width="1.8"/>
           <text x="52" y="26" text-anchor="middle" font-size="8.5" font-weight="700" font-family="ui-monospace,monospace" fill="${stroke}">50×–100×</text>`;
      break;
    case 'wallless_bacterial_engulfment':
      art = isCodon
        ? `<path d="M16 23 C16 11, 34 9, 44 15 C38 19, 38 27, 44 31 C34 37, 16 35, 16 23 Z" fill="rgba(76,224,192,0.24)" stroke="${stroke}" stroke-width="1.6" stroke-dasharray="3 2"/>
           <circle cx="52" cy="23" r="8" fill="rgba(94,228,245,0.34)" stroke="${accent}" stroke-width="1.5"/>`
        : `<path d="M18 23 C18 11, 36 9, 46 15 C40 19, 40 27, 46 31 C36 37, 18 35, 18 23 Z" fill="rgba(242,186,73,0.2)" stroke="${stroke}" stroke-width="2.4"/>
           <circle cx="54" cy="23" r="7" fill="none" stroke="${accent}" stroke-width="1.6"/>
           <text x="40" y="42" text-anchor="middle" font-size="7.5" font-family="ui-monospace,monospace" fill="#96bac4">Planctomycetes</text>`;
      break;
    case 'local_oxygen_scaling':
      art = isCodon
        ? `<circle cx="28" cy="22" r="10" fill="rgba(94,228,245,0.22)" stroke="${accent}" stroke-width="1.5"/>
           <circle cx="54" cy="26" r="11" fill="rgba(240,106,122,0.24)" stroke="#f06a7a" stroke-width="1.3" stroke-dasharray="3 2"/>
           <text x="28" y="25" text-anchor="middle" font-size="8" font-weight="700" fill="${accent}">O₂</text>`
        : `<line x1="12" y1="22" x2="68" y2="22" stroke="${stroke}" stroke-width="1.6" stroke-dasharray="4 3"/>
           <circle cx="22" cy="22" r="3" fill="${accent}"/>
           <circle cx="40" cy="22" r="3" fill="${accent}" opacity="0.6"/>
           <circle cx="58" cy="22" r="3" fill="${accent}" opacity="0.3"/>
           <text x="40" y="38" text-anchor="middle" font-size="7.5" font-family="ui-monospace,monospace" fill="${stroke}">100+ µm biofilm</text>`;
      break;
    case 'codon_chimera_tools':
      art = isCodon
        ? `<circle cx="18" cy="23" r="6" fill="rgba(76,224,192,0.25)" stroke="${stroke}" stroke-width="1.5"/>
           <line x1="24" y1="23" x2="58" y2="23" stroke="${accent}" stroke-width="1.8"/>
           <polygon points="58,18 67,23 58,28" fill="${accent}"/>`
        : `<path d="M14 25 Q24 14, 34 25" fill="none" stroke="${stroke}" stroke-width="1.8"/>
           <line x1="40" y1="12" x2="40" y2="34" stroke="rgba(148,184,194,0.35)" stroke-width="1" stroke-dasharray="2 2"/>
           <path d="M48 18 L54 15 M56 26 L64 24 M49 30 L57 31" stroke="${accent}" stroke-width="1.8" stroke-linecap="round"/>`;
      break;
    case 'visible_lux_and_caustics':
      art = isCodon
        ? `<circle cx="40" cy="23" r="16" fill="rgba(94,228,245,0.22)" stroke="${accent}" stroke-width="1.1" stroke-dasharray="3 3"/>
           <rect x="26" y="18" width="12" height="5" rx="2.5" fill="${stroke}"/>
           <rect x="42" y="24" width="12" height="5" rx="2.5" fill="${accent}"/>`
        : `<g fill="${stroke}" opacity="0.85">
             <circle cx="28" cy="18" r="2.1"/><circle cx="34" cy="16" r="2.1"/><circle cx="40" cy="18" r="2.1"/>
             <circle cx="46" cy="16" r="2.1"/><circle cx="52" cy="19" r="2.1"/><circle cx="31" cy="24" r="2.1"/>
             <circle cx="37" cy="23" r="2.1"/><circle cx="43" cy="24" r="2.1"/><circle cx="49" cy="25" r="2.1"/>
             <circle cx="34" cy="29" r="2.1"/><circle cx="41" cy="30" r="2.1"/><circle cx="47" cy="29" r="2.1"/>
           </g>
           <text x="40" y="42" text-anchor="middle" font-size="7.5" font-family="ui-monospace,monospace" fill="${stroke}">10⁶+ quorum</text>`;
      break;
    default:
      art = `<circle cx="40" cy="23" r="11" fill="rgba(76,224,192,0.2)" stroke="${stroke}" stroke-width="1.6"/>`;
      break;
  }

  return `<svg viewBox="0 0 80 46" width="80" height="46" aria-hidden="true">${art}</svg>`;
}

function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = /* css */ `
/* Unified Dark-Field Optical Glass Instrument Tokens (ZERO backdrop-filter: blur) */
:root {
  --cdx-surface: linear-gradient(168deg, rgba(10, 22, 33, 0.96), rgba(6, 14, 22, 0.98));
  --cdx-surface-solid: rgba(10, 21, 32, 0.96);
  --cdx-surface-2: rgba(13, 27, 40, 0.94);
  --cdx-card: rgba(12, 26, 38, 0.92);
  --cdx-card-hover: rgba(18, 37, 53, 0.98);
  --cdx-backdrop: rgba(3, 9, 15, 0.64);
  --cdx-border: rgba(130, 224, 212, 0.17);
  --cdx-border-strong: rgba(76, 224, 192, 0.52);
  --cdx-ink: #eaf6f5;
  --cdx-ink-soft: #97bcc4;
  --cdx-ink-dim: #648794;
  --cdx-jade: #4ce0c0;
  --cdx-jade-soft: rgba(76, 224, 192, 0.14);
  --cdx-cyan: #5ee4f5;
  --cdx-amber: #f2ba49;
  --cdx-amber-soft: rgba(242, 186, 73, 0.16);
  --cdx-orchid: #b78bfa;
  --cdx-orchid-soft: rgba(183, 139, 250, 0.16);
  --cdx-coral: #f06a7a;
  --cdx-coral-soft: rgba(240, 106, 122, 0.16);
  --cdx-float-bg: rgba(9, 21, 32, 0.88);
  --cdx-shadow: 0 22px 54px rgba(1, 7, 13, 0.62), 0 2px 12px rgba(1, 7, 13, 0.36);
  --cdx-shadow-sm: 0 8px 24px rgba(1, 7, 13, 0.45);
  --cdx-input-bg: rgba(8, 18, 28, 0.92);
  --cdx-text-shadow: 0 1px 4px rgba(2, 9, 15, 0.88);
}

html[data-theme="dusk"] {
  --cdx-float-bg: rgba(18, 22, 33, 0.88);
  --cdx-border: rgba(212, 180, 150, 0.22);
}

html[data-theme="night"] {
  --cdx-float-bg: rgba(7, 16, 27, 0.92);
  --cdx-border: rgba(120, 224, 214, 0.19);
}

/* ----------------------------------------------------- Overlay Layer (Hairline Reticle + Sensor+) */
.cdx-overlay {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 24;
  font-family: var(--font, "Avenir Next", "Helvetica Neue", Inter, sans-serif);
  color: var(--cdx-ink);
}

.cdx-reticle {
  position: fixed;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  will-change: transform, opacity;
  opacity: 0;
  transition: opacity 0.16s ease-out;
}
.cdx-reticle.vis { opacity: 1; }
.cdx-reticle.vis.over-hero:not(.scanning) { opacity: 0.52; }
.cdx-reticle.vis.over-hero:hover { opacity: 1; }

.cdx-reticle-core {
  position: absolute;
  left: -34px;
  top: -34px;
  width: 68px;
  height: 68px;
  pointer-events: auto;
  cursor: pointer;
  background: none;
  border: 0;
  padding: 0;
  outline: none;
}
.cdx-reticle-core svg {
  display: block;
  width: 68px;
  height: 68px;
  overflow: visible;
}
.cdx-reticle-brackets {
  stroke: rgba(154, 236, 240, 0.85);
  stroke-width: 1.35;
  fill: none;
  stroke-linecap: round;
  transition: stroke 0.16s;
}
.cdx-reticle.scanning .cdx-reticle-brackets {
  stroke: var(--cdx-jade);
}
.cdx-reticle-track {
  fill: none;
  stroke: rgba(130, 224, 212, 0.18);
  stroke-width: 1.25;
}
.cdx-reticle-ring {
  fill: none;
  stroke: var(--cdx-jade);
  stroke-width: 2.3;
  stroke-linecap: round;
  transform: rotate(-90deg);
  transform-origin: 34px 34px;
}

/* Sleek hairline smoked dark-glass readout pill beneath the optical reticle */
.cdx-reticle-tag {
  position: absolute;
  left: 0;
  top: 38px;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 2px;
  padding: 4px 9px;
  border-radius: 9px;
  background: rgba(6, 16, 24, 0.72);
  border: 1px solid rgba(130, 224, 212, 0.24);
  box-shadow: 0 4px 14px rgba(2, 9, 15, 0.42);
  white-space: nowrap;
  pointer-events: none;
  text-shadow: var(--cdx-text-shadow);
}
.cdx-reticle-title {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--cdx-ink);
  letter-spacing: 0.02em;
  padding-bottom: 2px;
  border-bottom: 1px solid rgba(130, 224, 212, 0.26);
}
.cdx-reticle-title.cipher {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--cdx-cyan);
  letter-spacing: 0.06em;
}
.cdx-reticle-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  color: var(--cdx-ink-soft);
  font-variant-numeric: tabular-nums;
}
.cdx-key-pill {
  display: inline-grid;
  place-items: center;
  min-width: 18px;
  height: 17px;
  padding: 0 5px;
  border-radius: 5px;
  background: rgba(76, 224, 192, 0.22);
  border: 1px solid rgba(76, 224, 192, 0.55);
  color: var(--cdx-jade);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-shadow: none;
}

/* ----------------------------------------------------- Chemotactic Sensor+ Indicator */
.cdx-sensor {
  position: fixed;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  opacity: 0;
  will-change: transform, opacity;
  transition: opacity 0.2s ease;
}
.cdx-sensor.vis { opacity: 1; }

.cdx-sensor-ring {
  position: absolute;
  left: -17px;
  top: -17px;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1.6px solid var(--cdx-jade);
  box-shadow: 0 0 12px rgba(76, 224, 192, 0.28);
  transform-origin: center;
}
.cdx-sensor-arrow {
  position: absolute;
  left: -11px;
  top: -11px;
  width: 22px;
  height: 22px;
  display: grid;
  place-items: center;
  transform-origin: center;
}
.cdx-sensor-arrow svg {
  width: 20px;
  height: 20px;
  fill: var(--cdx-jade);
}
.cdx-sensor-label {
  position: absolute;
  left: 22px;
  top: -12px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--cdx-float-bg);
  border: 1px solid var(--cdx-border-strong);
  font-size: 11px;
  font-weight: 600;
  color: var(--cdx-ink);
  white-space: nowrap;
  box-shadow: var(--cdx-shadow-sm);
  font-variant-numeric: tabular-nums;
}
.cdx-sensor.flip-x .cdx-sensor-label {
  left: auto;
  right: 22px;
}
.cdx-sensor-label .cdx-s-dist {
  color: var(--cdx-jade);
  font-weight: 700;
}

.cdx-sensor-search {
  position: fixed;
  bottom: 60px;
  right: 18px;
  display: none;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--cdx-float-bg);
  border: 1px solid var(--cdx-border-strong);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--cdx-ink);
  box-shadow: var(--cdx-shadow-sm);
}
.cdx-sensor-search.vis { display: inline-flex; }
.cdx-pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--cdx-jade);
  animation: cdx-pulse 1.5s ease-in-out infinite;
}
@keyframes cdx-pulse {
  0%, 100% { transform: scale(0.85); opacity: 0.5; }
  50% { transform: scale(1.25); opacity: 1; }
}

/* ----------------------------------------------------- Darkfield Slide Toast & Sight Ping */
.cdx-toast-host {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 32;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
  max-width: min(460px, calc(100vw - 28px));
  font-family: var(--font, "Avenir Next", "Helvetica Neue", Inter, sans-serif);
}

.cdx-toast {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px 8px 8px;
  border-radius: 13px;
  background: var(--cdx-float-bg);
  border: 1px solid var(--cdx-border-strong);
  box-shadow: var(--cdx-shadow);
  color: var(--cdx-ink);
  pointer-events: auto;
  transform: translateY(-16px);
  opacity: 0;
  transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease;
}
.cdx-toast.show {
  transform: translateY(0);
  opacity: 1;
}

.cdx-toast-thumb {
  position: relative;
  width: 58px;
  height: 58px;
  border-radius: 9px;
  overflow: hidden;
  flex: none;
  background: #081520;
  border: 1px solid rgba(130, 224, 212, 0.26);
}
.cdx-toast-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cdx-toast-body {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}
.cdx-toast-name {
  display: flex;
  align-items: center;
  gap: 7px;
}
.cdx-toast-name strong {
  font-size: 14px;
  font-weight: 700;
  color: var(--cdx-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cdx-toast-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11px;
}
.cdx-dna-orb {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px 2px 5px;
  border-radius: 999px;
  background: rgba(76, 224, 192, 0.18);
  border: 1px solid rgba(76, 224, 192, 0.5);
  color: var(--cdx-jade);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.cdx-dna-orb svg { display: block; width: 13px; height: 13px; }
.cdx-pips-3 {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.cdx-pip {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: rgba(148, 184, 194, 0.22);
  border: 1px solid rgba(148, 184, 194, 0.28);
}
.cdx-pip.s1 { background: var(--cdx-cyan); border-color: var(--cdx-cyan); }
.cdx-pip.s2 { background: var(--cdx-jade); border-color: var(--cdx-jade); }
.cdx-pip.s3 { background: var(--cdx-orchid); border-color: var(--cdx-amber); }

.cdx-toast-disc {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--cdx-amber);
}
.cdx-toast-btn {
  margin-left: 2px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 10px;
  border-radius: 9px;
  border: 1px solid var(--cdx-border);
  background: rgba(16, 33, 48, 0.9);
  color: var(--cdx-ink);
  font: 600 11px/1 var(--font, sans-serif);
  cursor: pointer;
  white-space: nowrap;
  flex: none;
  transition: border-color 0.15s, background 0.15s;
}
.cdx-toast-btn:hover {
  border-color: var(--cdx-border-strong);
  background: rgba(22, 46, 65, 0.96);
}

.cdx-sight-ping {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--cdx-float-bg);
  border: 1px solid var(--cdx-border);
  box-shadow: var(--cdx-shadow-sm);
  color: var(--cdx-ink);
  font-size: 11.5px;
  font-weight: 600;
  opacity: 0;
  transform: translateY(-10px);
  transition: opacity 0.22s ease, transform 0.22s ease;
}
.cdx-sight-ping.show {
  opacity: 1;
  transform: translateY(0);
}
.cdx-sight-ping code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--cdx-cyan);
  font-weight: 700;
}

/* ----------------------------------------------------- Corner Trigger Chip */
.cdx-corner-chip {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 26;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 999px;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-float-bg);
  color: var(--cdx-ink);
  font: 600 12px/1 var(--font, sans-serif);
  box-shadow: var(--cdx-shadow-sm);
  cursor: pointer;
  pointer-events: auto;
  transition: transform 0.15s, border-color 0.15s, background 0.15s;
}
.cdx-corner-chip:hover {
  border-color: var(--cdx-border-strong);
  background: rgba(16, 34, 49, 0.96);
  transform: translateY(-1px);
}
.cdx-corner-chip .cdx-chip-count {
  color: var(--cdx-jade);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.cdx-corner-chip .cdx-chip-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--cdx-jade);
  display: none;
}
.cdx-corner-chip.has-new .cdx-chip-dot { display: inline-block; }

/* ----------------------------------------------------- Honesty Chips & Badges */
.cdx-gem-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px 3px 6px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  white-space: nowrap;
  border: 1px solid rgba(130, 224, 212, 0.18);
  background: rgba(16, 33, 48, 0.86);
  color: var(--cdx-ink);
}
.cdx-gem-pill svg { display: block; flex: none; }
.cdx-gem-pill.established { border-color: rgba(76, 224, 192, 0.36); color: #7ef0d6; }
.cdx-gem-pill.debated { border-color: rgba(242, 186, 73, 0.4); color: #f8d27d; }
.cdx-gem-pill.hypothesis { border-color: rgba(183, 139, 250, 0.4); color: #d3baff; }
.cdx-gem-pill.staging { border-color: rgba(242, 148, 86, 0.42); color: #f9ba8f; }
.cdx-gem-pill.invention { border-color: rgba(240, 106, 122, 0.42); color: #ff9eb0; }
.cdx-gem-pill.road { border-color: rgba(212, 134, 206, 0.42); color: #f0b2ea; }

/* ----------------------------------------------------- Field Codex Drawer Modal */
.cdx-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 75;
  display: none;
  place-items: center;
  padding: 18px;
  background: var(--cdx-backdrop);
  font-family: var(--font, "Avenir Next", "Helvetica Neue", Inter, sans-serif);
  color: var(--cdx-ink);
}
.cdx-drawer-backdrop.open { display: grid; }

.cdx-drawer {
  width: min(1180px, 100%);
  height: min(770px, calc(100vh - 36px));
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  background: var(--cdx-surface);
  border: 1px solid var(--cdx-border);
  box-shadow: var(--cdx-shadow);
  overflow: hidden;
}

.cdx-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 18px;
  border-bottom: 1px solid var(--cdx-border);
  background: rgba(8, 18, 28, 0.92);
}
.cdx-header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.cdx-header-emblem {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: rgba(76, 224, 192, 0.12);
  border: 1px solid rgba(76, 224, 192, 0.34);
  color: var(--cdx-jade);
  flex: none;
}
.cdx-header-emblem svg { display: block; width: 20px; height: 20px; }
.cdx-title-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.cdx-title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--cdx-ink);
}
.cdx-subtitle {
  font-size: 11.5px;
  color: var(--cdx-ink-soft);
  font-variant-numeric: tabular-nums;
}
.cdx-progress-bar {
  width: 150px;
  height: 6px;
  border-radius: 999px;
  background: rgba(130, 224, 212, 0.12);
  overflow: hidden;
  display: flex;
}
.cdx-pb-seq { background: linear-gradient(90deg, #b78bfa, #f2ba49); height: 100%; transition: width 0.25s; }
.cdx-pb-scan { background: var(--cdx-jade); height: 100%; transition: width 0.25s; }
.cdx-pb-sight { background: rgba(94, 228, 245, 0.42); height: 100%; transition: width 0.25s; }

.cdx-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cdx-active-track-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--cdx-jade-soft);
  border: 1px solid var(--cdx-border-strong);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--cdx-ink);
}
.cdx-active-track-pill button {
  border: 0;
  background: none;
  color: var(--cdx-ink-soft);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  padding: 0 2px;
}
.cdx-close-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 9px;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-card);
  color: var(--cdx-ink);
  font: 600 12px/1 var(--font, sans-serif);
  cursor: pointer;
  transition: border-color 0.15s;
}
.cdx-close-btn:hover { border-color: var(--cdx-border-strong); }

/* Tabs & Filter Bar */
.cdx-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 9px 18px;
  border-bottom: 1px solid var(--cdx-border);
  background: rgba(11, 23, 35, 0.88);
}
.cdx-tabs {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.cdx-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--cdx-ink-soft);
  font: 600 12px/1 var(--font, sans-serif);
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.cdx-tab:hover {
  color: var(--cdx-ink);
  background: rgba(130, 224, 212, 0.08);
}
.cdx-tab.active {
  background: rgba(76, 224, 192, 0.18);
  border-color: rgba(76, 224, 192, 0.48);
  color: var(--cdx-ink);
}
.cdx-tab-cnt {
  font-size: 10.5px;
  color: var(--cdx-jade);
  font-variant-numeric: tabular-nums;
}

.cdx-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.cdx-search {
  width: 176px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-input-bg);
  color: var(--cdx-ink);
  font: 500 11.5px/1.2 var(--font, sans-serif);
  outline: none;
}
.cdx-search::placeholder { color: var(--cdx-ink-dim); }
.cdx-search:focus { border-color: var(--cdx-border-strong); }
.cdx-filter-pills {
  display: inline-flex;
  gap: 4px;
}
.cdx-fpill {
  padding: 5px 9px;
  border-radius: 999px;
  border: 1px solid var(--cdx-border);
  background: transparent;
  color: var(--cdx-ink-soft);
  font: 600 11px/1 var(--font, sans-serif);
  cursor: pointer;
}
.cdx-fpill.active {
  background: var(--cdx-jade-soft);
  border-color: var(--cdx-border-strong);
  color: var(--cdx-jade);
}

/* Main Split Workspace */
.cdx-main {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.48fr) minmax(320px, 0.92fr);
}

.cdx-grid-pane {
  overflow-y: auto;
  padding: 14px 16px 20px;
  border-right: 1px solid var(--cdx-border);
}
.cdx-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(158px, 1fr));
  gap: 11px;
}
.cdx-empty {
  padding: 36px 20px;
  text-align: center;
  color: var(--cdx-ink-soft);
  font-size: 13px;
}

/* Plate-Dominant Specimen Card (~85% plate, minimal 1-line footer) */
.cdx-card {
  position: relative;
  display: flex;
  flex-direction: column;
  text-align: left;
  padding: 0;
  border-radius: 11px;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-card);
  color: var(--cdx-ink);
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.14s, border-color 0.14s, box-shadow 0.14s;
}
.cdx-card:hover {
  transform: translateY(-2px);
  border-color: var(--cdx-border-strong);
  background: var(--cdx-card-hover);
}
.cdx-card.selected {
  border-color: var(--cdx-jade);
  box-shadow: 0 0 0 1px var(--cdx-jade), 0 8px 22px rgba(76, 224, 192, 0.16);
}
.cdx-card-plate {
  position: relative;
  width: 100%;
  aspect-ratio: 160 / 112;
  background: #081520;
  overflow: hidden;
}
.cdx-card-plate img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cdx-card-ring {
  position: absolute;
  top: 6px;
  left: 6px;
  width: 22px;
  height: 22px;
  pointer-events: none;
}
.cdx-card-ring svg { display: block; }

.cdx-card-trophic {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: rgba(7, 16, 25, 0.8);
  border: 1px solid rgba(130, 224, 212, 0.24);
  color: var(--cdx-ink-soft);
}
.cdx-card-trophic svg { display: block; width: 13px; height: 13px; }
.cdx-card-trophic.photo { color: var(--cdx-jade); border-color: rgba(76, 224, 192, 0.42); }
.cdx-card-trophic.predator { color: var(--cdx-coral); border-color: rgba(240, 106, 122, 0.45); }
.cdx-card-trophic.phage { color: var(--cdx-orchid); border-color: rgba(183, 139, 250, 0.45); }
.cdx-card-trophic.forager { color: var(--cdx-cyan); border-color: rgba(94, 228, 245, 0.36); }
.cdx-card-trophic.struct { color: #b5ddd4; border-color: rgba(181, 221, 212, 0.32); }
.cdx-card-trophic.phenom { color: var(--cdx-amber); border-color: rgba(242, 186, 73, 0.42); }
.cdx-card-trophic.tracked {
  box-shadow: 0 0 0 2px var(--cdx-jade);
}

.cdx-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  background: rgba(8, 18, 28, 0.94);
  border-top: 1px solid rgba(130, 224, 212, 0.1);
}
.cdx-card-name {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--cdx-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.cdx-card-name.cipher {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--cdx-cyan);
  font-size: 10.5px;
  letter-spacing: 0.03em;
}
.cdx-card-um {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  color: var(--cdx-ink-soft);
  white-space: nowrap;
  flex: none;
}

/* ----------------------------------------------------- Interactive Drop Web Pane */
.cdx-web-pane {
  display: none;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--cdx-border);
  background: radial-gradient(circle at 48% 36%, rgba(16, 36, 52, 0.94), rgba(7, 16, 25, 0.98));
}
.cdx-web-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 9px 14px;
  border-bottom: 1px solid var(--cdx-border);
  background: rgba(8, 19, 29, 0.88);
}
.cdx-web-legend {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.cdx-flow-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid var(--cdx-border);
  background: rgba(12, 26, 39, 0.86);
  color: var(--cdx-ink-soft);
  font: 600 11px/1 var(--font, sans-serif);
  cursor: pointer;
  transition: border-color 0.14s, color 0.14s, background 0.14s;
}
.cdx-flow-btn:hover { color: var(--cdx-ink); border-color: var(--cdx-border-strong); }
.cdx-flow-btn.active {
  color: var(--cdx-ink);
  border-color: var(--fc, var(--cdx-jade));
  background: rgba(76, 224, 192, 0.14);
}
.cdx-flow-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--fc, var(--cdx-jade));
}
.cdx-web-hint {
  font-size: 11px;
  color: var(--cdx-ink-dim);
}
.cdx-web-canvas {
  flex: 1;
  min-height: 0;
  padding: 8px 10px;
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
.cdx-web-node {
  cursor: pointer;
}
.cdx-web-node:hover .cdx-web-node-ring {
  stroke: var(--cdx-jade);
  stroke-width: 2.4;
}
.cdx-web-node.selected .cdx-web-node-ring {
  stroke: #ffffff;
  stroke-width: 2.5;
}
.cdx-web-edge {
  transition: opacity 0.16s ease;
}

/* ----------------------------------------------------- Visual-First Specimen Inspector */
.cdx-inspector {
  overflow-y: auto;
  padding: 15px 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  background: rgba(8, 18, 28, 0.72);
}
.cdx-inspector > * {
  flex-shrink: 0;
}

.cdx-plate-hero {
  position: relative;
  width: 100%;
  aspect-ratio: 160 / 112;
  max-height: 210px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid rgba(130, 224, 212, 0.26);
  background: #081520;
}
.cdx-plate-hero img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.cdx-plate-hero.live-photo img {
  object-fit: cover;
}
.cdx-plate-reticles {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.cdx-plate-top-left {
  position: absolute;
  top: 8px;
  left: 8px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px 3px 4px;
  border-radius: 999px;
  background: rgba(6, 15, 24, 0.84);
  border: 1px solid rgba(130, 224, 212, 0.24);
  font-size: 10px;
  font-weight: 700;
  color: var(--cdx-ink);
}
.cdx-plate-top-left svg { display: block; }
.cdx-plate-scale {
  position: absolute;
  right: 10px;
  bottom: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  pointer-events: none;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 9px;
  font-weight: 700;
  color: #bceef4;
  text-shadow: var(--cdx-text-shadow);
}
.cdx-plate-scale-bar {
  width: 28px;
  height: 4px;
  border: 1.2px solid #9be4ec;
  border-top: 0;
}
.cdx-plate-cap-tag {
  position: absolute;
  left: 9px;
  bottom: 8px;
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(6, 15, 24, 0.78);
  border: 1px solid rgba(130, 224, 212, 0.16);
  font-size: 9.5px;
  font-weight: 600;
  color: var(--cdx-ink-soft);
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
  font-size: 17.5px;
  font-weight: 700;
  color: var(--cdx-ink);
  line-height: 1.2;
}
.cdx-insp-size {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  font-weight: 700;
  color: var(--cdx-cyan);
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
  font-size: 12px;
  font-style: italic;
  color: var(--cdx-ink-soft);
}

/* Visual Telemetry Strip: 24h Dial + Codon Blocks + Threat Gauge */
.cdx-telemetry {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
  padding: 10px;
  border-radius: 12px;
  background: rgba(11, 24, 36, 0.88);
  border: 1px solid var(--cdx-border);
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
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--cdx-ink-dim);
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
  gap: 6px;
  flex-wrap: wrap;
}
.cdx-triplet {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 5px;
  border-radius: 7px;
  background: rgba(7, 16, 25, 0.84);
  border: 1px solid rgba(130, 224, 212, 0.18);
}
.cdx-triplet.locked { opacity: 0.48; border-style: dashed; }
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
  width: 10px;
  height: 7px;
  border-radius: 2px;
  background: var(--nt, #5ee4f5);
}
.cdx-nt-bar.dim::before {
  background: rgba(148, 184, 194, 0.24);
}
.cdx-nt-bar i {
  font-style: normal;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 9.5px;
  font-weight: 700;
  color: var(--nt, var(--cdx-ink));
  line-height: 1;
}
.cdx-triplet-txt {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 9.5px;
  color: var(--cdx-ink-soft);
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
  gap: 8px;
}
.cdx-threat-pips {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 16px;
}
.cdx-tpip {
  width: 5px;
  height: 10px;
  border-radius: 2px;
  background: rgba(148, 184, 194, 0.18);
}
.cdx-tpip.on {
  background: var(--pc, var(--cdx-amber));
}
.cdx-threat-lbl {
  font-size: 11px;
  font-weight: 700;
  color: var(--cdx-ink-soft);
}
.cdx-threat-gauge.safe .cdx-threat-lbl { color: var(--cdx-jade); }
.cdx-threat-gauge.warn .cdx-threat-lbl { color: var(--cdx-amber); }
.cdx-threat-gauge.danger .cdx-threat-lbl { color: var(--cdx-coral); }

.cdx-role-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(16, 34, 49, 0.88);
  border: 1px solid rgba(130, 224, 212, 0.2);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--cdx-ink-soft);
}
.cdx-role-tag svg { display: block; width: 12px; height: 12px; }

/* Concise 1-line observation + Collapsible Field Notes */
.cdx-obs-line {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--cdx-ink);
}
.cdx-locked-note {
  padding: 9px 11px;
  border-radius: 10px;
  background: rgba(183, 139, 250, 0.1);
  border: 1px solid rgba(183, 139, 250, 0.24);
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--cdx-ink-soft);
}

.cdx-details {
  border-radius: 10px;
  border: 1px solid var(--cdx-border);
  background: rgba(11, 24, 36, 0.72);
  overflow: hidden;
}
.cdx-details summary {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 11px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--cdx-ink-soft);
  cursor: pointer;
  list-style: none;
  user-select: none;
}
.cdx-details summary::-webkit-details-marker { display: none; }
.cdx-details summary:hover { color: var(--cdx-ink); }
.cdx-details summary svg { display: block; width: 14px; height: 14px; color: var(--cdx-jade); flex: none; }
.cdx-details-caret {
  margin-left: auto;
  font-size: 10px;
  transition: transform 0.16s;
}
.cdx-details[open] .cdx-details-caret { transform: rotate(90deg); }
.cdx-details-body {
  padding: 0 11px 11px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-top: 1px solid rgba(130, 224, 212, 0.1);
}
.cdx-detail-block {
  padding-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.cdx-detail-block strong {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--cdx-jade);
}
.cdx-detail-block p {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--cdx-ink-soft);
}
.cdx-detail-cite {
  font-size: 10.5px;
  color: var(--cdx-ink-dim);
}

/* Clickable Knowledge-Gate Evolution Medallions */
.cdx-kg-section {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.cdx-kg-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.cdx-evo-medallion {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 9px 6px 7px;
  border-radius: 10px;
  border: 1px solid var(--cdx-border);
  background: rgba(12, 26, 39, 0.9);
  color: var(--cdx-ink);
  text-align: left;
  cursor: default;
  transition: border-color 0.15s, background 0.15s, transform 0.14s;
}
.cdx-evo-medallion.clickable { cursor: pointer; }
.cdx-evo-medallion.clickable:hover {
  border-color: var(--cdx-amber);
  background: rgba(19, 39, 56, 0.96);
  transform: translateY(-1px);
}
.cdx-evo-medallion.unlocked {
  border-color: rgba(242, 186, 73, 0.42);
  background: rgba(242, 186, 73, 0.08);
}
.cdx-evo-icon {
  position: relative;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #081520;
  border: 1px solid rgba(130, 224, 212, 0.24);
  flex: none;
}
.cdx-evo-medallion:not(.unlocked) .cdx-evo-icon { opacity: 0.52; filter: grayscale(0.75); }
.cdx-evo-medallion.unlocked .cdx-evo-icon { border-color: rgba(242, 186, 73, 0.65); }
.cdx-evo-icon svg { display: block; width: 24px; height: 24px; }
.cdx-disc-pip {
  position: absolute;
  top: -4px;
  right: -6px;
  padding: 1px 4px;
  border-radius: 999px;
  background: var(--cdx-amber);
  color: #091520;
  font-size: 8.5px;
  font-weight: 800;
  line-height: 1.1;
}
.cdx-evo-lbl {
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.25;
  color: var(--cdx-ink);
  min-width: 0;
  overflow-wrap: break-word;
}

.cdx-actions {
  margin-top: auto;
  padding-top: 4px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.cdx-track-btn {
  width: 100%;
  padding: 9px 14px;
  border-radius: 10px;
  border: 1px solid rgba(76, 224, 192, 0.6);
  background: rgba(76, 224, 192, 0.18);
  color: var(--cdx-jade);
  font: 700 12.5px/1 var(--font, sans-serif);
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}
.cdx-track-btn:hover:not(:disabled) {
  background: rgba(76, 224, 192, 0.28);
  border-color: var(--cdx-jade);
}
.cdx-track-btn.tracking {
  background: rgba(240, 106, 122, 0.12);
  border-color: rgba(240, 106, 122, 0.45);
  color: #ff9eaa;
}
.cdx-track-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
  background: rgba(12, 25, 36, 0.7);
  border-color: var(--cdx-border);
  color: var(--cdx-ink-soft);
}
.cdx-track-hint {
  font-size: 10.5px;
  color: var(--cdx-ink-dim);
  text-align: center;
}

/* ----------------------------------------------------- Visual-First Honesty Tab */
.cdx-cheated-pane {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.cdx-cheated-intro {
  margin: 0;
  max-width: 780px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--cdx-ink-soft);
}
.cdx-cheated-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 13px;
}
.cdx-cheat-card {
  padding: 14px 15px;
  border-radius: 13px;
  background: var(--cdx-card);
  border: 1px solid var(--cdx-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.cdx-cheat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.cdx-cheat-head h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--cdx-ink);
}
.cdx-cheat-split {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 8px;
  padding: 10px 10px;
  border-radius: 10px;
  background: #081520;
  border: 1px solid rgba(130, 224, 212, 0.14);
}
.cdx-cheat-side {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.cdx-cheat-side svg { display: block; }
.cdx-cheat-side span {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--cdx-ink-soft);
}
.cdx-cheat-side.codon span { color: var(--cdx-jade); }
.cdx-cheat-side.bio span { color: var(--cdx-amber); }
.cdx-cheat-bridge {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  color: var(--cdx-ink-dim);
  font-size: 13px;
  font-weight: 700;
}
.cdx-cheat-bullets {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cdx-cheat-bullets li {
  display: flex;
  align-items: baseline;
  gap: 7px;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--cdx-ink);
}
.cdx-cb-tag {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 1px 6px;
  border-radius: 5px;
  white-space: nowrap;
  flex: none;
}
.cdx-cb-tag.codon { background: var(--cdx-jade-soft); color: var(--cdx-jade); }
.cdx-cb-tag.bio { background: var(--cdx-amber-soft); color: var(--cdx-amber); }
.cdx-cb-tag.alt { background: var(--cdx-orchid-soft); color: var(--cdx-orchid); }
.cdx-cheat-src {
  font-size: 10.5px;
  color: var(--cdx-ink-dim);
}

@media (max-width: 960px), (max-height: 620px) {
  .cdx-drawer-backdrop { padding: 10px; }
  .cdx-drawer { height: min(770px, calc(100vh - 20px)); }
  .cdx-header { padding: 10px 14px; gap: 10px; }
  .cdx-nav { padding: 8px 14px; gap: 8px; }
  .cdx-main {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto;
    overflow-y: auto;
  }
  .cdx-grid-pane,
  .cdx-web-pane {
    border-right: 0;
    border-bottom: 1px solid var(--cdx-border);
    min-height: 140px;
    max-height: 250px;
  }
  .cdx-inspector {
    min-height: 0;
    overflow-y: visible;
    padding: 14px 16px 20px;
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
    this.bindKeys = options.bindKeys !== false;
    this.showCornerChip = options.showCornerChip !== false;

    this._container = options.container || (typeof document !== 'undefined' ? document.body : null);
    this._open = false;
    this._activeTab = 'all'; // 'all' | 'organism' | 'dew' | 'phenomenon' | 'web' | 'cheated'
    this._statusFilter = 'all'; // 'all' | 'discovered' | 'unscanned' | 'sequenced'
    this._webFlowFilter = 'all'; // 'all' | 'o2' | 'nutrient' | 'predation' | 'symbiosis'
    this._searchQuery = '';
    this._selectedId = null;
    this._unreadCount = 0;

    // Reticle & Sensor+ dirty-check state (zero DOM writes when stationary/hidden)
    this._rVis = false;
    this._rx = -9999;
    this._ry = -9999;
    this._rKey = '';
    this._rDist = '';
    this._rProg = -1;
    this._rScanning = false;
    this._rOverHero = false;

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

    // Toast queue
    this._toastQueue = [];
    this._activeToast = null;
    this._toastTimer = null;
    this._toastExitTimer = null;
    this._sightPingTimer = null;

    this._unsubs = [];
    this._dom = {};

    if (this._container && typeof document !== 'undefined') {
      injectStyles();
      this._buildDom();
      this._bindEvents();
      this._refreshCornerChip();
    }
  }

  _buildDom() {
    // 1. Live world overlay: hairline optical reticle + Sensor+ indicator
    const overlay = document.createElement('div');
    overlay.className = 'cdx-overlay';
    overlay.innerHTML = `
      <div class="cdx-reticle" aria-hidden="true">
        <button type="button" class="cdx-reticle-core" title="Scan specimen (V)">
          <svg viewBox="0 0 68 68">
            <path class="cdx-reticle-brackets" d="M13 21 V13 H21 M47 13 H55 V21 M13 47 V55 H21 M47 55 H55 V47"/>
            <line x1="34" y1="6" x2="34" y2="10" stroke="rgba(130,224,212,0.42)" stroke-width="1"/>
            <line x1="34" y1="58" x2="34" y2="62" stroke="rgba(130,224,212,0.42)" stroke-width="1"/>
            <line x1="6" y1="34" x2="10" y2="34" stroke="rgba(130,224,212,0.42)" stroke-width="1"/>
            <line x1="58" y1="34" x2="62" y2="34" stroke="rgba(130,224,212,0.42)" stroke-width="1"/>
            <circle class="cdx-reticle-track" cx="34" cy="34" r="${RING_RADIUS}"/>
            <circle class="cdx-reticle-ring" cx="34" cy="34" r="${RING_RADIUS}" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${RING_CIRCUMFERENCE.toFixed(2)}"/>
          </svg>
        </button>
        <div class="cdx-reticle-tag">
          <div class="cdx-reticle-title"></div>
          <div class="cdx-reticle-meta">
            <span class="cdx-r-dist"></span>
            <span class="cdx-r-prompt"></span>
          </div>
        </div>
      </div>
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

    // 2. Top-center Darkfield Slide Toast Host
    const toastHost = document.createElement('div');
    toastHost.className = 'cdx-toast-host';
    toastHost.setAttribute('aria-live', 'polite');
    toastHost.innerHTML = `<div class="cdx-sight-ping"></div>`;
    this._container.appendChild(toastHost);

    // 3. Corner Field Codex trigger chip (hidden when hud.js owns the bottom dock)
    const cornerChip = document.createElement('button');
    cornerChip.type = 'button';
    cornerChip.className = 'cdx-corner-chip';
    cornerChip.innerHTML = `
      <span class="cdx-chip-dot"></span>
      ${getHudGlyph('codex', 16)}
      <span>Codex</span>
      <span class="cdx-chip-count">0 / 0</span>
      <span class="cdx-key-pill">J</span>`;
    if (!this.showCornerChip) cornerChip.style.display = 'none';
    this._container.appendChild(cornerChip);

    // 4. Interactive Field Codex Drawer
    const backdrop = document.createElement('div');
    backdrop.className = 'cdx-drawer-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Field Codex');
    backdrop.innerHTML = `
      <div class="cdx-drawer">
        <div class="cdx-header">
          <div class="cdx-header-left">
            <div class="cdx-header-emblem">${getHudGlyph('codex', 20)}</div>
            <div class="cdx-title-group">
              <h2 class="cdx-title">Field Codex</h2>
              <div class="cdx-subtitle"></div>
            </div>
            <div class="cdx-progress-bar" title="Codex completion">
              <div class="cdx-pb-seq"></div>
              <div class="cdx-pb-scan"></div>
              <div class="cdx-pb-sight"></div>
            </div>
          </div>
          <div class="cdx-header-right">
            <div class="cdx-active-track-pill" style="display:none">
              <span class="cdx-pulse-dot"></span>
              <span class="cdx-at-text"></span>
              <button type="button" class="cdx-at-clear" title="Stop tracking">&times;</button>
            </div>
            <button type="button" class="cdx-close-btn">Close <span class="cdx-key-pill">J</span></button>
          </div>
        </div>
        <div class="cdx-nav">
          <div class="cdx-tabs" role="tablist"></div>
          <div class="cdx-filters">
            <input type="search" class="cdx-search" placeholder="Search specimen, codon…" aria-label="Search codex" />
            <div class="cdx-filter-pills">
              <button type="button" class="cdx-fpill active" data-filter="all">All</button>
              <button type="button" class="cdx-fpill" data-filter="discovered">Discovered</button>
              <button type="button" class="cdx-fpill" data-filter="unscanned">Unscanned</button>
              <button type="button" class="cdx-fpill" data-filter="sequenced">Sequenced</button>
            </div>
          </div>
        </div>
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
      reticleTitle: overlay.querySelector('.cdx-reticle-title'),
      reticleDist: overlay.querySelector('.cdx-r-dist'),
      reticlePrompt: overlay.querySelector('.cdx-r-prompt'),
      sensor: overlay.querySelector('.cdx-sensor'),
      sensorRing: overlay.querySelector('.cdx-sensor-ring'),
      sensorArrow: overlay.querySelector('.cdx-sensor-arrow'),
      sensorName: overlay.querySelector('.cdx-s-name'),
      sensorDist: overlay.querySelector('.cdx-s-dist'),
      sensorSearch: overlay.querySelector('.cdx-sensor-search'),
      sensorSearchText: overlay.querySelector('.cdx-ss-text'),
      toastHost,
      sightPing: toastHost.querySelector('.cdx-sight-ping'),
      cornerChip,
      chipCount: cornerChip.querySelector('.cdx-chip-count'),
      backdrop,
      drawer: backdrop.querySelector('.cdx-drawer'),
      subtitle: backdrop.querySelector('.cdx-subtitle'),
      pbSeq: backdrop.querySelector('.cdx-pb-seq'),
      pbScan: backdrop.querySelector('.cdx-pb-scan'),
      pbSight: backdrop.querySelector('.cdx-pb-sight'),
      activeTrackPill: backdrop.querySelector('.cdx-active-track-pill'),
      activeTrackText: backdrop.querySelector('.cdx-at-text'),
      activeTrackClear: backdrop.querySelector('.cdx-at-clear'),
      closeBtn: backdrop.querySelector('.cdx-close-btn'),
      tabs: backdrop.querySelector('.cdx-tabs'),
      filtersWrap: backdrop.querySelector('.cdx-filters'),
      searchInput: backdrop.querySelector('.cdx-search'),
      filterPills: Array.from(backdrop.querySelectorAll('.cdx-fpill')),
      mainSplit: backdrop.querySelector('.cdx-main'),
      gridPane: backdrop.querySelector('.cdx-grid-pane'),
      grid: backdrop.querySelector('.cdx-grid'),
      webPane: backdrop.querySelector('.cdx-web-pane'),
      inspector: backdrop.querySelector('.cdx-inspector'),
      cheatedPane: backdrop.querySelector('.cdx-cheated-pane'),
    };
  }

  _bindEvents() {
    // Clicking the in-world optical reticle triggers an optical scan lock without jittering OrbitControls.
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
      if (this._open) this.renderDrawer();
    };
    this._dom.activeTrackClear.addEventListener('click', this._onClearTrack);

    this._onSearchInput = (e) => {
      this._searchQuery = e.target.value.trim().toLowerCase();
      if (this._open) this._renderGrid();
    };
    this._onSearchKeydown = (e) => {
      if (e.key === 'Escape') {
        if (this._searchQuery) {
          this._searchQuery = '';
          this._dom.searchInput.value = '';
          this._renderGrid();
        } else {
          this.close();
        }
      }
      e.stopPropagation();
    };
    this._dom.searchInput.addEventListener('input', this._onSearchInput);
    this._dom.searchInput.addEventListener('keydown', this._onSearchKeydown);

    this._onFilterClick = (e) => {
      const btn = e.currentTarget;
      this._statusFilter = btn.dataset.filter || 'all';
      for (const p of this._dom.filterPills) {
        p.classList.toggle('active', p === btn);
      }
      if (this._open) this._renderGrid();
    };
    for (const p of this._dom.filterPills) {
      p.addEventListener('click', this._onFilterClick);
    }

    // Keyboard toggle (J / K / Escape)
    this._onKeyDown = (e) => {
      if (!this.bindKeys) return;
      const tag = e.target?.tagName;
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable;
      if (editing) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'KeyJ' || e.code === 'KeyK') {
        e.preventDefault();
        this.toggle();
      } else if (e.code === 'Escape' && this._open) {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this._onKeyDown);
    }

    // Subscribe to DiscoverySystem events.
    if (this.discovery?.on) {
      this._unsubs.push(
        this.discovery.on('discover', (payload) => {
          this._unreadCount++;
          this._refreshCornerChip();
          this.audio?.playDiscover?.(Boolean(payload.isSequenced));
          this.showToast(payload);
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('photo', (payload) => {
          this.audio?.playDiscover?.(false);
          this.showToast(payload);
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('sight', (payload) => {
          this._refreshCornerChip();
          this._showSightPing(payload);
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('snapshot', (payload) => {
          // Hot-swap active toast thumbnail if a post-render WebGL capture just landed.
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
    this.renderDrawer();
    if (!wasOpen) this.onToggleOpen?.(true);
  }

  close() {
    if (!this._open) return;
    this._open = false;
    if (this._dom.backdrop) this._dom.backdrop.classList.remove('open');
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
      this._rOverHero = false;
      this._dom.reticle.classList.remove('vis', 'scanning', 'over-hero');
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

  // Per-frame live overlay updater (reticle + Sensor+ only; ZERO drawer work when closed!).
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
    const show = Boolean(
      !this._open
      && lt
      && lt.active
      && (!inspect || scanning || lt.progress > 0.01)
      && (lt.stage < DISCOVERY_STAGES.SCANNED || scanning || lt.progress > 0.01),
    );

    if (!show) {
      if (this._rVis) {
        this._rVis = false;
        this._rScanning = false;
        this._rOverHero = false;
        this._dom.reticle.classList.remove('vis', 'scanning', 'over-hero');
      }
      return;
    }

    if (!this._rVis) {
      this._rVis = true;
      this._dom.reticle.classList.add('vis');
    }

    if (this._rScanning !== scanning) {
      this._rScanning = scanning;
      this._dom.reticle.classList.toggle('scanning', scanning);
    }

    // Dirty-check position (> 0.5px threshold prevents compositor churn).
    if (Math.abs(lt.screenX - this._rx) > 0.5 || Math.abs(lt.screenY - this._ry) > 0.5) {
      this._rx = lt.screenX;
      this._ry = lt.screenY;
      this._dom.reticle.style.transform = `translate3d(${lt.screenX.toFixed(1)}px, ${lt.screenY.toFixed(1)}px, 0)`;
    }

    // Dirty-check progress ring stroke.
    const prog = lt.progress || 0;
    if (Math.abs(prog - this._rProg) > 0.005) {
      this._rProg = prog;
      const offset = RING_CIRCUMFERENCE * (1 - prog);
      this._dom.reticleRing.style.strokeDashoffset = offset.toFixed(2);
    }

    // Gently soften passive reticle when overlapping the screen-center hero cell; full opacity when scanning.
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const overHero = !scanning
      && prog <= 0.01
      && Math.abs(lt.screenX - vw * 0.5) < vw * 0.16
      && Math.abs(lt.screenY - vh * 0.5) < vh * 0.17;
    if (overHero !== this._rOverHero) {
      this._rOverHero = overHero;
      this._dom.reticle.classList.toggle('over-hero', overHero);
    }

    // Dirty-check label text only when target/stage/scanning changes.
    const key = `${lt.catalogId}|${lt.stage}|${scanning ? 1 : 0}`;
    if (key !== this._rKey) {
      this._rKey = key;
      const scanned = lt.stage >= DISCOVERY_STAGES.SCANNED;
      if (scanned) {
        this._dom.reticleTitle.textContent = lt.entry.name;
        this._dom.reticleTitle.classList.remove('cipher');
        this._dom.reticlePrompt.innerHTML = lt.stage >= DISCOVERY_STAGES.SEQUENCED
          ? `<span style="color:var(--cdx-orchid);font-weight:700">Sequenced</span> · <span class="cdx-key-pill">V</span>`
          : `<span style="color:var(--cdx-jade);font-weight:700">Scanned</span> · <span class="cdx-key-pill">V</span>`;
      } else {
        this._dom.reticleTitle.textContent = formatCodonRibbon(lt.catalogId, lt.stage);
        this._dom.reticleTitle.classList.add('cipher');
        this._dom.reticlePrompt.innerHTML = scanning
          ? `<span style="color:var(--cdx-jade);font-weight:700">Scanning…</span>`
          : `<span class="cdx-key-pill">V</span> Scan`;
      }
    }

    const distText = fmtDist(lt.dist);
    if (distText !== this._rDist) {
      this._rDist = distText;
      this._dom.reticleDist.textContent = distText;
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
        this._dom.sensorSearchText.textContent = `Sensor+: Searching for ${displayName}`;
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

      const flip = clampedX > Math.max(210, vw - 270);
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

    // Pulse scale updates smoothly at ~3% quantized steps.
    const pulseQ = Math.round(ts.pulse * 32) / 32;
    if (pulseQ !== this._tLastPulse) {
      this._tLastPulse = pulseQ;
      const sc = (0.78 + pulseQ * 0.44).toFixed(3);
      const op = (0.28 + (1 - pulseQ) * 0.65).toFixed(2);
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

  _showSightPing(payload) {
    if (!this._dom.sightPing || this._activeToast) return;
    const ribbon = formatCodonRibbon(payload.entry.id, DISCOVERY_STAGES.SIGHTED);
    this._dom.sightPing.innerHTML = `
      <span class="cdx-pulse-dot"></span>
      <span><code>${esc(ribbon)}</code></span>
      <span class="cdx-key-pill">V</span>`;
    this._dom.sightPing.classList.add('show');
    if (this._sightPingTimer) clearTimeout(this._sightPingTimer);
    this._sightPingTimer = setTimeout(() => {
      this._dom.sightPing?.classList.remove('show');
      this._sightPingTimer = null;
    }, SIGHT_PING_DURATION_MS);
  }

  showToast(payload) {
    if (!this._dom.toastHost || !payload?.entry) return;
    this._toastQueue.push(payload);
    if (!this._activeToast) this._drainToastQueue();
  }

  _drainToastQueue() {
    if (!this._dom.toastHost || this._toastQueue.length === 0) {
      this._activeToast = null;
      return;
    }

    const payload = this._toastQueue.shift();
    const { entry, dnaAwarded = 0, type, thumbnail, knowledgeUnlocks = [] } = payload;
    const honesty = HONESTY_META[entry.honesty] || HONESTY_META.Established;
    const liveEntry = this.discovery?.getEntry?.(entry.id);
    const stage = liveEntry?.stage ?? (type === 'sequenced' ? 3 : 2);
    const thumbSrc = thumbnail || liveEntry?.thumbnail || '';

    // Hide whisper sight ping while full slide toast is showing.
    this._dom.sightPing?.classList.remove('show');

    const el = document.createElement('div');
    el.className = 'cdx-toast';
    const pipsHtml = `<span class="cdx-pips-3" title="${esc(STAGE_LABELS[stage] || 'Scanned')}">
      <span class="cdx-pip ${stage >= 1 ? 's1' : ''}"></span>
      <span class="cdx-pip ${stage >= 2 ? 's2' : ''}"></span>
      <span class="cdx-pip ${stage >= 3 ? 's3' : ''}"></span>
    </span>`;

    el.innerHTML = `
      <div class="cdx-toast-thumb">
        <img alt="${esc(entry.name)}" src="${esc(thumbSrc)}" />
      </div>
      <div class="cdx-toast-body">
        <div class="cdx-toast-name">
          <strong>${esc(entry.name)}</strong>
          <span title="${esc(honesty.label)}">${getHonestyGem(honesty.tone, 12)}</span>
        </div>
        <div class="cdx-toast-meta">
          ${dnaAwarded > 0 ? `<span class="cdx-dna-orb">${getHudGlyph('dna', 13)}+${dnaAwarded}</span>` : ''}
          ${pipsHtml}
          ${knowledgeUnlocks.length > 0 ? `<span class="cdx-toast-disc">−25% ${esc(this._nodeLabel(knowledgeUnlocks[0]))}</span>` : ''}
        </div>
      </div>
      <button type="button" class="cdx-toast-btn" title="Open in Field Codex"><span class="cdx-key-pill">J</span></button>`;

    const imgEl = el.querySelector('img');
    const openBtn = el.querySelector('.cdx-toast-btn');
    openBtn.addEventListener('click', () => this.open(entry.id));

    this._dom.toastHost.insertBefore(el, this._dom.sightPing);
    this._activeToast = { el, imgEl, catalogId: entry.id };

    // Trigger transition on next frame.
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => el.classList.add('show'));
    } else {
      el.classList.add('show');
    }

    const duration = type === 'photo' ? 2400 : TOAST_DURATION_MS;
    this._toastTimer = setTimeout(() => {
      el.classList.remove('show');
      this._toastExitTimer = setTimeout(() => {
        el.remove();
        this._toastExitTimer = null;
        this._drainToastQueue();
      }, 280);
    }, duration);
  }

  _refreshCornerChip() {
    if (!this._dom.cornerChip || !this.discovery) return;
    const stats = this.discovery.getStats();
    this._dom.chipCount.textContent = `${stats.scanned} / ${stats.total}`;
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

    // Header progress & Sensor+ active pill
    this._dom.subtitle.textContent = `${stats.scanned} / ${stats.total} Scanned · ${stats.sequenced} Sequenced`;
    const total = Math.max(1, stats.total);
    const seqPct = (stats.sequenced / total) * 100;
    const scanOnlyPct = (Math.max(0, stats.scanned - stats.sequenced) / total) * 100;
    const sightOnlyPct = (stats.sighted / total) * 100;
    this._dom.pbSeq.style.width = `${seqPct.toFixed(1)}%`;
    this._dom.pbScan.style.width = `${scanOnlyPct.toFixed(1)}%`;
    this._dom.pbSight.style.width = `${sightOnlyPct.toFixed(1)}%`;

    const tracked = this.discovery.getTracked();
    if (tracked) {
      const tStage = tracked.record?.stage ?? 0;
      const tName = tStage >= DISCOVERY_STAGES.SCANNED ? tracked.entry.name : formatCodonRibbon(tracked.catalogId, tStage);
      this._dom.activeTrackText.textContent = `Sensor+: ${tName}`;
      this._dom.activeTrackPill.style.display = 'inline-flex';
    } else {
      this._dom.activeTrackPill.style.display = 'none';
    }

    // Navigation Tabs (including Drop Web & Honesty)
    const cheatedCount = this.discovery.getWhereWeCheated().length;
    const tabs = [
      { id: 'all', label: 'All', count: `${stats.scanned}/${stats.total}` },
      { id: 'organism', label: 'Organisms', count: `${stats.byCategory.organism.scanned}/${stats.byCategory.organism.total}` },
      { id: 'dew', label: 'Dew World', count: `${stats.byCategory.dew.scanned}/${stats.byCategory.dew.total}` },
      { id: 'phenomenon', label: 'Phenomena', count: `${stats.byCategory.phenomenon.scanned}/${stats.byCategory.phenomenon.total}` },
      { id: 'web', label: 'Drop Web', count: `${stats.total}` },
      { id: 'cheated', label: 'Honesty', count: `${cheatedCount}` },
    ];

    this._dom.tabs.innerHTML = tabs
      .map(
        (t) => `<button type="button" class="cdx-tab ${this._activeTab === t.id ? 'active' : ''}" data-tab="${t.id}" role="tab" aria-selected="${this._activeTab === t.id}">
          <span>${esc(t.label)}</span>
          <span class="cdx-tab-cnt">${esc(t.count)}</span>
        </button>`,
      )
      .join('');

    for (const btn of this._dom.tabs.querySelectorAll('.cdx-tab')) {
      btn.addEventListener('click', () => {
        this._activeTab = btn.dataset.tab;
        this.renderDrawer();
      });
    }

    const isCheated = this._activeTab === 'cheated';
    const isWeb = this._activeTab === 'web';
    this._dom.filtersWrap.style.display = isCheated || isWeb ? 'none' : 'flex';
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
    const list = this.discovery.getEntries(this._activeTab === 'all' ? null : this._activeTab);
    return list.filter((entry) => {
      if (this._statusFilter === 'discovered' && entry.stage < DISCOVERY_STAGES.SIGHTED) return false;
      if (this._statusFilter === 'unscanned' && entry.stage >= DISCOVERY_STAGES.SCANNED) return false;
      if (this._statusFilter === 'sequenced' && entry.stage < DISCOVERY_STAGES.SEQUENCED) return false;

      if (this._searchQuery) {
        const q = this._searchQuery;
        const searchable = entry.stage >= DISCOVERY_STAGES.SCANNED
          ? `${entry.name} ${entry.latin} ${entry.role} ${entry.summary} ${entry.ecology} ${entry.codonCipher}`.toLowerCase()
          : `${entry.codonCipher} ${categoryLabel(entry.category)}`.toLowerCase();
        if (!searchable.includes(q)) return false;
      }
      return true;
    });
  }

  _renderGrid() {
    const entries = this._getFilteredEntries();
    if (entries.length === 0) {
      this._dom.grid.innerHTML = `<div class="cdx-empty">No matching plates yet. Hold <strong>V</strong> in the drop to scan specimens.</div>`;
      this._renderInspector(null);
      return;
    }

    let selected = entries.find((e) => e.id === this._selectedId) || entries[0];
    this._selectedId = selected.id;

    this._dom.grid.innerHTML = entries
      .map((entry) => {
        const scanned = entry.stage >= DISCOVERY_STAGES.SCANNED;
        const sighted = entry.stage >= DISCOVERY_STAGES.SIGHTED;
        const stageLabel = STAGE_LABELS[entry.stage] || 'Undiscovered';
        const title = scanned ? entry.name : entry.codonCipher;
        const umText = sighted ? fmtSizeShort(entry.sizeUm) : '';
        const tm = trophicMeta(entry);

        return `<button type="button" class="cdx-card ${entry.id === selected.id ? 'selected' : ''}" data-id="${esc(entry.id)}" title="${esc(title)} · ${esc(stageLabel)}">
          <div class="cdx-card-plate">
            <img alt="${esc(title)}" src="${esc(entry.thumbnail)}" />
            <span class="cdx-card-ring" title="${esc(stageLabel)}">${buildStageRingSvg(entry.stage, 22)}</span>
            <span class="cdx-card-trophic ${tm.tone} ${entry.tracked ? 'tracked' : ''}" title="${esc(tm.title)}${entry.tracked ? ' · Tracked' : ''}">
              ${getHudGlyph(tm.glyph, 13)}
            </span>
          </div>
          <div class="cdx-card-foot">
            <span class="cdx-card-name ${scanned ? '' : 'cipher'}">${esc(title)}</span>
            ${umText ? `<span class="cdx-card-um">${esc(umText)}</span>` : ''}
          </div>
        </button>`;
      })
      .join('');

    for (const card of this._dom.grid.querySelectorAll('.cdx-card')) {
      card.addEventListener('click', () => {
        this._selectedId = card.dataset.id;
        for (const c of this._dom.grid.querySelectorAll('.cdx-card')) {
          c.classList.toggle('selected', c === card);
        }
        const picked = this.discovery.getEntry(this._selectedId);
        this._renderInspector(picked);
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

    // Build curved ecological flow arrows with exact circle-rim termination.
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

        // Gentle deterministic perpendicular bow so parallel/crossing edges separate cleanly
        const bendSign = idx % 2 === 0 ? 1 : -1;
        const bow = Math.min(28, len * 0.14) * bendSign;
        const mx = (sx + ex) * 0.5 - uy * bow;
        const my = (sy + ey) * 0.5 + ux * bow;

        const matchesFlow = flowFilter === 'all' || flowFilter === edge.type;
        if (!matchesFlow) return '';
        const touchesSel = selId && (edge.from === selId || edge.to === selId);
        let opacity = 0.56;
        let width = 1.45;
        if (selId) {
          opacity = touchesSel ? 0.96 : flowFilter === 'all' ? 0.16 : 0.45;
          width = touchesSel ? 2.3 : 1.35;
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
        (s) => `<line x1="14" y1="${s.y}" x2="728" y2="${s.y}" stroke="rgba(130,224,212,0.08)" stroke-width="1" stroke-dasharray="3 5" pointer-events="none"/>`,
      )
      .join('');

    const strataLabelsSvg = DROP_WEB_STRATA
      .map(
        (s) => `<text x="16" y="${s.y - 34}" font-size="8.5" font-weight="800" letter-spacing="1.4" fill="rgba(166,208,216,0.66)" stroke="#081520" stroke-width="5" stroke-linejoin="round" paint-order="stroke" pointer-events="none">${esc(s.label)}</text>`,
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
          ? '#c89bff'
          : scanned
            ? '#4ce0c0'
            : sighted
              ? '#5ee4f5'
              : 'rgba(130,224,212,0.28)';
        const label = scanned ? n.short : sighted ? '[AUG·]' : '[AUG]';
        const nodeTip = scanned
          ? `${entry.name}${entry.role ? ` · ${entry.role}` : ''}`
          : `${STAGE_LABELS[entry.stage]} · ${categoryLabel(entry.category)}`;
        const imgW = (nodeR - 2) * 2.85;
        const imgH = (nodeR - 2) * 2.02;

        return `<g class="cdx-web-node ${isSel ? 'selected' : ''}" data-id="${esc(n.id)}" role="button" tabindex="0" aria-label="${esc(scanned ? entry.name : 'Undiscovered specimen')}">
          <title>${esc(nodeTip)}</title>
          ${isSel ? `<circle cx="${n.x}" cy="${n.y}" r="${nodeR + 5}" fill="none" stroke="#4ce0c0" stroke-width="1.4" stroke-dasharray="4 3" opacity="0.88"/>` : ''}
          <circle cx="${n.x}" cy="${n.y}" r="${nodeR}" fill="#081520"/>
          <image href="${esc(entry.thumbnail)}" x="${(n.x - imgW * 0.5).toFixed(1)}" y="${(n.y - imgH * 0.5).toFixed(1)}" width="${imgW.toFixed(1)}" height="${imgH.toFixed(1)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#cdx_clip_${esc(n.id)})"/>
          <circle class="cdx-web-node-ring" cx="${n.x}" cy="${n.y}" r="${nodeR}" fill="none" stroke="${ringColor}" stroke-width="${isSel ? 2.4 : 1.7}"/>
          <text x="${n.x}" y="${n.y + nodeR + 13}" text-anchor="middle" font-size="9.5" font-weight="${isSel ? '700' : '600'}" fill="${isSel ? '#ffffff' : scanned ? '#d8eef0' : '#7ba6b8'}" stroke="#081520" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke">${esc(label)}</text>
        </g>`;
      })
      .join('');

    const flowChipsHtml = [
      `<button type="button" class="cdx-flow-btn ${flowFilter === 'all' ? 'active' : ''}" data-flow="all">All Flows</button>`,
      ...Object.entries(FLOW_META).map(
        ([k, m]) => `<button type="button" class="cdx-flow-btn ${flowFilter === k ? 'active' : ''}" data-flow="${k}" style="--fc:${m.color}">
          <span class="cdx-flow-dot"></span>${esc(m.label)}
        </button>`,
      ),
    ].join('');

    this._dom.webPane.innerHTML = `
      <div class="cdx-web-bar">
        <div class="cdx-web-legend">${flowChipsHtml}</div>
        <span class="cdx-web-hint">Click any specimen to inspect its links</span>
      </div>
      <div class="cdx-web-canvas">
        <svg class="cdx-web-svg" viewBox="0 0 740 520" role="img" aria-label="Dew Drop Ecological Web">
          <defs>
            ${Object.entries(FLOW_META)
              .map(
                ([k, m]) => `<marker id="cdx_arr_${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="${m.color}"/>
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
        this._renderDropWeb();
      });
    }

    for (const node of this._dom.webPane.querySelectorAll('.cdx-web-node')) {
      const pick = () => {
        this._selectedId = node.dataset.id;
        this._renderDropWeb();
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
      this._dom.inspector.innerHTML = `<div class="cdx-empty">Select a plate to inspect its field record.</div>`;
      return;
    }

    const stage = entry.stage;
    const scanned = stage >= DISCOVERY_STAGES.SCANNED;
    const sequenced = stage >= DISCOVERY_STAGES.SEQUENCED;
    const sighted = stage >= DISCOVERY_STAGES.SIGHTED;
    const honesty = HONESTY_META[entry.honesty] || HONESTY_META.Established;
    const codons = codonCipherFor(entry.id);
    const tm = trophicMeta(entry);

    const plateSrc = !entry.hasLivePhoto
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(generateSpecimenPlateSvg(entry, stage))}`
      : entry.thumbnail;

    const captureTag = entry.hasLivePhoto
      ? 'Live Capture'
      : scanned
        ? 'Dark-Field Plate'
        : sighted
          ? 'Rim Silhouette'
          : 'Unresolved';

    const nextHint = !sighted
      ? 'Spot this specimen in the drop to unlock its silhouette and Sensor+ tracking.'
      : !scanned
        ? 'Center it and hold V (or click the reticle) to capture a scan and earn DNA.'
        : !sequenced
          ? entry.category === 'organism'
            ? 'Engulf, dissect, or lyse this species to sequence its full ecological record (+30 DNA).'
            : entry.category === 'dew'
              ? 'Shelter beside, grapple onto, or forage near this structure to sequence it (+30 DNA).'
              : 'Experience this phenomenon directly in the drop to complete its sequence (+30 DNA).'
          : '';

    const canTrack = sighted && entry.category !== 'phenomenon';
    const trackLabel = entry.tracked ? 'Stop Sensor+ Tracking' : 'Track with Sensor+';
    const trackDisabledReason = entry.category === 'phenomenon'
      ? 'Phenomena occur across the drop rather than at a single object.'
      : !sighted
        ? 'Sight this specimen in the drop to enable Sensor+ tracking.'
        : '';

    const knowledgeHtml = entry.knowledgeUnlocks.length > 0
      ? `<div class="cdx-kg-section">
          <div class="cdx-mini-lbl">Knowledge Gate Unlocks</div>
          <div class="cdx-kg-grid">
            ${entry.knowledgeUnlocks
              .map((nid) => {
                const label = this._nodeLabel(nid);
                const clickable = Boolean(this.onOpenTree);
                const tip = scanned
                  ? `${label} · −25% DNA observed discount${clickable ? ' (click to open Evolution Tree)' : ''}`
                  : `Scan to unlock −25% DNA discount on ${label}`;
                return `<button type="button" class="cdx-evo-medallion ${scanned ? 'unlocked' : ''} ${clickable ? 'clickable' : ''}" data-node-id="${esc(nid)}" title="${esc(tip)}">
                  <span class="cdx-evo-icon">
                    ${getNodeGlyph(nid, 24)}
                    ${scanned ? '<span class="cdx-disc-pip">−25%</span>' : ''}
                  </span>
                  <span class="cdx-evo-lbl">${esc(label)}</span>
                </button>`;
              })
              .join('')}
          </div>
        </div>`
      : '';

    // Collapsible <details> holds deeper Ecology, Field Tip, and Honesty rationale.
    const detailsBlocks = [];
    if (scanned && entry.gameplayTip) {
      detailsBlocks.push(`<div class="cdx-detail-block"><strong>Field Tip</strong><p>${esc(entry.gameplayTip)}</p></div>`);
    }
    if (sequenced && entry.ecology) {
      detailsBlocks.push(`<div class="cdx-detail-block"><strong>Ecology &amp; Gene Transfer</strong><p>${esc(entry.ecology)}</p></div>`);
    } else if (scanned && entry.ecology) {
      detailsBlocks.push(`<div class="cdx-detail-block"><strong>Ecology Locked</strong><p>${esc(nextHint)}</p></div>`);
    }
    if (scanned) {
      detailsBlocks.push(`<div class="cdx-detail-block">
        <strong>Scientific Honesty · ${esc(honesty.label)} (${esc(entry.dateStamp)})</strong>
        <p>${esc(honesty.note)}</p>
        ${entry.sourceLabel ? `<span class="cdx-detail-cite">${esc(entry.sourceLabel)}</span>` : ''}
      </div>`);
    }

    const detailsHtml = detailsBlocks.length > 0
      ? `<details class="cdx-details">
          <summary>${getHudGlyph('info', 14)}<span>Ecology, Field Tip &amp; Honesty</span><span class="cdx-details-caret">▸</span></summary>
          <div class="cdx-details-body">${detailsBlocks.join('')}</div>
        </details>`
      : '';

    const stagePips = `<span class="cdx-pips-3" title="${esc(STAGE_LABELS[stage])}">
      <span class="cdx-pip ${stage >= 1 ? 's1' : ''}"></span>
      <span class="cdx-pip ${stage >= 2 ? 's2' : ''}"></span>
      <span class="cdx-pip ${stage >= 3 ? 's3' : ''}"></span>
    </span>`;

    this._dom.inspector.innerHTML = `
      <div class="cdx-plate-hero ${entry.hasLivePhoto ? 'live-photo' : ''}">
        <img alt="${esc(scanned ? entry.name : 'Undiscovered specimen')}" src="${esc(plateSrc)}" />
        <svg class="cdx-plate-reticles" viewBox="0 0 160 112" preserveAspectRatio="none" aria-hidden="true">
          <path d="M8 18 V8 H18 M142 8 H152 V18 M8 94 V104 H18 M142 104 H152 V94" fill="none" stroke="rgba(130,224,212,0.42)" stroke-width="1.1"/>
        </svg>
        <div class="cdx-plate-top-left" title="${esc(STAGE_LABELS[stage])}">
          ${buildStageRingSvg(stage, 18)}
          ${stagePips}
        </div>
        <span class="cdx-plate-cap-tag">${esc(captureTag)}</span>
        ${entry.hasLivePhoto && scanned ? `<div class="cdx-plate-scale"><span>${esc(scaleLabelFor(entry))}</span><span class="cdx-plate-scale-bar"></span></div>` : ''}
      </div>

      <div class="cdx-insp-head">
        <div class="cdx-insp-title-row">
          <h3 class="cdx-insp-name">${esc(scanned ? entry.name : sighted ? 'Sighted Specimen' : 'Undiscovered Entry')}</h3>
          ${fmtSize(entry.sizeUm) && sighted ? `<span class="cdx-insp-size">${esc(fmtSizeShort(entry.sizeUm))}</span>` : ''}
        </div>
        <div class="cdx-insp-subrow">
          <span class="cdx-insp-latin">${esc(scanned ? (entry.latin || categoryLabel(entry.category)) : `${categoryLabel(entry.category)} · ${STAGE_LABELS[stage]}`)}</span>
          ${scanned ? `<span class="cdx-gem-pill ${honesty.tone}" title="${esc(honesty.label)} · ${esc(entry.dateStamp)}">${getHonestyGem(honesty.tone, 11)}<span>${esc(honesty.short)}</span></span>` : ''}
        </div>
      </div>

      <div class="cdx-telemetry">
        <div class="cdx-dial-wrap">
          ${buildDiurnalDialSvg(entry.dayActivity, entry.nightActivity, scanned && (entry.dayActivity !== null || entry.nightActivity !== null))}
          <span class="cdx-mini-lbl">24h Cycle</span>
        </div>
        <div class="cdx-tele-right">
          <div class="cdx-codon-blocks">${buildCodonBlocksHtml(codons, stage)}</div>
          <div class="cdx-threat-row">
            ${buildThreatGaugeHtml(entry, scanned)}
            <span class="cdx-role-tag" title="${esc(tm.title)}">${getHudGlyph(tm.glyph, 12)}<span>${esc(scanned && entry.role ? entry.role : categoryLabel(entry.category))}</span></span>
          </div>
        </div>
      </div>

      ${scanned && entry.summary
        ? `<p class="cdx-obs-line">${esc(firstSentence(entry.summary))}</p>`
        : `<div class="cdx-locked-note">${esc(nextHint)}</div>`}

      ${knowledgeHtml}

      ${detailsHtml}

      <div class="cdx-actions">
        <button type="button" class="cdx-track-btn ${entry.tracked ? 'tracking' : ''}" ${canTrack ? '' : 'disabled'}>
          ${esc(trackLabel)}
        </button>
        ${trackDisabledReason ? `<div class="cdx-track-hint">${esc(trackDisabledReason)}</div>` : ''}
      </div>`;

    const trackBtn = this._dom.inspector.querySelector('.cdx-track-btn');
    if (trackBtn && canTrack) {
      trackBtn.addEventListener('click', () => {
        if (entry.tracked) this.discovery.setTracked(null);
        else this.discovery.setTracked(entry.id);
        this.renderDrawer();
      });
    }

    if (this.onOpenTree) {
      for (const med of this._dom.inspector.querySelectorAll('.cdx-evo-medallion[data-node-id]')) {
        med.addEventListener('click', () => {
          const nid = med.dataset.nodeId;
          if (nid) this.onOpenTree?.(nid);
        });
      }
    }
  }

  _renderWhereWeCheated() {
    const items = this.discovery.getWhereWeCheated();
    this._dom.cheatedPane.innerHTML = `
      <p class="cdx-cheated-intro">
        Every organism, structure, and trait in Codon carries an Honesty Gem. Below is every place we compressed time, scaled grazers into one frame, or walked a road not seen in wild <em>E. coli</em>.
      </p>
      <div class="cdx-cheated-grid">
        ${items
          .map((item) => {
            const meta = HONESTY_META[item.badge] || HONESTY_META['Codon staging'];
            const shortCodon = firstSentence(item.whatWeDid);
            const shortBio = firstSentence(item.realBiology);
            const shortAlt = firstSentence(item.honestAlternative);
            return `<article class="cdx-cheat-card">
              <div class="cdx-cheat-head">
                <h3>${esc(item.title)}</h3>
                <span class="cdx-gem-pill ${meta.tone}" title="${esc(meta.label)}">${getHonestyGem(meta.tone, 11)}<span>${esc(meta.short)} · ${esc(item.code)}</span></span>
              </div>
              <div class="cdx-cheat-split">
                <div class="cdx-cheat-side codon">
                  ${buildCheatedDiagramSvg(item.id, 'codon')}
                  <span>In Codon</span>
                </div>
                <div class="cdx-cheat-bridge">
                  <span>↔</span>
                  ${getHonestyGem(meta.tone, 14)}
                </div>
                <div class="cdx-cheat-side bio">
                  ${buildCheatedDiagramSvg(item.id, 'bio')}
                  <span>Real Biology</span>
                </div>
              </div>
              <ul class="cdx-cheat-bullets">
                <li><span class="cdx-cb-tag codon">Codon</span><span>${esc(shortCodon)}</span></li>
                <li><span class="cdx-cb-tag bio">Real</span><span>${esc(shortBio)}</span></li>
                ${shortAlt ? `<li><span class="cdx-cb-tag alt">Path</span><span>${esc(shortAlt)}</span></li>` : ''}
              </ul>
              ${item.sourceLabel ? `<div class="cdx-cheat-src">${esc(item.whereInGame)} · ${esc(item.sourceLabel)}</div>` : ''}
            </article>`;
          })
          .join('')}
      </div>`;
  }

  dispose() {
    if (this._toastTimer) clearTimeout(this._toastTimer);
    if (this._toastExitTimer) clearTimeout(this._toastExitTimer);
    if (this._sightPingTimer) clearTimeout(this._sightPingTimer);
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
    this._dom.searchInput?.removeEventListener('input', this._onSearchInput);
    this._dom.searchInput?.removeEventListener('keydown', this._onSearchKeydown);
    if (this._dom.filterPills) {
      for (const p of this._dom.filterPills) p.removeEventListener('click', this._onFilterClick);
    }

    this._dom.overlay?.remove();
    this._dom.toastHost?.remove();
    this._dom.cornerChip?.remove();
    this._dom.backdrop?.remove();
    this._dom = {};
  }
}

export default DiscoveryUI;
