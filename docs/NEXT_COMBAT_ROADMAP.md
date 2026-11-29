# RADTECH PIXEL — Combat & Dungeon Expansion Master Roadmap (`docs/NEXT_COMBAT_ROADMAP.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-29
- **Commit SHA:** `bc4c2b5be431d38476c68f338da40fd0f042be74b7a` (`branch: plan/combat-dungeon`, base `PhumshopRT/RTPIXEL_GAME` `main`)

> [!IMPORTANT]
> **Planning Gate & Clinical Disclaimer:** **"เกมนี้เป็น simulation เพื่อการเรียนรู้ ไม่ใช่ clinical protocol"** (`SIMULATION ONLY · NOT FOR DIAGNOSIS OR CLINICAL USE`) — เอกสารนี้จัดทำในโหมดวางแผนอย่างเดียว (**ห้ามประเมินเวลาเป็นวันหรือสัปดาห์** ใช้เฉพาะ **`Complexity S / M / L / XL`** พร้อมเหตุผลความยาก) และจะเริ่มพัฒนา Phase 1 ได้ก็ต่อเมื่อเจ้าของโครงการพิมพ์ตรงตัวว่า **`"อนุมัติ Combat & Dungeon Roadmap"`** (หรือระบุเฉพาะ Phase ที่อนุมัติ)

## สรุป (Executive Summary)
1. วางแผนการยกระดับระบบ Action Combat, Monster AI, 76-Node Skill Combat, PixelFX (`v0.3.1`), 5 Dungeons, Loot/Sets, และ Party Co-op บนโครงสร้างเดิม (`Extend Before Rebuild`) แบ่งเป็น **8 เฟสตาม Dependency จริง (`ph.combat.0` ถึง `ph.combat.7`)** พร้อมสายงานขนาน (**`Code` / `Art & FX` / `Content Review` / `Online`**)
2. **ลำดับการลดความเสี่ยงสูงสุด (`dec.combat.01`, `dec.combat.15`, JEV `p=1.00`/`0.99`):** เริ่มจากแก้ P0 Refactor (`SaveManager.ts:537` ลบ `clearedDungeons`, `UIScene:619` Mouse/Touch Hotbar Bypass + Touch `≥44 CSS px`, แทนที่ `.includes()` ด้วย `EffectRegistry`, แยก Pure-TS `CombatCore`, และทำ Greybox Combat Sandbox หลัง `featureFlags` ใน `Phase 1`) → `Phase 2 Monster AI` → `Phase 3 PixelFX` → **`Phase 4 MVP Vertical Slice (Scatter Phantom Crypt)`** → `Phase 5 Dungeons 2–5` → `Phase 6 Online Co-op` → `Phase 7 Polish & Endgame`
3. **เส้นทางผลิตภาพ & ต้นทุน (`generate2dmedia` `forge_doctor`):** เครื่องปัจจุบันมีสถานะ **`no-route`** สำหรับ Paid API/Local CLI จึงใช้ **Zero-Cost Deterministic Toolchain (`$0`: `pixelfx v0.3.1` + `astra-pixel-art` + `codeart2d` fallback + `radtech-pixel-art-direction` 4-Gate Review)** แบ่งผลิตเป็น **Batch 1 (MVP) / Batch 2 (CT & MRI) / Batch 3 (RT, PET/NM & Co-op)** โดยยังแนบตารางราคาอ้างอิง Paid API ไว้เผื่อเจ้าของต้องการใช้ในอนาคต
4. **การคัดเลือก MVP (`§21`):** ประเมินทั้ง 5 ดันเจี้ยนด้วยตารางคะแนน 6 แกน ยืนยัน **`dungeon.scatter_crypt` (`Scatter Phantom Crypt`, `Lv.12`)** ชนะที่ `28/30` คะแนน เพราะเข้าถึงได้ก่อนเลือกสาย `Lv.25`, ต่อยอดเนื้อหา X-Ray/Collimation/15% kVp จาก `XRayRoomScene` ได้ตรงที่สุด, และมีความเสี่ยงด้าน Asset/Clinical Review ต่ำที่สุด
5. **หมายเหตุการ Reconcile หมายเลข Phase ข้ามเอกสาร:** เลข Phase ในเอกสารสถาปัตยกรรม (`Phase 1–5` ใน [NEXT_COMBAT_ARCHITECTURE.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_ARCHITECTURE.md) และ [NEXT_DUNGEON_EXPANSION.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_DUNGEON_EXPANSION.md)) เป็นชื่อย่อของสายงาน Code ซึ่งเชื่อมตรงเข้าสู่ **Master Phases `ph.combat.0`–`ph.combat.7`** ของ Roadmap ฉบับนี้ (`MVP` = `ph.combat.4`, `Dungeons 2–5` = `ph.combat.5`, `Colyseus Co-op` = `ph.combat.6`, `Weekly/Endgame` = `ph.combat.7`)

## สมมติฐาน (Assumptions)
1. ไม่มีการแก้ไข `src/`, `public/`, `server/`, `tests/`, หรือ Save Schema จริงในรอบ `ph.combat.0` นี้; ทุกไฟล์ที่ระบุใน `Proposed New Files` เป็นแผนสำหรับช่วงหลังได้รับอนุมัติ
2. ระบบใหม่ทั้งหมดใช้ `CombatFeatureFlags` (`combatV2Core`, `dungeonUniquenessV2`, `lootAndSetsV2`, `weeklyChallenge`, `coopOnlineTransport`) ใน `src/core/featureFlags.ts` เพื่อวิ่งคู่ขนานกับ Dungeon เดิมจนผ่าน Parity Gate
3. ตัวเลขสมดุลที่ยังไม่ได้ทดสอบบน Engine/Bot จริง (เช่น Pacing `12–20 นาที`, DPS/TTK, Drop `%`, Gear Cap `<=30%`, Dodge Grace `<=150ms`) ติดป้าย `[HYPOTHESIS]` และต้องผ่านการ Validate ใน Phase ที่กำหนด

## การตัดสินใจหลัก (Main Decisions)
อ้างอิงรายละเอียดเต็ม + ผล Live TypeSafe JEV (`jev-1.14.0`) ได้ที่ [NEXT_COMBAT_DECISIONS.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_DECISIONS.md):
- `dec.combat.01`, `dec.combat.13`: แก้ P0/P1 Refactor (`R1–R6`) + `CombatCore` + Greybox Sandbox ก่อนขยายคอนเทนต์
- `dec.combat.06`: คง `76` โหนด (`95 SP`) พร้อมแก้ `15` Passive CT/MRI/RT & `Lv>25 respec`, รอเจ้าของยืนยันเรื่อง SP Trade-off
- `dec.combat.07`, `dec.combat.08`: Hybrid PixelFX (`Baked 15–20fps` + `Seg-Beam` + `GFX-Pool` + `Tween-Bbox`) + Per-Scene `FxManager` + Global `FlashGovernor`
- `dec.combat.09`, `dec.combat.14`: เลือก `dungeon.scatter_crypt` เป็น MVP Vertical Slice (`ph.combat.4`)
- `dec.combat.15`: จัดลำดับ `ph.combat.0 → ph.combat.7` พร้อม Parallel Tracks (`Code`, `Art & FX`, `Content Review`, `Online`)

## คำถามที่ค้าง (Open Questions)
- ดูรายการทั้งหมดที่รอเจ้าของตัดสิน (**7 ข้อ**) และรอ SME ตรวจทาน (`cr.combat.01`–`cr.combat.09`) ใน [NEXT_COMBAT_DECISIONS.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_DECISIONS.md) §§5–6

---

## 1. Master Dependency Graph — Parallel Tracks (`§20`)

> **Parallelism Rules:**
> - **Track A (`Code`)** เดินเป็นแกนหลัก (`P0 → P1 → P2 → P3 → P4 MVP → P5 → P6 → P7`)
> - **Track B (`Art & FX`)** เริ่มออกแบบ Sprite/Tileset/PixelFX Contact Sheet ตั้งแต่ **Phase 1** ขนานกับ Code Refactor และส่งมอบจริงเข้า `P3` (`Batch 1`), `P5` (`Batch 2 & 3`)
> - **Track C (`Content Review`)** ส่งคิว `cr.combat.01–09` ให้ SME/อาจารย์รังสีฯ ตรวจตั้งแต่จบ **Phase 0** เพื่อให้ Sign-off เสร็จทันก่อนปลดล็อก `P4` (`cr.combat.04`) และ `P5` (`cr.combat.01–03, 05–09`)
> - **Track D (`Online`)** ล็อก Network Contract (`ActorIntent`, `IActorController`, `CombatCore` Pure TS) ใน **Phase 1**, เตรียม CI/Staging Server ขนานใน `P4–P5`, แล้วเชื่อมต่อเต็มรูปแบบใน **Phase 6**

```mermaid
flowchart LR
    subgraph TrackA["Track A: Core Combat & Gameplay Code"]
        P0["ph.combat.0: Phase 0 Audit\nBaseline, 76 Skills, Repo & Perf"]
        P1["ph.combat.1: Combat Foundation\nR1-R6 Fixes, EffectRegistry, CombatCore\nUnified Hotbar, Greybox Sandbox"]
        P2["ph.combat.2: Monster AI & Boss Core\n10-State HFSM, Attack Tokens, A*\nBreak Gauge, Counter Window"]
        P3["ph.combat.3: PixelFX Integration\nWorld FxManager, FlashGovernor\nSeg-Beam, Batch 1 Sheets"]
        P4["ph.combat.4: MVP Vertical Slice\ndungeon.scatter_crypt 4 Stages\nPity N=6, Chest, Save v9"]
        P5["ph.combat.5: Dungeon Expansion\nHelix/Tesla/Bunker/Isotope\nDiffs, Sets <=30%, Upgrades"]
        P6["ph.combat.6: Party & Online Co-op\nColyseusTransport 20Hz\nSupabase Ledger, PDPA UI Fix"]
        P7["ph.combat.7: Polish & Endgame\nWeekly Mutator, 19 Codex\n50k Monte Carlo, Final Soak"]
        P0 --> P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7
    end

    subgraph TrackB["Track B: Art & PixelFX Pipeline ($0 / Gated)"]
        A1["Art Batch 1 Spec & Previews\nCrypt 68x22 Tileset, Golem/Drone\npixelfx Batch 1 + 4-Gate Review"]
        A2["Art Batch 2: CT & MRI Packs\nHelix/Tesla Tilesets, Ooze/Bosses\nfx-ct-pack + fx-mri-pack"]
        A3["Art Batch 3: RT, PET/NM & Co-op\nBunker/Vault Tilesets, Aura FX\nfx-rt-pack + fx-nuc-pack"]
        A1 --> A2 --> A3
    end

    subgraph TrackC["Track C: Clinical Content Review (cr.combat.*)"]
        C1["SME Review Queue\ncr.combat.04 (MVP ALARA)\ncr.combat.01..03, 05..09 (Modalities)"]
        C2["SME Sign-off Gate\nApprove Display Names & Tooltips"]
        C1 --> C2
    end

    subgraph TrackD["Track D: Online Infrastructure & Server CI"]
        D1["Lock Pure-TS Contracts in P1\nIActorController & ActorIntent"]
        D2["Server CI Setup & Hardening\nnpm ci, tsc, Drop hitsTaken Trust"]
        D3["SG Staging Deploy\nColyseus 0.15 + Supabase RLS"]
        D1 --> D2 --> D3
    end

    P0 --> A1
    P0 --> C1
    P1 --> D1
    A1 -->|"Art Gate Passed"| P3
    C2 -->|"cr.combat.04 Sign-off"| P4
    A2 -->|"Batch 2 Gate"| P5
    A3 -->|"Batch 3 Gate"| P5
    C2 -->|"cr.combat.01-09 Sign-off"| P5
    D3 --> P6
    A3 -->|"Co-op/Title Visuals"| P6
```

