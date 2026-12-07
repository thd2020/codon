import * as THREE from 'three';
import { envUniforms, envState } from './env-state.js';
import { clock, mulberry32 } from './materials.js';

// Real-life Alchemilla leaf dew-drop micro-landscape:
// 9 biologically authentic, discoverable, interactive micro-structures rendered in 9 InstancedMesh
// draw calls (<= 10 budget) and 17,184 total triangles (<= 18,000 budget), with frustum culling,
// proper bounding spheres, zero per-frame JS allocations, and wet-mount Nomarski DIC + SSS shaders
// linked directly to envUniforms + clock.uTime from Dawn -> Noon -> Dusk -> Night.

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
    summary:
      'Translucent jade green algal strands threaded with unmistakable ribbon-like helical chloroplasts that sway slowly in the drop’s internal currents.',
    ecology:
      'Photosynthesises vigorously in morning and midday sunlight, pumping dissolved O₂ into the water immediately around its fronds while casting dappled green shade.',
    gameplayTip:
      'Swim alongside sunlit fronds to recharge oxygen or shelter partially from midday UV; at night they stop producing O₂.',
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
    summary:
      'A towering fluted epidermal hair of the Lady’s mantle leaf piercing upward through the dew drop like a column of carved celadon crystal.',
    ecology:
      'Superhydrophobic waxy flutes hold the dew bead clear of the cuticle and bend incoming sunbeams, carving crisp lateral corridors of UV-safe shadow across the drop.',
    gameplayTip:
      'Duck behind a trichome during solar noon (10:30–15:30) to drop UV exposure to ~8% without sacrificing mobility, or latch on with Type IV Pili.',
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
    summary:
      'A boat-shaped cathedral window of nanostructured opal silica etched with fine transverse striae and lit from within by paired golden-olive plastids.',
    ecology:
      'Wind-blown epiphytic diatoms settle onto wet foliage and split light through thin-film glass valves, releasing gentle daytime oxygen and trace mucilage.',
    gameplayTip:
      'Look for their prismatic shimmer in mid-water currents; they offer daytime O₂ boosts, light lateral shade, and sturdy grapple anchors.',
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
    summary:
      'An amber-gold sphere sculpted with raised reticulate sporopollenin ridges that drifts through the bead like a warm, luminous miniature planet.',
    ecology:
      'Hydrating pollen grains slowly leach free amino acids, soluble sugars, and lipid exudates into the surrounding microlayer, drawing foraging bacteria.',
    gameplayTip:
      'Orbit drifting pollen grains to bathe in their rich nutrient aura and hunt the dense foraging microbes they attract.',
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
    summary:
      'Sweeping botanical plates of interlocking epidermal pavement cells studded with paired emerald guard cells around a stomatal pore.',
    ecology:
      'Frames the lower floor of the dew drop, slowly weeping leaf-surface leachate while casting broad protective shadows beneath its curving lip.',
    gameplayTip:
      'Use cuticle plates as low-drop landmarks, UV shelter, and rich bacterial grazing corridors.',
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
    summary:
      'Long twisted pearly filaments of airborne plant cellulose spanning the drop like fallen translucent tree trunks across open currents.',
    ecology:
      'Fibres accumulate conditioning films of adsorbed proteins and create low-shear highway corridors favoured by gliding cells and stalking predators.',
    gameplayTip:
      'Ideal Type IV Pili grapple anchors (G) for fast, low-PMF slingshots across the drop.',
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
    summary:
      'Tiny wind-carried prisms of crystalline quartz and calcite suspended in the dew, flashing sharp caustic highlights by day and crisp silver glints by moonlight.',
    ecology:
      'Mineral surfaces bind trace iron and serve as solid-state redox landmarks and orientation beacons inside an otherwise featureless drop.',
    gameplayTip:
      'Watch their bright flashes to read sun direction and use them as solid cover to break a fast predator’s chase line.',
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
    summary:
      'A gleaming sphere of trapped air ringed by a dark silver band of total internal reflection and a miniature inverted sky mirror at its rim.',
    ecology:
      'Continuously diffuses dissolved O₂ into the surrounding water both day and night, creating prized oxygenated oases during dark nocturnal micro-anoxia.',
    gameplayTip:
      'Critical lifeline at night: swim near bobbing air bubbles to keep aerobic respiration running when dense nocturnal crowds drain local O₂.',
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
    summary:
      'Soft drifting veils of warm umber leaf humus and gossamer microbial biofilm matrix curling lazily through the drop’s gentle eddies.',
    ecology:
      'Acts as a sponge for free peptides, decaying cell debris, and extracellular DNA, continually releasing nutrients as microbes brush through it.',
    gameplayTip:
      'You can swim straight through biofilm veils to soak up their nutrient aura and ambush drifting decomposers.',
    dayActivity: 0.65,
    nightActivity: 0.75,
    dnaReward: 20,
    iconColor: '#9e764d',
    accentColor: '#d9b583',
    knowledgeUnlocks: ['tethered_hydrolase', 'e_dna_resonance'],
  },
];

const CATALOG_MAP = new Map(DEW_CATALOG.map((c) => [c.id, c]));

const DEFAULT_SHEAR = new THREE.Vector3(0.68, 0.56, 0.47).normalize();
const DEFAULT_AMBIENT_DEPTH = 0.35;

// ------------------------------------------------------------------------------------------------
// Shared GLSL Environment, Wet-Mount Optics & 2D Procedural Helpers (NO 3D Voronoi loops)
// ------------------------------------------------------------------------------------------------
const DEW_ENV_GLSL = /* glsl */ `
  uniform vec3 uSunDir, uSunColor, uSky, uMid, uDeep, uFog, uShearDir;
  uniform float uLight, uNight, uEmit, uTime, uAmbientDepth;

  float h12(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  vec2 h22(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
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
    float back = pow(max(dot(-v, uSunDir), 0.0), 2.5);
    float wrap = clamp(dot(-n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    return (back * (0.28 + 0.72 * pow(1.0 - facing, 1.45)) + wrap * 0.16 * (1.0 - facing)) * (0.14 + 0.86 * uLight);
  }

  // Soft dielectric water-interface Fresnel (F0 = 0.025)
  float dielectricFresnel(float e) {
    return 0.025 + 0.34 * pow(e, 3.8);
  }

  // Hemisphere wet-mount fill + soft wrap solar diffuse
  vec3 wetMountLight(vec3 n) {
    vec3 hemi = mix(uDeep * (1.0 - 0.25 * uAmbientDepth), uSky * 1.12, n.y * 0.5 + 0.5);
    float wrap = clamp(dot(n, uSunDir) * 0.55 + 0.45, 0.0, 1.0);
    return hemi * 0.64 + uSunColor * wrap * (0.26 + 0.74 * uLight) * 0.78;
  }

  void orthoBasis(vec3 n, out vec3 T, out vec3 B) {
    vec3 up = abs(n.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    T = normalize(cross(up, n));
    B = cross(n, T);
  }
`;

// Exact inverse-transpose normal helper + Brownian micro-tremble for InstancedMesh in GLSL1.
const INSTANCED_VERTEX_HEADER = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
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

// Rigid / gently quivering vertex shader (mineral crystals)
const standardDewVertex = /* glsl */ `
  ${INSTANCED_VERTEX_HEADER}
  uniform float uTrembleAmp;
  void main() {
    vLocal = position;
    vUv = uv;
    vSeed = aSeed;
    vec3 p = position + microTremble(position, aSeed, uTime, uTrembleAmp);
    #ifdef USE_INSTANCING
      vec4 wp = modelMatrix * (instanceMatrix * vec4(p, 1.0));
      vN = transformNormal(mat3(instanceMatrix), normal);
    #else
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vN = normalize(mat3(modelMatrix) * normal);
    #endif
    vWorld = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vDist = max(-mv.z, 0.05);
    gl_Position = projectionMatrix * mv;
  }
`;

// Swaying vertex shader for Spirogyra algal filaments (anchored at base y=-1, curving gently in current)
const algaeVertex = /* glsl */ `
  ${INSTANCED_VERTEX_HEADER}
  void main() {
    vLocal = position;
    vUv = uv;
    vSeed = aSeed;
    float h = clamp((position.y + 1.0) * 0.5, 0.0, 1.0);
    float swayAmp = h * h;
    float ph = uTime * (0.48 + 0.22 * aSeed) + aSeed * 6.2831853;
    float dx = swayAmp * (0.78 * sin(ph + position.y * 1.45) + 0.30 * sin(ph * 1.6 - position.y * 2.1));
    float dz = swayAmp * (0.64 * cos(ph * 0.82 + position.y * 1.25));
    // Approximate derivative d(sway)/dy so normals tilt naturally with filament sway
    float dxdY = h * (0.78 * sin(ph + position.y * 1.45) + 0.55 * h * cos(ph + position.y * 1.45));
    float dzdY = h * (0.64 * cos(ph * 0.82 + position.y * 1.25) - 0.40 * h * sin(ph * 0.82 + position.y * 1.25));
    vec3 p = position + vec3(dx, 0.0, dz) + microTremble(position, aSeed, uTime, 0.008 * h);
    vec3 nLoc = normalize(normal - vec3(dxdY * normal.y * 0.35, -(dxdY * normal.x + dzdY * normal.z) * 0.35, dzdY * normal.y * 0.35));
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

// Multi-mode botanical current sway + micro-tremble (0: cantilever trichome, 1: undulating leaf plate, 2: bowed fibre ribbon)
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
    float ph = uTime * (0.42 + 0.24 * aSeed) + aSeed * 6.2831853;

    if (uSwayMode < 0.5) {
      // Cantilever sway anchored at multicellular pedestal (y = -1)
      float h = clamp((position.y + 1.0) * 0.5, 0.0, 1.0);
      float w = h * h;
      p.x += w * uSwayAmp * sin(ph + position.y * 0.9);
      p.z += w * uSwayAmp * 0.72 * cos(ph * 0.84 + position.y * 0.8);
      p += microTremble(position, aSeed, uTime, uTrembleAmp * h);
    } else if (uSwayMode < 1.5) {
      // Gently flexing cuticle plate in slow currents
      float r = length(position.xy);
      float wave = sin(ph + position.x * 1.7 + position.y * 1.4) * uSwayAmp * (0.3 + 0.7 * r);
      p.z += wave;
      p += microTremble(position, aSeed, uTime, uTrembleAmp * (0.25 + 0.75 * r));
    } else {
      // Bowed cellulose ribbon flexing across mid-span with frayed-end tremor
      float t = clamp((position.y + 1.0) * 0.5, 0.0, 1.0);
      float bow = sin(3.14159265 * t);
      float endT = 1.0 - bow;
      p.x += bow * uSwayAmp * sin(ph + t * 2.2);
      p.z += bow * uSwayAmp * 0.8 * cos(ph * 0.85 - t * 2.0);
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
const bobVertex = /* glsl */ `
  ${INSTANCED_VERTEX_HEADER}
  uniform float uBobAmp;
  uniform float uTrembleAmp;
  void main() {
    vLocal = position;
    vUv = uv;
    vSeed = aSeed;
    float ph = uTime * (0.62 + 0.30 * aSeed) + aSeed * 6.2831853;
    vec3 p = position;
    p.y += sin(ph) * uBobAmp;
    p.x += cos(ph * 0.72) * uBobAmp * 0.45;
    p += microTremble(position, aSeed, uTime, uTrembleAmp);
    #ifdef USE_INSTANCING
      vec4 wp = modelMatrix * (instanceMatrix * vec4(p, 1.0));
      vN = transformNormal(mat3(instanceMatrix), normal);
    #else
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vN = normalize(mat3(modelMatrix) * normal);
    #endif
    vWorld = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vDist = max(-mv.z, 0.05);
    gl_Position = projectionMatrix * mv;
  }
