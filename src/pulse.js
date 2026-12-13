import { envUniforms, envState } from './env-state.js';

// Shared Living Pulse & Film-Rhythm Clock for Codon.
// Zero WebGL / WebAudio / DOM dependencies, zero per-frame allocations.
//
// Unifies visuals (water caustics, Tyndall shafts, membrane micro-breath, bioluminescence,
// lens halation, camera choreography), UI breathing, and generative audio phrasing on one
// continuous biological heartbeat:
//   - Beat pulse: 42..72 BPM asymmetric cardiac/metabolic pulse (28% systolic rise, 72% decay),
//     modulated smoothly by diurnal warmth, proton motive force (Δp), ATP flux, swimming effort,
//     and danger/stress.
//   - Master breath / tide: ~8.0 s asymmetric wave (38% inhale swell, 62% exhale release),
//     phase-locked to 8 beats (one 2-bar musical phrase) so water swells, light shafts, and
//     harmonic chord changes breathe as one organism.
//   - Viscous time-dilation envelope: smooth 45–140 ms time-dips on biological climax events
//     (engulf seal, mitosis division, lysis, hero impact, gene expression) and gentle 0.05x
//     suspension during modals (never a dead freeze, never camera shake).

const TAU = Math.PI * 2;
const PI = Math.PI;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const expApproach = (cur, target, dt, tau) => {
  if (!(dt > 0)) return cur;
  const k = 1 - Math.exp(-dt / Math.max(tau, 1e-4));
  return cur + (target - cur) * k;
};

// Viscous-juice climax presets (strictly no hard freezes or camera shake).
const EVENT_PRESETS = Object.freeze({
  engulf_seal: Object.freeze({
    dipScale: 0.28, hold: 0.075, release: 0.26, bloom: 0.55, fov: -1.2, duck: 0.08, wonder: 0.14, tension: 0,
  }),
  food_seal: Object.freeze({
    dipScale: 0.45, hold: 0.045, release: 0.18, bloom: 0.30, fov: -0.6, duck: 0.04, wonder: 0.07, tension: 0,
  }),
  divide: Object.freeze({
    dipScale: 0.22, hold: 0.14, release: 0.48, bloom: 0.85, fov: 1.8, duck: 0.12, wonder: 0.28, tension: 0,
  }),
  hero_hit: Object.freeze({
    dipScale: 0.32, hold: 0.065, release: 0.20, bloom: 0.12, fov: -0.8, duck: 0.52, wonder: -0.18, tension: 0.35,
  }),
  lysis: Object.freeze({
    dipScale: 0.40, hold: 0.055, release: 0.18, bloom: 0.45, fov: 0.35, duck: 0.10, wonder: 0.06, tension: 0,
  }),
  evolve: Object.freeze({
    dipScale: 0.55, hold: 0.09, release: 0.32, bloom: 0.65, fov: -0.7, duck: 0.06, wonder: 0.24, tension: -0.1,
  }),
  tumble_break: Object.freeze({
    dipScale: 0.35, hold: 0.05, release: 0.18, bloom: 0.28, fov: 0.5, duck: 0.05, wonder: 0.08, tension: -0.15,
  }),
  discover: Object.freeze({
    dipScale: 0.68, hold: 0.05, release: 0.24, bloom: 0.50, fov: -0.45, duck: 0.0, wonder: 0.28, tension: -0.05,
  }),
});

