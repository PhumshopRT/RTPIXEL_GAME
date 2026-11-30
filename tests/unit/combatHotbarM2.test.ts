import { beforeEach, describe, expect, it } from 'vitest';
import { eventBus } from '../../src/core/EventBus';
import { gameStore } from '../../src/core/GameStore';
import { InputManager } from '../../src/core/InputManager';
import { SAVE_KEY, loadProfile, migrateProfile, type StorageLike } from '../../src/core/SaveManager';
import { equipmentSystem } from '../../src/systems/EquipmentSystem';
import { hotbarSystem } from '../../src/systems/HotbarSystem';

function makeMemoryStorage(initial: Record<string, string> = {}): StorageLike & { store: Record<string, string> } {
  const store: Record<string, string> = { ...initial };
  return {
    store,
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => {
      store[k] = v;
    },
    removeItem: (k) => {
      delete store[k];
    },
  };
}

describe('M2 Hotbar [1-5][Ult][Utility], Input Parity & Hospital Consumables', () => {
  beforeEach(() => {
    gameStore.initFromStorage(makeMemoryStorage());
    gameStore.resetSave();
    hotbarSystem.resetCooldowns();
  });

  it('migrates legacy 6-slot hotbar -> [1-5][Ult][Utility] without losing assignments + stores overflow backup & 1-time notice', () => {
    const legacy = {
      schema: 9,
      xp: 6000,
      coins: 500,
      completedCases: [],
      unlockedSkills: [
        'pc-calm-breath',
        'common-swift-scrubs',
        'com-alara-ethos',
        'pos-scapula-cue',
        'pos-rotation-snap',
        'rp-alara-bonus',
        'xr-grand-radiograph',
      ],
      equipped: ['uniform-intern-scrubs'],
      achievements: [],
      completedLessons: [],
      hiddenFinds: [],
      visitedZones: ['hospital'],
      hotbarSlots: [
        'pc-calm-breath',
        'common-swift-scrubs',
        'com-alara-ethos',
        'pos-scapula-cue',
        'xr-grand-radiograph', // Ult in old slot 4 -> should move to Ult slot [5]!
        'pos-rotation-snap',
      ],
    };

    const migrated = migrateProfile(legacy)!;
    expect(migrated.hotbarSlots).toHaveLength(7);
    expect(migrated.hotbarSlots[0]).toBe('pc-calm-breath');
    expect(migrated.hotbarSlots[1]).toBe('common-swift-scrubs');
    expect(migrated.hotbarSlots[2]).toBe('com-alara-ethos');
    expect(migrated.hotbarSlots[3]).toBe('pos-scapula-cue');
    expect(migrated.hotbarSlots[4]).toBe('pos-rotation-snap');
    expect(migrated.hotbarSlots[5]).toBe('xr-grand-radiograph');
    expect(migrated.hotbarSlots[6]).toBeNull();
    expect(migrated.hotbarMigrationNoticePending).toBe(true);

    // Overflow scenario: 6 non-ult skills in legacy 6 slots preserves backup loadout
    const overflowLegacy = {
      ...legacy,
      hotbarSlots: [
        'pc-calm-breath',
        'common-swift-scrubs',
        'com-alara-ethos',
        'pos-scapula-cue',
        'pos-rotation-snap',
        'rp-alara-bonus',
      ],
    };
    const overflowMigrated = migrateProfile(overflowLegacy)!;
    expect(overflowMigrated.hotbarSlots.slice(0, 5)).toEqual([
      'pc-calm-breath',
      'common-swift-scrubs',
      'com-alara-ethos',
      'pos-scapula-cue',
      'pos-rotation-snap',
    ]);
    expect(overflowMigrated.hotbarOverflowBackup).toEqual(overflowLegacy.hotbarSlots);
    expect(overflowMigrated.hotbarMigrationNoticePending).toBe(true);

    const storage = makeMemoryStorage({ [SAVE_KEY]: JSON.stringify(overflowLegacy) });
    gameStore.initFromStorage(storage);
    const notice = hotbarSystem.consumeMigrationNotice();
    expect(notice.show).toBe(true);
    expect(notice.overflow).toEqual(overflowLegacy.hotbarSlots);
    expect(hotbarSystem.consumeMigrationNotice().show).toBe(false);
    expect(loadProfile(storage).profile.hotbarMigrationNoticePending).toBe(false);
  });

  it('enforces M2 dungeon InputManager parity (Space attack, E interact, 1-5, 6/R Ult, Q/7 Utility, Tab/Shift+Tab)', () => {
    const input = new InputManager();
    input.setSceneContext('dungeon');

    const slots: number[] = [];
    const actions: Array<{ action: string; direction?: number }> = [];
    const offSlot = eventBus.on('hotbar:triggerSlot', ({ slotIndex }) => slots.push(slotIndex));
    const offAct = eventBus.on('dungeon:combatAction', (p) => actions.push(p));

    try {
      let spacePrevented = false;
      let tabPrevented = false;
      input.dispatchKeyDownForTest('Space', () => {
        spacePrevented = true;
      });
      input.dispatchKeyDownForTest('KeyE');
      input.dispatchKeyDownForTest('Digit1');
      input.dispatchKeyDownForTest('Digit5');
      input.dispatchKeyDownForTest('Digit6');
      input.dispatchKeyDownForTest('KeyR');
      input.dispatchKeyDownForTest('KeyQ');
      input.dispatchKeyDownForTest('Digit7');
      input.dispatchKeyDownForTest('Tab', () => {
        tabPrevented = true;
      });
      input.dispatchKeyDownForTest('Tab', () => undefined, true);

      expect(spacePrevented).toBe(true);
      expect(tabPrevented).toBe(true);
      expect(slots).toEqual([0, 4, 5, 5, 6, 6]);
      expect(actions).toEqual([
        { action: 'primaryAttack' },
        { action: 'interact' },
        { action: 'cycleTarget', direction: 1 },
        { action: 'cycleTarget', direction: -1 },
      ]);
    } finally {
      offSlot();
      offAct();
    }
  });

  it('supports +35% HP (12s CD) & +50 EN (20s CD) hospital food/drink consumables in Utility slot [6]', () => {
    const soup = equipmentSystem.getItem('item-hospital-corn-soup')!;
    const drink = equipmentSystem.getItem('item-honey-lime-electrolyte')!;
    expect(soup.hpRestorePct).toBe(0.35);
    expect(soup.cooldownMs).toBe(12000);
    expect(drink.energyRestore).toBe(50);
    expect(drink.cooldownMs).toBe(20000);

    gameStore.mutateProfile('equipment_change', (draft) => {
      draft.inventory['item-hospital-corn-soup'] = 2;
      draft.inventory['item-honey-lime-electrolyte'] = 1;
    });

    expect(hotbarSystem.assignSlot(6, 'item-hospital-corn-soup')).toBe(true);
    const r1 = hotbarSystem.useSlot(6, 10000);
    expect(r1.fired).toBe(true);
    expect(r1.isConsumable).toBe(true);
    expect(r1.hpRestorePct).toBe(0.35);
    expect(gameStore.getProfile().inventory['item-hospital-corn-soup']).toBe(1);

    // On 12s CD at t=15000 -> rejected
    const r2 = hotbarSystem.useSlot(6, 15000);
    expect(r2.fired).toBe(false);
    expect(r2.reason).toBe('on_cooldown');

    // Switch to Energy drink at t=15000 -> succeeds and deducts 1
    expect(hotbarSystem.assignSlot(6, 'item-honey-lime-electrolyte')).toBe(true);
    const r3 = hotbarSystem.useSlot(6, 15000);
    expect(r3.fired).toBe(true);
    expect(r3.energyRestore).toBe(50);
    expect(gameStore.getProfile().inventory['item-honey-lime-electrolyte']).toBeUndefined();
  });
});
