# RADTECH PIXEL — Combat & Dungeon PixelFX Architecture Plan (`docs/NEXT_PIXELFX_COMBAT_PLAN.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-29
- **Commit SHA:** `bc4c2b5be431d38476c68f338da40fd0f042be74b7a` (`branch: plan/combat-dungeon`)

> [!IMPORTANT]
> **คำเตือนทางคลินิก (SIM Only):** เกมนี้เป็น simulation เพื่อการเรียนรู้ ไม่ใช่ clinical protocol — เอฟเฟกต์คอมแบตและไอคอนทางรังสีทุกตัวในแผนนี้มีไว้เพื่อการสื่อสารเชิงภาพในเกมจำลองเท่านั้น ห้ามใช้เป็นแนวทางปฏิบัติทางคลินิกจริง

## สรุป (Executive Summary)
- **ตรวจสอบ `pixelfx` & Workbench (`§2.6`):** พบสกิล `pixelfx` (`v0.3.1`, `244` เอฟเฟกต์) ติดตั้งแบบโลคอลใน Antigravity (`~/.gemini/config/skills/pixelfx/SKILL.md`) และ Codex (`~/.codex/skills/pixelfx/SKILL.md`) เท่านั้น — **ยังไม่ได้ติดตั้ง Claude Plugin `pixelfx@pixelfx`** (`~/.claude/plugins/` ไม่พบ); จึงคลอน `patch-gg/pixelfx` ออกนอก Repo ที่ `../pixelfx-workbench` ปักหมุด Commit SHA **`5294518ce7c72e48b6100a744596e0acf57f2826`** โดยอ่านสคริปต์ `.mjs` ทั้ง 13 ไฟล์และยืนยันว่า CLI ทำงานได้แบบ **Zero `npm install`** (ยกเว้น `build-gallery.mjs`)
- **Audit ระบบ FX ปัจจุบัน:** พบ Asset `public/assets/pixelfx-*` `9` ชุด รวม **`2,116,307 bytes`** (`2.02 MiB` / `2.12 MB`), ในจำนวนนี้ **`708,013 bytes`** (`fx-confetti`, `fx-quest-complete`, `fx-acquisition`, `fx-exclamation`) ถูกตั้ง `preload: false` หรือไม่ได้ใช้งานจริงในฉากที่เหมาะสม; ที่วิกฤตกว่าคือ `DungeonScene.ts` **ไม่ได้สร้างอินสแตนซ์ `FxManager` เลย** ทำให้สกิลทั้ง `27` ตัวใน `skills.json` ที่ยิง `fx:play` ผ่าน `HotbarSystem.ts:71` ไปโผล่ที่พิกัด Screen-Space บน `UIScene` แทนตัวผู้เล่น, มีการใช้ Scale ทศนิยม (`0.75`, `0.65`, `0.55`, `0.52`), มีการหมุนภาพพิกเซล (`DungeonScene.ts:466`), และ `FlashGovernor` (`FxSafety.ts`) ยังไม่ถูกผูกเข้ากับ `FxManager`
- **เรนเดอร์และตรวจ Preview ด้วยจานสี Master (`radtech.palette.json`):** สร้าง Preview Pack `16` ไฟล์ (`10 contact.png` + `6 anim.gif`, รวม **`4,103,891 bytes`** ≈ `3.91 MiB` < `10 MB`) ที่ [docs/next/combat/fx-preview/README.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/combat/fx-preview/README.md) โดยตรวจจับจุดเสี่ยงจากภาพจริง (เช่น `scifi/emp-blast` เฟรม `38–45` มีการตัด strobe ต้องลบออกเพื่อผ่าน WCAG 2.3.1 และ `actor: 2` อย่าง `holy/heal` / `status/poisoned` ฝังหุ่น `stockActor` แม้ส่ง `--no-actor`)
- **สรุปสถาปัตยกรรม Combat FX (`§14.1–14.11`):** ออกแบบ Catalog มาตรฐาน **`69` IDs** (`fx.<domain>.<owner>.<name>[.<beat>]`) ครอบคลุมผู้เล่น, **สกิล Active ทั้ง `27` สกิลใน 5 Modality**, มอนสเตอร์/มินิบอส/บอสใหญ่ทั้ง `5` ดันเจี้ยน, Telegraph, Status Loop แบบ `alpha/bbox`, Props/Loot และ UI; กำหนดแนวทาง **Extend `src/ui/FxManager.ts`** ด้วย Baked Sprite Sheets (สำหรับ Burst/Dome/Chest) + Segmented Start/Mid/End Beam & Pooled `Phaser.GameObjects.Graphics` (สำหรับ Telegraph & Ray ในโหมด `Phaser.CANVAS`), Lazy Bundle (`core` vs `dungeon:<id>`), เพดาน Atlas `<= 2048×2048 px`, Pool Cap Desktop `16` / Mobile `8`, `dedupeMs`, และ Global `FlashGovernor <= 3 flashes/s`

## สมมติฐาน (Assumptions)
1. เอ็นจินยังตรึง **`Phaser 3.90.0`** ในโหมด **`Phaser.CANVAS`** (`src/main.ts:13`, `pixelArt: true`, `antialias: false`, `roundPixels: true`, `1280×720` `Scale.FIT`) จึงไม่มี WebGL PostFX Shader (`Bloom`/`Glow`) และต้องพึ่งการ Bake แสง/ขอบลง PNG ล่วงหน้าหรือใช้ `Phaser.GameObjects.Graphics` / Canvas2D `NORMAL` Blend เป็นหลัก (สอดคล้องกับ [NEXT_SKILL_ROUTING.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_SKILL_ROUTING.md) `#5`)
2. งาน Pixel Art และสีทุกชิ้นอ้างอิง Master Palette **51 Tokens** ใน `art/palette/radtech.palette.json` (`#141A33` outline, `#5FB5FF` scrub cyan, `#D9FBFF` ice/highlight, `#FFC94A` / `#FFD447` gold/trefoil, `#EF4D65` alert red, `#4CE08A` ok green) และเคารพความสูงตัวละครฐาน Somchai `32×48` (`DUNGEON_ZOOM = 3`)
3. ขอบเขตเอกสารนี้ครอบคลุมเฉพาะแผนงานและพรีวิว (`docs/NEXT_PIXELFX_COMBAT_PLAN.md` + `docs/next/combat/fx-preview/**`) — ยังไม่แก้ไขไฟล์ Runtime (`src/`, `public/`, `assets.manifest.json`, `THIRD_PARTY_NOTICES.md`) จนกว่าแผนจะได้รับอนุมัติและเริ่ม Batch 1

## การตัดสินใจหลักที่เกี่ยวข้อง
- อ้างอิง [NEXT_SKILL_ROUTING.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_SKILL_ROUTING.md) (`#5`): ล็อก `Combat Art Checklist`, การตรวจพบ 51 tokens ใน `radtech.palette.json` และกฎห้ามใช้ `pixelfx` dummy / `PatchPixel` font
- อ้างอิง [NEXT_COMBAT_DECISIONS.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_COMBAT_DECISIONS.md) (`dec.combat.01..17`), [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md) & [NEXT_DUNGEON_DESIGN.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DUNGEON_DESIGN.md) (`dec.01`, `dec.08`, `dec.11`, `dec.16`, `dec.21`)

## คำถามที่ค้าง (Open Questions)
1. **การแพ็ก Atlas ต่อดันเจี้ยน:** ควรรวม Combat FX ของ Batch 1 เป็น 1 Atlas ร่วม (`fx-combat-core.png` + `fx-dungeon-crypt.png` <= `1024×1024` / `2048×2048`) หรือแยก 1 ไฟล์ PNG+JSON ต่อ 1 `fx.id` เพื่อลด Latency การโหลดเฉพาะสกิลที่ผู้เล่นใส่ใน Hotbar 6 ช่อง? (แนะนำ: **แยก Pack ตาม Lazy Group** `core`, `dungeon:common`, `dungeon:<id>` โดย Pack ของแต่ละ Group เป็น Multi-Atlas `<= 2048×2048`)
2. **ชะตากรรม Asset ค้างใน `assets.manifest.json`:** `fx-confetti` (`335.6 KB` / `1800×1680`) และ `fx-exclamation` (`47.0 KB`) ที่ปัจจุบัน `preload: false` และไม่ได้เรียกใช้ ควรถูกย้าย/ต่อสายใน Batch 1 (Confetti เฉพาะตอน Grade `S` Clear และ Exclamation บน NPC Quest / Enemy Aggro) หรือลบออกจาก `public/assets/`?
3. **การปรับแต่ง Mobile Pool & FPS:** Desktop Pool Cap = `16` sprites + `8` telegraphs, Mobile (`<=900px` / touch) Pool Cap = `8` sprites + `4` telegraphs และลด FPS Sheet เป็น `15–20 fps` — ต้องส่งให้ JEV / Phase 1 Playtest ยืนยันกับ Real Device FPS Target (`>=55 FPS`) อีกครั้ง

---

## 1. การตรวจสอบ `pixelfx` Across Roots & Workbench Setup (`§14.1`)

### 1.1 สถานะการติดตั้ง `pixelfx` บนเครื่องพัฒนาปัจจุบัน
| ช่องทาง / Path ที่ตรวจสอบ | สถานะที่พบจริง | เวอร์ชัน / Hash / หมายเหตุ |
|---|---|---|
| Repo `.claude/skills/` | **NOT FOUND** | ไม่มีโฟลเดอร์ `.claude/skills/` ใน Repository เกม |
| `C:\Users\phumshop\.claude\skills\pixelfx` | **NOT FOUND** | มีเพียง `browser-skill`, `cua-driver`, `img2threejs` |
| `C:\Users\phumshop\.claude\plugins\` (`pixelfx@pixelfx`) | **NOT INSTALLED** | โฟลเดอร์ `plugins` ใน `~/.claude/` ไม่มีอยู่จริง — Claude Code Plugin `pixelfx@pixelfx` **ยังไม่ได้ติดตั้ง** |
| `C:\Users\phumshop\.gemini\config\skills\pixelfx\SKILL.md` | **FOUND** (Antigravity Global Skill) | `package.json` `version: 0.3.1`, `.git`: `False`, `SKILL.md` SHA-256: `B8210917CF4218FBC7D64A07EC4EED4B7888981DF3A0224A4681F3547E0F09C5` (มี `skills/pixelfx/SKILL.md` ภายในด้วย) |
| `C:\Users\phumshop\.codex\skills\pixelfx\SKILL.md` | **FOUND** (Codex Global Skill) | `.git`: `False`, `SKILL.md` เหมือนกับ `.gemini` ทุกไบต์ (`Compare-Object` ว่าง, SHA-256 เดียวกัน) |
| `../pixelfx-workbench` (`c:\Users\phumshop\Desktop\pixelfx-workbench`) | **CLONED & PINNED** | Cloned จาก `https://github.com/patch-gg/pixelfx` นอก Repo เกม; Commit SHA **`5294518ce7c72e48b6100a744596e0acf57f2826`** (`Link pixelfx's page on Patch (#13)`), `244` effects |

> [!NOTE]
> **คำสั่งติดตั้ง Claude Code Plugin `pixelfx@pixelfx` (กรณีต้องการเปิดใช้งานบน Claude Code CLI ด้วย):**
> ```text
> /plugin marketplace add patch-gg/pixelfx
> /plugin install pixelfx@pixelfx
> ```

### 1.2 การตรวจสอบ Zero-Dependency Tools ก่อนรัน (`../pixelfx-workbench`)
ก่อนรันคำสั่งใด ๆ ได้อ่าน `LICENSE`, `NOTICE.md`, `gallery/fonts/NOTICE.md`, `docs/AUTHORING.md` และ `.mjs` ทุกไฟล์ใน `tools/` (`11` ไฟล์) + `tools/lib/` (`2` ไฟล์):
- **ไม่ต้องรัน `npm install`:** `list.mjs`, `render.mjs`, `act.mjs`, `check.mjs`, `compare.mjs`, `montage.mjs`, `new.mjs`, `serve.mjs`, `sheets.mjs`, `lib/fxlib.mjs`, `lib/png.mjs` ใช้เฉพาะ Node built-ins (`node:fs`, `node:path`, `node:zlib`, `node:child_process`, `node:http`); มีเพียง `build-gallery.mjs` ที่ import `esbuild` สำหรับทำ Web Gallery
- **ตัวเลือก Preview Video (`ffmpeg`):** ตรวจพบ `ffmpeg.exe` ในเครื่อง ทำให้ `tools/render.mjs --gif` สร้างไฟล์ `.gif` จริงด้วย `palettegen/paletteuse` (ไม่มี dithering artifact) ได้ครบสมบูรณ์
- **ข้อห้ามเด็ดขาด (Strict Fence):** ห้ามนำ `tools/sheets.mjs` (full 244-sheet export), `gallery/fonts/PatchPixel-Regular.woff2`, หรือตัวละคร `stockActor` (`src/core/actor.js` `HERO`/`HERO2`) เข้ามาใน Repo เกมโดยเด็ดขาด

---

## 2. Draft Legal Block สำหรับ `THIRD_PARTY_NOTICES.md` (`§14.2`)

