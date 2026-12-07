import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { clock, MAX_DENTS, DENT_RIM, DENT_SHUT } from './materials.js';
import { envUniforms } from './env-state.js';

// The cell renderer. Every cell is drawn as one continuous volume of living matter, raymarched in
// a single pass after the rest of the scene: its membranes are thin films in that volume, and its
// large structures (3D-textured nucleoid DNA, plasmid, granules, compact TCA & glycolysis ribbons,
// receptor patch, periplasmic proton glow, endocytic vesicles) live in the same medium.
//
// Extreme low-budget GPU optimizations:
//   - Fragment uniforms kept safely below 195 vec4s (WebGL2 floor is 224).
//   - 48³ pre-baked Data3DTexture replaces 2× analytical gnoised() (16 hash33/step) with 1 texel fetch.
//   - Tight screen-space bounding-sphere projection + WebGL scissor + early-out skips 60–85% empty pixels.
//   - Tightened step budgets (140 hero / 56 neighbour * uQuality) & raised empty-space stride (0.14 µm).
//   - Compact TCA (6 lobes) & Glycolysis (8 lobes + analytical ribbon) cut ~75 vec4s and ~90% interior ALU.
//   - Zero per-frame JS allocations/closures in updateUniforms() and heroUniforms().
//   - Live Evolution (uHeroForm, uHeroCoat), Combat (uHeroHit), and 1:1 Day/Night bioluminescence hooks.

export const MAX_CELLS = 8; // hero + nearest close interactive/intro cells (Tier-2 instanced shells handle ecosystem)
const MAX_GRANULES = 6;
const MAX_VESICLES = 2;
export const MAX_RAFTS = 8; // membrane patches where the hero's complexes gather
export const TCA_ENZYMES = 7; // logical count for default layout compatibility
export const GLYCOLYSIS_ENZYMES = 9; // logical count for default layout compatibility
const TCA_LOBES = 6; // compact cluster lobes uploaded to GPU
const GLYCO_LOBES = 8; // compact cluster lobes & spline vertices uploaded to GPU

export const CELL_KIND = { hero: 0, rod: 1, coccus: 2 };

// ---------------------------------------------------------------------------------------------
// Pre-baked 48³ periodic gradient-noise Data3DTexture for hero & neighbour nucleoid DNA.
// Stores two independent normalized periodic distance fields (da, db) + gradient cosine c = dot(na, nb)
// + distance hint so thread() evaluates in 1 hardware-filtered 3D texel fetch per empty step (~10–20× faster).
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
        // Field A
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

        // Field B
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

