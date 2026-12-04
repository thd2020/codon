import * as THREE from 'three';
import { envUniforms, envState } from './env-state.js';
import { clock, mulberry32 } from './materials.js';

// Real-life Alchemilla leaf dew-drop micro-landscape:
// 9 biologically authentic, discoverable, interactive micro-structures rendered in 9 InstancedMesh
// draw calls (<= 10 budget) and ~14,448 total triangles (<= 18,000 budget), with frustum culling,
// proper bounding spheres, zero per-frame JS allocations, and shaders linked directly to
// envUniforms + clock.uTime so the drop breathes seamlessly from Dawn -> Noon -> Dusk -> Night.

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

// ------------------------------------------------------------------------------------------------
// Shared GLSL Environment & Lighting Helpers (linked directly to envUniforms + clock.uTime)
// ------------------------------------------------------------------------------------------------
const DEW_ENV_GLSL = /* glsl */ `
  uniform vec3 uSunDir, uSunColor, uSky, uMid, uDeep, uFog;
  uniform float uLight, uNight, uEmit, uTime;

  vec3 envDome(vec3 d) {
    float y = d.y;
    vec3 col = mix(uFog, uMid, smoothstep(-0.04, -0.35, y));
    col = mix(col, uDeep, smoothstep(-0.25, -0.85, y));
    col = mix(col, uSky, smoothstep(0.0, 0.45, y));
    float s = max(dot(d, uSunDir), 0.0);
    col += uSunColor * (pow(s, 32.0) * 0.38 + pow(s, 6.0) * 0.08) * (0.24 + 0.76 * uLight);
    return col;
  }

  vec3 safeRefract(vec3 I, vec3 N, float eta) {
    vec3 r = refract(I, N, eta);
    return dot(r, r) > 1e-4 ? normalize(r) : reflect(I, N);
  }

  float dewFog(float dist) {
    float f = 0.022 * dist;
    return 1.0 - exp(-f * f);
  }

  vec3 thinFilm(float cosT, float nm) {
    float s2 = 1.0 - cosT * cosT;
    float opd = 2.0 * 1.42 * nm * sqrt(max(1.0 - s2 / 2.0164, 0.0));
    return 0.5 + 0.5 * cos(6.2831853 * opd / vec3(640.0, 530.0, 450.0));
  }
`;

