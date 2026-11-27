# RADTECH PIXEL — Patient Positioning & Modular Character Rig Blueprint (`docs/NEXT_PATIENT_POSITIONING.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!IMPORTANT]
> **Art Identity Lock & Scientific Grounding:** ตัวละครผู้ป่วยและผู้เล่นยังคงสัดส่วน Chibi 2.5–3 หัว และใช้สีจานสี 52 เฉดจาก `art/palette/radtech.palette.json` (`#141A33` outline 1px) และค่าท่าทางอ้างอิงจาก *Bontrager’s 11th ed.* (`src.pos.bontrager-11`) — หากมีตัวแปร Pediatric / Trauma ให้รอผลตรวจใน `cr.pos.01` & `cr.pos.02` ก่อนนำลง Content จริง

## สรุป (Executive Summary)
- แก้ปัญหาคอขวดสำคัญของ codebase ปัจจุบัน: `xray-actors-strip.png` (`384×64`, `8` เฟรมสำเร็จรูป) ไม่สามารถหมุนข้อต่อต่อเนื่องหรือเปลี่ยนท่าเป็น Chest Lateral, Skull Caldwell `15° caudad`, C-Spine Lateral หรือ Extremities Tabletop ได้
- วิเคราะห์เปรียบเทียบ **3 แนวทาง Rig** (**Selected: Option A — Modular Pixel Sub-Sprite Rig + Discrete Nearest-Neighbor Cache** ตามผล JEV `dec.02`, เทียบกับ Option B Spine 2D และ Option C Pre-Rotated RenderTexture Bank) พร้อมแผน **Phase 1 Technical Spike (2 วัน)** เพื่อลดความเสี่ยงเนื่องจาก JEV ให้ confidence `0.37` (`0.58 vs 0.40`)
- นิยามโครงสร้างกระดูก **14 Joints (`Hierarchy`, `Pivot`, `ROM min/max`, `Z-Index`, `Landmarks`)** + ระบบจัดท่าแบบ Hybrid (Drag Handles, Angle Stepper `±2°`, Snap Button จาก Skill `dec.10`) รองรับทั้ง **Mouse (Desktop)** และ **Touch (Landscape Mobile `844×390`)**
- กำหนด `PoseSpec` Schema (`src/data/poses/*.json`), เชื่อมต่อตรงกับ `ExposureModel.ts`, เริ่มต้น **6 Core Projections** ใน v1 (`dec.19`) ก่อนขยายครบ **24+ ท่า** และประเมินงบศิลปะ **\$0 (Procedural PIL/Pixel + Human Touchup)** เทียบ Paid API

## สมมติฐาน (Assumptions)
1. ห้องตรวจเอกซเรย์จำลอง (`XRayRoomScene`) ใช้ขนาด Base Canvas ของ Bucky/Table Viewport ที่ความละเอียด `48×64` px (เดิม) ขยายเป็น **`64×96` px** ที่ Scale `3x`–`4x` (`192×288` ถึง `256×384` logical pixels บนหน้าจอ `1280×720`) เพื่อให้เห็นเส้น **OML / IOML / MSP / T7 / C4 / Iliac Crest** ชัดขึ้นโดยไม่แตกพิกเซล
2. โครงการไม่ซื้อ License `Spine 2D Pro (\$449)` (`src.tech.spine`) เพราะผิดหลัก Non-smooth Sub-pixel Rotation บน Pixel Art
3. มุมหมุนข้อต่อจะถูก Quantize เป็นขั้นละ **`5°` (หรือ `2°` เมื่ออัปสกิล `pos-rotation-snap`)** และ Render ด้วย Nearest-Neighbor Integer Matrix เพื่อป้องกัน Jaggies/Mixed-resolution Pixels

## การตัดสินใจหลักที่เกี่ยวข้อง
อ้างอิง [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md): `dec.02` (`modular_layered_pixel_rig`), `dec.07` (Cases 2–5 upgrade), `dec.19` (6 core MVP projections).

---

## 1. Rig Architecture Comparison (3 Approaches)

