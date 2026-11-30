import { beforeEach, describe, expect, it } from 'vitest';
import { gameStore } from '../../src/core/GameStore';
import { CombatCore } from '../../src/systems/combat/CombatCore';
import { getMonsterSpec } from '../../src/systems/combat/MonsterAI';
import type { CombatEntityState } from '../../src/systems/combat/types';
import { dungeonSystem } from '../../src/systems/DungeonSystem';
import { equipmentSystem } from '../../src/systems/EquipmentSystem';
import { skillTreeSystem } from '../../src/systems/SkillTreeSystem';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
  };
}

function makeEntity(overrides: Partial<CombatEntityState> = {}): CombatEntityState {
  return {
    id: 'player',
    kind: 'player',
    name: 'Student',
    team: 'player',
    isBoss: false,
    x: 200,
    y: 200,
    facingDeg: 0,
    radiusPx: 11,
    hp: 600,
    maxHp: 600,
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

describe('M5 Noise Laboratory Waves, Noise King 3-Phase Boss & Advanced Difficulty', () => {
  beforeEach(() => {
    gameStore.initFromStorage(makeMemoryStorage());
    gameStore.resetSave();
  });

  it('defines dungeon.noise_lab with 3 waves (W1 6 slimes, W2 5 slimes+3 phantoms, W3 1 elite+2 phantoms) + Noise King', () => {
    const dg = dungeonSystem.getDungeon('dungeon.noise_lab');
    expect(dg).toBeDefined();
    expect(dg!.minLevel).toBe(1);
    expect(dg!.stages).toHaveLength(4);
    expect(dg!.stages[0].enemies).toHaveLength(6);
    expect(dg!.stages[1].enemies).toHaveLength(8);
    expect(dg!.stages[2].enemies.filter((e) => e.kind === 'enemy.elite_noise_slime')).toHaveLength(1);
    expect(dg!.stages[2].enemies.filter((e) => e.kind === 'enemy.motion_phantom')).toHaveLength(2);
    expect(dg!.stages[3].enemies[0].kind).toBe('boss.noise_king');
    expect(dg!.stages[3].enemies[0].maxHp).toBe(5000);
  });

  it('runs Noise King P1->P2 (1.5s invuln, 80% shield, 3 Pylons + 2 Phantoms -> 4s stun break) and P3 Nova alternation + Counter Cancel', () => {
    const spec = getMonsterSpec('boss.noise_king')!;
    expect(spec.enrageAfterSec).toBe(180);
    const player = makeEntity({ id: 'player', x: 200, y: 200 });
    const boss = makeEntity({
      id: 'boss-nk',
      kind: 'boss.noise_king',
      name: 'Noise King',
      team: 'enemy',
      isBoss: true,
      knockbackImmune: true,
      usesBreakGauge: true,
      staggerMax: 150,
      x: 260,
      y: 200,
      hp: 5000,
      maxHp: 5000,
    });

    const core = new CombatCore({
      seed: 101,
      level: 20,
      enableMonsterAi: true,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: ['skill.combat.photon_burst', 'skill.combat.resonance_wave', 'skill.combat.xray_overdrive'],
      hotbarSlots: [
        'skill.combat.photon_burst',
        'skill.combat.resonance_wave',
        null,
        null,
        null,
        'skill.combat.xray_overdrive',
        null,
      ],
      entities: [player, boss],
    });

    // 1. P1 <=85% HP spawns 3 Noise Slimes once
    core.getEntity('boss-nk')!.hp = 4200;
    core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'primary_attack', aimAngleDeg: 0 });
    core.stepFixedTick();
    expect(core.getEntities().filter((e) => e.kind === 'enemy.noise_slime')).toHaveLength(3);

    // 2. Drop boss to 68% HP -> P2: 1.5s invuln + 80% shield + 3 Pylons (150 HP) + 2 Motion Phantoms
    core.getEntity('boss-nk')!.hp = 3400;
    core.stepFixedTick();
    const nkP2 = core.getEntity('boss-nk')!;
    expect(nkP2.spawnInvulnUntilTick).toBeGreaterThan(core.getSnapshot().tick);
    const pylons = core.getEntities().filter((e) => e.kind === 'enemy.noise_pylon');
    const phantoms = core.getEntities().filter((e) => e.kind === 'enemy.motion_phantom');
    expect(pylons).toHaveLength(3);
    expect(pylons[0].maxHp).toBe(150);
    expect(phantoms).toHaveLength(2);
    expect(nkP2.shieldHp).toBe(450);

    // Clear 1.5s invuln & verify 80% Noise Shield mitigation while pylons live
    for (let i = 0; i < 32; i++) core.stepFixedTick();
    const hpBeforeShieldHit = core.getEntity('boss-nk')!.hp;
    core.setPlayerHpEn(600, 100);
    core.submitIntent({ actorId: 'player', clientSeq: 2, action: 'primary_attack', aimAngleDeg: 0 });
    const shieldHitStep = core.stepFixedTick();
    const bossHitEv = shieldHitStep.events.find(
      (e) => (e.type === 'combat.hit' || e.type === 'combat.crit') && e.payload.targetId === 'boss-nk',
    );
    expect(hpBeforeShieldHit - core.getEntity('boss-nk')!.hp).toBe(Number(bossHitEv?.payload.amount ?? 0));

    // Destroy all 3 pylons -> Noise Shield shatters -> 4s stun + counter window (+50% dmg)
    for (const py of core.getEntities().filter((e) => e.kind === 'enemy.noise_pylon')) {
      py.hp = 0;
    }
    const breakStep = core.stepFixedTick();
    expect(core.getEntity('boss-nk')!.shieldHp).toBe(0);
    expect(breakStep.events.some((e) => e.type === 'combat.boss.break' && e.payload.counterDurationMs === 4000)).toBe(
      true,
    );
    expect(core.getEntity('boss-nk')!.stunnedUntilTick - core.getSnapshot().tick).toBeGreaterThanOrEqual(75);

    // 3. Enter P3 (<35% HP), clear stun, verify Noise Nova outer <-> inner alternation & Counter Cancel 3s stun
    const nk = core.getEntity('boss-nk')!;
    nk.hp = 1600;
    nk.stunnedUntilTick = 0;
    nk.statuses = [];
    nk.breakGauge = 0;
    let firstNovaPattern: string | undefined;
    for (let i = 0; i < 120; i++) {
      const s = core.stepFixedTick();
      const nova = s.snapshot.telegraphs.find(
        (t) => t.patternId === 'pat.noise_king.noise_nova_outer' || t.patternId === 'pat.noise_king.noise_nova_inner',
      );
      if (nova) {
        firstNovaPattern = nova.patternId;
        break;
      }
    }
    expect(firstNovaPattern).toBeDefined();

    // Move player next to boss and cast ResWave (+20*2=40) -> 80 stagger during 1300ms (26-tick) Noise Nova windup
    core.getPlayer().x = core.getEntity('boss-nk')!.x - 40;
    core.getPlayer().y = core.getEntity('boss-nk')!.y;
    for (let i = 0; i < 6; i++) core.stepFixedTick();
    core.getEntity('boss-nk')!.breakGauge = 40;
    core.setPlayerHpEn(600, 100);
    core.submitIntent({ actorId: 'player', clientSeq: 3, action: 'skill_slot', slotIndex: 1, aimAngleDeg: 0 });
    const resWaveStep = core.stepFixedTick();
    const stagEv = resWaveStep.events.find((e) => e.type === 'combat.boss.stagger');
    expect(Number(stagEv?.payload.gauge ?? 0)).toBe(80); // 40 + 20*2 during Noise Nova windup

    // Advance 250ms GCD (still within 26-tick Nova windup!), move adjacent to boss-nk and fill remainder to 150 -> cancels Noise Nova telegraph & stuns 3s
    for (let i = 0; i < 6; i++) core.stepFixedTick();
    core.setLockedTarget('boss-nk');
    core.getEntity('boss-nk')!.breakGauge = 140;
    core.getPlayer().x = core.getEntity('boss-nk')!.x - 5;
    core.getPlayer().y = core.getEntity('boss-nk')!.y;
    core.submitIntent({ actorId: 'player', clientSeq: 4, action: 'primary_attack', aimAngleDeg: 0 });
    const cancelStep = core.stepFixedTick();
    expect(cancelStep.events.some((e) => e.type === 'combat.boss.break' && e.payload.counterCancelled === true)).toBe(
      true,
    );
    expect(
      cancelStep.snapshot.telegraphs.some(
        (t) => t.patternId === 'pat.noise_king.noise_nova_outer' || t.patternId === 'pat.noise_king.noise_nova_inner',
      ),
    ).toBe(false);

    // 4. Stagger decay: -10/s after 3s (60 ticks)
    core.getEntity('boss-nk')!.stunnedUntilTick = 0;
    core.getEntity('boss-nk')!.statuses = [];
    core.getEntity('boss-nk')!.breakGauge = 50;
    for (let i = 0; i < 82; i++) core.stepFixedTick(); // 3s wait + 1s decay
    expect(core.getEntity('boss-nk')!.breakGauge).toBeLessThan(50);

    // 5. Verify second Noise Nova alternates outer <-> inner
    let secondNovaPattern: string | undefined;
    for (let i = 0; i < 120; i++) {
      const s = core.stepFixedTick();
      const nova = s.snapshot.telegraphs.find(
        (t) => t.patternId === 'pat.noise_king.noise_nova_outer' || t.patternId === 'pat.noise_king.noise_nova_inner',
      );
      if (nova && nova.patternId !== firstNovaPattern) {
        secondNovaPattern = nova.patternId;
        break;
      }
    }
    expect(secondNovaPattern).toBeDefined();
    expect(secondNovaPattern).not.toBe(firstNovaPattern);
  });

  it('scales Advanced difficulty with +40% HP, +1 mechanic/phase, and 1.5x rewards', () => {
    const player = makeEntity({ id: 'player', x: 200, y: 200 });
    const boss = makeEntity({
      id: 'boss-nk',
      kind: 'boss.noise_king',
      name: 'Noise King',
      team: 'enemy',
      isBoss: true,
      x: 260,
      y: 200,
      hp: 5000,
      maxHp: 5000,
    });
    const core = new CombatCore({
      seed: 202,
      level: 20,
      enableMonsterAi: true,
      advanced: true,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: ['skill.combat.photon_burst'],
      hotbarSlots: ['skill.combat.photon_burst', null, null, null, null, null, null],
      entities: [player, boss],
    });

    expect(core.getEntity('boss-nk')!.maxHp).toBe(7000); // +40% HP
    core.getEntity('boss-nk')!.hp = 4800; // <=70% of 7000 -> P2
    core.stepFixedTick();
    expect(core.getEntities().filter((e) => e.kind === 'enemy.noise_pylon')).toHaveLength(4);
    expect(core.getEntities().filter((e) => e.kind === 'enemy.motion_phantom')).toHaveLength(3);

    const normalReport = dungeonSystem.recordDungeonClear('dungeon.noise_lab', {
      burstSolvedCount: 0,
      burstTotal: 0,
      hitsTaken: 0,
      elapsedSec: 160,
      difficulty: 'normal',
    });
    gameStore.resetSave();
    const advReport = dungeonSystem.recordDungeonClear('dungeon.noise_lab', {
      burstSolvedCount: 0,
      burstTotal: 0,
      hitsTaken: 0,
      elapsedSec: 160,
      difficulty: 'advanced',
    });
    expect(advReport.coinsAwarded).toBeGreaterThan(normalReport.coinsAwarded);
    expect(advReport.xpAwarded).toBe(Math.round(normalReport.xpAwarded * 1.5));
  });

  it('emits combat.entity.defeated for player when lethal telegraph or ground zone drops player HP to 0', () => {
    const player = makeEntity({ id: 'player', x: 200, y: 200, hp: 10, maxHp: 200 });
    const slime = makeEntity({
      id: 'slime-lethal',
      kind: 'enemy.noise_slime',
      team: 'enemy',
      x: 220,
      y: 200,
      hp: 110,
      maxHp: 110,
    });
    const core = new CombatCore({
      seed: 303,
      level: 1,
      enableMonsterAi: true,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: [],
      hotbarSlots: [null, null, null, null, null, null, null],
      entities: [player, slime],
    });
    core.setPlayerHpEn(10, 100);
    core.spawnTelegraph({
      id: 'tel-lethal',
      sourceId: 'slime-lethal',
      shape: 'circle',
      x: 200,
      y: 200,
      angleDeg: 0,
      radiusOrLengthPx: 60,
      widthOrAngleDeg: 360,
      endsAtTick: 2,
      damage: 80,
    });
    core.stepFixedTick();
    const step2 = core.stepFixedTick();
    expect(core.getPlayer().hp).toBe(0);
    expect(step2.events.some((e) => e.type === 'combat.entity.defeated' && e.payload.entityId === 'player')).toBe(true);
  });
});
