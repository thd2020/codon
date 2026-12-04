import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCellShape, syncShape, setDent, dentShift, flowPoint, organicMaterial, mulberry32, MAX_DENTS } from './materials.js';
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

// Keep Early-Z enabled on opaque cell geometry (nearFade: false by default).
const cellMaterial = (opts) => organicMaterial({ nearFade: false, ...opts });

// ------------------------------------------------------------------------------------- fast procedural geometry
// Builds lean, biologically faithful molecular meshes directly from analytical ellipsoids,
// tapered tubes, and lobed rings (<10 ms total boot vs 808 ms MarchingCubes, ~12× fewer tris).
const piece = {
  ell: (c, rx, ry, rz, lobes = 0, amp = 0) => ({ k: 'e', c, r: v3(rx, ry, rz), lobes, amp }),
  ball: (c, r) => ({ k: 'e', c, r: v3(r, r, r), lobes: 0, amp: 0 }),
  tube: (a, b, ra, rb, bulges = 0, amp = 0) => ({ k: 't', a, b, ra, rb, bulges, amp }),
  ring: (z, R, w, h, lobes = 0, amp = 0) => ({ k: 'r', z, R, w, h, lobes, amp }),
};

function cleanPart(g) {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  if (out.attributes.uv) out.deleteAttribute('uv');
  if (!out.attributes.normal) out.computeVertexNormals();
  return out;
}

function buildPieceGeometry(pc, lump) {
  if (pc.k === 'e') {
    const wSeg = pc.lobes ? Math.min(14, Math.max(8, pc.lobes * 2)) : 8;
    const hSeg = pc.lobes ? 7 : 6;
    const g = new THREE.SphereGeometry(1, wSeg, hSeg);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i), uy = pos.getY(i), uz = pos.getZ(i);
      const s = pc.lobes ? 1 + pc.amp * Math.cos(pc.lobes * Math.atan2(uy, ux)) : 1;
      const x = pc.c.x + ux * pc.r.x * s;
      const y = pc.c.y + uy * pc.r.y * s;
      const z = pc.c.z + uz * pc.r.z;
      const w = lump ? lump * Math.sin(x * 420 + 1.3) * Math.sin(y * 470 + 0.4) * Math.sin(z * 390 + 2.2) : 0;
      pos.setXYZ(i, x + ux * w, y + uy * w, z + uz * w);
    }
    g.computeVertexNormals();
    return cleanPart(g);
  }
  if (pc.k === 't') {
    const dir = _v.subVectors(pc.b, pc.a);
    const len = dir.length();
    const mid = _w.addVectors(pc.a, pc.b).multiplyScalar(0.5);
    const hSeg = pc.bulges ? Math.min(6, pc.bulges + 2) : 2;
    const g = new THREE.CylinderGeometry(pc.rb, pc.ra, Math.max(len, 1e-4), 7, hSeg, false);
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
    }
    if (len > 1e-6) {
      _q.setFromUnitVectors(Y, dir.divideScalar(len));
      _m.compose(mid, _q, _s.set(1, 1, 1));
      g.applyMatrix4(_m);
    }
    g.computeVertexNormals();
    return cleanPart(g);
  }
  // Ring round Z axis at height pc.z
  const tubSeg = pc.lobes ? Math.min(18, Math.max(10, Math.round(pc.lobes * 0.6) * 2)) : 12;
  const g = new THREE.TorusGeometry(pc.R, pc.w, 6, tubSeg);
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
  return cleanPart(g);
}