export class LivingPulse {
  constructor({ baseBpm = 54, syncEnv = true } = {}) {
    this.baseBpm = clamp(baseBpm, 44, 64);
    this._syncEnv = Boolean(syncEnv);

    // Public mutable state snapshot (zero allocations per frame).
    this.state = {
      breath: 0.5,
      breathPhase: 0,       // 0..2π (8 beats per full breath cycle)
      breathDeriv: 0,       // -1..+1
      pulse: 0,             // 0..1 asymmetric cardiac/metabolic beat pulse
      beatPhase: 0,         // 0..2π (1 beat)
      bpm: this.baseBpm,    // 42..72 BPM
      beatIndex: 0,         // monotonic beat counter
      beatCrossed: false,
      barCrossed: false,    // every 4 beats
      phraseCrossed: false, // every 8 beats (1 full breath tide)
      tension: 0,           // 0..1
      wonder: 0.5,          // 0..1
      effort: 0,            // 0..1
      vitality: 0.72,       // 0..1
      bloomImpulse: 0,      // 0..1
      timeScale: 1.0,       // 0.05..1.0 viscous dilation envelope
      fovOffset: 0,         // -4.5..+3.0 degrees
      audioDuck: 0,         // 0..1
      blink: 0,             // 0..1 overhead watcher shadow ("The Blink")
      blinkDir: { x: 0.2, y: 0.92, z: 0.34 },
    };

    // Mode flags
    this._modalOpen = false;
    this._inspect = false;
    this._choiceSlow = false;
    this._modeScale = 1.0;

    // Transient viscous time-dip envelope
    this._dipActive = false;
    this._dipAge = 0;
    this._dipScale = 1.0;
    this._dipHold = 0.06;
    this._dipRelease = 0.22;

    // Transient impulses (exponential decay)
    this._fovImpulse = 0;
    this._duckImpulse = 0;
    this._wonderBoost = 0;
    this._tensionBoost = 0;

    // Overhead watcher blink state
    this._blinkActive = false;
    this._blinkAge = 0;
    this._blinkDur = 3.2;
    this._blinkStrength = 0.52;
    this._blinkStartDir = { x: -0.55, y: 0.78, z: 0.30 };
    this._blinkEndDir = { x: 0.55, y: 0.80, z: -0.22 };

    // Internal continuous beat accumulator (exact phase lock between beat, bar, and breath)
    this._beatFloat = 0;
    this._stepOut = { simDt: 0, timeScale: 1.0 };

    this._evaluateWaveforms();
    this._pushEnv();
  }

  // ----------------------------------------------------------------------------- Mode Controls
  setModal(open) {
    this._modalOpen = Boolean(open);
  }

  setInspect(on) {
    this._inspect = Boolean(on);
  }

  setChoiceSlow(on) {
    this._choiceSlow = Boolean(on);
  }

  // ----------------------------------------------------------------------------- Climax Triggers
  trigger(event) {
    const preset = EVENT_PRESETS[event];
    if (!preset) return false;

    const s = this.state;
    // Allow stronger/deeper dips to override weaker ones cleanly without snapping upward.
    if (!this._dipActive || preset.dipScale <= this._currentDipScale()) {
      this._dipActive = true;
      this._dipAge = 0;
      this._dipScale = preset.dipScale;
      this._dipHold = preset.hold;
      this._dipRelease = preset.release;
    }

    if (preset.bloom > 0) {
      s.bloomImpulse = Math.max(s.bloomImpulse, preset.bloom);
    }
    this._fovImpulse = clamp(this._fovImpulse + preset.fov, -3.2, 2.6);
    if (preset.duck > 0) {
      this._duckImpulse = Math.max(this._duckImpulse, preset.duck);
    }
    if (preset.wonder !== 0) {
      this._wonderBoost = clamp(this._wonderBoost + preset.wonder, -0.25, 0.55);
    }
    if (preset.tension !== 0) {
      this._tensionBoost = clamp(this._tensionBoost + preset.tension, -0.2, 0.65);
    }
    return true;
  }

