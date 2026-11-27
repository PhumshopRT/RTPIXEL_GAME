# RADTECH PIXEL — Phase 0 Baseline Audit

- **Audit Date:** 2026-11-27
- **Baseline Commit:** `01efe14` (`main` -> branched to `overhaul/v2`; experimental prior art/PixelFX WIP saved separately on `art/character-rebuild` @ `7aa98f2`)
- **Reference Images Sliced:** `docs/reference/ref-hospital.png` (512×288), `docs/reference/ref-xray.png` (512×288)
- **Skill Availability Check (12 Brief Skills):** All 12 present and verified (`jev-system-one`, `phaser-engineer`, `playwright`, `generate2dmedia`, `generate2dsprite`, `astra-pixel-art`, `video2dsprite`, `generate2dmap`, `pixelfx`, `codeart2d` globally in `~/.gemini/config/skills`; `game-playtest`, `radtech-pixel-art-direction` in workspace `.agents/skills`).
- **Media Route Check (`generate2dmedia`):** Python 3.11.9, PIL 12.2.0, numpy 2.4.6, ffmpeg 9.0.2 ready. Zero external paid API keys configured; `codex` / `grok` CLIs not installed; built-in `image-generator` pilot hit HTTP 429 quota (~5h cooldown). Local zero-cost pipeline (`astra-pixel-art` + `pixelfx` + `codeart2d` + `generate2dmap`) is immediately available.

## 1. Baseline Build & Playwright Verification Results

- `npm ci`: exit 0 (`added 20 packages, audited 21 packages`).
- `npm run build` (`tsc -b && vite build`): exit 0 (`2.57s`, 15 modules, bundle `1,299.94 kB` / gzip `349.16 kB` with chunk-size warning).
- **Package Tooling Missing:** No `test`, `lint`, `typecheck`, `check`, `e2e`, `validate:data`, `validate:maps`, or `deploy` scripts exist in `package.json`. Zero automated tests exist in repo.
- **Playwright Audit on `vite preview --host 127.0.0.1 --port 4173`:**
  - `1920×1080` (`docs/screenshots/p0-hospital-1920x1080.png`): canvas `512×288` stretched to `1920×1080` CSS, 0 console/page errors, **`Nunito Sans` font `unloaded`** (relies on `fonts.googleapis.com` CDN).
  - `1280×720` (`docs/screenshots/p0-hospital-1280x720.png`): dock buttons `74×76`, canvas `512×288` stretched to `1280×720`.
  - `844×390` touch landscape (`docs/screenshots/p0-hospital-844x390.png`): virtual joystick (`127×127` at `x:18, y:155`) overlaps `Main Mission` panel; touch `E` button (`59×59` at `x:765, y:167`) overlaps `WASD` hint and `Hospital Map` frame.
  - `390×844` touch portrait (`docs/screenshots/p0-hospital-390x844.png`): zoom-cropped canvas via CSS `object-fit: cover`; NO `"กรุณาหมุนจอ"` rotate prompt; 4th dock button (`Map` at `x:160`) collides behind `MAYA` dialogue box (`x:161`).
  - Quest flow (`docs/screenshots/p0-dialogue-mentor.png`, `docs/screenshots/p0-xray-room.png`): Mentor → Reception → Radiology door reachable via WASD+E, `MutationObserver` recorded **`8` DOM detach/re-attach mutations of the live Phaser `<canvas>`** during a single short flow.
  - Skills modal (`docs/screenshots/p0-skills-modal.png`): HTML corruption bug (`rtlass`, `ic="s`, `lekil`) makes every skill node invisible/unusable.
  - Noise Lab reload (`docs/screenshots/p0-noise-lab-reload.png`): **P0 crash** `TypeError: Cannot read properties of undefined (reading 'setPosition')` leaving a blank navy canvas.

## 2. Current Architecture Map

| Layer | File(s) | Current Responsibility | Key Structural Issues |
|---|---|---|---|
| Entry & Config | `src/main.ts`, `vite.config.ts`, `index.html` | Boots `512×288` `Phaser.CANVAS`, loads DOM shell via `mountApp(game)` | Not `1280×720`; DOM controls/HUD fight Phaser canvas; Google Fonts CDN in CSS breaks offline |
| Scenes | `src/game/hospital-scene.ts` (266 lines) | 32×18 top-down yard + 16px hidden tilemap + `.5` backdrop + `.15` spritesheet | No cutaway lobby; player `depth = 30` always draws over props at `depth = 5`; synchronous tile generation in `create()`; keys not reset on blur/modal |
| | `src/game/room-scene.ts` (99 lines) | Non-walkable `320×180` side-view room (`zoom 1.6`) + patient entrance tween | Side-view (not 3/4 REF-XRAY); patient stands visually on top of table; 2 duplicate `SHUTDOWN` handlers; non-interactive room |
| | `src/game/dungeon-scene.ts` (113 lines) | Noise Lab quiz dungeon | Reads `this.player.setPosition` before `this.player` created (P0 crash); rectangle-drawn enemies; off-reference |
| UI & App Loop | `src/ui/app.ts` (233 lines), `src/ui/rpg.css`, `src/styles.css` | Monolithic global state + full `root.innerHTML` string templating on every click | Re-parents Phaser canvas on render; dead pre-RPG `hub()`/`mission()`/`techniquePanel()` HTML & 58KB CSS bloat; HTML string slice bug kills `skillPanel()` |
| Data & Logic | `src/game/cases.ts`, `content.ts`, `progression.ts`, `simulation.ts`, `types.ts` | 5 cases, 20 skills, items, quests, schema 5 save, simplified scoring + inline SVG X-ray | Cases 2–5 hardcoded to validate `Chest PA` in `app.ts`; no `ExposureModel` (`E`, `DI`, 15% rule); no `getModifiers()`; linear numeric `questStep 0..5` |
| Network Stub | `src/game/network/contracts.ts` | TypeScript multiplayer interfaces only | Keep untouched as future boundary |

