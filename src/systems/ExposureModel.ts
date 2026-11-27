/**
 * Pure simulation physics and AAPM TG-116 Deviation Index evaluator for Chest PA radiography.
 * Educational simulation (SIM ONLY) - zero Phaser scene imports.
 */

export const RENARD_MAS_STEPS = [
  0.5, 0.63, 0.8, 1.0, 1.25, 1.6, 2.0, 2.5, 3.2, 4.0, 5.0, 6.3, 8.0, 10.0, 12.5, 16.0, 20.0, 25.0,
] as const;

export type DiBand = 'severe_under' | 'noisy_under' | 'optimal' | 'acceptable' | 'over_exposed' | 'saturated_over';

export type MarkerPlacement = 'none' | 'R' | 'L';

export interface CollimationBounds {
  /** Normalized 0..1 margins relative to detector width/height (ideal thorax ~ left:0.12, right:0.88, top:0.08, bottom:0.92). */
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface ChestPAInput {
  idMatched: boolean;
  dobMatched: boolean;
  orderCorrect: boolean;
  metalRemoved: boolean;
  erectPaSelected: boolean;
  shouldersForward: boolean;
  /** Patient axial torso rotation error in degrees (-12..+12, 0 = symmetric). */
  rotationDeg: number;
  /** Inspiratory effort quality 0..1 (>=0.72 = 10+ posterior ribs on 2nd deep breath). */
  breathQuality: number;
  t7Centered: boolean;
  collimation: CollimationBounds;
  markerSide: MarkerPlacement;
  kvp: number;
  mas: number;
  sid: number;
  habitusFactor?: number;
}

export interface ChestPAWeights {
  verify: number;
  position: number;
  collimate: number;
  exposure: number;
  doseAlara: number;
  marker: number;
}

export interface ExposurePhysicsResult {
  relativeExposure: number;
  deviationIndex: number;
  diBand: DiBand;
  relativeDoseProxy: number;
  penetrationOk: boolean;
  magnificationRatio: number;
  quantumMottleAlpha: number;
  lungBrightness: number;
  contrastGain: number;
  saturationClip: number;
  posteriorRibsShown: number;
}

export interface ChestPAEvaluation {
  totalScore: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'F';
  passed: boolean;
  mandatoryRetake: boolean;
  retakeReasonsTh: string[];
  retakeReasonsEn: string[];
  strengthsTh: string[];
  improvementsTh: string[];
  strengthsEn: string[];
  improvementsEn: string[];
  breakdown: {
    verify: number;
    position: number;
    collimate: number;
    exposure: number;
    doseAlara: number;
    marker: number;
  };
  physics: ExposurePhysicsResult;
}

export const DEFAULT_CHEST_PA_WEIGHTS: ChestPAWeights = {
  verify: 20,
  position: 25,
  collimate: 15,
  exposure: 25,
  doseAlara: 10,
  marker: 5,
};

export function clampKvp(kvp: number): number {
  return Math.max(40, Math.min(150, Math.round(kvp)));
}

export function clampSid(sid: number): number {
  const snapped = Math.round(sid / 5) * 5;
  return Math.max(100, Math.min(180, snapped));
}

export function snapMasToRenard(mas: number): number {
  let best: number = RENARD_MAS_STEPS[0];
  let bestDiff = Infinity;
  for (const step of RENARD_MAS_STEPS) {
    const diff = Math.abs(step - mas);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = step;
    }
  }
  return best;
}

export function stepMasRenard(currentMas: number, deltaSteps: number): number {
  const snapped = snapMasToRenard(currentMas);
  const idx = RENARD_MAS_STEPS.indexOf(snapped as (typeof RENARD_MAS_STEPS)[number]);
  const nextIdx = Math.max(0, Math.min(RENARD_MAS_STEPS.length - 1, idx + deltaSteps));
  return RENARD_MAS_STEPS[nextIdx];
}

