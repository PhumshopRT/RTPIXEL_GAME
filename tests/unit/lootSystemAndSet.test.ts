import { beforeEach, describe, expect, it } from 'vitest';
import { gameStore } from '../../src/core/GameStore';
import { dungeonSystem } from '../../src/systems/DungeonSystem';
import { equipmentSystem } from '../../src/systems/EquipmentSystem';
import { lootSystem } from '../../src/systems/LootSystem';
import { shopSystem } from '../../src/systems/ShopSystem';

describe('Phase 4 LootSystem, Set ALARA Sentinel, Bestiary & Quartermaster', () => {
  beforeEach(() => {
    gameStore.initFromStorage({
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    });
    gameStore.resetSave();
  });

  it('banks crafting materials & bestiary species immediately on enemy defeat', () => {
    const mat1 = lootSystem.recordMonsterDefeat('enemy.lead_baffle_golem');
    const mat2 = lootSystem.recordMonsterDefeat('enemy.collimator_drone');
    expect(mat1).toBe('mat-lead-plate');
    expect(mat2).toBe('mat-quartz-lens');

    const p = gameStore.getProfile();
    expect(p.inventory['mat-lead-plate']).toBeGreaterThanOrEqual(1);
    expect(p.inventory['mat-quartz-lens']).toBeGreaterThanOrEqual(1);
    expect(p.dungeonBestiarySeen).toContain('enemy.lead_baffle_golem');
    expect(p.dungeonBestiarySeen).toContain('enemy.collimator_drone');

    const notes = lootSystem.getBestiaryNotes(['enemy.lead_baffle_golem', 'enemy.collimator_drone']);
    expect(notes).toHaveLength(2);
    expect(notes[0].concept).toContain('ในความจริง');
  });

  it('activates set.alara_sentinel 2pc & 4pc bonuses within <=30% combat cap and allows Duty Token Quartermaster exchange', () => {
    gameStore.mutateProfile('equipment_change', (draft) => {
      draft.dutyTokens = 10;
      draft.inventory['apron-alara-plus'] = 1;
      draft.inventory['eyewear-leaded-goggles'] = 1;
      draft.equippedSlots.apron = 'apron-alara-plus';
      draft.equippedSlots.eyewear = 'eyewear-leaded-goggles';
    });

    const sum2pc = equipmentSystem.getSummary();
    expect(sum2pc.alaraSetCount).toBe(2);
    expect(sum2pc.alaraSetTier).toBe('2pc');
    expect(sum2pc.skillPotencyBonus).toBeLessThanOrEqual(45);

    expect(shopSystem.buyItem('shop.duty_quartermaster', 'dosimeter-badge', 1).ok).toBe(true);
    expect(shopSystem.buyItem('shop.duty_quartermaster', 'emblem-golden-ray', 1).ok).toBe(true);

    gameStore.mutateProfile('equipment_change', (draft) => {
      draft.equippedSlots.dosimeter = 'dosimeter-badge';
      draft.equippedSlots.badge_aura = 'emblem-golden-ray';
    });

    const sum4pc = equipmentSystem.getSummary();
    expect(sum4pc.alaraSetCount).toBe(4);
    expect(sum4pc.alaraSetTier).toBe('4pc');
    expect(sum4pc.skillPotencyBonus).toBeLessThanOrEqual(45);

    const debrief = lootSystem.completeDungeonRun(
      'dungeon.scatter_crypt',
      { burstSolvedCount: 2, burstTotal: 2, hitsTaken: 0, elapsedSec: 42 },
      ['enemy.mottle_slime', 'boss.lord_scatter'],
      { 'mat-lead-plate': 2 },
      { sompongAssists: 3, maliHeals: 1, kengHintsAndStrikes: 4 },
      2,
    );
    expect(debrief.grade).toBe('S');
    expect(debrief.dungeonId).toBe('dungeon.scatter_crypt');
    expect(debrief.setBonusLabel).toContain('4pc');
    expect(debrief.bestiaryNotes).toHaveLength(2);
    expect(dungeonSystem.getPityState('dungeon.scatter_crypt').clears).toBe(1);
  });
});
