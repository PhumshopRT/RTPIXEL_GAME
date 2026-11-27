# RADTECH PIXEL — World Map & 13-Zone Architecture (`docs/NEXT_WORLD_MAP.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!IMPORTANT]
> **Seamless Continuity From Current Map:** โซนเริ่มต้น `zone.plaza` และ `zone.lobby` รักษาแผนที่ `src/data/maps/hospital.json` (`42×26` tiles @ `16px`, `hospital-tiles.png` `252×18` extruded `1px`, Zoom `3x`) เป็นจุดศูนย์กลาง 100% เพื่อไม่ให้เสียผลงานปัจจุบันและขยายต่อด้วย **Tile Transitions + Lazy Zone Bundles** แทนการยัดทั้ง 13 โซนลงแผนที่ผืนเดียวที่หนักเกินไป

## สรุป (Executive Summary)
- ขยายแผนที่โรงพยาบาลจาก **1 Courtyard (`42×26` tiles) + 1 Room** เป็น **13 Interconnected Zones** ครอบคลุมทุกแผนกรังสีวิทยา, ห้องฝึกฟิสิกส์/QA (`Noise Lab`), ตลาด/ร้านค้า 7 แห่ง, อะคาเดมี, สวนอนุสรณ์ Röntgen & Dungeon Rift, และ Guild Hall
- ออกแบบความเชื่อมโยงเป็น **Acronym-Clear Hub Graph**: ทุกโซนตรวจสอบความสามารถในการเดินถึง (`reachability`, `collision`, `warp parity`) ด้วย `tools/validate-maps.ts` อัตโนมัติ (ขยายจาก BFS เช็กปัจจุบัน)
- ยกระดับ UX นำทางตาม `dec.22`: เปลี่ยนหน้า Map เดิมที่เป็น bullet text (`MenuModals.ts:643-658`) เป็น **Interactive 13-Zone Hospital Atlas** พร้อม Quest Pins, Level Gate Tags และ **Porter Fast-Travel Network**
- แบ่ง Asset Map Tiles/Props เป็น **Lazy-Loadable Zone Packs** (`< 350 KB` ต่อแพ็ก) เพื่อรักษา Initial Load < 2s บน GitHub Pages

## สมมติฐาน (Assumptions)
1. แผนที่แต่ละ Zone ใช้ Tiled JSON Format (`16×16` tiles @ `extrude 1px`, margin `1`, spacing `2`) และ Zoom Scale `2x–3x` ให้ขนาดตัวละคร `32×48` ดูสมส่วนเท่าเดิมทุกห้อง
2. 4 Wing Doors ที่ปิดอยู่ (`door-ct`, `door-mri` ใน `hospital.json` + ปีก `RT` / `NucMed` ที่เพิ่มทางด้านขวา/เหนือ) จะถูกเปิดตาม Academic Level & Prerequisite Clearance
3. ระบบ Multiplayer Channel ใช้ **Per-Zone Room Sharding**: แต่ละโซนสาธารณะ (`plaza`, `lobby`, `academy`, `supply_mall`, `garden`, `guild_hall`) มี Channel ละ 30–50 คน, ส่วน **Clinical Exam Rooms** (`ward_xray`, `ward_ct`, `ward_mri`, `ward_rt`, `ward_nucmed`) เป็น **Solo/Party Instanced** เพื่อให้จัดท่าผู้ป่วยได้อย่างสงบไม่โดนบังจอ

## การตัดสินใจหลักที่เกี่ยวข้อง
อ้างอิง [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md): `dec.03` (`Noise Lab` → `zone.ward_qa`), `dec.14` (Channel-sharded Hub topology), `dec.22` (Interactive World Atlas + Porter Fast Travel).

---

## 1. World Connectivity Graph (13 Zones + 5 Dungeons)

