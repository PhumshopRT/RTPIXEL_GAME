# RADTECH PIXEL — Architecture & Design Decision Log (`docs/NEXT_DECISION_LOG.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

## สรุป (Executive Summary)
- บันทึกการตัดสินใจเชิงสถาปัตยกรรม การออกแบบเกม โครงสร้างทักษะ Rig ผู้ป่วย เศรษฐกิจ และ Multiplayer ทั้งหมด **22 รายการ** (`dec.01`–`dec.22`) โดยอ้างอิงผลจริงจาก **Live TypeSafe JEV System One API** (`https://api.typesafe.ai/v1/systemone`, Model: **`jev-1.14.0`**) ครบ 4 Batch (`200 OK`) — ไม่มีคำถามใดที่เป็นค่าเดาหรือผลจำลอง
- เอกสารต้นทาง Raw JSON ของผล JEV ทั้งหมดถูกจัดเก็บไว้ที่ [jev-decisions-raw.json](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/evidence/jev-decisions-raw.json) (ไม่เก็บ API Key ลงในไฟล์ใด ๆ ของ repo)
- สังเกตจุดความมั่นใจต่ำที่ต้องเสริมเหตุผลทางวิศวกรรมเป็นพิเศษ: `dec.02_rig_approach` (`modular_layered_pixel_rig` ชนะที่ `p=0.58` เทียบ `static_baked_poses_only` `p=0.40`, confidence `0.37`) และ `dec.07_cases_2_5` (`upgrade_and_expand` ชนะที่ `p=0.84`, confidence `0.76`) จึงกำหนด Technical Spike เพื่อตรวจความคมของพิกเซลใน Phase 1 ก่อนผลิต Full Pose Catalog

## สมมติฐาน (Assumptions)
1. การตัดสินใจที่ JEV System One เลือกให้ค่าความน่าจะเป็น (`p >= 0.80`) ถูกใช้เป็น Baseline Architecture เว้นแต่การทดสอบ Technical Spike ใน Phase 1 พบข้อจำกัดเฉพาะด้านบน Canvas 2D / WebGL ของ Phaser 3.90
2. ข้อจำกัดด้านคลินิกที่อยู่เหนือขอบเขต Model (`No-P2W`, `PDPA ม.20/26`, `Scientific Truth Invariant`) เป็น Hard Constraints ตาม `AGENTS.md` และ Brief จึงไม่เปิดให้ Option ที่ละเมิดผ่านเกณฑ์ได้

## การตัดสินใจหลัก & คำถามที่ยังค้าง
- ทุกการตัดสินใจด้านล่างเชื่อมโยงตรงไปยัง **คำถาม 10 ข้อของเจ้าของโครงการ (Part 15 Q1–Q10)** ใน [NEXT_ROADMAP.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_ROADMAP.md)
- คำถามที่ยังต้องรอเจ้าของยืนยันหลังอ่านแผน: (1) งบเป้าหมายโฮสต์ Backend SG ต่อเดือนใน Phase 5 (`$15–$50/ด.` หรือ `Self-hosted VPS`), (2) ต้องการใช้ Art Generator เสริมแบบเสียค่า API หรือคง Zero-Cost Procedural/Local `codeart2d` + `pixelfx`, (3) โมเดล PvP ใน Training Arena ต้องการเปิดใน v1 หรือเลื่อนไป Phase 6

---

## 1. Live JEV System One Session Telemetry
- **Endpoint:** `POST https://api.typesafe.ai/v1/systemone`
- **Model Reported:** `jev-1.14.0` (requested alias: `jev-latest`)
- **Timestamp (UTC):** `2026-11-27T16:23:58Z` – `2026-11-27T16:26:35Z`
- **Raw Log:** [jev-decisions-raw.json](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/evidence/jev-decisions-raw.json)