---

## 2. Phase Breakdown (`ph.combat.0` – `ph.combat.7`, §20 Complete 11-Heading Spec)

### `ph.combat.0` — Phase 0: Audit, Research & Blueprint Planning *(เสร็จสิ้นในรอบนี้)*
- **Complexity:** **`M`** *(เหตุผล: ต้องตรวจซอร์สโค้ดจริง 76 สกิล/5 ดันเจี้ยน/Server/E2E, รัน Playwright 5 Viewports + 300s Soak บน Local และ Production 2 แห่ง, เรียก Live JEV, และประสานเอกสาร 10 ไฟล์โดยห้ามแก้โค้ด)*
- **Save Impact:** ไม่แก้ Schema (`SAVE_SCHEMA = 8`); พบ P0 Bug ที่ `SaveManager.ts:537` (`clearedDungeons` ถูกลบเมื่อ Reload)
- **Feature Flag:** อ่านอย่างเดียว (`VITE_TEST_HOOKS=1` ใช้เฉพาะ Local Audit Context)
- **Owner / JEV Gate:** ตรวจรับเอกสารทั้ง 10 ไฟล์, ผล Live JEV (`4/4` Batch `200 OK`), และเจ้าของพิมพ์ **`"อนุมัติ Combat & Dungeon Roadmap"`**
- **Phase Exit Gate:** ครบ DoD §24 ของรอบ Planning (`git diff --stat main...HEAD` แตะเฉพาะ 10 เอกสาร + `docs/next/combat/**`)

1. **Objective:** ตรวจสอบสถานะจริงของ Combat, Skill Tree, Monster AI, PixelFX, Dungeons, Save, Server และ Live Deploy เพื่อวางพิมพ์เขียวที่พร้อม Implement โดยไม่มีข้อสันนิษฐานลอย ๆ
2. **Scope (In / Out):**
   - *In:* Static & Runtime Audit, 5-Viewport + 300s Soak Playwright, PixelFX Workbench Preview (`16` ไฟล์นอก runtime), Research `src.combat.*` (`26` แหล่ง), Live JEV 15+4 คำถาม, เอกสาร 10 ไฟล์
   - *Out:* แก้โค้ด `src/` / `server/` / `tests/`, สร้าง Asset runtime ใหม่, แก้ Save schema, Deploy หรือ Merge
3. **Existing Files:** อ่าน `src/**`, `server/**`, `src/data/*.json`, `public/assets/*`, `art/palette/radtech.palette.json`, `docs/*.md`
4. **Proposed New Files:** เอกสาร 10 ไฟล์ (`docs/NEXT_COMBAT_*.md`, `docs/NEXT_SKILL_ROUTING.md`, `docs/NEXT_PIXELFX_COMBAT_PLAN.md`, `docs/NEXT_MONSTER_BESTIARY.md`, `docs/NEXT_DUNGEON_EXPANSION.md`) + `docs/next/combat/{evidence,screenshots,fx-preview}/**`
5. **Skills Required:** `game-playtest`, `playwright`, `game-studio`, `radtech-pixel-art-direction`, `pixelfx`, `phaser-engineer`, `rpg`, `game-ai`, `game-feel`, `level-design`, `save-systems`, `performance-optimization`, `jev-system-one`, `generate2dmedia`
6. **Dependencies:** เข้าถึง `PhumshopRT/RTPIXEL_GAME` `main` @ `bc4c2b5`, ตัวแปร `TYPESAFE_API_KEY`, Chromium headless
7. **Technical Risks:** `npm run e2e` เขียนทับ PNG tracked 26 ไฟล์ (บรรเทาด้วย `git restore`), `server/` ขาด `node_modules`/`.env` (ติด `[UNVERIFIED]`)
8. **Art Requirements:** ทำ Preview Pack 16 ไฟล์ใน `docs/next/combat/fx-preview/` (`<= 4.1 MB`, `NOT RUNTIME ASSETS`) และสกัด Combat Art Checklist 51 สีจาก `radtech.palette.json`
9. **Tests Required:** Read-only `typecheck`, `lint`, `format:check`, `test` (`48/48`), `validate:data`, `validate:maps`, `build`, `e2e` (บันทึก `1` failure), Isolated Playtest + 300s Soak
10. **Acceptance Criteria (วัดได้):** `10` เอกสารครบ, `27` screenshots + `16` FX previews, `4/4` JEV `200 OK`, ตัวเลขตรงกันทุกไฟล์, `git status` ไม่มีไฟล์นอก Write Fence
11. **Definition of Done:** ผ่าน Checklist §24 ใน [NEXT_COMBAT_ACCEPTANCE.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_ACCEPTANCE.md) และหยุดรอคำสั่งอนุมัติจากเจ้าของ

---

### `ph.combat.1` — Phase 1: Combat Foundation, P0 Refactors & Greybox Sandbox
- **Complexity:** **`L`** *(เหตุผล: ต้องแยก Logic การต่อสู้ออกจาก `DungeonScene.ts` 716 บรรทัดให้เป็น Pure-TS `CombatCore` Fixed Tick `20Hz` + ทำ `EffectRegistry` รองรับ 27 Active + เชื่อม `15` Passive ที่ตายอยู่ + แก้ `SaveManager:537` และ Input/Touch Parity ข้าม 3 ช่องทาง)*
- **Save Impact:** แก้บั๊ก **`SaveManager.ts:537`** (`clearedDungeons: base.clearedDungeons` -> sanitize/merge `raw.clearedDungeons`) โดย **ยังไม่เปลี่ยน `SAVE_SCHEMA = 8`** (เพิ่ม Regression Test v5..v8 + atomic `.bak` sequence); กู้ `clearedDungeons` จาก `questProgress['dg:*']` ได้หากมี
- **Feature Flag:** **`combatV2Core`** (`false` เป็นค่าเริ่มต้นระหว่างพัฒนา → เปิด `true` ใน Greybox Sandbox & Parity E2E; คง Code Path เดิมคู่ขนาน)
- **Owner / JEV Gate:** เจ้าของต้องยืนยัน **Owner Decision #2 (`95 SP` vs `~115 SP`)** และ **Owner Decision #1 (`PhumshopRT` Repo Governance)** ก่อนปิด Phase 1
- **Phase Exit Gate:** `npm run check` (รวม `validate:combat-data`) + `npm run e2e` (`26/26` เขียว, 0 PNG overwritten!) + Greybox Sandbox Playable Demo ผ่าน Input Parity 100%

1. **Objective:** ซ่อมคอขวด P0 ทั้งหมด (`R1–R6` ยกเว้น Full Server Co-op) และสร้างรากฐาน Pure-TS `CombatCore`, `EffectRegistry`, `ModifierAggregator`, `Hybrid Targeting`, `Unified Hotbar`, `World FxManager Shell`, `Data Validators` และ Greybox Combat Sandbox เพื่อทดสอบและจูนความสนุกของท่าโจมตี/Dash/Buffer ก่อนใส่ AI และ Art จริง
2. **Scope (In / Out):**
   - *In:* แก้ `SaveManager.ts:537`; Unify `useSlot(i)` บน Keyboard (`1–6`, `Numpad1–6`), Mouse, Touch; ปรับ Touch Buttons บน `844×390` เป็น `>= 82 logical px` (`>= 44.4 CSS px`); แก้ `KeyP` lock (`InputManager:57`) & `e.code` remap base; แทน `.includes()` (`DungeonScene:398-406`) ด้วย `EffectRegistry`; เชื่อม `15` Passive ที่ตกหล่น + แก้ `Lv>25 respec` (`SkillTreeSystem:186`); แก้ `FellowPartyModalView` (Lv.1 bypass + PDPA tab overlap); สร้าง Pure-TS `CombatCore` (`20Hz` + Seeded `Mulberry32` + Basic 3-hit + Dash 2 charges `250ms` i-frames + ALARA Focus + Ult Gauge), `TargetingSystem` (Hybrid), `StatusSystem`, `ModifierAggregator`, `IActorController` + Net Contract stubs (`ActorIntent`, `CombatReplayLog`); ย้าย E2E screenshot output ไป `test-results/` และแก้ `progression.spec.ts:114`; เก็บไฟล์ unused `169 KB`; สร้าง **Greybox Combat Sandbox** (`featureFlags.combatV2Core`)
   - *Out:* Monster AI แบบซับซ้อน (ใช้หุ่นซ้อม Greybox พื้นฐานเท่านั้น), PixelFX Baked Sheets (ใช้ placeholder wireframe/existing flash ใน sandbox), Dungeons 2–5 maps, Colyseus WebSocket runtime
