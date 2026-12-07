import * as THREE from 'three';
import { Bacterium, Coccus } from './bacterium.js';

// Compatibility facade between the opening sequence (intro.js / intro-micro.js) and the Tier-2
// multi-species Ecosystem (ecosystem.js).
//
// During normal gameplay the diverse 40+ organism Ecosystem runs via instanced thin-film shells
// without taking any extra raymarched CellPass slots (default rods = 0, cocci = 0). During the
// opening, intro-micro.js still calls held / hide() / spawnAt() / despawn() / scatter() / adopt()
// unchanged: hide() and scatter() forward directly to the attached Ecosystem, while spawnAt() and
// adopt() manage the intro's raymarched rods and shed wall husk cleanly.

const TINTS = [0xeaf4ff, 0xf3ecff, 0xeefbe8, 0xfff4ea];

const away = new THREE.Vector3();
const fwd = new THREE.Vector3();
const spin = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _d = new THREE.Vector3();
const _frustum = new THREE.Frustum();
const _pv = new THREE.Matrix4();
const _sphere = new THREE.Sphere();
const _drive = { thrust: 0, bundle: 1, omega: 0 };

// One rod's calm low-Reynolds run and tumble: runs of 2.2-6.7 s in a straight line, gentle tumbles
// of 0.65-1.2 s that reorient it slowly. pace scales how hard it swims (0 stops it). Returns a
// shared drive object for Bacterium.update (zero per-frame allocation).
export function runTumble(b, dt, pace = 1) {
  const s = (b.state ??= { run: 1.5 + Math.random() * 4.5, tumble: 0, axis: new THREE.Vector3(), thrust: 0, bundle: 1 });
  if (s.tumble > 0) {
    s.tumble -= dt;
    b.group.quaternion.premultiply(spin.setFromAxisAngle(s.axis, 1.8 * pace * dt));
    s.thrust += (0 - s.thrust) * (1 - Math.exp(-dt / 0.16));
    s.bundle += (0 - s.bundle) * (1 - Math.exp(-dt / 0.22));
    if (s.tumble <= 0) s.run = 2.2 + Math.random() * 4.5;
  } else {
    s.run -= dt;
    s.thrust += (pace - s.thrust) * (1 - Math.exp(-dt / 0.2));
    s.bundle += (Math.min(pace * 2, 1) - s.bundle) * (1 - Math.exp(-dt / 0.26));
    if (s.run <= 0) {
      s.tumble = 0.65 + Math.random() * 0.55;
      s.axis.randomDirection();
    }
  }
  fwd.set(0, 0, 1).applyQuaternion(b.group.quaternion);
  b.group.position.addScaledVector(fwd, s.thrust * 1.65 * dt);
  _drive.thrust = s.thrust;
  _drive.bundle = s.bundle;
  _drive.omega = (5 + s.thrust * 12) * Math.min(pace * 3, 1);
  return _drive;
}

function disposeGroupMeshes(group) {
  if (!group?.traverse) return;
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry?.dispose?.();
    if (Array.isArray(o.material)) {
      for (let i = 0; i < o.material.length; i++) o.material[i]?.dispose?.();
    } else {
      o.material?.dispose?.();
    }
  });
}

