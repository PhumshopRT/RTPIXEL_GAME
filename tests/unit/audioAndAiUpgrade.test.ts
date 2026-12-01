import { describe, expect, it } from 'vitest';
import { AudioManager, sliderToLinearGain } from '../../src/core/AudioManager';
import { AiFellowController, compensateUtility, inverseLerp01 } from '../../src/systems/combat/AiFellowController';
import type { CombatEntityState, CombatSnapshot } from '../../src/systems/combat/types';

function makeEntity(overrides: Partial<CombatEntityState> = {}): CombatEntityState {
  return {
    id: 'player',
    kind: 'player',
    name: 'Student',
    team: 'player',
    isBoss: false,
    x: 100,
    y: 200,
    facingDeg: 0,
    radiusPx: 12,
    hp: 120,
    maxHp: 120,
    tempShield: 0,
    armor: 0,
    poise: 0,
    maxPoise: 30,
    breakGauge: 0,
    usesBreakGauge: false,
    stealthed: false,
    exposedUntilTick: 0,
    iframeUntilTick: 0,
    counterWindowUntilTick: 0,
    stunnedUntilTick: 0,
    weaknessTags: [],
    resistTags: [],
    statusImmunities: [],
    statuses: [],
    ...overrides,
  };
}

function makeSnapshot(entities: CombatEntityState[]): CombatSnapshot {
  return {
    tick: 10,
    timeMs: 500,
    playerId: 'player',
    shield: 120,
    maxShield: 120,
    tempShield: 0,
    energy: 100,
    maxEnergy: 100,
    inCombat: true,
    alaraFocus: 0,
    ultGauge: 0,
    dashCharges: 2,
    maxDashCharges: 2,
    comboStep: 1,
    gcdEndsAtTick: 0,
    lockedTargetId: null,
    entities,
    telegraphs: [],
    groundZones: [],
    stats: {
      maxShield: 120,
      maxHp: 120,
      potency: 24,
      atk: 24,
      scatterDef: 0,
      def: 0,
      critRatePct: 5,
      critRate: 0.05,
      critMult: 1.5,
      critDmg: 1.5,
      maxEnergy: 100,
      energyRegenCombat: 4,
      energyRegenOoc: 8,
      cdrPct: 0,
      moveSpeedPx: 100,
      poiseBreakMult: 1,
      flashResistPct: 0,
    },
  };
}

describe('audio-design & ai-behavior-trees-utility-ai upgrades', () => {
  it('maps volume sliders quadratically and triggers non-destructive BGM ducking', () => {
    expect(sliderToLinearGain(0)).toBe(0);
    expect(sliderToLinearGain(0.5)).toBeCloseTo(0.25, 5);
    expect(sliderToLinearGain(1)).toBe(1);

    const mgr = new AudioManager();
    mgr.setVolumes(0.8, 0.5);
    expect(mgr.getEffectiveBgmGain(10_000)).toBeCloseTo(0.25, 5);
    mgr.triggerDucking(400, 0.4);
    expect(mgr.getEffectiveBgmGain(Date.now() + 50)).toBeCloseTo(0.1, 2);
    expect(mgr.getEffectiveBgmGain(Date.now() + 1000)).toBeCloseTo(0.25, 5);
    expect(() => mgr.playCue('attack_hit')).not.toThrow();
    expect(() => mgr.playCue('attack_crit')).not.toThrow();
    expect(() => mgr.playCue('skill_cast')).not.toThrow();
    expect(() => mgr.playCue('boss_warning')).not.toThrow();
    expect(() => mgr.playCue('loot_pickup')).not.toThrow();
  });

  it('normalizes and compensates utility scores while keeping 0 as strict veto', () => {
    expect(inverseLerp01(28, 300, 28)).toBe(1);
    expect(inverseLerp01(300, 300, 28)).toBe(0);
    expect(compensateUtility(0, 3)).toBe(0);
    expect(compensateUtility(0.6, 3)).toBeGreaterThan(0.6);
  });

  it('dr_keng prioritizes Pylon/Revealed targets and kites enemies within 68px', () => {
    const keng = new AiFellowController('fellow.dr_keng', 'dps_hint');
    const player = makeEntity({ id: 'player', x: 100, y: 200 });
    const self = makeEntity({ id: 'fellow.dr_keng', kind: 'fellow.dr_keng', x: 80, y: 200 });
    const mobA = makeEntity({ id: 'mob-a', kind: 'enemy.noise_slime', team: 'enemy', x: 170, y: 200, hp: 100 });
    const pylon = makeEntity({ id: 'mob-pylon', kind: 'enemy.noise_pylon', team: 'enemy', x: 220, y: 200, hp: 150 });

    const shot = keng.pollIntent(10, makeSnapshot([player, self, mobA, pylon]));
    expect(shot?.action).toBe('primary_attack');
    expect(shot?.targetId).toBe('mob-pylon');

    const tooClose = makeEntity({ id: 'mob-close', kind: 'enemy.noise_slime', team: 'enemy', x: 110, y: 200 });
    const kite = keng.pollIntent(12, makeSnapshot([player, self, tooClose]));
    expect(kite?.action).toBe('move');
    expect(kite?.moveVec?.x).toBeLessThan(0);
  });

  it('mali heals below 65% HP and assists with basic attack when team is healthy', () => {
    const mali = new AiFellowController('fellow.mali', 'healer');
    const hurtPlayer = makeEntity({ id: 'player', x: 100, y: 200, hp: 50, maxHp: 120 });
    const self = makeEntity({ id: 'fellow.mali', kind: 'fellow.mali', x: 74, y: 214 });
    const enemy = makeEntity({ id: 'mob-1', kind: 'enemy.noise_slime', team: 'enemy', x: 180, y: 200 });

    const healIntent = mali.pollIntent(10, makeSnapshot([hurtPlayer, self, enemy]));
    expect(healIntent?.action).toBe('skill_slot');
    expect(healIntent?.skillId).toBe('pc-calm-breath');

    const healthyPlayer = makeEntity({ id: 'player', x: 100, y: 200, hp: 120, maxHp: 120 });
    const supportShot = mali.pollIntent(140, makeSnapshot([healthyPlayer, self, enemy]));
    expect(supportShot?.action).toBe('primary_attack');
    expect(supportShot?.targetId).toBe('mob-1');
  });
});
