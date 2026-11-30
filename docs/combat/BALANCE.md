# RADTECH PIXEL — Combat & Economy Balance Sheet (`docs/combat/BALANCE.md`)

> Baseline verified at branch `feat/combat-dungeon-upgrade` (`63db7a6`). Dynamic TTK, skill rank costs, and drop simulations will be populated across M1–M6 and verified via unit tests.

## 1. EXP Curve (`SaveManager.ts:203-235`, `MAX_LEVEL = 99`)

| Level Band | Formula `expToNextLevel(lv)` | Sample Checkpoints |
|---|---|---|
| `1..3` | `100 + 50 * (lv - 1)` | Lv.1→2: `100`, Lv.2→3: `150`, Lv.3→4: `200` (Cumul. Lv.4 = `450`) |
| `4..19` | `100 + 40 * (lv - 1) + 5 * (lv - 1)^2` | Cumul. Lv.12 = `5,300 XP` (matches `SettingsModalView.ts:73`) |
| `20..49` | `2450 + 180 * (lv - 20) + 12 * (lv - 20)^2` | Primary Spec unlock @ Lv.25 |
| `50..79` | `18000 + 550 * (lv - 50) + 28 * (lv - 50)^2` | Secondary Spec unlock @ Lv.75 |
| `80..98` | `58500 + 1600 * (lv - 80) + 85 * (lv - 80)^2` | Endgame cap Lv.99 (`0` to next) |

## 2. Skill Points & Upgrade Economy

- **Baseline SP Supply:** `98` from Lv.2–99 (`+1/lv`) + `1` from `q3-debrief-skills` = **`99 SP`**.
- **Baseline SP Spend (`skills.json`):** `76` nodes (`27` active, `49` passive) = **`95 SP`**.
- **M3 Upgrade SP Resolution (Coordinator Ruling + JEV `req_01a22b694852789ab759cf348baa5d16`):**
  - First dungeon entry tutorial grants `skill.combat.photon_burst` Lv.1 **free (`0 SP`)**; the remaining 5 combat skills (`pulse_scan`, `shield_barrier`, `static_field`, `resonance_wave`, `xray_overdrive`) cost `1 SP` each (`+5 SP` → **`100 SP`** total tree cost).
  - First Clear of `dungeon.noise_lab` (`Noise Laboratory`) awards **`+2 SP`** bonus → **`101 SP` total supply** (`1 SP` buffer; preserves all existing 76-node costs without locking prior builds).
- **M3 Skill Rank Upgrade Costs (Coins + Noise Lab Materials — Brief Spec, overriding JEV `skill_points_only`):**

| Skill Tier | Target Rank | Coin Cost | Material Cost | Verified Scaling (`SkillTreeSystem.ts:282-298`) |
|---|---|---:|---|---|
| Regular Combat Skill (`5` skills) | Lv.2 | `120 G` | `2 × mat-noise-crystal` | `+15%` dmg, `-5%` CD |
| Regular Combat Skill (`5` skills) | Lv.3 | `220 G` | `4 × mat-noise-crystal`, `1 × mat-phantom-shard` | `+30%` dmg, `-10%` CD |
| Regular Combat Skill (`5` skills) | Lv.4 | `360 G` | `3 × mat-phantom-shard`, `1 × mat-noise-king-core` | `+45%` dmg, `-3 EN` cost, `-15%` CD |
| Regular Combat Skill (`5` skills) | Lv.5 | `550 G` | `5 × mat-phantom-shard`, `2 × mat-noise-king-core` | `+60%` dmg (`1.6×`), `-3 EN` cost, `-20%` CD |
| Ultimate (`xray_overdrive`) | Lv.2 | `450 G` | `4 × mat-phantom-shard`, `2 × mat-noise-king-core` | `+20%` Ult dmg, `-5%` CD |
| Ultimate (`xray_overdrive`) | Lv.3 | `800 G` | `6 × mat-phantom-shard`, `4 × mat-noise-king-core` | `+40%` Ult dmg (`1.4×`), `-10%` CD |