| Criterion | **(A) Layered Modular Pixel Sprite Rig [SELECTED]** | **(B) Spine 2D Skeletal Mesh** | **(C) Full Pre-Rendered Angle Sheet Bank** |
|---|---|---|---|
| **Art Identity Fit (`16-bit Pixel Lock`)** | **High** (หมุน sub-part ที่ integer/snapped grid หรือ baked quantized LUT ตาม Art Bible; outline `#141A33` คม) | **Low–Medium** (Mesh deform & bilinear interpolation ทำลายความคม 1px outline และผสม sub-pixel บน Canvas) | **Exact (100%)** แต่บวมหนัก |
| **Angle Freedom (0°–45° Oblique / 15° Caudad)** | **Continuous (Step `2°/5°`)** ไม่จำกัดจำนวนท่า | Continuous (แต่ปะทะ Pixel Art Lock) | **Discrete Only** (ต้องวาดแยกทีละท่า: 10 ท่า × 8 มุม = sprite มหาศาล) |
| **Phaser 3.90 + Canvas Compatibility** | **Native Phaser Container + Integer `RenderTexture` / Sub-Sprites** (รันได้ทั้ง WebGL & Canvas; Headless Node test math ได้) | ต้องลง `spine-phaser-v3` (~180 KB extra); Canvas mode ไม่รองรับ Mesh/Tint | Native Atlas ธรรมดา |
| **Licensing / Dollar Cost** | **\$0** (MIT/In-house TypeScript + PIL scripts) | **\$99 Essential** / **\$449 Pro** (ต้องใช้ Pro เพื่อ IK!) / **\$2,499/yr Enterprise** (`src.tech.spine`) | **\$0** Code / สูงด้านเวลาวาดรูป |
| **Why Chosen / Why Spike Required** | ชนะผล JEV (`dec.02`: `p=0.58`) เพราะคุ้มระยะยาว **แต่ต้องทำ Spike 2 วัน** วัดว่า Pixel-Rotated Limbs ด้วย nearest-neighbor/cleanPixel() สวยพอหรือไม่ — หากเบลอตรงข้อต่อ จะ Hybrid ใช้ Discrete Quantized Frames เฉพาะมุม `0°/5°/15°/45°/90°` บน Sub-Parts เดียวกัน | ตัดออก (แพง + เบลอพิกเซล) | ใช้เป็น **Fallback / Sub-part LUT** สำหรับแขน/ศีรษะที่เอียงพิเศษ (เช่น Caldwell `-15°`) |

---

## 2. 14-Joint Patient Skeleton Hierarchy, Pivots, ROM & Landmarks

### 2.1 Anatomical Tree & Joint Constraints (View Modes: `PA / AP / LAT / OBL / TABLETOP`)
```
root_pelvis (Hips Center · Ref Anchor)
├── spine_lumbar (L3-L4 Iliac Crest)
│   └── spine_thoracic (T7 Inferior Scapular Angle)
│       ├── neck_cervical (C4 Thyroid Cartilage)
│       │   └── head_skull (EAM · OML · IOML · Nasion · Chin)
│       ├── clavicle_l ── shoulder_l ── elbow_l ── hand_wrist_l
│       └── clavicle_r ── shoulder_r ── elbow_r ── hand_wrist_r
├── hip_l ── knee_l ── ankle_foot_l
└── hip_r ── knee_r ── ankle_foot_r
```

