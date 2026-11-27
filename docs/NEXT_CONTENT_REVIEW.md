# RADTECH PIXEL — Clinical & Legal Content Review Queue (`docs/NEXT_CONTENT_REVIEW.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!WARNING]
> **Clinical Verification Policy:** รายการทั้งหมดในเอกสารนี้คือข้อเท็จจริงทางคลินิก การวางท่าผู้ป่วย ฟิสิกส์รังสี หรือกฎหมายที่ถูกนำมาใช้เป็นโจทย์/กลไกในเกม (`SIM ONLY`) และ **ต้องการให้ผู้เชี่ยวชาญรังสีเทคนิค / นักฟิสิกส์การแพทย์ / ที่ปรึกษากฎหมายของโครงการตรวจสอบซ้ำก่อนเขียนเป็น Content จริงใน Phase 2–6** ตามกฎข้อ 1.2 (ห้ามเดาหรือเขียนตัวเลขแพทย์ที่ไม่ชัวร์โดยไม่ติดป้าย)

## สรุป (Executive Summary)
- รวบรวมประเด็นที่ต้องยืนยัน **16 รายการ** (`cr.pos.*`, `cr.phy.*`, `cr.ct.*`, `cr.mri.*`, `cr.rt.*`, `cr.nuc.*`, `cr.law.*`) โดยทุกรายการผูกกับ `src.*` ที่ค้นพบแล้วใน [NEXT_RESEARCH_REFERENCES.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_RESEARCH_REFERENCES.md)
- ป้องกันไม่ให้ Developer แต่งค่าตัวเลขเทคนิค (`kVp/mAs/DRL/PTV margin/eGFR protocol/OAP limit/ร่าง พ.ร.บ.`) เองระหว่าง Implement
- เกณฑ์การปิดรายการ (`Resolved Status`): ต้องลงนามโดย Subject Matter Expert (SME) พร้อมระบุเอกสารอ้างอิงฉบับไทย/รพ.ต้นแบบที่ใช้ยืนยัน และบันทึกผลลงไฟล์นี้ก่อนนำเข้า `src/data/`

## สมมติฐาน (Assumptions)
1. ช่วงค่าที่แสดงเป็นค่ามาตรฐานตำราเรียนสำหรับผู้ใหญ่รูปร่างเฉลี่ย (`Standard Stature Adult`); การขยายไปสู่กลุ่มผู้ป่วยเด็ก (`Pediatric`) หรือผู้ป่วยวิกฤต (`Trauma`) จะยังไม่เปิดใช้งานจริงจนกว่า `cr.*` ที่เกี่ยวข้องจะถูกอนุมัติ
2. ระบบเกมปัจจุบัน (`chest-pa`) อ้างอิงเกณฑ์ที่ `110–125 kVp`, `1.8–4.0 mAs`, `SID 180 cm` (`ExposureModel.ts`) ซึ่งใช้เป็นฐานเปรียบเทียบ

## การตัดสินใจหลักที่เกี่ยวข้อง
อ้างอิง [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md):
- `dec.07` — ยกระดับ Cases 2–5 (`chest-lateral`, `hand-pa`, `wrist-pa`, `knee-ap`) เข้าคลินิกหลัก
- `dec.10` — ห้ามปรับค่าวิทยาศาสตร์ด้วย Skill/Gear RPG

---

## ตารางรายการรอการทบทวนจากผู้เชี่ยวชาญ (`cr.*`)

