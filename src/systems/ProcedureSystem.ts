import { eventBus } from '../core/EventBus';
import { getFeatureFlags } from '../core/featureFlags';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import cSpineLatCase from '../data/cases/c-spine-lat.json';
import chestLatCase from '../data/cases/chest-lateral.json';
import chestPaCase from '../data/cases/chest-pa.json';
import handPaCase from '../data/cases/hand-pa.json';
import kneeApCase from '../data/cases/knee-ap.json';
import lSpineApCase from '../data/cases/l-spine-ap.json';
import skullCaldwellCase from '../data/cases/skull-caldwell.json';
import wristPaCase from '../data/cases/wrist-pa.json';
import { achievementSystem } from './AchievementSystem';
import { equipmentSystem } from './EquipmentSystem';
import {
  clampKvp,
  clampSid,
  evaluateChestPA,
  evaluateClinicalCase,
  stepMasRenard,
  type ChestPAEvaluation,
  type ChestPAInput,
  type ChestPAWeights,
  type ClinicalTechniqueTarget,
  type CollimationBounds,
  type MarkerPlacement,
} from './ExposureModel';
import { evaluatePoseSpec } from './PoseEvaluator';
import type { RigViewMode } from './PoseRigMath';
import { questSystem } from './QuestSystem';
import { skillTreeSystem } from './SkillTreeSystem';

export type XRayStationId = 'patient' | 'tube' | 'console';

export interface ClinicalCaseRecord {
  id: string;
  poseId: string;
  viewMode: RigViewMode;
  titleTh: string;
  titleEn: string;
  short: string;
  isTutorial: boolean;
  maxRetakes: number;
  patient: {
    nameTh: string;
    nameEn: string;
    dob: string;
    hn: string;
    sex: string;
    age: number;
    habitus: string;
    habitusFactor: number;
    pregnancyApplicable: boolean;
    orderName: string;
    distractorOrderName: string;
    metalArtifact: string;
  };
  pose: {
    targetRotationDeg: number;
    rotationToleranceDeg: number;
    postureLabelTh: string;
    postureLabelEn: string;
    aidLabelTh: string;
    aidLabelEn: string;
    landmarkName: string;
    crAngleTargetDeg: number;
    crAngleToleranceDeg: number;
    requiredMarker: 'R' | 'L';
    requiresBreathHold: boolean;
    breathLabelTh: string;
    breathLabelEn: string;
    idealCollimation: CollimationBounds;
  };
  initialTechnique: { kvp: number; mas: number; sid: number };
  targetTechnique: ClinicalTechniqueTarget;
  weights: ChestPAWeights;
  minPassingGrade: string;
}

const CHEST_PA_COMPAT: ClinicalCaseRecord = {
  ...chestPaCase,
  poseId: 'pose.chest_pa_erect',
  viewMode: 'chest_pa',
  pose: {
    targetRotationDeg: 0,
    rotationToleranceDeg: 2.5,
    postureLabelTh: 'ยืนหันหน้าชิด Chest Bucky (PA Erect)',
    postureLabelEn: 'Stand facing Chest Bucky (PA Erect)',
    aidLabelTh: 'วางหลังมือที่เอว + ห่อไหล่เปิด Scapula',
    aidLabelEn: 'Hands on hips + roll shoulders forward',
    landmarkName: 'T7',
    crAngleTargetDeg: 0,
    crAngleToleranceDeg: 4,
    requiredMarker: 'L',
    requiresBreathHold: true,
    breathLabelTh: 'กลั้นหายใจเข้าเต็มที่ครั้งที่ 2 (2nd Full Inspiration)',
    breathLabelEn: 'Hold 2nd full inspiration (10+ posterior ribs)',
    idealCollimation: { left: 0.11, right: 0.89, top: 0.08, bottom: 0.92 },
  },
};

export const CLINICAL_CASES: readonly ClinicalCaseRecord[] = [
  CHEST_PA_COMPAT,
  chestLatCase as ClinicalCaseRecord,
  handPaCase as ClinicalCaseRecord,
  wristPaCase as ClinicalCaseRecord,
  kneeApCase as ClinicalCaseRecord,
  cSpineLatCase as ClinicalCaseRecord,
  skullCaldwellCase as ClinicalCaseRecord,
  lSpineApCase as ClinicalCaseRecord,
];

