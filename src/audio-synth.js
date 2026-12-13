// Pure-WebAudio Organic DSP & Acoustic Timbre Primitives for Codon.
// Zero external audio files, zero AudioWorklets, 100% compatible with standard browser
// WebAudio and the headless Node mock AudioContext (sampleRate = 4000 Hz) in test/systems.test.mjs.
//
// Core acoustic principles:
//   1. Frequency-damped stereo aquatic Convolver IR (highs absorb faster than lows in water).
//   2. Click-free scheduling: >= 8 ms lookahead, curved soft attacks, explicit ramp-to-0 before stop,
//      setTargetAtTime for continuous params, full .onended subgraph disconnection.
//   3. Physical acoustic partial decay: upper glass/bell partials decay faster than fundamentals;
//      plucked strings sweep lowpass downward; bowed cello voices shape harmonics through dual
//      wood-body formant bandpasses + delayed subtle vibrato.

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function makeRng(seed = 2026) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Clamp any filter or oscillator frequency safely below Nyquist (crucial at 4000 Hz mock rate).
export function clampFreq(ctx, freq) {
  const sr = ctx?.sampleRate || 44100;
  return clamp(Number(freq) || 440, 20, Math.max(40, sr * 0.44));
}

// Schedule with slight lookahead so ramps never start behind the active audio render quantum.
export function safeTime(ctx, delay = 0) {
  const now = ctx?.currentTime || 0;
  return now + Math.max(0.008, Number(delay) || 0);
}

// Click-free continuous parameter smoothing (avoids reading stale param.value mid-ramp).
export function safeTarget(param, value, at, timeConstant = 0.08) {
  if (!param) return;
  const tc = Math.max(0.004, timeConstant);
  if (typeof param.setTargetAtTime === 'function') {
    param.setTargetAtTime(value, at, tc);
  } else {
    param.value = value;
  }
}

export function disconnectNodes(nodes) {
  for (let i = 0; i < nodes.length; i++) {
    try {
      nodes[i]?.disconnect?.();
    } catch {
      /* already disconnected */
    }
  }
}

// Rounded attack + exponential decay + explicit zero-crossing tail before stop.
export function scheduleEnv(gainParam, at, { attack = 0.015, peak = 0.08, dur = 0.5, hold = 0 } = {}) {
  const a = clamp(Math.max(0.006, attack), 0.006, Math.max(0.006, dur * 0.48));
  const h = clamp(hold, 0, Math.max(0, dur - a - 0.02));
  const p = Math.max(0.0002, peak);
  gainParam.setValueAtTime(0.0001, at);
  // Two-step curved crest avoids sharp linear slope corner at peak.
  gainParam.linearRampToValueAtTime(p * 0.72, at + a * 0.55);
  gainParam.linearRampToValueAtTime(p, at + a);
  if (h > 0.002) {
    gainParam.setValueAtTime(p, at + a + h);
  }
  const end = at + Math.max(dur, a + h + 0.015);
  gainParam.exponentialRampToValueAtTime(0.0001, end);
  gainParam.linearRampToValueAtTime(0, end + 0.016);
  return end + 0.024;
}

export function bindAutoDisconnect(src, nodes) {
  if (!src) return;
  src.onended = () => disconnectNodes(nodes);
}

export function makePanner(ctx, pan = 0) {
  if (typeof ctx.createStereoPanner !== 'function') return null;
  const p = ctx.createStereoPanner();
  p.pan.value = clamp(pan, -1, 1);
  return p;
}