| Batch ID | Questions Count | HTTP Status | Input Tokens | Output Tokens | Response `x-request-id` |
|---|---:|---:|---:|---:|---|
| `batch-1-architecture-and-legacy` | 7 | `200 OK` | `1,462` | `411` | `null` (ไม่ส่ง header กลับมาใน payload นี้) |
| `batch-2-mmorpg-progression-and-combat` | 5 | `200 OK` | `1,117` | `352` | `null` |
| `batch-3-multiplayer-roadmap-and-mvp` | 5 | `200 OK` | `1,225` | `366` | `null` |
| `batch-4-ux-and-ethics` | 5 | `200 OK` | `1,085` | `401` | `null` |
| **Total Verified Usage** | **22** | **4/4 `200 OK`** | **`4,889`** | **`1,530`** | — |

---

## 2. Decision Matrix (`dec.01`–`dec.22`)

### Batch 1 — Core Refactors, Positioning Rig & Legacy Features
| Decision ID | Topic | Chosen Option (Live JEV) | Confidence | Full Probability Breakdown | Technical Rationale & Overrides | Downstream Blueprint |
|---|---|---|---:|---|---|---|
| `dec.01` | Pre-expansion refactor timing (`dec_01_refactor_timing`) | `fix_critical_first` | `1.00` | `fix_critical_first`: **1.00**, `refactor_mid_stream`: 0.00, `big_bang_rewrite`: 0.00 | SaveManager v6 มีบั๊กทำ `legacyState` หาย (`SaveManager.ts:296-343`) + UI monolith (`MenuModals` 789 บรรทัด, `HospitalWorldScene` 712 บรรทัด) ต้องแยก ViewModel ก่อนสร้าง Dungeon/Skills | [NEXT_TECHNICAL_ARCHITECTURE.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_TECHNICAL_ARCHITECTURE.md) |
| `dec.02` | Patient Positioning Rig (`dec_02_rig_approach`) | `modular_layered_pixel_rig` | `0.37` | `modular_layered_pixel_rig`: **0.58**, `static_baked_poses_only`: 0.40, `spine_2d_skeletal`: 0.02 | JEV ให้ Layered Pixel Rig นำแบบเฉียดฉิวเนื่องจาก static baked ขยาย 6+ projections/angles หนักเกินไป ขณะที่ Spine 2D ($99–$449 + sub-pixel blur) ผิด Art Identity Lock → **ตั้ง Spike 2 วันใน Phase 1** พิสูจน์ snapped pixel-grid RenderTexture ก่อนผลิตจริง | [NEXT_PATIENT_POSITIONING.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_PATIENT_POSITIONING.md) |
| `dec.03` | Legacy `Noise Lab` (`dec_03_noise_lab`) | `qa_physics_minigame` | `0.96` | `qa_physics_minigame`: **0.97**, `permanently_cut`: 0.02, `core_title_pillar`: 0.01 | เปลี่ยน Noise Lab เดิม (`featureFlags`) เป็น `zone.ward_qa` (QA & Image Quality Diagnostics Station) สอน `DI`, Quantum Mottle, SNR และ Calibration | [NEXT_WORLD_MAP.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_WORLD_MAP.md) |
| `dec.04` | Legacy `Shop` (`dec_04_shop`) | `ro_style_multi_vendor` | `1.00` | `ro_style_multi_vendor`: **1.00**, `single_menu_tab`: 0.00, `remove_shop`: 0.00 | สร้าง 7 ร้านค้าแยกตามแผนก (`Supply`, `Bookstore`, `Cafeteria`, `Radiopharm`, `Calibration`, `Uniform`, `Dungeon Token`) ใช้ Coins/Tokens ในเกม 100% | [NEXT_ECONOMY.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_ECONOMY.md) |
| `dec.05` | Legacy `Crafting` (`dec_05_crafting`) | `protocol_and_gear_workbench` | `0.98` | `protocol_and_gear_workbench`: **0.99**, `no_crafting`: 0.01, `gacha_enhance_break`: 0.00 | Deterministic Protocol & PPE Workbench ไม่มีระบบตีบวกแตกแบบสุ่มที่เป็นพิษ | [NEXT_ECONOMY.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_ECONOMY.md) |
| `dec.06` | Legacy `Relationships` (`dec_06_relationships`) | `clinical_mentorship_rep` | `0.98` | `clinical_mentorship_rep`: **0.99**, `remove_relationships`: 0.01, `romance_dating_sim`: 0.00 | ปรับค่า Affinity เดิมเป็นระบบ Department Trust & Mentorship Ranks (รับรางวัลคู่มือเทคนิค, เควสต์พิเศษ และสิทธิ์เปิดห้องขั้นสูง) | [NEXT_GAME_DESIGN.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_GAME_DESIGN.md) |
| `dec.07` | Legacy `Cases 2–5` (`dec_07_cases_2_5`) | `upgrade_and_expand` | `0.76` | `upgrade_and_expand`: **0.84**, `dungeon_trash_only`: 0.09, `delete_legacy_cases`: 0.07 | อนุรักษ์ `chest-lateral`, `hand-pa`, `wrist-pa`, `knee-ap` จาก `src/legacy/cases.ts` มาเพิ่ม PoseRig จริง + เกณฑ์ Bontrager ใน Phase 2 | [NEXT_PATIENT_POSITIONING.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_PATIENT_POSITIONING.md) |

