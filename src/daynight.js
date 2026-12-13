import * as THREE from 'three';
import { envUniforms, envState } from './env-state.js';
import * as Lens from './lens.js';

// 1:1 real-time Day/Night cycle mirroring the local wall clock by default.
// Drives envState, shared envUniforms, lens/water/cellPass palettes, CSS theme,
// and local micro-habitat sampling (lateral solar shade, UV, temperature, O2, nutrients).

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrap24 = (h) => ((h % 24) + 24) % 24;

function getParam(params, key) {
  if (!params) return null;
  if (typeof params.get === 'function') {
    return params.has(key) ? params.get(key) : null;
  }
  return Object.prototype.hasOwnProperty.call(params, key) ? params[key] : null;
}

// Fallback 6-keyframe optical palettes (display sRGB hex) used only if lens.js
// does not yet export sampleDayPalette(). Once lens.js exports sampleDayPalette(),
// DayNightSystem delegates directly to it with zero allocations.
const FALLBACK_KEYFRAMES = [
  {
    hour: 0.0, // Midnight: velvety dark-field cobalt/Prussian-blue optical depth
    palette: {
      meniscus: 0x163c58,
      sky: 0x0e2d45,
      horizon: 0x0a2136,
      haze: 0x11324c,
      deep: 0x061626,
      abyss: 0x04101d,
      sun: 0x9ad4ff,
      film: 0x326a8e,
      sunDir: [-0.25, 0.72, -0.35],
      light: 0.20,
      night: 1.0,
      emit: 1.28,
      uv: 0.0,
      lens: { lift: [0.025, 0.085, 0.155], liftAmount: 0.042, warmth: -0.024 },
    },
  },
  {
    hour: 6.0, // Dawn: luminous rose-gold / champagne back-scatter over misty glacial sea-glass
    palette: {
      meniscus: 0xf4d4bc,
      sky: 0x7ea2a8,
      horizon: 0x456f7c,
      haze: 0xb68b84,
      deep: 0x223b4e,
      abyss: 0x132234,
      sun: 0xffc896,
      film: 0xf6dfd0,
      sunDir: [0.68, 0.24, 0.42],
      light: 0.80,
      night: 0.14,
      emit: 0.34,
      uv: 0.0,
      lens: { lift: [0.13, 0.11, 0.15], liftAmount: 0.032, warmth: 0.078 },
    },
  },
  {
    hour: 9.5, // Morning: clear wet-mount aquamarine-jade with sparkling golden oblique relief
    palette: {
      meniscus: 0xbce8de,
      sky: 0x6ab3ad,
      horizon: 0x3b7d80,
      haze: 0x5a9999,
      deep: 0x184b52,
      abyss: 0x0b2932,
      sun: 0xffe9b8,
      film: 0xdcf5ee,
      sunDir: [0.42, 0.86, 0.44],
      light: 0.96,
      night: 0.0,
      emit: 0.18,
      uv: 0.11,
      lens: { lift: [0.04, 0.14, 0.16], liftAmount: 0.018, warmth: 0.036 },
    },
  },
  {
    hour: 12.75, // Solar Noon: radiant glacial turquoise with crisp overhead sunbeams
    palette: {
      meniscus: 0xd6f6f0,
      sky: 0x6bc9cc,
      horizon: 0x3892a0,
      haze: 0x5eb8c4,
      deep: 0x145568,
      abyss: 0x082e3d,
      sun: 0xfff9e0,
      film: 0xecfaf7,
      sunDir: [0.12, 0.99, 0.14],
      light: 1.0,
      night: 0.0,
      emit: 0.14,
      uv: 1.0,
      lens: { lift: [0.03, 0.16, 0.21], liftAmount: 0.014, warmth: 0.024 },
    },
  },
  {
    hour: 17.2, // Golden Hour: burnished copper-amber shafts slicing through cool slate-indigo
    palette: {
      meniscus: 0xf0b26e,
      sky: 0x767286,
      horizon: 0x364a68,
      haze: 0xb8704a,
      deep: 0x18233e,
      abyss: 0x0c1328,
      sun: 0xff9e3d,
      film: 0xf4c48c,
      sunDir: [-0.72, 0.28, 0.38],
      light: 0.86,
      night: 0.08,
      emit: 0.36,
      uv: 0.0,
      lens: { lift: [0.08, 0.08, 0.17], liftAmount: 0.028, warmth: 0.105 },
    },
  },
  {
    hour: 19.4, // Dusk: ember-copper twilight sinking into dark-field Prussian indigo
    palette: {
      meniscus: 0x505278,
      sky: 0x243a60,
      horizon: 0x162948,
      haze: 0x764552,
      deep: 0x0d1932,
      abyss: 0x071022,
      sun: 0xff8238,
      film: 0x7c6e86,
      sunDir: [-0.78, 0.14, 0.26],
      light: 0.48,
      night: 0.56,
      emit: 0.78,
      uv: 0.0,
      lens: { lift: [0.05, 0.08, 0.18], liftAmount: 0.026, warmth: 0.068 },
    },
  },
];