/** Educational 15% rule calculator: +15% kVp halves mAs for comparable receptor exposure. */
export function computeFifteenPercentMas(currentKvp: number, currentMas: number, targetKvp: number): number {
  const ratio = Math.pow(currentKvp / Math.max(40, targetKvp), 5);
  return snapMasToRenard(currentMas * ratio);
}

export function computeExposurePhysics(
  kvpRaw: number,
  masRaw: number,
  sidRaw: number,
  habitusFactor = 1.0,
  breathQuality = 1.0,
): ExposurePhysicsResult {
  const kvp = clampKvp(kvpRaw);
  const mas = Math.max(0.25, masRaw);
  const sid = clampSid(sidRaw);
  const h = Math.max(0.5, habitusFactor);

  // Brief §6.2 equation: E = (mAs / 2.5) * (kVp / 110)^5 * (180 / SID)^2 / habitus
  const relativeExposure = ((mas / 2.5) * Math.pow(kvp / 110, 5) * Math.pow(180 / sid, 2)) / h;
  const deviationIndex = 10 * Math.log10(Math.max(relativeExposure, 1e-6));

  let diBand: DiBand;
  if (deviationIndex < -3.0) diBand = 'severe_under';
  else if (deviationIndex < -1.0) diBand = 'noisy_under';
  else if (deviationIndex <= 0.5 && deviationIndex >= -0.5) diBand = 'optimal';
  else if (deviationIndex <= 1.0) diBand = 'acceptable';
  else if (deviationIndex <= 3.0) diBand = 'over_exposed';
  else diBand = 'saturated_over';

  // Relative Dose Proxy (SIM ALARA index proportional to mAs * (kVp/110)^2 * (180/SID)^2)
  const relativeDoseProxy = (mas / 2.5) * Math.pow(kvp / 110, 2) * Math.pow(180 / sid, 2);

  const penetrationOk = kvp >= 95 && kvp <= 135;
  const magnificationRatio = 1 + Math.max(0, 180 - sid) * 0.0025;
  const quantumMottleAlpha = deviationIndex < 0 ? Math.min(0.88, Math.abs(deviationIndex) * 0.16) : 0.04;
  const lungBrightness = Math.max(0.25, Math.min(1.65, 1.0 + deviationIndex * 0.09));
  const contrastGain = kvp < 95 ? 1.28 : kvp > 125 ? 0.85 : 1.0;
  const saturationClip = relativeExposure > 3.2 ? Math.min(0.85, (relativeExposure - 3.2) * 0.25) : 0;
  const posteriorRibsShown = Math.round(7 + Math.max(0, Math.min(1, breathQuality)) * 4);

  return {
    relativeExposure,
    deviationIndex,
    diBand,
    relativeDoseProxy,
    penetrationOk,
    magnificationRatio,
    quantumMottleAlpha,
    lungBrightness,
    contrastGain,
    saturationClip,
    posteriorRibsShown,
  };
}

