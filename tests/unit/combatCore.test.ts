import { describe, expect, it } from 'vitest';
import { CombatCore } from '../../src/systems/combat/CombatCore';
import { computeCombatStats, MAX_COMBAT_DAMAGE } from '../../src/systems/combat/ModifierAggregator';
import { StatusSystem } from '../../src/systems/combat/StatusSystem';
import type { CombatEntityState } from '../../src/systems/combat/types';
import { equipmentSystem } from '../../src/systems/EquipmentSystem';
import { skillTreeSystem } from '../../src/systems/SkillTreeSystem';

function makeActor(overrides: Partial<CombatEntityState> = {}): CombatEntityState {
  return {
    id: 'player',
    kind: 'player',
    name: 'Student',
    team: 'player',
    isBoss: false,
    x: 100,
    y: 120,
    facingDeg: 0,
    radiusPx: 10,
    hp: 140,
    maxHp: 140,
    tempShield: 0,
    armor: 0,
    poise: 0,
    maxPoise: 0,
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

function buildScenario(seed: number) {
  const player = makeActor();
  const boss = makeActor({
    id: 'boss-scatter',
    kind: 'boss.lord_scatter',
    name: 'Lord Scatter',
    team: 'enemy',
    isBoss: true,
    x: 170,
    y: 120,
    hp: 600,
    maxHp: 600,
    armor: 60,
    usesBreakGauge: true,
    weaknessTags: ['collimation'],
    statusImmunities: [],
  });
  const core = new CombatCore({
    seed,
    level: 25,
    equipment: {
      ...equipmentSystem.getSummary(),
      bonusStamina: 25,
      moveSpeedMult: 1.05,
      scatterResPct: 18,
      flashResistPct: 20,
      extraXpMult: 0,
      extraCoinMult: 0,
      skillPotencyBonus: 12,
    },
    skillModifiers: skillTreeSystem.getModifiers(),
    unlockedSkills: ['common-swift-scrubs', 'pos-scapula-cue', 'xr-grand-radiograph'],
    hotbarSlots: ['common-swift-scrubs', 'pos-scapula-cue', 'xr-grand-radiograph', null, null, null],
    entities: [player, boss],
  });
  return core;
}

describe('CombatCore 20Hz Deterministic Simulation & Safety Rules', () => {
  it('replays identical seeds & intents to bit-exact snapshots and events', () => {
    const runReplay = (seed: number) => {
      const core = buildScenario(seed);
      const events = [];
      for (let t = 0; t < 20; t++) {
        if (t === 1) core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'primary_attack', aimAngleDeg: 0 });
        if (t === 4)
          core.submitIntent({ actorId: 'player', clientSeq: 2, action: 'skill_slot', slotIndex: 1, aimAngleDeg: 0 });
        if (t === 8) core.submitIntent({ actorId: 'player', clientSeq: 3, action: 'primary_attack', aimAngleDeg: 0 });
        if (t === 14) core.submitIntent({ actorId: 'player', clientSeq: 4, action: 'primary_attack', aimAngleDeg: 0 });
        const step = core.stepFixedTick();
        events.push(...step.events);
      }
      return { snap: core.getSnapshot(), events };
    };

    const runA = runReplay(2026);
    const runB = runReplay(2026);
    expect(runA.snap).toEqual(runB.snap);
    expect(runA.events).toEqual(runB.events);
  });

  it('tracks 3-hit combo -> Skill-Earned Ult, Dash Perfect Dodge inside telegraph, and refuses Ult < 100', () => {
    const core = buildScenario(99);
    // Ult rejected when gauge = 0
    core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'skill_slot', slotIndex: 2 });
    let step = core.stepFixedTick();
    expect(
      step.events.some((e) => e.type === 'combat.skill.rejected' && e.payload.reason === 'insufficient_gauge'),
    ).toBe(true);

    // Execute 3-hit chain (Weakness hits award +6 each; Hit 3 awards extra +5 Ult -> 18 + 5 = 23)
    core.submitIntent({ actorId: 'player', clientSeq: 2, action: 'primary_attack', aimAngleDeg: 0 });
    core.advanceTime(350);
    const ultAfterHit1 = core.getSnapshot().ultGauge;
    expect(ultAfterHit1).toBe(6);

    core.submitIntent({ actorId: 'player', clientSeq: 3, action: 'primary_attack', aimAngleDeg: 0 });
    core.advanceTime(350);
    const ultAfterHit2 = core.getSnapshot().ultGauge;
    expect(ultAfterHit2).toBe(12);

    core.submitIntent({ actorId: 'player', clientSeq: 4, action: 'primary_attack', aimAngleDeg: 0 });
    core.advanceTime(100);
    const ultAfterHit3 = core.getSnapshot().ultGauge;
    expect(ultAfterHit3).toBe(23);

    // Passive idle time NEVER grants free Ult energy
    core.advanceTime(2000);
    expect(core.getSnapshot().ultGauge).toBe(23);
    expect(core.getSnapshot().alaraFocus).toBe(69);

    // Spawn hazard telegraph on player & Dash out -> Perfect Dodge awards +6 ALARA (69->75) & +12 Ult (23->35)
    core.spawnTelegraph({
      id: 'tel-1',
      sourceId: 'boss-scatter',
      shape: 'circle',
      x: 100,
      y: 120,
      angleDeg: 0,
      radiusOrLengthPx: 30,
      widthOrAngleDeg: 360,
      endsAtTick: core.getSnapshot().tick + 12,
      damage: 40,
    });
    core.submitIntent({ actorId: 'player', clientSeq: 5, action: 'dash', aimAngleDeg: 90 });
    step = core.stepFixedTick();
    expect(step.events.some((e) => e.type === 'combat.dash' && e.payload.perfectDodge === true)).toBe(true);
    expect(core.getSnapshot().alaraFocus).toBe(75);
    expect(core.getSnapshot().ultGauge).toBe(35);

    // Let telegraph expire safely (player dashed out of 30px circle to x=100, y=172)
    const hpBeforeExpiry = core.getPlayer().hp;
    const postExpiry = core.advanceTime(700);
    expect(core.getPlayer().hp).toBe(hpBeforeExpiry);
    expect(postExpiry.flatMap((s) => s.events).some((e) => e.type === 'combat.telegraph.end' && e.payload.dodged)).toBe(
      true,
    );
  });

  it('breaks boss gauge at 100% and opens 1200ms counter window', () => {
    const core = buildScenario(42);
    const boss = core.getEntity('boss-scatter')!;
    boss.breakGauge = 70; // Next Scapula Strike (+35 poise) pushes Break Gauge to 100
    core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'skill_slot', slotIndex: 1, aimAngleDeg: 0 });
    const step = core.stepFixedTick();
    expect(step.events.some((e) => e.type === 'combat.boss.break')).toBe(true);
    expect(boss.counterWindowUntilTick).toBeGreaterThan(core.getSnapshot().tick);
    expect(boss.stunnedUntilTick).toBeGreaterThan(core.getSnapshot().tick);
  });

  it('enforces <=30% equipment power cap and <=9999 damage ceiling', () => {
    const mods = skillTreeSystem.getModifiers();
    const extremeGear = {
      ...equipmentSystem.getSummary(),
      bonusStamina: 9999,
      moveSpeedMult: 2.0,
      scatterResPct: 60,
      flashResistPct: 60,
      extraXpMult: 0,
      extraCoinMult: 0,
      skillPotencyBonus: 9999,
    };
    const stats = computeCombatStats(10, extremeGear, mods);
    const baseStats = computeCombatStats(10, equipmentSystem.getSummary(), mods);
    // Lv.10 base shield = 100 + 36 = 136 -> capped bonus = 41 -> total <= 177
    expect(stats.maxShield).toBeLessThanOrEqual(177);
    expect(stats.potency).toBeLessThanOrEqual(Math.round(baseStats.potency * 1.35) + 5);
    expect(MAX_COMBAT_DAMAGE).toBe(9999);
  });

  it('enforces 10s CC Diminishing Returns (100% -> 50% -> 25% -> immune) and cleanse tags', () => {
    const statusSys = new StatusSystem();
    const target = makeActor({ id: 'mob-1', team: 'enemy' });

    const r1 = statusSys.apply(target, 'status.enemy.stunned', 'player', 10);
    const r2 = statusSys.apply(target, 'status.enemy.stunned', 'player', 30);
    const r3 = statusSys.apply(target, 'status.enemy.stunned', 'player', 50);
    const r4 = statusSys.apply(target, 'status.enemy.stunned', 'player', 70);

    expect(r1.durationMs).toBe(2400);
    expect(r2.durationMs).toBe(1200);
    expect(r3.durationMs).toBe(600);
    expect(r4).toEqual({ applied: false, reason: 'dr_immune' });

    // Player SAR burn cleanse tag verification
    const player = makeActor();
    statusSys.apply(player, 'status.player.sar_burn', 'boss', 10);
    expect(player.statuses.length).toBe(1);
    expect(statusSys.cleanse(player, ['sar'])).toEqual(['status.player.sar_burn']);
    expect(player.statuses.length).toBe(0);
  });
});
