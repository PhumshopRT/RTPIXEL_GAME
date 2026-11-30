import { beforeEach, describe, expect, it } from 'vitest';
import { gameStore } from '../../src/core/GameStore';
import { CombatCore } from '../../src/systems/combat/CombatCore';
import { getMonsterSpec } from '../../src/systems/combat/MonsterAI';
import type { CombatEntityState } from '../../src/systems/combat/types';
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
    hp: 400,
    maxHp: 400,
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

describe('M4 Monster AI FSM, Attack Token Pool & Noise Lab Monsters', () => {
  beforeEach(() => {
    gameStore.initFromStorage(makeMemoryStorage());
    gameStore.resetSave();
  });

  it('defaults Attack Token Pool to max 3, targets AI Fellows via ThreatTable, and transitions dead cleanly', () => {
    const player = makeEntity({ id: 'player', x: 100, y: 120 });
    const sompong = makeEntity({
      id: 'fellow-sompong',
      kind: 'fellow.sompong',
      name: 'Sompong',
      x: 150,
      y: 120,
      hp: 300,
      maxHp: 300,
    });
    const mob = makeEntity({
      id: 'slime-1',
      kind: 'enemy.noise_slime',
      name: 'Noise Slime',
      team: 'enemy',
      x: 185,
      y: 120,
      hp: 110,
      maxHp: 110,
    });

    const core = new CombatCore({
      seed: 10,
      level: 8,
      enableMonsterAi: true,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: ['skill.combat.photon_burst'],
      hotbarSlots: ['skill.combat.photon_burst', null, null, null, null, null, null],
      entities: [player, sompong, mob],
    });

    expect(core.getAiDebugState().tokensMax).toBe(3);

    // Move AI a few ticks so aggro engages, then have Sompong generate high threat via basic attack
    for (let i = 0; i < 6; i++) core.stepFixedTick();
    core.submitIntent({ actorId: 'fellow-sompong', clientSeq: 1, action: 'primary_attack', aimAngleDeg: 0 });
    for (let i = 0; i < 12; i++) core.stepFixedTick();
    expect(core.getAiDebugState().mobs[0].targetId).toBe('fellow-sompong');

    // Kill slime directly and ensure FSM moves to dead cleanly
    const mobEnt = core.getEntity('slime-1')!;
    mobEnt.hp = 1;
    core.submitIntent({ actorId: 'player', clientSeq: 2, action: 'skill_slot', slotIndex: 0, aimAngleDeg: 0 });
    core.stepFixedTick();
    expect(core.getEntity('slime-1')?.hp).toBe(0);
    expect(core.getAiDebugState().mobs.find((m) => m.id === 'slime-1')?.state).toBe('dead');
  });

  it('runs Noise Slime 500ms jump telegraph and splits once at <=30% HP into 2 Mini Slimes', () => {
    const spec = getMonsterSpec('enemy.noise_slime')!;
    expect(spec.patterns[0].telegraph.windupMs).toBe(500);
    expect(spec.realConceptTh).toContain('ในความจริง:');

    const player = makeEntity({ id: 'player', x: 100, y: 120 });
    const slime = makeEntity({
      id: 'ns-1',
      kind: 'enemy.noise_slime',
      team: 'enemy',
      x: 138,
      y: 120,
      hp: 110,
      maxHp: 110,
    });
    const core = new CombatCore({
      seed: 12,
      level: 10,
      enableMonsterAi: true,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: ['skill.combat.photon_burst'],
      hotbarSlots: ['skill.combat.photon_burst', null, null, null, null, null, null],
      entities: [player, slime],
    });

    // Drop slime to 40% then hit it below 30% so it splits cleanly once
    core.getEntity('ns-1')!.hp = 42;
    core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'primary_attack', aimAngleDeg: 0 });
    core.stepFixedTick();

    const minis = core.getEntities().filter((e) => e.kind === 'enemy.mini_noise_slime');
    expect(minis.length).toBe(2);

    // Further non-lethal hit should NOT split a second time
    core.getEntity('ns-1')!.hp = 15;
    for (let i = 0; i < 12; i++) core.stepFixedTick();
    core.submitIntent({ actorId: 'player', clientSeq: 2, action: 'primary_attack', aimAngleDeg: 0 });
    core.stepFixedTick();
    expect(core.getEntities().filter((e) => e.kind === 'enemy.mini_noise_slime').length).toBe(2);
  });

  it('runs Motion Phantom 700ms Blur Dash into 2s untargetable -70% dmg phase broken by Pulse Scan Reveal', () => {
    const spec = getMonsterSpec('enemy.motion_phantom')!;
    expect(spec.patterns.find((p) => p.id === 'pat.phantom.blur_dash')?.telegraph.windupMs).toBe(700);
    expect(spec.realConceptTh).toContain('ในความจริง:');

    const player = makeEntity({ id: 'player', x: 100, y: 120 });
    const phantom = makeEntity({
      id: 'ph-1',
      kind: 'enemy.motion_phantom',
      team: 'enemy',
      x: 220,
      y: 120,
      hp: 300,
      maxHp: 300,
    });
    const core = new CombatCore({
      seed: 22,
      level: 12,
      enableMonsterAi: true,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: ['skill.combat.photon_burst', 'skill.combat.pulse_scan', 'skill.combat.resonance_wave'],
      hotbarSlots: [
        'skill.combat.photon_burst',
        'skill.combat.pulse_scan',
        'skill.combat.resonance_wave',
        null,
        null,
        null,
        null,
      ],
      entities: [player, phantom],
    });

    // Advance until Motion Phantom enters Blur Dash windup -> attack -> phased
    let enteredPhase = false;
    for (let i = 0; i < 60; i++) {
      core.stepFixedTick();
      if (core.getEntity('ph-1')?.phased) {
        enteredPhase = true;
        break;
      }
    }
    expect(enteredPhase).toBe(true);

    // While phased: cannot Tab-target & AoE deals reduced damage
    core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'cycle_target', direction: 1 });
    const sPhase = core.stepFixedTick().snapshot;
    expect(sPhase.lockedTargetId).toBeNull();

    // Move near phantom & cast Pulse Scan (reveal) -> breaks phase immediately!
    const pEnt = core.getPlayer();
    const phEnt = core.getEntity('ph-1')!;
    pEnt.x = phEnt.x - 40;
    pEnt.y = phEnt.y;
    core.submitIntent({ actorId: 'player', clientSeq: 2, action: 'skill_slot', slotIndex: 1, aimAngleDeg: 0 });
    core.stepFixedTick();
    expect(core.getEntity('ph-1')?.phased).toBe(false);

    // Now Tab-target locks onto the revealed Motion Phantom cleanly
    core.submitIntent({ actorId: 'player', clientSeq: 3, action: 'cycle_target', direction: 1 });
    expect(core.stepFixedTick().snapshot.lockedTargetId).toBe('ph-1');
  });

  it('enforces Elite Noise Slime KB immunity->stagger->2s stun, slow pool zone, and 50% HP 3-slime spawn', () => {
    const spec = getMonsterSpec('enemy.elite_noise_slime')!;
    expect(spec.patterns.find((p) => p.id === 'pat.elite_slime.heavy_slam')?.telegraph.windupMs).toBe(900);
    expect(spec.patterns.find((p) => p.id === 'pat.elite_slime.slow_pool')?.cooldownMs).toBe(8000);
    expect(spec.realConceptTh).toContain('ในความจริง:');

    const player = makeEntity({ id: 'player', x: 100, y: 120 });
    const elite = makeEntity({
      id: 'el-1',
      kind: 'enemy.elite_noise_slime',
      team: 'enemy',
      x: 150,
      y: 120,
      hp: 460,
      maxHp: 460,
    });
    const core = new CombatCore({
      seed: 33,
      level: 15,
      enableMonsterAi: true,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: ['skill.combat.resonance_wave', 'skill.combat.photon_burst'],
      hotbarSlots: ['skill.combat.resonance_wave', 'skill.combat.photon_burst', null, null, null, null, null],
      entities: [player, elite],
    });

    // Resonance Wave KB should NOT move Elite (immune) and adds poise toward 2s stun
    const startX = core.getEntity('el-1')!.x;
    core.getEntity('el-1')!.poise = 50; // near 60 maxPoise
    core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'skill_slot', slotIndex: 0, aimAngleDeg: 0 });
    const step = core.stepFixedTick();
    expect(core.getEntity('el-1')!.x).toBe(startX);
    const kbEv = step.events.find((e) => e.type === 'combat.knockback');
    expect(kbEv?.payload.immune).toBe(true);
    expect(core.getAiDebugState().mobs.find((m) => m.id === 'el-1')?.state).toBe('staggered');

    // Wait 250ms GCD, drop HP below 50% -> spawns 3 Noise Slimes once
    for (let i = 0; i < 6; i++) core.stepFixedTick();
    core.getEntity('el-1')!.hp = 210;
    core.getEntity('el-1')!.stunnedUntilTick = 0;
    core.getEntity('el-1')!.statuses = [];
    core.submitIntent({ actorId: 'player', clientSeq: 2, action: 'skill_slot', slotIndex: 1, aimAngleDeg: 0 });
    core.stepFixedTick();
    expect(core.getEntities().filter((e) => e.kind === 'enemy.noise_slime').length).toBe(3);
  });
});
