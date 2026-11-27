# RADTECH PIXEL — Master Development Roadmap, MVP & Owner Decision Answers (`docs/NEXT_ROADMAP.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!IMPORTANT]
> **Planning Gate Boundary:** เอกสารชุดนี้ยังอยู่ในโหมด **วางแผน (Planning Only)** — ยังไม่มีการแก้ไข Source Code, Asset, Config หรือ Deploy ใด ๆ ทั้งสิ้น นักพัฒนาและ Agent จะเริ่มทำงาน **Phase 0** ได้ต่อเมื่อเจ้าของโครงการพิมพ์ **`"อนุมัติ Roadmap"`** (และสามารถเลือกปรับ Scope / Q1–Q10 ได้ทันทีในรอบตอบกลับ)

## สรุป (Executive Summary)
- กำหนดแผนพัฒนาเป็น **7 เฟสต่อเนื่อง (`Phase 0 → Phase 6`)** ตามลำดับที่ JEV System One ยืนยันว่าความเสี่ยงต่ำที่สุด (`dec.17`: `p=1.00`): **Core Bug/Refactor → Art/FX & Rig Spike → Clinical & Skill Systems → World/Shops/QA → Dungeon #1 (`MVP Vertical Slice`) → Authoritative Multiplayer (`SG`) → Modality Endgame & Live Telemetry**
- กำหนดจุดหมาย **MVP Vertical Slice (`จบ Phase 4`)** ให้เล่น Demo แบบครบ Loop จริง (Hub ขยาย 6+ โซน + Multi-Pose X-Ray Rig 6 ท่า + v1 Skill Tree 30 โหนด + Shop/Crafting + `dungeon.scatter_crypt` Solo/Co-op Boss + Ghost Presence) โดยใช้เวลาสร้างที่คุมได้จริงและพิสูจน์ความสนุกก่อนลงทุนโฮสต์ Cloud Multiplayer เต็มตัวใน Phase 5
- รวบรวม **คำตอบแนะนำครบทั้ง 10 ข้อ (`Part 15 Q1–Q10`)**, **Risk Register 10 จุดวิกฤต**, และ **Open Owner Decisions** ไว้ครบถ้วน

## สมมติฐาน (Assumptions)
1. ทีมพัฒนาประกอบด้วย นักพัฒนาหลัก / Agent Coding Workflow บน Phaser 3 TypeScript + ที่ปรึกษาวิชาชีพรังสีเทคนิค (SME) ที่ตรวจสอบคิว `cr.*` ในช่วงคู่ขนานกับ Phase 1–2
2. งบประมาณศิลปะระยะเริ่มต้นอ้างอิงเส้นทาง **$0 Zero-Cost Procedural Pixel + `pixelfx` + Human Polish** เว้นแต่เจ้าของต้องการเร่งงานด้วย Paid Generation API (`~0.04$/image` จาก `prices.json`)
3. การทดสอบทุก Phase ต้องผ่าน `npm run check`, `npm run e2e` และ Automated Playtest Check บน 5 Viewports โดย `0 console/page errors` ก่อนเปิดเฟสถัดไป

## การตัดสินใจหลักที่เกี่ยวข้อง
อ้างอิง [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md): `dec.01`–`dec.22` ทั้งหมด (โดยเฉพาะ `dec.16` MVP scope และ `dec.17` Phase ordering).

---

## 1. Master Phase Dependency Graph (`Phase 0 → Phase 6`)