| Review ID | Modality / Domain | Draft Parameter / Game Claim | Verification Needed from SME / Legal | Primary Ref | Target Phase | Status |
|---|---|---|---|---|---|---|
| `cr.pos.01` | General X-Ray (Trauma & Pediatric) | AP Supine Chest (`SID 100–120 cm`) และ Pediatric kVp/mAs reduction multipliers สำหรับผู้ป่วย ≤ 6 ปี | ยืนยันตาราง `kVp/mAs/SID` proxy และ grid cutoff rules สำหรับเตียง Trauma / เด็กเล็กเทียบกับโปรโตคอล รพ.ไทย | `src.pos.merrill-16`, `src.edu.image-wisely-gently` | Phase 2 / 4 | `Needs-Review` |
| `cr.pos.02` | General X-Ray (`skull`, `c-spine`, `l-spine`) | เกณฑ์การยอมรับ `PoseSpec` ในเกม: angle tolerance ±5° สำหรับ Caldwell (`15° caudad`), C-Spine (`15–20° cephalad` @ C4), L-Spine (`L3–L4`) | ตรวจยืนยันความกว้าง Tolerance เพื่อสมดุลระหว่างความสมจริงทางกายวิภาคและความสนุกบน Mouse/Touch | `src.pos.bontrager-11` | Phase 1 / 2 | `Needs-Review` |
| `cr.pos.03` | General X-Ray (Extremities: `hand-pa`, `wrist-pa`, `knee-ap`) | Legacy cases ตั้งเป้า Hand PA (`52 kVp / 2.5 mAs / 100 cm`), Wrist PA (`55 kVp / 3.2 mAs / 100 cm`), Knee AP (`65 kVp / 6.0 mAs / 100 cm`), Chest Lat (`120 kVp / 6.0 mAs / 180 cm`) | ยืนยันช่วง `kVp/mAs/EI_T` สำหรับ DR Detector ยุคใหม่ (ไม่ใช้ Screen-Film/CR เดิม) ให้สอดคล้อง `ARRT 2027` | `src.pos.bontrager-11`, `src.edu.arrt-r`, `src.rad.aapm-tg116` | Phase 2 | `Needs-Review` |
| `cr.phy.01` | Physics / Exposure Model | สูตร Proxy `15% kVp rule`, `Inverse Square Law (SID)`, และ `Grid Factor` (`Bucky 8:1/10:1` vs tabletop non-grid) ใน `ExposureModel.ts` | นักฟิสิกส์การแพทย์ตรวจสมการตัวคูณ `EI` สำหรับท่า Extremities (non-grid) เทียบ Trunk (grid) | `src.rad.aapm-tg116`, `src.reg.icrp-103-105` | Phase 2 | `Needs-Review` |
| `cr.phy.02` | Physics / QA (`Noise Lab` / Diagnostic Station) | ภาพจำลอง `Quantum Mottle` vs `Saturation` vs `Motion Blur` และ threshold `|DI| > 3.0` | ยืนยันคำอธิบายภาษาไทยระหว่าง "EI สูงเกิน (Dose Creep)" กับ "มืด/ขาวผิดปกติบนจอ DICOM หลัง Windowing" | `src.rad.aapm-tg116`, `src.edu.asrt-standards` | Phase 3 | `Needs-Review` |
| `cr.ct.01` | Computed Tomography (DRL Benchmarks) | ค่าตัวอย่าง **DRL** สำหรับ Non-contrast CT Head และ Chest ในดันเจี้ยน CT (`CTDIvol` & `DLP` 75th percentile) | ยืนยันตัวเลข `CTDIvol (mGy)` และ `DLP (mGy·cm)` อ้างอิงสำรวจระดับชาติของไทย (กรมวิทยาศาสตร์การแพทย์ / ราชวิทยาลัยรังสีแพทย์ฯ) | `src.rad.icrp-135`, `src.edu.arrt-ct` | Phase 4 / 6 | `Needs-Review` |
| `cr.ct.02` | CT Contrast Safety & Extravasation | เกณฑ์ eGFR `< 30 mL/min/1.73m²` และขั้นตอน Extravasation (ยกแขนสูง, ประคบเย็น/อุ่นตามชนิดสาร) | แพทย์/รังสีแพทย์ตรวจแนวทางประคบเย็น vs ประคบอุ่น และแนวทาง Metformin 48 ชม. ให้ตรงกับ CPG โรงพยาบาลไทยล่าสุด | `src.rad.acr-contrast` | Phase 4 | `Needs-Review` |
| `cr.mri.01` | MRI Zone Screening & Implants | รายการคัดกรอง "Conditional vs Unsafe" (เช่น Aneurysm clip รุ่นเก่า, Cochlear implant, Pacemaker non-conditional, โลหะในตา) ใน Zone II Gatekeeper | ตรวจความชัดของคำศัพท์ภาษาไทยและหมวดหมู่ "MR Conditional ที่สแกนได้ภายใต้เงื่อนไข" เพื่อไม่ให้ผู้เรียนสับสนว่าห้ามทั้งหมด | `src.rad.acr-mr-safety` | Phase 4 / 6 | `Needs-Review` |
| `cr.mri.02` | MRI SAR & Quench Simulation | ตัวอย่างโหมด `Normal` vs `First Level Controlled` SAR limits และลำดับอพยพเมื่อ Magnet Quench (เปิด Emergency Exhaust / อพยพผู้ป่วยทันที) | ตรวจลำดับ Emergency SOP ให้ตรงตาม ACR 2024–2025 และข้อแนะนำผู้ผลิตเครื่องในไทย | `src.rad.acr-mr-safety` | Phase 6 | `Needs-Review` |
| `cr.rt.01` | Radiation Therapy (`TG-142` & `ICRU`) | พิกัด Daily QA (`Laser ±2 mm`, `Output ±3%`, `Symmetry ±2%`) และการแยกขอบเขต `GTV → CTV → ITV → PTV` ในมินิเกม | นักรังสีการแพทย์เฉพาะทาง RT & นักฟิสิกส์การแพทย์ตรวจคำอธิบายไทยของ `ITV` vs `PTV` และบทบาทนักรังสีฯ vs แพทย์/นักฟิสิกส์ฯ (ไม่สอนล้ำขอบเขตวิชาชีพ) | `src.rad.aapm-tg142-198-179`, `src.rad.icru-rt` | Phase 6 | `Needs-Review` |
| `cr.nuc.01` | Nuclear Medicine & PET/CT (`18F-FDG`) | ช่วง Fasting `4–6 ชม.`, Blood Glucose (<120 EANM / ≤200 SNMMI), Uptake `60 ± 5 min`, และ Time-Distance-Shielding สำหรับ $^{99m}\text{Tc}$ / $^{18}\text{F}$ | ยืนยันเกณฑ์ Blood Glucose มาตรฐานที่ใช้ร่วมกันในโรงเรียนแพทย์ไทย (เช่น Cut-off 150–200 mg/dL) และแนวทางปฏิบัติด้านกากกัมมันตรังสีหลังฉีด | `src.rad.snmmi-pet`, `src.edu.arrt-mr-n-t` | Phase 6 | `Needs-Review` |
| `cr.law.01` | กฎหมายวิชาชีพไทย (`TSRT` / `สบส.`) | การอ้างถึง **พ.ร.บ.การประกอบโรคศิลปะ พ.ศ. 2542** และ **ร่าง พ.ร.บ.วิชาชีพรังสีเทคนิค / สภารังสีเทคนิค** ในเควสต์ระดับอาวุโส | ตรวจสอบสถานะทางกฎหมาย ณ วันเปิด Phase 3/6 เพื่อใช้ถ้อยคำที่แม่นยำ (ระบุชัดเจนหากกฎหมายสภายังเป็น "ร่างฯ" เพื่อไม่ให้ข้อมูลผิดพลาด) | `src.reg.thai-rt-act` | Phase 3 / 6 | `Needs-Review` |
| `cr.law.02` | กฎกระทรวงความปลอดภัยทางรังสี (OAP) | ขีดจำกัด `20 mSv/ปี` เฉลี่ย 5 ปี (`max 50 mSv/ปีเดียว`), มือ/เท้า `500 mSv/ปี`, หญิงตั้งครรภ์/สาธารณะ `1 mSv/ปี` | ตรวจการนำค่าไปทำ Occupational Dosimeter HUD (แยก Occupational limit ออกจาก Patient Diagnostic DRLs ให้ชัดเจน) | `src.reg.oap-2561` | Phase 2 / 3 | `Needs-Review` |
| `cr.law.03` | PDPA พ.ศ. 2562 & Minor Consent | ผู้เยาว์อายุ `< 10` / `10–20` ปี (ม.20), ข้อมูลสุขภาพ (ม.26), ข้อกำหนด "ห้ามพิมพ์ชื่อคนไข้จริง/HN จริงใน Chat" | ที่ปรึกษากฎหมายตรวจข้อความ Consent Gate, Privacy Notice ภาษาไทย-อังกฤษ และ Data Retention Policy ของ Backend (`Supabase`) | `src.reg.pdpa-2562` | Phase 5 | `Needs-Review` |
| `cr.edu.01` | โครงสร้างหลักสูตร วท.บ.ไทย 4 ปี | แผนที่ระดับชั้นปี (`Lv.1–24` ปี 1–2, `Lv.25–59` ปี 3, `Lv.60–89` ปี 4/Extern, `Lv.90–99` Licensed Specialist) | อาจารย์ประจำหลักสูตรรังสีเทคนิคตรวจความสมเหตุสมผลของลำดับรายวิชา (Anatomy/Physics ก่อน Positioning & CT/MRI/RT/NucMed) | `src.edu.thai-bsc`, `src.edu.asrt-standards` | Phase 2 / 3 | `Needs-Review` |
| `cr.ui.01` | Accessibility & Localization (`TH/EN`) | คำศัพท์แพทย์คู่ขนาน TH–EN เช่น `Collimation` / `การจำกัดลำรังสี`, `Deviation Index`, `Quench` และมาตรฐาน Flash Guard (`≤ 3 flashes/s`) | ตรวจศัพท์เทคนิคมาตรฐานของสมาคมรังสีเทคนิคไทย และทดสอบ PEAT / photosensitive safety กับ PixelFX ใหม่ | `src.tech.wcag-231`, `src.edu.asrt-standards` | Phase 1 / 2 | `Needs-Review` |
