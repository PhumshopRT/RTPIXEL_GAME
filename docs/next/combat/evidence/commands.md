# Phase 0 Audit — Read-Only Commands, Repo Identity & Playtest Execution Log

- **Audit Date:** `2026-11-29`
- **Branch / Base Commit:** `plan/combat-dungeon` @ `bc4c2b5be431d38476c68f338da40fd0f042be74b7a`
- **Script Classification Gate:** See [scripts-classification.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/next/combat/evidence/scripts-classification.md) (read BEFORE running any script; `format`, `deploy`, `generate*`, `--fix` strictly unrun).

---

## 1. Repo & Live Deployment Identity Check

### 1.1 `git remote -v` & `git ls-remote`
```text
origin	https://github.com/masterphum07-web/RTPIXEL_GAME.git (fetch)
origin	https://github.com/masterphum07-web/RTPIXEL_GAME.git (push)
phumshop	https://github.com/PhumshopRT/RTPIXEL_GAME.git (fetch)
phumshop	https://github.com/PhumshopRT/RTPIXEL_GAME.git (push)

git ls-remote --heads phumshop:
c4bfea17f42a8d5afcb0c32728f300e119fe8c38	refs/heads/gh-pages
bc4c2b5be431d38476c68f338da40fd0f042be74b7a	refs/heads/main
cd21c977886269ffcaf47112949d7f5c01711b39	refs/heads/overhaul/v2

git ls-remote --heads origin:
5e6f850cdeb91e45b9f90b1dddf2bfff3abbf8db	refs/heads/art/character-rebuild
5a72e26dfedb529c7e5aa7c48652ed0519e11bd7	refs/heads/gh-pages
01efe141ed139dd8914f3cc493768ae2af11f2b8	refs/heads/main

git rev-list --left-right --count phumshop/main...origin/main:
23	0   (phumshop/main is 23 commits ahead, 0 behind origin/main)
```

### 1.2 Last 20 Commits (`HEAD` / `phumshop/main`) & Last 10 Commits (`origin/main`)
```text
=== HEAD (plan/combat-dungeon / phumshop/main @ bc4c2b5) ===
bc4c2b5 chore(release): merge PWA cache-busting and Supply Mall/QA/Garden Porter UX into main
cd21c97 fix(pwa,ux): network-first sw cache, add Porter to all interior zones, fix prop/touch overlap
6bb5e14 chore(release): merge warp visibility and HUD navigation UX improvements into main
9a5d381 fix(ux): add HUD warp/dungeon quick pills, glowing wing portals, world labels, and live CT/MRI doors
7a41e86 chore(release): merge complete Phase 0-6 RTPIXEL overhaul/v2 into main
aee4940 feat(phase6): full endgame CT/MRI/RT/NucMed wings, 76 skills Dual-Spec, 5 dungeons, 8 cases & Collection Codex
43c9948 feat(exp-p5): Save v8, PDPA guard, 20Hz interpolation, SG Colyseus+Supabase server & KeyP hub
a53454e feat(exp-p4): Scatter Phantom Crypt dungeon, 3 AI Clinical Fellows, Bursts & Pity MVP
d75897f feat(exp-p3): 9 early hospital zones, Porter Atlas, 7 shops, 100% Craft Bench & QA Lab
93d8e0e feat(phase2): add 6-projection PoseEvaluator, v1 30-skill tree, Save v7 & 10-slot Paper-Doll
306ec04 feat(phase1): add pooled FxManager, WCAG flash guard, touch HUD fix & 14-joint rig spike
6f6f994 style(phase-0): apply prettier formatting to validate-data & qaMatrix
04b26e4 chore(phase-0): fix save legacyState bug, modal/prompt depths, EN i18n, split monoliths & vite chunks
04d8eed docs(plan): add RADTECH PIXEL MMORPG expansion blueprint (planning only)
c950c8a fix: resolve 7 modal/dialogue/clinical-safety/pathfinding bugs + organic E2E
61e1918 docs: record exact local /RTPIXEL_GAME/ check and GitHub 403 push blocker in PLAN.md
67d997a merge: complete RADTECH PIXEL overhaul v2 (Phases 0-6)
3ea4b38 feat(phase-5-6): QA matrix, 3m endurance bot, prod hook strip, JEV P6 review, and credits
9ce3f72 feat(phase-4): SkillTree DAG, Learning quizzes, Bag/Achievements/Settings modals, and E2E
572a2fc feat(phase-3): XRayRoom suite, AAPM TG-116 ExposureModel, ChestXrayPreview, and E2E

=== origin/main (stale v1 @ 01efe14) ===
01efe14 Show contextual enter button on every device
76e7593 Add patient arm poses to X-ray training
a05f115 Rebuild hospital character atlas and add X-ray effect
4a39eb4 Overhaul X-ray room pixel art and install game skills
f2dea02 Improve hospital pixel world and touch controls
482d5c5 Build playable RadTech RPG progression and dungeon
250392e Fix held interaction input and add MMO roadmap
1571546 Polish pixel art and mobile scene scaling
49ba08c Document handoff and Pages publishing
2b85e35 Build RadTech Pixel RPG vertical slice
```

