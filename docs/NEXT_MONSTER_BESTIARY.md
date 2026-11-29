# RADTECH PIXEL — Monster Bestiary, AI Architecture & Boss Design (`docs/NEXT_MONSTER_BESTIARY.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-29
- **Commit SHA:** `bc4c2b5be431d38476c68f338da40fd0f042be74b7a` (`branch: plan/combat-dungeon`)

> [!IMPORTANT]
> **Clinical & Simulation Safety Disclaimer:** **"เกมนี้เป็น simulation เพื่อการเรียนรู้ ไม่ใช่ clinical protocol"** (`SIMULATION ONLY · NOT FOR DIAGNOSIS OR CLINICAL USE`) — มอนสเตอร์ มินิบอส และบอสทุกตัวในเกมเป็นตัวแทนเชิงสัญลักษณ์ของ **Artifact, Noise หรือความผิดพลาดเชิงเทคนิค/ความปลอดภัยในโลกจำลองของภาพ (`Simulated Image World`)** เท่านั้น **ห้ามมีผู้ป่วย บุคลากร โรค (เช่น มะเร็ง) หรือมนุษย์เป็นศัตรูโดยเด็ดขาด (`Brief §5`)**

---

## สรุป (Executive Summary)
1. **แก้ปัญหา Static AI จาก Phase 0 Audit (`#11`):** ปัจจุบันมอนสเตอร์ทั้ง `5` ชนิดและบอส `5` ตัวใน `DungeonScene.ts:331-520` ไม่เดิน ไม่หันหน้า และเสกวงกลมใต้เท้าผู้เล่นเหมือนกัน 100%; แผนนี้แทนที่ด้วย **Hierarchical FSM (HFSM) + Attack Token Pool + Threat Table + `GridPathfinder` A\*** ที่รันบน `CombatCore` Pure TS แชร์กับ Colyseus Server ได้
2. **9 Monster Archetypes ครบทุกบทบาท:** นิยามครบทั้ง `Basic`, `Ranged`, `Charging`, `Tank`, `Support`, `Controller`, `Elite (Affix Layer)`, `Mini Boss` (`2` Phases, `3–4` Mechanics), และ `Final Boss` (`3` Phases, `6–8` Mechanics) พร้อมระบบ **Break Gauge** แทนการโดน Stun ตรง ๆ และ Counter Window ที่มีสัญญาณภาพ/เสียงชัดเจน
3. **Full Roster 5 ดันเจี้ยน + Fantasy vs Reality (`§5`, `#14`):** ต่อยอดรหัสเดิมทั้งหมดใน `src/data/dungeons.json` (`Mottle Slime`, `Artifact Mimic`, `Scatter Bat`, `Ferro Imp`, `Foggy Grid Wraith`, และ 5 บอสใหญ่) พร้อมเพิ่มมอนสเตอร์และมินิบอสเฉพาะทางครบทุกแผนก (`Lead Baffle Golem`, `Extravasation Ooze`, `Misaligned Laser`, `Muscle Thief FDG`, `Osmolar Slime`, `Cryo Wisp`, `Laser Golem`, `Glucose Shade`) และลงรายการ `Dose-Creep` (`cr.combat.01`) / `Brown-Fat Mimic` (`cr.combat.05`) ให้ SME ตรวจ
4. **Difficulty Scaling แบบเพิ่มกลไกจริง:** โหมด `Advanced / Expert / Master` เพิ่มพฤติกรรมใหม่ Affix ใหม่ และลดเวลา Telegraph อย่างมีเพดานปลอดภัย (`>= 800 ms`) ไม่ใช่แค่คูณ HP (`HP bloat`)
5. **Monster Codex & Combat Art Checklist (`#5`):** ขยาย `CollectionSystem.ts` (`5` Boss Cards → `19` Codex Entries พร้อม Drop Rate เปิดเผย 100% และข้อความ `"ในความจริง"`) และกำหนด Sprite Spec ตรงตาม Master Palette `51` สี, ขอบ `1px #141A33`, Pivot ที่เท้า `(0.5, 1)` (แก้บั๊ก `(0.5, 0.5)` ใน `DungeonScene.ts:337`), และ Size Tier เทียบ `Somchai 32×48`

## สมมติฐาน (Assumptions)
1. **Extend Before Rebuild:** คงรหัส `enemy.*` และ `boss.*` ที่มีอยู่ใน `src/data/dungeons.json` ทั้งหมดเพื่อไม่ให้ Save v8 (`legacyState.defeatedMonsters` / `codexCards`) พัง แล้วแยก Variant เฉพาะดันเจี้ยนเป็นชนิดใหม่หรือ Config พฤติกรรมที่ชัดเจน
2. **Phase Fidelity:** มอนสเตอร์และบอสของ **MVP (`dungeon.scatter_crypt`: `mottle_slime`, `artifact_mimic`, `scatter_bat`, `lead_baffle_golem`, `boss.fog_wraith`, `boss.lord_scatter`)** ระบุสเปก **Implement-Ready** ครบทุกตัวเลข Timer, Hitbox และ `fx.*`; ส่วนของดันเจี้ยน `2–5` เป็น **Design-Ready `[LATER-DETAIL]`** ครบทุกหมวดและช่วงตัวเลข; ค่าที่ยังไม่ได้รัน Playtest/Bot Sim ติดป้าย `[HYPOTHESIS]`
3. **Deterministic Co-op AI:** การตัดสินใจ AI, การเลือกเป้าจาก Threat, และการแจก Attack Token รันที่ `20 Hz` Fixed Tick ใน `CombatCore` ด้วย Seeded PRNG (`runSeed`), ปราศจาก Phaser API ใด ๆ

## การตัดสินใจหลัก (Key Decisions)
เชื่อมโยงไปยัง `docs/NEXT_COMBAT_DECISIONS.md` (และ `#14` `research-sources.md`):
- **HFSM + Attack Tokens (`dec.combat.04`):** เลือก HFSM (แทน Pure BT หรือ Utility เต็มรูปแบบ) คู่กับ DOOM-style Attack Token Pool (`src.combat.eng.doom-attack-tokens`) เพื่อให้ง่ายต่อการ debug, deterministic บน `20Hz` Colyseus Server, และกันการรุมยิงพร้อมกันจนหลบไม่ได้
- **Break Gauge & Counter Windows (`dec.combat.05`):** Mini-Boss/Boss ต้าน Stun ตรง ๆ แต่มี Break Gauge (`0..100`) และ Golden Counter Window (`1,200 ms`) เพื่อให้สกิล Poise, Dodge Counter และ Boss Clinical Burst เชื่อมเป็นระบบเดียว (`src.combat.eng.boss-design-gdc`)
- **Zero Human/Disease Enemy Policy (`Brief §5`, `dec.combat.17`, `cr.combat.01/.03/.05`):** ศัตรูทั้งหมดต้องเป็นตัวแทนของ Noise/Artifact/Safety Error (เช่น `Muscle Thief FDG` แสดงตัวเป็นก้อนคลื่นพลังงาน/เงา brown-fat artifact ในภาพจำลอง ไม่ใช่รูปร่างผู้ป่วย) และปรับชื่อแสดงผลตาม SME Queue
- **Pivot `(0.5, 1)` Migration & Sprite Lock (`Brief §3`, `dec.combat.07`, `#5` `docs/NEXT_SKILL_ROUTING.md` §4):** แก้ `DungeonScene.ts:337` จาก `(0.5, 0.5)` เป็น `(0.5, 1)` ระดับเดียวกับผู้เล่นเพื่อทำ `Y`-depth sorting และ Ground Shadow ได้ถูกต้องตาม Art Lock `51` สี (`radtech.palette.json`)

## คำถามที่ค้าง (Open Questions)
1. **`cr.combat.01` (`Dose-Creep` CT vs DR):** ยืนยันการคง ID `boss.dr_dose_creep` ใน CT โดยปรับข้อความให้สอนทั้ง **CT Image/Phase Creep** (`ICRP 135 DRL`) และ **DR Exposure Creep** (`AAPM TG-116`) หรือต้องการแยกตัวใหม่?
2. **`cr.combat.05` (`Brown-Fat Artifact Mimic` / `Muscle Thief FDG`):** ยืนยันการใช้ชื่อและคำอธิบายว่า `"สภาพแวดล้อมเย็น/ภาวะเกร็งกล้ามเนื้อทำให้ FDG จับผิดตำแหน่ง"` เพื่อไม่ให้ผู้เรียนเข้าใจว่าโทษตัวผู้ป่วย
3. **จำนวน Attack Tokens บน Co-op 4P:** ตั้ง Token Pool พื้นฐาน `2` ใบ (Solo) → `4` ใบ (4P Co-op) `[HYPOTHESIS]` เหมาะสมกับขนาดห้อง `16×16` tiles หรือควรปรับตาม Playtest?

---

## 1. 9 Monster Archetypes Specification (§13.1)