### Batch 2 — MMORPG Progression, Skill Tree & Dungeon Combat
| Decision ID | Topic | Chosen Option (Live JEV) | Confidence | Full Probability Breakdown | Technical Rationale | Downstream Blueprint |
|---|---|---|---:|---|---|---|
| `dec.08` | Dungeon combat model (`dec_08_dungeon_combat`) | `hybrid_realtime_plus_tactical_burst` | `1.00` | `hybrid_realtime_plus_tactical_burst`: **1.00**, `pure_static_quiz_menu`: 0.00, `pure_hack_and_slash_no_edu`: 0.00 | เดิน-หลบ Telegraph scatter แบบ Real-time + กดสกิล Hotbar 6 ช่อง ควบคู่กับจังหวะ Boss Phase ที่ต้องจัดท่า/ตั้งเทคนิค/คัดกรอง MRI จริงเพื่อทำลายเกราะบอส | [NEXT_DUNGEON_DESIGN.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DUNGEON_DESIGN.md) |
| `dec.09` | Level cap & curve (`dec_09_level_and_curve`) | `cap_99_tiered_years_plus_spec` | `1.00` | `cap_99_tiered_years_plus_spec`: **1.00**, `cap_20_linear`: 0.00, `infinite_leveling`: 0.00 | Max Base Level **99** แบ่งเฟสตามหลักสูตร 4 ปีไทย + เปลี่ยนสายอาชีพเฉพาะทางที่ **Lv.25** (และ Master Spec Lv.75) ด้วย Piecewise EXP curve คุม pacing สม่ำเสมอ | [NEXT_GAME_DESIGN.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_GAME_DESIGN.md) |
| `dec.10` | Skill tree launch scope (`dec_10_skill_scope`) | `v1_30_nodes_full_76_nodes` | `1.00` | `v1_30_nodes_full_76_nodes`: **1.00**, `ship_100_nodes_day1`: 0.00, `keep_16_nodes_no_spec`: 0.00 | ส่งมอบ **30 nodes** ใน v1 Vertical Slice (`6 Common + 4×6 Spec`) บน Schema ที่ขยายได้ถึง **76 nodes** ใน Full Expansion โดยทุก node ให้เพียง UX/tactical aid เท่านั้น | [NEXT_SKILL_TREE.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_SKILL_TREE.md) |
| `dec.11` | Solo dungeon entry (`dec_11_solo_dungeon`) | `npc_party_fellows_or_dynamic_scale` | `1.00` | `npc_party_fellows_or_dynamic_scale`: **1.00**, `strict_4p_mandatory`: 0.00, `solo_only_no_coop`: 0.00 | เล่นเดี่ยวได้ทันทีด้วย **AI Clinical Fellows** (Senior Tech / Med Physicist / Care Nurse) และ Dynamic HP scaling ส่วน Co-op 2–4 คนได้โบนัส Synergy & Drop | [NEXT_DUNGEON_DESIGN.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DUNGEON_DESIGN.md) |
| `dec.12` | Skill reset economy (`dec_12_skill_respec`) | `free_early_low_coin_later` | `1.00` | `free_early_low_coin_later`: **1.00**, `permanent_brick`: 0.00, `paid_cash_reset_only`: 0.00 | รีสกิลฟรีไม่จำกัดถึง `Lv.25` จากนั้นจ่ายเพียง Coins ในเกม (`200 + 25×Lv`) ป้องกันความเครียดจากการลองสายใหม่ | [NEXT_SKILL_TREE.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_SKILL_TREE.md) |