```mermaid
flowchart LR
    P0["Phase 0: Core Hygiene & Bugfix\nSave v7 · Split Monoliths · Drop Wasted FX · Format"]
    P1["Phase 1: Art Lock, PixelFX & Rig Spike\n14-Joint Rig Spike (2d) · FxManager · Tile Extrude"]
    P2["Phase 2: Clinical Multi-Pose & Skill v1\n6 Projections + Cases 2-5 · 30 Skills + Hotbar"]
    P3["Phase 3: Expanded World, Economy & QA Lab\n9 Early Zones · Porter Warp · 7 Shops · Craft Bench"]
    P4["Phase 4: Dungeon #1 & MVP Gate\ndungeon.scatter_crypt · AI Fellows · Vertical Slice"]
    P5["Phase 5: Authoritative Multiplayer (SG)\nColyseus SG + Supabase · Hub Channels · 4P Party · PDPA"]
    P6["Phase 6: Full Endgame Modalities & Launch\nCT / MRI / RT / NucMed Dungeons · 76 Skills · Lv.99 QA"]

    P0 --> P1 --> P2 --> P3 --> P4 --> P5 --> P6
```

---

## 2. Detailed Phase Breakdown & Strict Entry/Exit Gates (`ph.*`)

| Phase ID | Objective & Scope | Deliverables | Exit Gate (`Definition of Done`) |
|---|---|---|---|
| `ph.0` | **Foundation Hygiene & Architecture Decoupling** (`dec.01`) | แก้ `bug.save.01` (`legacyState` loss), แก้ FX/UI depth (`bug.ux.01`, `ux.02`), แยก Monolith (`MenuModals`, `HospitalWorldScene`), เชื่อม `featureFlags`, แยก Vite Chunks (<500 KB), เอา ~708 KB dead FX & ~169 KB v1 orphans ออกจาก Core Boot, แก้ `npm run format:check` ครบ 27 ไฟล์ | `npm run check` (`format:check` PASS!), `npm run e2e` + `Save v5/v6→v7` regression test PASS |
| `ph.1` | **Art Pipeline, Pooled PixelFX & 2D Rig Technical Spike** (`dec.02`) | ทำ **2-Day Rig Spike** พิสูจน์ 14-Joint Modular Pixel Rig (64×96), สร้าง `FxManager` (Object Pool max 12 + WCAG 2.3.1 Flash Guard), แก้ Joystick overlap (`bug.ux.03`), ขยาย tile/layer script pipeline (`\$0`) | เจ้าของอนุมัติภาพ Spike บนหน้าจอ `1280×720` และ PixelFX preview ไม่มี mixed-res |
| `ph.2` | **Multi-Pose Clinical System (`6` ท่า) & Skill Tree v1 (`30` โหนด)** | เปิด `Cases 2–5` (`chest-lateral`, `hand-pa`, `wrist-pa`, `knee-ap`) + `c-spine-lat` ผ่าน `PoseEvaluator`, ปุ่ม Respec ฟรี ≤Lv.25, `Character Sheet 10 Slots` + Paper-Doll overlay, แจ้ง SME ตรวจ `cr.pos.*` | ผู้เล่นทำครบ 6 ท่าได้ทั้ง Mouse & Touch `844×390`; Unit test คุม Truth Guard (`Skills ≠ Modify Physics`) |
| `ph.3` | **Expanded Hospital World, 7 Shops, Craft Bench & QA/Noise Lab** | เปิด 9 โซนแรก (`plaza, lobby, xray, qa, academy, supply_mall, garden, guild_hall, trauma_er`), Interactive `Key M` Atlas + Porter Warp (`dec.22`), ร้านค้า 7 แห่ง, Deterministic Craft Bench, Noise Lab QA Minigame | `validate:maps` ผ่าน 9 โซน BFS reachability + Warp parity 100% |
| `ph.4` | **Dungeon #1 (`scatter_crypt`) & ★ MVP VERTICAL SLICE GATE** (`dec.16`) | ดันเจี้ยน `dungeon.scatter_crypt` (4 stages + `boss.fog_wraith` + `boss.lord_scatter`), 6-Slot Hotbar Combat + 18s Boss Tactical Burst, Solo + 1–3 AI Fellows, Duty Token Pity, Async Ghost Lobby | **MVP Playable Review:** 5-Min Dungeon Soak (`avgFps ≥ 55`, `0` leaks/errors), Classroom Playtest feedback score |
| `ph.5` | **Authoritative Multiplayer Infrastructure (`SG`) & PDPA Shield** (`dec.13–15`) | Deploy Colyseus TS Server (`Singapore`) + Supabase Auth/PG (`ap-southeast-1`), `Save v8` Cloud Sync, Channel-sharded Hub (`30–50p`), 4P Co-op Dungeon Sync, Quick-Chat + Filtered Party Chat + PDPA Minor Gate (`ม.20/ม.26`) | Multi-client 4P Boss E2E Test, Ping Thai→SG < 60ms, Zero client coin tamper check PASS |
| `ph.6` | **Modality Wings & Full Endgame (`CT / MRI / RT / NucMed · Lv.99`)** | เปิด 4 โซนบน (`ward_ct`, `ward_mri`, `ward_rt`, `ward_nucmed`) + 4 ดันเจี้ยน (`helix_vortex`, `tesla_quench`, `bunker_isocenter`, `isotope_vault`) + ขยายเป็น `76` Skills & `24+` PoseSpecs (หลัง SME Sign-off `cr.*`), `World Radiography Day` Event | ครบ 13 โซน & 5 ดันเจี้ยน, Full QA 5 viewports, 300s Load Soak PASS → Ready Merge to `main` & Deploy |

