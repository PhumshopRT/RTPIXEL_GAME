# RADTECH PIXEL — Economy, Shops, Gear & Deterministic Crafting (`docs/NEXT_ECONOMY.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!IMPORTANT]
> **Ethical & Educational Economy (`dec.04`, `dec.05`, `dec.20`):** เกมนี้ **ปลอด Pay-to-Win 100%** — ไม่มี Gacha, ไม่มีระบบตีบวกแล้วของพัง, ไม่ขายไอเทมผ่านเคสง่ายขึ้นด้วยเงินจริง และเกรดประเมินทางคลินิก (`S/A/B/C`) ขึ้นอยู่กับฝีมือ/ความรู้ของผู้เล่นล้วน ๆ

## สรุป (Executive Summary)
- จัดโครงสร้างไอเทมเป็น **9 หมวดหมู่มาตรฐาน (`item.*`)** เชื่อมโยงทั้งระบบคลินิก (Key Items, Markers, Calibration Kits) และระบบ MMORPG (PPE Armor, Tools, Buff Meals, Cosmetics, Crafting Mats, Tokens) พร้อม **รักษา & Migrate ไอเทมเก่า 100%** (`src/data/items.json` + `src/legacy/content.ts`)
- เปิดร้านค้าเฉพาะทาง **7 แห่งในโรงพยาบาล (`dec.04`)** รองรับ **2 สกุลเงินหลักในเกม** (**`Coins`** สำหรับบริโภคประจำวัน และ **`Duty Tokens`** จาก Dungeon/Weekly Round สำหรับของ Rare/Pity `dec.21`)
- สร้างระบบ **Deterministic Protocol & Gear Workbench (`dec.05`)** ที่ผสานสูตรวัสดุเป็นอุปกรณ์ระดับสูงขึ้นแบบ **100% Success Rate** (Zero Toxic RNG!)
- คำนวณงบ **Coins/hr (`Sources vs Sinks`)** เพื่อป้องกันเงินเฟ้อในระยะยาว

## สมมติฐาน (Assumptions)
1. ผู้เล่นเริ่มต้นมี **`500 Coins`** ตาม `SaveManager.ts` ปัจจุบัน และสามารถขายไอเทมขยะ/วัสดุซ้ำคืนร้านในราคา `40%` ของราคาซื้อ
2. การโอนเงิน/ประมูลระหว่างผู้เล่น (`Player-to-Player Auction House`) **ไม่เปิดใน v1–Phase 5** เพื่อกัน Bot Farming และ Real-Money Trading (RMT); มีเพียงระบบ **Shared Party Drop Roll / Token Exchange** และ Cosmetic Showroom
3. อาหาร/กาแฟในโรงอาหาร (`Cafeteria`) ให้ Buff Stamina Regen, Move Speed หรือ Focus regen ในดันเจี้ยน **แต่ไม่มีผลเปลี่ยนคะแนนฟิสิกส์ในห้อง X-Ray**

## การตัดสินใจหลักที่เกี่ยวข้อง
อ้างอิง [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md): `dec.04` (7 Hospital Shops), `dec.05` (Deterministic Workbench), `dec.12` (Low-cost Respec), `dec.20` (Zero P2W), `dec.21` (Dungeon Pity Tokens).

---

## 1. Unified 9 Item Categories & Legacy Item Migration