export function evaluateChestPA(
  input: ChestPAInput,
  weights: ChestPAWeights = DEFAULT_CHEST_PA_WEIGHTS,
): ChestPAEvaluation {
  const physics = computeExposurePhysics(
    input.kvp,
    input.mas,
    input.sid,
    input.habitusFactor ?? 1.0,
    input.breathQuality,
  );

  const strengthsTh: string[] = [];
  const improvementsTh: string[] = [];
  const strengthsEn: string[] = [];
  const improvementsEn: string[] = [];
  const retakeReasonsTh: string[] = [];
  const retakeReasonsEn: string[] = [];

  // 1. Verify Patient (20 pts)
  let verifyRatio = 0;
  if (input.idMatched) verifyRatio += 0.25;
  if (input.dobMatched) verifyRatio += 0.25;
  if (input.orderCorrect) verifyRatio += 0.25;
  if (input.metalRemoved) verifyRatio += 0.25;
  const verifyScore = Math.round(weights.verify * verifyRatio);

  if (verifyRatio === 1) {
    strengthsTh.push('ยืนยันตัวตน 2 ตัวบ่งชี้ (HN + วันเกิด), Order และถอดโลหะครบถ้วน');
    strengthsEn.push('Verified 2 patient identifiers, order, and removed neck metal artifact.');
  } else {
    if (!input.orderCorrect || !input.idMatched || !input.dobMatched) {
      improvementsTh.push('กรุณาตรวจชื่อ, วันเกิด, HN และคำสั่ง Chest PA Erect ให้ครบก่อนฉายรังสี');
      improvementsEn.push('Check full 2 identifiers (Name/DOB/HN) and confirm Chest PA Erect order.');
    }
    if (!input.metalRemoved) {
      improvementsTh.push('ยังพบสิ่งแปลกปลอมโลหะ (สร้อยคอ) บังบริเวณยอดปอด/ทรวงอกส่วนบน');
      improvementsEn.push('Metallic necklace artifact obscures the upper mediastinum/lung apices.');
    }
  }

  // 2. Positioning & Breath Hold (25 pts)
  let posRatio = 0;
  if (input.erectPaSelected) posRatio += 0.35;
  if (input.shouldersForward) posRatio += 0.25;
  const absRot = Math.abs(input.rotationDeg);
  posRatio += absRot <= 2.5 ? 0.2 : absRot <= 5 ? 0.1 : 0;
  posRatio += input.breathQuality >= 0.72 ? 0.2 : input.breathQuality >= 0.4 ? 0.1 : 0;
  const positionScore = Math.round(weights.position * posRatio);

  if (input.erectPaSelected && input.shouldersForward && absRot <= 2.5 && input.breathQuality >= 0.72) {
    strengthsTh.push(`จัดท่า Chest PA Erect, ห่อไหล่เปิด scapula พ้นปอด, และหายใจเข้าเต็มที่ (${physics.posteriorRibsShown} ซี่)`);
    strengthsEn.push(
      `Clean Chest PA positioning, scapulae cleared, and full inspiration (${physics.posteriorRibsShown} posterior ribs).`,
    );
  } else {
    if (!input.erectPaSelected) {
      improvementsTh.push('ควรใช้ท่ายืนหันหน้าชิดแผ่นรับภาพ (Chest PA Erect) เพื่อลดการขยายของเงาหัวใจ');
      improvementsEn.push('Select Erect PA positioning to minimize cardiac magnification.');
    }
    if (!input.shouldersForward) {
      improvementsTh.push('ให้ผู้ป่วยวางหลังมือที่เอวและห่อไหล่มาด้านหน้า เพื่อให้ Scapula พ้นแนวปอด');
      improvementsEn.push('Roll shoulders forward cleanly so scapulae clear the lung fields.');
    }
    if (absRot > 2.5) {
      improvementsTh.push('กระดูกไหปลาร้าสองข้างไม่สมมาตร (Rotation) ปรับลำตัวให้ตรงแนวกึ่งกลาง');
      improvementsEn.push('Clavicular ends appear asymmetric — eliminate axial rotation.');
    }
    if (input.breathQuality < 0.72) {
      improvementsTh.push(`กลั้นหายใจเข้าเต็มที่ครั้งที่ 2 (เห็น posterior ribs ${physics.posteriorRibsShown}/10+ ซี่)`);
      improvementsEn.push(`Capture at full 2nd inspiration (${physics.posteriorRibsShown}/10+ posterior ribs).`);
    }
  }

  // 3. Collimation & T7 Centering (15 pts)
  const col = input.collimation;
  const fieldW = col.right - col.left;
  const fieldH = col.bottom - col.top;
  const clipsLung = col.left > 0.15 || col.right < 0.85 || col.top > 0.14 || col.bottom < 0.88;
  const tooWide = fieldW > 0.88 || fieldH > 0.92;
  let colRatio = 0;
  if (input.t7Centered) colRatio += 0.35;
  if (!clipsLung && !tooWide) colRatio += 0.65;
  else if (!clipsLung)
    colRatio += 0.3; // covers lungs cleanly though collimation a bit wide
  else colRatio += 0.15;
  const collimateScore = Math.round(weights.collimate * colRatio);

  if (input.t7Centered && !clipsLung && !tooWide) {
    strengthsTh.push('กำหนดจุดศูนย์กลาง T7 และบีบ Collimation พอดี Apex ถึง Costophrenic angles');
    strengthsEn.push('Centered at T7 with tight collimation covering apices through costophrenic angles.');
  } else {
    if (!input.t7Centered) {
      improvementsTh.push('ปรับลำแสงให้อยู่ระดับกึ่งกลางทรวงอก (T7)');
      improvementsEn.push('Align central ray to the T7 vertebral level.');
    }
    if (clipsLung) {
      improvementsTh.push('ขอบเขต Collimation แคบเกินไป — เสี่ยงตัดยอดปอดหรือมุม costophrenic angles');
      improvementsEn.push('Collimation clips lung apices or costophrenic angles — widen gently.');
      retakeReasonsTh.push('ขอบเขตภาพตัดส่วนสำคัญของปอด (Anatomy Clipped)');
      retakeReasonsEn.push('Anatomical lung borders clipped by tight collimation');
    } else if (tooWide) {
      improvementsTh.push('เปิด Collimation กว้างเกินความจำเป็น — บีบขอบไฟให้ชิดทรวงอกตามหลัก ALARA');
      improvementsEn.push('Field is unnecessarily wide — tighten collimation to spare soft tissue dose.');
    }
  }

  // 4. Exposure Physics & Technical Selection (25 pts)
  const kvp = clampKvp(input.kvp);
  const sid = clampSid(input.sid);
  const absDi = Math.abs(physics.deviationIndex);
  let expRatio = 0;
  if (absDi <= 0.5) expRatio += 0.5;
  else if (absDi <= 1.0) expRatio += 0.42;
  else if (absDi <= 2.0) expRatio += 0.28;
  else if (absDi <= 3.0) expRatio += 0.15;

  if (kvp >= 105 && kvp <= 125) expRatio += 0.3;
  else if (kvp >= 95 && kvp <= 135) expRatio += 0.2;
  else expRatio += 0.05;

  if (sid >= 175) expRatio += 0.2;
  else if (sid >= 150) expRatio += 0.12;
  const exposureScore = Math.round(weights.exposure * Math.min(1, expRatio));

  if (absDi <= 1.0 && kvp >= 105 && kvp <= 125 && sid >= 175) {
    strengthsTh.push(
      `เทคนิค High-kVp เหมาะสม (${kvp} kVp, ${input.mas} mAs, SID ${sid} cm, DI ${physics.deviationIndex.toFixed(1)})`,
    );
    strengthsEn.push(
      `Excellent high-kVp chest technique (${kvp} kVp, ${input.mas} mAs, SID ${sid} cm, DI ${physics.deviationIndex.toFixed(1)}).`,
    );
  } else {
    if (physics.diBand === 'severe_under') {
      retakeReasonsTh.push(`ภาพมืด/สัญญาณรบกวนสูงเกินเกณฑ์ (DI = ${physics.deviationIndex.toFixed(1)} < -3.0)`);
      retakeReasonsEn.push(
        `Severe underexposure / excessive quantum mottle (DI = ${physics.deviationIndex.toFixed(1)})`,
      );
      improvementsTh.push('ค่า DI ต่ำกว่า -3.0 มาก ทำให้เกิด Quantum Mottle สูง — เพิ่ม kVp หรือ mAs');
      improvementsEn.push('DI < -3.0 produces unacceptable noise — raise kVp or mAs.');
    } else if (physics.diBand === 'noisy_under') {
      improvementsTh.push(`ภาพมีสัญญาณรบกวนเล็กน้อย (DI = ${physics.deviationIndex.toFixed(1)}) ควรเพิ่ม mAs เล็กน้อย`);
      improvementsEn.push(
        `Slightly underexposed (DI = ${physics.deviationIndex.toFixed(1)}); increase mAs moderately.`,
      );
    } else if (physics.relativeExposure > 4.0) {
      retakeReasonsTh.push(
        `ภาพอิ่มตัว/สว่างดำเกินรับได้ (E = ${physics.relativeExposure.toFixed(1)} > 4.0, DI = +${physics.deviationIndex.toFixed(1)})`,
      );
      retakeReasonsEn.push(`Detector saturation from severe overexposure (DI = +${physics.deviationIndex.toFixed(1)})`);
    } else if (physics.diBand === 'over_exposed' || physics.diBand === 'saturated_over') {
      improvementsTh.push(`ได้รับรังสีเกินความเหมาะสม (DI = +${physics.deviationIndex.toFixed(1)}) ลด mAs เพื่อประหยัด Dose`);
      improvementsEn.push(`Overexposed (DI = +${physics.deviationIndex.toFixed(1)}) — reduce mAs under ALARA.`);
    }
    if (kvp < 95) {
      improvementsTh.push(`kVp (${kvp}) ต่ำเกินไปสำหรับ Chest PA ทำให้ซี่โครงบังเนื้อปอด — แนะนำ 110–120 kVp`);
      improvementsEn.push(`kVp (${kvp}) is too low for Chest PA — recommend 110–120 kVp for balanced penetration.`);
    }
    if (sid < 150) {
      improvementsTh.push(`SID ${sid} cm สั้นเกินไป ทำให้เงาหัวใจขยายตัวผิดสัดส่วน — ควรใช้ 180 cm`);
      improvementsEn.push(`SID ${sid} cm causes noticeable cardiac magnification — use 180 cm.`);
    }
  }

  // 5. Dose / ALARA Optimization (10 pts)
  let doseRatio = 0;
  if (physics.relativeDoseProxy <= 1.25 && kvp >= 105 && !tooWide) doseRatio = 1.0;
  else if (physics.relativeDoseProxy <= 1.75) doseRatio = 0.65;
  else if (physics.relativeDoseProxy <= 2.4) doseRatio = 0.35;
  const doseScore = Math.round(weights.doseAlara * doseRatio);

  // 6. R/L Anatomic Marker (5 pts)
  const markerScore = input.markerSide !== 'none' ? weights.marker : 0;
  if (input.markerSide === 'none') {
    improvementsTh.push('ลืมวาง R/L Anatomic Marker บนขอบแผ่นรับภาพ');
    improvementsEn.push('Place an R or L lead anatomic marker cleanly inside the collimated corner.');
  } else {
    strengthsTh.push(`วาง R/L Marker (${input.markerSide}) ถูกต้องไม่ทับโครงสร้างปอด`);
    strengthsEn.push(`Placed ${input.markerSide} anatomic marker clear of lung anatomy.`);
  }

  const unverifiedPatient = !input.idMatched || !input.dobMatched || !input.orderCorrect;
  if (unverifiedPatient) {
    retakeReasonsTh.push('ยังไม่ยืนยันตัวตนผู้ป่วย 2 ตัวบ่งชี้หรือเลือกใบส่งตรวจไม่ตรง (Patient Safety Block)');
    retakeReasonsEn.push('Patient safety block: confirm 2 identifiers (Name/HN + DOB) and Chest PA Erect order.');
  }
  const mandatoryRetake =
    unverifiedPatient || physics.diBand === 'severe_under' || physics.relativeExposure > 4.0 || clipsLung;
  const totalScore = Math.max(
    0,
    Math.min(100, verifyScore + positionScore + collimateScore + exposureScore + doseScore + markerScore),
  );

  let grade: ChestPAEvaluation['grade'] = 'F';
  if (!mandatoryRetake) {
    if (totalScore >= 92) grade = 'S';
    else if (totalScore >= 82) grade = 'A';
    else if (totalScore >= 70) grade = 'B';
    else if (totalScore >= 58) grade = 'C';
  }

  return {
    totalScore,
    grade,
    passed: !mandatoryRetake && grade !== 'F',
    mandatoryRetake,
    retakeReasonsTh,
    retakeReasonsEn,
    strengthsTh,
    improvementsTh,
    strengthsEn,
    improvementsEn,
    breakdown: {
      verify: verifyScore,
      position: positionScore,
      collimate: collimateScore,
      exposure: exposureScore,
      doseAlara: doseScore,
      marker: markerScore,
    },
    physics,
  };
}