`;

// Billowing + edge-tremor vertex shader for multi-layered gossamer biofilm / pond scum veils
const detritusVertex = /* glsl */ `
  ${INSTANCED_VERTEX_HEADER}
  void main() {
    vLocal = position;
    vUv = uv;
    vSeed = aSeed;
    float ph = uTime * (0.46 + 0.22 * aSeed) + aSeed * 6.2831853;
    float rad = length(position);
    float isStrand = step(1.05, uv.y);
    float billowWeight = mix(smoothstep(0.12, 1.35, rad), clamp(uv.y - 1.1, 0.0, 1.0), isStrand);

    // Slow current billowing wave across the gossamer veil sheets
    float waveA = sin(ph + position.x * 2.1 + position.z * 1.7);
    float waveB = cos(ph * 0.78 - position.y * 2.4 + position.x * 1.5);
    vec3 billow = normal * (0.14 * waveA + 0.09 * waveB) * billowWeight;
    billow += vec3(0.08 * waveB, 0.06 * waveA, -0.07 * waveA) * billowWeight;

    // Fine fluid edge tremor along ruffled margins & EPS strand tips
    vec3 tremor = microTremble(position * 1.4, aSeed, uTime * 1.15, (0.016 + 0.018 * isStrand) * (0.25 + 0.75 * billowWeight));
    vec3 p = position + billow + tremor;

    #ifdef USE_INSTANCING
      vec4 wp = modelMatrix * (instanceMatrix * vec4(p, 1.0));
      vN = transformNormal(mat3(instanceMatrix), normal);
    #else
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vN = normalize(mat3(modelMatrix) * normal);
    #endif
    vWorld = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vDist = max(-mv.z, 0.05);
    gl_Position = projectionMatrix * mv;
  }
`;

// ------------------------------------------------------------------------------------------------
// 9 Wet-Mount Botanical & Optical Fragment Shaders (Nomarski DIC, Backlit SSS, Zero Phong Plastic)
// ------------------------------------------------------------------------------------------------

// 1. Spirogyra Algal Filaments: mucilage sheath, pinched cross-wall septa, twin serrated helical
//    emerald chloroplasts, starch-ringed pyrenoids, faint central nucleus thread, chlorophyll SSS
const algaeFragment = /* glsl */ `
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

    float th = vUv.x * 6.2831853;
    float t = vUv.y;

    // 4 pinched cellular compartments along filament with refractive cross-wall septa
    float cellCoord = fract(t * 4.0);
    float distSeptum = min(cellCoord, 1.0 - cellCoord);
    float septum = 1.0 - smoothstep(0.015, 0.075, distSeptum);
    float wallEdge = smoothstep(0.55, 0.88, e);
    float mucilage = smoothstep(0.76, 0.98, e);

    // Twin serrated helical emerald chloroplast ribbons
    float serrationA = 0.14 * sin(th * 7.0 + t * 54.0 + vSeed * 9.0) + 0.07 * cos(t * 92.0 - th * 5.0);
    float serrationB = 0.14 * sin(th * 6.0 - t * 48.0 + vSeed * 5.0);
    float helixA = sin(th * 2.0 + t * 25.13 + vSeed * 6.2831) + serrationA;
    float helixB = sin(th * 2.0 + t * 25.13 + 3.14159 + vSeed * 6.2831) + serrationB;
    float ribbonA = smoothstep(0.32, 0.66, helixA);
    float ribbonB = smoothstep(0.38, 0.72, helixB) * 0.90;
    float ribbon = clamp(max(ribbonA, ribbonB), 0.0, 1.0) * (1.0 - septum * 0.82);

    // Bright starch-ringed pyrenoids studded along the chloroplast ribbon centerlines
    float ribCenter = smoothstep(0.68, 0.96, max(helixA, helixB));
    float pyrWave = 0.5 + 0.5 * sin(t * 62.83 + th * 2.0 + vSeed * 12.0);
    float pyrCore = ribCenter * smoothstep(0.84, 0.96, pyrWave);
    float pyrRing = ribCenter * smoothstep(0.66, 0.84, pyrWave) * (1.0 - pyrCore * 0.65);

    // Subtle cytoplasmic nucleus thread suspended down the transparent vacuole center
    float nucThread = pow(c, 3.2) * (1.0 - ribbon * 0.75) * smoothstep(0.14, 0.34, distSeptum);
    float nucBead = exp(-pow((cellCoord - 0.5) * 9.0, 2.0)) * pow(c, 4.5) * (1.0 - ribbon * 0.6);

    // Perturb normal slightly along ribbon ridges & cross-wall septa for Nomarski DIC relief
    vec3 T, B;
    orthoBasis(n, T, B);
    float bumpH = ribbon * 0.24 - septum * 0.35 + pyrRing * 0.15;
    vec3 nb = normalize(n + (T * cos(th * 2.0 + t * 25.13) + B * sin(t * 25.13)) * bumpH * 0.22);

    vec3 behind = envDome(-v);
    vec3 refr = envDome(safeRefract(-v, nb, 0.91));
    vec3 refl = envDome(reflect(-v, nb));

    // Translucent hyaline vacuole + saturated living chlorophyll ribbons + bright starch pyrenoids
    vec3 vacuole = refr * vec3(0.76, 0.96, 0.86);
    vec3 chloroCol = mix(vec3(0.07, 0.34, 0.16), vec3(0.22, 0.58, 0.24), 0.45 + 0.55 * vSeed);
    chloroCol = mix(chloroCol, vec3(0.46, 0.76, 0.30), pyrRing * 0.62);
    chloroCol += vec3(0.42, 0.54, 0.26) * pyrCore * 0.75;

    vec3 lightCol = wetMountLight(nb);
    vec3 body = mix(vacuole, chloroCol * lightCol * 1.18, ribbon * 0.82);
    // Faint central nucleus and suspending strands
    body = mix(body, vec3(0.54, 0.78, 0.64) * lightCol, (nucThread * 0.14 + nucBead * 0.34));
    // Crisp refractive cross-wall septa and inner cell wall double contour
    body = mix(body, refr * vec3(0.92, 1.06, 0.96) + uSky * 0.14, septum * 0.52 + wallEdge * 0.22);

    // Luminous chartreuse-emerald backlit chlorophyll SSS
    float sss = backlitSSS(v, nb, c);
    body += vec3(0.34, 0.78, 0.24) * sss * (0.38 + 0.68 * ribbon);

    // Nomarski DIC optical phase relief (replaces harsh Phong specular)
    float dic = dicRelief(nb, c, 0.24 + 0.14 * septum);
    body *= (1.0 + dic * 0.42);
    body += max(dic, 0.0) * vec3(0.26, 0.40, 0.34) * (0.28 + 0.72 * uLight);

    // Subtle moonlit chlorophyll visibility without glowing like bioluminescence at midnight
    body += vec3(0.009, 0.045, 0.030) * (0.20 + 0.80 * ribbon) * uNight * uEmit;

    // Outer translucent mucilage sheath & soft dielectric Fresnel
    float fres = dielectricFresnel(e);
    vec3 sheathCol = mix(behind, refl, 0.48) * vec3(0.90, 1.02, 0.96);
    vec3 col = mix(body, sheathCol, clamp(fres + mucilage * 0.26, 0.0, 0.78));
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 2. Alchemilla Leaf Trichomes: arched glass epidermal hair with flared multicellular pedestal,
//    cuticular micro-flutes + wax papillae, hollow optical lumen, DIC relief (zero plastic stripe)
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
    orthoBasis(n, T, B);

    // Cuticular longitudinal micro-flutes + fine microscopic wax papillae
    float flutePhase = th * 10.0 + t * 3.8 + vSeed * 6.2831;
    float flute = sin(flutePhase);
    float fluteGrad = cos(flutePhase);
    vec2 papUv = vec2(vUv.x * 24.0 + vSeed * 5.0, t * 44.0);
    float p0 = vnoise2(papUv);
    float px = vnoise2(papUv + vec2(0.18, 0.0)) - p0;
    float py = vnoise2(papUv + vec2(0.0, 0.18)) - p0;
    vec3 nb = normalize(n + T * (0.11 * fluteGrad + 0.24 * px) + B * (0.20 * py));

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    vec3 behind = envDome(-v);
    vec3 bent = envDome(safeRefract(-v, nb, 0.82));
    vec3 refl = envDome(reflect(-v, nb));

    // Flared multicellular basal pedestal carries warmer botanical cellulose tint
    float basePedestal = smoothstep(0.25, 0.02, t);
    float baseCells = smoothstep(0.12, 0.45, abs(sin(th * 6.0 + vSeed * 4.0)));
    vec3 celadon = mix(vec3(0.82, 0.96, 0.92), vec3(0.74, 0.92, 0.96), vSeed);
    vec3 pedTint = mix(vec3(0.56, 0.74, 0.58), vec3(0.68, 0.84, 0.68), baseCells);
    vec3 glassTint = mix(celadon, pedTint, basePedestal * 0.62);

    // Hollow inner optical lumen: clear luminous core inside a thicker refracting glass wall
    float lumenCore = smoothstep(0.42, 0.88, c);
    float wallBand = smoothstep(0.22, 0.56, e) * (1.0 - smoothstep(0.68, 0.92, e));
    vec3 thru = mix(behind, bent, 0.82) * glassTint;
    thru *= 1.0 + 0.16 * lumenCore - 0.19 * wallBand + 0.05 * flute;

    // Soft backlit glass-fiber transmission + subtle Nomarski DIC relief along flutes & papillae
    float sss = backlitSSS(v, nb, c);
    thru += mix(vec3(0.55, 0.82, 0.76), vec3(0.62, 0.78, 0.44), basePedestal) * sss * 0.42;
    float dic = dicRelief(nb, c, 0.28);
    thru *= (1.0 + dic * 0.45);
    thru += max(dic, 0.0) * (uSunColor * 0.18 + uSky * 0.22) * (0.25 + 0.75 * uLight);

    // Subtle pearlescent cuticular thin-film + dielectric water-glass Fresnel
    vec3 film = mix(vec3(1.0), thinFilm(c, 330.0 + 95.0 * flute), 0.20);
    float fres = 0.03 + 0.40 * pow(e, 3.6);
    vec3 col = mix(thru, mix(behind, refl * film, 0.62), fres);
    col += vec3(0.06, 0.14, 0.16) * pow(e, 2.4) * uNight * uEmit;

    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 3. Navicula Pennate Diatoms: capitate silica frustule, transverse striae + central nodule + axial