// Strictly 0 before 08:30 and after 16:30, peaking cleanly around solar noon (12:30).
function computeUvForHour(hour) {
  if (typeof Lens.computeSolarUv === 'function') return Lens.computeSolarUv(hour);
  const h = wrap24(hour);
  if (h <= 8.5 || h >= 16.5) return 0;
  const u = (h - 12.5) / 4.0;
  const bell = 0.5 + 0.5 * Math.cos(u * Math.PI);
  return Math.pow(bell, 1.15);
}

function makeDropScratch() {
  return {
    meniscus: 0xbce8de,
    sky: 0x6ab3ad,
    horizon: 0x3b7d80,
    haze: 0x5a9999,
    deep: 0x184b52,
    abyss: 0x0b2932,
    sun: 0xffe9b8,
    film: 0xdcf5ee,
    sunDir: new THREE.Vector3(0.42, 0.86, 0.44).normalize(),
    light: 0.96,
    night: 0.0,
    emit: 0.18,
    uv: 0.0,
    lens: { lift: [0.04, 0.14, 0.16], liftAmount: 0.018, warmth: 0.036 },
  };
}

function fallbackSampleDayPalette(hour, out) {
  const h = wrap24(hour);
  const kf = FALLBACK_KEYFRAMES;
  const n = kf.length;
  let i = n - 1;
  for (let k = 0; k < n; k++) {
    if (h >= kf[k].hour) i = k;
  }
  const next = (i + 1) % n;
  const h0 = kf[i].hour;
  const h1 = next === 0 ? kf[0].hour + 24 : kf[next].hour;
  const hc = next === 0 && h < h0 ? h + 24 : h;
  const span = Math.max(h1 - h0, 1e-4);
  const s = smoothstep(0, 1, (hc - h0) / span);
  const res = Lens.lerpDrop(kf[i].palette, kf[next].palette, s, out);
  res.uv = computeUvForHour(h);
  return res;
}

const DROP_CYCLE_SCALE = 80; // 24h in 18.0 minutes (86400 / 80 = 1080 s)

export function getPhaseForHour(hour) {
  const h = wrap24(hour);
  if (h < 3.5 || h >= 23.0) return 'Midnight';
  if (h < 5.2) return 'Pre-Dawn';
  if (h < 7.2) return 'Dawn';
  if (h < 10.5) return 'Morning';
  if (h < 14.5) return 'Midday';
  if (h < 16.8) return 'Afternoon';
  if (h < 18.2) return 'Golden Hour';
  if (h < 20.0) return 'Dusk';
  return 'Night';
}

