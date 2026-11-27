# RADTECH PIXEL — PixelFX & Visual Effects Pipeline (`docs/NEXT_PIXELFX_PLAN.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!IMPORTANT]
> **Art Lock, Memory Budget & Accessibility (`src.tech.wcag-231`):** PixelFX ทุกตัวต้อง Quantize เข้าสีจาน `radtech.palette.json` (`#141A33`, `#88C8FF`, `#FFC94A`, `#5FB5FF`, `#6FE3C1`, `#D93848`), มีขนาด Render ที่ไม่บดบัง Field การเดิน, ห้ามซ้อนทับ Modal UI (`#bug.ux.01`), และต้องผ่าน **WCAG 2.3.1 Flash Governor (`≤ 3 flashes/s`)** ทุกชิ้น

## สรุป (Executive Summary)
- **ตรวจสอบ PixelFX ปัจจุบัน (`public/assets/pixelfx-*.png/json`):** พบ Asset Preload รวม `2.12 MB` (`9` เอฟเฟกต์ @ `33ms/frame`) โดยใช้จริงเพียง `5` ตัว (`fountain`, `gold-sparkle`, `heart-lost`, `level-up`, `scanner`) ขณะที่ **`~708 KB` (`confetti`, `quest-complete`, `xray-acquisition`, `exclamation`) ถูกโหลดลง RAM ทุก boot แต่ไม่เคยถูกเล่นจริง** (พร้อมพบ Bug Visual Z-order บน `06-xray-review-1280x720.png`)
- **ประหยัด VRAM/Download ด้วย Lazy FX Bundles & Object Pooling:** แยก Preload เฉพาะ Core UI FX; ย้าย FX ดันเจี้ยนโหลดตาม Zone; ตั้ง **`FxManager` Pool + Budget Max 12 active bursts / frame**
- **Catalog 22 PixelFX สำหรับทุก Workflow:** จับคู่โดยตรงจาก **`pixelfx` 244 effects library** (รัน Preview ฟรี $0 แล้วใน [docs/next/fx-preview/](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/fx-preview/)) โดย **ระวังปัญหา Embedded Mannequin Silhouette** (เช่น `holy/heal` ที่มีหุ่นเทาฝังในเฟรม ต้องสลับใช้ `holy/heal-aoe` หรือตัด silhouette ระหว่าง export ด้วย `--no-actor`/clean slice)

## สมมติฐาน (Assumptions)
1. ฐานรากของ Skill `pixelfx` (`node tools/render.mjs --sheet --opts '{"palette":[...]}'`) สามารถเรนเดอร์ Sprite Sheet PNG+JSON ที่ล็อก Palette สีของเกมได้โดย **ไม่มีค่าใช้จ่าย API ($0)** และผ่าน `radtech-pixel-art-direction`
2. เกมล็อก Native Resolution ต่อ Particle Frame ที่ ~`48×48` ถึง `204×128` (ย่อหรือ Trim Transparent Borders ของ `pixelfx` จาก `30fps` ลงเหลือ `15–20 fps` สำหรับ Non-critical VFX เพื่อประหยัด Texture Atlas Memory ลง >55%)
3. ในโหมด `Reduced Motion` (Settings) เอฟเฟกต์ที่มีการกระพริบสีขาว/สโตรบ จะเปลี่ยนเป็น Fade/Glow อ่อนทันทีและปิด Screen Shake

## การตัดสินใจหลักที่เกี่ยวข้อง
อ้างอิง [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md): `dec.01` (Fix `~708 KB` wasted preload), `dec.08` (Combat FX), `dec.16` (MVP FX scope).

---

## 1. Audit of Existing Preloaded PixelFX (`src/data/assets.manifest.json`)

| Key (`assets.manifest.json`) | File Size (PNG) | Frame Size / Count | Runtime Status Today | Planned Action (Phase 0–1) |
|---|---:|---|---|---|
| `fx-fountain` | `439.6 KB` | `120×104` / `60f` | ✅ Active on `zone.plaza` | **Keep & Trim** empty padding/20fps option (~40% lighter) |
| `fx-level-up` | `726.7 KB` | `176×138` / `97f` | ⚠️ Active but overlaps Review Modal (`#bug.ux.01`) | **Fix Depth Layer** + Lazy-load / compact to `~280 KB` |
| `fx-gold-sparkle` | `91.4 KB` | `112×108` / `42f` | ✅ Active on Reward/Coins | Keep (`core` pack) |
| `fx-heart-lost` | `73.3 KB` | `96×88` / `46f` | ✅ Active on Retake | Keep (`xray` pack) |
| `fx-scanner` | `77.4 KB` | `112×78` / `96f` | ✅ Active on `EXPOSE` scan | Keep (`xray` pack) |
| **`fx-confetti`** | **`343.6 KB`** | `200×140` / `103f` | ❌ **NEVER PLAYED (`Wasted`)** | Remove from Core Boot → Lazy `event` pack or Achievement Celebration |
| **`fx-quest-complete`** | **`231.0 KB`** | `204×92` / `79f` | ❌ **NEVER PLAYED (`Wasted`)** | Wire to Quest Turn-in Banner (`UIScene` toast) in Phase 1 |
| **`fx-acquisition`** | **`85.2 KB`** | `112×108` / `42f` | ❌ **NEVER PLAYED (`Wasted`)** | Wire to Equipment / Item Pickup / Codex Unlock |
| **`fx-exclamation`** | **`48.2 KB`** | `84×104` / `43f` | ❌ **Anim defined (`HospitalWorldScene.ts:547`), never attached** | Replace ugly overlapping text `!` or fix NPC overhead alert (`#bug.ux.02`) |

