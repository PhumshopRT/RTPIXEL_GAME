# RADTECH PIXEL — Action Combat & Skill Systems Design (`docs/NEXT_COMBAT_DESIGN.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-29
- **Commit SHA:** `bc4c2b5be431d38476c68f338da40fd0f042be74b7a` (`branch: plan/combat-dungeon`)

> [!IMPORTANT]
> **Clinical & Simulation Safety Disclaimer:** **"เกมนี้เป็น simulation เพื่อการเรียนรู้ ไม่ใช่ clinical protocol"** (`SIMULATION ONLY · NOT FOR DIAGNOSIS OR CLINICAL USE`) — ระบบการต่อสู้ สกิล ไอเทม ค่าตัวเลข (`TTK`, `Damage`, `Shield`, `ALARA Gauge`) และบทสรุปวิชาชีพทั้งหมดในเอกสารนี้มีไว้เพื่อการเรียนรู้หลักรังสีเทคนิคเท่านั้น ห้ามนำไปใช้ตั้งค่าเครื่องหรือวางแผนรักษาผู้ป่วยจริง และห้ามอ้างอิงข้อมูลวิชาชีพโดยไม่มี `src.*` / `src.combat.*` หรือ `cr.*` / `cr.combat.*` กำกับ

---

## สรุป (Executive Summary)
1. **ต่อยอดบนรากฐานเดิม ไม่สร้างเกมใหม่ (`Extend Before Rebuild`):** ออกแบบเพื่อยกระดับ `DungeonScene.ts`, `HotbarSystem.ts`, `SkillTreeSystem.ts` (`76` nodes ใน `src/data/skills.json`), `EquipmentSystem.ts`, `FellowSystem.ts`, `FxManager.ts`, และ `UIScene.ts` ให้เป็น **Action-Tactical Hybrid Combat** โดยแยก **Combat Simulation (`CombatCore`)** เป็น Pure TypeScript แชร์ได้ทั้ง Offline Client และ Colyseus Server (`Phaser.CANVAS`, `1280×720`, `DUNGEON_ZOOM=3`, `UIScene zoom=1`)
2. **แก้คอขวด P0 จาก Audit (`#11`):** (a) แทนที่ `.includes('calm'|'heart'|'shield'|'alara')` ใน `DungeonScene.ts:398-406` ด้วย **`EffectSpec` + `SkillEffectExecutor`**, (b) รวม Input คีย์บอร์ด (`Digit1..6`/`Numpad1..6`), เมาส์, และ Touch เข้าสู่ Intent เดียวกัน (`useSlot(i)` แก้ `UIScene.ts:619`), (c) แก้ Touch Hotbar จาก `23.8 CSS px` ให้เป็นปุ่ม `≥ 44 CSS px` บน `844×390`, (d) เชื่อม `15` Passive CT/MRI/RT ที่ไม่มีผล และแก้ `respecSkills` (`Lv > 25`) รวมถึง `KeyP` lock (`InputManager.ts:57`)
3. **Hybrid Control + 7-Beat Combat Feel:** เลือกรูปแบบควบคุม **Hybrid** (`WASD/Virtual Joystick + Soft Auto-Target + Tab/Click/Tap Target Lock + Directional/Area Aim Assist`) พร้อม Basic 3-hit chain, Evasive Dash (`i-frames` 250ms, 2 charges), Boss Counter Window, และ **Skill Feel Sheet ครบทั้ง `27` Active Skills** ที่จับคู่ 1:1 กับ `69` `fx.*` IDs ใน `#6` (`docs/NEXT_PIXELFX_COMBAT_PLAN.md`)
4. **Combat Math, ALARA Gauge & Resource:** สร้างระบบ Stat แบบ **Base + Single `ModifierStack` (`Equipment + Set + Passive + Buff`)**, สูตร Ratio Defense (`K/(K+Def)`), Seeded PRNG (`±8%`), Diminishing Returns สำหรับ CC, Poise/Break Gauge, เลขความเสียหายบนจอไม่เกิน `4` หลัก (`≤ 9,999`), และ **ALARA Focus + Ultimate Gauge** ที่เติมจากการหลบ/ตีจุดอ่อน/Break/ช่วยทีม (ไม่สอนให้ "ใช้รังสีมากขึ้น = แรงขึ้น")
5. **76-Node Skill Tree Reconciliation & Fantasy vs Reality:** ตรวจนับ `skills.json` จริง (`76` nodes = `49 passive_ux` + `27 active_dungeon`, ต้นทุนรวม **`95 SP`** เทียบกับ **`99 SP`** ที่หาได้จริงใน `GameStore.ts:125` + `quests.json:68`), กำหนดตัวตน **5 Modality Kits** (แยก RT vs PET/NM ชัดเจนบนแท็บและชุดสกิล), 6-Slot Hotbar + Loadout Presets, และตาราง **Fantasy vs Reality ครบทุกสกิล/มอนสเตอร์/กลไก** (ไม่มีคำว่า `"ยิงรังสีใส่"`, ไม่มี Trefoil projectile)

## สมมติฐาน (Assumptions)
1. **UI Stack Lock:** จากการตรวจสอบ `index.html`, `src/main.ts`, `src/scenes/UIScene.ts`, `src/ui/modals/*.ts` ยืนยันว่าเกมปัจจุบันใช้ **Phaser 3.90.0 (`Phaser.CANVAS`, `UIScene zoom=1`) + `createNineSlicePanel` + `createThaiText` (`Noto Sans Thai` + `Silkscreen` SIL OFL 1.1)** สำหรับ HUD, Hotbar และ Modal ทั้งหมด (มีเพียง `#rotate-prompt` ใน DOM) จึงออกแบบ Combat UI ให้ต่อยอดบน `UIScene` เดิมโดยไม่ย้ายทั้งระบบไป HTML DOM
2. **Art Identity Lock (`#5`):** งานภาพและ UI ทั้งหมดล็อกอยู่ใน Master Palette **`51` tokens** (`art/palette/radtech.palette.json`), ขอบ `1px #141A33`, Integer Scale (`scale = 1|2`), Segmented Start/Mid/End Beams (ห้าม `.setRotation`), และ WCAG 2.3.1 `FlashGovernor <= 3 flashes/s`
3. **Phase Scope:** Phase 1 ถึง **MVP (`dungeon.scatter_crypt` + Common + X-Ray Kits + Basic/Dash/Hotbar)** เขียนแบบ **Implement-Ready** ครบทุก ID, สูตร, Timings และ `EffectSpec`; ส่วนระบบ/สกิลของ ดันเจี้ยน 2–5 และ 4-Player Co-op/Endgame Ultimates มีโครงสร้างและช่วงตัวเลขครบพร้อมป้าย `[LATER-DETAIL]`; ค่าที่ยังไม่ได้รัน Playtest/Bot Sim จริงติดป้าย `[HYPOTHESIS]`

## การตัดสินใจหลัก (Key Decisions)
เชื่อมโยงไปยัง `docs/NEXT_COMBAT_DECISIONS.md` (และฐานเดิม `docs/NEXT_DECISION_LOG.md`):
- **Hybrid Real-time + Tactical Clinical Burst (`dec.08`):** เดินหลบ-โจมตีแบบ Real-time คู่กับ Boss Clinical Barrier ที่ต้องใช้ความรู้วิชาชีพทำลายเกราะ
- **Data-Driven `EffectSpec` + Unified Intent (`dec.combat.01`):** ใช้ลำดับ Refactor `R1–R4` — ยกเลิก `.includes()`, รวม Keyboard/Mouse/Touch ผ่าน `useSlot(i)`, และแยก Pure-TS `CombatCore` ออกจาก Scene
- **Hybrid Targeting & `±22°` Aim Assist (`dec.combat.02`):** ใช้ `WASD`/Joystick + Soft Auto-Target (`260px`) + `Tab`/`Q`/Click Lock (`420px`) + Touch Aim Assist (`±22°`)
- **Action Loops, Resource & Client Hit-Stop (`dec.combat.03`):** Basic 3-Hit Chain + Dash แยก (`2 charges`, `250ms` i-frame, bypass GCD) + Per-skill Cooldown, GCD `600ms`, ALARA Focus & Skill-Earned Ultimate Gauge (Hit-stop ชะงักเฉพาะ Sprite Client `40–120ms`, ไม่หยุด Fixed Sim `20Hz`)
- **76-Node Skill Tree & Single Modifier Aggregator (`dec.combat.06`):** แยก `27` Active → `EffectSpec[]` และ `49` Passive → `ModifierAggregator` จุดเดียว พร้อมแก้ `15` dead passives และ `Lv>25` respec
- **World `FxManager` & WCAG 2.3.1 Guard (`dec.combat.08`):** แยก `FxManager` ต่อ Scene, จับคู่ `69 fx.*`, และจำกัดแฟลชรวมผ่าน `FlashGovernor ≤3/s`
- **ALARA Guardrails & Naming Reconciliation (`dec.combat.17`, `cr.combat.*`):** คง ID เดิมใน JSON (`rt-bragg-convergence`, `rt-tungsten-wall`, `mri-gauss-shield`, `items.json` `31` ชิ้น) เพื่อรักษาเซฟ แต่ปรับ Display/Tooltip ตาม `cr.combat.01`, `03`, `07`, `08` (อ้างอิง `#14` `docs/next/combat/evidence/research-sources.md`)

## คำถามที่ค้าง (Open Questions)
1. **SP Budget Rebalance (`95 SP` Cost vs `99 SP` Obtainable):** ยอมรับการอัปครบ 100% หรือจะปรับ Cost/Cap ใน Phase 2/4 (เช่น ลด Free SP หรือเพิ่มระดับอัปเลเวล 1–3 ของโหนดเพื่อคงคุณค่าของการเลือกสายตาม `NEXT_SKILL_TREE.md`)?
2. **แยกแท็บ `NucMed` ออกจาก `rt`:** `skills.json` ปัจจุบันรวมสกิล `nuc-*` (5 โหนด) ไว้ใน `treeTab: "rt"` — จะแยกแท็บ `nuc` อิสระใน Phase 6 พร้อมย้าย 5 โหนดนี้ (คง ID เดิม) เพื่อแสดง 5 Modality Kits เต็มตัวหรือไม่?
3. **ALARA Calibration Target in Combat (`cr.combat.04`):** ในระดับ Master ควรให้ Ultimate เฉพาะทางต้องพึ่งเงื่อนไข ALARA Gauge ≥ 50% หรือปล่อยให้กดได้ทันทีที่ Ultimate Gauge เต็ม 100?

---

## 1. Extend Before Rebuild — การประเมินระบบเดิม (§4)

| ระบบเดิมใน Repo | 1. มีแล้วหรือยัง | 2. ใช้งานได้จริงไหม | 3. แค่ UI หรือ Logic ทำงานด้วย | 4. ลง Save หรือไม่ | 5. เชื่อม Quest/Progression ไหม | การตัดสินใจ (`Tag` + หลักฐาน) |
|---|---|---|---|---|---|---|
| **Dungeon Combat Loop** (`src/scenes/DungeonScene.ts`, `DungeonSystem.ts`) | มีแล้ว (`716L` + `212L`) | เล่นจบได้เฉพาะโครง 4 ห้อง แต่ AI นิ่ง/สกิลเพี้ยน/5 ด่านซ้ำแมป (`#11`) | Logic อยู่รวมใน Scene + `DungeonSystem` คำนวณคะแนน/ดรอป | พัง (`SaveManager.ts:537` ล้าง `clearedDungeons`) | เชื่อม EXP/Coins/Tokens/`q` progress/`defeatedMonsters` | **Refactor + Extend** — แยก `CombatCore` Pure TS ออกจาก `DungeonScene` |
| **Skill Tree** (`SkillTreeSystem.ts`, `src/data/skills.json`) | มีแล้ว (`76` nodes, `286L`) | 25 passive X-Ray ทำงาน; 15 passive CT/MRI/RT ไร้ผล; respec ไม่ล้าง spec (`>Lv.25`) | Logic `canLearn`/`learnSkill`/`getModifiers` ทำงานบางส่วน | ลง Save (`unlockedSkills`, `specId`, `secondarySpecId`, `skillPoints`) | เชื่อม `q3-debrief-skills`, `skill-apprentice`, Lv.25/75 gates | **Refactor + Extend** — เพิ่ม `EffectSpec`, แก้ respec, ต่อ `15` passives |
| **Hotbar 6 ช่อง** (`HotbarSystem.ts`, `UIScene.ts:602-641`) | มีแล้ว (`88L`, 6 slots) | คีย์บอร์ด `1–6` ยิงได้; เมาส์/Touch คลิกแล้วไม่เกิดผล (`UIScene:619`); Touch `23.8px` | `HotbarSystem` มี Logic CD จริง แต่ UI ยิงข้าม EventBus | ลง Save (`hotbarSlots[6]`) | เชื่อม auto-assign ตอนเรียน `learnSkill` (`SkillTreeSystem:158`) | **Refactor UI + Extend Logic** — Unify `useSlot(i)`, GCD, Preset, `44px+` |
| **Equipment** (`EquipmentSystem.ts`, `src/data/items.json`) | มีแล้ว (`178L`, `31` items) | ใส่/ถอด 10 ช่อง + Paper-Doll + `skillPotencyBonus` ทำงานจริง (`#11`) | Logic + UI ทำงานคู่กันสมบูรณ์ (`CharacterGearModalView`) | ลง Save (`equippedSlots`, `inventory`) | เชื่อม Shop, Craft, Codex, Dungeon potency | **Extend** — เพิ่ม Combat Stats (Crit/CDR/Poise), Set Bonuses, Upgrade |
| **PixelFX** (`FxManager.ts`, `FxSafety.ts`) | มีแล้ว (`131L` + `49L`) | `DungeonScene` ไม่มี `FxManager`; FX หลุดไป `UIScene (640,360)`; `FlashGovernor` ไม่เชื่อม | Logic Pool `12` ชิ้นทำงานใน UI/XRay แต่ผิดพิกัดใน Dungeon | ไม่ต้องเซฟ (ยกเว้น `settings.reducedMotion`) | แจ้ง `level_up`/`xray_expose` | **Extend** — per-scene `FxManager`, `69 fx.*` (`#6`), Global `FlashGovernor` |
| **Combat UI & Touch** (`UIScene.ts`, `DungeonOverlayView.ts`, `TouchControls.ts`) | มีแล้ว | Stage/Target/Shield/Debrief ขึ้นได้ แต่ Hardcode `"Scatter Crypt"`, ไม่มี Boss Break/Buffs | `UIScene` zoom=1 รับ `dungeon:hudUpdate` 160ms; Touch `23.8px` | อ่าน `settings` (`locale`, `fontScale`, `reducedMotion`) | แสดง EXP/Level/Tokens/Score | **Extend + Fix** — Dynamic Title, Boss Phase/Break Bar, `844×390` Touch |
| **Input System** (`InputManager.ts`) | มีแล้ว (`201L`) | WASD/Blur ทำงานดี; `KeyP` ทะลุ `locked`, ไม่มี Dodge/Target Lock/Remap | Logic + EventBus ทำงาน | ไม่ลง Save (ไม่มี Rebind table) | — | **Extend + Fix** — Action Map, Buffer `120ms`, Fix `KeyP`, Remap table |

---

## 2. Combat Pillars & 13-Step Combat Loop (§11.1–11.2)

### 2.1 6 Core Pillars (§11.1)
1. **อ่านออกทันที (Readable):** ทุกท่าโจมตีของมอนสเตอร์มี Telegraph รูปทรงชัด (Circle / 90° Cone / Line / Ring) และขอบเขตพิกเซลคมในจังหวะ `DUNGEON_ZOOM=3`
2. **ตอบสนองทันที (Responsive):** Input Buffer `120 ms` (`[HYPOTHESIS]`), Cancel window ช่วง Recovery ท้ายท่าเข้าสู่ Dash ได้ทันที, กด Hotbar ผ่านคีย์บอร์ด/เมาส์/Touch ได้ผลเหมือนกัน 100%
3. **ยุติธรรม (Fair):** ห้ามศัตรูโจมตีทำดาเมจโดยไม่มี Telegraph ล่วงหน้า (`≥ 800–1,200 ms` ตามความยาก) และมีระบบ Attack Token Pool กันการรุมยิงพร้อมกันจนหลบไม่ได้ (`src.combat.eng.doom-attack-tokens`)
4. **มีความหมายเชิงวิชาชีพ (Clinically Meaningful):** สกิลและกลไกบอสผูกตรงกับหลักรังสีเทคนิค (Collimation ลด scatter, Lead/Tungsten ดูดกลืนรังสี, MRI Screening กัน projectile โลหะ, IGRT ป้องกัน OAR) — ไม่ใช่ยิงเวทมนตร์ลอย ๆ
5. **เล่นร่วมกันได้ (Co-op Deterministic):** กฎการคำนวณ ดาเมจ สถานะ AI และ RNG Seed อยู่ใน `CombatCore` Pure TS ที่ Colyseus Server (`20Hz` tick) รันซ้ำได้ตรงกับ Client (`src.combat.eng.fixed-timestep`)
6. **คมระดับพิกเซล (Pixel-Crisp):** สเกลจำนวนเต็ม, ไม่หมุนภาพพิกเซลอิสระ, Hit-flash 1–2 เฟรม, Shake `≤ 2 px`

### 2.2 Combat Loop 13 ขั้นตอน (§11.2) & Pacing
> **Pacing Target `[HYPOTHESIS]`:** ระดับ Normal ใช้ **`12–20 นาที` ต่อรอบ (Run)** และ **`3–5 นาที` ต่อ Stage (4 Stages)** *(หมายเหตุ: ปรับขยายจากค่าเดิม `4–7 นาที` ใน `NEXT_DUNGEON_DESIGN.md` เพื่อรองรับ Combat แท้จริง 4 ห้อง, Boss 2–3 Phases, และการแก้กลไกเฉพาะทาง; วิธี Validate: รัน Headless Simulation + Playtest 10 รอบจับเวลา `elapsedSec` ต่อ Stage และทั้ง Run)*

