import * as THREE from 'three';
import { envUniforms, envState } from './env-state.js';
import { clock, mulberry32 } from './materials.js';

// Real-life Alchemilla leaf dew-drop micro-landscape:
// 9 biologically authentic, discoverable, interactive micro-structures rendered in 9 InstancedMesh
// draw calls (<= 10 budget) and ~66k smooth photorealistic triangles, with frustum culling,
// proper bounding spheres, zero per-frame JS allocations, zero static fragment loops (fast FXC
// compilation), projected underwater caustics, wet-mount Nomarski DIC + SSS shaders, and Living
// Pulse coupling linked directly to envUniforms + clock.uTime from Dawn -> Noon -> Dusk -> Night.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------------------------------------
// Discovery Codex Metadata (9 authentic dew-drop micro-structures)
// ------------------------------------------------------------------------------------------------
export const DEW_CATALOG = [
  {
    id: 'spirogyra_algae',
    name: 'Spirogyra Algal Filament',
    latin: 'Spirogyra porticalis',
    category: 'dew',
    sizeUm: '10–40 µm wide · filaments',
    honesty: 'Codon staging',
    dateStamp: '~1.0 Ga · Charophyta',
    summary: 'Hyaline algal filaments threaded with helical emerald chloroplasts and starch pyrenoids.',
    ecology: 'Photosynthesises in daylight, enriching nearby water with dissolved O₂ and dappled shade.',
    gameplayTip: 'Swim beside sunlit fronds to recharge O₂ or soften midday UV; O₂ output stops at night.',
    dayActivity: 0.95,
    nightActivity: 0.15,
    dnaReward: 25,
    iconColor: '#2fa872',
    accentColor: '#7be4a8',
    knowledgeUnlocks: ['thylakoid_centre', 'redox_o2_sense'],
  },
  {
    id: 'leaf_trichome',
    name: 'Alchemilla Leaf Trichome',
    latin: 'Alchemilla mollis',
    category: 'dew',
    sizeUm: '10–18 µm diameter · glass hair',
    honesty: 'Established',
    dateStamp: '~130 Ma · Angiosperm epidermis',
    summary: 'Fluted epidermal glass hair of Lady’s mantle rising through the drop like carved crystal.',
    ecology: 'Waxy flutes hold the bead off the cuticle and carve crisp corridors of UV-safe shadow.',
    gameplayTip: 'Shelter behind a trichome at solar noon to cut UV exposure, or anchor with Type IV Pili.',
    dayActivity: 0.9,
    nightActivity: 0.4,
    dnaReward: 25,
    iconColor: '#8ad4cc',
    accentColor: '#d9f5f0',
    knowledgeUnlocks: ['uv_thermosense', 'carotenoid_shield'],
  },
  {
    id: 'pennate_diatom',
    name: 'Navicula Silica Diatom',
    latin: 'Navicula tripunctata',
    category: 'dew',
    sizeUm: '8–25 µm · silica frustule',
    honesty: 'Established',
    dateStamp: '~190 Ma · Bacillariophyta',
    summary: 'Boat-shaped opaline silica frustule etched with fine striae around paired olive plastids.',
    ecology: 'Epiphytic silica valves split light with faint iridescence and release daytime oxygen.',
    gameplayTip: 'Follow their prismatic shimmer for mild daytime O₂ enrichment, shade, or grapple anchors.',
    dayActivity: 0.9,
    nightActivity: 0.2,
    dnaReward: 25,
    iconColor: '#b7a954',
    accentColor: '#9ee8ea',
    knowledgeUnlocks: ['proteorhodopsin', 'spherical_microlens'],
  },
  {
    id: 'pollen_grain',
    name: 'Wildflower Pollen Grain',
    latin: 'Asteraceae / Plantago exine',
    category: 'dew',
    sizeUm: '15–45 µm · reticulate sphere',
    honesty: 'Established',
    dateStamp: '~130 Ma · Seed plants',
    summary: 'Amber sporopollenin sphere sculpted with reticulate ridges, spinules, and three furrows.',
    ecology: 'Hydrating grains leach free amino acids and sugars into the water, drawing foragers.',
    gameplayTip: 'Orbit drifting pollen for passive nutrients and to ambush foraging microbes.',
    dayActivity: 0.8,
    nightActivity: 0.6,
    dnaReward: 25,
    iconColor: '#e2a33a',
    accentColor: '#fad67c',
    knowledgeUnlocks: ['nutrient_noses', 'porin_enrichment'],
  },
  {
    id: 'leaf_fragment',
    name: 'Leaf Cuticle & Stoma Plate',
    latin: 'Alchemilla cuticle · stoma',
    category: 'dew',
    sizeUm: '20–60 µm · epidermal plate',
    honesty: 'Established',
    dateStamp: '~410 Ma · Vascular plants',
    summary: 'Interlocking epidermal pavement cells studded with paired emerald stomatal guard cells.',
    ecology: 'Lines the lower drop, weeping surface leachate while casting broad protective shadow.',
    gameplayTip: 'Use cuticle plates as lower-drop landmarks, midday UV shelter, and rich grazing ledges.',
    dayActivity: 0.85,
    nightActivity: 0.45,
    dnaReward: 30,
    iconColor: '#4c8f52',
    accentColor: '#98d683',
    knowledgeUnlocks: ['gliding_motility', 'secreted_hydrolase'],
  },
  {
    id: 'cellulose_fibre',
    name: 'Micro-Cellulose Fibre',
    latin: 'Cellulose microfibril',
    category: 'dew',
    sizeUm: '2–5 µm wide · 50–120 µm long',
    honesty: 'Established',
    dateStamp: '~450 Ma · Plant cell wall / cotton',
    summary: 'Twisted pearly ribbon of airborne plant cellulose spanning open currents across the drop.',
    ecology: 'Accumulates protein conditioning films that attract gliding cells and stalking predators.',
    gameplayTip: 'Ideal long-span anchors for fast, low-PMF Type IV Pili slingshots across open water.',
    dayActivity: 0.7,
    nightActivity: 0.5,
    dnaReward: 20,
    iconColor: '#cfd8d4',
    accentColor: '#f4efe6',
    knowledgeUnlocks: ['pili_grapple', 'flagellar_harpoon'],
  },
  {
    id: 'mineral_crystal',
    name: 'Quartz & Calcite Micro-Grain',
    latin: 'SiO₂ / CaCO₃ dust prism',
    category: 'dew',
    sizeUm: '4–14 µm · mineral prism',
    honesty: 'Established',
    dateStamp: '~4.4 Ga · Aeolian silicate dust',
    summary: 'Wind-carried quartz and calcite micro-prisms flashing sharp refractive glints in the dew.',
    ecology: 'Mineral faces bind trace iron and serve as stable optical landmarks in drifting currents.',
    gameplayTip: 'Read their sunlit flashes for orientation or use solid prisms to break predator chases.',
    dayActivity: 0.75,
    nightActivity: 0.7,
    dnaReward: 20,
    iconColor: '#b5d2e8',
    accentColor: '#ffffff',
    knowledgeUnlocks: ['gas_vesicles', 'hopanoid_stiffener'],
  },
  {
    id: 'air_bubble',
    name: 'Suspended Micro Air Bubble',
    latin: 'Entrained O₂ / N₂ pocket',
    category: 'dew',
    sizeUm: '6–20 µm · gas micro-sphere',
    honesty: 'Codon staging',
    dateStamp: 'Physical optics · Henry’s law',
    summary: 'Entrained gas sphere ringed by a dark total-internal-reflection band and sky mirror rim.',
    ecology: 'Diffuses dissolved O₂ day and night, forming vital oxygenated pockets in nocturnal anoxia.',
    gameplayTip: 'Seek bobbing bubbles at night to sustain aerobic respiration when dense crowds drain O₂.',
    dayActivity: 0.7,
    nightActivity: 1.0,
    dnaReward: 25,
    iconColor: '#69c2e6',
    accentColor: '#eaf9ff',
    knowledgeUnlocks: ['redox_o2_sense', 'atp_synthase_gear'],
  },
  {
    id: 'organic_detritus',
    name: 'Leaf Humus & Biofilm Veil',
    latin: 'EPS / humic flocculate',
    category: 'dew',
    sizeUm: '5–18 µm · gossamer floc',
    honesty: 'Established',
    dateStamp: '~3.5 Ga · Extracellular matrix',
    summary: 'Drifting gossamer veils of warm leaf humus and extracellular biofilm matrix in slow eddies.',
    ecology: 'Traps free peptides, cell debris, and eDNA, releasing nutrients as microbes pass through.',
    gameplayTip: 'Glide straight through biofilm veils to absorb nutrients and stalk drifting decomposers.',
    dayActivity: 0.65,
    nightActivity: 0.75,
    dnaReward: 20,
    iconColor: '#9e764d',
    accentColor: '#d9b583',
    knowledgeUnlocks: ['tethered_hydrolase', 'e_dna_resonance'],
  },
];

const CATALOG_MAP = new Map(DEW_CATALOG.map((c) => [c.id, c]));

const DEFAULT_SHEAR = { value: new THREE.Vector3(0.68, 0.56, 0.47).normalize() };
const DEFAULT_AMBIENT_DEPTH = { value: 0.35 };
const DEFAULT_BREATH = { value: 0.5 };
const DEFAULT_PULSE = { value: 0.0 };

// ------------------------------------------------------------------------------------------------
// Shared GLSL Environment, Wet-Mount Optics, Screen-Space Cotangent Frame & Projected Caustics
// (Zero loops anywhere in fragment shaders for rapid ANGLE/D3D11 FXC compilation!)
// ------------------------------------------------------------------------------------------------
const DEW_ENV_GLSL = /* glsl */ `
  uniform vec3 uSunDir, uSunColor, uSky, uMid, uDeep, uFog, uShearDir;
  uniform float uLight, uNight, uEmit, uTime, uAmbientDepth, uBreath, uPulse;

  float h12(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float vnoise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = h12(i);
    float b = h12(i + vec2(1.0, 0.0));
    float c = h12(i + vec2(0.0, 1.0));
    float d = h12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm2(vec2 p) {
    float v = 0.62 * vnoise2(p);
    v += 0.38 * vnoise2(p * 2.13 + vec2(17.3, -9.7));
    return v;
  }

  vec3 envDome(vec3 d) {
    float y = d.y;
    vec3 col = mix(uFog, uMid, smoothstep(-0.04, -0.36, y));
    col = mix(col, uDeep, smoothstep(-0.24, -0.86, y));
    col = mix(col, uSky, smoothstep(0.0, 0.48, y));
    float s = max(dot(d, uSunDir), 0.0);
    col += uSunColor * (pow(s, 36.0) * 0.34 + pow(s, 7.0) * 0.07) * (0.20 + 0.80 * uLight);
    return col;
  }

  vec3 safeRefract(vec3 I, vec3 N, float eta) {
    vec3 r = refract(I, N, eta);
    return dot(r, r) > 1e-4 ? normalize(r) : reflect(I, N);
  }

  float dewFog(float dist) {
    float f = 0.023 * dist;
    return 1.0 - exp(-f * f);
  }

  vec3 thinFilm(float cosT, float nm) {
    float s2 = 1.0 - cosT * cosT;
    float opd = 2.0 * 1.42 * nm * sqrt(max(1.0 - s2 / 2.0164, 0.0));
    return 0.5 + 0.5 * cos(6.2831853 * opd / vec3(640.0, 530.0, 450.0));
  }

  // Subtle Nomarski DIC oblique phase-relief without hard outlines or plastic specular spikes
  float dicRelief(vec3 n, float facing, float strength) {
    return dot(n, uShearDir) * strength * (0.36 + 0.64 * (1.0 - facing));
  }

  // Directional backlit subsurface scattering through chlorophyll, sporopollenin, or humic gel
  float backlitSSS(vec3 v, vec3 n, float facing) {
    float back = pow(max(dot(-v, uSunDir), 1e-4), 2.5);
    float wrap = clamp(dot(-n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    float breathGain = 0.92 + 0.14 * uBreath + 0.06 * uPulse;
    return (back * (0.28 + 0.72 * pow(max(1.0 - facing, 1e-4), 1.45)) + wrap * 0.16 * (1.0 - facing)) * (0.14 + 0.86 * uLight) * breathGain;
  }

  // Soft dielectric water-interface Fresnel (F0 = 0.025)
  float dielectricFresnel(float e) {
    return 0.025 + 0.34 * pow(max(e, 1e-4), 3.8);
  }

  // Hemisphere wet-mount fill + soft wrap solar diffuse
  vec3 wetMountLight(vec3 n) {
    vec3 hemi = mix(uDeep * (1.0 - 0.25 * uAmbientDepth), uSky * 1.14, n.y * 0.5 + 0.5);
    float wrap = clamp(dot(n, uSunDir) * 0.55 + 0.45, 0.0, 1.0);
    return hemi * 0.64 + uSunColor * wrap * (0.26 + 0.74 * uLight) * 0.80;
  }

  // Loop-free dual-wave projected underwater caustic net dancing across sunward biological surfaces
  vec3 projectedCaustic(vec3 wp, vec3 n) {
    float sunFace = smoothstep(0.02, 0.65, dot(n, uSunDir));
    if (sunFace <= 0.001) return vec3(0.0);
    vec3 su = abs(uSunDir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 sx = normalize(cross(su, uSunDir));
    vec3 sy = cross(uSunDir, sx);
    vec2 p = vec2(dot(wp, sx), dot(wp, sy)) * 0.62;
    float t1 = uTime * 0.40 + uBreath * 0.28;
    float w1 = sin(p.x * 1.42 + sin(p.y * 1.32 + t1) + t1 * 0.68);
    float w2 = sin(p.y * 1.54 - cos(p.x * 1.24 - t1 * 0.82) - t1 * 0.52);
    float w3 = sin((p.x - p.y) * 1.08 + cos((p.x + p.y) * 0.94 + t1 * 0.58));
    float r1 = clamp(1.0 - abs(w1 + w2) * 0.52, 0.0, 1.0);
    float r2 = clamp(1.0 - abs(w2 - w3) * 0.52, 0.0, 1.0);
    float net = max(r1 * r1 * r1, r2 * r2 * r2 * 0.84);
    float disp = sin(p.x * 2.4 + p.y * 1.9 + t1);
    vec3 tint = mix(vec3(1.0), vec3(1.0 + 0.14 * disp, 1.0, 1.0 - 0.16 * disp), 1.0 - uNight);
    float gain = sunFace * (0.16 + 0.24 * uLight) * (1.0 - 0.84 * uNight) * (0.90 + 0.20 * uBreath);
    return uSunColor * tint * net * gain;
  }

  // Screen-space cotangent frame (dFdx/dFdy) — zero world-up discontinuities or tangent swimming
  void cotangentFrame(vec3 n, vec3 p, vec2 uv, out vec3 T, out vec3 B) {
    vec3 dp1 = dFdx(p);
    vec3 dp2 = dFdy(p);
    vec2 duv1 = dFdx(uv);
    vec2 duv2 = dFdy(uv);
    vec3 dp2perp = cross(dp2, n);
    vec3 dp1perp = cross(n, dp1);
    vec3 t = dp2perp * duv1.x + dp1perp * duv2.x;
    vec3 b = dp2perp * duv1.y + dp1perp * duv2.y;
    float m2 = max(dot(t, t), dot(b, b));
    if (m2 < 1e-10) {
      vec3 up = abs(n.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      T = normalize(cross(up, n));
      B = cross(n, T);
    } else {
      float invmax = inversesqrt(m2);
      T = t * invmax;
      B = b * invmax;
    }
  }

  // UV-free Mikkelsen surface-gradient bump perturbation for seamless triplanar exine
  vec3 bumpFromHeight(vec3 p, vec3 n, float h, float scale) {
    vec3 dpdx = dFdx(p);
    vec3 dpdy = dFdy(p);
    vec3 r1 = cross(dpdy, n);
    vec3 r2 = cross(n, dpdx);
    float det = dot(dpdx, r1);
    vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    return normalize(abs(det) * n - grad * scale + n * 1e-5);
  }
`;

// Exact inverse-transpose normal helper + Brownian micro-tremble for InstancedMesh.
const INSTANCED_VERTEX_HEADER = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uBreath;
  uniform float uPulse;
  varying vec3 vWorld;
  varying vec3 vN;
  varying vec3 vLocal;
  varying vec2 vUv;
  varying float vSeed;
  varying float vDist;

  vec3 transformNormal(mat3 im, vec3 n) {
    vec3 invS2 = vec3(
      1.0 / max(dot(im[0], im[0]), 1e-6),
      1.0 / max(dot(im[1], im[1]), 1e-6),
      1.0 / max(dot(im[2], im[2]), 1e-6)
    );
    return normalize(mat3(modelMatrix) * (im * (n * invS2)));
  }

  vec3 microTremble(vec3 p, float seed, float t, float amp) {
    if (amp <= 0.0) return vec3(0.0);
    float s = seed * 6.2831853;
    float w1 = sin(t * 5.2 + p.y * 8.5 + p.x * 6.0 + s);
    float w2 = cos(t * 7.6 - p.z * 9.0 + p.y * 5.2 + s * 1.7);
    float w3 = sin(t * 6.3 + p.x * 7.2 - p.z * 6.8 + s * 2.3);
    return vec3(w1, w2 * 0.65, w3) * amp;
  }
`;

// Rigid / subtly asymmetric mineral crystal vertex shader with per-instance axial variation
// Passes analytical world-space prism c-axis (vAxisW) so crystalFragment never depends on wrapping atan2 UVs
const standardDewVertex = /* glsl */ `
  ${INSTANCED_VERTEX_HEADER}
  uniform float uTrembleAmp;
  varying vec3 vAxisW;
  void main() {
    vUv = uv;
    vSeed = aSeed;
    // Per-instance natural quartz/calcite asymmetry (elongation, subtle rhombohedral shear & facet skew)
    float s1 = aSeed * 2.0 - 1.0;
    float s2 = fract(aSeed * 7.31) * 2.0 - 1.0;
    vec3 p = position;
    p.x *= 1.0 + 0.14 * s1;
    p.z *= 1.0 - 0.12 * s2;
    p.y *= 1.0 + 0.16 * s2;
    p.x += p.y * 0.08 * s2;
    p.z += p.y * 0.07 * s1;
    vec3 nLoc = normalize(vec3(
      normal.x / (1.0 + 0.14 * s1),
      normal.y / (1.0 + 0.16 * s2) - normal.x * 0.08 * s2 - normal.z * 0.07 * s1,
      normal.z / (1.0 - 0.12 * s2)
    ));
    vLocal = p;
    p += microTremble(p, aSeed, uTime, uTrembleAmp);
    #ifdef USE_INSTANCING
      vec4 wp = modelMatrix * (instanceMatrix * vec4(p, 1.0));
      vN = transformNormal(mat3(instanceMatrix), nLoc);
      vAxisW = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * vec3(0.0, 1.0, 0.0)) + vec3(1e-6));
    #else
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vN = normalize(mat3(modelMatrix) * nLoc);
      vAxisW = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0) + vec3(1e-6));
    #endif
    vWorld = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vDist = max(-mv.z, 0.05);
    gl_Position = projectionMatrix * mv;
  }
