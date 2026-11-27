import { beforeEach, describe, expect, it } from 'vitest';
import { setFeatureFlags, resetFeatureFlags } from '../../src/core/featureFlags';
import { gameStore } from '../../src/core/GameStore';
import { craftingSystem } from '../../src/systems/CraftingSystem';
import { equipmentSystem } from '../../src/systems/EquipmentSystem';
import { qaEngine } from '../../src/systems/QaEngine';
import { shopSystem } from '../../src/systems/ShopSystem';
import { zoneSystem } from '../../src/systems/ZoneSystem';

describe('Phase 3 Multi-Zone World, Economy, Crafting & QA Lab', () => {
  beforeEach(() => {
    const map = new Map<string, string>();
    gameStore.initFromStorage({
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => map.set(k, v),
      removeItem: (k: string) => map.delete(k),
    });
    gameStore.resetSave();
    resetFeatureFlags();
  });

  it('exposes 13 canonical zones (9 early unlocked + 4 Phase 6 Lv-gated) and unlocks Porter waypoints on visit', () => {
    expect(zoneSystem.getAllZones()).toHaveLength(13);
    expect(zoneSystem.getEarlyZones()).toHaveLength(9);

    expect(zoneSystem.canEnterZone('zone_ward_qa').ok).toBe(true);
    expect(zoneSystem.canEnterZone('zone_ward_ct')).toEqual({ ok: false, reason: 'level_too_low' });

    expect(zoneSystem.isPorterUnlocked('zone_supply_mall')).toBe(false);
    zoneSystem.visitZone('zone_supply_mall');
    expect(zoneSystem.isPorterUnlocked('zone_supply_mall')).toBe(true);
    expect(gameStore.getProfile().currentZone).toBe('zone_supply_mall');
    expect(gameStore.getProfile().visitedZones).toContain('zone_supply_mall');
  });

  it('prevents entering P6 wings when ctMriWings flag is disabled or level requirements are unmet', () => {
    setFeatureFlags({ ctMriWings: false });
    expect(zoneSystem.canEnterZone('zone_ward_ct')).toEqual({ ok: false, reason: 'future_wing' });

    resetFeatureFlags();
    expect(zoneSystem.canEnterZone('zone_ward_ct')).toEqual({ ok: false, reason: 'level_too_low' });

    gameStore.mutateProfile('case_complete', (draft) => {
      draft.xp = 60000;
    });
    expect(zoneSystem.canEnterZone('zone_ward_ct').ok).toBe(true);
  });

  it('handles all 7 shops (Coins + Duty Tokens), 40% sellback, and prevents selling unique equipped items', () => {
    expect(shopSystem.getAllShops()).toHaveLength(7);

    // Give coins & tokens cleanly
    gameStore.mutateProfile('case_complete', (draft) => {
      draft.coins = 500;
      draft.dutyTokens = 2;
    });

    // Fail buying expensive item without enough funds
    expect(shopSystem.buyItem('shop.radiopharm', 'emblem-golden-ray', 1)).toEqual({
      ok: false,
      reason: 'insufficient_funds',
    });

    // Buy cafeteria Iced Thai Tea (45 Coins) and consume it to restore Stamina
    expect(shopSystem.buyItem('shop.cafeteria', 'item-iced-thai-tea', 1).ok).toBe(true);
    expect(gameStore.getProfile().coins).toBe(455);
    expect(gameStore.getProfile().inventory['item-iced-thai-tea']).toBe(1);

    gameStore.mutateProfile('equipment_change', (draft) => {
      draft.worldStamina = 60;
    });
    expect(equipmentSystem.useConsumable('item-iced-thai-tea')).toBe(true);
    expect(gameStore.getProfile().worldStamina).toBe(85);
    expect(gameStore.getProfile().inventory['item-iced-thai-tea']).toBeUndefined();

    // Duty Token exchange shop
    expect(shopSystem.buyItem('shop.duty_quartermaster', 'uniform-white-coat', 1).ok).toBe(true);
    expect(gameStore.getProfile().dutyTokens).toBe(0);

    // Cannot sell equipped unique uniform; unequip -> sells at 40% (192 Coins)
    equipmentSystem.equipItem('uniform', 'uniform-white-coat');
    expect(shopSystem.sellItem('uniform-white-coat', 1)).toEqual({ ok: false, reason: 'not_sellable' });
    equipmentSystem.equipItem('uniform', 'uniform-intern-scrubs');
    const coinsBeforeSell = gameStore.getProfile().coins;
    expect(shopSystem.sellItem('uniform-white-coat', 1).ok).toBe(true);
    expect(gameStore.getProfile().coins).toBe(coinsBeforeSell + Math.floor(480 * 0.4));
  });

  it('runs 100%-deterministic Craft Workbench upgrades with zero RNG breakage', () => {
    expect(craftingSystem.getAllRecipes()).toHaveLength(5);
    expect(craftingSystem.canCraft('recipe.alara_apron_plus')).toEqual({ ok: false, reason: 'missing_mats' });

    gameStore.mutateProfile('case_complete', (draft) => {
      draft.coins = 500;
      draft.inventory['lead-apron'] = 1;
      draft.inventory['mat-lead-plate'] = 2;
    });

    expect(craftingSystem.craft('recipe.alara_apron_plus')).toBe(true);
    const p = gameStore.getProfile();
    expect(p.coins).toBe(300); // 500 - 200 coinCost
    expect(p.inventory['apron-alara-plus']).toBe(1);
    expect(p.inventory['lead-apron']).toBeUndefined();
    expect(p.inventory['mat-lead-plate']).toBeUndefined();
  });

  it('grades QA / Noise Lab cases cleanly and grants EXP, Coins, Duty Tokens, & Craft Materials', () => {
    expect(qaEngine.getAllCases()).toHaveLength(5);

    const fail = qaEngine.submitAnswer('qa-quantum-mottle', 1);
    expect(fail.passed).toBe(false);
    expect(fail.xpAwarded).toBe(0);

    const pass = qaEngine.submitAnswer('qa-quantum-mottle', 0);
    expect(pass.passed).toBe(true);
    expect(pass.xpAwarded).toBe(75);
    expect(pass.coinsAwarded).toBe(140);
    expect(pass.dutyTokensAwarded).toBe(1);
    expect(pass.itemsAwarded).toEqual(['mat-phantom-wax', 'token-qa-seal']);

    const p = gameStore.getProfile();
    expect(p.completedCases).toContain('qa-quantum-mottle');
    expect(p.legacyState.defeatedMonsters).toContain('qa-quantum-mottle');
    expect(p.inventory['mat-phantom-wax']).toBe(1);
    expect(p.inventory['token-qa-seal']).toBe(1);
  });
});
