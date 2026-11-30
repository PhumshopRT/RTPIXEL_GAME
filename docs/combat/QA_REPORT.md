# RADTECH PIXEL — Combat & Dungeon Upgrade QA Report (`docs/combat/QA_REPORT.md`)

- **Branch:** `feat/combat-dungeon-upgrade`
- **Last Verified At:** `2026-11-30` (M7 Final Gate)
- **Role:** `@qa-verifier` (Playwright E2E, Visual QA, Performance & Soak Verification)

> [!IMPORTANT]
> Every metric, test count, bundle size, and FPS measurement below was directly observed from local command runs after the final code and test edits. Zero assertions were relaxed to pass.

---

## 1. Final Gate Summary (M7)

| Gate | Command | Result | Observed Output |
|---|---|---|---|
| Typecheck + Lint + Unit + Validators + Build | `npm run check` | **PASS** | `tsc --noEmit` 0 errors; `eslint .` 0 errors; `vitest run` **25 files / 101 tests passed** (`2.38s`); `validate:data` OK (`34` assets, `3272.0 KB`, `82` skills, `5` quests, `5` lessons, `13` achievements); `validate:combat` OK (`33/33` active skills -> `effects.json`, `82/82` `"ในความจริง:"`, `0` Phaser imports in `CombatCore`); `validate:fx` OK (Batch 1 atlases `<=2048x1024`, 51-palette strict, `0` semi-alpha, all `fx.*` mapped); `validate:maps` OK (`13` walkable zones + `XRayRoom` = `14` zones, `8312` reachable tiles, `100%` warp parity); `vite build` `1.40s` |
| Formatting | `npm run format:check` | **PASS** | `All matched files use Prettier code style!` |
| Production Hook Strip | `Select-String -Path "dist\assets\index-*.js" -Pattern "__RTPIXEL__" -SimpleMatch` | **PASS** | **0 matches** in production `dist/assets/index-C2NHC_Wt.js` |
| Full E2E Suite (2-worker concurrent) | `npx playwright test --workers=2` | **45 / 46 PASS** (`4.2m`) | All 44 functional/regression/viewport/save/soak tests + 3-min combat soak (`180.1s`, `603` actions) passed with **0 console/page/request/404 errors**. The single concurrent failure was `combatPerfSoak.spec.ts:28` (`57.75 FPS` vs `>=58` threshold) caused by 2-worker CPU contention while `bugHunt.spec.ts` ran on the sibling worker. |
| Isolated Perf & Leak Benchmark (1-worker) | `npx playwright test tests/e2e/combatPerfSoak.spec.ts -g "desktop full-FX" --workers=1` | **PASS** (`28.3s`) | `desktopAvgFps: 59.1` (`min: 58`), `mobile4xAvgFps: 33.9` (`min: 24`), `listeners: 40 -> 40` (`0` leak across 10x scene restarts), `heap: 15.35 -> 18.04 MB` (`+2.69 MB`), `0` errors |
| Isolated 3-Min Soak (1-worker) | `npx playwright test tests/e2e/combatPerfSoak.spec.ts --workers=1` | **PASS** (`3.0m`) | `elapsedSec: 180.1`, `actions: 684`, `avgFps: 60.4`, `minFps: 56`, `maxListeners: 40`, `0` console/page/404 errors |

---

## 2. Milestone Verification Log (M0–M7)