function bake({ pieces, lump = 0.0004 }) {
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
const MEMBRANE_REST = new THREE.Color(0x86d8c6);
const REST_MIX = 0.82;
const _hsl = { h: 0, s: 0, l: 0 };
const _hslM = MEMBRANE_REST.getHSL({ h: 0, s: 0, l: 0 });
function restColor(vivid, mix) {
  vivid.getHSL(_hsl);
  let dh = _hsl.h - _hslM.h;
  dh -= Math.round(dh);
  return new THREE.Color().setHSL((_hslM.h + dh * (1 - mix) + 1) % 1, _hslM.s, _hslM.l + (_hsl.l - 0.5) * 0.12);
}
function lit(rest, vivid, glow) {
  return _c.copy(rest).lerp(vivid, Math.min(glow, 1)).multiplyScalar(1 + 0.7 * glow);
}

// One kind of membrane complex: an InstancedMesh (plus a turning rotor, and a mark on it, for ATP
// synthase and the motors), one site per instance.
export class Complexes {
  constructor(cell, places, { geo: body, color, rotorGeo, rotorColor, markGeo, depth = 0.05, glow = 0.14, shade = 0.08, spinSign = 1, restMix = REST_MIX }) {
    this.cell = cell;
    this.places = places;
    this.spinSign = spinSign;
    const n = places.length;
    const mesh = (g, gl) => {
      const m = new THREE.InstancedMesh(g, cellMaterial({ glow: gl, shape: cell.shape, translucency: 0.45 }), n);
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.5);
      m.frustumCulled = true;
      cell.body.add(m);
      return m;
    };
    this.mesh = mesh(body, glow);
    this.vivid = places.map((_, i) => new THREE.Color(color).offsetHSL(0, 0, ((i * 0.618) % 1 - 0.5) * shade));
    this.rest = this.vivid.map((c) => restColor(c, restMix));
    if (rotorGeo) {
      this.rotor = mesh(rotorGeo, glow + 0.04);
      this.rotorVivid = new THREE.Color(rotorColor);
      this.rotorRest = restColor(this.rotorVivid, restMix * 0.9);
    }
    if (markGeo) {
      this.mark = mesh(markGeo, glow + 0.25);
      this.markVivid = new THREE.Color(rotorColor).lerp(new THREE.Color(0xffffff), 0.55);
      this.markRest = restColor(this.markVivid, 0.5).offsetHSL(0, 0, 0.12);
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

// ------------------------------------------------------------------------------------- flagella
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

function taperedTube(curve, segments, radius, radial) {
  const g = new THREE.TubeGeometry(curve, segments, radius, radial, false);
  const pos = g.attributes.position;
  const c = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const k = Math.sqrt(1 - THREE.MathUtils.smoothstep(t, 0.985, 1)) * (0.75 + 0.25 * THREE.MathUtils.smoothstep(t, 0, 0.01));
    curve.getPointAt(t, c);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      _v.fromBufferAttribute(pos, idx).sub(c).multiplyScalar(k).add(c);
      pos.setXYZ(idx, _v.x, _v.y, _v.z);
    }
  }
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, curve.length * 0.5), curve.length * 0.75 + 2.2);
  return g;
}