---

## 3. MVP Vertical Slice Definition (`จบ Phase 4`)

### 3.1 Scope Boundary (What IS In MVP vs Deferred)
- **IN MVP (เล่นได้จริง End-to-End):**
  - 9 Hub/Clinical Zones (`Plaza, Lobby, X-Ray 1–2, QA Lab, Academy, Supply Mall, Garden, Guild Hall, Trauma ER`) + Porter Warp + Interactive Atlas
  - Patient Positioning Rig **6 Core Projections** (`Chest PA`, `Chest Lat`, `Hand PA`, `Wrist PA`, `Knee AP`, `C-Spine Lat`)
  - `Base Level 1–50` + Choice at `Lv.25` + **v1 Skill Tree `30` โหนด** + 6-Slot Hotbar + Free Respec ≤Lv.25
  - 7 Shops + Deterministic Crafting + Noise/QA Repair Minigame
  - **`1` Full Playable Dungeon (`dungeon.scatter_crypt`)** + 3 AI Fellows + Async Ghost Companions
- **DEFERRED (Phase 5–6):** Live WebSocket 4P Sync & Authoritative DB Ledger (Phase 5); CT / MRI / RT / NucMed Wings & Dungeons + Skull/L-Spine + Lv.51–99 (Phase 6)

### 3.2 MVP Success KPIs
1. **Fun & Engagement:** ผู้ทดสอบจบ Loop (Walk → X-Ray Position → QA → Dungeon Boss) ≥ **80%** ด้วยอัตรา `Grade A/S` เพิ่มขึ้นในรอบที่ 2
2. **Stability:** `npm run check` (`0`), `npm run e2e` (`0`), Soak `300s` Avg FPS `≥ 55 fps` (ปัจจุบัน `60.5 fps`), `0 console/page errors`
3. **Thai Readability & Mobile:** อ่านครบไม่ตัดคำผิดบน `1920×1080`, `1366×768`, `1280×720` และ `844×390` (Touch Joystick + Positioning Stepper ใช้งานสะดวก)

---

## 4. Recommended Answers to Part 15 Key Owner Questions (`Q1–Q10`)

คำตอบทั้งหมดคัดกรองเทียบกับผล Live JEV System One (`dec.01`–`dec.22`) และข้อเท็จจริงจาก Repo:

