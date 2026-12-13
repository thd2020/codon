import * as THREE from 'three';
import { envUniforms } from './env-state.js';

// Materials for everything drawn as meshes. Cells themselves (membranes, cytoplasm, nucleoid,
// plasmid, granules, the TCA swirl, receptor lattice, periplasm, vesicles) are NOT meshes: they are
// raymarched as one continuous volume by CellPass (cellpass.js), lit and fogged like the water, so
// the whole scene shares one look. Meshes are for small or thin things (beads, ribosomes, membrane
// complexes, motors, flagella, food, motes). Draw them OPAQUE: the cell volume is composited over
// them up to their depth, so whatever sits inside a cell is veiled by the membrane in front of it.
// Light theme: a pale, sunlit drop. Nothing has an outline; forms separate by colour, light, depth.
//
// Everything about a cell flows. A cell owns one `shape` (createCellShape) shared by its meshes and
// by CellPass. The shape is a smooth warp of space around the cell's reference body (a capsule of
// radius 0.5 µm and core length 1 µm along +Z, in body space): slow travelling bulges, a teardrop
// stretch while swimming, a bend into turns, ripples on the skin, morphological form deformation
// (Rod / Sphere / Sheet / Tendril), and pockets pushed in for endocytosis. Meshes given the shape
// ride the same warp as the volume. Game logic stays in reference body space; flowPoint() finds
// where a reference point is drawn (mirrors the shaders).

export const clock = { uTime: { value: 0 } };

export function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------------
// The cell's shape.
//   amp, speed, seed: the slow flow (bulge size in µm, how fast it travels, phase).
//   wobble: fine ripple on the skin in µm.
//   thrust (0..1) and turn (body x/y curvature) are set every frame by the cell from its motion.
//   uForm: vec4(scaleX, scaleY, scaleZ, tendrilWave) for Rod / Sphere / Sheet / Tendril morphing.
//   dents: MAX_DENTS endocytic pockets carved into the cell, in reference body space (setDent below
//          says how). CellPass draws them; dentOffset() is the same field in JS.
// Call syncShape(shape, body) once per frame (before rendering) with the cell's body Object3D.
// ---------------------------------------------------------------------------------------------
export const MAX_DENTS = 2;
const DEFAULT_FORM = { value: new THREE.Vector4(1, 1, 1, 0) };

