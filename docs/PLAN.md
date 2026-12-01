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

### Phase 3 — XRayRoom (`REF-XRAY`) (DONE)
- [x] `[P3][jev-system-one]` Lock Skill Tree balance & procedure rubric/difficulty parameters in `docs/DECISIONS.md` (`req_01a21b9a83dc78fb9bc426b092ee7bb6`)
- [x] `[P3][radtech-pixel-art-direction→generate2dmedia→astra-pixel-art→pixelfx]` Create 3/4 view room backdrop & separated equipment layers (`xray-room-walls.png`, `xray-equipment.{png,json}`, `xray-actors-strip.png`, `xray-chest-layers.{png,json}`) + `pixelfx` scanner sweep, heart lost, & golden EXPOSE sparkle
- [x] `[P3][phaser-engineer]` Implement pure `src/systems/ExposureModel.ts` + `src/systems/ProcedureSystem.ts` + `src/systems/SkillTreeSystem.ts` (`Chest PA` data in `src/data/cases/chest-pa.json`): 5 steps, `E`, `DI` TG-116 bands, `kVp 40..150`, R10 `mAs`, `SID 100..180`, 3 ALARA retake hearts, zero-heart retryable debrief, structured corrective feedback
- [x] `[P3][phaser-engineer]` Implement walkable 3-station `XRayRoomScene` (`640×360` @ `zoom 2`) + `XRayHudView` (`ChestXrayPreview` + `StationDrawer` matching `REF-XRAY`, hold-to-accelerate steppers, golden `EXPOSE`, post-exposure clinical review)
- [x] `[P3][playwright→game-playtest]` Gate: 7 unit tests on `ExposureModel` + `xray.spec.ts` passing (3-heart -> 0-heart retry reset, full Grade S `100/100` workflow, 844×390 responsive screenshot vs `REF-XRAY`)

### Phase 4 — Chapter 1 Progression, Skill Tree & Menus (DONE)
- [x] `[P4][phaser-engineer]` Implement `QuestSystem` (`locked → available → active → ready_to_turn_in → completed`, Ch.1 `Q1`, `Q2`, `Q3`, `S1` lost R/L marker in garden, `S2` safety board quiz), `SkillTreeSystem` (`src/data/skills.json`, 4 branches × 4 tiers, single `getModifiers()`, drawn DAG tree connectors in `MenuModals`, confirm dialog, 100-coin respec, unit tests for prereqs/cycles/save-load), `Bag` key items, `AchievementSystem` + modal (10 items), `LessonSystem` + interactive quiz UI (5 lessons + 3–4Q quizzes with EXP), `Settings` (BGM/SFX, TH/EN i18n, text speed/hints, keybinds, 2-step save reset), `TitleScene` (`New Game / Continue / Settings`)
- [x] `[P4][playwright→game-playtest]` Gate: level up → gain 1 SP cleanly → learn skill → observable `+1` ALARA heart (`4` hearts) in next X-Ray case, Learning quiz S2 completion, live TH→EN locale switch, reload persistence, schema 5 save migration E2E

### Phase 5 — Polish, Accessibility & QA Matrix (DONE)
- [x] `[P5][pixelfx→phaser-engineer]` Scene fade transitions (`180 ms`), WebAudio volume-synced SFX cues, PixelFX celebration burst (`fx-level-up`), keyboard `Tab/Enter/Esc` navigation, and `>= 44 CSS px` touch hit zones on `844×390` landscape
- [x] `[P5][playwright→game-playtest]` Run full QA matrix (`1920×1080`, `1366×768`, `1280×720`, `844×390`, `390×844` rotate prompt), desktop `60.5 FPS` avg check, `10×` scene restart listener leak check, 3-minute (`180.2 s`, `702` actions) headless random-walk bot -> `docs/QA_REPORT.md`

### Phase 6 — Legacy Features Review, GitHub Pages Deploy & Bug Audit (DONE)
- [x] `[P6][jev-system-one→phaser-engineer]` Live JEV P6 evaluation (`req_01a21bbb77c27343b85c20fa311c0a2b`, `conf 1.00`): keep `Noise Lab`, `Nora Shop`, `Crafting`, `Relationships`, `Collection`, and `Cases 2–5` cleanly disabled behind `featureFlags` (tested in `featureFlags.test.ts`) for Chapter 2 while preserving `schema 5→6` migration
- [x] `[Deploy][playwright]` Created public repo `PhumshopRT/RTPIXEL_GAME` (`phumshop` remote), pushed `main` & `overhaul/v2`, deployed clean production build (`VITE_TEST_HOOKS=0`, base `/RTPIXEL_GAME/`) to `gh-pages` (`https://phumshoprt.github.io/RTPIXEL_GAME/`), and verified live in Playwright (`0` console/page/HTTP errors)
- [x] `[QA][bugHunt]` Fixed modal/drawer interior click-through shields, patient ID/DOB/order safety gate (`mandatoryRetake`), same-tick dialogue `E` reopen/skip guards, blocked-tile click fallback, `Esc`/locale/`reviewModal` lock hierarchy, quiz explanations, and Settings reset -> `TitleScene` (`23/23` unit + `18/18` Playwright including zero-shortcut organic Chapter 1 playthrough)