| Q# | Strategic Question | Recommended Choice & Concrete Numbers | JEV / Source Basis |
|---:|---|---|---|
| **Q1** | ทิศทางเกมโดยรวม (Educational Depth vs MMORPG Action)? | **50/50 Hybrid RO-Inspired Hospital MMORPG:** ใช้โรงพยาบาลจำลองสอนคลินิกเข้มข้น + ดันเจี้ยนแอ็กชันหลบ Telegraph ควบคู่ Boss Clinical Burst | `dec.08` (`p=1.00`) |
| **Q2** | Level Cap, จุดเปลี่ยนอาชีพ และโครงสร้าง Progress? | **Base Lv.1–99** (ผูก 4 ชั้นปี) + เลือก **Specialization Lv.25** + Secondary Cross-Mastery `Lv.75` + Respec ฟรี ≤`Lv.25` | `dec.09` (`p=1.00`), `dec.12` |
| **Q3** | ขนาด Skill Tree วันเปิดตัว vs ระยะยาว? | **30 โหนดใน v1 MVP (`6 Common + 4×6 Spec`) → ขยายเป็น `76` โหนดใน Full Expansion**; รวม Lifetime `110 SP`; Skills ให้เพียง UX/Tactical aids (ห้ามแก้ฟิสิกส์) | `dec.10` (`p=1.00`) |
| **Q4** | แนวทางทำท่าจัดผู้ป่วย 2D (`Rig vs Spine vs Static`)? | **Layered Modular Pixel Rig (14 Joints + Snap/2-Bone IK)** เริ่มที่ Phase 1 Spike `2` วัน (`$0`, คมตาม Art Bible) แทน Spine 2D (`$99–$449` + เบลอพิกเซล) | `dec.02` (`p=0.58`) |
| **Q5** | ลำดับ Modality ใน `PoseRig` เริ่มจากกี่ท่า? | **MVP Core 6 ท่า** (`Chest PA, Chest Lat, Hand PA, Wrist PA, Knee AP, C-Spine Lat`) → +Skull Caldwell/Lat → ขยายครบ **24+ ท่า** | `dec.19` (`p=1.00`), `dec.07` |
| **Q6** | จัดการระบบเก่า (`Noise Lab, Shop, Craft, Relationships, Cases 2-5`) ยังไง? | **นำกลับมาชุบชีวิตใหม่ทั้งหมดอย่างมีคุณค่า:** Noise Lab → `QA Station`, Shop → `7 Shops`, Craft → `Deterministic Workbench`, Relationships → `Mentorship Rep`, Cases 2–5 → `Official Wing` | `dec.03`–`dec.07` |
| **Q7** | รูปแบบการลงดันเจี้ยนและการดรอปของ? | **Solo + 1–3 AI Fellows ได้ทันที (100% reward) หรือ Co-op 2–4P (+25% synergy)** + ระบบ **Duty Tokens การันตีแลก Blueprint (Pity ≤6 รอบ)** | `dec.11`, `dec.21` (`p=1.00`) |
| **Q8** | โฮสต์ Backend Multiplayer ตัวไหนคู่กับ GitHub Pages? | **Colyseus TypeScript Authoritative Server (Singapore) + Supabase Auth/PG (`ap-southeast-1`)**, Sharded Hub (`30–50p`) + Instanced Dungeons (`$15–$25/ด.` เริ่มต้น) | `dec.13`, `dec.14` (`p=1.00`) |
| **Q9** | โครงสร้างการสื่อสารและความปลอดภัยผู้เรียน (PDPA)? | **Quick-Chat วิชาชีพ + Pixel Emotes ใน Public Hub** + **Filtered Party Text Chat พร้อม Mute/Report**, Zero Real PHI (`HN-SIM`), **PDPA Age Gate (ม.20/ม.26)** | `dec.15` (`p=1.00`), `src.reg.pdpa-2562` |
| **Q10** | นโยบายรายได้ / Pay-to-Win และ MVP Launch Order? | **Zero Pay-to-Win 100%** (ทุกสกิล/อุปกรณ์หาได้ในเกม; รายได้เสริมถ้ามีจำกัดแค่ Pure Cosmetic หรือ Institutional Hosting) + เดินแผน **Phase 0 → 6 ตามลำดับ** | `dec.20`, `dec.16`, `dec.17` |

---

## 5. Top 10 Risk Register & Owner Open Decisions