เมื่อเริ่มสร้าง Asset จริงใน Batch 1–3 ให้ปรับปรุง `THIRD_PARTY_NOTICES.md` ตามบล็อกร่างด้านล่างนี้ (แทนที่ย่อหน้า PixelFX เดิมที่อ้างถึงเพียง 2 เอฟเฟกต์):

```markdown
## PixelFX (patch-gg/pixelfx)

This project includes pre-rendered sprite sheets and frame timing metadata derived from selected procedural effects in [PixelFX by patch-gg](https://github.com/patch-gg/pixelfx) (pinned commit `5294518ce7c72e48b6100a744596e0acf57f2826`, v0.3.1), recolored to the RADTECH PIXEL master palette (`art/palette/radtech.palette.json`) and packed without PixelFX stock mannequin sprites (`src/core/actor.js`).

- **PixelFX License:** MIT License — Copyright (c) 2026 Patch, Copyright (c) 2026 Hugo Duprez (see `public/assets/pixelfx-LICENSE.txt` and `public/assets/pixelfx-NOTICE.md`).
- **Sprite Fusion VFX Adaptation:** Several core simulation helpers and adapted effects in PixelFX originate from [Sprite Fusion's open-source pixel art VFX](https://www.spritefusion.com/pixel-art-vfx) — Copyright (c) 2026 Hugo Duprez (MIT License).
- **Hollow Crown Acting Timing Adaptation:** Combat wind-up, contact freeze (hit-stop), and recovery timing cues referenced from `src/core/act.js` adapt [Hollow Crown](https://github.com/rehan-remade/hollow-crown) — Copyright (c) 2026 rehan-remade (MIT License).
- **FONT EXCLUSION WARNING (`gallery/fonts/NOTICE.md`):** The `PatchPixel-Regular.woff2` typeface in upstream PixelFX `gallery/fonts/` is proprietary (`© 2026 Patch. All rights reserved.`) and is **NOT covered by the MIT License**. No font files from PixelFX are included or redistributed in this repository; RADTECH PIXEL uses only self-hosted SIL Open Font License 1.1 fonts (`Noto Sans Thai` and `Silkscreen`) under `public/assets/fonts/`.
```

---

## 3. Audit ระบบ FX ปัจจุบันใน Repo (`§14.3`)

### 3.1 สภาพ Asset `public/assets/pixelfx-*` & `src/data/assets.manifest.json`
| Manifest Key | ไฟล์ PNG / JSON | ขนาด PNG (bytes) | Frame Size / Count / Texture Size | สถานะ Preload & การใช้งานจริงวันนี้ | ข้อบกพร่อง & แนวทางแก้ไข |
|---|---|---:|---|---|---|
| `fx-fountain` | `pixelfx-fountain.png` | `439,583` (`429.3 KiB`) | `120×104` / `60f` (`960×832`) | Preload ทุก Boot; เล่นเฉพาะ `HospitalWorldProps.ts:58` (`setScale(0.52)`) | **Fractional scale `0.52`!** ควร re-bake เป็น `64×56` หรือใช้ `1×` pixel-aligned และ trim ขอบใส |
| `fx-level-up` | `pixelfx-level-up.png` | `726,664` (`709.6 KiB`) | `176×138` / `97f` (`1584×1518`) | Preload ทุก Boot; เรียกใน `UIScene.ts:573` + ชี้ผิดใน `skills.json` 4 สกิล | **ใหญ่เกินไป (`710 KiB`, `1584×1518`)** และยึดพื้นที่ boot; ควรย้าย `preload: false` + 20fps + แยก `fx.ui.combat.level_up` |
| `fx-gold-sparkle` | `pixelfx-gold-sparkle.png` | `91,390` (`89.2 KiB`) | `112×108` / `42f` (`784×648`) | Preload ทุก Boot; ใช้ใน `XRayHudView.ts:284` (`setDisplaySize(196,114)`) + `skills.json` 5 สกิล | **Non-uniform stretch (`196×114` จาก `112×108`)!** แก้ให้เป็น `scale: 1` หรือ `2` |
| `fx-heart-lost` | `pixelfx-heart-lost.png` | `73,282` (`71.6 KiB`) | `96×88` / `46f` (`672×616`) | Preload ทุก Boot; ใช้ใน `XRayRoomScene.ts:184` (`scale: 0.55`) | **Fractional scale `0.55`!** ย้ายเข้า `xray` / `core` แบบ integer `1×` |
| `fx-scanner` | `pixelfx-scanner.png` | `77,375` (`75.6 KiB`) | `112×78` / `96f` (`1008×858`) | Preload ทุก Boot; ใช้ใน `ChestXrayPreview.ts:151` (`84 fps`, stretched) + `skills.json` 8 สกิล! | **`frameRate: 84` + `setDisplaySize(viewW, viewH)` บิดสัดส่วน**, และถูกใช้แทนสกิลต่อสู้ถึง 8 ท่า |
| `fx-confetti` | `pixelfx-confetti.png` | `343,634` (`335.6 KiB`) | `200×140` / `103f` (`1800×1680`) | `preload: false`; **ไม่ถูกเรียกใช้ที่ไหนเลย (`0` call sites)** | ต่อสายเป็น `fx.ui.combat.confetti` เฉพาะ Dungeon Clear Grade `S` (lazy-load) และลดเฟรมเหลือ ~50f |
| `fx-quest-complete` | `pixelfx-quest-complete.png` | `230,973` (`225.6 KiB`) | `204×92` / `79f` (`1224×1288`) | `preload: false`; ใช้ผิดที่ใน `skills.json` 6 สกิล (เป็นรูปริบบิ้น `QUEST COMPLETE`!) | ห้ามใช้กับสกิลต่อสู้! สงวนไว้เฉพาะ Quest/Dungeon Clear Ribbon |
| `fx-acquisition` | `pixelfx-xray-acquisition.png` | `85,246` (`83.2 KiB`) | `112×108` / `42f` (`784×648`) | `preload: false`; ใช้ผิดที่ใน `skills.json` 4 สกิล (`collect-burst` cyan) | สงวนไว้สำหรับ Loot/Codex/X-Ray Acquisition และแยก Combat FX จริง |
| `fx-exclamation` | `pixelfx-exclamation.png` | `48,160` (`47.0 KiB`) | `84×104` / `43f` (`672×624`) | `preload: false`; **ไม่ถูกเรียกใช้ที่ไหนเลย** | ต่อสายสำหรับ Enemy Aggro / Clinical Alert Overhead (`integer scale`) |

**สรุปรวม Baseline ปัจจุบัน:** 9 ไฟล์ = **`2,116,307 bytes`** (`2,066.7 KiB` PNG); Preloaded at boot = **`1,408,294 bytes`** (`1,375.3 KiB`); Deferred/Unused = **`708,013 bytes`** (`691.4 KiB`).

### 3.2 ช่องโหว่ระดับโค้ดใน `FxManager.ts`, `FxSafety.ts`, `DungeonScene.ts` และ `HotbarSystem.ts`
1. **วิกฤต Coordinate-Space Bug (`DungeonScene.ts` ↔ `HotbarSystem.ts:71` ↔ `UIScene.ts:98`):**
   - `DungeonScene.ts` **ไม่มี `FxManager` ของตัวเอง** (`UIScene` และ `XRayRoomScene` เท่านั้นที่มี)
   - เมื่อผู้เล่นกด Hotbar ในดันเจี้ยน `DungeonScene.ts:396` ส่ง `{ x: this.player.x, y: this.player.y }` (เช่น `72, 152` ในโลก `zoom = 3`) ไปที่ `HotbarSystem.ts:71` ซึ่ง `emit('fx:play', ...)`
   - `UIScene.ts:98-100` (`zoom = 1`, `1280×720`) ดักฟัง `fx:play` แล้วเรียก `this.fxManager?.playBurst(...)` ทำให้ FX ถูกวาดผิดพิกัดไปอยู่มุมซ้ายบนของจอ UI (`72, 152`) แทนที่จะอยู่บนตัวผู้เล่นในห้องดันเจี้ยน! และเมื่อกดจาก `HospitalWorldScene` (`UIScene.ts:108`) ก็ฮาร์ดโค้ด `{ x: 640, y: 360 }` ตายตัว
2. **All 27 Active Skills Collapse into 5 Non-Combat UI Sprites (`src/data/skills.json`):**
   - สกิล `active_dungeon` ทั้ง **27 สกิล** (`treeTab` จริง: `common` 3, `xray` 5, `ct` 7, `mri` 6, `rt` [รวม NucMed] 6 = 27) ผูก `fxId` วนอยู่แค่ 5 คีย์ UI (`fx-scanner` ×8, `fx-quest-complete` ×6, `fx-gold-sparkle` ×5, `fx-acquisition` ×4, `fx-level-up` ×4) — กดสกิลโจมตีแล้วขึ้นป้าย `QUEST COMPLETE` หรือวงแหวนเก็บของแทนที่จะเป็นลำแสง/เกราะ/คลื่น!
   - ซ้ำร้าย `DungeonScene.ts:398-406` ใช้ `.includes('calm'|'heart'|'shield'|'alara')` เหมารวมสกิลที่เหลือทั้งหมดให้ยิง `firePlayerCollimatorRay(true)` เหมือนกันหมด
3. **Violations of Pixel Art Rules in `DungeonScene.ts`:**
   - `DungeonScene.ts:465-466`: `animateRayBolt()` ใช้ `setDisplaySize(28, 9).setRotation(Math.atan2(...))` — หมุน sprite พิกเซลตามมุมอิสระ + ยืดไม่เป็นจำนวนเต็ม
   - `DungeonScene.ts:297-298`: `leadDomeSprite` ใช้เฟรมนิ่งภาพเดียว `'fx-lead-dome'` + `.setDisplaySize(38, 38)` ยืดทศนิยม
   - `DungeonScene.ts:632-635`: Hazard Telegraph วาดใหม่ทุกเฟรมด้วย `Graphics.clear()` ตรง ๆ โดยไม่ผ่าน `FlashGovernor` หรือ Reduced Motion Guard
4. **`FxManager.ts` Gaps (`src/ui/FxManager.ts:1-131`):**
   - ค่าเริ่มต้น `scale = opts.scale ?? 0.75` (`FxManager.ts:102`) ทำให้ภาพแตกเบลอไม่เป็น integer px
   - ไม่มี `FlashGovernor` (`src/systems/FxSafety.ts`) คอยคุมเพดาน `<= 3 flashes/s` (ปัจจุบัน `FlashGovernor` ใช้แค่ใน `XRayRoomScene.ts:30,172` เท่านั้น!)
   - ไม่มี `dedupeMs`, ไม่มี `FxHandle` สำหรับสั่ง `stop()` loop FX, ไม่มี `priority` eviction ที่ถูกต้อง (ใช้เพียง `MAX_ACTIVE_FX = 12` + `critical` boolean), และ `playBurst()` คืน `false` แล้วเล่นช้าตอน lazy-load เสร็จในจังหวะที่ตัวละครเดินหนีไปแล้ว!

---

## 4. Strict Visual Rules & Preview Pack Evidence (`§14.4`)

### 4.1 กฎเหล็กด้านภาพสำหรับ Combat FX (`radtech-pixel-art-direction` Aligned)
1. **Integer Pixel Scaling Only:**
   - ใน World/Dungeon (`zoom = 3`) ใช้ `scale = 1` (หรือ `2` เฉพาะ effect ขนาดเล็ก `<=32 px` ที่ตั้งใจ) และใน `UIScene` (`zoom = 1`) ใช้ `scale = 1` หรือ `2` เท่านั้น **ห้ามใช้ทศนิยม (`0.52`, `0.65`, `0.75`) หรือ `setDisplaySize(w, h)` ที่ไม่ลงตัวกับขนาดจริงของเฟรมเด็ดขาด**
   - `Phaser.Game` คง `pixelArt: true`, `antialias: false`, `roundPixels: true`, `type: Phaser.CANVAS` (`src/main.ts:13-25`) และทุก `x, y` ของ FX ต้องปัด `Math.round()` ก่อนวาด
2. **No Arbitrary Pixel Rotation & Segmented Start/Mid/End Beam Spec:**
   - **ห้ามเรียก `.setRotation(rad)` บน Baked PixelFX Sprite Sheet** (ทำให้ขอบบันไดพิกเซลบิดเป็นขั้นฟันปลาในโหมด Canvas)
   - **Segmented Start / Mid / End Beam Spec (สำหรับ `collimator_ray`, `mlc_beamlet`, `gamma_511_beam`):**
     - **Option A (Cardinal/8-Way Sprite Beam):** แบ่งเป็น 3 ชิ้นใน Atlas (`beam_start` `20×20`, `beam_mid` tileable `16×20` ทำซ้ำตามความยาว L ทีละ `16 px` แล้ว crop ปลาย, `beam_end` `24×24` impact flare) สำหรับแนว `0° / 90° / 180° / 270°` (และเวอร์ชันวาดตรงมุม `45°` แยกเฟรม)
     - **Option B (Auto-Targeted Arbitrary-Angle Ray — สำหรับผู้เล่น/Fellows ยิงเป้าหมายที่เดินอิสระ):** วาดเส้นลำแสงกลางด้วย **Pooled `Phaser.GameObjects.Graphics` Stair-Stepped / Pixel-Snapped Multi-Layer Beam** (`#141A33` 1px outer casing -> `#2566D4` / `#5FB5FF` core -> `#D9FBFF` / `#FFFFFF` inner core) คู่กับ **PixelFX Sprite Sheet `beam_muzzle` (ที่มือผู้ยิง) และ `beam_impact` (ที่ตัวมอนสเตอร์) ที่ไม่หมุนแกน** — ได้ทั้งพิกเซลคม `0°..360°` และคงความอลังการของ PixelFX ปลาย-ต้นทาง!