| ขั้นที่ | ขั้นตอนใน Loop | ผู้เล่นทำอะไร | ระบบ (`CombatCore`) ทำอะไร | Feedback (ภาพ / เสียง / UI) | ไฟล์ / ระบบที่รับผิดชอบ |
|---:|---|---|---|---|---|
| 1 | **Enter Dungeon** | กดเข้าจาก Portal ใน Wing หรือ Party Board (เช็ก `minLevel` + เลือก Difficulty/Loadout) | สร้าง `DungeonInstance` พร้อม `runSeed`, โหลด Lazy Asset Group `dungeon:<id>`, สเกลตาม `partySize` (`1..4`), รีเซ็ต CD & ALARA/Ult Gauge | Fade in `180ms`, Banner ชื่อ Stage 1, Spawn AI Fellows/เพื่อนร่วมทีม | `DungeonScene`, `DungeonSystem`, `FellowSystem`, `ManifestLoader` |
| 2 | **Explore** | เดิน `WASD`/Joystick สำรวจห้อง, หลบ Environmental Hazards (เช่น เส้นเลเซอร์/โซนปนเปื้อน) | อัปเดตตำแหน่ง Grid/Arcade body, ส่ง `world:player-moved`, ปลุกมอนสเตอร์เมื่อเข้า Aggro Radius | Camera follow (`roundPixels: true`), Minimap/Stage indicator, `fx.ui.combat.exclaim_alert` | `DungeonScene`, `InputManager`, `GridPathfinder` |
| 3 | **Encounter Start** | เข้าสู่โซนต่อสู้ / เปิดประตู Chamber | ล็อกประตู Chamber (`chamber_gate`), จอง Attack Token Pool, รัน HFSM AI ของมอนสเตอร์ทุกตัวใน Stage | ประตูปิด + ไฟเตือนเปลี่ยนเป็น `#EF4D65`, HUD แสดงจำนวนศัตรูเหลือ | `CombatCore`, `MonsterAI`, `fx.dungeon.prop.spawn_portal` |
| 4 | **Target Selection** | ให้ Soft Auto-Target เลือกเป้า หรือกด `Tab`/คลิก/แตะเพื่อ Target Lock / Switch | คำนวณ Soft Target (มุมมอง + ระยะใกล้สุด `260px`) หรือรักษา Hard Lock จนกว่าจะหลุดระยะ/ตาย/สลับเป้า | Reticle กรอบมุม `#FFC94A` ใต้เท้าเป้า + Target Frame อัปเดตบน HUD | `TargetingSystem`, `UIScene` |
| 5 | **Attack / Dodge / Skill** | กด Basic 3-hit (`Space`/Click), Dash (`Shift`), หรือ Hotbar 6 ช่อง (`1–6`/Tap) | ตรวจ Input Buffer `120ms`, GCD `600ms`, Cooldown, ชาร์จ, ระยะ, Resource -> จ่าย `EffectSpec` ใน Tick | Wind-up anim, Muzzle/Cast FX (`fx.combat.*`/`fx.skill.*`), Audio cue, Hotbar pulse | `InputManager`, `HotbarSystem`, `SkillEffectExecutor`, `FxManager` |
| 6 | **Monster Reaction** | อ่านปฏิกิริยาเป้า & หลบ Telegraph ของมอนสเตอร์ที่สวนกลับ | หัก HP & Poise ของมอนสเตอร์, ตรวจ Armor/Weakness/Status (`Slow`, `Reveal`, `ArmorCracked`), สั่ง HFSM เข้า Flinch/Stagger/Wind-up | Hit flash `2` frames (`#FFFFFF`/`#FFD447`), Int Knockback, Damage Pop, `fx.telegraph.*` | `CombatCore`, `MonsterAI`, `FxManager`, `FxSafety` |
| 7 | **Clinical Counter / Synergy** | ทำลาย Mimic ด้วย `Reveal`, ล้างดีบัฟด้วย `Cleanse`, หรือหลบ Telegraph เพื่อเก็บ ALARA & Ult Gauge | เติม Ult Gauge (`+8..+15`) และ ALARA Bonus เมื่อ Perfect Dodge (`i-frame` ทับ Hitbox), ปลดสถานะผิดปกติ | ป้าย `ALARA DODGE!`, `COUNTER!`, เสียง `step_ok`, Ult Gauge สว่างเมื่อครบ `100%` | `CombatCore`, `StatusSystem` |
| 8 | **Defeat (Enemy)** | กำจัดมอนสเตอร์จน HP = 0 | ปิดตัวมอนสเตอร์ออกจาก Token Pool, สุ่ม/คำนวณ Drop บนพื้น, อัปเดต Codex Kill Count | `fx.dungeon.prop.enemy_poof`, ตัวเลข XP/Token เด้ง, Codex counter +1 | `CombatCore`, `LootSystem`, `CollectionSystem` |
| 9 | **Stage Loot & Checkpoint** | เดินเก็บ On-Kill Drops / กดเปิด Stage Cache, เช็กผลัดฟื้นตัว | บันทึก Mid-Run Checkpoint (ในหน่วยความจำ Instance), เปิดประตู `chamber_gate` สู่ Stage ถัดไป | `fx.dungeon.loot.coin_pickup`, `fx.dungeon.prop.chamber_gate`, Toast แจ้งทางไปต่อ | `DungeonInstance`, `LootSystem` |
| 10 | **Continue Stage (2 → 3)** | เดินเข้า Stage 2 (Hazard/Mechanic) และ Stage 3 (Mini-Boss 2 Phases) | เปลี่ยน Encounter Table, โหลด Mini-Boss Script (เช่น `boss.fog_wraith`), ปรับ Difficulty Modifiers | Banner ชื่อ Stage 2–3, Mini-Boss Elite/Boss Nameplate | `DungeonScene`, `BossController` |
| 11 | **Boss Encounter (Stage 4)** | สู้บอส 3 Phases: หลบ Signature Telegraphs, ตี Break Gauge, แก้ Tactical Clinical Burst & กด Counter Window | รัน Boss Phase Machine (`P1 100-70%` → `Barrier Burst #1` → `P2 70-30%` → `Barrier Burst #2` → `P3 30-0% + Soft Enrage`), Counter Window stun | Boss Bar (`HP + Phase Ticks + Break Gauge + Enrage`), `fx.boss.*`, `DungeonOverlayView` | `BossController`, `DungeonOverlayView`, `UIScene` |
| 12 | **Clear & Chest Interact** | เดินไปกดเปิด **Treasure Chest จริง (`E`/Click/Tap)** กลางห้องหลังบอสพ่าย | สุ่ม/คำนวณ Drop จาก Pity + ALARA Perfection + Difficulty (`runSeed`), ล็อก Idempotent Clear Ledger | `fx.dungeon.loot.chest_open` + `fx.dungeon.loot.rare_beam` + `fx.ui.combat.confetti` (Grade S) | `DungeonScene`, `DungeonSystem`, `LootSystem` |
| 13 | **Debrief & Save Persist** | ดูคะแนน `S/A/B/C/F`, สถิติ, "ในความจริง", กด Replay หรือกลับ Wing | เขียนลง `SaveManager` (`clearedDungeons` แก้บั๊ก line 537 แล้ว!), Sync Server Ledger, Evict `dungeon:*` textures เมื่อออก | `DungeonOverlayView` Debrief Card + Codex Card unlock toast | `DungeonSystem`, `SaveManager`, `ManifestLoader` |

---

## 3. Control Scheme, Keybinds & Touch Layout (§11.3)

### 3.1 ตารางเปรียบเทียบระบบควบคุม 3 รูปแบบ
| เกณฑ์ประเมิน | (ก) Click-to-Move / Click-to-Attack (Classic MMORPG) | (ข) Action WASD + Mouse Aim (Twin-Stick PC) | (ค) **Hybrid (WASD/Joystick + Soft Auto-Target + Lock + Aim Assist)** ★ |
|---|---|---|---|
| **Keyboard (อย่างเดียว)** | แย่ — เดินไม่ได้ถ้าไม่ใช้เมาส์ | ปานกลาง — ต้องใช้เมาส์เล็งตลอด | **ดีเยี่ยม** — เดิน `WASD`/Arrows, ยิง `Space`, สลับเป้า `Tab`/`Q`, กดสกิล `1–6`, พุ่ง `Shift` จบด้วยคีย์บอร์ดล้วนได้ |
| **Mouse** | ดี — คุ้นเคยบน PC | ดีเยี่ยม — เล็งละเอียด 360° | **ดีเยี่ยม** — คลิก/ชี้เมาส์เล็ง Directional Skill + คลิกเลือก/Lock เป้าหมายหรือกดปุ่ม Attack |
| **Touch (จอสัมผัส)** | ปานกลาง — แตะเดินแล้วสับสนกับปุ่มสกิล | แย่ — ยากมากที่จะลากทั้งเดินและเล็งพร้อมกัน 2 นิ้วแล้วยังกด 6 สกิล | **ดีเยี่ยม** — Joystick ซ้ายคุมเดิน, Soft Auto-Target + Aim Assist ช่วยให้กดสกิลทางขวาได้ทันทีด้วยนิ้วโป้ง |
| **Mobile Landscape (`844×390`)** | ปานกลาง — นิ้วบังกลางจอเวลาแตะเดิน | แย่ — ไม่มีพื้นที่ทำ Twin-Stick + 6 ปุ่ม | **ดีเยี่ยม** — จัด Joystick ซ้ายล่าง และ Cluster Basic/Dash/Target/6 Skills ขวาล่าง `≥ 44 CSS px` เว้นกลางจอว่าง |
| **Accessibility** | ปานกลาง — ต้องคลิกซ้ำถี่ (Repetitive strain) | ต่ำ — บังคับประสาน 2 มือเร็วตลอดเวลา | **ดีเยี่ยม** — มี Soft Auto-Target, Aim Assist, Remap ครบ, เลือก Hold/Toggle ได้ และเล่นมือเดียว/คีย์บอร์ดล้วนได้ |
| **Online Sync (Latency)** | ดี — ส่งพิกัด Waypoint ลด packet | เสี่ยง Desync — มุมเมาส์เปลี่ยนทุกเฟรมและต้องทายกระสุนแม่น | **ดี** — ส่ง Input Vector `20Hz` + Discrete Intent (`targetId` หรือ Quantized Angle `15°`/Vector) + Grace i-frames |
| **Learning Curve** | ปานกลาง — ช้า ไม่เหมือน Action | สูงบนมือถือ | **ต่ำ** — มือใหม่เดินแล้วยิงได้ทันทีด้วย Soft Target, ผู้เล่นเก่งใช้ Aim/Lock เพื่อเพิ่มความแม่นยำ |
| **ความสนุก (Action Feel)** | ต่ำ — หลบ Telegraph วงกลมไม่ทันใจ | สูงมากบน PC | **สูงที่สุดข้ามทุกอุปกรณ์** — หลบเร็วแบบ Action และไม่หงุดหงิดเรื่องเล็งพลาดบนมือถือ |

> **ผู้ชนะ: (ค) Hybrid Control** — เชื่อมต่อตรงกับ `InputManager.getMovementVector()` เดิมของเกม (รองรับ `WASD`, `Arrows`, และ `TouchControls` Joystick อยู่แล้ว) และเพิ่ม Target Lock + Mouse Directional Override + Touch Aim Assist

### 3.2 ตาราง Keybind ใหม่ (ไม่ชนคีย์ลัดเดิม + Remap + Keyboard-Only)
อ้างอิงจากผล Audit `#11` (`InputManager.ts:10-27,57`): ปัจจุบัน `B, C, K, U, L, M, J, P, E, Space, Enter, Esc, 1-6` ถูกใช้แล้ว โดยพบปัญหา `KeyP` ทะลุ `locked` และขาด `Numpad1-6`, `Dodge`, `Target Lock`, `Retreat`:

| Action Intent | Default Key 1 | Default Key 2 / Mouse | Touch Control (`844×390`) | ขอบเขตที่ใช้งาน | การแก้ปัญหาชนกัน / หมายเหตุ |
|---|---|---|---|---|---|
| `move` | `W A S D` | `Arrow Keys` | Virtual Joystick (ซ้ายล่าง) | World / Dungeon | คงเดิม (`InputManager.ts:166`) + Clamp bounds |
| `basic_attack` | `Space` | `Left Click` (Arena) / `F` (Kbd-only alt; ไม่ใช้ `J` เพราะชน Quest Log) | ปุ่มทองใหญ่ **ATK (`60×60 CSS px`)** | Dungeon | **`Space` ใน Dungeon = Basic Attack; นอก Dungeon / หน้า NPC-Chest = `E` Interact!** แยก `interact` ออกจาก `shoot` ชัดเจน |
| `interact` | `E` | `Enter` | ปุ่ม **E · ใช้ (`52×52`)** (ขึ้นเฉพาะเมื่ออยู่ใกล้ Chest/Portal/NPC!) | World / X-Ray / Dungeon | กดเปิดหีบสมบัติ/เข้าประตู Stage โดยไม่เผลอยิง |
| `dodge` | `ShiftLeft` / `ShiftRight` | `Right Click` | ปุ่ม **DASH (`48×48 CSS px`)** | Dungeon | ไม่ชนคีย์เดิม, มี Buffer `120ms` |
| `target_cycle` | `Tab` | `Q` (`e.preventDefault()` บน Tab) | ปุ่ม **TGT (`44×44 CSS px`)** | Dungeon | **`Q` ว่าง 100% ใน `InputManager.ts`!** กดเพื่อ Lock/สลับเป้า, กด `Esc` หรือ `Ctrl+Q` เพื่อปลด Lock |
| `hotbar_1..6` | `Digit1` .. `Digit6` | `Numpad1` .. `Numpad6` + Mouse Click | ปุ่มสกิล 6 ปุ่ม (**`44×44 CSS px`** ขวาล่าง) | World / Dungeon | รวม Event เดียว `combat:useSlot` แก้บั๊กคลิกเมาส์ (`UIScene:619`) และเพิ่ม `Numpad1-6` |
| `boss_counter` | `E` (Context) / `Space` | Click Counter Prompt | ปุ่ม `ATK`/`E` เรืองแสงทอง | Dungeon Boss | ทำงานอัตโนมัติในหน้าต่าง Counter 1.2s ของบอส |
| `menu_*` (`B,C,K,U,L,M,J,P`) | `B, C, K, U, L, M, J, P` | HUD Icon Clicks | ปุ่มไอคอน HUD | World (ถูกล็อกขณะอยู่ใน Burst/Modal!) | **แก้ `KeyP` (`InputManager.ts:57`) ให้ตรวจ `if (this.locked) return;` ก่อนเปิด Party Hub**; ขณะสู้ใน Dungeon เปิด `Bag/Skills` ไม่ได้ (แสดง Toast `"ห้ามเปลี่ยนชุดระหว่างต่อสู้"`) ยกเว้น `Esc` Settings/Retreat |
| `pause_or_retreat` | `Escape` | Top-right Gear / Exit Btn | ปุ่ม Gear / Exit (`44×44`) | All | ห้าม Unbind `Escape` (`input-systems` skill rule) |
| **Remap & Keyboard-Only** | — | — | — | `SettingsModalView` | บันทึกลง `settings.keybinds` (Future Save migration) เก็บ `KeyboardEvent.code` (physical key เพื่อรองรับ Thai Kedmanee layout ไม่ต้องเปลี่ยนภาษา!), ตรวจ Conflict & Swap อัตโนมัติ, มีปุ่ม `Reset Defaults` |

> [!TIP]
> **Thai Keyboard Layout Safety:** เนื่องจากผู้เล่นไทยมักสลับคีย์บอร์ด EN/TH อยู่บ่อยครั้ง `InputManager` **ต้องใช้ `e.code` (`KeyW`, `KeyE`, `Digit1` ฯลฯ) เท่านั้น ห้ามใช้ `e.key`** เพื่อให้กดเดิน/สกิลได้แม้เปิดภาษาไทยค้างไว้!

### 3.3 Touch Layout Wireframe สำหรับ `844×390` Mobile Landscape (แก้ P0 ปุ่มเล็ก `23.8px`)
**สาเหตุของ P0 (`#11` `BUG-C11`):** เดิม `UIScene` ใช้ Canvas `1280×720` `Scale.FIT` (บนจอ `844×390` scale factor = `390 / 720 = 0.5417×`) ทำให้ปุ่ม `44×44` ใน logical `1280×720` ถูกย่อเหลือ `44 × 0.5417 = 23.83 CSS px`!
**ทางแก้คณิตศาสตร์จริง (`#5` & `src.combat.eng.wcag-a11y` SC 2.5.5 `≥ 44 CSS px`):**
เมื่อ `isCoarse` / `viewportWidth <= 960` (`scale ≈ 0.5417`), ต้องสร้างปุ่ม Touch ใน `1280×720` Logical Space ให้มีขนาด **`>= 82 × 82` logical px** (`82 × 0.5417 = 44.4 CSS px`) และปุ่มหลัก **`96–112` logical px** (`52–60 CSS px`), มีระยะห่าง (gap) ≥ `14` logical px (`7.6 CSS px`), และ**ย้าย Joystick ลงซ้ายล่าง (`x=140, y=540`)** เพื่อไม่ให้ทับ AI Fellows หรือ Player Card ซ้ายบน!

```text
+-----------------------------------------------------------------------------------+ 844x390 (Logical 1280x720)
| [LV+SHIELD 310x78]    [STAGE / BOSS BAR + BREAK 480x82]      [COINS][GEAR 84x84]  | y: 12..96
| [BUFFS 240x32]                                               [EXIT 84x84]         | y: 102..140
|                                                                                   |
|                                                                                   |
|                      << PLAYFIELD UNOBSTRUCTED >>                                 |
|                   (ตัวละคร + บอส + Telegraphs ชัดเต็มตา)                            |
|                                                                                   |
|                                                                 [S4]  [S5]  [S6]  | y: 396 (82x82=44.4 CSSpx)
|     ╭─────────╮                                           [TGT] [S1]  [S2]  [S3]  | y: 492 (82x82=44.4 CSSpx)
|     │  JOY    │ (center 136,560                           (82x82)                 |
|     │  STICK  │  ring r=94)                                  [DASH]    [ ATK ]    | y: 590..694
|     ╰─────────╯                                              (92x92)   (108x108)  | (50 & 58.5 CSSpx)
+-----------------------------------------------------------------------------------+
  * E-Interact (88x88) แสดงแทน/ข้างบน ATK เฉพาะเมื่อเดินเข้าใกล้ Chest / Portal!
```

---

## 4. Player Actions & Combat Rules (§11.4)

| Action / Mechanic | กฎการทำงาน (CombatCore Rules) | Data Fields (`ActionSpec` / State) |
|---|---|---|
| **1. Basic Attack (3-Hit Chain)** | กด `Space` / Click / `ATK`: ยิงชุด 3 จังหวะ (Combo Window `750 ms` หลัง Hit 1/2): **Hit 1** Fast Bolt (`100%` Base, CD `260ms`), **Hit 2** Dual Collimated Bolt (`110%` Base, CD `260ms`), **Hit 3** Focused Piercing Finisher (`145%` Base, เจาะผ่านเป้า 1 ตัว + Poise Break `+20` + เติม Ult `+5`, Recovery `340ms`) | `chainIndex (0|1|2)`, `comboWindowMs: 750`, `powerPct: [100,110,145]`, `pierceCount: [0,0,1]`, `poiseDamage: [8,10,20]` |
| **2. Active Skill (Hotbar 1–6)** | เรียกผ่าน `useSlot(0..5)` เดียวกันทุก Input; เช็ก `stunned`, `GCD (600ms)`, `cooldown`, `charges`, `gauge`; จ่าย `EffectSpec` จาก Registry | `skillId`, `effectSpecId`, `gcdMs: 600`, `cooldownMs`, `charges`, `costGauge` |
| **3. Area Attack (Circle / Cone / Line / Ring)** | คำนวณ Hit Geometry ใน Pure TS (`circle`: `dist <= r`; `cone`: `dist <= r && abs(angleDiff) <= halfAngle`; `line`: point-to-segment `dist <= width/2`; `ring`: `innerR <= dist <= outerR`). วาดพื้นด้วย Pooled `Graphics` (`#6`) + Sprite Impact | `shape: 'circle'|'cone'|'line'|'ring'`, `radius`, `innerRadius?`, `widthPx?`, `angleDeg?`, `maxTargets` |
| **4. Projectile** | กระสุนเดินทางด้วยความเร็วคงที่ (`px/s`) บน Fixed Tick (`20Hz`/`60Hz`), ชน Wall Tile (`isTileBlocked`) หรือ Hitbox ศัตรู, รองรับ Pierce / Homing อ่อน ๆ บน Touch (`Aim Assist ±22°`) | `speedPxPerSec`, `maxRangePx`, `radiusPx`, `pierceCount`, `homingAngleDeg`, `onHitEffect` |
| **5. Beam (Start / Mid / End)** | **ห้ามใช้ `.setRotation()` บน Pixel Sprite (`#5`, `#6`)!** ใช้ `Seg-Beam`: (a) `beam_muzzle` Sprite ไม่หมุนที่มือผู้เล่น, (b) `Graphics` Pixel-Snapped Multi-Layer Beam (`#141A33` outline -> `#2566D4` -> `#D9FBFF` core) ลากตรง `(sx,sy)→(ex,ey)`, (c) `beam_impact` Sprite ไม่หมุนที่จุดกระทบ | `beamLengthPx`, `beamWidthPx`, `muzzleFxId`, `impactFxId`, `tickIntervalMs?` |
| **6. Defensive Skill** | ลดความเสียหาย/สะท้อน/ดูดกลืนโปรเจกไทล์เฉพาะทาง (เช่น `Lead Dome` ลด scatter `-30%`, `5/9-Gauss Shield` ผลักกระสุน, `Tungsten Shield` กันอนุภาคพลังงานสูง) สามารถ Cancel ออกจาก Basic Attack Recovery ได้ทันที! | `damageReductionPct`, `absorbAmount`, `reflectFilterTags`, `interruptible: false` |
| **7. Dash / Dodge (`i-frames` + Charges)** | กด `Shift` / Right-Click / `DASH`: พุ่งทิศทางที่เดิน (หรือทิศตรงข้ามเป้า) ระยะ **`96 px`** ใน **`220 ms`**, มี **Invulnerability Frames (`i-frames`) `250 ms`** (`[HYPOTHESIS]`), เก็บ **`2 Charges`** (`Recharge 4,500 ms/charge`). หากหลบพาดผ่าน Telegraph ที่กำลังระเบิดได้ **Perfect Dodge** (`+12 Ult Gauge`, `+10 ALARA`) | `dashDistancePx: 96`, `durationMs: 220`, `iframeMs: 250`, `maxCharges: 2`, `rechargeMs: 4500`, `perfectDodgeBonus` |
| **8. Shield** | เพิ่มเกราะชั่วคราว (`TempShield` สูงสุด `50% MaxShield`) ที่ซ้อนทับบน Safety Shield (รับความเสียหายก่อน HP/Shield หลัก, หมดอายุตาม `durationMs`), **แก้กฎ RPG Skill:** เปลี่ยน Gear ไม่ฮีล TempShield ฟรี | `shieldAmount`, `durationMs`, `stackPolicy: 'refresh_max'`, `damageTypesBlocked` |
| **9. Heal & Cleanse** | ฟื้นฟู Safety Shield (`healAmount × (1 + skillPotency/200)`) โดยไม่เกิน `MaxShield`, พร้อมลบ Debuff ที่ตรงแท็ก (เช่น `Cleanse` ล้าง `sar_burn`, `contaminated`, `scatter_fog`, `stunned`) | `healAmount`, `targetScope: 'self'|'party'`, `cleanseTags: StatusTag[]` |
| **10. Target Lock & Switching** | **Soft Auto-Target (Default):** เลือกเป้าใน `260px` ที่มีคะแนนใกล้ + หันหน้าเข้าหาสูงสุด; **Hard Lock (`Tab`/`Q`/Click/Tap):** ยึดเป้านั้นไว้ตลอดแม้เดินวนหลบจนกว่าเป้าตาย/ห่าง `> 420px`/กดสลับเป้า (`Tab`/`Q` วนเป้าตามระยะใกล้→ไกล) | `softRangePx: 260`, `breakLockRangePx: 420`, `lockedTargetId: string | null`, `priorityScore` |
| **11. Buff / Debuff / Stun / Slow** | เก็บเป็น `ActiveStatus[]` บน Entity แต่ละตัวพร้อม `sourceId` (กันบัฟซ้ำแล้วค่าเพี้ยน), `stacks`, `expiresAtMs`, และ Visual Overlay (`fx.status.*` แบบ `Tween-Bbox` ไม่มี dummy `#6`). Stun/Slow ใช้ **Diminishing Returns (DR)** | `statusId`, `sourceId`, `durationMs`, `stacks`, `maxStacks`, `modifiers`, `drCategory` |
| **12. Cooldown & GCD** | กดสกิล Active ติด **Global Cooldown (GCD) `600 ms`** (ยกเว้น `Dash` และ `Defensive Counter` ที่ไม่ติด GCD เพื่อตอบสนองทันใจ!) + Per-skill `cooldownMs` แยกต่อสกิล, รองรับ `charges` และ `CDR cap ≤ 40%` | `gcdMs: 600`, `bypassGcd: boolean`, `cooldownMs`, `charges`, `cdrCapPct: 40` |
| **13. Hit Reaction (Poise)** | ทุก Enemy มีค่า `Poise` (`0..100`): **Tier 0 (None)** — ไม่ชะงัก (Boss armor up), **Tier 1 (Flinch)** — tint flash + กระตุก `2px` `80ms`, **Tier 2 (Stagger)** — หยุด wind-up ของมอนปกติ `350ms` + ถอย `8–12px`, **Tier 3 (Break/Knockdown)** — บอส/Elite Poise เต็ม `100%` -> สตั๊น `2,400 ms` + รับดาเมจ `+35%` | `poiseDamage`, `reactionTier: 0|1|2|3`, `knockbackPx (int)`, `interruptsWindup: boolean` |
| **14. Combo & Status Synergy** | ต่อ Chain สกิลข้ามสายหรือร่วมกับเพื่อนปาร์ตี้เกิด **Clinical Synergy**: เช่น `roi_marked` + `Collimator/MLC` → การันตี Crit; `armor_cracked` + `Iterative/Roentgen` → เจาะเกราะเต็ม `100%`; `chilled` + `Larmor Pulse` → Stun มอนปกติทันที | `requiresStatusTag`, `bonusDmgMult`, `bonusEffectId`, `synergyBannerTh` |
| **15. Boss Counter Mechanic** | ระหว่างบอสชาร์จท่าร้ายแรงใน Phase 2/3 จะเปิด **Counter Window `1,200 ms`** (วงแหวนทอง + เสียงเตือน + ไอคอน `[COUNTER!]`), หากผู้เล่นกด `Space/E/Skill Poise สูง` หรือตอบถูกในเสี้ยววินาที -> ขัดจังหวะท่าบอสทันที + โบนัส Poise Break `+50` + `+20 Ult Gauge` | `counterWindowMs: 1200`, `counterTriggerTag`, `onCounterBreakPoise: 50`, `stunMs: 1800` |

