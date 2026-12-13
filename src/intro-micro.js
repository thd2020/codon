import * as THREE from 'three';
import { clock, mulberry32 } from './materials.js';
import { createHusk } from './bacterium.js';
import { Crowd } from './crowd.js';
import { LOOK, DAWN, lerpDrop, applyDrop, lerpHex, sceneColor } from './lens.js';

// The micro half of the first-launch opening (docs/design/story.md, shots 5e, 6 and 7): from the
// moment the dive crosses under the meniscus to the prototype's own first frame.
//
//   0-3 s   (0:27-0:30) under the meniscus, 200 -> 40 µm, steeply downward: the water goes on and
//           on into a celadon depth with no floor; a leaf hair stands up out of it like a fluted
//           glass tower, a second slides past nearer; a pollen grain hangs like a planet, lit on
//           one side; a crowd of resident bacteria sinks away layer under layer; and the tear's
//           salt front lies across the view, the right of the frame brighter and warmer.
//   3-17 s  (0:30-0:44) the soft one. Walled rods run and tumble in the mixed water left of one rod
//           at the front's edge; the long one, close to the lens, pinches in two (4.5-6.8 s).
//           6-12 s is a time-lapse (x8; the events themselves are ~1000x compressed: Codon staging): the light warms from dawn-lilac to the morning,
//           the rods slow, swell, round up and go hypodense; the rod at the edge slows, its wall
//           splits along one side (seen three-quarter on), a soft cell squeezes out, rounds up,
//           trembles, and its insides bloom into the hero's colours while the empty wall turns
//           beside it. Nothing points at it. From 12 s the gaze test may hand over.
//   17-19 s (0:44-0:46) the glide to EXACTLY the prototype's start pose, ending at zero velocity;
//           the interface fades in; the flagella stiffen and bundle.
//
// Times are real seconds since start(). The intro owns the camera, the hero, the extra rods, the
// water and CellPass while it runs; world time runs at `timeScale` (main.js feeds clock.uTime with
// real * timeScale). Everything the intro adds is gone, or faded to the game's own values, by the
// last frame of the glide, so dispose() changes nothing visible (the husk stays, handed to
// Neighbours.adopt()).
//
// Reduced motion: four still framings (the descent's props; the walled rods and the division; the
// soft one; the start pose). One update() before each cut, `cutRequest` is true and onCut() (if
// the director set it) is called, so the director can keep that frame and crossfade from it; with
// no onCut the cut is a soft dip through the pale water instead.

const D2R = Math.PI / 180;
const TAN = Math.tan(21 * D2R);
export const START_OFFSET = new THREE.Vector3(5.6, 1.8, 2.1); // the prototype's camera, from the hero
export const START_YAW = -0.35; // the hero's rotation.y at the start
const START_D = START_OFFSET.length();
const START_E = Math.asin(START_OFFSET.y / START_D) / D2R;
const START_A = Math.atan2(START_OFFSET.z, START_OFFSET.x) / D2R;

// The timeline (real seconds since start()).
const T = {
  lapse: [6, 12], // the time-lapse window (x8 inside, 0.8 s eased ends)
  lapseScale: 8,
  divide: [4.5, 6.8], // the long rod pinches in two
  wall: 8, // the wall crossfades onto the husk (0.6 s)
  split: [8, 9], // the slit opens
  exit: [9, 11.6], // the soft cell squeezes out
  tremble: [9, 12.5],
  round: [10.8, 11.8, 13, 15.5], // it rounds up (in, held, out)
  bloom: [10.4, 12.6], // its insides bloom into the hero's colours
  settle: [12, 17], // eased to the start pose
  gaze: 11.8, // from here intentional swim input or gaze may smoothly hand over
  glide: 17,
  glideLen: 1.6,
  hud: 0.45, // into the glide
  cuts: [4, 8.6], // reduced motion's cuts (and the glide)
};

// Camera, relative to its target: distance (µm), elevation and azimuth (degrees; azimuth from +x
// toward +z). Interpolated with a monotone cubic (distance in log space), so the camera never
// stops at a key and never overshoots one. From 17 s the glide takes over.
const CAM = [
  [0, 260, 62, START_A - 8],
  [1.5, 125, 50, START_A - 4],
  [3.2, 34, 16, START_A - 1],
  [4.6, 24, 2, START_A + 1],
  [6.8, 19, -12, START_A + 3],
  [8.4, 11, -13, START_A + 4],
  [10.3, 6.8, 0, START_A + 4],
  [12.4, 7.0, 2, START_A + 4],
  [14.6, 7.2, 3.5, START_A + 3],
  [17, 7.5, 8, START_A + 2],
];

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const smoother = (a, b, x) => THREE.MathUtils.smootherstep(x, a, b);
const dir = (e, a, out = new THREE.Vector3()) => out.set(Math.cos(e * D2R) * Math.cos(a * D2R), Math.sin(e * D2R), Math.cos(e * D2R) * Math.sin(a * D2R));
const Y = new THREE.Vector3(0, 1, 0);
const ORIGIN = new THREE.Vector3();

// The salt band's gentle bend (the same as water.js's bandWarp), so the layout can put the hero on
// a chosen isohaline.
const bandWarp = (p) => 26 * Math.sin(p.x * 0.0061 + p.y * 0.0023 + 1.3) + 14 * Math.sin(p.z * 0.0087 - p.y * 0.0041);

// Monotone cubic interpolation (Fritsch-Carlson) through (xs, ys). Clamped at both ends.
function pchip(xs, ys) {
  const n = xs.length;
  const h = [], d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) {
    h[i] = xs[i + 1] - xs[i];
    d[i] = (ys[i + 1] - ys[i]) / h[i];
  }
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

// ------------------------------------------------------------------------------------------ props
// A few big things seen through the drop at the top of the descent, all lit by the drop itself:
// they read the dome's own colour uniforms, so they warm with the palette, and they sink into the
// dome's own colour with distance (not the fog's single colour, which would leave a pale ghost of
// them against the dark depth).
const DOME_GLSL = /* glsl */ `
  uniform vec3 uMeniscus, uSky, uHorizon, uDeep, uAbyss, uSun, uSunDir;
  vec3 envDome(vec3 d) {
    float y = d.y;
    vec3 col = mix(uHorizon, uDeep, smoothstep(-0.02, -0.6, y));
    col = mix(col, uAbyss, smoothstep(-0.35, -0.95, y));
    col = mix(col, uSky, smoothstep(0.0, 0.3, y));
    col = mix(col, uMeniscus, smoothstep(0.22, 0.75, y));
    return col;
  }
  float aerial() {
    #ifdef USE_FOG
      float f = fogDensity * vFogDepth;
      return 1.0 - exp(-f * f);
    #else
      return 0.0;
    #endif
  }
`;

const propVertex = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  varying vec3 vWorld, vN, vLocal;
  void main() {
    vLocal = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

// A leaf hair (trichome): a tall clear tower, fluted, glassy. It is drawn opaque (so it occludes
// properly and the cells composite over it) but looks clear: what it shows is the drop behind it,
// bent, tinted a little celadon, with the drop mirrored softly toward its edges. Tone, never a
// contour line: the mirrored rim is held below the water's own brightness range.
const towerFragment = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  ${DOME_GLSL}
  uniform vec3 uTint, uAxis;
  uniform float uFade;
  varying vec3 vWorld, vN, vLocal;
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;
    float th = atan(vLocal.z, vLocal.x);
    vec3 tng = normalize(cross(uAxis, n) + 1e-5);
    float flute = sin(th * 16.0 + vLocal.y * 0.004);
    n = normalize(n + 0.07 * flute * tng);
    float c = clamp(dot(n, v), 0.0, 1.0);
    float e = 1.0 - c;
    float fres = 0.03 + 0.3 * pow(e, 5.0);
    // a glass rod in water, as a lens draws one: a brighter core where it focuses the light behind
    // it, a deeper band inside each edge where it bends darker water toward you
    vec3 behind = envDome(-v);
    vec3 bent = envDome(refract(-v, n, 0.82));
    vec3 thru = mix(behind, bent, 0.8) * uTint * (1.0 + 0.05 * flute);
    thru *= 1.0 + 0.16 * pow(c, 5.0) - 0.14 * smoothstep(0.4, 0.75, e) * (1.0 - smoothstep(0.8, 0.95, e));
    // what its skin mirrors, held close to the water behind it so the edge is a tone, not a line
    vec3 refl = mix(behind, envDome(reflect(-v, n)), 0.45);
    vec3 col = mix(thru, refl, fres);
    // the low sun catching the flutes: a few soft vertical glints, warm
    col += uSun * 0.25 * pow(max(dot(reflect(-v, n), uSunDir), 0.0), 24.0);
    // it sinks into the depth (the dome's own colour), and away entirely as the intro lets it go
    col = mix(col, behind, max(aerial(), uFade));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// A pollen grain: a pale amber sphere netted with raised ridges (reticulate), lit from one side by
// the low dawn sun (a soft terminator), its night side lit only by the water, and the water's own
// haze round its limb, like an atmosphere. Uses a fast 2-octave analytical reticulate web instead
// of a 27-tap 3D Voronoi loop so passing close by stays silky smooth.
const pollenFragment = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  ${DOME_GLSL}
  uniform vec3 uLumen, uMurus;
  uniform float uFade;
  varying vec3 vWorld, vN, vLocal;
  float reticulate(vec3 d) {
    vec3 p = d * 13.5;
    vec3 w = p + 0.65 * sin(p.yzx * 1.15 + vec3(0.4, 1.9, 3.1));
    float a = abs(sin(w.x) * cos(w.y) + sin(w.y) * cos(w.z) + sin(w.z) * cos(w.x));
    vec3 p2 = d * 24.0 + 0.45 * cos(p.zxy * 1.4);
    float b = abs(sin(p2.x + p2.y) + sin(p2.y - p2.z) + sin(p2.z + p2.x)) * 0.5;
    return min(a, b * 1.15 + 0.14);
  }
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    vec3 dir = normalize(vLocal);
    float e = reticulate(dir);
    float aa = fwidth(e) + 1e-4;
    float ridge = 1.0 - smoothstep(0.22 - aa, 0.22 + aa, e);
    float lumen = smoothstep(0.24, 0.95, e);
    // Cheap directional bump from reticulate ridge slope
    float ex = reticulate(normalize(dir + vec3(0.015, 0.0, 0.0))) - e;
    float ey = reticulate(normalize(dir + vec3(0.0, 0.015, 0.0))) - e;
    vec3 nb = normalize(n + vec3(ex, ey, 0.0) * 0.35);
    // Subtle deeper amber-ochre shading inside the three sculpted tricolporate colpi furrows.
    float phi = atan(dir.z, dir.x);
    float colpus = pow(max(0.0, cos(3.0 * phi)), 6.0) * pow(max(0.0, 1.0 - dir.y * dir.y), 1.25);
    float sd = dot(nb, uSunDir);
    float lit = smoothstep(-0.2, 0.45, sd);
    vec3 alb = mix(uLumen * (0.8 + 0.2 * (1.0 - lumen)), uMurus, ridge * (1.0 - 0.65 * colpus));
    alb *= mix(vec3(1.0), vec3(0.76, 0.68, 0.56), colpus * 0.55);
    // day side warm in the sun, night side in the water's cool light (held soft: a pale grain in
    // pale water, not a lamp)
    vec3 col = alb * uSun * (0.15 + 0.85 * lit) * 0.72 + alb * envDome(nb) * (0.5 - 0.2 * lit);
    float c = clamp(dot(n, v), 0.0, 1.0);
    // limb haze: the water round it, thickest at the edge
    col = mix(col, envDome(-v) * 1.03, 0.6 * pow(1.0 - c, 2.5));
    col = mix(col, envDome(-v), max(aerial(), uFade));
    gl_FragColor = vec4(col, 1.0);
  }