//    raphe slit with DIC relief, delicate photonic opal iridescence, paired H-shaped chloroplasts & oil drops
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
    orthoBasis(n, T, B);

    // Transverse silica costae/striae radiating gently near center, bisected by axial raphe & central nodule
    float ax = abs(vLocal.x);
    float ay = abs(vLocal.y);
    float rapheSlit = exp(-(vLocal.x * vLocal.x) / 0.0028) * smoothstep(0.95, 0.78, ay);
    float centralNodule = exp(-(vLocal.x * vLocal.x * 16.0 + vLocal.y * vLocal.y * 32.0));
    float striaArea = smoothstep(0.09, 0.22, ax) * smoothstep(0.94, 0.72, ay) * (1.0 - centralNodule * 0.85);
    float striaPhase = vLocal.y * 56.0 + vLocal.x * vLocal.x * 4.5 * sign(vLocal.y);
    float striae = 0.5 + 0.5 * sin(striaPhase);
    float striaSlope = cos(striaPhase) * striaArea;
    float rapheSlope = -vLocal.x * 14.0 * rapheSlit;
    vec3 nb = normalize(n + B * (0.14 * striaSlope) + T * (0.12 * rapheSlope));

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    // Paired golden-olive H-shaped chloroplasts linked by a subtle central bridge
    vec2 pL = vec2((vLocal.x - 0.31) * 2.8, vLocal.y * 1.48);
    vec2 pR = vec2((vLocal.x + 0.31) * 2.8, vLocal.y * 1.48);
    float bridge = exp(-(vLocal.x * vLocal.x * 9.0 + vLocal.y * vLocal.y * 28.0)) * 0.55;
    float plastid = clamp(exp(-dot(pL, pL) * 2.1) + exp(-dot(pR, pR) * 2.1) + bridge, 0.0, 1.0);
    // Crisp tiny refractile chrysolaminarin oil droplets near capitate apices
    vec2 o1 = vec2(vLocal.x - 0.10, vLocal.y - 0.56);
    vec2 o2 = vec2(vLocal.x + 0.10, vLocal.y + 0.56);
    float oilDrop = clamp(exp(-dot(o1, o1) * 120.0) + exp(-dot(o2, o2) * 120.0), 0.0, 1.0);

    vec3 behind = envDome(-v);
    vec3 refr = envDome(safeRefract(-v, nb, 0.84));
    vec3 refl = envDome(reflect(-v, nb));

    // Delicate photonic-crystal silica opal iridescence (jewel-like, never garish)
    vec3 irid = mix(vec3(1.0), thinFilm(c, 360.0 + 140.0 * vSeed + 55.0 * striae * striaArea), 0.28);
    vec3 glass = refr * irid * (0.93 + 0.14 * striae * striaArea);
    glass = mix(glass, glass * 0.72 + uSky * 0.16, rapheSlit * 0.45 + centralNodule * 0.35);

    vec3 plastidCol = mix(vec3(0.42, 0.38, 0.09), vec3(0.70, 0.54, 0.13), 0.35 + 0.65 * uLight);
    vec3 lightCol = wetMountLight(nb);
    vec3 body = mix(glass, plastidCol * lightCol * 1.15, plastid * 0.72);

    // Warm golden-olive backlit chlorophyll/fucoxanthin SSS + bright oil-droplet phase lensing
    float sss = backlitSSS(v, nb, c);
    body += vec3(0.76, 0.60, 0.16) * sss * (0.28 + 0.72 * plastid);
    body += vec3(0.95, 0.92, 0.66) * oilDrop * (0.42 + 0.48 * uLight);

    // Authentic Nomarski DIC relief across transverse striae & axial raphe
    float dic = dicRelief(nb, c, 0.32);
    body *= (1.0 + dic * 0.46);
    body += max(dic, 0.0) * (uSunColor * 0.16 + vec3(0.18, 0.28, 0.30)) * (0.22 + 0.78 * uLight);

    // Soft nocturnal golden-teal glimmer inside the frustule
    body += vec3(0.10, 0.18, 0.12) * (plastid * 0.8 + oilDrop * 0.5) * uNight * uEmit;

    float fres = 0.05 + 0.42 * pow(e, 3.2);
    vec3 col = mix(body, refl * irid, fres * 0.82);
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 4. Wildflower Pollen Grains: sculpted tricolporate furrows + micro-echinate bumps + triplanar
//    256x256 seamless reticulate/echinate height/AO/normal DataTexture + honey-amber sporopollenin SSS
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

    // Seamless triplanar sampling of the 256x256 reticulate/echinate exine map (zero pole pinch or UV seams)
    vec3 dir = normalize(vLocal);
    vec3 w = pow(abs(dir), vec3(4.0));
    w /= max(w.x + w.y + w.z, 1e-4);
    float s = vSeed * 1.37;
    vec4 tx = texture2D(uPollenTex, dir.yz * 0.88 + vec2(s, s * 0.53));
    vec4 ty = texture2D(uPollenTex, dir.xz * 0.88 + vec2(s * 0.71, s));
    vec4 tz = texture2D(uPollenTex, dir.xy * 0.88 + vec2(s * 0.41, s * 0.83));
    vec4 tex = tx * w.x + ty * w.y + tz * w.z;

    // Identify the 3 recessed tricolporate germination furrows (colpi) around the equator
    float ang = atan(dir.z, dir.x);
    float eq = clamp(1.0 - dir.y * dir.y, 0.0, 1.0);
    float colpus = smoothstep(0.74, 0.96, cos(3.0 * ang)) * pow(eq, 1.35);

    float ridge = tex.r * (1.0 - colpus * 0.78);
    float ao = mix(tex.g, 0.52, colpus * 0.65);
    vec2 grad = (tex.ba * 2.0 - 1.0) * (1.0 - colpus * 0.75);

    vec3 T, B;
    orthoBasis(n, T, B);
    vec3 nb = normalize(n + (T * grad.x + B * grad.y) * 0.46);

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    // Warm honey-amber sporopollenin: deep cavity lumens, luminous golden muri & echinate tips, velvety colpus floor
    vec3 lumenCol = mix(vec3(0.58, 0.34, 0.09), vec3(0.72, 0.46, 0.14), vSeed);
    vec3 murusCol = mix(vec3(0.94, 0.72, 0.28), vec3(1.0, 0.82, 0.40), vSeed);
    vec3 colpusCol = vec3(0.46, 0.26, 0.08);
    vec3 alb = mix(lumenCol, murusCol, smoothstep(0.18, 0.86, ridge));
    alb = mix(alb, colpusCol, colpus * 0.62);
    alb *= (0.58 + 0.46 * ao);

    vec3 col = alb * wetMountLight(nb) * 1.14;

    // Rich honey-amber backlit sporopollenin SSS
    float sss = backlitSSS(v, nb, c);
    col += vec3(0.98, 0.58, 0.14) * sss * (0.48 + 0.52 * (1.0 - ridge * 0.4));

    // Subtle Nomarski DIC relief accentuating raised muri and echinate bumps
    float dic = dicRelief(nb, c, 0.26);
    col *= (1.0 + dic * 0.38);

    // Translucent nutrient-leachate exine rim blending gently into the wet-mount dome
    vec3 behind = envDome(-v);
    float rimGlow = pow(e, 2.2) * (0.25 + 0.75 * uLight);
    col += vec3(0.84, 0.62, 0.22) * rimGlow * 0.26;
    col = mix(col, behind * 1.04, 0.42 * pow(e, 2.8));
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 5. Leaf Cuticle & Stoma Plates: domain-warped 2D Voronoi jigsaw epidermal pavement cells,
//    branching translucent veins, paired kidney-shaped stomatal guard cells + chloroplasts,
//    feathered ragged cellular edges (NO square grid, NO 3D Voronoi)
const leafFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  // Fast 2D 3x3 Voronoi returning (F1, F2 - F1, vec2 offset from cell center)
  vec4 vor2D(vec2 p, out float cellId) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float F1 = 8.0;
    float F2 = 8.0;
    vec2 o1 = vec2(0.0);
    cellId = 0.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 rnd = h22(i + g);
        vec2 o = g + 0.14 + 0.72 * rnd;
        vec2 diff = f - o;
        float d = length(diff);
        if (d < F1) {
          F2 = F1;
          F1 = d;
          o1 = diff;
          cellId = rnd.x;
        } else if (d < F2) {
          F2 = d;
        }
      }
    }
    return vec4(F1, F2 - F1, o1);
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;

    // Domain-warped 2D Voronoi jigsaw epidermal pavement cells
    vec2 warp1 = vec2(
      sin(p.y * 9.8 + vSeed * 6.2831),
      cos(p.x * 9.4 - vSeed * 4.91)
    ) * 0.34;
    vec2 warp2 = vec2(
      cos(p.y * 17.5 - p.x * 6.5 + vSeed * 3.1),
      sin(p.x * 16.8 + p.y * 7.2 - vSeed * 2.7)
    ) * 0.11;
    float cellId;
    vec4 vor = vor2D(p * 4.2 + warp1 + warp2 + vec2(vSeed * 7.0, vSeed * 3.0), cellId);
    float cellEdge = vor.y;
    float cellWall = 1.0 - smoothstep(0.025, 0.135, cellEdge);
    float cellDome = smoothstep(0.0, 0.28, cellEdge);

    // Ragged cellular botanical outline tearing naturally along jigsaw cell walls
    float ang = atan(p.y, p.x);
    float edgeR = 0.80 + 0.09 * sin(ang * 3.0 + vSeed * 6.28)
                + 0.05 * cos(ang * 5.0 - vSeed * 4.0)
                + 0.065 * (cellId - 0.5) - 0.045 * cellWall;
    float r = length(p * vec2(0.94, 1.08));
    if (r > edgeR) discard;
    float edgeSoft = smoothstep(edgeR, edgeR - 0.14, r);

    // Branching translucent leaf veins: curved midrib + two angled secondary veinlets
    float midX = p.x - 0.12 * sin(p.y * 2.4 + vSeed * 5.0);
    float mainVein = exp(-(midX * midX) / 0.0024);
    float b1 = abs((p.y - 0.12) - abs(midX) * 0.92);
    float b2 = abs((p.y + 0.36) - abs(midX) * 0.82);
    float sideVeins = (exp(-(b1 * b1) / 0.0011) + exp(-(b2 * b2) / 0.0010)) * smoothstep(0.03, 0.14, abs(midX));
    float vein = clamp(mainVein + sideVeins * 0.72, 0.0, 1.0);

    // Paired kidney-shaped stomatal guard cells packed with emerald chloroplasts around a recessed pore
    vec2 sPos1 = vec2(0.24 * sin(vSeed * 6.0 + 0.5), 0.14 * cos(vSeed * 5.0));
    vec2 sPos2 = vec2(-0.32 * cos(vSeed * 4.0), -0.26 * sin(vSeed * 7.0 + 1.0));
    vec2 sp1 = (p - sPos1) * vec2(4.4, 6.2);
    vec2 sp2 = (p - sPos2) * vec2(5.2, 7.2);
    float gOuter1 = 1.0 - smoothstep(0.62, 0.94, length(sp1));
    float gPore1 = 1.0 - smoothstep(0.14, 0.32, length(sp1 * vec2(1.05, 2.45)));
    float gMidSlit1 = exp(-(sp1.x * sp1.x) * 32.0) * (1.0 - smoothstep(0.45, 0.85, abs(sp1.y)));
    float guard1 = max(gOuter1 - gPore1 - gMidSlit1 * 0.45, 0.0);

    float gOuter2 = 1.0 - smoothstep(0.62, 0.94, length(sp2));
    float gPore2 = 1.0 - smoothstep(0.14, 0.32, length(sp2 * vec2(1.05, 2.45)));
    float gMidSlit2 = exp(-(sp2.x * sp2.x) * 32.0) * (1.0 - smoothstep(0.45, 0.85, abs(sp2.y)));
    float guard2 = max(gOuter2 - gPore2 - gMidSlit2 * 0.45, 0.0);

    float guard = clamp(guard1 + guard2, 0.0, 1.0);
    float pore = clamp(gPore1 + gPore2, 0.0, 1.0);
    // Tiny bright emerald chloroplasts packed inside the kidney-shaped guard cells
    float guardChloro = guard * smoothstep(0.56, 0.82, vnoise2(p * 34.0 + vSeed * 11.0));

    // Bump-map domed epidermal pavement cells, recessed anticlinal walls, raised veins & guard cells
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;
    vec3 T, B;
    orthoBasis(n, T, B);
    vec2 cellSlope = vor.zw * 0.42 * cellDome + vec2(-midX * mainVein * 6.0, 0.0);
    vec3 nb = normalize(n + T * cellSlope.x + B * cellSlope.y);

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    vec3 baseLeaf = mix(vec3(0.10, 0.30, 0.15), vec3(0.19, 0.44, 0.21), 0.35 + 0.45 * cellId + 0.20 * vSeed);
    vec3 wallCol = vec3(0.26, 0.52, 0.27);
    vec3 veinCol = vec3(0.48, 0.68, 0.40);
    vec3 guardCol = vec3(0.24, 0.56, 0.24);
    vec3 alb = mix(baseLeaf, wallCol, cellWall * 0.48);
    alb = mix(alb, veinCol, vein * 0.52);
    alb = mix(alb, guardCol, guard * 0.78);
    alb += vec3(0.14, 0.36, 0.10) * guardChloro;
    alb = mix(alb, vec3(0.02, 0.06, 0.05), pore * 0.90);

    vec3 behind = envDome(-v);
    vec3 col = alb * wetMountLight(nb) * 1.12;

    // Warm translucent backlit leaf chlorophyll SSS (stronger along thin veins and frayed edge)
    float sss = backlitSSS(v, nb, c);
    col += vec3(0.32, 0.66, 0.20) * sss * (0.45 + 0.45 * vein + 0.30 * (1.0 - edgeSoft));

    // Nomarski DIC optical relief across domed pavement cells and stomatal guard lips
    float dic = dicRelief(nb, c, 0.28);
    col *= (1.0 + dic * 0.42);

    // Subtle sunlit caustic dapple on waxy cuticle + soft dielectric Fresnel sheen
    float causticDapple = 0.5 + 0.5 * sin(p.x * 9.0 + uTime * 0.45) * cos(p.y * 8.5 - uTime * 0.38);
    col += uSunColor * causticDapple * 0.08 * uLight * smoothstep(0.1, 0.7, dot(nb, uSunDir));
    col = mix(col, envDome(reflect(-v, nb)), dielectricFresnel(e) * 0.72);

    // Softly feather torn cellular edge into deep water behind it
    col = mix(behind, col, edgeSoft);
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 6. Micro-Cellulose Fibres: flattened twisted cellulose ribbon with longitudinal microfibril
//    striations, frayed translucent ends, and silky birefringent pearlescent sheen
const fibreFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    float th = vUv.x * 6.2831853;
    float t = vUv.y;

    // Frayed longitudinal microfibril tips at both ends of the cellulose ribbon
    float endDist = min(t, 1.0 - t) / 0.14;
    float fibrilStrands = 0.5 + 0.5 * sin(th * 12.0 + vSeed * 19.0);
    float microNoise = vnoise2(vec2(vUv.x * 18.0 + vSeed * 7.0, t * 24.0));
    float fray = mix(fibrilStrands, microNoise, 0.42);
    if (endDist < 1.0 && fray < (1.0 - endDist) * 0.72) discard;
    float tipFade = smoothstep(0.0, 1.0, endDist);

    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;
    vec3 T, B;
    orthoBasis(n, T, B);

    // Longitudinal microfibril normal striations running along the twisted ribbon
    float striaPhase = th * 14.0 + t * 9.0 + vSeed * 6.2831;
    float fibrils = 0.5 + 0.5 * sin(striaPhase);
    float fineFibrils = vnoise2(vec2(vUv.x * 28.0 + vSeed * 4.0, t * 14.0));
    vec3 nb = normalize(n + T * (0.14 * cos(striaPhase) + 0.10 * (fineFibrils - 0.5)));

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    vec3 behind = envDome(-v);
    vec3 refr = envDome(safeRefract(-v, nb, 0.89));
    vec3 refl = envDome(reflect(-v, nb));

    // Silky translucent ivory-celadon cellulose with subtle crystalline birefringence
    vec3 ivory = mix(vec3(0.76, 0.80, 0.75), vec3(0.90, 0.88, 0.82), fibrils * 0.65 + fineFibrils * 0.35);
    vec3 birefring = mix(vec3(1.0), thinFilm(c, 310.0 + 110.0 * fibrils), 0.22);
    vec3 body = mix(refr * ivory, ivory * wetMountLight(nb) * 1.12, 0.54) * birefring;

    // Warm translucent backlit SSS + Nomarski DIC striation relief
    float sss = backlitSSS(v, nb, c);
    body += vec3(0.78, 0.80, 0.70) * sss * 0.36;
    float dic = dicRelief(nb, c, 0.26);
    body *= (1.0 + dic * 0.40);

    vec3 col = mix(body, mix(behind, refl * birefring, 0.55), dielectricFresnel(e));
    // Dissolve frayed translucent tips smoothly into water
    col = mix(behind, col, 0.32 + 0.68 * tipFade);
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 7. Quartz / Calcite Micro-Crystals: doubly-terminated asymmetric prism with horizontal growth
//    striations, internal milky mineral inclusions, and crisp prismatic edge glints
const crystalFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;
    vec3 T, B;
    orthoBasis(n, T, B);

    // Horizontal quartz growth striations across the prism shaft faces
    float shaftMask = smoothstep(0.68, 0.50, abs(vLocal.y));
    float striaPhase = vLocal.y * 54.0 + vSeed * 12.0;
    float striaSlope = cos(striaPhase) * shaftMask;
    vec3 nb = normalize(n + B * (0.065 * striaSlope));

    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    vec3 behind = envDome(-v);
    vec3 refrDir = safeRefract(-v, nb, 0.72);
    vec3 refr = envDome(refrDir);
    vec3 refl = envDome(reflect(-v, nb));

    // Internal milky mineral inclusions & silicate veil fractures along refracted interior path
    vec2 incUv = vLocal.xy * 2.6 + refrDir.xy * 0.42 + vec2(vSeed * 9.0, vLocal.z * 1.4);
    float milky = smoothstep(0.38, 0.80, fbm2(incUv)) * (0.45 + 0.55 * smoothstep(0.95, 0.2, abs(vLocal.y)));
    vec3 mineralTint = mix(vec3(0.90, 0.97, 1.0), vec3(0.96, 0.92, 0.99), smoothstep(0.35, 0.85, vSeed));
    vec3 prism = mix(vec3(1.0), thinFilm(c, 270.0 + 180.0 * vSeed), 0.28);

    vec3 interior = mix(refr * mineralTint, mix(uSky, uSunColor, 0.42) * 0.78, milky * 0.42);
    vec3 body = mix(interior, refl * prism, 0.14 + 0.56 * pow(e, 2.3));

    // Subtle DIC facet-edge contrast + authentic crisp crystalline prism glints
    float dic = dicRelief(nb, c, 0.22);
    body *= (1.0 + dic * 0.30);
    float spec = pow(max(dot(reflect(-v, nb), uSunDir), 0.0), 64.0);
    float shimmer = 0.78 + 0.22 * sin(uTime * 1.2 + vSeed * 20.0);
    body += uSunColor * spec * (0.60 + 0.82 * uLight) * shimmer;
    body += uSunColor * 0.09 * pow(e, 2.2) * (0.35 + 0.65 * uNight);

    vec3 col = mix(body, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 8. Suspended Micro Air Bubbles: smooth 16x10 sphere with physically accurate dark TIR ring,
//    warm internal caustic crescent, and crisp meniscus Fresnel rim
const bubbleFragment = /* glsl */ `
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

    vec3 behind = envDome(-v);
    vec3 refl = envDome(reflect(-v, n));
    vec3 refr = envDome(safeRefract(-v, n, 1.20));

    // Real air-in-water optics (n_air/n_water = 0.75 -> critical cos theta_c ~ 0.66):
    // magnified clear window at center, sharp dark total-internal-reflection ring, crisp meniscus rim
    float tirRing = smoothstep(0.68, 0.50, c) * (1.0 - smoothstep(0.32, 0.16, c));
    float rimFresnel = smoothstep(0.34, 0.06, c);
    vec3 irid = mix(vec3(1.0), thinFilm(c, 350.0 + 90.0 * vSeed), 0.20);

    vec3 centerCol = mix(behind, refr * 1.14, 0.80);
    vec3 darkTir = uDeep * 0.22 * (0.70 + 0.30 * uLight);
    vec3 col = mix(centerCol, darkTir, tirRing * 0.86);

    // Warm internal caustic crescent focused along the anti-solar inner TIR arc
    float antiSun = pow(max(dot(-n, uSunDir), 0.0), 2.8);
    float causticArc = smoothstep(0.74, 0.44, c) * (1.0 - smoothstep(0.36, 0.18, c));
    col += uSunColor * vec3(1.08, 0.96, 0.78) * antiSun * causticArc * (0.28 + 0.76 * uLight);

    // Crisp meniscus Fresnel reflection rim
    col = mix(col, refl * irid * 1.06, rimFresnel * 0.90);

    // Crisp solar/lunar pinhole highlight + soft opposing meniscus bounce
    vec3 h = normalize(uSunDir + v);
    float spec = pow(max(dot(n, h), 0.0), 110.0);
    float bounce = pow(max(dot(-n, h), 0.0), 22.0) * 0.24;
    col += uSunColor * (spec * (1.05 + 1.15 * uLight) + bounce * (0.25 + 0.45 * uLight));

    // Subtle moonlit cyan O2 oasis rim glow at night
    col += vec3(0.08, 0.28, 0.36) * rimFresnel * uNight * uEmit;

    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 9. Organic Detritus — Multi-Layered Gossamer Biofilm / Pond Scum Veils:
//    domain-warped 2D FBM alpha-perforated mucilage webs, humic/EPS fibers,
//    trapped bacterial micro-colonies, and honeyed backlit SSS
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

    float isStrand = step(1.05, vUv.y);
    vec2 suv = isStrand > 0.5 ? vec2(vUv.x, clamp(vUv.y - 1.1, 0.0, 1.0)) : vUv;

    // Soft organic boundary fade strictly inside the quad boundary so close-up veil corners never show
    float edgeMask;
    if (isStrand > 0.5) {
      float across = sin(3.14159265 * suv.x);
      float along = smoothstep(0.0, 0.18, suv.y) * smoothstep(1.0, 0.62, suv.y);
      edgeMask = across * along;
    } else {
      vec2 dc = (suv - 0.5) * 2.0;
      float r = length(dc);
      float ang = atan(dc.y, dc.x);
      float ruffle = 0.72 + 0.10 * sin(ang * 3.0 + vSeed * 6.28) + 0.05 * cos(ang * 5.0 - vSeed * 4.1);
      float boxFade = smoothstep(0.0, 0.18, min(min(suv.x, 1.0 - suv.x), min(suv.y, 1.0 - suv.y)));
      edgeMask = smoothstep(ruffle, ruffle * 0.22, r) * boxFade;
    }
    if (edgeMask < 0.01) discard;

    // Domain-warped 2D FBM mucilage web & fibrous humic/EPS strands (zero 3D Voronoi)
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
    float epsStrand = pow(1.0 - abs(webFbm * 2.0 - 1.0), 2.4);
    float microFibers = pow(1.0 - abs(fineFbm * 2.0 - 1.0), 3.0);
    float veilDensity = clamp(webFbm * 0.68 + epsStrand * 0.58 + microFibers * 0.28, 0.0, 1.0);
    float perforation = smoothstep(0.24, 0.66, veilDensity * (0.72 + 0.45 * edgeMask));

    // On EPS tendrils, emphasize stretched lengthwise mucilage filaments
    float strandThreads = 0.55 + 0.45 * sin(suv.x * 16.0 + warp.x * 5.0);
    float mask = mix(perforation, smoothstep(0.18, 0.72, strandThreads * (0.45 + 0.65 * webFbm)), isStrand) * edgeMask;
    if (mask < 0.025) discard;

    // Trapped microscopic bright bacterial micro-colonies & amber-green algal shreds
    float flocCore = smoothstep(0.48, 0.82, webFbm) * edgeMask;
    float colonies = smoothstep(0.74, 0.90, vnoise2(q * 9.5 + vec2(vSeed * 13.0, 2.4))) * flocCore;
    float algalShred = smoothstep(0.62, 0.85, vnoise2(q * 2.3 + vec2(4.1, vSeed * 7.0))) * (1.0 - isStrand);

    // Warm humic umber flocs, gossamer amber-gold EPS mucilage, mossy algal wisps, phase-bright micro-colonies
    vec3 humicCol = mix(vec3(0.26, 0.18, 0.10), vec3(0.46, 0.33, 0.17), webFbm);
    vec3 epsCol = mix(vec3(0.56, 0.48, 0.30), vec3(0.72, 0.62, 0.40), epsStrand);
    vec3 algalCol = vec3(0.24, 0.40, 0.18);
    vec3 alb = mix(epsCol, humicCol, flocCore * 0.76);
    alb = mix(alb, algalCol, algalShred * 0.48);
    alb = mix(alb, vec3(0.84, 0.86, 0.68), colonies * 0.78);

    // Perturb normal softly along mucilage web ridges for Nomarski DIC relief
    vec3 T, B;
    orthoBasis(n, T, B);
    vec3 nb = normalize(n + (T * (warp.x - 0.5) + B * (warp.y - 0.5)) * 0.34);

    vec3 col = alb * wetMountLight(nb) * 1.15;

    // Honeyed backlit SSS glowing through gossamer scum veils and EPS threads
    float sss = backlitSSS(v, nb, c);
    col += mix(vec3(0.92, 0.62, 0.22), vec3(0.62, 0.74, 0.28), algalShred * 0.5) * sss * (0.48 + 0.52 * epsStrand);

    // Delicate Nomarski DIC phase relief on EPS fibers & trapped colonies
    float dic = dicRelief(nb, c, 0.25);
    col *= (1.0 + dic * 0.36);
    col += max(dic, 0.0) * vec3(0.32, 0.28, 0.20) * colonies * (0.4 + 0.6 * uLight);

    // Subtle moonlit sheen so drifting biofilm veils remain gently legible without glowing
    col += vec3(0.015, 0.022, 0.014) * (epsStrand * 0.4 + colonies * 0.8) * uNight * uEmit;

    float fogFactor = dewFog(vDist);
    // Gossamer translucency: feather edge-on veil folds silkily so intersecting sheets never show creases
    float foldSoft = mix(0.45 + 0.55 * smoothstep(0.04, 0.38, c), 1.0, isStrand);
    float alpha = mask * foldSoft * (0.28 + 0.36 * flocCore + 0.22 * epsStrand + 0.12 * pow(e, 1.4)) * (1.0 - fogFactor);
    alpha = clamp(alpha, 0.0, 0.80);
    if (alpha < 0.015) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// ------------------------------------------------------------------------------------------------
// Procedural Botanical Geometry Builders & Fast 256x256 Pollen Exine Texture Baker
// ------------------------------------------------------------------------------------------------

// Pre-bakes a 256x256 seamless toroidal reticulate + echinate height/AO/normal DataTexture (<= 8 ms).
// Channels: R = raised murus ridge + echinate spines, G = cavity AO, B/A = tangent-space normal gradient.
function bakePollenTexture(size = 256) {
  const half = size >> 1;
  const halfMask = half - 1;
  const grid = 8;
  const mask = grid - 1;
  const rnd = mulberry32(90210);
  const fx = new Float32Array(grid * grid);
  const fy = new Float32Array(grid * grid);
  for (let i = 0; i < grid * grid; i++) {
    fx[i] = 0.14 + 0.72 * rnd();
    fy[i] = 0.14 + 0.72 * rnd();
  }

  // Evaluate smooth Voronoi reticulate muri + junction bosses on half grid (4x faster), then
  // fuse 2x upsample + high-frequency 256x256 micro-echinate spinules + tangent normals in one pass.
  const hBuf = new Float32Array(half * half);
  const aoH = new Float32Array(half * half);
  const invHalfGrid = grid / half;

  for (let py = 0; py < half; py++) {
    const v = py * invHalfGrid;
    const iy = v | 0;
    const dy0 = v - iy;
    const rowOff = py * half;
    const rM = ((iy - 1) & mask) << 3;
    const r0 = (iy & mask) << 3;
    const rP = ((iy + 1) & mask) << 3;
    for (let px = 0; px < half; px++) {
      const u = px * invHalfGrid;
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
      let te = (Math.sqrt(f2) - d1 - 0.025) * 6.4516;
      te = te < 0 ? 0 : te > 1 ? 1 : te;
      const murus = 1 - te * te * (3 - 2 * te);

      let spine = 0;
      if (f3 - f1 < 0.36) {
        let ts = (Math.sqrt(f3) - d1 - 0.03) * 5.263;
        ts = ts < 0 ? 0 : ts > 1 ? 1 : ts;
        spine = 1 - ts * ts * (3 - 2 * ts);
      }

      const hv = murus * 0.68 + spine * 0.34;
      const idx = rowOff + px;
      hBuf[idx] = hv > 1 ? 1 : hv;
      const basin = d1 * 1.35;
      const ao = 0.34 + 0.66 * (murus * 0.65 + (basin > 1 ? 1 : basin) * 0.35);
      aoH[idx] = ao > 1 ? 1 : ao;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const sinTbl = new Float32Array(size);
  const cosTbl = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const a = (i / size) * Math.PI * 32;
    sinTbl[i] = Math.sin(a);
    cosTbl[i] = Math.cos(a);
  }

  for (let py = 0; py < size; py++) {
    const hy0 = py >> 1;
    const hy1 = (hy0 + 1) & halfMask;
    const hyM = (hy0 - 1) & halfMask;
    const oddY = py & 1;
    const r0 = hy0 * half;
    const r1 = hy1 * half;
    const rM = hyM * half;
    const row = py * size;
    const sy = sinTbl[py];
    const cy = cosTbl[py];
    for (let px = 0; px < size; px++) {
      const hx0 = px >> 1;
      const hx1 = (hx0 + 1) & halfMask;
      const hxM = (hx0 - 1) & halfMask;
      const oddX = px & 1;
      let h, ao, gx, gy;
      if (!oddX && !oddY) {
        h = hBuf[r0 + hx0];
        ao = aoH[r0 + hx0];
        gx = (hBuf[r0 + hx1] - hBuf[r0 + hxM]) * 0.9;
        gy = (hBuf[r1 + hx0] - hBuf[rM + hx0]) * 0.9;
      } else if (oddX && !oddY) {
        const a = hBuf[r0 + hx0], b = hBuf[r0 + hx1];
        h = 0.5 * (a + b);
        ao = 0.5 * (aoH[r0 + hx0] + aoH[r0 + hx1]);
        gx = (b - a) * 1.8;
        gy = 0.45 * ((hBuf[r1 + hx0] + hBuf[r1 + hx1]) - (hBuf[rM + hx0] + hBuf[rM + hx1]));
      } else if (!oddX && oddY) {
        const a = hBuf[r0 + hx0], b = hBuf[r1 + hx0];
        h = 0.5 * (a + b);
        ao = 0.5 * (aoH[r0 + hx0] + aoH[r1 + hx0]);
        gx = 0.45 * ((hBuf[r0 + hx1] + hBuf[r1 + hx1]) - (hBuf[r0 + hxM] + hBuf[r1 + hxM]));
        gy = (b - a) * 1.8;
      } else {
        const a = hBuf[r0 + hx0], b = hBuf[r0 + hx1], c = hBuf[r1 + hx0], d = hBuf[r1 + hx1];
        h = 0.25 * (a + b + c + d);
        ao = 0.25 * (aoH[r0 + hx0] + aoH[r0 + hx1] + aoH[r1 + hx0] + aoH[r1 + hx1]);
        gx = 0.9 * ((b + d) - (a + c));
        gy = 0.9 * ((c + d) - (a + b));
      }
      // Crisp 256x256 micro-echinate spinules perched along raised muri with exact analytical gradient
      const sx = sinTbl[px];
      const cx = cosTbl[px];
      const spinMask = h > 0.35 ? (h - 0.35) * 0.24 : 0;
      const hv = h + (0.5 + 0.5 * sx * sy) * spinMask;
      const gx2 = (gx + cx * sy * spinMask * 1.6) * 0.5 + 0.5;
      const gy2 = (gy + sx * cy * spinMask * 1.6) * 0.5 + 0.5;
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
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// 1. Spirogyra smooth S-curved filament with pinched cellular cross-wall septa (10 x 16 = 320 tris)
function buildAlgaeGeometry(radial = 10, heightSegs = 16) {
  const ringVerts = radial + 1;
  const vertCount = (heightSegs + 1) * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    // Compress end rings near y = +-1 so Spirogyra filaments terminate in rounded barrel-cell caps
    let t;
    if (iy === 0) t = 0.0;
    else if (iy === 1) t = 0.025;
    else if (iy === heightSegs - 1) t = 0.975;
    else if (iy === heightSegs) t = 1.0;
    else t = 0.075 + ((iy - 2) / Math.max(heightSegs - 4, 1)) * 0.85;

    const y = t * 2 - 1;
    // Pinched interior cross-wall septa dividing 4 smooth cellular compartments
    const s = Math.sin(t * Math.PI * 4);
    const interiorMask = smoothstep(0.06, 0.15, t) * smoothstep(0.94, 0.85, t);
    const septumPinch = 1.0 - 0.14 * interiorMask * Math.exp(-(s * s) / 0.045);
    const bodyTaper = 1.0 - 0.10 * t * t;
    let endCap;
    if (iy === 0 || iy === heightSegs) endCap = 0.12;
    else if (iy === 1 || iy === heightSegs - 1) endCap = 0.86 * bodyTaper;
    else endCap = bodyTaper * septumPinch;

    const cx = 0.46 * Math.sin(t * Math.PI * 1.65);
    const cz = 0.28 * Math.cos(t * Math.PI * 1.35 - 0.45);
    for (let ix = 0; ix <= radial; ix++) {
      const u = ix / radial;
      const th = u * Math.PI * 2;
      const vi = iy * ringVerts + ix;
      pos[vi * 3] = cx + Math.cos(th) * endCap;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = cz + Math.sin(th) * endCap;
      uv[vi * 2] = u;
      uv[vi * 2 + 1] = t;
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radial; ix++) {
      const a = iy * ringVerts + ix;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// 2. Alchemilla arched epidermal glass trichome with flared multicellular pedestal (12 x 12 = 288 tris)
function buildTrichomeGeometry(radial = 12, heightSegs = 12) {
  const ringVerts = radial + 1;
  const vertCount = (heightSegs + 1) * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;
    const y = t * 2 - 1;
    // Graceful botanical arch + flared multicellular basal pedestal tapering to fine hyaline tip
    const pedestal = 0.56 * Math.exp(-t * 10.5);
    let r = (1.0 - 0.80 * Math.pow(t, 0.88)) + pedestal;
    if (iy === heightSegs) r = 0.035;
    const archX = 0.62 * t * t;
    const archZ = 0.20 * Math.sin(t * Math.PI * 0.85);
    const baseLobeAmp = 0.09 * Math.exp(-t * 9.0);
    for (let ix = 0; ix <= radial; ix++) {
      const u = ix / radial;
      const th = u * Math.PI * 2;
      const flute = 1.0 + 0.022 * Math.cos(10 * th + t * 3.8) + baseLobeAmp * Math.cos(6 * th);
      const vi = iy * ringVerts + ix;
      pos[vi * 3] = archX + Math.cos(th) * r * flute;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = archZ + Math.sin(th) * r * flute;
      uv[vi * 2] = u;
      uv[vi * 2 + 1] = t;
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radial; ix++) {
      const a = iy * ringVerts + ix;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// 3. Navicula pennate silica frustule with rounded capitate apices & girdle bevel (12 x 10 = 216 tris)
function buildDiatomGeometry(radial = 12, lengthSegs = 10) {
  const ringVerts = radial + 1;
  const rings = lengthSegs - 1;
  const vertCount = 2 + rings * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  pos[0] = 0; pos[1] = -1; pos[2] = 0; uv[0] = 0.5; uv[1] = 0;
  pos[3] = 0; pos[4] = 1; pos[5] = 0; uv[2] = 0.5; uv[3] = 1;

  for (let iy = 0; iy < rings; iy++) {
    const t = (iy + 1) / lengthSegs;
    const y = t * 2 - 1;
    const ay = Math.abs(y);
    const sinP = Math.sin(Math.PI * t);
    // Navicula capitate apices: gentle neck pinch around |y|=0.76, rounded knob around |y|=0.88
    const pinch = 1.0 - 0.16 * Math.exp(-Math.pow((ay - 0.74) / 0.11, 2));
    const capitate = 1.0 + 0.18 * Math.exp(-Math.pow((ay - 0.87) / 0.085, 2));
    const wx = Math.pow(sinP, 0.72) * pinch * capitate;
    const wz = 0.40 * Math.pow(sinP, 0.58) * (0.94 + 0.06 * capitate);
    for (let ix = 0; ix <= radial; ix++) {
      const u = ix / radial;
      const th = u * Math.PI * 2;
      const vi = 2 + iy * ringVerts + ix;
      // Distinct epitheca/hypotheca girdle bevel along valve shoulders
      const girdle = 1.0 + 0.075 * Math.cos(th * 2) - 0.03 * Math.cos(th * 4);
      pos[vi * 3] = Math.cos(th) * wx * girdle;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = Math.sin(th) * wz * girdle;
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
  return geo;
}

// 4. Sculpted Wildflower Pollen Grain (Icosahedron detail 3 = 320 tris in Three r186) with 3 recessed
//    tricolporate germination furrows + micro-echinate silhouette bumps and smooth analytical normals
function pollenRadius(nx, ny, nz) {
  const ang = Math.atan2(nz, nx);
  const eq = Math.max(0, 1 - ny * ny);
  // 3 recessed equatorial germination colpi (tricolporate furrows) + central germ pore dimple
  const c3 = Math.cos(3 * ang);
  const colpus = smoothstep(0.68, 0.96, c3) * Math.pow(eq, 1.35);
  const pore = smoothstep(0.86, 0.99, c3) * Math.exp(-(ny * ny) * 14);
  // Subtle micro-echinate bumps breaking up the sphere silhouette outside the furrows
  const s1 = Math.sin(nx * 11.3 + ny * 9.7) * Math.cos(nz * 10.9 - nx * 6.1);
  const s2 = Math.cos(ny * 13.1 - nz * 11.7 + nx * 7.3);
  const echinate = Math.max(0, s1 * 0.6 + s2 * 0.4) * (1 - colpus * 0.85);
  return 1.0 - 0.145 * colpus - 0.035 * pore + 0.055 * echinate;
}

function buildPollenGeometry() {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const pos = geo.attributes.position;
  const norm = new Float32Array(pos.count * 3);
  const eps = 0.015;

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

    // Smooth tangent-plane finite-difference normal (avoids flat-faceted normals on non-indexed icosahedron)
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

// 5. Leaf Cuticle & Stoma Plate (gently undulating 10x10 botanical plate = 200 tris)
function buildLeafPlateGeometry() {
  const geo = new THREE.PlaneGeometry(2, 2, 10, 10);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const r2 = x * x + y * y;
    const z = 0.16 * Math.sin(x * 1.65) + 0.13 * Math.cos(y * 1.8)
            + 0.05 * Math.sin((x + y) * 2.8) - 0.13 * r2;
    p.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 6. Micro-Cellulose Fibre: flattened twisted cellulose ribbon with central lumen crease (8 x 12 = 192 tris)
function buildFibreGeometry(radial = 8, lengthSegs = 12) {
  const ringVerts = radial + 1;
  const vertCount = (lengthSegs + 1) * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  for (let iy = 0; iy <= lengthSegs; iy++) {
    const t = iy / lengthSegs;
    const y = t * 2 - 1;
    const cx = 0.68 * Math.sin(t * Math.PI);
    const cz = 0.34 * Math.sin(t * Math.PI * 2);
    const twist = t * 7.2 + 0.6 * Math.sin(t * Math.PI * 2);
    // Gently splayed frayed tips along width, pinched slightly in thickness
    const endSplay = 1.0 + 0.18 * Math.pow(Math.abs(y), 4);
    const cap = iy === 0 || iy === lengthSegs ? 0.55 : 1.0;
    const ct = Math.cos(twist);
    const st = Math.sin(twist);
    for (let ix = 0; ix <= radial; ix++) {
      const u = ix / radial;
      const th = u * Math.PI * 2;
      // Flattened cellulose ribbon cross-section (1.18 : 0.28) with subtle collapsed lumen crease
      const cosT = Math.cos(th);
      const sinT = Math.sin(th);
      const lumenPinch = 1.0 - 0.30 * Math.exp(-cosT * cosT * 5.0);
      const rx = cosT * 1.18 * endSplay * cap;
      const rz = sinT * 0.28 * lumenPinch * cap;
      const vi = iy * ringVerts + ix;
      pos[vi * 3] = cx + rx * ct - rz * st;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = cz + rx * st + rz * ct;
      uv[vi * 2] = u;
      uv[vi * 2 + 1] = t;
    }
  }

  for (let iy = 0; iy < lengthSegs; iy++) {
    for (let ix = 0; ix < radial; ix++) {
      const a = iy * ringVerts + ix;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// 7. Doubly-Terminated Asymmetric Hexagonal Quartz Prism (48 flat-shaded tris, non-indexed)
function buildCrystalGeometry() {
  const sides = 6;
  const topTip = [0.06, 1.04, -0.04];
  const botTip = [-0.05, -0.96, 0.04];
  const topCrown = [];
  const hi = [];
  const lo = [];
  const botCrown = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    // Asymmetric alternating r / z quartz rhombohedral face radii
    const r = 0.84 + 0.18 * (i % 2) + 0.05 * Math.cos(a * 2 + 0.6);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    topCrown.push([ca * r * 0.56 + 0.04, 0.78 + 0.04 * (i % 2), sa * r * 0.56 - 0.02]);
    hi.push([ca * r, 0.50 + 0.05 * ((i + 1) % 2), sa * r]);
    lo.push([ca * r * 0.96, -0.46 - 0.05 * (i % 2), sa * r * 0.96]);
    botCrown.push([ca * r * 0.54 - 0.03, -0.74 - 0.03 * ((i + 1) % 2), sa * r * 0.54 + 0.02]);
  }
  const verts = [];
  const uvs = [];
  const pushTri = (a, b, c) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(
      Math.atan2(a[2], a[0]) / (Math.PI * 2) + 0.5, a[1] * 0.5 + 0.5,
      Math.atan2(b[2], b[0]) / (Math.PI * 2) + 0.5, b[1] * 0.5 + 0.5,
      Math.atan2(c[2], c[0]) / (Math.PI * 2) + 0.5, c[1] * 0.5 + 0.5,
    );
  };
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    // Top apex (6 tris) + top rhombohedral bevel (12 tris) + prism shaft (12 tris)
    // + bottom rhombohedral bevel (12 tris) + bottom apex (6 tris) = 48 tris
    pushTri(topTip, topCrown[j], topCrown[i]);
    pushTri(topCrown[i], topCrown[j], hi[i]);
    pushTri(topCrown[j], hi[j], hi[i]);
    pushTri(hi[i], hi[j], lo[i]);
    pushTri(hi[j], lo[j], lo[i]);
    pushTri(lo[i], lo[j], botCrown[i]);
    pushTri(lo[j], botCrown[j], botCrown[i]);
    pushTri(botTip, botCrown[i], botCrown[j]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geo.computeVertexNormals();
  return geo;
}

// 9. Multi-Layered Gossamer Biofilm / Pond Scum Veils (160 tris per cluster):
//    3 intersecting curved, ruffled translucent veil sheets (3 x 40 = 120 tris)
//    + 2 curling tapered wispy EPS mucilage strands (2 x 20 = 40 tris).
function buildDetritusGeometry() {
  const pos = [];
  const uv = [];
  const indices = [];

  const rotEuler = new THREE.Euler();
  const rotMat = new THREE.Matrix4();
  const v = new THREE.Vector3();

  // Helper: append one curved, ruffled translucent veil sheet (5 x 4 quads = 40 tris)
  const addVeilSheet = (rx, ry, rz, sx, sy, rufflePhase, cupDepth, ox, oy, oz) => {
    const segX = 5;
    const segY = 4;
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
          0.20 * Math.sin(px * 1.9 + rufflePhase) * Math.cos(py * 1.75 - rufflePhase * 0.7) +
          0.11 * Math.sin((px - py) * 2.4 + rufflePhase * 1.3) -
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

  // Helper: append one wispy curling EPS mucilage ribbon strand (10 x 1 quads = 20 tris)
  // Encodes uv.y in [1.1, 2.1] so fragment shader recognizes strand mode cleanly
  const addEpsStrand = (rx, ry, rz, len, width, curlPhase) => {
    const segs = 10;
    const baseVert = pos.length / 3;
    rotEuler.set(rx, ry, rz);
    rotMat.makeRotationFromEuler(rotEuler);

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const u = t * 2 - 1;
      const cx = u * len;
      const cy = 0.26 * Math.sin(t * Math.PI * 1.45 + curlPhase) * (0.45 + 0.55 * Math.abs(u));
      const cz = 0.22 * Math.cos(t * Math.PI * 1.25 - curlPhase);
      const w = width * (0.24 + 0.76 * Math.sin(t * Math.PI));
      const twist = t * 2.6 + curlPhase;
      const ny = Math.cos(twist) * w;
      const nz = Math.sin(twist) * w;

      v.set(cx, cy - ny, cz - nz).applyMatrix4(rotMat);
      pos.push(v.x, v.y, v.z);
      uv.push(0, 1.1 + t);

      v.set(cx, cy + ny, cz + nz).applyMatrix4(rotMat);
      pos.push(v.x, v.y, v.z);
      uv.push(1, 1.1 + t);
    }

    for (let i = 0; i < segs; i++) {
      const a = baseVert + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  };

  // 3 intersecting curved, ruffled biofilm veils for rich 3D gossamer volume from every view angle
  addVeilSheet(0.18, 0.10, -0.14, 1.38, 1.12, 0.4, 0.10, 0.0, 0.0, 0.0);
  addVeilSheet(1.04, 0.62, 0.45, 1.24, 1.02, 2.3, 0.09, 0.08, -0.05, 0.04);
  addVeilSheet(-0.96, -0.54, 0.78, 1.18, 0.94, 4.1, 0.09, -0.06, 0.06, -0.05);

  // 2 trailing wispy EPS mucilage strands drifting out from the biofilm veil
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
    uShearDir: envUniforms.uShearDir ?? { value: DEFAULT_SHEAR },
    uAmbientDepth: envUniforms.uAmbientDepth ?? { value: DEFAULT_AMBIENT_DEPTH },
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
    this._pollenTex = bakePollenTexture(256);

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
        count: 10,
        geometry: buildAlgaeGeometry(10, 16),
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
          hh: 3.4 + rnd() * 2.6,
          tilt: [(rnd() - 0.5) * 0.35, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.35],
        }),
        yRange: [-11.5, -1.5],
        rRange: [9.0, 27.5],
        shadeMul: 3.0,
        o2Rate: 0.26,
        nutrientRate: 0.02,
      },
      {
        catalogId: 'leaf_trichome',
        count: 8,
        geometry: buildTrichomeGeometry(12, 12),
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
          { pos: [-14.8, -1.2, -6.2], r: 1.35, hh: 10.5, tilt: [0.12, 0.4, -0.08] },
          { pos: [-20.5, -2.5, 6.8], r: 1.50, hh: 11.5, tilt: [-0.10, 1.8, 0.09] },
          { pos: [11.5, -2.0, -11.0], r: 1.25, hh: 9.8, tilt: [0.06, 2.5, 0.12] },
        ],
        makeRandom: (rnd, p) => ({
          pos: p,
          r: 1.05 + rnd() * 0.55,
          hh: 7.8 + rnd() * 4.4,
          tilt: [(rnd() - 0.5) * 0.26, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.26],
        }),
        yRange: [-6.0, 1.5],
        rRange: [11.5, 29.0],
        shadeMul: 2.35,
        o2Rate: 0,
        nutrientRate: 0,
      },
      {
        catalogId: 'pennate_diatom',
        count: 10,
        geometry: buildDiatomGeometry(12, 10),
        material: makeDewMaterial(bobVertex, diatomFragment, {
          uBobAmp: { value: 0.07 },
          uTrembleAmp: { value: 0.0025 },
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
        rRange: [8.8, 28.0],
        shadeMul: 1.9,
        o2Rate: 0.16,
        nutrientRate: 0.03,
      },
      {
        catalogId: 'pollen_grain',
        count: 8,
        geometry: buildPollenGeometry(),
        material: makeDewMaterial(bobVertex, pollenFragment, {
          uPollenTex: { value: this._pollenTex },
          uBobAmp: { value: 0.05 },
          uTrembleAmp: { value: 0.003 },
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
        rRange: [10.0, 29.0],
        shadeMul: 1.55,
        o2Rate: 0,
        nutrientRate: 0.28,
      },
      {
        catalogId: 'leaf_fragment',
        count: 6,
        geometry: buildLeafPlateGeometry(),
        material: makeDewMaterial(swayMicroVertex, leafFragment, {
          uSwayMode: { value: 1.0 },
          uSwayAmp: { value: 0.045 },
          uTrembleAmp: { value: 0.004 },
        }, { side: THREE.DoubleSide }),
        solid: true,
        floating: false,
        grappleable: true,
        photoO2: true,
        shadeOpacity: 0.94,
        heroic: [
          { pos: [-11.5, -8.8, -3.6], r: 3.1, hh: 0.35, tilt: [-1.42, 0.4, 0.18] },
          { pos: [6.4, -10.2, -9.8], r: 3.4, hh: 0.35, tilt: [-1.52, -0.8, -0.14] },
        ],
        makeRandom: (rnd, p) => ({
          pos: p,
          r: 2.4 + rnd() * 1.35,
          hh: 0.35,
          tilt: [-1.48 + (rnd() - 0.5) * 0.38, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.32],
        }),
        yRange: [-14.0, -7.2],
        rRange: [10.5, 26.5],
        shadeMul: 1.45,
        o2Rate: 0.05,
        nutrientRate: 0.12,
        isPlate: true,
      },
      {
        catalogId: 'cellulose_fibre',
        count: 6,
        geometry: buildFibreGeometry(8, 12),
        material: makeDewMaterial(swayMicroVertex, fibreFragment, {
          uSwayMode: { value: 2.0 },
          uSwayAmp: { value: 0.22 },
          uTrembleAmp: { value: 0.008 },
        }, { side: THREE.DoubleSide }),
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
          r: 0.30 + rnd() * 0.18,
          hh: 5.8 + rnd() * 3.6,
          tilt: [1.1 + (rnd() - 0.5) * 0.7, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.8],
        }),
        yRange: [-10.0, 9.5],
        rRange: [11.5, 28.5],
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
        rRange: [8.8, 27.5],
        shadeMul: 1.15,
        o2Rate: 0,
        nutrientRate: 0,
      },
      {
        catalogId: 'air_bubble',
        count: 8,
        geometry: new THREE.SphereGeometry(1, 16, 10),
        material: makeDewMaterial(bobVertex, bubbleFragment, {
          uBobAmp: { value: 0.12 },
          uTrembleAmp: { value: 0.002 },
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
        rRange: [8.5, 28.0],
        shadeMul: 0,
        o2Rate: 0.38,
        nutrientRate: 0,
      },
      {
        catalogId: 'organic_detritus',
        count: 12,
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
        rRange: [7.8, 28.5],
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
        // Enforce strict 6 µm spawn clearance around (0,0,0) for every structure
        const boundR = Math.max(cfg.r, cfg.hh > 0 ? cfg.r * 1.2 : cfg.r);
        const dist0 = position.length();
        const minDist0 = SPAWN_CLEAR_RADIUS + boundR;
        if (dist0 < minDist0) {
          if (dist0 > 1e-4) position.multiplyScalar(minDist0 / dist0);
          else position.set(-minDist0, 0, 0);
        }

        euler.set(cfg.tilt[0], cfg.tilt[1], cfg.tilt[2]);
        const quat = new THREE.Quaternion().setFromEuler(euler);
        const axis = (spec.isPlate ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0))
          .applyQuaternion(quat)
          .normalize();
        const scale = spec.isPlate
          ? new THREE.Vector3(cfg.r, cfg.r * 0.82, cfg.r * 0.65)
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
      // Generous world-volume bounding sphere for frustumCulled = true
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
      if (d0 < SPAWN_CLEAR_RADIUS + 2.0) continue;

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
    // Wrap to opposite side of hero volume (hidden in soft distance fog) with small lateral jitter
    const targetDist = maxDist * (0.68 + 0.22 * this._rnd());
    const jx = (this._rnd() - 0.5) * 10;
    const jz = (this._rnd() - 0.5) * 10;
    s.position.x = heroPos.x - dx * invD * targetDist + jx;
    s.position.z = heroPos.z - dz * invD * targetDist + jz;

    if (s._floating) {
      s.position.y = heroPos.y + clamp(-dy * invD * targetDist * 0.45 + (this._rnd() - 0.5) * 10, -13, 14);
      s._baseY = s.position.y;
    } else if (!s._isPlate) {
      // Keep vertical stratum natural around hero's band
      s.position.y = heroPos.y * 0.35 + s._baseY * 0.65;
    }

    // Keep clear of immediate 7 µm halo around hero
    const hx = s.position.x - heroPos.x;
    const hy = s.position.y - heroPos.y;
    const hz = s.position.z - heroPos.z;
    const hd = Math.hypot(hx, hy, hz);
    if (hd < 8.5 && hd > 1e-4) {
      s.position.x = heroPos.x + (hx / hd) * 12;
      s.position.z = heroPos.z + (hz / hd) * 12;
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
        // Coherent gentle drop eddy matching water.js circulation feel
        s.position.x += (0.09 + 0.14 * Math.sin(t * 0.22 + ph)) * sp * stepDt;
        s.position.z += (0.04 + 0.14 * Math.cos(t * 0.19 + ph * 1.3)) * sp * stepDt;
        if (s.catalogId === 'air_bubble') {
          // Gentle buoyant oscillation
          s.position.y = s._baseY + Math.sin(t * 0.65 + ph) * 0.48;
        } else {
          s.position.y += Math.sin(t * 0.25 + ph) * 0.05 * sp * stepDt;
          // Slow organic tumble for pollen & detritus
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
  // If `outPush` is provided, writes cumulative push-out vector into `outPush` (zero when clear)
  // without mutating `pos`, and returns boolean `collided`.
  // If `outPush` is omitted, applies the push-out directly to `pos` in place and returns `collided`.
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

      // Fast bounding-sphere early reject
      const maxR = s.radius + s.halfHeight + radius;
      if (dx * dx + dy * dy + dz * dz >= maxR * maxR) continue;

      let vx, vy, vz, minDist;

      if (s._isPlate) {
        // Flattened disc/plate approximation: project onto plate plane normal (local +Z rotated by _quat -> use axis approximation or distance to plate)
        const ax = s.axis.x;
        const ay = s.axis.y;
        const az = s.axis.z;
        const h = dx * ax + dy * ay + dz * az;
        const radialSq = Math.max(dx * dx + dy * dy + dz * dz - h * h, 0);
        const plateR = s.radius * 0.85;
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
        // Closest point on capsule segment [C - A*hh, C + A*hh]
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

    // Clamp extreme overlapping impulses to keep swimming smooth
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
        // Ray P(u) = pos + D*u (u >= 0), segment Q(v) = C + A*v (v in [-hh, hh])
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
        // Sphere / plate shade proxy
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
          // Sunlit algae/diatoms emit O2 by day, respire gently at night
          oxygen += (s.o2Rate * light - 0.03 * night) * w;
        } else {
          // Suspended air bubbles enrich O2 24/7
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

  // Finds best grappleable structure & surface point ahead of player for Type IV Pili Grapple (G).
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

      // Vector from player to closest core point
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
        // Anchor right on the surface facing the player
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
  }
}