3. **No Blur / PostFX Shaders & `NORMAL` Blend Mode Default:**
   - ห้ามใช้ CSS blur, canvas shadowBlur, หรือ WebGL glow; รัศมีเรืองแสงต้องมาจาก PixelFX light-channel ที่ bake ด้วย Alpha-dither / stepped ramp ลง PNG แล้วเท่านั้น
   - ใช้ **`Phaser.BlendModes.NORMAL`** เป็นค่าเริ่มต้น 100% เพื่อรักษาขอบ `#141A33` และป้องกันแสงสีขาวกลืนพื้นห้องสว่าง (อนุญาต `ADD` เฉพาะ core pip ขนาดเล็กบนฉากมืดที่ผ่านการทดสอบคอนทราสต์ใน Gate 3 แล้ว)
4. **Alpha / Bbox Status Overlays Instead of `pixelfx` Dummy (`o.actor`):**
   - จากการตรวจซอร์สโค้ด `../pixelfx-workbench/src/core/fx.js:42` และ `src/fx/holy/heal.js:136` พบว่าเอฟเฟกต์ `actor: 2` แบ่งเป็น 2 กลุ่ม:
     - **กลุ่มปลอดภัย (`--no-actor` สะอาด `0` dummy px):** วาดเฉพาะรอบตัว/เหนือหัวโดยไม่อ่าน `o.actor.pixels` เช่น `status/stunned` (ดาว+นกหมุนเหนือหัว), `scifi/force-field`, `impacts/shield-block`, `ice/frost-nova`, `status/haste` (หลังเช็ก `o.actor.mask` ที่ให้ขอบ silhouette)
     - **กลุ่มต้องห้ามส่ง Bake ตรง (`actor: 2` + `recolor(p, o.actor, ...)`):** `holy/heal`, `status/poisoned`, `status/frozen`, `status/burning`, `lightning/electrified`, `impacts/hit-flash`, `spawn/disintegrate` — เอฟเฟกต์เหล่านี้วาดทับและ recolor หุ่นเกราะเทา `HERO2` (`24×38`) ลงในภาพแม้ส่ง `--no-actor`!
   - **กติกาบังคับ:** Status Loop ทุกตัวบน Player (`32×48`), Normal Mob (`32×32`), Mini-Boss (`48×48`), Main Boss (`64×64`) ต้องใช้ **(a) Status Ribbon/Icon Loop เหนือหัว (`status/stunned`) หรือ Ring รอบ Bounding Box ที่ไม่มี dummy**, ร่วมกับ **(b) Alpha/Tint Pulse / Orbiting Pixel Sparkle Overlay บน Phaser Sprite จริงของตัวละครนั้น** แทนการ bake หุ่นของ `pixelfx`
5. **Master Palette Lock & Strobe Fix:**
   - ใช้เฉพาะ 51 สีจาก `art/palette/radtech.palette.json` (`#141A33`, `#243056`, `#10214E`, `#1B3675`, `#88C8FF`, `#5FB5FF`, `#2566D4`, `#1A4096`, `#D9FBFF`, `#52CFFF`, `#2587D1`, `#FFC94A`, `#FFF0A6`, `#E88E1F`, `#FFD447`, `#EF4D65`, `#F48D96`, `#4CE08A`, `#84D96A`, `#4AA04F`, `#317D47`, `#276B3E`, `#FFFFFF`)
   - **ข้อค้นพบจาก Preview (`scifi/emp-blast`):** พบเฟรม `38–45` มีการเปิด-ปิดโดมแบบ strobe (`emp-blast.js:35` `off()`) -> ก่อน bake เข้า `public/assets/` ต้องล็อกค่า `off()` ให้เป็น smooth fade-out เพื่อให้การเปลี่ยนแปลงความสว่างไม่เกิน **WCAG 2.3.1 (`<= 3 flashes/s`)**

### 4.2 สรุป Preview Pack (`docs/next/combat/fx-preview/`)
- สร้าง Preview ทั้งหมด **`16` ไฟล์สื่อ (`10 contact.png` + `6 anim.gif`) + `1 README.md` = `17` ไฟล์**, ขนาดรวม **`4,103,891 bytes`** (`3.91 MiB` / `4.10 MB`, ต่ำกว่า `10 MB`)
- ตรวจสอบแล้วผ่าน `read_file` ครบทั้ง `16` ไฟล์ + ตรวจ `check.mjs` (`31` effects: `31 pass`, `0 fail`, `2` slow warnings คือ `arcane/arcane-beam` `5.1 ms/f` และ `arcane/rune-circle` `5.9 ms/f`) + `act.mjs` (`5` strips)
- รายละเอียด `effectId`, Palette Ramp, Commit SHA (`5294518ce7c72e48b6100a744596e0acf57f2826`) และคำสั่ง PowerShell บันทึกครบใน [docs/next/combat/fx-preview/README.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/combat/fx-preview/README.md)

---

## 5. การประเมินวิธี Render & คำตัดสินสถาปัตยกรรม (`§14.5`)

| เกณฑ์ประเมิน | (1) PixelFX Baked Sprite Sheet (`PNG + Aseprite JSON`) | (2) PixelFX Live JS Runtime (`createFx` + `composite`) | (3) Pooled `Phaser.Graphics` / Segmented Sprite | (4) Phaser Particle Emitter / Tweens |
|---|---|---|---|---|
| **ความเข้ากันกับ `Phaser.CANVAS`** (`src/main.ts:13`) | **ดีเยี่ยม** — Canvas2D `drawImage()` วาดตรงระดับพิกเซล เร็ว `<0.1 ms`/sprite | **ช้าบน CPU** — `check.mjs` วัด `arcane-beam` **`5.1 ms/f`** และ `rune-circle` **`5.9 ms/f`** (2-3 ตัวพร้อมกันเกินงบ `16.6 ms` ของ 60 FPS บนมือถือ + ต้องอัปโหลด `putImageData` ทุกเฟรม) | **ดีเยี่ยม** — วาดวงกลม/กรวย/เลเซอร์ Snapped Integer ใน `<0.2 ms` และยืดตามระยะ/รัศมีจริงได้ทันที | **ดีเยี่ยม** — ใช้ทำเลขดาเมจลอย, knockback, tint flash, ฝุ่น 1–4 px โดยใช้ texture แทบเป็น 0 |
| **การปรับ Palette & Crisp Edges** | ทำตอน build time ผ่าน `--opts '{"palette":[...]}'` + trim/extrude | ปรับสี runtime ได้ แต่เปลือง CPU และไม่สามารถคุม flash rate ล่วงหน้าแบบ static check | คุมสีตรงจาก `radtech.palette.json` `0x141A33`, `0xEF4D65`, `0x5FB5FF` ได้ 100% | อิงสีจาก Sprite/Text ปกติ |
| **Arbitrary Angles & Dynamic Radius** | แย่ถ้าหมุนทั้งสไปรต์ (ห้าม `.setRotation`) | หมุนได้ใน JS แต่แพงมาก | **ดีที่สุด** — วาดกรวย 90° Scatter, รัศมี AoE จริง และลำแสงจาก `(sx,sy)->(ex,ey)` ได้แม่นยำตาม Hitbox จริง 100% | เหมาะกับการเคลื่อนที่ของ particle จิ๋ว |
| **หน่วยความจำ Atlas / VRAM** | ใช้ Atlas VRAM ตามขนาดตารางเฟรม (จึงต้องคุม `20 fps` + Trim ขอบใส + Lazy Load) | ไม่กิน Atlas PNG แต่กิน TypedArray Buffer + GC Pressure | แทบไม่กิน VRAM (`0` Atlas bytes) | แทบไม่กิน VRAM |

> [!IMPORTANT]
> **Verdict (Live-Runtime vs Baked Sheet Decision):**
> 1. **ปฏิเสธ PixelFX Live JS Runtime ในการเล่นจริง (Production):** ไม่อนุญาตให้ import `pixelfx/src/core` เพื่อคำนวณพิกเซลสด 60 Hz บนเบราว์เซอร์ (โดยเฉพาะมือถือ) เนื่องจากต้นทุน CPU `5.1–5.9 ms/effect/frame` ในโหมด `Phaser.CANVAS`
> 2. **Hybrid 3-Layer Production Stack:**
>    - **Baked PixelFX Sprite Sheets (`PNG + JSON @ 15–20 fps, trimmed, integer scale`):** ใช้กับ Muzzle/Impact Flashes, Skill Bursts, Shield Domes, Loot Chests, Portal/Poof, Overhead Status Icons
>    - **Pooled `Phaser.GameObjects.Graphics` + Segmented Beam:** ใช้กับ Dynamic-Radius Telegraphs (90° Scatter Cone, AoE Rings), Arbitrary-Angle Collimator/MLC/Gamma Beams (จับคู่กับ PixelFX Muzzle & Impact Sprite ที่ไม่หมุน), และ Ground Laser Grids
>    - **Tweens & Light Tint/Bbox Overlays:** ใช้กับ Hit-Flash (`1–2` frames), Knockback/Hit-Stop, Status Bbox Rim/Tint (`Chilled`, `SAR Burn`, `Contaminated`) และ Floating Damage/Shield Tags

---

## 6. Combat FX Master Catalog (`§14.6` — `fx.<domain>.<owner>.<name>[.<beat>]`)

เกณฑ์ตัวย่อในตาราง:
- **Method:** `PFX-Sheet` (PixelFX Baked Atlas), `GFX-Pool` (Pooled Phaser Graphics), `Seg-Beam` (GFX Core + PFX Muzzle/Impact), `Tween-Bbox` (Sprite Tint/Alpha/Tween Overlay)
- **Depth Layer:** `ground_decal` (`10`) · `telegraph` (`20`) · `character` (`Y`-sorted `30..850`) · `fx_low` (`860`) · `fx_high` (`920`) · `floating_txt` (`950`) · `ui_hud` (`48` on `UIScene`, strictly `< 80` modals)
- **Flash Class (WCAG 2.3.1):** `none` (0 flash), `soft` (`<=10%` delta / soft fade), `guarded` (ผ่าน `FlashGovernor <= 3/1000ms` ทั่วทั้งฉาก)
- **Preload Group:** `core` (โหลด boot), `xray` (เข้าห้อง X-Ray), `dungeon:common` (เข้าดันเจี้ยนใดก็ได้), `dungeon:scatter_crypt` / `helix_vortex` / `tesla_quench` / `bunker_isocenter` / `isotope_vault` (Lazy-load เมื่อเข้าดันเจี้ยนนั้นและ Evict เมื่อออก)