`;

// Swaying vertex shader for Spirogyra algal filaments:
// Per-instance aSeed organic bend, twist, and thickness variation + Living Pulse current swell
// + inward local view ray for genuine cylindrical two-wall chloroplast parallax!
const algaeVertex = /* glsl */ `
  ${INSTANCED_VERTEX_HEADER}
  varying vec3 vLocalRay;
  void main() {
    vUv = uv;
    vSeed = aSeed;
    float h = clamp((position.y + 1.0) * 0.5, 0.0, 1.0);
    float sA = aSeed * 6.2831853;
    float sB = fract(aSeed * 3.73) * 2.0 - 1.0;
    float sC = fract(aSeed * 5.91) * 2.0 - 1.0;

    // Per-instance natural botanical curvature, twist & radial plumpness (no cloned barber-poles)
    float radScale = 0.86 + 0.28 * fract(aSeed * 2.41);
    float twistAng = h * (1.2 * sB) + sA;
    float ct = cos(twistAng), st = sin(twistAng);
    vec3 p = position;
    vec3 nLoc = normal;
    p.xz = mat2(ct, -st, st, ct) * (p.xz * radScale);
    nLoc.xz = mat2(ct, -st, st, ct) * nLoc.xz;

    float bendFreq = 1.25 + 0.55 * aSeed;
    float bendX = 0.72 * sB * sin(h * 3.14159265 * bendFreq + sA * 0.5) * h;
    float bendZ = 0.65 * sC * cos(h * 3.14159265 * (bendFreq * 0.85) - sA * 0.4) * h;
    float dBendX = 0.72 * sB * (sin(h * 3.14159265 * bendFreq + sA * 0.5) + h * 3.14159265 * bendFreq * cos(h * 3.14159265 * bendFreq + sA * 0.5)) * 0.5;
    float dBendZ = 0.65 * sC * (cos(h * 3.14159265 * (bendFreq * 0.85) - sA * 0.4) - h * 3.14159265 * (bendFreq * 0.85) * sin(h * 3.14159265 * (bendFreq * 0.85) - sA * 0.4)) * 0.5;

    float swayAmp = h * h * (0.90 + 0.22 * uBreath);
    float ph = uTime * (0.44 + 0.20 * aSeed) + sA;
    float dx = bendX + swayAmp * (0.68 * sin(ph + position.y * 1.35) + 0.24 * sin(ph * 1.55 - position.y * 1.9));
    float dz = bendZ + swayAmp * (0.56 * cos(ph * 0.80 + position.y * 1.15));
    float dxdY = dBendX + h * (0.68 * sin(ph + position.y * 1.35) + 0.48 * h * cos(ph + position.y * 1.35));
    float dzdY = dBendZ + h * (0.56 * cos(ph * 0.80 + position.y * 1.15) - 0.36 * h * sin(ph * 0.80 + position.y * 1.15));

    p += vec3(dx, 0.0, dz) + microTremble(position, aSeed, uTime, 0.006 * h);
    nLoc = normalize(nLoc - vec3(dxdY * nLoc.y * 0.38, -(dxdY * nLoc.x + dzdY * nLoc.z) * 0.38, dzdY * nLoc.y * 0.38));
    vLocal = p;

    #ifdef USE_INSTANCING
      mat3 instM = mat3(modelMatrix) * mat3(instanceMatrix);
      vec4 wp = modelMatrix * (instanceMatrix * vec4(p, 1.0));
      vN = transformNormal(mat3(instanceMatrix), nLoc);
      vec3 invS2 = vec3(
        1.0 / max(dot(instM[0], instM[0]), 1e-6),
        1.0 / max(dot(instM[1], instM[1]), 1e-6),
        1.0 / max(dot(instM[2], instM[2]), 1e-6)
      );
      vLocalRay = normalize(((wp.xyz - cameraPosition) * instM) * invS2 + vec3(1e-6));
    #else
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vN = normalize(mat3(modelMatrix) * nLoc);
      vLocalRay = normalize(((wp.xyz - cameraPosition) * mat3(modelMatrix)) + vec3(1e-6));
    #endif
    vWorld = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vDist = max(-mv.z, 0.05);
    gl_Position = projectionMatrix * mv;
  }
`;

// Multi-mode botanical current sway + analytical normal tilt + micro-tremble:
// Mode 0: cantilever trichome, Mode 1: undulating 3D leaf slab, Mode 2: bowed cellulose ribbon
const swayMicroVertex = /* glsl */ `
  ${INSTANCED_VERTEX_HEADER}
  uniform float uSwayMode;
  uniform float uSwayAmp;
  uniform float uTrembleAmp;
  void main() {
    vLocal = position;
    vUv = uv;
    vSeed = aSeed;
    vec3 p = position;
    vec3 nLoc = normal;
    float ph = uTime * (0.40 + 0.22 * aSeed) + aSeed * 6.2831853;
    float breathMul = 0.90 + 0.22 * uBreath;

    if (uSwayMode < 0.5) {
      // Cantilever trichome sway anchored at organic basal root (y = -1) with analytical normal tilt
      float h = clamp((position.y + 1.0) * 0.5, 0.0, 1.0);
      float w = h * h;
      float amp = uSwayAmp * breathMul;
      float aX = ph + position.y * 0.85;
      float aZ = ph * 0.84 + position.y * 0.78;
      p.x += w * amp * sin(aX);
      p.z += w * amp * 0.72 * cos(aZ);
      float dxdY = amp * (h * sin(aX) + 0.425 * w * cos(aX));
      float dzdY = amp * 0.72 * (h * cos(aZ) - 0.39 * w * sin(aZ));
      nLoc = normalize(nLoc - vec3(dxdY * nLoc.y, -(dxdY * nLoc.x + dzdY * nLoc.z), dzdY * nLoc.y) * 0.55);
      p += microTremble(position, aSeed, uTime, uTrembleAmp * h);
    } else if (uSwayMode < 1.5) {
      // Gently flexing 3D cuticle slab in slow currents with analytical surface normal tilt
      float r = length(position.xy);
      float amp = uSwayAmp * breathMul * (0.28 + 0.72 * r);
      float arg = ph + position.x * 1.65 + position.y * 1.35;
      p.z += sin(arg) * amp;
      float dzdx = cos(arg) * 1.65 * amp;
      float dzdy = cos(arg) * 1.35 * amp;
      nLoc = normalize(nLoc + vec3(-dzdx, -dzdy, 0.0) * 0.48);
      p += microTremble(position, aSeed, uTime, uTrembleAmp * (0.25 + 0.75 * r));
    } else {
      // Bowed cellulose ribbon flexing across mid-span with analytical normal tilt & frayed-end tremor
      float t = clamp((position.y + 1.0) * 0.5, 0.0, 1.0);
      float bow = sin(3.14159265 * t);
      float dbow = 1.5707963 * cos(3.14159265 * t);
      float endT = 1.0 - bow;
      float amp = uSwayAmp * breathMul;
      float ax = ph + t * 2.1;
      float az = ph * 0.85 - t * 1.9;
      p.x += bow * amp * sin(ax);
      p.z += bow * amp * 0.80 * cos(az);
      float dxdY = amp * (dbow * sin(ax) + bow * 1.05 * cos(ax));
      float dzdY = amp * 0.80 * (dbow * cos(az) + bow * 0.95 * sin(az));
      nLoc = normalize(nLoc - vec3(dxdY * nLoc.y, -(dxdY * nLoc.x + dzdY * nLoc.z), dzdY * nLoc.y) * 0.42);
      p += microTremble(position, aSeed, uTime, uTrembleAmp * (0.35 + 1.15 * endT));
    }

    #ifdef USE_INSTANCING
      vec4 wp = modelMatrix * (instanceMatrix * vec4(p, 1.0));
      vN = transformNormal(mat3(instanceMatrix), nLoc);
    #else
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vN = normalize(mat3(modelMatrix) * nLoc);
    #endif
    vWorld = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vDist = max(-mv.z, 0.05);
    gl_Position = projectionMatrix * mv;
  }
`;

// Gently bobbing + micro-quivering vertex shader (Navicula diatoms, pollen grains, micro air bubbles)
// Also exposes exact analytical world-space instance center (vCenter) for zero-facet bubble normals
// and subtle capillary surface-tension breathing oscillation on air bubbles (uCapillaryAmp > 0).
const bobVertex = /* glsl */ `
  ${INSTANCED_VERTEX_HEADER}
  uniform float uBobAmp;
  uniform float uTrembleAmp;
  uniform float uCapillaryAmp;
  varying vec3 vCenter;
  void main() {
    vLocal = position;
    vUv = uv;
    vSeed = aSeed;
    float ph = uTime * (0.62 + 0.30 * aSeed) + aSeed * 6.2831853;
    vec3 p = position;
    vec3 nLoc = normal;
    vec3 bobOff = vec3(cos(ph * 0.72) * uBobAmp * 0.45, sin(ph) * uBobAmp, 0.0);

    // Subtle capillary l=2 oblate/prolate surface-tension breathing for entrained micro air bubbles
    if (uCapillaryAmp > 0.0001) {
      float cap = uCapillaryAmp * (sin(uTime * 1.45 + aSeed * 6.2831) * 0.65 + (uBreath - 0.5) * 0.55 + uPulse * 0.25);
      float sY = 1.0 + cap;
      float sXZ = 1.0 - 0.5 * cap;
      p.xz *= sXZ;
      p.y *= sY;
      nLoc = normalize(vec3(nLoc.x / sXZ, nLoc.y / sY, nLoc.z / sXZ));
    }

    p += bobOff + microTremble(position, aSeed, uTime, uTrembleAmp);
    #ifdef USE_INSTANCING
      vec4 wp = modelMatrix * (instanceMatrix * vec4(p, 1.0));
      vCenter = (modelMatrix * (instanceMatrix * vec4(bobOff, 1.0))).xyz;
      vN = transformNormal(mat3(instanceMatrix), nLoc);
    #else
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vCenter = (modelMatrix * vec4(bobOff, 1.0)).xyz;
      vN = normalize(mat3(modelMatrix) * nLoc);
    #endif
    vWorld = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vDist = max(-mv.z, 0.05);
    gl_Position = projectionMatrix * mv;
  }
`;

// Billowing + analytical wave-normal tilt + edge-tremor vertex shader for gossamer biofilm veils
const detritusVertex = /* glsl */ `
  ${INSTANCED_VERTEX_HEADER}
  void main() {
    vLocal = position;
    vUv = uv;
    vSeed = aSeed;
    float ph = uTime * (0.44 + 0.22 * aSeed) + aSeed * 6.2831853;
    float rad = length(position);
    float isStrand = step(1.05, uv.y);
    float billowWeight = mix(smoothstep(0.10, 1.32, rad), clamp(uv.y - 1.1, 0.0, 1.0), isStrand);
    float breathMul = 0.88 + 0.24 * uBreath;

    // Slow current billowing wave + analytical partial derivatives for realistic undulating veil normals
    float argA = ph + position.x * 2.0 + position.z * 1.65;
    float argB = ph * 0.78 - position.y * 2.25 + position.x * 1.45;
    float waveA = sin(argA);
    float waveB = cos(argB);
    float dispN = (0.14 * waveA + 0.09 * waveB) * billowWeight * breathMul;
    vec3 billow = normal * dispN + vec3(0.08 * waveB, 0.06 * waveA, -0.07 * waveA) * billowWeight * breathMul;

    vec3 dWave = vec3(
      0.14 * 2.0 * cos(argA) - 0.09 * 1.45 * sin(argB),
      0.09 * 2.25 * sin(argB),
      0.14 * 1.65 * cos(argA)
    ) * billowWeight * breathMul;
    vec3 gradTan = dWave - normal * dot(dWave, normal);
    vec3 nLoc = normalize(normal - gradTan * 0.42);

    vec3 tremor = microTremble(position * 1.4, aSeed, uTime * 1.15, (0.015 + 0.016 * isStrand) * (0.25 + 0.75 * billowWeight));
    vec3 p = position + billow + tremor;

    #ifdef USE_INSTANCING
      vec4 wp = modelMatrix * (instanceMatrix * vec4(p, 1.0));
      vN = transformNormal(mat3(instanceMatrix), nLoc);
    #else
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vN = normalize(mat3(modelMatrix) * nLoc);
    #endif
    vWorld = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vDist = max(-mv.z, 0.05);
    gl_Position = projectionMatrix * mv;
  }
