import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { keepClear } from './water.js';
import { envState } from './env-state.js';
import {
  getOrganelleGlyph,
  getHudGlyph,
  getFormGlyph,
  getNodeGlyph,
} from './ui-glyphs.js';

// Codon Optical Cinema HUD — "Etched Glass & Light"
//
// In-water SDF instrumentation (1.15px optical filaments for ATP/Δp/Integrity that dim at calm rest
// and Zeiss 1 µm hairline caliper below the cell) paired with frameless corner optical hairlines,
// an opt-in Zeiss Optical Focal Probe (Tab), Shot 8 pure wordmark emergence, and an austere
// obsidian Lysis Autopsy veil. Zero backdrop-filter, zero 999px pill clutter, zero open-screen key guide.

const RING = 1.6;
const RING_MIN_PX = 96;
const CLEAR_PX = 16;
const SPAN = THREE.MathUtils.degToRad(136);
const REACH = Math.sin(SPAN / 2);
const INSPECT_DISTANCE = 3.25;
const PLAQUE = { w: 880, h: 240, ppu: 210 };
const MINUS = '\u2212';

const PROBE_CAPTURE_PX = 50;
const PROBE_HYSTERESIS_PX = 16;
const PROBE_TORCH_PX = 135;
const PROBE_AUTO_ZOOM_DEPTH = 4.15;
const GLINT_POOL_SIZE = 10;

const CODEX_RING_R = 10.5;
const CODEX_RING_CIRC = 2 * Math.PI * CODEX_RING_R;

const SUBDOMAIN_IDS = ['movement', 'membrane', 'organelles', 'weapons', 'senses', 'defence'];
const QUALITY_TIERS = [
  { id: 'auto', label: 'Auto' },
  { id: 'high', label: 'High' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'eco', label: 'Eco' },
  { id: 'potato', label: 'Minimal' },
];
const FORM_LABELS = { rod: 'Rod', sphere: 'Sphere', sheet: 'Sheet', tendril: 'Tendril' };

// Calibrated optical-instrument palette (restrained sea-glass, warm brass, muted amethyst, vermilion)
const HEX = {
  atp: [0x6ad4bc, 0xc8f5ea],
  pmf: [0xb394e6, 0xe4d8fa],
  warn: [0xe06c75, 0xf8c6ca],
  bar: 0xdceae8,
  paper: 0x050d13,
};

const HEX_NIGHT = {
  atp: [0x78dec8, 0xd4faf0],
  pmf: [0xbfa2f0, 0xede2ff],
  warn: [0xe67a82, 0xfad2d5],
  bar: 0xd8e8ec,
  paper: 0x03090f,
};

const PRIORITY = [
  'vesicle', 'atpSynthase', 'protons', 'motor', 'pts', 'glycolysis', 'tca',
  'complexI', 'oxidase', 'pdh', 'polysome', 'nucleoid', 'receptors',
  'envelope', 'flagellum', 'plasmid', 'glycogen', 'polyP',
  'spear', 'pili', 'thylakoids', 'carboxysomes', 'magnetosomes', 'gasVesicles', 'endosymbionts',
  'glucose', 'protein', 'glycogenFood',
];

const fDot = (hex) => `<i class="f-dot" style="--fc:${hex}"></i>`;

// Concise optical stoichiometry & opt-in clinical notes for the Zeiss Specimen Lens (zero stale keys)
const ORGANELLE_META = Object.freeze({
  atpSynthase: {
    cat: 'Bioenergetics',
    color: 0xb394e6,
    siteKey: 'atpSynthase',
    formula: `${fDot('#72cfe3')}10 H⁺ ↻ → ${fDot('#e5ba62')}3 ATP`,
    note: 'Rotary F₀F₁ turbine driven by periplasmic proton flow.',
  },
  protons: {
    cat: 'Electrochemistry',
    color: 0x72cfe3,
    formula: `${fDot('#72cfe3')}Δp ≈ −150 mV`,
    note: 'Transmembrane proton gradient powering flagellar motors and ATP synthesis.',
  },
  motor: {
    cat: 'Locomotion',
    color: 0x6ad4bc,
    siteKey: 'motors',
    formula: `${fDot('#72cfe3')}H⁺ flux ↻ → thrust`,
    note: 'Proton-driven rotary stator complex turning each helical filament.',
  },
  flagellum: {
    cat: 'Locomotion',
    color: 0x9bd6ca,
    formula: '20 nm flagellin helix',
    note: 'Corkscrew filament bundling behind the cell during runs and splaying on tumble.',
  },
  pts: {
    cat: 'Transport',
    color: 0x7bc97a,
    siteKey: 'pts',
    formula: `${fDot('#e5ba62')}Glc + PEP → G6P`,
    note: 'Phosphotransferase gate importing and phosphorylating dissolved sugar.',
  },
  glycolysis: {
    cat: 'Catabolism',
    color: 0xe5ba62,
    formula: `${fDot('#e5ba62')}Glc → 2 Pyr + 2 ATP + 2 NADH`,
    note: 'Ten-enzyme cytosolic pathway cleaving glucose into pyruvate.',
  },
  pdh: {
    cat: 'Catabolism',
    color: 0xde8c56,
    formula: 'Pyr → Acetyl-CoA + NADH + CO₂',
    note: 'Multienzyme bridge linking glycolysis into the tricarboxylic acid cycle.',
  },
  tca: {
    cat: 'Catabolism',
    color: 0xd96e94,
    formula: 'Acetyl-CoA → 3 NADH + QH₂ + ATP',
    note: 'Cyclic oxidation extracting reducing equivalents for aerobic respiration.',
  },
  complexI: {
    cat: 'Respiration',
    color: 0xde7864,
    siteKey: 'complexI',
    formula: `${fDot('#6aa0e6')}NADH → QH₂ + ${fDot('#72cfe3')}4 H⁺`,
    note: 'Membrane dehydrogenase transferring electrons while pumping protons outward.',
  },
  oxidase: {
    cat: 'Respiration',
    color: 0xe06c75,
    siteKey: 'oxidase',
    formula: `QH₂ + ½ O₂ → H₂O + ${fDot('#72cfe3')}4 H⁺`,
    note: 'Terminal oxidase reducing oxygen; shifts to cytochrome bd in low O₂.',
  },
  polysome: {
    cat: 'Translation',
    color: 0xb394e6,
    formula: `mRNA + ${fDot('#e5ba62')}ATP → protein`,
    note: 'Ribosome chain translating mRNA into enzymes; primary ATP consumer.',
  },
  nucleoid: {
    cat: 'Genome',
    color: 0xe5ba62,
    formula: '4.6 Mbp circular chromosome',
    note: 'Supercoiled DNA scaffold encoding core metabolism and expressed traits.',
  },
  plasmid: {
    cat: 'Genome',
    color: 0xe08498,
    formula: 'Extrachromosomal DNA ring',
    note: 'Compact mobile genetic loop carrying accessory adaptations.',
  },
  receptors: {
    cat: 'Sensing',
    color: 0x72cfe3,
    siteKey: 'receptors',
    formula: 'MCP lattice · ~4 s memory',
    note: 'Polar chemoreceptor array comparing sugar and oxygen gradients over time.',
  },
  envelope: {
    cat: 'Membrane',
    color: 0x6ad4bc,
    formula: 'Wall-less lipid bilayer',
    note: 'Fluid double membrane capable of shape-shifting and endocytic folding.',
  },
  glycogen: {
    cat: 'Reserve',
    color: 0xe5ba62,
    formula: '(C₆H₁₀O₅)ₙ starch rosette',
    note: 'Compact cytosolic sugar buffer sustaining metabolism in lean water.',
  },
  polyP: {
    cat: 'Reserve',
    color: 0xb394e6,
    formula: '(PO₃⁻)ₙ polyphosphate',
    note: 'Dense phosphate reserve buffering sudden ATP demand.',
  },
  vesicle: {
    cat: 'Endocytosis',
    color: 0xe096b4,
    formula: `${fDot('#e096b4')}Cargo → monomers`,
    note: 'Pinched lipid compartment digesting engulfed macromolecules.',
  },
  glucose: {
    cat: 'Nutrient',
    color: 0xe5ba62,
    formula: 'C₆H₁₂O₆ · dissolved',
    note: 'Diffusing sugar patch imported one molecule at a time via PTS.',
  },
  protein: {
    cat: 'Nutrient',
    color: 0xe096b4,
    formula: 'Peptide floc → amino acids',
    note: 'Suspended protein cluster engulfed into a digestive vesicle.',
  },
  glycogenFood: {
    cat: 'Nutrient',
    color: 0xe5ba62,
    formula: 'Polysaccharide → glucose',
    note: 'Drifting glycogen fragment cleaved into internal sugar.',
  },
  spear: {
    cat: 'Secretion',
    color: 0xe06c75,
    formula: 'T6SS contractile lance',
    note: 'Spring-loaded needle puncturing adjacent rivals on impact.',
  },
  pili: {
    cat: 'Adhesion',
    color: 0x72cfe3,
    formula: 'Type IV pilus · ~110 pN',
    note: 'Retractile protein tether anchoring to dew landmarks or prey.',
  },
  thylakoids: {
    cat: 'Phototrophy',
    color: 0x6ad4bc,
    formula: `hν + H₂O → ${fDot('#72cfe3')}H⁺ + ½ O₂`,
    note: 'Chlorophyll lamellae harvesting daylight directly into proton flow.',
  },
  carboxysomes: {
    cat: 'Carbon Fixation',
    color: 0xb394e6,
    formula: 'CO₂ + RuBisCO → sugar',
    note: 'Protein microcompartments concentrating CO₂ for steady daytime glucose.',
  },
  magnetosomes: {
    cat: 'Orientation',
    color: 0x8cb4df,
    formula: 'Fe₃O₄ nanocrystal chain',
    note: 'Aligned magnetite crystals sensing vertical water-column orientation.',
  },
  gasVesicles: {
    cat: 'Buoyancy',
    color: 0xa6dcd4,
    formula: 'GvpA protein spindles',
    note: 'Gas-filled nanospindles trimming vertical buoyancy with minimal thrust.',
  },
  endosymbionts: {
    cat: 'Symbiosis',
    color: 0x6ad4bc,
    formula: `Symbiont + hν → ${fDot('#72cfe3')}H⁺ + O₂`,
    note: 'Living phototroph retained inside cytoplasm, supplying daytime energy.',
  },
});

const AUTOPSY_SPECIMEN_BY_HINT = Object.freeze({
  tailocin_dart: 'bdellovibrio',
  capsule_cloak: 'tetrahymena',
  kink_swimming: 'amoeba',
  crispr_memory: 'lytic_phage',
  carotenoid_shield: 'solar_uv_focus',
  hopanoid_stiffener: 'ecoli_rod',
});

// ----------------------------------------------------------------------------- shaders

const QUAD_VERT = /* glsl */ `
  uniform vec4 uBox;
  varying vec2 vP;
  void main() {
    vec2 p = uBox.xy + position.xy * uBox.zw;
    vP = p;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
  }
`;

// Razor-thin 1.15px optical filament arc with delicate origin tick & subtle pearl tip
const ARC_FRAG = /* glsl */ `
  uniform float uR, uSpan, uDir, uValue, uPx, uTime, uOpacity;
  uniform vec3 uCore, uLight;
  varying vec2 vP;
  void main() {
    float a = atan(vP.y, vP.x * uDir);
    float halfS = uSpan * 0.5;
    float r = length(vP);
    float aa = 0.85;

    // Track hairline along full arc span
    float acT = clamp(a, -halfS, halfS);
    float dT = length(vP - vec2(cos(acT) * uDir, sin(acT)) * uR) / uPx;
    float track = (1.0 - smoothstep(0.45, 0.45 + aa, dT)) * 0.14;

    // Subtle 1px radial calibration tick at u = 0
    float a0 = -halfS;
    vec2 dir0 = vec2(cos(a0) * uDir, sin(a0));
    vec2 tan0 = vec2(-sin(a0) * uDir, cos(a0));
    float dTickR = max(abs(r - uR) - 2.6 * uPx, 0.0) / uPx;
    float dTickT = abs(dot(vP, tan0)) / uPx;
    float tick = (1.0 - smoothstep(0.45, 0.45 + aa, length(vec2(dTickR, dTickT)))) * 0.34;

    float v = clamp(uValue, 0.0, 1.0);
    float aEnd = mix(-halfS, halfS, v);
    float acF = clamp(a, -halfS, aEnd);
    float dF = length(vP - vec2(cos(acF) * uDir, sin(acF)) * uR) / uPx;
    float has = smoothstep(0.0, 0.025, v);
    float u = clamp((a + halfS) / max(aEnd + halfS, 1e-4), 0.0, 1.0);

    float rod = (1.0 - smoothstep(1.15 - aa, 1.15 + aa, dF)) * has;
    vec2 tip = vec2(cos(aEnd) * uDir, sin(aEnd)) * uR;
    float dP = length(vP - tip) / uPx;
    float pearl = (1.0 - smoothstep(2.2 - aa, 2.2 + aa, dP)) * has;

    float halo = (exp(-dF * dF / 12.0) * 0.11 + exp(-dP * dP / 20.0) * 0.13) * has;
    float flow = 0.5 + 0.5 * sin(u * 10.0 - uTime * 2.2);
    float alpha = clamp(max(max(track, tick), max(max(rod * 0.88, pearl * 0.96), halo)), 0.0, 1.0);
    if (alpha < 0.004) discard;

    vec3 col = mix(uCore, uLight, smoothstep(0.45, 1.0, u) * 0.25 + flow * 0.14 + pearl * 0.52);
    gl_FragColor = vec4(col, alpha * uOpacity);
  }
`;

// Zeiss 1 µm hairline photomicrograph caliper |——————| (zero glowing sausage)
const BAR_FRAG = /* glsl */ `
  uniform vec4 uBox;
  uniform float uPx, uOpacity;
  uniform vec3 uCore, uPaper;
  varying vec2 vP;
  void main() {
    vec2 p = vP - uBox.xy;
    float aa = 0.85;

    // Horizontal 1.25px hairline spanning [-0.5, +0.5] µm
    vec2 qH = vec2(max(abs(p.x) - 0.5, 0.0), p.y);
    float dH = length(qH) / uPx;

    // Crisp 4.2px vertical end ticks at x = ±0.5 µm
    float dxTick = abs(abs(p.x) - 0.5);
    float dyTick = max(abs(p.y) - 4.2 * uPx, 0.0);
    float dTick = length(vec2(dxTick, dyTick)) / uPx;

    float d = min(dH, dTick);
    float core = 1.0 - smoothstep(0.62 - aa * 0.5, 0.62 + aa * 0.5, d);
    float shadow = exp(-d * d / 4.2) * 0.36;
    float alpha = max(core * 0.78, shadow);
    if (alpha < 0.004) discard;

    vec3 col = mix(uPaper, uCore, clamp(core / max(alpha, 1e-4), 0.0, 1.0));
    gl_FragColor = vec4(col, alpha * uOpacity);
  }
`;