---

## MMORPG Expansion Execution (Approved 2026-11-27 · Mode: Single-Player + AI Fellows Priority `1B`, Zero Art Degradation, PvP Deferred)
Master blueprints live in [NEXT_INDEX.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_INDEX.md) and [NEXT_ROADMAP.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_ROADMAP.md).

### Expansion Phase 0 — Core Hygiene, Bugfixes & Monolith Split (DONE)
- [x] `[Exp-P0]` Fix `bug.save.01` (`SaveManager` schema-6 `legacyState` loss) + keep regression unit test
- [x] `[Exp-P0]` Fix `bug.ux.01..04` (`fx-level-up` modal overlap, `StationDrawer` toast overlap, NPC `E - คุย` vs `!` overlap, EN localization & Settings `fontScale` / `showHints` / `TitleScene` New Game confirm)
- [x] `[Exp-P0]` Wire `featureFlags`, defer unused `~708 KB` FX preloads, configure Vite `vendor-phaser` chunk split (`index 196.83 kB` + `vendor-phaser 1,194.42 kB`)
- [x] `[Exp-P0]` Split `MenuModals.ts` (`789` lines) & `HospitalWorldScene.ts` (`712` lines) into focused sub-modules (`src/ui/modals/*`, `src/scenes/hospital/HospitalWorldProps.ts`)
- [x] `[Exp-P0]` Resolve `npm run format:check` across all tracked files and pass `npm run check` (`25/25` unit) & `npm run e2e` (`18/18` E2E)

### Expansion Phase 1 — Art Lock, Pooled FxManager & 14-Joint Rig Spike (DONE)
- [x] `[Exp-P1]` Pooled `FxManager` (`MAX_ACTIVE_FX = 12`) + `FlashGovernor` (WCAG 2.3.1 max 3 flashes/1000ms) + `settings.reducedMotion` toggle in Settings modal
- [x] `[Exp-P1]` Fixed `#bug.ux.03` mobile joystick HUD overlap on `844×390` (`TouchControls` moved to `(88, 344, r=48)`)
- [x] `[Exp-P1]` Built 2-Day `PatientPoseRig` 14-joint pixel spike (`tools/art/build_patient_rig.py`, `src/systems/PoseRigMath.ts`, `src/game/rig/PatientPoseRig.ts`, `public/assets/patient-rig-parts.{png,json}`) matching `#141A33` outline + 52-color Art Bible (`29/29` unit, `19/19` E2E, `1280×720` PA/Lat visuals verified)

### Expansion Phase 2 — Multi-Pose Clinical (`6` ท่า), v1 Skills (`30` โหนด) & `10`-Slot Paper-Doll (DONE)
- [x] `[Exp-P2]` Built `PoseEvaluator.ts` + generalized `ExposureModel.ts` + unlocked `Cases 2–5` & `C-Spine Lat` (`chest-lateral`, `hand-pa`, `wrist-pa`, `knee-ap`, `c-spine-lat`) with bespoke `xray-proj-layers` pixel radiographs & CR Tube tilt (`-20°..+20°`)
- [x] `[Exp-P2]` Upgraded `SaveManager` to schema `v7`, piecewise `Lv.1–99` EXP curve (preserving Lv.1–3 baseline & monotonic continuity), `SpecId` (`Lv.25`), `hotbarSlots[6]`, `Free Respec <= Lv.25`, and expanded `skills.json` to `30` v1 nodes (`6 Common + 4×6 Spec`) + `HotbarSystem` (`Key 1–6`)
- [x] `[Exp-P2]` Implemented `EquipmentSystem` (`10` slots), `CharacterGearModalView` (`Key C`), and `$0` pixel `paper-doll-layers` synced live onto `HospitalWorldScene` player sprite (`34/34` unit, `21/21` E2E, `1280×720` visuals verified)