class Flagellum {
  constructor({ root, normal, length, rng, parent, motor, segments = 56, radial = 5 }) {
    this.root = root;
    this.normal = normal;
    this.motor = motor;
    this.length = length;
    this.pivot = new THREE.Group();
    parent.add(this.pivot);
    this.material = cellMaterial({ color: ORGANELLE.flagellum, bend: true, glow: 0.3, translucency: 0.7 });
    this.curve = new Helix(length, 2.3, 0.2);
    this.filament = new THREE.Mesh(taperedTube(this.curve, segments, 0.0092, radial), this.material);
    this.filament.frustumCulled = true;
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

// ------------------------------------------------------------------------------------- evolutionary trait meshes
function buildEvolutionAttachments(cell) {
  const sh = cell.shape;
  const rng = mulberry32(907);
  const attach = {};

  // 1. T6SS Contractile Spear (emerald-violet tapered needle at front pole +Z)
  const spearGroup = new THREE.Group();
  const sheath = new THREE.CylinderGeometry(0.022, 0.036, 0.34, 8, 1);
  sheath.rotateX(Math.PI * 0.5);
  sheath.translate(0, 0, 0.86);
  const tip = new THREE.ConeGeometry(0.026, 0.44, 8, 1);
  tip.rotateX(Math.PI * 0.5);
  tip.translate(0, 0, 1.24);
  const spearSheathMat = cellMaterial({ color: 0x36e6b4, glow: 0.48, shape: sh, translucency: 0.65 });
  const spearTipMat = cellMaterial({ color: 0xc25cff, glow: 0.65, shape: sh, translucency: 0.75 });
  const sheathMesh = new THREE.Mesh(sheath, spearSheathMat);
  const tipMesh = new THREE.Mesh(tip, spearTipMat);
  sheathMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 1.0), 1.8);
  tipMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 1.2), 2.0);
  spearGroup.add(sheathMesh, tipMesh);
  spearGroup.visible = false;
  cell.body.add(spearGroup);
  attach.spear = { group: spearGroup, tipMesh, tipMat: spearTipMat, sheathMat: spearSheathMat };

  // 2. Type IV Pili (8 fine translucent grappling filaments around the front hemisphere)
  const piliParts = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.2;
    const tilt = 0.45 + (i % 2) * 0.25;
    const dx = Math.cos(ang) * Math.sin(tilt);
    const dy = Math.sin(ang) * Math.sin(tilt);
    const dz = Math.cos(tilt);
    const len = 0.52 + (i % 3) * 0.1;
    const g = new THREE.CylinderGeometry(0.0032, 0.0055, len, 4, 1);
    _q.setFromUnitVectors(Y, _v.set(dx, dy, dz).normalize());
    _p.set(dx * (0.48 + len * 0.45), dy * (0.48 + len * 0.45), 0.48 + dz * (0.48 + len * 0.45));
    g.applyMatrix4(_m.compose(_p, _q, _s.set(1, 1, 1)));
    piliParts.push(cleanPart(g));
  }
  const piliMesh = new THREE.Mesh(
    mergeGeometries(piliParts, false),
    cellMaterial({ color: 0xaef6ec, glow: 0.36, shape: sh, translucency: 0.78 }),
  );
  for (const g of piliParts) g.dispose();
  piliMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0.6), 2.2);
  piliMesh.visible = false;
  cell.body.add(piliMesh);
  attach.pili = piliMesh;

  // 3. Thylakoid Discs (3 glowing jade stacked photosynthetic lamellae inside cytoplasm flanks)
  const thyParts = [];
  const stackOffsets = [
    [0.24, 0.05, 0.14, 0.35],
    [-0.24, -0.06, -0.14, -0.35],
    [0.06, -0.24, 0.08, 1.4],
  ];
  for (const [sx, sy, sz, rotZ] of stackOffsets) {
    for (let k = 0; k < 4; k++) {
      const g = new THREE.CylinderGeometry(0.115, 0.115, 0.015, 10, 1);
      g.rotateZ(rotZ);
      g.translate(sx + Math.cos(rotZ) * (k - 1.5) * 0.028, sy + Math.sin(rotZ) * (k - 1.5) * 0.028, sz + (k - 1.5) * 0.016);
      thyParts.push(cleanPart(g));
    }
  }
  const thyMat = cellMaterial({ color: 0x26dc88, glow: 0.48, shape: sh, translucency: 0.6 });
  const thyMesh = new THREE.Mesh(mergeGeometries(thyParts, false), thyMat);
  for (const g of thyParts) g.dispose();
  thyMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.0);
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
  const carbMesh = new THREE.Mesh(
    mergeGeometries(carbParts, false),
    cellMaterial({ color: 0x52e6c8, glow: 0.36, shape: sh, translucency: 0.5 }),
  );
  for (const g of carbParts) g.dispose();
  carbMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.0);
  carbMesh.visible = false;
  cell.body.add(carbMesh);
  attach.carboxysomes = carbMesh;

  // 5. Magnetosome Chain (9 dark metallic-iridescent iron crystal beads along the body axis)
  const magParts = [];
  for (let i = 0; i < 9; i++) {
    const z = -0.52 + i * 0.13;
    const g = new THREE.OctahedronGeometry(0.022, 0);
    g.rotateY(i * 0.7);
    g.translate(0.11 + Math.sin(i * 0.55) * 0.018, -0.18, z);
    magParts.push(cleanPart(g));
  }
  const magMesh = new THREE.Mesh(
    mergeGeometries(magParts, false),
    cellMaterial({ color: 0x445a78, glow: 0.28, shape: sh, translucency: 0.72 }),
  );
  for (const g of magParts) g.dispose();
  magMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.0);
  magMesh.visible = false;
  cell.body.add(magMesh);
  attach.magnetosomes = magMesh;

  // 6. Gas Vesicles (10 pearly iridescent micro-spindles near dorsal cytoplasm)
  const gasParts = [];
  for (let i = 0; i < 10; i++) {
    const x = -0.18 + (i % 5) * 0.09 + (rng() - 0.5) * 0.02;
    const y = 0.2 + (i >= 5 ? 0.05 : -0.02);
    const z = -0.34 + Math.floor(i / 5) * 0.52 + (rng() - 0.5) * 0.14;
    const g = new THREE.OctahedronGeometry(0.026, 1);
    g.scale(0.65, 0.65, 2.2);
    g.rotateY((rng() - 0.5) * 0.35);
    g.translate(x, y, z);
    gasParts.push(cleanPart(g));
  }
  const gasMesh = new THREE.Mesh(
    mergeGeometries(gasParts, false),
    cellMaterial({ color: 0xdff8ff, glow: 0.42, shape: sh, translucency: 0.75 }),
  );
  for (const g of gasParts) g.dispose();
  gasMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.0);
  gasMesh.visible = false;
  cell.body.add(gasMesh);
  attach.gasVesicles = gasMesh;

  // 7. Captive Endosymbiont(s) (1–3 glowing green phototroph spheres pulsing gently inside cytoplasm)
  const symMat = cellMaterial({ color: 0x36f296, glow: 0.68, shape: sh, translucency: 0.65 });
  const symGeo = new THREE.IcosahedronGeometry(0.11, 1);
  const sym1 = new THREE.Mesh(symGeo, symMat);
  sym1.position.set(0.08, -0.08, -0.36);
  sym1.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.8);
  sym1.visible = false;
  const sym2 = new THREE.Mesh(symGeo, symMat);
  sym2.position.set(-0.11, 0.1, -0.52);
  sym2.scale.setScalar(0.82);
  sym2.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.8);
  sym2.visible = false;
  const sym3 = new THREE.Mesh(symGeo, symMat);
  sym3.position.set(0.12, 0.11, -0.18);
  sym3.scale.setScalar(0.76);
  sym3.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.8);
  sym3.visible = false;
  cell.body.add(sym1, sym2, sym3);
  attach.endosymbionts = { list: [sym1, sym2, sym3], mat: symMat };

  // 8. Extra Lateral Flagella pool (up to 6 additional whips when Motor Array is evolved)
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
      segments: 42,
      radial: 5,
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
    this._baseTint = new THREE.Color(tint ?? (hero ? ORGANELLE.jelly : 0xe4f0f8));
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
    this._coatTarget = new THREE.Vector4(this.wall, 0, 0, 0);
    this._hitDir = new THREE.Vector3(0, 0, 1);
    this._hitAmp = 0;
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
      this.motors = new Complexes(this, motorPlaces, {
        geo: geo('motorStator'),
        color: 0x2f9e86,
        rotorGeo: geo('motorRotor'),
        rotorColor: ORGANELLE.motor,
        depth: 0.05,
        glow: 0.12,
        restMix: 0.86,
      });
      this.complexes = [this.motors];
    } else {
      this.motors = null;
      this.complexes = [];
    }

    const flagSegs = lowDetail ? 36 : 56;
    const flagRad = lowDetail ? 4 : 5;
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
        radial: flagRad,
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
    this.anchor('envelope', 'Cell envelope', 'outer membrane · periplasm · inner membrane · no wall: it flows', at(v3(0, 0.5, 0.15)), { angle: -60, len: 80 });
    this.anchor('nucleoid', 'Nucleoid', 'circular chromosome · 4.6 million base pairs', at(v3(0, 0.08, -0.1)), { angle: 165, len: 130, interior: true });
    this.anchor('plasmid', 'Plasmid', 'small DNA ring · can be passed to other cells', at(vol.plasmid.clone()), { angle: 140, len: 90, interior: true });
    this.anchor('polysome', 'Polysome', 'ribosomes reading one mRNA · the cell’s biggest ATP sink', at(rib.pos.clone()), { angle: -20, len: 110, interior: true });
    this.anchor('receptors', 'Chemoreceptor array', 'tastes the water for sugar and oxygen', at(this.sites.receptors.pos.clone()), { angle: -125, len: 90 });
    this.anchor('glycogen', 'Glycogen granule', 'glucose stored for later', at(vol.granules[0].pos.clone()), { angle: -150, len: 80, interior: true });
    this.anchor('polyP', 'Polyphosphate granule', 'a store of phosphate and energy', at(vol.granules[2].pos.clone()), { angle: 30, len: 80, interior: true });
    this.anchor('atpSynthase', 'ATP synthase', '10 H+ turn the rotor once · 3 ATP', at(atp.inner.clone()), { angle: 20, len: 100, interior: true });
    this.anchor('glycolysis', 'Glycolysis', 'nine enzymes · glucose to 2 pyruvate (one PEP pays for the sugar’s uptake) · net +2 ATP, +2 NADH', at(glycolysisEnzymes[4].pos.clone()), { angle: 150, len: 90, interior: true });
    this.anchor('tca', 'TCA cycle', 'seven enzymes here, the eighth (SDH) in the membrane · 2 NADH + 1 NADPH (counted as NADH), 1 QH2, 1 ATP per turn', at(tcaCentre.clone()), { angle: -160, len: 90, interior: true });
    const f = this.flagella[0];
    if (f) {
      this.anchor('motor', 'Flagellar motor', this.hero ? 'runs on the proton gradient · with no wall to brace on, a real one could barely grip (Codon staging)' : 'runs on the proton gradient · ~100 rev/s', f.motor, { angle: -150, len: 70 });
      this.anchor('flagellum', 'Flagellum', 'flagellin helix · 20 nm thick', f.tip, { angle: -35, len: 60 });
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
      strands.push(taperedTube(new THREE.CatmullRomCurve3([head, ...pts, tail]), 36, 0.0042, 4));
    }
    const merged = strands.length ? mergeGeometries(strands) : new THREE.BufferGeometry();
    for (const s of strands) s.dispose();
    merged.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
    const mrna = new THREE.Mesh(merged, cellMaterial({ color: ORGANELLE.mrna, glow: 0.2, shape: this.shape, translucency: 0.4 }));
    mrna.frustumCulled = true;
    this.body.add(mrna);

    const mesh = new THREE.InstancedMesh(geo('ribosome'), cellMaterial({ glow: 0.14, jitter: 0.0025, shape: this.shape, translucency: 0.45 }), ribs.length);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
    mesh.frustumCulled = true;
    const base = new THREE.Color(ORGANELLE.ribosome);
    const rest = base.clone().lerp(new THREE.Color(0xeaf4f0), 0.35);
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
    const mesh = new THREE.InstancedMesh(lump(rng, 1, { detail: 0 }), cellMaterial({ glow: 0.1, jitter: 0.004, shape: this.shape, translucency: 0.4 }), n);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
    mesh.frustumCulled = true;
    const nuc = this.volume.nucleoid;
    const tints = [ORGANELLE.cytosol, 0x8b7ff0, 0x5fb3d9];
    for (let i = 0; i < n; i++) {
      do {
        _p.set((rng() * 2 - 1) * 0.34, (rng() * 2 - 1) * 0.34, (rng() * 2 - 1) * 0.84);
      } while (Math.hypot(_p.x, _p.y, Math.max(Math.abs(_p.z) - 0.5, 0)) > 0.33 || ((_p.x - nuc.x) ** 2 + (_p.y - nuc.y) ** 2) / 0.05 + ((_p.z - nuc.z) / 0.45) ** 2 < 1);
      _q.setFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6));
      _v.set(1, 0.75 + rng() * 0.4, 0.75 + rng() * 0.4).multiplyScalar(0.0065 + rng() * 0.0045);
      mesh.setMatrixAt(i, _m.compose(_p, _q, _v));
      mesh.setColorAt(i, _c.setHex(tints[i % 3]).lerp(MEMBRANE_REST, 0.35));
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
    if (v.hasWall !== undefined) {
      const wallVal = Number(v.hasWall);
      if (wallVal !== this.wall) this.setWall(wallVal);
    }
    if (v.form !== undefined || v.hasWall !== undefined) {
      const formKey = this.wall > 0.5 ? 'rod' : (v.form ?? 'rod');
      this._formTarget.copy(FORM_VECTORS[formKey] ?? FORM_VECTORS.rod);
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
    sh.uWobble.value = (0.006 + 0.004 * sh.uThrust.value) * this.wobbleBoost;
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

    // Smooth morphological form & membrane coat transitions
    const formLerp = 1 - Math.exp(-dt * 8.5);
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