| # | Archetype | 1. บทบาทใน Encounter | 2. AI Modules | 3. Attack Patterns | 4. Telegraph (รูปทรง & ขั้นต่ำ) | 5. Counterplay (วิธีแก้ของฝ่ายผู้เล่น) | 6. สกิลสายที่ได้เปรียบ | 7. ช่วง Stat (`Lv.12 → Lv.62` `[HYPOTHESIS]`) |
|---:|---|---|---|---|---|---|---|---|
| 1 | **Basic (`Skirmisher/Chaser`)** | กดดันระยะใกล้-กลาง, เติมจำนวนใน Wave, ให้ผู้เล่นฝึก Basic 3-Hit + Spacing | `Sensor(220px)`, `GridA*`, `MeleeSwarm`, `Token(1)` | เดินเข้าประชิด (`36px`) แล้วตบ/พ่นจุด Mottle ระยะสั้น CD `2.2s` | Circle รอบตัว (`r=26px`, `1,200ms` Normal) หรือ Front Arc | ถอยก้าวเดียว (Walk/Dash) แล้วสวน Basic Combo | ทุกสาย / `CT Helix Sweep` กวาดฝูง | HP `55–180` · Spd `52–68 px/s` · Dmg `10–22` · Poise `20` |
| 2 | **Ranged (`Artillery / Scatter`)** | บังคับให้ผู้เล่นขยับหลบมุมและพุ่งข้ามพื้นที่ไปจัดการตัวหลัง | `Sensor(280px)`, `KiteMaintain(110–180px)`, `ConeAim`, `Token(1)` | ยืนรักษาระยะ ถอยหนีเมื่อโดนประชิด แล้วยิงโปรเจกไทล์หรือ **90° Scatter Cone** | Line Track หรือ **90° Cone** (`radial hatch`, `1,200ms`) | เดินอ้อมตั้งฉาก `90°` หรือ Dash ทะลุเข้าประชิดแล้วขัดจังหวะ | `X-Ray Collimator Ray` (ระยะไกล), `RT MLC Strike` | HP `65–190` · Spd `48–64 px/s` · Dmg `12–28` · Poise `25` |
| 3 | **Charging (`Ambush / Dasher`)** | ลงโทษคนที่ยืนนิ่ง, ทำลายจังหวะแคมป์, สอนเรื่อง Artifact/Metal Hazard | `DisguiseStealth`, `ChargeLock`, `WallBounceRecovery`, `Token(2)` | ปลอมตัว/ซ่อนในฉาก → ตะโกน `!` → ชาร์จเส้นตรงความเร็วสูง `220 px/s` ชนกำแพงแล้ว Recover `1.2s` | **Line Lane** (`width 28px`, ยาว `160px`, ลูกศรชี้ทิศ `1,200ms`) | หลบฉากด้านข้างให้ชนกำแพง แล้วรุมตีช่วง Recover หรือใช้ **Reveal** เปิดโปงก่อน! | `MRI DWI Radar` (`reveal`), `X-Ray Collimator`, `Dash` | HP `75–210` · Spd `65 (charge 220)` · Dmg `16–32` · Poise `35` |
| 4 | **Tank (`Shield / Escort`)** | ยืนขวางทาง, กางโล่ด้านหน้ากัน Ranged, **คุ้มกัน Mini-Boss/Boss** | `FrontlineGuard`, `BossEscortIntercept`, `FrontalShield`, `Token(1)` | เดินช้าถือกำบังด้านหน้า (ลดดาเมจจากด้านหน้า `50%`), กระแทกโล่ผลัก + กางบัฟให้เพื่อน | Half-Circle Front Slam (`r=34px`, `1,300ms`) + โล่เรืองแสงด้านหน้า | อ้อมยิงด้านหลัง/ด้านข้าง, ใช้ท่าเจาะเกราะ, หรือใช้ `MRI Push` ผลักเปิดมุม | `X-Ray Scapula Strike` (`armor_cracked`), `RT MLC` (ตีอ้อม/ทะลุ), `CT Helix` | HP `130–340` · Spd `36–46 px/s` · Dmg `14–30` · Poise `60` |
| 5 | **Support (`Buffer / Hazard Zone`)** | ฮีล/บัฟเกราะให้มอนสเตอร์อื่น หรือสร้างบ่อพิษ/ปนเปื้อนบังคับให้ทีมสลับตำแหน่ง | `AllyLocator`, `SafeDistanceKeep(160px)`, `PuddleSpawner`, `Token(1)` | ร่ายบัฟเกราะให้ Tank/Boss หรือโปรยบ่อ Hazard บนพื้น (`extravasation`, `spill`) ทุก `4.5s` | Ground Ring สีเขียว-แดง (`pulse border`, `1,300ms`) + เส้นโยงเชื่อมเพื่อน | Focus ตัด Support ก่อน, ใช้สกิล `Cleanse` ล้างบ่อ, หรือใช้ Stun/Slow ขัดร่าย | `CT Osmolar Purge`, `Nuc Spill Kit`, `CT Bolus Mark` | HP `70–200` · Spd `46–58 px/s` · Dmg `8–18` (+DoT `4/s`) · Poise `25` |
| 6 | **Controller (`Pull / Tether / Displacement`)** | ดึงผู้เล่นเข้าโซนอันตราย (Ferro Pull), ยิงเส้นเลเซอร์ขวางห้อง, หรือดูด Resource | `ZoneAnchor`, `LineOfSightBeam`, `TetherPull`, `Token(2)` | ปล่อยโซ่/แรงดึงดูดเข้าหากลางห้อง (MRI), เลื่อน Laser Barrier แบ่งห้อง (RT), หรือล็อกขยับ | **Tether Line** + แถบเตือนทิศแรงดึง (`1,300ms`) หรือ Laser Sweeper | กาง Zone/Wall Shield (`5/9-Gauss`, `Tungsten`), Dash สวนแรงดึง, หรือเหยียบสวิตช์ปรับ | `MRI 5/9-Gauss Shield`, `RT Tungsten Wall`, `Triage Dash` | HP `90–240` · Spd `40–55 px/s` · Dmg `14–26` · Poise `40` |
| 7 | **Elite (`Affix Overlay Layer`)** | **ชั้น Affix ซ้อนทับ** มอนสเตอร์ทุกชนิดในห้องที่ลึกขึ้น/ความยาก `Advanced+` เพื่อสร้างความท้าทายใหม่ | `AffixModifierComponent` (ซ้อนบน Archetype หลัก; 1 Affix Advanced, 2 Master) | คงท่าเดิม + ท่าพิเศษจาก `affix.*` (`collimated_armor`, `scatter_aura`, `haste_drift`, `artifact_cloak`) | ขอบตัวเรืองทอง-แดง + สัญลักษณ์หัวข้อ Affix + วง Aura ชัดเจน | อ่านป้าย Affix บน Nameplate แล้วแก้ให้ถูก (เช่น Aura → ยิงไกล, Cloak → Reveal) | สายที่ตรงกับ Affix นั้น | HP `×1.6–2.0` · Dmg `×1.25` · Poise `75` · Guaranteed Token +1 |
| 8 | **Mini Boss (Stage 3)** | บททดสอบประจำ Stage 3 (`2 Phases`, `3–4` Mechanics) ก่อนเข้าห้องบอสใหญ่ | `BossHFSM(2-Phase)`, `BreakGauge(100)`, `MinionCaller`, `PatternDeck` | Phase 1: `2` ท่าหลัก → `50% HP` Phase Transition + เรียกพวกรอบแรก → Phase 2: เพิ่มท่าซิกเนเจอร์ + Breakable Shield | วง/กรวย/เลเซอร์ขนาดใหญ่ (`r=40–72px`, `>=1,000ms`) + วงสีทอง Break Shield | ทำลายเกราะด้วยกลไกเฉพาะ, อัด Poise เติม Break Gauge ให้ล้ม 2.4s | ทุกสาย + สายประจำดันเจี้ยนนั้น (`weaknessTag`) | HP `160–420` (ตามด่าน/Party) · Break `100` · CD `1.65→1.4s` |
| 9 | **Final Boss (Stage 4)** | ไคลแมกซ์ประจำดันเจี้ยน (`3 Phases`, `6–8` Mechanics + 2 Clinical Bursts + Soft Enrage) | `BossHFSM(3-Phase)`, `BreakGauge`, `BurstCoordinator`, `CounterWindow`, `EnrageClock` | `P1 (100–70%)` → Burst #1 + Shield Phase → `P2 (70–30%)` + Summon Escort → Burst #2 → `P3 (30–0%)` + Counter Window & Soft Enrage | ครบทุกทรง + Counter Ring ทอง `1,200ms` + Audio Warn ก่อนปล่อยท่าใหญ่ | หลบ Telegraph + เก็บ ALARA + ตอบ Clinical Burst ทำลายเกราะ + กด Counter ตอนบอสเปิดช่อง | ปาร์ตี้ประสาน Role (หรือ Solo + 3 AI Fellows) | HP `280–680` (Solo) × Party Mult · Break `100` · Enrage `180–240s` |

---

## 2. Complete `MonsterDef` Data Schema & MVP Sample (§13.2)

```ts
export type EnemyArchetype =
  | 'basic' | 'ranged' | 'charging' | 'tank' | 'support' | 'controller' | 'mini_boss' | 'final_boss';
export type SizeTier = 'mob_32' | 'miniboss_48' | 'boss_64';

export interface MonsterDef {
  id: string;                     // canonical e.g. 'enemy.mottle_slime', 'boss.lord_scatter'
  nameTh: string;
  nameEn: string;
  archetype: EnemyArchetype;
  dungeonIds: string[];           // e.g. ['dungeon.scatter_crypt']
  level: number;
  sizeTier: SizeTier;
  spriteKey: string;              // manifest atlas key
  framePrefix: string;            // e.g. 'enemy-mottle-slime'
  pivot: { x: 0.5; y: 1 };        // STRICT feet anchor
  hitboxPx: { w: number; h: number; offsetX: number; offsetY: number };  // physical collider
  hurtboxPx: { w: number; h: number; offsetX: number; offsetY: number }; // attack hit receiver
  animations: Array<'idle' | 'move' | 'windup' | 'attack' | 'recover' | 'hit' | 'defeat' | 'spawn' | 'phase_transform'>;

  // Combat Stats
  maxHp: number;
  armor: number;                  // K=100 mitigation
  maxPoise: number;               // regular mobs stagger threshold; bosses use breakGauge=100
  usesBreakGauge: boolean;
  moveSpeedPx: number;
  attackRangePx: number;
  attackCooldownMs: number;
  attackDamage: number;
  telegraphMinMs: Record<'normal' | 'advanced' | 'expert' | 'master', number>;

  // AI & Threat
  aiBehaviorId: string;           // HFSM sub-profile (alias/ref aiProfileId ใน NEXT_COMBAT_ARCHITECTURE.md §3.B)
  aiProfileId?: string;
  aggroRadiusPx: number;
  leashRadiusPx: number;
  targetPriority: 'nearest' | 'highest_threat' | 'lowest_shield' | 'healer_support' | 'tank_first';
  threatModifier: number;         // e.g. 1.0 normal, 1.5 tank focus
  attackTokenCost: 1 | 2;
  skills: string[];               // enemy skill/pattern IDs
  patterns?: unknown[];           // synced AttackPatternDef[] contract ใน NEXT_COMBAT_ARCHITECTURE.md §3.B

  // Affinities, Loot & Education
  weaknessTags: string[];         // e.g. ['collimation', 'xray'] -> 1.35x dmg
  resistTags: string[];           // e.g. ['unfocused_aoe'] -> 0.70x dmg
  statusImmunities: string[];     // e.g. ['stun'] on bosses (redirected to Break Gauge)
  specialMechanic: string;
  spawnRule: { maxConcurrent: number; respawnAllowed: boolean; escortOf?: string };
  lootTableId: string;            // aligned with #20 loot.*
  codexEntryId: string;           // aligned with codex.*
  fx: { attack: string; telegraph: string; hit: string; defeat: string };
  sfx: { windup: string; attack: string; hit: string; defeat: string };
  realConceptTh: string;          // 1-line "ในความจริง"
  realConceptEn: string;
  srcIds: string[];               // #14 src.* / cr.*
}
```