## 3. Bug Inventory (Including Popular Phaser Pitfalls Check)

| ID | Sev | Area / Phaser Pitfall | Summary & Exact Reproduction |
|---|---|---|---|
| BUG-01 | **P0** | Spawn / Save Load in Collider (`dungeon-scene.ts:42,63`) | Load save with `currentZone: "noise-lab"` and `worldPositions["noise-lab"]` defined → reload page → `TypeError: Cannot read properties of undefined (reading 'setPosition')` because `request-world-position` fires before `this.player` exists (`p0-noise-lab-reload.png`). |
| BUG-02 | **P0** | Broken Skill Tree Render (`app.ts:44`) | Open `Skills` from HUD (`p0-skills-modal.png`) → `SKILLS.map(...).join('')` creates a string, then `nodes[SKILLS.indexOf(s)]` slices single characters producing broken HTML (`rtlass`, `ic="s`, `lekil`). Zero skills can be viewed or learned. |
| BUG-03 | **P0** | Canvas Detach / Destroy Thrash (`app.ts:209`) | Any UI click (dialog, menu tab, console stepper) replaces `root.innerHTML` and re-appends `gameRef.canvas` (`8` canvas removals observed in 1 flow), breaking touch pointer captures and resizing. |
| BUG-04 | **P0** | Cases 2–5 Broken Validation (`app.ts:137,183`) | Start any non-`chest-pa` case (`chest-lateral`, `hand-pa`, `wrist-pa`, `knee-ap`) → `startCase` forces `positionChoice='PA'` and `confirm-position` requires `positionChoice==='PA' && poseChoice==='clinical'`. |
| BUG-05 | **P1** | Keys Stuck / Movement Through Modals (`hospital-scene.ts:78-92,110`, `app.ts:47`) | Hold `KeyD` and click `Bag`/`Skills` OR alt-tab (`window.blur`) → key stays down or scene continues updating behind dimmed modal; `E` still triggers world dialogue while modal is open. |
| BUG-06 | **P1** | Collider / Spawn Safety (`hospital-scene.ts:68,236`) | Clamping `worldPositions.academy` to `[20..492, 20..268]` can place player inside wall tiles or prop blockers (`reception` `150,151`, `bench` `373,153`, `bus shelter` `88,160`). No corner-slide push (≤ 6 px) exists. |
| BUG-07 | **P1** | Fixed Depth Sort & Tile Seams (`hospital-scene.ts:47,104,132`) | Player has fixed `depth = 30`, props `depth = 5` (player walks on top of trees/fountain/lamps). Runtime tileset lacks 1 px extrusion, risking seam bleeding under fractional scale. |
| BUG-08 | **P1** | Scene Shutdown Listener / Timer Hygiene (`room-scene.ts:76,78`, `hospital-scene.ts:232`) | `RoomScene` attaches duplicate `SHUTDOWN` callbacks without stopping active `patientPoseTween`; `HospitalScene.createNpc` spawns `time.addEvent` loops without explicit shutdown cleanup. |
| BUG-09 | **P1** | Mobile Landscape Overlap & Portrait Flow (`rpg.css:35-48`) | At `844×390`, virtual joystick covers `Main Mission` and touch `E` overlaps `Hospital Map`; at `390×844`, canvas crops off-screen and dialogue covers `Map` dock button with no rotate prompt. |
| BUG-10 | **P1** | External Font & Missing Thai Segmentation (`styles.css:1`, `hospital-scene.ts:73`) | `Nunito Sans` fails CDN load (`unloaded` in headless check); Phaser in-world `Text` uses `'7px monospace'` without `testString`/padding or `Intl.Segmenter('th')`, risking tone-mark clipping and mid-syllable wraps. |
| BUG-11 | **P1** | Fake Minimap, Static Hearts & Non-Functional Exposure Model | `hospital-map` is static CSS divs; X-ray `♥ ♥ ♥` never decrements on retake; `simulation.ts` ignores AAPM TG-116 `DI`, inverse-square/kVp^5 `ExposureModel`, and posterior rib/clavicle/scapula visual layers. |
| BUG-12 | **P2** | Dead Code Bloat & Base Path Hygiene Check (`app.ts:91-100`, `styles.css:1-7`) | 90+ lines of obsolete pre-RPG UI and styles remain compiled; external `@import` Google Fonts URL violates offline/Pages independence (`BASE_URL` must back self-hosted fonts & `assets.manifest.json`). |

