import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clock, createCellShape, syncShape, setDent, dentShift, flowPoint, organicMaterial, mulberry32, MAX_DENTS, FLOW_GLSL, BODY_WARP_GLSL } from './materials.js';
import { envUniforms } from './env-state.js';
import { CELL_KIND } from './cellpass.js';
import { ORGANELLE } from './palette.js';

export { CELL_KIND };

// The cell. One unit is one micrometre: an E. coli-like Gram-negative rod, 1 µm wide and 2 µm long,
// that has lost its peptidoglycan wall, so nothing holds its shape and it flows. It keeps its outer
// membrane, the periplasm and the inner membrane.
//
// The cell itself (membranes, cytoplasm, nucleoid, plasmid, granules, the TCA cycle, glycolysis,
// the receptor patch, vesicles) is drawn by CellPass as one volume; a Bacterium IS its CellPass
// descriptor (body, shape, kind, R, H, tint, volume). What is better as meshes lives here: the
// membrane protein complexes, flagellar motors and flagella, polysomes, free proteins, and evolved
// anatomical structures (T6SS spear, Type IV pili, thylakoids, carboxysomes, magnetosomes, gas
// vesicles, endosymbionts, extra lateral flagella).
//
// Everything is placed in REFERENCE body space (capsule R = 0.5, core half-length H = 0.5 along +Z,
// +Z the front pole), which is also where game logic lives.

const Z = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);
const DEFAULT_SHEAR = new THREE.Vector3(0.68, 0.56, 0.47).normalize();
const DEFAULT_ENV_BREATH = { value: 0.5 };
const DEFAULT_ENV_PULSE = { value: 0.0 };
const _vp4 = new THREE.Vector4();
const _sharedViewport = { value: new THREE.Vector2(1280, 720) };
function syncRibbonViewport(renderer) {
  if (renderer?.getCurrentViewport) {
    renderer.getCurrentViewport(_vp4);
    if (_vp4.z > 0 && _vp4.w > 0) _sharedViewport.value.set(_vp4.z, _vp4.w);
  }
}
export const R_INNER = 0.42;
export const BODY = { R: 0.5, H: 0.5, R_INNER };
const OM_GAP = 0.08; // outer membrane sits this far outside the inner one
const MOTOR_REACH = 0.13; // inner membrane to the top of the hook

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();
const _wq = new THREE.Quaternion();
const _invQ = new THREE.Quaternion();
const _shift = new THREE.Vector3();
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

const FORM_VECTORS = {
  rod: new THREE.Vector4(1.0, 1.0, 1.0, 0.0),
  sphere: new THREE.Vector4(1.24, 1.24, 0.65, 0.0),
  sheet: new THREE.Vector4(1.48, 0.56, 1.05, 0.0),
  tendril: new THREE.Vector4(0.68, 0.68, 1.48, 1.0),
};

// Keep Early-Z enabled on opaque cell geometry (nearFade: false by default) with wet-mount
// thermal micro-tremble, directional backlit SSS, and Nomarski DIC micro-relief.
const cellMaterial = (opts) =>
  organicMaterial({
    nearFade: false,
    tremble: 0.015,
    sssStrength: 0.55,
    dicStrength: 0.25,
    bumpScale: 0.18,
    ...opts,
  });

// ------------------------------------------------------------------------------------- fast procedural geometry
// Builds lean, biologically faithful molecular meshes directly from analytical ellipsoids,
// tapered tubes, and lobed rings (<12 ms total boot, Nyquist-safe lobe resolution, welded seams).
const piece = {
  ell: (c, rx, ry, rz, lobes = 0, amp = 0) => ({ k: 'e', c, r: v3(rx, ry, rz), lobes, amp }),
  ball: (c, r) => ({ k: 'e', c, r: v3(r, r, r), lobes: 0, amp: 0 }),
  tube: (a, b, ra, rb, bulges = 0, amp = 0) => ({ k: 't', a, b, ra, rb, bulges, amp }),
  ring: (z, R, w, h, lobes = 0, amp = 0) => ({ k: 'r', z, R, w, h, lobes, amp }),
};