### ตัวอย่าง `MonsterDef` ระดับ Implement-Ready (MVP: `enemy.mottle_slime` & `enemy.scatter_bat`)
| Field | `enemy.mottle_slime` (MVP Basic/Ranged) | `enemy.scatter_bat` (MVP Ranged 90° Cone) |
|---|---|---|
| `spriteKey / framePrefix / sizeTier` | `dungeon-crypt` / `enemy-mottle-slime` / `mob_32` (`32×32`) | `dungeon-crypt` / `enemy-scatter-bat` / `mob_32` (`32×32`) |
| `pivot / hitboxPx / hurtboxPx` | `(0.5, 1)` / `16×10` / `22×20` | `(0.5, 1)` / `16×10` / `24×22` |
| `maxHp / armor / maxPoise` | `60` / `10` / `20` | `80` / `15` / `25` |
| `moveSpeedPx / range / CD` | `54 px/s` / `120 px` / `2200 ms` | `62 px/s` (kite `100–170px`) / `165 px` / `1900 ms` |
| `telegraphMinMs` (`N/A/E/M`) | `1200 / 1050 / 950 / 850 ms` | `1200 / 1000 / 900 / 800 ms` |
| `aggro / leash / tokenCost` | `190 px` / `280 px` / `1` | `230 px` / `320 px` / `1` |
| `weaknessTags / resistTags` | `['collimation', 'reconstruction']` / `[]` | `['collimation', 'scatter_control']` / `[]` |
| `specialMechanic` | แตกเม็ด Noise พ่น 1 ลูก + ทิ้งบ่อ Grain เล็ก `r=18px` (`1.8s`); ตายแล้วกระจายช้า ๆ เตือน `800ms` (ไม่ทำดาเมจทันที!) | รักษา `90°` ด้านข้างผู้เล่น แล้วเปิด **90° Compton Scatter Cone** (`fx.telegraph.dungeon.scatter_cone90`) |
| `lootTableId / codexEntryId` | `loot.mob.mottle_slime` / `codex.enemy.mottle_slime` | `loot.mob.scatter_bat` / `codex.enemy.scatter_bat` |
| `fx` (`#6`) | `attack: fx.enemy.slime.mottle_shot`, `telegraph: fx.telegraph.dungeon.scatter_circle`, `defeat: fx.dungeon.prop.enemy_poof` | `attack: fx.enemy.bat.compton_cone`, `telegraph: fx.telegraph.dungeon.scatter_cone90`, `defeat: fx.dungeon.prop.enemy_poof` |
| `srcIds` | `src.rad.aapm-tg116`, `src.combat.rad.iaea-radiography` | `src.combat.rad.iaea-radiography`, `src.reg.iaea-gsr3` |

---

## 3. Monster AI Architecture (§13.3)

### 3.1 ตารางเปรียบเทียบ AI Architecture (เลือก HFSM + Attack Tokens)
| เกณฑ์ประเมิน | Finite State Machine (FSM เดี่ยว) | **Hierarchical FSM (HFSM) + Attack Tokens ★** | Behavior Tree (BT) | Utility AI |
|---|---|---|---|---|
| **ความยากในการพัฒนา/ดูแล** | ง่ายตอนเริ่ม แต่แตกเป็น Spaghetti เมื่อเพิ่ม Stun/Enrage/Leash ทุกตัว | **ดีเยี่ยม** — Parent State (`CombatAlive`, `Stunned`, `Defeated`) จัดการ Exit ร่วมกัน ส่วนลูกแยกเฉพาะ Archetype | ปานกลาง — ต้องเขียน Blackboard + Node Decorators | สูง — ต้องจูน Curve น้ำหนักทุกปัจจัย |
| **การ Debug (บน Dev Overlay)** | ง่าย | **ดีเยี่ยม** — อ่าน State คู่เดียวชัดเจน (`Combat > Windup`) พร้อม Timer ที่เหลือ | ปานกลาง (ต้องไล่ Tree traversal) | ยากกว่า (ต้อง log score matrix) |
| **ความเป็น Data-Driven** | ต่ำ-ปานกลาง | **สูง** — ดึงตาราง Timer, Transition, `AttackPatternDef[]` จาก JSON ต่อชนิด | สูงมาก | สูง |
| **ประสิทธิภาพ (60 FPS Mobile)** | สูงมาก `O(1)` | **สูงมาก `O(1)`** — ไม่ allocate object ใหม่ต่อเฟรม, อัปเดต Perception `5–10 Hz` | ต่ำกว่าเล็กน้อย (traverse ต่อ tick) | ต่ำกว่า (คำนวณ score ทุกตัวเลือก) |
| **การรัน Deterministically บน Server** | ดี | **ดีเยี่ยม** — Pure TS State Transitions + Fixed Tick `20Hz` + Seeded PRNG ไม่พึ่ง Async/Coroutine | ดี | ดี (ถ้าไม่มี float drift) |

> **ข้อสรุปสถาปัตยกรรม (`src.combat.eng.gpp-patterns`, `src.combat.eng.game-ai-pro`, `src.combat.eng.doom-attack-tokens`):** ใช้ **HFSM** (10 States มาตรฐาน) ร่วมกับ **Perception Blackboard (`5–10 Hz`)** → **Decision + Attack Token Request** → **`GridPathfinder` A\*** → **Priority-Truncated Steering** → **Phaser Animation** (`game-ai` skill architecture)

### 3.2 HFSM State Diagram (GitHub-Renderable Mermaid)
```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Patrol : patrolTimer >= 2.5s
    Idle --> Detect : targetInAggro && hasLoS
    Patrol --> Detect : targetInAggro && hasLoS
    Patrol --> Idle : reachedWaypoint

    state CombatAlive {
        Detect --> Chase : reactionDelay 250ms done
        Chase --> AttackWindup : inRange && cooldown==0 && tokenAcquired
        Chase --> Enraged : bossHpPct <= 30 || enrageTimer >= max
        AttackWindup --> Attack : windupTimer >= telegraphMinMs
        Attack --> Recover : attackFramesDone
        Recover --> Chase : recoverTimer done
        Enraged --> AttackWindup : inRange && enragedCd==0
    }

    CombatAlive --> Stunned : poiseBroken || burstShatter || hitStun
    Stunned --> Chase : stunTimer == 0
    CombatAlive --> Idle : distFromAnchor > leashRadius - Reset HP/Threat
    CombatAlive --> Defeated : hp <= 0
    Stunned --> Defeated : hp <= 0
    Defeated --> [*]
```

### 3.3 ตาราง State Transitions, Timers และกติกาความปลอดภัย AI
| State | เงื่อนไขเข้า (Entry) | กิจกรรมขณะอยู่ใน State | Timer / Hysteresis (`game-ai` skill) | เงื่อนไขออก (Exit) |
|---|---|---|---|---|
| `Idle` | Spawn / หลุด Leash | ยืน Animation `idle`, รีเซ็ต Threat Table เมื่อหลุด Leash | `minStay: 400ms` (กัน State Flicker) | `Patrol` (เมื่อ `2.5s`) / `Detect` |
| `Patrol` | ครบ Idle wait | เดินช้า (`0.5×` speed) ระหว่าง Patrol Nodes รอบ Anchor | ตรวจ Perception ทุก `200ms` (`5 Hz`) | ถึงจุด → `Idle`; พบเป้า → `Detect` |
| `Detect` | เป้าเข้า `aggroRadius` + Raycast ผ่านผนัง | เล่น `fx.ui.combat.exclaim_alert` (`!`), หันหน้าหาเป้า (ให้เวลาผู้เล่นรู้ตัว!) | **`reactionDelay: 250–350 ms`** (ห้ามยิงทันทีใน 0ms!) | ครบ Delay → `Chase` |
| `Chase` | หลัง `Detect` / หลัง `Recover` | เดิน A* บน `WalkGrid` (`16×16`) หาตำแหน่งโจมตีที่เหมาะกับ Archetype (Kite ถ้าเป็น Ranged), ขอ Attack Token | **Repath เมื่อเป้าขยับ `>= 16px` หรือทุก `350ms` (Staggered)**; Leash = `aggro × 1.6` (Hysteresis!) | `AttackWindup` เมื่อได้ Token, หรือ `Idle` เมื่อเกิน `leashRadius` |
| `AttackWindup` | อยู่ในระยะ + CD=0 + ได้ Token | หยุดเดิน, วาด **`fx.telegraph.*`** ชัดเจนบนพื้น, เล่น `windup` anim | **`>= 1,200ms` (Normal)** / `>= 800ms` (Master) | ครบเวลา → `Attack`; โดน Poise Break/Counter → `Stunned` (คืน Token!) |
| `Attack` | จบ Wind-up | ปล่อย Hitbox / Projectile / Cone / Line Beam ตรงตามพื้นที่ Telegraph (ไม่แอบหมุนตามหลังจบ Wind-up!) | `120–450 ms` ตามท่า | จบท่า → `Recover` (คืน Token) |
| `Recover` | จบ `Attack` | พักหลังออกท่า (ช่วง Vulnerable Window ของผู้เล่น!) | `350–1,200 ms` (Mimic หลังชนกำแพง = `1,200 ms`) | ครบเวลา → `Chase` |
| `Stunned` | Poise เต็ม / Boss Break / Counter / Burst | ล็อกเคลื่อนไหวและโจมตี, แสดง `fx.status.actor.stunned` (ไม่ใช้ dummy!), รับดาเมจ `1.35×` | มอน `900–1,400ms`, บอส Break `2,400ms` (คูณ DR) | หมดเวลา → `Chase` |
| `Enraged` | Boss Phase 3 หรือ `enrageTimer` หมด | ลด CD `25%`, เพิ่ม Soft AoE Density, แสดง Red/Gold Outline (ไม่เปลี่ยนเป็น Instant Wipe) | คงอยู่จนบอสแพ้ | `Defeated` / `Stunned` |
| `Defeated` | `hp <= 0` | คืน Attack Token, ปิด Collision/Telegraph ทันที, เล่น `defeat` + `enemy_poof`, ทอย Loot | `400 ms` fade-out | ลบออกจาก Active Pool |

