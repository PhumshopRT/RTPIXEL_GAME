# RADTECH PIXEL — Credits, Licenses & Provenance

## Strict Reference Rule
- The supplied collage (`docs/reference/ref-hospital.png` and `docs/reference/ref-xray.png`) is used strictly inside `docs/reference/` for layout measurement and dev-mode visual comparison (`?ref=hospital|xray`). **Zero pixels from reference screenshots or Ragnarok Online assets are shipped in the game.**

## Runtime Libraries
- **Phaser 3** (`3.90.0`): MIT License (installed via npm dependency).

## Visual Effects & Audio
- **PixelFX** (`ui/confetti`, `pickups/collect-burst` cyan adaptation, and planned fountain/siren/sparkle/scan effects in P2–P5): MIT License, Copyright (c) 2026 Patch and Hugo Duprez (`patch-gg/pixelfx`). Notice and license retained in `public/assets/pixelfx-LICENSE.txt` and `public/assets/pixelfx-NOTICE.md` + `THIRD_PARTY_NOTICES.md`.
- **Audio (Planned P1/P5):** WebAudio synthesized procedural UI/exposure cues (no external copyrighted audio; any added sample files in P5 will be strictly CC0 with provenance logged here).

## Fonts (Self-Hosted SIL OFL 1.1)
- **Noto Sans Thai** (`public/assets/fonts/noto-sans-thai-thai-{400,700}.woff2` + `-latin-{400,700}.woff2`): SIL Open Font License 1.1 (via `@fontsource/noto-sans-thai` 5.2.9), license retained at `public/assets/fonts/OFL-NOTO-SANS-THAI.txt`.
- **Silkscreen** (`public/assets/fonts/silkscreen-latin-{400,700}.woff2`): SIL Open Font License 1.1 (via `@fontsource/silkscreen` 5.2.6), license retained at `public/assets/fonts/OFL-SILKSCREEN.txt`.

## Project-Original Art Assets
- Baseline legacy assets (`public/assets/hospital-world.png`, `hospital-props.png`, `hospital-people.png`, `xray-room-walls.png`, `xray-equipment.png`, `xray-actors-strip.png`, `*-portrait.*`) remain tracked in `ASSET_CATALOG.md` as Phase 0 baseline originals and will be systematically replaced/upgraded during Phases 2–3 via `docs/ART_BIBLE.md` and `src/data/assets.manifest.json`.
- Asset budget target: total `public/assets/` size ≤ 20 MB, every packed texture atlas ≤ 2048×2048 px.