function weldSeamNormals(geo) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  if (!pos || !norm) return geo;
  const accum = new Map();
  const keys = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`;
    keys[i] = k;
    let sum = accum.get(k);
    if (!sum) {
      sum = [0, 0, 0];
      accum.set(k, sum);
    }
    sum[0] += norm.getX(i);
    sum[1] += norm.getY(i);
    sum[2] += norm.getZ(i);
  }
  for (let i = 0; i < pos.count; i++) {
    const s = accum.get(keys[i]);
    const inv = 1 / (Math.hypot(s[0], s[1], s[2]) || 1);
    norm.setXYZ(i, s[0] * inv, s[1] * inv, s[2] * inv);
  }
  norm.needsUpdate = true;
  return geo;
}

function cleanPart(g, keepIndex = false) {
  const out = !keepIndex && g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  if (out.attributes.uv) out.deleteAttribute('uv');
  if (!out.attributes.normal) out.computeVertexNormals();
  return out;
}

function buildPieceGeometry(pc, lump) {
  if (pc.k === 'e') {
    const maxR = Math.max(pc.r.x, pc.r.y, pc.r.z);
    // Lobed catalytic heads (ATP synthase F1 hexamer) get 14x10 to eliminate Nyquist aliasing.
    const wSeg = pc.lobes ? Math.min(16, Math.max(14, pc.lobes * 2 + 2)) : maxR >= 0.014 ? 9 : maxR >= 0.008 ? 8 : 7;
    const hSeg = pc.lobes ? 10 : maxR >= 0.011 ? 5 : 5;
    const g = new THREE.SphereGeometry(1, wSeg, hSeg);
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const invRx = 1 / Math.max(pc.r.x, 1e-5);
    const invRy = 1 / Math.max(pc.r.y, 1e-5);
    const invRz = 1 / Math.max(pc.r.z, 1e-5);
    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i), uy = pos.getY(i), uz = pos.getZ(i);
      const s = pc.lobes ? 1 + pc.amp * Math.cos(pc.lobes * Math.atan2(uy, ux)) : 1;
      const x = pc.c.x + ux * pc.r.x * s;
      const y = pc.c.y + uy * pc.r.y * s;
      const z = pc.c.z + uz * pc.r.z;
      const w = lump ? lump * Math.sin(x * 380 + 1.3) * Math.sin(y * 430 + 0.4) * Math.sin(z * 360 + 2.2) : 0;
      pos.setXYZ(i, x + ux * w, y + uy * w, z + uz * w);
      if (!pc.lobes) {
        const nx = ux * invRx, ny = uy * invRy, nz = uz * invRz;
        const invL = 1 / (Math.hypot(nx, ny, nz) || 1);
        norm.setXYZ(i, nx * invL, ny * invL, nz * invL);
      }
    }
    if (pc.lobes) {
      g.computeVertexNormals();
      weldSeamNormals(g);
    }
    return cleanPart(g, true);
  }
  if (pc.k === 't') {
    const dir = _v.subVectors(pc.b, pc.a);
    const len = dir.length();
    const mid = _w.addVectors(pc.a, pc.b).multiplyScalar(0.5);
    const maxR = Math.max(pc.ra, pc.rb);
    const radSeg = maxR >= 0.0085 ? 12 : maxR >= 0.006 ? 10 : 6;
    const hSeg = pc.bulges ? Math.min(6, pc.bulges + 2) : 1;
    const g = new THREE.CylinderGeometry(pc.rb, pc.ra, Math.max(len, 1e-4), radSeg, hSeg, !pc.bulges);
    if (pc.bulges && pc.amp) {
      const pos = g.attributes.position;
      const invLen = 1 / Math.max(len, 1e-4);
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const h = y * invLen + 0.5;
        const s = 1 + pc.amp * Math.cos(Math.PI * 2 * pc.bulges * h);
        pos.setX(i, pos.getX(i) * s);
        pos.setZ(i, pos.getZ(i) * s);
      }
      g.computeVertexNormals();
      weldSeamNormals(g);
    }
    if (len > 1e-6) {
      _q.setFromUnitVectors(Y, dir.divideScalar(len));
      _m.compose(mid, _q, _s.set(1, 1, 1));
      g.applyMatrix4(_m);
    }
    return cleanPart(g, true);
  }
  // Ring round Z axis at height pc.z: Nyquist-safe tubular segments + welded organic turbine normals.
  const tubSeg = pc.lobes ? Math.min(36, Math.max(20, pc.lobes * 2 + 4)) : 18;
  const radSeg = pc.R >= 0.03 ? 10 : 8;
  const g = new THREE.TorusGeometry(pc.R, pc.w, radSeg, tubSeg);
  const pos = g.attributes.position;
  const zScale = pc.h / Math.max(pc.w, 1e-5);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i) * zScale;
    if (pc.lobes && pc.amp) {
      const a = Math.atan2(y, x);
      const s = 1 + pc.amp * 0.55 * Math.cos(pc.lobes * a);
      const r = Math.hypot(x, y) || 1;
      const dr = (r - pc.R) * (s - 1);
      x += (x / r) * dr;
      y += (y / r) * dr;
      z *= s;
    }
    pos.setXYZ(i, x, y, z + pc.z);
  }
  g.computeVertexNormals();
  weldSeamNormals(g);
  return cleanPart(g, true);
}

function bake({ pieces, lump = 0.0012 }) {
  const parts = pieces.map((pc) => buildPieceGeometry(pc, lump));
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  if (parts.length > 1) for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

// The shapes, in each complex's local frame: origin in the middle of the inner membrane, +Z outward
// (toward the periplasm), -Z into the cytoplasm. µm, 3x life size (ribosome ~1.4x).
const SHAPES = {
  atpStator: () => ({
    pieces: [
      piece.ell(v3(0, 0, -0.034), 0.0165, 0.0165, 0.0125, 6, 0.07),
      piece.ball(v3(0.0055, 0, -0.0485), 0.0052),
      piece.ell(v3(0.0118, 0, 0), 0.0046, 0.0056, 0.0078),
      piece.tube(v3(0.0125, 0, -0.004), v3(0.0185, 0.0005, -0.022), 0.0026, 0.0024),
      piece.tube(v3(0.0185, 0.0005, -0.022), v3(0.0205, 0.001, -0.036), 0.0024, 0.0024),
      piece.tube(v3(0.0205, 0.001, -0.036), v3(0.0075, 0, -0.0485), 0.0024, 0.0026),
    ],
  }),
  atpRotor: () => ({
    pieces: [
      piece.ring(0, 0.0052, 0.0034, 0.0095, 10, 0.1),
      piece.tube(v3(0, 0, -0.005), v3(0.0008, 0.0004, -0.036), 0.0027, 0.0023),
      piece.ell(v3(0.0058, 0.001, -0.0145), 0.0043, 0.0036, 0.0034),
    ],
  }),
  atpMark: () => ({ pieces: [piece.ell(v3(0.0054, 0, 0), 0.0041, 0.0041, 0.0106)] }),
  complexI: () => ({
    pieces: [
      piece.tube(v3(-0.026, 0, 0), v3(0.03, 0.002, 0.0005), 0.0072, 0.0062, 4, 0.1),
      piece.tube(v3(-0.022, 0, -0.005), v3(-0.016, 0.003, -0.031), 0.0085, 0.0105, 2, 0.08),
      piece.ball(v3(-0.015, 0.003, -0.039), 0.0095),
    ],
  }),
  sdh: () => ({
    pieces: [
      piece.ell(v3(0, 0, 0), 0.0085, 0.0075, 0.0075),
      piece.ball(v3(0.001, 0, -0.012), 0.0065),
      piece.ell(v3(0.002, 0.001, -0.025), 0.0095, 0.0085, 0.0085),
    ],
  }),
  bo3: () => ({
    pieces: [piece.ell(v3(0, 0, 0.001), 0.0125, 0.0095, 0.008), piece.ell(v3(0.004, 0.001, 0.0115), 0.0075, 0.0068, 0.0055)],
  }),
  bd: () => ({
    pieces: [piece.ell(v3(0, 0, 0), 0.0105, 0.0085, 0.0078), piece.ball(v3(-0.003, 0.002, 0.0095), 0.0045)],
  }),
  pts: () => ({
    pieces: [
      piece.ell(v3(-0.0075, 0, 0), 0.0072, 0.0078, 0.0078),
      piece.ell(v3(0.0075, 0.0005, 0), 0.0072, 0.0078, 0.0078),
      piece.ball(v3(-0.0105, 0.002, -0.0135), 0.0052),
      piece.ball(v3(0.0108, -0.0015, -0.0135), 0.0052),
    ],
  }),
  motorRotor: () => ({
    pieces: [
      piece.ring(-0.036, 0.0436, 0.0086, 0.0155, 16, 0.06),
      piece.ring(-0.019, 0.032, 0.0055, 0.009),
      piece.ring(-0.001, 0.02, 0.0098, 0.0075, 12, 0.05),
      piece.tube(v3(0, 0, -0.004), v3(0, 0, 0.078), 0.0092, 0.0086, 3, 0.06),
      piece.tube(v3(0, 0, 0.078), v3(0.0015, 0.001, MOTOR_REACH), 0.0122, 0.0094, 2, 0.06),
    ],
  }),
  motorStator: () => ({
    pieces: [piece.ring(-0.005, 0.053, 0.0078, 0.011, 11, 0.25), piece.ring(OM_GAP, 0.019, 0.0066, 0.006)],
  }),
  ribosome: () => ({
    pieces: [
      piece.ell(v3(0, 0, 0), 0.0155, 0.0145, 0.014),
      piece.ell(v3(0.002, 0.0138, 0.001), 0.0128, 0.0088, 0.0112),
      piece.tube(v3(-0.0115, 0.006, 0.002), v3(-0.0178, 0.0128, 0.003), 0.0032, 0.0024),
    ],
  }),
};
const BAKED = new Map();
function geo(name) {
  if (!BAKED.has(name)) BAKED.set(name, bake(SHAPES[name]()));
  return BAKED.get(name);
}

// A small soft lump (free cytosolic proteins).
function lump(rng, r, { rough = 0.25, detail = 1 } = {}) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const waves = Array.from({ length: 4 }, () => ({ d: v3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(), f: 1.6 + rng() * 2.6, ph: rng() * 6.283, a: 0.4 + rng() * 0.6 }));
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i);
    let k = 1;
    for (const w of waves) k += rough * w.a * 0.5 * Math.sin(_v.dot(w.d) * w.f + w.ph);
    _v.multiplyScalar(r * k);
    pos.setXYZ(i, _v.x, _v.y, _v.z);
  }
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------------------------- layout
function randomOnCapsule(rng, r) {
  const cyl = 2 * Math.PI * r;
  const caps = 4 * Math.PI * r * r;
  if (rng() * (cyl + caps) < cyl) {
    const a = rng() * Math.PI * 2;
    const n = v3(Math.cos(a), Math.sin(a), 0);
    return { pos: n.clone().multiplyScalar(r).setZ(rng() - 0.5), normal: n };
  }
  const n = v3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1);
  while (n.lengthSq() > 1 || n.lengthSq() < 1e-3) n.set(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1);
  n.normalize();
  if (Math.abs(n.z) < 1e-3) n.z = 1e-3;
  return { pos: n.clone().multiplyScalar(r).setZ(n.z * r + Math.sign(n.z) * 0.5), normal: n };
}

function onCapsule(p, r) {
  const z = THREE.MathUtils.clamp(p.z, -0.5, 0.5);
  const normal = v3(p.x, p.y, p.z - z);
  if (normal.lengthSq() < 1e-10) normal.set(1, 0, 0);
  normal.normalize();
  return { pos: v3(0, 0, z).addScaledVector(normal, r), normal };
}

function membraneFrame(n) {
  const along = Z.clone().addScaledVector(n, -n.z);
  if (along.lengthSq() < 1e-6) along.set(1, 0, 0).addScaledVector(n, -n.x);
  along.normalize();
  return { along, round: n.clone().cross(along) };
}

function scatterOnMembrane(rng, count, taken, { minDist = 0.14, zMin = -2, zMax = 0.66 } = {}) {
  const out = [];
  for (let tries = 0; out.length < count && tries < 4000; tries++) {
    const pl = randomOnCapsule(rng, R_INNER);
    if (pl.pos.z < zMin || pl.pos.z > zMax) continue;
    if (taken.some((o) => o.distanceTo(pl.pos) < minDist)) continue;
    taken.push(pl.pos);
    pl.twist = rng() * Math.PI * 2;
    out.push(pl);
  }
  return out;
}

const FOOT = { pts: 0.017, complexI: 0.03, sdh: 0.013, bo3: 0.016, bd: 0.013, atpSynthase: 0.02 };

function fillPatch(rng, centre, kinds) {
  const { along, round } = membraneFrame(centre.normal);
  const members = [];
  for (const kind of kinds) {
    for (let tries = 0; tries < 300; tries++) {
      const rr = members.length === 0 ? 0 : 0.03 + rng() * (0.04 + tries * 0.0004);
      const a = rng() * Math.PI * 2;
      const pl = onCapsule(centre.pos.clone().addScaledVector(along, Math.cos(a) * rr).addScaledVector(round, Math.sin(a) * rr), R_INNER);
      if (members.some((m) => m.pos.distanceTo(pl.pos) < FOOT[m.kind] + FOOT[kind] + 0.006)) continue;
      pl.kind = kind;
      pl.twist = rng() * Math.PI * 2;
      members.push(pl);
      break;
    }
  }
  const extent = members.reduce((e, m) => Math.max(e, m.pos.distanceTo(centre.pos) + FOOT[m.kind]), 0);
  return { centre, members, radius: extent + 0.03 };
}

function orient(normal, twist, out) {
  out.setFromUnitVectors(Z, normal);
  return out.multiply(_q2.setFromAxisAngle(Z, twist));
}

// ------------------------------------------------------------------------------------- complexes
const MEMBRANE_REST = new THREE.Color(0x68bcae);
const REST_MIX = 0.80;
const _hsl = { h: 0, s: 0, l: 0 };
const _hslBase = { h: 0, s: 0, l: 0 };
const _hslM = MEMBRANE_REST.getHSL({ h: 0, s: 0, l: 0 });
function restColor(vivid, mix, baseHsl = _hslM) {
  vivid.getHSL(_hsl);
  let dh = _hsl.h - baseHsl.h;
  dh -= Math.round(dh);
  return new THREE.Color().setHSL((baseHsl.h + dh * (1 - mix) + 1) % 1, baseHsl.s, baseHsl.l + (_hsl.l - 0.5) * 0.12);
}
function lit(rest, vivid, glow) {
  return _c.copy(rest).lerp(vivid, Math.min(glow, 1)).multiplyScalar(1 + 0.7 * glow);
}

// One kind of membrane complex: an InstancedMesh (plus a turning rotor, and a mark on it, for ATP
// synthase and the motors), one site per instance.
export class Complexes {
  constructor(
    cell,
    places,
    {
      geo: body,
      color,
      rotorGeo,
      rotorColor,
      markGeo,
      depth = 0.05,
      glow = 0.14,
      shade = 0.08,
      spinSign = 1,
      restMix = REST_MIX,
      restBase = null,
      translucency = 0.58,
      sssStrength = 0.56,
      dicStrength = 0.26,
      bumpScale = 0.18,
    },
  ) {
    this.cell = cell;
    this.places = places;
    this.spinSign = spinSign;
    const n = places.length;
    const baseHsl = restBase !== null ? _c.setHex(restBase).getHSL(_hslBase) : _hslM;
    const mesh = (g, gl) => {
      const m = new THREE.InstancedMesh(
        g,
        cellMaterial({ glow: gl, shape: cell.shape, translucency, tremble: 0.016, sssStrength, dicStrength, bumpScale }),
        n,
      );
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.8);
      m.frustumCulled = true;
      cell.body.add(m);
      return m;
    };
    this.mesh = mesh(body, glow);
    this.vivid = places.map((_, i) => new THREE.Color(color).offsetHSL(0, 0, ((i * 0.618) % 1 - 0.5) * shade));
    this.rest = this.vivid.map((c) => restColor(c, restMix, baseHsl));
    if (rotorGeo) {
      this.rotor = mesh(rotorGeo, glow + 0.03);
      this.rotorVivid = new THREE.Color(rotorColor);
      this.rotorRest = restColor(this.rotorVivid, restMix * 0.9, baseHsl);
    }
    if (markGeo) {
      this.mark = mesh(markGeo, glow + 0.25);
      this.markVivid = new THREE.Color(rotorColor).lerp(new THREE.Color(0xffffff), 0.55);
      this.markRest = restColor(this.markVivid, 0.5, baseHsl).offsetHSL(0, 0, 0.12);
    }
    this.sites = places.map((pl) => {
      const site = {
        pos: pl.pos.clone(),
        normal: pl.normal.clone(),
        inner: pl.pos.clone().addScaledVector(pl.normal, -depth),
        glow: 0,
        angle: 0,
        flash: (s = 1) => {
          site.glow = Math.min(2, site.glow + s);
          this.dirtyColor = true;
        },
      };
      if (rotorGeo) site.spin = (rad) => { site.angle += rad; };
      return site;
    });
    this.extraSpin = null;
    this.dirtyColor = true;
    this.update(0, true);
  }

  // Instance matrices: on the inner membrane, following it into any endocytic pocket via materials.js dentShift.
  place() {
    const sh = this.cell.shape;
    const places = this.places;
    for (let i = 0; i < places.length; i++) {
      const pl = places[i];
      dentShift(sh, pl.pos, _p.copy(pl.pos));
      orient(pl.normal, pl.twist, _q);
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s.set(1, 1, 1)));
      if (this.rotor) {
        const spin = this.spinSign * this.sites[i].angle + (this.extraSpin ? this.extraSpin(i) : 0);
        orient(pl.normal, pl.twist + spin, _q);
        _m.compose(_p, _q, _s);
        this.rotor.setMatrixAt(i, _m);
        if (this.mark) this.mark.setMatrixAt(i, _m);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.rotor) this.rotor.instanceMatrix.needsUpdate = true;
    if (this.mark) this.mark.instanceMatrix.needsUpdate = true;
  }

  update(dt, dentsActive) {
    let any = this.dirtyColor;
    const fade = Math.exp(-dt / 0.45);
    const sites = this.sites;
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      if (s.glow > 1e-3 || any) {
        s.glow = s.glow > 1e-3 ? s.glow * fade : 0;
        this.mesh.setColorAt(i, lit(this.rest[i], this.vivid[i], s.glow));
        if (this.rotor) this.rotor.setColorAt(i, lit(this.rotorRest, this.rotorVivid, s.glow));
        if (this.mark) this.mark.setColorAt(i, lit(this.markRest, this.markVivid, s.glow));
        any = true;
      }
    }
    if (any) {
      this.mesh.instanceColor.needsUpdate = true;
      if (this.rotor) this.rotor.instanceColor.needsUpdate = true;
      if (this.mark) this.mark.instanceColor.needsUpdate = true;
    }
    this.dirtyColor = false;
    if (this.rotor || dentsActive) this.place();
  }
}

// ------------------------------------------------------------------------------------- volumetric-cylinder AA silk ribbons
// Camera-aligned tapered silk ribbons for sub-pixel filaments (Flagella, Type IV Pili, mRNA):
// expands clip-space half-width to >= 1.35 px while conserving optical energy via coverage =
// clamp(physHalfPx / drawnHalfPx, uMinCov, 1.0) and reconstructing exact 3D cylindrical surface
// normals across the ribbon with smooth AA edge falloff — ZERO staircase aliasing, ZERO IGN stipple!
const RIBBON_EXPAND_GLSL = /* glsl */ `
  uniform vec2 uViewport;
  uniform float uMinHalfPx;
  uniform float uMinCov;
  uniform float uWidthScale;
  attribute vec3 aTangent;
  attribute vec3 aRibbon; // x: side (-1/+1), y: physical radius (µm), z: along (0..1)
  varying float vAcross;
  varying float vAlong;
  varying float vCoverage;
  varying vec3 vSideW;
  varying vec3 vTangW;
  varying vec3 vV;

  void projectSilkRibbon(vec4 wp, vec3 wTang, float worldScale, out vec4 mvOut) {
    vec3 toCam = normalize(cameraPosition - wp.xyz + vec3(1e-6));
    vec3 wSide = cross(wTang, toCam);
    float sideLen = length(wSide);
    wSide = sideLen > 1e-4
      ? (wSide / sideLen)
      : normalize(cross(toCam, abs(toCam.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    float refLen = 0.02;
    mvOut = viewMatrix * wp;
    vec4 clipC = projectionMatrix * mvOut;
    vec4 clipRef = projectionMatrix * (viewMatrix * vec4(wp.xyz + wSide * refLen, 1.0));
    float invW = 1.0 / max(abs(clipC.w), 1e-4);
    float invWRef = 1.0 / max(abs(clipRef.w), 1e-4);
    vec2 pxRef = (clipRef.xy * invWRef - clipC.xy * invW) * (0.5 * uViewport);
    float pxRefLen = length(pxRef);
    vec2 screenPerp = pxRefLen > 1e-5 ? (pxRef / pxRefLen) : vec2(1.0, 0.0);
    float physR = aRibbon.y * worldScale;
    float physHalfPx = physR * (pxRefLen / refLen);
    float drawnHalfPx = max(physHalfPx, uMinHalfPx);
    float coverage = clamp(physHalfPx / max(drawnHalfPx, 1e-4), uMinCov, 1.0);
    coverage *= smoothstep(0.0, 0.24, physHalfPx);
    float outHalfPx = drawnHalfPx * uWidthScale;
    vec2 ndcOff = screenPerp * (aRibbon.x * outHalfPx) * (2.0 / max(uViewport, vec2(1.0)));
    gl_Position = clipC;
    gl_Position.xy += ndcOff * clipC.w;
    vAcross = aRibbon.x;
    vAlong = aRibbon.z;
    vCoverage = coverage;
    vSideW = wSide;
    vTangW = wTang;
    vV = cameraPosition - wp.xyz;
  }
`;

const FLAGELLUM_VERT = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  uniform float uTime;
  uniform float uFlagSeed;
  uniform vec3 uBend;
  uniform vec2 uBendRange;
  ${RIBBON_EXPAND_GLSL}

  vec3 flagFlutter(vec3 p, float along) {
    float flEnv = smoothstep(0.05, 0.72, along) * (0.45 + 0.55 * along);
    float ph = uFlagSeed;
    p.x += (
      sin(along * 15.0 - uTime * 9.6 + ph) * 0.50 +
      sin(along * 29.0 - uTime * 17.2 + ph * 1.9) * 0.32 +
      cos(along * 46.0 + uTime * 24.4 - ph * 0.7) * 0.18
    ) * 0.022 * flEnv;
    p.y += (
      cos(along * 13.5 - uTime * 8.6 + ph * 1.4) * 0.50 +
      cos(along * 26.5 - uTime * 15.4 - ph * 1.1) * 0.32 +
      sin(along * 42.0 - uTime * 21.8 + ph * 2.3) * 0.18
    ) * 0.022 * flEnv;
    return p;
  }

  void main() {
    float along = aRibbon.z;
    vec3 p0 = flagFlutter(position, along);
    vec3 p1 = flagFlutter(position + aTangent * 0.02, min(1.0, along + 0.004));
    vec4 wp = modelMatrix * vec4(p0, 1.0);
    vec4 wp1 = modelMatrix * vec4(p1, 1.0);
    wp.xyz += uBend * smoothstep(uBendRange.x, uBendRange.y, position.z);
    wp1.xyz += uBend * smoothstep(uBendRange.x, uBendRange.y, position.z + aTangent.z * 0.02);
    vec3 wTang = normalize(wp1.xyz - wp.xyz + vec3(1e-6));
    float worldScale = length(vec3(modelMatrix[0].x, modelMatrix[0].y, modelMatrix[0].z));
    vec4 mvPosition;
    projectSilkRibbon(wp, wTang, worldScale, mvPosition);
    #include <fog_vertex>
  }
`;

const FLAGELLUM_FRAG = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform vec3 uColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSky;
  uniform vec3 uDeep;
  uniform vec3 uShearDir;
  uniform float uLight;
  uniform float uNight;
  uniform float uEmit;
  uniform float uPulse;
  uniform float uOpacity;
  uniform float uEnvBreath;
  uniform float uEnvPulse;
  varying float vAcross;
  varying float vAlong;
  varying float vCoverage;
  varying vec3 vSideW;
  varying vec3 vTangW;
  varying vec3 vV;

  void main() {
    float x = clamp(vAcross, -1.0, 1.0);
    float edgeAA = smoothstep(1.0, 0.42, abs(x));
    float tipFade = smoothstep(1.0, 0.84, vAlong);
    float zCyl = sqrt(max(1.0 - x * x, 0.001));
    float alpha = edgeAA * vCoverage * tipFade * uOpacity * (0.78 + 0.22 * (1.0 - zCyl));
    if (alpha < 0.004) discard;

    vec3 v = normalize(vV);
    vec3 sW = normalize(vSideW);
    vec3 tW = normalize(vTangW);
    vec3 frontW = normalize(cross(sW, tW) + vec3(1e-6));
    if (dot(frontW, v) < 0.0) frontW = -frontW;
    vec3 n = normalize(sW * x + frontW * zCyl);

    float facing = clamp(abs(dot(n, v)), 1e-4, 1.0);
    float rim = clamp(1.0 - facing, 1e-4, 1.0);
    float wrap = dot(n, uSunDir) * 0.5 + 0.5;
    float lightScale = clamp(uLight, 0.08, 1.25);
    float bioBreath = 1.0 + (uEnvBreath - 0.5) * 0.08 + uEnvPulse * 0.08;

    // Translucent pearlescent opal-celadon silk filament optics with cylindrical volumetric depth.
    vec3 opal = mix(uColor, vec3(0.92, 0.97, 0.94), 0.36 * rim)
      + vec3(0.055, 0.02, -0.038) * sin(vAlong * 13.0 + rim * 4.2) * (0.28 + 0.72 * rim);
    vec3 waterBg = mix(uDeep, uSky, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 sunTint = mix(vec3(1.0), clamp(uSunColor, 0.0, 1.5), 0.5);
    vec3 coreCol = mix(waterBg * 0.90, opal * (waterBg * 0.62 + sunTint * (0.52 * wrap * wrap)), 0.44 + 0.56 * pow(rim, 1.3)) * lightScale;

    float backSun = pow(clamp(dot(-v, uSunDir), 1e-4, 1.0), 2.4);
    vec3 sssTint = mix(opal, vec3(0.96, 0.92, 0.80), 0.42);
    vec3 c = coreCol + sssTint * (backSun * (0.35 + 0.65 * rim) * 0.72 + pow(rim, 1.9) * 0.58) * (0.34 + 0.76 * lightScale) * bioBreath;

    // Nomarski DIC optical phase relief across the reconstructed cylindrical cross-section.
    float dic = dot(n, normalize(uShearDir)) * (0.26 * (0.35 + 0.65 * rim));
    c *= clamp(1.0 + dic, 0.75, 1.32);

    // Soft nocturnal pearlescent shimmer.
    c += opal * (0.14 + 0.36 * rim) * (uNight * (0.75 + 0.95 * uEmit)) * bioBreath;
    c *= uPulse;
    gl_FragColor = vec4(c, clamp(alpha, 0.0, 0.96));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

// Depth-only core spine fragment shader: writes hero-plane depth for the solid central core
// (excluding vanishing gossamer tips) so LensPass DoF never scatters speckle halos around flagella
// and foreground whips properly occlude CellPass without z-fighting the visible AA outer ribbon.
const RIBBON_DEPTH_FRAG = /* glsl */ `
  uniform float uSpineOpacity;
  varying float vAlong;
  varying float vCoverage;
  void main() {
    float tipFade = smoothstep(1.0, 0.82, vAlong);
    if (vCoverage * tipFade * uSpineOpacity < 0.24) discard;
    gl_FragColor = vec4(0.0);
  }
`;

function flagellumMaterial({ color = ORGANELLE.flagellum, seed = 0 } = {}) {
  const uniforms = {
    fogDensity: { value: 0.00025 },
    fogNear: { value: 1 },
    fogFar: { value: 2000 },
    fogColor: { value: new THREE.Color(0xffffff) },
    uColor: { value: new THREE.Color(color) },
    uFlagSeed: { value: seed },
    uBend: { value: new THREE.Vector3() },
    uBendRange: { value: new THREE.Vector2(0, 1) },
    uPulse: { value: 1 },
    uOpacity: { value: 1 },
    uViewport: _sharedViewport,
    uMinHalfPx: { value: 1.35 },
    uMinCov: { value: 0.18 },
    uWidthScale: { value: 1.0 },
    uTime: clock.uTime,
    uSunDir: envUniforms.uSunDir,
    uSunColor: envUniforms.uSunColor,
    uSky: envUniforms.uSky,
    uDeep: envUniforms.uDeep,
    uShearDir: envUniforms.uShearDir ?? { value: DEFAULT_SHEAR },
    uLight: envUniforms.uLight,
    uNight: envUniforms.uNight,
    uEmit: envUniforms.uEmit,
    uEnvBreath: envUniforms.uBreath ?? DEFAULT_ENV_BREATH,
    uEnvPulse: envUniforms.uPulse ?? DEFAULT_ENV_PULSE,
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FLAGELLUM_VERT,
    fragmentShader: FLAGELLUM_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    fog: true,
  });
  mat.onBeforeRender = syncRibbonViewport;
  return mat;
}

function flagellumDepthMaterial(visMat) {
  const vu = visMat.uniforms;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: vu.uTime,
      uFlagSeed: vu.uFlagSeed,
      uBend: vu.uBend,
      uBendRange: vu.uBendRange,
      uViewport: _sharedViewport,
      uMinHalfPx: vu.uMinHalfPx,
      uMinCov: vu.uMinCov,
      uWidthScale: { value: 0.65 },
      uSpineOpacity: vu.uOpacity, // shares value by ref without exposing uOpacity to intro-micro.js dissolve
    },
    vertexShader: FLAGELLUM_VERT,
    fragmentShader: RIBBON_DEPTH_FRAG,
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 2,
  });
  mat.onBeforeRender = syncRibbonViewport;
  return mat;
}

// Translucent swaying Type IV pili AA silk ribbon material: stays anchored at capsuleSd == 0 while
// curving and fluttering gently in viscous water with smooth cylindrical AA edges (zero IGN dither).
const PILI_VERT = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  uniform float uTime;
  ${FLOW_GLSL}
  ${BODY_WARP_GLSL}
  ${RIBBON_EXPAND_GLSL}
  varying float vDist;

  vec3 piliSway(vec3 p, out float distOut) {
    distOut = clamp(capsuleSd(p) * 1.85, 0.0, 1.0);
    float sway = distOut * distOut;
    float ph = atan(p.y, p.x + 1e-5) * 3.0 + p.z * 4.5;
    p.x += (sin(uTime * 1.85 + ph) * 0.032 + sin(uTime * 6.4 + ph * 2.1) * 0.0065) * sway;
    p.y += (cos(uTime * 1.60 - ph * 0.85) * 0.032 + cos(uTime * 5.8 - ph * 1.7) * 0.0065) * sway;
    return p;
  }

  void main() {
    float d0, d1;
    vec3 p0 = piliSway(position, d0);
    vec3 p1 = piliSway(position + aTangent * 0.015, d1);
    vDist = d0;
    vec4 wp = bodyWarp(modelMatrix * vec4(p0, 1.0));
    vec4 wp1 = bodyWarp(modelMatrix * vec4(p1, 1.0));
    vec3 wTang = normalize(wp1.xyz - wp.xyz + vec3(1e-6));
    float worldScale = length(vec3(modelMatrix[0].x, modelMatrix[0].y, modelMatrix[0].z));
    vec4 mvPosition;
    projectSilkRibbon(wp, wTang, worldScale, mvPosition);
    #include <fog_vertex>
  }
`;

const PILI_FRAG = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform vec3 uColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSky;
  uniform vec3 uDeep;
  uniform vec3 uShearDir;
  uniform float uLight;
  uniform float uNight;
  uniform float uEmit;
  uniform float uOpacity;
  uniform float uEnvBreath;
  uniform float uEnvPulse;
  varying float vAcross;
  varying float vAlong;
  varying float vCoverage;
  varying vec3 vSideW;
  varying vec3 vTangW;
  varying vec3 vV;
  varying float vDist;

  void main() {
    float x = clamp(vAcross, -1.0, 1.0);
    float edgeAA = smoothstep(1.0, 0.42, abs(x));
    float tipFade = smoothstep(1.0, 0.80, vAlong) * smoothstep(1.05, 0.82, vDist);
    float zCyl = sqrt(max(1.0 - x * x, 0.001));
    float alpha = edgeAA * vCoverage * tipFade * uOpacity * (0.76 + 0.24 * (1.0 - zCyl));
    if (alpha < 0.004) discard;

    vec3 v = normalize(vV);
    vec3 sW = normalize(vSideW);
    vec3 tW = normalize(vTangW);
    vec3 frontW = normalize(cross(sW, tW) + vec3(1e-6));
    if (dot(frontW, v) < 0.0) frontW = -frontW;
    vec3 n = normalize(sW * x + frontW * zCyl);

    float facing = clamp(abs(dot(n, v)), 1e-4, 1.0);
    float rim = clamp(1.0 - facing, 1e-4, 1.0);
    float wrap = dot(n, uSunDir) * 0.5 + 0.5;
    float lightScale = clamp(uLight, 0.08, 1.25);
    float bioBreath = 1.0 + (uEnvBreath - 0.5) * 0.08 + uEnvPulse * 0.08;
    vec3 waterBg = mix(uDeep, uSky, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 c = mix(waterBg * 0.90, uColor * (waterBg * 0.60 + uSunColor * (0.50 * wrap * wrap)), 0.44 + 0.56 * rim) * lightScale;
    float backSun = pow(clamp(dot(-v, uSunDir), 1e-4, 1.0), 2.4);
    c += mix(uColor, vec3(0.95, 0.98, 0.94), 0.4) * (backSun * 0.65 + pow(rim, 1.9) * 0.55) * (0.35 + 0.72 * lightScale) * bioBreath;
    float dic = dot(n, normalize(uShearDir)) * (0.24 * (0.35 + 0.65 * rim));
    c *= clamp(1.0 + dic, 0.76, 1.32);
    c += uColor * (0.16 + 0.30 * rim) * (uNight * (0.75 + 0.95 * uEmit)) * bioBreath;
    gl_FragColor = vec4(c, clamp(alpha, 0.0, 0.94));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function piliMaterial({ color = 0xb8e6dc, shape }) {
  const uniforms = {
    fogDensity: { value: 0.00025 },
    fogNear: { value: 1 },
    fogFar: { value: 2000 },
    fogColor: { value: new THREE.Color(0xffffff) },
    uColor: { value: new THREE.Color(color) },
    uOpacity: { value: 1 },
    uViewport: _sharedViewport,
    uMinHalfPx: { value: 1.35 },
    uMinCov: { value: 0.18 },
    uWidthScale: { value: 1.0 },
    uTime: clock.uTime,
    uSunDir: envUniforms.uSunDir,
    uSunColor: envUniforms.uSunColor,
    uSky: envUniforms.uSky,
    uDeep: envUniforms.uDeep,
    uShearDir: envUniforms.uShearDir ?? { value: DEFAULT_SHEAR },
    uLight: envUniforms.uLight,
    uNight: envUniforms.uNight,
    uEmit: envUniforms.uEmit,
    uEnvBreath: envUniforms.uBreath ?? DEFAULT_ENV_BREATH,
    uEnvPulse: envUniforms.uPulse ?? DEFAULT_ENV_PULSE,
  };
  for (const k of ['uFlowAmp', 'uFlowSpeed', 'uSeed', 'uThrust', 'uTurn', 'uBody', 'uBodyInv', 'uForm']) {
    if (shape[k]) uniforms[k] = shape[k];
  }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: PILI_VERT,
    fragmentShader: PILI_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    fog: true,
  });
  mat.onBeforeRender = syncRibbonViewport;
  return mat;
}

function piliDepthMaterial(visMat) {
  const vu = visMat.uniforms;
  const uniforms = {
    uTime: vu.uTime,
    uViewport: _sharedViewport,
    uMinHalfPx: vu.uMinHalfPx,
    uMinCov: vu.uMinCov,
    uWidthScale: { value: 0.65 },
    uSpineOpacity: vu.uOpacity,
  };
  for (const k of ['uFlowAmp', 'uFlowSpeed', 'uSeed', 'uThrust', 'uTurn', 'uBody', 'uBodyInv', 'uForm']) {
    if (vu[k]) uniforms[k] = vu[k];
  }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: PILI_VERT,
    fragmentShader: RIBBON_DEPTH_FRAG,
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 2,
  });
  mat.onBeforeRender = syncRibbonViewport;
  return mat;
}

// Antialiased cytosolic mRNA polysome silk ribbon material (zero staircase aliasing inside cytoplasm).
const MRNA_VERT = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  uniform float uTime;
  ${FLOW_GLSL}
  ${BODY_WARP_GLSL}
  ${RIBBON_EXPAND_GLSL}

  void main() {
    float ph = aRibbon.z * 9.0;
    vec3 tr = vec3(
      sin(position.x * 20.0 + uTime * 4.2 + ph),
      cos(position.y * 18.0 - uTime * 3.8 + ph),
      sin(position.z * 16.0 + uTime * 4.5 - ph)
    ) * 0.0014;
    vec4 wp = bodyWarp(modelMatrix * vec4(position + tr, 1.0));
    vec4 wp1 = bodyWarp(modelMatrix * vec4(position + aTangent * 0.01 + tr, 1.0));
    vec3 wTang = normalize(wp1.xyz - wp.xyz + vec3(1e-6));
    float worldScale = length(vec3(modelMatrix[0].x, modelMatrix[0].y, modelMatrix[0].z));
    vec4 mvPosition;
    projectSilkRibbon(wp, wTang, worldScale, mvPosition);
    #include <fog_vertex>
  }
`;

const MRNA_FRAG = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform vec3 uColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSky;
  uniform vec3 uDeep;
  uniform vec3 uShearDir;
  uniform float uLight;
  uniform float uNight;
  uniform float uEmit;
  uniform float uOpacity;
  uniform float uEnvBreath;
  uniform float uEnvPulse;
  varying float vAcross;
  varying float vAlong;
  varying float vCoverage;
  varying vec3 vSideW;
  varying vec3 vTangW;
  varying vec3 vV;

  void main() {
    float x = clamp(vAcross, -1.0, 1.0);
    float edgeAA = smoothstep(1.0, 0.42, abs(x));
    float endFade = smoothstep(0.0, 0.05, vAlong) * smoothstep(1.0, 0.94, vAlong);
    float zCyl = sqrt(max(1.0 - x * x, 0.001));
    float alpha = edgeAA * vCoverage * endFade * uOpacity * (0.80 + 0.20 * (1.0 - zCyl));
    if (alpha < 0.004) discard;

    vec3 v = normalize(vV);
    vec3 sW = normalize(vSideW);
    vec3 tW = normalize(vTangW);
    vec3 frontW = normalize(cross(sW, tW) + vec3(1e-6));
    if (dot(frontW, v) < 0.0) frontW = -frontW;
    vec3 n = normalize(sW * x + frontW * zCyl);

    float facing = clamp(abs(dot(n, v)), 1e-4, 1.0);
    float rim = clamp(1.0 - facing, 1e-4, 1.0);
    float wrap = dot(n, uSunDir) * 0.5 + 0.5;
    float lightScale = clamp(uLight, 0.08, 1.25);
    float bioBreath = 1.0 + (uEnvBreath - 0.5) * 0.08 + uEnvPulse * 0.07;
    vec3 hemi = mix(uDeep, uSky, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 c = uColor * (hemi * 0.58 + vec3(0.20) + uSunColor * (0.56 * wrap * wrap * lightScale));
    c += mix(uColor, vec3(0.95, 0.92, 1.0), 0.35) * (0.18 + 0.38 * pow(rim, 1.8)) * bioBreath;
    float dic = dot(n, normalize(uShearDir)) * (0.20 * (0.35 + 0.65 * rim));
    c *= clamp(1.0 + dic, 0.78, 1.28);
    c += uColor * (0.22 + 0.32 * uNight * (0.8 + uEmit)) * bioBreath;
    gl_FragColor = vec4(c, clamp(alpha, 0.0, 0.92));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function mrnaMaterial({ color = ORGANELLE.mrna, shape }) {
  const uniforms = {
    fogDensity: { value: 0.00025 },
    fogNear: { value: 1 },
    fogFar: { value: 2000 },
    fogColor: { value: new THREE.Color(0xffffff) },
    uColor: { value: new THREE.Color(color) },
    uOpacity: { value: 1 },
    uViewport: _sharedViewport,
    uMinHalfPx: { value: 1.35 },
    uMinCov: { value: 0.24 },
    uWidthScale: { value: 1.0 },
    uTime: clock.uTime,
    uSunDir: envUniforms.uSunDir,
    uSunColor: envUniforms.uSunColor,
    uSky: envUniforms.uSky,
    uDeep: envUniforms.uDeep,
    uShearDir: envUniforms.uShearDir ?? { value: DEFAULT_SHEAR },
    uLight: envUniforms.uLight,
    uNight: envUniforms.uNight,
    uEmit: envUniforms.uEmit,
    uEnvBreath: envUniforms.uBreath ?? DEFAULT_ENV_BREATH,
    uEnvPulse: envUniforms.uPulse ?? DEFAULT_ENV_PULSE,
  };
  for (const k of ['uFlowAmp', 'uFlowSpeed', 'uSeed', 'uThrust', 'uTurn', 'uBody', 'uBodyInv', 'uForm']) {
    if (shape[k]) uniforms[k] = shape[k];
  }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: MRNA_VERT,
    fragmentShader: MRNA_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    fog: true,
  });
  mat.onBeforeRender = syncRibbonViewport;
  return mat;
}

class Helix extends THREE.Curve {
  constructor(length, pitch, radius) {
    super();
    this.length = length;
    this.pitch = pitch;
    this.radius = radius;
  }
  getPoint(t, target = new THREE.Vector3()) {
    const z = t * this.length;
    const a = (z / this.pitch) * Math.PI * 2;
    const r = this.radius * THREE.MathUtils.smoothstep(t, 0, 0.1);
    return target.set(Math.cos(a) * r, -Math.sin(a) * r, z);
  }
}

// Analytical tapered helix AA silk ribbon builder (2 verts/station = 4x fewer tris than tubes,
// 1.5x smoother along the helix, zero sub-pixel staircase aliasing).
function buildHelixRibbonGeometry(length, pitch, radius, segments, tubeRadius) {
  const vCount = (segments + 1) * 2;
  const positions = new Float32Array(vCount * 3);
  const tangents = new Float32Array(vCount * 3);
  const ribbons = new Float32Array(vCount * 3);
  const indices = new Uint16Array(segments * 6);
  const twoPi = Math.PI * 2;
  const da = (length / pitch) * twoPi;
  let vp = 0;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = t * length;
    const a = (z / pitch) * twoPi;
    const ca = Math.cos(a), sa = Math.sin(a);
    const u0 = t < 0.1 ? t * 10 : 1;
    const env = u0 * u0 * (3 - 2 * u0);
    const dEnv = t < 0.1 ? 60 * u0 * (1 - u0) : 0;
    const r = radius * env;
    const drdt = radius * dEnv;
    const cx = ca * r, cy = -sa * r, cz = z;

    let tx = drdt * ca - r * sa * da;
    let ty = -drdt * sa - r * ca * da;
    let tz = length;
    const invT = 1 / (Math.hypot(tx, ty, tz) || 1);
    tx *= invT; ty *= invT; tz *= invT;

    // Gentle proximal hook collar tapering gracefully into a fine distal whip tip.
    const hook = 1 + 0.16 * (1 - THREE.MathUtils.smoothstep(t, 0, 0.045));
    const shaft = 1 - 0.12 * THREE.MathUtils.smoothstep(t, 0.05, 0.55) - 0.56 * THREE.MathUtils.smoothstep(t, 0.52, 0.98);
    const tip = Math.sqrt(Math.max(0, 1 - THREE.MathUtils.smoothstep(t, 0.965, 1)));
    const rad = tubeRadius * hook * shaft * tip;

    for (let s = 0; s < 2; s++) {
      positions[vp] = cx;
      positions[vp + 1] = cy;
      positions[vp + 2] = cz;
      tangents[vp] = tx;
      tangents[vp + 1] = ty;
      tangents[vp + 2] = tz;
      ribbons[vp] = s === 0 ? -1 : 1;
      ribbons[vp + 1] = rad;
      ribbons[vp + 2] = t;
      vp += 3;
    }
  }
  let ip = 0;
  for (let i = 0; i < segments; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices[ip++] = a; indices[ip++] = c; indices[ip++] = b;
    indices[ip++] = b; indices[ip++] = c; indices[ip++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
  g.setAttribute('aRibbon', new THREE.BufferAttribute(ribbons, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, length * 0.5), length * 0.85 + 2.6);
  return g;
}

// Generic tapered curve AA silk ribbon builder for Type IV Pili and cytosolic mRNA polysome strands.
function buildCurveRibbonGeometry(curve, segments, radius, { distalTaper = false } = {}) {
  const vCount = (segments + 1) * 2;
  const positions = new Float32Array(vCount * 3);
  const tangents = new Float32Array(vCount * 3);
  const ribbons = new Float32Array(vCount * 3);
  const indices = new Uint16Array(segments * 6);
  const pt = new THREE.Vector3();
  const tn = new THREE.Vector3();
  let vp = 0;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPoint(t, pt);
    curve.getTangent(t, tn).normalize();
    let k;
    if (distalTaper) {
      const hook = 1 + 0.14 * (1 - THREE.MathUtils.smoothstep(t, 0, 0.05));
      const shaft = 1 - 0.12 * THREE.MathUtils.smoothstep(t, 0.06, 0.55) - 0.58 * THREE.MathUtils.smoothstep(t, 0.52, 0.98);
      const tip = Math.sqrt(Math.max(0, 1 - THREE.MathUtils.smoothstep(t, 0.96, 1)));
      k = hook * shaft * tip;
    } else {
      k = Math.sqrt(Math.max(0, 1 - THREE.MathUtils.smoothstep(t, 0.96, 1))) * (0.78 + 0.22 * THREE.MathUtils.smoothstep(t, 0, 0.04));
    }
    const rad = radius * k;
    for (let s = 0; s < 2; s++) {
      positions[vp] = pt.x;
      positions[vp + 1] = pt.y;
      positions[vp + 2] = pt.z;
      tangents[vp] = tn.x;
      tangents[vp + 1] = tn.y;
      tangents[vp + 2] = tn.z;
      ribbons[vp] = s === 0 ? -1 : 1;
      ribbons[vp + 1] = rad;
      ribbons[vp + 2] = t;
      vp += 3;
    }
  }
  let ip = 0;
  for (let i = 0; i < segments; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices[ip++] = a; indices[ip++] = c; indices[ip++] = b;
    indices[ip++] = b; indices[ip++] = c; indices[ip++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
  g.setAttribute('aRibbon', new THREE.BufferAttribute(ribbons, 3));
  const approxLen = curve.length ?? curve.getLength?.() ?? 2;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, approxLen * 0.5), approxLen * 0.85 + 2.6);
  return g;
}

class Flagellum {
  constructor({ root, normal, length, rng, parent, motor, segments = 84, depthSpine = true }) {
    this.root = root;
    this.normal = normal;
    this.motor = motor;
    this.length = length;
    this.pivot = new THREE.Group();
    parent.add(this.pivot);
    this.material = flagellumMaterial({ color: ORGANELLE.flagellum, seed: rng() * 30 });
    this.curve = new Helix(length, 2.3, 0.2);
    const geom = buildHelixRibbonGeometry(length, 2.3, 0.2, segments, 0.0094);
    this.filament = new THREE.Mesh(geom, this.material);
    this.filament.frustumCulled = false;
    this.filament.renderOrder = 3;
    if (depthSpine) {
      // Companion depth-prepass core spine reuses the exact same BufferGeometry (zero extra geometry alloc).
      this.depthSpine = new THREE.Mesh(geom, flagellumDepthMaterial(this.material));
      this.depthSpine.frustumCulled = false;
      this.depthSpine.renderOrder = 1;
      this.filament.add(this.depthSpine);
    } else {
      this.depthSpine = null;
    }
    this.pivot.add(this.filament);

    const back = v3(0, 0, -1);
    const radialVec = v3(normal.x, normal.y, 0);
    if (radialVec.lengthSq() < 1e-6) radialVec.set(1, 0, 0);
    else radialVec.normalize();
    this.bundleDir = back.clone().addScaledVector(radialVec, 0.06).normalize();
    this.bundleBend = radialVec.clone().multiplyScalar(-(Math.hypot(root.x, root.y) - 0.04));
    const pastPole = root.z + 1.05;
    this.bundleRange = new THREE.Vector2(pastPole, pastPole + 1.3);
    this.splayRange = new THREE.Vector2(0, length);
    const wobble = v3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.5);
    this.splayDir = normal.clone().add(wobble).addScaledVector(back, 0.35).normalize();
    this.splayBend = back.clone().multiplyScalar(1.2).add(wobble.clone().multiplyScalar(0.4));
    this.dir = this.splayDir.clone().lerp(this.bundleDir, 0.6).normalize();
    this.bend = this.splayBend.clone().lerp(this.bundleBend, 0.6);
    this.offset = rng() * Math.PI * 2;
    this.drift = (rng() - 0.5) * 3;
    this.phase = this.offset;
    this.tipT = Math.min(1.3 / length, 0.5);
    this.tip = new THREE.Object3D();
    this.pivot.add(this.tip);
  }

  update(dt, bundle, commonPhase, worldQuat, shape, shift, scale = 1) {
    const k = 1 - Math.exp(-dt * 5);
    _v.lerpVectors(this.splayDir, this.bundleDir, bundle).normalize();
    this.dir.lerp(_v, k).normalize();
    _w.lerpVectors(this.splayBend, this.bundleBend, bundle);
    this.bend.lerp(_w, k);
    flowPoint(shape, _p.copy(this.root).add(shift), this.pivot.position);
    this.pivot.quaternion.setFromUnitVectors(Z, this.dir);
    this.offset = this.offset * Math.exp(-dt * 2.5 * bundle * bundle) + this.drift * dt * (1 - bundle);
    this.phase = commonPhase + this.offset;
    this.filament.rotation.z = this.phase;
    const u = this.material.uniforms;
    u.uBend.value.copy(this.bend).applyQuaternion(worldQuat);
    u.uBendRange.value.lerpVectors(this.splayRange, this.bundleRange, bundle);
    this.curve.getPoint(this.tipT, _v);
    const c = Math.cos(this.phase), s = Math.sin(this.phase);
    this.tip.position.set(_v.x * c - _v.y * s, _v.x * s + _v.y * c, _v.z);
    const b = THREE.MathUtils.smoothstep(_v.z, u.uBendRange.value.x, u.uBendRange.value.y);
    _w.copy(this.bend).applyQuaternion(_q.copy(this.pivot.quaternion).invert());
    this.tip.position.addScaledVector(_w, b / scale);
  }
}

