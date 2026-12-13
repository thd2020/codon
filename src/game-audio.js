// Generative Arthouse-Film WebAudio Score & Musical Foley Engine for Codon.
// Pure procedural WebAudio: zero external audio assets, deterministic/clean, headless-safe.
//
// Anchored to Codon's start-codon motif (A-U-G: tonal center A, secondary reflection G):
//   - Dawn   (04:30-08:30): A Lydian dew shimmer (water-harp & modal glass, luminous #4 D#)
//   - Midday (08:30-16:30): A Mixolydian sunlit open fifths (foregrounding motif G, generous silence)
//   - Dusk   (16:30-20:30): A Dorian amber chamber cello & bowed-glass swells
//   - Night  (20:30-04:30): F# Aeolian / A dark-field sub-aquatic pads + bioluminescent stereo bells
//
// Synchronized to LivingPulse (src/pulse.js): tide swells, harmonic chord transitions, sparse
// silence-and-swell motifs, low-O2 heartbeat, and every scale-quantized gameplay Foley phrase
// share one living biological heartbeat with the visuals.

import {
  clampFreq,
  safeTime,
  safeTarget,
  scheduleEnv,
  bindAutoDisconnect,
  disconnectNodes,
  makePanner,
  createAquaticImpulse,
  createStereoWaterBuffer,
  createPinkNoiseBuffer,
  createTimbreWaves,
  playModalGlass,
  playWaterHarp,
  playCelloSwell,
  playLiquidPop,
  playFilteredNoise,
} from './audio-synth.js';

const MUTE_KEY = 'codon.muted';
const MASTER_LEVEL = 0.84;
const A3 = 220;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const semiToFreq = (semiFromA3) => A3 * Math.pow(2, semiFromA3 / 12);

// Four diurnal harmonic modes rooted in A (with seamless shared tones across transitions).
// Semitones are relative to A3 (220 Hz): 0=A3, -12=A2, -5=E3, -2=G3, 2=B3, 4=C#4, 7=E4, 10=G4, 12=A4.
const MODES = Object.freeze({
  dawn: Object.freeze({
    id: 'dawn',
    rootSemi: -12, // A2 (110 Hz)
    scale: [0, 2, 4, 6, 7, 9, 11], // A Lydian
    pentatonic: [0, 2, 4, 7, 9],
    chords: [
      [-12, -5, 2, 6],   // Amaj9(#11)
      [-12, -3, 2, 6],   // B/A
      [-15, -8, 0, 11],  // F#m9
      [-12, -5, -1, 2],  // Eadd9/A
    ],
    padCutMin: 340,
    padCutMax: 900,
    padLevel: 0.072,
    brightness: 0.62,
  }),
  midday: Object.freeze({
    id: 'midday',
    rootSemi: -12, // A2 (110 Hz)
    scale: [0, 2, 4, 5, 7, 9, 10], // A Mixolydian (motif G natural!)
    pentatonic: [0, 2, 4, 7, 10],
    chords: [
      [-12, -5, 2, 7],   // A5(add9)
      [-12, -7, -2, 2],  // Gmaj7/A (A-G motif colour)
      [-12, -7, -5, 0],  // Dsus2/A
      [-17, -10, -7, 0], // E7sus4
    ],
    padCutMin: 360,
    padCutMax: 980,
    padLevel: 0.064,
    brightness: 0.68,
  }),
  dusk: Object.freeze({
    id: 'dusk',
    rootSemi: -12, // A2 (110 Hz)
    scale: [0, 2, 3, 5, 7, 9, 10], // A Dorian (warm amber cello)
    pentatonic: [0, 2, 3, 7, 10],
    chords: [
      [-12, -5, 2, 3],   // Am9
      [-12, -7, -3, 7],  // D9/A
      [-14, -7, 0, 2],   // Gmaj9
      [-12, -5, -2, 2],  // Em9/A
    ],
    padCutMin: 290,
    padCutMax: 760,
    padLevel: 0.078,
    brightness: 0.46,
  }),
  night: Object.freeze({
    id: 'night',
    rootSemi: -15, // F#2 (92.5 Hz)
    scale: [-3, 0, 2, 4, 7, 9], // F# Aeolian / A dark-field pentatonic
    pentatonic: [-3, 0, 2, 4, 7],
    chords: [
      [-15, -8, 0, 2],   // F#m11
      [-15, -5, 0, 4],   // Amaj7/F#
      [-19, -12, -3, 7], // Dmaj9
      [-17, -10, -3, 0], // E6sus4
    ],
    padCutMin: 210,
    padCutMax: 520,
    padLevel: 0.076,
    brightness: 0.34,
  }),
});

const SCAN_MILESTONES = [0.14, 0.30, 0.48, 0.66, 0.84];

function modeForHour(hour, nightFallback = 0) {
  if (typeof hour === 'number' && Number.isFinite(hour)) {
    const h = ((hour % 24) + 24) % 24;
    if (h >= 4.5 && h < 8.5) return MODES.dawn;
    if (h >= 8.5 && h < 16.5) return MODES.midday;
    if (h >= 16.5 && h < 20.5) return MODES.dusk;
    return MODES.night;
  }
  return nightFallback >= 0.55 ? MODES.night : MODES.midday;
}