> [!TIP]
> **Direct Verification Observation (`pixelfx` Preview Render):** ในการทดลองเรนเดอร์ฟรี (`docs/next/fx-preview/holy/heal/contact.png` และ `scifi/force-field/contact.png`) พบว่า `scifi/force-field` (`184×104`, `72f`) เรนเดอร์โดมโปร่งใสสวยงามเข้ากับชุดสีไซอัน `#88C8FF` ทันทีแม้ใช้ `--no-actor`, **แต่** `holy/heal` (`80×104`, `58f`) มีเงารูปหุ่นเกราะเทาฝังในภาพแม้ส่ง `--no-actor`! ดังนั้นในการ Generate Batch จริงของเกม **ต้องหลีกเลี่ยง FX ที่มีหุ่นฝัง** (ใช้ `holy/heal-aoe`, `holy/blessing`, `holy/divine-shield` หรือลบชั้น Actor ออกจากสคริปต์เรนเดอร์ก่อน)

---

## 2. Full Expansion PixelFX Catalog (`22 Effects` — Size, Palette, Budget & Safety)

| ID (`fx.*`) | Source (`pixelfx` Catalog / Custom) | Bundle | Target Size (Trimmed) | Target Frames / Duration | Palette Remap (From `radtech.palette`) | Reduced-Motion Substitute & WCAG 2.3.1 |
|---|---|---|---|---|---|---|
| `fx.ui.quest_ribbon` | Existing `fx-quest-complete` | `core` | `204×92` | `40f / 1.8s` | Navy `#10214E`, Gold `#FFC94A` | Slide-in Toast bar (`0` strobe) |
| `fx.ui.exclaim_alert` | Existing `fx-exclamation` | `core` | `48×64` (Trim) | `24f / 1.0s` (loop slow) | Amber `#FFC94A`, `#141A33` outline | Static `!` bob 2px gentle |
| `fx.ui.level_up` | Existing `fx-level-up` | `core` | `140×120` | `48f / 2.2s` | Gold `#FFF0A6` + Cyan `#88C8FF` | Soft radial glow ring (below UI modals!) |
| `fx.ui.achievement` | `ui/achievement` | `core` | `220×72` | `48f / 2.0s` | Navy `#1B3675`, Gold `#FFC94A` | Static slide-in medal badge |
| `fx.ui.acquire_burst` | Existing `fx-acquisition` | `core` | `96×96` | `28f / 1.2s` | Teal `#6FE3C1`, White `#FFFFFF` | Gentle alpha sparkle |
| `fx.world.porter_warp` | `scifi/teleporter-pad` | `core` | `96×80` | `36f / 1.8s` | Scrub Blue `#5FB5FF`, `#88C8FF` | Fade + concentric ripple ring |
| `fx.clinic.xray_sweep` | Existing `fx-scanner` | `xray` | `112×78` | `48f / 1.6s` | Cyan `#88C8FF`, Amber `#FFC94A` | Smooth linear scan bar (no flash) |
| `fx.clinic.collimator_snap` | Custom crisp Pixel `1px` crosshair | `xray` | `64×64` | `12f / 0.4s` | Gold `#FFC94A` | Instant cross snap |
| `fx.clinic.alara_lost` | Existing `fx-heart-lost` | `xray` | `84×76` | `30f / 1.2s` | Hazard Red `#D93848` | Red border pulse (`1 Hz` max!) |
| `fx.clinic.exposure_beam` | Custom subtle beam tint (`12% alpha`) | `xray` | `96×140` | `16f / 0.55s` | Warm cream `#FFF0A6` (alpha ≤0.25) | **Zero bright white full-screen flash!** |
| `fx.combat.triage_dash` | `status/haste` | `dungeon` | `64×48` | `20f / 0.6s` | Scrub Cyan `#88C8FF` | Single ghost echo |
| `fx.combat.collimator_ray` | `arcane/arcane-beam` | `dungeon` | `192×64` | `24f / 0.9s` | Cyan `#88C8FF` + White core | Solid translucent laser ribbon |
| `fx.combat.scapula_thrust` | `melee/thrust` | `dungeon` | `128×64` | `18f / 0.65s` | Amber `#FFC94A` + Scrub `#5FB5FF` | Clean stab line |
| `fx.combat.lead_dome` | `scifi/force-field` (**Verified Preview!**) | `dungeon` | `144×88` | `36f / 1.8s` loop | Cyan `#88C8FF` + Navy hex | Static translucent hex ring |
| `fx.combat.heal_aoe` | `holy/heal-aoe` (**No baked actor!**) | `dungeon` | `180×96` | `42f / 1.8s` | Teal `#6FE3C1` + Gold `#FFF0A6` | Slow green ring pulse |
| `fx.combat.cryo_cool` | `ice/frost-nova` (Trimmed) | `dungeon` | `192×128` | `42f / 1.8s` | Ice `#E6F4FF` + `#5FB5FF` | Static frost crystal overlay |
| `fx.combat.osmolar_purge` | `nature/healing-bloom` | `dungeon` | `112×96` | `40f / 1.8s` | Teal `#6FE3C1` + Gold `#FFC94A` | Soft petal pop |
| `fx.combat.isocenter_pillar` | `holy/holy-pillar` | `dungeon` | `144×168` | `48f / 2.2s` | Amber `#FFC94A` + White | Gentle column fade |
| `fx.boss.scatter_ring` | `arcane/rune-circle` (hazard remap) | `dungeon` | `136×100` | `36f / 2.0s` loop | Violet/Danger `#D93848` + `#FFC94A` | High-contrast dashed border telegraph |
| `fx.boss.emp_interference` | `scifi/emp-blast` | `dungeon` | `144×108` | `36f / 1.6s` | Magenta/Cyan scanline (`<10% lumΔ`) | Smooth ring expansion (no strobe) |
| `fx.boss.mri_arc` | `lightning/zap-hit` | `dungeon` | `112×84` | `18f / 0.7s` | Cyan `#88C8FF` | Low-contrast arc tick (**cap ≤2 flashes/s**) |
| `fx.loot.chest_drop` | `pickups/chest-open` | `dungeon` | `144×96` | `48f / 2.2s` | Gold `#FFC94A` | Lid open + steady glow |

