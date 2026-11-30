# RADTECH PIXEL — M0 Audit Snapshot (`docs/combat/AUDIT_SNAPSHOT.md`)

- **Branch / Commit:** `feat/combat-dungeon-upgrade` @ `63db7a6` (`phumshop/main` 34 ahead of `origin/main`)
- **Engine / Renderer:** **Phaser `3.90.0`** (`package.json:21`) · **`Phaser.CANVAS`** (`src/main.ts:13`), `1280×720`, `pixelArt: true`, `roundPixels: true`, `Scale.FIT`, Arcade Physics (`gravity: 0`).
- **Baseline Check (`npm run check`):** **PASS** (`typecheck`, `lint`, `vitest`: 18 files / 75 tests, `validate:data`, `validate:maps`, `vite build`).

---

## 1. Current State vs Upgrade Target (M0 Questions)

1. **Damage Formula, Stats, HP/Energy (`ModifierAggregator.ts:7-131`, `CombatCore.ts:57-68,384-413`):**
   - **Exists:** `CombatStats` (`maxShield` `100+(lv-1)*4` capped `550`, `potency` `20+floor(lv*1.5)` capped `250`, `scatterDef` `0..220`, `critRatePct` `5..65%`, `critMult` `1.5`, `cdrPct` `0..40%`, `moveSpeedPx` `45..160`, `poiseBreakMult` `1..1.5`, `flashResistPct` `0..60%`, `<=30%` gear power cap). Formula: `(power + potency*ratio) * damageDealtMult * 100/(100+effectiveArmor) * weakness(1.35|0.7) * counter(1.35) * crit(1.5) * rng(0.92..1.08)` clamped `[1, 9999]`. Basic 3-hit chain (`basic_hit1/2/3`: `18/22/32` power, `0.4/0.45/0.55` ratio, `260/260/320ms` CD, hit 3 pierces + `+5` Ult); `600ms` GCD + `120ms` buffer. Gauges: `Shield (hp)`, `tempShield`, `alaraFocus (0..100)`, `ultGauge (0..100)`, `dashCharges (2, 4s recharge, 250ms i-frame)`.
   - **Missing for M1:** Explicit `maxHp/atk/def` stats; **`Energy` (`100` max, `4/s` combat / `8/s` OOC regen, `+3 EN` per normal hit)**; `100%/100%/140%` chain multipliers & `0.95..1.05` variance; hold-to-attack; RO click-monster auto-approach; `1.5x` auto-retarget (currently `320px` flat drop in `DungeonScene.ts:1152`); impulse physics knockback; per-entity Hit Stop (`40/70/100ms`).
2. **Hotbar, Keybinds & Save Storage (`SaveManager.ts:3-6,154,304-311,408-677`, `InputManager.ts:10-117`):**
   - **Hotbar:** `6` slots (`hotbarSlots: Array<string|null>`), `Digit1-6` / `Numpad1-6`. Missing `[1-5][Ult(6/R)][Utility(Q/7)]` 7-slot layout & overflow backup loadout.
   - **Save:** `localStorage` `radtech-pixel-profile` + `.bak`, `SAVE_SCHEMA = 9`. History: `v5→v6` (campus/quests), `v6→v7` (`specId`, `hotbarSlots[6]`, `equippedSlots[10]`), `v7→v8` (`pdpa`, `clearedDungeons`, `codexCards`), `v8→v9` (`dungeonBestiarySeen`, `dg:*` recovery, corrupt `.bak` quarantine). **Note:** `migrateProfile()` (`SaveManager.ts:531-603`) spreads `...base` and drops unknown keys — M6 (`v9→v10`) must preserve unknown fields!
   - **All Existing Keybinds:** `WASD`/Arrows (move), `B/C/K/U/L/M/J/P` (menus), `Esc` (close/settings), `1-6`/`Numpad1-6` (hotbar), `Shift` (dodge), `Tab`/`Q` (`cycleTarget`, `Tab` calls `preventDefault`), `F` (`primaryAttack`), `R` (`ult`), `E`/`Space`/`Enter` (`player:interact-trigger` -> **currently fires `primary_attack` in `DungeonScene.ts:1003`!**), `F1` (`VITE_TEST_HOOKS=1` AI debug), `TitleScene.ts:111-112` (`Enter`, `Tab`).
