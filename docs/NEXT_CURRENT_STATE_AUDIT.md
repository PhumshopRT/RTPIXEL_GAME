# RADTECH PIXEL — Current State Audit & Art Identity Spec (`docs/NEXT_CURRENT_STATE_AUDIT.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!NOTE]
> **Basis of Truth:** ข้อมูลทั้งหมดในเอกสารนี้มาจากการตรวจสอบ Source Code จริง, Asset Inspection (Pillow), Test/Build Gates, Live Deployment Checks, และ Playwright 5-Minute Soak Run ณ วันที่ `2026-11-27` — หลักฐานตัวเลขครบถ้วนอยู่ใน [commands.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/evidence/commands.md) และ [playtest-baseline.json](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/evidence/playtest-baseline.json)

## สรุป (Executive Summary)
- **สถานะระบบปัจจุบันแข็งแรงด้าน Core Playable Demo:** เกมเล่นจบ Vertical Loop (`Title → HospitalWorld Q1 Reception → XRayRoom Chest PA → Grade S Review → Skill Tree → Save Reload`) ได้ **100%** ด้วย `0 console errors`, `0 bad HTTP`, `avgFps 60.5` (`minFps 58`), Heap เสถียรที่ `9.45 → 10.67 MB` และ Listener คงที่ **`23`** ตลอด Soak Test 300 วินาที
- **จุดเสี่ยงหลักที่ต้องแก้ก่อนขยาย MMORPG (`dec.01`):**
  1. `SaveManager.ts` schema-6 migration ทำข้อมูล `legacyState` หายเมื่อโหลดซ้ำ (`relationships`, `defeatedMonsters`, `dailyClaimDate`, `dailyStartMissions`)
  2. UI/Scene Monoliths โตเกินไป (`MenuModals` `789` lines, `HospitalWorldScene` `712`, `XRayHudView` `628`, `StationDrawer` `442`)
  3. Asset Bloat ที่โหลดค้างใน GPU/RAM ทุกครั้งที่เปิดเกมโดยไม่เคยถูกเล่นจริง (`pixelfx-confetti` `343.6 KB`, `pixelfx-quest-complete` `231 KB`, `pixelfx-xray-acquisition` `85.2 KB`, `pixelfx-exclamation` `48.2 KB` รวม `~708 KB` ที่ไม่ใช้ + `~169 KB` ไฟล์ v1 ที่ไม่ถูกอ้างใน manifest)
  4. ระบบ Patient Sprite (`xray-actors-strip.png`) เป็นภาพนิ่ง 8 เฟรมตายตัว ยังไม่มี Joint Rig สำหรับเปลี่ยนท่าและมุม
- **Art Identity Lock (Section 6.6):** กำหนดสเปกสี **52 tokens** (`art/palette/radtech.palette.json`), สัดส่วนตัวละครชิบิ `32×48` @ `16px` extruded tile, แสง 45° บนซ้าย, เส้นขอบ `#141A33` 1px, และ UI `#10214E` + `#88C8FF` อย่างละเอียดเพื่อเป็นเกณฑ์ตรวจรับภาพทุกชิ้นใน Phase 1–6

## สมมติฐาน (Assumptions)
1. Remote `phumshop` (`PhumshopRT/RTPIXEL_GAME` @ `c950c8a`) คือ Production Source of Truth ล่าสุด; ส่วน `origin` (`masterphum07-web/RTPIXEL_GAME` @ `01efe14`) เป็นรุ่นก่อนหน้า (v1) ที่ยังไม่ได้ sync ประวัติ v2
2. โฟลเดอร์ `.agents/skills/*` (`15` สกิลใหม่) และ `skills-lock.json` ที่ค้างเป็น Untracked ใน working tree เป็นงานติดตั้งเครื่องมือจากคำขอก่อนหน้า ไม่ใช่ส่วนหนึ่งของ Blueprint และจะไม่ถูกแก้หรือ commit ปน

## การตัดสินใจหลัก & คำถามที่ยังค้าง
อ้างอิง `dec.01`, `dec.02`, `dec.03`–`dec.07` ใน [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md) · ประเด็นที่ยังค้าง: การรวมประวัติ git ของ `origin` (`masterphum07-web`) กับ `phumshop` (`PhumshopRT`) ให้อยู่ในคำขอแยกหลังอนุมัติแผน