// ----------------------------------------------------------------------------- Procedural Buffers
// Frequency-damped stereo aquatic Convolver IR (pre-delay + stereo early reflections +
// exponential RT60 time-darkening diffuse aqueous tail). Runs in < 6 ms at 48 kHz.
export function createAquaticImpulse(ctx, { seconds = 2.4, decay = 2.35, preDelay = 0.018, seed = 411 } = {}) {
  const sr = ctx.sampleRate || 44100;
  const n = Math.max(64, Math.floor(sr * seconds));
  const preSamples = Math.min(Math.floor(sr * preDelay), Math.floor(n * 0.1));
  const buf = ctx.createBuffer(2, n, sr);

  // Subtle wet-mount chamber early reflections [timeSec, gainL, gainR]
  const taps = [
    [0.022, 0.34, 0.12],
    [0.034, 0.14, -0.30],
    [0.049, -0.24, 0.18],
    [0.064, 0.17, -0.21],
    [0.081, -0.15, 0.14],
    [0.098, 0.11, -0.12],
  ];

  // Scale LP coefficients cleanly for sample rate so 48 kHz & 4 kHz stay musical.
  const srScale = clamp(44100 / Math.max(sr, 2000), 0.5, 4.0);
  const alphaStart = clamp(0.46 * srScale, 0.12, 0.88);
  const alphaEnd = clamp(0.055 * srScale, 0.03, 0.45);
  const alphaSpan = alphaStart - alphaEnd;
  const tailLen = Math.max(1, n - preSamples);
  const attackSamples = Math.max(1, Math.floor(sr * 0.015));
  const invAttack = 1 / attackSamples;

  // Multiplicative exponential decay (true acoustic RT60 + progressive HF absorption, zero Math.pow in loop)
  const envMul = Math.exp(-(decay * 2.4) / tailLen);
  const hfMul = Math.exp(-3.6 / tailLen);
  const INV24 = 1 / 8388608;
  let s = (seed ^ 0x9e3779b9) >>> 0;

  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp1 = 0;
    let lp2 = 0;
    let peak = 1e-4;
    let env = 1.0;
    let hf = 1.0;

    for (let i = preSamples; i < n; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      const white = (s >> 8) * INV24;
      const alpha = alphaEnd + alphaSpan * hf;
      lp1 += (white - lp1) * alpha;
      const a2 = alpha * 1.15;
      lp2 += (lp1 - lp2) * (a2 < 0.92 ? a2 : 0.92);
      const fadeIn = i - preSamples < attackSamples ? (i - preSamples) * invAttack : 1.0;
      const val = lp2 * env * fadeIn;
      d[i] = val;
      const absV = val < 0 ? -val : val;
      if (absV > peak) peak = absV;
      env *= envMul;
      hf *= hfMul;
    }

    // Softly taper the final 40 ms to exact zero so the tail never truncates abruptly
    const endFade = Math.min(Math.floor(sr * 0.04), tailLen);
    for (let i = 0; i < endFade; i++) {
      d[n - 1 - i] *= i / endFade;
    }

    // Inject softened early reflections
    for (let t = 0; t < taps.length; t++) {
      const idx = Math.floor(taps[t][0] * sr);
      const amp = (ch === 0 ? taps[t][1] : taps[t][2]) * peak * 0.55;
      if (idx > 2 && idx + 3 < n) {
        d[idx - 1] += amp * 0.35;
        d[idx] += amp;
        d[idx + 1] += amp * 0.55;
        d[idx + 2] += amp * 0.2;
      }
    }

    // Normalize softly so convolver wet gain stays consistent across browsers.
    const norm = 0.65 / peak;
    for (let i = 0; i < n; i++) d[i] *= norm;
  }
  return buf;
}

// Seamless crossfaded 2-channel stereo Brownian-pink hydrophone water bed.
export function createStereoWaterBuffer(ctx, seconds = 3.6, seed = 733) {
  const sr = ctx.sampleRate || 44100;
  const n = Math.max(64, Math.floor(sr * seconds));
  const fade = Math.min(Math.floor(sr * 0.32), Math.floor(n / 4));
  const total = n + fade;
  const rawL = new Float32Array(total);
  const rawR = new Float32Array(total);

  let bL = 0, bR = 0;
  let pL0 = 0, pL1 = 0, pR0 = 0, pR1 = 0;
  let maxAbs = 1e-4;
  const leak = clamp(0.028 * (44100 / Math.max(sr, 2000)), 0.015, 0.28);
  const invLeak1 = 1 / (1 + leak);
  const INV24 = 1 / 8388608;
  let s = (seed ^ 0x85ebca6b) >>> 0;

  for (let i = 0; i < total; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    const wCommon = (s >> 8) * INV24;
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    const wSide = (s >> 8) * INV24;
    const wL = wCommon * 0.78 + wSide * 0.36;
    const wR = wCommon * 0.78 - wSide * 0.36;

    bL = (bL + leak * wL) * invLeak1;
    bR = (bR + leak * wR) * invLeak1;
    pL0 = 0.96 * pL0 + wL * 0.04;
    pL1 = 0.82 * pL1 + wL * 0.18;
    pR0 = 0.96 * pR0 + wR * 0.04;
    pR1 = 0.82 * pR1 + wR * 0.18;

    const sL = bL * 2.9 + pL0 * 0.55 + pL1 * 0.08;
    const sR = bR * 2.9 + pR0 * 0.55 + pR1 * 0.08;
    rawL[i] = sL;
    rawR[i] = sR;
    const aL = sL < 0 ? -sL : sL;
    const aR = sR < 0 ? -sR : sR;
    const a = aL > aR ? aL : aR;
    if (a > maxAbs) maxAbs = a;
  }

  const buf = ctx.createBuffer(2, n, sr);
  const outL = buf.getChannelData(0);
  const outR = buf.getChannelData(1);
  const inv = 0.82 / maxAbs;

  for (let i = 0; i < n; i++) {
    outL[i] = rawL[i] * inv;
    outR[i] = rawR[i] * inv;
  }
  const halfPiStep = (Math.PI * 0.5) / Math.max(1, fade);
  for (let i = 0; i < fade; i++) {
    const a = i * halfPiStep;
    const wHead = Math.sin(a);
    const wTail = Math.cos(a);
    outL[i] = outL[i] * wHead + rawL[n + i] * inv * wTail;
    outR[i] = outR[i] * wHead + rawR[n + i] * inv * wTail;
  }
  return buf;
}

