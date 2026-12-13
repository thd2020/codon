import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { sceneColor } from './lens.js';
import { ORGANELLE, BRAND } from './palette.js';

// The Garden stage, in millimetres: a lady's mantle leaf beaded with dew at dawn, seen from the
// child's eye 117 mm above the tear bead, and G.'s brass 10x loupe held over it.
//
// One light for everything: an analytic dawn sky (lilac zenith, a warm glow low in the sun's
// azimuth, the sun itself still below the horizon) lights the leaf, the brass and the skin, is what
// the beads reflect and refract, and carries the child as a dark silhouette leaning over the leaf.
// All colours are display colours turned scene-linear through sceneColor(), so the Garden goes
// through the same bloom, tone mapping and lens grade as the drop and reads as the same world.
//
// Three layers, each drawn sharp and then given its own depth of field:
//   far  (the leaves below, the soil and the pot rim): drawn into a target and blurred, then shown
//        as the backdrop of the middle layer;
//   mid  (the leaf, its hairs, the beads and the image in the glass): drawn by the composer's scene
//        pass, blurred as a whole only during a focus pull or by the glass in the dive;
//   near (the loupe's brass and the fingers holding it): drawn into its own target, blurred by its
//        circle of confusion and laid over everything by GardenPass.
// The image in the glass is real optics: the mid layer drawn again from the eye, magnified by the
// thin-lens angular magnification M around the loupe's axis, inverted when M < 0.

export const B = new THREE.Vector3(0, 3.55, 0); // the tear bead's centre (after the merge)
export const BEAD_R = 2.15;
export const EYE_H = 117; // the child's eye above the bead in the hub
// focal length 250/10 mm, clear radius. Raised to 60 mm the image is inverted at about -6x (the
// least it gets between the two flip heights, 36 and 81 mm): the upside-down world reads.
export const LOUPE = { f: 25, R: 15, rest: 23, min: 6, max: 60 };
export const FOV = 42;

// Dawn, before the sun is up (display sRGB). Rich slate-indigo zenith, luminous lilac sky,
// and warm golden-peach glow low in the east; soft cool shadows contrast with silver leaf hairs.
const DAWN = {
  zenith: 0x909ed4,
  sky: 0xb7c2e6,
  horizon: 0xddd6ea,
  glow: 0xffd0ac,
  ground: 0x8e8f84,
  sun: 0xfff0dc,
  child: 0x564d6a,
  haze: 0xd6d2e6,
};
// The sun's azimuth, about 12 degrees up (the morning sunDir of the story).
const GLOW_DIR = new THREE.Vector3(0.35, 0.12, 0.45).normalize();
// The leaf.
// bend: how far (radians at the margin) the lobes and their veins curve as they run out; it is zero at
// the sinus, so the basal cut stays straight.
const LEAF = { R0: 40, lobes: 9, sinus: -Math.PI / 2 - 0.42, tooth: 1.25, teeth: 9, cup: 8.0, pleat: 3.4, bend: 0.09, phase: 0 };
const NB = 32; // beads the leaf shader knows about

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296;
}

// ------------------------------------------------------------------------------------- GLSL
const NOISE = /* glsl */ `
  #define PI 3.14159265359
  #define TAU 6.28318530718
  float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float vn2(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y);
  }
  float vn3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    float a = mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y);
    float b = mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y);
    return mix(a, b, f.z);
  }
  // Voronoi: x = distance to the nearest centre, y = distance to the nearest border (F2 - F1).
  vec2 vor(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float F1 = 8.0, F2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = g + 0.15 + 0.7 * h22(i + g);
      float d = length(o - f);
      if (d < F1) { F2 = F1; F1 = d; } else F2 = min(F2, d);
    }
    return vec2(F1, F2 - F1);
  }
  // Voronoi with the offset to the nearest centre: x = F1, y = F2 - F1, zw = p - centre.
  vec4 vorC(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float F1 = 8.0, F2 = 8.0;
    vec2 o1 = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = g + 0.15 + 0.7 * h22(i + g);
      float d = length(o - f);
      if (d < F1) { F2 = F1; F1 = d; o1 = f - o; } else F2 = min(F2, d);
    }
    return vec4(F1, F2 - F1, o1);
  }
  // A line of half-width hw at distance d, drawn at least a pixel wide (its strength falls instead),
  // and faded out entirely once it is a small fraction of a pixel, so fine veins never shimmer.
  float lineAA(float d, float hw, float pw) {
    float w = max(hw, 0.5 * pw);
    return (hw / w) * smoothstep(0.08, 0.3, hw / pw) * (1.0 - smoothstep(w - 0.5 * pw, w + 0.5 * pw, d));
  }
`;

// The dawn sky, analytic: what every surface in the Garden reflects and is lit by.
const SKY = /* glsl */ `
  uniform vec3 uZenith, uSkyC, uHorizon, uGlow, uGround, uSun, uGlowDir;
  uniform vec3 uLightUp, uLightDown, uLightGlow;
  uniform float uSkyOcc, uExpo, uGraze;
  vec3 skyColor(vec3 d) {
    float y = d.y;
    vec3 c = mix(uHorizon, uSkyC, smoothstep(0.02, 0.45, y));
    c = mix(c, uZenith, smoothstep(0.4, 1.0, y));
    float az = dot(normalize(d.xz + 1e-5), normalize(uGlowDir.xz)) * 0.5 + 0.5;
    c = mix(c, uGlow, pow(az, 3.0) * exp(-max(y, 0.0) * 3.2) * 0.9);
    float s = max(dot(d, uGlowDir), 0.0);
    // The brightest part of the dawn: the sky just above where the sun will rise.
    c += uSun * (pow(s, 900.0) * 36.0 + pow(s, 140.0) * 2.5 + pow(s, 30.0) * 0.45 + pow(s, 8.0) * 0.12);
    c = mix(c, uGround, smoothstep(0.0, -0.18, y));
    return c;
  }
  // Light falling on a surface facing n, about 1 for a surface facing up.
  // The broad warm glow low in the east acts as a soft key light (about 30 degrees up); the lilac
  // dome is the fill. Surfaces facing the glow warm up, those facing away go cool and lilac.
  vec3 glowL() { return normalize(vec3(normalize(uGlowDir.xz) * 1.0, 0.62).xzy); }
  vec3 skyHemi(vec3 n) { return mix(uLightDown, uLightUp, n.y * 0.5 + 0.5) * (1.0 - 0.15 * uSkyOcc) * uExpo; }
  vec3 skyKey(vec3 n) { return uLightGlow * max(dot(n, glowL()) * 0.8 + 0.2, 0.0) * (1.0 - 0.15 * uSkyOcc) * uExpo; }
  vec3 skyLight(vec3 n) { return skyHemi(n) + skyKey(n); }
  // A bead is a ball lens for the glow: behind it (seen from the glow) the light it gathers lands in
  // a bright core, ringed by its shadow. Returns the factor on the key light at P.
  float beadBeam(vec3 P, vec3 C, float R) {
    vec3 L = glowL();
    vec3 w = C - P;
    float s = dot(w, L);
    if (s <= 0.0) return 1.0;
    float dp = length(w - L * s);
    float b = max(R * abs(1.0 - s / (2.0 * R)), 0.14 * R);
    float core = min(pow(R / b, 2.0) * 0.8, 5.0);
    // (only near the bead: a low glow would otherwise draw the shadow out across the far leaf)
    float inBead = (1.0 - smoothstep(R * 0.92, R * 1.05, dp)) * (1.0 - smoothstep(5.0 * R, 10.0 * R, s));
    float inCore = 1.0 - smoothstep(b * 0.75, b * 1.1, dp);
    return mix(1.0, mix(0.12, core, inCore), inBead);
  }
`;

// The First Morning's yard, seen low across the leaf toward the house (relative to the tear bead, in
// mm; the child and the house lie toward -z). The pot stands on the low ground; behind it the back
// step rises to a terrace, and across the terrace the house wall catches the dawn glow, one window
// lit warm from inside. Ray-traced: the beads refract it (sharp, upside down) and the far layer
// draws it behind the leaf (blurred). The child sitting on the step is a figure of tapered capsules,
// seen only through the drops, never directly. No face.
const YARD = /* glsl */ `
  uniform vec3 uWall, uWallLit, uWin, uStone, uGravel, uTerrace, uRoof, uYardHaze;
  uniform vec4 uSitA[9], uSitB[9]; // the figure's limbs: endpoints (relative to the bead), radii in w
  uniform vec4 uSitHead;           // head: centre, radius
  uniform vec4 uSitHair;           // the hair gathered at the back of the head: centre, radius
  uniform vec4 uSitGlint;          // the brass loupe in the lap: position, brightness
  uniform vec4 uWinRect;           // the lit window on the house wall: centre (x, y), half-size (mm)
  // The pot stands on the low ground at the foot of the back steps; the child sits on the top step,
  // a little above the leaf (so the drop sees the whole of them over the blade's edge), in front of
  // the back door, glazed and lit from the kitchen inside.
  const float Y_LOW = -245.0, Y_STEP = -74.0, Z_STEP = -1180.0, Z_HOUSE = -3000.0, Y_EAVE = 2300.0;
  vec3 yardLit(vec3 alb, vec3 n) { return alb * skyLight(n); }
  float winIn(vec2 w) {
    vec2 e = abs(w) - uWinRect.zw;
    return 1.0 - smoothstep(-30.0, 10.0, max(e.x, e.y));
  }
  vec3 houseColor(vec3 p) {
    // Stucco: lilac in the shade of the dawn sky, warming where the glow reaches it, and darker
    // toward the ground. A tall window lit from inside, its frame and glazing bars soft (no lines).
    vec3 alb = mix(uWall, uWallLit, 0.55 + 0.45 * vn2(p.xy * 0.002));
    vec3 c = yardLit(alb, vec3(0.0, 0.0, 1.0)) * (0.75 + 0.25 * smoothstep(Y_STEP, 900.0, p.y));
    vec2 w = p.xy - uWinRect.xy;
    vec2 hw = uWinRect.zw;
    float inWin = winIn(w);
    // Glazing bars, as soft darker bands: a stile off to one side and a rail high up, clear of where
    // the child is seen against the glass.
    float bars = max(1.0 - smoothstep(14.0, 34.0, abs(w.x - 0.42 * hw.x)), 1.0 - smoothstep(14.0, 34.0, abs(w.y - 0.62 * hw.y)));
    // The kitchen inside: warm, brighter toward a lamp low on the left, dimmer up into the room.
    vec2 lw = w - vec2(-0.45, -0.3) * hw;
    vec3 room = uWin * (0.5 + 0.75 * exp(-dot(lw, lw) / (0.35 * dot(hw, hw)))) * (1.0 - 0.18 * smoothstep(-0.2, 1.0, w.y / hw.y)) * uExpo * 1.05;
    c = mix(c, mix(room, c * 0.7, bars * 0.85), inWin);
    // A second window further along, unlit: it mirrors the sky.
    vec2 w2 = p.xy - vec2(-900.0, 1000.0);
    float in2 = 1.0 - smoothstep(-30.0, 10.0, max(abs(w2.x) - 420.0, abs(w2.y) - 520.0));
    c = mix(c, skyColor(normalize(vec3(0.15, 0.55, 1.0))) * 0.62, in2);
    return c;
  }
  // The yard along a ray from ro (relative to the bead). sky: what the ray sees if it hits nothing.
  vec3 yardColor(vec3 ro, vec3 d, vec3 sky) {
    float tb = 1e9;
    vec3 c = sky;
    if (d.z < 0.0) {
      float t = (Z_HOUSE - ro.z) / d.z;
      vec3 p = ro + d * t;
      if (p.y > Y_STEP - 1.0 && p.y < Y_EAVE) { tb = t; c = houseColor(p); }
      else if (p.y >= Y_EAVE && p.y < Y_EAVE + 900.0 * (1.0 - abs(p.x) / 9000.0)) { tb = t; c = yardLit(uRoof, normalize(vec3(0.0, 0.8, 0.6))); }
      // The step's riser, between the low ground and the terrace; its nosing a paler line of light.
      t = (Z_STEP - ro.z) / d.z;
      p = ro + d * t;
      if (t > 0.0 && t < tb && p.y > Y_LOW && p.y < Y_STEP) {
        tb = t;
        vec3 alb = uStone * (0.92 + 0.12 * vn2(p.xy * 0.03));
        c = yardLit(alb, vec3(0.0, 0.0, 1.0)) * (0.8 + 0.2 * smoothstep(Y_LOW, Y_STEP, p.y));
        c += yardLit(uStone, vec3(0.0, 0.7, 0.7)) * 0.35 * smoothstep(Y_STEP - 22.0, Y_STEP - 4.0, p.y);
      }
    }
    if (d.y < 0.0) {
      float t = (Y_STEP - ro.y) / d.y;
      vec3 p = ro + d * t;
      if (t > 0.0 && t < tb && p.z < Z_STEP && p.z > Z_HOUSE) {
        tb = t;
        // Flagstones by the step, then dewy grass silvered by the sky.
        vec3 alb = mix(uTerrace, uStone * 0.9, smoothstep(-1700.0, -1400.0, p.z));
        alb *= 0.9 + 0.15 * vn2(p.xz * 0.004);
        c = yardLit(alb, vec3(0.0, 1.0, 0.0));
        c += skyColor(reflect(d, vec3(0.0, 1.0, 0.0))) * 0.1 * (1.0 - smoothstep(-1700.0, -1400.0, p.z));
      }
      t = (Y_LOW - ro.y) / d.y;
      p = ro + d * t;
      if (t > 0.0 && t < tb && p.z >= Z_STEP) {
        tb = t;
        c = yardLit(uGravel * (0.85 + 0.25 * vn2(p.xz * 0.05)), vec3(0.0, 1.0, 0.0));
      }
    }
    if (tb < 1e8) c = mix(c, uYardHaze * uExpo, (1.0 - exp(-tb * 0.00006)) * 0.5);
    return c;
  }
  float sminF(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h * h * k * 0.25;
  }
  // How far the ray passes outside a sphere (mm at its closest approach; < 0 inside), and where.
  float sphSil(vec3 ro, vec3 d, vec4 S, out float t, out vec3 q) {
    vec3 oc = ro - S.xyz;
    float b = dot(oc, d);
    t = -b;
    q = oc - d * b;
    return t > 0.0 ? length(q) - S.w : 1e5;
  }
  // The child on the step, as the drops see it (and, blurred, the eye): one dark mass against the
  // lit back door, the house and the sky. The parts are joined by a smooth minimum of their silhouette
  // distances, so the figure reads as a body, not as tubes: the trunk and legs melt into each other,
  // the head and the arm keep a small notch where they meet it, so the head stays a head and light
  // shows between the arm and the body.
  vec3 sitFigure(vec3 ro, vec3 d, vec3 c) {
    float body = 1e5, arm = 1e5, best = 1e5, tf = 1.0, ws = 0.0;
    // The shading normal is blended over the parts near this ray (no facets where one part's
    // surface meets another's).
    vec3 ns = vec3(0.0);
    // Dynamic upper bound (uSit > 0 => 9) prevents FXC from unrolling 9 capsule intersections per envColor call.
    int nLimbs = int(clamp(uSit * 9.0 + 0.5, 0.0, 9.0));
    for (int i = 0; i < nLimbs; i++) {
      vec4 A = uSitA[i], Bc = uSitB[i];
      if (A.w <= 0.0) continue;
      vec3 ba = Bc.xyz - A.xyz, oa = ro - A.xyz;
      float baba = dot(ba, ba), bard = dot(ba, d), baoa = dot(ba, oa), rdoa = dot(d, oa);
      float s = clamp((baoa - bard * rdoa) / max(baba - bard * bard, 1e-6), 0.0, 1.0);
      float t = max(bard * s - rdoa, 0.0);
      vec3 q = oa + d * t - ba * s;
      float dd = length(q);
      float r = mix(A.w, Bc.w, s);
      float sd = dd - r;
      if (i < 6) body = sminF(body, sd, 36.0);
      else arm = sminF(arm, sd, 18.0);
      if (sd < best) { best = sd; tf = t; }
      float w = exp(-clamp(sd, -120.0, 400.0) / 16.0);
      ns += q / max(dd, 1e-3) * min(dd / r, 1.0) * w;
      ws += w;
    }
    float th, tb;
    vec3 qh, qb;
    float sh = sphSil(ro, d, uSitHead, th, qh);
    float sb = sphSil(ro, d, uSitHair, tb, qb);
    float head = sminF(sh, sb, 28.0);
    if (sh < best) { best = sh; tf = th; }
    float wh = exp(-clamp(sh, -120.0, 400.0) / 16.0);
    ns += qh / max(length(qh), 1e-3) * min(length(qh) / uSitHead.w, 1.0) * wh;
    ws += wh;
    float sd = sminF(sminF(body, head, 20.0), arm, 18.0);
    if (best > 1e4) return c;
    // Facing the eye at the middle of a limb, turned away at its edge.
    ns /= max(ws, 1e-6);
    vec3 nb = normalize(ns - d * sqrt(max(0.0, 1.0 - dot(ns, ns))) + 1e-5);
    float soft = 0.003 * tf;
    float m = 1.0 - smoothstep(-soft, soft, sd);
    // Natural translucent dawn backlighting: lifted softly by sky bounce & morning haze, with
    // warm light from the eastern glow and lit doorway wrapping the hair and jumper edge.
    vec3 sil = uChildCol * (0.86 + 0.34 * max(nb.y, 0.0)) + uLightUp * 0.08 * uExpo;
    sil += uLightGlow * vec3(1.0, 0.74, 0.54) * 0.24 * pow(max(dot(nb, glowL()), 0.0), 1.8) * uExpo;
    float win = 0.0;
    if (d.z < 0.0) {
      vec3 pw = ro + d * ((Z_HOUSE - ro.z) / d.z);
      win = winIn(pw.xy - uWinRect.xy);
    }
    sil += uWin * uExpo * 0.24 * win * (1.0 - smoothstep(0.0, 2.2 * soft + 9.0, -sd));
    sil = mix(sil, uYardHaze * uExpo * 0.82, 0.22);
    c = mix(c, sil, m * uSit * 0.94);
    // The brass in the lap: a point that catches the sky.
    vec3 og = ro - uSitGlint.xyz;
    float bg = dot(og, d);
    float hg = length(og - d * bg);
    c += vec3(3.4, 2.6, 1.7) * uSitGlint.w * uSit * exp(-hg * hg / 220.0) * step(bg, 0.0);
    return c;
  }
`;

// The child leaning over the leaf, as the beads see it: a dark silhouette against the sky (head,
// shoulders, the arm reaching down to the glass). Positions are relative to the tear bead. No face.
const CHILD = /* glsl */ `
  uniform vec3 uHeadC, uHeadR, uBodyC, uBodyR, uArmA, uArmB, uChildCol, uB;
  uniform float uChild, uYard, uSit;
  float ellSoft(vec3 ro, vec3 rd, vec3 c, vec3 r) {
    vec3 o = (ro - c) / r, d = rd / r;
    float a = dot(d, d), b = dot(o, d), cc = dot(o, o) - 1.0;
    float h = (b * b - a * cc) / a;
    return smoothstep(-0.004, 0.012, h) * step(b, 0.0);
  }
  float capSoft(vec3 ro, vec3 rd, vec3 a, vec3 b, float r) {
    vec3 ba = b - a, oa = ro - a;
    float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa);
    // Closest points of the ray and the segment.
    float s = clamp((baoa - bard * rdoa) / max(baba - bard * bard, 1e-6), 0.0, 1.0);
    float t = max(bard * s - rdoa, 0.0);
    float d = length(oa + rd * t - ba * s);
    return 1.0 - smoothstep(r * 0.92, r * 1.05, d);
  }
#ifdef MORNING
  ${YARD}
#endif
  vec3 envColor(vec3 ro, vec3 d) {
    vec3 c = skyColor(d);
#ifdef MORNING
    // The First Morning: the yard behind the plant, and the child sitting on the step.
    if (uYard > 0.0) c = mix(c, yardColor(ro, d, c), uYard);
    if (uSit > 0.0) c = sitFigure(ro, d, c);
#endif
    if (uChild <= 0.0 || d.y < 0.05) return c;
    float m = max(ellSoft(ro, d, uHeadC, uHeadR), ellSoft(ro, d, uBodyC, uBodyR));
    m = max(m, capSoft(ro, d, uArmA, uArmB, 26.0));
    // Soft backlit silhouette in morning atmosphere: warm toward the dawn glow, never harsh ink.
    vec3 sil = uChildCol * (1.05 + 0.48 * pow(max(dot(normalize(d.xz + 1e-5), normalize(uGlowDir.xz)), 0.0), 3.5));
    sil = mix(sil, uHorizon * uExpo * 0.58, 0.16);
    return mix(c, sil, m * uChild * 0.90);
  }
`;