| # | Joint ID | Parent | Local Pivot (`64×96` space) | Default PA Pose (`deg`) | Safe ROM (`[min, max]`) | Z-Order (`PA` / `LAT`) | Clinical Landmarks Attached |
|---:|---|---|---|---:|---|---|---|
| 1 | `root_pelvis` | `null` | `(32, 52)` | `0°` | Yaw `[-45°, +45°]` | `10` / `10` | Iliac Crest (`L3–L4`), ASIS |
| 2 | `spine_lumbar` | `root_pelvis` | `(32, 46)` | `0°` | Tilt `[-15°, +15°]` | `12` / `12` | Lordotic flatten (`AP L-Spine`) |
| 3 | `spine_thoracic` | `spine_lumbar` | `(32, 34)` | `0°` | Rot `[-45°, +45°]`, Lean `[-12°, +12°]` | `14` / `14` | **T7** (`18–20 cm` below C7), MSP |
| 4 | `neck_cervical` | `spine_thoracic` | `(32, 24)` | `0°` | Flex/Ext `[-25°, +25°]` | `16` / `16` | **C4** (Lower Thyroid Cartilage) |
| 5 | `head_skull` | `neck_cervical` | `(32, 16)` | `0°` | Nod/OML `[-30°, +30°]`, Rot `[-90°, +90°]` | `18` / `18` | **OML**, **IOML**, **Nasion**, **EAM**, IPL |
| 6 | `shoulder_l` | `spine_thoracic` | `(24, 28)` | `+8°` | Roll Fwd `[0°, +35°]`, Abd `[0°, +135°]` | `15` / `20` | Acromion, Humeral Head, Scapula |
| 7 | `elbow_l` | `shoulder_l` | `(20, 38)` | `+12°` | Flex `[0°, +140°]` | `15` / `21` | Olecranon, Epicondyles |
| 8 | `hand_wrist_l` | `elbow_l` | `(22, 48)` | `0°` | Pron/Sup `[-90°, +90°]`, Flex `[-45°, +45°]` | `19` / `22` | 3rd MCP (`Hand PA`), Styloid (`Wrist`) |
| 9 | `shoulder_r` | `spine_thoracic` | `(40, 28)` | `-8°` | Roll Fwd `[0°, +35°]`, Abd `[0°, +135°]` | `15` / `6` | R/L Side Orientation Reference |
| 10 | `elbow_r` | `shoulder_r` | `(44, 38)` | `-12°` | Flex `[0°, +140°]` | `15` / `7` | Lateral Forearm |
| 11 | `hand_wrist_r` | `elbow_r` | `(42, 48)` | `0°` | Pron/Sup `[-90°, +90°]` | `19` / `8` | Tabletop Hand/Wrist Focus |
| 12 | `hip_knee_l` | `root_pelvis` | `(28, 56)` | `0°` | Hip/Knee Flex `[0°, +95°]` | `11` / `17` | Femoral Condyles, Patella (`Knee AP`) |
| 13 | `ankle_foot_l` | `hip_knee_l` | `(28, 82)` | `0°` | Int/Ext Rot `[-25°, +25°]` | `11` / `17` | Malleoli (`15–20°` internal mortise) |
| 14 | `hip_knee_r` & `ankle_r` | `root_pelvis` | `(36, 56)` / `(36, 82)` | `0°` | Flex `[0°, +95°]`, Rot `[-25°, +25°]` | `11` / `5` | Bilat Alignment Check |

*(หมายเหตุ: Tube Gantry และ IR/Bucky ยังมีพารามิเตอร์แยก: `tubeAngleDeg ∈ [-30°, +30°]` สำหรับ Caudad(-)/Cephalad(+), `collimationCm { w, h }`, `centeringLandmark`, `markerSide: 'R' | 'L'`, `sidCm`)*

---

## 3. Two-Joint IK, Snapping & Multi-Device Controls (`Mouse + Touch`)

- **Hybrid FK + Analytic 2-Bone IK:**
  - การขยับหัว/ลำตัว/เข่า ใช้ **Constrained FK Slider + Quick Preset Buttons** (`Stand PA`, `True Lateral 90°`, `Supine AP`, `Flexed Knee`)
  - การจับแขนกอด Bucky หรือวางมือ/ศอกบน Tabletop (`Hand PA`, `Chest PA Shoulders Forward`, `Chest Lat Arms Up`) ใช้ **Analytic 2-Bone IK (`shoulder → elbow → wrist`)**: ผู้เล่นลาก Target Grip ตรงข้อมือหรือแตะจุด "วางมือบน Bucky/ที่จับ" แล้วโค้ดคำนวณ $\theta_1, \theta_2$ ด้วยกฎ Law of Cosines แบบ Deterministic โดยติด Guard ไม่ให้เกิน Soft ROM
- **Controls (Desktop Mouse vs Mobile Touch `844×390`):**
  - **Desktop:** Click-and-Drag บน Handle กลมสีไซอัน `#88C8FF` รอบข้อต่อ/Tube Crosshair + Scroll Wheel หรือปุ่ม `[ -5° ] [ +5° ]` (หรือ `[ ±2° ]` เมื่อปลดล็อก `pos-rotation-snap`)
  - **Mobile Touch:** แตะเลือกข้อต่อ/Tube จะไฮไลต์วงแหวนและแสดง **Stepper Ribbon Dock ด้านล่าง** (`◄ -5° | Reset | +5° ►`) เพื่อเลี่ยงปัญหานิ้วบัง Pixel Sprite
- **Landmarks Overlay Toggle (`G` หรือ Skill Aid):**
  - แสดงเส้นจุดประสีเหลือง `#FFC94A` / ไซอัน `#88C8FF` ผ่านตำแหน่ง Anatomical Landmarks (`OML`, `T7`, `C4`, `L3-L4`, `Centering Crosshair`, `R/L Marker Box`) — โดยค่าตั้งต้นจะ **ซ่อนเส้นช่วยเล็ง (ต้องคลำ/จัดเอง)** แต่ผู้เล่นที่ปลดล็อก Skill สาย `Positioning / Common` (`dec.10`) จะเห็น Indicator Reference Overlay ช่วยสอน (ไม่กด Auto-pass!)

