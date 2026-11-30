import { describe, expect, it } from 'vitest';
import skillsData from '../../src/data/skills.json';
import { EffectRegistry } from '../../src/systems/combat/EffectRegistry';
import { StatusSystem } from '../../src/systems/combat/StatusSystem';
import { CombatCore } from '../../src/systems/combat/CombatCore';
import type { CombatEntityState } from '../../src/systems/combat/types';
import { equipmentSystem } from '../../src/systems/EquipmentSystem';
import { skillTreeSystem } from '../../src/systems/SkillTreeSystem';
import { validateCombatData } from '../../tools/validate-combat-data';

describe('EffectRegistry & Active Skill Data Contracts', () => {
  it('passes static combat data validation (all 27 active skills covered, 0 Phaser imports)', () => {
    expect(validateCombatData()).toEqual([]);
  });

  it('resolves all 27 active_dungeon skills and excludes allies/OAR on RT beamlet/arc', () => {
    const registry = new EffectRegistry();
    const statuses = new StatusSystem();
    const activeSkills = (skillsData as Array<{ id: string; kind: string }>).filter((s) => s.kind === 'active_dungeon');
    expect(activeSkills.length).toBe(27);

    for (const sk of activeSkills) {
      const specs = registry.resolveSkillEffects(sk.id);
      expect(specs.length).toBeGreaterThanOrEqual(1);
      for (const sid of specs[0].applyStatusIds ?? []) {
        expect(statuses.getDef(sid)).toBeDefined();
      }
    }

    // common-swift-scrubs must be mobility dash (no bogus 44 DMG attack)
    const swift = registry.resolveSkillEffects('common-swift-scrubs')[0];
    expect(swift.type).toBe('dash');
    expect(swift.bypassGcd).toBe(true);

    // rt-imrt-beamlet must protect allies and OAR node
    const player: CombatEntityState = {
      id: 'player',
      kind: 'player',
      name: 'Player',
      team: 'player',
      isBoss: false,
      x: 100,
      y: 120,
      facingDeg: 0,
      radiusPx: 10,
      hp: 120,
      maxHp: 120,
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
    };
    const oarNode: CombatEntityState = {
      ...player,
      id: 'oar-heart',
      kind: 'oar_node',
      name: 'Critical OAR Node',
      isOarNode: true,
      x: 160,
      y: 120,
    };
    const enemy: CombatEntityState = {
      ...player,
      id: 'enemy-1',
      kind: 'enemy.mottle_slime',
      name: 'Mottle Slime',
      team: 'enemy',
      x: 200,
      y: 120,
      hp: 300,
      maxHp: 300,
      armor: 20,
    };

    const core = new CombatCore({
      seed: 1337,
      level: 30,
      equipment: equipmentSystem.getSummary(),
      skillModifiers: skillTreeSystem.getModifiers(),
      unlockedSkills: ['rt-imrt-beamlet'],
      hotbarSlots: ['rt-imrt-beamlet', null, null, null, null, null],
      entities: [player, oarNode, enemy],
    });
    core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'skill_slot', slotIndex: 0, aimAngleDeg: 0 });
    core.stepFixedTick();
    expect(oarNode.hp).toBe(120);
    expect(core.getEntity('oar-heart')!.hp).toBe(120);
    expect(core.getEntity('enemy-1')!.hp).toBeLessThan(300);
  });
});