// Seamless crossfaded pink noise buffer (warm organic texture for sweeps, breath, snaps).
export function createPinkNoiseBuffer(ctx, seconds = 2.0, seed = 919) {
  const sr = ctx.sampleRate || 44100;
  const n = Math.max(64, Math.floor(sr * seconds));
  const fade = Math.min(Math.floor(sr * 0.18), Math.floor(n / 4));
  const total = n + fade;
  const raw = new Float32Array(total);

  let b0 = 0, b1 = 0, b2 = 0;
  let maxAbs = 1e-4;
  const INV24 = 1 / 8388608;
  let s = (seed ^ 0xc2b2ae35) >>> 0;

  for (let i = 0; i < total; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    const w = (s >> 8) * INV24;
    b0 = 0.997 * b0 + w * 0.029;
    b1 = 0.985 * b1 + w * 0.032;
    b2 = 0.950 * b2 + w * 0.048;
    const v = b0 + b1 + b2 + w * 0.055;
    raw[i] = v;
    const a = v < 0 ? -v : v;
    if (a > maxAbs) maxAbs = a;
  }

  const buf = ctx.createBuffer(1, n, sr);
  const d = buf.getChannelData(0);
  const inv = 0.85 / maxAbs;
  for (let i = 0; i < n; i++) d[i] = raw[i] * inv;
  const halfPiStep = (Math.PI * 0.5) / Math.max(1, fade);
  for (let i = 0; i < fade; i++) {
    const a = i * halfPiStep;
    d[i] = d[i] * Math.sin(a) + raw[n + i] * inv * Math.cos(a);
  }
  return buf;
}

// Silky Brownian micro-grain buffer: parabolic-windowed 2.8 ms micro-droplet grains (zero harsh clicks).
export function createSoftGrainBuffer(ctx, seconds = 2.0, seed = 1301) {
  const sr = ctx.sampleRate || 44100;
  const n = Math.max(64, Math.floor(sr * seconds));
  const buf = ctx.createBuffer(2, n, sr);
  const rng = makeRng(seed);
  const grainLen = Math.max(6, Math.floor(sr * 0.0028));
  const invGL = 1 / grainLen;
  const count = Math.max(24, Math.floor(seconds * 100));

  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let g = 0; g < count; g++) {
      const start = Math.floor(rng() * (n - grainLen - 1));
      const amp = (0.15 + rng() * 0.45) * (rng() < 0.5 ? 1 : -1);
      const freq = clamp(1200 + rng() * 2200, 300, sr * 0.42);
      const wStep = (TAU * freq) / sr;
      const c2 = 2 * Math.cos(wStep);
      const ph = rng() * TAU;
      let y0 = Math.sin(ph);
      let y1 = Math.sin(ph + wStep);
      for (let i = 0; i < grainLen; i++) {
        const u = i * invGL;
        const win = 4 * u * (1 - u);
        d[start + i] += amp * win * win * y0;
        const y2 = c2 * y1 - y0;
        y0 = y1;
        y1 = y2;
      }
    }
    let peak = 1e-4;
    for (let i = 0; i < n; i++) {
      const a = d[i] < 0 ? -d[i] : d[i];
      if (a > peak) peak = a;
    }
    const inv = Math.min(1, 0.75 / peak);
    for (let i = 0; i < n; i++) d[i] *= inv;
  }
  return buf;
}