| # | Category ID | Function in Gameplay | Examples (`item.*`) | Stackable / Trade |
|---:|---|---|---|---|
| 1 | `cat.clinical_key` | เอกสาร/อุปกรณ์บังคับในคลินิก (Quest Keys) | `item.student_id`, `item.referral_chest_pa`, `item.mri_clearance_pass` | Unique (`1`) |
| 2 | `cat.ppe_armor` | เสื้อกาวน์, Lead Apron, Thyroid Collar, Eyewear (`10 slots`) | `item.lead_apron_05`, `item.thyroid_shield`, `item.leaded_glasses` | Non-stack / Equippable |
| 3 | `cat.tools_gear` | R/L Markers, Dosimeter Badge, Portable Phantom, Sponges | `item.lead_markers_rl`, `item.dosimeter_osl`, `item.collimator_lens` | Equippable |
| 4 | `cat.consumable` | ยา/กาแฟฟื้น HP Shield & Stamina ในดันเจี้ยน | `item.coffee_espresso`, `item.electrolyte_pack`, `item.coolant_spray` | Stack (`99`) |
| 5 | `cat.protocol_scroll` | ใบช่วยจำเทคนิค / การ์ดสรุปอ้างอิง (`One-time Inspect / Dungeon Buff`) | `item.scroll_15pct_rule`, `item.scroll_bontrager_skull`, `item.scroll_fdg_prep` | Stack (`50`) |
| 6 | `cat.material` | ชิ้นส่วนสำหรับ Craft ที่ Workbench (`dec.05`) | `item.mat_lead_plate`, `item.mat_quartz_lens`, `item.mat_phantom_wax`, `item.mat_tungsten_foil` | Stack (`999`) |
| 7 | `cat.codex_card` | การ์ดบอส & แผนภาพกายวิภาคจากการเคลียร์ดันเจี้ยน | `item.card_scattered_photon`, `item.card_tesla_poltergeist`, `item.card_isocenter` | Collection Ledger |
| 8 | `cat.cosmetic` | ชุด/หมวก/ออร่า/ฉายา Röntgen Event (100% หาได้ในเกม) | `item.hat_surgical_cap`, `item.coat_senior_gold`, `item.pin_world_rad_day` | Cosmetic Locker |
| 9 | `cat.currency_token` | เหรียญ Duty Tokens ระดับ Tier (`R / CT / MRI / RT-Nuc`) | `item.token_duty_silver`, `item.token_duty_gold`, `item.token_qa_seal` | Ledger Wallet |

### Migration ของ Legacy Items (`src/data/items.json` + `src/legacy/content.ts`)
- **Active Current Items (Keep Exact ID + Alias):** `student-id`, `referral-chest-pa`, `lead-markers-rl`, `dosimeter-badge`, `lead-apron`, `positioning-sponge` → เก็บ Alias Map สู่ `item.*` อัตโนมัติใน `SaveManager` v7
- **Legacy Items Revived (`src/legacy/content.ts`):** `pixel-coat` → `item.coat_intern_blue` (`slot.uniform`), `basic-scanner` → `item.tool_hand_scanner` (`slot.tool_main`), `noise-detector` → `item.tool_noise_analyzer` (`zone.ward_qa`), `anatomy-lens` → `item.scroll_anatomy_lens`, `phantom-sensor` → `item.mat_phantom_wax`

---

## 2. Seven Hospital Shops (`shop.*`, `dec.04`)

| Shop ID | Zone Location | Keeper NPC | Currency | Core Inventory & Unlock Tier |
|---|---|---|---|---|
| `shop.supply_depot` | `zone.supply_mall` | *P'Ton Supply Clerk* | `Coins` | Lead Aprons (`T1–T3`), Sponges, Thyroid Collars, R/L Radiopaque Sets |
| `shop.cafeteria` | `zone.supply_mall` | *Auntie Nid Cafeteria* | `Coins` | Iced Thai Tea (`+15% Stamina Regen`), Espresso (`+10% Move Spd 5m`), Bento Heal Packs |
| `shop.bookstore` | `zone.academy` | *Librarian Pla* | `Coins` | Protocol Reference Scrolls (`Chest/Skull/CT/MRI/RT`), Exam Prep Sheets |
| `shop.qa_calibration` | `zone.ward_qa` | *Physicist Dr. Somkiat* | `Coins` + `token_qa_seal` | QA Phantoms, High-Spec OSL Dosimeters, Collimator Lenses, Noise Analyzer Mods |
| `shop.radiopharm` | `zone.ward_nucmed` | *NucMed Pharm Mint* | `Coins` (Lv.62+) | Tungsten Vial Shields, Contamination Spill Kits, Half-Life Chronometers |
| `shop.tailor_wardrobe` | `zone.supply_mall` | *Tailor Ken* | `Coins` / `Event Tokens` | Uniform Palette Dyes, Lab Coats, Surgical Caps, Röntgen Souvenir Pins (Pure Cosmetic) |
| `shop.duty_quartermaster` | `zone.guild_hall` | *Master Tech Maya* | **`token_duty_silver / gold`** | **Dungeon Pity Shop (`dec.21`)**: Boss Blueprints, Endgame PPE Sets (`T3–T5`), Title Emblems |

---

