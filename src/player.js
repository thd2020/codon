import * as THREE from 'three';
import { envState } from './env-state.js';

// Swimming at a bacterium's scale: water is so viscous relative to the cell (Reynolds number
// around 0.00001) that there is no coasting. Speed follows motor thrust almost instantly, and
// the cell body counter-rotates against its spinning flagella.
// Run: bundled flagella push the cell forward. Tumble: flagella splay and the cell flips.
// The motors run on the proton motive force, so how hard the cell can push is set each frame by
// the metabolism (motorPower), not by ATP.

const Z = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
const BASE_FOV = 42;
// How much higher still the camera rides while the cell's tail points back at the lens, as the angle
// the cell then sits below the middle of the view.
const CHASE_RISE = Math.tan(THREE.MathUtils.degToRad(6.5));
const PREVENT_SCROLL_KEYS = new Set([
  'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown',
]);
const HANDOFF_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'Space', 'KeyC',
  'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);

export class Player {
  constructor(cell, camera, controls, { onTumble = null, onBurstStart = null } = {}) {
    this.cell = cell;
    this.camera = camera;
    this.controls = controls;
    if (controls?.mouseButtons && 'MIDDLE' in controls.mouseButtons) {
      // Prevent OrbitControls MMB dolly from fighting Middle-Click camera recenter.
      controls.mouseButtons.MIDDLE = null;
    }
    this.onTumble = typeof onTumble === 'function' ? onTumble : null;
    this.onBurstStart = typeof onBurstStart === 'function' ? onBurstStart : null;
    this.keys = new Set();
    this.speed = 0;
    this.thrust = 0;
    this.bundle = 0.6;
    this.motorPower = 1; // 0..1, from the metabolism's proton motive force
    this.requested = 0; // thrust asked of the motors this frame, before motorPower
    this.maxSpeed = 3.9; // µm/s: calm wet-mount low-Reynolds cruise (~2 body lengths/s; burst ~5.6 µm/s)
    this.tumble = 0;
    this.tumbleCooldown = 0;
    this.tumbleAxis = new THREE.Vector3(1, 0, 0);
    this.spinRate = 0;
    this._tumbleElapsed = 0;
    this._tumbleSlipDir = new THREE.Vector3();
    this._tumbleDur = 0.42;
    this.idle = 0;
    this.rise = 0; // 0..1: how far the camera has risen over a cell whose tail points at it
    this.started = false;
    this.inspect = false;
    // False while the opening owns the input (intro.js sets it): no key reaches the cell then, so a
    // Tab or F pressed in the garden does not wait to fire on the game's first frame.
    this.enabled = true;
    // True while an overlay drawer (Evolution Tree / Codex) is open: ignores movement keys cleanly
    // without dropping held-key state, while immediately zeroing residual camera/burst velocities.
    this._paused = false;
    // True while holding Right-Mouse or Shift for a low-Reynolds-number Proton Burst Sprint.
    this.bursting = false;
    this._rmbDown = false;
    this._wasBursting = false;
    this._burstKick = 0;
    this._buoyVel = 0;
    this._fallbackPulsePhase = 0;
    this.velocity = new THREE.Vector3();
    this.moveDir = new THREE.Vector3(0, 0, 1);

    // Smooth keyboard camera orbit, zoom, recenter & film choreography state
    this._camYawVel = 0;
    this._camPitchVel = 0;
    this._camZoomVel = 0;
    this._recenterTimer = 0;
    this._leadOffset = new THREE.Vector3();
    this._fov = camera?.fov ?? BASE_FOV;

    this._lastEvoStats = null;
    this._lastDewWorld = null;
    this._lastEcosystem = null;
    this._lastCombat = null;
    this._dom = controls?.domElement ?? null;

    this._onKeyDown = (e) => {
      if (!this.enabled || this._paused) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Tab') {
        e.preventDefault?.();
        if (!e.repeat) this.inspect = !this.inspect;
        return;
      }
      if (PREVENT_SCROLL_KEYS.has(e.code)) {
        e.preventDefault?.();
      }
      if (e.code === 'KeyF' && !e.repeat) {
        this.startTumble(this._lastEvoStats, this._lastEcosystem);
      } else if (e.code === 'Digit0' && !e.repeat && !this._lastCombat?.state?.choiceModalActive) {
        this.recenterCamera();
      }
      this.keys.add(e.code);
      if (
        e.code === 'KeyW' || e.code === 'KeyS' || e.code === 'KeyA' || e.code === 'KeyD' ||
        e.code === 'KeyE' || e.code === 'KeyQ' || e.code === 'Space' || e.code === 'KeyC' ||
        e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyF'
      ) {
        this.started = true;
      }
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onBlur = () => {
      this.keys.clear();
      this._rmbDown = false;
      this.bursting = false;
      this._wasBursting = false;
      this._burstKick = 0;
      this._camYawVel = 0;
      this._camPitchVel = 0;
      this._camZoomVel = 0;
    };
    // Single pointerdown listener on _dom (handles RMB Burst, MMB Recenter, and LMB recenter cancel).
    this._onPointerDown = (e) => {
      if (!this.enabled || this._paused) return;
      if (e.button === 0) {
        this._recenterTimer = 0;
      } else if (e.button === 1) {
        e.preventDefault?.();
        this.recenterCamera();
      } else if (e.button === 2) {
        this._rmbDown = true;
        this.started = true;
      }
    };
    this._onPointerUp = (e) => {
      if (e.button === 2) this._rmbDown = false;
    };
    this._onPointerCancel = () => {
      this._rmbDown = false;
    };
    this._onContextMenu = (e) => {
      e.preventDefault?.();
    };

    if (typeof addEventListener === 'function') {
      addEventListener('keydown', this._onKeyDown);
      addEventListener('keyup', this._onKeyUp);
      addEventListener('blur', this._onBlur);
      addEventListener('pointerup', this._onPointerUp);
      addEventListener('pointercancel', this._onPointerCancel);
    }
    if (this._dom?.addEventListener) {
      this._dom.addEventListener('pointerdown', this._onPointerDown);
      this._dom.addEventListener('contextmenu', this._onContextMenu);
    } else if (typeof addEventListener === 'function') {
      addEventListener('pointerdown', this._onPointerDown);
    }
  }