```mermaid
flowchart TB
    PLAZA["zone.plaza\nลานน้ำพุหน้าตึกรังสี (Lv.1)"]
    LOBBY["zone.lobby\nLobby & จุดคัดกรอง/นัดหมาย (Lv.1)"]
    ACADEMY["zone.academy\nสถาบันรังสีเทคนิค & Codex (Lv.1)"]
    SUPPLY["zone.supply_mall\nConcourse ร้านค้า 7 ร้าน & โรงอาหาร (Lv.5)"]
    GARDEN["zone.garden\nสวนเรินต์เกน & Dungeon Rift Portal (Lv.1)"]
    GUILD["zone.guild_hall\nหอพักแพทย์/รุ่นพี่ & Party Queue (Lv.12)"]

    XRAY["zone.ward_xray\nX-Ray Rooms 1-2 (Lv.1+)"]
    QA["zone.ward_qa\nQA / Noise Lab & Craft Bench (Lv.8+)"]
    TRAUMA["zone.trauma_er\nEmergency & Mobile X-Ray (Lv.15+)"]
    CT["zone.ward_ct\nCT Suite & Renal Bay (Lv.25+)"]
    MRI["zone.ward_mri\nMRI Zones I-IV & Screening Lock (Lv.35+)"]
    RT["zone.ward_rt\nLINAC Radiation Therapy Bunker (Lv.55+)"]
    NUCMED["zone.ward_nucmed\nHot Lab & PET/CT Bay (Lv.62+)"]

    D1["dungeon.scatter_crypt (Lv.12+)"]
    D2["dungeon.helix_vortex (Lv.28+)"]
    D3["dungeon.tesla_quench (Lv.45+)"]
    D4["dungeon.bunker_isocenter (Lv.65+)"]
    D5["dungeon.isotope_vault (Lv.80+)"]

    PLAZA <--> LOBBY
    PLAZA <--> ACADEMY
    PLAZA <--> SUPPLY
    PLAZA <--> GARDEN
    LOBBY <--> XRAY
    LOBBY <--> QA
    LOBBY <--> TRAUMA
    LOBBY <--> CT
    LOBBY <--> MRI
    LOBBY <--> RT
    LOBBY <--> NUCMED
    ACADEMY <--> GUILD
    GARDEN --> D1 & D2 & D3 & D4 & D5
    GUILD --> D1 & D2 & D3 & D4 & D5
```

---

## 2. ASCII Macro Campus Grid & Interactive Map UI Wireframe

```
                [ North: Specialty Medical Towers ]
      +---------------+   +---------------+   +---------------+
      | zone.ward_ct  |   | zone.ward_mri |   | zone.ward_rt  |
      | (Lv.25 CT/IV) |   | (Lv.35 Zone4) |   | (Lv.55 LINAC) |
      +-------+-------+   +-------+-------+   +-------+-------+
              |                   |                   |
+-------------+-------------------+-------------------+-------------+
|  zone.ward_xray  |       zone.lobby (Triage)       | zone.ward_qa  |
|  Room 1 & 2      | <--[Cutaway Glass Main Hall]--> | (Noise Lab +  |
|  & Archive       |         Porter Hub #1           |  Craft Bench) |
+--------+---------+---------------+-----------------+-------+-------+
         |                         |                         |
+--------+---------+     +---------+---------+     +---------+-------+
| zone.trauma_er   |<--->|   zone.plaza      |<--->| zone.academy    |
| (Lv.15 Portable) |     | [Fountain] 42x26  |     | Maya Hall/Exams |
+------------------+     +----+---------+----+     +--------+--------+
                              |         |                   |
                    +---------+--+   +--+------------+  +---+-----------+
                    |zone.supply |   | zone.garden   |  |zone.guild_hall|
                    |7 Shops/Cafe|   | Röntgen Rift  |  |Party & Cohort |
                    +------------+   +------+--------+  +---------------+
                                            |
                                    [5 Dungeon Portals]
```