export interface ProcedureSnapshot {
  caseId: string;
  viewMode: RigViewMode;
  activeStation: XRayStationId;
  maxHearts: number;
  heartsRemaining: number;
  retakesUsed: number;
  idMatched: boolean;
  dobMatched: boolean;
  orderChoice: 'none' | 'chest-pa-erect' | 'chest-ap-supine';
  metalRemoved: boolean;
  erectPaSelected: boolean;
  shouldersForward: boolean;
  rotationDeg: number;
  crAngleDeg: number;
  breathPhase: number;
  breathHeld: boolean;
  breathQuality: number;
  t7Centered: boolean;
  collimation: CollimationBounds;
  markerSide: MarkerPlacement;
  kvp: number;
  mas: number;
  sid: number;
  verifyDone: boolean;
  positionDone: boolean;
  collimateDone: boolean;
  techniqueReady: boolean;
  stepIndex: number;
  lastEvaluation: ChestPAEvaluation | null;
  sessionComplete: boolean;
  sessionFailedOut: boolean;
}

/** Coordinates interactive 6-projection radiography simulation state across XRayRoomScene and UIScene HUD. */
export class ProcedureSystem {
  private activeCase: ClinicalCaseRecord = CHEST_PA_COMPAT;
  private state: ProcedureSnapshot = this.createInitialState(CHEST_PA_COMPAT);

  getAllCases(): readonly ClinicalCaseRecord[] {
    if (!getFeatureFlags().cases2to5) {
      return [CHEST_PA_COMPAT];
    }
    return CLINICAL_CASES;
  }

  getActiveCase(): ClinicalCaseRecord {
    return this.activeCase;
  }

  selectCase(caseId: string): ProcedureSnapshot {
    const found = this.getAllCases().find((c) => c.id === caseId) ?? CHEST_PA_COMPAT;
    this.activeCase = found;
    this.state = this.createInitialState(found);
    this.emitStepUpdate();
    eventBus.emit('xray:case-changed', { caseId: found.id });
    return this.getSnapshot();
  }

  createInitialState(caseRec: ClinicalCaseRecord = this.activeCase): ProcedureSnapshot {
    const mods = skillTreeSystem.getModifiers();
    const maxHearts = caseRec.maxRetakes + mods.extraRetakeHearts;
    const initRot = caseRec.id === 'chest-pa' ? 5 : caseRec.pose.targetRotationDeg >= 80 ? 75 : 8;
    const initCr = caseRec.pose.crAngleTargetDeg !== 0 ? 0 : 0;
    return {
      caseId: caseRec.id,
      viewMode: caseRec.viewMode,
      activeStation: 'patient',
      maxHearts,
      heartsRemaining: maxHearts,
      retakesUsed: 0,
      idMatched: false,
      dobMatched: false,
      orderChoice: 'none',
      metalRemoved: false,
      erectPaSelected: false,
      shouldersForward: false,
      rotationDeg: initRot,
      crAngleDeg: initCr,
      breathPhase: 0.3,
      breathHeld: false,
      breathQuality: 0.35,
      t7Centered: false,
      collimation: { left: 0.04, right: 0.96, top: 0.03, bottom: 0.97 },
      markerSide: 'none',
      kvp: caseRec.initialTechnique.kvp,
      mas: caseRec.initialTechnique.mas,
      sid: caseRec.initialTechnique.sid,
      verifyDone: false,
      positionDone: false,
      collimateDone: false,
      techniqueReady: false,
      stepIndex: 0,
      lastEvaluation: null,
      sessionComplete: false,
      sessionFailedOut: false,
    };
  }

  resetCase(caseId?: string): ProcedureSnapshot {
    if (caseId) {
      return this.selectCase(caseId);
    }
    this.state = this.createInitialState(this.activeCase);
    this.emitStepUpdate();
    return this.getSnapshot();
  }

  getSnapshot(): ProcedureSnapshot {
    return {
      ...this.state,
      collimation: { ...this.state.collimation },
    };
  }

  setStation(station: XRayStationId): void {
    this.state.activeStation = station;
    this.recomputeProgress();
  }

  toggleIdMatched(val = true): void {
    this.state.idMatched = val;
    this.recomputeProgress();
  }

