import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { BRAND, ORGANELLE, METABOLITE } from './palette.js';
import { LOOK, sceneColor } from './lens.js';
import { keepClear } from './water.js';
import { getOrganelleGlyph, getHudGlyph, getFormGlyph, getNodeGlyph } from './ui-glyphs.js';

// Codon's optical instrument HUD & Optical Focal Probe.
// Around the cell: two crisp SDF arcs for energy (ATP on the left, Δp on the right), a true 1 µm
// scale bar at the cell's depth, and a concise physiological alert only when stressed.
// Close-up & Inspect (Tab) use an intelligent single-target Optical Focal Probe: zero simultaneous
// textbook callout pins — moving the pointer illuminates subtle focal glints within a cursor
// optical torch and locks a hairline autofocus reticle onto ONE organelle at a time, paired with a
// compact dark-glass Optical Specimen Lens showing a biological SVG illustration, live activity,
// and visual stoichiometry.

const RING = 1.3; // µm from the cell's centre to the arcs (the cell is 2 µm long)
const RING_MIN_PX = 140; // ...but never tighter than this on screen
const CLEAR_PX = 22; // and always this far outside the cell's outline
const SPAN = 1.9; // radians of circle each arc covers
const REACH = Math.sin(SPAN / 2); // how far up and down an arc reaches, as a fraction of its radius
const INSPECT_DISTANCE = 3.6; // µm from the camera to the cell while inspecting
const PROBE_AUTO_ZOOM_DEPTH = 4.2; // µm: silently arms Optical Focal Probe when user zooms in close
const PROBE_TORCH_PX = 140; // px radius around cursor where subtle ambient focal glints glimmer
const PROBE_CAPTURE_PX = 56; // px magnetic focus capture radius
const PROBE_HYSTERESIS_PX = 12; // px extra hold radius on currently focused organelle
const GLINT_POOL_SIZE = 12;
const CODEX_RING_R = 11.5;
const CODEX_RING_CIRC = 2 * Math.PI * CODEX_RING_R;
const FONT = '"Avenir Next", "Futura", "Century Gothic", "Helvetica Neue", Inter, "DejaVu Sans", sans-serif';

// Priority order for keyboard stepping ([ / ]) and tie-breaking when two anchors overlap.
const PRIORITY = [
  'atpSynthase', 'nucleoid', 'envelope', 'motor', 'complexI', 'oxidase', 'glycolysis', 'tca',
  'polysome', 'pts', 'pdh', 'protons', 'receptors', 'plasmid', 'glycogen', 'polyP', 'flagellum',
  'vesicle', 'endosymbionts', 'thylakoids', 'carboxysomes', 'spear', 'pili', 'gasVesicles',
  'magnetosomes', 'protein', 'glycogenFood', 'glucose',
];

// Display colours calibrated for rich wet-mount optical water by day and dark-field water by night.
const HEX = {
  atp: [0x4be0be, 0xa8fff0],
  pmf: [0xc298ff, 0xeadcff],
  warn: [0xff7a5e, 0xffd2be],
  bar: 0xcceee9,
  paper: 0x071722,
};

const HEX_NIGHT = {
  atp: [0x5ce6c8, 0xb8fff4],
  pmf: [0xcba6ff, 0xf2e6ff],
  warn: [0xff7e6b, 0xffd4c8],
  bar: 0xcba6ff,
  paper: 0x040d16,
};

const FORM_LABELS = {
  rod: 'Rod',
  sphere: 'Sphere',
  sheet: 'Sheet',
  tendril: 'Tendril',
};

const SUBDOMAIN_IDS = ['movement', 'membrane', 'organelles', 'weapons', 'senses', 'defence'];

// Visual-first organelle optical metadata (biological hue, stoichiometry pips, concise 1-line brief,
// and live 3D highlight site linkage).
const ORGANELLE_META = {
  envelope: {
    color: ORGANELLE.innerMembrane ?? 0x4ba89b,
    cat: 'Membrane',
    formula: 'Lipid bilayer · periplasm',
    brief: 'Fluid double membrane without a rigid wall',
  },
  nucleoid: {
    color: ORGANELLE.dna ?? 0xd99b38,
    cat: 'Genome',
    formula: '4.6 Mbp ○ circular DNA',
    brief: 'Supercoiled chromosome encoding active traits',
  },
  plasmid: {
    color: ORGANELLE.plasmid ?? 0xd96882,
    cat: 'Genome',
    formula: 'Mobile ○ DNA ring',
    brief: 'Compact auxiliary ring shareable across cells',
  },
  polysome: {
    color: ORGANELLE.ribosome ?? 0x8768c9,
    cat: 'Translation',
    formula: '<i class="p" style="--c:#f5b800"></i>ATP + aa → Protein',
    brief: 'Ribosome convoy translating a single mRNA',
    siteKey: 'ribosomes',
  },
  receptors: {
    color: ORGANELLE.receptor ?? 0x22b8d6,
    cat: 'Sensory',
    formula: 'Chemotaxis · O₂ / Glc',
    brief: 'Polar hexagonal lattice tasting local plumes',
    siteKey: 'receptors',
  },
  glycogen: {
    color: ORGANELLE.glycogen ?? 0xe6c873,
    cat: 'Reserve',
    formula: '<i class="p" style="--c:#f2c230"></i>Glucose polymer',
    brief: 'Stored sugar rosettes for lean stretches',
  },
  polyP: {
    color: ORGANELLE.polyphosphate ?? 0x7a62bd,
    cat: 'Reserve',
    formula: '<i class="p" style="--c:#7a62bd"></i>PO₄ⁿ energy bank',
    brief: 'High-energy polyphosphate reserve granule',
  },
  atpSynthase: {
    color: ORGANELLE.atpSynthase ?? 0xa152b8,
    cat: 'Bioenergetics',
    formula: '<i class="p" style="--c:#14b8d8"></i>10 H⁺ ↻ → <i class="p" style="--c:#f5b800"></i>3 ATP',
    brief: 'Rotary turbine spun by periplasmic protons',
    siteKey: 'atpSynthase',
  },
  glycolysis: {
    color: METABOLITE.g6p ?? 0xf0a92a,
    cat: 'Metabolism',
    formula: '<i class="p" style="--c:#f2c230"></i>Glc → 2 Pyr + <i class="p" style="--c:#f5b800"></i>2 ATP',
    brief: 'Nine-enzyme cytosolic sugar-splitting cascade',
  },
  tca: {
    color: METABOLITE.tca ?? 0xd8327a,
    cat: 'Metabolism',
    formula: 'Ac-CoA ↻ → <i class="p" style="--c:#2f7cf0"></i>3 NADH + <i class="p" style="--c:#f5b800"></i>ATP',
    brief: 'Cyclic oxidation loop feeding electron chain',
  },
  motor: {
    color: ORGANELLE.motor ?? 0x1fb595,
    cat: 'Motility',
    formula: '<i class="p" style="--c:#14b8d8"></i>H⁺ flux → torque ↻',
    brief: 'Proton-driven stator turning rear flagellum',
    siteKey: 'motors',
  },
  flagellum: {
    color: ORGANELLE.flagellum ?? 0xc2dfd8,
    cat: 'Motility',
    formula: '20 nm helical whip',
    brief: 'Spinning flagellin filament bundling for run',
  },
  pts: {
    color: ORGANELLE.pts ?? 0x5eb349,
    cat: 'Transport',
    formula: '<i class="p" style="--c:#f2c230"></i>Glc + PEP → G6P',
    brief: 'Sugar gate phosphorylating glucose on entry',
    siteKey: 'pts',
  },
  pdh: {
    color: METABOLITE.acetylCoA ?? 0xe2452f,
    cat: 'Metabolism',
    formula: 'Pyr → Ac-CoA + <i class="p" style="--c:#2f7cf0"></i>NADH',
    brief: 'Gateway complex linking glycolysis to TCA',
  },
  complexI: {
    color: ORGANELLE.complexI ?? 0xf0644f,
    cat: 'Respiration',
    formula: '<i class="p" style="--c:#2f7cf0"></i>NADH → <i class="p" style="--c:#7a52f0"></i>QH₂ + <i class="p" style="--c:#14b8d8"></i>4 H⁺',
    brief: 'Primary electron pump charging periplasm',
    siteKey: 'complexI',
  },
  oxidase: {
    color: ORGANELLE.bo3 ?? 0xd9325f,
    cat: 'Respiration',
    formula: '<i class="p" style="--c:#7a52f0"></i>QH₂ + <i class="p" style="--c:#5aa8f0"></i>½ O₂ → <i class="p" style="--c:#14b8d8"></i>4 H⁺',
    brief: 'Terminal oxygen complex sustaining Δp',
    siteKey: 'bo3',
  },
  protons: {
    color: METABOLITE.proton ?? 0x14b8d8,
    cat: 'Bioenergetics',
    formula: 'Δp · periplasmic H⁺',
    brief: 'Proton gradient driving rotors and motors',
  },
  vesicle: {
    color: ORGANELLE.vesicle ?? 0xf59ac4,
    cat: 'Endocytosis',
    formula: 'Digestive membrane sac',
    brief: 'Engulfed pocket releasing fresh monomers',
  },
  glucose: {
    color: METABOLITE.glucose ?? 0xf2c230,
    cat: 'Nutrient',
    formula: '<i class="p" style="--c:#f2c230"></i>Dissolved sugar',
    brief: 'Free glucose plume entering via PTS gates',
  },
  protein: {
    color: METABOLITE.protein ?? 0xec7fb0,
    cat: 'Nutrient',
    formula: 'R · engulf → <i class="p" style="--c:#2fbf5a"></i>Amino acids',
    brief: 'Peptide floc ready for membrane engulfment',
  },
  glycogenFood: {
    color: METABOLITE.glycogenFood ?? 0xf5d77a,
    cat: 'Nutrient',
    formula: 'R · engulf → <i class="p" style="--c:#f2c230"></i>Glucose',
    brief: 'Nutrient starch clump yielding sugar burst',
  },
  spear: {
    color: 0x36e6b4,
    cat: 'Weapon',
    formula: 'Contractile needle · X',
    brief: 'Spring-loaded polar spear puncturing rivals',
  },
  pili: {
    color: 0xaef6ec,
    cat: 'Motility',
    formula: '~110 pN grapple · G',
    brief: 'Retractile filaments hooking fibres or prey',
  },
  thylakoids: {
    color: 0x26dc88,
    cat: 'Phototrophy',
    formula: 'Light → <i class="p" style="--c:#14b8d8"></i>H⁺ + <i class="p" style="--c:#5aa8f0"></i>O₂',
    brief: 'Chlorophyll stacks harvesting daytime photons',
  },
  carboxysomes: {
    color: 0x52e6c8,
    cat: 'Autotrophy',
    formula: 'CO₂ + Light → <i class="p" style="--c:#f2c230"></i>Glc',
    brief: 'Icosahedral shells fixing carbon into sugar',
  },
  magnetosomes: {
    color: 0x7ca2d4,
    cat: 'Navigation',
    formula: 'Fe₃O₄ compass chain',
    brief: 'Iron-oxide beads sensing vertical orientation',
  },
  gasVesicles: {
    color: 0xdff8ff,
    cat: 'Buoyancy',
    formula: 'Space / C · trim lift',
    brief: 'Pearly gas spindles controlling vertical depth',
  },
  endosymbionts: {
    color: 0x36f296,
    cat: 'Symbiosis',
    formula: 'Light → <i class="p" style="--c:#14b8d8"></i>H⁺ + <i class="p" style="--c:#f2c230"></i>Glc',
    brief: 'Captive phototroph powering host cytoplasm',
  },
};