3. **String Checks on Skill IDs/Names (Exact `file:line` Map):**
   - `src/scenes/DungeonScene.ts:456`: `skillId.includes('iterative') || skillId.includes('isocenter') || fxId.includes('pillar')` *(replace with `EffectSpec` metadata / `ultCost`)*.
   - `src/scenes/DungeonScene.ts:1064-1071`: `res.skillId.includes('calm'|'heart'|'shield'|'alara')` *(legacy non-V2 branch — replace via `EffectRegistry`)*.
   - Related non-skill string checks to clean up: `src/ui/FxManager.ts:238-245` (`st.statusId.includes(...)`), `src/systems/combat/EffectRegistry.ts:214` (`s.startsWith('status.player.')`), `src/systems/combat/CombatCore.ts:555` & `src/systems/combat/ThreatTable.ts:23` (`kind.includes('sompong')`).
4. **`FxManager` & Registered FX (`src/ui/FxManager.ts`, `src/data/fxBindings.json`):**
   - Scene-scoped `world` vs `hud` isolation; pool cap `16` desktop / `8` mobile; `dedupeMs`; `playSegmentedBeam()`; `triggerCameraShake()`; `triggerSafeFlash()` (`globalFlashGovernor <= 3/1000ms`); `syncTelegraphs()` (max 16 pooled `Graphics`: `circle`, `cone`, `line` — **missing `donut`/`ring` cutout**); `syncStatusOverlays()` (4×4 pips). `41` `fxBindings.json` entries across `core`, `dungeon:common`, `dungeon:scatter_crypt`.
   - **Renderer Risk (`Phaser.CANVAS`):** `DungeonScene.ts:399` uses `enemy.sprite.setTintFill(0xffffff)` for hit flash — WebGL-centric; `@fx-artist`/`@combat-dev` must verify/provide a Canvas-safe flash fallback (e.g., alpha/white-flash overlay or pre-tinted frame).
5. **EXP Curve, SP Cadence & Coin Economy:**
   - **EXP (`SaveManager.ts:203-211`):** Piecewise Lv.1–99 (`100, 150, 200` at Lv.1–3; quadratic tiers Lv.4–19, 20–49, 50–79, 80–98; Lv.12 = `5,300` total XP).
   - **SP:** `+1 SP`/level (`98` max) + `1 SP` (`q3-debrief-skills`) = **`99 SP`**. All `76` nodes (`27` active, `49` passive) in `skills.json` cost **`95 SP`** (`0/76` currently have `"ในความจริง:"`).
   - **Coins:** Start `500 G`; Quests `690 G`; Lessons `225 G`; X-Ray `~130–160 G` repeatable; Dungeons `180–500 G` (`×1.15` ALARA); Shops `45–750 G` (`40%` sellback).
6. **Baseline Perf & Bundle (`docs/next/combat/evidence/baseline-perf.json` + `63db7a6` build):**
   - Soak (`bc4c2b5`, 300s, 17 runs, 1,384 actions): `60.4 FPS` avg / `44 FPS` min, `listeners 34->34`, heap `11.94→18.00 MB`, `0` console/404 errors across 5 viewports (`1920×1080`, `1366×768`, `1280×720`, `844×390`, `390×844`).
   - Current `63db7a6` build: `index-BpAm5ssD.js` `685.15 kB` (`168.07 kB` gz) + `vendor-phaser` `1,194.42 kB` (`318.49 kB` gz); `public/assets/` = `61` files / `2,985.0 KB` (`28` manifest assets).

---

## 2. Entity & Zone Mapping + Owner Decisions (§14.9 Flags)

