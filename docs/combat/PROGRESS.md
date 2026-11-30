# RADTECH PIXEL — Combat & Dungeon Upgrade Progress (`docs/combat/PROGRESS.md`)

- **Branch:** `feat/combat-dungeon-upgrade`
- **Base Commit:** `63db7a6` (`feat(pwa): add custom RTPIXEL logo for browser favicon, manifest icons, and iPad home screen`)
- **Remote Status:** `phumshop/main` is `34` commits ahead / `0` behind `origin/main` (`.agents/skills/` and `skills-lock.json` kept untouched in git).
- **Baseline Gate (`npm run check`):** `PASS` (`typecheck + lint + 18 test files / 75 tests + validate:data + validate:maps + build`).

## Milestone Tracker

| Milestone | Scope | Owner(s) | Status | Verification Gate |
|---|---|---|---|---|
| **M0** | Repo/Skill Inventory, Baseline `npm run check`, Code Audit Snapshot, File:Line Handoff | `@m0-auditor` | **DONE** | `npm run check` PASS (`75/75` unit); 4 docs created |
| **M1** | CombatCore HP/EN, ATK/DEF, 3-hit chain (`100/100/140%`), Impulse KB, Hit Stop, Hybrid Target, Test Hooks | `@combat-dev`, `@ui-dev`, `@fx-artist` | **DONE** | `npm run check` PASS (`19 files / 82 tests`, `29` assets) |
| **M2** | 7-slot Hotbar `[1-5][Ult][Utility]`, Input Parity (`Space` atk / `E` interact / `Q`/`7` util), 2 Consumables | `@combat-dev`, `@ui-dev` | **DONE** | `20 files / 85 tests` + `validate:data/maps` PASS (`npm run check` PASS reported in #62) |
| **M3** | 6 Combat Skills (`pulse_scan`..`xray_overdrive`) + Lv2-5 / Ult Lv2-3 Upgrades + `"ในความจริง:"` | `@combat-dev`, `@ui-dev`, `@m0-auditor` | **DONE** | `21 files / 88 tests` (`combatSkillsM3.test.ts`), `validate:combat` `33/33` active & `82/82` `"ในความจริง:"` |
| **M4** | Monster AI FSM + `Noise Slime`, `Motion Phantom`, `Elite Noise Slime` + Telegraphs + Codex | `@combat-dev`, `@fx-artist` | **DONE** | `22 files / 92 tests` (`monsterFsmM4.test.ts`), `validate:combat` PASS (`12` monsters) |
| **M5** | `Noise Laboratory` 3 Waves + `Noise King` 3-Phase Boss + Stagger/Counter + Advanced Mode | `@combat-dev`, `@ui-dev`, `@fx-artist` | **DONE** | `23 files / 95 tests` (`noiseLabBossM5.test.ts`), `validate:combat` PASS (`14` monsters) |
| **M6** | Loot Drops, Chest/Pity, `Noise Breaker` Title, `SAVE_SCHEMA` `9->10` + Fixtures | `@combat-dev`, `@m0-auditor` | **DONE** | `25 files / 101 tests` (`lootM6`, `saveMigrationV10`), `validate:*` PASS |
| **M7** | E2E Playtest Matrix (6 viewports), Perf Soak, Final Balance/Clinical Sign-off, DoD Report | `@qa-verifier`, `@m0-auditor` | **PAUSED (NEAR DONE)** | `npm run check` (`25/101`) + `format:check` + prod `__RTPIXEL__` (`0`) + Phase 2 Boss perf (`59.1 FPS` desktop / `33.9 FPS` 4x mobile / `60.4 FPS` 3-min soak / `0` leaks) + 44/44 non-soak E2E PASS |

## Pause Checkpoint (2026-11-30 20:17 +07:00 — Quota Pause)
- **Completed & Verified on `feat/combat-dungeon-upgrade`:**
  - **M0–M6** source code, PixelFX sheets (`m1`, `m3`, `m456`), `combat-icons`, `dungeon-noise-lab` sprites, `player-combat-actions`, `ASSET_CATALOG.md`, `THIRD_PARTY_NOTICES.md`, `docs/combat/{AUDIT_SNAPSHOT,PIXELFX,BALANCE,CONTENT_REVIEW,PROGRESS}.md`.
  - **M7 Perf Optimization & Gates:** `npm run check` (`25 files / 101 tests` PASS), `npm run format:check` PASS, prod bundle `__RTPIXEL__` = `0`, 3-min soak `60.4 FPS` avg (`0` errors, `40->40` listeners), Phase 2 Boss perf `59.1 FPS` desktop / `33.9 FPS` 4x CPU mobile (`0` heap leak), `44/44` non-soak Playwright E2E tests PASS.
- **Remaining Steps for Next Session (Quick Finish — ~5-10 min):**
  1. Run final full `npx playwright test --workers=2` (all 46 tests including 3-min soak) on the committed tree.
  2. Write `docs/combat/QA_REPORT.md` summarizing real FPS/bundle/asset metrics & all screenshots in `docs/combat/screenshots/`.
  3. Mark M7 **DONE** in `docs/combat/PROGRESS.md`, commit final QA docs, optionally push `feat/combat-dungeon-upgrade` & open PR (do NOT merge `main` or deploy `gh-pages`), and deliver the 10-part Thai final report (§14).

---

## Skill Playbook & Inventory

> Inventoried across `.agents/skills/`, `.claude/skills/`, `C:\Users\phumshop\.gemini\config\skills\`, `C:\Users\phumshop\.agents\skills\`, and `C:\Users\phumshop\.claude\skills\`. (`read = yes` only for skills opened per Progressive Disclosure).

| Skill | Path | Exists | Read | Purpose | Fallback |
|---|---|---|---|---|---|
| `game-studio` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/game-studio/SKILL.md` | yes | yes | Umbrella browser-game routing & stack planning | Manual Phaser 3 + TS checklist |
| `web-game-foundations` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/web-game-foundations/SKILL.md` | yes | yes | Sim/render separation, input map, save/perf boundaries | Repo `AGENTS.md` Rule 4 |
| `phaser-2d-game` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/phaser-2d-game/SKILL.md` | yes | no | Phaser + TS + Vite 2D patterns | `phaser-engineer` |
| `phaser-core` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/phaser-core/SKILL.md` | yes | no | Phaser Scene lifecycle & loader | `phaser-engineer` |
| `phaser-arcade-physics` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/phaser-arcade-physics/SKILL.md` | yes | no | Arcade Physics velocity, knockback, colliders | `phaser-engineer` |
| `phaser-engineer` | `C:/Users/phumshop/.gemini/config/skills/phaser-engineer/SKILL.md` | yes | no | Phaser 3 TS scenes, input, tweens, save | `phaser-2d-game` |
| `game-ai` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/game-ai/SKILL.md` | yes | no | FSM, steering, A* pathfinding | `MonsterAI.ts` existing HFSM |
| `rpg` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/rpg/SKILL.md` | yes | no | Stat modifier stack, XP curves, damage/loot numbers | Pure TS `ModifierAggregator` |
| `save-systems` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/save-systems/SKILL.md` | yes | no | Versioned save/load migration & backup | `SaveManager.ts` pattern |
| `input-systems` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/input-systems/SKILL.md` | yes | no | Input actions, buffers, blur reset | `InputManager.ts` pattern |
| `game-feel` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/game-feel/SKILL.md` | yes | no | Hit-stop, knockback, camera shake, tweens | `FxManager.ts` |
| `game-ui-frontend` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/game-ui-frontend/SKILL.md` | yes | no | Browser game HUD/menus & playfield protection | `game-ui-ux` |
| `game-ui-ux` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/game-ui-ux/SKILL.md` | yes | no | Anchors, safe areas, event-driven HUD | `UIScene.ts` |
| `game-playtest` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/game-playtest/SKILL.md` | yes | no | Browser playtest & HUD/overlay QA | `playwright` |
| `playwright` | `C:/Users/phumshop/.gemini/config/skills/playwright/SKILL.md` | yes | no | Headless browser E2E matrix & screenshots | `@playwright/test` suite |
| `radtech-pixel-art-direction` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/radtech-pixel-art-direction/SKILL.md` | yes | no | Palette (`radtech.palette.json`) & pixel QA | `docs/ART_BIBLE.md` |
| `pixelfx` | `C:/Users/phumshop/.gemini/config/skills/pixelfx/SKILL.md` | yes | no | Pixel VFX sheets & sprite animations | `codeart2d` |
| `astra-pixel-art` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/astra-pixel-art` (`~/.gemini/config/skills/astra-pixel-art`, `~/.agents/skills/astra-pixel-art`) | yes | no | Draw/edit/export pixel art sprites | `generate2dsprite` / `codeart2d` |
| `sprite-pipeline` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/sprite-pipeline/SKILL.md` | yes | no | Sprite strip normalization & anchor consistency | `astra-pixel-art` |
| `generate2dmedia` | `C:/Users/phumshop/.gemini/config/skills/generate2dmedia/SKILL.md` | yes | no | Media route & budget check (`forge_doctor`) | `$0` `pixelfx` / `astra-pixel-art` |
| `generate2dsprite` | `C:/Users/phumshop/.gemini/config/skills/generate2dsprite/SKILL.md` | yes | no | 2D character/prop master stills & sheets | `astra-pixel-art` |
| `generate2dmap` | `C:/Users/phumshop/.gemini/config/skills/generate2dmap/SKILL.md` | yes | no | 2D tilemaps & level plates | Tiled JSON + `hospital-tiles` |
| `video2dsprite` | `C:/Users/phumshop/.gemini/config/skills/video2dsprite/SKILL.md` | yes | no | Video-to-sprite animation pipeline | `astra-pixel-art` |
| `codeart2d` | `C:/Users/phumshop/.gemini/config/skills/codeart2d/SKILL.md` | yes | no | Last-resort code-drawn 2D art | Only if `no-route` |
| `create-game-assets` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/create-game-assets/SKILL.md` | yes | no | Style guides, sprites, QA & license checks | `radtech-pixel-art-direction` |
| `audio-design` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/audio-design/SKILL.md` | yes | no | Audio bus, ducking, SFX variation | `AudioManager.ts` WebAudio |
| `camera-systems` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/camera-systems/SKILL.md` | yes | no | 2D camera follow, deadzone, bounds | `DungeonScene` camera follow |
| `dialogue-systems` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/dialogue-systems/SKILL.md` | yes | no | Branching dialogue & localization | `DialogueSystem.ts` |
| `game-docs` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/game-docs/SKILL.md` | yes | no | Living GDD & feature status checks | `docs/PLAN.md` |
| `level-design` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/level-design/SKILL.md` | yes | no | Player metrics, soft-lock & pacing checks | `validate-maps.ts` |
| `performance-optimization` | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.agents/skills/performance-optimization/SKILL.md` | yes | no | CPU/GPU profiling, pooling, GC spikes | `FxManager` pool |
| `jev-system-one` | `C:/Users/phumshop/.gemini/config/skills/jev-system-one/SKILL.md` | yes | no | Live JEV System One decision aid (`requestId`/tokens logged) | `[UNVERIFIED-JEV]` fallback |
| `jev` / `typesafe-ai` | `C:/Users/phumshop/.gemini/config/skills/{jev,typesafe-ai}/SKILL.md` | yes | no | TypeSafe System One SDK reference | `jev-system-one` |
| `ui-ux-pro-max` / `landing-page-design` / `figma-designer` / `open-higgsfield` | `C:/Users/phumshop/.gemini/config/skills/*/SKILL.md` | yes | no | Web/UI/Figma design systems | `docs/ART_BIBLE.md` |
| `browser-skill` / `cua-driver` | `C:/Users/phumshop/.agents/skills/*`, `C:/Users/phumshop/.claude/skills/*` | yes | no | Logged-in Chromium / desktop driver | `playwright` |
| `spritecast` / `img2threejs` / `flowkit` | `C:/Users/phumshop/.gemini/config/skills/*` (also `.claude/skills/img2threejs`) | yes | no | 3D-guided sprites / Three.js / AI video | Not needed for 2D pixel |
| `.claude/skills` (project) | `c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/.claude/skills` | no | — | Project-local Claude skills dir (absent) | `.agents/skills/` |