---

## 1. Gate Checks & Live Soak Telemetry (Measured 2026-11-27)

### 1.1 Automated Checks & Live Deployments
- `npm run check` (`tsc`, `eslint`, `vitest`, `validate:data`, `validate:maps`, `vite build`): **PASS (`exit 0`)** — `6` unit test files (`23` passed in `480ms`), `20` manifest assets (`2551.6 KB`), `16` skills, `5` quests, `5` lessons, `10` achievements, `816` reachable map tiles, `dist/assets/index-y_SUm7c8.js = 1,388.95 kB (gzip 375.79 kB)`.
- `npm run e2e`: **PASS (`exit 0`)** — `18 passed` (`45.4s`).
- `npm run format:check`: **FAIL (`exit 1`)** — `27 files` ผิดกติกา Prettier (สะสมจากรอบพัฒนา v2).
- **Live Sites (Read-Only):** `https://phumshoprt.github.io/RTPIXEL_GAME/` (v2 Title Screen @ `c950c8a`, `3,545 ms`, `1280×720`, `window.__RTPIXEL__ = undefined`, `0` errors) และ `https://masterphum07-web.github.io/RTPIXEL_GAME/` (v1 build @ `01efe14` เข้า `HospitalWorld` ตรงพร้อมปุ่มทัช E บนเดสก์ท็อป, `3,037 ms`, `1280×720`, `window.__RTPIXEL__ = undefined`, `0` errors).

### 1.2 Viewport Matrix & 5-Minute Soak (`300s`, `1,311` Actions)
| Check / Metric | Value Observed | Threshold | Result |
|---|---|---|:---:|
| Time to Title Ready (`1280×720`) | `1,140 ms` (DCL `438 ms`, Load `451 ms`) | `< 3,000 ms` | ✅ PASS |
| Full Clinical Flow (`Q1 → X-Ray Chest PA → Skill → Reload`) | Score `100` (`Grade S`), Save Persisted (`470 XP`, `1230 Coins`) | Persist clean | ✅ PASS |
| Desktop `1920×1080` & `1366×768` (`canvasRect`) | `1920×1080` & `1365.3×768`, `rotateVisible=false`, `0` errs | Letterbox/Fit clean | ✅ PASS |
| Mobile Landscape `844×390` (`hasTouch: true`) | `693.3×390`, `rotateVisible=false`, Touch Joystick & `E` Active | Playable | ⚠️ Minor overlap w/ directional sign (`#bug.ux.03`) |
| Mobile Portrait `390×844` | `#rotate-prompt` Visible (`true`), Canvas dimmed cleanly | Guard shown | ✅ PASS |
| **300s Heap Soak** (`0s → 60s → 120s → 180s → 240s → 300s`) | `9.45 → 12.33 → 9.92 → 15.02 → 13.09 → 10.67 MB` (Total `14.57 → 28.57 MB`) | No monotonic climb | ✅ PASS |
| **300s FPS & Listeners** | Avg **`60.5 fps`**, Min **`58 fps`**, EventListeners **`23` constant** | ≥55 fps, ΔListeners=0 | ✅ PASS |

---

## 2. Architecture & Codebase Inventory (Modules & Debt)

