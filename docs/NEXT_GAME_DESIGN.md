# RADTECH PIXEL — MMORPG Game Design Document (`docs/NEXT_GAME_DESIGN.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!IMPORTANT]
> **Educational & Art Integrity:** กติกาทั้งหมดออกแบบภายใต้สถานะ **SIMULATION ONLY · NOT FOR CLINICAL USE** โดยรักษาสไตล์ 16-bit SNES/GBA Pixel Art ของ `HospitalWorldScene` / `XRayRoomScene` (`32×48` ชิบิ @ `16px` extruded tile, `#10214E` UI) ไว้ 100%

## สรุป (Executive Summary)
- ยกระดับ **RADTECH PIXEL** จาก Single-Case Demo 1 ห้อง ให้เป็น **Educational Medical-Imaging MMORPG** บนเส้นทางหลักสูตร 4 ปีของนักรังสีเทคนิค (`Lv.1 นักศึกษาปี 1` → `Lv.99 ผู้เชี่ยวชาญเฉพาะทางมีใบอนุญาต`)
- เชื่อมโยง **14 Core Player Actions** ตั้งแต่ชีวิตประจำวันใน 13 โซนของโรงพยาบาล การจัดท่าผู้ป่วยแบบ Interactive การปรับ QA ไปจนถึงการตั้งปาร์ตี้ 4 คนลง 5 ดันเจี้ยนรังสี
- ใช้โมเดลความคืบหน้า **RO-Inspired Without Toxic Grind**: Base Level `1–99` + Job/Specialty branching ที่ **`Lv.25`** (4 สายอาชีพหลักอ้างอิงงานคลินิกจริง) + 10 Equipment/Cosmetic Slots + Clinical Mentorship Reputation (`dec.06`)
- ออกแบบด้วยหลัก **Zero Pay-to-Win (`dec.20`)**, **No-FOMO Daily/Weekly Pools**, และระบบ **World Radiography Day (`8 Nov`)**

## สมมติฐาน (Assumptions)
1. ผู้เล่น 1 รอบปกติ (จบเควสต์หลัก + ลงดันเจี้ยนเฉลี่ย 1–2 รอบต่อวัน) จะถึงจุดเลือก Specialization `Lv.25` ภายใน ~3.5–5 ชั่วโมงของการเล่น เพื่อไม่ให้ผู้เล่นใหม่ติดอยู่ในช่วง Tutorial นานเกินไป
2. อุปกรณ์สวมใส่ (PPE / Dosimeter / Coil / Marker) ช่วยเพิ่ม **Safety Stamina (`HEARTS` / `SHIELD`), Move Speed, Stamina Regen, XP/Coin Bonus และ UX Telemetry** แต่ **ห้าม** บิดเบือนฟิสิกส์รังสีจริง (เช่น ไม่เพิ่มค่า kVp/DI แทนการคำนวณของผู้เล่น)
3. การเปลี่ยนจาก Single-player เป็น Online Channel-sharded Hub เป็นแบบ **Opt-in / Offline-Fallback Seamless**: ถ้าไม่มีอินเทอร์เน็ตหรือเลือก Solo Mode เกมยังคงเล่น Clinical Cases และ Solo AI-Companion Dungeons ได้ 100%

## การตัดสินใจหลักที่เกี่ยวข้อง
อ้างอิง [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md): `dec.03`, `dec.04`, `dec.05`, `dec.06`, `dec.08`, `dec.09`, `dec.11`, `dec.18`, `dec.20`.

---

## 1. Core Fantasy & 14 Player Actions Loop

ผู้เล่นสวมบทบาท **นักศึกษา/นักรังสีเทคนิคฝึกหัด** ใน *RADTECH Memorial Hospital* ที่ต้องเติบโตผ่านบททดสอบ 4 ชั้นปี ผสมระหว่าง **Clinical Craft (การตรวจรักษาจำลองที่แม่นยำ)** และ **Hospital MMORPG Adventure (ผจญภัยร่วมเพื่อนแก้ปัญหาเชิงฟิสิกส์รังสีและเซฟตี้ในดันเจี้ยนจำลอง)**

```mermaid
flowchart LR
    H["Hospital Hub (13 Zones)\nรับเควสต์ · คุย Preceptor · แต่งกาย"] --> C["Clinical Wing Stations\nPositioning Rig · Exposure/CT/MRI/RT/PET"]
    C -->|"EXP + Coins + Mentorship + Case Mastery"| K["Academy / QA Lab\nSkill Tree · Codex · Craft Blueprints"]
    K -->|"ปลดล็อก Active Skills + Gear + PPE"| D["5 Radiology Dungeons\nSolo + AI Fellows หรือ 2-4P Co-op"]
    D -->|"Duty Tokens + Rare Cosmetics + Title"| H
```

