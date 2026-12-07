import * as THREE from 'three';

// Swimming at a bacterium's scale: water is so viscous relative to the cell (Reynolds number
// around 0.00001) that there is no coasting. Speed follows motor thrust almost instantly, and
// the cell body counter-rotates against its spinning flagella.
// Run: bundled flagella push the cell forward. Tumble: flagella splay and the cell flips.
// The motors run on the proton motive force, so how hard the cell can push is set each frame by
// the metabolism (motorPower), not by ATP.

const Z = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
const AIM_LIFT = Math.tan(THREE.MathUtils.degToRad(14));
// How much higher still the camera rides while the cell's tail points back at the lens, as the angle
// the cell then sits below the middle of the view.
const CHASE_RISE = Math.tan(THREE.MathUtils.degToRad(7));

export class Player {
  constructor(cell, camera, controls) {
    this.cell = cell;
    this.camera = camera;
    this.controls = controls;
    this.keys = new Set();
    this.speed = 0;
    this.thrust = 0;
    this.bundle = 0.6;
    this.motorPower = 1; // 0..1, from the metabolism's proton motive force
    this.requested = 0; // thrust asked of the motors this frame, before motorPower
    this.maxSpeed = 3.8; // µm/s: calm wet-mount low-Reynolds cruise (~1.9 body lengths/s; burst ~5.4 µm/s)
    this.tumble = 0;
    this.tumbleCooldown = 0;
    this.tumbleAxis = new THREE.Vector3(1, 0, 0);
    this.spinRate = 0;
    this.idle = 0;
    this.rise = 0; // 0..1: how far the camera has risen over a cell whose tail points at it
    this.started = false;
    this.inspect = false;
    // False while the opening owns the input (intro.js sets it): no key reaches the cell then, so a
    // Tab or F pressed in the garden does not wait to fire on the game's first frame.
    this.enabled = true;
    // True while an overlay drawer (Evolution Tree / Codex) is open: ignores movement keys cleanly
    // without dropping held-key state.
    this.paused = false;
    // True while holding Right-Mouse for a low-Reynolds-number Proton Burst Sprint.
    this.bursting = false;
    this._rmbDown = false;
    this._lastEvoStats = null;
    this._lastDewWorld = null;
    this._dom = controls?.domElement ?? null;

    this._onKeyDown = (e) => {
      if (!this.enabled || this.paused) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      if (e.code === 'Tab') {
        e.preventDefault();
        if (!e.repeat) this.inspect = !this.inspect;
        return;
      }
      if (e.code === 'KeyF' && !e.repeat) this.startTumble(this._lastEvoStats);
      this.keys.add(e.code);
      this.started = true;
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onBlur = () => {
      this.keys.clear();
      this._rmbDown = false;
      this.bursting = false;
    };
    this._onPointerDown = (e) => {
      if (e.button !== 2 || !this.enabled || this.paused) return;
      this._rmbDown = true;
      this.started = true;
    };
    this._onPointerUp = (e) => {
      if (e.button === 2) this._rmbDown = false;
    };
    this._onContextMenu = (e) => {
      e.preventDefault();
    };

    if (typeof addEventListener === 'function') {
      addEventListener('keydown', this._onKeyDown);
      addEventListener('keyup', this._onKeyUp);
      addEventListener('blur', this._onBlur);
      addEventListener('pointerup', this._onPointerUp);
    }
    if (this._dom?.addEventListener) {
      this._dom.addEventListener('pointerdown', this._onPointerDown);
      this._dom.addEventListener('contextmenu', this._onContextMenu);
    } else if (typeof addEventListener === 'function') {
      addEventListener('pointerdown', this._onPointerDown);
    }
  }

  // Zero-allocation helper kept for compatibility if external callers inspect key pairs.
  key(a, b, c) {
    const k = this.keys;
    return (a && k.has(a)) || (b && k.has(b)) || (c && k.has(c)) ? 1 : 0;
  }

  startTumble(evoStats = this._lastEvoStats) {
    if (this.tumble > 0 || this.tumbleCooldown > 0) return;
    const cdMul = Math.max(0.35, evoStats?.tumbleCooldownMul ?? 1);
    const dur = 0.95 * (0.65 + 0.35 * Math.min(cdMul, 1.3));
    this.tumble = dur;
    this.tumbleCooldown = 0.25 * cdMul;
    const fwd = _a.copy(Z).applyQuaternion(this.cell.group.quaternion);
    this.tumbleAxis.randomDirection().cross(fwd);
    if (this.tumbleAxis.lengthSq() < 1e-6) this.tumbleAxis.set(1, 0, 0);
    else this.tumbleAxis.normalize();
    // Reverse-and-flick (tumbleCooldownMul < 0.85) snaps closer to a crisp ~90° flick.
    const turns = cdMul < 0.85 ? 0.45 + Math.random() * 0.2 : 0.65 + Math.random() * 0.45;
    this.spinRate = (Math.PI * turns) / dur;
  }

  // Smoothly applies external viscous velocity (e.g. Type IV Pili Grapple reel-in).
  applyExternalVelocity(velVec, dt) {
    if (!velVec || !(dt > 0) || this.paused) return;
    const g = this.cell.group;
    g.position.addScaledVector(velVec, dt);
    this.idle = 0;
    const dewWorld = this._lastDewWorld;
    if (dewWorld?.resolveCollision) {
      const heroRadius = typeof this.cell.getRadius === 'function' ? this.cell.getRadius() : 0.62;
      if (dewWorld.resolveCollision(g.position, heroRadius, _push)) {
        g.position.add(_push);
      }
    }
  }

  update(dt, opts = null) {
    const evoStats = opts?.evoStats ?? null;
    const dewWorld = opts?.dewWorld ?? null;
    this._lastEvoStats = evoStats;
    this._lastDewWorld = dewWorld;

    const g = this.cell.group;
    if (this.paused) {
      this.bursting = false;
      this.requested = 0;
      const stopK = 1 - Math.exp(-dt / 0.095);
      this.thrust += (0 - this.thrust) * stopK;
      this.bundle += (0.55 - this.bundle) * (1 - Math.exp(-dt / 0.2));
      this.speed = 0;
      return {
        thrust: Math.min(this.thrust, 1.35),
        bundle: this.bundle,
        omega: 4.5 + this.thrust * 15,
      };
    }

    const fwd = _a.copy(Z).applyQuaternion(g.quaternion);
    const keys = this.keys;

    // Zero-alloc direct key polling.
    const kFwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const kRight = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const kUp = (keys.has('Space') ? 1 : 0) - (keys.has('KeyC') || keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0);
    const kRoll = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);

    // Evolution modifiers (100% baseline when evoStats is omitted).
    const dragMul = Math.max(0.5, evoStats?.dragMul ?? 1);
    const proteomePenalty = Math.min(Math.max(evoStats?.proteomePenalty ?? 0, 0), 0.65);
    const rawSpeedMul = evoStats?.speedMul ?? (1 - proteomePenalty * 0.45);
    const speedFactor = rawSpeedMul / Math.sqrt(dragMul);
    const turnRate = 1.65 * Math.max(0.5, evoStats?.turnMul ?? 1) * (1 - proteomePenalty * 0.25);
    const buoyancy = Math.max(0, evoStats?.buoyancy ?? 0);

    // Aim at a point a little above the cell, so the camera rides above and behind it
    // and the trailing flagella pass below the line of sight rather than through the lens.
    this.camera.getWorldDirection(_f);
    _r.crossVectors(_f, UP).normalize();
    _u.crossVectors(_r, _f).normalize();
    _f.addScaledVector(_u, AIM_LIFT).normalize();

    // With Gas Vesicles (buoyancy > 0), Space / C / Shift gently trim vertical buoyancy directly
    // along world UP, keeping vertical control smooth even while hovering horizontally.
    const steerUp = buoyancy > 0 ? kUp * 0.45 : kUp;
    _m.set(0, 0, 0)
      .addScaledVector(_f, kFwd)
      .addScaledVector(_r, kRight)
      .addScaledVector(_u, steerUp);

    if (this.tumbleCooldown > 0 && this.tumble <= 0) {
      this.tumbleCooldown = Math.max(0, this.tumbleCooldown - dt);
    }

    const wantBurst = this._rmbDown && this.enabled && this.tumble <= 0 && this.motorPower > 0.12;
    this.bursting = wantBurst;

    // Holding Right-Mouse alone sprints along the camera's forward aim; with WASD it boosts that heading.
    if (wantBurst && _m.lengthSq() === 0) {
      _m.copy(_f);
    }

    let thrustTarget = 0;
    let bundleTarget = 0.55;
    let requested = 0;
    if (this.tumble > 0) {
      this.tumble = Math.max(0, this.tumble - dt);
      bundleTarget = 0;
      g.quaternion.premultiply(_q.setFromAxisAngle(this.tumbleAxis, this.spinRate * dt));
      thrustTarget = 0.05;
      requested = 0.05;
    } else if (_m.lengthSq() > 0) {
      _m.normalize();
      _q.setFromUnitVectors(fwd, _m);
      const angle = 2 * Math.acos(Math.min(1, Math.abs(_q.w)));
      const step = angle > 1e-4 ? Math.min(1, (turnRate * dt) / angle) : 1;
      g.quaternion.premultiply(_i.identity().slerp(_q, step));
      const align = THREE.MathUtils.smoothstep(fwd.dot(_m), -0.1, 0.85);
      if (wantBurst) {
        const burstAlign = Math.max(align, 0.45);
        requested = 1.7 * burstAlign;
        thrustTarget = 1.42 * burstAlign;
      } else {
        requested = align;
        thrustTarget = align;
      }
      bundleTarget = 1;
    }

    this.requested = requested;
    thrustTarget *= this.motorPower;

    // True low-Reynolds-number viscous damping: unhurried ramp-up, settles cleanly on release.
    const baseTau = thrustTarget < this.thrust ? 0.095 : 0.22;
    const tau = Math.max(0.045, baseTau / dragMul);
    this.thrust += (thrustTarget - this.thrust) * (1 - Math.exp(-dt / tau));
    this.bundle += (bundleTarget - this.bundle) * (1 - Math.exp(-dt / 0.22));

    const effectiveMaxSpeed = this.maxSpeed * speedFactor;
    this.speed = effectiveMaxSpeed * this.thrust;
    g.position.addScaledVector(fwd, this.speed * dt);

    // Gas Vesicles vertical buoyancy glide (low-cost gentle vertical control).
    if (buoyancy > 0 && kUp !== 0) {
      const buoySpeed = 1.45 * buoyancy * (1 - proteomePenalty * 0.25);
      g.position.y += kUp * buoySpeed * dt;
    }

    // Thermal jostling: tiny random 3D Brownian drift and rotation all the time.
    g.position.x += (Math.random() - 0.5) * 0.065 * dt;
    g.position.y += (Math.random() - 0.5) * 0.065 * dt;
    g.position.z += (Math.random() - 0.5) * 0.065 * dt;
    g.quaternion.premultiply(_q.setFromAxisAngle(_v.randomDirection(), (Math.random() - 0.5) * 0.055 * dt));

    // Smoothly glide around dew-drop micro-structures (trichomes, diatoms, filaments, air bubbles).
    if (dewWorld?.resolveCollision) {
      const heroRadius = typeof this.cell.getRadius === 'function' ? this.cell.getRadius() : 0.62;
      if (dewWorld.resolveCollision(g.position, heroRadius, _push)) {
        g.position.add(_push);
      }
    }

    // Roll: the player's Q/E, plus the body's counter-rotation against the motors. On a run the
    // filaments turn counterclockwise seen from behind, so torque balance turns the body clockwise
    // (a positive angle about +Z).
    const roll = kRoll * 1.25 + this.thrust * 0.55;
    g.quaternion.multiply(_q.setFromAxisAngle(Z, roll * dt));
    g.quaternion.normalize();

    this.idle = this.thrust < 0.05 && this.tumble <= 0 && !(buoyancy > 0 && kUp !== 0) ? this.idle + dt : 0;

    return {
      thrust: Math.min(this.thrust, 1.35),
      bundle: this.bundle,
      omega: 4.5 + this.thrust * 15 + (this.bursting ? 10 : 0) + (this.tumble > 0 ? -11 : 0),
    };
  }