| Layer / File | Lines | Responsibility | Audit Verdict & Expansion Readiness |
|---|---:|---|---|
| `src/core/SaveManager.ts` | `400` | Profile schema v6, Backup, Auto-migrate v5→v6 | **Broken Migration Path (P0)**: `migrateProfile` schema-6 (`lines 296–343`) ไม่ copy `raw.legacyState` ต่อ ทำให้ข้อมูล legacy สูญหายตอน load ถัดไป |
| `src/core/EventBus.ts` & `GameStore.ts` | `90` / `138` | Typed Events & Reactive Store | Clean pattern — ขยาย event union สำหรับ Dungeon/Multiplayer ได้เลย |
| `src/core/featureFlags.ts` | `37` | Define flags (`noiseLab`, `shop`, `crafting`, etc.) | **Dead Wiring (P1)**: ไม่ถูก import/call ที่ใดใน `src/` เลย |
| `src/core/AudioManager.ts` | `120` | WebAudio procedural SFX + BGM stub | **Incomplete (P1)**: Slider `bgmVolume` ใน Settings ปรับค่าได้จริง แต่ไม่มี BGM เล่น |
| `src/core/ThaiText.ts` & `thaiWrap.ts` | `112` / `67` | Thai-safe wrapping (`Intl.Segmenter`) & crisp padding | **Settings Drift (P1)**: `profile.settings.fontScale ('large')` ไม่ถูกอ่านปรับขนาดฟอนต์จริง |
| `src/core/GridPathfinder.ts` | `194` | A* 4-dir / 8-dir grid pathfinding | Ready to reuse for NPC Patrol, Auto-walk (`Click-to-Move`) & Dungeon AI |
| `src/scenes/HospitalWorldScene.ts` | `712` | Tilemap, Cutaway alpha, NPC AI, Prompts, FX | **Monolith (P1)**: ควรแยก `ZoneLoader`, `NpcController`, `InteractivePromptManager` และ `CutawayRegionSystem` |
| `src/scenes/XRayRoomScene.ts` | `290` | Camera `2x`, Table/Console triggers, Actors, FX | Ready to swap static `xray-actors-strip` → `PatientPoseRig` |
| `src/ui/MenuModals.ts` & `StationDrawer.ts` | `789` / `442` | 6 Modals (Bag/Skills/Ach/Learning/Map/Settings) & 3-Step Clinical UI | **High Debt (P1)**: สตริงไทย Hardcoded ปนตอนเปิด `EN`, หน้า `Map` เป็นแค่ Text list (`lines 643-658`), หารความสำเร็จ Hardcode `/10` (`line 88`) |
| `src/ui/XRayHudView.ts` & `ChestXrayPreview.ts` | `628` / `253` | Live console steppers, Tip, Review modal, X-Ray layers | **Visual Bug (`#bug.ux.01`)**: `pixelfx-level-up` ขึ้นทับ Review Modal บนหน้า `06-xray-review-1280x720.png` |
| `src/systems/ExposureModel.ts` | `393` | Pure TS Physics Proxy (15% Rule, `DI`, Dose, Layers) | **Gold Standard Core**: Decoupled 100%, Unit tested — ใช้เป็นแกนขยายท่าใหม่ & Dungeon formulas |
| `src/game/network/contracts.ts` | `41` | `RoomPresence`, `ZoneTransferPayload`, `NetStatus` | **Good Stub**: ต้องขยายเป็น Colyseus State & Client->Server Action schema ใน Phase 5 |
| `src/legacy/dungeon-scene.ts` & `content.ts` | `113` / `101` | Old turn/trivia Dungeon prototype & legacy catalog | Unregistered; มี runtime crash ที่ `dungeon-scene.ts:42` (`this.player.setPosition` ก่อนสร้าง line 63) — ใช้เฉพาะเป็นแรงบันดาลใจแล้วสร้างใหม่บน `DungeonEngine` |

---

## 3. Defects & Documentation Drift Matrix

