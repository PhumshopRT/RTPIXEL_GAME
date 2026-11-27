# RADTECH PIXEL — Master Art Bible (Overhaul v2)

> Reference standard: `docs/reference/ref-hospital.png` (REF-HOSPITAL) and `docs/reference/ref-xray.png` (REF-XRAY). All shipped runtime assets in `public/assets/` are freshly generated or verified open-licensed (PixelFX MIT, fonts SIL OFL 1.1). Zero pixels are cropped from reference screenshots.

## 1. Visual Style & Rendering Rules
- **Perspective & Aesthetic:** Crisp 16-bit SNES/GBA pixel art in top-down 3/4 orthographic view for `HospitalWorld` and 3/4 architectural front view for `XRayRoom`.
- **Target Resolution & Camera Scaling:**
  - Logical game canvas: `1280×720` (`pixelArt: true`, `roundPixels: true`, `antialias: false`, `Phaser.Scale.FIT`, `CENTER_BOTH`).
  - `HospitalWorld` camera: integer `zoom = 3` (`~427×240` logical world pixels visible), `16×16` tiles with `1 px` extrusion (`stride 18×18`) so tile boundaries never tear.
  - `XRayRoom` camera: integer `zoom = 2` on `640×360` room scene (or exact `1:1` / `2:1` integer scale inside `1280×720`), leaving central chest stand & ceiling tube completely unobstructed by HUD.
  - `UIScene`: fixed `zoom = 1` on `1280×720`, crisp 2 px / 3 px integer-stepped UI 9-slice frames.
- **Lighting & Linework:** Upper-left key light (`45°`), warm highlights, cool indigo-slate ambient shadows (`#1A274A`, `#28396B`), dark selective outlines (`#141A33` / `#1D2747` — avoid harsh pure black `#000000` on soft surfaces).

## 2. Chibi Character Standards
- **Proportions:** **~2.5-head-tall chibi** (large expressive head with glossy 4-tone anime/pixel eyes, rosy cheek highlight, layered curved hair tufts with top specular streak; compact torso with distinct collar/coat lapels/V-neck scrubs/pocket ID badge; planted grounded feet with dark sneakers/shoes and contact oval shadow underneath).
- **Unified Atlas Specs (`hospital-chars`):**
  - Cell size: `32×48` logical pixel sprites (displayed at `1.0` world scale under `zoom 3`, reading cleanly ~`26–30 px` visual figure height ≈ `1.7–1.9` tiles tall matching REF-HOSPITAL).
  - Pivot / Anchor: bottom-center `(0.5, 1.0)` on grounded shoe soles.
  - Walk Cycle: 4 directions (`down`, `up`, `left`, `right`) × 4 frames (`contact-left`, `passing`, `contact-right`, `passing`) where feet stay grounded cleanly, arms swing counter-phase, and hair/coat tails bounce max 1 px on passing frames.
  - Cast Roles:
    1. `player-coat`: Fluffy dark-brown haired student in **white lab coat** over royal-blue vest/tie and sneakers (`HospitalWorld`).
    2. `player-scrubs`: Same student in **royal-blue V-neck scrubs** with cyan collar/cuff trim & chest ID badge (`XRayRoom`).
    3. `nurse-reception`: Brown bob hair with **white nurse cap + red cross emblem**, white coat over pink/rose collar.
    4. `doctor-female`: Short chestnut hair, smiling/concerned chief tech in **white lab coat**, holding folder (`!` quest giver).
    5. `doctor-male`: Tidy dark brown hair, **round glasses**, white lab coat & navy tie (beside Safety Board).
    6. `mentor-maya`: Warm brown **high ponytail** with bangs, white coat over pastel blue inner top (`XRayRoom` tutor).
    7. `patient-somchai`: Tidy short brown hair in **pale hospital patient gown** (`#C5E1F8`), bare sneakers/slippers (`3 poses: walk/idle, hands-on-hips PA, turn`).
- **Portraits (`64×64` native pixel portraits scaled crisp integer `1.5×`/`2×`):** Bust-up framed per character (`neutral`, `smile`, `talk`, `concern`) with saturated hair highlights, bright readable iris reflection, and clean dark silhouette rim.