### 3.4 กติกา Pathfinding, Attack Tokens, Spawn Cap, LOD & Dev Overlay
1. **Grid Pathfinding + Stuck Guard (`src/core/GridPathfinder.ts`):**
   - ใช้ `WalkGrid` (`16×16` tileset จาก `validate-maps.ts`) เดียวกับผู้เล่น; **ห้ามเดินตัดมุมทแยง (`Diagonal Corner Cutting`)** เมื่อช่องข้างเคียงปิด
   - **Stuck Detector:** หากมอนสเตอร์เคลื่อนที่เข้าหา Waypoint ได้ระยะ `< 8 px` ภายใน `2,000 ms` → สั่ง Repath ใหม่; หาก Repath ล้มเหลวติดกัน `2` ครั้ง → ถอยเข้า Anchor/ยิงท่าระยะไกลแทน ไม่ยืนติดกำแพงตลอดไป
2. **Attack Token Pool (`src.combat.eng.doom-attack-tokens`):**
   - แต่ละ Stage มีโควตา Token จำกัดจำนวนศัตรูที่เปิด `AttackWindup` พร้อมกัน (`Normal: max 2` [1 Melee + 1 Ranged], `Expert: max 3`, `4P Co-op: +1 Token`); บอสและมินิบอสมี Token แยก
   - มอนสเตอร์ที่ไม่ได้ Token จะเดินอ้อมรักษาระยะ (`Circling/Flanking`) แทนการรุมเปิดวงแดงซ้อนกัน 5 วงบนตัวผู้เล่น
3. **Threat Table & Target Priority:**
   - เก็บ `Map<actorId, number>` ต่อมอนสเตอร์: `Threat += Damage * 1.0`, `Heal/Shield Ally += Amount * 0.5` (กระจายทุกตัวใน Combat), `Tank Taunt / Ferro Pull += Flat 150`. สลับเป้าเฉพาะเมื่อ Target ใหม่มี Threat สูงกว่าเดิม **เกิน `15%`** (Hysteresis ป้องกันบอสหมุนไปมาทุกวินาที)
4. **Spawn Caps, Off-screen LOD, Seeded RNG & Dev Overlay:**
   - **Spawn Cap:** สูงสุด `8` Mobs Active พร้อมกันใน 1 Stage (`Normal`), `10` (`4P Co-op/Master`) — ไม่เกิด Wave ทะลักจนเฟรมตก (`#11` baseline 60 FPS target `25 mobs + 40 FX`)
   - **Off-screen AI LOD:** ศัตรูนอกระยะ `Camera Viewport + 96px` ลด AI Update จาก `20 Hz` เหลือ **`2.5 Hz` (`400ms`)** และงดวาด Telegraph/Anim
   - **Dev Debug Overlay (`VITE_TEST_HOOKS=1` + `F1`):** วาด State Label (`[CHASE]`, `[WINDUP 0.4s]`), Aggro/Leash Circles, Path Waypoints สีเขียว, และ Token `[T]` เหนือศัตรู (Strip ออกใน Production 100%)

---

## 4. Full Monster Roster across 5 Dungeons & Fantasy vs Reality (§13.4)

### 4.1 ตาราง Monster Roster ครบทั้ง 5 ดันเจี้ยน (ต่อยอด `dungeons.json` 100%)
*(รหัสเดิมใน `dungeons.json` รักษาชื่อ/ID 100%, ส่วนรหัสใหม่ `enemy.*` / `boss.*` ขยายเพื่อให้ทั้ง 5 ดันเจี้ยนมีตัวตนต่างกันจริง — `#20` นำ `loot.*` และ `stage.*` ไปใช้งานตรงกันแล้ว)*

