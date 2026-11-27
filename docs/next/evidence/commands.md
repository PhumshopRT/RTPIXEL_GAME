# Command & Tool Verification Evidence Log (`docs/next/evidence/commands.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> เอกสารนี้บันทึกเฉพาะผลคำสั่งที่รันจริงใน workspace ณ commit `c950c8a` ตามกฎข้อ 1.2 (ห้ามสร้างผลลัพธ์เท็จ) — สำหรับผล Playwright baseline + soak test 5 นาที ดูเพิ่มเติมใน [playtest-baseline.json](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/evidence/playtest-baseline.json) และคำตอบจาก Live JEV System One ใน [jev-decisions-raw.json](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/next/evidence/jev-decisions-raw.json)

## 1. Git & Remote Audit
| Check | Result | Notes |
|---|---|---|
| Active Branch | `plan/mmorpg-next` | Branched from `main` @ `c950c8a` (`PhumshopRT/RTPIXEL_GAME` v2) |
| Remote `phumshop` | Match `c950c8a` (`gh-pages` HTTP `200`) | Deployed v2 build `9a4800efe2e6981bf92686a852ed6da4708e9695` (`2026-11-27T15:48:22Z`) |
| Remote `origin` (`masterphum07-web`) | Older v1 @ `01efe14` (`gh-pages` HTTP `200`) | Deployed v1 build `5a72e26dfedb529c7e5aa7c48652ed0519e11bd7` (`2026-11-25T00:41:07Z`) |
| Pre-existing untracked files | `.agents/skills/*` (15 newly installed skills) + `skills-lock.json` | อยู่นอก write fence ของ Blueprint นี้ — ห้าม commit ลง `plan/mmorpg-next` |

## 2. Standard Verification Gates
| Command | Exit Code | Key Output Observed |
|---|---|---|
| `npm run check` (`typecheck + lint + test + validate:data + validate:maps + build`) | `0` | `tsc --noEmit` PASS; `eslint .` PASS; `vitest run`: `6` files / `23 passed` (`480ms`); `validate:data OK (20 assets, 2551.6 KB, 16 skills, 5 quests, 5 lessons, 10 achievements)`; `validate:maps OK (42x26 tiles @ 16px, 11 objects, 816 reachable tiles)`; `vite build` `dist/assets/index-y_SUm7c8.js 1,388.95 kB \| gzip: 375.79 kB` (warning > 500 kB chunk) |
| `npm run format:check` (`prettier --check`) | `1` (FAIL) | `Code style issues found in 27 files.` (Tech debt P2 — ไม่แก้ไขในรอบ Planning) |
| `npm run e2e` (`@playwright/test`) | `0` | `18 passed` (`45.4s`, `6` workers) |

## 3. Asset Inventory & Pixel Measurements (`public/assets/`)
- **Total `public/assets/` footprint:** `2,612,828 B` (`2,443,811 B` referenced by `src/data/assets.manifest.json`, `~169,017 B` orphaned legacy v1 files unreferenced in manifest).
- **Orphaned v1 files observed:** `hospital-world.png` (`1024x576`, `17,064 B`), `hospital-people.png` (`2048x1152`, `70,102 B`), `hospital-props.png` (`384x160`, `3,177 B`), `hospital-campus.png` (`512x158`, `5,320 B`), `mentor-portrait.png` (`96x96`, `1,211 B`), `student-portrait.png` (`96x96`, `1,174 B`), `portrait-student.png` (`64x64`, `3,279 B`), `portrait-student-coat.png` (`64x64`, `2,085 B`), SVG/backup copies if present under `assets/`.
- **Sprite & UI Sheet Dimensions (PIL Verified):**
  - `hospital-tiles.png`: `252x18` RGBA (`742 B`), `16x16` extruded tiles (`stride=18`, `margin=1`, `spacing=2`), `26` colors
  - `hospital-chars.png`: `512x336` RGBA (`38,465 B`), `32x48` cells (7 roles × 16 frames), `101` colors
  - `portraits-cast.png`: `256x320` RGBA (`13,591 B`), `64x64` × 5 roles × 4 exprs, `47` colors
  - `xray-room-walls.png`: `640x360` RGBA (`4,901 B`)
  - `xray-equipment.png`: `512x200` RGBA (`2,705 B`)
  - `xray-actors-strip.png`: `384x64` RGBA (`9,325 B`), `8` static frames × `48x64`
  - `xray-chest-layers.png`: `512x746` RGBA (`40,692 B`)
  - `ui-atlas.png`: `256x128` RGBA (`1,971 B`), `22` colors
- **Preloaded PixelFX Sheets (`pixelfx-*.json` @ `33ms`/frame ≈ `30.3 fps`):**
  - `pixelfx-confetti`: `103 frames`, `1800x1680` (`200x140` frame, `343,634 B`) — *Unused at runtime*
  - `pixelfx-exclamation`: `43 frames`, `672x624` (`84x104` frame, `48,160 B`) — *Anim created, never attached*
  - `pixelfx-fountain`: `60 frames`, `960x832` (`120x104` frame, `439,583 B`) — *Active*
  - `pixelfx-gold-sparkle`: `42 frames`, `784x648` (`112x108` frame, `91,390 B`) — *Active*
  - `pixelfx-heart-lost`: `46 frames`, `672x616` (`96x88` frame, `73,282 B`) — *Active*
  - `pixelfx-level-up`: `97 frames`, `1584x1518` (`176x138` frame, `726,664 B`) — *Active*
  - `pixelfx-quest-complete`: `79 frames`, `1224x1288` (`204x92` frame, `230,973 B`) — *Unused at runtime*
  - `pixelfx-scanner`: `96 frames`, `1008x858` (`112x78` frame, `77,375 B`) — *Active*
  - `pixelfx-xray-acquisition`: `42 frames`, `784x648` (`112x108` frame, `85,246 B`) — *Unused at runtime*

## 4. Art Pipeline Capability Check (`forge_doctor.py` & `pixelfx`)
- `generate2dmedia/scripts/forge_doctor.py`: Python `3.11.9`, NumPy `2.4.6`, Pillow `12.2.0`, FFmpeg `9.0.2`, `scipy = missing`, `resvg-py = missing`. Paid image/video API keys (`OPENAI/GEMINI/XAI/BYTEPLUS/FAL`) = `none`, `codex/grok CLI = missing` → zero-cost fallback route = **`codeart2d` / `astra-pixel-art` / existing Python PIL pipeline + `pixelfx` JS runtime**.
- `pixelfx/docs/CATALOG.md`: `244` ready-to-render deterministic pixel effects across `21` categories, renderable locally at zero API cost via `node tools/render.mjs`.
