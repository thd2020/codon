import * as THREE from 'three';

// Shared live environment uniforms linked by reference across every shader
// (water, cellPass, organicMaterial, dew-world props, ecosystem shells, combat particles).
// Updated in place by DayNightSystem & lens.applyDrop so there are zero per-frame allocations.
export const envUniforms = {
  uSunDir: { value: new THREE.Vector3(0.32, 0.88, 0.36).normalize() },
  uSunColor: { value: new THREE.Color(0xfff0d4) },
  uSky: { value: new THREE.Color(0x679d9c) },
  uMid: { value: new THREE.Color(0x3d6e73) },
  uDeep: { value: new THREE.Color(0x1a3e46) },
  uFog: { value: new THREE.Color(0x3d6e73) },
  uLight: { value: 1.0 },   // 0.08 (midnight) .. 1.0 (midday sun)
  uNight: { value: 0.0 },   // 0.0 (day) .. 1.0 (full night)
  uEmit: { value: 0.18 },   // bioluminescence / organelle glow boost (higher at night)
  uUv: { value: 0.25 },     // solar UV intensity (0 at night .. 1.0 midday)
  uQuality: { value: 1.0 }, // 0.0 (potato/low) .. 1.0 (full)
  uShearDir: { value: new THREE.Vector3(0.68, 0.56, 0.47).normalize() }, // Nomarski DIC optical shear axis
  uAmbientDepth: { value: 0.35 }, // wet-mount optical depth contrast weight
  uBreath: { value: 0.5 },        // 0..1 master ~8 s asymmetric breath/tide wave
  uPulse: { value: 0.0 },         // 0..1 living metabolic heartbeat (42..72 BPM)
  uTension: { value: 0.0 },       // 0..1 smoothed threat/UV/anoxia stress envelope
  uWonder: { value: 0.5 },        // 0..1 contemplative wonder (sunlit, bioluminescence, discovery)
  uBloomImpulse: { value: 0.0 },  // 0..1 transient optical halation pulse on climax events
};

// Shared mutable simulation snapshot updated once per frame by DayNightSystem & LivingPulse.
export const envState = {
  hour: 10.0,           // 0..24 continuous local time
  phase: 'Morning',     // 'Midnight' | 'Pre-Dawn' | 'Dawn' | 'Morning' | 'Midday' | 'Afternoon' | 'Golden Hour' | 'Dusk' | 'Night'
  theme: 'day',         // 'day' | 'dusk' | 'night'
  sunElevation: 0.65,   // -1..1
  light: 1.0,           // 0.05..1.0
  uv: 0.25,             // 0..1.0
  tempC: 18.0,          // ambient dew temperature (°C)
  ambientO2: 1.0,       // baseline dissolved O2 factor
  night: 0.0,           // 0..1
  liveClock: true,      // true = 1:1 real local wall-clock time
  timeScale: 1,         // 1 = 1:1 real time
  pulse: null,          // live LivingPulse state snapshot (populated by LivingPulse)
};