### ตาราง 14 Core Player Actions
| # | Action ID | Player Action | Core Location | Core Reward / Consequence | Existing Hook / System |
|---:|---|---|---|---|---|
| 1 | `act.walk_explore` | เดินสำรวจ & Fast-Travel 13 โซนโรงพยาบาล | All Hub Zones | ปลดล็อก Porter Warp, พบ Hidden Items, ค่า Exploration | `HospitalWorldScene` + Porter NPC |
| 2 | `act.npc_mentorship` | สนทนา & สะสมค่า Mentorship/Trust กับอาจารย์/เจ้าหน้าที่ | Wards / Lobby | ปลดล็อก Clinical Tips, Side Quests, ส่วนลดร้านค้า (`dec.06`) | `DialogueSystem` + Saved `relationships` |
| 3 | `act.verify_patient` | คัดกรอง 2+ Identifiers, สิทธิ์/ใบส่งตรวจ, Pregnancy/Metal/eGFR/Glucose | Exam Prep Bays | คะแนน Patient Care; ผิดพลาดร้ายแรงถูก Lock-out เพื่อทบทวน | `ProcedureSystem` + Modal Prep Checklist |
| 4 | `act.pose_patient` | จัดท่าผู้ป่วยด้วย Modular Rig (หมุนข้อต่อ, หายใจ, Collimation, R/L Marker) | `XRayRoom` / Trauma | คะแนน Positioning (35/100) + Visual Radiograph Match | `PatientPoseRig` (ใหม่ Phase 1) |
| 5 | `act.calibrate_expose` | ตั้งค่าเทคนิค (`kVp / mAs / SID / CTDI / SAR / Beam`) และกด EXPOSE | Modality Consoles | คะแนน `DI` / `DRL`, รักษา ALARA Hearts, Grade `S/A/B/C` | `ExposureModel` + Modality Calculators |
| 6 | `act.qa_repair` | ซ่อมภาพเสีย & วินิจฉัย Artifact (Noise/Motion/Cutoff/Clipping) | `zone.ward_qa` (Noise Lab) | Calibration Points + ปลดล็อก QA Achievements (`dec.03`) | `qaEngine` |
| 7 | `act.learn_quiz` | อ่าน Radiation Codex & สอบ Quiz วิชาชีพ / สอบชั้นปี | `zone.academy` / `L` Menu | EXP, Skill Points Bonus, License Rank Clearances | `LessonSystem` (`lessons.json`) |
| 8 | `act.spec_skill` | อัปเกรด Skill Nodes ใน Common + 4 Specialty Trees & จัด 6-Slot Hotbar | `K` Skill Window | ปลดล็อก Active Dungeon Skills & Bedside UX Aids (`dec.10`) | `SkillTreeSystem` |
| 9 | `act.craft_blueprint` | คราฟต์ Lead Markers, Sponge Kits, Phantoms, PPE & Protocol Scrolls | `zone.ward_qa` / `supply_mall` | Deterministic Gear Upgrades (0% break RNG, `dec.05`) | `CraftingSystem` |
| 10 | `act.shop_trade` | ซื้อขายเวชภัณฑ์ อาหาร/กาแฟ Stamina และชุดยูนิฟอร์ม/PPE | 7 Hospital Shops (`dec.04`) | บริหาร Coins & Duty Tokens; ไม่มี Real-money Power | `ShopSystem` |
| 11 | `act.party_form` | จับคู่ปาร์ตี้ 2–4 คน (หรือเรียก AI Fellows ช่วยเล่นเดี่ยว `dec.11`) | `zone.guild_hall` / Rift Gate | Role Synergy Aura + Drop/EXP Co-op Bonus | `PartyManager` + Matchmaker |
| 12 | `act.dungeon_raid` | ลุย 5 ดันเจี้ยน: หลบ Scatter, กดสกิลรักษา/ป้องกัน/สแกน, ปราบบอสคลินิก | 5 Instanced Dungeons | Boss Drops, Duty Tokens (Pity `dec.21`), Leaderboard Rank | `DungeonScene` + `DungeonEngine` |
| 13 | `act.cosmetic_equip` | สวมใส่ PPE, Dosimeter, Badge, Coat & Aura (10 Slots Paper-Doll) | `C` Character Sheet | เพิ่ม Safety Shield/UX Stats + ปรับลุค Pixel ชิบิบน Map | `EquipmentSystem` + `hospital-chars` layers |
| 14 | `act.social_hub` | ส่ง Pixel Emotes, Quick-Chat วิชาชีพ, ดู Showcase และร่วม Seasonal Event | `zone.plaza` / `garden` | Social Badges, Event Souvenirs (Zero FOMO) | `NetworkClient` + Emote Wheel |