### 6.1 Player Combat Base, Fellows & Universal Hits
| `fx.id` | trigger event | method + reason | pixelfx candidate id | px size | frames | fps / dur | loop | pivot | depth layer | blend | palette ramp | sfx | reducedMotion alt | flash class | priority | max conc | preload group | batch |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `fx.combat.player.collimator_ray.muzzle` | `combat:player:shoot` | `PFX-Sheet` (ไม่ต้องหมุน ปลายกระบอก) | `impacts/hit-spark` (trimmed) | `48×48` | `10` | `20fps / 0.5s` | `false` | `(0.5, 0.5)` | `fx_high` | `NORMAL` | `#141A33, #2566D4, #5FB5FF, #D9FBFF, #FFF` | `xray_expose` | ลด alpha 0.55 จุดเดียว | `soft` | `high` | `4` | `dungeon:common` | `Batch 1` |
| `fx.combat.player.collimator_ray.beam` | `combat:player:shoot` | `Seg-Beam` (ยิงตรงจุดหมาย 0–360° คม 1px) | `arcane/arcane-beam` (palette ref) | `var×6` | `proc` | `150 ms` | `false` | `(0.0, 0.5)` | `fx_high` | `NORMAL` | `#141A33, #2566D4, #5FB5FF, #D9FBFF` | `xray_expose` | เส้นทึบ alpha 0.55 ไม่มี pulse | `none` | `high` | `4` | `dungeon:common` | `Batch 1` |
| `fx.combat.player.collimator_ray.impact` | `combat:player:hit` | `PFX-Sheet` (กระทบเป้าคม 1x) | `impacts/hit-spark` | `64×48` | `10` | `20fps / 0.5s` | `false` | `(0.5, 0.5)` | `fx_high` | `NORMAL` | `#141A33, #2566D4, #5FB5FF, #D9FBFF, #FFF` | `step_ok` | วงสั้น alpha 0.5 ไม่มีสะเก็ด | `guarded` | `high` | `6` | `dungeon:common` | `Batch 1` |
| `fx.combat.player.hit_crit` | `combat:player:crit` | `PFX-Sheet` (คริติคอล/จุดอ่อน) | `impacts/crit-hit` | `96×72` | `18` | `20fps / 0.9s` | `false` | `(0.5, 0.6)` | `fx_high` | `NORMAL` | `#141A33, #E88E1F, #FFC94A, #FFF0A6, #FFF` | `level_up` | ไม่มี white starburst | `guarded` | `high` | `3` | `dungeon:common` | `Batch 1` |
| `fx.combat.player.lead_dome` | `combat:player:shield_up` | `PFX-Sheet` (`--no-actor` hex dome) | `scifi/force-field` (idle loop, no strobe) | `84×64` | `36` | `15fps / 2.4s` | `true` | `(0.5, 0.85)` | `fx_low` | `NORMAL` | `#141A33, #10214E, #2566D4, #5FB5FF, #88C8FF, #D9FBFF` | `step_ok` | วงแหวน hex นิ่ง alpha 0.35 | `none` | `high` | `2` | `dungeon:common` | `Batch 1` |
| `fx.combat.player.shield_block` | `combat:player:shield_absorb` | `PFX-Sheet` (`--no-actor` half-dome) | `impacts/shield-block` | `72×64` | `22` | `20fps / 1.1s` | `false` | `(0.35, 0.85)` | `fx_high` | `NORMAL` | `#141A33, #2566D4, #5FB5FF, #88C8FF, #FFC94A` | `step_ok` | แฟลชขอบฟ้า 0.25 alpha | `soft` | `normal` | `3` | `dungeon:common` | `Batch 1` |
| `fx.combat.player.hit_taken` | `combat:player:damaged` | `Tween-Bbox` (เลี่ยง `o.actor` dummy) | `null` (inspired by `impacts/hit-flash`) | `32×48` | `proc` | `240 ms` | `false` | `(0.5, 1.0)` | `character` | `NORMAL` | `#EF4D65, #F48D96` | `error` | Tint `#EF4D65` 150ms ไม่มี strobe | `guarded` | `critical` | `1` | `core` | `Batch 1` |
| `fx.combat.fellow.keng_ray` | `combat:fellow:attack` | `Seg-Beam` (ลำแสงสีเขียวมิ้นต์ต่างจากผู้เล่น) | `null` (`#4CE08A` + `#D9FBFF`) | `var×4` | `proc` | `140 ms` | `false` | `(0.0, 0.5)` | `fx_low` | `NORMAL` | `#141A33, #317D47, #4CE08A, #D9FBFF` | `step_ok` | เส้นประจางลงใน 100ms | `none` | `low` | `2` | `dungeon:common` | `Batch 1` |
| `fx.combat.fellow.mali_heal` | `combat:fellow:heal` | `PFX-Sheet` (พื้นวงฮีลอัตโนมัติ) | `holy/heal-aoe` (trimmed 60%) | `112×64` | `32` | `16fps / 2.0s` | `false` | `(0.5, 0.78)` | `fx_low` | `NORMAL` | `#141A33, #276B3E, #4AA04F, #4CE08A, #D9FBFF` | `step_ok` | วงสีเขียวจาง + `+` ลอยช้า | `soft` | `normal` | `2` | `dungeon:common` | `Batch 1` |

### 6.2 Modality Active Skills (`27` Active Skills in `src/data/skills.json`)
ตารางนี้ผูกสกิล `active_dungeon` ทั้ง **27 ตัว** ใน `skills.json` เข้าสู่ `fx.skill.*` แบบ Semantic (แทนการยืม `fx-quest-complete` / `fx-scanner` เดิม):

| `fx.id` (และ `skills.json` IDs ที่ผูก) | trigger event | method + reason | pixelfx candidate id | px size | frames | fps / dur | loop | pivot | depth layer | blend | palette ramp | sfx | reducedMotion alt | flash class | priority | max conc | preload group | batch |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `fx.skill.common.calming_wave` (`pc-calm-breath`) | `hotbar:triggerSlot` | `PFX-Sheet` (คลื่นสีเขียวฟื้น Stamina) | `holy/heal-aoe` | `128×72` | `36` | `18fps / 2.0s` | `false` | `(0.5, 0.78)` | `fx_low` | `NORMAL` | `#141A33, #276B3E, #4CE08A, #84D96A, #FFF` | `step_ok` | วงฮีลจาง alpha 0.5 | `soft` | `high` | `2` | `dungeon:common` | `Batch 1` |
| `fx.skill.common.triage_dash` (`common-swift-scrubs`) | `hotbar:triggerSlot` | `PFX-Sheet` (`--no-actor` speed lines) | `status/haste` (rim/lines only) | `64×48` | `18` | `24fps / 0.75s` | `false` | `(0.65, 0.9)` | `fx_low` | `NORMAL` | `#141A33, #2566D4, #5FB5FF, #88C8FF, #D9FBFF` | `step_ok` | Echo เงาฟ้า 1 ตัว | `none` | `high` | `2` | `dungeon:common` | `Batch 1` |
| `fx.skill.common.alara_ethos` (`com-alara-ethos`) | `hotbar:triggerSlot` | `PFX-Sheet` (ปัดเป่าหมอกรังสี + Shield) | `nature/healing-bloom` (gold-green) | `96×88` | `34` | `18fps / 1.9s` | `false` | `(0.5, 0.9)` | `fx_high` | `NORMAL` | `#141A33, #317D47, #4CE08A, #FFC94A, #FFF0A6` | `level_up` | วงแหวนทอง-เขียวจาง | `soft` | `high` | `2` | `dungeon:common` | `Batch 1` |
| `fx.skill.xray.scapula_strike` (`pos-scapula-cue`) | `hotbar:triggerSlot` | `PFX-Sheet` (`--no-actor` piercing burst) | `melee/thrust` (gold-amber) | `128×56` | `16` | `20fps / 0.8s` | `false` | `(0.2, 0.8)` | `fx_high` | `NORMAL` | `#141A33, #422723, #E88E1F, #FFC94A, #FFF0A6` | `xray_expose` | เส้นแทงนิ่ง alpha 0.6 | `soft` | `high` | `2` | `dungeon:scatter_crypt` | `Batch 1` |
| `fx.skill.xray.collimator_ray` (`pos-rotation-snap`, `xr-scatter-buster`) | `hotbar:triggerSlot` | `Seg-Beam` + `PFX-Sheet` impact | `arcane/arcane-beam` (end cap) | `96×64` + beam | `20` | `20fps / 1.0s` | `false` | `(0.0, 0.5)` | `fx_high` | `NORMAL` | `#141A33, #1A4096, #5FB5FF, #88C8FF, #D9FBFF` | `xray_expose` | ลำแสงนิ่งไม่มี pulse | `guarded` | `high` | `3` | `dungeon:scatter_crypt` | `Batch 1` |
| `fx.skill.xray.alara_dome` (`rp-alara-bonus`) | `hotbar:triggerSlot` | `PFX-Sheet` (โดมทอง+ไซอัน Capstone) | `holy/divine-shield` (`--no-actor` halo/meridians) | `88×84` | `36` | `15fps / 2.4s` | `false` | `(0.5, 0.82)` | `fx_high` | `NORMAL` | `#141A33, #E88E1F, #FFC94A, #FFF0A6, #88C8FF` | `level_up` | วงกลมทอง alpha 0.4 | `soft` | `critical` | `2` | `dungeon:scatter_crypt` | `Batch 1` |
| `fx.skill.xray.roentgen_nova` (`xr-grand-radiograph`) | `hotbar:triggerSlot` | `PFX-Sheet` (AoE คลื่นวินิจฉัย 240 DMG) | `arcane/mana-burst` (cyan remap) | `144×104` | `32` | `20fps / 1.6s` | `false` | `(0.5, 0.7)` | `fx_high` | `NORMAL` | `#141A33, #2566D4, #5FB5FF, #D9FBFF, #FFF` | `level_up` | วงขยายช้า 0 strobe | `guarded` | `critical` | `2` | `dungeon:scatter_crypt` | `Batch 1` |
| `fx.skill.ct.helix_sweep` (`ct-helix-sweep`) | `hotbar:triggerSlot` | `PFX-Sheet` (วงแหวน 360° ผลักมอน) | `fire/fire-ring` (`--no-actor`, cyan-blue) | `160×88` | `36` | `20fps / 1.8s` | `false` | `(0.5, 0.75)` | `fx_low` | `NORMAL` | `#141A33, #1A4096, #5FB5FF, #88C8FF, #D9FBFF` | `xray_expose` | วงขยายชั้นเดียว | `soft` | `high` | `2` | `dungeon:helix_vortex` | `Batch 2` |
| `fx.skill.ct.bolus_lock` (`ct-bolus-tracker`) | `hotbar:triggerSlot` | `PFX-Sheet` (Crosshair ล็อกเป้า ROI + 165 DMG) | `scifi/scanner` (no-actor bracket remap) + `impacts/crit-hit` | `80×64` | `24` | `20fps / 1.2s` | `false` | `(0.5, 0.75)` | `fx_high` | `NORMAL` | `#141A33, #FFC94A, #FFD447, #5FB5FF` | `step_ok` | กรอบ ROI นิ่ง 0.8s | `soft` | `high` | `2` | `dungeon:helix_vortex` | `Batch 2` |
| `fx.skill.ct.osmolar_purge` (`ct-extravasation-aid`, `ct-perfusion-aura`) | `hotbar:triggerSlot` | `PFX-Sheet` (ล้างดีบัฟ + ฟื้น Shield) | `nature/healing-bloom` | `112×96` | `36` | `18fps / 2.0s` | `false` | `(0.5, 0.88)` | `fx_high` | `NORMAL` | `#141A33, #276B3E, #4CE08A, #FFC94A, #D9FBFF` | `step_ok` | ดอก+วงเขียวอ่อน | `soft` | `high` | `2` | `dungeon:helix_vortex` | `Batch 2` |
| `fx.skill.ct.bismuth_shield` (`ct-bismuth-shield`) | `hotbar:triggerSlot` | `PFX-Sheet` (เกราะป้องกันอวัยวะเสี่ยง) | `impacts/shield-block` (looped barrier tint) | `84×72` | `24` | `16fps / 1.5s` | `false` | `(0.5, 0.85)` | `fx_high` | `NORMAL` | `#141A33, #2566D4, #88C8FF, #FFC94A` | `step_ok` | วงโล่โปร่ง 0.4 alpha | `soft` | `high` | `2` | `dungeon:helix_vortex` | `Batch 2` |
| `fx.skill.ct.iterative_burst` (`ct-cone-reconstruction`, `ct-grand-helical`) | `hotbar:triggerSlot` | `PFX-Sheet` (640-Slice Volumetric Blast) | `explosions/plasma-explosion` (cyan-gold) | `160×128` | `32` | `20fps / 1.6s` | `false` | `(0.5, 0.75)` | `fx_high` | `NORMAL` | `#141A33, #1A4096, #5FB5FF, #FFC94A, #D9FBFF` | `level_up` | วงขยายนุ่มไม่มีแฟลชขาว | `guarded` | `critical` | `2` | `dungeon:helix_vortex` | `Batch 2` |
| `fx.skill.mri.gauss_shield` (`mri-gauss-shield`) | `hotbar:triggerSlot` | `PFX-Sheet` (โดมแม่เหล็กผลักกระสุน) | `scifi/force-field` | `120×72` | `36` | `18fps / 2.0s` | `false` | `(0.5, 0.85)` | `fx_high` | `NORMAL` | `#141A33, #10214E, #2566D4, #5FB5FF, #D9FBFF` | `step_ok` | ขอบโดมหกเหลี่ยมนิ่ง | `soft` | `high` | `2` | `dungeon:tesla_quench` | `Batch 2` |
| `fx.skill.mri.larmor_pulse` (`mri-kspace-pulse`, `mri-dwi-radar`) | `hotbar:triggerSlot` | `PFX-Sheet` (คลื่น RF 42.58 MHz/T) | `lightning/zap-hit` + `lightning/chain-lightning` (no-actor) | `128×88` | `24` | `20fps / 1.2s` | `false` | `(0.5, 0.55)` | `fx_high` | `NORMAL` | `#141A33, #2566D4, #5FB5FF, #D9FBFF, #FFF` | `xray_expose` | เส้นอาร์คนิ่ง 0 flicker | `guarded` | `high` | `3` | `dungeon:tesla_quench` | `Batch 2` |
| `fx.skill.mri.cryo_cool` (`mri-cryo-coolant`, `mri-quench-wall`, `mri-superconduct-nova`) | `hotbar:triggerSlot` | `PFX-Sheet` (`--no-actor` ผลึกไครโอเจน) | `ice/frost-nova` (trimmed `192×112`) | `192×112` | `40` | `18fps / 2.2s` | `false` | `(0.5, 0.78)` | `fx_low` | `NORMAL` | `#141A33, #1A4096, #2587D1, #5FB5FF, #D9FBFF` | `level_up` | เกล็ดน้ำแข็งขอบพื้นจาง | `soft` | `critical` | `2` | `dungeon:tesla_quench` | `Batch 2` |
| `fx.skill.rt.tungsten_wall` (`rt-tungsten-wall`) | `hotbar:triggerSlot` | `PFX-Sheet` (กำแพงทังสเตนดูดกลืนแกมมา) | `impacts/shield-block` (gold-steel) | `84×72` | `22` | `20fps / 1.1s` | `false` | `(0.35, 0.85)` | `fx_high` | `NORMAL` | `#141A33, #3F485F, #5A6580, #FFC94A, #FFF0A6` | `step_ok` | แผ่นโล่ทังสเตน alpha 0.5 | `soft` | `high` | `2` | `dungeon:bunker_isocenter` | `Batch 3` |
| `fx.skill.rt.mlc_strike` (`rt-imrt-beamlet`, `rt-vmat-arc`) | `hotbar:triggerSlot` | `Seg-Beam` + `PFX-Sheet` impact | `projectiles/laser-bolt` + `arcane/arcane-beam` (amber-gold) | `96×64` + beam | `20` | `20fps / 1.0s` | `false` | `(0.0, 0.5)` | `fx_high` | `NORMAL` | `#141A33, #E88E1F, #FFC94A, #FFF0A6, #FFF` | `xray_expose` | เส้นเลเซอร์ทองนิ่ง | `guarded` | `high` | `3` | `dungeon:bunker_isocenter` | `Batch 3` |
| `fx.skill.rt.isocenter_pillar` (`rt-bragg-convergence`, `rt-photon-apotheosis`) | `hotbar:triggerSlot` | `PFX-Sheet` (ลำแสงรวมศูนย์จากฟ้า) | `holy/holy-pillar` (trimmed) | `144×168` | `44` | `18fps / 2.4s` | `false` | `(0.5, 0.88)` | `fx_high` | `NORMAL` | `#141A33, #E88E1F, #FFC94A, #FFF0A6, #D9FBFF` | `level_up` | เสาแสงทองโปร่งแสงนิ่ง | `guarded` | `critical` | `1` | `dungeon:bunker_isocenter` | `Batch 3` |
| `fx.skill.nuc.spill_cleanse` (`nuc-spill-kit`) | `hotbar:triggerSlot` | `PFX-Sheet` (ล้างโซนกัมมันตรังสี) | `holy/heal-aoe` + `nature/healing-bloom` | `128×72` | `34` | `18fps / 1.9s` | `false` | `(0.5, 0.78)` | `fx_low` | `NORMAL` | `#141A33, #317D47, #4CE08A, #FFD447` | `step_ok` | วงสีเขียวล้างพื้น alpha 0.5 | `soft` | `high` | `2` | `dungeon:isotope_vault` | `Batch 3` |