export interface ClinicalTechniqueTarget {
  kvpMin: number;
  kvpIdeal: number;
  kvpMax: number;
  masMin: number;
  masIdeal: number;
  masMax: number;
  sidIdeal: number;
  sidMin: number;
}

export interface ClinicalCaseSpec {
  id: string;
  weights: ChestPAWeights;
  patient: { habitusFactor: number };
  pose: {
    targetRotationDeg: number;
    rotationToleranceDeg: number;
    crAngleTargetDeg: number;
    crAngleToleranceDeg: number;
    landmarkName: string;
    requiredMarker: 'R' | 'L';
    requiresBreathHold: boolean;
    idealCollimation: CollimationBounds;
  };
  targetTechnique: ClinicalTechniqueTarget;
}

export interface GeneralizedCaseInput {
  idMatched: boolean;
  dobMatched: boolean;
  orderCorrect: boolean;
  metalRemoved: boolean;
  postureSelected: boolean;
  aidApplied: boolean;
  rotationDeg: number;
  crAngleDeg: number;
  breathHeld: boolean;
  breathQuality: number;
  centered: boolean;
  collimation: CollimationBounds;
  markerSide: MarkerPlacement;
  kvp: number;
  mas: number;
  sid: number;
  poseScore: number;
  collimateScore: number;
  markerScore: number;
  anatomyClipped: boolean;
  tooWide: boolean;
  scatterFogBonus?: number;
  poseStrengthsTh: string[];
  poseStrengthsEn: string[];
  poseImprovementsTh: string[];
  poseImprovementsEn: string[];
}