  toggleDobMatched(val = true): void {
    this.state.dobMatched = val;
    this.recomputeProgress();
  }

  setOrderChoice(choice: ProcedureSnapshot['orderChoice']): void {
    this.state.orderChoice = choice;
    this.recomputeProgress();
  }

  removeMetalArtifact(): void {
    this.state.metalRemoved = true;
    this.recomputeProgress();
  }

  setErectPa(val: boolean): void {
    this.state.erectPaSelected = val;
    this.recomputeProgress();
  }

  setShouldersForward(val: boolean): void {
    this.state.shouldersForward = val;
    this.recomputeProgress();
  }

  adjustRotationDeg(delta: number): void {
    const minRot = this.activeCase.id === 'chest-pa' ? -8 : -15;
    const maxRot = this.activeCase.id === 'chest-pa' ? 8 : 105;
    this.state.rotationDeg = Math.max(minRot, Math.min(maxRot, Math.round((this.state.rotationDeg + delta) * 2) / 2));
    eventBus.emit('pose:jointChanged', { jointId: 'spine_thoracic', angleDeg: this.state.rotationDeg });
    this.recomputeProgress();
  }

  setRotationDeg(val: number): void {
    const minRot = this.activeCase.id === 'chest-pa' ? -8 : -15;
    const maxRot = this.activeCase.id === 'chest-pa' ? 8 : 105;
    this.state.rotationDeg = Math.max(minRot, Math.min(maxRot, val));
    eventBus.emit('pose:jointChanged', { jointId: 'spine_thoracic', angleDeg: this.state.rotationDeg });
    this.recomputeProgress();
  }

  adjustCrAngleDeg(delta: number): void {
    this.state.crAngleDeg = Math.max(-20, Math.min(20, Math.round(this.state.crAngleDeg + delta)));
    eventBus.emit('pose:jointChanged', { jointId: 'tube_cr', angleDeg: this.state.crAngleDeg });
    this.recomputeProgress();
  }

  setCrAngleDeg(val: number): void {
    this.state.crAngleDeg = Math.max(-20, Math.min(20, Math.round(val)));
    eventBus.emit('pose:jointChanged', { jointId: 'tube_cr', angleDeg: this.state.crAngleDeg });
    this.recomputeProgress();
  }

  /** Updates live breath oscillation wave (called by scene update when breathing cue active). */
  setBreathWave(phase: number): void {
    if (this.state.breathHeld) return;
    this.state.breathPhase = Math.max(0, Math.min(1, phase));
  }

  /** Commands patient to hold breath / stabilize limb cleanly. */
  holdBreathAtCurrentOrFull(forceFull = false): void {
    if (!this.activeCase.pose.requiresBreathHold) {
      this.state.breathPhase = 0.96;
      this.state.breathQuality = 0.96;
      this.state.breathHeld = true;
      this.recomputeProgress();
      return;
    }
    const mods = skillTreeSystem.getModifiers();
    const threshold = Math.max(0.4, 0.65 - mods.breathWindowBonus);
    if (forceFull) {
      this.state.breathPhase = 0.96;
      this.state.breathQuality = 0.96;
    } else {
      const q = this.state.breathPhase >= threshold ? Math.max(0.84, this.state.breathPhase) : this.state.breathPhase;
      this.state.breathQuality = q;
    }
    this.state.breathHeld = true;
    this.recomputeProgress();
  }

  releaseBreath(): void {
    this.state.breathHeld = false;
    this.recomputeProgress();
  }

  setT7Centered(val: boolean): void {
    this.state.t7Centered = val;
    this.recomputeProgress();
  }

  setCollimation(bounds: Partial<CollimationBounds>): void {
    const next = { ...this.state.collimation, ...bounds };
    next.left = Math.max(0.02, Math.min(0.4, next.left));
    next.right = Math.max(0.6, Math.min(0.98, next.right));
    next.top = Math.max(0.02, Math.min(0.35, next.top));
    next.bottom = Math.max(0.65, Math.min(0.98, next.bottom));
    const ideal = this.activeCase.pose.idealCollimation;
    if (skillTreeSystem.getModifiers().collimationSnap) {
      if (Math.abs(next.left - ideal.left) < 0.04) next.left = ideal.left;
      if (Math.abs(next.right - ideal.right) < 0.04) next.right = ideal.right;
      if (Math.abs(next.top - ideal.top) < 0.04) next.top = ideal.top;
      if (Math.abs(next.bottom - ideal.bottom) < 0.04) next.bottom = ideal.bottom;
    }
    this.state.collimation = next;
    this.recomputeProgress();
  }

