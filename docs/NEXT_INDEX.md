# RADTECH PIXEL — MMORPG Expansion Blueprint Master Index (`docs/NEXT_INDEX.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!IMPORTANT]
> **Planning-Only Mode Verified:** เอกสารทั้งหมดภายใต้ `docs/NEXT_*.md` และ `docs/next/**` เป็น Blueprint สำหรับการตรวจสอบและอนุมัติเท่านั้น — ยังไม่มีการแก้ไข Code (`src/`), Assets (`public/`), Tests (`tests/`) หรือ Deploy ใด ๆ บน `main` / `gh-pages` จนกว่าเจ้าของจะพิมพ์ **`"อนุมัติ Roadmap"`**

## สรุป (Executive Summary)
- รวม Blueprint ครบทั้ง **15 เอกสารมาตรฐาน + โฟลเดอร์หลักฐาน/ภาพจริง (`docs/next/evidence/`, `docs/next/screenshots/`, `docs/next/fx-preview/`)** บน branch `plan/mmorpg-next`
- ออกแบบโดยอ้างอิงผลจริงจาก **Repo Inspection + 5-Min Playtest (`avgFps 60.5`, `23` constant listeners)**, **แหล่งวิชาชีพสากลและกฎหมายไทย `34` รายการ (`src.*`)**, และ **Live TypeSafe JEV System One API (`jev-1.14.0`, `22` decisions, `4/4 batches 200 OK`)**
- ทุกตัวเลขหลักล็อกตรงกันข้ามเอกสารทั้ง 15 ไฟล์: **Level Cap `1–99`**, **Spec Lv.25**, **Lifetime `110 SP`**, **Skills `30` v1 / `76` Full**, **Patient Rig `14` Joints (`6` MVP / `24+` Full)**, **Hospital `13` Zones**, **`5` Dungeons**, **`7` Shops**, **`22` PixelFX**, **`52` Palette Colors (`#141A33` outline)**, **Colyseus TS (`SG`) + Supabase (`ap-southeast-1`)**, **Zero Pay-to-Win**, **SIMULATION ONLY**

## สมมติฐาน การตัดสินใจหลัก & คำถามที่ยังค้าง
- **สมมติฐาน:** โค้ดหลักใช้ฐาน v2 (`PhumshopRT/RTPIXEL_GAME` @ `c950c8a`) บน GitHub Pages และสื่อสารกับ Singapore Authoritative Server ใน Phase 5; รูปแบบภาพคง 16-bit Pixel Art เดิม 100%
- **การตัดสินใจหลัก:** ยึดผลการคัดเลือก 22 ข้อจาก Live **JEV System One (`jev-1.14.0`)** ใน [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md)
- **คำถามที่ยังค้าง:** ข้อตกลงจากเจ้าของ `3` รายการ (`Q-Owner-A` งบ Server Phase 5, `Q-Owner-B` งบ/เส้นทางภาพ `$0` vs Paid API, `Q-Owner-C` ลำดับ PvP Quiz Arena) ใน [NEXT_ROADMAP.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_ROADMAP.md)

---

## 1. Document Map & Developer Reading Order

