import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEATURE_FLAGS,
  getFeatureFlags,
  resetFeatureFlags,
  setFeatureFlags,
} from '../../src/core/featureFlags';

describe('Phase 6 Feature Flags Safety Gate', () => {
  it('keeps non-reference legacy mechanics cleanly disabled per JEV P6 evaluation', () => {
    resetFeatureFlags();
    const flags = getFeatureFlags();
    expect(flags).toEqual(DEFAULT_FEATURE_FLAGS);
    expect(flags.noiseLab).toBe(false);
    expect(flags.noraShop).toBe(false);
    expect(flags.crafting).toBe(false);
    expect(flags.relationships).toBe(false);
    expect(flags.collection).toBe(false);
    expect(flags.cases2to5).toBe(false);
  });

  it('allows isolated override toggling and clean reset for tests', () => {
    const updated = setFeatureFlags({ cases2to5: true });
    expect(updated.cases2to5).toBe(true);
    const reset = resetFeatureFlags();
    expect(reset.cases2to5).toBe(false);
  });
});
