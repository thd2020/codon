import * as THREE from 'three';
import { clock, capsuleSd, DENT_GAP, DENT_RIM, MAX_DENTS } from './materials.js';
import { envUniforms, envState } from './env-state.js';
import { METABOLITE, ORGANELLE } from './palette.js';

// Unified Battle & Whole-Cell Endocytosis Engine (Player <-> NPC and NPC <-> NPC).
//
// Strictly follows Codon's Viscous-Juice Rulebook:
//   - Membrane deformation (hero.setDent / triggerHitDent / vesicle pinch), zero knockback slides,
//     zero camera shake, zero invulnerability frames.
//   - 1 pooled GPU particle/projectile InstancedMesh (max 220 instances, zero per-frame allocations)
//     + 1 pre-allocated 3D Line tether for Type IV Pili Grapple / Flagellar Harpoon.
//   - Real ATP / H+ PMF costs via Metabolism; midday solar UV stress mitigated by DewWorld shade
//     and Carotenoid/Hopanoid/Photolyase traits.

const MAX_PARTICLES = 220;
const GRAPPLE_VERTS = 24;
const ENGULF_BASE_GAP = 1.05; // µm surface-to-surface reach for live microbes
const DEFAULT_SHEAR = { value: new THREE.Vector3(0.68, 0.56, 0.47).normalize() };

const T_ORG_APPROACH = 0.45;
const T_ORG_INVAG = 0.85;
const T_ORG_SEAL = 0.35;
const T_ORG_PINCH = T_ORG_APPROACH + T_ORG_INVAG + T_ORG_SEAL;
const CHOICE_DURATION = 4.5;

export const WEAPONS = {
  osmotic_pulse: {
    id: 'osmotic_pulse',
    name: 'Enzyme Pulse',
    atpCost: 6,
    protonCost: 0,
    cooldown: 0.9,
    reach: 2.9,
    damage: 18,
    color: 0x84cbb8,
    kind: 'pulse',
  },
  secreted_hydrolase: {
    id: 'secreted_hydrolase',
    name: 'Secreted Hydrolase',
    atpCost: 10,
    protonCost: 0,
    cooldown: 1.45,
    reach: 4.2,
    damage: 26,
    cloudRadius: 3.6,
    cloudDps: 11,
    cloudDur: 2.6,
    color: 0x6ec9a4,
    kind: 'cloud',
  },
  tethered_hydrolase: {
    id: 'tethered_hydrolase',
    name: 'Tethered Hydrolase',
    atpCost: 8,
    protonCost: 0,
    cooldown: 1.05,
    reach: 2.8,
    damage: 42,
    color: 0x58bf8d,
    kind: 'contact',
  },
  t6ss_spear: {
    id: 't6ss_spear',
    name: 'Type VI Spear',
    atpCost: 12,
    protonCost: 12,
    cooldown: 1.2,
    reach: 3.9,
    damage: 60,
    color: 0x5cd8be,
    kind: 'spear',
  },
  colicin_cloud: {
    id: 'colicin_cloud',
    name: 'Colicin Cloud',
    atpCost: 15,
    protonCost: 8,
    cooldown: 2.1,
    reach: 4.8,
    damage: 22,
    cloudRadius: 4.5,
    cloudDps: 16,
    cloudDur: 3.0,
    color: 0xaa74cf,
    kind: 'cloud',
  },
  tailocin_dart: {
    id: 'tailocin_dart',
    name: 'Tailocin Dart',
    atpCost: 10,
    protonCost: 10,
    cooldown: 1.25,
    reach: 14.0,
    damage: 34,
    speed: 22.0,
    color: 0x6dc7e6,
    kind: 'dart',
  },
  vesicle_decoys: {
    id: 'vesicle_decoys',
    name: 'Vesicle Decoys',
    atpCost: 11,
    protonCost: 4,
    cooldown: 2.8,
    reach: 6.0,
    damage: 0,
    color: 0xe29eb8,
    kind: 'decoy',
  },
  ros_burst: {
    id: 'ros_burst',
    name: 'Oxidative Burst',
    atpCost: 16,
    protonCost: 16,
    cooldown: 2.5,
    reach: 5.6,
    damage: 40,
    cloudRadius: 5.2,
    cloudDps: 13,
    cloudDur: 2.0,
    color: 0xe6be68,
    kind: 'ros',
  },
  flagellar_harpoon: {
    id: 'flagellar_harpoon',
    name: 'Flagellar Harpoon',
    atpCost: 13,
    protonCost: 12,
    cooldown: 1.9,
    reach: 12.5,
    damage: 34,
    speed: 24.0,
    color: 0x94dce6,
    kind: 'harpoon',
  },
};

export const AUTOPSY_HINTS = {
  bdellovibrio: {
    nodeId: 'tailocin_dart',
    nodeName: 'Tailocin PMF Dart / O-Antigen Remodel',
    reason: 'Tailocin stalls its chase; timed tumble breaks lock.',
  },
  tetrahymena: {
    nodeId: 'capsule_cloak',
    nodeName: 'Polysaccharide Capsule Cloak / Oxidative Burst',
    reason: 'Capsule Cloak, Sphere form, or Oxidative Burst breaks grab.',
  },
  amoeba: {
    nodeId: 'kink_swimming',
    nodeName: 'Helical Kink-Swimming / Type VI Spear',
    reason: 'Burst clear or pierce pseudopods with Type VI Spear.',
  },
  lytic_phage: {
    nodeId: 'crispr_memory',
    nodeName: 'CRISPR Spacer Array / Restriction-Modification',
    reason: 'CRISPR spacers, R-M enzymes, Capsule, or Decoys counter phages.',
  },
  solar_uv: {
    nodeId: 'carotenoid_shield',
    nodeName: 'Carotenoid Sunscreen / Blue-Light Photolyase',
    reason: 'Shelter behind trichomes, or express Carotenoids and Photolyase.',
  },
  default: {
    nodeId: 'hopanoid_stiffener',
    nodeName: 'Hopanoid Stiffener / Ribosome Fleet',
    reason: 'Reinforce membrane with Hopanoids or expand ATP capacity.',
  },
};

// ------------------------------------------------------------------------------------- Pooled Wet-Mount FX Shaders
const PARTICLE_VERT = /* glsl */ `
  uniform float uTime;
  attribute vec3 aColor;
  attribute vec4 aMeta; // x: alpha, y: softCloud (0..1), z: pulsePhase, w: fxKind (0:spark/dart, 1:cloud, 2:decoy, 3:edna)
  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;
  varying float vPhase;
  varying vec3 vLocal;
  varying vec3 vSpherePos;
  varying vec3 vN;
  varying vec3 vV;
  varying float vDist;

  void main() {
    vec3 baseP = position;
    vec3 p = position;
    vec3 n = normal;
    float ph = aMeta.z;
    float kind = aMeta.w;

    if (kind > 0.5 && kind < 1.5) {
      // Soft billowing mist cloud contour
      float billow = sin(p.x * 2.6 + uTime * 1.1 + ph) * cos(p.y * 2.4 - uTime * 0.9 + ph * 0.7) * sin(p.z * 2.5 + uTime * 0.8);
      p += n * billow * 0.16;
    } else if (kind > 1.5 && kind < 2.5) {
      // Delicate breathing outer-membrane vesicle decoy ripple
      float rip = sin(p.x * 5.0 + uTime * 3.4 + ph) * cos(p.y * 5.0 - uTime * 2.9 + ph) * 0.05;
      p += n * rip;
    } else if (kind > 2.5) {
      // Undulating double-strand chromatin eDNA filament
      float twist = p.z * 3.2 + uTime * 2.4 + ph;
      p.x += sin(twist) * 0.28;
      p.y += cos(twist * 0.85) * 0.22;
    }

    vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
    // Exact inverse-transpose normal transform for anisotropically scaled darts, harpoons & eDNA strands
    mat3 iMat = mat3(instanceMatrix);
    vec3 invS2 = 1.0 / max(vec3(dot(iMat[0], iMat[0]), dot(iMat[1], iMat[1]), dot(iMat[2], iMat[2])), vec3(1e-6));
    vN = normalize(mat3(modelMatrix) * (iMat * (n * invS2)));
    vV = cameraPosition - wp.xyz;
    vDist = length(vV);
    vColor = aColor;
    vAlpha = aMeta.x;
    vKind = kind;
    vPhase = ph;
    vLocal = p;
    vSpherePos = baseP;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uFog;
  uniform vec3 uShearDir;
  uniform float uLight;
  uniform float uNight;
  uniform float uEmit;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;
  varying float vPhase;
  varying vec3 vLocal;
  varying vec3 vSpherePos;
  varying vec3 vN;
  varying vec3 vV;
  varying float vDist;

  vec3 thinFilm(float f) {
    float p = 6.28318 * (1.2 * (1.0 - f) + 0.12);
    return 0.5 + 0.5 * cos(p + vec3(0.0, 2.1, 4.2));
  }

  void main() {
    // Analytical smooth sphere normal for spherical clouds & lipid vesicle decoys (zero polygon faceting)
    vec3 n = (vKind > 0.5 && vKind < 2.5) ? normalize(vSpherePos) : normalize(vN);
    vec3 v = normalize(vV);
    float facing = clamp(abs(dot(n, v)), 0.0, 1.0);
    float fres = pow(max(1.0 - facing, 0.0), 2.3);
    float dic = dot(n, normalize(uShearDir + vec3(1e-5))) * (0.35 + 0.65 * (1.0 - facing));
    float dayScale = 0.42 + 0.58 * uLight;
    float nightGlow = mix(0.25, 1.25, uNight) + uEmit * 0.45;

    vec3 col = vColor;
    float a = vAlpha;

    if (vKind > 0.5 && vKind < 1.5) {
      // Diffuse biochemical mist cloud (feathered volumetric wisp, zero hard sphere silhouette)
      float w1 = 0.5 + 0.5 * sin(vLocal.x * 3.8 + uTime * 0.85 + vPhase) * cos(vLocal.y * 3.6 - uTime * 0.72);
      float w2 = 0.5 + 0.5 * cos(vLocal.z * 4.2 + uTime * 0.65 - vPhase * 1.3) * sin((vLocal.x + vLocal.y) * 3.1);
      float wisp = clamp(0.45 + 0.55 * (w1 * 0.6 + w2 * 0.4), 0.15, 1.0);
      float softDome = pow(max(facing, 0.001), 2.25);
      float backSss = pow(max(dot(-v, uSunDir), 0.0), 2.2) * (0.25 + 0.75 * uLight);
      col = vColor * (0.62 * dayScale + 0.45 * nightGlow) * (0.78 + 0.32 * wisp) + uSunColor * backSss * 0.22;
      a = vAlpha * softDome * wisp * 0.48;
    } else if (vKind > 1.5 && vKind < 2.5) {
      // Delicate refractive outer-membrane vesicle decoy: glass-clear center + pearlescent lipid Fresnel rim
      vec3 film = mix(vec3(1.0), thinFilm(facing), 0.28);
      float backSss = pow(max(dot(-v, uSunDir), 0.0), 2.4) * (0.3 + 0.7 * uLight);
      col = vColor * film * (0.48 * dayScale + 0.45 * nightGlow)
          + mix(uSunColor, vec3(0.95, 0.92, 0.96), 0.5) * (fres * 0.52 + dic * 0.28 + backSss * 0.30) * dayScale;
      a = vAlpha * clamp(0.16 + 0.68 * fres + abs(dic) * 0.16, 0.12, 0.86);
    } else if (vKind > 2.5) {
      // Glowing amber-rose chromatin eDNA strand
      float helixBand = 0.5 + 0.5 * sin(vLocal.z * 9.5 + uTime * 3.2 + vPhase);
      vec3 amber = vec3(0.92, 0.68, 0.30);
      vec3 rose = vec3(0.88, 0.46, 0.58);
      vec3 strandCol = mix(amber, rose, helixBand);
      float core = pow(max(facing, 0.001), 1.35);
      col = strandCol * (0.65 * dayScale + 0.78 * nightGlow) + vec3(1.0, 0.88, 0.74) * (core * 0.32 + fres * 0.24);
      a = vAlpha * clamp(0.45 + 0.48 * core + 0.22 * fres, 0.0, 0.92);
    } else {
      // Translucent enzyme droplets, proton motes & protein darts
      float core = pow(max(facing, 0.001), 1.6);
      col = vColor * (0.58 * dayScale + 0.72 * nightGlow) + uSunColor * (fres * 0.26 + core * 0.22) * dayScale;
      a = vAlpha * clamp(0.24 + 0.62 * core + 0.22 * fres, 0.0, 0.90);
    }

    float fogF = 1.0 - exp(-vDist * vDist * 0.00055);
    col = mix(col, uFog, clamp(fogF * 0.72, 0.0, 0.88));
    a *= (1.0 - smoothstep(32.0, 44.0, vDist));
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.94));
  }
`;

