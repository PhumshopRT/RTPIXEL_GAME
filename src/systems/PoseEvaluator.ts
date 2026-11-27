import type { CollimationBounds, MarkerPlacement } from './ExposureModel';

export interface PoseSpecTarget {
  targetRotationDeg: number;
  rotationToleranceDeg: number;
  crAngleTargetDeg: number;
  crAngleToleranceDeg: number;
  landmarkName: string;
  requiredMarker: 'R' | 'L';
  requiresBreathHold: boolean;
  idealCollimation: CollimationBounds;
}

export interface PoseAttemptInput {
  postureSelected: boolean;
  aidApplied: boolean;
  rotationDeg: number;
  crAngleDeg: number;
  breathHeld: boolean;
  breathQuality: number;
  centered: boolean;
  collimation: CollimationBounds;
  markerSide: MarkerPlacement;
}

export interface PoseEvaluationResult {
  positionScore: number;
  collimateScore: number;
  markerScore: number;
  positionOk: boolean;
  collimateOk: boolean;
  anatomyClipped: boolean;
  tooWide: boolean;
  scatterFogBonus: number;
  rotationErrorDeg: number;
  crErrorDeg: number;
  artifacts: {
    rotationSkewPx: number;
    aidMissed: boolean;
    shallowBreath: boolean;
    crAngledMiss: boolean;
  };
  strengthsTh: string[];
  strengthsEn: string[];
  improvementsTh: string[];
  improvementsEn: string[];
}

/**
 * Pure TypeScript 14-joint positioning & collimation evaluator (Bontrager 11th ed. SIM rules).
 * Strictly isolated from RPG skills/gear — skills never alter positioning tolerances or scores.
 */