---

## 4. `PoseSpec` Schema (`src/data/poses/*.json`) & Clinical Cases

### 4.1 TypeScript Data Contract
```ts
export type ModalityPosture = 'erect_pa' | 'erect_ap' | 'erect_lat' | 'supine_ap' | 'tabletop_pa' | 'tabletop_ap';

export interface AngleTarget {
  targetDeg: number;
  toleranceDeg: number; // e.g., ±5° (strict), ±8° (learning)
  weight: number;
}

export interface PoseSpec {
  id: string;                     // e.g., "pose.chest_pa_erect"
  caseId: string;                 // e.g., "case.chest_pa"
  sourceRef: string;              // e.g., "src.pos.bontrager-11"
  viewPosture: ModalityPosture;
  patientVariant: 'adult_std' | 'pediatric' | 'trauma_supine';
  targets: {
    spineRotationDeg: AngleTarget;     // 0° = no rotation, 90° = lateral
    shoulderRollDeg?: AngleTarget;     // Scapulae out of lung field
    headTiltOmlDeg?: AngleTarget;      // OML ⊥ IR (Caldwell) / IOML // (Skull Lat)
    neckFlexDeg?: AngleTarget;
    kneeFlexDeg?: AngleTarget;
    wristPronationDeg?: AngleTarget;
    crAngleDeg: AngleTarget;           // -15° caudad, +15..+20° cephalad, 0° perp
    centeringLandmark: 'T7' | 'C4' | 'L3_L4' | 'NASION' | 'EAM_SUP_5CM' | 'MCP_3' | 'MID_CARPAL' | 'KNEE_APEX_PATELLA';
    centeringToleranceCm: number;      // e.g., ±2.5 cm
    sidCm: { target: number; tolerance: number };
    collimationMarginCm: { min: number; max: number };
    requiredMarker: 'L' | 'R';
    breathPhaseMin?: number;           // e.g., 0.78 on 2nd full inspiration
  };
  artifactsOnMiss: {
    rotationMiss: 'asymmetric_clavicles_or_oblique_orbit';
    scapulaMiss: 'scapulae_superimposed_over_lungs';
    crAngleMiss: 'foreshortened_or_petrous_obscuring_orbits';
    centeringMiss: 'apex_or_costophrenic_clipped';
    collimationExcess: 'increased_scatter_and_unjustified_dose';
  };
}
```

### 4.2 Bridge to `ExposureModel.ts` (Pure Function, Zero Phaser Coupling)
`evaluateCase(spec, poseAttempt, techInput)` จะทำงาน 2 ชั้นต่อเนื่องกัน:
1. **`PoseEvaluator.score(poseSpec, attempt)` → `poseScore (0..35)` + `geometricModifiers`**:
   - ส่งผลโดยตรงต่อ **Simulated Radiograph Output & Exposure Attenuation!** ตัวอย่างเช่น:
     - หากผู้ป่วย **ไม่ห่อไหล่ (`shoulderRoll < target`)**: Overlay ภาพ `xray-chest-layers` จะเรนเดอร์เงา Scapula ทับ Lung Field จริง พร้อม Feedback ข้อความจาก `Bontrager`
     - หาก **ลำตัวหมุนผิด (`|rotation| > tol`)**: Layer Clavicle/Spine ใน X-Ray Preview ขยับเอียงตามมุมหมุนจริง (`dx = clamp(rotDeg * 0.35, -12, +12) px`)!
     - หาก **เปิด Collimation กว้างเกิน (`collimation > max`)**: เพิ่ม `scatterFactor` (+10–18% Fog) + ลด ALARA Score; หาก **คร่อมผิด (`CR angle` ผิดหรือ Centering คลาด)** → ตัดขอบภาพ (`apex_or_costophrenic_clipped`)
2. **`ExposureModel.simulate(caseSpec, techInput, geometricModifiers)`**: คำนวณ `kVp`, `mAs`, `SID`, `EI`, `DI`, `ESD proxy` เหมือนระบบเดิมที่ผ่าน Unit Test แล้วทั้งหมด!

---

## 5. Rollout Scope: MVP 6 Projections → Full 24+ Projections