| # | Document Link | Owner Scope / Purpose | Key Metrics Anchored |
|---:|---|---|---|
| 1 | [NEXT_INDEX.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_INDEX.md) | สารบัญกลาง, Traceability Matrix & Reading Guide | Unified IDs & Changelog |
| 2 | [NEXT_CURRENT_STATE_AUDIT.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_CURRENT_STATE_AUDIT.md) | Baseline Audit, Live Soak Metrics, P0–P2 Bugs & **Art Identity Spec (6.6)** | `60.5 fps`, `10.67 MB`, `~708 KB` dead FX, `52` colors |
| 3 | [NEXT_RESEARCH_REFERENCES.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_RESEARCH_REFERENCES.md) | งานวิจัยอ้างอิงจริง **6+ Modalities**, กฎหมายไทย (`TSRT/OAP/PDPA`), Backend Pricing | `34` Verified Sources (`src.*`) + Assessment Matrix |
| 4 | [NEXT_CONTENT_REVIEW.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_CONTENT_REVIEW.md) | คิวตัวเลขคลินิก/กฎหมายที่ต้องให้ SME ตรวจรับรองก่อน Implement | `16` Clinical/Legal Review Items (`cr.*`) |
| 5 | [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md) | ผล **Live JEV System One (`jev-1.14.0`)** + Technical Judgment | `22` Architectural Decisions (`dec.01–dec.22`, `6,419` tokens) |
| 6 | [NEXT_GAME_DESIGN.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_GAME_DESIGN.md) | Master GDD: 14 Actions, RO Loop, Lv.99 Curve, 10 Gear Slots, Non-FOMO | `Lv.1–99`, Spec `Lv.25`, `10` Equipment Slots |
| 7 | [NEXT_SKILL_TREE.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_SKILL_TREE.md) | Common Core + 4 Specialty Paths, SP Budget Math, 4 Builds & Respec | **`30` v1 / `76` Full Nodes**, **`110 SP` Budget**, `16` Legacy maps |
| 8 | [NEXT_PATIENT_POSITIONING.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_PATIENT_POSITIONING.md) | Modular Pixel Rig Spec, 14 Joints ROM/IK, `PoseSpec` & Spike Plan | **`14` Joints**, `6` MVP Projections, **2-Day Spike** |
| 9 | [NEXT_WORLD_MAP.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_WORLD_MAP.md) | แผนที่ 13 โซน, ASCII Layout, BFS Validation, Porter & Lazy Bundles | **`13` Zones**, `< 350 KB` Wing Packs, `Key M` Atlas |
| 10 | [NEXT_DUNGEON_DESIGN.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DUNGEON_DESIGN.md) | 5 Dungeons (3+ Stages, Mini-Boss, Boss Burst, Bestiary, AI Fellows & Pity) | **`5` Dungeons**, `4–7 min/run`, Pity Cap `6` runs |
| 11 | [NEXT_ECONOMY.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_ECONOMY.md) | 9 Item Categories, 7 Hospital Shops, Deterministic Craft, Anti-Inflation | **`7` Shops**, **`0%` RNG Break**, Zero Pay-to-Win |
| 12 | [NEXT_PIXELFX_PLAN.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_PIXELFX_PLAN.md) | PixelFX Audit, 22-Effect Catalog, Pooled `FxManager` & WCAG 2.3.1 Guard | **`22` FX**, Max `12` pool, **`≤3 flashes/s`** |
| 13 | [NEXT_MULTIPLAYER.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_MULTIPLAYER.md) | 8-Backend SG Benchmark, Colyseus + Supabase Design, Netcode & PDPA Safety | **`20 Hz` Tick**, `100 ms` Buffer, **50–5,000 CCU** |
| 14 | [NEXT_TECHNICAL_ARCHITECTURE.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_TECHNICAL_ARCHITECTURE.md) | Code Modules, Typed `EventBus`, Save Migration `v6→v7→v8` & Master ID Registry | Pure TS Core, Vite Chunking `<500 KB` |
| 15 | [NEXT_ROADMAP.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_ROADMAP.md) | Phase `0–6` Execution Plan, **MVP Vertical Slice**, Risks & **Part 15 Q1–Q10** | **`7` Phases**, `10` Risks, `Q1–Q10` Answers |

### Evidence & Preview Artifacts (`docs/next/`)
- [commands.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/evidence/commands.md) — Gate outputs (`check`, `e2e`, `format:check`, Pillow dimensions, `forge_doctor`)
- [playtest-baseline.json](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/evidence/playtest-baseline.json) — Playwright Flows 1–6 + 4 Viewports + 2 Live Sites + 300s Heap/FPS Soak
- [jev-decisions-raw.json](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/evidence/jev-decisions-raw.json) — Raw `200 OK` payloads from live `jev-1.14.0`
- Screenshots (`16 PNGs` across `1280×720`, `1920×1080`, `1366×768`, `844×390`, `390×844` & Live `phumshoprt`/`masterphum07_web`) in [docs/next/screenshots/](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/screenshots/)
- Zero-cost PixelFX Previews (`NON-GAME PREVIEW`) in [docs/next/fx-preview/](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/fx-preview/)