3. **Existing Files:** `src/core/{SaveManager,InputManager,EventBus,GameStore,featureFlags,devHooks}.ts`, `src/systems/{HotbarSystem,SkillTreeSystem,EquipmentSystem,DungeonSystem,FxSafety}.ts`, `src/scenes/{DungeonScene,UIScene}.ts`, `src/ui/{FxManager,TouchControls}.ts`, `src/ui/modals/{DungeonOverlayView,FellowPartyModalView,CatalogModalsView,SettingsModalView}.ts`, `src/data/{skills,dungeons,items,assets.manifest}.json`, `tools/validate-data.ts`, `tests/e2e/progression.spec.ts`
4. **Proposed New Files:** `src/systems/combat/{CombatCore,TargetingSystem,EffectRegistry,StatusSystem,ModifierAggregator,LocalPlayerController,SeededRng,types}.ts`, `src/data/{effects,statuses}.json`, `tools/validate-combat-data.ts`, `tests/{unit/combatCore,unit/effectRegistry,unit/saveClearedDungeons,e2e/hotbarParity}.test|spec.ts`, `tests/fixtures/save-v8-dungeon.json`
5. **Skills Required:** `phaser-engineer`, `phaser-core`, `phaser-arcade-physics`, `input-systems`, `rpg`, `game-feel`, `save-systems`, `game-ui-ux`, `playwright`
6. **Dependencies:** อนุมัติแผน (`ph.combat.0`), ตอบคำถาม Owner #1, #2
7. **Technical Risks:** Refactor `DungeonScene` กระทบโหมดเดิม → ใช้ Flag `combatV2Core`; เปลี่ยน `skills.json` effect fields กระทบผู้เล่นเดิม → คง Node IDs 76 ตัว 100%
8. **Art Requirements:** **ไม่ต้องสร้างภาพใหม่** — ใช้ Placeholder Greybox Shapes / `Phaser.Graphics` ใน Sandbox; **Track B ขนาน:** เริ่มจัดทำ Spec/Prototype ของ **Batch 1 (`fx-core-ui`, `fx-combat-common`, `fx-crypt-pack`, `lead_baffle_golem`, `collimator_drone`, `dungeon_scatter_crypt 68×22`)** ตาม `forge_doctor` route (`$0` `pixelfx` + `astra-pixel-art` + `codeart2d`)
9. **Tests Required:** Vitest Unit Tests (`SaveManager:537` round-trip reload, ครบทั้ง `27` Active `EffectSpec` & `49` Passives, `respecSkills` Lv>25, Hybrid targeting cone/line/LoS, Seeded RNG determinism, Ratio damage & 30% gear cap, Status DR); Playwright E2E (`progression.spec.ts` fix, Hotbar 3-Input Parity, Touch `>=44 CSS px`, PDPA layout, Lv.1 gate block, `git status` zero tracked PNG edits)
10. **Acceptance Criteria (วัดได้):**
    - `clearedDungeons` & `pityCounter` คงอยู่ 100% หลัง `F5` Reload
    - กด `common-swift-scrubs` (`Digit2` / Mouse / Touch) พุ่ง `110 px` (0 DMG); กด `ct-extravasation-aid` (`Digit6`) ฮีล `+45` & Cleanse; สกิลโจมตีทำดาเมจตรง `EffectSpec` ครบ `27/27`
    - Mouse, Keyboard (`1–6`/`Numpad1–6`), Touch (`>= 44 CSS px` บน `844×390`) ยิง Event เดียวกันและให้ผล `Shield/DMG/CD` ตรงกัน `100%`
    - Greybox Sandbox จูน Basic 3-hit + Dash (`250ms` i-frames) + Cancel Window + Input Buffer (`120ms`) ได้ที่ `60 FPS`
11. **Definition of Done:** `npm run check` (`0`), `npm run e2e` (`100%` pass, `0` tracked PNG modified), Greybox Sandbox Playtest บน Desktop & Touch ผ่าน, และ `CombatCore` มี `0` imports จาก `phaser`

---

### `ph.combat.2` — Phase 2: Monster AI & Multi-Phase Boss Engine
- **Complexity:** **`L`** *(เหตุผล: ต้องเปลี่ยนจากมอนสเตอร์ยืนนิ่งมาเป็น 10-State HFSM + Grid A\* (`16×16` ไม่ตัดมุม) + DOOM Attack Token Pool + AI Fellow Smart Steering + Boss Break Gauge & Phase Timeline แบบ Deterministic 20Hz)*
- **Save Impact:** ไม่แก้ Schema (`SAVE_SCHEMA = 8`)
- **Feature Flag:** **`combatV2Core`** (เปิดใช้ใน Greybox Encounter Arena + Crypt Test Harness)
- **Owner / JEV Gate:** ตรวจรับ Pacing/TTK Telemetry เบื้องต้นเทียบตารางเป้าหมาย `[HYPOTHESIS]` และยืนยันค่า Token Cap (`2` Solo / `4` 4P)
- **Phase Exit Gate:** 9 Archetypes มีพฤติกรรมแยกกันชัดเจนผ่าน Automated AI Test + ไม่มี Stuck/Infinite Stun-Lock + ทุกการโจมตีมี Telegraph `>= 750ms`

1. **Objective:** สร้างระบบ Monster AI และ Boss Controller ที่ทำให้ศัตรูแต่ละ Archetype และเพื่อน AI Fellows เคลื่อนที่ หลบ คุ้มกัน ดึง โจมตีเป็นรูปทรง และสู้หลาย Phase ได้อย่างชาญฉลาด ยุติธรรม และ Deterministic บน Pure TS
2. **Scope (In / Out):**
   - *In:* `GridPathfinder` (16×16 A* + Stuck Detector `2,000ms` + no diagonal corner cut); 10-State HFSM (`Idle, Patrol, Detect, Chase, AttackWindup, Attack, Recover, Stunned, Enraged, Defeated`); Attack Token Pool; Threat Table (`15%` hysteresis); Off-screen AI LOD (`2.5 Hz`); `9` Archetypes behavior modules + `4` `affix.*` overlays; `BossScript` (2-Phase Mini-Boss + 3-Phase Final Boss + Break Gauge `0–100` + `1,200ms` Counter Window + Soft Enrage `180–240s` + Clinical Burst lock); อัปเกรด `FellowSystem` ใช้ `AiFellowController` (`IActorController`) ให้เดิน/หลบ/ฮีล/ช่วยเหยียบสลักได้จริง (เลิกติดกำแพงมุมซ้าย); `F1` Dev AI Debug Overlay (`VITE_TEST_HOOKS=1` only)
   - *Out:* ภาพ PixelFX จริง & Sprite ใหม่ (ใช้ Placeholder/existing `dungeon-crypt` + Telegraph shapes ชั่วคราว), แมป Dungeons 2–5
3. **Existing Files:** `src/systems/FellowSystem.ts`, `src/data/{dungeons,fellows}.json`, `src/scenes/DungeonScene.ts`
4. **Proposed New Files:** `src/systems/combat/{GridPathfinder,MonsterAI,AttackTokenPool,BossScript,AiFellowController}.ts`, `src/data/{monsters,aiProfiles,encounters}.json`, `tests/unit/{monsterAi,attackTokens,bossPhases,pathfinder}.test.ts`
5. **Skills Required:** `game-ai`, `phaser-arcade-physics`, `rpg`, `level-design`, `phaser-engineer`
6. **Dependencies:** `ph.combat.1` (`CombatCore`, `StatusSystem`, `TargetingSystem`, `validate-combat-data`)
7. **Technical Risks:** มอนสเตอร์เดินติดเสา/ทางแคบ, Attack Token ไม่ถูกคืนตอนโดน Stun/ตาย, AI Fellows ยืนนิ่งขวางทาง → **ลดความเสี่ยง** ด้วย `min corridor >= 3 tiles`, Token Auto-Release hook ใน `Stunned`/`Defeated`, และ Unit Test Stun-mid-windup
8. **Art Requirements:** ใช้ Wireframe Debug & Existing 2-frame Sprites ใน Sandbox; **Track B ขนาน:** ทำ Batch 1 Sprite Strips (`9` states) ของ `enemy.lead_baffle_golem`, `enemy.collimator_drone` และอัปเดต pivot `(0.5, 1)` ของ `dungeon-crypt` ใน `art/review/`
9. **Tests Required:** Vitest (`GridPathfinder` obstacle avoidance, Token Cap <= `maxSimultaneousAttackers`, Token release on death/stun, `BossScript` 70%/30% transitions & Break Gauge DR, `validate-combat-data` hard-fail on any attack missing telegraph or `<750ms`)
10. **Acceptance Criteria (วัดได้):**
    - ทดสอบใน Sandbox: `Mottle Slime` เดินเข้าหา+วางบ่อ, `Artifact Mimic` ซ่อนแล้วพุ่งชนกำแพง+Recover `1.2s`, `Scatter Bat` รักษาระยะข้าง+ยิง 90° Cone, `Lead Baffle Golem` กันหน้า+คุ้มกันบอส — AI ทั้ง `9` Archetypes แยก Behavior ชัดเจน
    - `AttackTokenPool`: แม้มีมอน 8 ตัวพร้อมกัน มีตัวเปิด `AttackWindup` สูงสุด `<= 2` ตัว (Solo Normal)
    - `F1` Dev Overlay แสดง State, Path Waypoints, Aggro/Leash และ Token เหนือหัว (`VITE_TEST_HOOKS=1` เท่านั้น)
11. **Definition of Done:** `npm run check` (`0`), AI & Boss Vitest Suite ผ่าน 100%, `0` Stuck cases ใน 100-tick AI Arena Simulation

---

### `ph.combat.3` — Phase 3: PixelFX Combat Integration, Acting Sync & Flash Safety
- **Complexity:** **`M`** *(เหตุผล: ต้อง Export/Pack `pixelfx` Batch 1 ด้วยกฎเข้มงวด `--no-actor`, ตัด strobe `emp-blast`, ทำ `Seg-Beam` + `Tween-Bbox` status overlays + World-Space `FxManager` + Global `FlashGovernor` และผ่าน `radtech-pixel-art-direction` 4-Gate Review)*
- **Save Impact:** ไม่แก้ Schema (`SAVE_SCHEMA = 8`, อ่านเพียง `settings.reducedMotion`)
- **Feature Flag:** **`combatV2Core`**
- **Owner / JEV Gate:** เจ้าของตรวจรับภาพ Contact Sheet Batch 1 & **Visual Spike (`Seg-Beam` vs `8-Dir` ตาม JEV `t03` `0.63/0.37`)**, และยืนยัน **Owner Decision #4 (`$0` vs Paid API)** & **#5 (`51` palette vs teal token)**
- **Phase Exit Gate:** `radtech-pixel-art-direction` 4-Gate Pass 100% (`0` `HERO2` dummy px, `0` non-palette px, `<=3 flashes/s`, Atlas `<= 2048×1024`, Total VRAM `<= 20 MiB`)

1. **Objective:** ติดตั้งระบบ PixelFX เต็มรูปแบบลงใน `DungeonScene` และ `UIScene` ให้สกิล การโจมตี มอนสเตอร์ Telegraph และ Status ตอบสนองด้วย Acting Timing ที่แม่นยำ ปลอดภัยต่อสายตา (WCAG 2.3.1) และคง Art Identity 100%
2. **Scope (In / Out):**
   - *In:* Extend `FxManager.ts` + `FxSafety.ts` (World `FxManager` ใน `DungeonScene`, `HUD FxManager` ที่ `depth 48 < Modal 86`, `FxBinding` registry, `dedupeMs`, Pool Cap `16` Desktop / `8` Mobile, Global `FlashGovernor <= 3/1000ms`, `Reduced Motion` bypass shake/hit-stop, `getFxStats()` hook); Bake & Pack **Batch 1** (`fx-core-ui` [ปรับ `fx-confetti` / `fx-quest-complete` / `fx-level-up` จาก boot], `fx-combat-common`, `fx-crypt-pack`) จาก `../pixelfx-workbench @ 5294518` (`15–20fps`, trimmed, `--no-actor`, ตัด strobe `emp-blast` เฟรม `38–45`); `Seg-Beam` (`Graphics` + PixelFX caps แทน `.setRotation` ที่ `DungeonScene:466`); `GFX-Pool` Colorblind-Safe Telegraphs (รูปทรง + ลายเส้นเฉียง); `Tween-Bbox` status overlays; Host-Side Visual Hit-Stop (`40–140ms`, ไม่แช่ clock); อัปเดต `THIRD_PARTY_NOTICES.md` & `ASSET_CATALOG.md`
   - *Out:* Batch 2 (CT/MRI) & Batch 3 (RT/PET/NucMed) Export (ทำใน `ph.combat.5`–`6`)
