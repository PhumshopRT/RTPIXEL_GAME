# RADTECH PIXEL — Combat Clinical & Educational Content Review (`docs/combat/CONTENT_REVIEW.md`)

> **Mandatory Simulation Disclaimer:** เกมนี้เป็น **Simulation (`SIM ONLY`) เพื่อการเรียนรู้หลักการรังสีเทคนิคและความปลอดภัยทางรังสีเท่านั้น** ไม่ใช่ Clinical Protocol จริง และห้ามใช้เพื่อการวินิจฉัยหรือรักษาผู้ป่วยจริง

## 1. M0 Safety & Terminology Audit (`63db7a6`)

| Safety Check | Scope Checked | Result | Evidence |
|---|---|---|---|
| **No Trefoil Attack FX** | `src/**/*.ts`, `src/data/fxBindings.json`, `src/data/effects.json` | **PASS (`0` violations)** | Only non-combat UI uses `TitleScene.ts:32-34` emblem & `XRayHudView.ts:238-258` EXPOSE button (`CombatHotbarView.ts:37` MRI fallback fixed to `'icon-skills'`) |
| **No `"ยิงรังสีใส่"` Wording** | `src/**/*.ts`, `src/data/*.json` | **PASS (`0` matches)** | Full workspace search + `combatSkillsM3.test.ts` verified 0 occurrences |
| **Monsters `"ในความจริง:"` Line** | `src/data/monsters.json` (`8` entries) | **PASS (`8/8`)** | All 8 existing monsters/bosses contain `realConceptTh` starting with `"ในความจริง"` |
| **Skills `"ในความจริง:"` Line** | `src/data/skills.json` (`82` entries) | **PASS (`82/82`)** | Verified by `tools/validate-combat-data.ts` + `combatSkillsM3.test.ts` (`realityTh` contains `"ในความจริง:"` on all 82 skills) |

## 2. Monster Roster Clinical Notes (`src/data/monsters.json`)

| Monster ID | Name (TH / EN) | `"ในความจริง:"` Clinical Concept (Verified `src/data/monsters.json`) | Status |
|---|---|---|---|
| `enemy.mottle_slime` | Quantum Mottle Slime | ในความจริง Quantum Mottle เกิดจากโฟตอน (mAs) น้อยเกินไป ทำให้ภาพเป็นเม็ดเกรนหยาบ ลดความคมชัดในการวินิจฉัย | `VERIFIED` |
| `enemy.artifact_mimic` | Zipper Artifact Mimic | ในความจริง โลหะ/ซิปบนเสื้อผู้ป่วยสร้าง Artifact บังรอยโรคจริง จึงต้องถอดโลหะออกก่อนถ่ายภาพเสมอ | `VERIFIED` |
| `enemy.scatter_bat` | 90° Compton Bat | ในความจริง มุมตั้งฉาก 90° กับลำรังสีหลักและระยะห่าง >=2 เมตร มีความเข้มรังสีกระเจิงต่ำที่สุด | `VERIFIED` |
| `enemy.lead_baffle_golem` | Lead Baffle Golem | ในความจริง ผนังและฉากกำบังตะกั่ว (Pb) ช่วยดูดซับโฟตอนกระเจิงเพื่อคุ้มครองเจ้าหน้าที่นอกห้องฉาย | `VERIFIED` |
| `enemy.collimator_drone` | Uncollimated Stray Drone | ในความจริง การเปิด Collimator กว้างเกิน ROI เพิ่มปริมาณเนื้อเยื่อที่โดนรังสีและลด Image Contrast ทันที | `VERIFIED` |
| `enemy.ferro_imp` | Ferro Imp | ในความจริง วัตถุ Ferromagnetic ห้ามเข้าใกล้สนามแม่เหล็ก MRI 1.5T–3.0T เด็ดขาดเพื่อป้องกัน Missile Effect | `VERIFIED` |
| `boss.fog_wraith` | Foggy Grid Wraith | ในความจริง Anti-Scatter Grid ที่เอียงหรือกลับด้านจะตัดโฟตอนปฐมภูมิจนเกิด Grid Cutoff และภาพซีดหรือมืดเป็นแถบ | `VERIFIED` |
| `boss.lord_scatter` | Lord Scattered Photon | ในความจริง กฎ +15% kVp ลด mAs ลงครึ่งหนึ่ง ร่วมกับการบีบ Collimation และฉากตะกั่ว คือหัวใจของ ALARA | `VERIFIED` |
| `enemy.noise_slime` | สไลม์สัญญาณรบกวน (Noise Slime) | ในความจริง: Quantum Mottle (Noise) เกิดจากจำนวนโฟตอน mAs ไม่เพียงพอ ทำให้ภาพเอกซเรย์เป็นเม็ดหยาบและความคมชัดลดลง | `VERIFIED M4` |
| `enemy.mini_noise_slime` | มินิสไลม์รบกวน (Mini Noise Slime) | ในความจริง: เศษสัญญาณรบกวนย่อย (Micro-Mottle) เกิดขึ้นพร้อมกันเมื่อปริมาณรังสีต่ำกว่าเกณฑ์ ต้องปรับ mAs ให้เหมาะสม | `VERIFIED M4` |
| `enemy.motion_phantom` | ภูตภาพสั่นไหว (Motion Phantom) | ในความจริง: การขยับของผู้ป่วย (Motion Artifact) ทำให้ขอบภาพเบลอและซ้อนเป็นเงา วิธีแก้คือลดเวลาถ่ายภาพ (Short Time) และกลั้นหายใจ | `VERIFIED M4` |
| `enemy.elite_noise_slime` | จ่าฝูงสไลม์สัญญาณรบกวน (Elite Noise Slime) | ในความจริง: Noise สะสมระดับสูง (Severe Quantum Mottle) บดบังรอยโรคจริง ต้องปรับ kVp/mAs และ Grid ให้เหมาะกับความหนาผู้ป่วย | `VERIFIED M4` |
| `enemy.noise_pylon` | เสาสัญญาณรบกวน (Noise Pylon) | ในความจริง: แหล่งกำเนิดคลื่นรบกวนไฟฟ้า (RF / Electronic Noise) รบกวนตัวรับสัญญาณต้องถูกตัดแหล่งจ่ายจึงจะคืนความคมชัดของภาพ | `VERIFIED M5` |
| `boss.noise_king` | ราชันสัญญาณรบกวน (Noise King) | ในความจริง: Noise King เป็นตัวแทนของ Quantum Mottle + Electronic Noise + Artifact สะสม ต้องลด Noise ด้วยเทคนิค mAs/kVp ที่เหมาะสมและการกำบังสัญญาณรบกวน | `VERIFIED M5` |