// Shot 8 pure etched wordmark in the water (gentle aquatic ripple, zero key pills)
const PLAQUE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PLAQUE_FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform float uTime, uOpacity, uNight;
  varying vec2 vUv;
  void main() {
    vec2 uv = vUv;
    uv.y += sin(uv.x * 5.0 + uTime * 0.55) * 0.0022;
    vec4 s = texture2D(map, uv);
    float a = s.a * uOpacity;
    if (a < 0.004) discard;
    vec3 col = mix(s.rgb, s.rgb * vec3(0.95, 0.99, 1.04), uNight * 0.45);
    gl_FragColor = vec4(col, a);
  }
`;

// ----------------------------------------------------------------------------- helpers

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (x, a, b) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (dt, tau) => 1 - Math.exp(-dt / tau);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const fmt = (v) => (v === null ? '–' : v >= 10 ? Math.round(v).toString() : v.toFixed(1));
const css = (c) => (typeof c === 'string' ? c : `#${(c >>> 0).toString(16).padStart(6, '0')}`);

const tidy = (s) =>
  String(s || '')
    .replaceAll('H+', 'H⁺')
    .replaceAll('O2', 'O₂')
    .replaceAll('CO2', 'CO₂')
    .replaceAll('H2O', 'H₂O')
    .replaceAll('QH2', 'QH₂')
    .replaceAll('bo3', 'bo₃')
    .replaceAll('1/2', '½')
    .replaceAll('->', '→')
    .replaceAll('um', 'µm');

const escAttr = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

function safeGlyph(fn, arg, size) {
  try {
    return typeof fn === 'function' ? fn(arg, size) : '';
  } catch {
    return '';
  }
}

function normalizeTierId(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('auto')) return 'auto';
  if (s.includes('high')) return 'high';
  if (s.includes('bal')) return 'balanced';
  if (s.includes('eco')) return 'eco';
  if (s.includes('pot') || s.includes('min')) return 'potato';
  return 'auto';
}

// Hairline 15px orbital Sun/Moon clock SVG (zero thick strokes)
function buildOrbitalClockSvg(hour) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  const isDay = h >= 6 && h < 18.5;
  const ang = ((h - 6) / 24) * Math.PI * 2;
  const cx = 10;
  const cy = 10;
  const r = 6.2;
  const ox = cx - Math.cos(ang) * r;
  const oy = cy - Math.sin(ang) * r;
  const bodyCol = isDay ? '#e5ba62' : '#c6b6ec';
  return `<svg viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(214,236,232,0.28)" stroke-width="0.95"/>
    <line x1="2.2" y1="${cy}" x2="17.8" y2="${cy}" stroke="rgba(214,236,232,0.18)" stroke-width="0.8"/>
    <circle cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="2.1" fill="${bodyCol}"/>
  </svg>`;
}

const ARC_DIRS = new Float64Array(28);
for (let i = 0; i < 14; i++) {
  const side = i < 7 ? -1 : 1;
  const a = lerp(-SPAN / 2, SPAN / 2, (i % 7) / 6);
  ARC_DIRS[2 * i] = Math.cos(a) * side;
  ARC_DIRS[2 * i + 1] = Math.sin(a);
}

function exitDistance(dx, dy, ax, ay, bx, by, rho) {
  const vx = bx - ax, vy = by - ay, r2 = rho * rho;
  let best = 0;
  for (let e = 0; e < 2; e++) {
    const px = e ? bx : ax, py = e ? by : ay;
    const b = px * dx + py * dy;
    const d = b * b - (px * px + py * py - r2);
    if (d >= 0) best = Math.max(best, b + Math.sqrt(d));
  }
  const vl = Math.hypot(vx, vy);
  if (vl > 1e-4) {
    const nx = -vy / vl, ny = vx / vl, dn = dx * nx + dy * ny;
    if (Math.abs(dn) > 1e-5) {
      for (const s of [-1, 1]) {
        const t = ((ax + s * nx * rho) * nx + (ay + s * ny * rho) * ny) / dn;
        if (t <= best) continue;
        const u = ((t * dx - ax) * vx + (t * dy - ay) * vy) / (vl * vl);
        if (u >= 0 && u <= 1) best = t;
      }
    }
  }
  return best;
}

function makeFloater(cls, align, phase) {
  const outer = document.createElement('div');
  const inner = document.createElement('div');
  inner.className = `paper ${cls}`;
  inner.style.opacity = '0';
  inner.style.transformOrigin = '0 0';
  outer.appendChild(inner);
  const obj = new CSS2DObject(outer);
  obj.visible = false;
  return {
    obj,
    inner,
    align,
    phase,
    opacity: 0,
    w: 0,
    h: 0,
    dirty: false,
    set(html) {
      inner.innerHTML = html;
      this.dirty = true;
    },
    measure() {
      if (!this.dirty || !obj.visible) return;
      this.w = inner.offsetWidth;
      this.h = inner.offsetHeight;
      this.dirty = false;
    },
    fade(goal, dt, tau = 0.28) {
      const k = dt > 0 ? ease(dt, tau) : 1;
      this.opacity += (goal - this.opacity) * k;
      obj.visible = this.opacity > 0.008;
      inner.style.opacity = this.opacity.toFixed(3);
      return obj.visible;
    },
    place(x, y, k, t, amp = 0.75) {
      const ox = this.align === 'left' ? 0 : this.align === 'right' ? -this.w : -this.w / 2;
      const oy = this.align === 'below' ? 0 : this.align === 'above' ? -this.h : -this.h / 2;
      const fx = clamp(k.cx + x + ox, 12, k.W - this.w - 12);
      const fy = clamp(k.cy - y + oy, 12, k.H - this.h - 12);
      const bx = Math.sin(t * 0.42 + this.phase) * amp;
      const by = Math.sin(t * 0.34 + this.phase * 1.4) * amp * 1.1;
      obj.position.set((fx - k.cx) * k.upp, (k.cy - fy) * k.upp, 0);
      inner.style.transform = `translate(${(50 + bx / Math.max(this.w, 1) * 100).toFixed(2)}%, ${(50 + by / Math.max(this.h, 1) * 100).toFixed(2)}%)`;
    },
    keepIn(x, y, W, H, dx, dy, t, amp = 0.75) {
      const fx = clamp(x, 12, W - this.w - 12);
      const fy = clamp(y, 12, H - this.h - 12);
      const bx = Math.sin(t * 0.48 + this.phase) * amp;
      const by = Math.sin(t * 0.38 + this.phase * 1.3) * amp;
      inner.style.transform = `translate(${(dx + fx - x + bx).toFixed(1)}px, ${(dy + fy - y + by).toFixed(1)}px)`;
    },
  };
}

function arcMesh(geo, dir, col, time) {
  const m = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: {
        uBox: { value: new THREE.Vector4() },
        uR: { value: 1 },
        uSpan: { value: SPAN },
        uDir: { value: dir },
        uValue: { value: 1 },
        uPx: { value: 0.01 },
        uTime: time,
        uOpacity: { value: 0 },
        uCore: { value: col[0].clone() },
        uLight: { value: col[1].clone() },
      },
      vertexShader: QUAD_VERT,
      fragmentShader: ARC_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 10;
  return m;
}

