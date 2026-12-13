# Codon

A biology game about one bacterium and its genes, built with three.js.

You play as a soft, wall-less bacterium (an *E. coli* L-form, 1 × 2 µm) living inside a dew drop on a lady's mantle leaf. Every ray-marched cell is lit by the same live sun and sky as the water, its nucleoid strands and metabolic beads run in real time inside the body, and you evolve your genome as you swim, scan, shelter, fight, engulf, and divide through a real-time 24-hour cycle.

## 2026-12-13 — Etched Glass UI, 6-Direction Keyboard Flight, Cinema Optics & Generative Diurnal Score

Codon's visuals, controls, interface, and sound now run as one cohesive optical film instead of separate prototypes:

- **6-direction keyboard flight and smart actions.** Swim smoothly in all six directions (`W`/`S` forward and back-pedal without nose-turn stalls, `A`/`D` lateral strafe, `E`/`Q` or `Space`/`C` true vertical rise and sink), hold `Shift` (or right-click) for Proton Burst, orbit the camera with the `Arrow` keys, zoom with `=`/`-` (`PageUp`/`PageDown`), and recenter behind your cell with `0` or middle-click. `R` (or `Enter`) now acts as a context-aware primary key—engulfing food or weakened prey (hold and release inside the brass-gold contraction ring for a Clean Seal), latching a Type IV Pili Grapple, or locking an optical scan—while `V` taps to lock a scan hands-free, `U` stays dedicated to cell division, and `Esc` backs cleanly out of modals, popovers, pinned probes, and `Tab` Inspect. The dawn-garden opening can also be steered and focused from the keyboard.
- **"Etched Glass & Light" optical interface.** Removed the open-screen key guide, the floating scanner box over the hero cell, sighting-pill popups, and the permanent FPS counter. Vitals dim softly at peaceful rest and rise on effort or stress, the `1 µm` scale bar renders as a hairline optical caliper, the Genome Wheel (`T`) and Field Codex (`J`/`K`) use single-bar hairline layouts with tightly trimmed copy and full keyboard navigation, and the title now emerges quietly in the water after your first swim or glucose uptake.
- **Photorealistic wet-mount visuals and microscope optics.** Rebuilt all nine dew-drop structures and ten wild microbial species with smooth welded geometry, depth-writing wet-mount translucency, and projected underwater caustics. Hero flagella, pili, and mRNA strands now render as depth-prepassed antialiased silk ribbons, an 8-tap Zeiss optical depth-of-field pass and radial Snell refraction ground the hero cell in real focus, diurnal palettes span rose-gold Dawn through dark-field bioluminescent *Vibrio* Night, and the dawn-garden opening uses continuous sculpted fingers, a conformal fabric bandage, smooth analytical leaf normals, and crystal-clear dew optics.
- **Living Pulse and generative diurnal film score.** A shared biological pulse clock (`src/pulse.js`) ties water shafts, membrane micro-breath, viscous climax time-dips, serene `0.05×` modal suspension, and periodic overhead watcher shadows to a pure WebAudio generative diurnal score (`src/audio-synth.js`, `src/game-audio.js`). Audio crossfades seamlessly out of the opening with zero ambience dropout, and *The First Morning* (`src/morning.js`) can now be played directly with `?morning` or replayed mid-game from the Field Codex.

## 2026-12-08 — Fast Windows Direct3D11 Startup & Multi-Pass CellPass

Opening Codon on Windows Direct3D11 GPUs (such as entry-level GeForce and integrated Intel graphics) no longer stalls on the purple dawn screen or loses the WebGL context:

- **Three-pass `CellPass` raymarcher.** Replaced the monolithic 8-cell uber-shader with three compact single-cell shaders (Hero Interior, Hero Envelope, and Neighbour) composited front-to-back in native WebGL hardware blending with tight per-cell scissor rects, dynamic WebGL2 loop bounds, unified organelle shading, and `textureLod` 3D sampling. Cold D3D11/FXC shader compilation drops from over 100 seconds (which triggered browser GPU watchdog resets) to ~3.6 seconds in parallel, and multi-cell scenes hold 60 FPS on a GeForce GT 730.
- **Lean dawn-garden dew optics.** Guarded the First Morning yard and seated figure behind a `MORNING` define, replaced three redundant full-environment dispersion calls with sky dispersion, simplified schlieren noise, and switched the 32-bead leaf shadow loop to dynamic bounds — cutting cold dew-bead shader compilation from ~18.8 seconds to under 0.2 seconds.
- **Non-blocking parallel warmup, intro pacing & context-loss recovery.** `checkShaderErrors` now runs only under `?shaderdebug` so `KHR_parallel_shader_compile` compiles shaders across CPU threads even in dev builds, intro program finalization no longer force-blocks the purple veil, the Quality Governor steps down smoothly on genuinely slow visible frames (including during the opening), and a recovery notice handles `webglcontextlost` / `webglcontextrestored`.

