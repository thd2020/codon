import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { envUniforms } from './env-state.js';

// The final look of the world: tone mapping, lightweight 2-mip bloom, the light the cells share
// with the water, 24-hour optical Day/Night palettes, and the fused tone-mapped lens grade.
//
// Colours of the drop are chosen as DISPLAY colours (what you should see on screen). sceneColor()
// turns one into the scene-linear value that shows exactly that after Khronos PBR Neutral tone
// mapping, so pale water stays pale and luminous instead of going grey.

const TONE = { AgX: THREE.AgXToneMapping, ACES: THREE.ACESFilmicToneMapping, Neutral: THREE.NeutralToneMapping };

// Display colours of the morning wet-mount drop (sRGB hex): luminous sea-foam meniscus overhead,
// rich glacial-teal mid-water (~36-46% luma) so translucent membranes & backlit SSS pop naturally,
// and deep shadowed forest-teal below hinting at the leaf cuticle.
const DROP = {
  meniscus: 0xaed4cb, // luminous sunlit underside of the meniscus overhead
  sky: 0x679d9c, // the drop's upper translucent optical body
  horizon: 0x3d6e73, // looking level: also the fog colour, so distance melts into rich teal depth
  haze: 0x4b777d, // subtle oblique scattered mist band just below level
  deep: 0x1a3e46, // deep botanical teal below
  abyss: 0x0c2129, // dark shadowed leaf floor far below
  sun: 0xfff0d4,
};

const START = 0.76; // the Neutral curve's shoulder (0.8 - 0.04)
const DESAT = 0.15;

// Inverse of three.js NeutralToneMapping (Khronos PBR Neutral), exact: a display colour -> the
// scene-linear colour that tone-maps to it at this exposure. For other curves it is a plain
// sRGB -> linear conversion. `out` (optional) receives the result instead of a new Color.
const _sc = new THREE.Color();
const _sv = [0, 0, 0];
export function sceneColor(hex, gain = 1, out = null) {
  const c = _sc.set(hex); // linear
  const v = _sv;
  v[0] = c.r;
  v[1] = c.g;
  v[2] = c.b;
  if (LOOK.toneMapping === 'Neutral') {
    // Pure display white is never reached by the curve: cap it just below.
    const cap = Math.min(0.97 / Math.max(v[0], v[1], v[2], 1e-6), 1);
    for (let i = 0; i < 3; i++) v[i] *= cap;
    const P = Math.max(v[0], v[1], v[2]);
    if (P >= START) {
      const d = 1 - START;
      const peak = (d * d) / (1 - P) - d + START;
      const g = 1 - 1 / (DESAT * (peak - P) + 1);
      for (let i = 0; i < 3; i++) v[i] = ((v[i] - g * P) / (1 - g)) * (peak / P);
    }
    const m = Math.min(v[0], v[1], v[2]);
    const offset = m + 0.04 >= 0.08 ? 0.04 : Math.sqrt(Math.max(m, 0) / 6.25) - m;
    for (let i = 0; i < 3; i++) v[i] += offset;
  }
  return (out ?? new THREE.Color()).setRGB(v[0], v[1], v[2]).multiplyScalar(gain / LOOK.exposure);
}

export const LOOK = {
  toneMapping: 'Neutral',
  exposure: 1,
  // Optical halation on sunlit caustics, backlit rims, micro-glints, and nocturnal bioluminescence.
  bloom: { strength: 0.24, radius: 0.34, threshold: 1.45 },
  // The microscope lens grade (display space, fused right after Neutral tone mapping + sRGB OETF).
  lens: {
    lift: [0.05, 0.13, 0.16], // deep velvety glacial-teal floor (never washed-out pastel)
    liftAmount: 0.018,
    warmth: 0.022, // subtle sunlit highlight warmth
    contrast: 0.14, // filmic S-curve on mid-tones for wet-mount clarity
    saturation: 0.08, // gentle natural saturation on living pigments
    clarity: 0.55, // local micro-contrast on luma (4 diagonal px), skipped below quality 0.55
    vignette: 0.17, // dark microscope optical-barrel framing by day, deeper at night
    dispersion: 1.55, // subtle optical chromatic aberration at lens periphery only
    grain: 0.011, // fine organic sensor micro-grain
  },
  drop: DROP,
  sunDir: new THREE.Vector3(0.35, 1, 0.45).normalize(),
  cellEnvironment: null, // filled below, once sceneColor can run
};

