# RADTECH PIXEL — Dungeon Expansion, Loot Economy & Co-op Gameplay Blueprint (`docs/NEXT_DUNGEON_EXPANSION.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-29
- **Commit SHA:** `bc4c2b5be431d38476c68f338da40fd0f042be74b7a` (`branch: plan/combat-dungeon`, base `PhumshopRT/RTPIXEL_GAME` `main`)

> [!IMPORTANT]
> **Clinical Safety Disclaimer (`SIM ONLY`):** เกมนี้เป็น simulation เพื่อการเรียนรู้ ไม่ใช่ clinical protocol — ค่าพารามิเตอร์รังสี กฎเกณฑ์ทางคลินิก ไอเทม อุปกรณ์ป้องกัน และกลไกบอสทั้งหมดใช้เพื่อการจำลองเชิงการศึกษาในโลกสมมติของภาพรังสีเท่านั้น ห้ามนำไปใช้ตั้งค่าเครื่องตรวจหรือรักษาผู้ป่วยจริง และห้ามให้ผู้ป่วย บุคลากร โรค หรือมนุษย์เป็นศัตรู

## สรุป (Executive Summary)
- เอกสารนี้วางแผนขยายดันเจี้ยนทั้ง **5 แห่ง** (`dungeon.scatter_crypt`, `dungeon.helix_vortex`, `dungeon.tesla_quench`, `dungeon.bunker_isocenter`, `dungeon.isotope_vault`), ระบบความยาก 4 ระดับ, ระบบ Replay / Weekly Challenge (ไร้ FOMO), ระบบ Loot / Equipment Sets / Economy และ **Party Co-op 2–4 คน** ต่อยอดจากโค้ดจริงใน `DungeonSystem.ts`, `DungeonScene.ts`, `EquipmentSystem.ts`, `FellowSystem.ts`, `dungeons.json`, และ `items.json`
- **จุดเปลี่ยนสำคัญจาก Phase 0 Audit (`#11`):** แก้ปัญหาดันเจี้ยน 1–5 ใช้แผนที่ `dungeon_scatter_crypt.json` + tint `0x6b7fa8` ซ้ำกัน 100%, แก้บัค `SaveManager.ts:537` ที่ล้าง `clearedDungeons` เป็น `{}` หลัง reload, ปิดช่องโหว่ `FellowPartyModalView.ts:249` ที่ปล่อย Lv.1 ข้าม Level Gate, และเพิ่มวัตถุดิบดรอปเฉพาะมอนสเตอร์ที่ขาดจาก `items.json` (`item.mat.noise_crystal` ฯลฯ) พร้อมระบบ `rarity` ที่กู้คืนจาก `src/legacy/content.ts:6`
- **ระดับความละเอียดตาม Brief §1:** ส่วน **Phase 1 ถึง MVP (`dungeon.scatter_crypt` + Core Loot/Pity/Replay/Checkpoint)** เขียนระดับ **Implement-ready** ครบทุก ID, สูตร, ตารางดรอป, พิกัด stage และ TS/JSON Spec; ส่วนดันเจี้ยน #2–#5, ความยากระดับสูง, Set Bonus ขั้นสูง และ Co-op ออนไลน์ เขียนระดับ **Design-ready `[LATER-DETAIL]`** ครบโครงสร้าง ตัวอย่างตัวแทน และช่วงตัวเลข
- **การสอดคล้องข้ามทีม:** อ้างอิง `fx.*` ทั้งหมดจาก [NEXT_PIXELFX_COMBAT_PLAN.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_PIXELFX_COMBAT_PLAN.md) (`#6`), Master Palette 51 โทเคนและ Combat Art Checklist จาก [NEXT_SKILL_ROUTING.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_SKILL_ROUTING.md) (`#5`), ID ศัตรู/บอส/สกิล/Codex จากบอร์ด `#19` (`@combat-designer`), และแหล่งอ้างอิงวิชาชีพ `src.*` / `src.combat.*` / `cr.combat.*` จาก [research-sources.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/next/combat/evidence/research-sources.md) (`#14`)

## สมมติฐาน (Assumptions)
1. ยึด ID และ Level Gate ใน `src/data/dungeons.json` และ `src/data/zones.json` เป็นความจริงหลัก (`minLevel`: `12 / 25 / 35 / 55 / 62`) และต่อยอดระบบเดิม (`Extend Before Rebuild`) แทนการสร้างดันเจี้ยนชื่อซ้ำ
2. ตัวเลขสมดุลที่ยังไม่ผ่าน Playtest/Monte Carlo จริง (เช่น % drop, น้ำหนักคะแนน ALARA ใหม่, เพดานพลัง Gear `<= 30%`, เวลาฟาร์มต่อชั่วโมง) ติดป้าย `[HYPOTHESIS]` และต้องยืนยันด้วยสคริปต์จำลอง `50,000` รอบ + Playtest
3. ระบบภาพทั้งหมดต้องยึด `Phaser 3.90.0` (`Phaser.CANVAS`, `1280×720`, `DUNGEON_ZOOM = 3`, `16×16` extruded tiles `margin=1, spacing=2`, 51 สีจาก `art/palette/radtech.palette.json`, Somchai `32×48` pivot `(0.5, 1)`)

## การตัดสินใจหลัก (Main Decisions)
- ลิงก์ศูนย์รวมการตัดสินใจ: [NEXT_COMBAT_DECISIONS.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_DECISIONS.md) (`dec.combat.01`–`dec.combat.17`, ผล Live JEV `4/4 200 OK`) และฐานเดิมใน [DECISIONS.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/DECISIONS.md) / [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_DECISION_LOG.md) (`dec.08`, `dec.11`, `dec.13`, `dec.15`, `dec.16`, `dec.21`)
- การตัดสินใจเชิงออกแบบในเอกสารนี้: (1) แยก Tileset/Map 5 ชุดไม่ซ้ำกัน (`dec.combat.10`), (2) ใช้ Pity Cap `N = 6` + `dutyTokens` Shop เป็นประกัน 100% (`dec.combat.11`), (3) แยก `set.*` ที่เปลี่ยนวิธีเล่นจริงภายใต้เพดาน `<= 30%` combat power (`dec.combat.12`), (4) รองรับ `1–4` ผู้เล่นด้วย `IActorController` เดียวกันกับ AI Fellows (`dec.combat.16`)

## คำถามที่ค้าง (Open Questions)
1. **SP Budget & Level Gate Trade-off:** `skills.json` ใช้รวม `95 SP` (ได้ `99 SP` ถึง Lv.99) ขณะที่ด่าน `minLevel` คือ `12 / 25 / 35 / 55 / 62` — ต้องการคง `minLevel` ตาม `dungeons.json` และให้ Stage 2+4 ของแต่ละดันเจี้ยนออกแบบสำหรับ Spec Lv.25+ หรือปรับ `minLevel` เป็น `12/28/45/65/80` ตาม `NEXT_DUNGEON_DESIGN.md`?
2. **Clinical SME Sign-off (`cr.combat.01–09`):** รออาจารย์/นักรังสีเทคนิคตรวจคำศัพท์ `Dr. Dose-Creep` (DR vs CT Image/Phase Creep `cr.combat.01`), `9-Gauss (ACR 2024)` vs `5-Gauss` (`cr.combat.03`), และเกณฑ์ Minor/Major Spill (`cr.combat.08`)
3. **Weekly Challenge Carry-Over Cap:** ต้องการให้คะแนน Weekly Challenge สะสมข้ามสัปดาห์โดยไม่หมดอายุเลย หรือจำกัดเพดานโบนัสสูงสุดต่อฤดูกาล (Season)?
4. **Online Leaderboard Timing:** เปิด Ranking แบบ Local + Async Ghosts ใน MVP (`ph.combat.4`) ก่อนแล้วค่อยเปิด Online Leaderboard ใน `ph.combat.6` (หลัง Colyseus + Supabase `dungeon_ledger` พร้อม) ใช่หรือไม่?

---

## 0. Extend Before Rebuild Assessment (Brief §4 Compliance)

ก่อนเสนอการต่อยอดทุกโมดูลในเอกสารนี้ สรุปผลตรวจโค้ดจริง 5 ข้อและป้ายกำกับ (`Extend / Refactor / Replace / New`):

| ระบบ / ไฟล์ | 1. มีแล้ว? | 2. ใช้ได้จริง? | 3. แค่ UI หรือมี Logic? | 4. ลง Save? | 5. เชื่อม Quest/Reward/Prog? | ป้ายกำกับ & หลักฐานอ้างอิง |
|---|---|---|---|---|---|---|
| **Dungeon Definitions (`src/data/dungeons.json`)** | มี (`5` แห่ง) | `INCOMPLETE` (4 stages + 2 bursts ครบ แต่พิกัด/bounds ซ้ำกันทุกด่าน) | Data + อ่านจริงใน `DungeonSystem` | เก็บ clear ใน `questProgress` | เชื่อม Coins/XP/Tokens/Codex | **`Extend`** — เพิ่ม `mapKey`, `difficultyTiers`, `stageMechanics`, `lootTableId`, แยก mini-boss `kind` |
| **Dungeon Engine & Scene (`DungeonSystem.ts`, `DungeonScene.ts`)** | มี (`212L` + `716L`) | `INCOMPLETE` (เล่นจบได้ แต่ใช้แมป Crypt เดียว, AI นิ่ง, solo `1`, ach ฮาร์ดโค้ด) | Logic อยู่ใน `DungeonScene.ts` (ผูก Phaser) | **`BROKEN`** (`SaveManager.ts:537` ลบ `clearedDungeons`) | เชื่อม `scatter-crypt-clear` ทุกด่าน (`DungeonSystem.ts:185`) | **`Refactor + Extend`** — แยก `DungeonInstanceEngine` Pure TS (`R4`), โหลดแมป/AI/Checkpoint จริง |
| **Dungeon Overlays (`DungeonOverlayView.ts`, `FellowPartyModalView.ts`)** | มี (`261L` + `535L`) | `INCOMPLETE` (Burst/Debrief/Party ทำงานได้ แต่ชื่อ Crypt ตายตัว + ลัด Lv.1 ได้ + PDPA ทับปุ่ม) | UI + EventBus | — | แสดง Pity ของ Crypt อย่างเดียว | **`Extend + Fix`** — ใช้ชื่อดันเจี้ยนจริง, แสดง Summary 4 แกน, บังคับ Level/Ready Gate |
| **Equipment & Items (`EquipmentSystem.ts`, `items.json`, `shops.json`, `recipes.json`)** | มี (`31` items, `10` slots, `7` shops, `5` recipes) | `WORKING` (Paper-Doll + stats จริง) | Logic + UI (`CharacterGearModalView.ts`) | `WORKING` (`equippedSlots`, `inventory`, `dutyTokens`) | เชื่อมเควสต์/คราฟต์/ร้านค้า; ขาด `rarity`, `set`, monster drop mats | **`Extend`** — กู้คืน `rarity` จาก `legacy/content.ts:6`, เพิ่ม `set.*`, เพิ่มวัสดุ 5+ ชนิด, Upgrade 0% แตก |
| **Fellow & Party Co-op (`FellowSystem.ts`, `MultiplayerClient.ts`, `PdpaSafetySystem.ts`)** | มี (`3` AI Fellows, Offline Sandbox, PDPA) | `INCOMPLETE` (AI ฮีล/ยิงได้ แต่เดินติดกำแพง; Co-op เป็น Sandbox) | Logic + UI | `WORKING` (`activeFellowIds`, `pdpa`, `mutedPlayers`) | แจก scaling `1` คงที่ (`DungeonScene:328`) | **`Extend`** — ใช้ `IActorController` เดียวกัน, เพิ่ม Co-op Ready/Teleport/Sync |
| **Weekly Mutator / Difficulty / Loot Tables** | `MISSING` | ยังไม่มี | — | ยังไม่มี field ใน `ProfileV8` | ยังไม่เชื่อม | **`New`** (เก็บเป็น data JSON ใหม่ + รอ Save Migration รอบถัดไป) |