3. **Existing Files:** `src/ui/FxManager.ts`, `src/systems/FxSafety.ts`, `src/scenes/{DungeonScene,UIScene,XRayRoomScene}.ts`, `src/ui/{ChestXrayPreview,XRayHudView}.ts`, `src/core/{EventBus,ManifestLoader,AudioManager,devHooks}.ts`, `src/data/assets.manifest.json`, `THIRD_PARTY_NOTICES.md`, `ASSET_CATALOG.md`
4. **Proposed New Files:** `src/data/fxBindings.json`, `public/assets/{fx-core-ui,fx-combat-common,fx-crypt-pack}.{png,json}`, `tools/validate-fx-safety.ts`, `tests/unit/flashGovernor.test.ts`, `tests/e2e/fxSafetyAndVisual.spec.ts`
5. **Skills Required:** `pixelfx`, `radtech-pixel-art-direction`, `game-feel`, `performance-optimization`, `create-game-assets`, `generate2dsprite` (`sheet_qc.py` / palette check), `generate2dmedia` (`forge_doctor` route check), `audio-design`, `camera-systems`
6. **Dependencies:** `ph.combat.1` (`CombatCore` events), `ph.combat.2` (Enemy/Boss attack events), Track B Batch 1 Art Previews
7. **Technical Risks:** (a) เผลอติด `HERO2` dummy หรือฟอนต์ `PatchPixel`, (b) `Seg-Beam` มุมเฉียงดูหยักไม่สวย (`t03`), (c) แฟลชซ้อนเกิน `3/s` → **ลดความเสี่ยง** ด้วย `validate-fx-safety.ts` static frame luminance scan + Art Gate + `FlashGovernor` global unit test
8. **Art Requirements (Batch 1 + Route/Budget):**
   - **Route Verified (`forge_doctor`):** **`no-route`** สำหรับ Paid API & Local CLI → ใช้ **`$0` `pixelfx v0.3.1` + `astra-pixel-art` + `codeart2d` fallback**; หากเจ้าของอนุมัติ Paid API ในอนาคต: Batch 1 concepts (`~6–8` images) ใช้ `gpt-image-2.5-sunburst` (`$0.0132` med) ≈ `$0.08–$0.11` หรือ `gemini-3.1-flash-image` (`$0.067` 1K) ≈ `$0.40–$0.54` (`prices.json` 2026-10-06)
   - **Deliverables Batch 1:** `fx-core-ui` (`~480 KB` PNG / `4 MiB` VRAM), `fx-combat-common` (`~780 KB` PNG / `8 MiB` VRAM), `fx-crypt-pack` (`~720 KB` PNG / `8 MiB` VRAM) ครบทุก `fx.*` ของผู้เล่น, Common/X-Ray, `scatter_crypt`
9. **Tests Required:** Vitest (`FlashGovernor` ป้องกัน >3 flashes/1000ms, `dedupeMs`, Pool Eviction priority, `Reduced Motion`); Playwright Visual Snapshots (`5` Viewports, เช็ก FX ตรงตำแหน่งตัวละครใน `DungeonScene` ไม่ไปโผล่ `UIScene`, ไม่บัง Modal/Telegraph, `10×` transition `ΔListeners === 0`)
10. **Acceptance Criteria (วัดได้):**
    - `getFxStats().flashesRejected > 0` เมื่อยิงซ้ำเกิน 3 ครั้งใน 1 วินาที (ไม่เกิด strobe เกิน WCAG 2.3.1)
    - `0` Non-palette px, `0` fractional scales, `0` rotated pixel sprites, `0` dummy/PatchPixel files
    - Mobile (`844×390`) คุม Pool Cap `<= 8` active sprites & `<= 4` telegraphs, Desktop `<= 16` / `<= 8`
11. **Definition of Done:** `npm run check` + `fxSafetyAndVisual.spec.ts` เขียวครบ 5 Viewports + ผ่าน **`radtech-pixel-art-direction` 4-Gate Review**

---

### `ph.combat.4` — Phase 4: Dungeon Vertical Slice — ★ MVP (`dungeon.scatter_crypt`)
- **Complexity:** **`L`** *(เหตุผล: รวมทุกอย่างเข้าเป็นประสบการณ์เล่นจบจริง 4 ห้องของ `Scatter Phantom Crypt`, แมพ `68×22` + Shutter Puzzle + Mini-Boss + Boss 3-Phase + Combat UI ใหม่ + Loot/Chest/Pity + `Save v9` Migration + E2E)*
- **Save Impact:** **อัปเกรด `SAVE_SCHEMA = 8 -> 9`** (`NEXT_COMBAT_ARCHITECTURE.md` §7.2): เพิ่ม `hotbarLoadout`, `dungeonRecords` (migrate `clearedDungeons` + `pityCounter` + `questProgress['dg:*']`), `codexMonsters`, `equipmentUpgrades`; ใช้ Atomic `.bak` Backup-Before-Write + Fixture Migration Tests (`v5..v9`)
- **Feature Flag:** **`combatV2Core` (`true` สำหรับ `scatter_crypt`), `lootAndSetsV2` (`true` สำหรับ Crypt MVP)**
- **Owner / JEV Gate:** **MVP Playable Review Gate!** เจ้าของ/ผู้ทดสอบเล่น `dungeon.scatter_crypt` ครบ Demo Script (4 Stages → Boss → Chest → Debrief → Reload) และตรวจรับ `cr.combat.04` Sign-off
- **Phase Exit Gate:** ผ่าน MVP KPIs (`P0=0`, Input Parity `100%`, `>= 60 FPS` Desktop Stress, All Boss Phases Reachable, Loot & Pity Persist Reload, Normal First Clear `12–20m` `[HYPOTHESIS]`)

1. **Objective:** ส่งมอบ Vertical Slice ที่เล่นสนุกและสอนรังสีเทคนิคได้ครบวงจรใน `dungeon.scatter_crypt` เพื่อยืนยันคุณค่าเกมเพลย์ก่อนขยายไปอีก 4 ดันเจี้ยนและ Co-op ออนไลน์
2. **Scope (In / Out):**
   - *In:* แมพใหม่ `src/data/maps/dungeon_scatter_crypt.json` (`68×22` tiles, `16×16` extruded `tileset_crypt_xray`, min corridor `3 tiles`); 4 Stages เต็ม (`Darkroom Entry` → `Collimation Shutter A/B Puzzle + 90° Bat` → `boss.fog_wraith` 2-Phase + `Grid Cutoff` → `boss.lord_scatter` 3-Phase + 2 Bursts + Counter Window + Lead Pillars); `enemy.lead_baffle_golem` & `enemy.collimator_drone` sprites + `(0.5,1)` pivot; Combat UI ใหม่บน `UIScene` (Player Card + ALARA Focus + Buffs, Target/Elite Bar, Boss Bar + Break + Enrage, Party Frames, Dynamic Dungeon Title, Hotbar 12-step Pixel Sweep & Error Reasons, Non-DPS Debrief + `"ในความจริง"`); `loot.dungeon.scatter_crypt` + `loot.mob.*` (On-Kill Banked Drops + Interactive Boss Chest + Pity `N=6` + `item.mat.noise_crystal/artifact_fragment/compton_prism/collimator_aperture` + `rarity` 5 ระดับ + `set.alara_sentinel` + `shop.duty_quartermaster`); `Save v9` + Mid-Stage Checkpoints + Emergency Retreat
   - *Out:* Dungeons #2–#5 (คง flag/legacy fallback ชั่วคราว), Online Colyseus WebSocket (`OfflineSandbox` + 3 AI Fellows ใช้จริง 100%), Weekly Challenge
3. **Existing Files:** `src/scenes/{DungeonScene,UIScene,HospitalWorldScene}.ts`, `src/systems/{DungeonSystem,HotbarSystem,EquipmentSystem,CollectionSystem,FellowSystem}.ts`, `src/ui/modals/{DungeonOverlayView,CatalogModalsView,FellowPartyModalView}.ts`, `src/core/SaveManager.ts`, `src/data/{dungeons,items,maps/dungeon_scatter_crypt}.json`, `public/assets/{dungeon-crypt,ui-atlas}.{png,json}`
4. **Proposed New Files:** `src/systems/combat/{DungeonInstanceEngine,LootSystem}.ts`, `src/data/{lootTables,equipmentSets,codex}.json`, `public/assets/{tileset-crypt-xray,crypt-mobs-v2}.{png,json}`, `tests/fixtures/save-v{5,6,7,8}.json`, `tests/unit/{saveMigrationV9,lootAndPity,dungeonScoreRubric}.test.ts`, `tests/e2e/mvpScatterCrypt.spec.ts`
5. **Skills Required:** `level-design`, `phaser-2d-game`, `game-ui-frontend`, `game-ui-ux`, `rpg`, `save-systems`, `radtech-pixel-art-direction`, `playwright`, `game-playtest`
6. **Dependencies:** `ph.combat.1`, `ph.combat.2`, `ph.combat.3` (Batch 1), Track C (`cr.combat.04` SME sign-off)
7. **Technical Risks:** `Save v8 -> v9` Migration ทำของเดิมหาย, Debrief ยังหลุดคำว่า Crypt/Achievement ผิด, Touch `844×390` HUD บนซ้ายเบียดจอ → **ลดความเสี่ยง** ด้วย Save Fixture Test Suite + 5-Viewport Visual QA Screenshots
8. **Art Requirements:** Batch 1 Complete — `tileset_crypt_xray` (Bucky Stand, Collimator Shutter, Safe-Light, Lead Cover Pillar), `enemy-lead-baffle-golem` (`32×32`), `enemy-collimator-drone` (`32×32`), อัปเดต `dungeon-crypt` pivot `(0.5,1)` (`$0` `astra-pixel-art` + `codeart2d` + `radtech-pixel-art-direction` gate; หากใช้ Paid API concept `~4` refs ≈ `$0.05–$0.27`)
9. **Tests Required:** Vitest (`v5..v9` migration, `N=6` pity guarantee, Duplicate -> Token conversion, S–F score rubric, Stage Checkpoint quit anti-exploit); Playwright E2E Full MVP Flow (`zone_garden` -> Stages 1–4 -> Chest -> Debrief -> Reload) ข้าม 5 Viewports + Touch `844×390` + 300s Soak + 10x Restart
10. **Acceptance Criteria (วัดได้):** ครบ KPIs ของ MVP ใน §3.3 ด้านล่าง (`P0=0`, `100%` Input Parity, `>=60 FPS` Desktop, `>=50 FPS` Mobile, `0` Heap/Listener leak, ผ่าน 4-Gate Art Review, Playtest First Clear `12–20m`)
11. **Definition of Done:** MVP Playable Review Approved + ลบ Legacy Code Path ที่ซ้ำซ้อนเฉพาะ Crypt หลังผ่าน Parity Gate

