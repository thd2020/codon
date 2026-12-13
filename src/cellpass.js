import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { clock, MAX_DENTS, DENT_RIM, DENT_SHUT } from './materials.js';
import { envUniforms } from './env-state.js';

// The cell renderer. Every cell is drawn as a continuous volume of living matter, raymarched after
// the rest of the scene: thin phospholipid bilayers, periplasmic refraction/proton glow, and live
// interior organelles (3D-textured nucleoid DNA, plasmid, storage granules, TCA & glycolysis,
// chemoreceptor lattice, endocytic vesicles).
//
// Windows ANGLE/D3D11 (FXC) & low-budget GPU architecture:
//   - Split into three compact single-cell shaders instead of one monolithic 8-cell uber-shader:
//       1. Hero Interior pass (cytosol, nucleoid, plasmid, granules, TCA, glycolysis, receptors, vesicles)
//       2. Hero Envelope pass (outer/inner membranes, periplasm, capsule, dents, Helfrich waves,
//          composites pre-rendered Hero Interior in exact depth order between front & back membranes)
//       3. Neighbour pass (lean single-cell shader for rods, cocci, dividing daughters, shed wall husk)
//   - Multiple cells composite front-to-back in native WebGL hardware blending (DstAlpha / One),
//     each clipped to its own tight per-cell scissor rect — zero MAX_CELLS shader loop or arrays.
//   - Dynamic WebGL2 uniform loop bounds + find-nearest-first granule/TCA/glycolysis evaluation +
//     unified organelle shading + textureLod(tDna, ..., 0.0) prevent FXC loop unrolling & inlining
//     explosions, keeping cold D3D11 compilation fast and GPU register occupancy high.

export const MAX_CELLS = 8; // max raymarched cells per frame (Tier-2 instanced shells handle ecosystem)
const MAX_GRANULES = 6;
const MAX_VESICLES = 2;
export const MAX_RAFTS = 8; // membrane patches where the hero's complexes gather
export const TCA_ENZYMES = 7; // logical count for default layout compatibility
export const GLYCOLYSIS_ENZYMES = 9; // logical count for default layout compatibility
const TCA_LOBES = 6; // compact cluster lobes uploaded to GPU
const GLYCO_LOBES = 8; // compact cluster lobes & spline vertices uploaded to GPU

export const CELL_KIND = { hero: 0, rod: 1, coccus: 2 };

// ---------------------------------------------------------------------------------------------
// Pre-baked 48³ periodic gradient-noise Data3DTexture for hero & neighbour nucleoid DNA,
// streaming cytosolic gel, and membrane lipid swirl (1 hardware-filtered fetch vs 16 hash33).
// ---------------------------------------------------------------------------------------------
const DNA_N = 48;
const DNA_P = 4; // periodic noise cells per wrap
let _dnaTexture = null;

function buildPeriodicGrads(seed) {
  const table = new Float32Array(DNA_P * DNA_P * DNA_P * 3);
  let s = seed | 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < DNA_P * DNA_P * DNA_P; i++) {
    const x = rnd() * 2 - 1, y = rnd() * 2 - 1, z = rnd() * 2 - 1;
    const inv = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    table[i * 3] = x * inv;
    table[i * 3 + 1] = y * inv;
    table[i * 3 + 2] = z * inv;
  }
  return table;
}

function precomputeAxis(shift, stride) {
  const mask = DNA_P - 1;
  const scale = DNA_P / DNA_N;
  const i0 = new Int32Array(DNA_N), i1 = new Int32Array(DNA_N);
  const f = new Float32Array(DNA_N), f1 = new Float32Array(DNA_N);
  const u = new Float32Array(DNA_N), du = new Float32Array(DNA_N);
  for (let n = 0; n < DNA_N; n++) {
    const v = (n + 0.5) * scale + shift;
    const iv = Math.floor(v);
    const fv = v - iv;
    i0[n] = (iv & mask) * stride;
    i1[n] = ((iv + 1) & mask) * stride;
    f[n] = fv;
    f1[n] = fv - 1;
    const fv2 = fv * fv;
    u[n] = fv2 * fv * (fv * (fv * 6 - 15) + 10);
    du[n] = 30 * fv2 * (fv * (fv - 2) + 1);
  }
  return { i0, i1, f, f1, u, du };
}