const AUTOPSY_SPECIMEN_BY_HINT = {
  tailocin_dart: 'bdellovibrio',
  capsule_cloak: 'tetrahymena',
  kink_swimming: 'amoeba',
  crispr_memory: 'lytic_phage',
  carotenoid_shield: 'solar_uv_focus',
};

const ease = (dt, tau) => 1 - Math.exp(-dt / tau);
const smooth = THREE.MathUtils.smoothstep;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const css = (c) => (typeof c === 'string' ? c : `#${(c >>> 0).toString(16).padStart(6, '0')}`);
const num = (x) => (Number.isFinite(x) ? x : null);
const fmt = (x) => (x === null ? '–' : x < 10 ? x.toFixed(1) : Math.round(x).toLocaleString('en'));
const MINUS = '−';
const SUB = { 2: '₂', 3: '₃' };
const tidy = (s) =>
  typeof s === 'string'
    ? s.replace(/H\+/g, 'H⁺').replace(/\bH2O\b/g, 'H₂O').replace(/\b(CO|O|QH|NH|bo)([23])\b/g, (_, a, d) => a + SUB[d])
    : '';

function div(cls, html = '') {
  const e = document.createElement('div');
  e.className = cls;
  e.innerHTML = html;
  return e;
}

function safeGlyph(fn, ...args) {
  try {
    return typeof fn === 'function' ? fn(...args) : '';
  } catch {
    return '';
  }
}

// 24h orbital sun/moon arc SVG for the top-right clock dial.
function buildOrbitalClockSvg(hour) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  const isDay = h >= 6 && h <= 18;
  const phase = isDay
    ? ((h - 6) / 12) * Math.PI
    : (((h >= 18 ? h - 18 : h + 6) / 12) * Math.PI);
  const cx = (12 - Math.cos(phase) * 7.2).toFixed(1);
  const cy = (15 - Math.sin(phase) * 7.6).toFixed(1);
  const orb = isDay
    ? `<circle cx="${cx}" cy="${cy}" r="3.4" fill="#f5c65c" opacity="0.28"/><circle cx="${cx}" cy="${cy}" r="2.2" fill="#ffe296"/>`
    : `<circle cx="${cx}" cy="${cy}" r="3.2" fill="#b78bfa" opacity="0.26"/><path d="M${(+cx + 1.1).toFixed(1)} ${(+cy - 1.7).toFixed(1)}a2.1 2.1 0 1 0 1.4 3.4 1.65 1.65 0 0 1-1.4-3.4z" fill="#e5dcff"/>`;
  return `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4.2 15 A7.8 7.8 0 0 1 19.8 15" fill="none" stroke="rgba(138,224,216,0.34)" stroke-width="1.2" stroke-dasharray="2 2"/>
    <line x1="3.5" y1="15.4" x2="20.5" y2="15.4" stroke="rgba(138,224,216,0.45)" stroke-width="1"/>
    ${orb}
  </svg>`;
}

// The arcs' directions from the cell's centre (ATP's, then Δp's), sampled to keep them off the cell.
const ARC_DIRS = new Float32Array(28);
for (let i = 0; i < 14; i++) {
  const a = (i < 7 ? Math.PI : 0) + ((i % 7) / 6 - 0.5) * SPAN;
  ARC_DIRS[2 * i] = Math.cos(a);
  ARC_DIRS[2 * i + 1] = Math.sin(a);
}

function exitDistance(dx, dy, ax, ay, bx, by, r) {
  let t = 0;
  let p = dx * ax + dy * ay;
  let q = p * p - (ax * ax + ay * ay) + r * r;
  if (q >= 0) t = Math.max(t, p + Math.sqrt(q));
  p = dx * bx + dy * by;
  q = p * p - (bx * bx + by * by) + r * r;
  if (q >= 0) t = Math.max(t, p + Math.sqrt(q));
  let ux = bx - ax, uy = by - ay;
  const L = Math.hypot(ux, uy);
  if (L > 1e-6) {
    ux /= L;
    uy /= L;
    const u0 = -(ax * ux + ay * uy), v0 = ax * uy - ay * ux;
    const du = dx * ux + dy * uy, dv = dy * ux - dx * uy;
    const tu = du > 1e-9 ? (L - u0) / du : du < -1e-9 ? -u0 / du : Infinity;
    const tv = dv > 1e-9 ? (r - v0) / dv : dv < -1e-9 ? (-r - v0) / dv : Infinity;
    if (u0 >= 0 && u0 <= L && Math.abs(v0) <= r) t = Math.max(t, Math.min(tu, tv));
  }
  return t;
}

// ------------------------------------------------------------------------------- light in the water
const QUAD = new THREE.PlaneGeometry(2, 2);
const VERT = /* glsl */ `
  uniform vec4 uBox;
  varying vec2 vP;
  void main() {
    vP = uBox.xy + position.xy * uBox.zw;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0);
  }`;
const OVER = /* glsl */ `
  vec4 over(vec3 c, float a, vec4 d) { float o = a + d.a * (1.0 - a); return vec4((c * a + d.rgb * d.a * (1.0 - a)) / max(o, 1e-5), o); }`;

const ARC_FRAG = /* glsl */ `
  uniform vec3 uCore, uLight;
  uniform float uR, uFrom, uDir, uValue, uPx, uOpacity, uTime;
  varying vec2 vP;
  ${OVER}
  const float PI = 3.14159265;
  vec2 at(float u) { float a = uFrom + uDir * u; return uR * vec2(cos(a), sin(a)); }
  void main() {
    float u = mod((atan(vP.y, vP.x) - uFrom) * uDir + PI, 2.0 * PI) - PI;
    float u1 = uValue * ${SPAN.toFixed(4)};
    vec2 end = at(u1);
    float dF = (u >= 0.0 && u <= u1 ? abs(length(vP) - uR) : min(length(vP - at(0.0)), length(vP - end))) / uPx;
    float dP = length(vP - end) / uPx;
    float aa = max(fwidth(dF), 1e-3) * 0.75;
    float halo = exp(-dF * dF / 18.0) * 0.24 + exp(-dP * dP / 34.0) * 0.28;
    float rod = 1.0 - smoothstep(1.9 - aa, 1.9 + aa, dF);
    float pearl = 1.0 - smoothstep(3.6 - aa, 3.6 + aa, dP);
    float flow = 0.5 + 0.5 * sin(u * 14.0 - uTime * 1.4);
    vec3 rodCol = mix(uCore, uLight, 0.16 * flow * smoothstep(0.0, 0.3, u1 - u));
    vec4 c = vec4(uCore, halo);
    c = over(rodCol, rod, c);
    c = over(uLight, pearl, c);
    if (c.a < 0.003) discard;
    gl_FragColor = vec4(c.rgb, c.a * uOpacity);
  }`;

const BAR_FRAG = /* glsl */ `
  uniform vec3 uCore, uPaper;
  uniform vec4 uBox;
  uniform float uPx, uOpacity, uW;
  varying vec2 vP;
  ${OVER}
  void main() {
    vec2 p = vP - uBox.xy;
    float r = uW * uPx;
    vec2 q = vec2(max(abs(p.x) - (0.5 - r), 0.0), p.y);
    float d = (length(q) - r) / uPx;
    float aa = max(fwidth(d), 1e-3) * 0.75;
    float rod = 1.0 - smoothstep(-aa, aa, d);
    float halo = exp(-max(d, 0.0) * max(d, 0.0) / 20.0) * 0.65;
    vec4 c = over(uCore, rod, vec4(uPaper, halo));
    if (c.a < 0.003) discard;
    gl_FragColor = vec4(c.rgb, c.a * uOpacity);
  }`;