---

## 1. Reconciliation: `NEXT_DUNGEON_DESIGN.md` vs Real `dungeons.json` (§15.1)

จากการตรวจ `src/data/dungeons.json`, `src/data/zones.json`, `src/data/items.json` และ `docs/NEXT_DUNGEON_DESIGN.md` พบชื่อและระดับเลเวลที่คลาดเคลื่อนกัน จึงยึด **Data ปัจจุบันใน Repo เป็น Source of Truth** และสร้างตาราง Reconciliation ด้านล่าง (ห้ามเปลี่ยน ID เดิม หรือสร้างดันเจี้ยนซ้ำ):

| # | ชื่อเดิมใน `docs/NEXT_DUNGEON_DESIGN.md` | ID จริงใน `src/data/dungeons.json` *(Canonical)* | ชื่อจริง TH / EN ใน `dungeons.json` | `minLevel` เดิม -> จริง | Zone ทางเข้าจริง (`zones.json` / Maps) | Mini-Boss ใน `dungeons.json` -> Canonical (`#6` / `#19`) | Main Boss (`dungeons.json`) |
|---:|---|---|---|---:|---|---|---|
| 1 | `Scatter Phantom Crypt` (`คลังรังสีกระเจิง`) | **`dungeon.scatter_crypt`** | คลังรังสีกระเจิง (`Scatter Phantom Crypt`) | `12` -> **`12`** | `zone_garden` (`garden-rift-gate` `288,304`) | `boss.fog_wraith` (*Foggy Grid Wraith*) | `boss.lord_scatter` |
| 2 | `Helix Contrast Vortex` (`อุโมงค์เกลียวทมิฬ`) | **`dungeon.helix_vortex`** | วงแหวนสแกนเกลียว (`Helix Vortex · CT`) | `28` -> **`25`** | `zone_ward_ct` (`warp-ct-dungeon` `432,144`) | `ct-mini-wraith` (`kind: boss.fog_wraith`) -> **`boss.osmolar_slime`** *(Ring / Osmolar Wraith)* | `boss.dr_dose_creep` |
| 3 | `Zone IV Magnetic Maze` (`เขาวงกตแม่เหล็ก`) | **`dungeon.tesla_quench`** | อุโมงค์แม่เหล็ก 3.0T (`Tesla Quench · MRI`) | `45` -> **`35`** | `zone_ward_mri` (`warp-mri-dungeon` `432,144`) | `mri-mini-wraith` (`kind: boss.fog_wraith`) -> **`boss.cryo_wisp`** *(9-Gauss / Cryo Wraith)* | `boss.tesla_poltergeist` |
| 4 | `LINAC Isocenter Fortress` (`ป้อมปราการไอโซเซ็นเตอร์`) | **`dungeon.bunker_isocenter`** | บังเกอร์ศูนย์เลเซอร์ (`Bunker Isocenter · RT`) | `65` -> **`55`** | `zone_ward_rt` (`warp-rt-dungeon` `432,144`) | `rt-mini-wraith` (`kind: boss.fog_wraith`) -> **`boss.laser_golem`** *(Couch Drift / Laser Sentinel)* | `boss.phantom_linac` |
| 5 | `Hot Lab Isotope Vault` (`ห้องตะกั่วไอโซโทป`) | **`dungeon.isotope_vault`** | ห้องนิรภัยไอโซโทป (`Isotope Vault · PET/NucMed`) | `80` -> **`62`** | `zone_ward_nucmed` (`warp-nuc-dungeon` `432,144`) | `nuc-mini-wraith` (`kind: boss.fog_wraith`) -> **`boss.glucose_shade`** *(Attenuation / Glucose Shade)* | `boss.halflife_chimera` |

**การ Reconcile ไอเทม/โทเคนจาก `NEXT_DUNGEON_DESIGN.md` สู่ `items.json`:**
- `token_duty_silver` / `token_duty_gold` (ใน doc เก่า) -> ใช้ `profile.dutyTokens` (`DungeonSystem.ts:172`) และ `token-qa-seal` (`items.json:289`) ที่มีอยู่จริงเป็นสกุลแลกหลัก
- `recipe.alara_apron_plus`, `item.collimator_lens`, `item.card_*` (ใน doc เก่า) -> ใช้ ID จริงใน `recipes.json:3` (`recipe.alara_apron_plus` -> `apron-alara-plus`), `items.json:259` (`mat-quartz-lens`), `items.json:135` (`tool-collimator-pointer`), และ `items.json:299–362` (`card-scattered-photon`, `card-dose-creep`, `card-tesla-poltergeist`, `card-isocenter`, `card-halflife-chimera`)

---

## 2. Five Distinct Dungeons Master Specification (§15.2–15.3)

> **กฎ Zero-Cloning (แก้ `BUG-C04`):** ห้ามทุกดันเจี้ยนโหลด `dungeon_scatter_crypt.json` หรือย้อมพื้น `0x6b7fa8` เหมือนกันอีกต่อไป แต่ละดันเจี้ยนต้องมีไฟล์แผนที่ Tiled (`src/data/maps/dungeon_*.json`), Tileset/Environment เฉพาะ, ขนาดแผนที่, รูปทรงห้องต่อ Stage, พิกัด Spawn และกลไกการเล่นที่ใช้สกิล/ตำแหน่งจริงที่แตกต่างกัน 100%

### 2.1 Dungeon #1: `dungeon.scatter_crypt` — คลังรังสีกระเจิง (`Scatter Phantom Crypt`) **[MVP · IMPLEMENT-READY]**

- **ตัวตน & แนวคิดคลินิก (`src.combat.rad.iaea-radiography`, `src.reg.iaea-gsr3`, `src.rad.aapm-tg116`, `src.combat.rad.radiologyinfo-xray`):** โถงห้องเอกซเรย์มิติจำลองที่ความผิดพลาดจาก **Compton Scatter**, **Quantum Mottle**, **Grid Cutoff** และ **Radiopaque Artifacts** ก่อตัวเป็นมอนสเตอร์; สอนการบีบ Collimation เพื่อลด scatter โดยตรง (ไม่ใช่การ crop หลังถ่าย), กฎ `15% kVp` (`+15% kVp ↔ ÷2 mAs`), การจัดท่า Chest PA (ห่อไหล่หลบ Scapula), และระยะห่าง/มุมตั้งฉาก `>= 2m / 90°`
- **Palette Ramp (`radtech.palette.json`):** `#141A33` (ink_deep) → `#10214E` / `#1B3675` (พื้นหินโถงมืด-กรมท่า) → `#5A6580` / `#3F485F` (แท่น Bucky & กำแพงตะกั่ว) → `#5FB5FF` / `#D9FBFF` (ลำแสง Collimator) → `#EF4D65` / `#FFD447` (วง Scatter & Trefoil hazard)
- **Tileset & Audio:**
  - Tileset: `tileset_crypt_xray` (ต่อยอด `hospital-tiles` + props ใหม่ใน `dungeon-crypt-env`: Bucky Stand, Darkroom Safe-Light, Collimator Shutter Gate, Lead Shield Wall; `16×16` extruded `margin=1, spacing=2`)
  - Ambience/BGM: เสียงพัดลมหลอดเอกซเรย์เบา ๆ + Hum คอนโซล + Pulse จังหวะ `105 BPM` เร่งเป็น `125 BPM` ใน Stage 4 (`audio-design` combat bus + ducking `-6 dB` ตอนเปิด Clinical Burst Modal)
- **ทางเข้า & Gate (แก้ไขจาก Audit):**
  - Zone: `zone_garden` (`src/data/maps/zone_garden.json`, warp `garden-rift-gate` @ `(288, 304)`) และ Party Board (`zone_guild_hall` / `KeyP` **ต้องตรวจ Gate เดียวกัน ห้ามข้าม Lv.1!**)
  - Gate: `minLevel: 12` (แนะนำผ่าน `q2-chest-pa` เพื่อรู้จัก DI/Collimation แต่ไม่ hard-lock หากเก็บ Lv.12 จากเคส/เควสต์อื่น); Party `1–4` คน (Solo ใช้ AI Fellows 1–3 คน)
- **แผนที่ Tiled (`src/data/maps/dungeon_scatter_crypt.json` — ปรับขนาดจาก `58×18` เป็น `68×22` tiles = `1088×352 px`):**
  - Layers: `Ground`, `Decor`, `Collision`, `Above`, `Objects` (`spawn`, `stage_gate`, `hazard_emitter`, `interact_switch`, `checkpoint`, `chest_spawn`, `warp`)
  - Nav Grid: `GridPathfinder` `16×16` tiles, ทางเดินขั้นต่ำกว้าง `3 tiles (48 px)` สำหรับผู้เล่น+AI Fellows เดินอ้อมเสาไม่ติดคอขวด

#### ผัง ASCII ต่อ Stage (`dungeon.scatter_crypt`, `68×22` Tiles)
```text
[Stage 1: Darkroom Entry (tx 1..15)] -> [Stage 2: Grid & Collimation Maze (tx 17..33)] -> [Stage 3: Foggy Grid Hall (tx 35..49)] -> [Stage 4: Central X-Ray Arena (tx 51..66)]
┌───────────────────────────┐   ┌───────────────────────────────┐   ┌─────────────────────────┐   ┌─────────────────────────────────┐
│######## DARKROOM #########│   │######### GRID MAZE ###########│   │###### MINI-BOSS ########│   │####### BOSS: LORD SCATTER #####│
│# [Spawn]     (M1:Slime)  #│   │#  [Wall]   [Shutter Switch A] #│   │# [Lead]        [Lead]   #│   │#   [Pillar]        [Pillar]   #│
│# (4,11)       (11,7)     #│   │#   ██   (B1:Bat)    ██        #│   │#  ██   (Wraith)   ██    #│   │#    ██      [BOSS]    ██      #│
│# [Safe]  ==>             G1══>│#   ==  [Wide Beam Lane]   G2══>│══>│#       (42,11)         G3══>│══>│#  [Cover]   (59,11)  [Cover]  #│
│# [Light]     (M2:Mimic)  #│   │#   ██   (B2:Bat)    ██        #│   │# [Bucky]      [Bucky]   #│   │#    ██    [Chest Spot] ██     #│
│#              (12,15)    #│   │#  [Wall]   [Shutter Switch B] #│   │#   [Checkpoint #3]      #│   │#  [90° Safe Angle Zones]      #│
└───────────────────────────┘   └───────────────────────────────┘   └─────────────────────────┘   └─────────────────────────────────┘
```