## 3. UI & Frame System (Double-Bordered Pixel Navy)
- **9-Slice Frames:** Deep navy gradient body (`#10214E` → `#1B3675`), dark outer stroke (`#09122B`), bright ice-cyan outer rim (`#88C8FF`), inner beveled azure line (`#3C6CB4`), crisp 2 px notched pixel corners.
- **Primary CTA / EXPOSE Button:** Warm amber-gold (`#FFC94A` → `#F29927`), bright pale-gold top bevel (`#FFF0A6`), deep umber outline (`#3C2314`), black trefoil emblem & sparkle pips when ready.
- **Dock & Status Icons (`24×24` / `32×32` native):** Orange leather `Bag`, blue spellbook `Skills`, gold goblet `Achievement`, open cream textbook `Learning`, glossy `Heart`, stamped `Coin`, `Gear`, `Target`, green `Check`, glowing `Bulb`, `Trefoil`.

## 4. Environment, Props & X-Ray Anatomy Layers
- **Hospital Campus (`576×368` world = `36×23` tiles @ `16×16` extruded tiles):**
  - Left lane: Dark asphalt road with crisp dashed white centerline, parked white/blue **ambulance** with red cross & animated blue/red siren glints (`pixelfx`), glass-roofed bus stop bench.
  - Top-center building: 2-story pale silver-blue `RADIOLOGY` wing (`RADIOLOGY` royal-blue sign + yellow trefoil), wide frosted glass double doors walking seamlessly into a **cutaway interior lobby** (warm cream marble floor, rounded reception desk with monitor & nurse, waiting plants, wall **Chest X-Ray Lightbox** glowing cool ice-blue).
  - Courtyard Plaza: Brick-bordered warm cream stone walkway leading south to a **circular stepped marble fountain** with animated animated water jets/ripples (`pixelfx`), flanked by lamps, flowerbeds, benches, notice board, oak trees (trunks collide; canopies sit on `Above` layer!), and bright blue 3-blade signpost (`X-Ray Room →`, `CT Room →`, `MRI Room →`) pointing cleanly to right-side ward entrances.
- **3/4 X-Ray Room (`640×360` world):**
  - Cool clinical pale-blue paneled walls, light gray floor tiles with **yellow floor safety boundary stripes**, left **control-booth leaded glass window** overlooking control PC, `"RADIATION SAFETY • Justify • Optimize • Limit"` wall poster with trefoil, ceiling tracks holding **overhead X-ray tube + collimator box**, central **upright chest bucky stand** + patient standing on floor before it (with wheeled X-ray table forward/aside so patient stands naturally on feet), slanted **operator console** on left-mid where blue-scrubs student operates, hazard-labeled mobile cart + potted plant on right.
- **Chest PA Radiograph Anatomy Layers (`192×224` synthetic canvas composite):**
  - Separated pixel-clean translucent layers (`film-bg`, `heart-mediastinum`, `lungs-parenchyma`, `diaphragm-domes`, `posterior-ribs`, `spine-trachea`, `clavicles-left-right`, `scapulae-left-right`, `marker-R-L`, `metal-necklace`, `quantum-noise`) composited dynamically from `ExposureModel` (`DI`, `kVp`, inspiration, rotation, scapula roll, collimation shutters).

## 5. Production Art Route Record (Phase 2)
- `generate2dmedia` (`route_media.py resolve --kind image`) confirmed no paid external API key (`OPENAI/GEMINI/XAI/ARK/FAL`) or local `codex`/`grok` CLI; Antigravity `image-generator` hit 429 capacity cooldown during Phase 0.
- Per Brief 2.2 Fallback, ALL Phase 2–3 sprites, portraits, tilesets, props, UI frames, and layered X-ray radiographs are deterministically crafted via **`astra-pixel-art` / Python PIL + `codeart2d` specs + `pixelfx` (`patch-gg/pixelfx` MIT) atlases**, strictly locked to `art/palette/radtech.palette.json`, inspected at native/zoomed scale via `art/review/`, and completely reversible/swappable via `src/data/assets.manifest.json`. Zero reference image pixels are copied.
