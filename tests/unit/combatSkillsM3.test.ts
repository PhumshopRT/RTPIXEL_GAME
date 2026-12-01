import { beforeEach, describe, expect, it } from 'vitest';
import { gameStore } from '../../src/core/GameStore';
import { CombatCore } from '../../src/systems/combat/CombatCore';
import type { CombatEntityState } from '../../src/systems/combat/types';
import { equipmentSystem } from '../../src/systems/EquipmentSystem';
import { COMBAT_STARTER_SKILL_IDS, skillTreeSystem } from '../../src/systems/SkillTreeSystem';
import { resolveViewportInputMode } from '../../src/ui/inputMode';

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
    x: 100,
    y: 120,
    facingDeg: 0,
    radiusPx: 10,
    hp: 200,
    maxHp: 200,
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

describe('M3 6 Combat Skills, Tutorial Free Grant, Rank Upgrades & Clinical Reality', () => {
  beforeEach(() => {
    gameStore.initFromStorage(makeMemoryStorage());
    gameStore.resetSave();
  });

  it('has all 6 combat skills linked cleanly and "ในความจริง:" in every skill without unsafe phrasing', () => {
    const all = skillTreeSystem.getAllSkills();
    for (const id of COMBAT_STARTER_SKILL_IDS) {
      const def = skillTreeSystem.getSkill(id);
      expect(def).toBeDefined();
      expect(def!.kind).toBe('active_dungeon');
    }
    for (const sk of all) {
      expect(sk.realityTh).toContain('ในความจริง:');
      expect(sk.descTh).not.toContain('ยิงรังสีใส่');
      expect(sk.realityTh).not.toContain('ยิงรังสีใส่');
    }
  });

  it('grants free Photon Burst Lv.1 on first dungeon entry when player has no combat skills', () => {
    expect(gameStore.getProfile().skillPoints).toBe(0);
    expect(skillTreeSystem.grantTutorialCombatSkill()).toBe(true);
    const p = gameStore.getProfile();
    expect(p.unlockedSkills).toContain('skill.combat.photon_burst');
    expect(skillTreeSystem.getSkillLevel('skill.combat.photon_burst')).toBe(1);
    expect(p.hotbarSlots[0]).toBe('skill.combat.photon_burst');
    expect(p.skillPoints).toBe(0);
    // Idempotent on subsequent dungeon entries
    expect(skillTreeSystem.grantTutorialCombatSkill()).toBe(false);
  });

  it('upgrades regular skills Lv.2-5 and Ult Lv.2-3 with coins + dungeon materials and boosts CombatCore output', () => {
    gameStore.mutateProfile('skill_change', (d) => {
      d.coins = 5000;
      d.skillPoints = 6;
      d.inventory['mat-noise-crystal'] = 20;
      d.inventory['mat-phantom-shard'] = 25;
      d.inventory['mat-noise-king-core'] = 15;
    });

    for (const id of COMBAT_STARTER_SKILL_IDS) {
      expect(skillTreeSystem.learnSkill(id)).toBe(true);
    }

    // Upgrade photon_burst 1 -> 5
    for (let targetLv = 2; targetLv <= 5; targetLv++) {
      expect(skillTreeSystem.canUpgradeSkill('skill.combat.photon_burst').ok).toBe(true);
      expect(skillTreeSystem.upgradeSkill('skill.combat.photon_burst')).toBe(true);
      expect(skillTreeSystem.getSkillLevel('skill.combat.photon_burst')).toBe(targetLv);
    }
    expect(skillTreeSystem.canUpgradeSkill('skill.combat.photon_burst').reason).toBe('max_level');

    // Upgrade xray_overdrive (Ult) 1 -> 3
    for (let targetLv = 2; targetLv <= 3; targetLv++) {
      expect(skillTreeSystem.canUpgradeSkill('skill.combat.xray_overdrive').ok).toBe(true);
      expect(skillTreeSystem.upgradeSkill('skill.combat.xray_overdrive')).toBe(true);
      expect(skillTreeSystem.getSkillLevel('skill.combat.xray_overdrive')).toBe(targetLv);
    }
    expect(skillTreeSystem.canUpgradeSkill('skill.combat.xray_overdrive').reason).toBe('max_level');

    // Verify CombatCore applies Lv.5 rank scaling (+60% dmg, -3 EN cost) & 250ms GCD
    const runWithLv = (lv: number) => {
      const player = makeEntity({ id: 'player', x: 100, y: 120 });
      const mob = makeEntity({ id: 'mob-1', team: 'enemy', x: 160, y: 120, hp: 500, maxHp: 500 });
      const core = new CombatCore({
        seed: 77,
        level: 10,
        equipment: equipmentSystem.getSummary(),
        skillModifiers: skillTreeSystem.getModifiers(),
        unlockedSkills: ['skill.combat.photon_burst', 'skill.combat.pulse_scan'],
        skillLevels: { 'skill.combat.photon_burst': lv },
        hotbarSlots: ['skill.combat.photon_burst', 'skill.combat.pulse_scan', null, null, null, null, null],
        entities: [player, mob],
      });
      core.setPlayerHpEn(200, 100);
      core.submitIntent({ actorId: 'player', clientSeq: 1, action: 'skill_slot', slotIndex: 0, aimAngleDeg: 0 });
      const step = core.stepFixedTick();
      const dmgEv = step.events.find((e) => e.type === 'combat.hit' || e.type === 'combat.crit');
      const enUsed = 100 - Math.floor(step.snapshot.energy);
      return { dmg: Number(dmgEv?.payload.amount ?? 0), enUsed, core };
    };

    const lv1 = runWithLv(1);
    const lv5 = runWithLv(5);
    expect(lv5.dmg).toBeGreaterThan(lv1.dmg);
    expect(lv5.enUsed).toBeLessThan(lv1.enUsed);

    // 250ms GCD check: 5 ticks @ 50ms -> slot 1 rejected at tick 2, succeeds at tick 6!
    lv1.core.submitIntent({ actorId: 'player', clientSeq: 2, action: 'skill_slot', slotIndex: 1, aimAngleDeg: 0 });
    const rej = lv1.core.stepFixedTick();
    expect(rej.events.some((e) => e.type === 'combat.skill.rejected' && e.payload.reason === 'gcd_active')).toBe(true);
    lv1.core.advanceTime(250);
    lv1.core.submitIntent({ actorId: 'player', clientSeq: 3, action: 'skill_slot', slotIndex: 1, aimAngleDeg: 0 });
    const ok = lv1.core.stepFixedTick();
    expect(ok.events.some((e) => e.type === 'combat.skill.cast')).toBe(true);
  });

  it('keeps bottom-center 8-slot hotbar enabled on touchscreen laptops & tablets (>=1000px) and phone touch on <1000px', () => {
    const origWin = globalThis.window;
    const origNav = globalThis.navigator;
    const mockEnv = (opts: {
      innerWidth: number;
      coarse: boolean;
      fine: boolean;
      anyCoarse?: boolean;
      ontouchstart?: boolean;
      maxTouchPoints?: number;
    }) => {
      const fakeWin: Record<string, unknown> = {
        innerWidth: opts.innerWidth,
        matchMedia: (q: string) => ({
          matches:
            q === '(pointer: coarse)'
              ? opts.coarse
              : q === '(pointer: fine)'
                ? opts.fine
                : q === '(any-pointer: coarse)'
                  ? Boolean(opts.anyCoarse)
                  : false,
        }),
      };
      if (opts.ontouchstart) fakeWin.ontouchstart = () => {};
      Object.defineProperty(globalThis, 'window', { value: fakeWin, configurable: true });
      Object.defineProperty(globalThis, 'navigator', {
        value: { maxTouchPoints: opts.maxTouchPoints ?? 0 },
        configurable: true,
      });
    };

    try {
      // Desktop touchscreen laptop (1366px, pointer: fine + ontouchstart) -> full bar, no virtual pads
      mockEnv({ innerWidth: 1366, coarse: false, fine: true, anyCoarse: true, ontouchstart: true, maxTouchPoints: 5 });
      expect(resolveViewportInputMode()).toEqual({ showTouchControls: false, useCompactPhoneHotbar: false });

      // Tablet / iPad landscape (1180px, hasTouch) -> shows touch controls AND keeps full 8-slot bottom-center bar
      mockEnv({ innerWidth: 1180, coarse: true, fine: false, anyCoarse: true, ontouchstart: true, maxTouchPoints: 5 });
      expect(resolveViewportInputMode()).toEqual({ showTouchControls: true, useCompactPhoneHotbar: false });

      // Phone landscape (844px, hasTouch) -> shows touch controls + compact 90x90 phone hotbar
      mockEnv({ innerWidth: 844, coarse: true, fine: false, anyCoarse: true, ontouchstart: true, maxTouchPoints: 5 });
      expect(resolveViewportInputMode()).toEqual({ showTouchControls: true, useCompactPhoneHotbar: true });
    } finally {
      Object.defineProperty(globalThis, 'window', { value: origWin, configurable: true });
      Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
    }
  });
});