#### รายละเอียด Implement-Ready ของแต่ละ Stage (`dungeon.scatter_crypt`)
| Stage ID | Encounter ID |Bounds (px) & Checkpoint | ศัตรู (`enemy.*` / `boss.*`) & จำนวน (Normal) | กลไกเฉพาะของ Stage (ต่างกันจริง!) | `fx.*` ที่ใช้ (`#6`) | Learning Objective (`src.*`) |
|---|---|---|---|---|---|---|
| `stage.crypt.1_darkroom` | `enc.crypt.s1_entry` | `x: 16..240`, `cp: (48,176)` | `enemy.mottle_slime` (`HP 60`, `(176,112)`), `enemy.artifact_mimic` (`HP 75`, `(192,240)`), `enemy.collimator_drone` (`HP 55`, `(208,160)`) | **Darkroom Warm-up:** `Mottle Slime` ยิงลูก grain ช้า (สอนเดินหลบ/พื้นฐาน), `Artifact Mimic` ซ่อนตัวเป็นกล่องก่อนพุ่งชาร์จเส้นตรง (สอนอ่าน Line Telegraph) | `fx.dungeon.prop.spawn_portal`, `fx.enemy.slime.mottle_shot`, `fx.enemy.mimic.artifact_dash`, `fx.telegraph.dungeon.line_beam` | เข้าใจ Quantum Mottle (`src.rad.aapm-tg116`) และ Radiopaque Artifact (`src.combat.rad.radiologyinfo-xray`) |
| `stage.crypt.2_grid_maze` | `enc.crypt.s2_collimator_puzzle` | `x: 272..528`, `cp: (288,176)` | `enemy.scatter_bat` ×2 (`HP 80`, `(416,112)` & `(416,240)`), `enemy.collimator_drone` ×1 (`HP 60`, `(464,176)`) | **Collimation Shutter Puzzle + 90° Cone:** มีม่านรังสีกว้าง `Primary Fog` พาดกลางห้องทำ DOT `4/tick`; ผู้เล่น/เพื่อนต้อง **เหยียบหรือยิงสวิตช์ Shutter A & B** (หรือกด `pos-rotation-snap` / `xr-scatter-buster` ใส่ Shutter) เพื่อบีบใบมีดให้แคบลง ปิดโซน Fog + เปิดประตู `G2` | `fx.enemy.bat.compton_cone`, `fx.telegraph.dungeon.scatter_cone90`, `fx.skill.xray.collimator_ray`, `fx.dungeon.prop.chamber_gate` | พิสูจน์ว่า Physical Collimation ลดปริมาตรและ Compton Scatter จริง (`src.combat.rad.iaea-radiography`) |
| `stage.crypt.3_fog_wraith` | `enc.crypt.s3_miniboss` | `x: 560..784`, `cp: (576,176)` | `boss.fog_wraith` (`HP 190`, `(672,176)`) + `enemy.lead_baffle_golem` (`HP 110`, `(624,112)`) | **Grid Cutoff Mechanics:** `Foggy Grid Wraith` กางบาเรียหมอกลดดาเมจจากด้านข้าง/ระยะไกล (`-50%` DMG) จนกว่าผู้เล่นจะจัดตำแหน่งยิงตรงแนว Bucky Axis (หรือใช้ `pos-scapula-cue` / `rp-alara-bonus` ทำลายเกราะหมอก) | `fx.boss.fog_wraith.grid_cutoff`, `fx.telegraph.dungeon.scatter_circle`, `fx.skill.xray.scapula_strike`, `fx.status.actor.stunned` | เข้าใจ Grid Cutoff (misalignment/upside-down grid) vs Contrast (`src.combat.rad.iaea-radiography`) |
| `stage.crypt.4_lord_scatter` | `enc.crypt.s4_boss` | `x: 816..1056`, `cp: (832,176)` | `boss.lord_scatter` (`HP 340`, `(944,176)`) + Summon Phase 2 `enemy.scatter_bat` ×1 | **3-Phase Boss + 2 Clinical Bursts (`dungeons.json:48-90`):**<br>- P1 (`100–70%`): ยิง `90° Scatter Cone` + วง `scatter_circle` (Radius `26px`, 1.2s)<br>- `70%`: `burst-15pct` (+15% kVp ÷2 mAs) -> ถูก = Stun `2.4s` + Counter Window (`1.5×` DMG); ผิด = `Repeat Dose Shockwave` (`-28` Shield, ลดโจทย์ช่วยจำ)<br>- P2 (`70–30%`): หมุนปล่อย `Scatter Nova` + เรียก `scatter_bat` 1 ตัว, มีเสา **Lead Cover** 2 ต้นให้หลบหลังเสา/90°<br>- `30%`: `burst-positioning` (Chest PA Scapula & `>=2m 90°`) -> P3 (`30–0%`): `Enrage` ลด CD ลง 20% แต่เปิดจุดอ่อนหลังใช้ `Scatter Nova` | `fx.boss.lord_scatter.scatter_nova`, `fx.boss.lord_scatter.barrier_raise`, `fx.boss.lord_scatter.barrier_shatter`, `fx.boss.lord_scatter.repeat_shockwave`, `fx.telegraph.dungeon.boss_barrier_ring`, `fx.dungeon.loot.chest_open` | ประยุกต์กฎ 15% kVp, ท่า Chest PA, และ ALARA `Time·Distance·Shielding` (`src.pos.bontrager-11`, `src.reg.oap-2561`) |

- **Asset List (`dungeon.scatter_crypt`) & Complexity:**
  - **Reuse:** `hospital-tiles`, `dungeon-crypt` (ปรับ pivot `(0.5,1)` สำหรับมอน/บอส), `fx-combat-common`, `fx-crypt-pack` (`Batch 1` ใน `#6`).
  - **New:** แผนที่ `dungeon_scatter_crypt.json` (`68×22`), Props `bucky-stand`, `collimator-shutter`, `lead-pillar`, สไปรต์ใหม่ `enemy-lead-baffle-golem` (`32×32`) & `enemy-collimator-drone` (`32×32`) ตาม Art Checklist 51 สี.
  - **Complexity:** **`M`** — จุดยากคือย้าย `DungeonScene` มารัน Simulation จาก Pure TS Engine + จัดทำ Puzzle Shutter A/B และ Pillar Line-of-Sight check บน `GridPathfinder`.

---

### 2.2 Dungeon #2: `dungeon.helix_vortex` — วงแหวนสแกนเกลียว (`Helix Vortex · CT`) `[LATER-DETAIL]`

- **ตัวตน & แนวคิดคลินิก (`src.combat.rad.iaea-ct`, `src.combat.rad.ct-artifacts-rg`, `src.combat.rad.imagewisely-ct-creep`, `src.rad.acr-contrast`, `src.rad.icrp-135`, `cr.combat.01`, `cr.combat.06`):** โรงสแกนวงแหวนหมุนความเร็วสูงจำลอง CT 640-Slice ที่ **Helical Pitch**, **Metal Streak**, **Ring Artifact**, **Contrast Extravasation** และ **CT Protocol/Image/Phase Creep** ก่อตัวเป็นภัยคุกคาม
- **Palette Ramp:** `#141A33` → `#10214E` / `#1B3675` (โครง Gantry) → `#D3DDF0` / `#9EB0D1` (วงแหวนสแกนโลหะขาว-เทา) → `#52CFFF` / `#5FB5FF` (ลำแสง Fan-Beam) → `#FFC94A` / `#EF4D65` (สัญญาณเตือน DRL Exceedance)
- **Tileset & Audio:** Tileset ใหม่ `tileset_helix_ct` (พื้นทางเดินโค้ง Gantry Slip-Ring, รางเตียง CT Table, ท่อสารทึบรังสี, จอ HU Window/Level); Ambience เสียง Gantry หมุนสม่ำเสมอ + Beep อัตราฉีด Injector (`120–132 BPM`)
- **ทางเข้า & Gate:** `zone_ward_ct` (`warp-ct-dungeon` @ `(432, 144)`, เปิดประตูจาก `zone_lobby` ที่ `minLevel: 25`, แนะนำ Spec CT Lv.25+); Party `1–4` คน
- **แผนที่ (`src/data/maps/dungeon_helix_vortex.json`, `64×24` tiles, Nav grid `3-tile` min lanes):**
```text
[S1: eGFR Checkpoint] -> [S2: Helical Pitch Corridor] -> [S3: Ring Artifact Core] -> [S4: 640-Slice Gantry Boss]
┌──────────────────┐   ┌─────────────────────────┐   ┌───────────────────────┐   ┌───────────────────────────────┐
│ [Spawn] (Slime)  │   │ <== Sweeping Fan-Beam   │   │  ╭─ Ring Turret ─╮    │   │   ╭──── Gantry Ring ────╮     │
│ [eGFR Console] ══>   │  (Bat)  [Pitch Switch] ══>  │  │ (Osmolar Slime)│   ══>  │   │  [Dr. Dose-Creep]     │     │
│         (Mimic)  │   │  [Safe Window Alcoves]  │   │  ╰─ 0 HU Pad ────╯    │   │   │  [DRL Gauge] [ATCM]   │     │
└──────────────────┘   └─────────────────────────┘   └───────────────────────┘   └───────────────────────────────┘
```
- **Stages, Enemies & Mechanics:**
  - `stage.helix.1_egfr_gate` (`enc.helix.s1_egfr`): `enemy.streak_slime`, `enemy.bolus_mimic` — ต้องตรวจ eGFR Terminal (`eGFR < 30` ต้องหยุด Injector Valve) เพื่อปลดบาเรียลดดาเมจ Contrast
  - `stage.helix.2_pitch_corridor` (`enc.helix.s2_pitch_wave`): `enemy.fan_beam_bat` ×2, `enemy.extravasation_ooze` — ลำแสง Fan-Beam กวาดเป็นรอบ ต้องคุมสวิตช์ปรับ **Pitch** (Pitch สูงเดินหลบพ้นเร็วขึ้นแต่พื้นมีจุด Windmill/Noise ให้คอยสลาย) + ล้างบ่อ Extravasation (`ct-extravasation-aid` / `eff.ct.osmolar_purge`)
  - `stage.helix.3_osmolar_slime` (`enc.helix.s3_miniboss`): `boss.osmolar_slime` — สร้าง Ring Artifact วงกลมซ้อนรอบห้อง ต้องยืนในโซน `0 HU Water Calibration` หรือใช้สกิลล้าง/ผลักเพื่อหยุด Ring resonance (`fx.boss.osmolar_slime.pressure_wave`)
  - `stage.helix.4_dr_dose_creep` (`enc.helix.s4_boss`): `boss.dr_dose_creep` (`HP 360..480` `[HYPOTHESIS]`) + `ct-burst-egfr` (`70%`) + `ct-burst-drl` (`30%`) — มีเกจ **DRL / Scan Length Creep** ค่อย ๆ เพิ่มถ้าไม่สลับ ATCM / ปิดเฟสเกินจำเป็น (`fx.boss.dose_creep.helix_barrage`, `fx.skill.ct.helix_sweep`, `fx.skill.ct.bolus_lock`, `fx.skill.ct.osmolar_purge`, `fx.skill.ct.bismuth_shield`, `fx.skill.ct.iterative_burst`). *หมายเหตุ `cr.combat.01`: ระบุชัดใน Tooltip/Codex ถึงความต่างระหว่าง DR Dose Creep vs CT Image/Phase Creep*
- **Rewards:** Base `240` Coins, `650` XP, `3` Duty Tokens, `item.mat.ct_core`, `card-dose-creep`, `set.helical_protocol` pieces, `item.trophy.helix_vortex`.
- **Assets & Complexity:** `New` (`tileset_helix_ct`, `dungeon_helix_vortex.json`, `enemy-extravasation-ooze`, `boss-osmolar-slime`, `fx-ct-pack` Batch 2); Complexity **`L`** (Moving Helical Beam Sweep + DRL/Pitch Stage State).

---

### 2.3 Dungeon #3: `dungeon.tesla_quench` — อุโมงค์แม่เหล็ก 3.0T (`Tesla Quench · MRI`) `[LATER-DETAIL]`