- **M3 Combat Skills (`6` active, `250ms` GCD, verified in `combatSkillsM3.test.ts` & `effects.json`):**
  - `skill.combat.photon_burst` (`18 EN`, `4s` CD, `185% ATK` line projectile, `22` poise, free Lv.1 tutorial grant)
  - `skill.combat.pulse_scan` (`15 EN`, `7s` CD, `115% ATK` AoE reveal + mark, `18` poise)
  - `skill.combat.shield_barrier` (`22 EN`, `11s` CD, `35% Max HP` shield + `-35%` dmg taken 4.5s)
  - `skill.combat.static_field` (`25 EN`, `12s` CD, `80% ATK` ground zone 4s + `-30%` slow, `10` poise)
  - `skill.combat.resonance_wave` (`24 EN`, `9s` CD, `155% ATK` AoE knockback, `20` poise/stagger)
  - `skill.combat.xray_overdrive` (`0 EN / 100 ULT`, `18s` CD, `320% ATK` AoE + `+20%` armor break + `40` poise/stagger)

## 3. Coin & Drop Economy Baseline

| Source | Coins | XP | Notes |
|---|---:|---:|---|
| Starting Profile | `500` | `0` | `SaveManager.ts:143` |
| Ch.1 Quests (`5` quests) | `690` | `280` | `quests.json` total |
| Lessons (`5` quizzes) | `225` (`45×5`) | `175` (`35×5`) | First clear only (`LessonSystem.ts:78-79`) |
| X-Ray Cases (`8` projections) | `60 + score` | `80 + score` | Repeatable + `lowDoseCoinBonus` + gear |
| QA Lab (`5` cases) | `75–150` (`35` repeat) | `90–180` (`20` repeat) | First clear includes `dutyTokens` |
| Dungeons (`5` dungeons) | `180–500` (`×1.15` ALARA) | `450–1500` | `2–6` Duty Tokens, `N=6` rare pity |

- **M6 Upgrade Drops & Rewards (Noise Lab — `VERIFIED M6` via `LootSystem.ts`, `DungeonSystem.ts`, `lootM6.test.ts`):**
  - **Monster Drops:** `enemy.noise_slime` (`mat-noise-crystal` ×1, `100%`), `enemy.mini_noise_slime` (`mat-noise-crystal` ×1, `50%`), `enemy.motion_phantom` (`mat-phantom-shard` ×1, `100%`), `enemy.elite_noise_slime` (`mat-phantom-shard` ×2, `100%` / `×3` Advanced), `enemy.noise_pylon` (`mat-noise-crystal` ×1, `100%`), `boss.noise_king` (`mat-noise-king-core` ×1, `100%`). Plus periodic cafeteria consumable drops (`item-hospital-corn-soup`, `item-honey-lime-electrolyte`).
  - **Clear & Chest Rewards:** `baseCoins 180` + `20 * wavesCleared` (`+80` for 4 stages), `baseXp 420`, `2` Duty Tokens, guaranteed `mat-noise-king-core` (`1` Normal / `2` Advanced), `10%` rare roll with **`5`-run pity guarantee** (`mat-noise-king-core`, `mat-phantom-shard`, `tool-collimator-pointer`), `1.5×` Advanced multiplier.
  - **First Clear:** Grants `title-noise-breaker` (`ฉายา: ผู้สลายสัญญาณรบกวน`) + **`+2 SP`** once (`101 SP` total supply).
  - **Save & Bag Protection:** `SAVE_SCHEMA = 10` (`v5..v9 → v10` w/ `.bak` pre-migration backup & unknown-field preservation), `MAX_BAG_SLOTS` / `MAX_ITEM_STACK` clamp (`saveMigrationV10.test.ts`, `lootM6.test.ts`).

## 4. Combat Stats & TTK Targets (M1–M5)

