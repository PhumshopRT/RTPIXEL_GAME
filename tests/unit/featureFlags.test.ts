import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEATURE_FLAGS,
  getFeatureFlags,
  resetFeatureFlags,
  setFeatureFlags,
} from '../../src/core/featureFlags';

describe('Feature Flags Safety Gate', () => {
  it('enables Phase 2 cases2to5 cleanly while isolating P3/P6 wings & economy behind flags', () => {
    resetFeatureFlags();
    const flags = getFeatureFlags();
    expect(flags).toEqual(DEFAULT_FEATURE_FLAGS);
    expect(flags.noiseLab).toBe(false);
    expect(flags.noraShop).toBe(false);
    expect(flags.crafting).toBe(false);
    expect(flags.relationships).toBe(false);
    expect(flags.collection).toBe(false);
    expect(flags.cases2to5).toBe(true);
    expect(flags.ctMriWings).toBe(false);
  });

  it('allows isolated override toggling and clean reset for tests', () => {
    const updated = setFeatureFlags({ ctMriWings: true });
    expect(updated.ctMriWings).toBe(true);
    const reset = resetFeatureFlags();
    expect(reset.ctMriWings).toBe(false);
  });
});