export class GameAudio {
  constructor({ context = null, introAudio = null, storageKey = MUTE_KEY, bindKey = true, enabled = true } = {}) {
    this.storageKey = storageKey;
    this.ctx = null;
    this._ownsContext = false;
    this._built = false;
    this._disposed = false;
    this._introAudio = introAudio;
    this._handoffPending = false;

    this.muted = this._readMuted();
    this.enabled = enabled; // false during intro or when explicitly suspended
    this.night = 0; // 0 = day .. 1 = night
    this.hour = 10.0;
    this._mode = MODES.midday;
    this._chordIdx = 0;

    // Continuous state smoothing
    this._tidePhase = 0;
    this._fallbackBeatAcc = 0;
    this._lastBeatIndex = -1;
    this._smoothSpeed = 0;
    this._smoothBurst = 0;
    this._wasBursting = false;
    this._modalDamped = false;
    this._inspectMode = false;
    this._scanMilestoneIdx = 0;
    this._ednaStreak = 0;
    this._lastEdnaAt = -10;
    this._lastMilestoneAt = -10;
    this._microDropTimer = 3.2;
    this._tumbleSide = 1;

    // Generative silence-and-swell phrase sequencer state
    this._phrase = {
      resting: true,
      beatsLeft: 3, // brief settling breath before first note
      notesLeft: 0,
      lastDegree: 0,
      stepGap: 1,
      panBias: -0.25,
      phraseCount: 0,
    };

    this._lastCue = new Map();
    this._muteListeners = new Set();

    // Continuous graph handles (created lazily in _build)
    this.comp = null;
    this.master = null;
    this.scoreFilter = null;
    this.scoreGain = null;
    this.verbSend = null;
    this.verbHp = null;
    this.verb = null;
    this.verbReturn = null;

    this.ambSrc = null;
    this.ambFilter = null;
    this.ambGain = null;
    this._ambVerbSend = null;

    this.padFilter = null;
    this.padFormant = null;
    this.padGain = null;
    this._padVerbSend = null;
    this._padOscs = [];
    this._padPans = [];
    this._padGains = [];
    this._padVib = null;
    this._padVibG = null;

    this._flowSrc = null;
    this._flowFilter = null;
    this._flowPanner = null;
    this._flowGain = null;
    this._flowVerbSend = null;

    this._subOsc = null;
    this._subFilter = null;
    this._subGain = null;

    this._tensionOsc1 = null;
    this._tensionOsc2 = null;
    this._tensionFilter = null;
    this._tensionGain = null;

    this._uvOsc = null;
    this._uvLfo = null;
    this._uvLfoG = null;
    this._uvFilter = null;
    this._uvGain = null;

    this._pinkBuf = null;
    this._waterBuf = null;
    this._waves = null;
    this._persistentSources = [];
    this._persistentNodes = [];

    if (context && context.state !== 'closed') {
      this.attachContext(context, introAudio);
    }

    this._onGesture = this._handleGesture.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._bindKey = bindKey;
    if (typeof addEventListener === 'function') {
      addEventListener('pointerdown', this._onGesture, { passive: true });
      addEventListener('pointerup', this._onGesture, { passive: true });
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
  // Pass `{ deferHandoff: true }` when pre-warming during the intro glide, then call
  // `activateHandoff()` at the exact moment gameplay takes over so ambience never drops out.
  attachContext(ctx, introAudio = this._introAudio, { deferHandoff = false } = {}) {
    if (this._disposed || !ctx || ctx.state === 'closed') return false;
    if (introAudio) this._introAudio = introAudio;
    if (this.ctx === ctx && this._built) {
      if (!deferHandoff) {
        this._handoffPending = false;
        this._introAudio?.releaseAmbience?.(1.8);
      } else {
        this._handoffPending = true;
      }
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
    if (deferHandoff) {
      this._handoffPending = true;
    } else {
      this._handoffPending = false;
      this._introAudio?.releaseAmbience?.(1.8);
    }
    return true;
  }

  // Crossfade seamlessly from IntroAudio's tide/chord into GameAudio's living score.
  activateHandoff(fadeSeconds = 1.8) {
    this._handoffPending = false;
    this._introAudio?.releaseAmbience?.(fadeSeconds);
    if (!this.on) return;
    const t = this.now;
    const tc = Math.max(0.25, fadeSeconds * 0.45);
    safeTarget(this.ambGain.gain, 0.085 * (1 - this.night * 0.18), t, tc);
    safeTarget(this.padGain.gain, this._mode.padLevel * 0.85, t, tc * 1.4);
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

  // ----------------------------------------------------------------------------- Audio Graph
  _build() {
    if (this._built || !this.ctx || this.ctx.state === 'closed') return;
    const c = this.ctx;
    const sources = [];
    const nodes = [];
    const track = (...ns) => {
      for (let i = 0; i < ns.length; i++) if (ns[i]) nodes.push(ns[i]);
    };

    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 3;
    comp.attack.value = 0.008;
    comp.release.value = 0.18;
    comp.connect(c.destination);
    this.comp = comp;

    const master = c.createGain();
    master.gain.value = this.muted ? 0 : MASTER_LEVEL;
    master.connect(comp);
    this.master = master;

    // Score & ambience bus (enables smooth modal lowpass muffling & blink/hit ducking)
    const scoreFilter = c.createBiquadFilter();
    scoreFilter.type = 'lowpass';
    scoreFilter.frequency.value = clampFreq(c, 14000);
    scoreFilter.Q.value = 0.55;
    const scoreGain = c.createGain();
    scoreGain.gain.value = 1.0;
    scoreFilter.connect(scoreGain).connect(master);
    this.scoreFilter = scoreFilter;
    this.scoreGain = scoreGain;

    // Shared stereo frequency-damped aquatic Convolver reverb
    const verbSend = c.createGain();
    verbSend.gain.value = 1.0;
    const verbHp = c.createBiquadFilter();
    verbHp.type = 'highpass';
    verbHp.frequency.value = clampFreq(c, 110);
    verbHp.Q.value = 0.6;
    const verb = c.createConvolver();
    const sharedIr = this._introAudio?.ctx === c && this._introAudio?.verb?.buffer ? this._introAudio.verb.buffer : null;
    verb.buffer = sharedIr || createAquaticImpulse(c, { seconds: 2.4, decay: 2.35, preDelay: 0.018 });
    const verbReturn = c.createGain();
    verbReturn.gain.value = 0.46;
    verbSend.connect(verbHp).connect(verb).connect(verbReturn).connect(master);
    this.verbSend = verbSend;
    this.reverbSend = verbSend;
    this.verbHp = verbHp;
    this.verb = verb;
    this.verbReturn = verbReturn;

    track(comp, master, scoreFilter, scoreGain, verbSend, verbHp, verb, verbReturn);

    // Pre-built procedural buffers & acoustic PeriodicWaves (reuses IntroAudio buffers when shared)
    const sharedPink = this._introAudio?.ctx === c && this._introAudio?.noiseBuf ? this._introAudio.noiseBuf : null;
    this._pinkBuf = sharedPink || createPinkNoiseBuffer(c, 2.0, 919);
    this._waterBuf = createStereoWaterBuffer(c, 3.6, 733);
    this._waves = createTimbreWaves(c);

    // 1. Stereo Hydrophone Water Bed (ambFilter preserved as public property for test invariants)
    const ambSrc = c.createBufferSource();
    ambSrc.buffer = this._waterBuf;
    ambSrc.loop = true;
    const ambFilter = c.createBiquadFilter();
    ambFilter.type = 'lowpass';
    ambFilter.frequency.value = clampFreq(c, this._ambCutoff());
    ambFilter.Q.value = 0.65 + this.night * 0.22;
    const ambGain = c.createGain();
    ambGain.gain.value = 0.0001; // softly swells in via update() or activateHandoff()
    const ambVerbSend = c.createGain();
    ambVerbSend.gain.value = 0.24;
    ambSrc.connect(ambFilter).connect(ambGain);
    ambGain.connect(scoreFilter);
    ambGain.connect(ambVerbSend).connect(verbSend);
    ambSrc.start();
    this.ambSrc = ambSrc;
    this.ambFilter = ambFilter;
    this.ambGain = ambGain;
    this._ambVerbSend = ambVerbSend;
    sources.push(ambSrc);
    track(ambSrc, ambFilter, ambGain, ambVerbSend);

    // 2. Living Diurnal Harmonic Pad (3 warm bowed-glass/cello voices + slow organic vibrato)
    const padFilter = c.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = clampFreq(c, this._mode.padCutMin);
    padFilter.Q.value = 0.7;
    const padFormant = c.createBiquadFilter();
    padFormant.type = 'peaking';
    padFormant.frequency.value = clampFreq(c, 440);
    padFormant.Q.value = 1.4;
    padFormant.gain.value = 3.2;
    const padGain = c.createGain();
    padGain.gain.value = 0.0001;
    const padVerbSend = c.createGain();
    padVerbSend.gain.value = 0.85;
    padFilter.connect(padFormant).connect(padGain);
    padGain.connect(scoreFilter);
    padGain.connect(padVerbSend).connect(verbSend);
    this.padFilter = padFilter;
    this.padFormant = padFormant;
    this.padGain = padGain;
    this._padVerbSend = padVerbSend;
    track(padFilter, padFormant, padGain, padVerbSend);

    const padVib = c.createOscillator();
    padVib.type = 'sine';
    padVib.frequency.value = 3.9;
    const padVibG = c.createGain();
    padVibG.gain.value = 3.6; // subtle +/- 3.6 cents chamber shimmer
    padVib.connect(padVibG);
    padVib.start();
    this._padVib = padVib;
    this._padVibG = padVibG;
    sources.push(padVib);
    track(padVib, padVibG);

    const initChord = this._mode.chords[0];
    const voiceWeights = [0.46, 0.34, 0.24];
    const voicePans = [-0.22, 0.24, -0.06];
    this._padOscs = [];
    this._padGains = [];
    this._padPans = [];
    for (let i = 0; i < 3; i++) {
      const osc = c.createOscillator();
      const wave = i === 0 ? this._waves.glassWave : this._waves.bowedWave;
      if (wave && typeof osc.setPeriodicWave === 'function') osc.setPeriodicWave(wave);
      else osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = clampFreq(c, semiToFreq(initChord[i]));
      if (osc.detune) {
        osc.detune.value = i === 1 ? 2.5 : i === 2 ? -2.8 : 0;
        if (i > 0) padVibG.connect(osc.detune);
      }
      const vg = c.createGain();
      vg.gain.value = voiceWeights[i];
      const pan = makePanner(c, voicePans[i]);
      if (pan) {
        osc.connect(vg).connect(pan).connect(padFilter);
        track(pan);
      } else {
        osc.connect(vg).connect(padFilter);
      }
      osc.start();
      this._padOscs.push(osc);
      this._padGains.push(vg);
      this._padPans.push(pan);
      sources.push(osc);
      track(osc, vg);
    }

    // 3. Viscous Locomotion Flow (soft liquid displacement swoosh + root-tuned sub-harmonic)
    const flowSrc = c.createBufferSource();
    flowSrc.buffer = this._pinkBuf;
    flowSrc.loop = true;
    const flowFilter = c.createBiquadFilter();
    flowFilter.type = 'bandpass';
    flowFilter.frequency.value = clampFreq(c, 180);
    flowFilter.Q.value = 0.9;
    const flowPanner = makePanner(c, 0);
    const flowGain = c.createGain();
    flowGain.gain.value = 0;
    const flowVerbSend = c.createGain();
    flowVerbSend.gain.value = 0.28;
    flowSrc.connect(flowFilter).connect(flowGain);
    if (flowPanner) {
      flowGain.connect(flowPanner);
      flowPanner.connect(scoreFilter);
      flowPanner.connect(flowVerbSend).connect(verbSend);
      track(flowPanner);
    } else {
      flowGain.connect(scoreFilter);
      flowGain.connect(flowVerbSend).connect(verbSend);
    }
    flowSrc.start();
    this._flowSrc = flowSrc;
    this._flowFilter = flowFilter;
    this._flowPanner = flowPanner;
    this._flowGain = flowGain;
    this._flowVerbSend = flowVerbSend;
    sources.push(flowSrc);
    track(flowSrc, flowFilter, flowGain, flowVerbSend);

    const subOsc = c.createOscillator();
    if (this._waves.glassWave && typeof subOsc.setPeriodicWave === 'function') {
      subOsc.setPeriodicWave(this._waves.glassWave);
    } else {
      subOsc.type = 'sine';
    }
    subOsc.frequency.value = clampFreq(c, semiToFreq(this._mode.rootSemi));
    const subFilter = c.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = clampFreq(c, 180);
    subFilter.Q.value = 0.7;
    const subGain = c.createGain();
    subGain.gain.value = 0;
    subOsc.connect(subFilter).connect(subGain).connect(scoreFilter);
    subOsc.start();
    this._subOsc = subOsc;
    this._subFilter = subFilter;
    this._subGain = subGain;
    sources.push(subOsc);
    track(subOsc, subFilter, subGain);

    // 4. Biological Tension Layer (dark sul-ponticello minor-2nd cello harmonic on threat/low HP)
    const tensionFilter = c.createBiquadFilter();
    tensionFilter.type = 'lowpass';
    tensionFilter.frequency.value = clampFreq(c, 420);
    tensionFilter.Q.value = 1.6;
    const tensionGain = c.createGain();
    tensionGain.gain.value = 0;
    const tensionOsc1 = c.createOscillator();
    const tensionOsc2 = c.createOscillator();
    if (this._waves.bowedWave && typeof tensionOsc1.setPeriodicWave === 'function') {
      tensionOsc1.setPeriodicWave(this._waves.bowedWave);
      tensionOsc2.setPeriodicWave(this._waves.bowedWave);
    } else {
      tensionOsc1.type = 'triangle';
      tensionOsc2.type = 'triangle';
    }
    tensionOsc1.frequency.value = clampFreq(c, semiToFreq(-12)); // A2
    tensionOsc2.frequency.value = clampFreq(c, semiToFreq(-11)); // Bb2 minor-2nd friction
    const t2G = c.createGain();
    t2G.gain.value = 0.55;
    const tVerb = c.createGain();
    tVerb.gain.value = 0.65;
    tensionOsc1.connect(tensionFilter);
    tensionOsc2.connect(t2G).connect(tensionFilter);
    tensionFilter.connect(tensionGain);
    tensionGain.connect(scoreFilter);
    tensionGain.connect(tVerb).connect(verbSend);
    tensionOsc1.start();
    tensionOsc2.start();
    this._tensionOsc1 = tensionOsc1;
    this._tensionOsc2 = tensionOsc2;
    this._tensionFilter = tensionFilter;
    this._tensionGain = tensionGain;
    sources.push(tensionOsc1, tensionOsc2);
    track(tensionOsc1, tensionOsc2, t2G, tensionFilter, tensionGain, tVerb);

    // 5. Midday UV Glass-Heat Shimmer (silent unless unshaded UV stress > 0.22)
    const uvOsc = c.createOscillator();
    uvOsc.type = 'sine';
    uvOsc.frequency.value = clampFreq(c, 2637); // E7 crystalline heat shimmer (clamped safely on 4kHz)
    const uvFilter = c.createBiquadFilter();
    uvFilter.type = 'bandpass';
    uvFilter.frequency.value = clampFreq(c, 2637);
    uvFilter.Q.value = 4.0;
    const uvGain = c.createGain();
    uvGain.gain.value = 0;
    const uvAmp = c.createGain();
    uvAmp.gain.value = 0.65;
    const uvLfo = c.createOscillator();
    uvLfo.frequency.value = 5.4;
    const uvLfoG = c.createGain();
    uvLfoG.gain.value = 0.3;
    uvLfo.connect(uvLfoG).connect(uvAmp.gain);
    uvOsc.connect(uvAmp).connect(uvFilter).connect(uvGain).connect(verbSend);
    uvOsc.start();
    uvLfo.start();
    this._uvOsc = uvOsc;
    this._uvLfo = uvLfo;
    this._uvLfoG = uvLfoG;
    this._uvFilter = uvFilter;
    this._uvGain = uvGain;
    sources.push(uvOsc, uvLfo);
    track(uvOsc, uvAmp, uvLfo, uvLfoG, uvFilter, uvGain);

    this._persistentSources = sources;
    this._persistentNodes = nodes;
    this._built = true;
  }

  _ambCutoff() {
    // Day: ~380 Hz airy sunlit hydrophone water; Night: ~195 Hz deep hushed dark-field warmth.
    return 380 - this.night * 185;
  }

  // Scale-quantized frequency helper in the live diurnal harmonic mode.
  _scaleFreq(degree = 0, octaveOffset = 0) {
    const scale = this._mode.scale;
    const len = scale.length;
    const oct = Math.floor(degree / len) + octaveOffset;
    const idx = ((degree % len) + len) % len;
    return semiToFreq(scale[idx] + oct * 12);
  }

  _pentaFreq(degree = 0, octaveOffset = 0) {
    const p = this._mode.pentatonic;
    const len = p.length;
    const oct = Math.floor(degree / len) + octaveOffset;
    const idx = ((degree % len) + len) % len;
    return semiToFreq(p[idx] + oct * 12);
  }

  // ----------------------------------------------------------------------------- Controls & State
  setNight(night01) {
    this.night = clamp(Number(night01) || 0, 0, 1);
    if (!this.on) return;
    const t = this.now;
    safeTarget(this.ambFilter.frequency, clampFreq(this.ctx, this._ambCutoff()), t, 0.35);
    safeTarget(this.ambFilter.Q, 0.65 + this.night * 0.22, t, 0.35);
  }

  setModalDamp(open) {
    this._modalDamped = Boolean(open);
    if (!this.on) return;
    const t = this.now;
    safeTarget(this.scoreFilter.frequency, clampFreq(this.ctx, this._modalDamped ? 1150 : 14000), t, 0.18);
    safeTarget(this.scoreGain.gain, this._modalDamped ? 0.68 : 1.0, t, 0.18);
  }

  setInspect(on) {
    this._inspectMode = Boolean(on);
    if (!this.on) return;
    const t = this.now;
    safeTarget(this.verbReturn.gain, this._inspectMode ? 0.68 : 0.46 + this.night * 0.12, t, 0.28);
  }

  setMuted(muted) {
    const next = !!muted;
    if (this.muted === next && this._built) return this.muted;
    this.muted = next;
    this._writeMuted(next);
    if (this.on) {
      const t = this.now;
      safeTarget(this.master.gain, next ? 0 : MASTER_LEVEL, t, 0.03);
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

  // ----------------------------------------------------------------------------- Per-Frame Generative Update
  update(
    dt,
    {
      speed = 0,
      bursting = false,
      night = null,
      hour = null,
      scanning = false,
      scanProgress = 0,
      pulse = null,
      oxygen = 1,
      metabMode = 'respiration',
      uvStress = 0,
      inShade = false,
      threat = 0,
      wonder = null,
      biolum = 0,
      inspect = null,
      modalOpen = null,
    } = {},
  ) {
    if (night !== null && night !== undefined) this.night = clamp(Number(night) || 0, 0, 1);
    if (hour !== null && hour !== undefined && Number.isFinite(hour)) this.hour = ((hour % 24) + 24) % 24;
    if (modalOpen !== null && modalOpen !== undefined) this._modalDamped = Boolean(modalOpen);
    if (inspect !== null && inspect !== undefined) this._inspectMode = Boolean(inspect);

    // Track active diurnal harmonic mode smoothly.
    const nextMode = modeForHour(hour !== null && hour !== undefined ? this.hour : null, this.night);
    const modeChanged = nextMode !== this._mode;
    this._mode = nextMode;

    if (!this.on || this.ctx.state !== 'running') return;
    if (this._handoffPending) return; // stay quiet while intro glide still owns the room

    const step = clamp(dt || 0, 0, 0.1);
    const t = this.now;
    const c = this.ctx;

    // 1. Read shared LivingPulse (or clean fallback breath/beat clock if pulse not supplied).
    let breath = 0.5;
    let beatCrossed = false;
    let phraseCrossed = false;
    let pulseTension = clamp(threat, 0, 1);
    let pulseWonder = wonder !== null && wonder !== undefined ? clamp(wonder, 0, 1) : 0.5;
    let audioDuck = 0;

    if (pulse) {
      breath = clamp(pulse.breath ?? 0.5, 0, 1);
      this._tidePhase = pulse.breathPhase ?? this._tidePhase;
      pulseTension = clamp(Math.max(pulse.tension ?? 0, threat), 0, 1);
      pulseWonder = clamp(pulse.wonder ?? pulseWonder, 0, 1);
      audioDuck = clamp(pulse.audioDuck ?? 0, 0, 1);
      if (pulse.beatIndex !== this._lastBeatIndex) {
        this._lastBeatIndex = pulse.beatIndex;
        beatCrossed = Boolean(pulse.beatCrossed);
        phraseCrossed = Boolean(pulse.phraseCrossed);
      }
    } else {
      this._tidePhase = (this._tidePhase + step * (TAU / 8.0)) % TAU;
      breath = 0.5 + 0.5 * Math.sin(this._tidePhase);
      this._fallbackBeatAcc += step * (54 / 60);
      if (this._fallbackBeatAcc >= 1) {
        this._fallbackBeatAcc -= 1;
        this._lastBeatIndex++;
        beatCrossed = true;
        phraseCrossed = this._lastBeatIndex % 8 === 0;
      }
    }

    // 2. Score master lowpass / ducking (modal veil + hit/blink duck + Inspect reverb).
    const baseScoreCut = this._modalDamped ? 1150 : 14000 - audioDuck * 10500;
    safeTarget(this.scoreFilter.frequency, clampFreq(c, baseScoreCut), t, 0.16);
    const baseScoreGain = (this._modalDamped ? 0.68 : 1.0) * (1 - audioDuck * 0.25);
    safeTarget(this.scoreGain.gain, baseScoreGain, t, 0.14);
    const targetWet = (this._inspectMode ? 0.68 : 0.46 + this.night * 0.14) + pulseWonder * 0.08;
    safeTarget(this.verbReturn.gain, clamp(targetWet, 0.35, 0.78), t, 0.35);

    // 3. Stereo Hydrophone Water Bed (locked directly to breath wave + night/anoxia warmth).
    const lowO2 = clamp((0.28 - oxygen) / 0.25, 0, 1);
    const anoxic = metabMode === 'fermentation' || metabMode === 'low-oxygen' || lowO2 > 0.15;
    const nightLevel = 1 - this.night * 0.2;
    const ambTarget = (0.048 + 0.052 * breath) * nightLevel;
    const ambCut = this._ambCutoff() * (0.86 + 0.26 * breath) * (1 - lowO2 * 0.28);
    safeTarget(this.ambGain.gain, ambTarget, t, 0.22);
    safeTarget(this.ambFilter.frequency, clampFreq(c, ambCut), t, 0.26);
    safeTarget(this.ambFilter.Q, 0.65 + this.night * 0.22 + lowO2 * 0.15, t, 0.35);

    // 4. Living Diurnal Harmonic Pad (breathes with tide, glides slowly across chord changes).
    if (modeChanged || (phraseCrossed && this._phrase.phraseCount % 2 === 0)) {
      if (!modeChanged) {
        this._chordIdx = (this._chordIdx + 1) % this._mode.chords.length;
      } else {
        this._chordIdx = this._chordIdx % this._mode.chords.length;
      }
      this._applyPadChord(t, modeChanged ? 1.6 : 1.15);
    }
    const padCut = this._mode.padCutMin + (this._mode.padCutMax - this._mode.padCutMin) * (0.35 + 0.65 * breath);
    const padTarget = this._mode.padLevel * (0.72 + 0.34 * breath) * (1 - pulseTension * 0.32);
    safeTarget(this.padFilter.frequency, clampFreq(c, padCut), t, 0.45);
    safeTarget(this.padGain.gain, padTarget, t, 0.65);

    // 5. Viscous Locomotion Flow (replacing the electric buzz with liquid swoosh + root sub-hum).
    const speedNorm = clamp(speed / 6.5, 0, 1.35);
    const burstTarget = bursting ? 1 : 0;
    const k = 1 - Math.exp(-step / 0.11);
    this._smoothSpeed += (speedNorm - this._smoothSpeed) * k;
    this._smoothBurst += (burstTarget - this._smoothBurst) * k;

    if (bursting && !this._wasBursting) {
      this._playBurstOnset();
    }
    this._wasBursting = bursting;

    const active = clamp(this._smoothSpeed, 0, 1.35);
    const flowVol = active < 0.03 ? 0 : Math.min(0.064, active * 0.038 + this._smoothBurst * 0.024);
    const flowCut = 155 + active * 220 + this._smoothBurst * 145;
    safeTarget(this._flowFilter.frequency, clampFreq(c, flowCut), t, 0.09);
    safeTarget(this._flowGain.gain, flowVol, t, 0.09);
    if (this._flowPanner) {
      safeTarget(this._flowPanner.pan, Math.sin(this._tidePhase * 1.5) * 0.22 * active, t, 0.2);
    }

    const rootHz = semiToFreq(this._mode.rootSemi);
    const subtleDrift = Math.pow(2, (active * 6 + this._smoothBurst * 6) / 1200); // max +12 cents
    const subVol = active < 0.04 ? 0 : Math.min(0.026, active * 0.014 + this._smoothBurst * 0.011);
    safeTarget(this._subOsc.frequency, clampFreq(c, rootHz * subtleDrift), t, 0.16);
    safeTarget(this._subFilter.frequency, clampFreq(c, 150 + active * 90 + this._smoothBurst * 65), t, 0.12);
    safeTarget(this._subGain.gain, subVol, t, 0.12);

    // 6. Biological Tension, Low-O2 Heartbeat & Midday UV Shimmer
    const tenVol = pulseTension > 0.08 ? clamp((pulseTension - 0.08) * 0.042, 0, 0.038) : 0;
    safeTarget(this._tensionGain.gain, tenVol, t, tenVol > 0 ? 0.55 : 0.9);
    safeTarget(this._tensionFilter.frequency, clampFreq(c, 320 + pulseTension * 440), t, 0.4);

    const uvEff = inShade ? 0 : clamp((uvStress - 0.22) / 0.78, 0, 1);
    safeTarget(this._uvGain.gain, uvEff * 0.016, t, inShade ? 0.25 : 0.6);

    // 7. Beat-Driven Generative Silence-and-Swell Motif Sequencer + Low-O2 Heartbeat
    if (beatCrossed && !this.muted) {
      if (phraseCrossed) this._phrase.phraseCount++;
      this._stepGenerativePhrase(pulseWonder, pulseTension, biolum);
      if (anoxic && !this._modalDamped && lowO2 > 0.15) {
        this._playAnoxiaHeartbeat(lowO2);
      }
    }

    // 8. Distant Stereo Hydrophone Micro-Bubble Texture (quiet underwater depth)
    if (!this.muted && !this._modalDamped) {
      this._microDropTimer -= step;
      if (this._microDropTimer <= 0) {
        this._microDropTimer = 3.2 + Math.random() * 4.8;
        this._playHydrophoneDrop();
      }
    }

    // 9. Scale-Quantized Optical Scan Chimes (triggered cleanly at progress milestones, never Geiger ticks)
    if (scanning && scanProgress > 0.02 && scanProgress < 0.99) {
      while (
        this._scanMilestoneIdx < SCAN_MILESTONES.length &&
        scanProgress >= SCAN_MILESTONES[this._scanMilestoneIdx]
      ) {
        this.playScanTick(scanProgress);
        this._scanMilestoneIdx++;
      }
    } else if (!scanning || scanProgress <= 0.02) {
      this._scanMilestoneIdx = 0;
    }
  }

  _applyPadChord(at, tc = 1.2) {
    if (!this._padOscs.length) return;
    const chord = this._mode.chords[this._chordIdx] || this._mode.chords[0];
    for (let i = 0; i < this._padOscs.length; i++) {
      const semi = chord[i] ?? chord[0];
      safeTarget(this._padOscs[i].frequency, clampFreq(this.ctx, semiToFreq(semi)), at, tc + i * 0.18);
    }
  }

  _stepGenerativePhrase(wonder, tension, biolum) {
    if (this._modalDamped || tension > 0.72) return;
    const ph = this._phrase;
    ph.beatsLeft--;
    if (ph.beatsLeft > 0) return;

    if (ph.resting) {
      // Begin a delicate 2–5 note musical phrase
      ph.resting = false;
      ph.notesLeft = 2 + Math.floor(Math.random() * (wonder > 0.55 ? 4 : 3));
      ph.panBias = (Math.random() - 0.5) * 0.85;
      // Often open on A (degree 0) or E (fifth) to keep A-U-G harmonic cohesion
      ph.lastDegree = Math.random() < 0.45 ? 0 : Math.random() < 0.5 ? 4 : 2;
    }

    // Pick next gentle melodic step (arch movement, favoring 2nds, 3rds, and A-G / fifth leaps)
    const steps = [-2, -1, 1, 2, 3, -1];
    const deg = ph.notesLeft === 1 && Math.random() < 0.45
      ? (this._mode.id === 'midday' || this._mode.id === 'dusk' ? -1 : 0) // subtle G or A cadence!
      : clamp(ph.lastDegree + steps[Math.floor(Math.random() * steps.length)], -2, 8);
    ph.lastDegree = deg;

    const pan = clamp(ph.panBias + (Math.random() - 0.5) * 0.35, -0.65, 0.65);
    const modeId = this._mode.id;
    const velScale = (0.72 + wonder * 0.38) * (1 - tension * 0.5);

    if (modeId === 'night') {
      // Osmos / Loscil dark-field bioluminescent glass bell harmonics
      const octave = Math.random() < 0.65 ? 1 : 2;
      const freq = this._pentaFreq(deg, octave);
      playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
        freq,
        dur: 3.0 + Math.random() * 1.4,
        level: (0.026 + biolum * 0.014) * velScale,
        pan,
        brightness: 0.35 + biolum * 0.38,
        attack: 0.032,
        wet: 0.92,
        waves: this._waves,
        noiseBuf: this._pinkBuf,
      });
    } else if (modeId === 'dusk') {
      // Journey / Microcosmos amber cello swell answered by delicate glass bowl
      if (ph.notesLeft === 2 || Math.random() < 0.42) {
        const freq = this._scaleFreq(deg, -1); // rich cello register
        playCelloSwell(this.ctx, this.scoreFilter, this.verbSend, {
          freq,
          dur: 2.8 + Math.random() * 1.0,
          attack: 0.55,
          level: 0.038 * velScale,
          pan: pan * 0.6,
          brightness: 0.42,
          wet: 0.78,
          waves: this._waves,
        });
      } else {
        const freq = this._scaleFreq(deg, 1);
        playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
          freq,
          dur: 2.4,
          level: 0.024 * velScale,
          pan,
          brightness: 0.48,
          attack: 0.03,
          wet: 0.8,
          waves: this._waves,
        });
      }
    } else if (modeId === 'dawn') {
      // GRIS / ABZÛ luminous Lydian dew shimmer (water-harp + glass)
      const freq = this._scaleFreq(deg, 1);
      if (Math.random() < 0.65) {
        playWaterHarp(this.ctx, this.scoreFilter, this.verbSend, {
          freq,
          dur: 1.85,
          level: 0.034 * velScale,
          pan,
          warmth: 0.42,
          wet: 0.75,
          waves: this._waves,
        });
      } else {
        playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
          freq: freq * 2,
          dur: 2.5,
          level: 0.022 * velScale,
          pan,
          brightness: 0.6,
          attack: 0.03,
          wet: 0.85,
          waves: this._waves,
        });
      }
    } else {
      // Midday: open suspended fifths & sunlit water-harp droplets
      const freq = this._pentaFreq(deg, 1);
      playWaterHarp(this.ctx, this.scoreFilter, this.verbSend, {
        freq,
        dur: 1.7,
        level: 0.032 * velScale,
        pan,
        warmth: 0.52,
        wet: 0.72,
        waves: this._waves,
      });
    }

    ph.notesLeft--;
    if (ph.notesLeft <= 0) {
      // Generous arthouse silence valley (5–11 beats of open breathing water)
      ph.resting = true;
      const minRest = wonder > 0.62 ? 5 : 7;
      ph.beatsLeft = minRest + Math.floor(Math.random() * 5);
    } else {
      ph.beatsLeft = Math.random() < 0.55 ? 1 : 2;
    }
  }