`;

// ------------------------------------------------------------------------------------------------
// 9 Wet-Mount Photorealistic Botanical & Optical Fragment Shaders (Zero Static Loops!)
// ------------------------------------------------------------------------------------------------

// 1. Spirogyra Algal Filaments: transparent hyaline cylindrical glass cell wall, internal two-wall
//    parallax helical emerald chloroplasts (front + far interior ribbons!), starch-ringed pyrenoids,
//    lenticular cross-wall septa, suspended central nucleus, projected caustics & chlorophyll SSS
const algaeFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal, vLocalRay;
  varying vec2 vUv;
  varying float vSeed, vDist;

  // Evaluates twin serrated helical chloroplast ribbons & pyrenoids at cylindrical angle th and axial t
  vec3 evalSpirogyraHelix(float th, float t, float seed, float septum) {
    float serA = 0.16 * sin(th * 7.0 + t * 54.0 + seed * 9.0) + 0.08 * cos(t * 94.0 - th * 5.0);
    float serB = 0.15 * sin(th * 6.0 - t * 48.0 + seed * 5.0);
    float freq = 22.0 + 6.2831 * fract(seed * 2.17);
    float helixA = sin(th * 2.0 + t * freq + seed * 6.2831) + serA;
    float helixB = sin(th * 2.0 + t * freq + 3.14159 + seed * 6.2831) + serB;
    float ribA = smoothstep(0.38, 0.70, helixA);
    float ribB = smoothstep(0.42, 0.74, helixB) * 0.90;
    float ribbon = clamp(max(ribA, ribB), 0.0, 1.0) * (1.0 - septum * 0.88);
    float ribCenter = smoothstep(0.70, 0.96, max(helixA, helixB)) * (1.0 - septum);
    float pyrWave = 0.5 + 0.5 * sin(t * 64.0 + th * 2.0 + seed * 12.0);
    float pyrCore = ribCenter * smoothstep(0.84, 0.96, pyrWave);
    float pyrRing = ribCenter * smoothstep(0.64, 0.84, pyrWave) * (1.0 - pyrCore * 0.65);
    return vec3(ribbon, pyrRing, pyrCore);
  }

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;
    float c = clamp(dot(n, v), 0.0, 1.0);
    float e = 1.0 - c;

    float th = vUv.x * 6.2831853;
    float t = vUv.y;

    // 4 smooth cellular compartments with pinched hyaline cross-wall septa
    float cellCoord = fract(t * 4.0);
    float distSeptum = min(cellCoord, 1.0 - cellCoord);
    float septum = 1.0 - smoothstep(0.012, 0.068, distSeptum);
    // Double-contour outer glass cellulose wall + subtle outer gelatinous mucilage halo
    float innerWall = smoothstep(0.46, 0.72, e) * (1.0 - smoothstep(0.78, 0.95, e));
    float outerWall = smoothstep(0.72, 0.96, e);

    // Front-wall & refracted far-wall chloroplast helices (true 3D cylindrical glass parallax!)
    vec3 rd = normalize(vLocalRay + vec3(1e-6));
    float frontInset = smoothstep(0.08, 0.34, c);
    vec3 frontH = evalSpirogyraHelix(th, t, vSeed, septum);
    float frontRib = frontH.x * frontInset;
    // Ray crosses translucent vacuole (chord ~ 2*c) to intersect the opposite cylinder wall
    float thBack = th + 3.14159265 * (0.42 + 0.58 * c) + rd.x * 0.35;
    float tBack = clamp(t + rd.y * 0.075 * c, 0.0, 1.0);
    float cellCoordBack = fract(tBack * 4.0);
    float sepBack = 1.0 - smoothstep(0.012, 0.068, min(cellCoordBack, 1.0 - cellCoordBack));
    vec3 backH = evalSpirogyraHelix(thBack, tBack, vSeed, sepBack);
    float backRib = backH.x * smoothstep(0.14, 0.42, c);

    // Suspended central cytoplasmic nucleus & radiating anchoring threads inside clear vacuole
    float nucThread = pow(max(c, 1e-4), 3.6) * (1.0 - frontRib * 0.70) * smoothstep(0.12, 0.32, distSeptum);
    float nucBead = exp(-pow((cellCoord - 0.5) * 9.5, 2.0)) * pow(max(c, 1e-4), 4.8) * (1.0 - frontRib * 0.55);

    // Screen-space cotangent normal perturbation along ridges, septa & pyrenoids (zero tangent swim)
    vec3 T, B;
    cotangentFrame(n, vWorld, vUv, T, B);
    float bumpH = frontRib * 0.16 - septum * 0.32 + frontH.y * 0.14 + innerWall * 0.12;
    vec3 nb = normalize(n + (T * cos(th * 2.0 + t * 24.0) + B * sin(t * 25.13)) * bumpH * 0.18);

    vec3 behind = envDome(-v);
    vec3 refr = envDome(safeRefract(-v, nb, 0.90));
    vec3 refl = envDome(reflect(-v, nb));
    vec3 lightCol = wetMountLight(nb);
    vec3 caust = projectedCaustic(vWorld, nb);

    // Crystal-clear hyaline vacuole -> veiled far-wall chloroplast -> crisp front-wall chloroplast
    vec3 vacuole = mix(behind, refr, 0.78) * vec3(0.84, 1.02, 0.94);
    vec3 chloroBase = mix(vec3(0.08, 0.36, 0.17), vec3(0.20, 0.56, 0.24), 0.40 + 0.60 * vSeed);
    vec3 farChloro = mix(vacuole, chloroBase * lightCol * 0.96, 0.66);
    farChloro += vec3(0.32, 0.50, 0.22) * backH.z * 0.35;

    vec3 frontChloro = mix(chloroBase, vec3(0.44, 0.76, 0.28), frontH.y * 0.65);
    frontChloro += vec3(0.46, 0.58, 0.26) * frontH.z * 0.78;
    frontChloro = frontChloro * lightCol * 1.16 + caust * 0.45;

    // Layer back to front through the clear hyaline cylinder
    vec3 body = mix(vacuole, farChloro, backRib * 0.58);
    body = mix(body, vec3(0.56, 0.80, 0.66) * lightCol, nucThread * 0.14 + nucBead * 0.34);
    body = mix(body, frontChloro, frontRib * 0.78);

    // Glassy double-contour cell wall & lenticular refractive cross-wall septa
    vec3 glassRim = refr * vec3(0.94, 1.08, 0.98) + uSky * 0.16 + caust * 0.35;
    body = mix(body, glassRim, clamp(septum * 0.54 + innerWall * 0.30, 0.0, 0.74));

    // Luminous chartreuse-emerald backlit chlorophyll SSS + sunlit caustics
    float sss = backlitSSS(v, nb, c);
    float totalRib = clamp(frontRib + backRib * 0.55, 0.0, 1.0);
    body += vec3(0.36, 0.80, 0.24) * sss * (0.34 + 0.72 * totalRib);
    body += caust * (0.28 + 0.34 * frontRib);

    // Nomarski DIC optical phase relief across cell wall & septa
    float dic = dicRelief(nb, c, 0.24 + 0.16 * septum + 0.10 * innerWall);
    body *= (1.0 + dic * 0.42);
    body += max(dic, 0.0) * vec3(0.28, 0.42, 0.36) * (0.28 + 0.72 * uLight);

    // Dark-field nocturnal photomicrography sheen on hyaline outer walls, septa & starch pyrenoids
    float dfNight = smoothstep(0.30, 0.90, uNight) * (0.88 + 0.16 * uBreath + 0.08 * uPulse);
    float dfRim = pow(max(e, 1e-4), 2.1);
    body += vec3(0.014, 0.068, 0.052) * (0.18 + 0.82 * totalRib) * dfNight * uEmit;
    body += vec3(0.16, 0.46, 0.42) * (outerWall * 0.62 + innerWall * 0.32 + septum * 0.48 + dfRim * 0.36) * dfNight * (0.55 + 0.45 * uEmit);
    body += vec3(0.24, 0.52, 0.34) * frontH.z * 0.42 * dfNight;

    // Outer translucent mucilage sheath & dielectric water-glass Fresnel
    float fres = dielectricFresnel(e);
    vec3 sheathCol = mix(behind, refl, 0.52) * vec3(0.92, 1.04, 0.98) + vec3(0.14, 0.36, 0.38) * dfRim * dfNight * 0.45;
    vec3 col = mix(body, sheathCol, clamp(fres + outerWall * 0.34, 0.0, 0.84));
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 2. Alchemilla Leaf Trichomes: towering 28x28 fluted glass epidermal hair rising from the dark
//    leaf floor below frame, with basal depth-haze feathering, cuticular micro-flutes & dark-field rim
const trichomeFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;

    float th = vUv.x * 6.2831853;
    float t = vUv.y;
    vec3 T, B;
    cotangentFrame(n, vWorld, vUv, T, B);

    // Cuticular longitudinal micro-flutes + fine microscopic epicuticular wax papillae
    float flutePhase = th * 10.0 + t * 3.8 + vSeed * 6.2831;
    float flute = sin(flutePhase);
    float fluteGrad = cos(flutePhase);
    vec2 papUv = vec2(vUv.x * 26.0 + vSeed * 5.0, t * 48.0);
    float p0 = vnoise2(papUv);
    float px = vnoise2(papUv + vec2(0.16, 0.0)) - p0;
    float py = vnoise2(papUv + vec2(0.0, 0.16)) - p0;
    vec3 nb = normalize(n + T * (0.095 * fluteGrad + 0.22 * px) + B * (0.18 * py));

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    vec3 behind = envDome(-v);
    vec3 bent = envDome(safeRefract(-v, nb, 0.82));
    vec3 refl = envDome(reflect(-v, nb));
    vec3 caust = projectedCaustic(vWorld, nb);

    // Subtle botanical chlorophyll-cellulose deepening toward the rooted epidermal base
    float basePedestal = smoothstep(0.28, 0.06, t);
    float rootFade = smoothstep(0.22, 0.0, t);
    float baseCells = smoothstep(0.10, 0.45, abs(sin(th * 6.0 + vSeed * 4.0)));
    vec3 celadon = mix(vec3(0.84, 0.97, 0.93), vec3(0.76, 0.93, 0.97), vSeed);
    vec3 pedTint = mix(vec3(0.40, 0.58, 0.48), vec3(0.54, 0.72, 0.58), baseCells);
    vec3 glassTint = mix(celadon, pedTint, basePedestal * 0.62);

    // Hollow inner optical lumen inside a thicker refracting glass wall
    float lumenCore = smoothstep(0.44, 0.88, c) * (1.0 - basePedestal * 0.55);
    float wallBand = smoothstep(0.20, 0.54, e) * (1.0 - smoothstep(0.68, 0.92, e));
    vec3 thru = mix(behind, bent, 0.84) * glassTint;
    thru *= 1.0 + 0.18 * lumenCore - 0.18 * wallBand + 0.05 * flute;
    thru += caust * (0.36 + 0.28 * lumenCore);

    // Backlit glass-fiber transmission + Nomarski DIC relief
    float sss = backlitSSS(v, nb, c);
    thru += mix(vec3(0.56, 0.84, 0.78), vec3(0.52, 0.70, 0.40), basePedestal) * sss * 0.44;
    float dic = dicRelief(nb, c, 0.28);
    thru *= (1.0 + dic * 0.44);
    thru += max(dic, 0.0) * (uSunColor * 0.18 + uSky * 0.22) * (0.25 + 0.75 * uLight);

    // Subtle pearlescent cuticular thin-film + dielectric water-glass Fresnel + nocturnal dark-field rim
    vec3 film = mix(vec3(1.0), thinFilm(c, 330.0 + 95.0 * flute), 0.20);
    float fres = 0.03 + 0.42 * pow(max(e, 1e-4), 3.6);
    vec3 col = mix(thru, mix(behind, refl * film, 0.64), fres);
    float dfNight = smoothstep(0.30, 0.90, uNight) * (0.88 + 0.16 * uBreath);
    col += vec3(0.14, 0.34, 0.40) * (pow(max(e, 1e-4), 2.2) * 0.62 + max(flute, 0.0) * pow(max(e, 1e-4), 1.5) * 0.16) * dfNight * (0.55 + 0.45 * uEmit);

    // Feather lower basal stalk smoothly into shadowed deep-water floor haze (zero floating stumps!)
    vec3 floorHaze = mix(behind, uDeep * 0.76, 0.42);
    col = mix(col, floorHaze, clamp(rootFade * 0.92, 0.0, 0.96));
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 3. Navicula Pennate Diatoms: 24x28 capitate frustule with epitheca/hypotheca girdle lip,
//    crisp punctate silica areolae/striae, axial raphe + central & polar nodules, DIC relief,
//    paired fucoxanthin golden-olive H-chloroplasts & dark-field opaline night shimmer
const diatomFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;

    vec3 T, B;
    cotangentFrame(n, vWorld, vUv, T, B);

    // Transverse silica costae + fine punctate areolae pores, bisected by axial raphe & nodules
    float ax = abs(vLocal.x);
    float ay = abs(vLocal.y);
    float girdleBand = smoothstep(0.24, 0.04, abs(vLocal.z));
    float rapheSlit = exp(-(vLocal.x * vLocal.x) / 0.0022) * smoothstep(0.92, 0.74, ay) * (1.0 - girdleBand * 0.75);
    float centralNodule = exp(-(vLocal.x * vLocal.x * 18.0 + vLocal.y * vLocal.y * 34.0));
    float polarNodules = exp(-(vLocal.x * vLocal.x * 28.0 + pow(ay - 0.86, 2.0) * 140.0));
    float striaArea = smoothstep(0.08, 0.20, ax) * smoothstep(0.92, 0.70, ay) * (1.0 - centralNodule * 0.88) * (1.0 - girdleBand * 0.55);

    // Radiate striae gently near central nodule; cross-modulate into crisp silica areolae punctae
    float striaPhase = vLocal.y * 68.0 + vLocal.x * vLocal.x * 5.2 * sign(vLocal.y);
    float punctaPhase = vLocal.x * 84.0 + vSeed * 10.0;
    float striae = 0.5 + 0.5 * sin(striaPhase);
    float punctae = 0.55 + 0.45 * sin(punctaPhase);
    float areola = striae * punctae;
    float striaSlope = cos(striaPhase) * punctae * striaArea;
    float rapheSlope = -vLocal.x * 16.0 * rapheSlit + sin(vLocal.z * 32.0) * girdleBand * 0.45;
    vec3 nb = normalize(n + B * (0.14 * striaSlope) + T * (0.12 * rapheSlope));

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    // Paired golden-olive H-shaped chloroplasts veiled inside the silica frustule
    vec2 pL = vec2((vLocal.x - 0.30) * 2.9, vLocal.y * 1.52);
    vec2 pR = vec2((vLocal.x + 0.30) * 2.9, vLocal.y * 1.52);
    float bridge = exp(-(vLocal.x * vLocal.x * 10.0 + vLocal.y * vLocal.y * 28.0)) * 0.52;
    float plastid = clamp(exp(-dot(pL, pL) * 2.2) + exp(-dot(pR, pR) * 2.2) + bridge, 0.0, 1.0) * (0.45 + 0.55 * c);

    // Crisp refractile chrysolaminarin oil droplets near capitate apices
    vec2 o1 = vec2(vLocal.x - 0.09, vLocal.y - 0.58);
    vec2 o2 = vec2(vLocal.x + 0.09, vLocal.y + 0.58);
    float oilDrop = clamp(exp(-dot(o1, o1) * 135.0) + exp(-dot(o2, o2) * 135.0), 0.0, 1.0);

    vec3 behind = envDome(-v);
    vec3 refr = envDome(safeRefract(-v, nb, 0.83));
    vec3 refl = envDome(reflect(-v, nb));
    vec3 caust = projectedCaustic(vWorld, nb);

    // Delicate nanostructured photonic opal silica iridescence
    vec3 irid = mix(vec3(1.0), thinFilm(c, 355.0 + 135.0 * vSeed + 65.0 * areola * striaArea), 0.30);
    vec3 glass = refr * irid * (0.92 + 0.16 * areola * striaArea);
    glass = mix(glass, glass * 0.74 + uSky * 0.18, clamp(rapheSlit * 0.48 + centralNodule * 0.36 + polarNodules * 0.32 + girdleBand * 0.24, 0.0, 0.72));

    vec3 plastidCol = mix(vec3(0.40, 0.36, 0.09), vec3(0.72, 0.55, 0.13), 0.35 + 0.65 * uLight);
    vec3 lightCol = wetMountLight(nb);
    vec3 body = mix(glass, plastidCol * lightCol * 1.15, plastid * 0.74);

    // Warm fucoxanthin backlit SSS + sunlit caustics + oil droplet phase lensing
    float sss = backlitSSS(v, nb, c);
    body += vec3(0.78, 0.62, 0.16) * sss * (0.28 + 0.72 * plastid);
    body += caust * (0.35 + 0.35 * areola * striaArea);
    body += vec3(0.96, 0.93, 0.68) * oilDrop * (0.44 + 0.48 * uLight);

    // Authentic Nomarski DIC optical relief across costae, raphe & girdle band
    float dic = dicRelief(nb, c, 0.34);
    body *= (1.0 + dic * 0.48);
    body += max(dic, 0.0) * (uSunColor * 0.16 + vec3(0.18, 0.28, 0.30)) * (0.22 + 0.78 * uLight);

    // Dark-field nocturnal opaline silica rim, nodules, raphe & punctate striae sheen
    float dfNight = smoothstep(0.30, 0.90, uNight) * (0.88 + 0.14 * uBreath + 0.08 * uPulse);
    float dfRim = pow(max(e, 1e-4), 2.1);
    float dfFeatures = clamp(rapheSlit * 0.45 + centralNodule * 0.42 + polarNodules * 0.48 + areola * striaArea * 0.24 + girdleBand * 0.28, 0.0, 1.0);
    body += vec3(0.10, 0.18, 0.12) * (plastid * 0.65 + oilDrop * 0.55) * dfNight * uEmit;
    body += irid * vec3(0.24, 0.52, 0.58) * (dfRim * 0.78 + dfFeatures * 0.36) * dfNight * (0.55 + 0.45 * uEmit);

    float fres = 0.05 + 0.44 * pow(max(e, 1e-4), 3.2);
    vec3 col = mix(body, refl * irid + vec3(0.18, 0.42, 0.48) * dfRim * dfNight * 0.38, fres * 0.82);
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 4. Wildflower Pollen Grains: detail-6 sculpted tricolporate furrows + protruding echinate
//    micro-spines + 512px mipmapped seamless triplanar exine map + UV-free Mikkelsen bump + SSS
const pollenFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  uniform sampler2D uPollenTex;
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;

    // Seamless triplanar sampling of the 512x512 mipmapped reticulate/echinate exine map
    vec3 dir = normalize(vLocal);
    vec3 w = pow(max(abs(dir), vec3(1e-4)), vec3(4.0));
    w /= max(w.x + w.y + w.z, 1e-4);
    float s = vSeed * 1.37;
    vec4 tx = texture2D(uPollenTex, dir.yz * 0.92 + vec2(s, s * 0.53));
    vec4 ty = texture2D(uPollenTex, dir.xz * 0.92 + vec2(s * 0.71, s));
    vec4 tz = texture2D(uPollenTex, dir.xy * 0.92 + vec2(s * 0.41, s * 0.83));
    vec4 tex = tx * w.x + ty * w.y + tz * w.z;

    // Recessed equatorial tricolporate germination furrows (colpi) + central germ pores
    float ang = atan(dir.z, dir.x);
    float eq = clamp(1.0 - dir.y * dir.y, 0.0, 1.0);
    float c3 = cos(3.0 * ang);
    float colpus = smoothstep(0.72, 0.96, c3) * pow(max(eq, 1e-4), 1.35);
    float germPore = smoothstep(0.88, 0.99, c3) * exp(-(dir.y * dir.y) * 14.0);

    float ridge = tex.r * (1.0 - colpus * 0.80);
    float ao = mix(tex.g, 0.48, colpus * 0.65 + germPore * 0.25);

    // Zero-seam, zero-swim UV-free surface-gradient micro-bump from 512px mipmapped heightfield
    vec3 nb = bumpFromHeight(vWorld, n, ridge, 0.58);

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    // Honey-amber sporopollenin: rich cavity lumens, luminous golden muri & sharp echinate tips
    vec3 lumenCol = mix(vec3(0.56, 0.32, 0.08), vec3(0.70, 0.44, 0.13), vSeed);
    vec3 murusCol = mix(vec3(0.95, 0.73, 0.28), vec3(1.0, 0.84, 0.42), vSeed);
    vec3 colpusCol = vec3(0.42, 0.24, 0.07);
    vec3 alb = mix(lumenCol, murusCol, smoothstep(0.16, 0.84, ridge));
    alb = mix(alb, colpusCol, clamp(colpus * 0.62 + germPore * 0.35, 0.0, 0.88));
    alb *= (0.56 + 0.48 * ao);

    vec3 col = alb * wetMountLight(nb) * 1.14;
    col += projectedCaustic(vWorld, nb) * (0.28 + 0.34 * ridge);

    // Rich honey-amber backlit sporopollenin SSS
    float sss = backlitSSS(v, nb, c);
    col += vec3(0.98, 0.58, 0.14) * sss * (0.48 + 0.54 * (1.0 - ridge * 0.35));

    // Nomarski DIC optical relief accentuating raised muri and echinate spinules
    float dic = dicRelief(nb, c, 0.28);
    col *= (1.0 + dic * 0.40);

    // Translucent nutrient-leachate exine rim + dark-field amber-ivory silhouette scatter at night
    vec3 behind = envDome(-v);
    float rimPow = pow(max(e, 1e-4), 2.2);
    float rimGlow = rimPow * (0.25 + 0.75 * uLight);
    float dfNight = smoothstep(0.30, 0.90, uNight) * (0.88 + 0.14 * uBreath);
    col += vec3(0.86, 0.64, 0.24) * rimGlow * 0.28;
    col += vec3(0.34, 0.26, 0.12) * (rimPow * 0.72 + ridge * 0.14) * dfNight * (0.55 + 0.45 * uEmit);
    col = mix(col, behind * 1.04, 0.40 * pow(max(e, 1e-4), 2.8));
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 5. Leaf Cuticle & Stoma Plates: delicate translucent backlit botanical glass epidermal slab with
//    crisp full-res interlocking jigsaw pavement cell walls, veiled spongy mesophyll glow, gentle
//    meandering veins, paired stomatal guard cells, capped specular (zero center star glare) & night rim
const leafFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  uniform sampler2D uLeafTex;
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;

    // Sample full-res 256x256 mipmapped interlocking epidermal jigsaw cell texture at large botanical scale
    // (~6-7 crisp glass-walled pavement cells across the cuticle slab — zero sponge stipple!)
    // Channels: R = smoothCellDome, G = crispAnticlinalWall, B = cellTintId, A = veiledMesophyll
    vec2 cellUv = vUv * 1.15 + vec2(vSeed * 1.37, vSeed * 0.79);
    vec4 ltex = texture2D(uLeafTex, cellUv);
    float cellDome = ltex.r;
    float cellWall = ltex.g;
    float cellId = ltex.b;
    float mesophyll = ltex.a;

    // Identify beveled 3D edge rim vs upper/lower epidermal faces from organic radial footprint
    float rad = length(p);
    float rimZone = smoothstep(0.76, 0.95, rad);
    float edgeFeather = 1.0 - smoothstep(0.86, 1.0, rad);

    // Gentle meandering vascular veins (domain-warped primary midrib + soft curved secondary veinlets)
    float wY = fbm2(p * 2.1 + vec2(vSeed * 5.1, 1.7)) - 0.5;
    float wX = fbm2(p * 2.3 + vec2(-2.3, vSeed * 4.3)) - 0.5;
    vec2 pw = p + vec2(wX, wY) * 0.14;
    float midX = pw.x - 0.14 * sin(pw.y * 2.3 + vSeed * 5.0);
    float mainVein = exp(-(midX * midX) / 0.0024);
    float branchCurve = abs(midX) * (0.86 + 0.18 * sin(abs(midX) * 4.0 + vSeed * 3.0));
    float b1 = abs((pw.y - 0.16) - branchCurve);
    float b2 = abs((pw.y + 0.30) - branchCurve * 0.90);
    float b3 = abs((pw.y - 0.50) - branchCurve * 1.05);
    float sideMask = smoothstep(0.03, 0.16, abs(midX));
    float sideVeins = (exp(-(b1 * b1) / 0.0011) + exp(-(b2 * b2) / 0.0010) + exp(-(b3 * b3) / 0.0009)) * sideMask;
    float vein = clamp(mainVein + sideVeins * 0.68, 0.0, 1.0);

    // Paired kidney-shaped stomatal guard cells packed with soft chloroplasts around recessed dark pore
    vec2 sPos1 = vec2(0.26 * sin(vSeed * 6.0 + 0.5), 0.18 * cos(vSeed * 5.0));
    vec2 sPos2 = vec2(-0.32 * cos(vSeed * 4.0), -0.26 * sin(vSeed * 7.0 + 1.0));
    vec2 sp1 = (p - sPos1) * vec2(4.4, 6.2);
    vec2 sp2 = (p - sPos2) * vec2(5.2, 7.2);
    float gOuter1 = 1.0 - smoothstep(0.62, 0.94, length(sp1));
    float gPore1 = 1.0 - smoothstep(0.14, 0.32, length(sp1 * vec2(1.05, 2.45)));
    float gSlit1 = exp(-(sp1.x * sp1.x) * 32.0) * (1.0 - smoothstep(0.45, 0.85, abs(sp1.y)));
    float guard1 = max(gOuter1 - gPore1 - gSlit1 * 0.45, 0.0);

    float gOuter2 = 1.0 - smoothstep(0.62, 0.94, length(sp2));
    float gPore2 = 1.0 - smoothstep(0.14, 0.32, length(sp2 * vec2(1.05, 2.45)));
    float gSlit2 = exp(-(sp2.x * sp2.x) * 32.0) * (1.0 - smoothstep(0.45, 0.85, abs(sp2.y)));
    float guard2 = max(gOuter2 - gPore2 - gSlit2 * 0.45, 0.0);

    float guard = clamp(guard1 + guard2, 0.0, 1.0) * (1.0 - rimZone);
    float pore = clamp(gPore1 + gPore2, 0.0, 1.0) * (1.0 - rimZone);
    float guardChloro = guard * smoothstep(0.56, 0.84, vnoise2(p * 26.0 + vSeed * 11.0));

    // Gentle optical normal perturbation using cotangent frame + smooth height slope (no center spike!)
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;
    float smoothH = cellDome * 0.24 - cellWall * 0.32 + vein * 0.34 + guard * 0.26 - pore * 0.32;
    vec3 nb = bumpFromHeight(vWorld, n, smoothH, 0.26);

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    vec3 behind = envDome(-v);
    vec3 refr = envDome(safeRefract(-v, nb, 0.88));
    vec3 lightCol = wetMountLight(nb);

    // Translucent botanical glass epidermis: refracted water shines through clear pavement vacuoles,
    // revealing veiled emerald-chartreuse mesophyll beneath razor-crisp anticlinal walls!
    vec3 cellGlass = mix(behind, refr, 0.78) * mix(vec3(0.42, 0.84, 0.62), vec3(0.54, 0.92, 0.68), cellId);
    vec3 mesoChloro = mix(vec3(0.08, 0.30, 0.16), vec3(0.22, 0.50, 0.22), 0.35 + 0.65 * mesophyll);
    vec3 interior = mix(cellGlass, mesoChloro * lightCol * 1.12, 0.48 + 0.22 * (1.0 - c));

    vec3 wallCol = mix(vec3(0.32, 0.72, 0.48), vec3(0.52, 0.88, 0.60), 0.35 + 0.65 * uLight) * lightCol * 1.18;
    vec3 veinCol = vec3(0.44, 0.72, 0.42) * lightCol * 1.15;
    vec3 guardCol = vec3(0.24, 0.58, 0.28) * lightCol * 1.15;

    vec3 col = mix(interior, wallCol, cellWall * 0.68);
    col = mix(col, veinCol, vein * 0.52);
    col = mix(col, guardCol, guard * 0.72);
    col += vec3(0.14, 0.38, 0.12) * guardChloro * (0.25 + 0.75 * uLight);
    col = mix(col, behind * 0.45 + vec3(0.01, 0.04, 0.04), pore * 0.86);
    col = mix(col, mix(refr * vec3(0.62, 0.94, 0.68), mesoChloro * lightCol, 0.36), rimZone * 0.56);

    // Soft backlit translucent leaf chlorophyll SSS (glowing warmly along walls, veins & beveled edge)
    float sss = backlitSSS(v, nb, c);
    col += vec3(0.32, 0.76, 0.24) * sss * (0.42 + 0.36 * cellWall + 0.38 * vein + 0.42 * rimZone);

    // Sunlit projected caustics dancing gently across the translucent cuticle
    col += projectedCaustic(vWorld, nb) * (0.34 + 0.20 * vein);

    // Subtle Nomarski DIC optical relief across crisp anticlinal walls and stomatal lips
    float dic = dicRelief(nb, c, 0.24 + 0.14 * cellWall);
    col *= (1.0 + dic * 0.36);

    // Soft sky reflection with capped solar hotspot so no harsh white center star-dot can appear
    vec3 reflSky = mix(uDeep, uSky, reflect(-v, nb).y * 0.5 + 0.5) * (0.55 + 0.45 * uLight);
    col = mix(col, reflSky, dielectricFresnel(e) * 0.56);

    // Dark-field nocturnal botanical rim sheen along crisp jigsaw walls, veins, stomata & slab edge
    float dfNight = smoothstep(0.30, 0.90, uNight) * (0.88 + 0.15 * uBreath + 0.07 * uPulse);
    float dfRim = pow(max(e, 1e-4), 2.1);
    col += vec3(0.14, 0.44, 0.36) * (cellWall * 0.48 + vein * 0.38 + guard * 0.42 + rimZone * 0.52 + dfRim * 0.46) * dfNight * (0.55 + 0.45 * uEmit);

    // Smooth fwidth-softened translucent margin dissolution into water
    float aaEdge = max(fwidth(rad), 0.015);
    float softMargin = smoothstep(1.0 + aaEdge, 0.86 - aaEdge, rad + (cellWall - 0.5) * 0.03);
    col = mix(behind, col, mix(0.58, 1.0, clamp(softMargin * (0.45 + 0.55 * edgeFeather), 0.0, 1.0)));
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 6. Micro-Cellulose Fibres: 14x44 smooth twisted flattened cellulose ribbon with collapsed lumen
//    crease, silky longitudinal microfibrils, soft feathered fibril tips & birefringent sheen
const fibreFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    float th = vUv.x * 6.2831853;
    float t = vUv.y;

    // Smooth fwidth-softened longitudinal microfibril tip dissolution (zero harsh binary discard)
    float endDist = min(t, 1.0 - t) / 0.13;
    float fibrilStrands = 0.5 + 0.5 * sin(th * 12.0 + vSeed * 19.0);
    float microNoise = vnoise2(vec2(vUv.x * 18.0 + vSeed * 7.0, t * 24.0));
    float fray = mix(fibrilStrands, microNoise, 0.42);
    float tipMask = smoothstep(0.0, 1.0, endDist + (fray - 0.48) * 0.65);

    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;
    vec3 T, B;
    cotangentFrame(n, vWorld, vUv, T, B);

    // Longitudinal microfibril normal striations running cleanly along the twisted ribbon
    float striaPhase = th * 14.0 + t * 9.0 + vSeed * 6.2831;
    float fibrils = 0.5 + 0.5 * sin(striaPhase);
    float fineFibrils = vnoise2(vec2(vUv.x * 28.0 + vSeed * 4.0, t * 16.0));
    vec3 nb = normalize(n + T * (0.13 * cos(striaPhase) + 0.09 * (fineFibrils - 0.5)));

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    vec3 behind = envDome(-v);
    vec3 refr = envDome(safeRefract(-v, nb, 0.89));
    vec3 refl = envDome(reflect(-v, nb));

    // Silky translucent ivory-celadon cellulose with subtle crystalline birefringence
    vec3 ivory = mix(vec3(0.76, 0.81, 0.76), vec3(0.91, 0.89, 0.83), fibrils * 0.65 + fineFibrils * 0.35);
    vec3 birefring = mix(vec3(1.0), thinFilm(c, 310.0 + 110.0 * fibrils), 0.24);
    vec3 body = mix(refr * ivory, ivory * wetMountLight(nb) * 1.12, 0.54) * birefring;

    // Warm translucent backlit SSS + sunlit caustics + Nomarski DIC striation relief
    float sss = backlitSSS(v, nb, c);
    body += vec3(0.78, 0.82, 0.72) * sss * 0.38;
    body += projectedCaustic(vWorld, nb) * 0.32;
    float dic = dicRelief(nb, c, 0.26);
    body *= (1.0 + dic * 0.40);

    // Dark-field nocturnal silver-ivory birefringent edge gleam
    float dfNight = smoothstep(0.30, 0.90, uNight) * (0.88 + 0.14 * uBreath);
    body += vec3(0.22, 0.36, 0.38) * (pow(max(e, 1e-4), 1.9) * 0.58 + fibrils * 0.14) * dfNight * (0.55 + 0.45 * uEmit);

    vec3 col = mix(body, mix(behind, refl * birefring, 0.58), dielectricFresnel(e));
    col = mix(behind, col, 0.22 + 0.78 * tipMask);
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 7. Quartz / Calcite Micro-Crystals: chamfered micro-bevel doubly-terminated asymmetric prism
//    with RGB birefringent dispersion, analytical c-axis growth striations (zero atan2 UV seam flip!),
//    milky inclusions & crisp bevel glints
const crystalFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal, vAxisW;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;

    // Analytical tangent-plane projection of world crystal c-axis (completely avoids atan2 UV wrap flip on -X faces!)
    vec3 bRaw = vAxisW - n * dot(vAxisW, n);
    float bLen = length(bRaw);
    vec3 B = bLen > 1e-4
      ? bRaw / bLen
      : normalize(cross(n, abs(n.x) < 0.90 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0)));

    // Horizontal quartz growth striations across prism shaft faces
    float shaftMask = smoothstep(0.66, 0.46, abs(vLocal.y));
    float striaPhase = vLocal.y * 56.0 + vSeed * 12.0;
    float striaSlope = cos(striaPhase) * shaftMask;
    vec3 nb = normalize(n + B * (0.06 * striaSlope));

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    vec3 behind = envDome(-v);
    // Subtle physical RGB prismatic dispersion through birefringent quartz/calcite (zero loops)
    vec3 refrR = safeRefract(-v, nb, 0.70);
    vec3 refrG = safeRefract(-v, nb, 0.725);
    vec3 refrB = safeRefract(-v, nb, 0.75);
    vec3 refr = vec3(envDome(refrR).r, envDome(refrG).g, envDome(refrB).b);
    vec3 refl = envDome(reflect(-v, nb));

    // Internal milky mineral inclusions & silicate veil fractures along refracted interior path
    vec2 incUv = vLocal.xy * 2.6 + refrG.xy * 0.42 + vec2(vSeed * 9.0, vLocal.z * 1.4);
    float milky = smoothstep(0.38, 0.80, fbm2(incUv)) * (0.45 + 0.55 * smoothstep(0.95, 0.2, abs(vLocal.y)));
    vec3 mineralTint = mix(vec3(0.91, 0.97, 1.0), vec3(0.97, 0.93, 0.99), smoothstep(0.35, 0.85, vSeed));
    vec3 prism = mix(vec3(1.0), thinFilm(c, 275.0 + 185.0 * vSeed), 0.30);

    vec3 interior = mix(refr * mineralTint, mix(uSky, uSunColor, 0.42) * 0.78, milky * 0.40);
    vec3 body = mix(interior, refl * prism, 0.14 + 0.58 * pow(max(e, 1e-4), 2.3));

    // Crisp crystalline prism bevel glints + sunlit caustics + DIC contrast
    float dic = dicRelief(nb, c, 0.24);
    body *= (1.0 + dic * 0.30);
    body += projectedCaustic(vWorld, nb) * 0.38;
    float spec = pow(max(dot(reflect(-v, nb), uSunDir), 0.0), 72.0);
    float broad = pow(max(dot(reflect(-v, nb), uSunDir), 0.0), 18.0) * 0.18;
    float shimmer = 0.80 + 0.20 * sin(uTime * 1.2 + vSeed * 20.0 + uBreath * 1.2);
    body += uSunColor * (spec + broad) * (0.62 + 0.85 * uLight) * shimmer;
    body += uSunColor * 0.14 * pow(max(e, 1e-4), 2.2) * (0.35 + 0.65 * uNight);

    vec3 col = mix(body, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 8. Suspended Micro Air Bubbles: 32x20 smooth sphere + EXACT analytical sphere normal
//    normalize(vWorld - vCenter) (zero polygon normal faceting!), authentic dark TIR ring,
//    warm prismatic anti-solar caustic crescent, meniscus Fresnel rim & capillary breath
const bubbleFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal, vCenter;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    // Exact analytical smooth sphere normal (completely eliminates vertex normal faceting)
    vec3 n = normalize(vWorld - vCenter + vec3(1e-6));
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;
    float c = clamp(dot(n, v), 0.0, 1.0);

    vec3 behind = envDome(-v);
    vec3 refl = envDome(reflect(-v, n));
    // Subtle chromatic dispersion across the air-water meniscus window
    vec3 refr = vec3(
      envDome(safeRefract(-v, n, 1.18)).r,
      envDome(safeRefract(-v, n, 1.20)).g,
      envDome(safeRefract(-v, n, 1.22)).b
    );

    // Real air-in-water optics (n_air/n_water = 0.75 -> critical cos theta_c ~ 0.66):
    // clear magnified lens window -> sharp dark TIR band -> crisp silver meniscus rim
    float tirRing = smoothstep(0.68, 0.50, c) * (1.0 - smoothstep(0.32, 0.16, c));
    float rimFresnel = smoothstep(0.35, 0.05, c);
    vec3 irid = mix(vec3(1.0), thinFilm(c, 350.0 + 90.0 * vSeed + 20.0 * uBreath), 0.22);

    vec3 centerCol = mix(behind, refr * 1.14, 0.82);
    vec3 darkTir = uDeep * 0.20 * (0.70 + 0.30 * uLight);
    vec3 col = mix(centerCol, darkTir, tirRing * 0.88);

    // Warm internal caustic crescent focused along the anti-solar inner TIR arc
    float antiSun = pow(max(dot(-n, uSunDir), 1e-4), 2.8);
    float causticArc = smoothstep(0.74, 0.44, c) * (1.0 - smoothstep(0.36, 0.18, c));
    col += uSunColor * vec3(1.10, 0.96, 0.76) * antiSun * causticArc * (0.30 + 0.78 * uLight) * (0.94 + 0.12 * uBreath);

    // Crisp meniscus Fresnel reflection rim
    col = mix(col, refl * irid * 1.08, rimFresnel * 0.92);

    // Crisp solar/lunar pinhole highlight + soft opposing internal meniscus bounce
    vec3 h = normalize(uSunDir + v);
    float spec = pow(max(dot(n, h), 0.0), 128.0);
    float bounce = pow(max(dot(-n, h), 0.0), 22.0) * 0.26;
    col += uSunColor * (spec * (1.10 + 1.20 * uLight) + bounce * (0.26 + 0.48 * uLight));

    // Subtle moonlit cyan O2 oasis rim glow at night breathing gently with Living Pulse
    col += vec3(0.08, 0.28, 0.36) * rimFresnel * uNight * uEmit * (0.90 + 0.20 * uBreath + 0.12 * uPulse);

    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 9. Organic Detritus — Multi-Layered Gossamer Biofilm / Pond Scum Veils:
//    10x8 undulating cupped sheets + 18x2 tapered sinuous EPS strands, domain-warped 2D FBM
//    alpha-perforated mucilage webs, uniform-flow cotangentFrame BEFORE discard (FXC X4121 clean!)
const detritusFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;
    float c = clamp(dot(n, v), 0.0, 1.0);
    float e = 1.0 - c;

    // Compute dFdx/dFdy cotangent basis in UNIFORM control flow BEFORE any discard (prevents FXC X4121 & edge sparkle!)
    vec3 T, B;
    cotangentFrame(n, vWorld, vUv, T, B);

    float isStrand = step(1.05, vUv.y);
    vec2 suv = isStrand > 0.5 ? vec2(vUv.x, clamp(vUv.y - 1.1, 0.0, 1.0)) : vUv;

    // Soft organic boundary fade strictly inside sheet & strand bounds
    float edgeMask;
    if (isStrand > 0.5) {
      float across = sin(3.14159265 * suv.x);
      float along = smoothstep(0.0, 0.16, suv.y) * smoothstep(1.0, 0.58, suv.y);
      edgeMask = across * along;
    } else {
      vec2 dc = (suv - 0.5) * 2.0;
      float r = length(dc);
      float ang = atan(dc.y, dc.x);
      float ruffle = 0.74 + 0.10 * sin(ang * 3.0 + vSeed * 6.28) + 0.05 * cos(ang * 5.0 - vSeed * 4.1);
      float boxFade = smoothstep(0.0, 0.20, min(min(suv.x, 1.0 - suv.x), min(suv.y, 1.0 - suv.y)));
      edgeMask = smoothstep(ruffle, ruffle * 0.20, r) * boxFade;
    }
    if (edgeMask < 0.01) discard;

    // Domain-warped 2D FBM mucilage web & fibrous humic/EPS strands (zero loops)
    vec2 baseCoord = isStrand > 0.5
      ? vec2(suv.x * 2.8 + vSeed * 5.0, suv.y * 7.5 + vSeed * 3.0)
      : (suv * 3.8 + vec2(vLocal.z * 0.65, vLocal.x * 0.55) + vec2(vSeed * 9.3, vSeed * 5.7));
    vec2 warp = vec2(
      fbm2(baseCoord + vec2(1.7, 3.2) + uTime * 0.03),
      fbm2(baseCoord + vec2(8.4, -2.1) - uTime * 0.025)
    );
    vec2 q = baseCoord + (warp - 0.5) * 1.45;
    float webFbm = fbm2(q);
    float fineFbm = vnoise2(q * 2.8 + warp * 1.6);

    // Fibrous EPS mucilage web ridges + lacy alpha perforations
    float epsStrand = pow(max(1.0 - abs(webFbm * 2.0 - 1.0), 1e-4), 2.4);
    float microFibers = pow(max(1.0 - abs(fineFbm * 2.0 - 1.0), 1e-4), 3.0);
    float veilDensity = clamp(webFbm * 0.68 + epsStrand * 0.58 + microFibers * 0.28, 0.0, 1.0);
    float perforation = smoothstep(0.24, 0.66, veilDensity * (0.72 + 0.45 * edgeMask));

    float strandThreads = 0.55 + 0.45 * sin(suv.x * 16.0 + warp.x * 5.0);
    float mask = mix(perforation, smoothstep(0.18, 0.72, strandThreads * (0.45 + 0.65 * webFbm)), isStrand) * edgeMask;
    if (mask < 0.02) discard;

    // Trapped microscopic phase-bright bacterial micro-colonies & mossy algal shreds
    float flocCore = smoothstep(0.48, 0.82, webFbm) * edgeMask;
    float colonies = smoothstep(0.74, 0.90, vnoise2(q * 9.5 + vec2(vSeed * 13.0, 2.4))) * flocCore;
    float algalShred = smoothstep(0.62, 0.85, vnoise2(q * 2.3 + vec2(4.1, vSeed * 7.0))) * (1.0 - isStrand);

    vec3 humicCol = mix(vec3(0.26, 0.18, 0.10), vec3(0.46, 0.33, 0.17), webFbm);
    vec3 epsCol = mix(vec3(0.56, 0.48, 0.30), vec3(0.72, 0.62, 0.40), epsStrand);
    vec3 algalCol = vec3(0.24, 0.40, 0.18);
    vec3 alb = mix(epsCol, humicCol, flocCore * 0.76);
    alb = mix(alb, algalCol, algalShred * 0.48);
    alb = mix(alb, vec3(0.84, 0.86, 0.68), colonies * 0.78);

    vec3 nb = normalize(n + (T * (warp.x - 0.5) + B * (warp.y - 0.5)) * 0.34);

    vec3 col = alb * wetMountLight(nb) * 1.15;
    col += projectedCaustic(vWorld, nb) * (0.28 + 0.22 * epsStrand);

    // Honeyed backlit SSS glowing through gossamer scum veils and EPS threads
    float sss = backlitSSS(v, nb, c);
    col += mix(vec3(0.92, 0.62, 0.22), vec3(0.62, 0.74, 0.28), algalShred * 0.5) * sss * (0.48 + 0.52 * epsStrand);

    float dic = dicRelief(nb, c, 0.25);
    col *= (1.0 + dic * 0.36);
    col += max(dic, 0.0) * vec3(0.32, 0.28, 0.20) * colonies * (0.4 + 0.6 * uLight);

    // Delicate nocturnal dark-field gleam on EPS mucilage threads & trapped micro-colonies
    float dfNight = smoothstep(0.30, 0.90, uNight) * (0.88 + 0.15 * uBreath);
    col += vec3(0.14, 0.24, 0.22) * (epsStrand * 0.42 + colonies * 0.85) * dfNight * (0.55 + 0.45 * uEmit);

    float fogFactor = dewFog(vDist);
    // Smooth pow(c, 1.4) grazing fold dissolution so intersecting veil sheets NEVER show X-creases
    float foldSoft = mix(pow(max(c, 1e-4), 1.4), 0.35 + 0.65 * pow(max(c, 1e-4), 0.75), isStrand);
    float alpha = mask * foldSoft * (0.28 + 0.36 * flocCore + 0.22 * epsStrand + 0.10 * pow(max(e, 1e-4), 1.5)) * (1.0 - fogFactor);
    alpha = clamp(alpha, 0.0, 0.78);
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// ------------------------------------------------------------------------------------------------
// Fast Procedural Botanical Texture Bakers (Mipmapped, Zero Fragment Voronoi Loops)
// ------------------------------------------------------------------------------------------------

// Pre-bakes a 512x512 seamless toroidal reticulate + echinate height/AO/normal DataTexture (~6 ms).
// Evaluates smooth Voronoi muri on a 128x128 toroidal grid then bilinearly upsamples 4x while
// fusing sharp 512px micro-echinate spinules and mipmaps for shimmer-free distance viewing.
function bakePollenTexture(size = 512) {
  const coarse = 128;
  const cMask = coarse - 1;
  const grid = 8;
  const mask = grid - 1;
  const rnd = mulberry32(90210);
  const fx = new Float32Array(grid * grid);
  const fy = new Float32Array(grid * grid);
  for (let i = 0; i < grid * grid; i++) {
    fx[i] = 0.14 + 0.72 * rnd();
    fy[i] = 0.14 + 0.72 * rnd();
  }

  const hBuf = new Float32Array(coarse * coarse);
  const aoH = new Float32Array(coarse * coarse);
  const invCoarseGrid = grid / coarse;

  for (let py = 0; py < coarse; py++) {
    const v = py * invCoarseGrid;
    const iy = v | 0;
    const dy0 = v - iy;
    const rowOff = py * coarse;
    const rM = ((iy - 1) & mask) << 3;
    const r0 = (iy & mask) << 3;
    const rP = ((iy + 1) & mask) << 3;
    for (let px = 0; px < coarse; px++) {
      const u = px * invCoarseGrid;
      const ix = u | 0;
      const dx0 = u - ix;
      const cM = (ix - 1) & mask;
      const c0 = ix & mask;
      const cP = (ix + 1) & mask;

      let f1 = 99, f2 = 99, f3 = 99;
      let ddx, ddy, d2, id;
      id = rM | cM; ddx = -1 + fx[id] - dx0; ddy = -1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f3 = f2; f2 = f1; f1 = d2; } else if (d2 < f2) { f3 = f2; f2 = d2; } else if (d2 < f3) f3 = d2;
      id = rM | c0; ddx = fx[id] - dx0; ddy = -1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f3 = f2; f2 = f1; f1 = d2; } else if (d2 < f2) { f3 = f2; f2 = d2; } else if (d2 < f3) f3 = d2;
      id = rM | cP; ddx = 1 + fx[id] - dx0; ddy = -1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f3 = f2; f2 = f1; f1 = d2; } else if (d2 < f2) { f3 = f2; f2 = d2; } else if (d2 < f3) f3 = d2;
      id = r0 | cM; ddx = -1 + fx[id] - dx0; ddy = fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f3 = f2; f2 = f1; f1 = d2; } else if (d2 < f2) { f3 = f2; f2 = d2; } else if (d2 < f3) f3 = d2;
      id = r0 | c0; ddx = fx[id] - dx0; ddy = fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f3 = f2; f2 = f1; f1 = d2; } else if (d2 < f2) { f3 = f2; f2 = d2; } else if (d2 < f3) f3 = d2;
      id = r0 | cP; ddx = 1 + fx[id] - dx0; ddy = fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f3 = f2; f2 = f1; f1 = d2; } else if (d2 < f2) { f3 = f2; f2 = d2; } else if (d2 < f3) f3 = d2;
      id = rP | cM; ddx = -1 + fx[id] - dx0; ddy = 1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f3 = f2; f2 = f1; f1 = d2; } else if (d2 < f2) { f3 = f2; f2 = d2; } else if (d2 < f3) f3 = d2;
      id = rP | c0; ddx = fx[id] - dx0; ddy = 1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f3 = f2; f2 = f1; f1 = d2; } else if (d2 < f2) { f3 = f2; f2 = d2; } else if (d2 < f3) f3 = d2;
      id = rP | cP; ddx = 1 + fx[id] - dx0; ddy = 1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f3 = f2; f2 = f1; f1 = d2; } else if (d2 < f2) { f3 = f2; f2 = d2; } else if (d2 < f3) f3 = d2;

      const d1 = Math.sqrt(f1);
      let te = (Math.sqrt(f2) - d1 - 0.022) * 6.8;
      te = te < 0 ? 0 : te > 1 ? 1 : te;
      const murus = 1 - te * te * (3 - 2 * te);

      let spine = 0;
      if (f3 - f1 < 0.34) {
        let ts = (Math.sqrt(f3) - d1 - 0.025) * 5.6;
        ts = ts < 0 ? 0 : ts > 1 ? 1 : ts;
        spine = 1 - ts * ts * (3 - 2 * ts);
      }

      const hv = murus * 0.66 + spine * 0.36;
      const idx = rowOff + px;
      hBuf[idx] = hv > 1 ? 1 : hv;
      const basin = d1 * 1.35;
      const ao = 0.32 + 0.68 * (murus * 0.66 + (basin > 1 ? 1 : basin) * 0.34);
      aoH[idx] = ao > 1 ? 1 : ao;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const sinTbl = new Float32Array(size);
  const cosTbl = new Float32Array(size);
  const sinFine = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const a = (i / size) * Math.PI * 36;
    sinTbl[i] = Math.sin(a);
    cosTbl[i] = Math.cos(a);
    sinFine[i] = Math.sin((i / size) * Math.PI * 72 + 0.8);
  }

  const scaleToCoarse = coarse / size;
  for (let py = 0; py < size; py++) {
    const cyF = py * scaleToCoarse;
    const cy0 = cyF | 0;
    const cy1 = (cy0 + 1) & cMask;
    const fyW = cyF - cy0;
    const fy0 = 1 - fyW;
    const r0 = cy0 * coarse;
    const r1 = cy1 * coarse;
    const row = py * size;
    const sy = sinTbl[py];
    const cy = cosTbl[py];
    const sfy = sinFine[py];
    for (let px = 0; px < size; px++) {
      const cxF = px * scaleToCoarse;
      const cx0 = cxF | 0;
      const cx1 = (cx0 + 1) & cMask;
      const fxW = cxF - cx0;
      const fx0 = 1 - fxW;

      const h00 = hBuf[r0 + cx0], h10 = hBuf[r0 + cx1];
      const h01 = hBuf[r1 + cx0], h11 = hBuf[r1 + cx1];
      const h = (h00 * fx0 + h10 * fxW) * fy0 + (h01 * fx0 + h11 * fxW) * fyW;
      const ao = (aoH[r0 + cx0] * fx0 + aoH[r0 + cx1] * fxW) * fy0 + (aoH[r1 + cx0] * fx0 + aoH[r1 + cx1] * fxW) * fyW;
      const gx = ((h10 - h00) * fy0 + (h11 - h01) * fyW) * 1.8;
      const gy = ((h01 - h00) * fx0 + (h11 - h10) * fxW) * 1.8;

      // Crisp 512px micro-echinate spinules perched along raised muri + fine sporopollenin wall grain
      const sx = sinTbl[px];
      const cx = cosTbl[px];
      const spinMask = h > 0.34 ? (h - 0.34) * 0.28 : 0;
      const spRaw = 0.5 + 0.5 * sx * sy;
      const spinSharp = spRaw * spRaw;
      const grain = (0.5 + 0.5 * sinFine[px] * sfy) * 0.04;
      const hv = h + spinSharp * spinMask + grain;
      const gx2 = (gx + cx * sy * spinMask * 1.8) * 0.5 + 0.5;
      const gy2 = (gy + sx * cy * spinMask * 1.8) * 0.5 + 0.5;

      const o = (row + px) << 2;
      data[o] = ((hv > 1 ? 1 : hv) * 255 + 0.5) | 0;
      data[o + 1] = (ao * 255 + 0.5) | 0;
      data[o + 2] = ((gx2 < 0 ? 0 : gx2 > 1 ? 1 : gx2) * 255 + 0.5) | 0;
      data[o + 3] = ((gy2 < 0 ? 0 : gy2 > 1 ? 1 : gy2) * 255 + 0.5) | 0;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Pre-bakes a full-resolution 256x256 seamless mipmapped botanical jigsaw epidermal cell texture
// (~5 ms, zero upsample blur!) so leafFragment runs with ZERO Voronoi loops and crisp glass walls.
// Channels: R = smoothCellDome, G = crispAnticlinalWall, B = cellTintId, A = softMesophyll.
function bakeLeafTexture(size = 256) {
  const grid = 5;
  const rnd = mulberry32(41417);
  const fx = new Float32Array(grid * grid);
  const fy = new Float32Array(grid * grid);
  const cid = new Float32Array(grid * grid);
  for (let i = 0; i < grid * grid; i++) {
    fx[i] = 0.18 + 0.64 * rnd();
    fy[i] = 0.18 + 0.64 * rnd();
    cid[i] = 0.25 + 0.55 * rnd();
  }

  const data = new Uint8Array(size * size * 4);
  const invSize = 1 / size;
  const twoPi = Math.PI * 2;

  for (let py = 0; py < size; py++) {
    const vn = py * invSize;
    const ay = vn * twoPi;
    const rowOff = py * size;
    const sinV2 = Math.sin(ay * 2.0 + 0.6);
    const cosV3 = Math.cos(ay * 3.0 - 0.8);
    for (let px = 0; px < size; px++) {
      const un = px * invSize;
      const ax = un * twoPi;
      // Graceful interlocking botanical jigsaw sinusoidal warp (100% toroidal-seamless)
      const wx = 0.24 * sinV2 + 0.11 * Math.cos((un - vn) * twoPi * 2.0) + 0.05 * cosV3;
      const wy = 0.24 * Math.cos(ax * 2.0 - 0.5) + 0.11 * Math.sin((un + vn) * twoPi * 2.0) + 0.05 * Math.sin(ax * 3.0 + 0.4);
      let u = un * grid + wx;
      let v = vn * grid + wy;
      u -= Math.floor(u / grid) * grid;
      v -= Math.floor(v / grid) * grid;

      const ix = u | 0;
      const iy = v | 0;
      const dx0 = u - ix;
      const dy0 = v - iy;
      const rM = (iy === 0 ? grid - 1 : iy - 1) * grid;
      const r0 = iy * grid;
      const rP = (iy === grid - 1 ? 0 : iy + 1) * grid;
      const cM = ix === 0 ? grid - 1 : ix - 1;
      const c0 = ix;
      const cP = ix === grid - 1 ? 0 : ix + 1;

      let f1 = 99, f2 = 99, bestId = 0.5;
      let ddx, ddy, d2, id;
      id = rM + cM; ddx = -1 + fx[id] - dx0; ddy = -1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f2 = f1; f1 = d2; bestId = cid[id]; } else if (d2 < f2) f2 = d2;
      id = rM + c0; ddx = fx[id] - dx0; ddy = -1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f2 = f1; f1 = d2; bestId = cid[id]; } else if (d2 < f2) f2 = d2;
      id = rM + cP; ddx = 1 + fx[id] - dx0; ddy = -1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f2 = f1; f1 = d2; bestId = cid[id]; } else if (d2 < f2) f2 = d2;
      id = r0 + cM; ddx = -1 + fx[id] - dx0; ddy = fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f2 = f1; f1 = d2; bestId = cid[id]; } else if (d2 < f2) f2 = d2;
      id = r0 + c0; ddx = fx[id] - dx0; ddy = fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f2 = f1; f1 = d2; bestId = cid[id]; } else if (d2 < f2) f2 = d2;
      id = r0 + cP; ddx = 1 + fx[id] - dx0; ddy = fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f2 = f1; f1 = d2; bestId = cid[id]; } else if (d2 < f2) f2 = d2;
      id = rP + cM; ddx = -1 + fx[id] - dx0; ddy = 1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f2 = f1; f1 = d2; bestId = cid[id]; } else if (d2 < f2) f2 = d2;
      id = rP + c0; ddx = fx[id] - dx0; ddy = 1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f2 = f1; f1 = d2; bestId = cid[id]; } else if (d2 < f2) f2 = d2;
      id = rP + cP; ddx = 1 + fx[id] - dx0; ddy = 1 + fy[id] - dy0; d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) { f2 = f1; f1 = d2; bestId = cid[id]; } else if (d2 < f2) f2 = d2;

      const edge = Math.sqrt(f2) - Math.sqrt(f1);
      // Razor-crisp translucent anticlinal emerald glass walls + gently vaulted smooth cell dome
      const wall = 1.0 - smoothstep(0.012, 0.056, edge);
      const dome = smoothstep(0.0, 0.24, edge);
      // Soft veiled sub-epidermal mesophyll mottling (low-contrast organic depth, never noisy stipple)
      const meso = 0.50 + 0.22 * Math.sin(ax * 4.0 + Math.cos(ay * 3.0)) * Math.cos(ay * 5.0 - Math.sin(ax * 3.0)) + 0.14 * Math.sin((ax + ay) * 7.0);

      const o = (rowOff + px) << 2;
      data[o] = (clamp(dome, 0, 1) * 255 + 0.5) | 0;
      data[o + 1] = (clamp(wall, 0, 1) * 255 + 0.5) | 0;
      data[o + 2] = (clamp(bestId, 0, 1) * 255 + 0.5) | 0;
      data[o + 3] = (clamp(meso, 0, 1) * 255 + 0.5) | 0;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------------------------------------------
// Procedural Photorealistic Botanical & Optical Geometry Builders (Welded Seam Normals!)
// ------------------------------------------------------------------------------------------------

// Averages vertex normals across the duplicate UV wrap column (ix=0 and ix=radial) so cylindrical
// and lathe meshes never show a hard vertical shading seam.
function weldUvSeamNormals(geo, radial, ringOffset, numRings) {
  const norm = geo.attributes.normal;
  if (!norm) return;
  const ringVerts = radial + 1;
  for (let iy = 0; iy < numRings; iy++) {
    const a = ringOffset + iy * ringVerts;
    const b = a + radial;
    const nx = norm.getX(a) + norm.getX(b);
    const ny = norm.getY(a) + norm.getY(b);
    const nz = norm.getZ(a) + norm.getZ(b);
    const inv = 1 / Math.max(Math.hypot(nx, ny, nz), 1e-6);
    norm.setXYZ(a, nx * inv, ny * inv, nz * inv);
    norm.setXYZ(b, nx * inv, ny * inv, nz * inv);
  }
  norm.needsUpdate = true;
}

// 1. Spirogyra closed rounded-dome S-curved filament with smooth pinched septa
//    (22 radial x 44 height steps = 1,892 tris, welded normals, closed hemispherical caps)
function buildAlgaeGeometry(radial = 22, heightSegs = 44) {
  const ringVerts = radial + 1;
  const rings = heightSegs - 1;
  const vertCount = 2 + rings * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  const spineX = (t) => 0.34 * Math.sin(t * Math.PI * 1.55);
  const spineZ = (t) => 0.22 * Math.cos(t * Math.PI * 1.25 - 0.45);

  // Closed hemispherical bottom & top apex vertices
  pos[0] = spineX(0); pos[1] = -1.0; pos[2] = spineZ(0); uv[0] = 0.5; uv[1] = 0;
  pos[3] = spineX(1); pos[4] = 1.0; pos[5] = spineZ(1); uv[2] = 0.5; uv[3] = 1;

  const capLen = 0.048;
  for (let iy = 0; iy < rings; iy++) {
    // Cluster 3 rings smoothly around each hemispherical barrel-cell cap for silky closed domes
    let t;
    if (iy === 0) t = 0.005;
    else if (iy === 1) t = 0.018;
    else if (iy === 2) t = 0.038;
    else if (iy === rings - 1) t = 0.995;
    else if (iy === rings - 2) t = 0.982;
    else if (iy === rings - 3) t = 0.962;
    else t = 0.062 + ((iy - 3) / Math.max(rings - 7, 1)) * 0.876;

    const y = t * 2 - 1;
    // Smooth pinched intercellular cross-wall septa dividing 4 barrel compartments (~10 rings/cell)
    const s = Math.sin(t * Math.PI * 4);
    const interiorMask = smoothstep(0.06, 0.14, t) * smoothstep(0.94, 0.86, t);
    const septumPinch = 1.0 - 0.145 * interiorMask * Math.exp(-(s * s) / 0.055);
    const bodyTaper = 1.0 - 0.08 * t * t;

    let capDome = 1.0;
    if (t < capLen) {
      const uCap = 1.0 - t / capLen;
      capDome = Math.sqrt(Math.max(1.0 - uCap * uCap, 0.02));
    } else if (t > 1.0 - capLen) {
      const uCap = 1.0 - (1.0 - t) / capLen;
      capDome = Math.sqrt(Math.max(1.0 - uCap * uCap, 0.02));
    }
    const r = bodyTaper * septumPinch * capDome;
    const cx = spineX(t);
    const cz = spineZ(t);

    for (let ix = 0; ix <= radial; ix++) {
      const u = ix / radial;
      const th = u * Math.PI * 2;
      const vi = 2 + iy * ringVerts + ix;
      pos[vi * 3] = cx + Math.cos(th) * r;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = cz + Math.sin(th) * r;
      uv[vi * 2] = u;
      uv[vi * 2 + 1] = t;
    }
  }

  for (let ix = 0; ix < radial; ix++) {
    indices.push(0, 2 + ix, 2 + ix + 1);
  }
  for (let iy = 0; iy < rings - 1; iy++) {
    for (let ix = 0; ix < radial; ix++) {
      const a = 2 + iy * ringVerts + ix;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const lastRing = 2 + (rings - 1) * ringVerts;
  for (let ix = 0; ix < radial; ix++) {
    indices.push(1, lastRing + ix + 1, lastRing + ix);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  weldUvSeamNormals(geo, radial, 2, rings);
  return geo;
}

// 2. Alchemilla arched epidermal glass trichome with closed rounded hyaline tip & organic flared
//    multicellular epidermal root rosette curving inward to close cleanly (28 x 28 = 1,512 tris)
function buildTrichomeGeometry(radial = 28, heightSegs = 28) {
  const ringVerts = radial + 1;
  const rings = heightSegs - 1;
  const vertCount = 2 + rings * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  // Closed root center underneath pedestal & closed rounded hyaline apex at tip
  pos[0] = 0; pos[1] = -1.04; pos[2] = 0; uv[0] = 0.5; uv[1] = 0;
  pos[3] = 0.62; pos[4] = 1.02; pos[5] = 0.08; uv[2] = 0.5; uv[3] = 1;

  for (let iy = 0; iy < rings; iy++) {
    let t, y, r;
    if (iy === 0) {
      // Closed lower root termination deeply below frame, feathered smoothly into water-floor haze
      t = 0.008;
      y = -1.02;
      r = 1.05;
    } else if (iy === 1) {
      t = 0.032;
      y = -0.94;
      r = 1.48;
    } else if (iy === 2) {
      t = 0.070;
      y = -0.86;
      r = 1.42;
    } else if (iy === rings - 1) {
      // Smooth rounded hyaline tip shoulder before closed apex
      t = 0.988;
      y = 0.985;
      r = 0.055;
    } else {
      t = 0.105 + ((iy - 3) / Math.max(rings - 5, 1)) * 0.855;
      y = t * 2 - 1;
      const pedestal = 0.44 * Math.exp(-Math.max(t - 0.06, 0) * 6.2);
      r = (1.0 - 0.84 * Math.pow(t, 0.86)) + pedestal;
    }

    const archX = 0.56 * t * t;
    const archZ = 0.18 * Math.sin(t * Math.PI * 0.85);
    const baseLobeAmp = 0.075 * Math.exp(-t * 7.5);
    const fluteAmp = 0.024 * smoothstep(0.04, 0.16, t) * smoothstep(0.99, 0.88, t);

    for (let ix = 0; ix <= radial; ix++) {
      const u = ix / radial;
      const th = u * Math.PI * 2;
      // 28 radial segs cleanly exceeds Nyquist for 10 cuticular flutes & 6 basal rosette lobes!
      const flute = 1.0 + fluteAmp * Math.cos(10 * th + t * 3.8) + baseLobeAmp * Math.cos(6 * th);
      const vi = 2 + iy * ringVerts + ix;
      pos[vi * 3] = archX + Math.cos(th) * r * flute;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = archZ + Math.sin(th) * r * flute;
      uv[vi * 2] = u;
      uv[vi * 2 + 1] = t;
    }
  }

  for (let ix = 0; ix < radial; ix++) {
    indices.push(0, 2 + ix, 2 + ix + 1);
  }
  for (let iy = 0; iy < rings - 1; iy++) {
    for (let ix = 0; ix < radial; ix++) {
      const a = 2 + iy * ringVerts + ix;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const lastRing = 2 + (rings - 1) * ringVerts;
  for (let ix = 0; ix < radial; ix++) {
    indices.push(1, lastRing + ix + 1, lastRing + ix);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  weldUvSeamNormals(geo, radial, 2, rings);
  return geo;
}

// 3. Navicula pennate silica frustule with cosine-clustered capitate apices, polar nodules,
//    and distinct overlapping epitheca/hypotheca girdle lip (24 x 28 = 1,296 tris, welded normals)
function buildDiatomGeometry(radial = 24, lengthSegs = 28) {
  const ringVerts = radial + 1;
  const rings = lengthSegs - 1;
  const vertCount = 2 + rings * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  pos[0] = 0; pos[1] = -1.0; pos[2] = 0; uv[0] = 0.5; uv[1] = 0;
  pos[3] = 0; pos[4] = 1.0; pos[5] = 0; uv[2] = 0.5; uv[3] = 1;

  for (let iy = 0; iy < rings; iy++) {
    // Cosine clustering packs 6 rings cleanly across each capitate neck & rounded polar nodule
    const frac = (iy + 1) / lengthSegs;
    const t = 0.5 - 0.5 * Math.cos(Math.PI * frac);
    const y = t * 2 - 1;
    const ay = Math.abs(y);
    const sinP = Math.sin(Math.PI * t);

    // Authentic Navicula silhouette: gentle pinch around |y|=0.75, rounded capitate knob at |y|=0.88
    const pinch = 1.0 - 0.18 * Math.exp(-Math.pow((ay - 0.75) / 0.10, 2));
    const capitate = 1.0 + 0.24 * Math.exp(-Math.pow((ay - 0.88) / 0.08, 2));
    const wx = Math.pow(sinP, 0.68) * pinch * capitate;
    const wz = 0.39 * Math.pow(sinP, 0.54) * (0.92 + 0.08 * capitate);

    for (let ix = 0; ix <= radial; ix++) {
      const u = ix / radial;
      const th = u * Math.PI * 2;
      const cosT = Math.cos(th);
      const sinT = Math.sin(th);
      // Epitheca (+Z half) slightly overhangs hypotheca (-Z half) along the girdle band lip
      const epiStep = 1.0 + 0.032 * smoothstep(-0.18, 0.22, sinT);
      const girdleBevel = 1.0 + 0.072 * Math.cos(th * 2) - 0.028 * Math.cos(th * 4);
      const vi = 2 + iy * ringVerts + ix;
      pos[vi * 3] = cosT * wx * girdleBevel * epiStep;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = sinT * wz * girdleBevel;
      uv[vi * 2] = u;
      uv[vi * 2 + 1] = t;
    }
  }

  for (let ix = 0; ix < radial; ix++) {
    indices.push(0, 2 + ix, 2 + ix + 1);
  }
  for (let iy = 0; iy < rings - 1; iy++) {
    for (let ix = 0; ix < radial; ix++) {
      const a = 2 + iy * ringVerts + ix;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const lastRing = 2 + (rings - 1) * ringVerts;
  for (let ix = 0; ix < radial; ix++) {
    indices.push(1, lastRing + ix + 1, lastRing + ix);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  weldUvSeamNormals(geo, radial, 2, rings);
  return geo;
}

// 4. Sculpted Wildflower Pollen Grain (Icosahedron detail 6 = 980 tris in Three r186) with 3 deep
//    tricolporate germination furrows + protruding conical echinate micro-spines & analytical normals
function pollenRadius(nx, ny, nz) {
  const ang = Math.atan2(nz, nx);
  const eq = Math.max(0, 1 - ny * ny);
  const c3 = Math.cos(3 * ang);
  const colpus = smoothstep(0.68, 0.96, c3) * Math.pow(eq, 1.35);
  const pore = smoothstep(0.86, 0.99, c3) * Math.exp(-(ny * ny) * 14);

  // Sculpted protruding echinate micro-spines breaking up the sphere silhouette outside colpi
  const w1 = Math.sin(nx * 13.5 + ny * 11.2) * Math.cos(nz * 12.8 - nx * 7.4);
  const w2 = Math.cos(ny * 14.9 - nz * 13.1 + nx * 8.6);
  const w3 = Math.sin(nz * 15.7 + nx * 12.1 - ny * 9.3);
  const spineBase = Math.max(0, w1 * 0.45 + w2 * 0.35 + w3 * 0.25);
  const echinate = (spineBase * 0.45 + spineBase * spineBase * spineBase * 0.85) * (1 - colpus * 0.88);
  return 1.0 - 0.155 * colpus - 0.040 * pore + 0.095 * echinate;
}

function buildPollenGeometry() {
  const geo = new THREE.IcosahedronGeometry(1, 6);
  const pos = geo.attributes.position;
  const norm = new Float32Array(pos.count * 3);
  const eps = 0.012;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const invL = 1 / Math.hypot(x, y, z);
    const nx = x * invL;
    const ny = y * invL;
    const nz = z * invL;

    const r0 = pollenRadius(nx, ny, nz);
    pos.setXYZ(i, nx * r0, ny * r0, nz * r0);

    let tx, ty, tz;
    if (Math.abs(ny) < 0.92) {
      const tl = 1 / Math.hypot(nz, nx);
      tx = nz * tl;
      ty = 0;
      tz = -nx * tl;
    } else {
      const tl = 1 / Math.hypot(nz, ny);
      tx = 0;
      ty = -nz * tl;
      tz = ny * tl;
    }
    const bx = ny * tz - nz * ty;
    const by = nz * tx - nx * tz;
    const bz = nx * ty - ny * tx;

    const p1x = nx + tx * eps, p1y = ny + ty * eps, p1z = nz + tz * eps;
    const l1 = 1 / Math.hypot(p1x, p1y, p1z);
    const r1 = pollenRadius(p1x * l1, p1y * l1, p1z * l1);
    const d1x = p1x * l1 * r1 - nx * r0;
    const d1y = p1y * l1 * r1 - ny * r0;
    const d1z = p1z * l1 * r1 - nz * r0;

    const p2x = nx + bx * eps, p2y = ny + by * eps, p2z = nz + bz * eps;
    const l2 = 1 / Math.hypot(p2x, p2y, p2z);
    const r2 = pollenRadius(p2x * l2, p2y * l2, p2z * l2);
    const d2x = p2x * l2 * r2 - nx * r0;
    const d2y = p2y * l2 * r2 - ny * r0;
    const d2z = p2z * l2 * r2 - nz * r0;

    let gx = d1y * d2z - d1z * d2y;
    let gy = d1z * d2x - d1x * d2z;
    let gz = d1x * d2y - d1y * d2x;
    if (gx * nx + gy * ny + gz * nz < 0) {
      gx = -gx; gy = -gy; gz = -gz;
    }
    const gl = 1 / Math.max(Math.hypot(gx, gy, gz), 1e-6);
    norm[i * 3] = gx * gl;
    norm[i * 3 + 1] = gy * gl;
    norm[i * 3 + 2] = gz * gl;
  }

  geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  return geo;
}

// 5. Leaf Cuticle & Stoma Slab: true 3D thin organic botanical slab with undulating curved upper
//    epidermis (36x9), curved lower epidermis (36x6), and beveled spongy mesophyll rim (1,080 tris)
//    whose silhouette naturally traces an irregular cellular margin (zero flat cutout cardboard!)
function buildLeafPlateGeometry() {
  const segs = 36;
  const topRings = 9;
  const botRings = 6;
  const pos = [];
  const uv = [];
  const indices = [];

  const outlineR = (ang) =>
    0.84 +
    0.075 * Math.sin(ang * 3.0 + 0.4) +
    0.048 * Math.cos(ang * 5.0 - 0.9) +
    0.026 * Math.sin(ang * 7.0 + 1.5);

  const midZ = (x, y) => {
    const r2 = x * x + y * y;
    return (
      0.14 * Math.sin(x * 1.75) +
      0.11 * Math.cos(y * 1.90) +
      0.045 * Math.sin((x + y) * 2.9) -
      0.12 * r2
    );
  };
  const halfThick = (rn) => 0.048 * (1.0 - 0.58 * rn * rn);

  // Top epidermis center + rings
  const topCenter = 0;
  pos.push(0, 0, midZ(0, 0) + halfThick(0));
  uv.push(0.5, 0.5);

  for (let ir = 1; ir <= topRings; ir++) {
    const rn = ir / topRings;
    for (let is = 0; is < segs; is++) {
      const ang = (is / segs) * Math.PI * 2;
      const rad = outlineR(ang) * rn;
      const x = Math.cos(ang) * rad * 1.04;
      const y = Math.sin(ang) * rad * 0.94;
      pos.push(x, y, midZ(x, y) + halfThick(rn));
      uv.push(x * 0.5 + 0.5, y * 0.5 + 0.5);
    }
  }
  for (let is = 0; is < segs; is++) {
    const j = (is + 1) % segs;
    indices.push(topCenter, 1 + is, 1 + j);
  }
  for (let ir = 1; ir < topRings; ir++) {
    const rA = 1 + (ir - 1) * segs;
    const rB = 1 + ir * segs;
    for (let is = 0; is < segs; is++) {
      const j = (is + 1) % segs;
      indices.push(rA + is, rB + is, rA + j, rB + is, rB + j, rA + j);
    }
  }
  const topOuter = 1 + (topRings - 1) * segs;

  // Curved lower epidermis center + rings
  const botCenter = pos.length / 3;
  pos.push(0, 0, midZ(0, 0) - halfThick(0));
  uv.push(0.5, 0.5);

  const botStart = botCenter + 1;
  for (let ir = 1; ir <= botRings; ir++) {
    const rn = ir / botRings;
    for (let is = 0; is < segs; is++) {
      const ang = (is / segs) * Math.PI * 2;
      const rad = outlineR(ang) * rn;
      const x = Math.cos(ang) * rad * 1.04;
      const y = Math.sin(ang) * rad * 0.94;
      pos.push(x, y, midZ(x, y) - halfThick(rn));
      uv.push(x * 0.5 + 0.5, y * 0.5 + 0.5);
    }
  }
  for (let is = 0; is < segs; is++) {
    const j = (is + 1) % segs;
    indices.push(botCenter, botStart + j, botStart + is);
  }
  for (let ir = 1; ir < botRings; ir++) {
    const rA = botStart + (ir - 1) * segs;
    const rB = botStart + ir * segs;
    for (let is = 0; is < segs; is++) {
      const j = (is + 1) % segs;
      indices.push(rA + is, rA + j, rB + is, rA + j, rB + j, rB + is);
    }
  }
  const botOuter = botStart + (botRings - 1) * segs;

  // Beveled translucent spongy-mesophyll perimeter rim connecting upper & lower epidermis
  for (let is = 0; is < segs; is++) {
    const j = (is + 1) % segs;
    const a = topOuter + is;
    const b = topOuter + j;
    const c = botOuter + is;
    const d = botOuter + j;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// 6. Micro-Cellulose Fibre: 14x44 smooth twisted flattened cellulose ribbon with collapsed lumen
//    crease, closed tapered frayed tips & welded normals (1,204 tris, zero sawtooth bowtie kinks!)
function buildFibreGeometry(radial = 14, lengthSegs = 44) {
  const ringVerts = radial + 1;
  const rings = lengthSegs - 1;
  const vertCount = 2 + rings * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  const spineX = (t) => 0.58 * Math.sin(t * Math.PI);
  const spineZ = (t) => 0.30 * Math.sin(t * Math.PI * 2);

  pos[0] = spineX(0); pos[1] = -1.0; pos[2] = spineZ(0); uv[0] = 0.5; uv[1] = 0;
  pos[3] = spineX(1); pos[4] = 1.0; pos[5] = spineZ(1); uv[2] = 0.5; uv[3] = 1;

  for (let iy = 0; iy < rings; iy++) {
    const t = (iy + 1) / lengthSegs;
    const y = t * 2 - 1;
    const cx = spineX(t);
    const cz = spineZ(t);
    // Smooth helical twist (~7.5 deg per length segment — silky continuous curve!)
    const twist = t * 5.8 + 0.55 * Math.sin(t * Math.PI * 2);
    const endTaper = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.92, t);
    const endSplay = 1.0 + 0.14 * Math.pow(Math.abs(y), 3.5);
    const widthScale = (0.14 + 0.86 * Math.sqrt(Math.max(endTaper, 0.01))) * endSplay;
    const thickScale = 0.10 + 0.90 * endTaper;
    const ct = Math.cos(twist);
    const st = Math.sin(twist);

    for (let ix = 0; ix <= radial; ix++) {
      const u = ix / radial;
      const th = u * Math.PI * 2;
      const cosT = Math.cos(th);
      const sinT = Math.sin(th);
      const lumenPinch = 1.0 - 0.30 * Math.exp(-cosT * cosT * 5.0);
      const rx = cosT * 1.14 * widthScale;
      const rz = sinT * 0.27 * lumenPinch * thickScale;
      const vi = 2 + iy * ringVerts + ix;
      pos[vi * 3] = cx + rx * ct - rz * st;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = cz + rx * st + rz * ct;
      uv[vi * 2] = u;
      uv[vi * 2 + 1] = t;
    }
  }

  for (let ix = 0; ix < radial; ix++) {
    indices.push(0, 2 + ix, 2 + ix + 1);
  }
  for (let iy = 0; iy < rings - 1; iy++) {
    for (let ix = 0; ix < radial; ix++) {
      const a = 2 + iy * ringVerts + ix;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const lastRing = 2 + (rings - 1) * ringVerts;
  for (let ix = 0; ix < radial; ix++) {
    indices.push(1, lastRing + ix + 1, lastRing + ix);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  weldUvSeamNormals(geo, radial, 2, rings);
  return geo;
}

// 7. Chamfered Micro-Bevel Doubly-Terminated Asymmetric Hexagonal Quartz Prism (144 flat-faceted
//    tris, non-indexed) — narrow 45-degree edge & shoulder bevels catch realistic crystal glints
function buildCrystalGeometry() {
  const sides = 6;
  const cols = sides * 2; // 6 main faces interleaved with 6 narrow vertical chamfer bevels
  const topTip = [0.06, 1.04, -0.04];
  const botTip = [-0.05, -0.96, 0.04];

  const baseAngles = [];
  const baseRadii = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    baseAngles.push(a);
    baseRadii.push(0.84 + 0.17 * (i % 2) + 0.05 * Math.cos(a * 2 + 0.6));
  }

  // Build 12 chamfered azimuthal vertices (pair of bevel offsets flanking each hexagonal corner)
  const bevelAng = 0.065;
  const ringPts = (rMul, yBase, yAlt, ox, oz) => {
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a0 = baseAngles[i];
      const r = baseRadii[i] * rMul;
      const y = yBase + yAlt * (i % 2);
      const aL = a0 - bevelAng;
      const aR = a0 + bevelAng;
      pts.push([Math.cos(aL) * r + ox, y, Math.sin(aL) * r + oz]);
      pts.push([Math.cos(aR) * r + ox, y, Math.sin(aR) * r + oz]);
    }
    return pts;
  };

  const topCrown = ringPts(0.54, 0.79, 0.035, 0.04, -0.02);
  const hiUpper = ringPts(0.955, 0.54, 0.045, 0.01, -0.005);
  const hiLower = ringPts(1.0, 0.465, 0.045, 0.0, 0.0);
  const loUpper = ringPts(0.965, -0.435, -0.045, 0.0, 0.0);
  const loLower = ringPts(0.92, -0.505, -0.045, -0.01, 0.005);
  const botCrown = ringPts(0.52, -0.75, -0.03, -0.03, 0.02);

  const verts = [];
  const uvs = [];
  const pushTri = (a, b, c) => {
    // Guarantee strictly outward winding relative to crystal center (0, 0, 0)
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const cx = a[0] + b[0] + c[0];
    const cy = a[1] + b[1] + c[1];
    const cz = a[2] + b[2] + c[2];
    const p1 = a, p2 = nx * cx + ny * cy + nz * cz >= 0 ? b : c, p3 = nx * cx + ny * cy + nz * cz >= 0 ? c : b;
    verts.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    uvs.push(
      Math.atan2(p1[2], p1[0]) / (Math.PI * 2) + 0.5, p1[1] * 0.5 + 0.5,
      Math.atan2(p2[2], p2[0]) / (Math.PI * 2) + 0.5, p2[1] * 0.5 + 0.5,
      Math.atan2(p3[2], p3[0]) / (Math.PI * 2) + 0.5, p3[1] * 0.5 + 0.5,
    );
  };

  const pushBand = (rTop, rBot) => {
    for (let i = 0; i < cols; i++) {
      const j = (i + 1) % cols;
      pushTri(rTop[i], rTop[j], rBot[i]);
      pushTri(rTop[j], rBot[j], rBot[i]);
    }
  };

  for (let i = 0; i < cols; i++) {
    const j = (i + 1) % cols;
    pushTri(topTip, topCrown[j], topCrown[i]);
  }
  pushBand(topCrown, hiUpper);
  pushBand(hiUpper, hiLower);
  pushBand(hiLower, loUpper);
  pushBand(loUpper, loLower);
  pushBand(loLower, botCrown);
  for (let i = 0; i < cols; i++) {
    const j = (i + 1) % cols;
    pushTri(botTip, botCrown[i], botCrown[j]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geo.computeVertexNormals();
  return geo;
}

// 9. Multi-Layered Gossamer Biofilm / Pond Scum Veils (624 tris per cluster):
//    3 undulating curved, cupped veil sheets (3 x 10x8 = 480 tris)
//    + 2 curling tapered sinuous EPS mucilage ribbons (2 x 18x2 = 144 tris).
function buildDetritusGeometry() {
  const pos = [];
  const uv = [];
  const indices = [];

  const rotEuler = new THREE.Euler();
  const rotMat = new THREE.Matrix4();
  const v = new THREE.Vector3();

  // Undulating organically cupped translucent veil sheet (10 x 8 quads = 160 tris)
  const addVeilSheet = (rx, ry, rz, sx, sy, rufflePhase, cupDepth, ox, oy, oz) => {
    const segX = 10;
    const segY = 8;
    const baseVert = pos.length / 3;
    rotEuler.set(rx, ry, rz);
    rotMat.makeRotationFromEuler(rotEuler);

    for (let iy = 0; iy <= segY; iy++) {
      const ty = iy / segY;
      const py = (ty * 2 - 1) * sy;
      for (let ix = 0; ix <= segX; ix++) {
        const tx = ix / segX;
        const px = (tx * 2 - 1) * sx;
        const r2 = px * px + py * py;
        const ruffle =
          0.22 * Math.sin(px * 1.9 + rufflePhase) * Math.cos(py * 1.75 - rufflePhase * 0.7) +
          0.11 * Math.sin((px - py) * 2.5 + rufflePhase * 1.3) +
          0.05 * Math.cos((px + py) * 3.4 - rufflePhase) -
          cupDepth * r2;
        v.set(px, py, ruffle).applyMatrix4(rotMat);
        pos.push(v.x + ox, v.y + oy, v.z + oz);
        uv.push(tx, ty);
      }
    }

    const row = segX + 1;
    for (let iy = 0; iy < segY; iy++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = baseVert + iy * row + ix;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
  };

  // Wispy curling tapered EPS mucilage ribbon strand (18 x 2 quads = 72 tris, gently cambered)
  // Encodes uv.y in [1.1, 2.1] so fragment shader recognizes strand mode cleanly
  const addEpsStrand = (rx, ry, rz, len, width, curlPhase) => {
    const segs = 18;
    const baseVert = pos.length / 3;
    rotEuler.set(rx, ry, rz);
    rotMat.makeRotationFromEuler(rotEuler);

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const u = t * 2 - 1;
      const cx = u * len;
      const cy = 0.28 * Math.sin(t * Math.PI * 1.5 + curlPhase) * (0.45 + 0.55 * Math.abs(u));
      const cz = 0.24 * Math.cos(t * Math.PI * 1.3 - curlPhase);
      const w = width * (0.18 + 0.82 * Math.sin(t * Math.PI));
      const twist = t * 2.8 + curlPhase;
      const ny = Math.cos(twist) * w;
      const nz = Math.sin(twist) * w;
      const camberY = -Math.sin(twist) * w * 0.22;
      const camberZ = Math.cos(twist) * w * 0.22;

      v.set(cx, cy - ny, cz - nz).applyMatrix4(rotMat);
      pos.push(v.x, v.y, v.z);
      uv.push(0, 1.1 + t);

      v.set(cx, cy + camberY, cz + camberZ).applyMatrix4(rotMat);
      pos.push(v.x, v.y, v.z);
      uv.push(0.5, 1.1 + t);

      v.set(cx, cy + ny, cz + nz).applyMatrix4(rotMat);
      pos.push(v.x, v.y, v.z);
      uv.push(1, 1.1 + t);
    }

    for (let i = 0; i < segs; i++) {
      const r0 = baseVert + i * 3;
      const r1 = r0 + 3;
      indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
      indices.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
    }
  };

  addVeilSheet(0.18, 0.10, -0.14, 1.38, 1.12, 0.4, 0.12, 0.0, 0.0, 0.0);
  addVeilSheet(1.04, 0.62, 0.45, 1.24, 1.02, 2.3, 0.11, 0.08, -0.05, 0.04);
  addVeilSheet(-0.96, -0.54, 0.78, 1.18, 0.94, 4.1, 0.11, -0.06, 0.06, -0.05);

  addEpsStrand(0.32, 0.48, -0.25, 1.65, 0.24, 0.8);
  addEpsStrand(-0.55, -0.92, 0.64, 1.48, 0.20, 3.1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeDewMaterial(vertexShader, fragmentShader, extraUniforms = {}, opts = {}) {
  const uniforms = {
    uTime: clock.uTime,
    uSunDir: envUniforms.uSunDir,
    uSunColor: envUniforms.uSunColor,
    uSky: envUniforms.uSky,
    uMid: envUniforms.uMid,
    uDeep: envUniforms.uDeep,
    uFog: envUniforms.uFog,
    uLight: envUniforms.uLight,
    uNight: envUniforms.uNight,
    uEmit: envUniforms.uEmit,
    uShearDir: envUniforms.uShearDir ?? DEFAULT_SHEAR,
    uAmbientDepth: envUniforms.uAmbientDepth ?? DEFAULT_AMBIENT_DEPTH,
    uBreath: envUniforms.uBreath ?? DEFAULT_BREATH,
    uPulse: envUniforms.uPulse ?? DEFAULT_PULSE,
    ...extraUniforms,
  };
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    depthWrite: opts.depthWrite ?? true,
  });
}

function triangleCountOf(geometry) {
  if (geometry.index) return geometry.index.count / 3;
  return geometry.attributes.position.count / 3;
}

// ------------------------------------------------------------------------------------------------
// DewWorld Class
// ------------------------------------------------------------------------------------------------
const SPAWN_CLEAR_RADIUS = 6.0;
const FLOAT_RECENTER_DIST = 38.0;
const LANDMARK_RECENTER_DIST = 46.0;
const _ORIGIN = new THREE.Vector3(0, 0, 0);

// Exact surface clearance from a reference point to a capsule segment or botanical plate disc.
// Writes the vector from refPt to the closest spine/disc point into outVec (zero allocations).
function exactSurfaceClearance(pos, axis, radius, halfHeight, isPlate, refPt, outVec) {
  const dx = pos.x - refPt.x;
  const dy = pos.y - refPt.y;
  const dz = pos.z - refPt.z;
  if (isPlate) {
    const h = dx * axis.x + dy * axis.y + dz * axis.z;
    const rx = dx - axis.x * h;
    const ry = dy - axis.y * h;
    const rz = dz - axis.z * h;
    const rLen = Math.hypot(rx, ry, rz);
    const edgeR = radius * 1.06;
    if (rLen > 1e-5) {
      const clampR = Math.min(rLen, edgeR);
      const scale = (rLen - clampR) / rLen;
      outVec.set(rx * scale + axis.x * h, ry * scale + axis.y * h, rz * scale + axis.z * h);
    } else {
      outVec.set(axis.x * h, axis.y * h, axis.z * h);
    }
    return Math.max(0, outVec.length() - 0.35);
  }
  if (halfHeight > 0) {
    // Closest point on capsule segment [pos - axis*hh, pos + axis*hh] to refPt
    const t = clamp(-(dx * axis.x + dy * axis.y + dz * axis.z), -halfHeight, halfHeight);
    outVec.set(dx + axis.x * t, dy + axis.y * t, dz + axis.z * t);
    return outVec.length() - radius;
  }
  outVec.set(dx, dy, dz);
  return outVec.length() - radius;
}

export class DewWorld {
  constructor(scene = null, { seed = 2026 } = {}) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'dew-world';

    this._rnd = mulberry32(seed);
    this._frame = 0;
    this._floatAccumDt = 0;

    // Reusable scratch objects (zero per-frame JS allocations)
    this._mat4 = new THREE.Matrix4();
    this._qTmp = new THREE.Quaternion();
    this._qSpin = new THREE.Quaternion();
    this._vTmp = new THREE.Vector3();
    this._axisY = new THREE.Vector3(0, 1, 0);
    this._auraOut = { oxygen: 0, nutrients: 0 };
    this._grapplePoint = new THREE.Vector3();
    this._grappleResult = {
      structure: null,
      id: '',
      catalogId: '',
      name: '',
      position: null,
      point: this._grapplePoint,
      dist: 0,
      score: 0,
    };

    // Built resources for clean disposal
    this._meshes = [];
    this._meshMap = new Map();
    this._dirtyMeshes = new Uint8Array(9);
    this._pollenTex = bakePollenTexture(512);
    this._leafTex = bakeLeafTexture(256);

    // Public flat array of all placed instances + pre-filtered fast lists
    this.structures = [];
    this._colliders = [];
    this._shades = [];
    this._auras = [];
    this._grappleables = [];
    this._floaters = [];
    this._landmarks = [];

    this._buildAll();

    if (this.scene) {
      this.scene.add(this.group);
    }
  }

  _buildAll() {
    const specs = [
      {
        catalogId: 'spirogyra_algae',
        count: 8,
        geometry: buildAlgaeGeometry(22, 44),
        material: makeDewMaterial(algaeVertex, algaeFragment),
        solid: true,
        floating: false,
        grappleable: true,
        photoO2: true,
        shadeOpacity: 0.72,
        heroic: [
          { pos: [-10.8, -4.2, 3.2], r: 0.36, hh: 4.8, tilt: [0.14, 0, -0.10] },
          { pos: [-17.2, -4.8, -1.8], r: 0.42, hh: 5.6, tilt: [-0.08, 0.5, 0.12] },
          { pos: [-8.6, -5.2, -8.5], r: 0.32, hh: 4.4, tilt: [0.10, 1.2, 0.08] },
        ],
        makeRandom: (rnd, p) => ({
          pos: p,
          r: 0.28 + rnd() * 0.18,
          hh: 3.4 + rnd() * 2.5,
          tilt: [(rnd() - 0.5) * 0.35, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.35],
        }),
        yRange: [-11.5, -1.5],
        rRange: [9.5, 27.5],
        shadeMul: 3.0,
        o2Rate: 0.26,
        nutrientRate: 0.02,
      },
      {
        catalogId: 'leaf_trichome',
        count: 7,
        geometry: buildTrichomeGeometry(28, 28),
        material: makeDewMaterial(swayMicroVertex, trichomeFragment, {
          uSwayMode: { value: 0.0 },
          uSwayAmp: { value: 0.10 },
          uTrembleAmp: { value: 0.004 },
        }),
        solid: true,
        floating: false,
        grappleable: true,
        photoO2: false,
        shadeOpacity: 0.96,
        heroic: [
          { pos: [-15.2, -7.8, -6.4], r: 1.35, hh: 16.5, tilt: [0.10, 0.4, -0.07] },
          { pos: [-21.0, -8.8, 6.8], r: 1.50, hh: 17.5, tilt: [-0.08, 1.8, 0.08] },
          { pos: [12.0, -7.8, -11.2], r: 1.25, hh: 16.0, tilt: [0.06, 2.5, 0.10] },
        ],
        makeRandom: (rnd, p) => ({
          pos: p,
          r: 1.05 + rnd() * 0.55,
          hh: 14.0 + rnd() * 4.5,
          tilt: [(rnd() - 0.5) * 0.20, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.20],
        }),
        yRange: [-11.5, -6.5],
        rRange: [12.5, 29.0],
        shadeMul: 2.35,
        o2Rate: 0,
        nutrientRate: 0,
      },
      {
        catalogId: 'pennate_diatom',
        count: 8,
        geometry: buildDiatomGeometry(24, 28),
        material: makeDewMaterial(bobVertex, diatomFragment, {
          uBobAmp: { value: 0.07 },
          uTrembleAmp: { value: 0.0025 },
          uCapillaryAmp: { value: 0.0 },
        }),
        solid: true,
        floating: false,
        grappleable: true,
        photoO2: true,
        shadeOpacity: 0.70,
        heroic: [
          { pos: [-9.6, 2.5, -2.4], r: 0.78, hh: 2.4, tilt: [0.45, 0.3, 1.15] },
          { pos: [-13.4, -1.0, 5.2], r: 0.86, hh: 2.7, tilt: [-0.35, 1.1, 0.82] },
          { pos: [7.8, 3.4, -7.2], r: 0.72, hh: 2.2, tilt: [0.22, 2.2, 1.32] },
        ],
        makeRandom: (rnd, p) => ({
          pos: p,
          r: 0.60 + rnd() * 0.36,
          hh: 1.7 + rnd() * 1.3,
          tilt: [(rnd() - 0.5) * 1.4, rnd() * Math.PI * 2, (rnd() - 0.5) * 1.4],
        }),
        yRange: [-8.0, 10.5],
        rRange: [9.5, 28.0],
        shadeMul: 1.9,
        o2Rate: 0.16,
        nutrientRate: 0.03,
      },
      {
        catalogId: 'pollen_grain',
        count: 6,
        geometry: buildPollenGeometry(),
        material: makeDewMaterial(bobVertex, pollenFragment, {
          uPollenTex: { value: this._pollenTex },
          uBobAmp: { value: 0.05 },
          uTrembleAmp: { value: 0.003 },
          uCapillaryAmp: { value: 0.0 },
        }),
        solid: true,
        floating: true,
        grappleable: true,
        photoO2: false,
        shadeOpacity: 0.85,
        heroic: [
          { pos: [-16.2, 4.1, 5.8], r: 1.65, hh: 0, tilt: [0.2, 0.5, 0.1] },
          { pos: [9.8, 5.2, -11.4], r: 1.45, hh: 0, tilt: [0.8, 1.2, 0.3] },
        ],
        makeRandom: (rnd, p) => ({
          pos: p,
          r: 1.15 + rnd() * 0.85,
          hh: 0,
          tilt: [rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI],
        }),
        yRange: [-7.5, 12.0],
        rRange: [10.5, 29.0],
        shadeMul: 1.55,
        o2Rate: 0,
        nutrientRate: 0.28,
      },
      {
        catalogId: 'leaf_fragment',
        count: 5,
        geometry: buildLeafPlateGeometry(),
        material: makeDewMaterial(swayMicroVertex, leafFragment, {
          uLeafTex: { value: this._leafTex },
          uSwayMode: { value: 1.0 },
          uSwayAmp: { value: 0.045 },
          uTrembleAmp: { value: 0.004 },
        }),
        solid: true,
        floating: false,
        grappleable: true,
        photoO2: true,
        shadeOpacity: 0.94,
        heroic: [
          { pos: [-15.2, -9.8, 7.6], r: 3.1, hh: 0.35, tilt: [-1.50, 0.45, 0.14] },
          { pos: [7.6, -10.6, -10.8], r: 3.4, hh: 0.35, tilt: [-1.52, -0.8, -0.14] },
        ],
        makeRandom: (rnd, p) => ({
          pos: p,
          r: 2.4 + rnd() * 1.35,
          hh: 0.35,
          tilt: [-1.48 + (rnd() - 0.5) * 0.38, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.32],
        }),
        yRange: [-14.5, -8.8],
        rRange: [13.0, 27.0],
        shadeMul: 1.45,
        o2Rate: 0.05,
        nutrientRate: 0.12,
        isPlate: true,
      },
      {
        catalogId: 'cellulose_fibre',
        count: 5,
        geometry: buildFibreGeometry(14, 44),
        material: makeDewMaterial(swayMicroVertex, fibreFragment, {
          uSwayMode: { value: 2.0 },
          uSwayAmp: { value: 0.20 },
          uTrembleAmp: { value: 0.007 },
        }),
        solid: true,
        floating: false,
        grappleable: true,
        photoO2: false,
        shadeOpacity: 0.62,
        heroic: [
          { pos: [-13.6, 1.8, -10.4], r: 0.38, hh: 7.4, tilt: [1.32, 0.55, 0.42] },
          { pos: [-4.5, -5.8, 12.2], r: 0.42, hh: 8.0, tilt: [1.48, -0.7, -0.25] },
        ],
        makeRandom: (rnd, p) => ({
          pos: p,
          r: 0.30 + rnd() * 0.16,
          hh: 5.8 + rnd() * 3.2,
          tilt: [1.1 + (rnd() - 0.5) * 0.7, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.8],
        }),
        yRange: [-10.0, 9.5],
        rRange: [14.5, 28.5],
        shadeMul: 1.8,
        o2Rate: 0,
        nutrientRate: 0.04,
      },
      {
        catalogId: 'mineral_crystal',
        count: 8,
        geometry: buildCrystalGeometry(),
        material: makeDewMaterial(standardDewVertex, crystalFragment, {
          uTrembleAmp: { value: 0.0 },
        }),
        solid: true,
        floating: false,
        grappleable: true,
        photoO2: false,
        shadeOpacity: 0.45,
        heroic: [
          { pos: [-8.8, -3.4, -5.8], r: 0.78, hh: 1.25, tilt: [0.35, 0.8, -0.28] },
          { pos: [4.8, -6.4, -9.2], r: 0.92, hh: 1.42, tilt: [-0.42, 2.1, 0.30] },
        ],
        makeRandom: (rnd, p) => {
          const r = 0.52 + rnd() * 0.58;
          return {
            pos: p,
            r,
            hh: r * (1.35 + rnd() * 0.45),
            tilt: [(rnd() - 0.5) * 1.4, rnd() * Math.PI * 2, (rnd() - 0.5) * 1.4],
          };
        },
        yRange: [-13.0, 2.5],
        rRange: [9.5, 27.5],
        shadeMul: 1.15,
        o2Rate: 0,
        nutrientRate: 0,
      },
      {
        catalogId: 'air_bubble',
        count: 6,
        geometry: new THREE.SphereGeometry(1, 32, 20),
        material: makeDewMaterial(bobVertex, bubbleFragment, {
          uBobAmp: { value: 0.12 },
          uTrembleAmp: { value: 0.002 },
          uCapillaryAmp: { value: 0.022 },
        }),
        solid: true,
        floating: true,
        grappleable: false,
        photoO2: false,
        shadeOpacity: 0,
        heroic: [
          { pos: [-11.2, 4.6, 1.6], r: 1.05, hh: 0, tilt: [0, 0, 0] },
          { pos: [-7.6, 3.5, -7.8], r: 0.84, hh: 0, tilt: [0, 0, 0] },
          { pos: [8.2, 4.8, 6.4], r: 1.18, hh: 0, tilt: [0, 0, 0] },
        ],
        makeRandom: (rnd, p) => ({
          pos: p,
          r: 0.68 + rnd() * 0.82,
          hh: 0,
          tilt: [0, 0, 0],
        }),
        yRange: [-3.5, 13.5],
        rRange: [9.0, 28.0],
        shadeMul: 0,
        o2Rate: 0.38,
        nutrientRate: 0,
      },
      {
        catalogId: 'organic_detritus',
        count: 8,
        geometry: buildDetritusGeometry(),
        material: makeDewMaterial(detritusVertex, detritusFragment, {}, {
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
        }),
        solid: false,
        floating: true,
        grappleable: false,
        photoO2: false,
        shadeOpacity: 0,
        renderOrder: 2,
        heroic: [
          { pos: [-10.2, 0.4, -4.4], r: 1.05, hh: 0, tilt: [0.3, 1.1, -0.2] },
          { pos: [-14.8, 2.4, 2.1], r: 1.28, hh: 0, tilt: [-0.4, 2.3, 0.5] },
          { pos: [2.4, -4.6, -8.4], r: 1.12, hh: 0, tilt: [0.2, 0.5, 0.6] },
        ],
        makeRandom: (rnd, p) => ({
          pos: p,
          r: 0.78 + rnd() * 0.82,
          hh: 0,
          tilt: [rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI],
        }),
        yRange: [-11.0, 10.5],
        rRange: [8.5, 28.5],
        shadeMul: 0,
        o2Rate: 0,
        nutrientRate: 0.24,
      },
    ];

    const rnd = this._rnd;
    const euler = new THREE.Euler();
    let totalTris = 0;

    for (let mIdx = 0; mIdx < specs.length; mIdx++) {
      const spec = specs[mIdx];
      const meta = CATALOG_MAP.get(spec.catalogId);
      const mesh = new THREE.InstancedMesh(spec.geometry, spec.material, spec.count);
      mesh.name = `dew_${spec.catalogId}`;
      mesh.frustumCulled = true;
      if (spec.renderOrder !== undefined) mesh.renderOrder = spec.renderOrder;

      const seeds = new Float32Array(spec.count);
      for (let i = 0; i < spec.count; i++) seeds[i] = rnd();
      spec.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));

      for (let i = 0; i < spec.count; i++) {
        let cfg;
        if (i < spec.heroic.length) {
          cfg = spec.heroic[i];
        } else {
          const placed = this._pickClearPosition(spec.rRange[0], spec.rRange[1], spec.yRange[0], spec.yRange[1], spec.solid ? 2.4 : 1.0);
          cfg = spec.makeRandom(rnd, placed);
        }

        const position = new THREE.Vector3(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
        euler.set(cfg.tilt[0], cfg.tilt[1], cfg.tilt[2]);
        const quat = new THREE.Quaternion().setFromEuler(euler);
        const axis = (spec.isPlate ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0))
          .applyQuaternion(quat)
          .normalize();

        // Enforce strict >= 6 µm spawn clearance around origin for BOTH center AND full capsule
        // segment / botanical plate extent (fixes long tilted fibres/trichomes impaling the hero!)
        const minCenterDist = SPAWN_CLEAR_RADIUS + cfg.r;
        const dist0 = position.length();
        if (dist0 < minCenterDist) {
          if (dist0 > 1e-4) position.multiplyScalar(minCenterDist / dist0);
          else position.set(-minCenterDist, 0, 0);
        }
        const minSurfClear = SPAWN_CLEAR_RADIUS + 0.5;
        const surfDist = exactSurfaceClearance(position, axis, cfg.r, cfg.hh, !!spec.isPlate, _ORIGIN, this._vTmp);
        if (surfDist < minSurfClear) {
          const pushNeed = minSurfClear - surfDist;
          if (this._vTmp.lengthSq() > 1e-5) {
            this._vTmp.normalize();
          } else {
            this._vTmp.copy(position).normalize();
            if (this._vTmp.lengthSq() < 1e-5) this._vTmp.set(-1, 0, 0);
          }
          position.addScaledVector(this._vTmp, pushNeed);
        }

        const scale = spec.isPlate
          ? new THREE.Vector3(cfg.r, cfg.r * 0.86, cfg.r * 0.65)
          : new THREE.Vector3(cfg.r, cfg.hh > 0 ? cfg.hh : cfg.r, cfg.r);

        this._mat4.compose(position, quat, scale);
        mesh.setMatrixAt(i, this._mat4);

        const entry = {
          id: `${spec.catalogId}_${i}`,
          catalogId: spec.catalogId,
          name: meta.name,
          latin: meta.latin,
          category: 'dew',
          position,
          radius: cfg.r,
          halfHeight: cfg.hh,
          axis,
          shadeRadius: spec.shadeMul > 0 ? cfg.r * spec.shadeMul : 0,
          o2Rate: spec.o2Rate,
          nutrientRate: spec.nutrientRate,
          grappleable: spec.grappleable,
          // Internal zero-alloc simulation metadata
          _solid: spec.solid,
          _floating: spec.floating,
          _photoO2: spec.photoO2,
          _shadeOpacity: spec.shadeOpacity,
          _isPlate: !!spec.isPlate,
          _meshIndex: mIdx,
          _instIndex: i,
          _scale: scale,
          _quat: quat,
          _baseY: position.y,
          _phase: seeds[i] * Math.PI * 2,
          _driftSpeed: 0.14 + seeds[i] * 0.22,
          _spinSpeed: (seeds[i] - 0.5) * 0.28,
        };

        this.structures.push(entry);
        if (entry._solid) this._colliders.push(entry);
        if (entry.shadeRadius > 0) this._shades.push(entry);
        if (entry.o2Rate > 0 || entry.nutrientRate > 0) this._auras.push(entry);
        if (entry.grappleable) this._grappleables.push(entry);
        if (entry._floating) this._floaters.push(entry);
        else this._landmarks.push(entry);
      }

      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 48);
      this._meshes.push(mesh);
      this._meshMap.set(spec.catalogId, mesh);
      this.group.add(mesh);

      totalTris += Math.round(triangleCountOf(spec.geometry)) * spec.count;
    }

    this.stats = {
      drawCalls: this._meshes.length,
      totalTriangles: totalTris,
      instanceCount: this.structures.length,
    };
  }

  _pickClearPosition(rMin, rMax, yMin, yMax, minGap) {
    const rnd = this._rnd;
    let bestX = -rMin;
    let bestY = (yMin + yMax) * 0.5;
    let bestZ = 0;

    for (let attempt = 0; attempt < 28; attempt++) {
      const ang = rnd() * Math.PI * 2;
      const rad = rMin + Math.sqrt(rnd()) * (rMax - rMin);
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      const y = yMin + rnd() * (yMax - yMin);
      const d0 = Math.hypot(x, y, z);
      if (d0 < SPAWN_CLEAR_RADIUS + 2.5) continue;

      let clear = true;
      for (let k = 0; k < this._colliders.length; k++) {
        const s = this._colliders[k];
        const dx = x - s.position.x;
        const dy = y - s.position.y;
        const dz = z - s.position.z;
        const gap = s.radius + minGap;
        if (dx * dx + dy * dy + dz * dz < gap * gap) {
          clear = false;
          break;
        }
      }
      bestX = x;
      bestY = y;
      bestZ = z;
      if (clear) break;
    }
    return [bestX, bestY, bestZ];
  }

  _recenterStructure(s, heroPos, maxDist) {
    const dx = s.position.x - heroPos.x;
    const dy = s.position.y - heroPos.y;
    const dz = s.position.z - heroPos.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 <= maxDist * maxDist) return false;

    const invD = 1 / Math.sqrt(d2);
    const targetDist = maxDist * (0.68 + 0.22 * this._rnd());
    const jx = (this._rnd() - 0.5) * 10;
    const jz = (this._rnd() - 0.5) * 10;
    s.position.x = heroPos.x - dx * invD * targetDist + jx;
    s.position.z = heroPos.z - dz * invD * targetDist + jz;

    if (s._floating) {
      s.position.y = heroPos.y + clamp(-dy * invD * targetDist * 0.45 + (this._rnd() - 0.5) * 10, -13, 14);
      s._baseY = s.position.y;
    } else if (!s._isPlate) {
      s.position.y = heroPos.y * 0.35 + s._baseY * 0.65;
    }

    // Keep full capsule segment / plate extent strictly clear of an 8.5 µm halo around hero
    const surfDist = exactSurfaceClearance(s.position, s.axis, s.radius, s.halfHeight, s._isPlate, heroPos, this._vTmp);
    if (surfDist < 8.5) {
      const pushNeed = 10.5 - surfDist;
      if (this._vTmp.lengthSq() > 1e-5) {
        this._vTmp.normalize();
      } else {
        this._vTmp.set(-dx * invD, 0, -dz * invD);
        if (this._vTmp.lengthSq() < 1e-5) this._vTmp.set(-1, 0, 0);
        else this._vTmp.normalize();
      }
      s.position.addScaledVector(this._vTmp, pushNeed);
      if (s._floating) s._baseY = s.position.y;
    }

    this._mat4.compose(s.position, s._quat, s._scale);
    this._meshes[s._meshIndex].setMatrixAt(s._instIndex, this._mat4);
    this._dirtyMeshes[s._meshIndex] = 1;
    return true;
  }

  // Zero per-frame JS allocations: gently drifts floating pollen/bubbles/detritus (updating
  // instanced matrices every 2nd frame or on recenter) and wraps distant landmarks seamlessly.
  update(dt = 0, heroPos = null, _dayState = null) {
    this._frame++;
    this._floatAccumDt += dt;
    this._dirtyMeshes.fill(0);

    const doDrift = (this._frame & 1) === 0 && this._floatAccumDt > 0;
    const stepDt = doDrift ? this._floatAccumDt : 0;
    if (doDrift) this._floatAccumDt = 0;

    const t = clock.uTime.value;

    // 1. Floating pollen, air bubbles, organic detritus
    const floaters = this._floaters;
    for (let i = 0; i < floaters.length; i++) {
      const s = floaters[i];
      let moved = false;
      if (heroPos && this._recenterStructure(s, heroPos, FLOAT_RECENTER_DIST)) {
        moved = true;
      }
      if (doDrift) {
        const sp = s._driftSpeed;
        const ph = s._phase;
        s.position.x += (0.09 + 0.14 * Math.sin(t * 0.22 + ph)) * sp * stepDt;
        s.position.z += (0.04 + 0.14 * Math.cos(t * 0.19 + ph * 1.3)) * sp * stepDt;
        if (s.catalogId === 'air_bubble') {
          s.position.y = s._baseY + Math.sin(t * 0.65 + ph) * 0.48;
        } else {
          s.position.y += Math.sin(t * 0.25 + ph) * 0.05 * sp * stepDt;
          this._qSpin.setFromAxisAngle(this._axisY, s._spinSpeed * stepDt);
          s._quat.multiply(this._qSpin);
        }
        this._mat4.compose(s.position, s._quat, s._scale);
        this._meshes[s._meshIndex].setMatrixAt(s._instIndex, this._mat4);
        moved = true;
      }
      if (moved) this._dirtyMeshes[s._meshIndex] = 1;
    }

    // 2. Stationary/swaying landmarks: zero matrix work unless hero swims >46 µm from one
    if (heroPos) {
      const landmarks = this._landmarks;
      for (let i = 0; i < landmarks.length; i++) {
        this._recenterStructure(landmarks[i], heroPos, LANDMARK_RECENTER_DIST);
      }
    }

    // 3. Upload instance matrices ONLY for meshes that actually moved, and keep bounding spheres centered
    for (let m = 0; m < this._meshes.length; m++) {
      const mesh = this._meshes[m];
      if (this._dirtyMeshes[m]) {
        mesh.instanceMatrix.needsUpdate = true;
        if (heroPos && mesh.boundingSphere) {
          mesh.boundingSphere.center.copy(heroPos);
          mesh.boundingSphere.radius = 54;
        }
      }
    }
  }

  // Analytical sphere & capsule collision push-out (zero per-frame allocations).
  resolveCollision(pos, radius, outPush = null) {
    let pushX = 0;
    let pushY = 0;
    let pushZ = 0;
    let hit = false;

    const px = pos.x;
    const py = pos.y;
    const pz = pos.z;
    const colliders = this._colliders;

    for (let i = 0; i < colliders.length; i++) {
      const s = colliders[i];
      const cx0 = s.position.x;
      const cy0 = s.position.y;
      const cz0 = s.position.z;
      const dx = px - cx0;
      const dy = py - cy0;
      const dz = pz - cz0;

      const maxR = s.radius + s.halfHeight + radius;
      if (dx * dx + dy * dy + dz * dz >= maxR * maxR) continue;

      let vx, vy, vz, minDist;

      if (s._isPlate) {
        const ax = s.axis.x;
        const ay = s.axis.y;
        const az = s.axis.z;
        const h = dx * ax + dy * ay + dz * az;
        const radialSq = Math.max(dx * dx + dy * dy + dz * dz - h * h, 0);
        const plateR = s.radius * 0.88;
        if (radialSq > (plateR + radius) * (plateR + radius)) continue;
        const halfThick = 0.25 + radius;
        if (Math.abs(h) >= halfThick) continue;
        const sign = h >= 0 ? 1 : -1;
        const overlap = halfThick - Math.abs(h);
        pushX += ax * sign * overlap;
        pushY += ay * sign * overlap;
        pushZ += az * sign * overlap;
        hit = true;
        continue;
      }

      if (s.halfHeight > 0) {
        const ax = s.axis.x;
        const ay = s.axis.y;
        const az = s.axis.z;
        const t = clamp(dx * ax + dy * ay + dz * az, -s.halfHeight, s.halfHeight);
        vx = dx - ax * t;
        vy = dy - ay * t;
        vz = dz - az * t;
      } else {
        vx = dx;
        vy = dy;
        vz = dz;
      }

      minDist = s.radius + radius;
      const d2 = vx * vx + vy * vy + vz * vz;
      if (d2 < minDist * minDist) {
        hit = true;
        const d = Math.sqrt(d2);
        const overlap = minDist - d;
        if (d > 1e-5) {
          const inv = overlap / d;
          pushX += vx * inv;
          pushY += vy * inv;
          pushZ += vz * inv;
        } else {
          pushX += overlap;
        }
      }
    }

    const pMag2 = pushX * pushX + pushY * pushY + pushZ * pushZ;
    if (pMag2 > 6.25) {
      const k = 2.5 / Math.sqrt(pMag2);
      pushX *= k;
      pushY *= k;
      pushZ *= k;
    }

    if (outPush) {
      outPush.set(pushX, pushY, pushZ);
    } else if (hit) {
      pos.x += pushX;
      pos.y += pushY;
      pos.z += pushZ;
    }
    return hit;
  }

  // Analytical ray-vs-capsule/sphere lateral shade test along `sunDir` (returns 0..1, zero alloc).
  isShaded(pos, sunDir) {
    if (!pos || !sunDir) return 0;
    const dl = Math.hypot(sunDir.x, sunDir.y, sunDir.z);
    if (dl < 1e-5) return 0;
    const dx = sunDir.x / dl;
    const dy = sunDir.y / dl;
    const dz = sunDir.z / dl;

    let shade = 0;
    const shades = this._shades;
    const px = pos.x;
    const py = pos.y;
    const pz = pos.z;

    for (let i = 0; i < shades.length; i++) {
      const s = shades[i];
      const cx = s.position.x;
      const cy = s.position.y;
      const cz = s.position.z;
      const w0x = px - cx;
      const w0y = py - cy;
      const w0z = pz - cz;

      let u = 0;
      let dist = 0;

      if (s.halfHeight > 0 && !s._isPlate) {
        const ax = s.axis.x;
        const ay = s.axis.y;
        const az = s.axis.z;
        const b = dx * ax + dy * ay + dz * az;
        const d = dx * w0x + dy * w0y + dz * w0z;
        const e = ax * w0x + ay * w0y + az * w0z;
        const denom = 1 - b * b;
        let v;
        if (denom > 1e-5) {
          v = clamp((e - b * d) / denom, -s.halfHeight, s.halfHeight);
        } else {
          v = clamp(e, -s.halfHeight, s.halfHeight);
        }
        u = Math.max(0, v * b - d);
        v = clamp(u * b + e, -s.halfHeight, s.halfHeight);
        if (u <= 0.1 || u > 34) continue;
        const rx = w0x + dx * u - ax * v;
        const ry = w0y + dy * u - ay * v;
        const rz = w0z + dz * u - az * v;
        dist = Math.hypot(rx, ry, rz);
      } else {
        const ocx = -w0x;
        const ocy = -w0y;
        const ocz = -w0z;
        u = ocx * dx + ocy * dy + ocz * dz;
        if (u <= 0.1 || u > 34) continue;
        const d2 = Math.max(ocx * ocx + ocy * ocy + ocz * ocz - u * u, 0);
        dist = Math.sqrt(d2);
      }

      const sr = s.shadeRadius;
      const penumbra = 0.4 + u * 0.045;
      if (dist >= sr + penumbra) continue;

      const core = 1 - smoothstep(sr * 0.55, sr + penumbra, dist);
      const distFade = 1 - smoothstep(16, 34, u);
      const occ = core * distFade * s._shadeOpacity;
      shade = 1 - (1 - shade) * (1 - occ);
      if (shade >= 0.98) return 1;
    }
    return clamp(shade, 0, 1);
  }

  // Zero-alloc micro-habitat aura query returning local { oxygen, nutrients } boost.
  sampleAura(pos, out = null) {
    const res = out ?? this._auraOut;
    let oxygen = 0;
    let nutrients = 0;
    if (!pos) {
      res.oxygen = 0;
      res.nutrients = 0;
      return res;
    }

    const px = pos.x;
    const py = pos.y;
    const pz = pos.z;
    const light = envState.light;
    const night = envState.night;
    const auras = this._auras;

    for (let i = 0; i < auras.length; i++) {
      const s = auras[i];
      const dx = px - s.position.x;
      const dy = py - s.position.y;
      const dz = pz - s.position.z;
      const reach = Math.max(4.8, s.radius * 3.2 + 3.6);
      const maxCheck = reach + s.halfHeight;
      if (dx * dx + dy * dy + dz * dz >= maxCheck * maxCheck) continue;

      let dist;
      if (s.halfHeight > 0 && !s._isPlate) {
        const t = clamp(dx * s.axis.x + dy * s.axis.y + dz * s.axis.z, -s.halfHeight, s.halfHeight);
        dist = Math.hypot(dx - s.axis.x * t, dy - s.axis.y * t, dz - s.axis.z * t);
      } else {
        dist = Math.hypot(dx, dy, dz);
      }
      if (dist >= reach) continue;

      const w = 1 - smoothstep(s.radius * 0.5, reach, dist);
      if (s.o2Rate > 0) {
        if (s._photoO2) {
          oxygen += (s.o2Rate * light - 0.03 * night) * w;
        } else {
          oxygen += s.o2Rate * w;
        }
      }
      if (s.nutrientRate > 0) {
        nutrients += s.nutrientRate * w;
      }
    }

    res.oxygen = clamp(oxygen, -0.15, 0.55);
    res.nutrients = clamp(nutrients, 0, 1.0);
    return res;
  }

  // Finds best grappleable structure & surface point ahead of player for Type IV Pili Grapple.
  // Zero allocations: returns reusable `{ structure, point, dist, score }` or `null`.
  findNearestGrapple(pos, forwardDir = null, maxDist = 14) {
    if (!pos) return null;
    const list = this._grappleables;
    let best = null;
    let bestScore = -1e9;
    let bestDist = maxDist;
    let bx = 0;
    let by = 0;
    let bz = 0;

    let fx = 0;
    let fy = 0;
    let fz = 0;
    let hasFwd = false;
    if (forwardDir) {
      const fl = Math.hypot(forwardDir.x, forwardDir.y, forwardDir.z);
      if (fl > 1e-5) {
        fx = forwardDir.x / fl;
        fy = forwardDir.y / fl;
        fz = forwardDir.z / fl;
        hasFwd = true;
      }
    }

    const px = pos.x;
    const py = pos.y;
    const pz = pos.z;

    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const dx = px - s.position.x;
      const dy = py - s.position.y;
      const dz = pz - s.position.z;
      const maxCheck = maxDist + s.halfHeight + s.radius;
      if (dx * dx + dy * dy + dz * dz > maxCheck * maxCheck) continue;

      let cx = s.position.x;
      let cy = s.position.y;
      let cz = s.position.z;
      if (s.halfHeight > 0 && !s._isPlate) {
        const t = clamp(dx * s.axis.x + dy * s.axis.y + dz * s.axis.z, -s.halfHeight, s.halfHeight);
        cx += s.axis.x * t;
        cy += s.axis.y * t;
        cz += s.axis.z * t;
      }

      const tx = cx - px;
      const ty = cy - py;
      const tz = cz - pz;
      const coreDist = Math.hypot(tx, ty, tz);
      const surfDist = Math.max(0, coreDist - s.radius);
      if (surfDist > maxDist || surfDist < 1.1) continue;

      const inv = coreDist > 1e-5 ? 1 / coreDist : 0;
      const dirX = tx * inv;
      const dirY = ty * inv;
      const dirZ = tz * inv;

      let score;
      if (hasFwd) {
        const align = dirX * fx + dirY * fy + dirZ * fz;
        if (align < 0.15) continue;
        score = align * 1.45 - surfDist / maxDist;
      } else {
        score = 1 - surfDist / maxDist;
      }

      if (score > bestScore) {
        bestScore = score;
        best = s;
        bestDist = surfDist;
        bx = cx - dirX * s.radius;
        by = cy - dirY * s.radius;
        bz = cz - dirZ * s.radius;
      }
    }

    if (!best) return null;
    this._grapplePoint.set(bx, by, bz);
    this._grappleResult.structure = best;
    this._grappleResult.id = best.id;
    this._grappleResult.catalogId = best.catalogId;
    this._grappleResult.name = best.name;
    this._grappleResult.position = best.position;
    this._grappleResult.dist = bestDist;
    this._grappleResult.score = bestScore;
    return this._grappleResult;
  }

  getDiscoverables() {
    return this.structures;
  }

  dispose() {
    if (this.scene && this.group.parent === this.scene) {
      this.scene.remove(this.group);
    }
    for (let i = 0; i < this._meshes.length; i++) {
      const m = this._meshes[i];
      m.geometry.dispose();
      m.material.dispose();
    }
    this._meshes.length = 0;
    this._meshMap.clear();
    if (this._pollenTex) {
      this._pollenTex.dispose();
      this._pollenTex = null;
    }
    if (this._leafTex) {
      this._leafTex.dispose();
      this._leafTex = null;
    }
  }
}