- **ตัวตน & แนวคิดคลินิก (`src.combat.rad.acr-mr-2024`, `src.combat.rad.mri-artifacts-rg`, `src.rad.acr-mr-safety`, `cr.combat.03`, `cr.combat.09`):** ห้องแม่เหล็ก 3.0 Tesla ที่เปิดสนาม $B_0$ ตลอด 24 ชม. แบ่งแนว **ACR Zone I–IV** และเส้นขอบเขต **9-Gauss (เดิม 5-Gauss)** ป้องกัน Missile/Projectile Effect, การรั่วของ RF Cage (Zipper Artifact), ความร้อน **SAR**, และอันตรายจากการระเหยของฮีเลียมเมื่อ Quench
- **Palette Ramp:** `#141A33` → `#10214E` / `#2566D4` (พื้น Zone III/IV น้ำเงินเข้มตัดเส้นเหลือง-แดง) → `#88C8FF` / `#D9FBFF` (เส้นฟลักซ์แม่เหล็ก & ไอเย็น Cryo) → `#FFD447` (ป้าย Zone IV Interlock) → `#EF4D65` (ความร้อน SAR / Ferro pull)
- **Tileset & Audio:** Tileset ใหม่ `tileset_mri_zone` (ประตู RF Copper Latch, เส้นขอบเขต 9-Gauss บนพื้น, อุโมงค์ Cryo Bore 3.0T, ตู้คัดกรอง MR-Safe/Unsafe); Ambience เสียงจังหวะ Gradient Knock (`110 BPM`) + Cryo Compressor pulse
- **ทางเข้า & Gate:** `zone_ward_mri` (`warp-mri-dungeon` @ `(432, 144)`, `minLevel: 35`); Party `1–4` คน; ระบบตรวจ **Pre-Entry Screening Check** (คำเตือนเชิงสัญลักษณ์เมื่อพกไอเทมแนว Ferrous ให้ฝากล็อกเกอร์เสมือนก่อนเข้า Zone IV — ไม่ทำลายของ)
- **แผนที่ (`src/data/maps/dungeon_tesla_quench.json`, `60×26` tiles — ทรงวงกลมศูนย์กลาง B0 Bore + ห้อง Airlock):**
```text
[S1: Zone II-III Metal Lock] -> [S2: Faraday RF & SAR Maze] -> [S3: Cryo Boil-off Core] -> [S4: 3.0T Bore Sanctuary]
┌────────────────────┐   ┌────────────────────────────┐   ┌─────────────────────┐   ┌───────────────────────────┐
│ [Zone II Airlock]  │   │ [RF Door A]   [RF Door B]  │   │  * Cryo Vent Pipe * │   │   ╔═════ 3.0T BORE ═════╗ │
│ (Ferro Imp x2)   ══>   │ (Zipper Bat)  (Shrapnel)  ══>  │   (Cryo Wisp)      ══>  │   ║  [Tesla Poltergeist]  ║ │
│ [MR-Safe Cart]     │   │  ~~ SAR Heat Tiles ~~      │   │  [O2 Sensor Safe]   │   │   ║  <-- 9-Gauss Pull --> ║ │
└────────────────────┘   └────────────────────────────┘   └─────────────────────┘   └───────────────────────────┘
```
- **Stages, Enemies & Mechanics:**
  - `stage.tesla.1_zone_gate` (`enc.tesla.s1_metal_gate`): `enemy.ferro_imp` ×2 — ประตู Zone III ปิดจนกว่าจะล่อ/ขัดจังหวะ `Ferro Imp` ไม่ให้ดูดวัตถุโลหะเข้าเสากลาง (`fx.enemy.imp.ferro_pull`)
  - `stage.tesla.2_faraday_sar` (`enc.tesla.s2_faraday_wave`): `enemy.zipper_bat`, `enemy.shrapnel_mimic` — ประตู RF เปิดแง้มทำให้เกิดคลื่น Zipper Interference จนกว่าทีมจะปิดสลัก RF Doors 2 บาน + ระบายความร้อนบนพื้นด้วย `mri-cryo-coolant` (`status.player.sar_burn`)
  - `stage.tesla.3_cryo_wisp` (`enc.tesla.s3_miniboss`): `boss.cryo_wisp` — ปล่อยวงไอเย็น Boil-off (`fx.boss.cryo_wisp.boiloff_ring`) + ดีบัฟ `status.player.chilled`; ต้องยืนใกล้เสา O2 Monitor Safe Zone หรือใช้ `mri-quench-wall`
  - `stage.tesla.4_tesla_poltergeist` (`enc.tesla.s4_boss`): `boss.tesla_poltergeist` (`HP 420..560` `[HYPOTHESIS]`) + `mri-burst-zone4` (`70%`) + `mri-burst-quench` (`30%`) — มีแรงดึงเข้าหาศูนย์กลาง B0 (ต้องกด `triage_dash` หรือ `mri-gauss-shield` ต้าน) และ Quench Exhaust wave (`fx.boss.tesla.magnetic_pulse`, `fx.skill.mri.gauss_shield`, `fx.skill.mri.larmor_pulse`, `fx.skill.mri.cryo_cool`)
- **Rewards:** Base `300` Coins, `850` XP, `4` Duty Tokens, `item.mat.magnet_core`, `item.mat.magnetic_fragment`, `card-tesla-poltergeist`, `set.quench_warden`, `item.trophy.tesla_quench`.
- **Assets & Complexity:** `New` (`tileset_mri_zone`, `dungeon_tesla_quench.json`, `boss-cryo-wisp`, `fx-mri-pack` Batch 2); Complexity **`L`** (Radial Pull/Push Vector Force + Dual Status `sar_burn`/`chilled`).

---

### 2.4 Dungeon #4: `dungeon.bunker_isocenter` — บังเกอร์ศูนย์เลเซอร์ (`Bunker Isocenter · RT`) `[LATER-DETAIL]`

- **ตัวตน & แนวคิดคลินิก (`src.combat.rad.iaea-srs47`, `src.combat.rad.radiologyinfo-rt`, `src.rad.aapm-tg142-198-179`, `src.rad.icru-rt`, `cr.combat.07`):** บังเกอร์คอนกรีตหนา 6–10 MV LINAC ที่มี **Maze ทางเข้า**, **±2 mm Room Laser Alignment (AAPM TG-142)**, **CBCT IGRT Verification**, **Immobilization**, และการรวมลำแสงหลายมุมเข้าสู่ **PTV Isocenter** โดยไม่ทำร้าย **OAR (Organ at Risk)**
- **Palette Ramp:** `#141A33` → `#243056` / `#3F485F` (คอนกรีตบังเกอร์หนัก) → `#F3F6FC` / `#BAC7DF` (หัว LINAC Gantry) → `#EF4D65` / `#FFD447` (เลเซอร์เส้นตัด ±2mm & OAR Alert) → `#4CE08A` (จุดตัด Isocenter แม่นยำ)
- **Tileset & Audio:** Tileset ใหม่ `tileset_bunker_rt` (ทางเข้า Maze กำแพงหนา, แท่น Treatment Couch 6-DoF, จอ DVH/OAR Monitor, เส้นกริด Isocenter บนพื้น); Ambience เสียง LINAC Modulator hum + สัญญาณ Beam-On interlock chime
- **ทางเข้า & Gate:** `zone_ward_rt` (`warp-rt-dungeon` @ `(432, 144)`, `minLevel: 55`); Party `1–4` คน
- **แผนที่ (`src/data/maps/dungeon_bunker_isocenter.json`, `72×22` tiles — มีทางคดเคี้ยว Maze Entry เหมือน Bunker จริง!):**
```text
[S1: Maze & ±2mm Laser QA] -> [S2: IMRT & OAR Sanctuary] -> [S3: Couch Drift Sentinel] -> [S4: LINAC Isocenter Core]
┌────────────────────┐   ┌───────────────────────────┐   ┌───────────────────────┐   ┌───────────────────────────────┐
│ [Maze Wall ████]   │   │  [OAR Cord Shield Node]   │   │   [6-DoF Couch]       │   │     ╭── Rotating Gantry ──╮   │
│ [Spawn] ═╗         │   │  (Penumbra)   (Shift)     │   │    (Laser Golem)     ══>  │     │    [Phantom LINAC]    │   │
│          ╚═>(Imp) ══>  │   [MLC Tank]   [OAR Core]═>   │   [Laser Align ±2mm]  │   │     │   [Isocenter Cross]   │   │
│ [Laser X/Y Switch] │   │  (Don't hit OAR!)         │   │                       │   │     ╰─── (360° Arc) ──────╯   │
└────────────────────┘   └───────────────────────────┘   └───────────────────────┘   └───────────────────────────────┘
```
- **Stages, Enemies & Mechanics:**
  - `stage.bunker.1_laser_qa` (`enc.bunker.s1_laser_sync`): `enemy.offset_slime`, `enemy.misaligned_laser` — เส้นเลเซอร์กวาดแบบเบี้ยว `±4mm`; ต้องเหยียบ/ยิง Node ปรับ X & Y ให้ตัดกันตรงจุด Isocenter (`±2mm`) เพื่อปลดล็อกประตู
  - `stage.bunker.2_imrt_oar` (`enc.bunker.s2_oar_defense`): `enemy.mlc_baffle_tank`, `enemy.penumbra_bat`, `enemy.misaligned_laser` — มีแกน **OAR Protect Core (Spinal Cord Proxy)** อยู่กลางห้อง หากบีบลำแสงพลาดหรือลาก AoE ศัตรูเข้าโดน OAR คะแนน ALARA ลดและบอสย่อยได้เกราะ -> สอนการใช้สกิลเฉพาะจุด (`rt-imrt-beamlet` / `rt-tungsten-wall` บัง OAR)
  - `stage.bunker.3_laser_golem` (`enc.bunker.s3_miniboss`): `boss.laser_golem` — ยิงเส้นเลเซอร์กวาดเส้นตรง (`fx.boss.laser_golem.beam_drift`), ต้องสลับจังหวะหลบและโต้กลับเมื่อ Gantry หยุดพัก
  - `stage.bunker.4_phantom_linac` (`enc.bunker.s4_boss`): `boss.phantom_linac` (`HP 500..680` `[HYPOTHESIS]`) + `rt-burst-tg142` (`70%`) + `rt-burst-igrt` (`30%`) — หมุนหัว Gantry 360° VMAT Arc (`fx.boss.linac.arc_sweep`), มีจังหวะรวมแสง **Isocenter Convergence** (`cr.combat.07`: ยึดคำว่า Photon Isocenter Convergence แยกจาก Proton Bragg Peak!)
- **Rewards:** Base `380` Coins, `1,100` XP, `5` Duty Tokens, `item.mat.isocenter_crystal`, `card-isocenter`, `set.isocenter_vanguard`, `item.trophy.bunker_isocenter`.
- **Assets & Complexity:** `New` (`tileset_bunker_rt`, `dungeon_bunker_isocenter.json`, `enemy-misaligned-laser`, `boss-laser-golem`, `fx-rt-pack` Batch 3); Complexity **`XL`** (Rotating Arc Line-Collision + Ally/OAR Friendly-Fire Protection Guard + Dual-Switch Laser Sync).

---

### 2.5 Dungeon #5: `dungeon.isotope_vault` — ห้องนิรภัยไอโซโทป (`Isotope Vault · PET/NucMed`) `[LATER-DETAIL]`