*(ตรวจสอบครบทั้ง `27` `active_dungeon` skills ตาม `treeTab` ใน `src/data/skills.json`: Common `3`, X-Ray `5`, CT `7`, MRI `6`, RT/NucMed `6` = **`27` สกิลพอดี**! หมายเหตุ: `rt-photon-apotheosis` ใช้ `fx.skill.rt.isocenter_pillar` คู่กับ `fx.telegraph.dungeon.boss_barrier_ring` variant ทอง-ไซอันเพื่อให้สอดคล้องกับ dual RT+PET 511 keV)*

### 6.3 Monster, Mini-Boss & Main Boss Combat FX (All 5 Dungeons)
| `fx.id` | trigger event | method + reason | pixelfx candidate id | px size | frames | fps / dur | loop | pivot | depth layer | blend | palette ramp | sfx | reducedMotion alt | flash class | priority | max conc | preload group | batch |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `fx.enemy.slime.mottle_shot` | `combat:enemy:attack` | `PFX-Sheet` (ก้อน noise พุ่งหาเป้า) | `projectiles/plasma-shot` (blue mottle) | `48×28` | `12` | `18fps / 0.65s` | `true` | `(0.5, 0.5)` | `fx_low` | `NORMAL` | `#141A33, #1A4096, #5FB5FF, #D9FBFF` | `error` | ลูกกลมทึบเรียบ | `none` | `normal` | `6` | `dungeon:common` | `Batch 1` |
| `fx.enemy.mimic.artifact_dash` | `combat:enemy:attack` | `PFX-Sheet` (พุ่งชนโลหะประกายทอง-แดง) | `melee/claw-swipe` (`--no-actor`, red-gold) | `72×56` | `16` | `20fps / 0.8s` | `false` | `(0.3, 0.6)` | `fx_high` | `NORMAL` | `#141A33, #EF4D65, #FFC94A, #FFF0A6` | `error` | เส้นขีดแดงนิ่ง | `soft` | `normal` | `4` | `dungeon:common` | `Batch 1` |
| `fx.enemy.bat.compton_cone` | `combat:enemy:attack` | `GFX-Pool` (กรวย 90° Compton scatter) | `null` | `var` | `proc` | `380 ms` | `false` | `(0.5, 0.5)` | `fx_low` | `NORMAL` | `#141A33, #EF4D65, #FFC94A` | `error` | กรวยขอบประโปร่ง | `soft` | `high` | `6` | `dungeon:common` | `Batch 1` |
| `fx.enemy.imp.ferro_pull` | `combat:enemy:attack` | `Seg-Beam` (เส้นดึง Ferromagnetic สู่แม่เหล็ก) | `null` | `var×4` | `proc` | `420 ms` | `false` | `(0.0, 0.5)` | `fx_low` | `NORMAL` | `#141A33, #EF4D65, #88C8FF` | `error` | เส้นตรงไม่กะพริบ | `none` | `normal` | `4` | `dungeon:tesla_quench` | `Batch 2` |
| `fx.enemy.ooze.extravasation_burst` | `combat:enemy:attack` | `PFX-Sheet` (แรงดัน Contrast แตกกระจาย) | `nature/acid-splash` (red-cyan) | `96×64` | `28` | `18fps / 1.55s` | `false` | `(0.5, 0.8)` | `fx_low` | `NORMAL` | `#141A33, #EF4D65, #F48D96, #5FB5FF` | `error` | วงกลมแดงขอบนิ่ง | `soft` | `normal` | `3` | `dungeon:helix_vortex` | `Batch 2` |
| `fx.boss.fog_wraith.grid_cutoff` | `combat:boss:attack` | `PFX-Sheet` (คลื่นหมอก Scatter มินิบอส Stage 3) | `explosions/smoke-bomb` (indigo-red) | `128×88` | `32` | `16fps / 2.0s` | `false` | `(0.5, 0.8)` | `fx_low` | `NORMAL` | `#141A33, #243056, #3F485F, #EF4D65` | `error` | หมอกโปร่ง alpha 0.3 | `none` | `high` | `2` | `dungeon:scatter_crypt` | `Batch 1` |
| `fx.boss.osmolar_slime.pressure_wave` | `combat:boss:attack` | `PFX-Sheet` (คลื่นแรงดัน Ring/Osmolar มินิบอส CT) | `water/wave-crash` (cyan-red) | `128×72` | `28` | `18fps / 1.55s` | `false` | `(0.5, 0.8)` | `fx_low` | `NORMAL` | `#141A33, #2587D1, #5FB5FF, #EF4D65` | `error` | วงคลื่นน้ำ-แดงนิ่ง | `soft` | `high` | `2` | `dungeon:helix_vortex` | `Batch 2` |
| `fx.boss.cryo_wisp.boiloff_ring` | `combat:boss:attack` | `PFX-Sheet` (ไอน้ำเย็น Boil-off มินิบอส MRI) | `ice/snowflake-burst` (`--no-actor`) | `112×88` | `28` | `16fps / 1.75s` | `false` | `(0.5, 0.78)` | `fx_high` | `NORMAL` | `#141A33, #2587D1, #88C8FF, #D9FBFF` | `error` | เกล็ดน้ำแข็งจาง alpha 0.4 | `soft` | `high` | `2` | `dungeon:tesla_quench` | `Batch 2` |
| `fx.boss.laser_golem.beam_drift` | `combat:boss:attack` | `GFX-Pool` (เส้นเลเซอร์ TG-142 คลาดเคลื่อน ±4mm) | `null` | `var×3` | `proc` | `900 ms` | `false` | `(0.0, 0.5)` | `fx_low` | `NORMAL` | `#141A33, #EF4D65, #FFD447` | `error` | เส้นทึบนิ่งไม่สแกน | `none` | `high` | `3` | `dungeon:bunker_isocenter` | `Batch 3` |
| `fx.boss.glucose_shade.fdg_drain` | `combat:boss:attack` | `PFX-Sheet` (ดูด Uptake 18F-FDG มินิบอส NucMed) | `shadow/soul-drain` (lime-indigo) | `144×88` | `30` | `16fps / 1.85s` | `true` | `(0.5, 0.75)` | `fx_low` | `NORMAL` | `#141A33, #243056, #4CE08A, #84D96A` | `error` | เส้นประเขียวจาง | `none` | `high` | `2` | `dungeon:isotope_vault` | `Batch 3` |
| `fx.boss.lord_scatter.scatter_nova` | `combat:boss:attack` | `PFX-Sheet` (**ไม่มี strobe** `emp-blast`!) | `scifi/emp-blast` (**strobe disabled**) | `128×96` | `36` | `18fps / 2.0s` | `false` | `(0.5, 0.75)` | `fx_high` | `NORMAL` | `#141A33, #243056, #EF4D65, #F48D96, #FFC94A` | `error` | วงขยายส้ม-แดงนิ่ง | `guarded` | `critical` | `2` | `dungeon:scatter_crypt` | `Batch 1` |
| `fx.boss.lord_scatter.barrier_raise` | `dungeon:burstPrompt` | `PFX-Sheet` (บอสกางเกราะคลินิก 70%/30%) | `arcane/rune-circle` (red-gold) | `136×100` | `40` | `16fps / 2.5s` | `true` | `(0.5, 0.8)` | `fx_low` | `NORMAL` | `#141A33, #EF4D65, #FFC94A, #FFF0A6` | `error` | วงประแดง-ทองนิ่ง | `none` | `critical` | `1` | `dungeon:scatter_crypt` | `Batch 1` |
| `fx.boss.lord_scatter.barrier_shatter` | `dungeon:burstAnswer` | `PFX-Sheet` (ตอบถูก! เกราะแตก + Stun) | `ice/ice-shatter` (gold-cyan) | `128×72` | `28` | `20fps / 1.4s` | `false` | `(0.5, 0.8)` | `fx_high` | `NORMAL` | `#141A33, #FFC94A, #FFF0A6, #88C8FF, #FFF` | `level_up` | Fade out + ดาว Stun | `guarded` | `critical` | `1` | `dungeon:scatter_crypt` | `Batch 1` |
| `fx.boss.lord_scatter.repeat_shockwave` | `dungeon:burstAnswer` | `PFX-Sheet` (ตอบผิด/หมดเวลา Repeat Dose!) | `impacts/ground-slam` (red-amber) | `160×104` | `32` | `18fps / 1.8s` | `false` | `(0.5, 0.78)` | `fx_high` | `NORMAL` | `#141A33, #EF4D65, #E88E1F, #FFC94A` | `error` | ขอบจอแดงจาง 200ms | `guarded` | `critical` | `1` | `dungeon:scatter_crypt` | `Batch 1` |
| `fx.boss.dose_creep.helix_barrage` | `combat:boss:attack` | `PFX-Sheet` (ม่าน CT 128-Slice หมุนยิง) | `projectiles/energy-disc` (red-gold) | `80×48` | `12` | `20fps / 0.6s` | `true` | `(0.5, 0.5)` | `fx_high` | `NORMAL` | `#141A33, #EF4D65, #FFC94A, #FFF0A6` | `error` | วงหมุนช้า alpha 0.6 | `soft` | `high` | `4` | `dungeon:helix_vortex` | `Batch 2` |
| `fx.boss.tesla.magnetic_pulse` | `combat:boss:attack` | `PFX-Sheet` (คลื่นแม่เหล็ก + สายฟ้า 3.0T) | `lightning/thunderclap` (`--no-actor`) | `160×96` | `30` | `18fps / 1.65s` | `false` | `(0.5, 0.78)` | `fx_high` | `NORMAL` | `#141A33, #2566D4, #5FB5FF, #EF4D65, #D9FBFF` | `error` | วงน้ำเงิน-แดงนิ่ง | `guarded` | `critical` | `2` | `dungeon:tesla_quench` | `Batch 2` |
| `fx.boss.linac.arc_sweep` | `combat:boss:attack` | `GFX-Pool` + `PFX-Sheet` (ลำแสง 6MV กวาดห้อง) | `scifi/laser-grid` (trimmed) | `128×84` | `30` | `18fps / 1.65s` | `true` | `(0.5, 0.8)` | `fx_high` | `NORMAL` | `#141A33, #EF4D65, #FFC94A, #FFF0A6` | `error` | เส้นเขตพื้นที่นิ่ง | `soft` | `critical` | `2` | `dungeon:bunker_isocenter` | `Batch 3` |
| `fx.boss.chimera.gamma_511_beam` | `combat:boss:attack` | `Seg-Beam` + `PFX-Sheet` (ลำแสงคู่ 180° 511 keV) | `arcane/arcane-beam` (end cap, yellow-green) | `96×64` + beam | `20` | `20fps / 1.0s` | `false` | `(0.5, 0.5)` | `fx_high` | `NORMAL` | `#141A33, #4CE08A, #FFD447, #EF4D65` | `error` | เส้นคู่ทึบไม่กะพริบ | `guarded` | `critical` | `2` | `dungeon:isotope_vault` | `Batch 3` |

