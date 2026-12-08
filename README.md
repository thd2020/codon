# Codon

A biology game about one bacterium and its genes, built with three.js.

You play as a soft, wall-less bacterium (an *E. coli* L-form, 1 × 2 µm) living inside a dew drop on a lady's mantle leaf. Every ray-marched cell is lit by the same live sun and sky as the water, its nucleoid strands and metabolic beads run in real time inside the body, and you evolve your genome as you swim, scan, shelter, fight, engulf, and divide through a real-time 24-hour cycle.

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

On first launch the game opens in a garden at dawn (story: `docs/design/story.md` §5). A child holds a brass 10× loupe over the dew on a lady's mantle leaf; the cursor becomes the lens and the wheel focuses it with real thin-lens optics (past about 36 mm the image flips). Click, W or a trigger dives through the glass, down through the scales of the drop, to a rod that splits its wall and squeezes out soft: you. About 70 seconds, and the last frame is the game's first.

| Input | Does |
|---|---|
| Move the pointer | The loupe |
| Wheel | Focus |
| Click, W | Dive now (otherwise it dives by itself) |
| Hold Esc (or B on a gamepad) | Skip |
| C | Captions on or off |

It plays once (a flag in local storage; if storage is blocked it does not play), and keys pressed during it never reach the game. `?intro` plays it again, `?nointro` skips it (so do `?frames`, `?hour`, and `?unlockall`). `?captions` shows captions for every sound, and reduced motion (the system setting, or `?reducedmotion`) replaces the camera moves with held, crossfaded frames. The opening bundle is lazy-loaded only when it actually plays.

"The first morning" (`src/morning.js`), the tear that made the hero, plays at the end of the first run once runs exist.

## Controls

| Input | Does |
|---|---|
| `W A S D` | Swim toward where you look |
| `Space` / `C` | Rise / sink |
| `Q` / `E` | Roll |
| `Right-click` (hold) | Proton Burst sprint (spends extra Δp for burst thrust) |
| `F` | Tumble: the flagella splay and the cell flips to a new heading |
| `R` | Engulf a nearby food particle or weakened microbe |
| `1` `2` `3` `4` | Switch cell form (Rod, Sphere, Sheet, Tendril once unlocked), or choose `1` Digest / `2` Dissect / `3` Keep after engulfing an organism |
| `T` | Open or close the Genome & Evolution Trees (Living Codon Wheel) |
| `J` / `K` | Open or close the Field Codex, Drop Web, and "Where We Cheated" ledger |
| `V` (hold or click reticle) | Optically scan or photograph the specimen in view |
| `X` | Fire the active weapon |
| `B` | Cycle through unlocked weapons |
| `G` | Latch Type IV Pili Grapple onto a nearby dew structure or target |
| `U` | Divide at 100% biomass (+30 DNA and a cooperative Kin Sister) |
| `Tab` | Toggle the Optical Focal Probe: slows time and moves in close without clutter; hover or click a part to lock the autofocus reticle and open the Specimen Lens card, with a compact flux and bead ribbon above |
| `[` / `]` | Step the Optical Focal Probe lock across visible organelles while inspecting |
| `M` | Mute or unmute procedural sound |
| `Esc` | Release a pinned Optical Focal Probe lock, or close the topmost open panel (Genome, Codex, or Time popover) |
| `Drag`, `Wheel` | Look around, zoom (zooming in close also arms the Optical Focal Probe) |

## What's modelled

- **Scale.** One unit is one micrometre. The bar under the cell is exactly 1 µm at the cell's depth.
- **Low Reynolds number.** At this size water behaves like syrup: no coasting, speed follows the motors almost at once, and the body counter-rotates against its flagella.
- **Run and tumble.** Running, the flagella bundle behind the cell; tumbling, they splay and the cell flips. Neighbouring swimmers run their own chemotaxis, flocking, foraging, predation, and shade-seeking states at a calm microscopic pace.
- **The energy route, as *E. coli* runs it.** Glucose comes in through the PTS, runs down glycolysis, through pyruvate dehydrogenase and round the TCA cycle: 10 NADH, 2 QH₂, 4 substrate-level ATP and 6 CO₂ per glucose. Complex I and cytochrome bo₃ pump 88 H⁺ into the periplasm per glucose; ATP synthase turns 36° per proton (a c₁₀ ring) and makes ATP; the polysomes spend it. Below a quarter of air-saturated oxygen cytochrome bd takes over (64 H⁺); below 5% the cell ferments (formate, acetate and ethanol, 3 ATP per glucose) and runs its synthases backwards to hold the gradient. Phototrophy genes and kept photosynthetic endosymbionts add light-driven proton pumping and carbon fixation.
- **Motors on Δp.** The flagellar motors run on the proton motive force, not ATP: swimming spends the gradient, food rebuilds it, and a Proton Burst burns Δp fast. A wall-less cell's motors would have nothing to brace on; that the hero's work anyway is flagged openly as Codon staging.
- **Feeding, predation and endosymbiosis.** Glucose drifts in patches and enters molecule by molecule. Protein and glycogen clumps—and, once evolved, weakened microbes—are engulfed through a folding membrane cup that pinches off into a vesicle. Engulfed microbes can be digested for fuel, dissected for DNA and Knowledge Gate discounts, or kept alive (eligible phototrophs) as endosymbionts.
- **Real-time light, UV and oxygen.** Pure water transmits UV, so midday shade in the drop is strictly lateral behind physical structures (leaf trichomes, algal strands, cuticle plates). Sunlit algae and suspended air bubbles raise local dissolved O₂, while dense nocturnal crowds carve low-oxygen pockets.

