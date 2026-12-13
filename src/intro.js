import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Garden, B, BEAD_R, EYE_H, LOUPE, FOV, leafHeight } from './garden.js';
import { IntroAudio } from './audio.js';
import { LOOK } from './lens.js';

// The first-launch opening (story §5, shots 0 -> 4 -> 5 -> 6 -> 7): about 70 s, one continuous shot.
//
//   0:00  Before light. Black, a blackbird, someone crying quietly, a wet-glass A; a dawn gradient,
//         then one point of light: the tear bead catching the brightest part of the sky.
//   0:04  The glass. The leaf fades up round the point. 0:05 the loupe slides in, held by
//         fingertips with a plaster; a fingernail on brass; the engraving glints. 0:07 the breath
//         steadies (the motif's U). 0:08 the cursor becomes the lens; scroll focuses with honest
//         thin-lens optics (it flips past about 36 mm); a bead held centred and sharp for 0.8 s
//         gives a ting. 0:12 a faint pictogram if nothing has happened; 0:17 the dive by itself
//         (click, W or a trigger dives sooner; a player who keeps exploring keeps the hub to 0:38).
//   0:17  Beyond the glass (glass G). The eye sinks to the glass; the view through it becomes the
//         view; a logarithmic push at about 3 s per decade while the glass gives up honestly (its
//         detail limit is about 10 µm); the bead magnifies the leaf upright; the skin, a curved
//         mirror of sky holding the child's reflection; a soft, capped flash.
//   0:27  Under the meniscus: MicroIntro (intro-micro.js) takes over: the descent, the soft one,
//         the handoff to the game's start pose.
//
// Three clocks (story §6.1): `real` (wall clock: camera paths, cues), `world` (real x timeScale,
// for shaders and the drop's life) and the cue timeline, `intro.cues`, which counts from 0:00 and,
// from the dive on, from the moment the dive starts (`diveAt`), so a player who lingers in the hub
// shifts everything after it intact.
//
// The Garden is a second stage drawn through the same composer: the scene pass is pointed at the
// Garden's scene and camera, CellPass and the water's front particles are off, GardenPass runs
// right after the scene pass, and a final VeilPass (display space, after the lens grade) carries the
// fades, the point of light, the crossing flash, crossfades and the skip blink.

// MicroIntro lives in intro-micro.js (another builder). A glob import finds it when it exists and
// leaves the build intact while it doesn't.
const microModules = import.meta.glob('./intro-micro.js', { eager: true });
const MicroIntroFound = Object.values(microModules)[0]?.MicroIntro ?? null;
export const hasMicroIntro = !!MicroIntroFound;

const SEEN = 'codon.intro.seen';
const CAPTIONS = 'codon.captions';
const FONT = '"Avenir Next", "Helvetica Neue", Inter, "DejaVu Sans", system-ui, -apple-system, sans-serif';

// The authored timeline, in seconds of the opening clock (first launch, no input).
const T = {
  gradient: 1.5,
  point: 2.8,
  reveal: 4.0,
  parallax: 5.0,
  loupeIn: 5.0,
  loupeSettle: 7.0,
  click: 6.85,
  glint: 6.55,
  steady: 7.0,
  control: 8.0,
  pictogram: 12,
  autoDive: 17,
  hubLimit: 38,
};
// The dive, in seconds from diveAt.
const CAP_MIN = 1.5; // the shortest time a caption stays up (s)
const BAR_Y = 0.86; // the stepping scale bar's line, as a share of the window's height from the top
const DIVE = { sink: 3.0, push: 8.0, skin: 9.65, cross: 10.0, flashUp: 0.35, flashDown: 0.35 };
const CROSS_FLASH_PEAK = 0.62;
const SKIN = { start: 9.35, end: 0.42, last: 0.27 }; // distance from the skin (mm): start of the push, its end, the last approach
const H_END = 11.5; // eye above the bead when the glass fills the frame
const D_END = 10.5; // the glass above the bead then
// The push comes down onto the bead's crown a little off its top, on the side toward the glow
// (azimuth 46 degrees, 38 degrees from the zenith at the end): there the skin mirrors bright sky,
// the child's reflection is a small dark shape at the frame's lower edge rather than the whole frame,
// and the line of sight through the bead's centre lands on a primary vein of the blade below.
const PUSH = { az: 0.8, tilt: THREE.MathUtils.degToRad(38) };
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const smoother = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const logLerp = (a, b, t) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * t);
const ease = (dt, tau) => 1 - Math.exp(-dt / Math.max(tau, 1e-4));