---

## 3. Object-Pooled `FxManager` & WCAG 2.3.1 Flash Safety Architecture

```ts
export interface FxPlayRequest {
  fxId: string;
  x: number;
  y: number;
  layer: 'world_floor' | 'world_actor_over' | 'hud_above_scene_below_modal';
  scale?: number;
  critical?: boolean; // Never dropped if pool is tight (e.g., boss telegraph)
}
```

### Guardrails & Memory Target
1. **Strict Render Depth Layer (`#bug.ux.01` Fix):** `FxManager` สร้าง Display Layer แยก `hud_above_scene_below_modal` (`depth: 500`) อยู่ **ใต้** `ModalStack` (`depth: 1000+`) เสมอ เพื่อไม่ให้ Level-Up/Chest Burst โผล่มาบังข้อความสรุปคะแนนคลินิก
2. **Pool Limit & Texture Eviction:** จำกัด Active Pooled Sprites พร้อมกันไม่เกิน **`12` ตัวต่อฉาก** (`FIFO drop` สำหรับ Non-critical VFX); ลบ Texture Dungeon Pack ออกจาก Texture Cache ทันทีเมื่อออกจาก Dungeon กลับเข้า `zone.plaza` เพื่อคุม Heap < `35 MB`
3. **WCAG 2.3.1 Photosensitive Governor (`src.tech.wcag-231`):**
   - ตัวตรวจอัตโนมัติใน Build Check + Runtime Wrapper: ห้าม Frame sequence ของ Effect ใดสลับ Luminance >10% (โดยเฉพาะแดง `#D93848`) เกิน **3 คู่ / 1,000 ms**
   - เปิด `Reduced Motion` ได้ใน `Settings`: ลด Camera Shake เหลือ `0`, เปลี่ยน Flash เป็น Gradient Glow 200ms และไม่เล่น Burst Particles รบกวนสายตาผู้เรียน
4. **Pipeline Costs:** เนื่องจากใช้ `pixelfx` Procedural Engine (`--opts` palette JSON) + Python Pillow `TexturePacker`/Extrude: **ต้นทุน API = \$0** (`src.tech.art-prices`), และรองรับ Human Aseprite Polish ใน `art/review/` ตามขั้นตอนใน `radtech-pixel-art-direction`