| Monster / Boss ID | ดันเจี้ยน (`Stage`) | Mapping จาก `dungeons.json` | Archetype & Behavior | กลไกเฉพาะตัว (6 พฤติกรรมต่างกันจริง) | แนวคิดจริง (`src.*` / `cr.*`) |
|---|---|---|---|---|---|
| `enemy.mottle_slime` | `scatter_crypt` (`S1`) | `enemy-mottle-slime-1a` | `Basic/Ranged` (`Puddle`) | กระโดดช้า ยิงก้อน Noise และทิ้งบ่อ mottle เล็ก ๆ (`1.8s`) | **Quantum Mottle** จาก mAs ต่ำ (`src.rad.aapm-tg116`) |
| `enemy.artifact_mimic` | `scatter_crypt` (`S1`) | `enemy-artifact-mimic-1b` | `Charging` (`Fast Dash + Disguise`) | ปลอมเป็นหีบ/พร็อพจนผู้เล่นเข้าใกล้/โดน `Reveal` แล้วพุ่งชนตรงแนว (`220 px/s`) | **Radiopaque Metal Artifact** (`src.combat.rad.radiologyinfo-xray`) |
| `enemy.scatter_bat` | `scatter_crypt` (`S2`) | `enemy-scatter-bat-2a/2b` | `Ranged` (`90° Cone`) | รักษาระยะข้าง ยิงกรวย **90° Compton Scatter** | **90° Compton Scatter** (`src.combat.rad.iaea-radiography`) |
| `enemy.lead_baffle_golem` | `scatter_crypt` (`S2, S4 Escort`) | *New (MVP)* | `Tank` (**สร้างสิ่งกีดขวาง & ปกป้อง Boss**) | ถือแผ่น Baffle กันหน้า (`-50%` frontal dmg), **คุ้มกัน Lord Scatter** + วางเสาขวางแนว | **Primary vs Grid Attenuation** (`src.combat.rad.iaea-radiography`) |
| `enemy.collimator_drone` | `scatter_crypt` (`S2`) | *New (MVP)* | `Basic` (`Fast Flanker`) | บินเร็วป่วนแนวหลัง พยายามแทรกมุมบอด | **Wide-Field Scatter Creep** (`src.reg.iaea-gsr3`) |
| `boss.fog_wraith` | `scatter_crypt` (`S3 Mini-Boss`) | `boss-fog-wraith` | `Mini Boss` (**เรียกพวก + หมอก Grid**) | เรียก 2 Mottle Slimes + ปล่อย Grid Cutoff Fog บังวิสัยทัศน์ (แก้ด้วยยืนให้ตรงแนว/ตีพังเสา) | **Grid Cutoff & Scatter Fog** (`src.combat.rad.iaea-radiography`) |
| `boss.lord_scatter` | `scatter_crypt` (`S4 Boss`) | `boss-lord-scatter` | `Final Boss` (`3 Phases + 2 Bursts`) | `90° Scatter Waves`, วางแท่ง Bucky, เรียก Golem Escort, เกราะ 70%/30% Clinical Burst | **15% kVp Rule & Collimation** (`src.pos.bontrager-11`, `src.reg.iaea-gsr3`) |
| `enemy.streak_slime` | `helix_vortex` (`S1`) | `ct-slime-1a` (`mottle_slime` CT) | `Basic/Ranged` | ยิงแถบ Streak แนวนอน 2 เส้นขนาน | **Metal/Beam-Hardening Streak** (`src.combat.rad.ct-artifacts-rg`) |
| `enemy.bolus_mimic` | `helix_vortex` (`S1`) | `ct-mimic-1b` (`artifact_mimic` CT) | `Charging` | ชาร์จเมื่อ Timer Bolus เต็ม — หยุดได้ด้วย Slow/Mark | **Contrast Timing / Motion Streak** (`src.combat.rad.iaea-ct`) |
| `enemy.fan_beam_bat` | `helix_vortex` (`S2`) | `ct-bat-2a/2b` (`scatter_bat` CT) | `Ranged` | ยิง Fan-Beam กวาดมุม 60°→120° | **Fan-Beam Geometry / Over-ranging** (`src.combat.rad.iaea-ct`) |
| `enemy.extravasation_ooze` | `helix_vortex` (`S2`) | *New CT (`#6` `ooze`)* | `Support` (**Area Hazard + Buff**) | ขยายบ่อแรงดัน Osmolarity (`4/s` DoT + Slow) — ล้างด้วย `ct-extravasation-aid` | **Contrast Extravasation** (`src.rad.acr-contrast`, `cr.ct.02`) |
| `boss.osmolar_slime` | `helix_vortex` (`S3 Mini-Boss`) | `ct-mini-wraith` | `Mini Boss` (`Ring Wave + Summon`) | สร้าง Ring Artifact วงแหวนซ้อน + เรียก `extravasation_ooze` | **CT Ring Artifact & Osmolarity** (`src.combat.rad.ct-artifacts-rg`) |
| `boss.dr_dose_creep` | `helix_vortex` (`S4 Boss`) | `boss-dr-dose-creep` | `Final Boss` (`3 Phases`) | มิเตอร์ **DLP Creep** พุ่งขึ้นเรื่อย ๆ จนกว่าทีมจะทำ Burst eGFR/DRL + ขอบเขตสแกน Helical Barrage | **CT Image/Phase Creep vs DR Dose Creep** (`src.combat.rad.imagewisely-ct-creep`, **`cr.combat.01`**) |
| `enemy.ferro_imp` | `tesla_quench` (`S1`) | `mri-imp-1a/1b` | `Controller` (**ดึง + ปาระยะไกล**) | ยิงสาย Tether ดึงตัวละครเข้าหาเสาแม่เหล็ก (กันด้วย `Gauss Shield`) | **Ferromagnetic Projectile Effect** (`src.combat.rad.acr-mr-2024`, `cr.combat.03`) |
| `enemy.zipper_bat` | `tesla_quench` (`S2`) | `mri-bat-2a` | `Ranged` | ยิงคลื่นซิปเส้นขนานรบกวนจังหวะ | **RF Zipper Artifact** (`src.combat.rad.mri-artifacts-rg`) |
| `enemy.shrapnel_mimic` | `tesla_quench` (`S2`) | `mri-mimic-2b` | `Charging` | ซ่อนตัวจนกว่าถูกสแกน/เข้าโซน แล้วพุ่งเป็นเส้นตรงเข้าแกน B0 | **Unscreened Metal in Zone IV** (`src.combat.rad.acr-mr-2024`) |
| `boss.cryo_wisp` | `tesla_quench` (`S3 Mini-Boss`) | `mri-mini-wraith` | `Mini Boss` (**ติดสถานะ Chill/SAR**) | สลับโหมดความร้อน `SAR Burn` และปล่อยไอ `Chilled` รอบตัว | **SAR Thermal Limit & Cryogen** (`src.combat.rad.acr-mr-2024`, `cr.mri.02`) |
| `boss.tesla_poltergeist` | `tesla_quench` (`S4 Boss`) | `boss-tesla-poltergeist` | `Final Boss` (`3 Phases`) | พัลส์แม่เหล็ก 3.0T, สะท้อนวัตถุโลหะ, เฟส Emergency Quench Wave (กันด้วย `Quench Wall` / Safe Zone) | **ACR Zone I–IV & Quench Safety** (`src.combat.rad.acr-mr-2024`, `cr.combat.03`, `cr.combat.09`) |
| `enemy.offset_slime` | `bunker_isocenter` (`S1`) | `rt-slime-1a` | `Basic` | แยกวง PTV ปลอมออก 2 จุด ให้ตีตัวที่ตรงแนวเลเซอร์จริง | **Setup Offset Error** (`src.rad.aapm-tg142-198-179`) |
| `enemy.mlc_baffle_tank` | `bunker_isocenter` (`S1, S4`) | `rt-imp-1b` | `Tank` (**สิ่งกีดขวาง + ปกป้อง**) | แผงใบมีดทังสเตนขัดขวางแนวตรง + คุ้มกันบอส | **MLC Leaf Jam / Secondary Shield** (`src.combat.rad.iaea-srs47`) |
| `enemy.penumbra_bat` | `bunker_isocenter` (`S2`) | `rt-bat-2a` | `Ranged` | ยิงลำแสงขอบเบลอ (Penumbra) กว้างขึ้นเมื่ออยู่ไกล | **Geometric Beam Penumbra** (`src.combat.rad.radiologyinfo-rt`) |
| `enemy.misaligned_laser` | `bunker_isocenter` (`S2`) | `rt-mimic-2b` / *New* | `Controller` (**สิ่งกีดขวางเลเซอร์**) | ยิงเส้นเลเซอร์ขวางทาง `±4mm` ต้องกดสวิตช์ปรับแนว/ใช้ `RT` ตัด | **TG-142 Laser ±2mm Tolerance** (`src.rad.aapm-tg142-198-179`) |
| `boss.laser_golem` | `bunker_isocenter` (`S3 Mini-Boss`) | `rt-mini-wraith` | `Mini Boss` (`Line Beam Drift`) | เลื่อนเส้นเลเซอร์ Isocenter ตัดห้อง 4 ทิศ | **Daily Laser & Couch Drift QA** (`src.rad.aapm-tg142-198-179`) |
| `boss.phantom_linac` | `bunker_isocenter` (`S4 Boss`) | `boss-phantom-linac` | `Final Boss` (`3 Phases`) | 6MV Arc Sweep กวาดรอบห้อง + ให้ผู้เล่นปกป้อง OAR Beacon ไม่ให้โดนตี | **IMRT/IGRT CBCT & OAR Protection** (`src.combat.rad.radiologyinfo-rt`, `src.rad.icru-rt`) |
| `enemy.spill_slime` | `isotope_vault` (`S1`) | `nuc-slime-1a` | `Support/Area` (**ติดสถานะ Contaminated**) | ทิ้งบ่อกัมมันตรังสี (`Contaminated` DoT) — ต้องใช้ `nuc-spill-kit` ล้างจากขอบเข้ากลาง | **Hot-Lab Contamination Spill** (`src.combat.rad.iaea-pet-ct`, `cr.combat.08`) |
| `enemy.vial_imp` | `isotope_vault` (`S1`) | `nuc-imp-1b` | `Ranged` | ยิงโฟตอนพลังงานสูงตรง — โดนลดทอนด้วย `Tungsten Shield` | **511-keV Unshielded Vial** (`src.combat.rad.iaea-pet-ct`) |
| `enemy.gamma_bat` | `isotope_vault` (`S2`) | `nuc-bat-2a` | `Ranged` (`180° Dual Line`) | ยิงลำแสง **2 ทิศตรงข้ามกัน 180° พร้อมกัน** (Coincidence Pair) | **180° 511-keV Annihilation Photons** (`src.combat.rad.iaea-pet-ct`) |
| `enemy.muscle_thief_fdg` | `isotope_vault` (`S2`) | `nuc-mimic-2b` | `Controller/Stealth` | ดูด ALARA/Shield เมื่อผู้เล่นเดินวิ่งเกินจำเป็นในห้อง Uptake (นิ่ง/ใช้อบอุ่นเพื่อแก้) | **FDG Uptake in Brown Fat / Muscle** (`src.combat.rad.eanm-fdg-pet`, **`cr.combat.05`**) |
| `boss.glucose_shade` | `isotope_vault` (`S3 Mini-Boss`) | `nuc-mini-wraith` | `Mini Boss` (`FDG Drain`) | ลิงก์เส้นดูด Shield ยิ่งค่าน้ำตาลสูง/เคลื่อนไหวเร็วยิ่งแรง | **Pre-FDG Fasting & Glucose Gate** (`src.combat.rad.eanm-fdg-pet`, `cr.nuc.01`) |
| `boss.halflife_chimera` | `isotope_vault` (`S4 Boss`) | `boss-halflife-chimera` | `Final Boss` (`3 Phases`) | นาฬิกา Half-Life สลับร่าง 18F (109.7m) ↔ Tc-99m (6h) + ลำแสงคู่ 511-keV + Spill Zones | **Physical/Effective Half-Life & 511 keV** (`src.combat.rad.iaea-halflife`, **`cr.combat.02`**) |

### 4.2 Elite Affixes (`affix.*` — ซ้อนบน Archetype อื่น)
1. `affix.collimated_armor`: มีเกราะ Scatter `35%` ด้านหน้าจนกว่าจะถูกตีจากด้านข้างหรือโดนท่า `armor_cracked`
2. `affix.scatter_aura`: ปล่อยวงเตือน Scatter `r=64px` รอบตัวทุก `4.5s` (Telegraph 1.2s)
3. `affix.haste_drift`: เพิ่ม Speed/Attack Rate `+25%` (แก้ด้วย Slow/Chill)
4. `affix.artifact_cloak`: พรางตัวโปร่ง `0.25 alpha` จนกว่าจะเข้าระยะ `70px` หรือโดนสกิล `Reveal`

