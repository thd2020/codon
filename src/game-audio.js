// Persistent procedural WebAudio soundscape for live Codon gameplay: zero assets, near-zero CPU.
//
// Lazily boots on the first user pointer or keyboard gesture (so ?nointro and returning visits get
// sound immediately without requiring IntroAudio), or reuses IntroAudio.getSharedContext() if the
// opening already unlocked an AudioContext.
//
// Continuous graph stays minimal:
//   - 1 looping Brownian water buffer -> 1 low-pass filter -> tide gain (warmth deepens at night)
//   - 2 soft oscillators -> 1 low-pass filter -> flagellar hum gain (linked to swim speed & burst)
// Every event SFX spawns short-lived WebAudio nodes that auto-stop and disconnect on completion,
// guarded by per-cue rate limiting so rapid collisions or scan ticks never clip.

const MUTE_KEY = 'codon.muted';
const MASTER_LEVEL = 0.82;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class GameAudio {
  constructor({ context = null, introAudio = null, storageKey = MUTE_KEY, bindKey = true, enabled = true } = {}) {
    this.storageKey = storageKey;
    this.ctx = null;
    this._ownsContext = false;
    this._built = false;
    this._disposed = false;
    this._introAudio = introAudio;

    this.muted = this._readMuted();
    this.enabled = enabled; // set false during intro, while typing, or to suspend unlock & KeyM
    this.night = 0; // 0 = day .. 1 = night
    this._tidePhase = 0;
    this._scanTickTimer = 0;
    this._smoothSpeed = 0;
    this._smoothBurst = 0;
    this._lastCue = new Map();
    this._muteListeners = new Set();

    // Continuous graph handles (created lazily in _build)
    this.comp = null;
    this.master = null;
    this.ambSrc = null;
    this.ambFilter = null;
    this.ambGain = null;
    this.humOsc1 = null;
    this.humOsc2 = null;
    this.humFilter = null;
    this.humGain = null;
    this._noiseBuf = null;
    this._waterBuf = null;

    if (context && context.state !== 'closed') {
      this.attachContext(context, introAudio);
    }

    this._onGesture = this._handleGesture.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._bindKey = bindKey;
    if (typeof addEventListener === 'function') {
      addEventListener('pointerdown', this._onGesture, { passive: true });
      addEventListener('keydown', this._onKeyDown);
    }
  }

  get on() {
    return !!this.ctx && this.ctx.state !== 'closed' && this._built && !this._disposed;
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  _readMuted() {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(this.storageKey) === '1';
    } catch {
      return false;
    }
  }

  _writeMuted(val) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(this.storageKey, val ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  }

  _handleGesture() {
    if (this._disposed || !this.enabled) return;
    this.resume();
  }

  _handleKeyDown(e) {
    if (this._disposed || !this.enabled) return;
    const tag = e.target?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable;
    if (!typing && e.code !== 'Escape') this.resume();
    if (this._bindKey && !typing && e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      this.toggleMute();
    }
  }

  // Reuse an already-unlocked AudioContext (e.g. from IntroAudio.getSharedContext()).
  // Crossfades out IntroAudio's own tide so the underwater ambience never doubles up.
  attachContext(ctx, introAudio = this._introAudio) {
    if (this._disposed || !ctx || ctx.state === 'closed') return false;
    if (introAudio) this._introAudio = introAudio;
    if (this.ctx === ctx && this._built) {
      this._introAudio?.releaseAmbience?.(1.5);
      return true;
    }
    if (this.ctx && this.ctx !== ctx) {
      const prevCtx = this.ctx;
      const ownedPrev = this._ownsContext;
      this._teardownGraph();
      if (ownedPrev && prevCtx.state !== 'closed') {
        try {
          prevCtx.close?.()?.catch?.(() => {});
        } catch {
          /* already closed */
        }
      }
    }
    this.ctx = ctx;
    this._ownsContext = false;
    this._build();
    this._introAudio?.releaseAmbience?.(1.5);
    return true;
  }

  // Lazily create/resume the AudioContext inside a user gesture (or adopt IntroAudio's context).
  resume() {
    if (this._disposed) return;
    if (!this.ctx) {
      const shared = this._introAudio?.getSharedContext?.();
      if (shared && shared.state !== 'closed') {
        this.attachContext(shared, this._introAudio);
      } else {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return;
        try {
          this.ctx = new AC();
          this._ownsContext = true;
        } catch {
          return;
        }
        this._build();
      }
    }
    if (this.ctx?.state === 'suspended') {
      try {
        this.ctx.resume?.();
      } catch {
        /* ignore gesture error */
      }
    }
  }

  // ----------------------------------------------------------------------------- audio graph
  _build() {
    if (this._built || !this.ctx || this.ctx.state === 'closed') return;
    const c = this.ctx;

    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 3;
    comp.attack.value = 0.005;
    comp.release.value = 0.15;
    comp.connect(c.destination);
    this.comp = comp;

    const master = c.createGain();
    master.gain.value = this.muted ? 0 : MASTER_LEVEL;
    master.connect(comp);
    this.master = master;

    this._noiseBuf = this._makeWhiteNoise(1.5);
    this._waterBuf = this._makeBrownWater(4.0);

    // 1. Gentle Underwater Ambience: 1 looping Brownian water buffer + 1 warm low-pass filter.
    const ambSrc = c.createBufferSource();
    ambSrc.buffer = this._waterBuf;
    ambSrc.loop = true;
    const ambFilter = c.createBiquadFilter();
    ambFilter.type = 'lowpass';
    ambFilter.frequency.value = this._ambCutoff();
    ambFilter.Q.value = 0.65 + this.night * 0.2;
    const ambGain = c.createGain();
    ambGain.gain.value = 0.0001; // softly swells in on update()
    ambSrc.connect(ambFilter).connect(ambGain).connect(master);
    ambSrc.start();
    this.ambSrc = ambSrc;
    this.ambFilter = ambFilter;
    this.ambGain = ambGain;

    // 2. Velocity-Linked Flagellar Hum: silky low harmonic pair modulated smoothly by swim speed.
    const humFilter = c.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 240;
    humFilter.Q.value = 1.1;
    const humGain = c.createGain();
    humGain.gain.value = 0;

    const humOsc1 = c.createOscillator();
    humOsc1.type = 'sine';
    humOsc1.frequency.value = 74;

    const humOsc2 = c.createOscillator();
    humOsc2.type = 'triangle';
    humOsc2.frequency.value = 149.5;
    const humSubGain = c.createGain();
    humSubGain.gain.value = 0.22;

    humOsc1.connect(humFilter);
    humOsc2.connect(humSubGain).connect(humFilter);
    humFilter.connect(humGain).connect(master);
    humOsc1.start();
    humOsc2.start();

    this.humOsc1 = humOsc1;
    this.humOsc2 = humOsc2;
    this._humSubGain = humSubGain;
    this.humFilter = humFilter;
    this.humGain = humGain;

    this._built = true;
  }

  _ambCutoff() {
    // Day: ~350 Hz airy sunlit water; Night: ~190 Hz deeper hushed warmth.
    return 350 - this.night * 160;
  }

  _makeWhiteNoise(seconds) {
    const c = this.ctx;
    const n = Math.max(1, Math.floor(c.sampleRate * seconds));
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Seamless crossfaded Brownian-pink water noise buffer so looping never clicks.
  _makeBrownWater(seconds) {
    const c = this.ctx;
    const n = Math.max(1, Math.floor(c.sampleRate * seconds));
    const fade = Math.min(Math.floor(c.sampleRate * 0.25), Math.floor(n / 4));
    const raw = new Float32Array(n + fade);
    let last = 0;
    let maxAbs = 1e-4;
    for (let i = 0; i < raw.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.032 * white) / 1.032;
      const sample = last * 3.1 + white * 0.035;
      raw[i] = sample;
      const a = Math.abs(sample);
      if (a > maxAbs) maxAbs = a;
    }
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    const inv = 0.85 / maxAbs;
    for (let i = 0; i < n; i++) d[i] = raw[i] * inv;
    // Equal-power crossfade the tail into the head for a clickless loop seam.
    for (let i = 0; i < fade; i++) {
      const u = i / fade;
      const wHead = Math.sin(u * Math.PI * 0.5);
      const wTail = Math.cos(u * Math.PI * 0.5);
      d[i] = d[i] * wHead + raw[n + i] * inv * wTail;
    }
    return buf;
  }

  // ----------------------------------------------------------------------------- controls & state
  setNight(night01) {
    this.night = clamp(Number(night01) || 0, 0, 1);
    if (!this.on) return;
    const t = this.now;
    this.ambFilter.frequency.setTargetAtTime(this._ambCutoff(), t, 0.35);
    this.ambFilter.Q.setTargetAtTime(0.65 + this.night * 0.22, t, 0.35);
  }

  setMuted(muted) {
    const next = !!muted;
    if (this.muted === next && this._built) return this.muted;
    this.muted = next;
    this._writeMuted(next);
    if (this.on) {
      const t = this.now;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(next ? 0 : MASTER_LEVEL, t, 0.03);
    }
    for (const fn of this._muteListeners) {
      try { fn(this.muted); } catch { /* listener error */ }
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  onMuteChange(fn) {
    if (typeof fn === 'function') this._muteListeners.add(fn);
    return () => this._muteListeners.delete(fn);
  }

  // Per-frame modulation of water tide, night filter warmth, flagellar hum, and optical scan tick.
  update(dt, { speed = 0, bursting = false, night = null, scanning = false, scanProgress = 0 } = {}) {
    if (night !== null && night !== undefined) {
      this.night = clamp(night, 0, 1);
    }
    if (!this.on || this.ctx.state !== 'running') return;
    const step = clamp(dt || 0, 0, 0.1);
    const t = this.now;

    // Gentle 8-second underwater swell (zero extra oscillators).
    this._tidePhase = (this._tidePhase + step * (Math.PI * 2 / 8.0)) % (Math.PI * 2);
    const swell = 0.5 + 0.5 * Math.sin(this._tidePhase);
    const nightLevel = 1 - this.night * 0.22;
    const ambTarget = (0.055 + 0.055 * swell) * nightLevel;
    this.ambGain.gain.setTargetAtTime(ambTarget, t, 0.18);
    this.ambFilter.frequency.setTargetAtTime(this._ambCutoff() * (0.88 + 0.24 * swell), t, 0.25);
    this.ambFilter.Q.setTargetAtTime(0.65 + this.night * 0.22, t, 0.35);

    // Velocity-linked flagellar hum: silent at rest, silky harmonic resonance on run & burst.
    const speedNorm = clamp(speed / 10.5, 0, 1.35);
    const burstTarget = bursting ? 1 : 0;
    const k = 1 - Math.exp(-step / 0.12);
    this._smoothSpeed += (speedNorm - this._smoothSpeed) * k;
    this._smoothBurst += (burstTarget - this._smoothBurst) * k;

    const active = clamp(this._smoothSpeed, 0, 1.35);
    const baseFreq = 68 + active * 52 + this._smoothBurst * 26;
    const humVol = active < 0.025 ? 0 : Math.min(0.068, active * 0.042 + this._smoothBurst * 0.022);
    const humCut = 185 + active * 210 + this._smoothBurst * 160;
    this.humOsc1.frequency.setTargetAtTime(baseFreq, t, 0.06);
    this.humOsc2.frequency.setTargetAtTime(baseFreq * 2.012, t, 0.06);
    this.humFilter.frequency.setTargetAtTime(humCut, t, 0.08);
    this.humGain.gain.setTargetAtTime(humVol, t, 0.08);

    // Optional subtle periodic scan focus ticks when scanning is active.
    if (scanning && scanProgress > 0 && scanProgress < 0.99) {
      this._scanTickTimer -= step;
      if (this._scanTickTimer <= 0) {
        this._scanTickTimer = 0.18 - clamp(scanProgress, 0, 1) * 0.06;
        this.playScanTick(scanProgress);
      }
    } else {
      this._scanTickTimer = 0;
    }
  }

  // ----------------------------------------------------------------------------- one-shot helpers
  _ready(key, minGapSec = 0.08) {
    if (!this.on || this.muted || this.ctx.state !== 'running') return false;
    const t = this.now;
    const prev = this._lastCue.get(key) ?? -10;
    if (t - prev < minGapSec) return false;
    this._lastCue.set(key, t);
    return true;
  }

  _disconnectOnEnd(src, nodes) {
    src.onended = () => {
      for (let i = 0; i < nodes.length; i++) {
        try { nodes[i].disconnect(); } catch { /* already disconnected */ }
      }
    };
  }

  _noiseBurst(at, dur, { type = 'bandpass', freqStart = 1200, freqEnd = null, q = 1.4, peak = 0.1, attack = 0.01 } = {}) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this._noiseBuf;
    const offset = Math.random() * Math.max(0.05, this._noiseBuf.duration - dur - 0.08);

    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(20, freqStart), at);
    if (freqEnd !== null && freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), at + dur);
    }

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(peak, at + Math.min(attack, dur * 0.45));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);

    src.connect(filter).connect(gain).connect(this.master);
    this._disconnectOnEnd(src, [src, filter, gain]);
    src.start(at, offset, dur + 0.04);
  }

  _tone(at, dur, { type = 'sine', freqStart = 440, freqEnd = null, peak = 0.08, attack = 0.008, filterFreq = null } = {}) {
    const c = this.ctx;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), at);
    if (freqEnd !== null && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), at + dur);
    }

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(peak, at + Math.min(attack, dur * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);

    const nodes = [osc, gain];
    if (filterFreq) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterFreq;
      osc.connect(f).connect(gain).connect(this.master);
      nodes.push(f);
    } else {
      osc.connect(gain).connect(this.master);
    }
    this._disconnectOnEnd(osc, nodes);
    osc.start(at);
    osc.stop(at + dur + 0.04);
  }

  // ----------------------------------------------------------------------------- event SFX
  // Crisp wet bubble pop; adds a glassy harmonic chime on a timed Clean Seal.
  playEngulfSeal(clean = false) {
    if (!this._ready('engulf', 0.14)) return;
    const at = this.now;
    this._tone(at, 0.095, {
      type: 'sine',
      freqStart: clean ? 220 : 185,
      freqEnd: clean ? 640 : 480,
      peak: 0.12,
      attack: 0.006,
    });
    this._noiseBurst(at, 0.065, {
      type: 'bandpass',
      freqStart: 850,
      freqEnd: 1950,
      q: 2.6,
      peak: 0.055,
      attack: 0.008,
    });
    if (clean) {
      this._tone(at + 0.035, 0.52, { type: 'sine', freqStart: 880, peak: 0.055, attack: 0.01 });
      this._tone(at + 0.065, 0.48, { type: 'sine', freqStart: 1318.5, peak: 0.035, attack: 0.012 });
    }
  }

  // Visceral low membrane thud + subtle proton-leak hiss.
  playHit(strength = 0.65) {
    if (!this._ready('hit', 0.11)) return;
    const s = clamp(Number(strength) || 0.65, 0.2, 1.4);
    const at = this.now;
    this._tone(at, 0.17, {
      type: 'triangle',
      freqStart: 140 + s * 22,
      freqEnd: 40,
      peak: 0.16 * Math.min(s, 1.15),
      attack: 0.005,
      filterFreq: 420,
    });
    this._tone(at, 0.13, {
      type: 'sine',
      freqStart: 92,
      freqEnd: 34,
      peak: 0.14 * Math.min(s, 1.15),
      attack: 0.004,
    });
    this._noiseBurst(at + 0.015, 0.22, {
      type: 'bandpass',
      freqStart: 2700,
      freqEnd: 1200,
      q: 1.8,
      peak: 0.055 * Math.min(s, 1.1),
      attack: 0.012,
    });
  }

  // Shimmering watery burst pop when a cell lyses.
  playLysis() {
    if (!this._ready('lysis', 0.16)) return;
    const at = this.now;
    this._tone(at, 0.16, { type: 'sine', freqStart: 270, freqEnd: 88, peak: 0.11, attack: 0.005 });
    this._tone(at + 0.01, 0.11, { type: 'sine', freqStart: 360, freqEnd: 780, peak: 0.065, attack: 0.006 });
    this._noiseBurst(at, 0.2, {
      type: 'bandpass',
      freqStart: 1900,
      freqEnd: 720,
      q: 1.5,
      peak: 0.075,
      attack: 0.008,
    });
    const drops = [1480, 1975.5, 2489, 2960];
    for (let i = 0; i < drops.length; i++) {
      this._tone(at + 0.025 + i * 0.042, 0.11, {
        type: 'sine',
        freqStart: drops[i],
        freqEnd: drops[i] * 1.12,
        peak: 0.026 * (1 - i * 0.16),
        attack: 0.004,
      });
    }
  }

  // Distinct subtle sound per weapon/secretion kind.
  playWeapon(kind = 'hydrolase') {
    if (!this._ready('weapon', 0.09)) return;
    const k = String(kind || '').toLowerCase();
    const at = this.now;

    if (k.includes('t6ss') || k.includes('spear')) {
      // Contractile T6SS spear snap: crisp spring click + fast downward impulse.
      this._noiseBurst(at, 0.032, { type: 'bandpass', freqStart: 3600, freqEnd: 1800, q: 3.2, peak: 0.11, attack: 0.003 });
      this._tone(at, 0.075, { type: 'triangle', freqStart: 640, freqEnd: 155, peak: 0.11, attack: 0.003 });
      return;
    }
    if (k.includes('colicin') || k.includes('hydrolase') || k.includes('cloud')) {
      // Diffuse enzymatic / colicin cloud whoosh.
      this._noiseBurst(at, 0.3, { type: 'bandpass', freqStart: 1200, freqEnd: 380, q: 1.4, peak: 0.08, attack: 0.035 });
      this._tone(at, 0.24, { type: 'sine', freqStart: 250, freqEnd: 165, peak: 0.045, attack: 0.03 });
      return;
    }
    if (k.includes('contact')) {
      // Tethered contact hydrolase bite: tight wet snap + short fizz.
      this._tone(at, 0.09, { type: 'triangle', freqStart: 420, freqEnd: 190, peak: 0.085, attack: 0.004 });
      this._noiseBurst(at, 0.14, { type: 'bandpass', freqStart: 1800, freqEnd: 820, q: 2.0, peak: 0.06, attack: 0.008 });
      return;
    }
    if (k.includes('tailocin') || k.includes('dart')) {
      // Headless phage tailocin dart zip.
      this._tone(at, 0.095, { type: 'sine', freqStart: 1680, freqEnd: 460, peak: 0.075, attack: 0.004 });
      this._noiseBurst(at, 0.055, { type: 'highpass', freqStart: 2800, freqEnd: 1400, q: 1.0, peak: 0.05, attack: 0.004 });
      return;
    }
    if (k.includes('decoy') || k.includes('vesicle')) {
      // Double outer-membrane decoy vesicle blip.
      this._tone(at, 0.07, { type: 'sine', freqStart: 480, freqEnd: 790, peak: 0.065, attack: 0.005 });
      this._tone(at + 0.06, 0.075, { type: 'sine', freqStart: 620, freqEnd: 960, peak: 0.05, attack: 0.005 });
      return;
    }
    if (k.includes('harpoon') || k.includes('pili') || k.includes('grapple')) {
      // Taut elastic pilus / harpoon zip.
      this._tone(at, 0.14, { type: 'triangle', freqStart: 320, freqEnd: 1180, peak: 0.07, attack: 0.008, filterFreq: 2200 });
      this._noiseBurst(at, 0.12, { type: 'bandpass', freqStart: 1500, freqEnd: 3200, q: 2.4, peak: 0.045, attack: 0.01 });
      return;
    }
    if (k.includes('ros') || k.includes('oxidative')) {
      // Shimmering oxidative burst crackle.
      this._noiseBurst(at, 0.22, { type: 'bandpass', freqStart: 3200, freqEnd: 900, q: 1.6, peak: 0.09, attack: 0.01 });
      this._tone(at, 0.18, { type: 'sine', freqStart: 1320, freqEnd: 660, peak: 0.05, attack: 0.008 });
      return;
    }
    // Baseline soft membrane pulse.
    this._tone(at, 0.12, { type: 'sine', freqStart: 210, freqEnd: 330, peak: 0.065, attack: 0.01 });
    this._noiseBurst(at, 0.1, { type: 'bandpass', freqStart: 900, freqEnd: 500, q: 1.2, peak: 0.04, attack: 0.015 });
  }

  // Crystalline glassy microscopy focus tick rising with scan lock progress (0..1).
  playScanTick(progress = 0) {
    if (!this._ready('scanTick', 0.095)) return;
    const p = clamp(Number(progress) || 0, 0, 1);
    const at = this.now;
    const freq = 960 + p * 820;
    this._tone(at, 0.06, { type: 'sine', freqStart: freq, freqEnd: freq * 1.03, peak: 0.036, attack: 0.004 });
    this._tone(at, 0.035, { type: 'sine', freqStart: freq * 2.756, peak: 0.01, attack: 0.003 });
  }

  // Warm harmonic discovery chord (richer resolved bloom when fully sequenced).
  playDiscover(isSequenced = false) {
    if (!this._ready('discover', 0.24)) return;
    const at = this.now;
    const notes = isSequenced
      ? [220, 440, 554.37, 659.25, 880, 1108.73]
      : [440, 554.37, 659.25, 987.77];
    for (let i = 0; i < notes.length; i++) {
      const delay = i * 0.055;
      const dur = isSequenced ? 0.95 : 0.72;
      const peak = (isSequenced ? 0.046 : 0.042) * (1 - i * 0.08);
      this._tone(at + delay, dur, {
        type: i === 0 && isSequenced ? 'triangle' : 'sine',
        freqStart: notes[i],
        peak: Math.max(0.018, peak),
        attack: 0.016,
        filterFreq: 2800,
      });
    }
  }

  // Rising DNA-zip -> ribosome-click -> resonant synth chord.
  playEvolve() {
    if (!this._ready('evolve', 0.28)) return;
    const at = this.now;
    // 1. Rising DNA base-pair zip
    const zip = [659.25, 783.99, 987.77, 1318.5];
    for (let i = 0; i < zip.length; i++) {
      this._tone(at + i * 0.038, 0.055, { type: 'sine', freqStart: zip[i], peak: 0.034, attack: 0.003 });
    }
    // 2. Tactile ribosome click
    this._noiseBurst(at + 0.16, 0.025, { type: 'bandpass', freqStart: 2800, freqEnd: 1900, q: 3.0, peak: 0.07, attack: 0.002 });
    this._tone(at + 0.16, 0.045, { type: 'triangle', freqStart: 1568, freqEnd: 1108.73, peak: 0.035, attack: 0.002 });
    // 3. Resonant A-major synth chord bloom
    const chord = [220, 329.63, 440, 554.37];
    for (let i = 0; i < chord.length; i++) {
      this._tone(at + 0.19, 1.05, {
        type: 'triangle',
        freqStart: chord[i],
        peak: 0.042 * (1 - i * 0.1),
        attack: 0.05,
        filterFreq: 1650,
      });
    }
  }

  // Warm dual-tone mitosis split chime (unison splitting smoothly into two sister voices).
  playDivide() {
    if (!this._ready('divide', 0.3)) return;
    const at = this.now;
    this._tone(at, 0.72, { type: 'sine', freqStart: 440, freqEnd: 554.37, peak: 0.058, attack: 0.025 });
    this._tone(at, 0.78, { type: 'sine', freqStart: 440, freqEnd: 329.63, peak: 0.058, attack: 0.025 });
    this._tone(at + 0.22, 0.09, { type: 'sine', freqStart: 240, freqEnd: 580, peak: 0.055, attack: 0.006 });
    this._tone(at + 0.25, 0.65, { type: 'sine', freqStart: 880, peak: 0.034, attack: 0.02 });
  }

  // Elastic watery morph whoosh on morphological Form shifts (Rod/Sphere/Sheet/Tendril).
  playFormShift() {
    if (!this._ready('formShift', 0.18)) return;
    const at = this.now;
    this._noiseBurst(at, 0.24, {
      type: 'bandpass',
      freqStart: 360,
      freqEnd: 1080,
      q: 2.2,
      peak: 0.06,
      attack: 0.05,
    });
    this._tone(at, 0.14, { type: 'sine', freqStart: 230, freqEnd: 390, peak: 0.055, attack: 0.015 });
    this._tone(at + 0.12, 0.15, { type: 'sine', freqStart: 390, freqEnd: 295, peak: 0.045, attack: 0.012 });
  }

  // Soft rising threat shimmer tone when a predator or phage telegraphs a strike.
  playTelegraph() {
    if (!this._ready('telegraph', 0.45)) return;
    const at = this.now;
    this._tone(at, 0.42, { type: 'sine', freqStart: 510, freqEnd: 765, peak: 0.038, attack: 0.08 });
    this._tone(at, 0.42, { type: 'sine', freqStart: 518, freqEnd: 778, peak: 0.032, attack: 0.08 });
  }

  // ----------------------------------------------------------------------------- cleanup
  _teardownGraph() {
    for (const s of [this.ambSrc, this.humOsc1, this.humOsc2]) {
      try { s?.stop(); } catch { /* already stopped */ }
    }
    for (const n of [this.ambSrc, this.ambFilter, this.ambGain, this.humOsc1, this.humOsc2, this._humSubGain, this.humFilter, this.humGain, this.master, this.comp]) {
      try { n?.disconnect(); } catch { /* already disconnected */ }
    }
    this.ambSrc = null;
    this.ambFilter = null;
    this.ambGain = null;
    this.humOsc1 = null;
    this.humOsc2 = null;
    this._humSubGain = null;
    this.humFilter = null;
    this.humGain = null;
    this.master = null;
    this.comp = null;
    this._built = false;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (typeof removeEventListener === 'function') {
      removeEventListener('pointerdown', this._onGesture);
      removeEventListener('keydown', this._onKeyDown);
    }
    this._teardownGraph();
    if (this._ownsContext) {
      try { this.ctx?.close?.()?.catch?.(() => {}); } catch { /* already closed */ }
    }
    this.ctx = null;
    this._muteListeners.clear();
    this._lastCue.clear();
  }
}