export class Neighbours {
  constructor(scene, hero, camera, cellPass, { rods = 0, cocci = 0, ecosystem = null } = {}) {
    this.scene = scene;
    this.hero = hero;
    this.camera = camera;
    this.cellPass = cellPass;
    this.ecosystem = ecosystem;
    this.rods = [];
    this.cocci = [];
    this.extra = []; // rods added with spawnAt()
    this.adopted = []; // things left in the world by the opening (adopt())
    this.held = false;

    for (let i = 0; i < rods; i++) {
      const b = new Bacterium({ seed: 100 + i, tint: TINTS[i % TINTS.length], scale: 0.85 + (i % 3) * 0.15, detail: 'low' });
      b.state = { run: 1.5 + Math.random() * 4.5, tumble: 0, axis: new THREE.Vector3(), thrust: 0, bundle: 1 };
      this.place(b.group, 7, 22);
      b.group.quaternion.random();
      scene.add(b.group);
      cellPass.add(b);
      this.rods.push(b);
    }

    if (cocci > 0) {
      _p.copy(hero.group.position).sub(camera.position).normalize();
      for (let i = 0; i < cocci; i++) {
        const c = new Coccus({ seed: 200 + i, count: 2 });
        for (let k = 0; k < 40; k++) {
          this.place(c.group, 8, 22);
          if (away.copy(c.group.position).sub(camera.position).normalize().dot(_p) < Math.cos(0.9)) break;
        }
        c.spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.1);
        scene.add(c.group);
        for (const d of c.cells) cellPass.add(d);
        this.cocci.push(c);
      }
    }
  }

  attachEcosystem(ecosystem) {
    this.ecosystem = ecosystem;
    if (this.held && ecosystem) ecosystem.setVisible(false);
    return this;
  }

  place(obj, min, max) {
    _d.randomDirection();
    _d.y *= 0.5;
    obj.position.copy(this.hero.group.position).addScaledVector(_d.normalize(), min + Math.random() * (max - min));
  }

  // A rod at a given transform ({ position, quaternion }), registered with the scene and CellPass
  // but not moved by update(): its owner (intro-micro.js) drives it.
  spawnAt(transform, opts = {}) {
    const b = new Bacterium({ seed: 300 + this.extra.length, tint: TINTS[this.extra.length % TINTS.length], ...opts });
    if (transform?.position) b.group.position.copy(transform.position);
    if (transform?.quaternion) b.group.quaternion.copy(transform.quaternion);
    this.scene.add(b.group);
    this.cellPass.add(b);
    this.extra.push(b);
    return b;
  }

  // Removes a rod added with spawnAt() from the scene and CellPass, disposing its GPU resources.
  despawn(b) {
    if (!b) return;
    this.scene.remove(b.group);
    this.cellPass.remove(b);
    const idx = this.extra.indexOf(b);
    if (idx >= 0) this.extra.splice(idx, 1);
    disposeGroupMeshes(b.group);
    if (b.flagella) {
      for (let i = 0; i < b.flagella.length; i++) b.flagella[i]?.filament?.geometry?.dispose?.();
    }
  }

  // Keeps a CellPass descriptor the opening leaves behind (the shed wall husk: { group, update(dt) })
  // ticking until the hero is more than removeBeyond µm from it; then removes and disposes it.
  adopt(cell, { removeBeyond = 60 } = {}) {
    if (!cell || this.adopted.some((a) => a.cell === cell)) return;
    this.adopted.push({ cell, removeBeyond });
  }

  // Takes ordinary neighbours (and the attached Ecosystem) out of the water or brings them back.
  hide(hidden = true) {
    for (let i = 0; i < this.rods.length; i++) this.rods[i].group.visible = !hidden;
    for (let i = 0; i < this.cocci.length; i++) this.cocci[i].group.visible = !hidden;
    this.ecosystem?.setVisible?.(!hidden);
  }

  // Puts every ordinary neighbour (and the attached Ecosystem) outside the camera's view so they arrive unseen.
  scatter() {
    if (this.ecosystem) this.ecosystem.scatter(this.camera);
    if (!this.rods.length && !this.cocci.length) return;

    const cam = this.camera;
    cam.updateMatrixWorld();
    _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_pv);
    const put = (obj, r) => {
      for (let k = 0; k < 40; k++) {
        this.place(obj, 14, 24);
        if (!_frustum.intersectsSphere(_sphere.set(obj.position, r))) return;
      }
      cam.getWorldDirection(_p);
      obj.position.copy(cam.position).addScaledVector(_p, -16);
    };
    for (let i = 0; i < this.rods.length; i++) {
      const b = this.rods[i];
      put(b.group, 3);
      b.group.quaternion.random();
      b.state = { run: 1.5 + Math.random() * 4.5, tumble: 0, axis: new THREE.Vector3(), thrust: 0, bundle: 1 };
      b.ghost = 0;
    }
    for (let i = 0; i < this.cocci.length; i++) put(this.cocci[i].group, 2);
  }

  update(dt) {
    if (this.held) return;

    const heroPos = this.hero.group.position;
    const camPos = this.camera.position;

    for (let i = this.adopted.length - 1; i >= 0; i--) {
      const { cell, removeBeyond } = this.adopted[i];
      cell.update?.(dt);
      if (cell.group.position.distanceTo(heroPos) > removeBeyond) {
        this.scene.remove(cell.group);
        this.cellPass.remove(cell);
        disposeGroupMeshes(cell.group);
        this.adopted.splice(i, 1);
      }
    }

    for (let i = 0; i < this.rods.length; i++) {
      const b = this.rods[i];
      if (!b.group.visible) continue;
      const drive = runTumble(b, dt);
      // Personal space around hero and camera without allocating an array per rod
      away.copy(b.group.position).sub(heroPos);
      let d = away.length();
      if (d < 4 && d > 1e-5) b.group.position.addScaledVector(away, ((4 - d) * 0.9 * dt) / d);
      away.copy(b.group.position).sub(camPos);
      d = away.length();
      if (d < 4 && d > 1e-5) b.group.position.addScaledVector(away, ((4 - d) * 0.9 * dt) / d);

      b.update(dt, drive);
      if (b.group.position.distanceTo(heroPos) > 30) this.place(b.group, 14, 24);
    }

    for (let i = 0; i < this.cocci.length; i++) {
      const c = this.cocci[i];
      if (!c.group.visible) continue;
      c.group.rotation.x += c.spin.x * dt;
      c.group.rotation.y += c.spin.y * dt;
      c.group.position.y -= 0.018 * dt;
      c.update(dt);
      if (c.group.position.distanceTo(heroPos) > 30) this.place(c.group, 14, 24);
    }
  }
}