---

## 5. Skill Feel Sheet — ครบทั้ง `27` Active Skills + `3` Core Actions (§11.5)

> [!NOTE]
> **Host-Side Visual-Only Hit-Stop Rule (`#6` & Brief §11.5):** ค่า `Hit Stop` ด้านล่างแช่ **เฉพาะ Animation/Sprite ของผู้ตีและเป้าฝั่ง Client (`entityAnimClock`) เท่านั้น** ห้ามหยุด Fixed Simulation Tick (`CombatCore`) หรือ Cooldown/Telegraph/Server Timer และถูกบังคับให้เป็น **`0 ms`** เมื่อเปิด **`Reduced Motion`** (`SettingsModalView`) หรือ `Shake Px` เกิน `2 px` (เพดานสูงสุด `2 px`!)
> **Defaults `[HYPOTHESIS]`:** Input Buffer `120 ms` (`100–150ms`), Wind-up เบา `80–150ms` / กลาง `200–350ms` / หนัก `400–700ms`, Hit Stop เบา `0–40ms` / หนัก `60–100ms` / Crit & Boss Break `100–150ms`.

| `id` (`skills.json` / `core`) | role | wind-up | cast frame | travel | impact frame | hit stop (visual) | reaction tier | recovery | cancel window | shake px (≤2) | sfx | fx beats (canonical `fx.*` from `#6`) | บุคลิก (Feel Identity) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|---:|---|---|---|
| `skill.core.basic_collimator_1..3` | Basic 3-Hit | `80/80/140ms` | `f1` | `120ms` beam | `f2` | `20/20/50ms` | `T1/T1/T2` | `180/180/320ms` | Last `100ms` → Dash/Skill | `0/0/1px` | `xray_expose` | `muzzle`→`collimator_ray.beam`→`impact` | เร็ว คม จังหวะ 3 แทงทะลุหนักแน่น |
| `skill.core.evasive_dodge` | Mobility/iFrame | `0ms` | `f0` | `220ms` (`96px`) | `—` | `0ms` | `T0` | `80ms` | Any frame of recovery | `0px` | `step_ok` | `fx.skill.common.triage_dash` | พุ่งฉับไว ไร้แรงเสียดทาน ตอบสนอง 0ms |
| `skill.core.counter_strike` | Boss Counter | `60ms` | `f1` | `instant` | `f1` | `120ms` | `T3` | `260ms` | Last `120ms` → Dash | `2px` | `level_up` | `hit_crit` + `barrier_shatter` | กระแทกหยุดท่าบอส สะใจแบบ High Impact |
| `pc-calm-breath` | Support/Heal | `160ms` | `f3` | `instant` | `f4` | `0ms` | `T0` | `220ms` | Last `100ms` | `0px` | `step_ok` | `fx.skill.common.calming_wave` | นุ่มนวล ผ่อนคลาย คลื่นสีเขียวโอบทีม |
| `common-swift-scrubs` | Mobility/Buff | `40ms` | `f1` | `200ms` (`110px`) | `—` | `0ms` | `T0` | `100ms` | Instant → Attack | `0px` | `step_ok` | `fx.skill.common.triage_dash` + `haste` | ว่องไว พุ่งไกลและติด Haste ต่อทันที |
| `com-alara-ethos` | Support/Shield | `220ms` | `f4` | `180ms` ring | `f5` | `0ms` | `T0` | `240ms` | Last `100ms` | `1px` | `level_up` | `fx.skill.common.alara_ethos` | สง่างาม ปัดเป่าหมอกและกางเกราะทอง-เขียว |
| `pos-scapula-cue` | Burst Melee | `140ms` | `f3` | `80ms` lunge | `f4` | `65ms` | `T2` | `240ms` | Last `110ms` → Dash | `2px` | `xray_expose` | `fx.skill.xray.scapula_strike` | แทงเจาะเกราะสั้น กระชับ หนักหน่วง |
| `pos-rotation-snap` | Precision Beam | `220ms` | `f4` | `140ms` beam | `f5` | `75ms` | `T2` | `260ms` | Last `120ms` | `1px` | `xray_expose` | `collimator_ray.muzzle`→`collimator_ray`→`impact` | ล็อกองศาแม่นยำ ยิงลำแสงผ่าแนวตรงคมกริบ |
| `rp-alara-bonus` | Defense Dome | `240ms` | `f5` | `instant` | `f6` | `30ms` | `T1` (push) | `260ms` | Last `120ms` | `1px` | `level_up` | `fx.skill.xray.alara_dome` + `lead_dome` | โดมทองป้องกันแน่นหนา มั่นคง |
| `xr-scatter-buster` | Pierce Sniper | `260ms` | `f5` | `130ms` beam | `f6` | `80ms` | `T2` | `280ms` | Last `120ms` | `2px` | `xray_expose` | `fx.skill.xray.collimator_ray` + `hit_crit` | จุดโฟกัสเล็ก ยิงทะลุหลายตัวรวดเดียว |
| `xr-grand-radiograph` | **X-Ray Ult** | `480ms` | `f8` | `240ms` nova | `f10` | `130ms` | `T3` | `420ms` | Last `150ms` → Dash | `2px` | `level_up` | `fx.skill.xray.roentgen_nova` + `crit_call` | ท่าไม้ตาย X-Ray: ระเบิดคลื่นวินิจฉัยล้างห้อง |
| `ct-helix-sweep` | AoE Slow | `210ms` | `f4` | `280ms` ring | `f5` | `45ms` | `T2` | `250ms` | Last `110ms` | `1px` | `xray_expose` | `fx.skill.ct.helix_sweep` | กวาดเกลียว 360° ผลักและหน่วงศัตรูรอบตัว |
| `ct-bolus-tracker` | Mark/Sniper | `180ms` | `f3` | `160ms` proj | `f5` | `60ms` | `T2` | `220ms` | Last `100ms` | `1px` | `step_ok` | `fx.skill.ct.bolus_lock` + `hit_crit` | ล็อกเป้า ROI แม่นยำ แล้วเร่งจุดอ่อนให้เพื่อนซ้ำ |
| `ct-extravasation-aid` | Cleanse/Heal | `200ms` | `f4` | `160ms` wave | `f5` | `0ms` | `T0` | `220ms` | Last `100ms` | `0px` | `step_ok` | `fx.skill.ct.osmolar_purge` | กู้ชีพฉุกเฉิน ล้างพิษ/บวมน้ำทันที |
| `ct-bismuth-shield` | Defense | `180ms` | `f4` | `instant` | `f5` | `20ms` | `T0` | `200ms` | Instant → Move | `0px` | `step_ok` | `fx.skill.ct.bismuth_shield` + `shield_block` | เกราะเบา คล่องตัว ลดดาเมจรังสีเฉพาะจุด |
| `ct-cone-reconstruction` | AoE Clean | `340ms` | `f6` | `220ms` blast | `f7` | `95ms` | `T3` | `340ms` | Last `140ms` | `2px` | `level_up` | `fx.skill.ct.iterative_burst` | ระเบิดคลื่นปรับภาพ กวาดทั้งมอนและหมอก Dose |
| `ct-perfusion-aura` | Support/Haste | `220ms` | `f4` | `150ms` aura | `f5` | `0ms` | `T0` | `220ms` | Last `100ms` | `0px` | `step_ok` | `fx.skill.ct.osmolar_purge` + `haste` | เร่งจังหวะฟื้นพลังและคูลดาวน์ให้ทีมช่วงวิกฤต |
| `ct-grand-helical` | **CT Ult** | `520ms` | `f9` | `260ms` blast | `f11` | `140ms` | `T3` | `440ms` | Last `160ms` → Dash | `2px` | `level_up` | `fx.skill.ct.iterative_burst` + `crit_call` | 640-Slice Volumetric: พลังทำลาย+Break วงกว้าง |
| `mri-gauss-shield` | Tank/Push | `200ms` | `f4` | `120ms` ring | `f5` | `50ms` | `T2` (knockback) | `240ms` | Last `110ms` | `1px` | `step_ok` | `fx.skill.mri.gauss_shield` + `shield_block` | โดมสนามแม่เหล็ก กางปุ๊บกระสุน/มอนกระเด็น |
| `mri-kspace-pulse` | Chain Ranged | `210ms` | `f4` | `190ms` arc | `f5` | `55ms` | `T1` | `230ms` | Last `100ms` | `1px` | `xray_expose` | `fx.skill.mri.larmor_pulse` | คลื่น RF วิ่งชิ่ง 2–3 ตัว จังหวะเร็วต่อเนื่อง |
| `mri-cryo-coolant` | Cleanse/Chill | `220ms` | `f4` | `200ms` nova | `f6` | `40ms` | `T1` | `250ms` | Last `100ms` | `1px` | `level_up` | `fx.skill.mri.cryo_cool` + `chilled` | เย็นเฉียบ ล้าง SAR Burn พร้อมชะลอมอนสเตอร์ |
| `mri-dwi-radar` | Reveal/Burst | `250ms` | `f5` | `240ms` pulse | `f6` | `75ms` | `T2` | `260ms` | Last `110ms` | `1px` | `step_ok` | `fx.skill.mri.larmor_pulse` + `hit_crit` | เรดาร์เปิดโปง Mimic/Stealth ทั้งฉาก + จุดอ่อน |
| `mri-quench-wall` | Party Aegis | `320ms` | `f6` | `instant` | `f7` | `40ms` | `T0` | `300ms` | Last `120ms` | `1px` | `level_up` | `fx.skill.mri.cryo_cool` + `lead_dome` | ปราการฉุกเฉินรับคลื่น Quench และล้าง Stun ทีม |
| `mri-superconduct-nova` | **MRI Ult** | `500ms` | `f8` | `280ms` nova | `f10` | `135ms` | `T3` | `420ms` | Last `150ms` | `2px` | `level_up` | `fx.skill.mri.cryo_cool` + `gauss_shield` | คลื่น Superconducting 3.0T กางเกราะ+แช่ชะลอ |
| `rt-tungsten-wall` | Reflect Wall | `180ms` | `f3` | `instant` | `f4` | `40ms` | `T1` | `210ms` | Instant → Move | `1px` | `step_ok` | `fx.skill.rt.tungsten_wall` + `shield_block` | กำแพงทังสเตนหนักแน่น ตั้งปุ๊บกันแกมมาปั๊บ |
| `rt-imrt-beamlet` | Precision Ray | `240ms` | `f5` | `130ms` beam | `f6` | `75ms` | `T2` | `240ms` | Last `110ms` | `1px` | `xray_expose` | `fx.skill.rt.mlc_strike` | คมและปลอดภัยต่อเพื่อน โฟกัสเฉพาะเป้าศัตรู |
| `rt-vmat-arc` | Arc Sweep | `260ms` | `f5` | `300ms` arc | `f7` | `80ms` | `T2` | `280ms` | Last `120ms` | `2px` | `xray_expose` | `fx.skill.rt.mlc_strike` + `hit_crit` | หมุนหัวฉายกวาดรอบจุดศูนย์กลางอย่างลื่นไหล |
| `rt-bragg-convergence` | AoE Heal+DMG | `420ms` | `f7` | `260ms` pillar | `f9` | `110ms` | `T3` | `360ms` | Last `140ms` | `2px` | `level_up` | `fx.skill.rt.isocenter_pillar` | เสาแสงทองรวมศูนย์ที่เลเซอร์ ทั้งตีแรงและฮีลทีม |
| `nuc-spill-kit` | Hazard Cleanse | `200ms` | `f4` | `180ms` clean | `f5` | `0ms` | `T0` | `220ms` | Last `100ms` | `0px` | `step_ok` | `fx.skill.nuc.spill_cleanse` | เก็บกู้การปนเปื้อนบนพื้นสะอาดหมดจด + Shield |
| `rt-photon-apotheosis` | **RT/Nuc Ult** | `560ms` | `f10` | `300ms` pillar | `f12` | `150ms` | `T3` | `460ms` | Last `160ms` | `2px` | `level_up` | `fx.skill.rt.isocenter_pillar` + `boss_barrier_ring` | ท่าไม้ตายสูงสุด: รวมศูนย์ Isocenter + Decay เกราะบอส |

---

## 6. Combat Math, Stats & TTK Balance (§11.6)

### 6.1 Audit Stats เดิมใน `EquipmentSystem.ts` → ชุด Combat Stats ที่กระชับและอ่านง่าย
ปัจจุบัน `src/systems/EquipmentSystem.ts:6-41` มี `7` ฟิลด์: `bonusStamina`, `moveSpeedMult`, `scatterResPct` (cap `60%`), `flashResistPct` (cap `60%`), `extraXpMult`, `extraCoinMult`, `skillPotencyBonus` — เสนอ **Extend** โดยคงชื่อเดิมทุกฟิลด์และเพิ่มเฉพาะฟิลด์ที่จำเป็น (รวม ≤ 10 ค่าหลัก):

| Stat Key | แหล่งที่มาหลัก (Base + Equip + Passive + Buff) | ขอบเขต / Cap | หน้าที่ใน Combat |
|---|---|---|---|
| `maxShield` | `100 + (Lv-1)*4 + eq.bonusStamina + passive` (`100..550`) | Min `100` | Safety Shield หลักของตัวละคร (แทน HP ไม่ใช้เลือดรุนแรง) |
| `potency` | `20 + Math.floor(Lv*1.5) + eq.skillPotencyBonus` (`21..220`) | `≤ 250` | Base Power Scaling สำหรับ Basic Attack, Active Skills และ Heal/Shield |
| `scatterDef` | `eq.scatterResPct * 2 + setDef + fellowTank` (`0..220`) | Ratio Curve (ไม่มี Immune 100%) | ค่าป้องกันในสูตร Ratio Mitigation (`K / (K + Def)`) |
| `critRatePct` | `5%` Base + `passive` + `set` + `roi_marked (+15%)` | Cap **`65%`** | โอกาสโจมตี Critical |
| `critMult` | `1.50×` Base + `passive/set` (`1.50×..2.00×`) | Cap **`2.00×`** | ตัวคูณดาเมจเมื่อติด Critical |
| `cdrPct` | `0%` Base + `set` + `haste (+15%)` | Cap **`40%`** | ลด Cooldown สกิล (ไม่ลด GCD ต่ำกว่า `450ms`) |
| `moveSpeedPx` | `96 px/s * eq.moveSpeedMult * statusMult` | `45..160 px/s` | ความเร็วเดินใน `DungeonScene` |
| `poiseBreakMult` | `1.0×` Base + `passive/set` (`1.0×..1.5×`) | Cap `1.5×` | เร่งการทำลายเกราะขาว (Break Gauge) ของ Mini-Boss / Boss |
| `flashResistPct` | `eq.flashResistPct` (`eyewear-leaded-goggles` `20%`) | Cap `60%` | ลดระยะเวลา `flash_blind` / Hazard Slow ลง |

### 6.2 สมการ Combat Core (Pure TS + Seeded PRNG)
1. **Skill & Basic Damage Formula (ปัดเศษครั้งเดียวตอนจบ + Cap ≤ 4 หลัก):**
   $$\text{RawDmg} = \left(\text{SkillBasePower} + \text{potency} \times \text{PotencyRatio}\right) \times (1 + \sum \text{DmgPct})$$
   $$\text{Mitigated} = \text{RawDmg} \times \frac{K_{\text{enemy}}}{K_{\text{enemy}} + \text{EffectiveArmor}} \quad \text{โดย } K_{\text{enemy}} = 100,\; \text{EffectiveArmor} = \text{Armor} \times (1 - \text{ArmorShred})$$
   $$\text{FinalDmg} = \text{clamp}\Big(\text{round}\big(\text{Mitigated} \times \text{WeaknessMult} \times \text{CritMult} \times \text{Rng}(0.92, 1.08, \text{seed})\big),\; 1,\; 9999\Big)$$
   - **Weakness / Resist Multiplier:** `1.35×` (Weak — เช่น `Reveal` ใส่ Mimic หรือ `Collimator` ใส่ Scatter), `1.00×` (Normal), `0.70×` (Resistant — เช่น ใส่ Frontal Shield ของ Tank)
   - **Seeded RNG Variance (`Mulberry32`):** ใช้ `runSeed ^ actionSeq` → ได้ `0.92 .. 1.08` (`±8%`) ทำให้ Replay และ Colyseus Server คำนวณได้ผลตรงกัน `100%`!
   - **Player Damage Taken:** $\text{PlayerDmg} = \max\Big(3, \text{round}\big(\text{EnemyRaw} \times \frac{100}{100 + \text{scatterDef}} \times (1 - \text{ActiveBarrierPct})\big)\Big)$ โดยที่ `ActiveBarrierPct` (เช่น Lead Dome/Bismuth Shield) Cap สูงสุด `55%` (รวมแล้วไม่เกิด 0 DMG อมตะถาวร ยกเว้นช่วง Quench Wall / Dash i-frame สั้น ๆ)
2. **CC & Diminishing Returns (`DR`) Rule:**
   - ทุก CC ประเภทเดียวกัน (`stun`, `slow`, `knockback_stagger`) ภายในหน้าต่าง `10 วินาที` บนเป้าเดียวกัน:
     - ครั้งที่ 1: ระยะเวลา **`100%`**
     - ครั้งที่ 2: **`50%`**
     - ครั้งที่ 3: **`25%`**
     - ครั้งที่ 4+: **`Immune`** จนกว่าจะครบ `8s` หลัง CC ล่าสุดหมดลง (ป้องกัน Stun-Lock มินิบอส/ผู้เล่นใน Co-op)
3. **Poise & Boss Break Gauge (`0..100%`):**
   - มอนสเตอร์ทั่วไปใช้ **Poise Threshold** (`20..50`): เมื่อโดนตีสะสมครบ → เกิด Flinch/Stagger และรีเซ็ต
   - **Mini-Boss & Main Boss ไม่มี Stun ทันที (`Immune` ต่อ Stun ตรง ๆ):** ใช้ **Break Gauge (`0..100`)** ที่ลดด้วย Poise Damage จากท่าหนัก, Basic Hit 3, Ultimate, และ **+50** จาก Boss Counter / Clinical Burst Correct Answer → เมื่อ Break เต็ม → บอสติด **`status.enemy.stunned` `2,400 ms`** + รับดาเมจ **`1.35×`** + รีเซ็ต Break Gauge หลังตื่น (พร้อม DR ป้องกัน Break ถี่ติดกัน)