| Milestone | Scope | Verification Status | Key Bugs Found & Verified Fixed |
|---|---|---|---|
| **M0** | Baseline pre-upgrade verification (`63db7a6`) | **PASS** (`75/75` unit, `33/33` E2E `--workers=2`) | Documented Windows `--workers=2` Playwright preview baseline |
| **M1** | `CombatCore` HP/EN, ATK/DEF, 3-hit chain, Impulse KB, Hit Stop, Hybrid Target, Pooled `FxManager`/Telegraphs/Damage Numbers | **PASS** (`combatM1M2.spec.ts` 2/2) | — |
| **M2** | 7-slot Hotbar `[1-5][Ult][Utility]`, 3-input parity, Rejection feedback, Touch `844x390` + `1180x820`, 2 Consumables | **PASS** (`combatM1M2.spec.ts` 2/2) | Caught & verified fixes for EN cost mismatch (`CombatHotbarView` vs `CombatCore`), 4 visual/touch layout issues (`#72`/`#76`), and `FellowPartyModalView` default dungeon (`#81`/`#83`) |
| **M3** | 6 Combat Skills (`pulse_scan`..`xray_overdrive`) + Upgrades Lv2–5/Ult Lv2–3 + Skill FX mid-frame | **PASS** (`combatSkillsAndNoiseLab.spec.ts` Test 1) | Verified keyboard + mouse + touch `844x390` EN/CD parity & captured all 6 mid-frame FX screenshots |
| **M4** | Monster AI FSM + `Noise Slime`, `Motion Phantom`, `Elite Noise Slime` + Telegraphs `>=400/800/1200ms` | **PASS** (`combatSkillsAndNoiseLab.spec.ts`, `monsterFsmM4.test.ts`) | Updated `hotbarParity.spec.ts` greybox `tokensMax` (`2 -> 3`) matching `AttackTokenPool` M4 default |
| **M5** | `Noise Laboratory` 3 Waves + `Noise King` 3-Phase Boss (Pylons, `"COUNTER!"`) + Advanced Mode + Combat HUD | **PASS** (`combatSkillsAndNoiseLab.spec.ts` Test 2) | Caught & verified `#93`/`#94` P0 fix (`CombatCore` missing `combat.entity.defeated` for `player` on 0 HP so Defeat overlay + Wave Checkpoint retry work) |
| **M6** | Clear/Defeat Overlays + Loot Persistence + `SAVE_SCHEMA` `9->10` (`v5..v9` + `v10` current fixture) + Settings toggles | **PASS** (`saveMigrationAndLoot.spec.ts` 6/6) | Caught & verified `#91`/`#92` P0 fix (`UIScene` `SHUTDOWN` crash on `levelText`), updated `SettingsModalView` coordinates in `bugHunt` & `progression` specs |
| **M7** | Full 6-Viewport Matrix + Perf + 10x Restart Leak + 3-min Soak + Prod `__RTPIXEL__` Strip | **PASS** (see Section 1 & 4) | Diagnosed Phase 2 Boss FPS bottleneck (`55.15 -> 59.1 FPS` desktop / `30.4 -> 35.1` mobile 4x) fixed by `@ui-dev` (`#108`) & `@combat-dev` (`#110`) |

---

## 3. Section 11.3 E2E Coverage Matrix