// Beveled cubo-octahedral magnetite crystal ({100} cube truncated by {111} octahedron planes).
function buildMagnetosomeGeo(r = 0.023) {
  const base = new THREE.IcosahedronGeometry(1, 2);
  base.deleteAttribute('uv');
  base.deleteAttribute('normal');
  const g = mergeVertices(base, 1e-4);
  base.dispose();
  const pos = g.attributes.position;
  const p = 10;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    const dCube = Math.pow(Math.pow(ax, p) + Math.pow(ay, p) + Math.pow(az, p), 1 / p) / 0.86;
    const dOct = (ax + ay + az) / 1.48;
    const d = Math.pow(Math.pow(dCube, p) + Math.pow(dOct, p), 1 / p);
    const sc = r / Math.max(d, 1e-4);
    pos.setXYZ(i, x * sc, y * sc, z * sc);
  }
  g.computeVertexNormals();
  return g;
}

// Smooth LatheGeometry gas-vesicle spindle (16 radial) with conical end-caps and GvpA annular ribs.
function buildGasVesicleGeo() {
  const pts = [];
  const halfLen = 0.056;
  const bodyHalf = 0.035;
  const rBase = 0.0175;
  pts.push(new THREE.Vector2(0.0005, -halfLen));
  pts.push(new THREE.Vector2(rBase * 0.48, -halfLen * 0.81));
  pts.push(new THREE.Vector2(rBase * 0.94, -bodyHalf));
  for (let s = 1; s < 8; s++) {
    const u = s / 8;
    const y = -bodyHalf + u * (bodyHalf * 2);
    const rib = 1 + 0.055 * Math.sin(u * Math.PI * 10);
    pts.push(new THREE.Vector2(rBase * rib, y));
  }
  pts.push(new THREE.Vector2(rBase * 0.94, bodyHalf));
  pts.push(new THREE.Vector2(rBase * 0.48, halfLen * 0.81));
  pts.push(new THREE.Vector2(0.0005, halfLen));
  const g = new THREE.LatheGeometry(pts, 16);
  g.rotateX(Math.PI * 0.5);
  g.computeVertexNormals();
  weldSeamNormals(g);
  return g;
}