---

## 2. RO-Inspired-Yet-Distinct Loop Mapping

| Ragnarok Online Heritage | RADTECH PIXEL Adaptation (เป็นเอกลักษณ์วิชาชีพจริง) | Why It Works Without Breaking Realism |
|---|---|---|
| Prontera Plaza & Fountain | **`zone.plaza` Radiology Plaza & Fountain**: น้ำพุ PixelFX เดิมเป็นจุดรวม Channel Presence, Kafra-style *Porter & Case Board*, และป้ายปีก CT/MRI/RT/NucMed | คงความรู้สึก Town Hub อบอุ่น แต่ทุก NPC และป้ายนำทางสอนโครงสร้างแผนกรังสีจริง |
| Novice → 1st Job Choice | **`Lv.1–24 Intern` → `Lv.25 Specialization`**: นักศึกษาฝึกทุกแผนกก่อนเลือก 1 ใน 4 สายเฉพาะทาง (`General X-Ray`, `CT`, `MRI`, `RT/NucMed`) | สะท้อนการหมุนเวียนฝึกงาน (Clinical Rotation) ปี 2–3 ของ วท.บ.รังสีเทคนิคไทย |
| Active Hotbar F1–F9 + Buffs | **6-Slot Active Clinical/Tactical Hotbar (`1–6`)**: สกิลเช่น *Lead Barrier Dome*, *Precision Collimation Beam*, *Calm Breathing Aura*, *Laser Grid Pulse* | ผสมความมันส์ของ Action Hotbar แต่ทุกสกิลตั้งชื่อและทำ FX จากเครื่องมือแพทย์จริง |
| MVP Boss Hunt + Drop Card | **Radiology Dungeon Boss + Anatomy/Physics Card Collection**: ปราบบอส *Lord Scattered Photon* หรือ *3-Tesla Poltergeist* ได้ภาพ Card ลง `Codex` | เปลี่ยน "การ์ดมอนสเตอร์" เป็น "การ์ดองค์ความรู้คลินิก + Showcase Stats" |
| Paper Doll Armor + Headgear | **10-Slot Clinical Gear + Costume Overlay**: ชุดกาวน์/Scrubs, Dosimeter, Nameplate, Lead Collar, Eye Shield, Marker Charm | เก็บสัดส่วนชิบิ `32×48` 100% แต่เห็นสีเสื้อ/หมวก/ป้ายชื่อ/Badge จริงขณะเดินในโรงพยาบาล |

---

## 3. Level Cap (`Lv.99`), Academic Ranks & EXP Curve

อ้างอิง `dec.09` และหลักสูตร 4 ปีไทย (`src.edu.thai-bsc`):

### 3.1 Piecewise EXP Curve (`Base Level 1 → 99`)
- **Level 1 → 2 (`100 EXP`)** คงไว้เท่ากับ `ProgressionAndSkills` ปัจจุบัน (`chest-pa` Grade S = `+120 EXP` ทำให้ผู้เล่นใหม่ขึ้น `Lv.2` ได้ `1 SP` ทันทีหลังจบเคสแรกตามเทส `progression.spec.ts`!)
- สูตร EXP ที่ต้องใช้เพื่อขึ้นจากระดับ $L$ ไป $L+1$ (สำหรับ $L \ge 1$):
  - **Tier 1 ($L = 1$):** `100` *(Preserve existing unit/E2E baseline)*
  - **Tier 1 ($L = 2..19$, Year 1–2):** $100 + 40 \cdot (L - 1) + 5 \cdot (L - 1)^2$ *(รวม `Lv.1→20` ≈ `18,430 EXP` ≈ 1.5–2 ชม.)*
  - **Tier 2 ($L = 20..49$, Year 3 + First Spec Lv.25):** $1,960 + 180 \cdot (L - 19) + 12 \cdot (L - 19)^2$ *(รวม `Lv.20→50` ≈ `168,900 EXP`)*
  - **Tier 3 ($L = 50..79$, Year 4 Extern):** $18,160 + 550 \cdot (L - 49) + 28 \cdot (L - 49)^2$ *(รวม `Lv.50→80` ≈ `1,004,100 EXP`)*
  - **Tier 4 ($L = 80..98$, Licensed Specialist Endurance):** $59,860 + 1,600 \cdot (L - 79) + 85 \cdot (L - 79)^2$ *(ระดับ Classic RO late-curve ที่สนุกกับ Weekly Dungeons)*

