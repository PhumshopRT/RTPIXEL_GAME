import { beforeEach, describe, expect, it } from 'vitest';
import { gameStore } from '../../src/core/GameStore';
import { dungeonSystem } from '../../src/systems/DungeonSystem';
import { fellowSystem } from '../../src/systems/FellowSystem';

describe('Phase 4 Scatter Phantom Crypt & AI Clinical Fellows', () => {
  beforeEach(() => {
    const map = new Map<string, string>();
    gameStore.initFromStorage({
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => map.set(k, v),
      removeItem: (k: string) => map.delete(k),
    });
    gameStore.resetSave();
    fellowSystem.resetToDefaultsForTest();
  });

  it('provides 3 AI Clinical Fellows, dynamic scaling, <65% Calm Wave heal trigger & async lobby ghosts', () => {
    expect(fellowSystem.getAllFellows()).toHaveLength(3);
    expect(fellowSystem.getActiveFellows()).toHaveLength(3);
    expect(fellowSystem.getLobbyGhosts().length).toBeGreaterThanOrEqual(2);

    const summary = fellowSystem.getTeamSummary();
    expect(summary.scatterResPct).toBe(30); // Sompong 25 + Mali 5
    expect(summary.dpsBonus).toBe(15); // 4 + 3 + 8
    expect(summary.hasHintAi).toBe(true);

    // Mali <65% auto-heal triggers smoothly & respects 7.5s cooldown
    expect(fellowSystem.shouldAutoHeal(80, 100, 0, 10000)).toBe(0);
    expect(fellowSystem.shouldAutoHeal(60, 100, 0, 10000)).toBe(22);
    expect(fellowSystem.shouldAutoHeal(50, 100, 10000, 12000)).toBe(0);
    expect(fellowSystem.shouldAutoHeal(50, 100, 10000, 18000)).toBe(22);

    // Scaling matches Solo 1.0x vs 4P Co-op 3.0x
    expect(fellowSystem.getPartyScaling(1)).toMatchObject({ enemyHpMultiplier: 1.0, burstTimerSec: 20 });
    expect(fellowSystem.getPartyScaling(4)).toMatchObject({ enemyHpMultiplier: 3.0, coinXpBonusPct: 25 });
  });

  it('computes Dungeon Grade S/A/B/C accurately with ALARA Perfection bonus & guaranteed 6-run Pity drop', () => {
    const perfS = dungeonSystem.evaluateRunScore({
      burstSolvedCount: 2,
      burstTotal: 2,
      hitsTaken: 0,
      elapsedSec: 75,
    });
    expect(perfS).toEqual({ runScore: 100, grade: 'S', alaraPerfection: true });

    const gradeB = dungeonSystem.evaluateRunScore({
      burstSolvedCount: 1,
      burstTotal: 2,
      hitsTaken: 3,
      elapsedSec: 160,
    });
    expect(gradeB.alaraPerfection).toBe(false);
    expect(['B', 'C']).toContain(gradeB.grade);

    // Simulate 5 imperfect runs then 6th run -> 100% Guaranteed Pity Rare Blueprint drop!
    for (let i = 1; i <= 5; i++) {
      const r = dungeonSystem.recordDungeonClear('dungeon.scatter_crypt', {
        burstSolvedCount: 1,
        burstTotal: 2,
        hitsTaken: 4,
        elapsedSec: 110,
      });
      expect(r.xpAwarded).toBe(450);
      expect(r.coinsAwarded).toBe(180);
      expect(r.tokensAwarded).toBe(2);
      expect(r.pityCounter).toBe(i);
    }

    const sixth = dungeonSystem.recordDungeonClear('dungeon.scatter_crypt', {
      burstSolvedCount: 1,
      burstTotal: 2,
      hitsTaken: 4,
      elapsedSec: 110,
    });
    expect(sixth.pityCounter).toBe(0);
    expect(sixth.rareItemDropped).toBeTruthy();

    const p = gameStore.getProfile();
    expect(p.dutyTokens).toBe(12);
    expect(p.achievements).toContain('scatter-crypt-clear');
    expect(p.legacyState.defeatedMonsters).toContain('boss.lord_scatter');
  });
});