  triggerBlink(strength = 0.52, dur = 3.2, dir = null) {
    this._blinkActive = true;
    this._blinkAge = 0;
    this._blinkDur = Math.max(0.35, Number(dur) || 3.2);
    this._blinkStrength = clamp(Number(strength) || 0.52, 0, 1);

    if (dir && typeof dir.x === 'number') {
      const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
      const nx = dir.x / len;
      const ny = Math.max(0.25, dir.y / len);
      const nz = dir.z / len;
      this._blinkStartDir.x = nx - 0.35;
      this._blinkStartDir.y = ny;
      this._blinkStartDir.z = nz + 0.2;
      this._blinkEndDir.x = nx + 0.35;
      this._blinkEndDir.y = ny;
      this._blinkEndDir.z = nz - 0.2;
    } else {
      this._blinkStartDir.x = -0.52;
      this._blinkStartDir.y = 0.78;
      this._blinkStartDir.z = 0.34;
      this._blinkEndDir.x = 0.52;
      this._blinkEndDir.y = 0.80;
      this._blinkEndDir.z = -0.28;
    }
  }

  _currentDipScale() {
    if (!this._dipActive) return 1.0;
    const t = this._dipAge;
    const dipIn = 0.028;
    if (t < dipIn) {
      const u = t / dipIn;
      const s = u * u * (3 - 2 * u);
      return 1.0 + (this._dipScale - 1.0) * s;
    }
    if (t < dipIn + this._dipHold) {
      return this._dipScale;
    }
    const rel = (t - dipIn - this._dipHold) / Math.max(this._dipRelease, 1e-3);
    if (rel >= 1) return 1.0;
    // Elastic ease-out release back to 1.0 (smoothstep squared)
    const e = rel * rel * (3 - 2 * rel);
    return this._dipScale + (1.0 - this._dipScale) * e;
  }

  _evaluateWaveforms() {
    const s = this.state;

    // 1. Asymmetric cardiac/metabolic beat pulse: 28% systolic rise, 72% smooth diastolic decay.
    const q = (s.beatPhase / TAU) % 1;
    const rise = 0.28;
    if (q < rise) {
      const u = q / rise;
      const sn = Math.sin(u * PI * 0.5);
      s.pulse = sn * sn;
    } else {
      const u = (q - rise) / (1 - rise);
      const cs = Math.cos(u * PI * 0.5);
      s.pulse = Math.pow(Math.max(0, cs), 2.35);
    }

    // 2. Asymmetric master breath/tide wave: 38% inhale swell, 62% exhale release (C¹ smooth).
    const p = (s.breathPhase / TAU) % 1;
    const inhale = 0.38;
    if (p < inhale) {
      const u = p / inhale;
      s.breath = 0.5 - 0.5 * Math.cos(u * PI);
      s.breathDeriv = Math.sin(u * PI);
    } else {
      const u = (p - inhale) / (1 - inhale);
      s.breath = 0.5 + 0.5 * Math.cos(u * PI);
      s.breathDeriv = -Math.sin(u * PI) * (inhale / (1 - inhale));
    }
  }

  _pushEnv() {
    if (!this._syncEnv) return;
    const s = this.state;
    if (envUniforms.uBreath) envUniforms.uBreath.value = s.breath;
    if (envUniforms.uPulse) envUniforms.uPulse.value = s.pulse;
    if (envUniforms.uTension) envUniforms.uTension.value = s.tension;
    if (envUniforms.uWonder) envUniforms.uWonder.value = s.wonder;
    if (envUniforms.uBloomImpulse) envUniforms.uBloomImpulse.value = s.bloomImpulse;
    envState.pulse = s;
  }

