# RADTECH PIXEL — Overhaul Master Plan & Backlog (v2)

## Standardized Asset & Review Paths
- Art bible: `docs/ART_BIBLE.md`
- Palettes: `art/palette/`
- Asset specs: `art/requests/`
- Raw intermediates (large video excluded via `.gitignore`): `art/raw/`
- Visual inspection sheets: `art/review/`
- Runtime assets: `public/assets/`
- Asset manifest: `src/data/assets.manifest.json`
- Reference overlays (dev only, never shipped in game): `docs/reference/ref-hospital.png`, `docs/reference/ref-xray.png`

---

## Phase Checklist & Status

### Phase 0 — Audit (DONE)
- [x] `[P0][playwright→game-playtest]` Baseline `npm ci` + `npm run build` + `vite preview` audit across `1920×1080`, `1280×720`, `844×390`, `390×844` (`docs/screenshots/p0-*.png`)
- [x] `[P0][phaser-engineer]` Code & bug audit including Phaser lifecycle, Noise Lab reload crash repro, broken HTML skill tree repro (`docs/AUDIT.md`)
- [x] `[P0][jev-system-one]` Live architectural decisions logged (`docs/DECISIONS.md`, `req_01a21b7ea0ef731fb4624f517d8c932a`)
- [x] `[P0][phaser-engineer]` Slice `docs/reference/ref-*.png`, create `docs/PLAN.md`, `docs/CONTENT_REVIEW.md`, `docs/CREDITS.md`, and concise `AGENTS.md`

### Phase 1 — Clean Foundation & Tooling (DONE)
- [x] `[P1][phaser-engineer]` Install & configure `vitest`, `eslint` (+ TS rules), `prettier`, `@playwright/test`, and package scripts (`dev`, `build`, `preview`, `typecheck`, `lint`, `test`, `validate:data`, `validate:maps`, `e2e`, `check`, `deploy`)
- [x] `[P1][phaser-engineer]` Build `src/core/`: `EventBus` (strict typed events), `GameStore`, `SaveManager` (`radtech-pixel-profile` schema `5→6` migration + corrupt `.bak` recovery + `tests/fixtures/schema5.json`), `InputManager` (WASD/Arrows + E/Space/Enter + Esc + shortcuts `B/K/U/L/M/J` + blur/scene-change reset + touch state), `SceneRouter` (clean `'shutdown'` listener/timer/tween registry), `AudioManager` (WebAudio fallback synth with zero missing-file errors), `i18n` (`th`/`en`), `featureFlags` (legacy disabled by default)
- [x] `[P1][phaser-engineer]` Build `src/core/ThaiText.ts`: self-hosted OFL fonts (`Noto Sans Thai` + `Silkscreen` in `public/assets/fonts/`), `document.fonts.load` gate in `PreloadScene`, `testString` + vertical padding + resolution scaling, `Intl.Segmenter('th', { granularity: 'word' })` wrapper with safe fallback
- [x] `[P1][phaser-engineer]` Build `src/data/assets.manifest.json`, `tools/validate-data.ts`, `tools/validate-maps.ts`, `BootScene`, `PreloadScene`, `?ref=hospital|xray` 50% dev overlay, `F1` physics debug, and `VITE_TEST_HOOKS=1` (`window.__RTPIXEL__`)
- [x] `[P1][phaser-engineer→playwright]` Unit tests (`SaveManager`, `ThaiText`, `SceneRouter` leak checks) + Playwright boot E2E passing full `npm run check && npm run e2e`

### Phase 2 — HospitalWorld (`REF-HOSPITAL`) (DONE)
- [x] `[P2][radtech-pixel-art-direction]` Author `docs/ART_BIBLE.md` locking chibi 2.5-head proportions, upper-left cel shading, and palette (`art/palette/`)
- [x] `[P2][generate2dmap]` Design extruded `16×16` Tiled JSON campus (`src/data/maps/hospital.json`) with cutaway lobby, `Ground`/`Decor`/`Collision`/`Above`/`Objects` layers, walkable glass door, right-side `X-Ray / CT / MRI` doors, road + bus bay + fountain courtyard
- [x] `[P2][generate2dmedia→astra-pixel-art→pixelfx]` Produce tileset (1 px extruded), building/lobby props, chibi player (white coat 4-dir walk/idle), NPCs (female doctor `!`, male glasses doctor, red-cross nurse, senior student), ambulance siren & animated water fountain (`pixelfx`), portraits (`smile/neutral/talk/concern`), and double-bordered 9-slice UI frames/icons
- [x] `[P2][radtech-pixel-art-direction]` Visual review against `docs/reference/ref-hospital.png` + register in `src/data/assets.manifest.json`
- [x] `[P2][phaser-engineer]` Implement `HospitalWorld` (normalized diagonal velocity, small foot hitbox + 6 px corner-slide nudge, foot-Y depth sort, A* click/tap ground walk using `validate-maps` grid, `▼`/`!`/`?` world pins) and separate `zoom = 1` `UIScene` matching `REF-HOSPITAL` `1280×720` coordinates (4 dock buttons `Bag / Skills / Achievement / Learning`, live clickable `Hospital Map` minimap, typewriter Dialogue panel, non-overlapping touch joystick + E)
- [x] `[P2][playwright→game-playtest]` E2E gate: spawn→door walk, wall/corner non-stick check, wrong-order X-Ray door guard + Garden S1 marker pickup, NPC dialogue, screenshot comparison against `REF-HOSPITAL`