// What the films mirror overhead in the morning: the luminous meniscus window.
const FILM_SKY = 0xd2ece4;
DROP.film = FILM_SKY;
DROP.light = 0.96;
DROP.night = 0.0;
DROP.emit = 0.18;
DROP.uv = 0.42;

// ---------------------------------------------------------------------------------------------
// Six rich Wet-Mount Oblique / Dark-Field Day/Night optical palettes (display sRGB).
// ---------------------------------------------------------------------------------------------
export const MIDNIGHT = {
  meniscus: 0x0e2433,
  sky: 0x091926,
  horizon: 0x06131f,
  haze: 0x0c1a2e,
  deep: 0x030a12,
  abyss: 0x02060c,
  sun: 0x8cc2e8,
  film: 0x224b64,
  sunDir: [-0.25, 0.72, -0.35],
  light: 0.14,
  night: 1.0,
  emit: 1.15,
  uv: 0.0,
  lens: { lift: [0.03, 0.08, 0.13], liftAmount: 0.015, warmth: -0.02 },
};

// First light of morning (display sRGB): cool slate-indigo water warming along the eastern glow.
export const DAWN = {
  meniscus: 0x8ca9b8,
  sky: 0x5c7c92,
  horizon: 0x3b586e,
  haze: 0x585d7a,
  deep: 0x1b3042,
  abyss: 0x101c2d,
  sun: 0xffcfa3,
  film: 0xb8cddb,
  sunDir: [0.35, 0.12, 0.45],
  light: 0.72,
  night: 0.18,
  emit: 0.38,
  uv: 0.12,
  lens: { lift: [0.08, 0.11, 0.17], liftAmount: 0.022, warmth: 0.012 },
};

export const MORNING = {
  ...DROP,
  sunDir: [0.35, 1.0, 0.45],
  light: 0.96,
  night: 0.0,
  emit: 0.18,
  uv: 0.42,
  lens: { lift: [...LOOK.lens.lift], liftAmount: LOOK.lens.liftAmount, warmth: LOOK.lens.warmth },
};

export const NOON = {
  meniscus: 0xc2e3db,
  sky: 0x72aba9,
  horizon: 0x437a80,
  haze: 0x51838a,
  deep: 0x1e4a54,
  abyss: 0x0f2a34,
  sun: 0xfff8e8,
  film: 0xe2f5ef,
  sunDir: [0.12, 0.99, 0.14],
  light: 1.0,
  night: 0.0,
  emit: 0.14,
  uv: 1.0,
  lens: { lift: [0.05, 0.14, 0.18], liftAmount: 0.014, warmth: 0.018 },
};

export const GOLDEN = {
  meniscus: 0xd4bea0,
  sky: 0x7c8c85,
  horizon: 0x4b6366,
  haze: 0x6b676e,
  deep: 0x20383e,
  abyss: 0x112029,
  sun: 0xffbe7a,
  film: 0xe8d9c2,
  sunDir: [-0.62, 0.34, 0.42],
  light: 0.84,
  night: 0.08,
  emit: 0.3,
  uv: 0.25,
  lens: { lift: [0.10, 0.11, 0.13], liftAmount: 0.02, warmth: 0.042 },
};

export const DUSK = {
  meniscus: 0x2c425e,
  sky: 0x1e324a,
  horizon: 0x152538,
  haze: 0x272a4a,
  deep: 0x0b1624,
  abyss: 0x070d1a,
  sun: 0xf0936a,
  film: 0x47617f,
  sunDir: [-0.72, 0.1, 0.28],
  light: 0.36,
  night: 0.68,
  emit: 0.78,
  uv: 0.02,
  lens: { lift: [0.05, 0.08, 0.14], liftAmount: 0.018, warmth: 0.01 },
};

export const DAY_PALETTES = { MIDNIGHT, DAWN, MORNING, NOON, GOLDEN, DUSK };