### 1.3 Live Pages Bundle & HTML Comparison vs Local `main` Build
- **Local `GITHUB_ACTIONS=true GITHUB_REPOSITORY=PhumshopRT/RTPIXEL_GAME VITE_TEST_HOOKS=0 npm run build`:**
  - Produces `/RTPIXEL_GAME/` base paths: `index-BEXaHKud.js` (`557,023 B`), `vendor-phaser-BdPmfaKR.js` (`1,194,425 B`), `rolldown-runtime-WkwZ5CU-.js` (`599 B`), `index-BNdecqif.css` (`882 B`).
- **`https://phumshoprt.github.io/RTPIXEL_GAME/`:** `HTTP 200 OK` — **EXACT MATCH** to `phumshop/main` (`bc4c2b5`)!
  - Serves `index-BEXaHKud.js`, `vendor-phaser-BdPmfaKR.js`, `rolldown-runtime-WkwZ5CU-.js`, `index-BNdecqif.css`, `#rotate-prompt` overlay, `window.__RTPIXEL__ === undefined`, zero console/page/404 errors across all 5 viewports.
- **`https://masterphum07-web.github.io/RTPIXEL_GAME/`:** `HTTP 200 OK` — **STALE v1 DEPLOY** (`01efe14` / pre-overhaul):
  - Serves `index-wSrII1Su.js` (`351,763 B` transferred), `index-DUcLAmpE.css` (`14,647 B` transferred), legacy `<div id="app"></div>` shell + legacy v1 assets (`hospital-people-stage-a.png`, `hospital-people.png`, `hospital-world.png`, `hospital-props.png`, `mentor-portrait.png`, `student-portrait.png`). No `vendor-phaser` chunk, no `#rotate-prompt` (`rotateVisible: false` at `390x844`), no `Dungeon & AI` hub or v2 overhaul scenes.

---

## 2. Allowed Read-Only Validation Gates (`git status --porcelain` verified after every command)

| Command | Exit | Key Measured Output | `git status --porcelain` Check |
|---|---:|---|---|
| `npm run typecheck` (`tsc --noEmit`) | `0` | Zero TypeScript errors (`strict: true`) | Clean (0 tracked mutations) |
| `npm run lint` (`eslint .`) | `0` | Zero errors / warnings (`server/**` ignored in `eslint.config.js:12-13`) | Clean (0 tracked mutations) |
| `npm run format:check` (`prettier --check .`) | `0` | `All matched files use Prettier code style!` | Clean (0 tracked mutations) |
| `npm run test` (`vitest run`) | `0` | `12` test files, `48` tests passed in `1.24s` | Clean (0 tracked mutations) |
| `npm run validate:data` | `0` | `validate:data OK (25 assets, 2644.9 KB, 76 skills, 5 quests, 5 lessons, 13 achievements)` | Clean (0 tracked mutations) |
| `npm run validate:maps` | `0` | `validate:maps OK (13 walkable zones + XRayRoom = 14 zones, 7955 total reachable tiles, warp parity 100%)` | Clean (0 tracked mutations) |
| `npm run build` (`vite build`, base `/`, `VITE_TEST_HOOKS` unset) | `0` | Built in `1.23s`: `index-DglhQ7ff.js` (`556.96 kB \| gzip 137.17 kB`), `vendor-phaser-BdPmfaKR.js` (`1,194.42 kB \| gzip 318.49 kB`), `rolldown-runtime-WkwZ5CU-.js` (`0.59 kB`), `index-BNdecqif.css` (`0.88 kB`) | Clean (0 tracked mutations) |
| `cd server; npx tsc --noEmit` | **`2`** | **`16` TS errors** (`index.ts`, `DungeonInstanceRoom.ts`, `HospitalChannelRoom.ts`): missing `@colyseus/core`, `@colyseus/schema`, `colyseus`, `@types/node` (`server/node_modules`, `server/.env`, `server/dist` not present). Note: `ServerValidator.ts` had `0` TS errors. | Clean (no `.env` created) |
| `npm run e2e` (`playwright test`, `VITE_TEST_HOOKS=1` via `start-e2e-server.mjs`) | **`1`** | **`25 passed, 1 FAILED` in `1.1m`** (details below) | **MUTATED 26 TRACKED PNGs** (`16` in `art/review/` + `10` in `docs/screenshots/`) -> immediately restored via `git restore docs/screenshots art/review` |

