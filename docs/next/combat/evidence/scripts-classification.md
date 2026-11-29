# Scripts Classification & Safety Gate (`package.json` & `server/package.json`)

- **Date:** 2026-11-29
- **Commit SHA:** `bc4c2b5be431d38476c68f338da4` (`plan/combat-dungeon`)
- **Rule:** Read and classify EVERY script in `package.json` and `server/package.json` before executing any check. Never run `format` / `deploy` / `generate*` / `--fix` scripts, and never create `.env`. Run `git status --porcelain` after every command and restore any mutated tracked files immediately.

---

## 1. Root `package.json` Scripts

| Script | Exact Command | Classification | Files / Side Effects | Phase 0 Audit Policy |
|---|---|---|---|---|
| `typecheck` | `tsc --noEmit` | **READ-ONLY** | Reads TS sources (`src`, `tools`, `tests`); emits nothing (`noEmit: true`). | **ALLOWED** |
| `lint` | `eslint .` | **READ-ONLY** | Runs ESLint without `--fix`; ignores `dist/`, `docs/`, `server/src/rooms/**`, `server/src/index.ts`, `public/sw.js`. | **ALLOWED** |
| `format:check` | `prettier --check "src/**/*.ts" "tools/**/*.ts" "tests/**/*.ts"` | **READ-ONLY** | Checks formatting without writing (`--check`, never `--write`). | **ALLOWED (read-only)** |
| `test` | `vitest run` | **READ-ONLY** | Runs `tests/unit/**/*.test.ts` in Node; no file output observed in config. | **ALLOWED** |
| `validate:data` | `tsx tools/validate-data.ts` | **READ-ONLY** | Reads `src/data/**` and `public/**`; prints summary/errors to stdout/stderr. | **ALLOWED** |
| `validate:maps` | `tsx tools/validate-maps.ts` | **READ-ONLY** | Reads `src/data/maps/*.json`; runs BFS & warp parity checks in memory. | **ALLOWED** |
| `build` | `tsc -b && vite build` | **FILE-WRITING (Gitignored Artifacts)** | Writes `dist/**` (including injected `dist/sw.js`) and `*.tsbuildinfo` (both gitignored in `.gitignore`). Does not touch tracked files. | **ALLOWED (verified gitignored)** |
| `check` | `npm run typecheck && npm run lint && npm run test && npm run validate:data && npm run validate:maps && npm run build` | **COMPOSITE (Read-only + Gitignored Build)** | Same as individual steps above; writes only `dist/` and `*.tsbuildinfo`. | **ALLOWED (run step-by-step in PowerShell with `; if ($LASTEXITCODE -eq 0)` + `git status --porcelain`)** |
| `preview` | `vite preview --host 127.0.0.1 --port 4173` | **READ-ONLY DAEMON** | Serves built `dist/` locally on `127.0.0.1:4173`. | **ALLOWED (for Playwright playtest)** |
| `dev` | `vite` | **READ-ONLY DAEMON** | Starts Vite dev server; serves `/__dev_ref` if `VITE_TEST_HOOKS=1` or dev mode. | **NOT NEEDED (use `preview` for production-parity playtest)** |
| `e2e` | `playwright test` | **FILE-WRITING (Mutates Tracked Files!)** | Runs `tools/start-e2e-server.mjs` (`vite build` with `VITE_TEST_HOOKS=1` -> `dist/`), writes `test-results/` (gitignored), AND **overwrites tracked PNGs** in `docs/screenshots/*.png` and `art/review/*.png` via `page.screenshot(...)` calls across 8 specs (`boot`, `hospital`, `phase2ClinicalAndGear`, `phase3WorldAndEconomy`, `phase4DungeonSoak`, `phase5MultiplayerUiAndPdpa`, `phase6EndgameModalities`, `progression`, `qaMatrix`, `xray`). | **ALLOWED WITH RESTORE GATE** — Run `git status --porcelain` immediately after and `git restore` any modified tracked screenshots; record exact mutation list as an audit finding. |
| `deploy` | `node tools/deploy-gh-pages.mjs` | **FORBIDDEN (DEPLOY-MUTATING)** | Builds `dist/` with `GITHUB_ACTIONS=true` and runs `npx gh-pages -d dist -b gh-pages` (mutates remote/branch). | **FORBIDDEN — DO NOT RUN** |

---

## 2. Server `server/package.json` Scripts

| Script | Exact Command | Classification | Dependencies / Side Effects | Phase 0 Audit Policy |
|---|---|---|---|---|
| `dev` | `tsx watch src/index.ts` | **RUNTIME DAEMON (Blocked / Uninstalled)** | Requires `server/node_modules`, Colyseus WS server port, and Supabase env secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`). | **DO NOT RUN** |
| `build` | `tsc` | **FILE-WRITING (Gitignored/Dist) / Dependency Blocked** | Compiles `server/src/**/*.ts` -> `server/dist/` (not listed in root `.gitignore`! Note `server/node_modules` is absent so standard `tsc` cannot resolve `@colyseus/ws-transport`, `colyseus`, `@supabase/supabase-js`, `express`). | **READ-ONLY CHECK ONLY (`npx tsc --noEmit` from repo or read-only inspection; do NOT run `npm install` or create `.env` or emit `server/dist/`)** |
| `start` | `node dist/index.js` | **RUNTIME DAEMON (Blocked)** | Requires built `server/dist/index.js`, `server/node_modules`, and runtime secrets. | **DO NOT RUN** |

---

## 3. Auxiliary Tools & Python Asset Scripts (Reference — DO NOT RUN)

| Path | Classification | Notes |
|---|---|---|
| `tools/start-e2e-server.mjs` | **BUILD + DAEMON** | Builds `dist/` with `VITE_TEST_HOOKS=1` and spawns `vite preview` on `4173`. Invoked by `playwright.config.ts`. |
| `tools/qa-bot.mjs` | **FILE-WRITING (Gitignored)** | Spawns preview on `4179` and writes `test-results/qa-bot-metrics.json`. |
| `tools/art/*.py`, `scripts/*.py` | **FILE-WRITING (Asset/Map Generators)** | Python generators writing PNGs, atlas JSONs, and Tiled map JSONs (`public/assets/**`, `src/data/maps/**`). **FORBIDDEN in Phase 0 Audit.** |