// Smooth 24-radial x 4-ring curved ruffled photosynthetic thylakoid lamella cisterna.
function buildThylakoidLamellaGeo(radius, stackIdx) {
  const halfH = 0.0068;
  const prof = [
    new THREE.Vector2(0.001, -halfH),
    new THREE.Vector2(radius * 0.34, -halfH * 0.98),
    new THREE.Vector2(radius * 0.68, -halfH * 0.90),
    new THREE.Vector2(radius * 0.92, -halfH * 0.62),
    new THREE.Vector2(radius, 0.0),
    new THREE.Vector2(radius * 0.92, halfH * 0.62),
    new THREE.Vector2(radius * 0.68, halfH * 0.90),
    new THREE.Vector2(radius * 0.34, halfH * 0.98),
    new THREE.Vector2(0.001, halfH),
  ];
  const g = new THREE.LatheGeometry(prof, 24);
  const pos = g.attributes.position;
  const invR = 1 / Math.max(radius, 1e-4);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const rr = Math.hypot(px, pz) * invR;
    const ang = Math.atan2(pz, px);
    // Gentle organic bowl curving around cell flank + delicate 3-fold membrane ruffle
    const arch = -0.028 * rr * rr + 0.0042 * rr * Math.sin(ang * 3 + stackIdx * 1.1) + 0.0024 * Math.cos(px * 28 + stackIdx);
    const marginWave = 1 + 0.045 * rr * Math.cos(ang * 4 - stackIdx * 0.8);
    pos.setXYZ(i, px * marginWave, py + arch, pz * 1.18 * marginWave);
  }
  g.computeVertexNormals();
  weldSeamNormals(g);
  return g;
}