### Expansion Phase 3 — Expanded Hospital Zones, 7 Shops, Craft Bench & QA Lab (DONE)
- [x] `[Exp-P3]` Built `zones.json` (`13` zones: `9` early active + `4` Phase 6 gated wings), `ZoneSystem` (`visitZone`, `isPorterUnlocked`, `canEnterZone`, `fastTravel`), multi-zone `HospitalWorldScene`, `$0` pixel `zone-props.{png,json}` (`10` props), and connected Tiled maps (`hospital` Plaza + `7` zone JSONs) verified `100%` BFS reachable & bidirectional Warp Parity (`4,972` reachable tiles)
- [x] `[Exp-P3]` Graduated `noiseLab`, `noraShop`, and `crafting` flags to `true`, built Interactive Atlas + Porter Fast Travel (`WorldAtlasModalView` on `Key M`), `ShopSystem` + `CraftingSystem` (`ShopCraftOverlayModal` hosting `7` shops + `5` 100%-deterministic Craft Bench recipes + `40%` sellback), `QaEngine` + `QaLabOverlayModal` (`5` simulated radiographic defect cases), and Bag `[Use]` Stamina consumables (`39/39` unit, `22/22` E2E, `1280×720` visuals verified)

### Expansion Phase 4 — Scatter Crypt Dungeon #1 MVP, AI Fellows & Token Pity (DONE)
- [x] `[Exp-P4]` Built `dungeon.scatter_crypt` (`DungeonScene`, `58×18` 4-chamber darkroom map, `$0` 16-bit `dungeon-crypt.{png,json}` atlas with Mottle Slime, Artifact Mimic, Compton Scatter Bat, Foggy Grid Wraith Mini-Boss, Lord Scattered Photon Boss, Lead Dome & Collimator Beam VFX)
- [x] `[Exp-P4]` Built `DungeonSystem` (`RunScore` + `ALARA Perfection +15%`, 6-run Duty Token Pity Guarantee, Codex Card `card-scattered-photon`), `FellowSystem` (`Fellow Sompong`, `Fellow Mali <65% Heal`, `Dr. Keng AI Hint + DPS`), `FellowPartyModalView` in `zone_guild_hall`, Async Lobby Ghost in `zone_garden`, and `DungeonOverlayView` (`20s` Tactical Clinical Bursts + Grade `S/A/B/C` Debrief Card) (`41/41` unit, `23/23` E2E, `1280×720` visuals verified)

### Expansion Phase 5 — Authoritative Multiplayer (`Colyseus SG + Supabase`), Quick-Chat & PDPA (DONE)
- [x] `[Exp-P5]` Upgraded `SaveManager` to schema `v8` (`v5/v6/v7 → v8` migration keeping `legacyState`), built `PdpaSafetySystem` (`ม.20` age bracket, `ม.26` 13-digit Thai Citizen ID / phone / non-SIM HN redaction, `16` clinical Quick-Chat presets, rate limit, mute/report), `InterpolationBuffer` (`20 Hz → 100 ms` `Math.round` + `32 px` snap), and offline-first `MultiplayerClient`
- [x] `[Exp-P5]` Authored deployable Singapore Colyseus TS + Supabase PostgreSQL server package (`server/src/rooms/{HospitalChannelRoom,DungeonInstanceRoom}.ts`, `server/src/shared/ServerValidator.ts`, `server/supabase/migrations/001_init_radtech_v8.sql`) and wired `FellowPartyModalView` 3-tab hub (`Key P` + Guild Hall Board) (`45/45` unit, `24/24` E2E verified)

### Expansion Phase 6 — Full Endgame Modalities (`CT / MRI / RT / NucMed · Lv.99`) (DONE)
- [x] `[Exp-P6]` Graduated `ctMriWings`, `collection`, and `relationships` to `true`, unlocked all `13` connected walkable hospital zones (`zone_ward_{ct,mri,rt,nucmed}` with `$0` props `ct-gantry`, `mri-scanner`, `linac-gantry`, `pet-scanner` and interactive SIM consoles, `7,955` total reachable tiles, `100%` warp parity)
- [x] `[Exp-P6]` Expanded `skills.json` to exact `76` acyclic nodes (`12 Common + 4×16 Spec`, keeping `30` v1 nodes intact) with `Lv.75+` Dual Specialization UI, added `5` playable dungeons (`scatter_crypt`, `helix_vortex`, `tesla_quench`, `bunker_isocenter`, `isotope_vault`) with `$0` boss art & educational Clinical Bursts, built `CollectionSystem` (`5` Boss Codex Cards + `4` Department Mentors), added `Skull Caldwell (-15°)` & `L-Spine AP` (`8` X-Ray Cases), verified `48/48` unit + `26/26` E2E + `5` Viewports QA Matrix, merged to `main` & deployed `gh-pages`

---

## Combat & Dungeon Expansion MVP Vertical Slice (`feat/combat-dungeon-mvp`, Phases 1–4)