// Pure Shot 8 etched optical wordmark (ZERO key pills, ZERO circular badge, ZERO Frame-1 manual!)
function makePlaque(time) {
  const { w, h, ppu } = PLAQUE;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = () => {
    g.clearRect(0, 0, w, h);
    g.textBaseline = 'middle';
    g.textAlign = 'center';

    // Whisper-clean wordmark: light tracked sans + italic serif subtitle
    g.save();
    g.shadowColor = 'rgba(4, 11, 16, 0.55)';
    g.shadowBlur = 18;
    g.fillStyle = 'rgba(234, 244, 242, 0.94)';
    g.font = '300 94px "Avenir Next","Helvetica Neue",Inter,sans-serif';
    const title = 'codon';
    const cx = w * 0.5;
    // Slight manual letter-spacing for cinema title gravitas
    const letters = title.split('');
    const tracking = 14;
    const widths = letters.map((ch) => g.measureText(ch).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + tracking * (letters.length - 1);
    let x = cx - totalW * 0.5;
    g.textAlign = 'left';
    for (let i = 0; i < letters.length; i++) {
      g.fillText(letters[i], x, h * 0.42);
      x += widths[i] + tracking;
    }

    // Ultra-thin 1px horizontal divider
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(214, 236, 232, 0.28)';
    g.fillRect(cx - 42, h * 0.64, 84, 1);

    // Delicate italic serif subtitle
    g.textAlign = 'center';
    g.shadowColor = 'rgba(4, 11, 16, 0.55)';
    g.shadowBlur = 10;
    g.fillStyle = 'rgba(186, 218, 214, 0.78)';
    g.font = 'italic 400 24px "Iowan Old Style",Georgia,"Times New Roman",serif';
    g.fillText('Rewrite life.', cx, h * 0.78);
    g.restore();

    tex.needsUpdate = true;
  };
  draw();

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w / ppu, h / ppu),
    new THREE.ShaderMaterial({
      uniforms: {
        map: { value: tex },
        uTime: time,
        uOpacity: { value: 0 },
        uNight: { value: 0 },
      },
      vertexShader: PLAQUE_VERT,
      fragmentShader: PLAQUE_FRAG,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.renderOrder = 2;
  mesh.visible = false;
  mesh.userData.redraw = draw;
  return mesh;
}

// ----------------------------------------------------------------------------- Hud

export class Hud {
  constructor(scene, hero, iconUrl, { metabolism = null, feeding = null, callbacks = null } = {}) {
    this.scene = scene;
    this.hero = hero;
    this.metabolism = metabolism;
    this.feeding = feeding;
    this.callbacks = { ...(callbacks || {}) };

    this.time = 0;
    this.vis = 1;
    this.inspectVis = 0;
    this.master = 1;
    this.masterGoal = 1;
    this.masterRate = Infinity;
    this.first = true;
    this.rpx = null;
    this.fit = 1;
    this.fitGoal = 1;

    // Frame 1 is 100% pure unobstructed cinema (Shot 8 triggers pure wordmark organically)
    this.plaqueFade = 0;
    this._shot8 = { active: false, t: 0, dur: 4.8 };

    // Calm-rest vitals auto-dimming state (dims to 0.20 whisper at peaceful equilibrium)
    this._vitalsWake = 0;
    this._dockWakeTimer = 0;
    this._smartAction = null;

    this.barExtra = '';
    this._lastFormId = 'rod';
    this.savedDistance = null;
    this.wasInspect = false;
    this.inspectEased = false;
    this.lastZoomDist = null;
    this.outline = { need: 0, above: 0, below: 0 };
    this.k = { W: 1280, H: 720, depth: 5, upp: 0.01, cx: 640, cy: 360, nx: 0, ny: 0, rpx: 140 };
    this.shown = { atp: null, pmf: null, frac: null, integrity: 1 };
    this.said = { atp: null, pmf: null, bar: null, note: null };
    this.noteText = this.noteTone = null;
    this.noteCache = null;
    this.promptText = null;
    this.promptPos = new THREE.Vector3();
    this._nightBlend = 0;
    this._timeOpen = false;
    this._sliderDragging = false;
    this._codexStats = null;
    this._codexStatsTimer = 0;
    this._affordCacheKey = '';
    this._affordCacheVal = false;
    this._autopsyHintNodeId = null;

    // Optional FPS display ONLY when explicitly requested via ?perf or ?fps
    this._showFps = false;
    if (typeof location !== 'undefined' && typeof location.search === 'string') {
      try {
        const sp = new URLSearchParams(location.search);
        this._showFps = sp.has('perf') || sp.has('fps');
      } catch {
        this._showFps = false;
      }
    }

    // Dirty-checked chrome cache (zero redundant DOM writes)
    this._ui = {
      chromeHidden: true,
      inspectMode: false,
      pulseStr: '',
      timeStr: '',
      clockLabel: '',
      dialQ: -1,
      clockMode: '',
      sliderVal: '',
      perfTier: '',
      perfFps: '',
      muted: null,
      dnaTxt: '',
      dnaZero: null,
      treeGlow: null,
      codexTxt: '',
      weaponKey: '',
      weaponVis: null,
      cooling: null,
      cdPct: -1,
      formUnlocked: null,
      formKey: '',
      formDisabled: null,
      inspectOn: null,
      uvVis: false,
      uvShade: false,
      uvPct: -1,
      showDivide: false,
      showChoice: false,
      choiceSp: '',
      canDissect: null,
      canKeep: null,
      choiceSec: '',
      choicePct: -1,
      dead: false,
      dockAwake: false,
      cycleAvailable: null,
    };

    // Optical Focal Probe state
    this._probeArmed = false;
    this._hoveredAnchor = null;
    this._lastHoveredAnchor = null;
    this._pinnedAnchor = null;
    this._activeAnchor = null;
    this._lensExpanded = false;
    this._pointerOverLens = false;
    this._shimmerClock = 0;
    this._probeItems = [];
    this._probeCount = 0;
    this._glints = [];
    this._fluxSource = null;
    this._fluxPips = [];
    this._fluxOn = [];
    this._fluxClock = [];
    this._evoAttachBound = null;
    this._evoVirtualAnchors = [];
    this._probeUi = {
      eyepieceVis: false,
      reticleVis: false,
      reticlePinned: false,
      reticleX: -9999,
      reticleY: -9999,
      reticleFlip: false,
      reticleColor: '',
      reticleTitle: '',
      lensVis: false,
      lensPinned: false,
      lensExpanded: false,
      lensKey: '',
      actPct: -1,
      actTxt: '',
      fluxO2: '',
      fluxAtp: '',
      fluxGlc: '',
    };

    this.colDay = {
      atp: HEX.atp.map((c) => new THREE.Color(c)),
      pmf: HEX.pmf.map((c) => new THREE.Color(c)),
      warn: HEX.warn.map((c) => new THREE.Color(c)),
    };
    this.colNight = {
      atp: HEX_NIGHT.atp.map((c) => new THREE.Color(c)),
      pmf: HEX_NIGHT.pmf.map((c) => new THREE.Color(c)),
      warn: HEX_NIGHT.warn.map((c) => new THREE.Color(c)),
    };
    this.col = {
      atp: this.colDay.atp.map((c) => c.clone()),
      pmf: this.colDay.pmf.map((c) => c.clone()),
      warn: this.colDay.warn.map((c) => c.clone()),
    };
    this.barDay = new THREE.Color(HEX.bar);
    this.barNight = new THREE.Color(HEX_NIGHT.bar);
    this.paperDay = new THREE.Color(HEX.paper);
    this.paperNight = new THREE.Color(HEX_NIGHT.paper);

    this.anchorSources = [
      () => this.hero?.anchors,
      () => this.metabolism?.anchors,
      () => this.feeding?.anchors,
      () => this._getEvolvedAnchors(),
    ];

    const uTime = { value: 0 };
    const quad = new THREE.PlaneGeometry(2, 2);

    this.ring = new THREE.Group();
    this.ring.name = 'hud-ring';
    this.atpArc = arcMesh(quad, -1, this.col.atp, uTime);
    this.pmfArc = arcMesh(quad, 1, this.col.pmf, uTime);
    this.integrityArc = arcMesh(quad, -1, this.col.warn, uTime);
    this.integrityArc.material.uniforms.uSpan.value = THREE.MathUtils.degToRad(96);

    this.bar = new THREE.Mesh(
      quad,
      new THREE.ShaderMaterial({
        uniforms: {
          uBox: { value: new THREE.Vector4() },
          uPx: { value: 0.01 },
          uOpacity: { value: 0 },
          uCore: { value: this.barDay.clone() },
          uPaper: { value: this.paperDay.clone() },
        },
        vertexShader: QUAD_VERT,
        fragmentShader: BAR_FRAG,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.bar.frustumCulled = false;
    this.bar.renderOrder = 10;
    this.ring.add(this.atpArc, this.pmfArc, this.integrityArc, this.bar);

    this.atpLabel = makeFloater('vital atp', 'right', 0.4);
    this.pmfLabel = makeFloater('vital pmf', 'left', 1.7);
    this.barLabel = makeFloater('barlabel', 'below', 2.9);
    this.note = makeFloater('note', 'above', 4.1);
    this.floaters = [this.atpLabel, this.pmfLabel, this.barLabel, this.note];
    for (const f of this.floaters) this.ring.add(f.obj);
    scene.add(this.ring);

    this.tagRoot = new THREE.Group();
    this.tagRoot.name = 'hud-tags';
    this.prompt = makeFloater('prompt', 'left', 5.3);
    this.floaters.push(this.prompt);
    this.tagRoot.add(this.prompt.obj);
    scene.add(this.tagRoot);

    this.plaque = makePlaque(uTime);
    scene.add(this.plaque);

    this.chrome = null;
    this._chromeEl = null;
    if (typeof document !== 'undefined' && document.body) {
      this._buildChrome();
    }

    // Pointer tracking for Optical Focal Probe (hover + click-to-pin without interfering with drag)
    this.pointer = { x: -9999, y: -9999, at: -1e9, downX: 0, downY: 0, downValid: false, dragging: false };
    this.onPointer = (e) => {
      if (e.buttons) {
        this.pointer.dragging = true;
        return;
      }
      this.pointer.dragging = false;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.at = performance.now();
    };
    this._onWinPointerDown = (e) => {
      if (e.button !== 0) return;
      this.pointer.downX = e.clientX;
      this.pointer.downY = e.clientY;
      this.pointer.downValid = !this._isUiTarget(e.target);
    };
    this._onWinPointerUp = (e) => {
      if (e.button !== 0 || !this.pointer.downValid) return;
      this.pointer.downValid = false;
      const move = Math.hypot(e.clientX - this.pointer.downX, e.clientY - this.pointer.downY);
      if (move > 5 || !this._probeArmed || this._isUiTarget(e.target)) return;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.at = performance.now();
      if (this._hoveredAnchor) {
        if (this._pinnedAnchor === this._hoveredAnchor) {
          this._pinnedAnchor = null;
          this._lensExpanded = false;
        } else {
          this._pinnedAnchor = this._hoveredAnchor;
          this._lensExpanded = false;
        }
      } else if (this._pinnedAnchor) {
        this._pinnedAnchor = null;
        this._lensExpanded = false;
      }
    };
    this._onProbeKeyDown = (e) => {
      if (!this._probeArmed) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'BracketRight' || e.code === 'BracketLeft') {
        e.preventDefault();
        this._stepProbeFocus(e.code === 'BracketRight' ? 1 : -1);
      } else if (e.code === 'Escape' && this._pinnedAnchor) {
        this._pinnedAnchor = null;
        this._lensExpanded = false;
      }
    };

    if (typeof addEventListener === 'function') {
      addEventListener('pointermove', this.onPointer);
      addEventListener('pointerdown', this._onWinPointerDown);
      addEventListener('pointerup', this._onWinPointerUp);
      addEventListener('keydown', this._onProbeKeyDown);
    }
    this.onFonts = () => {
      for (const f of this.floaters) f.dirty = true;
      this.plaque.userData.redraw();
    };
    if (typeof document !== 'undefined') {
      document.fonts?.addEventListener?.('loadingdone', this.onFonts);
    }
  }

  _isUiTarget(target) {
    if (!target || typeof target.closest !== 'function') return false;
    return Boolean(
      target.closest('#hud-chrome') ||
      target.closest('.evo-overlay') ||
      target.closest('.cdx-drawer-backdrop') ||
      target.closest('.cdx-reticle-core') ||
      target.closest('.cdx-toast'),
    );
  }

  _getEvolvedAnchors() {
    const a = this.hero?._evoAttach;
    if (!a) return null;
    if (a !== this._evoAttachBound) {
      this._evoAttachBound = a;
      this._evoVirtualAnchors = [];
      const add = (key, title, sub, obj, interior = true) => {
        if (obj?.isObject3D) this._evoVirtualAnchors.push({ key, title, sub, obj, interior });
      };
      add('spear', 'Type VI Spear', 'Spring-loaded contractile needle puncturing adjacent rivals.', a.spear?.group, false);
      add('pili', 'Type IV Pili', 'Retractile grappling filaments anchoring to landmarks or prey.', a.pili, false);
      add('thylakoids', 'Thylakoid Discs', 'Stacked chlorophyll lamellae harvesting daylight into H⁺ and O₂.', a.thylakoids?.mesh, true);
      add('carboxysomes', 'Carboxysomes', 'Icosahedral RuBisCO shells fixing CO₂ into daytime glucose.', a.carboxysomes, true);
      add('magnetosomes', 'Magnetosome Chain', 'Iron-oxide nanocrystal chain sensing vertical water orientation.', a.magnetosomes, true);
      add('gasVesicles', 'Gas Vesicles', 'Pearly protein spindles providing low-cost buoyancy control.', a.gasVesicles, true);
      add('endosymbionts', 'Captive Endosymbiont', 'Living photosynthetic symbiont powering cytoplasm from within.', a.endosymbionts?.list?.[0], true);
    }
    return this._evoVirtualAnchors;
  }

  setCallbacks(callbacks) {
    if (callbacks && typeof callbacks === 'object') {
      Object.assign(this.callbacks, callbacks);
    }
    return this;
  }

  // Briefly raises the frameless bottom-left optical rail on hotkey or progression event
  wakeDock(seconds = 1.8) {
    this._dockWakeTimer = Math.max(this._dockWakeTimer, Number(seconds) || 1.8);
  }

  // Optional smart-context-action prompt hook for Wave 2B unified context verb
  setSmartActionPrompt(action = null) {
    this._smartAction = action && action.anchor ? action : null;
  }

  show(visible = true, fade = 0.6) {
    this.masterGoal = visible ? 1 : 0;
    this.masterRate = fade > 0 ? 1 / fade : Infinity;
    if (!(fade > 0)) this.master = this.masterGoal;
    if (!visible) this.closePopovers();
    this._syncChromeVisibility(this.masterGoal > 0 && this.master > 0.04);
  }

  setVisible(visible = true, fade = 0) {
    this.show(visible, fade);
  }

  setNight(night) {
    const blend = smooth(clamp(Number(night) || 0, 0, 1), 0.35, 0.78);
    if (Math.abs(blend - this._nightBlend) < 0.004) return;
    this._nightBlend = blend;
    for (const key of ['atp', 'pmf', 'warn']) {
      this.col[key][0].copy(this.colDay[key][0]).lerp(this.colNight[key][0], blend);
      this.col[key][1].copy(this.colDay[key][1]).lerp(this.colNight[key][1], blend);
    }
    this.bar.material.uniforms.uCore.value.copy(this.barDay).lerp(this.barNight, blend);
    this.bar.material.uniforms.uPaper.value.copy(this.paperDay).lerp(this.paperNight, blend);
    if (this.plaque?.material?.uniforms?.uNight) {
      this.plaque.material.uniforms.uNight.value = blend;
    }
  }

  _setTimeOpen(open) {
    const next = Boolean(open);
    this._timeOpen = next;
    const el = this._chromeEl;
    if (!el) return;
    el.timePop.classList.toggle('open', next);
    el.topbar.classList.toggle('is-open', next);
    el.timePop.inert = !next;
    if (!next) {
      el.timeSlider?.blur?.();
      if (typeof document !== 'undefined') {
        const ae = document.activeElement;
        if (ae && el.timePop.contains?.(ae)) ae.blur?.();
      }
    }
  }

  closeTimePopover() {
    let closed = false;
    if (this._timeOpen) {
      this._setTimeOpen(false);
      closed = true;
    }
    if (this._pinnedAnchor) {
      this._pinnedAnchor = null;
      this._lensExpanded = false;
      closed = true;
    }
    return closed;
  }

  closePopovers() {
    return this.closeTimePopover();
  }

  barPlace(out) {
    const k = this.k, box = this.bar.material.uniforms.uBox.value;
    return out.set(k.cx, k.cy - box.y / k.upp, 1 / k.upp);
  }

  // Kept API-compatible; pure wordmark remains hidden until showShot8Title() triggers organically
  placePlaque(camera, target) {
    if (!camera || !target) return;
    camera.updateMatrixWorld();
    const D = camera.position.distanceTo(target) + 7.5;
    const fwd = camera.getWorldDirection(_a);
    const up = _c.setFromMatrixColumn(camera.matrixWorld, 1);
    this.plaque.position
      .copy(camera.position)
      .addScaledVector(fwd, D)
      .addScaledVector(up, 0.9);
    this.plaque.quaternion.copy(camera.quaternion);
    this.plaque.scale.setScalar(clamp(camera.aspect / 1.85, 0.62, 0.96));
  }

  // Shot 8 ("First Play"): emerges pure etched wordmark 9 µm ahead in camera view, ripples & dissolves
  showShot8Title(hero = this.hero, camera = null) {
    const h = hero || this.hero;
    if (!h?.group) return;
    const origin = h.group.getWorldPosition(_a);
    _b.set(0, 0, 1).applyQuaternion(h.group.quaternion);
    const hasHeroFwd = _b.lengthSq() > 1e-4;
    if (hasHeroFwd) _b.normalize();

    if (camera) {
      camera.updateMatrixWorld();
      camera.getWorldDirection(_d).normalize();
      if (hasHeroFwd && _d.dot(_b) > 0.7) {
        _d.lerp(_b, 0.35).normalize();
      }
      const up = _c.setFromMatrixColumn(camera.matrixWorld, 1);
      this.plaque.position.copy(origin).addScaledVector(_d, 9.0).addScaledVector(up, 0.72);
      this.plaque.quaternion.copy(camera.quaternion);
      this.plaque.scale.setScalar(clamp(camera.aspect / 1.82, 0.68, 1.0));
    } else {
      if (!hasHeroFwd) _b.set(0, 0, -1);
      this.plaque.position.copy(origin).addScaledVector(_b, 9.0);
      this.plaque.position.y += 0.72;
      this.plaque.scale.setScalar(0.86);
    }
    this._shot8.active = true;
    this._shot8.t = 0;
    this._shot8.dur = 4.8;
    this.plaqueFade = 0.001;
  }

  registerAnchorSource(fn) {
    if (typeof fn !== 'function') return () => {};
    if (!this.anchorSources.includes(fn)) {
      this.anchorSources.push(fn);
    }
    return () => {
      const idx = this.anchorSources.indexOf(fn);
      if (idx >= 4) this.anchorSources.splice(idx, 1);
    };
  }

  zoom(dt, camera, target, inspect) {
    const on = !!inspect;
    const off = _a.copy(camera.position).sub(target);
    const d = off.length();
    if (!(d > 1e-5)) return;

    if (on) {
      if (!this.wasInspect) {
        if (this.savedDistance === null) this.savedDistance = d;
        this.inspectEased = false;
        this.lastZoomDist = d;
      }
      this.wasInspect = true;
      if (this.inspectEased) return;
      if (this.lastZoomDist !== null && Math.abs(d - this.lastZoomDist) > 0.04) {
        this.inspectEased = true;
        return;
      }
      if (Math.abs(d - INSPECT_DISTANCE) < 0.06) {
        this.inspectEased = true;
        return;
      }
      const next = d + (INSPECT_DISTANCE - d) * ease(dt, 0.38);
      camera.position.copy(target).addScaledVector(off.divideScalar(d), next);
      this.lastZoomDist = next;
      return;
    }

    if (this.wasInspect) {
      this.wasInspect = false;
      this.inspectEased = false;
      this.lastZoomDist = d;
    }
    if (this.savedDistance === null) return;
    if (this.lastZoomDist !== null && Math.abs(d - this.lastZoomDist) > 0.04) {
      this.savedDistance = null;
      this.lastZoomDist = null;
      return;
    }
    const goal = this.savedDistance;
    if (Math.abs(d - goal) < 0.03) {
      this.savedDistance = null;
      this.lastZoomDist = null;
      return;
    }
    const next = d + (goal - d) * ease(dt, 0.38);
    camera.position.copy(target).addScaledVector(off.divideScalar(d), next);
    this.lastZoomDist = next;
  }

  update(dt, camera, player, mState, fState, extra = null) {
    player = player || {};
    mState = mState || {};
    fState = fState || {};
    dt = Number.isFinite(dt) ? Math.max(dt, 0) : 0;
    this.time += dt;

    // Guard against Infinity * 0 = NaN on Frame 1 when THREE.Timer returns dt === 0
    if (!Number.isFinite(this.masterRate)) {
      this.master = this.masterGoal;
    } else if (dt > 0) {
      const step = this.masterRate * dt;
      this.master = this.master < this.masterGoal
        ? Math.min(this.masterGoal, this.master + step)
        : Math.max(this.masterGoal, this.master - step);
    }
    if (!Number.isFinite(this.master)) this.master = this.masterGoal;
    const master = smooth(this.master, 0, 1);

    const moving = (player.thrust ?? 0) > 0.15 || (player.tumble ?? 0) > 0;
    this.vis += ((moving ? 0.94 : 1) - this.vis) * ease(dt, 0.4);
    this.inspectVis += ((player.inspect ? 1 : 0) - this.inspectVis) * (this.first ? 1 : ease(dt, 0.25));

    if (this._dockWakeTimer > 0) {
      this._dockWakeTimer = Math.max(0, this._dockWakeTimer - dt);
    }

    // Update Shot 8 wordmark envelope (fade in 1.1s, hold 1.9s, dissolve 1.8s)
    if (this._shot8.active) {
      const rate = player.inspect || player.paused ? 2.4 : 1.0;
      this._shot8.t += dt * rate;
      const st = this._shot8.t;
      const dur = this._shot8.dur;
      if (st >= dur) {
        this._shot8.active = false;
        this.plaqueFade = 0;
      } else {
        const fadeIn = smooth(st, 0, 1.1);
        const fadeOut = 1 - smooth(st, dur - 1.8, dur);
        this.plaqueFade = fadeIn * fadeOut;
      }
    }

    const evoState = extra?.evolution?.state;
    if (evoState) {
      this._lastFormId = evoState.form || 'rod';
      this.barExtra = evoState.generation > 1 ? `Gen ${evoState.generation}` : '';
    }

    camera.updateMatrixWorld();
    const k = this.k;
    k.W = typeof innerWidth !== 'undefined' ? innerWidth : 1280;
    k.H = typeof innerHeight !== 'undefined' ? innerHeight : 720;
    const centre = this.hero.group.getWorldPosition(_c);
    camera.getWorldDirection(_f);
    k.depth = Math.max(_a.copy(centre).sub(camera.position).dot(_f), 0.05);
    k.upp = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * k.depth) / (camera.zoom * k.H);
    _a.copy(centre).project(camera);
    k.nx = _a.x;
    k.ny = _a.y;
    k.cx = (_a.x + 1) * 0.5 * k.W;
    k.cy = (1 - _a.y) * 0.5 * k.H;
    this.layoutRing(dt, camera, k);

    const t = this.time;
    this.ring.quaternion.copy(camera.quaternion);
    this.ring.position.copy(centre);
    _a.set(Math.sin(t * 0.41) * 0.7, Math.sin(t * 0.33 + 2) * 0.9, 0)
      .multiplyScalar(k.upp)
      .applyQuaternion(camera.quaternion);
    this.ring.position.add(_a);

    // Sync shared Living Pulse scalar to both :root (for .labels/.prompt) and #hud-chrome
    const livePulse =
      num(extra?.pulse?.pulse) ??
      num(extra?.dayState?.pulse?.pulse) ??
      num(envState?.pulse?.pulse) ??
      (0.5 + 0.5 * Math.sin(t * 5.44)); // ~52 BPM calm fallback
    const pulseStr = clamp(livePulse, 0, 1).toFixed(2);
    if (this._ui.pulseStr !== pulseStr) {
      this._ui.pulseStr = pulseStr;
      if (this.chrome) this.chrome.style.setProperty('--codon-pulse', pulseStr);
      if (typeof document !== 'undefined' && document.documentElement?.style?.setProperty) {
        document.documentElement.style.setProperty('--codon-pulse', pulseStr);
      }
    }

    this.updateVitals(dt, k, mState, player, master, extra);
    this.updatePrompt(dt, camera, k, fState, master, extra);
    this.updateProbe(dt, camera, k, player, mState, fState, extra, master);
    this.updatePlaque(camera, master);
    this._updateChrome(dt, player, extra, master);
    for (const fl of this.floaters) fl.measure();
    this.first = false;
  }

  // ----------------------------------------------------------------------------- ring layout
  cellOutline(camera, k) {
    const o = this.outline;
    const hero = this.hero, body = hero.body;
    if (!body) {
      o.need = o.above = o.below = 0;
      return;
    }
    body.updateWorldMatrix(true, false);
    const s = _s.setFromMatrixScale(body.matrixWorld).x;
    const Hc = (hero.H ?? 0.5) * 1.06, Rc = (hero.R ?? 0.5) * 1.06 * s;
    let rho = 0;
    for (let e = 0; e < 2; e++) {
      _a.set(0, 0, e ? -Hc : Hc).applyMatrix4(body.matrixWorld);
      const d = _b.copy(_a).sub(camera.position).dot(_f);
      _a.project(camera);
      _ends[2 * e] = (_a.x - k.nx) * 0.5 * k.W;
      _ends[2 * e + 1] = (_a.y - k.ny) * 0.5 * k.H;
      rho = Math.max(rho, d > 0.05 ? (Rc * k.depth) / (k.upp * d) : 1e5);
    }
    const ax = _ends[0], ay = _ends[1], bx = _ends[2], by = _ends[3];
    let need = 0;
    for (let i = 0; i < 14; i++) need = Math.max(need, exitDistance(ARC_DIRS[2 * i], ARC_DIRS[2 * i + 1], ax, ay, bx, by, rho + CLEAR_PX));
    o.need = need;
    o.above = Math.max(ay, by) + rho;
    o.below = Math.max(-ay, -by) + rho;
  }

  layoutRing(dt, camera, k) {
    this.cellOutline(camera, k);
    const need = this.outline.need;
    const roomX = Math.min(k.cx - 26 - (this.atpLabel.w || 74), k.W - k.cx - 26 - (this.pmfLabel.w || 96));
    const roomY = (Math.min(k.cy, k.H - k.cy) - 14) / REACH;
    const room = Math.min(roomX, roomY);
    const goal = Math.max(Math.min(Math.max(RING / k.upp, RING_MIN_PX), room), need);
    this.rpx = this.rpx === null ? goal : this.rpx + (goal - this.rpx) * ease(dt, 0.25);
    this.rpx = Math.max(this.rpx, need);
    this.fitGoal = need <= room + (this.fitGoal ? 6 : -6) ? 1 : 0;
    this.fit = this.first ? this.fitGoal : this.fit + (this.fitGoal - this.fit) * ease(dt, 0.3);
    k.rpx = this.rpx;
  }

  // ----------------------------------------------------------------------------- vitals
  _isUvHazardActive(extra) {
    const dayState = extra?.dayState ?? envState;
    const cState = extra?.combat?.state;
    if (!cState || cState.dead) return false;
    const liveUv = Number(dayState?.uv ?? 0);
    const liveNight = Number(dayState?.night ?? 0);
    return liveUv > 0.18 && liveNight < 0.35 && (cState.uvStress ?? 0) > 0.12 && !cState.inShade;
  }

  updateVitals(dt, k, m, player, master, extra = null) {
    const { upp, rpx } = k;
    const R = rpx * upp;
    const margin = 16 * upp;
    const atp = num(m.atp);
    const pmf = num(m.pmf);
    const frac = num(m.pmfFraction) ?? (pmf === null ? null : clamp(-pmf / 200, 0, 1));
    const cState = extra?.combat?.state;
    const maxInt = Math.max(1, cState?.maxIntegrity || 100);
    const intFrac = cState && !cState.dead ? clamp((cState.integrity ?? maxInt) / maxInt, 0, 1) : 1;
    const intPct = Math.round(intFrac * 100);

    const sh = this.shown;
    const kk = this.first ? 1 : ease(dt, 0.3);
    if (atp !== null) sh.atp = sh.atp === null ? atp : sh.atp + (atp - sh.atp) * kk;
    if (pmf !== null) sh.pmf = sh.pmf === null ? pmf : sh.pmf + (pmf - sh.pmf) * kk;
    if (frac !== null) sh.frac = sh.frac === null ? frac : sh.frac + (frac - sh.frac) * kk;
    sh.integrity += (intFrac - sh.integrity) * kk;

    const note = this.modeNote(m, extra, player);
    const uvActive = this._isUvHazardActive(extra);

    // Calm-rest auto-dimming: whisper at peaceful equilibrium, rise smoothly on exertion/stress
    const exerting = Boolean(player.bursting) || (player.thrust ?? 0) > 0.35 || (player.tumble ?? 0) > 0;
    const stressed =
      (sh.atp !== null && sh.atp < 0.42) ||
      (sh.frac !== null && sh.frac < 0.48) ||
      intPct < 98 ||
      uvActive ||
      Boolean(note);
    const wakeGoal = exerting || stressed || Boolean(player.inspect) ? 1 : 0;
    const wakeTau = wakeGoal > this._vitalsWake ? 0.28 : 1.6;
    this._vitalsWake = this.first ? wakeGoal : this._vitalsWake + (wakeGoal - this._vitalsWake) * ease(dt, wakeTau);

    const arcCalmMul = lerp(0.20, 0.86, this._vitalsWake);
    const alpha = master * this.vis * (1 - this.inspectVis) * this.fit * arcCalmMul;
    this.setArc(this.atpArc, R, upp, margin, sh.atp, this.col.atp, 1 - smooth(sh.atp ?? 1, 0.12, 0.28), alpha * (atp === null ? 0 : 1));
    this.setArc(this.pmfArc, R, upp, margin, sh.frac, this.col.pmf, 1 - smooth(sh.frac ?? 1, 0.25, 0.45), alpha * (frac === null ? 0 : 1));

    // Diegetic in-water Integrity hairline arc hugging cleanly outside the ATP arc ONLY when damaged (< 98%)
    const showIntArc = cState && !cState.dead && intPct < 98;
    const intAlpha = master * (1 - this.inspectVis) * this.fit * (showIntArc ? 0.88 : 0);
    this.setArc(this.integrityArc, R + 7 * upp, upp, margin, sh.integrity, this.col.warn, 0, intAlpha);

    // Zeiss 1 µm hairline caliper below the cell
    const roomBelow = k.H - k.cy - 44;
    const by = Math.min(Math.max(Math.min(rpx - 4, roomBelow), this.outline.below + 16), roomBelow);
    const u = this.bar.material.uniforms;
    u.uBox.value.set(0, -by * upp, 0.5 + margin, margin);
    u.uPx.value = upp;
    u.uOpacity.value = master * lerp(0.68, 0.86, this._vitalsWake);
    this.bar.visible = u.uOpacity.value > 0.003;

    // Numeric vital readouts hide at peaceful calm and in Inspect eyepiece mode; emerge on exertion/stress
    const labelAlpha = master * (1 - this.inspectVis) * smooth(this._vitalsWake, 0.08, 0.55) * 0.88;
    const f = this.fit, side = 0.5 / upp + 18;
    if (this.atpLabel.fade(atp === null ? 0 : labelAlpha, dt, 0.35)) {
      const v = Math.round((sh.atp ?? 0) * 100);
      if (v !== this.said.atp) this.atpLabel.set(`<span class="k">ATP</span><span class="v">${(this.said.atp = v)}%</span>`);
      this.atpLabel.place(-lerp(side, rpx + 14, f), lerp(-by, 0, f), k, this.time);
    }
    if (this.pmfLabel.fade(pmf === null ? 0 : labelAlpha, dt, 0.35)) {
      const mv = Math.round(sh.pmf ?? 0);
      if (mv !== this.said.pmf) this.pmfLabel.set(`<span class="k">Δp</span><span class="v">${(this.said.pmf = mv) < 0 ? MINUS + -mv : mv} mV</span>`);
      this.pmfLabel.place(lerp(side, rpx + 14, f), lerp(-by, 0, f), k, this.time);
    }

    // Caliper caption: ONLY "1 µm" at rest; speed when moving; Gen N when > 1; Kin dots when > 0
    if (this.barLabel.fade(master * 0.85, dt)) {
      const rawSpd = Math.max(0, num(player.speed) ?? 0);
      const showSpd = rawSpd > 0.25;
      const spdTxt = showSpd ? rawSpd.toFixed(1) : '';
      const sisters = cState && !cState.dead ? Math.min(4, extra?.ecosystem?.getSisterCount?.() ?? 0) : 0;
      const line = `${spdTxt}|${this.barExtra}|${sisters}`;
      if (line !== this.said.bar) {
        this.said.bar = line;
        const spdHtml = showSpd ? `<i class="sep"></i><span>${spdTxt} µm/s</span>` : '';
        const genHtml = this.barExtra ? `<i class="sep"></i><span class="bar-gen">${this.barExtra}</span>` : '';
        const kinHtml = sisters > 0
          ? `<i class="sep"></i><span class="kin-dots" aria-label="${sisters} kin">${'<i class="kin-dot"></i>'.repeat(sisters)}</span>`
          : '';
        this.barLabel.set(`<b>1 µm</b>${spdHtml}${genHtml}${kinHtml}`);
      }
      this.barLabel.place(0, -by - 10, k, this.time, 0.45);
    }

    if (note) {
      if (note.html !== this.said.note) {
        this.said.note = note.html;
        this.note.inner.className = `paper note ${note.cls}`;
        this.note.set(note.html);
      }
    } else if (this.said.note !== null) {
      this.said.note = null;
    }
    if (this.note.fade(note ? master * 0.9 : 0, dt, 0.22) && this.said.note) {
      const top = k.cy - 16 - this.note.h;
      this.note.place(0, Math.min(Math.max(Math.min(rpx + 2, top), this.outline.above + 14), top), k, this.time, 0.4);
    }
  }

  setArc(mesh, R, upp, margin, value, [core, light], warn, alpha) {
    const u = mesh.material.uniforms;
    mesh.visible = alpha > 0.003;
    if (!mesh.visible) return;
    const span = u.uSpan.value;
    const x0 = Math.cos(span / 2) * R;
    const y1 = Math.sin(span / 2) * R;
    const sx = u.uDir.value < 0 ? -1 : 1;
    u.uBox.value.set((sx * (x0 + R)) / 2, 0, (R - x0) / 2 + margin, y1 + margin);
    u.uR.value = R;
    u.uPx.value = upp;
    u.uValue.value = clamp(value ?? 0, 0, 1);
    u.uTime.value = this.time;
    u.uOpacity.value = alpha;
    u.uCore.value.copy(core).lerp(this.col.warn[0], warn);
    u.uLight.value.copy(light).lerp(this.col.warn[1], warn);
  }

  // Terse 2-word physiological clinical cues (suppressed in Inspect; UV strictly gated on live sun!)
  modeNote(m, extra = null, player = null) {
    if (player?.inspect || player?.paused || extra?.combat?.state?.dead) {
      this.noteText = this.noteTone = this.noteCache = null;
      return null;
    }
    const mode = typeof m.mode === 'string' ? m.mode : 'respiration';
    let text = null;
    let tone = 'low';
    let cls = 'is-warn';

    const cState = extra?.combat?.state;
    if (cState && cState.integrity < 35) {
      text = 'Membrane critical';
      tone = 'ferment';
      cls = 'is-danger';
    } else if (mode === 'fermentation') {
      text = 'Anoxic · ↑';
      tone = 'ferment';
      cls = 'is-danger';
    } else if (mode === 'low-oxygen') {
      text = 'Low O₂';
      tone = 'low';
      cls = 'is-warn';
    } else if (num(m.motorPower) !== null && m.motorPower < 0.52 && mode === 'respiration') {
      text = 'Low Δp';
      tone = 'weak';
      cls = '';
    } else if (this._isUvHazardActive(extra)) {
      text = 'UV exposure';
      tone = 'low';
      cls = 'is-warn';
    }

    if (!text) {
      this.noteText = this.noteTone = this.noteCache = null;
      return null;
    }
    if (text !== this.noteText || tone !== this.noteTone) {
      this.noteText = text;
      this.noteTone = tone;
      this.noteCache = { html: `<b class="${tone}">${tidy(text)}</b>`, cls };
    }
    return this.noteCache;
  }

  // ----------------------------------------------------------------------------- diegetic smart action prompt
  updatePrompt(dt, camera, k, f, master, extra = null) {
    const sa = this._smartAction;
    const rawSeal =
      num(sa?.sealWindow) ??
      num(f?.sealWindow) ??
      num(extra?.combat?.state?.sealWindow) ??
      0;
    const sealWindow = clamp(rawSeal, 0, 1);
    const inSeal = sealWindow > 0.05;

    const rawText = sa?.label !== undefined
      ? (sa.key ? `${sa.key} · ${sa.label}` : String(sa.label || ''))
      : (typeof f.prompt === 'string' && f.prompt ? f.prompt : null);
    let anchor = sa?.anchor ?? f.promptAnchor;
    if (inSeal && !(anchor?.isVector3 || anchor?.isObject3D)) {
      anchor = f?.sealAnchor ?? this.feeding?.vesicleTag ?? this.hero?.group ?? null;
    }

    const effectiveText = rawText || (inSeal ? 'R · engulf' : null);
    let has = !!effectiveText && !!(anchor?.isVector3 || anchor?.isObject3D);

    if (has) {
      if (anchor.isVector3) this.promptPos.copy(anchor);
      else anchor.getWorldPosition(this.promptPos);

      if (effectiveText !== this.promptText) {
        this.promptText = effectiveText;
        const mm = /^\s*(\S{1,6})\s*[·:]\s*(.+)$/.exec(effectiveText);
        if (mm) {
          const key = mm[1];
          const rest = mm[2].trim();
          // Plain food engulf needs ONLY the clean concentric ring + R glyph; keep species/verb quiet
          const cleanAct = /^engulf$/i.test(rest)
            ? ''
            : rest.replace(/^engulf\s+/i, '');
          this.prompt.set(
            cleanAct
              ? `<span class="ring">${escAttr(key)}</span><span class="act">${escAttr(tidy(cleanAct))}</span>`
              : `<span class="ring">${escAttr(key)}</span>`,
          );
        } else {
          this.prompt.set(`<span class="act">${escAttr(tidy(effectiveText))}</span>`);
        }
      }
    }

    this.prompt.inner.classList.toggle('is-seal', inSeal);
    if (inSeal) {
      const sealStr = sealWindow.toFixed(2);
      if (this._lastSealStr !== sealStr) {
        this._lastSealStr = sealStr;
        this.prompt.inner.style.setProperty('--seal-w', sealStr);
      }
    } else if (this._lastSealStr) {
      this._lastSealStr = '';
      this.prompt.inner.style.setProperty('--seal-w', '0');
    }

    _a.copy(this.promptPos).project(camera);
    if (_a.z > 1) has = false;
    this.prompt.obj.position.copy(this.promptPos);

    if (this.prompt.fade(has ? master * (1 - this.inspectVis) : 0, dt, 0.16)) {
      const sx = (_a.x + 1) * 0.5 * k.W;
      const sy = (1 - _a.y) * 0.5 * k.H;
      let dx = 18;
      let dy = -16;

      // Avoid colliding with the left ATP / right PMF vitals arcs (#13 Bug #5)
      const rx = sx + dx - k.cx;
      const ry = sy + dy - k.cy;
      const dist = Math.hypot(rx, ry);
      if (Math.abs(dist - k.rpx) < 42 && Math.abs(ry) < k.rpx * REACH + 24) {
        const pushOut = rx < 0 ? -1 : 1;
        dx += pushOut * 34;
        dy -= 22;
      }

      this.prompt.keepIn(sx + dx, sy + dy - this.prompt.h / 2, k.W, k.H, dx, dy, this.time, 0.6);
    }
  }

  // ----------------------------------------------------------------------------- Zeiss Optical Focal Probe
  _stepProbeFocus(dir) {
    const n = this._probeCount;
    if (n === 0) return;
    const list = [];
    for (let i = 0; i < n; i++) list.push(this._probeItems[i]);
    list.sort((a, b) => a.prio - b.prio);
    const curIdx = this._pinnedAnchor ? list.findIndex((it) => it.anchor === this._pinnedAnchor) : -1;
    const nextIdx = curIdx < 0
      ? (dir > 0 ? 0 : list.length - 1)
      : (curIdx + dir + list.length) % list.length;
    this._pinnedAnchor = list[nextIdx].anchor;
    this._lensExpanded = false;
  }

  _probeActivity(key, m, f, player, extra) {
    const evoState = extra?.evolution?.state;
    const r = m.rates ?? {};
    let frac = 0.45;
    let text = 'Active';

    switch (key) {
      case 'atpSynthase': {
        const rate = num(r.atpPerSec) ?? 0;
        frac = clamp(rate / 12, 0.08, 1);
        text = `${fmt(rate)} ATP/s`;
        break;
      }
      case 'protons': {
        frac = clamp(num(m.pmfFraction) ?? 0.5, 0.05, 1);
        const mv = Math.round(num(m.pmf) ?? -150);
        text = `${mv < 0 ? MINUS + -mv : mv} mV`;
        break;
      }
      case 'motor':
      case 'flagellum': {
        frac = clamp(player.thrust ?? 0, 0.06, 1);
        text = `${(num(player.speed) ?? 0).toFixed(1)} µm/s`;
        break;
      }
      case 'pts':
      case 'glycolysis': {
        const glc = num(r.glucosePerMin) ?? 0;
        frac = clamp(this.hero?.volume?.glycolysisActivity ?? glc / 20, 0.08, 1);
        text = `${fmt(glc)} /m`;
        break;
      }
      case 'tca':
      case 'pdh': {
        frac = clamp(this.hero?.volume?.tca?.activity ?? 0.35, 0.08, 1);
        text = `${Math.round(frac * 100)}% flux`;
        break;
      }
      case 'complexI':
      case 'oxidase': {
        const o2 = num(f.oxygen) ?? 1;
        frac = clamp(o2, 0.05, 1);
        text = `${Math.round(o2 * 100)}% O₂`;
        break;
      }
      case 'polysome': {
        const atp = num(m.atp) ?? 0.6;
        frac = clamp(atp, 0.08, 1);
        text = `${Math.round(atp * 100)}% ATP`;
        break;
      }
      case 'nucleoid': {
        if (evoState) {
          frac = clamp(evoState.unlockedCount / Math.max(1, evoState.totalNodes), 0.1, 1);
          text = `${evoState.unlockedCount}/${evoState.totalNodes}`;
        } else {
          frac = 0.4;
          text = '4.6 Mbp';
        }
        break;
      }
      case 'receptors': {
        frac = clamp(0.28 + (this.hero?.volume?.receptorFlash ?? 0) * 0.45, 0.22, 1);
        text = 'Sensing';
        break;
      }
      case 'envelope': {
        const wall = this.hero?.wall > 0.5;
        frac = wall ? 0.92 : 0.58;
        text = wall ? 'Walled' : 'Fluid';
        break;
      }
      case 'thylakoids':
      case 'carboxysomes':
      case 'endosymbionts': {
        const light = clamp(extra?.dayState?.light ?? 0.8, 0.05, 1);
        frac = light;
        text = `${Math.round(light * 100)}% light`;
        break;
      }
      case 'vesicle': {
        frac = 0.78;
        text = f.phase || 'Digesting';
        break;
      }
      case 'glycogen':
      case 'polyP': {
        frac = clamp(num(m.atp) ?? 0.6, 0.15, 1);
        text = 'Reserve';
        break;
      }
      default:
        frac = 0.5;
        text = 'In focus';
        break;
    }
    _actBuf.frac = frac;
    _actBuf.text = text;
    return _actBuf;
  }

  _triggerOrganelleShimmer(key) {
    const meta = ORGANELLE_META[key];
    const siteKey = meta?.siteKey;
    if (!siteKey || !this.hero?.sites) return;
    const site = this.hero.sites[siteKey];
    if (!site) return;
    if (typeof site.flash === 'function') {
      site.flash(0.28);
      return;
    }
    if (Array.isArray(site) && site.length) {
      const cap = Math.min(site.length, 4);
      for (let i = 0; i < cap; i++) site[i]?.flash?.(0.32);
    }
  }

  _hideProbe() {
    const pui = this._probeUi;
    const el = this._chromeEl;
    if (!el) return;
    if (pui.eyepieceVis) {
      pui.eyepieceVis = false;
      el.probeEyepiece.classList.remove('is-vis');
    }
    if (pui.reticleVis) {
      pui.reticleVis = false;
      el.probeReticle.classList.remove('is-vis', 'is-pinned');
    }
    if (pui.lensVis) {
      pui.lensVis = false;
      el.probeLens.classList.remove('is-vis', 'is-pinned');
    }
    for (let i = 0; i < this._glints.length; i++) {
      const g = this._glints[i];
      if (g.op > 0) {
        g.op = 0;
        g.el.style.opacity = '0';
      }
    }
    this._hoveredAnchor = null;
    this._activeAnchor = null;
  }

  updateProbe(dt, camera, k, player, m, f, extra, master) {
    const el = this._chromeEl;
    if (!el) return;

    const modal = Boolean(player?.paused) || Boolean(extra?.combat?.state?.dead);
    const fullInspect = Boolean(player?.inspect) && !modal && master > 0.05;
    const closeZoom = !fullInspect && !modal && master > 0.05 && k.depth < PROBE_AUTO_ZOOM_DEPTH;
    const armed = fullInspect || closeZoom;
    this._probeArmed = armed;

    if (this._ui.inspectMode !== fullInspect) {
      this._ui.inspectMode = fullInspect;
      this.chrome.classList.toggle('is-inspect', fullInspect);
      if (fullInspect && this._timeOpen) {
        this._setTimeOpen(false);
      }
    }

    if (!armed) {
      this._pinnedAnchor = null;
      this._lensExpanded = false;
      this._hideProbe();
      return;
    }

    const pui = this._probeUi;

    // 1. Unified Zeiss Eyepiece Framing + Single Top Hairline Telemetry Strip
    if (pui.eyepieceVis !== fullInspect) {
      pui.eyepieceVis = fullInspect;
      el.probeEyepiece.classList.toggle('is-vis', fullInspect);
    }
    if (fullInspect) {
      this._updateFluxInline(dt, m, f);
    }

    // 2. Project visible organelle anchors (zero per-frame alloc)
    const body = this.hero.body;
    if (body) {
      body.updateWorldMatrix(true, false);
      _inv.copy(body.matrixWorld).invert();
    }
    _toCam.copy(camera.position).sub(this.hero.group.getWorldPosition(_c)).normalize();

    const W = k.W, H = k.H;
    let count = 0;
    const sources = this.anchorSources;
    for (let s = 0; s < sources.length; s++) {
      const list = sources[s]();
      if (!Array.isArray(list)) continue;
      for (let j = 0; j < list.length; j++) {
        const a = list[j];
        if (!a?.obj?.isObject3D || !this.inScene(a.obj)) continue;
        a.obj.updateWorldMatrix(true, false);
        _b.setFromMatrixPosition(a.obj.matrixWorld);

        let inCell = false;
        for (let p = a.obj; p; p = p.parent) {
          if (p === this.hero.group) {
            inCell = true;
            break;
          }
        }
        if (inCell) {
          if (this.facing(_b, a.interior) < 0.12) continue;
        } else if (_b.distanceTo(camera.position) > 12.2) {
          continue;
        }

        _a.copy(_b).project(camera);
        if (_a.z > 1) continue;
        const sx = (_a.x + 1) * 0.5 * W;
        const sy = (1 - _a.y) * 0.5 * H;
        if (sx < 14 || sx > W - 14 || sy < 14 || sy > H - 14) continue;

        let slot = this._probeItems[count];
        if (!slot) {
          slot = { anchor: null, sx: 0, sy: 0, dist: 0, prio: 99, color: '#6ad4bc' };
          this._probeItems[count] = slot;
        }
        const pr = PRIORITY.indexOf(a.key);
        const meta = ORGANELLE_META[a.key];
        slot.anchor = a;
        slot.sx = sx;
        slot.sy = sy;
        slot.dist = Math.hypot(this.pointer.x - sx, this.pointer.y - sy);
        slot.prio = pr < 0 ? PRIORITY.length : pr;
        slot.color = css(meta?.color ?? 0x6ad4bc);
        count++;
      }
    }
    this._probeCount = count;

    // 3. Magnetic hover capture with hysteresis & pinned validation
    const pointerFresh = !this.pointer.dragging && (performance.now() - this.pointer.at < 6500);
    let hoveredItem = null;
    if (pointerFresh) {
      let bestDist = Infinity;
      for (let i = 0; i < count; i++) {
        const it = this._probeItems[i];
        const limit = it.anchor === this._hoveredAnchor ? PROBE_CAPTURE_PX + PROBE_HYSTERESIS_PX : PROBE_CAPTURE_PX;
        if (it.dist <= limit && it.dist < bestDist) {
          bestDist = it.dist;
          hoveredItem = it;
        }
      }
    }
    if (hoveredItem) {
      this._lastHoveredAnchor = hoveredItem.anchor;
    } else if (this._pointerOverLens && this._lastHoveredAnchor) {
      for (let i = 0; i < count; i++) {
        if (this._probeItems[i].anchor === this._lastHoveredAnchor) {
          hoveredItem = this._probeItems[i];
          break;
        }
      }
    }
    this._hoveredAnchor = hoveredItem ? hoveredItem.anchor : null;

    let pinnedItem = null;
    if (this._pinnedAnchor) {
      for (let i = 0; i < count; i++) {
        if (this._probeItems[i].anchor === this._pinnedAnchor) {
          pinnedItem = this._probeItems[i];
          break;
        }
      }
      if (!pinnedItem) {
        this._pinnedAnchor = null;
        this._lensExpanded = false;
      }
    }

    const activeItem = pinnedItem || hoveredItem;
    const isPinned = Boolean(pinnedItem);
    this._activeAnchor = activeItem ? activeItem.anchor : null;

    // 4. Whisper-quiet optical torch glints within pointer radius
    let gUsed = 0;
    if (pointerFresh) {
      for (let i = 0; i < count && gUsed < GLINT_POOL_SIZE; i++) {
        const it = this._probeItems[i];
        if (activeItem && it.anchor === activeItem.anchor) continue;
        if (it.dist > PROBE_TORCH_PX) continue;
        const g = this._glints[gUsed++];
        const op = +(smooth(PROBE_TORCH_PX - it.dist, 0, PROBE_TORCH_PX - 32) * 0.34).toFixed(2);
        if (Math.abs(it.sx - g.x) > 0.5 || Math.abs(it.sy - g.y) > 0.5) {
          g.x = it.sx;
          g.y = it.sy;
          g.el.style.transform = `translate3d(${it.sx.toFixed(1)}px, ${it.sy.toFixed(1)}px, 0)`;
        }
        if (g.op !== op) {
          g.op = op;
          g.el.style.opacity = String(op);
        }
        if (g.col !== it.color) {
          g.col = it.color;
          g.el.style.setProperty('--g-c', it.color);
        }
      }
    }
    for (let i = gUsed; i < this._glints.length; i++) {
      const g = this._glints[i];
      if (g.op > 0) {
        g.op = 0;
        g.el.style.opacity = '0';
      }
    }

    // 5. Sharp 0.9px Zeiss Autofocus Reticle + Hairline Leader + Plain Organelle Name
    if (!activeItem) {
      if (pui.reticleVis) {
        pui.reticleVis = false;
        el.probeReticle.classList.remove('is-vis', 'is-pinned');
      }
      if (pui.lensVis) {
        pui.lensVis = false;
        el.probeLens.classList.remove('is-vis', 'is-pinned');
      }
      return;
    }

    const a = activeItem.anchor;
    if (!pui.reticleVis) {
      pui.reticleVis = true;
      el.probeReticle.classList.add('is-vis');
    }
    if (pui.reticlePinned !== isPinned) {
      pui.reticlePinned = isPinned;
      el.probeReticle.classList.toggle('is-pinned', isPinned);
    }
    if (Math.abs(activeItem.sx - pui.reticleX) > 0.5 || Math.abs(activeItem.sy - pui.reticleY) > 0.5) {
      pui.reticleX = activeItem.sx;
      pui.reticleY = activeItem.sy;
      el.probeReticle.style.transform = `translate3d(${activeItem.sx.toFixed(1)}px, ${activeItem.sy.toFixed(1)}px, 0)`;
      const flip = activeItem.sx > Math.max(220, W - 210) || (activeItem.sx < k.cx - 18 && activeItem.sx > 190);
      if (pui.reticleFlip !== flip) {
        pui.reticleFlip = flip;
        el.probeReticle.classList.toggle('flip-x', flip);
      }
    }
    if (pui.reticleColor !== activeItem.color) {
      pui.reticleColor = activeItem.color;
      el.probeReticle.style.setProperty('--probe-c', activeItem.color);
      el.probeLens.style.setProperty('--probe-c', activeItem.color);
    }
    const cleanTitle = tidy(a.title);
    if (pui.reticleTitle !== cleanTitle) {
      pui.reticleTitle = cleanTitle;
      el.probeNameTxt.textContent = cleanTitle;
    }

    this._shimmerClock -= dt;
    if (this._shimmerClock <= 0) {
      this._shimmerClock = 0.35;
      this._triggerOrganelleShimmer(a.key);
    }

    // 6. Slim 228px Optical Specimen Lens Plate (bottom-right, opt-in clinical note via [i])
    if (!pui.lensVis) {
      pui.lensVis = true;
      el.probeLens.classList.add('is-vis');
    }
    if (pui.lensPinned !== isPinned) {
      pui.lensPinned = isPinned;
      el.probeLens.classList.toggle('is-pinned', isPinned);
      el.probeUnpin.classList.toggle('is-hidden', !isPinned);
    }
    if (pui.lensExpanded !== this._lensExpanded) {
      pui.lensExpanded = this._lensExpanded;
      el.probeLens.classList.toggle('is-expanded', this._lensExpanded);
      el.probeInfoBtn.classList.toggle('is-on', this._lensExpanded);
    }

    const lensKey = `${a.key}|${cleanTitle}`;
    if (pui.lensKey !== lensKey) {
      pui.lensKey = lensKey;
      const meta = ORGANELLE_META[a.key] || {};
      el.probeLensGlyph.innerHTML = safeGlyph(getOrganelleGlyph, a.key, 26);
      el.probeLensCat.textContent = meta.cat || 'Structure';
      el.probeLensName.textContent = cleanTitle;
      el.probeFormula.innerHTML = meta.formula || cleanTitle;
      el.probeDetail.textContent = meta.note || tidy(a.sub) || '';
    }

    const act = this._probeActivity(a.key, m, f, player, extra);
    const actPct = Math.round(act.frac * 100);
    if (pui.actPct !== actPct) {
      pui.actPct = actPct;
      el.probeActFill.style.transform = `scaleX(${(actPct / 100).toFixed(2)})`;
    }
    if (pui.actTxt !== act.text) {
      pui.actTxt = act.text;
      el.probeActVal.textContent = act.text;
    }
  }

  _updateFluxInline(dt, m, f) {
    const el = this._chromeEl;
    const pui = this._probeUi;
    const legend = this.metabolism?.legend;
    if (Array.isArray(legend) && legend.length && legend !== this._fluxSource) {
      this._fluxSource = legend;
      el.fluxPips.innerHTML = legend
        .map((l) => `<span class="flux-pip is-off" style="--c:${css(l.css ?? l.color ?? '#888')}" data-tip="${tidy(l.label ?? l.key)}"></span>`)
        .join('');
      this._fluxPips = Array.from(el.fluxPips.querySelectorAll('.flux-pip'));
      this._fluxOn = this._fluxPips.map(() => false);
      this._fluxClock = this._fluxPips.map(() => 0);
    }
    for (let i = 0; i < this._fluxPips.length; i++) {
      const count = this._fluxSource[i]?.count;
      const here = typeof count !== 'number' || count > 0;
      const on = this._fluxOn[i];
      this._fluxClock[i] = here === on ? 0 : this._fluxClock[i] + dt;
      if (here !== on && (this._fluxClock[i] >= (on ? 4.0 : 0.25) || this.first || typeof count !== 'number')) {
        this._fluxOn[i] = here;
        this._fluxClock[i] = 0;
        this._fluxPips[i].classList.toggle('is-off', !here);
      }
    }

    const r = m.rates ?? {};
    const o2Txt = num(f.oxygen) === null ? '–' : `${Math.round(f.oxygen * 100)}%`;
    const atpTxt = fmt(num(r.atpPerSec));
    const glcTxt = fmt(num(r.glucosePerMin));
    if (pui.fluxO2 !== o2Txt) {
      pui.fluxO2 = o2Txt;
      el.fluxO2.textContent = o2Txt;
    }
    if (pui.fluxAtp !== atpTxt) {
      pui.fluxAtp = atpTxt;
      el.fluxAtp.textContent = atpTxt;
    }
    if (pui.fluxGlc !== glcTxt) {
      pui.fluxGlc = glcTxt;
      el.fluxGlc.textContent = glcTxt;
    }
  }

  inScene(o) {
    let p = o;
    for (; p.parent; p = p.parent) if (!p.visible) return false;
    return p.visible && p === this.scene;
  }

  facing(pos, interior) {
    if (interior) return 1;
    const hero = this.hero;
    if (!hero?.body) return 1;
    _l.copy(pos).applyMatrix4(_inv);
    const Hc = hero.H ?? 0.5;
    _n.set(_l.x, _l.y, _l.z - clamp(_l.z, -Hc, Hc));
    const r = _n.length();
    if (r > (hero.R ?? 0.5) + 0.35 || r < 0.1) return 1;
    _n.divideScalar(r).transformDirection(hero.body.matrixWorld);
    return smooth(_n.dot(_toCam), 0, 0.08);
  }

  // ----------------------------------------------------------------------------- Shot 8 wordmark plaque
  updatePlaque(camera, master) {
    const near = smooth(camera.position.distanceTo(this.plaque.position), 2.4, 6.5);
    const a = master * near * (1 - this.inspectVis) * smooth(this.plaqueFade, 0, 1);
    this.plaque.material.uniforms.uOpacity.value = a;
    this.plaque.visible = a > 0.005;
    this.clearPlaque(camera, this.plaque.visible ? a : 0);
  }

  clearPlaque(camera, amount) {
    const c = keepClear;
    c.amount.value = 0;
    if (!(amount > 0)) return;
    const p = this.plaque;
    p.updateWorldMatrix(true, false);
    const hw = PLAQUE.w / PLAQUE.ppu / 2, hh = PLAQUE.h / PLAQUE.ppu / 2;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 4; i++) {
      _a.set(i & 1 ? hw : -hw, i & 2 ? hh : -hh, 0).applyMatrix4(p.matrixWorld).project(camera);
      if (_a.z > 1) return;
      x0 = Math.min(x0, _a.x);
      x1 = Math.max(x1, _a.x);
      y0 = Math.min(y0, _a.y);
      y1 = Math.max(y1, _a.y);
    }
    c.rect.value.set(x0, y0, x1, y1);
    c.amount.value = amount;
  }

  // ----------------------------------------------------------------------------- Etched optical chrome
  _buildChrome() {
    const root = document.createElement('div');
    root.id = 'hud-chrome';
    root.className = 'is-hidden';
    this._ui.chromeHidden = true;

    const glintMarkup = Array.from({ length: GLINT_POOL_SIZE }, () => '<span class="probe-glint"></span>').join('');
    const tierMarkup = QUALITY_TIERS.map(
      (t) => `<button type="button" class="codon-tier-btn" data-tier="${t.id}">${t.label}</button>`,
    ).join('');

    root.innerHTML = `
      <div class="probe-layer">
        <div class="probe-eyepiece" data-role="probe-eyepiece">
          <i class="probe-tick t-top"></i>
          <i class="probe-tick t-bottom"></i>
          <i class="probe-tick t-left"></i>
          <i class="probe-tick t-right"></i>
          <div class="probe-top-strip">
            <span class="probe-mag">400×</span>
            <span class="probe-time">0.25×</span>
            <span class="probe-step-group">
              <button type="button" class="probe-step-btn" data-role="probe-prev" aria-label="Previous structure">‹</button>
              <button type="button" class="probe-step-btn" data-role="probe-next" aria-label="Next structure">›</button>
            </span>
            <span class="probe-sep"></span>
            <span class="probe-flux-inline">
              <span class="probe-flux-metric"><i class="probe-flux-dot" style="--gc:#72cfe3"></i><span data-role="flux-o2">100%</span><small>O₂</small></span>
              <span class="probe-flux-metric"><i class="probe-flux-dot" style="--gc:#e5ba62"></i><span data-role="flux-atp">0.0</span><small>ATP/s</small></span>
              <span class="probe-flux-metric"><i class="probe-flux-dot" style="--gc:#6ad4bc"></i><span data-role="flux-glc">0.0</span><small>Glc/m</small></span>
            </span>
            <span class="probe-sep"></span>
            <span class="probe-pips-inline" data-role="flux-pips"></span>
          </div>
        </div>

        <div class="probe-glints" data-role="probe-glints">${glintMarkup}</div>

        <div class="probe-reticle" data-role="probe-reticle" aria-hidden="true">
          <svg class="probe-reticle-svg" viewBox="0 0 38 38">
            <circle class="probe-reticle-ring" cx="19" cy="19" r="12.5"/>
            <path class="probe-reticle-ticks" d="M19 2v4.5M19 31.5v4.5M2 19h4.5M31.5 19h4.5"/>
            <circle class="probe-reticle-core" cx="19" cy="19" r="1.6"/>
          </svg>
          <div class="probe-leader">
            <span class="probe-leader-line"></span>
            <span class="probe-name" data-role="probe-name-txt"></span>
          </div>
        </div>

        <aside class="probe-lens" data-role="probe-lens" aria-live="polite">
          <div class="probe-lens-head">
            <div class="probe-lens-glyph" data-role="probe-lens-glyph"></div>
            <div class="probe-lens-titles">
              <span class="probe-lens-name" data-role="probe-lens-name"></span>
              <span class="probe-lens-cat" data-role="probe-lens-cat">Structure</span>
            </div>
            <div class="probe-lens-controls">
              <button type="button" class="probe-icon-btn" data-role="probe-info" aria-label="Details">${safeGlyph(getHudGlyph, 'info', 13) || 'i'}</button>
              <button type="button" class="probe-icon-btn is-hidden" data-role="probe-unpin" aria-label="Release">×</button>
            </div>
          </div>
          <div class="probe-activity">
            <div class="probe-act-track"><div class="probe-act-fill" data-role="probe-act-fill"></div></div>
            <span class="probe-act-val" data-role="probe-act-val">Active</span>
          </div>
          <div class="probe-formula" data-role="probe-formula"></div>
          <p class="probe-detail" data-role="probe-detail"></p>
        </aside>
      </div>

      <div class="codon-uv-whisper" data-role="uv-whisper" aria-live="polite">
        <span data-role="uv-lbl">UV</span>
        <span class="codon-uv-track"><span class="codon-uv-fill" data-role="uv-fill"></span></span>
      </div>

      <div class="codon-topbar" data-role="topbar">
        <span class="codon-top-fps ${this._showFps ? 'is-shown' : ''}" data-role="top-fps">60 fps</span>
        <div class="codon-clock-wrap">
          <button type="button" class="codon-top-btn is-live" data-role="clock-btn" aria-label="Time & Optics">
            <span class="clock-dial" data-role="clock-dial">${buildOrbitalClockSvg(10)}</span>
            <span class="clock-txt" data-role="clock-txt">10:00</span>
            <span class="clock-mode-dot"></span>
          </button>
          <div class="codon-time-pop" data-role="time-pop" role="dialog" aria-label="Time and optics">
            <div class="codon-pop-head">
              <span class="codon-time-title" data-role="time-title">10:00 · Morning</span>
              <span class="codon-clock-modes">
                <button type="button" class="codon-mode-link is-active" data-role="time-live">Live</button>
                <button type="button" class="codon-mode-link is-cycle is-hidden" data-role="time-cycle">Cycle</button>
              </span>
            </div>
            <div class="codon-time-band"></div>
            <input type="range" class="codon-time-slider" data-role="time-slider" min="0" max="24" step="0.1" value="10" aria-label="Time of day" />
            <div class="codon-time-ticks"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
            <div class="codon-time-presets">
              <button type="button" class="codon-time-preset" data-preset="6.2">${safeGlyph(getHudGlyph, 'dawn', 14)}<span>Dawn</span></button>
              <button type="button" class="codon-time-preset" data-preset="12.8">${safeGlyph(getHudGlyph, 'sun', 14)}<span>Noon</span></button>
              <button type="button" class="codon-time-preset" data-preset="18.6">${safeGlyph(getHudGlyph, 'dusk', 14)}<span>Dusk</span></button>
              <button type="button" class="codon-time-preset" data-preset="23.2">${safeGlyph(getHudGlyph, 'moon', 14)}<span>Night</span></button>
            </div>
            <div class="codon-optics-sec">
              <div class="codon-optics-head">
                <span class="codon-optics-lbl">Optics</span>
                <span class="codon-optics-fps" data-role="pop-fps">60 fps</span>
              </div>
              <div class="codon-optics-tiers" data-role="tier-list">${tierMarkup}</div>
            </div>
          </div>
        </div>
        <button type="button" class="codon-top-btn" data-role="mute-btn" aria-label="Sound">
          <span class="mute-ico" data-role="mute-ico">${safeGlyph(getHudGlyph, 'audio', 15)}</span>
        </button>
        <button type="button" class="codon-top-btn" data-role="optics-btn" aria-label="Optics">
          ${safeGlyph(getHudGlyph, 'optics', 14)}
        </button>
      </div>

      <div class="codon-dock" data-role="dock">
        <button type="button" class="codon-dock-btn" data-act="tree" data-tip="Genome · T" aria-label="Genome">
          <span class="ico">${safeGlyph(getHudGlyph, 'genome', 20)}<i class="dock-pip"></i></span>
          <span class="meta" data-role="dna-badge">35</span>
        </button>
        <button type="button" class="codon-dock-btn" data-act="codex" data-tip="Codex · J" aria-label="Field Codex">
          <span class="codex-ring-wrap">
            <svg class="codex-ring-svg" viewBox="0 0 24 24" aria-hidden="true">
              <circle class="codex-ring-bg" cx="12" cy="12" r="${CODEX_RING_R}"/>
              <circle class="codex-ring-fg" data-role="codex-ring" cx="12" cy="12" r="${CODEX_RING_R}" stroke-dasharray="${CODEX_RING_CIRC.toFixed(2)}" stroke-dashoffset="${CODEX_RING_CIRC.toFixed(2)}"/>
            </svg>
            <span class="ico">${safeGlyph(getHudGlyph, 'codex', 13)}</span>
          </span>
        </button>
        <button type="button" class="codon-dock-btn is-hidden" data-act="weapon" data-tip="Weapon · X" aria-label="Weapon">
          <span class="ico" data-role="weapon-ico">${safeGlyph(getHudGlyph, 'weapon_lyse', 20)}</span>
          <span class="cd-bar"><span class="cd-fill" data-role="weapon-cd"></span></span>
        </button>
        <button type="button" class="codon-dock-btn is-hidden" data-act="form" data-tip="Rod · 1–4" aria-label="Form">
          <span class="ico" data-role="form-ico">${safeGlyph(getFormGlyph, 'rod', 20)}</span>
        </button>
        <button type="button" class="codon-dock-btn" data-act="inspect" data-tip="Probe · Tab" aria-label="Optical Probe">
          <span class="ico">${safeGlyph(getHudGlyph, 'inspect', 20)}</span>
        </button>
      </div>

      <div class="codon-prompts">
        <button type="button" class="codon-divide-whisper" data-role="divide-pill">
          ${safeGlyph(getHudGlyph, 'divide', 15)}
          <span>U · Divide</span>
        </button>

        <div class="codon-choice-strip" data-role="choice-pill">
          <div class="codon-choice-head">
            <span>Engulfed · <strong data-role="choice-sp"></strong></span>
            <span class="codon-choice-sec" data-role="choice-sec">4.5s</span>
          </div>
          <div class="codon-choice-btns">
            <button type="button" class="codon-choice-btn" data-choice="digest">
              <span class="ch-k">1</span>
              <span class="ch-ico">${safeGlyph(getHudGlyph, 'digest', 17)}</span>
              <span>Digest</span>
            </button>
            <button type="button" class="codon-choice-btn is-hidden" data-choice="dissect">
              <span class="ch-k">2</span>
              <span class="ch-ico">${safeGlyph(getHudGlyph, 'dissect', 17)}</span>
              <span>Dissect</span>
            </button>
            <button type="button" class="codon-choice-btn is-hidden" data-choice="keep">
              <span class="ch-k">3</span>
              <span class="ch-ico">${safeGlyph(getHudGlyph, 'keep', 17)}</span>
              <span>Keep</span>
            </button>
          </div>
          <div class="codon-choice-bar"><div class="codon-choice-fill" data-role="choice-fill"></div></div>
        </div>
      </div>

      <div class="codon-autopsy" data-role="autopsy" role="dialog" aria-modal="true" aria-label="Membrane lysis">
        <div class="codon-autopsy-col">
          <div class="codon-autopsy-plate" data-role="auto-plate">${safeGlyph(getHudGlyph, 'integrity', 30)}</div>
          <h2 class="codon-autopsy-title">Membrane Lysed</h2>
          <p class="codon-autopsy-sub" data-role="auto-sub"></p>
          <span class="codon-autopsy-rule"></span>
          <button type="button" class="codon-autopsy-hint" data-autopsy="genome">
            <span class="codon-autopsy-hint-glyph" data-role="auto-hint-glyph"></span>
            <span class="codon-autopsy-hint-body">
              <strong data-role="auto-hint-name"></strong>
              <p data-role="auto-hint-reason"></p>
            </span>
          </button>
          <div class="codon-autopsy-stats" data-role="auto-stats"></div>
          <div class="codon-autopsy-actions">
            <button type="button" class="codon-autopsy-btn primary" data-autopsy="respawn">Continue · Enter</button>
            <button type="button" class="codon-autopsy-btn" data-autopsy="genome">Genome · T</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(root);
    this.chrome = root;

    const q = (sel) => root.querySelector(sel);
    this._chromeEl = {
      probeEyepiece: q('[data-role="probe-eyepiece"]'),
      probeReticle: q('[data-role="probe-reticle"]'),
      probeNameTxt: q('[data-role="probe-name-txt"]'),
      probeLens: q('[data-role="probe-lens"]'),
      probeLensGlyph: q('[data-role="probe-lens-glyph"]'),
      probeLensCat: q('[data-role="probe-lens-cat"]'),
      probeLensName: q('[data-role="probe-lens-name"]'),
      probeInfoBtn: q('[data-role="probe-info"]'),
      probeUnpin: q('[data-role="probe-unpin"]'),
      probeActFill: q('[data-role="probe-act-fill"]'),
      probeActVal: q('[data-role="probe-act-val"]'),
      probeFormula: q('[data-role="probe-formula"]'),
      probeDetail: q('[data-role="probe-detail"]'),
      fluxPips: q('[data-role="flux-pips"]'),
      fluxO2: q('[data-role="flux-o2"]'),
      fluxAtp: q('[data-role="flux-atp"]'),
      fluxGlc: q('[data-role="flux-glc"]'),

      uvWhisper: q('[data-role="uv-whisper"]'),
      uvLbl: q('[data-role="uv-lbl"]'),
      uvFill: q('[data-role="uv-fill"]'),

      topbar: q('[data-role="topbar"]'),
      topFps: q('[data-role="top-fps"]'),
      clockWrap: q('.codon-clock-wrap'),
      clockBtn: q('[data-role="clock-btn"]'),
      clockDial: q('[data-role="clock-dial"]'),
      clockTxt: q('[data-role="clock-txt"]'),
      timePop: q('[data-role="time-pop"]'),
      timeTitle: q('[data-role="time-title"]'),
      timeLive: q('[data-role="time-live"]'),
      timeCycle: q('[data-role="time-cycle"]'),
      timeSlider: q('[data-role="time-slider"]'),
      popFps: q('[data-role="pop-fps"]'),
      tierBtns: Array.from(root.querySelectorAll('[data-tier]')),
      muteBtn: q('[data-role="mute-btn"]'),
      muteIco: q('[data-role="mute-ico"]'),
      opticsBtn: q('[data-role="optics-btn"]'),

      dock: q('[data-role="dock"]'),
      btnTree: q('[data-act="tree"]'),
      dnaBadge: q('[data-role="dna-badge"]'),
      btnCodex: q('[data-act="codex"]'),
      codexRing: q('[data-role="codex-ring"]'),
      btnWeapon: q('[data-act="weapon"]'),
      weaponIco: q('[data-role="weapon-ico"]'),
      weaponCd: q('[data-role="weapon-cd"]'),
      btnForm: q('[data-act="form"]'),
      formIco: q('[data-role="form-ico"]'),
      btnInspect: q('[data-act="inspect"]'),

      dividePill: q('[data-role="divide-pill"]'),
      choicePill: q('[data-role="choice-pill"]'),
      choiceSp: q('[data-role="choice-sp"]'),
      choiceSec: q('[data-role="choice-sec"]'),
      choiceFill: q('[data-role="choice-fill"]'),
      choiceDigest: q('[data-choice="digest"]'),
      choiceDissect: q('[data-choice="dissect"]'),
      choiceKeep: q('[data-choice="keep"]'),

      autopsy: q('[data-role="autopsy"]'),
      autoPlate: q('[data-role="auto-plate"]'),
      autoSub: q('[data-role="auto-sub"]'),
      autoHintGlyph: q('[data-role="auto-hint-glyph"]'),
      autoHintName: q('[data-role="auto-hint-name"]'),
      autoHintReason: q('[data-role="auto-hint-reason"]'),
      autoStats: q('[data-role="auto-stats"]'),
      autoContinue: q('[data-autopsy="respawn"]'),
    };

    const glintEls = root.querySelectorAll('.probe-glint');
    this._glints = Array.from(glintEls, (gEl) => ({ el: gEl, x: -9999, y: -9999, op: 0, col: '' }));

    const el = this._chromeEl;
    el.timePop.inert = true;
    el.autopsy.inert = true;

    this._onChromePointerDown = (e) => {
      if (e.target !== root) e.stopPropagation();
    };
    root.addEventListener('pointerdown', this._onChromePointerDown);

    this._onDocPointerDown = (e) => {
      if (this._timeOpen && !el.clockWrap.contains(e.target) && !el.opticsBtn.contains(e.target)) {
        this._setTimeOpen(false);
      }
    };
    document.addEventListener('pointerdown', this._onDocPointerDown);

    this._onLensEnter = () => { this._pointerOverLens = true; };
    this._onLensLeave = () => { this._pointerOverLens = false; };
    el.probeLens.addEventListener('pointerenter', this._onLensEnter);
    el.probeLens.addEventListener('pointerleave', this._onLensLeave);

    const togglePopover = () => {
      this._setTimeOpen(!this._timeOpen);
    };

    this._onChromeClick = (e) => {
      const target = e.target.closest('button');
      if (!target) return;
      // Release focus so background HUD buttons never hijack Enter inside Genome/Codex modals
      target.blur?.();
      const role = target.dataset.role;
      if (role === 'probe-info') {
        this._lensExpanded = !this._lensExpanded;
        if (this._lensExpanded && !this._pinnedAnchor && this._activeAnchor) {
          this._pinnedAnchor = this._activeAnchor;
        }
        return;
      }
      if (role === 'probe-unpin') {
        this._pinnedAnchor = null;
        this._lensExpanded = false;
        return;
      }
      if (role === 'probe-prev') {
        this._stepProbeFocus(-1);
        return;
      }
      if (role === 'probe-next') {
        this._stepProbeFocus(1);
        return;
      }
      if (role === 'clock-btn' || role === 'optics-btn') {
        togglePopover();
        return;
      }
      if (role === 'time-live') {
        this.callbacks.onSetLiveClock?.(true);
        return;
      }
      if (role === 'time-cycle') {
        if (typeof this.callbacks.onSetDropCycle === 'function') {
          this.callbacks.onSetDropCycle(true);
        } else {
          this.callbacks.onSetTimeScale?.(80);
        }
        return;
      }
      if (target.dataset.preset !== undefined) {
        const h = parseFloat(target.dataset.preset);
        if (Number.isFinite(h)) this.callbacks.onSetHour?.(h);
        return;
      }
      if (target.dataset.tier !== undefined) {
        const tid = target.dataset.tier;
        if (typeof this.callbacks.onSetQualityTier === 'function') {
          this.callbacks.onSetQualityTier(tid === 'auto' ? null : tid);
        } else {
          this.callbacks.onCycleQuality?.();
        }
        return;
      }
      if (role === 'mute-btn') {
        this.callbacks.onToggleMute?.();
        return;
      }
      if (role === 'divide-pill') {
        this.callbacks.onTriggerDivide?.();
        return;
      }
      if (target.dataset.choice) {
        this.callbacks.onChooseEngulf?.(target.dataset.choice);
        return;
      }
      if (target.dataset.autopsy === 'respawn') {
        this.callbacks.onRespawn?.();
        return;
      }
      if (target.dataset.autopsy === 'genome') {
        this.callbacks.onOpenTree?.(this._autopsyHintNodeId || null);
        return;
      }
      const act = target.dataset.act;
      if (act === 'tree') this.callbacks.onOpenTree?.();
      else if (act === 'codex') this.callbacks.onOpenCodex?.();
      else if (act === 'weapon') this.callbacks.onTriggerWeapon?.();
      else if (act === 'form') this.callbacks.onCycleForm?.();
      else if (act === 'inspect') this.callbacks.onToggleInspect?.();
    };
    root.addEventListener('click', this._onChromeClick);

    this._onSliderStart = () => { this._sliderDragging = true; };
    this._onSliderEnd = () => { this._sliderDragging = false; };
    this._onSliderInput = () => {
      const h = parseFloat(el.timeSlider.value);
      if (Number.isFinite(h)) this.callbacks.onSetHour?.(h);
    };
    el.timeSlider.addEventListener('pointerdown', this._onSliderStart);
    el.timeSlider.addEventListener('pointerup', this._onSliderEnd);
    el.timeSlider.addEventListener('change', this._onSliderEnd);
    el.timeSlider.addEventListener('input', this._onSliderInput);
  }

  _syncChromeVisibility(visible) {
    if (!this.chrome) return;
    const hide = !visible;
    if (this._ui.chromeHidden !== hide) {
      this._ui.chromeHidden = hide;
      this.chrome.classList.toggle('is-hidden', hide);
    }
  }

  _canAffordEvolution(evolution) {
    if (!evolution?.state) return false;
    const st = evolution.state;
    if (st.canDivide) return true;
    const key = `${st.dna}|${st.unlockedCount}|${st.observed?.size ?? 0}`;
    if (key === this._affordCacheKey) return this._affordCacheVal;
    this._affordCacheKey = key;
    let afford = false;
    if (typeof evolution.getNodesBySubdomain === 'function' && typeof evolution.canUnlock === 'function') {
      for (let s = 0; s < SUBDOMAIN_IDS.length && !afford; s++) {
        const list = evolution.getNodesBySubdomain(SUBDOMAIN_IDS[s]);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          if (evolution.canUnlock(list[i].id)) {
            afford = true;
            break;
          }
        }
      }
    }
    this._affordCacheVal = afford;
    return afford;
  }

  _updateChrome(dt, player, extra, master) {
    if (!this.chrome || !this._chromeEl) return;
    const vis = Boolean(extra) && master > 0.04 && this.masterGoal > 0;
    this._syncChromeVisibility(vis);
    if (!vis) return;

    const el = this._chromeEl;
    const ui = this._ui;
    const dayNight = extra.dayNight;
    const dayState = extra.dayState ?? dayNight?.state ?? dayNight?.getState?.() ?? null;
    const evolution = extra.evolution;
    const evoState = evolution?.state ?? null;
    const combat = extra.combat;
    const cState = combat?.state ?? null;
    const discovery = extra.discovery;
    const perf = extra.perf;
    const audio = extra.audio;

    // 1. Top-right Frameless Clock + Time & Optics Popover
    const hasCycleCb = typeof this.callbacks.onSetDropCycle === 'function' || typeof this.callbacks.onSetTimeScale === 'function';
    if (ui.cycleAvailable !== hasCycleCb) {
      ui.cycleAvailable = hasCycleCb;
      el.timeCycle.classList.toggle('is-hidden', !hasCycleCb);
    }

    if (dayState) {
      const hourVal = Number(dayState.hour) || 10;
      const timeStr = typeof dayNight?.getTimeString === 'function'
        ? dayNight.getTimeString()
        : `${String(Math.floor(hourVal)).padStart(2, '0')}:00`;
      const fullLabel = typeof dayNight?.getClockLabel === 'function'
        ? dayNight.getClockLabel()
        : `${timeStr} · ${dayState.phase || 'Day'}`;
      if (ui.timeStr !== timeStr) {
        ui.timeStr = timeStr;
        el.clockTxt.textContent = timeStr;
      }
      if (ui.clockLabel !== fullLabel) {
        ui.clockLabel = fullLabel;
        el.timeTitle.textContent = fullLabel;
      }
      const dialQ = Math.round(hourVal * 5);
      if (ui.dialQ !== dialQ) {
        ui.dialQ = dialQ;
        el.clockDial.innerHTML = buildOrbitalClockSvg(hourVal);
      }
      const live = Boolean(dayState.liveClock);
      const isCycle = !live && (Number(dayState.timeScale) || 0) > 1;
      const modeKey = live ? 'live' : isCycle ? 'cycle' : 'pinned';
      if (ui.clockMode !== modeKey) {
        ui.clockMode = modeKey;
        el.clockBtn.classList.toggle('is-live', live);
        el.clockBtn.classList.toggle('is-cycle', isCycle);
        el.clockBtn.classList.toggle('is-pinned', !live && !isCycle);
        el.timeLive.classList.toggle('is-active', live);
        el.timeCycle.classList.toggle('is-active', isCycle);
      }
      if (this._timeOpen && !this._sliderDragging) {
        const roundedHour = (Math.round(hourVal * 10) / 10).toFixed(1);
        if (ui.sliderVal !== roundedHour) {
          ui.sliderVal = roundedHour;
          el.timeSlider.value = roundedHour;
        }
      }
    }

    // 2. Optics Quality & Optional FPS (never shown in default cinema viewport!)
    if (perf) {
      const activeTier = perf.manualTier ? normalizeTierId(perf.manualTier) : 'auto';
      if (ui.perfTier !== activeTier) {
        ui.perfTier = activeTier;
        for (let i = 0; i < el.tierBtns.length; i++) {
          el.tierBtns[i].classList.toggle('is-active', el.tierBtns[i].dataset.tier === activeTier);
        }
      }
      const fpsNum = Math.max(0, Math.round(perf.fps || 0));
      const fpsTxt = `${fpsNum} fps`;
      if (ui.perfFps !== fpsTxt) {
        ui.perfFps = fpsTxt;
        if (this._showFps) el.topFps.textContent = fpsTxt;
        if (this._timeOpen) el.popFps.textContent = fpsTxt;
      } else if (this._timeOpen && el.popFps.textContent !== fpsTxt) {
        el.popFps.textContent = fpsTxt;
      }
    }

    // 3. Top-right Audio toggle
    if (audio) {
      const muted = Boolean(audio.muted);
      if (ui.muted !== muted) {
        ui.muted = muted;
        el.muteBtn.classList.toggle('is-muted', muted);
        el.muteIco.innerHTML = safeGlyph(getHudGlyph, muted ? 'mute' : 'audio', 15);
      }
    }

    // 4. Bottom-left Frameless Optical Rail
    const dockAwake = this._dockWakeTimer > 0;
    if (ui.dockAwake !== dockAwake) {
      ui.dockAwake = dockAwake;
      el.dock.classList.toggle('is-awake', dockAwake);
    }

    if (evoState) {
      const dnaNum = Math.round(evoState.dna);
      const dnaTxt = String(dnaNum);
      const dnaZero = dnaNum <= 0;
      if (ui.dnaTxt !== dnaTxt) {
        if (ui.dnaTxt !== '') this.wakeDock(1.6);
        ui.dnaTxt = dnaTxt;
        el.dnaBadge.textContent = dnaTxt;
        el.btnTree.dataset.tip = `Genome · T`;
      }
      if (ui.dnaZero !== dnaZero) {
        ui.dnaZero = dnaZero;
        el.dnaBadge.classList.toggle('is-zero', dnaZero);
      }
      const canGlow = this._canAffordEvolution(evolution);
      if (ui.treeGlow !== canGlow) {
        ui.treeGlow = canGlow;
        el.btnTree.classList.toggle('is-glow', canGlow);
      }
    }

    if (discovery) {
      this._codexStatsTimer -= dt;
      if (!this._codexStats || this._codexStatsTimer <= 0) {
        this._codexStatsTimer = 0.25;
        this._codexStats = discovery.getStats?.() ?? null;
      }
      if (this._codexStats) {
        const scanned = this._codexStats.scanned || 0;
        const total = Math.max(1, this._codexStats.total || 23);
        const codexTxt = `${scanned}/${total}`;
        if (ui.codexTxt !== codexTxt) {
          if (ui.codexTxt !== '') this.wakeDock(1.6);
          ui.codexTxt = codexTxt;
          el.btnCodex.dataset.tip = `Codex ${codexTxt} · J`;
          const offset = CODEX_RING_CIRC * (1 - clamp(scanned / total, 0, 1));
          el.codexRing.style.strokeDashoffset = offset.toFixed(2);
        }
      }
    }

    // Weapon icon: show ONLY when a weapon is unlocked or actively cooling
    if (cState) {
      const wId = cState.weaponId || 'osmotic_pulse';
      const wName = cState.weaponName || 'Enzyme Pulse';
      const hasUnlockedWeapon = Boolean(evoState?.equippedWeapon) || wId !== 'osmotic_pulse';
      const cdMax = Math.max(cState.weaponMaxCooldown || 1, 0.05);
      const cdFrac = clamp((cState.weaponCooldown || 0) / cdMax, 0, 1);
      const cooling = cdFrac > 0.01;
      const showWeapon = hasUnlockedWeapon || cooling;

      if (ui.weaponVis !== showWeapon) {
        ui.weaponVis = showWeapon;
        el.btnWeapon.classList.toggle('is-hidden', !showWeapon);
      }
      if (showWeapon && ui.weaponKey !== `${wId}|${wName}`) {
        ui.weaponKey = `${wId}|${wName}`;
        el.btnWeapon.dataset.tip = `${wName} · X`;
        el.weaponIco.innerHTML = wId === 'osmotic_pulse'
          ? safeGlyph(getHudGlyph, 'weapon_lyse', 20)
          : safeGlyph(getNodeGlyph, wId, 20);
      }
      if (ui.cooling !== cooling) {
        ui.cooling = cooling;
        el.btnWeapon.classList.toggle('is-cooling', cooling);
      }
      const cdPct = Math.round(cdFrac * 100);
      if (ui.cdPct !== cdPct) {
        ui.cdPct = cdPct;
        el.weaponCd.style.transform = `scaleX(${(cdPct / 100).toFixed(2)})`;
      }
    }

    // Form icon: show ONLY once Morphological Forms is unlocked
    if (evolution && evoState) {
      const formUnlocked = Boolean(evolution.isUnlocked?.('shape_program'));
      if (ui.formUnlocked !== formUnlocked) {
        ui.formUnlocked = formUnlocked;
        el.btnForm.classList.toggle('is-hidden', !formUnlocked);
      }
      if (formUnlocked) {
        const wallLocked = Boolean(evoState.wallActive);
        const fId = wallLocked ? 'rod' : (evoState.form || 'rod');
        const fKey = `${fId}|${wallLocked ? 1 : 0}`;
        if (ui.formKey !== fKey) {
          if (ui.formKey !== '') this.wakeDock(1.4);
          ui.formKey = fKey;
          el.formIco.innerHTML = safeGlyph(getFormGlyph, fId, 20);
          el.btnForm.dataset.tip = wallLocked ? 'Wall active' : `${FORM_LABELS[fId] || 'Rod'} · 1–4`;
        }
        if (ui.formDisabled !== wallLocked) {
          ui.formDisabled = wallLocked;
          el.btnForm.classList.toggle('is-disabled', wallLocked);
        }
      }
    }

    const inspectOn = Boolean(player?.inspect);
    if (ui.inspectOn !== inspectOn) {
      ui.inspectOn = inspectOn;
      el.btnInspect.classList.toggle('is-active', inspectOn);
      el.btnInspect.dataset.tip = inspectOn ? 'Exit · Tab' : 'Probe · Tab';
    }

    // 5. Contextual UV / Shade Whisper (strictly gated on live midday sun & zero Inspect overlap!)
    if (cState) {
      const dead = Boolean(cState.dead);
      const liveUv = Number(dayState?.uv ?? 0);
      const liveNight = Number(dayState?.night ?? 0);
      const uvStress = clamp(cState.uvStress || 0, 0, 1);
      const showUv = !dead && !inspectOn && liveUv > 0.18 && liveNight < 0.35 && uvStress > 0.12 && !cState.inShade;
      const showShade = !dead && !inspectOn && liveUv > 0.35 && liveNight < 0.35 && Boolean(cState.inShade);
      const showUvWhisper = showUv || showShade;

      if (ui.uvVis !== showUvWhisper || ui.uvShade !== showShade) {
        ui.uvVis = showUvWhisper;
        ui.uvShade = showShade;
        el.uvWhisper.classList.toggle('is-vis', showUvWhisper);
        el.uvWhisper.classList.toggle('is-shade', showShade);
        if (showShade) el.uvLbl.textContent = 'Shade';
        else if (showUv) el.uvLbl.textContent = 'UV';
      }
      if (showUv) {
        const uvPct = Math.round(uvStress * 100);
        if (ui.uvPct !== uvPct) {
          ui.uvPct = uvPct;
          el.uvFill.style.transform = `scaleX(${(uvPct / 100).toFixed(2)})`;
        }
      }

      // 6. Division Whisper (frameless breathing hairline beneath caliper)
      const showDivide = Boolean(evoState?.canDivide) && !dead && !inspectOn;
      if (ui.showDivide !== showDivide) {
        ui.showDivide = showDivide;
        el.dividePill.classList.toggle('is-vis', showDivide);
      }

      // 7. Post-Engulf Hairline Triptych (omit unavailable choices; suppress on early autoDigest)
      const cp = !dead ? cState.choicePending : null;
      const showChoice = Boolean(cp && !cp.autoDigest && cState.choiceModalActive !== false);
      if (ui.showChoice !== showChoice) {
        ui.showChoice = showChoice;
        el.choicePill.classList.toggle('is-vis', showChoice);
      }
      if (cp) {
        const spName = cp.species?.name || 'Organism';
        if (ui.choiceSp !== spName) {
          ui.choiceSp = spName;
          el.choiceSp.textContent = spName;
        }
        const canDissect = Boolean(cp.canDissect);
        if (ui.canDissect !== canDissect) {
          ui.canDissect = canDissect;
          el.choiceDissect.classList.toggle('is-hidden', !canDissect);
        }
        const canKeep = Boolean(cp.canKeep);
        if (ui.canKeep !== canKeep) {
          ui.canKeep = canKeep;
          el.choiceKeep.classList.toggle('is-hidden', !canKeep);
        }
        const secTxt = `${Math.max(0, cp.timer || 0).toFixed(1)}s`;
        if (ui.choiceSec !== secTxt) {
          ui.choiceSec = secTxt;
          el.choiceSec.textContent = secTxt;
        }
        const fracPct = Math.round(clamp((cp.timer || 0) / Math.max(cp.maxTimer || 4.5, 0.1), 0, 1) * 100);
        if (ui.choicePct !== fracPct) {
          ui.choicePct = fracPct;
          el.choiceFill.style.transform = `scaleX(${(fracPct / 100).toFixed(2)})`;
        }
      }

      // 8. Arthouse Obsidian Lysis Autopsy Veil
      if (ui.dead !== dead) {
        ui.dead = dead;
        el.autopsy.classList.toggle('is-vis', dead);
        el.autopsy.inert = !dead;
        if (dead) {
          this.closePopovers();
          const gen = evoState?.generation ?? 1;
          const cause = cState.causeOfDeath || 'Membrane ruptured';
          el.autoSub.textContent = `Gen ${gen} · ${cause}`;

          const hint = cState.counterHint || {};
          this._autopsyHintNodeId = hint.nodeId || null;
          el.autoHintName.textContent = hint.nodeName || 'Hopanoid Stiffener';
          el.autoHintReason.textContent = hint.reason || 'Reinforce membrane armour before re-engaging.';
          el.autoHintGlyph.innerHTML = safeGlyph(getNodeGlyph, hint.nodeId || 'hopanoid_stiffener', 30);

          const specId = AUTOPSY_SPECIMEN_BY_HINT[hint.nodeId] || null;
          const specEntry = specId ? discovery?.getEntry?.(specId) : null;
          const safeThumb =
            typeof specEntry?.thumbnail === 'string' &&
            /^(data:image\/|https?:\/\/|\/)/i.test(specEntry.thumbnail)
              ? specEntry.thumbnail
              : '';
          if (safeThumb) {
            el.autoPlate.innerHTML = `<img alt="${escAttr(specEntry.name || 'Specimen')}" src="${escAttr(safeThumb)}" />`;
          } else {
            el.autoPlate.innerHTML = safeGlyph(getHudGlyph, 'integrity', 30);
          }

          const dStats = discovery?.getStats?.();
          const codexCount = dStats ? `${dStats.scanned}/${dStats.total}` : '0/23';
          el.autoStats.textContent = `${cState.kills || 0} lysed · ${cState.engulfedOrganisms || 0} engulfed · ${codexCount} codex · ${Math.round(cState.ednaCollected || 0)} eDNA`;
          el.autoContinue?.focus?.({ preventScroll: true });
        } else {
          el.autoContinue?.blur?.();
        }
      }
    }
  }

  dispose() {
    if (typeof removeEventListener === 'function') {
      removeEventListener('pointermove', this.onPointer);
      removeEventListener('pointerdown', this._onWinPointerDown);
      removeEventListener('pointerup', this._onWinPointerUp);
      removeEventListener('keydown', this._onProbeKeyDown);
    }
    if (typeof document !== 'undefined') {
      document.fonts?.removeEventListener?.('loadingdone', this.onFonts);
      if (this._onDocPointerDown) document.removeEventListener('pointerdown', this._onDocPointerDown);
    }
    if (this.chrome) {
      if (this._onChromePointerDown) this.chrome.removeEventListener('pointerdown', this._onChromePointerDown);
      if (this._onChromeClick) this.chrome.removeEventListener('click', this._onChromeClick);
      const lensEl = this._chromeEl?.probeLens;
      if (lensEl) {
        lensEl.removeEventListener('pointerenter', this._onLensEnter);
        lensEl.removeEventListener('pointerleave', this._onLensLeave);
      }
      const sl = this._chromeEl?.timeSlider;
      if (sl) {
        sl.removeEventListener('pointerdown', this._onSliderStart);
        sl.removeEventListener('pointerup', this._onSliderEnd);
        sl.removeEventListener('change', this._onSliderEnd);
        sl.removeEventListener('input', this._onSliderInput);
      }
      this.chrome.remove();
      this.chrome = null;
      this._chromeEl = null;
    }
    for (const root of [this.ring, this.tagRoot]) {
      root.traverse((o) => o.isCSS2DObject && o.element.remove());
      root.removeFromParent();
    }
    this.plaque.removeFromParent();
    keepClear.amount.value = 0;
    for (const m of [this.atpArc, this.pmfArc, this.integrityArc, this.bar]) m.material.dispose();
    this.plaque.material.uniforms.map.value.dispose();
    this.plaque.material.dispose();
    this.plaque.geometry.dispose();
    this._glints.length = 0;
    this._probeItems.length = 0;
    this._hoveredAnchor = null;
    this._pinnedAnchor = null;
    this._activeAnchor = null;
  }
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _f = new THREE.Vector3();
const _l = new THREE.Vector3();
const _n = new THREE.Vector3();
const _s = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _inv = new THREE.Matrix4();
const _ends = new Float64Array(4);
const _actBuf = { frac: 0.5, text: 'Active' };