## 2026-12-07 — Wet-Mount Microscopy Realism, Optical Focal Probe, Visual-First UI & Smooth Zoom-In

The look, pace, interface, and opening transition have all been rebuilt around real wet-mount microscopy:

- **Calmer low-Reynolds swimming.** Both your cell and the other microbes in the drop now move at a much steadier, unhurried pace suited to viscous water, so neighboring ciliates, amoebae, rods, and predators glide smoothly instead of darting across the screen.
- **Optical Focal Probe (`Tab`).** Inspecting the cell no longer covers it in simultaneous labels, leader dots, or text tables. The cell stays clean at rest inside subtle eyepiece framing; sweeping your cursor near an organelle brings up quiet proximity glints, and hovering, clicking, or stepping with `[` and `]` locks a single autofocus reticle and opens a compact Specimen Lens card in the corner with live flux gauges above.
- **Visual-first dark-glass interface.** The Genome Wheel (`T`), Evolution Trees, Field Codex (`J`/`K`), and in-water HUD now share smoked dark-glass chrome led by custom biological SVG glyphs, dark-field microscopy specimen plates, and an interactive **Drop Web** ecological map instead of text-heavy cards.
- **Wet-mount realism and living surfaces.** Daytime water shifts from washed-out pastel to deeper oblique-illuminated glacial teal with volumetric Gaussian light shafts and diffraction bokeh, while night moves into dark-field bioluminescence. Living cell membranes show continuous three-band Helfrich surface micro-tremble and subtle optical relief, neighboring microbes render with glassy translucent walls and visible internal organelles, and the nine dew-drop structures now feature sculpted algal septa, fluted trichome pedestals, etched diatom frustules, tricolporate pollen, jigsaw-cell stomatal leaf plates, and billowing gossamer biofilm veils.
- **Smooth loupe-to-drop zoom-in.** The opening pre-warms shaders incrementally across the dawn garden, renders the magnifying loupe through a fixed non-MSAA target without mid-dive reallocations, and pre-stages the microscopic crossing so the dive into gameplay flows cleanly.

## 2026-12-04 — Evolution, Real-Time Day/Night, Ecosystem, Discovery & Engine Overhaul

Players can play the full dew-drop survival and evolution loop rather than an open swimming sandbox:

- **Six Evolution Trees & Codon Wheel (`T`).** Express 48 genes across Movement, Cell Membrane, Organelles & Energy, Weapons & Secretion, Senses & Signalling, and Defence & Engulfment. Every node carries a biological honesty badge, a trade-off, and a proteome cost (going over budget applies a mild speed and growth tax rather than hard-locking builds). Sighting and scanning matching species or structures unlocks a 25% Knowledge Gate DNA discount. Expressing Morphological Forms lets you switch between Rod, Sphere, Sheet, and Tendril (`1–4`), rebuilding the peptidoglycan wall trades engulfment and shape-shifting for rigid armour, and dividing at 100% biomass (`U`) awards +30 DNA and spawns a cooperative Kin Sister that serves as an extra life.
- **1:1 Real-Time Day/Night Cycle.** The drop follows your local clock by default, and the top-right orbital clock dial lets you scrub any hour (`00:00–24:00`), jump to Dawn, Noon, Dusk, or Night, or return to Live 1:1. Midday solar UV stresses exposed cells unless you shelter in lateral shade behind leaf trichomes or algae, sunlight drives phototrophy and algal oxygen output, and night brings local micro-anoxia alongside bioluminescent *Vibrio* schools.
- **Ten AI Microbial Varieties & Nine Dew-Drop Structures.** The drop holds 9 discoverable, interactive structures (*Spirogyra* algae, *Alchemilla* leaf trichomes, *Navicula* diatoms, wildflower pollen grains, leaf cuticle plates, cellulose fibres, mineral crystals, suspended air bubbles, and gossamer biofilm veils) and 10 AI-steered microbial species (foraging *E. coli* rods, drifting *Micrococcus* clusters, leaf-native *Methylobacterium*, helical *Spirillum*, photosynthetic *Synechococcus* cyanobacteria, glowing *Vibrio*, predatory *Bdellovibrio*, grazing *Tetrahymena* ciliates, creeping amoebae, and lytic phages) plus your Kin Sisters.
- **Battle & Whole-Cell Endocytosis.** Equip and fire 6 bacterial weapons (`X` to fire, `B` to cycle: T6SS Spear, Colicin Cloud, Tailocin Dart, Flagellar Harpoon, Outer-Membrane Decoys, and Oxidative Burst), grapple structures or prey with Type IV Pili (`G`), sprint with a right-click Proton Burst, and engulf weakened microbes (`R`) to Digest (`1`), Dissect (`2`), or Keep phototrophs alive as endosymbionts (`3`). If your cell lyses with no living Kin Sisters, an Honest Autopsy modal explains what killed you and points to a counter-evolution.
- **Field Codex & Optical Scanner (`J`/`K`, `V`).** Catalogue 23 entries (10 organisms, 9 dew-drop structures, and 4 world phenomena) through Undiscovered, Sighted, Scanned (capturing live WebGL specimen snapshots alongside dark-field microscopy plates), and Sequenced stages. Explore ecological links in the **Drop Web** tab, inspect diurnal activity on a 24-hour clock dial, click Knowledge Gate medallions to jump straight into the Evolution Tree, pin any sighted entry to Sensor+ for directional tracking, and read every deliberate biological shortcut in the built-in "Where We Cheated" ledger.
- **Low-Budget Engine Optimization.** Post-processing runs with zero MSAA resolves, a 2-mip fast bloom pass, scissor-clipped adaptive-resolution raymarching, instanced dew-world (9 draw calls) and ecosystem (10 draw calls) meshes, lazy-loaded opening assets, and a 5-level Quality Governor (`High`, `Balanced`, `Eco`, `Eco-Low`, `Potato`) that detects software WebGL automatically, paired with procedural WebAudio sound (`M`).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # energy route bookkeeping + evolution, day/night, ecosystem, combat & discovery suites
```

`npm run build` writes a static site to `dist/`.

## The opening

On first launch the game opens in a garden at dawn (story: `docs/design/story.md` §5). A child holds a brass 10× loupe over the dew on a lady's mantle leaf; the pointer or keyboard steers the lens and the wheel or `Q`/`E` focuses it with real thin-lens optics (past about 36 mm the image flips). Clicking or pressing `Space` or `Enter` dives through the glass, down through the scales of the drop, to a rod that splits its wall and squeezes out soft: you. About 70 seconds, and the last frame flows straight into live play as the surrounding drop dissolves out of the mist.

| Input | Does |
|---|---|
| Move pointer, `W A S D`, `Arrows` | Steer the brass loupe across the leaf (or look around underwater) |
| `Wheel`, `Q` / `E`, `-` / `=` | Focus the lens |
| `Click`, `Space`, `Enter` | Dive now (or hurry the dive); underwater, any swim key hands over once the soft cell emerges |
| `Hold Esc` (or `B` on a gamepad) | Skip |
| `C` | Captions on or off |
| `M` | Mute or unmute sound |

It plays once (a flag in local storage; if storage is blocked it does not play), and any swim or orbit keys held across the handoff carry straight into gameplay without stalling. `?intro` plays it again, `?nointro` skips it (so do `?frames`, `?hour`, and `?unlockall`). `?captions` shows captions for every sound, and reduced motion (the system setting, or `?reducedmotion`) replaces the camera moves with held, crossfaded frames. The opening bundle is lazy-loaded only when it actually plays.

"The first morning" (`src/morning.js`), the tear that made the hero, can be played directly with `?morning` or replayed mid-game from the **First Morning** button in the Field Codex (`J`), restoring your live cell and camera when you return.

## Controls

| Input | Does |
|---|---|
| `W` / `S` | Swim forward / back-pedal without stalling |
| `A` / `D` | Strafe left / right |
| `E` / `Space` · `Q` / `C` | Rise / sink along true world vertical (proton-free lift once Gas Vesicles are evolved) |
| `Shift` (or `Right-click`, hold) | Proton Burst sprint (spends extra Δp for directed burst thrust) |
| `Arrow keys` (or `Left-drag`) | Orbit the camera smoothly around your cell |
| `=` / `-` (`PageUp` / `PageDown`, or `Wheel`) | Zoom in or out (zooming in close also arms the Optical Focal Probe) |
| `0` (or `Middle-click`) | Recenter the camera behind your cell's heading |
| `F` | Tumble evade: flagella splay and the cell darts away from predators, breaking active telegraphs |
| `R` (or `Enter`) | Smart Context Action: engulfs a nearby food clump or weakened microbe (hold and release inside the brass-gold contraction ring for a Clean Seal), latches Type IV Pili Grapple onto an anchor or prey ahead, or locks an optical scan on the specimen in view. Also respawns from the Lysis Autopsy screen (`Enter` or `Space`). |
| `V` (tap or hold, or click bracket) | Tap to lock a hands-free optical scan on the specimen in view, or hold to scan continuously |
| `X` / `B` | Fire the active weapon (with soft camera-blended aim) / cycle unlocked weapons |
| `G` | Directly latch or release Type IV Pili Grapple onto a nearby dew structure or prey |
| `U` | Divide at 100% biomass (+30 DNA and a cooperative Kin Sister extra life) |
| `1` `2` `3` `4` | Switch cell form (`Rod`, `Sphere`, `Sheet`, `Tendril` once unlocked), or choose `1` Digest / `2` Dissect / `3` Keep when a post-engulf choice opens |
| `T` | Open or close the Genome & Evolution Trees (Living Codon Wheel; supports `Arrow` keys, `[` / `]`, and `Enter`) |
| `J` / `K` | Open or close the Field Codex, Drop Web, Notes ledger, and *First Morning* replay (`Arrow` keys, `[` / `]`, `Enter`) |
| `Tab` | Toggle the Optical Focal Probe: eases time to 0.25× and hides swimming chrome; hover, click, or step with `[` / `]` to lock an organelle and open the slim Specimen Lens plate |
| `[` / `]` | Step the Optical Focal Probe across visible organelles (or switch tabs inside Genome and Codex) |
| `M` | Mute or unmute sound (works during gameplay, the opening, and *First Morning* replays) |
| `Esc` | Unified back key: closes Genome → closes Codex → closes the Time & Optics popover or releases a pinned Probe lock → exits `Tab` Inspect |

## What's modelled

- **Scale.** One unit is one micrometre. The bar under the cell is exactly 1 µm at the cell's depth.
- **Low Reynolds number.** At this size water behaves like syrup: no coasting, speed follows the motors almost at once, and the body counter-rotates against its flagella.
- **Run and tumble.** Running, the flagella bundle behind the cell; tumbling, they splay and the cell flips. Neighbouring swimmers run their own chemotaxis, flocking, foraging, predation, and shade-seeking states at a calm microscopic pace.
- **The energy route, as *E. coli* runs it.** Glucose comes in through the PTS, runs down glycolysis, through pyruvate dehydrogenase and round the TCA cycle: 10 NADH, 2 QH₂, 4 substrate-level ATP and 6 CO₂ per glucose. Complex I and cytochrome bo₃ pump 88 H⁺ into the periplasm per glucose; ATP synthase turns 36° per proton (a c₁₀ ring) and makes ATP; the polysomes spend it. Below a quarter of air-saturated oxygen cytochrome bd takes over (64 H⁺); below 5% the cell ferments (formate, acetate and ethanol, 3 ATP per glucose) and runs its synthases backwards to hold the gradient. Phototrophy genes and kept photosynthetic endosymbionts add light-driven proton pumping and carbon fixation.
- **Motors on Δp.** The flagellar motors run on the proton motive force, not ATP: swimming spends the gradient, food rebuilds it, and a Proton Burst burns Δp fast. A wall-less cell's motors would have nothing to brace on; that the hero's work anyway is flagged openly as Codon staging.
- **Feeding, predation and endosymbiosis.** Glucose drifts in patches and enters molecule by molecule. Protein and glycogen clumps—and, once evolved, weakened microbes—are engulfed through a folding membrane cup that pinches off into a vesicle. Engulfed microbes can be digested for fuel, dissected for DNA and Knowledge Gate discounts, or kept alive (eligible phototrophs) as endosymbionts.
- **Real-time light, UV and oxygen.** Pure water transmits UV, so midday shade in the drop is strictly lateral behind physical structures (leaf trichomes, algal strands, cuticle plates). Sunlit algae and suspended air bubbles raise local dissolved O₂, while dense nocturnal crowds carve low-oxygen pockets.

Every biological shortcut is tagged with an Honesty Badge inside the Evolution Tree and gathered in the Field Codex's **Notes** ledger.

## Performance

The hero cell is ray-marched inside a tight screen-space scissor box (`CellPass`) at adaptive resolution using separate Hero Interior, Hero Envelope, and Neighbour passes composited front-to-back in hardware blending, while all 9 dew-drop structure types (9 draw calls) and all 10 wild microbial varieties plus Kin Sisters (10 draw calls) use GPU instancing. Post-processing runs with zero MSAA resolves (`samples: 0`), a 2-mip `FastBloomPass`, and a fused Neutral tone-mapping, 8-tap Zeiss depth-of-field, and optical lens-grade shader, with zero CSS `backdrop-filter` blurs anywhere in the UI. During the opening (and direct boot), shaders kick off via non-blocking `KHR_parallel_shader_compile` without synchronous log flushes, the loupe renders into a fixed non-MSAA `portalTarget` with dynamic sub-viewports, microscopic crossing props are pre-staged before meniscus entry, and intro DPR and multi-cell `CellPass` resolution scale down cleanly until gameplay handoff.

A 5-level Quality Governor (`High`, `Balanced`, `Eco`, `Eco-Low`, `Minimal`) watches an exponential moving average of visible frame time (including downward-only pacing during active opening scenes) and scales DPR, raymarch resolution, shader step budget, depth-of-field, and bloom automatically. Software WebGL renderers (such as SwiftShader or llvmpipe) are detected at boot and start directly in Eco-Low so the page stays responsive without manual tuning; you can pick a tier inside the top-right Time & Optics popover or pin one with `?tier=`.

## The interface

The viewport starts clean—no key guide, no scanner card over your cell, and no FPS readout unless requested with `?perf` or `?fps`. After your first swim or glucose uptake, the pure etched wordmark rises quietly in the water ahead of you, followed twelve seconds later by the first overhead watcher shadow.

Vitals live in the water around the cell: two razor-thin SDF arcs (ATP in sea-glass, proton motive force in amethyst) that dim quietly at healthy rest and brighten on effort or stress, a concentric vermilion integrity arc that appears only when damaged, a Zeiss-style `1 µm` hairline caliper beneath the cell (showing speed only while moving, generation above 1, and Kin Sisters as tiny orbiting dots), and terse clinical tags only when stressed. When you enter the Optical Focal Probe (`Tab`) or zoom in close, swimming chrome fades out completely into a single top hairline telemetry strip, a `0.9 px` autofocus crosshair, and a slim Specimen Lens plate in the bottom-right corner.

Surrounding controls follow an **"Etched Glass & Light"** optical language: a quiet frameless hairline icon rail in the bottom-left that wakes on hover or hotkey use, and a frameless orbital 24-hour clock, audio toggle, and aperture icon in the top-right opening a `2 px` Time & Optics calibration popover (`Live` 1:1 clock, optional ~18-minute `Cycle` mode, presets, scrubber, and quality selector). Passive scanning draws only a quiet 4-corner bracket clear of the hero cell silhouette, and the full-screen Genome Wheel (`T`) and Field Codex (`J`/`K`) open over serene `0.05×` slow-motion world suspension with full keyboard navigation.

## Design

`docs/design` holds the research digest (45 peer games and what Codon takes from and avoids in each), the gameplay design (the Codon Wheel evolution architecture, honesty badges, ecology, and combat), and the story with the opening's shot list.

## Layout

| File | What |
|---|---|
| `src/main.js` | Renderer, Quality Governor, lazy intro & First Morning boot, Living Pulse loop, Smart Context Action, unified `Esc` stack |
| `src/env-state.js` | Shared Day/Night & Living Pulse uniforms (`envUniforms`) and live simulation state (`envState`) |
| `src/pulse.js` | Shared Living Pulse clock: 42–72 BPM metabolic tempo, 8 s asymmetric breath tide, viscous climax time-dips, `0.05×` modal suspension, and watcher blink |
| `src/daynight.js` | 1:1 local-clock & ~18-min Drop Cycle Day/Night system, smooth intro crossfade, solar UV/shade, and local O₂ sampling |
| `src/cellpass.js` | Scissor-clipped 3-shader ray-marched volume renderer (Hero Interior, Hero Envelope, Neighbour) with Snell background refraction, outer caustics, and dark-field lighting |
| `src/bacterium.js` | Hero and neighbour cell geometry, forms, organelles, weapons, coats, depth-prepassed silk-ribbon flagella/pili, and endosymbionts |
| `src/materials.js` | Flow warp, inverse-transpose anisotropic normals, dents, and wet-mount SSS/DIC/tremble shaders |
| `src/water.js` | The drop: seamless sky dome, chromatic caustics, overhead watcher shadow, Brownian colloids, diffraction bokeh, breathing Tyndall shafts |
| `src/lens.js` | 6-keyframe diurnal palettes, 2-mip `FastBloomPass`, fused Neutral tone map, 8-tap Zeiss optical DoF, and lens grade |
| `src/dew-world.js` | 9 instanced welded botanical, mineral, bubble, and gossamer biofilm structures with collision, UV shade, O₂/nutrient auras, and grapple anchors |
| `src/ecosystem.js` | Spatial hash and 10 instanced depth-writing translucent AI microbial species, nocturnal *Vibrio* bioluminescence, and Kin Sisters |
| `src/evolution.js` | 6-subdomain, 48-node genome DAG, proteome budget, Knowledge Gates, forms, wall, weapons, division |
| `src/ui-glyphs.js` | Procedural optical-hairline SVG glyphs for all 48 evolution nodes, organelles, HUD controls, and the live cell portrait |
| `src/evolution-ui.js` | Etched-glass Living Codon Wheel, medallion subdomain trees, and keyboard-navigable focus inspector (`T`) |
| `src/combat.js` | 6 bacterial weapons with soft magnetic aim, Type IV Pili Grapple preview/tether, hold-release Clean Seal endocytosis, UV/lysis, sister transfer, autopsy |
| `src/discovery.js` | 23-entry Field Codex, dark-field SVG plates, live WebGL snapshot capture, hero-exclusion targeting, tracking, and Notes ledger |
| `src/discovery-ui.js` | Quiet 4-corner optical bracket, archival Field Codex plate cabinet, Drop Web, Notes ledger, and *First Morning* replay trigger (`J`/`K`) |
| `src/player.js` | 6-direction low-Reynolds flight, Gas Vesicles buoyancy, `Shift` Proton Burst, crisp evade tumble, keyboard camera orbit/zoom/recenter, and FOV breathing |
| `src/metabolism.js` | Exact *E. coli* energy route, smooth refractive metabolite beads, phototrophy/endosymbiont hooks, and live ledger |
| `src/feeding.js` | Glucose patches, sculpted protein/glycogen food clumps, hold-release Clean Seal timing, eDNA bursts, and vesicle endocytosis |
| `src/neighbours.js` | Adapter bridging the intro crowd and live ecosystem neighbours |
| `src/hud.js`, `src/style.css` | Etched Glass & Light optical HUD: calm-dimming vitals, Zeiss `1 µm` caliper, Shot 8 wordmark, Clean Seal ring, Optical Focal Probe, and Autopsy veil |
| `src/audio-synth.js` | Pure WebAudio organic synthesis primitives: frequency-damped stereo aquatic convolver, crossfaded hydrophone bed, custom timbres, modal glass, harp, and bowed cello |
| `src/game-audio.js` | Generative 4-mode diurnal film score, Living Pulse phrasing, scale-quantized musical Foley, and seamless intro context handoff (`M`) |
| `src/intro.js` | Lazy-loaded opening director: breathing dawn pre-roll, keyboard & pointer loupe control, etched optical scale bar, pearlescent crossing veil, held-key handoff |
| `src/garden.js` | The garden at dawn: smooth analytical leaf normals, continuous sculpted fingers, conformal fabric bandage, crystal dew optics, and brass loupe |
| `src/intro-micro.js`, `src/crowd.js` | Pre-staged microscopic descent with sculpted pollen, reverberant micro-audio, and swim-key early handoff |
| `src/morning.js` | *The First Morning* (playable via `?morning` or mid-game Codex replay with preserved live world pose) |
| `src/audio.js` | Opening procedural dawn sound, aquatic convolver, mute sync, and shared `AudioContext` handoff |
| `src/palette.js` | Naturalistic wet-mount colours for biology and interface accents |
| `test/metabolism.test.mjs` | `npm test` (part 1): per-glucose energy route bookkeeping in every respiration/fermentation mode |
| `test/systems.test.mjs` | `npm test` (part 2): headless verification of evolution, day/night, Living Pulse, dew world, ecosystem, 6-dir controls, combat, discovery, and audio |

## Debug switches

Add to the URL:

| Switch | Does |
|---|---|
| `?hour=H` | Pin the drop clock to hour `H` (`0..24`, e.g. `?hour=6.2`, `12.8`, `18.6`, `23.2`); skips intro |
| `?timescale=S` | Advance drop time at `S×` real time (default `1` for live 1:1, `80` for ~18-min Drop Cycle, or `0` when pinned by `?hour=`) |
| `?tier=T` | Lock the Quality Governor to `high`, `balanced`, `eco`, or `minimal` (`potato` kept as an alias) |
| `?govern=N` | Lock the Quality Governor to numeric level `N` (`0` high to `4` minimal) |
| `?perf`, `?fps` | Show the inline FPS readout in the top-right bar |
| `?morning` | Play *The First Morning* directly on boot |
| `?unlockall` | Unlock all 48 evolution nodes and 5,000 DNA from the start; skips intro |
| `?inspect` | Start in Optical Focal Probe inspect mode |
| `?keys=KeyW,KeyA` | Hold keys from the start |
| `?frames=N` | Render `N` fixed steps and stop (deterministic screenshots on software renderers) |
| `?intro`, `?nointro` | Play or skip the opening |
| `?shaderdebug` | Enable synchronous Three.js shader compile/link log checks |
| `?captions`, `?reducedmotion` | Opening captions; reduced motion |
| `?oxygen=x` | Hold the oxygen level at `x` (`0..1`) |
| `?feed=near&feedkind=protein` | A food particle (`protein` or `glycogen`) starts within reach; add `&keys=KeyR` to engulf it |
| `?feedskip=S` | Jump `S` seconds into an engulf |
| `?feedwarm=S` | Run the water and the route for `S` seconds before the first frame |
| `?feedcam=D`, `?feedview=x,y,z` | Start the camera `D` µm from the hero, from a direction in its body space |

## Deploying

The game runs on a Cloudflare Worker named `codon`, which serves `dist/` as static assets (`wrangler.jsonc`). `.github/workflows/deploy.yml` builds and deploys it on every push to the repository's default branch. Until the two secrets below exist, the workflow skips the deploy and says so in its log.

1. In the Cloudflare dashboard, open **My Profile → API Tokens → Create Token** and start from the **Edit Cloudflare Workers** template, limited to your account.
2. Copy your **Account ID** from the dashboard's Workers & Pages overview.
3. In GitHub, open **this repository → Settings → Secrets and variables → Actions → New repository secret** and add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. Run **Actions → Deploy Codon → Run workflow**, or push. The log ends with the address, `https://codon.<your-subdomain>.workers.dev`.

To deploy from your own machine instead: `npx wrangler login`, then `npm run deploy`.

## Screenshots

Rendered in headless Chromium with WebGL2 at 960 × 540 from the current wet-mount microscopy build:

| Start (Morning drop) | Close-up in the drop |
|---|---|
| ![The start view](docs/start.jpg) | ![Close-up in the drop](docs/swimming.jpg) |
| **Inspect (Optical Focal Probe)** | **Engulfing a protein particle** |
| ![Inspect](docs/inspect.jpg) | ![Engulf](docs/engulf.jpg) |
| **The opening: the loupe over the leaf** | **The opening: the soft one squeezes out** |
| ![The loupe](docs/opening-loupe.jpg) | ![The squeeze](docs/opening-squeeze.jpg) |
| **The first morning: the child in the drop** | **The first morning: the tear merges** |
| ![The child in the drop](docs/morning-child.jpg) | ![The tear](docs/morning-tear.jpg) |

The icon in `public/brand/` is the Holarky family letter c, copied from the holarky-account brand folder.