### Interactive Map Modal (`Key M` หรือ Minimap Click — แทนที่ Static Bullets เดิม)
```
+-------------------------------------------------------------------------+
| [ World Atlas (13 Zones) ]  [ Zone Detail ]  [ Porter Fast Travel ] [X] |
+---------------------------------------+---------------------------------+
|  [!] Active Quest Pin   [*] Porter    |  Selected Zone: zone.ward_mri   |
|                                       |  MRI Suite (Zone I–IV)          |
|    [CT]---[MRI*]---[RT]---[NucMed]    |  Recommended: Lv.35+            |
|      │       │       │        │       |  Gate: ผ่านเควสต์ MRI Zone Safety |
|    [X-Ray*]══[Lobby*]══[QA Lab*]      |  NPCs: Physicist Anan, Nurse P. |
|               ║                       |  Access Mode: Instanced Solo/Pty|
|   [ER]══[!] Plaza*══[Academy*]        |                                 |
|          ║      ║       │             |  [ วาร์ปทันที (Porter · 0 G) ]   |
|      [Mall*] [Garden*] [Guild*]       |  Status: ปลดล็อกแล้ว ✓          |
+---------------------------------------+---------------------------------+
```

---

## 3. Master Zone Catalog (Size, Access Mode, NPCs & Unlock Gates)

| Zone ID | Thai / EN Name | Grid (`Tiles @16px`) | Zoom | Mode / Channel | Unlock Prerequisite | Key NPCs & Interactive Props |
|---|---|---|---:|---|---|---|
| `zone.plaza` | ลานหน้าตึกรังสีฯ (`Radiology Plaza`) | `42×26` (Existing) | `3x` | Hub Channel (`50p`) | Default Lv.1 | Doctor M/F, Safety Board, Fountain FX, Porter #1 |
| `zone.lobby` | โถงต้อนรับ (`Main Lobby & Triage`) | `36×22` (Merge/Ext) | `3x` | Hub Channel (`50p`) | Default Lv.1 | `npc.nurse_reception`, Triage Kiosk, Wing Doors |
| `zone.ward_xray` | แผนกเอกซเรย์ทั่วไป (`X-Ray Rooms 1–2`) | `40×22` | `2x` | Solo/Party Inst | `q1-first-day` active | Patient Rig Bucky Room 1, Tabletop Extremity Room 2 |
| `zone.ward_qa` | ห้องฟิสิกส์ & QA (`Noise/QA Lab`) | `32×20` | `2x` | Hub Channel (`30p`) | Lv.8 or `q2` done | **Noise Lab Station**, Dosimetry Bench, Protocol Workbench |
| `zone.academy` | สถาบันรังสีเทคนิค (`Academy Hall`) | `44×26` | `3x` | Hub Channel (`50p`) | Default Lv.1 | `npc.mentor_maya`, **2D Rig Practice Dummy**, Exam Desk, Respec Board |
| `zone.supply_mall` | คอนคอร์สร้านค้า (`Concourse Mall`) | `48×24` | `3x` | Hub Channel (`50p`) | Default Lv.1 (shops tier Lv) | 7 Hospital Shopkeepers (`shop.*`), Café Stamina Tables |
| `zone.garden` | สวนเรินต์เกน (`Röntgen Courtyard`) | `44×28` | `3x` | Hub Channel (`50p`) | Default Lv.1 | Röntgen Statue (`S1` area), **Rift Dungeon Gate**, Event Stage |
| `zone.guild_hall` | หอพักรุ่นพี่ & ปาร์ตี้ (`Guild & Party Hall`) | `38×24` | `3x` | Hub Channel (`50p`) | Lv.12 (or S1 cleared) | Party Matchboard, AI Fellow Counter, Cohort Leaderboard |
| `zone.trauma_er` | ห้องเอกซเรย์ฉุกเฉิน (`Trauma & Mobile ER`) | `36×22` | `2x` | Solo/Party Inst | Lv.15 + Trauma Pass | Supine Bed Rig, Mobile Portable X-Ray Unit |
| `zone.ward_ct` | แผนกเอกซเรย์คอมพิวเตอร์ (`CT Suite`) | `40×24` | `2x` | Solo/Party Inst | **Lv.25 Spec Checkoff** | eGFR Screening Desk, Power Injector, 128-Slice CT Room |
| `zone.ward_mri` | แผนกคลื่นแม่เหล็กไฟฟ้า (`MRI Zones I–IV`) | `42×26` | `2x` | Solo/Party Inst | **Lv.35 MRI Safety Gate** | Zone II Wand Gate, Zone III Interlock Door, Zone IV Magnet |
| `zone.ward_rt` | ศูนย์รังสีรักษา (`LINAC Bunker`) | `40×24` | `2x` | Solo/Party Inst | **Lv.55 RT Gate** | Maze Door, TG-142 Laser QA Desk, LINAC Gantry |
| `zone.ward_nucmed` | เวชศาสตร์นิวเคลียร์ (`Hot Lab & PET/CT`) | `40×24` | `2x` | Solo/Party Inst | **Lv.62 NucMed Gate** | Uptake Quiet Room, Fume Hood & Geiger Counter, PET/CT |