---

### `ph.combat.5` — Phase 5: Dungeon Expansion (`Dungeons 2–5`, Difficulties, Sets & `cr.combat` Sign-off)
- **Complexity:** **`XL`** *(เหตุผล: สร้างแผนที่ใหม่ 4 ชุด + Extruded Tilesets 4 ชุด + มอนสเตอร์/มินิบอสใหม่ ~14 ชนิด + Boss 3-Phase ที่มีกลไกซับซ้อนระดับ XL เช่น Rotating 6MV Gantry + OAR Friendly-Fire Guard ใน Bunker และ 180° Coincidence + Spill Grid ใน Isotope Vault + Batch 2/3 FX + 4-Tier Difficulty + 5 Sets + `+0..+5` Upgrades)*
- **Save Impact:** เพิ่ม `equipmentUpgrades`, `unlockedDifficulties` ใน `SAVE_SCHEMA = 9` (รองรับย้อนกลับ 100%, ตรวจ Alias Map `items.json`)
- **Feature Flag:** **`dungeonUniquenessV2`** (เปิดทีละดันเจี้ยนหรือทีละคู่วอร์ด: `CT/MRI` → `RT/PET`)
- **Owner / JEV Gate:** **HARD GATE — ต้องได้รับ SME Sign-off ครบ `cr.combat.01–03` และ `cr.combat.05–09`** ก่อนเปิด `Helix / Tesla / Bunker / Isotope`; เจ้าของยืนยัน **Owner Decision #3 (แยกแท็บ `nuc` + `minLevel`)**
- **Phase Exit Gate:** `validate:maps` ผ่านครบ 5 ดันเจี้ยนไม่ซ้ำแมป (`5` distinct tilesets & grammars) + E2E Playtest ครบทั้ง 5 ดันเจี้ยนบน `5` Viewports (`VRAM <= 20 MiB`, `Total Assets < 20 MiB`)

1. **Objective:** ขยายระบบ Combat & Dungeon คุณภาพระดับ MVP ไปยังดันเจี้ยนแผนกเฉพาะทางทั้ง 4 แห่งที่เหลือ (`Helix Vortex`, `Tesla Quench`, `Bunker Isocenter`, `Isotope Vault`) ให้มีความต่างทั้งภาพ เลย์เอาต์ มอนสเตอร์ กลไกวิชาชีพ และ Progression ระยะยาว
2. **Scope (In / Out):**
   - *In:* 4 แผนที่ & Tilesets ใหม่ (`dungeon_helix_vortex 64×24`, `dungeon_tesla_quench 60×26`, `dungeon_bunker_isocenter 72×22`, `dungeon_isotope_vault 68×24`); มอนสเตอร์ & มินิบอสเฉพาะทางครบ 5 แผนก (`streak_slime`, `bolus_mimic`, `fan_beam_bat`, `extravasation_ooze`, `boss.osmolar_slime`, `ferro_imp`, `zipper_bat`, `shrapnel_mimic`, `boss.cryo_wisp`, `offset_slime`, `mlc_baffle_tank`, `penumbra_bat`, `misaligned_laser`, `boss.laser_golem`, `spill_slime`, `vial_imp`, `gamma_bat`, `muscle_thief_fdg`, `boss.glucose_shade`); กลไกเฉพาะทาง 4 ดันเจี้ยน (CT eGFR/Pitch/DLP, MRI 9-Gauss Pull/RF Doors/SAR/Quench, RT ±2mm Laser/OAR Protection/6MV Arc, PET Warm Pads/Spill Cleanse/Half-Life Clock 180° 511-keV); ระบบความยาก `4` ระดับ (`Normal/Advanced/Expert/Master` พร้อม Hard Floor `750ms`); `set.*` อีก 4 ชุด (`helical_protocol`, `quench_warden`, `isocenter_vanguard`, `tracer_alchemist`) + Calibration `+0..+5` (0% Break) + Clamp `<= 30%` gear power; อัปเดตชื่อ/Tooltip `cr.combat.01,03,07,08`; แยกแท็บ `nuc` (ถ้าเจ้าของอนุมัติ); Lazy **Batch 2 (`fx-ct-pack`, `fx-mri-pack`) & Batch 3 (`fx-rt-pack`, `fx-nuc-pack`)**
   - *Out:* Online Colyseus Co-op Rooms (ยังคงใช้ Solo + AI Fellows), Weekly Challenge Leaderboard
3. **Existing Files:** `src/data/{dungeons,skills,items,recipes,zones}.json`, `src/systems/{EquipmentSystem,SkillTreeSystem,DungeonSystem}.ts`, `src/scenes/DungeonScene.ts`, `src/ui/modals/{CatalogModalsView,DungeonOverlayView}.ts`
4. **Proposed New Files:** `src/data/maps/dungeon_{helix_vortex,tesla_quench,bunker_isocenter,isotope_vault}.json`, `public/assets/{tileset-helix-ct,tileset-mri-zone,tileset-bunker-rt,tileset-vault-nucmed,mobs-ct-mri,mobs-rt-nuc,fx-ct-pack,fx-mri-pack,fx-rt-pack,fx-nuc-pack}.{png,json}`, `tests/e2e/allFiveDungeons.spec.ts`
5. **Skills Required:** `level-design`, `game-ai`, `pixelfx`, `radtech-pixel-art-direction`, `astra-pixel-art`, `generate2dmap` (`map_nav.py` validation), `rpg`, `audio-design`, `playwright`
6. **Dependencies:** `ph.combat.4` (MVP), Track B (Batch 2 & 3), Track C (`cr.combat.01–09` SME Sign-off)
7. **Technical Risks:** ขนาด `public/assets/` เกิน 20 MiB (`assets.manifest.json`), OAR friendly-fire ใน Bunker ทำให้ผู้เล่นสับสน/แพ้ง่าย, RT/PET terminology drift → **ลดความเสี่ยง** ด้วย Lazy-Load & Evict per dungeon (`<= 20 MiB` VRAM), OAR tutorial prompt, และ SME Gate ก่อน Merge
8. **Art Requirements (Batch 2 & 3 + Route/Budget):**
   - **Route (`$0` default):** `pixelfx` + `astra-pixel-art` + `codeart2d` (`<= 2048×1024` per dungeon pack: `fx-ct-pack` + `fx-mri-pack` ~`680 KB` each, `fx-rt-pack` + `fx-nuc-pack` ~`680 KB` each) + 4 `16×16` extruded tilesets + ~14 sprites (`32×32` / `48×48`); Paid API option (หากเจ้าของเปิด Key): ~`20` concepts/tile refs (`$0.0132` med GPT Image 2.5 ≈ `$0.26` หรือ `$0.067` Gemini Flash 1K ≈ `$1.34`)
9. **Tests Required:** `validate:maps` (5 ดันเจี้ยน 0 unreachable tiles, min width `>= 3`), `validate:combat-data` (all `fx.*` / `cr.combat` updates / `>=750ms` floor), Vitest Set Bonus & 30% Gear Cap & Upgrade 0%-Break tests, Playwright E2E ครบ 5 ดันเจี้ยน + Lazy Texture Eviction Memory Check (`10` dungeon switches `<= 35 MB` heap)
10. **Acceptance Criteria (วัดได้):** ทุกดันเจี้ยนมี Screenshot เฉพาะที่ต่างกัน 100%, `fxPreloadGroup` โหลด `< 400ms` และ Evict เมื่อออก, Difficulty `Master` ยังมี Telegraph `>= 750ms`, และ SME ลงนาม `cr.combat.01–09` ครบ
11. **Definition of Done:** `npm run check` + `allFiveDungeons.spec.ts` Pass + 4-Gate Art Review ครบ Batch 2–3 + SME Sign-off ครบ

---

### `ph.combat.6` — Phase 6: Party & Online Authoritative Co-op (`Colyseus + Supabase`)
- **Complexity:** **`XL`** *(เหตุผล: ทำให้ `server/` Compile & รันได้จริง, ยก `CombatCore` ขึ้น Server `20Hz`, เลิกเชื่อ client `hitsTaken`, ทำ Client Prediction + Reconciliation + `InterpolationBuffer` + Rewind Dodge Grace `<=150ms`, Idempotent `dungeon_ledger`, 45s Reconnect AI Proxy, และแก้ไข UI PDPA)*
- **Save Impact:** เชื่อม Cloud Snapshot sync กับ `Supabase` (`profiles_v8` + ขยายเป็น `v9`/`v10` fields, idempotent `runId`) โดยยังคงเล่น Offline บน `localStorage` ได้ 100% เมื่อไม่มี WS URL
- **Feature Flag:** **`coopOnlineTransport`** (Fallback กลับ `OfflineSandboxTransport` อัตโนมัติบน GitHub Pages หากไม่ตั้ง `VITE_MULTIPLAYER_WS_URL`)
- **Owner / JEV Gate:** **Owner Decision #6:** อนุมัติงบ/Secrets (`Colyseus SG` + `Supabase SG ap-southeast-1`) และ `cr.law.03` (PDPA Minor Consent Legal Check)
- **Phase Exit Gate:** 2–4 Multi-Client Boss E2E Test + Network Latency (`150ms`)/Disconnect/`45s` Reconnect Test + Anti-Cheat Tamper Reject Test + `server/` CI เขียว 100%

1. **Objective:** เชื่อมต่อระบบ Party 2–4 คน และการต่อสู้ออนไลน์แบบ Server-Authoritative ที่เสถียร ยุติธรรมภายใต้ Latency จริง และปลอดภัยตาม PDPA สำหรับผู้เรียนทุกวัย
2. **Scope (In / Out):**
   - *In:* ติดตั้งและเปิด CI `npm ci` + `tsc --noEmit` + lint + Vitest สำหรับ `server/`; แชร์ `CombatCore` เข้า `DungeonInstanceRoom.ts` ที่ Fixed Tick `20 Hz` (`setSimulationInterval` ของ `colyseus ^0.15.0`); **ลบช่องโหว่เดิม (เลิก hardcode Crypt `180/450` และเลิกเชื่อ `hitsTaken` จาก Client!)**; Client `ColyseusTransport` + `InterpolationBuffer` (`100ms` delay) + Local Prediction & Reconciliation (`>32px` snap); Bounded Dodge I-Frame Grace (`min(rtt/2, 150ms)` `[HYPOTHESIS]`); `45s` Reconnect Seat Reservation (`allowReconnection(client, 45)` + AI Proxy fallback); Party Leader, Invite/Code, Check `minLevel` & `unlockedDifficulty` ทุกคนในทีม, `15s` Ready Check, Party Teleport, Dynamic Player + Mechanic Scaling (`2–4P`), 4-Axis Non-DPS Party Summary, Personal Loot + Idempotent `dungeon_ledger` (`ON CONFLICT (run_id) DO NOTHING`); แก้ไข **`BUG-C09` PDPA Tab Overlay Overlap (`FellowPartyModalView:461-484`)** & Clear status banner; Emotes/Quick-Chat + Mute/Block/Report + Co-op Visual FX (Batch 3 polish)
   - *Out:* PvP Mode (ห้ามทำตาม §5), Open Public World Chat (ยังคง Quick-Chat/Emote + Filtered Party Chat)