export function evaluatePoseSpec(
  target: PoseSpecTarget,
  attempt: PoseAttemptInput,
  weights: { position: number; collimate: number; marker: number },
): PoseEvaluationResult {
  const strengthsTh: string[] = [];
  const strengthsEn: string[] = [];
  const improvementsTh: string[] = [];
  const improvementsEn: string[] = [];

  const rotationErrorDeg = Math.abs(attempt.rotationDeg - target.targetRotationDeg);
  const rotationOk = rotationErrorDeg <= target.rotationToleranceDeg;
  const crErrorDeg = Math.abs(attempt.crAngleDeg - target.crAngleTargetDeg);
  const crOk = crErrorDeg <= target.crAngleToleranceDeg;
  const breathOk = !target.requiresBreathHold || (attempt.breathHeld && attempt.breathQuality >= 0.72);

  let posRatio = 0;
  if (attempt.postureSelected) posRatio += 0.35;
  if (attempt.aidApplied) posRatio += 0.25;
  posRatio += rotationOk ? 0.2 : rotationErrorDeg <= target.rotationToleranceDeg * 1.6 ? 0.1 : 0;
  if (target.requiresBreathHold) {
    posRatio += breathOk ? 0.2 : attempt.breathQuality >= 0.4 ? 0.1 : 0;
  } else {
    posRatio += attempt.breathHeld && crOk ? 0.2 : crOk || attempt.breathHeld ? 0.12 : 0;
  }

  const positionScore = Math.round(weights.position * Math.min(1, posRatio));
  const positionOk = attempt.postureSelected && attempt.aidApplied && rotationOk && breathOk && crOk;

  if (positionOk) {
    strengthsTh.push(
      `จัดท่าผู้ป่วยถูกต้อง (มุมหมุน ${attempt.rotationDeg}°, CR ${attempt.crAngleDeg >= 0 ? '+' : ''}${attempt.crAngleDeg}° ที่ ${target.landmarkName})`,
    );
    strengthsEn.push(
      `Clean ${target.landmarkName} positioning (rotation ${attempt.rotationDeg}°, CR ${attempt.crAngleDeg >= 0 ? '+' : ''}${attempt.crAngleDeg}°).`,
    );
  } else {
    if (!attempt.postureSelected) {
      improvementsTh.push('ยืนยันท่าหลักของอวัยวะให้ตรงกับแผ่นรับภาพตามคำสั่งตรวจ');
      improvementsEn.push('Confirm primary body/limb posture aligned with the image receptor.');
    }
    if (!attempt.aidApplied) {
      improvementsTh.push('จัดส่วนประกอบช่วยหลบซ้อน (เช่น ห่อ/ลดไหล่, กางนิ้ว, หรือหมุนขาเข้าด้านใน)');
      improvementsEn.push('Complete secondary positioning aid (scapula roll, shoulder depression, or limb alignment).');
    }
    if (!rotationOk) {
      improvementsTh.push(
        `มุมหมุนผู้ป่วยคลาด (${attempt.rotationDeg}° vs เป้าหมาย ${target.targetRotationDeg}° ±${target.rotationToleranceDeg}°)`,
      );
      improvementsEn.push(
        `Patient rotation off target (${attempt.rotationDeg}° vs ${target.targetRotationDeg}° ±${target.rotationToleranceDeg}°).`,
      );
    }
    if (!crOk) {
      improvementsTh.push(
        `มุมหลอด CR (${attempt.crAngleDeg}°) ไม่ตรงเป้า (${target.crAngleTargetDeg >= 0 ? '+' : ''}${target.crAngleTargetDeg}°)`,
      );
      improvementsEn.push(`CR tube angle (${attempt.crAngleDeg}°) misses target (${target.crAngleTargetDeg}°).`);
    }
    if (target.requiresBreathHold && !breathOk) {
      improvementsTh.push('สั่งกลั้นหายใจให้ถูกจังหวะก่อนกดฉายรังสี');
      improvementsEn.push('Suspend respiration cleanly before pressing EXPOSE.');
    } else if (!target.requiresBreathHold && !attempt.breathHeld) {
      improvementsTh.push('กดยืนยันตรึงอวัยวะให้อยู่นิ่งก่อนกดฉายรังสี');
      improvementsEn.push('Immobilize/stabilize the extremity before exposure.');
    }
  }

  // Collimation & centering scoring
  const col = attempt.collimation;
  const fieldW = col.right - col.left;
  const fieldH = col.bottom - col.top;
  const anatomyClipped =
    col.left > target.idealCollimation.left + 0.08 ||
    col.right < target.idealCollimation.right - 0.08 ||
    col.top > target.idealCollimation.top + 0.08 ||
    col.bottom < target.idealCollimation.bottom - 0.08;
  const tooWide = fieldW > 0.88 || fieldH > 0.92;

  let colRatio = 0;
  if (attempt.centered) colRatio += 0.35;
  if (!anatomyClipped && !tooWide) colRatio += 0.65;
  else if (!anatomyClipped) colRatio += 0.3;
  else colRatio += 0.15;
  const collimateScore = Math.round(weights.collimate * colRatio);

  if (attempt.centered && !anatomyClipped && !tooWide) {
    strengthsTh.push(`เล็งศูนย์กลาง ${target.landmarkName} และบีบ Collimation พอดีขอบเขตกายวิภาค`);
    strengthsEn.push(`Centered at ${target.landmarkName} with tight ALARA collimation.`);
  } else {
    if (!attempt.centered) {
      improvementsTh.push(`ปรับลำแสงเข้าศูนย์กลางระดับ ${target.landmarkName}`);
      improvementsEn.push(`Center central ray precisely on ${target.landmarkName}.`);
    }
    if (anatomyClipped) {
      improvementsTh.push('ขอบเขต Collimation แคบเกินไป เสี่ยงตัดขอบโครงสร้างสำคัญ');
      improvementsEn.push('Collimation clips essential anatomy — open light field gently.');
    } else if (tooWide) {
      improvementsTh.push('บีบขอบไฟ Collimation ให้กระชับตามหลัก ALARA ลดปริมาณรังสีกระเจิง');
      improvementsEn.push('Tighten collimation borders to reduce unnecessary soft-tissue dose.');
    }
  }

  const markerScore = attempt.markerSide !== 'none' ? weights.marker : 0;
  if (attempt.markerSide === 'none') {
    improvementsTh.push(`ลืมวาง Anatomic Marker (${target.requiredMarker}) บนขอบแผ่นรับภาพ`);
    improvementsEn.push(`Place anatomic lead marker (${target.requiredMarker}) cleanly in frame.`);
  } else {
    strengthsTh.push(`วาง R/L Marker (${attempt.markerSide}) พ้นโครงสร้างสำคัญ`);
    strengthsEn.push(`Placed ${attempt.markerSide} anatomic marker clearly.`);
  }

  return {
    positionScore,
    collimateScore,
    markerScore,
    positionOk,
    collimateOk: attempt.centered && !anatomyClipped && !tooWide && attempt.markerSide !== 'none',
    anatomyClipped,
    tooWide,
    scatterFogBonus: tooWide ? 0.12 : 0,
    rotationErrorDeg,
    crErrorDeg,
    artifacts: {
      rotationSkewPx: Math.max(-12, Math.min(12, Math.round((attempt.rotationDeg - target.targetRotationDeg) * 0.6))),
      aidMissed: !attempt.aidApplied,
      shallowBreath: target.requiresBreathHold && !breathOk,
      crAngledMiss: !crOk,
    },
    strengthsTh,
    strengthsEn,
    improvementsTh,
    improvementsEn,
  };
}