### 2.1 `npm run e2e` Failure & Tracked File Mutation Finding
- **Failed Test:** `tests/e2e/progression.spec.ts:114:3` — `migrates real tests/fixtures/schema5.json end-to-end across boot reload with zero errors`
  - **Symptom:** `failedRequests` recorded `http://127.0.0.1:4173/assets/xray-equipment.png` and `xray-chest-layers.json` failing with `net::ERR_ABORTED`.
  - **Root Cause:** Test injects `schema5.json` after boot, then calls `page.goto('/?scene=HospitalWorldScene')` at line 118 before `PreloadScene` finishes all PNG/JSON asset requests from the prior boot, aborting in-flight requests which the page error listener captures as `requestfailed`.
- **Tracked PNG Mutation During `npm run e2e`:**
  - Specs in `tests/e2e/` overwrite `docs/screenshots/*.png` and `art/review/*.png` (`26` tracked PNGs modified on disk). Immediate `git restore docs/screenshots art/review` returned tracked tree to clean. Recommended fix: route E2E test outputs into `test-results/` or gitignored directories so CI/QA never dirties tracked files.

---

## 3. Asset & Code Inspection Verification (`audit_inspect.mjs`)

- **Manifest (`src/data/assets.manifest.json`):** `25` asset entries + `fonts` (`2,539,310 B` = `2,479.8 KB`).
- **`public/assets/` Disk Inventory:** `61` files totaling `2,708,327 B` (`2,644.9 KB`), including **`15` unreferenced files (`169,017 B`)**:
  - Legacy v1 assets (`97,595 B`): `hospital-people.png` (`70,102 B`), `hospital-world.png` (`17,064 B`), `hospital-props.png` (`3,177 B`), `mentor-portrait.svg` (`2,772 B`), `student-portrait.svg` (`2,595 B`), `mentor-portrait.png` (`1,211 B`), `student-portrait.png` (`1,174 B`).
  - Unreferenced PixelFX JSON (`32,283 B`): `pixelfx-confetti.json` (while manifest key `fx-confetti` uses `type: "spritesheet"` without referencing the JSON, and is neither preloaded nor played anywhere).
  - License / OFL & extra font subsets (`39,139 B`): `OFL-NOTO-SANS-THAI.txt` (`4,378 B`), `OFL-SILKSCREEN.txt` (`4,503 B`), `pixelfx-LICENSE.txt` (`1,115 B`), `pixelfx-NOTICE.md` (`631 B`), `noto-sans-thai-latin-400.woff2` (`10,268 B`), `noto-sans-thai-latin-700.woff2` (`10,220 B`), `silkscreen-latin-700.woff2` (`7,524 B`).
- **Skills (`src/data/skills.json`):** Verified **`76`** total nodes (`12` `common`, `16` `xray`, `16` `ct`, `16` `mri`, `16` `rt`), **`30`** `mvpV1: true`, **`27`** `active_dungeon`, **`49`** `passive_ux`, total SP cost across all 76 nodes = **`95 SP`**.

---

## 4. Isolated Playwright Functional & Live Verification (`playtest_combat.mjs --mode=functional`)

