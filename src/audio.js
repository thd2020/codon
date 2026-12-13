// The opening's score, synthesised with WebAudio: no recordings, no files.
//
// The motif is the start codon played as A-U-G: glass A in the dark, the child's breath (U is a
// breath, not a note: an exhale shaped like a whispered "oo") as the glass settles, glass G on the
// dive. Around it: a blackbird and a garden bed of breeze and distant birds, the child's breathing
// (unsteady, then steady once they look), a felt thock and a fingernail on brass, a focus whisper,
// the ting of alignment, a held drone on A. As the frame shrinks the garden is time-stretched: the
// birds slow and darken into long moans, the breath stretches into a tide (one swell every 8 s), a
// silky hydrophone Brownian scintillation rises, and the drone dissolves into shimmer. Under the
// meniscus the walled rods ring delicate glass harmonics that drop out one by one; the soft one's
// breaks into a warm, detuned wobble; the handoff resolves on a unified open G3-D4-A4-E5 chord
// that hands seamlessly into GameAudio's A tonal bed, and the tide stays.
//
// Browsers start an AudioContext suspended until a click or key press, so nothing is built until
// resume() is called from that gesture. Until then every method does nothing (headless renders
// stay silent). Captions are the director's (intro.js), so they show whether or not sound plays.

import {
  clampFreq,
  safeTime,
  safeTarget,
  scheduleEnv,
  bindAutoDisconnect,
  disconnectNodes,
  makePanner,
  createAquaticImpulse,
  createPinkNoiseBuffer,
  createSoftGrainBuffer,
  createTimbreWaves,
  playCelloSwell,
  playModalGlass,
} from './audio-synth.js';

const A5 = 880;
const G5 = 783.99;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

export class IntroAudio {
  constructor({ muted = false } = {}) {
    this.ctx = null;
    this.muted = Boolean(muted);
    this.settled = false;
    this.breathState = 'unsteady';
    this.nextBreath = 0;
    this.nextBird = 0;
    this.nextTide = 0;
    this.stretch = 1; // how slowed the garden is (1 at 1 cm and above)
    this.decades = 0;
    this.tideOn = false;
    this.rodVoices = [];
    this.birdRate = 1; // how often birds sing (The First Morning thickens them)
    this._contextShared = false;
    this._cleanupTimers = [];
    this._breezeSources = [];
    this._breezeNodes = [];
    this._breathNodes = [];
    this._whisperSources = [];
    this._whisperNodes = [];
    this._droneSources = [];
    this._droneNodes = [];
    this._shimmerSources = [];
    this._shimmerNodes = [];
    this._tideSources = [];
    this._tideNodes = [];
    this._verbNodes = [];
    this._coreNodes = [];
    this._wobbleNodes = [];
    this._whisperStopped = false;
    this._droneShimmerStopped = false;
    this._breezeStopped = false;
    this._tideStopped = false;
    this._waves = null;
  }