## 3. Combat Skills & Consumables Review Queue (M2–M3)

- **M2 Consumables (`VERIFIED PASS`):**
  - `item-hospital-corn-soup` ("ซุปข้าวโพดอุ่นโรงพยาบาล / Hospital Warm Corn Soup", `+35% HP`, CD `12s`, `75 G`, `SIM` labeled, food item — no drug names).
  - `item-honey-lime-electrolyte` ("น้ำผึ้งมะนาวเกลือแร่ / Honey Lime Electrolyte Drink", `+50 EN`, CD `20s`, `95 G`, `SIM` labeled, cafeteria drink — no drug names).
- **M3 Combat Skills (`6` core skills — `VERIFIED PASS`):**

| Skill ID | Name (TH) | `"ในความจริง:"` Line (`skills.json` `realityTh`) | Status |
|---|---|---|---|
| `skill.combat.photon_burst` | ลำแสงโฟตอนบีบขอบ (Photon Burst) | ในความจริง: การบีบขอบลำแสง (Collimation) พอดีบริเวณ ROI ช่วยเพิ่มความคมชัดของภาพและลดรังสีกระเจิงสู่ผู้ป่วย | `VERIFIED` |
| `skill.combat.pulse_scan` | สแกนเปิดโปงสัญญาณลวง (Pulse Scan) | ในความจริง: การสแกนตรวจหา Artifact และสิ่งแปลกปลอมล่วงหน้าช่วยให้แยกภาพลวงออกจากพยาธิสภาพจริงได้แม่นยำ | `VERIFIED` |
| `skill.combat.shield_barrier` | ม่านตะกั่วกำบัง (Shield Barrier) | ในความจริง: ฉากกำบังตะกั่ว (Pb) และเสื้อกันรังสี 0.5mm Pb ช่วยลดการรับรังสีกระเจิงของผู้ปฏิบัติงานตามหลัก ALARA | `VERIFIED` |
| `skill.combat.static_field` | สนามกรองสัญญาณรบกวน (Static Field) | ในความจริง: การกรองสัญญาณรบกวนสถิต (Noise Filtering) และการชดเชยเทคนิคที่เหมาะสมช่วยรักษาความคมชัดของภาพดิจิทัล | `VERIFIED` |
| `skill.combat.resonance_wave` | คลื่นเรโซแนนซ์ผลักดัน (Resonance Wave) | ในความจริง: คลื่นความถี่เรโซแนนซ์และ Gradient ในงานถ่ายภาพช่วยแยกสัญญาณเนื้อเยื่อได้อย่างปลอดภัยโดยไม่ใช้รังสีไอออไนซ์ | `VERIFIED` |
| `skill.combat.xray_overdrive` | โอเวอร์ไดรฟ์เร่งพลังงาน (X-Ray Overdrive) | ในความจริง: การใช้กำลังหลอดสูงสุดในเวลาที่สั้นที่สุด (High mA / Short Time) ช่วยหยุดภาพอวัยวะที่เคลื่อนไหวได้คมชัด | `VERIFIED` |

- *(Plus all `76` existing skills verified `82/82` with `"ในความจริง:"` in `skills.json` via `tools/validate-combat-data.ts`.)*
- **Instructor Review Items:** Flag any uncertain clinical/dosimetry metaphors for review alongside `docs/CONTENT_REVIEW.md`. Note `CombatHotbarView.ts:37` uses `mri: 'icon-trefoil'` as a generic UI fallback icon — MRI uses non-ionizing magnetic fields, so switching that UI fallback to `icon-skills` is recommended.