export function createCellShape({ amp = 0.08, speed = 0.6, seed = 0, wobble = 0.01 } = {}) {
  return {
    uFlowAmp: { value: amp },
    uFlowSpeed: { value: speed },
    uSeed: { value: seed },
    uThrust: { value: 0 },
    uTurn: { value: new THREE.Vector2() },
    uForm: { value: new THREE.Vector4(1, 1, 1, 0) },
    uBody: { value: new THREE.Matrix4() },
    uBodyInv: { value: new THREE.Matrix4() },
    uWobble: { value: wobble },
    uDentC: { value: Array.from({ length: MAX_DENTS }, () => new THREE.Vector4(0, 0, 0, 0.2)) },
    uDentN: { value: Array.from({ length: MAX_DENTS }, () => new THREE.Vector4(0, 0, 1, 0)) },
    uDentP: { value: new Array(MAX_DENTS).fill(0) },
    uDentB: { value: Array.from({ length: MAX_DENTS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  };
}

export function syncShape(shape, body) {
  body.updateWorldMatrix(true, false);
  shape.uBody.value.copy(body.matrixWorld);
  shape.uBodyInv.value.copy(body.matrixWorld).invert();
}

// ---------------------------------------------------------------------------------------------
// Endocytic pockets. A pocket is a cup carved out of the cell: the sphere of the particle it
// swallows, DENT_GAP larger, swept outward along the pocket's normal. Its floor hugs the particle at
// that gap, its walls rise to the surface and turn into it over a soft rim, and the cell's double
// film lines it like the rest of the envelope. Pinching narrows the neck above the sphere until it
// shuts: the particle is left in a sealed bubble lined by its own double film, as a vesicle's.
// setDent(shape, i, {...}), all in reference body space:
//   center    the point on the reference surface the pocket sinks from; radius: its footprint (µm),
//             whose DENT_RIM is how softly the walls turn into the surface
//   normal    outward unit normal there
//   particle  { center, radius }: the particle in the cup (the cup's sphere is it plus DENT_GAP)
//   cup       optional: the cup sphere's radius instead (the sealed bubble shrinks away with it)
//   pinch     0..1: how far the neck has closed
//   depth     only without a particle: a plain round cup sunk this deep (µm). With a particle the
//             depth is worked out from it (how far the cup's floor is below the surface). A depth
//             of 0 switches the dent off.
// The pocket only ever carves the cell away, never adds to it, and its field is a true distance
// except where it is blended (where it is shallower), so it never needs smaller march steps.
// ---------------------------------------------------------------------------------------------
export const DENT_GAP = 0.015; // the vesicle born from the bubble has its outer film at this gap too
export const DENT_RIM = 0.35;
export const DENT_SHUT = 0.16; // how far past closed the neck goes at pinch 1: clear of both films and the rim

export function setDent(shape, i, { center, normal, radius = 0.2, depth = 0, pinch = 0, particle = null, cup }) {
  const C = shape.uDentC.value[i], N = shape.uDentN.value[i], B = shape.uDentB.value[i];
  if (center) C.set(center.x, center.y, center.z, radius);
  else C.w = radius;
  if (normal) N.set(normal.x, normal.y, normal.z, N.w);
  shape.uDentP.value[i] = pinch;
  if (particle) {
    const p = particle.center;
    B.set(p.x, p.y, p.z, cup ?? particle.radius + DENT_GAP);
    // the cup's floor below the surface; on as soon as its rim can reach the surface
    const floor = B.w - ((p.x - C.x) * N.x + (p.y - C.y) * N.y + (p.z - C.z) * N.z);
    N.w = floor > -DENT_RIM * C.w ? Math.max(floor, 1e-4) : 0;
  } else {
    const rc = 0.6 * C.w;
    B.set(C.x - N.x * (depth - rc), C.y - N.y * (depth - rc), C.z - N.z * (depth - rc), rc);
    N.w = depth;
  }
}

const dentSmax = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
};
const dentSmin = (a, b, k) => {
  const h = k > 0 ? Math.max(k - Math.abs(a - b), 0) / k : 0;
  return Math.min(a, b) - h * h * k * 0.25;
};

// Distance to pocket k's water (negative inside it) at body point (x, y, z): the cup's sphere and
// the neck rising from it out past the surface, the neck narrowing as it pinches.
function dentCarve(shape, k, x, y, z) {
  const C = shape.uDentC.value[k], N = shape.uDentN.value[k], B = shape.uDentB.value[k];
  const rc = B.w, pinch = shape.uDentP.value[k];
  const dx = x - B.x, dy = y - B.y, dz = z - B.z;
  const sphere = Math.hypot(dx, dy, dz) - rc;
  const top = Math.max(-((B.x - C.x) * N.x + (B.y - C.y) * N.y + (B.z - C.z) * N.z), 0) + DENT_RIM * C.w + 0.1;
  const h = Math.min(Math.max(dx * N.x + dy * N.y + dz * N.z, 0), top);
  const neck = Math.hypot(dx - N.x * h, dy - N.y * h, dz - N.z * h) - (rc - pinch * (rc + DENT_SHUT));
  return dentSmin(sphere, neck, 0.5 * Math.max(rc, 0) * pinch);
}

// JS twin of CellPass dents(): how far the pockets raise the cell's field at reference point p
// (>= 0; the cell's surface is where capsuleSd(p) + dentOffset(shape, p) = 0). Keep identical.
export function dentOffset(shape, p) {
  const base = capsuleSd(p);
  let o = 0;
  for (let k = 0; k < MAX_DENTS; k++) {
    if (shape.uDentN.value[k].w <= 0) continue;
    o += dentSmax(base, -dentCarve(shape, k, p.x, p.y, p.z), DENT_RIM * shape.uDentC.value[k].w) - base;
  }
  return o;
}

// Authoritative sphere-cup SDF dent displacement: where the pockets carry a point of the envelope
// at reference p (a membrane complex, a bead bound for one): down the pocket's axis to where the
// surface it sat on (its level of the field) now is, so what sat over the mouth lines the cup and
// comes back up as the neck closes. Added to out (safe when p === out).
export function dentShift(shape, p, out) {
  const px = p.x, py = p.y, pz = p.z;
  const L = Math.hypot(px, py, Math.max(Math.abs(pz) - 0.5, 0)) - 0.5;
  for (let k = 0; k < MAX_DENTS; k++) {
    const N = shape.uDentN.value[k];
    if (N.w <= 0 || dentLevelXYZ(shape, k, px, py, pz, 0) <= L) continue;
    // step in until the field is back at L, then halve the last step
    let a = 0, b = 0;
    for (let s = 0.02; s <= N.w + 0.3; s += 0.02) {
      b = s;
      if (dentLevelXYZ(shape, k, px, py, pz, s) <= L) break;
      a = s;
    }
    for (let it = 0; it < 8; it++) {
      const m = 0.5 * (a + b);
      if (dentLevelXYZ(shape, k, px, py, pz, m) > L) a = m;
      else b = m;
    }
    out.x -= N.x * b;
    out.y -= N.y * b;
    out.z -= N.z * b;
  }
  return out;
}

// The cell's field with pocket k, s µm in from (px, py, pz) along the pocket's axis.
function dentLevelXYZ(shape, k, px, py, pz, s) {
  const N = shape.uDentN.value[k];
  const x = px - N.x * s, y = py - N.y * s, z = pz - N.z * s;
  const base = Math.hypot(x, y, Math.max(Math.abs(z) - 0.5, 0)) - 0.5;
  return dentSmax(base, -dentCarve(shape, k, x, y, z), DENT_RIM * shape.uDentC.value[k].w);
}

// Signed distance to the reference capsule (negative inside).
export function capsuleSd(p) {
  const z = Math.max(Math.abs(p.z) - 0.5, 0);
  return Math.hypot(p.x, p.y, z) - 0.5;
}

const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// JS mirror of flowWarp(): where a reference body-space point is drawn, in body space.
// Dents and the skin ripple are left out (they only move the membrane surface itself).
export function flowPoint(shape, p, out = new THREE.Vector3()) {
  const sd = capsuleSd(p);
  const reach = 1 - smooth(0.15, 0.9, sd);
  const core = smooth(-0.45, 0, sd);
  const t = clock.uTime.value * shape.uFlowSpeed.value + shape.uSeed.value;
  const thrust = shape.uThrust.value;
  const turn = shape.uTurn.value;
  const rear = smooth(0.2, -1.1, p.z);
  const front = smooth(-0.2, 1.1, p.z);
  const sxy = 1 + (0.06 * front - 0.24 * rear) * thrust * reach;
  let x = p.x * sxy + turn.x * p.z * p.z * 0.35 * reach;
  let y = p.y * sxy + turn.y * p.z * p.z * 0.35 * reach;
  let z = p.z + p.z * 0.1 * thrust * reach;
  const a = shape.uFlowAmp.value * (0.35 + 0.65 * core) * reach;
  x += a * Math.sin(p.z * 2.1 + t * 1.3) * Math.cos(p.y * 2.7 - t * 0.9);
  y += a * Math.sin(p.z * 1.7 - t * 1.1 + 1.3) * Math.cos(p.x * 2.3 + t * 0.7);
  z += a * 0.6 * Math.sin(p.x * 2.5 + t * 0.8 + 2.1) * Math.cos(p.y * 1.9 - t * 1.2);
  const form = shape.uForm?.value;
  if (form) {
    x *= form.x;
    y *= form.y;
    z *= form.z;
    if (form.w > 0.001) {
      const ut = clock.uTime.value;
      x += Math.sin(z * 3.6 - ut * 3.2) * 0.12 * form.w;
      y += Math.cos(z * 2.9 - ut * 2.6) * 0.08 * form.w;
    }
  }
  return out.set(x, y, z);
}

// GLSL twin of flowPoint(). Keep the two identical.
export const FLOW_GLSL = /* glsl */ `
  uniform float uFlowAmp;
  uniform float uFlowSpeed;
  uniform float uSeed;
  uniform float uThrust;
  uniform vec2 uTurn;
  uniform vec4 uForm;

  float capsuleSd(vec3 p) {
    vec3 q = vec3(p.xy, max(abs(p.z) - 0.5, 0.0));
    return length(q) - 0.5;
  }

  vec3 flowWarp(vec3 p) {
    float sd = capsuleSd(p);
    float reach = 1.0 - smoothstep(0.15, 0.9, sd);
    float core = smoothstep(-0.45, 0.0, sd);
    float t = uTime * uFlowSpeed + uSeed;
    float rear = smoothstep(0.2, -1.1, p.z);
    float front = smoothstep(-0.2, 1.1, p.z);
    float sxy = 1.0 + (0.06 * front - 0.24 * rear) * uThrust * reach;
    vec3 q;
    q.xy = p.xy * sxy + uTurn * p.z * p.z * 0.35 * reach;
    q.z = p.z + p.z * 0.1 * uThrust * reach;
    float a = uFlowAmp * (0.35 + 0.65 * core) * reach;
    q.x += a * sin(p.z * 2.1 + t * 1.3) * cos(p.y * 2.7 - t * 0.9);
    q.y += a * sin(p.z * 1.7 - t * 1.1 + 1.3) * cos(p.x * 2.3 + t * 0.7);
    q.z += a * 0.6 * sin(p.x * 2.5 + t * 0.8 + 2.1) * cos(p.y * 1.9 - t * 1.2);
    q *= uForm.xyz;
    if (uForm.w > 0.001) {
      q.x += sin(q.z * 3.6 - uTime * 3.2) * 0.12 * uForm.w;
      q.y += cos(q.z * 2.9 - uTime * 2.6) * 0.08 * uForm.w;
    }
    return q;
  }
`;

// Interior objects: warp a world-space position through the cell's body space, and apply exact
// inverse-transpose normal correction for anisotropic uForm.xyz stretch (e.g. Sheet 0.56 Y / 1.48 X).
export const BODY_WARP_GLSL = /* glsl */ `
  uniform mat4 uBody;
  uniform mat4 uBodyInv;
  vec4 bodyWarp(vec4 wp) {
    vec4 pb = uBodyInv * wp;
    pb.xyz = flowWarp(pb.xyz);
    return uBody * pb;
  }
  vec3 bodyWarpNormal(vec3 wn) {
    vec3 nb = mat3(uBodyInv) * wn;
    nb /= max(uForm.xyz, vec3(0.05));
    return normalize(mat3(uBody) * nb + vec3(1e-6));
  }
`;

function bindShape(uniforms, shape) {
  for (const k of ['uFlowAmp', 'uFlowSpeed', 'uSeed', 'uThrust', 'uTurn', 'uBody', 'uBodyInv']) uniforms[k] = shape[k];
  uniforms.uForm = shape.uForm ?? DEFAULT_FORM;
}

// ---------------------------------------------------------------------------------------------
// organicMaterial: wet-mount translucent biological material linked by reference to envUniforms
// (uSunDir, uSunColor, uSky, uDeep, uLight, uNight, uEmit, uShearDir). Combines continuous
// Brownian surface micro-tremble, cheap 3D micro-bump normal perturbation, hemisphere dome fill,
// directional backlit subsurface scattering, Nomarski DIC optical relief, and soft dielectric
// water-dome Fresnel — zero plastic Phong glare.
// Near-camera dithered discard is opt-in (nearFade: true) so hardware Early-Z stays enabled on
// opaque geometry by default.
// ---------------------------------------------------------------------------------------------
const organicVertex = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  uniform float uTime;
  uniform float uJitter;
  uniform float uTremble;
  uniform vec3 uColor;
  #ifdef FLOW
    ${FLOW_GLSL}
    ${BODY_WARP_GLSL}
  #endif
  #ifdef BEND
    uniform vec3 uBend;
    uniform vec2 uBendRange;
  #endif
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vColor;
  varying vec3 vLocal;
  #ifdef NEAR_FADE
    varying float vDepth;
  #endif

  float hash1(float n) { return fract(sin(n) * 43758.5453); }

  void main() {
    vec3 p = position;
    vec3 n = normal;
    float id = 0.0;
    #ifdef USE_INSTANCING
      id = float(gl_InstanceID);
    #endif

    // Continuous high-frequency Brownian cortical/molecular micro-tremble.
    if (uTremble > 0.00005) {
      float ph = id * 3.71;
      #ifdef BEND
        // Flagellar filaments: delicate lateral Brownian whip flutter along the distal strand,
        // avoiding radial normal inflation on thin (~9 nm scaled) tubes.
        float distMask = smoothstep(0.0, 1.4, max(p.z, 0.0));
        float flAmp = min(uTremble * 0.45, 0.012) * distMask;
        p.x += (sin(p.z * 7.5 - uTime * 7.8 + ph) * 0.6 + sin(p.z * 16.0 - uTime * 13.5 + ph * 1.7) * 0.4) * flAmp;
        p.y += (cos(p.z * 6.8 - uTime * 6.9 + ph * 1.3) * 0.6 + cos(p.z * 14.5 - uTime * 12.2 + ph * 1.3) * 0.4) * flAmp;
      #else
        float rLen = length(p);
        vec3 pn = rLen > 1e-5 ? p / rLen : n;
        float w1 = sin(pn.x * 7.3 + pn.y * 5.9 + uTime * 5.8 + ph);
        float w2 = cos(pn.y * 11.7 - pn.z * 8.9 - uTime * 7.6 + ph * 1.37);
        float w3 = sin(pn.z * 15.1 + pn.x * 12.3 + uTime * 9.4 - ph * 0.83);
        float disp = (w1 * 0.48 + w2 * 0.34 + w3 * 0.18) * uTremble * clamp(rLen, 0.003, 1.0);
        p += n * disp;
      #endif
    }

    // Normalized micro-texture coordinate so procedural bump reads cleanly on both 0.015 µm
    // complexes and unit-radius food clumps.
    float localScale = max(length(position), 0.015);
    vLocal = position / localScale + vec3(id * 0.37, id * 0.19, id * 0.53);

    #ifdef USE_INSTANCING
      vec3 jitter = vec3(
        sin(uTime * 3.1 + hash1(id) * 40.0),
        sin(uTime * 2.7 + hash1(id + 1.7) * 40.0),
        sin(uTime * 3.7 + hash1(id + 3.1) * 40.0)) * uJitter;
      vec4 wp = modelMatrix * (instanceMatrix * vec4(p, 1.0) + vec4(jitter, 0.0));
      vec3 c0 = instanceMatrix[0].xyz;
      vec3 c1 = instanceMatrix[1].xyz;
      vec3 c2 = instanceMatrix[2].xyz;
      vec3 invS2 = vec3(
        1.0 / max(dot(c0, c0), 1e-8),
        1.0 / max(dot(c1, c1), 1e-8),
        1.0 / max(dot(c2, c2), 1e-8)
      );
      n = mat3(instanceMatrix) * (n * invS2);
    #else
      vec4 wp = modelMatrix * vec4(p, 1.0);
    #endif
    #ifdef BEND
      wp.xyz += uBend * smoothstep(uBendRange.x, uBendRange.y, position.z);
    #endif
    vN = normalize(mat3(modelMatrix) * n + vec3(1e-6));
    #ifdef FLOW
      wp = bodyWarp(wp);
      vN = bodyWarpNormal(vN);
    #endif
    vV = cameraPosition - wp.xyz;
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #else
      vColor = uColor;
    #endif
    vec4 mvPosition = viewMatrix * wp;
    #ifdef NEAR_FADE
      vDepth = -mvPosition.z;
    #endif
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const DEFAULT_ENV_BREATH = { value: 0.5 };
const DEFAULT_ENV_PULSE = { value: 0.0 };

const organicFragment = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSky;
  uniform vec3 uDeep;
  uniform vec3 uShearDir;
  uniform float uLight;
  uniform float uNight;
  uniform float uEmit;
  uniform float uGlow;
  uniform float uTranslucency;
  uniform float uSssStrength;
  uniform vec3 uSssColor;
  uniform float uUseSssColor;
  uniform float uDicStrength;
  uniform float uBumpScale;
  uniform float uPulse;
  uniform float uOpacity;
  uniform float uEnvBreath;
  uniform float uEnvPulse;
  #ifdef NEAR_FADE
    uniform vec2 uNearFade;
    varying float vDepth;
  #endif
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vColor;
  varying vec3 vLocal;

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = mix(mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), f.x),
                  mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), f.x), f.y);
    float b = mix(mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), f.x),
                  mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), f.x), f.y);
    return mix(a, b, f.z);
  }

  void main() {
    #ifdef NEAR_FADE
      // Dissolve anything about to touch the lens instead of letting it fill the screen.
      float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (smoothstep(uNearFade.x, uNearFade.y, vDepth) * uOpacity < ign) discard;
    #else
      if (uOpacity < 0.999) {
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (uOpacity < ign) discard;
      }
    #endif
    vec3 n = normalize(vN);
    vec3 v = normalize(vV);
    if (!gl_FrontFacing) n = -n;

    // Cheap 3D micro-bump perturbation for organic wet-surface granularity & living micro-flicker.
    float grain = 0.5;
    if (uBumpScale > 0.005) {
      vec3 bp = vLocal * 6.5 + vec3(0.0, uTime * 0.28, -uTime * 0.21);
      float b0 = vnoise3(bp);
      vec3 bg = vec3(
        vnoise3(bp + vec3(0.18, 0.0, 0.0)) - b0,
        vnoise3(bp + vec3(0.0, 0.18, 0.0)) - b0,
        vnoise3(bp + vec3(0.0, 0.0, 0.18)) - b0
      );
      bg -= n * dot(bg, n);
      n = normalize(n - bg * (uBumpScale * 2.2));
      grain = b0;
    }

    float facing = clamp(abs(dot(n, v)), 1e-4, 1.0);
    float rim = clamp(1.0 - facing, 1e-4, 1.0);
    float wrap = dot(n, uSunDir) * 0.5 + 0.5;
    float lightScale = clamp(uLight, 0.06, 1.25);
    float bioBreath = 1.0 + (uEnvBreath - 0.5) * 0.09 + uEnvPulse * 0.07;

    // Wet-mount hemisphere dome fill + soft directional solar wrap (no flat ambient wash).
    vec3 hemi = mix(uDeep, uSky, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 sunTint = mix(vec3(1.0), clamp(uSunColor, 0.0, 1.5), 0.55);
    vec3 amb = mix(hemi * 0.72 + vec3(0.16), vec3(0.10, 0.20, 0.28), uNight);
    vec3 diff = sunTint * (0.64 * wrap * wrap * lightScale);
    vec3 alb = vColor * (0.92 + 0.16 * grain);
    vec3 c = alb * (amb + diff);

    // Directional backlit Subsurface Scattering + translucent edge transmission.
    float backScatter = pow(clamp(dot(-v, uSunDir), 1e-4, 1.0), 2.5);
    vec3 sssTint = uUseSssColor > 0.5
      ? uSssColor
      : mix(vColor, vColor * vec3(1.18, 1.03, 0.80) + vec3(0.06, 0.04, 0.015), 0.5);
    float sssFactor = (backScatter * (0.38 + 0.62 * pow(rim, 1.25)) + pow(rim, 1.85) * 0.44) * bioBreath;
    c += sssTint * sssFactor * uSssStrength * uTranslucency * (0.30 + 0.85 * lightScale + 0.28 * uNight);

    // Nomarski DIC optical relief: asymmetric phase-sheared micro-contrast without outlines.
    float dic = dot(n, normalize(uShearDir));
    c *= 1.0 + dic * uDicStrength * (0.35 + 0.65 * rim) * (0.45 + 0.55 * lightScale);

    // Soft dielectric water-dome Fresnel sheen (zero plastic Phong hot-spot).
    float fres = 0.025 + 0.975 * pow(rim, 3.8);
    vec3 rdir = reflect(-v, n);
    vec3 reflDome = mix(uDeep, uSky, clamp(rdir.y * 0.5 + 0.5, 0.0, 1.0));
    c += reflDome * fres * (0.32 * lightScale + 0.24 * uNight) * (0.42 + 0.58 * uTranslucency) * (0.96 + 0.08 * uEnvBreath);

    // Subtle biochemical self-luminosity, heightened gently at night.
    c += vColor * (uGlow * (0.85 + uNight * (0.95 + 1.45 * uEmit))) * bioBreath;
    c *= uPulse;
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function shapeUniforms(shape) {
  if (!shape) return {};
  const u = {};
  bindShape(u, shape);
  return u;
}

// nearFade: false (default) keeps near-camera discard off on opaque geometry. Pass nearFade: true
// (or nearFadeRange: [start, end]) when near-camera dithered dissolve is wanted (e.g. food blobs).
export function organicMaterial({
  color = 0xffffff,
  glow = 0.15,
  jitter = 0,
  bend = false,
  shape = null,
  translucency = 0.6,
  opacity = 1,
  nearFade = false,
  nearFadeRange = null,
  tremble = 0.012,
  sssColor = null,
  sssStrength = 0.48,
  dicStrength = 0.22,
  bumpScale = 0.16,
} = {}) {
  const useNearFade = nearFade === true || Array.isArray(nearFade) || Array.isArray(nearFadeRange);
  const nf = Array.isArray(nearFadeRange) ? nearFadeRange : Array.isArray(nearFade) ? nearFade : [0.5, 1.6];
  const hasSssColor = sssColor !== null && sssColor !== undefined;
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uJitter: { value: jitter },
      uTremble: { value: tremble },
      uColor: { value: new THREE.Color(color) },
      uGlow: { value: glow },
      uTranslucency: { value: translucency },
      uSssStrength: { value: sssStrength },
      uSssColor: { value: new THREE.Color(hasSssColor ? sssColor : 0xffffff) },
      uUseSssColor: { value: hasSssColor ? 1 : 0 },
      uDicStrength: { value: dicStrength },
      uBumpScale: { value: bumpScale },
      uPulse: { value: 1 },
      uOpacity: { value: opacity },
      uBend: { value: new THREE.Vector3() },
      uBendRange: { value: new THREE.Vector2(0, 1) },
      uNearFade: { value: new THREE.Vector2(nf[0], nf[1]) },
    },
  ]);
  uniforms.uTime = clock.uTime;
  // Shared live Day/Night wet-mount environment uniforms linked by reference.
  uniforms.uSunDir = envUniforms.uSunDir;
  uniforms.uLightDir = envUniforms.uSunDir;
  uniforms.uSunColor = envUniforms.uSunColor;
  uniforms.uSky = envUniforms.uSky;
  uniforms.uDeep = envUniforms.uDeep;
  uniforms.uShearDir = envUniforms.uShearDir;
  uniforms.uLight = envUniforms.uLight;
  uniforms.uNight = envUniforms.uNight;
  uniforms.uEmit = envUniforms.uEmit;
  uniforms.uEnvBreath = envUniforms.uBreath ?? DEFAULT_ENV_BREATH;
  uniforms.uEnvPulse = envUniforms.uPulse ?? DEFAULT_ENV_PULSE;
  Object.assign(uniforms, shapeUniforms(shape));
  const defines = {};
  if (bend) defines.BEND = '';
  if (shape) defines.FLOW = '';
  if (useNearFade) defines.NEAR_FADE = '';
  return new THREE.ShaderMaterial({ uniforms, vertexShader: organicVertex, fragmentShader: organicFragment, defines, fog: true });
}

