import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import { tryAddInventoryWithBagProtection } from '../core/SaveManager';
import dungeonsData from '../data/dungeons.json';
import { achievementSystem } from './AchievementSystem';
import { equipmentSystem } from './EquipmentSystem';

export interface DungeonEnemySpawn {
  id: string;
  kind: string;
  nameTh: string;
  nameEn: string;
  sprite: string;
  maxHp: number;
  x: number;
  y: number;
  scatterRateMs: number;
  boss: boolean;
}

export interface DungeonStageDef {
  stage: number;
  titleTh: string;
  titleEn: string;
  arenaBounds: { minX: number; maxX: number };
  enemies: DungeonEnemySpawn[];
}

export interface ClinicalBurstDef {
  id: string;
  triggerHpPct: number;
  titleTh: string;
  titleEn: string;
  promptTh: string;
  promptEn: string;
  choicesTh: string[];
  choicesEn: string[];
  correctIndex: number;
  hintByDrKengTh: string;
  hintByDrKengEn: string;
}

export interface DungeonDef {
  id: string;
  returnZone?: string;
  nameTh: string;
  nameEn: string;
  minLevel: number;
  advisoryOnly: boolean;
  difficulties?: Array<'normal' | 'advanced'>;
  stages: DungeonStageDef[];
  clinicalBursts: ClinicalBurstDef[];
  rewards: {
    baseCoins: number;
    baseXp: number;
    guaranteedDutyTokens: number;
    rarePool: string[];
    codexCardId?: string;
  };
}

export interface DungeonRunMetrics {
  burstSolvedCount: number;
  burstTotal: number;
  hitsTaken: number;
  elapsedSec: number;
  difficulty?: 'normal' | 'advanced';
  wavesCleared?: number;
  rareRoll?: number;
}

export interface DungeonScoreReport {
  runScore: number;
  grade: 'S' | 'A' | 'B' | 'C';
  alaraPerfection: boolean;
  xpAwarded: number;
  coinsAwarded: number;
  tokensAwarded: number;
  rareItemDropped: string | null;
  codexCardDropped: string | null;
  firstClearReward?: string | null;
  guaranteedCoreQty?: number;
  pityCounter: number;
  totalClears: number;
}

const DUNGEONS = dungeonsData as DungeonDef[];

/**
 * Pure TS Dungeon Score Rubric, Tactical Burst grading, Guaranteed Duty Token Pity (`dec.21`),
 * and Reward Disbursal Engine for Scatter Phantom Crypt (`dungeon.scatter_crypt`).
 */
export class DungeonSystem {
  getAllDungeons(): readonly DungeonDef[] {
    return DUNGEONS;
  }

  getDungeon(id = 'dungeon.scatter_crypt'): DungeonDef | undefined {
    return DUNGEONS.find((d) => d.id === id);
  }

  canEnterDungeon(
    dungeonId = 'dungeon.scatter_crypt',
    level = gameStore.getLevelInfo().level,
  ): { ok: boolean; minLevel: number; reason?: 'not_found' | 'level_too_low' } {
    const dg = this.getDungeon(dungeonId);
    if (!dg) return { ok: false, minLevel: 1, reason: 'not_found' };
    if (level < dg.minLevel) return { ok: false, minLevel: dg.minLevel, reason: 'level_too_low' };
    return { ok: true, minLevel: dg.minLevel };
  }

  getPityState(dungeonId = 'dungeon.scatter_crypt'): { clears: number; pity: number } {
    const qp = gameStore.getProfile().questProgress;
    return {
      clears: qp[`dg:${dungeonId}:clears`] ?? 0,
      pity: qp[`dg:${dungeonId}:pity`] ?? 0,
    };
  }