3. **Existing Files:** `server/src/{index,rooms/HospitalChannelRoom,rooms/DungeonInstanceRoom,shared/ServerValidator}.ts`, `server/supabase/migrations/001_init_radtech_v8.sql`, `src/systems/{MultiplayerClient,InterpolationBuffer,PdpaSafetySystem,FellowSystem}.ts`, `src/ui/modals/{FellowPartyModalView,DungeonOverlayView}.ts`, `eslint.config.js`
4. **Proposed New Files:** `src/systems/net/ColyseusTransport.ts`, `server/src/services/SupabaseLedgerService.ts`, `server/tests/{dungeonInstanceRoom,antiCheatLedger,reconnectProxy}.test.ts`, `tests/e2e/coopPartyFlow.spec.ts`
5. **Skills Required:** `phaser-engineer`, `performance-optimization`, `save-systems`, `game-ui-ux`, `playwright`
6. **Dependencies:** `ph.combat.4` & `ph.combat.5`, Track D (`Server CI` + `SG Staging Secrets`)
7. **Technical Risks:** Desync ระหว่าง Client Prediction กับ Server, Latency ไทย→SG ทำให้โดนตีทั้งที่ Dash พ้น, Connection หลุดกลาง Boss → **ลดความเสี่ยง** ด้วย Shared Pure-TS `CombatCore` (`Mulberry32` seed), Dodge Rewind Grace `<=150ms`, `45s` AI Proxy, และการส่งเฉพาะ `ActorIntent`
8. **Art Requirements (Batch 3 Co-op Polish):** Emote bubbles, Ready Check Banner, Ally Assist/Revive FX & Co-op Ping markers (`<= 128 KB` เข้า `fx-core-ui` / `ui-atlas`, `$0` `astra-pixel-art`/`pixelfx`, ผ่าน 4-Gate Review)
9. **Tests Required:** `@colyseus/testing` Room Simulation, Server `tsc` + Unit Tests (Rate Limit `25 msg/s`, Speed Clamp, Client tamper rejection, Idempotent `dungeon_ledger` duplicate runId block), Latency Injection (`150ms` + jitter) & 45s Reconnect Test, Playwright Multi-tab Party Co-op E2E & PDPA UI `5` Viewports
10. **Acceptance Criteria (วัดได้):** `server/` `tsc` 0 errors, Client ส่ง `hitsTaken=0` ปลอมถูก Server เพิกเฉย 100%, Drop ของผู้เล่น A และ B แยกอิสระ (Personal Loot), หลุดเน็ตแล้วต่อใหม่ใน `<=45s` กลับเข้าห้องเดิมได้โดยทีมไม่ Wipe, PDPA Tab บน `1280×720` และ `844×390` `0` overlap
11. **Definition of Done:** Multi-client 4P Co-op Boss & Reconnect Tests เขียว + Latency RTT ไทย→SG อยู่ในเกณฑ์ + `npm run check` (`client + server`) ผ่าน 100%

---

### `ph.combat.7` — Phase 7: MMORPG Polish, Weekly Challenge, Codex & Endgame Tuning
- **Complexity:** **`L`** *(เหตุผล: รวมระบบ Endgame ครบวงจร — Weekly Mutator ไร้ FOMO, Monster Codex 19 ตัวเต็มรูปแบบ, Online Leaderboard คำนวณซ้ำฝั่ง Server, Monte Carlo `50,000`-Run Economy Tuning, Balance Bot `10,000`-Run ต่อ Kit, และ 300s Stress Soak เต็มรูปแบบก่อน Merge ลง `main`)*
- **Save Impact:** **อัปเกรด `SAVE_SCHEMA = 9 -> 10`** (เพิ่ม `weeklyChallenge` merit bank & claimed milestones + `lastAuthoritativeRunId`); ตรวจ Chain Fixture `v5 -> v6 -> v7 -> v8 -> v9 -> v10`
- **Feature Flag:** **`weeklyChallenge`** (`true`), ปิด Code Path เก่าที่ผ่าน Parity Gate แล้วอย่างปลอดภัย
- **Owner / JEV Gate:** เจ้าของอนุมัติ Final Balance Report & Release Readiness Sign-off ก่อน Merge `main` & Deploy `gh-pages`
- **Phase Exit Gate:** Full QA Matrix ผ่าน 100% (`5` Viewports, `300s` Stress Soak `25 mobs + 40 FX + 4P`, `50k` Economy + `10k` Combat Bot Pass, `0` P0/P1 Bugs)

1. **Objective:** ขัดเกลาประสบการณ์ MMORPG ระยะยาว ปรับสมดุลคณิตศาสตร์ทั้ง Combat และ Economy ด้วย Simulation ขนาดใหญ่ และปิดรอบ QA เต็มรูปแบบเพื่อความพร้อม Release
2. **Scope (In / Out):**
   - *In:* Weekly Challenge (`challenge.weekly_alara_mutator` — Rotating Mutators + Carry-over Merit Bank, **0% Daily FOMO**); ขยาย Monster Codex เป็น `19` Entries เต็มรูปแบบ (ทุก `enemy.*` + `miniboss.*` + `boss.*` พร้อม Silhouette, % Drop, Pity, Kills, `"ในความจริง"`); Local & Server-Verified Online Leaderboard; `tools/sim-loot-economy.ts` (`50,000` runs) & `tests/sim/combatBalance.test.ts` (`10,000` runs/kit × 4 diffs เพื่อยืนยัน DPS/TTK/30% Cap); ตรวจ Full 5-Viewport Soak (`300s` Stress + `10×` Restart Leak Check) และ WCAG 2.3.1 Final Audit
   - *Out:* PvP Mode, Paid Monetization, Content Expansion หลัง 5 ดันเจี้ยน (Patch 2.x)
3. **Existing Files:** `src/systems/{CollectionSystem,DungeonSystem,AchievementSystem}.ts`, `src/ui/modals/{CatalogModalsView,DungeonOverlayView}.ts`, `src/core/SaveManager.ts`, `server/src/rooms/DungeonInstanceRoom.ts`
4. **Proposed New Files:** `src/data/weeklyMutators.json`, `tools/sim-loot-economy.ts`, `tests/sim/combatBalance.test.ts`, `tests/unit/saveMigrationV10.test.ts`, `tests/e2e/endgameStressSoak.spec.ts`
5. **Skills Required:** `rpg`, `performance-optimization`, `save-systems`, `game-docs`, `playwright`, `game-playtest`, `chrome-devtools`
6. **Dependencies:** `ph.combat.5`, `ph.combat.6`
7. **Technical Risks:** Economy เฟ้อเมื่อเปิด Weekly + Expert/Master, Kit ใด Kit หนึ่ง DPS ห่างเกิน `±12%` หรือ Heap โตใน `25 mobs + 40 FX` → **ลดความเสี่ยง** ด้วย Monte Carlo & Headless Bot Simulation Tuning ก่อน Release
8. **Art Requirements:** Codex Silhouettes & Weekly Trophy/Title Badges (`<= 64 KB` เข้า `ui-atlas`, `$0` `astra-pixel-art`, ผ่าน 4-Gate Review)
9. **Tests Required:** `50,000`-Run Monte Carlo (Set completion `12–18` runs / P99 bounded), `10,000`-Run Headless Balance Bot (Normal Clear `>=96%`, Kit DPS variance `<= ±12%`, 0 Stun-lock, 0 `>9,999` dmg, Equip-Unequip invariance 100%), `Save v5..v10` Fixture Test, `300s` Stress Soak (`>= 58 FPS` Desktop / `>= 50 FPS` Mobile, `ΔListeners === 0`, `0` Heap leak, `0` Console/Page/404 errors across `5` Viewports)
10. **Acceptance Criteria (วัดได้):** ทุก Metric ใน Stress Scenario & Economy Simulation อยู่ในเกณฑ์เป้าหมาย; Monster Codex ครบ `19/19`; Weekly Mutator เปลี่ยนสัปดาห์ไม่ลบแต้มสะสม
11. **Definition of Done:** `npm run check`, `npm run e2e`, Simulation Reports, และ Final Release QA Matrix เขียว 100%

---

## 3. §21 MVP Selection & Specification (`Scatter Phantom Crypt`)

### 3.1 ตารางให้คะแนนเปรียบเทียบทั้ง 5 ดันเจี้ยน (`§21` Scoring Matrix — ยืนยัน `H8`)

*(คะแนน `1–5` ต่อแกน; รวมเต็ม `30` คะแนน — โดย "ความเสี่ยงต่ำ" ให้คะแนนสูงกว่า)*