| Parameter | Current Baseline (`63db7a6`) | M1–M5 Target | Verification |
|---|---|---|---|
| Player HP / Shield | `100 + (lv-1)*4` (cap `550`) | `maxHp` (`100..550`), `atk` (`20..250`), `def` (`0..220`), `critRate 5%`, `critDmg 150%` | **VERIFIED M1** (`ModifierAggregator.ts:52-76`, `combatFoundationM1.test.ts`) |
| Energy (`EN`) | *Missing* (uses `alaraFocus` + `ultGauge` + CD) | `maxEnergy 100`, `4/s` combat / `8/s` OOC, `+3 EN`/normal hit | **VERIFIED M1** (`ModifierAggregator.ts:10-13`, `combatFoundationM1.test.ts`) |
| Normal Chain (3-hit) | `18/22/32` power + `0.4/0.45/0.55` potency | `100% / 100% / 140%` ATK (`powerPct 1.0/1.0/1.4`), `120ms` buffer, KB `6/8/16px`, HitStop `40/40/70ms` | **VERIFIED M1** (`effects.json:3-60`, `combatFoundationM1.test.ts`) |
| Variance | `0.92..1.08` (`SeededRng`) | `0.95..1.05` (`SeededRng`), min `1`, `<10000` (`MAX_COMBAT_DAMAGE=9999`) | **VERIFIED M1** (`ModifierAggregator.ts:8,121`, `combatFoundationM1.test.ts`) |
| Noise King Boss TTK | `boss.lord_scatter` `300 HP` | `Noise King` `5000 HP` (`7000 HP` Advanced `+40%`), `2.5–4.0 min` TTK (`~21–33 DPS` avg), `180s` soft enrage, Stagger `150` (`power/20`, ResWave `+20`, Ult `+40`, `×2` during Nova, `-10/s` decay after `3s`), P2 `80%` Noise Shield (`450` shield HP, `3` Pylons `150 HP` / `4` Advanced) -> break `4s` stun `+50%` dmg, P3 alternating `Noise Nova` `1300ms` + Counter Cancel `3s` stun | **VERIFIED M5** (`monsters.json`, `noiseLabBossM5.test.ts`) |
| Noise Lab Waves & Advanced | `dungeon.scatter_crypt` (`minLv 12`) | `dungeon.noise_lab` (`minLv 1`): W1 `6` Slimes, W2 `5` Slimes + `3` Phantoms, W3 `1` Elite + `2` Phantoms, W4 `Noise King`; `3s` break (`+25% EN`), `1.5×` Advanced rewards | **VERIFIED M5** (`dungeons.json`, `noiseLabBossM5.test.ts`) |
| Utility Slot (`Q`/`7`) | None (`6` skill slots only) | Swappable `[Utility(Q/7)]` (`item-hospital-corn-soup` `75 G` `+35% HP` 12s CD; `item-honey-lime-electrolyte` `95 G` `+50 EN` 20s CD) w/ auto-equip fallback | **VERIFIED M2** (`HotbarSystem.ts:54-102`, `items.json:239-265`) |

## 5. Live JEV Decision Log (M1–M7)

- **Batch `m0-m1-balance-choices` (`POST https://api.typesafe.ai/v1/systemone`, Model: `jev-1.14.0`, HTTP `200 OK`):**
  - **`x-typesafe-request-id`:** `req_01a22b694852789ab759cf348baa5d16`
  - **Tokens:** `1,245` input / `259` output
  - **Results:**
    1. `sp_budget_resolution`: `grant_2sp_first_clear_noise_lab` (`p=0.54`, `conf=0.31`; vs `leave_1sp_short_tradeoff=0.34`, `trim_1sp_existing_passive=0.12`) → **Adopted** (`+2 SP` on First Clear of `dungeon.noise_lab` = `101 SP` supply vs `100 SP` total node cost).
    2. `skill_rank_upgrade_currency`: `skill_points_only` (`p=0.85`, `conf=0.77`; vs `coins_plus_dungeon_materials=0.11`, `coins_only=0.04`) → **Overridden by explicit M3 Brief Spec** (`Coins + Noise Crystal / Phantom Shard / Noise King Core`) to avoid starving the `101 SP` tree.
    3. `utility_slot_consumables`: `swappable_utility_slot_with_auto_fallback` (`p=0.98`, `conf=0.97`) → **Adopted** for M2 `[Utility(Q/7)]`.
    4. `noise_king_ttk_pacing`: `phase_gated_transitions_plus_stagger_bonus` (`p=1.00`, `conf=1.00`) → **Adopted** for M5 `Noise King` (`5000 HP`, `2.5–4.0 min` TTK).
