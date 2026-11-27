import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import chestPaCase from '../data/cases/chest-pa.json';
import {
  clampKvp,
  clampSid,
  evaluateChestPA,
  stepMasRenard,
  type ChestPAEvaluation,
  type ChestPAInput,
  type CollimationBounds,
  type MarkerPlacement,
} from './ExposureModel';
import { questSystem } from './QuestSystem';
import { skillTreeSystem } from './SkillTreeSystem';
import { achievementSystem } from './AchievementSystem';

export type XRayStationId = 'patient' | 'tube' | 'console';

export interface ProcedureSnapshot {
  caseId: string;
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

/** Coordinates interactive Chest PA simulation state across XRayRoomScene and UIScene HUD. */
export class ProcedureSystem {
  private state: ProcedureSnapshot = this.createInitialState();

  createInitialState(): ProcedureSnapshot {
    const mods = skillTreeSystem.getModifiers();
    const maxHearts = chestPaCase.maxRetakes + mods.extraRetakeHearts;
    return {
      caseId: chestPaCase.id,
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
      rotationDeg: 5,
      breathPhase: 0.3,
      breathHeld: false,
      breathQuality: 0.35,
      t7Centered: false,
      collimation: { left: 0.04, right: 0.96, top: 0.03, bottom: 0.97 },
      markerSide: 'none',
      kvp: chestPaCase.initialTechnique.kvp,
      mas: chestPaCase.initialTechnique.mas,
      sid: chestPaCase.initialTechnique.sid,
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

  resetCase(): ProcedureSnapshot {
    this.state = this.createInitialState();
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
    this.state.rotationDeg = Math.max(-8, Math.min(8, Math.round((this.state.rotationDeg + delta) * 2) / 2));
    this.recomputeProgress();
  }

  setRotationDeg(val: number): void {
    this.state.rotationDeg = Math.max(-8, Math.min(8, val));
    this.recomputeProgress();
  }

  /** Updates live breath oscillation wave (called by scene update when breathing cue active). */
  setBreathWave(phase: number): void {
    if (this.state.breathHeld) return;
    this.state.breathPhase = Math.max(0, Math.min(1, phase));
  }

  /** Commands patient to hold breath; skill pc-calm-breath enlarges full-inspiration timing window cleanly. */
  holdBreathAtCurrentOrFull(forceFull = false): void {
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
    // Enforce sane ordering
    next.left = Math.max(0.02, Math.min(0.4, next.left));
    next.right = Math.max(0.6, Math.min(0.98, next.right));
    next.top = Math.max(0.02, Math.min(0.35, next.top));
    next.bottom = Math.max(0.65, Math.min(0.98, next.bottom));
    if (skillTreeSystem.getModifiers().collimationSnap) {
      if (Math.abs(next.left - 0.11) < 0.04) next.left = 0.11;
      if (Math.abs(next.right - 0.89) < 0.04) next.right = 0.89;
      if (Math.abs(next.top - 0.08) < 0.04) next.top = 0.08;
      if (Math.abs(next.bottom - 0.92) < 0.04) next.bottom = 0.92;
    }
    this.state.collimation = next;
    this.recomputeProgress();
  }

  applyPresetTightCollimation(): void {
    this.state.t7Centered = true;
    this.state.collimation = { left: 0.11, right: 0.89, top: 0.08, bottom: 0.92 };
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
      habitusFactor: chestPaCase.patient.habitusFactor,
    };
  }

  /** Fires clinical X-ray exposure, scores procedure, manages ALARA retake quota & XP/Quest rewards. */
  expose(): ChestPAEvaluation {
    if (this.state.sessionComplete || this.state.sessionFailedOut) {
      return this.state.lastEvaluation ?? evaluateChestPA(this.getInputForEval(), chestPaCase.weights);
    }

    const evaluation = evaluateChestPA(this.getInputForEval(), chestPaCase.weights);
    this.state.lastEvaluation = evaluation;
    eventBus.emit('audio:play', { cue: 'xray_expose' });

    if (evaluation.passed) {
      this.state.sessionComplete = true;
      this.state.stepIndex = 4;

      const mods = skillTreeSystem.getModifiers();
      const verifyMult = this.state.verifyDone ? 1 + mods.verifyXpMult : 1;
      const baseXp = Math.round((80 + evaluation.totalScore) * verifyMult);
      const lowDoseBonus =
        this.state.retakesUsed === 0 && Math.abs(evaluation.physics.deviationIndex) <= 1
          ? 1 + mods.lowDoseCoinBonus
          : 1;
      const baseCoins = Math.round((60 + evaluation.totalScore) * lowDoseBonus);

      gameStore.mutateProfile('case_complete', (draft) => {
        draft.xp += baseXp;
        draft.coins += baseCoins;
        draft.missions += 1;
        if (!draft.completedCases.includes(chestPaCase.id)) {
          draft.completedCases.push(chestPaCase.id);
        }
        draft.bestScores[chestPaCase.id] = Math.max(draft.bestScores[chestPaCase.id] ?? 0, evaluation.totalScore);
      });

      questSystem.completeObjective('q2-chest-pa', 'obj-chest-pa');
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
          draft.bestScores[chestPaCase.id] = Math.max(draft.bestScores[chestPaCase.id] ?? 0, evaluation.totalScore);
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
    const mods = skillTreeSystem.getModifiers();
    if (!s.verifyDone) {
      return locale === 'en'
        ? '1) Click Patient: check Name+HN+DOB, confirm Chest PA Erect & remove necklace.'
        : '1) กดตรวจผู้ป่วย: ยืนยัน HN+วันเกิด เลือก Chest PA Erect และถอดสร้อยโลหะ';
    }
    if (!s.positionDone) {
      return locale === 'en'
        ? '2) Position PA Erect, roll shoulders forward (scapulae clear), center spine & hold 2nd deep breath.'
        : '2) จัดท่า PA Erect, ห่อไหล่เปิด Scapula, จัดแกนตรง และกลั้นหายใจเข้าครั้งที่ 2';
    }
    if (!s.collimateDone) {
      return locale === 'en'
        ? '3) Move to Tube/Bucky: center T7, collimate lung borders cleanly & place R/L Marker.'
        : '3) ไปที่หลอดเอกซเรย์: เล็ง T7, บีบ Collimation พอดีปอด และวาง R/L Marker';
    }
    if (mods.show15PctHint && s.kvp >= 95) {
      return locale === 'en'
        ? 'Tip! +15% kVp halves mAs. High-kVp (110–125) + 2.5 mAs + 180 cm SID fits Chest PA!'
        : 'Tip! กฎ 15%: เพิ่ม kVp 15% ช่วยลด mAs ลงครึ่งหนึ่ง แนะนำ 110–120 kVp, 2.5 mAs, 180 cm!';
    }
    return locale === 'en'
      ? 'Adjust kVp (110–125), mAs (2.5), SID (180 cm) and press EXPOSE!'
      : 'ตั้งค่า 110–120 kVp, 2.5 mAs, 180 cm แล้วกด EXPOSE เพื่อตรวจภาพรังสี!';
  }

  private recomputeProgress(): void {
    const s = this.state;
    const prevV = s.verifyDone;
    const prevP = s.positionDone;
    const prevC = s.collimateDone;

    s.verifyDone = s.idMatched && s.dobMatched && s.orderChoice === 'chest-pa-erect' && s.metalRemoved;
    s.positionDone =
      s.erectPaSelected &&
      s.shouldersForward &&
      Math.abs(s.rotationDeg) <= 2.5 &&
      s.breathHeld &&
      s.breathQuality >= 0.72;
    const col = s.collimation;
    s.collimateDone =
      s.t7Centered &&
      col.left >= 0.08 &&
      col.left <= 0.14 &&
      col.right >= 0.86 &&
      col.right <= 0.92 &&
      col.top >= 0.05 &&
      col.top <= 0.12 &&
      col.bottom >= 0.89 &&
      col.bottom <= 0.95 &&
      s.markerSide !== 'none';
    s.techniqueReady = s.kvp >= 100 && s.sid >= 150;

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