// ----------------------------------------------------------------------------- Custom PeriodicWaves
// Warm band-limited acoustic timbre tables (zero buzzing raw sawtooth/square harmonics).
export function createTimbreWaves(ctx) {
  if (typeof ctx?.createPeriodicWave !== 'function') {
    return { bowedWave: null, glassWave: null, harpWave: null, tideWave: null };
  }
  const make = (imagArr, realArr = null) => {
    const len = imagArr.length;
    const real = realArr ? new Float32Array(realArr) : new Float32Array(len);
    const imag = new Float32Array(imagArr);
    try {
      return ctx.createPeriodicWave(real, imag);
    } catch {
      return null;
    }
  };

  // Bowed cello harmonic profile: warm rich body, smoothly rolled off highs
  const bowedWave = make(
    [0, 1.0, 0.62, 0.44, 0.28, 0.18, 0.11, 0.065, 0.038, 0.022, 0.012],
    [0, 0.0, 0.12, -0.06, 0.05, -0.03, 0.02, 0, 0, 0, 0],
  );
  // Rubbed glass / singing bowl harmonic base
  const glassWave = make([0, 1.0, 0.20, 0.075, 0.022, 0.008]);
  // Plucked aquatic harp / celesta string harmonics
  const harpWave = make([0, 1.0, 0.46, 0.23, 0.115, 0.055, 0.026, 0.012, 0.005]);
  // Asymmetric breath wave (~38% inhale rise, ~62% exhale release)
  let tideWave = null;
  try {
    tideWave = ctx.createPeriodicWave(
      new Float32Array([0, 0, 0]),
      new Float32Array([0, 1, 0.24]),
      { disableNormalization: true },
    );
  } catch {
    tideWave = null;
  }

  return { bowedWave, glassWave, harpWave, tideWave };
}

// ----------------------------------------------------------------------------- Organic Voices
// 1. Acoustic Modal Glass / Singing Bowl / Bioluminescent Bell
//    Upper partials decay substantially faster than the fundamental (real physical damping).
export function playModalGlass(
  ctx,
  dryDest,
  verbSend,
  {
    freq = 440,
    delay = 0,
    dur = 2.4,
    level = 0.05,
    pan = 0,
    brightness = 0.5,
    attack = 0.028,
    wet = 0.72,
    waves = null,
    noiseBuf = null,
  } = {},
) {
  if (!ctx || !dryDest) return;
  const sr = ctx.sampleRate || 44100;
  const maxF = sr * 0.43;
  const f0 = clamp(freq, 45, maxF);
  const at = safeTime(ctx, delay);

  const bus = ctx.createGain();
  bus.gain.value = 1;
  const panner = makePanner(ctx, pan);
  const dryG = ctx.createGain();
  dryG.gain.value = 0.55;
  const wetG = verbSend ? ctx.createGain() : null;
  if (wetG) wetG.gain.value = clamp(wet, 0, 1.2);

  const sharedNodes = [bus, dryG];
  if (panner) {
    bus.connect(panner);
    panner.connect(dryG).connect(dryDest);
    if (wetG) panner.connect(wetG).connect(verbSend);
    sharedNodes.push(panner);
  } else {
    bus.connect(dryG).connect(dryDest);
    if (wetG) bus.connect(wetG).connect(verbSend);
  }
  if (wetG) sharedNodes.push(wetG);

  // Stereo beating fundamental pair + faster-decaying physical glass overtones
  const partials = [
    [1.0, 0.62, dur, -3.2],
    [1.0, 0.46, dur * 0.96, 3.4],
    [2.0, 0.14 * (0.4 + brightness * 0.8), dur * 0.44, 1.5],
    [2.756, 0.055 * brightness, dur * 0.26, -2.0],
  ];

  let longestOsc = null;
  let longestEnd = 0;
  const allNodes = sharedNodes.slice();

  for (let i = 0; i < partials.length; i++) {
    const [mult, amp, pDur, detune] = partials[i];
    const pf = f0 * mult;
    if (pf > maxF || amp <= 0.002) continue;

    const osc = ctx.createOscillator();
    if (i < 2 && waves?.glassWave && typeof osc.setPeriodicWave === 'function') {
      osc.setPeriodicWave(waves.glassWave);
    } else {
      osc.type = 'sine';
    }
    osc.frequency.setValueAtTime(pf, at);
    if (osc.detune) osc.detune.setValueAtTime(detune, at);

    const g = ctx.createGain();
    const stopAt = scheduleEnv(g.gain, at, {
      attack: i < 2 ? attack : Math.max(0.008, attack * 0.45),
      peak: level * amp,
      dur: Math.max(0.08, pDur),
    });
    osc.connect(g).connect(bus);
    osc.start(at);
    osc.stop(stopAt);
    allNodes.push(osc, g);

    if (stopAt >= longestEnd) {
      longestEnd = stopAt;
      longestOsc = osc;
    }
  }

  // Subtle soft finger/mallet excitation breath
  if (noiseBuf && brightness > 0.18) {
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = noiseBuf;
    const offset = Math.random() * Math.max(0.05, noiseBuf.duration - 0.12);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = clampFreq(ctx, f0 * 1.9);
    bp.Q.value = 5.5;
    const ng = ctx.createGain();
    const nStop = scheduleEnv(ng.gain, at, {
      attack: 0.008,
      peak: level * 0.12 * brightness,
      dur: 0.075,
    });
    nSrc.connect(bp).connect(ng).connect(bus);
    nSrc.start(at, offset, Math.max(0.06, nStop - at + 0.02));
    allNodes.push(nSrc, bp, ng);
  }

  bindAutoDisconnect(longestOsc, allNodes);
}