function lightMesh(frag, uniforms) {
  const m = new THREE.Mesh(
    QUAD,
    new THREE.ShaderMaterial({
      uniforms: { uBox: { value: new THREE.Vector4() }, uPx: { value: 0.01 }, uOpacity: { value: 0 }, ...uniforms },
      vertexShader: VERT,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 10;
  m.visible = false;
  return m;
}

function arcMesh(from, dir) {
  return lightMesh(ARC_FRAG, {
    uCore: { value: new THREE.Color() },
    uLight: { value: new THREE.Color() },
    uR: { value: 1 },
    uFrom: { value: from },
    uDir: { value: dir },
    uValue: { value: 0 },
    uTime: { value: 0 },
  });
}

// ------------------------------------------------------------------------------- labels in the water
class Floater {
  constructor(cls, parent, cx = 0.5, cy = 0.5) {
    this.outer = div('floater');
    this.inner = div(cls);
    this.outer.appendChild(this.inner);
    this.obj = new CSS2DObject(this.outer);
    this.obj.center.set(cx, cy);
    this.obj.visible = false;
    parent.add(this.obj);
    this.html = null;
    this.alpha = 0;
    this.fresh = true;
    this.dirty = true;
    this.w = 0;
    this.h = 0;
    this.op = '';
    this.tf = '';
    this.lastX = NaN;
    this.lastY = NaN;
    this.phase = Math.random() * 20;
    this.box = { x: 0, y: 0, w: 0, h: 0 };
  }

  set(html) {
    if (html === this.html) return;
    this.inner.innerHTML = this.html = html;
    this.dirty = true;
  }

  fade(goal, dt, tau = 0.3) {
    this.alpha += (goal - this.alpha) * (this.fresh ? 1 : ease(dt, tau));
    this.fresh = false;
    if (goal === 0 && this.alpha < 0.004) this.alpha = 0;
    this.obj.visible = this.alpha > 0.004;
    const op = this.alpha.toFixed(2);
    if (op !== this.op) this.outer.style.opacity = this.op = op;
    return this.obj.visible;
  }

  measure() {
    if (!this.dirty || !this.obj.visible || !this.outer.isConnected || this.outer.style.display === 'none') return;
    this.w = this.outer.offsetWidth;
    this.h = this.outer.offsetHeight;
    this.dirty = false;
  }

  place(x, y, k, time) {
    this.obj.position.set(x * k.upp, y * k.upp, 0);
    const sx = k.cx + x - this.obj.center.x * this.w;
    const sy = k.cy - y - this.obj.center.y * this.h;
    this.keepIn(sx, sy, k.W, k.H, 0, 0, time);
  }

  keepIn(sx, sy, W, H, ox, oy, time, amp) {
    const dx = clamp(sx, 10, Math.max(10, W - 10 - this.w)) - sx;
    const dy = clamp(sy, 10, Math.max(10, H - 10 - this.h)) - sy;
    const b = this.box;
    b.x = sx + dx;
    b.y = sy + dy;
    b.w = this.w;
    b.h = this.h;
    this.drift(ox + dx, oy + dy, time, amp);
  }

  drift(dx, dy, time, amp = 1.4) {
    const t = time * 0.5 + this.phase;
    const x = dx + Math.sin(t) * amp;
    const y = dy + Math.sin(t * 0.77 + 1.3) * amp;
    if (!Number.isNaN(this.lastX) && Math.abs(x - this.lastX) < 0.4 && Math.abs(y - this.lastY) < 0.4) return;
    const qx = Math.round(x * 2) * 0.5;
    const qy = Math.round(y * 2) * 0.5;
    this.lastX = qx;
    this.lastY = qy;
    const tf = `translate(${qx}px, ${qy}px)`;
    if (tf !== this.tf) this.inner.style.transform = this.tf = tf;
  }
}

// ------------------------------------------------------------------------------- streamlined title plaque
// Luminous optical emblem + wordmark + minimal key glyphs — no white paper disc; dissolves gently
// once the player starts swimming.
const PLAQUE = { w: 1280, h: 640, ppu: 256 }; // 5.0 × 2.5 µm in the water
const PLAQUE_FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform float uOpacity, uExposure, uNight;
  varying vec2 vUv;
  #include <fog_pars_fragment>
  vec3 sceneFromDisplay(vec3 v) {
    v = mix(v / 12.92, pow((v + 0.055) / 1.055, vec3(2.4)), step(0.04045, v));
  #ifdef NEUTRAL
    v *= min(0.97 / max(max(v.r, v.g), max(v.b, 1e-4)), 1.0);
    float P = max(max(v.r, v.g), v.b);
    if (P >= 0.76) {
      float d = 0.24;
      float peak = d * d / (1.0 - P) - d + 0.76;
      float g = 1.0 - 1.0 / (0.15 * (peak - P) + 1.0);
      v = (v - g * P) / (1.0 - g) * (peak / P);
    }
    float m = min(min(v.r, v.g), v.b);
    v += m + 0.04 >= 0.08 ? 0.04 : sqrt(max(m, 0.0) / 6.25) - m;
  #endif
    return v / uExposure;
  }
  void main() {
    vec4 t = texture2D(map, vUv, -0.5);
    if (t.a < 0.003) discard;
    vec3 col = t.rgb / t.a;
    float nightAlpha = mix(0.94, 0.82, uNight);
    gl_FragColor = vec4(sceneFromDisplay(col), t.a * uOpacity * nightAlpha);
    #include <fog_fragment>
  }`;

function makePlaque(iconUrl) {
  const hasDoc = typeof document !== 'undefined';
  const c = hasDoc ? document.createElement('canvas') : { width: PLAQUE.w, height: PLAQUE.h, getContext: () => null };
  c.width = PLAQUE.w;
  c.height = PLAQUE.h;
  const g = c.getContext?.('2d') ?? null;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.premultiplyAlpha = true;
  tex.anisotropy = 8;

  const draw = () => {
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);

    // Smoked optical medallion with delicate bioluminescent cell-emblem (no opaque white disc)
    const cx = 178, cy = 204, r = 112;
    const gr = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.15);
    gr.addColorStop(0, 'rgba(18, 42, 54, 0.62)');
    gr.addColorStop(0.76, 'rgba(8, 22, 32, 0.56)');
    gr.addColorStop(1, 'rgba(8, 22, 32, 0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
    g.fill();

    // Crisp luminous C-cell optical emblem drawn cleanly in vector canvas strokes
    g.save();
    g.translate(cx, cy);
    g.strokeStyle = 'rgba(76, 224, 192, 0.42)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(0, 0, 96, 0, Math.PI * 2);
    g.stroke();

    g.lineCap = 'round';
    g.strokeStyle = '#5ee8c9';
    g.lineWidth = 16;
    g.beginPath();
    g.arc(0, 0, 56, 0.58, Math.PI * 2 - 0.58);
    g.stroke();

    g.strokeStyle = '#b78bfa';
    g.lineWidth = 8;
    g.beginPath();
    g.arc(0, 0, 34, 0.72, Math.PI * 2 - 0.72);
    g.stroke();

    g.fillStyle = '#f2ba49';
    g.beginPath();
    g.arc(-4, 0, 14, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // Luminous light-ink wordmark with dark optical drop shadow
    const text = (str, x, y, size, weight, color, shadowBlur) => {
      g.font = `${weight} ${size}px ${FONT}`;
      g.save();
      g.shadowColor = 'rgba(4, 13, 20, 0.88)';
      g.shadowBlur = shadowBlur;
      g.shadowOffsetY = 4;
      g.fillStyle = color;
      g.fillText(str, x, y);
      g.restore();
    };

    const sk = Math.tan(THREE.MathUtils.degToRad(11));
    g.save();
    g.setTransform(1, 0, -sk, 1, 0, 0);
    text('codon', 356 + 266 * sk, 266, 232, 600, '#eef8f7', 22);
    text('Rewrite life.', 368 + 344 * sk, 354, 68, 500, '#85f2dc', 14);
    g.restore();

    // Minimal single-row smoked-glass key pills (visual shorthand instead of 2-column manual)
    const hints = [
      ['WASD', 'swim'],
      ['R', 'engulf'],
      ['Tab', 'probe'],
      ['T', 'genome'],
      ['J', 'codex'],
    ];
    let x = 58;
    const y = 510;
    const kSize = 30;
    const lSize = 31;
    for (const [key, label] of hints) {
      g.font = `700 ${kSize}px ${FONT}`;
      const pad = 14;
      const kw = g.measureText(key).width + pad * 2;
      const kh = 46;
      g.fillStyle = 'rgba(76, 224, 192, 0.9)';
      g.beginPath();
      g.roundRect(x, y - 34, kw, kh, 23);
      g.fill();
      g.fillStyle = '#071922';
      g.fillText(key, x + pad, y);
      x += kw + 11;
      text(label, x, y, lSize, 500, '#cbe5e3', 12);
      g.font = `500 ${lSize}px ${FONT}`;
      x += g.measureText(label).width + 28;
    }
    tex.needsUpdate = true;
  };
  draw();
  const ready = Promise.resolve();
  if (hasDoc) document.fonts?.ready?.then(draw);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      map: { value: tex },
      uOpacity: { value: 1 },
      uExposure: { value: LOOK.exposure },
      uNight: { value: 0 },
    },
    defines: LOOK.toneMapping === 'Neutral' ? { NEUTRAL: '' } : {},
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: PLAQUE_FRAG,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(PLAQUE.w / PLAQUE.ppu, PLAQUE.h / PLAQUE.ppu), mat);
  m.renderOrder = 6;
  m.userData.ready = ready;
  m.userData.redraw = draw;
  return m;
}

// ------------------------------------------------------------------------------- the HUD
export class Hud {
  constructor(scene, hero, iconUrl, { metabolism = null, feeding = null, callbacks = null, ...restCallbacks } = {}) {
    this.scene = scene;
    this.hero = hero;
    this.metabolism = metabolism;
    this.feeding = feeding;
    this.callbacks = { ...restCallbacks, ...(callbacks || {}) };
    this.time = 0;
    this.first = true;
    this.vis = 1;
    this.inspectVis = 0;
    this.plaqueFade = 1;
    this.master = 1;
    this.masterGoal = 1;
    this.masterRate = 1;
    this.savedDistance = null;
    this.inspectEased = false;
    this.wasInspect = false;
    this.lastZoomDist = null;
    this.barExtra = '';
    this._lastFormId = 'rod';

    // Where the cell is on screen this frame (reused, zero per-frame allocations).
    this.k = { upp: 0.01, W: 1, H: 1, cx: 0, cy: 0, nx: 0, ny: 0, depth: 5, rpx: RING_MIN_PX };
    this.outline = { need: 0, above: 0, below: 0 };
    this.rpx = null;
    this.fit = 1;
    this.fitGoal = 1;

    // 3D vitals ring + scale bar riding on the cell.
    this.ring = new THREE.Group();
    scene.add(this.ring);
    this.atpArc = arcMesh(Math.PI + SPAN / 2, -1);
    this.pmfArc = arcMesh(-SPAN / 2, 1);
    this.barDay = sceneColor(HEX.bar);
    this.barNight = sceneColor(HEX_NIGHT.bar);
    this.paperDay = sceneColor(HEX.paper);
    this.paperNight = sceneColor(HEX_NIGHT.paper);
    this.bar = lightMesh(BAR_FRAG, {
      uCore: { value: this.barDay.clone() },
      uPaper: { value: this.paperDay.clone() },
      uW: { value: 1.75 },
    });
    this.ring.add(this.atpArc, this.pmfArc, this.bar);
    this.colDay = {};
    this.colNight = {};
    this.col = {};
    for (const k of ['atp', 'pmf', 'warn']) {
      this.colDay[k] = HEX[k].map((h) => sceneColor(h));
      this.colNight[k] = HEX_NIGHT[k].map((h) => sceneColor(h));
      this.col[k] = this.colDay[k].map((c) => c.clone());
    }
    this._nightBlend = 0;
    this.shown = { atp: null, pmf: null, frac: null };
    this.said = { atp: null, pmf: null, bar: null, note: null };

    // Only the 5 non-cluttering in-world floaters remain on CSS2DRenderer (zero organelle pins!).
    this.atpLabel = new Floater('vital atp paper', this.ring, 1, 0.5);
    this.pmfLabel = new Floater('vital pmf paper', this.ring, 0, 0.5);
    this.barLabel = new Floater('barlabel paper', this.ring, 0.5, 0);
    this.note = new Floater('note paper', this.ring, 0.5, 1);
    this.tagRoot = new THREE.Group();
    scene.add(this.tagRoot);
    this.prompt = new Floater('prompt paper', this.tagRoot, 0, 0.5);
    this.promptPos = new THREE.Vector3();
    this.promptText = null;
    this.floaters = [this.atpLabel, this.pmfLabel, this.barLabel, this.note, this.prompt];

    // Anchor sources feeding the Optical Focal Probe (compatible with registerAnchorSource).
    this._evoVirtualAnchors = [];
    this._evoAttachBound = null;
    this.anchorSources = [
      () => this.hero.anchors,
      () => this.metabolism?.anchors,
      () => this.feeding?.anchors,
      () => this._getEvolvedAnchors(),
    ];
    this._probeItems = []; // pre-allocated pool of projected probe candidates
    this._probeCount = 0;
    this._probeArmed = false;
    this._hoveredAnchor = null;
    this._lastHoveredAnchor = null;
    this._pinnedAnchor = null;
    this._activeAnchor = null;
    this._pointerOverLens = false;
    this._lensExpanded = false;
    this._shimmerClock = 0;
    this._probeUi = {
      eyepieceVis: false,
      fluxVis: false,
      reticleVis: false,
      reticlePinned: false,
      reticleFlip: false,
      reticleX: -9999,
      reticleY: -9999,
      reticleColor: '',
      reticleTitle: '',
      lensVis: false,
      lensKey: '',
      lensPinned: false,
      lensExpanded: false,
      actPct: -1,
      actTxt: '',
      fluxO2: '',
      fluxAtp: '',
      fluxGlc: '',
    };
    this._glints = [];
    this._fluxSource = null;
    this._fluxPips = [];
    this._fluxOn = [];
    this._fluxClock = [];

    this.plaque = makePlaque(iconUrl);
    this.ready = this.plaque.userData.ready;
    scene.add(this.plaque);

    // Interactive optical chrome (#hud-chrome) with zero per-frame DOM churn.
    this.chrome = null;
    this._ui = {};
    this._timeOpen = false;
    this._sliderDragging = false;
    this._codexStatsTimer = 0;
    this._codexStats = null;
    this._affordCacheKey = '';
    this._affordCacheVal = false;
    this._autopsyHintNodeId = null;
    if (typeof document !== 'undefined' && document.body) {
      this._buildChrome();
    }

    // Pointer tracking for Optical Focal Probe (hover + click-to-pin without interfering with drag).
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
      add('spear', 'Type VI Spear', 'Spring-loaded contractile needle puncturing adjacent rivals (X)', a.spear?.group, false);
      add('pili', 'Type IV Pili', 'Retractile grappling filaments pulling toward structures or prey (G)', a.pili, false);
      add('thylakoids', 'Thylakoid Discs', 'Stacked chlorophyll lamellae harvesting daylight into H⁺ and O₂', a.thylakoids?.mesh, true);
      add('carboxysomes', 'Carboxysomes', 'Icosahedral RuBisCO shells fixing CO₂ into a slow daytime glucose trickle', a.carboxysomes, true);
      add('magnetosomes', 'Magnetosome Chain', 'Iron-oxide nanocrystal chain sensing vertical drop orientation', a.magnetosomes, true);
      add('gasVesicles', 'Gas Vesicles', 'Pearly protein spindles providing low-cost buoyancy control (Space / C)', a.gasVesicles, true);
      add('endosymbionts', 'Captive Endosymbiont', 'Living photosynthetic symbiont powering your cytoplasm from within', a.endosymbionts?.list?.[0], true);
    }
    return this._evoVirtualAnchors;
  }

  setCallbacks(callbacks) {
    if (callbacks && typeof callbacks === 'object') {
      Object.assign(this.callbacks, callbacks);
    }
    return this;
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

  closeTimePopover() {
    let closed = false;
    if (this._timeOpen) {
      this._timeOpen = false;
      this._chromeEl?.timePop?.classList.remove('open');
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

  placePlaque(camera, target) {
    camera.updateMatrixWorld();
    const D = camera.position.distanceTo(target) + 8;
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * D;
    const halfW = halfH * camera.aspect;
    const s = clamp(camera.aspect / 1.75, 0.56, 0.94);
    const w = (PLAQUE.w / PLAQUE.ppu) * s, h = (PLAQUE.h / PLAQUE.ppu) * s;
    const fwd = camera.getWorldDirection(_a);
    const right = _b.setFromMatrixColumn(camera.matrixWorld, 0);
    const up = _c.setFromMatrixColumn(camera.matrixWorld, 1);
    this.plaque.position
      .copy(camera.position)
      .addScaledVector(fwd, D)
      .addScaledVector(right, -halfW * 0.93 + w / 2)
      .addScaledVector(up, halfH * 0.92 - h / 2);
    this.plaque.quaternion.copy(camera.quaternion);
    this.plaque.scale.setScalar(s);
  }

  // Register an additional anchor provider `() => Anchor[]` for the Optical Focal Probe.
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
    const step = this.masterRate * dt;
    this.master = this.master < this.masterGoal ? Math.min(this.masterGoal, this.master + step) : Math.max(this.masterGoal, this.master - step);
    const master = smooth(this.master, 0, 1);
    const moving = (player.thrust ?? 0) > 0.15 || (player.tumble ?? 0) > 0;
    this.vis += ((moving ? 0.92 : 1) - this.vis) * ease(dt, 0.4);
    this.inspectVis += ((player.inspect ? 1 : 0) - this.inspectVis) * (this.first ? 1 : ease(dt, 0.25));
    if (player.started) {
      this.plaqueFade = Math.max(0, this.plaqueFade - dt * 0.55);
    }

    const evoState = extra?.evolution?.state;
    if (evoState) {
      this._lastFormId = evoState.form || 'rod';
      this.barExtra = `Gen ${evoState.generation}`;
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
    _a.set(Math.sin(t * 0.41) * 1.1, Math.sin(t * 0.33 + 2) * 1.3, 0).multiplyScalar(k.upp).applyQuaternion(camera.quaternion);
    this.ring.position.add(_a);

    this.updateVitals(dt, k, mState, player, master, extra);
    this.updatePrompt(dt, camera, k, fState, master);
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
    const roomX = Math.min(k.cx - 26 - (this.atpLabel.w || 88), k.W - k.cx - 26 - (this.pmfLabel.w || 118));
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
  updateVitals(dt, k, m, player, master, extra = null) {
    const { upp, rpx } = k;
    const R = rpx * upp;
    const margin = 16 * upp;
    const atp = num(m.atp);
    const pmf = num(m.pmf);
    const frac = num(m.pmfFraction) ?? (pmf === null ? null : clamp(-pmf / 200, 0, 1));
    const sh = this.shown;
    const kk = this.first ? 1 : ease(dt, 0.3);
    if (atp !== null) sh.atp = sh.atp === null ? atp : sh.atp + (atp - sh.atp) * kk;
    if (pmf !== null) sh.pmf = sh.pmf === null ? pmf : sh.pmf + (pmf - sh.pmf) * kk;
    if (frac !== null) sh.frac = sh.frac === null ? frac : sh.frac + (frac - sh.frac) * kk;

    const alpha = master * this.vis * (1 - this.inspectVis) * this.fit;
    this.setArc(this.atpArc, R, upp, margin, sh.atp, this.col.atp, 1 - smooth(sh.atp ?? 1, 0.1, 0.25), alpha * (atp === null ? 0 : 1));
    this.setArc(this.pmfArc, R, upp, margin, sh.frac, this.col.pmf, 1 - smooth(sh.frac ?? 1, 0.25, 0.45), alpha * (frac === null ? 0 : 1));

    // Scale bar sits cleanly below the cell (Flux Ribbon docks at top-center in Inspect mode).
    const roomBelow = k.H - k.cy - 42;
    const by = Math.min(Math.max(Math.min(rpx - 4, roomBelow), this.outline.below + 16), roomBelow);
    const u = this.bar.material.uniforms;
    u.uBox.value.set(0, -by * upp, 0.5 + margin, margin);
    u.uPx.value = upp;
    u.uOpacity.value = master * this.vis;
    this.bar.visible = u.uOpacity.value > 0.003;

    const label = master * (0.85 + 0.15 * this.vis);
    const f = this.fit, side = 0.5 / upp + 18;
    if (this.atpLabel.fade(atp === null ? 0 : label, dt)) {
      const v = Math.round((sh.atp ?? 0) * 100);
      if (v !== this.said.atp) this.atpLabel.set(`<span class="k">ATP</span><span class="v">${(this.said.atp = v)}%</span>`);
      this.atpLabel.place(-lerp(side, rpx + 14, f), lerp(-by, 0, f), k, this.time);
    }
    if (this.pmfLabel.fade(pmf === null ? 0 : label, dt)) {
      const mv = Math.round(sh.pmf ?? 0);
      if (mv !== this.said.pmf) this.pmfLabel.set(`<span class="k">Δp</span><span class="v">${(this.said.pmf = mv) < 0 ? MINUS + -mv : mv} mV</span>`);
      this.pmfLabel.place(lerp(side, rpx + 14, f), lerp(-by, 0, f), k, this.time);
    }
    if (this.barLabel.fade(label, dt)) {
      const spd = Math.max(0, num(player.speed) ?? 0).toFixed(1);
      const wall = Boolean(extra?.evolution?.state?.wallActive);
      const formKey = this._lastFormId;
      const line = `${spd}|${this.barExtra}|${formKey}|${wall ? 1 : 0}`;
      if (line !== this.said.bar) {
        this.said.bar = line;
        const extraHtml = this.barExtra
          ? `<i class="sep"></i><span class="bar-gen">${this.barExtra}</span><span class="bar-form-ico" title="${wall ? 'Walled Rod' : FORM_LABELS[formKey] || 'Rod'}">${safeGlyph(getFormGlyph, formKey, 15)}</span>`
          : '';
        this.barLabel.set(`<b>1 µm</b><i class="sep"></i><span>${spd} µm/s</span>${extraHtml}`);
      }
      this.barLabel.place(0, -by - 9, k, this.time);
    }

    const note = this.modeNote(m, extra);
    if (note && note.html !== this.said.note) this.note.set((this.said.note = note.html));
    if (this.note.fade(note ? label : 0, dt, 0.4) && this.said.note) {
      const top = k.cy - 14 - this.note.h;
      this.note.place(0, Math.min(Math.max(Math.min(rpx - 2, top), this.outline.above + 12), top), k, this.time);
    }
  }

  setArc(mesh, R, upp, margin, value, [core, light], warn, alpha) {
    const u = mesh.material.uniforms;
    mesh.visible = alpha > 0.003;
    if (!mesh.visible) return;
    const x0 = Math.cos(SPAN / 2) * R, y1 = REACH * R;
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

  modeNote(m, extra = null) {
    const mode = typeof m.mode === 'string' ? m.mode : 'respiration';
    let text = typeof m.modeNote === 'string' && m.modeNote ? m.modeNote : null;
    let tone = mode === 'fermentation' ? 'ferment' : 'low';
    if (!text && mode === 'fermentation') text = 'Anoxic: fermenting · synthase reversing to hold Δp';
    if (!text && mode === 'low-oxygen') text = 'Low O₂: cytochrome bd active';
    let act = text && (mode === 'fermentation' || mode === 'low-oxygen') ? '<kbd>Space</kbd>rise to surface' : '';
    if (!text && num(m.motorPower) !== null && m.motorPower < 0.55 && mode === 'respiration') {
      text = 'Δp low: motor torque falling';
      tone = 'weak';
      act = 'find glucose';
    }
    const cState = extra?.combat?.state;
    if (!text && cState && !cState.dead) {
      if (cState.integrity < 35) {
        text = 'Membrane critical: keep ATP > 45% to repair';
        tone = 'ferment';
        act = 'evade · feed';
      } else if (cState.uvStress > 0.15 && !cState.inShade) {
        text = 'Solar UV: seek trichome or algal shade';
        tone = 'low';
        act = 'lateral shelter';
      }
    }
    if (!text) return null;
    if (text !== this.noteText || act !== this.noteAct || tone !== this.noteTone) {
      this.noteText = text;
      this.noteAct = act;
      this.noteTone = tone;
      const i = text.indexOf(':');
      const title = i > 0 ? text.slice(0, i) : text, sub = i > 0 ? text.slice(i + 1).trim() : '';
      this.noteCache = { html: `<b class="${tone}">${tidy(title)}</b>${sub ? `<span>${tidy(sub)}</span>` : ''}${act ? `<em>${act}</em>` : ''}` };
    }
    return this.noteCache;
  }

  // ----------------------------------------------------------------------------- engulf prompt
  updatePrompt(dt, camera, k, f, master) {
    const text = typeof f.prompt === 'string' && f.prompt ? f.prompt : null;
    const anchor = f.promptAnchor;
    let has = !!text && !!(anchor?.isVector3 || anchor?.isObject3D);
    if (has) {
      if (anchor.isVector3) this.promptPos.copy(anchor);
      else anchor.getWorldPosition(this.promptPos);
      if (text !== this.promptText) {
        this.promptText = text;
        const mm = /^\s*(\S{1,6})\s*[·:]\s*(.+)$/.exec(text);
        this.prompt.set(mm ? `<span class="key">${mm[1]}</span><span class="act">${mm[2]}</span>` : `<span class="act">${text}</span>`);
      }
    }
    _a.copy(this.promptPos).project(camera);
    if (_a.z > 1) has = false;
    this.prompt.obj.position.copy(this.promptPos);
    if (this.prompt.fade(has ? master : 0, dt, 0.15)) {
      const sx = (_a.x + 1) * 0.5 * k.W, sy = (1 - _a.y) * 0.5 * k.H;
      this.prompt.keepIn(sx + 16, sy - 14 - this.prompt.h / 2, k.W, k.H, 16, -14, this.time, 1.0);
    }
  }

  // ----------------------------------------------------------------------------- Optical Focal Probe (Req #2)
  _stepProbeFocus(dir) {
    const n = this._probeCount;
    if (n === 0) return;
    // Collect visible items sorted by priority index.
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
        text = `${fmt(glc)} /min`;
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
          text = `${evoState.unlockedCount}/${evoState.totalNodes} genes`;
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
        text = wall ? 'Walled' : 'Fluid L-form';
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
    if (pui.fluxVis) {
      pui.fluxVis = false;
      el.probeFlux.classList.remove('is-vis');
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

    if (!armed) {
      this._pinnedAnchor = null;
      this._lensExpanded = false;
      this._hideProbe();
      return;
    }

    const pui = this._probeUi;

    // 1. Optical Eyepiece Framing + Compact Metabolic Flux & Bead Ribbon (Tab Inspect mode only)
    if (pui.eyepieceVis !== fullInspect) {
      pui.eyepieceVis = fullInspect;
      el.probeEyepiece.classList.toggle('is-vis', fullInspect);
    }
    if (pui.fluxVis !== fullInspect) {
      pui.fluxVis = fullInspect;
      el.probeFlux.classList.toggle('is-vis', fullInspect);
    }
    if (fullInspect) {
      this._updateFluxRibbon(dt, m, f);
    }

    // 2. Project all visible anchors (zero allocations via _probeItems pool)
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
          slot = { anchor: null, sx: 0, sy: 0, dist: 0, prio: 99, color: '#4ce0c0' };
          this._probeItems[count] = slot;
        }
        const pr = PRIORITY.indexOf(a.key);
        const meta = ORGANELLE_META[a.key];
        slot.anchor = a;
        slot.sx = sx;
        slot.sy = sy;
        slot.dist = Math.hypot(this.pointer.x - sx, this.pointer.y - sy);
        slot.prio = pr < 0 ? PRIORITY.length : pr;
        slot.color = css(meta?.color ?? 0x4ce0c0);
        count++;
      }
    }
    this._probeCount = count;

    // 3. Determine hovered anchor (single magnetic capture with hysteresis) & validate pinned anchor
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

    // 4. Ambient Optical Torch Glints (ONLY within 140px of active pointer; zero text, zero rest clutter)
    let gUsed = 0;
    if (pointerFresh) {
      for (let i = 0; i < count && gUsed < GLINT_POOL_SIZE; i++) {
        const it = this._probeItems[i];
        if (activeItem && it.anchor === activeItem.anchor) continue;
        if (it.dist > PROBE_TORCH_PX) continue;
        const g = this._glints[gUsed++];
        const op = +(smooth(PROBE_TORCH_PX - it.dist, 0, PROBE_TORCH_PX - 32) * 0.44).toFixed(2);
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

    // 5. Update Single Autofocus Reticle + Floating Micro-Pill + Diegetic 3D Organelle Shimmer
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
      el.probePillTxt.textContent = cleanTitle;
    }

    // Subtle bioluminescent shimmer on the real 3D organelle in the cell
    this._shimmerClock -= dt;
    if (this._shimmerClock <= 0) {
      this._shimmerClock = 0.35;
      this._triggerOrganelleShimmer(a.key);
    }

    // 6. Update Compact Dark-Glass Optical Specimen Lens Panel (bottom-right)
    if (!pui.lensVis) {
      pui.lensVis = true;
      el.probeLens.classList.add('is-vis');
    }
    if (pui.lensPinned !== isPinned) {
      pui.lensPinned = isPinned;
      el.probeLens.classList.toggle('is-pinned', isPinned);
      el.probeUnpin.classList.toggle('is-hidden', !isPinned);
      el.probeHintLeft.textContent = isPinned ? 'Locked · Esc to release' : 'Click to lock focus';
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
      el.probeLensGlyph.innerHTML = safeGlyph(getOrganelleGlyph, a.key, 34);
      el.probeLensCat.textContent = meta.cat || 'Structure';
      el.probeLensName.textContent = cleanTitle;
      el.probeFormula.innerHTML = meta.formula || tidy(a.title);
      el.probeBrief.textContent = meta.brief || tidy(a.sub);
      el.probeDetail.textContent = tidy(a.sub) || meta.brief || '';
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

  _updateFluxRibbon(dt, m, f) {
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

  // ----------------------------------------------------------------------------- title plaque
  updatePlaque(camera, master) {
    const near = smooth(camera.position.distanceTo(this.plaque.position), 3, 8);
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

  // ----------------------------------------------------------------------------- interactive optical chrome
  _buildChrome() {
    const root = document.createElement('div');
    root.id = 'hud-chrome';
    root.className = 'is-hidden';
    this._ui.chromeHidden = true;

    const glintMarkup = Array.from({ length: GLINT_POOL_SIZE }, () => '<span class="probe-glint"></span>').join('');

    root.innerHTML = `
      <div class="probe-layer">
        <div class="probe-eyepiece" data-role="probe-eyepiece">
          <i class="probe-tick t-top"></i>
          <i class="probe-tick t-bottom"></i>
          <i class="probe-tick t-left"></i>
          <i class="probe-tick t-right"></i>
          <div class="probe-lens-bar">
            <span class="probe-lens-dot"></span>
            <span class="probe-lens-mag">400×</span>
            <span class="probe-lens-sep"></span>
            <span class="probe-lens-time">0.25×</span>
            <button type="button" class="probe-step-btn" data-role="probe-prev" title="Previous organelle ([)">‹</button>
            <button type="button" class="probe-step-btn" data-role="probe-next" title="Next organelle (])">›</button>
          </div>
        </div>

        <div class="probe-glints" data-role="probe-glints">${glintMarkup}</div>

        <div class="probe-reticle" data-role="probe-reticle" aria-hidden="true">
          <svg class="probe-reticle-svg" viewBox="0 0 44 44">
            <circle class="probe-reticle-ring" cx="22" cy="22" r="14"/>
            <path class="probe-reticle-ticks" d="M22 3v5M22 36v5M3 22h5M36 22h5"/>
            <circle class="probe-reticle-core" cx="22" cy="22" r="2.2"/>
          </svg>
          <div class="probe-pill">
            <span class="probe-pill-dot"></span>
            <span data-role="probe-pill-txt"></span>
            <span class="probe-pill-pin">LOCK</span>
          </div>
        </div>

        <aside class="probe-lens" data-role="probe-lens" aria-live="polite">
          <div class="probe-lens-head">
            <div class="probe-lens-glyph" data-role="probe-lens-glyph"></div>
            <div class="probe-lens-titles">
              <span class="probe-lens-cat" data-role="probe-lens-cat">Organelle</span>
              <span class="probe-lens-name" data-role="probe-lens-name"></span>
            </div>
            <div class="probe-lens-controls">
              <button type="button" class="probe-icon-btn" data-role="probe-info" title="Toggle scientific detail">${safeGlyph(getHudGlyph, 'info', 13) || 'i'}</button>
              <button type="button" class="probe-icon-btn is-hidden" data-role="probe-unpin" title="Release focus lock (Esc)">×</button>
            </div>
          </div>
          <div class="probe-activity">
            <div class="probe-act-track"><div class="probe-act-fill" data-role="probe-act-fill"></div></div>
            <span class="probe-act-val" data-role="probe-act-val">Active</span>
          </div>
          <div class="probe-formula" data-role="probe-formula"></div>
          <p class="probe-brief" data-role="probe-brief"></p>
          <p class="probe-detail" data-role="probe-detail"></p>
          <div class="probe-lens-hint">
            <span data-role="probe-hint-left">Click to lock focus</span>
            <span>[ / ] step</span>
          </div>
        </aside>

        <div class="probe-flux-ribbon" data-role="probe-flux">
          <div class="flux-pips" data-role="flux-pips"></div>
          <span class="flux-sep"></span>
          <div class="flux-gauges">
            <span class="flux-g" title="Local dissolved oxygen"><i class="flux-g-dot" style="--gc:#5aa8f0"></i><span data-role="flux-o2">100%</span><small>O₂</small></span>
            <span class="flux-g" title="ATP synthesis rate"><i class="flux-g-dot" style="--gc:#f5b800"></i><span data-role="flux-atp">0.0</span><small>ATP/s</small></span>
            <span class="flux-g" title="Glucose uptake rate"><i class="flux-g-dot" style="--gc:#f2c230"></i><span data-role="flux-glc">0.0</span><small>Glc/m</small></span>
          </div>
        </div>
      </div>

      <div class="codon-topbar">
        <div class="codon-clock-wrap">
          <button type="button" class="codon-chip clock is-live" data-role="clock-btn" title="24h optical drop clock · click to scrub time">
            <span class="clock-dial" data-role="clock-dial">${buildOrbitalClockSvg(10)}</span>
            <span class="clock-txt" data-role="clock-txt">10:00</span>
          </button>
          <div class="codon-time-pop" data-role="time-pop" role="dialog" aria-label="Time of day control">
            <div class="codon-time-head">
              <span class="codon-time-title" data-role="time-title">10:00 · Morning</span>
              <button type="button" class="codon-time-live is-active" data-role="time-live">Live 1:1</button>
            </div>
            <div class="codon-time-band"></div>
            <input type="range" class="codon-time-slider" data-role="time-slider" min="0" max="24" step="0.1" value="10" aria-label="Drop time of day" />
            <div class="codon-time-ticks"><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>24h</span></div>
            <div class="codon-time-presets">
              <button type="button" class="codon-time-preset" data-preset="6.2">${safeGlyph(getHudGlyph, 'dawn', 15)}<span>Dawn</span></button>
              <button type="button" class="codon-time-preset" data-preset="12.8">${safeGlyph(getHudGlyph, 'sun', 15)}<span>Noon</span></button>
              <button type="button" class="codon-time-preset" data-preset="18.6">${safeGlyph(getHudGlyph, 'dusk', 15)}<span>Dusk</span></button>
              <button type="button" class="codon-time-preset" data-preset="23.2">${safeGlyph(getHudGlyph, 'moon', 15)}<span>Night</span></button>
            </div>
          </div>
        </div>
        <button type="button" class="codon-chip perf" data-role="perf-btn" title="Cycle graphics quality tier (Auto / High / Balanced / Eco / Potato)">
          <span class="perf-dot"></span>
          <span class="perf-tier" data-role="perf-tier">Auto</span>
          <span class="perf-fps" data-role="perf-fps">60</span>
        </button>
        <button type="button" class="codon-chip mute" data-role="mute-btn" title="Toggle sound (M)" aria-label="Toggle sound">
          <span class="mute-ico" data-role="mute-ico">${safeGlyph(getHudGlyph, 'audio', 15)}</span>
          <span class="k">M</span>
        </button>
      </div>

      <div class="codon-dock">
        <button type="button" class="codon-dock-btn" data-act="tree" data-tip="Genome & Evolution Trees (T)" aria-label="Open Genome">
          <span class="k">T</span>
          <span class="ico">${safeGlyph(getHudGlyph, 'genome', 21)}</span>
          <span class="meta" data-role="dna-badge">35</span>
        </button>
        <button type="button" class="codon-dock-btn" data-act="codex" data-tip="Field Codex (J)" aria-label="Open Field Codex">
          <span class="k">J</span>
          <span class="codex-ring-wrap">
            <svg class="codex-ring-svg" viewBox="0 0 28 28" aria-hidden="true">
              <circle class="codex-ring-bg" cx="14" cy="14" r="${CODEX_RING_R}"/>
              <circle class="codex-ring-fg" data-role="codex-ring" cx="14" cy="14" r="${CODEX_RING_R}" stroke-dasharray="${CODEX_RING_CIRC.toFixed(2)}" stroke-dashoffset="${CODEX_RING_CIRC.toFixed(2)}"/>
            </svg>
            <span class="ico">${safeGlyph(getHudGlyph, 'codex', 15)}</span>
          </span>
          <span class="meta" data-role="codex-badge">0/23</span>
        </button>
        <button type="button" class="codon-dock-btn is-icon-only" data-act="scan" data-tip="Optical Scan (Hold V)" aria-label="Optical Scan">
          <span class="k">V</span>
          <span class="ico">${safeGlyph(getHudGlyph, 'scan', 21)}</span>
        </button>
        <button type="button" class="codon-dock-btn is-icon-only" data-act="weapon" data-tip="Enzyme Pulse (X · B cycles)" aria-label="Fire Weapon">
          <span class="k">X</span>
          <span class="ico" data-role="weapon-ico">${safeGlyph(getHudGlyph, 'weapon_lyse', 21)}</span>
          <span class="cd-bar"><span class="cd-fill" data-role="weapon-cd"></span></span>
        </button>
        <button type="button" class="codon-dock-btn is-icon-only is-hidden" data-act="form" data-tip="Morphological Form: Rod (1–4)" aria-label="Switch Form">
          <span class="k">1–4</span>
          <span class="ico" data-role="form-ico">${safeGlyph(getFormGlyph, 'rod', 21)}</span>
        </button>
        <button type="button" class="codon-dock-btn is-icon-only" data-act="inspect" data-tip="Optical Probe Mode (Tab)" aria-label="Toggle Optical Probe">
          <span class="k">Tab</span>
          <span class="ico">${safeGlyph(getHudGlyph, 'inspect', 21)}</span>
        </button>
      </div>

      <div class="codon-prompts">
        <div class="codon-vitals-strip" data-role="vitals-strip">
          <div class="codon-meter" data-role="int-meter" title="Membrane Integrity">
            <span class="codon-meter-ico">${safeGlyph(getHudGlyph, 'integrity', 15)}</span>
            <span class="codon-meter-track"><span class="codon-meter-fill" data-role="int-fill"></span></span>
            <span class="codon-meter-val" data-role="int-val">100%</span>
          </div>
          <div class="codon-meter is-uv is-hidden" data-role="uv-meter" title="Solar UV Exposure">
            <span class="codon-meter-ico">${safeGlyph(getHudGlyph, 'uv', 15)}</span>
            <span class="codon-meter-track"><span class="codon-meter-fill" data-role="uv-fill"></span></span>
            <span class="codon-meter-val" data-role="uv-val">0%</span>
          </div>
          <span class="codon-shade-tag" data-role="shade-tag">Shade</span>
          <span class="codon-sister-tag" data-role="sister-tag"></span>
        </div>

        <button type="button" class="codon-divide-pill" data-role="divide-pill" title="Divide cell to spawn a Kin Sister extra life (+30 DNA)">
          <span class="k">U</span>
          <span class="div-ico">${safeGlyph(getFormGlyph, 'rod', 18)}</span>
          <span>Divide · Kin Sister</span>
          <span class="bonus">${safeGlyph(getHudGlyph, 'dna', 12)}+30</span>
        </button>

        <div class="codon-choice-pill" data-role="choice-pill">
          <div class="codon-choice-head">
            <span>Engulfed <strong data-role="choice-sp"></strong></span>
            <span class="codon-choice-sec" data-role="choice-sec">4.5s</span>
          </div>
          <div class="codon-choice-btns">
            <button type="button" class="codon-choice-btn" data-choice="digest">
              <span class="k">1</span>
              <span class="ch-ico">${safeGlyph(getHudGlyph, 'digest', 26)}</span>
              <span>Digest</span>
              <span class="ch-sub">+Bio</span>
            </button>
            <button type="button" class="codon-choice-btn" data-choice="dissect">
              <span class="k">2</span>
              <span class="ch-ico">${safeGlyph(getHudGlyph, 'dissect', 26)}</span>
              <span>Dissect</span>
              <span class="ch-sub">+DNA</span>
            </button>
            <button type="button" class="codon-choice-btn" data-choice="keep">
              <span class="k">3</span>
              <span class="ch-ico">${safeGlyph(getHudGlyph, 'keep', 26)}</span>
              <span>Keep</span>
              <span class="ch-sub">+Sym</span>
            </button>
          </div>
          <div class="codon-choice-bar"><div class="codon-choice-fill" data-role="choice-fill"></div></div>
        </div>
      </div>

      <div class="codon-autopsy" data-role="autopsy" role="dialog" aria-modal="true" aria-label="Cell lysis report">
        <div class="codon-autopsy-card">
          <div class="codon-autopsy-hero">
            <div class="codon-autopsy-plate" data-role="auto-plate">${safeGlyph(getHudGlyph, 'integrity', 38)}</div>
            <div class="codon-autopsy-head">
              <div class="codon-autopsy-top">
                <h2>Membrane Lysed</h2>
                <span class="codon-autopsy-gen" data-role="auto-gen">Gen 1</span>
              </div>
              <p class="codon-autopsy-cause" data-role="auto-cause"></p>
            </div>
          </div>
          <button type="button" class="codon-autopsy-hint" data-autopsy="genome" title="Open recommended evolution node">
            <span class="codon-autopsy-hint-glyph" data-role="auto-hint-glyph"></span>
            <span class="codon-autopsy-hint-body">
              <span class="cap">Counter Evolution</span>
              <strong data-role="auto-hint-name"></strong>
              <p data-role="auto-hint-reason"></p>
            </span>
          </button>
          <div class="codon-autopsy-stats">
            <div class="codon-autopsy-stat"><span class="st-ico">${safeGlyph(getHudGlyph, 'weapon_lyse', 14)}</span><span>Lysed</span><strong data-role="auto-kills">0</strong></div>
            <div class="codon-autopsy-stat"><span class="st-ico">${safeGlyph(getHudGlyph, 'digest', 14)}</span><span>Engulfed</span><strong data-role="auto-engulf">0</strong></div>
            <div class="codon-autopsy-stat"><span class="st-ico">${safeGlyph(getHudGlyph, 'codex', 14)}</span><span>Codex</span><strong data-role="auto-codex">0/23</strong></div>
            <div class="codon-autopsy-stat"><span class="st-ico">${safeGlyph(getHudGlyph, 'dna', 14)}</span><span>eDNA</span><strong data-role="auto-edna">0</strong></div>
          </div>
          <div class="codon-autopsy-actions">
            <button type="button" class="codon-autopsy-btn primary" data-autopsy="respawn">Respawn Lineage</button>
            <button type="button" class="codon-autopsy-btn" data-autopsy="genome">Genome (T)</button>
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
      probePillTxt: q('[data-role="probe-pill-txt"]'),
      probeLens: q('[data-role="probe-lens"]'),
      probeLensGlyph: q('[data-role="probe-lens-glyph"]'),
      probeLensCat: q('[data-role="probe-lens-cat"]'),
      probeLensName: q('[data-role="probe-lens-name"]'),
      probeInfoBtn: q('[data-role="probe-info"]'),
      probeUnpin: q('[data-role="probe-unpin"]'),
      probeActFill: q('[data-role="probe-act-fill"]'),
      probeActVal: q('[data-role="probe-act-val"]'),
      probeFormula: q('[data-role="probe-formula"]'),
      probeBrief: q('[data-role="probe-brief"]'),
      probeDetail: q('[data-role="probe-detail"]'),
      probeHintLeft: q('[data-role="probe-hint-left"]'),
      probeFlux: q('[data-role="probe-flux"]'),
      fluxPips: q('[data-role="flux-pips"]'),
      fluxO2: q('[data-role="flux-o2"]'),
      fluxAtp: q('[data-role="flux-atp"]'),
      fluxGlc: q('[data-role="flux-glc"]'),

      clockWrap: q('.codon-clock-wrap'),
      clockBtn: q('[data-role="clock-btn"]'),
      clockDial: q('[data-role="clock-dial"]'),
      clockTxt: q('[data-role="clock-txt"]'),
      timePop: q('[data-role="time-pop"]'),
      timeTitle: q('[data-role="time-title"]'),
      timeLive: q('[data-role="time-live"]'),
      timeSlider: q('[data-role="time-slider"]'),
      perfBtn: q('[data-role="perf-btn"]'),
      perfTier: q('[data-role="perf-tier"]'),
      perfFps: q('[data-role="perf-fps"]'),
      muteBtn: q('[data-role="mute-btn"]'),
      muteIco: q('[data-role="mute-ico"]'),

      btnTree: q('[data-act="tree"]'),
      dnaBadge: q('[data-role="dna-badge"]'),
      btnCodex: q('[data-act="codex"]'),
      codexRing: q('[data-role="codex-ring"]'),
      codexBadge: q('[data-role="codex-badge"]'),
      btnScan: q('[data-act="scan"]'),
      btnWeapon: q('[data-act="weapon"]'),
      weaponIco: q('[data-role="weapon-ico"]'),
      weaponCd: q('[data-role="weapon-cd"]'),
      btnForm: q('[data-act="form"]'),
      formIco: q('[data-role="form-ico"]'),
      btnInspect: q('[data-act="inspect"]'),

      vitalsStrip: q('[data-role="vitals-strip"]'),
      intMeter: q('[data-role="int-meter"]'),
      intFill: q('[data-role="int-fill"]'),
      intVal: q('[data-role="int-val"]'),
      uvMeter: q('[data-role="uv-meter"]'),
      uvFill: q('[data-role="uv-fill"]'),
      uvVal: q('[data-role="uv-val"]'),
      shadeTag: q('[data-role="shade-tag"]'),
      sisterTag: q('[data-role="sister-tag"]'),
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
      autoGen: q('[data-role="auto-gen"]'),
      autoCause: q('[data-role="auto-cause"]'),
      autoHintGlyph: q('[data-role="auto-hint-glyph"]'),
      autoHintName: q('[data-role="auto-hint-name"]'),
      autoHintReason: q('[data-role="auto-hint-reason"]'),
      autoKills: q('[data-role="auto-kills"]'),
      autoEngulf: q('[data-role="auto-engulf"]'),
      autoCodex: q('[data-role="auto-codex"]'),
      autoEdna: q('[data-role="auto-edna"]'),
    };

    const glintEls = root.querySelectorAll('.probe-glint');
    this._glints = Array.from(glintEls, (gEl) => ({ el: gEl, x: -9999, y: -9999, op: 0, col: '' }));

    const el = this._chromeEl;

    this._onChromePointerDown = (e) => {
      if (e.target !== root) e.stopPropagation();
    };
    root.addEventListener('pointerdown', this._onChromePointerDown);

    this._onDocPointerDown = (e) => {
      if (this._timeOpen && !el.clockWrap.contains(e.target)) {
        this._timeOpen = false;
        el.timePop.classList.remove('open');
      }
    };
    document.addEventListener('pointerdown', this._onDocPointerDown);

    this._onLensEnter = () => { this._pointerOverLens = true; };
    this._onLensLeave = () => { this._pointerOverLens = false; };
    el.probeLens.addEventListener('pointerenter', this._onLensEnter);
    el.probeLens.addEventListener('pointerleave', this._onLensLeave);

    this._onChromeClick = (e) => {
      const target = e.target.closest('button');
      if (!target) return;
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
      if (role === 'clock-btn') {
        this._timeOpen = !this._timeOpen;
        el.timePop.classList.toggle('open', this._timeOpen);
        return;
      }
      if (role === 'time-live') {
        this.callbacks.onSetLiveClock?.(true);
        return;
      }
      if (target.dataset.preset !== undefined) {
        const h = parseFloat(target.dataset.preset);
        if (Number.isFinite(h)) this.callbacks.onSetHour?.(h);
        return;
      }
      if (role === 'perf-btn') {
        this.callbacks.onCycleQuality?.();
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
      else if (act === 'scan') this.callbacks.onTriggerScan?.();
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
    const ecosystem = extra.ecosystem;
    const perf = extra.perf;
    const audio = extra.audio;

    // 1. Top-right Orbital Sun/Moon Clock chip & sky-gradient popover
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
        el.clockBtn.title = `${fullLabel} · click to adjust time`;
      }
      const dialQ = Math.round(hourVal * 5); // 0.2h quantization (~12 min)
      if (ui.dialQ !== dialQ) {
        ui.dialQ = dialQ;
        el.clockDial.innerHTML = buildOrbitalClockSvg(hourVal);
      }
      const live = Boolean(dayState.liveClock);
      if (ui.liveClock !== live) {
        ui.liveClock = live;
        el.clockBtn.classList.toggle('is-live', live);
        el.clockBtn.classList.toggle('is-pinned', !live);
        el.timeLive.classList.toggle('is-active', live);
      }
      if (this._timeOpen && !this._sliderDragging) {
        const roundedHour = (Math.round(hourVal * 10) / 10).toFixed(1);
        if (ui.sliderVal !== roundedHour) {
          ui.sliderVal = roundedHour;
          el.timeSlider.value = roundedHour;
        }
      }
    }

    // 2. Top-right Quality / FPS micro-chip
    if (perf) {
      const tierTxt = perf.tierLabel || 'Auto';
      if (ui.perfTier !== tierTxt) {
        ui.perfTier = tierTxt;
        el.perfTier.textContent = tierTxt;
      }
      const fpsNum = Math.max(0, Math.round(perf.fps || 0));
      const fpsTxt = String(fpsNum);
      if (ui.perfFps !== fpsTxt) {
        ui.perfFps = fpsTxt;
        el.perfFps.textContent = fpsTxt;
      }
      const perfBand = fpsNum >= 48 ? 0 : fpsNum >= 30 ? 1 : 2;
      if (ui.perfBand !== perfBand) {
        ui.perfBand = perfBand;
        el.perfBtn.classList.toggle('is-mid', perfBand === 1);
        el.perfBtn.classList.toggle('is-low', perfBand === 2);
      }
    }

    // 3. Top-right Audio chip
    if (audio) {
      const muted = Boolean(audio.muted);
      if (ui.muted !== muted) {
        ui.muted = muted;
        el.muteBtn.classList.toggle('is-muted', muted);
        el.muteIco.innerHTML = safeGlyph(getHudGlyph, muted ? 'mute' : 'audio', 15);
      }
    }

    // 4. Bottom-left Dock: Genome (T)
    if (evoState) {
      const dnaNum = Math.round(evoState.dna);
      const dnaTxt = String(dnaNum);
      if (ui.dnaTxt !== dnaTxt) {
        ui.dnaTxt = dnaTxt;
        el.dnaBadge.textContent = dnaTxt;
        el.btnTree.dataset.tip = `Genome · ${dnaNum} DNA (T)`;
      }
      const canGlow = this._canAffordEvolution(evolution);
      if (ui.treeGlow !== canGlow) {
        ui.treeGlow = canGlow;
        el.btnTree.classList.toggle('is-glow', canGlow);
      }
    }

    // 5. Bottom-left Dock: Codex (J) with circular completion ring & Scan (V)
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
          ui.codexTxt = codexTxt;
          el.codexBadge.textContent = codexTxt;
          el.btnCodex.dataset.tip = `Field Codex · ${codexTxt} (J)`;
          const offset = CODEX_RING_CIRC * (1 - clamp(scanned / total, 0, 1));
          el.codexRing.style.strokeDashoffset = offset.toFixed(2);
        }
      }
      const dRes = discovery._updateResult;
      const lt = dRes?.lockedTarget;
      const scanActive = Boolean(dRes?.scanning);
      const unscannedInSight = Boolean(lt?.active && (lt.stage ?? 0) < 2);
      if (ui.scanActive !== scanActive) {
        ui.scanActive = scanActive;
        el.btnScan.classList.toggle('is-active', scanActive);
        el.btnScan.dataset.tip = scanActive ? 'Scanning specimen…' : 'Optical Scan (Hold V)';
      }
      if (ui.scanPulse !== unscannedInSight) {
        ui.scanPulse = unscannedInSight;
        el.btnScan.classList.toggle('is-pulse', unscannedInSight);
      }
    }

    // 6. Bottom-left Dock: Active Weapon Icon Medallion (X)
    if (cState) {
      const wId = cState.weaponId || 'osmotic_pulse';
      const wName = cState.weaponName || 'Enzyme Pulse';
      if (ui.weaponKey !== `${wId}|${wName}`) {
        ui.weaponKey = `${wId}|${wName}`;
        el.btnWeapon.dataset.tip = `${wName} (X · B cycles)`;
        el.weaponIco.innerHTML = wId === 'osmotic_pulse'
          ? safeGlyph(getHudGlyph, 'weapon_lyse', 21)
          : safeGlyph(getNodeGlyph, wId, 22);
      }
      const cdMax = Math.max(cState.weaponMaxCooldown || 1, 0.05);
      const cdFrac = clamp((cState.weaponCooldown || 0) / cdMax, 0, 1);
      const cooling = cdFrac > 0.01;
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

    // 7. Bottom-left Dock: Form Silhouette Medallion (1–4)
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
          ui.formKey = fKey;
          el.formIco.innerHTML = safeGlyph(getFormGlyph, fId, 21);
          el.btnForm.dataset.tip = wallLocked
            ? 'Form locked: Peptidoglycan Wall active'
            : `Form: ${FORM_LABELS[fId] || 'Rod'} (1–4 · click to cycle)`;
        }
        if (ui.formDisabled !== wallLocked) {
          ui.formDisabled = wallLocked;
          el.btnForm.classList.toggle('is-disabled', wallLocked);
        }
      }
    }

    // 8. Bottom-left Dock: Optical Probe Mode (Tab)
    const inspectOn = Boolean(player?.inspect);
    if (ui.inspectOn !== inspectOn) {
      ui.inspectOn = inspectOn;
      el.btnInspect.classList.toggle('is-active', inspectOn);
      el.btnInspect.dataset.tip = inspectOn ? 'Exit Optical Probe (Tab)' : 'Optical Probe Mode (Tab)';
    }

    // 9. Center-bottom Contextual Vitals, Division & Visual Post-Engulf Choice
    if (cState) {
      const dead = Boolean(cState.dead);
      const maxInt = Math.max(1, cState.maxIntegrity || 100);
      const intPct = Math.round(clamp((cState.integrity / maxInt) * 100, 0, 100));
      const uvPct = Math.round(clamp((cState.uvStress || 0) * 100, 0, 100));
      const middayUv = (dayState?.uv ?? 0) > 0.35;
      const showInt = !dead && intPct < 99;
      const showUv = !dead && uvPct > 10;
      const showShade = !dead && Boolean(cState.inShade) && middayUv;
      const sisters = !dead ? (ecosystem?.getSisterCount?.() ?? 0) : 0;
      const showSisters = sisters > 0;
      const hasVitals = showInt || showUv || showShade;
      const showStrip = hasVitals || showSisters;
      if (ui.showStrip !== showStrip) {
        ui.showStrip = showStrip;
        el.vitalsStrip.classList.toggle('is-vis', showStrip);
      }
      if (showStrip) {
        if (ui.showInt !== showInt) {
          ui.showInt = showInt;
          el.intMeter.classList.toggle('is-hidden', !showInt);
        }
        if (showInt && ui.intPct !== intPct) {
          ui.intPct = intPct;
          el.intVal.textContent = `${intPct}%`;
          el.intFill.style.transform = `scaleX(${(intPct / 100).toFixed(2)})`;
          el.intMeter.classList.toggle('is-warn', intPct < 65 && intPct >= 35);
          el.intMeter.classList.toggle('is-crit', intPct < 35);
        }
        if (ui.showUv !== showUv) {
          ui.showUv = showUv;
          el.uvMeter.classList.toggle('is-hidden', !showUv);
        }
        if (showUv && ui.uvPct !== uvPct) {
          ui.uvPct = uvPct;
          el.uvVal.textContent = `${uvPct}%`;
          el.uvFill.style.transform = `scaleX(${(uvPct / 100).toFixed(2)})`;
        }
        if (ui.showShade !== showShade) {
          ui.showShade = showShade;
          el.shadeTag.classList.toggle('is-vis', showShade);
        }
        if (ui.sisters !== sisters) {
          ui.sisters = sisters;
          el.sisterTag.classList.toggle('is-vis', showSisters);
          if (showSisters) el.sisterTag.textContent = `+${sisters} Kin`;
        }
        if (ui.sisterSep !== hasVitals) {
          ui.sisterSep = hasVitals;
          el.sisterTag.classList.toggle('has-sep', hasVitals);
        }
      }

      // 10. Division Ready pill
      const showDivide = Boolean(evoState?.canDivide) && !dead;
      if (ui.showDivide !== showDivide) {
        ui.showDivide = showDivide;
        el.dividePill.classList.toggle('is-vis', showDivide);
      }

      // 11. 3-Medallion Post-Engulf Choice
      const cp = !dead ? cState.choicePending : null;
      const showChoice = Boolean(cp);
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
          el.choiceDissect.disabled = !canDissect;
          el.choiceDissect.title = canDissect
            ? 'Dissect & extract DNA + unlock knowledge discount'
            : 'Unlock Dissect & Sequence in Defence tree';
        }
        const canKeep = Boolean(cp.canKeep);
        if (ui.canKeep !== canKeep) {
          ui.canKeep = canKeep;
          el.choiceKeep.disabled = !canKeep;
          el.choiceKeep.title = canKeep
            ? 'Keep alive as a photosynthetic endosymbiont'
            : 'Unlock Keep-Not-Digest (eligible phototrophs)';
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

      // 12. Visual-First Microscopy Lysis Autopsy Modal
      if (ui.dead !== dead) {
        ui.dead = dead;
        el.autopsy.classList.toggle('is-vis', dead);
        if (dead) {
          this.closePopovers();
          const gen = evoState?.generation ?? 1;
          el.autoGen.textContent = `Gen ${gen}`;
          el.autoCause.textContent = cState.causeOfDeath || 'Membrane lysis ended this lineage branch.';
          const hint = cState.counterHint || {};
          this._autopsyHintNodeId = hint.nodeId || null;
          el.autoHintName.textContent = hint.nodeName || 'Hopanoid Stiffener / Ribosome Fleet';
          el.autoHintReason.textContent = hint.reason || 'Reinforce membrane armour or energy capacity before re-engaging.';
          el.autoHintGlyph.innerHTML = safeGlyph(getNodeGlyph, hint.nodeId || 'hopanoid_stiffener', 36);

          const specId = AUTOPSY_SPECIMEN_BY_HINT[hint.nodeId] || null;
          const specEntry = specId ? discovery?.getEntry?.(specId) : null;
          if (specEntry?.thumbnail) {
            el.autoPlate.innerHTML = `<img alt="${specEntry.name || 'Attacker'}" src="${specEntry.thumbnail}" />`;
          } else {
            el.autoPlate.innerHTML = safeGlyph(getHudGlyph, 'integrity', 38);
          }

          el.autoKills.textContent = String(cState.kills || 0);
          el.autoEngulf.textContent = String(cState.engulfedOrganisms || 0);
          const dStats = discovery?.getStats?.();
          el.autoCodex.textContent = dStats ? `${dStats.scanned}/${dStats.total}` : '0/23';
          el.autoEdna.textContent = String(Math.round(cState.ednaCollected || 0));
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
    for (const m of [this.atpArc, this.pmfArc, this.bar]) m.material.dispose();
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
const _f = new THREE.Vector3();
const _l = new THREE.Vector3();
const _n = new THREE.Vector3();
const _s = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _inv = new THREE.Matrix4();
const _ends = new Float64Array(4);
const _actBuf = { frac: 0.5, text: 'Active' };
