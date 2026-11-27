# RADTECH PIXEL — Skill Tree & Specialization Blueprint (`docs/NEXT_SKILL_TREE.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!IMPORTANT]
> **Scientific Truth Guardrail (`AGENTS.md` #6 & `dec.10`):** สกิลในเกม **ห้าม** บิดเบือนความถูกต้องทางวิทยาศาสตร์ (ห้ามเปลี่ยนสูตร `ExposureModel.ts`, ห้ามหลีกเลี่ยง eGFR/Pregnancy check, ห้ามแก้ค่า `DRL`/`OAP` จริง) — สกิลส่งผลเฉพาะ **UX Telemetry/Guides ในคลินิก** และ **Tactical Shield/Heal/Move/Cleanse ในดันเจี้ยน** เท่านั้น

## สรุป (Executive Summary)
- ออกแบบโครงสร้าง Skill Tree ขยายต่อจาก `src/data/skills.json` (`16` โหนดเดิม 4 สาขา) ให้เป็น **Common Hospital Core (`12` โหนด)** + **4 Specialization Paths (`4 × 16 = 64` โหนด)** รวม **76 โหนดเต็มรูปแบบ (`Full Expansion`)** โดยส่งมอบเวอร์ชันเล่นจริงแรก (**MVP Vertical Slice v1**) ที่ **30 โหนด (`6 Common + 4×6 Spec`)** (`dec.10`)
- รักษา Backward Compatibility 100%: โหนดเดิมทั้งหมด **16 โหนด** ถูก Map กลับเข้าโครงสร้างใหม่โดยไม่ทำให้ Save v6/v7 เดิมพัง
- **Skill Point Economy Proof:** รวม SP ตลอดเส้นทาง `Lv.1–99` (`98` Level-up + `6` Clinical Tier + `6` Exam/Milestone = **`110 SP`**) ออกแบบให้ผู้เล่นเลือกสายหลัก 1 สาย + สายรอง 1 สาย + Common Core เต็มได้ **โดยไม่เกิด Dead-end** พร้อมระบบ Respec ฟรีถึง `Lv.25` (`dec.12`)
- แสดงโครงสร้าง **4 Build Archetypes** ทั้งสำหรับเล่นคนเดียว (Solo), ปาร์ตี้ (Party Support/Tank/Burst) และการสอบปฏิบัติคลินิก

## สมมติฐาน (Assumptions)
1. ผู้เล่นเลือก **Primary Specialization** ได้ที่ **`Lv.25`** และปลดล็อก **Secondary Specialization (Cross-Mastery)** ได้ที่ **`Lv.75`**
2. Hotbar ในดันเจี้ยนรองรับ **6 Active Slots (`Key 1–6`) + 1 Emergency Potion/Medkit (`Key Q`)**, ส่วน Passive & Clinical UX Skills ทำงานอัตโนมัติ (หรือกด Toggle `Show Guides` ใน `Settings`)
3. ทุก Node ใช้ `SkillNodeDef` schema เดิมใน `skills.json` ขยายฟิลด์ `branch`, `specRequired`, `kind` (`passive_ux | active_dungeon | synergy`), `maxLevel`, `costPerLevel`, `fxId`, `cooldownMs`

## การตัดสินใจหลักที่เกี่ยวข้อง
อ้างอิง [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md): `dec.09` (`Lv.99` + Spec Lv.25), `dec.10` (30 nodes v1 / 76 nodes full), `dec.12` (Free respec ≤Lv.25).

---

## 1. Visual Architecture: Common Core + 4 Specializations (Mermaid DAG & UI Wireframe)

```mermaid
flowchart TB
    ROOT["skill.common.t1_id_highlight\nเช็ก ID ผู้ป่วย (2+ Identifiers)"]
    ROOT --> COM_MET["skill.common.t1_metal_cue\nตรวจโลหะ/เครื่องประดับ"]
    ROOT --> COM_ALARA["skill.common.t1_alara_heart\nALARA Heart +1"]
    COM_ALARA --> COM_EMPATH["skill.common.t2_empathy_aura\nสื่อสารลดกังวล / Party Heal"]
    COM_MET --> COM_DASH["skill.common.t2_swift_scrubs\nTriage Dash / Speed"]
    COM_EMPATH --> GATE25{"Lv.25 Clinical Checkoff Gate\nเลือก Primary Specialization"}
    COM_DASH --> GATE25

    GATE25 --> S1["Path 1: General X-Ray & Trauma\nPositioning Guides · 15%-kVp · Collimator Beam"]
    GATE25 --> S2["Path 2: CT & Contrast Safety\nHelix Timing · eGFR Scanner · Injector Shield"]
    GATE25 --> S3["Path 3: MRI & Functional Safety\nGauss Pulse · Zone Barrier · SAR Coolant"]
    GATE25 --> S4["Path 4: RT & Nuclear Medicine\nTG-142 Laser · OAR Aegis · Isotope Purge"]
```

### ASCII Wireframe หน้าต่าง Skills (`Key K`) — v1 & Full Tabs
```
+-------------------------------------------------------------------------------+
|  SP คงเหลือ: 8   [ Common Core ] [ General X-Ray* ] [ CT ] [ MRI ] [ RT/Nuc ] |
+----------------------------------------+--------------------------------------+
|  Tier 1  [O ID-2]───[O Metal]──[O ♥+1] |  Selected Node Details               |
|             │          │         │     |  [ICON] skill.xray.t2_collimator_ray |
|  Tier 2  [● Swift]  [● Calm]   [O Dose]|  "Precision Collimation (Active)"    |
|                        │               |  Lv: 1/3  | Cooldown: 8s | Type: AoE  |
|  ===== Lv.25 Unlock Spec ============= |  Clinic: ปรับกริด Snapshot ±2cm      |
|  Tier 3  [★ T7 Guide]─┬─[★ Rotation]   |  Dungeon: ยิงลำแสงแคบ 160 DMG + ตัด  |
|                       └─[★ Collimator] |  เกราะ Scatter บนเป้าหมาย            |
|  Tier 4  [🔒 15%-Rule]  [🔒 ALARA Dome] |  Prereq: skill.common.t1_alara_heart |
|                                        |  [ อัปเกรด (-1 SP) ] [ ใส่ Hotbar 3 ] |
+----------------------------------------+--------------------------------------+
|  Active Hotbar (Dungeon): [1:Lead Dome] [2:Heal Aura] [3:Collimator] [4..6]   |
+-------------------------------------------------------------------------------+
```

---

## 2. Backward Compatibility: Mapping 16 Legacy Skills → New Architecture

ทุก ID ใน `src/data/skills.json` ปัจจุบันยังคงใช้งานและ Migrate ได้แบบ 1:1 ผ่าน Alias/ID Keep:
| Existing Node (`src/data/skills.json`) | Tier | New Branch Placement | MVP v1 Included? |
|---|---:|---|:---:|
| `pc-identifier-highlight` | T1 | Common (`skill.common.t1_id_highlight`) | ✅ |
| `pc-metal-alert` | T1 | Common (`skill.common.t1_metal_alert`) | ✅ |
| `pc-calm-breath` | T2 | Common (`skill.common.t2_calm_breath`) | ✅ |
| `pc-empathy-coins` | T3 | Common (`skill.common.t3_empathy_coins`) | Full (or Spec passive) |
| `pos-t7-guide` | T1 | Spec 1 General X-Ray (`skill.xray.t1_t7_guide`) | ✅ |
| `pos-scapula-cue` | T2 | Spec 1 General X-Ray (`skill.xray.t2_scapula_cue`) | ✅ |
| `pos-rotation-snap` | T3 | Spec 1 General X-Ray (`skill.xray.t3_rotation_snap`) | ✅ |
| `pos-collimate-snap` | T4 | Spec 1 General X-Ray (`skill.xray.t4_collimate_snap`) | Full |
| `exp-tech-chart` | T1 | Spec 1 General X-Ray (`skill.xray.t1_tech_chart`) | ✅ |
| `exp-di-meter` | T2 | Common / Physics Core (`skill.common.t2_di_meter`) | ✅ |
| `exp-15pct-helper` | T3 | Spec 1 General X-Ray (`skill.xray.t3_15pct_helper`) | ✅ |
| `exp-review-xray-layers` | T4 | Spec 1 General X-Ray (`skill.xray.t4_review_layers`) | Full |
| `rp-alara-heart` | T1 | Common (`skill.common.t1_alara_heart`) | ✅ |
| `rp-dose-meter` | T2 | Common (`skill.common.t2_dose_meter`) | ✅ |
| `rp-marker-remind` | T3 | Spec 1 General X-Ray (`skill.xray.t3_marker_remind`) | Full |
| `rp-alara-bonus` | T4 | Spec 1 General X-Ray (`skill.xray.t4_alara_bonus`) | ✅ |

---

## 3. Full Skill Catalog (`30` v1 Nodes / `76` Full Expansion Nodes)

### 3.1 Common Core (`12` Nodes Full / `6` Nodes MVP v1 · Max `18 SP`)
| Node ID | Tier | MVP | MaxLv | Type | Effect (Clinic UX + Dungeon Tactical) |
|---|---|:-:|---:|---|---|
| `skill.common.t1_id_highlight` | T1 | ✅ | 1 | `passive_ux` | Highlight 2+ Patient Identifiers; Dungeon: `+5% Accuracy` ในคำถาม Checkoff |
| `skill.common.t1_metal_alert` | T1 | ✅ | 1 | `passive_ux` | เตือนวัตถุโลหะก่อนกด EXPOSE/MRI; Dungeon: แจ้งเตือน Hazard ล่วงหน้า `+0.4s` |
| `skill.common.t1_alara_heart` | T1 | ✅ | 2 | `passive_ux` | ALARA Retake Shield `+1 Heart` / level (max +2); Dungeon: `+20` Max Shield HP |
| `skill.common.t2_di_meter` | T2 | ✅ | 2 | `passive_ux` | แสดงแถบสี Target `DI [-1,+1]` บน Console (ไม่เฉลยตัวเลข); Dungeon: Weak-point Sight |
| `skill.common.t2_calm_breath` | T2 | ✅ | 2 | `active_dungeon` | Active (`CD 10s`): ชะลอ Breath Bar ในคลินิก + **Calming Wave (`heal 35..55 + 15% MoveSlow cleanse`)** (`fx.holy.heal_aoe`) |
| `skill.common.t2_swift_scrubs` | T2 | ✅ | 1 | `active_dungeon` | Active (`CD 6s`): **Triage Dash** พุ่งหลบ 110 px พร้อม I-frame 0.25s + เพิ่มเดินไวใน Hub `+12%` (`fx.status.haste`) |
| `skill.common.t2_dose_meter` | T2 | — | 2 | `passive_ux` | แสดง Estimate Dose vs DRL bar แบบเรียลไทม์ (`OAP/ICRP 135`) |
| `skill.common.t3_empathy_coins` | T3 | — | 2 | `passive_ux` | Zero-Retake Coin/Mentorship +10%/+20% (ไม่แก้เกณฑ์คะแนนคลินิก) |
| `skill.common.t3_lead_barrier` | T3 | — | 2 | `active_dungeon` | Active (`CD 14s`): กางโดม Lead Shield ป้องกัน Scatter ปาร์ตี้ 3 วินาที (`fx.scifi.force_field`) |
| `skill.common.t3_dosimeter_ping` | T3 | — | 1 | `passive_ux` | Auto-ping เตือนเพื่อนร่วมทีมที่ยืนในโซน Primary Beam |
| `skill.common.t4_protocol_recall` | T4 | — | 1 | `passive_ux` | ลดเวลา Cooldown ของสล็อต Hotbar ทั้งหมดในปาร์ตี้ `-8%` |
| `skill.common.t4_second_look` | T4 | — | 2 | `active_dungeon` | Active (`CD 18s`): ชุบสติ/ยกเลิก Stun & Blind ให้เพื่อนร่วมปาร์ตี้ 1 คน (`fx.holy.blessing`) |

### 3.2 Path 1: General Radiography & Trauma Specialist (`16` Nodes / `6` v1 · Max `26 SP`)
เน้น Position Snap Guides, Collimation Precision, 15%-kVp Rule และ High-Precision Single-Target Beam ในดันเจี้ยน
- **v1 (`6` nodes, `10 SP` max):**
  1. `skill.xray.t1_t7_guide` (`Max 1`): แสดงเส้นเล็ง T7/C4/Nasion Overlay บน Pose Rig
  2. `skill.xray.t1_tech_chart` (`Max 2`): เปิดปุ่มดู Reference Technique Chart ระหว่างฝึก
  3. `skill.xray.t2_scapula_cue` (`Max 2`): เตือนภาพซ้อน Scapula + Active **Scapula Retract Strike** (`CD 5s`, เจาะเกราะมอนสเตอร์ `125 DMG`, `fx.melee.thrust`)
  4. `skill.xray.t3_rotation_snap` (`Max 2`): ล็อกมุมข้อต่อเป็นขั้น `2°` + Active **Collimation Laser Ray** (`CD 8s`, เส้นเลเซอร์ตัดเกราะ Scatter `180 DMG`, `fx.arcane.beam`)
  5. `skill.xray.t3_15pct_helper` (`Max 1`): เครื่องคิดเลขช่วยจำ `±15% kVp ↔ ÷2/×2 mAs` (ให้ผู้เล่นกดใช้เป็นเครื่องมือ แต่ต้องตัดสินใจเอง)
  6. `skill.xray.t4_alara_bonus` (`Max 2`): Active Capstone **Supreme ALARA Dome** (`CD 20s`, โล่ดูดซับดาเมจ + โบนัส Gold/Score เมื่อ Zero-Retake, `fx.holy.divine_shield`)
- **Full Extension (+10 nodes, `+16 SP`):** `skill.xray.t2_grid_cut_guard` (Grid cutoff guide), `skill.xray.t2_heel_effect_cue` (Cathode-Anode tip), `skill.xray.t3_marker_remind` (R/L auto-glow alert), `skill.xray.t3_mobile_ap` (Trauma SID 100cm quick toggle), `skill.xray.t3_pediatric_drop` (Image Gently toggle), `skill.xray.t4_collimate_snap`, `skill.xray.t4_review_layers` (Inspect bone/heart/lung overlay), `skill.xray.t4_snap_expose` (Reduce boss tactical timer lag), `skill.xray.t4_ortho_precision` (+Crit vs artifact mobs), `skill.xray.t4_master_beam` (Master Active Ultimate `CD 30s`, `fx.scifi.warp_in`).

### 3.3 Path 2: CT & Cross-Sectional Specialist (`16` Nodes / `6` v1 · Max `26 SP`)
เน้น Volumetric Dose (`CTDIvol / DLP`), Renal/eGFR Check, Power Injector Shield และ Helical AoE Sweeps
- **v1 (`6` nodes, `10 SP` max):**
  1. `skill.ct.t1_renal_scanner` (`Max 1`): Highlight ค่า eGFR & ประวัติ Metformin ใน Chart
  2. `skill.ct.t1_pitch_compass` (`Max 2`): แสดงแถบสมดุล Pitch vs Motion Hint
  3. `skill.ct.t2_helix_sweep` (`Max 2`): Active (`CD 7s`) **Helical Ring Sweep** โจมตีวงรอบตัว + ลดความเร็วมอนสเตอร์ (`fx.scifi.energy_core`)
  4. `skill.ct.t3_extravasation_aid` (`Max 2`): Active (`CD 12s`) **Osmolarity Purge** ล้าง Debuff พิษ/บวมน้ำให้ทีม + Heal (`fx.nature.healing_bloom`)
  5. `skill.ct.t3_drl_warden` (`Max 1`): เตือนทันทีเมื่อ DLP เข้าใกล้ `85%` ของ ICRP 135 75th percentile
  6. `skill.ct.t4_cone_reconstruction` (`Max 2`): Active Capstone **Iterative Reconstruction Burst** ลด Dose penalty ทีมในบอส + AoE (`fx.scifi.scanner`)
- **Full Extension (+10 nodes, `+16 SP`):** Contrast Flush Buff, Metal Artifact Reduction Aura, Bolus Tracking Timing cue, Pediatric CT Size-Specific Dose Indicator (SSDE), Dual-Energy Switch, Vascular Phase Window, Head Tilt Alert, 3D MPR Inspect Aid, Low-Dose Scout Guard, 128-Slice Overdrive (`fx.scifi.emp_blast`).

### 3.4 Path 3: MRI & Functional Safety Specialist (`16` Nodes / `6` v1 · Max `26 SP`)
บทบาท **Safety Guardian / Zone Defender** — เน้นคุม Magnetic Projectile, Zone I–IV Access Control และ SAR Cooling
- **v1 (`6` nodes, `10 SP` max):**
  1. `skill.mri.t1_ferro_wand` (`Max 1`): Ferromagnetic Wand Telemetry เตือนวัตถุต้องสงสัยใน Zone II
  2. `skill.mri.t1_sar_gauge` (`Max 2`): Thermal SAR Indicator แสดงขอบ Normal vs 1st-Level Mode
  3. `skill.mri.t2_gauss_shield` (`Max 2`): Active (`CD 9s`) **5-Gauss Containment** ดึง/ผลักมอนสเตอร์ออกจากตัวพร้อมเกราะ (`fx.scifi.force_field`)
  4. `skill.mri.t3_cryo_coolant` (`Max 2`): Active (`CD 11s`) **Cryo Mist Cool** ล้าง Burn/Thermal SAR spike ของเพื่อนร่วมทีม (`fx.ice.frost_nova`)
  5. `skill.mri.t3_zone_interlock` (`Max 1`): ป้องกันเผลอเปิดประตู Zone III→IV ขณะมีวัตถุโลหะในมือ (Auto-warning prompt)
  6. `skill.mri.t4_quench_wall` (`Max 2`): Active Capstone **Cryogen Exhaust Dome** อมตะรับ Quench AoE ของบอส 2.5s (`fx.ice.freeze`)
- **Full Extension (+10 nodes, `+16 SP`):** Implant Conditional Lookup, TR/TE Contrast Preview Hint, Phase-Wrap Swap Hint, Acoustic Ear-Plug Aura (`+Stun Res`), K-Space Trajectory Pulse, Parallel Imaging Speedup, Flow-Void Radar, Coil Tune Support, Quench Drill Sprint, Tesla Bastion (`fx.lightning.plasma_ball`).

### 3.5 Path 4: Radiotherapy & Nuclear Medicine Specialist (`16` Nodes / `6` v1 · Max `26 SP`)
บทบาท **Precision Planner & Isotope Controller** — เน้น Target Contour (`GTV→PTV`), OAR Sparing, `TG-142` Calibration และ `18F-FDG` Time/Decay
- **v1 (`6` nodes, `10 SP` max):**
  1. `skill.rt.t1_isocenter_cross` (`Max 1`): แสดงเส้นเลเซอร์ Crosshair `±2mm` ในห้อง LINAC Simulator
  2. `skill.rt.t1_decay_clock` (`Max 2`): ตัวจับเวลา Half-Life ($^{18}\text{F}$ / $^{99m}\text{Tc}$) & Glucose Check Reminder (`< 120 / 200`)
  3. `skill.rt.t2_tungsten_wall` (`Max 2`): Active (`CD 8s`) **Tungsten Apron Barrier** สะท้อนกระสุนกัมมันตรังสี (`fx.holy.shield`)
  4. `skill.rt.t3_imrt_beamlet` (`Max 2`): Active (`CD 10s`) **MLC Sculpted Strike** ยิงเฉพาะศัตรูโดยไม่โดน NPC/OAR พันธมิตร (`fx.arcane.missiles`)
  5. `skill.rt.t3_uptake_serenity` (`Max 1`): เตือน Uptake Window (`55–65 min`) และ Patient Resting state
  6. `skill.rt.t4_bragg_convergence` (`Max 2`): Active Capstone **Isocenter Convergence** รวมดาเมจ/ฮีลในจุดเดียวตามจุดเลเซอร์ (`fx.holy.holy_pillar`)
- **Full Extension (+10 nodes, `+16 SP`):** OAR Cord Shielding Aura, CBCT Coincidence Check, Time-Distance-Shielding Stride, Bolus Compensator, Wedge Filter Angle Aid, Contamination Spill Kit (`Active Cleanse`), SUV Normalization Cue, Brachytherapy Safe Zone, Hot-Lab Exhaust Boost, Photon Sanctuary.

---

## 4. Skill Point Budget Proof & 4 Playable Builds

### 4.1 Exact SP Math Proof
- **แหล่งที่มาของ SP (ทั้งหมดตลอด Lv.1–99):**
  - Base Level Ups (`Lv.2` ถึง `Lv.99`): **`98 SP`** (`Lv.1` มี `0 SP`; แต่ละเลเวลที่ขึ้นได้ `+1 SP`)
  - Clinical Checkoff Quests (`q3`, `dept.xray`, `dept.ct`, `dept.mri`, `dept.rt`, `dept.nuc`): **`6 SP`**
  - Academic Promotion Exams (Year 2, Year 3, Year 4, Licensure Mock, Practical Board, Master): **`6 SP`**
  - **Grand Total Lifetime SP = `98 + 6 + 6 = 110 SP`**
- **SP ที่ใช้เพื่ออัปเต็มสายในแต่ละระดับ:**
  - **MVP v1 (เป้าหมายถึง `Lv.25–30`):** มี ~`24–32 SP`; อัป Common v1 เต็ม (`9 SP`) + Specialty v1 1 สายเต็ม (`10 SP`) + Cross-utility (`5 SP`) = **`24 SP`** → เหลือเฟือและไม่มี Dead-end
  - **Full Expansion (`76` โหนด):** Max ทั้ง Common (`18 SP`) + 4 สาย (`4 × 26 = 104 SP`) = **`122 SP`** → ด้วยงบ **`110 SP`** ผู้เล่นสามารถอัป **Common Core เต็ม (`18`) + Primary Spec เต็ม (`26`) + Secondary Spec เต็ม (`26`) + Flex Spares (`40 SP` ลงสายที่ 3–4 หรือ Passive รวม)** จึงไม่ติด Dead-end และยังสร้างตัวตนได้ต่างกัน!

### 4.2 4 Recommended Builds
| Build Archetype | Core Tree Focus | 6-Slot Hotbar Loadout | Role in 4-Player Dungeon |
|---|---|---|---|
| **1. Precision Radiographer (Solo/Sniper)** | Common `12` + Spec 1 (`26`) + Flex RT (`10`) | `Dash`, `Scapula Strike`, `Collimator Beam`, `Calm Wave`, `Lead Barrier`, `Master Beam` | ทำ Single-target DPS แม่นจุดอ่อน + สอบ Position Boss ได้เร็ว |
| **2. Contrast Tactician (CT AoE/Cleanse)** | Common `12` + Spec 2 (`26`) + Spec 1 (`12`) | `Dash`, `Helical Sweep`, `Osmolarity Purge`, `Calm Wave`, `Reconstruction Burst`, `Lead Barrier` | ล้างสถานะผิดปกติ + คุม AoE กลุ่มมอนสเตอร์และเช็ก DRL |
| **3. Zone-IV Sentinel (MRI Tank/Protector)** | Common `16` + Spec 3 (`26`) + Flex (`8`) | `Dash`, `5-Gauss Containment`, `Cryo Cool`, `Lead Barrier`, `Cryogen Dome`, `Second Look` | ยืนแนวหน้ารับแรงกระแทก/Projectile ล้างความร้อนให้ทั้งปาร์ตี้ |
| **4. Isocenter Medic (RT/NucMed Support)** | Common `14` + Spec 4 (`26`) + Spec 3 (`10`) | `Dash`, `Calm Wave`, `Tungsten Barrier`, `MLC Strike`, `Isocenter Convergence`, `Second Look` | ฟื้นฟูทีม ป้องกัน OAR และควบคุม Half-Life Mechanics ของบอส |

---

## 5. Respec Economy & Unit Validation Rules
- **Respec ฟรีไม่จำกัด (`0 Coins`):** เมื่ออยู่ที่ `zone.academy` หรือ `zone.guild_hall` และตัวละครมี `Base Level ≤ 25` (`dec.12`)
- **Respec หลัง `Lv.25`:** ใช้ Coins ที่หาได้ในเกม (`cost = 200 + 25 × baseLevel`, สูงสุด `2,675 Coins` @ `Lv.99`) **ไม่มี Cash-shop Reset Tome**
- **Data Contract Enforcement (`validate-data.ts`):** ตรวจทุก Node ว่า `prereq` เป็น Acyclic DAG, ไม่เชื่อมข้าม Branch ที่ล็อกโดย Spec โดยไม่มี Gate, `v1` active flags รวมได้ exact `30` nodes (`6 Common + 24 Spec`), และทุก `passive_ux` node ไม่มีตัวแปรแก้ไขค่า Physics `ExposureModel`