// ------------------------------------------------------------------------------------- evolutionary trait meshes
function buildEvolutionAttachments(cell) {
  const sh = cell.shape;
  const rng = mulberry32(907);
  const attach = {};

  // 1. T6SS Contractile Spear (ribbed translucent VipA/VipB sheath + crystalline tapered PAAR/VgrG tip)
  const spearGroup = new THREE.Group();
  const sheathTube = new THREE.CylinderGeometry(0.021, 0.036, 0.36, 12, 10);
  {
    const pos = sheathTube.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const u = (y + 0.18) / 0.36;
      const a = Math.atan2(pos.getZ(i), pos.getX(i));
      // Helical annular contractile sheath ribs + basal flare collar
      const rib = 1 + 0.14 * Math.sin(u * Math.PI * 10 + a * 2) + 0.16 * Math.exp(-u * u * 28);
      pos.setX(i, pos.getX(i) * rib);
      pos.setZ(i, pos.getZ(i) * rib);
    }
    sheathTube.computeVertexNormals();
    weldSeamNormals(sheathTube);
  }
  sheathTube.rotateX(Math.PI * 0.5);
  sheathTube.translate(0, 0, 0.86);
  const tipGeo = new THREE.CylinderGeometry(0.0018, 0.024, 0.46, 12, 4);
  {
    const pos = tipGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const u = (y + 0.23) / 0.46; // 0 base .. 1 tip
      const a = Math.atan2(pos.getZ(i), pos.getX(i));
      // Ogive crystalline taper with 6 delicate longitudinal facets
      const ogive = Math.pow(Math.max(1 - u, 0), 0.72) / Math.max(1 - u * 0.92, 0.08);
      const flute = 1 + 0.09 * Math.cos(a * 6) * (1 - 0.5 * u);
      const s = THREE.MathUtils.clamp(ogive * flute, 0.06, 1.35);
      pos.setX(i, pos.getX(i) * s);
      pos.setZ(i, pos.getZ(i) * s);
    }
    tipGeo.computeVertexNormals();
    weldSeamNormals(tipGeo);
  }
  tipGeo.rotateX(Math.PI * 0.5);
  tipGeo.translate(0, 0, 1.24);
  const spearSheathMat = cellMaterial({
    color: 0x3eb89a,
    sssColor: 0x9ef0d6,
    glow: 0.32,
    shape: sh,
    translucency: 0.78,
    sssStrength: 0.68,
    dicStrength: 0.32,
    bumpScale: 0.16,
    tremble: 0.012,
  });
  const spearTipMat = cellMaterial({
    color: 0xb668e6,
    sssColor: 0xe8c4ff,
    glow: 0.48,
    shape: sh,
    translucency: 0.84,
    sssStrength: 0.76,
    dicStrength: 0.36,
    bumpScale: 0.10,
    tremble: 0.009,
  });
  sheathTube.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 1.0), 2.8);
  tipGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 1.2), 2.8);
  const sheathMesh = new THREE.Mesh(sheathTube, spearSheathMat);
  const tipMesh = new THREE.Mesh(tipGeo, spearTipMat);
  sheathMesh.frustumCulled = false;
  tipMesh.frustumCulled = false;
  spearGroup.add(sheathMesh, tipMesh);
  spearGroup.visible = false;
  cell.body.add(spearGroup);
  attach.spear = { group: spearGroup, tipMesh, tipMat: spearTipMat, sheathMat: spearSheathMat };

  // 2. Type IV Pili (8 gracefully curved AA silk ribbons around front hemisphere + depth-prepass core spine)
  const piliParts = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.22;
    const tilt = 0.44 + (i % 2) * 0.24;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const st = Math.sin(tilt), ct = Math.cos(tilt);
    const dx = ca * st, dy = sa * st, dz = ct;
    const len = 0.54 + (i % 3) * 0.11;
    const rootP = v3(dx * 0.48, dy * 0.48, 0.48 + dz * 0.48);
    // Graceful organic arch curving slightly tangentially and forward like living silk pili
    const swirl = (i % 2 === 0 ? 1 : -1) * 0.11;
    const midP = rootP.clone().addScaledVector(v3(dx, dy, dz), len * 0.52).add(v3(-sa * swirl, ca * swirl, 0.08));
    const endP = rootP.clone().addScaledVector(v3(dx, dy, dz), len).add(v3(-sa * swirl * 1.4, ca * swirl * 1.4, 0.16));
    const curve = new THREE.QuadraticBezierCurve3(rootP, midP, endP);
    piliParts.push(buildCurveRibbonGeometry(curve, 20, 0.0062, { distalTaper: true }));
  }
  const piliGeo = mergeGeometries(piliParts, false);
  for (const g of piliParts) g.dispose();
  piliGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0.65), 3.0);
  const piliMat = piliMaterial({ color: 0xbce8e0, shape: sh });
  const piliMesh = new THREE.Mesh(piliGeo, piliMat);
  piliMesh.frustumCulled = false;
  piliMesh.renderOrder = 3;
  const piliDepth = new THREE.Mesh(piliGeo, piliDepthMaterial(piliMat));
  piliDepth.frustumCulled = false;
  piliDepth.renderOrder = 1;
  piliMesh.add(piliDepth);
  piliMesh.visible = false;
  cell.body.add(piliMesh);
  attach.pili = piliMesh;

  // 3. Thylakoid Cisternae (3 stacks of 24-radial x 4 gently ruffled curved photosynthetic lamellae)
  const thyParts = [];
  const stackOffsets = [
    [0.23, 0.05, 0.14, 0.35],
    [-0.23, -0.06, -0.14, -0.35],
    [0.06, -0.23, 0.08, 1.4],
  ];
  for (const [sx, sy, sz, rotZ] of stackOffsets) {
    for (let k = 0; k < 4; k++) {
      const rScale = 1 - Math.abs(k - 1.5) * 0.09;
      const g = buildThylakoidLamellaGeo(0.114 * rScale, k);
      g.rotateZ(rotZ);
      g.translate(sx + Math.cos(rotZ) * (k - 1.5) * 0.026, sy + Math.sin(rotZ) * (k - 1.5) * 0.026, sz + (k - 1.5) * 0.015);
      thyParts.push(cleanPart(g));
    }
  }
  const thyMat = cellMaterial({
    color: 0x36b576,
    sssColor: 0xa2f06a,
    glow: 0.36,
    shape: sh,
    translucency: 0.84,
    sssStrength: 0.88,
    dicStrength: 0.30,
    bumpScale: 0.22,
    tremble: 0.013,
  });
  const thyGeo = mergeGeometries(thyParts, false);
  for (const g of thyParts) g.dispose();
  thyGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.8);
  const thyMesh = new THREE.Mesh(thyGeo, thyMat);
  thyMesh.frustumCulled = false;
  thyMesh.visible = false;
  cell.body.add(thyMesh);
  attach.thylakoids = { mesh: thyMesh, mat: thyMat };

  // 4. Carboxysomes (6 faceted icosahedral carbon-fixing microcompartments)
  const carbParts = [];
  const carbPos = [
    [0.16, 0.16, 0.24], [-0.14, 0.18, -0.22], [0.18, -0.15, -0.32],
    [-0.19, -0.12, 0.28], [0.04, 0.22, -0.04], [-0.08, -0.21, -0.44],
  ];
  for (let i = 0; i < carbPos.length; i++) {
    const g = new THREE.IcosahedronGeometry(0.036 + (i % 2) * 0.006, 0);
    g.rotateX(i * 1.1);
    g.rotateY(i * 1.7);
    g.translate(carbPos[i][0], carbPos[i][1], carbPos[i][2]);
    carbParts.push(cleanPart(g));
  }
  const carbGeo = mergeGeometries(carbParts, false);
  for (const g of carbParts) g.dispose();
  carbGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.8);
  const carbMesh = new THREE.Mesh(
    carbGeo,
    cellMaterial({ color: 0x4bc4ae, sssColor: 0xa6f2e2, glow: 0.30, shape: sh, translucency: 0.64, sssStrength: 0.62, dicStrength: 0.30, bumpScale: 0.12 }),
  );
  carbMesh.frustumCulled = false;
  carbMesh.visible = false;
  cell.body.add(carbMesh);
  attach.carboxysomes = carbMesh;

  // 5. Magnetosome Chain (9 beveled cubo-octahedral magnetite crystals along the body axis)
  const magBase = buildMagnetosomeGeo(0.023);
  const magParts = [];
  for (let i = 0; i < 9; i++) {
    const z = -0.52 + i * 0.13;
    const g = magBase.clone();
    g.rotateY(i * 0.7);
    g.rotateX(i * 0.35);
    g.translate(0.11 + Math.sin(i * 0.55) * 0.018, -0.18, z);
    magParts.push(cleanPart(g));
  }
  magBase.dispose();
  const magGeo = mergeGeometries(magParts, false);
  for (const g of magParts) g.dispose();
  magGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.8);
  const magMesh = new THREE.Mesh(
    magGeo,
    cellMaterial({ color: 0x415672, glow: 0.22, shape: sh, translucency: 0.42, sssStrength: 0.25, dicStrength: 0.40, bumpScale: 0.08, tremble: 0.006 }),
  );
  magMesh.frustumCulled = false;
  magMesh.visible = false;
  cell.body.add(magMesh);
  attach.magnetosomes = magMesh;

  // 6. Gas Vesicles (10 smooth 16-radial LatheGeometry spindles with conical caps & GvpA ribs)
  const gasBase = buildGasVesicleGeo();
  const gasParts = [];
  for (let i = 0; i < 10; i++) {
    const x = -0.18 + (i % 5) * 0.09 + (rng() - 0.5) * 0.02;
    const y = 0.2 + (i >= 5 ? 0.05 : -0.02);
    const z = -0.34 + Math.floor(i / 5) * 0.52 + (rng() - 0.5) * 0.14;
    const g = gasBase.clone();
    g.rotateY((rng() - 0.5) * 0.35);
    g.translate(x, y, z);
    gasParts.push(cleanPart(g));
  }
  gasBase.dispose();
  const gasGeo = mergeGeometries(gasParts, false);
  for (const g of gasParts) g.dispose();
  gasGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.8);
  const gasMesh = new THREE.Mesh(
    gasGeo,
    cellMaterial({ color: 0xd4ecee, sssColor: 0xf4fcff, glow: 0.32, shape: sh, translucency: 0.84, sssStrength: 0.76, dicStrength: 0.34, bumpScale: 0.12 }),
  );
  gasMesh.frustumCulled = false;
  gasMesh.visible = false;
  cell.body.add(gasMesh);
  attach.gasVesicles = gasMesh;

  // 7. Captive Endosymbiont(s) (1–3 smooth detail=4 translucent phototroph spheroids with chlorophyll sheen)
  const symMat = cellMaterial({
    color: 0x3ec47c,
    sssColor: 0xb6f772,
    glow: 0.44,
    shape: sh,
    translucency: 0.88,
    sssStrength: 0.90,
    dicStrength: 0.32,
    bumpScale: 0.26,
    tremble: 0.016,
  });
  const symBase = new THREE.IcosahedronGeometry(0.108, 4);
  symBase.deleteAttribute('uv');
  symBase.deleteAttribute('normal');
  const symGeo = mergeVertices(symBase, 1e-4);
  symBase.dispose();
  {
    const pos = symGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r = Math.hypot(x, y, z) || 1;
      const ux = x / r, uy = y / r, uz = z / r;
      // Subtle organic phototroph asymmetry + delicate equatorial thylakoid division furrow
      const furrow = 1 - 0.065 * Math.exp(-uz * uz * 18);
      const lump = 1 + 0.044 * Math.sin(ux * 5.2 + 0.7) * Math.cos(uy * 4.8 - 0.5) + 0.028 * Math.sin(uz * 7.5 + ux * 4.1);
      const k = furrow * lump;
      pos.setXYZ(i, x * k * 0.96, y * k * 0.96, z * k * 1.12);
    }
    symGeo.computeVertexNormals();
  }
  symGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.8);
  const sym1 = new THREE.Mesh(symGeo, symMat);
  sym1.position.set(0.08, -0.08, -0.36);
  sym1.frustumCulled = false;
  sym1.visible = false;
  const sym2 = new THREE.Mesh(symGeo, symMat);
  sym2.position.set(-0.11, 0.1, -0.52);
  sym2.scale.setScalar(0.82);
  sym2.frustumCulled = false;
  sym2.visible = false;
  const sym3 = new THREE.Mesh(symGeo, symMat);
  sym3.position.set(0.12, 0.11, -0.18);
  sym3.scale.setScalar(0.76);
  sym3.frustumCulled = false;
  sym3.visible = false;
  cell.body.add(sym1, sym2, sym3);
  attach.endosymbionts = { list: [sym1, sym2, sym3], mat: symMat };

  // 8. Extra Lateral Flagella pool (up to 6 additional AA silk whips when Motor Array is evolved)
  const extraFlagella = [];
  const flRng = mulberry32(4242);
  for (let i = 0; i < 6; i++) {
    const phi = (i / 6) * Math.PI * 2 + 0.5;
    const z = -0.35 + (i % 3) * 0.34;
    const normal = v3(Math.cos(phi), Math.sin(phi), 0).normalize();
    const root = v3(normal.x * (R_INNER + MOTOR_REACH), normal.y * (R_INNER + MOTOR_REACH), z);
    const fl = new Flagellum({
      root,
      normal,
      length: 4.0 + flRng() * 1.4,
      rng: flRng,
      parent: cell.body,
      motor: null,
      segments: 72,
      depthSpine: true,
    });
    fl.pivot.visible = false;
    extraFlagella.push(fl);
  }
  attach.extraFlagella = extraFlagella;

  return attach;
}