  _playAnoxiaHeartbeat(lowO2) {
    const c = this.ctx;
    const at = safeTime(c, 0);
    const level = 0.022 + lowO2 * 0.028;
    for (let k = 0; k < 2; k++) {
      const start = at + k * 0.21;
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(k === 0 ? 64 : 56, start);
      osc.frequency.exponentialRampToValueAtTime(38, start + 0.14);
      const g = c.createGain();
      const stopAt = scheduleEnv(g.gain, start, { attack: 0.016, peak: k === 0 ? level : level * 0.68, dur: 0.16 });
      osc.connect(g).connect(this.scoreFilter);
      bindAutoDisconnect(osc, [osc, g]);
      osc.start(start);
      osc.stop(stopAt);
    }
  }

  _playHydrophoneDrop() {
    const pan = (Math.random() - 0.5) * 1.4;
    const base = 320 + Math.random() * 440;
    playLiquidPop(this.ctx, this.scoreFilter, this.verbSend, {
      freqStart: base,
      freqEnd: base * (1.28 + Math.random() * 0.25),
      dur: 0.055,
      level: 0.011,
      pan,
      wet: 0.85,
    });
  }

  _playBurstOnset() {
    if (!this._ready('burstOnset', 0.42)) return;
    const c = this.ctx;
    const at = safeTime(c, 0);
    // Warm deep viscous surge push (no buzz)
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(clampFreq(c, 118), at);
    osc.frequency.exponentialRampToValueAtTime(clampFreq(c, 68), at + 0.22);
    const g = c.createGain();
    const stopAt = scheduleEnv(g.gain, at, { attack: 0.022, peak: 0.052, dur: 0.24 });
    osc.connect(g).connect(this.scoreFilter);
    bindAutoDisconnect(osc, [osc, g]);
    osc.start(at);
    osc.stop(stopAt);

    playFilteredNoise(c, this.scoreFilter, this.verbSend, {
      buf: this._pinkBuf,
      dur: 0.28,
      type: 'bandpass',
      freqStart: 240,
      freqEnd: 540,
      q: 1.1,
      peak: 0.045,
      attack: 0.035,
      wet: 0.45,
    });
  }