export function formatHour(hour) {
  const h = wrap24(hour);
  const totalMin = Math.floor(h * 60 + 1e-6) % 1440;
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${hh < 10 ? '0' : ''}${hh}:${mm < 10 ? '0' : ''}${mm}`;
}

export class DayNightSystem {
  constructor({ params = null, water = null, cellPass = null, lens = null, look = null } = {}) {
    this.state = envState;
    this.water = water;
    this.cellPass = cellPass;
    this.lens = lens;
    this.look = look;

    // Reusable scratch objects (zero per-frame allocations)
    this._date = new Date();
    this._drop = makeDropScratch();
    this._fromDrop = makeDropScratch();
    this._toDrop = makeDropScratch();
    this._applyTargets = { water: this.water, cellPass: this.cellPass, lens: this.lens };
    this._sunOrbital = new THREE.Vector3();
    this._moonDir = new THREE.Vector3(-0.26, 0.82, 0.51).normalize();
    this._sample = { light: 1, uv: 0, inShade: 0, oxygen: 1, tempC: 18, nutrients: 0 };
    this._aura = { oxygen: 0, nutrients: 0 };
    this._nearAgents = [];
    this._lastTheme = null;
    this._oxygenOverride = null;

    // Smooth palette crossfade state (used by transitionFrom() after intro handoff)
    this._transActive = false;
    this._transFromHour = 9.5;
    this._transElapsed = 0;
    this._transDur = 3.5;

    // Optional ~18-minute cinematic diurnal cycle toggle (off by default -> Live 1:1 wall clock)
    this._dropCycle = false;

    // Default: true 1:1 mirror of local wall clock
    envState.liveClock = true;
    envState.timeScale = 1;
    envState.dropCycle = false;
    envState.hour = this._readLocalClockHour();

    // Parse URL debug overrides
    const rawHour = getParam(params, 'hour');
    const hasHour = rawHour !== null && rawHour !== '';
    if (hasHour) {
      const parsed = Number(rawHour);
      if (Number.isFinite(parsed)) {
        envState.hour = wrap24(parsed);
        envState.liveClock = false;
        envState.timeScale = 0; // Pinned deterministically unless ?timescale is also given
      }
    }

    const rawScale = getParam(params, 'timescale');
    if (rawScale !== null && rawScale !== '') {
      const parsed = Number(rawScale);
      if (Number.isFinite(parsed) && parsed >= 0) {
        if (parsed === 1 && !hasHour) {
          envState.liveClock = true;
          envState.timeScale = 1;
        } else {
          envState.liveClock = false;
          envState.timeScale = parsed;
          this._dropCycle = Math.abs(parsed - DROP_CYCLE_SCALE) < 0.01;
          envState.dropCycle = this._dropCycle;
        }
      }
    }

    const rawOxygen = getParam(params, 'oxygen');
    if (rawOxygen !== null && rawOxygen !== '') {
      const parsed = Number(rawOxygen);
      if (Number.isFinite(parsed)) {
        this._oxygenOverride = clamp(parsed, 0.02, 1.0);
      }
    }

    // Apply immediately so Frame 0 matches local time or debug override
    this._apply(envState.hour);
  }

  _readLocalClockHour() {
    this._date.setTime(Date.now());
    return (
      this._date.getHours() +
      this._date.getMinutes() / 60 +
      this._date.getSeconds() / 3600 +
      this._date.getMilliseconds() / 3600000
    );
  }

  // Smoothly crossfades optical lighting & water palette from `fromHour` (e.g. Intro Morning 9.5)
  // into the current active clock hour over `durationSec` seconds (zero 1-frame snap on handoff).
  transitionFrom(fromHour = 9.5, durationSec = 3.5) {
    if (!Number.isFinite(durationSec) || durationSec <= 0.01) {
      this._transActive = false;
      this._apply(envState.hour);
      return envState;
    }
    this._transActive = true;
    this._transFromHour = wrap24(Number.isFinite(fromHour) ? fromHour : 9.5);
    this._transElapsed = 0;
    this._transDur = durationSec;
    this._apply(envState.hour);
    return envState;
  }

  get isTransitioning() {
    return this._transActive;
  }

  // Toggles the optional ~18-minute full 24-hour cinematic diurnal loop (timeScale = 80).
  // Disabling returns cleanly to Live 1:1 local wall-clock time.
  setDropCycle(enabled = true) {
    const on = Boolean(enabled);
    if (on) {
      this._dropCycle = true;
      envState.dropCycle = true;
      envState.liveClock = false;
      envState.timeScale = DROP_CYCLE_SCALE;
    } else {
      this._dropCycle = false;
      envState.dropCycle = false;
      this.setLive(true);
    }
    return envState;
  }

  isDropCycle() {
    return this._dropCycle;
  }

  setHour(h) {
    if (!Number.isFinite(h)) return envState;
    this._transActive = false;
    this._dropCycle = false;
    envState.dropCycle = false;
    envState.hour = wrap24(h);
    envState.liveClock = false;
    envState.timeScale = 0;
    this._apply(envState.hour);
    return envState;
  }

  setLive(live = true) {
    this._transActive = false;
    if (live) {
      this._dropCycle = false;
      envState.dropCycle = false;
      envState.liveClock = true;
      envState.timeScale = 1;
      envState.hour = this._readLocalClockHour();
      this._apply(envState.hour);
    } else {
      envState.liveClock = false;
      if (envState.timeScale === 1) envState.timeScale = 0;
    }
    return envState;
  }

  setTimeScale(scale) {
    const s = Number(scale);
    if (!Number.isFinite(s) || s < 0) return envState;
    this._transActive = false;
    if (s === 1) {
      this._dropCycle = false;
      envState.dropCycle = false;
      envState.liveClock = true;
      envState.timeScale = 1;
      envState.hour = this._readLocalClockHour();
      this._apply(envState.hour);
    } else {
      envState.liveClock = false;
      envState.timeScale = s;
      this._dropCycle = Math.abs(s - DROP_CYCLE_SCALE) < 0.01;
      envState.dropCycle = this._dropCycle;
    }
    return envState;
  }

  setOxygenOverride(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      this._oxygenOverride = null;
    } else {
      this._oxygenOverride = clamp(Number(value), 0.02, 1.0);
    }
  }

  getPhase() {
    return envState.phase;
  }

  getTimeString(includePhase = false) {
    const hm = formatHour(envState.hour);
    return includePhase ? `${hm} · ${envState.phase}` : hm;
  }

  getClockLabel() {
    return `${formatHour(envState.hour)} · ${envState.phase}`;
  }

  getState() {
    return envState;
  }

  update(realDt = 0) {
    const dt = Number.isFinite(realDt) && realDt > 0 ? realDt : 0;
    if (envState.liveClock) {
      envState.hour = this._readLocalClockHour();
    } else if (envState.timeScale > 0 && dt > 0) {
      envState.hour = wrap24(envState.hour + (dt / 3600) * envState.timeScale);
    }
    if (this._transActive && dt > 0) {
      this._transElapsed += dt;
      if (this._transElapsed >= this._transDur) {
        this._transActive = false;
        this._transElapsed = this._transDur;
      }
    }
    this._apply(envState.hour);
    return envState;
  }

  _samplePalette(hour, out) {
    return typeof Lens.sampleDayPalette === 'function'
      ? Lens.sampleDayPalette(hour, out)
      : fallbackSampleDayPalette(hour, out);
  }

  _apply(hour) {
    const h = wrap24(hour);
    envState.hour = h;
    envState.phase = getPhaseForHour(h);

    // Continuous solar elevation (-1..+1): peaks around solar noon (12:30..13:00)
    const solarAngle = ((h - 12.75) / 12) * Math.PI;
    const sunElev = clamp(Math.cos(solarAngle) * 0.92 + 0.08, -1, 1);
    envState.sunElevation = sunElev;

    // Sample optical drop palette (with smooth zero-alloc crossfade during intro handoff transition).
    let drop;
    let effSunElev = sunElev;
    if (this._transActive) {
      const fromDrop = this._samplePalette(this._transFromHour, this._fromDrop);
      const toDrop = this._samplePalette(h, this._toDrop);
      const blend = smoothstep(0, 1, this._transElapsed / Math.max(this._transDur, 1e-4));
      drop = Lens.lerpDrop(fromDrop, toDrop, blend, this._drop);
      const fromAngle = ((this._transFromHour - 12.75) / 12) * Math.PI;
      const fromElev = clamp(Math.cos(fromAngle) * 0.92 + 0.08, -1, 1);
      effSunElev = fromElev + (sunElev - fromElev) * blend;
    } else {
      drop = this._samplePalette(h, this._drop);
    }

    const night = drop.night !== undefined ? clamp(drop.night, 0, 1) : 1 - smoothstep(-0.22, 0.18, effSunElev);
    const light = drop.light !== undefined ? clamp(drop.light, 0.08, 1) : 0.08 + 0.92 * smoothstep(-0.18, 0.45, effSunElev);
    // Exact UV curve: strictly 0 before 08:30 and after 16:30, peaking cleanly at solar noon.
    const uv = this._transActive
      ? clamp(drop.uv ?? 0, 0, 1)
      : computeUvForHour(h);
    const emit = drop.emit !== undefined ? drop.emit : 0.16 + 0.96 * night;
    drop.uv = uv;

    envState.night = night;
    envState.light = light;
    envState.uv = uv;

    // UI theme token ('day' | 'dusk' | 'night')
    const theme = night >= 0.65 ? 'night' : h < 7.2 || h >= 16.8 ? 'dusk' : 'day';
    envState.theme = theme;

    // Diurnal dew temperature with thermal lag: 11°C pre-dawn (04:00) .. 27°C afternoon (16:00)
    const tempWave = 0.5 - 0.5 * Math.cos(((h - 4.0) / 24) * Math.PI * 2);
    envState.tempC = 11.0 + 16.0 * tempWave;

    // Baseline dissolved oxygen: higher in cool oxygenated morning/day, lower in stagnant night
    const coolness = 1 - tempWave;
    envState.ambientO2 = clamp(0.72 + 0.28 * (0.48 * (1 - night) + 0.52 * coolness), 0.65, 1.0);

    // Use sampled sun direction if valid, else continuous orbital fallback
    if (drop.sunDir && typeof drop.sunDir.x === 'number') {
      this._sunOrbital.copy(drop.sunDir).normalize();
    } else {
      const sx = -Math.sin(solarAngle) * 0.86;
      const sy = 0.14 + 0.84 * Math.max(effSunElev, 0);
      const sz = 0.36 + 0.12 * Math.cos(solarAngle);
      this._sunOrbital.set(sx, sy, sz).normalize();
      if (night > 0.001) {
        this._sunOrbital.lerp(this._moonDir, smoothstep(0.25, 0.9, night)).normalize();
      }
      drop.sunDir = this._sunOrbital;
    }

    // Apply palette to Water, CellPass, Lens, and shared envUniforms (guarded for headless execution)
    if (typeof Lens.applyDrop === 'function') {
      this._applyTargets.water = this.water;
      this._applyTargets.cellPass = this.cellPass;
      this._applyTargets.lens = this.lens;
      Lens.applyDrop(drop, this._applyTargets);
    }

    // Ensure shared envUniforms are fully synced in place even when headless or using fallback
    envUniforms.uSunDir.value.copy(this._sunOrbital);
    envUniforms.uSunColor.value.set(drop.sun);
    if (typeof Lens.sceneColor === 'function') {
      Lens.sceneColor(drop.sky, 1, envUniforms.uSky.value);
      Lens.sceneColor(drop.horizon, 1, envUniforms.uFog.value);
      Lens.sceneColor(drop.deep, 1, envUniforms.uDeep.value);
      const midHex = drop.mid !== undefined
        ? drop.mid
        : typeof Lens.lerpHex === 'function'
          ? Lens.lerpHex(drop.horizon, drop.deep, 0.42)
          : drop.horizon;
      Lens.sceneColor(midHex, 1, envUniforms.uMid.value);
    } else {
      envUniforms.uSky.value.set(drop.sky);
      envUniforms.uFog.value.set(drop.horizon);
      envUniforms.uDeep.value.set(drop.deep);
      envUniforms.uMid.value.set(drop.horizon).lerp(envUniforms.uDeep.value, 0.42);
    }
    envUniforms.uLight.value = light;
    envUniforms.uNight.value = night;
    envUniforms.uEmit.value = emit;
    envUniforms.uUv.value = uv;
    // Subtle Nomarski DIC prism shear axis coupled gently to sun azimuth (zero alloc).
    envUniforms.uShearDir.value
      .set(0.62 + this._sunOrbital.x * 0.22, 0.56 + this._sunOrbital.y * 0.12, 0.46 + this._sunOrbital.z * 0.18)
      .normalize();

    // Modulate water light shafts & caustic intensity cleanly across Dawn, Noon, Golden/Dusk, and Night.
    if (this.water) {
      const lowSunShaft = smoothstep(-0.22, 0.08, effSunElev);
      const nightMask = 1 - smoothstep(0.42, 0.85, night);
      this.water.shaftGain = clamp(lowSunShaft * nightMask, 0, 1);
      if ('caustics' in this.water) {
        this.water.caustics = 0.28 + 0.72 * (1 - night);
      }
    }

    // Notify post-processing look controller
    this.look?.setNight?.(night);

    // Update CSS theme attribute only when it actually changes (headless-safe)
    if (theme !== this._lastTheme) {
      this._lastTheme = theme;
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.dataset.theme = theme;
      }
    }
  }

  // Zero-allocation micro-habitat sampling at world position `pos`.
  // Respects lateral shade (never depth absorption), meniscus O2, photosynthetic/bubble auras,
  // and nocturnal crowd respiration producing genuine micro-anoxic pockets.
  sampleAt(pos, dewWorld = null, ecosystem = null, out = null) {
    const res = out ?? this._sample;
    const night = envState.night;

    // 1. Lateral solar shade from trichomes, algal strands, diatoms, leaf plates
    let inShade = 0;
    if (pos && dewWorld && typeof dewWorld.isShaded === 'function') {
      inShade = clamp(dewWorld.isShaded(pos, envUniforms.uSunDir.value), 0, 1);
    }

    // 2. Local light (0.04..1.0) & UV (0..1.0; drops to ~0.08 in full lateral shade)
    const directAtten = 1 - inShade * 0.72 * (1 - night);
    const light = clamp(envState.light * directAtten, 0.04, 1.0);
    const uv = clamp(envState.uv * (1 - inShade * 0.92), 0, 1.0);

    // 3. Dew-world local auras (algae/diatom O2 scaled by light, bubbles O2, pollen/detritus nutrients)
    this._aura.oxygen = 0;
    this._aura.nutrients = 0;
    if (pos && dewWorld && typeof dewWorld.sampleAura === 'function') {
      dewWorld.sampleAura(pos, this._aura);
    }

    // 4. Local dissolved oxygen (0.02..1.0)
    let oxygen;
    if (this._oxygenOverride !== null) {
      oxygen = this._oxygenOverride;
    } else {
      // Meniscus gradient: air-water surface above supplies O2; deep cuticle floor is farther from air.
      const py = pos ? pos.y : 0;
      const meniscusFactor = clamp((py + 16) / 32, 0, 1);
      oxygen = envState.ambientO2 + (meniscusFactor - 0.5) * 0.30 + this._aura.oxygen;

      // Nearby microbial crowd respiration vs daytime cyanobacterial O2 production
      if (pos && ecosystem) {
        const nearby = this._nearAgents;
        nearby.length = 0;
        let count = 0;
        let photoCount = 0;

        if (typeof ecosystem.spatialHash?.queryRadius === 'function' && (!ecosystem.spatialHash.buckets || ecosystem.spatialHash.buckets.size > 0)) {
          ecosystem.spatialHash.queryRadius(pos, 10, nearby);
          for (let i = 0; i < nearby.length; i++) {
            const a = nearby[i];
            if (!a || a.alive === false || a.dead || a.engulfed || a.speciesId === 'lytic_phage') continue;
            count++;
            if (a.speciesId === 'cyanobacterium') photoCount++;
          }
        } else if (typeof ecosystem.queryRadius === 'function') {
          ecosystem.queryRadius(pos, 10, nearby);
          for (let i = 0; i < nearby.length; i++) {
            const a = nearby[i];
            if (!a || a.alive === false || a.dead || a.engulfed || a.speciesId === 'lytic_phage') continue;
            count++;
            if (a.speciesId === 'cyanobacterium') photoCount++;
          }
        } else if (Array.isArray(ecosystem.agents)) {
          const agents = ecosystem.agents;
          const r2 = 10 * 10;
          for (let i = 0; i < agents.length; i++) {
            const a = agents[i];
            if (!a || a.alive === false || a.dead || a.engulfed || a.speciesId === 'lytic_phage' || !a.position) continue;
            const dx = a.position.x - pos.x;
            const dy = a.position.y - pos.y;
            const dz = a.position.z - pos.z;
            if (dx * dx + dy * dy + dz * dz <= r2) {
              count++;
              if (a.speciesId === 'cyanobacterium') photoCount++;
            }
          }
        }

        if (count > 0) {
          // Daytime phototrophs boost local O2; night crowds draw O2 down into anoxic pockets
          const dayPhoto = photoCount * 0.08 * light;
          const respPerCell = 0.022 + 0.082 * night * (1.25 - 0.45 * meniscusFactor);
          oxygen += dayPhoto - count * respPerCell;
        }
      }

      oxygen = clamp(oxygen, 0.02, 1.0);
    }

    // 5. Micro-climate temperature (slight evaporative/shade relief inside lateral shadow)
    const tempC = envState.tempC - 1.8 * inShade * (1 - night);

    res.light = light;
    res.uv = uv;
    res.inShade = inShade;
    res.oxygen = oxygen;
    res.tempC = tempC;
    res.nutrients = this._aura.nutrients;
    return res;
  }
}