const DAY_STOPS = [
  [0.0, MIDNIGHT],
  [4.2, MIDNIGHT],
  [6.0, DAWN],
  [9.5, MORNING],
  [13.0, NOON],
  [17.5, GOLDEN],
  [19.8, DUSK],
  [21.8, MIDNIGHT],
  [24.0, MIDNIGHT],
];

const KEYS = ['meniscus', 'sky', 'horizon', 'haze', 'deep', 'abyss', 'sun', 'film'];
// Two display hex colours mixed in display space.
export function lerpHex(a, b, s) {
  let out = 0;
  for (const sh of [16, 8, 0]) {
    const ca = (a >> sh) & 255, cb = (b >> sh) & 255;
    out |= Math.round(ca + (cb - ca) * s) << sh;
  }
  return out;
}
const asDir = (d, out = new THREE.Vector3()) => (Array.isArray(d) ? out.set(d[0], d[1], d[2]) : out.copy(d)).normalize();
const _da = new THREE.Vector3(), _db = new THREE.Vector3();

// A drop between two palettes (s: 0 = a, 1 = b), lerped in display colour and returned as display
// hex, with the sun's direction, optical scalars (light/night/emit/uv) and lens grade lift/warmth.
// `out` (optional): an object from an earlier call to fill in again (zero allocation per frame).
export function lerpDrop(a, b, s, out = null) {
  s = THREE.MathUtils.clamp(s, 0, 1);
  out ??= {};
  const la = a.lens ?? LOOK.lens, lb = b.lens ?? LOOK.lens;
  for (let idx = 0; idx < KEYS.length; idx++) {
    const k = KEYS[idx];
    const ha = a[k] ?? DROP[k], hb = b[k] ?? DROP[k];
    if (s >= 1) out[k] = hb;
    else if (s <= 0) out[k] = ha;
    else out[k] = lerpHex(ha, hb, s);
  }
  const da = asDir(a.sunDir ?? LOOK.sunDir, _da), db = asDir(b.sunDir ?? LOOK.sunDir, _db);
  out.sunDir ??= new THREE.Vector3();
  out.sunDir.copy(s >= 1 ? db : s <= 0 ? da : da.lerp(db, s).normalize());
  const aLight = a.light ?? 1, bLight = b.light ?? 1;
  const aNight = a.night ?? 0, bNight = b.night ?? 0;
  const aEmit = a.emit ?? 0.18, bEmit = b.emit ?? 0.18;
  const aUv = a.uv ?? 0.25, bUv = b.uv ?? 0.25;
  out.light = aLight + (bLight - aLight) * s;
  out.night = aNight + (bNight - aNight) * s;
  out.emit = aEmit + (bEmit - aEmit) * s;
  out.uv = aUv + (bUv - aUv) * s;
  out.lens ??= { lift: [0, 0, 0], liftAmount: 0, warmth: 0 };
  for (let i = 0; i < 3; i++) out.lens.lift[i] = la.lift[i] + (lb.lift[i] - la.lift[i]) * s;
  out.lens.liftAmount = la.liftAmount + (lb.liftAmount - la.liftAmount) * s;
  out.lens.warmth = la.warmth + (lb.warmth - la.warmth) * s;
  return out;
}

// Smoothly samples the 24-hour optical Day/Night palette wrapping 0..24h with zero allocations
// when `out` is reused across frames.
export function sampleDayPalette(hour, out = null) {
  const h = ((Number.isFinite(hour) ? hour : 10) % 24 + 24) % 24;
  let i = 0;
  while (i < DAY_STOPS.length - 2 && h >= DAY_STOPS[i + 1][0]) i++;
  const [h0, p0] = DAY_STOPS[i];
  const [h1, p1] = DAY_STOPS[i + 1];
  const t = h1 > h0 ? THREE.MathUtils.clamp((h - h0) / (h1 - h0), 0, 1) : 0;
  const s = t * t * (3 - 2 * t);
  return lerpDrop(p0, p1, s, out);
}