### 6.3 ตารางเป้าหมาย Time-to-Kill (TTK) ตาม Archetype × Difficulty `[HYPOTHESIS]`
> **วิธี Validate:** รัน Headless Bot Simulation (`10,000` รอบใน Phase 1–4) วัดค่าเฉลี่ยเวลาปราบแต่ละ Archetype ที่ Gear ระดับแนะนำของดันเจี้ยนนั้นให้อยู่ในกรอบ ±20% ด้านล่าง:

| Archetype | Normal (Solo/Co-op) | Advanced (ความจำท่ามากขึ้น) | Expert (Affix + Mechanics ใหม่) | Master (Full Coordination) |
|---|---|---|---|---|
| **Basic (`Mottle Slime`)** | `3–5 s` (`2–4` hits) | `4–7 s` | `6–9 s` | `8–12 s` |
| **Ranged (`Scatter Bat`)** | `4–6 s` (`3–5` hits) | `6–8 s` | `8–12 s` | `10–15 s` |
| **Charging (`Artifact Mimic`)** | `5–8 s` (เร็วขึ้น 40% ถ้าใช้ Reveal) | `7–10 s` | `9–14 s` | `12–18 s` |
| **Tank (`Lead Baffle / MLC`)** | `8–13 s` (เร็วขึ้นเมื่อตีอ้อม/เจาะเกราะ) | `11–16 s` | `14–20 s` | `18–26 s` |
| **Support / Controller (`Ooze`, `Ferro Imp`)** | `5–9 s` (ต้อง Focus ตัดก่อน) | `7–12 s` | `10–15 s` | `13–19 s` |
| **Elite (Affix Overlay)** | `12–18 s` | `15–22 s` | `20–30 s` | `26–38 s` |
| **Stage 3 Mini-Boss (2 Phases)** | `35–55 s` | `45–70 s` | `60–90 s` | `75–110 s` |
| **Stage 4 Final Boss (3 Phases + 2 Bursts)** | `90–140 s` | `110–170 s` | `140–210 s` | `180–260 s` |
| **รวมเวลา 1 Run (4 Stages + Walk)** | **`12–18 min`** (เป้า `12–20m`) | `14–22 min` | `16–25 min` | `20–30 min` |

---

## 7. Skill Resources, ALARA Gauge & Ultimate System (§11.7)

### 7.1 Audit ทรัพยากรเดิม & เปรียบเทียบ 3 โมเดล
- **ของเดิมในโค้ด:** `SaveManager.ts:54` มี `worldStamina` (`100 + bonusStamina`) สำหรับเดินแผนก/ใช้อาหารฟื้น, ส่วน `DungeonScene.ts:63` แปลงเป็น **`Safety Shield`** (`HP Pool` ของดันเจี้ยน), และ `skills.json` + `HotbarSystem.ts` ใช้ **Cooldown-Only (`cooldownMs` 5s–22s)** โดยไม่มี Mana/SP pool แยก
- **เปรียบเทียบ 3 โมเดล:**

| โมเดล | จุดแข็ง | จุดอ่อน | เหมาะกับ RADTECH PIXEL หรือไม่ |
|---|---|---|---|
| **1. Cooldown อย่างเดียว** (ปัจจุบัน) | กดง่าย ไม่ต้องบริหารเกจ, ไม่ติดคอขวดเวลาเล่นบนมือถือ | สกิลไม่มีจังหวะตัดสินใจร่วม, กดรัวทุกสกิลที่พร้อมหมดโดยไม่สน ALARA | **ไม่พอ** — ขาดเอกลักษณ์เชิงวิชาชีพและจังหวะ Burst |
| **2. Mana / Energy + Cooldown** | บังคับเลือกสกิลใช้ตามงบ Energy | ถ้า Energy หมดผู้เล่นกดสกิลไม่ได้ รู้สึกหนืด/อึดอัดใน Action Combat สั้น ๆ | **ไม่เหมาะ** — และอาจทำให้ผู้เรียนเข้าใจผิดว่า "ประหยัด Energy = งดใช้เครื่องมือป้องกัน" |
| **3. ★ Cooldown + ALARA Focus + Skill-Earned Ultimate Gauge** | Active ทั่วไปกดได้ตาม CD/GCD ทันทีไม่มีติดขัด, **ALARA Focus (`0–100`)** เพิ่มโบนัส Score/Shield เมื่อเล่นถูกหลัก (หลบ Scatter, ใช้อุปกรณ์กำบัง/Collimation ถูกจังหวะ) และ **Ultimate Gauge (`0–100`)** เติมจากการเล่นดีเท่านั้น | ต้องสอนความต่างของ 2 เกจบน HUD ให้ชัด (ใช้หลอดเล็กใต้ Shield + ปุ่มท่าไม้ตายสว่างเมื่อเต็ม) | **★ แนะนำ (Winner)** — สนุก ลื่นไหล ไม่มี "กระสุนหมด", และสอน ALARA ได้ตรงที่สุด |

### 7.2 กติกา ALARA Focus & Skill-Earned Ultimate Gauge
- **ALARA Focus (`0..100`, เริ่มต้น `60`):**
  - **เพิ่มขึ้น:** หลบ Telegraph สำเร็จ/Perfect Dodge (`+6`), ใช้ Collimator/Shield/Cleanse ถูกจังหวะ (`+5`), ตอบ Clinical Burst ถูก (`+20`). เมื่อ `≥ 80` เข้าสู่สถานะ **`ALARA Precision`** (ลดความเสี่ยง Retake Penalty, เพิ่มความแรง Shield/Heal `+10%`, และส่งผลตรงต่อคะแนน `ALARA Perfection` ท้ายด่าน!)
  - **ลดลง:** โดน Primary/Scatter Telegraph (`-8`), กดสกิลซ้อนใส่จุดที่ไม่มีเป้า/เกินจำเป็นหลายครั้ง (`-3`), ตอบ Burst ผิด (`-15`) — **หมายเหตุ: ต่อให้ ALARA Focus = 0 ผู้เล่นยังใช้สกิลพื้นฐานและเอาตัวรอดได้ตามปกติ เพื่อไม่ให้เกมติดขัด**
- **Ultimate Gauge (`0..100`, เริ่มต้น `0` — ไม่เติมตามเวลาเฉย ๆ!):**
  - Basic Hit 3 (`+5`), Perfect Dash Dodge (`+12`), ตีจุดอ่อน/Reveal Mimic (`+10`), ช่วย Heal/Cleanse/Shield เพื่อน (`+8`), Boss Counter / Clinical Burst (`+20`)
  - เมื่อครบ **`100`**: ปลดล็อกการใช้ Ultimate ประจำสาย (`xr-grand-radiograph`, `ct-grand-helical`, `mri-superconduct-nova`, `rt-photon-apotheosis` — ล้าง Gauge เป็น `0` เมื่อกดใช้, ไม่พึ่ง `cooldownMs` ยาวเหยียดอย่างเดียวอีกต่อไป!)

---

## 8. Combat Feedback, Juice Budget & Error Feedback (§11.8)

1. **Font Discipline (`AGENTS.md #5`, `ThaiText.ts`):**
   - **ข้อความภาษาไทยและป้ายสถานะทั้งหมด (`คำเตือน`, `ชื่อบอส`, `คำว่า "ป้องกัน/สะท้อน/ติดสตั๊น"`) ต้องใช้ `Phaser.GameObjects.Text` ผ่าน `createThaiText(...)` เท่านั้น (ห้าม `BitmapText` เด็ดขาด)**
   - **ตัวเลขดาเมจ (`-125`, `+45`, `CRIT 320!`):** ใช้ `createThaiText` preset `'badge'` (`Silkscreen` 10–14px + `#141A33` stroke 2px) หรือ `BitmapText` เฉพาะตัวเลข ASCII `0-9+-!%` โดยต้อง Align Integer `Math.round()`
2. **Hit Flash, Knockback & Camera Shake:**
   - **Hit Flash:** `1–2` เฟรม (`~50–70 ms`) ด้วย `.setTintFill(0xffffff)` (Crit ใช้ `0xfff0a6`) บนตัวศัตรู, **ห้ามเกิน `FlashGovernor` `≤ 3 flashes/s` ระดับทั้งหน้าจอ**
   - **Knockback:** ปัดพิกัดเป็น Integer `px` เท่านั้น (`Math.round()`), ตรวจ `isTileBlocked(walkGrid, tx, ty)` ก่อนขยับเพื่อกันมอนติดกำแพง!
   - **Screen Shake:** Trauma-based (`trauma^2 * maxOffset`), **จำกัดสูงสุด `2 px` (`±2 px`)** และเป็น `0 px` ทันทีเมื่อ `settings.reducedMotion === true` (ยึดตาม `game-feel` skill: เขียนเข้า `camera.setScroll` / visual offset ไม่ขยับ Physics body)
3. **Audio Layers (`AudioManager.ts` Extension):**
   - แยก 4 Bus/Priority Layers: (1) **UI/Intent** (`ui_click`), (2) **Player Combat** (`xray_expose` pitch jitter `±6%`, `step_ok` heal/shield), (3) **Telegraph & Boss Cue** (High-priority warning chime `duck` เสียง Basic Attack `-3 dB`), (4) **Error/Invalid** (`error` low buzz)
4. **Juice Budget & Unusable-Skill Error Reasons:**
   - **Juice Budget:** ระหว่างสู้ปกติจำกัด Floating Text พร้อมกัน `≤ 12`, Combat Sprites `≤ 16` Desktop / `≤ 8` Mobile (`#6`), `dedupeMs` `80ms` กันเสียง/เลขซ้อนทับในเฟรมเดียว
   - **Error Reason Feedback (ต้องแจ้งเหตุผลทันทีที่กดไม่ได้ — Brief §11.8):**

| Error Code (`HotbarTriggerResult.reason`) | ข้อความ Toast / Inline Hint สั้น (TH) | Feedback บน Hotbar / ตัวละคร |
|---|---|---|
| `on_cooldown` | `สกิลกำลังคูลดาวน์ (เหลือ X.X วินาที)` | สั่นปุ่ม `1px` + เน้นตัวเลขวินาที |
| `gcd_active` | `รอจังหวะต่อเนื่อง (GCD)` | แสดง Queue Icon เล็กสีทอง — หากอยู่ใน `120ms` input buffer จะยิงให้อัตโนมัติทันทีที่ GCD หมด! |
| `out_of_range` | `เป้าหมายอยู่นอกระยะสกิล` | วงระยะสกิลกะพริบจางรอบตัวผู้เล่น 250ms |
| `no_target` | `ยังไม่มีเป้าหมายในระยะ` | ไอคอนเป้าเหนือปุ่มกะพริบ `#FFC94A` |
| `insufficient_gauge` | `Ultimate Gauge ยังไม่เต็ม (XX/100)` | ขอบปุ่ม Ult ส่องแถบ % ที่ขาด |
| `stunned` | `ติดสถานะ Stun — ใช้สกิลไม่ได้ (กดสกิลล้างสถานะหรือรอ)` | ไอคอน `stunned` บนหัวสั่น `1px` |
| `not_learned` / `empty_slot` | `ช่องสกิลว่าง — ใส่สกิลในหน้าทักษะ (K)` | — |

---

## 9. Combat UI Spec & Wireframes (`1280×720` & `844×390`, §11.9)

**การวางโครง UI ตามสถาปัตยกรรมจริงของเกม:** วาดใน `UIScene.ts` (`zoom=1`, logical `1280×720`, `createNineSlicePanel` `#10214E`/`#88C8FF`/`#FFC94A`, `createThaiText`) โดยแยก Depth ชัดเจน: HUD `10..40`, `hud_below_modal` `48`, Toast `60..61`, Blocking Modals (`DungeonOverlayView`, `Settings`) `86+` (แก้ปัญหา `#bug.ux.01` และ Hotbar `depth 32` ไม่โผล่ทับ Modal!).

### 9.1 องค์ประกอบที่เพิ่มและปรับปรุงจากของเดิม (`UIScene.ts` + `DungeonOverlayView.ts`)
1. **Player Card (ซ้ายบน):** Level, Shield Bar (`ปัจจุบัน/สูงสุด` + แถบสีทอง `TempShield` ซ้อนด้านขวา), แถบ **ALARA Focus (`0–100`)**, และ **Buff/Debuff Icon Strip** พร้อมตัวเลขวินาที (เช่น `[DOME 4s]`, `[HASTE 3s]`)
2. **Active Target / Elite Nameplate (กลางบน-ซ้าย/ขวาเมื่อไม่ใช่ Boss):** ชื่อมอนสเตอร์ + ไอคอน Weakness + Elite Affix Badge (เช่น `[Collimated Armor]`) + HP Bar + Enemy Debuff Icons (`Marked`, `Slow`, `ArmorCracked`)
3. **Boss Bar (กลางบนเด่นชัดเฉพาะ Stage 3–4):** ชื่อบอส + Level + หลอด HP แบ่งขีดบอก Phase (`70%`, `30%`) + **หลอด Break Gauge (`0–100%` สี `#FFC94A`)** + **Enrage Timer (`⏱ 03:30`)**
4. **Party Frames (ซ้ายกลาง ใต้ Buffs):** แสดง AI Fellows / เพื่อน Co-op สูงสุด 3 คน (`Avatar + Name + Mini Shield Bar + Role Icon`) — **ย้ายขึ้น/ย่อจากเวอร์ชันเดิมที่ข้อความทับ Touch Joystick!**
5. **Dungeon HUD (ขวาบน):** ชื่อดันเจี้ยนแบบ Dynamic (แก้ P0 hardcode `"Scatter Crypt"`!), `Stage 1/4`, Objective สั้น 1 บรรทัด, Timer, Run Score Preview & ALARA Hits (`0` = ทอง)
6. **6-Slot Hotbar + Basic/Dash/Ultimate Bar (กลางล่าง):** 6 ช่อง + ช่องพิเศษ `Basic` / `Dash (2 charges)` + ช่อง `Ult Gauge` แสดง Pixel 8–16 Step Sweep + ตัวเลขวินาทีชัดเจน, **ไม่ตัดชื่อ EN 5 ตัวอักษร (`UIScene:632`)**
7. **Debrief Screen (`DungeonOverlayView.ts`):** ชื่อดันเจี้ยนจริงตาม `dungeonId`, เกรด `S/A/B/C/F`, คะแนนแยก 3 แกน (`Tactical / ALARA / Time`), **Party Contribution Summary (ไม่ใช่ DPS meter ตัดสินคนแพ้! — แสดง Shield Provided, Telegraphs Dodged, Bursts Solved, Allies Cleansed)**, Loot Drops + Pity Counter + ข้อความ `"ในความจริง"`

### 9.2 Wireframe ASCII — Desktop `1280×720`
```text
+----------------------------------------------------------------------------------------------------------+ 1280x720
| [LV.25  นักศึกษา]  SHIELD [█████████░░░|██] 110/110 (+25) |  [ ★ BOSS: LORD SCATTERED PHOTON · Lv.15 ]   | [DUNGEON HUD]
| [Portrait]         ALARA  [█████████░░] 84 (Precision!)   |  HP  [██████████|█████|██████] 280/280 70|30 | Scatter Crypt
| [BUFF: Dome 4s][Haste 2s]                                 |  BRK [██████░░░░░░] 52%   ⏱ Enrage 03:18    | Stage 4/4 · Score 94
|                                                           |  [ELITE/TARGET SUB-BAR when mob targeted]     | Hits: 0 · ⏱ 08:42
| [PARTY / FELLOWS]                                         +-----------------------------------------------+ [⚙][← ออก]
|  • พี่สมพงษ์ [█████] Tank                                                                                |
|  • พี่มะลิ   [█████] Medic                                                                               |
|  • ดร.เก่ง  [█████] Sniper                                                                               |
|                                                                                                          |
|                                        << CLEAR COMBAT ARENA >>                                          |
|                                  (Telegraphs, Segmented Beams, Mobs, Boss)                               |
|                                                                                                          |
|                                                                                                          |
|                                  [SHIFT: DASH x2]  [1][2][3][4][5][6]  [ULT: 78%]  [SPACE: ATK]          |
|                                  [44x44 pixel CD sweep + sec + icon + reason tag]                        |
|                              เกมนี้เป็น simulation เพื่อการเรียนรู้ ไม่ใช่ clinical protocol                       |
+----------------------------------------------------------------------------------------------------------+
```

### 9.3 Wireframe ASCII — Mobile Touch `844×390`
*(ดู Touch Controls Overlay เพิ่มเติมใน §3.3; ทั้ง Player, Boss, Buffs, และ Dungeon HUD ย่อกระชับขอบบน 2 แถวเพื่อเปิดพื้นที่ Arena ตรงกลาง >72% ของจอ)*
```text
+-----------------------------------------------------------------------------------+ 844x390
| [Lv25|SHD 110|ALR 84]  [LORD SCATTER · HP 70%|30% · BRK 52% · 3:18]  [St4/4|⚙|←] | Top 14%
| [Dome 4s][Sompong][Mali][Keng]                                        [Hits:0]    | Strip 6%
|                                                                                   |
|                                                                                   |
|                              << COMBAT ARENA (>72% CLEAR) >>                      |
|                                                                                   |
|                                                                 [S4]  [S5]  [S6]  | Right
|   ╭─────────╮                                             [TGT] [S1]  [S2]  [S3]  | Cluster
|   │  STICK  │                                                [DASH2]   [ ATK ]    | >=44 CSS px
+-----------------------------------------------------------------------------------+
```

---

## 10. Accessibility & Safety Controls (§11.10)

| หัวข้อ | มาตรฐานที่กำหนด (`src.combat.eng.wcag-a11y`, `src.combat.eng.game-a11y-guidelines`) | การต่อยอดจากโค้ดเดิม |
|---|---|---|
| **Reduced Motion** | ปิด Camera Shake = `0px`, ปิด Hit-Stop = `0ms`, ลด Particle/Strobe ใช้ Alpha Fade แทน (`resolveSafeFlashParams` <= `0.18` alpha, `220ms`) | มี Toggle แล้วใน `SettingsModalView.ts:123` → เชื่อมเข้า `DungeonScene` Camera & `FxManager` |
| **WCAG 2.3.1 Flash Safety** | `FlashGovernor` (Global singleton across scenes) บังคับ `<= 3` Flash Events ในหน้าต่าง `1,000 ms`, ห้ามซ้อน Full-screen White/Saturated Red Flash | ขยาย `FxSafety.ts` + เชื่อม `FxManager.ts` และตัด strobe จาก `scifi/emp-blast` (`#6`) |
| **Colorblind-Safe Telegraphs** | **ห้ามพึ่งสีอย่างเดียว (`#EF4D65`)!** ต้องมีรูปแบบต่างกันชัดเจน: **Circle** = เส้นขอบทึบ + วง Sweep หดเข้าหาขอบ, **90° Cone** = เส้นประขอบ + ลายเส้นเฉียง `diagonal hatch`, **Line Beam** = ราง 2 เส้น + ลูกศรทิศ, **Ally Safe Zone** = เส้นปะสีเขียว `#4CE08A` + ไอคอนโล่ | ขยาย `DungeonScene.ts:632` ไปเป็น `fx.telegraph.*` Graphics Pool (`#6`) |
| **Full Key Remap** | Remap ทุก Action ผ่าน `e.code` ตรวจ Conflict + `Reset Defaults` (ล็อก `Escape` ป้องกันหลงออกเมนูไม่ได้) | เพิ่ม Sub-tab `Controls / คีย์ลัด` ใน `SettingsModalView.ts` |
| **Touch Aim Assist** | บน Mobile/Touch เมื่อกดสกิลทิศทาง (`Collimator Ray`, `MLC Strike`, `Scapula Strike`) ให้ Snap มุมอัตโนมัติเข้าหา Target Lock หรือศัตรูที่ใกล้สุดในกรวย `±22°` | เพิ่ม Aim Resolver ใน `CombatCore` (`assistAngleDeg`) |
| **Font Size & Word Wrap** | Toggle `Normal (1.0×)` vs `Large (1.15×)` พร้อม `Intl.Segmenter('th')` | **มีแล้ว** ใน `ThaiText.ts:15-28` + `SettingsModalView.ts:89-102` (Fix `expText` `11px -> 12px` แก้ clipping `#bug.ui.01`) |
| **Hold vs Toggle** | เพิ่ม Setting `"โหมดปุ่มพุ่ง/เล็ง/ป้องกัน"`: **Hold** (กดค้างเล็งปล่อยยิง) vs **Tap/Toggle** (แตะเปิดเล็ง แตะอีกครั้งยิง / หรือ Auto-Aim ทันที) เพื่อผู้เล่นที่มีข้อจำกัดด้านนิ้ว | เพิ่ม `settings.aimInputMode: 'tap_instant' | 'hold_release' | 'toggle_aim'` |

---

## 11. Fantasy vs Reality — ตารางการสอนที่ถูกต้องครบทุกสกิล มอนสเตอร์ และกลไก (§5 & §11.11)

> **กฎเหล็ก (§5):** โลกต่อสู้คือ **"โลกจำลองของภาพ / ฟิสิกส์"**, ศัตรูทุกตัวคือ **Artifact / Noise / Safety Error** (0% มนุษย์/ผู้ป่วย/โรค), **ห้ามใช้คำว่า `"ยิงรังสีใส่"`**, **ห้ามใช้ Trefoil เป็นกระสุน**, **ต้องให้รางวัล ALARA**, และ **ห้ามสอนว่า "ใช้รังสีมากขึ้น = แรงขึ้น/ดีขึ้น"**!