// Antialiased tapered cylindrical silk-ribbon shader for Type IV Pili Grapple & Flagellar Harpoon.
const TETHER_VERT = /* glsl */ `
  uniform float uViewportH;
  attribute vec3 aTangent;
  attribute float aAcross;
  attribute float aU;
  varying float vU;
  varying float vAcross;
  varying float vCoverage;
  varying float vDist;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec3 toCam = cameraPosition - wp.xyz;
    float dist = max(length(toCam), 0.05);
    vec3 vDir = toCam / dist;
    vec3 tanW = normalize(mat3(modelMatrix) * aTangent + vec3(1e-5));
    vec3 side = cross(vDir, tanW);
    float sLen = length(side);
    side = sLen > 1e-4 ? side / sLen : vec3(1.0, 0.0, 0.0);

    // Taper smoothly from hero attachment root to distal hook tip, clamping minimum screen width for AA.
    float physHalf = mix(0.018, 0.009, aU);
    vec4 clipCenter = projectionMatrix * viewMatrix * wp;
    float pxWorld = (2.0 * max(clipCenter.w, 0.05)) / max(projectionMatrix[1][1] * uViewportH, 1.0);
    float drawnHalf = max(physHalf, pxWorld * 1.35);
    vCoverage = clamp(physHalf / drawnHalf, 0.28, 1.0);

    wp.xyz += side * (aAcross * drawnHalf);
    vU = aU;
    vAcross = aAcross;
    vDist = dist;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const TETHER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uFog;
  uniform float uLight;
  uniform float uNight;
  varying float vU;
  varying float vAcross;
  varying float vCoverage;
  varying float vDist;

  void main() {
    // Smooth transverse cylindrical AA falloff (zero 1-px aliasing or stair-stepping)
    float absA = abs(vAcross);
    float edgeAA = 1.0 - smoothstep(0.38, 1.0, absA);
    float cyl = sqrt(max(0.0, 1.0 - absA * absA));
    float pulse = 0.72 + 0.28 * sin(vU * 24.0 - uTime * 15.0);
    vec3 opal = mix(vec3(0.56, 0.86, 0.84), vec3(0.88, 0.98, 0.96), pulse * 0.62 + cyl * 0.38);
    vec3 col = opal * (0.50 + 0.50 * uLight + 0.58 * uNight);
    float fogF = 1.0 - exp(-vDist * vDist * 0.00055);
    col = mix(col, uFog, clamp(fogF * 0.7, 0.0, 0.85));
    float endFade = smoothstep(0.0, 0.06, vU) * smoothstep(1.0, 0.93, vU);
    float a = endFade * edgeAA * vCoverage * (0.64 + 0.26 * pulse) * (1.0 - smoothstep(26.0, 38.0, vDist));
    if (a < 0.004) discard;
    gl_FragColor = vec4(col, a);
  }
`;

// ------------------------------------------------------------------------------------- Scratch Objects (Zero GC)
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _lead = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _side = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _cProton = new THREE.Color(METABOLITE.proton);
const _cEdnaA = new THREE.Color(0xd99b38); // warm chromatin ochre
const _cEdnaB = new THREE.Color(0xd96882); // rose chromatin accent
const _cSpark = new THREE.Color(0xf2e6c4);
const _hits = [];

const ease = (x) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * (3 - 2 * t);
};

function hasTrait(evoStats, evolution, statKey, nodeId) {
  if (evoStats && evoStats[statKey]) return true;
  if (evoStats?.visuals && evoStats.visuals[statKey]) return true;
  if (evolution?.isUnlocked?.(nodeId)) return true;
  if (evolution?.state?.unlocked?.has?.(nodeId)) return true;
  return false;
}

function onCapsuleSurface(p, pos, normal) {
  const z = THREE.MathUtils.clamp(p.z, -0.5, 0.5);
  normal.set(p.x, p.y, p.z - z);
  if (normal.lengthSq() < 1e-10) normal.set(1, 0, 0);
  normal.normalize();
  return pos.set(0, 0, z).addScaledVector(normal, 0.5);
}