| # | Requirement | Test Spec | Result | Notes |
|---|---|---|---|---|
| 1 | 3-input parity (keyboard, mouse hotbar click, touch `844x390` tap/hold) for Normal Attack + 6 skills + Utility matching `skills.json` | [combatM1M2.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/combatM1M2.spec.ts), [combatSkillsAndNoiseLab.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/combatSkillsAndNoiseLab.spec.ts), [hotbarParity.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/hotbarParity.spec.ts) | **PASS** | EN deduction, cooldowns, Utility `KeyQ` heal/decrement, and `skills.json` costs match across desktop + touch |
| 2 | Rejection feedback when skill locked or EN low (reason visible, no crash) | [combatM1M2.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/combatM1M2.spec.ts) | **PASS** | Verified locked Slot 3 & 0-EN Slot 1 banners (`m2-rejection-*.png`), 0 errors |
| 3 | Monster telegraphs precede damage (`>=400/800/1200ms`); Noise King 3 phases, 3 Pylons shield break, Noise Nova `"COUNTER!"`, Defeat/Retry | [combatSkillsAndNoiseLab.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/combatSkillsAndNoiseLab.spec.ts) | **PASS** | `monsters.json` telegraph timing floors asserted; Waves 1–4, Noise King P1–P3, Pylons, `"COUNTER!"`, Defeat modal & Wave 1 retry verified |
| 4 | Dungeon Clear -> rewards persist across reload; `v5..v9` legacy + `v10` current fixtures load cleanly | [saveMigrationAndLoot.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/saveMigrationAndLoot.spec.ts) | **PASS** (`6/6`) | `schema5.json`, `save-v6..v9.json`, and captured current `v10` fixture all migrate cleanly + Clear loot persists across reload |
| 5 | Regression: `scatter_crypt`, Hospital -> XRayRoom, Inventory/Quest/Skills/Equipment/Fellows unbroken | [mvpScatterCrypt.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/mvpScatterCrypt.spec.ts), [phase4DungeonSoak.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/phase4DungeonSoak.spec.ts), [hospital.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/hospital.spec.ts), [xray.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/xray.spec.ts), [bugHunt.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/bugHunt.spec.ts), [phase2ClinicalAndGear.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/phase2ClinicalAndGear.spec.ts), [phase3WorldAndEconomy.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/phase3WorldAndEconomy.spec.ts), [phase5MultiplayerUiAndPdpa.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/phase5MultiplayerUiAndPdpa.spec.ts), [phase6EndgameModalities.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/phase6EndgameModalities.spec.ts), [progression.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/progression.spec.ts) | **PASS** | All regression specs passed in final `--workers=2` run with 0 errors |
| 6 | 6-Viewport matrix (`1920x1080`, `1366x768`, `1280x720`, `1180x820`, `844x390` `>=44 CSS px` & Thai unclipped, `390x844` rotate) with 0 errors/404s | [qaMatrix.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/qaMatrix.spec.ts), [combatM1M2.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/combatM1M2.spec.ts), [boot.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/boot.spec.ts) | **PASS** (`7/7` `qaMatrix`, `2/2` `combatM1M2`) | Touch targets measured `>=44 CSS px` (`844x390`), `390x844` rotate prompt verified, 0 console/page/404 errors |
| 7 | Perf & soak: desktop full-FX boss fight FPS, `4x` CPU-throttled mobile `>=30 FPS`, `10x` dungeon restart leak, 3-min combat soak bot | [combatPerfSoak.spec.ts](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/tests/e2e/combatPerfSoak.spec.ts) | **PASS (isolated `--workers=1`)** | Desktop Boss P2 burst `59.1 FPS` (`min: 58`); 3-min soak `60.4 FPS` (`min: 56`, `684` actions); `4x` mobile `33.9 FPS` (`min: 24`); `10x` restart `40->40` listeners & `+2.69 MB` heap |

---

## 4. Measured Performance, Bundle & Asset Sizes

### Bundle & Asset Footprint (`npm run check` M7 Final Build)
- `dist/index.html`: `1.67 kB` (`0.75 kB` gzip)
- `dist/assets/index-BNdecqif.css`: `0.88 kB` (`0.49 kB` gzip)
- `dist/assets/rolldown-runtime-WkwZ5CU-.js`: `0.59 kB` (`0.36 kB` gzip)
- `dist/assets/index-C2NHC_Wt.js`: **`884.05 kB`** (`213.41 kB` gzip) *(vs M0 baseline `685.15 kB` / `168.07 kB` gzip)*
- `dist/assets/vendor-phaser-BdPmfaKR.js`: **`1,194.42 kB`** (`318.49 kB` gzip)
- `public/assets/` (`validate:data`): **`34` manifest assets, `3,272.0 KB`** *(vs M0 baseline `28` assets, `2,985.0 KB`)*