### Combat Phase 1 (`ph.combat.1`) — P0 Fixes, Skill Wiring & Pure-TS 20Hz `CombatCore` (DONE)
- [x] Fixed `SaveManager` (`clearedDungeons` preservation/recovery + quarantined corrupt `.bak`), E2E screenshot isolation (`test-results/e2e-screenshots/`), Hotbar 3-input parity (`Digit` / `Numpad` / HUD click), `KeyP` modal lock, `minLevel` dungeon gate, PDPA overlap, mobile `>=44 CSS px` touch HUD, `expText` sizing
- [x] Fixed `SkillTreeSystem` (`respecSkills` Lv>25 + 6 passive types `ct_pitch_cue`, `ct_drl_alert`, `mri_sar_cue`, `mri_interlock`, `rt_decay_clock`, `rt_uptake_cue` wired to UI/consoles)
- [x] Extracted Pure-TS 20Hz `CombatCore` (`0` Phaser imports, 27 active dungeon skill effects, 16 statuses + CC DR, 3-hit chain, 2-charge Dash + Perfect Dodge, ALARA Focus, Ult Gauge, Boss Break `1200ms` counter, `<=30%` gear cap) + `validate-combat-data.ts`

### Combat Phase 2 (`ph.combat.2`) — Monster AI, Attack Tokens, Boss Phases & AI Fellows (DONE)
- [x] Authored `monsters.json` (8 species + 4 affixes + `"ในความจริง"` field notes) & `aiProfiles.json` (8 archetypes)
- [x] Implemented `AttackTokenPool`, `ThreatTable` (15% hysteresis), `MonsterAI` (10-state HFSM, A* no-corner-cut, 2000ms stuck guard, LOD), `BossScript` (2P `boss.fog_wraith` / 3P `boss.lord_scatter` + soft enrage), `AiFellowController` (`sompong`/`mali`/`dr_keng`), and `F1` Dev AI Overlay (`VITE_TEST_HOOKS=1` only)

### Combat Phase 3 (`ph.combat.3`) — PixelFX Batch 1 & Photosensitive Safety (DONE)
- [x] Baked `$0` Batch 1 PixelFX atlases (`pixelfx-core-ui`, `pixelfx-combat-common`, `pixelfx-crypt-pack` via `pixelfx-workbench --no-actor`, strict 51-color `radtech.palette.json`, 0 semi-alpha, strobe-sanitized) + `fxBindings.json` + `validate-fx-safety.ts`
- [x] Implemented cross-scene `globalFlashGovernor` (`<=3/1000ms` WCAG 2.3.1), world vs HUD `FxManager` isolation, integer `Seg-Beam` (no rotated baked sprites), pooled colorblind-safe telegraphs (`GFX-Pool`), and `Tween-Bbox` status overlays

### Combat Phase 4 (`ph.combat.4`) — Scatter Crypt 68×22 MVP Slice, Loot, HUD, Save v9 & QA (DONE)
- [x] Expanded `dungeon_scatter_crypt.json` (`68×22`, 5-tile doorways, Lead Baffle Pillars, Chamber 2 Shutter A/B puzzle, `enemy-lead-baffle-golem` & `enemy-collimator-drone` sprites, `(0.5, 1)` enemy feet pivot) while keeping classic `58×18` arena for endgame dungeons #2–5
- [x] Activated `DEFAULT_FEATURE_FLAGS.combatV2Core = true`, upgraded Combat HUD (ALARA Focus, Ult %, Dash x2 pips, Break Gauge) + dynamic `DungeonOverlayView` (Non-DPS fellow summary, `"ในความจริง"` bestiary notes, Interactive Boss Chest)
- [x] Implemented `LootSystem` (on-kill banked crafting materials, `N=6` pity, rarity badges, `set.alara_sentinel` 2pc/4pc + Duty Token Quartermaster exchange), upgraded `SAVE_SCHEMA = 9` (`v5/v6/v7/v8 → v9` migration fixtures), retired 6 unreferenced legacy assets, and passed full `npm run check`, `format:check`, and 5-Viewport E2E QA matrix
- [x] `[Hotfix · 2026-12-01]` Fixed `resolveViewportInputMode()` in `src/ui/inputMode.ts` so touch-capable laptops (`pointer: fine`) and tablets/iPads (`>=1000 CSS px`) keep the full 8-slot bottom-center bar (`[SPC][1..5][6/R][Q]`) while phones (`<1000px`) keep `>=48 CSS px` touch pads; added starter `2× item-hospital-corn-soup` provisioning on first Dungeon entry and quick-jump `⚔️ Combat Skills (6)` button on `Common` Page 1 (`106/106` unit, `4/4` targeted E2E, `format:check` passed).