### 3.2 Academic Milestones & Unlocks
| Level Band | Thai / EN Title | Clinical & World Unlock |
|---|---|---|
| `Lv.1–9` | **ปี 1 เตรียมคลินิก (`Pre-Clinical Freshman`)** | `zone.plaza`, `zone.lobby`, `zone.ward_xray` (Room 1), `zone.academy`, Chest PA + Extremitiesพื้นฐาน |
| `Lv.10–24` | **ปี 2 ทักษะจัดท่า (`Sophomore Intern`)** | `zone.ward_qa`, `zone.supply_mall`, `zone.trauma_er` (`Lv.15`), **`dungeon.scatter_crypt` (`Lv.12`)**, Patient Rig Full Chest/Extremity/C-Spine |
| `Lv.25` | **รับเข็มเลือกสายเฉพาะทาง (`Junior Spec Trial`)** | ปลดล็อก **4 Specialization Paths** + `zone.ward_ct` + `zone.guild_hall` + AI Companion Slot #2 |
| `Lv.26–49` | **ปี 3 หมุนเวียนคลินิก (`Clinical Clerk`)** | `dungeon.helix_vortex` (`Lv.28`), `zone.ward_mri` (`Lv.35`), **`dungeon.tesla_quench` (`Lv.45`)**, Party 4 คนเต็มรูปแบบ |
| `Lv.50–74` | **ปี 4 นักศึกษาฝึกปฏิบัติการ (`Senior Extern`)** | `zone.ward_rt` (`Lv.55`), `zone.ward_nucmed` (`Lv.62`), **`dungeon.bunker_isocenter` (`Lv.65`)** |
| `Lv.75–89` | **เตรียมสอบขึ้นทะเบียนฯ (`License Candidate`)** | ปลดล็อก **Secondary Specialty Cross-Mastery (`Lv.75`)**, **`dungeon.isotope_vault` (`Lv.80`)**, Mock Board Exam Arena |
| `Lv.90–99` | **นักรังสีเทคนิคเชี่ยวชาญ (`Licensed Specialist`)** | Heroic Modifiers, Preceptor Aura Cosmetics, Hall of Fame Benchmark, Capstone `title.master_radiographer` |

---

## 4. Character Sheet, 10 Equipment Slots & Paper-Doll Spec

รักษาขนาด sprite พื้นฐาน `32×48` (`hospital-chars.png` 7 roles × 16 frames) และเพิ่ม **Layered Cosmetic Rendering** บน Base Body 3 ชั้น (ไม่ทำลาย Silhouette เดิม):
1. `layer.body` (`32×48` base anatomy & skin tone)
2. `layer.uniform` (สี Scrubs / Lab Coat / Lead Apron Trim ที่เปลี่ยน Palette swap หรือ Overlay pixel-aligned ตาม ID)
3. `layer.accessory` (Badge, Headwear, Halo/Aura เหนือศีรษะที่เปิด-ปิดได้)

### ตาราง 10 Equipment & Cosmetic Slots
| Slot # | Slot ID | Display Name | Stat Effects (Combat/UX Only — Never Bends Physics!) | Visual Layer Impact |
|---:|---|---|---|---|
| 1 | `slot.uniform` | Uniform / Lab Coat | Base Stamina/HP (`+10..+80`), Move Speed | เปลี่ยนสีชุด/ปกเสื้อบน Sprite `32×48` |
| 2 | `slot.apron` | Radiation PPE (`0.5 mm Pb eq`) | Scatter Damage Reduction (`5%..30%`) ใน Dungeon | แถบ Apron / Thyroid Collar Pixel Overlay |
| 3 | `slot.dosimeter` | OSL / TLD Badge (`OAP`) | แสดง Dose telemetry + Bonus ALARA Coin/EXP (`+5%..+15%`) | จุดสี Badge ที่หน้าอกซ้าย & Mini Icon |
| 4 | `slot.markers` | Radiopaque R/L Markers | ลด cooldown สลับข้าง R/L + Combo Score multiplier (Non-truth) | ไม่มีผลบนโลก (แสดงใน StationDrawer) |
| 5 | `slot.eyewear` | Leaded Glasses / MRI Goggles | ต้าน Blind / Scatter Flash Duration (`-15%..-40%`) | กรอบแว่น pixel บน `32×48` & `64×64` portrait |
| 6 | `slot.footwear` | Clinical Shoes | Dungeon Move Speed (`+5%..+20%`), Dash Cooldown `-10%` | สีรองเท้า (`#1A4096` / ขาว / ทอง) |
| 7 | `slot.tool_main` | Portable Calibration Tool | Active Skill Potency ใน Dungeon (`+10..+60` Shield/Heal) | ถือคลิปบอร์ด / Collimator Laser Pointer |
| 8 | `slot.badge_aura` | Specialization Emblem | เปิด Aura ประจำสายเฉพาะทาง + Party Synergy `+3%` | `pixelfx` halo/sparkle เล็ก ๆ เมื่อเปิด |
| 9 | `slot.headwear` | Surgical Cap / RN Pin / Halo | Cosmetic 100% (+1%..+5% Coin convenience เท่านั้น) | หมวก / กิ๊บ / Röntgen Pin |
| 10 | `slot.title` | Rank / Event Title Plate | Display Prefix บน Nametag & Profile Card | แสดงใต้/เหนือหัวบน World Channel |