- **ตัวตน & แนวคิดคลินิก (`src.combat.rad.iaea-pet-ct`, `src.combat.rad.eanm-fdg-pet`, `src.combat.rad.iaea-halflife`, `src.rad.snmmi-pet`, `cr.combat.02`, `cr.combat.05`, `cr.combat.08`):** โซน Hot Lab และห้องพักดูดซึม `18F-FDG` (`T1/2 = 109.7 min`) / `Tc-99m` (`T1/2 = 6.01 hr`) ที่ **โฟตอน 511 keV คู่ 180°** ทะลุทะลวงสูง ต้องใช้ **Tungsten L-Block/Syringe Shield**, หลัก **Time-Distance-Shielding**, การเตรียมผู้ป่วยงดอาหาร `4–6 ชม.` + พักอบอุ่น `60 นาที`, การป้องกัน **PET/CT Fusion Misregistration**, และการเก็บกู้การปนเปื้อน (**Spill Decontamination** จากขอบเข้าสู่กลาง)
- **Palette Ramp:** `#141A33` → `#10214E` / `#1B3675` (ผนังตะกั่ว-ทังสเตน Hot Lab) → `#317D47` / `#4CE08A` / `#84D96A` (แสง Tracer ไอโซโทป — ใช้ชุดเขียว master palette แทน Teal นอกจานสี) → `#FFD447` / `#E88E1F` (โซนเตือน Spill & Half-Life Clock) → `#EF4D65` (คู่ลำแสง 511 keV)
- **Tileset & Audio:** Tileset ใหม่ `tileset_vault_nucmed` (Fume Hood, Tungsten L-Block Shield Wall, Warm Uptake Lounge, PET/CT Dual-Ring Scanner, Spill Caution Tape); Ambience เสียง Geiger counter ติ๊กเบา ๆ เมื่อเข้าใกล้บ่อ Spill (ลดความถี่ลงเมื่อสกิล Cleanse ทำงาน) + Chime `116 BPM`
- **ทางเข้า & Gate:** `zone_ward_nucmed` (`warp-nuc-dungeon` @ `(432, 144)`, `minLevel: 62`); Party `1–4` คน
- **แผนที่ (`src/data/maps/dungeon_isotope_vault.json`, `68×24` tiles):**
```text
[S1: Hot Lab Fume Hood] -> [S2: 60-Min FDG Uptake Hall] -> [S3: Glucose & Attenuation] -> [S4: PET/CT Fusion Vault]
┌────────────────────┐   ┌──────────────────────────┐   ┌──────────────────────┐   ┌─────────────────────────────┐
│ [Spawn] [L-Block]  │   │ [Warm Pad]  (MuscleThief)│   │  ╭─ Atten. Mist ─╮   │   │  [CT Ring] <===> [PET Ring] │
│ (Spill)  ~~Puddle~~ ══>│ (511-Bat)   [Warm Pad]  ══>  │  │ (Glucose Shade)│  ══>  │    [Half-Life Chimera]      │
│ (Vial)  [Spill Kit]│   │  (Keep Calm & Warm!)     │   │  ╰────────────────╯   │   │  [Tungsten Cover Blocks]    │
└────────────────────┘   └──────────────────────────┘   └──────────────────────┘   └─────────────────────────────┘
```
- **Stages, Enemies & Mechanics:**
  - `stage.vault.1_hot_lab` (`enc.vault.s1_spill_ward`): `enemy.spill_slime`, `enemy.vial_imp` — ทิ้งบ่อปนเปื้อน `status.player.contaminated` ถ้าเหยียบต้องรีบล้างด้วย `nuc-spill-kit` หรือยืนหลัง **Tungsten L-Block Cover** (`cr.combat.08` — ไม่ใช้คำว่า Tungsten Apron!)
  - `stage.vault.2_uptake_hall` (`enc.vault.s2_uptake_escort`): `enemy.gamma_bat` (ยิง 180° คู่ตรงข้าม!), `enemy.muscle_thief_fdg` — มี **Warm Uptake Zones** 2 จุด ป้องกันการดูดพลังงาน FDG ที่ทำให้เกิด Brown Fat/Muscle artifact (`cr.combat.05`)
  - `stage.vault.3_glucose_shade` (`enc.vault.s3_miniboss`): `boss.glucose_shade` — ยิงสายดูดซับ (`fx.boss.glucose_shade.fdg_drain`) หากทีมวิ่งวนตลอดจะเพิ่มเกราะมัน; ต้องคุมจังหวะหยุด/ยิงจากจุดกำบัง
  - `stage.vault.4_halflife_chimera` (`enc.vault.s4_boss`): `boss.halflife_chimera` (`HP 580..780` `[HYPOTHESIS]`) + `nuc-burst-fdg` (`70%`) + `nuc-burst-alara` (`30%`) — ยิงลำแสงคู่ **Coincidence 511 keV 180°** (`fx.boss.chimera.gamma_511_beam`) และสลับโหมด `CT Attenuation` ↔ `PET Tracer` (`cr.combat.02`: นาฬิกา Half-Life แสดง exponential decay $A = A_0 e^{-\lambda t}$ เพื่อวางแผนรอบยิง โดยไม่แก้ค่า $T_{1/2}$ จริง)
- **Rewards:** Base `500` Coins, `1,500` XP, `6` Duty Tokens, `item.mat.isotope_vial_seal`, `card-halflife-chimera`, `set.tracer_alchemist`, `item.trophy.isotope_vault`.
- **Assets & Complexity:** `New` (`tileset_vault_nucmed`, `dungeon_isotope_vault.json`, `enemy-muscle-thief-fdg`, `boss-glucose-shade`, `fx-nuc-pack` Batch 3); Complexity **`XL`** (180° Coincidence Pair Raycasting + Puddle Decontamination Grid + Dual PET/CT Alignment Mechanic).

---

## 3. Difficulty System — 4 Tiers (`diff.normal` .. `diff.master`) (§15.4)

การเพิ่มระดับความยาก **ห้ามใช้การเพิ่ม HP ศัตรูอย่างเดียว** — ต้องเปลี่ยนพฤติกรรม AI, Pattern บอส, กลไก Stage, `affix.*` จาก `@combat-designer` (`#19`), และขีดขั้นต่ำของ Telegraph เพื่อความเป็นธรรมทาง Accessibility (`src.combat.eng.wcag-a11y`, `src.combat.eng.game-a11y-guidelines`):

| Difficulty ID | เงื่อนไขปลดล็อก (Per Dungeon) | Enemy HP / DMG Mult `[HYPOTHESIS]` | Telegraph Duration & **Min Floor** | New AI Behaviors, Boss Patterns & Stage Affixes (`affix.*`) | Reward Tier Multiplier |
|---|---|---:|---:|---|---|
| **`diff.normal`** *(มาตรฐาน)* | ผ่าน `minLevel` ของดันเจี้ยนนั้น | `1.00× HP` / `1.00× DMG` | `1,200 ms` (Boss `1,400 ms`) | AI พื้นฐาน 1 Pattern หลักต่อตัว, บอส 2 Clinical Bursts (`70%`, `30%`), ไม่มี Elite Affix | `1.00×` Coins/XP/Tokens, Rare Base Rate, First Clear Reward |
| **`diff.advanced`** *(ท้าทาย)* | ผ่าน `diff.normal` เกรด **`B` ขึ้นไป** | `1.30× HP` / `1.15× DMG` | `1,050 ms` (Boss `1,200 ms`) | มอนสเตอร์ Stage 2+3 สุ่มติด `1` Affix (`affix.collimated_armor` หรือ `affix.haste_drift`), `scatter_bat` ยิง **Double 90° Cone**, บอส P2 เริ่มเรียก Add พร้อมกัน | `1.25×` Coins/XP, `+1` Duty Token, Rare Rate `+3%`, Tier-2 Blueprints |
| **`diff.expert`** *(ผู้เชี่ยวชาญ)* | ผ่าน `diff.advanced` เกรด **`A` ขึ้นไป** | `1.65× HP` / `1.30× DMG` | `900 ms` (**Floor >= `850 ms`**) | Mini-Boss มี Soft Shield Check + Stage 2 Hazard เดินสลับช่อง, บอสเพิ่มท่า **Combo Pattern** (เช่น `Scatter Cone` ตามด้วย `90° Follow-up`), Clinical Burst ลดเวลาเหลือ `15s` | `1.55×` Coins/XP, `+2` Duty Tokens, Rare Rate `+6%`, Drop Set Epic |
| **`diff.master`** *(ปรมาจารย์)* | ผ่าน `diff.expert` เกรด **`S`** (2-4P หรือ Solo+AI ครบ) | `2.00× HP` / `1.45× DMG` | **`750 ms` HARD FLOOR** *(ห้ามต่ำกว่านี้!)* | ศัตรู Elite มี `2` Affixes (`affix.scatter_aura` + `affix.artifact_cloak`), บอส Phase 3 (`<30%`) เปิด **ALARA Perfection Window** (โดน <= 1 hit เพื่อแตกเกราะเสริม) + เปลี่ยนตำแหน่ง Cover/Switch | `2.00×` Coins/XP, `+3` Duty Tokens + `1 token-qa-seal`, Guaranteed Epic Material + Aura Title Unlock |

> [!NOTE]
> **Telegraph Minimum Floor Validation (`[HYPOTHESIS]`):** ล็อกเพดานต่ำสุดที่ `750 ms` ใน `diff.master` (อ้างอิงเวลาปฏิกิริยา + network jitter `~100ms` + ระยะก้าวเดิน `96 px/s` ให้ผู้เล่นเคลื่อนพ้นรัศมี `26 px` ได้ทัน `>= 270 ms` + reaction margin `480 ms`); จะปรับจูนหลัง Playwright reaction soak test.

---

## 4. Replayability, Weekly Challenge, Scoring & Ranking (§15.5)

### 4.1 Persistent Replay Records (แก้ไข `SaveManager.ts:537` P0!)
จาก Audit `#11` พบว่า `SaveManager.ts:537` ล้าง `clearedDungeons` ทิ้งทุกครั้งที่รีเฟรชหน้าเว็บ จึงกำหนดให้บันทึกสถิติต่อ `dungeonId` (+ แยกตาม `difficulty`) ดังนี้ (โครง TypeScript อยู่ใน `NEXT_COMBAT_ARCHITECTURE.md` §3):
- **`Clear Time (bestClearSec)`:** เวลาเร็วสุดที่เคลียร์สำเร็จ
- **`Best Grade & Best Score`:** เกรดสูงสุด (`S..F`) และคะแนนสูงสุด (`0..100`) ต่อความยาก
- **`Completion Count`:** จำนวนรอบที่ผ่านจริง
- **`Monster Codex` & `Boss Records`:** จำนวนครั้งที่กำจัดศัตรูแต่ละ `kind`, จุดอ่อน/ค่าจริงที่ปลดล็อก (`codex.enemy.*`, `codex.miniboss.*`, `codex.boss.*`)
- **`Rewards History` & `First Clear Reward`:** Flag `firstClearClaimedByDiff` + ประวัติรอบล่าสุด `20` รอบ (`rewardsHistory`) เพื่อป้องกันรับโบนัส First Clear ซ้ำ

### 4.2 Weekly Challenge (`challenge.weekly_alara_mutator` — Zero Daily FOMO!)
- **ปรัชญา (Brief §5):** ห้ามมีระบบลงโทษคนไม่ได้เล่นทุกวัน (No Daily Streak Reset / No Login Penalty) รางวัลใช้รูปแบบ **Weekly Rotating Mutator + Carry-over Milestone Bank** (คะแนน/เหรียญ `Weekly Merit` สะสมข้ามสัปดาห์ได้ ไม่หายตอนรีเซ็ตวันจันทร์!)
- **ตารางตัวอย่าง Mutators หมุนเวียนรายสัปดาห์:**
  1. **สัปดาห์ `Collimation Precision`:** พื้นที่ปลอดภัยแคบลง `15%` แต่ผู้เล่นที่ยิงโดนในโซนแกนได้โบนัส `+20%` Mastery Score
  2. **สัปดาห์ `Low-Dose Sprint`:** เกจ ALARA อ่อนไหวขึ้น (โดนตีลดคะแนนมากขึ้น) แต่เวลาเคลียร์ <= `180s` ได้ `+2` `token-qa-seal`
  3. **สัปดาห์ `9-Gauss Shielding`:** ศัตรูใช้แรงดึง/ผลักแรงขึ้น `+25%`, สกิลหมวด Defense ได้ลด CD `-20%`
  4. **สัปดาห์ `Dual-Modality Co-op`:** เพิ่มรางวัลโบนัสเมื่อทีมมีสกิลต่าง Modality อย่างน้อย 2 สาย (ทำงานร่วมกับ AI Fellows ได้ครบ 100%)

