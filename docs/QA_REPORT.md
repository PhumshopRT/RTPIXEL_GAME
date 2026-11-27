# RADTECH PIXEL — Overhaul v2 QA Verification Report

> All metrics below are directly measured from local production/preview builds, Vitest (`22/22` tests), Playwright (`16/16` specs), and the headless QA endurance bot (`tools/qa-bot.mjs`). Zero synthetic or extrapolated numbers.

## 1. Automated Gate Suite (`npm run check` + `npm run e2e`)
- **TypeScript (`tsc --noEmit` & `tsc -b`):** Passed cleanly (`0` errors, `strict: true`).
- **ESLint (`eslint .`):** Passed cleanly (`0` errors, `0` warnings).
- **Unit Tests (`vitest run`):** `6` suites, `22` tests passed:
  - `tests/unit/saveManager.test.ts` (`4` tests): schema `5 → 6` migration (`tests/fixtures/schema5.json`), corrupt save `.bak` recovery, strict normalization.
  - `tests/unit/thaiWrap.test.ts` (`2` tests): `Intl.Segmenter('th', { granularity: 'word' })` word boundaries & fallback safety.
  - `tests/unit/inputAndRouter.test.ts` (`4` tests): blur/menu input lock clearing, clean scene listener/timer disposal.
  - `tests/unit/exposureModel.test.ts` (`7` tests): AAPM TG-116 `E` & `DI` bands, Inverse Square Law (`100` vs `180 cm`), 15% kVp rule, Renard R10 mAs steps, mandatory retake bounds (`DI < -3`, saturation `E > 4`, clipped lung borders), Grade S (`100/100`) & anatomy penalties.
  - `tests/unit/progressionAndSkills.test.ts` (`3` tests): 16-node Skill Tree prereq DAG validation, `100` coin respec refund, single SP per level-up, Quiz S2 -> `Safety Scholar`.
  - `tests/unit/featureFlags.test.ts` (`2` tests): strict default disabling of non-reference legacy modules (`noiseLab`, `noraShop`, `crafting`, `relationships`, `collection`, `cases2to5`).
- **Data & Map Validators:**
  - `validate:data`: `20` manifest assets verified (`2552.4 KB` total vs `20 MB` budget), `16` acyclic skills, `5` quests, `5` lessons, `10` achievements.
  - `validate:maps`: `42×26` tiles (`16×16` px extruded), `11` objects, `816` connected reachable courtyard/lobby/hallway tiles from player spawn (`336, 204`).

## 2. Multi-Viewport & Accessibility Matrix (`tests/e2e/qaMatrix.spec.ts`)
| Viewport | Context | Scenes Checked | Result |
|---|---|---|---|
| `1920×1080` Desktop FHD | Desktop | Title, HospitalWorld, XRayRoom | Passed · `0` console/page/request errors |
| `1366×768` Desktop Laptop | Desktop | Title, HospitalWorld, XRayRoom | Passed · `0` console/page/request errors |
| `1280×720` Base Logical | Desktop | Title, HospitalWorld, XRayRoom + Review | Passed · `0` console/page/request errors |
| `844×390` Mobile Landscape | Touch enabled | Title, HospitalWorld, XRayRoom + Touch HUD | Passed · HUD & joystick zero overlap, primary buttons `>= 44 CSS px` |
| `390×844` Mobile Portrait | Touch enabled | Title & HospitalWorld (`#rotate-prompt`) | Passed · Clean Thai rotate prompt overlay |

- **10× Rapid Scene Restart Leak Check (`HospitalWorldScene <-> XRayRoomScene`):** Passed; `eventBus.listenerCount()` remained cleanly bounded (`after <= baseline + 2`) with zero residual growth or orphaned handlers.
- **Blur & Modal Input Lock Verification:** Held `KeyW` -> `blur` clears directional input cleanly (`boot.spec.ts`); `Esc` toggles Settings or closes open modals/dialogues cleanly (`progression.spec.ts`).

## 3. 3-Minute Headless Random-Walk Endurance Bot (`tools/qa-bot.mjs`)
- **Command:** `node tools/qa-bot.mjs --duration-sec=180` against Vite preview (`VITE_TEST_HOOKS=1`, `1280×720`)
- **Observed Duration:** `180.2 s` (`702` fuzz actions: directional walks, clicks, `E` interactions, modal open/close cycles)
- **Measured Framerate (`game.loop.actualFps`):** `60.5 FPS` average (`59 FPS` minimum)
- **Peak Active Event Listeners (`maxListeners`):** `23` (zero leak trend)
- **Errors Recorded:** `0` `console.error`, `0` `pageerror`, `0` failed HTTP requests, zero world-bounds escapes.

## 4. Clinical Safety & Production Cleanliness
- Every Chest PA value, Dose Proxy, and Deviation Index banner preserves `SIMULATION ONLY · NOT FOR DIAGNOSIS OR CLINICAL USE`.
- Zero `docs/reference/` screenshots or `vite` dev routes shipped; standard production `npm run build` (`VITE_TEST_HOOKS` unset) eliminates `window.__RTPIXEL__` and `/__dev_ref` via compile-time dead-code elimination.