Every biological shortcut is tagged with an Honesty Badge inside the Evolution Tree and gathered in the Field Codex's **Where We Cheated** tab.

## Performance

The hero cell is ray-marched inside a tight screen-space scissor box (`CellPass`) at adaptive resolution using separate Hero Interior, Hero Envelope, and Neighbour passes composited front-to-back in hardware blending, while all 9 dew-drop structure types (9 draw calls) and all 10 wild microbial varieties plus Kin Sisters (10 draw calls) use GPU instancing. Post-processing runs with zero MSAA resolves (`samples: 0`), a 2-mip `FastBloomPass`, and a fused tone-mapping and lens-grade shader, with zero CSS `backdrop-filter` blurs anywhere in the UI. During the opening (and direct boot), shaders kick off via non-blocking `KHR_parallel_shader_compile` without synchronous log flushes, the loupe renders into a fixed non-MSAA `portalTarget` with dynamic sub-viewports, microscopic crossing props are pre-staged before meniscus entry, and intro DPR and multi-cell `CellPass` resolution scale down cleanly until gameplay handoff.

A 5-level Quality Governor (`High`, `Balanced`, `Eco`, `Eco-Low`, `Potato`) watches an exponential moving average of visible frame time (including downward-only pacing during active opening scenes) and scales DPR, raymarch resolution, shader step budget, and bloom automatically. Software WebGL renderers (such as SwiftShader or llvmpipe) are detected at boot and start directly in Eco-Low so the page stays responsive without manual tuning; you can also cycle tiers live from the top-right quality chip or pin one with `?tier=`.

## The interface

Vitals live in the water around the cell: two SDF arcs (ATP in mint, proton motive force in plum), the 1 µm scale bar with speed, generation, and body form beneath it, and mode warnings above it. When you inspect the cell (`Tab`) or zoom in close, the Optical Focal Probe keeps the view clear until you sweep the cursor over a structure or step with `[` / `]`, locking a single autofocus reticle and opening a compact dark-glass Specimen Lens card in the bottom-right corner alongside a small metabolic flux and active bead ribbon near the top.

Across Day, Dusk, and Night, the surrounding chrome stays in smoked dark optical glass with light ink: an icon-led dock of medallions in the bottom-left (`T`, `J`, `V`, `X`, `1–4`, `Tab`), an orbital 24-hour Sun/Moon clock dial with a sky/UV gradient scrubber, a quality/FPS chip, and an audio toggle in the top-right. Full-screen drawers follow the same visual-first language—sculpted biological medallions and a live cell portrait in the Living Codon Wheel and Evolution Trees, and dark-field microscopy plates paired with the interactive Drop Web in the Field Codex. Contextual Integrity/UV/Kin meters, Division prompts, illustrated Post-Engulf choices, and the Microscopy Lysis Autopsy modal appear only when needed.

## Design

`docs/design` holds the research digest (45 peer games and what Codon takes from and avoids in each), the gameplay design (the Codon Wheel evolution architecture, honesty badges, ecology, and combat), and the story with the opening's shot list.

## Layout