| Dungeon ID (`dungeons.json`) | `minLevel` | 1. ความครบของแมพ & Asset เดิม | 2. เข้าถึงได้ก่อนเลือกสาย (`<Lv.25`) | 3. ความชัดของแนวคิดวิชาชีพ | 4. เชื่อมเนื้อหา X-Ray เดิม (`XRayRoom`) | 5. ความเสี่ยงต่ำ (Tech & Clinical `cr.*`) | 6. ความคุ้มค่าพิสูจน์ Loop (`ROI`) | **คะแนนรวม (`/30`)** | อันดับ |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **`dungeon.scatter_crypt`** *(Scatter Phantom Crypt)* | **`12`** | **4** *(มี `dungeon-crypt.png` + `zone_garden` rift)* | **5** *(เข้าได้ก่อน Lv.25)* | **5** *(Collimation, 90° Scatter, Mottle, 15% kVp)* | **5** *(ต่อตรงจาก Chest PA & ALARA)* | **4** *(เฉพาะ `cr.combat.04`)* | **5** *(สอนฐาน Action Combat ครบที่สุด)* | **`28 / 30`** | **#1 ★ MVP** |
| **`dungeon.helix_vortex`** *(CT)* | `25` | 1 *(ใช้แมพ Crypt 100%)* | 2 *(ล็อกประตู Lv.25)* | 4 *(Pitch, eGFR, DRL)* | 3 *(ต้องปูความรู้ CT ใหม่)* | 2 *(ติด `cr.combat.01/.06` + `cr.ct.01-.02`)* | 3 *(ผู้ทดสอบใหม่ต้องฟาร์มถึง Lv.25)* | `15 / 30` | #2 |
| **`dungeon.tesla_quench`** *(MRI)* | `35` | 1 *(ใช้แมพ Crypt 100%)* | 1 *(ล็อก Lv.35)* | 5 *(Zone I–IV, 9-Gauss, Quench)* | 2 *(ต่างจาก X-Ray โดยสิ้นเชิง)* | 2 *(ติด `cr.combat.03/.09` + Pull Physics)* | 3 *(Mechanic หนักเกินสำหรับ Slice แรก)* | `14 / 30` | #3 |
| **`dungeon.bunker_isocenter`** *(RT)* | `55` | 1 *(ใช้แมพ Crypt 100%)* | 1 *(ล็อก Lv.55)* | 4 *(TG-142 Laser, IMRT, OAR)* | 1 *(เฉพาะทาง RT สูง)* | 1 *(Complexity `XL` + `cr.combat.07` High Risk)* | 2 *(ผู้เล่นทั่วไปเข้าถึงช้า)* | `10 / 30` | #4 |
| **`dungeon.isotope_vault`** *(PET/NM)* | `62` | 1 *(ใช้แมพ Crypt 100%)* | 1 *(ล็อก Lv.62)* | 4 *(511 keV, Half-Life, Brown Fat)* | 1 *(เฉพาะทาง NucMed)* | 1 *(Complexity `XL` + `cr.combat.02/.05/.08`)* | 2 *(Endgame สุดท้าย)* | `10 / 30` | #5 |

> **ผลการพิสูจน์ `H8`:** **ยืนยัน 100%!** `dungeon.scatter_crypt` ทำคะแนน **`28 / 30`** ทิ้งห่างอันดับ 2 (`15 / 30`) ในทุกมิติ โดยเฉพาะเนื่องจากไม่มีดันเจี้ยนไหนที่ "Asset ครบกว่า" (เพราะ 2–5 ก๊อปปี้แมพและไทล์ของ Crypt ทั้งหมด) และ `scatter_crypt` เป็นเพียงแห่งเดียวที่เข้าถึงได้ก่อนจุดเปลี่ยนสาย Lv.25

### 3.2 MVP Scope In / Scope Out (จบ `ph.combat.4`)
- **Scope In (เล่นจบครบ Loop ใน MVP):**
  1. **Map & Art (`Batch 1`):** `dungeon_scatter_crypt.json` (`68×22` tiles, `tileset_crypt_xray`), `enemy-lead-baffle-golem`, `enemy-collimator-drone`, อัปเดต pivot `(0.5,1)`, และ Baked PixelFX `fx-core-ui`, `fx-combat-common`, `fx-crypt-pack` (`Seg-Beam` + `GFX-Pool` Telegraphs + Global `FlashGovernor`)
  2. **4 Distinct Stages:** S1 Darkroom Warm-up → S2 Collimation Shutter A/B Puzzle + 90° Cone → S3 `boss.fog_wraith` (2-Phase Mini-Boss + Grid Cutoff) → S4 `boss.lord_scatter` (3-Phase Final Boss + 2 Bursts + Counter Window + Lead Cover Pillars)
  3. **6 Enemy/Boss Kinds + Real AI:** `mottle_slime`, `artifact_mimic`, `scatter_bat`, `lead_baffle_golem`, `collimator_drone`, `boss.fog_wraith`, `boss.lord_scatter` (HFSM + Attack Tokens + A*)
  4. **Combat Controls & Kits:** Hybrid Targeting, Basic 3-Hit Chain, Evasive Dash (`2` charges, `250ms` i-frames), Unified 6-Slot Hotbar (`Keyboard/Mouse/Touch >=44 CSS px`), `Common` + `X-Ray` Kits (`EffectSpec`), ALARA Focus & Earned Ult Gauge, 3 AI Fellows (`IActorController`)
  5. **Loot, Save & Debrief:** On-Kill Drops, Interactive Boss Chest, Pity `N=6`, `dutyTokens` Quartermaster, `set.alara_sentinel`, S–F Score, `"ในความจริง"` Debrief รายมอนสเตอร์, `Save v9` (แก้ `SaveManager.ts:537` แล้ว!)
- **Scope Out (เลื่อนไป `ph.combat.5`–`ph.combat.7`):** Dungeons 2–5 (`helix_vortex`, `tesla_quench`, `bunker_isocenter`, `isotope_vault`), Batch 2 & 3 FX, Live Colyseus 4P WebSocket, Weekly Mutators, Online Leaderboard

### 3.3 MVP Demo Script ทีละขั้น (`12` ขั้นตอนทดสอบจริง)
1. **Boot & Gate Check:** เปิดเกม Local (`1280×720`) ด้วยโปรไฟล์ Lv.1 → กด `KeyP` เปิด Party Board → ยืนยันปุ่มเข้า `scatter_crypt` ล็อกไว้ที่ `minLevel: 12` (แก้ `BUG-C05`); สลับเป็นโปรไฟล์ทดสอบ `Lv.12`
2. **Hotbar & Loadout:** กด `K` ปลดล็อกสกิล `pc-calm-breath`, `common-swift-scrubs`, `pos-scapula-cue`, `pos-rotation-snap`, `rp-alara-bonus` ใส่ Hotbar 1–5
3. **Enter Crypt (`zone_garden`):** เดินไป `garden-rift-gate` (`288,304`) กด `E` เข้า `dungeon.scatter_crypt` พร้อม AI Fellows (`สมพงษ์, มะลิ, ดร.เก่ง`) → ยืนยัน Lazy Pack โหลด `< 400ms`
4. **Input Parity Check (Stage 1):** ใช้ `WASD` + กด Hotbar ช่อง `1` ด้วย Keyboard `Digit1` → คลิกเมาส์ช่อง `2` (`Triage Dash` พุ่ง 110px 0 DMG!) → แตะ Touch ช่อง `3` บน `844×390` (`Scapula Strike` 125 DMG!) → ยืนยันผลและ FX เกิดบนตัวผู้เล่นใน World (`0` FX หลุดไปมุมจอ)
5. **Targeting & Basic 3-Hit (Stage 1):** กด `Tab`/`Q` Lock เป้า `Artifact Mimic` → กด `Space` 3 ครั้งออก Basic Chain + กด `Shift` Dash หลบ `Line Telegraph` (`ALARA DODGE! +12 Ult`) → เก็บ On-Kill `Noise Crystal` & ผ่าน Checkpoint S1
6. **Collimation Shutter Puzzle (Stage 2):** หลบกรวย `90° Compton Cone` ของ `Scatter Bat` → เหยียบ/ยิง Switch A & B บีบใบมีด Collimator ปิดม่าน `Primary Fog` → AI Fellow ช่วยตีเปิด Gate S2
7. **Mini-Boss 2 Phases (Stage 3):** สู้ `boss.fog_wraith` → ยืนตรงแนว Bucky Axis ทำลายเกราะ `Grid Cutoff` ที่ `50% HP` → ปราบและเก็บ Stage Cache
8. **Final Boss 3 Phases (Stage 4):** สู้ `boss.lord_scatter` (P1) → ที่ `70% HP` เกิด Barrier + `burst-15pct` → ตอบถูก → `barrier_shatter` + Boss Stun `2.4s` (P2 + เรียก `Lead Baffle Golem`) → หลบหลังเสา Lead Cover
9. **Counter Window & Ultimate (Stage 4 P3):** ที่ `30% HP` ตอบ `burst-positioning` → ระหว่าง P3 กด `Space/Skill` ใน Counter Window สีทอง `1,200ms` → กด Ultimate `xr-grand-radiograph` ปิดฉาก!
10. **Interactive Chest & Debrief:** เดินไปกด `E` / คลิกเปิดหีบบอส (`fx.dungeon.loot.chest_open`) → ดูหน้า `DungeonOverlayView` แสดงชื่อ **`Scatter Phantom Crypt`** (ไม่ hardcode ผิดด่าน!), เกรด S–F, Pity `1/6`, และส่วน **"ในความจริง"** สรุปบทเรียนของ `Mottle Slime`, `Scatter Bat`, `Fog Wraith`, `Lord Scatter`
11. **Save & Reload Persistence:** กด `F5` Reload หน้า → กด `"เล่นต่อ"` → ยืนยัน `clearedDungeons['dungeon.scatter_crypt'].clears >= 1`, `pityCounter === 1`, `dutyTokens`, `inventory` (`Noise Crystal`), และ `codexCards` อยู่ครบ `100%`
12. **5-Viewport & Soak Check:** ทวน Flow บน `1920×1080`, `1366×768`, `844×390` (Touch `>= 44 CSS px`), `390×844` (Rotate Prompt) ด้วย `0` Console/Page/404 Errors

### 3.4 Measurable MVP KPIs (`[HYPOTHESIS]` + วิธี Validate)
| KPI Metric | Target Value (`[HYPOTHESIS]`) | Validation Method (`ph.combat.4`) |
|---|---|---|
| **Critical / Blocker Bugs** | **`P0 = 0`**, `P1 = 0` | Playwright E2E Suite + Bug Triage Gate |
| **Input Parity** | **`100%`** (Keyboard = Mouse = Touch `>=44 CSS px`) | `hotbarParity.spec.ts` assertion on identical `CombatEvent[]`, Shield/DMG delta, CD |
| **Desktop Stress FPS** | **`>= 60 FPS`** target (Avg `>= 58 FPS`, Min `>= 45 FPS`) | 300s Stress Soak (`25` mobs / `40` FX scenario) |
| **Mobile Touch FPS (`844×390`)** | **`>= 50 FPS`** Avg / `>= 36 FPS` Min (`Pool Cap 8`) | Playwright Mobile Emulation CPU `4×` slowdown |
| **Boss Phase Reachability** | **`100%`** (Fog Wraith P1–P2 + Lord Scatter P1–P3 + Bursts + Counter) | Automated Boss Phase E2E Hook (`mvpScatterCrypt.spec.ts`) |
| **Save & Loot Persistence** | **`100%`** survive `F5` Reload (`clearedDungeons`, `pity`, `loot`) | `saveClearedDungeons.test.ts` + Reload E2E |
| **Normal First Clear Time** | **`12–20 นาที`** (`3–5 นาที / Stage`) | 10-Tester Human/Playtest Timing + `10,000`-Run Headless Bot |
| **Leak & Stability** | **`ΔListeners === 0`**, Heap Net Growth `~0 MB` (`<=35 MB` ceiling), `0` Errors | `10×` Scene Restart & `10`-Run Soak Telemetry |

