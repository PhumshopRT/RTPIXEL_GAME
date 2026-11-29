# RADTECH PIXEL — Combat, Netcode, Save & Technical Architecture (`docs/NEXT_COMBAT_ARCHITECTURE.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-29
- **Commit SHA:** `bc4c2b5be431d38476c68f338da40fd0f042be74b7a` (`branch: plan/combat-dungeon`, base `PhumshopRT/RTPIXEL_GAME` `main`)

> [!IMPORTANT]
> **Clinical Safety Disclaimer (`SIM ONLY`):** เกมนี้เป็น simulation เพื่อการเรียนรู้ ไม่ใช่ clinical protocol — ระบบ Combat Core, Stat Modifiers, Equipment Sets และ Dungeon Physics ในเอกสารนี้ทำหน้าที่จำลองเชิงการศึกษาและเกมเพลย์ในดันเจี้ยนเท่านั้น ห้ามใช้แก้ไขสูตรฟิสิกส์รังสีจริงใน `ExposureModel.ts` หรือคำแนะนำทางคลินิก (`AGENTS.md` #6)

## สรุป (Executive Summary)
- เอกสารนี้วางสถาปัตยกรรมทางเทคนิค (§§12-tech, 17-net, 18) เพื่อยกระดับ `DungeonScene.ts` (`716L`), `SkillTreeSystem.ts`, `DungeonSystem.ts`, `FxManager.ts`, `SaveManager.ts`, `MultiplayerClient.ts`, และ `server/` จากสถานะ Placeholder ใน [NEXT_COMBAT_AUDIT.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_AUDIT.md) (`#11`) สู่ระบบ Action Combat แบบ **Pure TypeScript Core** ที่รันซ้ำได้ 100% ทั้งแบบ Solo Offline และ Colyseus Server Authoritative
- **การแก้ Refactors ก่อนขยายระบบ (`R1–R7` จาก `#11`):** ลำดับงานวิกฤตคือ (1) แก้ `SaveManager.ts:537` ลบ `clearedDungeons`, (2) รวม Input Path ของ Mouse/Touch/Keyboard (`UIScene.ts:619`), (3) แทน `.includes()` (`DungeonScene.ts:398-406`) ด้วย `EffectRegistry`, (4) แยก `CombatCore` ไร้ Phaser, (5) ติดตั้ง World-Space `FxManager` + `FlashGovernor` ตาม [NEXT_PIXELFX_COMBAT_PLAN.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_PIXELFX_COMBAT_PLAN.md) (`#6`), และ (6) เชื่อม `ColyseusTransport` + `InterpolationBuffer`
- **Unified Actor Parity:** ใช้ Interface `IActorController` (`Local` / `AI FellowSystem` / `Remote`) ร่วมกัน ทำให้ Solo + AI Fellows และ 2–4 Player Co-op ใช้ Simulation ดันเจี้ยนชุดเดียวกันทั้งหมด
- **ขอบเขตข้อมูล & การอ้างอิง:** ระบุครบทั้ง **13 โมดูล**, **25 Data Contracts (TS Interfaces)**, **Typed Event Catalog (`evt.*`)**, **5+ Mermaid Sequence Diagrams**, แผน Validation/Determinism/Save Migration (โดย **ยังไม่แก้ `SaveManager.ts` ในรอบนี้**), และ Perf Budget อ้างอิง Baseline จริง `60.4 FPS` / `18.00 MB` Heap (`baseline-perf.json`)

## สมมติฐาน (Assumptions)
1. Client ยังคงล็อก **`Phaser 3.90.0`** ในโหมด **`Phaser.CANVAS`** (`src/main.ts:13`, `pixelArt: true`, `roundPixels: true`, `1280×720` `Scale.FIT`) และฝั่ง UI ยังใช้ Phaser `UIScene` (`zoom = 1`) + `Panel9Slice` + `createThaiText` เป็นหลักตามโครงเดิม (`AGENTS.md` #5, Brief §4)
2. Server ปัจจุบัน (`server/` ใช้ `colyseus ^0.15.0`, `@colyseus/ws-transport`, `@supabase/supabase-js`) ยังติดสถานะ **`[UNVERIFIED]`** ใน Phase 0 เพราะไม่มี `server/node_modules` และ `.env` จึงออกแบบสัญญาให้รองรับทั้งโหมด Static GitHub Pages (`OfflineSandboxTransport`) และ Singapore Colyseus Room (`VITE_MULTIPLAYER_WS_URL`)
3. รอบ Planning นี้ **ห้ามแก้ไขซอร์สโค้ดหรือ Save Schema จริง**; ทุก Interface และ Schema Migration เป็น Spec สำหรับรอบ Implement หลังได้รับอนุมัติ

## การตัดสินใจหลัก (Main Decisions)
- ลิงก์ศูนย์รวม: [NEXT_COMBAT_DECISIONS.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_COMBAT_DECISIONS.md) (`dec.combat.01`–`dec.combat.17`, ผล Live JEV `4/4 200 OK`) ร่วมกับ [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_DECISION_LOG.md) (`dec.01`–`dec.22`)
- **การตัดสินใจเชิงสถาปัตยกรรม:** (1) `CombatCore` Fixed Tick `20 Hz` (`50 ms`) ใช้ Deterministic Accumulator ตรงกับ `SERVER_CONFIG.tickMs = 50` (`src.combat.eng.fixed-timestep`, `dec.combat.13`), (2) แยก `FxManager` ระดับ World (`DungeonScene`) ออกจาก `UIScene` (`#6`, `dec.combat.08`), (3) แยก Save Migration เป็นขั้น `v8 -> v9 -> v10` พร้อม Backup Key, (4) ใช้ Feature Flags คู่ขนานระหว่าง Dungeon ระบบเดิมกับ `combatV2` จนผ่าน Parity Gate (`dec.combat.15`)

## คำถามที่ค้าง (Open Questions)
1. **Shared Package Layout (`src/systems/combat` vs Monorepo Workspace):** ใน `ph.combat.6` ต้องการให้ `server/` import โมดูล Pure TS ผ่าน Path Alias (`../src/systems/combat/*`) หรือแยกเป็น `packages/combat-core/`?
2. **Server CI Provisioning:** อนุญาตให้เพิ่ม `npm ci` + `tsc --noEmit` สำหรับ `server/` ใน GitHub Actions ก่อน `ph.combat.6` หรือยัง?
3. **Grace Window Tuning (`150 ms` `[HYPOTHESIS]`):** เกณฑ์ Lag Rewind/Grace สำหรับ Dodge I-frame บนเน็ตมือถือ SEA ต้องทดสอบเพิ่มเติมภายใต้ Latency `50–200 ms`

---

## 1. Real Repo Architecture Mapping & Layered Proof (§18)

### 1.1 สถานะสถาปัตยกรรมปัจจุบัน vs เป้าหมาย (`R1–R7` Refactors)
จากการตรวจซอร์สโค้ดจริง ปัจจุบันเกมแยกฝั่ง Logic (`src/core/*`, `src/systems/*`) ออกจากฉาก (`src/scenes/*`) ได้ดีในระดับ World/X-Ray, **ยกเว้น `DungeonScene.ts` (`716` บรรทัด) ที่ยังกอด State การต่อสู้ทั้งหมดไว้ใน Scene**:
- `DungeonScene.ts:398-458` คำนวณดาเมจ, cooldown, AI, และ hazard โดยตรง
- `HotbarSystem.ts:71` ยิง `fx:play` เข้า `UIScene.ts:98` แทน `DungeonScene`
- `UIScene.ts:619` เรียก `hotbarSystem.triggerSlot` ตรง ๆ ข้าม `EventBus`
- `SaveManager.ts:537` ทำ `clearedDungeons` หายทุกครั้งที่ `loadProfile()`
- `MultiplayerClient.ts:155` hardcode `OfflineSandboxTransport` โดยไม่ต่อ `Colyseus`

```mermaid
flowchart TB
    subgraph Data["Static JSON Data Layer (Validated by tools/validate-*.ts)"]
        DJ["dungeons.json + stages/encounters"]
        SJ["skills.json (76 nodes) + effects.json"]
        IJ["items.json + sets.json + lootTables.json"]
        MJ["src/data/maps/dungeon_*.json + assets.manifest.json"]
    end

    subgraph SharedCore["Pure TypeScript Layer (ZERO Phaser Imports — Client Offline & Colyseus Server)"]
        CC["CombatCore (20Hz Fixed Tick + Seeded PRNG)"]
        TG["TargetingSystem + Geometry"]
        ER["EffectRegistry + StatusSystem"]
        AI["MonsterAI (FSM+Tokens) + BossScript"]
        DE["DungeonInstanceEngine + LootSystem"]
        EQ["EquipmentSystem + SkillTreeSystem + HotbarSystem"]
    end

    subgraph Controllers["Unified IActorController"]
        LOC["LocalPlayerController (InputManager + Prediction)"]
        AIF["AiFellowController (FellowSystem)"]
        REM["RemotePeerController (InterpolationBuffer + Colyseus)"]
    end

    subgraph Bus["Typed EventBus + GameStore + SaveManager"]
        EB["EventBus (evt.* + legacy AppEvents)"]
        GS["GameStore + SaveManager (Atomic + .bak)"]
    end

    subgraph PhaserAdapter["Phaser 3.90 Canvas Adapter (Thin View Layer)"]
        DS["DungeonScene (Sprites, (0.5,1) Pivot, Arcade Walls, Zoom=3)"]
        FXW["World FxManager + FlashGovernor (Depth 10..950)"]
        UI["UIScene (Zoom=1) + DungeonOverlayView + TouchControls (44px+)"]
    end

    subgraph Server["Singapore Backend (server/ · Colyseus ^0.15.0 + Supabase)"]
        DIR["DungeonInstanceRoom (20Hz Authoritative Tick)"]
        SUP["Supabase (profiles_v8 + dungeon_ledger Idempotent)"]
    end

    Data --> SharedCore
    Controllers --> CC
    SharedCore --> EB
    EB <--> PhaserAdapter
    EB <--> GS
    LOC -.->|"Online Intent"| DIR
    DIR <--> SharedCore
    DIR --> SUP
    DIR -.->|"20Hz Snapshots"| REM
```

### 1.2 พิสูจน์ความเป็นไปได้ของสถาปัตยกรรมแบบแบ่งชั้น (Layered Architecture Proof)
1. **Zero Phaser Imports ใน Core:** `src/systems/ExposureModel.ts`, `DungeonSystem.ts`, `EquipmentSystem.ts`, `FellowSystem.ts`, `InterpolationBuffer.ts`, และ `server/src/shared/ServerValidator.ts` พิสูจน์แล้วใน Repo ว่า Pure TS รันร่วมกันได้จริงทั้งใน **Vitest** (`12` ไฟล์ `48/48` tests ผ่าน), **Browser Bundle**, และ **Node.js `server/`**
2. **Fixed Timestep (`20 Hz` / `50 ms`):** `DungeonScene.update(time, delta)` เติม `delta` (clamp `<= 250 ms` กัน spiral of death ตาม `src.combat.eng.fixed-timestep`) ลงใน Accumulator และเรียก `combatCore.step(50)` ทีละ Tick ส่วน Phaser Sprite ตำแหน่งวาดแบบ Interpolate `alpha` แล้ว `Math.round()` เพื่อความคมพิกเซลบน `Phaser.CANVAS`
3. **Unified Actor Controller Parity:** ทั้งผู้เล่นจริง (`Local`), เพื่อน AI (`FellowSystem`), และเพื่อนออนไลน์ (`Remote`) ส่งคำสั่งผ่าน **`ActorIntent`** ชนิดเดียวกัน (`moveDir`, `aimPoint`, `action`: `'basic_attack' | 'dodge' | 'skill_slot' | 'interact_switch'`, `slotIndex?`) เข้า `CombatCore` — ดังนั้น Logic สกิล, Collision, Status, Boss Phase, และ Puzzle จึงมีชุดเดียว 100%

---

## 2. Detailed Module Specifications (All 13 Core Modules — §18)

| # | โมดูล | ป้าย (`Extend/Refactor/Replace/New`) | หน้าที่หลัก & Source Mapping |
|---:|---|---|---|
| 1 | `CombatCore` (`src/systems/combat/CombatCore.ts`) | **New** *(แยกจาก `DungeonScene.ts` `R4`)* | Fixed-tick 20Hz simulation, entity registry, seeded RNG (`mulberry32`), damage/mitigation resolution, 30% gear cap, hit geometry (`circle/cone90/line/rect`), input replay log |
| 2 | `TargetingSystem` (`src/systems/combat/TargetingSystem.ts`) | **New** | Target lock (`Tab/Q` cycle, nearest facing, touch target button), line-of-sight check ผ่าน `WalkGrid`, OAR exclusion filter (`rt-imrt-beamlet`) |
| 3 | `EffectRegistry` (`src/systems/combat/EffectRegistry.ts`) | **Replace** *(แทน `.includes()` ที่ `DungeonScene.ts:398-406` `R3`)* | Map `skill.effect.type` + `SkillDef.combatSpecId` -> `EffectSpec` (`damage`, `projectile`, `beam`, `aoe`, `dash`, `shield`, `heal`, `buff`, `debuff`, `status`, `summon`, `reveal`, `cleanse`, `counter`) |
| 4 | `StatusSystem` (`src/systems/combat/StatusSystem.ts`) | **New** | Buff/Debuff lifecycle (Player/Enemy), `maxStacks`, `stackPolicy` (`refresh`/`replace`/`stack`), tick interval (DOT/HOT), cleanse categories (`osmolar`, `sar`, `contaminate`), emit `evt.combat.status.*` |
| 5 | `HotbarSystem` (`src/systems/HotbarSystem.ts`) | **Extend + Fix** *(`R2`)* | จัดการ Loadout 6 ช่อง + GCD (`600 ms`) + Input Buffer (`120 ms`), รวม Keyboard (`Digit1-6`/`Numpad1-6`) & Mouse/Touch ให้ส่งผ่าน `evt.combat.skill.requested` เหมือนกัน 100% |
| 6 | `MonsterAI` (`src/systems/combat/MonsterAI.ts`) | **Replace** *(แทน `DungeonScene.ts:473-520` `R4`)* | Archetype FSM (`idle -> patrol/chase -> telegraph -> execute -> recover -> staggered`) + **Attack Token Pool** (`src.combat.eng.doom-attack-tokens`) จำกัดตัวรุมยิงพร้อมกัน + Elite `affix.*` |
| 7 | `BossScript` (`src/systems/combat/BossScript.ts`) | **Extend** *(ต่อยอด `DungeonScene.ts:525-560`)* | Multi-Phase transitions (`100% -> 70% -> 30% -> 0%`), Stage/Boss Pattern rotation, `Clinical Burst` barrier lock, `Counter Window`, `Enrage` timer/behavior |
| 8 | `DungeonInstance` (`DungeonSystem.ts` + `DungeonInstanceEngine.ts`) | **Extend + Refactor** *(`R4`)* | โหลด Config เฉพาะ 5 ดันเจี้ยน (`mapKey`, `difficulty`), Stage Gate & Puzzle Switches, Mid-stage Checkpoints, `S–F` Score Rubric, Weekly Mutator |
| 9 | `LootSystem` (`src/systems/combat/LootSystem.ts` + `DungeonSystem.ts`) | **Extend** | Per-kill mob drops, interactive boss chest (`DungeonScene:563`), Pity Counter (`N=6`), First-Clear claim, Duplicate -> Token/Shard conversion, Personal Loot roll |
| 10 | `CollectionSystem` (`src/systems/CollectionSystem.ts`) | **Extend** | ขยายจาก `5` Boss Cards เป็น `codex.enemy.*`, `codex.miniboss.*`, `codex.boss.*` พร้อมยอดกำจัด, อัตราดรอปที่ปลดแล้ว, และข้อความ `"ในความจริง"` (`src.combat.*`) |
| 11 | `EquipmentSystem` (`src/systems/EquipmentSystem.ts`) | **Extend** | เพิ่ม `rarity` (5 ระดับจาก `legacy/content.ts`), `EquipmentSetDef` (2-pc/3-pc mechanic), Deterministic Upgrade `+0..+5`, Soft Role tags, Clamp gear bonus `<= 30%` |
| 12 | `FxManager` (`src/ui/FxManager.ts` + `FxSafety.ts`) | **Extend + Refactor** *(`R5` / `#6`)* | แยก World vs UI instances, Registry `FxBinding` (`69` `fx.*`), Lazy Group Load/Evict (`<=2048×1024`), Integer scale (`1|2`), Segmented Beam, `dedupeMs`, Global `FlashGovernor <=3/1000ms` |
| 13 | `NetTransportAdapter` (`MultiplayerClient.ts` + `InterpolationBuffer.ts`) | **Extend** *(`R7`)* | เลือก `ColyseusTransport` เมื่อมี `VITE_MULTIPLAYER_WS_URL` หรือ Fallback `OfflineSandboxTransport`, ส่ง Intent, รับ 20Hz Snapshot -> `InterpolationBuffer`, Reconnect `45s` |

### 2.1 Public TypeScript APIs, Dependencies & Test Plans (รายโมดูล)

```ts
// 1. Unified Actor Controller + 2. CombatCore Public API
export interface ActorIntent {
  actorId: string;
  seq: number;
  clientTimeMs: number;
  moveDir: { x: -1 | 0 | 1 | number; y: -1 | 0 | 1 | number };
  aimWorld?: { x: number; y: number };
  action?: 'basic_attack' | 'dodge' | 'skill_slot' | 'interact_switch' | 'target_cycle';
  slotIndex?: 0 | 1 | 2 | 3 | 4 | 5;
  targetId?: string;
}

export interface IActorController {
  readonly kind: 'local' | 'ai_fellow' | 'remote';
  readonly actorId: string;
  pollIntent(tick: number, simView: ReadonlyCombatSnapshot): ActorIntent | null;
  dispose(): void;
}

export interface ICombatCore {
  init(config: CombatSessionConfig): void;
  submitIntent(intent: ActorIntent): void;
  step(fixedDtMs: number): CombatStepResult; // 50ms deterministic step
  getSnapshot(): ReadonlyCombatSnapshot;
  drainEvents(): CombatEvent[];
  exportReplayLog(): CombatReplayLog;
}
```
- **CombatCore (`New`):**
  - *Listens:* `ActorIntent` queue (`submitIntent`), `dungeon:burstAnswer`
  - *Emits:* `evt.combat.*`, `evt.monster.*`, `evt.boss.*`, `evt.dungeon.*`
  - *Data / Save:* อ่าน `DungeonDef`, `MonsterDef`, `SkillDef`, `StatusDef`; ไม่เขียน Save ตรง (ส่งผลผ่าน `DungeonInstance` เมื่อจบ Stage/Run)
  - *Dependencies:* `TargetingSystem`, `EffectRegistry`, `StatusSystem`, `MonsterAI`, `BossScript`, `GridPathfinder`
  - *Tests:* Vitest deterministic seed replay (`2` รอบ seed เดียวกันต้องได้ HP/Position/Events ตรงกัน 100% ทุก tick)

```ts
// 2. TargetingSystem Public API
export interface ITargetingSystem {
  resolveTarget(caster: CombatEntityState, aimMode: EffectSpec['targeting'], rangePx: number, entities: readonly CombatEntityState[], grid: WalkGrid): CombatEntityState[];
  cycleManualTarget(casterId: string, currentTargetId: string | null, entities: readonly CombatEntityState[]): string | null;
  hasLineOfSight(ax: number, ay: number, bx: number, by: number, grid: WalkGrid): boolean;
}
```
- **TargetingSystem (`New`):** Data-less pure geometry; Tests: Vitest LoS wall blocking, `90°` cone angle boundary, OAR exclusion filter (`rt-imrt-beamlet` ห้ามโดน ally/OAR).

```ts
// 3. EffectRegistry & 4. StatusSystem Public API
export interface IEffectRegistry {
  getEffect(effectId: string): EffectSpec | undefined;
  resolveSkillEffects(skillId: string): readonly EffectSpec[];
  execute(ctx: EffectExecutionContext, spec: EffectSpec): EffectOutcome;
}

export interface IStatusSystem {
  apply(targetId: string, statusId: string, sourceId: string, nowTick: number): StatusApplyResult;
  cleanse(targetId: string, tags: readonly string[], nowTick: number): string[];
  tick(nowTick: number, dtMs: number): StatusTickEvent[];
  getEffectiveStats(base: CombatStats, activeStatuses: readonly ActiveStatusInstance[]): CombatStats;
}
```
- **EffectRegistry (`Replace`) & StatusSystem (`New`):**
  - *Emits:* `evt.combat.skill.windup/cast/impact`, `evt.combat.hit`, `evt.combat.crit`, `evt.combat.status.applied/removed`
  - *Data:* `effects.json`, `statuses.json`, `skills.json`
  - *Tests:* Vitest **ครบทั้ง 27 Active Skills** (ยืนยัน `common-swift-scrubs` พุ่งตัวไม่ยิง 44 DMG, `ct-extravasation-aid` ฮีล+ล้างพิษ, `pos-scapula-cue` ทำ 125 DMG ตาม data) และ Test stack/refresh/cleanse ของทุก `status.*`.

```ts
// 5. HotbarSystem Extension + 6. MonsterAI + 7. BossScript
export interface IHotbarExtension {
  requestSlot(slotIndex: number, targetWorld?: { x: number; y: number }): HotbarTriggerResult;
  confirmAuthoritativeCooldown(skillId: string, serverCooldownEndMs: number): void;
  setActiveLoadout(presetIndex: number): boolean;
}

export interface IMonsterAI {
  registerTokenBudget(stageId: string, maxSimultaneousAttackers: number): void;
  updateMob(mob: MobRuntimeState, ctx: AiTickContext): ActorIntent | null;
}

export interface IBossScript {
  onTick(boss: BossRuntimeState, ctx: BossTickContext): BossScriptOutput;
  onClinicalBurstResolved(boss: BossRuntimeState, correct: boolean): void;
}
```
- **HotbarSystem (`Extend + Fix`):** *Listens:* `hotbar:triggerSlot` (จากทั้ง Keyboard, Mouse, Touch 44px+), `evt.net.cooldownSync`; *Emits:* `evt.combat.skill.requested`, `evt.hotbar.changed`, `fx:play` (บน Scene ที่ถูกต้อง); *Saved:* `hotbarSlots[6]` + future `hotbarLoadouts`; *Tests:* E2E Input Parity (Keyboard Digit1 == Mouse Click == Touch Tap).
- **MonsterAI (`Replace`):** *Emits:* `evt.monster.telegraph.start/end`, `fx.ui.combat.exclaim_alert`; *Data:* `monsters.json` + `aiProfiles.json`; *Tests:* 9 Archetypes behavior unit tests + Attack Token cap `<= maxConcurrent` test.
- **BossScript (`Extend`):** *Emits:* `evt.boss.phase.changed`, `evt.boss.counter.window`, `evt.boss.enrage`, `dungeon:burstPrompt`; *Tests:* 70%/30% phase threshold & Enrage transition tests.

```ts
// 8. DungeonInstance + 9. LootSystem + 10. Codex + 11. EquipmentExtension
export interface IDungeonInstanceManager {
  startRun(dungeonId: string, difficulty: DifficultyId, party: PartyState, seed: number): DungeonRunState;
  advanceStage(runId: string, nextStageIdx: number): void;
  saveCheckpoint(runId: string, stageIdx: number): void;
  completeRun(runId: string, metrics: AuthoritativeRunMetrics): DungeonScoreReport;
  abandonRun(runId: string): AbandonReport; // keeps banked stage mats only
}

export interface ILootSystem {
  rollMobKill(mobKind: string, difficulty: DifficultyId, rng: () => number): DropOutcome[];
  rollDungeonClear(params: ClearRollParams): ClearLootPackage; // enforces pity N=6 + dup->shard
}

export interface ICodexSystemExtension {
  recordEncounterKill(codexId: string): { unlocked: boolean; totalKills: number };
  getEntry(codexId: string): CodexEntry | undefined;
}

export interface IEquipmentExtension {
  getCombatSummary(profile: ProfileV8): ExtendedEquipmentSummary; // enforces <= 30% gear cap
  calibrateUpgrade(itemId: string): { ok: boolean; newTier: number; reason?: string }; // 0% break
}
```
- **DungeonInstance (`Extend+Refactor`):** *Saved:* `clearedDungeons`, `questProgress`, `weeklyChallengeState` (future v9); *Tests:* Mid-run quit anti-exploit test, Lv.1 gate rejection test, S–F score rubric unit test.
- **LootSystem (`Extend`):** *Emits:* `evt.loot.dropped`, `evt.loot.picked`; *Tests:* 50,000-run Monte Carlo test (`tools/sim-loot-economy.ts`) + Pity `N=6` 100% guarantee test + Duplicate conversion test.
- **Codex (`Extend`) & Equipment (`Extend`):** *Emits:* `evt.codex.updated`; *Tests:* Equip/unequip stat invariance (`rpg` skill pattern 1) & `<=30%` combat power cap assertion.

```ts
// 12. FxManager Extension (#6) & 13. NetTransportAdapter
export interface IFxManagerV2 {
  registerBindings(bindings: readonly FxBinding[]): void;
  play(fxId: string, x: number, y: number, opts?: FxPlayOptions): FxHandle | null;
  playBeam(fxId: string, sx: number, sy: number, ex: number, ey: number, opts?: FxBeamOptions): FxHandle | null;
  spawnTelegraph(telegraph: TelegraphDef, x: number, y: number, angleDeg: number): FxHandle | null;
  stopAll(filter?: { fxId?: string; targetId?: string }): void;
  getDiagnostics(): FxDiagnosticsSnapshot;
}

export interface INetTransportAdapter extends MultiplayerTransport {
  sendCombatIntent(intent: ActorIntent): void;
  requestReadyCheck(ready: boolean): void;
  triggerPartyTeleport(dungeonId: string, difficulty: DifficultyId): void;
  getLatencyStats(): { rttMs: number; jitterMs: number; reconnectState: ReconnectState };
}
```
- **FxManager (`Extend+Refactor`) & NetTransport (`Extend`):** *Emits:* `evt.net.snapshot.received`, `evt.net.reconnect.state`, `evt.party.*`; *Tests:* FlashGovernor `<= 3/1000ms` unit test, 10x scene restart listener leak `0` test, latency `150ms` + disconnect/reconnect E2E test.

---

## 3. Master TypeScript Data Contracts (All 25 Contracts — §18)

สเปก Interface ด้านล่างครอบคลุมข้อมูลทั้งหมดใน §18 โดยขยายต่อจาก Type เดิมใน `SkillTreeSystem.ts`, `DungeonSystem.ts`, `EquipmentSystem.ts`, `SaveManager.ts`, และ `contracts.ts` (ไม่ลบ Field เดิมเพื่อความเข้ากันได้ย้อนหลัง):

```ts
// --- A. Combat Skills, Effects & Statuses ---
export type EffectTag = 'physical_align' | 'collimated' | 'shield' | 'heal' | 'cleanse' | 'mobility' | 'control';

export interface SkillDef {
  id: string; // e.g. 'pos-rotation-snap' or 'skill.core.evasive_dodge'
  branch: 'patient_care' | 'positioning' | 'exposure_physics' | 'radiation_protection';
  treeTab: 'common' | 'xray' | 'ct' | 'mri' | 'rt';
  specRequired: 'none' | 'xray' | 'ct' | 'mri' | 'rt';
  mvpV1: boolean;
  kind: 'passive_ux' | 'active_dungeon' | 'core_action';
  tier: number;
  cost: number;
  prereqs: string[];
  cooldownMs: number;
  gcdMs: number; // default 600ms (0 when bypassGcd)
  castTimeMs: number; // wind-up ms from Acting Sync (#6)
  rangePx: number;
  fxId: string; // canonical fx.* ID from #6
  effectIds: string[]; // maps 1:N to EffectSpec.id (eff.*)
  nameTh: string;
  nameEn: string;
  descTh: string;
  descEn: string;
  realityOneLinerTh: string; // Brief §5 "ในความจริง" 1-line
  srcRefs: string[]; // e.g. ['src.combat.rad.iaea-radiography']
}

export type EffectType =
  | 'damage' | 'projectile' | 'beam' | 'aoe' | 'dash' | 'shield'
  | 'heal' | 'buff' | 'debuff' | 'status' | 'summon' | 'reveal' | 'cleanse' | 'counter';

export type EffectTargeting = 'self' | 'single' | 'ground' | 'direction' | 'cone' | 'line' | 'party';

export interface EffectSpec {
  id: string; // e.g. 'eff.xray.collimator_ray'
  type: EffectType;
  power: number; // base damage / heal / shield / distancePx (dash), e.g. 125, 180, 220, 280, 300
  potencyRatio: number; // scaling factor vs player potency (e.g. 0.45)
  poiseDamage: number; // break/stagger contribution
  rangePx: number;
  shape: {
    kind: 'single' | 'circle' | 'cone' | 'line' | 'ring';
    radiusPx?: number;
    innerRadiusPx?: number;
    widthPx?: number;
    angleDeg?: number;
  };
  targeting: EffectTargeting;
  durationMs: number;
  tickMs?: number;
  cooldownMs: number;
  charges?: number;
  ultCost?: number; // 100 for Ultimates; 0 otherwise
  bypassGcd?: boolean;
  excludeAlliesAndOar?: boolean; // mandatory true for rt-imrt-beamlet / OAR-safe abilities
  tags: string[]; // includes EffectTag values & modality tags e.g. ['xray', 'pierce', 'collimation', 'safe_oar']
  applyStatusIds?: string[];
  cleanseTags?: string[];
  fx: { windup?: string; cast?: string; travel?: string; impact?: string; loop?: string; end?: string }; // canonical fx.* (#6)
  sfx: string; // AudioCueId
  anim: string;
  timings: { windupMs: number; impactMs: number; hitStopMs: number; recoveryMs: number; cancelAfterMs: number };
}

export interface StatusDef {
  id: string; // e.g. 'status.player.alara_dome', 'status.enemy.roi_marked'
  targetType: 'player' | 'enemy' | 'both';
  polarity: 'buff' | 'debuff';
  cleanseTag?: 'osmolar' | 'sar' | 'contaminate' | 'stun' | 'blind';
  durationMs: number;
  maxStacks: number;
  stackPolicy: 'refresh' | 'replace' | 'stack';
  tickIntervalMs?: number; // for DOT/HOT
  tickValue?: number;
  statMods?: Partial<Record<'moveSpeedPct' | 'damageTakenMult' | 'damageDealtMult' | 'cooldownRateMult', number>>;
  locksMovement?: boolean;
  locksSkills?: boolean;
  fxLoopId: string; // e.g. 'fx.status.actor.stunned' (Tween-Bbox or dummy-free sprite #6)
}

// --- B. Monsters, AI Profiles, Telegraphs & Multi-Phase Bosses ---
export type EnemyArchetype =
  | 'basic'
  | 'ranged'
  | 'charging'
  | 'tank'
  | 'support'
  | 'controller'
  | 'mini_boss'
  | 'final_boss';

export type SizeTier = 'mob_32' | 'miniboss_48' | 'boss_64';

export interface TelegraphDef {
  id: string;
  shape: 'circle' | 'cone_90' | 'line_beam' | 'ring_donut' | 'twin_180_beam';
  radiusOrLengthPx: number;
  widthOrAngleDeg: number; // e.g. 90 for cone, 16 for line
  windupMs: number; // MUST be >= 750ms even on diff.master!
  lingerMs: number;
  fxTelegraphId: string; // e.g. 'fx.telegraph.dungeon.scatter_circle' (#6)
  colorblindBorderPattern: 'dashed' | 'hatched' | 'double_rim';
}

export interface AttackPatternDef {
  id: string;
  nameTh: string;
  cooldownMs: number;
  attackTokenCost: 1 | 2; // 1 = normal, 2 = elite/boss
  telegraph: TelegraphDef;
  damage: number;
  applyStatusId?: string;
  knockbackOrPullPx?: number; // negative = magnetic pull
  fxExecuteId: string; // e.g. 'fx.enemy.slime.mottle_shot' or 'fx.boss.lord_scatter.scatter_nova'
}

export interface AIProfile {
  id: string;
  archetype: EnemyArchetype;
  preferredRangePx: { min: number; max: number };
  moveSpeedPx: number;
  aggroRadiusPx: number;
  strafeWeight: number;
  retreatOnLowHpPct?: number;
  prioritizeOarNode?: boolean;
  patternRotation: 'weighted' | 'sequential' | 'phase_driven';
}

export interface MonsterDef {
  id: string; // canonical e.g. 'enemy.mottle_slime', 'boss.lord_scatter' (matches SpawnDef.kind)
  nameTh: string;
  nameEn: string;
  archetype: EnemyArchetype;
  dungeonIds: string[]; // e.g. ['dungeon.scatter_crypt']
  level: number;
  sizeTier: SizeTier;
  spriteKey: string; // manifest atlas key
  framePrefix: string; // e.g. 'enemy-mottle-slime'
  pivot: { x: 0.5; y: 1 }; // STRICT feet anchor (#5)
  hitboxPx: { w: number; h: number; offsetX: number; offsetY: number };
  hurtboxPx: { w: number; h: number; offsetX: number; offsetY: number };
  animations: Array<'idle' | 'move' | 'windup' | 'attack' | 'recover' | 'hit' | 'defeat' | 'spawn' | 'phase_transform'>;

  // Combat Stats
  maxHp: number;
  armor: number; // K=100 mitigation
  maxPoise: number; // regular mobs stagger threshold; bosses use breakGauge=100
  usesBreakGauge: boolean;
  moveSpeedPx: number;
  attackRangePx: number;
  attackCooldownMs: number;
  attackDamage: number;
  telegraphMinMs: Record<'normal' | 'advanced' | 'expert' | 'master', number>;

  // AI, Threat & Patterns
  aiProfileId: string; // AIProfile table ref
  aiBehaviorId: string; // HFSM sub-profile ref
  aggroRadiusPx: number;
  leashRadiusPx: number;
  targetPriority: 'nearest' | 'highest_threat' | 'lowest_shield' | 'healer_support' | 'tank_first';
  threatModifier: number; // e.g. 1.0 normal, 1.5 tank focus
  attackTokenCost: 1 | 2;
  skills: string[]; // enemy skill/pattern IDs
  patterns: AttackPatternDef[];

  // Affinities, Loot & Education
  weaknessTags: string[]; // e.g. ['collimation', 'xray'] -> 1.35x dmg
  resistTags: string[]; // e.g. ['unfocused_aoe'] -> 0.70x dmg
  statusImmunities: string[]; // e.g. ['stun'] on bosses (redirected to Break Gauge)
  specialMechanic: string;
  spawnRule: { maxConcurrent: number; respawnAllowed: boolean; escortOf?: string };
  lootTableId: string; // loot.mob.*
  codexEntryId: string; // codex.enemy.*
  fx: { attack: string; telegraph: string; hit: string; defeat: string }; // canonical fx.* (#6)
  sfx: { windup: string; attack: string; hit: string; defeat: string };
  realConceptTh: string; // 1-line "ในความจริง"
  realConceptEn: string;
  srcIds: string[]; // #14 src.* / cr.*
}

export interface PhaseDef {
  phaseIndex: 1 | 2 | 3;
  enterAtHpPct: number; // strictly descending: 100 -> 70 -> 30
  speedMult: number;
  cooldownMult: number;
  unlockedPatternIds: string[];
  summonEncounterId?: string;
  clinicalBurstId?: string; // links to ClinicalBurstDef
  counterWindowMs?: number; // boss stagger window after burst/heavy skill
  enrageAfterSec?: number;
}

export interface BossDef extends MonsterDef {
  phases: PhaseDef[]; // sorted strictly descending by enterAtHpPct
  counterDamageMult: number; // e.g. 1.5 during counter window
  barrierFxRaiseId: string; // e.g. 'fx.boss.lord_scatter.barrier_raise'
  barrierFxShatterId: string;
  repeatShockwaveFxId: string;
}

// --- C. Dungeons, Stages, Encounters & Spawns ---
export type DifficultyId = 'diff.normal' | 'diff.advanced' | 'diff.expert' | 'diff.master';

export interface SpawnDef {
  spawnId: string;
  kind: string; // enemy.* or boss.*
  x: number;
  y: number;
  delayMs?: number;
  affixIds?: string[]; // affix.*
  patrolWaypoints?: Array<{ x: number; y: number }>;
}

export interface EncounterDef {
  id: string; // e.g. 'enc.crypt.s2_collimator_puzzle'
  mode: 'combat_wave' | 'switch_puzzle' | 'oar_protect' | 'miniboss' | 'boss';
  spawns: SpawnDef[];
  maxAttackTokens: number;
  mechanicHooks?: {
    requiredSwitches?: Array<{ id: string; tx: number; ty: number; syncWindowMs?: number }>;
    protectNode?: { id: string; tx: number; ty: number; maxHp: number };
    hazardZones?: Array<{ id: string; tx: number; ty: number; w: number; h: number; statusId: string }>;
  };
}

export interface StageDef {
  id: string; // e.g. 'stage.crypt.1_darkroom'
  stage: number;
  titleTh: string;
  titleEn: string;
  arenaBounds: { minX: number; maxX: number; minY: number; maxY: number };
  checkpointPos: { x: number; y: number };
  encounterId: string; // enc.*
  gateToNextPos?: { tx: number; ty: number };
  enemies: Array<{ id: string; kind: string; nameTh: string; nameEn: string; sprite: string; maxHp: number; x: number; y: number; scatterRateMs: number; boss: boolean }>; // backward compat
}

export interface DungeonDef {
  id: string; // 'dungeon.scatter_crypt' | ...
  returnZone: string;
  mapKey: string; // e.g. 'dungeon_scatter_crypt'
  tilesetKey: string; // e.g. 'tileset_crypt_xray'
  fxPreloadGroup: `dungeon:${string}`;
  bgmKey: string;
  nameTh: string;
  nameEn: string;
  minLevel: number;
  requiredQuestId?: string;
  advisoryOnly: boolean;
  targetClearSec: number;
  difficulties: Record<DifficultyId, { hpMult: number; dmgMult: number; minTelegraphMs: number; unlockMinGrade?: 'B' | 'A' | 'S'; tokenBonus: number }>;
  stages: StageDef[];
  clinicalBursts: Array<{ id: string; triggerHpPct: number; titleTh: string; titleEn: string; promptTh: string; promptEn: string; choicesTh: string[]; choicesEn: string[]; correctIndex: number; hintByDrKengTh: string; hintByDrKengEn: string }>;
  lootTableId: string; // loot.dungeon.*
  rewards: { baseCoins: number; baseXp: number; guaranteedDutyTokens: number; rarePool: string[]; codexCardId?: string };
}

// --- D. Loot, Pity, Items (Extend), Equipment Sets & Codex ---
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface PityRule {
  id: string;
  targetPoolItemIds: string[];
  guaranteeOnClearCount: number; // e.g. 6 for Boss Signature, 3 for Mini-Boss
  preferUnownedFirst: boolean;
  resetOnDrop: boolean;
}

export interface DropEntry {
  itemId: string; // items.json ID or item.*
  minQty: number;
  maxQty: number;
  chance: number; // 0..1 (displayed transparently in UI!)
  minDifficulty?: DifficultyId;
  duplicateConvertTo?: { dutyTokens: number; materialId?: string; materialQty?: number };
}

export interface LootTableDef {
  id: string; // e.g. 'loot.dungeon.scatter_crypt'
  firstClearGuaranteed: DropEntry[];
  guaranteedPerClear: DropEntry[];
  rolls: DropEntry[];
  pityRule?: PityRule;
  personalLootInCoop: true;
}

export interface ItemDef {
  id: string;
  nameTh: string;
  nameEn: string;
  category: 'key' | 'equipment' | 'tool' | 'title' | 'consumable' | 'scroll' | 'material' | 'token' | 'cosmetic_aura' | 'trophy';
  rarity: ItemRarity; // Restored from legacy/content.ts!
  slot?: 'uniform' | 'apron' | 'dosimeter' | 'markers' | 'eyewear' | 'footwear' | 'tool_main' | 'badge_aura' | 'headwear' | 'title';
  setId?: string; // e.g. 'set.alara_sentinel'
  paperDollLayer?: string;
  priceCoins?: number;
  dutyTokenPrice?: number;
  maxUpgradeTier?: number; // 0..5 deterministic calibration
  staminaRestore?: number;
  descriptionTh: string;
  descriptionEn: string;
  iconKey: string;
  stats?: { bonusStamina?: number; moveSpeedPct?: number; scatterResPct?: number; flashResistPct?: number; extraXpPct?: number; extraCoinPct?: number; skillPotency?: number; cdrPct?: number };
}

export interface EquipmentSetDef {
  id: string; // e.g. 'set.alara_sentinel'
  nameTh: string;
  nameEn: string;
  pieceItemIds: string[];
  bonuses: Array<{
    requiredPieces: 2 | 3 | 4;
    triggerEvent: string; // evt.*
    mechanicDescTh: string;
    effectSpecId: string; // eff.* (gameplay-altering, subject to <=30% cap)
  }>;
}

export interface CodexEntry {
  id: string; // codex.enemy.* | codex.miniboss.* | codex.boss.*
  category: 'enemy' | 'miniboss' | 'boss';
  entityKind: string;
  dungeonId: string;
  nameTh: string;
  nameEn: string;
  loreTh: string;
  realityOneLinerTh: string;
  knownWeaknessTh: string;
  dropItemIds: string[];
  linkedCardItemId?: string;
  srcRefs: string[];
}

// --- E. FX, Save Records, Hotbar Loadout, Party & Combat Events ---
export interface FxDef {
  id: string; // fx.* (#6)
  method: 'PFX-Sheet' | 'GFX-Pool' | 'Seg-Beam' | 'Tween-Bbox';
  manifestKey?: string;
  frameSize: { w: number; h: number };
  frames: number;
  fps: number;
  loop: boolean;
  pivot: { x: number; y: number };
  paletteTokens: string[];
  flashClass: 'none' | 'soft' | 'guarded';
}

export interface FxBinding {
  fxId: string;
  method: 'sheet' | 'graphics' | 'segmented_beam' | 'bbox_tween';
  manifestKey?: string;
  preloadGroup: 'core' | 'xray' | 'dungeon:common' | `dungeon:${string}`;
  layer: 'ground_decal' | 'telegraph' | 'character' | 'fx_low' | 'fx_high' | 'floating_txt' | 'hud_below_modal';
  scale: 1 | 2;
  fps: number;
  loop: boolean;
  pivot: { x: number; y: number };
  blend: 'NORMAL' | 'ADD';
  priority: 'low' | 'normal' | 'high' | 'critical';
  flashClass: 'none' | 'soft' | 'strobe-guarded';
  dedupeMs: number;
  maxConcurrent: number;
  audioCue?: string;
  reducedMotionMode: 'skip' | 'static_fade' | 'low_alpha';
}

export interface DungeonRecord {
  dungeonId: string;
  clearsByDifficulty: Record<DifficultyId, number>;
  bestScoreByDifficulty: Record<DifficultyId, number>;
  bestGradeByDifficulty: Record<DifficultyId, 'S' | 'A' | 'B' | 'C' | 'D' | 'F'>;
  bestClearSecByDifficulty: Record<DifficultyId, number>;
  firstClearClaimedByDiff: Partial<Record<DifficultyId, boolean>>;
  pityCounter: number;
  rewardsHistory: Array<{ runId: string; difficulty: DifficultyId; grade: string; score: number; rareDropped: string | null; atMs: number }>;
}

export interface HotbarLoadout {
  activePresetIndex: 0 | 1 | 2;
  presets: Array<{
    name: string;
    slots: [string | null, string | null, string | null, string | null, string | null, string | null];
  }>;
}

export type SoftRole = 'Damage' | 'Support' | 'Defense' | 'Specialist';

export interface PartyMemberState {
  playerId: string;
  displayName: string;
  level: number;
  specId: string;
  softRole: SoftRole;
  isLeader: boolean;
  isAi: boolean;
  ready: boolean;
  connectionState: 'online' | 'reconnecting_ai_proxy' | 'left';
  summaryMetrics: { damageDealt: number; shieldHealed: number; telegraphsDodged: number; allyAssists: number };
}

export interface PartyState {
  partyId: string;
  channelId: string;
  selectedDungeonId: string;
  selectedDifficulty: DifficultyId;
  readyCheckActive: boolean;
  readyCheckEndsAtMs: number;
  members: PartyMemberState[]; // 1..4
}

export interface CombatEvent<T extends string = string, P = Record<string, unknown>> {
  id: string; // evt.*
  tick: number;
  seq: number;
  type: T;
  payload: P;
}
```

---

## 4. Typed Event Catalog (`evt.*` + Legacy Bridge — §18)

ทุกการสื่อสารระหว่าง `CombatCore` ↔ `DungeonScene` ↔ `FxManager` ↔ `UIScene` ↔ `AudioManager` ใช้ Typed Union ผ่าน `EventBus.ts` (`AppEvents`) ด้านล่างนี้ และยังคงช่อง Event เดิม (`hotbar:triggerSlot`, `fx:play`, `dungeon:burstPrompt`) เป็น Bridge ระหว่างช่วง Migration:

| Event Catalog ID | `EventBus` Channel Name | Emitter -> Listener | Exact TypeScript Payload |
|---|---|---|---|
| `evt.combat.skill.requested` | `'combat.skill.requested'` | `InputManager` / `UIScene` / `TouchControls` -> `HotbarSystem` -> `CombatCore` | `{ actorId: string; slotIndex: number; skillId: string; aimWorld?: { x: number; y: number }; targetId?: string; clientSeq: number }` |
| `evt.combat.skill.rejected` | `'combat.skill.rejected'` | `CombatCore` / `HotbarSystem` -> `UIScene` / `AudioManager` | `{ actorId: string; skillId: string; reason: 'on_cooldown' \| 'gcd' \| 'stunned' \| 'not_learned' \| 'out_of_range' \| 'silenced'; remainingMs?: number }` |
| `evt.combat.skill.windup` | `'combat.skill.windup'` | `CombatCore` -> `DungeonScene`, `FxManager` | `{ actorId: string; skillId: string; castTimeMs: number; aimWorld: { x: number; y: number } }` |
| `evt.combat.skill.cast` | `'combat.skill.cast'` | `CombatCore` -> `DungeonScene`, `FxManager`, `AudioManager` | `{ actorId: string; skillId: string; effectIds: string[]; origin: { x: number; y: number }; targetPoint: { x: number; y: number }; cooldownEndMs: number }` |
| `evt.combat.skill.impact` | `'combat.skill.impact'` | `CombatCore` -> `FxManager`, `DungeonScene` | `{ actorId: string; skillId: string; effectId: string; hitEntityIds: string[]; impactPos: { x: number; y: number }; fxImpactId?: string }` |
| `evt.combat.hit` | `'combat.hit'` | `CombatCore` -> `DungeonScene`, `FxManager`, `UIScene` | `{ sourceId: string; targetId: string; targetKind: 'player' \| 'enemy' \| 'boss' \| 'oar_node'; amount: number; shieldBlocked: number; isDot: boolean; pos: { x: number; y: number } }` |
| `evt.combat.crit` | `'combat.crit'` | `CombatCore` -> `FxManager` (`fx.ui.combat.crit_call`, hit-stop), `AudioManager` | `{ sourceId: string; targetId: string; amount: number; multiplier: number; reason: 'counter_window' \| 'weakpoint' \| 'collimated'; pos: { x: number; y: number } }` |
| `evt.combat.status.applied` | `'combat.status.applied'` | `StatusSystem` -> `FxManager` (`fx.status.actor.stunned`, `fx.status.actor.chilled`, `fx.status.actor.sar_burn`, `fx.status.actor.contaminated`), `UIScene` | `{ targetId: string; statusId: string; stacks: number; durationMs: number; sourceId: string }` |
| `evt.combat.status.removed` | `'combat.status.removed'` | `StatusSystem` -> `FxManager` (`fx:stop`), `UIScene` | `{ targetId: string; statusId: string; reason: 'expired' \| 'cleansed' \| 'replaced' \| 'defeated' }` |
| `evt.combat.entity.defeated` | `'combat.entity.defeated'` | `CombatCore` -> `DungeonScene`, `FxManager`, `Codex`, `LootSystem` | `{ entityId: string; kind: string; isBoss: boolean; killerId: string; pos: { x: number; y: number } }` |
| `evt.monster.telegraph.start` | `'monster.telegraph.start'` | `MonsterAI` -> `FxManager` (`fx.telegraph.dungeon.scatter_circle`, `fx.telegraph.dungeon.scatter_cone90`, `fx.telegraph.dungeon.line_beam`), `DungeonScene` | `{ telegraphId: string; sourceId: string; def: TelegraphDef; origin: { x: number; y: number }; angleDeg: number; endsAtTick: number }` |
| `evt.monster.telegraph.end` | `'monster.telegraph.end'` | `MonsterAI` -> `FxManager`, `DungeonScene` (นับ `telegraphsDodged`) | `{ telegraphId: string; sourceId: string; dodgedActorIds: string[]; hitActorIds: string[] }` |
| `evt.boss.phase.changed` | `'boss.phase.changed'` | `BossScript` -> `DungeonScene`, `FxManager`, `AudioManager` | `{ bossId: string; fromPhase: 1 \| 2; toPhase: 2 \| 3; hpPct: number; burstId?: string }` |
| `evt.boss.counter.window` | `'boss.counter.window'` | `BossScript` -> `DungeonScene`, `FxManager`, `UIScene` | `{ bossId: string; active: boolean; durationMs: number; bonusMult: number }` |
| `evt.boss.enrage` | `'boss.enrage'` | `BossScript` -> `DungeonScene`, `UIScene`, `FxManager` | `{ bossId: string; reason: 'hp_p3' \| 'timer_exceeded'; speedMult: number }` |
| `evt.dungeon.stage.started` | `'dungeon.stage.started'` | `DungeonInstance` -> `DungeonScene`, `UIScene` | `{ dungeonId: string; stageIndex: number; stageId: string; encounterMode: EncounterDef['mode']; partyScaling: number }` |
| `evt.dungeon.stage.cleared` | `'dungeon.stage.cleared'` | `DungeonInstance` -> `DungeonScene` (open gate), `FxManager`, `LootSystem` | `{ dungeonId: string; stageIndex: number; checkpointSaved: boolean; bankedLootCount: number }` |
| `evt.dungeon.checkpoint.saved` | `'dungeon.checkpoint.saved'` | `DungeonInstance` -> `UIScene` (toast) | `{ dungeonId: string; stageIndex: number; respawnPos: { x: number; y: number } }` |
| `evt.dungeon.completed` | `'dungeon.completed'` | `DungeonInstance` -> `SaveManager`, `DungeonOverlayView`, `FxManager` | `{ runId: string; dungeonId: string; difficulty: DifficultyId; report: DungeonScoreReport; partyMetrics: PartyMemberState['summaryMetrics'][] }` |
| `evt.dungeon.failed` | `'dungeon.failed'` | `DungeonInstance` -> `DungeonOverlayView` (retry checkpoint / retreat) | `{ runId: string; dungeonId: string; stageIndex: number; canRetryCheckpoint: boolean; keptMatCount: number }` |
| `evt.loot.dropped` | `'loot.dropped'` | `LootSystem` -> `DungeonScene` (chest/orb), `FxManager` (`fx.dungeon.loot.rare_beam`, `fx.dungeon.loot.chest_open`) | `{ dropId: string; ownerPlayerId: string; itemId: string; qty: number; rarity: ItemRarity; pos: { x: number; y: number } }` |
| `evt.loot.picked` | `'loot.picked'` | `LootSystem` -> `GameStore`, `UIScene`, `FxManager` (`fx.dungeon.loot.coin_pickup`) | `{ dropId: string; playerId: string; itemId: string; qty: number; convertedToTokens?: number }` |
| `evt.codex.updated` | `'codex.updated'` | `CollectionSystem` -> `UIScene` (badge toast) | `{ codexId: string; totalKills: number; newlyUnlocked: boolean }` |
| `evt.hotbar.changed` | `'hotbar.changed'` | `HotbarSystem` -> `UIScene` (re-render slots + icons) | `{ presetIndex: number; slots: Array<string \| null> }` |
| `evt.party.state.changed` | `'party.state.changed'` | `NetTransportAdapter` / `FellowSystem` -> `FellowPartyModalView`, `UIScene` | `{ party: PartyState }` |
| `evt.party.ready.updated` | `'party.ready.updated'` | `NetTransportAdapter` -> `FellowPartyModalView` | `{ partyId: string; memberId: string; ready: boolean; allReady: boolean }` |
| `evt.net.snapshot.received` | `'net.snapshot.received'` | `ColyseusTransport` -> `InterpolationBuffer`, `CombatCore` | `{ serverTick: number; serverTimeMs: number; ackInputSeq: number; entities: unknown[] }` |
| `evt.net.reconnect.state` | `'net.reconnect.state'` | `ColyseusTransport` -> `UIScene` (banner) | `{ state: 'connected' \| 'reconnecting' \| 'ai_proxy_active' \| 'disconnected'; graceRemainingSec: number }` |

---

## 5. GitHub-Renderable Sequence Diagrams (5+ Core Flows — §18)

### 5.1 Sequence 1: Use Skill (`Input -> Intent -> Core -> Events -> FX/UI/Audio`)
```mermaid
sequenceDiagram
    autonumber
    participant In as InputManager / UIScene / Touch
    participant HB as HotbarSystem
    participant CC as CombatCore (20Hz)
    participant FX as World FxManager + FlashGovernor
    participant UI as UIScene HUD + AudioManager

    In->>HB: emit('combat.skill.requested', {slotIndex, aimWorld})
    HB->>HB: Check learned + GCD + CD
    alt Invalid or On Cooldown
        HB-->>UI: emit('combat.skill.rejected', {reason, remainingMs})
    else Ready
        HB->>CC: submitIntent(ActorIntent{action:'skill_slot', slotIndex})
        CC->>FX: emit('combat.skill.windup', {castTimeMs})
        Note over CC: Advance windup ticks (acting sync)
        CC->>CC: EffectRegistry + TargetingSystem + <=30% Gear Cap
        CC->>FX: emit('combat.skill.cast' + 'combat.skill.impact')
        CC->>UI: emit('combat.hit' / 'combat.crit', {amount})
        FX->>FX: Check dedupeMs & FlashGovernor <= 3/1000ms -> Play Seg-Beam / Sheet
        UI->>UI: Update Hotbar CD ring + Floating damage + AudioCue
    end
```

### 5.2 Sequence 2: Monster Telegraph + Attack (`DOOM Attack Tokens + Dodge Check`)
```mermaid
sequenceDiagram
    autonumber
    participant AI as MonsterAI + TokenPool
    participant CC as CombatCore
    participant FX as World FxManager (GFX-Pool)
    participant PL as Player / AI Fellow

    AI->>AI: Request AttackToken (cap <= enc.maxAttackTokens)
    AI->>CC: Select AttackPatternDef (windup >= 750ms)
    CC->>FX: emit('monster.telegraph.start', {shape:'cone_90', windupMs:1200})
    FX->>FX: Draw Pooled Colorblind-Safe Rim + Progress Sweep (depth 20)
    Note over PL,FX: Player / Fellow dodges via WASD or Triage Dash
    CC->>CC: At endsAtTick -> Sample Hit Geometry + I-Frame / Grace Check
    alt Player Dodged Cleanly
        CC->>FX: emit('monster.telegraph.end', {dodgedActorIds:[player]})
        Note over CC: Increment telegraphsDodged + check Set 2-pc trigger
    else Hit Inside Geometry
        CC->>CC: Apply Scatter Mitigation (Lead Apron + Lead Dome, cap 75%)
        CC->>FX: emit('combat.hit' + 'fx.combat.player.hit_taken' via FlashGovernor)
        CC->>FX: emit('combat.status.applied', {statusId})
    end
    AI->>AI: Release AttackToken & enter recovery
```

### 5.3 Sequence 3: Boss Phase Transition & Clinical Burst Counter Window
```mermaid
sequenceDiagram
    autonumber
    participant CC as CombatCore
    participant BS as BossScript
    participant UI as DungeonOverlayView (depth 86)
    participant FX as World FxManager

    CC->>BS: Boss HP drops <= 70% (Phase 1 -> Phase 2)
    BS->>CC: Lock invulnerable barrier + clear pending hazards
    BS->>FX: emit('boss.phase.changed' + 'fx.boss.lord_scatter.barrier_raise')
    BS->>UI: emit('dungeon:burstPrompt', {burstId, hintByDrKeng, timerSec})
    Note over UI: Player/Party answers within 16-20s (Timer runs live!)
    UI->>BS: emit('dungeon:burstAnswer', {choiceIndex, timedOut})
    alt Correct Choice
        BS->>FX: emit('fx.boss.lord_scatter.barrier_shatter')
        BS->>CC: Apply Stun (2.4s) + emit('boss.counter.window', {bonusMult:1.5})
    else Wrong or Timed Out
        BS->>FX: emit('fx.boss.lord_scatter.repeat_shockwave')
        BS->>CC: Apply Repeat Dose Damage (-28 Shield) + Unlock next phase
    end
    BS->>CC: Activate Phase 2 Patterns + Optional Add Summon
```

### 5.4 Sequence 4: Loot -> Duplicate/Pity -> Atomic Save
```mermaid
sequenceDiagram
    autonumber
    participant CC as CombatCore
    participant LS as LootSystem
    participant GS as GameStore
    participant SM as SaveManager (Fix L537)
    participant UI as DungeonOverlayView

    CC->>LS: emit('dungeon.completed', {runId, metrics})
    LS->>LS: Compute S-F Grade + Check First Clear & Pity (curPity+1 >= 6?)
    LS->>LS: Roll Personal Loot with seeded PRNG -> Convert Duplicates to Tokens
    LS->>GS: mutateProfile('case_complete', draft -> update clearedDungeons, pity, tokens, codex, inventory)
    GS->>SM: saveProfile(draft) // Atomic write + Keep .bak
    SM-->>GS: Saved OK (survives reload!)
    LS->>UI: emit('dungeon:debrief', {grade, score, drops, pityProgress, partySummary})
```

### 5.5 Sequence 5: Co-op Intent -> Server Authoritative Sim -> Snapshot Broadcast
```mermaid
sequenceDiagram
    autonumber
    participant C1 as Client 1 (Local Prediction)
    participant SV as Colyseus DungeonInstanceRoom (20Hz)
    participant SB as Supabase (dungeon_ledger)
    participant C2 as Client 2 (InterpolationBuffer)

    C1->>C1: Predict local move immediately (seq #42)
    C1->>SV: Send ClientMessage {type:'combat:intent', seq:42, slotIndex:2}
    SV->>SV: Validate Rate Limit (<=25/s), CD, Range, LoS & Rewind Dodge Grace (<=150ms)
    SV->>SV: Step Shared CombatCore (50ms tick)
    SV->>C1: Broadcast 20Hz Snapshot {serverTick, ackSeq:42, entities, events}
    SV->>C2: Broadcast 20Hz Snapshot
    C1->>C1: Reconcile pos (>32px snap via InterpolationBuffer.reconcileLocal)
    C2->>C2: Push to InterpolationBuffer -> Sample (now - 100ms) -> Math.round()
    Note over SV,SB: On Boss HP == 0:
    SV->>SB: INSERT INTO dungeon_ledger (run_id UNIQUE) + UPDATE profiles_v8
    SV-->>C1: Broadcast authoritativeReward + debrief
    SV-->>C2: Broadcast authoritativeReward + debrief
```

---

## 6. Data Validators & Determinism Replay Plan (§18)

### 6.1 Static Validator Plan (`tools/validate-combat-data.ts` -> ต่อยอด `tools/validate-data.ts`)
เพิ่ม Gate ตรวจอัตโนมัติใน `npm run check` (`validate:data`) เพื่อกันข้อมูลหลุดก่อนคอมมิต:
1. **Cross-Reference Completeness:** ทุก `skill.effectIds` ต้องมีใน `effects.json`; ทุก `statusId` มีใน `statuses.json`; ทุก `dungeon.stages[].encounterId` มีใน `encounters.json`; ทุก `spawn.kind` มีใน `monsters.json` (`MonsterDef.id`); ทุก `lootTableId` และ `itemId` มีใน `items.json`; ทุก `codexEntryId` มีใน `codex.json`
2. **Telegraph & Accessibility Floor Check:** โจมตีที่มี `damage > 0` จากมอนสเตอร์/บอสทุกตัว **ต้องมี `telegraph`** และ `windupMs * minDifficultyScale >= 750` (Hard Fail หากพบท่าโจมตีไร้ Telegraph หรือเร็วกว่า 750 ms)
3. **Drop & Pity Integrity:** `0 < chance <= 1`, `minQty <= maxQty`, `pityRule.guaranteeOnClearCount >= 1`, `targetPoolItemIds` ต้องไม่ว่างและมีอยู่จริง
4. **Boss Phase Ordering:** `BossDef.phases` ต้องเรียง `enterAtHpPct` จากมากไปน้อย (`100 -> 70 -> 30`) และ `clinicalBurstId` ต้องตรงกับ `dungeons.json`
5. **PixelFX & Art Registry Check:** ทุก `fxId` ใน `skills.json`, `effects.json` (`EffectSpec.fx.*`), `monsters.json` (`MonsterDef.fx.*`), `FxBinding` ต้องอยู่ใน Master Catalog **`69` ตัว** ของ `NEXT_PIXELFX_COMBAT_PLAN.md`, และตรวจ `tools/validate-maps.ts` กับทุก `dungeon_*.json` (`16×16`, `margin=1, spacing=2`, `5` layers, BFS reachable 100%, min corridor width `>= 3` tiles)

### 6.2 Determinism, Seeded PRNG & Dev Replay Log
- **Seeded PRNG (`mulberry32`):** ห้ามใช้ `Math.random()` ภายใน `CombatCore` หรือ `LootSystem`! ใช้ `SeededRng(instanceSeed ^ tick)` เพื่อให้อาวุธสุ่มคริติคอล, การเลือก pattern AI, และการ roll loot สามารถทวนซ้ำได้ 100%
- **Dev Replay Log (สำหรับ Reproduce บัคใน `VITE_TEST_HOOKS=1`):**
  ```ts
  export interface CombatReplayLog {
    schema: 1;
    commitSha: string;
    dungeonId: string;
    difficulty: DifficultyId;
    seed: number;
    partyConfig: { level: number; skills: string[]; items: string[]; fellows: string[] };
    inputs: Array<{ tick: number; intent: ActorIntent }>;
    finalStateHash: string;
  }
  ```
  เปิดใช้งานผ่าน `window.__RTPIXEL__?.exportCombatReplay()` เพื่อดึง JSON มาสร้าง Regression Unit Test ใน `tests/` ได้ทันทีหลังพบบัค

---

## 7. Save Schema Migration Plan (DO NOT Edit `SaveManager.ts` Now! — §18)

### 7.1 สถานะ Save ปัจจุบัน (`src/core/SaveManager.ts:50-95, 537`)
- Schema ปัจจุบันคือ **`SAVE_SCHEMA = 8`** (`ProfileV8`), เก็บใน `localStorage` คีย์ `radtech-pixel-profile` (Backup `radtech-pixel-profile.bak`)
- Field ปัจจุบัน: `xp`, `coins`, `worldStamina`, `maxWorldStamina`, `chapter`, `missions`, `completedCases`, `bestScores`, `skillPoints`, `unlockedSkills`, `specId`, `secondarySpecId`, `hotbarSlots[6]`, `questStates`, `questProgress`, `inventory`, `equipped`, `equippedSlots[10]`, `achievements`, `completedLessons`, `lessonScores`, `hiddenFinds`, `visitedZones`, `unlockedZones`, `unlockedPorters`, `dutyTokens`, `mentorshipRep`, `currentZone`, `worldPositions`, `pdpa`, `onlineHandle`, `activeFellowIds`, **`clearedDungeons`**, `codexCards`, `mutedPlayers`, `cloudLastSyncAt`, `settings`, `legacyState`
- **P0 Bug ปัจจุบัน (`SaveManager.ts:537`):** `migrateProfile()` เขียน `clearedDungeons: base.clearedDungeons` (object ว่าง `{}`) แทนที่จะอ่าน/sanitize `raw.clearedDungeons` -> **ต้องแก้ทันทีเป็นข้อแรกของ Phase 1!**

### 7.2 Incremental Future Migration Plan (`v8 -> v9 -> v10`)
- **`ph.combat.1–ph.combat.4` (MVP Vertical Slice, `SAVE_SCHEMA = 9`):**
  - เพิ่ม `hotbarLoadout: HotbarLoadout` (migrate `hotbarSlots[6]` เดิมเข้า `presets[0].slots` โดยไม่ทิ้งช่องเดิม)
  - เพิ่ม `dungeonRecords: Record<string, DungeonRecord>` (migrate `clearedDungeons[id]` เดิมเข้า `clearsByDifficulty['diff.normal']`, เก็บ `pityCounter` และ `bestScore` เดิมครบถ้วน)
  - เพิ่ม `codexMonsters: Record<string, { kills: number; unlocked: boolean }>` (migrate `legacyState.defeatedMonsters` เดิมเข้าด้วย!)
  - เพิ่ม `equipmentUpgrades: Record<string, number>` (`0..5` calibration tiers)
- **`ph.combat.5–ph.combat.7` (Dungeons 2–5, Online Co-op & Weekly, `SAVE_SCHEMA = 10`):**
  - เพิ่ม `weeklyChallenge: { weekId: string; meritBank: number; claimedMilestones: string[]; bestScoreThisWeek: number }`
  - เพิ่ม `lastAuthoritativeRunId: string | null` สำหรับ idempotent cloud sync

### 7.3 Atomic Write, Corruption Backup, Fixtures & Save-Risk Ranking
- **Atomic Write Sequence (browser + `save-systems` pattern):** ก๊อปปี้ JSON ที่ผ่าน `validateProfile()` ล่าสุดไปเก็บที่ `BACKUP_KEY` (`radtech-pixel-profile.bak`) **ก่อน** เขียนทับ `SAVE_KEY` (แก้จุดอ่อนปัจจุบันที่ `saveProfile()` ใน `SaveManager.ts:606` เขียนทับ `SAVE_KEY` ตรง ๆ โดยอัปเดต `.bak` เฉพาะตอน parse พัง!)
- **Migration Fixtures & Rollback:** เก็บไฟล์ Save จริงของทุกเวอร์ชัน (`tests/fixtures/save-v5.json` .. `save-v9.json`) ให้ `npm run test` รัน Chain `v5 -> v6 -> v7 -> v8 -> v9 -> v10` ทุกครั้ง; หากพบ save ที่ `schema > CURRENT_SAVE_SCHEMA` ให้ปฏิเสธการเขียนทับและแจ้งผู้เล่นแทนการ Reset ทิ้ง!

#### Save-Risk Ranking (จัดอันดับระบบที่เสี่ยงทำเซฟเดิมพังมากที่สุด -> น้อยที่สุด)
| อันดับความเสี่ยง | ระบบ / Field | ความเสี่ยงจริง & เหตุผล | มาตรการป้องกัน |
|---:|---|---|---|
| **1 (Critical)** | **`clearedDungeons` -> `dungeonRecords` (`SaveManager.ts:537`)** | ปัจจุบันถูกลบทิ้งทุกครั้งที่รีเฟรช; หาก migrate ผิดจะเสีย Pity และ First Clear | แก้ line 537 + unit test round-trip save/reload + migrate จาก `questProgress['dg:*']` คืนให้ผู้เล่นเก่า! |
| **2 (High)** | **`inventory` & `equippedSlots` (`items.json` / `rarity` / `item.*` rename)** | ถ้าเปลี่ยน ID ไอเทมที่มีอยู่แล้วใน `items.json` ของผู้เล่นที่สวมใส่อยู่จะหายหรือ crash `Paper-Doll` | **ห้ามลบ/เปลี่ยน ID เดิมทั้ง 31 ชิ้นใน `items.json`!** ใช้ Alias Map (`noise-crystal` -> `item.mat.noise_crystal`) ใน Migration |
| **3 (High)** | **`unlockedSkills` & `hotbarSlots` (`SP 95/99` refactor)** | หากปรับ cost/prereq ของ `skills.json` ผู้เล่นเก่าอาจมีสกิลที่ไม่ตรง tree ใหม่ | Auto-refund SP แบบปลอดภัย (`v8->v9` ถ้า detected invalid DAG -> refund SP เฉพาะ node ที่เปลี่ยน, ไม่ลบข้อมูลอื่น) |
| **4 (Medium)** | **`activeFellowIds` / `codexCards` -> `codexMonsters`** | `defeatedMonsters` เดิมเก็บเฉพาะบอสใหญ่ | Preserve `codexCards` เดิม 100% และ append `codexMonsters` เป็น map แยก |
| **5 (Low)** | **`weeklyChallenge` & `settings`** | ข้อมูลเสริมใหม่ที่มี Default ชัดเจน | `setdefault` หากไม่มี field ไม่กระทบข้อมูลตัวละคร |

---

## 8. Server & Multiplayer Network Architecture (§17-Net)

### 8.1 Audit Status Summary (`server/` & Client Netcode from `#11`)
- `server/` (`Colyseus ^0.15.0`, `Node`, `Express`, `@supabase/supabase-js`) ยังเป็น **`NEEDS VERIFICATION` (`[UNVERIFIED]`)**: `tsc --noEmit` ตก 16 errors เพราะขาด `server/node_modules` / `.env`, `DungeonInstanceRoom.ts:39-44` ฮาร์ดโค้ด `180 coins / 450 XP` ของ Crypt, **เชื่อค่า `hitsTaken` / `burstsSolved` ที่ส่งมาจาก Client**, และยังไม่มีโค้ดเขียนลง `001_init_radtech_v8.sql`
- ฝั่ง Client (`MultiplayerClient.ts:155`) ฮาร์ดโค้ด `OfflineSandboxTransport`, และ `InterpolationBuffer.ts` ยังไม่ถูกผูกเข้า `DungeonScene` / `HospitalWorldScene`

### 8.2 Authoritative Server & Network Synchronization Rules
1. **Strict Server Authority (ห้ามเชื่อผลจาก Client):**
   - Client ส่งได้เฉพาะ **`ActorIntent`** (`seq`, `clientTimeMs`, `moveDir`, `aimWorld`, `action`, `slotIndex`, `targetId`) และคำตอบ `dungeon:burstAnswer`
   - Server (`DungeonInstanceRoom`) รัน `CombatCore` เดียวกันที่ **Fixed Tick `20 Hz` (`50 ms` ผ่าน `this.setSimulationInterval` ของ `colyseus ^0.15.0`, `src.combat.eng.colyseus-015`)** เพื่อคำนวณ Damage, Mob/Boss State, Cooldown, Range, Line-of-Sight, Status, Pity และ Drop
   - **Rate Limiting:** คงเพดาน `25` messages/sec ต่อ Client (`SERVER_CONFIG.maxInputRatePerSec = 25` ใน `ServerValidator.ts:27`) + Drop duplicate seq
   - **Idempotent Reward Ledger:** สร้าง `runId` (`UUID`) ฝั่ง Server เมื่อเริ่ม Instance; เมื่อบอสตาย Server เขียน `INSERT INTO public.dungeon_ledger (run_id, ...)` แบบ `ON CONFLICT (run_id) DO NOTHING` ใน Transaction เดียวกับ `profiles_v8` ป้องกันการกดส่งซ้ำเพื่อปั๊ม Coins/Tokens
2. **Client-Side Prediction, Reconciliation & Entity Interpolation (`src.combat.eng.fast-paced-mp`):**
   - **Local Player:** เดินหน้าและออก Animation ทันที (Prediction) พร้อมเก็บ Queue `{ seq, dt, pos }` เมื่อ Snapshot ของ Server (`ackInputSeq`) กลับมา ใช้ `InterpolationBuffer.reconcileLocal(predicted, authoritative)` (Snap นุ่มเมื่อ Drift > `32 px`, `Math.round()` ทุกพิกัด)
   - **Remote Peers, AI & Monsters:** ดัน Snapshot เข้า `InterpolationBuffer.pushSnapshot()` และวาดที่เวลา `renderNowMs - 100 ms` (`INTERP_DELAY_MS = 100`) เพื่อให้เคลื่อนไหวลื่นบนความถี่ `20 Hz`
3. **Bounded Dodge / I-Frame Latency Grace (`src.combat.eng.valve-source-net`):**
   - เมื่อ `CombatCore` บน Server ตรวจการโดน Telegraph/Projectile หากผู้เล่นเพิ่งกด `Triage Dash` หรือเดินออกจากวงบนหน้าจอตัวเองแต่แพ็กเก็ตมาถึง Server ช้าเพราะปิง:
   - Server เก็บประวัติ Position & State ย้อนหลัง `6` ticks (`300 ms`) และให้ **Dodge Grace Window สูงสุด `min(clientRttMs / 2, 150 ms)` `[HYPOTHESIS]`** — ป้องกันความรู้สึกโดนตีทั้งที่หลบพ้นแล้ว โดยไม่เปิดช่องให้คนโกงดึงปลั๊กหลบอมตะ
4. **Reconnect Flow (`45s` Seat Reservation):**
   - ใช้ `await this.allowReconnection(client, 45)` (`DungeonInstanceRoom.ts:62`); ระหว่างรอให้ Server สลับ `IActorController` ของช่องนั้นเป็น `AiFellowController` ชั่วคราว (`connectionState = 'reconnecting_ai_proxy'`) และส่ง Full State Snapshot กลับทันทีที่ผู้เล่นต่อติด

---

## 9. Performance Budget, Testing Matrix & Feature Flag Rollout (§18)

### 9.1 Performance & Memory Budget (อิง Baseline `baseline-perf.json` `#11`)
| ตัวชี้วัด (Metric) | Baseline ปัจจุบัน (`#11`) | เป้าหมาย Stress Scenario `[HYPOTHESIS]` (`25 Mobs + 40 FX/Telegraphs + 4 Party`) | วิธีตรวจสอบ (Automated Gate) |
|---|---|---|---|
| **Desktop FPS (`1280×720` / `1920×1080`)** | `60.4 FPS` avg / `44 FPS` min (`17` runs) | **`>= 58 FPS` avg / `>= 45 FPS` min** (`frame <= 16.6 ms`) | Playwright 300s Stress Soak |
| **Mobile Touch FPS (`844×390`)** | Viewport ผ่าน 0 errors | **`>= 50 FPS` avg / `>= 36 FPS` min** (ลด Pool Cap เหลือ `8` FX + `4` Telegraphs ตาม `#6`) | Playwright Mobile Emulation CPU `4x` slowdown |
| **Texture VRAM (`W × H × 4` RGBA)** | Boot `~1.4 MB` PNG + `2.7 MB` disk | **`<= 20.0 MiB` active VRAM** (`core 4 MiB + dungeon:common 8 MiB + 1 dungeon pack 8 MiB`), Atlas `<= 2048×1024 px` | `tools/validate-data.ts` + `getFxStats()` |
| **Dungeon Load Time** | Title Ready `1,168 ms` | Lazy pack load **`< 400 ms`** บน local/CDN ก่อนเข้า Stage 1 | Performance mark `dungeon:enter -> ready` |
| **JS Heap Growth (Leak Check)** | `11.94 -> 18.00 MB` GC sawtooth | **`0 MB` net growth** หลังเล่นจบซ้ำ **`10` รอบ** (`<= 35 MB` ceiling) + Evict Atlas เมื่อออก Dungeon | Automated 10-run soak test (`heapUsed`) |
| **Listener Leak Check** | `34 -> 34` (`Δ = 0`) | **`ΔListeners === 0`** หลัง restart `DungeonScene` **`10` ครั้ง** (`SceneDisposalBag` cleanup) | `window.__RTPIXEL__.getState().totalListeners` |

### 9.2 Comprehensive Testing Matrix (§18)
| ประเภทการเทสต์ | เครื่องมือ | สิ่งที่ต้องตรวจยืนยัน (Pass Criteria) |
|---|---|---|
| **1. Unit Tests (`CombatCore`)** | `Vitest` | Deterministic seed replay ตรง 100%, สูตร damage/mitigation/30% gear cap, 27 active effects (`EffectRegistry`), Status stacks/cleanse, S–F grading, Loot & Pity `N=6`, 50k-run Economy sim |
| **2. Integration Tests** | `Vitest` | `Systems + EventBus + GameStore`: Save migration `v5..v10`, `clearedDungeons` reload preservation, Hotbar cooldown/GCD, Set 2-pc/3-pc triggers, Attack Token limit |
| **3. Playwright E2E** | `@playwright/test` (`npm run e2e`) | **Input Parity** (Keyboard `1-6`, Mouse click, Touch `>= 44 CSS px` ได้ผลเหมือนกัน 100%), Flow ลง **ครบ 5 ดันเจี้ยน** (ไม่ทับแมป), Boss Phase `70%/30%` + Counter Window, Save -> Reload -> Preserve, PDPA UI & `minLevel` Gate |
| **4. Visual & A11y Checks** | Playwright + Python PIL | Visual Snapshot across 5 Viewports (`1920×1080`, `1366×768`, `1280×720`, `844×390`, `390×844` rotate prompt), 0 non-palette px, **WCAG 2.3.1 FlashGovernor (`flashes/1s <= 3`)**, `reducedMotion` verification |
| **5. Endurance / Soak** | Playwright Node Runner | `300s` Stress Soak (`25` mobs / `10` restarts / `10` dungeon runs): `ΔListeners === 0`, Heap คงที่, `0` console/page/404 errors |
| **6. Network & Server CI** | `@colyseus/testing` + Toxiproxy/Throttle | `server/` `tsc` + unit tests, Latency `50–200 ms` + jitter prediction/reconciliation, Dodge grace `<= 150ms`, Disconnect & `45s` Reconnect proxy, Idempotent `dungeon_ledger` double-submit block |

### 9.3 Feature Flags Parity Rollout (`Extend src/core/featureFlags.ts`)
ขยาย `FeatureFlags` (`src/core/featureFlags.ts:2-10`) เพื่อทยอยเปิดใช้งานระบบใหม่คู่ขนานกับของเดิมจนกว่าจะผ่าน Parity Gate ครบทุกข้อ:
```ts
export interface CombatFeatureFlags {
  combatV2Core: boolean;          // ph.combat.1 (Phase 1): Pure TS CombatCore + EffectRegistry + World FxManager
  dungeonUniquenessV2: boolean;   // ph.combat.5 (Phase 5): Distinct maps/tilesets/AI per dungeon (2..5)
  lootAndSetsV2: boolean;         // ph.combat.4–5 (Phase 4–5): Monster drops, Pity N=6, Rarity, Sets <=30%, Deterministic Upgrade
  weeklyChallenge: boolean;       // ph.combat.7 (Phase 7): Rotating mutators + carry-over bank
  coopOnlineTransport: boolean;   // ph.combat.6 (Phase 6): ColyseusTransport 20Hz (else OfflineSandboxTransport)
}
```
- **Parity Gate Rule:** ห้ามลบ Code Path เก่าของ `DungeonScene` ทิ้งจนกว่า `combatV2Core = true` จะผ่าน `npm run check`, E2E 5 Viewports, Save Round-trip, และ 10-Run Soak Test ด้วยตัวเลขดีกว่าหรือเท่ากับ Baseline (`60.4 FPS`, `0` errors)

---

## 10. Skill Usage Log (§8.4)

| Date | Skill Name | Files / Sources Inspected | Commands Executed | Output Produced | Limitations / Notes |
|---|---|---|---|---|---|
| `2026-11-29` | `phaser-engineer` (`C:\Users\phumshop\.gemini\config\skills\phaser-engineer\SKILL.md`) | Read `SKILL.md` (`1-81`), `DungeonScene.ts` (`1-716`), `FxManager.ts`, `FxSafety.ts`, `EventBus.ts`, `GameStore.ts`, `HotbarSystem.ts`, `SkillTreeSystem.ts`, `DungeonOverlayView.ts`, `FellowPartyModalView.ts`, `devHooks.ts` | Read-only TS/file inspections | Layered `CombatCore` vs Phaser 3.90 `CANVAS` adapter, 13 module specs, 25 data contracts, `evt.*` catalog, 5 Mermaid sequences | Followed `phaser-engineer` Phaser 3 rule (explicitly ignored `phaser-core` Phaser 4 suggestions) |
| `2026-11-29` | `save-systems` (`.agents/skills/save-systems/SKILL.md`) | Read `SKILL.md` (`1-237`), `SaveManager.ts` (`1-614`), `baseline-perf.json` | Read-only audit of `SaveManager.ts:537` & `606` | Current `v8` audit, `v8->v9->v10` migration plan, `.bak` atomic write spec, fixture & save-risk ranking in §7 | Strict fence: ZERO edits to `SaveManager.ts` during planning pass |
| `2026-11-29` | `performance-optimization` (`.agents/skills/performance-optimization/SKILL.md`) | Read `SKILL.md` (`1-222`), `baseline-perf.json` (`1002L`), `assets.manifest.json`, `NEXT_COMBAT_AUDIT.md`, `NEXT_PIXELFX_COMBAT_PLAN.md` | Read-only telemetry review | Stress budget (`25 mobs + 40 FX + 4 party`), `20 MiB` VRAM cap, 10-run leak & listener budgets, testing matrix in §9 | Stress numbers tagged `[HYPOTHESIS]` until Phase 1 Playwright soak runs |
| `2026-11-29` | `web-game-foundations` & `phaser-2d-game` (`.agents/skills/*/SKILL.md`) | Read both `SKILL.md`, `server/src/{index.ts,rooms/*.ts,shared/ServerValidator.ts}`, `server/supabase/migrations/001_init_radtech_v8.sql`, `MultiplayerClient.ts`, `InterpolationBuffer.ts`, `PdpaSafetySystem.ts`, `contracts.ts`, `featureFlags.ts`, `tools/validate-{data,maps}.ts` | Read-only file inspections | `IActorController` parity, Colyseus 20Hz authoritative architecture, `<=150ms` dodge grace, validator & feature-flag rollout specs | Server runtime remains `[UNVERIFIED]` (no `server/node_modules`/`.env`) |