### 4.3 ตาราง Fantasy vs Reality สำหรับ Monster & Boss ทุกตัว (§5 & §11.11)
| ชื่อ (`enemy.*` / `boss.*`) | กลไกในเกม | แนวคิดจริง | ทิศทางที่ถูก | ความเข้าใจผิดที่ต้องกัน | ความเสี่ยง + วิธีลด | `src.id / cr.id` | ข้อความ `"ในความจริง"` (1 บรรทัด) |
|---|---|---|---|---|---|---|---|
| `enemy.mottle_slime` (+ CT/RT/Nuc variants) | ก้อนสไลม์จุด ๆ พ่นเม็ด Noise / Streak / Spill | **Quantum Mottle** (ภาพหยาบจาก mAs ต่ำ), **CT Streak**, **Spill** | เพิ่มคุณภาพด้วยเทคนิคที่เหมาะสม (ไม่เร่ง mAs เกิน DI) | อย่าคิดว่าเป็นเชื้อโรคหรือสัตว์ประหลาดในร่างกาย | **ต่ำ** — ตัวเป็น Pixel Noise ใส | `src.rad.aapm-tg116` | ในความจริง Quantum Mottle เกิดจากโฟตอนน้อยเกินไป ทำให้ภาพเป็นเม็ดหยาบจนบดบังรอยโรค |
| `enemy.artifact_mimic` (+ Mimic variants) | ปลอมเป็นหีบ/พร็อพแล้วพุ่งชนเมื่อไม่คัดกรอง | **Radiopaque Metal / Bolus / Brown Fat Artifact** | ถอดโลหะ/เตรียมตัวก่อนตรวจเพื่อไม่เกิดสิ่งแปลกปลอมลวงตา | ห้ามโทษผู้ป่วยในเคส Brown Fat / Movement (`cr.combat.05`) | **ต่ำ-กลาง** — ใช้ข้อความเตรียมสภาพแวดล้อม (`cr.combat.05`) | `src.combat.rad.radiologyinfo-xray`, `cr.combat.05` | ในความจริง สิ่งแปลกปลอมจากโลหะหรือการเตรียมตัวไม่ครบสามารถบดบังหรือจำลองเป็นรอยโรคหลอกบนภาพได้ |
| `enemy.scatter_bat` (+ Fan/Zipper/Penumbra/511 Bat) | ค้างคาวยิงกรวย 90° (หรือคู่ 180° ใน 511 keV) | **Compton Scatter (90° rule)** / **511 keV Pair** / **RF Zipper** | ยืนตั้งฉาก 90° ที่ ≥ 2m หรือหลังฉากตะกั่ว, ปิดประตู RF Cage สนิท | ไม่ใช่สัตว์มีพิษจริง — เป็นรูปแทนทิศการกระเจิง | **ต่ำ** — วาดกรวยมุม `90°` ตรงหลักฟิสิกส์ | `src.combat.rad.iaea-radiography`, `src.combat.rad.iaea-pet-ct` | ในความจริง รังสีกระเจิงกระจายออกทุกทิศทาง โดยทิศตั้งฉาก 90° และห่าง ≥ 2 เมตรช่วยลดความเข้มลงมาก |
| `enemy.lead_baffle_golem` / `mlc_baffle_tank` | แท็งก์ถือแผงกั้นคุ้มกันบอส | **Grid Cutoff / Jammed MLC Leaves** | การวางกริดเอียงหรือ MLC ค้างทำให้ภาพ/ลำรังสีผิดพลาด | ไม่ใช่หุ่นยนต์ต่อสู้ | **ต่ำ** — ดีไซน์เป็นแท่นโลหะ/ใบมีด | `src.combat.rad.iaea-radiography`, `src.rad.aapm-tg142-198-179` | ในความจริง การวาง Anti-Scatter Grid ไม่ตรงแนวหรือใบมีด MLC ค้างทำให้เกิดความผิดพลาดในการรับรังสี |
| `enemy.extravasation_ooze` | ปล่อยบ่อแรงดัน Osmolarity ทำให้เดินช้า+DoT | **IV Contrast Extravasation (0.1–1.2%)** | เฝ้าระวังสาย IV, หยุดฉีดทันทีเมื่อรั่ว, ยกแขนสูง | ไม่ใช่กรดละลายเนื้อ | **ต่ำ** — Tooltip อธิบายการปฐมพยาบาลตาม `cr.ct.02` | `src.rad.acr-contrast`, `cr.ct.02` | ในความจริง การรั่วของสารทึบรังสีนอกหลอดเลือดต้องหยุดฉีดทันที ยกแขนสูง และประเมินอาการตามแนวทางแพทย์ |
| `enemy.ferro_imp` | ดึงผู้เล่นด้วยสายแม่เหล็กและพุ่งชน | **MRI Ferromagnetic Missile/Projectile Effect** | สนามแม่เหล็ก B0 เปิดตลอด 24 ชม. ห้ามนำโลหะผ่าน Zone III→IV | ในเกมดึงผู้เล่นเพื่อให้หลบ แต่ความจริงดูด*วัตถุเหล็ก*เข้าหาอุโมงค์ | **กลาง** — Sprite เป็นกุญแจ/ถังเหล็กติดปีก (`cr.combat.03`) | `src.combat.rad.acr-mr-2024`, `cr.combat.03` | ในความจริง สนามแม่เหล็ก MRI ที่เปิดตลอดเวลาสามารถดูดวัตถุเหล็กเข้าสู่อุโมงค์ด้วยความเร็วสูงจนเกิดอันตรายได้ |
| `enemy.misaligned_laser` | เลเซอร์เบี้ยว ±4mm กั้นทางในห้อง RT | **LINAC Daily QA Laser Tolerance (> ±2mm TG-142)** | พบเกินเกณฑ์ต้องหยุดแจ้งนักฟิสิกส์การแพทย์ Calibrate | นักรังสีฯ ไม่ปรับค่าระบบภายในเครื่องเองโดยพลการ | **ต่ำ** — ย้ำขั้นตอน QA Report | `src.rad.aapm-tg142-198-179` | ในความจริง เลเซอร์จัดตำแหน่งห้อง LINAC ต้องคลาดเคลื่อนไม่เกิน ±2 mm (TG-142) หากเกินต้องแจ้งนักฟิสิกส์แก้ไข |
| `enemy.muscle_thief_fdg` | ดูดเกราะเมื่อวิ่งพล่านในห้อง Uptake | **Brown Fat / Muscle 18F-FDG Uptake** | พักสงบและอบอุ่น 60 นาที + งดอาหาร/คุมน้ำตาลก่อนฉีด FDG | ห้ามสื่อว่าเป็นเชื้อหรือความผิดของผู้ป่วย | **กลาง** — ระบุชัดใน Codex ว่าเป็น `"การเบี่ยงเบนของตัวติดตามรังสี"` | `src.combat.rad.eanm-fdg-pet`, `cr.combat.05` | ในความจริง การขยับตัวหรืออุณหภูมิหนาวทำให้ 18F-FDG ไปจับที่กล้ามเนื้อและไขมันสีน้ำตาล บดบังรอยโรคจริง |
| **5 Mini-Bosses** (`fog_wraith`..`glucose_shade`) | ด่านกลางทดสอบกลไกเฉพาะแผนก 2 Phases | **Modality QA Failures** (Grid Cutoff, Ring, Cryogen/SAR, Couch Drift, Glucose) | รู้จักจับสัญญาณผิดปกติก่อนถึงขั้นตอนสุดท้าย | — | **ต่ำ** | `src.combat.rad.*` | ในความจริง ความผิดพลาดเชิงเทคนิคระดับห้องตรวจหากตรวจพบก่อนสแกนจะป้องกันการตรวจซ้ำได้ทั้งหมด |
| `boss.lord_scatter` | บอส Crypt 3 Phases + Burst 15% Rule & Chest PA | **Uncontrolled Scattered Radiation & Retakes** | ใช้ Collimation แคบ + กฎ 15% kVp + การจัดท่า PA ที่ถูกต้อง | ไม่ใช่สัตว์ประหลาดรังสีมีชีวิต | **ต่ำ** | `src.combat.rad.iaea-radiography`, `src.pos.bontrager-11` | ในความจริง การบีบ Collimation และจัดท่าถูกต้องช่วยลดรังสีกระเจิงและป้องกันการถ่ายเอกซเรย์ซ้ำ |
| `boss.dr_dose_creep` | บอส CT มีเกจ DLP พุ่งสูง + Helical Barrage | **CT Image/Phase Creep & DR Dose Creep** | คุม Scan Range, เปิด ATCM และคัดกรอง eGFR `<30` ก่อนฉีดสาร | **แก้ Drift (`cr.combat.01`):** อธิบายแยก DR EI Creep กับ CT Protocol Creep ชัดเจน | **กลาง** — เพิ่มหมายเหตุคู่ใน Codex (`cr.combat.01`) | `src.combat.rad.aapm-tg116-creep`, `src.combat.rad.imagewisely-ct-creep`, `cr.combat.01` | ในความจริง Dose Creep ใน DR และ Image/Phase Creep ใน CT เกิดจากการเพิ่มปริมาณรังสีหรือช่วงสแกนเกินจำเป็นโดยไม่เปรียบเทียบ DRL |
| `boss.tesla_poltergeist` | บอส MRI 3.0T พัลส์แม่เหล็ก + เฟส Quench | **MRI Zone IV Failure, RF SAR & Quench** | คัดกรองโลหะ 100%, คุม SAR, กด Quench เฉพาะช่วยชีวิต+ระบาย O2 | ห้ามใช้ Quench เป็นของเล่น | **กลาง-สูง** — อธิบายใน `mri-burst-quench` ชัดเจน (`cr.combat.09`) | `src.combat.rad.acr-mr-2024`, `cr.combat.09` | ในความจริง อุบัติเหตุรุนแรงใน MRI ป้องกันได้เกือบทั้งหมดด้วยการคัดกรองวัตถุโลหะอย่างเข้มงวดหน้าประตู Zone III–IV |
| `boss.phantom_linac` | บอส RT หมุนลำแสง 6MV + OAR Beacon | **Setup Drift & OAR Overdose Risk** | Daily QA ±2mm + IGRT CBCT + หน้ากากตรึงท่า | ไม่ใช่เครื่องพังปล่อยรังสีมั่ว | **ต่ำ** — ย้ำ OAR Sparing | `src.combat.rad.radiologyinfo-rt`, `src.rad.icru-rt` | ในความจริง ความแม่นยำของ IGRT และหน้ากากตรึงท่าช่วยส่งรังสีเข้าเป้าหมายโดยปกป้องไขสันหลังและอวัยวะสำคัญ |
| `boss.halflife_chimera` | บอส NucMed สลับรอบเวลา + ลำแสงคู่ 511-keV + Spill | **Physical/Effective Half-Life & 511 keV ALARA** | นับเวลาสลายตัวจริง (`A = A₀e^-λt`), ใช้กำบังทังสเตน, ล้าง Spill ถูกวิธี | **ห้าม** คิดว่าปรับเปลี่ยนค่า Half-life ทางฟิสิกส์ได้ (`cr.combat.02`) | **กลาง** — ข้อความย้ำ `"ค่าครึ่งชีวิตคงที่เสมอ"` | `src.combat.rad.iaea-halflife`, `src.combat.rad.iaea-pet-ct`, `cr.combat.02` | ในความจริง ค่าครึ่งชีวิตของสารกัมมันตรังสีคงที่เสมอ ต้องวางแผนเวลาเตรียมยาและใช้กำบังทังสเตนกับโฟตอน 511 keV |

