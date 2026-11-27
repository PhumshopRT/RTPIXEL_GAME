import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEATURE_FLAGS,
  getFeatureFlags,
  resetFeatureFlags,
  setFeatureFlags,
} from '../../src/core/featureFlags';

describe('Feature Flags Safety Gate', () => {
  it('enables Phase 2 cases2to5 & Phase 3 hub economy while gating P4-P6 wings behind flags', () => {
    resetFeatureFlags();
    const flags = getFeatureFlags();
    expect(flags).toEqual(DEFAULT_FEATURE_FLAGS);
    expect(flags.noiseLab).toBe(true);
    expect(flags.noraShop).toBe(true);
    expect(flags.crafting).toBe(true);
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