const fragmentShader = /* glsl */ `
  precision highp float;
  #define MAXC ${MAX_CELLS}
  #define MAXG ${MAX_GRANULES}
  #define MAXV ${MAX_VESICLES}
  #define MAXD ${MAX_DENTS}
  #define MAXR ${MAX_RAFTS}
  #define NTCA_L ${TCA_LOBES}
  #define NGLY_L ${GLYCO_LOBES}
  #define NF 6              // film slots: cell outer/wall, cell inner, and two per vesicle
  #define WALL_H 0.028      // half the thickness of a coccus's wall (µm)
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
  uniform float uPixelAngle;    // radians per pixel (vertical)
  uniform float uQuality;       // 0.35..1.0
  uniform vec2 uStepCap;        // most steps per pixel: hero, neighbours
  uniform vec4 uScreenBounds;   // tight projected UV union rect: minU, minV, maxU, maxV

  uniform int uCount;
  uniform mat4 uInv[MAXC];      // world -> reference body space
  uniform vec4 uSphere[MAXC];   // world bounding sphere: centre, radius
  uniform vec4 uGeom[MAXC];     // R, H (core half-length), kind, scale (world units per body unit)
  uniform vec4 uFlow[MAXC];     // amp, speed, seed, thrust
  uniform vec4 uTurnW[MAXC];    // turn.x, turn.y, wobble, proton glow (0..1)
  uniform vec3 uTint[MAXC];
  uniform vec4 uCellX[MAXC];    // wall, pinch (division), husk, split (husks) or ghost (others)
  uniform vec4 uCellS0, uCellS1;// packed salt factor for cells 0..3 and 4..7 (< 0 = none)
  uniform vec4 uHeroX;          // interior mute, squeeze depth (µm), squeeze plane offset, squeeze width
  uniform vec3 uSqueezeN;       // the squeeze plane's normal (hero body space)
  uniform vec3 uSaltWarm, uSaltCool;

  // Evolution & combat hero uniforms
  uniform vec4 uHeroForm;       // scaleX, scaleY, scaleZ, tendrilWave
  uniform vec4 uHeroCoat;       // wallAmt, capsuleAmt, biolumAmt, pigmentTint (-1 purple .. +1 amber)
  uniform vec4 uHeroHit;        // hitDir.xyz (body space), hitAmp (0..0.45)

  // Hero cell detail (cell 0 when uHero == 1), all in reference body space.
  uniform int uHero;
  uniform vec4 uDentC[MAXD];       // pocket: point on the surface, footprint
  uniform vec4 uDentN[MAXD];       // outward normal, floor depth (0 = off)
  uniform vec2 uDentP;             // pinch for dent 0, dent 1
  uniform vec4 uDentB[MAXD];       // the cup's sphere: centre, radius (materials.js setDent)
  uniform vec4 uNucleoid;          // centre, size scale
  uniform vec4 uPlasmid;           // centre, ring radius
  uniform vec4 uGranule[MAXG];     // centre, signed radius (>0 glycogen, <0 polyphosphate)
  uniform int uGranuleCount;
  uniform vec4 uTca;               // loop centre, radius
  uniform vec4 uTcaAxis;           // axis, activity
  uniform float uTcaStream;        // how much of the loop's own stream of beads is drawn (0..1)
  uniform vec4 uTcaLobes[NTCA_L];  // 6 compact TCA enzyme cluster lobes (xyz, radius)
  uniform vec4 uGlyco;             // centre, activity
  uniform float uGlycoBound;       // radius round the centre holding the chain
  uniform vec4 uGlycoLobes[NGLY_L];// 8 compact glycolysis enzyme lobes (also define glowing spline)
  uniform vec4 uReceptor;          // patch direction from the front pole's centre, glow
  uniform float uReceptorR;        // patch radius (µm along the membrane)
  uniform vec4 uRaft[MAXR];        // membrane patch centre, radius
  uniform vec3 uRaftN[MAXR];       // its outward normal
  uniform int uRaftCount;
  uniform vec4 uVesicle[MAXV];     // centre, radius (0 = none)
  uniform vec4 uVesicleState[MAXV];// digestion glow, membrane presence, kind (0 glycogen, 1 protein), -

  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uShearDir;  // Nomarski DIC optical shear axis (envUniforms.uShearDir)
  uniform float uLight;    // live Day/Night brightness (envUniforms.uLight)
  uniform float uNight;    // live Night factor 0..1 (envUniforms.uNight)
  uniform float uEmit;     // base CellPass self-glow multiplier
  uniform float uEnvEmit;  // live Day/Night biolum boost (envUniforms.uEmit)
  uniform vec3 uSky;
  uniform vec3 uDeep;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec4 uWindow;    // sky bright window: cosIn, cosOut, gain
  uniform vec2 uSunLook;   // sun glint in films: power, gain
  uniform vec4 uFilm;      // outer membrane body, inner membrane body, film half-width (µm), periplasm body
  uniform vec2 uFilmShine; // outer and inner reflection strength
  uniform vec3 uInnerTint;
  uniform vec3 uDnaColor, uPlasmidColor, uGlycogenColor, uPolyPColor, uTcaColor, uGlycoColor, uReceptorColor, uProtonColor, uVesicleColor;

  varying vec2 vUv;

  // Per-cell, per-step state shared by the field functions.
  vec3 gUp, gSun, gView, gShear;
  float gFp, gSig, gDensK, gEdge, gT;
  float gR, gH, gOff;
  float gSeed, gThrust, gMetaAct;
  int gKind;
  float gFd[NF];
  vec4 gX;
  vec3 gTintC;
  float gInK, gDesat;
  float gFormSpeed;
  bool gHeroDeformed;

  // ---------------------------------------------------------------- noise (lightweight value noise for films)
  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
  }

  float getCellSalt(int idx) {
    if (idx == 0) return uCellS0.x;
    if (idx == 1) return uCellS0.y;
    if (idx == 2) return uCellS0.z;
    if (idx == 3) return uCellS0.w;
    if (idx == 4) return uCellS1.x;
    if (idx == 5) return uCellS1.y;
    if (idx == 6) return uCellS1.z;
    return uCellS1.w;
  }

  // ---------------------------------------------------------------- the flow warp (twin of flowPoint in materials.js)
  float capsuleSdH(vec3 p, float R, float H) {
    vec3 q = vec3(p.xy, max(abs(p.z) - H, 0.0));
    return length(q) - R;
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
  // Undo the warp: closed-form inverse for hero Form deformation, then 2 fixed-point steps (1 for neighbours).
  vec3 unwarp(bool hero, vec3 q, vec4 fl, vec2 turn) {
    if (hero && gHeroDeformed) {
      if (uHeroForm.w > 0.001) {
        q.x -= sin(q.z * 3.6 - gT * 3.2) * 0.12 * uHeroForm.w;
        q.y -= cos(q.z * 2.9 - gT * 2.6) * 0.08 * uHeroForm.w;
      }
      q /= max(uHeroForm.xyz, vec3(0.35));
    }
    vec3 p = q - (flowWarpC(q, fl, turn) - q);
    if (hero) p = q - (flowWarpC(p, fl, turn) - p);
    return p;
  }

  // ---------------------------------------------------------------- light (wet-mount oblique optics)
  vec3 envSky(vec3 d) {
    return mix(uDeep, uSky, smoothstep(-0.6, 0.8, dot(d, gUp)));
  }
  vec3 envRef(vec3 d) {
    float s = dot(d, gSun);
    float dayL = max(uLight, 0.18 * uNight);
    vec3 c = envSky(d) + uSky * (uWindow.z * 0.65) * smoothstep(uWindow.y, uWindow.x, s) * mix(1.0, 0.35, uNight);
    c += uSunColor * pow(max(s, 0.0), uSunLook.x) * (uSunLook.y * 0.45) * mix(1.0, 0.30, uNight);
    return c * dayL;
  }
  // Layered wet-mount organelle shading: hemisphere fill, soft solar wrap, warm backlit SSS,
  // and Nomarski DIC phase-contrast relief — zero plastic Phong glare.
  vec3 shade(vec3 alb, vec3 n) {
    float wrap = dot(n, gSun) * 0.5 + 0.5;
    float facing = abs(dot(n, gView));
    float rim = 1.0 - facing;
    float dayL = max(uLight, 0.22 * uNight);
    vec3 hemi = mix(uDeep, uSky, smoothstep(-0.6, 0.75, dot(n, gUp)));
    vec3 amb = mix(hemi * 0.68 + vec3(0.18), vec3(0.12, 0.22, 0.30), uNight);
    vec3 sunDiff = mix(vec3(1.0), clamp(uSunColor, 0.0, 1.5), 0.5) * (0.60 * wrap * wrap);
    vec3 base = alb * (amb + sunDiff) * dayL;
    float backSun = pow(max(dot(-gView, gSun), 0.0), 2.5);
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

  // ---------------------------------------------------------------- thin-film interference
  vec3 thinFilm(float cosT, float nm) {
    float s2 = 1.0 - cosT * cosT;
    float opd = 2.0 * 1.33 * nm * sqrt(max(1.0 - s2 / (1.33 * 1.33), 0.0));
    vec3 ph = opd / vec3(640.0, 530.0, 450.0);
    return 0.5 + 0.5 * cos(6.2831853 * ph);
  }

  // ---------------------------------------------------------------- the field
  struct S { float sigma; vec3 rad; vec3 emit; float hint; };

  void addD(inout S s, float sigma, vec3 rad, vec3 emit) {
    sigma *= gInK;
    emit *= gInK;
    rad = mix(rad, dot(rad, vec3(0.2126, 0.7152, 0.0722)) * gTintC, gDesat);
    float w = sigma / max(s.sigma + sigma, 1e-6);
    s.rad = mix(s.rad, rad, w);
    s.emit += emit;
    s.sigma += sigma;
  }

  // Endocytic pockets on the hero (materials.js setDent), guarded by squared bounding-sphere check.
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
    for (int k = 0; k < MAXD; k++) {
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
  vec2 dentLook(vec3 p) {
    vec2 w = vec2(0.0);
    for (int k = 0; k < MAXD; k++) {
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

  bool nearDent(vec3 p) {
    for (int k = 0; k < MAXD; k++) {
      float nw = uDentN[k].w;
      if (nw <= 0.0) continue;
      vec3 db = p - uDentB[k].xyz;
      float rB = uDentB[k].w + nw + DENT_RIM * uDentC[k].w + 0.22;
      if (dot(db, db) <= rB * rB) {
        float s = 1.0;
        if (dents(p, s) > 0.0) return true;
      }
    }
    return false;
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

  // Cortical membrane flexibility modulated by peptidoglycan wallAmt (flex = 1.0 - 0.85 * wallAmt).
  float cellFlex(int i, bool hero) {
    float wallA = hero ? max(gX.x, uHeroCoat.x) : gX.x;
    float wobScale = clamp(uTurnW[i].z / 0.006, 0.0, 2.2);
    float kindK = gKind == 2 ? 0.22 : 1.0;
    return (1.0 - 0.85 * wallA) * wobScale * kindK;
  }

  // 3-tier Helfrich cortical fluctuation field:
  //   1. Macro organic asymmetry (~0.15 Hz slow seeded shape irregularity, amp 0.016 µm)
  //   2. Meso traveling cortical peristaltic lipid waves (0.7–1.6 Hz, k ~ 4.5–7.5, amp 0.011 µm)
  //   3. Micro thermal Brownian cortical tremble (k ~ 15–26, 4.8–9.5 Hz, amp 0.0042 µm, LOD-faded)
  // Never bumps raymarch slope so field() stays 1-tap/step; perturbed normals run only in filmLook().
  float helfrichDisp(bool hero, vec3 p, float flex) {
    if (flex <= 1e-4) return 0.0;
    float s = gSeed;
    float t = gT;
    float act = hero ? (1.0 + 0.25 * gMetaAct + 0.22 * gThrust) : (1.0 + 0.15 * gThrust);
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
    float microLod = hero ? smoothstep(0.024, 0.0055, gFp) : smoothstep(0.014, 0.0045, gFp) * 0.55;
    if (microLod > 0.001) {
      float m1 = sin(p.z * 16.4 + p.x * 9.3 - t * 30.8 + s * 3.1) * cos(p.y * 15.2 + t * 24.2);
      float m2 = sin(p.x * 21.6 - p.y * 14.8 + t * 43.4 + p.z * 8.6);
      float m3 = cos(p.y * 24.8 + p.z * 18.4 - t * 56.2 - p.x * 11.2);
      micro = (m1 * 0.42 + m2 * 0.34 + m3 * 0.24) * 0.0042 * act * microLod;
    }
    return (macro + meso + micro) * flex;
  }

  // Exact analytical spatial gradient of helfrichDisp() evaluated ONLY at membrane film crossings
  // in filmLook() (zero 4-tap finite-difference overhead on normal swimming/inspect frames).
  vec3 helfrichGrad(bool hero, vec3 p, float flex) {
    if (flex <= 1e-4) return vec3(0.0);
    float s = gSeed;
    float t = gT;
    float act = hero ? (1.0 + 0.25 * gMetaAct + 0.22 * gThrust) : (1.0 + 0.15 * gThrust);
    // Tier 1 macro gradient
    float a1 = p.z * 2.3 + s * 1.7 + t * 0.94;
    float b1 = p.y * 2.1 - s * 1.1 - t * 0.72;
    float c2m = cos(p.x * 2.7 - p.z * 1.6 + s * 2.9 - t * 0.86) * 0.45;
    vec3 gMacro = vec3(
      c2m * 2.7,
      -sin(a1) * sin(b1) * (2.1 * 0.55),
      cos(a1) * cos(b1) * (2.3 * 0.55) - c2m * 1.6
    ) * 0.016;
    // Tier 2 meso peristaltic gradient
    float mc1 = cos(p.z * 5.2 - t * 5.1 + p.x * 2.1 + s) * 0.46;
    float mc2 = cos(p.x * 6.4 + p.y * 5.1 + t * 7.4 - s * 1.9) * 0.32;
    float ms3 = -sin(p.y * 7.3 - p.z * 4.6 - t * 9.2 + s * 0.7) * 0.22;
    vec3 gMeso = vec3(
      mc1 * 2.1 + mc2 * 6.4,
      mc2 * 5.1 + ms3 * 7.3,
      mc1 * 5.2 - ms3 * 4.6
    ) * (0.0145 * act);
    // Tier 3 micro Brownian thermal ripple gradient
    vec3 gMicro = vec3(0.0);
    float microLod = hero ? smoothstep(0.024, 0.0055, gFp) : smoothstep(0.014, 0.0045, gFp) * 0.55;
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

  float bodySd(bool hero, vec3 p, float R, float H, float flex, inout float slope) {
    float sd = gX.y > 0.0 ? divideSd(p, R, H, gX.y) : capsuleSdH(p, R, H);
    if (hero) {
      sd += dents(p, slope);
      // Cheap Gaussian combat impact dent (viscous deformation, zero knockback).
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
    }
    // Evaluate 3-tier Helfrich waves only inside the membrane/periplasm/capsule shell band
    // (-0.18..+0.16 µm), skipping 11 trig calls/step deep inside cytoplasm and outer water.
    if (flex > 1e-4 && sd > -0.18 && sd < 0.16) {
      float shellBand = smoothstep(-0.18, -0.13, sd) * (1.0 - smoothstep(0.11, 0.16, sd));
      sd += helfrichDisp(hero, p, flex) * shellBand;
    }
    return sd;
  }
  vec3 bodyGrad(bool hero, vec3 p, float R, float H, float flex) {
    const float e = 0.0032;
    const vec2 k = vec2(1.0, -1.0);
    float sl = 1.0;
    vec3 g = k.xyy * bodySd(hero, p + k.xyy * e, R, H, flex, sl) + k.yyx * bodySd(hero, p + k.yyx * e, R, H, flex, sl)
           + k.yxy * bodySd(hero, p + k.yxy * e, R, H, flex, sl) + k.xxx * bodySd(hero, p + k.xxx * e, R, H, flex, sl);
    g /= (4.0 * e);
    if (hero && gHeroDeformed) g /= max(uHeroForm.xyz, vec3(0.35));
    return g;
  }

  // ---------------------------------------------------------------- films as slabs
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
  float filmSig(int f) {
    return (f == 0 && gKind == 2) ? max(WALL_H, gSig) : gSig;
  }

  float huskCut(vec3 p, out float lip) {
    lip = 0.0;
    if (p.y <= 0.0) return 0.0;
    float L = gH + 0.62 * gR;
    float hw = 0.5 * gR * gX.w * sqrt(max(1.0 - (p.z * p.z) / (L * L), 0.0));
    float d = abs(p.x) - hw;
    lip = exp(-pow(max(d, 0.0) / max(0.05, 1.5 * gFp), 2.0)) * smoothstep(0.0, 0.06, hw);
    return clamp(-d / max(gFp, 1e-4) + 0.5, 0.0, 1.0);
  }

  void filmLook(int i, bool hero, int f, vec3 p, out float body, out vec3 rad, out vec3 refl, out vec3 nOut) {
    vec3 n;
    float shine, tintMix, thick;
    float satin = 0.0;
    vec3 tint;
    float wallAmt = hero ? max(gX.x, uHeroCoat.x) : gX.x;
    if (f < 2) {
      float flex = cellFlex(i, hero);
      bool nearWaist = uHeroX.y > 0.0 && abs(dot(p, uSqueezeN) - uHeroX.z) < 3.0 * uHeroX.w;
      bool nearHit = hero && uHeroHit.w > 0.005;
      // Fast exact analytical gradient for Helfrich ripples (zero 4-tap cost on normal frames);
      // 4-tap bodyGrad runs only when dividing or actively near a pocket/squeeze/impact dent.
      if (gX.y > 0.0 || (hero && (nearDent(p) || nearWaist || nearHit))) {
        n = normalize(bodyGrad(hero, p, gR, gH, flex));
      } else {
        vec3 gN = normalize(vec3(p.xy, p.z - clamp(p.z, -gH, gH)) + vec3(1e-5, 0.0, 0.0));
        if (hero || (flex > 0.03 && gFp < 0.022)) {
          gN += helfrichGrad(hero, p, flex);
        }
        if (hero && gHeroDeformed) gN /= max(uHeroForm.xyz, vec3(0.35));
        n = normalize(gN);
      }
      // Subtle fragment-level thermal Brownian normal micro-flicker (±0.05 rad) on hero membranes.
      if (hero && flex > 0.02) {
        float flickLod = smoothstep(0.022, 0.0045, gFp) * clamp(flex, 0.0, 1.35);
        if (flickLod > 0.001) {
          vec3 pf = p * 34.0 + vec3(gSeed * 2.1);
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
      float sw = uQuality < 0.55 ? vnoise(sp) : (vnoise(sp) * 0.68 + vnoise(sp * 2.7 + 5.1) * 0.32);
      thick = mix(220.0, 560.0, sw);
      if (gKind == 2) {
        if (f == 0) {
          body = 2.2; shine = 0.32; tint = uTint[i]; tintMix = 1.0;
        } else {
          body = uFilm.y; shine = uFilmShine.y; tint = uInnerTint; tintMix = 0.24; thick += 50.0;
        }
      } else if (f == 0 && gX.z > 0.5) {
        float wv = smoothstep(0.82, 1.0, abs(sin(atan(p.y, p.x) * 18.0))) * smoothstep(0.7, 1.0, abs(sin(p.z * 22.0)));
        wv *= smoothstep(0.03, 0.012, gFp);
        float lip;
        float keep = gX.x * (1.0 - huskCut(p, lip));
        body = uFilm.x * 1.1 * (1.0 + 0.8 * wv + 1.6 * lip) * keep; shine = uFilmShine.x * 1.15 * (1.0 + 2.0 * lip) * keep; tint = uTint[i]; tintMix = 0.45 * (1.0 - 0.55 * lip);
        thick = mix(thick, 460.0, 0.6) + 120.0 * wv + 220.0 * lip;
      } else if (f == 0) {
        body = uFilm.x; shine = uFilmShine.x; tint = uTint[i]; tintMix = 0.44;
        // Peptidoglycan wall: calm satin band instead of a fluid lipid bilayer.
        body *= 1.0 + 0.8 * wallAmt;
        shine *= mix(1.0, 0.58, wallAmt);
        thick = mix(thick, 490.0, 0.55 * wallAmt);
        tintMix = mix(tintMix, 0.68, 0.55 * wallAmt);
        satin = wallAmt;
        // Evolution pigments: proteorhodopsin purple (< 0) or carotenoid amber (> 0).
        if (hero && abs(uHeroCoat.w) > 0.01) {
          vec3 pigCol = uHeroCoat.w < 0.0 ? vec3(0.68, 0.30, 0.94) : vec3(1.0, 0.68, 0.22);
          float pa = abs(uHeroCoat.w);
          tint = mix(tint, pigCol, 0.65 * pa);
          tintMix = mix(tintMix, 0.66, 0.55 * pa);
          body *= 1.0 + 0.22 * pa;
        }
        // Binary fission furrow collar.
        if (gX.y > 0.0) {
          float collar = gX.y * exp(-p.z * p.z / (0.04 * gR * gR));
          shine *= 1.0 + 1.6 * collar;
          thick += 180.0 * collar;
        }
      } else {
        body = uFilm.y; shine = uFilmShine.y; tint = uInnerTint; tintMix = 0.28; thick += 50.0;
        if (hero) {
          float rw = 0.0;
          for (int r = 0; r < MAXR; r++) {
            if (r >= uRaftCount) break;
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
      }
      if (hero) {
        vec2 dw = dentLook(p);
        body *= 1.0 + 1.5 * dw.x;
        shine *= 1.0 + 1.3 * dw.x + 1.6 * dw.y;
        thick += 180.0 * dw.y;
        // Combat impact flare right on the dented impact site.
        if (uHeroHit.w > 0.005) {
          vec3 hp = uHeroHit.xyz * (gR + gH * 0.42);
          float hFlare = exp(-dot(p - hp, p - hp) * 11.0) * uHeroHit.w;
          shine *= 1.0 + 2.8 * hFlare;
          thick += 240.0 * hFlare;
          tint = mix(tint, vec3(1.0, 0.34, 0.52), clamp(hFlare * 2.5, 0.0, 0.85));
        }
      }
    } else {
      int k = f < 4 ? 0 : 1;
      vec3 qv = p - uVesicle[k].xyz;
      n = normalize(qv + vec3(1e-6, 0.0, 0.0));
      thick = mix(240.0, 520.0, vnoise(qv * 9.0 + vec3(0.0, gT * 0.15, gT * 0.1)));
      float pres = uVesicleState[k].y;
      if (f == 2 || f == 4) { body = uFilm.y * 3.8 * pres; shine = uFilmShine.y * 1.25; tint = uInnerTint; tintMix = 0.34; }
      else { body = uFilm.x * 3.8 * pres; shine = uFilmShine.x * 1.25; tint = vec3(0.92, 0.97, 0.96); tintMix = 0.28; }
    }
    float c = dot(n, gView);
    float ac = abs(c);
    float rim = 1.0 - ac;
    vec3 nn = c < 0.0 ? -n : n;
    vec3 rdir = reflect(-gView, nn);

    // De-rainbowed phospholipid bilayer: subtle pearlescent opalescence (24% chroma) rising softly at grazing rim.
    vec3 irid = mix(vec3(1.0), thinFilm(ac, thick), 0.24);
    irid = mix(vec3(1.0), irid, 0.55 + 0.45 * pow(rim, 1.5));
    vec3 hue = mix(irid, tint, tintMix);
    hue = mix(hue, vec3(dot(hue, vec3(0.3333))) * 0.35 + tint * 0.65, 0.72 * satin);

    float dayL = max(uLight, 0.20 * uNight);
    float side = c > 0.0 ? 1.0 : 0.32;
    // Nomarski DIC optical phase relief: asymmetric bright/shadow contrast across every surface ripple.
    float dic = dot(nn, gShear) * (0.24 * (0.35 + 0.65 * pow(rim, 1.2)));
    // Warm directional backlit membrane SSS + soft translucent grazing contour glow.
    float backSun = pow(max(dot(-gView, gSun), 0.0), 2.8);
    float edgeSss = 0.35 + 0.65 * pow(rim, 1.8);
    vec3 sssWarm = mix(vec3(0.95, 0.86, 0.68), tint * 1.15, 0.22);

    rad = hue * (envSky(rdir) * 0.74 + uSunColor * 0.26 * (0.35 + 0.65 * max(dot(nn, gSun) * 0.5 + 0.5, 0.0))) * dayL;
    rad *= clamp(1.0 + dic * 1.15, 0.72, 1.38);
    rad += sssWarm * (backSun * edgeSss * 0.68 * dayL);
    // Double-contour crispness: inner plasma membrane (f == 1) carries a delicate phase-bright grazing rim.
    float innerRimBoost = (f == 1 && gKind != 2) ? (1.0 + 0.65 * pow(rim, 2.6)) : 1.0;
    rad += mix(tint, vec3(0.88, 0.96, 0.92), 0.42) * pow(rim, 2.5) * (0.20 * innerRimBoost * dayL);

    // Physical water-to-lipid dielectric Fresnel: optically transparent face-on, pearlescent grazing sheen.
    float fres = 0.022 + 0.978 * pow(rim, 4.2);
    refl = envRef(rdir) * hue * (fres * shine * side);
    refl += mix(hue, vec3(0.94, 0.98, 0.96), 0.35) * (max(dic, 0.0) * (0.18 + 0.34 * rim) * innerRimBoost * dayL * side);

    // Nocturnal subtle moonlit edge sheen + vivid cyan-mint quorum lux bioluminescence coat.
    if (uNight > 0.02 || (hero && uHeroCoat.z > 0.01)) {
      float rimGlow = pow(rim, 2.2);
      if (uNight > 0.02) {
        refl += vec3(0.14, 0.48, 0.62) * (0.24 * rimGlow * uNight * side);
      }
      if (hero && f == 0 && uHeroCoat.z > 0.01) {
        float pulse = 0.78 + 0.22 * sin(p.z * 5.0 - gT * 2.6);
        vec3 luxCol = vec3(0.16, 0.96, 0.86);
        float luxGain = uHeroCoat.z * (0.28 + 1.45 * uNight) * pulse;
        rad += luxCol * luxGain * 0.45;
        refl += luxCol * luxGain * (0.35 + 0.75 * rimGlow) * side;
      }
    }

    nOut = n;
    float ghost = gX.z > 0.5 ? 0.0 : gX.w;
    if (ghost > 0.0) {
      float k = 1.0 - ghost * ghost;
      body *= k;
      refl *= k;
      rad = mix(rad, uFogColor * dayL * 1.04, 0.7 * ghost);
      refl = mix(refl, vec3(dot(refl, vec3(0.3333))), 0.7 * ghost);
    }
  }

  // ---------------------------------------------------------------- shapes inside the cell
  // Fast 3D-textured DNA thread: 1 hardware-filtered 3D texel fetch per empty step (vs 16 hash33).
  float thread(vec3 w, float F, float rT, float cLim, out float r, out vec3 n) {
    vec3 u = w * 0.25; // DNA_P = 4.0 noise cells per wrap
    vec4 tx = texture(tDna, u);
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
      vec2 txX = texture(tDna, u + vec3(e, 0.0, 0.0)).rg * 2.0 - 1.0;
      vec2 txY = texture(tDna, u + vec3(0.0, e, 0.0)).rg * 2.0 - 1.0;
      vec2 txZ = texture(tDna, u + vec3(0.0, 0.0, e)).rg * 2.0 - 1.0;
      vec3 ga = vec3(txX.x - da, txY.x - da, txZ.x - da);
      vec3 gb = vec3(txX.y - db, txY.y - db, txZ.y - db);
      n = normalize((da - c * db) * ga + (db - c * da) * gb + vec3(1e-6));
    }
    return cov;
  }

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

  void heroInterior(inout S s, vec3 p, float sdi) {
    float t = gT;
    float nightGlow = 1.0 + uNight * (1.25 + 0.7 * uEnvEmit);

    // Slowly streaming colloidal cytosolic gel + suspended refractile lipid micro-droplets
    // evaluated from a single hardware-filtered tDna 3D fetch (zero procedural 3D noise loops).
    if (sdi < 0.0) {
      float wallFade = smoothstep(0.0, -0.055, sdi);
      vec3 streamP = p * vec3(0.42, 0.42, 0.34) + vec3(
        sin(p.z * 2.2 + t * 0.24) * 0.055,
        cos(p.z * 1.9 - t * 0.21) * 0.055,
        -t * 0.042
      );
      vec4 gelTex = texture(tDna, streamP);
      float gda = gelTex.r * 2.0 - 1.0;
      float gdb = gelTex.g * 2.0 - 1.0;
      float gelTurb = clamp(0.46 + 0.28 * gda + 0.24 * gdb + 0.24 * (1.0 - gelTex.a), 0.14, 1.0);
      float gelSigma = mix(0.28, 0.62, gelTurb) * wallFade;
      float dayL = max(uLight, 0.22 * uNight);
      float backLit = pow(max(dot(-gView, gSun), 0.0), 2.3);
      vec3 gelBase = mix(uDeep, uInnerTint, 0.44) * 0.56 + uSky * 0.24;
      vec3 gelCol = gelBase * (0.76 + 0.36 * gelTurb) * dayL
        + vec3(0.95, 0.88, 0.72) * (0.28 * backLit * gelTurb * dayL)
        + mix(uInnerTint, vec3(0.20, 0.78, 0.82), 0.5) * (0.14 * uNight * (0.6 + 0.4 * uEnvEmit));
      // Sparse suspended refractile lipid micro-droplets derived from the same 3D texture sample.
      float dropLod = smoothstep(0.018, 0.0045, gFp);
      if (dropLod > 0.01) {
        float gdc = sin((p.z + p.x * 0.65 - t * 0.055) * 14.5 + gelTex.b * 4.7);
        float dropD2 = gda * gda + gdb * gdb + gdc * gdc * 0.085;
        float microDrop = smoothstep(0.020, 0.005, dropD2) * dropLod;
        if (microDrop > 0.01) {
          vec3 dropCol = mix(vec3(0.94, 0.92, 0.80), uSky, 0.28) * (0.88 + 0.36 * backLit) * dayL
            + vec3(0.45, 0.68, 0.72) * (0.24 * uNight);
          gelCol = mix(gelCol, dropCol, microDrop * 0.78);
          gelSigma += microDrop * 5.2 * wallFade;
        }
      }
      vec3 gelEmit = mix(uInnerTint, vec3(0.24, 0.82, 0.78), 0.5) * (0.042 * gelTurb * uNight * (0.7 + 0.3 * uEnvEmit) * wallFade);
      addD(s, gelSigma, gelCol, gelEmit);
    }

    // Nucleoid: 3D-textured tangled chromatin strands with fibrous depth-layered translucency.
    vec3 qn0 = p - uNucleoid.xyz;
    vec3 qn = qn0 / (vec3(0.2, 0.2, 0.45) * uNucleoid.w);
    float e = dot(qn, qn);
    if (e < 1.4) {
      const float F = 6.5;
      vec3 w = qn0 * F + 0.22 * sin(qn0.yzx * 4.0 + vec3(0.21, 0.17, 0.13) * t + vec3(1.7, 4.1, 2.9));
      float rT = max(0.0042, 0.75 * gFp);
      float r; vec3 n;
      float cov = thread(w, F, rT * smoothstep(1.4, 0.95, e), 0.88, r, n);
      if (cov > 0.0) {
        float facing = abs(dot(n, gView));
        float depthLayer = clamp(1.0 - e * 0.42, 0.38, 1.0);
        float coreFrac = clamp(1.0 - r / max(rT, 1e-4), 0.0, 1.0);
        vec3 chromAlb = mix(uDnaColor * 0.85, uDnaColor * vec3(1.12, 1.04, 0.88), coreFrac * depthLayer);
        vec3 col = shade(chromAlb, n) * (0.86 + 0.20 * depthLayer)
          + uDnaColor * (0.10 + 0.18 * uNight)
          + vec3(0.98, 0.86, 0.62) * pow(1.0 - facing, 2.0) * 0.26 * max(uLight, 0.30 * uNight);
        vec3 dnaEmit = uDnaColor * cov * uNight * 1.35;
        addD(s, (580.0 + 420.0 * coreFrac) * cov * depthLayer, col, dnaEmit);
      }
      s.hint = min(s.hint, max(r - rT, 0.0) * 0.45);
    } else {
      s.hint = min(s.hint, (sqrt(e) - 1.18) * 0.22);
    }

    // Plasmid: small supercoiled ring, two twisted strands with soft wet-mount depth separation.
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
      float h = dot(qp, A) - 0.012 * sin(2.0 * ang + t * 0.4);
      float rr = lxy - rp - 0.007 * sin(3.0 * ang - t * 0.3);
      float ph = ang * 6.0 + t * 0.5;
      vec2 c1 = 0.0105 * vec2(cos(ph), sin(ph));
      vec2 o1 = vec2(rr, h) - c1, o2 = vec2(rr, h) + c1;
      bool first = dot(o1, o1) < dot(o2, o2);
      vec2 o = first ? o1 : o2;
      float d = length(o);
      float rs = max(0.0055, 0.6 * gFp);
      float cov = clamp((rs - d) / gFp + 0.5, 0.0, 1.0);
      if (cov > 0.0) {
        vec3 er = (U * x + V * y) / lxy;
        vec3 n = normalize(er * o.x + A * o.y + vec3(1e-6));
        vec2 cs = first ? c1 : -c1;
        float back = 0.5 - 0.5 * dot(normalize(er * cs.x + A * cs.y), gView);
        vec3 col = mix(shade(uPlasmidColor, n) + uPlasmidColor * 0.08, shadeFine(vec3(0.95, 0.88, 0.92)), 0.22 * back);
        addD(s, 720.0 * cov, col, uPlasmidColor * cov * uNight * 2.1);
      }
      s.hint = min(s.hint, max(d - rs, 0.0) * 0.65);
    } else s.hint = min(s.hint, bp);

    // Storage granules (signed w: >0 stippled glycogen rosette, <0 pearlescent polyphosphate).
    for (int k = 0; k < MAXG; k++) {
      if (k >= uGranuleCount) break;
      vec3 qg = p - uGranule[k].xyz;
      float rawR = uGranule[k].w;
      float rg = abs(rawR);
      float dg = length(qg);
      if (dg > rg * 1.32) { s.hint = min(s.hint, dg - rg * 1.25); continue; }
      vec3 n;
      float dsurf = rawR < 0.0
        ? blob(qg, rg, 3.7 + float(k), 0.07, n)
        : blob(qg, rg * 0.96, 1.9 + float(k) * 2.3, 0.18, n);
      float covG = smoothstep(gEdge, -gEdge, dsurf);
      if (covG > 0.001) {
        float facingG = abs(dot(n, gView));
        float rimG = 1.0 - facingG;
        float depthG = smoothstep(rg * 1.05, rg * 0.15, dg);
        if (rawR < 0.0) {
          vec3 pearlIrid = mix(vec3(1.0), thinFilm(facingG, 350.0 + float(k) * 40.0), 0.24);
          vec3 alb = mix(uPolyPColor, vec3(0.88, 0.86, 0.98), 0.22 + 0.22 * rimG) * pearlIrid;
          vec3 col = shade(alb, n) + pearlIrid * pow(rimG, 2.2) * (0.34 * max(uLight, 0.28 * uNight));
          addD(s, covG * mix(95.0, 165.0, depthG), col, col * covG * uNight * 0.55);
        } else {
          float stipple = 0.5 + 0.5 * sin(qg.x * 125.0 + float(k) * 2.1) * sin(qg.y * 125.0 - float(k) * 1.7) * sin(qg.z * 125.0 + 1.3);
          vec3 alb = uGlycogenColor * mix(0.86, 1.12, stipple) * mix(0.92, 1.08, depthG);
          vec3 col = shade(alb, n) + vec3(0.98, 0.90, 0.68) * pow(rimG, 2.0) * (0.24 * max(uLight, 0.25 * uNight));
          addD(s, covG * mix(105.0, 185.0, stipple * 0.5 + depthG * 0.5), col, col * covG * uNight * 0.55);
        }
      }
      s.hint = min(s.hint, max(dsurf, 0.0) * 0.85);
    }

    // Streamlined TCA cycle: analytical glowing ring ribbon + 6 translucent enzyme cluster lobes + uTcaStream beads.
    vec3 qt = p - uTca.xyz;
    vec3 Ax = uTcaAxis.xyz;
    float ax = dot(qt, Ax);
    vec3 inP = qt - Ax * ax;
    float rIn = length(inP);
    float ringT = length(vec2(rIn - uTca.w, ax));
    if (ringT < 0.055) {
      float act = uTcaAxis.w;
      float dm = 1e3;
      vec3 nb = vec3(0.0, 0.0, 1.0);
      float kb = 0.0;
      for (int j = 0; j < NTCA_L; j++) {
        vec4 L = uTcaLobes[j];
        if (L.w <= 0.0) continue;
        vec3 q = p - L.xyz;
        float distL = length(q) - L.w;
        if (distL < dm) {
          vec3 n;
          float d = blob(q, L.w, float(j) * 1.7 + 0.7, 0.14, n);
          if (d < dm) { dm = d; nb = n; kb = float(j); }
        }
      }
      float solidT = smoothstep(gEdge, -gEdge, dm);
      if (solidT > 0.001) {
        vec3 alb = uTcaColor * (0.92 + 0.12 * sin(kb * 2.3));
        addD(s, solidT * 175.0, shade(alb, nb) + alb * 0.08, alb * solidT * (0.35 + act * 1.7) * uNight);
      }
      // Soft analytical glowing ring ribbon connecting the enzymes.
      float ribR = max(0.0022, 0.45 * gFp);
      float ribCov = clamp((ribR - ringT) / gFp + 0.5, 0.0, 1.0);
      if (ribCov > 0.0) {
        vec3 rc = mix(uTcaColor, vec3(1.0, 0.82, 0.92), 0.35);
        addD(s, 70.0 * ribCov, rc * max(uLight, 0.4), rc * ribCov * (0.8 + 2.5 * act) * nightGlow);
      }
      float dsp = 1e3;
      if (uTcaStream > 0.0) {
        vec3 U = normalize(cross(Ax, abs(Ax.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
        vec3 V = cross(Ax, U);
        float ang = atan(dot(inP, V), dot(inP, U));
        float spin = t * (0.3 + 1.1 * act);
        float sseg = 6.2831853 / 18.0;
        float aj = floor((ang - spin) / sseg + 0.5) * sseg + spin;
        vec3 sc = (U * cos(aj) + V * sin(aj)) * uTca.w;
        float rb = max(0.0052, 0.6 * gFp);
        dsp = length(qt - sc) - rb;
        vec3 beadCol = mix(uTcaColor, vec3(1.0, 0.9, 0.95), 0.5);
        float bead = smoothstep(gEdge, -gEdge, dsp) * (0.35 + 0.65 * act) * uTcaStream;
        if (bead > 0.001) {
          addD(s, 210.0 * bead, shade(beadCol, normalize(qt - sc)) * 1.06, beadCol * bead * (3.8 + 9.5 * act) * nightGlow);
        }
      }
      s.hint = min(s.hint, max(min(dm, min(dsp, ringT - ribR)), 0.0) * 0.85);
    } else s.hint = min(s.hint, ringT - 0.05);

    // Streamlined Glycolysis: 8 translucent enzyme lobes + glowing analytical spline ribbon through them.
    vec3 qgl = p - uGlyco.xyz;
    float dgl = length(qgl);
    if (dgl < uGlycoBound) {
      float act = uGlyco.w;
      float dm = 1e3;
      vec3 nb = vec3(0.0, 0.0, 1.0);
      float kb = 0.0;
      float dth = 1e3, uth = 0.0;
      for (int k = 0; k < NGLY_L; k++) {
        vec4 L = uGlycoLobes[k];
        if (L.w > 0.0) {
          vec3 q = p - L.xyz;
          float dl = length(q) - L.w;
          if (dl < dm) {
            vec3 n;
            float d = blob(q, L.w, float(k) * 1.43 + 5.8, 0.14, n);
            if (d < dm) { dm = d; nb = n; kb = float(k); }
          }
        }
        if (k < NGLY_L - 1) {
          vec3 a = uGlycoLobes[k].xyz, b = uGlycoLobes[k + 1].xyz;
          vec3 pa = p - a, ba = b - a;
          float hh = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
          float d = length(pa - ba * hh);
          if (d < dth) { dth = d; uth = (float(k) + hh) / float(NGLY_L - 1); }
        }
      }
      float solid = smoothstep(gEdge, -gEdge, dm);
      if (solid > 0.001) {
        float ue = kb / float(NGLY_L - 1);
        vec3 alb = mix(uGlycoColor, uGlycoColor * vec3(1.0, 0.62, 0.42), ue);
        float waveE = act * pow(0.5 + 0.5 * sin(ue * 12.0 - t * 3.0), 6.0);
        addD(s, solid * 175.0, (shade(alb, nb) + alb * 0.08) * (1.0 + 0.45 * waveE), alb * solid * (waveE * 2.8 + uNight * 0.75) * nightGlow);
      }
      float rth = max(0.0018, 0.45 * gFp);
      float cov = clamp((rth - dth) / gFp + 0.5, 0.0, 1.0) * smoothstep(0.011, 0.0045, gFp);
      if (cov > 0.0) {
        float wave = act * pow(0.5 + 0.5 * sin(uth * 12.0 - t * 3.0), 6.0);
        vec3 tc = mix(vec3(1.0, 0.84, 0.42), vec3(1.0, 0.6, 0.32), uth);
        addD(s, (85.0 + 360.0 * wave) * cov, tc * (0.8 + wave) * max(uLight, 0.45), tc * cov * (1.5 + 9.5 * wave) * nightGlow);
      }
      s.hint = min(s.hint, max(min(dm, dth - rth), 0.0) * 0.85);
    } else s.hint = min(s.hint, dgl - uGlycoBound + 0.005);

    // Chemoreceptor array: hexagonal lattice patch just inside inner membrane near front pole.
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
        vec2 g = uv / a;
        vec2 rr = vec2(1.0, 1.7320508), hh = 0.5 * rr;
        vec2 ca = mod(g, rr) - hh, cb = mod(g - hh, rr) - hh;
        vec2 off = dot(ca, ca) < dot(cb, cb) ? ca : cb;
        vec2 cc = g - off;
        vec2 id = floor(cc * 2.0 + 0.5);
        float h1 = hash13(vec3(id, 3.1)), h2 = hash13(vec3(id, 7.7)), h3 = hash13(vec3(id, 11.3));
        vec2 o2 = (off - (vec2(h1, h2) - 0.5) * 0.26) * a;
        float rad = a * (0.24 + 0.12 * h3);
        float d3 = length(vec3(o2, layer));
        float rc = length(cc) * a;
        float edgeC = smoothstep(pr, pr - 0.09, rc + 0.035 * sin(5.0 * atan(cc.y, cc.x) + 1.3));
        float keep = step(h2 * 0.9 + 0.05, edgeC);
        float cosV = max(abs(dot(dir, gView)), 0.15);
        float bead = clamp((rad - d3) / gFp + 0.5, 0.0, 1.0) * keep;
        float lp = smoothstep(3.0, 5.0, a * cosV / gFp);
        float sheet = 0.33 * smoothstep(pr, pr - 0.09, rho) * clamp((0.01 - abs(layer)) / gFp + 0.5, 0.0, 1.0);
        float dens = mix(20.0 * sheet, 420.0 * bead, lp);
        float glowW = mix(sheet, bead, lp);
        vec3 nr = normalize(Ue * o2.x + Ve * o2.y + dir * layer + vec3(1e-6));
        float ripple = 0.5 + 0.5 * sin(rho * 55.0 - t * 4.0);
        addD(s, dens, shade(uReceptorColor, nr) + uReceptorColor * 0.10, uReceptorColor * glowW * (0.55 + 5.5 * uReceptor.w * ripple) * nightGlow);
        s.hint = min(s.hint, max(abs(layer) - 0.012, 0.0) * 0.85);
      } else s.hint = min(s.hint, max(max(rho - pr - 0.02, abs(layer) - 0.03) * 0.75, 0.0));
    }

    // Digesting vesicles glow softly from inside.
    for (int k = 0; k < MAXV; k++) {
      float rv = uVesicle[k].w;
      if (rv <= 0.0 || uVesicleState[k].x < 0.01) continue;
      float dv = length(p - uVesicle[k].xyz);
      if (dv > rv) { s.hint = min(s.hint, dv - rv); continue; }
      float inside = smoothstep(rv - 0.04, rv * 0.3, dv) * uVesicleState[k].x;
      addD(s, 3.0 * inside, shadeFine(uVesicleColor), uVesicleColor * inside * 1.4 * nightGlow);
      s.hint = min(s.hint, 0.018);
    }
  }

  // Neighbours: fast 3D-textured nucleoid inside thin films.
  void simpleInterior(inout S s, int i, vec3 p) {
    float R = gR, H = gH;
    vec3 qn = p / vec3(0.2 * R / 0.5, 0.2 * R / 0.5, 0.36 * R / 0.5 + H * 0.4);
    float e = dot(qn, qn);
    float far = smoothstep(0.06, 0.15, gFp);
    if (e < 1.3 && far < 1.0) {
      const float F = 6.5;
      vec3 w = p * F + float(i) * 13.7 + 0.22 * sin(p.yzx * 4.0 + gT * 0.15);
      float rT = max(0.004, 0.8 * gFp);
      float r; vec3 n;
      float cov = thread(w, F, rT * smoothstep(1.3, 1.1, e), 0.94, r, n);
      if (cov > 0.0) {
        vec3 alb = mix(uDnaColor, uTint[i], 0.2 + 0.35 * gX.x);
        addD(s, 920.0 * cov * (1.0 - far) * (1.0 - 0.45 * gX.x), shade(alb, n) + alb * 0.10, alb * cov * uNight * 0.7);
      }
      s.hint = min(s.hint, max(r - rT, 0.0) * 0.45);
    } else s.hint = min(s.hint, (sqrt(e) - 1.14) * 0.22);
  }

  S field(int i, bool hero, vec3 p) {
    S s; s.sigma = 0.0; s.rad = vec3(0.0); s.emit = vec3(0.0); s.hint = 1e3;
    float flex = cellFlex(i, hero);
    float slope = gFormSpeed;
    float sd0 = bodySd(hero, p, gR, gH, flex, slope);
    float sd = sd0 / slope, sdi = (sd0 + gOff) / slope;
    if (slope > 1.0005 && min(abs(sd), abs(sdi)) < gSig + gFp + 0.025) {
      float gl = clamp(length(bodyGrad(hero, p, gR, gH, flex)), 0.3, 6.0);
      sd = sd0 / gl; sdi = (sd0 + gOff) / gl;
    }
    gFd[0] = gKind == 2 ? sd + WALL_H : sd;
    gFd[1] = gX.z > 0.5 ? 1e3 : sdi;
    for (int k = 0; k < MAXV; k++) {
      float rv = uVesicle[k].w;
      if (!hero || rv <= 0.0 || uVesicleState[k].y < 0.01) { gFd[2 + 2 * k] = 1e3; gFd[3 + 2 * k] = 1e3; continue; }
      float dv = length(p - uVesicle[k].xyz);
      gFd[2 + 2 * k] = dv - rv;
      gFd[3 + 2 * k] = dv - rv + 0.045;
    }

    if (gX.z > 0.5) return s;

    // Translucent outer Polysaccharide Capsule Cloak (when evolved on hero).
    if (hero && uHeroCoat.y > 0.01 && sd > -0.01 && sd < 0.095) {
      float capW = max(0.085 * uHeroCoat.y, 0.014);
      float cap = (1.0 - smoothstep(0.008, capW, sd)) * smoothstep(-0.01, 0.012, sd) * uHeroCoat.y;
      vec3 capCol = mix(vec3(0.74, 0.96, 0.92), vec3(0.28, 0.85, 0.92), uNight);
      addD(s, 3.2 * cap, shadeFine(capCol), capCol * cap * (0.22 + 0.9 * uNight));
    }

    gInK = pow(1.0 - gX.w, 2.5);
    // Periplasm: double-contour optical refraction band hugging both bilayers + proton gradient glow.
    if (gKind != 2 && sd < 0.0 && sdi > 0.0) {
      float peri = smoothstep(0.0, -gSig, sd) * smoothstep(0.0, gSig, sdi);
      float uPeri = clamp(-sd / max(gOff, 1e-4), 0.0, 1.0);
      float bandOut = exp(-pow((uPeri - 0.22) / 0.16, 2.0));
      float bandIn = exp(-pow((uPeri - 0.78) / 0.16, 2.0));
      float doubleBand = bandOut + 0.85 * bandIn;
      float luxP = hero ? uHeroCoat.z : 0.0;
      float nightP = 1.0 + uNight * (1.5 + 0.8 * uEnvEmit) + luxP * (0.9 + 2.2 * uNight);
      vec3 pCol = mix(uProtonColor, vec3(0.2, 0.98, 0.88), luxP * 0.65);
      vec3 refractCol = mix(pCol, mix(uInnerTint, vec3(0.84, 0.96, 0.93), 0.5), 0.42);
      addD(s, uFilm.w * peri * (0.65 + 0.95 * doubleBand), shadeFine(refractCol) * (0.85 + 0.42 * doubleBand), pCol * peri * uTurnW[i].w * (0.20 + 0.12 * doubleBand) * nightP);
    }

    if (sdi < 0.02) {
      if (hero) {
        float mute = max(gX.x, uHeroX.x);
        gInK *= mix(1.0, 0.35, mute);
        gDesat = 0.6 * mute;
        heroInterior(s, p, sdi);
      } else {
        vec3 pn = p;
        float hn = gH;
        if (gX.y > 0.0) {
          float sep = smoothstep(0.05, 0.6, gX.y);
          pn.z = mix(p.z, abs(p.z) - 0.5 * (gH + gR), sep);
          hn = mix(gH, max(0.5 * (gH - gR), 0.0), sep);
        }
        float h0 = gH;
        gH = hn;
        if (gX.w > 0.0) {
          gDesat = gX.w;
          gTintC = mix(gTintC, uFogColor * 1.25, gX.w);
        }
        simpleInterior(s, i, pn);
        gH = h0;
        gTintC = uTint[i];
      }
      gDesat = 0.0;
    }
    gInK = 1.0;
    if (hero && gHeroDeformed) s.hint /= gFormSpeed;
    return s;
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

  void main() {
    // Tight screen-space bounding-box early-out: empty water pixels do ZERO raymarching.
    if (uCount <= 0 || vUv.x < uScreenBounds.x || vUv.x > uScreenBounds.z || vUv.y < uScreenBounds.y || vUv.y > uScreenBounds.w) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      return;
    }

    vec3 ro = uCamPos;
    vec3 rd = normalize(worldPosFromDepth(vUv, 1.0) - ro);
    float depth = texture2D(tDepth, vUv).x;
    float tMax = depth >= 1.0 ? 1e6 : length(worldPosFromDepth(vUv, depth) - ro);
    gT = uTime;

    vec3 accum = vec3(0.0);
    float trans = 1.0;
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    #if CELL_DEBUG == 1
      float exhausted = 0.0;
    #elif CELL_DEBUG == 2
      float stepsAll = 0.0, stepsHero = 0.0;
    #endif

    float doneT = -1.0;
    for (int pass = 0; pass < MAXC; pass++) {
      if (pass >= uCount) break;
      int best = -1; float bestT = 1e9; float bestT1 = 0.0;
      for (int i = 0; i < MAXC; i++) {
        if (i >= uCount) break;
        vec3 oc = ro - uSphere[i].xyz;
        float b = dot(oc, rd);
        float c = dot(oc, oc) - uSphere[i].w * uSphere[i].w;
        float h = b * b - c;
        if (h <= 0.0) continue;
        h = sqrt(h);
        float t0 = max(-b - h, 0.0), t1 = min(-b + h, tMax);
        if (t1 <= t0 || t0 <= doneT) continue;
        if (t0 < bestT) { bestT = t0; bestT1 = t1; best = i; }
      }
      if (best < 0) break;
      doneT = bestT;
      int i = best;
      bool hero = i == 0 && uHero == 1;

      mat4 inv = uInv[i];
      vec3 ob = (inv * vec4(ro, 1.0)).xyz;
      vec3 db = mat3(inv) * rd;
      float bodyPerWorld = length(db);
      vec3 dirB = db / bodyPerWorld;
      vec4 g = uGeom[i];
      vec4 fl = uFlow[i];
      vec2 turn = uTurnW[i].xy;
      gR = g.x; gH = g.y; gKind = int(g.z + 0.5);
      gX = uCellX[i];
      gTintC = uTint[i];
      gInK = 1.0;
      gDesat = 0.0;
      gOff = gKind == 2 ? 2.0 * WALL_H + 0.004 : 0.08 * gR / 0.5;
      gHeroDeformed = hero && (abs(uHeroForm.x - 1.0) + abs(uHeroForm.y - 1.0) + abs(uHeroForm.z - 1.0) + uHeroForm.w > 0.002);
      gFormSpeed = gHeroDeformed ? (length(dirB / max(uHeroForm.xyz, vec3(0.35))) + 0.45 * uHeroForm.w) : 1.0;

      // Bounding capsule expanded for flow, Helfrich cortical waves, capsule cloak, and form deformation.
      float L = g.x + g.y;
      float pad = fl.x + 0.35 * max(abs(turn.x), abs(turn.y)) * L * L + 0.1 * fl.w * L + 0.075;
      float capH = g.y * (1.0 + 0.1 * fl.w);
      float capR = g.x + pad;
      if (hero) {
        capR += 0.1 * uHeroCoat.y + 0.16 * uHeroForm.w;
        capH = capH * max(uHeroForm.z, 1.0) + g.x * max(uHeroForm.z - 1.0, 0.0);
        capR *= max(max(uHeroForm.x, uHeroForm.y), 1.0);
      }
      vec2 iv = capsuleIv(ob, dirB, capH, capR);
      float tb = max(iv.x, bestT * bodyPerWorld);
      float tb1 = min(iv.y, bestT1 * bodyPerWorld);
      if (tb1 <= tb) continue;

      gView = -dirB;
      gUp = normalize(mat3(inv) * vec3(0.0, 1.0, 0.0));
      gSun = normalize(mat3(inv) * uSunDir);
      gShear = normalize(mat3(inv) * uShearDir);
      gSeed = fl.z;
      gThrust = fl.w;
      gMetaAct = hero ? clamp(0.5 * (uTcaAxis.w + uGlyco.w), 0.0, 1.5) : 0.35;

      vec3 cellAccum = vec3(0.0);
      float cellTrans = 1.0;
      int maxSteps = int((hero ? uStepCap.x : uStepCap.y) * uQuality);
      float baseSig = uFilm.z;
      float dPrev[NF];
      for (int f = 0; f < NF; f++) dPrev[f] = 1e3;
      tb += 0.002 * jitter;
      float tPrev = tb;
      int used = 0;
      vec3 pLast = ob;
      for (int k = 0; k < 180; k++) {
        if (k >= maxSteps || tb >= tb1 || cellTrans < 0.015) break;
        used = k + 1;
        float fp = tb * uPixelAngle;
        gFp = fp;
        gSig = max(baseSig, 0.6 * fp);
        gDensK = baseSig / gSig;
        gEdge = max(0.0018, 0.5 * fp);
        float minStep = (hero ? max(0.0032, 0.55 * fp) : max(0.007, 1.0 * fp)) / sqrt(max(uQuality, 0.25));

        vec3 q = ob + dirB * tb;
        vec3 p = unwarp(hero, q, fl, turn);
        pLast = p;
        S s = field(i, hero, p);

        float segL = tb - tPrev;
        float stepB = s.hint * 0.82;
        for (int f = 0; f < NF; f++) {
          float d1 = gFd[f], d0 = dPrev[f];
          dPrev[f] = d1;
          if (d1 > 900.0) continue;
          float sg = filmSig(f);
          float env = sg + 0.5 * fp;
          bool had = d0 < 900.0;
          if (had && (min(abs(d0), abs(d1)) < env || d0 * d1 < 0.0)) {
            float frac = slabFrac(d0, d1, sg, fp);
            float faces = slabFaces(d0, d1, sg, fp);
            if (frac > 1e-4 || faces > 1e-4) {
              float body; vec3 rad, refl, n;
              filmLook(i, hero, f, p, body, rad, refl, n);
              float a = 1.0 - exp(-body * frac * segL * (sg > gSig ? 1.0 : gDensK));
              cellAccum += cellTrans * (a * rad + faces * refl);
              cellTrans *= 1.0 - a;
            }
          }
          float ad = abs(d1);
          float rate = had ? abs(d1 - d0) / max(segL, 1e-5) : 1.0;
          stepB = min(stepB, ad > env ? (ad - env) * 0.78 : min((ad + env) / max(rate, 0.18), 0.032));
        }
        stepB = clamp(stepB, minStep, 0.14);

        vec3 add = s.emit * uEmit * stepB;
        float a = 0.0;
        if (s.sigma > 1e-4) {
          a = 1.0 - exp(-s.sigma * stepB);
          add += a * s.rad;
        }
        cellAccum += cellTrans * add;
        cellTrans *= 1.0 - a;
        tPrev = tb;
        tb += stepB;
      }
      bool outOfSteps = used >= maxSteps && tb < tb1 && cellTrans > 0.02;
      #if CELL_DEBUG == 1
        if (outOfSteps) exhausted = max(exhausted, hero ? 1.0 : 0.5);
      #elif CELL_DEBUG == 2
        stepsAll += float(used);
        if (hero) stepsHero += float(used);
      #endif
      // Out of steps: analytically finish the far envelope so a cell never loses its back.
      if (outOfSteps) {
        vec3 dirRef = gHeroDeformed ? normalize(dirB / max(uHeroForm.xyz, vec3(0.35))) : dirB;
        for (int f = 1; f >= 0; f--) {
          if (gFd[f] > 0.0) continue;
          float rf = gR - (f == 1 ? gOff : (gKind == 2 ? WALL_H : 0.0));
          float te = capsuleIv(pLast, dirRef, gH, rf).y;
          if (te <= 0.0 || te > 10.0) continue;
          vec3 pe = pLast + dirRef * te;
          float body; vec3 rad, refl, n;
          filmLook(i, hero, f, pe, body, rad, refl, n);
          float sg = filmSig(f);
          float aa = 1.0 - exp(-body * 2.0 * sg * (sg > gSig ? 1.0 : gDensK) / max(abs(dot(n, dirB)), 0.25));
          cellAccum += cellTrans * (aa * rad + refl);
          cellTrans *= 1.0 - aa;
        }
      }
      float fogF = fogFactor(bestT);
      vec3 fogC = uFogColor;
      float salt = getCellSalt(i);
      if (salt >= 0.0) {
        vec3 k = mix(uSaltCool, uSaltWarm, salt);
        cellAccum *= k;
        fogC *= mix(vec3(1.0), k, 0.6);
      }
      cellAccum = mix(cellAccum, fogC * (1.0 - cellTrans), fogF);
      accum += trans * cellAccum;
      trans *= cellTrans;
      if (trans < 0.015) break;
    }
    #if CELL_DEBUG == 1
      gl_FragColor = exhausted > 0.75 ? vec4(1.0, 0.0, 0.0, 0.0) : exhausted > 0.25 ? vec4(0.0, 0.0, 1.0, 0.0) : vec4(accum, trans);
    #elif CELL_DEBUG == 2
      gl_FragColor = vec4(stepsAll / 1000.0, stepsHero / 1000.0, 0.0, 1.0);
    #else
      gl_FragColor = vec4(accum, trans);
    #endif
  }
`;