- **Execution:** `vite build` (`VITE_TEST_HOOKS=1` local preview on `http://127.0.0.1:4174`) + Chromium headless isolated context + live verification on `phumshoprt.github.io` & `masterphum07-web.github.io` across all 5 viewports (`1920x1080`, `1366x768`, `1280x720`, `844x390-touch`, `390x844-portrait`).
- **Exit Code:** `0` (`FUNCTIONAL_DONE`), zero console/page/404 errors across all local & live viewports (`baseline-perf.json`, `26` screenshots in `docs/next/combat/screenshots/`).
- **Test Hooks Used (local only):** `window.__RTPIXEL__.getState()`, `getDungeonState()`, `goToZone(zoneId)`, `teleport(x, y)`, `grantXp(amount)`, `goToScene(sceneKey)`.
- **Key Observed Behavioral Telemetry (`docs/next/combat/evidence/baseline-perf.json`):**
  - Title boot (`1280x720` local): `titleReadyMs = 1168 ms`, `domContentLoadedMs = 449 ms`, `loadEventMs = 462 ms`.
  - Party Board Lv.1 bypass: `lv1EnteredScatterCryptBypass = true` (`minLevel: 12` bypassed cleanly via `KeyP` -> Enter button).
  - Garden Rift entrance (`Lv.1`) entered `dungeon.scatter_crypt`; Ward doors entered `dungeon.helix_vortex`, `dungeon.tesla_quench`, `dungeon.bunker_isocenter`, `dungeon.isotope_vault` when leveled; Lobby CT door blocked at `Lv.1` (`ctDoorBlockedAtLv1 = true`).
  - Hotbar mouse click slot 1 (`pc-calm-breath`, `54,662`): shield stayed `94 -> 94` (broken click handler does not emit `hotbar:triggerSlot`); `15b-dungeon-844x390-touch-hotbar.png` likewise confirms tapping slot 1 fires the HUD banner `"⚡ [1] จังหวะคำสั่งหายใจ / Calming Wave"` via `UIScene.ts:619` calling `hotbarSystem.triggerSlot(...)` directly without emitting `hotbar:triggerSlot` (`shield` remained `110/110` at full shield while cooldown was consumed), AND at `844x390` `44px` logical hotbar slots scale to `23.8 CSS px` (< `44 CSS px`).
  - Keyboard `Digit2` (`common-swift-scrubs` — promises Triage Dash `+15%` move speed, non-damaging): dropped Stage 1 `enemiesRemaining` `2 -> 1` because `DungeonScene.ts:404-406` routes non-`calm/heart/shield/alara` skill IDs to `firePlayerCollimatorRay(true)` (`44` DMG + `skillPotencyBonus`).
  - Keyboard `Digit6` (`ct-extravasation-aid` — promises Heal `+45`): `shield` stayed `78 -> 78` (`enemiesRemaining: 2` as Stage 2 spawned after Stage 1 cleared) — `ct-extravasation-aid` does NOT heal because its ID lacks `calm`/`heart`.
  - Solo KO probe (`probe_edge_cases.mjs`, standing idle in Dungeon #2 / Dungeon #1 until shield depleted): `koTriggered = true`, `minShield = 2` -> hit drops shield `<= 0` -> returns cleanly to `HospitalWorldScene` (`zone_garden`).
  - Save/Reload after clearing `dungeon.scatter_crypt`: `beforeReload.clearedDungeons` had `clears: 1, bestScore: 88, pityCounter: 1`, **wiped to `afterReload.clearedDungeons: {}`** after page reload (`SaveManager.ts:537` overwrites `clearedDungeons` with `base.clearedDungeons`)! Meanwhile `dutyTokens: 2`, `codexCards: ['card-scattered-photon']`, `questProgressClears: 1`, `completedCases: ['dungeon.scatter_crypt']` persisted.

---

## 5. 5-Minute Combat Endurance Soak (`playtest_combat.mjs --mode=soak --soak-sec=300`) & Targeted Edge Probes

- **Command:** `node ".../scratch/playtest_combat.mjs" --mode=soak --soak-sec=300` -> `EXIT=0` (`SOAK_DONE`).
- **Measured Endurance Metrics (`docs/next/combat/evidence/baseline-perf.json` -> `combatSoak`):**
  - **Duration:** `300 s` (`1,384` combat/movement/hotbar actions, **`17`** consecutive Scatter Crypt dungeon clears).
  - **FPS:** **`60.4 FPS` average** (`44 FPS` minimum at initial sample `sec=0`; steady `60–61 FPS` for `sec=30..300`).
  - **EventBus Listener Stability:** 10× rapid `DungeonScene <-> HospitalWorldScene` transition check: `before = 34`, `after = 34` (**Δ = 0**); `maxListeners = 30` throughout 300s soak.
  - **JS Heap Timeline (`heapUsedMB / heapTotalMB`):** `0s: 11.94/30.53`, `30s: 13.65/32.26`, `60s: 15.65/30.76`, `90s: 17.52/30.51`, `120s: 17.54/31.51`, `150s: 16.67/31.26`, `180s: 16.60/32.01`, `210s: 17.58/31.26`, `240s: 12.42/31.26`, `270s: 16.38/30.76`, `300s: 18.00/31.51` (clean GC sawtooth, no unbounded heap leak).
  - **Errors:** `0` console errors, `0` page errors, `0` failed requests, `0` HTTP 404s.
- **Targeted Edge Probe (`probe_edge_cases.mjs`):** `PROBE_EXIT=0` — verified `soloKoProbe` (`koTriggered: true`, `minShield: 2`, `koScene: "HospitalWorldScene"`, `koZone: "zone_garden"`) and `touchHotbarProbe` (`15b-dungeon-844x390-touch-hotbar.png`, `beforeShield: 110 -> afterShield: 110`).