| Legacy v1 (`src/legacy/`) | Current v2 (`src/data/`) | Gap / Upgrade Note |
|---|---|---|
| `NOISE LAB · LEVEL 02` (`dungeon-scene.ts:126`) | Split into `zone_ward_qa` (QA Lab UI only) & `dungeon.scatter_crypt` (Lv.12+, entered via `zone_garden`) | No playable `Noise Laboratory` 3-wave combat dungeon yet |
| `Noise Slime` (`legacy/content.ts:557`) | `enemy.mottle_slime` (60 HP, basic splash) | Missing 500ms jump + 30% HP split -> 2 Mini Slimes |
| `Motion Phantom` (`legacy/content.ts:558`) | *Absent* (`enemy.artifact_mimic` / `boss.fog_wraith` instead) | Missing kiter + 700ms Blur Dash + 2s phase (`-70%` dmg, untargetable, broken by `Revealed`) |
| `Noise King` (`legacy/content.ts:18`) | `boss.lord_scatter` (300 HP, 3 phases in `monsters.json`) | Missing 5000 HP 3-phase Noise King (Pylons, Grain Rain, Static Cross, alternating Noise Nova donut, Stagger 150) |

> [!IMPORTANT]
> **Flagged Owner Decisions for Final Report (§14.9):**
> 1. **Noise Lab Identity:** Does `Noise Laboratory` (`Noise Slime`, `Motion Phantom`, `Noise King`) live as a new Lv.1+ dungeon entered from `zone_ward_qa` alongside `dungeon.scatter_crypt` (`minLevel: 12`), or replace `scatter_crypt`?
> 2. **SP & Skill Tree:** Do the 6 new combat skills (`pulse_scan`..`xray_overdrive`) + Lv2-5 / Ult Lv2-3 upgrades add on top of `95 SP` (requiring SP curve/cost rebalance vs `99 SP` cap) or alias existing Common/X-Ray nodes?
> 3. **Keybind Reassignment:** Confirm reassigning `KeyQ` from `cycleTarget` (`InputManager.ts:97`) to Utility slot (`Q`/`7`), leaving `Tab` as `cycleTarget`.
> 4. **Save Schema Bump:** Confirm `SAVE_SCHEMA 9 → 10` for 7-slot hotbar + backup loadout + skill ranks + `Noise Breaker` title.

---

## 3. File:Line Handoff Map for M1–M6

- **`@combat-dev`:** `src/systems/combat/{CombatCore.ts,EffectRegistry.ts,ModifierAggregator.ts,MonsterAI.ts,BossScript.ts,TargetingSystem.ts,StatusSystem.ts,types.ts}`, `src/scenes/DungeonScene.ts` (lines `456`, `997-1075`, `1150-1208`, `1260-1342`), `src/systems/{HotbarSystem.ts,SkillTreeSystem.ts,DungeonSystem.ts,LootSystem.ts}`, `src/core/{InputManager.ts,SaveManager.ts,EventBus.ts,devHooks.ts}`, `src/data/{skills,effects,monsters,dungeons,items,shops}.json`.
- **`@ui-dev`:** `src/scenes/UIScene.ts` (lines `228-274` Dungeon HUD, `499-577` gauges, `678-771` hotbar strip), `src/ui/TouchControls.ts`, `src/ui/modals/{DungeonOverlayView.ts,CatalogModalsView.ts}`, `src/core/ThaiText.ts`.
- **`@fx-artist`:** `src/ui/FxManager.ts` (lines `166-223` telegraphs for donut/ring, `238-245` status colors), `DungeonScene.ts:399` (`CANVAS` hit-flash replacement for `setTintFill`), `src/data/fxBindings.json`, `art/palette/radtech.palette.json`, `tools/validate-fx-safety.ts`.
- **`@qa-verifier`:** `tests/unit/{combatCore,effectRegistry,monsterAiAndBoss,inputAndRouter,saveMigrationV9,fxSafetyAndBindings}.test.ts`, `tests/e2e/`, `docs/next/combat/evidence/baseline-perf.json`, `tools/validate-{data,combat-data,fx-safety,maps}.ts`.
