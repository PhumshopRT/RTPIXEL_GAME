# RADTECH PIXEL — Clinical & Educational Content Review Log

> Purpose: Track simplified educational simulations, formulas, and clinical assumptions for review by radiography instructors. All numbers and images in-game are strictly labeled `SIM` and are **not for clinical diagnosis or medical use**.

## Scope Statement
- Target learners: Undergraduate radiography students practicing workflow order, patient safety habits, basic positioning landmarks, collimation ethics, and exposure parameter relationships (`kVp`, `mAs`, `SID`).
- No real patient data, DICOM files, or hospital protocols are included.

## Model & Procedure Simplifications Pending Instructor Review

| Topic | Simplification Used in Simulation | Source / Educational Rationale | Review Question for Instructor |
|---|---|---|---|
| **Exposure Index Proxy (`ExposureModel`)** | $E = (\text{mAs}/2.5) \times (\text{kVp}/110)^5 \times (180/\text{SID})^2 \div \text{habitus}$ (small `0.7`, average `1.0`, large `1.6`), $\text{DI} = 10 \cdot \log_{10}(E)$ | Reflects AAPM TG-116 conceptual Deviation Index bands ($-3$ underexposed retake, $-3..-1$ noisy, $-1..+1$ acceptable, $+1..+3$ overexposed, $>+3$ severe/saturation at $E>4$) and 15% rule ($\approx \text{kVp}^5$ behavior around 110 kVp) in pure deterministic TypeScript. | Are the `-3` / `+1` / `+3` DI thresholds and `habitus` multipliers suitable for Year 1–2 Chest PA simulation feedback? |
| **Chest PA Baseline Reference Values** | `kVp 110` (target range `110–125`, `<90` penalized), `mAs 2.5` (R10 Renard steps `0.5..10+`), `SID 180 cm` (`<150` penalizes cardiac magnification) | Matches `REF-XRAY` reference parameters and introductory high-kVp chest technique principles. | Should initial tutorial permit `AEC` simulation or stay manual `kVp / mAs / SID` to ensure students learn direct parameter effects first? |
| **Chest PA Verification & Safety Policy** | Requires 2 patient identifiers (Name + DOB/HN), order verification, pregnancy screening prompt (patients of childbearing age), and chest metal/necklace removal. | Teaches universal safety habits; wrong patient identity causes immediate mission fail & gentle debrief (never game-over). | Confirm preferred Thai wording for pregnancy screening dialogue so it remains natural and respectful. |
| **Image Critique Landmarks** | Checks visible posterior ribs above diaphragm (`≥ 10`), sternal clavicle symmetry (no rotation), scapulae cleared laterally from lung fields, full coverage (`apices` to `costophrenic angles`), R/L lead marker placement, and 2nd deep inspiration breath-hold timing. | Aligns with standard Chest PA image evaluation rubrics. | Confirm whether slight sub-optimal positioning should trigger retake immediately or score deductions cleanly unless anatomy is clipped. |
| **Skill Tree Educational Constraint** | Skills may ONLY modify convenience/learning aids (mismatch highlight, T7 guide line, patient-size technique chart hint, pre-expose DI meter, collimation snap, `+1` ALARA retry heart, low-dose coin bonus). Skills NEVER alter scientific exposure physics or clinical pass/fail truth. | Preserves educational integrity (Brief Rule 6). | Verify pre-expose DI meter helper wording teaches receptor exposure awareness without suggesting fixed clinical recipes. |
