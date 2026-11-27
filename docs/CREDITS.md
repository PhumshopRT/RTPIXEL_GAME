# RADTECH PIXEL — Credits, Licenses & Provenance

## Strict Reference Rule
- The supplied collage (`docs/reference/ref-hospital.png` and `docs/reference/ref-xray.png`) is used strictly inside `docs/reference/` for layout measurement and dev-mode visual comparison (`?ref=hospital|xray`). **Zero pixels from reference screenshots or copyrighted Ragnarok Online assets are shipped in the game.**

## Runtime Libraries & Services
- **Phaser 3** (`3.90.0`): MIT License (installed via npm dependency).
- **@fontsource/noto-sans-thai** & **@fontsource/silkscreen**: Self-hosted WOFF2 typography under SIL Open Font License 1.1.
- **TypeSafe JEV (`@typesafe-ai/sdk` dev-runner)**: Architectural & balance verification logged in `docs/DECISIONS.md`.

## Visual Effects & Audio
- **PixelFX** (`pixelfx-fountain`, `pixelfx-exclamation`, `pixelfx-gold-sparkle`, `pixelfx-heart-lost`, `pixelfx-level-up`, `pixelfx-quest-complete`, `pixelfx-scanner`, `pixelfx-confetti`, `pixelfx-xray-acquisition`): MIT License, Copyright (c) 2026 Patch and Hugo Duprez (`patch-gg/pixelfx`). License & notices retained in `public/assets/pixelfx-LICENSE.txt` and `public/assets/pixelfx-NOTICE.md` (`THIRD_PARTY_NOTICES.md`).
- **Audio:** WebAudio procedural UI/ambient/exposure synth cues in `src/core/AudioManager.ts` (zero missing-file errors; no external third-party audio samples required).

## Fonts (Self-Hosted SIL OFL 1.1)
- **Noto Sans Thai** (`public/assets/fonts/noto-sans-thai-thai-{400,700}.woff2` + `-latin-{400,700}.woff2`): SIL OFL 1.1 (`OFL-NOTO-SANS-THAI.txt`).
- **Silkscreen** (`public/assets/fonts/silkscreen-latin-{400,700}.woff2`): SIL OFL 1.1 (`OFL-SILKSCREEN.txt`).

## Project-Original Art Assets (P2–P5 Overhaul)
- **HospitalWorld** (`public/assets/hospital-tiles.png`, `hospital-campus.{png,json}`, `hospital-chars.png`, `portraits-cast.{png,json}`, `portrait-student*.png`, `ui-atlas.{png,json}`): Unified anime-chibi rig & 16-bit palette built programmatically via `tools/art/build_hospital_chars.py` and `tools/art/build_hospital_campus.py` (`docs/ART_BIBLE.md`).
- **XRayRoom & Chest PA Anatomy** (`public/assets/xray-room-walls.png`, `xray-equipment.{png,json}`, `xray-actors-strip.png`, `xray-chest-layers.{png,json}`): Built cleanly via `tools/art/build_xray_room.py`.
- Asset budget verified via `npm run validate:data`: ~2.55 MB total (`public/assets/` <= 20 MB limit), every texture atlas <= 2048×2048 px.