| Risk ID | Risk Description | Impact | Mitigation Built Into Plan |
|---|---|---|---|
| `risk.01` | Modular Pixel Rig ดูแข็ง/รอยต่อแตกเมื่อหมุนมุมย่อย | High | บังคับทำ **2-Day Visual Spike** ท้าย Phase 1 เทียบ Discrete Quantized LUT ก่อนสร้างทุกท่า |
| `risk.02` | ข้อมูลทางการแพทย์ (`CT DRL`, `RT Margin`, `ร่าง พ.ร.บ.`) คลาดเคลื่อน | Critical | ล็อกตัวเลขรอ SME Sign-off ใน `NEXT_CONTENT_REVIEW.md` (`cr.*` 16 รายการ) |
| `risk.03` | Monolith Refactor + Save Migration ทำเซฟผู้เล่นเก่าหาย | High | Fix `bug.save.01` + เขียน Unit Test Migration `v5 → v6 → v7 → v8` เป็นสิ่งแรกใน Phase 0 |
| `risk.04` | Bundle โตเกิน & GPU Memory พุ่งจาก PixelFX ใหม่ | Medium | ลบ ~708 KB dead preloads, Trim transparent bounds, Lazy Zone Packs & Pooled `FxManager` (max 12) |
| `risk.05` | GitHub Pages โฮสต์เซิร์ฟเวอร์เกมไม่ได้ / Latency ไทยสูง | High | ออกแบบ Offline-first Client + Colyseus/Supabase บน Singapore Region (`~30–45 ms` RTT) |
| `risk.06` | เผลอเก็บข้อมูลอ่อนไหวผู้เยาว์/ผู้ป่วยจริงผิด `PDPA` | Critical | บังคับ `HN-SIM` rule + Age Consent Gate ม.20 + ห้ามส่งภาพผู้ป่วยจริงขึ้นระบบ |
| `risk.07` | UI/Joystick บนมือถือ (`844×390`) บังป้ายหรือปุ่ม Pose | Medium | Touch Stepper Ribbon Dock ล่าง + ปรับ Safe-Zone layout ใน Phase 1 |
| `risk.08` | ดันเจี้ยนร้างเมื่อมีคนออนไลน์น้อย | High | Solo AI Clinical Fellows พร้อมเข้าตลอดเวลาโดยไม่ลงโทษผู้เล่นเดี่ยว |
| `risk.09` | Scope Creep พยายามทำทั้ง 13 โซน 5 ดันเจี้ยนพร้อมกัน | Critical | กั้น MVP Vertical Slice ที่จบ **Phase 4** เพื่อทดสอบคุณค่าเกมก่อนสร้าง Phase 5–6 |
| `risk.10` | Git Divergence ระหว่าง `origin` (`masterphum07-web` v1) กับ `phumshop` (`PhumshopRT` v2) | Medium | แยกงาน Sync Git Remote เป็น PR/Approval ต่างหากหลังเจ้าของอนุมัติแผน |

### Owner Open Questions (รอคำยืนยันจากเจ้าของก่อน/พร้อมการอนุมัติ)
1. **Q-Owner-A (งบประมาณ Server ช่วง Phase 5):** สนใจเริ่มด้วย Colyseus Managed Cloud (`~$15/ด.`) หรือใช้ VPS Singapore (`$10–$20/ด.`) คู่กับ Supabase Free/Pro (`$0–$25/ด.`)?
2. **Q-Owner-B (งบ/วิธีผลิตภาพ Pixel Art):** ยืนยันใช้ **Path B Zero-Cost (`$0` Python PIL + `astra-pixel-art` + `pixelfx`)** ตามสไตล์ปัจจุบันทั้งหมด หรือต้องการเติม API Key (เช่น Gemini/OpenAI ~$1–$5/ชุด) เพื่อปั้น Concept Draft ช่วยด้วยหรือไม่?
3. **Q-Owner-C (โหมด PvP Quiz Arena):** ต้องการนำ PvP Radiology Quiz Battle เข้าใน Phase 6 หรือเก็บไว้เป็น Post-Launch Patch 1.1?
