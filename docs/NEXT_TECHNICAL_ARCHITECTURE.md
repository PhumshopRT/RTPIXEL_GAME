# RADTECH PIXEL — Technical Architecture & Master Data Contracts (`docs/NEXT_TECHNICAL_ARCHITECTURE.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!IMPORTANT]
> **Architecture Boundary (`AGENTS.md` #4):** ระบบธุรกิจ/คณิตศาสตร์ทั้งหมด (`src/systems/`, `src/core/` logic) ต้องเป็น **Pure TypeScript (ห้าม import `phaser`)** เพื่อให้รันร่วมกันทั้งบน Browser Client, Unit Test (`vitest`), และ Node.js Authoritative Backend (`Colyseus`) ได้โดยไม่ต้องเขียนซ้ำ 2 รอบ

## สรุป (Executive Summary)
- กำหนดโครงสร้างโมดูลที่ต้อง **แก้ไข/Fix (`Phase 0`)**, **Split/Refactor (`Phase 0–1`)**, และ **สร้างใหม่ (`Phase 1–6`)** จากฐานไฟล์ปัจจุบันโดยไม่รื้อของดีเดิม (`ExposureModel`, `SaveManager`, `EventBus`, `GridPathfinder`, `ThaiText`)
- นิยาม **Typed `EventBus` Events**, **JSON Data Contracts ครบทุก Domain (`skills`, `poses`, `zones`, `dungeons`, `items`, `recipes`)**, และ **Save Schema Migration Plan (`v6 → v7 → v8`)** ที่กู้คืน `legacyState` ที่ตกหล่นใน `SaveManager.ts:296-343`
- วางมาตรฐาน Code Splitting & Asset Bundle (`< 500 kB` per chunk, ลบ warning Build `1,388.95 kB` ปัจจุบัน), Soak/Unit/E2E CI Gates และ **Master ID Registry** ที่ลิงก์ทุกไฟล์ `NEXT_*.md` ให้ตรงกัน 100%

## สมมติฐาน (Assumptions)
1. TypeScript `strict: true`, Vite, ESLint, Prettier, Vitest และ Playwright (`npm run check` + `npm run e2e`) ยังคงเป็น Single Source of Gate สำหรับทุก Commit
2. เมื่อเพิ่ม Backend `server/` ใน Phase 5 จะจัดเป็น Monorepo Package แยก (`packages/shared-sim` หรือ `src/systems` imported cleanly) โดยไม่ทำให้ Bundle `vite build` ฝั่ง Browser ดึง Server Dependencies เข้ามา

## การตัดสินใจหลักที่เกี่ยวข้อง
อ้างอิง [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md): `dec.01` (`fix_critical_first`), `dec.02` (`modular_layered_pixel_rig`), `dec.13` (`colyseus_ts_sg_plus_supabase`), `dec.17` (Phase sequence).

---

## 1. Module Plan: Refactor vs Extend vs New Modules

```mermaid
flowchart TB
    subgraph Core["Pure TS Core & Shared Sim (Client & Colyseus Server)"]
        EXP["ExposureModel.ts (Extend)\n6+ Modalities + Geometric Modifiers"]
        POS["PoseEvaluator.ts (NEW)\n14-Joint Angle + Landmark Validation"]
        SKL["SkillTreeSystem.ts (Extend)\n76 Nodes, Specs, Respec & Hotbar"]
        ECO["Inventory/Shop/CraftEngine (NEW)\nDeterministic Workbench + Token Pity"]
        DNG["DungeonEngine.ts (NEW)\n20Hz Tick, AI Fellows, Boss Burst"]
        SAV["SaveManager.ts (Fix P0 + v7/v8)\nRestore legacyState + Cloud Adapter"]
    end

    BUS["EventBus.ts & GameStore.ts (Extend Typed Unions)"]

    subgraph Scenes["Phaser 3.90 Scenes & Pooled Renderers"]
        HWS["HospitalWorldScene (Split)\nZoneLoader + Cutaway + Porter + Peers"]
        XRS["XRayRoomScene (Extend)\nModular PatientPoseRig + 6-to-24 Cases"]
        DGS["DungeonScene (NEW)\nHybrid Action Camera + Scatter Telegraphs"]
        FXM["FxManager.ts (NEW)\nPooled PixelFX + WCAG 2.3.1 Governor"]
    end

    subgraph UI["Decoupled UI Views (ViewModel Driven)"]
        MOD["Modal Router (Split MenuModals 789L)\nCharModal / AtlasModal / ShopModal / PartyModal"]
        HUD["UIScene + DungeonHotbarView (Extend)"]
    end

    EXP & POS & SKL & ECO & DNG & SAV <--> BUS
    BUS <--> HWS & XRS & DGS & FXM & MOD & HUD
```

| File / Area | Status & Action | Concrete Engineering Work |
|---|---|---|
| `src/core/SaveManager.ts` | **Fix P0 + Migrate `v7→v8`** | แก้ lines 296–343 กู้ `legacyState`; เพิ่ม v7 (`specId`, `equippedSlots[10]`, `unlockedZones`, `unlockedPorters`, `hotbar[6]`, `craftMatLedger`, `dutyTokens`, `mentorshipRep`) และ v8 (`accountLink`, `pdpaConsent`, `serverSeq`) |
| `src/core/featureFlags.ts` | **Wire Cleanly** | ผูกกับ Scene Doors, Shops, `zone.ward_qa` (Noise Lab) และ Dev Preview Flags ใน `vite` config |
| `src/ui/MenuModals.ts` (`789` lines) | **Split into Feature Modules** | แตกออกเป็น `CharacterGearModal.ts`, `SkillTreeModal.ts`, `WorldAtlasModal.ts`, `LearningCodexModal.ts`, `AchievementModal.ts`, `SettingsModal.ts`; ย้ายข้อความ UI เข้า `src/data/i18n.*.json` 100% |
| `src/scenes/HospitalWorldScene.ts` (`712` lines) | **Split Helper Controllers** | แยก `ZoneMapLoader.ts`, `NpcInteractionController.ts`, `WorldPromptManager.ts` (แก้ป้าย `E - คุย` ชน `!`), และ `RemotePeerRenderer.ts` |
| `src/ui/XRayHudView.ts` + `StationDrawer.ts` | **Fix Overlap + Bind Rig** | แยก Depth ของ Modal กับ `FxManager` (`#bug.ux.01` & `#bug.ux.04`); เชื่อมปุ่มหมุนข้อต่อ/Touch Stepper Ribbon กับ `PatientPoseRig` |
| `vite.config.ts` | **Dynamic Chunk Split** | แยก `manualChunks`: `vendor-phaser` (~1.0 MB cached separately), `core-sim`, `zone-assets`, `modal-ui` ลด main bundle < `300 KB` |
| `src/systems/qaEngine.ts` + `CraftingSystem.ts` | **NEW (`Phase 3`)** | Pure TS Logic สำหรับ QA Image Defect repair (`Noise Lab`) และ Deterministic Recipes (`dec.05`) |
| `src/game/rig/PatientPoseRig.ts` | **NEW (`Phase 1`)** | 14-joint container renderer + Quantized rotation LUT + 2-Bone IK solver |
| `src/game/network/ColyseusAdapter.ts` | **NEW (`Phase 5`)** | WebSocket client, interpolation buffer `100 ms`, reconnection token, fallback Graceful Offline mode |

---

## 2. Typed `EventBus` Expansion & Lifecycle Discipline

กฎ Listener Cleanups (จาก `AGENTS.md` #4): ทุก Scene ต้องเก็บ Unsubscribe Array และเรียกเคลียร์บน `events.once('shutdown', ...)` (ยืนยันผล Soak test ล่าสุดที่คงที่ **`23` listeners ตลอด 300s**)

```ts
// Additions to GameEventMap (src/core/EventBus.ts)
'pose:jointChanged': { jointId: string; angleDeg: number };
'skill:respecCompleted': { refundSp: number; coinCost: number };
'hotbar:triggerSlot': { slotIndex: 0 | 1 | 2 | 3 | 4 | 5; targetWorldPos?: { x: number; y: number } };
'zone:transferRequested': { targetZone: string; targetSpawn: string; viaPorter: boolean };
'economy:craftSuccess': { recipeId: string; resultItemId: string };
'dungeon:burstPhaseStart': { bossId: string; challengeType: string; deadlineMs: number };
'dungeon:burstPhaseResult': { success: boolean; bonusApplied: boolean };
'net:peerUpdated': { sessionId: string; x: number; y: number; anim: string; equipHash: string };
'net:chatEmote': { senderName: string; presetId?: string; emoteId?: string };
'fx:play': { fxId: string; x: number; y: number; layer: 'world_floor' | 'world_actor_over' | 'hud_above_scene_below_modal' };
```

---

## 3. Code Quality, Validation & Soak CI Gates

| Gate Command | Current Checks | Additions in Expansion (`Phase 0–6`) |
|---|---|---|
| `npm run check` | `tsc`, `eslint`, `vitest`, `validate:data`, `validate:maps`, `build` | เพิ่ม `prettier --check` (`#bug.fmt.01` clean!), ตรวจ DAG/SP Budget ใน `validate:data`, ตรวจ Multi-zone BFS + Warp Parity ใน `validate:maps`, ตรวจ Pixel Palette & Flash Rate บน Asset ใหม่ |
| `npm run e2e` | `18` Playwright specs | เพิ่ม Visual Regression Diff ต่อ Screenshot `1280×720` & `844×390`, Flow Test จัดท่า 6 Projections, Flow ลง `dungeon.scatter_crypt`, และ `Soak 300s` Gate (`avgFps ≥ 55`, `ΔListeners === 0`, `Console/Page/HTTP Errors === 0`) |
| Server CI (`Phase 5+`) | — | `@colyseus/testing` authoritative ledger race-condition tests, 500-bot Load Soak in SG staging |

---

## 4. Master Canonical ID Registry (Cross-Document Consistency Lock)

เพื่อไม่ให้เกิดชื่อซ้ำซ้อนหรือคนละสเปกข้าม 15 เอกสาร ทุกเอกสาร `NEXT_*.md` ยึด **Prefix มาตรฐานชุดเดียวกัน** ดังนี้:
- **`zone.*` (`13` โซน):** `zone.plaza`, `zone.lobby`, `zone.ward_xray`, `zone.ward_qa`, `zone.academy`, `zone.supply_mall`, `zone.garden`, `zone.guild_hall`, `zone.trauma_er`, `zone.ward_ct`, `zone.ward_mri`, `zone.ward_rt`, `zone.ward_nucmed`
- **`case.*` / `pose.*` (`6` v1 / `24+` full):** `case.chest-pa` (`pose.chest_pa_erect`), `case.chest-lateral` (`pose.chest_lateral_l`), `case.hand-pa` (`pose.hand_pa_tabletop`), `case.wrist-pa` (`pose.wrist_pa_tabletop`), `case.knee-ap` (`pose.knee_ap_supine`), `case.c-spine-lat` (`pose.cspine_lateral_erect`), `case.skull-caldwell` (`pose.skull_pa_caldwell`), ฯลฯ
- **`skill.<tree>.*` (`30` v1 / `76` full):** `skill.common.*` (`12` max), `skill.xray.*` (`16`), `skill.ct.*` (`16`), `skill.mri.*` (`16`), `skill.rt.*` (`16`) — รวม `16` Legacy IDs เดิมจาก `skills.json`
- **`dungeon.*` / `boss.*` (`5` ดันเจี้ยน):** `dungeon.scatter_crypt` (`boss.fog_wraith`, `boss.lord_scatter`), `dungeon.helix_vortex` (`boss.osmolar_slime`, `boss.dr_dose_creep`), `dungeon.tesla_quench` (`boss.cryo_wisp`, `boss.tesla_poltergeist`), `dungeon.bunker_isocenter` (`boss.laser_golem`, `boss.phantom_linac`), `dungeon.isotope_vault` (`boss.glucose_shade`, `boss.halflife_chimera`)
- **`shop.*` (`7` ร้าน):** `shop.supply_depot`, `shop.cafeteria`, `shop.bookstore`, `shop.qa_calibration`, `shop.radiopharm`, `shop.tailor_wardrobe`, `shop.duty_quartermaster`
- **`fx.*` (`22` เอฟเฟกต์)**, **`src.*` (`34` แหล่งอ้างอิง)**, **`cr.*` (`16` รายการตรวจทาน)**, **`dec.*` (`22` การตัดสินใจ JEV)**