  applyPresetTightCollimation(): void {
    this.state.t7Centered = true;
    this.state.collimation = { ...this.activeCase.pose.idealCollimation };
    this.recomputeProgress();
  }

  setMarkerSide(side: MarkerPlacement): void {
    this.state.markerSide = side;
    this.recomputeProgress();
  }

  stepKvp(delta: number): void {
    this.state.kvp = clampKvp(this.state.kvp + delta);
    this.recomputeProgress();
  }

  stepMas(deltaSteps: number): void {
    this.state.mas = stepMasRenard(this.state.mas, deltaSteps);
    this.recomputeProgress();
  }

  stepSid(deltaCm: number): void {
    this.state.sid = clampSid(this.state.sid + deltaCm);
    this.recomputeProgress();
  }

  setTechniqueDirect(kvp: number, mas: number, sid: number): void {
    this.state.kvp = clampKvp(kvp);
    this.state.mas = mas;
    this.state.sid = clampSid(sid);
    this.recomputeProgress();
  }

  getInputForEval(): ChestPAInput {
    return {
      idMatched: this.state.idMatched,
      dobMatched: this.state.dobMatched,
      orderCorrect: this.state.orderChoice === 'chest-pa-erect',
      metalRemoved: this.state.metalRemoved,
      erectPaSelected: this.state.erectPaSelected,
      shouldersForward: this.state.shouldersForward,
      rotationDeg: this.state.rotationDeg,
      breathQuality: this.state.breathHeld ? this.state.breathQuality : 0.45,
      t7Centered: this.state.t7Centered,
      collimation: this.state.collimation,
      markerSide: this.state.markerSide,
      kvp: this.state.kvp,
      mas: this.state.mas,
      sid: this.state.sid,
      habitusFactor: this.activeCase.patient.habitusFactor,
    };
  }

  private runEvaluation(): ChestPAEvaluation {
    if (this.activeCase.id === 'chest-pa') {
      return evaluateChestPA(this.getInputForEval(), this.activeCase.weights);
    }

    const poseRes = evaluatePoseSpec(
      this.activeCase.pose,
      {
        postureSelected: this.state.erectPaSelected,
        aidApplied: this.state.shouldersForward,
        rotationDeg: this.state.rotationDeg,
        crAngleDeg: this.state.crAngleDeg,
        breathHeld: this.state.breathHeld,
        breathQuality: this.state.breathHeld ? this.state.breathQuality : 0.45,
        centered: this.state.t7Centered,
        collimation: this.state.collimation,
        markerSide: this.state.markerSide,
      },
      {
        position: this.activeCase.weights.position,
        collimate: this.activeCase.weights.collimate,
        marker: this.activeCase.weights.marker,
      },
    );

    return evaluateClinicalCase(this.activeCase, {
      idMatched: this.state.idMatched,
      dobMatched: this.state.dobMatched,
      orderCorrect: this.state.orderChoice === 'chest-pa-erect',
      metalRemoved: this.state.metalRemoved,
      postureSelected: this.state.erectPaSelected,
      aidApplied: this.state.shouldersForward,
      rotationDeg: this.state.rotationDeg,
      crAngleDeg: this.state.crAngleDeg,
      breathHeld: this.state.breathHeld,
      breathQuality: this.state.breathHeld ? this.state.breathQuality : 0.45,
      centered: this.state.t7Centered,
      collimation: this.state.collimation,
      markerSide: this.state.markerSide,
      kvp: this.state.kvp,
      mas: this.state.mas,
      sid: this.state.sid,
      poseScore: poseRes.positionScore,
      collimateScore: poseRes.collimateScore,
      markerScore: poseRes.markerScore,
      anatomyClipped: poseRes.anatomyClipped,
      tooWide: poseRes.tooWide,
      scatterFogBonus: poseRes.scatterFogBonus,
      poseStrengthsTh: poseRes.strengthsTh,
      poseStrengthsEn: poseRes.strengthsEn,
      poseImprovementsTh: poseRes.improvementsTh,
      poseImprovementsEn: poseRes.improvementsEn,
    });
  }