  // Keep the orbit camera on the cell, trailing a little. While the cell's tail points back at the
  // lens (swimming away from the camera, or resting after), the camera also rides a little higher,
  // so the cell sits a little below the middle of the view and its trailing flagella fall away below
  // the line of sight instead of streaming at the lens. Camera and target move together, so the
  // view's direction, and with it the steering, stays as it was.
  follow(dt) {
    const target = this.controls.target;
    const g = this.cell.group;
    this.camera.getWorldDirection(_f);
    _r.crossVectors(_f, UP).normalize();
    _u.crossVectors(_r, _f).normalize();
    const away = THREE.MathUtils.smoothstep(_a.copy(Z).applyQuaternion(g.quaternion).dot(_f), 0.86, 0.96);
    this.rise += (away - this.rise) * (1 - Math.exp(-dt / 0.75));
    const lift = this.rise * CHASE_RISE * this.camera.position.distanceTo(target);
    _v.copy(g.position).addScaledVector(_u, lift).sub(target).multiplyScalar(1 - Math.exp(-dt / 0.24));
    target.add(_v);
    this.camera.position.add(_v);
  }

  dispose() {
    if (typeof removeEventListener === 'function') {
      removeEventListener('keydown', this._onKeyDown);
      removeEventListener('keyup', this._onKeyUp);
      removeEventListener('blur', this._onBlur);
      removeEventListener('pointerup', this._onPointerUp);
      if (!this._dom?.removeEventListener) removeEventListener('pointerdown', this._onPointerDown);
    }
    if (this._dom?.removeEventListener) {
      this._dom.removeEventListener('pointerdown', this._onPointerDown);
      this._dom.removeEventListener('contextmenu', this._onContextMenu);
    }
    this.keys.clear();
    this._rmbDown = false;
    this.bursting = false;
    this._lastEvoStats = null;
    this._lastDewWorld = null;
  }
}

const _a = new THREE.Vector3();
const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _u = new THREE.Vector3();
const _m = new THREE.Vector3();
const _v = new THREE.Vector3();
const _push = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _i = new THREE.Quaternion();
