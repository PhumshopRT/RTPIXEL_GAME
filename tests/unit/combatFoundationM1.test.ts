import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CombatCore } from '../../src/systems/combat/CombatCore';
import { EffectRegistry } from '../../src/systems/combat/EffectRegistry';
import { computeCombatStats, computeSkillDamage } from '../../src/systems/combat/ModifierAggregator';
import { SeededRng } from '../../src/systems/combat/SeededRng';
import { StatusSystem } from '../../src/systems/combat/StatusSystem';
import { TargetingSystem } from '../../src/systems/combat/TargetingSystem';
import type { CombatEntityState, EffectSpec } from '../../src/systems/combat/types';
import { equipmentSystem } from '../../src/systems/EquipmentSystem';
import { skillTreeSystem } from '../../src/systems/SkillTreeSystem';

function makeEntity(overrides: Partial<CombatEntityState> = {}): CombatEntityState {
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
    hp: 150,
    maxHp: 150,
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

describe('M1 Combat Foundation (Stats, Formula, Energy, Buffer, Hybrid Targeting, KB, EffectRegistry)', () => {
  it('computes base stats (critRate 5%, critDmg 150%, maxEnergy 100, regen 4/s combat & 8/s OOC)', () => {
    const stats = computeCombatStats(1, equipmentSystem.getSummary(), skillTreeSystem.getModifiers());
    expect(stats.maxHp).toBeGreaterThanOrEqual(100);
    expect(stats.atk).toBeGreaterThanOrEqual(20);
    expect(stats.def).toBeGreaterThanOrEqual(0);
    expect(stats.critRate).toBeCloseTo(0.05, 5);
    expect(stats.critDmg).toBeCloseTo(1.5, 5);
    expect(stats.maxEnergy).toBe(100);
    expect(stats.energyRegenCombat).toBe(4);
    expect(stats.energyRegenOoc).toBe(8);
  });

  it('applies formula ATK * power% * 100/(100+DEF) * crit * mods * seeded(0.95..1.05) min 1 cap < 10000', () => {
    const statusSystem = new StatusSystem();
    const caster = makeEntity({ id: 'player' });
    const target = makeEntity({ id: 'mob', team: 'enemy', armor: 100 });
    const stats = computeCombatStats(10, equipmentSystem.getSummary(), skillTreeSystem.getModifiers());
    const spec: EffectSpec = {
      id: 'eff.test.formula',
      skillIds: [],
      type: 'damage',
      power: 0,
      powerPct: 1.4,
      potencyRatio: 0,
      poiseDamage: 10,
      rangePx: 180,
      shape: { kind: 'single' },
      targeting: 'single',
      durationMs: 100,
      cooldownMs: 250,
      tags: [],
      fx: {},
      sfx: '',
      timings: { windupMs: 50, impactMs: 50, hitStopMs: 40, recoveryMs: 80, cancelAfterMs: 60 },
    };

    const rng = new SeededRng(12345);
    const res = computeSkillDamage({ spec, casterStats: stats, caster, target, statusSystem, rng });
    // Expected un-critted: stats.atk * 1.4 * 100/(100+100) * [0.95..1.05]
    const base = stats.atk * 1.4 * 0.5;
    if (res.isCrit) {
      expect(res.damage).toBeGreaterThanOrEqual(Math.round(base * 1.5 * 0.95) - 1);
      expect(res.damage).toBeLessThanOrEqual(Math.round(base * 1.5 * 1.05) + 1);
    } else {
      expect(res.damage).toBeGreaterThanOrEqual(Math.round(base * 0.95) - 1);
      expect(res.damage).toBeLessThanOrEqual(Math.round(base * 1.05) + 1);
    }
    expect(res.damage).toBeGreaterThanOrEqual(1);
    expect(res.damage).toBeLessThan(10000);
  });

  it('executes 3-hit chain (100%/100%/140%), +3 EN per hit, 120ms buffer, and OOC vs combat EN regen', () => {
    const player = makeEntity({ id: 'player', x: 100, y: 120 });
    const mob = makeEntity({
      id: 'mob-1',
      kind: 'enemy.mottle_slime',
      team: 'enemy',
      x: 150,
      y: 120,
      hp: 500,
      maxHp: 500,
    });
    const farMob = makeEntity({
      id: 'mob-2',
      kind: 'enemy.mottle_slime',
      team: 'enemy',
      x: 900,
      y: 120,
      hp: 500,
      maxHp: 500,
    });

    const core = new CombatCore({
      seed: 42,
      level: 10,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: ['pos-scapula-cue'],
      hotbarSlots: ['pos-scapula-cue', null, null, null, null, null],
      entities: [player, mob],
    });

    core.setPlayerHpEn(150, 50);
    core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'primary_attack', aimAngleDeg: 0 });
    const s1 = core.stepFixedTick();
    expect(s1.events.some((e) => e.type === 'combat.hitstop' && e.payload.durationMs === 40)).toBe(true);
    // 50 + 3 (hit) + 0.2 (1 tick combat regen) = 53.2
    expect(s1.snapshot.energy).toBeCloseTo(53.2, 1);
    expect(s1.snapshot.comboStep).toBe(2);

    // Test 120ms input buffer for primary_attack (cooldown 260ms = 5 ticks, submit at tick 4 -> fires at tick 6!)
    core.advanceTime(100); // ticks 2, 3 (now at tick 3, cdEnd is tick 6 -> 3 ticks = 150ms, advance 50ms -> tick 4, rem 100ms <= 120ms)
    core.advanceTime(50); // tick 4
    core.submitIntent({ actorId: 'player', clientSeq: 2, action: 'primary_attack', aimAngleDeg: 0 });
    const steps = core.advanceTime(150); // ticks 5, 6, 7
    expect(steps.flatMap((s) => s.events).some((e) => e.type === 'combat.hit' || e.type === 'combat.crit')).toBe(true);
    expect(core.getSnapshot().comboStep).toBe(3);

    // Out-of-combat regen check (8/s = 0.4/tick)
    const oocCore = new CombatCore({
      seed: 1,
      level: 1,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: [],
      hotbarSlots: [null, null, null, null, null, null],
      entities: [makeEntity(), farMob],
    });
    oocCore.setPlayerHpEn(100, 20);
    oocCore.advanceTime(1000); // 1s OOC -> +8 EN
    expect(oocCore.getSnapshot().inCombat).toBe(false);
    expect(oocCore.getSnapshot().energy).toBeCloseTo(28, 1);
  });

  it('supports Hybrid Targeting: front preference, Tab / Shift+Tab, Esc clear, and 1.5x range auto-retarget', () => {
    const player = makeEntity({ id: 'player', x: 100, y: 120, facingDeg: 0 });
    const backEnemy = makeEntity({ id: 'e-back', team: 'enemy', x: 60, y: 120 }); // 40px behind
    const frontEnemy = makeEntity({ id: 'e-front', team: 'enemy', x: 190, y: 120 }); // 90px in front
    const targeting = new TargetingSystem();

    // Soft auto-target prefers front enemy even though back enemy is closer
    const aim = targeting.resolveAimAngle(player, undefined, null, [player, backEnemy, frontEnemy], 200);
    expect(Math.abs(aim)).toBeLessThan(5);

    const core = new CombatCore({
      seed: 7,
      level: 10,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: [],
      hotbarSlots: [null, null, null, null, null, null],
      entities: [player, backEnemy, frontEnemy],
    });

    // Tab forward & Shift+Tab backward
    core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'cycle_target', direction: 1 });
    core.stepFixedTick();
    expect(core.getSnapshot().lockedTargetId).toBe('e-back');

    core.submitIntent({ actorId: 'player', clientSeq: 2, action: 'cycle_target', direction: -1 });
    core.stepFixedTick();
    expect(core.getSnapshot().lockedTargetId).toBe('e-front');

    // Esc clears lock
    core.submitIntent({ actorId: 'player', clientSeq: 3, action: 'clear_target' });
    core.stepFixedTick();
    expect(core.getSnapshot().lockedTargetId).toBeNull();

    // Lock frontEnemy then move it beyond 1.5x range (200 * 1.5 = 300px) -> auto-retargets to backEnemy!
    core.setLockedTarget('e-front');
    core.getEntity('e-front')!.x = 500; // 400px > 300px
    core.stepFixedTick();
    expect(core.getSnapshot().lockedTargetId).toBe('e-back');
  });

  it('applies impulse knockback via velocity+drag to normal mobs and converts KB to stagger on Elite/Boss', () => {
    const player = makeEntity({ id: 'player', x: 100, y: 120 });
    const normalMob = makeEntity({ id: 'mob-n', team: 'enemy', x: 140, y: 120, hp: 300, maxHp: 300 });
    const eliteMob = makeEntity({
      id: 'mob-e',
      team: 'enemy',
      isElite: true,
      x: 150,
      y: 160,
      hp: 500,
      maxHp: 500,
      maxPoise: 50,
    });

    const core = new CombatCore({
      seed: 10,
      level: 10,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: [],
      hotbarSlots: [null, null, null, null, null, null],
      entities: [player, normalMob, eliteMob],
    });

    const startX = core.getEntity('mob-n')!.x;
    core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'primary_attack', aimAngleDeg: 0 });
    const steps1 = core.advanceTime(300);
    // Target elite mob directly for second hit to verify knockback immunity -> poise stagger
    core.setLockedTarget('mob-e');
    core.submitIntent({ actorId: 'player', clientSeq: 2, action: 'primary_attack' });
    const steps2 = core.advanceTime(300);
    const kbEvents = [...steps1, ...steps2].flatMap((s) => s.events).filter((e) => e.type === 'combat.knockback');
    expect(kbEvents.some((e) => e.payload.targetId === 'mob-n' && e.payload.immune === false)).toBe(true);
    expect(kbEvents.some((e) => e.payload.targetId === 'mob-e' && e.payload.immune === true)).toBe(true);
    expect(core.getEntity('mob-n')!.x).toBeGreaterThan(startX);
    expect(Number.isInteger(core.getEntity('mob-n')!.x)).toBe(true);
    expect(core.getEntity('mob-e')!.x).toBe(150);
    expect(core.getEntity('mob-e')!.poise).toBeGreaterThan(0);
  });

  it('handles all 10 EffectRegistry types (damage, projectile, aoe, ground, shield, buff, debuff, knockback, reveal, summon)', () => {
    const registry = new EffectRegistry();
    const statusSystem = new StatusSystem();
    const targeting = new TargetingSystem();
    const rng = new SeededRng(55);
    const player = makeEntity({ id: 'player', x: 100, y: 100 });
    const stealthedMob = makeEntity({
      id: 'stealth-1',
      team: 'enemy',
      x: 140,
      y: 100,
      stealthed: true,
      hp: 1000,
      maxHp: 1000,
    });
    const entities = [player, stealthedMob];
    const events: CombatEntityState[] = [];
    let groundZones = 0;
    let summons = 0;
    let knockbacks = 0;

    const baseCtx = {
      nowTick: 10,
      caster: player,
      casterStats: computeCombatStats(10, equipmentSystem.getSummary(), skillTreeSystem.getModifiers()),
      aimAngleDeg: 0,
      lockedTargetId: null,
      entities,
      targeting,
      statusSystem,
      rng,
      nextSeq: () => 1,
      events: [],
      onAlaraDelta: () => undefined,
      onUltDelta: () => undefined,
      onDamageEnemy: (t: CombatEntityState, amt: number) => {
        t.hp = Math.max(0, t.hp - amt);
        events.push(t);
      },
      onKnockback: () => {
        knockbacks += 1;
      },
      onSpawnGroundZone: () => {
        groundZones += 1;
      },
      onSummon: () => {
        summons += 1;
      },
      isAlaraPrecision: false,
    };

    const mkSpec = (type: EffectSpec['type']): EffectSpec => ({
      id: `eff.test.${type}`,
      skillIds: [],
      type,
      power: 25,
      potencyRatio: 0.4,
      poiseDamage: 5,
      rangePx: 120,
      shape: { kind: 'circle', radiusPx: 120 },
      targeting: type === 'shield' || type === 'buff' ? 'party' : 'self',
      durationMs: 2000,
      cooldownMs: 1000,
      tags: [],
      applyStatusIds: ['status.enemy.roi_marked', 'status.player.haste'],
      fx: {},
      sfx: '',
      timings: { windupMs: 50, impactMs: 50, hitStopMs: 40, recoveryMs: 80, cancelAfterMs: 60 },
    });

    for (const t of [
      'damage',
      'projectile',
      'aoe',
      'ground',
      'shield',
      'buff',
      'debuff',
      'knockback',
      'reveal',
      'summon',
    ] as const) {
      registry.execute(baseCtx, mkSpec(t));
    }

    expect(groundZones).toBe(1);
    expect(summons).toBe(1);
    expect(knockbacks).toBe(1);
    expect(stealthedMob.stealthed).toBe(false);
    expect(player.tempShield).toBeGreaterThan(0);
    expect(events.length).toBeGreaterThanOrEqual(4);
  });

  it('contains zero .includes() or .startsWith() skill ID heuristics in DungeonScene.ts', () => {
    const src = readFileSync(resolve('src/scenes/DungeonScene.ts'), 'utf8');
    expect(src).not.toMatch(/skillId\.(includes|startsWith)\(/);
    expect(src).not.toMatch(/fxId\.(includes|startsWith)\(/);
  });
});