// The lady's mantle blade, in the leaf's own flat coordinates (mm, x and z before the cup and the
// pleats lift it). Shared by the leaf and by the beads, which see the blade magnified below them.
const BLADE = /* glsl */ `
  uniform float uR0, uLobes, uSinus, uTooth, uTeeth, uBend, uBendPhase, uCup, uPleat;
  uniform vec3 uLeafA, uLeafB, uVein, uLeafEdge, uLeafDeep;
  // The angle round the blade from the sinus (0..TAU), bent a little with the distance out, so the
  // lobes and the veins in their valleys curve as they run to the margin, each lobe differently.
  float psiOf(float phi, float rn) {
    float psi = mod(phi - uSinus, TAU);
    return psi + uBend * pow(clamp(rn, 1e-4, 1.2), 1.5) * (0.8 * sin(1.5 * psi) + 0.35 * sin(4.0 * psi + 1.0 + uBendPhase) * sin(0.5 * psi));
  }
  float lobeU2(float phi, float rn) { return psiOf(phi, rn) * uLobes / TAU; }
  float lobeU(float phi) { return lobeU2(phi, 0.95); }
  // Continuous C-infinity blade height (matching JS leafHeight) for smooth pixel-exact normals.
  float leafH(vec2 p) {
    float rho = length(p);
    float phi = atan(p.y, p.x);
    float rn = rho / uR0;
    float psi = psiOf(phi, rn);
    float u = psi * uLobes / TAU;
    float v = 2.0 * fract(u + 0.5) - 1.0;
    float amp = 0.72 + 0.3 * sin(2.0 * psi + 0.7 + uBendPhase) + 0.14 * sin(5.0 * psi + 2.0 + uBendPhase);
    float ca = 0.5 + 0.5 * cos(PI * v);
    float pleat = ca * (1.35 - 0.35 * ca) * amp * (1.0 - 0.35 * rn);
    return uCup * pow(max(rn, 1e-4), 1.6)
      + uPleat * rn * pleat * smoothstep(0.0, 0.35, rn)
      + 1.3 * rn * rn * sin(2.0 * phi + 0.9)
      + 0.6 * rn * rn * rn * sin(5.0 * phi + 2.1 + uBendPhase)
      + 0.35 * rn * rn * sin(7.0 * phi + 0.4);
  }
  vec3 bladeNormal(vec2 p) {
    const float e = 0.05;
    float hx = (leafH(p + vec2(e, 0.0)) - leafH(p - vec2(e, 0.0))) / (2.0 * e);
    float hz = (leafH(p + vec2(0.0, e)) - leafH(p - vec2(0.0, e))) / (2.0 * e);
    return normalize(vec3(-hx, 1.0, -hz));
  }
  // Radius of the margin at angle phi: shallow rounded lobes, each with soft crenate botanical teeth.
  float marginR(float phi) {
    float f = fract(lobeU(phi));
    float lobe = pow(max(sin(PI * f), 1e-4), 0.55);
    float R = uR0 * (0.885 + 0.115 * lobe);
    float g = fract(f * uTeeth);
    float tooth = pow(max(sin(PI * g), 1e-4), 0.55);
    return R + uTooth * tooth * (0.5 + 0.5 * lobe);
  }
  // Signed distance (mm, negative inside) to the margin, with the narrow basal sinus.
  float leafSd(vec2 p) {
    float rho = length(p), phi = atan(p.y, p.x);
    float d = rho - marginR(phi);
    float ds = mod(phi - uSinus + PI, TAU) - PI;
    float lat = rho * abs(sin(ds));
    if (cos(ds) > 0.0 && rho > 9.0) d = max(d, 0.07 * (rho - 9.0) - lat);
    return d;
  }
  // The blade's colour. pw: the size of a pixel on the blade (mm), which decides how fine a detail
  // can still be drawn. bump: the slope of the surface in the blade's flat coordinates. Nothing here
  // is a drawn line: veins are grooves with a faint paler floor, the areoles soft cushions, the cells
  // delicate domes, the hair feet small mounds. Each fades in only once it is a few pixels wide.
  vec3 bladeColor(vec2 p, float pw, out vec2 bump) {
    float rho = length(p), phi = atan(p.y, p.x), rn = rho / uR0;
    float u = lobeU2(phi, rn), fu = fract(u);
    float lobe = floor(u);
    float dv = (fu - 0.5) * TAU / uLobes;
    float along = rho * cos(dv), across = rho * sin(dv);
    vec3 col = mix(uLeafA, uLeafB, clamp(0.5 + 0.7 * (vn2(p * 0.085) - 0.5) + 0.4 * (rn - 0.55), 0.0, 1.0));
    // The pleats' valleys (where the primaries run) are a little deeper in colour.
    float vpan = 2.0 * fract(u + 0.5) - 1.0; // -1..1 from valley to valley, 0 on the ridge
    float valley = smoothstep(0.35, 1.0, abs(vpan));
    col = mix(col, uLeafDeep, valley * 0.3 * smoothstep(0.08, 0.45, rn));
    // Primary veins, one to each lobe, converging on the petiole: sunk grooves with a faintly paler
    // floor. Past two thirds of the way out each forks toward the lobe's flanks.
    float wob = (vn2(vec2(rho * 0.3, lobe * 7.1)) - 0.5) * 0.3;
    float hw1 = mix(0.12, 0.05, rn);
    float a1 = across + wob;
    float fk = max(rho - (0.62 + 0.08 * h12(vec2(lobe, 5.0))) * uR0, 0.0) * 0.32;
    float a1f = fk > 0.0 ? min(abs(a1 - fk), abs(a1 + fk)) : abs(a1);
    float hwf = mix(hw1, hw1 * 0.7, smoothstep(0.0, 1.0, fk));
    float aV = min(abs(a1), a1f);
    float wV = aV < abs(a1) ? hwf : hw1;
    float sgV = max(wV * 1.6, 0.55 * pw);
    float v1 = exp(-aV * aV / (2.0 * sgV * sgV)) * (wV / max(wV, 0.6 * pw)) * smoothstep(0.25, 0.9, rho);
    float phv = uSinus + (lobe + 0.5) * TAU / uLobes;
    vec2 gAcross = vec2(-sin(phv), cos(phv)), gAlong = vec2(cos(phv), sin(phv));
    float sg1 = wV * 2.2;
    float sgn1 = aV < abs(a1) ? sign(a1 - (a1 > 0.0 ? fk : -fk)) : sign(a1);
    vec2 groove = -gAcross * sgn1 * (0.14 * aV / (sg1 * sg1)) * exp(-aV * aV / (2.0 * sg1 * sg1)) * smoothstep(0.25, 0.9, rho);
    // The petiole's knot at the centre, where the primaries meet: a soft, paler boss.
    float knot = exp(-rho * rho / 0.5);
    // Secondary veins from the primary out to the teeth, curving, irregular.
    float sp = 3.0 + 0.7 * h12(vec2(lobe, 3.0));
    float s = along - abs(across) * (1.2 - 0.01 * abs(across)) + 1.1 * (vn2(p * 0.22) - 0.5);
    float k = floor(s / sp + 0.5);
    float hw2 = mix(0.075, 0.03, rn);
    float a2 = (s - k * sp) * 0.64;
    float on2 = step(0.5, k) * smoothstep(hw1 + 0.15, hw1 + 1.0, abs(across)) * (0.55 + 0.45 * vn2(p * 0.7));
    float sg2 = max(hw2 * 1.6, 0.55 * pw);
    float v2 = exp(-a2 * a2 / (2.0 * sg2 * sg2)) * (hw2 / max(hw2, 0.6 * pw)) * smoothstep(0.1, 0.4, hw2 / pw) * on2;
    float sg2b = hw2 * 2.4;
    vec2 gs = normalize(gAlong - 1.2 * sign(across) * gAcross);
    groove -= gs * (0.055 * a2 / (sg2b * sg2b)) * exp(-a2 * a2 / (2.0 * sg2b * sg2b)) * on2;
    // Fine organically warped reticulate areoles (~0.56 mm) with soft plush cushion slopes (zero polygonal facets).
    vec2 q = p + 0.52 * (vec2(vn2(p * 0.65), vn2(p * 0.65 + 9.1)) - 0.5) + 0.16 * (vec2(vn2(p * 1.65 + 3.7), vn2(p * 1.65 + 14.3)) - 0.5);
    vec4 a = vorC(q / 0.56);
    float dome = smoothstep(0.014, 0.055, 0.56 / (pw * 48.0));
    dome *= 1.0 - 0.50 * smoothstep(24.0, 105.0, 0.56 / pw);
    float edgeSoft = smoothstep(0.0, 0.55, a.y);
    bump = a.zw * 0.072 * dome * edgeSoft + groove * smoothstep(0.15, 0.6, sg1 / pw);
    // Gentle velvet crown modulation + whisper-soft tertiary reticulate veinlets between cushions.
    col *= 1.0 + 0.030 * dome * (smoothstep(0.0, 0.45, a.y) - 0.5);
    float veinlet = (1.0 - smoothstep(0.0, 0.18, a.y)) * dome * smoothstep(0.15, 0.65, 0.04 / pw);
    col = mix(col, uVein, veinlet * 0.048);
    // Close up: the epidermal cells as soft cushions, and the feet of the silver hairs as small
    // mounds, each faintly paler on its crown. Guard Voronoi behind cellK so distant views skip 9 taps.
    float cellK = smoothstep(2.0, 6.0, 0.045 / pw);
    if (cellK > 0.001) {
      vec4 e = vorC(p / 0.045);
      col *= 1.0 + 0.042 * cellK * (0.5 - smoothstep(0.1, 0.55, e.x));
      bump += e.zw * 0.14 * cellK * smoothstep(0.0, 0.32, e.y);
    }
    vec2 hc = floor(p / 0.17);
    vec2 hp = (hc + 0.2 + 0.6 * h22(hc)) * 0.17;
    vec2 hdv = p - hp;
    float hd2 = dot(hdv, hdv);
    float footK = smoothstep(1.5, 4.0, 0.03 / pw) * step(h22(hc + 7.0).x, 0.88);
    float mound = exp(-hd2 / (2.0 * 0.026 * 0.026));
    bump += hdv / 0.026 * 0.42 * mound * footK;
    col = mix(col, uVein * 1.05, mound * 0.30 * footK);
    // (close up, where a vein is many pixels wide, it reads as a clear pale band)
    float veinK = 0.16 + 0.08 * h12(vec2(lobe, 9.0)) + 0.22 * smoothstep(4.0, 16.0, wV / pw);
    float vein = max(v1 * veinK, v2 * (0.14 + 0.12 * smoothstep(4.0, 16.0, hw2 / pw)));
    col = mix(col, uVein, max(vein, knot * 0.35));
    return col;
  }
`;

// ---------------------------------------------------------------------------------- the leaf
// A polar grid bent into the blade: a shallow funnel, smooth C-infinity fan pleats with veins in
// the valleys, and a slow wave. The margin, teeth and sinus are cut per pixel (leafSd).
function psiOf(phi, rn, L = LEAF) {
  let psi = (phi - L.sinus) % TAU;
  if (psi < 0) psi += TAU;
  return psi + L.bend * Math.pow(clamp(rn, 0, 1.2), 1.5) * (0.8 * Math.sin(1.5 * psi) + 0.35 * Math.sin(4 * psi + 1.0 + L.phase) * Math.sin(0.5 * psi));
}

export function leafHeight(x, z, L = LEAF) {
  const rho = Math.hypot(x, z);
  const phi = Math.atan2(z, x);
  const rn = rho / L.R0;
  const psi = psiOf(phi, rn, L);
  const u = (psi * L.lobes) / TAU;
  // Smooth C-infinity arch across each lobe panel (matching GLSL leafH: zero V-groove kink).
  const v = 2 * (u + 0.5 - Math.floor(u + 0.5)) - 1;
  const amp = 0.72 + 0.3 * Math.sin(2 * psi + 0.7 + L.phase) + 0.14 * Math.sin(5 * psi + 2 + L.phase);
  const ca = 0.5 + 0.5 * Math.cos(Math.PI * v);
  const pleat = ca * (1.35 - 0.35 * ca) * amp * (1 - 0.35 * rn);
  return L.cup * Math.pow(rn, 1.6) + L.pleat * rn * pleat * smooth(0.0, 0.35, rn) + 1.3 * rn * rn * Math.sin(2 * phi + 0.9) + 0.6 * rn * rn * rn * Math.sin(5 * phi + 2.1 + L.phase) + 0.35 * rn * rn * Math.sin(7 * phi + 0.4);
}

function marginR(phi, L = LEAF) {
  const u = (psiOf(phi, 0.95, L) * L.lobes) / TAU;
  const f = u - Math.floor(u);
  const lobe = Math.pow(Math.sin(Math.PI * f), 0.55);
  const R = L.R0 * (0.885 + 0.115 * lobe);
  const g = f * L.teeth - Math.floor(f * L.teeth);
  const tooth = Math.pow(Math.max(Math.sin(Math.PI * g), 0), 0.55);
  return R + L.tooth * tooth * (0.5 + 0.5 * lobe);
}