/** Parameterized AAPM TG-116 physics model generalized cleanly for any projection's target kVp/mAs/SID. */
export function computeExposurePhysicsForTarget(
  kvpRaw: number,
  masRaw: number,
  sidRaw: number,
  target: ClinicalTechniqueTarget,
  habitusFactor = 1.0,
  breathQuality = 1.0,
  scatterFogBonus = 0,
): ExposurePhysicsResult {
  const kvp = clampKvp(kvpRaw);
  const mas = Math.max(0.25, masRaw);
  const sid = clampSid(sidRaw);
  const h = Math.max(0.5, habitusFactor);

  const relativeExposure =
    ((mas / target.masIdeal) * Math.pow(kvp / target.kvpIdeal, 5) * Math.pow(target.sidIdeal / sid, 2)) / h;
  const deviationIndex = 10 * Math.log10(Math.max(relativeExposure, 1e-6));

  let diBand: DiBand;
  if (deviationIndex < -3.0) diBand = 'severe_under';
  else if (deviationIndex < -1.0) diBand = 'noisy_under';
  else if (deviationIndex <= 0.5 && deviationIndex >= -0.5) diBand = 'optimal';
  else if (deviationIndex <= 1.0) diBand = 'acceptable';
  else if (deviationIndex <= 3.0) diBand = 'over_exposed';
  else diBand = 'saturated_over';

  const relativeDoseProxy =
    (mas / target.masIdeal) * Math.pow(kvp / target.kvpIdeal, 2) * Math.pow(target.sidIdeal / sid, 2) + scatterFogBonus;
  const penetrationOk = kvp >= target.kvpMin - 5 && kvp <= target.kvpMax + 10;
  const magnificationRatio = 1 + Math.max(0, target.sidIdeal - sid) * 0.0025;
  const quantumMottleAlpha = deviationIndex < 0 ? Math.min(0.88, Math.abs(deviationIndex) * 0.16) : 0.04;
  const lungBrightness = Math.max(0.25, Math.min(1.65, 1.0 + deviationIndex * 0.09));
  const contrastGain = kvp < target.kvpMin ? 1.28 : kvp > target.kvpMax ? 0.85 : 1.0;
  const saturationClip = relativeExposure > 3.2 ? Math.min(0.85, (relativeExposure - 3.2) * 0.25) : 0;
  const posteriorRibsShown = Math.round(7 + Math.max(0, Math.min(1, breathQuality)) * 4);

  return {
    relativeExposure,
    deviationIndex,
    diBand,
    relativeDoseProxy,
    penetrationOk,
    magnificationRatio,
    quantumMottleAlpha,
    lungBrightness,
    contrastGain,
    saturationClip,
    posteriorRibsShown,
  };
}