อ้างอิง `dec.19` (`chest_pa_lat_extremity_skull_cspine_core6`) และ `dec.07` (Cases 2–5):

| Tier | Projection IDs (`case.*` / `pose.*`) | Key Anatomical Focus (`src.pos.bontrager-11`) | Rig Capability Exercised |
|---|---|---|---|
| **MVP Core (6 ท่าใน Phase 2)** | 1. `pose.chest_pa_erect` (`case.chest-pa`)<br>2. `pose.chest_lateral_l` (`case.chest-lateral`)<br>3. `pose.hand_pa_tabletop` (`case.hand-pa`)<br>4. `pose.wrist_pa_tabletop` (`case.wrist-pa`)<br>5. `pose.knee_ap_supine` (`case.knee-ap`)<br>6. `pose.cspine_lateral_erect` (`case.c-spine-lat`) | T7, 2nd Inspiration, Scapula clearance (`PA`), True 90° (`Lat`), MCP/Wrist tabletop, Knee AP joint space, C4 @ 180 cm SID w/ shoulder depression | Full torso rotation `0°↔90°`, Arm raise/roll, Tabletop limb focus sprite, Shoulder depression slider |
| **MVP+1 / Phase 2B (+2 Skull)** | 7. `pose.skull_pa_caldwell` (`CR 15° caudad → Nasion`)<br>8. `pose.skull_lateral` (`CR 0° → 5cm sup EAM`, IOML // IR) | OML/IOML alignment lines & Angled CR Tube! | Head tilt/nod (`head_skull`) + Tube CR Angulation `-30°..+30°` |
| **Full Expansion (+16 ท่าใน Phase 4–6)** | `Abdomen AP Supine/Erect`, `KUB`, `T-Spine AP/Lat` (Heel effect), `L-Spine AP/Lat` (Knee flex + L3–L4 iliac crest), `Pelvis AP` (`15–20°` internal feet), `Ankle AP Mortise` (`15–20°` int rot), `Foot AP/Oblique`, `Shoulder AP Int/Ext Rot`, `Trauma Chest AP Supine`, `Pediatric Chest/Extremity` (`cr.pos.01`) | Full Head-to-Toe Bontrager Curriculum | Tabletop & Table Bucky supine base sprite + Foot/Pelvis internal rotation sub-parts |

---

## 6. Technical Spike Plan (Phase 1 Gate — 2 Days) & Art Budget

- **ทำไมต้อง Spike ก่อน:** ตามผล JEV `dec.02` (`modular_layered_pixel_rig` `p=0.58` vs `static_baked` `p=0.40`), ความท้าทายหลักคือรอยต่อแขน/ศีรษะเมื่อหมุนมุมย่อยใน 16-bit Pixel Art
- **เกณฑ์ผ่าน Spike (Pass/Fail Prototype):**
  1. สร้างชิ้นส่วน `head/torso/l_arm/r_arm/pelvis/legs` ของ Patient Somchai (`gown #E6F4FF`, outline `#141A33`, base `64×96`) และชุดมุม Snap LUT (`0°, ±5°, ±10°, ±15°, ±30°, 90°`)
  2. แสดงพร้อมกันทั้ง **Pixel Snapped Buffer Mode** (render ผ่าน offscreen pixelated canvas) และ **Hybrid Sub-part Frame Mode** (เลือก frame คมที่สุดในขั้น `5°`) ให้เจ้าของเลือกใน 15 วินาที
  3. ตรวจสอบ FPS ≥ `60 fps`, `totalListeners` คงที่, และผล X-Ray Radiograph Overlay แสดงผลลัพธ์ตรงกับท่าที่จัด (เช่น Scapula เงาทับปอดจริงเมื่อไม่ห่อไหล่)
- **Art Cost Breakdown (Sub-parts สำหรับ 4 หุ่นผู้ป่วย: Adult M/F, Child, Elderly/Gown):**
  - **Path A (Paid API Seed + Manual Pixel Cleanup):** ~$0.04/sheet × 12 master part concepts = **~$0.48 USD** (~20 บาท) + คนทำความสะอาด Pixel Palette
  - **Path B (Zero-Cost Existing Python PIL Pipeline — แนะนำเป็นหลัก):** ขยายสคริปต์แนวเดียวกับ `tools/art/build_xray_room.py` + `astra-pixel-art` / `codeart2d` = **\$0 USD** และได้ Pixel exact `#141A33` palette `radtech.palette.json` ตรงกับของเดิม 100%