// Puts a drop (from sampleDayPalette, lerpDrop, or LOOK.drop itself) on everything that shows it:
// shared envUniforms, the water's dome/fog/sun, CellPass's environment, and the lens grade.
const _env = { sunDir: new THREE.Vector3(), sunColor: new THREE.Color(), sky: new THREE.Color(), deep: new THREE.Color(), fogColor: new THREE.Color() };
export function applyDrop(drop, { water = null, cellPass = null, lens = null } = {}) {
  const sunDir = drop.sunDir ? asDir(drop.sunDir, _env.sunDir) : _env.sunDir.copy(LOOK.sunDir);
  _env.sunColor.set(drop.sun ?? DROP.sun);
  sceneColor(drop.film ?? FILM_SKY, 1, _env.sky);
  sceneColor(drop.deep ?? DROP.deep, 1, _env.deep);
  sceneColor(drop.horizon ?? DROP.horizon, 1, _env.fogColor);

  // Sync shared live environment uniforms in-place (zero allocation).
  envUniforms.uSunDir.value.copy(sunDir);
  envUniforms.uSunColor.value.copy(_env.sunColor);
  sceneColor(drop.sky ?? DROP.sky, 1, envUniforms.uSky.value);
  envUniforms.uMid.value.copy(_env.fogColor);
  envUniforms.uDeep.value.copy(_env.deep);
  envUniforms.uFog.value.copy(_env.fogColor);
  if (drop.light !== undefined) envUniforms.uLight.value = drop.light;
  else envUniforms.uLight.value = 1.0;
  if (drop.night !== undefined) envUniforms.uNight.value = drop.night;
  else envUniforms.uNight.value = 0.0;
  if (drop.emit !== undefined) envUniforms.uEmit.value = drop.emit;
  else envUniforms.uEmit.value = 0.18;
  if (drop.uv !== undefined) envUniforms.uUv.value = drop.uv;

  water?.setPalette(drop, sunDir);
  if (cellPass) cellPass.setEnvironment(_env);
  if (lens?.uniforms) {
    const L = drop.lens ?? LOOK.lens;
    lens.uniforms.uLift.value.set(L.lift[0], L.lift[1], L.lift[2]);
    lens.uniforms.uLiftAmount.value = L.liftAmount;
    lens.uniforms.uWarmth.value = L.warmth;
  }
}

// What CellPass needs to light and fog cells exactly like the water (scene-linear colours, so they
// match the dome and FogExp2 after tone mapping).
LOOK.cellEnvironment = {
  sunDir: LOOK.sunDir.clone(),
  sunColor: new THREE.Color(DROP.sun),
  sky: sceneColor(FILM_SKY), // what the films reflect from overhead: the meniscus with its light
  deep: sceneColor(DROP.deep),
  fogColor: sceneColor(DROP.horizon),
  fogDensity: 0.02,
  window: { cosIn: 0.9865, cosOut: 0.9845, gain: 0.52 },
  sun: { power: 3200, gain: 6.5, glowPower: 22, glowGain: 0.24 },
};

// Applies LOOK to the renderer and, when given, the passes that read it.
export function applyLook(renderer, { cellPass, bloom, lens } = {}) {
  renderer.toneMapping = TONE[LOOK.toneMapping] ?? THREE.NeutralToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;
  if (cellPass) cellPass.setEnvironment(LOOK.cellEnvironment);
  if (bloom) {
    bloom.strength = LOOK.bloom.strength;
    bloom.radius = LOOK.bloom.radius;
    bloom.threshold = LOOK.bloom.threshold;
    if (bloom.bloomTintColors) bloom.bloomTintColors.forEach((c) => c.set(1.0, 0.95, 0.88));
  }
  if (lens) {
    const u = lens.uniforms;
    const L = LOOK.lens;
    u.uExposure.value = LOOK.exposure;
    u.uLift.value.set(...L.lift);
    u.uLiftAmount.value = L.liftAmount;
    u.uWarmth.value = L.warmth;
    u.uContrast.value = L.contrast;
    u.uSaturation.value = L.saturation;
    u.uClarity.value = L.clarity;
    u.uVignette.value = L.vignette;
    u.uDispersion.value = L.dispersion;
    u.uGrain.value = L.grain;
  }
}

