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

// Display colours of the morning wet-mount drop (sRGB hex): sunlit sea-foam meniscus overhead,
// crisp clear aquamarine-jade mid-water so translucent membranes & backlit SSS pop naturally,
// and deep shadowed jade-teal below hinting at the leaf cuticle.
const DROP = {
  meniscus: 0xbce8de, // luminous sunlit underside of the meniscus overhead
  sky: 0x6ab3ad, // the drop's upper translucent optical body
  horizon: 0x3b7d80, // looking level: also the fog colour, melting distance into clear aquamarine-jade
  haze: 0x5a9999, // sparkling oblique scattered mist band around eye level
  deep: 0x184b52, // rich clear jade-teal below
  abyss: 0x0b2932, // dark shadowed botanical floor far below
  sun: 0xffe9b8,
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

// Physically clean solar UV curve: strictly 0 before 08:30 and after 16:30,
// peaking smoothly at 1.0 around solar noon (12:30) so ghost Solar UV warnings never fire at Dawn/Night.
export function computeSolarUv(hour) {
  const h = ((Number.isFinite(hour) ? hour : 10) % 24 + 24) % 24;
  if (h <= 8.5 || h >= 16.5) return 0;
  const u = (h - 12.5) / 4.0;
  const bell = 0.5 + 0.5 * Math.cos(u * Math.PI);
  return Math.pow(bell, 1.15);
}

export const LOOK = {
  toneMapping: 'Neutral',
  exposure: 1,
  // Optical halation on sunlit caustics, backlit rims, micro-glints, and nocturnal bioluminescence.
  bloom: { strength: 0.25, radius: 0.36, threshold: 1.42 },
  // The microscope lens grade (display space, fused right after Neutral tone mapping + sRGB OETF).
  lens: {
    lift: [0.04, 0.14, 0.16], // clear velvety aquamarine-teal floor (never muddy grey)
    liftAmount: 0.018,
    warmth: 0.036, // sparkling golden oblique highlight warmth
    contrast: 0.15, // filmic S-curve on mid-tones for wet-mount clarity
    saturation: 0.10, // natural vibrancy on living pigments & optical water
    clarity: 0.52, // local micro-contrast on in-focus luma (4 diagonal px), skipped below quality 0.55
    vignette: 0.16, // soft microscope optical-barrel framing by day, velvety cobalt at night
    dispersion: 1.45, // subtle optical chromatic aberration at lens periphery only
    grain: 0.011, // fine organic sensor micro-grain
  },
  drop: DROP,
  sunDir: new THREE.Vector3(0.42, 0.86, 0.44).normalize(),
  cellEnvironment: null, // filled below, once sceneColor can run
};

// What the films mirror overhead in the morning: the luminous meniscus window.
const FILM_SKY = 0xdcf5ee;
DROP.film = FILM_SKY;
DROP.light = 0.96;
DROP.night = 0.0;
DROP.emit = 0.18;
DROP.uv = computeSolarUv(9.5);

// ---------------------------------------------------------------------------------------------
// Six dramatic arthouse Wet-Mount Oblique / Dark-Field Day/Night optical palettes (display sRGB).
// ---------------------------------------------------------------------------------------------

// Midnight (~23:00-04:00): velvety dark-field cobalt/Prussian-blue optical depth (#051422 -> #0c283e)
// where bioluminescent Vibrio, rim-lit membranes, and moonlit phase-bright halos glow like jewels.
export const MIDNIGHT = {
  meniscus: 0x163c58,
  sky: 0x0e2d45,
  horizon: 0x0a2136,
  haze: 0x11324c,
  deep: 0x061626,
  abyss: 0x04101d,
  sun: 0x9ad4ff,
  film: 0x326a8e,
  sunDir: [-0.25, 0.72, -0.35],
  light: 0.20,
  night: 1.0,
  emit: 1.28,
  uv: 0.0,
  lens: { lift: [0.025, 0.085, 0.155], liftAmount: 0.042, warmth: -0.024 },
};

// Dawn (~06:00): luminous rose-gold / pale champagne oblique back-scatter over misty glacial
// sea-glass with warm amber-rose shafts and soft lilac-teal shadow depth.
export const DAWN = {
  meniscus: 0xf4d4bc,
  sky: 0x7ea2a8,
  horizon: 0x456f7c,
  haze: 0xb68b84,
  deep: 0x223b4e,
  abyss: 0x132234,
  sun: 0xffc896,
  film: 0xf6dfd0,
  sunDir: [0.68, 0.24, 0.42],
  light: 0.80,
  night: 0.14,
  emit: 0.34,
  uv: 0.0,
  lens: { lift: [0.13, 0.11, 0.15], liftAmount: 0.032, warmth: 0.078 },
};

// Morning (~09:30): crisp, clear wet-mount aquamarine-jade with sparkling golden oblique DIC relief.
export const MORNING = {
  ...DROP,
  sunDir: [0.42, 0.86, 0.44],
  light: 0.96,
  night: 0.0,
  emit: 0.18,
  uv: computeSolarUv(9.5),
  lens: { lift: [...LOOK.lens.lift], liftAmount: LOOK.lens.liftAmount, warmth: LOOK.lens.warmth },
};

// Solar Noon (~12:45): radiant glacial turquoise with crisp high-contrast overhead sunbeams,
// dancing turquoise-gold caustics, and vivid translucent SSS.
export const NOON = {
  meniscus: 0xd6f6f0,
  sky: 0x6bc9cc,
  horizon: 0x3892a0,
  haze: 0x5eb8c4,
  deep: 0x145568,
  abyss: 0x082e3d,
  sun: 0xfff9e0,
  film: 0xecfaf7,
  sunDir: [0.12, 0.99, 0.14],
  light: 1.0,
  night: 0.0,
  emit: 0.14,
  uv: 1.0,
  lens: { lift: [0.03, 0.16, 0.21], liftAmount: 0.014, warmth: 0.024 },
};

// Golden Hour (~17:15): deep burnished copper-amber sun shafts slicing through cool slate-indigo water.
export const GOLDEN = {
  meniscus: 0xf0b26e,
  sky: 0x767286,
  horizon: 0x364a68,
  haze: 0xb8704a,
  deep: 0x18233e,
  abyss: 0x0c1328,
  sun: 0xff9e3d,
  film: 0xf4c48c,
  sunDir: [-0.72, 0.28, 0.38],
  light: 0.86,
  night: 0.08,
  emit: 0.36,
  uv: 0.0,
  lens: { lift: [0.08, 0.08, 0.17], liftAmount: 0.028, warmth: 0.105 },
};

// Dusk (~19:25): ember-copper last shafts fading through velvety slate-indigo twilight into dark-field.
export const DUSK = {
  meniscus: 0x505278,
  sky: 0x243a60,
  horizon: 0x162948,
  haze: 0x764552,
  deep: 0x0d1932,
  abyss: 0x071022,
  sun: 0xff8238,
  film: 0x7c6e86,
  sunDir: [-0.78, 0.14, 0.26],
  light: 0.48,
  night: 0.56,
  emit: 0.78,
  uv: 0.0,
  lens: { lift: [0.05, 0.08, 0.18], liftAmount: 0.026, warmth: 0.068 },
};

export const DAY_PALETTES = { MIDNIGHT, DAWN, MORNING, NOON, GOLDEN, DUSK };

const DAY_STOPS = [
  [0.0, MIDNIGHT],
  [4.2, MIDNIGHT],
  [6.0, DAWN],
  [9.5, MORNING],
  [12.75, NOON],
  [17.2, GOLDEN],
  [19.4, DUSK],
  [21.4, MIDNIGHT],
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
  const aUv = a.uv ?? 0, bUv = b.uv ?? 0;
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
  const res = lerpDrop(p0, p1, s, out);
  // Enforce exact solar UV window (strictly 0 before 08:30 and after 16:30, peaking at solar noon).
  res.uv = computeSolarUv(h);
  return res;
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
// UnrealBloomPass's 13 passes & 11 FBOs). Modulated smoothly by LivingPulse (uBreath, uBloomImpulse)
// for optical climax halation while preserving zero-MSAA performance.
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
    this.bloomTintColors = [new THREE.Color(1.0, 0.94, 0.86)];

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
    const impulse = THREE.MathUtils.clamp(envUniforms.uBloomImpulse?.value ?? 0, 0, 1);
    const breath = THREE.MathUtils.clamp(envUniforms.uBreath?.value ?? 0.5, 0, 1);
    const effStrength = this.strength * (1.0 + 0.08 * (breath - 0.5) + 0.92 * impulse);
    if (effStrength <= 0.001) return;

    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    const spread = 1.0 + (this.radius + 0.14 * impulse) * 3.5;
    const effThreshold = Math.max(0.28, this.threshold * (1.0 - 0.24 * impulse));

    // 1. Quarter-res bright extract + box downsample
    this._brightMat.uniforms.tDiffuse.value = readBuffer.texture;
    this._brightMat.uniforms.uThreshold.value = effThreshold;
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
    this._blendMat.uniforms.uStrength.value = effStrength;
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
// Fused Output + Microscope Optical Depth-of-Field + Lens Grade Shader.
// Runs directly on scene-linear HDR from CellPass/FrontPass/FastBloomPass:
//   - Unrolled 6-tap golden-angle Poisson optical DoF (ZERO shader loops -> instant FXC compile!)
//     gated by uQuality >= 0.65 && uDofEnabled > 0.5, keeping the hero & ±1.6 µm focal slab
//     razor-sharp while melting distant algae, trichomes, and diatoms into creamy lens bokeh.
//   - Khronos PBR Neutral tone mapping + sRGB OETF (eliminating separate OutputPass FBO swap).
//   - Wet-mount / dark-field cobalt optical grade coupled softly to LivingPulse (uBreath/uBloomImpulse).
// ---------------------------------------------------------------------------------------------
export const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    tCells: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uExposure: { value: LOOK.exposure },
    uQuality: { value: 1.0 },
    uNight: { value: 0.0 },
    uBreath: { value: 0.5 },
    uTension: { value: 0.0 },
    uBloomImpulse: { value: 0.0 },
    uHitPulse: { value: 0.0 },
    // Microscope DoF uniforms (set via LensPass.setDepthTexture / setFocusDistance / auto-linked)
    uDofEnabled: { value: 0.0 },
    uNear: { value: 0.02 },
    uFar: { value: 800.0 },
    uFocus: { value: 6.2 },
    uDofSlab: { value: 1.6 },
    uDofMaxPx: { value: 5.4 },
    uHasCellMask: { value: 0.0 },
    uCellMaskBounds: { value: new THREE.Vector4(2, 2, -1, -1) },
    // Film / lens grade uniforms
    uLift: { value: new THREE.Vector3(...LOOK.lens.lift) },
    uLiftAmount: { value: LOOK.lens.liftAmount },
    uWarmth: { value: LOOK.lens.warmth },
    uContrast: { value: LOOK.lens.contrast },
    uSaturation: { value: LOOK.lens.saturation },
    uClarity: { value: LOOK.lens.clarity },
    uVignette: { value: LOOK.lens.vignette },
    uDispersion: { value: LOOK.lens.dispersion },
    uGrain: { value: LOOK.lens.grain },
    uFlash: { value: 0 }, // 0..1 toward pearlescent white over the whole frame (opening crossing)
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform sampler2D tCells;
    uniform float uTime, uExposure, uQuality, uNight, uBreath, uTension, uBloomImpulse, uHitPulse;
    uniform float uDofEnabled, uNear, uFar, uFocus, uDofSlab, uDofMaxPx, uHasCellMask;
    uniform vec4 uCellMaskBounds;
    uniform vec2 uRes;
    uniform vec3 uLift;
    uniform float uLiftAmount, uWarmth, uContrast, uSaturation, uClarity, uVignette, uDispersion, uGrain, uFlash;
    varying vec2 vUv;

    float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

    // Fast Reinhard compressed luma directly from HDR linear samples (avoids 4x toDisplay() in clarity).
    float fastLuma(vec3 c) {
      float y = max(dot(max(c, vec3(0.0)), vec3(0.2126, 0.7152, 0.0722)) * uExposure, 0.0);
      return y / (1.0 + y);
    }

    float linearDepth(float d) {
      return (uNear * uFar) / max(uFar - (uFar - uNear) * d, 1e-4);
    }

    float cellProtect(vec2 uv) {
      if (uHasCellMask < 0.5) return 0.0;
      if (uv.x < uCellMaskBounds.x || uv.x > uCellMaskBounds.z || uv.y < uCellMaskBounds.y || uv.y > uCellMaskBounds.w) return 0.0;
      return smoothstep(0.992, 0.88, texture2D(tCells, uv).a);
    }

    // Circle-of-confusion for 3D scene geometry (0 on open water dome or inside ±slab around uFocus).
    float sampleGeomCoc(vec2 uv, out float zOut) {
      float d = texture2D(tDepth, uv).x;
      if (d >= 0.9999) {
        zOut = uFar;
        return 0.0;
      }
      float z = linearDepth(d);
      zOut = z;
      // Macro objective slab tightens naturally when zoomed close (Inspect), staying ±1.6 µm at normal orbit.
      float slab = min(uDofSlab, max(0.85, uFocus * 0.28));
      float dz = max(abs(z - uFocus) - slab, 0.0);
      float coc = z >= uFocus
        ? dz / (dz + max(uFocus * 0.82, 1.15))
        : min(dz / max(z * 0.65, 0.4), 1.0);
      float prot = cellProtect(uv);
      if (prot > 0.001) {
        coc *= (1.0 - prot);
        if (prot > 0.5) zOut = uFocus;
      }
      return clamp(coc, 0.0, 1.0);
    }

    // Unrolled single dual-ring Zeiss bokeh tap: zero random jitter, strict foreground bleed rejection,
    // and soft bilateral thin-filament protection so sharp cells & flagella never scatter halo speckles.
    void accumDofTap(vec2 baseUv, vec2 dir, vec2 stepUv, float ringW, float cZ, float cCoc, float cLuma, bool centerOpenWater, inout vec3 sumCol, inout float sumW) {
      vec2 suv = clamp(baseUv + dir * stepUv, vec2(0.001), vec2(0.999));
      float tz;
      float tCoc = sampleGeomCoc(suv, tz);
      // Reject in-focus foreground (hero cell, motors, flagella depth spines) from bleeding into blurred bg.
      float bgOk = tz < cZ - 0.28 ? smoothstep(0.08, 0.38, tCoc) : 1.0;
      float w = max(tCoc, cCoc * 0.44) * bgOk * ringW;
      if (w > 0.002) {
        vec3 tap = texture2D(tDiffuse, suv).rgb;
        float tLuma = fastLuma(tap);
        if (centerOpenWater) {
          // Soft bilateral guard prevents bright foreground filaments/glints over open water from blurring.
          float edgeBi = exp(-abs(tLuma - cLuma) * 3.4);
          w *= edgeBi * smoothstep(0.06, 0.26, tCoc);
        } else if (tz >= uFar * 0.99) {
          // Blend defocused geometry edge softly with matching water while blocking bright open-water spikes.
          float brightSpike = max(tLuma - cLuma, 0.0);
          w *= 0.52 * (1.0 - 0.88 * smoothstep(0.06, 0.28, brightSpike));
        } else {
          // Gentle bokeh highlight weighting on genuine out-of-focus sunlit glints & bioluminescence.
          float pk = max(tap.r, max(tap.g, tap.b));
          w *= 1.0 + 0.28 * smoothstep(0.88, 2.2, pk);
        }
        sumCol += tap * w;
        sumW += w;
      }
    }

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
      return mix(pow(max(color, vec3(1e-6)), vec3(0.41666)) * 1.055 - vec3(0.055), color * 12.92, vec3(lessThanEqual(color, vec3(0.0031308))));
    }

    void main() {
      vec2 px = 1.0 / max(uRes, vec2(1.0));
      vec2 c = vUv - 0.5;
      float aspect = uRes.x / max(uRes.y, 1.0);
      vec2 ca = c * vec2(aspect, 1.0);
      float r = length(ca) / length(vec2(aspect, 1.0) * 0.5); // 0 centre, 1 corner

      vec3 col;
      if (uQuality < 0.55) {
        // Low / eco fast path: single texture fetch, no DoF, dispersion, or clarity ring.
        col = toDisplay(texture2D(tDiffuse, vUv).rgb);
      } else {
        // Colour separation at lens periphery (and briefly intensified on combat hit); safe center normalize.
        float disp = uDispersion + uHitPulse * 4.5;
        vec2 dirC = c / max(length(c), 1e-5);
        vec2 off = dirC * px * disp * (smoothstep(0.45, 1.0, r) * r + uHitPulse * 0.35 * r);
        vec3 hdr = disp > 0.01 && (r > 0.44 || uHitPulse > 0.01)
          ? vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b)
          : texture2D(tDiffuse, vUv).rgb;

        // Unrolled 8-tap dual-ring zero-jitter Zeiss Microscope Depth-of-Field (zero shader loops).
        float dofCoc = 0.0;
        if (uQuality >= 0.65 && uDofEnabled > 0.5) {
          float heroProt = cellProtect(vUv);
          if (heroProt < 0.98) {
            float cZ;
            float cCoc = sampleGeomCoc(vUv, cZ);
            float resScale = uRes.y / 720.0;
            bool centerOpenWater = (cCoc < 0.01 && cZ >= uFar * 0.99);
            // Tight 1.6 px diagonal edge check (replaces detached 4 px cardinal apron): smoothly feathers
            // out-of-focus geometry silhouettes without detaching halos on thin filaments.
            if (centerOpenWater) {
              vec2 micro = px * (1.6 * resScale);
              float z1, z2, z3, z4;
              float eCoc = max(
                max(sampleGeomCoc(vUv + vec2( micro.x,  micro.y), z1), sampleGeomCoc(vUv + vec2(-micro.x,  micro.y), z2)),
                max(sampleGeomCoc(vUv + vec2(-micro.x, -micro.y), z3), sampleGeomCoc(vUv + vec2( micro.x, -micro.y), z4))
              );
              cCoc = eCoc * 0.48;
            }
            cCoc *= (1.0 - heroProt);
            dofCoc = cCoc;
            if (cCoc > 0.04) {
              float macroBoost = mix(1.0, 1.18, smoothstep(5.0, 3.0, uFocus));
              float maxPx = min(uDofMaxPx * macroBoost, 6.4);
              vec2 stepUv = px * (maxPx * resScale * cCoc);
              float cLuma = fastLuma(hdr);
              vec3 sumCol = hdr;
              float sumW = 1.0;
              // Inner 3-tap symmetric ring (r = 0.45, exact 0 centroid -> cohesive bokeh core).
              accumDofTap(vUv, vec2( 0.390,  0.225), stepUv, 1.12, cZ, cCoc, cLuma, centerOpenWater, sumCol, sumW);
              accumDofTap(vUv, vec2(-0.390,  0.225), stepUv, 1.12, cZ, cCoc, cLuma, centerOpenWater, sumCol, sumW);
              accumDofTap(vUv, vec2( 0.000, -0.450), stepUv, 1.12, cZ, cCoc, cLuma, centerOpenWater, sumCol, sumW);
              // Outer 5-tap interleaved pentagon ring (r = 0.92, exact 0 centroid -> creamy circular disc).
              accumDofTap(vUv, vec2( 0.875,  0.284), stepUv, 0.78, cZ, cCoc, cLuma, centerOpenWater, sumCol, sumW);
              accumDofTap(vUv, vec2( 0.000,  0.920), stepUv, 0.78, cZ, cCoc, cLuma, centerOpenWater, sumCol, sumW);
              accumDofTap(vUv, vec2(-0.875,  0.284), stepUv, 0.78, cZ, cCoc, cLuma, centerOpenWater, sumCol, sumW);
              accumDofTap(vUv, vec2(-0.541, -0.744), stepUv, 0.78, cZ, cCoc, cLuma, centerOpenWater, sumCol, sumW);
              accumDofTap(vUv, vec2( 0.541, -0.744), stepUv, 0.78, cZ, cCoc, cLuma, centerOpenWater, sumCol, sumW);
              hdr = sumCol / max(sumW, 1e-4);
            }
          }
        }

        col = toDisplay(hdr);

        // Fast 4-tap diagonal clarity ring on in-focus pixels using linear/Reinhard luma (zero extra toDisplay()).
        float effClarity = uClarity * (0.94 + 0.12 * uBreath) * (1.0 - smoothstep(0.06, 0.28, dofCoc));
        if (effClarity > 0.01) {
          vec2 d = px * 2.8284271;
          float lb = (
            fastLuma(texture2D(tDiffuse, vUv + vec2( d.x,  d.y)).rgb) +
            fastLuma(texture2D(tDiffuse, vUv + vec2(-d.x,  d.y)).rgb) +
            fastLuma(texture2D(tDiffuse, vUv + vec2(-d.x, -d.y)).rgb) +
            fastLuma(texture2D(tDiffuse, vUv + vec2( d.x, -d.y)).rgb)
          ) * 0.25;
          float dl = fastLuma(hdr) - lb;
          col += clamp(dl, -0.025, 0.025) * (1.0 - smoothstep(0.015, 0.06, abs(dl))) * effClarity;
          col = max(col, 0.0);
        }
      }

      float l = luma(col);
      // Gentle S-curve around the middle: optical definition without crushing night darks or pale water.
      float ls = l + uContrast * (l - 0.5) * (1.0 - abs(l * 2.0 - 1.0)) * 2.0;
      col *= ls / max(l, 1e-4);
      l = ls;

      // Purity for saturated biology & nocturnal bioluminescence; neutral water untouched.
      float chroma = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
      float satBoost = uSaturation + uNight * 0.14;
      col = mix(vec3(l), col, 1.0 + satBoost * smoothstep(0.12, 0.40, chroma));

      // Velvety shadow floor lift (keeps Prussian-cobalt depth at night instead of crushed black).
      float effLift = uLiftAmount * mix(1.0, 0.78, uNight);
      col = mix(col, uLift, effLift * pow(max(1.0 - clamp(l, 0.0, 1.0), 1e-4), 2.35));

      // Diurnal highlight warmth: preserves rose-gold Dawn and burnished copper Dusk, cooling cleanly at Night.
      float warmMask = 1.0 - smoothstep(0.62, 0.98, uNight);
      col *= 1.0 + (uWarmth * warmMask + 0.028 * uBloomImpulse) * smoothstep(0.62, 1.0, l) * vec3(1.0, 0.30, -0.78);

      // Subtle living-pulse halation lift on biological climax events (engulf, division, gene express).
      if (uBloomImpulse > 0.004) {
        col += col * vec3(0.10, 0.095, 0.08) * uBloomImpulse * (1.0 - 0.42 * r);
      }

      // Optical microscope-barrel vignette: velvety dark-field cobalt (#051422) at night, deep sea-glass by day.
      vec3 vigTarget = mix(uLift * 0.65 + vec3(0.015, 0.045, 0.075), vec3(0.020, 0.078, 0.133), uNight);
      float vigAmt = mix(uVignette, uVignette * 1.24, uNight) * (1.0 + (0.5 - uBreath) * 0.08 + uTension * 0.14);
      col = mix(col, vigTarget, clamp(vigAmt, 0.0, 0.55) * smoothstep(0.44, 1.18, r));

      // Subtle tactile combat impact vignette pulse (viscous, zero camera shake).
      if (uHitPulse > 0.005) {
        col = mix(col, vec3(0.76, 0.22, 0.36), uHitPulse * 0.24 * smoothstep(0.32, 1.08, r));
      }

      // Fine monochrome grain to eliminate banding in smooth water gradients.
      vec2 g = floor(vUv * uRes) + fract(uTime * 7.13) * vec2(97.0, 57.0);
      float n = fract(sin(dot(g, vec2(12.9898, 78.233))) * 43758.5453) + fract(sin(dot(g + 17.0, vec2(39.346, 11.135))) * 24634.6345) - 1.0;
      col += n * uGrain * (0.4 + 0.6 * (1.0 - abs(l * 2.0 - 1.0)));

      // Pearlescent sea-glass crossing flash (softened ceiling for the opening meniscus crossing).
      col = mix(col, max(col, vec3(0.86, 0.94, 0.92)), clamp(uFlash, 0.0, 1.0));
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

// The fused Output + DoF + Lens pass, keeping resolution, exposure, depth/focus sync, and hit-pulse in step.
export class LensPass extends ShaderPass {
  constructor() {
    super(LensShader);
    // Link shared live quality, night, and LivingPulse uniforms by reference.
    const link = (name, src) => {
      if (!src) return;
      this.uniforms[name] = src;
      this.material.uniforms[name] = src;
    };
    link('uQuality', envUniforms.uQuality);
    link('uNight', envUniforms.uNight);
    link('uBreath', envUniforms.uBreath);
    link('uTension', envUniforms.uTension);
    link('uBloomImpulse', envUniforms.uBloomImpulse);

    this._dofRequested = true;
    this._explicitDepth = false;
    this._explicitFocus = false;
    this._autoSources = null;
  }

  // Called by main.js (Wave 2B) or auto-synced by composeLook to wire scenePass.depthTexture.
  setDepthTexture(tex, near = 0.02, far = 800) {
    this._explicitDepth = Boolean(tex);
    this.uniforms.tDepth.value = tex ?? null;
    if (Number.isFinite(near) && near > 0) this.uniforms.uNear.value = near;
    if (Number.isFinite(far) && far > near) this.uniforms.uFar.value = far;
    this.uniforms.uDofEnabled.value = tex && this._dofRequested ? 1.0 : 0.0;
  }

  // Called by main.js (Wave 2B) each frame with camera-to-hero focus distance in µm.
  setFocusDistance(dist, slab = null) {
    if (Number.isFinite(dist) && dist > 0.05) {
      this._explicitFocus = true;
      this.uniforms.uFocus.value = dist;
    }
    if (Number.isFinite(slab) && slab > 0.1) {
      this.uniforms.uDofSlab.value = slab;
    }
  }

  setDofEnabled(enabled) {
    this._dofRequested = Boolean(enabled);
    this.uniforms.uDofEnabled.value = this._dofRequested && this.uniforms.tDepth.value ? 1.0 : 0.0;
  }

  setDofSlab(slab) {
    if (Number.isFinite(slab) && slab > 0.1) {
      this.uniforms.uDofSlab.value = slab;
    }
  }

  setCellMask(tex, boundsVec4 = null) {
    this.uniforms.tCells.value = tex ?? null;
    if (boundsVec4) {
      this.uniforms.uCellMaskBounds.value.copy(boundsVec4);
      this.uniforms.uHasCellMask.value = tex && boundsVec4.z > boundsVec4.x && boundsVec4.w > boundsVec4.y ? 1.0 : 0.0;
    } else {
      this.uniforms.uHasCellMask.value = 0.0;
    }
  }

  // Internal auto-link from composeLook so DoF stays synced across resizes & before explicit wiring.
  _bindAutoSources({ scenePass = null, camera = null, cellPass = null, water = null } = {}) {
    this._autoSources = { scenePass, camera, cellPass, water };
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

    // Sync live scene depth, camera planes, focus distance, and hero cell mask safely (zero feedback loops).
    const src = this._autoSources;
    let depthTex = this.uniforms.tDepth.value;
    let scaleOk = true;
    if (src) {
      if (!this._explicitDepth && src.scenePass) {
        depthTex = src.scenePass.enabled ? src.scenePass.depthTexture : null;
        this.uniforms.tDepth.value = depthTex ?? null;
      }
      if (src.camera) {
        this.uniforms.uNear.value = src.camera.near;
        this.uniforms.uFar.value = src.camera.far;
      }
      if (!this._explicitFocus && src.water && Number.isFinite(src.water.focus) && src.water.focus > 0.05) {
        this.uniforms.uFocus.value = src.water.focus;
      }
      if (src.water && Number.isFinite(src.water.scale) && src.water.scale > 1.8) {
        // Suppress gameplay DoF during macro-to-micro intro descent until arrival at cell scale.
        scaleOk = false;
      }
      if (src.cellPass && src.cellPass.enabled && src.cellPass.target?.texture) {
        const hb = src.cellPass.heroBounds;
        const hasHero = hb && hb.z > hb.x && hb.w > hb.y;
        this.uniforms.tCells.value = hasHero ? src.cellPass.target.texture : null;
        if (hasHero) this.uniforms.uCellMaskBounds.value.copy(hb);
        this.uniforms.uHasCellMask.value = hasHero ? 1.0 : 0.0;
      } else {
        this.uniforms.uHasCellMask.value = 0.0;
      }
    }

    // Guard against WebGL2 FBO feedback loop when another pass (e.g. Intro VeilPass) follows LensPass.
    const target = this.renderToScreen ? null : writeBuffer;
    const feedbackLoop = Boolean(depthTex && target && target.depthTexture === depthTex);
    if (feedbackLoop) {
      this.uniforms.tDepth.value = null;
      this.uniforms.uDofEnabled.value = 0.0;
    } else {
      this.uniforms.uDofEnabled.value = this._dofRequested && scaleOk && depthTex ? 1.0 : 0.0;
    }

    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);

    if (feedbackLoop) {
      this.uniforms.tDepth.value = depthTex;
    }
  }
}

// The scene's first render, remembering which depth texture it drew into, so later passes (the
// particles in front of the cells and LensPass DoF) can read scene depth without extra renders.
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
//   -> lightweight 2-mip FastBloomPass (toggleable) -> fused Output+DoF+LensPass (tone map + sRGB + grade).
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
  lens._bindAutoSources({ scenePass, camera, cellPass, water });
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
    setFocusDistance(dist, slab = null) {
      lens.setFocusDistance(dist, slab);
    },
    setDepthTexture(tex, near, far) {
      lens.setDepthTexture(tex, near, far);
    },
    setDofEnabled(enabled) {
      lens.setDofEnabled(enabled);
    },
    pulseHit(strength = 0.65) {
      const s = THREE.MathUtils.clamp(strength, 0, 1);
      if (s > lens.uniforms.uHitPulse.value) lens.uniforms.uHitPulse.value = s;
    },
    setNight(night) {
      const n = THREE.MathUtils.clamp(night, 0, 1);
      envUniforms.uNight.value = n;
      // Lower bloom threshold smoothly at night (1.42 -> ~0.62) so bioluminescence gains velvety halation.
      bloom.threshold = LOOK.bloom.threshold * (1 - 0.56 * n);
    },
  };
  return look;
}