### Batch 3 — Multiplayer, World Topology, MVP & Roadmap Order
| Decision ID | Topic | Chosen Option (Live JEV) | Confidence | Full Probability Breakdown | Technical Rationale | Downstream Blueprint |
|---|---|---|---:|---|---|---|
| `dec.13` | Authoritative backend (`dec_13_backend_choice`) | `colyseus_ts_sg_plus_supabase` | `1.00` | `colyseus_ts_sg_plus_supabase`: **1.00**, `cloudflare_do_only`: 0.00, `firebase_only`: 0.00, `no_backend_p2p`: 0.00 | Frontend อยู่บน GitHub Pages (Static) + Backend TypeScript `Colyseus` ใน Singapore + `Supabase Auth/PostgreSQL` (`ap-southeast-1`) ใช้ Data contracts ร่วมกับ Phaser 3 TS โดยตรง | [NEXT_MULTIPLAYER.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_MULTIPLAYER.md) |
| `dec.14` | World sharding topology (`dec_14_world_topology`) | `sharded_hub_channels_plus_instanced_dungeons` | `1.00` | `sharded_hub_channels_plus_instanced_dungeons`: **1.00**, `single_global_1000p_room`: 0.00, `lobby_list_no_shared_hub`: 0.00 | ช่อง Hospital Hub (`30–50` คน/ชาแนล) ลด clutter & bandwidth + Instanced 4-player Dungeon Rooms แยกโหลดอิสระ | [NEXT_MULTIPLAYER.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_MULTIPLAYER.md) |
| `dec.15` | Chat & PDPA safety (`dec_15_chat_safety`) | `quick_chat_emotes_plus_moderated_party_chat` | `1.00` | `quick_chat_emotes_plus_moderated_party_chat`: **1.00**, `unmoderated_open_world_chat`: 0.00, `mute_all_social`: 0.00 | Public Hub ใช้ Quick-Chat วิชาชีพ + Pixel Emotes ป้องกันสแปม/คำหยาบ/การเผลอพิมพ์ PHI จริง; Party Chat จำกัด 4 คนพร้อม Mute/Block/Report + PDPA Age Gate | [NEXT_MULTIPLAYER.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_MULTIPLAYER.md) |
| `dec.16` | MVP Vertical Slice scope (`dec_16_mvp_scope`) | `expanded_hub_rig_v1skills_1dungeon_presence` | `0.98` | `expanded_hub_rig_v1skills_1dungeon_presence`: **0.99**, `hub_walk_only`: 0.01, `all_6_modalities_day1`: 0.00 | รวม Core clean + Rig (`6` projections) + Hospital Wing ขยาย + v1 Skill Tree (`30 nodes`) + `dungeon.scatter_crypt` + Ghost/Channel Presence พิสูจน์ครบทุกเสาหลัก | [NEXT_ROADMAP.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_ROADMAP.md) |
| `dec.17` | Phase sequence (`dec_17_phase_order`) | `foundation_artrig_skills_world_dungeon_mp` | `1.00` | `foundation_artrig_skills_world_dungeon_mp`: **1.00**, `multiplayer_before_core_cleanup`: 0.00, `cosmetics_before_rig`: 0.00 | แก้บั๊ก/โครงสร้างก่อน (`Phase 0`) → Art/Rig/FX (`Phase 1`) → Cases/Skills (`Phase 2`) → World/Economy (`Phase 3`) → Dungeon (`Phase 4`) → Multiplayer (`Phase 5`) → Modality Endgame & Live QA (`Phase 6`) | [NEXT_ROADMAP.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_ROADMAP.md) |