// ---------------------------------------------------------------------------------------------
// FastBloomPass: lightweight 2-mip HalfFloatType Dual-Kawase bloom (4 tiny draws instead of
// UnrealBloomPass's 13 passes & 11 FBOs). Exposes .enabled, .strength, .threshold, .radius and
// .bloomTintColors so intro.js and applyLook remain 100% compatible.
// ---------------------------------------------------------------------------------------------
const quadVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const bloomBrightFrag = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel;
  uniform float uThreshold;
  varying vec2 vUv;
  vec3 softPrefilter(vec3 c, float th) {
    float br = max(c.r, max(c.g, c.b));
    float knee = th * 0.35 + 0.05;
    float soft = clamp(br - th + knee, 0.0, 2.0 * knee);
    soft = (soft * soft) / (4.0 * knee + 1e-4);
    float contrib = max(soft, br - th) / max(br, 1e-4);
    return max(c * contrib, 0.0);
  }
  void main() {
    vec2 o = uTexel;
    vec3 c = (
      softPrefilter(texture2D(tDiffuse, vUv + vec2(-o.x, -o.y)).rgb, uThreshold) +
      softPrefilter(texture2D(tDiffuse, vUv + vec2( o.x, -o.y)).rgb, uThreshold) +
      softPrefilter(texture2D(tDiffuse, vUv + vec2(-o.x,  o.y)).rgb, uThreshold) +
      softPrefilter(texture2D(tDiffuse, vUv + vec2( o.x,  o.y)).rgb, uThreshold)
    ) * 0.25;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const bloomBlurFrag = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uOffset;
  varying vec2 vUv;
  void main() {
    vec2 o = uOffset;
    vec3 c = texture2D(tDiffuse, vUv).rgb * 0.25;
    c += texture2D(tDiffuse, vUv + vec2(-o.x, -o.y)).rgb * 0.1875;
    c += texture2D(tDiffuse, vUv + vec2( o.x, -o.y)).rgb * 0.1875;
    c += texture2D(tDiffuse, vUv + vec2(-o.x,  o.y)).rgb * 0.1875;
    c += texture2D(tDiffuse, vUv + vec2( o.x,  o.y)).rgb * 0.1875;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const bloomBlendFrag = /* glsl */ `
  uniform sampler2D tBloom;
  uniform float uStrength;
  uniform vec3 uTint;
  varying vec2 vUv;
  void main() {
    gl_FragColor = vec4(texture2D(tBloom, vUv).rgb * uTint * uStrength, 1.0);
  }
`;

export class FastBloomPass extends Pass {
  constructor(resolution, strength = LOOK.bloom.strength, radius = LOOK.bloom.radius, threshold = LOOK.bloom.threshold) {
    super();
    this.strength = strength;
    this.radius = radius;
    this.threshold = threshold;
    this.needsSwap = false;
    this.bloomTintColors = [new THREE.Color(1.0, 0.93, 0.84)];

    const w = Math.max(2, Math.floor((resolution?.x ?? 256) / 4));
    const h = Math.max(2, Math.floor((resolution?.y ?? 256) / 4));
    const opts = { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false };
    this.rt1 = new THREE.WebGLRenderTarget(w, h, opts);
    this.rt2 = new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), opts);

    this._brightMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1 / (w * 4), 1 / (h * 4)) }, uThreshold: { value: threshold } },
      vertexShader: quadVertex,
      fragmentShader: bloomBrightFrag,
      depthTest: false,
      depthWrite: false,
    });
    this._blurMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uOffset: { value: new THREE.Vector2(1 / w, 1 / h) } },
      vertexShader: quadVertex,
      fragmentShader: bloomBlurFrag,
      depthTest: false,
      depthWrite: false,
    });
    this._blendMat = new THREE.ShaderMaterial({
      uniforms: { tBloom: { value: null }, uStrength: { value: strength }, uTint: { value: this.bloomTintColors[0] } },
      vertexShader: quadVertex,
      fragmentShader: bloomBlendFrag,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._quad = new FullScreenQuad(this._brightMat);
  }

  setSize(width, height) {
    const w = Math.max(2, Math.floor(width / 4));
    const h = Math.max(2, Math.floor(height / 4));
    this.rt1.setSize(w, h);
    this.rt2.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
    this._brightMat.uniforms.uTexel.value.set(1 / Math.max(1, width), 1 / Math.max(1, height));
  }

  render(renderer, writeBuffer, readBuffer) {
    if (this.strength <= 0.001) return;
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    const spread = 1.0 + this.radius * 3.5;

    // 1. Quarter-res bright extract + box downsample
    this._brightMat.uniforms.tDiffuse.value = readBuffer.texture;
    this._brightMat.uniforms.uThreshold.value = this.threshold;
    this._quad.material = this._brightMat;
    renderer.setRenderTarget(this.rt1);
    this._quad.render(renderer);

    // 2. Eighth-res Kawase downsample blur
    this._blurMat.uniforms.tDiffuse.value = this.rt1.texture;
    this._blurMat.uniforms.uOffset.value.set(spread / this.rt1.width, spread / this.rt1.height);
    this._quad.material = this._blurMat;
    renderer.setRenderTarget(this.rt2);
    this._quad.render(renderer);

    // 3. Quarter-res Kawase upsample blur
    this._blurMat.uniforms.tDiffuse.value = this.rt2.texture;
    this._blurMat.uniforms.uOffset.value.set((spread * 1.35) / this.rt2.width, (spread * 1.35) / this.rt2.height);
    renderer.setRenderTarget(this.rt1);
    this._quad.render(renderer);

    // 4. Additive halation blend back onto HDR readBuffer
    this._blendMat.uniforms.tBloom.value = this.rt1.texture;
    this._blendMat.uniforms.uStrength.value = this.strength;
    this._quad.material = this._blendMat;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this._quad.render(renderer);

    renderer.autoClear = prevAutoClear;
  }

  dispose() {
    this.rt1.dispose();
    this.rt2.dispose();
    this._brightMat.dispose();
    this._blurMat.dispose();
    this._blendMat.dispose();
    this._quad.dispose();
  }
}