### 3.1 Bug & Technical Debt Backlog (DO NOT FIX during Planning)
| Bug ID | Severity | Location | Symptom Observed | Target Phase |
|---|---|---|---|---|
| `bug.save.01` | **P0** | `src/core/SaveManager.ts:296-343` | Schema-6 migration ละเลย `raw.legacyState` ส่งผลให้ข้อมูลเก่า (`relationships`, `defeatedMonsters`, `dailyClaim`) ถูกลบทิ้งเมื่อโหลดซ้ำ | Phase 0 |
| `bug.fx.01` | **P1** | `src/assets.manifest.json` + `PreloadScene` | `~708 KB` จาก 4 Preloaded PixelFX (`confetti`, `quest-complete`, `xray-acquisition`, `exclamation`) ถูกโหลดลง GPU ทุก boot แต่ไม่เคยถูกเล่นจริง; `~169 KB` legacy PNG v1 ค้างใน `public/assets/` | Phase 0 / 1 |
| `bug.ux.01` | **P1** | `src/scenes/XRayRoomScene.ts` / `XRayHudView.ts` / `StationDrawer.ts` | ภาพจริง `06-xray-review-1280x720.png` พบ `pixelfx-level-up` ซ้อนทับข้อความ Modal สรุปผล (`เกรด S 100/100`) และภาพ `05-xray-station1.png` พบแถบ Banner ด้านบน (`เคสที่ 1...`) บังหัวข้อ/ปุ่มซ่อนของ `StationDrawer` | Phase 0 |
| `bug.ux.02` | **P1** | `HospitalWorldScene.ts` (`03-dialogue-reception.png`) | ป้าย Interaction prompt `[E - คุย]` ชน/ซ้อนกับไอคอน `!` บนหัว Nurse Reception; แถบ `EXP 0 / 100` ชิดขอบใน `02-hospital` | Phase 0 |
| `bug.ux.03` | **P1** | `TouchControls.ts` (`vp-844x390-touch.png`) | Virtual Joystick ล่างซ้ายวางทับป้ายบอกทาง `X-Ray Room >` เมื่อเล่นแนวนอนมือถือ | Phase 1 |
| `bug.i18n.01` | **P1** | `MenuModals.ts` (`88`, `643-658`, `739`) & `TitleScene.ts:63-72` | ปุ่ม New Game พาเข้าเซฟเดิมเหมือน Continue; สลับภาษา EN แล้วยังติดสตริงไทยหลายจุด; `fontScale` & `showHints` ยังไม่ถูกใช้จริง; ตัวหาร Achievement hardcode `10` | Phase 0 |
| `bug.net.01` | **P1** | `src/core/featureFlags.ts`, `src/legacy/dungeon-scene.ts:42` | `featureFlags` ไม่ได้เชื่อมต่อใน runtime; `dungeon-scene.ts` มี Null dereference line 42 | Phase 0 |
| `bug.fmt.01` | **P2** | `27` Source files | `npm run format:check` fails (`EXIT=1`), Vite main bundle `1,388.95 kB` (>500 kB chunk limit warning) | Phase 0 |

### 3.2 Legacy Feature & Content Disposition Table (`dec.03`–`dec.07`)
| Legacy System (`src/legacy/` / `featureFlags.ts`) | Current Status | Planned MMORPG Role | Target Phase |
|---|---|---|---|
| `Noise Lab` (`noise-lab` zone + `noise-detector`) | Disabled / Unused (`featureFlags` orphan) | **`zone.ward_qa` (QA & Physics Diagnostics Station):** ซ่อมภาพ Quantum Mottle/Motion/Saturation + Workbench (`dec.03`) | Phase 3 |
| `Shop` (`featureFlags.enableShop`) | Missing in v2 (`MenuModals` absent) | **7 Hospital Specialty Shops (`dec.04`)** ใน `zone.supply_mall` & Wards ใช้ Coins/Duty Tokens | Phase 3 |
| `Crafting` (`featureFlags.enableCrafting`) | Missing in v2 | **Deterministic Protocol & PPE Workbench (`dec.05`)** สำเร็จ 100% ไม่มี RNG ของแตก | Phase 3 |
| `Relationships` (`legacyState.relationships`) | Lost at Schema-6 migration! | **Department Mentorship & Trust Tiers (`dec.06`)** ปลดล็อกคู่มือ เควสต์ และส่วนลด | Phase 2 / 3 |
| `Cases 2–5` (`chest-lateral`, `hand-pa`, `wrist-pa`, `knee-ap`) | Data strings in `src/legacy/cases.ts` | **Promoted to Official Clinical Wing (`dec.07`)** พร้อม `PatientPoseRig` & `Bontrager` scoring | Phase 2 |
| `Old DungeonScene` (`src/legacy/dungeon-scene.ts`) | Broken/Orphaned | **Replaced cleanly by Hybrid Tactical Dungeon (`dec.08`)** อิงข้อมูล Legacy Monsters เป็น Bestiary Lore | Phase 4 |

