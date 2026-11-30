# RADTECH PIXEL — Combat PixelFX & Sprite Pipeline (`docs/combat/PIXELFX.md`)

> **SIM Disclaimer:** RADTECH PIXEL is an educational radiography simulation only. All combat FX, icons, and monster visuals represent stylized simulation concepts and never clinical/diagnostic advice or real radiation beams.

## 1. Workbench & Toolchain Provenance
- **Upstream Library:** [`patch-gg/pixelfx`](https://github.com/patch-gg/pixelfx) (MIT License, Copyright © 2026 Patch & Hugo Duprez)
- **Local Workbench Path:** `C:\Users\phumshop\Desktop\pixelfx-workbench`
- **Pinned Commit SHA:** `5294518ce7c72e48b6100a744596e0acf57f2826`
- **Node Runtime:** `v24.18.0` (zero `npm install` needed for CLI tools)
- **Base Render Command:**
  ```powershell
  node tools/render.mjs <fx_id> --no-actor --sheet --fps <fps> --seed <seed> --bg none --opts '{"palette":[...]}'
  ```
- **Repo Art Pipeline Commands:**
  - `python tools/art/bake_combat_fx.py --batch m1`
  - `python tools/art/bake_combat_fx.py --batch m3`
  - `python tools/art/bake_combat_fx.py --batch m456`
  - `python tools/art/build_combat_icons.py`
  - `python tools/art/build_noise_lab_sprites.py`
  - `python tools/art/verify_fx_sheets.py`

## 2. Strict Art & License Lock
1. **51-Color Master Palette:** Every opaque pixel (`alpha === 255`) in `public/assets/fx/**`, `public/assets/combat-icons.png`, `public/assets/dungeon-noise-lab.png`, and `public/assets/player-combat-actions.png` is strictly locked to `art/palette/radtech.palette.json`.
2. **Binary Alpha Only:** `0` semi-alpha pixels (`0 < alpha < 255` forbidden); soft PixelFX glow fringes are converted via 4×4 Bayer ordered dithering (`alpha >= 140` solid, `88 <= alpha < 140` with `cmax >= 145` dithered).
3. **Atlas Budget & Integer Scale:** Every sheet is `<= 2048×1024 px` (matching `tools/validate-fx-safety.ts`), rendered at integer `scale: 1` (`Phaser.CANVAS`, `pixelArt: true`, `roundPixels: true`).
4. **No Actor Mannequin / No Fonts / No Trefoil Attack Motifs:** Always `--no-actor`; verified visually that zero `HERO`/`HERO2` dummy silhouettes appear (`scifi/scanner` and `ui/level-up` rejected in favor of `scifi/hologram` and `holy/holy-pillar`); `gallery/fonts` (`PatchPixel`) is never imported or shipped; zero trefoil or radiation-beam motifs on attack FX or skill icons.
5. **Strobe Guard (WCAG 2.3.1):** Full-frame white flashes stripped and peak white cores clamped by ramp (`#D9FBFF` for cool ramps, `#FFF0A6` for gold) with `flashClass: "strobe-guarded"` handled by `FlashGovernor`.

## 3. Canonical Color Ramps (`src/data/fx-palettes.json`)
All 5 ramps run dark → light using exact hex tokens from `art/palette/radtech.palette.json`:

| Ramp | Hexes (dark → light) | Palette Token Mapping |
|---|---|---|
| `CYAN` | `#1A4096`, `#2587D1`, `#52CFFF`, `#CFF5FF`, `#D9FBFF`, `#FFFFFF` | `scrub_shade`, `water_dark`, `water_base`, `glass_hi`, `water_hi`, `coat_hi` |
| `BLUE` | `#10214E`, `#1A4096`, `#2566D4`, `#5FB5FF`, `#88C8FF`, `#FFFFFF` | `ui_bg_dark`, `scrub_shade`, `scrub_base`, `scrub_hi`, `ui_border_light`, `coat_hi` |
| `PURPLE` | `#141A33`, `#243056`, `#4E5773`, `#9EB0D1`, `#EAF0FA`, `#FFFFFF` | **Nearest indigo/slate ramp** (`ink_deep`, `ink_soft`, `hair_dark_hi`, `wall_shade`, `coat_base`, `coat_hi`) — the 51-color master palette contains no magenta/violet tokens, so `PURPLE` uses cool indigo-slate tones for Noise/Void contrast against `BLUE`/`CYAN`. |
| `WHITE` | `#9EB0D1`, `#BAC7DF`, `#D3DDF0`, `#EAF0FA`, `#F3F6FC`, `#FFFFFF` | `wall_shade`, `coat_shade`, `wall_base`, `coat_base`, `wall_hi`, `coat_hi` |
| `GOLD` | `#E88E1F`, `#FFC94A`, `#FFD447`, `#FFF0A6`, `#FFFFFF` | `ui_gold_shade`, `ui_gold_base`, `trefoil_yellow`, `ui_gold_hi`, `coat_hi` |

## 4. Exported PixelFX Combat Atlases (`public/assets/fx/`)

### 4.1 M1 Proof Batch (`pixelfx-combat-m1.{png,json}` — `1020×78`, `7,759 B`, `preloadGroup: "dungeon:common"`)
| `fxId` | `framePrefix` | `pixelfx` Source | Ramp | Seed | FPS | Frames | Source Size |
|---|---|---|---|---:|---:|---:|---|
| `fx.combat.hit.normal` | `combat-hit-normal-m1` | `impacts/hit-spark` | `CYAN` | 101 | 20 | 8 | `53×28` |
| `fx.combat.hit.heavy` | `combat-hit-heavy-m1` | `impacts/blunt-hit` | `BLUE` | 202 | 20 | 8 | `54×36` |
| `fx.combat.hit.crit` | `combat-hit-crit-m1` | `impacts/crit-hit` | `GOLD` | 303 | 20 | 12 | `93×47` |
- **Particle Spark Swatches (`sparkSwatches` in `src/data/fx.json`):** `spark-swatch-{cyan,blue,purple,white,gold}` (`24×6`) and `spark-pip-{cyan,blue,purple,white,gold}-{1,2,3}` (`1×1`, `2×2`, `3×3`).

### 4.2 M3 Combat Skill Set (`pixelfx-combat-m3.{png,json}` — `1899×209`, `52,997 B`, `preloadGroup: "dungeon:common"`)
| `fxId` | `framePrefix` | `pixelfx` Source | Ramp | Seed | FPS | Loop | Frames | Source Size |
|---|---|---|---|---:|---:|:---:|---:|---|
| `fx.combat.charge` | `combat-charge` | `arcane/spell-charge` | `CYAN` | 401 | 18 | yes | 12 | `58×41` |
| `fx.combat.skill.photon_burst.travel` | `skill-photon-travel` | `projectiles/plasma-shot` | `CYAN` | 402 | 18 | yes | 10 | `49×30` |
| `fx.combat.skill.photon_burst.impact` | `skill-photon-impact` | `arcane/mana-burst` | `CYAN` | 403 | 20 | no | 12 | `83×53` |
| `fx.combat.skill.resonance_wave` | `skill-resonance-wave` | `ice/frost-nova` | `BLUE` | 404 | 18 | no | 12 | `133×55` |
| `fx.combat.skill.static_field.loop` | `skill-static-field` | `arcane/rune-circle` | `PURPLE` | 405 | 15 | yes | 12 | `62×48` |
| `fx.combat.skill.shield_barrier.loop` | `skill-shield-loop` | `scifi/force-field` | `BLUE` | 406 | 15 | yes | 12 | `73×37` |
| `fx.combat.skill.shield_barrier.hit` | `skill-shield-hit` | `impacts/shield-block` | `CYAN` | 407 | 20 | no | 10 | `53×35` |
| `fx.combat.skill.shield_barrier.break` | `skill-shield-break` | `ice/ice-shatter` | `BLUE` | 408 | 18 | no | 10 | `96×36` |
| `fx.combat.skill.pulse_scan` | `skill-pulse-scan` | `scifi/hologram` | `CYAN` | 409 | 16 | no | 12 | `29×40` |
| `fx.combat.skill.xray_overdrive` | `skill-xray-overdrive` | `arcane/magic-circle-cast` | `GOLD` | 410 | 18 | no | 12 | `81×111` |

### 4.3 M4/M5/M6 Monster, Boss, Loot & Level-Up Set (`pixelfx-combat-m456.{png,json}` — `1919×257`, `62,554 B`, `preloadGroup: "dungeon:common"`)
| `fxId` | `framePrefix` | `pixelfx` Source | Ramp | Seed | FPS | Loop | Frames | Source Size |
|---|---|---|---|---:|---:|:---:|---:|---|
| `fx.combat.monster.spawn` | `monster-spawn` | `spawn/spawn-portal` | `PURPLE` | 501 | 18 | no | 10 | `84×49` |
| `fx.combat.monster.death.poof` | `monster-death-poof` | `spawn/poof` | `WHITE` | 502 | 20 | no | 10 | `45×43` |
| `fx.combat.monster.death.shatter` | `monster-death-shatter` | `ice/ice-shatter` | `PURPLE` | 503 | 20 | no | 10 | `87×34` |
| `fx.combat.monster.death.dissolve` | `monster-death-dissolve` | `arcane/mana-burst` | `PURPLE` | 504 | 20 | no | 10 | `60×44` |
| `fx.combat.boss.phase` | `boss-phase` | `arcane/magic-circle-cast` | `PURPLE` | 505 | 18 | no | 12 | `44×114` |
| `fx.combat.boss.shield_break` | `boss-shield-break` | `ice/ice-shatter` | `GOLD` | 506 | 20 | no | 12 | `97×43` |
| `fx.combat.boss.death` | `boss-death` | `shadow/dark-explosion` | `PURPLE` | 507 | 18 | no | 12 | `128×111` |
| `fx.loot.drop.common` | `loot-drop-common` | `spawn/coin-drop` | `GOLD` | 508 | 18 | no | 10 | `65×36` |
| `fx.loot.drop.rare` | `loot-drop-rare` | `pickups/loot-beam` | `CYAN` | 509 | 15 | yes | 10 | `29×83` |
| `fx.loot.pickup` | `loot-pickup` | `pickups/collect-burst` | `GOLD` | 510 | 20 | no | 10 | `32×39` |
| `fx.char.levelup` | `char-levelup` | `holy/holy-pillar` | `GOLD` | 511 | 18 | no | 12 | `98×112` |

## 5. Original Icons & Combat Sprites (`public/assets/`)
- **`combat-icons` (`public/assets/combat-icons.{png,json}`, `132×80`, `2,299 B`, `preload: true`):** `24×24` icons matching `ui-atlas.png`:
  - `icon-basic-attack`, `icon-skill-pulse-scan`, `icon-skill-photon-burst`, `icon-skill-shield-barrier`, `icon-skill-static-field`, `icon-skill-resonance-wave`, `icon-skill-xray-overdrive`
  - Hospital cafeteria consumables (no drug names): `icon-consumable-bento`, `icon-consumable-coffee`, `icon-consumable-corn-soup` (+35% HP), `icon-consumable-electrolyte` (+50 EN)
- **`dungeon-noise-lab` (`public/assets/dungeon-noise-lab.{png,json}`, `502×168`, `6,585 B`, `pivot: (0.5, 1)`):**
  - `enemy-noise-slime-{0..4}` (`32×32`, idle/jump/hit)
  - `enemy-mini-slime-{0..2}` (`32×32` cell anchored `(0.5, 1)` for split mini slimes)
  - `enemy-motion-phantom-{0..4}` (`32×32`, idle/blur-dash/hit)
  - `enemy-elite-noise-slime-{0..4}` (`64×64`, exact 2× size, idle/slam/hit)
  - `boss-noise-king-{0..6}` (`64×64`, idle/windup-slam/shield-enrage/stagger-hit)
  - `prop-noise-pylon-{0..2}` (`32×48`, crystal pylon idle/pulse/shattered)
- **`player-combat-actions` (`public/assets/player-combat-actions.{png,json}`, `410×252`, `23,724 B`, `32×48` cells, `pivot: (0.5, 1)`):**
  - Derived directly from `hospital-chars.png` (`player-scrubs` & `player-coat`) with `{role}-{attack-{0..2},cast-{0..1},dash-0,hurt-0}` across `{down,up,left,right}` (`56` frames).