// ---------------------------------------------------------------------------------------------
// Fused Output + Lens Grade Shader.
// Runs directly on scene-linear HDR from CellPass/FrontPass/FastBloomPass, applying Khronos PBR
// Neutral tone mapping + sRGB OETF (eliminating the separate OutputPass fullscreen pass & FBO swap)
// followed by Codon's high-key / nocturnal lens grade.
// When uQuality < 0.55, skips clarity & chromatic dispersion completely (1 texture fetch vs 11).
// ---------------------------------------------------------------------------------------------
export const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uExposure: { value: LOOK.exposure },
    uQuality: { value: 1.0 },
    uNight: { value: 0.0 },
    uHitPulse: { value: 0.0 },
    uLift: { value: new THREE.Vector3(...LOOK.lens.lift) },
    uLiftAmount: { value: LOOK.lens.liftAmount },
    uWarmth: { value: LOOK.lens.warmth },
    uContrast: { value: LOOK.lens.contrast },
    uSaturation: { value: LOOK.lens.saturation },
    uClarity: { value: LOOK.lens.clarity },
    uVignette: { value: LOOK.lens.vignette },
    uDispersion: { value: LOOK.lens.dispersion },
    uGrain: { value: LOOK.lens.grain },
    uFlash: { value: 0 }, // 0..1 toward white over the whole frame (the opening's crossing)
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uExposure, uQuality, uNight, uHitPulse;
    uniform vec2 uRes;
    uniform vec3 uLift;
    uniform float uLiftAmount, uWarmth, uContrast, uSaturation, uClarity, uVignette, uDispersion, uGrain, uFlash;
    varying vec2 vUv;

    float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

    // Khronos PBR Neutral tone mapping + linearToOutputTexel sRGB OETF (matches Three.js OutputPass).
    vec3 toDisplay(vec3 color) {
      const float StartCompression = 0.76;
      const float Desaturation = 0.15;
      color = max(color * uExposure, vec3(0.0));
      float x = min(color.r, min(color.g, color.b));
      float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
      color -= offset;
      float peak = max(color.r, max(color.g, color.b));
      if (peak >= StartCompression) {
        float d = 1.0 - StartCompression;
        float newPeak = 1.0 - d * d / (peak + d - StartCompression);
        color *= newPeak / peak;
        float g = 1.0 - 1.0 / (Desaturation * (peak - newPeak) + 1.0);
        color = mix(color, vec3(newPeak), g);
      }
      color = clamp(color, 0.0, 1.0);
      return mix(pow(color, vec3(0.41666)) * 1.055 - vec3(0.055), color * 12.92, vec3(lessThanEqual(color, vec3(0.0031308))));
    }

    void main() {
      vec2 px = 1.0 / max(uRes, vec2(1.0));
      vec2 c = vUv - 0.5;
      float aspect = uRes.x / max(uRes.y, 1.0);
      vec2 ca = c * vec2(aspect, 1.0);
      float r = length(ca) / length(vec2(aspect, 1.0) * 0.5); // 0 centre, 1 corner

      vec3 col;
      if (uQuality < 0.55) {
        // Low / eco fast path: single texture fetch, no dispersion or clarity ring.
        col = toDisplay(texture2D(tDiffuse, vUv).rgb);
      } else {
        // Colour separation at corners (and briefly intensified on combat hit).
        float disp = uDispersion + uHitPulse * 4.5;
        vec2 off = normalize(c + 1e-6) * px * disp * (smoothstep(0.45, 1.0, r) * r + uHitPulse * 0.35 * r);
        vec3 hdr = disp > 0.01 && (r > 0.44 || uHitPulse > 0.01)
          ? vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b)
          : texture2D(tDiffuse, vUv).rgb;
        col = toDisplay(hdr);

        // Precomputed 4-tap diagonal clarity ring (4 px radius, zero trig in shader).
        if (uClarity > 0.01) {
          vec2 d = px * 2.8284271;
          float lb = (
            luma(toDisplay(texture2D(tDiffuse, vUv + vec2( d.x,  d.y)).rgb)) +
            luma(toDisplay(texture2D(tDiffuse, vUv + vec2(-d.x,  d.y)).rgb)) +
            luma(toDisplay(texture2D(tDiffuse, vUv + vec2(-d.x, -d.y)).rgb)) +
            luma(toDisplay(texture2D(tDiffuse, vUv + vec2( d.x, -d.y)).rgb))
          ) * 0.25;
          float dl = luma(col) - lb;
          col += clamp(dl, -0.025, 0.025) * (1.0 - smoothstep(0.015, 0.06, abs(dl))) * uClarity;
          col = max(col, 0.0);
        }
      }

      float l = luma(col);
      // Gentle S-curve around the middle: definition without muddying night darks or pale water.
      float ls = l + uContrast * (l - 0.5) * (1.0 - abs(l * 2.0 - 1.0)) * 2.0;
      col *= ls / max(l, 1e-4);
      l = ls;

      // Purity for saturated biology (and nocturnal bioluminescence); neutral water untouched.
      float chroma = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
      float satBoost = uSaturation + uNight * 0.1;
      col = mix(vec3(l), col, 1.0 + satBoost * smoothstep(0.14, 0.42, chroma));

      // Subtle shadow floor lift, dampened further at night so dark-field abyss stays velvety.
      float effLift = uLiftAmount * mix(1.0, 0.45, uNight);
      col = mix(col, uLift, effLift * pow(1.0 - clamp(l, 0.0, 1.0), 2.5));
      col *= 1.0 + uWarmth * (1.0 - uNight) * smoothstep(0.76, 1.0, l) * vec3(1.0, 0.25, -0.75);

      // Dark optical microscope-barrel vignette: frames the specimen softly by day and deepens at night.
      vec3 vigTarget = mix(vec3(0.04, 0.11, 0.14), vec3(0.01, 0.04, 0.07), uNight);
      float vigAmt = mix(uVignette, uVignette * 1.65, uNight);
      col = mix(col, vigTarget, vigAmt * smoothstep(0.42, 1.18, r));

      // Subtle tactile combat impact vignette pulse (viscous, zero camera shake).
      if (uHitPulse > 0.005) {
        col = mix(col, vec3(0.76, 0.22, 0.36), uHitPulse * 0.24 * smoothstep(0.32, 1.08, r));
      }

      // Fine monochrome grain to eliminate banding in smooth water gradients.
      vec2 g = floor(vUv * uRes) + fract(uTime * 7.13) * vec2(97.0, 57.0);
      float n = fract(sin(dot(g, vec2(12.9898, 78.233))) * 43758.5453) + fract(sin(dot(g + 17.0, vec2(39.346, 11.135))) * 24634.6345) - 1.0;
      col += n * uGrain * (0.4 + 0.6 * (1.0 - abs(l * 2.0 - 1.0)));

      // The flash limit: never brighter than 0.9 of display white.
      col = mix(col, max(col, vec3(0.9)), clamp(uFlash, 0.0, 1.0));
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

