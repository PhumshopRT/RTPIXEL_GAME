# RADTECH PIXEL — Combat PixelFX Previews (`NOT RUNTIME ASSETS`)

> [!CAUTION]
> **NOT RUNTIME ASSETS — DO NOT IMPORT INTO `src/` OR COPY INTO `public/assets/`.**
> ไฟล์ทั้งหมดใน `docs/next/combat/fx-preview/` เป็นภาพตัวอย่างสำหรับตรวจคุณภาพงานศิลป์, โทนสีจาก `art/palette/radtech.palette.json`, และจังหวะแอนิเมชันระหว่างการวางแผนเท่านั้น (มีพื้นหลังกำแพง/ตาราง preview จาก `pixelfx` ติดมาด้วย และยังไม่ได้จัด Pack ลง Sprite Atlas ของเกม)

- **แหล่งต้นทาง (`pixelfx-workbench`):** `https://github.com/patch-gg/pixelfx` (คลอนไว้ภายนอก repo ที่ `../pixelfx-workbench`, `package.json` `version: 0.3.1`, **zero `npm install` needed** สำหรับ CLI `.mjs`)
- **Pinned Commit SHA:** `5294518ce7c72e48b6100a744596e0acf57f2826` (`Link pixelfx's page on Patch (#13)`)
- **จำนวนไฟล์ Preview:** `16` ไฟล์ภาพ/แอนิเมชัน (`10` `contact.png` + `6` `anim.gif`) + `1` `README.md` = **`17` ไฟล์** (อยู่ในเกณฑ์ `15–18` ไฟล์)
- **ขนาดรวมไฟล์ภาพ:** `4,103,891 bytes` (~`3.91 MiB` / `4.10 MB` — ต่ำกว่าเพดาน `10 MB`)
- **เอกสารแผนหลัก:** [NEXT_PIXELFX_COMBAT_PLAN.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_PIXELFX_COMBAT_PLAN.md)

---

## ตารางไฟล์ Preview ทั้งหมด (`16` Media Files)