  get on() {
    return !!this.ctx && this.ctx.state !== 'closed';
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  // Share the already-unlocked AudioContext with persistent gameplay audio (GameAudio).
  // Once shared, dispose() stops and disconnects IntroAudio's own nodes without closing ctx.
  getSharedContext() {
    if (!this.on) return null;
    this._contextShared = true;
    return this.ctx;
  }

  // Call from a click or key press (an activation-triggering one: not Escape, and pointerup for touch).
  // Safe to call again from any later gesture while the context is still suspended.
  resume() {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        return;
      }
      this.build();
    }
    this.ctx.resume?.();
  }

  // Respect global mute toggle during opening or First Morning replay.
  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.on && this.master) {
      safeTarget(this.master.gain, this.muted ? 0 : 0.85, this.now, 0.03);
    }
    return this.muted;
  }

  // ----------------------------------------------------------------------------- The Graph
  build() {
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 3;
    comp.attack.value = 0.008;
    comp.release.value = 0.16;
    comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(comp);
    this._coreNodes = [comp, this.master];

    // Frequency-damped stereo aquatic/garden reverb (shared with MicroAudio via this.verb).
    const verbHp = c.createBiquadFilter();
    verbHp.type = 'highpass';
    verbHp.frequency.value = clampFreq(c, 95);
    this.verb = c.createConvolver();
    this.verb.buffer = createAquaticImpulse(c, { seconds: 2.5, decay: 2.4, preDelay: 0.016, seed: 317 });
    const verbOut = c.createGain();
    verbOut.gain.value = 0.42;
    this.verb.connect(verbHp).connect(verbOut).connect(this.master);
    this._verbNodes = [this.verb, verbHp, verbOut];

    this.noiseBuf = createPinkNoiseBuffer(c, 3.0, 521);
    this.crackleBuf = createSoftGrainBuffer(c, 2.4, 1301);
    this._waves = createTimbreWaves(c);

    // The garden bed (breeze, birds): through the shrink filter.
    this.bedFilter = c.createBiquadFilter();
    this.bedFilter.type = 'lowpass';
    this.bedFilter.frequency.value = clampFreq(c, 16000);
    this.bedFilter.Q.value = 0.55;
    this.bed = c.createGain();
    this.bed.gain.value = 0;
    this.bed.connect(this.bedFilter);
    this.bedFilter.connect(this.master);
    const bedVerb = c.createGain();
    bedVerb.gain.value = 0.45;
    this.bedFilter.connect(bedVerb).connect(this.verb);

    const breeze = this.loopNoise();
    const bf = c.createBiquadFilter();
    bf.type = 'lowpass';
    bf.frequency.value = clampFreq(c, 620);
    const bg = c.createGain();
    bg.gain.value = 0.055;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoG = c.createGain();
    lfoG.gain.value = 0.028;
    lfo.connect(lfoG).connect(bg.gain);
    lfo.start();
    breeze.connect(bf).connect(bg).connect(this.bed);
    this._breezeSources = [breeze, lfo];
    this._breezeNodes = [breeze, bf, bg, lfo, lfoG, bedVerb, this.bed, this.bedFilter];

    // The child's breath, close and binaural.
    this.breathBus = c.createGain();
    this.breathBus.gain.value = 1;
    let out = this.breathBus;
    let breathPanner = null;
    try {
      const p = c.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'linear';
      p.refDistance = 0.3;
      p.positionX.value = 0.08;
      p.positionY.value = -0.1;
      p.positionZ.value = -0.28;
      this.breathBus.connect(p);
      out = p;
      breathPanner = p;
    } catch {
      /* no panner: plain stereo */
    }
    this.breathOut = c.createGain();
    this.breathOut.gain.value = 1;
    out.connect(this.breathOut);
    this.breathOut.connect(this.master);
    const bs = c.createGain();
    bs.gain.value = 0.28;
    this.breathOut.connect(bs).connect(this.verb);
    this._breathNodes = breathPanner
      ? [this.breathBus, breathPanner, this.breathOut, bs]
      : [this.breathBus, this.breathOut, bs];

    // The tide: the breath slowed into the drop's swell, one every 8 s (in ~3.1 s, out ~4.9 s),
    // driven by an asymmetric periodic wave on its gain (always strictly positive 0.05..0.32).
    this.tide = c.createGain();
    this.tide.gain.value = 0.185;
    const swell = c.createOscillator();
    if (this._waves.tideWave && typeof swell.setPeriodicWave === 'function') {
      swell.setPeriodicWave(this._waves.tideWave);
    } else {
      swell.type = 'sine';
    }
    swell.frequency.value = 0.125;
    const swellG = c.createGain();
    swellG.gain.value = 0.135 / 1.08;
    swell.connect(swellG).connect(this.tide.gain);
    swell.start();
    const tf = c.createBiquadFilter();
    tf.type = 'lowpass';
    tf.frequency.value = clampFreq(c, 400);
    tf.Q.value = 0.68;
    const tideNoise = this.loopNoise();
    tideNoise.connect(tf).connect(this.tide);
    this.tideLevel = c.createGain();
    this.tideLevel.gain.value = 0;
    this.tide.connect(this.tideLevel).connect(this.master);
    const tideVerb = c.createGain();
    tideVerb.gain.value = 0.32;
    this.tideLevel.connect(tideVerb).connect(this.verb);

    // Silky Brownian micro-grain scintillation (replaces harsh 1-sample static crackle).
    this.hiss = c.createGain();
    this.hiss.gain.value = 0;
    const hs = c.createBufferSource();
    hs.buffer = this.crackleBuf;
    hs.loop = true;
    const hf = c.createBiquadFilter();
    hf.type = 'bandpass';
    hf.frequency.value = clampFreq(c, 2600);
    hf.Q.value = 0.85;
    const hissVerb = c.createGain();
    hissVerb.gain.value = 0.55;
    hs.connect(hf).connect(this.hiss);
    this.hiss.connect(this.master);
    this.hiss.connect(hissVerb).connect(this.verb);
    hs.start();
    this._tideSources = [swell, tideNoise, hs];
    this._tideNodes = [swell, swellG, tideNoise, tf, this.tide, this.tideLevel, tideVerb, hs, hf, this.hiss, hissVerb];

    // The focus whisper: warm filtered pink noise that clears as the image sharpens.
    this.whisper = c.createGain();
    this.whisper.gain.value = 0;
    this.whisperF = c.createBiquadFilter();
    this.whisperF.type = 'bandpass';
    this.whisperF.frequency.value = clampFreq(c, 1100);
    this.whisperF.Q.value = 1.4;
    const whisperSrc = this.loopNoise();
    whisperSrc.connect(this.whisperF).connect(this.whisper).connect(this.master);
    this._whisperSources = [whisperSrc];
    this._whisperNodes = [whisperSrc, this.whisperF, this.whisper];

    // The held glass drone on A, and the warm shimmer it dissolves into (strictly unipolar AM!).
    this.drone = c.createGain();
    this.drone.gain.value = 0;
    const df = c.createBiquadFilter();
    df.type = 'lowpass';
    df.frequency.value = clampFreq(c, 1300);
    this._droneSources = [];
    this._droneNodes = [df, this.drone];
    for (const [f, g, pan] of [
      [220, 0.48, -0.18],
      [440.5, 0.34, 0.2],
      [659.25, 0.13, -0.12],
      [880, 0.07, 0.14],
    ]) {
      const o = c.createOscillator();
      if (this._waves.glassWave && typeof o.setPeriodicWave === 'function') o.setPeriodicWave(this._waves.glassWave);
      o.frequency.value = clampFreq(c, f);
      const og = c.createGain();
      og.gain.value = g;
      const v = c.createOscillator();
      v.frequency.value = 0.21 + f / 4000;
      const vg = c.createGain();
      vg.gain.value = g * 0.22;
      v.connect(vg).connect(og.gain);
      const p = makePanner(c, pan);
      if (p) {
        o.connect(og).connect(p).connect(df);
        this._droneNodes.push(p);
      } else {
        o.connect(og).connect(df);
      }
      o.start();
      v.start();
      this._droneSources.push(o, v);
      this._droneNodes.push(o, og, v, vg);
    }
    df.connect(this.drone).connect(this.master);
    const droneVerb = c.createGain();
    droneVerb.gain.value = 0.65;
    this.drone.connect(droneVerb).connect(this.verb);
    this._droneNodes.push(droneVerb);

    // Warm shimmer: strictly positive unipolar LFO modulation (fixes bipolar phase-inversion bug)
    // and capped <= 3520 Hz through a soft lowpass so upper partials shimmer without harshness.
    this.shimmer = c.createGain();
    this.shimmer.gain.value = 0;
    const shimLp = c.createBiquadFilter();
    shimLp.type = 'lowpass';
    shimLp.frequency.value = clampFreq(c, 3200);
    shimLp.Q.value = 0.6;
    this._shimmerSources = [];
    this._shimmerNodes = [this.shimmer, shimLp];
    const srMax = (c.sampleRate || 44100) * 0.43;
    [1318.5, 1760, 2217.5, 2637, 3520].forEach((f, i) => {
      if (f > srMax) return;
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * (1 + (i % 2 ? 0.0018 : -0.0015));
      const baseAmp = 0.022 / (1 + i * 0.38);
      const g = c.createGain();
      g.gain.value = baseAmp; // strictly positive center!
      const lf = c.createOscillator();
      lf.frequency.value = 0.27 + i * 0.21;
      const lg = c.createGain();
      lg.gain.value = baseAmp * 0.72; // stays in [0.28..1.72] * baseAmp (zero phase inversion!)
      lf.connect(lg).connect(g.gain);
      const p = makePanner(c, (i % 2 === 0 ? -1 : 1) * (0.2 + i * 0.1));
      if (p) {
        o.connect(g).connect(p).connect(shimLp);
        this._shimmerNodes.push(p);
      } else {
        o.connect(g).connect(shimLp);
      }
      o.start();
      lf.start();
      this._shimmerSources.push(o, lf);
      this._shimmerNodes.push(o, g, lf, lg);
    });
    shimLp.connect(this.shimmer).connect(this.master);
    const shimVerb = c.createGain();
    shimVerb.gain.value = 0.8;
    this.shimmer.connect(shimVerb).connect(this.verb);
    this._shimmerNodes.push(shimVerb);
  }

  impulse(seconds, decay) {
    return createAquaticImpulse(this.ctx, { seconds, decay });
  }

  noiseBuffer(seconds) {
    return createPinkNoiseBuffer(this.ctx, seconds);
  }

  crackleBuffer(seconds) {
    return createSoftGrainBuffer(this.ctx, seconds);
  }

  loopNoise() {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const maxStart = Math.max(0.05, this.noiseBuf.duration * 0.5);
    s.loopStart = Math.random() * maxStart;
    s.start(0, Math.random() * maxStart);
    return s;
  }

  noiseBurst(at, dur) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true; // noiseBuf is seamlessly crossfaded, so gusts > 2.5 s never truncate
    const offset = Math.random() * Math.max(0.05, this.noiseBuf.duration * 0.8);
    s.start(at, offset, dur + 0.08);
    return s;
  }

  // Click-free envelope helper: enforces soft minimum attack & exact zero tail.
  env(param, at, points) {
    param.cancelScheduledValues(at);
    const p0 = points[0];
    if (p0[1] > 0.001) {
      // Guard against 0-ms DC step click
      param.setValueAtTime(0.0001, at);
      param.linearRampToValueAtTime(p0[1], at + 0.004);
    } else {
      param.setValueAtTime(Math.max(0, p0[1]), at);
    }
    for (let i = 1; i < points.length; i++) {
      const [t, v] = points[i];
      param.linearRampToValueAtTime(Math.max(0, v), at + Math.max(t, 0.005));
    }
  }

  // Click-free smooth ramp using setTargetAtTime (never jumps to stale param.value mid-ramp).
  ramp(param, value, seconds) {
    if (!this.on || !param) return;
    const t = this.now;
    safeTarget(param, value, t, Math.max(0.02, seconds / 3.2));
  }

  // ----------------------------------------------------------------------------- The Voices
  // A rubbed glass: warm stereo beating pair with physically faster-decaying upper partials
  // and a breath of friction at the start.
  glass(freq, delay = 0, { level = 0.16, dur = 5.5 } = {}) {
    if (!this.on) return;
    playModalGlass(this.ctx, this.master, this.verb, {
      freq,
      delay,
      dur,
      level: level * 1.15,
      pan: 0,
      brightness: 0.55,
      attack: 0.42,
      wet: 0.78,
      waves: this._waves,
      noiseBuf: this.noiseBuf,
    });
  }

  glassA(delay = 0, opts = {}) {
    this.glass(A5, delay, opts);
  }

  glassG(delay = 0, opts = {}) {
    this.glass(G5, delay, opts);
  }

  // One breath. kind: 'in' | 'out' | 'u' (the motif's exhale, a whispered "oo") | 'sniff'.
  breath(kind, delay = 0, { dur = 1.6, level = 0.12, shaky = 0 } = {}) {
    if (!this.on) return;
    const c = this.ctx;
    const at = safeTime(c, delay);
    const src = this.noiseBurst(at, dur + 0.15);
    const g = c.createGain();
    g.gain.value = 0;
    const pts = [[0, 0]];
    if (kind === 'sniff') {
      pts.push([0.04, level * 1.3], [0.12, level * 0.48], [0.16, level * 1.05], [0.34, 0]);
    } else {
      const a = kind === 'in' ? 0.55 : 0.25;
      const steps = shaky > 0 ? 3 : 1;
      for (let i = 1; i <= steps; i++) {
        const t = (dur * a * i) / steps;
        pts.push([t - 0.04 * shaky, level * (0.55 + 0.45 * (i / steps))]);
        if (shaky > 0 && i < steps) pts.push([t + 0.03, level * 0.25]);
      }
      pts.push([dur, 0]);
    }
    this.env(g.gain, at, pts);

    const nodes = [src, g];
    if (kind === 'u') {
      // Three warm formants of a whispered "oo".
      for (const [f, q, k] of [
        [330, 4.2, 1.0],
        [860, 5.0, 0.58],
        [2350, 3.0, 0.1],
      ]) {
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = clampFreq(c, f);
        bp.Q.value = q;
        const kg = c.createGain();
        kg.gain.value = k * 2.2;
        src.connect(bp).connect(kg).connect(g);
        nodes.push(bp, kg);
      }
    } else {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = clampFreq(c, kind === 'in' ? 1650 : kind === 'sniff' ? 2450 : 960);
      bp.Q.value = kind === 'sniff' ? 1.6 : 0.72;
      src.connect(bp).connect(g);
      nodes.push(bp);
    }
    g.connect(this.breathBus);
    bindAutoDisconnect(src, nodes);
  }

  // A blackbird (or smaller garden bird): fluty syrinx notes with gentle vibrato & soft 2nd partial.
  // Stretched as the frame shrinks: slows and darkens into haunting woodwind moans.
  bird(delay = 0, { kind = 'blackbird', level = 0.05, pan = -0.5, dest = null } = {}) {
    if (!this.on) return;
    const bus = dest ?? this.bed;
    const c = this.ctx;
    const k = this.stretch;
    const pitch = 1 / Math.pow(k, 0.85);
    const at = safeTime(c, delay);
    const p = makePanner(c, pan);
    const out = c.createGain();
    out.gain.value = level;
    const baseNodes = [out];
    if (p) {
      out.connect(p).connect(bus);
      baseNodes.push(p);
    } else {
      out.connect(bus);
    }

    const r = Math.random;
    const notes =
      kind === 'blackbird'
        ? [
            [0, 0.2, 1650, 1950],
            [0.24, 0.13, 2150, 1750],
            [0.4, 0.28, 1500, 1800],
            [0.74, 0.1, 2450, 2650],
            [0.87, 0.07, 3200, 2800],
            [0.97, 0.05, 3900, 3400],
            [1.04, 0.05, 3700, 3200],
          ]
        : Array.from({ length: 5 + Math.floor(r() * 4) }, (_, i) => [
            i * 0.11,
            0.07,
            3200 + r() * 1400,
            2700 + r() * 1200,
          ]);

    let lastOsc = null;
    let lastStop = 0;
    const allNodes = baseNodes.slice();

    for (const [t0, d, f0, f1] of notes) {
      const t = at + t0 * k;
      const dur = Math.max(0.035, d * k);
      const o = c.createOscillator();
      if (this._waves?.glassWave && typeof o.setPeriodicWave === 'function') {
        o.setPeriodicWave(this._waves.glassWave);
      } else {
        o.type = 'sine';
      }
      const startF = clampFreq(c, f0 * pitch);
      const midF = clampFreq(c, ((f0 + f1) / 2) * pitch * (1 + 0.035 * Math.sin(t0 * 31)));
      const endF = clampFreq(c, f1 * pitch);
      o.frequency.setValueAtTime(startF, t);
      o.frequency.linearRampToValueAtTime(midF, t + dur * 0.5);
      o.frequency.linearRampToValueAtTime(endF, t + dur);

      // Gentle organic syrinx vibrato
      const vib = c.createOscillator();
      vib.frequency.value = Math.max(3.5, 16 / Math.sqrt(k));
      const vibG = c.createGain();
      vibG.gain.value = 14;
      if (o.detune) vib.connect(vibG).connect(o.detune);

      const g = c.createGain();
      const stopAt = scheduleEnv(g.gain, t, {
        attack: Math.min(0.016 * k, dur * 0.32),
        peak: 1.0,
        dur,
      });
      o.connect(g).connect(out);
      o.start(t);
      vib.start(t);
      o.stop(stopAt);
      vib.stop(stopAt);
      allNodes.push(o, vib, vibG, g);

      if (stopAt >= lastStop) {
        lastStop = stopAt;
        lastOsc = o;
      }
    }
    bindAutoDisconnect(lastOsc, allNodes);
  }

  ting() {
    if (!this.on) return;
    playModalGlass(this.ctx, this.master, this.verb, {
      freq: 1760,
      dur: 1.8,
      level: 0.085,
      brightness: 0.62,
      attack: 0.01,
      wet: 0.8,
      waves: this._waves,
      noiseBuf: this.noiseBuf,
    });
  }

  // A fingernail on brass: click-free soft percussive tick + warm metallic resonance.
  click(delay = 0) {
    if (!this.on) return;
    const c = this.ctx;
    const at = safeTime(c, delay);
    const n = this.noiseBurst(at, 0.03);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = clampFreq(c, 3100);
    bp.Q.value = 2.2;
    const ng = c.createGain();
    const nStop = scheduleEnv(ng.gain, at, { attack: 0.006, peak: 0.19, dur: 0.022 });
    n.connect(bp).connect(ng).connect(this.master);
    bindAutoDisconnect(n, [n, bp, ng]);
    void nStop;

    const partials = [
      [2380, 0.026, 0.24],
      [3860, 0.016, 0.14],
    ];
    for (const [f, g, d] of partials) {
      if (f > (c.sampleRate || 44100) * 0.43) continue;
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const og = c.createGain();
      const stopAt = scheduleEnv(og.gain, at, { attack: 0.006, peak: g, dur: d });
      o.connect(og).connect(this.master);
      og.connect(this.verb);
      bindAutoDisconnect(o, [o, og]);
      o.start(at);
      o.stop(stopAt);
    }
  }

  // A felt thock as the glass moves.
  thock() {
    if (!this.on) return;
    const c = this.ctx;
    const at = safeTime(c, 0);
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(clampFreq(c, 145), at);
    o.frequency.exponentialRampToValueAtTime(clampFreq(c, 68), at + 0.09);
    const g = c.createGain();
    const stopAt = scheduleEnv(g.gain, at, { attack: 0.008, peak: 0.088, dur: 0.12 });
    o.connect(g).connect(this.master);
    bindAutoDisconnect(o, [o, g]);
    o.start(at);
    o.stop(stopAt);
  }

  // The tear's contact, for The First Morning: soft, deep, pitched down onto A1 (55 Hz).
  dumm() {
    if (!this.on) return;
    const c = this.ctx;
    const at = safeTime(c, 0);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.45;
    lp.frequency.setValueAtTime(clampFreq(c, 540), at);
    lp.frequency.exponentialRampToValueAtTime(clampFreq(c, 240), at + 1.6);
    const g = c.createGain();
    const stopAt = scheduleEnv(g.gain, at, { attack: 0.032, peak: 0.28, dur: 2.15, hold: 0.22 });
    lp.connect(g).connect(this.master);
    g.connect(this.verb);

    const allNodes = [lp, g];
    let lastOsc = null;
    for (const [k, level] of [
      [1, 1],
      [2, 0.4],
      [4, 0.12],
    ]) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(clampFreq(c, 74 * k), at);
      o.frequency.exponentialRampToValueAtTime(clampFreq(c, 55 * k), at + 0.9);
      const og = c.createGain();
      og.gain.value = level;
      o.connect(og).connect(lp);
      o.start(at);
      o.stop(stopAt);
      allNodes.push(o, og);
      lastOsc = o;
    }
    bindAutoDisconnect(lastOsc, allNodes);
  }

  // ---------------------------------------------------------------- The First Morning's Voices
  // A breeze through the garden: a slow swell of soft pink noise in the bed.
  gust(level = 0.06, seconds = 3) {
    if (!this.on) return;
    const c = this.ctx;
    const at = safeTime(c, 0);
    const n = this.noiseBurst(at, seconds + 0.2);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(clampFreq(c, 480), at);
    lp.frequency.linearRampToValueAtTime(clampFreq(c, 1050), at + seconds * 0.45);
    lp.frequency.linearRampToValueAtTime(clampFreq(c, 560), at + seconds);
    const g = c.createGain();
    scheduleEnv(g.gain, at, { attack: seconds * 0.42, peak: level, dur: seconds });
    n.connect(lp).connect(g).connect(this.bed);
    bindAutoDisconnect(n, [n, lp, g]);
  }

  // The beads trembling on their hairs: delicate modal glass micro-droplets.
  beadTick() {
    if (!this.on) return;
    [0, 0.06, 0.14, 0.22].forEach((dt, i) => {
      const f = [2637, 3136, 2349, 2960][i];
      playModalGlass(this.ctx, this.master, this.verb, {
        freq: f,
        delay: dt,
        dur: 0.22,
        level: 0.015 * (1 - i * 0.16),
        pan: -0.3 + i * 0.2,
        brightness: 0.45,
        attack: 0.008,
        wet: 0.72,
        waves: this._waves,
      });
    });
  }

  // The shoulders shake once: two caught breaths in, a long unsteady one out.
  sob() {
    if (!this.on) return;
    this.breath('in', 0, { dur: 0.42, level: 0.13, shaky: 1 });
    this.breath('in', 0.46, { dur: 0.36, level: 0.11, shaky: 1 });
    this.breath('out', 0.95, { dur: 1.5, level: 0.08 });
    this.nextBreath = Math.max(this.nextBreath, this.now + 3.2);
  }

  setBirdRate(r) {
    this.birdRate = r;
    if (this.on && this.nextBird) this.nextBird = Math.min(this.nextBird, this.now + 1.2);
  }

  // A high-speed camera's slow motion (k: 0 normal .. 1 slowest).
  setSlow(k, seconds = 1) {
    if (!this.on || this.settled || this._breezeStopped) return;
    const t = this.now;
    safeTarget(this.bedFilter.frequency, clampFreq(this.ctx, 16000 * Math.pow(420 / 16000, k)), t, seconds / 3);
    safeTarget(this.bed.gain, 1 - 0.7 * k, t, seconds / 3);
    this.stretch = 1 + 3 * k;
  }

  // ------------------------------------------------------------------------- Continuous Parts
  gardenIn(seconds = 3) {
    if (!this.on || this.settled || this._breezeStopped) return;
    this.ramp(this.bed.gain, 1, seconds);
    this.nextBird = this.now + 2.5;
  }

  droneIn(level = 0.05, seconds = 3) {
    if (!this.on || this.settled || this._droneShimmerStopped) return;
    this.ramp(this.drone.gain, level, seconds);
    this.droneLevel = level;
  }

  focusWhisper(blur01, activity) {
    if (!this.on || this.settled || this._whisperStopped) return;
    const t = this.now;
    safeTarget(this.whisper.gain, 0.048 * clamp(activity, 0, 1) * (0.25 + blur01), t, 0.08);
    safeTarget(this.whisperF.frequency, clampFreq(this.ctx, 680 + 3800 * (1 - blur01)), t, 0.08);
  }

  setScale(h) {
    if (!this.on || this.settled) return;
    const dec = clamp(-2 - Math.log10(Math.max(h, 1e-9)), 0, 3.3);
    this.decades = dec;
    this.stretch = Math.pow(2, 0.75 * dec);
    const t = this.now;
    if (!this._breezeStopped) {
      safeTarget(
        this.bedFilter.frequency,
        clampFreq(this.ctx, 16000 * Math.pow(400 / 16000, Math.min(dec, 3) / 3)),
        t,
        0.1,
      );
    }
    if (!this._tideStopped) {
      safeTarget(this.hiss.gain, 0.045 * smooth(0.8, 2.8, dec), t, 0.2);
    }
    if (!this._droneShimmerStopped) {
      const d = this.droneLevel ?? 0;
      safeTarget(this.drone.gain, d * (1 - smooth(0.6, 2.2, dec)), t, 0.2);
      safeTarget(
        this.shimmer.gain,
        0.46 * smooth(0.8, 2.4, dec) * (1 - 0.6 * smooth(3.0, 4.0, dec)),
        t,
        0.3,
      );
    }
  }

  tideIn(seconds = 2.5, level = 0.5) {
    if (!this.on || this._tideStopped) return;
    this.tideOn = true;
    this.ramp(this.tideLevel.gain, level, seconds);
    if (!this._breezeStopped) this.ramp(this.breathOut.gain, 0, seconds);
  }

  // Delicate glass harmonics of the walled rods (shot 6), capped cleanly <= 3136 Hz.
  rodsIn(n = 6) {
    if (!this.on || this.rodVoices.length) return;
    const c = this.ctx;
    const fs = [1174.66, 1318.5, 1567.98, 1760, 2349.3, 2637].slice(0, n);
    for (let i = 0; i < fs.length; i++) {
      const f = fs[i];
      if (f > (c.sampleRate || 44100) * 0.43) continue;
      const o = c.createOscillator();
      if (this._waves.glassWave && typeof o.setPeriodicWave === 'function') o.setPeriodicWave(this._waves.glassWave);
      o.frequency.value = f;
      const trem = c.createGain();
      trem.gain.value = 0.011;
      const v = c.createOscillator();
      v.frequency.value = 0.45 + Math.random() * 0.65;
      const vg = c.createGain();
      vg.gain.value = 0.0035;
      v.connect(vg).connect(trem.gain);
      const g = c.createGain();
      g.gain.value = 0;
      const pan = makePanner(c, (i % 2 === 0 ? -1 : 1) * (0.18 + i * 0.1));
      if (pan) {
        o.connect(trem).connect(g).connect(pan);
        pan.connect(this.master);
        pan.connect(this.verb);
      } else {
        o.connect(trem).connect(g).connect(this.master);
        g.connect(this.verb);
      }
      o.start();
      v.start();
      safeTarget(g.gain, 1, this.now, 0.8);
      this.rodVoices.push({ o, g, v, trem, vg, pan });
    }
  }

  rodOut(i, seconds = 1.2) {
    if (!this.on) return;
    const r = this.rodVoices[i];
    if (!r || r.out) return;
    r.out = true;
    safeTarget(r.g.gain, 0, this.now, seconds / 3);
  }

  // The rod at the front's edge loses its wall: its harmonic breaks into a warm, bowed detuned wobble.
  heroWobble() {
    if (!this.on) return;
    const c = this.ctx;
    this.rodOut(0, 0.6);
    const g = c.createGain();
    g.gain.value = 0;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = clampFreq(c, 1250);
    this.wobbleOscs = [];
    this._wobbleNodes = [g, lp];
    for (const [f, pan] of [
      [440, -0.22],
      [441.8, 0.22],
    ]) {
      const o = c.createOscillator();
      if (this._waves.bowedWave && typeof o.setPeriodicWave === 'function') o.setPeriodicWave(this._waves.bowedWave);
      else o.type = 'triangle';
      o.frequency.value = clampFreq(c, f);
      const v = c.createOscillator();
      v.frequency.value = 4.3;
      const vg = c.createGain();
      vg.gain.value = 3.2;
      v.connect(vg).connect(o.frequency);
      const p = makePanner(c, pan);
      if (p) {
        o.connect(p).connect(lp);
        this._wobbleNodes.push(p);
      } else {
        o.connect(lp);
      }
      o.start();
      v.start();
      this.wobbleOscs.push(o, v);
      this._wobbleNodes.push(o, v, vg);
    }
    lp.connect(g).connect(this.master);
    const wVerb = c.createGain();
    wVerb.gain.value = 0.72;
    g.connect(wVerb).connect(this.verb);
    this._wobbleNodes.push(wVerb);
    safeTarget(g.gain, 0.024, this.now, 0.45);
    this.wobble = g;
  }

  // The handoff: unified open G3-D4-A4-E5 chord resolving directly into GameAudio's A tonal bed.
  chord() {
    if (!this.on) return;
    const voices = [
      [196.0, -0.28, 0.036],   // G3 (motif's G anchor)
      [293.66, 0.24, 0.030],   // D4
      [440.0, -0.14, 0.028],   // A4 (motif's A center)
      [659.25, 0.28, 0.020],   // E5 (luminous open fifth)
    ];
    for (let i = 0; i < voices.length; i++) {
      const [freq, pan, level] = voices[i];
      playCelloSwell(this.ctx, this.master, this.verb, {
        freq,
        delay: i * 0.12,
        dur: 8.5,
        attack: 1.4,
        level,
        pan,
        brightness: 0.46,
        vibratoDepth: 4.0,
        wet: 0.85,
        waves: this._waves,
      });
    }
    this.quiet();
  }

  _scheduleCleanup(sources, nodes, stopAt, disconnectAfterSec) {
    for (let i = 0; i < sources.length; i++) {
      try {
        sources[i]?.stop(stopAt);
      } catch {
        /* already stopped */
      }
    }
    const ms = Math.max(50, Math.round(disconnectAfterSec * 1000));
    const id = setTimeout(() => {
      const idx = this._cleanupTimers.indexOf(id);
      if (idx >= 0) this._cleanupTimers.splice(idx, 1);
      disconnectNodes(nodes);
      sources.length = 0;
      nodes.length = 0;
    }, ms);
    this._cleanupTimers.push(id);
  }

  _stopGroupNow(sources, nodes) {
    for (let i = 0; i < sources.length; i++) {
      try {
        sources[i]?.stop();
      } catch {
        /* already stopped */
      }
    }
    disconnectNodes(nodes);
    sources.length = 0;
    nodes.length = 0;
  }

  quiet(seconds = 4) {
    if (!this.on) return;
    const at = this.now;
    const end = at + seconds * 1.6 + 2;
    const rodNodes = [];
    for (const r of this.rodVoices) {
      safeTarget(r.g.gain, 0, at, seconds / 4);
      r.out = true;
      if (!r.stopped) {
        r.stopped = true;
        try { r.o.stop(end); } catch { /* stopped */ }
        try { r.v.stop(end); } catch { /* stopped */ }
        rodNodes.push(r.o, r.v, r.trem, r.vg, r.g);
        if (r.pan) rodNodes.push(r.pan);
      }
    }
    if (rodNodes.length) this._scheduleCleanup([], rodNodes, end, seconds * 1.6 + 2.2);
    if (this.wobble) {
      safeTarget(this.wobble.gain, 0, at + Math.min(2, seconds / 2), seconds / 4);
      const wobbleOscs = this.wobbleOscs ?? [];
      const wobbleNodes = this._wobbleNodes ?? [];
      this.wobbleOscs = [];
      this._wobbleNodes = [];
      this._scheduleCleanup(wobbleOscs, wobbleNodes, end + 2, seconds * 1.6 + 4.2);
    }
    if (!this._droneShimmerStopped) {
      this._droneShimmerStopped = true;
      this.ramp(this.shimmer.gain, 0, seconds);
      this.ramp(this.drone.gain, 0, seconds);
      const dsSources = this._droneSources.concat(this._shimmerSources);
      const dsNodes = this._droneNodes.concat(this._shimmerNodes);
      this._droneSources = [];
      this._droneNodes = [];
      this._shimmerSources = [];
      this._shimmerNodes = [];
      this._scheduleCleanup(dsSources, dsNodes, at + seconds + 0.35, seconds + 0.55);
    }
    if (!this._whisperStopped) {
      this._whisperStopped = true;
      this.ramp(this.whisper.gain, 0, 0.3);
      const wSources = this._whisperSources;
      const wNodes = this._whisperNodes;
      this._whisperSources = [];
      this._whisperNodes = [];
      this._scheduleCleanup(wSources, wNodes, at + 0.42, 0.6);
    }
    if (!this._tideStopped) {
      this.ramp(this.hiss.gain, 0.016, seconds);
    }
  }

  // Soft glassy harmonic ripple marking the interface appearing (replaces harsh high sines).
  ripple() {
    if (!this.on) return;
    const freqs = [880, 1174.66, 1318.5, 1760, 2349.3];
    for (let i = 0; i < freqs.length; i++) {
      playModalGlass(this.ctx, this.master, this.verb, {
        freq: freqs[i],
        delay: i * 0.068,
        dur: 0.45,
        level: 0.022 * (1 - i * 0.14),
        pan: -0.35 + i * 0.18,
        brightness: 0.48,
        attack: 0.01,
        wet: 0.78,
        waves: this._waves,
      });
    }
  }

  setBreathing(state) {
    this.breathState = state;
    if (this.on) this.nextBreath = Math.min(this.nextBreath, this.now + 0.4);
  }

  tick() {
    if (!this.on || this.settled) return;
    const t = this.now;
    if (t >= this.nextBreath && !this.tideOn) {
      const s = this.breathState;
      if (s === 'unsteady') {
        const din = 1.0 + Math.random() * 0.5;
        this.breath('in', 0, { dur: din, level: 0.1, shaky: 1 });
        this.breath('out', din + 0.1, { dur: 1.3, level: 0.07 });
        this.nextBreath = t + din + 1.6 + Math.random() * 0.9;
      } else if (s === 'steady') {
        this.breath('in', 0, { dur: 1.7, level: 0.05 });
        this.breath('out', 1.85, { dur: 2.4, level: 0.045 });
        this.nextBreath = t + 4.6;
      } else this.nextBreath = t + 0.5;
    }
    if (this.nextBird && t >= this.nextBird) {
      const blackbird = Math.random() < 0.45;
      this.bird(0, {
        kind: blackbird ? 'blackbird' : 'small',
        level: blackbird ? 0.035 : 0.02,
        pan: Math.random() * 1.6 - 0.8,
      });
      this.nextBird = t + ((2.5 + Math.random() * 4.5) * Math.min(this.stretch, 3)) / this.birdRate;
    }
  }

  settle(seconds = 3) {
    if (!this.on) return;
    this.quiet(seconds);
    this.settled = true;
    if (!this._breezeStopped) {
      this._breezeStopped = true;
      this.ramp(this.bed.gain, 0, seconds);
      this.ramp(this.breathOut.gain, 0, Math.min(2, seconds));
      const bSources = this._breezeSources;
      const bNodes = this._breezeNodes.concat(this._breathNodes);
      this._breezeSources = [];
      this._breezeNodes = [];
      this._breathNodes = [];
      this._scheduleCleanup(bSources, bNodes, this.now + seconds + 0.35, seconds + 0.55);
    }
    if (!this._tideStopped) {
      this.ramp(this.tideLevel.gain, 0.32, seconds);
    }
    this.nextBird = 0;
    this.tideOn = true;
  }

  releaseAmbience(seconds = 1.5) {
    if (!this.on) return;
    if (!this.settled) this.settle(seconds);
    if (this._tideStopped) return;
    this._tideStopped = true;
    const at = this.now;
    this.ramp(this.tideLevel.gain, 0, seconds);
    this.ramp(this.hiss.gain, 0, seconds);
    const tSources = this._tideSources;
    const tNodes = this._tideNodes;
    this._tideSources = [];
    this._tideNodes = [];
    this._scheduleCleanup(tSources, tNodes, at + seconds + 0.3, seconds + 0.5);
    // Defer reverb node disconnection past the full G3-D4-A4-E5 handoff chord + 2.5 s IR tail
    // so the closing harmonic bloom never clips (keeping this._verbNodes intact until the timer
    // fires guarantees early dispose() still disconnects every node cleanly).
    if (this._verbNodes.length) {
      const verbHold = Math.max(5.5, seconds + 3.8);
      this._scheduleCleanup([], this._verbNodes, at + verbHold, verbHold);
    }
  }

  retire(seconds = 1.2) {
    if (!this.on) return;
    const t = this.now;
    safeTarget(this.master.gain, 0, t, Math.max(0.05, seconds / 3.5));
    this.settled = true;
    this.tideOn = true;
    this.nextBird = 0;
    const id = setTimeout(() => this.dispose(), (seconds + 0.35) * 1000);
    this._cleanupTimers.push(id);
  }

  dispose({ closeContext } = {}) {
    for (let i = 0; i < this._cleanupTimers.length; i++) clearTimeout(this._cleanupTimers[i]);
    this._cleanupTimers.length = 0;

    for (const r of this.rodVoices) {
      const rn = [r.o, r.v, r.trem, r.vg, r.g];
      if (r.pan) rn.push(r.pan);
      this._stopGroupNow([r.o, r.v], rn);
    }
    this.rodVoices.length = 0;
    this._stopGroupNow(this.wobbleOscs ?? [], this._wobbleNodes ?? []);
    this.wobbleOscs = [];
    this._wobbleNodes = [];
    this._stopGroupNow(this._breezeSources, this._breezeNodes);
    this._stopGroupNow([], this._breathNodes);
    this._stopGroupNow(this._whisperSources, this._whisperNodes);
    this._stopGroupNow(this._droneSources, this._droneNodes);
    this._stopGroupNow(this._shimmerSources, this._shimmerNodes);
    this._stopGroupNow(this._tideSources, this._tideNodes);
    this._stopGroupNow([], this._verbNodes);
    this._stopGroupNow([], this._coreNodes);

    this._whisperStopped = true;
    this._droneShimmerStopped = true;
    this._breezeStopped = true;
    this._tideStopped = true;

    const shouldClose = closeContext ?? !this._contextShared;
    if (shouldClose) {
      try {
        this.ctx?.close();
      } catch {
        /* already closed */
      }
    }
    this.ctx = null;
  }
}