---

## 5. Mini-Boss (2-Phase) & Final Boss (3-Phase) Blueprints (§13.5)

### 5.1 Mini-Boss Template (`2 Phases`, `3–4` Mechanics) + Implement-Ready MVP (`boss.fog_wraith`)
- **โครงสร้างมาตรฐาน Mini-Boss ทุกตัว (`Stage 3`):**
  - **UI:** Boss Bar ชื่อ + Level + ขีดแบ่ง `50% HP` + Break Gauge (`0..100`) — ต้าน Stun ตรง ๆ
  - **Phase 1 (`100% → 50% HP`):** ใช้ `2` ท่าหลัก (1 Signature Telegraph + 1 Mobility/Area)
  - **Phase Transition (`50% HP`):** อมตะสั้น `1,000 ms` + Transition FX (`fx.boss.*`) + กาง **Breakable Mini-Shield (`40` Shield)** ที่แตกไวขึ้น `2×` ด้วยสกิลประจำดันเจี้ยนนั้น หรือการทำ Objective ในห้อง (เช่น ปรับ Collimator / เหยียบสวิตช์) + เรียกลูกน้อง `2` ตัว
  - **Phase 2 (`50% → 0% HP`):** CD เร็วขึ้น `15%`, เพิ่มท่าระเบิดวงที่ 3, เปิด **Counter Window (`1,000 ms`)** ก่อนปล่อยท่าหนัก
  - **Defeat:** ท่า Defeat `600 ms` + Stage Clear Cache Chest + เปิด `chamber_gate` ไปห้องบอสใหญ่

- **Implement-Ready MVP Mini-Boss (`boss.fog_wraith` — Crypt Stage 3):**
  1. `Pattern A (Grid Cutoff Fog)`: วางวงหมอกดำ `r=44px` รอบตัวเอง `1,200ms` (สถานะ `scatter_fog` Slow `-20%`)
  2. `Pattern B (Off-Center Scatter Ray)`: ยิง Line Beam กว้าง `24px` ยาว `190px` ตรงหน้า (หลบด้านข้าง)
  3. `Phase 2 Transition (50% HP)`: กางเกราะหมอก (`40 HP`) + เรียก `2× enemy.mottle_slime`; หากผู้เล่นยิง **`pos-rotation-snap` / `pos-scapula-cue` / Basic Hit 3** → Break เกราะทันที + บอส Stun `1.8s`!
  4. `Difficulty Scaling`: **Expert+** วาง `2` Grid Lines ตั้งฉากพร้อมกันใน Phase 2

*(Mini-Boss ดันเจี้ยน `2–5` `[LATER-DETAIL]`: `boss.osmolar_slime` [Ring Wave + Puddle Split], `boss.cryo_wisp` [สลับความร้อน SAR Burn / เย็น Chill Ring], `boss.laser_golem` [หมุน Cross Laser ±4mm + เรียก Baffle], `boss.glucose_shade` [เส้นดูด FDG ยิ่งวิ่งเร็ว Shield ยิ่งไหล + เสาความร้อนแก้ไข])*

### 5.2 Final Boss Template (`3 Phases`, `6–8` Mechanics) + Implement-Ready MVP (`boss.lord_scatter`)
- **องค์ประกอบบังคับครบตาม §13.5:**
  1. **HUD & Bar:** ชื่อ + Level + ขีด Phase (`70%`, `30%`) + **Break Gauge (`0..100`)** + **Soft Enrage Timer (`180s–240s`)**
  2. **3 Phases:** Phase 1 (`100–70%` 2–3 ท่า) → **Defensive Clinical Barrier #1 (`70%`)** → Phase 2 (`70–30%` เพิ่ม Summon Escort + ท่าผสม) → **Defensive Clinical Barrier #2 (`30%`)** → Phase 3 (`30–0%` ท่าใหม่ + Counter Window + Soft Enrage)
  3. **Defensive Shield Phase (Breakable via Mechanic):** ที่ `70%` และ `30%` บอสกางเกราะ `99% DR` (`fx.boss.lord_scatter.barrier_raise` + `fx.telegraph.dungeon.boss_barrier_ring`) → เปิด **`DungeonOverlayView` Clinical Burst** (18–20s; หรือใน Co-op สมาชิกช่วยกันทั้งตอบ Burst และตีเสา Beacon รอบห้อง): ตอบถูก → `barrier_shatter` เกราะแตก + Boss Stun `2,400ms` + Break Gauge `+50`; ตอบผิด/หมดเวลา → `repeat_shockwave` (`-28` ถึง `-35%` Shield) และลดเกราะลงเป็น `50%` เพื่อให้ทีมตีต่อจนผ่านได้ (ไม่ Soft-lock!)
  4. **Counter Window (`1,200 ms`):** ก่อนท่าใหญ่ใน Phase 2/3 บอสชูมือขึ้น + วงแหวนทองกะพริบ + เสียงแจ้งเตือน → ผู้เล่นกด `Space/E/Poise Skill` ในจังหวะนี้เพื่อขัดจังหวะและตี Break Gauge `+50`
  5. **Soft Enrage (`Timer 180s` Crypt / `240s` Vault):** เมื่อครบเวลา บอสเข้า `Enraged` (ลด CD `-25%`, เพิ่มบ่อ Scatter ขอบห้องให้หลบยากขึ้นเรื่อย ๆ) — **ไม่ใช้วิธี One-shot Wipe ทั้งทีม** เพื่อคงความเป็นเกมการศึกษา
  6. **Defeat & Reward Chest:** เล่น `defeat` `800ms` + `enemy_poof` → เสก **Interactive Treasure Chest** (`loot-chest-closed` → ผู้เล่นกด `E`/Click → `fx.dungeon.loot.chest_open` + `rare_beam`) → เปิด Debrief Modal
  7. **Difficulty = New Mechanics (ไม่ใช่แค่คูณ HP):**
     - `Advanced`: เพิ่ม Elite Affix ให้ลูกน้อง Summon + ลด Telegraph `-150ms` (ไม่ต่ำกว่า Floor `1,000ms`)
     - `Expert`: เพิ่มท่า Combo (เช่น `90° Double Cross Cone` + เสา Bucky ต้องตีทิ้ง)
     - `Master`: Clinical Burst เหลือ `15s` + Phase 3 เริ่ม Soft Enrage ล่วงหน้า + Counter Window สั้นลง (`1,000ms`)

#### Implement-Ready Mechanics ของ `boss.lord_scatter` (`dungeon.scatter_crypt` Stage 4 — 7 Mechanics)
1. **90° Compton Dual Cone (`P1+`):** ยิงกรวย 90° สองข้าง (`fx.telegraph.dungeon.scatter_cone90`, `1,200ms`) หลบได้ด้วยการยืนตรงหน้า-หลังหรือ Dash
2. **Wide-Field Nova (`P1+`):** ระเบิดวง `r=68px` รอบบอส (`1,300ms`, `fx.boss.lord_scatter.scatter_nova` — **ตัด Strobe เฟรม 38–45 แล้วตาม `#6`**)
3. **Bucky Pillar Drop (`P1+`):** ทิ้งแท่งกระจายรังสีในห้อง 2 ต้นที่จะยิง Pulse เล็กทุก `4s` จนกว่าผู้เล่นจะตีทำลาย (`30 HP`)
4. **70% Clinical Barrier #1 (`burst-15pct`):** กางเกราะ + โจทย์กฎ 15% kVp & Collimation (`1,800ms` Break Shatter stun เมื่อถูก)
5. **Escort Summon (`P2+`):** เรียก `1× enemy.lead_baffle_golem` + `1× enemy.scatter_bat` มาคุ้มกัน
6. **30% Clinical Barrier #2 (`burst-positioning`):** กางเกราะ + โจทย์ท่า Chest PA / 2m 90° ALARA
7. **Counterable Scatter Barrage (`P2–P3`):** บอสชาร์จ `1,200ms` เตรียมยิงคลื่น 4 ทิศ (Counter Window `1,200ms` สีทอง! ขัดจังหวะด้วย Basic Hit 3 / `Scapula Strike` / `Counter`) + Soft Enrage ที่ `180s`

*(Main Bosses `2–5` `[LATER-DETAIL]`: `boss.dr_dose_creep` [Helical 4-line Sweep + eGFR Injector Valve Mechanic + DLP Creep Meter + Ring Summon]; `boss.tesla_poltergeist` [B0 Pull Pulse + Ferro Projectile Tether + SAR Heat Rings + Quench Exhaust Dome Gate]; `boss.phantom_linac` [Rotating 6MV Gantry Sweep + OAR Spinal Cord Safe Beacon + ±2mm Laser Lock]; `boss.halflife_chimera` [Twin 180° 511-keV Beams + Decay Half-Life Shield Halving + Spill Puddles + Brown-Fat Escort])*

---

## 6. Monster Codex — ต่อยอด `CollectionSystem.ts` (§13.6)

ปัจจุบัน `src/systems/CollectionSystem.ts:23-64` เก็บเฉพาะ **`CODEX_CARDS` (`5` Boss Cards)** และ `SaveManager.ts:91` เก็บ `legacyState.defeatedMonsters: string[]` (ซ้ำรหัสเดิมเมื่อฆ่า); ให้ **Extend** เป็น **`MonsterCodexSystem`** (`19` entries: `codex.boss.*` 5 + `codex.miniboss.*` 5 + `codex.enemy.*` 9) ใน Tab `Codex` ของ `CatalogModalsView.ts` โดยบันทึก `codexStats[codexId]: { kills, encountered, discoveredDrops }` และแสดงทุกฟิลด์ตาม §13.6:

| Field ใน Codex Entry (`codex.*`) | รายละเอียดที่ต้องแสดงบน UI | ตัวอย่าง (`codex.boss.lord_scatter`) |
|---|---|---|
| **ชื่อ & ภาพ (Sprite Preview)** | ชื่อ TH/EN + ภาพ Pixel `1×/2×` บนกรอบ `#10214E` (ถ้ายังไม่เคยเจอแสดงเป็น Silhouette `#141A33`) | `Lord Scattered Photon` (`64×64` frame 0) |
| **ประเภท (Archetype & Dungeon)** | Badge ประเภท (`Final Boss` / `Mini-Boss` / `Ranged` ฯลฯ) + ชื่อดันเจี้ยนที่พบ | `Final Boss · Scatter Phantom Crypt (Stage 4)` |
| **Lore & ความสามารถ (Attack Pattern)** | คำอธิบายที่มาในโลกจำลอง + สรุปท่าระวังตัวสำคัญ (2–3 บรรทัด) | ยิงกรวย 90° Compton, วางเสา Bucky, กางเกราะคลินิกที่ 70%/30% HP |
| **จุดอ่อนเชิง Gameplay (`Weakness`)** | แท็กสกิลที่ได้เปรียบ (`1.35×` / Break) | `Collimation Ray`, `Scapula Strike`, ตอบ Burst กฎ 15% |
| **HP (SIM) & สถิติการสู้** | Base HP (Normal SIM) + **จำนวนครั้งที่ชนะ (`kills`)** | `HP (SIM): 280` · ชนะแล้ว `3` ครั้ง |
| **Loot & Drop Rates (แสดงเสมอ!)** | **บังคับแสดง % ดรอปจริงและ Pity เสมอ (`Brief §5 & §13.6`)** + สถานะ `[ค้นพบแล้ว / ยังไม่ค้นพบ]` | `Duty Token ×2 (100%)`, `card-scattered-photon (100% Grade B+)`, `apron-alara-plus / tool-collimator-pointer (12% | Pity 6/6 การันตี)`, `item.mat.collimator_aperture (100%)` |
| **Collection Progress & `"ในความจริง"`** | แถบ `Codex Progress: X/19 (Y%)` + กล่องทองข้อความ `"ในความจริง"` 1 บรรทัด (`src.*`) | `"ในความจริง การบีบ Collimation และกฎ +15% kVp (÷2 mAs) ช่วยลดรังสีกระเจิงและปริมาณรังสีต่อผู้ป่วย"` (`src.combat.rad.iaea-radiography`) |

---

## 7. Monster & Boss Sprite Spec (ผ่าน `radtech-pixel-art-direction` `#5`, §13.7)

อ้างอิง **Combat Art Checklist (`#5` `docs/NEXT_SKILL_ROUTING.md` §4)** และผลวัดจริงของ `patient-somchai` (`32×48` cell, ink `25×47 px`, pivot `(0.5, 1)`):

| Spec หัวข้อ | กฎบังคับสำหรับ Monster, Mini-Boss & Boss ใหม่ทุกตัว |
|---|---|
| **1. Integer Size Tiers (เทียบ `Somchai 32×48` @ `zoom = 3`)** | • **Normal Mobs (`mob_32`):** Cell **`32×32 px`**, Ink BBox `18–28 px` (~`0.4×–0.6×` Somchai ink height)<br>• **Stage 3 Mini-Bosses (`miniboss_48`):** Cell **`48×48 px`**, Ink BBox `32–43 px` (~`0.85×–0.95×` Somchai)<br>• **Stage 4 Main Bosses (`boss_64`):** Cell **`64×64 px`**, Ink BBox `48–59 px` (~`1.1×–1.25×` Somchai) |
| **2. Shared Frame Size & Pivot `(0.5, 1)`** | **ทุกเฟรมใน Sprite Sheet ของ Tier เดียวกันต้องใช้ Cell Size เท่ากัน 100%** และวางรองเท้า/ฐานล่างสุดที่ขอบ `y = cellHeight` โดยกำหนด **`origin(0.5, 1)`** (แก้ `DungeonScene.ts:337` ที่ตั้ง `(0.5, 0.5)` อยู่!) เพื่อให้ `setDepth(y)` สลับหน้า-หลังกับตัวละคร Somchai ได้แม่นยำ |
| **3. Directional Facings (ใช้ Mirror ได้)** | • **Mobs & Bosses รูปทรงสมมาตร (`Slime`, `Wraith`, `Ooze`):** `2` ทิศหลัก (`Front/Down`, `Side`) + `flipX` (`4` ทิศจริงสำหรับตัวที่หน้า-หลังต่างกัน)<br>• **Mobs/Bosses เดิน/เล็งทิศ (`Mimic`, `Bat`, `Imp`, `Golem`, `Main Bosses`):** วาด **`Front`, `Back`, `Right`** และใช้ `sprite.setFlipX(true)` สำหรับ `Left` (ยกเว้นตัวมีเครื่องหมาย L/R ห้ามกลับด้าน!) |
| **4. Animation Frame Counts (ที่ `15–20 fps` ตาม `#6`)** | ครบทั้ง `9` States: `idle` (**`2–4f`** `6–8fps`), `move` (**`4f`** `10fps`), `windup` (**`3f`** `10fps` — ยกแขน/อ้าปากเตือนชัดก่อนโจมตี!), `attack` (**`4f`** `15fps`), `recover` (**`2f`** `8fps`), `hit` (**`2f`** `15fps` + tint), `defeat` (**`5f`** `15fps` ยุบสลายก่อน `enemy_poof`), `spawn` (**`4f`** `15fps` โผล่จาก portal), `phase_transform` (**`6f`** `15fps` เฉพาะ Mini/Main Boss) |
| **5. Dungeon Palette Ramps (ภายใน `51` Tokens ของ `radtech.palette.json`)** | • **Crypt (X-Ray):** `scrub_* (#5FB5FF/#2566D4/#1A4096)` + `wall_* (#D3DDF0/#9EB0D1)` + `ui_gold_* (#FFC94A)`<br>• **Helix Vortex (CT):** `water_* (#52CFFF/#2587D1)` + `alert_red (#EF4D65)` + `coat_* (#EAF0FA/#BAC7DF)`<br>• **Tesla Quench (MRI):** `gown_* (#E6F4FF/#7DAED4)` + `ui_bg_* (#10214E/#1B3675)` + `water_hi (#D9FBFF)`<br>• **Bunker Isocenter (RT):** `road_* (#5A6580/#3F485F)` + `ui_gold_* (#FFF0A6/#FFC94A/#E88E1F)` + `alert_red (#EF4D65)`<br>• **Isotope Vault (PET/NM):** `foliage_* (#84D96A/#4DA84E/#276B3E)` + `ok_green (#4CE08A)` + `trefoil_yellow (#FFD447)` *(เฉพาะสี ไม่วาด Trefoil เป็นกระสุน!)* |
| **6. Outline, Light & Ground Shadow** | ขอบนอก **`1 px` สี `#141A33` (`ink_deep`)** เสมอ (`#243056` เส้นใน), แสงหลักบนซ้าย **`45°`**, `0` semi-alpha fringe (`semi_alpha_px = 0`), เงาพื้นแยกเป็น `Ellipse` ใต้เท้า `(0.5, 1)`: Mob `16×5`, Mini-Boss `24×7`, Main Boss `34×9` (`0x0b1228 @ 0.35–0.38`) |
| **7. Elite Marker & Art Review Gate** | Elite ใช้ **Crown/Chevron Badge สีทอง `#FFC94A` ขอบ `#141A33` ลอยเหนือหัว + วงแหวนจุดใต้เท้า 4 มุม** (อ่านออกแม้ตาบอดสี); **ทุก Asset ใหม่ผ่าน 4-Gate Review (`radtech-pixel-art-direction` `#5`) และห้ามใช้ RO / Alien AI / `pixelfx` dummy โดยเด็ดขาด** |

---

## 8. Skill Usage Log (§8.4)

| Date | Agent | Skill / Source | Paths Read | Commands Executed | Output Produced | Status | Limitations / Notes |
|---|---|---|---|---|---|---|---|
| `2026-11-29` | `combat-designer` | `game-ai`, `radtech-pixel-art-direction`, `sprite-pipeline`, `rpg`, `game-feel`, `phaser-engineer` (`manual ตาม SKILL.md`) | `brief_extracted.md` (§5, §13), `docs/{NEXT_COMBAT_AUDIT,NEXT_SKILL_ROUTING,NEXT_PIXELFX_COMBAT_PLAN,NEXT_DUNGEON_DESIGN,NEXT_RESEARCH_REFERENCES,NEXT_CONTENT_REVIEW}.md`, `docs/next/combat/evidence/research-sources.md`, `src/data/{dungeons,items,fellows,assets.manifest}.json`, `public/assets/dungeon-crypt.json`, `art/palette/radtech.palette.json`, `src/scenes/DungeonScene.ts`, `src/systems/{CollectionSystem,FellowSystem,DungeonSystem}.ts`, board `#20` (`loot.*`, `stage.*`, `enc.*`, `evt.*`) | Read-only Node script verifying all `dungeons.json` enemy IDs/HPs across 5 dungeons | `docs/NEXT_MONSTER_BESTIARY.md` | Passed | Reused 100% existing `dungeons.json` kinds/bosses + synced `loot.*` & `codex.*` with `@dungeon-architect` (`#20`); `Dose-Creep`, `Brown-Fat Mimic`, `Quench/9-Gauss` logged under `cr.combat.01/.02/.03/.05/.09`. |