  evaluateRunScore(metrics: DungeonRunMetrics): {
    runScore: number;
    grade: 'S' | 'A' | 'B' | 'C';
    alaraPerfection: boolean;
  } {
    const burstRatio = metrics.burstTotal > 0 ? metrics.burstSolvedCount / metrics.burstTotal : 1;
    const tacticalAcc = Math.max(0, Math.min(100, burstRatio * 100));
    const alaraAvoid = Math.max(0, 100 - Math.max(0, metrics.hitsTaken) * 10);
    const elapsed = Math.max(1, metrics.elapsedSec);
    const timeEff = elapsed <= 120 ? 100 : Math.max(40, 100 - Math.floor((elapsed - 120) / 3));

    const runScore = Math.round(0.45 * tacticalAcc + 0.3 * alaraAvoid + 0.25 * timeEff);
    const grade: 'S' | 'A' | 'B' | 'C' = runScore >= 90 ? 'S' : runScore >= 78 ? 'A' : runScore >= 62 ? 'B' : 'C';
    const alaraPerfection = metrics.hitsTaken <= 2 && metrics.burstSolvedCount >= metrics.burstTotal;
    return { runScore, grade, alaraPerfection };
  }

  recordDungeonClear(dungeonId: string, metrics: DungeonRunMetrics, forceRareDropForTest = false): DungeonScoreReport {
    const dg = this.getDungeon(dungeonId) ?? DUNGEONS[0];
    const evalRes = this.evaluateRunScore(metrics);
    const eq = equipmentSystem.getSummary();

    const diffMult = metrics.difficulty === 'advanced' ? 1.5 : 1.0;
    const waveBonusCoins =
      typeof metrics.wavesCleared === 'number'
        ? Math.max(0, metrics.wavesCleared) * 20
        : dg.id === 'dungeon.noise_lab'
          ? dg.stages.length * 20
          : 0;
    const rawCoins = Math.round(
      (dg.rewards.baseCoins + waveBonusCoins) *
        diffMult *
        (evalRes.alaraPerfection ? 1.15 : 1.0) *
        (1 + eq.extraCoinMult),
    );
    const xpAwarded = Math.round(dg.rewards.baseXp * diffMult * (1 + eq.extraXpMult));
    const tokensAwarded = Math.round(dg.rewards.guaranteedDutyTokens * diffMult) + (evalRes.alaraPerfection ? 1 : 0);

    let finalClears = 0;
    let nextPity = 0;
    let rareDropped: string | null = null;
    let cardDropped: string | null = null;
    let firstClearReward: string | null = null;
    let guaranteedCoreQty = 0;

    gameStore.mutateProfile('case_complete', (draft) => {
      const clearKey = `dg:${dg.id}:clears`;
      const pityKey = `dg:${dg.id}:pity`;
      finalClears = (draft.questProgress[clearKey] ?? 0) + 1;
      const curPity = (draft.questProgress[pityKey] ?? 0) + 1;
      const pityCap = dg.id === 'dungeon.noise_lab' ? 5 : 6;
      const rolled10Pct =
        dg.id === 'dungeon.noise_lab' &&
        (typeof metrics.rareRoll === 'number' ? metrics.rareRoll : Math.random()) < 0.1;

      const dropByPerfectFirstOrStreak =
        forceRareDropForTest ||
        curPity >= pityCap ||
        rolled10Pct ||
        (evalRes.grade === 'S' && metrics.hitsTaken === 0 && finalClears % 2 === 1);
      if (dropByPerfectFirstOrStreak && dg.rewards.rarePool.length > 0) {
        rareDropped = dg.rewards.rarePool[(finalClears - 1) % dg.rewards.rarePool.length];
        tryAddInventoryWithBagProtection(draft.inventory, rareDropped, 1);
        nextPity = 0;
      } else {
        nextPity = curPity;
      }

      if (dg.id === 'dungeon.noise_lab') {
        const coreQty = metrics.difficulty === 'advanced' ? 2 : 1;
        const coreRes = tryAddInventoryWithBagProtection(draft.inventory, 'mat-noise-king-core', coreQty);
        guaranteedCoreQty = coreRes.added;
        if (finalClears === 1) {
          firstClearReward = 'title-noise-breaker';
          tryAddInventoryWithBagProtection(draft.inventory, 'title-noise-breaker', 1);
          draft.skillPoints += 2;
        }
        draft.combatRecords = {
          ...(draft.combatRecords ?? {}),
          noiseLabClears: (draft.combatRecords?.noiseLabClears ?? 0) + 1,
          noiseLabAdvancedClears:
            (draft.combatRecords?.noiseLabAdvancedClears ?? 0) + (metrics.difficulty === 'advanced' ? 1 : 0),
          noiseLabBestSec:
            typeof draft.combatRecords?.noiseLabBestSec === 'number'
              ? Math.min(draft.combatRecords.noiseLabBestSec, Math.max(1, metrics.elapsedSec))
              : Math.max(1, metrics.elapsedSec),
          totalBossDefeats: (draft.combatRecords?.totalBossDefeats ?? 0) + 1,
        };
      } else {
        draft.combatRecords = {
          ...(draft.combatRecords ?? {}),
          totalBossDefeats: (draft.combatRecords?.totalBossDefeats ?? 0) + 1,
        };
      }

      if (dg.rewards.codexCardId && (evalRes.grade !== 'C' || finalClears >= 2)) {
        cardDropped = dg.rewards.codexCardId;
        if ((draft.inventory[cardDropped] ?? 0) === 0) {
          tryAddInventoryWithBagProtection(draft.inventory, cardDropped, 1);
        }
        if (!draft.codexCards.includes(cardDropped)) {
          draft.codexCards.push(cardDropped);
        }
      }

      draft.questProgress[clearKey] = finalClears;
      draft.questProgress[pityKey] = nextPity;
      draft.clearedDungeons[dg.id] = {
        clears: finalClears,
        bestScore: Math.max(draft.clearedDungeons[dg.id]?.bestScore ?? 0, evalRes.runScore),
        pityCounter: nextPity,
      };
      draft.xp += xpAwarded;
      draft.coins += rawCoins;
      draft.dutyTokens += tokensAwarded;
      draft.missions += 1;
      draft.bestScores[dg.id] = Math.max(draft.bestScores[dg.id] ?? 0, evalRes.runScore);
      if (!draft.completedCases.includes(dg.id)) draft.completedCases.push(dg.id);
      const bossId = dg.stages[dg.stages.length - 1]?.enemies[0]?.kind ?? 'boss.lord_scatter';
      if (!draft.legacyState.defeatedMonsters.includes(bossId)) {
        draft.legacyState.defeatedMonsters.push(bossId);
      }
      const nextMayaRep = Math.min(100, (draft.mentorshipRep['mentor-maya'] ?? 0) + 10);
      draft.mentorshipRep['mentor-maya'] = nextMayaRep;
      draft.legacyState.relationships['mentor-maya'] = nextMayaRep;
    });

    achievementSystem.unlock('scatter-crypt-clear');
    achievementSystem.syncAllFromProfile();

    const isEn = getLocale() === 'en';
    eventBus.emit('audio:play', { cue: 'level_up' });
    eventBus.emit('toast:show', {
      message: isEn
        ? `Cleared ${dg.nameEn} (${evalRes.grade})! +${rawCoins} G, +${tokensAwarded} Duty Tokens`
        : `พิชิต ${dg.nameTh} (${evalRes.grade})! +${rawCoins} G, +${tokensAwarded} Duty Tokens`,
      tone: 'success',
    });

    return {
      runScore: evalRes.runScore,
      grade: evalRes.grade,
      alaraPerfection: evalRes.alaraPerfection,
      xpAwarded,
      coinsAwarded: rawCoins,
      tokensAwarded,
      rareItemDropped: rareDropped,
      codexCardDropped: cardDropped,
      firstClearReward,
      guaranteedCoreQty,
      pityCounter: nextPity,
      totalClears: finalClears,
    };
  }
}

export const dungeonSystem = new DungeonSystem();