// ------------------------------------------------------------------------------------- CombatSystem
export class CombatSystem {
  constructor(scene, { hero = null, metabolism = null, ecosystem = null, evolution = null, feeding = null, dewWorld = null, look = null, discovery = null } = {}) {
    this.scene = scene;
    this.hero = hero;
    this.metabolism = metabolism;
    this.ecosystem = ecosystem;
    this.evolution = evolution;
    this.feeding = feeding;
    this.dewWorld = dewWorld;
    this.look = look;
    this.discovery = discovery;

    this.time = 0;
    this._listeners = new Map();
    this._candResult = { agent: null, gap: Infinity, dist: Infinity };
    this._grapplePreview = {
      active: false,
      mode: 'structure',
      target: null,
      point: new THREE.Vector3(),
      name: '',
      dist: Infinity,
      catalogId: null,
    };
    this._uvWarnWait = 0;
    this._hadParticles = false;

    this.state = {
      integrity: 100,
      maxIntegrity: 100,
      uvStress: 0,
      inShade: false,
      weaponId: 'osmotic_pulse',
      weaponName: WEAPONS.osmotic_pulse.name,
      weaponCooldown: 0,
      weaponMaxCooldown: WEAPONS.osmotic_pulse.cooldown,
      grappleActive: false,
      grappleTargetName: null,
      engulfTarget: null,
      engulfActive: null,
      sealWindow: 0,
      choicePending: null,
      choiceModalActive: false,
      dead: false,
      causeOfDeath: null,
      counterHint: null,
      kills: 0,
      engulfedOrganisms: 0,
      ednaCollected: 0,
      sistersUsed: 0,
      crisprResistance: {},
      lastDamageSource: null,
      events: [],
    };

    // Active tether state (Pili Grapple or Flagellar Harpoon)
    this.grapple = {
      active: false,
      mode: 'structure', // 'structure' | 'prey'
      targetPos: new THREE.Vector3(),
      targetAgent: null,
      timer: 0,
      maxTimer: 2.2,
      name: '',
    };

    // Active whole-cell engulfment state
    this.engulf = null;

    // Pooled particle/projectile instances (zero GC per frame)
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      kind: 'spark', // 'spark' | 'cloud' | 'dart' | 'harpoon' | 'decoy' | 'edna'
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      color: new THREE.Color(1, 1, 1),
      size: 0.1,
      baseSize: 0.1,
      age: 0,
      maxAge: 1,
      radius: 0.2,
      dps: 0,
      damage: 0,
      dnaValue: 0,
      isCloud: 0,
      tickWait: 0,
    }));
    this._pCursor = 0;

    if (scene) this._buildVisuals();
  }

  _buildVisuals() {
    this.group = new THREE.Group();
    this.group.name = 'combat';
    this.scene.add(this.group);

    // 1 pooled high-smoothness sphere InstancedMesh for biochemical mist clouds, refractive vesicle
    // decoys, glowing chromatin eDNA strands, protein darts, and metabolite droplets
    const geo = new THREE.SphereGeometry(1, 24, 16);
    geo.deleteAttribute('uv');
    this._pColorArr = new Float32Array(MAX_PARTICLES * 3);
    this._pMetaArr = new Float32Array(MAX_PARTICLES * 4);
    this._pColorAttr = new THREE.InstancedBufferAttribute(this._pColorArr, 3);
    this._pMetaAttr = new THREE.InstancedBufferAttribute(this._pMetaArr, 4);
    this._pColorAttr.setUsage(THREE.DynamicDrawUsage);
    this._pMetaAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aColor', this._pColorAttr);
    geo.setAttribute('aMeta', this._pMetaAttr);

    this.particleMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: clock.uTime,
        uSunDir: envUniforms.uSunDir,
        uSunColor: envUniforms.uSunColor,
        uFog: envUniforms.uFog,
        uShearDir: envUniforms.uShearDir ?? DEFAULT_SHEAR,
        uLight: envUniforms.uLight,
        uNight: envUniforms.uNight,
        uEmit: envUniforms.uEmit,
      },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(geo, this.particleMat, MAX_PARTICLES);
    this.particleMesh.count = 0;
    this.particleMesh.frustumCulled = false;
    this.particleMesh.renderOrder = 4;
    this.group.add(this.particleMesh);

    // Pre-allocated tapered cylindrical AA silk-ribbon strip mesh (GRAPPLE_VERTS x 2 vertices, 46 tris)
    const vCount = GRAPPLE_VERTS * 2;
    this._tetherCenter = new Float32Array(GRAPPLE_VERTS * 3);
    this._tetherPositions = new Float32Array(vCount * 3);
    this._tetherTangents = new Float32Array(vCount * 3);
    const tetherAcross = new Float32Array(vCount);
    const tetherU = new Float32Array(vCount);
    const indices = new Uint16Array((GRAPPLE_VERTS - 1) * 6);
    for (let i = 0; i < GRAPPLE_VERTS; i++) {
      const u = i / (GRAPPLE_VERTS - 1);
      tetherU[i * 2] = u;
      tetherU[i * 2 + 1] = u;
      tetherAcross[i * 2] = -1;
      tetherAcross[i * 2 + 1] = 1;
      if (i < GRAPPLE_VERTS - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        const o = i * 6;
        indices[o] = a;
        indices[o + 1] = b;
        indices[o + 2] = c;
        indices[o + 3] = b;
        indices[o + 4] = d;
        indices[o + 5] = c;
      }
    }
    const tGeo = new THREE.BufferGeometry();
    this._tetherPosAttr = new THREE.BufferAttribute(this._tetherPositions, 3);
    this._tetherTanAttr = new THREE.BufferAttribute(this._tetherTangents, 3);
    this._tetherPosAttr.setUsage(THREE.DynamicDrawUsage);
    this._tetherTanAttr.setUsage(THREE.DynamicDrawUsage);
    tGeo.setAttribute('position', this._tetherPosAttr);
    tGeo.setAttribute('aTangent', this._tetherTanAttr);
    tGeo.setAttribute('aAcross', new THREE.BufferAttribute(tetherAcross, 1));
    tGeo.setAttribute('aU', new THREE.BufferAttribute(tetherU, 1));
    tGeo.setIndex(new THREE.BufferAttribute(indices, 1));

    const initH = typeof innerHeight === 'number' && innerHeight > 0 ? innerHeight : 720;
    this.tetherMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: clock.uTime,
        uFog: envUniforms.uFog,
        uLight: envUniforms.uLight,
        uNight: envUniforms.uNight,
        uViewportH: { value: initH },
      },
      vertexShader: TETHER_VERT,
      fragmentShader: TETHER_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.tetherLine = new THREE.Mesh(tGeo, this.tetherMat);
    this.tetherLine.visible = false;
    this.tetherLine.frustumCulled = false;
    this.tetherLine.renderOrder = 4;
    this.group.add(this.tetherLine);
  }

  // ------------------------------------------------------------------------------------- Event Bus
  on(event, fn) {
    let list = this._listeners.get(event);
    if (!list) {
      list = [];
      this._listeners.set(event, list);
    }
    list.push(fn);
    return () => {
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    };
  }

  emitEvent(type, payload = {}) {
    const ev = { type, time: this.time, ...payload };
    this.state.events.push(ev);
    if (this.state.events.length > 32) this.state.events.shift();
    const list = this._listeners.get(type);
    if (list) for (let i = 0; i < list.length; i++) list[i](ev);
    const any = this._listeners.get('*');
    if (any) for (let i = 0; i < any.length; i++) any[i](ev);
  }

  consumeEvents() {
    if (this.state.events.length === 0) return [];
    const copy = this.state.events.slice();
    this.state.events.length = 0;
    return copy;
  }

  // ------------------------------------------------------------------------------------- Energy Helpers
  _spendEnergy(atpCost, protonCost) {
    const met = this.metabolism;
    if (!met) return true;
    const ledger = met.ledger;
    if (ledger) {
      if (atpCost > 0 && ledger.atp < atpCost * 0.6) return false;
      if (protonCost > 0 && ledger.protons < protonCost + 40) return false;
    }
    if (atpCost > 0) {
      if (typeof met.spendAtp === 'function') met.spendAtp(atpCost);
      else if (ledger) ledger.atp = Math.max(0, ledger.atp - atpCost);
    }
    if (protonCost > 0) {
      if (typeof met.spendProtons === 'function') met.spendProtons(protonCost);
      else if (ledger) ledger.protons = Math.max(0, ledger.protons - protonCost);
    }
    return true;
  }

  // ------------------------------------------------------------------------------------- Pooled Particle Spawners
  _allocParticle() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const idx = (this._pCursor + i) % MAX_PARTICLES;
      if (!this.particles[idx].active) {
        this._pCursor = (idx + 1) % MAX_PARTICLES;
        return this.particles[idx];
      }
    }
    // Overwrite oldest spark if pool completely full
    const p = this.particles[this._pCursor];
    this._pCursor = (this._pCursor + 1) % MAX_PARTICLES;
    return p;
  }

  _spawnSpark(pos, vel, color, size = 0.08, maxAge = 0.55) {
    const p = this._allocParticle();
    p.active = true;
    p.kind = 'spark';
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.color.copy(color);
    p.size = size;
    p.baseSize = size;
    p.age = 0;
    p.maxAge = maxAge;
    p.isCloud = 0;
    p.radius = size;
    p.dps = 0;
    p.damage = 0;
    p.dnaValue = 0;
  }

  _spawnCloud(pos, color, radius, dps, dur) {
    const p = this._allocParticle();
    p.active = true;
    p.kind = 'cloud';
    p.pos.copy(pos);
    p.vel.set((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.4);
    p.color.copy(color);
    p.size = radius * 0.45;
    p.baseSize = radius * 0.55;
    p.age = 0;
    p.maxAge = dur;
    p.isCloud = 1;
    p.radius = radius;
    p.dps = dps;
    p.damage = 0;
    p.dnaValue = 0;
    p.tickWait = 0.15;
  }

  _spawnEdna(pos, dnaValue) {
    const p = this._allocParticle();
    p.active = true;
    p.kind = 'edna';
    p.pos.copy(pos);
    p.vel.set((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.0, (Math.random() - 0.5) * 1.4);
    p.color.copy(Math.random() < 0.5 ? _cEdnaA : _cEdnaB);
    p.size = 0.11;
    p.baseSize = 0.11;
    p.age = 0;
    p.maxAge = 24.0;
    p.isCloud = 0;
    p.radius = 0.14;
    p.dps = 0;
    p.damage = 0;
    p.dnaValue = dnaValue;
  }

  _spawnProtonLeak(pos, normal, count = 8) {
    for (let i = 0; i < count; i++) {
      _v3.set(
        normal.x * 1.2 + (Math.random() - 0.5) * 1.6,
        normal.y * 1.2 + (Math.random() - 0.5) * 1.6,
        normal.z * 1.2 + (Math.random() - 0.5) * 1.6,
      );
      this._spawnSpark(pos, _v3, _cProton, 0.055 + Math.random() * 0.035, 0.55 + Math.random() * 0.35);
    }
  }

  // Queried by Ecosystem predators/phages so decoys pull enemy locks!
  findNearestDecoy(pos, maxDist = 11) {
    let best = null;
    let bestD2 = maxDist * maxDist;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active || p.kind !== 'decoy') continue;
      const d2 = p.pos.distanceToSquared(pos);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = p;
      }
    }
    return best;
  }

  consumeDecoy(decoy) {
    if (!decoy || !decoy.active) return;
    decoy.active = false;
    _c.setHex(0xf59ac4);
    for (let k = 0; k < 7; k++) {
      _v3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(1.8);
      this._spawnSpark(decoy.pos, _v3, _c, 0.08, 0.45);
    }
  }

  // Queried by Ecosystem agents to flee active Colicin / ROS clouds!
  findNearestHazard(pos, maxDist = 5.5) {
    let best = null;
    let bestD2 = maxDist * maxDist;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active || p.kind !== 'cloud') continue;
      const d2 = p.pos.distanceToSquared(pos);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = p;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------------------------- Active Weapons (X)
  getEquippedWeapon() {
    const id = this.evolution?.state?.equippedWeapon;
    if (id && WEAPONS[id]) return WEAPONS[id];
    return WEAPONS.osmotic_pulse;
  }

  _resolveAimDir(aimDir, out = _aim) {
    if (aimDir && typeof aimDir.x === 'number') {
      out.set(aimDir.x, aimDir.y, aimDir.z);
      if (out.lengthSq() > 1e-6) return out.normalize();
    }
    return out.set(0, 0, 1).applyQuaternion(this.hero.group.quaternion).normalize();
  }

  _findMagneticTarget(origin, aimDir, maxDist, minAlign = 0.72) {
    const eco = this.ecosystem;
    if (!eco) return null;
    eco.spatialHash.queryRadius(origin, maxDist, _hits);
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < _hits.length; i++) {
      const a = _hits[i];
      if (!a.alive || a.engulfed || a.isSister) continue;
      _v2.subVectors(a.position, origin);
      const d = _v2.length();
      if (d < 0.25 || d > maxDist) continue;
      const align = _v2.dot(aimDir) / d;
      if (align < minAlign) continue;
      // Favor targets closest to the reticle line-of-sight and actively telegraphing predators
      const threatBonus = a.telegraph > 0.05 ? -1.4 : 0;
      const score = (1 - align) * maxDist * 2.2 + d * 0.45 + threatBonus;
      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return best;
  }

  fireWeapon(aimDir = null) {
    if (this.state.dead || this.state.weaponCooldown > 0 || !this.hero) return false;
    const w = this.getEquippedWeapon();
    if (!this._spendEnergy(w.atpCost, w.protonCost)) {
      this.emitEvent('low_energy', { weaponId: w.id });
      return false;
    }

    this.state.weaponId = w.id;
    this.state.weaponName = w.name;
    this.state.weaponCooldown = w.cooldown;
    this.state.weaponMaxCooldown = w.cooldown;

    const heroPos = this.hero.group.position;
    this._resolveAimDir(aimDir, _fwd);
    _c.setHex(w.color);

    const eco = this.ecosystem;
    const dmgMul = this.evolution?.stats?.weaponDamageMul ?? 1.0;

    if (w.kind === 'spear') {
      // Type VI Secretion System contractile front needle with soft forward-cone magnetism
      this.hero.triggerSpearStrike?.();
      _v0.copy(heroPos).addScaledVector(_fwd, 1.35);
      for (let i = 0; i < 10; i++) {
        _v1.copy(_fwd).multiplyScalar(3.5 + Math.random() * 2.0).add(_v2.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.4));
        this._spawnSpark(_v0, _v1, _c, 0.08, 0.42);
      }
      if (eco) {
        eco.spatialHash.queryRadius(_v0, w.reach * 0.78, _hits);
        let best = null;
        let bestScore = Infinity;
        for (let i = 0; i < _hits.length; i++) {
          const a = _hits[i];
          if (!a.alive || a.engulfed || a.isSister) continue;
          _v2.subVectors(a.position, heroPos);
          const d = _v2.length();
          const align = _v2.dot(_fwd) / Math.max(0.01, d);
          if (align < 0.15) continue;
          const score = d - align * 1.4;
          if (score < bestScore) {
            bestScore = score;
            best = a;
          }
        }
        if (best) this.damageAgent(best, w.damage * dmgMul, { isHero: true, weaponId: w.id, hitDir: _fwd });
      }
    } else if (w.kind === 'cloud' || w.kind === 'ros') {
      // Swirling Colicin / Secreted Hydrolase / ROS chemical plumes
      const lobes = w.kind === 'ros' ? 6 : 4;
      for (let k = 0; k < lobes; k++) {
        const ang = (k / lobes) * Math.PI * 2;
        _v0.copy(heroPos).addScaledVector(_fwd, w.kind === 'ros' ? 0.5 : 1.5);
        _v0.x += Math.cos(ang) * 0.7;
        _v0.y += Math.sin(ang * 1.3) * 0.35;
        _v0.z += Math.sin(ang) * 0.7;
        this._spawnCloud(_v0, _c, w.cloudRadius, (w.cloudDps / lobes) * 1.5 * dmgMul, w.cloudDur);
      }
      if (eco) {
        _v0.copy(heroPos).addScaledVector(_fwd, w.kind === 'ros' ? 0 : 1.4);
        eco.spatialHash.queryRadius(_v0, w.reach, _hits);
        for (let i = 0; i < _hits.length; i++) {
          const a = _hits[i];
          if (!a.alive || a.engulfed || a.isSister) continue;
          if (w.kind === 'ros') {
            a.telegraph = 0;
            a.slowTimer = Math.max(a.slowTimer, 2.2);
          }
          this.damageAgent(a, w.damage * dmgMul, { isHero: true, weaponId: w.id });
        }
      }
    } else if (w.kind === 'dart' || w.kind === 'harpoon') {
      // Fast ranged Tailocin PMF dart or Flagellar Harpoon with soft magnetic predictive lead
      _aim.copy(_fwd);
      const lock = this._findMagneticTarget(heroPos, _fwd, w.reach, 0.72);
      if (lock) {
        const dist = lock.position.distanceTo(heroPos);
        const tof = dist / Math.max(1, w.speed);
        _lead.copy(lock.position);
        if (lock.velocity) _lead.addScaledVector(lock.velocity, tof * 0.65);
        _lead.sub(heroPos);
        if (_lead.lengthSq() > 1e-5) _aim.copy(_lead).normalize();
      }
      const p = this._allocParticle();
      p.active = true;
      p.kind = w.kind;
      p.pos.copy(heroPos).addScaledVector(_aim, 1.05);
      p.vel.copy(_aim).multiplyScalar(w.speed);
      p.color.copy(_c);
      p.size = w.kind === 'harpoon' ? 0.14 : 0.12;
      p.baseSize = p.size;
      p.age = 0;
      p.maxAge = w.reach / w.speed;
      p.isCloud = 0;
      p.radius = 0.44;
      p.damage = w.damage * dmgMul;
      p.dps = 0;
      p.dnaValue = 0;
    } else if (w.kind === 'decoy') {
      // 3 luminous outer-membrane decoy vesicles pulling predator/phage locks!
      for (let k = 0; k < 3; k++) {
        const p = this._allocParticle();
        const ang = (k / 3) * Math.PI * 2 + this.time;
        p.active = true;
        p.kind = 'decoy';
        p.pos.copy(heroPos).addScaledVector(_fwd, -0.4);
        p.vel.set(Math.cos(ang) * 1.45, (k - 1) * 0.45, Math.sin(ang) * 1.45);
        p.color.copy(_c);
        p.size = 0.28;
        p.baseSize = 0.28;
        p.age = 0;
        p.maxAge = 5.5;
        p.isCloud = 0;
        p.radius = 0.35;
        p.damage = 0;
        p.dps = 0;
        p.dnaValue = 0;
      }
    } else {
      // Baseline Enzyme Pulse / Tethered Hydrolase contact pulse
      _v0.copy(heroPos).addScaledVector(_fwd, 1.0);
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        _v1.set(Math.cos(ang) * 2.2, (Math.random() - 0.5) * 1.4, Math.sin(ang) * 2.2).addScaledVector(_fwd, 1.2);
        this._spawnSpark(_v0, _v1, _c, 0.08, 0.45);
      }
      if (eco) {
        eco.spatialHash.queryRadius(_v0, w.reach, _hits);
        for (let i = 0; i < _hits.length; i++) {
          const a = _hits[i];
          if (!a.alive || a.engulfed || a.isSister) continue;
          this.damageAgent(a, w.damage * dmgMul, { isHero: true, weaponId: w.id });
        }
      }
    }

    this.emitEvent('weapon', { weaponId: w.id, kind: w.kind });
    return true;
  }

  // ------------------------------------------------------------------------------------- Type IV Pili Grapple (G / Smart R)
  // Zero-alloc grapple target preview for diegetic anchor glint and Smart Context Action.
  // Accepts either getGrapplePreview(evoStats, aimDir) OR getGrapplePreview(hero, dewWorld, ecosystem, aimDir).
  getGrapplePreview(arg1 = null, arg2 = null, arg3 = null, arg4 = null) {
    if (this.state.dead || this.grapple.active) return null;
    let hero = this.hero;
    let dewWorld = this.dewWorld;
    let ecosystem = this.ecosystem;
    let evoStats = this.evolution?.stats ?? null;
    let aimDir = null;

    if (arg1 && arg1.group) {
      hero = arg1;
      if (arg2) dewWorld = arg2;
      if (arg3) ecosystem = arg3;
      aimDir = arg4;
    } else {
      if (arg1) evoStats = arg1;
      aimDir = arg2;
    }
    if (!hero) return null;

    if (
      !hasTrait(evoStats, this.evolution, 'hasGrapple', 'pili_grapple') &&
      !hasTrait(evoStats, this.evolution, 'hasPili', 'pili_grapple') &&
      !hasTrait(evoStats, this.evolution, 'hasHarpoon', 'flagellar_harpoon')
    ) {
      return null;
    }

    const heroPos = hero.group.position;
    const maxRange = evoStats?.grappleRange > 0 ? evoStats.grappleRange : 14;
    if (aimDir && typeof aimDir.x === 'number') {
      _fwd.set(aimDir.x, aimDir.y, aimDir.z);
      if (_fwd.lengthSq() > 1e-6) _fwd.normalize();
      else _fwd.set(0, 0, 1).applyQuaternion(hero.group.quaternion).normalize();
    } else {
      _fwd.set(0, 0, 1).applyQuaternion(hero.group.quaternion).normalize();
    }

    // 1. Live prey in soft forward cone
    let bestPrey = null;
    let bestScore = Infinity;
    let bestDist = Infinity;
    if (ecosystem) {
      ecosystem.spatialHash.queryRadius(heroPos, Math.min(13.5, maxRange), _hits);
      for (let i = 0; i < _hits.length; i++) {
        const a = _hits[i];
        if (!a.alive || a.engulfed || a.isSister) continue;
        _v1.subVectors(a.position, heroPos);
        const d = _v1.length();
        if (d < 1.3) continue;
        const align = _v1.dot(_fwd) / d;
        if (align < 0.35) continue;
        const score = d - align * 4.2;
        if (score < bestScore) {
          bestScore = score;
          bestPrey = a;
          bestDist = d;
        }
      }
    }

    const out = this._grapplePreview;
    if (bestPrey) {
      out.active = true;
      out.mode = 'prey';
      out.target = bestPrey;
      out.point.copy(bestPrey.position);
      out.name = bestPrey.species.name;
      out.dist = bestDist;
      out.catalogId = bestPrey.speciesId;
      return out;
    }

    // 2. DewWorld botanical/mineral grapple anchor ahead
    const anchor = dewWorld?.findNearestGrapple?.(heroPos, _fwd, maxRange);
    const p = anchor ? (anchor.point ?? anchor.position) : null;
    if (anchor && p) {
      out.active = true;
      out.mode = 'structure';
      out.target = anchor.structure ?? anchor;
      out.point.copy(p);
      out.name = anchor.name ?? 'Dew Structure';
      out.dist = anchor.dist ?? heroPos.distanceTo(p);
      out.catalogId = anchor.catalogId ?? null;
      return out;
    }

    out.active = false;
    out.target = null;
    return null;
  }

  tryGrapple(evoStats = null, aimDir = null) {
    if (this.state.dead || !this.hero) return false;
    const stats = evoStats ?? this.evolution?.stats;
    if (
      !hasTrait(stats, this.evolution, 'hasGrapple', 'pili_grapple') &&
      !hasTrait(stats, this.evolution, 'hasPili', 'pili_grapple') &&
      !hasTrait(stats, this.evolution, 'hasHarpoon', 'flagellar_harpoon')
    ) {
      this.emitEvent('need_pili', {});
      return false;
    }

    // Release active grapple if toggled again
    if (this.grapple.active) {
      this._endGrapple();
      return true;
    }

    const preview = this.getGrapplePreview(stats, aimDir);
    if (!preview) return false;

    if (preview.mode === 'prey' && preview.target) {
      if (!this._spendEnergy(4, 4)) {
        this.emitEvent('low_energy', { action: 'grapple', mode: 'prey' });
        return false;
      }
      this.grapple.active = true;
      this.grapple.mode = 'prey';
      this.grapple.targetAgent = preview.target;
      this.grapple.targetPos.copy(preview.point);
      this.grapple.timer = 0;
      this.grapple.maxTimer = 2.0;
      this.grapple.name = preview.name;
      this.state.grappleActive = true;
      this.state.grappleTargetName = preview.name;
      this.emitEvent('grapple', { mode: 'prey', target: preview.name });
      return true;
    }

    if (preview.mode === 'structure') {
      if (!this._spendEnergy(4, 0)) {
        this.emitEvent('low_energy', { action: 'grapple', mode: 'structure' });
        return false;
      }
      this.grapple.active = true;
      this.grapple.mode = 'structure';
      this.grapple.targetAgent = null;
      this.grapple.targetPos.copy(preview.point);
      this.grapple.timer = 0;
      this.grapple.maxTimer = 2.2;
      this.grapple.name = preview.name;
      this.state.grappleActive = true;
      this.state.grappleTargetName = preview.name;
      if (preview.catalogId) this.discovery?.recordSequenced?.(preview.catalogId);
      this.emitEvent('grapple', { mode: 'structure', target: preview.name });
      return true;
    }

    return false;
  }

  _endGrapple() {
    this.grapple.active = false;
    this.grapple.targetAgent = null;
    this.state.grappleActive = false;
    this.state.grappleTargetName = null;
    if (this.tetherLine) this.tetherLine.visible = false;
  }

  // ------------------------------------------------------------------------------------- Whole-Cell Endocytosis (R)
  isDentSlotBusy(slot) {
    if (this.engulf && this.engulf.slot === slot) return true;
    if (this.state.choicePending && this.state.choicePending.slot === slot) return true;
    return false;
  }

  _findFreeDentSlot() {
    for (let k = 0; k < MAX_DENTS; k++) {
      if (this.isDentSlotBusy(k)) continue;
      if (this.feeding?.engulfs?.[k]) continue;
      return k;
    }
    return -1;
  }

  getEngulfCandidate(evoStats = null) {
    if (this.state.dead || this.engulf || this.state.choicePending || !this.hero || !this.ecosystem) return null;
    const stats = evoStats ?? this.evolution?.stats;
    if (stats?.hasWall || stats?.visuals?.hasWall) return null;

    const canSwallow = hasTrait(stats, this.evolution, 'canEnvelopCells', 'whole_cell_swallow');
    const reachMul = stats?.reachMul ?? 1.0;
    const maxGap = ENGULF_BASE_GAP * reachMul;
    const heroPos = this.hero.group.position;
    const heroR = this.hero.getRadius?.() ?? 0.65;

    this.ecosystem.spatialHash.queryRadius(heroPos, heroR + maxGap + 1.4, _hits);
    let best = null;
    let bestGap = Infinity;
    let bestDist = Infinity;

    for (let i = 0; i < _hits.length; i++) {
      const a = _hits[i];
      if (!a.alive || a.engulfed || a.isSister) continue;
      if (a.species.edible === false && !canSwallow) continue;
      const weakened = a.integrity <= a.maxIntegrity * 0.55;
      const smallEnough = a.radius <= 0.72;
      if (!smallEnough && !weakened && !canSwallow) continue;
      // Large apex grazers still require either weakening or Whole-Cell Swallow
      if (a.radius > 0.9 && !weakened && !canSwallow) continue;

      const dist = a.position.distanceTo(heroPos);
      const gap = dist - heroR - a.radius;
      if (gap <= maxGap && gap < bestGap) {
        bestGap = gap;
        bestDist = dist;
        best = a;
      }
    }

    if (!best) return null;
    this._candResult.agent = best;
    this._candResult.gap = Math.max(0, bestGap);
    this._candResult.dist = bestDist;
    return this._candResult;
  }

  // Hold-and-release Clean Seal hook: releasing R during the active seal window marks a Clean Seal.
  releaseEngulfSeal() {
    const e = this.engulf;
    if (!e || e.released) return false;
    const winStart = T_ORG_APPROACH + T_ORG_INVAG * 0.55;
    e.released = true;
    this.state.sealWindow = 0;
    if (e.t >= winStart && e.t <= T_ORG_PINCH) {
      e.clean = true;
      return true;
    }
    return false;
  }

  tryEngulfOrganism(evoStats = null, opts = null) {
    const cand = this.getEngulfCandidate(evoStats);
    if (!cand) return false;
    const slot = this._findFreeDentSlot();
    if (slot < 0) return false;

    const agent = cand.agent;
    const body = this.hero.body;
    body.updateWorldMatrix(true, false);
    _inv.copy(body.matrixWorld).invert();
    const ref = agent.position.clone().applyMatrix4(_inv);
    const C = new THREE.Vector3();
    const n = new THREE.Vector3();
    onCapsuleSurface(ref, C, n);
    // Shift slightly toward pole shoulder so pocket clears nucleoid cleanly
    if (Math.abs(C.z) < 0.35) {
      C.z = C.z >= 0 ? 0.42 : -0.42;
      onCapsuleSurface(C, C, n);
    }

    agent.engulfed = true;
    agent.telegraph = 0;
    agent.targetHero = false;
    agent.targetAgent = null;
    if (this.grapple.active && this.grapple.targetAgent === agent) this._endGrapple();

    const loadRadius = Math.min(0.18, Math.max(0.11, agent.radius * 0.24));
    const holdSeal = Boolean(opts?.holdSeal);
    this.engulf = {
      agent,
      species: agent.species,
      slot,
      t: 0,
      C,
      n,
      from: ref,
      pos: ref.clone(),
      loadRadius,
      rc: loadRadius + DENT_GAP,
      ball: { center: ref.clone(), radius: loadRadius },
      ves: null,
      holdSeal,
      released: false,
      windowCueSent: false,
      clean: opts?.clean !== undefined ? Boolean(opts.clean) : !holdSeal,
    };
    this.state.sealWindow = 0;
    this.state.engulfActive = { agent, species: agent.species, phase: 'approach' };
    this.emitEvent('engulf_start', { speciesId: agent.speciesId, name: agent.species.name });
    return true;
  }

  _stepOrgEngulf(dt, evoStats) {
    const e = this.engulf;
    if (!e) {
      this.state.sealWindow = 0;
      return;
    }
    const hero = this.hero;
    const body = hero.body;
    e.t += dt;
    const t = e.t;
    const rc = e.rc;

    let pinch = 0;
    if (t < T_ORG_PINCH) {
      let depth = 0.06;
      if (t < T_ORG_APPROACH) {
        const u = ease(t / T_ORG_APPROACH);
        e.pos.lerpVectors(e.from, _v0.copy(e.C).addScaledVector(e.n, rc - 0.06), u);
        e.agent.engulfSquish = u * 0.35;
        this.state.engulfActive.phase = 'approach';
      } else if (t < T_ORG_APPROACH + T_ORG_INVAG) {
        const u = ease((t - T_ORG_APPROACH) / T_ORG_INVAG);
        depth = 0.06 + (2 * rc + 0.09 - 0.06) * u;
        e.pos.copy(e.C).addScaledVector(e.n, rc - depth);
        e.agent.engulfSquish = 0.35 + u * 0.45;
        this.state.engulfActive.phase = 'invagination';
      } else {
        pinch = ease((t - T_ORG_APPROACH - T_ORG_INVAG) / T_ORG_SEAL);
        depth = 2 * rc + 0.09 + (0.22 - 0.09) * pinch;
        e.pos.copy(e.C).addScaledVector(e.n, rc - depth);
        e.agent.engulfSquish = 0.8 + pinch * 0.2;
        this.state.engulfActive.phase = 'seal';
      }

      // Compute Clean Seal release window pulse (0..1) when awaiting a timed release
      const winStart = T_ORG_APPROACH + T_ORG_INVAG * 0.55;
      if (e.holdSeal && !e.released && t >= winStart && t < T_ORG_PINCH) {
        const wU = (t - winStart) / (T_ORG_PINCH - winStart);
        this.state.sealWindow = Math.sin(wU * Math.PI);
        if (!e.windowCueSent) {
          e.windowCueSent = true;
          this.emitEvent('seal_window', { speciesId: e.species.id, name: e.species.name });
        }
      } else {
        this.state.sealWindow = 0;
      }

      e.ball.center.copy(e.pos);
      hero.setDent(e.slot, { center: e.C, normal: e.n, radius: 0.2, pinch, particle: e.ball });

      // Keep living prey visually nested right inside the hero's membrane cup!
      body.updateWorldMatrix(true, false);
      e.agent.position.copy(e.pos).applyMatrix4(body.matrixWorld);
      return;
    }

    // Pinch-off complete! Seal into a glowing translucent vesicle & open post-engulf choice (or auto-digest when no choice is unlocked).
    this.state.sealWindow = 0;
    hero.setDent(e.slot, { depth: 0, pinch: 0 });
    hero.triggerMembraneRipple?.(e.clean ? 0.85 : 0.45);
    const vesPos = e.pos.clone().multiplyScalar(0.55); // tucked cleanly into cytoplasm
    const ves = { pos: vesPos, radius: e.loadRadius + 0.075, glow: 0.55, membrane: 1.0, kind: 'protein' };
    if (hero.volume?.vesicles) hero.volume.vesicles[e.slot] = ves;

    const stats = evoStats ?? this.evolution?.stats;
    const canDissect = hasTrait(stats, this.evolution, 'canDissect', 'dissect_sequence');
    const canKeep = Boolean(
      e.species.symbiontEligible &&
        (hasTrait(stats, this.evolution, 'canKeepSymbiont', 'keep_symbiont') || hasTrait(stats, this.evolution, 'canKeep', 'keep_symbiont')),
    );
    const hasChoice = canDissect || canKeep;
    const dur = hasChoice ? CHOICE_DURATION : 0.45;

    this.state.engulfedOrganisms++;
    this.state.choicePending = {
      agent: e.agent,
      species: e.species,
      slot: e.slot,
      ves,
      timer: dur,
      maxTimer: dur,
      canDissect,
      canKeep,
      autoDigest: !hasChoice,
      clean: Boolean(e.clean),
    };
    this.state.choiceModalActive = hasChoice;
    this.engulf = null;
    this.state.engulfActive = null;

    // Hide the external shell now that it sits inside the glowing cytoplasmic vesicle
    e.agent.alive = false;
    e.agent.respawnTimer = 11;

    this.emitEvent('engulf_seal', {
      clean: Boolean(e.clean),
      speciesId: e.species.id,
      name: e.species.name,
      canDissect,
      canKeep,
      autoDigest: !hasChoice,
    });
  }

  chooseEngulfAction(action = 'digest') {
    const cp = this.state.choicePending;
    if (!cp) return false;

    const sp = cp.species;
    const evo = this.evolution;
    const stats = evo?.stats;
    const dnaMul = stats?.dnaYieldMul ?? (hasTrait(stats, evo, 'ednaBonus', 'e_dna_resonance') ? 1.5 : 1.0);
    const cleanBonus = cp.clean ? 1.15 : 1.0;

    let chosen = action;
    if (chosen === 'dissect' && !cp.canDissect) chosen = 'digest';
    if (chosen === 'keep' && !cp.canKeep) chosen = 'digest';

    if (chosen === 'keep') {
      evo?.addEndosymbiont?.(sp.id);
      const keepBase = Math.round(sp.dnaReward * 0.75 * dnaMul);
      const dnaGain = evo?.addDna ? evo.addDna(keepBase, 'symbiont') : keepBase;
      this.emitEvent('engulf_keep', { speciesId: sp.id, name: sp.name, dnaGain });
      this.discovery?.recordSequenced?.(sp.id);
    } else if (chosen === 'dissect') {
      // EvolutionSystem.addDna(..., 'dissect') already applies stats.dnaYieldMul once.
      const baseDna = Math.round(sp.dnaReward * 2.5);
      const dnaGain = evo?.addDna ? evo.addDna(baseDna, 'dissect') : Math.round(baseDna * dnaMul);
      evo?.addBiomass?.(Math.round(sp.biomassReward * 0.4));
      if (sp.knowledgeUnlocks?.length) {
        for (let i = 0; i < sp.knowledgeUnlocks.length; i++) {
          evo?.revealKnowledge?.(sp.knowledgeUnlocks[i]);
        }
      }
      this.emitEvent('engulf_dissect', { speciesId: sp.id, name: sp.name, dnaGain });
      this.discovery?.recordSequenced?.(sp.id);
    } else {
      // 'digest': burst rich amino acids + glucose into real metabolism + biomass + DNA!
      const extra = (hasTrait(stats, evo, 'tetheredHydrolase', 'tethered_hydrolase') ? 2 : 0) + (cp.clean ? 1 : 0);
      const monoCount = 5 + extra;
      if (this.metabolism?.deliver) {
        for (let i = 0; i < monoCount; i++) {
          const kind = i % 2 === 0 ? 'aminoAcid' : 'glucose';
          this.metabolism.deliver(kind, cp.ves.pos);
        }
      }
      const digestBase = Math.round(sp.dnaReward * dnaMul * cleanBonus);
      const bioGain = Math.round(sp.biomassReward * cleanBonus);
      evo?.addBiomass?.(bioGain);
      const dnaGain = evo?.addDna ? evo.addDna(digestBase, 'digest') : digestBase;
      this.emitEvent('engulf_digest', { speciesId: sp.id, name: sp.name, dnaGain, biomass: bioGain, clean: Boolean(cp.clean) });
      this.discovery?.recordSequenced?.(sp.id);
    }

    // Recycle vesicle cleanly
    if (this.hero?.volume?.vesicles && this.hero.volume.vesicles[cp.slot] === cp.ves) {
      this.hero.volume.vesicles[cp.slot] = undefined;
    }
    this.ecosystem?.markDead?.(cp.agent, 9.0);
    this.state.choicePending = null;
    this.state.choiceModalActive = false;
    return true;
  }

  // ------------------------------------------------------------------------------------- Damage, Lysis & NPC Combat
  damageAgent(agent, amount, { isHero = false, isSister = false, weaponId = null, hitDir = null } = {}) {
    if (!agent || !agent.alive || agent.engulfed) return false;
    agent.integrity -= amount;
    agent.damageFlash = 1.0;

    // Impact sparks (deformation + particles, zero elastic knockback!)
    _c.setHex(agent.species.glowHex);
    for (let k = 0; k < 5; k++) {
      _v3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(1.8);
      if (hitDir) _v3.addScaledVector(hitDir, 1.0);
      this._spawnSpark(agent.position, _v3, _c, 0.065, 0.4);
    }

    if (agent.integrity <= 0) {
      this.lyseAgent(agent, { byHero: isHero || isSister, weaponId });
      return true;
    }
    return false;
  }

  resolveNpcAttack(attacker, target, { damage = 24, isSister = false } = {}) {
    if (!attacker || !target || !target.alive || target.engulfed) return;
    _v2.subVectors(target.position, attacker.position).normalize();
    this.damageAgent(target, damage, { isHero: false, isSister, hitDir: _v2 });
  }

  lyseAgent(agent, { byHero = false, weaponId = null } = {}) {
    if (!agent || !agent.alive) return;
    const sp = agent.species;
    const pos = agent.position.clone();

    // Release active grapple if prey died
    if (this.grapple.active && this.grapple.targetAgent === agent) this._endGrapple();

    this.ecosystem?.markDead?.(agent, 9.0);

    // Lysis explosion: shimmering metabolite burst + collectible golden-pink eDNA motes!
    _c.setHex(sp.glowHex);
    for (let k = 0; k < 12; k++) {
      _v3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(1.5 + Math.random() * 1.8);
      this._spawnSpark(pos, _v3, k % 3 === 0 ? _cSpark : _c, 0.085, 0.7);
    }

    const ednaCount = sp.id === 'lytic_phage' ? 2 : sp.sizeUm >= 2.0 ? 4 : 3;
    const dnaPerMote = Math.max(4, Math.round((sp.dnaReward || 12) / ednaCount));
    for (let k = 0; k < ednaCount; k++) {
      this._spawnEdna(pos, dnaPerMote);
    }

    // Spill real engulfable protein/glycogen food clumps into the water!
    if (this.feeding?.spawnBurst) {
      this.feeding.spawnBurst(pos, sp.id === 'cyanobacterium' ? 'glycogen' : 'protein');
      if (weaponId === 'secreted_hydrolase' || sp.sizeUm >= 2.0) {
        _v1.copy(pos).add(_v2.set((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.7));
        this.feeding.spawnBurst(_v1, 'glycogen');
      }
    }

    if (byHero) {
      this.state.kills++;
      this.evolution?.addBiomass?.(Math.round((sp.biomassReward || 10) * 0.45));
    }

    this.emitEvent('lysis', { speciesId: sp.id, name: sp.name, byHero, position: pos });
    if (byHero) {
      this.discovery?.recordSequenced?.(sp.id);
    }
  }

  // ------------------------------------------------------------------------------------- Player Hit, Sister Transfer & Autopsy
  damageHero(rawDamage, { sourceAgent = null, sourceSpecies = null, hitDir = null, protonDrain = 18, kind = 'predator' } = {}) {
    if (this.state.dead || !this.hero) return;
    const evo = this.evolution;
    const stats = evo?.stats;
    const speciesId = sourceSpecies?.id ?? kind;

    // 1. Defensive mitigations (honest biological traits — zero i-frames!)
    const armour = THREE.MathUtils.clamp(stats?.armour ?? 0, 0, 0.65);
    const fragility = Math.max(0, stats?.fragility ?? 0);
    let mult = (1.0 - armour) * (1.0 + fragility);

    const hasCapsule = hasTrait(stats, evo, 'hasCapsule', 'capsule_cloak');
    const hasOAntigen = hasTrait(stats, evo, 'hasOAntigen', 'o_antigen_remodel');
    const hasRM = hasTrait(stats, evo, 'hasRestrictionMod', 'restriction_mod') || hasTrait(stats, evo, 'hasRM', 'restriction_mod');
    const hasCrispr = hasTrait(stats, evo, 'hasCrispr', 'crispr_memory');
    const hasMscl = hasTrait(stats, evo, 'hasMscL', 'mscl_valves') || hasTrait(stats, evo, 'hasMscl', 'mscl_valves');
    const isSphere = (stats?.form ?? evo?.state?.form) === 'sphere';
    const antiGrab = stats?.antiGrab ?? (isSphere ? 0.35 : 0);

    if (hasCapsule && (kind === 'lytic_phage' || kind === 'tetrahymena' || kind === 'amoeba')) mult *= 0.52;
    if (hasOAntigen && (kind === 'lytic_phage' || kind === 'bdellovibrio')) mult *= 0.7;
    if (hasRM && kind === 'lytic_phage') mult *= 0.65;
    if (antiGrab > 0 && (kind === 'tetrahymena' || kind === 'amoeba')) mult *= 1.0 - THREE.MathUtils.clamp(antiGrab, 0, 0.55);

    // Adaptive CRISPR spacer immunity builds per attacker species & syncs with EvolutionSystem!
    if (hasCrispr && speciesId && speciesId !== 'solar_uv') {
      const prev = evo?.getCrisprResistance ? evo.getCrisprResistance(speciesId) : (this.state.crisprResistance[speciesId] ?? 0);
      mult *= 1.0 - THREE.MathUtils.clamp(prev, 0, 0.75);
      evo?.recordCrisprHit?.(speciesId);
      this.state.crisprResistance[speciesId] = evo?.getCrisprResistance
        ? evo.getCrisprResistance(speciesId)
        : Math.min(0.72, prev + 0.18);
    }

    let dmg = Math.max(2, rawDamage * mult);
    if (hasMscl) dmg = Math.min(dmg, 16); // Relief valves cap sudden spike impacts

    // 2. Viscous-Juice visual & physical response (dent + chromatic lens pulse + cyan H+ leak)
    const dir = hitDir ? _v0.copy(hitDir).normalize() : _v0.set(1, 0, 0);
    const amp = THREE.MathUtils.clamp(0.14 + dmg * 0.008, 0.14, 0.34);
    this.hero.triggerHitDent?.(dir, amp);
    this.look?.pulseHit?.(THREE.MathUtils.clamp(0.35 + dmg * 0.02, 0.35, 0.85));

    // Spawn visible cyan H+ leak droplets from impact flank
    _v1.copy(this.hero.group.position).addScaledVector(dir, -(this.hero.getRadius?.() ?? 0.6));
    this._spawnProtonLeak(_v1, _v2.copy(dir).negate(), Math.min(12, Math.max(4, Math.round(protonDrain / 3))));

    // Drain real PMF protons + integrity
    if (protonDrain > 0) this._spendEnergy(0, protonDrain * mult);
    this.state.integrity = Math.max(0, this.state.integrity - dmg);
    this.state.lastDamageSource = sourceSpecies?.name ?? (kind === 'solar_uv' ? 'Midday Solar UV' : 'Hostile Microbe');

    this.emitEvent('hero_hit', { damage: dmg, strength: Math.min(1, dmg / 26), source: this.state.lastDamageSource, kind });

    // 3. Lysis check -> Kin Sister Extra-Life Transfer OR Honest Autopsy!
    if (this.state.integrity <= 0) {
      this._handleHeroLysis(speciesId, sourceSpecies);
    }
  }

  _handleHeroLysis(speciesId, sourceSpecies) {
    // Cancel any in-progress engulf or grapple
    this._endGrapple();
    if (this.engulf) {
      this.hero?.setDent?.(this.engulf.slot, { depth: 0, pinch: 0 });
      this.engulf.agent.engulfed = false;
      this.engulf = null;
      this.state.engulfActive = null;
    }
    this.state.sealWindow = 0;
    if (this.state.choicePending) {
      if (this.hero?.volume?.vesicles) this.hero.volume.vesicles[this.state.choicePending.slot] = undefined;
      this.state.choicePending = null;
      this.state.choiceModalActive = false;
    }
    this.feeding?.cancelAll?.();

    // Check for a living Kin Sister Clone!
    const sister = this.ecosystem?.consumeSister?.();
    if (sister && this.hero) {
      this.hero.group.position.copy(sister.position);
      this.hero.group.quaternion.copy(sister.quaternion);
      this.state.integrity = Math.round(this.state.maxIntegrity * 0.8);
      this.state.uvStress = 0;
      this.state.sistersUsed++;
      if (this.metabolism?.ledger) {
        this.metabolism.ledger.protons = Math.max(this.metabolism.ledger.protons, 240);
        this.metabolism.ledger.atp = Math.max(this.metabolism.ledger.atp, this.metabolism.ledger.config.maxAtp * 0.55);
      }
      this.emitEvent('sister_transfer', { position: sister.position, remainingSisters: this.ecosystem.getSisterCount() });
      return;
    }

    // Otherwise: lineage branch ends with an honest biological autopsy!
    this.state.dead = true;
    const hint = AUTOPSY_HINTS[speciesId] ?? AUTOPSY_HINTS.default;
    this.state.causeOfDeath =
      speciesId === 'solar_uv'
        ? 'Solar UV fractured exposed membrane.'
        : `Membrane lysed by ${sourceSpecies?.name ?? this.state.lastDamageSource ?? 'predator'}.`;
    this.state.counterHint = hint;
    this.emitEvent('hero_death', { causeOfDeath: this.state.causeOfDeath, counterHint: hint, speciesId });
  }

  // Immediately clears transient environmental stress (e.g. when scrubbing or jumping the drop clock).
  resetTransientStress() {
    this.state.uvStress = 0;
    this._uvWarnWait = 0;
  }

  respawn() {
    if (!this.hero) return;
    this.state.dead = false;
    this.state.integrity = this.state.maxIntegrity;
    this.state.uvStress = 0;
    this.state.sealWindow = 0;
    this.state.causeOfDeath = null;
    this.state.counterHint = null;
    this.state.choiceModalActive = false;
    this._endGrapple();

    // Restore safe bioenergetic pools
    if (this.metabolism?.ledger) {
      this.metabolism.ledger.protons = Math.max(this.metabolism.ledger.protons, 280);
      this.metabolism.ledger.atp = Math.max(this.metabolism.ledger.atp, this.metabolism.ledger.config.maxAtp * 0.68);
    }

    // Gently clear immediate hostile predators away from spawn point so player has breathing room
    if (this.ecosystem) {
      const heroPos = this.hero.group.position;
      for (let i = 0; i < this.ecosystem.agents.length; i++) {
        const a = this.ecosystem.agents[i];
        if (!a.alive || a.isSister || a.species.threat <= 0) continue;
        if (a.position.distanceTo(heroPos) < 12) {
          _v1.subVectors(a.position, heroPos);
          if (_v1.lengthSq() < 1e-4) _v1.set(1, 0, 0);
          _v1.normalize();
          a.position.copy(heroPos).addScaledVector(_v1, 16);
          a.targetHero = false;
          a.telegraph = 0;
          a.attackCooldown = 3.0;
        }
      }
    }
    this.emitEvent('respawn', {});
  }

  // ------------------------------------------------------------------------------------- Per-Frame Update
  update(dt, ctx = {}) {
    const step = Math.min(dt, 0.05);
    this.time += step;

    if (ctx.hero) this.hero = ctx.hero;
    if (ctx.metabolism) this.metabolism = ctx.metabolism;
    if (ctx.ecosystem) this.ecosystem = ctx.ecosystem;
    if (ctx.evolution) this.evolution = ctx.evolution;
    if (ctx.feeding) this.feeding = ctx.feeding;
    if (ctx.dewWorld) this.dewWorld = ctx.dewWorld;
    if (ctx.look) this.look = ctx.look;
    if (ctx.discovery) this.discovery = ctx.discovery;

    const hero = this.hero;
    const player = ctx.player ?? null;
    const evo = this.evolution;
    const stats = evo?.stats ?? ctx.evoStats ?? null;
    const dayState = ctx.dayState ?? envState;

    // Sync active weapon label & cooldown
    const w = this.getEquippedWeapon();
    this.state.weaponId = w.id;
    this.state.weaponName = w.name;
    this.state.weaponCooldown = Math.max(0, this.state.weaponCooldown - step);
    this.state.maxIntegrity = Math.round(100 * (stats?.integrityMul ?? 1.0));
    if (this.state.integrity > this.state.maxIntegrity) this.state.integrity = this.state.maxIntegrity;

    if (!this.state.dead && hero) {
      const heroPos = hero.group.position;
      const sunDir = envUniforms.uSunDir.value;
      const uv = dayState?.uv ?? envState.uv ?? 0;
      const light = dayState?.light ?? envState.light ?? 1.0;
      const night = dayState?.night ?? envState.night ?? 0;

      // 1. Midday Solar UV stress & DewWorld shade shelter
      const shadeVal = this.dewWorld?.isShaded ? this.dewWorld.isShaded(heroPos, sunDir) : 0;
      this.state.inShade = shadeVal > 0.32;

      if (uv > 0.48 && night < 0.25 && !this.state.inShade) {
        let uvMit = THREE.MathUtils.clamp(stats?.uvProtection ?? 0, 0, 0.92);
        if (uvMit === 0) {
          if (hasTrait(stats, evo, 'carotenoid', 'carotenoid_shield')) uvMit = 1 - (1 - uvMit) * 0.25;
          if (hasTrait(stats, evo, 'hopanoid', 'hopanoid_stiffener')) uvMit = 1 - (1 - uvMit) * 0.70;
          if (stats?.hasWall || stats?.visuals?.hasWall) uvMit = 1 - (1 - uvMit) * 0.70;
        }
        if ((stats?.photolyaseRepair > 0 || hasTrait(stats, evo, 'photolyase', 'photolyase')) && light > 0.3) {
          uvMit = 1 - (1 - uvMit) * 0.55;
        }

        const exposure = (uv - 0.48) * (1 - uvMit);
        this.state.uvStress = Math.min(1, this.state.uvStress + exposure * step * 0.38);
        if (this.state.uvStress > 0.35) {
          const uvDmg = exposure * 5.2 * step;
          this.state.integrity = Math.max(0, this.state.integrity - uvDmg);
          this._uvWarnWait -= step;
          if (this._uvWarnWait <= 0) {
            this._uvWarnWait = 2.5;
            this.emitEvent('uv_burn', { uvStress: this.state.uvStress });
          }
          if (this.state.integrity <= 0) {
            this._handleHeroLysis('solar_uv', null);
          }
        }
      } else {
        // Recover swiftly in shade, dawn, dusk, or night — zero lingering ghost UV stress
        const wasStressed = this.state.uvStress > 0.35;
        if (night >= 0.65 && uv <= 0.05) {
          this.state.uvStress = 0;
        } else {
          const decayRate = (night >= 0.35 || uv <= 0.08) ? 3.8 : (this.state.inShade || uv < 0.25) ? 0.95 : 0.45;
          this.state.uvStress = Math.max(0, this.state.uvStress - step * decayRate);
          if (this.state.uvStress < 0.005) this.state.uvStress = 0;
        }
        if (wasStressed && this.state.inShade && uv > 0.45) {
          this.discovery?.recordSequenced?.('solar_uv_focus');
        }
      }

      // 2. Bioenergetic Membrane Regeneration (ATP > 45%)
      const atpFrac = this.metabolism?.state?.atp ?? 0.7;
      if (!this.state.dead && this.state.integrity < this.state.maxIntegrity && atpFrac > 0.45) {
        let regen = 1.8 * (stats?.repairRateMul ?? (hasTrait(stats, evo, 'ribosomeFleet', 'ribosome_fleet') ? 1.65 : 1.0));
        if ((stats?.photolyaseRepair > 0 || hasTrait(stats, evo, 'photolyase', 'photolyase')) && light > 0.35) {
          regen += 2.6 * Math.max(1, stats?.photolyaseRepair ?? 1);
        }
        this.state.integrity = Math.min(this.state.maxIntegrity, this.state.integrity + regen * step);
      }

      // 3. Active Grapple / Harpoon Tether Physics
      this._stepGrapple(step, player);

      // 4. Whole-Cell Endocytosis & Post-Engulf Choice Timer
      if (this.engulf) {
        this._stepOrgEngulf(step, stats);
      } else {
        this.state.sealWindow = 0;
        if (this.state.choicePending) {
          const cp = this.state.choicePending;
          cp.timer -= step;
          if (cp.ves) cp.ves.glow = 0.42 + 0.18 * Math.sin(this.time * 6.0);
          if (cp.timer <= 0) {
            this.chooseEngulfAction('digest');
          }
        }
      }
      this.state.choiceModalActive = Boolean(this.state.choicePending && !this.state.choicePending.autoDigest);

      // Update live engulf candidate preview for HUD
      const cand = this.getEngulfCandidate(stats);
      this.state.engulfTarget = cand ? cand.agent : null;
    }

    // 5. Update Pooled Particles, Chemical Clouds, Projectiles & Collectible eDNA
    this._stepParticles(step, stats);
  }

  _stepGrapple(dt, player) {
    const g = this.grapple;
    if (!g.active || !this.hero) {
      if (this.tetherLine) this.tetherLine.visible = false;
      return;
    }
    g.timer += dt;
    const heroPos = this.hero.group.position;

    if (g.mode === 'prey') {
      const a = g.targetAgent;
      if (!a || !a.alive || a.engulfed || g.timer >= g.maxTimer) {
        this._endGrapple();
        return;
      }
      g.targetPos.copy(a.position);
      _v1.subVectors(heroPos, a.position);
      const dist = _v1.length();
      if (dist <= (this.hero.getRadius?.() ?? 0.65) + a.radius + 0.55) {
        // Reeled right into engulf cup!
        this._endGrapple();
        return;
      }
      _v1.divideScalar(dist);
      a.position.addScaledVector(_v1, 10.5 * dt);
      a.slowTimer = Math.max(a.slowTimer, 0.4);
    } else {
      // Structure grapple: smoothly pull hero along taut pilus toward DewWorld landmark
      _v1.subVectors(g.targetPos, heroPos);
      const dist = _v1.length();
      if (dist <= 1.9 || g.timer >= g.maxTimer) {
        this._endGrapple();
        return;
      }
      _v1.divideScalar(dist).multiplyScalar(11.5);
      if (typeof player?.applyExternalVelocity === 'function') {
        player.applyExternalVelocity(_v1, dt);
      } else {
        heroPos.addScaledVector(_v1, dt);
        if (this.dewWorld?.resolveCollision) {
          _v2.set(0, 0, 0);
          if (this.dewWorld.resolveCollision(heroPos, this.hero.getRadius?.() ?? 0.65, _v2)) heroPos.add(_v2);
        }
      }
    }

    // Update tapered cylindrical AA silk-ribbon vertices & tangents (zero GC)
    if (this.tetherLine && this._tetherCenter) {
      this.tetherLine.visible = true;
      if (this.tetherMat?.uniforms?.uViewportH && typeof innerHeight === 'number' && innerHeight > 0) {
        this.tetherMat.uniforms.uViewportH.value = innerHeight;
      }
      _fwd.set(0, 0, 1).applyQuaternion(this.hero.group.quaternion);
      _v0.copy(heroPos).addScaledVector(_fwd, 0.72);
      _v2.subVectors(g.targetPos, _v0);
      _side.crossVectors(_v2, _up);
      if (_side.lengthSq() < 1e-5) _side.set(1, 0, 0);
      _side.normalize();

      const ctr = this._tetherCenter;
      for (let i = 0; i < GRAPPLE_VERTS; i++) {
        const u = i / (GRAPPLE_VERTS - 1);
        const wave = Math.sin(u * Math.PI) * Math.sin(u * 10.0 - this.time * 13.0) * 0.03;
        ctr[i * 3] = _v0.x + _v2.x * u + _side.x * wave;
        ctr[i * 3 + 1] = _v0.y + _v2.y * u + _side.y * wave;
        ctr[i * 3 + 2] = _v0.z + _v2.z * u + _side.z * wave;
      }

      const posArr = this._tetherPositions;
      const tanArr = this._tetherTangents;
      for (let i = 0; i < GRAPPLE_VERTS; i++) {
        const i0 = Math.max(0, i - 1) * 3;
        const i1 = Math.min(GRAPPLE_VERTS - 1, i + 1) * 3;
        _tan.set(ctr[i1] - ctr[i0], ctr[i1 + 1] - ctr[i0 + 1], ctr[i1 + 2] - ctr[i0 + 2]);
        if (_tan.lengthSq() > 1e-8) _tan.normalize();
        else _tan.set(0, 0, 1);

        const cx = ctr[i * 3];
        const cy = ctr[i * 3 + 1];
        const cz = ctr[i * 3 + 2];
        const oL = i * 6;
        const oR = oL + 3;
        posArr[oL] = cx;
        posArr[oL + 1] = cy;
        posArr[oL + 2] = cz;
        posArr[oR] = cx;
        posArr[oR + 1] = cy;
        posArr[oR + 2] = cz;
        tanArr[oL] = _tan.x;
        tanArr[oL + 1] = _tan.y;
        tanArr[oL + 2] = _tan.z;
        tanArr[oR] = _tan.x;
        tanArr[oR + 1] = _tan.y;
        tanArr[oR + 2] = _tan.z;
      }
      this._tetherPosAttr.needsUpdate = true;
      this._tetherTanAttr.needsUpdate = true;
    }
  }

  _stepParticles(dt, stats) {
    const heroPos = this.hero?.group?.position ?? _v0.set(0, 0, 0);
    const eco = this.ecosystem;
    const ednaReach = 4.2 * (stats?.senseRadiusMul ?? (hasTrait(stats, this.evolution, 'nutrientNoses', 'nutrient_noses') ? 1.9 : 1.0));
    const dnaMul = stats?.dnaYieldMul ?? (hasTrait(stats, this.evolution, 'ednaBonus', 'e_dna_resonance') ? 1.5 : 1.0);

    let drawn = 0;
    const mesh = this.particleMesh;
    const colArr = this._pColorArr;
    const metaArr = this._pMetaArr;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        continue;
      }

      const life = p.age / p.maxAge;

      if (p.kind === 'spark') {
        p.vel.multiplyScalar(Math.exp(-dt * 4.2)); // viscous drag
        p.pos.addScaledVector(p.vel, dt);
        p.size = p.baseSize * (1 - life * 0.72);
      } else if (p.kind === 'cloud') {
        p.pos.addScaledVector(p.vel, dt);
        p.size = p.baseSize * (0.58 + 0.72 * Math.sin(Math.min(1, life * 1.4) * Math.PI * 0.5));
        p.tickWait -= dt;
        if (p.tickWait <= 0 && eco) {
          p.tickWait = 0.25;
          eco.spatialHash.queryRadius(p.pos, p.radius, _hits);
          for (let j = 0; j < _hits.length; j++) {
            const a = _hits[j];
            if (!a.alive || a.engulfed || a.isSister) continue;
            a.slowTimer = Math.max(a.slowTimer, 0.8);
            this.damageAgent(a, p.dps * 0.25, { isHero: true, weaponId: 'colicin_cloud' });
          }
        }
      } else if (p.kind === 'dart' || p.kind === 'harpoon') {
        p.pos.addScaledVector(p.vel, dt);
        if (eco) {
          eco.spatialHash.queryRadius(p.pos, p.radius + 0.35, _hits);
          for (let j = 0; j < _hits.length; j++) {
            const a = _hits[j];
            if (!a.alive || a.engulfed || a.isSister) continue;
            if (p.kind === 'dart') {
              // Tailocin collapses rival PMF cleanly!
              a.slowTimer = Math.max(a.slowTimer, 4.5);
              a.pmf = 0.2;
              a.telegraph = 0;
            } else if (p.kind === 'harpoon') {
              // Harpoon latches prey and reels it straight toward hero!
              this.grapple.active = true;
              this.grapple.mode = 'prey';
              this.grapple.targetAgent = a;
              this.grapple.targetPos.copy(a.position);
              this.grapple.timer = 0;
              this.grapple.maxTimer = 2.0;
              this.grapple.name = a.species.name;
              this.state.grappleActive = true;
              this.state.grappleTargetName = a.species.name;
            }
            this.damageAgent(a, p.damage, { isHero: true, weaponId: p.kind === 'harpoon' ? 'flagellar_harpoon' : 'tailocin_dart' });
            p.active = false;
            break;
          }
        }
        if (!p.active) continue;
      } else if (p.kind === 'decoy') {
        p.vel.multiplyScalar(Math.exp(-dt * 2.6));
        p.pos.addScaledVector(p.vel, dt);
        p.pos.y += Math.sin(this.time * 2.2 + i) * 0.12 * dt;
        p.size = p.baseSize * (0.94 + 0.08 * Math.sin(this.time * 4.2 + i));
      } else if (p.kind === 'edna') {
        // Glowing amber-rose chromatin strands drift toward hero within 4 µm (8 µm with Nutrient Noses)
        p.vel.multiplyScalar(Math.exp(-dt * 2.8));
        p.pos.addScaledVector(p.vel, dt);
        p.pos.y += Math.sin(this.time * 1.8 + i) * 0.14 * dt;
        if (!this.state.dead && this.hero) {
          _v1.subVectors(heroPos, p.pos);
          const d = _v1.length();
          if (d < ednaReach && d > 1e-4) {
            const pull = (1 - d / ednaReach) * 7.5 + 1.8;
            p.pos.addScaledVector(_v1, (pull * dt) / d);
          }
          if (d < (this.hero.getRadius?.() ?? 0.65) + 0.35) {
            // EvolutionSystem.addDna(..., 'edna') already applies stats.dnaYieldMul once.
            const baseDna = Math.max(1, Math.round(p.dnaValue));
            const gain = this.evolution?.addDna
              ? this.evolution.addDna(baseDna, 'edna')
              : Math.max(1, Math.round(baseDna * dnaMul));
            this.state.ednaCollected += gain;
            this.emitEvent('edna_pickup', { amount: gain });
            p.active = false;
            continue;
          }
        }
        p.size = p.baseSize * (0.9 + 0.14 * Math.sin(this.time * 3.6 + i));
      }

      if (mesh) {
        const fxKind = p.kind === 'cloud' ? 1 : p.kind === 'decoy' ? 2 : p.kind === 'edna' ? 3 : 0;
        const alpha = (1 - Math.pow(life, 2.2)) * (fxKind === 1 ? 0.78 : fxKind === 2 ? 0.92 : 0.95);
        if (fxKind === 3) {
          // Elongated gently tumbling chromatin eDNA filament
          _q.setFromAxisAngle(_up, this.time * 0.75 + i * 1.9);
          _q2.setFromAxisAngle(_zAxis, 0.6 + Math.sin(this.time * 0.6 + i) * 0.4);
          _q.multiply(_q2);
          _s.set(p.size * 0.52, p.size * 0.52, p.size * 2.25);
          _m.compose(p.pos, _q, _s);
        } else if (p.kind === 'dart' || p.kind === 'harpoon') {
          // Sleek oriented protein dart / flagellar harpoon needle
          _dir.copy(p.vel);
          if (_dir.lengthSq() > 1e-5) _q.setFromUnitVectors(_zAxis, _dir.normalize());
          else _q.identity();
          _s.set(p.size * 0.48, p.size * 0.48, p.size * 2.8);
          _m.compose(p.pos, _q, _s);
        } else {
          _m.makeScale(p.size, p.size, p.size).setPosition(p.pos);
        }
        mesh.setMatrixAt(drawn, _m);
        const o3 = drawn * 3;
        const o4 = drawn * 4;
        colArr[o3] = p.color.r;
        colArr[o3 + 1] = p.color.g;
        colArr[o3 + 2] = p.color.b;
        metaArr[o4] = alpha;
        metaArr[o4 + 1] = p.isCloud;
        metaArr[o4 + 2] = i;
        metaArr[o4 + 3] = fxKind;
        drawn++;
      }
    }

    if (mesh) {
      mesh.count = drawn;
      if (drawn > 0 || this._hadParticles) {
        mesh.instanceMatrix.needsUpdate = true;
        this._pColorAttr.needsUpdate = true;
        this._pMetaAttr.needsUpdate = true;
        this._hadParticles = drawn > 0;
      }
    }
  }

  dispose() {
    if (this.scene && this.group) this.scene.remove(this.group);
    this.particleMesh?.geometry.dispose();
    this.particleMat?.dispose();
    this.tetherLine?.geometry.dispose();
    this.tetherMat?.dispose();
  }
}