  /** Fires clinical X-ray exposure, scores procedure, manages ALARA retake quota & XP/Quest rewards. */
  expose(): ChestPAEvaluation {
    if (this.state.sessionComplete || this.state.sessionFailedOut) {
      return this.state.lastEvaluation ?? this.runEvaluation();
    }

    const evaluation = this.runEvaluation();
    this.state.lastEvaluation = evaluation;
    eventBus.emit('audio:play', { cue: 'xray_expose' });

    if (evaluation.passed) {
      this.state.sessionComplete = true;
      this.state.stepIndex = 4;

      const mods = skillTreeSystem.getModifiers();
      const equip = equipmentSystem.getSummary();
      const verifyMult = this.state.verifyDone ? 1 + mods.verifyXpMult + equip.extraXpMult : 1 + equip.extraXpMult;
      const baseXp = Math.round((80 + evaluation.totalScore) * verifyMult);
      const lowDoseBonus =
        this.state.retakesUsed === 0 && Math.abs(evaluation.physics.deviationIndex) <= 1
          ? 1 + mods.lowDoseCoinBonus + equip.extraCoinMult
          : 1 + equip.extraCoinMult;
      const baseCoins = Math.round((60 + evaluation.totalScore) * lowDoseBonus);

      gameStore.mutateProfile('case_complete', (draft) => {
        draft.xp += baseXp;
        draft.coins += baseCoins;
        draft.missions += 1;
        if (!draft.completedCases.includes(this.activeCase.id)) {
          draft.completedCases.push(this.activeCase.id);
        }
        draft.bestScores[this.activeCase.id] = Math.max(
          draft.bestScores[this.activeCase.id] ?? 0,
          evaluation.totalScore,
        );
      });

      if (this.activeCase.id === 'chest-pa') {
        questSystem.completeObjective('q2-chest-pa', 'obj-chest-pa');
      }
      achievementSystem.syncAllFromProfile();
      if (this.state.retakesUsed === 0) {
        achievementSystem.unlock('no-retake');
      }
      if (
        (evaluation.grade === 'A' || evaluation.grade === 'S') &&
        Math.abs(evaluation.physics.deviationIndex) <= 1.0
      ) {
        achievementSystem.unlock('alara-hero');
      }
      eventBus.emit('audio:play', { cue: 'level_up' });
    } else {
      this.state.retakesUsed += 1;
      this.state.heartsRemaining = Math.max(0, this.state.heartsRemaining - 1);
      eventBus.emit('audio:play', { cue: 'error' });
      if (this.state.heartsRemaining === 0) {
        this.state.sessionFailedOut = true;
        gameStore.mutateProfile('case_complete', (draft) => {
          draft.bestScores[this.activeCase.id] = Math.max(
            draft.bestScores[this.activeCase.id] ?? 0,
            evaluation.totalScore,
          );
        });
      }
    }

    this.emitStepUpdate();
    eventBus.emit('xray:exposed', {
      score: evaluation.totalScore,
      rank: evaluation.grade,
      passed: evaluation.passed,
    });
    return evaluation;
  }