// Exact inverse-transpose normal helper for non-uniformly scaled InstancedMesh matrices in GLSL1.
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
`;

const standardDewVertex = /* glsl */ `
  ${INSTANCED_VERTEX_HEADER}
  void main() {
    vLocal = position;
    vUv = uv;
    vSeed = aSeed;
    #ifdef USE_INSTANCING
      vec4 wp = modelMatrix * (instanceMatrix * vec4(position, 1.0));
      vN = transformNormal(mat3(instanceMatrix), normal);
    #else
      vec4 wp = modelMatrix * vec4(position, 1.0);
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
    float ph = uTime * (0.55 + 0.25 * aSeed) + aSeed * 6.2831853;
    vec3 p = position;
    p.x += swayAmp * (0.85 * sin(ph + position.y * 1.45) + 0.35 * sin(ph * 1.7 - position.y * 2.2));
    p.z += swayAmp * (0.70 * cos(ph * 0.85 + position.y * 1.25));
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

// Gently bobbing vertex shader for Navicula diatoms and micro air bubbles
const bobVertex = /* glsl */ `
  ${INSTANCED_VERTEX_HEADER}
  uniform float uBobAmp;
  void main() {
    vLocal = position;
    vUv = uv;
    vSeed = aSeed;
    float ph = uTime * (0.85 + 0.4 * aSeed) + aSeed * 6.2831853;
    vec3 p = position;
    p.y += sin(ph) * uBobAmp;
    p.x += cos(ph * 0.7) * uBobAmp * 0.45;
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
// 9 Distinct Custom Fragment Shaders (NO outlines; soft translucency, caustics, Day/Night harmony)
// ------------------------------------------------------------------------------------------------

// 1. Spirogyra Algal Filaments: translucent emerald-jade cylinder + twin spiral chloroplast ribbons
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

    float th = atan(vLocal.z, vLocal.x);
    // Double helical Spirogyra chloroplast ribbons + cellular cross-wall septa
    float helixA = sin(th * 2.0 + vLocal.y * 13.5 + vSeed * 6.2831);
    float helixB = sin(th * 2.0 - vLocal.y * 9.5 + vSeed * 3.1415 + 1.4);
    float ribbon = smoothstep(0.18, 0.72, max(helixA, helixB * 0.85));
    float pyrenoid = smoothstep(0.86, 0.98, helixA * sin(vLocal.y * 24.0 + vSeed * 12.0));
    float septum = smoothstep(0.92, 0.99, abs(sin(vLocal.y * 12.566)));

    vec3 behind = envDome(-v);
    vec3 refr = envDome(safeRefract(-v, n, 0.90));
    vec3 refl = envDome(reflect(-v, n));

    // Translucent sea-jade wall & saturated emerald chloroplast bands
    vec3 wallTint = vec3(0.56, 0.94, 0.72);
    vec3 chloroCol = mix(vec3(0.08, 0.42, 0.22), vec3(0.24, 0.68, 0.34), 0.5 + 0.5 * vSeed);
    chloroCol += vec3(0.20, 0.34, 0.14) * pyrenoid;

    float lit = 0.35 + 0.65 * clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    float sss = pow(max(dot(-v, uSunDir), 0.0), 2.6) * (0.25 + 0.75 * e) * uLight;

    vec3 body = mix(refr * wallTint, chloroCol * (uSky * 0.55 + uSunColor * lit * (0.32 + 0.68 * uLight)), ribbon * 0.74);
    body = mix(body, refr * vec3(0.76, 0.98, 0.85), septum * 0.35);
    // Sunlit chlorophyll transmission & daytime O2 shimmer
    body += vec3(0.22, 0.68, 0.32) * sss * (0.45 + 0.55 * ribbon);
    float spec = pow(max(dot(reflect(-v, n), uSunDir), 0.0), 22.0);
    body += uSunColor * spec * (0.14 + 0.24 * uLight);
    // Whisper of nocturnal emerald luminescence so fronds remain readable in moonlit dark
    body += vec3(0.04, 0.22, 0.16) * (0.25 + 0.75 * ribbon) * uNight * uEmit;

    float fres = 0.04 + 0.34 * pow(e, 3.2);
    vec3 col = mix(body, mix(behind, refl, 0.55), fres);
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 2. Alchemilla Leaf Trichomes: towering fluted glass hairs (sin(10*theta) fluting, opalescent refraction)
const trichomeFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;

    float th = atan(vLocal.z, vLocal.x);
    vec3 tng = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-4, 0.0, 1e-4));
    float flute = sin(th * 10.0 + vLocal.y * 1.15 + vSeed * 6.2831);
    n = normalize(n + 0.095 * flute * tng);

    float c = clamp(dot(n, v), 0.0, 1.0);
    float e = 1.0 - c;
    float fres = 0.04 + 0.36 * pow(e, 4.2);

    vec3 behind = envDome(-v);
    vec3 bent = envDome(safeRefract(-v, n, 0.80));
    vec3 celadon = mix(vec3(0.88, 0.98, 0.94), vec3(0.80, 0.94, 0.98), vSeed);
    vec3 thru = mix(behind, bent, 0.84) * celadon * (1.0 + 0.07 * flute);
    // Optical glass-rod focusing: luminous central caustic spine, soft darker refraction band near edge
    thru *= 1.0 + 0.18 * pow(c, 4.5) - 0.15 * smoothstep(0.38, 0.74, e) * (1.0 - smoothstep(0.78, 0.95, e));

    vec3 film = thinFilm(c, 320.0 + 140.0 * flute);
    vec3 refl = mix(behind, envDome(reflect(-v, n)) * (0.92 + 0.16 * film), 0.56);
    vec3 col = mix(thru, refl, fres);

    // Sun & moonlight catching the longitudinal crystal flutes
    float spec = pow(max(dot(reflect(-v, n), uSunDir), 0.0), 28.0);
    col += uSunColor * spec * (0.28 + 0.25 * uLight) * (0.7 + 0.3 * flute);
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 3. Navicula Pennate Diatoms ("Cathedral Windows"): silica iridescence, striae, warm golden-olive plastids
const diatomFragment = /* glsl */ `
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

    // Fine transverse silica striae & central longitudinal raphe slit
    float raphe = smoothstep(0.06, 0.19, abs(vLocal.x));
    float striae = 0.5 + 0.5 * sin(vLocal.y * 44.0);
    float ribs = striae * raphe * smoothstep(0.96, 0.72, abs(vLocal.y));

    // Paired warm golden-olive plastid lobes glowing inside the frustule
    vec2 pL = vec2((vLocal.x - 0.34) * 2.5, vLocal.y * 1.55);
    vec2 pR = vec2((vLocal.x + 0.34) * 2.5, vLocal.y * 1.55);
    float plastid = exp(-dot(pL, pL) * 2.2) + exp(-dot(pR, pR) * 2.2);
    plastid = clamp(plastid, 0.0, 1.0);

    vec3 behind = envDome(-v);
    vec3 refr = envDome(safeRefract(-v, n, 0.84));
    vec3 refl = envDome(reflect(-v, n));
    vec3 irid = thinFilm(c, 340.0 + 190.0 * vSeed + 65.0 * ribs);

    vec3 glass = mix(refr, refr * (0.86 + 0.28 * irid), 0.65);
    glass *= 0.94 + 0.12 * ribs;
    vec3 plastidCol = mix(vec3(0.46, 0.42, 0.10), vec3(0.72, 0.56, 0.14), uLight);
    float lit = 0.4 + 0.6 * clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);

    vec3 body = mix(glass, plastidCol * (uSunColor * lit * (0.45 + 0.65 * uLight) + uSky * 0.35), plastid * 0.68);
    // Faint warm golden-teal glow inside the frustule at night
    body += vec3(0.10, 0.18, 0.14) * plastid * uNight * uEmit;

    float fres = 0.08 + 0.44 * pow(e, 3.0);
    vec3 col = mix(body, mix(refl, refl * (0.78 + 0.42 * irid), 0.6), fres);
    float spec = pow(max(dot(reflect(-v, n), uSunDir), 0.0), 34.0);
    col += uSunColor * spec * (0.28 + 0.30 * uLight);

    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 4. Wildflower Pollen Grains: pre-baked 128x128 seamless Voronoi reticulate bump texture + warm SSS
const pollenFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  uniform sampler2D uPollenTex;
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);

    // Tile seamless 128x128 Voronoi reticulate texture across sphere UVs
    vec2 uv = vec2(vUv.x * 2.0 + vSeed, vUv.y * 1.5 + vSeed * 0.37);
    vec4 tex = texture2D(uPollenTex, uv);
    float ridge = tex.r;
    float lumen = tex.g;
    vec2 grad = (tex.ba * 2.0 - 1.0);

    // Build stable tangent basis from spherical normal
    vec3 up = abs(n.y) < 0.96 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(up, n));
    vec3 B = cross(n, T);
    vec3 nb = normalize(n + (T * grad.x + B * grad.y) * 0.38);

    float sd = dot(nb, uSunDir);
    float lit = smoothstep(-0.22, 0.55, sd);
    float c = clamp(dot(nb, v), 0.0, 1.0);
    float e = 1.0 - c;

    // Warm golden-amber sporopollenin ridges & translucent honeyed lumens
    vec3 lumenCol = mix(vec3(0.76, 0.50, 0.15), vec3(0.88, 0.66, 0.24), vSeed);
    vec3 murusCol = mix(vec3(0.95, 0.78, 0.38), vec3(1.0, 0.86, 0.50), vSeed);
    vec3 alb = mix(lumenCol * (0.78 + 0.24 * (1.0 - lumen)), murusCol, ridge);

    vec3 sunTerm = alb * uSunColor * (0.14 + 0.86 * lit) * (0.28 + 0.68 * uLight);
    vec3 ambTerm = alb * envDome(nb) * (0.58 - 0.16 * lit);
    // Warm subsurface rim glow when backlit by sun
    float sss = pow(max(dot(-v, uSunDir), 0.0), 2.2) * pow(e, 1.4) * (0.25 + 0.75 * uLight);
    vec3 col = sunTerm + ambTerm + vec3(0.92, 0.56, 0.16) * sss * 0.45;
    // Soft water-atmosphere halo round its limb (matches intro-micro pollen look)
    vec3 behind = envDome(-v);
    col = mix(col, behind * 1.04, 0.52 * pow(e, 2.4));
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 5. Leaf Cuticle & Stoma Plates: epidermal pavement cell lattice + guard-cell stomata
const leafFragment = /* glsl */ `
  ${DEW_ENV_GLSL}
  varying vec3 vWorld, vN, vLocal;
  varying vec2 vUv;
  varying float vSeed, vDist;

  void main() {
    // Organic scalloped botanical contour (zero rectangular corners)
    vec2 p = vUv * 2.0 - 1.0;
    float ang = atan(p.y, p.x);
    float edgeR = 0.86 + 0.10 * sin(ang * 3.0 + vSeed * 6.28) + 0.05 * cos(ang * 5.0 - vSeed * 4.0);
    float r = length(p * vec2(0.95, 1.12));
    if (r > edgeR) discard;
    float edgeSoft = smoothstep(edgeR, edgeR - 0.16, r);

    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;
    float c = clamp(dot(n, v), 0.0, 1.0);
    float e = 1.0 - c;

    // Wavy botanical pavement-cell lattice
    vec2 g = p * 5.5 + vec2(sin(p.y * 5.2 + vSeed * 6.0), cos(p.x * 5.0)) * 0.22;
    vec2 cell = abs(fract(g) - 0.5);
    float border = smoothstep(0.39, 0.48, max(cell.x, cell.y));

    // Central guard-cell stoma pair & dark stomatal slit
    vec2 sp = (p - vec2(0.12 * sin(vSeed * 6.0), 0.08 * cos(vSeed * 6.0))) * vec2(3.6, 5.2);
    float guardOuter = 1.0 - smoothstep(0.65, 0.95, length(sp));
    float pore = 1.0 - smoothstep(0.14, 0.34, length(sp * vec2(1.0, 2.2)));
    float guardRing = max(guardOuter - pore, 0.0);

    vec3 baseLeaf = mix(vec3(0.12, 0.34, 0.17), vec3(0.20, 0.44, 0.22), vSeed);
    vec3 cellWall = vec3(0.30, 0.56, 0.31);
    vec3 guardCol = vec3(0.34, 0.68, 0.30);
    vec3 alb = mix(baseLeaf, cellWall, border * 0.55);
    alb = mix(alb, guardCol, guardRing * 0.72);
    alb = mix(alb, vec3(0.03, 0.08, 0.06), pore * 0.85);

    float lit = 0.32 + 0.68 * clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    vec3 behind = envDome(-v);
    vec3 col = alb * (uSunColor * lit * (0.28 + 0.74 * uLight) + envDome(n) * 0.48);
    // Subtle sunlit caustic dapple on waxy cuticle
    float causticDapple = 0.5 + 0.5 * sin(p.x * 11.0 + uTime * 0.55) * cos(p.y * 10.0 - uTime * 0.45);
    col += uSunColor * causticDapple * 0.12 * uLight * smoothstep(0.1, 0.7, dot(n, uSunDir));
    // Wax cuticle Fresnel sheen
    col = mix(col, envDome(reflect(-v, n)), 0.06 + 0.28 * pow(e, 3.0));
    // Softly feather botanical edge into water behind it
    col = mix(behind, col, edgeSoft);
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 6. Micro-Cellulose Fibres: silky pearly-ivory twisted trunks spanning currents
const fibreFragment = /* glsl */ `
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

    float th = atan(vLocal.z, vLocal.x);
    float fibrils = 0.5 + 0.5 * sin(th * 6.0 + vLocal.y * 10.0 + vSeed * 6.2831);
    float lit = 0.4 + 0.6 * clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);

    vec3 behind = envDome(-v);
    vec3 refr = envDome(safeRefract(-v, n, 0.88));
    vec3 ivory = mix(vec3(0.84, 0.87, 0.83), vec3(0.92, 0.90, 0.85), fibrils);
    vec3 body = mix(refr * ivory, ivory * (uSunColor * lit * (0.28 + 0.62 * uLight) + uSky * 0.45), 0.58);
    // Silky anisotropic rim sheen
    float sheen = pow(e, 2.0) * (0.28 + 0.72 * uLight);
    body += uSunColor * sheen * (0.14 + 0.12 * fibrils);

    vec3 col = mix(body, mix(behind, envDome(reflect(-v, n)), 0.5), 0.05 + 0.30 * pow(e, 3.5));
    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 7. Quartz / Calcite Micro-Crystals: sparkling flat-faceted translucent prisms
