import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BACKUP_KEY,
  SAVE_KEY,
  SAVE_SCHEMA,
  loadProfile,
  migrateProfile,
  type StorageLike,
} from '../../src/core/SaveManager';

function makeMemoryStorage(initial: Record<string, string> = {}): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };
}

describe('M6 Save Schema v9 -> v10 Migration, .bak Backup & Unknown Field Preservation', () => {
  it('migrates v5, v6, v7, v8 and real v9 fixture cleanly to SAVE_SCHEMA=10 with .bak backup', () => {
    expect(SAVE_SCHEMA).toBe(10);
    const v5Raw = readFileSync(resolve('tests/fixtures/schema5.json'), 'utf8');
    const v6Raw = readFileSync(resolve('tests/fixtures/save-v6.json'), 'utf8');
    const v7Raw = readFileSync(resolve('tests/fixtures/save-v7.json'), 'utf8');
    const v8Raw = readFileSync(resolve('tests/fixtures/save-v8.json'), 'utf8');
    const v9Raw = readFileSync(resolve('tests/fixtures/save-v9.json'), 'utf8');

    for (const [label, rawStr] of [
      ['v5', v5Raw],
      ['v6', v6Raw],
      ['v7', v7Raw],
      ['v8', v8Raw],
      ['v9', v9Raw],
    ] as const) {
      const storage = makeMemoryStorage({ [SAVE_KEY]: rawStr });
      const res = loadProfile(storage);
      expect(res.status, `${label} status`).toBe('migrated');
      expect(res.profile.schema, `${label} schema`).toBe(10);
      expect(storage.getItem(BACKUP_KEY), `${label} .bak created before migration`).toBe(rawStr);
    }

    const v9Res = loadProfile(makeMemoryStorage({ [SAVE_KEY]: v9Raw }));
    expect(v9Res.profile.skillLevels).toEqual({ 'skill.combat.photon_burst': 3, 'skill.combat.pulse_scan': 2 });
    expect(v9Res.profile.hotbarSlots).toHaveLength(7);
    expect(v9Res.profile.hotbarSlots[6]).toBe('item-hospital-corn-soup');
    expect(v9Res.profile.inventory['mat-noise-crystal']).toBe(6);
    expect(v9Res.profile.settings.autoLoot).toBe(true);
    expect(v9Res.profile.clearedDungeons['dungeon.scatter_crypt'].clears).toBe(4);
    expect((v9Res.profile as unknown as { customV9Extra?: unknown }).customV9Extra).toEqual({
      preservedTag: 'ok',
      count: 42,
    });
  });

  it('preserves unknown fields through direct migrateProfile() calls', () => {
    const v9Obj = JSON.parse(readFileSync(resolve('tests/fixtures/save-v9.json'), 'utf8')) as Record<string, unknown>;
    const migrated = migrateProfile(v9Obj) as unknown as Record<string, unknown>;
    expect(migrated.schema).toBe(10);
    expect(migrated.customV9Extra).toEqual({ preservedTag: 'ok', count: 42 });
  });
});