  getActiveCoachingTip(): string {
    const locale = getLocale();
    const s = this.state;
    const c = this.activeCase;
    const mods = skillTreeSystem.getModifiers();
    if (!s.verifyDone) {
      return locale === 'en'
        ? `1) Click Patient: verify ${c.patient.hn}, DOB, order (${c.patient.orderName}) & remove metal.`
        : `1) กดตรวจผู้ป่วย: ยืนยัน ${c.patient.hn}+วันเกิด เลือก ${c.patient.orderName} และถอดโลหะ`;
    }
    if (!s.positionDone) {
      return locale === 'en'
        ? `2) Set ${c.pose.postureLabelEn}, rot ${c.pose.targetRotationDeg}° (CR ${c.pose.crAngleTargetDeg}°) & hold.`
        : `2) จัดท่า ${c.short}, มุมตัว ${c.pose.targetRotationDeg}° (CR ${c.pose.crAngleTargetDeg}°) และกลั้น/ตรึง`;
    }
    if (!s.collimateDone) {
      return locale === 'en'
        ? `3) Tube/Bucky: center ${c.pose.landmarkName}, collimate cleanly & place ${c.pose.requiredMarker} Marker.`
        : `3) สถานีหลอด: เล็ง ${c.pose.landmarkName}, บีบ Collimation และวาง Marker ${c.pose.requiredMarker}`;
    }
    if (mods.show15PctHint && s.kvp < c.targetTechnique.kvpMin) {
      return locale === 'en'
        ? `Tip! Target ${c.short}: ${c.targetTechnique.kvpIdeal} kVp, ~${c.targetTechnique.masIdeal} mAs, ${c.targetTechnique.sidIdeal} cm!`
        : `Tip! กฎ 15%: สำหรับ ${c.short} แนะนำ ${c.targetTechnique.kvpIdeal} kVp, ${c.targetTechnique.masIdeal} mAs, SID ${c.targetTechnique.sidIdeal} cm`;
    }
    return locale === 'en'
      ? `Set ${c.targetTechnique.kvpMin}–${c.targetTechnique.kvpMax} kVp, ${c.targetTechnique.masIdeal} mAs, ${c.targetTechnique.sidIdeal} cm and EXPOSE!`
      : `ตั้งค่า ${c.targetTechnique.kvpMin}–${c.targetTechnique.kvpMax} kVp, ${c.targetTechnique.masIdeal} mAs, ${c.targetTechnique.sidIdeal} cm แล้วกด EXPOSE!`;
  }

  private recomputeProgress(): void {
    const s = this.state;
    const c = this.activeCase;
    const prevV = s.verifyDone;
    const prevP = s.positionDone;
    const prevC = s.collimateDone;

    s.verifyDone = s.idMatched && s.dobMatched && s.orderChoice === 'chest-pa-erect' && s.metalRemoved;

    const rotOk = Math.abs(s.rotationDeg - c.pose.targetRotationDeg) <= c.pose.rotationToleranceDeg;
    const crOk = Math.abs(s.crAngleDeg - c.pose.crAngleTargetDeg) <= c.pose.crAngleToleranceDeg;
    const breathOk = !c.pose.requiresBreathHold ? s.breathHeld : s.breathHeld && s.breathQuality >= 0.72;
    s.positionDone = s.erectPaSelected && s.shouldersForward && rotOk && crOk && breathOk;

    const col = s.collimation;
    const ideal = c.pose.idealCollimation;
    s.collimateDone =
      s.t7Centered &&
      col.left >= ideal.left - 0.06 &&
      col.left <= ideal.left + 0.06 &&
      col.right >= ideal.right - 0.06 &&
      col.right <= ideal.right + 0.06 &&
      col.top >= ideal.top - 0.06 &&
      col.top <= ideal.top + 0.06 &&
      col.bottom >= ideal.bottom - 0.06 &&
      col.bottom <= ideal.bottom + 0.06 &&
      s.markerSide !== 'none';

    s.techniqueReady =
      s.kvp >= c.targetTechnique.kvpMin - 5 &&
      s.kvp <= c.targetTechnique.kvpMax + 10 &&
      Math.abs(s.sid - c.targetTechnique.sidIdeal) <= 30;

    if ((!prevV && s.verifyDone) || (!prevP && s.positionDone) || (!prevC && s.collimateDone)) {
      eventBus.emit('audio:play', { cue: 'step_ok' });
    }

    if (s.sessionComplete) s.stepIndex = 4;
    else if (s.collimateDone) s.stepIndex = 3;
    else if (s.positionDone) s.stepIndex = 2;
    else if (s.verifyDone) s.stepIndex = 1;
    else s.stepIndex = 0;

    this.emitStepUpdate();
  }

  private emitStepUpdate(): void {
    const completed: string[] = [];
    if (this.state.verifyDone) completed.push('verify');
    if (this.state.positionDone) completed.push('position');
    if (this.state.collimateDone) completed.push('collimate');
    if (this.state.techniqueReady) completed.push('technique');
    if (this.state.sessionComplete) completed.push('expose_review');
    eventBus.emit('xray:step-updated', { stepIndex: this.state.stepIndex, completedSteps: completed });
  }
}

export const procedureSystem = new ProcedureSystem();