---

## 5. UX, Anti-FOMO, Accessibility & Seasonal Events

### 5.1 Wireframe หน้าต่าง Character & Inventory (`C` / `B`)
```
+-------------------------------------------------------------------------+
| [ Character ]  [ Skills ]  [ Bag/Gear ]  [ Quests ]  [ Codex ]   [ X ]  |
+---------------------------+---------------------------------------------+
|  Lv.25 Senior Chest Clerk |  Clinical Stats (SIMULATION)                |
|  EXP  [████████░░] 82%    |  Safety HP   : 140/140   Scatter Res : 25%  |
|  Spec : General X-Ray     |  Focus SP    : 60/60     Move Speed  : 112% |
|                           |  OAP Year Est: 0.42 / 20 mSv (Safe)         |
|   [Head]   +--------+     +---------------------------------------------+
|   [Eyes]   | 32x48  |     |  Paper-Doll Slots (6 Gear + 4 Cosmetic)     |
|   [Apron]  | Pixel  |     |  [Uniform: Intern Scrubs] [PPE: 0.5mm Pb]   |
|   [Badge]  | Chibi  |     |  [Dosimeter: OSL-01]      [Tool: Collimator]|
|   [Shoes]  | Loop   |     |  [Emblem: Golden Ray]     [Respec Skills]   |
+------------+--------+-----+---------------------------------------------+
```

### 5.2 กติกา Anti-FOMO & Accessibility
- **Weekly Duty Allowance (แทน Daily Stress):** ภารกิจประจำวัน (`Daily Clinical Round`) สามารถสะสมทบยอดได้สูงสุด **3 วัน (`3/3` charges)** และโบนัส Dungeon (`Rested Bonus`) สะสมได้ **7 วัน** — นักศึกษาที่มีสอบหรือขึ้นเวรจริงไม่เสียเปรียบ
- **Zero-Penalty Misses:** อีเวนต์ตามฤดูกาลไม่ลบของสะสมเก่า; Blueprints/Cosmetics อีเวนต์ปีก่อนจะกลับมาใน `Academy Archive Shop` ด้วย `Duty Tokens` เสมอ
- **Thai Typography & Reduced Motion:** ใช้ `Noto Sans Thai` + `Silkscreen` ผ่าน `ThaiText` (`Intl.Segmenter`), ตั้งสวิตช์ `fontScale` (`normal` 1.0x / `large` 1.25x), `Reduced Motion` (ตัดแฟลชเหลือ ≤ 3 flashes/s ตาม `src.tech.wcag-231` และปิด Screen Shake) และ `Colorblind Telemetry Mode` (ใช้สัญลักษณ์ ✓/▲/✕ คู่สีเขียว/เหลือง/แดงเสมอ)

### 5.3 Seasonal Events Calendar (Non-FOMO)
1. **`evt.roentgen_week` (สัปดาห์ 8 พ.ย. — World Radiography Day):** ลานน้ำพุประดับป้ายครบรอบค้นพบรังสีเอกซ์ 1895 (`src.edu.world-rad-day`), มินิเกมถ่ายภาพมือประวัติศาสตร์ของ Mrs. Röntgen (จำลอง), ปลดล็อก Title `ทายาทเรินต์เกน`
2. **`evt.alara_safety_month` (เม.ย. — OAP Safety Drill):** ตรวจวัด Shielding รอบโรงพยาบาล + Boss Co-op Time Attack ที่วัดคะแนนจาก Dose ต่ำสุด
3. **`evt.exam_bootcamp` (ก.พ. & ส.ค. — National Licensure Prep):** Quiz Arena Marathon เตรียมสอบขึ้นทะเบียนฯ โดยไม่จำกัดรอบและแจก `Academy Codex Covers`