  // ----------------------------------------------------------------------------- Per-Frame Step
  update(realDt = 0, inputs = {}) {
    const dt = clamp(Number(realDt) || 0, 0, 0.15);
    const s = this.state;

    // Read gameplay telemetry safely (zero allocations, all optional).
    const hour = inputs.hour ?? envState.hour ?? 10;
    const night = clamp(inputs.night ?? envState.night ?? 0, 0, 1);
    const pmfFraction = clamp(inputs.pmfFraction ?? 0.72, 0, 1);
    const atp = clamp(inputs.atp ?? 0.70, 0, 1);
    const atpRate = clamp((inputs.atpPerSec ?? 2.0) / 14.0, 0, 1);
    const oxygen = clamp(inputs.oxygen ?? 1.0, 0, 1);
    const speedNorm = clamp((inputs.speed ?? 0) / 6.0, 0, 1.3);
    const bursting = Boolean(inputs.bursting);
    const scanning = Boolean(inputs.scanning);
    const uvStress = clamp(inputs.uvStress ?? 0, 0, 1);
    const inShade = Boolean(inputs.inShade);
    const threat = clamp(inputs.threat ?? 0, 0, 1);
    const integrity = clamp(inputs.integrityFrac ?? 1.0, 0, 1);
    const biolum = clamp(inputs.biolum ?? 0, 0, 1);
    const disableTimeDip = Boolean(inputs.disableTimeDip);

    if (inputs.modalOpen !== undefined) this._modalOpen = Boolean(inputs.modalOpen);
    if (inputs.inspect !== undefined) this._inspect = Boolean(inputs.inspect);
    if (inputs.choiceSlow !== undefined) this._choiceSlow = Boolean(inputs.choiceSlow);

    // Decay transient emotional boosts.
    this._wonderBoost *= Math.exp(-dt / 4.5);
    this._tensionBoost *= Math.exp(-dt / 3.2);
    s.bloomImpulse *= Math.exp(-dt / 0.58);
    if (s.bloomImpulse < 1e-4) s.bloomImpulse = 0;
    this._fovImpulse *= Math.exp(-dt / 0.36);
    this._duckImpulse *= Math.exp(-dt / 0.24);

    // Smooth vitality, effort, tension, wonder envelopes.
    const vitalityTarget = clamp(pmfFraction * 0.55 + atp * 0.35 + atpRate * 0.10, 0, 1);
    const effortTarget = clamp(speedNorm * 0.65 + (bursting ? 0.45 : 0), 0, 1);
    const anoxia = clamp((0.28 - oxygen) / 0.26, 0, 1);
    const lowIntegrity = clamp((0.45 - integrity) / 0.45, 0, 1);
    const uvTerm = inShade ? uvStress * 0.25 : uvStress;
    const tensionTarget = clamp(
      threat * 0.85 + anoxia * 0.48 + uvTerm * 0.42 + lowIntegrity * 0.45 + this._tensionBoost,
      0,
      1,
    );

    const goldenHour = (hour >= 5.2 && hour <= 7.8) || (hour >= 16.8 && hour <= 19.4) ? 0.22 : 0;
    const nightGlowWonder = night * (0.22 + biolum * 0.35);
    const calmGlide = (1 - tensionTarget) * (0.36 + (1 - effortTarget) * 0.14);
    const wonderTarget = clamp(
      calmGlide + goldenHour + nightGlowWonder + (scanning ? 0.18 : 0) + this._wonderBoost - tensionTarget * 0.45,
      0,
      1,
    );

    s.vitality = expApproach(s.vitality, vitalityTarget, dt, 1.4);
    s.effort = expApproach(s.effort, effortTarget, dt, 0.45);
    s.tension = expApproach(s.tension, tensionTarget, dt, tensionTarget > s.tension ? 0.55 : 1.8);
    s.wonder = expApproach(s.wonder, wonderTarget, dt, 2.0);

    // Biological BPM target (42..72 BPM): organic diurnal + metabolic + effort + danger modulation.
    const diurnalShift =
      night > 0.65 ? -4.5 :
      (hour >= 11.0 && hour <= 15.5) ? 3.5 :
      (hour >= 5.0 && hour < 8.5) ? 1.5 : -0.5;
    const metabShift = (s.vitality - 0.58) * 9.0; // low Δp slows pulse; rich flux lifts gently
    const effortShift = s.effort * 6.5 + (bursting ? 3.0 : 0);
    const stressShift = s.tension * 7.5;
    const inspectShift = this._inspect ? -9.0 : 0;
    const modalShift = this._modalOpen ? -5.0 : 0;
    const targetBpm = clamp(
      this.baseBpm + diurnalShift + metabShift + effortShift + stressShift + inspectShift + modalShift,
      42,
      72,
    );
    s.bpm = expApproach(s.bpm, targetBpm, dt, 1.8);

    // Advance phase-locked beat & breath clocks (8 beats = 1 full ~8.0–10.0 s breath tide).
    const prevBeatInt = Math.floor(this._beatFloat);
    this._beatFloat += dt * (s.bpm / 60);
    const nextBeatInt = Math.floor(this._beatFloat);

    s.beatCrossed = nextBeatInt > prevBeatInt;
    if (s.beatCrossed) {
      s.beatIndex += nextBeatInt - prevBeatInt;
    }
    s.barCrossed = s.beatCrossed && (s.beatIndex % 4 === 0);
    s.phraseCrossed = s.beatCrossed && (s.beatIndex % 8 === 0);

    const beatFrac = this._beatFloat - nextBeatInt;
    s.beatPhase = beatFrac * TAU;
    const breathBeats = ((this._beatFloat % 8) + 8) % 8;
    s.breathPhase = (breathBeats / 8) * TAU;

    this._evaluateWaveforms();

    // Update overhead watcher Blink ("The Blink", drives water.setShade).
    if (this._blinkActive) {
      this._blinkAge += dt;
      const u = this._blinkAge / this._blinkDur;
      if (u >= 1) {
        this._blinkActive = false;
        s.blink = 0;
      } else {
        s.blink = this._blinkStrength * Math.pow(Math.sin(u * PI), 1.55);
        const bx = this._blinkStartDir.x + (this._blinkEndDir.x - this._blinkStartDir.x) * u;
        const by = this._blinkStartDir.y + (this._blinkEndDir.y - this._blinkStartDir.y) * u;
        const bz = this._blinkStartDir.z + (this._blinkEndDir.z - this._blinkStartDir.z) * u;
        const bl = Math.hypot(bx, by, bz) || 1;
        s.blinkDir.x = bx / bl;
        s.blinkDir.y = by / bl;
        s.blinkDir.z = bz / bl;
      }
    } else {
      s.blink = 0;
    }

    // Update viscous time-dilation envelope (modals gently suspend at 0.05x, never dead 0).
    let modeTarget = 1.0;
    if (this._modalOpen) modeTarget = 0.05;
    else if (this._inspect) modeTarget = 0.25;
    else if (this._choiceSlow) modeTarget = 0.38;
    this._modeScale = expApproach(this._modeScale, modeTarget, dt, this._modalOpen ? 0.11 : 0.14);

    let dip = 1.0;
    if (this._dipActive) {
      this._dipAge += dt;
      if (this._dipAge >= 0.028 + this._dipHold + this._dipRelease) {
        this._dipActive = false;
        dip = 1.0;
      } else {
        dip = this._currentDipScale();
      }
    }
    const rawScale = disableTimeDip ? this._modeScale : Math.min(this._modeScale, dip);
    s.timeScale = clamp(rawScale, 0.05, 1.0);

    // Dynamic macro lens FOV offset (-4.5..+3.0 deg)
    const fovTarget =
      (bursting ? 2.4 : 0) +
      (this._inspect ? -3.8 : 0) +
      (this._choiceSlow ? -1.4 : 0) +
      (scanning ? -1.1 : 0) +
      (s.breath - 0.5) * 0.28 +
      this._fovImpulse;
    s.fovOffset = clamp(expApproach(s.fovOffset, fovTarget, dt, 0.22), -4.5, 3.0);

    // Audio ducking (hit shock, overhead blink shadow, modal suspension)
    const duckTarget = clamp(
      this._duckImpulse + s.blink * 0.26 + (this._modalOpen ? 0.35 : 0),
      0,
      1,
    );
    s.audioDuck = expApproach(s.audioDuck, duckTarget, dt, 0.12);

    this._pushEnv();

    this._stepOut.simDt = dt * s.timeScale;
    this._stepOut.timeScale = s.timeScale;
    return this._stepOut;
  }
}

export const livingPulse = new LivingPulse({ syncEnv: false });
export default LivingPulse;