/** Evaluates multi-projection X-ray procedures (Cases 2-5 + C-Spine Lat) using unified clinical weights. */
export function evaluateClinicalCase(spec: ClinicalCaseSpec, input: GeneralizedCaseInput): ChestPAEvaluation {
  const physics = computeExposurePhysicsForTarget(
    input.kvp,
    input.mas,
    input.sid,
    spec.targetTechnique,
    spec.patient.habitusFactor,
    input.breathQuality,
    input.scatterFogBonus ?? 0,
  );

  const strengthsTh = [...input.poseStrengthsTh];
  const strengthsEn = [...input.poseStrengthsEn];
  const improvementsTh = [...input.poseImprovementsTh];
  const improvementsEn = [...input.poseImprovementsEn];
  const retakeReasonsTh: string[] = [];
  const retakeReasonsEn: string[] = [];

  let verifyRatio = 0;
  if (input.idMatched) verifyRatio += 0.25;
  if (input.dobMatched) verifyRatio += 0.25;
  if (input.orderCorrect) verifyRatio += 0.25;
  if (input.metalRemoved) verifyRatio += 0.25;
  const verifyScore = Math.round(spec.weights.verify * verifyRatio);
  if (verifyRatio === 1) {
    strengthsTh.unshift('ยืนยันตัวตน 2 ตัวบ่งชี้ (HN + วันเกิด), Order และถอดโลหะครบถ้วน');
    strengthsEn.unshift('Verified 2 patient identifiers, order, and removed metallic artifact.');
  } else {
    if (!input.idMatched || !input.dobMatched || !input.orderCorrect) {
      improvementsTh.unshift('ยืนยันตัวตน HN + วันเกิด และคำสั่งตรวจให้ถูกต้อง');
      improvementsEn.unshift('Confirm 2 patient identifiers and exact procedure order.');
    }
    if (!input.metalRemoved) {
      improvementsTh.push('ถอดวัตถุโลหะออกจากบริเวณที่ถ่ายภาพก่อนกดฉายรังสี');
      improvementsEn.push('Remove metallic artifact from the examination field.');
    }
  }

  if (input.anatomyClipped) {
    retakeReasonsTh.push('ขอบเขตภาพตัดส่วนสำคัญของกายวิภาค (Anatomy Clipped)');
    retakeReasonsEn.push('Essential anatomy clipped by tight collimation');
  }

  const kvp = clampKvp(input.kvp);
  const sid = clampSid(input.sid);
  const absDi = Math.abs(physics.deviationIndex);
  const tTech = spec.targetTechnique;
  let expRatio = 0;
  if (absDi <= 0.5) expRatio += 0.5;
  else if (absDi <= 1.0) expRatio += 0.42;
  else if (absDi <= 2.0) expRatio += 0.28;
  else if (absDi <= 3.0) expRatio += 0.15;

  if (kvp >= tTech.kvpMin && kvp <= tTech.kvpMax) expRatio += 0.3;
  else if (kvp >= tTech.kvpMin - 8 && kvp <= tTech.kvpMax + 10) expRatio += 0.2;
  else expRatio += 0.05;

  if (Math.abs(sid - tTech.sidIdeal) <= 5) expRatio += 0.2;
  else if (sid >= tTech.sidMin) expRatio += 0.12;
  const exposureScore = Math.round(spec.weights.exposure * Math.min(1, expRatio));

  if (absDi <= 1.0 && kvp >= tTech.kvpMin && kvp <= tTech.kvpMax && Math.abs(sid - tTech.sidIdeal) <= 10) {
    strengthsTh.push(
      `ตั้งค่าเทคนิคเหมาะสม (${kvp} kVp, ${input.mas} mAs, SID ${sid} cm, DI ${physics.deviationIndex.toFixed(1)})`,
    );
    strengthsEn.push(
      `Optimal technique (${kvp} kVp, ${input.mas} mAs, SID ${sid} cm, DI ${physics.deviationIndex.toFixed(1)}).`,
    );
  } else {
    if (physics.diBand === 'severe_under') {
      retakeReasonsTh.push(`ภาพมืด/สัญญาณรบกวนสูงเกินเกณฑ์ (DI = ${physics.deviationIndex.toFixed(1)} < -3.0)`);
      retakeReasonsEn.push(`Severe underexposure (DI = ${physics.deviationIndex.toFixed(1)})`);
    } else if (physics.relativeExposure > 4.0) {
      retakeReasonsTh.push(`ได้รับรังสีสูงจนภาพอิ่มตัว (DI = +${physics.deviationIndex.toFixed(1)})`);
      retakeReasonsEn.push(`Detector saturation from overexposure (DI = +${physics.deviationIndex.toFixed(1)})`);
    }
    if (kvp < tTech.kvpMin || kvp > tTech.kvpMax) {
      improvementsTh.push(`ปรับ kVp ให้อยู่ในช่วงมาตรฐาน ${tTech.kvpMin}–${tTech.kvpMax} kVp (ปัจจุบัน ${kvp})`);
      improvementsEn.push(`Target ${tTech.kvpMin}–${tTech.kvpMax} kVp for this projection (current ${kvp}).`);
    }
    if (Math.abs(sid - tTech.sidIdeal) > 10) {
      improvementsTh.push(`ปรับ SID ใกล้ค่ามาตรฐาน ${tTech.sidIdeal} cm`);
      improvementsEn.push(`Set SID cleanly to ${tTech.sidIdeal} cm.`);
    }
  }

  let doseRatio = 0;
  if (physics.relativeDoseProxy <= 1.25 && kvp >= tTech.kvpMin && !input.tooWide) doseRatio = 1.0;
  else if (physics.relativeDoseProxy <= 1.75) doseRatio = 0.65;
  else if (physics.relativeDoseProxy <= 2.4) doseRatio = 0.35;
  const doseScore = Math.round(spec.weights.doseAlara * doseRatio);

  const unverifiedPatient = !input.idMatched || !input.dobMatched || !input.orderCorrect;
  if (unverifiedPatient) {
    retakeReasonsTh.push('ยังไม่ยืนยันตัวตนผู้ป่วย 2 ตัวบ่งชี้หรือใบส่งตรวจไม่ตรง (Patient Safety Block)');
    retakeReasonsEn.push('Patient safety block: verify 2 identifiers and matching projection order.');
  }
  const mandatoryRetake =
    unverifiedPatient || physics.diBand === 'severe_under' || physics.relativeExposure > 4.0 || input.anatomyClipped;
  const totalScore = Math.max(
    0,
    Math.min(100, verifyScore + input.poseScore + input.collimateScore + exposureScore + doseScore + input.markerScore),
  );

  let grade: ChestPAEvaluation['grade'] = 'F';
  if (!mandatoryRetake) {
    if (totalScore >= 92) grade = 'S';
    else if (totalScore >= 82) grade = 'A';
    else if (totalScore >= 70) grade = 'B';
    else if (totalScore >= 58) grade = 'C';
  }

  return {
    totalScore,
    grade,
    passed: !mandatoryRetake && grade !== 'F',
    mandatoryRetake,
    retakeReasonsTh,
    retakeReasonsEn,
    strengthsTh,
    improvementsTh,
    strengthsEn,
    improvementsEn,
    breakdown: {
      verify: verifyScore,
      position: input.poseScore,
      collimate: input.collimateScore,
      exposure: exposureScore,
      doseAlara: doseScore,
      marker: input.markerScore,
    },
    physics,
  };
}