### 4.3 Extended Scoring Formula & `S–F` Grade Rubric (`Extend DungeonSystem.evaluateRunScore`)
ต่อยอดจาก `DungeonSystem.ts:104-118` (`0.45 * tacticalAcc + 0.30 * alaraAvoid + 0.25 * timeEff` ซึ่งปัจจุบันคืนแค่ `S..C`) ให้รองรับเกรด **`S / A / B / C / D / F`** และนำ **Clear Status + Telegraphs Dodged + ALARA + Clear Time + Revives** มาคำนวณจริง:

```text
ถ้า !cleared (KO หรือถอนตัวกลางคัน) -> Grade = 'F', RunScore = Math.min(39, partialStageScore)
ถ้า cleared:
  ClearBase      = 20                                                // เคลียร์ด่านสำเร็จ
  TacticalAcc    = 25 * (burstsSolved / max(1, burstTotal))          // ความแม่นยำ Clinical Burst
  DodgeScore     = 20 * (telegraphsDodged / max(1, telegraphsTotal)) // หลบ Telegraph สำเร็จจริง!
  AlaraEff       = 20 * max(0, 1 - hitsTaken * 0.12 - wrongActions * 0.15) // ALARA efficiency
  TimeEff        = 15 * clamp(1 - max(0, elapsedSec - targetSec) / targetSec, 0, 1)
  RevivePenalty  = revivesUsed * 8                                   // หักคะแนนต่อครั้งที่ล้มแล้วชุบ
  RunScore       = clamp(round(ClearBase + TacticalAcc + DodgeScore + AlaraEff + TimeEff - RevivePenalty), 0, 100)
```
- **ช่วงเกรด (`S–F`):**
  - **`S` (`90–100` & `revivesUsed === 0`):** ปลด `ALARA Perfection` (`+15% Coins`, `+1 Duty Token`, เล่น `fx.ui.combat.confetti`)
  - **`A` (`78–89`):** ผ่านเกณฑ์ปลดล็อก `diff.expert`
  - **`B` (`62–77`):** ผ่านเกณฑ์ปลดล็อก `diff.advanced`
  - **`C` (`48–61`):** เคลียร์ปกติ ได้รางวัลฐานครบ
  - **`D` (`40–47`):** เคลียร์แบบทุลักทุเล (เสียเวลามากหรือ Revive บ่อย — ให้คำแนะนำจุดต้องฝึกเพิ่ม)
  - **`F` (`0–39`):** ไม่ผ่าน / Shield หมดไม่ต่อ Checkpoint / ยกเลิกกลางคัน (เก็บวัสดุ Stage ที่ผ่านไปแล้วได้ตาม §5, ไม่นับ Clear, ไม่หักของเดิม)

### 4.4 Ranking Roadmap (Local -> Authoritative Online)
- **`ph.combat.1–ph.combat.4` (MVP):** **Local Best Leaderboard + Async Lobby Ghosts** (เปรียบเทียบ Best Score, Clear Time, ALARA Hits ของตัวเองเทียบกับ Ghost Profile ใน `FellowSystem.ts:42-62`)
- **`ph.combat.6+` (Online Server Ready):** ส่งบันทึกเข้า **Server Authoritative Leaderboard** (`server/supabase/migrations/001_init_radtech_v8.sql` `dungeon_ledger`) **เฉพาะเมื่อ** `DungeonInstanceRoom` เป็นผู้รัน Simulation จบและคำนวณ Score ซ้ำฝั่ง Server เท่านั้น (`NEVER trust client score`!)

---

## 5. Dungeon Instance Flow, Checkpoints & Save Boundaries (§15.6)

```mermaid
stateDiagram-v2
    [*] --> Entering: Enter Gate / Ready Check (Pass minLevel)
    Entering --> StageActive: Load Dungeon Pack + Spawn Stage 1
    StageActive --> StageCheckpoint: Clear Stage (S1/S2/S3) -> Bank Mob Drops & Unlock Checkpoint
    StageCheckpoint --> StageActive: Cross Gate to Next Stage
    StageActive --> ClinicalBurst: Boss HP <= 70% or 30%
    ClinicalBurst --> StageActive: Answer -> Shatter(+Stun) / Wrong(Repeat Dose -28)
    StageActive --> TriageRetry: All Party Shield == 0
    TriageRetry --> StageActive: Retry at Last Checkpoint (Revive +1, Keep Banked Mats)
    TriageRetry --> FailedExit: Retreat to Hospital (Keep Banked Mats, 0 Boss Clear/Pity)
    StageActive --> Completed: Main Boss HP == 0 -> Open Chest -> Server/Core Score
    Completed --> [*]: Atomic Save (clearedDungeons + Pity + Loot) -> Return or Replay
```

- **Mid-Stage Checkpoints:** เมื่อเคลียร์ Stage 1, 2, 3 จะบันทึก Checkpoint ชั่วคราว (ตำแหน่งเกิดของ Stage ถัดไป + ฟื้น Safety Shield +35% สำหรับเดินต่อ + Bank วัสดุที่ดรอปจากมอนสเตอร์ใน Stage นั้นเข้า Buffer)
- **Gentle Fail / Retry:** หาก Safety Shield เหลือ `0` (KO) ไม่ลงโทษลบ XP/Coins/ของในกระเป๋า! ให้เลือก **(1) Retry จาก Stage Checkpoint ล่าสุด** (ฟื้น 100% Shield, นับ `revivesUsed + 1`, หักคะแนน Time/Revive แต่ยังผ่านด่านต่อได้) หรือ **(2) Emergency Triage Retreat** กลับโรงพยาบาล
- **ออกกลางคัน (Mid-Run Quit) — Kept vs Forfeited:**
  - **ได้เก็บไว้ (Kept):** วัสดุพื้นฐานจากมอนสเตอร์ใน Stage ที่ **เคลียร์แล้ว** (`StageCheckpoint` banked) + รายการปลดล็อก `Monster Codex` ของตัวที่ปราบไปแล้ว (กันผู้เล่นเข้าห้องแรกฟาร์มตัวแรกแล้วกดออกซ้ำ ๆ ด้วยเงื่อนไข: Stage ปัจจุบันที่ยังไม่เคลียร์จะ **Forfeit** วัสดุทั้งหมดใน Stage นั้น!)
  - **สละสิทธิ์ (Forfeited):** First Clear Bonus, Boss Completion Coins/EXP, `Duty Tokens`, `Pity Counter +1`, หีบบอส (`Rare/Codex Card`), และคะแนน Leaderboard
- **จุด Autosave (`SaveManager`):**
  1. **เมื่อจบ Stage:** อัปเดตเฉพาะ Codex Monster Kills + Stage Banked Mats (เฉพาะเมื่อผ่าน Stage จริง)
  2. **เมื่อเปิดหีบบอส / จบดันเจี้ยน (`dungeon:debrief`):** **Atomic Save ทันที** (`clearedDungeons`, `pityCounter`, `dutyTokens`, `codexCards`, `inventory`, `achievements`) — ต้องแก้ **`SaveManager.ts:537`** (`clearedDungeons: sanitizeDungeonProgress(raw.clearedDungeons)`) ก่อนเปิด Phase 1!
  3. **เมื่อออกกลับ `HospitalWorldScene`:** บันทึกสถานะจุดยืน `worldPositions` ตามเดิม

---

## 6. Loot, Equipment Sets & Economy Model (§16)

### 6.1 Audit `items.json` vs Brief §16 & Legacy `rarity`
จากการตรวจ `src/data/items.json` (31 รายการ) และ `src/legacy/content.ts:2-166` พบความจริงดังนี้:
1. **Rarity:** `src/legacy/content.ts:6` มี `rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'` แต่ `items.json` ปัจจุบัน **ยังไม่มี field `rarity`** -> ให้ **Extend `ItemDef`** เพิ่ม `rarity` ด้วย 5 ระดับเดิมจาก `legacy/content.ts` ครบทั้ง 31 ไอเทมเดิม + ไอเทมใหม่
2. **Material Drops ที่ระบุใน Brief §16 vs ของจริงใน `items.json`:**
   - ใน `items.json` มีแล้ว `5` วัสดุ: `mat-lead-plate`, `mat-quartz-lens`, `mat-phantom-wax`, `mat-tungsten-foil`, `token-qa-seal` (ใช้ต่อยอดร่วมกับสูตรคราฟต์ `recipes.json` ทันที!)
   - **ตรวจพบว่า 5 ชื่อใน Brief §16 ยังไม่มีใน `items.json`:**

| ชื่ออ้างอิงใน Brief §16 | แหล่งดรอป (`enemy.*` / `boss.*`) | สถานะใน `bc4c2b5` | Canonical Item ID ที่เสนอ (`Extend items.json`) | Rarity (`legacy/content.ts`) | การใช้งานใน Craft / Upgrade / Exchange |
|---|---|---|---|---|---|
| **Noise Crystal** | `enemy.mottle_slime` (`dungeon.scatter_crypt`) | พบใน `src/legacy/content.ts:42` (`noise-crystal`), **ขาดใน `items.json`** | `item.mat.noise_crystal` *(legacy alias `noise-crystal`)* | `uncommon` | อัปเกรด/คราฟต์ `set.alara_sentinel`, `tool-collimator-pointer`, เลนส์ต้าน Mottle |
| **Artifact Fragment** | `enemy.artifact_mimic` (`dungeon.scatter_crypt`) | **MISSING** ใน `items.json` | `item.mat.artifact_fragment` | `uncommon` | คราฟต์ `item.gear.crypt_collimator_visor` & `eyewear-leaded-goggles` |
| **Magnet Core** | `enemy.ferro_imp` (`dungeon.tesla_quench`) | **MISSING** ใน `items.json` | `item.mat.magnet_core` | `rare` | คราฟต์/อัปเกรดชุด `set.quench_warden` & MRI Zone Screening tools |
| **CT Core** | `boss.dr_dose_creep` & CT Elite (`dungeon.helix_vortex`) | **MISSING** ใน `items.json` | `item.mat.ct_core` | `rare` | คราฟต์/อัปเกรด `set.helical_protocol` & `item.gear.ct_injector_guard` |
| **Magnetic Fragment** | `boss.tesla_poltergeist` (`dungeon.tesla_quench`) | **MISSING** ใน `items.json` | `item.mat.magnetic_fragment` | `epic` | คราฟต์ `item.gear.mri_cryo_badge` & Tier-4/5 MRI Upgrades |
| *(เสริมครบ 5 ดันเจี้ยน)* | `scatter_bat`, `lord_scatter`, `phantom_linac`, `halflife_chimera` | **MISSING** ใน `items.json` | `item.mat.compton_prism`, `item.mat.collimator_aperture`, `item.mat.isocenter_crystal`, `item.mat.isotope_vial_seal` | `uncommon` – `epic` | คราฟต์/อัปเกรดประจำแต่ละดันเจี้ยนครบทั้ง 5 แห่ง |

