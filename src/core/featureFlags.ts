/** Feature gates separating Phase 2 general cases from Phase 3/6 clinical wings and economy hubs. */
export interface FeatureFlags {
  noiseLab: boolean;
  noraShop: boolean;
  crafting: boolean;
  relationships: boolean;
  collection: boolean;
  cases2to5: boolean;
  ctMriWings: boolean;
  combatV2Core: boolean;
}

export const DEFAULT_FEATURE_FLAGS: Readonly<FeatureFlags> = {
  noiseLab: true,
  noraShop: true,
  crafting: true,
  relationships: true,
  collection: true,
  cases2to5: true,
  ctMriWings: true,
  combatV2Core: false,
};

let currentFlags: FeatureFlags = { ...DEFAULT_FEATURE_FLAGS };

/** Returns a shallow snapshot of active feature flags. */
export function getFeatureFlags(): Readonly<FeatureFlags> {
  return currentFlags;
}

/** Updates active feature flags (used by Phase 6 rollout and isolated unit tests). */
export function setFeatureFlags(overrides: Partial<FeatureFlags>): Readonly<FeatureFlags> {
  currentFlags = { ...currentFlags, ...overrides };
  return currentFlags;
}

/** Restores the strict Phase 1-5 default feature flag configuration. */
export function resetFeatureFlags(): Readonly<FeatureFlags> {
  currentFlags = { ...DEFAULT_FEATURE_FLAGS };
  return currentFlags;
}
