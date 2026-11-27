import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEATURE_FLAGS,
  getFeatureFlags,
  resetFeatureFlags,
  setFeatureFlags,
} from '../../src/core/featureFlags';

describe('Feature Flags Safety Gate', () => {
  it('enables all graduated Phase 0-6 modules cleanly by default (ctMriWings, relationships, collection)', () => {
    resetFeatureFlags();
    const flags = getFeatureFlags();
    expect(flags).toEqual(DEFAULT_FEATURE_FLAGS);
    expect(flags.noiseLab).toBe(true);
    expect(flags.noraShop).toBe(true);
    expect(flags.crafting).toBe(true);
    expect(flags.relationships).toBe(true);
    expect(flags.collection).toBe(true);
    expect(flags.cases2to5).toBe(true);
    expect(flags.ctMriWings).toBe(true);
  });

  it('allows isolated override toggling and clean reset for tests', () => {
    const updated = setFeatureFlags({ ctMriWings: false });
    expect(updated.ctMriWings).toBe(false);
    const reset = resetFeatureFlags();
    expect(reset.ctMriWings).toBe(true);
  });
});