### 11.1 Core Mechanics, Status & Resource
| ชื่อ | กลไกในเกม | แนวคิดจริง | ทิศทางที่ถูก | ความเข้าใจผิดที่ต้องกัน | ความเสี่ยงที่จะสอนผิด + วิธีลด | `src.id / cr.id` | ข้อความ `"ในความจริง"` (1 บรรทัด) |
|---|---|---|---|---|---|---|---|
| **Basic Collimator Beam (`skill.core.basic_collimator`)** | ลำแสงปรับความคมสีไซอัน 3 จังหวะ สลาย Noise/Artifact | **Collimation & Alignment**: การบีบขอบเขตลำรังสีให้พอดีอวัยวะเพื่อเพิ่มคุณภาพภาพและลดรังสีกระเจิง | บีบแสงให้แคบและตรงแนว = สลาย Noise/Scatter ได้คมขึ้น (ไม่เพิ่ม mAs!) | อย่าเข้าใจว่ายิงแสงรังสีทำลายศัตรู/เนื้อเยื่อ หรือเพิ่มกำลังรังสีให้แรงขึ้น | **กลาง** — ห้ามใช้คำว่า `"ยิงรังสีใส่"` และห้ามแสดงภาพ Trefoil; ใช้คำว่า `"ปรับเทียบลำแสง Collimator สลาย Artifact"` | `src.combat.rad.iaea-radiography`, `src.reg.iaea-gsr3` | ในความจริง การบีบ Collimation ให้พอดีบริเวณที่ตรวจช่วยลดรังสีกระเจิง (Compton scatter) และลดปริมาณรังสีต่อผู้ป่วยโดยตรง |
| **ALARA Focus & Perfection (`ALARA Gauge`)** | หลบ Telegraph, ใช้กำบัง, ตอบ Burst ถูก ได้บัฟ & โบนัสคะแนน/เหรียญ | **Optimization (ALARA)**: ได้คุณภาพวินิจฉัยที่เพียงพอด้วยปริมาณรังสีต่ำสุดเท่าที่เป็นไปได้อย่างสมเหตุสมผล | ปฏิบัติตาม ALARA (เวลา-ระยะทาง-กำบัง + ไม่อ่อนด้อยจนภาพเสีย) ได้รางวัล | อย่าคิดว่า ALARA คือการลด kVp/mAs จนภาพเกิด Quantum Mottle ใช้ไม่ได้ | **ต่ำ-กลาง** — แสดงข้อความเตือนใน Codex ว่าต้องสมดุลทั้ง Image Quality และ Dose | `src.reg.iaea-gsr3`, `cr.combat.04` | ในความจริง หลัก ALARA คือการลดปริมาณรังสีให้ต่ำที่สุดโดยยังคงคุณภาพภาพเพียงพอต่อการวินิจฉัย |
| **Safety Shield & Evasive Dash (`skill.core.evasive_dodge`)** | แถบ Shield ป้องกันความเหนื่อยล้า/การสัมผัสกระเจิง; พุ่งหลบเพิ่มระยะห่างจาก Hazard | **Distance (Inverse Square Law) & Personal Shielding**: การถอยห่างจากแหล่งกำเนิดและยืนหลังฉากตะกั่ว | ยิ่งเพิ่มระยะห่าง (`1/d²`) และหลบมุม 90° รังสีกระเจิงยิ่งลดฮวบ | อย่าคิดว่า Dash ในโรงพยาบาลจริงแทนการติด Dosimeter หรือฉากกำบังได้ | **ต่ำ** — ระบุใน Codex ถึงกฎ Distance (`≥ 2 m`) และมุม `90°` ต่อลำปฐมภูมิ | `src.reg.oap-2561`, `src.pos.bontrager-11` | ในความจริง การเพิ่มระยะห่างเป็นเท่าตัวช่วยลดความเข้มรังสีลงเหลือหนึ่งในสี่ตามกฎกำลังสองผกผัน |

### 11.2 Active Skills ครบทั้ง `27` สกิล (เรียงตาม Modality Kits)
| ชื่อ (`id`) | กลไกในเกม | แนวคิดจริง | ทิศทางที่ถูก | ความเข้าใจผิดที่ต้องกัน | ความเสี่ยง + วิธีลด | `src.id / cr.id` | ข้อความ `"ในความจริง"` (1 บรรทัด) |
|---|---|---|---|---|---|---|---|
| **Calming Wave (`pc-calm-breath`)** | ฟื้น Shield +40 และล้าง Slow ให้ทีม | **Patient Breath-Hold & Comfort Coaching**: สื่อสารให้ผู้ป่วยสงบและกลั้นหายใจถูกจังหวะ | สื่อสารชัดเจนลด Motion Artifact และลดความจำเป็นต้องถ่ายซ้ำ (Retake) | ไม่ใช่คลื่นเวทมนตร์รักษาอาการป่วย | **ต่ำ** — ใช้ไอคอนปอดและคำอธิบายเรื่องลด Motion Blur | `src.combat.rad.radiologyinfo-xray`, `src.edu.asrt-standards` | ในความจริง การอธิบายและฝึกกลั้นหายใจช่วยป้องกันภาพเบลอจากการเคลื่อนไหว ลดการถ่ายภาพซ้ำ |
| **Triage Dash (`common-swift-scrubs`)** | พุ่ง 110px + เพิ่มความเร็วเดิน `+15%` | **Prompt Clinical Workflow & Evacuation**: การเคลื่อนย้าย/หลบโซนอันตรายอย่างคล่องแคล่ว | จัดลำดับความสำคัญเร็วช่วยลดเวลาอยู่ในพื้นที่เสี่ยง (Time principle) | ไม่ทำให้กฎฟิสิกส์รังสีเปลี่ยนไป | **ต่ำ** — ระบุในคำอธิบายสกิลว่า `"ไม่แก้ฟิสิกส์รังสี"` | `src.edu.asrt-standards` | ในความจริง การเตรียมงานคลินิกที่คล่องตัวช่วยลดเวลาสัมผัสและเพิ่มความปลอดภัยให้ทั้งผู้ป่วยและทีม |
| **ICRP Pulse (`com-alara-ethos`)** | ฟื้นเกราะ +40 และปัดเป่าหมอก Scatter | **ICRP 3 Principles (Time·Distance·Shielding)**: คุมเวลา ระยะห่าง และกำบัง | ใช้หลัก 3 ประการร่วมกันลดความเสี่ยงรังสีกระเจิงแก่ทีม | ไม่ใช่โล่เวทมนตร์กันรังสีทุกชนิดเท่ากัน | **ต่ำ** — ย้ำ Time·Distance·Shielding ใน Tooltip | `src.reg.iaea-gsr3`, `src.reg.oap-2561` | ในความจริง การลดเวลา เพิ่มระยะห่าง และใช้ฉากกำบัง คือหัวใจของการลดรังสีจากการปฏิบัติงาน |
| **Scapula Strike (`pos-scapula-cue`)** | โจมตีเจาะเกราะระยะประชิด `125` DMG + `ArmorCracked` | **Scapular Clearance (Chest PA)**: กางข้อศอก/ห่อไหล่ไปข้างหน้าเปิดปอดพ้นเงากระดูกสะบัก | จัดท่าถูกทำให้แยกแยะรอยโรคและลดการซ้อนทับของเงากระดูก | ไม่ใช่ท่าโจมตีทางกายภาพต่อผู้ป่วย | **ต่ำ** — ย้ำว่าศัตรูคือ `"เงาซ้อน (Superimposition Artifact)"` | `src.pos.bontrager-11` | ในความจริง การวางหลังมือที่เอวและห่อไหล่ไปข้างหน้าช่วยดึงกระดูกสะบักออกจากช่องปอดในท่า Chest PA |
| **Collimator Ray (`pos-rotation-snap`)** | ลำแสงแคบ `180` DMG + เปิดเผย Mimic ในแนวเส้น | **Precision Collimation & Beam Alignment**: ปรับองศาหลอดและใบมีด Collimator แม่นยำ | บีบแสงแคบลง = กำจัด Scatter และทำให้ภาพคมชัดขึ้น | **ห้าม** คิดว่าเป็นเลเซอร์ทำลายหรือการเร่ง kVp/mAs | **กลาง** — สื่อว่า `"บีบแสงแคบเพื่อตัด Scatter"` ไม่ใช่เพิ่มพลังงาน | `src.combat.rad.iaea-radiography`, `src.pos.bontrager-11` | ในความจริง การจำกัดลำรังสีด้วย Collimator ลดปริมาตรเนื้อเยื่อที่รับรังสีและลดหมอก Scatter บนภาพ |
| **Supreme ALARA Dome (`rp-alara-bonus`)** | กางโดมดูดซับดาเมจ +30% scatter res นาน 4.5s | **Leaded Shielding Barrier**: ฉากกำบังตะกั่ว/เสื้อตะกั่ว 0.5mm Pb eq สำหรับ X-Ray | ใช้ฉากกำบังซับรังสีกระเจิงที่หลุดรอดจากผู้ป่วย | ตะกั่ว `0.5mm` ป้องกัน Scatter X-Ray ดี แต่ไม่พอสำหรับลำปฐมภูมิหรือ PET 511 keV | **กลาง** — แยกชัดเจนใน Codex ว่าเป็นฉากป้องกัน X-Ray diagnostic | `src.reg.oap-2561`, `src.reg.iaea-gsr3` | ในความจริง ฉากกำบังตะกั่วและเสื้อตะกั่วช่วยดูดกลืนรังสีกระเจิงในห้องเอกซเรย์วินิจฉัยได้อย่างมีประสิทธิภาพ |
| **Dual Focal Spot (`xr-scatter-buster`)** | ลำแสงละเอียด `175` DMG เจาะทะลุ | **Small Focal Spot Selection**: เลือก Focal Spot เล็กเพื่อความคมชัดขอบภาพ (Spatial Resolution) | ขนาดโฟกัสเล็กให้ภาพคมชัดกว่า (ต้องระวัง Tube Heat Loading) | ไม่ใช่การเพิ่มกำลังรังสีให้แรงขึ้นเพื่อตีมอน | **กลาง** — ระบุในคำอธิบายว่าเน้น `"ความคมชัด (Resolution)"` ไม่ใช่เพิ่มโดส | `src.edu.arrt-r`, `src.combat.rad.iaea-radiography` | ในความจริง การเลือก Small Focal Spot ช่วยลด Geometric Unsharpness ทำให้ขอบโครงสร้างกระดูกคมชัดขึ้น |
| **Roentgen Nova (`xr-grand-radiograph`)** | **Ultimate X-Ray**: คลื่นวินิจฉัย AoE `240` DMG + Poise Break | **Diagnostic Quality Mastery (Optimal DI ±1)**: รวมผลลัพธ์จากค่าเทคนิคและการจัดท่าที่สมบูรณ์แบบ | คุณภาพภาพที่สมบูรณ์แบบจากการปรับสมดุลทุกปัจจัย (Optimal DI) สลาย Artifact ทั้งห้อง | **ห้าม** สอนว่าเป็นแฟลชรังสีปริมาณมหาศาลใส่ห้อง | **กลาง** — แสดง Visual เป็นคลื่นแสง Grid Alignment สีไซอัน-ทอง ไม่มี Trefoil | `src.rad.aapm-tg116`, `src.pos.bontrager-11` | ในความจริง ภาพรังสีที่มีคุณภาพสมบูรณ์เกิดจากการจัดท่าถูกต้องและการปรับเทคนิคให้ค่า DI อยู่ในช่วง ±1.0 |
| **Helical Ring Sweep (`ct-helix-sweep`)** | คลื่นวงแหวน 360° `150` DMG + Slow ศัตรู | **Helical CT Gantry Rotation & Pitch Control**: การหมุนสแกน 360° และสมดุล Pitch | ปรับ Pitch สัมพันธ์กับความเร็วสแกนและ Dose ($Dose \propto 1/Pitch$ เมื่อ mAs คงที่) | ระวังความต่าง Fixed-mAs vs MDCT Effective-mAs | **กลาง** — ลง `cr.combat.06` ให้ SME ตรวจข้อความสรุป Pitch | `src.combat.rad.iaea-ct`, `cr.combat.06` | ในความจริง การตั้งค่า Pitch ใน CT ต้องสมดุลระหว่างความเร็วสแกน ความละเอียดภาพ และปริมาณรังสี (CTDIvol) |
| **SmartPrep Bolus Strike (`ct-bolus-tracker`)** | ล็อกเป้า ROI `165` DMG + `roi_marked` | **CT Bolus Tracking (ROI Trigger)**: ติดตามความเข้มสารทึบรังสีที่หลอดเลือดแดงเป้าหมาย | จับเวลาสแกนตรง Peak Enhancement เพื่อไม่ต้องสแกนซ้ำหลายเฟส | ไม่ใช่ระบบเล็งขีปนาวุธ | **ต่ำ** — แสดงกรอบ ROI สี่เหลี่ยม + กราฟ HU trigger | `src.edu.arrt-ct`, `src.combat.rad.iaea-ct` | ในความจริง Bolus Tracking ใช้ ROI ตรวจวัดค่า HU เพื่อเริ่มสแกนทันทีที่สารทึบรังสีถึงหลอดเลือดเป้าหมาย ช่วยลดการสแกนพลาด |
| **Osmolarity Purge (`ct-extravasation-aid`)** | ล้างดีบัฟพิษ + ฟื้น Shield +45 | **Contrast Extravasation & Renal Safety Protocol**: หยุดฉีด ยกแขนสูง ตรวจ eGFR | พบการรั่วหรือ eGFR < 30 ต้องหยุด/ประเมินทันที เพื่อป้องกันอันตราย | ไม่สามารถแก้พิษไตด้วยสกิลหลังฉีดไปแล้วได้จริง — ต้องคัดกรองก่อน! | **กลาง** — ย้ำขั้นตอน `"หยุดฉีดทันที-ยกแขน-ปรึกษาแพทย์"` ใน Tooltip | `src.rad.acr-contrast`, `cr.ct.02` | ในความจริง หากเกิด Contrast Extravasation ต้องหยุดฉีดทันที ยกแขนสูงเหนือหัวใจ และประเมินอาการตามแนวทางคลินิก |
| **Organ-Sparing CT Shield (`ct-bismuth-shield`)** | Shield `+95` + ลดดาเมจ `35%` | **Organ Dose Optimization (ATCM vs In-Plane Shielding)**: การลดรังสีสู่อวัยวะไวต่อรังสี (เลนส์ตา/ไทรอยด์/เต้านม) | ลดปริมาณรังสีต่ออวัยวะตื้น (ต้องวางหลัง Scout เพื่อไม่ให้ ATCM เร่ง mA สวน!) | **ข้อควรระวังวิชาการ:** ถ้าวาง Bismuth shield ก่อนทำ Scout/Localizer ระบบ ATCM อาจเพิ่ม mA ทำให้โดสสูงขึ้น! | **สูง** — ระบุใน `"ในความจริง"` ว่าการใช้ ATCM/Organ-Based Tube Current Modulation และวางแผ่นหลัง Scout สำคัญมาก | `src.combat.rad.iaea-ct`, `src.edu.arrt-ct` | ในความจริง การปกป้องอวัยวะเสี่ยงใน CT ทำได้ด้วยระบบ ATCM (Organ-based modulation) และหากใช้แผ่นกำบังต้องวางหลังภาพ Scout เท่านั้น |
| **Iterative Burst (`ct-cone-reconstruction`)** | AoE `220` DMG + ล้าง CT Dose Fog บนพื้น | **Iterative Reconstruction (IR / Deep-Learning Recon)**: อัลกอริทึมลด Noise ในขั้นตอนสร้างภาพ | ใช้การประมวลผลภาพช่วยลด Noise เพื่อให้สามารถลดปริมาณรังสีในโปรโตคอลได้ | ไม่ได้ลดรังสีที่ฉายออกไปแล้ว แต่ลดความจำเป็นในการใช้ mA สูง | **ต่ำ** — อธิบายว่าเป็น `"Image Reconstruction Algorithm"` | `src.combat.rad.iaea-ct`, `src.combat.rad.imagewisely-ct-creep` | ในความจริง Iterative Reconstruction ช่วยลดสัญญาณรบกวน (Noise) ในภาพ CT ทำให้ตั้งค่าโปรโตคอลใช้รังสีต่ำลงได้โดยภาพยังชัด |
| **Fast-Track Stroke Pulse (`ct-perfusion-aura`)** | ฟื้น Shield ทีม +50 + Haste | **Time-Critical Stroke CT Protocol**: ลำดับงานเร่งด่วนสำหรับผู้ป่วยโรคหลอดเลือดสมอง | ความรวดเร็วของการประสานงานทีมและ Non-contrast -> CTA/CTP ที่แม่นยำ | เร่งความเร็วเฉพาะทีมงาน ห้ามข้ามการตรวจความปลอดภัย | **ต่ำ** — เน้นลำดับเวลา Fast-Track | `src.edu.arrt-ct`, `src.edu.asrt-standards` | ในความจริง โปรโตคอล Stroke CT อาศัยการทำงานเป็นทีมที่รวดเร็วและแม่นยำเพื่อวินิจฉัยภาวะสมองขาดเลือดได้ทันเวลา |
| **640-Slice Volumetric Ray (`ct-grand-helical`)** | **Ultimate CT**: AoE `280` DMG + Break `+80` | **Wide-Detector Volumetric Acquisition**: สแกนอวัยวะกว้างในหนึ่งรอบหมุน ลด Motion & Over-ranging | จับภาพหัวใจ/สมองได้ครบใน 1 รอบ ลดการสแกนซ้ำจากขยับ | ไม่ใช่การปล่อยรังสีปริมาณมหาศาล | **กลาง** — สื่อความเร็วและ Scan Range ที่พอดี (Anti-Image Creep) | `src.combat.rad.iaea-ct`, `src.combat.rad.imagewisely-ct-creep` | ในความจริง Wide-detector CT ช่วยเก็บข้อมูลปริมาตรอวัยวะได้ครบในเวลาสั้น ลด Motion Artifact และการซ้อนทับช่วงสแกน |
| **5/9-Gauss Shield (`mri-gauss-shield`)** | เกราะแม่เหล็กผลักกระสุน/มอน (`104px`) | **MRI Fringe Field Boundary (ACR 2024: 9 Gauss / เดิม 5 Gauss)**: ขอบเขตควบคุมอันตรายสนามแม่เหล็ก Zone III→IV | คัดกรองและกั้นวัตถุ Ferromagnetic นอกเส้นขอบเขต Zone IV เสมอ | **อัปเดต ACR 2024:** เส้นเตือนเปลี่ยนจาก 5 เป็น 9 Gauss (`0.9 mT`), และสนามแม่เหล็ก *ผลัก* โลหะไม่ได้ — ในความจริงมัน *ดูด*! | **สูง** — อธิบายชัดเจนว่าในเกมเป็น `"เขตปลอดภัยที่กั้นวัตถุโลหะให้อยู่ห่าง"` เพื่อสอน Zone Boundary (`cr.combat.03`) | `src.combat.rad.acr-mr-2024`, `cr.combat.03` | ในความจริง สนามแม่เหล็ก MRI ดูดวัตถุเหล็กเข้าหาอุโมงค์อย่างรุนแรง จึงต้องกั้นแนวเขต Zone III/IV (ACR 2024: 9 Gauss / เดิม 5 Gauss) ห้ามนำโลหะผ่านเด็ดขาด |
| **Larmor RF Pulse (`mri-kspace-pulse`)** | ยิงคลื่นชิ่ง 2 เป้า `165` DMG | **Larmor Precession Frequency (`42.58 MHz/T` for ¹H)**: คลื่นวิทยุ (RF, ไม่ใช่รังสีไอออไนซ์!) | MRI ใช้คลื่นวิทยุ RF ที่ความถี่ Larmor และสนามแม่เหล็กในการสร้างภาพ ไร้รังสีเอกซ์ | อย่าสับสนว่า MRI ใช้รังสีเอกซ์ | **ต่ำ** — ย้ำคำว่า `"คลื่นวิทยุ RF ไร้รังสีเอกซ์"` | `src.edu.arrt-mr-n-t`, `src.combat.rad.mri-artifacts-rg` | ในความจริง MRI ไม่ใช้รังสีเอกซ์ แต่ส่งคลื่นวิทยุ RF ตามความถี่ Larmor (42.58 MHz/T สำหรับโปรตอนไฮโดรเจน) เพื่อรับสัญญาณสร้างภาพ |
| **Cryo Mist Coolant (`mri-cryo-coolant`)** | ล้าง `sar_burn` + ฮีล +50 + ชะลอมอน | **RF SAR Thermal Management**: ควบคุม Specific Absorption Rate (`Normal vs 1st-Level`) ไม่ให้ผู้ป่วยร้อนเกิน | พักช่วง/ลด Flip angle/เพิ่ม TR เพื่อคุม SAR (W/kg) ไม่ให้เกิด Thermal Burn | ไม่ใช่การพ่นก๊าซฮีเลียมเหลวใส่ผู้ป่วย! | **กลาง** — สื่อความหมายเป็นการ `"ระบายความร้อน/ลด Duty Cycle RF"` | `src.combat.rad.acr-mr-2024`, `cr.mri.02` | ในความจริง การคุมค่า SAR ใน MRI (เช่น ปรับลำดับภาพ เว้นจังหวะ หรือใส่ฉนวนกันจุดสัมผัสผิวหนัง) ช่วยป้องกันแผลไหม้จากคลื่น RF |
| **Diffusion ADC Echo (`mri-dwi-radar`)** | เปิดเผย Mimic (`180px`) + `200` DMG | **Diffusion-Weighted Imaging (DWI / ADC)**: ตรวจจับการเคลื่อนที่ของโมเลกุลน้ำเพื่อระบุตำแหน่งผิดปกติ | ใช้ Contrast กลไกเฉพาะของ DWI เปิดเผยสิ่งแฝงตัวที่ไม่ชัดในภาพทั่วไป | เป็นเทคนิคจับสัญญาณ ไม่ใช่เรดาร์ส่งคลื่นทำลาย | **ต่ำ** — สื่อฟังก์ชัน `"Reveal / ตรวจจับ"` เป็นหลัก | `src.edu.arrt-mr-n-t`, `src.combat.rad.mri-artifacts-rg` | ในความจริง เทคนิค DWI/ADC ตรวจจับการแพร่ของโมเลกุลน้ำ ช่วยเผยขอบเขตการเปลี่ยนแปลงของเนื้อเยื่อที่มองเห็นยากในภาพพื้นฐาน |
| **Magnet Quench Wall (`mri-quench-wall`)** | กัน Wave บอส 2.5s + ล้าง Stun ทีม | **Emergency Magnet Quench & Oxygen Evacuation Protocol**: ท่อระบายฮีเลียม + อพยพผู้ป่วยเมื่อมีเหตุติดแน่นอันตรายต่อชีวิต | กด Quench เฉพาะเหตุฉุกเฉินชีวิต และต้องเปิดระบายอากาศอพยพทันทีเพราะฮีเลียมแทนที่ออกซิเจน (`<19.5%`) | **อันตราย:** ห้ามสื่อว่า Quench เป็นปุ่ม "ใช้ฟรีตอนไหนก็ได้" หรือ "ความเย็นปลอดภัย" (`cr.combat.09`) | **สูง** — แสดงชื่อในเกมเป็น `"ระบบระบายฉุกเฉิน Quench Exhaust Shield"` และเน้นอพยพป้องกันอันตราย | `src.combat.rad.acr-mr-2024`, `cr.combat.09` | ในความจริง ปุ่ม Magnet Quench ใช้เฉพาะกรณีฉุกเฉินคุกคามชีวิต (เช่น ผู้ป่วยติดกับเครื่อง) และต้องระบายฮีเลียมออกนอกอาคารเพื่อกันภาวะขาดออกซิเจน |
| **3.0T Superconducting Zenith (`mri-superconduct-nova`)** | **Ultimate MRI**: AoE `280` DMG + Shield `+110` + Chill | **3.0T Superconducting Safety & High-SNR Imaging**: ระบบแม่เหล็กยิ่งยวดที่มีเกราะ Faraday & Screening ครบครัน | เมื่อคัดกรอง Zone I–IV ครบ + ปิดประตู Faraday + คุม SAR ภาพ 3.0T จะสมบูรณ์ไร้ Artifact | ไม่ใช่ท่าปล่อยสายฟ้า/กัมมันตรังสี | **ต่ำ-กลาง** — แสดงสัญลักษณ์คลื่น RF & โครงข่าย Faraday Cage | `src.combat.rad.acr-mr-2024`, `src.combat.rad.mri-artifacts-rg` | ในความจริง เครื่อง MRI 3.0T ให้สัญญาณภาพสูงเมื่อผ่านการคัดกรอง Zone IV ครบถ้วน ปิดประตู RF Faraday Cage สนิท และควบคุมระดับ SAR |
| **Tungsten Shield Barrier (`rt-tungsten-wall`)** | กางกำแพง `140` กันกระสุนพลังงานสูง | **Tungsten L-Block / Syringe Shield / MLC Shielding**: ทังสเตนความหนาแน่นสูงดูดกลืนรังสีแกมมา/โฟตอนพลังงานสูง | ใช้กำบังความหนาแน่นสูง (Tungsten/Lead/Concrete Bunker) ลดปริมาณรังสี | **แก้ข้อผิดพลาดเดิม (`cr.combat.08`):** ในไฟล์ JSON เดิมชื่อ `"Tungsten Apron Barrier"` ซึ่งผิด! เสื้อกันรังสีไม่ใช่ทังสเตนและกัน 511 keV ไม่พอ; เปลี่ยนชื่อแสดงผลเป็น `"Tungsten Shield Barrier (กำแพงทังสเตน)"` และระบุว่าเป็นการ **ดูดกลืน** ไม่ใช่สะท้อนใส่ใคร | **สูง** — แก้ Display name, Tooltip, และใช้ SFX โล่ดูดกลืนแทนสะท้อนกลับ | `src.combat.rad.iaea-pet-ct`, `src.combat.rad.iaea-srs47`, `cr.combat.08` | ในความจริง กำบังทังสเตน (เช่น Syringe Shield/L-Block ใน PET และใบมีด MLC ใน LINAC) ช่วยดูดกลืนโฟตอนพลังงานสูง ไม่ใช่การสวมเสื้อตะกั่วหรือสะท้อนกลับ |
| **MLC Sculpted Strike (`rt-imrt-beamlet`)** | ลำแสง `190` DMG เฉพาะมอนสเตอร์ ไม่โดน OAR/พันธมิตร | **IMRT Multi-Leaf Collimator (MLC)**: ใบมีดทังสเตนดัดรูปลำรังสีให้เข้ากับ PTV และหลบ OAR | รูปทรงลำรังสีที่พอดีเป้าหมายช่วยลดโดสต่ออวัยวะสำคัญข้างเคียง (OAR) | นักรังสีการแพทย์ไม่ปรับขอบเขต PTV/Dose เองโดยพลการ ต้องตามแผนที่แพทย์และนักฟิสิกส์อนุมัติ (`cr.rt.01`) | **กลาง** — ย้ำบทบาทการตรวจสอบตามแผนการรักษา | `src.combat.rad.radiologyinfo-rt`, `src.rad.icru-rt`, `cr.rt.01` | ในความจริง ใบมีด MLC ในเทคนิค IMRT ช่วยปรับรูปลำรังสีให้เข้ากับเป้าหมายที่วางแผนไว้และลดปริมาณรังสีต่ออวัยวะเสี่ยง (OAR) |
| **360° VMAT Arc Sweep (`rt-vmat-arc`)** | หมุนลำแสงกวาด `205` DMG ไม่โดนพันธมิตร | **Volumetric Modulated Arc Therapy (VMAT)**: หัวเครื่องหมุนต่อเนื่องพร้อมปรับ MLC และ Dose Rate | กระจายมุมรอบตัวช่วยรวมความแม่นยำที่เป้าหมายและลดโดสสะสมบนทางผ่านเดี่ยว | ไม่ใช่ใบพัดตัดมอนสเตอร์ | **ต่ำ** — แสดงวงโคจร Gantry สีทองพร้อมแนว OAR ปลอดภัย | `src.combat.rad.radiologyinfo-rt`, `src.rad.icru-rt` | ในความจริง เทคนิค VMAT หมุนหัวฉายต่อเนื่องพร้อมขยับใบมีด MLC เพื่อส่งปริมาณรังสีตามแผนได้อย่างรวดเร็วและแม่นยำต่อจุดศูนย์กลาง |
| **Isocenter Convergence (`rt-bragg-convergence`)** | เสาแสงทอง `250` DMG + ฮีลทีม +60 ณ จุดเลเซอร์ | **Isocentric Multi-Beam Convergence & IGRT**: ลำรังสีหลายทิศทางบรรจบที่จุด Isocenter (`±2mm TG-142`) | ความแม่นยำของเลเซอร์ Isocenter + CBCT IGRT ปกป้องอวัยวะปกติ | **แก้ข้อผิดพลาดเดิม (`cr.combat.07`):** ID มีคำว่า `bragg` ซึ่ง Bragg Peak เป็นของ Proton/Ion ไม่ใช่ Photon LINAC! ห้ามใช้คำว่า Bragg ในคำอธิบายสาย Photon LINAC | **สูง** — คง ID `rt-bragg-convergence` เฉพาะโครง JSON แต่แสดงชื่อ/Tooltip เป็น **Isocenter Convergence** ล้วน ๆ | `src.combat.rad.radiologyinfo-rt`, `src.rad.aapm-tg142-198-179`, `cr.combat.07` | ในความจริง เครื่อง LINAC ใช้ความแม่นยำของจุด Isocenter (±2 mm ตาม TG-142) และการเทียบภาพ IGRT เพื่อรวมลำโฟตอนหลายมุมที่เป้าหมายโดยหลีกเลี่ยง OAR |
| **Spill Containment Cleanse (`nuc-spill-kit`)** | ล้างบ่อปนเปื้อนบนพื้น + Shield +45 | **Radioactive Spill & Decontamination Protocol**: แจ้งเตือน-กั้นเขต-ซับจากขอบเข้ากลาง-วัดสำรวจ-เก็บ Decay-in-storage | การเช็ดจากขอบนอกเข้าหาจุดกลางป้องกันการแพร่กระจายปนเปื้อน | ไม่ใช่เวทมนตร์ทำให้กัมมันตภาพรังสีหายไปในอากาศ (ต้องเก็บรอ Decay-in-storage!) | **กลาง** — แสดง Visual เช็ดจากขอบเข้ากลาง + ระบุรอ Decay (`cr.combat.08`) | `src.combat.rad.iaea-pet-ct`, `cr.combat.08` | ในความจริง เมื่อสารกัมมันตรังสีหก ต้องกันเขต สวมอุปกรณ์ป้องกัน ซับจากขอบนอกเข้าจุดกลาง สำรวจการปนเปื้อน และเก็บกากไว้รอสลายตัว |
| **Master Convergence (`rt-photon-apotheosis`)** | **Ultimate RT/Nuc**: `300` DMG + Shield +85 + ลด Buff ศัตรู 50% | **Hybrid RT/IGRT + Nuclear Medicine Time-Decay Mastery**: แผนแม่นยำ Isocenter คู่กับการคำนวณ Decay & 511-keV Shielding | วางแผนเวลาการตรวจ/สลายตัว (`A = A₀e^-λt`) และกำบังเหมาะสมช่วยลดภาระรังสีรวม | **แก้ข้อผิดพลาดเดิม (`cr.combat.07`, `cr.combat.02`):** เดิมผสม SRS (MV LINAC) กับ 511-keV (PET) เข้าด้วยกัน และอาจทำให้คิดว่าสกิลเร่ง Half-life จริงได้ | **สูง** — แยกคำอธิบาย `"การคำนวณ/วางแผนเวลาสลายตัวคงที่"` ออกจาก `"ความแม่นยำ Isocenter"` ใน Tooltip (`cr.combat.07`) | `src.combat.rad.iaea-halflife`, `src.combat.rad.iaea-pet-ct`, `cr.combat.02`, `cr.combat.07` | ในความจริง ครึ่งชีวิตทางกายภาพของไอโซโทปคงที่เสมอ การวางแผนเวลาเตรียมยา ร่วมกับกำบัง 511 keV และการเทียบภาพ IGRT คือหัวใจความปลอดภัยขั้นสูง |