// 2. Plucked Aquatic Harp / Water-Bead Resonator (ABZÛ / Osmos)
//    Harmonic wave swept through an exponentially closing warm low-pass filter.
export function playWaterHarp(
  ctx,
  dryDest,
  verbSend,
  {
    freq = 440,
    delay = 0,
    dur = 1.45,
    level = 0.052,
    pan = 0,
    warmth = 0.55,
    wet = 0.65,
    waves = null,
  } = {},
) {
  if (!ctx || !dryDest) return;
  const f0 = clampFreq(ctx, freq);
  const at = safeTime(ctx, delay);

  const osc = ctx.createOscillator();
  if (waves?.harpWave && typeof osc.setPeriodicWave === 'function') {
    osc.setPeriodicWave(waves.harpWave);
  } else {
    osc.type = 'triangle';
  }
  osc.frequency.setValueAtTime(f0 * 1.003, at);
  osc.frequency.exponentialRampToValueAtTime(f0, at + 0.035);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.9;
  const fStart = clampFreq(ctx, f0 * (4.8 - warmth * 1.8));
  const fEnd = clampFreq(ctx, Math.max(220, f0 * 1.25));
  lp.frequency.setValueAtTime(fStart, at);
  lp.frequency.exponentialRampToValueAtTime(fEnd, at + Math.min(dur * 0.45, 0.34));

  const g = ctx.createGain();
  const stopAt = scheduleEnv(g.gain, at, {
    attack: 0.011,
    peak: level,
    dur: Math.max(0.18, dur),
  });

  const panner = makePanner(ctx, pan);
  const dryG = ctx.createGain();
  dryG.gain.value = 0.6;
  const wetG = verbSend ? ctx.createGain() : null;
  if (wetG) wetG.gain.value = clamp(wet, 0, 1.2);

  const nodes = [osc, lp, g, dryG];
  osc.connect(lp).connect(g);
  if (panner) {
    g.connect(panner);
    panner.connect(dryG).connect(dryDest);
    if (wetG) panner.connect(wetG).connect(verbSend);
    nodes.push(panner);
  } else {
    g.connect(dryG).connect(dryDest);
    if (wetG) g.connect(wetG).connect(verbSend);
  }
  if (wetG) nodes.push(wetG);

  bindAutoDisconnect(osc, nodes);
  osc.start(at);
  osc.stop(stopAt);
}

