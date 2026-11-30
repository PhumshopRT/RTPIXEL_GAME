import type { MonsterSpec } from './MonsterAI';
import { FIXED_TICK_MS } from './StatusSystem';
import type { CombatEntityState } from './types';

export interface BossRuntimeState {
  bossId: string;
  currentPhase: 1 | 2 | 3;
  triggeredBurstIds: Set<string>;
  startedAtTick: number;
  enraged: boolean;
}

export interface BossPhaseTransitionEvent {
  bossId: string;
  fromPhase: 1 | 2 | 3;
  toPhase: 1 | 2 | 3;
  hpPct: number;
  clinicalBurstId?: string;
  counterWindowMs?: number;
}

/**
 * Multi-phase Boss Script engine supporting 2-Phase Mini-Bosses (100 -> 50%),
 * 3-Phase Main Bosses (100 -> 70 -> 30%), Break/Clinical Burst Counter Windows, & Soft Enrage.
 */
export class BossScript {
  private readonly bosses = new Map<string, BossRuntimeState>();

  registerBoss(bossId: string, nowTick: number): void {
    if (!this.bosses.has(bossId)) {
      this.bosses.set(bossId, {
        bossId,
        currentPhase: 1,
        triggeredBurstIds: new Set(),
        startedAtTick: nowTick,
        enraged: false,
      });
    }
  }

  getState(bossId: string): BossRuntimeState | undefined {
    return this.bosses.get(bossId);
  }

  evaluateTick(
    boss: CombatEntityState,
    spec: MonsterSpec,
    nowTick: number,
  ): { transition?: BossPhaseTransitionEvent; newlyEnraged: boolean } {
    this.registerBoss(boss.id, nowTick);
    const rt = this.bosses.get(boss.id)!;
    if (boss.hp <= 0) return { newlyEnraged: false };

    let newlyEnraged = false;
    if (spec.enrageAfterSec && !rt.enraged) {
      const elapsedSec = ((nowTick - rt.startedAtTick) * FIXED_TICK_MS) / 1000;
      if (elapsedSec >= spec.enrageAfterSec) {
        rt.enraged = true;
        newlyEnraged = true;
      }
    }

    const phases = spec.phases ?? [];
    if (phases.length === 0) return { newlyEnraged };

    const hpPct = (boss.hp / Math.max(1, boss.maxHp)) * 100;
    let targetPhase = rt.currentPhase;
    let matchedSpec = phases.find((p) => p.phaseIndex === rt.currentPhase);

    for (const p of phases) {
      if (p.phaseIndex > targetPhase && hpPct <= p.enterAtHpPct) {
        targetPhase = p.phaseIndex;
        matchedSpec = p;
      }
    }

    if (targetPhase > rt.currentPhase && matchedSpec) {
      const fromPhase = rt.currentPhase;
      rt.currentPhase = targetPhase;
      if (matchedSpec.clinicalBurstId) {
        rt.triggeredBurstIds.add(matchedSpec.clinicalBurstId);
      }
      if (matchedSpec.counterWindowMs) {
        boss.counterWindowUntilTick = nowTick + Math.round(matchedSpec.counterWindowMs / FIXED_TICK_MS);
      }
      return {
        newlyEnraged,
        transition: {
          bossId: boss.id,
          fromPhase,
          toPhase: targetPhase,
          hpPct: Math.round(hpPct),
          clinicalBurstId: matchedSpec.clinicalBurstId,
          counterWindowMs: matchedSpec.counterWindowMs,
        },
      };
    }

    return { newlyEnraged };
  }

  getPhaseModifiers(
    boss: CombatEntityState,
    spec: MonsterSpec,
    _nowTick: number,
  ): { speedMult: number; cooldownMult: number; damageMult: number; unlockedPatternIds: string[] | null } {
    const rt = this.bosses.get(boss.id);
    const phases = spec.phases ?? [];
    const activeSpec = phases.find((p) => p.phaseIndex === (rt?.currentPhase ?? 1));

    const baseSpeed = activeSpec?.speedMult ?? 1;
    const baseCd = activeSpec?.cooldownMult ?? 1;
    const enrageSpeed = rt?.enraged ? 1.35 : 1;
    const enrageCd = rt?.enraged ? 0.72 : 1;
    const enrageDmg = rt?.enraged ? 1.25 : 1;

    return {
      speedMult: baseSpeed * enrageSpeed,
      cooldownMult: baseCd * enrageCd,
      damageMult: enrageDmg,
      unlockedPatternIds: activeSpec?.unlockedPatternIds ?? null,
    };
  }

  onClinicalBurstResolved(boss: CombatEntityState, correct: boolean, nowTick: number): void {
    if (!correct || boss.hp <= 0) return;
    boss.counterWindowUntilTick = nowTick + Math.round(1200 / FIXED_TICK_MS);
    boss.stunnedUntilTick = Math.max(boss.stunnedUntilTick, nowTick + Math.round(2400 / FIXED_TICK_MS));
    boss.breakGauge = Math.min(100, boss.breakGauge + 50);
  }

  clear(): void {
    this.bosses.clear();
  }
}