---

## 2. Brief Traceability Matrix (Sections 0–16 Coverage)

| Brief Requirement | Where Covered (100% Mapped) |
|---|---|
| Sec 0–1 (Identity, Ironclad Rules, Art Lock `6.6`, Write Fence) | `NEXT_CURRENT_STATE_AUDIT.md` (Sec 4), `NEXT_INDEX.md` |
| Sec 2–3 (Audit Existing Repo, Telemetry, Live Check, Pixel Art Lock) | `NEXT_CURRENT_STATE_AUDIT.md` (Sec 1–4), `docs/next/evidence/`, `docs/next/screenshots/` |
| Sec 4 (Patient Positioning & Modular Rig) | `NEXT_PATIENT_POSITIONING.md` |
| Sec 5 (Skill Tree, SP Math, Builds, Truth Invariant) | `NEXT_SKILL_TREE.md` |
| Sec 6 (13-Zone World Map, BFS, Porter, Lazy Packs) | `NEXT_WORLD_MAP.md` |
| Sec 7 (5 Dungeons, Bosses, AI Companions, Bestiary, Pity) | `NEXT_DUNGEON_DESIGN.md` |
| Sec 8 (Economy, 9 Item Categories, 7 Shops, Deterministic Craft) | `NEXT_ECONOMY.md` |
| Sec 9 (RO-inspired GDD, Lv.99 Curve, 10 Slots, No-FOMO, Events) | `NEXT_GAME_DESIGN.md` |
| Sec 10 (GitHub Pages Limits, 8 Backends SG, Phase A–H, PDPA) | `NEXT_MULTIPLAYER.md` |
| Sec 11 (PixelFX Audit, Catalog, Pooling, WCAG 2.3.1, Budget) | `NEXT_PIXELFX_PLAN.md`, `docs/next/fx-preview/` |
| Sec 12–13 (Research Citations + Technical Architecture & Save v6→v8) | `NEXT_RESEARCH_REFERENCES.md`, `NEXT_CONTENT_REVIEW.md`, `NEXT_TECHNICAL_ARCHITECTURE.md` |
| Sec 14–16 (Roadmap `ph.0–6`, MVP Slice, Risk Register, Part 15 Q1–Q10) | `NEXT_ROADMAP.md`, `NEXT_DECISION_LOG.md` |

---

## 3. How a New Developer Picks Up This Blueprint (Quick-Start Protocol)
1. **Before Touching Code:** Read [NEXT_CURRENT_STATE_AUDIT.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_CURRENT_STATE_AUDIT.md) เพื่อดูขอบเขต Art Identity Lock และบั๊กจริง (`bug.save.01` & monoliths) ที่ต้องแก้ใน **Phase 0** ก่อนใคร
2. **Wait for Approval:** ยืนยันว่าเจ้าของพิมพ์ `"อนุมัติ Roadmap"` และเช็กคำตอบของ `Q-Owner-A/B/C` ใน [NEXT_ROADMAP.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_ROADMAP.md)
3. **Branch Workflow:** แตก branch พัฒนา เช่น `feat/phase0-foundation` จาก `main` (`c950c8a`), รัน `npm run check && npm run e2e` ทุกครั้งก่อน Commit และรักษา `ExposureModel` / ระบบฟิสิกส์เป็น **Pure TypeScript**

## Changelog
- **`2026-11-27` (`v1.0-draft`):** Initial complete Blueprint authored on branch `plan/mmorpg-next` (`c950c8a` base) with live 5-min soak (`60.5 fps`), `34` primary research citations, and `22` live `jev-1.14.0` decisions.