// 3. Bowed Chamber Cello / Bowed-Glass Formant Swell (Journey / GRIS / Dusk / Telegraph)
//    Bowed harmonic wave -> dual parallel wood-body formants + warm LP + subtle delayed vibrato.
export function playCelloSwell(
  ctx,
  dryDest,
  verbSend,
  {
    freq = 220,
    freqEnd = null,
    delay = 0,
    dur = 2.6,
    attack = 0.45,
    level = 0.05,
    pan = 0,
    brightness = 0.45,
    vibratoDepth = 5.5,
    wet = 0.72,
    waves = null,
  } = {},
) {
  if (!ctx || !dryDest) return;
  const f0 = clampFreq(ctx, freq);
  const at = safeTime(ctx, delay);

  const osc = ctx.createOscillator();
  if (waves?.bowedWave && typeof osc.setPeriodicWave === 'function') {
    osc.setPeriodicWave(waves.bowedWave);
  } else {
    osc.type = 'triangle';
  }
  osc.frequency.setValueAtTime(f0, at);
  if (freqEnd !== null && freqEnd !== freq) {
    osc.frequency.exponentialRampToValueAtTime(clampFreq(ctx, freqEnd), at + dur * 0.85);
  }

  // Delayed subtle organic vibrato (zero mechanical synth wobble on attack)
  const vib = ctx.createOscillator();
  vib.type = 'sine';
  vib.frequency.value = 4.2 + (f0 % 0.7);
  const vibG = ctx.createGain();
  vibG.gain.setValueAtTime(0.0001, at);
  vibG.gain.linearRampToValueAtTime(vibratoDepth, at + Math.min(dur * 0.55, 0.8));
  if (osc.detune) vib.connect(vibG).connect(osc.detune);

  // Dual wood-body formant filters + direct warm lowpass body
  const form1 = ctx.createBiquadFilter();
  form1.type = 'bandpass';
  form1.frequency.value = clampFreq(ctx, 250);
  form1.Q.value = 1.9;
  const form1G = ctx.createGain();
  form1G.gain.value = 0.52;

  const form2 = ctx.createBiquadFilter();
  form2.type = 'bandpass';
  form2.frequency.value = clampFreq(ctx, 560 + brightness * 180);
  form2.Q.value = 2.2;
  const form2G = ctx.createGain();
  form2G.gain.value = 0.34 * (0.6 + brightness * 0.6);

  const bodyLp = ctx.createBiquadFilter();
  bodyLp.type = 'lowpass';
  bodyLp.Q.value = 0.65;
  bodyLp.frequency.setValueAtTime(clampFreq(ctx, 420 + brightness * 750), at);
  bodyLp.frequency.linearRampToValueAtTime(clampFreq(ctx, 640 + brightness * 950), at + Math.min(attack * 1.1, dur * 0.5));
  bodyLp.frequency.exponentialRampToValueAtTime(clampFreq(ctx, 320 + brightness * 420), at + dur);
  const bodyG = ctx.createGain();
  bodyG.gain.value = 0.68;

  const outG = ctx.createGain();
  const stopAt = scheduleEnv(outG.gain, at, {
    attack: clamp(attack, 0.04, dur * 0.48),
    peak: level,
    dur: Math.max(0.28, dur),
    hold: dur * 0.12,
  });

  const panner = makePanner(ctx, pan);
  const dryG = ctx.createGain();
  dryG.gain.value = 0.56;
  const wetG = verbSend ? ctx.createGain() : null;
  if (wetG) wetG.gain.value = clamp(wet, 0, 1.2);

  osc.connect(form1).connect(form1G).connect(outG);
  osc.connect(form2).connect(form2G).connect(outG);
  osc.connect(bodyLp).connect(bodyG).connect(outG);

  const nodes = [osc, vib, vibG, form1, form1G, form2, form2G, bodyLp, bodyG, outG, dryG];
  if (panner) {
    outG.connect(panner);
    panner.connect(dryG).connect(dryDest);
    if (wetG) panner.connect(wetG).connect(verbSend);
    nodes.push(panner);
  } else {
    outG.connect(dryG).connect(dryDest);
    if (wetG) outG.connect(wetG).connect(verbSend);
  }
  if (wetG) nodes.push(wetG);

  bindAutoDisconnect(osc, nodes);
  osc.start(at);
  vib.start(at);
  osc.stop(stopAt);
  vib.stop(stopAt);
}

