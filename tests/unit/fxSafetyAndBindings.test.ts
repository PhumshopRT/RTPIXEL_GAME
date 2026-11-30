import { describe, expect, it } from 'vitest';
import effectsData from '../../src/data/effects.json';
import { fxBindingRegistry } from '../../src/systems/combat/FxBindings';
import { FlashGovernor, globalFlashGovernor, resolveSafeFlashParams, shouldDedupeFx } from '../../src/systems/FxSafety';
import { validateFxSafety } from '../../tools/validate-fx-safety';

describe('PixelFX Safety, Atlases & Registry', () => {
  it('passes validateFxSafety (51-palette strict, 0 semi-alpha, <=2048x1024, all fx.* mapped)', () => {
    const errors = validateFxSafety();
    expect(errors).toEqual([]);
  });

  it('resolves all effects.json fx.cast & fx.impact keys and groups cleanly', () => {
    for (const eff of effectsData as Array<{ id: string; fx?: { cast?: string; impact?: string } }>) {
      if (eff.fx?.cast) {
        expect(fxBindingRegistry.get(eff.fx.cast), `missing cast binding for ${eff.id}`).toBeDefined();
      }
      if (eff.fx?.impact) {
        expect(fxBindingRegistry.get(eff.fx.impact), `missing impact binding for ${eff.id}`).toBeDefined();
      }
    }

    expect(fxBindingRegistry.get('fx.combat.player.collimator_ray')?.shapeHint).toBe('seg_beam');
    expect(fxBindingRegistry.get('fx.skill.rt.mlc_strike')?.shapeHint).toBe('seg_beam');
    expect(fxBindingRegistry.getAtlasKeysForGroup('dungeon:common')).toContain('fx-combat-common');
    expect(fxBindingRegistry.getAtlasKeysForGroup('dungeon:scatter_crypt')).toContain('fx-crypt-pack');
  });

  it('enforces WCAG 2.3.1 <=3 flashes per 1000ms window globally and clamps reducedMotion', () => {
    const gov = new FlashGovernor(3, 1000);
    expect(gov.tryAcquireFlash(1000)).toBe(true);
    expect(gov.tryAcquireFlash(1200)).toBe(true);
    expect(gov.tryAcquireFlash(1500)).toBe(true);
    expect(gov.tryAcquireFlash(1800)).toBe(false);
    expect(gov.tryAcquireFlash(2005)).toBe(true);
    expect(gov.getRecentFlashCount(2005)).toBe(3);

    globalFlashGovernor.reset();
    expect(globalFlashGovernor.tryAcquireFlash(10_000)).toBe(true);
    expect(globalFlashGovernor.tryAcquireFlash(10_100)).toBe(true);
    expect(globalFlashGovernor.tryAcquireFlash(10_200)).toBe(true);
    expect(globalFlashGovernor.tryAcquireFlash(10_300)).toBe(false);
    globalFlashGovernor.reset();

    const safeReduced = resolveSafeFlashParams(0.8, 500, true);
    expect(safeReduced.alpha).toBeLessThanOrEqual(0.18);
    expect(safeReduced.durationMs).toBeLessThanOrEqual(220);

    const safeNormal = resolveSafeFlashParams(0.25, 180, false);
    expect(safeNormal).toEqual({ alpha: 0.25, durationMs: 180 });
  });

  it('deduplicates rapid bursts inside dedupeMs and allows after expiry', () => {
    const map = new Map<string, number>();
    expect(shouldDedupeFx(map, 'fx.combat.player.hit_normal', 75, 1000)).toBe(false);
    expect(shouldDedupeFx(map, 'fx.combat.player.hit_normal', 75, 1040)).toBe(true);
    expect(shouldDedupeFx(map, 'fx.combat.player.hit_normal', 75, 1075)).toBe(false);
  });
});
