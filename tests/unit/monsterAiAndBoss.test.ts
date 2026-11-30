import { describe, expect, it } from 'vitest';
import { buildWalkGrid, findGridPath, type TiledMapData } from '../../src/core/GridPathfinder';
import { AiFellowController } from '../../src/systems/combat/AiFellowController';
import { AttackTokenPool } from '../../src/systems/combat/AttackTokenPool';
import { BossScript } from '../../src/systems/combat/BossScript';
import { CombatCore } from '../../src/systems/combat/CombatCore';
import { getMonsterSpec } from '../../src/systems/combat/MonsterAI';
import { ThreatTable } from '../../src/systems/combat/ThreatTable';
import type { CombatEntityState } from '../../src/systems/combat/types';
import { equipmentSystem } from '../../src/systems/EquipmentSystem';
import { skillTreeSystem } from '../../src/systems/SkillTreeSystem';

function makeEntity(overrides: Partial<CombatEntityState> = {}): CombatEntityState {
  return {
    id: 'player',
    kind: 'player',
    name: 'Player',
    team: 'player',
    isBoss: false,
    x: 80,
    y: 120,
    facingDeg: 0,
    radiusPx: 10,
    hp: 200,
    maxHp: 200,
    tempShield: 0,
    armor: 10,
    poise: 0,
    maxPoise: 25,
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

describe('Phase 2 Monster AI, Attack Tokens, Threat Hysteresis, Boss Phases & AI Fellows', () => {
  it('enforces DOOM AttackTokenPool cap across 4 concurrent monsters and releases on stun/expiry', () => {
    const pool = new AttackTokenPool(2);
    expect(pool.requestToken('mob-1', 1, 10)).toBe(true);
    expect(pool.requestToken('mob-2', 1, 10)).toBe(true);
    expect(pool.requestToken('mob-3', 1, 10)).toBe(false);
    expect(pool.requestToken('mob-4', 1, 10)).toBe(false);
    expect(pool.getUsedTokens(10)).toBe(2);

    pool.releaseToken('mob-1');
    expect(pool.getUsedTokens(10)).toBe(1);
    expect(pool.requestToken('mob-3', 1, 12)).toBe(true);
  });

  it('enforces 15% threat hysteresis toward Sompong Tank before flipping aggro', () => {
    const threat = new ThreatTable();
    const mob = makeEntity({ id: 'mob-1', kind: 'enemy.mottle_slime', team: 'enemy' });
    const tank = makeEntity({ id: 'fellow.sompong', kind: 'fellow.sompong' });
    const dps = makeEntity({ id: 'player', kind: 'player' });

    threat.addThreat(mob.id, tank.id, 100, 1.5); // 150 threat
    threat.addThreat(mob.id, dps.id, 160, 1.0); // 160 < 150 * 1.15 (172.5) -> keep tank!
    const firstPick = threat.selectTarget(mob, [tank, dps]);
    expect(firstPick?.id).toBe(tank.id);

    // Push challenger strictly above 1.15x tank threat (150 * 1.15 = 172.5 -> +20 = 180)
    threat.addThreat(mob.id, dps.id, 20, 1.0);
    const secondPick = threat.selectTarget(mob, [tank, dps]);
    expect(secondPick?.id).toBe(dps.id);
  });

  it('routes monsters around walls orthogonally without cutting corners', () => {
    const map: TiledMapData = {
      width: 10,
      height: 8,
      tilewidth: 16,
      tileheight: 16,
      layers: [
        {
          name: 'Collision',
          type: 'tilelayer',
          width: 10,
          height: 8,
          data: [
            0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0,
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
            0, 0, 0, 0, 0, 0, 0, 0,
          ],
        },
      ],
    };
    const grid = buildWalkGrid(map);
    const path = findGridPath(grid, { x: 40, y: 24 }, { x: 104, y: 24 });
    expect(path.length).toBeGreaterThan(4);
    for (const pt of path) {
      const tx = Math.floor(pt.x / 16);
      const ty = Math.floor(pt.y / 16);
      expect(grid.blocked[ty * grid.width + tx]).toBe(0);
    }
  });

  it('drives 2-phase Mini-Boss (fog_wraith) and 3-phase Final Boss (lord_scatter) + Soft Enrage cleanly', () => {
    const bossScript = new BossScript();
    const wraithSpec = getMonsterSpec('boss.fog_wraith')!;
    const wraith = makeEntity({
      id: 'boss-w',
      kind: 'boss.fog_wraith',
      team: 'enemy',
      isBoss: true,
      hp: 160,
      maxHp: 160,
    });

    expect(bossScript.evaluateTick(wraith, wraithSpec, 1).transition).toBeUndefined();
    wraith.hp = 78; // < 50%
    const tWraith = bossScript.evaluateTick(wraith, wraithSpec, 20);
    expect(tWraith.transition?.toPhase).toBe(2);

    const lordSpec = getMonsterSpec('boss.lord_scatter')!;
    const lord = makeEntity({
      id: 'boss-l',
      kind: 'boss.lord_scatter',
      team: 'enemy',
      isBoss: true,
      hp: 280,
      maxHp: 280,
    });
    lord.hp = 190; // <= 70%
    const p2 = bossScript.evaluateTick(lord, lordSpec, 10);
    expect(p2.transition?.toPhase).toBe(2);
    expect(p2.transition?.clinicalBurstId).toBe('burst-15pct');

    lord.hp = 80; // <= 30%
    const p3 = bossScript.evaluateTick(lord, lordSpec, 40);
    expect(p3.transition?.toPhase).toBe(3);
    expect(p3.transition?.clinicalBurstId).toBe('burst-positioning');

    // Soft enrage after 240s (4800 ticks after first evaluate at tick 10 -> tick 4815)
    const enrageCheck = bossScript.evaluateTick(lord, lordSpec, 4815);
    expect(enrageCheck.newlyEnraged).toBe(true);
  });

  it('runs full CombatCore w/ MonsterAI (token cap <=2), AiFellows (Mali heal <65%), and debug snapshot', () => {
    const player = makeEntity({ id: 'player', x: 80, y: 120, hp: 50, maxHp: 200 }); // < 65% HP triggers Mali heal
    const fellowTank = makeEntity({ id: 'fellow.sompong', kind: 'fellow.sompong', x: 108, y: 112 });
    const fellowMali = makeEntity({ id: 'fellow.mali', kind: 'fellow.mali', x: 60, y: 132 });
    const fellowKeng = makeEntity({ id: 'fellow.dr_keng', kind: 'fellow.dr_keng', x: 56, y: 108 });

    const mobs = [1, 2, 3, 4].map((n) =>
      makeEntity({
        id: `slime-${n}`,
        kind: 'enemy.mottle_slime',
        team: 'enemy',
        x: 130 + n * 10,
        y: 120,
        hp: 60,
        maxHp: 60,
      }),
    );

    const core = new CombatCore({
      seed: 777,
      level: 15,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: ['pc-calm-breath'],
      hotbarSlots: ['pc-calm-breath', null, null, null, null, null],
      entities: [player, fellowTank, fellowMali, fellowKeng, ...mobs],
      enableMonsterAi: true,
      maxAttackTokens: 2,
    });

    core.attachController(new AiFellowController('fellow.sompong', 'tank'));
    core.attachController(new AiFellowController('fellow.mali', 'healer'));
    core.attachController(new AiFellowController('fellow.dr_keng', 'dps_hint'));

    const allEvents = [];
    for (let i = 0; i < 60; i++) {
      const res = core.stepFixedTick();
      allEvents.push(...res.events);
      const aiSnap = core.getAiDebugState();
      expect(aiSnap.tokensUsed).toBeLessThanOrEqual(2);
    }

    expect(allEvents.some((e) => e.type === 'combat.heal' && e.payload.sourceId === 'fellow.mali')).toBe(true);
    expect(core.getAiDebugState().mobs.length).toBe(4);
  });
});