function getDnaVolumeTexture() {
  if (_dnaTexture) return _dnaTexture;
  const data = new Uint8Array(DNA_N * DNA_N * DNA_N * 4);
  const G1 = buildPeriodicGrads(1337);
  const G2 = buildPeriodicGrads(9187);
  const ax1 = precomputeAxis(0, 3), ay1 = precomputeAxis(0, DNA_P * 3), az1 = precomputeAxis(0, DNA_P * DNA_P * 3);
  const ax2 = precomputeAxis(1.37, 3), ay2 = precomputeAxis(2.61, DNA_P * 3), az2 = precomputeAxis(0.89, DNA_P * DNA_P * 3);

  let ptr = 0;
  for (let iz = 0; iz < DNA_N; iz++) {
    const z0a = az1.i0[iz], z1a = az1.i1[iz], fza = az1.f[iz], fz1a = az1.f1[iz], uza = az1.u[iz], duza = az1.du[iz];
    const z0b = az2.i0[iz], z1b = az2.i1[iz], fzb = az2.f[iz], fz1b = az2.f1[iz], uzb = az2.u[iz], duzb = az2.du[iz];
    for (let iy = 0; iy < DNA_N; iy++) {
      const y0a = ay1.i0[iy], y1a = ay1.i1[iy], fya = ay1.f[iy], fy1a = ay1.f1[iy], uya = ay1.u[iy], duya = ay1.du[iy];
      const y0b = ay2.i0[iy], y1b = ay2.i1[iy], fyb = ay2.f[iy], fy1b = ay2.f1[iy], uyb = ay2.u[iy], duyb = ay2.du[iy];
      const uyzA = uya * uza, uyzB = uyb * uzb;
      for (let ix = 0; ix < DNA_N; ix++) {
        const x0 = ax1.i0[ix], x1 = ax1.i1[ix], fx = ax1.f[ix], fx1 = ax1.f1[ix], ux = ax1.u[ix], dux = ax1.du[ix];
        const i000 = x0 + y0a + z0a, i100 = x1 + y0a + z0a, i010 = x0 + y1a + z0a, i110 = x1 + y1a + z0a;
        const i001 = x0 + y0a + z1a, i101 = x1 + y0a + z1a, i011 = x0 + y1a + z1a, i111 = x1 + y1a + z1a;
        const va = G1[i000] * fx + G1[i000 + 1] * fya + G1[i000 + 2] * fza;
        const vb = G1[i100] * fx1 + G1[i100 + 1] * fya + G1[i100 + 2] * fza;
        const vc = G1[i010] * fx + G1[i010 + 1] * fy1a + G1[i010 + 2] * fza;
        const vd = G1[i110] * fx1 + G1[i110 + 1] * fy1a + G1[i110 + 2] * fza;
        const ve = G1[i001] * fx + G1[i001 + 1] * fya + G1[i001 + 2] * fz1a;
        const vf = G1[i101] * fx1 + G1[i101 + 1] * fya + G1[i101 + 2] * fz1a;
        const vg = G1[i011] * fx + G1[i011 + 1] * fy1a + G1[i011 + 2] * fz1a;
        const vh = G1[i111] * fx1 + G1[i111 + 1] * fy1a + G1[i111 + 2] * fz1a;
        const k1 = vb - va, k2 = vc - va, k3 = ve - va;
        const k4 = va - vb - vc + vd, k5 = va - vc - ve + vg, k6 = va - vb - ve + vf;
        const k7 = -va + vb + vc - vd + ve - vf - vg + vh;
        const uxy = ux * uya, uzx = uza * ux, uxyz = uxy * uza;
        const valA = va + k1 * ux + k2 * uya + k3 * uza + k4 * uxy + k5 * uyzA + k6 * uzx + k7 * uxyz;
        const gax = G1[i000], gbx = G1[i100], gcx = G1[i010], gdx = G1[i110], gex = G1[i001], gfx = G1[i101], ggx = G1[i011], ghx = G1[i111];
        const gay = G1[i000 + 1], gby = G1[i100 + 1], gcy = G1[i010 + 1], gdy = G1[i110 + 1], gey = G1[i001 + 1], gfy = G1[i101 + 1], ggy = G1[i011 + 1], ghy = G1[i111 + 1];
        const gaz = G1[i000 + 2], gbz = G1[i100 + 2], gcz = G1[i010 + 2], gdz = G1[i110 + 2], gez = G1[i001 + 2], gfz = G1[i101 + 2], ggz = G1[i011 + 2], ghz = G1[i111 + 2];
        const gxA = gax + ux * (gbx - gax) + uya * (gcx - gax) + uza * (gex - gax) + uxy * (gax - gbx - gcx + gdx)
          + uyzA * (gax - gcx - gex + ggx) + uzx * (gax - gbx - gex + gfx) + uxyz * (-gax + gbx + gcx - gdx + gex - gfx - ggx + ghx)
          + dux * (k1 + uya * k4 + uza * k6 + uyzA * k7);
        const gyA = gay + ux * (gby - gay) + uya * (gcy - gay) + uza * (gey - gay) + uxy * (gay - gby - gcy + gdy)
          + uyzA * (gay - gcy - gey + ggy) + uzx * (gay - gby - gey + gfy) + uxyz * (-gay + gby + gcy - gdy + gey - gfy - ggy + ghy)
          + duya * (k2 + uza * k5 + ux * k4 + uzx * k7);
        const gzA = gaz + ux * (gbz - gaz) + uya * (gcz - gaz) + uza * (gez - gaz) + uxy * (gaz - gbz - gcz + gdz)
          + uyzA * (gaz - gcz - gez + ggz) + uzx * (gaz - gbz - gez + gfz) + uxyz * (-gaz + gbz + gcz - gdz + gez - gfz - ggz + ghz)
          + duza * (k3 + ux * k6 + uya * k5 + uxy * k7);

        const bx0 = ax2.i0[ix], bx1 = ax2.i1[ix], bfx = ax2.f[ix], bfx1 = ax2.f1[ix], bux = ax2.u[ix], bdux = ax2.du[ix];
        const j000 = bx0 + y0b + z0b, j100 = bx1 + y0b + z0b, j010 = bx0 + y1b + z0b, j110 = bx1 + y1b + z0b;
        const j001 = bx0 + y0b + z1b, j101 = bx1 + y0b + z1b, j011 = bx0 + y1b + z1b, j111 = bx1 + y1b + z1b;
        const bva = G2[j000] * bfx + G2[j000 + 1] * fyb + G2[j000 + 2] * fzb;
        const bvb = G2[j100] * bfx1 + G2[j100 + 1] * fyb + G2[j100 + 2] * fzb;
        const bvc = G2[j010] * bfx + G2[j010 + 1] * fy1b + G2[j010 + 2] * fzb;
        const bvd = G2[j110] * bfx1 + G2[j110 + 1] * fy1b + G2[j110 + 2] * fzb;
        const bve = G2[j001] * bfx + G2[j001 + 1] * fyb + G2[j001 + 2] * fz1b;
        const bvf = G2[j101] * bfx1 + G2[j101 + 1] * fyb + G2[j101 + 2] * fz1b;
        const bvg = G2[j011] * bfx + G2[j011 + 1] * fy1b + G2[j011 + 2] * fz1b;
        const bvh = G2[j111] * bfx1 + G2[j111 + 1] * fy1b + G2[j111 + 2] * fz1b;
        const bk1 = bvb - bva, bk2 = bvc - bva, bk3 = bve - bva;
        const bk4 = bva - bvb - bvc + bvd, bk5 = bva - bvc - bve + bvg, bk6 = bva - bvb - bve + bvf;
        const bk7 = -bva + bvb + bvc - bvd + bve - bvf - bvg + bvh;
        const buxy = bux * uyb, buzx = uzb * bux, buxyz = buxy * uzb;
        const valB = bva + bk1 * bux + bk2 * uyb + bk3 * uzb + bk4 * buxy + bk5 * uyzB + bk6 * buzx + bk7 * buxyz;
        const bgax = G2[j000], bgbx = G2[j100], bgcx = G2[j010], bgdx = G2[j110], bgex = G2[j001], bgfx = G2[j101], bggx = G2[j011], bghx = G2[j111];
        const bgay = G2[j000 + 1], bgby = G2[j100 + 1], bgcy = G2[j010 + 1], bgdy = G2[j110 + 1], bgey = G2[j001 + 1], bgfy = G2[j101 + 1], bggy = G2[j011 + 1], bghy = G2[j111 + 1];
        const bgaz = G2[j000 + 2], bgbz = G2[j100 + 2], bgcz = G2[j010 + 2], bgdz = G2[j110 + 2], bgez = G2[j001 + 2], bgfz = G2[j101 + 2], bggz = G2[j011 + 2], bghz = G2[j111 + 2];
        const gxB = bgax + bux * (bgbx - bgax) + uyb * (bgcx - bgax) + uzb * (bgex - bgax) + buxy * (bgax - bgbx - bgcx + bgdx)
          + uyzB * (bgax - bgcx - bgex + bggx) + buzx * (bgax - bgbx - bgex + bgfx) + buxyz * (-bgax + bgbx + bgcx - bgdx + bgex - bgfx - bggx + bghx)
          + bdux * (bk1 + uyb * bk4 + uzb * bk6 + uyzB * bk7);
        const gyB = bgay + bux * (bgby - bgay) + uyb * (bgcy - bgay) + uzb * (bgey - bgay) + buxy * (bgay - bgby - bgcy + bgdy)
          + uyzB * (bgay - bgcy - bgey + bggy) + buzx * (bgay - bgby - bgey + bgfy) + buxyz * (-bgay + bgby + bgcy - bgdy + bgey - bgfy - bggy + bghy)
          + duyb * (bk2 + uzb * bk5 + bux * bk4 + buzx * bk7);
        const gzB = bgaz + bux * (bgbz - bgaz) + uyb * (bgcz - bgaz) + uzb * (bgez - bgaz) + buxy * (bgaz - bgbz - bgcz + bgdz)
          + uyzB * (bgaz - bgcz - bgez + bggz) + buzx * (bgaz - bgbz - bgez + bgfz) + buxyz * (-bgaz + bgbz + bgcz - bgdz + bgez - bgfz - bggz + bghz)
          + duzb * (bk3 + bux * bk6 + uyb * bk5 + buxy * bk7);

        const la = Math.max(Math.sqrt(gxA * gxA + gyA * gyA + gzA * gzA), 0.3);
        const lb = Math.max(Math.sqrt(gxB * gxB + gyB * gyB + gzB * gzB), 0.3);
        const da = valA / la;
        const db = valB / lb;
        const c = (gxA * gxB + gyA * gyB + gzA * gzB) / (la * lb);
        const s2 = Math.max(1 - c * c, 0.3);
        const lo = Math.sqrt(Math.max((da * da + db * db - 2 * c * da * db) / s2, 0));
        const r8 = ((da * 0.5 + 0.5) * 255 + 0.5) | 0;
        const g8 = ((db * 0.5 + 0.5) * 255 + 0.5) | 0;
        const b8 = ((c * 0.5 + 0.5) * 255 + 0.5) | 0;
        const a8 = (lo >= 1 ? 255 : (lo * 255 + 0.5) | 0);
        data[ptr++] = r8 < 0 ? 0 : r8 > 255 ? 255 : r8;
        data[ptr++] = g8 < 0 ? 0 : g8 > 255 ? 255 : g8;
        data[ptr++] = b8 < 0 ? 0 : b8 > 255 ? 255 : b8;
        data[ptr++] = a8;
      }
    }
  }
  const tex = new THREE.Data3DTexture(data, DNA_N, DNA_N, DNA_N);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  _dnaTexture = tex;
  return tex;
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// ---------------------------------------------------------------------------------------------
// Shared GLSL building blocks (zero multi-cell arrays, zero texture() gradient cloning).
// ---------------------------------------------------------------------------------------------
const COMMON_UNIFORMS_AND_MATH = /* glsl */ `
  precision highp float;
  #define WALL_H 0.028
  #define DENT_RIM ${DENT_RIM.toFixed(4)}
  #define DENT_SHUT ${DENT_SHUT.toFixed(4)}
  #ifndef CELL_DEBUG
  #define CELL_DEBUG 0
  #endif

  uniform sampler2D tDepth;
  uniform sampler3D tDna;
  uniform mat4 uProjInv;
  uniform mat4 uViewInv;
  uniform vec3 uCamPos;
  uniform float uTime;
  uniform float uPixelAngle;
  uniform float uQuality;
  uniform vec2 uStepCap;
  uniform vec4 uCellBounds;   // tight per-cell UV rect: minU, minV, maxU, maxV

  // Single active cell transform & state (drawn 1 cell per draw call with front-to-back blending).
  uniform mat4 uCellInv;      // world -> reference body space
  uniform vec4 uCellSphere;   // world bounding sphere: centre, radius
  uniform vec4 uCellGeom;     // R, H (core half-length), kind, scale
  uniform vec4 uCellFlow;     // amp, speed, seed, thrust
  uniform vec4 uCellTurnW;    // turn.x, turn.y, wobble, proton glow (0..1)
  uniform vec3 uCellTint;
  uniform vec4 uCellX;        // wall, pinch (division), husk, split (husks) or ghost (others)
  uniform float uCellSalt;    // < 0 = none
  uniform vec3 uSaltWarm, uSaltCool;

  // Shared live Day/Night wet-mount lighting & fog
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uShearDir;
  uniform float uLight;
  uniform float uNight;
  uniform float uEmit;
  uniform float uEnvEmit;
  uniform float uBreath;
  uniform float uPulse;
  uniform float uBloomImpulse;
  uniform vec3 uSky;
  uniform vec3 uDeep;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec4 uWindow;
  uniform vec2 uSunLook;
  uniform vec4 uFilm;
  uniform vec2 uFilmShine;
  uniform vec3 uInnerTint;

  varying vec2 vUv;

  vec3 gUp, gSun, gView, gShear;
  float gFp, gSig, gDensK, gEdge, gT;
  float gR, gH, gOff;

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float swirlNoise(vec3 p) {
    return textureLod(tDna, p * 0.085, 0.0).r;
  }

  float capsuleSdH(vec3 p, float R, float H) {
    vec3 q = vec3(p.xy, max(abs(p.z) - H, 0.0));
    return length(q) - R;
  }
  float divideSd(vec3 p, float R, float H, float pinch) {
    float zc = 0.5 * (H + R), hd = max(0.5 * (H - R), 0.0);
    float a = capsuleSdH(p - vec3(0.0, 0.0, zc), R, hd);
    float b = capsuleSdH(p + vec3(0.0, 0.0, zc), R, hd);
    float k = max((1.0 - pinch) * 1.2 * R, 1e-4);
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    float d = mix(b, a, h) - k * h * (1.0 - h);
    return mix(capsuleSdH(p, R, H), d, smoothstep(0.0, 0.3, pinch));
  }
  vec3 flowWarpC(vec3 p, vec4 fl, vec2 turn) {
    float sd = capsuleSdH(p, 0.5, 0.5);
    float reach = 1.0 - smoothstep(0.15, 0.9, sd);
    float core = smoothstep(-0.45, 0.0, sd);
    float t = uTime * fl.y + fl.z;
    float thrust = fl.w;
    float rear = smoothstep(0.2, -1.1, p.z);
    float front = smoothstep(-0.2, 1.1, p.z);
    float sxy = 1.0 + (0.06 * front - 0.24 * rear) * thrust * reach;
    vec3 q;
    q.xy = p.xy * sxy + turn * p.z * p.z * 0.35 * reach;
    q.z = p.z + p.z * 0.1 * thrust * reach;
    float a = fl.x * (0.35 + 0.65 * core) * reach;
    q.x += a * sin(p.z * 2.1 + t * 1.3) * cos(p.y * 2.7 - t * 0.9);
    q.y += a * sin(p.z * 1.7 - t * 1.1 + 1.3) * cos(p.x * 2.3 + t * 0.7);
    q.z += a * 0.6 * sin(p.x * 2.5 + t * 0.8 + 2.1) * cos(p.y * 1.9 - t * 1.2);
    return q;
  }

  vec3 envSky(vec3 d) {
    return mix(uDeep, uSky, smoothstep(-0.6, 0.8, dot(d, gUp)));
  }
  vec3 envRef(vec3 d) {
    float s = dot(d, gSun);
    float dayL = max(uLight, 0.20 * uNight);
    vec3 c = envSky(d) + uSky * (uWindow.z * 0.65) * smoothstep(uWindow.y, uWindow.x, s) * mix(1.0, 0.35, uNight);
    c += uSunColor * pow(max(s, 1e-4), uSunLook.x) * (uSunLook.y * 0.45) * mix(1.0, 0.30, uNight);
    return c * dayL;
  }
  vec3 shade(vec3 alb, vec3 n) {
    float wrap = dot(n, gSun) * 0.5 + 0.5;
    float rim = clamp(1.0 - abs(dot(n, gView)), 1e-4, 1.0);
    float dayL = max(uLight, 0.22 * uNight);
    vec3 hemi = mix(uDeep, uSky, smoothstep(-0.6, 0.75, dot(n, gUp)));
    vec3 amb = mix(hemi * 0.68 + vec3(0.18), vec3(0.12, 0.22, 0.30), uNight);
    vec3 sunDiff = mix(vec3(1.0), clamp(uSunColor, 0.0, 1.5), 0.5) * (0.60 * wrap * wrap);
    vec3 base = alb * (amb + sunDiff) * dayL;
    float backSun = pow(max(dot(-gView, gSun), 1e-4), 2.5);
    vec3 sssCol = mix(alb, alb * vec3(1.16, 1.03, 0.82) + vec3(0.05, 0.035, 0.015), 0.48);
    base += sssCol * (backSun * (0.35 + 0.65 * pow(rim, 1.4)) + pow(rim, 1.9) * 0.40) * (0.44 * dayL + 0.18 * uNight);
    float dic = dot(n, gShear) * (0.18 * (0.35 + 0.65 * rim));
    base *= clamp(1.0 + dic, 0.78, 1.28);
    base += alb * (0.28 * uNight * (0.65 + 0.35 * uEnvEmit));
    return base;
  }
  vec3 shadeFine(vec3 alb) {
    float dayL = max(uLight, 0.22 * uNight);
    return alb * (mix(uDeep, uSky, 0.65) * 0.58 + uSunColor * 0.38) * dayL + alb * 0.22 * uNight;
  }
  vec3 thinFilm(float cosT, float nm) {
    float s2 = 1.0 - cosT * cosT;
    float opd = 2.0 * 1.33 * nm * sqrt(max(1.0 - s2 / (1.33 * 1.33), 0.0));
    return 0.5 + 0.5 * cos(6.2831853 * (opd / vec3(640.0, 530.0, 450.0)));
  }
  // Loop-free dual-wave projected caustic shimmer for sunlit outer envelope faces (f == 0).
  float envCaustic(vec3 p, float t) {
    vec3 w = p * 4.5 + gSun * 0.35;
    float w1 = sin(w.x * 1.45 + sin(w.z * 1.65 + t * 0.92) + t * 0.68);
    float w2 = sin(w.z * 1.55 - cos(w.y * 1.35 - t * 0.80) - t * 0.60);
    float ridge = clamp(1.0 - abs(w1 + w2) * 0.5, 0.0, 1.0);
    float r2 = ridge * ridge;
    return r2 * r2 * (0.45 + 0.55 * ridge);
  }

  float rampI(float x, float w) {
    float h = 0.5 * w;
    if (x <= -h) return 0.0;
    if (x >= h) return x;
    float u = x + h;
    return u * u / (2.0 * w);
  }
  float slabProfile(float d, float sg, float w) {
    return clamp((d + sg) / w + 0.5, 0.0, 1.0) - clamp((d - sg) / w + 0.5, 0.0, 1.0);
  }
  float slabFrac(float d0, float d1, float sg, float w) {
    float dd = d1 - d0;
    if (abs(dd) < 1e-6) return slabProfile(0.5 * (d0 + d1), sg, w);
    return ((rampI(d1 + sg, w) - rampI(d1 - sg, w)) - (rampI(d0 + sg, w) - rampI(d0 - sg, w))) / dd;
  }
  float slabFaces(float d0, float d1, float sg, float w) {
    float a = abs(clamp((d1 - sg) / w + 0.5, 0.0, 1.0) - clamp((d0 - sg) / w + 0.5, 0.0, 1.0));
    float b = abs(clamp((d1 + sg) / w + 0.5, 0.0, 1.0) - clamp((d0 + sg) / w + 0.5, 0.0, 1.0));
    return 0.5 * (a + b);
  }

  float fogFactor(float dist) {
    float f = uFogDensity * dist;
    return 1.0 - exp(-f * f);
  }
  vec3 worldPosFromDepth(vec2 uv, float depth) {
    vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    vec4 view = uProjInv * ndc;
    view /= view.w;
    return (uViewInv * view).xyz;
  }
  vec2 sphereIv(vec3 ro, vec3 rd, vec3 c, float r) {
    vec3 oc = ro - c;
    float b = dot(oc, rd);
    float h = b * b - dot(oc, oc) + r * r;
    if (h < 0.0) return vec2(1e9, -1e9);
    h = sqrt(h);
    return vec2(-b - h, -b + h);
  }
  vec2 capsuleIv(vec3 ro, vec3 rd, float H, float r) {
    vec2 a = sphereIv(ro, rd, vec3(0.0, 0.0, -H), r);
    vec2 b = sphereIv(ro, rd, vec3(0.0, 0.0, H), r);
    vec2 iv = vec2(min(a.x, b.x), max(a.y, b.y));
    float qa = dot(rd.xy, rd.xy);
    if (H > 1e-3 && qa > 1e-8) {
      float qb = dot(ro.xy, rd.xy);
      float h = qb * qb - qa * (dot(ro.xy, ro.xy) - r * r);
      if (h > 0.0) {
        h = sqrt(h);
        vec2 c = vec2(-qb - h, -qb + h) / qa;
        if (abs(rd.z) > 1e-8) {
          float z1 = (-H - ro.z) / rd.z, z2 = (H - ro.z) / rd.z;
          c = vec2(max(c.x, min(z1, z2)), min(c.y, max(z1, z2)));
        } else if (abs(ro.z) > H) c = vec2(1e9, -1e9);
        if (c.x < c.y) iv = vec2(min(iv.x, c.x), max(iv.y, c.y));
      }
    }
    return iv;
  }

  // Fast 3D-textured DNA thread using textureLod(..., 0.0) so ANGLE never clones functions for Lod0.
  float thread(vec3 w, float F, float rT, float cLim, out float r, out vec3 n) {
    vec3 u = w * 0.25;
    vec4 tx = textureLod(tDna, u, 0.0);
    float da = tx.r * 2.0 - 1.0;
    float db = tx.g * 2.0 - 1.0;
    float c = tx.b * 2.0 - 1.0;
    float s2 = max(1.0 - c * c, 0.3);
    float lo = sqrt(max((da * da + db * db - 2.0 * c * da * db) / s2, 0.0));
    r = lo / F;
    n = vec3(0.0, 1.0, 0.0);
    float rr = rT * smoothstep(cLim, cLim - 0.18, abs(c));
    if (rr < 0.45 * gFp) return 0.0;
    float cov = clamp((rr - r) / gFp + 0.5, 0.0, 1.0);
    if (cov > 0.0) {
      const float e = 0.016;
      vec2 txX = textureLod(tDna, u + vec3(e, 0.0, 0.0), 0.0).rg * 2.0 - 1.0;
      vec2 txY = textureLod(tDna, u + vec3(0.0, e, 0.0), 0.0).rg * 2.0 - 1.0;
      vec2 txZ = textureLod(tDna, u + vec3(0.0, 0.0, e), 0.0).rg * 2.0 - 1.0;
      vec3 ga = vec3(txX.x - da, txY.x - da, txZ.x - da);
      vec3 gb = vec3(txX.y - db, txY.y - db, txZ.y - db);
      n = normalize((da - c * db) * ga + (db - c * da) * gb + vec3(1e-6));
    }
    return cov;
  }
`;

// Shared hero body-deformation & dent carving (used by Hero Interior & Hero Envelope).
const HERO_DENTS_GLSL = /* glsl */ `
  #define MAXD ${MAX_DENTS}
  uniform vec4 uHeroX;          // interior mute, squeeze depth, squeeze plane offset, squeeze width
  uniform vec3 uSqueezeN;
  uniform vec4 uHeroForm;       // scaleX, scaleY, scaleZ, tendrilWave
  uniform vec4 uHeroHit;        // hitDir.xyz, hitAmp
  uniform vec4 uDentC[MAXD];
  uniform vec4 uDentN[MAXD];
  uniform vec2 uDentP;
  uniform vec4 uDentB[MAXD];
  uniform int uDentCount;

  bool gHeroDeformed;
  float gFormSpeed;

  vec3 unwarpHero(vec3 q, vec4 fl, vec2 turn) {
    if (gHeroDeformed) {
      if (uHeroForm.w > 0.001) {
        q.x -= sin(q.z * 3.6 - gT * 3.2) * 0.12 * uHeroForm.w;
        q.y -= cos(q.z * 2.9 - gT * 2.6) * 0.08 * uHeroForm.w;
      }
      q /= max(uHeroForm.xyz, vec3(0.35));
    }
    vec3 p = q - (flowWarpC(q, fl, turn) - q);
    p = q - (flowWarpC(p, fl, turn) - p);
    return p;
  }

  float dentSmax(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return max(a, b) + h * h * k * 0.25;
  }
  float dentCarve(int k, vec3 p) {
    vec3 c = uDentC[k].xyz, dn = uDentN[k].xyz;
    vec4 b = uDentB[k];
    float pinch = k == 0 ? uDentP.x : uDentP.y;
    vec3 d = p - b.xyz;
    float sphere = length(d) - b.w;
    float top = max(-dot(b.xyz - c, dn), 0.0) + DENT_RIM * uDentC[k].w + 0.1;
    float h = clamp(dot(d, dn), 0.0, top);
    float neck = length(d - dn * h) - (b.w - pinch * (b.w + DENT_SHUT));
    float kn = 0.5 * max(b.w, 0.0) * pinch;
    float hn = kn > 0.0 ? max(kn - abs(sphere - neck), 0.0) / kn : 0.0;
    return min(sphere, neck) - hn * hn * kn * 0.25;
  }
  float dents(vec3 p, inout float slope) {
    float o = 0.0;
    for (int k = 0; k < uDentCount; k++) {
      float nw = uDentN[k].w;
      if (nw <= 0.0) continue;
      vec3 db = p - uDentB[k].xyz;
      float rB = uDentB[k].w + nw + DENT_RIM * uDentC[k].w + 0.22;
      if (dot(db, db) > rB * rB) continue;
      float base = capsuleSdH(p, 0.5, 0.5);
      float f = dentSmax(base, -dentCarve(k, p), DENT_RIM * uDentC[k].w) - base;
      if (f > 0.0) { o += f; slope = max(slope, 1.001); }
    }
    return o;
  }
  float heroBodySdCore(vec3 p, float R, float H, inout float slope) {
    float sd = uCellX.y > 0.0 ? divideSd(p, R, H, uCellX.y) : capsuleSdH(p, R, H);
    if (uDentCount > 0) sd += dents(p, slope);
    if (uHeroHit.w > 0.001) {
      vec3 hp = uHeroHit.xyz * (R + H * 0.42);
      vec3 hd = p - hp;
      float h2 = dot(hd, hd);
      if (h2 < 0.48) {
        sd += uHeroHit.w * exp(-h2 * 10.5);
        slope = max(slope, 1.0 + uHeroHit.w * 2.6);
      }
    }
    if (uHeroX.y > 0.0) {
      float w = uHeroX.w;
      float s = (dot(p, uSqueezeN) - uHeroX.z) / w;
      if (abs(s) < 4.0) {
        float Lt = H + R + 0.3;
        float zt = p.z / Lt;
        sd += uHeroX.y * max(1.0 - zt * zt, 0.0) * exp(-s * s);
        slope = max(slope, 1.0 + uHeroX.y * (0.86 / w + 2.0 / Lt));
      }
    }
    return sd;
  }
`;

// ---------------------------------------------------------------------------------------------
// SHADER 1: HERO INTERIOR PASS
// Renders cytosol gel, refractile lipid micro-droplets, nucleoid DNA, plasmid, glycogen/polyP
// granules, TCA cycle, glycolysis spline, chemoreceptors, and digesting endocytic vesicles.
// Uses unified single shade() call per step + find-nearest-first dynamic loops so FXC compiles
// cleanly in ~1 s instead of exploding on 20x unrolled blob/shade copies.
// ---------------------------------------------------------------------------------------------
const heroInteriorFragment = /* glsl */ `
  ${COMMON_UNIFORMS_AND_MATH}
  ${HERO_DENTS_GLSL}
  #define MAXG ${MAX_GRANULES}
  #define MAXV ${MAX_VESICLES}
  #define NTCA_L ${TCA_LOBES}
  #define NGLY_L ${GLYCO_LOBES}

  uniform vec4 uNucleoid;
  uniform vec4 uPlasmid;
  uniform vec4 uGranule[MAXG];
  uniform int uGranuleCount;
  uniform vec4 uTca;
  uniform vec4 uTcaAxis;
  uniform float uTcaStream;
  uniform vec4 uTcaLobes[NTCA_L];
  uniform int uTcaCount;
  uniform vec4 uGlyco;
  uniform float uGlycoBound;
  uniform vec4 uGlycoLobes[NGLY_L];
  uniform int uGlycoCount;
  uniform vec4 uReceptor;
  uniform float uReceptorR;
  uniform vec4 uVesicle[MAXV];
  uniform vec4 uVesicleState[MAXV];
  uniform int uVesCount;
  uniform vec3 uDnaColor, uPlasmidColor, uGlycogenColor, uPolyPColor, uTcaColor, uGlycoColor, uReceptorColor, uVesicleColor;

  float blob(vec3 q, float r, float s, float amp, out vec3 n) {
    float l = length(q);
    vec3 u = q / max(l, 1e-5);
    vec3 a = u * 3.1 + vec3(s, s * 1.7, s * 2.3);
    vec3 sa = sin(a), ca = cos(a);
    float L = sa.x * sa.y * sa.z;
    float A = amp * r;
    vec3 gL = vec3(ca.x * sa.y * sa.z, sa.x * ca.y * sa.z, sa.x * sa.y * ca.z) * (A * 3.1 / max(l, 1e-4));
    gL -= u * dot(gL, u);
    n = normalize(u - gL);
    return l - r - A * L;
  }

  void main() {
    if (vUv.x < uCellBounds.x || vUv.x > uCellBounds.z || vUv.y < uCellBounds.y || vUv.y > uCellBounds.w) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      return;
    }

    vec3 ro = uCamPos;
    vec3 rd = normalize(worldPosFromDepth(vUv, 1.0) - ro);
    float depth = texture2D(tDepth, vUv).x;
    float tMax = depth >= 1.0 ? 1e6 : length(worldPosFromDepth(vUv, depth) - ro);
    gT = uTime;

    vec3 oc = ro - uCellSphere.xyz;
    float b = dot(oc, rd);
    float h = b * b - (dot(oc, oc) - uCellSphere.w * uCellSphere.w);
    if (h <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    h = sqrt(h);
    float t0 = max(-b - h, 0.0), t1 = min(-b + h, tMax);
    if (t1 <= t0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

    vec3 ob = (uCellInv * vec4(ro, 1.0)).xyz;
    vec3 db = mat3(uCellInv) * rd;
    float bodyPerWorld = length(db);
    vec3 dirB = db / bodyPerWorld;
    vec4 g = uCellGeom;
    vec4 fl = uCellFlow;
    vec2 turn = uCellTurnW.xy;
    gR = g.x; gH = g.y; gOff = 0.08 * gR / 0.5;
    gHeroDeformed = (abs(uHeroForm.x - 1.0) + abs(uHeroForm.y - 1.0) + abs(uHeroForm.z - 1.0) + uHeroForm.w > 0.002);
    gFormSpeed = gHeroDeformed ? (length(dirB / max(uHeroForm.xyz, vec3(0.35))) + 0.45 * uHeroForm.w) : 1.0;

    float L = g.x + g.y;
    float pad = fl.x + 0.35 * max(abs(turn.x), abs(turn.y)) * L * L + 0.1 * fl.w * L + 0.06;
    float capH = (g.y * (1.0 + 0.1 * fl.w)) * max(uHeroForm.z, 1.0) + g.x * max(uHeroForm.z - 1.0, 0.0);
    float capR = (g.x + pad + 0.16 * uHeroForm.w) * max(max(uHeroForm.x, uHeroForm.y), 1.0);
    vec2 iv = capsuleIv(ob, dirB, capH, capR);
    float tb = max(iv.x, t0 * bodyPerWorld);
    float tb1 = min(iv.y, t1 * bodyPerWorld);
    if (tb1 <= tb) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

    gView = -dirB;
    gUp = normalize(mat3(uCellInv) * vec3(0.0, 1.0, 0.0));
    gSun = normalize(mat3(uCellInv) * uSunDir);
    gShear = normalize(mat3(uCellInv) * uShearDir);

    float mute = max(uCellX.x, uHeroX.x);
    float inK = pow(max(1.0 - uCellX.w, 1e-4), 2.5) * mix(1.0, 0.35, mute);
    float desat = 0.6 * mute;
    float dayL = max(uLight, 0.22 * uNight);
    float backLit = pow(max(dot(-gView, gSun), 1e-4), 2.3);
    float nightDarkField = smoothstep(0.25, 0.95, uNight);
    float nightGelDim = mix(1.0, 0.56, nightDarkField);
    float nightGlow = (1.0 + uNight * (1.28 + 0.72 * uEnvEmit)) * (0.94 + 0.16 * uPulse + 0.24 * uBloomImpulse);
    vec3 gelBase = mix(uDeep, uInnerTint, 0.44) * 0.56 + uSky * 0.24;

    vec3 accum = vec3(0.0);
    float trans = 1.0;
    int maxSteps = int(uStepCap.x * uQuality);
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    tb += 0.002 * jitter;
    float invSqrtQ = 1.0 / sqrt(max(uQuality, 0.25));

    for (int k = 0; k < maxSteps; k++) {
      if (tb >= tb1 || trans < 0.015) break;
      float fp = tb * uPixelAngle;
      gFp = fp;
      gEdge = max(0.0018, 0.5 * fp);
      float minStep = max(0.0036, 0.58 * fp) * invSqrtQ;

      vec3 p = unwarpHero(ob + dirB * tb, fl, turn);
      float sl = gFormSpeed;
      float sdi = (heroBodySdCore(p, gR, gH, sl) + gOff) / sl;
      if (sdi >= 0.022) {
        tb += clamp(sdi * 0.85, minStep, 0.14);
        continue;
      }

      float hint = 1e3;
      float sig = 0.0;
      vec3 rad = vec3(0.0);
      vec3 emit = vec3(0.0);

      // Unified single solid-organelle shading slot (calls shade() ONCE per step instead of 8x!)
      float oSig = 0.0;
      vec3 oAlb = vec3(0.0);
      vec3 oN = vec3(0.0, 1.0, 0.0);
      vec3 oExtra = vec3(0.0);
      float oGain = 1.0;

      // 1. Streaming colloidal cytosolic gel + suspended refractile lipid micro-droplets.
      // At night, cytosolic cyan ambient fill recedes (~42% dimmer) so the hero reads as translucent
      // dark-field glass housing warm luminous amber-gold chromatin & organelles.
      if (sdi < 0.0) {
        float wallFade = smoothstep(0.0, -0.055, sdi);
        vec3 streamP = p * vec3(0.42, 0.42, 0.34) + vec3(
          sin(p.z * 2.2 + gT * 0.24) * 0.055,
          cos(p.z * 1.9 - gT * 0.21) * 0.055,
          -gT * 0.042
        );
        vec4 gelTex = textureLod(tDna, streamP, 0.0);
        float gda = gelTex.r * 2.0 - 1.0;
        float gdb = gelTex.g * 2.0 - 1.0;
        float gelTurb = clamp(0.46 + 0.28 * gda + 0.24 * gdb + 0.24 * (1.0 - gelTex.a), 0.14, 1.0);
        float gelSig = mix(0.28, 0.62, gelTurb) * mix(1.0, 0.72, nightDarkField) * wallFade;
        vec3 gelCol = gelBase * (0.76 + 0.36 * gelTurb) * dayL * nightGelDim
          + vec3(0.95, 0.88, 0.72) * (0.28 * backLit * gelTurb * dayL * nightGelDim)
          + mix(uInnerTint, vec3(0.18, 0.66, 0.76), 0.5) * (0.048 * uNight * (0.6 + 0.4 * uEnvEmit));
        float dropLod = smoothstep(0.018, 0.0045, fp);
        if (dropLod > 0.01) {
          float gdc = sin((p.z + p.x * 0.65 - gT * 0.055) * 14.5 + gelTex.b * 4.7);
          float dropD2 = gda * gda + gdb * gdb + gdc * gdc * 0.085;
          float microDrop = smoothstep(0.020, 0.005, dropD2) * dropLod;
          if (microDrop > 0.01) {
            vec3 dropCol = mix(vec3(0.94, 0.92, 0.80), uSky, 0.28) * (0.88 + 0.36 * backLit) * dayL * nightGelDim
              + vec3(0.42, 0.66, 0.76) * (0.15 * uNight);
            gelCol = mix(gelCol, dropCol, microDrop * 0.78);
            gelSig += microDrop * 5.2 * wallFade;
          }
        }
        sig += gelSig;
        rad = gelCol;
        emit += mix(uInnerTint, vec3(0.20, 0.72, 0.78), 0.5) * (0.014 * gelTurb * uNight * (0.7 + 0.3 * uEnvEmit) * wallFade);
      }

      // 2. Nucleoid: super-resolution chromatin condensation cloud + 3D-textured DNA strands.
      vec3 qn0 = p - uNucleoid.xyz;
      vec3 qn = qn0 / (vec3(0.2, 0.2, 0.45) * uNucleoid.w);
      float en = dot(qn, qn);
      if (en < 1.4) {
        const float F = 6.5;
        vec3 w = qn0 * F + 0.22 * sin(qn0.yzx * 4.0 + vec3(0.21, 0.17, 0.13) * gT + vec3(1.7, 4.1, 2.9));
        float rT = max(0.0042, 0.75 * fp);
        float r; vec3 n;
        float cov = thread(w, F, rT * smoothstep(1.4, 0.95, en), 0.88, r, n);

        // Soft translucent chromatin condensation cloud around en < 1.05 (reuses r -> 0 extra fetches).
        if (en < 1.08) {
          float cloudEnv = smoothstep(1.08, 0.16, en);
          float nearStrand = exp(-max(r, 0.0) * 14.0);
          float cSig = cloudEnv * (1.45 + 3.25 * nearStrand) * (0.88 + 0.16 * uBreath);
          vec3 deepOchre = uDnaColor * vec3(0.84, 0.62, 0.38);
          vec3 mistOchre = mix(uDnaColor, vec3(0.95, 0.88, 0.72), 0.42);
          vec3 cloudCol = mix(mistOchre, deepOchre, smoothstep(0.95, 0.12, en)) * (0.64 + 0.42 * backLit) * dayL
            + uDnaColor * (0.26 * uNight * (0.7 + 0.3 * uEnvEmit));
          rad = mix(rad, cloudCol, cSig / max(sig + cSig, 1e-6));
          sig += cSig;
          emit += uDnaColor * cloudEnv * (0.14 + 0.24 * nearStrand) * uNight * nightGlow;
        }

        if (cov > 0.0) {
          float facing = clamp(abs(dot(n, gView)), 0.0, 1.0);
          float depthLayer = clamp(1.0 - en * 0.45, 0.34, 1.0);
          float coreFrac = clamp(1.0 - r / max(rT, 1e-4), 0.0, 1.0);
          // Warm burnt-ochre interior depth grading gently to luminous golden-amber outer chromatin loops.
          vec3 strandDeep = uDnaColor * vec3(0.74, 0.54, 0.34);
          vec3 strandLit = uDnaColor * vec3(1.10, 0.96, 0.74);
          oSig = (440.0 + 380.0 * coreFrac) * cov * depthLayer;
          oAlb = mix(strandDeep, strandLit, clamp(coreFrac * 0.55 + (1.0 - depthLayer) * 0.45 + 0.15 * backLit, 0.0, 1.0));
          oN = n;
          oGain = 0.84 + 0.22 * depthLayer;
          float fRim = 1.0 - facing;
          oExtra = uDnaColor * (0.08 + 0.22 * uNight)
            + vec3(0.98, 0.86, 0.64) * (fRim * fRim) * 0.24 * max(uLight, 0.36 * uNight);
          emit += uDnaColor * cov * uNight * (1.46 + 0.25 * uPulse);
        }
        hint = min(hint, max(r - rT, 0.0) * 0.45);
      } else {
        hint = min(hint, (sqrt(en) - 1.18) * 0.22);
      }

      // 3. Plasmid: supercoiled DNA ring.
      vec3 qp = p - uPlasmid.xyz;
      float rp = uPlasmid.w;
      float bp = length(qp) - rp - 0.03;
      if (bp < 0.0) {
        vec3 A = normalize(vec3(0.35, 0.85, 0.4));
        vec3 U = normalize(cross(A, vec3(0.0, 0.0, 1.0)));
        vec3 V = cross(A, U);
        float x = dot(qp, U), y = dot(qp, V);
        float lxy = max(length(vec2(x, y)), 1e-5);
        float ang = atan(y, x);
        float hp = dot(qp, A) - 0.012 * sin(2.0 * ang + gT * 0.4);
        float rr = lxy - rp - 0.007 * sin(3.0 * ang - gT * 0.3);
        float ph = ang * 6.0 + gT * 0.5;
        vec2 c1 = 0.0105 * vec2(cos(ph), sin(ph));
        vec2 o1 = vec2(rr, hp) - c1, o2 = vec2(rr, hp) + c1;
        bool first = dot(o1, o1) < dot(o2, o2);
        vec2 oo = first ? o1 : o2;
        float dp = length(oo);
        float rs = max(0.0055, 0.6 * fp);
        float cov = clamp((rs - dp) / fp + 0.5, 0.0, 1.0);
        if (cov > 0.0 && 720.0 * cov > oSig) {
          vec3 er = (U * x + V * y) / lxy;
          oN = normalize(er * oo.x + A * oo.y + vec3(1e-6));
          oSig = 720.0 * cov;
          oAlb = uPlasmidColor;
          oGain = 0.92;
          oExtra = uPlasmidColor * 0.08 + shadeFine(vec3(0.95, 0.88, 0.92)) * 0.14;
          emit += uPlasmidColor * cov * uNight * 2.1;
        }
        hint = min(hint, max(dp - rs, 0.0) * 0.65);
      } else {
        hint = min(hint, bp);
      }

      // 4. Storage granules (find-nearest-first dynamic loop -> 1x blob + shared shade).
      int bestG = -1; float bestDg = 1e3; vec3 bestQg = vec3(0.0); float bestRawR = 0.0;
      for (int i = 0; i < uGranuleCount; i++) {
        vec3 qg = p - uGranule[i].xyz;
        float rawR = uGranule[i].w;
        float rg = abs(rawR);
        float dg = length(qg);
        if (dg <= rg * 1.32 && dg < bestDg) { bestDg = dg; bestG = i; bestQg = qg; bestRawR = rawR; }
        else hint = min(hint, dg - rg * 1.25);
      }
      if (bestG >= 0) {
        float rg = abs(bestRawR);
        vec3 nG;
        float dsurf = bestRawR < 0.0
          ? blob(bestQg, rg, 3.7 + float(bestG), 0.07, nG)
          : blob(bestQg, rg * 0.96, 1.9 + float(bestG) * 2.3, 0.18, nG);
        float covG = smoothstep(gEdge, -gEdge, dsurf);
        if (covG > 0.001) {
          float facingG = clamp(abs(dot(nG, gView)), 0.0, 1.0);
          float rimG = clamp(1.0 - facingG, 1e-4, 1.0);
          float depthG = smoothstep(rg * 1.05, rg * 0.15, bestDg);
          float gS;
          vec3 gAlb, gEx;
          if (bestRawR < 0.0) {
            vec3 pearl = mix(vec3(1.0), thinFilm(facingG, 350.0 + float(bestG) * 40.0), 0.24);
            gAlb = mix(uPolyPColor, vec3(0.88, 0.86, 0.98), 0.22 + 0.22 * rimG) * pearl;
            gEx = pearl * pow(rimG, 2.2) * (0.34 * max(uLight, 0.28 * uNight));
            gS = covG * mix(95.0, 165.0, depthG);
          } else {
            float stip = 0.5 + 0.5 * sin(bestQg.x * 125.0 + float(bestG) * 2.1) * sin(bestQg.y * 125.0 - float(bestG) * 1.7) * sin(bestQg.z * 125.0 + 1.3);
            gAlb = uGlycogenColor * mix(0.86, 1.12, stip) * mix(0.92, 1.08, depthG);
            gEx = vec3(0.98, 0.90, 0.68) * (rimG * rimG) * (0.24 * max(uLight, 0.25 * uNight));
            gS = covG * mix(105.0, 185.0, stip * 0.5 + depthG * 0.5);
          }
          if (gS > oSig) { oSig = gS; oAlb = gAlb; oN = nG; oGain = 1.0; oExtra = gEx; }
          emit += gAlb * covG * uNight * 0.55;
        }
        hint = min(hint, max(dsurf, 0.0) * 0.85);
      }

      // 5. TCA cycle: glowing ring ribbon + enzyme lobes (find-nearest-first) + flowing beads.
      vec3 qt = p - uTca.xyz;
      vec3 Ax = uTcaAxis.xyz;
      float ax = dot(qt, Ax);
      vec3 inP = qt - Ax * ax;
      float rIn = length(inP);
      float ringT = length(vec2(rIn - uTca.w, ax));
      if (ringT < 0.055) {
        float act = uTcaAxis.w;
        float dm = 1e3;
        vec4 bestL = vec4(0.0); int bestJ = -1;
        for (int j = 0; j < uTcaCount; j++) {
          vec4 Lo = uTcaLobes[j];
          if (Lo.w <= 0.0) continue;
          float dl = length(p - Lo.xyz) - Lo.w;
          if (dl < dm) { dm = dl; bestL = Lo; bestJ = j; }
        }
        if (bestJ >= 0 && dm < 0.025) {
          vec3 nb;
          dm = blob(p - bestL.xyz, bestL.w, float(bestJ) * 1.7 + 0.7, 0.14, nb);
          float solidT = smoothstep(gEdge, -gEdge, dm);
          if (solidT > 0.001) {
            vec3 alb = uTcaColor * (0.92 + 0.12 * sin(float(bestJ) * 2.3));
            if (solidT * 175.0 > oSig) { oSig = solidT * 175.0; oAlb = alb; oN = nb; oGain = 1.0; oExtra = alb * 0.08; }
            emit += alb * solidT * (0.35 + act * 1.7) * uNight;
          }
        }
        float ribR = max(0.0022, 0.45 * fp);
        float ribCov = clamp((ribR - ringT) / fp + 0.5, 0.0, 1.0);
        if (ribCov > 0.0) {
          vec3 rc = mix(uTcaColor, vec3(1.0, 0.82, 0.92), 0.35);
          float rs = 70.0 * ribCov;
          rad = mix(rad, rc * max(uLight, 0.4), rs / max(sig + rs, 1e-6));
          sig += rs;
          emit += rc * ribCov * (0.8 + 2.5 * act) * nightGlow;
        }
        float dsp = 1e3;
        if (uTcaStream > 0.0) {
          vec3 U = normalize(cross(Ax, abs(Ax.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
          vec3 V = cross(Ax, U);
          float ang = atan(dot(inP, V), dot(inP, U));
          float spin = gT * (0.3 + 1.1 * act);
          float sseg = 6.2831853 / 18.0;
          float aj = floor((ang - spin) / sseg + 0.5) * sseg + spin;
          vec3 sc = (U * cos(aj) + V * sin(aj)) * uTca.w;
          float rb = max(0.0052, 0.6 * fp);
          dsp = length(qt - sc) - rb;
          float bead = smoothstep(gEdge, -gEdge, dsp) * (0.35 + 0.65 * act) * uTcaStream;
          if (bead > 0.001) {
            vec3 bc = mix(uTcaColor, vec3(1.0, 0.9, 0.95), 0.5);
            if (210.0 * bead > oSig) { oSig = 210.0 * bead; oAlb = bc; oN = normalize(qt - sc + vec3(1e-6)); oGain = 1.06; oExtra = vec3(0.0); }
            emit += bc * bead * (3.8 + 9.5 * act) * nightGlow;
          }
        }
        hint = min(hint, max(min(dm, min(dsp, ringT - ribR)), 0.0) * 0.85);
      } else {
        hint = min(hint, ringT - 0.05);
      }

      // 6. Glycolysis: enzyme lobes (find-nearest-first) + glowing spline ribbon.
      float dgl = length(p - uGlyco.xyz);
      if (dgl < uGlycoBound) {
        float act = uGlyco.w;
        float dm = 1e3, dth = 1e3, uth = 0.0;
        vec4 bestGL = vec4(0.0); int bestGK = -1;
        for (int j = 0; j < uGlycoCount; j++) {
          vec4 Lo = uGlycoLobes[j];
          if (Lo.w > 0.0) {
            float dl = length(p - Lo.xyz) - Lo.w;
            if (dl < dm) { dm = dl; bestGL = Lo; bestGK = j; }
          }
          if (j < uGlycoCount - 1) {
            vec3 a = uGlycoLobes[j].xyz, b2 = uGlycoLobes[j + 1].xyz;
            vec3 pa = p - a, ba = b2 - a;
            float hh = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
            float d = length(pa - ba * hh);
            if (d < dth) { dth = d; uth = (float(j) + hh) / float(NGLY_L - 1); }
          }
        }
        if (bestGK >= 0 && dm < 0.025) {
          vec3 nb;
          dm = blob(p - bestGL.xyz, bestGL.w, float(bestGK) * 1.43 + 5.8, 0.14, nb);
          float solid = smoothstep(gEdge, -gEdge, dm);
          if (solid > 0.001) {
            float ue = float(bestGK) / float(NGLY_L - 1);
            vec3 alb = mix(uGlycoColor, uGlycoColor * vec3(1.0, 0.62, 0.42), ue);
            float waveE = act * pow(max(0.5 + 0.5 * sin(ue * 12.0 - gT * 3.0), 1e-4), 6.0);
            if (solid * 175.0 > oSig) { oSig = solid * 175.0; oAlb = alb; oN = nb; oGain = 1.0 + 0.45 * waveE; oExtra = alb * (0.08 * (1.0 + 0.45 * waveE)); }
            emit += alb * solid * (waveE * 2.8 + uNight * 0.75) * nightGlow;
          }
        }
        float rth = max(0.0018, 0.45 * fp);
        float cov = clamp((rth - dth) / fp + 0.5, 0.0, 1.0) * smoothstep(0.011, 0.0045, fp);
        if (cov > 0.0) {
          float wave = act * pow(max(0.5 + 0.5 * sin(uth * 12.0 - gT * 3.0), 1e-4), 6.0);
          vec3 tc = mix(vec3(1.0, 0.84, 0.42), vec3(1.0, 0.6, 0.32), uth);
          float rs = (85.0 + 360.0 * wave) * cov;
          rad = mix(rad, tc * (0.8 + wave) * max(uLight, 0.45), rs / max(sig + rs, 1e-6));
          sig += rs;
          emit += tc * cov * (1.5 + 9.5 * wave) * nightGlow;
        }
        hint = min(hint, max(min(dm, dth - rth), 0.0) * 0.85);
      } else {
        hint = min(hint, dgl - uGlycoBound + 0.005);
      }

      // 7. Chemoreceptor hexagonal lattice near front pole.
      vec3 cq = p - vec3(0.0, 0.0, gH);
      if (cq.z > -0.06) {
        vec3 P = uReceptor.xyz;
        vec3 dir = normalize(cq + vec3(0.0, 0.0, 1e-5));
        float rm = gR - gOff;
        float rho = acos(clamp(dot(dir, P), -1.0, 1.0)) * rm;
        float layer = sdi + 0.022;
        float pr = uReceptorR;
        if (rho < pr + 0.02 && abs(layer) < 0.03) {
          vec3 Ue = normalize(cross(P, vec3(0.0, 1.0, 0.0)));
          vec3 Ve = cross(P, Ue);
          vec2 uv = vec2(dot(dir, Ue), dot(dir, Ve)) * rm;
          const float a = 0.035;
          vec2 gr = uv / a;
          vec2 rr = vec2(1.0, 1.7320508), hh = 0.5 * rr;
          vec2 ca = mod(gr, rr) - hh, cb = mod(gr - hh, rr) - hh;
          vec2 off = dot(ca, ca) < dot(cb, cb) ? ca : cb;
          vec2 cc = gr - off;
          vec2 id = floor(cc * 2.0 + 0.5);
          float h1 = hash13(vec3(id, 3.1)), h2 = hash13(vec3(id, 7.7)), h3 = hash13(vec3(id, 11.3));
          vec2 o2 = (off - (vec2(h1, h2) - 0.5) * 0.26) * a;
          float radC = a * (0.24 + 0.12 * h3);
          float d3 = length(vec3(o2, layer));
          float rc = length(cc) * a;
          float edgeC = smoothstep(pr, pr - 0.09, rc + 0.035 * sin(5.0 * atan(cc.y, cc.x) + 1.3));
          float keep = step(h2 * 0.9 + 0.05, edgeC);
          float cosV = max(abs(dot(dir, gView)), 0.15);
          float bead = clamp((radC - d3) / fp + 0.5, 0.0, 1.0) * keep;
          float lp = smoothstep(3.0, 5.0, a * cosV / fp);
          float sheet = 0.33 * smoothstep(pr, pr - 0.09, rho) * clamp((0.01 - abs(layer)) / fp + 0.5, 0.0, 1.0);
          float dens = mix(20.0 * sheet, 420.0 * bead, lp);
          float glowW = mix(sheet, bead, lp);
          if (dens > oSig) {
            oSig = dens;
            oAlb = uReceptorColor;
            oN = normalize(Ue * o2.x + Ve * o2.y + dir * layer + vec3(1e-6));
            oGain = 1.0;
            oExtra = uReceptorColor * 0.10;
          }
          float ripple = 0.5 + 0.5 * sin(rho * 55.0 - gT * 4.0);
          emit += uReceptorColor * glowW * (0.55 + 5.5 * uReceptor.w * ripple) * nightGlow;
          hint = min(hint, max(abs(layer) - 0.012, 0.0) * 0.85);
        } else {
          hint = min(hint, max(max(rho - pr - 0.02, abs(layer) - 0.03) * 0.75, 0.0));
        }
      }

      // 8. Digesting endocytic vesicles (both thin translucent double membrane & inner glow).
      for (int j = 0; j < uVesCount; j++) {
        float rv = uVesicle[j].w;
        if (rv <= 0.0) continue;
        vec3 qv = p - uVesicle[j].xyz;
        float dv = length(qv);
        if (dv > rv + 0.05) { hint = min(hint, dv - rv - 0.03); continue; }
        float glow = uVesicleState[j].x;
        float pres = uVesicleState[j].y;
        if (pres > 0.01) {
          float shellD = min(abs(dv - rv), abs(dv - rv + 0.045));
          float shCov = smoothstep(0.012 + fp, 0.002, shellD) * pres;
          if (shCov > 0.01) {
            vec3 nv = qv / max(dv, 1e-5);
            float rimV = clamp(1.0 - abs(dot(nv, gView)), 1e-4, 1.0);
            vec3 vCol = mix(uInnerTint, vec3(0.92, 0.97, 0.96), 0.5) * (0.75 + 0.65 * (rimV * rimV)) * dayL;
            float vs = 24.0 * shCov;
            rad = mix(rad, vCol, vs / max(sig + vs, 1e-6));
            sig += vs;
          }
          hint = min(hint, max(shellD - 0.01, 0.012));
        }
        if (glow > 0.01 && dv < rv) {
          float inside = smoothstep(rv - 0.04, rv * 0.3, dv) * glow;
          float vs = 3.0 * inside;
          rad = mix(rad, shadeFine(uVesicleColor), vs / max(sig + vs, 1e-6));
          sig += vs;
          emit += uVesicleColor * inside * 1.4 * nightGlow;
          hint = min(hint, 0.018);
        }
      }

      // Evaluate unified organelle shading ONCE per step!
      if (oSig > 1e-4) {
        vec3 oCol = shade(oAlb, oN) * oGain + oExtra;
        rad = mix(rad, oCol, oSig / max(sig + oSig, 1e-6));
        sig += oSig;
      }

      // Apply cell-wide interior mute / desaturation and integrate step.
      sig *= inK;
      emit *= inK;
      if (desat > 0.001) rad = mix(rad, dot(rad, vec3(0.2126, 0.7152, 0.0722)) * uCellTint, desat);

      if (gHeroDeformed) hint /= gFormSpeed;
      float stepB = clamp(hint * 0.82, minStep, 0.14);
      vec3 add = emit * uEmit * stepB;
      float a = 0.0;
      if (sig > 1e-4) {
        a = 1.0 - exp(-sig * stepB);
        add += a * rad;
      }
      accum += trans * add;
      trans *= 1.0 - a;
      tb += stepB;
    }

    gl_FragColor = vec4(accum, trans);
  }
`;

// ---------------------------------------------------------------------------------------------
// SHADER 2: HERO ENVELOPE PASS
// Renders outer/inner membranes, 3-tier Helfrich cortical waves + analytical gradient + thermal
// micro-flicker, peptidoglycan wall, pigment, capsule cloak, periplasm, rafts, dents, and impact
// flares. Composites pre-rendered tInterior seamlessly between front and back membranes and
// skips straight across the hollow cytoplasm in ~10-20 steps.
// ---------------------------------------------------------------------------------------------
const heroEnvelopeFragment = /* glsl */ `
  ${COMMON_UNIFORMS_AND_MATH}
  ${HERO_DENTS_GLSL}
  #define MAXR ${MAX_RAFTS}

  uniform sampler2D tInterior;
  uniform vec4 uHeroCoat;      // wallAmt, capsuleAmt, biolumAmt, pigmentTint (-1 purple .. +1 amber)
  uniform vec4 uRaft[MAXR];
  uniform vec3 uRaftN[MAXR];
  uniform int uRaftCount;
  uniform vec3 uProtonColor;
  uniform float uMetaAct;

  float helfrichDisp(vec3 p, float flex) {
    if (flex <= 1e-4) return 0.0;
    float s = uCellFlow.z;
    float t = gT;
    float act = 1.0 + 0.25 * uMetaAct + 0.22 * uCellFlow.w + 0.16 * uPulse + 0.10 * (uBreath - 0.5);
    float macro = (
      sin(p.z * 2.3 + s * 1.7 + t * 0.94) * cos(p.y * 2.1 - s * 1.1 - t * 0.72) * 0.55 +
      sin(p.x * 2.7 - p.z * 1.6 + s * 2.9 - t * 0.86) * 0.45
    ) * 0.016;
    float meso = (
      sin(p.z * 5.2 - t * 5.1 + p.x * 2.1 + s) * 0.46 +
      sin(p.x * 6.4 + p.y * 5.1 + t * 7.4 - s * 1.9) * 0.32 +
      cos(p.y * 7.3 - p.z * 4.6 - t * 9.2 + s * 0.7) * 0.22
    ) * 0.011 * act;
    float micro = 0.0;
    float microLod = smoothstep(0.024, 0.0055, gFp);
    if (microLod > 0.001) {
      float m1 = sin(p.z * 16.4 + p.x * 9.3 - t * 30.8 + s * 3.1) * cos(p.y * 15.2 + t * 24.2);
      float m2 = sin(p.x * 21.6 - p.y * 14.8 + t * 43.4 + p.z * 8.6);
      float m3 = cos(p.y * 24.8 + p.z * 18.4 - t * 56.2 - p.x * 11.2);
      micro = (m1 * 0.42 + m2 * 0.34 + m3 * 0.24) * 0.0042 * act * microLod;
    }
    return (macro + meso + micro) * flex;
  }

  vec3 helfrichGrad(vec3 p, float flex) {
    if (flex <= 1e-4) return vec3(0.0);
    float s = uCellFlow.z;
    float t = gT;
    float act = 1.0 + 0.25 * uMetaAct + 0.22 * uCellFlow.w + 0.16 * uPulse + 0.10 * (uBreath - 0.5);
    float a1 = p.z * 2.3 + s * 1.7 + t * 0.94;
    float b1 = p.y * 2.1 - s * 1.1 - t * 0.72;
    float c2m = cos(p.x * 2.7 - p.z * 1.6 + s * 2.9 - t * 0.86) * 0.45;
    vec3 gMacro = vec3(c2m * 2.7, -sin(a1) * sin(b1) * 1.155, cos(a1) * cos(b1) * 1.265 - c2m * 1.6) * 0.016;
    float mc1 = cos(p.z * 5.2 - t * 5.1 + p.x * 2.1 + s) * 0.46;
    float mc2 = cos(p.x * 6.4 + p.y * 5.1 + t * 7.4 - s * 1.9) * 0.32;
    float ms3 = -sin(p.y * 7.3 - p.z * 4.6 - t * 9.2 + s * 0.7) * 0.22;
    vec3 gMeso = vec3(mc1 * 2.1 + mc2 * 6.4, mc2 * 5.1 + ms3 * 7.3, mc1 * 5.2 - ms3 * 4.6) * (0.0145 * act);
    vec3 gMicro = vec3(0.0);
    float microLod = smoothstep(0.024, 0.0055, gFp);
    if (microLod > 0.001) {
      float u1 = p.z * 16.4 + p.x * 9.3 - t * 30.8 + s * 3.1;
      float v1 = p.y * 15.2 + t * 24.2;
      float cu1cv1 = cos(u1) * cos(v1) * 0.42;
      float su1sv1 = -sin(u1) * sin(v1) * 0.42;
      float tc2 = cos(p.x * 21.6 - p.y * 14.8 + t * 43.4 + p.z * 8.6) * 0.34;
      float ts3 = -sin(p.y * 24.8 + p.z * 18.4 - t * 56.2 - p.x * 11.2) * 0.24;
      gMicro = vec3(
        cu1cv1 * 9.3 + tc2 * 21.6 - ts3 * 11.2,
        su1sv1 * 15.2 - tc2 * 14.8 + ts3 * 24.8,
        cu1cv1 * 16.4 + tc2 * 8.6 + ts3 * 18.4
      ) * (0.0054 * act * microLod);
    }
    return (gMacro + gMeso + gMicro) * flex;
  }

  vec3 heroBodyGrad(vec3 p, float R, float H, float flex) {
    const float e = 0.0032;
    const vec2 k = vec2(1.0, -1.0);
    float sl = 1.0;
    vec3 g = k.xyy * heroBodySdCore(p + k.xyy * e, R, H, sl)
           + k.yyx * heroBodySdCore(p + k.yyx * e, R, H, sl)
           + k.yxy * heroBodySdCore(p + k.yxy * e, R, H, sl)
           + k.xxx * heroBodySdCore(p + k.xxx * e, R, H, sl);
    g /= (4.0 * e);
    if (flex > 1e-4) g += helfrichGrad(p, flex);
    if (gHeroDeformed) g /= max(uHeroForm.xyz, vec3(0.35));
    return g;
  }

  vec2 dentLook(vec3 p) {
    vec2 w = vec2(0.0);
    for (int k = 0; k < uDentCount; k++) {
      float nw = uDentN[k].w;
      if (nw <= 0.0) continue;
      vec3 db = p - uDentB[k].xyz;
      float rB = uDentB[k].w + nw + DENT_RIM * uDentC[k].w + 0.25;
      if (dot(db, db) > rB * rB) continue;
      float base = capsuleSdH(p, 0.5, 0.5);
      float f = dentSmax(base, -dentCarve(k, p), DENT_RIM * uDentC[k].w) - base;
      w.x += smoothstep(0.0, 0.08, f);
      vec3 dn = uDentN[k].xyz;
      vec4 b = uDentB[k];
      float h = dot(db, dn);
      float l = length(db - dn * h);
      float rc = max(b.w, 0.02);
      float surf = -dot(b.xyz - uDentC[k].xyz, dn);
      float mid = 0.5 * (rc + surf), hw = max(0.5 * (surf - rc), 0.03) + 0.04;
      float pin = k == 0 ? uDentP.x : uDentP.y;
      float z = (h - mid) / hw, lr = l / (rc + 0.1);
      w.y += 4.0 * pin * (1.0 - pin) * exp(-z * z - lr * lr);
    }
    return min(w, vec2(1.0));
  }

  void heroFilmLook(int f, vec3 p, float flex, vec3 preGrad, bool hasPreGrad, out float body, out vec3 rad, out vec3 refl) {
    vec3 n;
    if (hasPreGrad) {
      n = normalize(preGrad + vec3(1e-6, 0.0, 0.0));
    } else {
      vec3 gN = normalize(vec3(p.xy, p.z - clamp(p.z, -gH, gH)) + vec3(1e-5, 0.0, 0.0));
      if (flex > 1e-4) gN += helfrichGrad(p, flex);
      if (gHeroDeformed) gN /= max(uHeroForm.xyz, vec3(0.35));
      n = normalize(gN);
    }
    if (flex > 0.02) {
      float flickLod = smoothstep(0.022, 0.0045, gFp) * clamp(flex, 0.0, 1.35);
      if (flickLod > 0.001) {
        vec3 pf = p * 34.0 + vec3(uCellFlow.z * 2.1);
        vec3 gFlick = vec3(
          cos(pf.x + pf.z * 0.72 + gT * 36.0) * sin(pf.y * 0.92 - gT * 28.0),
          sin(pf.y * 1.08 - pf.x * 0.64 - gT * 44.0) * cos(pf.z * 0.84 + gT * 32.0),
          cos(pf.z * 1.15 + pf.y * 0.68 + gT * 52.0) * sin(pf.x * 0.78 - gT * 38.0)
        );
        gFlick -= n * dot(gFlick, n);
        n = normalize(n + gFlick * (0.056 * flickLod));
      }
    }

    vec3 sp = p * 3.4 + vec3(0.0, gT * 0.11, gT * 0.07) + 0.6 * sin(p.yzx * 4.0 + gT * 0.23);
    float thick = mix(220.0, 560.0, swirlNoise(sp));
    float wallAmt = max(uCellX.x, uHeroCoat.x);
    float shine, tintMix, satin = 0.0;
    vec3 tint;

    if (f == 0) {
      body = uFilm.x * (1.0 + 0.8 * wallAmt);
      shine = uFilmShine.x * mix(1.0, 0.58, wallAmt);
      tint = uCellTint;
      tintMix = mix(0.44, 0.68, 0.55 * wallAmt);
      thick = mix(thick, 490.0, 0.55 * wallAmt);
      satin = wallAmt;
      if (abs(uHeroCoat.w) > 0.01) {
        vec3 pigCol = uHeroCoat.w < 0.0 ? vec3(0.68, 0.30, 0.94) : vec3(1.0, 0.68, 0.22);
        float pa = abs(uHeroCoat.w);
        tint = mix(tint, pigCol, 0.65 * pa);
        tintMix = mix(tintMix, 0.66, 0.55 * pa);
        body *= 1.0 + 0.22 * pa;
      }
      if (uCellX.y > 0.0) {
        float collar = uCellX.y * exp(-p.z * p.z / (0.04 * gR * gR));
        shine *= 1.0 + 1.6 * collar;
        thick += 180.0 * collar;
      }
    } else {
      body = uFilm.y; shine = uFilmShine.y; tint = uInnerTint; tintMix = 0.28; thick += 50.0;
      float rw = 0.0;
      for (int r = 0; r < uRaftCount; r++) {
        vec3 dr = p - uRaft[r].xyz;
        float al = dot(dr, uRaftN[r]);
        float lat = length(dr - uRaftN[r] * al);
        rw += smoothstep(uRaft[r].w, uRaft[r].w * 0.55, lat) * smoothstep(0.16, 0.06, abs(al));
      }
      rw = min(rw, 1.0);
      body *= 1.0 + 2.6 * rw;
      shine *= 1.0 + 0.5 * rw;
      thick += 140.0 * rw;
      tintMix += 0.22 * rw;
    }

    if (uDentCount > 0) {
      vec2 dw = dentLook(p);
      body *= 1.0 + 1.5 * dw.x;
      shine *= 1.0 + 1.3 * dw.x + 1.6 * dw.y;
      thick += 180.0 * dw.y;
    }
    if (uHeroHit.w > 0.005) {
      vec3 hp = uHeroHit.xyz * (gR + gH * 0.42);
      float hFlare = exp(-dot(p - hp, p - hp) * 11.0) * uHeroHit.w;
      shine *= 1.0 + 2.8 * hFlare;
      thick += 240.0 * hFlare;
      tint = mix(tint, vec3(1.0, 0.34, 0.52), clamp(hFlare * 2.5, 0.0, 0.85));
    }

    float c = dot(n, gView);
    float ac = clamp(abs(c), 0.0, 1.0);
    float rim = clamp(1.0 - ac, 1e-4, 1.0);
    vec3 nn = c < 0.0 ? -n : n;
    vec3 rdir = reflect(-gView, nn);

    vec3 irid = mix(vec3(1.0), thinFilm(ac, thick), 0.24);
    irid = mix(vec3(1.0), irid, 0.55 + 0.45 * pow(rim, 1.5));
    vec3 hue = mix(irid, tint, tintMix);
    hue = mix(hue, vec3(dot(hue, vec3(0.3333))) * 0.35 + tint * 0.65, 0.72 * satin);

    float dayL = max(uLight, 0.22 * uNight);
    float side = c > 0.0 ? 1.0 : 0.32;
    float dic = dot(nn, gShear) * (0.24 * (0.35 + 0.65 * pow(rim, 1.2)));
    float backSun = pow(max(dot(-gView, gSun), 1e-4), 2.8);
    float edgeSss = 0.35 + 0.65 * pow(rim, 1.8);
    vec3 sssWarm = mix(vec3(0.95, 0.86, 0.68), tint * 1.15, 0.22);

    rad = hue * (envSky(rdir) * 0.74 + uSunColor * 0.26 * (0.35 + 0.65 * max(dot(nn, gSun) * 0.5 + 0.5, 0.0))) * dayL;
    rad *= clamp(1.0 + dic * 1.15, 0.72, 1.38);
    rad += sssWarm * (backSun * edgeSss * 0.68 * dayL);
    float innerRimBoost = f == 1 ? (1.0 + 0.65 * pow(rim, 2.6)) : 1.0;
    rad += mix(tint, vec3(0.88, 0.96, 0.92), 0.42) * pow(rim, 2.5) * (0.20 * innerRimBoost * dayL);
    // Dark-field night clarity: keep cell center crystal-clear translucent glass rather than flat cyan fill.
    float nightDf = smoothstep(0.25, 0.95, uNight);
    rad *= mix(1.0, 0.44 + 0.56 * pow(rim, 1.8), nightDf);

    float fres = 0.022 + 0.978 * pow(rim, 4.2);
    refl = envRef(rdir) * hue * (fres * shine * side);
    refl += mix(hue, vec3(0.94, 0.98, 0.96), 0.35) * (max(dic, 0.0) * (0.18 + 0.34 * rim) * innerRimBoost * dayL * side);

    // Loop-free projected underwater caustics dancing across sunlit outer membrane faces.
    if (f == 0 && uNight < 0.92) {
      float sunFace = max(dot(nn, gSun), 0.0);
      if (sunFace > 0.02) {
        float caus = envCaustic(p, gT);
        float causGain = caus * pow(max(sunFace, 1e-4), 1.25) * (1.0 - 0.88 * uNight) * dayL * (1.0 - 0.30 * wallAmt) * (0.44 + 0.14 * uBreath);
        rad += uSunColor * causGain * 0.42;
        refl += uSunColor * causGain * 0.56 * side;
      }
    }

    // Subtle pearlescent rim halation lift on LivingPulse climax events (engulf, division, evolve).
    if (uBloomImpulse > 0.005) {
      refl += mix(vec3(0.96, 0.92, 0.80), hue, 0.45) * pow(rim, 2.1) * uBloomImpulse * 0.38 * side;
    }

    if (uNight > 0.02 || uHeroCoat.z > 0.01) {
      // Crisp translucent silver-cyan dark-field rim at night (replaces wide pastel-cyan wash).
      if (uNight > 0.02) refl += vec3(0.46, 0.82, 0.94) * ((0.38 + 0.08 * uPulse) * pow(rim, 3.1) * uNight * side);
      if (f == 0 && uHeroCoat.z > 0.01) {
        float rimGlow = pow(rim, 2.1);
        float pulse = 0.78 + 0.22 * sin(p.z * 5.0 - gT * 2.6) + 0.14 * uPulse;
        vec3 luxCol = vec3(0.16, 0.96, 0.86);
        float luxGain = uHeroCoat.z * (0.28 + 1.45 * uNight) * pulse;
        rad += luxCol * luxGain * 0.45;
        refl += luxCol * luxGain * (0.35 + 0.75 * rimGlow) * side;
      }
    }
    if (uCellX.w > 0.0) {
      float k = 1.0 - uCellX.w * uCellX.w;
      body *= k; refl *= k;
      rad = mix(rad, uFogColor * dayL * 1.04, 0.7 * uCellX.w);
      refl = mix(refl, vec3(dot(refl, vec3(0.3333))), 0.7 * uCellX.w);
    }
  }

  void main() {
    if (vUv.x < uCellBounds.x || vUv.x > uCellBounds.z || vUv.y < uCellBounds.y || vUv.y > uCellBounds.w) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      return;
    }

    vec3 ro = uCamPos;
    vec3 rd = normalize(worldPosFromDepth(vUv, 1.0) - ro);
    float depth = texture2D(tDepth, vUv).x;
    float tMax = depth >= 1.0 ? 1e6 : length(worldPosFromDepth(vUv, depth) - ro);
    gT = uTime;

    vec3 oc = ro - uCellSphere.xyz;
    float b = dot(oc, rd);
    float h = b * b - (dot(oc, oc) - uCellSphere.w * uCellSphere.w);
    if (h <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    h = sqrt(h);
    float t0 = max(-b - h, 0.0), t1 = min(-b + h, tMax);
    if (t1 <= t0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

    vec3 ob = (uCellInv * vec4(ro, 1.0)).xyz;
    vec3 db = mat3(uCellInv) * rd;
    float bodyPerWorld = length(db);
    vec3 dirB = db / bodyPerWorld;
    vec4 g = uCellGeom;
    vec4 fl = uCellFlow;
    vec2 turn = uCellTurnW.xy;
    gR = g.x; gH = g.y; gOff = 0.08 * gR / 0.5;
    gHeroDeformed = (abs(uHeroForm.x - 1.0) + abs(uHeroForm.y - 1.0) + abs(uHeroForm.z - 1.0) + uHeroForm.w > 0.002);
    gFormSpeed = gHeroDeformed ? (length(dirB / max(uHeroForm.xyz, vec3(0.35))) + 0.45 * uHeroForm.w) : 1.0;

    float L = g.x + g.y;
    float pad = fl.x + 0.35 * max(abs(turn.x), abs(turn.y)) * L * L + 0.1 * fl.w * L + 0.075;
    float capH = (g.y * (1.0 + 0.1 * fl.w)) * max(uHeroForm.z, 1.0) + g.x * max(uHeroForm.z - 1.0, 0.0);
    float capR = (g.x + pad + 0.1 * uHeroCoat.y + 0.16 * uHeroForm.w) * max(max(uHeroForm.x, uHeroForm.y), 1.0);
    vec2 iv = capsuleIv(ob, dirB, capH, capR);
    float tb = max(iv.x, t0 * bodyPerWorld);
    float tb1 = min(iv.y, t1 * bodyPerWorld);
    if (tb1 <= tb) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

    gView = -dirB;
    gUp = normalize(mat3(uCellInv) * vec3(0.0, 1.0, 0.0));
    gSun = normalize(mat3(uCellInv) * uSunDir);
    gShear = normalize(mat3(uCellInv) * uShearDir);

    float wallA = max(uCellX.x, uHeroCoat.x);
    float flex = (1.0 - 0.85 * wallA) * clamp(uCellTurnW.z / 0.006, 0.0, 2.2);
    float inK = pow(max(1.0 - uCellX.w, 1e-4), 2.5);
    float nightDarkField = smoothstep(0.25, 0.95, uNight);
    vec4 intTex = texture2D(tInterior, vUv);
    bool didInterior = false;

    vec3 cellAccum = vec3(0.0);
    float cellTrans = 1.0;
    int maxSteps = int(min(uStepCap.x * 0.72, 96.0) * uQuality);
    float dPrev0 = 1e3, dPrev1 = 1e3;
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    tb += 0.002 * jitter;
    float tPrev = tb;
    float invSqrtQ = 1.0 / sqrt(max(uQuality, 0.25));

    for (int k = 0; k < maxSteps; k++) {
      if (tb >= tb1 || cellTrans < 0.015) break;
      float fp = tb * uPixelAngle;
      gFp = fp;
      gSig = max(uFilm.z, 0.6 * fp);
      gDensK = uFilm.z / gSig;
      float minStep = max(0.0034, 0.55 * fp) * invSqrtQ;

      vec3 p = unwarpHero(ob + dirB * tb, fl, turn);
      float slope = gFormSpeed;
      float sd0 = heroBodySdCore(p, gR, gH, slope);
      if (flex > 1e-4 && sd0 > -0.18 && sd0 < 0.16) {
        float shellBand = smoothstep(-0.18, -0.13, sd0) * (1.0 - smoothstep(0.11, 0.16, sd0));
        sd0 += helfrichDisp(p, flex) * shellBand;
      }
      float sd = sd0 / slope, sdi = (sd0 + gOff) / slope;

      // Compute 4-tap heroBodyGrad AT MOST ONCE per step (shared between slope norm and membrane normal).
      bool needGrad = (uCellX.y > 0.0 || slope > 1.0005) && min(abs(sd), abs(sdi)) < gSig + fp + 0.025;
      vec3 preGrad = vec3(0.0);
      if (needGrad) {
        preGrad = heroBodyGrad(p, gR, gH, flex);
        float gl = clamp(length(preGrad), 0.3, 6.0);
        sd = sd0 / gl; sdi = (sd0 + gOff) / gl;
      }

      float segL = tb - tPrev;
      float env = gSig + 0.5 * fp;
      bool hit0 = false; float frac0 = 0.0; float faces0 = 0.0;
      bool hit1 = false; float frac1 = 0.0; float faces1 = 0.0;
      if (dPrev0 < 900.0 && (min(abs(dPrev0), abs(sd)) < env || dPrev0 * sd < 0.0)) {
        frac0 = slabFrac(dPrev0, sd, gSig, fp); faces0 = slabFaces(dPrev0, sd, gSig, fp);
        hit0 = (frac0 > 1e-4 || faces0 > 1e-4);
      }
      if (dPrev1 < 900.0 && (min(abs(dPrev1), abs(sdi)) < env || dPrev1 * sdi < 0.0)) {
        frac1 = slabFrac(dPrev1, sdi, gSig, fp); faces1 = slabFaces(dPrev1, sdi, gSig, fp);
        hit1 = (frac1 > 1e-4 || faces1 > 1e-4);
      }
      // Composite both outer (0) and inner (1) membranes in front-to-back order if a step spans both.
      if (hit0 || hit1) {
        bool entering = dPrev0 > sd;
        for (int pass = 0; pass < 2; pass++) {
          int fIdx = entering ? pass : (1 - pass);
          bool doHit = fIdx == 0 ? hit0 : hit1;
          if (!doHit) continue;
          float hFrac = fIdx == 0 ? frac0 : frac1;
          float hFaces = fIdx == 0 ? faces0 : faces1;
          float body; vec3 rad, refl;
          heroFilmLook(fIdx, p, flex, preGrad, needGrad, body, rad, refl);
          float a = 1.0 - exp(-body * hFrac * segL * gDensK);
          cellAccum += cellTrans * (a * rad + hFaces * refl);
          cellTrans *= 1.0 - a;
        }
      }

      // Composite pre-rendered Hero Interior once ray enters cytoplasm (after front inner membrane).
      if (!didInterior && sdi < 0.0) {
        didInterior = true;
        cellAccum += cellTrans * intTex.rgb;
        cellTrans *= intTex.a;
      }

      // Translucent outer Polysaccharide Capsule Cloak (when evolved).
      float stepB = 0.18;
      if (uHeroCoat.y > 0.01 && sd > -0.01 && sd < 0.095) {
        float capW = max(0.085 * uHeroCoat.y, 0.014);
        float cap = (1.0 - smoothstep(0.008, capW, sd)) * smoothstep(-0.01, 0.012, sd) * uHeroCoat.y;
        vec3 capCol = mix(vec3(0.74, 0.96, 0.92), vec3(0.28, 0.85, 0.92), uNight);
        float ds = max(segL, minStep);
        float a = 1.0 - exp(-3.2 * cap * inK * ds);
        cellAccum += cellTrans * (a * shadeFine(capCol) + capCol * cap * inK * (0.22 + 0.9 * uNight) * uEmit * ds);
        cellTrans *= 1.0 - a;
      }

      // Periplasm: double-contour optical refraction band + LivingPulse proton gradient glow.
      // At night, baseline cyan fill recedes into delicate dark-field glass unless bioluminescence is evolved.
      if (sd < 0.0 && sdi > 0.0) {
        float peri = smoothstep(0.0, -gSig, sd) * smoothstep(0.0, gSig, sdi);
        float uPeri = clamp(-sd / max(gOff, 1e-4), 0.0, 1.0);
        float bOutArg = (uPeri - 0.22) / 0.16;
        float bInArg = (uPeri - 0.78) / 0.16;
        float bandOut = exp(-(bOutArg * bOutArg));
        float bandIn = exp(-(bInArg * bInArg));
        float doubleBand = bandOut + 0.85 * bandIn;
        float luxP = uHeroCoat.z;
        float pulseMod = 0.90 + 0.24 * uPulse + 0.12 * (uBreath - 0.5);
        float nightP = 1.0 + uNight * (0.50 + 0.30 * uEnvEmit) + luxP * (0.9 + 2.4 * uNight);
        vec3 pCol = mix(uProtonColor, vec3(0.2, 0.98, 0.88), luxP * 0.65);
        vec3 refractCol = mix(pCol, mix(uInnerTint, vec3(0.84, 0.96, 0.93), 0.5), 0.42);
        float ds = max(segL, minStep);
        float sigP = uFilm.w * peri * (0.65 + 0.95 * doubleBand) * mix(1.0, 0.68, nightDarkField) * inK;
        float a = 1.0 - exp(-sigP * ds);
        vec3 emitP = pCol * peri * uCellTurnW.w * (0.20 + 0.12 * doubleBand) * nightP * pulseMod * inK;
        if (uBloomImpulse > 0.005) {
          emitP += mix(pCol, vec3(0.98, 0.90, 0.72), 0.48) * peri * doubleBand * uBloomImpulse * 0.52 * inK;
        }
        vec3 periShade = shadeFine(refractCol) * mix(1.0, 0.42, nightDarkField);
        cellAccum += cellTrans * (a * periShade * (0.85 + 0.42 * doubleBand) + emitP * uEmit * ds);
        cellTrans *= 1.0 - a;
      }

      // Sphere-trace outer & inner membranes — skips hollow interior cleanly in large safe strides!
      float ad0 = abs(sd), ad1 = abs(sdi);
      float r0 = dPrev0 < 900.0 ? abs(sd - dPrev0) / max(segL, 1e-5) : 1.0;
      float r1 = dPrev1 < 900.0 ? abs(sdi - dPrev1) / max(segL, 1e-5) : 1.0;
      stepB = min(stepB, ad0 > env ? (ad0 - env) * 0.80 : min((ad0 + env) / max(r0, 0.18), 0.032));
      stepB = min(stepB, ad1 > env ? (ad1 - env) * 0.80 : min((ad1 + env) / max(r1, 0.18), 0.032));
      stepB = clamp(stepB, minStep, 0.22);

      dPrev0 = sd; dPrev1 = sdi;
      tPrev = tb;
      tb += stepB;
    }

    // Grazing chord safety: if interior had density but ray skimmed just outside sdi < 0, composite it.
    if (!didInterior && intTex.a < 0.999) {
      cellAccum += cellTrans * intTex.rgb;
      cellTrans *= intTex.a;
    }

    float fogF = fogFactor(t0);
    vec3 fogC = uFogColor;
    if (uCellSalt >= 0.0) {
      vec3 sk = mix(uSaltCool, uSaltWarm, uCellSalt);
      cellAccum *= sk;
      fogC *= mix(vec3(1.0), sk, 0.6);
    }
    cellAccum = mix(cellAccum, fogC * (1.0 - cellTrans), fogF);
    gl_FragColor = vec4(cellAccum, cellTrans);
  }
`;

// ---------------------------------------------------------------------------------------------
// SHADER 3: NEIGHBOUR PASS (rods, cocci, dividing daughters, shed wall husks)
// Zero hero organelles, zero dents, zero rafts, zero vesicles — compiles in <0.5 s and renders
// blazingly fast during MicroIntro even with 6–8 simultaneous cells.
// ---------------------------------------------------------------------------------------------
const neighbourFragment = /* glsl */ `
  ${COMMON_UNIFORMS_AND_MATH}
  uniform vec3 uDnaColor;
  uniform vec3 uProtonColor;

  float neighFlex() {
    float wobScale = clamp(uCellTurnW.z / 0.006, 0.0, 2.2);
    float kindK = int(uCellGeom.z + 0.5) == 2 ? 0.22 : 1.0;
    return (1.0 - 0.85 * uCellX.x) * wobScale * kindK;
  }

  float neighWave(vec3 p, float flex) {
    if (flex <= 1e-4) return 0.0;
    float s = uCellFlow.z, t = gT;
    float act = 1.0 + 0.15 * uCellFlow.w;
    float macro = (
      sin(p.z * 2.3 + s * 1.7 + t * 0.94) * cos(p.y * 2.1 - s * 1.1 - t * 0.72) * 0.55 +
      sin(p.x * 2.7 - p.z * 1.6 + s * 2.9 - t * 0.86) * 0.45
    ) * 0.016;
    float meso = (
      sin(p.z * 5.2 - t * 5.1 + p.x * 2.1 + s) * 0.46 +
      sin(p.x * 6.4 + p.y * 5.1 + t * 7.4 - s * 1.9) * 0.32 +
      cos(p.y * 7.3 - p.z * 4.6 - t * 9.2 + s * 0.7) * 0.22
    ) * 0.011 * act;
    return (macro + meso) * flex;
  }

  vec3 neighGrad(vec3 p, float R, float H) {
    const float e = 0.0032;
    const vec2 k = vec2(1.0, -1.0);
    return normalize(
      k.xyy * divideSd(p + k.xyy * e, R, H, uCellX.y) +
      k.yyx * divideSd(p + k.yyx * e, R, H, uCellX.y) +
      k.yxy * divideSd(p + k.yxy * e, R, H, uCellX.y) +
      k.xxx * divideSd(p + k.xxx * e, R, H, uCellX.y) + vec3(1e-6)
    );
  }

  float huskCut(vec3 p, out float lip) {
    lip = 0.0;
    if (p.y <= 0.0) return 0.0;
    float L = gH + 0.62 * gR;
    float hw = 0.5 * gR * uCellX.w * sqrt(max(1.0 - (p.z * p.z) / (L * L), 0.0));
    float d = abs(p.x) - hw;
    float lipArg = max(d, 0.0) / max(0.05, 1.5 * gFp);
    lip = exp(-(lipArg * lipArg)) * smoothstep(0.0, 0.06, hw);
    return clamp(-d / max(gFp, 1e-4) + 0.5, 0.0, 1.0);
  }

  void neighFilmLook(int f, int kind, vec3 p, out float body, out vec3 rad, out vec3 refl) {
    vec3 n = uCellX.y > 0.0 ? neighGrad(p, gR, gH) : normalize(vec3(p.xy, p.z - clamp(p.z, -gH, gH)) + vec3(1e-5, 0.0, 0.0));
    vec3 sp = p * 3.4 + vec3(0.0, gT * 0.11, gT * 0.07) + 0.6 * sin(p.yzx * 4.0 + gT * 0.23);
    float thick = mix(220.0, 560.0, swirlNoise(sp));
    float shine, tintMix, satin = 0.0;
    vec3 tint;

    if (kind == 2) {
      if (f == 0) { body = 2.2; shine = 0.32; tint = uCellTint; tintMix = 1.0; }
      else { body = uFilm.y; shine = uFilmShine.y; tint = uInnerTint; tintMix = 0.24; thick += 50.0; }
    } else if (f == 0 && uCellX.z > 0.5) {
      float wv = smoothstep(0.82, 1.0, abs(sin(atan(p.y, p.x) * 18.0))) * smoothstep(0.7, 1.0, abs(sin(p.z * 22.0)));
      wv *= smoothstep(0.03, 0.012, gFp);
      float lip;
      float keep = uCellX.x * (1.0 - huskCut(p, lip));
      body = uFilm.x * 1.1 * (1.0 + 0.8 * wv + 1.6 * lip) * keep;
      shine = uFilmShine.x * 1.15 * (1.0 + 2.0 * lip) * keep;
      tint = uCellTint;
      tintMix = 0.45 * (1.0 - 0.55 * lip);
      thick = mix(thick, 460.0, 0.6) + 120.0 * wv + 220.0 * lip;
    } else if (f == 0) {
      float wallAmt = uCellX.x;
      body = uFilm.x * (1.0 + 0.8 * wallAmt);
      shine = uFilmShine.x * mix(1.0, 0.58, wallAmt);
      tint = uCellTint;
      tintMix = mix(0.44, 0.68, 0.55 * wallAmt);
      thick = mix(thick, 490.0, 0.55 * wallAmt);
      satin = wallAmt;
      if (uCellX.y > 0.0) {
        float collar = uCellX.y * exp(-p.z * p.z / (0.04 * gR * gR));
        shine *= 1.0 + 1.6 * collar;
        thick += 180.0 * collar;
      }
    } else {
      body = uFilm.y; shine = uFilmShine.y; tint = uInnerTint; tintMix = 0.28; thick += 50.0;
    }

    float c = dot(n, gView);
    float ac = clamp(abs(c), 0.0, 1.0);
    float rim = clamp(1.0 - ac, 1e-4, 1.0);
    vec3 nn = c < 0.0 ? -n : n;
    vec3 rdir = reflect(-gView, nn);

    vec3 irid = mix(vec3(1.0), thinFilm(ac, thick), 0.24);
    irid = mix(vec3(1.0), irid, 0.55 + 0.45 * pow(rim, 1.5));
    vec3 hue = mix(irid, tint, tintMix);
    hue = mix(hue, vec3(dot(hue, vec3(0.3333))) * 0.35 + tint * 0.65, 0.72 * satin);

    float dayL = max(uLight, 0.20 * uNight);
    float side = c > 0.0 ? 1.0 : 0.32;
    float dic = dot(nn, gShear) * (0.24 * (0.35 + 0.65 * pow(rim, 1.2)));
    float backSun = pow(max(dot(-gView, gSun), 1e-4), 2.8);
    vec3 sssWarm = mix(vec3(0.95, 0.86, 0.68), tint * 1.15, 0.22);

    rad = hue * (envSky(rdir) * 0.74 + uSunColor * 0.26 * (0.35 + 0.65 * max(dot(nn, gSun) * 0.5 + 0.5, 0.0))) * dayL;
    rad *= clamp(1.0 + dic * 1.15, 0.72, 1.38);
    rad += sssWarm * (backSun * (0.35 + 0.65 * pow(rim, 1.8)) * 0.68 * dayL);
    rad += mix(tint, vec3(0.88, 0.96, 0.92), 0.42) * pow(rim, 2.5) * (0.20 * dayL);
    rad *= mix(1.0, 0.48 + 0.52 * pow(rim, 1.8), smoothstep(0.25, 0.95, uNight));

    float fres = 0.022 + 0.978 * pow(rim, 4.2);
    refl = envRef(rdir) * hue * (fres * shine * side);
    refl += mix(hue, vec3(0.94, 0.98, 0.96), 0.35) * (max(dic, 0.0) * (0.18 + 0.34 * rim) * dayL * side);
    if (f == 0 && uNight < 0.92) {
      float sunFace = max(dot(nn, gSun), 0.0);
      if (sunFace > 0.02) {
        float caus = envCaustic(p, gT);
        float causGain = caus * pow(max(sunFace, 1e-4), 1.25) * (1.0 - 0.88 * uNight) * dayL * (0.36 + 0.12 * uBreath);
        rad += uSunColor * causGain * 0.36;
        refl += uSunColor * causGain * 0.48 * side;
      }
    }
    if (uNight > 0.02) refl += vec3(0.42, 0.78, 0.92) * (0.34 * pow(rim, 3.0) * uNight * side);

    float ghost = uCellX.z > 0.5 ? 0.0 : uCellX.w;
    if (ghost > 0.0) {
      float k = 1.0 - ghost * ghost;
      body *= k; refl *= k;
      rad = mix(rad, uFogColor * dayL * 1.04, 0.7 * ghost);
      refl = mix(refl, vec3(dot(refl, vec3(0.3333))), 0.7 * ghost);
    }
  }

  void main() {
    if (vUv.x < uCellBounds.x || vUv.x > uCellBounds.z || vUv.y < uCellBounds.y || vUv.y > uCellBounds.w) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      return;
    }

    vec3 ro = uCamPos;
    vec3 rd = normalize(worldPosFromDepth(vUv, 1.0) - ro);
    float depth = texture2D(tDepth, vUv).x;
    float tMax = depth >= 1.0 ? 1e6 : length(worldPosFromDepth(vUv, depth) - ro);
    gT = uTime;

    vec3 oc = ro - uCellSphere.xyz;
    float b = dot(oc, rd);
    float h = b * b - (dot(oc, oc) - uCellSphere.w * uCellSphere.w);
    if (h <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    h = sqrt(h);
    float t0 = max(-b - h, 0.0), t1 = min(-b + h, tMax);
    if (t1 <= t0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

    vec3 ob = (uCellInv * vec4(ro, 1.0)).xyz;
    vec3 db = mat3(uCellInv) * rd;
    float bodyPerWorld = length(db);
    vec3 dirB = db / bodyPerWorld;
    vec4 g = uCellGeom;
    vec4 fl = uCellFlow;
    vec2 turn = uCellTurnW.xy;
    int kind = int(g.z + 0.5);
    gR = g.x; gH = g.y;
    gOff = kind == 2 ? 2.0 * WALL_H + 0.004 : 0.08 * gR / 0.5;

    float L = g.x + g.y;
    float pad = fl.x + 0.35 * max(abs(turn.x), abs(turn.y)) * L * L + 0.1 * fl.w * L + 0.075;
    vec2 iv = capsuleIv(ob, dirB, g.y * (1.0 + 0.1 * fl.w), g.x + pad);
    float tb = max(iv.x, t0 * bodyPerWorld);
    float tb1 = min(iv.y, t1 * bodyPerWorld);
    if (tb1 <= tb) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

    gView = -dirB;
    gUp = normalize(mat3(uCellInv) * vec3(0.0, 1.0, 0.0));
    gSun = normalize(mat3(uCellInv) * uSunDir);
    gShear = normalize(mat3(uCellInv) * uShearDir);

    float flex = neighFlex();
    float inK = pow(max(1.0 - (uCellX.z > 0.5 ? 0.0 : uCellX.w), 1e-4), 2.5);
    float nightDarkField = smoothstep(0.25, 0.95, uNight);
    float ghost = uCellX.z > 0.5 ? 0.0 : uCellX.w;
    vec3 tintC = ghost > 0.0 ? mix(uCellTint, uFogColor * 1.25, ghost) : uCellTint;

    vec3 cellAccum = vec3(0.0);
    float cellTrans = 1.0;
    int maxSteps = int(uStepCap.y * uQuality);
    float dPrev0 = 1e3, dPrev1 = 1e3;
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    tb += 0.002 * jitter;
    float tPrev = tb;
    float invSqrtQ = 1.0 / sqrt(max(uQuality, 0.25));

    for (int k = 0; k < maxSteps; k++) {
      if (tb >= tb1 || cellTrans < 0.015) break;
      float fp = tb * uPixelAngle;
      gFp = fp;
      gSig = max(uFilm.z, 0.6 * fp);
      gDensK = uFilm.z / gSig;
      float minStep = max(0.007, 1.0 * fp) * invSqrtQ;

      vec3 q = ob + dirB * tb;
      vec3 p = q - (flowWarpC(q, fl, turn) - q);
      float sd = uCellX.y > 0.0 ? divideSd(p, gR, gH, uCellX.y) : capsuleSdH(p, gR, gH);
      if (flex > 1e-4 && sd > -0.16 && sd < 0.14) {
        sd += neighWave(p, flex) * smoothstep(-0.16, -0.11, sd) * (1.0 - smoothstep(0.09, 0.14, sd));
      }
      float d0c = kind == 2 ? sd + WALL_H : sd;
      float d1c = uCellX.z > 0.5 ? 1e3 : (sd + gOff);

      float segL = tb - tPrev;
      float sg0 = kind == 2 ? max(WALL_H, gSig) : gSig;
      float env0 = sg0 + 0.5 * fp;
      float env1 = gSig + 0.5 * fp;

      bool hit0 = false; float frac0 = 0.0; float faces0 = 0.0;
      bool hit1 = false; float frac1 = 0.0; float faces1 = 0.0;
      if (dPrev0 < 900.0 && (min(abs(dPrev0), abs(d0c)) < env0 || dPrev0 * d0c < 0.0)) {
        frac0 = slabFrac(dPrev0, d0c, sg0, fp); faces0 = slabFaces(dPrev0, d0c, sg0, fp);
        hit0 = (frac0 > 1e-4 || faces0 > 1e-4);
      }
      if (d1c < 900.0 && dPrev1 < 900.0 && (min(abs(dPrev1), abs(d1c)) < env1 || dPrev1 * d1c < 0.0)) {
        frac1 = slabFrac(dPrev1, d1c, gSig, fp); faces1 = slabFaces(dPrev1, d1c, gSig, fp);
        hit1 = (frac1 > 1e-4 || faces1 > 1e-4);
      }
      // Composite both outer (0) and inner (1) membranes in front-to-back order if a step spans both.
      if (hit0 || hit1) {
        bool entering = dPrev0 > d0c;
        for (int pass = 0; pass < 2; pass++) {
          int fIdx = entering ? pass : (1 - pass);
          bool doHit = fIdx == 0 ? hit0 : hit1;
          if (!doHit) continue;
          float hFrac = fIdx == 0 ? frac0 : frac1;
          float hFaces = fIdx == 0 ? faces0 : faces1;
          float hSg = fIdx == 0 ? sg0 : gSig;
          float body; vec3 rad, refl;
          neighFilmLook(fIdx, kind, p, body, rad, refl);
          float a = 1.0 - exp(-body * hFrac * segL * (hSg > gSig ? 1.0 : gDensK));
          cellAccum += cellTrans * (a * rad + hFaces * refl);
          cellTrans *= 1.0 - a;
        }
      }

      float hint = 1e3;
      float sig = 0.0; vec3 radI = vec3(0.0); vec3 emitI = vec3(0.0);
      if (uCellX.z <= 0.5) {
        // Periplasm
        if (kind != 2 && sd < 0.0 && d1c > 0.0) {
          float peri = smoothstep(0.0, -gSig, sd) * smoothstep(0.0, gSig, d1c);
          float nightP = 1.0 + uNight * (0.55 + 0.35 * uEnvEmit);
          sig = uFilm.w * peri * mix(1.0, 0.72, nightDarkField) * inK;
          radI = shadeFine(mix(uProtonColor, uInnerTint, 0.5)) * mix(1.0, 0.45, nightDarkField);
          emitI = uProtonColor * peri * uCellTurnW.w * 0.22 * nightP * inK;
        }
        // Simple 3D-textured nucleoid
        if (d1c < 0.02) {
          vec3 pn = p; float hn = gH;
          if (uCellX.y > 0.0) {
            float sep = smoothstep(0.05, 0.6, uCellX.y);
            pn.z = mix(p.z, abs(p.z) - 0.5 * (gH + gR), sep);
            hn = mix(gH, max(0.5 * (gH - gR), 0.0), sep);
          }
          vec3 qn = pn / vec3(0.2 * gR / 0.5, 0.2 * gR / 0.5, 0.36 * gR / 0.5 + hn * 0.4);
          float e = dot(qn, qn);
          float far = smoothstep(0.06, 0.15, fp);
          if (e < 1.3 && far < 1.0) {
            const float F = 6.5;
            vec3 w = pn * F + uCellFlow.z * 3.7 + 0.22 * sin(pn.yzx * 4.0 + gT * 0.15);
            float rT = max(0.004, 0.8 * fp);
            float r; vec3 n;
            float cov = thread(w, F, rT * smoothstep(1.3, 1.1, e), 0.94, r, n);
            if (cov > 0.0) {
              vec3 alb = mix(uDnaColor, uCellTint, 0.2 + 0.35 * uCellX.x);
              vec3 col = shade(alb, n) + alb * 0.10;
              if (ghost > 0.0) col = mix(col, dot(col, vec3(0.2126, 0.7152, 0.0722)) * tintC, ghost);
              float sN = 920.0 * cov * (1.0 - far) * (1.0 - 0.45 * uCellX.x) * inK;
              radI = mix(radI, col, sN / max(sig + sN, 1e-6));
              sig += sN;
              emitI += alb * cov * uNight * 0.7 * inK;
            }
            hint = min(hint, max(r - rT, 0.0) * 0.45);
          } else {
            hint = min(hint, (sqrt(e) - 1.14) * 0.22);
          }
        }
      }

      float stepB = hint * 0.82;
      float r0 = dPrev0 < 900.0 ? abs(d0c - dPrev0) / max(segL, 1e-5) : 1.0;
      stepB = min(stepB, abs(d0c) > env0 ? (abs(d0c) - env0) * 0.78 : min((abs(d0c) + env0) / max(r0, 0.18), 0.032));
      if (d1c < 900.0) {
        float r1 = dPrev1 < 900.0 ? abs(d1c - dPrev1) / max(segL, 1e-5) : 1.0;
        stepB = min(stepB, abs(d1c) > env1 ? (abs(d1c) - env1) * 0.78 : min((abs(d1c) + env1) / max(r1, 0.18), 0.032));
      }
      stepB = clamp(stepB, minStep, 0.14);

      vec3 add = emitI * uEmit * stepB;
      float a = 0.0;
      if (sig > 1e-4) {
        a = 1.0 - exp(-sig * stepB);
        add += a * radI;
      }
      cellAccum += cellTrans * add;
      cellTrans *= 1.0 - a;

      dPrev0 = d0c; dPrev1 = d1c;
      tPrev = tb;
      tb += stepB;
    }

    float fogF = fogFactor(t0);
    vec3 fogC = uFogColor;
    if (uCellSalt >= 0.0) {
      vec3 sk = mix(uSaltCool, uSaltWarm, uCellSalt);
      cellAccum *= sk;
      fogC *= mix(vec3(1.0), sk, 0.6);
    }
    cellAccum = mix(cellAccum, fogC * (1.0 - cellTrans), fogF);
    gl_FragColor = vec4(cellAccum, cellTrans);
  }
`;

const compositeShader = {
  uniforms: {
    tScene: { value: null },
    tCells: { value: null },
    uScreenBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
    uHeroLens: { value: new THREE.Vector4(0.5, 0.5, 0, 0) }, // centerU, centerV, radU, radV
    uRes: { value: new THREE.Vector2(1, 1) },
    uQuality: { value: 1.0 },
  },
  vertexShader,
  fragmentShader: /* glsl */ `
    uniform sampler2D tScene;
    uniform sampler2D tCells;
    uniform vec4 uScreenBounds;
    uniform vec4 uHeroLens;
    uniform vec2 uRes;
    uniform float uQuality;
    varying vec2 vUv;
    void main() {
      vec4 sc = texture2D(tScene, vUv);
      if (vUv.x < uScreenBounds.x || vUv.x > uScreenBounds.z || vUv.y < uScreenBounds.y || vUv.y > uScreenBounds.w) {
        gl_FragColor = vec4(sc.rgb, 1.0);
        return;
      }
      vec4 cl = texture2D(tCells, vUv);
      vec3 bg = sc.rgb;
      // Refractive Snell lensing + subtle R/B dispersion along the hero's curved glassy membrane margin.
      // Strictly masked by smoothstep(0.995, 0.72, cl.a): 3 fetches inside uHeroLens, 0 extra FBOs.
      float lensMask = smoothstep(0.995, 0.72, cl.a);
      if (uQuality >= 0.55 && uHeroLens.z > 0.004 && uHeroLens.w > 0.004 && lensMask > 0.001) {
        vec2 rel = (vUv - uHeroLens.xy) / uHeroLens.zw;
        float r2 = dot(rel, rel);
        if (r2 < 1.85) {
          float rr = sqrt(max(r2, 1e-5));
          vec2 dir = rel / rr;
          float rimCurve = smoothstep(0.08, 0.88, rr) * (1.0 - smoothstep(1.06, 1.36, rr));
          float bend = lensMask * rimCurve;
          if (bend > 0.004) {
            vec2 px = 1.0 / max(uRes, vec2(1.0));
            // Converging biological lens (n_cell ~ 1.385 > n_water ~ 1.333): max ~3.5 px bend + ±0.6 px R/B dispersion.
            vec2 refrUv = clamp(vUv - dir * (3.5 * bend) * px, vec2(0.001), vec2(0.999));
            vec2 disp = dir * (0.6 * bend) * px;
            bg = vec3(
              texture2D(tScene, clamp(refrUv + disp, vec2(0.001), vec2(0.999))).r,
              texture2D(tScene, refrUv).g,
              texture2D(tScene, clamp(refrUv - disp, vec2(0.001), vec2(0.999))).b
            );
          }
        }
      }
      gl_FragColor = vec4(bg * cl.a + cl.rgb, 1.0);
    }
  `,
};

// Module-level scratch objects & hoisted helpers (zero per-frame allocations).
const _center = new THREE.Vector3();
const _poleA = new THREE.Vector3();
const _poleB = new THREE.Vector3();
const _viewPos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _sphere = new THREE.Sphere();
const _frustum = new THREE.Frustum();
const _pv = new THREE.Matrix4();
const _a = new THREE.Vector3();
const _U = new THREE.Vector3();
const _V = new THREE.Vector3();
const _Z = new THREE.Vector3(0, 0, 1);
const _Y = new THREE.Vector3(0, 1, 0);
const _warmOrtho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function defaultTcaEnzymes(tca) {
  const A = tca.axis;
  _U.crossVectors(A, Math.abs(A.y) < 0.9 ? _Y : _Z).normalize();
  _V.crossVectors(A, _U);
  return Array.from({ length: TCA_ENZYMES }, (_, k) => {
    const a = 0.5 + (k * (Math.PI * 2 - 1)) / (TCA_ENZYMES - 1);
    const pos = tca.center.clone().addScaledVector(_U, Math.cos(a) * tca.radius).addScaledVector(_V, Math.sin(a) * tca.radius);
    return { pos, radius: 0.013 + 0.005 * ((k * 0.618) % 1) };
  });
}

function defaultGlycolysisEnzymes(c) {
  return Array.from({ length: GLYCOLYSIS_ENZYMES }, (_, k) => {
    const a = k * 0.6 - 2.4;
    const pos = new THREE.Vector3(Math.cos(a) * (0.06 + 0.007 * k), Math.sin(a) * (0.06 + 0.007 * k) * 0.75, (k - 4) * 0.02).add(c);
    return { pos, radius: 0.011 + 0.004 * ((k * 0.618) % 1) };
  });
}

function packCompactLobes(list, count, out, t, seed0, origin) {
  const srcLen = list.length;
  let bound = 0;
  for (let k = 0; k < count; k++) {
    const idx = count > 1 && srcLen > 1 ? Math.round((k * (srcLen - 1)) / (count - 1)) : 0;
    const e = list[Math.min(idx, srcLen - 1)];
    const sk = seed0 + k;
    const cx = e.pos.x + Math.sin(t * 0.5 + sk * 2.1) * 0.004;
    const cy = e.pos.y + Math.sin(t * 0.43 + sk * 1.3) * 0.004;
    const cz = e.pos.z + Math.sin(t * 0.37 + sk * 2.9) * 0.004;
    out[k].set(cx, cy, cz, e.radius * 1.08);
    if (origin) {
      const dist = Math.hypot(cx - origin.x, cy - origin.y, cz - origin.z) + e.radius * 1.4 + 0.015;
      if (dist > bound) bound = dist;
    }
  }
  return bound;
}

function projectSphereBounds(cam, center, radius, tanHalfX, tanHalfY, bounds) {
  _viewPos.copy(center).applyMatrix4(cam.matrixWorldInverse);
  const z = -_viewPos.z;
  const r = radius;
  if (z <= r + (cam.near ?? 0.02) * 2) {
    bounds[0] = 0; bounds[1] = 0; bounds[2] = 1; bounds[3] = 1;
    return;
  }
  const vx = _viewPos.x, vy = _viewPos.y;
  const dXZ = Math.hypot(vx, z);
  const dYZ = Math.hypot(vy, z);
  const halfPi = Math.PI * 0.5 - 1e-4;

  let minU = 0, maxU = 1, minV = 0, maxV = 1;
  if (dXZ > r) {
    const ax = Math.atan2(vx, z), bx = Math.asin(r / dXZ);
    const x0 = ax - bx <= -halfPi ? -1 : Math.tan(ax - bx) / tanHalfX;
    const x1 = ax + bx >= halfPi ? 1 : Math.tan(ax + bx) / tanHalfX;
    minU = THREE.MathUtils.clamp(x0 * 0.5 + 0.5 - 0.012, 0, 1);
    maxU = THREE.MathUtils.clamp(x1 * 0.5 + 0.5 + 0.012, 0, 1);
  }
  if (dYZ > r) {
    const ay = Math.atan2(vy, z), by = Math.asin(r / dYZ);
    const y0 = ay - by <= -halfPi ? -1 : Math.tan(ay - by) / tanHalfY;
    const y1 = ay + by >= halfPi ? 1 : Math.tan(ay + by) / tanHalfY;
    minV = THREE.MathUtils.clamp(y0 * 0.5 + 0.5 - 0.012, 0, 1);
    maxV = THREE.MathUtils.clamp(y1 * 0.5 + 0.5 + 0.012, 0, 1);
  }
  if (minU < bounds[0]) bounds[0] = minU;
  if (minV < bounds[1]) bounds[1] = minV;
  if (maxU > bounds[2]) bounds[2] = maxU;
  if (maxV > bounds[3]) bounds[3] = maxV;
}

const DEFAULT_SHEAR = new THREE.Vector3(0.68, 0.56, 0.47).normalize();
let warnedSun = false;

export class CellPass extends Pass {
  constructor(scene, camera, { resolutionScale = 1 } = {}) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.cells = [];
    this._list = [];
    this._unionBounds = [1, 1, 0, 0];
    this._cellBoundsTmp = [1, 1, 0, 0];
    this._heroLensTmp = [1, 1, 0, 0];
    // Exposed projected hero screen bounds (minU, minV, maxU, maxV) so LensPass DoF keeps hero sharp.
    this.heroBounds = new THREE.Vector4(2, 2, -1, -1);
    this.resolutionScale = resolutionScale;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.interiorTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });

    const C = (h) => new THREE.Color(h);
    const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());

    this.uniforms = {
      tDepth: { value: null },
      tDna: { value: getDnaVolumeTexture() },
      tInterior: { value: this.interiorTarget.texture },
      uProjInv: { value: new THREE.Matrix4() },
      uViewInv: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uTime: clock.uTime,
      uPixelAngle: { value: 0.001 },
      uQuality: { value: 1 },
      uStepCap: { value: new THREE.Vector2(140, 56) },
      uScreenBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
      uCellBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
      uHeroLens: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },
      uCount: { value: 0 },

      // Single active cell uniforms (updated per cell draw call)
      uCellInv: { value: new THREE.Matrix4() },
      uCellSphere: { value: new THREE.Vector4() },
      uCellGeom: { value: new THREE.Vector4() },
      uCellFlow: { value: new THREE.Vector4() },
      uCellTurnW: { value: new THREE.Vector4() },
      uCellTint: { value: new THREE.Color(1, 1, 1) },
      uCellX: { value: new THREE.Vector4() },
      uCellSalt: { value: -1 },
      uSaltWarm: { value: new THREE.Vector3(1.07, 1.03, 0.95) },
      uSaltCool: { value: new THREE.Vector3(0.95, 0.98, 1.03) },

      // Hero uniforms
      uHeroX: { value: new THREE.Vector4(0, 0, 0, 0.16) },
      uSqueezeN: { value: new THREE.Vector3(0, 1, 0) },
      uHeroForm: { value: new THREE.Vector4(1, 1, 1, 0) },
      uHeroCoat: { value: new THREE.Vector4(0, 0, 0, 0) },
      uHeroHit: { value: new THREE.Vector4(0, 0, 1, 0) },
      uDentC: { value: v4(MAX_DENTS) },
      uDentN: { value: v4(MAX_DENTS) },
      uDentP: { value: new THREE.Vector2(0, 0) },
      uDentB: { value: v4(MAX_DENTS) },
      uDentCount: { value: 0 },
      uNucleoid: { value: new THREE.Vector4(0, 0, 0, 1) },
      uPlasmid: { value: new THREE.Vector4(0, 0, 0, 0.08) },
      uGranule: { value: v4(MAX_GRANULES) },
      uGranuleCount: { value: 0 },
      uTca: { value: new THREE.Vector4(0, 0, -0.5, 0.1) },
      uTcaAxis: { value: new THREE.Vector4(0, 0, 1, 0.5) },
      uTcaStream: { value: 1 },
      uTcaLobes: { value: v4(TCA_LOBES) },
      uTcaCount: { value: TCA_LOBES },
      uGlyco: { value: new THREE.Vector4(0, 0, 0.45, 0.5) },
      uGlycoBound: { value: 0 },
      uGlycoLobes: { value: v4(GLYCO_LOBES) },
      uGlycoCount: { value: GLYCO_LOBES },
      uMetaAct: { value: 0.5 },
      uReceptor: { value: new THREE.Vector4(0, 0, 1, 0.2) },
      uReceptorR: { value: 0.14 },
      uRaft: { value: v4(MAX_RAFTS) },
      uRaftN: { value: Array.from({ length: MAX_RAFTS }, () => new THREE.Vector3(0, 0, 1)) },
      uRaftCount: { value: 0 },
      uVesicle: { value: v4(MAX_VESICLES) },
      uVesicleState: { value: v4(MAX_VESICLES) },
      uVesCount: { value: 0 },

      // Environment, LivingPulse & palette uniforms
      uSunDir: { value: new THREE.Vector3(0.42, 0.86, 0.44).normalize() },
      uSunColor: { value: C(0xffe9b8) },
      uShearDir: envUniforms.uShearDir ?? { value: DEFAULT_SHEAR },
      uLight: envUniforms.uLight,
      uNight: envUniforms.uNight,
      uEmit: { value: 1.0 },
      uEnvEmit: envUniforms.uEmit,
      uBreath: envUniforms.uBreath ?? { value: 0.5 },
      uPulse: envUniforms.uPulse ?? { value: 0.0 },
      uBloomImpulse: envUniforms.uBloomImpulse ?? { value: 0.0 },
      uSky: { value: C(0xdcf5ee) },
      uDeep: { value: C(0x184b52) },
      uFogColor: { value: C(0x3b7d80) },
      uFogDensity: { value: 0.03 },
      uWindow: { value: new THREE.Vector4(0.9865, 0.9845, 0, 0) },
      uSunLook: { value: new THREE.Vector2(900, 1.8) },
      uFilm: { value: new THREE.Vector4(2.35, 1.85, 0.0065, 0.42) },
      uFilmShine: { value: new THREE.Vector2(0.75, 0.45) },
      uInnerTint: { value: C(0x4ba89b) },
      uDnaColor: { value: C(0xd99b38) },
      uPlasmidColor: { value: C(0xd96882) },
      uGlycogenColor: { value: C(0xe6c873) },
      uPolyPColor: { value: C(0x7a62bd) },
      uTcaColor: { value: C(0xc93c78) },
      uGlycoColor: { value: C(0xe3a234) },
      uReceptorColor: { value: C(0x32a8c2) },
      uProtonColor: { value: C(0x24b4cf) },
      uVesicleColor: { value: C(0xde8eb2) },
    };

    // Front-to-back exact volume compositing hardware blend:
    //   rgb = dst.rgb + dst.a * src.rgb   (DstAlpha * src + One * dst)
    //   a   = dst.a * src.a               (DstAlpha * src.a + Zero * dst.a)
    const frontToBackBlend = {
      transparent: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.DstAlphaFactor,
      blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation,
      blendSrcAlpha: THREE.DstAlphaFactor,
      blendDstAlpha: THREE.ZeroFactor,
      depthTest: false,
      depthWrite: false,
    };

    this.heroInteriorQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader: heroInteriorFragment,
      defines: { CELL_DEBUG: 0 },
      depthTest: false,
      depthWrite: false,
    }));
    this.heroEnvelopeQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader: heroEnvelopeFragment,
      defines: { CELL_DEBUG: 0 },
      ...frontToBackBlend,
    }));
    this.neighbourQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader: neighbourFragment,
      defines: { CELL_DEBUG: 0 },
      ...frontToBackBlend,
    }));
    // Compatibility alias for callers inspecting cellPass.quad
    this.quad = this.heroEnvelopeQuad;

    const compUniforms = THREE.UniformsUtils.clone(compositeShader.uniforms);
    compUniforms.uScreenBounds = this.uniforms.uScreenBounds;
    compUniforms.uHeroLens = this.uniforms.uHeroLens;
    compUniforms.uQuality = envUniforms.uQuality;
    this.composite = new FullScreenQuad(new THREE.ShaderMaterial({
      ...compositeShader,
      uniforms: compUniforms,
      depthTest: false,
      depthWrite: false,
    }));
    this._enz = new WeakMap();
  }

  get quality() {
    return this.uniforms.uQuality.value;
  }

  setSaltTints(warm, cool) {
    if (warm) this.uniforms.uSaltWarm.value.set(...warm);
    if (cool) this.uniforms.uSaltCool.value.set(...cool);
  }

  set quality(q) {
    this.uniforms.uQuality.value = THREE.MathUtils.clamp(q, 0.35, 1);
  }

  get debug() {
    return this._debug ?? null;
  }
  set debug(mode) {
    this._debug = mode;
    const d = mode === 'exhaust' ? 1 : mode === 'steps' ? 2 : 0;
    for (const q of [this.heroInteriorQuad, this.heroEnvelopeQuad, this.neighbourQuad]) {
      const m = q.material;
      if (m.defines.CELL_DEBUG !== d) {
        m.defines.CELL_DEBUG = d;
        m.needsUpdate = true;
      }
    }
  }

  add(cell) {
    this.cells.push(cell);
    return cell;
  }

  remove(cell) {
    this.cells = this.cells.filter((c) => c !== cell);
  }

  setSize(w, h) {
    const rw = Math.max(1, Math.round(w * this.resolutionScale));
    const rh = Math.max(1, Math.round(h * this.resolutionScale));
    this.target.setSize(rw, rh);
    this.interiorTarget.setSize(rw, rh);
    this.composite.material.uniforms.uRes.value.set(Math.max(1, w), Math.max(1, h));
  }

  // Non-blocking time-sliced shader warmup steps (uses renderer.compile() on linear RT without
  // flushing the GPU pipeline, so KHR_parallel_shader_compile builds all 3 shaders in parallel).
  warmUpSteps(renderer) {
    const mats = [
      this.heroInteriorQuad.material,
      this.heroEnvelopeQuad.material,
      this.neighbourQuad.material,
      this.composite.material,
    ];
    return mats.map((mat) => () => {
      const prev = renderer.getRenderTarget();
      const rt = this.target.width > 1 ? this.target : new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
      const sc = new THREE.Scene();
      const geo = new THREE.PlaneGeometry(2, 2);
      geo.deleteAttribute('normal');
      sc.add(new THREE.Mesh(geo, mat));
      if (prev !== rt) renderer.setRenderTarget(rt);
      try {
        renderer.compile(sc, _warmOrtho);
      } finally {
        if (prev !== rt) renderer.setRenderTarget(prev);
        if (rt !== this.target) rt.dispose();
        geo.dispose();
      }
    });
  }

  setEnvironment({ sunDir, sunColor, sky, deep, fogColor, fogDensity, window, sun } = {}) {
    const u = this.uniforms;
    if (sunDir) u.uSunDir.value.copy(sunDir).normalize();
    if (sunColor !== undefined) {
      u.uSunColor.value.set(sunColor);
      const c = u.uSunColor.value;
      if (Math.max(c.r, c.g, c.b) > 3) {
        if (!warnedSun) {
          warnedSun = true;
          console.warn('CellPass.setEnvironment: sunColor', c.toArray().map((x) => +x.toFixed(2)), 'is far brighter than the sky; clamped to a warm white.');
        }
        c.set(0xfff3dc).multiplyScalar(1.15);
      }
    }
    if (sky !== undefined) u.uSky.value.set(sky);
    if (deep !== undefined) u.uDeep.value.set(deep);
    if (fogColor !== undefined) u.uFogColor.value.set(fogColor);
    if (fogDensity !== undefined) u.uFogDensity.value = fogDensity;
    if (window) u.uWindow.value.set(window.cosIn, window.cosOut, window.gain, 0);
    if (sun) u.uSunLook.value.set(Math.min(sun.power ?? 1400, 4000), Math.min(sun.gain ?? 4, 4));
  }

  setColors(colors) {
    for (const [k, v] of Object.entries(colors)) {
      const name = `u${k[0].toUpperCase()}${k.slice(1)}Color`;
      if (this.uniforms[name]) this.uniforms[name].value.set(v);
    }
  }

  pick() {
    const cam = this.camera;
    _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_pv);
    const fog = this.uniforms.uFogDensity.value;
    const list = this._list;
    list.length = 0;
    for (let idx = 0; idx < this.cells.length; idx++) {
      const cell = this.cells[idx];
      if (cell.visible === false || (!cell.husk && (cell.ghost ?? 0) >= 1) || (cell.husk && !(cell.wall > 0))) continue;
      cell.body.updateWorldMatrix(true, false);
      _center.setFromMatrixPosition(cell.body.matrixWorld);
      _scale.setFromMatrixScale(cell.body.matrixWorld);
      const scale = Math.max(_scale.x, _scale.y, _scale.z);
      const formMul = cell.kind === CELL_KIND.hero && cell.shape?.uForm ? Math.max(cell.shape.uForm.value.x, cell.shape.uForm.value.y, cell.shape.uForm.value.z, 1) : 1;
      _sphere.set(_center, (cell.R + cell.H + 0.5) * formMul * scale);
      if (!_frustum.intersectsSphere(_sphere)) continue;
      const dist = _center.distanceTo(cam.position);
      const fd = fog * Math.max(dist - _sphere.radius, 0);
      if (1 - Math.exp(-fd * fd) > 0.985) continue;
      cell._passDist = dist;
      list.push(cell);
    }
    // Sort strictly front-to-back for exact hardware DstAlpha/One volume compositing.
    list.sort((a, b) => a._passDist - b._passDist);
    if (list.length > MAX_CELLS) {
      // Always keep hero even if more than MAX_CELLS are closer.
      let heroIdx = -1;
      for (let i = MAX_CELLS; i < list.length; i++) {
        if (list[i].kind === CELL_KIND.hero) { heroIdx = i; break; }
      }
      if (heroIdx >= 0) list[MAX_CELLS - 1] = list[heroIdx];
      list.length = MAX_CELLS;
    }
    return list;
  }

  updateUniforms() {
    const u = this.uniforms;
    const cam = this.camera;
    cam.updateMatrixWorld();
    u.uProjInv.value.copy(cam.projectionMatrixInverse);
    u.uViewInv.value.copy(cam.matrixWorld);
    u.uCamPos.value.setFromMatrixPosition(cam.matrixWorld);
    const tanHalfY = Math.tan(THREE.MathUtils.degToRad(cam.fov ?? 40) * 0.5) / (cam.zoom ?? 1);
    const tanHalfX = tanHalfY * (cam.aspect || 1);
    u.uPixelAngle.value = (2 * tanHalfY) / Math.max(1, this.target.height);

    const order = this.pick();
    const union = this._unionBounds;
    union[0] = 1; union[1] = 1; union[2] = 0; union[3] = 0;
    let foundHero = false;

    for (let idx = 0; idx < order.length; idx++) {
      const cell = order[idx];
      const body = cell.body;
      _scale.setFromMatrixScale(body.matrixWorld);
      const scale = Math.max(_scale.x, _scale.y, _scale.z);
      _center.setFromMatrixPosition(body.matrixWorld);
      const sh = cell.shape;
      const isHero = cell.kind === CELL_KIND.hero;
      const formV = isHero ? (cell.volume?.form ?? sh.uForm?.value) : null;
      const formExpand = formV ? Math.max(formV.x, formV.y, formV.z, 1) + 0.16 * (formV.w ?? 0) : 1;
      const cloakPad = isHero && cell.volume?.coat ? 0.12 * (cell.volume.coat.y ?? 0) : 0;
      const reach = ((cell.R + cell.H + 0.32 + sh.uFlowAmp.value + 0.35 * sh.uTurn.value.length() * (cell.R + cell.H) ** 2) * formExpand + cloakPad) * scale;
      cell._passScale = scale;
      cell._passReach = reach;
      if (!cell._passCenter) cell._passCenter = new THREE.Vector3();
      cell._passCenter.copy(_center);
      if (!cell._passBounds) cell._passBounds = [1, 1, 0, 0];
      const cb = cell._passBounds;
      cb[0] = 1; cb[1] = 1; cb[2] = 0; cb[3] = 0;
      projectSphereBounds(cam, _center, reach, tanHalfX, tanHalfY, cb);
      if (cb[0] < union[0]) union[0] = cb[0];
      if (cb[1] < union[1]) union[1] = cb[1];
      if (cb[2] > union[2]) union[2] = cb[2];
      if (cb[3] > union[3]) union[3] = cb[3];

      // Project aspect-accurate hero capsule ellipse (poles ±H with radius R) for Snell lensing & DoF mask.
      if (isHero && !foundHero) {
        foundHero = true;
        const hl = this._heroLensTmp;
        hl[0] = 1; hl[1] = 1; hl[2] = 0; hl[3] = 0;
        const hz = cell.H * (formV ? formV.z : 1);
        const radW = cell.R * (formV ? Math.max(formV.x, formV.y) : 1) * scale;
        _poleA.set(0, 0, -hz).applyMatrix4(body.matrixWorld);
        _poleB.set(0, 0, hz).applyMatrix4(body.matrixWorld);
        projectSphereBounds(cam, _poleA, radW, tanHalfX, tanHalfY, hl);
        projectSphereBounds(cam, _poleB, radW, tanHalfX, tanHalfY, hl);
        const radU = Math.max(0.008, (hl[2] - hl[0]) * 0.5);
        const radV = Math.max(0.008, (hl[3] - hl[1]) * 0.5);
        u.uHeroLens.value.set((hl[0] + hl[2]) * 0.5, (hl[1] + hl[3]) * 0.5, radU, radV);
        this.heroBounds.set(cb[0], cb[1], cb[2], cb[3]);
      }
    }

    if (!foundHero) {
      u.uHeroLens.value.set(0.5, 0.5, 0, 0);
      this.heroBounds.set(2, 2, -1, -1);
    }

    u.uCount.value = order.length;
    if (order.length === 0 || union[2] <= union[0] || union[3] <= union[1]) {
      u.uScreenBounds.value.set(2, 2, -1, -1);
    } else {
      u.uScreenBounds.value.set(union[0], union[1], union[2], union[3]);
    }
    return order;
  }

  _bindCellUniforms(cell, isHero) {
    const u = this.uniforms;
    const sh = cell.shape;
    u.uCellInv.value.copy(cell.body.matrixWorld).invert();
    u.uCellSphere.value.set(cell._passCenter.x, cell._passCenter.y, cell._passCenter.z, cell._passReach);
    u.uCellGeom.value.set(cell.R, cell.H, cell.kind, cell._passScale);
    u.uCellFlow.value.set(sh.uFlowAmp.value, sh.uFlowSpeed.value, sh.uSeed.value, sh.uThrust.value);
    u.uCellTurnW.value.set(sh.uTurn.value.x, sh.uTurn.value.y, sh.uWobble.value, cell.volume?.protonGlow ?? 0.3);
    u.uCellTint.value.copy(cell.tint);
    const husk = cell.husk ? 1 : 0;
    u.uCellX.value.set(cell.wall ?? (cell.kind === CELL_KIND.rod ? 1 : 0), cell.pinch ?? 0, husk, husk ? (cell.split ?? 0) : (cell.ghost ?? 0));
    u.uCellSalt.value = cell.salt ?? -1;
    const cb = cell._passBounds;
    u.uCellBounds.value.set(cb[0], cb[1], cb[2], cb[3]);

    if (isHero) {
      const sq = cell.squeeze;
      u.uHeroX.value.set(cell.mute ?? 0, sq?.depth ?? 0, sq?.offset ?? 0, sq?.width ?? 0.16);
      if (sq?.normal) u.uSqueezeN.value.copy(sq.normal);
      let activeDents = 0;
      for (let k = 0; k < MAX_DENTS; k++) {
        u.uDentC.value[k].copy(sh.uDentC.value[k]);
        u.uDentN.value[k].copy(sh.uDentN.value[k]);
        u.uDentB.value[k].copy(sh.uDentB.value[k]);
        if (sh.uDentN.value[k].w > 0) activeDents = k + 1;
      }
      u.uDentCount.value = activeDents;
      u.uDentP.value.set(sh.uDentP.value[0] ?? 0, sh.uDentP.value[1] ?? 0);

      const formV = cell.volume?.form ?? sh.uForm?.value;
      if (formV) u.uHeroForm.value.copy(formV);
      else u.uHeroForm.value.set(1, 1, 1, 0);

      const v = cell.volume;
      if (v?.coat) u.uHeroCoat.value.copy(v.coat);
      else u.uHeroCoat.value.set(cell.wall ?? 0, 0, 0, 0);

      if (v?.hit) u.uHeroHit.value.copy(v.hit);
      else u.uHeroHit.value.set(0, 0, 1, 0);

      if (v) this.heroUniforms(v);
    }
  }

  heroUniforms(v) {
    const u = this.uniforms;
    const t = u.uTime.value;
    u.uNucleoid.value.set(v.nucleoid.x, v.nucleoid.y, v.nucleoid.z, v.nucleoidScale ?? 1);
    u.uPlasmid.value.set(v.plasmid.x, v.plasmid.y, v.plasmid.z, v.plasmidRadius ?? 0.07);

    const gs = v.granules ?? [];
    const gCount = Math.min(gs.length, MAX_GRANULES);
    u.uGranuleCount.value = gCount;
    for (let k = 0; k < gCount; k++) {
      const gr = gs[k];
      const signedR = gr.kind === 'polyphosphate' ? -Math.abs(gr.radius) : Math.abs(gr.radius);
      u.uGranule.value[k].set(gr.pos.x, gr.pos.y, gr.pos.z, signedR);
    }

    const tca = v.tca;
    const tcaAct = tca.activity ?? 0.5;
    u.uTca.value.set(tca.center.x, tca.center.y, tca.center.z, tca.radius);
    u.uTcaAxis.value.set(tca.axis.x, tca.axis.y, tca.axis.z, tcaAct);
    u.uTcaStream.value = THREE.MathUtils.clamp(tca.stream ?? 1, 0, 1);
    let te = tca.enzymes;
    if (!te) {
      te = this._enz.get(tca) ?? defaultTcaEnzymes(tca);
      this._enz.set(tca, te);
    }
    packCompactLobes(te, TCA_LOBES, u.uTcaLobes.value, t, 0, null);
    u.uTcaCount.value = TCA_LOBES;

    let ge = v.glycolysisEnzymes;
    if (!ge) {
      ge = this._enz.get(v) ?? defaultGlycolysisEnzymes(v.glycolysis);
      this._enz.set(v, ge);
    }
    const glyAct = v.glycolysisActivity ?? 0.5;
    const bound = packCompactLobes(ge, GLYCO_LOBES, u.uGlycoLobes.value, t, 7, v.glycolysis);
    u.uGlyco.value.set(v.glycolysis.x, v.glycolysis.y, v.glycolysis.z, glyAct);
    u.uGlycoBound.value = bound;
    u.uGlycoCount.value = GLYCO_LOBES;
    u.uMetaAct.value = THREE.MathUtils.clamp(0.5 * (tcaAct + glyAct), 0, 1.5);

    const glow = (v.receptorGlow ?? 0.2) + (v.receptorFlash ?? 0);
    if (v.receptorDir) _a.copy(v.receptorDir).normalize();
    else _a.set(0, 0, 1);
    u.uReceptor.value.set(_a.x, _a.y, _a.z, glow);
    u.uReceptorR.value = v.receptorRadius ?? (v.receptorDir ? 0.14 : Math.max(0.08, (1 - Math.min(v.receptorZ ?? 0.78, 0.99)) * 0.65));

    const rafts = v.rafts ?? [];
    const rCount = Math.min(rafts.length, MAX_RAFTS);
    u.uRaftCount.value = rCount;
    for (let k = 0; k < rCount; k++) {
      const r = rafts[k];
      u.uRaft.value[k].set(r.pos.x, r.pos.y, r.pos.z, r.radius);
      u.uRaftN.value[k].copy(r.normal);
    }
    let activeVes = 0;
    for (let k = 0; k < MAX_VESICLES; k++) {
      const ves = v.vesicles?.[k];
      if (ves && ves.radius > 0) {
        u.uVesicle.value[k].set(ves.pos.x, ves.pos.y, ves.pos.z, ves.radius);
        u.uVesicleState.value[k].set(ves.glow ?? 0, ves.membrane ?? 1, ves.kind === 'protein' ? 1 : 0, 0);
        activeVes = k + 1;
      } else {
        u.uVesicle.value[k].set(0, 0, 0, 0);
      }
    }
    u.uVesCount.value = activeVes;
  }

  _setScissorForBounds(renderer, b, tw, th, dpr) {
    const sx = Math.max(0, Math.floor(b[0] * tw) - 4);
    const sy = Math.max(0, Math.floor(b[1] * th) - 4);
    const ex = Math.min(tw, Math.ceil(b[2] * tw) + 4);
    const ey = Math.min(th, Math.ceil(b[3] * th) + 4);
    const sw = Math.max(0, ex - sx);
    const sh = Math.max(0, ey - sy);
    if (sw <= 0 || sh <= 0) return false;
    renderer.setScissorTest(true);
    renderer.setScissor(sx / dpr, sy / dpr, sw / dpr, sh / dpr);
    return true;
  }

  render(renderer, writeBuffer, readBuffer) {
    const order = this.updateUniforms();
    const u = this.uniforms;
    u.tDepth.value = readBuffer.depthTexture;
    const sb = u.uScreenBounds.value;

    if (order.length > 0 && sb.z > sb.x && sb.w > sb.y) {
      const tw = this.target.width, th = this.target.height;
      const dpr = renderer.getPixelRatio() || 1;
      const prevAutoClear = renderer.autoClear;
      renderer.autoClear = false;

      // Clear cell composite buffer once inside union bounds (0, 0, 0, 1 = transparent water).
      renderer.setRenderTarget(this.target);
      renderer.setScissorTest(false);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();

      let heroDrawn = false;
      for (let idx = 0; idx < order.length; idx++) {
        const cell = order[idx];
        const cb = cell._passBounds;
        if (!cb || cb[2] <= cb[0] || cb[3] <= cb[1]) continue;
        const isHero = cell.kind === CELL_KIND.hero && !heroDrawn;

        this._bindCellUniforms(cell, isHero);

        if (isHero) {
          heroDrawn = true;
          // Pass 1: Hero Interior (cytosol + all organelles + vesicles) into isolated interiorTarget.
          renderer.setRenderTarget(this.interiorTarget);
          if (this._setScissorForBounds(renderer, cb, tw, th, dpr)) {
            renderer.setClearColor(0x000000, 1);
            renderer.clear();
            this.heroInteriorQuad.render(renderer);
          }
          // Pass 2: Hero Envelope (membranes, Helfrich waves, periplasm, dents + composites tInterior).
          u.tInterior.value = this.interiorTarget.texture;
          renderer.setRenderTarget(this.target);
          if (this._setScissorForBounds(renderer, cb, tw, th, dpr)) {
            this.heroEnvelopeQuad.render(renderer);
          }
        } else {
          renderer.setRenderTarget(this.target);
          if (this._setScissorForBounds(renderer, cb, tw, th, dpr)) {
            this.neighbourQuad.render(renderer);
          }
        }
      }

      renderer.setScissorTest(false);
      renderer.autoClear = prevAutoClear;
    }

    const cm = this.composite.material.uniforms;
    cm.tScene.value = readBuffer.texture;
    cm.tCells.value = this.target.texture;
    cm.uRes.value.set(Math.max(1, readBuffer.width), Math.max(1, readBuffer.height));
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.composite.render(renderer);
  }

  dispose() {
    this.target.dispose();
    this.interiorTarget.dispose();
    this.heroInteriorQuad.dispose();
    this.heroEnvelopeQuad.dispose();
    this.neighbourQuad.dispose();
    this.composite.dispose();
  }
}