// The fused Output + Lens pass, keeping resolution, exposure, and hit-pulse decay in step.
export class LensPass extends ShaderPass {
  constructor() {
    super(LensShader);
    // Link shared live quality & night uniforms by reference.
    this.uniforms.uQuality = envUniforms.uQuality;
    this.uniforms.uNight = envUniforms.uNight;
    this.material.uniforms.uQuality = envUniforms.uQuality;
    this.material.uniforms.uNight = envUniforms.uNight;
  }

  setSize(width, height) {
    this.uniforms.uRes.value.set(Math.max(1, width), Math.max(1, height));
  }

  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    this.uniforms.uExposure.value = renderer.toneMappingExposure ?? LOOK.exposure;
    const hp = this.uniforms.uHitPulse.value;
    if (hp > 0.001) {
      const dt = Math.min(Math.max(deltaTime || 1 / 60, 0), 0.05);
      const next = hp * Math.exp(-dt * 7.5);
      this.uniforms.uHitPulse.value = next < 0.001 ? 0 : next;
    }
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}

// The scene's first render, remembering which depth texture it drew into, so later passes (the
// particles in front of the cells) can be hidden behind opaque meshes.
class ScenePass extends RenderPass {
  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    this.depthTexture = this.renderToScreen ? null : readBuffer.depthTexture;
  }
}