> *(หมายเหตุ: ตาราง Fantasy vs Reality ของ **Monster, Mini-Boss และ Main Boss ทุกตัว (`10+` kinds)** อยู่ในเอกสาร [NEXT_MONSTER_BESTIARY.md](file:///c:/Users/phumshop/Desktop/%E0%B9%80%E0%B8%A7%E0%B9%89%E0%B8%9B%E0%B8%AD%E0%B9%88%E0%B8%B2%E0%B8%99%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD/docs/NEXT_MONSTER_BESTIARY.md) §4.3 เพื่อเชื่อมตรงกับ Bestiary และ Codex ของมอนสเตอร์แต่ละตัวโดยไม่ซ้ำซ้อนข้อมูล)*

---

## 12. Skill Combat Architecture, 76-Node Audit, Kits & 6-Slot Hotbar (§12)

### 12.1 Audit & Mapping ครบทั้ง `76` Nodes ใน `src/data/skills.json` (§12.1)
**ผลตรวจนับจริงจาก `src/data/skills.json` (ยืนยันด้วยสคริปต์ Node):**
- **จำนวนโหนดรวม:** **`76` nodes** (`common: 12`, `xray: 16`, `ct: 16`, `mri: 16`, `rt: 16 [รวม nuc-* 5 โหนด]`)
- **ประเภท:** `passive_ux: 49` nodes · `active_dungeon: 27` nodes (`common: 3`, `xray: 5`, `ct: 7`, `mri: 6`, `rt/nuc: 6`)
- **การกระทบยอด Skill Point (`SP`) Drift ที่พบใน `#11`:**
  - `skills.json` ทั้ง `76` โหนดใช้ต้นทุนรวม **`95 SP`** (`common: 14`, `xray: 21`, `ct: 20`, `mri: 20`, `rt: 20`)
  - ในเกมปัจจุบัน `Lv.1 → Lv.99` ให้ `98 SP` (`GameStore.ts:125`) + เควสต์ `q3-debrief-skills` ให้ `1 SP` (`quests.json:68`) = **`99 SP` ที่หาได้** → **ผู้เล่นอัปได้ครบ 100% ทุกสายพร้อมกัน เหลือ +4 SP!** (ขัดกับ `NEXT_SKILL_TREE.md` ที่ระบุ `122 SP` max / `110 SP` budget เพื่อให้เลือกสายมีความหมาย)
  - **ข้อเสนอแก้ไข:** คง ID ทั้ง `76` โหนดเพื่อ Save Backward Compatibility, แต่ใน Phase 2–4 **เปิดทางเลือกให้เจ้าของยืนยัน (`Open Question #1`):** (A) ปรับ Tier 3–4 ของสาย Spec ให้ใช้ `2–3 SP` (รวม ~`115 SP`) เทียบกับ `99 SP` เพื่อให้เกิด Build Trade-off จริงระหว่างสายหลัก+สายรอง, หรือ (B) คง `95 SP` เพื่อเน้นเก็บครบสายการศึกษา (Educational Completionist) โดยจำกัดความต่างด้วย **6-Slot Hotbar & Active Preset**
- **Bug P0 ที่ต้องแก้ก่อนขยาย (`#11`):**
  1. `DungeonScene.ts:398-406`: ลบ `.includes('calm'|'heart'|'shield'|'alara')` และ fallback `44 DMG` → เปลี่ยนเป็น `SkillEffectExecutor.execute(skillId)`
  2. `SkillTreeSystem.ts:186`: `if (level <= SPEC_UNLOCK_LEVEL)` ทำให้ผู้เล่น `Lv > 25` กด Respec แล้ว **เปลี่ยน `specId`/`secondarySpecId` ไม่ได้ตลอดกาล** → แก้ให้คืน `specId = 'none'` และ `secondarySpecId = 'none'` พร้อมล้าง `hotbarSlots` เมื่อ Respec
  3. `SkillTreeSystem.ts:196-282`: เพิ่ม Handler ใน `getModifiers` + Consumer ใน UI/Dungeon ให้ครบ `6` effect types ที่ตกหล่น (`ct_pitch_cue`, `ct_drl_alert`, `mri_sar_cue`, `mri_interlock`, `rt_decay_clock`, `rt_uptake_cue`) และ `3` flags ที่ไม่มีใครอ่าน (`ctRenalCue`, `mriFerroCue`, `rtLaserCue`)
  4. `skills.json`: แก้ `pos-scapula-cue` (`effect.value: 1 -> 125`), `pos-rotation-snap` (`effect.value: 1 -> 180`), `com-alara-ethos`/`ct-bismuth-shield`/`xr-scatter-buster`/`xr-grand-radiograph`/`mri-kspace-pulse`/`mri-dwi-radar`/`mri-superconduct-nova`/`nuc-spill-kit` ให้แยก `passiveEffect` และ `activeEffectSpec` ออกจากกัน (ไม่ยืม `ct_helix_sweep` / `ct_purge` / `low_dose_coin_bonus` ปนกัน!)

#### ตาราง Mapping ครบทั้ง `76` Nodes (ทุกแถวระบุหมวดใหม่, Hotbar, `fx.id`, แนวคิดจริง และสถานะแก้)
*(ตัวย่อหมวดใหม่: `PAS`=Passive UX/Stat, `ACT-C`=Active Combat, `ACT-D`=Active Defensive, `ACT-S`=Active Support, `SPEC`=Specialization Gate/Keystone, `ULT`=Ultimate)*

| # | `skills.json` `id` | Tab / Tier / Cost | Prereqs | สถานะเดิม (`#11`) | หมวดใหม่ | Hotbar? | Target `fx.id` (`#6`) | แนวคิดวิชาชีพจริง + Action แก้ไข |
|---:|---|---|---|---|---|:-:|---|---|
| 1 | `pc-identifier-highlight` | common / T1 / 1 | `—` | `WORKING` | `PAS` | No | `—` | ตรวจ 2+ Patient Identifiers (`src.reg.iaea-ssg46`) · +5% Burst Hint accuracy |
| 2 | `pc-metal-alert` | common / T1 / 1 | `pc-identifier-highlight` | `WORKING` | `PAS` | No | `—` | เตือนโลหะ/เครื่องประดับ · +250ms อ่าน Mimic telegraph เร็วขึ้น |
| 3 | `rp-alara-heart` | common / T1 / 1 | `—` | `WORKING` | `PAS` | No | `—` | โควตาหัวใจ ALARA +1 (`src.reg.iaea-gsr3`) · Dungeon `+15 MaxShield` |
| 4 | `exp-di-meter` | common / T2 / 1 | `exp-tech-chart` | `WORKING` | `PAS` | No | `—` | มาตรวัด Deviation Index TG-116 · แสดง Weak-spot marker ใน Dungeon |
| 5 | `pc-calm-breath` | common / T2 / 1 | `pc-metal-alert` | `INCOMPLETE` | `ACT-S` | **Yes** | `fx.skill.common.calming_wave` | Breath-Hold +20% · แก้ Active ให้ฟื้น `+40 Shield` ตรงดาต้า + ล้าง Slow |
| 6 | `common-swift-scrubs` | common / T2 / 1 | `pc-metal-alert` | `BROKEN` | `ACT-S` | **Yes** | `fx.skill.common.triage_dash` | **แก้ P0:** เปลี่ยนจากยิง 44 DMG เป็นพุ่ง `110px` + `Haste +15%` 3.5s |
| 7 | `rp-dose-meter` | common / T2 / 1 | `rp-alara-heart` | `WORKING` | `PAS` | No | `—` | Relative Dose Proxy · แสดง ALARA Focus Meter ชัดบน HUD |
| 8 | `com-handover-checklist` | common / T2 / 1 | `pc-identifier-highlight` | `INCOMPLETE` | `PAS` | No | `—` | SBAR Handoff (`+10% EXP` ทั้ง X-Ray & Dungeon) · เชื่อม `DungeonSystem` |
| 9 | `com-calm-guidance` | common / T3 / 1 | `pc-calm-breath` | `WORKING` | `PAS` | No | `—` | สื่อสารลดกังวล (+5% Breath Window) · `+8% Heal Received` |
| 10 | `com-lead-integrity` | common / T3 / 1 | `rp-dose-meter` | `WORKING` | `PAS` | No | `—` | ตรวจเสื้อตะกั่ว (+1 ALARA heart) · `+5% scatterResPct` |
| 11 | `pc-empathy-coins` | common / T4 / 2 | `pc-calm-breath` | `INCOMPLETE` | `PAS` | No | `—` | Clinical Empathy (`+15% EXP` ทั้ง X-Ray & Dungeon) · เชื่อม `DungeonSystem` |
| 12 | `com-alara-ethos` | common / T4 / 2 | `com-lead-integrity` | `BROKEN` | `ACT-D` | **Yes** | `fx.skill.common.alara_ethos` | **แก้ P0:** แยกจาก `alara` match → ฟื้น `+40 TempShield` ปาร์ตี้ + ล้าง Scatter Fog |
| 13 | `pos-t7-guide` | xray / T1 / 1 | `—` | `WORKING` | `PAS` | No | `—` | จุด T7/C4 (`src.pos.bontrager-11`) · `+4% Crit Rate` ใน Dungeon |
| 14 | `exp-tech-chart` | xray / T1 / 1 | `—` | `WORKING` | `PAS` | No | `—` | ตาราง kVp/mAs/SID · `+5 potency` |
| 15 | `pos-scapula-cue` | xray / T2 / 1 | `pos-t7-guide` | `BROKEN` | `ACT-C` | **Yes** | `fx.skill.xray.scapula_strike` | **แก้ P0:** ใช้ `125 DMG` cone + `armor_cracked` (แก้ `effect.value: 1 -> 125`) |
| 16 | `xr-sid-telemeter` | xray / T2 / 1 | `pos-t7-guide` | `WORKING` | `PAS` | No | `—` | SID 100/180 cm (`src.pos.bontrager-11`) · `+15px` Beam Range |
| 17 | `xr-grid-alignment` | xray / T2 / 1 | `exp-tech-chart` | `WORKING` | `PAS` | No | `—` | Anti-Grid Cutoff (`src.combat.rad.iaea-radiography`) · `+10% Poise Break` |
| 18 | `pos-rotation-snap` | xray / T3 / 1 | `pos-scapula-cue` | `BROKEN` | `ACT-C` | **Yes** | `fx.skill.xray.collimator_ray` | **แก้ P0:** ยิง Seg-Beam `180 DMG` + `reveal` (แก้ `effect.value: 1 -> 180`) |
| 19 | `exp-15pct-helper` | xray / T3 / 1 | `exp-di-meter` | `WORKING` | `PAS` | No | `—` | กฎ 15% kVp ↔ ÷2 mAs · `+10%` พลังสกิล X-Ray (ไม่แก้ฟิสิกส์คลินิก!) |
| 20 | `rp-marker-remind` | xray / T3 / 1 | `rp-dose-meter` | `WORKING` | `PAS` | No | `—` | เตือน R/L Marker · `Target Lock` แสดงไอคอน Weakness ชัด |
| 21 | `xr-cr-caudad-arc` | xray / T3 / 1 | `xr-sid-telemeter` | `WORKING` | `PAS` | No | `—` | CR Angle ±15° · `+5% Crit` เมื่อยิงแนวตรงจากมุมได้เปรียบ |
| 22 | `xr-inverse-square` | xray / T3 / 1 | `exp-15pct-helper` | `WORKING` | `PAS` | No | `—` | Inverse Square Law (`1/d²`) · ลดดาเมจที่โดน `-8%` เมื่ออยู่ห่าง `≥ 120px` |
| 23 | `xr-scatter-buster` | xray / T3 / 1 | `rp-marker-remind` | `BROKEN` | `ACT-C` | **Yes** | `fx.skill.xray.collimator_ray` | **แก้ P0:** แยกจาก `ct_helix_sweep` → Focal Beam `175 DMG` เจาะเกราะ |
| 24 | `rp-alara-bonus` | xray / T4 / 2 | `pos-rotation-snap` | `INCOMPLETE` | `ACT-D` | **Yes** | `fx.skill.xray.alara_dome` | กาง ALARA Dome (`140 TempShield` + `-30%` scatter dmg) + เชื่อม `+25% Coins` |
| 25 | `pos-collimate-snap` | xray / T4 / 2 | `pos-rotation-snap` | `WORKING` | `PAS` | No | `—` | Collimation Assist (`src.combat.rad.iaea-radiography`) · Aim Assist cone กว้างขึ้น |
| 26 | `exp-review-xray-layers` | xray / T4 / 2 | `exp-15pct-helper` | `WORKING` | `PAS` | No | `—` | Anatomical Review · เพิ่ม `+15% Poise Break` ต่อ Boss |
| 27 | `xr-lordosis-flex` | xray / T4 / 2 | `xr-cr-caudad-arc` | `INCOMPLETE` | `PAS` | No | `—` | L-Spine Cushion (`+10% EXP` ทั้ง X-Ray & Dungeon) |
| 28 | `xr-grand-radiograph` | xray / T4 / 2 | `exp-review-xray-layers` | `BROKEN` | `ULT` | **Yes** | `fx.skill.xray.roentgen_nova` | **X-Ray Ultimate:** AoE `240 DMG` + `Stagger +60` (แก้จาก `ct_ir_burst` เดี่ยว 44) |
| 29 | `ct-renal-scanner` | ct / T1 / 1 | `pc-identifier-highlight` | `MISSING` | `SPEC` | No | `—` | **ต่อสาย UI/Dungeon:** ไฮไลต์ eGFR `<30` & Metformin + เตือนใน CT Burst |
| 30 | `ct-pitch-compass` | ct / T1 / 1 | `ct-renal-scanner` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** แสดง Pitch vs Dose trade-off + `-5% CDR` สกิล CT |
| 31 | `ct-helix-sweep` | ct / T2 / 1 | `ct-pitch-compass` | `BROKEN` | `ACT-C` | **Yes** | `fx.skill.ct.helix_sweep` | **แก้ P0:** วงแหวน 360° `150 DMG` + `status.enemy.slowed` 3s |
| 32 | `ct-dual-energy` | ct / T2 / 1 | `ct-pitch-compass` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** MAR Dual-Energy + `+15% DMG` ใส่ `streak_slime`/`mimic` |
| 33 | `ct-bolus-tracker` | ct / T2 / 1 | `ct-renal-scanner` | `BROKEN` | `ACT-C` | **Yes** | `fx.skill.ct.bolus_lock` | **แก้ P0:** Projectile ROI Lock `165 DMG` + `roi_marked (+15% crit taken)` |
| 34 | `ct-calcium-score` | ct / T2 / 1 | `ct-pitch-compass` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** ECG Gating card + `+10 MaxShield` |
| 35 | `ct-extravasation-aid` | ct / T3 / 1 | `ct-helix-sweep` | `BROKEN` | `ACT-S` | **Yes** | `fx.skill.ct.osmolar_purge` | **แก้ P0 (Digit6):** ล้าง Debuff ทีม + ฟื้น `+45 Shield` (หยุดยิง 44 DMG!) |
| 36 | `ct-drl-warden` | ct / T3 / 1 | `ct-pitch-compass` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** แจ้งเตือน DLP 85% DRL ICRP 135 + `+10 ALARA` เริ่มด่าน CT |
| 37 | `ct-care-dose` | ct / T3 / 1 | `ct-drl-warden` | `INCOMPLETE` | `PAS` | No | `—` | ATCM 3D (`+10% Coins` ทั้ง X-Ray & Dungeon) |
| 38 | `ct-bismuth-shield` | ct / T3 / 1 | `ct-drl-warden` | `INCOMPLETE` | `ACT-D` | **Yes** | `fx.skill.ct.bismuth_shield` | เกราะ `+95 TempShield` + ลดดาเมจ `-35%` 5s (พร้อม Note วางหลัง Scout) |
| 39 | `ct-air-calibration` | ct / T3 / 1 | `ct-dual-energy` | `WORKING` | `PAS` | No | `—` | Air Calibration 0 HU (`Ring Artifact`) · `-10%` ดาเมจจาก Ring Wraith |
| 40 | `ct-pediatric-preset` | ct / T3 / 1 | `ct-renal-scanner` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** Image Gently CT badge + `+15% ALARA Score` bonus |
| 41 | `ct-cone-reconstruction` | ct / T4 / 2 | `ct-extravasation-aid` | `BROKEN` | `ACT-C` | **Yes** | `fx.skill.ct.iterative_burst` | **แก้ P0:** AoE `220 DMG` + ล้างบ่อ Dose Fog บนพื้น |
| 42 | `ct-perfusion-aura` | ct / T4 / 2 | `ct-extravasation-aid` | `BROKEN` | `ACT-S` | **Yes** | `fx.skill.ct.osmolar_purge` | **แก้ P0:** ฟื้น `+50` Party Shield + `Haste (+15% CDR)` 4s |
| 43 | `ct-ssde-oracle` | ct / T4 / 2 | `ct-care-dose` | `INCOMPLETE` | `PAS` | No | `—` | SSDE TG-204 (`+10% EXP` ทั้ง X-Ray & Dungeon) |
| 44 | `ct-grand-helical` | ct / T4 / 2 | `ct-cone-reconstruction` | `BROKEN` | `ULT` | **Yes** | `fx.skill.ct.iterative_burst` | **CT Ultimate:** Volumetric `280 DMG` AoE `176px` + `+80` Boss Break |
| 45 | `mri-ferro-wand` | mri / T1 / 1 | `pc-metal-alert` | `MISSING` | `SPEC` | No | `—` | **ต่อสาย UI/Dungeon:** ไฮไลต์วัตถุโลหะ & Ferro Imp tether ล่วงหน้า |
| 46 | `mri-sar-gauge` | mri / T1 / 1 | `mri-ferro-wand` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** แสดงแถบ SAR Normal vs 1st-Level + ลดดาเมจ `sar_burn -15%` |
| 47 | `mri-zone-gatekeeper` | mri / T2 / 1 | `mri-ferro-wand` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** Checkpoint Zone I–IV + `+15 MaxShield` |
| 48 | `mri-kspace-pulse` | mri / T2 / 1 | `mri-sar-gauge` | `BROKEN` | `ACT-C` | **Yes** | `fx.skill.mri.larmor_pulse` | **แก้ P0:** ยิง RF Pulse `165 DMG` ชิ่งได้ `2` เป้า (แยกจาก `mri_gauss_shield`) |
| 49 | `mri-shim-tuning` | mri / T2 / 1 | `mri-ferro-wand` | `INCOMPLETE` | `PAS` | No | `—` | Shimming B0 (`+10% EXP` ทั้ง X-Ray & Dungeon) |
| 50 | `mri-gauss-shield` | mri / T2 / 1 | `mri-sar-gauge` | `INCOMPLETE` | `ACT-D` | **Yes** | `fx.skill.mri.gauss_shield` | **แก้ P0:** โล่ `120` + Knockback กระสุน/มอน `64px` (อัปข้อความเป็น `9-Gauss / เดิม 5-Gauss`) |
| 51 | `mri-cryo-coolant` | mri / T3 / 1 | `mri-gauss-shield` | `BROKEN` | `ACT-S` | **Yes** | `fx.skill.mri.cryo_cool` | **แก้ P0:** ล้าง `sar_burn` ปาร์ตี้ + ฮีล `+50` + ชะลอมอน `chilled` 2.5s |
| 52 | `mri-zone-interlock` | mri / T3 / 1 | `mri-sar-gauge` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** เตือนเมื่อเข้าประตู Zone IV + กัน Knockback แรงดึงแม่เหล็ก `-25%` |
| 53 | `mri-gadolinium-check` | mri / T3 / 1 | `mri-zone-gatekeeper` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** Group II GBCA guard + `+5%` Status Resistance |
| 54 | `mri-implant-lookup` | mri / T3 / 1 | `mri-zone-interlock` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** ASTM Safe/Conditional/Unsafe + `+10% DMG` ใส่ `ferro_imp` |
| 55 | `mri-parallel-sense` | mri / T3 / 1 | `mri-kspace-pulse` | `INCOMPLETE` | `PAS` | No | `—` | SENSE/GRAPPA (`+10% Coins` + `-5% CDR` สกิล MRI) |
| 56 | `mri-acoustic-care` | mri / T3 / 1 | `mri-gadolinium-check` | `WORKING` | `PAS` | No | `—` | Earplug & Panic Ball (`+1 ALARA Heart` + `-25% Stun duration` ใน Dungeon) |
| 57 | `mri-quench-wall` | mri / T4 / 2 | `mri-cryo-coolant` | `BROKEN` | `ACT-D` | **Yes** | `fx.skill.mri.cryo_cool` | **แก้ P0:** ป้องกัน Wave Quench ให้ทีม `2.5s` + ล้าง Stun (`effect.value: 2.5s`) |
| 58 | `mri-dwi-radar` | mri / T4 / 2 | `mri-parallel-sense` | `BROKEN` | `ACT-C` | **Yes** | `fx.skill.mri.larmor_pulse` | **แก้ P0:** `Reveal` ศัตรู Stealth/Mimic ใน `180px` + `200 DMG` + `+20%` Weakness |
| 59 | `mri-faraday-bastion` | mri / T4 / 2 | `mri-implant-lookup` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** RF Cage Latch + ลดดาเมจจาก `zipper_bat` `-20%` |
| 60 | `mri-superconduct-nova` | mri / T4 / 2 | `mri-quench-wall` | `BROKEN` | `ULT` | **Yes** | `fx.skill.mri.cryo_cool` | **MRI Ultimate:** AoE `280 DMG` + Party Shield `+110` + `chilled` 3s |
| 61 | `rt-isocenter-cross` | rt / T1 / 1 | `pos-t7-guide` | `MISSING` | `SPEC` | No | `—` | **ต่อสาย UI/Dungeon:** เลเซอร์ `±2mm` TG-142 + `+5% Accuracy/Crit` |
| 62 | `rt-decay-clock` | rt / T1 / 1 | `rt-isocenter-cross` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** นาฬิกา Half-Life `F-18/Tc-99m` + แสดง Countdown Buff ศัตรู |
| 63 | `rt-tungsten-wall` | rt / T2 / 1 | `rt-decay-clock` | `BROKEN` | `ACT-D` | **Yes** | `fx.skill.rt.tungsten_wall` | **แก้ P0 + `cr.combat.08`:** กางกำแพงทังสเตน `140` ดูดกลืนกระสุน 511 keV/6MV (แก้ชื่อไม่ใช้ Apron) |
| 64 | `rt-igrt-cbct` | rt / T2 / 1 | `rt-isocenter-cross` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** CBCT Bone Match + `+10% DMG` เมื่อเป้าติด `roi_marked`/`revealed` |
| 65 | `rt-dvh-oar-guard` | rt / T2 / 1 | `rt-decay-clock` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** QUANTEC OAR Guard + พันธมิตรได้รับ Shield `+10%` จากสกิล Support |
| 66 | `rt-surface-sgrt` | rt / T2 / 1 | `rt-igrt-cbct` | `WORKING` | `PAS` | No | `—` | SGRT DIBH (`+6%` Breath Window + `+5% Move Speed` ระหว่างร่ายสกิล) |
| 67 | `rt-imrt-beamlet` | rt / T3 / 1 | `rt-tungsten-wall` | `BROKEN` | `ACT-C` | **Yes** | `fx.skill.rt.mlc_strike` | **แก้ P0:** Seg-Beam `190 DMG` เลี่ยง OAR/NPC 100% |
| 68 | `rt-uptake-serenity` | rt / T3 / 1 | `rt-decay-clock` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** 55–65 min FDG Uptake alert + ฟื้น `ALARA +2` ทุก 10s เมื่อยืนนิ่งไม่โดนตี |
| 69 | `rt-vmat-arc` | rt / T3 / 1 | `rt-imrt-beamlet` | `BROKEN` | `ACT-C` | **Yes** | `fx.skill.rt.mlc_strike` | **แก้ P0:** กวาดลำแสง 360° รอบบอส `205 DMG` ไม่โดนพันธมิตร |
| 70 | `nuc-dose-calibrator` | rt (`nuc`) / T3 / 1 | `rt-decay-clock` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** Constancy `±5%` + เพิ่มเสถียรภาพ Damage Variance เป็น `0.97–1.05` |
| 71 | `nuc-fdg-glucose` | rt (`nuc`) / T3 / 1 | `rt-uptake-serenity` | `INCOMPLETE` | `PAS` | No | `—` | FDG Fasting/Glucose (`+12% EXP` ทั้ง X-Ray & Dungeon) |
| 72 | `nuc-tungsten-lblock` | rt (`nuc`) / T3 / 1 | `rt-tungsten-wall` | `INCOMPLETE` | `PAS` | No | `—` | Tungsten L-Block & Forceps (`+10% Coins` + `+15%` ระยะยิง `nuc-*`/`rt-*`) |
| 73 | `rt-bragg-convergence` | rt / T4 / 2 | `rt-imrt-beamlet` | `BROKEN` | `ACT-S/C` | **Yes** | `fx.skill.rt.isocenter_pillar` | **แก้ P0 + `cr.combat.07`:** เสาแสง Isocenter `250 DMG` + ฮีลทีม `+60` (แสดงชื่อ Isocenter Convergence) |
| 74 | `nuc-suv-clarity` | rt (`nuc`) / T4 / 2 | `nuc-dose-calibrator` | `MISSING` | `PAS` | No | `—` | **ต่อสาย Handler:** TOF PET Coincidence + `+8% Crit Rate` ใน Isotope Vault |
| 75 | `nuc-spill-kit` | rt (`nuc`) / T4 / 2 | `nuc-tungsten-lblock` | `BROKEN` | `ACT-S` | **Yes** | `fx.skill.nuc.spill_cleanse` | **แก้ P0:** ล้างบ่อกัมมันตรังสี + `decontaminated` + ฟื้น `+45 Shield` |
| 76 | `rt-photon-apotheosis` | rt (`nuc`) / T4 / 2 | `rt-bragg-convergence` | `BROKEN` | `ULT` | **Yes** | `fx.skill.rt.isocenter_pillar` | **RT/Nuc Ultimate + `cr.combat.07`:** `300 DMG` + Shield `+85` + ลดเกราะ/Buff บอส 50% |

### 12.2 EffectSpec Registry & Single Modifier Aggregator (§12.2)
แทนที่ `DungeonScene.ts:398-406` ด้วย **Data-Driven `EffectSpec[]` ต่อสกิล** (1 สกิลอาจมี Multi-Effect เช่น `mri-superconduct-nova` ทำทั้ง `aoe` + `shield` + `status`), ลงทะเบียน Handler เดียวต่อ `EffectType`, และรวม Modifier ทุกแหล่งผ่าน **`ModifierAggregator.compute(profile, activeBuffs)`** เพียงจุดเดียว:

```ts
export type EffectType =
  | 'damage' | 'projectile' | 'beam' | 'aoe' | 'dash' | 'shield'
  | 'heal' | 'buff' | 'debuff' | 'status' | 'summon' | 'reveal' | 'cleanse' | 'counter';

export type EffectTargeting = 'self' | 'single' | 'ground' | 'direction' | 'cone' | 'line' | 'party';

export interface EffectSpec {
  id: string;                 // e.g. 'eff.xray.scapula_strike'
  type: EffectType;
  power: number;              // base damage / heal / shield / distancePx (dash)
  potencyRatio: number;       // scaling factor vs player potency (e.g. 0.45)
  poiseDamage: number;        // break/stagger contribution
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
  ultCost?: number;           // 100 for Ultimates; 0 otherwise
  bypassGcd?: boolean;
  excludeAlliesAndOar?: boolean; // OAR / friendly-fire safety guard (true โดยค่าเริ่มต้นสำหรับสกิลผู้เล่น; sync ARCH §3)
  tags: string[];             // e.g. ['xray', 'pierce', 'collimation', 'safe_oar']
  applyStatusIds?: string[];
  cleanseTags?: string[];
  fx: { windup?: string; cast?: string; travel?: string; impact?: string; loop?: string; end?: string };
  sfx: AudioCueId;
  anim: string;
  timings: { windupMs: number; impactMs: number; hitStopMs: number; recoveryMs: number; cancelAfterMs: number };
}
```
- **Single Modifier Aggregator (`ModifierAggregator`):** อ่านจาก (1) `SkillTreeSystem.getModifiers()`, (2) `EquipmentSystem.getSummary()`, (3) **Equipment Set Bonuses (`#20` `set.alara_sentinel`, `set.helical_protocol`, `set.quench_warden`, `set.isocenter_vanguard`, `set.tracer_alchemist`)**, และ (4) `ActiveStatus[]` บนผู้เล่น → คืน `ComputedCombatStats` เดียวให้ `CombatCore`, `ProcedureSystem`, `DungeonSystem`, และ `UIScene` ใช้ตรงกันทั้งหมด (ไม่กระจายคำนวณหลายที่) + Emit เหตุการณ์ผ่าน Typed Event (`evt.combat.skill.*`, `evt.combat.hit`, `evt.combat.status.applied`) + `tools/validate-combat-data.mjs` ตรวจ 100% ว่าทุก `type`, `fx.*`, `status.*`, `prereq` มีตัวตนจริง

#### ตาราง Implement-Ready `EffectSpec` ครบทั้ง `27` Active Skills + `3` Core Actions
| `eff.id` | `skillId` | `type` | `power` | `potencyRatio` | `poise` | `range` | `shape` | `targeting` | `durMs` | `cdMs` | `ultCost` | `status / cleanse` | `tags` |
|---|---|---|---:|---:|---:|---:|---|---|---:|---:|---:|---|---|
| `eff.core.basic_1..3` | `basic_collimator_1..3` | `beam` | `22/24/32` | `0.35/0.38/0.50` | `8/10/20` | `240` | `line(14px)` | `direction` | `120` | `260` | `0` | `—` | `core,collimation,basic` |
| `eff.core.dodge_step` | `evasive_dodge` | `dash` | `96` (px) | `0` | `0` | `96` | `single` | `direction` | `250` (i-frame) | `4500` (`×2`) | `0` | `bypassGcd` | `core,mobility,iframe` |
| `eff.core.boss_counter` | `counter_strike` | `counter` | `110` | `0.60` | `50` | `180` | `single` | `single` | `1800` (stun) | `0` (window) | `0` | `status.enemy.stunned` | `core,counter,poise` |
| `eff.common.calming_wave` | `pc-calm-breath` | `heal` + `cleanse` | `40` | `0.25` | `0` | `128` | `circle(128)` | `party` | `0` | `10000` | `0` | cleanse `slow,scatter_fog` | `common,heal,cleanse` |
| `eff.common.triage_dash` | `common-swift-scrubs` | `dash` + `buff` | `110` (px) | `0` | `0` | `110` | `single` | `direction` | `3500` | `6000` | `0` | `status.player.triage_haste` | `common,mobility` |
| `eff.common.alara_ethos` | `com-alara-ethos` | `shield` + `cleanse` | `40` | `0.30` | `0` | `96` | `circle(96)` | `party` | `4000` | `14000` | `0` | cleanse `scatter_fog` | `common,shield,alara` |
| `eff.xray.scapula_strike` | `pos-scapula-cue` | `damage` | `125` | `0.55` | `35` | `84` | `cone(45°)` | `cone` | `5000` | `5000` | `0` | `status.enemy.armor_cracked` | `xray,melee,pierce` |
| `eff.xray.collimator_ray` | `pos-rotation-snap` | `beam` + `reveal` | `180` | `0.65` | `30` | `240` | `line(20px)` | `line` | `150` | `8000` | `0` | `status.enemy.revealed` | `xray,collimation,reveal` |
| `eff.xray.alara_dome` | `rp-alara-bonus` | `shield` + `buff` | `140` | `0.40` | `15` | `88` | `circle(88)` | `self` | `4500` | `20000` | `0` | `status.player.alara_dome` | `xray,shield,alara` |
| `eff.xray.focal_spot_beam` | `xr-scatter-buster` | `beam` | `175` | `0.65` | `35` | `260` | `line(18px)` | `line` | `150` | `9000` | `0` | `+25% vs scatter` | `xray,collimation,pierce` |
| `eff.xray.roentgen_nova` | `xr-grand-radiograph` | `aoe` | `240` | `0.90` | `60` | `144` | `circle(144)` | `ground` | `0` | `18000` | **`100`** | `status.enemy.armor_cracked` | `xray,ult,aoe,alara` |
| `eff.ct.helix_sweep` | `ct-helix-sweep` | `aoe` + `debuff` | `150` | `0.55` | `25` | `128` | `ring(40..128)` | `self` | `3000` | `7000` | `0` | `status.enemy.slowed` | `ct,aoe,slow` |
| `eff.ct.bolus_tracker` | `ct-bolus-tracker` | `projectile` | `165` | `0.60` | `25` | `220` | `single` | `single` | `4000` | `7500` | `0` | `status.enemy.roi_marked` | `ct,single,crit_mark` |
| `eff.ct.osmolar_purge` | `ct-extravasation-aid` | `cleanse` + `heal` | `45` | `0.30` | `0` | `128` | `circle(128)` | `party` | `0` | `12000` | `0` | cleanse `sar_burn,contaminated,slow` | `ct,heal,cleanse` |
| `eff.ct.bismuth_shield` | `ct-bismuth-shield` | `shield` + `buff` | `95` | `0.35` | `0` | `0` | `single` | `self` | `5000` | `11000` | `0` | `status.player.organ_shield` | `ct,shield,organ_spare` |
| `eff.ct.iterative_burst` | `ct-cone-reconstruction` | `aoe` + `cleanse` | `220` | `0.75` | `45` | `160` | `circle(160)` | `self` | `0` | `16000` | `0` | clears floor fog | `ct,aoe,reconstruction` |
| `eff.ct.perfusion_aura` | `ct-perfusion-aura` | `heal` + `buff` | `50` | `0.30` | `0` | `140` | `circle(140)` | `party` | `4000` | `14000` | `0` | `status.player.triage_haste` | `ct,heal,haste` |
| `eff.ct.grand_helical` | `ct-grand-helical` | `aoe` | `280` | `0.95` | `80` | `176` | `circle(176)` | `self` | `0` | `20000` | **`100`** | clears floor fog | `ct,ult,aoe,poise` |
| `eff.mri.gauss_shield` | `mri-gauss-shield` | `shield` + `debuff` | `120` | `0.45` | `30` | `104` | `ring(0..104)` | `self` | `4000` | `9000` | `0` | `status.player.b0_wall` + KB `64px` | `mri,shield,knockback` |
| `eff.mri.larmor_pulse` | `mri-kspace-pulse` | `projectile` | `165` | `0.60` | `20` | `240` | `single` (+chain 2) | `single` | `2500` | `8000` | `0` | `status.enemy.slowed` | `mri,rf,chain` |
| `eff.mri.cryo_cool` | `mri-cryo-coolant` | `cleanse` + `heal` | `50` | `0.30` | `15` | `144` | `circle(144)` | `party` | `2500` | `11000` | `0` | cleanse `sar_burn` / apply `chilled` | `mri,cleanse,chill` |
| `eff.mri.dwi_radar` | `mri-dwi-radar` | `reveal` + `aoe` | `200` | `0.65` | `35` | `180` | `circle(180)` | `self` | `5000` | `12000` | `0` | `status.enemy.revealed` | `mri,reveal,aoe` |
| `eff.mri.quench_wall` | `mri-quench-wall` | `shield` + `cleanse` | `140` | `0.40` | `0` | `160` | `circle(160)` | `party` | `2500` | `18000` | `0` | cleanse `stunned` + quench block | `mri,shield,aegis` |
| `eff.mri.superconduct_nova` | `mri-superconduct-nova` | `aoe` + `shield` | `280` | `0.90` | `65` | `180` | `circle(180)` | `self` | `3000` | `20000` | **`100`** | `+110` Shield + `status.enemy.chilled` | `mri,ult,shield,chill` |
| `eff.rt.tungsten_wall` | `rt-tungsten-wall` | `shield` | `140` | `0.45` | `15` | `72` | `line(72px)` | `direction` | `4000` | `8000` | `0` | `status.player.tungsten_guard` | `rt,nuc,shield,high_z` |
| `eff.rt.mlc_strike` | `rt-imrt-beamlet` | `beam` | `190` | `0.70` | `35` | `240` | `line(18px)` | `line` | `150` | `10000` | `0` | safe_oar (0 friendly fire) | `rt,precision,beam` |
| `eff.rt.vmat_arc` | `rt-vmat-arc` | `aoe` | `205` | `0.75` | `40` | `144` | `ring(32..144)` | `ground` | `300` | `9000` | `0` | safe_oar (0 friendly fire) | `rt,arc,aoe` |
| `eff.rt.isocenter_pillar` | `rt-bragg-convergence` | `aoe` + `heal` | `250` | `0.85` | `55` | `112` | `circle(112)` | `ground` | `0` | `20000` | `0` | Heal `+60` party (`cr.combat.07`) | `rt,isocenter,heal` |
| `eff.nuc.spill_cleanse` | `nuc-spill-kit` | `cleanse` + `shield` | `45` | `0.30` | `0` | `128` | `circle(128)` | `party` | `4000` | `14000` | `0` | `decontaminated` + clears spill puddles | `nuc,cleanse,shield` |
| `eff.rt.photon_apotheosis` | `rt-photon-apotheosis` | `aoe` + `debuff` | `300` | `1.00` | `85` | `144` | `circle(144)` | `ground` | `5000` | `22000` | **`100`** | `+85` Shield + `status.enemy.decayed` | `rt,nuc,ult,cr.combat.07` |

### 12.3 5 Modality Kits — ตัวตนการเล่นและข้อควรระวัง ALARA (§12.3)
*(คง ID และชื่อใน `skills.json` เดิมครบทั้ง 27 Active, แยกสาย `RT` และ `PET/NM` ชัดเจนทั้งใน Kit Design และเตรียมปูทาง `treeTab: 'nuc'` ใน Phase 6)*

1. **General X-Ray Kit (Precision Collimation & Scatter Control):**
   - *Active Skills:* `pos-scapula-cue` (`eff.xray.scapula_strike`), `pos-rotation-snap` (`eff.xray.collimator_ray`), `xr-scatter-buster` (`eff.xray.focal_spot_beam`), `rp-alara-bonus` (`eff.xray.alara_dome`), Ultimate `xr-grand-radiograph` (`eff.xray.roentgen_nova`)
   - *ตัวตน:* ยิงเส้นตรงแม่นยำ ระยะกลาง-ไกล เจาะเกราะและสลาย Scatter บนพื้นด้วย Collimation + กางโดมตะกั่วปกป้องปาร์ตี้
2. **CT Kit (Volumetric AoE Sweep, ROI Marking & Artifact Cleanse):**
   - *Active Skills:* `ct-helix-sweep` (`eff.ct.helix_sweep`), `ct-bolus-tracker` (`eff.ct.bolus_tracker`), `ct-extravasation-aid` (`eff.ct.osmolar_purge`), `ct-bismuth-shield` (`eff.ct.bismuth_shield`), `ct-cone-reconstruction` (`eff.ct.iterative_burst`), `ct-perfusion-aura` (`eff.ct.perfusion_aura`), Ultimate `ct-grand-helical` (`eff.ct.grand_helical`)
   - *ตัวตน:* คุมฝูงมอนสเตอร์ด้วยวงแหวน 360° (`Helix`), ปัก ROI Mark เพิ่ม Crit ทีม, ล้างพิษ/หมอก Dose Fog, และช่วยเพื่อนเร่ง CDR
3. **MRI Kit (Zone Guardian, Knockback, Stealth Reveal & Thermal Cool):**
   - *Active Skills:* `mri-gauss-shield` (`eff.mri.gauss_shield`), `mri-kspace-pulse` (`eff.mri.larmor_pulse`), `mri-cryo-coolant` (`eff.mri.cryo_cool`), `mri-dwi-radar` (`eff.mri.dwi_radar`), `mri-quench-wall` (`eff.mri.quench_wall`), Ultimate `mri-superconduct-nova` (`eff.mri.superconduct_nova`)
   - *ตัวตน:* Tank/Controller แท้จริง ผลักมอน+กระสุนออกจากทีม, เปิดโปงศัตรูซ่อนตัวด้วย DWI Radar, ล้าง SAR Burn/Stun ปาร์ตี้
4. **RT Kit (Isocenter Precision, OAR-Safe Beamlets & High-Z Wall):**
   - *Active Skills:* `rt-tungsten-wall` (`eff.rt.tungsten_wall`), `rt-imrt-beamlet` (`eff.rt.mlc_strike`), `rt-vmat-arc` (`eff.rt.vmat_arc`), `rt-bragg-convergence` (`eff.rt.isocenter_pillar` — แสดงชื่อ *Isocenter Convergence* ตาม `cr.combat.07`)
   - *ตัวตน:* โฟกัสดาเมจสูงตรงจุด Isocenter และหมุนกวาด Arc โดย**ไม่โดนพันธมิตร/OAR** พร้อมตั้งกำแพงทังสเตนกันกระสุน
5. **PET / Nuclear Medicine Kit (Decontamination, Decay Debuff & Coincidence Control):**
   - *Active Skills:* `nuc-spill-kit` (`eff.nuc.spill_cleanse`), `rt-photon-apotheosis` (`eff.rt.photon_apotheosis` — Ultimate ร่วมสาย RT/Nuc รอกระจายแท็บ `nuc` ใน Phase 6), พร้อม Passive `rt-decay-clock`, `rt-uptake-serenity`, `nuc-dose-calibrator`, `nuc-fdg-glucose`, `nuc-tungsten-lblock`, `nuc-suv-clarity`
   - *ตัวตน:* ล้างโซนปนเปื้อนบนพื้น (`Decontaminate`), ติดตามนาฬิกา Half-Life ลด Buff/เกราะบอสลงครึ่งหนึ่งเมื่อครบจังหวะ (`status.enemy.decayed`), และเพิ่มโบนัสจากความประณีตใน Hot Lab
- **ALARA Anti-Misconception Safeguard:** **ห้ามมีสกิลใดที่ "ยิ่งกดซ้ำ/ยิ่งใช้รังสีเยอะ ยิ่งตีแรงขึ้น"** — กลับกัน หากผู้เล่นยิง `Collimator/Beam` ซ้ำเข้าจุดที่ไม่มีเป้าหรือเปิดช่องกว้าง (`wide_exposure`) หลอด `ALARA Focus` จะลด `-3`; ในทางตรงข้าม เมื่อกดสกิลตรงจังหวะที่เป้าโดน Lock/Reveal หรือวางในระยะที่ปลอดภัย `ALARA Focus` จะเพิ่ม `+5` และปลดล็อกโบนัส **`ALARA Precision (+10% potency / shield)`**!

### 12.4 Ultimates, Hybrid Secondary Spec & Respec (§12.4)
- **Ultimates (`4` Mastery Ultimates ตาม 4 Tree Tabs ใน `skills.json` + แผนแยก `nuc` Phase 6 `[LATER-DETAIL]`):** `xr-grand-radiograph`, `ct-grand-helical`, `mri-superconduct-nova`, `rt-photon-apotheosis` (ใช้ Ultimate Gauge `100`, แสดงปุ่ม Ult เด่นบน Hotbar/Touch)
- **Hybrid / Cross-Spec (`Lv.75+`):** เมื่อปลดล็อก Secondary Spec (`secondarySpecId`) ผู้เล่นนำสกิลของสายรองมาใส่บน Hotbar 6 ช่องได้สูงสุด **`2` ช่อง** `[HYPOTHESIS]` (ไม่รวม Common Core ที่ใส่ได้อิสระ) เพื่อรักษาความชัดเจนของบทบาท Primary Spec ในปาร์ตี้ 4 คน
- **Respec Flow Fix (`SkillTreeSystem.ts:174-193`):**
  - ฟรี `0 Coins` ที่ `Lv <= 25`; หลัง `Lv.25` จ่าย `200 + 25 × Lv` Coins
  - เมื่อ Respec: คืน SP ทั้งหมด, ล้าง `unlockedSkills = []`, **ล้าง `specId = 'none'` และ `secondarySpecId = 'none'` ทุกเลเวล (แก้บั๊ก P1 `Lv>25`)**, และเคลียร์ `hotbarSlots = [null, ...]` + โหลด Presets กลับเป็นค่าตั้งต้น

### 12.5 6-Slot Hotbar Specification (`Extend HotbarSystem.ts` + `UIScene.ts`) (§12.5)
1. **Single Intent Path (`useSlot(slotIndex, aimContext)`):**
   - `Keyboard (Digit1..6 / Numpad1..6)` + `Mouse Click (UIScene slot)` + `Touch Tap (44+ CSS px)` **ทั้งหมด emit `'combat:useSlot'` (หรือ `'hotbar:triggerSlot'`) เข้าสู่ `HotbarSystem` + `CombatCore` ทางเดียวเท่านั้น** — E2E ต้องตรวจได้ 100% ว่าลำดับ Event, CD, Shield Delta, และ Damage ตรงกันทั้ง 3 Input!
2. **Drag / Swap / Clear & Loadout Presets:**
   - ในหน้า Skill Modal (`CatalogModalsView.ts`) รองรับคลิกสลับ/ลากย้าย `slot[i] <-> slot[j]` และปุ่ม `[ล้างช่อง]` (`assignSlot(i, null)`)
   - **Loadout Presets (Save v9):** เก็บ `hotbarPresets: Record<'xray'|'ct'|'mri'|'rt'|'custom1', Array<string|null>>` ให้สลับ Preset ก่อนเข้าดันเจี้ยนได้ 1 คลิก (ห้ามสลับกลางห้องสู้เพื่อกันบั๊กสลับ CD!)
3. **Visual Feedback บนแต่ละช่อง Hotbar:**
   - **Icon + Keybind Badge (`1..6`)** + ชื่อย่อไม่ตัดขาดกลางคำ
   - **Pixel Cooldown Overlay:** วาด Overlay แบบ Fill แนวตั้งลง 12–16 ขั้นพิกเซล (`12 steps` discrete integer height!) + ตัวเลขวินาทีทศนิยม 1 ตำแหน่ง (`3.4s`)
   - **GCD Sweep (`600 ms`):** แถบแสงวิ่งลงพร้อมกันทั้ง 6 ช่อง (ยกเว้นช่องที่เป็น Defensive/Dash ที่ไม่ติด GCD)
   - **Charges Badge:** มุมขวาล่างสำหรับสกิลมี Charges (เช่น Dash `×2`)
   - **Invalid Reason State:** ขึ้นขอบสี `#EF4D65` สั้น `250ms` + Micro-toast ระบุเหตุผล (`CD / Out of Range / No Target / Stunned`)
   - **Press, Queued & Confirmed Hit Feedback:** กดแล้วยุบ `1px` (`press`), ถ้าอยู่ใน `120ms` Buffer ขึ้นกรอบกะพริบทองอ่อน (`queued`), เมื่อ `CombatCore` ยิงจริงเล่น `fx.ui.hotbar.slot_trigger` และเมื่อ CD หมดเล่น `fx.ui.hotbar.ready_glint` (`#6`)

### 12.6 Balance Matrix (DPS / TTK / Heal / Shield) & Headless Simulation Plan (§12.6)
*(ตัวเลขฐานเทียบตัวละคร `Lv.25–30`, Gear ระดับ Dungeon 1–2, `potency ≈ 60`, รวม Basic 3-hit Chain ระหว่างรอสกิล CD `[HYPOTHESIS]`)*

| Kit / Role | Basic DPS | Active Burst/Rotation DPS | Sustained Combined DPS | Heal / min | Shield / min | เป้า TTK Mob (`HP 80`) | เป้า TTK Boss (`HP 280` + P1–P3) | บทบาทหลักใน 4P Co-op |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **General X-Ray** (Single/Line) | `52` | `+38` (`Scapula + Ray`) | **`90`** | `240` (`Calm Wave`) | `420` (`ALARA Dome`) | `~3.5 s` | `~95 s` (solo + AI) | Single-Target / Pierce / ALARA Shield |
| **CT** (AoE / Cleanse) | `48` | `+42` per target (AoE) | **`90`** (2+ mobs `135`) | `380` (`Purge/Perf`) | `510` (`Bismuth/Perf`) | `~4.2 s` (2 ตัวพร้อมกัน) | `~100 s` | Multi-target Sweep / Cleanse / Crit Mark |
| **MRI** (Tank / Control) | `45` | `+28` (`Larmor + DWI`) | **`73`** | `270` (`Cryo Cool`) | `800` (`Gauss + Quench`) | `~4.8 s` | `~115 s` | Frontline Tank / Pushback / Reveal Mimics |
| **RT / NucMed** (Sniper / Support) | `50` | `+40` (`MLC + VMAT`) | **`90`** | `360` (`Isocenter/Spill`) | `720` (`Tungsten + Spill`) | `~4.0 s` | `~95 s` | OAR-Safe Burst / High-Z Shield / Spill Cleanse |

- **แผน Headless Simulation Verification (`tests/sim/combatBalance.test.ts` — เขียนเฉพาะแผน, ยังไม่แก้โค้ด):**
  1. สร้าง `HeadlessCombatBot` รันบน `CombatCore` แบบ Pure TS (`0` Phaser import) ด้วย Fixed Step `dt = 50 ms` (`20Hz`)
  2. จำลอง **`10,000` รอบต่อ Kit × 4 Difficulties** ด้วย Seeded PRNG (`seed = 1..10000`)
  3. **Pass Thresholds:** (a) Clear Rate ระดับ Normal ≥ `96%` สำหรับ Bot ที่หลบ Telegraph 75% และตอบ Burst ถูก, (b) Variance ระหว่าง DPS ของ X-Ray / CT / RT ไม่ต่างกันเกิน `±12%` บน Boss เดี่ยว, (c) `TTK` จริงอยู่ในช่วงตาราง §6.3, (d) `0` กรณี Infinite Stun-Lock หรือ NaN/Over-4-digit Damage (`> 9,999`), (e) Equip → Unequip ทุกชิ้นค่า Stat กลับมาเท่าเดิมเป๊ะ 100% (`rpg` skill check!)

---

## 13. Skill Usage Log (§8.4)

| Date | Agent | Skill / Source | Paths Read | Commands Executed | Output Produced | Status | Limitations / Notes |
|---|---|---|---|---|---|---|---|
| `2026-11-29` | `combat-designer` | `rpg`, `game-feel`, `input-systems`, `game-ai`, `phaser-2d-game`, `game-ui-frontend`, `sprite-pipeline`, `radtech-pixel-art-direction`, `phaser-engineer` (`manual ตาม SKILL.md`) | `brief_extracted.md` (§0-1, §3-6, §11-13), `docs/{NEXT_COMBAT_AUDIT,NEXT_SKILL_ROUTING,NEXT_PIXELFX_COMBAT_PLAN,NEXT_RESEARCH_REFERENCES,NEXT_CONTENT_REVIEW,NEXT_SKILL_TREE,NEXT_DECISION_LOG,NEXT_DUNGEON_DESIGN}.md`, `docs/next/combat/evidence/research-sources.md`, `src/data/{skills,dungeons,items,fellows,assets.manifest,achievements}.json`, `src/systems/{EquipmentSystem,ProcedureSystem,SkillTreeSystem,HotbarSystem,CollectionSystem,DungeonSystem,FellowSystem,FxSafety}.ts`, `src/scenes/{DungeonScene,UIScene}.ts`, `src/ui/{FxManager,TouchControls}.ts`, `src/ui/modals/{DungeonOverlayView,FellowPartyModalView,CatalogModalsView,SettingsModalView}.ts`, `src/core/{EventBus,InputManager,SaveManager,ThaiText}.ts`, `art/palette/radtech.palette.json`, `public/assets/dungeon-crypt.json`, `index.html`, `src/main.ts`, `SKILL.md` ×9 | Read-only Node & PowerShell checks (`skills.json` 76 nodes / 95 SP / 27 active verification, `quests.json`/`GameStore.ts` 99 SP check, `src/ui` file inventory) | `docs/NEXT_COMBAT_DESIGN.md` | Passed | `.agents/references/*` symlinks missing (used `phaser-engineer` & `.agents/skills/*/SKILL.md` directly); UI verified 100% `UIScene` Phaser `zoom=1` (no HTML DOM overlay); flagged `95 SP` vs `99 SP` drift and `cr.combat.01..09` for SME review. |
