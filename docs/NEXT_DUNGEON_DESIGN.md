# RADTECH PIXEL — Dungeon & PvE Co-op Encounter Blueprint (`docs/NEXT_DUNGEON_DESIGN.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!IMPORTANT]
> **Clinical Meaning Inside Action (`dec.08` & `AGENTS.md` #6):** ดันเจี้ยนไม่ได้ยัด "ปุ่มต่อสู้มั่ว ๆ" — ศัตรูและกลไกบอสทุกตัวแทนภัยคุกคามทางคลินิกจริง (Scattered Radiation, Quantum Mottle, Power Injector Contrast Leak, Zone IV Ferromagnetic Projectile, Misaligned LINAC Laser, Hyperglycemic FDG Theft) และการทำลายเกราะบอสต้องใช้ความเข้าใจฟิสิกส์รังสีและการจัดท่าจริง

## สรุป (Executive Summary)
- ออกแบบ **5 Radiology Dungeons** (`dungeon.scatter_crypt`, `dungeon.helix_vortex`, `dungeon.tesla_quench`, `dungeon.bunker_isocenter`, `dungeon.isotope_vault`) ไต่ระดับ **`Lv.12 → Lv.99`** ครบทุก Modality หลัก
- ใช้โมเดล **Hybrid Real-Time Action + Tactical Clinical Burst (`dec.08`)**: ผู้เล่นเดินหลบ Scatter AoE Telegraph แบบ Real-time และกดใช้ **6-Slot Hotbar Skills (`1–6`)**, แต่เมื่อบอสเปิด **"Clinical Barrier Phase"** (ทุก HP `70%` และ `30%`) ปาร์ตี้ต้องทำงานร่วมกัน (จัดท่า/ตั้ง kVp-mAs/เช็ก eGFR/กาง Zone Lock/จับเวลา Uptake) ภายในเวลา 18 วินาทีเพื่อ Break เกราะบอส
- รองรับทั้ง **Solo + AI Clinical Fellows (`dec.11`)** (ไม่ต้องรอคิวนาน) และ **2–4 Player Co-op** พร้อม Role Synergy (4 ตำแหน่ง: Positioning Sniper / CT Cleansers / MRI Tank / RT-NucMed Support)
- ใช้ระบบการให้คะแนน **ALARA + Time Score (`Grade S/A/B/C`)** + **Guaranteed Duty Token Pity (`dec.21`)** + **Codex Card Collection** (ทดแทน Card Drop สไตล์ RO ด้วยการ์ดกายวิภาค/ฟิสิกส์)

## สมมติฐาน (Assumptions)
1. 1 รอบการลง Dungeon (`4` Stages + `1` Boss) ใช้เวลาเฉลี่ย **4–7 นาที** เพื่อเหมาะกับการเล่นระหว่างคาบเรียนหรือบนมือถือ
2. ความเสียหายในดันเจี้ยนแทนด้วย **`Safety Shield (Heart Pool)`** (ไม่ใช้ความตายรุนแรง — หาก Shield หมดจะถูกวาร์ปกลับจุด Reset Triage แล้วลองต่อหรือถอนตัวได้โดยไม่เสียของ)
3. พื้นที่ Dungeon รันบนแผนที่ Tiled **Top-Down 3/4 Isometric-Feel Tile Grid** (`16×16` extruded tiles scale `2x` หรือ `3x`) ใช้ Art Pipeline และ Sprite `32×48` ชุดเดียวกับตัวละครในโรงพยาบาล

## การตัดสินใจหลักที่เกี่ยวข้อง
อ้างอิง [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md): `dec.08` (Hybrid real-time + tactical encounter), `dec.11` (Solo AI companions + dynamic scaling), `dec.16` (MVP Dungeon #1), `dec.21` (Loot tiers + deterministic Duty Token pity).

---

## 1. Hybrid Combat & Tactical Encounter Loop

```mermaid
flowchart LR
    Q["Stage 1-2: Corridor & Screening\nกำจัด Artifact Mobs + ตรวจ ID/Metal Gate"] --> MB["Stage 3: Mini-Boss\nทดสอบ Mechanic เฉพาะแผนก (เช่น Coil/Grid)"]
    MB --> B1["Stage 4: Main Boss (HP 100% to 70%)\nReal-time Dodge Scatter + Active Hotbar DPS/Heal"]
    B1 -->|"Boss กางเกราะคลินิก"| TAC["Tactical Clinical Burst (18s)\n1: ปรับเทคนิค/ท่า  2: ปาร์ตี้คุ้มกัน/ล้างพิษ"]
    TAC -->|"Break สำเร็จ: Stun + Weak Spot"| B2["Phase 2 Enrage (HP 30% to 0%)\nALARA Low-Dose Finish"]
    B2 --> REW["Loot Chest + Duty Tokens + Boss Codex Card"]
```

### กติกาการให้คะแนน & ALARA Bonus (`Grade S / A / B / C`)
$$\text{RunScore} = 0.45 \cdot \text{Accuracy}_{\text{Tactical}} + 0.30 \cdot \text{ALARA}_{\text{DamageAvoided}} + 0.25 \cdot \text{TimeEfficiency}$$
- **Zero-Exposure Damage Bonus (`ALARA Perfection`):** หากทั้งปาร์ตี้หลบ Primary Beam Cone & Scatter Rings โดนไม่เกิน 2 ครั้งและไม่กด Retake ผิด ได้โบนัส `+15% Coins` และ `+1 Silver Token` พิเศษ
- **Boss Shield Break Failure Mode:** หากแก้ Clinical Burst ไม่ทันใน 18 วินาที บอสไม่ Wipe ทีมทิ้ง แต่ปล่อย คลื่น **"Repeat Dose Shockwave"** (ลด Safety Shield `35%`) และปรับเป็นคำถาม/โจทย์ทบทวนระดับง่ายลงเล็กน้อยเพื่อให้ทีมเรียนรู้จนผ่านได้

---

## 2. Five Radiology Dungeons Master Specification

### 2.1 Overview Matrix
| # | Dungeon ID | Thai / EN Name | Min Lv | Recommended Modality | Stages | Mini-Boss | Main Boss | Signature Educational Mechanic |
|---:|---|---|---:|---|---|---|---|-|
| 1 | `dungeon.scatter_crypt` | **คลังรังสีกระเจิง (`Scatter Phantom Crypt`) [MVP]** | `Lv.12` | General X-Ray & ALARA | 4 | `boss.fog_wraith` (*Foggy Grid Wraith*) | `boss.lord_scatter` (*Lord Scattered Photon*) | **Collimation Narrowing & 15%-Rule**: หดวงแสงเล็งจุดอ่อน + หลบ 90° Scatter cones |
| 2 | `dungeon.helix_vortex` | **อุโมงค์เกลียวทมิฬ (`Helix Contrast Vortex`)** | `Lv.28` | CT & Contrast Media | 4 | `boss.osmolar_slime` (*High-Osmolarity King*) | `boss.dr_dose_creep` (*Dr. Dose Creep 128-Slice*) | **eGFR `<30` Gate & ICRP 135 DRL**: หยุด Injector ก่อน Renal Toxic burst + รักษา DLP gauge |
| 3 | `dungeon.tesla_quench` | **เขาวงกตแม่เหล็ก (`Zone IV Magnetic Maze`)** | `Lv.45` | MRI & Zone Safety | 4 | `boss.cryo_wisp` (*Cryogen Boil-off Core*) | `boss.tesla_poltergeist` (*3-Tesla Poltergeist*) | **Ferromagnetic Tether & SAR Chill**: คัดแยกวัตถุโลหะก่อนเข้าประตู Zone IV + ใช้ Cryo ลด SAR heat |
| 4 | `dungeon.bunker_isocenter` | **ป้อมปราการไอโซเซ็นเตอร์ (`LINAC Isocenter Fortress`)** | `Lv.65` | Radiation Therapy (`TG-142`) | 4 | `boss.laser_golem` (*Misaligned Laser Sentinel*) | `boss.phantom_linac` (*Phantom On-Beam Overlord*) | **±2mm Laser Lock & GTV/PTV Contour**: ล็อก MLC ยิงเฉพาะเป้าหมายไม่โดน OAR Spinal Cord |
| 5 | `dungeon.isotope_vault` | **ห้องตะกั่วไอโซโทป (`Hot Lab Isotope Vault`)** | `Lv.80` | Nuclear Med & PET/CT | 4 | `boss.glucose_shade` (*Hyperglycemic Shade*) | `boss.halflife_chimera` (*Half-Life Chimera*) | **60-Min FDG Window & Decay Shield**: คุม Fasting/Glucose <120 & ยืนหลัง Tungsten Barrier |

---

## 3. MVP Deep-Dive: Dungeon #1 (`dungeon.scatter_crypt`) Floorplan & Encounters

### 3.1 ASCII Floorplan (`4` Sequential Chambers)
```
[Stage 1: Darkroom Entry] ──► [Stage 2: Grid Maze] ──► [Stage 3: Mini-Boss] ──► [Stage 4: Central X-Ray Arena]
┌────────────────────┐      ┌──────────────────┐     ┌─────────────────┐     ┌─────────────────────────────┐
│ Spawn (4P)         │      │ Chest Traps:     │     │ Foggy Grid      │     │     [BOSS: Lord Scatter]    │
│ Mobs:              │      │ Scatter Beams    │     │ Wraith          │     │   ╭─ 90° Scatter Wave ─╮    │
│ - Static Blur Bat  │─────►│ Collimation Gate ├────►│ Mechanic:       ├────►│  [Tank]              [Bucky]│
│ - Metal Pendant Mimic│    │ (Narrow Beam!)   │     │ Grid Cutoff vs  │     │    │  Phase 70%/30%:   │    │
└────────────────────┘      └──────────────────┘     │ Upside-down Grid│     │  Team Solve Pose+kVp/mAs!   │
                                                     └─────────────────┘     └─────────────────────────────┘
```

### 3.2 Sample Monster Bestiary (Expanded to 3+ Enemies per Dungeon)
| Enemy ID | Dungeon | Silhouette / Palette Reference | Attack Pattern & Telegraph | Clinical Metaphor |
|---|---|---|---|---|
| `enemy.mottle_slime` | `scatter_crypt` | `#5FB5FF / #2566D4` noisy dithered slime (`fx.critters.slime`) | ยิงลูก Grain ช้า ๆ แต่แตกกระจาย | **Quantum Mottle** จาก mAs ต่ำเกิน (`DI < -3`) |
| `enemy.artifact_mimic` | `scatter_crypt` | Metallic glint chest w/ `#FFC94A` outline | พุ่งชนตรงแนวหากไม่ถอดเครื่องประดับ | **Radiopaque Necklace/Zipper Artifact** |
| `enemy.scatter_bat` | `scatter_crypt` | 90°-angled purple/violet bat (`#243056` + `#88C8FF`) | ปล่อยวง 45°/90° cone ชัด 1.2s ก่อนยิง | **Compton Scatter Radiation** (`src.reg.iaea-gsr3`) |
| `enemy.extravasation_ooze` | `helix_vortex` | High-pressure cyan/red bubble (`#D93848`) | ขยายวง Pressure AoE — ต้องกด Purge | **Contrast Media Extravasation** (`src.rad.acr-contrast`) |
| `enemy.ferro_imp` | `tesla_quench` | Red metal key/clip floating sprite | ถูกดูดวิ่งเข้าหาแม่เหล็กตรงกลางเป็นเส้นตรง | **Ferromagnetic Projectile Effect** (`src.rad.acr-mr-safety`) |
| `enemy.misaligned_laser` | `bunker_isocenter` | Glowing amber cross turret (`#FFC94A`) | เลื่อนเส้นเลเซอร์เบี้ยว >2 mm ต้องเหยียบสวิตช์ปรับ | **TG-142 Laser ±2mm Error** (`src.rad.aapm-tg142-198-179`) |
| `enemy.muscle_thief_fdg` | `isotope_vault` | Lime glow phantom (`#6FE3C1`) | ดูด HP/Energy เมื่อตัวละครวิ่งหรือเปิดไฟรบกวน | **Brown Fat / Muscle FDG Uptake Artifact** (`src.rad.snmmi-pet`) |

---

## 4. Loot Table, Pity System & Bestiary Cards (`dec.21`)

| Dungeon | Base Clear Rewards | Guaranteed Pity Tokens | Rare Drop (~`8–12%`, Pity Cap 6 Runs) | Codex Card Drop (~`15%`) |
|---|---|---|---|---|
| `dungeon.scatter_crypt` | `140–220 Coins` + `450 EXP` | **`2× token_duty_silver`** | `recipe.alara_apron_plus`, `item.collimator_lens` | `item.card_scattered_photon` (*+2% Scatter Res & 15%-Rule Ref*) |
| `dungeon.helix_vortex` | `320–480 Coins` + `1,800 EXP` | **`3× token_duty_silver`** | `item.injector_guard_t2`, CT Scrubs Blueprint | `item.card_dose_creep` (*+DRL Reference Table Overlay*) |
| `dungeon.tesla_quench` | `550–780 Coins` + `4,200 EXP` | **`4× token_duty_silver` + `1× gold`** | `item.mri_goggles_t3`, `recipe.cryo_coil` | `item.card_tesla_poltergeist` (*+5% Thermal/SAR Res*) |
| `dungeon.bunker_isocenter` | `900–1,200 Coins` + `9,500 EXP` | **`2× token_duty_gold`** | `item.tungsten_collar_t4`, LINAC Uniform Dye | `item.card_isocenter` (*+2mm Visual Snap Marker*) |
| `dungeon.isotope_vault` | `1,300–1,800 Coins` + `18,000 EXP` | **`3× token_duty_gold` + `1× qa_seal`** | `item.tungsten_syringe_shield_t5`, Mastery Aura | `item.card_halflife_chimera` (*+Isotope Decay HUD Timer*) |

*(หมายเหตุ: ผู้เล่นที่ไม่ดรอป Rare Item หลังครบ **6 รอบ** ใช้ `Duty Tokens` ซื้อ Blueprint เดียวกันจาก `shop.duty_quartermaster` ได้ทันที 100% — ไม่ต้องเสี่ยงดวงล้วน)*

---

## 5. Solo AI Clinical Fellows & Dynamic Party Scaling (`dec.11`)

- **Dynamic Scaling Table:**

| Party Makeup | Boss / Mob HP Multiplier | Tactical Burst Timer | Co-op Synergy Bonus |
|---|---:|---:|---|
| `1 Human + 1–3 AI Fellows` | `1.00×` | `20s` (Comfort solo) | `0%` (Base 100% Rewards, Zero Penalty!) |
| `2 Humans (+ AI Fill)` | `1.65×` | `18s` | `+10% Coins & EXP`, `+1 Silver Token` |
| `3 Humans (+ AI Fill)` | `2.35×` | `18s` | `+15% Coins & EXP`, `+1 Silver Token` |
| `4 Humans (Full Party)` | `3.00×` | `16s` | `+25% Coins & EXP`, `+1 Bonus Pity Roll` |

- **AI Clinical Fellows Behavior:**
  - ผู้เล่นเลือกพกเพื่อน AI ได้สูงสุด 3 คน (ปลดล็อกตามเนื้อเรื่อง: **Fellow Sompong** [MRI Tank Shield], **Fellow Mali** [RT/Calm Wave Medic], **Dr. Keng AI** [Positioning/Physics Hint & DPS])
  - AI เดินติดตามเป็นรูปขบวน, กด Skill ป้องกัน/ฮีลตาม Cooldown อัตโนมัติเมื่อผู้เล่น HP ต่ำกว่า `65%`, และช่วยทำ Checkoff ย่อย — แต่ **"คำตอบสุดท้ายของ Boss Burst" ให้ผู้เล่นจริงเป็นคนตัดสินใจเสมอ** เพื่อรักษาคุณค่าการเรียนรู้!