### 6.4 Telegraphs, Status Loops (`alpha/bbox`), Dungeon Props, Loot & UI/Hotbar
| `fx.id` | trigger event | method + reason | pixelfx candidate id | px size | frames | fps / dur | loop | pivot | depth layer | blend | palette ramp | sfx | reducedMotion alt | flash class | priority | max conc | preload group | batch |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `fx.telegraph.dungeon.scatter_circle` | `combat:telegraph:spawn` | `GFX-Pool` (รองรับ radius ใด ๆ 19/26/44px) | `null` (replaces `DungeonScene.ts:632`) | `var` | `proc` | `1200 ms` | `false` | `(0.5, 0.5)` | `telegraph` | `NORMAL` | `#EF4D65` fill 0.18 + `#FFD447` fill sweep | `none` | ขอบเส้นประ + ไม่มี sweep เร็ว | `none` | `critical` | `8` | `core` | `Batch 1` |
| `fx.telegraph.dungeon.scatter_cone90` | `combat:telegraph:spawn` | `GFX-Pool` (กรวย 90° สอนมุมกระเจิงจริง) | `null` | `var` | `proc` | `1200 ms` | `false` | `(0.0, 0.5)` | `telegraph` | `NORMAL` | `#EF4D65` fill 0.18 + `#FFC94A` rim | `none` | ขอบ 90° ทึบนิ่ง | `none` | `critical` | `6` | `core` | `Batch 1` |
| `fx.telegraph.dungeon.line_beam` | `combat:telegraph:spawn` | `GFX-Pool` (รางเลเซอร์ / Projectile zone) | `null` | `var` | `proc` | `1100 ms` | `false` | `(0.0, 0.5)` | `telegraph` | `NORMAL` | `#EF4D65` + `#FFF0A6` | `none` | แถบทึบจาง 0.25 | `none` | `critical` | `4` | `core` | `Batch 1` |
| `fx.telegraph.dungeon.boss_barrier_ring` | `dungeon:burstPrompt` | `GFX-Pool` (วงเตือน Clinical Barrier นอก Modal) | `null` | `var` | `proc` | `1200 ms` | `true` | `(0.5, 0.5)` | `telegraph` | `NORMAL` | `#EF4D65` + `#FFC94A` | `error` | วงประแดง-ทองนิ่ง | `none` | `critical` | `2` | `core` | `Batch 1` |
| `fx.status.actor.stunned` | `combat:status:apply` | `PFX-Sheet` (`--no-actor` 0 dummy px!) | `status/stunned` | `60×36` (top crop) | `30` | `15fps / 2.0s` | `true` | `(0.5, 1.0)` | `fx_high` | `NORMAL` | `#141A33, #E88E1F, #FFC94A, #FFF0A6` | `step_ok` | ไอคอนดาว 1 ตัวนิ่งเหนือหัว | `none` | `high` | `4` | `dungeon:common` | `Batch 1` |
| `fx.status.actor.haste` | `combat:status:apply` | `Tween-Bbox` (speed ticks ขอบ bbox ตัวละคร) | `null` (`status/haste` ref) | `36×48` | `proc` | `1200 ms` | `true` | `(0.5, 1.0)` | `fx_low` | `NORMAL` | `#5FB5FF, #D9FBFF` | `none` | ป้าย `HASTE` เล็กเหนือหัว | `none` | `normal` | `4` | `dungeon:common` | `Batch 1` |
| `fx.status.actor.chilled` | `combat:status:apply` | `Tween-Bbox` (ห้ามใช้ `status/frozen` dummy) | `null` (tint `#88C8FF` + crystal pip) | `bbox` | `proc` | `2000 ms` | `true` | `(0.5, 1.0)` | `character` | `NORMAL` | `#5FB5FF, #88C8FF, #D9FBFF` | `none` | Tint ฟ้าคงที่ alpha 1 | `none` | `normal` | `6` | `dungeon:tesla_quench` | `Batch 2` |
| `fx.status.actor.sar_burn` | `combat:status:apply` | `Tween-Bbox` (ห้ามใช้ `status/burning` dummy) | `null` (tint `#EF4D65` + amber spark) | `bbox` | `proc` | `1200 ms` | `true` | `(0.5, 1.0)` | `character` | `NORMAL` | `#EF4D65, #FFC94A` | `none` | ขอบส้มแดงนิ่งใต้เท้า | `none` | `normal` | `6` | `dungeon:tesla_quench` | `Batch 2` |
| `fx.status.actor.contaminated` | `combat:status:apply` | `Tween-Bbox` (ห้ามใช้ `status/poisoned` dummy) | `null` (tint `#4CE08A` + green bubble) | `bbox` | `proc` | `1600 ms` | `true` | `(0.5, 1.0)` | `character` | `NORMAL` | `#4CE08A, #84D96A, #276B3E` | `none` | วงเขียวคงที่ใต้เท้า | `none` | `normal` | `6` | `dungeon:isotope_vault` | `Batch 3` |
| `fx.dungeon.prop.spawn_portal` | `dungeon:stage:enter` | `PFX-Sheet` (ประตูเกิดมอนสเตอร์/วาร์ป) | `scifi/teleporter-pad` | `72×64` | `32` | `16fps / 2.0s` | `true` | `(0.5, 0.88)` | `ground_decal` | `NORMAL` | `#141A33, #1B3675, #5FB5FF, #D9FBFF` | `step_ok` | วงแป้นสีฟ้านิ่ง | `none` | `low` | `2` | `dungeon:common` | `Batch 1` |
| `fx.dungeon.prop.chamber_gate` | `dungeon:stage:cleared` | `Tween-Bbox` + `GFX-Pool` (เปิดประตูข้าม Chamber) | `null` | `48×32` | `proc` | `450 ms` | `false` | `(0.5, 1.0)` | `ground_decal` | `NORMAL` | `#141A33, #4CE08A, #D9FBFF` | `step_ok` | ไฟประตูกะพริบเปลี่ยนเป็นเขียว | `none` | `high` | `2` | `core` | `Batch 1` |
| `fx.dungeon.prop.enemy_poof` | `combat:enemy:killed` | `PFX-Sheet` (มอนสเตอร์สลายสะอาด) | `spawn/poof` | `80×64` | `24` | `20fps / 1.2s` | `false` | `(0.5, 0.85)` | `fx_high` | `NORMAL` | `#141A33, #9EB0D1, #D3DDF0, #FFF` | `step_ok` | Fade alpha ตัวมอน 200ms | `none` | `normal` | `6` | `dungeon:common` | `Batch 1` |
| `fx.dungeon.loot.chest_open` | `dungeon:stage:cleared` | `PFX-Sheet` (เปิดหีบบอส + เหรียญ) | `pickups/chest-open` | `128×88` | `60` | `20fps / 3.0s` | `false` | `(0.5, 0.86)` | `character` | `NORMAL` | `#141A33, #422723, #E88E1F, #FFC94A, #FFF0A6` | `coin` | เฟรมหีบเปิดค้าง + เรืองแสง | `soft` | `critical` | `1` | `dungeon:common` | `Batch 1` |
| `fx.dungeon.loot.rare_beam` | `dungeon:loot:rare` | `PFX-Sheet` (เสาแสงของแรร์/Codex) | `pickups/loot-beam` | `64×128` | `32` | `16fps / 2.0s` | `true` | `(0.5, 0.92)` | `fx_low` | `NORMAL` | `#141A33, #FFC94A, #FFF0A6, #5FB5FF` | `coin` | เสาทองโปร่งแสงนิ่ง | `none` | `high` | `2` | `dungeon:common` | `Batch 1` |
| `fx.dungeon.loot.coin_pickup` | `dungeon:loot:collect` | `PFX-Sheet` (ปรับสเกล 1x แทน `fx-gold-sparkle`) | `pickups/collect-burst` | `64×64` | `20` | `20fps / 1.0s` | `false` | `(0.5, 0.85)` | `fx_high` | `NORMAL` | `#141A33, #E88E1F, #FFC94A, #FFF0A6` | `coin` | จุดประกาย 1 เฟรมจาง | `soft` | `low` | `4` | `core` | `Batch 1` |
| `fx.ui.hotbar.slot_trigger` | `hotbar:triggerSlot` | `GFX-Pool` (ขอบทองกระพริบนุ่มบนปุ่ม 1–6) | `null` | `44×44` | `proc` | `220 ms` | `false` | `(0.0, 0.0)` | `ui_hud` | `NORMAL` | `#FFC94A, #FFF0A6` | `ui_click` | ขอบสว่างค้าง 150ms | `none` | `high` | `2` | `core` | `Batch 1` |
| `fx.ui.hotbar.ready_glint` | `hotbar:cooldownEnd` | `PFX-Sheet` (ประกายพร้อมใช้บนช่อง Hotbar) | `pickups/collect-burst` (48×48 crop) | `48×48` | `14` | `20fps / 0.7s` | `false` | `(0.5, 0.5)` | `ui_hud` | `NORMAL` | `#FFF0A6, #FFC94A, #FFFFFF` | `none` | ขอบสลับเป็นทองปกติ | `none` | `low` | `3` | `core` | `Batch 1` |
| `fx.ui.combat.damage_float` | `combat:damage:number` | `Tween-Bbox` (`createThaiText` integer pixel) | `null` (`ui/damage-number` ref) | `text` | `proc` | `620 ms` | `false` | `(0.5, 0.5)` | `floating_txt` | `NORMAL` | `#88C8FF` / `#EF4D65` / `#4CE08A` / `#FFD447` | `none` | ลอยขึ้น 8px ตรง ๆ | `none` | `normal` | `12` | `core` | `Batch 1` |
| `fx.ui.combat.crit_call` | `combat:player:crit` | `Tween-Bbox` (ป๊อปสเกล 1->2->1 สำหรับ CRIT) | `null` (`ui/crit-number` ref) | `text` | `proc` | `720 ms` | `false` | `(0.5, 0.5)` | `floating_txt` | `NORMAL` | `#FFD447, #141A33` stroke | `level_up` | ตัวเลขทองนิ่ง 700ms | `soft` | `high` | `4` | `core` | `Batch 1` |
| `fx.ui.combat.level_up` | `store:levelUp` | `PFX-Sheet` (ปรับอยู่ใต้ Modal เสมอ!) | `ui/level-up` (trimmed, 20fps) | `140×116` | `48` | `20fps / 2.4s` | `false` | `(0.5, 0.85)` | `ui_hud` | `NORMAL` | `#141A33, #E88E1F, #FFC94A, #88C8FF` | `level_up` | Toast + วงแหวนเบา | `soft` | `high` | `1` | `core` | `Batch 1` |
| `fx.ui.combat.quest_ribbon` | `quest:updated` | `PFX-Sheet` (แยกออกจาก skill.json ที่ยืมผิด!) | `ui/quest-complete` (trimmed 20fps) | `204×92` | `40` | `20fps / 2.0s` | `false` | `(0.5, 0.5)` | `ui_hud` | `NORMAL` | `#141A33, #10214E, #FFC94A, #FFF0A6` | `level_up` | แถบ Toast สไลด์นิ่ง | `soft` | `high` | `1` | `core` | `Batch 1` |
| `fx.ui.combat.exclaim_alert` | `combat:enemy:aggro` | `PFX-Sheet` (`--no-actor`, `!` เตือนเหนือหัวศัตรู/NPC) | `ui/exclamation` | `48×64` | `24` | `20fps / 1.2s` | `false` | `(0.5, 1.0)` | `fx_high` | `NORMAL` | `#141A33, #FFC94A, #EF4D65, #FFF0A6` | `ui_click` | ไอคอน `!` ลอยขึ้น 2px | `none` | `normal` | `4` | `core` | `Batch 1` |
| `fx.ui.combat.confetti` | `dungeon:debrief` (Grade S) | `PFX-Sheet` (Lazy-loaded เฉพาะ Grade S) | `ui/confetti` (trimmed 20fps) | `160×112` | `50` | `20fps / 2.5s` | `false` | `(0.5, 0.9)` | `ui_hud` | `NORMAL` | `#5FB5FF, #FFC94A, #4CE08A, #EF4D65` | `level_up` | ปิดการโปรยกระดาษ (Toast แทน) | `none` | `low` | `1` | `dungeon:common` | `Batch 1` |

---

## 7. Acting Sync Table (`.act` Data -> Phaser Combat Choreography, `§14.7`)

ข้อมูลทั้งหมดด้านล่างดึงโดยตรงจาก `node tools/act.mjs` และ `actTiming()` ใน `../pixelfx-workbench/src/core/act.js`:

| Effect / Skill Group | Pixelfx Source (`actTiming`) | Wind-Up (`s`) | Release Frame (`t = 0`) | Contact Freeze / Hit-Stop (`s`) | Camera Shake (`dur / amp`) | Recovery (`s`) | Target Reaction (`push / skin / shiver`) | การนำไปใช้จริงใน `DungeonScene` (Somchai `32×48` / Boss) |
|---|---|---|---|---|---|---|---|---|
| **Collimator / MLC Ray** | `arcane/arcane-beam` | `0.62s` (`PULL` lean back) -> *ย่อเหลือ **`0.12s`** สำหรับ action combat* | `t = 0.00s` (`AIM` snap + muzzle spark) | `0.00s` (beam loop) / **ตั้งเกมเพิ่ม `0.04s` เมื่อโดนเป้า** | `0.00s` (empowered `0.08s / 1px`) | `0.14s` return to stance | `push: 0.5`, hit-flash 1 frame | ใช้วิธีเล่นแอนิเมชัน `windup 120ms` ก่อนยิง `Seg-Beam` ทันที ไม่ล็อกเดินนาน |
| **Scapula Thrust** | `melee/thrust` | `0.46s` (`BACK` crouch) -> *ย่อเป็น **`0.18s`** input-buffered* | `t = 0.00s` (`LUNGE` + ghost) | **`0.12s`** at `t = 0.07s` (cap max `0.10s` บนโหมด Co-op/Mobile) | `0.14s / amp 2px` | `0.70s` (ย่อ `0.25s`) | `push: 2.8`, straw/sparks burst | ชะงัก Animation + Tween เท่านั้น (`hit-stop`), **ห้ามแช่ Timer เครือข่าย/Telegraph** |
| **Heavy Cleave / Slam** | `melee/heavy-cleave` | `0.42s` -> *ย่อเป็น **`0.24s`*** | `t = 0.00s` | **`0.20s`** at `t = 0.335s` -> *cap **`0.14s`** ป้องกันอาการค้าง* | `0.34s / amp 3px` | `0.30s` | `push: 3.2`, heavy dust | สำหรับ Boss Repeat Shockwave หรือ Capstone Slam; ปิด shake เมื่อ `reducedMotion = true` |
| **Shield Block / Lead Dome** | `impacts/shield-block` & `scifi/force-field` | `0.36s` (`BRACE`) / `0.00s` | `t = 0.00s` | `0.09s` (`shield-block`) / `0.07s` (`force-field` `t=0.42s`) | `0.20s / amp 2px` | `0.45s` | `push: 1.2` | เมื่อ `Lead Dome` ดูดซับดาเมจให้แสดง ripple + เลข `ABSORB` สี `#88C8FF` |
| **Cryo / Frost Nova** | `ice/frost-nova` | `0.34s` (ชูแขนคู่) -> *`0.20s`* | `t = 0.42s` (`SLAM` snap) | **`0.10s`** at `t = 0.42s` | `0.26s / amp 2px` | `0.80s` (`2.6->3.4s`) | `t=0.66s push 0.9`, **`skin: "ice"`**, `shiver: 1.7s` | มอนสเตอร์ติดสถานะ `fx.status.actor.chilled` (`#88C8FF` tint + frost pip `1.7s`) |
| **Larmor RF / Chain Arc** | `lightning/chain-lightning` | `0.46s` -> *`0.18s`* | `t = 0.04s` (`AIM` snap) | Hop freeze: `0.03s` (`t=0.05, 0.14`), `0.07s` (`t=0.23`) | `0.14s / amp 1px` | `0.45s` (`1.35->1.8s`) | **`skin: "shock"`**, `shiver: 0.7s` | ไล่เป้า 1–3 ตัวในระยะ, หน่วงระยะ 90ms ต่อตัวโดยไม่ใช้ full-screen white strobe |
| **Hit Taken (Player)** | `impacts/hit-flash` | `0.26s` | `t = 0.00s` | **`0.07s`** | `0.14s / amp 2px` | `0.36s` | Flashes `#EF4D65` + recoil `3px` | ใช้ `Tween-Bbox` สี `#EF4D65` (ไม่ใช้ `o.actor`), ตรวจ `FlashGovernor` ทุกครั้ง |

> [!TIP]
> **Host-Side Hit-Stop Rule (Co-op & Mobile Safe):** ตาม `SKILL.md` §2 ("Host-side hit-stop"), ในดันเจี้ยนแบบ Real-Time (`20Hz` server / local loop) **ห้ามหยุด Timer ของเกมหรือการนับถอยหลัง Clinical Burst ระหว่าง Hit-Stop!** ให้ `FxManager.triggerHitStop(ms)` แช่เฉพาะ `entityAnimClock` และ `fxSprite.anims.pause()` ชั่วคราว `40–140 ms` เท่านั้น (และข้ามทั้งหมดเมื่อ `reducedMotion === true`)

---

## 8. Concrete `FxManager` Extension Spec (`§14.8–14.9` — Extend `src/ui/FxManager.ts`)

### 8.1 หลักการแก้ไขจากฐานเดิม (Extend, Do Not Rewrite)
1. **Instantiation per Scene:** สร้าง `FxManager` แยกเป็น 2 ขอบเขตที่ชัดเจน:
   - **World/Dungeon `FxManager`** (ใน `DungeonScene`, `HospitalWorldScene`, `XRayRoomScene`): ทำงานใน **World Coordinates** (`zoom = 3` หรือ `zoom = 2`), ใช้ `SceneDisposalBag` เคลียร์บน `'shutdown'`
   - **HUD `FxManager`** (ใน `UIScene`): ทำงานใน **Screen Coordinates `1280×720`** (`zoom = 1`), รับเฉพาะ `layer === 'hud_below_modal'` (`fx.ui.*`) — **แก้ปัญหา `DungeonScene` ยิง FX ไปโผล่มุมซ้ายบน `UIScene` ได้ขาด 100%**
2. **Typed `EventBus` & `FxBinding` Registry:**
   ```ts
   export type FxDomainLayer =
     | 'ground_decal'    // depth: 10
     | 'telegraph'       // depth: 20
     | 'character'       // Y-sorted (30..850) — bbox tint/overlays
     | 'fx_low'          // depth: 860 (auras, heals behind/feet)
     | 'fx_high'         // depth: 920 (beams, impacts, overhead stun)
     | 'floating_txt'    // depth: 950 (damage/shield tags)
     | 'hud_below_modal';// depth: 48 on UIScene (strictly below modals @ 86+)

   export type FxPriority = 'low' | 'normal' | 'high' | 'critical';
   export type FxFlashClass = 'none' | 'soft' | 'strobe-guarded';

   export interface FxBinding {
     fxId: string;                     // e.g. 'fx.skill.xray.scapula_strike'
     method: 'sheet' | 'graphics' | 'segmented_beam' | 'bbox_tween';
     manifestKey?: string;             // e.g. 'fx-crypt-pack' or 'fx-combat-common'
     framePrefix?: string;
     preloadGroup: 'core' | 'xray' | 'dungeon:common' | `dungeon:${string}`;
     layer: FxDomainLayer;
     scale: 1 | 2;                     // STRICT INTEGER ONLY
     fps: number;                      // 15..24 (never 84!)
     loop: boolean;
     pivot: { x: number; y: number };
     blend: 'NORMAL' | 'ADD';          // default 'NORMAL'
     priority: FxPriority;
     flashClass: FxFlashClass;
     dedupeMs: number;                 // e.g. 90ms per (fxId + bucketKey)
     maxConcurrent: number;            // per-effect cap
     audioCue?: AudioCueId;
     reducedMotionMode: 'skip' | 'static_fade' | 'low_alpha';
   }

   export interface FxHandle {
     readonly id: number;
     readonly fxId: string;
     stop(fadeMs?: number): void;
     isAlive(): boolean;
   }
   ```
3. **การปรับ `EventBus.ts` (`AppEvents`):**
   - ขยาย `fx:play` payload เดิม (`{ fxId, x, y, targetScene?: SceneId, layer?, critical?, scale?, targetId?, angleDeg? }`) เพื่อ backward compatibility กับโค้ดเก่า
   - เพิ่ม `'fx:stop': { handleId?: number; fxId?: string; targetId?: string }`
   - เพิ่ม `'fx:beam': { fxId: string; sx: number; sy: number; ex: number; ey: number; colorHex?: number; widthPx?: number; durationMs?: number }`
   - เพิ่ม `'fx:telegraph': { fxId: string; shape: 'circle' | 'cone90' | 'line'; x: number; y: number; radiusOrLength: number; angleDeg?: number; durationMs: number }`

### 8.2 Lazy Registry, Atlas Packing (`<= 2048×2048`) & Budget Calculations
- **กติกาขนาด Atlas:** ทุก Packed Texture Atlas ต้องมีขนาด **ไม่เกิน `2048×2048 px`** (แนะนำ `1024×1024` หรือ `2048×1024` สำหรับโหมด `Phaser.CANVAS` บนมือถือ) และ trim ช่องโปร่งรอบเฟรม (`trimmed: true` ใน Aseprite JSON + `origin` แท้จาก `meta.origin`) ที่อัตรา **15–20 fps** แทน `30 fps` เดิม (ลดจำนวนเฟรมและ VRAM ลง `~33–50%`)
- **ตารางคำนวณ VRAM (Uncompressed RGBA `W × H × 4 bytes`) & PNG Download Size:**

| Preload Group | Packed Atlases / Assets | Target Max Atlas Size | VRAM (`W × H × 4` RGBA) | Target Compressed PNG | โหลดเมื่อ / ถอดเมื่อ |
|---|---|---:|---:|---:|---|
| `core` (Boot) | `fx-core-ui` (ปรับปรุง `gold-sparkle`, `heart-lost`, `level-up`, `quest-complete`, `exclamation`, `fountain` 20fps trimmed) | `1024 × 1024` | `4,194,304 B` (`4.00 MiB`) | `~480 KB` *(ลดจาก `1,408 KB`!)* | โหลดใน `PreloadScene` |
| `xray` | `fx-scanner` (trimmed 20fps) + `fx-acquisition` | `1024 × 512` | `2,097,152 B` (`2.00 MiB`) | `~140 KB` | เข้า `XRayRoomScene` |
| `dungeon:common` | `fx-combat-common` (`hit-spark`, `crit-hit`, `force-field`, `shield-block`, `heal-aoe`, `haste`, `stunned`, `poof`, `spawn-portal`, `chest-open`, `loot-beam`, `confetti`) | `2048 × 1024` (หรือ `2×` `1024×1024`) | `8,388,608 B` (`8.00 MiB`) | `~780 KB` | `dungeon:enter` -> Evict ตอนออกสู่ `HospitalWorldScene` |
| `dungeon:scatter_crypt` (Batch 1) | `fx-crypt-pack` (`thrust`, `divine-shield`, `mana-burst`, `emp-blast`, `rune-circle`, `ice-shatter`, `ground-slam`, `smoke-bomb`, `claw-swipe`) | `2048 × 1024` | `8,388,608 B` (`8.00 MiB`) | `~720 KB` | เฉพาะเข้า `dungeon.scatter_crypt` -> Evict เมื่อออก |
| `dungeon:helix_vortex` + `tesla_quench` (Batch 2) | `fx-ct-pack` + `fx-mri-pack` (แยก 1 pack ต่อดันเจี้ยน `<= 2048×1024` ต่อดันเจี้ยน) | `2048 × 1024` / dungeon | `8.00 MiB` active max | `~680 KB` / dungeon | โหลดเฉพาะดันเจี้ยนที่เข้า -> Evict เมื่อออก |
| `dungeon:bunker_isocenter` + `isotope_vault` (Batch 3) | `fx-rt-pack` + `fx-nuc-pack` (แยก 1 pack ต่อดันเจี้ยน `<= 2048×1024` ต่อดันเจี้ยน) | `2048 × 1024` / dungeon | `8.00 MiB` active max | `~680 KB` / dungeon | โหลดเฉพาะดันเจี้ยนที่เข้า -> Evict เมื่อออก |

- **สรุป Budget รวม:**
  - **ขณะเล่น 1 ดันเจี้ยน:** โหลดพร้อมกันเพียง `core` (`4 MiB`) + `dungeon:common` (`8 MiB`) + `1 active dungeon` (`8 MiB`) = **`20.0 MiB` GPU/Canvas Backing Store** (ยังคงเหลือ Margin จากเพดาน Heap `< 35 MB`)
  - **Total Disk / Download Budget (ทั้ง 3 Batches รวมกัน):** `~3.48 MB` PNG (รวมกับ asset เดิมของเกมทั้งหมด ~`4–5 MB` ยังต่ำกว่า `assets.manifest.json` `maxTotalBytes: 20,971,520` = `20 MiB` มากกว่า 2 เท่า!)
  - **Eviction Rule:** เมื่อ `DungeonScene` trigger `'shutdown'` และกลับ `HospitalWorldScene`, เรียก `unloadDeferredGroup(scene, 'dungeon:*')` เพื่อลบ Texture + Animation Keys ออกจาก `scene.textures` & `scene.anims`

### 8.3 Depth Stack, Lifecycle, `dedupeMs`, Desktop vs Mobile & WCAG 2.3.1 Governor
1. **Scene Depth Stack (Non-Overlapping Guarantees):**
   - `DungeonScene` / `HospitalWorldScene`: Tilemap Ground (`-10`) -> `ground_decal` (`10`) -> `telegraph` (`20`) -> `character/enemy/shadow` (`Y`-sorted `30..850`, shadow `Y - 1`) -> `fx_low` (`860`) -> Enemy HP Bars (`900..901`) -> `fx_high` (`920`) -> `floating_txt` (`950`)
   - `UIScene`: HUD Panels (`10..35`) -> Hotbar (`32`) -> **`hud_below_modal` (`48`)** -> Toasts (`60..61`) -> **Blocking Modals `DungeonOverlayView` / `MenuModals` (`86+`)** -> แก้ `#bug.ux.01` โดย `FxManager` ใน `UIScene` จะข้าม/ไม่เกิด sprite ที่ `depth >= 60` และเช็ก `isModalBlockingFx()` เสมอ