const crystalFragment = /* glsl */ `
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
    vec3 refr = envDome(safeRefract(-v, n, 0.72));
    vec3 refl = envDome(reflect(-v, n));

    // Subtle quartz / amethyst / citrine mineral hue variation
    vec3 mineralTint = mix(vec3(0.92, 0.98, 1.0), vec3(0.96, 0.91, 1.0), smoothstep(0.3, 0.8, vSeed));
    vec3 prism = thinFilm(c, 260.0 + 220.0 * vSeed);
    vec3 body = mix(refr * mineralTint, refl * (0.85 + 0.30 * prism), 0.16 + 0.52 * pow(e, 2.4));

    // Crisp specular facet glints in both sunlight and moonlight
    float spec = pow(max(dot(reflect(-v, n), uSunDir), 0.0), 56.0);
    float shimmer = 0.75 + 0.25 * sin(uTime * 1.4 + vSeed * 20.0);
    body += uSunColor * spec * (0.65 + 0.85 * uLight) * shimmer;
    body += uSunColor * 0.10 * pow(e, 2.0) * (0.35 + 0.65 * uNight);

    vec3 col = mix(body, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 8. Suspended Micro Air Bubbles: analytical Fresnel + dark TIR critical ring + sky meniscus reflection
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
    vec3 refr = envDome(safeRefract(-v, n, 1.18));

    // Real air-in-water optics (n_air/n_water = 0.75 -> critical cos theta ~ 0.66):
    // clear magnified center, signature dark total-internal-reflection band, gleaming silver rim!
    float tirBand = smoothstep(0.72, 0.48, c) * (1.0 - smoothstep(0.36, 0.14, c));
    float rimReflect = smoothstep(0.42, 0.08, c);
    vec3 irid = thinFilm(c, 360.0 + 110.0 * vSeed);

    vec3 centerCol = mix(behind, refr * 1.12, 0.78);
    vec3 darkTir = mix(uDeep * 0.36, uMid * 0.42, 0.4) * (0.72 + 0.28 * uLight);
    vec3 col = mix(centerCol, darkTir, tirBand * 0.78);
    col = mix(col, refl * (0.98 + 0.24 * irid), rimReflect * 0.88);

    // Crisp sun/moon pinhole highlight + subtle lower bounce spot
    vec3 h = normalize(uSunDir + v);
    float spec = pow(max(dot(n, h), 0.0), 96.0);
    float bounce = pow(max(dot(-n, h), 0.0), 18.0) * 0.25;
    col += uSunColor * (spec * (1.1 + 1.2 * uLight) + bounce * (0.3 + 0.5 * uLight));
    // Soft moonlit cyan glow on rim at night so oxygen oases guide the eye naturally
    col += vec3(0.08, 0.26, 0.34) * rimReflect * uNight * uEmit;

    col = mix(col, behind, dewFog(vDist));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 9. Organic Detritus & Biofilm Veils: gossamer translucent amber-umber floc dissolving softly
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

    // Organic mottled humic floc & gossamer EPS filaments
    float mottle = 0.5 + 0.5 * sin(vLocal.x * 7.0 + vSeed * 12.0) * cos(vLocal.y * 8.0 - vLocal.z * 6.0);
    vec3 humus = mix(vec3(0.36, 0.25, 0.14), vec3(0.62, 0.46, 0.26), mottle * 0.7 + vSeed * 0.3);
    float lit = 0.38 + 0.62 * clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    float sss = pow(max(dot(-v, uSunDir), 0.0), 2.0) * uLight;

    vec3 col = humus * (uSunColor * lit * (0.28 + 0.66 * uLight) + envDome(n) * 0.52);
    col += vec3(0.66, 0.44, 0.18) * sss * 0.32;

    float fogFactor = dewFog(vDist);
    float alpha = pow(c, 1.35) * (0.34 + 0.30 * mottle) * (1.0 - fogFactor);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// ------------------------------------------------------------------------------------------------
// Procedural Low-Poly Geometry Builders & Pre-Baked 128x128 Pollen Texture
// ------------------------------------------------------------------------------------------------

// Pre-bakes a 128x128 seamless toroidal Voronoi/reticulate DataTexture (~2-3 ms once at boot).
// Channels: R = raised murus ridge, G = sunken lumen basin, B/A = tangent-space bump gradient.
function bakePollenTexture(size = 128) {
  const grid = 8;
  const rnd = mulberry32(90210);
  const fx = new Float32Array(grid * grid);
  const fy = new Float32Array(grid * grid);
  for (let i = 0; i < grid * grid; i++) {
    fx[i] = 0.12 + 0.76 * rnd();
    fy[i] = 0.12 + 0.76 * rnd();
  }

  const height = new Float32Array(size * size);
  const lumen = new Float32Array(size * size);

  for (let py = 0; py < size; py++) {
    const v = (py / size) * grid;
    const iy = Math.floor(v);
    const dy0 = v - iy;
    for (let px = 0; px < size; px++) {
      const u = (px / size) * grid;
      const ix = Math.floor(u);
      const dx0 = u - ix;

      let f1 = 99;
      let f2 = 99;
      for (let oy = -1; oy <= 1; oy++) {
        const cyRow = ((iy + oy) & 7) << 3;
        for (let ox = -1; ox <= 1; ox++) {
          const idx = cyRow | ((ix + ox) & 7);
          const ddx = ox + fx[idx] - dx0;
          const ddy = oy + fy[idx] - dy0;
          const d2 = ddx * ddx + ddy * ddy;
          if (d2 < f1) {
            f2 = f1;
            f1 = d2;
          } else if (d2 < f2) {
            f2 = d2;
          }
        }
      }

      const d1 = Math.sqrt(f1);
      const edge = Math.sqrt(f2) - d1;
      const idx = py * size + px;
      height[idx] = 1 - smoothstep(0.03, 0.17, edge);
      lumen[idx] = clamp(d1 * 1.35, 0, 1);
    }
  }

  const data = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    const ym = (py - 1 + size) % size;
    const yp = (py + 1) % size;
    for (let px = 0; px < size; px++) {
      const xm = (px - 1 + size) % size;
      const xp = (px + 1) % size;
      const idx = py * size + px;
      const gx = (height[py * size + xp] - height[py * size + xm]) * 1.8;
      const gy = (height[yp * size + px] - height[ym * size + px]) * 1.8;
      const o = idx * 4;
      data[o] = Math.round(clamp(height[idx], 0, 1) * 255);
      data[o + 1] = Math.round(clamp(lumen[idx], 0, 1) * 255);
      data[o + 2] = Math.round(clamp(gx * 0.5 + 0.5, 0, 1) * 255);
      data[o + 3] = Math.round(clamp(gy * 0.5 + 0.5, 0, 1) * 255);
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

// 1. Spirogyra curving segmented filament (8 radial x 12 height = 192 tris)
function buildAlgaeGeometry(radial = 8, heightSegs = 12) {
  const ringVerts = radial + 1;
  const vertCount = (heightSegs + 1) * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;
    const y = t * 2 - 1;
    // Graceful organic S-curve & subtle endcap pinch
    const endCap = iy === 0 || iy === heightSegs ? 0.15 : 1.0 - 0.16 * t * t;
    const cx = 0.42 * Math.sin(t * Math.PI * 1.6);
    const cz = 0.24 * Math.cos(t * Math.PI * 1.3 - 0.5);
    for (let ix = 0; ix <= radial; ix++) {
      const s = ix / radial;
      const th = s * Math.PI * 2;
      const vi = iy * ringVerts + ix;
      pos[vi * 3] = cx + Math.cos(th) * endCap;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = cz + Math.sin(th) * endCap;
      uv[vi * 2] = s;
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

// 2. Alchemilla tapered fluted glass trichome (14 radial x 10 height = 280 tris)
function buildTrichomeGeometry(radial = 14, heightSegs = 10) {
  const ringVerts = radial + 1;
  const vertCount = (heightSegs + 1) * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;
    const y = t * 2 - 1;
    let r = 1.0 - 0.72 * Math.pow(t, 0.85);
    if (iy === heightSegs) r = 0.04;
    for (let ix = 0; ix <= radial; ix++) {
      const s = ix / radial;
      const th = s * Math.PI * 2;
      // Subtle geometric fluting matching fragment sin(10*theta)
      const flute = 1.0 + 0.024 * Math.cos(10 * th + y * 1.15);
      const vi = iy * ringVerts + ix;
      pos[vi * 3] = Math.cos(th) * r * flute;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = Math.sin(th) * r * flute;
      uv[vi * 2] = s;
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

// 3. Navicula boat-shaped silica frustule (10 radial x 8 length = 140 tris with pinched tips)
function buildDiatomGeometry(radial = 10, lengthSegs = 8) {
  const ringVerts = radial + 1;
  const rings = lengthSegs - 1; // interior rings between the 2 poles
  const vertCount = 2 + rings * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  // Bottom tip (index 0) and top tip (index 1)
  pos[0] = 0; pos[1] = -1; pos[2] = 0; uv[0] = 0.5; uv[1] = 0;
  pos[3] = 0; pos[4] = 1; pos[5] = 0; uv[2] = 0.5; uv[3] = 1;

  for (let iy = 0; iy < rings; iy++) {
    const t = (iy + 1) / lengthSegs;
    const y = t * 2 - 1;
    const sinP = Math.sin(Math.PI * t);
    const wx = Math.pow(sinP, 0.72);
    const wz = 0.42 * Math.pow(sinP, 0.62);
    for (let ix = 0; ix <= radial; ix++) {
      const s = ix / radial;
      const th = s * Math.PI * 2;
      const vi = 2 + iy * ringVerts + ix;
      // Subtle silica frustule shoulder bevel
      const bevel = 1.0 + 0.06 * Math.cos(th * 2);
      pos[vi * 3] = Math.cos(th) * wx * bevel;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = Math.sin(th) * wz * bevel;
      uv[vi * 2] = s;
      uv[vi * 2 + 1] = t;
    }
  }

  // Bottom fan (CCW outward)
  for (let ix = 0; ix < radial; ix++) {
    indices.push(0, 2 + ix, 2 + ix + 1);
  }
  // Middle bands (CCW outward)
  for (let iy = 0; iy < rings - 1; iy++) {
    for (let ix = 0; ix < radial; ix++) {
      const a = 2 + iy * ringVerts + ix;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Top fan (CCW outward)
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

// 5. Leaf Cuticle & Stoma Plate (curved 6x4 plane = 48 tris)
function buildLeafPlateGeometry() {
  const geo = new THREE.PlaneGeometry(2, 2, 6, 4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = 0.16 * Math.sin(x * 1.5) + 0.12 * Math.cos(y * 1.7) - 0.14 * (x * x + y * y);
    p.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 6. Micro-Cellulose Fibre (6 radial x 14 length = 168 tris, gently bowed twisted ribbon-cylinder)
function buildFibreGeometry(radial = 6, lengthSegs = 14) {
  const ringVerts = radial + 1;
  const vertCount = (lengthSegs + 1) * ringVerts;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices = [];

  for (let iy = 0; iy <= lengthSegs; iy++) {
    const t = iy / lengthSegs;
    const y = t * 2 - 1;
    const cx = 0.65 * Math.sin(t * Math.PI);
    const cz = 0.30 * Math.sin(t * Math.PI * 2);
    const twist = t * 3.8;
    const cap = iy === 0 || iy === lengthSegs ? 0.25 : 1.0;
    for (let ix = 0; ix <= radial; ix++) {
      const s = ix / radial;
      const th = s * Math.PI * 2;
      const rx = Math.cos(th) * 1.0 * cap;
      const rz = Math.sin(th) * 0.72 * cap;
      const ct = Math.cos(twist);
      const st = Math.sin(twist);
      const vi = iy * ringVerts + ix;
      pos[vi * 3] = cx + rx * ct - rz * st;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = cz + rx * st + rz * ct;
      uv[vi * 2] = s;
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

// 7. Faceted Hexagonal Quartz/Calcite Prism (24 flat-shaded tris, non-indexed)
function buildCrystalGeometry() {
  const sides = 6;
  const topTip = [0, 1.0, 0];
  const botTip = [0, -1.0, 0];
  const hi = [];
  const lo = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const r = 0.88 + 0.14 * (i % 2); // subtle natural quartz facet asymmetry
    hi.push([Math.cos(a) * r, 0.52, Math.sin(a) * r]);
    lo.push([Math.cos(a) * r, -0.52, Math.sin(a) * r]);
  }
  const verts = [];
  const pushTri = (a, b, c) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    pushTri(topTip, hi[j], hi[i]);
    pushTri(hi[i], hi[j], lo[i]);
    pushTri(hi[j], lo[j], lo[i]);
    pushTri(botTip, lo[i], lo[j]);
  }
  const pos = new Float32Array(verts);
  const uv = new Float32Array((verts.length / 3) * 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

// 9. Crinkled Organic Detritus / Biofilm Veil clump (Icosahedron detail 1 = 80 tris)
function buildDetritusGeometry() {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);
    const warp = 1.0 + 0.28 * Math.sin(x * 3.7 + z * 2.9) + 0.22 * Math.cos(y * 4.3 - x * 2.1);
    x *= warp * 1.15;
    y *= warp * 0.48;
    z *= warp * 0.92;
    p.setXYZ(i, x, y, z);
  }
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
    this._pollenTex = bakePollenTexture(128);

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
        count: 14,
        geometry: buildAlgaeGeometry(8, 12),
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
        count: 10,
        geometry: buildTrichomeGeometry(14, 10),
        material: makeDewMaterial(standardDewVertex, trichomeFragment),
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
        count: 14,
        geometry: buildDiatomGeometry(10, 8),
        material: makeDewMaterial(bobVertex, diatomFragment, { uBobAmp: { value: 0.08 } }),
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
        count: 10,
        geometry: new THREE.SphereGeometry(1, 12, 8),
        material: makeDewMaterial(standardDewVertex, pollenFragment, {
          uPollenTex: { value: this._pollenTex },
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
        material: makeDewMaterial(standardDewVertex, leafFragment, {}, { side: THREE.DoubleSide }),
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
        count: 8,
        geometry: buildFibreGeometry(6, 14),
        material: makeDewMaterial(standardDewVertex, fibreFragment),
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
        count: 12,
        geometry: buildCrystalGeometry(),
        material: makeDewMaterial(standardDewVertex, crystalFragment),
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
        count: 10,
        geometry: new THREE.SphereGeometry(1, 14, 8),
        material: makeDewMaterial(bobVertex, bubbleFragment, { uBobAmp: { value: 0.14 } }),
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
        count: 18,
        geometry: buildDetritusGeometry(),
        material: makeDewMaterial(standardDewVertex, detritusFragment, {}, {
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
          { pos: [-10.2, 0.4, -4.4], r: 0.82, hh: 0, tilt: [0.3, 1.1, -0.2] },
          { pos: [-14.8, 2.4, 2.1], r: 1.05, hh: 0, tilt: [-0.4, 2.3, 0.5] },
          { pos: [2.4, -4.6, -8.4], r: 0.92, hh: 0, tilt: [0.2, 0.5, 0.6] },
        ],
        makeRandom: (rnd, p) => ({
          pos: p,
          r: 0.55 + rnd() * 0.80,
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