### Runtime FPS, Listeners & Memory (`tests/e2e/combatPerfSoak.spec.ts`)
- **Isolated Single-Browser Run (`--workers=1`):**
  - Desktop Full-FX Noise King Phase 2 Burst (`test-results/combat-perf-metrics.json`): **`59.1 FPS` avg** (`min: 58 FPS`)
  - 3-Minute Noise Lab Combat Soak (`180.1s`, `684` actions): **`60.4 FPS` avg** (`min: 56 FPS`, `maxListeners: 40`, `0` errors)
  - 4x CPU-Throttled Mobile `844x390` Combat: **`33.9 FPS` avg** (`min: 24 FPS`; peaked `35.1 FPS` in prior isolated run)
  - 10x `DungeonScene` ↔ `HospitalWorldScene` Restart Leak Check: `totalListeners` **`40 -> 40`** (`0` leaked listeners), `JSHeapUsedSize` **`15.35 MB -> 18.04 MB`** (`+2.69 MB`, well within `<=45 MB` GC budget)
- **2-Worker Concurrent Suite Run (`--workers=2`, `45/46` passed):**
  - Under parallel worker CPU contention (`bugHunt` running concurrently), Test 1 measured `57.8 FPS` desktop / `28.5 FPS` 4x mobile / `40 -> 40` listeners / `14.63 -> 17.78 MB` heap, and Test 2 (`3-min soak`) measured `58.7 FPS` avg (`603` actions, `maxListeners: 40`, `0` errors).

---

## 5. Screenshot Evidence (`docs/combat/screenshots/`)

- Desktop & Responsive UI: `m2-desktop-combat-tooltip-1280x720.png`, `m2-rejection-locked-1280x720.png`, `m2-rejection-low-en-1280x720.png`, `m2-tablet-1180x820.png`, `m2-mobile-844x390.png`, `settings-combat-toggles-1280x720.png`
- All 6 Combat Skill Mid-Frame FX: `fx-pulse-scan.png`, `fx-photon-burst.png`, `fx-shield-barrier.png`, `fx-static-field.png`, `fx-resonance-wave.png`, `fx-xray-overdrive.png`
- Noise King Boss Phases & Overlays: `boss-noise-king-p1.png`, `boss-noise-king-p2-pylons.png`, `boss-noise-king-p3-nova.png`, `clear-overlay.png`, `defeat-overlay.png`

---

## 6. Open Risks & Observations

1. **Headless Software-Composited Phase 2 Burst vs `60.0 FPS` Target (`59.1 FPS` measured):** While the 3-minute Noise Lab combat soak averaged **`60.4 FPS`** (`--workers=1`), the short 6-second Noise King Phase 2 burst in headless Chromium averaged **`59.1 FPS`** (`58 FPS` min; drops to `57.8 FPS` if a second Playwright worker runs concurrently). Recommend executing `combatPerfSoak.spec.ts` with `--workers=1` in CI or alongside hardware-accelerated desktop playtesting to confirm `>=60 FPS` on end-user GPUs.
2. **`hotbarSystem` Cooldown Consumption on `CombatCore` Status Rejection:** Observed during `combatM1M2` diagnostics (`debug-m1m2-fail.png`): when an enemy stuns the player (`stunned`), `DungeonScene` calls `hotbarSystem.useSlot(...)` (which starts the visual slot cooldown) before `CombatCore` rejects the queued `skill_slot` intent with `stunned`. Non-fatal and rejection banner renders cleanly, but `hotbarSystem` cooldown refund on `combat.skill.rejected` (`stunned`/`gcd_active`) would polish feel.
3. **Overhead Skill Name Overlap on Rapid Chaining:** Visually inspected in `fx-shield-barrier.png` and `fx-resonance-wave.png`: casting two skills within `~500ms` briefly overlaps floating overhead skill names at `player.y - 36`. Minor visual polish item (`overheadSkillNames` toggle works cleanly).
4. **Git Hygiene Reminder:** `.agents/skills/` and `skills-lock.json` remain untracked in the working tree; never stage them when committing `feat/combat-dungeon-upgrade`.