2. **Lifecycle & Pool Cap (Desktop vs Mobile):**
   - **Desktop (`pointer: fine` & viewport `> 900px`):** `MAX_SPRITES = 16`, `MAX_GRAPHICS_TELEGRAPHS = 8`, `MAX_BEAMS = 6`
   - **Mobile Touch (`844×390` / `coarse` pointer):** `MAX_SPRITES = 8`, `MAX_GRAPHICS_TELEGRAPHS = 4`, `MAX_BEAMS = 3`, ลด particle emission / animation playback speed เฉพาะ non-critical เป็น `0.75×` หาก FPS < `50`
   - **Eviction Order:** เมื่อ Pool เต็ม ให้ Reclaim เฉพาะตัวที่ `!active` ก่อน -> หากยังเต็มให้ Evict ตัวที่อายุมากสุดใน Priority ต่ำสุด (`low -> normal -> high`) -> **ห้าม Evict `critical` (เช่น Boss Barrier / Telegraph / Damage Taken)** ยกเว้นเมื่อ `critical` เกินโควตาของตัวเอง
   - **`dedupeMs` Guard:** เก็บ `Map<string, number>` คีย์ `${fxId}:${targetId ?? Math.round(x/16) + ',' + Math.round(y/16)}`: หากเรียกซ้ำภายใน `dedupeMs` (`60–120 ms` แล้วแต่ `FxBinding`) ให้ drop เพื่อกันการซ้อนสไปรต์บนจุดเดิมจนขาวโพลนและกินเฟรม
   - **Clean Shutdown:** ทุก Pool Sprite, Pooled Graphics, Handle Timer, และ EventBus Listener ต้องถูก track ใน `SceneDisposalBag` และทำลายเกลี้ยงใน `'shutdown'` (`ΔListeners === 0` บน Soak Test)
3. **WCAG 2.3.1 Non-Stacking Global Flash Governor (`src/systems/FxSafety.ts`):**
   - ขยาย `FlashGovernor` จาก instance เฉพาะฉากใน `XRayRoomScene.ts:30` เป็น **Shared Session Governor** ที่ `FxManager` ทุกตัวปรึกษา:
     - **Hard Cap:** `<= 3` Flash Events (`flashClass === 'strobe-guarded'`) ในหน้าต่างเลื่อน `1,000 ms` **รวมทุกเอฟเฟกต์ที่เล่นพร้อมกัน** (เช่น Player Crit + Boss Nova + X-Ray Flash ห้ามรวมกันเกิน 3 ครั้ง/วินาที!)
     - **Non-Stacking Luminance Lock:** ถ้ามี Active White/Bright Flash ทำงานอยู่แล้ว (`activeFlashUntilMs > nowMs`) คำขอ `strobe-guarded` ถัดไปจะถูก **Downgrade เป็น `soft` (alpha <= `0.25`, no white full-fill)** หรือ `skip` ทันที เพื่อไม่ให้ความสว่างสะสมเกิน `10%` relative luminance threshold
     - **Reduced Motion Compliance:** เมื่อ `gameStore.getProfile().settings.reducedMotion === true` -> (1) ปิด Camera Shake = `0`, (2) ปิด Hit-Stop = `0`, (3) บังคับใช้ `reducedMotionMode` (`static_fade` / `low_alpha` `<= 0.18` alpha ตาม `resolveSafeFlashParams`), และ (4) Drop FX ระดับ `low` ทั้งหมด
4. **Dev & Test Hooks (`VITE_TEST_HOOKS=1` Only):**
   - ขยาย `window.__RTPIXEL__` (`src/core/devHooks.ts`, ถูก strip ออกจาก Production Build เหมือนเดิม) เพิ่ม:
     - `getFxStats()`: คืน `{ activeSprites, activeTelegraphs, activeBeams, poolCapacity, dedupedCount, evictedCount, flashesAllowed, flashesRejected, loadedGroups, reducedMotion }`
     - `triggerFxTest(fxId, x, y)`: ยิง `fxId` ผ่าน `FxManager` เพื่อทดสอบ E2E Screenshot, Depth Order และ Flash Governor Overflow ใน Playwright ได้แบบ Deterministic

---

## 9. Rollout Plan (Batches 1–3) & Art Review Gate (`§14.10–14.11`)

### 9.1 3-Batch Rollout Schedule
| Batch | Scope & Target Files (Planned) | Dependencies | Gate & Acceptance Criteria |
|---|---|---|---|
| **Batch 1: Core Infrastructure + `scatter_crypt` MVP + Common/X-Ray Skills** | - ขยาย `FxManager.ts` + `FxSafety.ts` + `EventBus.ts` + `ManifestLoader.ts` (Group Preload/Evict) + `devHooks.ts`<br>- ติดตั้ง `FxManager` ใน `DungeonScene.ts`, แก้ Coordinate Bug, เลิก `setRotation` / Fractional Scale (`0.52`, `0.55`, `0.65`, `0.75`)<br>- Bake & Pack `fx-core-ui` (แก้ไข `fx-confetti` / `fx-quest-complete` / `fx-level-up`), `fx-combat-common`, `fx-crypt-pack` (ครบผู้เล่น + 7 สกิล Common/X-Ray + `scatter_crypt` Mobs/Boss)<br>- อัปเดต `THIRD_PARTY_NOTICES.md` & `ASSET_CATALOG.md` | อนุมัติ Spec จาก `NEXT_PIXELFX_COMBAT_PLAN.md` + `NEXT_SKILL_ROUTING.md` (`#5`) | `npm run check` ผ่าน 100%; Playwright E2E `dungeon.scatter_crypt` 5 Viewports (`0` console/page/404 errors); `getFxStats().flashesRejected` ป้องกัน >3 flashes/s สำเร็จ; `0` dummy/non-palette px |
| **Batch 2: CT (`helix_vortex`) & MRI (`tesla_quench`) Modality Combat FX** | - Bake & Pack `fx-ct-pack` (`5` CT skill FX + `extravasation_ooze` + `dr_dose_creep`) และ `fx-mri-pack` (`3` MRI skill FX + `ferro_imp` + `tesla_poltergeist`)<br>- เปิดใช้ Status Loop `Tween-Bbox` (`chilled`, `sar_burn`) แทน `pixelfx` actor-recolor<br>- ผูก Lazy-Load & Unload เมื่อสลับ Ward | Batch 1 ผ่าน Gate + แผนที่/มอนสเตอร์ Batch 2 พร้อม | Atlas ต่อ Pack <= `2048×1024`; Soak test สลับเข้า-ออก 2 ดันเจี้ยน Heap คงที่ `< 35 MB` (`ΔListeners === 0`) |
| **Batch 3: RT (`bunker_isocenter`) & PET/NucMed (`isotope_vault`) + Final Polish** | - Bake & Pack `fx-rt-pack` (`mlc_strike`, `tungsten_wall`, `isocenter_pillar`, `linac.arc_sweep`) และ `fx-nuc-pack` (`spill_cleanse`, `gamma_511_beam`, `contaminated` bbox overlay)<br>- ปรับแต่ง `Reduced Motion` E2E + Final Atlas Compression | Batch 2 ผ่าน Gate | ครบทั้ง `27` Active Skills + `5` Dungeons; `totalBytes < 20 MB` (`maxTotalBytes`); ผ่าน Review Gate 4 ขั้นครบทุกด่าน |

### 9.2 Strict Art Review Gate (`radtech-pixel-art-direction`)
ทุก Batch ต้องผ่าน **4 ด่านตรวจสอบ** ก่อน Merge:
1. **Static Automated Gate (`tools/`):** ตรวจทุกไฟล์ PNG ใน `public/assets/fx-*.png` ว่า (a) สีทึบตรงกับ `51` สีใน `art/palette/radtech.palette.json` 100%, (b) ขนาด Atlas `<= 2048×2048 px`, (c) ไม่มี Frame ใดมี Silhouette ของ `HERO`/`HERO2` (`pixelfx` dummy) ปนเปื้อน, (d) ไม่มีไฟล์ Font ใดจาก `pixelfx/gallery/fonts/`, และ (e) Peak frame luminance transitions ไม่เกิน `3` ครั้ง/`1000 ms`
2. **Visual Contact Sheet Gate (`1× / 4×`):** ตรวจ PNG Contact Sheet ทุกตัวใน `art/review/` ด้วยตา/ภาพจริง ยืนยันขอบพิกเซลคม, ไม่มี checkerboard smoke, ไม่ถูก crop ขอบกรอบ canvas, และ One-shot จบว่างเปล่าที่เฟรมสุดท้าย
3. **In-Engine Phaser Gate (5 Viewports + Reduced Motion):** รันบน `vite preview` โหมด `Phaser.CANVAS` ที่ `1920×1080`, `1366×768`, `1280×720`, `844×390` (Mobile Pool = `8`), `390×844` (Rotate Prompt) ยืนยัน FX ตรงจุดศูนย์กลางตัวละคร/บอส, ไม่ซ้อนบัง `DungeonOverlayView` (`#bug.ux.01`), ไม่มี `ReferenceError`/404, และโหมด `Reduced Motion` ปิด shake/strobe ครบ
4. **Legal & Documentation Gate:** อัปเดต `THIRD_PARTY_NOTICES.md` (รวม Font Exclusion Warning), `ASSET_CATALOG.md`, และลิงก์ Manifest Key ใน `src/data/assets.manifest.json` ครบก่อน Commit

---

## 10. Skill Usage Log (`§8.4`)

| Date | Skill Name | Files / Sources Inspected | Commands Executed (Read-only / Preview) | Output Produced | Limitations / Notes |
|---|---|---|---|---|---|
| `2026-11-29` | `pixelfx` (`C:\Users\phumshop\.gemini\config\skills\pixelfx\SKILL.md`, identical to `~/.codex/skills/pixelfx/SKILL.md`; `v0.3.1`) | Read `SKILL.md` (`158` lines), `../pixelfx-workbench/` `package.json`, `LICENSE`, `NOTICE.md`, `gallery/fonts/NOTICE.md`, `docs/AUTHORING.md`, all `13` `.mjs` tool scripts (`tools/*.mjs`, `tools/lib/*.mjs`), `src/core/{index,color,act,fx,actor}.js`, plus effect sources (`arcane/arcane-beam.js`, `melee/thrust.js`, `scifi/force-field.js`, `holy/heal.js`, `holy/heal-aoe.js`, `holy/holy-pillar.js`, `holy/divine-shield.js`, `impacts/shield-block.js`, `ice/frost-nova.js`, `lightning/zap-hit.js`, `lightning/chain-lightning.js`, `lightning/electrified.js`, `scifi/emp-blast.js`, `arcane/rune-circle.js`, `pickups/chest-open.js`, `status/{haste,poisoned,stunned}.js`) | `git clone https://github.com/patch-gg/pixelfx ../pixelfx-workbench` (pinned `5294518ce7c72e48b6100a744596e0acf57f2826`); `node tools/list.mjs` (`244` effects); `node tools/check.mjs` (`31` effects: `31 pass`, `0 fail`, `2` slow warns); `node tools/act.mjs` (`5` acting strips); `node tools/render.mjs` (`10` effects -> `16` media files); `actTiming()` JSON dump (`38` effects) | `docs/next/combat/fx-preview/` (`16` PNG/GIFs, `4,103,891` bytes + `README.md`) and `docs/NEXT_PIXELFX_COMBAT_PLAN.md` | Claude plugin `pixelfx@pixelfx` is NOT installed (`~/.claude/plugins/` absent); `scifi/emp-blast` frames `38–45` strobe defect flagged for removal before Batch 1 bake; `actor: 2` recolor effects (`holy/heal`, `status/poisoned`, etc.) bake `HERO2` dummy even with `--no-actor` |
| `2026-11-29` | `radtech-pixel-art-direction` (`.agents/skills/radtech-pixel-art-direction/SKILL.md`) | Read `SKILL.md`, `ART_DIRECTION.md`, `docs/ART_BIBLE.md`, `ASSET_CATALOG.md`, `THIRD_PARTY_NOTICES.md`, `art/palette/radtech.palette.json` (`51` tokens), `src/data/{assets.manifest.json,skills.json,dungeons.json}`, `public/assets/{pixelfx-*.json,dungeon-crypt.json}`, `src/ui/{FxManager.ts,XRayHudView.ts,ChestXrayPreview.ts,modals/DungeonOverlayView.ts}`, `src/systems/{FxSafety.ts,DungeonSystem.ts,HotbarSystem.ts,SkillTreeSystem.ts}`, `src/scenes/{DungeonScene.ts,UIScene.ts,XRayRoomScene.ts,PreloadScene.ts,hospital/HospitalWorldProps.ts,HospitalWorldScene.ts}`, `src/core/{EventBus.ts,ManifestLoader.ts,devHooks.ts,AudioManager.ts,GameStore.ts}`, `src/main.ts`, `docs/{NEXT_PIXELFX_PLAN.md,NEXT_DUNGEON_DESIGN.md,NEXT_TECHNICAL_ARCHITECTURE.md}` | Inspected all `16` generated `contact.png` & `anim.gif` files and `5` `act.mjs` PNG strips via `read_file`; read-only PowerShell inventory of `public/assets/pixelfx-*` sizes & `skills.json` `27` active skills | Art Lock rules, `<= 2048×2048` Atlas/VRAM budget, Segmented Beam & Alpha/Bbox specs, and 4-Gate Review Plan inside `docs/NEXT_PIXELFX_COMBAT_PLAN.md` | Read-only planning pass only; no `src/`, `public/`, `tools/`, `art/`, or existing `docs/*.md` modified |