// ---------------------------------------------------------------------------------------------
// tokenMaterial: for InstancedMesh of small spheres that are metabolites, ions and sparks.
// Soft refractive micro-droplet falloff with subtle Brownian micro-quiver, honey-champagne core,
// and delicate phase-bright Fresnel rim so water motes & intracellular beads read as suspended
// translucent molecules rather than harsh solid dots.
// CRITICAL: preserves the 4 exact shader patch substrings required by metabolism.js:563-567.
// ---------------------------------------------------------------------------------------------
export function tokenMaterial({ shape = null, softDroplet = false } = {}) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { uDroplet: { value: softDroplet ? 1 : 0 } },
  ]);
  uniforms.uTime = clock.uTime;
  uniforms.uNight = envUniforms.uNight;
  uniforms.uLight = envUniforms.uLight;
  uniforms.uSunDir = envUniforms.uSunDir;
  uniforms.uSunColor = envUniforms.uSunColor;
  uniforms.uSky = envUniforms.uSky;
  uniforms.uDeep = envUniforms.uDeep;
  uniforms.uEnvBreath = envUniforms.uBreath ?? DEFAULT_ENV_BREATH;
  uniforms.uEnvPulse = envUniforms.uPulse ?? DEFAULT_ENV_PULSE;
  Object.assign(uniforms, shapeUniforms(shape));
  return new THREE.ShaderMaterial({
    uniforms,
    defines: shape ? { FLOW: '' } : {},
    vertexShader: /* glsl */ `
      #include <common>
      #include <fog_pars_vertex>
      uniform float uTime;
      #ifdef FLOW
        ${FLOW_GLSL}
        ${BODY_WARP_GLSL}
      #endif
      varying vec3 vN; varying vec3 vV; varying vec3 vColor;
      float hash1(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #ifdef USE_INSTANCING
          float id = float(gl_InstanceID);
          vec3 qv = vec3(
            sin(uTime * 6.7 + hash1(id) * 41.0),
            cos(uTime * 5.9 + hash1(id + 2.3) * 41.0),
            sin(uTime * 7.3 + hash1(id + 5.1) * 41.0)
          ) * 0.0011;
          wp.xyz += qv;
        #endif
        #ifdef FLOW
          wp = bodyWarp(wp);
        #endif
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        #ifdef FLOW
          vN = bodyWarpNormal(vN);
        #endif
        vV = cameraPosition - wp.xyz;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0);
        #endif
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform float uNight;
      uniform float uLight;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSky;
      uniform vec3 uDeep;
      uniform float uDroplet;
      uniform float uEnvBreath;
      uniform float uEnvPulse;
      varying vec3 vN; varying vec3 vV; varying vec3 vColor;
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(vV);
        float facing = clamp(abs(dot(n, v)), 1e-4, 1.0);
        float rim = clamp(1.0 - facing, 1e-4, 1.0);
        float sunSide = 0.5 + 0.5 * dot(n, uSunDir);
        vec3 c = vColor * (0.55 + 0.75 * pow(facing, 1.2));
        // Translucent backlit honey-champagne refractive micro-droplet & pearl optics.
        float backLit = pow(clamp(dot(-v, uSunDir), 1e-4, 1.0), 2.2);
        float breath = 1.0 + (uEnvBreath - 0.5) * 0.08 + uEnvPulse * 0.09;
        vec3 waterEnv = mix(uDeep, uSky, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
        vec3 phaseRim = mix(vColor, mix(uSky, uSunColor, 0.45) + vec3(0.20), 0.54);
        if (uDroplet > 0.5) {
          vec3 honey = mix(c, c * vec3(1.01, 0.95, 0.85), 0.38);
          vec3 glassCore = mix(waterEnv * 0.88, honey * (0.74 + 0.28 * sunSide), 0.48 + 0.36 * pow(facing, 0.85));
          c = glassCore + phaseRim * (pow(rim, 2.35) * (0.36 + 0.28 * uLight) + backLit * 0.24 * (0.35 + 0.65 * uLight));
          c *= mix(0.94, 0.62 + 0.16 * breath, uNight);
          float alpha = clamp((0.24 + 0.52 * pow(facing, 0.72) + 0.32 * pow(rim, 2.2)) * smoothstep(0.0, 0.26, facing), 0.0, 0.84);
          alpha *= mix(1.0, 0.76, uNight);
          gl_FragColor = vec4(c, alpha);
        } else {
          c *= 0.85 + 0.17 * sunSide;
          c += phaseRim * (pow(rim, 2.65) * (0.26 + 0.20 * uLight) + backLit * 0.14 * uLight);
          c *= 1.0 + uNight * (0.26 * breath);
          gl_FragColor = vec4(c, 1.0);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    transparent: Boolean(softDroplet),
    depthWrite: !softDroplet,
    fog: true,
  });
}

// ---------------------------------------------------------------------------------------------
// haloMaterial: a soft veil of colour on any mesh (a sphere for a vesicle's shimmer, a torus for the
// TCA cycle's swirl). Densest where you look through the middle, fading to nothing at the edge.
// Normal blending by default (light theme); additive: true for glow. Pass shape to flow with a
// cell. Animate material.uniforms.uIntensity.value.
// ---------------------------------------------------------------------------------------------
export function haloMaterial({ color, intensity = 0.4, falloff = 1.5, additive = false, shape = null } = {}) {
  const uniforms = { uColor: { value: new THREE.Color(color) }, uIntensity: { value: intensity }, uFalloff: { value: falloff } };
  uniforms.uTime = clock.uTime;
  Object.assign(uniforms, shapeUniforms(shape));
  return new THREE.ShaderMaterial({
    uniforms,
    defines: shape ? { FLOW: '' } : {},
    vertexShader: /* glsl */ `
      uniform float uTime;
      #ifdef FLOW
        ${FLOW_GLSL}
        ${BODY_WARP_GLSL}
      #endif
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        #ifdef FLOW
          wp = bodyWarp(wp);
        #endif
        vN = normalize(mat3(modelMatrix) * normal);
        vV = cameraPosition - wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uIntensity; uniform float uFalloff;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float a = clamp(uIntensity * pow(facing, uFalloff), 0.0, 1.0);
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}