// 4. Authentic Wet-Mount Meniscus / Bubble Cavity Pop (Minnaert damped resonance)
export function playLiquidPop(
  ctx,
  dryDest,
  verbSend,
  {
    freqStart = 175,
    freqEnd = 360,
    delay = 0,
    dur = 0.085,
    level = 0.085,
    pan = 0,
    wet = 0.5,
    noiseBuf = null,
  } = {},
) {
  if (!ctx || !dryDest) return;
  const at = safeTime(ctx, delay);

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(clampFreq(ctx, freqStart), at);
  osc.frequency.exponentialRampToValueAtTime(clampFreq(ctx, freqEnd), at + dur * 0.72);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = clampFreq(ctx, Math.max(freqStart, freqEnd) * 2.2);
  lp.Q.value = 0.8;

  const g = ctx.createGain();
  const stopAt = scheduleEnv(g.gain, at, {
    attack: 0.008,
    peak: level,
    dur: Math.max(0.05, dur),
  });

  const panner = makePanner(ctx, pan);
  const wetG = verbSend ? ctx.createGain() : null;
  if (wetG) wetG.gain.value = clamp(wet, 0, 1.0);
  const nodes = [osc, lp, g];

  osc.connect(lp).connect(g);
  if (panner) {
    g.connect(panner);
    panner.connect(dryDest);
    if (wetG) panner.connect(wetG).connect(verbSend);
    nodes.push(panner);
  } else {
    g.connect(dryDest);
    if (wetG) g.connect(wetG).connect(verbSend);
  }
  if (wetG) nodes.push(wetG);

  // Tiny soft liquid film shear click
  if (noiseBuf) {
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = noiseBuf;
    const offset = Math.random() * Math.max(0.05, noiseBuf.duration - 0.08);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(clampFreq(ctx, freqStart * 3.4), at);
    bp.frequency.exponentialRampToValueAtTime(clampFreq(ctx, freqEnd * 3.6), at + dur * 0.8);
    bp.Q.value = 3.2;
    const ng = ctx.createGain();
    const nStop = scheduleEnv(ng.gain, at, {
      attack: 0.007,
      peak: level * 0.32,
      dur: dur * 0.65,
    });
    nSrc.connect(bp).connect(ng).connect(panner || dryDest);
    nSrc.start(at, offset, Math.max(0.04, nStop - at + 0.02));
    nodes.push(nSrc, bp, ng);
  }

  bindAutoDisconnect(osc, nodes);
  osc.start(at);
  osc.stop(stopAt);
}

// 5. Click-Free Stereo Filtered Noise Gesture (Water swirls, enzyme diffusion, chitin snaps)
export function playFilteredNoise(
  ctx,
  dryDest,
  verbSend,
  {
    buf,
    delay = 0,
    dur = 0.22,
    type = 'bandpass',
    freqStart = 900,
    freqEnd = null,
    q = 1.4,
    peak = 0.07,
    attack = 0.015,
    panStart = 0,
    panEnd = null,
    wet = 0.35,
  } = {},
) {
  if (!ctx || !dryDest || !buf) return;
  const at = safeTime(ctx, delay);
  const d = Math.max(0.035, dur);

  const src = ctx.createBufferSource();
  src.buffer = buf;
  const maxOff = Math.max(0.02, buf.duration - d - 0.06);
  const offset = Math.random() * maxOff;

  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = clamp(q, 0.3, 12);
  const f0 = clampFreq(ctx, freqStart);
  filter.frequency.setValueAtTime(f0, at);
  if (freqEnd !== null && freqEnd !== freqStart) {
    filter.frequency.exponentialRampToValueAtTime(clampFreq(ctx, freqEnd), at + d);
  }

  const g = ctx.createGain();
  const stopAt = scheduleEnv(g.gain, at, { attack, peak, dur: d });

  const panner = makePanner(ctx, panStart);
  if (panner && panEnd !== null && panEnd !== panStart) {
    panner.pan.setValueAtTime(clamp(panStart, -1, 1), at);
    panner.pan.linearRampToValueAtTime(clamp(panEnd, -1, 1), at + d);
  }

  const wetG = verbSend && wet > 0 ? ctx.createGain() : null;
  if (wetG) wetG.gain.value = clamp(wet, 0, 1.0);

  const nodes = [src, filter, g];
  src.connect(filter).connect(g);
  if (panner) {
    g.connect(panner);
    panner.connect(dryDest);
    if (wetG) panner.connect(wetG).connect(verbSend);
    nodes.push(panner);
  } else {
    g.connect(dryDest);
    if (wetG) g.connect(wetG).connect(verbSend);
  }
  if (wetG) nodes.push(wetG);

  bindAutoDisconnect(src, nodes);
  src.start(at, offset, Math.max(0.04, stopAt - at + 0.02));
}