## 3. Deterministic Crafting & Upgrade Workbench (`dec.05`)

ตั้งอยู่ที่ **`zone.ward_qa`** และ **`zone.supply_mall`**: **ความสำเร็จ 100% ทุกสูตร — ไม่มีไอเทมแตกหรือสูญเปล่า**
- **Tier Upgrade Formula (ไม่สุ่ม):**
  - `T1 → T2 PPE/Tool`: ใช้ Base Item + `4× mat_lead_plate` + `3× token_qa_seal` + `450 Coins` = **T2 Upgrade** (`+10%` Dungeon Stat, +`5%` Stamina)
  - `T2 → T3 Mastery Gear`: ใช้ T2 Item + `6× mat_tungsten_foil` + `5× token_duty_silver` + `1,500 Coins` = **T3 Upgrade**
- **Sample Recipes (`recipe.*`):**
  1. `recipe.alara_apron_plus`: `lead-apron` + `4× mat_lead_plate` + `2× mat_phantom_wax` + `400 Coins` → `item.apron_alara_tier2` (`+18% Scatter Def`)
  2. `recipe.osmium_markers`: `lead-markers-rl` + `3× mat_quartz_lens` + `300 Coins` → `item.markers_luminous_pro` (`Visual marker glow + Cooldown -20%`)
  3. `recipe.cal_phantom_cube`: `5× mat_phantom_wax` + `2× token_qa_seal` + `600 Coins` → `item.qa_phantom_kit` (ใช้เปิดฝึก QA Lab Bonus Daily)
  4. `recipe.espresso_thermos`: `3× coffee_bean` + `150 Coins` → `item.thermos_focus_3charges` (พกพากดในดันเจี้ยนได้ 3 ครั้ง)

---

## 4. Economy Ledger: Sources vs Sinks (Coins/Hour & Anti-Inflation Balance)

### 4.1 Simulated Rate Table (Per Typical Active Hour)
| Tier Band | Clinical Rounds (`~2–3 cases/hr`) | Dungeon Runs (`~2 runs/hr`) | Quests / QA / Salvage | **Gross Inflow (`Coins/hr`)** | **Expected Outflow Sinks (`Coins/hr`)** | **Net Saved (`Coins/hr`)** |
|---|---:|---:|---:|---:|---:|---:|
| **Early (`Lv.1–24`)** | `240` (`80–120`/case) | `220` (`dungeon.scatter_crypt`) | `140` | **~`600`** | Potions `120` + Repair/QA `80` + Shop T1 save `150` = **`350`** | **`+250`** |
| **Mid (`Lv.25–59`)** | `480` (CT/MRI multi-case) | `650` (CT/MRI dungeons) | `270` | **~`1,400`** | Consumables `300` + Respec/Craft `450` + T2 Gear `200` = **`950`** | **`+450`** |
| **Endgame (`Lv.60–99`)** | `800` (RT/PET-CT cases) | `1,350` (LINAC/HotLab) | `450` | **~`2,600`** | High-Tier Consumables `550` + Craft/Calibration `1,150` + Cosmetics `350` = **`2,050`** | **`+550`** |

- **หลักคุมเงินเฟ้อ:**
  1. มี **Hard Coins Sink** ที่เป็นประโยชน์จริง: ค่าวัสดุ Calibration, อาหาร/กาแฟ Dungeon Buff, การ Craft ชุดสายรอง (T2/T3 สำหรับสายที่ 2), Skill Respec หลัง `Lv.25`, และ Cosmetic Wardrobe (`1,500–8,000 Coins`)
  2. **Weekly Token Cap (Soft):** `token_duty_gold` จำกัดโบนัสเร่งด่วนไม่เกิน `20/สัปดาห์` สำหรับคนที่อยากวิ่งซ้ำเร็ว แต่เปิดให้ฟาร์ม `Silver Tokens` ได้เรื่อย ๆ เพื่อให้นักศึกษาเรียนตามจังหวะตัวเองได้
  3. **Authoritative Ledger (`dec.13`):** เมื่อต่อ Multiplayer Phase 5 เซิร์ฟเวอร์เป็นคนเขียน Coins/Tokens/Loot Drops ลง PostgreSQL เท่านั้น ป้องกัน `localStorage` edit cheats ขึ้น Leaderboard
