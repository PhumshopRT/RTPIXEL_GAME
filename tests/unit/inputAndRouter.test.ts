import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { eventBus, TypedEventBus } from '../../src/core/EventBus';
import { buildWalkGrid, findGridPath, type TiledMapData } from '../../src/core/GridPathfinder';
import { InputManager } from '../../src/core/InputManager';
import { SceneDisposalBag } from '../../src/core/SceneRouter';
import { dungeonSystem } from '../../src/systems/DungeonSystem';

describe('InputManager, SceneDisposalBag & Shared GridPathfinder', () => {
  it('normalizes diagonal keyboard movement magnitude to 1', () => {
    const input = new InputManager();
    input.setKeyForTest('KeyW', true);
    input.setKeyForTest('KeyD', true);
    const vec = input.getMovementVector();
    expect(Math.hypot(vec.x, vec.y)).toBeCloseTo(1, 5);
    expect(vec.x).toBeCloseTo(Math.SQRT1_2, 5);
    expect(vec.y).toBeCloseTo(-Math.SQRT1_2, 5);
  });

  it('zeros held movement on menu lock and resets queued interact on resetAll', () => {
    const input = new InputManager();
    input.setKeyForTest('KeyD', true);
    expect(input.getMovementVector().x).toBe(1);

    input.setLocked(true);
    expect(input.getMovementVector()).toEqual({ x: 0, y: 0 });
    input.setLocked(false);
    expect(input.getMovementVector()).toEqual({ x: 0, y: 0 });

    input.triggerVirtualInteract();
    input.resetAll();
    expect(input.consumeInteract()).toBe(false);
  });

  it('prevents listener leaks across repeated scene shutdown cycles', () => {
    const bus = new TypedEventBus();
    for (let i = 0; i < 10; i++) {
      const bag = new SceneDisposalBag();
      let stoppedTimers = 0;
      let stoppedTweens = 0;
      bag.trackCleanup(bus.on('store:changed', () => undefined));
      bag.trackCleanup(bus.on('player:interact-trigger', () => undefined));
      bag.trackTimer({ remove: () => stoppedTimers++ });
      bag.trackTween({ stop: () => stoppedTweens++ });
      expect(bus.listenerCount()).toBe(2);
      bag.disposeAll();
      expect(stoppedTimers).toBe(1);
      expect(stoppedTweens).toBe(1);
      expect(bag.activeCount()).toBe(0);
      expect(bus.listenerCount()).toBe(0);
    }
  });

  it('computes collision-free A* routes into cutaway lobby and X-Ray door', () => {
    const map = JSON.parse(readFileSync(resolve('src/data/maps/hospital.json'), 'utf8')) as TiledMapData;
    const grid = buildWalkGrid(map);

    const pathToLobby = findGridPath(grid, { x: 320, y: 240 }, { x: 248, y: 104 });
    expect(pathToLobby.length).toBeGreaterThan(3);

    const pathToXray = findGridPath(grid, { x: 248, y: 104 }, { x: 576, y: 192 });
    expect(pathToXray.length).toBeGreaterThan(5);
  });

  it('blocks KeyP when locked and routes Numpad1..6 + combat actions cleanly', () => {
    const input = new InputManager();
    let partyOpened = 0;
    const slotsFired: number[] = [];
    const actions: string[] = [];

    const offParty = eventBus.on('party:open', () => partyOpened++);
    const offSlot = eventBus.on('hotbar:triggerSlot', ({ slotIndex }) => slotsFired.push(slotIndex));
    const offAct = eventBus.on('dungeon:combatAction', ({ action }) => actions.push(action));

    try {
      input.setLocked(true);
      input.dispatchKeyDownForTest('KeyP');
      expect(partyOpened).toBe(0);

      input.setLocked(false);
      input.dispatchKeyDownForTest('KeyP');
      expect(partyOpened).toBe(1);

      input.dispatchKeyDownForTest('Digit1');
      input.dispatchKeyDownForTest('Numpad6');
      expect(slotsFired).toEqual([0, 5]);

      let tabPrevented = false;
      input.dispatchKeyDownForTest('ShiftLeft');
      input.dispatchKeyDownForTest('Tab', () => {
        tabPrevented = true;
      });
      input.dispatchKeyDownForTest('KeyF');
      input.dispatchKeyDownForTest('KeyQ');
      expect(tabPrevented).toBe(true);
      expect(actions).toEqual(['dodge', 'cycleTarget', 'primaryAttack', 'cycleTarget']);
    } finally {
      offParty();
      offSlot();
      offAct();
    }
  });

  it('enforces dungeon minLevel requirements for entry gates', () => {
    expect(dungeonSystem.canEnterDungeon('dungeon.scatter_crypt', 1)).toEqual({
      ok: false,
      minLevel: 12,
      reason: 'level_too_low',
    });
    expect(dungeonSystem.canEnterDungeon('dungeon.scatter_crypt', 12)).toEqual({
      ok: true,
      minLevel: 12,
    });
    expect(dungeonSystem.canEnterDungeon('dungeon.isotope_vault', 61).ok).toBe(false);
    expect(dungeonSystem.canEnterDungeon('dungeon.isotope_vault', 62).ok).toBe(true);
  });
});