  // ----------------------------------------------------------------------------- One-Shot Rate Limiter
  _ready(key, minGapSec = 0.08) {
    if (!this.on || this.muted || this.ctx.state !== 'running') return false;
    const t = this.now;
    const prev = this._lastCue.get(key) ?? -10;
    if (t - prev < minGapSec) return false;
    this._lastCue.set(key, t);
    return true;
  }

  // ----------------------------------------------------------------------------- Musical Foley & Interactive Phrases

  // Crisp viscous stereo water swirl on Tumble (F); adds luminous harmonic glint when evading a telegraph.
  playTumble(evaded = false) {
    if (!this._ready('tumble', 0.22)) return;
    const side = this._tumbleSide;
    this._tumbleSide = -side;
    playFilteredNoise(this.ctx, this.scoreFilter, this.verbSend, {
      buf: this._pinkBuf,
      dur: 0.36,
      type: 'bandpass',
      freqStart: 340,
      freqEnd: 820,
      q: 1.5,
      peak: 0.062,
      attack: 0.04,
      panStart: -0.55 * side,
      panEnd: 0.55 * side,
      wet: 0.55,
    });
    playLiquidPop(this.ctx, this.scoreFilter, this.verbSend, {
      freqStart: 220,
      freqEnd: 380,
      delay: 0.04,
      dur: 0.075,
      level: 0.04,
      pan: 0.3 * side,
      wet: 0.6,
      noiseBuf: this._pinkBuf,
    });
    if (evaded) {
      playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
        freq: this._pentaFreq(4, 1),
        delay: 0.03,
        dur: 1.4,
        level: 0.036,
        pan: 0.35 * side,
        brightness: 0.65,
        attack: 0.016,
        wet: 0.8,
        waves: this._waves,
      });
    }
  }

  // Food endocytosis: tender draw-in ('start'), wet meniscus pop + scale bloom ('seal', with
  // luminous harmonic fifth + octave glass bloom when `clean` is true), or quiet monomer droplet.
  playFoodEngulf(stage = 'seal', kind = 'protein', clean = false) {
    const isGlyc = kind === 'glycogen';
    if (stage === 'start') {
      if (!this._ready('foodStart', 0.18)) return;
      playFilteredNoise(this.ctx, this.scoreFilter, this.verbSend, {
        buf: this._pinkBuf,
        dur: 0.22,
        type: 'bandpass',
        freqStart: 260,
        freqEnd: 480,
        q: 1.8,
        peak: 0.038,
        attack: 0.055,
        wet: 0.45,
      });
      return;
    }
    if (stage === 'monomer') {
      if (!this._ready('foodMonomer', 0.24)) return;
      const deg = isGlyc ? 2 + (Math.floor(this.now * 3) % 4) : (Math.floor(this.now * 3) % 3);
      playWaterHarp(this.ctx, this.scoreFilter, this.verbSend, {
        freq: this._pentaFreq(deg, 2),
        dur: 0.65,
        level: 0.014,
        pan: (Math.random() - 0.5) * 0.5,
        warmth: 0.65,
        wet: 0.72,
        waves: this._waves,
      });
      return;
    }
    // 'seal': authentic wet meniscus cavity pop + scale-quantized glass bloom
    if (!this._ready('foodSeal', 0.14)) return;
    const isClean = Boolean(clean);
    playLiquidPop(this.ctx, this.scoreFilter, this.verbSend, {
      freqStart: isGlyc ? (isClean ? 225 : 210) : (isClean ? 188 : 170),
      freqEnd: isGlyc ? (isClean ? 470 : 430) : (isClean ? 395 : 350),
      dur: isClean ? 0.09 : 0.08,
      level: isClean ? 0.092 : 0.082,
      pan: (Math.random() - 0.5) * 0.22,
      wet: isClean ? 0.62 : 0.55,
      noiseBuf: this._pinkBuf,
    });
    const baseDeg = isGlyc ? 2 : 0;
    playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
      freq: this._pentaFreq(baseDeg, 1),
      delay: 0.025,
      dur: isClean ? 1.65 : 1.25,
      level: isClean ? 0.038 : 0.03,
      pan: -0.2,
      brightness: isClean ? 0.6 : isGlyc ? 0.55 : 0.4,
      attack: 0.02,
      wet: 0.76,
      waves: this._waves,
    });
    if (isClean) {
      // Crisp luminous harmonic fifth + octave glass bloom rewarding a timed Clean Seal
      playWaterHarp(this.ctx, this.scoreFilter, this.verbSend, {
        freq: this._scaleFreq(4, 1), // luminous fifth
        delay: 0.055,
        dur: 1.55,
        level: 0.034,
        pan: 0.28,
        warmth: 0.42,
        wet: 0.82,
        waves: this._waves,
      });
      playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
        freq: this._scaleFreq(0, 2), // shimmering octave crown
        delay: 0.105,
        dur: 1.8,
        level: 0.024,
        pan: -0.18,
        brightness: 0.68,
        attack: 0.022,
        wet: 0.88,
        waves: this._waves,
      });
    }
  }

  // Whisper-soft harmonic meniscus shimmer signalling the Clean Seal release window (zero beep).
  playSealWindowReady() {
    if (!this._ready('sealWindow', 0.45)) return;
    playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
      freq: this._pentaFreq(4, 2),
      dur: 0.58,
      level: 0.019,
      pan: 0,
      brightness: 0.48,
      attack: 0.075,
      wet: 0.86,
      waves: this._waves,
    });
  }

  // Whole-cell endocytosis seal: deep liquid meniscus pop + warm diurnal harmonic bloom.
  playEngulfSeal(clean = false) {
    if (!this._ready('engulf', 0.14)) return;
    this._lastMilestoneAt = this.now;
    playLiquidPop(this.ctx, this.scoreFilter, this.verbSend, {
      freqStart: clean ? 185 : 155,
      freqEnd: clean ? 420 : 340,
      dur: 0.095,
      level: 0.095,
      wet: 0.58,
      noiseBuf: this._pinkBuf,
    });
    playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
      freq: this._scaleFreq(0, 1),
      delay: 0.025,
      dur: clean ? 1.85 : 1.2,
      level: clean ? 0.044 : 0.032,
      pan: -0.22,
      brightness: clean ? 0.58 : 0.4,
      attack: 0.022,
      wet: 0.78,
      waves: this._waves,
    });
    if (clean) {
      playWaterHarp(this.ctx, this.scoreFilter, this.verbSend, {
        freq: this._scaleFreq(4, 1), // luminous fifth bloom
        delay: 0.075,
        dur: 1.7,
        level: 0.036,
        pan: 0.28,
        warmth: 0.45,
        wet: 0.82,
        waves: this._waves,
      });
    }
  }

  // Distinct musical resolution for post-engulf Digest / Dissect / Keep choices.
  playEngulfResolve(choice = 'digest') {
    if (!this._ready('engulfResolve', 0.2)) return;
    this._lastMilestoneAt = this.now;
    if (choice === 'keep') {
      // Luminous living symbiosis chord (unison -> warm fifth + ninth)
      playCelloSwell(this.ctx, this.scoreFilter, this.verbSend, {
        freq: this._scaleFreq(0, 0),
        dur: 2.6,
        attack: 0.35,
        level: 0.046,
        pan: -0.25,
        brightness: 0.55,
        wet: 0.82,
        waves: this._waves,
      });
      playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
        freq: this._scaleFreq(4, 1),
        delay: 0.14,
        dur: 2.6,
        level: 0.04,
        pan: 0.3,
        brightness: 0.62,
        attack: 0.04,
        wet: 0.88,
        waves: this._waves,
      });
      playWaterHarp(this.ctx, this.scoreFilter, this.verbSend, {
        freq: this._scaleFreq(1, 2), // ninth shimmer
        delay: 0.28,
        dur: 2.0,
        level: 0.028,
        pan: 0,
        warmth: 0.4,
        wet: 0.85,
        waves: this._waves,
      });
      return;
    }
    if (choice === 'dissect') {
      // Crystalline ascending DNA-sequencing glass harmonics
      const degs = [0, 2, 4, 7];
      for (let i = 0; i < degs.length; i++) {
        playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
          freq: this._scaleFreq(degs[i], 1),
          delay: i * 0.085,
          dur: 1.55,
          level: 0.032 * (1 - i * 0.08),
          pan: -0.35 + i * 0.24,
          brightness: 0.66,
          attack: 0.018,
          wet: 0.82,
          waves: this._waves,
        });
      }
      return;
    }
    // 'digest': warm grounded descending 2-note cadence
    playWaterHarp(this.ctx, this.scoreFilter, this.verbSend, {
      freq: this._scaleFreq(2, 1),
      delay: 0,
      dur: 1.2,
      level: 0.036,
      pan: -0.18,
      warmth: 0.65,
      wet: 0.72,
      waves: this._waves,
    });
    playCelloSwell(this.ctx, this.scoreFilter, this.verbSend, {
      freq: this._scaleFreq(0, 0),
      delay: 0.08,
      dur: 1.5,
      attack: 0.22,
      level: 0.036,
      pan: 0.16,
      brightness: 0.38,
      wet: 0.74,
      waves: this._waves,
    });
  }

  // Scale-quantized crystalline optical focus chime rising gently through the live diurnal mode.
  playScanTick(progress = 0) {
    if (!this._ready('scanTick', 0.095)) return;
    const p = clamp(Number(progress) || 0, 0, 1);
    const stepIdx = Math.min(5, Math.floor(p * 5.99));
    const freq = this._pentaFreq(stepIdx, 2);
    const pan = (stepIdx % 2 === 0 ? -1 : 1) * (0.15 + p * 0.25);
    playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
      freq,
      dur: 0.85 + p * 0.45,
      level: 0.022 + p * 0.01,
      pan,
      brightness: 0.52 + p * 0.22,
      attack: 0.016,
      wet: 0.82,
      waves: this._waves,
    });
  }

  // Whisper-quiet glassy harmonic on first sighting of an undiscovered specimen.
  playSight() {
    if (!this._ready('sight', 0.6)) return;
    playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
      freq: this._pentaFreq(4, 2),
      dur: 1.6,
      level: 0.017,
      pan: (Math.random() - 0.5) * 0.5,
      brightness: 0.42,
      attack: 0.045,
      wet: 0.88,
      waves: this._waves,
    });
  }

  // Expressive film-score discovery phrase in the active diurnal mode (rich A-U-G bloom on Sequenced).
  // Automatically defers into a complementary upper-register shimmer if triggered within 0.42 s of
  // another major milestone chord (engulf_resolve, lysis, engulf_seal) so chords never collide.
  playDiscover(isSequenced = false) {
    if (!this._ready('discover', 0.24)) return;
    const sinceMilestone = this.now - this._lastMilestoneAt;
    if (sinceMilestone >= 0 && sinceMilestone < 0.42) {
      // Complementary deferred upper-register glass shimmer in the same diurnal chord (zero cello clash)
      const degs = isSequenced ? [4, 7, 9] : [4, 7];
      for (let i = 0; i < degs.length; i++) {
        playModalGlass(this.ctx, this.scoreFilter, this.verbSend, {
          freq: this._scaleFreq(degs[i], 1),
          delay: 0.55 + i * 0.115,
          dur: 1.9,
          level: 0.022 * (1 - i * 0.12),
          pan: -0.26 + i * 0.28,
          brightness: 0.58,
          attack: 0.028,
          wet: 0.88,
          waves: this._waves,
        });
      }
      return;
    }

    this._lastMilestoneAt = this.now;
    if (isSequenced) {
      // Lush 4-note harp/glass phrase + warm bowed cello foundation
      playCelloSwell(this.ctx, this.scoreFilter, this.verbSend, {
        freq: this._scaleFreq(0, 0),
        dur: 2.8,
        attack: 0.32,
        level: 0.044,
        pan: -0.18,
        brightness: 0.52,
        wet: 0.8,
        waves: this._waves,
      });
      const degs = [0, 2, 4, 7];
      for (let i = 0; i < degs.length; i++) {
        const fn = i % 2 === 0 ? playWaterHarp : playModalGlass;
        fn(this.ctx, this.scoreFilter, this.verbSend, {
          freq: this._scaleFreq(degs[i], 1),
          delay: 0.04 + i * 0.105,
          dur: 2.1,
          level: 0.036 * (1 - i * 0.08),
          pan: -0.35 + i * 0.24,
          brightness: 0.6,
          warmth: 0.45,
          wet: 0.84,
          waves: this._waves,
          noiseBuf: this._pinkBuf,
        });
      }
      return;
    }
    // Scanned: tender 3-note water-harp & glass arch
    const degs = [0, 2, 4];
    for (let i = 0; i < degs.length; i++) {
      playWaterHarp(this.ctx, this.scoreFilter, this.verbSend, {
        freq: this._scaleFreq(degs[i], 1),
        delay: i * 0.095,
        dur: 1.55,
        level: 0.034 * (1 - i * 0.08),
        pan: -0.25 + i * 0.25,
        warmth: 0.48,
        wet: 0.8,
        waves: this._waves,
      });
    }
  }

  // Delicate pentatonic water-harp droplet for eDNA pickup (walks up the scale on streaks).
  playEdnaPickup() {
    if (!this._ready('edna', 0.09)) return;
    if (this.now - this._lastEdnaAt > 2.4) this._ednaStreak = 0;
    this._lastEdnaAt = this.now;
    const deg = this._ednaStreak % 5;
    const oct = this._ednaStreak >= 5 ? 2 : 1;
    this._ednaStreak = Math.min(8, this._ednaStreak + 1);
    playWaterHarp(this.ctx, this.scoreFilter, this.verbSend, {
      freq: this._pentaFreq(deg, oct),
      dur: 1.15,
      level: 0.032,
      pan: -0.28 + (deg / 4) * 0.56,
      warmth: 0.42,
      wet: 0.8,
      waves: this._waves,
    });
  }

  // Evolution unlock: routed cleanly to master (unmuffled even inside Genome modal!) + subtle aquatic reverb.
  playEvolve() {
    if (!this._ready('evolve', 0.28)) return;
    this._lastMilestoneAt = this.now;
    // 1. Crisp organic chromatin rustle + rising 3-note water-harp pickup
    playFilteredNoise(this.ctx, this.master, this.verbSend, {
      buf: this._pinkBuf,
      dur: 0.16,
      type: 'bandpass',
      freqStart: 1400,
      freqEnd: 2400,
      q: 2.6,
      peak: 0.028,
      attack: 0.02,
      wet: 0.45,
    });
    const pickup = [0, 2, 4];
    for (let i = 0; i < pickup.length; i++) {
      playWaterHarp(this.ctx, this.master, this.verbSend, {
        freq: this._pentaFreq(pickup[i], 1),
        delay: i * 0.075,
        dur: 1.2,
        level: 0.03,
        pan: -0.3 + i * 0.3,
        warmth: 0.45,
        wet: 0.68,
        waves: this._waves,
      });
    }
    // 2. Radiant bowed-cello + modal-glass add9 chord blossom melting into the score
    playCelloSwell(this.ctx, this.master, this.verbSend, {
      freq: this._scaleFreq(0, 0),
      delay: 0.16,
      dur: 3.1,
      attack: 0.36,
      level: 0.048,
      pan: -0.22,
      brightness: 0.55,
      wet: 0.74,
      waves: this._waves,
    });
    playCelloSwell(this.ctx, this.master, this.verbSend, {
      freq: this._scaleFreq(4, 0),
      delay: 0.2,
      dur: 3.0,
      attack: 0.42,
      level: 0.036,
      pan: 0.22,
      brightness: 0.58,
      wet: 0.74,
      waves: this._waves,
    });
    playModalGlass(this.ctx, this.master, this.verbSend, {
      freq: this._scaleFreq(1, 2), // luminous 9th crown
      delay: 0.24,
      dur: 2.8,
      level: 0.032,
      pan: 0.1,
      brightness: 0.64,
      attack: 0.05,
      wet: 0.82,
      waves: this._waves,
      noiseBuf: this._pinkBuf,
    });
  }

  // Cell division: routed to master (unmuffled inside Genome!) — warm unison parting into stereo L/R fifths.
  playDivide() {
    if (!this._ready('divide', 0.3)) return;
    this._lastMilestoneAt = this.now;
    const fCenter = this._scaleFreq(0, 1); // A4
    const fUpper = this._scaleFreq(4, 1);  // E5 (or mode 5th)
    const fLower = this._scaleFreq(4, 0);  // E4 (perfect 4th below)
    playCelloSwell(this.ctx, this.master, this.verbSend, {
      freq: fCenter,
      freqEnd: fUpper,
      delay: 0,
      dur: 2.4,
      attack: 0.22,
      level: 0.042,
      pan: -0.52,
      brightness: 0.52,
      wet: 0.76,
      waves: this._waves,
    });
    playCelloSwell(this.ctx, this.master, this.verbSend, {
      freq: fCenter,
      freqEnd: fLower,
      delay: 0,
      dur: 2.5,
      attack: 0.22,
      level: 0.042,
      pan: 0.52,
      brightness: 0.48,
      wet: 0.76,
      waves: this._waves,
    });
    // Soft stereo liquid membrane fission pop + octave overtone bloom
    playLiquidPop(this.ctx, this.master, this.verbSend, {
      freqStart: 190,
      freqEnd: 390,
      delay: 0.26,
      dur: 0.09,
      level: 0.068,
      pan: -0.35,
      wet: 0.58,
      noiseBuf: this._pinkBuf,
    });
    playLiquidPop(this.ctx, this.master, this.verbSend, {
      freqStart: 205,
      freqEnd: 420,
      delay: 0.30,
      dur: 0.09,
      level: 0.062,
      pan: 0.35,
      wet: 0.58,
      noiseBuf: this._pinkBuf,
    });
    playModalGlass(this.ctx, this.master, this.verbSend, {
      freq: fCenter * 2,
      delay: 0.32,
      dur: 2.4,
      level: 0.03,
      pan: 0,
      brightness: 0.62,
      attack: 0.04,
      wet: 0.82,
      waves: this._waves,
    });
  }

  // Elastic viscous membrane morph routed to master (stays crisp when shifting forms or toggling wall in Genome).
  playFormShift(form = null) {
    if (!this._ready('formShift', 0.18)) return;
    const f = String(form || '').toLowerCase();
    const startCut = f === 'sphere' ? 520 : f === 'sheet' ? 280 : f === 'tendril' ? 420 : 340;
    const endCut = f === 'sphere' ? 260 : f === 'sheet' ? 780 : f === 'tendril' ? 980 : 620;
    playFilteredNoise(this.ctx, this.master, this.verbSend, {
      buf: this._pinkBuf,
      dur: 0.3,
      type: 'bandpass',
      freqStart: startCut,
      freqEnd: endCut,
      q: 1.8,
      peak: 0.055,
      attack: 0.06,
      panStart: -0.25,
      panEnd: 0.25,
      wet: 0.52,
    });
    const degA = f === 'sphere' ? 2 : f === 'tendril' ? 4 : 0;
    const degB = f === 'sphere' ? 0 : f === 'sheet' ? 2 : f === 'tendril' ? 5 : 1;
    playCelloSwell(this.ctx, this.master, this.verbSend, {
      freq: this._scaleFreq(degA, 0),
      freqEnd: this._scaleFreq(degB, 0),
      dur: 0.52,
      attack: 0.08,
      level: 0.036,
      brightness: 0.38,
      vibratoDepth: 3,
      wet: 0.6,
      waves: this._waves,
    });
  }

  // Pressurized wet-mount organic acoustics for all weapons/secretions (zero arcade lasers).
  playWeapon(kind = 'hydrolase') {
    if (!this._ready('weapon', 0.09)) return;
    const k = String(kind || '').toLowerCase();
    const c = this.ctx;
    const at = safeTime(c, 0);

    if (k.includes('t6ss') || k.includes('spear')) {
      // Contractile T6SS spear: crisp organic chitin/wood mechanical snap + sub-aquatic pressure thump
      playFilteredNoise(c, this.scoreFilter, this.verbSend, {
        buf: this._pinkBuf,
        dur: 0.045,
        type: 'bandpass',
        freqStart: 2200,
        freqEnd: 950,
        q: 2.8,
        peak: 0.095,
        attack: 0.006,
        wet: 0.35,
      });
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(clampFreq(c, 160), at);
      osc.frequency.exponentialRampToValueAtTime(clampFreq(c, 52), at + 0.09);
      const g = c.createGain();
      const stopAt = scheduleEnv(g.gain, at, { attack: 0.006, peak: 0.11, dur: 0.11 });
      osc.connect(g).connect(this.scoreFilter);
      bindAutoDisconnect(osc, [osc, g]);
      osc.start(at);
      osc.stop(stopAt);
      return;
    }

    if (k.includes('colicin') || k.includes('hydrolase') || k.includes('cloud')) {
      // Velvety low-mid enzymatic plume billow + soft porous effervescence
      playFilteredNoise(c, this.scoreFilter, this.verbSend, {
        buf: this._pinkBuf,
        dur: 0.42,
        type: 'bandpass',
        freqStart: 780,
        freqEnd: 290,
        q: 1.2,
        peak: 0.072,
        attack: 0.055,
        panStart: -0.2,
        panEnd: 0.25,
        wet: 0.62,
      });
      playCelloSwell(c, this.scoreFilter, this.verbSend, {
        freq: this._scaleFreq(0, -1),
        dur: 0.48,
        attack: 0.08,
        level: 0.032,
        brightness: 0.25,
        wet: 0.65,
        waves: this._waves,
      });
      return;
    }

    if (k.includes('contact')) {
      // Tethered hydrolase contact latch: tight damped hydraulic snap + warm fluid thump
      playLiquidPop(c, this.scoreFilter, this.verbSend, {
        freqStart: 260,
        freqEnd: 130,
        dur: 0.085,
        level: 0.085,
        wet: 0.42,
        noiseBuf: this._pinkBuf,
      });
      playFilteredNoise(c, this.scoreFilter, this.verbSend, {
        buf: this._pinkBuf,
        dur: 0.14,
        type: 'bandpass',
        freqStart: 1200,
        freqEnd: 520,
        q: 1.8,
        peak: 0.052,
        attack: 0.01,
        wet: 0.4,
      });
      return;
    }

    if (k.includes('tailocin') || k.includes('dart')) {
      // Compressed fluid-jet flick + damped glassy needle ping (no sci-fi sine zap!)
      playFilteredNoise(c, this.scoreFilter, this.verbSend, {
        buf: this._pinkBuf,
        dur: 0.075,
        type: 'bandpass',
        freqStart: 1950,
        freqEnd: 680,
        q: 2.2,
        peak: 0.078,
        attack: 0.006,
        wet: 0.48,
      });
      playWaterHarp(c, this.scoreFilter, this.verbSend, {
        freq: this._pentaFreq(4, 1),
        dur: 0.34,
        level: 0.042,
        warmth: 0.35,
        wet: 0.62,
        waves: this._waves,
      });
      return;
    }

    if (k.includes('decoy') || k.includes('vesicle')) {
      // Buoyant stereo pair of warm outer-membrane lipid-bubble pops
      playLiquidPop(c, this.scoreFilter, this.verbSend, {
        freqStart: 210,
        freqEnd: 380,
        delay: 0,
        dur: 0.075,
        level: 0.068,
        pan: -0.38,
        wet: 0.65,
        noiseBuf: this._pinkBuf,
      });
      playLiquidPop(c, this.scoreFilter, this.verbSend, {
        freqStart: 250,
        freqEnd: 440,
        delay: 0.075,
        dur: 0.08,
        level: 0.056,
        pan: 0.38,
        wet: 0.68,
        noiseBuf: this._pinkBuf,
      });
      return;
    }

    if (k.includes('harpoon') || k.includes('pili') || k.includes('grapple')) {
      // Taut elastic pilus string pluck + soft fluid line zip
      playWaterHarp(c, this.scoreFilter, this.verbSend, {
        freq: this._scaleFreq(2, 0),
        dur: 0.65,
        level: 0.058,
        warmth: 0.32,
        wet: 0.58,
        waves: this._waves,
      });
      playFilteredNoise(c, this.scoreFilter, this.verbSend, {
        buf: this._pinkBuf,
        dur: 0.14,
        type: 'bandpass',
        freqStart: 950,
        freqEnd: 2100,
        q: 2.2,
        peak: 0.042,
        attack: 0.012,
        wet: 0.45,
      });
      return;
    }

    if (k.includes('ros') || k.includes('oxidative')) {
      // High-pressure micro-effervescent oxidative bloom + warm glassy shimmer
      playFilteredNoise(c, this.scoreFilter, this.verbSend, {
        buf: this._pinkBuf,
        dur: 0.32,
        type: 'bandpass',
        freqStart: 2400,
        freqEnd: 780,
        q: 1.5,
        peak: 0.078,
        attack: 0.014,
        wet: 0.68,
      });
      playModalGlass(c, this.scoreFilter, this.verbSend, {
        freq: this._scaleFreq(3, 1),
        dur: 0.9,
        level: 0.036,
        brightness: 0.72,
        attack: 0.014,
        wet: 0.78,
        waves: this._waves,
      });
      return;
    }

    // Baseline soft osmotic membrane pressure ring
    playLiquidPop(c, this.scoreFilter, this.verbSend, {
      freqStart: 145,
      freqEnd: 245,
      dur: 0.11,
      level: 0.068,
      wet: 0.58,
      noiseBuf: this._pinkBuf,
    });
    playFilteredNoise(c, this.scoreFilter, this.verbSend, {
      buf: this._pinkBuf,
      dur: 0.16,
      type: 'bandpass',
      freqStart: 580,
      freqEnd: 310,
      q: 1.3,
      peak: 0.038,
      attack: 0.02,
      wet: 0.5,
    });
  }

  // Haunting dark bowed-cello minor-2nd swell on predator telegraph (zero sci-fi alarm beep).
  playTelegraph(pan = 0) {
    if (!this._ready('telegraph', 0.48)) return;
    const base = semiToFreq(this._mode.rootSemi); // low cello register
    playCelloSwell(this.ctx, this.scoreFilter, this.verbSend, {
      freq: base * 2,
      freqEnd: base * 2 * 1.05946, // tense half-step creep
      dur: 0.95,
      attack: 0.24,
      level: 0.044,
      pan: clamp(pan, -0.7, 0.7),
      brightness: 0.42,
      vibratoDepth: 7,
      wet: 0.76,
      waves: this._waves,
    });
  }

  // Deep dampened viscous membrane impact + subtle proton-leak droplets.
  playHit(strength = 0.65) {
    if (!this._ready('hit', 0.11)) return;
    const s = clamp(Number(strength) || 0.65, 0.2, 1.35);
    const c = this.ctx;
    const at = safeTime(c, 0);

    // Sub-aquatic membrane pressure thud
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(clampFreq(c, 112 + s * 18), at);
    osc.frequency.exponentialRampToValueAtTime(clampFreq(c, 36), at + 0.17);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = clampFreq(c, 260);
    const g = c.createGain();
    const stopAt = scheduleEnv(g.gain, at, { attack: 0.008, peak: 0.16 * Math.min(s, 1.15), dur: 0.2 });
    osc.connect(lp).connect(g).connect(this.master);
    bindAutoDisconnect(osc, [osc, lp, g]);
    osc.start(at);
    osc.stop(stopAt);

    // Muted lipid flex + subtle proton-leak hydrophone hiss
    playFilteredNoise(c, this.scoreFilter, this.verbSend, {
      buf: this._pinkBuf,
      delay: 0.015,
      dur: 0.24,
      type: 'bandpass',
      freqStart: 1350,
      freqEnd: 460,
      q: 1.6,
      peak: 0.055 * Math.min(s, 1.1),
      attack: 0.016,
      wet: 0.55,
    });
  }

  // Viscous rupture thump + natural descending stereo liquid-glass droplet scatter in reverb.
  playLysis() {
    if (!this._ready('lysis', 0.16)) return;
    this._lastMilestoneAt = this.now;
    const c = this.ctx;
    const at = safeTime(c, 0);

    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(clampFreq(c, 190), at);
    osc.frequency.exponentialRampToValueAtTime(clampFreq(c, 58), at + 0.18);
    const g = c.createGain();
    const stopAt = scheduleEnv(g.gain, at, { attack: 0.008, peak: 0.11, dur: 0.2 });
    osc.connect(g).connect(this.scoreFilter);
    bindAutoDisconnect(osc, [osc, g]);
    osc.start(at);
    osc.stop(stopAt);

    playFilteredNoise(c, this.scoreFilter, this.verbSend, {
      buf: this._pinkBuf,
      dur: 0.26,
      type: 'bandpass',
      freqStart: 1450,
      freqEnd: 480,
      q: 1.4,
      peak: 0.068,
      attack: 0.01,
      wet: 0.65,
    });

    // Natural cascading stereo micro-droplets in live scale (no piercing upward laser chirps!)
    const degs = [5, 3, 2, 0];
    for (let i = 0; i < degs.length; i++) {
      playModalGlass(c, this.scoreFilter, this.verbSend, {
        freq: this._pentaFreq(degs[i], 1),
        delay: 0.03 + i * 0.055,
        dur: 0.55 + i * 0.12,
        level: 0.022 * (1 - i * 0.14),
        pan: (i % 2 === 0 ? -1 : 1) * (0.28 + i * 0.12),
        brightness: 0.48,
        attack: 0.012,
        wet: 0.85,
        waves: this._waves,
      });
    }
  }

  // Barely-audible optical glass/brass detent for Genome/Codex drawer interaction.
  playUiTick(kind = 'select') {
    if (!this._ready(`ui_${kind}`, 0.055)) return;
    const isSoft = kind === 'hover';
    const deg = kind === 'open' ? 2 : kind === 'close' ? 0 : isSoft ? 4 : 3;
    playModalGlass(this.ctx, this.master, this.verbSend, {
      freq: this._pentaFreq(deg, isSoft ? 2 : 1),
      dur: isSoft ? 0.14 : 0.28,
      level: isSoft ? 0.01 : 0.018,
      brightness: 0.35,
      attack: 0.008,
      wet: 0.55,
      waves: this._waves,
    });
  }

  // ----------------------------------------------------------------------------- Cleanup
  _teardownGraph() {
    for (let i = 0; i < this._persistentSources.length; i++) {
      try {
        this._persistentSources[i]?.stop?.();
      } catch {
        /* already stopped */
      }
    }
    disconnectNodes(this._persistentNodes);
    this._persistentSources = [];
    this._persistentNodes = [];

    this.comp = null;
    this.master = null;
    this.scoreFilter = null;
    this.scoreGain = null;
    this.verbSend = null;
    this.reverbSend = null;
    this.verbHp = null;
    this.verb = null;
    this.verbReturn = null;
    this.ambSrc = null;
    this.ambFilter = null;
    this.ambGain = null;
    this._ambVerbSend = null;
    this.padFilter = null;
    this.padFormant = null;
    this.padGain = null;
    this._padVerbSend = null;
    this._padOscs = [];
    this._padPans = [];
    this._padGains = [];
    this._padVib = null;
    this._padVibG = null;
    this._flowSrc = null;
    this._flowFilter = null;
    this._flowPanner = null;
    this._flowGain = null;
    this._flowVerbSend = null;
    this._subOsc = null;
    this._subFilter = null;
    this._subGain = null;
    this._tensionOsc1 = null;
    this._tensionOsc2 = null;
    this._tensionFilter = null;
    this._tensionGain = null;
    this._uvOsc = null;
    this._uvLfo = null;
    this._uvLfoG = null;
    this._uvFilter = null;
    this._uvGain = null;
    this._built = false;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (typeof removeEventListener === 'function') {
      removeEventListener('pointerdown', this._onGesture);
      removeEventListener('pointerup', this._onGesture);
      removeEventListener('keydown', this._onKeyDown);
    }
    this._teardownGraph();
    if (this._ownsContext) {
      try {
        this.ctx?.close?.()?.catch?.(() => {});
      } catch {
        /* already closed */
      }
    }
    this.ctx = null;
    this._muteListeners.clear();
    this._lastCue.clear();
  }
}