// ------------------------------------------------------------------------------------- the cell
export class Bacterium {
  constructor({ hero = false, seed = 1, flagella = hero ? 6 : 4, scale = 1, tint, H = 0.5, wall, detail = hero ? 'high' : 'low' } = {}) {
    const rng = mulberry32(seed);
    this.hero = hero;
    this.detail = detail;
    this.kind = hero ? CELL_KIND.hero : CELL_KIND.rod;
    this.R = 0.5;
    this.H = H;
    this.R_INNER = R_INNER;
    this._baseTint = new THREE.Color(tint ?? (hero ? ORGANELLE.jelly : 0xd4e8ec));
    this.tint = this._baseTint.clone();
    this.group = new THREE.Group();
    this.group.scale.setScalar(scale);
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.flowAmp = hero ? 0.085 : 0.07;
    this.wobbleBoost = 1;
    this.shape = createCellShape({ amp: this.flowAmp, speed: 0.55, seed: rng() * 10, wobble: 0.006 });
    this.setWall(wall ?? (hero ? 0 : 1));
    this.anchors = [];
    this.anchorRefs = [];
    this.sites = { pts: [], complexI: [], sdh: [], bo3: [], bd: [], atpSynthase: [], motors: [], ribosomes: [], receptors: null, granules: [] };
    this.volume = null;
    this.prevQuat = null;
    this.turnTarget = new THREE.Vector2();
    this.dentsWereActive = false;
    this.flagPhase = 0;

    // Evolution & combat animation state
    this._formTarget = FORM_VECTORS.rod.clone();
    this._formShiftTime = 0.4;
    this._coatTarget = new THREE.Vector4(this.wall, 0, 0, 0);
    this._hitDir = new THREE.Vector3(0, 0, 1);
    this._hitAmp = 0;
    this._rippleAmp = 0;
    this._ripplePhase = 0;
    this._spearLunge = 0;
    this._extraFlagCount = 0;
    this._endosymbiontCount = 0;
    this._evoAttach = null;
    this._evoClock = 0;

    const taken = [];
    const energy = hero ? this.energySide() : null;
    if (energy) taken.push(energy.uptake.pos, energy.tca.pos);
    const motorPlaces = scatterOnMembrane(rng, flagella, taken, { minDist: 0.3, zMin: -0.75, zMax: 0.45 });
    if (H !== 0.5) for (const pl of motorPlaces) pl.pos.z += Math.sign(pl.pos.z || 1) * (H - 0.5) * Math.min(Math.abs(pl.pos.z) / 0.5, 1);

    const lowDetail = detail === 'low' && !hero;
    if (!lowDetail) {
      // Delicate wet-mount translucent sea-glass protein rings that blend seamlessly into the periplasm.
      this.motors = new Complexes(this, motorPlaces, {
        geo: geo('motorStator'),
        color: 0x3b6e72,
        rotorGeo: geo('motorRotor'),
        rotorColor: 0x529290,
        restBase: 0x456e75,
        depth: 0.05,
        glow: 0.04,
        translucency: 0.86,
        sssStrength: 0.72,
        dicStrength: 0.30,
        bumpScale: 0.14,
        restMix: 0.88,
      });
      this.complexes = [this.motors];
    } else {
      this.motors = null;
      this.complexes = [];
    }

    const flagSegs = lowDetail ? 48 : 84;
    this.flagella = motorPlaces.map((pl) => {
      const motor = new THREE.Object3D();
      this.body.add(motor);
      this.track(motor, pl.pos.clone());
      return new Flagellum({
        root: pl.pos.clone().addScaledVector(pl.normal, MOTOR_REACH),
        normal: pl.normal,
        length: 4.4 + rng() * 1.6,
        rng,
        parent: this.body,
        motor,
        segments: flagSegs,
        depthSpine: !lowDetail,
      });
    });
    if (this.motors) this.motors.extraSpin = (i) => this.flagella[i].phase;

    if (hero) this.buildHero(rng, taken, energy);
  }

  energySide() {
    const side = Math.atan2(-0.75, -0.6);
    const at = (phi, z) => onCapsule(v3(Math.cos(phi), Math.sin(phi), z), R_INNER);
    return { uptake: at(side, 0.36), tca: at(side + 0.3, -0.36) };
  }