const QUALITY_TIERS = {
  high: { quality: 1.0, bloom: true },
  balanced: { quality: 0.72, bloom: true },
  eco: { quality: 0.48, bloom: false },
  potato: { quality: 0.35, bloom: false },
};

// Builds the lean post-FX pipeline:
//   scene (HDR, with depth) -> cells (CellPass) -> water in front of cells
//   -> lightweight 2-mip FastBloomPass (toggleable) -> fused Output+LensPass (tone map + sRGB + grade).
export function composeLook(composer, renderer, { scene, camera, cellPass = null, water = null } = {}) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const scenePass = new ScenePass(scene, camera);
  composer.addPass(scenePass);
  if (cellPass) composer.addPass(cellPass);
  const front = water ? water.frontPass(camera, { depth: () => scenePass.depthTexture }) : null;
  if (front) composer.addPass(front);
  const bloom = new FastBloomPass(size, LOOK.bloom.strength, LOOK.bloom.radius, LOOK.bloom.threshold);
  composer.addPass(bloom);
  const lens = new LensPass();
  composer.addPass(lens);
  applyLook(renderer, { cellPass, bloom, lens });

  let currentTier = 'high';
  const look = {
    scenePass,
    cellPass,
    front,
    bloom,
    output: null, // fused into LensPass (eliminates 1 fullscreen pass & FBO swap)
    lens,
    get qualityTier() {
      return currentTier;
    },
    setQualityTier(tier) {
      const cfg = QUALITY_TIERS[tier] ?? QUALITY_TIERS.balanced;
      currentTier = tier in QUALITY_TIERS ? tier : 'balanced';
      envUniforms.uQuality.value = cfg.quality;
      bloom.enabled = cfg.bloom;
      if (cellPass) cellPass.quality = cfg.quality;
    },
    pulseHit(strength = 0.65) {
      const s = THREE.MathUtils.clamp(strength, 0, 1);
      if (s > lens.uniforms.uHitPulse.value) lens.uniforms.uHitPulse.value = s;
    },
    setNight(night) {
      const n = THREE.MathUtils.clamp(night, 0, 1);
      envUniforms.uNight.value = n;
      // Lower bloom threshold smoothly at night (1.45 -> ~0.70) so bioluminescence gains velvety halation.
      bloom.threshold = LOOK.bloom.threshold * (1 - 0.52 * n);
    },
  };
  return look;
}
