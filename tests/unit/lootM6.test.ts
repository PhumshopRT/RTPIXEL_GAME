import { beforeEach, describe, expect, it } from 'vitest';
import { gameStore } from '../../src/core/GameStore';
import { MAX_BAG_SLOTS, MAX_ITEM_STACK, tryAddInventoryWithBagProtection } from '../../src/core/SaveManager';
import { dungeonSystem } from '../../src/systems/DungeonSystem';
import { lootSystem } from '../../src/systems/LootSystem';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
  };
}

describe('M6 Transparent Drops, 20*Wave Bonus, Chest 5-Run Pity, First Clear & Full-Bag Protection', () => {
  beforeEach(() => {
    gameStore.initFromStorage(makeMemoryStorage());
    gameStore.resetSave();
  });

  it('maps transparent Noise Lab monster drops and scales quantities on Advanced', () => {
    expect(lootSystem.getDropTableEntry('enemy.noise_slime').itemId).toBe('mat-noise-crystal');
    expect(lootSystem.getDropTableEntry('enemy.motion_phantom').itemId).toBe('mat-phantom-shard');
    expect(lootSystem.getDropTableEntry('boss.noise_king').itemId).toBe('mat-noise-king-core');

    const slimeDrop = lootSystem.recordMonsterDefeatDetailed('enemy.noise_slime', 'normal');
    expect(slimeDrop).toEqual({ itemId: 'mat-noise-crystal', qty: 1, bagFull: false });
    const eliteAdvDrop = lootSystem.recordMonsterDefeatDetailed('enemy.elite_noise_slime', 'advanced');
    expect(eliteAdvDrop).toEqual({ itemId: 'mat-phantom-shard', qty: 3, bagFull: false });
  });

  it('awards 20*wave coin bonus, guaranteed Noise King Core, 10% rare drop / 5-run pity, and First Clear Noise Breaker +2 SP', () => {
    // Set player to Lv.99 first, then reset skillPoints = 0 so XP awards don't mix level-up SP into First Clear SP verification
    gameStore.mutateProfile('case_complete', (d) => {
      d.xp = 9_999_999;
    });
    gameStore.mutateProfile('case_complete', (d) => {
      d.skillPoints = 0;
    });
    // Run 1 (non-10% rare roll): First Clear grants title-noise-breaker + 2 SP + 1 Core + 20*4 wave bonus
    const r1 = dungeonSystem.recordDungeonClear('dungeon.noise_lab', {
      burstSolvedCount: 0,
      burstTotal: 0,
      hitsTaken: 3,
      elapsedSec: 150,
      wavesCleared: 4,
      rareRoll: 0.5,
    });
    expect(r1.firstClearReward).toBe('title-noise-breaker');
    expect(r1.guaranteedCoreQty).toBe(1);
    expect(r1.coinsAwarded).toBe(180 + 80); // baseCoins 180 + 20*4 waves
    expect(r1.pityCounter).toBe(1);
    let p = gameStore.getProfile();
    expect(p.inventory['title-noise-breaker']).toBe(1);
    expect(p.inventory['mat-noise-king-core']).toBe(1);
    expect(p.skillPoints).toBe(2);
    expect(p.combatRecords?.noiseLabClears).toBe(1);

    // Runs 2..4 fail 10% roll -> pity builds; Run 5 hits 5-run pity guarantee!
    for (let i = 2; i <= 4; i++) {
      const rx = dungeonSystem.recordDungeonClear('dungeon.noise_lab', {
        burstSolvedCount: 0,
        burstTotal: 0,
        hitsTaken: 3,
        elapsedSec: 160,
        wavesCleared: 4,
        rareRoll: 0.5,
      });
      expect(rx.firstClearReward).toBeNull();
      expect(rx.rareItemDropped).toBeNull();
      expect(rx.pityCounter).toBe(i);
    }

    const r5 = dungeonSystem.recordDungeonClear('dungeon.noise_lab', {
      burstSolvedCount: 0,
      burstTotal: 0,
      hitsTaken: 3,
      elapsedSec: 155,
      wavesCleared: 4,
      rareRoll: 0.5,
    });
    expect(r5.rareItemDropped).toBeTruthy();
    expect(r5.pityCounter).toBe(0);
    p = gameStore.getProfile();
    expect(p.skillPoints).toBe(2); // First Clear SP awarded once only
    expect(p.inventory['mat-noise-king-core']).toBe(5);

    // Run 6 hits 10% rare roll directly
    const r6 = dungeonSystem.recordDungeonClear('dungeon.noise_lab', {
      burstSolvedCount: 0,
      burstTotal: 0,
      hitsTaken: 3,
      elapsedSec: 140,
      wavesCleared: 4,
      rareRoll: 0.05,
    });
    expect(r6.rareItemDropped).toBeTruthy();
    expect(r6.pityCounter).toBe(0);
  });

  it('protects against bag overflow at MAX_BAG_SLOTS and clamps stacks at MAX_ITEM_STACK', () => {
    const inv: Record<string, number> = {};
    for (let i = 0; i < MAX_BAG_SLOTS; i++) {
      inv[`dummy-item-${i}`] = 1;
    }
    const blocked = tryAddInventoryWithBagProtection(inv, 'mat-noise-crystal', 2);
    expect(blocked).toEqual({ added: 0, bagFull: true });
    expect(inv['mat-noise-crystal']).toBeUndefined();

    // Existing slot still stacks cleanly up to MAX_ITEM_STACK clamp
    inv['dummy-item-0'] = MAX_ITEM_STACK - 2;
    const clamped = tryAddInventoryWithBagProtection(inv, 'dummy-item-0', 5);
    expect(clamped).toEqual({ added: 2, bagFull: false });
    expect(inv['dummy-item-0']).toBe(MAX_ITEM_STACK);
  });
});