### 3.5 MVP ทางเลือกอื่น และเหตุผลที่ไม่เลือก
- **ทางเลือก A (`dungeon.helix_vortex` CT):** ถูกคัดออกเพราะล็อกอยู่ที่ `Lv.25` (ผู้เล่นใหม่เข้าไม่ได้), ต้องสร้าง Tileset/Gantry ใหม่หมด, และติดความเสี่ยงคลินิก `cr.combat.01/.06` + `cr.ct.01/.02` ที่ต้องรอ SME ตรวจก่อน
- **ทางเลือก B (`dungeon.bunker_isocenter` RT หรือ `isotope_vault` PET):** ถูกคัดออกเพราะความซับซ้อนระดับ `XL` (Rotating Arc + OAR Guard + 180° 511-keV), ล็อก `Lv.55–62`, และมีความเสี่ยงสอนผิดสูง (`cr.combat.07/.08`)
- **ทางเลือก C (Greybox Combat Sandbox เท่านั้น ไม่มี Dungeon):** ถูกคัดออกเพราะทดสอบ Pacing 4 Stages, Boss Multi-Phase, Interactive Chest Loot และ Save Persistence ไม่ได้ (Greybox Sandbox ใช้เป็นก้าวกลางใน `ph.combat.1` เท่านั้น)

---

## 4. Risk Register (`risk.combat.01`–`risk.combat.10`, §20)

| `risk.combat.id` | ความเสี่ยง | โอกาส | ผลกระทบ | วิธีลด (Mitigation) | สัญญาณเตือน (Early Warning) |
|---|---|---|---|---|---|
| `risk.combat.01` | แยก `CombatCore` ออกจาก `DungeonScene.ts` แล้วทำให้ Flow เก่าพังหรือเกิด Regression | กลาง | สูง | ใช้ `CombatFeatureFlags` (`combatV2Core`) วิ่งคู่ขนานจนกว่า Parity E2E + Soak ผ่านครบ | `npm run e2e` เดิมล้ม หรือ `getState()` แสดงค่าเพี้ยนจาก Baseline |
| `risk.combat.02` | การแก้ `SaveManager.ts:537` และอัปเกรด `v8 -> v9 -> v10` ทำเซฟผู้เล่นเดิมหาย | กลาง | วิกฤต | กู้ `clearedDungeons` จาก `questProgress['dg:*']`, เขียน Backup `.bak` ก่อนทับ, เทสต์ Fixture `v5..v10` | `saveManager.test.ts` fail หรือผู้เล่นทดสอบพบ `clears: 0` หลัง Reload |
| `risk.combat.03` | ความสับสนทางคลินิก (`Dose-Creep`, `Bragg Peak`, `Tungsten Apron`, `5/9-Gauss`) หลุดสู่ผู้เรียน | สูง *(พบแล้วใน data!)* | วิกฤต | ส่ง `cr.combat.01–09` เข้า SME Track ตั้งแต่วันแรก และล็อก Gate ก่อนเปิด `ph.combat.5` | SME ทักท้วงคำศัพท์ หรือเจอคำว่า `"ยิงรังสีใส่"` / Trefoil ใน UI |
| `risk.combat.04` | Atlas PixelFX เกิน `20 MiB` VRAM หรือ CPU Frame Drop ในโหมด `Phaser.CANVAS` บนมือถือ | กลาง | สูง | Bake `15–20 fps` + Trim, Lazy Load/Evict per dungeon (`<= 2048×1024`), Pool Cap `8` บน Mobile | `heapUsed > 30 MB`, FPS `< 50` บน `844×390`, หรือ `validate:data` เตือนขนาด |
| `risk.combat.05` | Asset PixelFX เผลอติด `HERO2` dummy (`actor:2`), Strobe > 3/s, หรือฟอนต์ `PatchPixel` | สูง *(พบแล้วใน `pixelfx`)* | สูง | ตรวจสอบผ่าน `validate-fx-safety.ts` + ตัด strobe `emp-blast` + `Tween-Bbox` status + 4-Gate Review | `flashGovernor.flashesRejected` พุ่งผิดปกติ หรือตรวจเจอสี/ซิลูเอตนอก Checklist |
| `risk.combat.06` | `DungeonScene` ไม่มี `FxManager` หรือ `Touch 23.8px` หลุดรอดใน UI ใหม่ | ต่ำ *(หลังแก้ R2/R5)* | สูง | บังคับ E2E Assert `buttonBox.width >= 44 && height >= 44` บน `844×390` และตรวจ Screenshot อัตโนมัติ | ผล Playwright วัด boundingBox ต่ำกว่า `44px` |
| `risk.combat.07` | AI มอนสเตอร์/Fellows เดินติดเสาในแมพใหม่ หรือรุมตีพร้อมกันจนหลบไม่ได้ | กลาง | กลาง | บังคับ `validate:maps` min corridor `>= 3 tiles`, Stuck Repath `2,000ms`, และ DOOM Attack Token Pool | `F1` Dev Overlay แสดงมอนสเตอร์ติด state `Chase` นิ่ง `> 2s` |
| `risk.combat.08` | Latency / Packet Loss ใน Co-op (`ph.combat.6`) ทำให้ผู้เล่นหลบพ้นแล้วโดนดาเมจ | กลาง | สูง | Client Prediction + `InterpolationBuffer` + Bounded Dodge Grace `<= 150ms` + `45s` AI Reconnect Proxy | `rttMs > 120ms` และคำร้องเรียนโดนตีทั้งที่ Dash พ้นใน QA Latency Test |
| `risk.combat.09` | โกงรางวัล Co-op ผ่านค่า `hitsTaken` / `runId` ซ้ำใน `DungeonInstanceRoom` | กลาง | สูง | ย้าย Simulation เข้า Server `CombatCore`, เลิกเชื่อผล Client, ล็อก Supabase `ON CONFLICT (run_id) DO NOTHING` | Client ส่ง Payload ผิดสังเกตติด `Rate Limit` หรือค่าสถิติไม่ตรงกับ `CombatCore` |
| `risk.combat.10` | ความคลาดเคลื่อนระหว่าง `PhumshopRT/RTPIXEL_GAME` กับ `masterphum07-web/RTPIXEL_GAME` ทำให้ Deploy ผิดเวอร์ชัน | สูง *(เกิดแล้ว)* | กลาง | ให้เจ้าของตัดสิน Owner Decision #1 และยืนยัน `GITHUB_REPOSITORY=PhumshopRT/RTPIXEL_GAME` ก่อน Deploy ทุกครั้ง | ผู้ใช้เปิด `masterphum07-web.github.io` แล้วเจอ UI เก่า `01efe14` |

---

## 5. สถานะงานรอบนี้ (Session Handoff — §9 & §20)

- **สิ่งที่เสร็จสมบูรณ์ในรอบ Planning (`plan/combat-dungeon` @ `bc4c2b5`):**
  1. **Wave 1 (Audit, Research, Skill Routing & PixelFX):**
     - Audit โค้ดจริง, Remote Repo Identity, 5-Viewport & 300s Soak Baseline, `76` Skills, `5` Dungeons, `BUG-C01..C15`, `R1–R7` → [NEXT_COMBAT_AUDIT.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_AUDIT.md) + `evidence/` + `27` `screenshots/`
     - Skill Discovery (`232+` SKILL.md), Routing Matrix, และ Combat Art Checklist (`51` tokens) → [NEXT_SKILL_ROUTING.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_SKILL_ROUTING.md)
     - วิจัย `29` `src.*` เดิม + `26` `src.combat.*` ใหม่ + `9` `cr.combat.*` → [research-sources.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/next/combat/evidence/research-sources.md)
     - PixelFX `v0.3.1` (`5294518`) `69` `fx.*` Catalog, Acting Sync, `FxManager` Extension & `16` Preview Pack (`4.10 MB`) → [NEXT_PIXELFX_COMBAT_PLAN.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_PIXELFX_COMBAT_PLAN.md)
  2. **Wave 2 (Design, Bestiary, Dungeons, Loot & Architecture):**
     - Action Combat, Hybrid Control, 27 Skill Feel Sheets + `EffectSpec`, Combat Math, Wireframes, Fantasy vs Reality → [NEXT_COMBAT_DESIGN.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_DESIGN.md)
     - 9 Archetypes, 10-State HFSM + Attack Tokens, 5-Dungeon Monster Roster, Boss Templates, 19-Entry Codex & Sprite Spec → [NEXT_MONSTER_BESTIARY.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_MONSTER_BESTIARY.md)
     - 5 Distinct Dungeons, 4 Difficulties, Scoring/Weekly/Checkpoints, Loot/Pity/Sets/Economy & Co-op Gameplay → [NEXT_DUNGEON_EXPANSION.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_DUNGEON_EXPANSION.md)
     - Pure-TS Architecture, 13 Modules, 25 TS Contracts, `evt.*` Catalog, 5 Mermaid Sequences, Save `v8→v9→v10` & Colyseus Sync → [NEXT_COMBAT_ARCHITECTURE.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_ARCHITECTURE.md)
  3. **Wave 3 (Decisions, Master Roadmap & Acceptance):**
     - Live JEV Q1–Q15 + H1–H11 + `dec.combat.*` + `cr.combat.01–09` + 7 Owner Questions → [NEXT_COMBAT_DECISIONS.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_DECISIONS.md)
     - Master Roadmap `ph.combat.0–7`, Parallel Graph, MVP Spec & Risk Register → `docs/NEXT_COMBAT_ROADMAP.md` (ไฟล์นี้)
     - QA Gates, Test Matrix & Exhaustive `§0–§25` Traceability → [NEXT_COMBAT_ACCEPTANCE.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_ACCEPTANCE.md)
- **สิ่งที่ค้างอยู่ (Pending Owner & SME Approval):**
  - เจ้าของโครงการตอบ **7 คำถาม** ใน `NEXT_COMBAT_DECISIONS.md` §6 และพิมพ์ **`"อนุมัติ Combat & Dungeon Roadmap"`**
  - SME / อาจารย์รังสีฯ ตรวจ **`cr.combat.01–09`** คู่ขนานก่อนเข้า `ph.combat.4` / `ph.combat.5`
  - **ข้อจำกัดที่ยังตรวจไม่ได้ในรอบนี้:** Runtime ของ `server/` (`server/node_modules` & `.env` ไม่มี, `tsc` พบ 16 errors จึงติด `[UNVERIFIED]`) และ Paid Image/Video API (`no-route`)
- **ขั้นต่อไปทันทีหลังได้รับอนุมัติ:**
  1. เริ่ม **`ph.combat.1`** (`R1` `SaveManager:537` + `R2` Unified Hotbar/Touch `>=44px` + `R3` `EffectRegistry` + `R4` `CombatCore` + Greybox Sandbox + `validate-combat-data`) ภายใต้ Feature Flag `combatV2Core`
  2. ส่งคิว `cr.combat.01–09` ให้ SME และเริ่มผลิต Batch 1 PixelFX & `tileset_crypt_xray` (`$0` pipeline) ขนานกัน