  buildHero(rng, taken, energy) {
    const recipes = [
      ['complexI', 'bo3', 'atpSynthase', 'atpSynthase', 'bd'],
      ['complexI', 'bo3', 'atpSynthase', 'sdh'],
      ['complexI', 'bo3', 'atpSynthase', 'bd'],
      ['complexI', 'bo3', 'atpSynthase', 'sdh', 'bd'],
      ['complexI', 'bo3', 'atpSynthase'],
      ['pts', 'pts', 'pts', 'pts'],
    ];
    const centres = scatterOnMembrane(rng, recipes.length, taken, { minDist: 0.34, zMin: -0.85, zMax: 0.55 });
    const patches = [
      fillPatch(rng, energy.uptake, ['pts', 'pts', 'pts', 'pts']),
      fillPatch(rng, energy.tca, ['sdh', 'complexI', 'bo3', 'atpSynthase', 'atpSynthase']),
      ...centres.map((c, i) => fillPatch(rng, c, recipes[i])),
    ];
    this.patches = patches;
    const byKind = {};
    for (const p of patches) for (const m of p.members) (byKind[m.kind] ??= []).push(m);

    const sdh0 = byKind.sdh[0];
    const n = sdh0.normal;
    const { along } = membraneFrame(n);
    const tilt = 0.6;
    const axis = n.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(along, Math.sin(tilt)).normalize();
    const U = n.clone().addScaledVector(axis, -n.dot(axis)).normalize();
    const V = axis.clone().cross(U);
    const radius = 0.1;
    const tcaCentre = sdh0.pos.clone().addScaledVector(n, -0.05).addScaledVector(U, -radius);
    const tcaNames = ['fumarase', 'malate dehydrogenase', 'citrate synthase', 'aconitase', 'isocitrate dehydrogenase', 'α-ketoglutarate dehydrogenase', 'succinyl-CoA synthetase'];
    const tcaSizes = [0.016, 0.013, 0.018, 0.016, 0.014, 0.024, 0.017];
    const tcaLobes = [4, 2, 4, 3, 2, 4, 4];
    const tcaEnzymes = tcaNames.map((name, k) => {
      const a = 0.55 + (k * (Math.PI * 2 - 1.1)) / (tcaNames.length - 1);
      const pos = tcaCentre.clone().addScaledVector(U, Math.cos(a) * radius).addScaledVector(V, Math.sin(a) * radius).addScaledVector(axis, (rng() - 0.5) * 0.012);
      return { pos, radius: tcaSizes[k], lobes: tcaLobes[k], name };
    });

    const pa = energy.uptake;
    const fr = membraneFrame(pa.normal);
    const glyNames = ['phosphoglucose isomerase', 'phosphofructokinase', 'aldolase', 'triose phosphate isomerase', 'GAPDH', 'phosphoglycerate kinase', 'phosphoglycerate mutase', 'enolase', 'pyruvate kinase'];
    const glySizes = [0.015, 0.016, 0.014, 0.012, 0.017, 0.013, 0.012, 0.015, 0.018];
    const glyLobes = [2, 4, 2, 2, 4, 2, 2, 2, 4];
    const glycolysisEnzymes = glyNames.map((name, k) => ({
      pos: pa.pos.clone().addScaledVector(pa.normal, -(0.056 + 0.009 * k)).addScaledVector(fr.along, -0.037 * k).addScaledVector(fr.round, 0.028 * Math.sin(0.8 * k)),
      radius: glySizes[k],
      lobes: glyLobes[k],
      name,
    }));
    const glyCentre = glycolysisEnzymes.reduce((s, e) => s.add(e.pos), v3(0, 0, 0)).multiplyScalar(1 / glycolysisEnzymes.length);
    const receptorDir = v3(0.22, 0.1, 1).normalize();

    this.volume = {
      nucleoid: v3(0, 0, -0.06),
      nucleoidScale: 1,
      plasmid: v3(0.17, 0.17, -0.5),
      plasmidRadius: 0.06,
      granules: [
        { pos: v3(-0.17, 0.15, 0.46), radius: 0.05, kind: 'glycogen' },
        { pos: v3(-0.2, 0.06, 0.1), radius: 0.038, kind: 'glycogen' },
        { pos: v3(0.22, 0.12, -0.2), radius: 0.04, kind: 'polyphosphate' },
      ],
      tca: { center: tcaCentre, radius, axis, activity: 0.35, enzymes: tcaEnzymes, gap: sdh0.pos.clone().addScaledVector(n, -0.05) },
      glycolysis: glyCentre,
      glycolysisEnzymes,
      glycolysisActivity: 0.35,
      receptorDir,
      receptorRadius: 0.14,
      receptorZ: 0.5 + R_INNER * Math.cos(Math.acos(receptorDir.z) + 0.14 / R_INNER),
      receptorGlow: 0.2,
      receptorFlash: 0,
      protonGlow: 0.5,
      rafts: patches.map((p) => ({ pos: p.centre.pos, normal: p.centre.normal, radius: p.radius })),
      vesicles: [],
      // Live evolution & combat descriptors read by CellPass
      form: this.shape.uForm.value,
      coat: new THREE.Vector4(this.wall, 0, 0, 0),
      hit: new THREE.Vector4(0, 0, 1, 0),
    };
    const vol = this.volume;
    Object.assign(this.sites, {
      glycolysis: vol.glycolysis,
      glycolysisEnzymes,
      tca: vol.tca,
      nucleoid: vol.nucleoid,
      plasmid: vol.plasmid,
      granules: vol.granules,
      receptors: {
        pos: v3(0, 0, 0.5).addScaledVector(receptorDir, R_INNER - 0.03),
        normal: receptorDir.clone(),
        flash: (s = 1) => { vol.receptorFlash = Math.min(1.5, vol.receptorFlash + s); },
      },
    });

    const kinds = [
      ['pts', { geo: geo('pts'), color: ORGANELLE.pts, depth: 0.025 }],
      ['complexI', { geo: geo('complexI'), color: ORGANELLE.complexI, depth: 0.045 }],
      ['sdh', { geo: geo('sdh'), color: ORGANELLE.sdh, depth: 0.03 }],
      ['bo3', { geo: geo('bo3'), color: ORGANELLE.bo3, depth: 0.012 }],
      ['bd', { geo: geo('bd'), color: 0xa64b8c, depth: 0.012 }],
      ['atpSynthase', { geo: geo('atpStator'), color: ORGANELLE.atpSynthase, rotorGeo: geo('atpRotor'), rotorColor: ORGANELLE.atpRotor, markGeo: geo('atpMark'), depth: 0.045, spinSign: -1 }],
    ];
    this.sites.motors = this.motors ? this.motors.sites : [];
    for (const [key, opts] of kinds) {
      const c = new Complexes(this, byKind[key] ?? [], opts);
      this.complexes.push(c);
      this.sites[key] = c.sites;
    }

    this.buildPolysomes(rng);
    this.buildMotes(rng);

    const at = (ref) => {
      const o = new THREE.Object3D();
      this.body.add(o);
      this.track(o, ref);
      return o;
    };
    const atp = this.sites.atpSynthase[0];
    const rib = this.sites.ribosomes[3] ?? { pos: v3(0, 0.26, 0.3) };
    this.anchor('envelope', 'Cell envelope', 'Outer membrane · periplasm · inner membrane', at(v3(0, 0.5, 0.15)), { angle: -60, len: 80 });
    this.anchor('nucleoid', 'Nucleoid', 'Circular chromosome · 4.6 Mbp', at(v3(0, 0.08, -0.1)), { angle: 165, len: 130, interior: true });
    this.anchor('plasmid', 'Plasmid', 'Autonomous DNA ring · transferable', at(vol.plasmid.clone()), { angle: 140, len: 90, interior: true });
    this.anchor('polysome', 'Polysome', 'Ribosomes translating one mRNA · primary ATP sink', at(rib.pos.clone()), { angle: -20, len: 110, interior: true });
    this.anchor('receptors', 'Chemoreceptor array', 'Senses dissolved sugar and oxygen gradients', at(this.sites.receptors.pos.clone()), { angle: -125, len: 90 });
    this.anchor('glycogen', 'Glycogen granule', 'Stored glucose polymer reserve', at(vol.granules[0].pos.clone()), { angle: -150, len: 80, interior: true });
    this.anchor('polyP', 'Polyphosphate granule', 'Inorganic phosphate and energy reserve', at(vol.granules[2].pos.clone()), { angle: 30, len: 80, interior: true });
    this.anchor('atpSynthase', 'ATP synthase', '10 H⁺ per turn · synthesizes 3 ATP', at(atp.inner.clone()), { angle: 20, len: 100, interior: true });
    this.anchor('glycolysis', 'Glycolysis', 'Glucose → 2 pyruvate · net +2 ATP, +2 NADH', at(glycolysisEnzymes[4].pos.clone()), { angle: 150, len: 90, interior: true });
    this.anchor('tca', 'TCA cycle', 'Pyruvate oxidation · +2 NADH, +1 NADPH, +1 QH₂, +1 ATP', at(tcaCentre.clone()), { angle: -160, len: 90, interior: true });
    const f = this.flagella[0];
    if (f) {
      this.anchor('motor', 'Flagellar motor', 'Proton-driven rotary turbine · ~100 rev/s', f.motor, { angle: -150, len: 70 });
      this.anchor('flagellum', 'Flagellum', 'Helical flagellin filament · ~20 nm diameter', f.tip, { angle: -35, len: 60 });
    }
  }

  buildPolysomes(rng) {
    const vol = this.volume;
    const avoid = [
      ...vol.granules.map((g) => ({ p: g.pos, r: g.radius + 0.04 })),
      ...vol.tca.enzymes.map((e) => ({ p: e.pos, r: e.radius + 0.045 })),
      { p: vol.plasmid, r: 0.11 },
      ...vol.glycolysisEnzymes.map((e) => ({ p: e.pos, r: e.radius + 0.04 })),
    ];
    const ok = (p) => avoid.every((a) => a.p.distanceTo(p) > a.r) && Math.hypot(p.x, p.y) < 0.32 && Math.abs(p.z) < 0.62;
    const strands = [];
    const ribs = [];
    for (let k = 0; ribs.length < 28 && k < 12; k++) {
      let pts;
      for (let attempt = 0; attempt < 60; attempt++) {
        const phi = (k / 4) * Math.PI * 2 + rng() * 1.2 + attempt * 0.37;
        const p = v3(Math.cos(phi) * 0.28, Math.sin(phi) * 0.28, (rng() - 0.5) * 0.8);
        let dphi = (rng() < 0.5 ? -1 : 1) * 0.14;
        let dz = (rng() - 0.5) * 0.06;
        pts = [];
        for (let i = 0; i < 7 && ok(p); i++) {
          pts.push(p.clone());
          const a = Math.atan2(p.y, p.x) + dphi;
          const r = THREE.MathUtils.clamp(Math.hypot(p.x, p.y) + (rng() - 0.5) * 0.03, 0.26, 0.31);
          p.set(Math.cos(a) * r, Math.sin(a) * r, p.z + dz);
          dphi += (rng() - 0.5) * 0.05;
          dz += (rng() - 0.5) * 0.03;
        }
        if (pts.length === 7) break;
      }
      if (!pts || pts.length < 4) continue;
      ribs.push(...pts);
      const head = pts[0].clone().multiplyScalar(2).sub(pts[1]);
      const tail = pts[pts.length - 1].clone().multiplyScalar(2).sub(pts[pts.length - 2]);
      strands.push(buildCurveRibbonGeometry(new THREE.CatmullRomCurve3([head, ...pts, tail]), 48, 0.0045));
    }
    const merged = strands.length ? mergeGeometries(strands, false) : new THREE.BufferGeometry();
    for (const s of strands) s.dispose();
    merged.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.8);
    const mrna = new THREE.Mesh(
      merged,
      mrnaMaterial({ color: ORGANELLE.mrna, shape: this.shape }),
    );
    mrna.frustumCulled = false;
    mrna.renderOrder = 2;
    this.body.add(mrna);