`;

function propMaterial(fragmentShader, dome, extra) {
  const u = dome.material.uniforms;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, extra]);
  // the dome's own colour uniforms, shared (not copied), so a palette change reaches the props
  for (const k of ['uMeniscus', 'uSky', 'uHorizon', 'uDeep', 'uAbyss', 'uSun', 'uSunDir']) uniforms[k] = u[k];
  return new THREE.ShaderMaterial({ uniforms, vertexShader: propVertex, fragmentShader, fog: true });
}

// A tall tapering tower along +y from its base (radius r0) through r1 to a fine point, with
// shallow flutes that twist slowly round it (a hair is one long cell; its wall is ridged).
function towerGeometry(length, r0, r1) {
  const pts = [];
  const N = 24;
  const tip = 6 * r1; // the last stretch draws in to a point
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const y = (length + tip) * s;
    let r = r0 + (r1 - r0) * Math.pow(Math.min(y / length, 1), 0.8);
    if (y > length) r = r1 * Math.sqrt(Math.max(1 - (y - length) / tip, 0));
    pts.push(new THREE.Vector2(Math.max(r, 0.05), y));
  }
  const g = new THREE.LatheGeometry(pts, 32);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.012 * Math.cos(16 * Math.atan2(z, x) + y * 0.004);
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------------------------------ audio
// The micro half's sound, synthesised (no assets). Routed into IntroAudio's reverb send for
// luminous sub-aquatic depth, with harmonics capped <= 4200 Hz and a G3-D4-A4-E5 handoff chord
// resolving cleanly into GameAudio's A tonal center.
const ROD_NOTES = [0, 3, 5, 7, 10, 12, 15, 17, 19];

class MicroAudio {
  constructor(ctx, destination, { verb = null } = {}) {
    this.ctx = ctx;
    const nyq = (ctx.sampleRate || 48000) * 0.44;
    this.maxHarmonicHz = Math.min(4200, nyq);
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.busLP = ctx.createBiquadFilter();
    this.busLP.type = 'lowpass';
    this.busLP.frequency.value = Math.min(4400, nyq);
    this.busLP.Q.value = 0.55;
    this.out.connect(this.busLP);
    this.dry = ctx.createGain();
    this.dry.gain.value = verb ? 0.68 : 1.0;
    this.busLP.connect(this.dry).connect(destination);
    this.wet = null;
    if (verb) {
      this.wet = ctx.createGain();
      this.wet.gain.value = 0.64;
      this.busLP.connect(this.wet).connect(verb);
    }
    this.voices = new Map(); // rod -> voice
    this.all = [];
    this.hero = null;
    this.frame = 0;
  }

  // A held glass tone: warm fundamental and gentle upper partials strictly capped <= 4200 Hz.
  tone(freq, level, detune = 0) {
    const ctx = this.ctx;
    const g = ctx.createGain(); // the envelope (0 .. level)
    g.gain.value = 0;
    g.connect(this.out);
    const trem = ctx.createGain(); // 1 +- 0.22
    trem.gain.value = 1;
    trem.connect(g);
    const oscs = [];
    for (const [mult, amp] of [[1, 1], [2.0, 0.14], [2.756, 0.08]]) {
      const f = freq * mult;
      if (f > this.maxHarmonicHz) continue;
      const o = ctx.createOscillator();
      o.frequency.value = f;
      o.detune.value = detune;
      const a = ctx.createGain();
      a.gain.value = amp;
      o.connect(a).connect(trem);
      o.start();
      oscs.push(o);
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.28 + Math.random() * 0.42;
    const depth = ctx.createGain();
    depth.gain.value = 0.22;
    lfo.connect(depth).connect(trem.gain);
    lfo.start();
    const v = { g, oscs, lfo, level, target: 0 };
    this.all.push(v);
    return v;
  }

  // Moves a voice's envelope toward value, rescheduling only when the target really changes.
  set(v, value, tc) {
    if (Math.abs(value - v.target) <= 0.01 * v.level) return;
    v.target = value;
    v.g.gain.setTargetAtTime(value, this.ctx.currentTime, tc);
  }

  start() {
    this.out.gain.setTargetAtTime(0.54, this.ctx.currentTime, 0.8);
    this.hero = this.tone(880, 0.028);
  }

  voiceFor(rod) {
    let v = this.voices.get(rod);
    if (!v) {
      const k = ROD_NOTES[this.voices.size % ROD_NOTES.length];
      v = this.tone(880 * Math.pow(2, k / 12), 0.022);
      this.voices.set(rod, v);
    }
    return v;
  }

  // Levels follow each rod's life (1 - ghost) and the hero's wall (1 walled glass, 0 soft wobble);
  // `presence` brings them all in as the cells come into view. A rod no longer in `rods` (the long
  // one, once it has divided) falls silent.
  update(rods, heroWall, presence = 1) {
    const f = ++this.frame;
    for (let i = 0; i < rods.length; i++) {
      const b = rods[i];
      const v = this.voiceFor(b);
      v.seen = f;
      // (a daughter born this frame has no ghost yet)
      this.set(v, b.gone ? 0 : v.level * (1 - (b.ghost ?? 0)) * presence, 0.15);
    }
    for (const v of this.voices.values()) if (v.seen !== f) this.set(v, 0, 0.3);
    if (this.hero) this.set(this.hero, this.hero.level * heroWall * presence, 0.1);
    if (heroWall < 0.5 && !this.soft) {
      // the wall splits: a warmer, slightly detuned pair tuned to A4 (440 Hz) with a living wobble
      const now = this.ctx.currentTime;
      this.soft = [this.tone(440, 0.032, -3), this.tone(440, 0.028, 11)];
      for (const s of this.soft) {
        s.target = s.level;
        s.g.gain.setTargetAtTime(s.level, now, 0.45);
      }
      const vib = this.ctx.createOscillator();
      vib.frequency.value = 4.4;
      const vd = this.ctx.createGain();
      vd.gain.value = 8;
      vib.connect(vd);
      for (const s of this.soft) for (const o of s.oscs) vd.connect(o.detune);
      vib.start();
      this.soft[0].oscs.push(vib);
    }
  }

  chord() {
    const now = this.ctx.currentTime;
    // G3 - D4 - A4 - E5: luminous stacked fifths resolving straight into GameAudio's A tonal bed.
    for (const [f, a] of [[196.0, 0.032], [293.66, 0.026], [440.0, 0.024], [659.25, 0.018]]) {
      const t = this.tone(f, a);
      t.target = a;
      t.g.gain.setTargetAtTime(a, now, 0.65);
    }
  }

  ripple() {
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.01;
    const sr = ctx.sampleRate || 48000;
    const len = Math.max(16, Math.floor(sr * 0.024));
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
    for (let k = 0; k < 5; k++) {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = Math.min(1280 + k * 240, this.maxHarmonicHz);
      f.Q.value = 5.2;
      const g = ctx.createGain();
      g.gain.value = 0.08 * Math.pow(0.72, k);
      s.connect(f).connect(g).connect(this.out);
      s.onended = () => {
        try { s.disconnect(); f.disconnect(); g.disconnect(); } catch { /* ignore */ }
      };
      s.start(now + k * 0.052);
    }
  }

  // Fade out and let go (the game's own sound takes over).
  stop(fade = 2.5) {
    const now = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, now, fade / 4);
    const all = this.all;
    setTimeout(() => {
      for (const v of all) {
        for (const o of v.oscs) {
          try { o.stop(); } catch { /* stopped */ }
        }
        try { v.lfo.stop(); } catch { /* stopped */ }
      }
      try { this.out.disconnect(); } catch { /* ignore */ }
      try { this.busLP.disconnect(); } catch { /* ignore */ }
      try { this.dry.disconnect(); } catch { /* ignore */ }
      try { this.wet?.disconnect(); } catch { /* ignore */ }
    }, fade * 1000 + 220);
  }
}

// ------------------------------------------------------------------------------------------ intro
export class MicroIntro {
  constructor({ renderer, scene, camera, controls, cellPass, water, hero, neighbours, hud, look, reducedMotion }) {
    Object.assign(this, { renderer, scene, camera, controls, cellPass, water, hero, neighbours, hud, look });
    this.reducedMotion = reducedMotion ?? (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.t = 0;
    this.started = false;
    this.prepared = false;
    this._prepStage = 0;
    this.done = false;
    this.disposed = false;
    this._detached = false;
    this.group = null;
    this.rods = [];
    this.towers = [];
    this.pollen = null;
    this.crowd = null;
    this.long = null;
    this._daughters = [];
    this._oldLong = null;
    this.husk = null;
    this.huskTurn = 0;
    this._crowdH = 0;
    this._crowdFov = 0;
    this._boundInput = false;
    this.timeScale = 1;
    this.frameHeight = 2 * 260 * TAN;
    this.focus = 260;
    this.glideAt = null;
    this.glideLen = T.glideLen;
    this.hudDelay = T.hud;
    this.audio = null;
    this.caption = null; // (text, seconds) => void: captions for the sounds (attachAudio sets it)
    this.onCut = null; // reduced motion: called one frame before each cut (the director crossfades)
    this.cutRequest = false; // ...and true for that one update()
    this.adaptQuality = true; // lower CellPass's quality through the squeeze if frames run long
    this.autoGaze = true; // run the 0.8 s rest test here (the director may run its own)
    this.look_ = { yaw: 0, pitch: 0, hoverYaw: 0, hoverPitch: 0, dragging: false, looked: false, rest: 0, x: 0, y: 0, keys: new Set() };
    this.rng = mulberry32(2027);
    this.camPath = ['D', 'e', 'a'].map((_, k) => pchip(CAM.map((c) => c[0]), CAM.map((c) => (k === 0 ? Math.log(c[1]) : c[k + 1]))));
    this._v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this._q = new THREE.Quaternion();
    this._drop = {};
    this.rmFrame = 0;
    this.layout();
    // the world-time clock of the time-lapse, tabulated: how far the morning has come at time t
    this.lapseTable = [];
    let w = 0;
    for (let i = 0; i <= 600; i++) {
      const t = T.lapse[0] + ((T.lapse[1] - T.lapse[0]) * i) / 600;
      this.lapseTable.push(w);
      w += this.scaleAt(t) * ((T.lapse[1] - T.lapse[0]) / 600);
    }
  }

  // ---------------------------------------------------------------- the world's layout
  // Everything is placed relative to the start pose, so the last frame is the prototype's: the hero
  // ends at the origin, turned START_YAW, and squeezes out of its wall along `exit`, so its wall is
  // left behind it, low on the right of the last frame. The salt front's mixed edge runs just left
  // of the hero as the shot 6 camera looks at it; the walled rods are out there in the mixed water.
  layout() {
    const L = (this.L = {});
    L.qFinal = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, START_YAW, 0));
    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(L.qFinal);
    // The squeeze: out across the rod, upward and turned 40° toward the camera (which has risen to
    // level by then), so the slit and the soft cell coming through it are seen three-quarter on.
    const toCam = dir(this.camE(10.3), this.camA(10.3));
    const u0 = Y.clone().addScaledVector(axis, -axis.y).normalize();
    const c0 = toCam.clone().addScaledVector(axis, -toCam.dot(axis)).addScaledVector(u0, -toCam.dot(u0)).normalize();
    L.exit = u0.multiplyScalar(Math.cos(40 * D2R)).addScaledVector(c0, Math.sin(40 * D2R)).normalize();
    L.qEsc = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(L.exit, axis), L.exit, axis));
    // Where the wall is shed: a little beyond the hero, low on the right of the last frame. The
    // soft cell swims the rest of the way to its start pose; the empty wall drifts a little further
    // down and right, clear of the interface's arc.
    const fF = START_OFFSET.clone().negate().normalize();
    const rF = new THREE.Vector3().crossVectors(fF, Y).normalize();
    const uF = new THREE.Vector3().crossVectors(rF, fF);
    L.pEsc = fF.clone().multiplyScalar(2.5).addScaledVector(rF, 3.7).addScaledVector(uF, -1.9);
    L.pOut = L.pEsc.clone().addScaledVector(L.exit, 1.3); // where the escape leaves the soft cell
    L.huskDrift = rF.clone().multiplyScalar(0.7).addScaledVector(uF, -0.55).addScaledVector(fF, 0.3);
    // A frame for placing things as the shot 6 camera sees them: beyond (away from the camera), right, up.
    const f6 = dir(-10, START_A + 3).negate();
    L.beyond = f6;
    L.right = new THREE.Vector3().crossVectors(f6, Y).normalize();
    L.upS = new THREE.Vector3().crossVectors(L.right, f6).normalize();
    L.at = (depth, x, y) => L.pEsc.clone().addScaledVector(L.beyond, depth).addScaledVector(L.right, x).addScaledVector(L.upS, y);
    // The salt front: a broad band of tear water on the right of the shot 6 view (its normal points
    // into it), the hero 4 µm inside its mixed edge; the mixed water, and the walled rods, on the left.
    L.n = L.right.clone();
    L.frontOffset = L.pEsc.dot(L.n) + bandWarp(L.pEsc) - 4;
    // The long rod that divides: close to the lens at 5.6 s, centre-left, in the mixed water.
    const f5 = dir(this.camE(5.6), this.camA(5.6)).negate();
    const r5 = new THREE.Vector3().crossVectors(f5, Y).normalize();
    const u5 = new THREE.Vector3().crossVectors(r5, f5);
    L.pDiv = L.pEsc.clone().addScaledVector(f5, -5).addScaledVector(r5, -5.5).addScaledVector(u5, 0.6);
    L.divAxis = r5.clone().multiplyScalar(Math.cos(25 * D2R)).addScaledVector(u5, Math.sin(25 * D2R)).normalize();
    // Where the descent's target starts: a little beyond the hero.
    L.t0 = L.pEsc.clone().addScaledVector(f6, 30);
    // Reduced motion's still framings (camera, target).
    const still = (target, D, e, a) => ({ target, pos: target.clone().addScaledVector(dir(e, a), D) });
    const p16 = this.poseAt(1.6, new THREE.Vector3(), new THREE.Vector3(), true);
    L.stills = [
      { pos: p16.pos.clone(), target: p16.target.clone() },
      still(L.pDiv.clone().lerp(L.pEsc, 0.5), 21, -6, START_A + 2),
      still(L.pOut.clone().lerp(ORIGIN, 0.5), 10, -6, START_A + 3),
    ];
  }

  camE(t) {
    return this.camPath[1](t);
  }
  camA(t) {
    return this.camPath[2](t);
  }

  scaleAt(t) {
    const k = this.reducedMotion ? 3 : T.lapseScale;
    return 1 + (k - 1) * (smooth(T.lapse[0], T.lapse[0] + 0.8, t) - smooth(T.lapse[1] - 0.8, T.lapse[1], t));
  }

  // 0 dawn .. 1 morning: how much world time has passed in the time-lapse, as a share of all of it.
  morningAt(t) {
    if (t <= T.lapse[0]) return 0;
    if (t >= T.lapse[1]) return 1;
    const k = ((t - T.lapse[0]) / (T.lapse[1] - T.lapse[0])) * 600;
    const i = Math.min(Math.floor(k), 599);
    const w = this.lapseTable[i] + (this.lapseTable[i + 1] - this.lapseTable[i]) * (k - i);
    return w / this.lapseTable[600];
  }

  // Sound: an AudioContext (resumed by the director's gesture), master destination, and optional reverb send.
  attachAudio(ctx, destination = ctx?.destination, { caption, verb = null } = {}) {
    if (ctx) this.audio = new MicroAudio(ctx, destination, { verb });
    if (caption) this.caption = caption;
  }

  // ---------------------------------------------------------------- incremental pre-staging
  // Pre-builds all MicroIntro props, rods, pooled division daughters, husk, and compiles their
  // shaders in 6 tiny frame-sliced steps while the Garden is on screen, so crossing the meniscus
  // (start()) allocates zero meshes and compiles zero programs. Returns true while more steps remain.
  prepareStep(renderer = this.renderer) {
    if (this.prepared || this.disposed) return false;
    const { L, water, neighbours } = this;
    const spots = [
      [7, -6.5, 2.0, 0.2, 1.0],
      [11, -9, -1.5, 0.9, 0.92],
      [15, -7.5, 4.5, 0.5, 1.05],
      [9, -12.5, 3.5, 1.3, 0.95],
      [19, -14, 7.0, 0.7, 1.1],
    ];
    switch (this._prepStage++) {
      case 0: {
        this.group = new THREE.Group();
        this.group.visible = false;
        this.scene.add(this.group);
        this._buildTowers();
        return true;
      }
      case 1: {
        this._buildPollenAndCrowd();
        return true;
      }
      case 2: {
        for (let i = 0; i < 3; i++) this._spawnIntroRod(spots[i], i);
        return true;
      }
      case 3: {
        for (let i = 3; i < spots.length; i++) this._spawnIntroRod(spots[i], i);
        // The long rod that divides (H = 1.5: two standard rods end to end), lying across the view.
        const long = neighbours.spawnAt({ position: L.pDiv }, { seed: 420, H: 1.5, scale: 1, wall: 1 });
        long.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), L.divAxis);
        long.group.visible = false;
        long.home = L.pDiv.clone();
        long.lag = 1.1;
        long.dividing = true;
        long.pinch = 0;
        long.tether = 0.6;
        long.state = { run: 1.5, tumble: 0, axis: new THREE.Vector3(1, 0, 0), thrust: 0, bundle: 0.5 };
        this.rods.push(long);
        this.long = long;
        return true;
      }
      case 4: {
        // Pre-pool the 2 daughter rods born at T.divide[1] (6.8 s) and the shed wall husk (8.0 s)
        // so neither moment allocates geometry or materials mid-shot.
        for (let k = 0; k < 2; k++) {
          const b = neighbours.spawnAt({ position: L.pDiv }, { seed: 430 + k, wall: 1 });
          b.group.visible = false;
          this._daughters.push(b);
        }
        const ref = { body: new THREE.Object3D(), R: this.hero.R, H: this.hero.H };
        ref.body.position.copy(L.pEsc);
        ref.body.quaternion.copy(L.qEsc);
        this.husk = createHusk(ref);
        this.husk.wall = 0;
        this.husk.group.visible = false;
        this.huskTurn = 0;
        this.scene.add(this.husk.group);
        this.cellPass.add(this.husk);
        return true;
      }
      case 5: {
        // Kick off shader compilation for MicroIntro's towers, pollen, crowd, and rod flagella
        // inside the real main scene (inheriting its fog & lights) against a linear HalfFloat RT
        // so Three.js caches the exact shader variants used by EffectComposer.
        if (renderer?.compile) {
          const prevGroupVis = this.group.visible;
          const rod0 = this.rods[0];
          const prevRodVis = rod0 ? rod0.group.visible : false;
          const prevRT = renderer.getRenderTarget();
          const tmpRT = prevRT ? null : new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
          try {
            if (tmpRT) renderer.setRenderTarget(tmpRT);
            this.group.visible = true;
            renderer.compile(this.group, this.camera, this.scene);
            if (rod0) {
              rod0.group.visible = true;
              renderer.compile(rod0.group, this.camera, this.scene);
            }
          } catch {
            /* compile on first draw fallback */
          } finally {
            if (tmpRT) {
              renderer.setRenderTarget(prevRT);
              tmpRT.dispose();
            }
            this.group.visible = prevGroupVis;
            if (rod0) rod0.group.visible = prevRodVis;
          }
        }
        this.prepared = true;
        return false;
      }
      default:
        this.prepared = true;
        return false;
    }
  }

  prepare(renderer = this.renderer) {
    while (this.prepareStep(renderer)) {
      /* drain synchronously */
    }
  }

  _spawnIntroRod([d, x, y, lag, scale], i) {
    const { L, neighbours } = this;
    const home = L.at(d, x, y);
    const b = neighbours.spawnAt({ position: home }, { seed: 400 + i, scale, wall: 1 });
    b.group.quaternion.setFromEuler(new THREE.Euler(this.rng() * 6, this.rng() * 6, this.rng() * 6));
    b.group.visible = false;
    b.home = home;
    b.lag = lag;
    this.rods.push(b);
    return b;
  }

  _buildTowers() {
    const { water, group } = this;
    const v0 = this.poseAt(0, new THREE.Vector3(), new THREE.Vector3(), true);
    const hf = v0.target.clone().sub(v0.pos).setY(0).normalize();
    const hr = new THREE.Vector3().crossVectors(hf, Y).normalize();
    this.towers = [];
    const mk = (tip, axis, length, r0, r1) => {
      const ax = axis.clone().normalize();
      const m = new THREE.Mesh(towerGeometry(length, r0, r1), propMaterial(towerFragment, water.dome, {
        uTint: { value: new THREE.Color(0.97, 1.03, 0.99) },
        uAxis: { value: ax },
        uFade: { value: 0 },
      }));
      m.quaternion.setFromUnitVectors(Y, ax);
      m.position.copy(tip).addScaledVector(ax, -length);
      m.userData.tip = tip.clone();
      group.add(m);
      this.towers.push(m);
      return m;
    };
    // The far hair: a great fluted column standing up out of the depth, left of the view, its tip
    // above the frame at first; we sink past it and see it whole as the view levels out.
    mk(v0.pos.clone().addScaledVector(hf, 190).addScaledVector(hr, -95).add(new THREE.Vector3(0, -40, 0)), new THREE.Vector3(0.06, 1, -0.04), 1400, 17, 9);
    // The near hair: leaning (lady's mantle hairs lie low and silky), passing on the right, nearer.
    const v1 = this.poseAt(1.9, new THREE.Vector3(), new THREE.Vector3(), true);
    const f1 = v1.target.clone().sub(v1.pos).normalize();
    const r1 = new THREE.Vector3().crossVectors(f1, Y).normalize();
    const u1 = new THREE.Vector3().crossVectors(r1, f1);
    mk(this.inView(1.9, 70, 21, 8), u1.clone().multiplyScalar(0.8).addScaledVector(r1, -0.35).addScaledVector(f1, -0.5), 1000, 8, 5);
  }

  _buildPollenAndCrowd() {
    const { water, group } = this;
    // Sculpted tricolporate pollen planet: three longitudinal colpi furrows, subtle equatorial pores,
    // and echinate exine ridges displacing the silhouette organically during descent.
    const wSeg = 48, hSeg = 32;
    const pollenGeo = new THREE.SphereGeometry(9, wSeg, hSeg);
    const pAttr = pollenGeo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const x = pAttr.getX(i), y = pAttr.getY(i), z = pAttr.getZ(i);
      const r0 = Math.hypot(x, y, z) || 9;
      const dx = x / r0, dy = y / r0, dz = z / r0;
      const phi = Math.atan2(dz, dx);
      const eq = Math.max(0, 1 - dy * dy);
      // Tricolporate colpi (3 furrows 120 deg apart) + gentle equatorial pore depression.
      const lobe = Math.pow(Math.max(0, Math.cos(3 * phi)), 6) * Math.pow(eq, 1.3);
      const pore = Math.pow(Math.max(0, Math.cos(3 * phi)), 12) * Math.exp(-dy * dy * 18);
      // Subtle organic lobing + echinate reticulate exine ridges suppressed inside furrows.
      const wx = dx * 13.5 + 0.65 * Math.sin(dy * 15.5 + 0.4);
      const wy = dy * 13.5 + 0.65 * Math.sin(dz * 15.5 + 1.9);
      const wz = dz * 13.5 + 0.65 * Math.sin(dx * 15.5 + 3.1);
      const ret = Math.abs(Math.sin(wx) * Math.cos(wy) + Math.sin(wy) * Math.cos(wz) + Math.sin(wz) * Math.cos(wx));
      const spine = Math.pow(Math.max(0, 1 - ret * 1.15), 2.2) * (1 - lobe);
      const organic = 0.016 * Math.sin(3 * dx + 0.7) * Math.cos(3 * dz - 0.5) - 0.022 * Math.cos(3 * phi) * eq;
      const scale = 1 + organic - 0.068 * lobe - 0.026 * pore + 0.042 * spine;
      pAttr.setXYZ(i, x * scale, y * scale, z * scale);
    }
    pollenGeo.computeVertexNormals();
    // Weld longitudinal seam normals (ix = 0 and ix = wSeg) so the sculpted exine shades seamlessly.
    const nAttr = pollenGeo.attributes.normal;
    const stride = wSeg + 1;
    for (let iy = 0; iy <= hSeg; iy++) {
      const i0 = iy * stride, i1 = i0 + wSeg;
      const nx = nAttr.getX(i0) + nAttr.getX(i1);
      const ny = nAttr.getY(i0) + nAttr.getY(i1);
      const nz = nAttr.getZ(i0) + nAttr.getZ(i1);
      const nl = Math.hypot(nx, ny, nz) || 1;
      nAttr.setXYZ(i0, nx / nl, ny / nl, nz / nl);
      nAttr.setXYZ(i1, nx / nl, ny / nl, nz / nl);
    }
    nAttr.needsUpdate = true;

    this.pollen = new THREE.Mesh(pollenGeo, propMaterial(pollenFragment, water.dome, {
      uLumen: { value: sceneColor(0xe8d3aa) },
      uMurus: { value: sceneColor(0xf8f1df) },
      uFade: { value: 0 },
    }));
    this.pollen.position.copy(this.inView(1.1, 95, -24, -12));
    this.pollen.rotation.set(0.4, 1.1, 0.2);
    group.add(this.pollen);

    // The crowd: resident bacteria clumped on and round the hairs, and layer under layer of them
    // loose in the water below, thinning away with depth (720 total instances for lean overdraw).
    const clusters = [];
    const at = (t, ahead, right, up) => this.inView(t, ahead, right, up);
    const layers = [
      [at(0.15, 150, 30, 20), 40, 56],
      [at(0.15, 230, -60, -10), 60, 82],
      [at(0.15, 330, 70, -30), 90, 112],
      [at(0.15, 470, -40, 40), 140, 142],
      [at(0.15, 650, 60, -60), 200, 158],
      [at(1.2, 110, 40, -25), 28, 52],
      [at(2.0, 120, -45, 25), 26, 42],
    ];
    for (const [center, radius, count] of layers) clusters.push({ center, radius, count, flat: 0.6 });
    // a clump along each hair, below its tip
    for (const tw of this.towers) {
      const ax = tw.material.uniforms.uAxis.value;
      clusters.push({ center: tw.userData.tip.clone().addScaledVector(ax, -260), radius: 24, count: 38, along: ax, length: 380 });
    }
    this.crowd = new Crowd({ clusters, seed: 11, near: [40, 75], sunDir: water.sunDir });
    this.crowd.aerial = 1 / 420;
    group.add(this.crowd.mesh);
  }

  // ---------------------------------------------------------------- start
  start() {
    if (this.started) return;
    this.started = true;
    const { water, cellPass, hero, neighbours, camera, controls, L } = this;
    this.saved = {
      near: camera.near,
      far: camera.far,
      flowSpeed: hero.shape.uFlowSpeed.value,
      flowAmp: hero.shape.uFlowAmp.value,
      quality: cellPass.quality,
      resolutionScale: cellPass.resolutionScale ?? 1,
      visible: [],
    };
    if (controls) controls.enabled = false;
    this.hud?.show?.(false, 0);

    // The crossing's flash, left at its peak by the director: it decays here over 0.35 s.
    this.flash0 = Math.max(this.look?.lens?.uniforms.uFlash?.value ?? 0, water.flash ?? 0);

    // The ordinary neighbours step out; the opening brings its own.
    neighbours.held = true;
    neighbours.hide(true);
    if (!this.prepared) this.prepare(this.renderer);
    if (this.group) this.group.visible = true;
    for (let i = 0; i < this.rods.length; i++) this.rods[i].group.visible = true;

    // The hero starts walled, a plain rod at the front's edge, swimming on a short tether.
    hero.wall = 1;
    hero.mute = 1;
    hero.squeeze = { normal: new THREE.Vector3(0, 1, 0), offset: 0.5, depth: 0, width: 0.22 };
    hero.shape.uFlowAmp.value = hero.flowAmp * 0.25;
    // Its flow keeps real time through the time-lapse (the escape is on real-time keys).
    this.flowPhase = clock.uTime.value * this.saved.flowSpeed + hero.shape.uSeed.value;
    hero.shape.uFlowSpeed.value = 0;
    this.free = { obj: new THREE.Object3D(), state: null };
    this.free.obj.position.copy(L.pEsc).add(new THREE.Vector3(0.6, -0.4, 0.5));
    this.free.obj.quaternion.copy(L.qEsc).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.9));
    hero.group.position.copy(this.free.obj.position);
    hero.group.quaternion.copy(this.free.obj.quaternion);
    this.heroParts(0);

    // the salt front: tear water warmer and brighter, layered like heat haze
    water.setFront({ normal: L.n, offset: L.frontOffset, width: 600, edge: 12, strength: 1, reach: 1200, layers: 15, tint: [1.09, 1.06, 0.99], depth: 140, motes: [1.0, 0.78, 0.48] });
    cellPass.setSaltTints?.([1.08, 1.04, 0.95], [0.94, 0.97, 1.02]);

    this.bindInput();
    if (this.audio) this.audio.start();
    this.update(0, 0);
  }

  // The insides the CellPass volume doesn't draw (complexes, polysomes, free proteins) dissolve
  // while the hero is walled and come back with its bloom (dithered via organicMaterial's uOpacity).
  heroParts(presence) {
    const hero = this.hero;
    if (!this.parts) {
      const keep = new Set();
      for (const f of hero.flagella) keep.add(f.filament);
      for (const m of [hero.motors?.mesh, hero.motors?.rotor, hero.motors?.mark]) if (m) keep.add(m);
      this.parts = [];
      hero.body.traverse((o) => {
        if (o.isMesh && !keep.has(o) && o.material.uniforms?.uOpacity) this.parts.push(o);
      });
      this.saved.visible = this.parts.map((o) => o.visible);
    }
    const p = THREE.MathUtils.clamp(presence, 0, 1);
    if (p === this.partsAt) return;
    this.partsAt = p;
    this.parts.forEach((o, i) => {
      o.material.uniforms.uOpacity.value = p;
      o.visible = this.saved.visible[i] && p > 0.001;
    });
  }

  bindInput() {
    if (this._boundInput) return;
    this._boundInput = true;
    const el = this.renderer.domElement;
    const lk = this.look_;
    const SWIM_HANDOFF_KEYS = new Set([
      'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'KeyQ', 'KeyC', 'ShiftLeft', 'ShiftRight',
    ]);
    this.onDown = (e) => {
      lk.dragging = true;
      lk.x = e.clientX;
      lk.y = e.clientY;
    };
    this.onMove = (e) => {
      if (lk.dragging) {
        const k = 0.12 * D2R;
        lk.yaw = THREE.MathUtils.clamp(lk.yaw - (e.clientX - lk.x) * k, -10 * D2R, 10 * D2R);
        lk.pitch = THREE.MathUtils.clamp(lk.pitch - (e.clientY - lk.y) * k, -10 * D2R, 10 * D2R);
        lk.x = e.clientX;
        lk.y = e.clientY;
        lk.looked = true;
      } else {
        // Subtle passive pointer look-around (+/- 3.2 deg) so the lens feels alive under the hand.
        const nx = (e.clientX / Math.max(innerWidth, 1)) * 2 - 1;
        const ny = (e.clientY / Math.max(innerHeight, 1)) * 2 - 1;
        lk.hoverYaw = THREE.MathUtils.clamp(-nx * 3.2 * D2R, -3.5 * D2R, 3.5 * D2R);
        lk.hoverPitch = THREE.MathUtils.clamp(-ny * 2.4 * D2R, -3.0 * D2R, 3.0 * D2R);
      }
    };
    this.onUp = () => {
      lk.dragging = false;
    };
    this.onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        lk.keys.add(e.code);
        lk.looked = true;
      }
      // Once the soft hero finishes squeezing out (~11.8 s), any intentional swim key
      // smoothly triggers the 1.6 s Hermite glide directly into gameplay.
      if (!e.repeat && SWIM_HANDOFF_KEYS.has(e.code) && this.canHandOver) {
        this.handOver();
      }
    };
    this.onKeyUp = (e) => {
      lk.keys.delete(e.code);
    };
    this.onBlur = () => {
      lk.keys.clear();
      lk.dragging = false;
    };
    el.addEventListener('pointerdown', this.onDown);
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);
    addEventListener('pointercancel', this.onUp);
    addEventListener('keydown', this.onKeyDown);
    addEventListener('keyup', this.onKeyUp);
    addEventListener('blur', this.onBlur);
  }

  // ---------------------------------------------------------------- the frame
  get canHandOver() {
    return this.started && !this.done && this.glideAt === null && this.t >= T.gaze;
  }

  // Is the hero within the central gaze region: its screen centre within 0.15 of the frame height
  // of `ndc` (the centre of the view by default)?
  gazeOnHero(ndc = { x: 0, y: 0 }) {
    const p = this._v[3].copy(this.hero.group.position).project(this.camera);
    if (p.z > 1) return false;
    const dx = ((p.x - ndc.x) * this.camera.aspect) / 2, dy = (p.y - ndc.y) / 2;
    return Math.hypot(dx, dy) <= 0.15;
  }

  // Start shot 7 now: the rest of the ease to the start pose folds into the 1.6 s glide. Only once
  // the squeeze has finished (from 11.8 s); an earlier exit is skip()'s job.
  handOver() {
    if (!this.canHandOver) return;
    this.beginGlide(this.t);
  }

  beginGlide(t) {
    this.glideAt = t;
    const hero = this.hero.group;
    this.glide = {
      p0: hero.position.clone(),
      q0: hero.quaternion.clone(),
      o0: this.camera.position.clone().sub(hero.position),
      v0: this.camVel ? this.camVel.clone() : new THREE.Vector3(),
      target0: (this.target ?? hero.position).clone(),
    };
    this.say('[a held chord]', 3);
  }

  say(text, seconds) {
    try {
      this.caption?.(text, seconds);
    } catch {
      /* captions never stop the opening */
    }
  }

  update(real, t) {
    if (!this.started || this.done) return;
    const prevT = this.t;
    this.t = t;
    const wdt = real * this.timeScale;
    this.timeScale = this.scaleAt(t);
    if (this.glideAt === null && t >= T.glide) this.beginGlide(T.glide);
    const gu = this.glideAt === null ? 0 : THREE.MathUtils.clamp((t - this.glideAt) / T.glideLen, 0, 1);
    this.updateCuts(t);

    this.updateLight(t, gu);
    this.updateHero(real, wdt, t, gu);
    this.updateHusk(real, t, gu);
    this.updateRods(wdt, t);
    this.updateCamera(real, t, gu);
    this.updateWater(t, gu);
    this.updateSalt();
    this.updateGaze(real, t);
    this.updateQuality(real, t);
    this.updateSound(t, prevT);

    if (this.glideAt !== null && t >= this.glideAt + T.hud && !this.hudShown) {
      this.hudShown = true;
      this.hud?.show?.(true, 1.2);
    }
    if (gu >= 1) this.finish();
  }

  // Reduced motion: which still framing is wanted, and the cut handshake (one frame's notice).
  updateCuts(t) {
    this.cutRequest = false;
    if (!this.reducedMotion) return;
    const want = this.glideAt !== null ? 3 : t < T.cuts[0] ? 0 : t < T.cuts[1] ? 1 : 2;
    if (want === this.rmFrame) return;
    if (!this.cutPending) {
      // hold this framing one more frame and let the director keep it
      this.cutPending = true;
      this.cutRequest = true;
      try {
        this.onCut?.();
      } catch {
        /* the cut happens anyway */
      }
      return;
    }
    this.cutPending = false;
    this.rmFrame = want;
  }

  // Palette, sun, rays, and seamless wet-mount dawn -> morning glacial-teal continuity with lens.js.
  updateLight(t, gu) {
    const s = Math.max(this.morningAt(t), this.glideAt !== null ? smooth(0, 1, gu) : 0);
    this.morning = s;
    const drop = lerpDrop(DAWN, LOOK.drop, s, this._drop);
    // Just under the meniscus, a gentle sunlit-leaf sea-glass tint opens depth without brightfield
    // pastel washout, blending cleanly into lens.js's wet-mount DAWN -> MORNING teal palette so
    // Shot 6 and Frame 1 of gameplay match seamlessly.
    const leaf = (1 - s) * (1 - smooth(2.6, 5.8, t));
    if (leaf > 0) {
      const skin = 1 - smooth(0.25, 2.2, t);
      drop.deep = lerpHex(drop.deep, lerpHex(0x234c54, 0x3b6e72, skin), (0.42 + 0.24 * skin) * leaf);
      drop.abyss = lerpHex(drop.abyss, lerpHex(0x132f38, 0x204750, skin), (0.45 + 0.22 * skin) * leaf);
      drop.haze = lerpHex(drop.haze, lerpHex(drop.horizon, drop.deep, 0.28), 0.7 * leaf);
      drop.meniscus = lerpHex(drop.meniscus, 0xa8cfc8, 0.35 * leaf);
    }
    applyDrop(drop, { water: this.water, cellPass: this.cellPass, lens: this.look?.lens });
    this.water.shaftGain = smooth(0.25, 0.78, s);
    // Standalone flash decay (when run without Intro's VeilPass) capped gently at 0.62.
    let flash = this.flash0 > 0 ? Math.min(this.flash0, 0.62) * (1 - smooth(0, 0.35, t)) : 0;
    if (this.reducedMotion && !this.onCut) {
      for (const at of [T.cuts[0], T.cuts[1], this.glideAt ?? T.glide]) {
        const d = Math.abs(t - at);
        if (d < 0.5) flash = Math.max(flash, 0.32 * (1 - d / 0.5));
      }
    }
    this.water.flash = 0;
    if (this.look?.lens?.uniforms.uFlash) this.look.lens.uniforms.uFlash.value = Math.min(flash, 0.62);
    else this.water.flash = Math.min(flash, 0.62);
  }

  // The hero: a walled rod swimming on a tether, slowing, then the escape and the bloom, then
  // eased to the start pose.
  updateHero(real, wdt, t, gu) {
    const { hero, L } = this;
    const g = hero.group;
    // free swimming (walled) until it is gathered to the escape pose by 8 s
    const fo = this.free.obj;
    const pace = 0.45 * (1 - smooth(5.5, 7, t));
    const drive = this.swim(this.free, wdt, pace);
    const pull = this._v[0].copy(L.pEsc).sub(fo.position);
    const dist = pull.length();
    if (dist > 1.2) fo.position.addScaledVector(pull.normalize(), (dist - 1.2) * Math.min(1, 2 * wdt));
    const gather = smoother(5.8, 8, t);
    g.position.copy(fo.position).lerp(L.pEsc, gather);
    g.quaternion.copy(fo.quaternion).slerp(L.qEsc, gather);

    // the escape: out through the slit, slow to start (pressing), quick in the middle, easing out
    const ex = smoother(T.exit[0], T.exit[1], t);
    const dy = 1.3 * ex;
    g.position.addScaledVector(L.exit, dy);
    // after: a slight drift, then it swims (eased) to the start pose
    const settle = this.glideAt === null ? smoother(T.settle[0], T.settle[1], t) : 1;
    if (t > T.exit[1]) {
      const k = 1 - settle;
      g.position.x += 0.12 * Math.sin((t - T.exit[1]) * 0.9) * k;
      g.position.y += 0.08 * Math.sin((t - T.exit[1]) * 0.7 + 1) * k;
    }
    g.position.lerp(ORIGIN, settle);
    g.quaternion.slerp(L.qFinal, settle);
    if (this.glideAt !== null) {
      // whatever is left of the ease folds into the glide
      const u = smoother(0, 1, gu);
      g.position.copy(this.glide.p0).lerp(ORIGIN, u);
      g.quaternion.copy(this.glide.q0).slerp(L.qFinal, u);
    }

    // the wall: on the hero until 8 s, then on the husk
    hero.wall = 1 - smooth(T.wall, T.wall + 0.6, t);
    hero.mute = 1 - smooth(T.bloom[0], T.bloom[1], t);
    this.heroParts(smooth(T.bloom[0] + 0.3, T.bloom[1], t));
    // the waist where it passes the slit (body space: the slit plane is at y = 0.5 - dy), deepest
    // mid-slit; depth and width keep the field's slope under 2
    const sq = hero.squeeze;
    sq.offset = 0.52 - dy;
    sq.depth = 0.18 * smooth(0, 0.3, dy) * (1 - smooth(1.0, 1.3, dy));
    sq.width = 0.22;
    // free of the wall it rounds up (wider, shorter), then lengthens back into its rod
    const r = smooth(T.round[0], T.round[1], t) * (1 - smooth(T.round[2], T.round[3], t)) * (this.glideAt === null ? 1 : 1 - smooth(0, 0.6, gu));
    g.scale.set(1 + 0.09 * r, 1 + 0.09 * r, 1 - 0.16 * r);
    // soft now: the flow wakes, it trembles, then calms
    const soft = smooth(9.4, 11.6, t);
    hero.shape.uFlowAmp.value = hero.flowAmp * (0.25 + 0.75 * soft) * (1 + 0.35 * smooth(10.5, 11.5, t) * (1 - smooth(12, 14, t)));
    hero.wobbleBoost = 1 + 2 * smooth(T.tremble[0], T.tremble[0] + 0.4, t) * (1 - smooth(10.5, T.tremble[1], t));
    // its own flow on real time
    this.flowPhase += real * this.saved.flowSpeed;
    hero.shape.uSeed.value = this.flowPhase;

    // flagella: running bundle while walled, trailing together behind it through the escape (never
    // splayed across the subject), easing into the game's idle bundle as it swims and glides
    let bundle, omega, thrust;
    if (t < T.wall) {
      bundle = drive.bundle;
      omega = drive.omega;
      thrust = drive.thrust;
    } else {
      const stiff = this.glideAt !== null ? smooth(0, 0.8, gu) : 0;
      const swim = smooth(12, 13, t) * (1 - smooth(15.5, 17, t)) * (1 - stiff);
      bundle = 0.8 - (0.8 - 0.55) * Math.max(stiff, swim);
      omega = 2 + 6 * swim + 4 * stiff;
      thrust = 0.25 * swim;
    }
    // ...and softer sea-glass tone while trailing through the escape, so they never outdraw the cell
    this.flagellaTone(smooth(8.4, 9.2, t) * (1 - smooth(12.2, 13.8, t)) * (this.glideAt === null ? 1 : 1 - smooth(0, 0.5, gu)));
    const hd = (this._heroDrive ??= {});
    hd.thrust = thrust;
    hd.bundle = bundle;
    hd.omega = omega;
    hero.update(wdt, hd);
  }

  // The hero's filaments eased toward the wet-mount sea-glass teal water (0 their own colour).
  flagellaTone(k) {
    const fl = this.hero.flagella;
    this.flagColors ??= fl.map((f) => f.material.uniforms.uColor.value.clone());
    this._pale ??= new THREE.Color(0x7bb4b0);
    for (let i = 0; i < fl.length; i++) fl[i].material.uniforms.uColor.value.copy(this.flagColors[i]).lerp(this._pale, 0.52 * k);
  }

  // Run and tumble on a seeded clock (so ?t= jumps are repeatable). pace 0 stops it.
  swim(cell, dt, pace) {
    const s = (cell.state ??= { run: 1 + this.rng() * 2, tumble: 0, axis: new THREE.Vector3(1, 0, 0), thrust: 0, bundle: 1 });
    const out = (s.drive ??= { thrust: 0, bundle: 0, omega: 0 });
    const o = cell.obj ?? cell.group;
    if (s.tumble > 0) {
      s.tumble -= dt;
      o.quaternion.premultiply(this._q.setFromAxisAngle(s.axis, 4 * Math.min(pace * 2, 1) * dt));
      s.thrust += (0 - s.thrust) * (1 - Math.exp(-dt / 0.1));
      s.bundle += (0 - s.bundle) * (1 - Math.exp(-dt / 0.15));
      if (s.tumble <= 0) s.run = 1 + this.rng() * 3;
    } else {
      s.run -= dt;
      s.thrust += (pace - s.thrust) * (1 - Math.exp(-dt / 0.12));
      s.bundle += (Math.min(pace * 2, 1) - s.bundle) * (1 - Math.exp(-dt / 0.2));
      if (s.run <= 0 && pace > 0.05) {
        s.tumble = 0.4 + this.rng() * 0.4;
        s.axis.set(this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5).normalize();
      }
    }
    o.position.addScaledVector(this._v[2].set(0, 0, 1).applyQuaternion(o.quaternion), s.thrust * 4.5 * dt);
    out.thrust = s.thrust;
    out.bundle = s.bundle;
    out.omega = (8 + s.thrust * 22) * Math.min(pace * 3 + 0.15, 1);
    return out;
  }

  // The empty wall: appears as the hero's wall goes, opens its slit, then turns slowly and drifts a
  // little; both ease to rest across the glide, so it lies still when the game takes over.
  updateHusk(real, t, gu) {
    if (t < T.wall) return;
    const { L } = this;
    if (!this.husk) {
      // Fallback if prepare() was skipped: make at the escape pose
      const ref = { body: new THREE.Object3D(), R: this.hero.R, H: this.hero.H };
      ref.body.position.copy(L.pEsc);
      ref.body.quaternion.copy(L.qEsc);
      this.husk = createHusk(ref);
      this.huskTurn = 0;
      this.scene.add(this.husk.group);
      this.cellPass.add(this.husk);
    }
    const h = this.husk;
    h.group.visible = true;
    h.wall = smooth(T.wall, T.wall + 0.6, t);
    h.split = smoother(T.split[0], T.split[1], t);
    const rest = this.glideAt === null ? 0 : smooth(0, 1, gu);
    const rate = 0.15 * smooth(T.exit[1] - 0.6, T.exit[1] + 0.6, t) * (1 - rest);
    this.huskTurn += rate * real;
    const drift = this.glideAt === null ? smoother(T.exit[1], T.glide + T.glideLen, t) : this.huskDriftAt(gu);
    h.group.position.copy(L.pEsc).addScaledVector(L.huskDrift, drift);
    h.group.quaternion.copy(L.qEsc).multiply(this._q.setFromAxisAngle(this._v[0].set(0.25, 0, 1).normalize(), this.huskTurn));
    h.update();
  }

  // How far the husk's drift has come by glide progress gu (it must arrive with the glide, however
  // early the glide starts).
  huskDriftAt(gu) {
    const g = this.glide;
    if (!g) return 0;
    g.drift0 ??= smoother(T.exit[1], T.glide + T.glideLen, this.glideAt);
    return g.drift0 + (1 - g.drift0) * smoother(0, 1, gu);
  }

  // The walled rods out in the mixed water: run and tumble on a tether, then slow, swell, round up
  // and go hypodense (each on its own lag). The long rod pinches in two first.
  updateRods(wdt, t) {
    const { neighbours } = this;
    for (let i = this.rods.length - 1; i >= 0; i--) {
      const b = this.rods[i];
      const lag = b.lag;
      // a daughter's home moves off from where it was born over a few seconds, so the two swim apart
      // rather than leap (the tether pulls hard under the time-lapse)
      if (b.homeTo) b.home.lerpVectors(b.homeFrom, b.homeTo, smoother(b.born + 0.2, b.born + 3.2, t));
      // (a newborn daughter finds its stroke over a moment: it doesn't dart off its sister)
      const pace = (b.dividing ? 0.25 : 1) * (1 - smooth(6.5 + lag, 9 + lag, t)) * (b.born != null ? smooth(b.born, b.born + 1.2, t) : 1);
      const drive = this.swim(b, wdt, pace);
      const off = this._v[0].copy(b.home).sub(b.group.position);
      const d = off.length();
      const tether = b.tether ?? 3;
      if (d > tether) b.group.position.addScaledVector(off.normalize(), (d - tether) * Math.min(1, 1.5 * wdt));
      // and keep a little way off the lens (a swollen ghost right in front of it is only a pale disc)
      const away = this._v[1].copy(b.group.position).sub(this.camera.position);
      const dc = away.length();
      if (dc < 5.5) b.group.position.addScaledVector(away.normalize(), (5.5 - dc) * Math.min(1, 2 * wdt + 0.05));
      // swelling, rounding, going hypodense
      const sw = smooth(7.5 + lag, 10.5 + lag, t);
      if (!b.dividing) {
        b.R = 0.5 + 0.18 * sw;
        b.H = (b.H0 ?? 0.5) - ((b.H0 ?? 0.5) - 0.26) * sw;
      }
      // hypodense through the time-lapse (pale, swollen ghosts by 12 s), then thinning to nothing
      const fade = 0.62 * smooth(8.4 + 0.8 * lag, 11.6 + 0.4 * lag, t) + 0.38 * smooth(12, 15 + lag, t);
      b.ghost = Math.max(fade, this.glideAt === null ? 0 : smooth(this.glideAt, this.glideAt + 1.5, t));
      // the motors and filaments go with the wall's life: a swelling cell has stopped swimming
      const bare = b.ghost < 0.3 && sw < 0.3;
      for (const f of b.flagella) f.filament.visible = bare;
      if (b.motors) {
        for (const m of [b.motors.mesh, b.motors.rotor, b.motors.mark]) if (m) m.visible = bare;
      }
      drive.bundle *= 1 - sw;
      b.update(wdt, drive);
      if (b.ghost >= 1 && !b.gone) {
        b.gone = true;
        b.group.visible = false;
      }
    }
    // the division: the furrow deepens, then two pre-pooled standard rods take the long one's place
    const long = this.long;
    if (long && !long.split) {
      long.pinch = smoother(T.divide[0], T.divide[1], t);
      if (t >= T.divide[1]) {
        long.split = true;
        const ax = this._v[1].set(0, 0, 1).applyQuaternion(long.group.quaternion);
        const sgns = [1, -1];
        for (let k = 0; k < 2; k++) {
          const sgn = sgns[k];
          const pos = long.group.position.clone().addScaledVector(ax, sgn * 1.0 * long.group.scale.x);
          const pooled = this._daughters.length ? this._daughters.shift() : null;
          const b = pooled ?? neighbours.spawnAt({ position: pos, quaternion: long.group.quaternion }, { seed: 430 + k, wall: 1 });
          b.group.position.copy(pos);
          b.group.quaternion.copy(long.group.quaternion);
          b.group.visible = true;
          b.gone = false;
          b.ghost = 0;
          // the daughters swim off a little way into the mixed water, away from the lens
          b.homeTo = pos.clone().addScaledVector(ax, sgn * 1.5).addScaledVector(this.L.beyond, 8).addScaledVector(this.L.right, -2.5);
          b.homeFrom = pos.clone();
          b.home = pos.clone();
          b.born = t;
          b.lag = long.lag + (sgn > 0 ? 0.1 : 0.35);
          b.tether = 1.2;
          b.state = { run: 0.6 + (sgn > 0 ? 0.4 : 1.1), tumble: 0, axis: new THREE.Vector3(1, 0, 0), thrust: 0, bundle: 0.5 };
          this.rods.push(b);
        }
        // Hide now, despawn lazily on dispose() to avoid a mid-shot GL delete stall.
        long.group.visible = false;
        long.gone = true;
        this._oldLong = long;
        const idx = this.rods.indexOf(long);
        if (idx >= 0) this.rods.splice(idx, 1);
        this.long = null;
      }
    }
  }

  // Where the keyed path puts the camera and what it looks at, at t (full motion; or, with
  // reduced motion and full = false, the still framing that is showing).
  poseAt(t, pos = new THREE.Vector3(), target = new THREE.Vector3(), full = false) {
    const L = this.L;
    if (this.reducedMotion && !full && L.stills) {
      const s = L.stills[Math.min(this.rmFrame, 2)];
      return { pos: pos.copy(s.pos), target: target.copy(s.target) };
    }
    // the target: from beyond the hero to the hero's wall (the hero stays about the same share of
    // the frame off-centre as the frame shrinks), toward the dividing rod while it divides, then
    // along the hero's way out, then with the hero to its start pose
    const D = Math.exp(this.camPath[0](t));
    const D0 = D / CAM[0][1];
    target.copy(L.t0).lerp(L.pEsc, 1 - D0 * (1 - smoother(2.5, 5, t)));
    if (L.pDiv) {
      const w = smoother(3.4, 4.6, t) * (1 - smoother(6.6, 8.2, t));
      target.addScaledVector(this._v[3].copy(L.pDiv).sub(L.pEsc), 0.45 * w);
    }
    target.addScaledVector(L.exit, 1.3 * (0.62 * smoother(8.2, 11.2, t) + 0.38 * smoother(11, 13.5, t)));
    target.lerp(ORIGIN, smoother(T.settle[0], T.settle[1], t));
    pos.copy(target).addScaledVector(dir(this.camPath[1](t), this.camPath[2](t), this._v[3]), D);
    return { pos, target };
  }

  // A point placed in the view the camera has at time t (full motion): `ahead` µm along its line
  // of sight, then right and up (µm) across it.
  inView(t, ahead, right, up) {
    const { pos, target } = this.poseAt(t, new THREE.Vector3(), new THREE.Vector3(), true);
    const f = target.clone().sub(pos).normalize();
    const r = new THREE.Vector3().crossVectors(f, Y).normalize();
    const u = new THREE.Vector3().crossVectors(r, f);
    return pos.addScaledVector(f, ahead).addScaledVector(r, right).addScaledVector(u, up);
  }

  // The camera: the keyed path (or reduced motion's stills), then the glide; look-around on top.
  updateCamera(real, t, gu) {
    const { camera, hero } = this;
    const target = this._v[1];
    const pos = this._v[2];
    if (this.reducedMotion && this.glideAt !== null && this.rmFrame === 3) {
      // the start pose, still; the hero glides into it
      pos.copy(START_OFFSET);
      target.set(0, 0, 0);
    } else if (this.glideAt === null || this.reducedMotion) {
      this.poseAt(t, pos, target);
      // velocity, for a seamless glide
      if (real > 0) (this.camVel ??= new THREE.Vector3()).copy(pos).sub(camera.position).divideScalar(real);
    } else {
      const G = this.glide;
      // cubic Hermite in the offset from the hero: from where it was (and how it moved) to the start
      // pose, arriving at zero velocity
      const u = gu, u2 = u * u, u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2;
      const off = this._v[0].copy(G.o0).multiplyScalar(h00).addScaledVector(START_OFFSET, h01);
      off.addScaledVector(G.v0, h10 * T.glideLen * 0.6);
      pos.copy(hero.group.position).add(off);
      // the look settles onto the hero early in the glide (it already is there unless handed over early)
      target.copy(G.target0).lerp(hero.group.position, smoother(0, 0.6, u));
    }
    camera.position.copy(pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    // Look-around: subtle pointer drift, drag look, and keyboard Arrow keys (+/- 10 deg),
    // ArrowUp tilts camera view UP and ArrowDown tilts view DOWN (matching player.js),
    // springing smoothly back to center and settling cleanly to 0 across the glide.
    const lk = this.look_;
    const kx = (lk.keys.has('ArrowLeft') ? 1 : 0) - (lk.keys.has('ArrowRight') ? 1 : 0);
    const ky = (lk.keys.has('ArrowUp') ? 1 : 0) - (lk.keys.has('ArrowDown') ? 1 : 0);
    if (kx || ky) {
      lk.yaw = THREE.MathUtils.clamp(lk.yaw + kx * 18 * D2R * real, -10 * D2R, 10 * D2R);
      lk.pitch = THREE.MathUtils.clamp(lk.pitch + ky * 15 * D2R * real, -10 * D2R, 10 * D2R);
    } else if (!lk.dragging) {
      const k = Math.exp(-real / 0.55);
      const aimYaw = this.glideAt === null ? lk.hoverYaw : 0;
      const aimPitch = this.glideAt === null ? lk.hoverPitch : 0;
      lk.yaw = aimYaw + (lk.yaw - aimYaw) * k;
      lk.pitch = aimPitch + (lk.pitch - aimPitch) * k;
    }
    const fade = this.glideAt === null ? 1 : 1 - smooth(0, 0.7, gu);
    if (lk.yaw || lk.pitch) {
      camera.rotateOnWorldAxis(this._v[3].set(0, 1, 0), lk.yaw * fade);
      camera.rotateX(lk.pitch * fade);
    }
    const D = camera.position.distanceTo(target);
    this.focus = D;
    this.frameHeight = 2 * D * TAN;
    (this.target ??= new THREE.Vector3()).copy(target);
    // the camera's elevation over what it looks at (degrees)
    this.camElev = Math.asin(THREE.MathUtils.clamp((pos.y - target.y) / Math.max(D, 1e-6), -1, 1)) / D2R;
  }

  // Haze, caustics, the clip planes and the intro's own things, all scaled to the distance so the
  // drop looks equally deep at every scale.
  updateWater(t, gu) {
    const { camera, water, cellPass } = this;
    const D = this.focus;
    const fog = 0.02 * Math.min(1, 12 / D);
    water.setFogDensity(fog);
    (this._fogEnv ??= { fogDensity: 0 }).fogDensity = fog;
    cellPass.setEnvironment(this._fogEnv);
    water.setScale(THREE.MathUtils.clamp(D / START_D, 1, 40));
    camera.near = Math.max(0.02, 0.0032 * D);
    camera.far = Math.max(800, 8 * D);
    camera.updateProjectionMatrix();
    // Everything of the intro's own is gone by the end of the glide, however early it starts.
    // the salt front thins away as the glide brings the game's water back
    const u = water.dome.material.uniforms;
    u.uFrontP.value.w = 1 - this.late(13, 17.5, t, gu);
    const reach = Math.min(1200, 1.4 / fog);
    u.uFrontT.value.x = reach;
    u.uFrontK.value = THREE.MathUtils.clamp(0.4 * reach, 24, 160);
    // the crowd and the props sink into the depth, then go
    const rm = this.reducedMotion;
    this.crowd.opacity = 0.32 * (1 - (rm ? (this.rmFrame > 0 ? 1 : 0) : this.late(3, 5, t, gu)));
    const sink = rm ? (this.rmFrame > 0 ? 1 : 0) : smooth(2.8, 4.4, t);
    for (const tw of this.towers) {
      tw.material.uniforms.uFade.value = sink;
      tw.visible = sink < 1;
    }
    const pf = rm ? (this.rmFrame > 0 ? 1 : 0) : smooth(2.6, 3.6, t);
    this.pollen.material.uniforms.uFade.value = pf;
    this.pollen.visible = pf < 1;
    // The caustic net: in shot 6 the view looks up into the light, so the net sits right behind the
    // cells; there it is only a soft, moving veil of glow (no sharp threads) until the camera rises
    // above level in the glide. Reduced motion keeps it low until the start pose.
    const back = rm ? (this.glideAt !== null ? smooth(0, 1, gu) : 0) : this.late(13, 17.5, t, gu);
    water.caustics = 1 - 0.7 * smooth(4, 6.5, t) * (1 - back);
    water.causticThreads = smooth(5, 15, this.camElev ?? 0) * (rm && this.glideAt === null ? 0 : 1);
    const bufH = this.renderer.getDrawingBufferSize(this._size ??= new THREE.Vector2()).y;
    if (this.crowd && (bufH !== this._crowdH || camera.fov !== this._crowdFov)) {
      this._crowdH = bufH;
      this._crowdFov = camera.fov;
      this.crowd.resize(bufH, camera.fov);
    }
  }

  late(a, b, t, gu) {
    return Math.max(smooth(a, b, t), smooth(0, 0.9, gu));
  }

  // Each cell is tinted by the tear water round it: the soft one's side warm and luminous, the
  // dying rods' side cool and grey.
  saltOf(p, span) {
    return smooth(0.02, 0.3, this.water.saltAt?.(p) ?? 0) * span;
  }
  updateSalt() {
    const span = smooth(0, 0.3, this.water.dome.material.uniforms.uFrontP.value.w);
    this.hero.salt = this.saltOf(this.hero.group.position, span);
    if (this.husk) this.husk.salt = this.saltOf(this.husk.group.position, span);
    for (let i = 0; i < this.rods.length; i++) this.rods[i].salt = this.saltOf(this.rods[i].group.position, span);
  }

  updateGaze(real) {
    if (!this.autoGaze || !this.canHandOver) return;
    const lk = this.look_;
    const looking = lk.dragging || lk.keys.size > 0;
    if (lk.looked && !looking && this.gazeOnHero()) lk.rest += real;
    else lk.rest = 0;
    if (lk.rest >= 0.8) this.handOver();
  }

  // Dynamically lowers CellPass resolutionScale (~0.75) and quality (~0.7) while 4+ raymarched
  // cells share the screen during MicroIntro, then smoothly restores full resolution/quality
  // once rods fade or the glide begins (before gameplay handoff).
  updateQuality(real, t) {
    if (!this.adaptQuality || !this.saved) return;
    if (real > 0) {
      this.frameEma = this.frameEma === undefined ? real : this.frameEma + (real - this.frameEma) * 0.1;
    }
    let activeCells = 1; // hero
    for (let i = 0; i < this.rods.length; i++) {
      const b = this.rods[i];
      if (!b.gone && b.group.visible && (b.ghost ?? 0) < 0.98) activeCells++;
    }
    if (this.husk && this.husk.group.visible && this.husk.wall > 0) activeCells++;
    const crowded = this.glideAt === null && activeCells >= 4;
    const inSqueeze = t >= 8.8 && t <= 11.8;
    const wantQ = crowded
      ? Math.min(this.saved.quality, inSqueeze && (this.frameEma ?? 0) > 1 / 45 ? 0.62 : 0.7)
      : inSqueeze && (this.frameEma ?? 0) > 1 / 40
        ? Math.min(this.saved.quality, 0.7)
        : this.saved.quality;
    if (this.cellPass.quality !== wantQ) this.cellPass.quality = wantQ;

    const wantScale = crowded ? Math.min(this.saved.resolutionScale, 0.75) : this.saved.resolutionScale;
    if (Math.abs((this.cellPass.resolutionScale ?? 1) - wantScale) > 0.01) {
      this.cellPass.resolutionScale = wantScale;
      const sz = this.renderer.getDrawingBufferSize(this._size ??= new THREE.Vector2());
      this.cellPass.setSize(sz.x, sz.y);
    }
  }

  updateSound(t, prevT) {
    const crossed = (at) => prevT < at && t >= at;
    if (crossed(3.0)) this.say('[thin glass tones]', 3);
    if (crossed(T.wall)) this.say('[a soft, warm wobble]', 3);
    if (crossed(9.6)) this.say('[the glass tones fade one by one]', 3);
    const a = this.audio;
    if (a) a.update(this.rods, this.hero.wall, smooth(2.6, 4.2, t));
    if (this.glideAt !== null && !this.chorded) {
      this.chorded = true;
      a?.chord();
    }
    if (this.hudShown && !this.rippled) {
      this.rippled = true;
      a?.ripple();
      this.say('[a soft click-ripple]', 2);
    }
  }

  // ---------------------------------------------------------------- the end
  // The last frame: exactly the prototype's start pose, the morning, the game's water.
  finish() {
    if (this.done) return;
    const { camera, controls, hero, water, cellPass } = this;
    const saved = this.saved ?? {
      near: camera.near,
      far: camera.far,
      flowSpeed: hero.shape.uFlowSpeed.value,
      flowAmp: hero.shape.uFlowAmp.value,
      quality: cellPass.quality,
      resolutionScale: cellPass.resolutionScale ?? 1,
      visible: [],
    };
    hero.group.position.set(0, 0, 0);
    hero.group.quaternion.copy(this.L.qFinal);
    hero.group.rotation.set(0, START_YAW, 0);
    hero.group.scale.set(1, 1, 1);
    hero.wall = 0;
    hero.mute = 0;
    hero.squeeze = null;
    hero.salt = undefined;
    hero.wobbleBoost = 1;
    if (this.flagColors) this.flagellaTone(0);
    hero.shape.uFlowAmp.value = saved.flowAmp;
    // hand the flow back to world time without a jump in its phase
    hero.shape.uFlowSpeed.value = saved.flowSpeed;
    if (this.flowPhase !== undefined) {
      hero.shape.uSeed.value = this.flowPhase - clock.uTime.value * saved.flowSpeed;
    }
    if (this.parts) this.heroParts(1);
    camera.position.copy(START_OFFSET);
    camera.up.set(0, 1, 0);
    camera.near = saved.near;
    camera.far = saved.far;
    camera.updateProjectionMatrix();
    camera.lookAt(0, 0, 0);
    if (controls) {
      controls.target.set(0, 0, 0);
      controls.update();
      controls.enabled = true;
    }
    applyDrop(LOOK.drop, { water, cellPass, lens: this.look?.lens });
    water.shaftGain = 1;
    water.setScale(1);
    water.setFogDensity(LOOK.cellEnvironment.fogDensity);
    cellPass.setEnvironment({ fogDensity: LOOK.cellEnvironment.fogDensity });
    cellPass.quality = saved.quality;
    if (Math.abs((cellPass.resolutionScale ?? 1) - saved.resolutionScale) > 0.01) {
      cellPass.resolutionScale = saved.resolutionScale;
      const sz = this.renderer.getDrawingBufferSize(this._size ??= new THREE.Vector2());
      this.cellPass.setSize(sz.x, sz.y);
    }
    water.setFront({ strength: 0 });
    water.flash = 0;
    water.caustics = 1;
    water.causticThreads = 1;
    if (this.look?.lens?.uniforms.uFlash) this.look.lens.uniforms.uFlash.value = 0;
    if (this.crowd) this.crowd.opacity = 0;
    for (const b of this.rods) b.group.visible = false;
    if (this.husk) {
      if (this.husk.wall > 0) {
        this.husk.salt = undefined;
        this.husk.group.position.copy(this.L.pEsc).add(this.L.huskDrift);
        this.husk.update();
      } else {
        this.husk.group.visible = false;
      }
    }
    this.timeScale = 1;
    this.focus = START_D;
    this.frameHeight = 2 * START_D * TAN;
    this.cutRequest = false;
    if (!this.hudShown) {
      this.hudShown = true;
      this.hud?.show?.(true, 1.2);
    }
    this.audio?.stop();
    this.done = true;
  }

  // Land in shot 7's end state at once (the director plays a blink over the cut).
  // Fast-paths when not yet started so skipping during Garden or a replay dive never constructs props/rods.
  skip() {
    if (this.done) return;
    if (!this.started) {
      this.started = true;
      const { camera, hero, cellPass } = this;
      this.saved = {
        near: camera.near,
        far: camera.far,
        flowSpeed: hero.shape.uFlowSpeed.value,
        flowAmp: hero.shape.uFlowAmp.value,
        quality: cellPass.quality,
        resolutionScale: cellPass.resolutionScale ?? 1,
        visible: [],
      };
      this.flowPhase = clock.uTime.value * this.saved.flowSpeed + hero.shape.uSeed.value;
    }
    this.t = Math.max(this.t, T.glide + T.glideLen);
    if (this.husk && this.husk.wall > 0) {
      this.husk.wall = 1;
      this.husk.split = 1;
    } else if (this.husk) {
      this.scene.remove(this.husk.group);
      this.cellPass.remove(this.husk);
      this.husk = null;
    }
    this.finish();
  }

  // Immediately detaches intro objects from rendering/input and restores gameplay neighbours,
  // without stalling the handoff frame with synchronous GPU buffer deletion.
  detach({ keepHusk = true } = {}) {
    if (this._detached) return;
    if (!this.done) this.skip();
    this._detached = true;
    const { scene, neighbours, cellPass } = this;
    for (let i = 0; i < this.rods.length; i++) {
      this.rods[i].group.visible = false;
      cellPass.remove(this.rods[i]);
    }
    for (let i = 0; i < this._daughters.length; i++) {
      this._daughters[i].group.visible = false;
      cellPass.remove(this._daughters[i]);
    }
    if (this.long) {
      this.long.group.visible = false;
      cellPass.remove(this.long);
    }
    if (this._oldLong) {
      this._oldLong.group.visible = false;
      cellPass.remove(this._oldLong);
    }
    if (this.group) {
      this.group.visible = false;
      scene.remove(this.group);
    }
    if (this.husk && (!keepHusk || !(this.husk.wall > 0))) {
      scene.remove(this.husk.group);
      cellPass.remove(this.husk);
      this.husk = null;
    }
    neighbours.held = false;
    neighbours.hide(false);
    neighbours.scatter();
    if (this.husk) neighbours.adopt?.(this.husk, { removeBeyond: 60 });
    if (this._boundInput) {
      this._boundInput = false;
      const el = this.renderer.domElement;
      el.removeEventListener('pointerdown', this.onDown);
      removeEventListener('pointermove', this.onMove);
      removeEventListener('pointerup', this.onUp);
      removeEventListener('pointercancel', this.onUp);
      removeEventListener('keydown', this.onKeyDown);
      removeEventListener('keyup', this.onKeyUp);
      removeEventListener('blur', this.onBlur);
    }
  }

  // Frees GPU geometries and materials (safe to run on a deferred idle tick after detach()).
  disposeResources() {
    if (this.disposed) return;
    this.disposed = true;
    const { neighbours } = this;
    for (let i = 0; i < this.rods.length; i++) neighbours.despawn(this.rods[i]);
    this.rods = [];
    for (let i = 0; i < this._daughters.length; i++) neighbours.despawn(this._daughters[i]);
    this._daughters = [];
    if (this.long) {
      neighbours.despawn(this.long);
      this.long = null;
    }
    if (this._oldLong) {
      neighbours.despawn(this._oldLong);
      this._oldLong = null;
    }
    if (this.group) {
      this.group.traverse((o) => {
        if (o.isMesh) {
          o.geometry?.dispose?.();
          o.material?.dispose?.();
        }
      });
      this.group = null;
    }
    if (this.crowd) {
      this.crowd.dispose();
      this.crowd = null;
    }
  }

  // Removes everything the intro added and gives the game back its drop. The husk stays, lying
  // still: it is the first run's first landmark, handed to Neighbours.adopt() (which keeps it
  // ticking and removes it once the hero is 60 µm away). dispose({ keepHusk: false }) takes it too.
  dispose({ keepHusk = true } = {}) {
    this.detach({ keepHusk });
    this.disposeResources();
  }
}