| File | What |
|---|---|
| `src/main.js` | Renderer, software-GPU detection, Quality Governor, lazy intro boot, input dispatch, main frame loop |
| `src/env-state.js` | Shared Day/Night uniforms (`envUniforms`, including Nomarski DIC shear axis) and live simulation state (`envState`) |
| `src/daynight.js` | 1:1 local-clock Day/Night cycle, theme switching, UV/shade and local O₂ sampling |
| `src/cellpass.js` | Scissor-clipped 3-shader ray-marched volume renderer (Hero Interior, Hero Envelope, Neighbour) with hardware front-to-back compositing, Helfrich micro-tremble, and cytosolic gel |
| `src/bacterium.js` | Hero and neighbour cell geometry, forms, organelles, weapons, coats, translucent flagella, endosymbionts |
| `src/materials.js` | Flow warp, dents, and wet-mount SSS/DIC/tremble biological surface shaders |
| `src/water.js` | The drop: sky dome, chromatic caustics, Brownian colloids, diffraction-ring bokeh, volumetric Gaussian light shafts |
| `src/lens.js` | 6-keyframe Wet-Mount Oblique / Dark-Field palettes, 2-mip `FastBloomPass`, fused Neutral tone map and optical-barrel lens grade |
| `src/dew-world.js` | 9 instanced botanical, mineral, bubble, and gossamer biofilm-veil structures with collision, UV shade, O₂/nutrient auras, and grapple anchors |
| `src/ecosystem.js` | Spatial hash and 10 instanced translucent AI microbial species + cooperative Kin Sisters |
| `src/evolution.js` | 6-subdomain, 48-node genome DAG, proteome budget, Knowledge Gates, forms, wall, weapons, division |
| `src/ui-glyphs.js` | Procedural biological SVG glyphs for all 48 evolution nodes, organelles, HUD controls, and the live cell portrait |
| `src/evolution-ui.js` | Visual-first Living Codon Wheel, medallion subdomain trees, and slim focus drawer (`T`) |
| `src/combat.js` | 6 bacterial weapons, Type IV Pili Grapple, whole-cell engulfment choices, UV/lysis, sister transfer, autopsy |
| `src/discovery.js` | 23-entry Field Codex, dark-field microscopy SVG plates, live WebGL snapshot capture, Sensor+ tracking, "Where We Cheated" ledger |
| `src/discovery-ui.js` | Optical scanner reticle, Sensor+ indicator, dark-field slide toasts, plate-dominant Field Codex, and Drop Web (`J`/`K`) |
| `src/player.js` | Input, calm low-Reynolds swimming, tumble, and right-click Proton Burst sprint |
| `src/metabolism.js` | Exact *E. coli* energy route, phototrophy/endosymbiont hooks, and live ledger |
| `src/feeding.js` | Glucose patches, gelatinous protein/glycogen food clumps, eDNA bursts, and vesicle endocytosis |
| `src/neighbours.js` | Adapter bridging the legacy intro crowd and live ecosystem neighbours |
| `src/hud.js`, `src/style.css` | In-water arcs and plaque, Optical Focal Probe and Specimen Lens, and smoked dark-glass instrument HUD |
| `src/game-audio.js` | Persistent procedural WebAudio gameplay ambience, flagellar hum, and event cues (`M`) |
| `src/intro.js` | Lazy-loaded opening director: time-sliced shader warmup, timeline, input, skip, captions |
| `src/garden.js` | The garden at dawn: the velvet leaf, dew optics, fixed non-MSAA loupe portal, and hand-held brass lens |
| `src/intro-micro.js`, `src/crowd.js` | Pre-staged microscopic descent into the drop and the birth of the hero |
| `src/morning.js` | The first morning |
| `src/audio.js` | The opening's procedural sound and shared `AudioContext` handoff |
| `src/palette.js` | Naturalistic wet-mount colours for biology and interface accents |
| `test/metabolism.test.mjs` | `npm test` (part 1): per-glucose energy route bookkeeping in every respiration/fermentation mode |
| `test/systems.test.mjs` | `npm test` (part 2): headless verification of evolution, day/night, dew world, ecosystem, combat, discovery, and audio |

## Debug switches

Add to the URL:

| Switch | Does |
|---|---|
| `?hour=H` | Pin the drop clock to hour `H` (`0..24`, e.g. `?hour=6.2`, `12.8`, `18.6`, `23.2`); skips intro |
| `?timescale=S` | Advance drop time at `S×` real time (default `1` for live 1:1, or `0` when pinned by `?hour=`) |
| `?tier=T` | Lock the Quality Governor to `high`, `balanced`, `eco`, or `potato` |
| `?govern=N` | Lock the Quality Governor to numeric level `N` (`0` full to `4` potato) |
| `?unlockall` | Unlock all 48 evolution nodes and 5,000 DNA from the start; skips intro |
| `?inspect` | Start in inspect mode |
| `?keys=KeyW,KeyA` | Hold keys from the start |
| `?frames=N` | Render `N` fixed steps and stop (screenshots on slow software renderers) |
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

Rendered in headless Chromium with a software WebGL renderer at 960 × 540, so they are softer than on a hardware GPU. The start, close-up, Optical Focal Probe inspect, and opening-loupe views below reflect the current wet-mount microscopy build.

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
