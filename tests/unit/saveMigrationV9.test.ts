import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SAVE_KEY, SAVE_SCHEMA, loadProfile, migrateProfile, type StorageLike } from '../../src/core/SaveManager';

function makeMemoryStorage(initial: Record<string, string> = {}): StorageLike & { store: Record<string, string> } {
  const store: Record<string, string> = { ...initial };
  return {
    store,
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => {
      store[k] = v;
    },
    removeItem: (k) => {
      delete store[k];
    },
  };
}

describe('Save Schema v9 Migration Matrix (v5 / v6 / v7 / v8 -> v9)', () => {
  it('migrates save-v5 (schema5.json), save-v6.json, save-v7.json, and save-v8.json cleanly to SAVE_SCHEMA=10', () => {
    expect(SAVE_SCHEMA).toBe(10);

    const fixtures = [
      { file: 'tests/fixtures/schema5.json', expectedSchema: 5 },
      { file: 'tests/fixtures/save-v6.json', expectedSchema: 6 },
      { file: 'tests/fixtures/save-v7.json', expectedSchema: 7 },
      { file: 'tests/fixtures/save-v8.json', expectedSchema: 8 },
    ];

    for (const fx of fixtures) {
      const rawText = readFileSync(resolve(fx.file), 'utf8');
      const parsed = JSON.parse(rawText) as { schema: number };
      expect(parsed.schema).toBe(fx.expectedSchema);

      const storage = makeMemoryStorage({ [SAVE_KEY]: rawText });
      const res = loadProfile(storage);
      expect(res.status).toBe('migrated');
      expect(res.profile.schema).toBe(SAVE_SCHEMA);
      expect(Array.isArray(res.profile.dungeonBestiarySeen)).toBe(true);
      expect(res.profile.legacyState).toBeDefined();
    }
  });

  it('preserves v8 clearedDungeons, dutyTokens, PDPA, dual spec, and relationships intact in v10', () => {
    const v8Raw = JSON.parse(readFileSync(resolve('tests/fixtures/save-v8.json'), 'utf8'));
    const migrated = migrateProfile(v8Raw);
    expect(migrated).not.toBeNull();
    expect(migrated!.schema).toBe(SAVE_SCHEMA);
    expect(migrated!.dutyTokens).toBe(7);
    expect(migrated!.secondarySpecId).toBe('ct');
    expect(migrated!.clearedDungeons['dungeon.scatter_crypt']).toEqual({
      clears: 3,
      bestScore: 92,
      pityCounter: 3,
    });
    expect(migrated!.pdpa).toEqual({
      consented: true,
      ageGroup: 'adult',
      quickChatOnly: false,
      consentTimestamp: 1732752000000,
    });
    expect(migrated!.legacyState.relationships['mentor-maya']).toBe(70);
    expect(migrated!.legacyState.defeatedMonsters).toContain('boss.lord_scatter');
  });
});
