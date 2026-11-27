import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import fellowsData from '../data/fellows.json';

export interface FellowDef {
  id: string;
  nameTh: string;
  nameEn: string;
  role: 'tank' | 'healer' | 'dps_hint';
  roleIndex: number;
  descTh: string;
  descEn: string;
  skillNameTh: string;
  skillNameEn: string;
  bonusScatterResPct: number;
  healPctOnLowShield: number;
  dpsBonus: number;
  unlockedByDefault: boolean;
}

export interface AsyncGhostEntry {
  id: string;
  handle: string;
  specLabel: string;
  level: number;
  bestGrade: 'S' | 'A';
  roleIndex: number;
  messageTh: string;
  messageEn: string;
}

export interface PartyScalingSpec {
  humanCount: number;
  aiCount: number;
  enemyHpMultiplier: number;
  burstTimerSec: number;
  coinXpBonusPct: number;
}

const FELLOWS = fellowsData as FellowDef[];

const ASYNC_GHOSTS: AsyncGhostEntry[] = [
  {
    id: 'ghost-senior-ploi',
    handle: 'P_Ploi_RT32',
    specLabel: 'MRI Spec · Lv.32',
    level: 32,
    bestGrade: 'S',
    roleIndex: 2,
    messageTh: 'สวัสดีรุ่นน้อง! อย่าลืมกฎ +15% kVp กับบีบ Collimator ช่วยลด scatter ใน Scatter Crypt ได้เยอะเลย!',
    messageEn: 'Hey junior! Remember +15% kVp & tight collimation inside Scatter Crypt!',
  },
  {
    id: 'ghost-intern-non',
    handle: 'Non_XRay18',
    specLabel: 'X-Ray Spec · Lv.18',
    level: 18,
    bestGrade: 'A',
    roleIndex: 4,
    messageTh: 'ลองแวะอัปเกรด Lead Apron ที่ Craft Bench ใน QA Lab ก่อนลงดันเจี้ยนดูนะ!',
    messageEn: 'Upgrade your Lead Apron at the QA Lab Craft Bench before entering the Crypt!',
  },
];

/** Pure TS AI Clinical Fellows & Dynamic Party Scaling coordinator (`dec.11`) backed by Save v8. */
export class FellowSystem {
  getAllFellows(): readonly FellowDef[] {
    return FELLOWS;
  }

  getActiveFellows(): FellowDef[] {
    const saved = gameStore.getProfile().activeFellowIds ?? [];
    const active = FELLOWS.filter((f) => saved.includes(f.id));
    return active.length > 0 ? active : FELLOWS.slice(0, 3);
  }

  toggleFellow(fellowId: string): boolean {
    if (!FELLOWS.some((f) => f.id === fellowId)) return false;
    const current = this.getActiveFellows().map((f) => f.id);
    let next: string[];
    if (current.includes(fellowId)) {
      if (current.length <= 1) return false;
      next = current.filter((id) => id !== fellowId);
    } else if (current.length >= 3) {
      next = [...current.slice(1), fellowId];
    } else {
      next = [...current, fellowId];
    }
    gameStore.mutateProfile('settings', (draft) => {
      draft.activeFellowIds = next;
    });
    return true;
  }

  setActiveFellows(ids: string[]): void {
    const valid = ids.filter((id) => FELLOWS.some((f) => f.id === id)).slice(0, 3);
    if (valid.length === 0) return;
    gameStore.mutateProfile('settings', (draft) => {
      draft.activeFellowIds = valid;
    });
  }

  getTeamSummary(): {
    scatterResPct: number;
    dpsBonus: number;
    hasHealer: boolean;
    healAmount: number;
    hasHintAi: boolean;
  } {
    const team = this.getActiveFellows();
    return {
      scatterResPct: team.reduce((acc, f) => acc + f.bonusScatterResPct, 0),
      dpsBonus: team.reduce((acc, f) => acc + f.dpsBonus, 0),
      hasHealer: team.some((f) => f.healPctOnLowShield > 0),
      healAmount: team.reduce((acc, f) => acc + f.healPctOnLowShield, 0),
      hasHintAi: team.some((f) => f.role === 'dps_hint'),
    };
  }

  /** Evaluates Mali's automatic <65% Safety Shield rescue cooldown cleanly. */
  shouldAutoHeal(currentShield: number, maxShield: number, lastHealAtMs: number, nowMs: number): number {
    if (currentShield <= 0 || maxShield <= 0) return 0;
    const { hasHealer, healAmount } = this.getTeamSummary();
    if (!hasHealer || healAmount <= 0) return 0;
    if (currentShield / maxShield >= 0.65) return 0;
    if (nowMs - lastHealAtMs < 7500) return 0;
    return healAmount;
  }

  /** Dynamic party scaling table shared cleanly across Solo AI (Phase 4) & 2-4P Co-op (Phase 5). */
  getPartyScaling(humanCount = 1): PartyScalingSpec {
    const clampedHumans = Math.max(1, Math.min(4, Math.floor(humanCount)));
    const aiFill = Math.max(0, Math.min(this.getActiveFellows().length, 4 - clampedHumans));
    const multMap: Record<number, { mult: number; timer: number; bonus: number }> = {
      1: { mult: 1.0, timer: 20, bonus: 0 },
      2: { mult: 1.65, timer: 18, bonus: 10 },
      3: { mult: 2.35, timer: 18, bonus: 15 },
      4: { mult: 3.0, timer: 16, bonus: 25 },
    };
    const cfg = multMap[clampedHumans];
    return {
      humanCount: clampedHumans,
      aiCount: aiFill,
      enemyHpMultiplier: cfg.mult,
      burstTimerSec: cfg.timer,
      coinXpBonusPct: cfg.bonus,
    };
  }

  getLobbyGhosts(): readonly AsyncGhostEntry[] {
    return ASYNC_GHOSTS;
  }

  formatFellowStatusText(): string {
    const isEn = getLocale() === 'en';
    const team = this.getActiveFellows();
    return team.map((f) => (isEn ? f.nameEn : f.nameTh)).join(' + ');
  }

  resetToDefaultsForTest(): void {
    gameStore.mutateProfile('settings', (draft) => {
      draft.activeFellowIds = ['fellow.sompong', 'fellow.mali', 'fellow.dr_keng'];
    });
  }
}

export const fellowSystem = new FellowSystem();
