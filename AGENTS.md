# AGENTS.md — RADTECH PIXEL Overhaul Rules

## 1. Identity & Scope
- **RADTECH PIXEL — The X-Ray Chronicles** (`masterphum07-web/RTPIXEL_GAME`): Thai-first 2D pixel RPG teaching radiography (`SIM` only; never real clinical/diagnostic advice).
- Stack: **Phaser 3.90 + TypeScript (`strict`) + Vite** on `logical 1280×720` (`pixelArt: true`, `roundPixels: true`, `Scale.FIT`), deployed via `gh-pages`. Active development branch: `overhaul/v2` -> merge to `main` after Definition of Done.
- Spec priority: `(1) Overhaul Brief + docs/reference/ref-*.png` > `(2) README.md / docs/` > `(3) baseline code`. Log overrides in `docs/DECISIONS.md`.

## 2. Ironclad Rules
1. **Truth only:** Never claim passing checks, metrics, or live JEV responses without running them and citing actual command output. Never relax tests to pass.
2. **Gate per commit:** Every feature commit stays small and must pass `npm run check` (`typecheck + lint + unit + validate:data + validate:maps + build`). Do not skip phase gates in `docs/PLAN.md`.
3. **Root-cause fixes:** Reproduce → write failing test → fix → verify → keep regression test. After 2 failed patches on a bug, write minimal repro and redesign that module.
4. **Decoupled architecture:** Code lives in `src/core`, `src/scenes`, `src/systems`, `src/ui`, `src/data/*.json`, `tools/`, `tests/`. Systems never import Phaser scenes directly; UI updates via typed events (`EventBus`), not polling. Scenes remove all listeners, timers, and tweens on `'shutdown'` and reset keys on blur/menu/scene switch.
5. **Asset & Thai discipline:** Code references `src/data/assets.manifest.json` keys (`import.meta.env.BASE_URL`-safe). Never ship crops of `docs/reference/` screenshots or add paid API secrets. Use `Phaser.GameObjects.Text` (never `BitmapText`) with self-hosted OFL fonts preloaded via `document.fonts.load`, `testString`, top/bottom padding, and `Intl.Segmenter('th', { granularity: 'word' })`.
6. **Legacy & Clinical safety:** Keep non-reference features (`Noise Lab`, `shop`, `crafting`, `relationships`, `Cases 2-5`) behind `featureFlags` until P6. Skills may grant hints/UX aids/rewards, never alter scientific truth. Uncertain clinical logic goes to `docs/CONTENT_REVIEW.md`.
7. **Playtest & Dev Hooks:** Gate `window.__RTPIXEL__`, `F1` physics debug, and `?ref=hospital|xray` strictly behind `VITE_TEST_HOOKS=1` (never shipped in production). Check viewports `1920×1080`, `1366×768`, `1280×720`, `844×390`, `390×844` (rotate prompt) with zero console/page errors.

## 3. Skill Playbook (Progressive Disclosure)
Read a skill's `SKILL.md` only when starting a task requiring it; pass outputs via `docs/ART_BIBLE.md`, `art/palette/`, `art/requests/`, `art/raw/`, `art/review/`, `public/assets/`, `src/data/assets.manifest.json`:
- Decisions → `jev-system-one` (record live query, requestId, tokens, result in `docs/DECISIONS.md`; label `[UNVERIFIED-JEV]` only on real connection error).
- Code / Phaser / Physics / UI / Save → `phaser-engineer`
- Verification & QA → `playwright` + `game-playtest`
- Art pipeline → `radtech-pixel-art-direction` → `generate2dmedia` (route/budget check before batch) → `generate2dsprite` / `astra-pixel-art` / `generate2dmap` (`video2dsprite` for strips; `codeart2d` fallback) → `pixelfx` → `radtech-pixel-art-direction` review → `phaser-engineer`.

## 4. Standard Commands
```bash
npm ci
npm run check         # typecheck + lint + test + validate:data + validate:maps + build
npm run e2e           # Playwright @playwright/test matrix against vite preview
npm run dev           # local Vite dev server (with VITE_TEST_HOOKS=1 in test mode)
npm run deploy        # GITHUB_ACTIONS=true GITHUB_REPOSITORY=masterphum07-web/RTPIXEL_GAME build -> gh-pages
```

## 5. Continuity & Escalation
- Only pause to ask the user if: (a) `generate2dmedia` flags paid generation cost approval, (b) an operation destroys saved player data, or (c) an irreversible remote action is needed.
- Always update `docs/PLAN.md` before ending a session and finish phases with the 7-part Thai report.