### Batch 4 — UX Cadence, Ethics, Pity Loot & Navigation
| Decision ID | Topic | Chosen Option (Live JEV) | Confidence | Full Probability Breakdown | Technical Rationale | Downstream Blueprint |
|---|---|---|---:|---|---|---|
| `dec.18` | Learning card timing (`dec_18_learning_card_timing`) | `post_exposure_and_codex_plus_optional_hints` | `1.00` | `post_exposure_and_codex_plus_optional_hints`: **1.00**, `popup_every_step_unskippable`: 0.00, `no_explanations_score_only`: 0.00 | สรุปคลินิกสั้น ๆ หลังกด EXPOSE / จบ Boss Encounter + เปิดอ่านละเอียดได้ทุกเมื่อใน Codex เพื่อไม่ขัดจังหวะแอ็กชัน | [NEXT_GAME_DESIGN.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_GAME_DESIGN.md) |
| `dec.19` | Initial Rig projections (`dec_19_pose_rig_mvp_projections`) | `chest_pa_lat_extremity_skull_cspine_core6` | `1.00` | `chest_pa_lat_extremity_skull_cspine_core6`: **1.00**, `chest_pa_only_no_lat_or_extremity`: 0.00, `all_60_bontrager_projections_v1`: 0.00 | ครอบคลุม 6 ท่าพิสูจน์ทุกข้อต่อ (`Chest PA`, `Chest Lat`, `Hand PA`, `Knee AP`, `C-Spine Lat`, `Skull PA Caldwell 15°`) ก่อนขยายสู่ 24+ ท่า | [NEXT_PATIENT_POSITIONING.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_PATIENT_POSITIONING.md) |
| `dec.20` | Ethical economy (`dec_20_monetization_and_rewards`) | `zero_p2w_earnable_all_cosmetic_or_institutional` | `1.00` | `zero_p2w_earnable_all_cosmetic_or_institutional`: **1.00**, `sell_instant_grade_s_boosters`: 0.00, `lootbox_gacha_exclusives`: 0.00 | เกมการศึกษาต้องเป็น Zero Pay-to-Win: ไอเทม/สกิลที่มีผลต่อเกมเพลย์ 100% หาได้จากการเล่นเท่านั้น | [NEXT_ECONOMY.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_ECONOMY.md) |
| `dec.21` | Dungeon loot & pity (`dec_21_dungeon_loot_and_pity`) | `tier_drops_plus_deterministic_token_pity` | `1.00` | `tier_drops_plus_deterministic_token_pity`: **1.00**, `pure_01pct_rng_no_pity`: 0.00, `guaranteed_max_gear_run1`: 0.00 | ทุกการเคลียร์ได้ `Duty Tokens` ไปแลก Blueprint/Gear แน่นอน (Pity 5–8 รอบ) ผสม Rare Blueprint drop | [NEXT_DUNGEON_DESIGN.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DUNGEON_DESIGN.md) |
| `dec.22` | World Map & Navigation (`dec_22_minimap_and_navigation`) | `interactive_world_atlas_plus_porter_warp` | `1.00` | `interactive_world_atlas_plus_porter_warp`: **1.00**, `static_bullet_list_only`: 0.00, `disable_minimap`: 0.00 | แทนที่ Map tab ที่เป็นข้อความล้วนใน `MenuModals.ts` ด้วย Interactive 13-Zone Atlas + Porter Fast Travel ที่ปลดล็อกตามการเดินสำรวจ | [NEXT_WORLD_MAP.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_WORLD_MAP.md) |