| Preview File (relative to `docs/next/combat/fx-preview/`) | `effectId` | Native Size / Frames / FPS / Type | Tested Palette Ramp (`radtech.palette.json` hexes) | Size (bytes) | Visual Inspection Notes (`read_file`) |
|---|---|---|---|---:|---|
| `arcane/arcane-beam/contact.png` | `arcane/arcane-beam` | `264×100` / `36f` / `30fps` / `LOOP` | Cyan-Ice: `#141A33`, `#1A4096`, `#2566D4`, `#5FB5FF`, `#88C8FF`, `#D9FBFF`, `#FFFFFF` | `184,342` | `--no-actor` สะอาด 0 dummy px; แกนลำแสงขาว + ริ้วไซอันคมชัด (`check.mjs` warn `5.1 ms/f` CPU -> ต้องใช้ baked sheet) |
| `arcane/arcane-beam/anim.gif` | `arcane/arcane-beam` | `528×200` (`--scale 2`, `1 loop`) | Cyan-Ice (ชุดเดียวกับด้านบน) | `443,154` | ลูปเนียน ไม่มีรอยต่อสำหรับบีบเป็น Segmented Start/Mid/End Beam |
| `melee/thrust/contact.png` | `melee/thrust` | `196×76` / `24f` / `30fps` / `ONE-SHOT` | Amber-Gold: `#141A33`, `#422723`, `#E88E1F`, `#FFC94A`, `#FFF0A6`, `#FFFFFF` | `34,741` | `--no-actor` สะอาด 0 dummy px; เส้น speed lines + ดาว 4 แฉกคมมาก เหมาะกับ `Scapula Strike` (`0.75s`, จบว่าง 100%) |
| `melee/thrust/anim.gif` | `melee/thrust` | `392×152` (`--scale 2`) | Amber-Gold | `58,606` | พุ่งเร็ว-สลายสะอาดใน `0.75s` เข้าจังหวะ `hit-stop` `0.12s` |
| `scifi/force-field/contact.png` | `scifi/force-field` | `184×104` / `72f` / `30fps` / `LOOP` | Shield Cyan + Gold Sparks: `#141A33`, `#10214E`, `#1B3675`, `#2566D4`, `#5FB5FF`, `#88C8FF`, `#D9FBFF`, `#FFFFFF` + `sparks` `#FFC94A`/`#FFF0A6`/`#E88E1F`/`#EF4D65` | `177,887` | `--no-actor` สะอาด 0 dummy px; โดมหกเหลี่ยมโปร่งอ่านง่ายทับตัวละคร `32×48` ได้โดยไม่บัง |
| `scifi/force-field/anim.gif` | `scifi/force-field` | `368×208` (`--scale 2`, `1 loop`) | Shield Cyan + Gold Sparks | `467,342` | ประกายกระสุนกระทบผิวโดมสวยมาก สำหรับ production แยกเวอร์ชัน idle loop (`no-hit`) กับ impact ring |
| `holy/heal-aoe/contact.png` | `holy/heal-aoe` | `256×136` / `88f` / `30fps` / `ONE-SHOT` | Safe Green: `#141A33`, `#276B3E`, `#317D47`, `#4AA04F`, `#4CE08A`, `#84D96A`, `#D9FBFF`, `#FFFFFF` | `137,758` | ไม่มี `actor`; วงแหวนสีเขียว `#4CE08A` พร้อมเครื่องหมาย `+` ลอยชัด จบว่าง 100% ที่ `2.90s` |
| `holy/heal-aoe/anim.gif` | `holy/heal-aoe` | `512×272` (`--scale 2`) | Safe Green | `821,259` | คลื่นพื้นอ่านง่าย ใช้ร่วมกับ `Calming Wave` / `Osmolarity Purge` / `Spill Cleanse` |
| `scifi/emp-blast/contact.png` | `scifi/emp-blast` | `152×116` / `97f` / `30fps` / `ONE-SHOT` | Alert Red + Gold Fringe: `#141A33`, `#243056`, `#EF4D65`, `#F48D96`, `#FFC94A`, `#FFF0A6`, `#FFFFFF` + `fringe:#FFC94A` | `65,668` | **ข้อสังเกตสำคัญ:** เฟรม `38–45` (`1.27s–1.50s`) มีช่วง `STROBE` ตัดโดมหายสลับเฟรม (`emp-blast.js:35`) -> ใน Production ต้องตัด/ปรับ smooth strobe ออกเพื่อผ่าน **WCAG 2.3.1 (`≤3 flashes/s`)**! |
| `scifi/emp-blast/anim.gif` | `scifi/emp-blast` | `304×232` (`--scale 2`) | Alert Red + Gold Fringe | `403,395` | โดม scanline อ่านชัดเจนเมื่อทำ Ramp สีแดง `#EF4D65` + ทอง `#FFC94A` |
| `pickups/chest-open/contact.png` | `pickups/chest-open` | `176×112` / `139f` / `30fps` / `ONE-SHOT` | Amber-Gold: `#141A33`, `#422723`, `#E88E1F`, `#FFC94A`, `#FFF0A6`, `#FFFFFF` | `98,369` | หีบ+เหรียญ+อัญมณี (`4.6s`, `139f`) ในการ export จริงให้ใช้ `20fps` หรือตัดช่วงท้ายหลัง `3.4s` เพื่อลด VRAM |
| `pickups/chest-open/anim.gif` | `pickups/chest-open` | `352×224` (`--scale 2`) | Amber-Gold | `729,406` | การสั่นของหีบก่อนเปิด (`0.1s–0.8s`) + แสงพุ่งรับกับ Loot Debrief ได้ดี |
| `ice/frost-nova/contact.png` | `ice/frost-nova` | `288×192` / `103f` / `30fps` / `ONE-SHOT` | Cryo Ice: `#141A33`, `#1A4096`, `#2587D1`, `#5FB5FF`, `#88C8FF`, `#D9FBFF`, `#FFFFFF` | `158,495` | `--no-actor` สะอาด 0 dummy px; ผลึกน้ำแข็ง 3 ชั้นชัดมาก ต้อง **Trim ขอบใส** จาก `288×192` เหลือ ~`224×128` ตอน bake atlas |
| `lightning/zap-hit/contact.png` | `lightning/zap-hit` | `144×112` / `28f` / `30fps` / `ONE-SHOT` | Cyan-Ice: `#141A33`, `#1A4096`, `#2566D4`, `#5FB5FF`, `#88C8FF`, `#D9FBFF`, `#FFFFFF` | `63,118` | ไม่มี `actor`; รอยสายฟ้า Lichtenberg คมมาก `0.9s` จบว่าง 100% เหมาะกับ `MRI Larmor RF` |
| `arcane/rune-circle/contact.png` | `arcane/rune-circle` | `136×100` / `120f` / `30fps` / `LOOP` | Alert Red + Gold: `#141A33`, `#243056`, `#EF4D65`, `#F48D96`, `#FFC94A`, `#FFF0A6`, `#FFFFFF` | `185,388` | วงเวทพื้นเอียง perspective ตรงมุม 3/4 ของเกม (`check.mjs` warn `5.9 ms/f` CPU -> ต้อง baked sheet หรือ Phaser Graphics) |
| `status/stunned/contact.png` | `status/stunned` | `60×64` / `60f` / `30fps` / `LOOP` | Stun Gold: `#141A33`, `#6E4332`, `#E88E1F`, `#FFC94A`, `#FFF0A6`, `#FFFFFF` | `74,963` | `--no-actor` สะอาด 0 dummy px เพราะ `status/stunned.js` วาดเฉพาะดาว+นกรอบหัว ไม่วาด `o.actor.pixels` (ใช้เป็น reference ของ `alpha/bbox` status loop ที่ปลอดภัย) |

---

## Acting Strip Inspection (`../pixelfx-workbench/records/act/`, นอก Repo)

