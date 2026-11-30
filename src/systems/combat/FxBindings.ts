import fxBindingsData from '../../data/fxBindings.json';

export interface FxBindingSpec {
  fxId: string;
  atlasKey: string;
  framePrefix: string;
  fps: number;
  layer: 'world_floor' | 'world_actor_over' | 'hud_below_modal';
  dedupeMs: number;
  preloadGroup: string;
  shapeHint?: 'seg_beam' | 'sheet';
}

const BINDINGS = fxBindingsData as FxBindingSpec[];
const BINDING_MAP = new Map<string, FxBindingSpec>(BINDINGS.map((b) => [b.fxId, b]));

/** Data-driven PixelFX registry resolving canonical fx.* IDs -> Batch 1 atlas keys, frame prefixes, & dedupe budgets. */
export class FxBindingRegistry {
  get(fxId: string): FxBindingSpec | undefined {
    return BINDING_MAP.get(fxId);
  }

  getAll(): readonly FxBindingSpec[] {
    return BINDINGS;
  }

  getAtlasKeysForGroup(preloadGroup: string): string[] {
    const keys = new Set<string>();
    for (const b of BINDINGS) {
      if (b.preloadGroup === preloadGroup) keys.add(b.atlasKey);
    }
    return [...keys];
  }
}

export const fxBindingRegistry = new FxBindingRegistry();