### 6.2 Drop Tables, Pity & First-Clear Guarantees (`loot.*` — `dungeon.scatter_crypt` Implement-Ready)
- **ความโปร่งใส:** ผู้เล่นกดดูอัตราดรอปทุกตัวเลข + แถบ Pity `X/6` ได้ใน UI (`DungeonOverlayView`, `CatalogModalsView` Bestiary, และ `shop.duty_quartermaster`)
- **Personal Loot (Co-op):** ในโหมด 2–4 คน Server Roll ของรางวัล **แยกอิสระต่อผู้เล่นแต่ละคน** (`per-client loot roll`), ไม่มีระบบแย่งของหรือ Roll ประมูล

#### ตารางดรอปมอนสเตอร์ & มินิบอส (Per Kill — Stage Checkpoint Banked) `[HYPOTHESIS]`
| Loot Table ID | เจ้าของ | Guaranteed / Coin Drop | Material Drops (แสดง % ชัดเจน) | Rare / Blueprint / Codex |
|---|---|---|---|---|
| `loot.mob.mottle_slime` | `enemy.mottle_slime` | `12–18 Coins`, `15 XP` | `item.mat.noise_crystal` (`45%`), `mat-phantom-wax` (`25%`) | `codex.enemy.mottle_slime` (นับยอดกำจัด; ครบ 5 ตัวปลดหน้าความรู้เต็ม) |
| `loot.mob.artifact_mimic` | `enemy.artifact_mimic` | `16–24 Coins`, `20 XP` | `item.mat.artifact_fragment` (`50%`), `mat-lead-plate` (`30%`) | `codex.enemy.artifact_mimic` |
| `loot.mob.scatter_bat` | `enemy.scatter_bat` | `16–24 Coins`, `22 XP` | `item.mat.compton_prism` (`45%`), `mat-quartz-lens` (`25%`) | `codex.enemy.scatter_bat` |
| `loot.mob.lead_baffle_golem` / `collimator_drone` | Crypt Escorts | `14–22 Coins`, `20 XP` | `mat-lead-plate` (`40%`), `item.mat.noise_crystal` (`30%`) | `codex.enemy.lead_baffle_golem` / `collimator_drone` |
| `loot.miniboss.crypt` | `boss.fog_wraith` | `45–65 Coins`, `90 XP`, `1× mat-lead-plate` | `item.mat.collimator_aperture` (`55%`), `item.mat.noise_crystal` (`100% ×1–2`) | `item.gear.crypt_collimator_visor` (`12%`, **Mini-Pity `3` clears**) |
| `loot.mob.*` (Dungeons 2–5) `[LATER-DETAIL]` | มอน CT / MRI / RT / PET | `20–55 Coins`, `30–95 XP` | วัสดุประจำสาย (`ct_core`, `magnet_core`, `isocenter_crystal`, `isotope_vial_seal` `40–55%`) | `codex.enemy.*`, `codex.miniboss.*` (เช่น `loot.miniboss.helix` .. `vault`) |

#### ตารางดรอปจบดันเจี้ยน (`loot.dungeon.*` — หีบบอส Stage 4)
| Loot Table ID | First Clear Guarantee (`1 ครั้ง/ความยาก`) | Clear ปกติ (100%) | Rare Signature Gear & Pity (`N = 6`) | Boss Codex, Cosmetic Aura, Title, Trophy |
|---|---|---|---|---|
| **`loot.dungeon.scatter_crypt`** *(Implement-Ready)* | `+250 Coins`, `+300 XP`, **`+3 Duty Tokens`**, `lead-apron` (ถ้ายังไม่มี) หรือ `item.gear.crypt_bucky_coat`, `item.title.crypt_warden` | `180 Coins` (`×1.15` ALARA), `450 XP`, **`2` Duty Tokens** (`+1` ถ้า ALARA Perfection), `1× item.mat.collimator_aperture`, `1× mat-lead-plate` | โรล `apron-alara-plus` / `tool-collimator-pointer` / `item.gear.crypt_bucky_coat` ที่โอกาส **`18%`** ต่อรอบ (Advanced+ `22–28%`); **ถ้าไม่ได้ครบ `5` รอบ รอบที่ `6` การันตี `100%` (เลือกชิ้นที่ยังไม่มีก่อน!)** | `card-scattered-photon` (`codex.boss.lord_scatter` `100%` เมื่อ >= B หรือรอบที่ 2), `item.aura.scatter_ring` (`15%` หรือซื้อ `5` Tokens), `item.trophy.scatter_crypt` (Clear Grade S) |
| **`loot.dungeon.helix_vortex`** `[LATER-DETAIL]` | `+400 Coins`, `+500 XP`, `item.gear.ct_injector_guard`, `item.title.helix_navigator` | `240 Coins`, `650 XP`, `3` Tokens, `1× item.mat.ct_core` | `item.gear.ct_injector_guard` / `ct_spectral_goggles` / `emblem-golden-ray` (`18%`, Pity `6`) | `card-dose-creep`, `item.aura.helix_halo`, `item.trophy.helix_vortex` |
| **`loot.dungeon.tesla_quench`** `[LATER-DETAIL]` | `+550 Coins`, `+700 XP`, `item.gear.mri_nonferrous_scrubs`, `item.title.gauss_guardian` | `300 Coins`, `850 XP`, `4` Tokens, `1× item.mat.magnetic_fragment` | `item.gear.mri_nonferrous_scrubs` / `mri_cryo_badge` / `eyewear-leaded-goggles` (`18%`, Pity `6`) | `card-tesla-poltergeist`, `item.aura.tesla_arc`, `item.trophy.tesla_quench` |
| **`loot.dungeon.bunker_isocenter`** `[LATER-DETAIL]` | `+700 Coins`, `+900 XP`, `item.gear.rt_igrt_pointer`, `item.title.isocenter_ace` | `380 Coins`, `1,100 XP`, `5` Tokens, `1× item.mat.isocenter_crystal` | `item.gear.rt_igrt_pointer` / `rt_bunker_apron` / `apron-alara-plus` (`20%`, Pity `6`) | `card-isocenter`, `item.aura.isocenter_cross`, `item.trophy.bunker_isocenter` |
| **`loot.dungeon.isotope_vault`** `[LATER-DETAIL]` | `+900 Coins`, `+1,200 XP`, `item.gear.nuc_tungsten_shield_tool`, `item.title.isotope_steward` | `500 Coins`, `1,500 XP`, `6` Tokens + `1 token-qa-seal`, `1× item.mat.isotope_vial_seal` | `item.gear.nuc_tungsten_shield_tool` / `nuc_hotlab_dosimeter` (`20%`, Pity `6`) | `card-halflife-chimera`, `item.aura.decay_pulse`, `item.trophy.isotope_vault` |

- **Duplicate Conversion (ของซ้ำไม่สูญเปล่า):** หากดรอป Gear/Card ที่เป็นของเฉพาะตัวและผู้เล่นมีอยู่แล้วใน `inventory >= 1` ระบบแปลงอัตโนมัติเป็น **`+2 Duty Tokens` (`rare`) / `+3 Duty Tokens` (`epic`) + วัสดุประจำดันเจี้ยน `×2`** พร้อมแสดงผลชัดเจนใน `DungeonOverlayView`
- **Deterministic Quartermaster Exchange (`shop.duty_quartermaster`):** ทุก Signature Gear & Blueprint สามารถใช้ `dutyTokens` ซื้อได้ตรง ๆ (`4–8` Tokens) โดยไม่ต้องพึ่งสุ่ม

### 6.3 Equipment System Extension: Sets, Upgrades & Art-Safe Cap
- **Gameplay-Altering Set Bonuses (`set.*` — เปลี่ยนจังหวะการต่อสู้ ไม่ใช่แค่ `+%`!):**
  - `set.alara_sentinel` *(ชิ้นส่วน: `apron-alara-plus`, `item.gear.crypt_collimator_visor`, `item.gear.crypt_bucky_coat`, `tool-collimator-pointer`)*:
    - **2 ชิ้น:** หลังหลบ Telegraph สำเร็จติดต่อกัน 2 ครั้ง การโจมตีถัดไปปล่อย **Micro-Collimate Pulse** เพิ่มความกว้างลำแสงทะลุแนวตรง (`pierce = 2`)
    - **3 ชิ้น:** เมื่อ `Lead Dome` หรือ `ALARA Dome` หมดเวลา ปล่อยคลื่นสลายหมอก `90°` ลบ hazard วงเล็กในระยะ `48 px` รอบตัว
  - `set.helical_protocol` `[LATER-DETAIL]` *(CT)*: 2-pc ติด `status.enemy.roi_marked` อัตโนมัติหลังโจมตีครบ 3 ครั้ง; 3-pc เมื่อกด Cleanse ลดคูลดาวน์สกิล Active อื่นลง `1.5s`
  - `set.quench_warden` `[LATER-DETAIL]` *(MRI)*: 2-pc เปลี่ยน `Triage Dash` ให้ตัดสายดึง `Ferro Tether` ทันที; 3-pc เกิดฟองกันแรงดึง/กระแทก `1.5s` หลังกันคลื่น `9-Gauss`
  - `set.isocenter_vanguard` `[LATER-DETAIL]` *(RT)*: 2-pc ฟื้นฟู Shield เพื่อน AI/ปาร์ตี้ใกล้สุด `15%` ของดาเมจ `MLC Strike` ที่ไม่โดน OAR; 3-pc รีเซ็ตคูลดาวน์ `MLC` 1 ครั้ง/Stage เมื่อตอบ Burst ถูก
  - `set.tracer_alchemist` `[LATER-DETAIL]` *(PET/NM)*: 2-pc `Spill Cleanse` ทิ้งแผ่น `Tungsten Pad` กันบ่อ 511 keV นาน `4s`; 3-pc ขยายระยะเวลาบัฟทีม `+2s` เมื่อหลบในระยะ Time-Distance
- **Deterministic Zero-Break Upgrade (`+0` -> `+5` Calibration Tiers):**
  - ต่อยอด `CraftingSystem.ts` (`100%` สำเร็จ, **0% โอกาสแตก/หาย/ถูกลดระดับ**) ใช้ `Coins + Monster Materials + token-qa-seal` (ระดับ `+4..+5`) ปรับค่า Safety Shield, Flash Resist, และ Trigger Rate ของ Set
- **Gear Power Cap (`[HYPOTHESIS <= 30%]`):**
  - สัดส่วนพลังต่อสู้รวม: **ฝีมือผู้เล่น >= 70%** (หลบ Telegraph, ยิงตรงจังหวะ Counter, แก้ Clinical Burst ถูก, กด Active Skill ตรงสถานะ) vs **Gear + Set Power <= 30%** (สูตรคำนวณฝั่ง Combat Core จะ Clamp โบนัสจากอุปกรณ์ไม่ให้เกิน `+30%` effective combat DPS/mitigation เพื่อไม่ให้ผู้เล่นใส่ของตันแล้วเดินหน้าชนบอสไม่หลบได้)
- **Art-Safe Visual Policy:** ชิ้นส่วนสวมใส่ใช้ระบบ Layered `paper-doll-layers` เดิม (`uniform`, `apron`, `eyewear`, `tool_main`, `headwear`, `badge_aura`) ที่วาดในกรอบ `32×48` ทับ `hospital-chars` โดยคงสัดส่วน Chibi และใช้สีจาก 51 โทเคนเท่านั้น (`item.aura.*` เป็นเพียงพิกเซลวงแหวน/จุดลอย `<=12px` เหนือหัวหรือใต้เท้า ผ่าน Gate ของ `radtech-pixel-art-direction`)