### 3.3 Documentation Drift List (ห้ามแก้ในรอบวางแผน)
- `docs/ART_BIBLE.md:36` ระบุขนาด Hospital canvas `576×368` (`36×23` tiles) และ XRayRoom `320×180` — แต่ Code จริงคือ **`672×416` (`42×26` tiles @ 16px, zoom 3)** และ **`640×360` (zoom 2)**
- `AUDIT_REPORT.md`, `ROADMAP.md`, `ART_REBUILD_REPORT.md`, `ASSET_CATALOG.md`, `README.md` ยังอธิบายโครงสร้าง v1 (`noise-lab`, `pixel-coat`, `53 assets`) บางส่วนปนกับ v2 → ต้อง Sync เอกสารเหล่านี้ใน Phase 0/1

---

## 4. Art Identity Specification (`Section 6.6` — Master Lock For All Expansion Assets)

ทุก Asset ใหม่ที่สร้างใน Phase 1–6 (ตัวละคร, อุปกรณ์สวมใส่, แผนที่ 13 โซน, มอนสเตอร์, บอส, UI, PixelFX) **ต้องผ่าน Spec ต่อไปนี้ทั้งหมด 100%:**

| Category | Exact Verified Standard (From Codebase & PIL Analysis) | Hard Rule for New Assets |
|---|---|---|
| **Game Viewport & Zoom** | Logical **`1280×720`**, `pixelArt: true`, `roundPixels: true`, `Phaser.Scale.FIT` (`hospital` zoom `3x`, `XRayRoom` zoom `2x`) | ห้ามใช้ asset เบลอ/fractional scaling หรือ Hi-res vector ทับพิกเซล |
| **Tile Spec (`Hospital`)** | **`16×16` px** native extruded **`1px` margin / `2px` spacing** (`stride 18px`), Top-down **3/4 SNES/GBA angle** (Wall front ≈ `2` tiles high, walkable floor cutaways) | ภาพพื้น/ผนัง/พร็อพใหม่ทุกชิ้นต้อง align grid `16×16` และ extrude ก่อนลง atlas เพื่อกัน tile seams |
| **Character Sheet (`Characters`)** | **`32×48` px** frame (`512×336` atlas = 4 cols × 4 dir), Anchor **`(0.5, 1.0)`**, Chibi **2.5–3 heads tall**, Light **`45° upper-left`** | Outline **1px `#141A33`** (`ink_deep`); ห้ามผสมสไตล์ Realism/HD/Vector; Layer cosmetic (`slot.*`) ซ้อนตรง `(32, 48)` เท่านั้น |
| **Portrait Spec (`UI Busts`)** | **`64×64` px** chest-up pixel portrait (`portraits-cast.png` `47` colors), Transparent/circle mask | NPC ใหม่ทุกตัว (`CT`, `MRI`, `RT`, `NucMed`, `Porter`) ต้องมี **4 อารมณ์** (`neutral`, `happy`, `concerned`, `alert`) บนกรอบ `64×64` |
| **UI Panel & Font Lock** | `Panel9Slice` navy fill `#10214E` / `#1B3675`, inner cyan border `#88C8FF`, highlight `#FFC94A` / `#FFF0A6`; Font **`Noto Sans Thai`** + **`Silkscreen`** (`WOFF2 SIL OFL 1.1`) via `ThaiText` | ห้ามใช้ Dark Obsidian (`#0A0A0B`) ทับ Navy HUD ของเกม, ห้ามใช้ `BitmapText` กับภาษาไทย |
| **Master Color Palette** | **`52` named tokens** ใน `art/palette/radtech.palette.json` (`ink_deep #141A33`, `ink_soft #243056`, `scrubs #5FB5FF/#2566D4/#1A4096`, `coat #FFFFFF/#EAF0FA/#BAC7DF`, `gown #E6F4FF/#B3D9F5`, `teal #6FE3C1/#2BB897`, `amber #FFF0A6/#FFC94A/#E69B19`, `hazard_red #D93848`) | PixelFX และ Monster ใช้ Accent ได้ตาม Modality (เช่น MRI Cyan/Purple, RT Gold/Amber, NucMed Toxic Teal/Lime `#6FE3C1`) แต่ **ห้ามหลุด Quantized Pixel Outline `#141A33` หรือ Light Direction 45°** |
| **Banned Sources** | **Zero** crops from `docs/reference/*.png`, **Zero** watermarked AI photos, **Zero** mixed-DPI sprites | ต้องผ่าน Automated Palette/Size Validator + Human Contact Sheet Review ก่อนผูกลง `assets.manifest.json` |