---

## 4. Tiled Layers, Collision Validation & Fast Travel Rules

### 4.1 Standardized Tiled Layer Stack (`src/data/maps/<zone>.json`)
1. `ground` — พื้นกระเบื้อง/ถนน/สนามหญ้า (Walkable default)
2. `walls` — ผนัง, ประตูกระจก Cutaway, ขอบเคาน์เตอร์ (`collidable: true` property)
3. `props_below` — พรม, ป้ายทางเดิน (`CT >`, `MRI >`), เงาม้านั่ง
4. `props_collide` — โต๊ะ/ม้านั่ง/ตู้ขายยา/เครื่องสแกน (Collision AABB)
5. `props_overhead` — ป้าย `RADIOLOGY` เหนือหัว, หลังคา, ยอดต้นไม้ (Depth > Player `Y` เสมอ)
6. `objects` — Typed Objects (`spawn`, `warp`, `npc`, `shop`, `crafting`, `dungeon_gate`, `quest_target`, `porter_waypoint`)

### 4.2 Map Validation Contract (`tools/validate-maps.ts`)
ขยายสคริปต์ตรวจสอบปัจจุบันให้เช็กครบทุก Zone JSON ก่อนเข้า Build เสมอ:
1. **Warp Parity:** ทุก `warp` จาก Zone A (`targetZone: B, targetSpawn: 'from_a'`) ต้องมี `spawn` ตรงชื่อจริงใน Zone B และไม่วางบน Tile ชนผนัง
2. **BFS Reachability:** เริ่ม BFS จากทุก `spawn` บน Grid `0/1 collision` — ทุก `npc`, `warp`, `shop`, `quest_target` และ `porter_waypoint` ใน Zone นั้นต้อง **Reachable 100%** (ปัจจุบัน `hospital.json` มี `816 reachable tiles`)
3. **1px Extruded Margin Lock:** ยืนยัน `tilewidth=16`, `tileheight=16`, `margin=1`, `spacing=2` เพื่อกัน Texture Bleeding ขณะ Camera Zoom

### 4.3 Porter Fast Travel & Lazy Zone Asset Packs
- **Porter Network (`Kafra-style Hospital Porter`):** เดินถึงโซนใดครั้งแรกจะปลดล็อก Porter Node ของโซนนั้นทันที → วาร์ปข้ามแผนกได้ฟรี (`0 Coins`) ผ่าน `Key M` Atlas หรือคุย Porter NPC (หรือจ่าย `50 Coins` เพื่อวาร์ป Emergency back to Plaza ระหว่างติดขัด)
- **Lazy Asset Loading Strategy:**
  - `pack.core` (~`1.1 MB`): โหลดตอน Boot (`plaza`, `lobby`, `ui-atlas`, `hospital-chars`, `core FX`)
  - `pack.clinical_xray` (~`420 KB`): โหลดเข้า Scene `XRayRoom` & `Trauma`
  - `pack.special_wings` (~`350 KB` / wing): โหลด On-demand ตอนผู้เล่นเดินแตะประตูหรือผ่าน Porter Warp เข้า `CT`, `MRI`, `RT`, `NucMed` พร้อม Progress Spinner ขนาดเล็ก (ไม่หน่วงผู้เล่น Level 1 ที่เพิ่งเข้าเกม!)