### 6.4 Economy Source/Sink & Monte Carlo Verification Plan
| ด้าน | แหล่งที่มา / การใช้จ่าย | ตัวเลขต่อรอบ (`Crypt Normal`) `[HYPOTHESIS]` | ตัวเลขต่อชั่วโมง (`~3–5 รอบ/ชม.` ที่รอบละ `12–20 นาที`, เฉลี่ย `4 รอบ/ชม.`) | วิธีกัน Inflation & P2W Guard |
|---|---|---|---|---|
| **Coins (Source)** | Clear Dungeon + Mob drops + Quests/X-Ray Room | `~210–250 Coins/รอบ` | `~630–1,250 Coins/ชม.` *(เฉลี่ย `~920/ชม.` ไม่รวม X-Ray)* | ปิดโบนัส Clear เมื่อออกกลางคัน; ไม่มีขาย Coins ด้วยเงินจริง |
| **Duty Tokens (Source)** | Guaranteed Clear + ALARA Perfection + Weekly | `2–3 Tokens/รอบ` | `~6–15 Tokens/ชม.` *(เฉลี่ย `~10 Tokens/ชม.`)* | ใช้แลกของจำกัดชิ้น + แปลงเป็น Blueprint/Materials |
| **Coins (Sinks)** | Consumables (`item-espresso` `85G`), Deterministic Craft (`160–240G`), Gear Calibration `+1..+5` (`150–900G`), Skill Respec (`200+25*Lv`), Trophies | ใช้จ่ายต่อเนื่องตามขั้นอัปเกรด | ตลอดสาย Craft+Upgrade `1` Set ใช้ `~4,500–6,000 Coins` (`~4.5–6.5 ชม.` เฉพาะดันเจี้ยน หรือ `~3.5–4.5 ชม.` เมื่อรวมรายได้ X-Ray Room) | มี Sink ถาวรทั้ง Consumable เวรฝึก, Trophies, และ Calibration +1..+5 |
| **Grind Time Target** | ฟาร์มครบ `1` Dungeon Set (4 ชิ้น) + Pity `N=6` + Token Exchange | `6` รอบการันตี 1 ชิ้นใหญ่ + ซื้อ Token 2–3 ชิ้น | **`~3.0–5.0 ชั่วโมง`** (`12–18` รอบ/Set ที่ `~3–5 รอบ/ชม.`) `[HYPOTHESIS]` | ป้องกัน Burnout ของนักศึกษา; **0 Lootboxes, 0 Pay-to-Win** |

- **Monte Carlo Verification Plan (ก่อน Implement Phase 1):** เขียนสคริปต์ Node/TS (`tools/sim-loot-economy.ts` `[Planned]`) จำลองผู้เล่น **`50,000` รัน** (แยก Cohort เกรด S/A/B/C และโซโล vs Co-op) วัดค่าเฉลี่ย, P95, และ P99 ของจำนวนรอบกว่าจะได้ครบ 1 Set + ระดับ Coin/Token ค้างคลัง เพื่อปรับ `%` Drop และ `N=6` Pity ก่อนเปิดใช้งานจริง

---

## 7. Party & Co-op Gameplay Design (§17-Gameplay)

> **No PvP Policy:** รอบนี้ **ไม่มี PvP** มุ่งเน้นความร่วมมือทางคลินิก (2–4 คน) และความเท่าเทียมกับการเล่นเดี่ยวร่วมกับ AI Fellows

- **ขนาดปาร์ตี้ & Soft Build Roles (ไม่บังคับ Role Lock):**
  - รับ `2–4` ผู้เล่นจริง (หรือ `1` คน + AI Fellows `1–3` ตัว หรือ `2` คน + AI เติมช่องที่เหลือให้ครบ 4 ได้ถ้าหัวหน้าห้องอนุญาต)
  - บทบาทแบบยืดหยุ่น (`Soft Roles`) คำนวณอัตโนมัติจาก Active Hotbar & Equipment Set เพื่อแสดง Badge ให้ทีมวางแผน:
    1. **`Damage` (Precision Beam / Collimator):** เน้น `pos-rotation-snap`, `xr-scatter-buster`, `ct-bolus-tracker`, `rt-imrt-beamlet`
    2. **`Support` (Care / Cleanse / Medic):** เน้น `pc-calm-breath`, `ct-extravasation-aid`, `mri-cryo-coolant`, `nuc-spill-kit`
    3. **`Defense` (Shield / ALARA / Zone Guard):** เน้น `rp-alara-bonus`, `mri-gauss-shield`, `rt-tungsten-wall`, `set.alara_sentinel`
    4. **`Specialist` (Control / Puzzle / Debuff):** เน้น `ct-helix-sweep`, `mri-dwi-radar`, `rt-vmat-arc`, จัดการสวิตช์/โซนพิเศษ
- **Party Management & Teleport:**
  - **Leader:** ชวนเพื่อนด้วย Party Invite / Cohort Room Code, เลือก Dungeon + Difficulty (ระบบเช็ก `minLevel` และ `unlockedDifficulty` ของ **ทุกคนในทีม** ห้ามมีสมาชิก Lv.1 ลัดเข้า!), กด **Ready Check (`15s`)** ก่อน Teleport ปาร์ตี้พร้อมกันเข้า `DungeonInstanceRoom`
- **Scaling ตามจำนวนคน (`Extend FellowSystem.getPartyScaling`):**
  - ใช้ตัวคูณ HP เดิมจาก `FellowSystem.ts:135-138` (`1P: 1.00×`, `2P: 1.65×`, `3P: 2.35×`, `4P: 3.00×` `[HYPOTHESIS]`) **ร่วมกับ Mechanics Scaling** (เช่น 2P+ เพิ่มมอนสเตอร์เวฟละ +1 ตัว, Stage 2 ต้องกดสวิตช์ Shutter/Laser/RF 2 จุดพร้อมกันภายใน 4 วินาที, บอส Stage 4 เพิ่มวง Telegraph เป้าหมายแยกตามผู้เล่น)
- **Reconnect & Leave Party:**
  - หากผู้เล่นหลุดระหว่างดันเจี้ยน Server กันที่นั่งให้ **`45` วินาที** (`SERVER_CONFIG.reconnectGraceSec = 45`) โดยให้ **AI Fellow จำลอง** เข้าคุมตำแหน่งแทนชั่วคราวไม่ให้ทีม Wipe; หากเกินเวลาหรือกดออก (`Leave Party`) ระบบถ่ายโอนตำแหน่ง Leader อัตโนมัติและปรับ Scaling บอสลงสำหรับ Stage ถัดไป
- **Non-DPS-Meter Completion Summary (หน้าจอหลังจบ `DungeonOverlayView`):**
  - แทนที่ตารางแข่ง DPS แบบเกมฮาร์ดคอร์ด้วย **4 แกนความร่วมมือและ ALARA** ของสมาชิกทุกคนเท่าเทียมกัน:
    1. **`Precision Damage`** (ดาเมจที่ทำได้)
    2. **`Shield & Healing`** (พลังป้องกัน/ฮีลที่ช่วยเพื่อน)
    3. **`Telegraphs Dodged`** (% หรือจำนวนครั้งที่หลบวงกระเจิง)
    4. **`Ally Assists & Bursts`** (การล้างดีบัฟ, กดสวิตช์ทีม, และการช่วยแก้ Clinical Burst)
- **กลไก Co-op สะท้อนงานทีมจริงในโรงพยาบาล:**
  - `Crypt`: คนหนึ่งดึงมุมบอสให้หันหลบแนวเพื่อน อีกคนกดสลัก Collimator Shutter
  - `Helix`: Specialist ตรวจ eGFR Gate ขณะ Support เตรียมล้าง Extravasation
  - `Tesla`: คนหนึ่งคัดกรองป้าย Safe Zone III อีกคนกาง `9-Gauss Shield` ต้านแรงดึงให้เพื่อน
  - `Bunker`: 2 คนเหยียบ X-Axis / Y-Axis Laser Alignment พร้อมกัน ขณะ Defense กางเกราะหน้า OAR
  - `Isotope Vault`: **ทีม PET + CT Fusion** — คนหนึ่งคุมเฟส CT Attenuation Alignment อีกคนล้าง Spill & คุมระยะ Time-Distance รอบบ่อ 511 keV
- **Solo AI Parity:** ผู้เล่นเดี่ยวสามารถทำกลไก Co-op เหล่านี้ได้ 100% ผ่านระบบ **AI Fellow Smart Ping** (AI เดินไปยืนสลักที่ 2 หรือกางโล่หน้า OAR ให้อัตโนมัติเมื่อผู้เล่นยืนจุดที่ 1 ผ่าน `IActorController` เดียวกัน!)
- **การสื่อสาร, Moderation & PDPA (`PdpaSafetySystem.ts`):**
  - ใช้ **Emotes + 16 Clinical Quick-Chat Presets** (`src/data/quickChats.json`) เป็นค่าเริ่มต้นใน Lobby และ Dungeon
  - ปุ่ม **1-Click Mute / Block / Report** (`PdpaSafetySystem.ts:101-116`) ส่งเข้า `moderation_reports`
  - **PDPA Child Safety (`src.reg.pdpa-2562`):** บัญชี `under10` ล็อกเป็น Quick-Chat + Emote เท่านั้น; `10to20` ต้องกดยินยอมผู้ปกครองก่อนเปิด Party Chat ที่มีตัวกรอง 13-digit ID / Phone / Raw HN — **ยังไม่เปิด Open Public Chat ในรอบนี้**

---

## 8. Skill Usage Log (§8.4)

| Date | Skill Name | Files / Sources Inspected | Commands Executed | Output Produced | Limitations / Notes |
|---|---|---|---|---|---|
| `2026-11-29` | `level-design` (`.agents/skills/level-design/SKILL.md`) | Read `SKILL.md` (`1-240`), `dungeons.json`, `zones.json`, `dungeon_scatter_crypt.json`, `zone_*.json`, `NEXT_DUNGEON_DESIGN.md`, `NEXT_COMBAT_AUDIT.md` | Read-only Node map warp inspection on `zone_{garden,ward_ct,ward_mri,ward_rt,ward_nucmed,lobby}.json` | Reconciled 5-dungeon spec, distinct ASCII floorplans, checkpoint & soft-lock prevention rules in `docs/NEXT_DUNGEON_EXPANSION.md` | `../../references/pacing-and-flow.md` Godot example adapted to Phaser `16×16` grid; Dungeons 2–5 detailed as `[LATER-DETAIL]` |
| `2026-11-29` | `rpg` (`.agents/skills/rpg/SKILL.md`) | Read `SKILL.md` (`1-129`), `items.json`, `shops.json`, `recipes.json`, `EquipmentSystem.ts`, `DungeonSystem.ts`, `src/legacy/content.ts` (`rarity` & `noise-crystal`), `AchievementSystem.ts` | Read-only PowerShell `Select-String` across `src/` & `docs/` for `rarity` and missing drop materials | Reconciled `items.json` vs `legacy/content.ts`, 4-difficulty matrix, S–F scoring, pity `N=6`, 5 `set.*` designs, 30% gear cap & economy model | Drop percentages & 30% cap tagged `[HYPOTHESIS]` pending `50,000`-run Monte Carlo validation |
| `2026-11-29` | `phaser-2d-game` & `web-game-foundations` (`.agents/skills/{phaser-2d-game,web-game-foundations}/SKILL.md`) | Read both `SKILL.md`, `DungeonScene.ts`, `FellowSystem.ts`, `MultiplayerClient.ts`, `PdpaSafetySystem.ts`, `DungeonOverlayView.ts`, `FellowPartyModalView.ts` | Read-only inspections | Co-op gameplay parity via unified `IActorController`, instance lifecycle & PDPA quick-chat/mute design | `.agents/references/*` broken symlink targets bypassed cleanly using real codebase + `phaser-engineer` |