### Phase 3 — XRayRoom (`REF-XRAY`) (NEXT)
- [ ] `[P3][jev-system-one]` Lock Skill Tree balance & procedure rubric/difficulty parameters in `docs/DECISIONS.md`
- [ ] `[P3][radtech-pixel-art-direction→generate2dmedia→astra-pixel-art→pixelfx]` Create 3/4 view room backdrop & separated equipment layers (ceiling tube/collimator, upright chest stand, table, console, control window, `"RADIATION SAFETY • Justify • Optimize • Limit"` poster, hazard cart, plant), blue-scrubs player, ponytail mentor Maya portrait + speech bubble, patient poses, layered Chest PA radiographic anatomy (`lungs`, `ribs` 10+, `diaphragm`, `heart`, `clavicles`, `scapulae`, `noise`), and `pixelfx` exposure flash / warning beacon / image scan sweep
- [ ] `[P3][phaser-engineer]` Implement pure `src/systems/ExposureModel.ts` + `src/systems/Procedure.ts` (`Chest PA` data in `src/data/cases/chest-pa.json`): 5 stations/steps (`Verify Patient`, `Position`, `Collimate`, `Technique + 2nd-breath hold`, `Expose & Review`), `E`, `DI` TG-116 bands, `kVp 40..150`, R10 `mAs`, `SID 100..180`, 3 ALARA retake hearts, zero-heart retryable debrief, structured corrective feedback
- [ ] `[P3][phaser-engineer]` Implement walkable 3-station `XRayRoom` scene (Patient / Tube-Collimator / Console — click-to-walk + keyboard) + `XRayUIScene` matching `REF-XRAY` (`Mission : Take a Chest X-Ray` 5-pip bar, checklist, `Image Preview` scan reveal, `Tip!`, `kVp/mAs/SID` hold-to-accelerate steppers, golden `EXPOSE` with sparkles & cursor cue)
- [ ] `[P3][playwright→game-playtest]` Gate: unit tests on `ExposureModel`, E2E pass flow, fail/retake heart loss, 0-heart retry flow, and screenshot vs `REF-XRAY`

### Phase 4 — Chapter 1 Progression, Skill Tree & Menus
- [ ] `[P4][phaser-engineer]` Implement `QuestSystem` (`locked → available → active → ready_to_turn_in → completed`, Ch.1 `Q1`, `Q2`, `Q3`, `S1` lost R/L marker in garden, `S2` safety board quiz), `SkillTree` (`src/data/skills.json`, 4 branches × 4–5 tiers, single `getModifiers()`, SVG/canvas tree connectors, confirm dialog, coin respec, unit tests for prereqs/cycles/save-load), `Bag` key items, `Achievement` (~10 items), `Learning` (5 lessons + 3–5Q quizzes with EXP), `Settings` (BGM/SFX, TH/EN i18n, text speed/size, hints, keybinds, 2-step save reset), `TitleScene` (`New Game / Continue / Settings`)
- [ ] `[P4][playwright→game-playtest]` Gate: level up → gain SP → learn skill → observable modifier effect in next X-Ray case, reload persistence, schema 5 save migration E2E

### Phase 5 — Polish, Accessibility & QA Matrix
- [ ] `[P5][pixelfx→phaser-engineer]` Scene transitions, WebAudio SFX/ambient, UI sound feedback, EXPOSE/level-up/coin/fountain/siren juice, keyboard navigation & 44px touch targets
- [ ] `[P5][playwright→game-playtest]` Run full QA matrix (`1920×1080`, `1366×768`, `1280×720`, `844×390`, `390×844` rotate prompt), desktop FPS >= 60 check, 10× scene restart listener/object leak check, 3-minute headless random-walk bot -> `docs/QA_REPORT.md`

### Phase 6 — Legacy Features Review & Deploy
- [ ] `[P6][jev-system-one→phaser-engineer]` Live JEV review of legacy features (`Noise Lab`, `Nora Shop`, `Crafting`, `Relationships`, `Cases 2-5`); re-enable/adapt passing items behind clean tests
- [ ] `[Deploy][playwright]` Merge `overhaul/v2` → `main` after Section 9 DoD passes, build with GitHub Pages base, verify with `vite preview`, deploy `gh-pages`, and verify live published URL in Playwright