ตรวจ Acting Timing ด้วย `node tools/act.mjs` (แสดงผล 12 fps ต่อเนื่องพร้อม stock mannequin เพื่อเทียบ `windup` / `contact freeze` / `recovery` เท่านั้น — **ไม่ได้คัดลอกเข้า repo เกม**):
- `arcane/arcane-beam` (`37 steps`): `windup = 0.62s` (`PULL`), `release = 0.00s` (`AIM` snap), `hits = [0.10s, 0.70s]` (`push 0.5`)
- `melee/thrust` (`19 steps`): `windup = 0.46s` (`BACK`), `release = 0.00s` (`LUNGE` + `ghost: 1`), `hit = 0.07s` (`freeze 0.12s`, `shake 0.14s amp 2`), `recovery` ถึง `0.70s`
- `scifi/force-field` (`55 steps`): `windup = 0s`, `hits = [0.42s freeze 0.07s, 1.50s freeze 0.03s]`
- `ice/frost-nova` (`49 steps`): `windup = 0.34s`, `slam = 0.42s` (`freeze 0.10s`, `shake 0.26s amp 2`), `target freeze = 0.66s` (`skin: "ice"`), thaw `2.90s`
- `impacts/shield-block` (`22 steps`): `windup = 0.36s`, `block = 0.005s` (`freeze 0.09s`, `shake 0.20s amp 2`)

---

## คำสั่งที่ใช้รันจริง (`PowerShell` จาก root repo `c:\Users\phumshop\Desktop\เว้ปอ่านหนังสือ`)

- **Pinned `pixelfx` commit:** `5294518ce7c72e48b6100a744596e0acf57f2826`

```powershell
$out = (Resolve-Path docs\next\combat).Path + "\fx-preview"
New-Item -ItemType Directory -Force -Path $out | Out-Null
Push-Location ..\pixelfx-workbench

function Esc([string]$s) { return $s.Replace('"', '\"') }

$cyanRamp = Esc '{"palette":["#141A33","#1A4096","#2566D4","#5FB5FF","#88C8FF","#D9FBFF","#FFFFFF"]}'
$goldRamp = Esc '{"palette":["#141A33","#422723","#E88E1F","#FFC94A","#FFF0A6","#FFFFFF"]}'
$shieldRamp = Esc '{"palette":["#141A33","#10214E","#1B3675","#2566D4","#5FB5FF","#88C8FF","#D9FBFF","#FFFFFF"],"sparks":["#FFC94A","#FFF0A6","#E88E1F","#EF4D65"]}'
$healRamp = Esc '{"palette":["#141A33","#276B3E","#317D47","#4AA04F","#4CE08A","#84D96A","#D9FBFF","#FFFFFF"]}'
$alertRamp = Esc '{"palette":["#141A33","#243056","#EF4D65","#F48D96","#FFC94A","#FFF0A6","#FFFFFF"],"fringe":"#FFC94A"}'
$chestRamp = Esc '{"palette":["#141A33","#422723","#E88E1F","#FFC94A","#FFF0A6","#FFFFFF"]}'
$iceRamp = Esc '{"palette":["#141A33","#1A4096","#2587D1","#5FB5FF","#88C8FF","#D9FBFF","#FFFFFF"]}'
$stunRamp = Esc '{"palette":["#141A33","#6E4332","#E88E1F","#FFC94A","#FFF0A6","#FFFFFF"]}'

node tools/render.mjs arcane/arcane-beam --no-actor --gif --scale 2 --loops 1 --opts $cyanRamp --out $out
node tools/render.mjs melee/thrust --no-actor --gif --scale 2 --opts $goldRamp --out $out
node tools/render.mjs scifi/force-field --no-actor --gif --scale 2 --loops 1 --opts $shieldRamp --out $out
node tools/render.mjs holy/heal-aoe --gif --scale 2 --opts $healRamp --out $out
node tools/render.mjs scifi/emp-blast --gif --scale 2 --opts $alertRamp --out $out
node tools/render.mjs pickups/chest-open --gif --scale 2 --opts $chestRamp --out $out
node tools/render.mjs ice/frost-nova --no-actor --opts $iceRamp --out $out
node tools/render.mjs lightning/zap-hit --opts $cyanRamp --out $out
node tools/render.mjs arcane/rune-circle --opts $alertRamp --out $out
node tools/render.mjs status/stunned --no-actor --opts $stunRamp --out $out

# Validation & Act timing (output stored strictly inside ../pixelfx-workbench)
node tools/check.mjs arcane/arcane-beam arcane/rune-circle melee/thrust melee/sword-slash melee/heavy-cleave impacts/hit-spark impacts/crit-hit impacts/shield-block impacts/parry holy/heal-aoe holy/holy-pillar holy/divine-shield ice/frost-nova lightning/zap-hit lightning/chain-lightning lightning/electrified scifi/force-field scifi/emp-blast scifi/teleporter-pad scifi/glitch nature/healing-bloom nature/toxic-puddle pickups/chest-open pickups/loot-beam spawn/spawn-portal spawn/poof status/haste status/stunned status/frozen ui/crit-number ui/combo-counter
node tools/act.mjs arcane/arcane-beam
node tools/act.mjs melee/thrust
node tools/act.mjs scifi/force-field
node tools/act.mjs ice/frost-nova
node tools/act.mjs impacts/shield-block
Pop-Location
```
