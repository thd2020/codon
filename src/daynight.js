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
    hour: 0.0, // Midnight: serene moonlit dark-field abyss
    palette: {
      meniscus: 0x0e2433,
      sky: 0x091926,
      horizon: 0x06131f,
      haze: 0x0c1a2e,
      deep: 0x030a12,
      abyss: 0x02060c,
      sun: 0x8cc2e8,
      film: 0x224b64,
      sunDir: [-0.25, 0.72, -0.35],
      lens: { lift: [0.03, 0.08, 0.13], liftAmount: 0.015, warmth: -0.02 },
    },
  },
  {
    hour: 6.0, // Dawn: slate-indigo first light warming eastward
    palette: {
      meniscus: 0x8ca9b8,
      sky: 0x5c7c92,
      horizon: 0x3b586e,
      haze: 0x585d7a,
      deep: 0x1b3042,
      abyss: 0x101c2d,
      sun: 0xffcfa3,
      film: 0xb8cddb,
      sunDir: [0.35, 0.12, 0.45],
      lens: { lift: [0.08, 0.11, 0.17], liftAmount: 0.022, warmth: 0.012 },
    },
  },
  {
    hour: 9.5, // Morning: luminous wet-mount glacial teal
    palette: {
      meniscus: 0xaed4cb,
      sky: 0x679d9c,
      horizon: 0x3d6e73,
      haze: 0x4b777d,
      deep: 0x1a3e46,
      abyss: 0x0c2129,
      sun: 0xfff0d4,
      film: 0xd2ece4,
      sunDir: [0.35, 1.0, 0.45],
      lens: { lift: [0.05, 0.13, 0.16], liftAmount: 0.018, warmth: 0.022 },
    },
  },
  {
    hour: 13.0, // Solar Noon: deep sunlit emerald-teal clarity
    palette: {
      meniscus: 0xc2e3db,
      sky: 0x72aba9,
      horizon: 0x437a80,
      haze: 0x51838a,
      deep: 0x1e4a54,
      abyss: 0x0f2a34,
      sun: 0xfff8e8,
      film: 0xe2f5ef,
      sunDir: [0.12, 0.99, 0.14],
      lens: { lift: [0.05, 0.14, 0.18], liftAmount: 0.014, warmth: 0.018 },
    },
  },
  {
    hour: 17.5, // Golden Hour: honeyed amber-slate sea-glass
    palette: {
      meniscus: 0xd4bea0,
      sky: 0x7c8c85,
      horizon: 0x4b6366,
      haze: 0x6b676e,
      deep: 0x20383e,
      abyss: 0x112029,
      sun: 0xffbe7a,
      film: 0xe8d9c2,
      sunDir: [-0.62, 0.34, 0.42],
      lens: { lift: [0.10, 0.11, 0.13], liftAmount: 0.02, warmth: 0.042 },
    },
  },
  {
    hour: 19.8, // Dusk: deep twilight sinking into dark-field
    palette: {
      meniscus: 0x2c425e,
      sky: 0x1e324a,
      horizon: 0x152538,
      haze: 0x272a4a,
      deep: 0x0b1624,
      abyss: 0x070d1a,
      sun: 0xf0936a,
      film: 0x47617f,
      sunDir: [-0.72, 0.1, 0.28],
      lens: { lift: [0.05, 0.08, 0.14], liftAmount: 0.018, warmth: 0.01 },
    },
  },
];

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
  return Lens.lerpDrop(kf[i].palette, kf[next].palette, s, out);
}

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
    this._drop = {
      meniscus: 0xaed4cb,
      sky: 0x679d9c,
      horizon: 0x3d6e73,
      haze: 0x4b777d,
      deep: 0x1a3e46,
      abyss: 0x0c2129,
      sun: 0xfff0d4,
      film: 0xd2ece4,
      sunDir: new THREE.Vector3(0.35, 1.0, 0.45).normalize(),
      lens: { lift: [0.05, 0.13, 0.16], liftAmount: 0.018, warmth: 0.022 },
    };
    this._applyTargets = { water: this.water, cellPass: this.cellPass, lens: this.lens };
    this._sunOrbital = new THREE.Vector3();
    this._moonDir = new THREE.Vector3(-0.26, 0.82, 0.51).normalize();
    this._sample = { light: 1, uv: 0, inShade: 0, oxygen: 1, tempC: 18, nutrients: 0 };
    this._aura = { oxygen: 0, nutrients: 0 };
    this._nearAgents = [];
    this._lastTheme = null;
    this._oxygenOverride = null;

    // Default: true 1:1 mirror of local wall clock
    envState.liveClock = true;
    envState.timeScale = 1;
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

  setHour(h) {
    if (!Number.isFinite(h)) return envState;
    envState.hour = wrap24(h);
    envState.liveClock = false;
    envState.timeScale = 0;
    this._apply(envState.hour);
    return envState;
  }

  setLive(live = true) {
    if (live) {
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
    if (s === 1) {
      envState.liveClock = true;
      envState.timeScale = 1;
      envState.hour = this._readLocalClockHour();
      this._apply(envState.hour);
    } else {
      envState.liveClock = false;
      envState.timeScale = s;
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
    if (envState.liveClock) {
      envState.hour = this._readLocalClockHour();
    } else if (envState.timeScale > 0 && realDt > 0) {
      envState.hour = wrap24(envState.hour + (realDt / 3600) * envState.timeScale);
    }
    this._apply(envState.hour);
    return envState;
  }

  _apply(hour) {
    const h = wrap24(hour);
    envState.hour = h;
    envState.phase = getPhaseForHour(h);

    // Continuous solar elevation (-1..+1): peaks around solar noon (12:30..13:00)
    const solarAngle = ((h - 12.75) / 12) * Math.PI;
    const sunElev = clamp(Math.cos(solarAngle) * 0.92 + 0.08, -1, 1);
    envState.sunElevation = sunElev;

    // Sample optical drop palette first (zero allocation) so visual & simulation curves stay locked
    const drop = typeof Lens.sampleDayPalette === 'function'
      ? Lens.sampleDayPalette(h, this._drop)
      : fallbackSampleDayPalette(h, this._drop);

    const night = drop.night !== undefined ? clamp(drop.night, 0, 1) : 1 - smoothstep(-0.22, 0.18, sunElev);
    const light = drop.light !== undefined ? clamp(drop.light, 0.08, 1) : 0.08 + 0.92 * smoothstep(-0.18, 0.45, sunElev);
    const uv = drop.uv !== undefined ? clamp(drop.uv, 0, 1) : Math.pow(Math.max(0, (sunElev - 0.35) / 0.65), 1.35);
    const emit = drop.emit !== undefined ? drop.emit : 0.16 + 0.96 * night;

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
      const sy = 0.14 + 0.84 * Math.max(sunElev, 0);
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

    // Modulate water light shafts & caustic intensity cleanly with day/night
    if (this.water) {
      this.water.shaftGain = clamp(smoothstep(0.05, 0.55, sunElev) * (1 - night), 0, 1);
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