  get paused() {
    return this._paused;
  }

  set paused(val) {
    const next = Boolean(val);
    if (next && !this._paused) {
      this._rmbDown = false;
      this.bursting = false;
      this._wasBursting = false;
      this._burstKick = 0;
      this._camYawVel = 0;
      this._camPitchVel = 0;
      this._camZoomVel = 0;
      this._recenterTimer = 0;
    }
    this._paused = next;
  }

  // Seeds currently held movement/burst/orbit keys seamlessly on Intro -> Gameplay handoff.
  seedHeldKeys(keyCodes) {
    if (!keyCodes) return;
    for (const code of keyCodes) {
      if (!HANDOFF_KEYS.has(code)) continue;
      this.keys.add(code);
      if (
        code !== 'ArrowUp' && code !== 'ArrowDown' &&
        code !== 'ArrowLeft' && code !== 'ArrowRight'
      ) {
        this.started = true;
      }
    }
  }

  // Zero-allocation helper kept for compatibility if external callers inspect key pairs.
  key(a, b, c) {
    const k = this.keys;
    return (a && k.has(a)) || (b && k.has(b)) || (c && k.has(c)) ? 1 : 0;
  }

  recenterCamera() {
    this._recenterTimer = 0.55;
  }

  // Crisp directional evade tumble (0.42 s base, 0.28 s with Reverse-and-Flick).
  // Biased toward player's current input or laterally away from the nearest telegraphing threat.
  startTumble(evoStats = this._lastEvoStats, ecosystem = this._lastEcosystem) {
    if (this.tumble > 0 || this.tumbleCooldown > 0) return false;
    const cdMul = Math.max(0.35, evoStats?.tumbleCooldownMul ?? 1);
    const fastFlick = cdMul < 0.85;
    const dur = fastFlick ? 0.28 : 0.42;
    this.tumble = dur;
    this._tumbleDur = dur;
    this._tumbleElapsed = 0;
    this.tumbleCooldown = 0.22 * cdMul;

    const g = this.cell.group;
    const fwd = _a.copy(Z).applyQuaternion(g.quaternion).normalize();

    // Choose intelligent evade direction: player input > lateral dodge from telegraphing predator > random orthogonal.
    let hasBias = false;
    const keys = this.keys;
    const kFwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    const kRight = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const kUp = (keys.has('Space') || keys.has('KeyE') ? 1 : 0) - (keys.has('KeyC') || keys.has('KeyQ') ? 1 : 0);

    if (kFwd !== 0 || kRight !== 0 || kUp !== 0) {
      this.camera.getWorldDirection(_f);
      _r.crossVectors(_f, UP);
      if (_r.lengthSq() < 1e-6) _r.set(1, 0, 0);
      else _r.normalize();
      _evade.set(0, 0, 0).addScaledVector(_f, kFwd).addScaledVector(_r, kRight).addScaledVector(UP, kUp);
      if (_evade.lengthSq() > 1e-4) {
        _evade.normalize();
        hasBias = true;
      }
    }

    if (!hasBias && ecosystem?.agents?.length) {
      let bestThreat = null;
      let bestD2 = 11 * 11;
      const agents = ecosystem.agents;
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (!a.alive || a.engulfed || a.isSister) continue;
        if (a.state !== 'TELEGRAPH' && a.state !== 'ATTACK' && !(a.telegraph > 0.05)) continue;
        const d2 = a.position.distanceToSquared(g.position);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestThreat = a;
        }
      }
      if (bestThreat) {
        _v.subVectors(g.position, bestThreat.position);
        if (_v.lengthSq() > 1e-4) {
          _v.normalize();
          // Sidestep perpendicular + slightly away from the incoming lunge axis
          _r.crossVectors(_v, UP);
          if (_r.lengthSq() < 1e-4) _r.set(1, 0, 0);
          else _r.normalize();
          const sideSign = _r.dot(fwd) >= 0 ? 1 : -1;
          _evade.copy(_r).multiplyScalar(sideSign * 0.85).addScaledVector(_v, 0.55).normalize();
          hasBias = true;
        }
      }
    }

    if (hasBias) {
      this._tumbleSlipDir.copy(_evade);
      this.tumbleAxis.crossVectors(fwd, _evade);
      if (this.tumbleAxis.lengthSq() < 1e-5) {
        this.tumbleAxis.crossVectors(fwd, UP);
        if (this.tumbleAxis.lengthSq() < 1e-5) this.tumbleAxis.set(1, 0, 0);
      }
      this.tumbleAxis.normalize();
      const angleToEvade = Math.acos(THREE.MathUtils.clamp(fwd.dot(_evade), -1, 1));
      const targetAngle = Math.max(Math.PI * 0.48, Math.min(Math.PI * 0.85, angleToEvade + 0.35));
      this.spinRate = targetAngle / dur;
    } else {
      this.tumbleAxis.randomDirection().cross(fwd);
      if (this.tumbleAxis.lengthSq() < 1e-6) this.tumbleAxis.set(1, 0, 0);
      else this.tumbleAxis.normalize();
      this._tumbleSlipDir.crossVectors(this.tumbleAxis, fwd).normalize();
      const turns = fastFlick ? 0.52 + Math.random() * 0.16 : 0.62 + Math.random() * 0.25;
      this.spinRate = (Math.PI * turns) / dur;
    }

    this.cell.triggerMembraneRipple?.(0.55);
    this.onTumble?.({ dur, fastFlick, biased: hasBias });
    return true;
  }

  // Smoothly applies external viscous velocity (e.g. Type IV Pili Grapple reel-in).
  applyExternalVelocity(velVec, dt) {
    if (!velVec || !(dt > 0) || this._paused) return;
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
    if (opts?.ecosystem) this._lastEcosystem = opts.ecosystem;
    if (opts?.combat) this._lastCombat = opts.combat;

    const g = this.cell.group;
    if (this._paused) {
      this.bursting = false;
      this._wasBursting = false;
      this._burstKick = 0;
      this._buoyVel = 0;
      this.requested = 0;
      const stopK = 1 - Math.exp(-dt / 0.065);
      this.thrust += (0 - this.thrust) * stopK;
      this.bundle += (0.55 - this.bundle) * (1 - Math.exp(-dt / 0.18));
      this.speed = 0;
      this.velocity.set(0, 0, 0);
      return {
        thrust: Math.min(this.thrust, 1.35),
        bundle: this.bundle,
        omega: 4.5 + this.thrust * 15,
      };
    }

    const fwd = _a.copy(Z).applyQuaternion(g.quaternion).normalize();
    const keys = this.keys;

    // Clean 6-direction keyboard cluster (zero Arrow-key duplication, zero Ctrl conflict):
    //   W / S = forward / back (camera-relative)
    //   A / D = strafe left / right (camera-relative)
    //   E / Space = rise (+world Y), Q / C = sink (-world Y)
    const kFwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    const kRight = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const kUp = (keys.has('Space') || keys.has('KeyE') ? 1 : 0) - (keys.has('KeyC') || keys.has('KeyQ') ? 1 : 0);
    const shiftBurst = keys.has('ShiftLeft') || keys.has('ShiftRight');

    // Evolution modifiers (100% baseline when evoStats is omitted).
    const dragMul = Math.max(0.5, evoStats?.dragMul ?? 1);
    const proteomePenalty = Math.min(Math.max(evoStats?.proteomePenalty ?? 0, 0), 0.65);
    const rawSpeedMul = evoStats?.speedMul ?? (1 - proteomePenalty * 0.45);
    const speedFactor = rawSpeedMul / Math.sqrt(dragMul);
    const turnRate = 3.2 * Math.max(0.5, evoStats?.turnMul ?? 1) * (1 - proteomePenalty * 0.25);
    const buoyancy = Math.max(0, evoStats?.buoyancy ?? 0);

    // Camera-relative horizontal/look basis without 14° AIM_LIFT tilt; Rise/Sink uses true world UP.
    this.camera.getWorldDirection(_f);
    _r.crossVectors(_f, UP);
    if (_r.lengthSq() < 1e-6) _r.set(1, 0, 0);
    else _r.normalize();

    if (this.tumbleCooldown > 0 && this.tumble <= 0) {
      this.tumbleCooldown = Math.max(0, this.tumbleCooldown - dt);
    }

    // Allow skilled players to cancel out of a Tumble straight into a Proton Burst after 0.22 s!
    const rawBurstInput = (this._rmbDown || shiftBurst) && this.enabled && this.motorPower > 0.12;
    if (this.tumble > 0 && this._tumbleElapsed >= 0.22 && rawBurstInput) {
      this.tumble = 0;
    }

    const wantBurst = rawBurstInput && this.tumble <= 0;
    this.bursting = wantBurst;
    if (wantBurst && !this._wasBursting) {
      this._burstKick = 1.0;
      this.onBurstStart?.();
    } else if (!wantBurst) {
      // Zero-inertia stop on burst release
      this._burstKick = 0;
    } else if (this._burstKick > 0) {
      this._burstKick *= Math.exp(-dt / 0.18);
      if (this._burstKick < 0.005) this._burstKick = 0;
    }
    this._wasBursting = wantBurst;

    // With Gas Vesicles (buoyancy > 0), pure vertical input (E/Space/Q/C without WASD/Burst) uses
    // proton-free gas buoyancy instead of spinning the flagellar motors or double-stacking speed.
    const pureBuoyancy = buoyancy > 0 && kUp !== 0 && kFwd === 0 && kRight === 0 && !wantBurst;
    const motorUp = pureBuoyancy ? 0 : (buoyancy > 0 ? kUp * 0.3 : kUp);

    _m.set(0, 0, 0)
      .addScaledVector(_f, kFwd)
      .addScaledVector(_r, kRight)
      .addScaledVector(UP, motorUp);

    // Holding Shift or Right-Mouse alone sprints along camera forward; with 6-dir keys it bursts along that vector.
    if (wantBurst && _m.lengthSq() === 0) {
      _m.copy(_f);
    }

    let thrustTarget = 0;
    let bundleTarget = 0.55;
    let requested = 0;

    if (this.tumble > 0) {
      this._tumbleElapsed += dt;
      this.tumble = Math.max(0, this.tumble - dt);
      bundleTarget = 0;
      g.quaternion.premultiply(_q.setFromAxisAngle(this.tumbleAxis, this.spinRate * dt));
      // Subtle viscous dodge slip during the flick so tumbling feels responsive and evasive
      const u = THREE.MathUtils.clamp(this._tumbleElapsed / Math.max(this._tumbleDur, 0.1), 0, 1);
      const slip = Math.sin(u * Math.PI) * 1.45 * speedFactor * this.motorPower;
      g.position.addScaledVector(this._tumbleSlipDir, slip * dt);
      this.moveDir.copy(this._tumbleSlipDir);
      thrustTarget = 0.12;
      requested = 0.08;
    } else if (_m.lengthSq() > 0) {
      _m.normalize();
      this.moveDir.copy(_m);

      // Streamlined forward/burst cruise aligns nose into full 3D swim vector;
      // pure back-pedal / strafe / vertical hover translates immediately without a 180° nose stall.
      const isStreamlined = kFwd > 0 || wantBurst;
      if (isStreamlined) {
        this._rotateToward(g.quaternion, fwd, _m, turnRate * dt);
        const dot = fwd.dot(_m);
        // Immediate omnidirectional viscous thrust (~0.54) surging smoothly to 1.0 as nose aligns
        const align = 0.54 + 0.46 * THREE.MathUtils.smoothstep(dot, -0.35, 0.85);
        if (wantBurst) {
          const burstAlign = Math.max(align, 0.92);
          requested = 1.72 * burstAlign;
          thrustTarget = 1.44 * burstAlign;
        } else {
          requested = align;
          thrustTarget = align;
        }
        bundleTarget = 1;
      } else {
        // Precision 6-direction hover / back-pedal / strafe / vertical heave:
        // keep front aimed near view with a gentle hydrodynamic tilt into motion.
        _lean.copy(_f).multiplyScalar(0.82).addScaledVector(_m, 0.18);
        if (_lean.lengthSq() > 1e-4) {
          _lean.normalize();
          this._rotateToward(g.quaternion, fwd, _lean, turnRate * 0.58 * dt);
        }
        const hoverScale = kFwd < 0 && kRight === 0 && kUp === 0 ? 0.78 : 0.86;
        requested = hoverScale;
        thrustTarget = hoverScale;
        bundleTarget = 0.78;
      }
    } else {
      this.moveDir.copy(fwd);
    }

    this.requested = requested;
    thrustTarget *= this.motorPower;

    // Crisp low-Reynolds-number viscous damping: instant response, stops dead on release.
    const baseTau = thrustTarget < this.thrust ? 0.065 : 0.085;
    const tau = Math.max(0.04, baseTau / dragMul);
    this.thrust += (thrustTarget - this.thrust) * (1 - Math.exp(-dt / tau));
    this.bundle += (bundleTarget - this.bundle) * (1 - Math.exp(-dt / 0.16));

    // Rhythmic flagellar propulsion undulation (±4.5%) coupled to shared LivingPulse heartbeat.
    const pState = envState.pulse;
    let pulseWave;
    if (pState && Number.isFinite(pState.pulse)) {
      pulseWave = (pState.pulse - 0.5) * 2;
    } else {
      this._fallbackPulsePhase = (this._fallbackPulsePhase + dt * 5.6) % (Math.PI * 2);
      pulseWave = Math.sin(this._fallbackPulsePhase);
    }
    const rhythmMul = this.thrust > 0.08 ? 1 + 0.045 * pulseWave * Math.min(1, this.thrust) : 1;
    const surgeBoost = 1 + this._burstKick * 0.11;

    const effectiveMaxSpeed = this.maxSpeed * speedFactor;
    const flagSpeed = effectiveMaxSpeed * this.thrust * rhythmMul * surgeBoost;
    this.velocity.copy(this.moveDir).multiplyScalar(flagSpeed);

    // Gas Vesicles vertical buoyancy glide (low-cost vertical lift along true world Y; works even at 0 PMF).
    const buoyTarget = buoyancy > 0 && kUp !== 0
      ? kUp * (pureBuoyancy ? 2.55 : 1.15) * buoyancy * (1 - proteomePenalty * 0.25) / Math.sqrt(dragMul)
      : 0;
    const buoyTau = Math.abs(buoyTarget) < Math.abs(this._buoyVel) ? 0.065 : 0.09;
    this._buoyVel += (buoyTarget - this._buoyVel) * (1 - Math.exp(-dt / buoyTau));
    if (Math.abs(this._buoyVel) > 1e-4) {
      this.velocity.y += this._buoyVel;
      // Cap diagonal buoyancy + swim so speed stays organic rather than double-stacking.
      const maxCombined = effectiveMaxSpeed * (wantBurst ? 1.48 : 1.08);
      const curMag = this.velocity.length();
      if (curMag > maxCombined && curMag > 1e-5) {
        this.velocity.multiplyScalar(maxCombined / curMag);
      }
      if (pureBuoyancy) {
        this.moveDir.set(0, Math.sign(this._buoyVel), 0);
      }
    }

    this.speed = this.velocity.length();
    g.position.addScaledVector(this.velocity, dt);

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

    // Natural counter-rotation against the spinning flagellar bundle.
    const roll = this.thrust * 0.55;
    g.quaternion.multiply(_q.setFromAxisAngle(Z, roll * dt));
    g.quaternion.normalize();

    this.idle = this.thrust < 0.05 && this.tumble <= 0 && Math.abs(this._buoyVel) < 0.08 ? this.idle + dt : 0;

    return {
      thrust: Math.min(this.thrust * (1 + 0.04 * pulseWave), 1.35),
      bundle: this.bundle,
      omega: 4.5 + this.thrust * 15.5 + (this.bursting ? 11 : 0) + (this.tumble > 0 ? -12 : 0),
    };
  }

  _rotateToward(quat, fromDir, toDir, maxAngle) {
    const dot = THREE.MathUtils.clamp(fromDir.dot(toDir), -1, 1);
    if (dot > 0.99995) return;
    if (dot < -0.9995) {
      // Safe deterministic axis for antiparallel 180° turns (never flips erratically)
      _turnAxis.crossVectors(fromDir, UP);
      if (_turnAxis.lengthSq() < 1e-5) _turnAxis.set(1, 0, 0);
      else _turnAxis.normalize();
      _q.setFromAxisAngle(_turnAxis, Math.min(Math.PI, maxAngle));
      quat.premultiply(_q);
      return;
    }
    _q.setFromUnitVectors(fromDir, toDir);
    const angle = 2 * Math.acos(Math.min(1, Math.abs(_q.w)));
    const step = angle > 1e-4 ? Math.min(1, maxAngle / angle) : 1;
    quat.premultiply(_i.identity().slerp(_q, step));
  }

  // Keep the orbit camera on the cell with keyboard Arrow orbit, keyboard zoom, smooth recenter,
  // velocity lead-ahead, breath buoyancy drift, dynamic macro FOV, and soft obstacle clearance.
  // Runs on wall `realDt` so orbiting & zooming remain silky even during 0.25× Inspect mode.
  follow(dt) {
    const step = Math.min(Math.max(dt || 0, 0), 0.1);
    const target = this.controls.target;
    const g = this.cell.group;
    const keys = this.keys;

    // 1. Smooth damped keyboard camera orbit (Arrows) + zoom (= / - / PgUp / PgDn)
    //    ArrowUp tilts camera view UP (matches intro-micro.js); ArrowDown tilts view DOWN.
    const active = this.enabled && !this._paused;
    const inYaw = active ? (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0) : 0;
    const inPitch = active ? (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0) : 0;
    const inZoom = active
      ? (keys.has('Equal') || keys.has('NumpadAdd') || keys.has('PageUp') ? 1 : 0) -
        (keys.has('Minus') || keys.has('NumpadSubtract') || keys.has('PageDown') ? 1 : 0)
      : 0;

    if (inYaw !== 0 || inPitch !== 0) {
      this._recenterTimer = 0;
      this.started = true;
    }

    const camDamp = 1 - Math.exp(-step / 0.08);
    this._camYawVel += (inYaw * 2.1 - this._camYawVel) * camDamp;
    this._camPitchVel += (inPitch * 1.45 - this._camPitchVel) * camDamp;
    this._camZoomVel += (inZoom * 1.35 - this._camZoomVel) * camDamp;

    const minDist = this.controls?.minDistance ?? 2.4;
    const maxDist = this.controls?.maxDistance ?? 18;
    const minPolar = this.controls?.minPolarAngle ?? 0.2;
    const maxPolar = this.controls?.maxPolarAngle ?? Math.PI - 0.2;

    if (
      Math.abs(this._camYawVel) > 1e-4 ||
      Math.abs(this._camPitchVel) > 1e-4 ||
      Math.abs(this._camZoomVel) > 1e-4 ||
      this._recenterTimer > 0
    ) {
      _camOff.copy(this.camera.position).sub(target);
      const rNow = _camOff.length();
      if (rNow > 1e-4) {
        _sph.setFromVector3(_camOff);
        _sph.theta -= this._camYawVel * step;
        // Increasing phi moves camera slightly lower around target -> tilts view UP cleanly.
        _sph.phi = THREE.MathUtils.clamp(_sph.phi + this._camPitchVel * step, minPolar, maxPolar);
        _sph.radius = THREE.MathUtils.clamp(_sph.radius * Math.exp(-this._camZoomVel * step), minDist, maxDist);

        // Smooth recenter behind cell heading (Digit0 or Middle-Click)
        if (this._recenterTimer > 0) {
          this._recenterTimer = Math.max(0, this._recenterTimer - step);
          _a.copy(Z).applyQuaternion(g.quaternion).negate().normalize();
          const hasHoriz = Math.hypot(_a.x, _a.z) > 0.12;
          const goalTheta = hasHoriz ? Math.atan2(_a.x, _a.z) : _sph.theta;
          const goalPhi = THREE.MathUtils.clamp(Math.PI * 0.5 - 0.28, minPolar, maxPolar);
          let dTheta = goalTheta - _sph.theta;
          while (dTheta > Math.PI) dTheta -= Math.PI * 2;
          while (dTheta < -Math.PI) dTheta += Math.PI * 2;
          const rk = 1 - Math.exp(-step / 0.14);
          _sph.theta += dTheta * rk;
          _sph.phi += (goalPhi - _sph.phi) * rk;
          if (Math.abs(dTheta) < 0.01 && Math.abs(goalPhi - _sph.phi) < 0.01) {
            this._recenterTimer = 0;
          }
        }

        _camOff.setFromSpherical(_sph);
        this.camera.position.copy(target).add(_camOff);
      }
    }

    // 2. Film choreography: velocity lead-ahead + gentle tail rise + living breath buoyancy drift
    this.camera.getWorldDirection(_f);
    _r.crossVectors(_f, UP);
    if (_r.lengthSq() < 1e-6) _r.set(1, 0, 0);
    else _r.normalize();
    _u.crossVectors(_r, _f).normalize();

    const away = THREE.MathUtils.smoothstep(_a.copy(Z).applyQuaternion(g.quaternion).dot(_f), 0.86, 0.96);
    this.rise += (away - this.rise) * (1 - Math.exp(-step / 0.75));
    const camDist = this.camera.position.distanceTo(target);
    const lift = this.rise * CHASE_RISE * camDist;

    // Gentle forward look-ahead (+0.35 µm max when cruising) so the dew world opens ahead
    const leadWeight = this.inspect ? 0 : THREE.MathUtils.clamp(this.thrust, 0, 1) * 0.35;
    _leadGoal.copy(this.moveDir).multiplyScalar(leadWeight);
    this._leadOffset.lerp(_leadGoal, 1 - Math.exp(-step / 0.65));

    // Microscopic buoyancy sway synced to LivingPulse breath when calm
    const breath = envState.pulse?.breath ?? 0.5;
    const calm = 1 - THREE.MathUtils.clamp(this.thrust * 1.4, 0, 0.85);
    const breathLift = 0.035 * (breath - 0.5) * calm;

    _v.copy(g.position)
      .add(this._leadOffset)
      .addScaledVector(_u, lift)
      .addScaledVector(UP, breathLift)
      .sub(target)
      .multiplyScalar(1 - Math.exp(-step / 0.22));
    target.add(_v);
    this.camera.position.add(_v);

    // 3. Soft DewWorld obstacle clearance clamped against minDistance (zero 60 Hz trichome jitter)
    const dewWorld = this._lastDewWorld;
    if (dewWorld?.resolveCollision && !this.inspect) {
      if (dewWorld.resolveCollision(this.camera.position, 0.55, _camPush)) {
        _camOff.copy(this.camera.position).sub(target);
        const curR = _camOff.length();
        if (curR > 1e-4) {
          _camOff.multiplyScalar(1 / curR);
          const radial = _camPush.dot(_camOff);
          // Prevent pushing inward past controls.minDistance (which would bounce back on controls.update())
          if (radial < 0 && curR + radial * 0.45 < minDist + 0.08) {
            _camPush.addScaledVector(_camOff, -radial);
          }
        }
        this.camera.position.addScaledVector(_camPush, 0.45);
        _camOff.copy(this.camera.position).sub(target);
        const nextR = _camOff.length();
        if (nextR > 1e-4 && nextR < minDist) {
          this.camera.position.copy(target).addScaledVector(_camOff, minDist / nextR);
        }
      }
    }

    // 4. Dynamic macro lens FOV breath: use LivingPulse fovOffset directly when active (zero double-counting!)
    if (this.camera && typeof this.camera.fov === 'number') {
      const pState = envState.pulse;
      const rawFov = pState && Number.isFinite(pState.fovOffset)
        ? BASE_FOV + pState.fovOffset
        : BASE_FOV + (this.bursting ? 2.6 : 0) + (this.inspect ? -4.0 : 0);
      const goalFov = THREE.MathUtils.clamp(rawFov, 36, 47);
      this._fov += (goalFov - this._fov) * (1 - Math.exp(-step / 0.28));
      if (Math.abs(this.camera.fov - this._fov) > 0.015) {
        this.camera.fov = this._fov;
        this.camera.updateProjectionMatrix?.();
      }
    }
  }

  dispose() {
    if (typeof removeEventListener === 'function') {
      removeEventListener('keydown', this._onKeyDown);
      removeEventListener('keyup', this._onKeyUp);
      removeEventListener('blur', this._onBlur);
      removeEventListener('pointerup', this._onPointerUp);
      removeEventListener('pointercancel', this._onPointerCancel);
      if (!this._dom?.removeEventListener) removeEventListener('pointerdown', this._onPointerDown);
    }
    if (this._dom?.removeEventListener) {
      this._dom.removeEventListener('pointerdown', this._onPointerDown);
      this._dom.removeEventListener('contextmenu', this._onContextMenu);
    }
    this.keys.clear();
    this._rmbDown = false;
    this.bursting = false;
    this._wasBursting = false;
    this._burstKick = 0;
    this._buoyVel = 0;
    this._camYawVel = 0;
    this._camPitchVel = 0;
    this._camZoomVel = 0;
    this._recenterTimer = 0;
    this._lastEvoStats = null;
    this._lastDewWorld = null;
    this._lastEcosystem = null;
    this._lastCombat = null;
  }
}

const _a = new THREE.Vector3();
const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _u = new THREE.Vector3();
const _m = new THREE.Vector3();
const _v = new THREE.Vector3();
const _lean = new THREE.Vector3();
const _evade = new THREE.Vector3();
const _turnAxis = new THREE.Vector3();
const _push = new THREE.Vector3();
const _camOff = new THREE.Vector3();
const _camPush = new THREE.Vector3();
const _leadGoal = new THREE.Vector3();
const _sph = new THREE.Spherical();
const _q = new THREE.Quaternion();
const _i = new THREE.Quaternion();