## 4. Reference Comparison Gap List (`1280×720` Target)

### 4.1 `REF-HOSPITAL` (`docs/reference/ref-hospital.png`) vs Current `HospitalScene`
1. **Canvas & HUD Architecture:** Baseline runs `512×288` + HTML DOM overlay; target requires `1280×720` Phaser canvas with zoom-3 world camera (`~427×240` px @ `16×16` tiles, per JEV) and zoom-1 `UIScene` with crisp navy double-border pixel 9-slice frames and golden primary action styling.
2. **HUD Slot Mismatch:**
   - Top-left card matches concept, needs clean chibi portrait + `"Lv.1  Radiography Student"` + `0 / 100`.
   - `Main Mission`: baseline reads `"พบพี่มายา..."`; reference reads `"ไปที่แผนกรังสีวิทยา และรับเคสแรกของคุณ"`.
   - Bottom-left Dock: baseline has `Bag / Quest / Skills / Map`; target Brief 5.1 specifies **4 buttons: `Bag`, `Skills`, `Achievement`, `Learning`** (`~96×92` at `x≈23, y≈608`, step `~110` px).
   - Bottom-right Dialogue: baseline lacks portrait breaking top edge, typewriter cadence (`▼` blink), `"Welcome to Radiology! / มาฝึกเป็นนักรังสีเทคนิคกันเถอะ!"`, and NPC facing player on interact.
   - `Hospital Map` Minimap: baseline is static fake CSS boxes; target needs live clickable minimap plotting dynamic player beacon & quest pin and opening the full map modal.
3. **World Environment Gaps:**
   - **No Cutaway Lobby:** Baseline `RADIOLOGY` building has blocked exterior doors (`putTileAt(7,15..16,7)` doesn't enter building) and places reception counter/chairs awkwardly outside on the sidewalk! Target requires **walkable cutaway indoor lobby** (counter, red-cross cap nurse, PC, potted plants, chest X-ray lightbox).
   - **Missing Elements:** Animated **circular water fountain**, road + parked **ambulance with flashing siren lights** + glass bus shelter on left, **3-way blue signpost** (`X-Ray Room →`, `CT Room →`, `MRI Room →`) leading to right-side doorways (X-Ray playable; CT/MRI locked with condition notice), `!` / `?` / bouncing `▼` objective markers, flowerbeds, benches, lamps, and canopy foliage in `Above` depth layer so players walk smoothly behind treetops.
   - **Visual Craft:** Code-drawn characters (`128×192` @ `.15`) read flat/jagged (`p0-hospital-1280x720.png`) compared to 2.5-head chibi reference proportions, upper-left cel shading, and crisp dark outlines.

### 4.2 `REF-XRAY` (`docs/reference/ref-xray.png`) vs Current `RoomScene`
1. **Perspective & Interactivity:** Baseline is static **side-view** `320×180` (`p0-xray-room.png`); patient floats visually atop a table, radiographer stands frozen behind a console, and procedures happen in centered DOM modals covering the whole room. Target requires **3/4 front view**, single full-screen `1280×720` room with **ceiling X-ray tube**, **upright chest stand** (patient in pale-blue gown standing before bucky, table forward/yellow floor safety markings), **control booth observation window** on left, `"RADIATION SAFETY • Justify • Optimize • Limit"` poster, mobile radiation cart + plant on right, and **player in blue scrubs walkable/clickable across 3 stations** (`Verify/Position → Patient`, `Collimate → Tube`, `Technique/Expose → Console`).
2. **HUD & Controls Mismatch:**
   - Top center: needs target icon + `"Mission : Take a Chest X-Ray"` + 5 connected circular nodes turning green-checked per step.
   - Top-right: **3 ALARA Hearts** (functional retake deduction!), Coins, Gear.
   - Top-left: `VERIFY PATIENT / POSITION / COLLIMATE` green-checkmark checklist (`21,122–237,241`).
   - Right: Tall `"Image Preview"` (`1004,149–1267,440`) rendering dynamic layered chest radiograph from player values with scan-reveal effect, plus `"Tip!"` lightbulb card (`1004,448–1267,540`).
   - Bottom-left: Ponytail mentor portrait (`Maya`, `0,520–153,720`) + crisp speech bubble (`145,551–371,624`).
   - Bottom-center Console: Simplify baseline's `kVp/mA/Time/SID/OID` into clean **`kVp` / `mAs` (R10 steps) / `SID` (`100–180 cm`)** hold-to-accelerate steppers + large golden **`EXPOSE`** button (`909,585–1081,677`) with trefoil, sparkles when ready, and breathing 2-breath hold mechanic.
3. **Clinical Simulation Engine Missing:** Needs real pure-TS `ExposureModel` (`E`, `DI = 10·log10(E)`, AAPM TG-116 bounds, 15% rule, posterior ≥10 ribs visibility, clavicle symmetry, scapula clearance, R/L marker, dose proxy) reflected visually inside layered radiographic rendering.