const compositeShader = {
  uniforms: {
    tScene: { value: null },
    tCells: { value: null },
    uScreenBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
  },
  vertexShader,
  fragmentShader: /* glsl */ `
    uniform sampler2D tScene;
    uniform sampler2D tCells;
    uniform vec4 uScreenBounds;
    varying vec2 vUv;
    void main() {
      vec4 sc = texture2D(tScene, vUv);
      if (vUv.x < uScreenBounds.x || vUv.x > uScreenBounds.z || vUv.y < uScreenBounds.y || vUv.y > uScreenBounds.w) {
        gl_FragColor = vec4(sc.rgb, 1.0);
        return;
      }
      vec4 cl = texture2D(tCells, vUv);
      gl_FragColor = vec4(sc.rgb * cl.a + cl.rgb, 1.0);
    }
  `,
};

// Module-level scratch objects & hoisted helpers (zero per-frame allocations).
const _center = new THREE.Vector3();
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

// Hoisted zero-alloc enzyme cluster packer (replaces per-frame drift/lobes/cr closures).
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

// Exact conservative projection of a world sphere into UV [0..1] bounds (zero allocation).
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
    this._bounds = [1, 1, 0, 0];
    this.resolutionScale = resolutionScale;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const C = (h) => new THREE.Color(h);
    const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
    this.uniforms = {
      tDepth: { value: null },
      tDna: { value: getDnaVolumeTexture() },
      uProjInv: { value: new THREE.Matrix4() },
      uViewInv: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uTime: clock.uTime,
      uPixelAngle: { value: 0.001 },
      uQuality: { value: 1 },
      uStepCap: { value: new THREE.Vector2(140, 56) },
      uScreenBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
      uCount: { value: 0 },
      uInv: { value: Array.from({ length: MAX_CELLS }, () => new THREE.Matrix4()) },
      uSphere: { value: v4(MAX_CELLS) },
      uGeom: { value: v4(MAX_CELLS) },
      uFlow: { value: v4(MAX_CELLS) },
      uTurnW: { value: v4(MAX_CELLS) },
      uTint: { value: Array.from({ length: MAX_CELLS }, () => new THREE.Color(1, 1, 1)) },
      uCellX: { value: v4(MAX_CELLS) },
      uCellS0: { value: new THREE.Vector4(-1, -1, -1, -1) },
      uCellS1: { value: new THREE.Vector4(-1, -1, -1, -1) },
      uHeroX: { value: new THREE.Vector4(0, 0, 0, 0.16) },
      uSqueezeN: { value: new THREE.Vector3(0, 1, 0) },
      uSaltWarm: { value: new THREE.Vector3(1.07, 1.03, 0.95) },
      uSaltCool: { value: new THREE.Vector3(0.95, 0.98, 1.03) },
      uHeroForm: { value: new THREE.Vector4(1, 1, 1, 0) },
      uHeroCoat: { value: new THREE.Vector4(0, 0, 0, 0) },
      uHeroHit: { value: new THREE.Vector4(0, 0, 1, 0) },
      uHero: { value: 0 },
      uDentC: { value: v4(MAX_DENTS) },
      uDentN: { value: v4(MAX_DENTS) },
      uDentP: { value: new THREE.Vector2(0, 0) },
      uDentB: { value: v4(MAX_DENTS) },
      uNucleoid: { value: new THREE.Vector4(0, 0, 0, 1) },
      uPlasmid: { value: new THREE.Vector4(0, 0, 0, 0.08) },
      uGranule: { value: v4(MAX_GRANULES) },
      uGranuleCount: { value: 0 },
      uTca: { value: new THREE.Vector4(0, 0, -0.5, 0.1) },
      uTcaAxis: { value: new THREE.Vector4(0, 0, 1, 0.5) },
      uTcaStream: { value: 1 },
      uTcaLobes: { value: v4(TCA_LOBES) },
      uGlyco: { value: new THREE.Vector4(0, 0, 0.45, 0.5) },
      uGlycoBound: { value: 0 },
      uGlycoLobes: { value: v4(GLYCO_LOBES) },
      uReceptor: { value: new THREE.Vector4(0, 0, 1, 0.2) },
      uReceptorR: { value: 0.14 },
      uRaft: { value: v4(MAX_RAFTS) },
      uRaftN: { value: Array.from({ length: MAX_RAFTS }, () => new THREE.Vector3(0, 0, 1)) },
      uRaftCount: { value: 0 },
      uVesicle: { value: v4(MAX_VESICLES) },
      uVesicleState: { value: v4(MAX_VESICLES) },
      uSunDir: { value: new THREE.Vector3(0.35, 1, 0.45).normalize() },
      uSunColor: { value: C(0xfff0d4) },
      uShearDir: envUniforms.uShearDir ?? { value: DEFAULT_SHEAR },
      uLight: envUniforms.uLight,
      uNight: envUniforms.uNight,
      uEmit: { value: 1.0 },
      uEnvEmit: envUniforms.uEmit,
      uSky: { value: C(0xd2ece4) },
      uDeep: { value: C(0x1a3e46) },
      uFogColor: { value: C(0x3d6e73) },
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
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader, defines: { CELL_DEBUG: 0 }, depthTest: false, depthWrite: false }));
    const compUniforms = THREE.UniformsUtils.clone(compositeShader.uniforms);
    compUniforms.uScreenBounds = this.uniforms.uScreenBounds;
    this.composite = new FullScreenQuad(new THREE.ShaderMaterial({ ...compositeShader, uniforms: compUniforms, depthTest: false, depthWrite: false }));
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
    const m = this.quad.material;
    if (m.defines.CELL_DEBUG !== d) {
      m.defines.CELL_DEBUG = d;
      m.needsUpdate = true;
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
    this.target.setSize(Math.max(1, Math.round(w * this.resolutionScale)), Math.max(1, Math.round(h * this.resolutionScale)));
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
    let hero = null;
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
      if (cell.kind === CELL_KIND.hero && !hero) hero = cell;
      else {
        cell._passDist = dist;
        list.push(cell);
      }
    }
    list.sort((a, b) => a._passDist - b._passDist);
    if (hero) list.unshift(hero);
    if (list.length > MAX_CELLS) list.length = MAX_CELLS;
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
    u.uHero.value = 0;
    const bounds = this._bounds;
    bounds[0] = 1; bounds[1] = 1; bounds[2] = 0; bounds[3] = 0;
    u.uCellS0.value.set(-1, -1, -1, -1);
    u.uCellS1.value.set(-1, -1, -1, -1);

    let n = 0;
    for (let idx = 0; idx < order.length; idx++) {
      const cell = order[idx];
      const body = cell.body;
      u.uInv.value[n].copy(body.matrixWorld).invert();
      _scale.setFromMatrixScale(body.matrixWorld);
      const scale = Math.max(_scale.x, _scale.y, _scale.z);
      _center.setFromMatrixPosition(body.matrixWorld);
      const sh = cell.shape;
      const isHero = cell.kind === CELL_KIND.hero && n === 0;
      const formV = isHero ? (cell.volume?.form ?? sh.uForm?.value) : null;
      const formExpand = formV ? Math.max(formV.x, formV.y, formV.z, 1) + 0.16 * (formV.w ?? 0) : 1;
      const cloakPad = isHero && cell.volume?.coat ? 0.12 * (cell.volume.coat.y ?? 0) : 0;
      const reach = ((cell.R + cell.H + 0.32 + sh.uFlowAmp.value + 0.35 * sh.uTurn.value.length() * (cell.R + cell.H) ** 2) * formExpand + cloakPad) * scale;
      u.uSphere.value[n].set(_center.x, _center.y, _center.z, reach);
      projectSphereBounds(cam, _center, reach, tanHalfX, tanHalfY, bounds);

      u.uGeom.value[n].set(cell.R, cell.H, cell.kind, scale);
      u.uFlow.value[n].set(sh.uFlowAmp.value, sh.uFlowSpeed.value, sh.uSeed.value, sh.uThrust.value);
      u.uTurnW.value[n].set(sh.uTurn.value.x, sh.uTurn.value.y, sh.uWobble.value, cell.volume?.protonGlow ?? 0.3);
      u.uTint.value[n].copy(cell.tint);
      const husk = cell.husk ? 1 : 0;
      u.uCellX.value[n].set(cell.wall ?? (cell.kind === CELL_KIND.rod ? 1 : 0), cell.pinch ?? 0, husk, husk ? (cell.split ?? 0) : (cell.ghost ?? 0));
      const salt = cell.salt ?? -1;
      if (n < 4) u.uCellS0.value.setComponent(n, salt);
      else u.uCellS1.value.setComponent(n - 4, salt);

      if (isHero) {
        u.uHero.value = 1;
        const sq = cell.squeeze;
        u.uHeroX.value.set(cell.mute ?? 0, sq?.depth ?? 0, sq?.offset ?? 0, sq?.width ?? 0.16);
        if (sq?.normal) u.uSqueezeN.value.copy(sq.normal);
        for (let k = 0; k < MAX_DENTS; k++) {
          u.uDentC.value[k].copy(sh.uDentC.value[k]);
          u.uDentN.value[k].copy(sh.uDentN.value[k]);
          u.uDentB.value[k].copy(sh.uDentB.value[k]);
        }
        u.uDentP.value.set(sh.uDentP.value[0] ?? 0, sh.uDentP.value[1] ?? 0);

        if (formV) u.uHeroForm.value.copy(formV);
        else u.uHeroForm.value.set(1, 1, 1, 0);

        const v = cell.volume;
        if (v?.coat) u.uHeroCoat.value.copy(v.coat);
        else u.uHeroCoat.value.set(cell.wall ?? 0, 0, 0, 0);

        if (v?.hit) u.uHeroHit.value.copy(v.hit);
        else u.uHeroHit.value.set(0, 0, 1, 0);

        if (v) this.heroUniforms(v);
      }
      n++;
    }
    u.uCount.value = n;
    if (n === 0 || bounds[2] <= bounds[0] || bounds[3] <= bounds[1]) {
      u.uScreenBounds.value.set(2, 2, -1, -1);
    } else {
      u.uScreenBounds.value.set(bounds[0], bounds[1], bounds[2], bounds[3]);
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
    u.uTca.value.set(tca.center.x, tca.center.y, tca.center.z, tca.radius);
    u.uTcaAxis.value.set(tca.axis.x, tca.axis.y, tca.axis.z, tca.activity ?? 0.5);
    u.uTcaStream.value = THREE.MathUtils.clamp(tca.stream ?? 1, 0, 1);
    let te = tca.enzymes;
    if (!te) {
      te = this._enz.get(tca) ?? defaultTcaEnzymes(tca);
      this._enz.set(tca, te);
    }
    packCompactLobes(te, TCA_LOBES, u.uTcaLobes.value, t, 0, null);

    let ge = v.glycolysisEnzymes;
    if (!ge) {
      ge = this._enz.get(v) ?? defaultGlycolysisEnzymes(v.glycolysis);
      this._enz.set(v, ge);
    }
    const bound = packCompactLobes(ge, GLYCO_LOBES, u.uGlycoLobes.value, t, 7, v.glycolysis);
    u.uGlyco.value.set(v.glycolysis.x, v.glycolysis.y, v.glycolysis.z, v.glycolysisActivity ?? 0.5);
    u.uGlycoBound.value = bound;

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
    for (let k = 0; k < MAX_VESICLES; k++) {
      const ves = v.vesicles?.[k];
      if (ves && ves.radius > 0) {
        u.uVesicle.value[k].set(ves.pos.x, ves.pos.y, ves.pos.z, ves.radius);
        u.uVesicleState.value[k].set(ves.glow ?? 0, ves.membrane ?? 1, ves.kind === 'protein' ? 1 : 0, 0);
      } else u.uVesicle.value[k].set(0, 0, 0, 0);
    }
  }

  render(renderer, writeBuffer, readBuffer) {
    this.updateUniforms();
    const u = this.uniforms;
    u.tDepth.value = readBuffer.depthTexture;
    const sb = u.uScreenBounds.value;

    if (u.uCount.value > 0 && sb.z > sb.x && sb.w > sb.y) {
      const tw = this.target.width, th = this.target.height;
      const dpr = renderer.getPixelRatio() || 1;
      const sx = Math.max(0, Math.floor(sb.x * tw) - 4);
      const sy = Math.max(0, Math.floor(sb.y * th) - 4);
      const ex = Math.min(tw, Math.ceil(sb.z * tw) + 4);
      const ey = Math.min(th, Math.ceil(sb.w * th) + 4);
      const sw = Math.max(0, ex - sx);
      const sh = Math.max(0, ey - sy);

      renderer.setRenderTarget(this.target);
      renderer.setScissorTest(false);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      if (sw > 0 && sh > 0) {
        renderer.setScissorTest(true);
        // Three.js WebGLRenderer.setScissor multiplies by its current pixelRatio and rounds.
        // Dividing target-pixel coordinates by dpr recovers exact target pixels at every DPR (0.75..2.0).
        renderer.setScissor(sx / dpr, sy / dpr, sw / dpr, sh / dpr);
        this.quad.render(renderer);
        renderer.setScissorTest(false);
      }
    }

    const cm = this.composite.material.uniforms;
    cm.tScene.value = readBuffer.texture;
    cm.tCells.value = this.target.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.composite.render(renderer);
  }

  dispose() {
    this.target.dispose();
    this.quad.dispose();
    this.composite.dispose();
  }
}