    const mesh = new THREE.InstancedMesh(
      geo('ribosome'),
      cellMaterial({ glow: 0.14, jitter: 0.0025, tremble: 0.018, sssStrength: 0.56, dicStrength: 0.26, bumpScale: 0.20, shape: this.shape, translucency: 0.56 }),
      ribs.length,
    );
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
    mesh.frustumCulled = true;
    const base = new THREE.Color(ORGANELLE.ribosome);
    const rest = base.clone().lerp(new THREE.Color(0xc4ded8), 0.30);
    ribs.forEach((p, i) => {
      _q.setFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6));
      mesh.setMatrixAt(i, _m.compose(p, _q, _s.setScalar(0.9 + rng() * 0.2)));
      mesh.setColorAt(i, rest);
    });
    _s.setScalar(1);
    this.body.add(mesh);
    this.ribosomeMesh = mesh;
    this.ribosomeBase = base;
    this.ribosomeRest = rest;
    this.sites.ribosomes = ribs.map((p) => {
      const site = { pos: p.clone(), glow: 0, flash: (s = 1) => { site.glow = Math.min(2, site.glow + s); } };
      return site;
    });
  }

  buildMotes(rng) {
    const n = 24;
    const mesh = new THREE.InstancedMesh(
      lump(rng, 1, { detail: 2 }),
      cellMaterial({ glow: 0.10, jitter: 0.004, tremble: 0.018, sssStrength: 0.52, dicStrength: 0.24, shape: this.shape, translucency: 0.56 }),
      n,
    );
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
    mesh.frustumCulled = true;
    const nuc = this.volume.nucleoid;
    const tints = [ORGANELLE.cytosol, 0x7e6dc9, 0x58a4c4];
    for (let i = 0; i < n; i++) {
      do {
        _p.set((rng() * 2 - 1) * 0.34, (rng() * 2 - 1) * 0.34, (rng() * 2 - 1) * 0.84);
      } while (Math.hypot(_p.x, _p.y, Math.max(Math.abs(_p.z) - 0.5, 0)) > 0.33 || ((_p.x - nuc.x) ** 2 + (_p.y - nuc.y) ** 2) / 0.05 + ((_p.z - nuc.z) / 0.45) ** 2 < 1);
      _q.setFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6));
      _v.set(1, 0.75 + rng() * 0.4, 0.75 + rng() * 0.4).multiplyScalar(0.0065 + rng() * 0.0045);
      mesh.setMatrixAt(i, _m.compose(_p, _q, _v));
      mesh.setColorAt(i, _c.setHex(tints[i % 3]).lerp(MEMBRANE_REST, 0.32));
    }
    this.body.add(mesh);
  }

  track(obj, ref) {
    this.anchorRefs.push({ obj, ref });
    flowPoint(this.shape, ref, obj.position);
  }

  anchor(key, title, sub, obj, { angle = -40, len = 70, interior = false } = {}) {
    this.anchors.push({ key, title, sub, obj, angle, len, interior });
  }

  setDent(i, opts) {
    setDent(this.shape, i, opts);
  }

  setWall(w) {
    this.wall = w;
    this.shape.uFlowAmp.value = this.flowAmp * (1 - 0.75 * w);
    if (this._coatTarget) this._coatTarget.x = w;
    if (this.volume?.coat) this.volume.coat.x = w;
  }

  // Applies live evolutionary visual traits (form, coat, pigment, attachments) with smooth easing.
  applyEvolution(evoStats) {
    const v = evoStats?.visuals ?? evoStats;
    if (!v) return;
    if (typeof evoStats?.formShiftTime === 'number' && evoStats.formShiftTime > 0.02) {
      this._formShiftTime = evoStats.formShiftTime;
    }
    if (v.hasWall !== undefined) {
      const wallVal = Number(v.hasWall);
      if (wallVal !== this.wall) {
        this.setWall(wallVal);
        this.triggerMembraneRipple(0.65);
      }
    }
    if (v.form !== undefined || v.hasWall !== undefined) {
      const formKey = this.wall > 0.5 ? 'rod' : (v.form ?? 'rod');
      const nextForm = FORM_VECTORS[formKey] ?? FORM_VECTORS.rod;
      if (!this._formTarget.equals(nextForm)) {
        this._formTarget.copy(nextForm);
        this.triggerMembraneRipple(0.75);
      }
    }

    const capVal = v.hasCapsule !== undefined ? Number(v.hasCapsule) : this._coatTarget.y;
    const bioVal = v.biolum !== undefined ? Number(v.biolum) : this._coatTarget.z;
    let pigTint = this._coatTarget.w;
    if (v.rhodopsin !== undefined || v.carotenoid !== undefined) {
      const rho = Number(v.rhodopsin ?? 0);
      const car = Number(v.carotenoid ?? 0);
      pigTint = car > 0 && rho > 0 ? 0.55 * car : car > 0 ? car : -rho;
      this.tint.copy(this._baseTint);
      if (rho > 0 && car > 0) this.tint.lerp(_c.setHex(0xf2d0e4), 0.35);
      else if (rho > 0) this.tint.lerp(_c.setHex(0xdcbef8), 0.35 * rho);
      else if (car > 0) this.tint.lerp(_c.setHex(0xffe0b2), 0.35 * car);
    }
    this._coatTarget.set(this.wall, capVal, bioVal, pigTint);

    const extraFlag = v.extraFlagella !== undefined ? Math.max(0, Math.min(6, Math.round(v.extraFlagella))) : this._extraFlagCount;
    const symCount = v.endosymbionts !== undefined
      ? (Array.isArray(v.endosymbionts) ? v.endosymbionts.length : Number(v.endosymbionts))
      : this._endosymbiontCount;
    const hasSpear = v.hasSpear !== undefined ? !!v.hasSpear : (this._evoAttach?.spear.group.visible ?? false);
    const hasPili = v.hasPili !== undefined ? !!v.hasPili : (this._evoAttach?.pili.visible ?? false);
    const hasThylakoids = v.hasThylakoids !== undefined ? !!v.hasThylakoids : (this._evoAttach?.thylakoids.mesh.visible ?? false);
    const hasCarboxysomes = v.hasCarboxysomes !== undefined ? !!v.hasCarboxysomes : (this._evoAttach?.carboxysomes.visible ?? false);
    const hasMagnetosomes = v.hasMagnetosomes !== undefined ? !!v.hasMagnetosomes : (this._evoAttach?.magnetosomes.visible ?? false);
    const hasGasVesicles = v.hasGasVesicles !== undefined ? !!v.hasGasVesicles : (this._evoAttach?.gasVesicles.visible ?? false);

    const needsAttach = extraFlag > 0 || hasSpear || hasPili || hasThylakoids || hasCarboxysomes || hasMagnetosomes || hasGasVesicles || symCount > 0;
    if (needsAttach && !this._evoAttach && this.hero) {
      this._evoAttach = buildEvolutionAttachments(this);
    }
    this._extraFlagCount = extraFlag;
    this._endosymbiontCount = symCount;

    const a = this._evoAttach;
    if (a) {
      a.spear.group.visible = hasSpear;
      a.pili.visible = hasPili;
      a.thylakoids.mesh.visible = hasThylakoids;
      a.carboxysomes.visible = hasCarboxysomes;
      a.magnetosomes.visible = hasMagnetosomes;
      a.gasVesicles.visible = hasGasVesicles;
      a.endosymbionts.list[0].visible = symCount >= 1;
      a.endosymbionts.list[1].visible = symCount >= 2;
      a.endosymbionts.list[2].visible = symCount >= 3;
      for (let i = 0; i < a.extraFlagella.length; i++) {
        a.extraFlagella[i].pivot.visible = i < extraFlag;
      }
    }
  }

  // Smooth elastic uWobble pulse across the membrane (for form shifts, clean seals, and tumbles).
  triggerMembraneRipple(strength = 0.7) {
    const s = THREE.MathUtils.clamp(Number(strength) || 0, 0, 2.0);
    if (s <= 0) return;
    this._rippleAmp = Math.min(1.8, Math.max(this._rippleAmp, s));
    this._ripplePhase = 0;
  }

  // Viscous combat hit impact dent (world direction converted to hero body space; zero allocation).
  triggerHitDent(worldDir, amp = 0.24) {
    if (worldDir) {
      this.body.getWorldQuaternion(_wq);
      _invQ.copy(_wq).invert();
      _v.copy(worldDir).applyQuaternion(_invQ);
      if (_v.lengthSq() > 1e-6) this._hitDir.copy(_v).normalize();
    } else {
      this._hitDir.set(0, 0, 1);
    }
    this._hitAmp = Math.min(0.42, Math.max(this._hitAmp, amp));
    if (this.volume?.hit) {
      this.volume.hit.set(this._hitDir.x, this._hitDir.y, this._hitDir.z, this._hitAmp);
    }
    this.triggerMembraneRipple(Math.min(1.2, amp * 2.2));
  }

  // Triggers the T6SS contractile front spear lunge animation.
  triggerSpearStrike() {
    this._spearLunge = 1.0;
  }

  // Effective collision & visual body radius in world units, accounting for current evolutionary form.
  getRadius() {
    const s = this.group.scale.x;
    const f = this.shape.uForm.value;
    return (this.R * Math.max(f.x, f.y) + this.H * 0.45 * f.z) * s;
  }

  get visible() {
    return this.group.visible;
  }

  update(dt, { thrust = 0, bundle = 0.6, omega = 20 } = {}) {
    const sh = this.shape;
    sh.uThrust.value += (thrust - sh.uThrust.value) * (1 - Math.exp(-dt / 0.25));
    let rippleWobble = 0;
    if (this._rippleAmp > 1e-4) {
      this._ripplePhase += dt * 16.5;
      this._rippleAmp *= Math.exp(-dt * 4.2);
      if (this._rippleAmp < 1e-4) this._rippleAmp = 0;
      rippleWobble = this._rippleAmp * (0.011 + 0.005 * Math.sin(this._ripplePhase));
    }
    sh.uWobble.value = (0.006 + 0.004 * sh.uThrust.value + rippleWobble) * this.wobbleBoost;
    this.followTurn(dt);
    syncShape(sh, this.body);

    let dentsActive = false;
    const dn = sh.uDentN.value;
    for (let i = 0; i < MAX_DENTS; i++) {
      if (dn[i].w > 0) { dentsActive = true; break; }
    }
    const dentsMoved = dentsActive || this.dentsWereActive;
    this.dentsWereActive = dentsActive;

    this.group.getWorldQuaternion(_wq);
    this.flagPhase += omega * dt;
    const scale = this.group.scale.x;
    const flagella = this.flagella;
    for (let i = 0; i < flagella.length; i++) {
      const f = flagella[i];
      _shift.set(0, 0, 0);
      if (dentsActive) dentShift(sh, f.root, _shift);
      f.update(dt, bundle, this.flagPhase, _wq, sh, _shift, scale);
    }
    if (this._evoAttach && this._extraFlagCount > 0) {
      const ex = this._evoAttach.extraFlagella;
      for (let i = 0; i < this._extraFlagCount; i++) {
        const f = ex[i];
        _shift.set(0, 0, 0);
        if (dentsActive) dentShift(sh, f.root, _shift);
        f.update(dt, bundle, this.flagPhase, _wq, sh, _shift, scale);
      }
    }
    for (let i = 0; i < this.complexes.length; i++) this.complexes[i].update(dt, dentsMoved);
    for (let i = 0; i < this.anchorRefs.length; i++) {
      const ar = this.anchorRefs[i];
      flowPoint(sh, ar.ref, ar.obj.position);
    }
    if (this.hero) this.updateHero(dt);
  }

  followTurn(dt) {
    this.body.getWorldQuaternion(_q);
    if (this.prevQuat && dt > 0) {
      _q2.copy(this.prevQuat).invert().multiply(_q);
      const w = Math.min(1, Math.abs(_q2.w));
      const angle = 2 * Math.acos(w);
      const s = Math.sqrt(Math.max(1 - w * w, 1e-12));
      const sign = _q2.w < 0 ? -1 : 1;
      const wx = angle > 1e-6 ? ((_q2.x / s) * angle * sign) / dt : 0;
      const wy = angle > 1e-6 ? ((_q2.y / s) * angle * sign) / dt : 0;
      this.turnTarget.set(THREE.MathUtils.clamp(0.14 * wy, -0.45, 0.45), THREE.MathUtils.clamp(-0.14 * wx, -0.45, 0.45));
    } else this.prevQuat = new THREE.Quaternion();
    this.prevQuat.copy(_q);
    this.shape.uTurn.value.lerp(this.turnTarget, 1 - Math.exp(-dt / 0.3));
  }

  updateHero(dt) {
    const fade = Math.exp(-dt / 0.45);
    const vol = this.volume;
    vol.receptorFlash *= Math.exp(-dt / 0.6);

    // Smooth morphological form & membrane coat transitions honoring evoStats.formShiftTime
    const formTau = Math.max(0.06, this._formShiftTime * 0.34);
    const formLerp = 1 - Math.exp(-dt / formTau);
    const fCur = this.shape.uForm.value;
    fCur.lerp(this._formTarget, formLerp);
    if (vol.coat) vol.coat.lerp(this._coatTarget, 1 - Math.exp(-dt * 5.0));

    // Smooth combat hit-dent decay
    if (this._hitAmp > 0.001) {
      this._hitAmp *= Math.exp(-dt * 4.5);
      if (this._hitAmp < 0.001) this._hitAmp = 0;
      if (vol.hit) vol.hit.set(this._hitDir.x, this._hitDir.y, this._hitDir.z, this._hitAmp);
    }

    // Animate active evolutionary attachments (spear strike lunge, endosymbiont gentle pulse)
    if (this._evoAttach) {
      this._evoClock += dt;
      const sp = this._evoAttach.spear;
      if (this._spearLunge > 0.001) {
        this._spearLunge = Math.max(0, this._spearLunge - dt * 2.6);
        const s = this._spearLunge;
        const thrustOut = Math.sin(Math.min(1, (1 - s) * 4.2) * Math.PI * 0.5) * s;
        sp.tipMesh.position.z = thrustOut * 0.78;
        sp.tipMat.uniforms.uPulse.value = 1 + thrustOut * 1.8;
      } else if (sp.tipMesh.position.z !== 0) {
        sp.tipMesh.position.z = 0;
        sp.tipMat.uniforms.uPulse.value = 1;
      }
      if (this._endosymbiontCount > 0) {
        const pulse = 1 + 0.07 * Math.sin(this._evoClock * 2.4);
        const sym = this._evoAttach.endosymbionts;
        sym.list[0].scale.setScalar(pulse);
        if (this._endosymbiontCount >= 2) sym.list[1].scale.setScalar(0.82 * (1 + 0.07 * Math.cos(this._evoClock * 2.1)));
        if (this._endosymbiontCount >= 3) sym.list[2].scale.setScalar(0.76 * (1 + 0.07 * Math.sin(this._evoClock * 2.7 + 1.4)));
        sym.mat.uniforms.uPulse.value = 0.92 + 0.2 * Math.sin(this._evoClock * 2.4);
      }
    }

    let changed = false;
    const ribs = this.sites.ribosomes;
    for (let i = 0; i < ribs.length; i++) {
      const s = ribs[i];
      if (s.glow < 1e-3 && !s.lit) continue;
      s.glow = s.glow > 1e-3 ? s.glow * fade : 0;
      s.lit = s.glow > 0;
      this.ribosomeMesh.setColorAt(i, lit(this.ribosomeRest, this.ribosomeBase, s.glow));
      changed = true;
    }
    if (changed) this.ribosomeMesh.instanceColor.needsUpdate = true;
  }
}

// ------------------------------------------------------------------------------------- husk
export function createHusk(of, { tint = 0xf1f1e6, seed = 7 } = {}) {
  const group = new THREE.Group();
  of.body.updateWorldMatrix(true, false);
  of.body.matrixWorld.decompose(group.position, group.quaternion, group.scale);
  const body = new THREE.Group();
  group.add(body);
  const shape = createCellShape({ amp: 0.012, speed: 0.3, seed, wobble: 0 });
  return {
    group,
    body,
    shape,
    kind: CELL_KIND.rod,
    R: of.R + 0.025,
    H: of.H,
    tint: new THREE.Color(tint),
    volume: null,
    husk: true,
    wall: 0,
    split: 0,
    get visible() {
      return group.visible;
    },
    update() {
      syncShape(shape, body);
    },
  };
}

// ------------------------------------------------------------------------------------- cocci
export class Coccus {
  constructor({ seed = 3, count = 4, scale = 1, tint = 0xfff0d8 } = {}) {
    const rng = mulberry32(seed);
    this.group = new THREE.Group();
    this.group.scale.setScalar(scale);
    this.cells = [];
    const centres = [v3(0, 0, 0)];
    for (let tries = 0; centres.length < count && tries < 400; tries++) {
      const from = centres[(rng() * centres.length) | 0];
      const p = from.clone().add(v3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar(0.88));
      if (centres.every((c) => c.distanceTo(p) >= 0.86)) centres.push(p);
    }
    const mid = centres.reduce((a, c) => a.add(c), v3(0, 0, 0)).multiplyScalar(1 / centres.length);
    for (const c of centres) {
      const body = new THREE.Group();
      body.position.copy(c).sub(mid);
      body.quaternion.setFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6));
      this.group.add(body);
      const group = this.group;
      this.cells.push({
        body,
        shape: createCellShape({ amp: 0.03, speed: 0.35, seed: rng() * 10, wobble: 0.004 }),
        kind: CELL_KIND.coccus,
        R: 0.42,
        H: 0,
        tint: new THREE.Color(tint).offsetHSL((rng() - 0.5) * 0.03, 0, 0),
        volume: null,
        get visible() {
          return group.visible;
        },
      });
    }
  }

  update() {
    for (const c of this.cells) syncShape(c.shape, c.body);
  }
}
