import { eventBus } from '../core/EventBus';
import { getFeatureFlags } from '../core/featureFlags';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import qaCasesData from '../data/qaCases.json';
import { achievementSystem } from './AchievementSystem';

export interface QaCaseDef {
  id: string;
  titleTh: string;
  titleEn: string;
  previewMode: 'chest_mottle' | 'chest_blur' | 'chest_scapula' | 'chest_fog' | 'cspine_cutoff';
  symptomTh: string;
  symptomEn: string;
  questionTh: string;
  questionEn: string;
  choicesTh: string[];
  choicesEn: string[];
  correctIndex: number;
  explainTh: string;
  explainEn: string;
  rewards: {
    xp: number;
    coins: number;
    dutyTokens: number;
    items: string[];
  };
}

export interface QaAttemptResult {
  passed: boolean;
  xpAwarded: number;
  coinsAwarded: number;
  dutyTokensAwarded: number;
  itemsAwarded: string[];
  explanation: string;
}

const QA_CASES = qaCasesData as QaCaseDef[];

/** Pure TS Image Quality & Defect Repair Engine (elevated Noise Lab for zone.ward_qa). */
export class QaEngine {
  getAllCases(): readonly QaCaseDef[] {
    return QA_CASES;
  }

  getCase(id: string): QaCaseDef | undefined {
    return QA_CASES.find((q) => q.id === id);
  }

  isCleared(id: string): boolean {
    return gameStore.getProfile().completedCases.includes(id);
  }

  submitAnswer(caseId: string, selectedIndex: number): QaAttemptResult {
    const def = this.getCase(caseId);
    const isEn = getLocale() === 'en';
    if (!def || !getFeatureFlags().noiseLab) {
      return {
        passed: false,
        xpAwarded: 0,
        coinsAwarded: 0,
        dutyTokensAwarded: 0,
        itemsAwarded: [],
        explanation: '',
      };
    }

    const passed = selectedIndex === def.correctIndex;
    let xpAwarded = 0;
    let coinsAwarded = 0;
    let dutyTokensAwarded = 0;
    let itemsAwarded: string[] = [];

    if (passed) {
      const firstClear = !this.isCleared(caseId);
      xpAwarded = firstClear ? def.rewards.xp : 20;
      coinsAwarded = firstClear ? def.rewards.coins : 35;
      dutyTokensAwarded = firstClear ? def.rewards.dutyTokens : 0;
      itemsAwarded = firstClear ? [...def.rewards.items] : [];

      gameStore.mutateProfile('case_complete', (draft) => {
        draft.xp += xpAwarded;
        draft.coins += coinsAwarded;
        draft.dutyTokens += dutyTokensAwarded;
        if (!draft.completedCases.includes(caseId)) {
          draft.completedCases.push(caseId);
        }
        draft.bestScores[caseId] = 100;
        for (const itemId of itemsAwarded) {
          draft.inventory[itemId] = (draft.inventory[itemId] ?? 0) + 1;
        }
        if (!draft.legacyState.defeatedMonsters.includes(caseId)) {
          draft.legacyState.defeatedMonsters.push(caseId);
        }
      });

      achievementSystem.syncAllFromProfile();
      eventBus.emit('audio:play', { cue: 'level_up' });
    } else {
      eventBus.emit('audio:play', { cue: 'error' });
    }

    return {
      passed,
      xpAwarded,
      coinsAwarded,
      dutyTokensAwarded,
      itemsAwarded,
      explanation: isEn ? def.explainEn : def.explainTh,
    };
  }
}

export const qaEngine = new QaEngine();