function leafGeometry(L = LEAF, NR = 96, NS = 192) {
  const Rmax = L.R0 * 1.0 + L.tooth + 0.8;
  const pos = [0, leafHeight(0, 0, L), 0];
  const flat = [0, 0];
  // Higher radial clustering near the central cup (pow 1.42) keeps the 10x loupe & morning foreground silky.
  for (let i = 1; i <= NR; i++) {
    const rho = Rmax * Math.pow(i / NR, 1.42);
    for (let j = 0; j < NS; j++) {
      const phi = L.sinus + (TAU * j) / NS;
      const x = rho * Math.cos(phi), z = rho * Math.sin(phi);
      pos.push(x, leafHeight(x, z, L), z);
      flat.push(x, z);
    }
  }
  const idx = [];
  for (let j = 0; j < NS; j++) idx.push(0, 1 + ((j + 1) % NS), 1 + j);
  for (let i = 1; i < NR; i++) {
    const a = 1 + (i - 1) * NS, b = 1 + i * NS;
    for (let j = 0; j < NS; j++) {
      const j1 = (j + 1) % NS;
      idx.push(a + j, a + j1, b + j, a + j1, b + j1, b + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFlat', new THREE.Float32BufferAttribute(flat, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const leafVertex = /* glsl */ `
  attribute vec2 aFlat;
  uniform float uShell;
  varying vec2 vFlat;
  varying vec3 vWorld, vN;
  void main() {
    vec3 p = position + normal * uShell;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    vFlat = aFlat;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const leafFragment = /* glsl */ `
  ${NOISE}
  ${SKY}
  ${BLADE}
  uniform vec4 uBeads[${NB}];
  uniform int uNB;
  uniform vec3 uLilac, uCaustic, uHair, uHaze, uSheen;
  uniform float uHazeK, uFocus, uPupil, uPxScale;
  varying vec2 vFlat;
  varying vec3 vWorld, vN;
  void main() {
    vec2 p = vFlat;
    float pw = max(length(fwidth(p)), 1e-5);
    float dist = length(vWorld - cameraPosition);
    // Analytic defocus of the margin: the circle of confusion at this depth, in mm on the leaf.
    float coc = uPupil * abs(1.0 - dist / uFocus);
    float aa = max(pw, coc);
    float sd = leafSd(p);
    float alpha = 1.0 - smoothstep(-0.5 * aa, 0.5 * aa, sd);
    if (alpha <= 0.002) discard;
#ifdef LITE
    vec3 alb = mix(uLeafA, uLeafB, vn2(p * 0.07));
    float rn = length(p) / uR0;
    float uu = lobeU2(atan(p.y, p.x), rn);
    float dv = (fract(uu) - 0.5) * TAU / uLobes;
    alb = mix(alb, uLeafDeep, smoothstep(0.35, 1.0, abs(2.0 * fract(uu + 0.5) - 1.0)) * 0.35 * smoothstep(0.08, 0.4, rn));
    alb = mix(alb, uVein, exp(-pow(length(p) * sin(dv) / 0.5, 2.0)) * 0.12 * smoothstep(0.05, 0.2, rn));
    vec2 bump = vec2(0.0);
    vec3 N = normalize(vN);
#else
    vec2 bump;
    vec3 alb = bladeColor(p, pw, bump);
    // Analytical C-infinity geometric normal directly from leafH(p) so zero mesh facets ever show.
    vec3 N = bladeNormal(p);
#endif
    // A paler, slightly golden band along the margin.
    alb = mix(alb, uLeafEdge, smoothstep(-2.2, 0.0, sd) * 0.36);
    if (!gl_FrontFacing) N = -N;
    N = normalize(N + vec3(bump.x, 0.0, bump.y));
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 hemi = skyHemi(N);
    // Valleys of the pleats see less sky: lilac in the creases.
    float rnv = length(p) / uR0;
    float vp = abs(2.0 * fract(lobeU2(atan(p.y, p.x), rnv) + 0.5) - 1.0);
    float valley = smoothstep(0.3, 1.0, vp);
    hemi *= mix(vec3(1.0), uLilac, valley * 0.46 * smoothstep(0.08, 0.4, rnv));
    // The beads: each shades the sky above the blade (a soft lilac shadow) and, being a lens,
    // gathers the glow into a bright core inside its own shadow.
    float occ = 0.0, key = 1.0;
    // Dynamic uniform loop bound prevents FXC from unrolling 32 copies of beadBeam().
    for (int i = 0; i < uNB; i++) {
      vec4 b = uBeads[i];
      vec3 d = vWorld - b.xyz;
      float h = max(b.y - vWorld.y, 0.05);
      occ += b.w * b.w / (dot(d.xz, d.xz) + h * h + 0.2 * b.w * b.w);
      key *= beadBeam(vWorld, b.xyz, b.w);
    }
    hemi *= mix(vec3(1.0), uLilac, clamp(occ * 0.9, 0.0, 0.75));
    vec3 col = alb * (hemi + skyKey(N) * key);
    // Light through the blade from the glow side lights the pleats that face away from it.
    col += alb * vec3(1.0, 0.95, 0.6) * uLightGlow * 0.74 * max(dot(-N, glowL()), 0.0);
    // The silver hairs: crisp silvery-velvet rim sheen contrasting against the deeper velvet-green blade.
    float nv = clamp(dot(N, V), 0.0, 1.0);
    col += uSheen * min(skyColor(reflect(-V, N)), vec3(1.45)) * (0.05 + 0.92 * uGraze * pow(clamp(1.0 - nv, 1e-4, 1.0), 2.25)) * uExpo;
    float nh = max(dot(N, normalize(glowL() + V)), 0.0);
    col += vec3(0.96, 0.95, 0.92) * uLightGlow * (pow(nh, 8.0) * 0.42 + pow(nh, 40.0) * 0.34) * key * uExpo;
    // Seen low across the leaf (The First Morning), the dense silky hairs of the margin catch the sky
    // as a soft fringe of light along the edge, broken where the hairs part.
    float fringe = (1.0 - uGraze) * smoothstep(-1.1, -0.15, sd) * (0.55 + 0.45 * (1.0 - nv));
    fringe *= 0.55 + 0.45 * vn2(p * 2.3);
    col += uSheen * min(skyColor(vec3(0.0, 1.0, 0.0)), vec3(1.25)) * fringe * 0.82 * uExpo;
    // A subtle waxy highlight from the bright part of the sky.
    vec3 H = normalize(uGlowDir + V);
    col += uSun * pow(max(dot(N, H), 0.0), 60.0) * 0.07 * uExpo;
    col = mix(col, uHaze, 1.0 - exp(-dist * uHazeK));
    gl_FragColor = vec4(col, alpha);
  }
`;

// The hairs as six shells: the blade drawn again, each a little higher along its normal, with a
// hashed field of fine strands. From above they are a velvet sheen; at a slant, where the eye passes
// through more of them, they turn silver; magnified, they resolve into single glassy hairs.
const shellFragment = /* glsl */ `
  ${NOISE}
  ${SKY}
  ${BLADE}
  uniform float uShellH, uHairLen, uTop;
  uniform vec3 uHair, uHaze;
  uniform float uHazeK;
  varying vec2 vFlat;
  varying vec3 vWorld, vN;
  void main() {
    vec2 p = vFlat;
    float pw = max(length(fwidth(p)), 1e-5);
    float rho = length(p), phi = atan(p.y, p.x);
    float h = uShellH / uHairLen; // 0 at the blade, 1 at the hair tips
    // Hairs stand along the margin too, a soft silver fringe just beyond the edge.
    float sd = rho - marginR(phi) - 0.45 * h * uGraze;
    float ds = mod(phi - uSinus + PI, TAU) - PI;
    if (cos(ds) > 0.0 && rho > 9.0) sd = max(sd, 0.07 * (rho - 9.0) - rho * abs(sin(ds)));
    if (sd > 0.0) discard;
    float cell = 0.17;
    float r0 = 0.014;
    // How well single hairs resolve here: below about a pixel across they are a velvet sheen (the
    // shells); above it each is traced whole, from foot to tip, in the top shell alone, so a close
    // view never shows the shells as rows of dots.
    float res = smoothstep(0.45, 1.1, r0 / pw);
    if (uTop < 0.5 && res > 0.995) discard;
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vWorld);
    float nv = abs(dot(N, V));
    vec3 skyTop = skyColor(vec3(0.0, 1.0, 0.0));
    float a = 0.0;
    vec3 col = uHair * skyLight(vec3(0.0, 1.0, 0.0)) * (0.92 + 0.35 * h);
    if (res < 0.995) {
      // The velvet: one hair per cell, leaning outward; the average coverage once too fine to draw.
      vec2 c = floor(p / cell);
      vec2 j = h22(c);
      vec2 base = (c + 0.2 + 0.6 * j) * cell;
      vec2 lean = normalize(base + 1e-3) * (0.55 + 0.5 * j.x) + (j - 0.5) * 0.6;
      vec2 at = base + lean * uShellH * 0.8;
      float r = r0 * (1.0 - 0.5 * h);
      float d = length(p - at);
      float mask = (1.0 - smoothstep(r - 0.5 * pw, r + 0.5 * pw, d)) * step(h22(c + 7.0).x, 0.88);
      float cover = 0.88 * 3.14159 * r * r / (cell * cell);
      float fine = smoothstep(0.35, 1.0, pw / (2.0 * r));
      mask = mix(mask, cover, fine);
      a = mask / max(nv, 0.22 + 0.4 * (1.0 - uGraze)) + cover * 1.6 * (1.0 - nv) * fine * uGraze;
      a *= 1.0 - res;
    }
    if (uTop > 0.5 && res > 0.005) {
      // Traced hairs: the eye's ray against each hair (a tapering glass fibre) in the cells round
      // where it crosses the hair layer. The blade is taken as flat under them.
      vec3 rd = normalize(vWorld - cameraPosition);
      vec3 foot0 = vWorld - N * uShellH;
      vec2 c0 = floor(p / cell);
      float hm = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 cc = c0 + vec2(float(x), float(y));
        if (h22(cc + 7.0).x > 0.6) continue;
        vec2 j = h22(cc);
        vec2 base = (cc + 0.2 + 0.6 * j) * cell;
        vec2 lean = normalize(base + 1e-3) * (0.55 + 0.5 * j.x) + (j - 0.5) * 0.6;
        vec2 db = base - p;
        vec3 A = foot0 + vec3(db.x, -(N.x * db.x + N.z * db.y) / max(N.y, 0.2), db.y);
        vec3 Bh = A + N * uHairLen + vec3(lean.x, 0.0, lean.y) * uHairLen * 0.8;
        vec3 ba = Bh - A, oa = cameraPosition - A;
        float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa);
        float sh = clamp((baoa - bard * rdoa) / max(baba - bard * bard, 1e-6), 0.0, 1.0);
        float th = max(bard * sh - rdoa, 0.0);
        float dd = length(oa + rd * th - ba * sh);
        float lp = max(th, 0.01) * pw / max(length(vWorld - cameraPosition), 0.01);
        float rr = r0 * (1.0 - 0.6 * sh);
        // A glass fibre: a soft, pale, translucent rod (no drawn edge), fading toward its fine tip.
        float soft = rr * 0.9 + lp;
        float core = 1.0 - smoothstep(rr - soft, rr + soft, dd);
        hm = max(hm, core * (1.0 - 0.7 * sh * sh));
      }
      a = mix(a, hm * 0.32, res);
      col = mix(col, skyTop * 1.15 + uSun * 0.12, res);
    }
    col += uSun * pow(max(dot(normalize(uGlowDir + V), N), 0.0), 8.0) * 0.25 * uExpo;
    float dist = length(vWorld - cameraPosition);
    col = mix(col, uHaze, 1.0 - exp(-dist * uHazeK));
    // Seen very low across the blade (The First Morning), the shells would show as stacked bands:
    // there they fade, and the blade's own sheen carries the silver.
    a *= mix(1.0, smoothstep(0.05, 0.4, nv), 1.0 - uGraze);
    gl_FragColor = vec4(col, clamp(a * 0.85, 0.0, 0.9));
  }
`;

// ------------------------------------------------------------------------------------ beads
// Each bead is a sphere proxy whose pixels trace the real sphere: refraction into it (three indices
// for a faint dispersion), out through the far side, and on to the sky, the child, or, below, the
// blade itself, which lies inside the bead's focal length and so shows upright and about 6x larger,
// as under a magnifying glass. Reflection by Fresnel gives the bright rim. The tear bead also
// carries the salt streaks (schlieren) still churning in it, and a speck of dust.
const beadVertex = /* glsl */ `
  attribute vec4 aBead; // x: blade height under the bead, y: kind (0 tear, 1 on the leaf, 2 elsewhere), z: rim boost, w: seed
  varying vec3 vWorld, vC;
  varying float vR;
  varying vec4 vBead;
  void main() {
    mat4 m = modelMatrix * instanceMatrix;
    vec4 wp = m * vec4(position, 1.0);
    vWorld = wp.xyz;
    vC = (m * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vR = length(m[0].xyz);
    vBead = aBead;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const beadFragment = /* glsl */ `
  ${NOISE}
  ${SKY}
  ${CHILD}
  ${BLADE}
  uniform mat4 projectionMatrix;
  uniform float uPxAngle, uTime, uSchlieren, uSkin, uDust, uMirror;
  uniform vec3 uBladeLight, uWaterTint, uHaze;
  uniform float uHazeK;
  varying vec3 vWorld, vC;
  varying float vR;
  varying vec4 vBead;
#ifdef MERGE
  // The tear meeting the bead (The First Morning), then the merged bead ringing in its first two shape
  // modes: one surface, sphere-traced inside the proxy (vC, vR bound the march). uMA, uMB: the bead
  // and the tear (centre, radius); uMK: how far the neck has grown (smooth-min width, mm); uRC: the
  // merged bead (centre, radius); uRing: x, y the l = 2 and l = 3 amplitudes (fractions of the
  // radius), z the blend from the pair to the ringing bead.
  uniform vec4 uMA, uMB, uRC, uRing;
  uniform float uMK;
  float sdM(vec3 p) {
    float a = length(p - uMA.xyz) - uMA.w;
    float b = length(p - uMB.xyz) - uMB.w;
    float k = max(uMK, 1e-4);
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    float pair = mix(b, a, h) - k * h * (1.0 - h);
    vec3 q = p - uRC.xyz;
    float r = length(q);
    float c = q.y / max(r, 1e-5);
    float P2 = 0.5 * (3.0 * c * c - 1.0), P3 = 0.5 * (5.0 * c * c * c - 3.0 * c);
    float ring = r - uRC.w * (1.0 + uRing.x * P2 + uRing.y * P3);
    return mix(pair, ring, uRing.z);
  }
  vec3 nM(vec3 p) {
    const vec2 e = vec2(0.003, 0.0);
    return normalize(vec3(sdM(p + e.xyy) - sdM(p - e.xyy), sdM(p + e.yxy) - sdM(p - e.yxy), sdM(p + e.yyx) - sdM(p - e.yyx)));
  }
  #define BC uRC.xyz
  #define BR uRC.w
#else
  #define BC vC
  #define BR vR
#endif

#ifndef FAR_BEAD
  // The salt field of the tear still mixing with the dew: broad, slow, curling layers. Single-octave
  // trig-warped 3D value noise keeps finite-difference schlieren gradients 4x leaner for FXC & GPUs.
  float salt(vec3 q, float t) {
    float a = t * 0.22 + q.y * 1.6 + length(q.xz) * 1.1;
    q.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * q.xz;
    q += 0.24 * sin(q.yzx * 2.1 + vec3(t * 0.14, 1.9, -t * 0.11));
    return vn3(q * vec3(2.2, 3.6, 2.2) + vec3(0.0, t * 0.05, 0.0));
  }
#endif

  vec3 behind(vec3 P2, vec3 T2, float pw) {
    vec3 c = envColor(P2 - uB, T2);
#ifndef FAR_BEAD
    if (vBead.y < 1.5 && T2.y < -0.02) {
      float dQ = (vBead.x - P2.y) / T2.y;
      vec3 Q = P2 + T2 * dQ;
      // Analytic ball-lens blade footprint avoids FXC X4121 derivatives in non-uniform control flow after discard.
      float lp = clamp(pw * (0.28 + 0.45 * abs(dQ) / max(BR, 0.1)) / max(abs(T2.y), 0.18), 0.0015, 2.0);
      float m = 1.0 - smoothstep(-lp, lp, leafSd(Q.xz));
      vec2 bump;
      vec3 bc = bladeColor(Q.xz, lp, bump);
      vec3 n = normalize(vec3(bump.x, 1.0, bump.y));
      // The blade under the bead, lit through the bead itself: the glow's focused core.
      bc *= (skyHemi(n) * 1.08 + skyKey(n) * beadBeam(Q, BC, BR)) * uBladeLight;
      c = mix(c, bc, m);
      // The silver hairs holding the bead up, seen magnified between it and the blade: each hair a
      // tapering glassy strand from the blade, leaning outward.
      float hl = 1.25;
      vec3 Pm = P2 + T2 * ((vBead.x + hl * 0.5 - P2.y) / T2.y);
      vec2 c0 = floor(Pm.xz / 0.17);
      float hm = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 cc = c0 + vec2(float(x), float(y));
        if (h22(cc + 7.0).x > 0.45) continue;
        vec2 j = h22(cc);
        vec2 base = (cc + 0.2 + 0.6 * j) * 0.17;
        vec2 lean = normalize(base + 1e-3) * (0.55 + 0.5 * j.x) + (j - 0.5) * 0.6;
        vec3 A = vec3(base.x, vBead.x, base.y);
        vec3 Bh = A + vec3(lean.x * hl * 0.8, hl, lean.y * hl * 0.8);
        // Closest approach of the ray (from P2 along T2) and the hair's segment.
        vec3 ba = Bh - A, oa = P2 - A;
        float baba = dot(ba, ba), bard = dot(ba, T2), baoa = dot(ba, oa), rdoa = dot(T2, oa);
        float sh = clamp((baoa - bard * rdoa) / max(baba - bard * bard, 1e-6), 0.0, 1.0);
        float th = max(bard * sh - rdoa, 0.0);
        float dd = length(oa + T2 * th - ba * sh);
        float rr = 0.009 * (1.0 - 0.55 * sh);
        // A glass fibre seen through water: a soft, pale, translucent rod (no hard edges).
        float soft = rr * 0.8 + lp;
        float core = 1.0 - smoothstep(rr - soft, rr + soft, dd);
        hm = max(hm, core * smoothstep(0.2, 0.7, rr / lp) * (0.4 + 0.6 * sh));
      }
      c = mix(c, skyColor(vec3(0.0, 1.0, 0.0)) * 1.05 + uSun * 0.1, hm * 0.1 * m);
    }
#endif
    return c;
  }

  void main() {
    vec3 ro = cameraPosition;
    vec3 rd = normalize(vWorld - ro);
#ifdef MERGE
    vec3 ob = ro - vC;
    float bb = dot(ob, rd);
    float hb = bb * bb - (dot(ob, ob) - vR * vR);
    if (hb <= 0.0) discard;
    float t = max(-bb - sqrt(hb), 0.0), tEnd = -bb + sqrt(hb);
    float dmin = 1e9, tmin = t;
    bool hit = false;
    for (int i = 0; i < 64; i++) {
      float sd = sdM(ro + rd * t);
      float ang = sd / max(t, 0.01);
      if (ang < dmin) { dmin = ang; tmin = t; }
      if (sd < 0.0004 * t) { hit = true; break; }
      t += max(sd * 0.9, 0.0005 * t);
      if (t > tEnd) break;
    }
    if (!hit) t = tmin;
    float alpha = hit ? 1.0 : clamp(0.5 - dmin / uPxAngle, 0.0, 1.0);
    if (alpha <= 0.0) discard;
    vec3 oc = ro - BC;
    float dc = length(oc - rd * dot(oc, rd));
    float pw = max(t, 0.01) * uPxAngle;
    vec3 P = ro + rd * t;
    vec3 N1 = nM(P);
#else
    vec3 oc = ro - vC;
    float b = dot(oc, rd);
    float c = dot(oc, oc) - vR * vR;
    float h = b * b - c;
    float dc = sqrt(max(dot(oc, oc) - b * b, 0.0));
    float t = -b - sqrt(max(h, 0.0));
    float pw = max(t, 0.01) * uPxAngle; // mm per pixel at the surface
    float alpha = clamp((vR - dc) / pw + 0.5, 0.0, 1.0);
    if (alpha <= 0.0) discard;
    t = max(t, 0.0);
    vec3 P = ro + rd * t;
    vec3 N1 = normalize(P - vC);
#endif
    float cosi = clamp(dot(-rd, N1), 0.0, 1.0);
    float rim = clamp(1.0 - cosi, 1e-4, 1.0);

    vec3 T1 = refract(rd, N1, 1.0 / 1.333);
    float tear = 1.0 - step(0.5, vBead.y);
    float lum = 0.0;
#ifndef FAR_BEAD
    if (tear > 0.5 && uSchlieren > 0.0) {
      // The salt layers bend the light a little (salt water's index is higher): a smooth warp of
      // everything seen through the bead, and a soft +-2% in brightness where they are steepest.
      vec3 qm = (P + T1 * BR - BC) / BR;
      const float e = 0.09;
      float s0 = salt(qm, uTime);
      vec3 g = (vec3(salt(qm + vec3(e, 0, 0), uTime), salt(qm + vec3(0, e, 0), uTime), salt(qm + vec3(0, 0, e), uTime)) - s0) / e;
      T1 = normalize(T1 + uSchlieren * g * 0.05);
      lum = uSchlieren * 0.04 * (smoothstep(0.2, 1.6, length(g)) - 0.5);
    }
#endif
#ifdef MERGE
    // Out through the far side of the same surface.
    float L = 0.03;
    for (int i = 0; i < 40; i++) {
      float sd = -sdM(P + T1 * L);
      if (sd < 0.002) break;
      L += max(sd * 0.9, 0.01);
    }
    vec3 P2 = P + T1 * L;
    vec3 N2 = nM(P2);
#else
    float L = -2.0 * dot(T1, N1) * vR;
    vec3 P2 = P + T1 * L;
    vec3 N2 = normalize(P2 - vC);
#endif
    vec3 col = vec3(0.0);
    // Three indices for a faint prism dispersion on sky/horizon highlights (avoids 3 extra full envColor inlines).
    vec3 T2g = refract(T1, -N2, 1.333);
    bool tir = dot(T2g, T2g) < 1e-4;
    if (tir) T2g = reflect(T1, -N2);
    vec3 thru = behind(P2, T2g, pw);
    float toBlade = step(0.02, -T2g.y) * (1.0 - step(1.5, vBead.y));
    if (!tir && toBlade < 0.5) {
      vec3 T2r = refract(T1, -N2, 1.331), T2b = refract(T1, -N2, 1.336);
      if (dot(T2r, T2r) > 1e-4 && dot(T2b, T2b) > 1e-4) {
        vec3 e0 = skyColor(T2g);
        vec3 dr = skyColor(T2r) - e0;
        vec3 db = skyColor(T2b) - e0;
        thru += vec3(dr.r, 0.0, db.b);
      }
    }
#ifndef FAR_BEAD
    // A mote drifting in the tear bead, off to one side: a speck of pollen-dust lit from the glow,
    // translucent, brighter on its glow side.
    if (tear > 0.5 && uDust > 0.0) {
      vec3 sp = BC + BR * vec3(-0.48 + 0.08 * sin(uTime * 0.11 + 1.0), 0.18 + 0.06 * sin(uTime * 0.07), 0.12 + 0.1 * cos(uTime * 0.09));
      vec3 w = sp - P;
      float tt = clamp(dot(w, T1), 0.0, L);
      vec3 off = P + T1 * tt - sp;
      float dd = length(off);
      const float mr = 0.045;
      float body = 1.0 - smoothstep(mr * 0.75, mr * 1.05, dd);
      float lit = 0.6 + 0.4 * dot(normalize(off + 1e-6), glowL());
      vec3 mote = (skyLight(vec3(0.0, 1.0, 0.0)) * 0.9 + uLightGlow * 1.6) * vec3(1.0, 0.94, 0.84) * lit;
      thru = mix(thru, mote, body * 0.6 * uDust);
    }
#endif
    thru *= (1.0 + lum) * mix(vec3(1.0), uWaterTint, clamp(L / (2.0 * BR), 0.0, 1.0));
    // Crystal-clear liquid internal refraction depth near the meniscus (zero chalky grey collar).
    float rr = dc / BR;
    float tirRing = smoothstep(0.76, 0.90, rr) * (1.0 - smoothstep(0.92, 0.985, rr));
    thru *= mix(vec3(1.0), vec3(0.68, 0.92, 0.87), 0.18 * (1.0 - 0.75 * uYard) * tirRing);
    // Razor-thin luminous crystal pearl sheen at the extreme hydrophobic air-cushion margin.
    vec2 gxz = normalize(uGlowDir.xz);
    float away = max(dot(normalize(N1.xz + 1e-5), -gxz) * 0.5 + 0.5, 1e-4);
    float qs = smoothstep(0.91, 0.975, rr) * (1.0 - smoothstep(0.988, 1.0, rr)) * (vBead.y < 1.5 ? 1.0 : 0.6) * pow(away, 1.8);
    vec3 silver = mix(skyColor(normalize(vec3(-N1.x * 0.6, 1.0, -N1.z * 0.6))), vec3(0.94, 0.995, 0.98), 0.62) * 1.12 + uSun * 0.18;
    thru = mix(thru, silver, qs * 0.34);
    // Focused liquid-gold dawn caustic crescent gathered inside the bead opposite the glow.
    float cres = smoothstep(0.50, 0.79, rr) * (1.0 - smoothstep(0.83, 0.94, rr)) * pow(away, 6.2);
    thru += uLightGlow * vec3(1.22, 1.00, 0.74) * cres * 1.55 * (vBead.y < 1.5 ? 1.0 : 0.7) * uExpo;
    // Fresnel reflection: lift hub grazing reflection out of dull lavender shadow into crisp crystal sky.
    float F0 = mix(0.022, mix(0.11, 0.22, uSkin), uMirror * tear) * (1.0 + 0.18 * vBead.z);
    float F = F0 + (1.0 - F0) * pow(rim, 5.0);
    vec3 Rr = reflect(rd, N1);
    vec3 refl = envColor(P - uB, Rr);
    float hubCrystal = (1.0 - uYard) * (1.0 - uMirror);
    refl = mix(refl, max(refl, uHorizon * 0.92 * uExpo) * vec3(0.95, 1.02, 1.01), hubCrystal * 0.62);
    float hs = max(dot(Rr, uGlowDir), 0.0);
    vec3 W = normalize(uGlowDir + vec3(0.0, 0.42, 0.0));
    float hw = max(dot(Rr, W), 0.0);
    float graze = smoothstep(0.03, 0.18, cosi);
    refl += uSun * (pow(hs, 70.0) * 9.0 + pow(hs, 700.0) * 30.0) * graze;
    float fEff = mix(min(F, 0.54), F, max(uMirror, uYard));
    col = mix(thru, refl, fEff);
    col += uSun * (smoothstep(0.9965, 0.9985, hw) * 2.6 + pow(hw, 260.0) * 0.5) * uExpo * graze;
    // Delicate crystal-aqua meniscus glint (and brighter rim at a ting).
    col += vec3(0.86, 0.98, 0.97) * pow(rim, 4.0) * (0.04 + 0.34 * min(vBead.z, 1.0)) * uExpo;
    // A falling drop (rim boost above 1) catches the glow in one hard point: at a distance it is
    // that bright point, dropping out of the dark. Its body is lit pearl, not the dark it falls
    // through: it holds the brightest of the sky behind the eye.
    if (vBead.z > 1.2) {
      col = mix(col, col * 0.55 + skyColor(normalize(vec3(-rd.x, 0.6, -rd.z))) * 0.75 * uExpo, 0.55 * (vBead.z - 1.0));
      // Backlit: the edge glows instead of mirroring the dark above it.
      col += skyColor(vec3(0.0, 1.0, 0.0)) * pow(1.0 - cosi, 2.0) * 0.9 * (vBead.z - 1.0) * uExpo;
      float sp = max(dot(N1, normalize(-rd + glowL())), 0.0);
      col += vec3(1.0, 0.92, 0.82) * (pow(sp, 160.0) * 10.0 + pow(sp, 50.0) * 4.0 + pow(sp, 12.0) * 0.6) * (vBead.z - 1.0) * uExpo;
    }
    float dist = length(P - cameraPosition);
    col = mix(col, uHaze, 1.0 - exp(-dist * uHazeK));
    vec4 clip = projectionMatrix * viewMatrix * vec4(P, 1.0);
    gl_FragDepth = clamp(0.5 + 0.5 * clip.z / clip.w, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

// ------------------------------------------------------------------------- brass, skin, glass
const meshVertex = /* glsl */ `
  varying vec3 vWorld, vN, vObj;
  varying vec2 vUv;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vObj = position;
    vUv = uv;
    vN = normalize(transpose(inverse(mat3(modelMatrix))) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

// Worn brass mirroring the same dawn sky. tMap: r = engraved letters, g = scratches and wear.
// Brushed radial lathe micro-grooves catch anisotropic light while antique-bronze patina settles
// deeply into the engraved letters, the seat of the glass, and the underside.
const brassFragment = /* glsl */ `
  ${NOISE}
  ${SKY}
  ${CHILD}
  uniform sampler2D tMap;
  uniform float uUseMap, uRough, uGlint, uGlintAng;
  uniform vec3 uBrass, uPatina, uGlintCol;
  varying vec3 vWorld, vN, vObj;
  varying vec2 vUv;
  void main() {
    vec3 N = normalize(vN);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorld);
    vec4 m = uUseMap > 0.5 ? texture2D(tMap, vUv) : vec4(0.0, 0.35, 0.0, 0.0);
    float letters = m.r;
    float scratch = m.g;
    // Where it is recessed: the glass's seat (the inner wall), the underside, the engraving.
    float rad = uUseMap > 0.5 ? length(vObj.xy) : length(vObj.xz);
    float latheAng = uUseMap > 0.5 ? atan(vObj.y, vObj.x) : atan(vObj.z, vObj.x);
    float ht = uUseMap > 0.5 ? 1.7 : vObj.y;
    float recess = (1.0 - smoothstep(15.25, 15.95, rad)) * 0.90 + (1.0 - smoothstep(-2.4, 0.25, ht)) * 0.62;
    float mottle = vn2(vObj.xz * 0.55 + vObj.y * 0.3) * 0.6 + vn2(vObj.xz * 2.1) * 0.4;
    float patina = clamp(letters * 1.18 + recess * 0.78 + (mottle - 0.52) * 0.50 - scratch * 0.68, 0.0, 1.0);

    // Brushed radial lathe micro-grooves + fine hand-wear micro-scratches perturbing surface normal
    float groovePhase = rad * 56.0 + vn2(vec2(rad * 7.5, latheAng * 2.5)) * 2.2;
    float fineLathe = sin(groovePhase) * 0.65 + sin(rad * 135.0 + mottle * 3.0) * 0.35;
    vec3 upRef = abs(N.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 circT = normalize(cross(upRef, N));
    vec3 radT = cross(N, circT);
    vec3 Nb = normalize(N + radT * (0.044 * cos(groovePhase) * (1.0 - patina * 0.55)) + circT * (0.018 * (mottle - 0.5)));

    float rough = clamp(uRough + 0.46 * patina - 0.18 * scratch + 0.05 * (0.5 - 0.5 * fineLathe), 0.06, 1.0);
    vec3 R = reflect(-V, Nb);
    float nv = clamp(dot(Nb, V), 0.0, 1.0);
    // Warm antique bronze transition band where patina meets hand-rubbed brass
    vec3 brassTint = mix(uBrass, uBrass * vec3(0.92, 0.74, 0.52), smoothstep(0.15, 0.65, patina) * 0.45);
    vec3 F = mix(brassTint, vec3(1.0), pow(1.0 - nv, 5.0));
    // Polished: a sharp mirror of the sky; rough: the sky's light spread out across lathe grooves.
    vec3 spec = mix(min(skyColor(R), vec3(6.0)) * uExpo * 1.28, skyLight(Nb) * 0.92, rough);
    // The glow's crisp highlight caught along turned micro-grooves on polished edges.
    float g = max(dot(R, glowL()), 0.0);
    spec += uSun * (pow(g, 280.0) * 5.8 + pow(g, 36.0) * 0.52) * (1.0 - rough) * (0.88 + 0.18 * fineLathe) * uExpo;
    vec3 col = spec * F;
    // Deep antique-bronze patina in recesses & engraving: dark olive-umber, matte.
    vec3 dark = uPatina * (skyLight(Nb) * 0.70 + 0.04);
    col = mix(col, dark, patina * 0.84);
    // The engraving glints as the glass settles: a sweep of light along the letters' edges.
    float ang = atan(vUv.y - 0.5, vUv.x - 0.5);
    float sweep = exp(-pow((mod(ang - uGlintAng + PI, TAU) - PI) / 0.22, 2.0));
    col += uGlintCol * letters * (1.0 - letters * 0.5) * sweep * uGlint;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// A child's fingers: warm skin with fine pores & dermal ridges, deeper knuckle & inter-finger AO,
// hemoglobin subsurface warmth, matte woven-cotton bandage bump, and subtle translucent keratin nails.
const skinVertex = /* glsl */ `
  uniform mat4 uLoupeInv;
  varying vec3 vWorld, vN, vObj, vL;
  varying vec2 vUv;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vObj = position;
    vL = (uLoupeInv * wp).xyz;
    vUv = uv;
    vN = normalize(transpose(inverse(mat3(modelMatrix))) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const skinFragment = /* glsl */ `
  ${NOISE}
  ${SKY}
  uniform vec3 uSkin, uGlowSkin, uInkCol;
  uniform vec4 uInk;
  uniform vec4 uJoints[4];
  uniform vec3 uJointAx[4];
  uniform float uKind; // 0 skin, 1 nail, 2 plaster
  uniform float uThick; // the finger's radius (mm), for the light through it
  varying vec3 vWorld, vN, vObj, vL;
  varying vec2 vUv;
  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 upRef = abs(N.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(upRef, N));
    vec3 B = cross(N, T);

    vec3 alb = uSkin;
    float poreMicro = 0.5;
    if (uKind < 0.5) {
      // Fine dermal micro-grain & subtle curved dermal-ridge micro-normal bump
      vec2 pCoord = vL.xz * 9.2 + vec2(vL.y * 4.8, -vL.y * 4.1);
      float p0 = vn2(pCoord);
      float px = vn2(pCoord + vec2(0.32, 0.0)) - p0;
      float py = vn2(pCoord + vec2(0.0, 0.32)) - p0;
      float ridgePhase = dot(vL.xz, vec2(16.0, 10.4)) + vn2(vL.xz * 2.6 + vL.y * 0.6) * 3.5;
      float ridgeSlope = cos(ridgePhase);
      N = normalize(N + T * (0.036 * px + 0.018 * ridgeSlope) + B * (0.036 * py + 0.014 * sin(ridgePhase)));
      poreMicro = p0;

      alb *= 0.96 + 0.055 * vn2(vL.xz * 0.85 + vL.y * 0.45) - 0.022 * (1.0 - p0);
      // Deeper knuckle creases & joint AO folds across the back of each joint
      float knuckleAO = 0.0;
      for (int i = 0; i < 4; i++) {
        vec3 d = vL - uJoints[i].xyz;
        float along = dot(d, uJointAx[i]);
        float near = exp(-dot(d, d) / (uJoints[i].w * uJoints[i].w * 2.0));
        float folds = 0.5 + 0.5 * cos(along * 5.6);
        knuckleAO = max(knuckleAO, near * folds * exp(-along * along / 2.8));
      }
      // Inter-finger & underside crevice AO where the middle finger curls beneath index & brass rim
      float cleftAO = smoothstep(6.5, -8.5, vL.y) * smoothstep(0.60, -0.30, N.y) * 0.36;
      // Soft contact AO along the index-middle finger cleft and right beneath the brass rim touch
      float rimTouch = smoothstep(21.5, 16.2, length(vL.xz)) * smoothstep(6.2, 2.2, vL.y) * 0.16;
      // Subtle contact shadow right at the edges of the conformal bandage around the index DIP knuckle
      vec3 dBand = vL - uJoints[1].xyz;
      float bandAlong = abs(dot(dBand, uJointAx[1]) + 0.95);
      float bandEdgeAO = exp(-dot(dBand, dBand) / 68.0) * smoothstep(2.9, 3.85, bandAlong) * (1.0 - smoothstep(4.0, 5.2, bandAlong)) * 0.18;
      alb *= 1.0 - 0.20 * knuckleAO - cleftAO - rimTouch - bandEdgeAO;

      // Optional fountain-pen smudge (disabled when uInk.w <= 0.01 so dawn skin stays pure warm).
      if (uInk.w > 0.01) {
        vec3 dI = vL - uInk.xyz;
        dI.z *= 0.35;
        float ragged = vn2(vL.xz * 1.1 + 3.0) * 0.6 + vn2(vL.xz * 3.3) * 0.4;
        float ink = (1.0 - smoothstep(uInk.w * 0.25, uInk.w, length(dI) + (ragged - 0.5) * uInk.w * 0.9)) * (0.45 + 0.55 * ragged);
        alb = mix(alb, uInkCol, ink * 0.44);
      }
      // Warm, subtle hemoglobin flush at the knuckles and fingertips.
      float flush = 0.0;
      for (int i = 0; i < 4; i++) flush = max(flush, exp(-dot(vL - uJoints[i].xyz, vL - uJoints[i].xyz) / 34.0));
      alb *= mix(vec3(1.0), vec3(1.03, 0.89, 0.85), flush * 0.54);
    } else if (uKind > 1.5) {
      // Conformal woven-cotton adhesive bandage with integrated dorsal cushion pad (no floating sphere).
      // vUv.x = 0.5 lies centered on the dorsal knuckle; vUv.y runs 0..1 across strip width.
      vec2 pd = vec2((vUv.x - 0.5) / 0.135, (vUv.y - 0.5) / 0.29);
      float padDist = length(max(abs(pd) - vec2(0.55, 0.45), 0.0));
      float inPad = 1.0 - smoothstep(0.10, 0.36, padDist);
      float padSeam = smoothstep(0.06, 0.22, padDist) * (1.0 - smoothstep(0.24, 0.46, padDist));
      float edgeLip = smoothstep(0.0, 0.11, vUv.y) * smoothstep(0.0, 0.11, 1.0 - vUv.y);

      float warp = sin(vUv.x * 320.0);
      float weft = sin(vUv.y * 116.0);
      float weave = warp * weft;
      float cloth = vn2(vUv * vec2(96.0, 42.0));
      float weaveAmp = mix(1.0, 0.68, inPad);
      N = normalize(N + T * (0.085 * weaveAmp * cos(vUv.x * 320.0) * weft) + B * (0.080 * weaveAmp * warp * cos(vUv.y * 116.0) + 0.04 * (cloth - 0.5)));

      // Fine breathable micro-perforations on the adhesive wings only (clear of pad & beveled lip).
      vec2 hc = fract(vUv * vec2(26.0, 7.0)) - 0.5;
      float hDist = length(hc);
      float holeMask = (1.0 - inPad) * smoothstep(0.09, 0.18, vUv.y) * smoothstep(0.09, 0.18, 1.0 - vUv.y);
      float holes = smoothstep(0.27, 0.14, hDist) * holeMask;
      float holeRim = smoothstep(0.34, 0.22, hDist) * (1.0 - smoothstep(0.27, 0.14, hDist)) * holeMask;

      alb = mix(alb, alb * vec3(1.12, 1.10, 1.07), inPad * 0.62);
      alb *= (0.87 + 0.13 * edgeLip) * (1.0 - 0.075 * padSeam - 0.15 * holes - 0.04 * holeRim - 0.04 * cloth + 0.025 * weave);
    } else {
      // Subtle longitudinal keratin micro-ridges along curved anatomical nail plate (vUv.x across, vUv.y proximal->distal)
      float nx = vUv.x * 2.0 - 1.0;
      float kRidge = cos(nx * 28.0);
      N = normalize(N + T * (0.018 * kRidge));
    }

    float nv = clamp(dot(N, V), 0.0, 1.0);
    float skinRim = clamp(1.0 - nv, 1e-4, 1.0);
    vec3 L = glowL();
    float nl = dot(N, L);
    vec3 E = skyLight(N);
    vec3 col = alb * E;
    if (uKind < 1.5) {
      // Calibrated dawn macro skin subsurface scatter: warm red-amber glow without blowing out peach highlights.
      float wrapShadow = 1.0 - clamp(nl * 0.5 + 0.5, 0.0, 1.0);
      col += alb * vec3(0.14, 0.044, 0.024) * wrapShadow * uExpo;
      float chord = 2.0 * uThick * max(-nl, 0.0) + 0.42;
      vec3 trans = exp(-chord / vec3(2.9, 0.98, 0.48));
      float far = smoothstep(0.08, -0.25, nl);
      col += uGlowSkin * trans * far * (0.38 + 0.62 * pow(skinRim, 1.6)) * 1.55 * uExpo;
      // Thin silhouette rim SSS (gentle warm crimson-amber, calibrated for dawn macro exposure)
      float edgeT = pow(skinRim, 2.3);
      col += uGlowSkin * vec3(1.0, 0.36, 0.17) * edgeT * (0.30 + 0.70 * smoothstep(0.35, -0.3, nl)) * 0.52 * uExpo;
      col += uLightGlow * vec3(1.0, 0.92, 0.84) * pow(skinRim, 3.2) * smoothstep(-0.1, 0.45, nl) * 0.18 * uExpo;
      // Delicate pore-broken skin micro-satin sheen (zero plastic gloss)
      if (uKind < 0.5) {
        float skinSpec = pow(max(dot(N, normalize(L + V)), 0.0), 20.0) * (0.55 + 0.45 * poreMicro);
        col += uLightGlow * skinSpec * 0.042 * uExpo;
      }
    } else {
      // Ultra-matte woven cotton bandage rim (no cylinder glare)
      col += uLightGlow * pow(skinRim, 3.8) * 0.02 * uExpo;
    }
    if (uKind > 0.5 && uKind < 1.5) {
      // Natural translucent short child's fingernail tucked gently under cuticle & lateral nail folds
      float nx = vUv.x * 2.0 - 1.0;
      float nz = vUv.y * 2.0 - 1.0;
      float lunula = 1.0 - smoothstep(-0.78, -0.44, nz - 0.38 * nx * nx);
      float freeEdge = smoothstep(0.76, 0.96, nz);
      float cuticleAO = smoothstep(-0.62, -1.0, nz);
      float sideAO = smoothstep(0.68, 1.0, abs(nx));
      // Warm rosy nail-bed translucency across the center, delicate pale lunula & thin free rim
      col *= mix(vec3(1.02, 0.92, 0.90), vec3(1.0), freeEdge * 0.8 + lunula * 0.5);
      col = mix(col, E * vec3(0.84, 0.76, 0.72), lunula * 0.15);
      col = mix(col, E * vec3(0.86, 0.81, 0.77), freeEdge * 0.18);
      col *= 1.0 - 0.22 * cuticleAO - 0.16 * sideAO;
      float gl = pow(max(dot(reflect(-V, N), glowL()), 0.0), 32.0);
      col += min(skyColor(reflect(-V, N)), vec3(1.15)) * (0.022 + 0.035 * pow(skinRim, 3.0)) + uLightGlow * gl * 0.18;
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

// The glass: the mid layer seen through it, magnified by M about its axis (inverted when M < 0),
// reading cleanly from the fixed portalTarget sub-viewport, with subtle optical lens bloom,
// warm bezel-seat edge reflection, and whisper-fine backlit micro-dust specks.
const glassFragment = /* glsl */ `
  ${NOISE}
  ${SKY}
  uniform sampler2D tPortal, tPortalBlur;
  uniform float uBlurMix, uM, uDiscR, uBarrel, uFringe, uVignette;
  uniform vec2 uC, uRectC, uRectS;
  uniform vec2 uPortalUvScale, uPortalUvMin, uPortalUvMax;
  uniform vec2 uPortalBlurUvScale, uPortalBlurUvMin, uPortalBlurUvMax;
  varying vec3 vWorld, vN, vObj;
  varying vec2 vUv;
  vec3 look(vec2 st) {
    vec2 s = clamp(st, vec2(0.0), vec2(1.0));
    vec2 uvS = clamp(s * uPortalUvScale, uPortalUvMin, uPortalUvMax);
    vec2 uvB = clamp(s * uPortalBlurUvScale, uPortalBlurUvMin, uPortalBlurUvMax);
    return mix(texture2D(tPortal, uvS).rgb, texture2D(tPortalBlur, uvB).rgb, uBlurMix);
  }
  void main() {
    vec2 rel = gl_FragCoord.xy - uC;
    float r = length(rel) / uDiscR;
    vec2 relB = rel * (1.0 + uBarrel * r * r);
    // The target already holds the magnified window (the part of the disc that is on screen), so
    // only the sign of M matters here.
    float sg = sign(uM);
    vec2 st = 0.5 + sg * (relB - uRectC) / uRectS;
    float fr = uFringe * smoothstep(0.45, 1.0, r);
    vec2 stR = 0.5 + sg * (relB * (1.0 + fr) - uRectC) / uRectS;
    vec2 stB = 0.5 + sg * (relB * (1.0 - fr) - uRectC) / uRectS;
    vec3 col;
    col.r = look(stR).r;
    col.g = look(st).g;
    col.b = look(stB).b;
    col *= 1.0 - uVignette * smoothstep(0.6, 1.0, r);
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vWorld);
    float rim = clamp(1.0 - abs(dot(N, V)), 1e-4, 1.0);
    // Subtle optical lens bloom & warm internal brass-seat ring reflection
    float rimEdge = smoothstep(0.84, 0.99, r);
    col += uGlow * (0.016 * (1.0 - 0.45 * r) + 0.055 * rimEdge * vec3(1.05, 0.88, 0.62)) * uExpo;
    // Sparse backlit optical micro-dust specks on the outdoor glass surface
    float dustField = vn2(vUv * 44.0 + vec2(1.7, 3.1)) * vn2(vUv * 79.0 - vec2(2.3, 4.7));
    float dust = smoothstep(0.76, 0.92, dustField) * (0.35 + 0.65 * smoothstep(0.2, 0.92, r));
    col += (uSun * 0.14 + uHorizon * 0.10) * dust * uExpo;
    col += skyColor(reflect(-V, N)) * (0.028 + 0.42 * pow(rim, 5.0)) * uExpo;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// Simple lit matter for the far layer (soil, the pot's rim).
// The silver hairs that hold the tear bead up, as single glassy cones (The First Morning's close
// low views, where the shells' velvet cannot resolve them): a pale fibre that shows mostly the sky
// along its edges, warm on the side the glow reaches.
const hairConeVertex = /* glsl */ `
  varying vec3 vWorld, vN;
  varying float vH;
  void main() {
    mat4 m = modelMatrix * instanceMatrix;
    vec4 wp = m * vec4(position, 1.0);
    vWorld = wp.xyz;
    vN = normalize(transpose(inverse(mat3(m))) * normal);
    vH = uv.y;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const hairConeFragment = /* glsl */ `
  ${SKY}
  uniform vec3 uHair, uHairBase;
  varying vec3 vWorld, vN;
  varying float vH;
  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vWorld);
    if (dot(N, V) < 0.0) N = -N;
    float nv = clamp(dot(N, V), 0.0, 1.0);
    float edge = pow(clamp(1.0 - nv, 1e-4, 1.0), 1.85);
    vec3 shaftAlb = mix(uHairBase, uHair, smoothstep(0.0, 0.28, vH));
    vec3 col = shaftAlb * skyLight(N) * 0.54;
    col += min(skyColor(reflect(-V, N)), vec3(1.25)) * (0.16 + 0.72 * edge) * uExpo * 0.72;
    col += uLightGlow * vec3(1.0, 0.92, 0.78) * pow(max(dot(N, glowL()), 1e-4), 2.8) * 0.42 * uExpo;
    // Silky translucent glass trichome: epidermal root grounds cleanly, delicate silver edges soften at tip.
    float tipFade = 1.0 - smoothstep(0.62, 1.0, vH) * 0.68;
    float baseSoft = smoothstep(0.0, 0.08, vH);
    float a = (0.14 + 0.50 * edge) * tipFade * (0.45 + 0.55 * baseSoft);
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.78));
  }
`;

const litFragment = /* glsl */ `
  ${NOISE}
  ${SKY}
  uniform vec3 uColor, uColor2, uHaze;
  uniform float uNoise, uHazeK;
  varying vec3 vWorld, vN, vObj;
  varying vec2 vUv;
  void main() {
    vec3 N = normalize(vN);
    vec3 alb = mix(uColor, uColor2, vn2(vWorld.xz * uNoise) * 0.7 + vn2(vWorld.xz * uNoise * 4.0) * 0.3);
    vec3 col = alb * skyLight(N);
    col = mix(col, uHaze, 1.0 - exp(-length(vWorld - cameraPosition) * uHazeK));
    gl_FragColor = vec4(col, 1.0);
  }
`;

// The yard seen from the eye (The First Morning's far layer): the same ray-traced yard the beads
// refract, and the child sitting in it. Where the child is in the eye's field, the far layer shows
// them too, as a soft dark shape in the window's glow; the drop resolves that shape, sharp and
// upside down, into a child (real optics: the drop and the eye look the same way).
const yardFragment = /* glsl */ `
  ${NOISE}
  ${SKY}
  ${CHILD}
  varying vec3 vWorld, vN, vObj;
  varying vec2 vUv;
  void main() {
    vec3 d = normalize(vWorld - cameraPosition);
    vec3 ro = cameraPosition - uB;
    vec3 c = yardColor(ro, d, skyColor(d));
    if (uSit > 0.0) c = sitFigure(ro, d, c);
    gl_FragColor = vec4(c, 1.0);
  }
`;

// The backdrop of the mid layer: the far layer, already blurred, looked up through the main camera.
const backdropFragment = /* glsl */ `
  uniform sampler2D tFar;
  uniform mat4 uMainVP;
  uniform float uShade;
  uniform vec3 uShadeCol;
  uniform vec2 uFarUvScale, uFarUvMin, uFarUvMax;
  varying vec3 vWorld, vN, vObj;
  varying vec2 vUv;
  void main() {
    vec4 c = uMainVP * vec4(vWorld, 1.0);
    vec2 uv = clamp(c.xy / c.w * 0.5 + 0.5, 0.001, 0.999);
    vec2 fuv = clamp(uv * uFarUvScale, uFarUvMin, uFarUvMax);
    vec3 col = texture2D(tFar, fuv).rgb;
    // The child leaning in over the leaf (The First Morning, shot 2), too close and too far out of
    // focus to be anything but shadow: their body hides the yard and the lit door from the top of
    // the frame down. It lies behind the tear, the beads and the leaf, which stay lit in front of it.
    if (uShade > 0.0) {
      float s = smoothstep(0.28, 1.02, uv.y + 0.07 * sin(uv.x * 3.1 + 0.4)) * uShade;
      col = mix(col, uShadeCol, s);
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ------------------------------------------------------------------------------- blur helper
// A Gaussian blur of any size: the source is halved until the kernel fits in a few texels, then
// blurred in two passes into pre-allocated fixed targets using dynamic sub-viewports (zero FBO
// reallocations mid-dive). Premultiplied alpha blurs correctly.
const blurVertex = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const downFragment = /* glsl */ `
  uniform sampler2D tSrc;
  uniform vec2 uTexel, uUvScale, uUvMin, uUvMax;
  varying vec2 vUv;
  void main() {
    vec2 uv = vUv * uUvScale;
    vec4 a = texture2D(tSrc, clamp(uv + uTexel * vec2(-0.5, -0.5), uUvMin, uUvMax))
           + texture2D(tSrc, clamp(uv + uTexel * vec2(0.5, -0.5), uUvMin, uUvMax));
    vec4 b = texture2D(tSrc, clamp(uv + uTexel * vec2(-0.5, 0.5), uUvMin, uUvMax))
           + texture2D(tSrc, clamp(uv + uTexel * vec2(0.5, 0.5), uUvMin, uUvMax));
    gl_FragColor = (a + b) * 0.25;
  }
`;
const gaussFragment = /* glsl */ `
  uniform sampler2D tSrc;
  uniform vec2 uStep, uUvScale, uUvMin, uUvMax;
  uniform float uSigma;
  varying vec2 vUv;
  void main() {
    vec2 uv = vUv * uUvScale;
    vec4 acc = vec4(0.0); float wsum = 0.0;
    for (int i = -7; i <= 7; i++) {
      float x = float(i);
      float w = exp(-0.5 * x * x / (uSigma * uSigma));
      acc += texture2D(tSrc, clamp(uv + uStep * x, uUvMin, uUvMax)) * w;
      wsum += w;
    }
    gl_FragColor = acc / wsum;
  }
`;

class Blur {
  constructor() {
    this.targets = [];
    this.uvScale = new THREE.Vector2(1, 1);
    this.uvMin = new THREE.Vector2(0, 0);
    this.uvMax = new THREE.Vector2(1, 1);
    this.down = new THREE.ShaderMaterial({
      uniforms: {
        tSrc: { value: null },
        uTexel: { value: new THREE.Vector2() },
        uUvScale: { value: new THREE.Vector2(1, 1) },
        uUvMin: { value: new THREE.Vector2(0, 0) },
        uUvMax: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: blurVertex,
      fragmentShader: downFragment,
      depthTest: false,
      depthWrite: false,
    });
    this.gauss = new THREE.ShaderMaterial({
      uniforms: {
        tSrc: { value: null },
        uStep: { value: new THREE.Vector2() },
        uSigma: { value: 1 },
        uUvScale: { value: new THREE.Vector2(1, 1) },
        uUvMin: { value: new THREE.Vector2(0, 0) },
        uUvMax: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: blurVertex,
      fragmentShader: gaussFragment,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.down);
  }

  // Pre-allocates pyramid targets [0..4] and ping-pong targets [10, 11] once per setSize().
  preallocate(maxW, maxH) {
    let cw = Math.max(1, Math.floor(maxW));
    let ch = Math.max(1, Math.floor(maxH));
    const ensureExact = (i, w, h) => {
      let t = this.targets[i];
      if (!t) t = this.targets[i] = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
      else if (t.width !== w || t.height !== h) t.setSize(w, h);
    };
    ensureExact(10, cw, ch);
    ensureExact(11, cw, ch);
    for (let k = 0; k < 5; k++) {
      cw = Math.max(1, Math.ceil(cw / 2));
      ch = Math.max(1, Math.ceil(ch / 2));
      ensureExact(k, cw, ch);
    }
  }

  target(i, w, h) {
    let t = this.targets[i];
    if (!t) t = this.targets[i] = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    else if (t.width < w || t.height < h) t.setSize(Math.max(t.width, w), Math.max(t.height, h));
    return t;
  }

  // Returns the texture of `src` (active sub-rect w x h inside srcFullW x srcFullH) blurred by `sigma` pixels.
  run(renderer, src, w, h, sigma, srcFullW = w, srcFullH = h) {
    if (!(sigma > 0.35)) {
      this.uvScale.set(w / srcFullW, h / srcFullH);
      this.uvMin.set(0.5 / srcFullW, 0.5 / srcFullH);
      this.uvMax.set(Math.max(0.5, w - 0.5) / srcFullW, Math.max(0.5, h - 0.5) / srcFullH);
      return src;
    }
    let tex = src, cw = w, ch = h, fw = srcFullW, fh = srcFullH, scale = 1, k = 0;
    while (sigma * scale > 2.2 && scale > 1 / 32) {
      const nw = Math.max(1, Math.ceil(cw / 2)), nh = Math.max(1, Math.ceil(ch / 2));
      const t = this.target(k++, nw, nh);
      t.viewport.set(0, 0, nw, nh);
      t.scissor.set(0, 0, nw, nh);
      t.scissorTest = true;
      const du = this.down.uniforms;
      du.tSrc.value = tex;
      du.uTexel.value.set(1 / fw, 1 / fh);
      du.uUvScale.value.set(cw / fw, ch / fh);
      du.uUvMin.value.set(0.5 / fw, 0.5 / fh);
      du.uUvMax.value.set(Math.max(0.5, cw - 0.5) / fw, Math.max(0.5, ch - 0.5) / fh);
      this.quad.material = this.down;
      renderer.setRenderTarget(t);
      this.quad.render(renderer);
      tex = t.texture;
      cw = nw;
      ch = nh;
      fw = t.width;
      fh = t.height;
      scale /= 2;
    }
    const s = Math.max(sigma * scale, 0.3);
    const a = this.target(10, cw, ch), b = this.target(11, cw, ch);
    a.viewport.set(0, 0, cw, ch);
    a.scissor.set(0, 0, cw, ch);
    a.scissorTest = true;
    b.viewport.set(0, 0, cw, ch);
    b.scissor.set(0, 0, cw, ch);
    b.scissorTest = true;
    this.quad.material = this.gauss;
    const gu = this.gauss.uniforms;
    gu.uSigma.value = s;
    gu.tSrc.value = tex;
    gu.uStep.value.set(1 / fw, 0);
    gu.uUvScale.value.set(cw / fw, ch / fh);
    gu.uUvMin.value.set(0.5 / fw, 0.5 / fh);
    gu.uUvMax.value.set(Math.max(0.5, cw - 0.5) / fw, Math.max(0.5, ch - 0.5) / fh);
    renderer.setRenderTarget(a);
    this.quad.render(renderer);
    gu.tSrc.value = a.texture;
    gu.uStep.value.set(0, 1 / a.height);
    gu.uUvScale.value.set(cw / a.width, ch / a.height);
    gu.uUvMin.value.set(0.5 / a.width, 0.5 / a.height);
    gu.uUvMax.value.set(Math.max(0.5, cw - 0.5) / a.width, Math.max(0.5, ch - 0.5) / a.height);
    renderer.setRenderTarget(b);
    this.quad.render(renderer);
    this.uvScale.set(cw / b.width, ch / b.height);
    this.uvMin.set(0.5 / b.width, 0.5 / b.height);
    this.uvMax.set(Math.max(0.5, cw - 0.5) / b.width, Math.max(0.5, ch - 0.5) / b.height);
    return b.texture;
  }

  dispose() {
    for (const t of this.targets) t?.dispose();
    this.down.dispose();
    this.gauss.dispose();
    this.quad.dispose();
  }
}

// ------------------------------------------------------------------------------ the composite
// GardenPass runs right after the scene pass while the Garden is on screen (scene-linear HDR):
// the mid layer's own blur (a focus pull, or the glass giving up in the dive), the glass's barrel
// distortion and fringing over the whole frame once the eye is at the glass, and the near layer
// (brass and fingers) laid over everything with its own depth of field.
const compositeFragment = /* glsl */ `
  uniform sampler2D tDiffuse, tBlur, tNear, tDof, tDepth, tNearMax;
  uniform float uBlurMix, uNear, uGlass, uBarrel, uFringe, uDiscR, uExpo, uDof, uShade, uDofDebug;
  uniform float uZNear, uZFar, uFocus, uAS, uSlab, uMaxR, uInf;
  uniform vec3 uShadeCol;
  uniform vec2 uRes, uHalf;
  uniform vec2 uBlurUvScale, uBlurUvMin, uBlurUvMax;
  uniform vec2 uNearUvScale, uNearUvMin, uNearUvMax;
  varying vec2 vUv;
  // This pixel's own circle (half-resolution px), from the full-resolution depth.
  float cocFull(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    if (d >= 0.99999) return abs(uInf);
    float z = uZNear * uZFar / (uZFar - d * (uZFar - uZNear));
    return min(max(abs(1.0 / z - 1.0 / uFocus) - uSlab, 0.0) * uAS, uMaxR);
  }
  vec3 mid(vec2 uv) {
    vec2 buv = clamp(uv * uBlurUvScale, uBlurUvMin, uBlurUvMax);
    vec3 c = mix(texture2D(tDiffuse, uv).rgb, texture2D(tBlur, buv).rgb, uBlurMix);
    // The depth of field (The First Morning): in focus, the full-resolution image; out of it, the
    // gathered blur, brought up from half resolution by the four texels round the pixel weighted by
    // how alike their circles are to the pixel's own (so a sharp bead's edge stays the full image's
    // edge, and a blurred background beside it never borrows the bead's colour).
    if (uDof > 0.0) {
      float cf = max(cocFull(uv), texture2D(tNearMax, uv).r);
      vec2 hp = uv * uHalf - 0.5;
      vec2 f = fract(hp);
      vec2 e = 1.0 / uHalf;
      vec2 b0 = (floor(hp) + 0.5) * e;
      vec4 s00 = texture2D(tDof, b0), s10 = texture2D(tDof, b0 + vec2(e.x, 0.0));
      vec4 s01 = texture2D(tDof, b0 + vec2(0.0, e.y)), s11 = texture2D(tDof, b0 + e);
      // (Only sharp against blurred matters: between two blurred layers the gather has already made
      // the soft join, and a plain bilinear keeps it soft.)
      vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
      vec4 sim = exp(-abs(min(vec4(s00.a, s10.a, s01.a, s11.a), 2.5) - min(cf, 2.5)) / 0.6);
      vec4 ws = w * sim;
      float W = dot(ws, vec4(1.0));
      vec3 g = W > 1e-4 ? (s00.rgb * ws.x + s10.rgb * ws.y + s01.rgb * ws.z + s11.rgb * ws.w) / W : texture2D(tDof, uv).rgb;
      c = mix(c, g, smoothstep(0.6, 1.6, cf));
    }
    return c;
  }
  void main() {
    vec2 uv = vUv;
    vec3 col;
    if (uGlass > 0.0) {
      vec2 rel = (uv - 0.5) * uRes;
      float r = length(rel) / uDiscR;
      // Barrel distortion, scaled so the frame's corners still sample its corners.
      float rc = length(0.5 * uRes) / uDiscR;
      vec2 relB = rel * (1.0 + uBarrel * r * r) / (1.0 + uBarrel * rc * rc);
      float fr = uFringe * smoothstep(0.35, 1.0, r);
      vec2 u0 = 0.5 + relB / uRes;
      col.r = mid(0.5 + (u0 - 0.5) * (1.0 + fr)).r;
      col.g = mid(u0).g;
      col.b = mid(0.5 + (u0 - 0.5) * (1.0 - fr)).b;
      if (uGlass < 0.999) col = mix(mid(uv), col, uGlass);
    } else col = mid(uv);
    // The child leaning in over the leaf, too close to be anything but shadow: the top of the frame
    // darkens softly toward deep lilac.
    if (uShade > 0.0) {
      float s = smoothstep(0.35, 1.08, uv.y + 0.06 * sin(uv.x * 3.1 + 0.4)) * uShade;
      col *= mix(vec3(1.0), uShadeCol, s);
    }
    vec2 nuv = clamp(uv * uNearUvScale, uNearUvMin, uNearUvMax);
    vec4 n = texture2D(tNear, nuv) * uNear;
    col = col * (1.0 - n.a) + n.rgb;
    if (uDofDebug > 0.0) col = vec3(texture2D(tDof, uv).a / uDofDebug);
    gl_FragColor = vec4(col * uExpo, 1.0);
  }
`;

// ---------------------------------------------------------------------------- depth of field
// The First Morning's low views across the leaf are macro photographs: the bead sharp, the blade
// before it a soft green wash, the far margin and the yard melting away. A gather depth of field from
// the mid layer's own depth, at half resolution. Circles of confusion are radii in half-resolution
// pixels, signed (+ in front of the focus, - behind it). Each pixel gathers 48 samples on a golden-
// angle spiral over its circle: a sample counts where its own circle reaches the pixel, and one that
// lies behind the pixel cannot spread over it further than the pixel's own circle, so a sharp bead
// never bleeds into the blurred leaf behind it. The near field's circles are first spread outward (a
// max filter at quarter resolution), so the blurred blade in front reaches over what lies behind it.
// Where the circle is under a pixel or two the full-resolution image is kept as it is.
const dofPrepFragment = /* glsl */ `
  uniform sampler2D tColor, tDepth;
  uniform vec2 uTexel; // full resolution
  uniform float uNear, uFar, uFocus, uAS, uSlab, uMaxR, uInf;
  varying vec2 vUv;
  float coc(float d) {
    if (d >= 0.99999) return uInf; // the far layer, behind everything
    float z = uNear * uFar / (uFar - d * (uFar - uNear));
    float x = 1.0 / z - 1.0 / uFocus;
    return clamp(sign(x) * max(abs(x) - uSlab, 0.0) * uAS, -uMaxR, uMaxR);
  }
  void main() {
    vec2 o = uTexel * 0.5;
    vec2 a = vUv + vec2(-o.x, -o.y), b = vUv + vec2(o.x, -o.y), c = vUv + vec2(-o.x, o.y), e = vUv + vec2(o.x, o.y);
    vec3 col = texture2D(tColor, a).rgb + texture2D(tColor, b).rgb + texture2D(tColor, c).rgb + texture2D(tColor, e).rgb;
    // The nearest of the four decides the circle: the near field spreads, never the reverse.
    float d = min(min(texture2D(tDepth, a).x, texture2D(tDepth, b).x), min(texture2D(tDepth, c).x, texture2D(tDepth, e).x));
    gl_FragColor = vec4(col * 0.25, coc(d));
  }
`;
const dofMaxFragment = /* glsl */ `
  uniform sampler2D tSrc;
  uniform vec2 uStep, uTexel;
  uniform float uK, uFirst;
  varying vec2 vUv;
  float near(vec2 uv) {
    // Explicit Lod0 avoids FXC X4121 gradient errors & loop unrolling inside varying bounds.
    if (uFirst > 0.5) return max(max(textureLod(tSrc, uv - uTexel * 0.5, 0.0).a, textureLod(tSrc, uv + uTexel * 0.5, 0.0).a), 0.0);
    return textureLod(tSrc, uv, 0.0).r;
  }
  void main() {
    // A neighbour's circle counts only if it reaches this far (a step is two half-res pixels).
    float m = near(vUv);
    int maxK = int(clamp(uK, 0.0, 40.0));
    for (int i = 1; i <= maxK; i++) {
      float fi = float(i);
      float v = max(near(vUv + uStep * fi), near(vUv - uStep * fi));
      if (v >= 2.0 * fi) m = max(m, v);
    }
    gl_FragColor = vec4(m, 0.0, 0.0, 1.0);
  }
`;
const dofGatherFragment = /* glsl */ `
  uniform sampler2D tPrep, tPrep4, tPrep8, tNearMax;
  uniform vec2 uTexel; // half resolution
  uniform float uMaxR;
  varying vec2 vUv;
  // Wide circles read a smaller copy (quarter, eighth resolution) via textureLod(..., 0.0)
  // so FXC never warns on varying-branch texture fetches inside the 48-tap spiral gather.
  vec4 at(vec2 uv, float R) {
    if (R < 5.0) return textureLod(tPrep, uv, 0.0);
    if (R < 9.0) return mix(textureLod(tPrep, uv, 0.0), textureLod(tPrep4, uv, 0.0), (R - 5.0) / 4.0);
    if (R < 13.0) return textureLod(tPrep4, uv, 0.0);
    if (R < 19.0) return mix(textureLod(tPrep4, uv, 0.0), textureLod(tPrep8, uv, 0.0), (R - 13.0) / 6.0);
    return textureLod(tPrep8, uv, 0.0);
  }
  void main() {
    vec4 c0 = textureLod(tPrep, vUv, 0.0);
    float cc = abs(c0.a);
    float R = min(max(cc, textureLod(tNearMax, vUv, 0.0).r), uMaxR);
    // Two layers: what lies at or behind this pixel's depth (averaged where its circle reaches),
    // and what lies in front of it, laid over by its coverage: each sample stands for R^2/48 of the
    // disc, and a nearer thing spreads its light over its own circle, sc^2. So a blurred blade in
    // front veils a sharp bead by just as much as it covers it, and a blurred margin's edge melts
    // into the blurred yard behind it instead of stopping hard.
    vec3 bg = c0.rgb, fg = vec3(0.0);
    float bw = 1.0, fw = 0.0, cov = 0.0;
    if (R > 0.6) {
      for (int i = 0; i < 48; i++) {
        float fi = float(i) + 0.5;
        float r = R * sqrt(fi / 48.0);
        float a = fi * 2.39996323;
        vec4 s = at(vUv + vec2(cos(a), sin(a)) * r * uTexel, R);
        float sc = abs(s.a);
        // Only something blurred spreads over what lies behind it: a sharp bead or drop next to a
        // blurred background never lays a fringe of itself over it.
        bool front = s.a > c0.a + 0.5 && sc > 1.0;
        if (s.a < c0.a) sc = min(sc, cc * 2.0);
        float m = smoothstep(r - 0.75, r + 0.75, sc);
        if (front) {
          fg += s.rgb * m;
          fw += m;
          cov += m * R * R / (48.0 * max(sc * sc, 1.0));
        } else {
          bg += s.rgb * m;
          bw += m;
        }
      }
    }
    vec3 back = bg / bw;
    vec3 col = fw > 0.0 ? mix(back, fg / fw, clamp(cov, 0.0, 1.0)) : back;
    gl_FragColor = vec4(col, R);
  }
`;

// The gather's 48 samples lie on one fixed spiral, about R/4 apart, so a hard edge inside a wide
// circle comes out as faint copies of itself a pixel or two apart: the far margin against the yard
// a stack of parallel torn-paper edges, a far bead a dotted disc. A small Gaussian after it (sigma
// R/4, in two passes) melts the copies into one soft edge and widens the blur by only a few per cent.
// Only blurred neighbours of a like circle count, so a sharp bead never spreads into the blur round
// it, and a pixel in focus is left as it is.
const dofPostFragment = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
  void main() {
    vec4 c = textureLod(tSrc, vUv, 0.0);
    float s = min(c.a * 0.125, 3.0); // tap spacing, sigma / 2
    if (s < 0.15) { gl_FragColor = c; return; }
    vec3 acc = c.rgb;
    float W = 1.0;
    for (int i = 1; i <= 4; i++) {
      float g = exp(-0.125 * float(i * i));
      vec4 a = textureLod(tSrc, vUv + uDir * s * float(i), 0.0);
      vec4 b = textureLod(tSrc, vUv - uDir * s * float(i), 0.0);
      float wa = g * smoothstep(0.6, 1.6, a.a) * smoothstep(0.15, 0.4, a.a / c.a);
      float wb = g * smoothstep(0.6, 1.6, b.a) * smoothstep(0.15, 0.4, b.a / c.a);
      acc += a.rgb * wa + b.rgb * wb;
      W += wa + wb;
    }
    gl_FragColor = vec4(acc / W, c.a);
  }
`;

// The smaller copies for wide circles leave out what is in focus: a sharp bead never spreads, so
// averaging it into a wide texel would only invent a halo round it (and a false depth between).
const dofDownFragment = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
  void main() {
    vec4 s0 = texture2D(tSrc, vUv + uTexel * vec2(-0.5, -0.5)), s1 = texture2D(tSrc, vUv + uTexel * vec2(0.5, -0.5));
    vec4 s2 = texture2D(tSrc, vUv + uTexel * vec2(-0.5, 0.5)), s3 = texture2D(tSrc, vUv + uTexel * vec2(0.5, 0.5));
    vec4 w = vec4(smoothstep(0.5, 1.5, abs(s0.a)), smoothstep(0.5, 1.5, abs(s1.a)), smoothstep(0.5, 1.5, abs(s2.a)), smoothstep(0.5, 1.5, abs(s3.a))) + 1e-4;
    float W = w.x + w.y + w.z + w.w;
    gl_FragColor = (s0 * w.x + s1 * w.y + s2 * w.z + s3 * w.w) / W;
  }
`;

class DepthOfField {
  constructor() {
    const q = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: blurVertex, fragmentShader: frag, depthTest: false, depthWrite: false });
    this.prep = q(dofPrepFragment, {
      tColor: { value: null },
      tDepth: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uNear: { value: 1 },
      uFar: { value: 3000 },
      uFocus: { value: 50 },
      uAS: { value: 0 },
      uSlab: { value: 0 },
      uMaxR: { value: 16 },
      uInf: { value: 0 },
    });
    this.max = q(dofMaxFragment, { tSrc: { value: null }, uStep: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2() }, uK: { value: 1 }, uFirst: { value: 1 } });
    this.gather = q(dofGatherFragment, { tPrep: { value: null }, tPrep4: { value: null }, tPrep8: { value: null }, tNearMax: { value: null }, uTexel: { value: new THREE.Vector2() }, uMaxR: { value: 16 } });
    this.down = q(dofDownFragment, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.post = q(dofPostFragment, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.quad = new FullScreenQuad(this.prep);
    this.targets = {};
  }

  target(name, w, h) {
    let t = this.targets[name];
    if (!t) t = this.targets[name] = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    if (t.width !== w || t.height !== h) t.setSize(w, h);
    return t;
  }

  pass(renderer, mat, target) {
    this.quad.material = mat;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }

  // color, depth: the scene pass's output (w x h). dof: { A (mm), focus (mm), slab (1/mm), maxR1080 }.
  // Returns the gathered texture (half resolution: rgb, a = the circle used, half-res px).
  run(renderer, color, depth, w, h, camera, dof) {
    const hw = Math.max(1, Math.ceil(w / 2)), hh = Math.max(1, Math.ceil(h / 2));
    const qw = Math.max(1, Math.ceil(w / 4)), qh = Math.max(1, Math.ceil(h / 4));
    const pxPerTan = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const AS = (dof.A * pxPerTan) / 4; // radius, in half-resolution pixels, per unit of |1/z - 1/zf|
    const maxR = Math.max(1, (dof.maxR1080 ?? 48) * (h / 1080) / 2);
    const p = this.prep.uniforms;
    p.tColor.value = color;
    p.tDepth.value = depth;
    p.uTexel.value.set(1 / w, 1 / h);
    p.uNear.value = camera.near;
    p.uFar.value = camera.far;
    p.uFocus.value = dof.focus;
    p.uAS.value = AS;
    p.uSlab.value = dof.slab ?? 0;
    p.uMaxR.value = maxR;
    p.uInf.value = -Math.min(Math.max(1 / dof.focus - (dof.slab ?? 0), 0) * AS, maxR);
    const prep = this.target('prep', hw, hh);
    this.pass(renderer, this.prep, prep);
    const m = this.max.uniforms;
    const K = Math.ceil(maxR / 2);
    m.uK.value = K;
    m.tSrc.value = prep.texture;
    m.uFirst.value = 1;
    m.uStep.value.set(1 / qw, 0);
    m.uTexel.value.set(0, 1 / hh);
    const mh = this.target('maxH', qw, qh);
    this.pass(renderer, this.max, mh);
    m.tSrc.value = mh.texture;
    m.uFirst.value = 0;
    m.uStep.value.set(0, 1 / qh);
    const mv = this.target('maxV', qw, qh);
    this.pass(renderer, this.max, mv);
    // Smaller copies of the prepared image (colour and circle averaged) for the wide circles.
    const d = this.down.uniforms;
    d.tSrc.value = prep.texture;
    d.uTexel.value.set(1 / hw, 1 / hh);
    const p4 = this.target('p4', qw, qh);
    this.pass(renderer, this.down, p4);
    const ew = Math.max(1, Math.ceil(w / 8)), eh = Math.max(1, Math.ceil(h / 8));
    d.tSrc.value = p4.texture;
    d.uTexel.value.set(1 / qw, 1 / qh);
    const p8 = this.target('p8', ew, eh);
    this.pass(renderer, this.down, p8);
    const g = this.gather.uniforms;
    g.tPrep.value = prep.texture;
    g.tPrep4.value = p4.texture;
    g.tPrep8.value = p8.texture;
    g.tNearMax.value = mv.texture;
    g.uTexel.value.set(1 / hw, 1 / hh);
    g.uMaxR.value = maxR;
    const gathered = this.target('gather', hw, hh);
    this.pass(renderer, this.gather, gathered);
    const o = this.post.uniforms;
    o.tSrc.value = gathered.texture;
    o.uDir.value.set(1 / hw, 0);
    const across = this.target('postH', hw, hh);
    this.pass(renderer, this.post, across);
    o.tSrc.value = across.texture;
    o.uDir.value.set(0, 1 / hh);
    const out = this.target('post', hw, hh);
    this.pass(renderer, this.post, out);
    return out.texture;
  }

  dispose() {
    for (const t of Object.values(this.targets)) t.dispose();
    this.prep.dispose();
    this.max.dispose();
    this.gather.dispose();
    this.down.dispose();
    this.post.dispose();
    this.quad.dispose();
  }
}

export class GardenPass extends Pass {
  constructor(garden) {
    super();
    this.garden = garden;
    this.blur = new Blur();
    this.dof = new DepthOfField();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tBlur: { value: null },
        tNear: { value: null },
        uBlurMix: { value: 0 },
        uNear: { value: 1 },
        uGlass: { value: 0 },
        uBarrel: { value: 0.08 },
        uFringe: { value: 0.01 },
        uDiscR: { value: 500 },
        uExpo: { value: 1 },
        uRes: { value: new THREE.Vector2(1, 1) },
        uBlurUvScale: { value: new THREE.Vector2(1, 1) },
        uBlurUvMin: { value: new THREE.Vector2(0, 0) },
        uBlurUvMax: { value: new THREE.Vector2(1, 1) },
        uNearUvScale: { value: new THREE.Vector2(1, 1) },
        uNearUvMin: { value: new THREE.Vector2(0, 0) },
        uNearUvMax: { value: new THREE.Vector2(1, 1) },
        tDof: { value: null },
        uDof: { value: 0 },
        uShade: { value: 0 },
        uDofDebug: { value: 0 },
        uShadeCol: { value: new THREE.Color(0.3, 0.27, 0.42) },
        tDepth: { value: null },
        tNearMax: { value: null },
        uZNear: { value: 1 },
        uZFar: { value: 3000 },
        uFocus: { value: 50 },
        uAS: { value: 0 },
        uSlab: { value: 0 },
        uMaxR: { value: 16 },
        uInf: { value: 0 },
        uHalf: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: compositeFragment,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  render(renderer, writeBuffer, readBuffer) {
    const g = this.garden;
    const u = this.material.uniforms;
    const w = readBuffer.width, h = readBuffer.height;
    const sigma = g.midSigma * (h / 1080);
    if (g.useMidLow && g.midLow) {
      const t = g.midLow;
      u.tDiffuse.value = t.texture;
      u.tBlur.value = this.blur.run(renderer, t.texture, t.width, t.height, sigma * (t.height / h));
      u.uBlurUvScale.value.copy(this.blur.uvScale);
      u.uBlurUvMin.value.copy(this.blur.uvMin);
      u.uBlurUvMax.value.copy(this.blur.uvMax);
      u.uBlurMix.value = 1;
    } else {
      u.tDiffuse.value = readBuffer.texture;
      u.tBlur.value = this.blur.run(renderer, readBuffer.texture, w, h, sigma);
      u.uBlurUvScale.value.copy(this.blur.uvScale);
      u.uBlurUvMin.value.copy(this.blur.uvMin);
      u.uBlurUvMax.value.copy(this.blur.uvMax);
      u.uBlurMix.value = sigma > 0.35 ? 1 : 0;
    }
    // The First Morning's depth of field, from the scene pass's own depth.
    const dof = g.dof;
    if (dof.A > 0 && readBuffer.depthTexture && !g.useMidLow) {
      u.tDof.value = this.dof.run(renderer, readBuffer.texture, readBuffer.depthTexture, w, h, g.camera, dof);
      u.uDof.value = 1;
      u.uDofDebug.value = dof.debug ?? 0;
      // The circle's terms, for the full-resolution circle the upsample compares against.
      const pp = this.dof.prep.uniforms;
      u.tDepth.value = readBuffer.depthTexture;
      u.tNearMax.value = this.dof.targets.maxV.texture;
      u.uZNear.value = pp.uNear.value;
      u.uZFar.value = pp.uFar.value;
      u.uFocus.value = pp.uFocus.value;
      u.uAS.value = pp.uAS.value;
      u.uSlab.value = pp.uSlab.value;
      u.uMaxR.value = pp.uMaxR.value;
      u.uInf.value = pp.uInf.value;
      u.uHalf.value.set(Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2)));
    } else u.uDof.value = 0;
    u.uShade.value = 0; // (the shade lies on the backdrop: see backdropFragment)
    u.tNear.value = g.nearTexture;
    u.uNear.value = g.nearTexture && g.loupeOn ? 1 : 0;
    u.uNearUvScale.value.copy(g.blurNear.uvScale);
    u.uNearUvMin.value.copy(g.blurNear.uvMin);
    u.uNearUvMax.value.copy(g.blurNear.uvMax);
    u.uGlass.value = g.glass.on;
    u.uBarrel.value = g.glass.barrel;
    u.uFringe.value = g.glass.fringe;
    u.uDiscR.value = g.glass.discR;
    u.uExpo.value = 1;
    u.uRes.value.set(w, h);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.blur.dispose();
    this.dof.dispose();
    this.material.dispose();
    this.quad.dispose();
  }
}

// ---------------------------------------------------------------------------- the engraving
function engraving() {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  const R = S / 2;
  const rnd = rng(7);
  // Wear: fine circular polishing lines and random scratches (green channel).
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 260; i++) {
    const r = R * (0.83 + 0.17 * rnd());
    const a0 = rnd() * TAU, a1 = a0 + 0.2 + rnd() * 1.4;
    g.strokeStyle = `rgba(0, ${Math.floor(40 + 90 * rnd())}, 0, 0.5)`;
    g.lineWidth = 0.8 + rnd() * 1.4;
    g.beginPath();
    g.arc(R, R, r, a0, a1);
    g.stroke();
  }
  for (let i = 0; i < 70; i++) {
    const a = rnd() * TAU, r = R * (0.84 + 0.15 * rnd());
    const x = R + Math.cos(a) * r, y = R + Math.sin(a) * r;
    const b = rnd() * TAU, l = 10 + rnd() * 50;
    g.strokeStyle = `rgba(0, ${Math.floor(120 + 120 * rnd())}, 0, 0.7)`;
    g.lineWidth = 0.6 + rnd();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l);
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  // The maker's engraving along the top of the bezel, read from the eye (red channel). Drawn the
  // way the eye sees it, then turned half round: the face is seen from above with +z up.
  g.save();
  g.translate(S, S);
  g.rotate(Math.PI);
  const text = 'HOLARKY  ·  10×';
  g.font = `600 44px "Avenir Next", "Futura", "Century Gothic", "Helvetica Neue", "DejaVu Sans", sans-serif`;
  g.fillStyle = '#f00';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const rText = R * 0.915;
  let total = 0;
  const widths = [...text].map((ch) => {
    const w = g.measureText(ch).width + 6;
    total += w;
    return w;
  });
  let a = -Math.PI / 2 - total / rText / 2;
  [...text].forEach((ch, i) => {
    const aa = a + widths[i] / 2 / rText;
    g.save();
    g.translate(R + Math.cos(aa) * rText, R + Math.sin(aa) * rText);
    g.rotate(aa + Math.PI / 2);
    g.fillText(ch, 0, 0);
    g.restore();
    a += widths[i] / rText;
  });
  // "G." scratched by another hand, lower right, crude and shallow.
  g.save();
  g.translate(R + Math.cos(0.95) * rText, R + Math.sin(0.95) * rText);
  g.rotate(0.95 - Math.PI / 2 + 0.25);
  g.strokeStyle = '#f00';
  g.lineCap = 'round';
  const jit = () => (rnd() - 0.5) * 3;
  for (let pass = 0; pass < 2; pass++) {
    g.lineWidth = 3.2 - pass;
    g.beginPath();
    for (let k = 0; k <= 14; k++) {
      const t = 0.35 + (k / 14) * 1.65 * Math.PI;
      const x = -14 + Math.cos(t + Math.PI) * 20 + jit(), y = Math.sin(t + Math.PI) * 24 + jit();
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.lineTo(-6 + jit(), 4 + jit());
    g.lineTo(6 + jit(), 3 + jit());
    g.stroke();
    g.beginPath();
    g.arc(22 + jit() * 0.3, 20, 3.2, 0, TAU);
    g.stroke();
  }
  g.restore();
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ------------------------------------------------------------------------------- the Garden
export class Garden {
  constructor(renderer) {
    this.renderer = renderer;
    this.time = 0;
    this.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 3000);
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(0, B.y + EYE_H, 0);
    this.camera.lookAt(B);
    this.scene = new THREE.Scene();
    this.emptyScene = new THREE.Scene(); // what the scene pass draws while the mid layer is drawn at half size
    this.farScene = new THREE.Scene();
    this.nearScene = new THREE.Scene();
    this.size = new THREE.Vector2(16, 9);

    // State the director drives.
    this.focus = EYE_H - BEAD_R; // focus distance (mm from the eye)
    this.pupil = 4.5; // the child's pupil at dawn (mm): the aperture of every depth of field here
    this.midSigma = 0; // extra blur of the mid layer (px at 1080p): a focus pull or the glass in the dive
    this.loupeOn = false;
    this.loupePos = new THREE.Vector3(0, B.y + LOUPE.rest, 0);
    this.portalM = null; // override of the glass's magnification (the dive eases it toward 1)
    this.focusBlur = null; // override of the glass's focus blur (px at 1080p)
    this.glass = { on: 0, barrel: 0.08, fringe: 0.012, discR: 500 };
    this.glint = 0; // the engraving's sweep, 0..1 through it
    this.skyOcc = 0; // the child leaning in: the sky dims 15%
    this.expo = 1;
    this.schlieren = 0.5;
    this.skin = 0; // pressed against the tear bead's skin: it reads as a mirror
    this.mirror = 0; // the tear bead's skin as a curved mirror of sky (the dive)
    this.nearTexture = null;
    this.optics = { M: 1, blurPx: 0, flip: false, dFlip: 36, d: LOUPE.rest, discR: 0, discC: new THREE.Vector2() };
    // The First Morning (all off in the hub): the depth of field of the low views (A: aperture, mm;
    // focus, mm; slab: a depth round the focus kept sharp, in 1/mm; maxR1080: the largest circle,
    // px at 1080p), the darkness above as the child leans in, the far layer's own blur (px at 1080p)
    // and brightness, and the leaf margin's own defocus aperture.
    this.dof = { A: 0, focus: 50, slab: 0, maxR1080: 48 };
    this.shadeTop = 0;
    this.farSigma1080 = null;
    this.farGain = 0.37;
    this.leafPupil = null;
    this.morning = false;

    this.u = this.sharedUniforms();
    this.buildLeaf();
    this.buildBeads();
    this.buildHairCones();
    this.buildFar();
    this.buildLoupe();
    this.buildPortal();
    this.pass = new GardenPass(this);
    this.blurFar = new Blur();
    this.blurNear = new Blur();
    this.blurPortal = new Blur();
    this.setSize(...renderer.getDrawingBufferSize(new THREE.Vector2()).toArray());
  }

  sharedUniforms() {
    const c = (hex, gain) => sceneColor(hex, gain);
    return {
      uZenith: { value: c(DAWN.zenith) },
      uSkyC: { value: c(DAWN.sky) },
      uHorizon: { value: c(DAWN.horizon) },
      uGlow: { value: c(DAWN.glow) },
      uGround: { value: c(DAWN.ground) },
      uSun: { value: c(DAWN.sun) },
      uGlowDir: { value: GLOW_DIR.clone() },
      // A clear dawn: a lilac dome for fill and the warm glow low in the east as a real key, so the
      // pleats facing it are bright and those turned away go cool and deep.
      uLightUp: { value: new THREE.Color(0.7, 0.7, 0.86) },
      uLightDown: { value: new THREE.Color(0.26, 0.27, 0.3) },
      uLightGlow: { value: new THREE.Color(0.58, 0.45, 0.3) },
      uSkyOcc: { value: 0 },
      uExpo: { value: 1 },
      // How much the leaf's silver sheen and the hairs' velvet build up at grazing angles (1 in the hub;
      // lower in The First Morning's low views across the leaf, where it would wash the blade white).
      uGraze: { value: 1 },
      uHaze: { value: c(DAWN.haze) },
      uHazeK: { value: 0.00022 },
      uTime: { value: 0 },
      // The child, relative to the tear bead: head over it, shoulders back toward the step, an arm
      // reaching down to the glass.
      uHeadC: { value: new THREE.Vector3(0, EYE_H + 55, -40) },
      uHeadR: { value: new THREE.Vector3(68, 82, 92) },
      uBodyC: { value: new THREE.Vector3(0, EYE_H + 70, -250) },
      uBodyR: { value: new THREE.Vector3(185, 95, 120) },
      uArmA: { value: new THREE.Vector3(-120, EYE_H + 40, -190) },
      uArmB: { value: new THREE.Vector3(-8, 30, -40) },
      uChildCol: { value: c(DAWN.child) },
      uChild: { value: 1 },
      uB: { value: B.clone() },
      // The First Morning: the yard (0 in the hub, where the beads see only sky and the child over
      // them) and the child sitting on the step.
      uYard: { value: 0 },
      uSit: { value: 0 },
      uSitA: { value: Array.from({ length: 9 }, () => new THREE.Vector4()) },
      uSitB: { value: Array.from({ length: 9 }, () => new THREE.Vector4()) },
      uSitHead: { value: new THREE.Vector4(0, 0, -900, 0) },
      uSitHair: { value: new THREE.Vector4(0, 0, -900, 0) },
      uSitGlint: { value: new THREE.Vector4(0, 0, -900, 0) },
      // The lit back door (glazed, double), behind the child as the drop sees them: centre (x, y)
      // and half-size on the house wall (mm, relative to the bead).
      uWinRect: { value: new THREE.Vector4(860, 960, 900, 1034) },
      uWall: { value: c(0x6f6888) },
      uWallLit: { value: c(0x9c8898) },
      uWin: { value: c(0xffd9a8, 1.7) },
      uStone: { value: c(0xb2aab4) },
      uGravel: { value: c(0x6a6070) },
      uTerrace: { value: c(0x8e9a98) },
      uRoof: { value: c(0x5e5870) },
      uYardHaze: { value: c(DAWN.haze) },
    };
  }

  bladeUniforms() {
    const c = (hex) => sceneColor(hex);
    return {
      uR0: { value: LEAF.R0 },
      uLobes: { value: LEAF.lobes },
      uSinus: { value: LEAF.sinus },
      uTooth: { value: LEAF.tooth },
      uTeeth: { value: LEAF.teeth },
      uBend: { value: LEAF.bend },
      uBendPhase: { value: LEAF.phase },
      uCup: { value: LEAF.cup },
      uPleat: { value: LEAF.pleat },
      uLeafA: { value: c(0x56876a) },
      uLeafB: { value: c(0x7aa47a) },
      uVein: { value: c(0xc5dec0) },
      uLeafEdge: { value: c(0xb6cb8b) },
      uLeafDeep: { value: c(0x2c524b) },
    };
  }

  buildLeaf() {
    const L = LEAF;
    this.leafGeo = leafGeometry(L);
    const blade = this.bladeUniforms();
    this.beadUniform = Array.from({ length: NB }, () => new THREE.Vector4(0, -1000, 0, 0));
    const leafU = {
      ...this.u,
      ...blade,
      uBeads: { value: this.beadUniform },
      uNB: { value: 0 },
      uLilac: { value: new THREE.Color(0.62, 0.58, 0.86) },
      uCaustic: { value: new THREE.Color(0.55, 0.5, 0.42) },
      uHair: { value: sceneColor(0xf2f4f8) },
      uSheen: { value: new THREE.Color(0.68, 0.70, 0.76) },
      uFocus: { value: EYE_H },
      uPupil: { value: 0 },
      uPxScale: { value: 1 },
      uShell: { value: 0 },
    };
    this.leafMat = new THREE.ShaderMaterial({ uniforms: leafU, vertexShader: leafVertex, fragmentShader: leafFragment, alphaToCoverage: true, side: THREE.DoubleSide });
    this.leaf = new THREE.Mesh(this.leafGeo, this.leafMat);
    this.scene.add(this.leaf);

    // Six shells of hair, 0.2 mm apart.
    this.shells = [];
    const hairLen = 1.2;
    for (let i = 1; i <= 6; i++) {
      const h = (i / 6) * hairLen;
      const m = new THREE.ShaderMaterial({
        uniforms: { ...this.u, ...blade, uShell: { value: h }, uShellH: { value: h }, uHairLen: { value: hairLen }, uTop: { value: i === 6 ? 1 : 0 }, uHair: { value: sceneColor(0xf4f4f8) } },
        vertexShader: leafVertex,
        fragmentShader: shellFragment,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.leafGeo, m);
      mesh.renderOrder = 1 + i;
      this.shells.push(mesh);
      this.scene.add(mesh);
    }
  }

  // The tear bead in the central cup, guttation beads at the tooth tips, and beads held up on the
  // hairs, rolled into the valleys of the pleats.
  buildBeads() {
    const rnd = rng(11);
    const L = LEAF;
    const beads = [{ c: B.clone(), r: BEAD_R, kind: 0, leafY: leafHeight(0, 0) }];
    // On the hairs, in the valleys of the pleats.
    const valleys = [1, 2, 4, 5, 6, 7, 3, 8, 2, 5, 7, 0];
    for (let i = 0; i < valleys.length; i++) {
      const k = valleys[i];
      const phi = L.sinus + ((k + 0.5 + (rnd() - 0.5) * 0.16) * TAU) / L.lobes;
      const rho = 9 + rnd() * 25;
      const r = 0.6 + Math.pow(rnd(), 1.4) * 1.3;
      const x = rho * Math.cos(phi), z = rho * Math.sin(phi);
      const y = leafHeight(x, z);
      beads.push({ c: new THREE.Vector3(x, y + r + 0.75, z), r, kind: 1, leafY: y });
    }
    // At the tips of teeth (hydathodes).
    const used = new Set();
    for (let n = 0; n < 18; n++) {
      let k, j, key;
      do {
        k = Math.floor(rnd() * L.lobes);
        j = 1 + Math.floor(rnd() * (L.teeth - 2));
        key = k * 100 + j;
      } while (used.has(key) || (k === 0 && j < 3) || (k === L.lobes - 1 && j > L.teeth - 4));
      used.add(key);
      const phi = L.sinus + ((k + (j + 0.5) / L.teeth) * TAU) / L.lobes;
      const R = marginR(phi);
      const r = 0.42 + rnd() * 0.4;
      const rr = R - r * 0.35;
      const x = rr * Math.cos(phi), z = rr * Math.sin(phi);
      const y = leafHeight(x, z);
      beads.push({ c: new THREE.Vector3(x, y + r * 0.72, z), r, kind: 1, leafY: y - 0.1 });
    }
    this.beads = beads;
    this.tear = 0;
    this.leafMat.uniforms.uNB.value = Math.min(beads.length, NB);
    beads.forEach((b, i) => i < NB && this.beadUniform[i].set(b.c.x, b.c.y, b.c.z, b.r));

    this.beadMat = new THREE.ShaderMaterial({
      uniforms: {
        ...this.u,
        ...this.bladeUniforms(),
        uPxAngle: { value: 0.001 },
        uSchlieren: { value: 0.5 },
        uSkin: { value: 0 },
        uMirror: { value: 0 },
        uDust: { value: 1 },
        uBladeLight: { value: new THREE.Color(1.08, 1.06, 1.08) },
        uWaterTint: { value: new THREE.Color(0.95, 0.995, 0.99) },
      },
      vertexShader: beadVertex,
      fragmentShader: beadFragment,
      side: THREE.BackSide,
      alphaToCoverage: true,
    });
    // Two spare instances after the leaf's own beads, hidden until The First Morning needs them: the
    // falling tear and the satellite drop that hops off the merged bead. (`beads` stays the leaf's.)
    this.fallIndex = beads.length;
    const spare = [
      { c: new THREE.Vector3(0, -1000, 0), r: 1.25, kind: 2, leafY: 0 },
      { c: new THREE.Vector3(0, -1000, 0), r: 0.15, kind: 2, leafY: 0 },
    ];
    this.beadMesh = this.beadInstances([...beads, ...spare], this.beadMat);
    this.setBeadInstance(this.fallIndex, null);
    this.setBeadInstance(this.fallIndex + 1, null);
    this.scene.add(this.beadMesh);

    // The merge: the tear and the bead as one sphere-traced surface (the neck), then the merged bead
    // ringing. Shown only while it happens; the tear bead's own instance is hidden meanwhile.
    const mergeMat = this.beadMat.clone();
    mergeMat.defines = { MERGE: 1 };
    mergeMat.uniforms = {
      ...this.beadMat.uniforms,
      uMA: { value: new THREE.Vector4(0, 3.4, 0, 2.0) },
      uMB: { value: new THREE.Vector4(0, 7, 0, 1.25) },
      uMK: { value: 0 },
      uRC: { value: new THREE.Vector4(B.x, B.y, B.z, BEAD_R) },
      uRing: { value: new THREE.Vector4() },
    };
    this.mergeMat = mergeMat;
    this.mergeMesh = this.beadInstances([{ c: B.clone(), r: 4, kind: 0, leafY: leafHeight(0, 0) }], mergeMat);
    this.mergeMesh.visible = false;
    this.mergeMesh.renderOrder = 11;
    this.scene.add(this.mergeMesh);
  }

  // Gracefully arched botanical trichome hairs under and round the tear bead (First Morning):
  // 10 radial x 7 height segments with basal epidermal flare and gentle meniscus-contact arch.
  buildHairCones() {
    const rnd = rng(23);
    const n = 44;
    const radialSegs = 10;
    const heightSegs = 7;
    const pos = [];
    const uvs = [];
    const idx = [];
    const baseRad = 0.0125; // unit-height radius ratio (~0.017 mm shaft on a 1.4 mm hair)
    for (let iy = 0; iy <= heightSegs; iy++) {
      const t = iy / heightSegs;
      const cy = t;
      // Graceful outward botanical arch with subtle meniscus-contact sweep toward the tip.
      const cx = 0.13 * t * t + 0.08 * t * t * t;
      const tx = 0.26 * t + 0.24 * t * t;
      const ty = 1.0;
      const tLen = Math.hypot(tx, ty);
      const nx = ty / tLen;
      const ny = -tx / tLen;
      // Basal epidermal flare merging into the leaf, tapering cleanly to a fine glass tip.
      const flare = 0.85 * Math.exp(-t * 13.0);
      const shaft = 1.0 - 0.78 * Math.pow(t, 0.82);
      const r = baseRad * Math.max(0.14, shaft + flare);
      for (let ix = 0; ix <= radialSegs; ix++) {
        const u = ix / radialSegs;
        const phi = u * TAU;
        const cp = Math.cos(phi);
        const sp = Math.sin(phi);
        // Right-handed frame (Z, N_xy, T): (+dphi) x (+dt) faces outward.
        pos.push(cx + sp * r * nx, cy + sp * r * ny, cp * r);
        uvs.push(u, t);
      }
    }
    const stride = radialSegs + 1;
    for (let iy = 0; iy < heightSegs; iy++) {
      const r0 = iy * stride;
      const r1 = (iy + 1) * stride;
      for (let ix = 0; ix < radialSegs; ix++) {
        const a = r0 + ix, b = r0 + ix + 1, c = r1 + ix + 1, d = r1 + ix;
        idx.push(a, b, d, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // Weld radial seam normals (ix = 0 and ix = radialSegs) so every trichome shades smoothly.
    const nAttr = geo.attributes.normal;
    for (let iy = 0; iy <= heightSegs; iy++) {
      const i0 = iy * stride;
      const i1 = i0 + radialSegs;
      const nx = nAttr.getX(i0) + nAttr.getX(i1);
      const ny = nAttr.getY(i0) + nAttr.getY(i1);
      const nz = nAttr.getZ(i0) + nAttr.getZ(i1);
      const nl = Math.hypot(nx, ny, nz) || 1;
      nAttr.setXYZ(i0, nx / nl, ny / nl, nz / nl);
      nAttr.setXYZ(i1, nx / nl, ny / nl, nz / nl);
    }
    nAttr.needsUpdate = true;

    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.u, uHair: { value: sceneColor(0xf2f5f8) }, uHairBase: { value: sceneColor(0x88ae8e) } },
      vertexShader: hairConeVertex,
      fragmentShader: hairConeFragment,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qLean = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0), zAxis = new THREE.Vector3(0, 0, 1);
    const R = 2.0, cy = 3.4; // the bead before the tear (the merged one rests at the same height)
    for (let i = 0; i < n; i++) {
      // A sunflower spiral over a disc a little wider than the bead's footprint, jittered.
      const r = 2.15 * Math.sqrt((i + 0.5) / n) * (0.93 + 0.14 * rnd());
      const a = i * 2.39996 + (rnd() - 0.5) * 0.5;
      const x = r * Math.cos(a), z = r * Math.sin(a);
      const foot = leafHeight(x, z) - 0.025;
      p.set(x, foot, z);
      const lean = 0.06 + 0.16 * (r / 2.15) + 0.06 * rnd();
      const yaw = -a + (rnd() - 0.5) * 0.28;
      q.setFromAxisAngle(yAxis, yaw).multiply(qLean.setFromAxisAngle(zAxis, -lean));
      // Up to the bead's underside where it lies over the hair, with gentle outward sweep.
      const rt = Math.min(r + 1.15 * Math.sin(lean + 0.16), R * 0.96);
      const under = r < R * 0.9 ? cy - Math.sqrt(R * R - rt * rt) : foot + 1.2 + 0.25 * rnd();
      const len = Math.max((under - foot) / Math.cos(lean), 0.58);
      const thicknessScale = 0.85 + 0.30 * rnd();
      sc.set(len * thicknessScale, len, len * thicknessScale);
      m.compose(p, q, sc);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 8;
    this.hairCones = mesh;
    this.scene.add(mesh);
  }

  // Moves instance i of the bead mesh (c: centre, r: radius); null hides it.
  setBeadInstance(i, c, r = 1) {
    const m = _m4b;
    if (c) m.makeScale(r, r, r).setPosition(c);
    else m.makeScale(0, 0, 0).setPosition(0, -1000, 0);
    this.beadMesh.setMatrixAt(i, m);
    this.beadMesh.instanceMatrix.needsUpdate = true;
  }

  // The tear bead (before the tear it is smaller and sits lower: 2.0 mm at 3.4); null hides it.
  setTearBead(c, r) {
    this.setBeadInstance(0, c, r);
    if (c) {
      this.beads[0].c.copy(c);
      this.beads[0].r = r;
      this.beadUniform[0].set(c.x, c.y, c.z, r);
    }
  }

  // The falling tear and the satellite drop (null hides them).
  setFall(c, r = 1.25) {
    this.setBeadInstance(this.fallIndex, c, r);
  }

  setSatellite(c, r = 0.15) {
    this.setBeadInstance(this.fallIndex + 1, c, r);
  }

  // The merge (null hides it). bead, tear: Vector4 (centre, radius); k: the neck's smooth-min width;
  // merged: Vector4 (centre, radius); ring: Vector3 (l = 2 amplitude, l = 3 amplitude, blend to it).
  setMerge(m) {
    this.mergeMesh.visible = !!m;
    if (!m) return;
    const u = this.mergeMat.uniforms;
    u.uMA.value.copy(m.bead);
    u.uMB.value.copy(m.tear);
    u.uMK.value = m.k;
    u.uRC.value.copy(m.merged);
    u.uRing.value.set(m.ring.x, m.ring.y, m.ring.z, 0);
    // The proxy bounds both drops and the ringing bead's widest swing.
    const a = _v3a.set(m.bead.x, m.bead.y, m.bead.z), b = _v3b.set(m.tear.x, m.tear.y, m.tear.z);
    const c = _v3c.copy(a).add(b).multiplyScalar(0.5);
    let r = Math.max(a.distanceTo(c) + m.bead.w, b.distanceTo(c) + m.tear.w);
    r = Math.max(r, m.merged.w * (1 + Math.abs(m.ring.x) + Math.abs(m.ring.y)) + c.distanceTo(_v3a.set(m.merged.x, m.merged.y, m.merged.z)));
    _m4b.makeScale(r * 1.06 + 0.1, r * 1.06 + 0.1, r * 1.06 + 0.1).setPosition(c);
    this.mergeMesh.setMatrixAt(0, _m4b);
    this.mergeMesh.instanceMatrix.needsUpdate = true;
  }

  beadInstances(list, mat) {
    const geo = new THREE.IcosahedronGeometry(1.09, 3);
    const data = new Float32Array(list.length * 4);
    list.forEach((b, i) => data.set([b.leafY, b.kind, 0, i * 0.37], i * 4));
    geo.setAttribute('aBead', new THREE.InstancedBufferAttribute(data, 4));
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    const m = new THREE.Matrix4();
    list.forEach((b, i) => {
      m.makeScale(b.r, b.r, b.r).setPosition(b.c);
      mesh.setMatrixAt(i, m);
    });
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    return mesh;
  }

  // The rest of the plant below the leaf, the soil and the pot's rim: a far layer, drawn sharp and
  // then blurred by depth of field, shown as the mid layer's backdrop.
  buildFar() {
    const rnd = rng(23);
    const far = this.farScene;
    far.background = sceneColor(0x2a2638);
    const blade = this.bladeUniforms();
    blade.uLeafA.value = sceneColor(0x447058);
    blade.uLeafB.value = sceneColor(0x648d68);
    blade.uVein.value = sceneColor(0x93b992);
    blade.uLeafDeep.value = sceneColor(0x22413b);
    this.farExpo = { value: 0.62 };
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        ...this.u,
        ...blade,
        uExpo: this.farExpo,
        uBeads: { value: Array.from({ length: NB }, () => new THREE.Vector4(0, -1000, 0, 0)) },
        uNB: { value: 0 },
        uLilac: { value: new THREE.Color(0.7, 0.66, 0.85) },
        uCaustic: { value: new THREE.Color(0, 0, 0) },
        uHair: { value: sceneColor(0xeef0f4) },
        uSheen: { value: new THREE.Color(0.55, 0.56, 0.62) },
        uFocus: { value: EYE_H },
        uPupil: { value: 0 },
        uPxScale: { value: 1 },
        uShell: { value: 0 },
      },
      defines: { LITE: 1 },
      vertexShader: leafVertex,
      fragmentShader: leafFragment,
      side: THREE.DoubleSide,
      alphaToCoverage: true,
    });
    this.farLeafMat = mat;
    // Three kinds of leaf below, so no two read as copies: younger, fuller, more deeply lobed.
    const variants = [
      { ...LEAF, R0: 37, lobes: 9, bend: 0.13, phase: 1.3, cup: 7, pleat: 2.6 },
      { ...LEAF, R0: 46, lobes: 11, bend: 0.07, phase: 2.6, cup: 9.5, pleat: 3.0, teeth: 8 },
      { ...LEAF, R0: 32, lobes: 7, bend: 0.1, phase: 4.1, cup: 6, pleat: 2.2, teeth: 10, sinus: -Math.PI / 2 - 0.3 },
    ].map((L) => {
      const m = mat.clone();
      m.uniforms = { ...mat.uniforms, uR0: { value: L.R0 }, uLobes: { value: L.lobes }, uBend: { value: L.bend }, uBendPhase: { value: L.phase }, uTeeth: { value: L.teeth }, uSinus: { value: L.sinus } };
      return { L, geo: leafGeometry(L, 56, 136), mat: m };
    });
    this.farVariants = variants;
    const farBeads = [];
    const spots = [
      [-66, -14, 30, 1.05, 2.1, 0.12],
      [70, -18, -12, 1.12, -0.6, -0.1],
      [-48, -26, -52, 0.95, 0.4, 0.15],
      [56, -30, 52, 1.0, 3.6, -0.12],
      [8, -34, 70, 1.1, 1.2, 0.1],
      [-20, -40, -78, 1.15, -1.9, -0.08],
      [96, -44, 34, 0.9, 2.8, 0.14],
      [-98, -40, -24, 0.95, -2.6, -0.1],
    ];
    for (let si = 0; si < spots.length; si++) {
      const [x, y, z, s, ry, tilt] = spots[si];
      const V = variants[si % 3];
      const m = new THREE.Mesh(V.geo, V.mat);
      m.position.set(x, y, z);
      m.rotation.set(tilt, ry, -tilt * 0.6);
      m.scale.setScalar(s);
      far.add(m);
      m.updateMatrixWorld();
      for (let i = 0; i < 4; i++) {
        const phi = rnd() * TAU, rho = 6 + rnd() * (V.L.R0 - 14), r = 0.6 + rnd() * 1.2;
        const lx = rho * Math.cos(phi), lz = rho * Math.sin(phi);
        const p = new THREE.Vector3(lx, leafHeight(lx, lz, V.L) + r + 0.6, lz).applyMatrix4(m.matrixWorld);
        farBeads.push({ c: p, r: r * s, kind: 2, leafY: p.y - r });
      }
    }
    this.farBeadMat = this.beadMat.clone();
    this.farBeadMat.defines = { FAR_BEAD: 1 };
    this.farBeadMat.uniforms = { ...this.beadMat.uniforms, uSchlieren: { value: 0 }, uDust: { value: 0 }, uSkin: { value: 0 }, uMirror: { value: 0 } };
    far.add(this.beadInstances(farBeads, this.farBeadMat));

    const vert = meshVertex;
    const lit = (c1, c2, noise) =>
      new THREE.ShaderMaterial({ uniforms: { ...this.u, uExpo: this.farExpo, uColor: { value: sceneColor(c1) }, uColor2: { value: sceneColor(c2) }, uNoise: { value: noise } }, vertexShader: vert, fragmentShader: litFragment });
    const soil = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), lit(0x3a3348, 0x4a4058, 0.08));
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = -78;
    far.add(soil);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(132, 8, 20, 160), lit(0xc79a84, 0xb98a78, 0.05));
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(18, -52, 8);
    far.add(rim);
    this.soil = soil;

    // The First Morning's side views: the yard behind the plant, ray-traced on a sphere round the eye
    // (the same yard the beads refract), the pot's body below its rim and the soil inside it. Shown
    // only by setMorning(true); the hub keeps its soil plane.
    const yard = new THREE.Group();
    yard.visible = false;
    this.yard = yard;
    far.add(yard);
    this.yardSky = new THREE.Mesh(
      new THREE.SphereGeometry(2400, 48, 24),
      new THREE.ShaderMaterial({ uniforms: this.u, defines: { MORNING: 1 }, vertexShader: meshVertex, fragmentShader: yardFragment, side: THREE.BackSide, depthWrite: false }),
    );
    this.yardSky.renderOrder = -10;
    this.yardSky.frustumCulled = false;
    yard.add(this.yardSky);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(129, 104, 190, 96, 1, true), lit(0xc79a84, 0xa87866, 0.05));
    pot.position.set(18, -52 - 95, 8);
    yard.add(pot);
    const potSoil = new THREE.Mesh(new THREE.CircleGeometry(127, 64), lit(0x3a3348, 0x4a4058, 0.08));
    potSoil.rotation.x = -Math.PI / 2;
    potSoil.position.set(18, -78, 8);
    yard.add(potSoil);

    // The backdrop: a plane far below in the mid layer that shows the blurred far layer.
    this.farTarget = null;
    this._hasFar = false;
    this.backdropMat = new THREE.ShaderMaterial({
      uniforms: {
        tFar: { value: null },
        uMainVP: { value: new THREE.Matrix4() },
        uShade: { value: 0 },
        uShadeCol: { value: new THREE.Color(0.12, 0.1, 0.17) },
        uFarUvScale: { value: new THREE.Vector2(1, 1) },
        uFarUvMin: { value: new THREE.Vector2(0, 0) },
        uFarUvMax: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: meshVertex,
      fragmentShader: backdropFragment,
      depthWrite: false,
    });
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), this.backdropMat);
    this.backdrop.rotation.x = -Math.PI / 2;
    this.backdrop.position.y = -90;
    this.backdrop.renderOrder = -10;
    this.scene.add(this.backdrop);
    // The same backdrop on a sphere round the eye, for views that look up across the leaf (The First
    // Morning). It shows the same blurred far layer at the same place on screen, so where both cover
    // a pixel nothing changes.
    const skyMat = this.backdropMat.clone();
    skyMat.uniforms = this.backdropMat.uniforms;
    skyMat.side = THREE.BackSide;
    this.backdropSky = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 16), skyMat);
    this.backdropSky.renderOrder = -11;
    this.backdropSky.frustumCulled = false;
    this.backdropSky.visible = false;
    this.scene.add(this.backdropSky);
  }

  // The First Morning's side views: the yard and the pot's body in the far layer, the yard in what
  // the beads and the brass see. Off, the Garden is the hub exactly.
  setMorning(on) {
    this.morning = on;
    for (const m of [this.beadMat, this.mergeMat, this.farBeadMat, this.brassMat, this.faceMat]) {
      if (!m) continue;
      const had = Boolean(m.defines?.MORNING);
      if (had !== Boolean(on)) {
        m.defines = { ...(m.defines || {}) };
        if (on) m.defines.MORNING = 1;
        else delete m.defines.MORNING;
        m.needsUpdate = true;
      }
    }
    this.yard.visible = on;
    this.soil.visible = !on;
    // The backdrop's sphere is for the morning's views up across the leaf; the hub looks down and
    // its plane covers it, so it costs nothing there.
    this.backdropSky.visible = on;
    this.u.uYard.value = on ? 1 : 0;
    if (!on) this.u.uSit.value = 0;
    if (this.hairCones) this.hairCones.visible = on;
  }

  // Returns an array of small warmup thunks so intro.js can time-slice shader compilation
  // (1 step per frame) without stalling preroll or the hub. Temporarily toggles hidden meshes
  // (loupe, disc, leaf, shells) visible while compiling so every shader compiles cleanly, and
  // skips DepthOfField compilation + 8-FBO allocation unless this.morning is true.
  warmUpSteps(renderer = this.renderer) {
    const r = renderer ?? this.renderer;
    const p = this.pass;
    const withTarget = (fn) => {
      const prev = r.getRenderTarget();
      const rt = prev ?? this.farTarget ?? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
      if (rt !== prev) r.setRenderTarget(rt);
      try {
        fn();
      } finally {
        if (rt !== prev) {
          if (rt !== this.farTarget) rt.dispose();
          r.setRenderTarget(prev);
        }
      }
    };

    const steps = [
      // 1. Mid-layer scene (leaf, hair shells, beads, glass disc, backdrop)
      () => withTarget(() => {
        const vis = [
          [this.leaf, this.leaf.visible],
          [this.beadMesh, this.beadMesh.visible],
          [this.backdrop, this.backdrop.visible],
          [this.disc, this.disc.visible],
          [this.mergeMesh, this.mergeMesh.visible],
          [this.backdropSky, this.backdropSky.visible],
          ...(this.hairCones ? [[this.hairCones, this.hairCones.visible]] : []),
          ...this.shells.map((m) => [m, m.visible]),
        ];
        this.leaf.visible = true;
        this.beadMesh.visible = true;
        this.backdrop.visible = true;
        this.disc.visible = true;
        for (const m of this.shells) m.visible = true;
        if (this.morning) {
          this.mergeMesh.visible = true;
          this.backdropSky.visible = true;
          if (this.hairCones) this.hairCones.visible = true;
        }
        try {
          r.compile(this.scene, this.camera);
        } finally {
          for (const [obj, v] of vis) obj.visible = v;
        }
      }),
      // 2. Near-layer loupe & fingers (temporarily make loupe visible so brass/skin/nail/plaster compile!)
      () => withTarget(() => {
        const wasLoupe = this.loupe.visible;
        this.loupe.visible = true;
        try {
          r.compile(this.nearScene, this.camera);
        } finally {
          this.loupe.visible = wasLoupe;
        }
      }),
      // 3. Far-layer leaves, beads, soil & pot rim (and yard only when morning is true)
      () => withTarget(() => {
        const wasYard = this.yard.visible;
        if (this.morning) this.yard.visible = true;
        try {
          r.compile(this.farScene, this.camera);
        } finally {
          this.yard.visible = wasYard;
        }
      }),
      // 4. Composite & Gaussian blur passes (strip normal attr to match FullScreenQuad's FullscreenTriangleGeometry!)
      () => withTarget(() => {
        const mats = [
          p.material,
          p.blur.down, p.blur.gauss,
          this.blurFar.down, this.blurFar.gauss,
          this.blurNear.down, this.blurNear.gauss,
          this.blurPortal.down, this.blurPortal.gauss,
        ];
        const scene = new THREE.Scene();
        const geo = new THREE.PlaneGeometry(2, 2);
        geo.deleteAttribute('normal');
        for (const m of mats) scene.add(new THREE.Mesh(geo, m));
        try {
          r.compile(scene, _ortho);
        } finally {
          geo.dispose();
        }
      }),
    ];

    // 5. Depth of field (ONLY used by The First Morning): skip in standard intro to save 8 FBOs & ~800 ms!
    if (this.morning) {
      steps.push(() => withTarget(() => {
        const mats = [p.dof.prep, p.dof.max, p.dof.gather, p.dof.down, p.dof.post];
        const scene = new THREE.Scene();
        const geo = new THREE.PlaneGeometry(2, 2);
        geo.deleteAttribute('normal');
        for (const m of mats) scene.add(new THREE.Mesh(geo, m));
        try {
          r.compile(scene, _ortho);
        } finally {
          geo.dispose();
        }
        if (this.farTarget) {
          const { x: w, y: h } = this.size;
          p.dof.run(r, this.farTarget.texture, this.farTarget.texture, w, h, this.camera, { A: 1, focus: 50, slab: 0, maxR1080: 48 });
        }
      }));
    }
    return steps;
  }

  // Compiles every program the Garden needs synchronously (used by morning.js & non-sliced fallback).
  warmUp(renderer = this.renderer) {
    for (const step of this.warmUpSteps(renderer)) step();
  }

  // G.'s loupe: a worn brass bezel round a 15 mm glass, a little ring to hang it by, and the child's
  // fingertips holding it from the near side (-z, where the child is).
  buildLoupe() {
    const group = new THREE.Group();
    this.loupe = group;
    this.nearScene.add(group);
    const brassU = (useMap, rough) => ({
      ...this.u,
      tMap: { value: this.engraveTex ?? null },
      uUseMap: { value: useMap ? 1 : 0 },
      uRough: { value: rough },
      uGlint: { value: 0 },
      uGlintAng: { value: 0 },
      uBrass: { value: sceneColor(0xe6cb92) },
      uPatina: { value: sceneColor(0x3d3626) },
      uGlintCol: { value: new THREE.Color(3.2, 2.6, 1.9) },
    });
    this.engraveTex = engraving();
    const brass = new THREE.ShaderMaterial({ uniforms: brassU(false, 0.2), vertexShader: meshVertex, fragmentShader: brassFragment });
    this.brassMat = brass;
    const prof = [
      [15.0, -2.4], [15.5, -2.9], [18.0, -2.9], [18.7, -2.3], [18.9, -1.0], [18.9, 0.8], [18.4, 1.6], [18.2, 1.7], [15.7, 1.7], [15.25, 1.3], [15.0, 0.6],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const bezel = new THREE.Mesh(new THREE.LatheGeometry(prof, 160), brass);
    group.add(bezel);
    const faceMat = new THREE.ShaderMaterial({ uniforms: brassU(true, 0.16), vertexShader: meshVertex, fragmentShader: brassFragment });
    faceMat.uniforms.tMap.value = this.engraveTex;
    this.faceMat = faceMat;
    const face = new THREE.Mesh(new THREE.RingGeometry(15.7, 18.2, 160, 1), faceMat);
    face.rotation.x = -Math.PI / 2;
    face.position.y = 1.72;
    group.add(face);
    // The ring to hang it by, on the far side.
    const loop = new THREE.Mesh(new THREE.TorusGeometry(3.4, 1.05, 14, 40), brass);
    loop.position.set(-21.6, 0, 7.5);
    loop.rotation.set(0, 0.35, 0);
    group.add(loop);
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 3.2, 16), brass);
    lug.rotation.z = Math.PI / 2;
    lug.position.set(-19.6, 0, 6.8);
    lug.rotation.y = 0.35;
    group.add(lug);

    // The child's fingers (loupe space: glass centre at the origin, axis +y toward the eye, the child
    // toward -z, which is the bottom of the frame; +x is the frame's left). The right hand comes in
    // from the bottom right: the index finger arches over the bezel and rests its pad on the brass
    // face, a plaster round its last knuckle; the middle finger curls under the rim beside it; the
    // thumb is hidden under the glass.
    this.loupeInv = { value: new THREE.Matrix4() };
    const joints = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];
    const jointAx = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const skinU = (kind, color, thick = 5.5) => ({
      ...this.u,
      uLoupeInv: this.loupeInv,
      uSkin: { value: sceneColor(color) },
      uGlowSkin: { value: sceneColor(ORGANELLE.jellyGlow, 0.9).lerp(new THREE.Color(1.0, 0.36, 0.2), 0.45) },
      uInkCol: { value: sceneColor(0x4f5aa8) },
      uInk: { value: new THREE.Vector4(0, 0, 0, 0) },
      uJoints: { value: joints },
      uJointAx: { value: jointAx },
      uKind: { value: kind },
      uThick: { value: thick },
    });
    const skinMat = (kind, color) => new THREE.ShaderMaterial({ uniforms: skinU(kind, color), vertexShader: skinVertex, fragmentShader: skinFragment });
    // Calibrated naturalistic dawn macro skin, warm rosy keratin nail, and woven cotton bandage albedos.
    const skin = skinMat(0, 0xd2a48a);
    const nail = skinMat(1, 0xd4a89a);
    const plaster = skinMat(2, 0xc09670);
    const fingers = new THREE.Group();
    group.add(fingers);

    const weldSeam = (geo, rings, nr) => {
      const nAttr = geo.attributes.normal;
      const stride = nr + 1;
      for (let i = 0; i <= rings; i++) {
        const i0 = i * stride;
        const i1 = i0 + nr;
        const nx = nAttr.getX(i0) + nAttr.getX(i1);
        const ny = nAttr.getY(i0) + nAttr.getY(i1);
        const nz = nAttr.getZ(i0) + nAttr.getZ(i1);
        const nl = Math.hypot(nx, ny, nz) || 1;
        nAttr.setXYZ(i0, nx / nl, ny / nl, nz / nl);
        nAttr.setXYZ(i1, nx / nl, ny / nl, nz / nl);
      }
      nAttr.needsUpdate = true;
    };

    // Continuous organically tapered spline-lofted anatomical finger (smooth knuckle swells,
    // phalanx taper, ventral fingertip pad, recessed nail bed & cuticle/paronychial folds).
    const buildAnatomicalFinger = (pts, radii, mat) => {
      const vecs = pts.map((pt) => new THREE.Vector3(...pt));
      const curve = new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.45);
      // Locate exact curve parameters for PIP (pts[1]) and DIP (pts[2]) joints.
      const findParam = (target) => {
        let bestS = 0.5, bestD = Infinity;
        for (let k = 0; k <= 120; k++) {
          const s = k / 120;
          const d = curve.getPoint(s).distanceToSquared(target);
          if (d < bestD) { bestD = d; bestS = s; }
        }
        return bestS;
      };
      const sPip = findParam(vecs[1]);
      const sDip = findParam(vecs[2]);
      const sCuticle = sDip + (1 - sDip) * 0.62;
      const tipEnd = curve.getPoint(1);
      const tipTan = curve.getTangent(1).normalize();
      const tipLen = radii[3] * 0.94;

      const sampleFrame = (s) => {
        const cs = clamp(s, 0, 1);
        const p = curve.getPoint(cs);
        const T = curve.getTangent(cs).normalize();
        const U = new THREE.Vector3(0, 1, 0).addScaledVector(T, -T.y).normalize();
        // Right-handed frame (S, U, T): S = U x T, so (+dphi) x (+ds) faces outward.
        const S = new THREE.Vector3().crossVectors(U, T).normalize();
        return { p, T, U, S };
      };

      const baseRadiusAt = (s) => {
        if (s <= sPip) {
          const u = clamp(s / Math.max(sPip, 1e-4), 0, 1);
          return radii[0] + (radii[1] - radii[0]) * (u * u * (3 - 2 * u));
        }
        if (s <= sDip) {
          const u = clamp((s - sPip) / Math.max(sDip - sPip, 1e-4), 0, 1);
          return radii[1] + (radii[2] - radii[1]) * (u * u * (3 - 2 * u));
        }
        const u = clamp((s - sDip) / Math.max(1 - sDip, 1e-4), 0, 1);
        return radii[2] + (radii[3] - radii[2]) * (u * u * (3 - 2 * u));
      };

      // Evaluates the exact anatomical surface point at axial parameter s (0..1 shaft, >1 tip dome)
      // and ring angle phi (phi = PI/2 is dorsal top, -PI/2 is ventral pad), plus radial offset (mm).
      const surfacePoint = (s, phi, extraOffset = 0, includeNailRecess = true) => {
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);
        const angTop = Math.atan2(cosP, sinP); // 0 at exact dorsal crown
        const dorsal = Math.max(0, sinP);
        const ventral = Math.max(0, -sinP);

        let p, U, S, rScale = 1, capS = s;
        if (s <= 1) {
          const fr = sampleFrame(s);
          p = fr.p; U = fr.U; S = fr.S;
        } else {
          const fr = sampleFrame(1);
          const capU = clamp(s - 1, 0, 0.995);
          const ang = capU * (Math.PI * 0.5);
          // Slight ventral fullness on fingertip dome so the pad rounds naturally onto the brass bezel.
          p = tipEnd.clone().addScaledVector(tipTan, tipLen * Math.sin(ang));
          U = fr.U; S = fr.S;
          rScale = Math.pow(Math.max(Math.cos(ang), 0), 0.86);
          capS = 1 + capU * 0.14;
        }

        let r = baseRadiusAt(Math.min(s, 1));
        // Subtle bony knuckle swells at PIP & DIP and organic phalanx waist tapering between joints.
        const pipSw = Math.exp(-Math.pow((s - sPip) / 0.082, 2));
        const dipSw = Math.exp(-Math.pow((s - sDip) / 0.072, 2));
        const midWaist = Math.exp(-Math.pow((s - (sPip + sDip) * 0.5) / 0.075, 2));
        r += (0.32 * pipSw + 0.24 * dipSw) * (0.72 + 0.28 * dorsal) - 0.18 * midWaist;
        // Fleshy ventral fingertip pulp pad beneath the distal phalanx.
        const padZone = smooth(sDip + 0.03, 0.90, Math.min(s, 1)) * (1 - smooth(1.0, 1.85, s));
        r += 0.40 * padZone * Math.pow(ventral, 1.35);
        // Slightly flatter dorsal bridge than ventral cushion.
        r -= 0.14 * dorsal * dorsal * (1 - 0.5 * pipSw);

        if (includeNailRecess && dorsal > 0.15) {
          // Shallow recessed nail bed bordered by soft proximal cuticle & lateral paronychial folds.
          const inBed = smooth(sCuticle + 0.006, sCuticle + 0.030, capS) * (1 - smooth(0.42, 0.58, Math.abs(angTop))) * (1 - smooth(1.03, 1.09, capS));
          const cuticleLip = Math.exp(-Math.pow((capS - (sCuticle - 0.004)) / 0.014, 2)) * (1 - smooth(0.40, 0.62, Math.abs(angTop)));
          const sideFold = smooth(sCuticle + 0.004, sCuticle + 0.028, capS) * (1 - smooth(1.03, 1.09, capS)) * Math.exp(-Math.pow((Math.abs(angTop) - 0.52) / 0.10, 2));
          r += -0.32 * inBed + 0.14 * cuticleLip + 0.11 * sideFold;
        }

        const rx = (r * 1.07 + extraOffset) * rScale;
        const ry = (r * 0.89 + extraOffset) * rScale;
        return p.clone().addScaledVector(S, cosP * rx).addScaledVector(U, sinP * ry);
      };

      const NL = 52, NT = 8, NR = 36;
      const rings = NL + NT;
      const pos = [], uvs = [], idxArr = [];
      for (let i = 0; i <= rings; i++) {
        const s = i <= NL ? i / NL : 1 + (i - NL) / NT;
        const v = i / rings;
        for (let j = 0; j <= NR; j++) {
          const u = j / NR;
          const phi = -Math.PI * 0.5 + u * TAU;
          const pt = surfacePoint(s, phi, 0, true);
          pos.push(pt.x, pt.y, pt.z);
          uvs.push(u, v);
        }
      }
      const stride = NR + 1;
      for (let i = 0; i < rings; i++) {
        const r0 = i * stride, r1 = (i + 1) * stride;
        for (let j = 0; j < NR; j++) {
          const a = r0 + j, b = r0 + j + 1, c = r1 + j + 1, d = r1 + j;
          idxArr.push(a, b, d, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idxArr);
      geo.computeVertexNormals();
      weldSeam(geo, rings, NR);
      const mesh = new THREE.Mesh(geo, mat);
      fingers.add(mesh);
      return { mesh, curve, sPip, sDip, sCuticle, surfacePoint };
    };

    // ONE conformal beveled woven-cotton adhesive bandage hugging the index finger contour
    // with integrated subtle dorsal pad cushion relief (zero floating cylinder or sphere!).
    const buildConformalBandage = (finger, s0, s1, mat) => {
      const NR = 40, NV = 20;
      const pos = [], uvs = [], idxArr = [];
      for (let iv = 0; iv <= NV; iv++) {
        const v = iv / NV;
        const s = s0 + (s1 - s0) * v;
        const bevel = smooth(0, 0.12, v) * smooth(0, 0.12, 1 - v);
        for (let j = 0; j <= NR; j++) {
          const u = j / NR;
          // Seam at u=0/1 sits at ventral underside (-PI/2); u=0.5 lies centered on dorsal knuckle (+PI/2).
          const phi = -Math.PI * 0.5 + u * TAU;
          // Soft integrated dorsal pad cushion relief inside the same continuous fabric strip.
          const pdx = (u - 0.5) / 0.135;
          const pdy = (v - 0.5) / 0.29;
          const qx = Math.max(Math.abs(pdx) - 0.55, 0);
          const qy = Math.max(Math.abs(pdy) - 0.45, 0);
          const padDist = Math.hypot(qx, qy);
          const inPad = 1 - smooth(0.08, 0.40, padDist);
          const offset = 0.025 + 0.23 * bevel + 0.30 * inPad * bevel;
          const pt = finger.surfacePoint(s, phi, offset, false);
          pos.push(pt.x, pt.y, pt.z);
          uvs.push(u, v);
        }
      }
      const stride = NR + 1;
      for (let iv = 0; iv < NV; iv++) {
        const r0 = iv * stride, r1 = (iv + 1) * stride;
        for (let j = 0; j < NR; j++) {
          const a = r0 + j, b = r0 + j + 1, c = r1 + j + 1, d = r1 + j;
          idxArr.push(a, b, d, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idxArr);
      geo.computeVertexNormals();
      weldSeam(geo, NV, NR);
      const mesh = new THREE.Mesh(geo, mat);
      fingers.add(mesh);
      return mesh;
    };

    // Gently curved anatomical nail plate conforming to the dorsal curvature and tucked cleanly
    // beneath the proximal cuticle & lateral paronychial skin folds (short, rounded child's nail).
    const buildCurvedNail = (finger, sStart, sEnd, halfArc, mat) => {
      const NU = 18, NV = 14;
      const pos = [], uvs = [], idxArr = [];
      for (let iv = 0; iv <= NV; iv++) {
        const v = iv / NV; // 0 proximal cuticle base -> 1 distal free edge
        // Organic rounded short-oval nail outline (narrower at cuticle & free edge corners).
        const arcW = halfArc * (0.72 + 0.30 * Math.pow(Math.sin(v * Math.PI), 0.55));
        for (let iu = 0; iu <= NU; iu++) {
          const u = iu / NU;
          const nx = u * 2 - 1; // -1..1 across nail width
          const sProx = sStart + 0.016 * nx * nx;
          const sDist = sEnd - 0.026 * nx * nx;
          const s = sProx + (sDist - sProx) * v;
          const phi = Math.PI * 0.5 + nx * arcW;
          // Tuck proximal base & lateral edges cleanly beneath the surrounding cuticle/nail folds.
          const proxTuck = smooth(0, 0.24, v);
          const sideTuck = 1 - smooth(0.62, 1.0, Math.abs(nx));
          const tipBevel = 1 - 0.42 * smooth(0.80, 1.0, v);
          const arch = 0.06 * (1 - nx * nx);
          const offset = -0.10 + (0.24 * sideTuck + arch) * proxTuck * tipBevel;
          const pt = finger.surfacePoint(s, phi, offset, true);
          pos.push(pt.x, pt.y, pt.z);
          uvs.push(u, v);
        }
      }
      const stride = NU + 1;
      for (let iv = 0; iv < NV; iv++) {
        const r0 = iv * stride, r1 = (iv + 1) * stride;
        for (let iu = 0; iu < NU; iu++) {
          const a = r0 + iu, b = r0 + iu + 1, c = r1 + iu + 1, d = r1 + iu;
          idxArr.push(a, b, d, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idxArr);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      fingers.add(mesh);
      return mesh;
    };

    // Index: knuckle (out of frame), arching up over the middle joint, down onto the brass face.
    const idx = [[-46, 3, -60], [-31, 13.5, -39], [-19.5, 11.5, -24.5], [-11.0, 7.0, -14.2]];
    const idxFinger = buildAnatomicalFinger(idx, [6.3, 5.85, 5.35, 4.75], skin);
    // Middle: lower, from further round, curling in under the rim below the index.
    const mdl = [[-27, -11, -66], [-19, -6.5, -44], [-14, -8, -31], [-9.5, -6.5, -22.5]];
    const mdlFinger = buildAnatomicalFinger(mdl, [6.5, 6.05, 5.55, 4.9], skin);
    // Joints for the creases: index PIP and DIP, middle PIP and DIP.
    [[idx, 1], [idx, 2], [mdl, 1], [mdl, 2]].forEach(([c, i], k) => {
      joints[k].set(c[i][0], c[i][1], c[i][2], 5.6);
      jointAx[k].set(c[i + 1][0] - c[i - 1][0], c[i + 1][1] - c[i - 1][1], c[i + 1][2] - c[i - 1][2]).normalize();
    });
    // Conformal woven adhesive strip wrapping cleanly around the index finger's last knuckle.
    buildConformalBandage(idxFinger, idxFinger.sDip - 0.082, idxFinger.sDip + 0.048, plaster);
    // Short, naturally curved child's fingernails tucked beneath soft cuticle folds.
    buildCurvedNail(idxFinger, idxFinger.sCuticle - 0.004, 1.15, 0.45, nail);
    buildCurvedNail(mdlFinger, mdlFinger.sCuticle - 0.004, 1.13, 0.45, nail);
    // Keep finger skin pure warm translucent dawn flesh (no bruise-like ink smudge under near DoF).
    skin.uniforms.uInk.value.set(0, 0, 0, 0);
    this.fingers = fingers;
    for (const o of group.children) o.renderOrder = 2;
  }

  buildPortal() {
    this.portalCam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 3000);
    this.portalCam.up.set(0, 0, 1);
    this.portalTarget = null;
    this.glassMat = new THREE.ShaderMaterial({
      uniforms: {
        ...this.u,
        tPortal: { value: null },
        tPortalBlur: { value: null },
        uBlurMix: { value: 0 },
        uM: { value: 1 },
        uRectC: { value: new THREE.Vector2() },
        uRectS: { value: new THREE.Vector2(512, 512) },
        uDiscR: { value: 200 },
        uBarrel: { value: 0.08 },
        uFringe: { value: 0.012 },
        uVignette: { value: 0.12 },
        uC: { value: new THREE.Vector2() },
        uPortalUvScale: { value: new THREE.Vector2(1, 1) },
        uPortalUvMin: { value: new THREE.Vector2(0, 0) },
        uPortalUvMax: { value: new THREE.Vector2(1, 1) },
        uPortalBlurUvScale: { value: new THREE.Vector2(1, 1) },
        uPortalBlurUvMin: { value: new THREE.Vector2(0, 0) },
        uPortalBlurUvMax: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: meshVertex,
      fragmentShader: glassFragment,
    });
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(LOUPE.R + 0.3, 128), this.glassMat);
    this.disc.renderOrder = 20;
    this.scene.add(this.disc);
  }

  setSize(w, h) {
    w = Math.max(1, Math.floor(w));
    h = Math.max(1, Math.floor(h));
    this.size.set(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this._hasFar = false;
    // Far & half-res dive targets (half res), near target (samples: 0, Gaussian-blurred),
    // and fixed capped portalTarget (<= 1024x1024, samples: 0) allocated ONCE here so
    // dive-sink / dive-push / dive-skin perform ZERO runtime FBO reallocations.
    const fw = Math.max(1, Math.ceil(w / 2)), fh = Math.max(1, Math.ceil(h / 2));
    const pw = Math.max(64, Math.min(w, 1024)), ph = Math.max(64, Math.min(h, 1024));
    if (!this.farTarget) {
      this.farTarget = new THREE.WebGLRenderTarget(fw, fh, { type: THREE.HalfFloatType, samples: 0 });
      this.nearTarget = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 0 });
      this.portalTarget = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: 0 });
      this.midLow = new THREE.WebGLRenderTarget(fw, fh, { type: THREE.HalfFloatType, samples: 0 });
    } else {
      this.farTarget.setSize(fw, fh);
      this.nearTarget.setSize(w, h);
      this.portalTarget.setSize(pw, ph);
      this.midLow.setSize(fw, fh);
    }
    this.blurFar?.preallocate(fw, fh);
    this.blurNear?.preallocate(w, h);
    this.blurPortal?.preallocate(pw, ph);
    this.pass?.blur?.preallocate(w, h);
  }

  // Where the loupe sits and which way it faces: toward the eye, tilted 8 degrees toward the child.
  placeLoupe() {
    const g = this.loupe;
    const n = _n.copy(this.camera.position).sub(this.loupePos).normalize();
    n.z -= TILT8;
    n.normalize();
    const x = _x.crossVectors(n, _Z).normalize();
    const z = _z.crossVectors(x, n);
    g.matrix.makeBasis(x, n, z).setPosition(this.loupePos);
    g.matrix.decompose(g.position, g.quaternion, g.scale);
    g.updateMatrixWorld(true);
    this.loupeInv.value.copy(g.matrixWorld).invert();
    // The glass sits in the bezel's seat; the disc in the mid layer copies its pose.
    this.disc.position.copy(this.loupePos).addScaledVector(n, -0.4);
    this.disc.quaternion.setFromRotationMatrix(_m4.makeBasis(x, _y.copy(z).negate(), n));
  }

  // Thin-lens optics of the loupe seen from the eye (story §6.3, shot 4). H: eye above the bead
  // plane; d: glass above it. M = m H / (H + (m - 1) d), m = f / (f - d). The image flips where the
  // denominator crosses zero (about 36 mm at H = 117), where the real image passes the eye.
  computeOptics() {
    const o = this.optics;
    const f = LOUPE.f;
    const H = Math.max(this.camera.position.y - B.y, 1);
    const d = clamp(this.loupePos.y - B.y, 0.5, H - 0.5);
    let M;
    if (Math.abs(f - d) < 1e-3) M = H / d;
    else {
      const m = f / (f - d);
      const den = H + (m - 1) * d;
      M = Math.abs(den) < 1e-6 ? 30 : (m * H) / den;
    }
    if (!Number.isFinite(M)) M = 30;
    M = Math.sign(M || 1) * Math.min(Math.abs(M), 30);
    const disc = H * H - 4 * H * f;
    const dFlip = disc > 0 ? (H - Math.sqrt(disc)) / 2 : f;
    let blur = 14 * smooth(0.03 * f, 0.25 * f, Math.abs(d - 0.92 * f));
    if (d > dFlip) blur = 14 + (6 - 14) * smooth(dFlip, LOUPE.max, d);
    o.d = d;
    o.dFlip = dFlip;
    o.M = this.portalM ?? M;
    o.blurPx = this.focusBlur ?? blur;
    o.flip = o.M < 0;
    // The disc on screen: centre and radius in drawing-buffer pixels.
    const cam = this.camera;
    const c = _p.copy(this.loupePos).project(cam);
    o.discC.set((c.x * 0.5 + 0.5) * this.size.x, (c.y * 0.5 + 0.5) * this.size.y);
    const dist = Math.max(cam.position.distanceTo(this.loupePos), 0.01);
    const ang = Math.atan(LOUPE.R / dist);
    const pxPerTan = this.size.y / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    o.discR = Math.tan(Math.min(ang, 1.5)) * pxPerTan;
    return o;
  }

  // Screen position (drawing-buffer px) of a world point through the main camera.
  // Screen position (drawing-buffer px) of a world point through the main camera. Allocates nothing.
  toScreen(p, out = _s2) {
    const v = _p.copy(p).project(this.camera);
    return out.set((v.x * 0.5 + 0.5) * this.size.x, (v.y * 0.5 + 0.5) * this.size.y);
  }

  // Is bead i centred in the glass (within 0.15 of its radius, after magnification)?
  beadCentred(i) {
    const o = this.optics;
    const s = this.toScreen(this.beads[i].c);
    return s.distanceTo(o.discC) * Math.abs(o.M) <= 0.15 * o.discR;
  }

  // The bead nearest the glass's axis (in the magnified view), or -1.
  beadInGlass() {
    const o = this.optics;
    let best = -1, bd = Infinity;
    for (let i = 0; i < this.beads.length; i++) {
      const dd = this.toScreen(this.beads[i].c).distanceTo(o.discC) * Math.abs(o.M);
      if (dd < bd && dd < o.discR) {
        bd = dd;
        best = i;
      }
    }
    return best;
  }

  setRim(i, v) {
    const a = this.beadMesh.geometry.attributes.aBead;
    a.setZ(i, v);
    a.needsUpdate = true;
  }

  update(real) {
    this.time += real;
    const u = this.u;
    u.uTime.value = this.time;
    u.uSkyOcc.value = this.skyOcc;
    u.uExpo.value = this.expo;
    this.farExpo.value = this.expo * this.farGain;
    const cam = this.camera;
    const focus = Math.max(this.focus, 0.05);
    cam.near = clamp(0.05 * focus, 0.02, 2);
    cam.far = 3000;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const pxPerTan = this.size.y / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.beadMat.uniforms.uPxAngle.value = 1 / pxPerTan;
    this.beadMat.uniforms.uSchlieren.value = this.schlieren;
    this.beadMat.uniforms.uSkin.value = this.skin;
    this.beadMat.uniforms.uMirror.value = this.mirror;
    // The leaf's analytic defocus (mm at the leaf per unit of |1 - z/focus|).
    this.leafMat.uniforms.uFocus.value = focus;
    this.leafMat.uniforms.uPupil.value = this.leafPupil ?? this.pupil;
    if (this.loupeOn) this.placeLoupe();
    this.loupe.visible = this.loupeOn;
    this.disc.visible = this.loupeOn;
    this.computeOptics();
    this.faceMat.uniforms.uGlint.value = Math.sin(Math.PI * clamp(this.glint, 0, 1)) * 1.0;
    this.faceMat.uniforms.uGlintAng.value = -Math.PI / 2 - 1.3 + 2.6 * clamp(this.glint, 0, 1);
  }

  // Circle of confusion (px at the current resolution) for something `z` mm from the eye.
  coc(z) {
    const pxPerTan = this.size.y / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    return this.pupil * pxPerTan * Math.abs(1 / Math.max(z, 0.1) - 1 / Math.max(this.focus, 0.1));
  }

  // Everything the composer's frame needs before it renders the mid layer: the far layer blurred,
  // the image in the glass, and the near layer blurred.
  prerender(renderer) {
    this.setMidVisible(true);
    const cam = this.camera;
    const { x: w, y: h } = this.size;
    const prevTarget = renderer.getRenderTarget();
    const prevAuto = renderer.autoClear;
    renderer.autoClear = true;

    const o = this.optics;
    const far2 = Math.max(o.discC.x, w - o.discC.x) ** 2 + Math.max(o.discC.y, h - o.discC.y) ** 2;
    this.covered = this.loupeOn && o.discR > 1 && far2 < (o.discR * 0.985) ** 2;

    // Camera distance to tear bead centre & surface gap for aggressive dive occlusion skipping.
    const distToB = cam.position.distanceTo(B);
    const gap = distToB - BEAD_R;
    const halfV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const tanDiag = halfV * Math.hypot(1, cam.aspect);
    const sinDiag = tanDiag / Math.hypot(1, tanDiag);
    const beadFillsFrame = !this.morning && this.glass.on > 0 && distToB > 0 && (BEAD_R / distToB) > sinDiag * 1.03;

    // Far layer: skip completely once leaf + tear bead occlude 100% of screen (keep last blurred target).
    const skipFar = this._hasFar && !this.morning && (this.covered || this.glass.on > 0);
    this.backdropSky.position.copy(cam.position);
    if (this.morning) this.yardSky.position.copy(cam.position);
    if (!skipFar) {
      const farZ = cam.position.y - (-35);
      renderer.setRenderTarget(this.farTarget);
      renderer.render(this.farScene, cam);
      // The backdrop is blurred as by a wider aperture than the eye's, the way a macro lens isolates
      // its subject: the leaf in front stays the clear one.
      const farSigma = this.farSigma1080 != null ? (this.farSigma1080 * (h / 1080)) / 2 : (this.coc(farZ) * 2.2 / 2.4 + 1.2 * (h / 1080)) / 2;
      const farTex = this.blurFar.run(renderer, this.farTarget.texture, this.farTarget.width, this.farTarget.height, farSigma);
      const bu = this.backdropMat.uniforms;
      bu.tFar.value = farTex;
      bu.uFarUvScale.value.copy(this.blurFar.uvScale);
      bu.uFarUvMin.value.copy(this.blurFar.uvMin);
      bu.uFarUvMax.value.copy(this.blurFar.uvMax);
      this._hasFar = true;
    }
    this.backdropMat.uniforms.uMainVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.backdropMat.uniforms.uShade.value = this.shadeTop;

    // Hide lower hair shells [0..4] once camera is within 25 mm of the bead (where shellFragment
    // discards them anyway), hide top shell [5] during close blurred dive push (gap < 3.2), and
    // hide leaf & backdrop once the tear bead fills 100% of all four screen corners.
    const hideLowerShells = !this.morning && distToB < 25;
    const hideTopShell = !this.morning && this.glass.on > 0 && gap < 3.2;
    const hideLeaf = beadFillsFrame;
    this.leaf.visible = !hideLeaf;
    this.backdrop.visible = !hideLeaf;
    for (let i = 0; i < this.shells.length; i++) {
      this.shells[i].visible = i < 5 ? !(hideLowerShells || hideLeaf) : !(hideTopShell || hideLeaf);
    }

    // The glass: the mid layer drawn again from the eye, magnified, into a dynamic sub-viewport of
    // the pre-allocated fixed portalTarget (ZERO per-frame FBO reallocations during dive-sink!).
    if (this.loupeOn && o.discR > 1 && this.portalTarget) {
      const mg = 0.06 * o.discR + 4;
      const x0 = Math.max(o.discC.x - o.discR - mg, 0), x1 = Math.min(o.discC.x + o.discR + mg, w);
      const y0 = Math.max(o.discC.y - o.discR - mg, 0), y1 = Math.min(o.discC.y + o.discR + mg, h);
      const rw = Math.max(x1 - x0, 8), rh = Math.max(y1 - y0, 8);
      const pw = this.portalTarget.width, ph = this.portalTarget.height;
      const scale = Math.min(1, pw / rw, ph / rh);
      const Sx = Math.min(pw, Math.max(64, Math.ceil((rw * scale) / 16) * 16));
      const Sy = Math.min(ph, Math.max(64, Math.ceil((rh * scale) / 16) * 16));
      const pc = this.portalCam;
      pc.position.copy(cam.position);
      pc.quaternion.copy(cam.quaternion);
      pc.fov = cam.fov;
      pc.aspect = w / h;
      pc.near = cam.near;
      pc.far = cam.far;
      const aM = Math.abs(o.M);
      const rcx = (x0 + x1) / 2 - o.discC.x, rcy = (y0 + y1) / 2 - o.discC.y;
      const sx = o.discC.x + rcx / o.M, sy = o.discC.y + rcy / o.M;
      const ww = rw / aM, wh = rh / aM;
      pc.setViewOffset(w, h, sx - ww / 2, h - sy - wh / 2, ww, wh);
      pc.updateMatrixWorld();
      this.disc.visible = false;
      this.portalTarget.viewport.set(0, 0, Sx, Sy);
      this.portalTarget.scissor.set(0, 0, Sx, Sy);
      this.portalTarget.scissorTest = true;
      renderer.setRenderTarget(this.portalTarget);
      renderer.render(this.scene, pc);
      this.disc.visible = true;
      const gu = this.glassMat.uniforms;
      gu.tPortal.value = this.portalTarget.texture;
      gu.uPortalUvScale.value.set(Sx / pw, Sy / ph);
      gu.uPortalUvMin.value.set(0.5 / pw, 0.5 / ph);
      gu.uPortalUvMax.value.set((Sx - 0.5) / pw, (Sy - 0.5) / ph);
      // The focus blur, in portal pixels (reading only the active [0..Sx, 0..Sy] sub-viewport).
      const blurPx = o.blurPx * (h / 1080);
      const sigma = (blurPx / 2) * (Sx / rw);
      gu.tPortalBlur.value = this.blurPortal.run(renderer, this.portalTarget.texture, Sx, Sy, sigma, pw, ph);
      gu.uPortalBlurUvScale.value.copy(this.blurPortal.uvScale);
      gu.uPortalBlurUvMin.value.copy(this.blurPortal.uvMin);
      gu.uPortalBlurUvMax.value.copy(this.blurPortal.uvMax);
      gu.uBlurMix.value = sigma > 0.35 ? 1 : 0;
      gu.uM.value = o.M;
      gu.uRectC.value.set(rcx, rcy);
      gu.uRectS.value.set(rw, rh);
      gu.uDiscR.value = o.discR;
      gu.uC.value.copy(o.discC);

      // Near layer: brass and fingers, blurred by their circle of confusion.
      const cc = renderer.getClearColor(_col), ca = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(this.nearTarget);
      renderer.render(this.nearScene, cam);
      renderer.setClearColor(cc, ca);
      // A smaller aperture for the brass and the fingers than the eye's own: they stay soft, but
      // the bezel keeps its form and the plaster stays legible while the eye is on the bead.
      const nz = cam.position.distanceTo(this.loupePos);
      const nearSigma = Math.min((this.coc(nz) * 0.5) / 2.4, 60 * (h / 1080));
      this.nearTexture = this.blurNear.run(renderer, this.nearTarget.texture, w, h, nearSigma);
    } else this.nearTexture = null;

    // The blurred push (the glass giving up): start half-res midLow earlier (> 1.2 px sigma) and
    // reuse the pre-allocated midLow target (zero mid-dive FBO allocations).
    this.useMidLow = this.glass.on > 0 && this.midSigma * (h / 1080) > 1.2;
    if (this.useMidLow && this.midLow) {
      renderer.setRenderTarget(this.midLow);
      renderer.render(this.scene, cam);
    }
    if (this.covered) this.setMidVisible(false);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAuto;
  }

  // Shows or hides everything of the mid layer but the glass's disc.
  setMidVisible(on) {
    this.midHidden = !on;
    this.leaf.visible = on;
    for (const m of this.shells) m.visible = on;
    this.beadMesh.visible = on;
    this.backdrop.visible = on;
  }

  dispose() {
    const all = [this.scene, this.farScene, this.nearScene];
    for (const s of all)
      s.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
    this.engraveTex.dispose();
    this.farTarget?.dispose();
    this.nearTarget?.dispose();
    this.portalTarget?.dispose();
    this.midLow?.dispose();
    this.blurFar.dispose();
    this.blurNear.dispose();
    this.blurPortal.dispose();
    this.pass.dispose();
  }
}

const TILT8 = Math.tan(THREE.MathUtils.degToRad(8));
const _Z = new THREE.Vector3(0, 0, 1);
const _n = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _p = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _s2 = new THREE.Vector2();
const _col = new THREE.Color();
const _ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const _m4b = new THREE.Matrix4();
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _v3c = new THREE.Vector3();