// ------------------------------------------------------------------------------ the veil
// Display space, the last pass: dawn gradient and the point of light before the image;
// the iris that opens the image round the point; crossfades (reduced motion); the crossing bloom
// (silky pearlescent sea-glass refraction veil, capped softly at ~0.62); the skip blink.
const veilFragment = /* glsl */ `
  uniform sampler2D tDiffuse, tHold;
  uniform float uGrad, uPoint, uReveal, uFlash, uHold, uDim, uAspect, uTime;
  uniform vec2 uPointPos;
  uniform vec3 uFarTone;
  varying vec2 vUv;
  void main() {
    vec2 dc = (vUv - 0.5) * vec2(uAspect, 1.0);
    float rc = length(dc);
    float fl = clamp(uFlash, 0.0, 0.70);
    float ripple = 0.0;
    vec3 scene;
    if (fl > 0.001) {
      // Subtle radial meniscus refraction ripple as the eye crosses the water skin.
      vec2 rDir = dc / max(rc, 1e-4);
      ripple = sin(rc * 18.0 - uTime * 8.5) * 0.5 + 0.5;
      float disp = fl * 0.014 * smoothstep(0.05, 0.88, rc) * (0.65 + 0.35 * ripple);
      vec2 uvR = clamp(vUv - rDir * (disp * 1.16), vec2(0.001), vec2(0.999));
      vec2 uvG = clamp(vUv - rDir * disp, vec2(0.001), vec2(0.999));
      vec2 uvB = clamp(vUv - rDir * (disp * 0.82), vec2(0.001), vec2(0.999));
      scene = vec3(texture2D(tDiffuse, uvR).r, texture2D(tDiffuse, uvG).g, texture2D(tDiffuse, uvB).b);
    } else {
      scene = texture2D(tDiffuse, vUv).rgb;
    }
    vec2 d = (vUv - uPointPos) * vec2(uAspect, 1.0);
    float r = length(d);
    // Before the image: a blue-lilac dawn gradient, lighter toward the top, with a slow breath.
    vec3 grad = mix(vec3(0.16, 0.16, 0.27), vec3(0.47, 0.44, 0.6), smoothstep(0.0, 1.0, vUv.y));
    grad = mix(grad, vec3(0.62, 0.54, 0.6), 0.35 * smoothstep(0.3, 1.2, 1.0 - length(vUv - vec2(0.75, 1.05))));
    vec3 pre = grad * uGrad;
    // The point of light: a soft round core and halo, its fringe faintly split into colour, as a
    // bright point seen through wet eyes.
    float core = exp(-r * r / 0.000014);
    vec3 halo = vec3(exp(-r * r / 0.0011), exp(-r * r / 0.0009), exp(-r * r / 0.00075)) * 0.26;
    halo += vec3(0.05, 0.045, 0.06) * exp(-r * r / 0.02);
    pre += (vec3(1.0, 0.98, 0.95) * core + halo * vec3(1.0, 0.95, 1.05)) * uPoint;
    // The image fades up round the point. As it does, the gradient settles toward the backdrop's own
    // tone, so the light grows outward and nothing at the edges darkens.
    float R = max(uReveal * 1.7, 1e-4);
    float m = 1.0 - smoothstep(R * 0.2, R, r);
    m = max(m, smoothstep(0.75, 1.0, uReveal));
    pre = mix(pre, uFarTone + halo * uPoint, smoothstep(0.0, 0.55, uReveal));
    vec3 col = mix(pre, scene, m);
    col = mix(col, texture2D(tHold, vUv).rgb, uHold);
    // The blink: the light dips toward deep lilac.
    col = mix(col, col * vec3(0.32, 0.3, 0.42), uDim);
    // Silky pearlescent sea-glass refraction bloom across the meniscus (never harsh white flash).
    if (fl > 0.001) {
      vec3 pearl = mix(vec3(0.84, 0.94, 0.92), vec3(0.91, 0.97, 0.95), (1.0 - smoothstep(0.0, 0.95, rc)) * 0.48 + 0.16 * ripple);
      float bloomK = fl * (0.88 + 0.12 * (1.0 - smoothstep(0.12, 0.92, rc)));
      col = mix(col, max(col * 0.45 + pearl * 0.58, pearl), bloomK);
    }
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

class VeilPass extends Pass {
  constructor() {
    super();
    this.uniforms = {
      tDiffuse: { value: null },
      tHold: { value: null },
      uGrad: { value: 0 },
      uPoint: { value: 0 },
      uReveal: { value: 0 },
      uFlash: { value: 0 },
      uHold: { value: 0 },
      uDim: { value: 0 },
      uAspect: { value: 16 / 9 },
      uTime: { value: 0 },
      uPointPos: { value: new THREE.Vector2(0.5, 0.5) },
      // The far layer's mean display tone in the hub (measured), what the gradient settles to.
      uFarTone: { value: new THREE.Vector3(0.32, 0.38, 0.37) },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: veilFragment,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
    this.holds = null;
    this.wantCapture = false;
  }

  // Keep the next frame (as it is shown) to crossfade from.
  capture() {
    this.wantCapture = true;
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    u.uAspect.value = readBuffer.width / readBuffer.height;
    if (this.wantCapture) {
      // Two targets in turn: what is on screen may itself still be fading from the last kept frame,
      // and a target can't be drawn into while it is being read.
      this.holds ??= [0, 1].map(() => new THREE.WebGLRenderTarget(readBuffer.width, readBuffer.height));
      const into = this.holds[u.tHold.value === this.holds[0].texture ? 1 : 0];
      if (into.width !== readBuffer.width || into.height !== readBuffer.height) into.setSize(readBuffer.width, readBuffer.height);
      // Keep what is on screen now, veil and all.
      renderer.setRenderTarget(into);
      this.quad.render(renderer);
      u.tHold.value = into.texture;
      u.uHold.value = 1;
      this.wantCapture = false;
    }
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.quad.dispose();
    for (const h of this.holds ?? []) h.dispose();
  }
}

// A stand-in for MicroIntro when intro-micro.js is missing: it cuts straight to the game's start
// pose, so the opening still ends in the game.
class CutToGame {
  constructor({ camera, controls, hero }) {
    Object.assign(this, { camera, controls, hero });
    this.timeScale = 1;
    this.frameHeight = 4.8;
    this.canHandOver = true;
    this.done = false;
    // It brings neither sound nor the interface: the director plays and shows both.
    this.ownsSound = false;
    this.ownsHud = false;
  }
  start() {
    this.skip();
  }
  update() {}
  gazeOnHero() {
    return true;
  }
  handOver() {
    this.skip();
  }
  skip() {
    this.hero.group.position.set(0, 0, 0);
    this.hero.group.rotation.set(0, -0.35, 0);
    this.camera.fov = 42;
    this.camera.position.set(5.6, 1.8, 2.1);
    this.camera.updateProjectionMatrix();
    this.controls.target.set(0, 0, 0);
    this.controls.update();
    this.done = true;
  }
  dispose() {}
}

// ------------------------------------------------------------------------- the interface
// Everything the opening shows as interface lives in one small DOM layer: the web pre-roll, the
// stepping scale bar, captions, the hub's pictogram, the skip ring. Light and soft: ink and plum
// on a paper glow, no lines.
function el(tag, style, parent, html) {
  const e = document.createElement(tag);
  Object.assign(e.style, style);
  if (html != null) e.innerHTML = html;
  parent?.appendChild(e);
  return e;
}

function makePreDitherUrl() {
  try {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext?.('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(64, 64);
    const d = img.data;
    let s = 0x9e3779b9;
    const next = () => {
      s = (Math.imul(s ^ (s >>> 15), 0x85ebca6b) + 0x27d4eb2d) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < d.length; i += 4) {
      // Triangular-distribution fine grain so dark 8-bit radial gradients never band.
      const v = Math.round(((next() + next()) * 0.5) * 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  } catch {
    return '';
  }
}

class IntroUI {
  constructor(_iconUrl) {
    const capShadow = '0 1px 4px rgba(4, 10, 16, 0.82), 0 0 12px rgba(4, 10, 16, 0.48)';
    this.root = el('div', { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 20, fontFamily: FONT, color: '#e6f0ee' }, document.body);
    this.root.className = 'codon-intro';
    el('style', {}, this.root, `
      @keyframes codon-pre-breath {
        0%, 100% { transform: scale(0.975); opacity: 0.72; }
        38% { transform: scale(1.032); opacity: 0.96; }
      }
      @keyframes codon-pre-halo {
        0%, 100% { transform: scale(0.95); opacity: 0.24; }
        38% { transform: scale(1.07); opacity: 0.52; }
      }
      @keyframes codon-pre-glow {
        0%, 100% { opacity: 0.46; }
        38% { opacity: 0.82; }
      }
      @keyframes codon-pre-enter {
        0%, 100% { opacity: 0.24; }
        38% { opacity: 0.40; }
      }
      .codon-intro-ring { animation: codon-pre-breath 8s cubic-bezier(0.37, 0, 0.63, 1) infinite; transform-origin: center; }
      .codon-intro-halo { animation: codon-pre-halo 8s cubic-bezier(0.37, 0, 0.63, 1) infinite; transform-origin: center; }
      .codon-intro-warm { animation: codon-pre-glow 8s cubic-bezier(0.37, 0, 0.63, 1) infinite; }
      .codon-intro-enter { animation: codon-pre-enter 8s cubic-bezier(0.37, 0, 0.63, 1) infinite; }
      @media (prefers-reduced-motion: reduce) {
        .codon-intro-ring, .codon-intro-halo, .codon-intro-warm, .codon-intro-enter { animation: none !important; }
      }
    `);

    // Breathing twilight-to-dawn pre-roll: dithered radial warmth + translucent hairline C-cell ring + tracked wordmark.
    this.pre = el('div', {
      position: 'absolute', inset: '0',
      background: 'radial-gradient(ellipse 68% 58% at 50% 48%, rgba(26, 40, 52, 0.56) 0%, rgba(10, 19, 27, 0.88) 50%, #050a0f 100%)',
      backgroundColor: '#050a0f',
      display: 'none', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '18px',
      pointerEvents: 'auto', cursor: 'pointer', transition: 'opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1)', opacity: '1',
      overflow: 'hidden',
    }, this.root);
    this.pre.setAttribute('role', 'button');
    this.pre.setAttribute('aria-label', 'Codon — Enter');
    el('div', {
      position: 'absolute', inset: '0', pointerEvents: 'none',
      background: 'radial-gradient(ellipse 54% 44% at 62% 28%, rgba(214, 168, 138, 0.11) 0%, rgba(114, 152, 162, 0.06) 44%, transparent 74%)',
    }, this.pre).className = 'codon-intro-warm';
    const ditherUrl = makePreDitherUrl();
    if (ditherUrl) {
      el('div', {
        position: 'absolute', inset: '0', pointerEvents: 'none',
        backgroundImage: `url("${ditherUrl}")`,
        backgroundRepeat: 'repeat',
        opacity: '0.014',
      }, this.pre);
    }
    el('div', { position: 'relative', width: '92px', height: '92px', display: 'flex', alignItems: 'center', justifyContent: 'center' }, this.pre,
      `<svg width="92" height="92" viewBox="0 0 92 92" fill="none" aria-hidden="true">
        <circle class="codon-intro-halo" cx="46" cy="46" r="40" stroke="rgba(186, 224, 218, 0.24)" stroke-width="0.9"/>
        <g class="codon-intro-ring">
          <circle cx="46" cy="46" r="30.5" stroke="rgba(230, 240, 238, 0.22)" stroke-width="0.9" stroke-dasharray="1.5 5.5"/>
          <path d="M58.5 36.2 C54.8 33.4 50.4 32 45.2 32 C36.2 32 29.4 38.2 29.4 46 C29.4 53.8 36.2 60 45.2 60 C50.4 60 54.8 58.6 58.5 55.8"
                stroke="rgba(226, 242, 239, 0.84)" stroke-width="1.45" stroke-linecap="round"/>
          <path d="M56.2 38.4 C53.1 36.3 49.4 35.3 45.2 35.3 C38.1 35.3 32.8 40 32.8 46 C32.8 52 38.1 56.7 45.2 56.7 C49.4 56.7 53.1 55.7 56.2 53.6"
                stroke="rgba(116, 212, 190, 0.42)" stroke-width="0.9" stroke-linecap="round"/>
          <circle cx="46.2" cy="46" r="3.4" stroke="rgba(230, 240, 238, 0.72)" stroke-width="1.15" fill="rgba(116, 212, 190, 0.16)"/>
          <circle cx="46.2" cy="46" r="1.2" fill="rgba(238, 246, 244, 0.92)"/>
        </g>
      </svg>`);
    el('div', {
      position: 'relative', color: 'rgba(230, 240, 238, 0.78)', fontSize: '13px', fontWeight: '300',
      letterSpacing: '0.36em', paddingLeft: '0.36em', textTransform: 'lowercase',
      textShadow: '0 1px 12px rgba(4, 10, 16, 0.6)',
    }, this.pre, 'codon');
    el('div', {
      position: 'relative', marginTop: '-6px', color: 'rgba(230, 240, 238, 0.34)', fontSize: '10px', fontWeight: '300',
      letterSpacing: '0.30em', paddingLeft: '0.30em', textTransform: 'lowercase',
      opacity: '0.34', transition: 'opacity 0.5s ease',
    }, this.pre, 'enter').className = 'codon-intro-enter';

    // Stepping optical caliper scale bar: 1.5px hairline with end ticks, smoothly transitioning
    // from dark slate on the sunlit leaf to etched optical ivory underwater (1:1 handoff to HUD).
    this.bar = el('div', {
      position: 'absolute', left: '50%', top: '86vh', transform: 'translate(-50%, -3px)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
      opacity: '0', transition: 'opacity 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
    }, this.root);
    this.barLine = el('div', {
      position: 'relative', height: '6px', width: '100px',
      display: 'flex', alignItems: 'center', transition: 'opacity 0.25s ease',
    }, this.bar);
    this.barRule = el('div', {
      width: '100%', height: '1.5px', background: 'rgba(26, 40, 48, 0.82)',
      boxShadow: '0 0 6px rgba(246, 249, 248, 0.48)', transition: 'background 0.45s ease, box-shadow 0.45s ease',
    }, this.barLine);
    const tickStyle = {
      position: 'absolute', top: '0.5px', width: '1px', height: '5px',
      background: 'rgba(26, 40, 48, 0.82)', transition: 'background 0.45s ease',
    };
    this.barTickL = el('div', { ...tickStyle, left: '0' }, this.barLine);
    this.barTickR = el('div', { ...tickStyle, right: '0' }, this.barLine);
    this.barLabel = el('div', {
      fontSize: '11px', fontWeight: '400', color: 'rgba(26, 40, 48, 0.88)',
      textShadow: '0 0 8px rgba(246, 249, 248, 0.58)', letterSpacing: '0.09em',
      fontVariantNumeric: 'tabular-nums', transition: 'opacity 0.25s ease, color 0.45s ease, text-shadow 0.45s ease',
    }, this.bar);

    // Accessibility captions: cinema-ivory subtitles with clean dark drop shadow.
    this.cap = el('div', { position: 'absolute', left: '50%', bottom: '3.6vh', transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }, this.root);
    this.capLines = [0, 1].map(() => ({
      node: el('div', {
        fontSize: '14px', fontWeight: '400', letterSpacing: '0.02em', color: '#eef4f2',
        textShadow: capShadow, opacity: '0', transition: 'opacity 0.4s ease', whiteSpace: 'nowrap', order: '0',
      }, this.cap),
      until: 0,
      since: 0,
    }));
    this.capQueue = [];
    this.capOrder = 0;

    // Hub optical focus cue: delicate 1px concentric focus ring & caliper ticks matching the brass loupe.
    this.picto = el('div', {
      position: 'absolute', opacity: '0', transition: 'opacity 1.2s ease',
      filter: 'drop-shadow(0 1px 3px rgba(20, 28, 32, 0.28))',
    }, this.root,
      `<svg width="46" height="36" viewBox="0 0 46 36" fill="none">
        <circle cx="17" cy="18" r="10.5" stroke="rgba(34, 46, 52, 0.72)" stroke-width="1"/>
        <circle cx="17" cy="18" r="10.5" stroke="rgba(238, 244, 242, 0.42)" stroke-width="0.6" stroke-dasharray="2 3"/>
        <line x1="17" y1="4.5" x2="17" y2="7.5" stroke="rgba(34, 46, 52, 0.65)" stroke-width="1"/>
        <line x1="17" y1="28.5" x2="17" y2="31.5" stroke="rgba(34, 46, 52, 0.65)" stroke-width="1"/>
        <line x1="3.5" y1="18" x2="6.5" y2="18" stroke="rgba(34, 46, 52, 0.65)" stroke-width="1"/>
        <line x1="27.5" y1="18" x2="30.5" y2="18" stroke="rgba(34, 46, 52, 0.65)" stroke-width="1"/>
        <line x1="37" y1="10" x2="37" y2="26" stroke="rgba(34, 46, 52, 0.56)" stroke-width="1"/>
        <path d="M34.5 12.5 L37 9.5 L39.5 12.5" stroke="rgba(34, 46, 52, 0.72)" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M34.5 23.5 L37 26.5 L39.5 23.5" stroke="rgba(34, 46, 52, 0.72)" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="37" cy="18" r="1.5" fill="rgba(34, 46, 52, 0.74)"/>
      </svg>`);

    // Delicate 1px optical hairline skip ring matching the brass loupe & cell silhouette.
    this.skip = el('div', { position: 'absolute', opacity: '0', transition: 'opacity 0.2s ease' }, this.root,
      `<svg viewBox="0 0 100 100" width="100%" height="100%">
        <circle class="track" cx="50" cy="50" r="48" fill="none" stroke="rgba(232, 240, 238, 0.26)" stroke-width="1.1"/>
        <circle class="arc" cx="50" cy="50" r="48" fill="none" stroke="rgba(232, 242, 239, 0.90)" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="301.6" stroke-dashoffset="301.6" transform="rotate(-90 50 50)"/>
      </svg>`);
    this.skipTrack = this.skip.querySelector('.track');
    this.skipArc = this.skip.querySelector('.arc');
    this.barTheme = null;
    this.skipTheme = null;
    this.label = null;
    this.was = {}; // the last value written to each style, so a frame writes only what changed
  }

  // Writes a style (or attribute, for `attr`) only when its value changes.
  put(node, key, value, attr = false) {
    const k = `${node === this.skipArc ? 'a' : node === this.skipTrack ? 't' : node === this.bar ? 'b' : node === this.barLine ? 'l' : node === this.picto ? 'p' : node === this.barLabel ? 'L' : 's'}.${key}`;
    if (this.was[k] === value) return;
    this.was[k] = value;
    if (attr) node.setAttribute(key, value);
    else node.style[key] = value;
  }

  showPre(on) {
    this.pre.style.display = on ? 'flex' : 'none';
  }

  // A caption for `seconds` from `now` (wall-clock seconds). It takes a free line, or the older line
  // once that has been read for CAP_MIN seconds; otherwise it waits.
  caption(text, now, seconds) {
    this.capQueue.push({ text, seconds });
    this.tickCaption(now);
  }

  tickCaption(now) {
    for (const l of this.capLines) {
      if (l.until && now > l.until) {
        l.node.style.opacity = '0';
        l.until = 0;
      }
    }
    while (this.capQueue.length) {
      let line = this.capLines.find((l) => !l.until);
      if (!line) {
        const old = this.capLines[0].since <= this.capLines[1].since ? this.capLines[0] : this.capLines[1];
        if (now - old.since < CAP_MIN) break;
        line = old;
      }
      const c = this.capQueue.shift();
      line.node.textContent = c.text;
      line.node.style.order = String(++this.capOrder);
      line.node.style.opacity = '1';
      line.since = now;
      line.until = now + Math.max(c.seconds, CAP_MIN);
    }
  }

  hideCaptions() {
    this.capQueue.length = 0;
    for (const l of this.capLines) {
      l.node.style.opacity = '0';
      l.until = 0;
    }
  }

  // x, y: where the middle of the caliper sits (CSS px); by default centred, low in the frame.
  // underwater switches smoothly from warm dark slate on the sunlit leaf to etched ivory in the drop.
  setBar(visible, label, px, x = innerWidth / 2, y = BAR_Y * innerHeight, labelOn = true, underwater = false) {
    this.put(this.bar, 'opacity', visible ? '1' : '0');
    if (!visible) return;
    const theme = underwater ? 'water' : 'leaf';
    if (theme !== this.barTheme) {
      this.barTheme = theme;
      const stroke = underwater ? 'rgba(230, 240, 238, 0.72)' : 'rgba(26, 40, 48, 0.80)';
      const lineShadow = underwater ? '0 1px 6px rgba(4, 14, 20, 0.55)' : '0 0 6px rgba(246, 249, 248, 0.48)';
      const textCol = underwater ? 'rgba(230, 240, 238, 0.86)' : 'rgba(26, 40, 48, 0.88)';
      const textShadow = underwater ? '0 1px 5px rgba(4, 14, 20, 0.62)' : '0 0 8px rgba(246, 249, 248, 0.58)';
      this.barRule.style.background = stroke;
      this.barRule.style.boxShadow = lineShadow;
      this.barTickL.style.background = stroke;
      this.barTickR.style.background = stroke;
      this.barLabel.style.color = textCol;
      this.barLabel.style.textShadow = textShadow;
    }
    this.put(this.barLabel, 'opacity', labelOn ? '1' : '0');
    if (label !== this.label) {
      this.label = label;
      this.barLabel.textContent = label;
    }
    this.put(this.barLine, 'width', `${Math.round(clamp(px, 6, innerWidth * 0.6))}px`);
    this.put(this.bar, 'left', `${x.toFixed(1)}px`);
    this.put(this.bar, 'top', `${y.toFixed(1)}px`);
  }

  setPicto(on, x, y) {
    this.put(this.picto, 'opacity', on ? '0.78' : '0');
    if (x != null && on) {
      this.put(this.picto, 'left', `${Math.round(x)}px`);
      this.put(this.picto, 'top', `${Math.round(y - 18)}px`);
    }
  }

  setSkip(p, x, y, r, underwater = false) {
    const on = p > 0.02;
    this.put(this.skip, 'opacity', on ? '1' : '0');
    if (!on && this.was['s.opacity'] === '0' && this.was['a.stroke-dashoffset'] === '301.6') return;
    const theme = underwater ? 'water' : 'leaf';
    if (theme !== this.skipTheme) {
      this.skipTheme = theme;
      this.put(this.skipTrack, 'stroke', underwater ? 'rgba(230, 240, 238, 0.24)' : 'rgba(244, 246, 242, 0.42)', true);
      this.put(this.skipArc, 'stroke', underwater ? 'rgba(230, 240, 238, 0.90)' : 'rgba(34, 46, 52, 0.86)', true);
    }
    this.put(this.skip, 'left', `${Math.round(x - r)}px`);
    this.put(this.skip, 'top', `${Math.round(y - r)}px`);
    this.put(this.skip, 'width', `${Math.round(2 * r)}px`);
    this.put(this.skip, 'height', `${Math.round(2 * r)}px`);
    this.put(this.skipArc, 'stroke-dashoffset', `${(301.6 * (1 - clamp(p, 0, 1))).toFixed(1)}`, true);
  }

  dispose() {
    this.root.remove();
  }
}

// --------------------------------------------------------------------------------- Intro
export class Intro {
  // First launch (no 'codon.intro.seen'), or ?intro. Never with ?nointro, nor in headless ?frames
  // renders unless ?intro asks for it.
  static shouldPlay(params) {
    if (params.has('nointro')) return false;
    if (params.has('intro')) return true;
    if (params.has('frames')) return false;
    try {
      return !localStorage.getItem(SEEN);
    } catch {
      // Storage blocked: the flag could never be saved, so playing here would mean playing on every
      // launch. Such a player can still ask for it with ?intro.
      return false;
    }
  }

  // Morning: The First Morning's director (morning.js, passed in by playFirstMorning()). With it the
  // intro plays the notebook's first page (shots 0 -> 1 -> 2 -> 3) and then continues from the hub,
  // lens in hand, the run select for the next morning. onHub(intro): called when the hub takes over
  // (the morning ended or was skipped). onDive(source, intro): called when the player dives from the
  // hub (source: 'click', 'key', 'pad' or 'auto'); return true to take the dive over (the hub then
  // holds, lens in hand, until the caller calls intro.finish()). replay: the dive from the hub is
  // the 3 s replay dive (story §5.3): the Garden's dive at its fastest pace, then straight into the
  // game at the crossing, with no shot 6 (the lineage's cell is already soft) and no MicroIntro
  // first-launch scenes. autoDive: false keeps the hub until the player dives (on first launch the
  // glass dives by itself). preroll: false starts at once (call it from a click or key handler, so
  // the sound can start in that gesture), with no web pre-roll. audio: an earlier opening's
  // IntroAudio still playing (main.js's first-launch `intro.audio`): it fades out and closes as this
  // one starts, so its tide never plays under the dawn. feeding: the game's Feeding (optional): its
  // food and glucose motes are kept out of the opening and grow back in at the hand-over.
  constructor({ renderer, composer, look, scene, camera, controls, cellPass, water, hero, neighbours, player, hud, feeding = null, params, MicroIntro = null, iconUrl, Morning = null, onHub = null, onDive = null, onFinish = null, autoDive = true, replay = false, preserveWorld = false, preroll = true, audio = null } = {}) {
    Object.assign(this, { renderer, composer, look, scene, camera, controls, cellPass, water, hero, neighbours, player, hud, onHub, onDive, onFinish, autoDive, replay, preserveWorld });
    params = params ?? new URLSearchParams(location.search);
    this.params = params;
    this.headless = params.has('frames');
    this.reducedMotion = params.has('reducedmotion') || (!!globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

    this.active = true;
    this.timeScale = 1;
    this.focus = null;
    this.state = 'preroll'; // preroll -> [morning ->] garden -> micro -> done; 'blink' while skipping
    this.t = 0; // the opening clock (real seconds since 0:00); in The First Morning, the morning's
    this.elapsed = 0; // real seconds since 0:00, whatever the clocks did (for seeking)
    this.diveAt = null; // opening-clock time the dive started
    this.td = 0; // the dive clock
    this.tm = 0; // seconds since MicroIntro.start()
    this.diveRate = 1;
    this.wallLast = null; // performance.now() of the last update (the cue clock runs on the wall clock)
    this.pad = null; // the gamepad, polled once per step

    // Snapshot live gameplay camera/hero when replaying mid-game so replay never teleports the player.
    this._savedWorld = preserveWorld && camera && hero?.group ? {
      camPos: camera.position.clone(),
      camQuat: camera.quaternion.clone(),
      camUp: camera.up.clone(),
      camNear: camera.near,
      camFar: camera.far,
      target: controls?.target?.clone?.() ?? null,
      heroPos: hero.group.position.clone(),
      heroQuat: hero.group.quaternion.clone(),
      heroScale: hero.group.scale.clone(),
    } : null;

    // Input.
    this.cursor = new THREE.Vector2(0, 0);
    this.cursorMoved = false;
    this.lastInput = -1;
    this.wheel = 0;
    this.keys = new Set();
    this.dragging = false;
    this.lookedAround = false;
    this.skipHold = 0;
    this.gazeT = 0;

    // The Garden, and the stage swap.
    this.garden = new Garden(renderer);
    this.veil = new VeilPass();
    composer.insertPass(this.garden.pass, 1);
    composer.addPass(this.veil);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.garden.setSize(size.x, size.y);
    this.lensSaved = this.saveLens();
    this.drawing = true;
    this.gated = null;
    this.enterGarden();

    // The hub's state.
    this.hub = {
      parallax: new THREE.Vector2(),
      loupe: new THREE.Vector3(0, 0, 0), // x, z on the bead plane
      vel: new THREE.Vector2(),
      d: LOUPE.rest,
      dGoal: LOUPE.rest,
      following: false,
      aligned: 0,
      moving: false,
      lastThock: -1,
      lastBlur: 0,
      tremor: 0,
    };

    this.ui = new IntroUI(iconUrl ?? `${import.meta.env?.BASE_URL ?? '/'}brand/cell-icon.svg`);
    let caps = params.has('captions');
    try {
      caps = caps || localStorage.getItem(CAPTIONS) === '1';
    } catch {
      /* storage blocked */
    }
    this.captions = caps;
    this.audio = new IntroAudio();
    // An earlier opening's sound still playing (its tide is the drop's ambience after the first
    // launch): it gives way to this one, which leaves its own tide when it ends.
    this.prevAudio = audio && audio !== this.audio ? audio : null;

    const Micro = MicroIntro ?? MicroIntroFound;
    const deps = { renderer, scene, camera, controls, cellPass, water, hero, neighbours, hud, look, reducedMotion: this.reducedMotion };
    this.micro = Micro ? new Micro(deps) : new CutToGame(deps);
    this.micro.reducedMotion = this.reducedMotion;
    // Who plays the micro half's sound, and who brings the interface in at the hand-over: a
    // MicroIntro says so with `ownsSound` / `ownsHud`. Without the flags, one that can take an
    // AudioContext (attachAudio) plays its own sound, and the real MicroIntro (anything but the
    // director's own stand-in) shows the HUD itself in its glide and finish().
    const m = this.micro;
    this.microOwnsSound = m.ownsSound ?? typeof m.attachAudio === 'function';
    this.microOwnsHud = m.ownsHud ?? !(m instanceof CutToGame);
    // A MicroIntro with its own caption hook captions its own sounds (whoever plays them, and with
    // the sound off); the director's micro cues then keep quiet, so no caption shows twice.
    this.microCaptions = 'caption' in m;
    if (this.microCaptions) m.caption = (text, seconds) => this.caption(text, seconds);
    // Reduced motion: MicroIntro's cuts become the same crossfades as the Garden's (it holds each
    // framing one frame more and calls onCut, and the veil keeps that frame to fade from).
    if ('onCut' in m) m.onCut = () => this.veil.capture();

    // Feeding's food and glucose motes are the game's, not the opening's (and until Feeding's first
    // update its motes' InstancedMesh draws a 1 µm ball at the origin, where the hero lands). They
    // are settled, hidden, and brought back as the interface arrives in the glide (story shot 7: a
    // glucose bead drifts close), the food growing in.
    this.food = this.holdFeeding(feeding);

    hud?.show?.(false, 0);
    if (controls) controls.enabled = false;
    if (player && 'enabled' in player) player.enabled = false;

    this.cues = this.buildCues();
    if (Morning) {
      this.morning = new Morning(this);
      // The morning has its own cue sheet; the first launch's arrival cues (0:00 to 0:08) are its.
      for (const c of this.cues) if (c.clock === 'open') c.done = true;
      this.cues = [...this.morning.buildCues(), ...this.cues];
    }
    this._warmQueue = [];
    this._warmDelay = 1; // let the first frame paint before draining warmup steps
    this._finalizedPrograms = new WeakSet();
    this._needsFinalize = false;
    this._lastProgCount = 0;
    this._disposeTimers = [];
    this.bindInput();
    if (this.headless) this.start();
    else if (!preroll) {
      this._initWarmQueue();
      this.audio.resume();
      this.start();
    } else {
      this.ui.showPre(true);
      this._initWarmQueue();
    }
  }

  // Temporarily makes all descendants visible for Three.js renderer.compile() (which otherwise
  // skips visible===false objects) and restores exact visibility flags in finally.
  _withTempVisible(root, fn) {
    if (!root) return;
    const hidden = [];
    root.traverse((o) => {
      if (o.visible === false) {
        hidden.push(o);
        o.visible = true;
      }
    });
    try {
      fn();
    } finally {
      for (let i = 0; i < hidden.length; i++) hidden[i].visible = false;
    }
  }

  // EffectComposer and Garden render into HalfFloatType WebGLRenderTargets (LinearSRGBColorSpace).
  // Compiling while renderTarget===null compiles sRGB-output variants, causing Three.js to
  // recompile every material from scratch on first real draw. Bind the linear RT during compile().
  _withLinearTarget(fn) {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const rt = this.composer?.writeBuffer ?? this.garden?.farTarget ?? null;
    if (rt && prev !== rt) r.setRenderTarget(rt);
    try {
      fn();
    } finally {
      if (rt && prev !== rt) r.setRenderTarget(prev);
    }
  }

  _hasRenderable(root) {
    let found = false;
    root.traverse((o) => {
      if (o.isMesh || o.isPoints || o.isLine) found = true;
    });
    return found;
  }

  _initWarmQueue() {
    if (this._warmQueue.length || this.disposed) return;
    const r = this.renderer;
    const q = this._warmQueue;
    const g = this.garden;

    // 1. Garden shaders (needed first at 0:04 reveal & 0:05 loupe arrival).
    if (g) {
      if (typeof g.warmUpSteps === 'function') {
        const steps = g.warmUpSteps(r);
        if (Array.isArray(steps)) {
          for (let i = 0; i < steps.length; i++) {
            const fn = steps[i];
            q.push(() => {
              if (this.garden && !this.disposed) this._withLinearTarget(() => fn(r));
            });
          }
        }
      } else {
        // Visibility-safe linear-RT fallback: compile mid scene (with disc), far scene, near scene
        // (with loupe), and GardenPass/blur materials without running unused DoF passes unless morning.
        q.push(() => {
          if (!this.garden) return;
          const prevDisc = g.disc ? g.disc.visible : false;
          try {
            if (g.disc) g.disc.visible = true;
            this._withLinearTarget(() => r.compile(g.scene, g.camera));
          } finally {
            if (g.disc) g.disc.visible = prevDisc;
          }
        });
        q.push(() => {
          if (!this.garden) return;
          this._withLinearTarget(() => r.compile(g.farScene, g.camera));
        });
        q.push(() => {
          if (!this.garden) return;
          const prevLoupe = g.loupe ? g.loupe.visible : false;
          try {
            if (g.loupe) g.loupe.visible = true;
            this._withLinearTarget(() => r.compile(g.nearScene, g.camera));
          } finally {
            if (g.loupe) g.loupe.visible = prevLoupe;
          }
        });
        q.push(() => {
          if (!this.garden) return;
          const p = g.pass;
          const mats = [p.material, p.blur?.down, p.blur?.gauss].filter((m) => m?.isMaterial);
          if (g.morning && p.dof) mats.push(p.dof.prep, p.dof.max, p.dof.gather, p.dof.down, p.dof.post);
          this._compileQuadMaterials(mats);
        });
      }
    }

    // 1b. Kick off CellPass's 3 compact shaders early via non-blocking renderer.compile() so
    // KHR_parallel_shader_compile builds them on background threads during the dawn veil & Garden.
    if (typeof this.cellPass?.warmUpSteps === 'function') {
      const cpSteps = this.cellPass.warmUpSteps(r);
      for (let i = 0; i < cpSteps.length; i++) {
        const fn = cpSteps[i];
        q.push(() => {
          if (this.cellPass && !this.disposed) fn();
        });
      }
    }

    // 2. Composer post-processing materials (including FastBloomPass internal materials).
    const passMats = [];
    const seenMats = new Set();
    for (const p of this.composer.passes) {
      const cands = [p.material, p.quad?.material, p.composite?.material, p.fsQuad?.material, p._brightMat, p._blurMat, p._blendMat];
      for (let i = 0; i < cands.length; i++) {
        const m = cands[i];
        if (m?.isMaterial && !seenMats.has(m)) {
          seenMats.add(m);
          passMats.push(m);
        }
      }
    }
    for (let i = 0; i < passMats.length; i += 2) {
      const batch = passMats.slice(i, i + 2);
      q.push(() => this._compileQuadMaterials(batch));
    }
    // Also compile screen-output (renderTarget=null, SRGBColorSpace) variants for LensPass (which
    // switches to renderToScreen=true on gameplay handoff when VeilPass is removed) and VeilPass.
    const screenMats = [this.look?.lens?.material, this.veil?.material].filter((m) => m?.isMaterial);
    if (screenMats.length) {
      q.push(() => this._compileQuadMaterials(screenMats, { toScreen: true }));
    }

    // 3. Water front pass (4 FRONT particle shaders) and light shafts (hidden at boot).
    if (this.water?.front) {
      q.push(() => this._withLinearTarget(() => this._withTempVisible(this.water.front, () => r.compile(this.water.front, this.camera, this.water.front))));
    }
    if (this.water?.shafts?.[0]) {
      q.push(() => this._withLinearTarget(() => this._withTempVisible(this.water.shafts[0], () => r.compile(this.water.shafts[0], this.camera, this.scene))));
    }

    // 4. MicroIntro incremental pre-staging (builds lean towers, pollen, crowd, rods, pooled
    // division daughters, husk, and compiles their shaders before cross()).
    if (!this.replay && typeof this.micro?.prepareStep === 'function') {
      for (let s = 0; s < 6; s++) {
        q.push(() => {
          if (this.micro && !this.micro.prepared && !this.micro.disposed) {
            this._withLinearTarget(() => this.micro.prepareStep(r));
          }
        });
      }
    }

    // 5. Main gameplay scene top-level renderable groups (dewWorld, ecosystem, combat, feeding,
    // hud, hero, water dome/back particles) compiled 1 child per frame with targetScene=this.scene
    // and linear RT bound so fog, lights, and colorSpace match live gameplay exactly.
    const shaftSet = new Set(this.water?.shafts ?? []);
    const sceneChildren = this.scene.children.slice();
    for (let i = 0; i < sceneChildren.length; i++) {
      const child = sceneChildren[i];
      if (!child || child.isLight || shaftSet.has(child) || !this._hasRenderable(child)) continue;
      q.push(() => {
        if (!child.parent) return;
        this._withLinearTarget(() => this._withTempVisible(child, () => r.compile(child, this.camera, this.scene)));
      });
    }

    // 6. Legacy fallback if CellPass didn't provide non-blocking warmUpSteps().
    if (this.cellPass?.quad && typeof this.cellPass.warmUpSteps !== 'function') {
      q.push(() => this._warmCellPass());
    }
    // 7. Mark compiled WebGLPrograms ready for incremental onFirstUse() finalization
    // (populates cachedUniforms & cachedAttributes before first visible draw).
    q.push(() => {
      this._needsFinalize = true;
    });
  }

  _compileQuadMaterials(mats, { toScreen = false } = {}) {
    if (!mats.length) return;
    const sc = new THREE.Scene();
    const geo = new THREE.PlaneGeometry(2, 2);
    // Match FullScreenQuad's FullscreenTriangleGeometry (no normal attr -> vertexNormals: false)
    // so Blur.down, CellPass.composite, LensPass, etc. hit Three.js's program cache 100%.
    geo.deleteAttribute('normal');
    for (let i = 0; i < mats.length; i++) sc.add(new THREE.Mesh(geo, mats[i]));
    try {
      if (toScreen) {
        const r = this.renderer;
        const prev = r.getRenderTarget();
        if (prev !== null) r.setRenderTarget(null);
        try {
          r.compile(sc, _warmOrtho);
        } finally {
          if (prev !== null) r.setRenderTarget(prev);
        }
      } else {
        this._withLinearTarget(() => this.renderer.compile(sc, _warmOrtho));
      }
    } finally {
      geo.dispose();
    }
  }

  _warmCellPass() {
    const cp = this.cellPass;
    const r = this.renderer;
    if (!cp?.quad || !cp?.uniforms) return;
    const prevTarget = r.getRenderTarget();
    const prevAuto = r.autoClear;
    const prevScissor = r.getScissorTest();
    const u = cp.uniforms;
    const prevCount = u.uCount.value;
    const prevBounds = _warmBounds.copy(u.uScreenBounds.value);
    const prevDepth = u.tDepth.value;
    const tiny = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
    // Always use an isolated 2x2 DepthTexture — never touch composer.readBuffer.depthTexture
    // before EffectComposer binds it as an FBO, avoiding immutable WebGL2 dimension mismatches.
    const tmpDepth = new THREE.DepthTexture(2, 2);
    try {
      u.tDepth.value = tmpDepth;
      u.uCount.value = 0;
      u.uScreenBounds.value.set(0, 0, 1, 1);
      r.setRenderTarget(tiny);
      r.setScissorTest(false);
      r.autoClear = true;
      cp.quad.render(r);
    } catch {
      /* ignore fallback compile errors */
    } finally {
      u.uCount.value = prevCount;
      u.uScreenBounds.value.copy(prevBounds);
      u.tDepth.value = prevDepth;
      r.setRenderTarget(prevTarget);
      r.setScissorTest(prevScissor);
      r.autoClear = prevAuto;
      tiny.dispose();
      tmpDepth.dispose();
    }
  }

  // Calls prog.getUniforms() (Three.js onFirstUse()) on compiled WebGLPrograms in small batches
  // while hidden/idle so gl.getProgramParameter(ACTIVE_UNIFORMS / ACTIVE_ATTRIBUTES) reflection
  // completes ahead of time instead of stalling the first frame an object appears on screen.
  _finalizePrograms(budgetMs = 12, maxCount = 4, force = false) {
    if (this.disposed || this.state === 'done') return;
    const progs = this.renderer?.info?.programs;
    if (!Array.isArray(progs) || !progs.length) {
      this._needsFinalize = false;
      return;
    }
    this._lastProgCount = progs.length;
    const t0 = performance.now();
    let done = 0;
    let remaining = 0;
    for (let i = 0; i < progs.length; i++) {
      const p = progs[i];
      if (!p || this._finalizedPrograms.has(p)) continue;
      if (!force && typeof p.isReady === 'function' && !p.isReady()) {
        remaining++;
        continue;
      }
      this._finalizedPrograms.add(p);
      try {
        p.getUniforms?.();
      } catch {
        /* fallback to first-draw reflection */
      }
      done++;
      if (done >= maxCount || performance.now() - t0 >= budgetMs) {
        for (let j = i + 1; j < progs.length; j++) {
          if (progs[j] && !this._finalizedPrograms.has(progs[j])) {
            remaining++;
            break;
          }
        }
        break;
      }
    }
    if (remaining === 0) this._needsFinalize = false;
  }

  _stepWarmQueue(budgetMs = 3.5, maxSteps = 2) {
    if (!this._warmQueue.length || this.disposed || this.state === 'done') return;
    if (this._warmDelay > 0) {
      this._warmDelay--;
      return;
    }
    const t0 = performance.now();
    let ran = 0;
    while (this._warmQueue.length && ran < maxSteps) {
      const fn = this._warmQueue.shift();
      try {
        fn();
      } catch {
        /* a failed warm-up step only falls back to first-use compilation */
      }
      ran++;
      if (performance.now() - t0 >= budgetMs) break;
    }
  }

  // Synchronous full drain (kept for compatibility if called explicitly).
  warmUp() {
    if (this.disposed) return;
    if (!this._warmQueue.length) this._initWarmQueue();
    this._warmDelay = 0;
    while (this._warmQueue.length) {
      const fn = this._warmQueue.shift();
      try {
        fn();
      } catch {
        /* fallback to first-use compilation */
      }
    }
    this._finalizePrograms(Infinity, Infinity, true);
  }

  get inGarden() {
    return this.state === 'preroll' || this.state === 'garden' || this.state === 'morning' || (this.state === 'blink' && !this.inMicro);
  }

  clockNow() {
    return performance.now() / 1000;
  }

  // A caption for a sound (story §4.2: every sound that is not speech has one), whoever plays it,
  // and whether or not sound is on.
  caption(text, seconds = 2.6) {
    if (this.captions) this.ui.caption(text, this.clockNow(), seconds);
  }

  // ---------------------------------------------------------------------------- stage swap
  saveLens() {
    const u = this.look?.lens?.uniforms;
    if (!u) return null;
    return { lift: u.uLift.value.clone(), amount: u.uLiftAmount.value, warmth: u.uWarmth.value, contrast: u.uContrast.value, saturation: u.uSaturation.value, clarity: u.uClarity.value };
  }

  enterGarden() {
    const { scenePass, front } = this.look;
    scenePass.scene = this.garden.scene;
    scenePass.camera = this.garden.camera;
    if (this.cellPass) this.cellPass.enabled = false;
    if (front) front.enabled = false;
    this.garden.pass.enabled = true;
    this.inMicro = false;
    // The Garden's grade: clear and luminous (the user's request 9: sharp, never hazy). The deepest
    // shadows only just lean toward the dawn's lilac; a firmer S-curve and a little more purity give
    // the leaf a real range from deep creases to silvered ridges, the beads true highlights.
    const u = this.look.lens?.uniforms;
    if (u) {
      u.uLift.value.set(0.5, 0.47, 0.66);
      u.uLiftAmount.value = 0.015;
      u.uWarmth.value = 0.02;
      u.uContrast.value = 0.24;
      u.uSaturation.value = 0.2;
      u.uClarity.value = 0.8;
    }
  }

  enterMicro() {
    const { scenePass, front } = this.look;
    scenePass.scene = this.scene;
    scenePass.camera = this.camera;
    if (this.cellPass) this.cellPass.enabled = true;
    if (front) front.enabled = true;
    this.garden.pass.enabled = false;
    this.inMicro = true;
    const u = this.look.lens?.uniforms;
    if (u && this.lensSaved) {
      u.uLift.value.copy(this.lensSaved.lift);
      u.uLiftAmount.value = this.lensSaved.amount;
      u.uWarmth.value = this.lensSaved.warmth;
      u.uContrast.value = this.lensSaved.contrast;
      u.uSaturation.value = this.lensSaved.saturation;
      u.uClarity.value = this.lensSaved.clarity;
    }
  }

  // ------------------------------------------------------------------------------ input
  bindInput() {
    const ndc = (e) => this.cursor.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    this.on = {
      move: (e) => {
        ndc(e);
        if (this.state === 'garden') {
          if (this.t >= T.control && !this.diveAt) {
            this.cursorMoved = true;
            this.lastInput = this.t;
          }
        }
        if (this.state === 'micro' && e.buttons) {
          this.dragging = true;
          this.lookedAround = true;
        }
      },
      // Only activation-triggering input may start sound (MDN, 'User activation'): a mouse's
      // pointerdown, a touch or pen's pointerup, a key other than Escape. Any later one retries a
      // context the browser still holds suspended.
      down: (e) => {
        if (this.state === 'preroll') {
          if (e.pointerType === 'mouse') this.gesture();
          return;
        }
        if (e.pointerType === 'mouse') this.wake();
        ndc(e);
        if (this.state === 'garden' && e.button === 0 && this.t >= T.control) this.requestDive('click');
      },
      up: (e) => {
        this.dragging = false;
        if (e.pointerType !== 'mouse') {
          if (this.state === 'preroll') this.gesture();
          else this.wake();
        }
      },
      wheel: (e) => {
        if (this.state === 'preroll' || this.state === 'done') return;
        e.preventDefault();
        // The First Morning (and a blink) is watched, not steered: a scroll there is not saved up for
        // the hub's first frame.
        if (this.state === 'morning' || this.state === 'blink') return;
        // ...nor is one during the loupe's arrival, before the lens is in your hand (0:08).
        if (this.state === 'garden' && this.t < T.control) return;
        const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
        this.wheel += clamp(dy, -300, 300);
        if (this.state === 'garden' && this.t >= T.control) this.lastInput = this.t;
      },
      keydown: (e) => {
        if (this.state === 'preroll') {
          if (e.code === 'Escape' || e.code === 'KeyM') return; // Escape cannot start sound; M toggles mute without launching
          // A bare modifier (switching windows, a shortcut) is not "press any key".
          if (['Shift', 'Control', 'Alt', 'Meta', 'OS', 'CapsLock', 'AltGraph'].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
          if (e.code === 'KeyC') this.setCaptions(true);
          if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') e.preventDefault();
          return this.gesture();
        }
        if (this.state === 'done') return;
        if (e.code !== 'Escape') this.wake();
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
          e.preventDefault();
        }
        this.keys.add(e.code);
        if (e.code === 'KeyC' && !e.repeat) this.setCaptions(!this.captions);
        if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && this.state === 'garden' && this.t >= T.control && !this.diveAt) {
          this.requestDive('key');
        }
      },
      keyup: (e) => this.keys.delete(e.code),
      blur: () => this.keys.clear(),
    };
    addEventListener('pointermove', this.on.move);
    addEventListener('pointerdown', this.on.down);
    addEventListener('pointerup', this.on.up);
    addEventListener('wheel', this.on.wheel, { passive: false });
    addEventListener('keydown', this.on.keydown);
    addEventListener('keyup', this.on.keyup);
    addEventListener('blur', this.on.blur);
  }

  unbindInput() {
    removeEventListener('pointermove', this.on.move);
    removeEventListener('pointerdown', this.on.down);
    removeEventListener('pointerup', this.on.up);
    removeEventListener('wheel', this.on.wheel);
    removeEventListener('keydown', this.on.keydown);
    removeEventListener('keyup', this.on.keyup);
    removeEventListener('blur', this.on.blur);
  }

  setCaptions(on) {
    this.captions = on;
    try {
      localStorage.setItem(CAPTIONS, on ? '1' : '0');
    } catch {
      /* storage blocked */
    }
    if (!on) this.ui.hideCaptions();
  }

  // A later gesture: if the browser still holds the sound suspended, try again inside it.
  wake() {
    if (this.audio.ctx?.state === 'suspended') this.audio.ctx.resume?.();
  }

  // The pre-roll's click or key: resumes the audio inside the gesture and starts 0:00.
  gesture() {
    if (this.state !== 'preroll') return;
    this.audio.resume();
    this.ui.pre.style.opacity = '0';
    setTimeout(() => this.ui.showPre(false), 500);
    this.start();
  }

  start() {
    if (this.state !== 'preroll') return;
    this.state = this.morning ? 'morning' : 'garden';
    this.t = 0;
    this.prevAudio?.retire?.(1.2);
    this.prevAudio = null;
    this.morning?.start();
  }

  // The First Morning has ended (or was skipped): the hub, lens in hand, as the first launch has it
  // at 0:08. The hub's own clock takes over from there (the pictogram, the dive by itself).
  toHub() {
    this.morning?.end();
    const g = this.garden;
    const h = this.hub;
    this.state = 'garden';
    this.t = T.control;
    h.loupe.set(0, 0, 0);
    h.vel.set(0, 0);
    h.d = h.dGoal = LOUPE.rest;
    h.following = false;
    h.parallax.set(0, 0);
    g.loupeOn = true;
    g.skyOcc = 1;
    g.schlieren = 0.5;
    this.timeScale = 1;
    // Nothing from the morning carries into the hub: no saved-up scroll, and an Escape held across
    // the morning's end has to be let go before it can skip again (it would skip the run select).
    this.wheel = 0;
    this.skipHold = 0;
    this.skipLatch = this.keys.has('Escape') || !!this.pad?.back;
    for (const c of this.cues) if (c.clock === 'morning') c.done = true;
    this.onHub?.(this);
  }

  // Gamepad: left stick steers the glass, the triggers raise and lower it, A dives, B (held) skips.
  pollGamepad() {
    const pads = navigator.getGamepads?.();
    let p = null;
    if (pads) for (let i = 0; i < pads.length; i++) if (pads[i]?.connected) { p = pads[i]; break; }
    if (!p) return null;
    const b = (i) => p.buttons[i]?.value ?? 0;
    const dead = (v) => (Math.abs(v) < 0.15 ? 0 : v);
    const o = (this.padState ??= {});
    o.x = dead(p.axes[0] ?? 0);
    o.y = dead(p.axes[1] ?? 0);
    o.lt = b(6);
    o.rt = b(7);
    o.a = b(0) > 0.5;
    o.back = b(1) > 0.5;
    return o;
  }

  // ------------------------------------------------------------------------- the cue sheet
  // Sounds and beats on the timeline. clock: 'open' (from 0:00), 'dive' (from diveAt), 'micro' (from
  // MicroIntro.start()). `cap` is the cue's caption [text, seconds]: captions run whoever plays the
  // sound (a MicroIntro that owns its sound still gets the director's captions for it). Exported as
  // `intro.cues` (the audio animatic's cue sheet).
  buildCues() {
    const a = this.audio;
    const cue = (clock, at, name, fn, cap = null) => ({ clock, at, name, fn, cap, done: false });
    return [
      // Sound before image: the bird goes straight to the bed's filter (the bed itself comes up at 3.6 s).
      cue('open', 1.0, 'blackbird, distant', () => a.bird(0, { kind: 'blackbird', level: 0.05, pan: -0.55, dest: a.bedFilter }), ['[a bird]', 2.4]),
      cue('open', 1.6, 'breath: unsteady', () => a.setBreathing('unsteady')),
      cue('open', 2.6, 'a sniff', () => a.breath('sniff', 0, { level: 0.12 }), ['[someone crying quietly]', 3]),
      cue('open', 3.2, 'glass A (the motif: A)', () => a.glassA(0, { level: 0.07 }), ['[a wet glass rings]', 2.6]),
      cue('open', 3.6, 'garden bed in', () => a.gardenIn(4)),
      cue('open', T.click, 'a fingernail clicks on brass', () => a.click(), ['[a fingernail taps brass]', 1.8]),
      cue('open', T.steady, 'breath steadies; the exhale is the motif U', () => {
        a.setBreathing('steady');
        a.breath('u', 0, { dur: 2.4, level: 0.07 });
      }, ['[a long breath out; the breathing steadies]', 3]),
      cue('open', 7.3, 'the glass settles into a drone on A', () => a.droneIn(0.035, 4), ['[a low glass hum]', 2.6]),
      // Glass G (the motif's G) sounds on the dive input itself, see requestDive(); listed for the sheet.
      cue('dive', 0, 'glass G (on the dive input: A-U-G, start)', () => {}),
      cue('dive', 3.2, 'birdsong slows', () => {}, ['[birdsong slows into long moans]', 3]),
      cue('dive', 6.0, 'a fine hiss rises', () => {}, ['[a fine, granular hiss]', 2.5]),
      cue('dive', 8.0, 'the breath stretches into a tide', () => a.tideIn(2.5, 0.45), ['[the breath slows into a tide]', 2.8]),
      cue('micro', 3.0, 'walled rods: thin glass harmonics', () => a.rodsIn(6), ['[thin glass tones]', 2.6]),
      ...[6.6, 7.6, 8.8, 9.9, 11.0].map((at, i) => cue('micro', at, `rod ${i + 1} fades`, () => a.rodOut(i + 1))),
      cue('micro', 8.0, 'the wall splits: the hero’s wobble', () => a.heroWobble(), ['[a soft, warm wobble]', 2.6]),
    ];
  }

  runCues() {
    for (const c of this.cues) {
      if (c.done) continue;
      const clock = c.clock === 'open' ? this.t : c.clock === 'morning' ? (this.state === 'morning' ? this.t : -1) : c.clock === 'dive' ? (this.diveAt != null && this.t >= this.diveAt ? this.td : -1) : this.state === 'micro' ? this.tm : -1;
      if (clock >= c.at) {
        c.done = true;
        // A MicroIntro that owns its sound plays the micro cues itself; their captions stay here.
        if (!(c.clock === 'micro' && this.microOwnsSound)) c.fn(this);
        if (c.cap && !(c.clock === 'micro' && this.microCaptions)) this.caption(...c.cap);
      }
    }
  }

  // The cue sheet as plain data.
  cueSheet() {
    return this.cues.map(({ clock, at, name }) => ({ clock, at, name }));
  }

  // ------------------------------------------------------------------------------ frame
  // Called by the game loop every frame while `active`. Steps the timeline, then draws what the
  // composer's frame needs from the Garden.
  //
  // The opening keeps time by the wall clock, not by the game's `real` (which main.js clamps to
  // 1/20 s): on a machine that draws the Garden at 12 fps the opening still lands at 0:46 and the
  // sound (on the audio clock) stays with the picture. Only a long gap (a hidden tab) is clamped,
  // to 0.25 s. Headless renders (?frames) keep the caller's fixed step.
  update(real) {
    let dt = real;
    if (!this.headless) {
      const now = performance.now() / 1000;
      dt = this.wallLast == null ? real : clamp(now - this.wallLast, 0, 0.25);
      this.wallLast = now;
    }
    this.step(Math.min(dt, 0.25));
    this.drawGate();
    // Drain 1-4 warmup steps per frame, then finalize compiled WebGLPrograms (onFirstUse uniform/
    // attribute reflection) while hidden/idle so no object stalls on its first visible frame.
    if (this.state !== 'done') {
      if (this._warmQueue.length) {
        if (this.state === 'preroll' || !this.drawing) {
          this._stepWarmQueue(8, 4);
        } else if (this.state === 'garden' && this.diveAt != null) {
          this._stepWarmQueue(5, 2);
        } else if (this.state === 'garden' || this.state === 'morning') {
          this._stepWarmQueue(3, 1);
        } else if (this.state === 'micro' && this.tm > 0.8) {
          this._stepWarmQueue(3, 1);
        }
      } else {
        const progs = this.renderer?.info?.programs;
        if (Array.isArray(progs) && progs.length > this._lastProgCount) {
          this._needsFinalize = true;
        }
        if (this._needsFinalize) {
          if (this.state === 'preroll' || !this.drawing) {
            // Never force-block on unready programs during preroll/dawn veil; let parallel compiles
            // finish on background threads so the veil animation never freezes.
            this._finalizePrograms(8, 4, false);
          } else if (this.state === 'garden' && this.diveAt != null) {
            this._finalizePrograms(4, 2, false);
          } else if (this.state === 'garden' || this.state === 'morning') {
            this._finalizePrograms(3, 2, false);
          } else if (this.state === 'micro' && this.tm > 0.8) {
            this._finalizePrograms(4, 2, false);
          }
        }
      }
    }
    if (this.inGarden && this.state !== 'done' && this.drawing) {
      const g = this.garden;
      g.prerender(this.renderer);
      // In the blurred push the Garden draws its mid layer at half size itself.
      this.look.scenePass.scene = g.useMidLow ? g.emptyScene : g.scene;
    }
  }

  // While the pre-roll or the veil hides the image entirely (0:00 to 0:04), nothing of the Garden is
  // drawn: no far layer, no glass, no scene pass, no bloom; the veil draws the dawn on its own.
  drawGate() {
    if (!this.garden || !this.veil) return;
    const hidden = this.state === 'preroll' || ((this.state === 'garden' || this.state === 'morning') && this.veil.uniforms.uReveal.value <= 0 && this.veil.uniforms.uHold.value <= 0);
    if (hidden === !this.drawing) return;
    this.drawing = !hidden;
    const L = this.look;
    if (hidden) {
      this.gated = { scene: L.scenePass.enabled, bloom: L.bloom?.enabled };
      L.scenePass.enabled = false;
      if (L.bloom) L.bloom.enabled = false;
      this.garden.pass.enabled = false;
    } else if (this.gated) {
      L.scenePass.enabled = this.gated.scene;
      if (L.bloom) L.bloom.enabled = this.gated.bloom;
      this.garden.pass.enabled = this.inGarden;
      this.gated = null;
    }
  }

  // The timeline alone (no drawing): also used to seek.
  step(real) {
    if (this.state === 'done' || !this.garden || !this.veil) return;
    real = Math.min(real, 0.25);
    const size = this.renderer.getDrawingBufferSize(_v2);
    if (size.x !== this.garden.size.x || size.y !== this.garden.size.y) this.garden.setSize(size.x, size.y);
    if (this.state === 'preroll') {
      // Black until the gesture; the Garden waits at its first frame.
      this.veil.uniforms.uGrad.value = 0;
      this.veil.uniforms.uReveal.value = 0;
      this.veil.uniforms.uPoint.value = 0;
      this.stepGarden(0);
      return;
    }
    this.t += real;
    this.elapsed += real;
    this.pad = this.pollGamepad();
    this.audio.tick();
    this.ui.tickCaption(this.clockNow());
    this.stepSkip(real);
    if (this.state === 'blink') return this.stepBlink(real);
    if (this.state === 'replay') return this.stepReplayOut(real);
    this.runCues();
    if (this.state === 'morning') return this.stepMorning(real);
    if (this.state === 'garden') this.stepGarden(real);
    else if (this.state === 'micro') this.stepMicro(real);
    if (this.state === 'done' || !this.veil) return;
    this.stepVeil(real);
  }

  // ---------------------------------------------------------------------- The First Morning
  // The morning drives the Garden, the camera and the veil itself; at its end the hub takes over.
  stepMorning(real) {
    const m = this.morning;
    m.step(real);
    this.timeScale = m.timeScale;
    if (m.done) this.toHub();
  }

  // ----------------------------------------------------------------------------- Garden
  stepGarden(real) {
    const g = this.garden;
    const t = this.t;
    // The dawn brightens as the image opens.
    g.expo = 0.86 + 0.36 * smooth(T.reveal, 7.5, t);
    if (this.diveAt == null || t < this.diveAt) this.stepHub(real);
    if (this.diveAt != null) this.stepDive(real);
    g.update(real);
    if (this.diveAt == null) this.hubAfter(real);
    this.updateBar();
  }

  eyeFromParallax(out) {
    const p = this.hub.parallax;
    const yaw = THREE.MathUtils.degToRad(2) * p.x;
    const pitch = THREE.MathUtils.degToRad(2) * p.y;
    out.set(-Math.sin(yaw) * EYE_H, Math.cos(yaw) * Math.cos(pitch) * EYE_H, Math.sin(pitch) * EYE_H).add(B);
    return out;
  }

  // Shot 0 and shot 4: the arrival, then the hub under the player's hand.
  stepHub(real) {
    const g = this.garden;
    const h = this.hub;
    const t = this.t;
    const pad = this.pad;
    // Parallax from 0:05: the cursor tilts the eye by up to 2 degrees.
    const pg = t >= T.parallax ? this.cursor : _zero;
    h.parallax.lerp(pg, ease(real, 0.45));
    const cam = g.camera;
    this.eyeFromParallax(cam.position);
    cam.up.set(0, 0, 1);
    cam.lookAt(B);
    cam.updateMatrixWorld();
    const H = cam.position.y - B.y;

    // The arrival: the glass slides in from the bottom edge, held by the fingertips, and settles
    // over the tear bead; the child leans in and the sky dims by 15%.
    const s = smoother((t - T.loupeIn) / (T.loupeSettle - T.loupeIn));
    g.loupeOn = t >= T.loupeIn - 0.05;
    g.skyOcc = s;
    if (t < T.control) {
      const from = _a.set(-14, 34, -112);
      const via = _b.set(-6, 20, -38);
      const to = _c.set(0, LOUPE.rest, 0);
      // A quadratic path, settling with a small overshoot of the hand.
      const u = s;
      _d.copy(from).multiplyScalar((1 - u) * (1 - u)).addScaledVector(via, 2 * u * (1 - u)).addScaledVector(to, u * u);
      _d.y += Math.sin(clamp((t - 6.6) / 0.9, 0, 1) * Math.PI) * 0.8;
      h.loupe.set(_d.x, 0, _d.z);
      h.d = _d.y;
      h.dGoal = LOUPE.rest;
    } else if (!this.diveAt) {
      // Keyboard loupe steering (WASD / Arrow keys) & thin-lens focus height (Q/E or =/-),
      // plus mouse cursor follow, wheel focus, and gamepad controls.
      const keys = this.keys;
      const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const ky = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const kf = (keys.has('KeyE') || keys.has('Equal') || keys.has('NumpadAdd') ? 1 : 0)
               - (keys.has('KeyQ') || keys.has('Minus') || keys.has('NumpadSubtract') ? 1 : 0);

      if (this.cursorMoved) h.following = true;
      if (kx || ky) {
        h.following = false;
        this.cursorMoved = false;
        const len = Math.hypot(kx, ky) || 1;
        // Garden frame: +x is screen left, +z is screen up -> right moves -x, up moves +z.
        const targetVx = (-kx / len) * 34;
        const targetVz = (ky / len) * 34;
        const kVel = ease(real, 0.08);
        h.vel.x += (targetVx - h.vel.x) * kVel;
        h.vel.y += (targetVz - h.vel.y) * kVel;
        h.loupe.x += h.vel.x * real;
        h.loupe.z += h.vel.y * real;
        // Subtle head parallax following keyboard exploration when pointer is idle.
        this.cursor.set(clamp(-h.loupe.x / 46, -1, 1) * 0.55, clamp(h.loupe.z / 46, -1, 1) * 0.55);
        this.lastInput = t;
      } else if (pad && (pad.x || pad.y)) {
        h.following = false;
        this.cursorMoved = false;
        h.vel.set(-pad.x * 40, -pad.y * 40);
        h.loupe.x += h.vel.x * real;
        h.loupe.z += h.vel.y * real;
        this.lastInput = t;
      } else if (h.following) {
        // Where the cursor meets the bead's plane.
        _ray.setFromCamera(this.cursor, cam);
        const k = (B.y - _ray.ray.origin.y) / _ray.ray.direction.y;
        const px = _ray.ray.origin.x + _ray.ray.direction.x * k;
        const pz = _ray.ray.origin.z + _ray.ray.direction.z * k;
        // A critically damped spring, about a quarter second (substepped: stable at any frame rate).
        const w = 13;
        const n = Math.max(1, Math.ceil(real / (1 / 120)));
        const dt = real / n;
        for (let k = 0; k < n; k++) {
          const ax = w * w * (px - h.loupe.x) - 2 * w * h.vel.x;
          const az = w * w * (pz - h.loupe.z) - 2 * w * h.vel.y;
          h.vel.x += ax * dt;
          h.vel.y += az * dt;
          h.loupe.x += h.vel.x * dt;
          h.loupe.z += h.vel.y * dt;
        }
      } else {
        // Smooth viscous deceleration after releasing keyboard/gamepad steering.
        const damp = Math.exp(-real / 0.08);
        h.vel.multiplyScalar(damp);
        h.loupe.x += h.vel.x * real;
        h.loupe.z += h.vel.y * real;
      }
      const r = Math.hypot(h.loupe.x, h.loupe.z);
      if (r > 46) h.loupe.multiplyScalar(46 / r);
      if (this.wheel) {
        h.dGoal = clamp(h.dGoal + this.wheel * 0.012, LOUPE.min, LOUPE.max);
        this.wheel = 0;
      }
      if (kf) {
        h.dGoal = clamp(h.dGoal + kf * 24 * real, LOUPE.min, LOUPE.max);
        this.lastInput = t;
      }
      if (pad) {
        const tr = pad.rt - pad.lt;
        if (Math.abs(tr) > 0.05) {
          h.dGoal = clamp(h.dGoal + tr * 14 * real, LOUPE.min, LOUPE.max);
          this.lastInput = t;
        }
        if (pad.a) this.requestDive('pad');
      }
      h.d += (h.dGoal - h.d) * ease(real, 0.12);
      // A felt thock as the glass starts to move.
      const speed = h.vel.length();
      if (speed > 20 && !h.moving && t - h.lastThock > 0.4) {
        this.audio.thock();
        h.lastThock = t;
      }
      h.moving = speed > 8;
    }
    // Keep the glass above the blade, with a hand's faint tremor.
    h.tremor += real;
    const floor = leafHeight(h.loupe.x, h.loupe.z) + 4.5;
    const tr = 0.12;
    g.loupePos.set(
      h.loupe.x + tr * Math.sin(h.tremor * 2.3) * 0.8,
      Math.max(B.y + h.d, floor) + tr * Math.sin(h.tremor * 1.7 + 1),
      h.loupe.z + tr * Math.sin(h.tremor * 1.9 + 2),
    );
    g.portalM = null;
    g.focusBlur = null;
    g.glass.on = 0;

    // Focus: on the bead; on the glass while it comes in (so its engraving reads as it glints),
    // then through it, back to the bead.
    const zBead = H - BEAD_R;
    const zLoupe = cam.position.distanceTo(g.loupePos);
    const pull = smooth(5.35, 6.0, t) * (1 - smooth(7.25, 7.95, t));
    g.focus = zBead + (zLoupe - zBead) * pull;
    // The mid layer's own defocus when the eye is on the glass (px at 1080p).
    const coc1080 = g.pupil * (1080 / (2 * TAN)) * Math.abs(1 / zBead - 1 / g.focus);
    g.midSigma = coc1080 / 2.4;
    g.glint = clamp((t - T.glint) / 1.0, 0, 1);
    g.schlieren = 0.5;
  }

  // After the Garden's optics are computed: the focus whisper, the alignment ting, the pictogram,
  // and when the dive begins by itself.
  hubAfter(real) {
    const g = this.garden;
    const h = this.hub;
    const t = this.t;
    if (t < T.control) return;
    const o = g.optics;
    const blur = o.blurPx;
    const activity = clamp(Math.abs(blur - h.lastBlur) / Math.max(real, 1e-3) / 30, 0, 1);
    h.lastBlur = blur;
    this.audio.focusWhisper(clamp(blur / 14, 0, 1), activity);
    // A bead held centred and sharp for 0.8 s: eye, glass and drop on one axis.
    const i = g.beadInGlass();
    if (i >= 0 && g.beadCentred(i) && blur < 1.5) {
      h.aligned += real;
      if (h.aligned >= 0.8 && h.alignedBead !== i) {
        this.audio.ting();
        h.alignedBead = i;
        h.rim = 1;
        h.rimBead = i;
      }
    } else {
      h.aligned = 0;
      if (h.alignedBead != null && (i !== h.alignedBead || !g.beadCentred(h.alignedBead))) h.alignedBead = null;
    }
    if (h.rim > 0) {
      g.setRim(h.rimBead, h.rim);
      h.rim = Math.max(0, h.rim - real * 0.35);
      if (h.rim === 0) g.setRim(h.rimBead, 0);
    }
    // 0:12: a faint pictogram beside the rim, if nothing has happened.
    const idle = this.lastInput < 0;
    const showPicto = idle && t >= T.pictogram;
    const css = this.cssOf(o.discC, _css);
    const rCss = (o.discR / g.size.y) * innerHeight;
    this.ui.setPicto(showPicto, css.x + rCss + 30, css.y);
    // The dive by itself: 0:17 with no input; otherwise after 9 s of rest, and at 0:38 at the latest.
    const due = idle ? T.autoDive : Math.min(T.hubLimit, Math.max(T.autoDive, this.lastInput + 9));
    if (t >= due && this.autoDive !== false) this.requestDive('auto');
  }

  cssOf(px, out = new THREE.Vector2()) {
    const g = this.garden;
    return out.set((px.x / g.size.x) * innerWidth, (1 - px.y / g.size.y) * innerHeight);
  }

  requestDive(source) {
    if (this.diveAt != null || this.state !== 'garden' || this.diveTaken) return;
    // A caller that runs its own dive (the run select's) takes it over here; the hub holds.
    if (this.onDive && this.onDive(source, this) === true) {
      this.diveTaken = true;
      this.ui.setPicto(false);
      this.audio.focusWhisper(0, 0);
      return;
    }
    const h = this.hub;
    this.diveSource = source;
    // The dive itself sounds glass G: A-U-G, start. The focus whisper stops with the hub.
    this.audio.glassG(0, { level: 0.11 });
    this.caption('[a second glass note]');
    this.audio.focusWhisper(0, 0);
    this.ui.setPicto(false);
    // If the glass is over another bead, the child's hand takes it back to the tear bead first.
    const off = Math.hypot(h.loupe.x, h.loupe.z) > 1.5 || Math.abs(h.d - LOUPE.rest) > 1.5;
    this.glide = { from: h.loupe.clone(), d: h.d, dur: off ? 0.6 : 0, t0: this.t };
    this.diveAt = this.t + this.glide.dur;
    this.td = 0;
    this.dive = { H0: null, d0: LOUPE.rest, swapR: null, rmStage: 0 };
  }

  // Shot 5 in the Garden: sink to the glass, swap to the equivalent camera, the push, the skin, the
  // crossing.
  stepDive(real) {
    const g = this.garden;
    const h = this.hub;
    const t = this.t;
    const cam = g.camera;
    if (t < this.diveAt) {
      // The hand glides back to the tear bead.
      const u = smoother((t - this.glide.t0) / Math.max(this.glide.dur, 1e-3));
      h.loupe.copy(this.glide.from).multiplyScalar(1 - u);
      h.d = this.glide.d + (LOUPE.rest - this.glide.d) * u;
      g.loupePos.set(h.loupe.x, B.y + h.d, h.loupe.z);
      return;
    }
    // W, Up, Space, Enter, scroll or a trigger hurries the dive, never past four times the authored pace.
    const pad = this.pad;
    const want = this.replay || this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.keys.has('Space') || this.keys.has('Enter') || this.wheel > 0 || (pad && pad.rt > 0.3) ? 4 : 1;
    this.wheel = 0;
    // The replay dive runs at the fastest pace throughout: about 3 s from the hub to the crossing.
    if (this.replay) this.diveRate = 4;
    else this.diveRate += (want - this.diveRate) * ease(real, want > this.diveRate ? 0.5 : 1.2);
    if (this.reducedMotion) return this.stepDiveReduced(real);
    this.td += real * (this.td < DIVE.skin ? this.diveRate : 1);
    const td = this.td;
    const d = this.dive;
    if (d.H0 == null) d.H0 = cam.position.y - B.y;
    h.parallax.multiplyScalar(1 - ease(real, 0.8));

    if (td < DIVE.sink) {
      // (a) The eye sinks along the eye-glass-drop axis until the disc fills the frame; the hand
      // brings the glass down with it, keeping the bead in focus.
      const p = smoother(td / DIVE.sink);
      const H = logLerp(d.H0, H_END, p);
      const dd = LOUPE.rest + (D_END - LOUPE.rest) * smooth(0.0, 1.0, p);
      this.eyeFromParallax(cam.position);
      cam.position.sub(B).normalize().multiplyScalar(H).add(B);
      cam.up.set(0, 0, 1);
      cam.lookAt(B);
      cam.updateMatrixWorld();
      g.loupeOn = true;
      g.loupePos.set(h.loupe.x, B.y + dd, h.loupe.z);
      // The magnification eases to 1 as the eye reaches the glass (the swap must be invisible).
      const Mphys = this.physM(H, dd);
      g.portalM = Mphys + (1 - Mphys) * smooth(0.55, 1.0, p);
      g.focusBlur = 0;
      g.focus = H - BEAD_R;
      g.midSigma = 0;
      g.glass.on = 0;
      g.skin = 0;
      this.frameH = (2 * H * TAN) / Math.abs(g.portalM);
    } else {
      // (b) The swap: the glass is at the eye; from now on GlassPass draws its barrel distortion,
      // fringing and blur over the whole frame. (c) The push, about 3 s per decade.
      if (d.swapR == null) {
        g.update(0);
        d.swapR = g.optics.discR;
      }
      g.loupeOn = false;
      g.portalM = null;
      let gap;
      if (td < DIVE.push) gap = logLerp(SKIN.start, SKIN.end, (td - DIVE.sink) / (DIVE.push - DIVE.sink));
      else {
        // The last approach leaves the push at the push's own pace and settles onto the skin (a
        // monotone Hermite ease-out), so the frame keeps sinking into the blur instead of stopping
        // dead at the push's end and creeping for two seconds.
        const u = clamp((td - DIVE.push) / (DIVE.cross - DIVE.push), 0, 1);
        const m = Math.min(3, (Math.log(SKIN.start / SKIN.end) / (DIVE.push - DIVE.sink)) * (DIVE.cross - DIVE.push) / Math.log(SKIN.end / SKIN.last));
        gap = logLerp(SKIN.end, SKIN.last, (u * u * u - 2 * u * u + u) * m + (3 - 2 * u) * u * u);
      }
      // A slow turn over the whole push, so the leaf below swims rather than slides, and a slow
      // swing of the axis onto the crown's glow side (see PUSH).
      const spin = 0.12 * smooth(DIVE.sink, DIVE.cross, td);
      this.pushPose(cam, gap, PUSH.tilt * smooth(DIVE.sink, DIVE.sink + 3.2, td), spin);
      g.focus = gap;
      const hFrame = 2 * gap * TAN; // mm at the skin
      // The honest limit: the glass resolves about 10 µm (the eye's 0.1 mm over 10).
      const blurPx = Math.min((0.5 * 0.01 * 1080) / hFrame, 40);
      g.midSigma = blurPx / 2.2;
      // The softness stays luminous: the exposure lifts as the glass gives up, so the blur reads
      // as pearl rather than murk.
      g.expo = 1.22 * (1 + 0.24 * smooth(10, 36, blurPx));
      g.glass.on = 1;
      g.glass.discR = d.swapR;
      g.glass.barrel = 0.08;
      g.glass.fringe = 0.012 + 0.02 * smooth(DIVE.sink, DIVE.push, td);
      // The skin, a curved mirror of sky holding the child's reflection; pressed against it, more so.
      g.mirror = smooth(DIVE.sink - 0.4, DIVE.sink + 1.0, td);
      // Inside the bead the salt's schlieren settle to a faint waver (the salt front is MicroIntro's).
      g.schlieren = 0.5 - 0.35 * smooth(3.2, 5.5, td);
      g.skin = smooth(7.2, 9.2, td);
      this.frameH = hFrame;
    }
    // The crossing: silky pearlescent sea-glass refraction bloom (capped at CROSS_FLASH_PEAK ~0.62).
    if (td >= DIVE.skin && this.state === 'garden') {
      const f = smooth(DIVE.skin, DIVE.cross, td);
      this.flash = CROSS_FLASH_PEAK * f;
      if (td >= DIVE.cross) this.cross();
    }
    this.audio.setScale(this.frameH * 1e-3);
  }

  // Reduced motion: three crossfades instead of the push (hub -> skin close-up -> 40 µm -> handoff).
  stepDiveReduced(real) {
    const g = this.garden;
    const d = this.dive;
    this.td += real;
    const cam = g.camera;
    if (d.rmStage === 0) {
      // Keep this frame (the hub) and cut on the next one.
      this.veil.capture();
      d.rmStage = 0.5;
      return;
    }
    if (d.rmStage === 0.5) {
      d.rmStage = 1;
      g.loupeOn = false;
      const gap = 0.4;
      this.pushPose(cam, gap, PUSH.tilt, 0.12);
      g.focus = gap;
      g.expo = 1.22 * 1.24;
      const hFrame = 2 * gap * TAN;
      g.midSigma = Math.min((0.5 * 0.01 * 1080) / hFrame, 40) / 2.2;
      g.glass.on = 1;
      g.glass.discR = g.size.y * 0.9;
      g.skin = 0.6;
      this.frameH = hFrame;
      this.audio.tideIn(2, 0.45);
      this.caption('[the breath slows into a tide]', 2.8);
    }
    this.veil.uniforms.uHold.value = Math.max(0, this.veil.uniforms.uHold.value - real / 1.0);
    this.audio.setScale(this.frameH * 1e-3);
    if (this.td >= 3.4 && d.rmStage === 1) {
      this.veil.capture();
      d.rmStage = 2;
    } else if (d.rmStage === 2 && this.state === 'garden') this.cross();
  }

  // The push's camera: on the line through the bead's centre at `tilt` from the zenith (toward
  // PUSH.az), `gap` mm above the skin, looking at the centre.
  pushPose(cam, gap, tilt, spin) {
    const n = _c.set(Math.sin(tilt) * Math.cos(PUSH.az), Math.cos(tilt), Math.sin(tilt) * Math.sin(PUSH.az));
    cam.position.copy(B).addScaledVector(n, BEAD_R + gap);
    cam.up.set(Math.sin(spin), 0, Math.cos(spin));
    cam.lookAt(B);
    cam.updateMatrixWorld();
  }

  physM(H, d) {
    const f = LOUPE.f;
    if (Math.abs(f - d) < 1e-3) return H / d;
    const m = f / (f - d);
    const M = (m * H) / (H + (m - 1) * d);
    return Number.isFinite(M) ? clamp(M, -30, 30) : 30;
  }

  _restoreSavedWorld() {
    const sw = this._savedWorld;
    if (!sw) return;
    if (this.camera) {
      this.camera.position.copy(sw.camPos);
      this.camera.quaternion.copy(sw.camQuat);
      this.camera.up.copy(sw.camUp);
      this.camera.near = sw.camNear;
      this.camera.far = sw.camFar;
      this.camera.updateProjectionMatrix();
    }
    if (this.controls && sw.target) {
      this.controls.target.copy(sw.target);
      this.controls.update();
    }
    if (this.hero?.group) {
      this.hero.group.position.copy(sw.heroPos);
      this.hero.group.quaternion.copy(sw.heroQuat);
      this.hero.group.scale.copy(sw.heroScale);
    }
  }

  // Under the meniscus: hand the micro part to MicroIntro with VeilPass carrying the pearlescent bloom.
  cross() {
    if (this.replay) return this.crossReplay();
    this.enterMicro();
    this.state = 'micro';
    this.tm = 0;
    const lf = this.look.lens?.uniforms?.uFlash;
    if (lf) lf.value = 0;
    if (this.veil) this.veil.uniforms.uFlash.value = this.reducedMotion ? 0 : CROSS_FLASH_PEAK;
    this.flash = 0;
    this.startMicro();
    this.micro.update?.(0, 0);
  }

  // The replay dive's crossing: no shot 6 and no first-launch scenes; under the pearlescent crossing
  // bloom the game returns (preserving live world pose when preserveWorld is true).
  crossReplay() {
    this.enterMicro();
    this.state = 'replay';
    this.tm = 0;
    this.flash = 0;
    const lf = this.look.lens?.uniforms?.uFlash;
    if (lf) lf.value = 0;
    if (this.veil) this.veil.uniforms.uFlash.value = this.reducedMotion ? 0 : CROSS_FLASH_PEAK;
    if (this.preserveWorld) {
      this._restoreSavedWorld();
    } else {
      try {
        this.micro.skip();
      } catch (err) {
        console.warn('Intro: MicroIntro.skip threw in the replay dive.', err);
      }
    }
    this.timeScale = 1;
    this.ui.setBar(false);
    this.audio.settle();
    if (!this.hudShown) {
      this.hudShown = true;
      this.hud?.show?.(true, 1.2);
    }
  }

  stepReplayOut(real) {
    this.tm += real;
    const f = this.reducedMotion ? 0 : CROSS_FLASH_PEAK * (1 - smooth(0, DIVE.flashDown, this.tm));
    const lf = this.look.lens?.uniforms?.uFlash;
    if (lf) lf.value = 0;
    if (this.veil) {
      this.veil.uniforms.uFlash.value = f;
      this.veil.uniforms.uTime.value = this.t;
    }
    if (this.tm >= DIVE.flashDown + 0.05) {
      if (this.veil) this.veil.uniforms.uFlash.value = 0;
      this.finish();
    }
  }

  startMicro() {
    if (this.audio.on && this.microOwnsSound) {
      this.micro.attachAudio(this.audio.ctx, this.audio.master, { verb: this.audio.verb });
    }
    this.micro.start();
  }

  // ----------------------------------------------------------------------------- micro
  stepMicro(real) {
    const m = this.micro;
    this.tm += real;
    try {
      m.update(real, this.tm);
    } catch (err) {
      // MicroIntro must never stop the opening: if its sound fails, take the sound back (the
      // director plays the micro cues itself) and finish the frame with no time step.
      if (!this.microError) console.warn('Intro: MicroIntro.update threw; its sound is detached.', err);
      this.microError = true;
      // Let its voices down before letting go of them, so none of them sounds on.
      try {
        m.audio?.stop?.(0.3);
      } catch {
        /* already gone */
      }
      m.audio = null;
      this.microOwnsSound = false;
      try {
        m.update(0, this.tm);
      } catch {
        /* the next frame tries again */
      }
    }
    this.timeScale = m.timeScale ?? 1;
    this.focus = m.focus ?? null;
    this.frameH = (m.frameHeight ?? 4.8) * 1e-3;
    this.audio.setScale(this.frameH * 1e-3);
    if (this.reducedMotion) this.veil.uniforms.uHold.value = Math.max(0, this.veil.uniforms.uHold.value - real / 1.0);
    // Sync early handoff if MicroIntro started the glide (via intentional swim key or gaze).
    if (m.glideAt != null && !this.handedOver) {
      this.handedOver = true;
      this.hudAt = m.glideAt + (m.hudDelay ?? 0.45);
    }
    // Resting the view on the soft cell hands over (only after a look around, and not mid-drag).
    if (m.canHandOver && !this.handedOver && this.lookedAround && !this.dragging) {
      this.gazeT = m.gazeOnHero?.(_zero) ? this.gazeT + real : 0;
      if (this.gazeT >= 0.8) {
        m.handOver();
        this.handedOver = true;
        this.hudAt = this.tm + (m.hudDelay ?? 0.45);
      }
    }
    if (!this.hudShown && (this.tm >= (this.hudAt ?? 17.45) || m.done)) this.showHud();
    this.stepFeeding();
    this.updateBar();
    if (m.done) this.finish();
  }

  // The hand-over's interface and sound are owned separately: the HUD by whoever shows it (MicroIntro
  // in its glide, or the director for a stand-in), the chord and ripple by whoever plays the micro
  // half's sound (the director too once it has taken the sound back). Either way the descent's own
  // sound (shimmer, hiss, rods, wobble) is let down here.
  showHud() {
    this.hudShown = true;
    this.hudShownAt = this.tm;
    if (!this.microOwnsHud) this.hud?.show?.(true, 1.2);
    if (!this.microOwnsSound) {
      this.audio.chord();
      this.audio.ripple();
      if (!this.microCaptions) this.caption('[a held chord]', 2.6);
    } else this.audio.quiet();
    this.revealFeeding();
  }

  // ------------------------------------------------------------------------- Feeding's things
  // The meshes Feeding shows in the water (its group if it has one; else its own meshes and each
  // food's mesh), settled by one update at rest and hidden. Returns what was held.
  holdFeeding(f) {
    if (!f) return null;
    try {
      f.update?.(0, { keys: new Set(), inspect: false });
    } catch (err) {
      console.warn('Intro: Feeding.update(0) threw while settling it.', err);
    }
    const held = [];
    const add = (o, grow) => {
      if (!o?.isObject3D || held.some((h) => h.obj === o)) return;
      held.push({ obj: o, visible: o.visible, scale: o.scale.clone(), grow });
    };
    if (f.group?.isObject3D) add(f.group, false);
    else {
      for (const v of Object.values(f)) if (v?.isMesh || v?.isPoints) add(v, false);
      for (const x of f.food ?? []) add(x?.mesh, true);
    }
    for (const h of held) h.obj.visible = false;
    return { held, at: null };
  }

  // Brings them back: the motes at once (a fine sprinkle), each food clump growing in over 0.8 s.
  revealFeeding() {
    if (!this.food || this.food.at != null) return;
    this.food.at = this.elapsed;
    for (const h of this.food.held) {
      h.obj.visible = h.visible;
      if (h.grow) h.obj.scale.setScalar(1e-4);
    }
  }

  stepFeeding() {
    const f = this.food;
    if (!f || f.at == null || f.done) return;
    const u = smoother((this.elapsed - f.at) / 0.8);
    for (const h of f.held) if (h.grow) h.obj.scale.copy(h.scale).multiplyScalar(Math.max(u, 1e-4));
    if (u >= 1) f.done = true;
  }

  // At the end everything Feeding showed is exactly as it was (the game loop takes it from there).
  restoreFeeding() {
    if (!this.food) return;
    for (const h of this.food.held) {
      h.obj.visible = h.visible;
      h.obj.scale.copy(h.scale);
    }
    this.food = null;
  }

  // --------------------------------------------------------------------------------- skip
  // Hold Escape (or B on a pad) for 1 s at any time: one blink, then shot 7's end state.
  stepSkip(real) {
    if (this.state === 'blink' || this.state === 'done' || this.state === 'replay') return;
    const pad = this.pad;
    let held = this.keys.has('Escape') || (pad && pad.back);
    // After skipping The First Morning, the same held key does not go on to skip the opening: it has
    // to be let go first.
    if (this.skipLatch) {
      if (!held) this.skipLatch = false;
      held = false;
    }
    this.skipHold = held ? this.skipHold + real : Math.max(0, this.skipHold - real * 3);
    let x = innerWidth / 2, y = innerHeight / 2, r = 46;
    if (this.state === 'garden' && this.garden.loupeOn) {
      const o = this.garden.optics;
      const c = this.cssOf(o.discC, _css);
      x = c.x;
      y = c.y;
      // On the brass bezel (its middle is 1.13 of the glass's radius).
      r = clamp((o.discR / this.garden.size.y) * innerHeight * 1.13, 40, innerHeight * 0.45);
    } else if (this.inMicro && this.hero?.group) {
      // In the drop the ring sits round the soft cell (story §5.3), once it is on screen.
      const cam = this.camera;
      const p = _a.copy(this.hero.group.position).project(cam);
      if (p.z < 1 && Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.9) {
        x = (p.x * 0.5 + 0.5) * innerWidth;
        y = (0.5 - p.y * 0.5) * innerHeight;
        const dist = Math.max(cam.position.distanceTo(this.hero.group.position), 0.05);
        const px = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
        r = clamp((1.9 / dist) * px, 40, innerHeight * 0.3);
      }
    }
    this.ui.setSkip(this.skipHold, x, y, r, this.inMicro);
    if (this.skipHold >= 1) {
      // Skipping The First Morning lands in the hub with the lens in hand (story §5.3).
      this.blinkTo = this.state === 'morning' ? 'hub' : 'game';
      this.state = 'blink';
      this.blinkT = 0;
      this.landed = false;
      this.skipHold = 0;
      this.ui.setSkip(0, x, y, r, this.inMicro);
    }
  }

  stepBlink(real) {
    this.blinkT += real;
    const b = this.blinkT;
    const u = this.veil.uniforms;
    u.uDim.value = b < 0.3 ? smooth(0, 0.3, b) : 1 - smooth(0.3, 0.8, b);
    u.uFlash.value = Math.max(0, u.uFlash.value - real * 3);
    if (this.blinkTo === 'hub') return this.stepBlinkHub(real);
    if (!this.landed && b >= 0.3) {
      this.landed = true;
      if (!this.inMicro) this.enterMicro();
      if (this.preserveWorld) this._restoreSavedWorld();
      else this.micro.skip();
      // Whatever the veil was doing (a skip in the first seconds), the blink comes up on the game.
      u.uGrad.value = 0;
      u.uPoint.value = 0;
      u.uReveal.value = 1;
      u.uHold.value = 0;
      this.flash = 0;
      if (this.look.lens?.uniforms?.uFlash) this.look.lens.uniforms.uFlash.value = 0;
      this.ui.setPicto(false);
      this.ui.setBar(false);
      this.timeScale = 1;
      this.audio.settle();
      if (!this.hudShown) {
        this.hudShown = true;
        this.hud?.show?.(true, 1.2);
      }
    }
    if (b >= 0.8) {
      u.uDim.value = 0;
      this.finish();
    }
  }

  // The First Morning skipped: one blink, and the hub comes up under it, lens in hand.
  stepBlinkHub(real) {
    const b = this.blinkT;
    const u = this.veil.uniforms;
    if (!this.landed && b >= 0.3) {
      this.landed = true;
      this.toHub();
      this.state = 'blink';
      this.skipLatch = true;
      u.uGrad.value = 1;
      u.uPoint.value = 0;
      u.uReveal.value = 1;
      u.uHold.value = 0;
      // The morning's sound comes to where the hub has it: the garden, steady breath, the drone.
      const a = this.audio;
      a.setSlow?.(0, 0.4);
      a.gardenIn(1);
      a.setBreathing('steady');
      a.droneIn(0.035, 2);
    }
    if (this.landed) this.stepGarden(real);
    if (b >= 0.8) {
      u.uDim.value = 0;
      this.state = 'garden';
    }
  }

  // ----------------------------------------------------------------------------- the veil
  stepVeil(real) {
    if (!this.veil) return;
    const u = this.veil.uniforms;
    const t = this.t;
    const lf = this.look.lens?.uniforms?.uFlash;
    if (this.state === 'garden') {
      u.uGrad.value = smooth(T.gradient, 2.6, t);
      u.uPoint.value = smooth(T.point, 3.3, t) * (1 - smooth(4.6, 6.0, t));
      u.uReveal.value = smoother((t - T.reveal) / 1.9);
      // The point sits on the tear bead's highlight.
      const g = this.garden;
      const p = g.toScreen(_a.copy(B).add(_b.set(0.85, 1.4, 1.1)));
      u.uPointPos.value.set(p.x / g.size.x, p.y / g.size.y);
      // Route pearlescent crossing bloom cleanly through VeilPass (keep LensPass uFlash at 0).
      if (lf) lf.value = 0;
      u.uFlash.value = this.flash ?? 0;
    } else if (this.state === 'micro') {
      u.uGrad.value = 0;
      u.uPoint.value = 0;
      u.uReveal.value = 1;
      const f = this.reducedMotion ? 0 : CROSS_FLASH_PEAK * (1 - smooth(0, DIVE.flashDown, this.tm));
      if (lf) lf.value = 0;
      u.uFlash.value = f;
    }
    if (this.reducedMotion) u.uFlash.value = 0;
    u.uTime.value = t;
  }

  // ------------------------------------------------------------------------ the scale bar
  // The largest power of ten no bigger than 0.3 of the frame's width; its true length on screen.
  // In the glide it settles onto the HUD's own 1 µm bar (same place, same length) and stays until
  // the HUD's bar has half faded in, so the stepping bar becomes the game's bar in place.
  updateBar() {
    const overlap = this.hudShown && this.inMicro && this.tm < (this.hudShownAt ?? 0) + 0.55;
    const show = this.diveAt != null && this.t >= this.diveAt + 0.6 && this.state !== 'done' && (!this.hudShown || overlap);
    const h = this.frameH; // mm
    if (!show || !(h > 0)) return this.ui.setBar(false);
    const w = h * (innerWidth / innerHeight);
    let len = Math.pow(10, Math.floor(Math.log10(0.3 * w) + 1e-9));
    // A little hysteresis, so a frame that rests near a decade doesn't flicker between two labels.
    const prev = this.barLen;
    if (prev && len < prev && 0.3 * w > 0.85 * prev) len = prev;
    this.barLen = len;
    const label = len >= 10 ? `${len / 10} cm` : len >= 1 ? `${len} mm` : `${Math.round(len * 1000)} µm`;
    let px = (len / h) * innerHeight;
    let x = innerWidth / 2, y = BAR_Y * innerHeight;
    const m = this.micro;
    if (this.inMicro && m?.glideAt != null && Math.abs(len - 1e-3) < 1e-9) {
      const glideSpan = Math.min(1.2, (m.glideLen ?? 1.6) * 0.75);
      const k = smoother((this.tm - m.glideAt) / Math.max(glideSpan, 0.4));
      const at = this.hudBarPlace();
      if (at && k > 0) {
        x += (at.x - x) * k;
        y += (at.y - y) * k;
        px += (at.z - px) * k;
      }
    }
    this.ui.setBar(true, label, px, x, y, !overlap, this.inMicro);
  }

  // Where the HUD's own 1 µm bar is on screen: (x, y) the middle of its line in CSS px, z its length.
  // A HUD that says so (barPlace(out)) is asked; otherwise it is read off the vitals ring's layout.
  hudBarPlace() {
    const hud = this.hud;
    if (typeof hud?.barPlace === 'function') return hud.barPlace(_bar);
    const k = hud?.k, box = hud?.bar?.material?.uniforms?.uBox?.value;
    if (!k || !box || !(k.upp > 0) || !Number.isFinite(k.cx)) return null;
    return _bar.set(k.cx, k.cy - box.y / k.upp, 1 / k.upp);
  }

  // Currently held key codes (Set<string>) preserved across handoff so Wave 3B / player can seed
  // movement keys held through the glide with zero Frame-1 dead zone.
  getHeldKeys() {
    return Array.from(this.keys);
  }

  // ------------------------------------------------------------------------------ handoff
  finish() {
    if (this.state === 'done') return;
    this.state = 'done';
    this.active = false;
    this.timeScale = 1;
    this.focus = null;
    if (this.look?.lens?.uniforms?.uFlash) this.look.lens.uniforms.uFlash.value = 0;
    if (!this.hudShown) this.showHud();
    this.restoreFeeding();
    if (!this.inMicro) this.enterMicro();
    if (this.preserveWorld) this._restoreSavedWorld();
    if (this.controls) this.controls.enabled = true;
    if (this.player && 'enabled' in this.player) {
      this.player.enabled = true;
      this.player.seedHeldKeys?.(this.keys);
    }
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      /* storage blocked */
    }
    this.audio.settle();
    const cb = this.onFinish;
    this.dispose({ defer: !this.headless });
    cb?.(this);
  }

  // Removes the Garden, its passes and the opening's interface; the scene is left as the game
  // expects it. When defer is true (normal handoff), passes & scene objects detach immediately
  // while heavy GPU buffer/texture disposals run across staggered idle ticks so Frame 1 of
  // gameplay never stalls. The audio stays (the tide carries on as the drop's ambience).
  dispose({ defer = false } = {}) {
    if (this.disposed) return;
    this.disposed = true;
    this._warmQueue.length = 0;
    for (let i = 0; i < this._disposeTimers.length; i++) clearTimeout(this._disposeTimers[i]);
    this._disposeTimers.length = 0;

    const c = this.composer;
    if (this.gated) {
      this.look.scenePass.enabled = this.gated.scene;
      if (this.look.bloom) this.look.bloom.enabled = this.gated.bloom;
      this.gated = null;
    }
    const morning = this.morning;
    this.morning = null;
    if (morning && !morning.ended) {
      try { morning.end(); } catch { /* ignore */ }
    }
    const garden = this.garden;
    const veil = this.veil;
    if (garden) {
      c.removePass?.(garden.pass);
      c.removePass?.(veil);
      this.garden = null;
      this.veil = null;
    }
    const micro = this.micro;
    this.micro = null;
    if (micro && !this.preserveWorld) {
      if (typeof micro.detach === 'function') micro.detach();
      else if (!defer) micro.dispose?.();
    }

    this.restoreFeeding();
    this.ui.dispose();
    this.unbindInput();

    const freeGarden = () => {
      try { garden?.dispose?.(); } catch { /* ignore */ }
      try { veil?.dispose?.(); } catch { /* ignore */ }
    };
    const freeMicro = () => {
      try {
        if (typeof micro?.disposeResources === 'function') micro.disposeResources();
        else micro?.dispose?.();
      } catch { /* ignore */ }
    };
    const freeMorning = () => {
      try { morning?.dispose?.(); } catch { /* ignore */ }
    };

    if (defer && typeof setTimeout === 'function') {
      const schedule = (fn, delay) => {
        const id = setTimeout(() => {
          const idx = this._disposeTimers.indexOf(id);
          if (idx >= 0) this._disposeTimers.splice(idx, 1);
          if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 250 });
          else fn();
        }, delay);
        this._disposeTimers.push(id);
      };
      schedule(freeGarden, 80);
      schedule(freeMicro, 180);
      if (morning) schedule(freeMorning, 280);
    } else {
      freeGarden();
      freeMicro();
      freeMorning();
    }
  }
}

const _v2 = new THREE.Vector2();
const _css = new THREE.Vector2();
const _bar = new THREE.Vector3();
const _zero = new THREE.Vector2(0, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _ray = new THREE.Raycaster();
const _warmOrtho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const _warmBounds = new THREE.Vector4();
