import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BACKUP_KEY,
  SAVE_KEY,
  SAVE_SCHEMA,
  expToNextLevel,
  levelInfoForXp,
  loadProfile,
  migrateProfile,
  saveProfile,
  type StorageLike,
} from '../../src/core/SaveManager';

function makeMemoryStorage(initial: Record<string, string> = {}): StorageLike & { store: Record<string, string> } {
  const store: Record<string, string> = { ...initial };
  return {
    store,
    getItem: (key) => (key in store ? store[key] : null),
    setItem: (key, val) => {
      store[key] = val;
    },
    removeItem: (key) => {
      delete store[key];
    },
  };
}

describe('SaveManager', () => {
  it('computes Brief 6.6 EXP progression curve cleanly', () => {
    expect(expToNextLevel(1)).toBe(100);
    expect(expToNextLevel(2)).toBe(150);
    expect(expToNextLevel(3)).toBe(200);
    expect(levelInfoForXp(0)).toEqual({ level: 1, currentXp: 0, nextLevelXp: 100, ratio: 0 });
    expect(levelInfoForXp(140)).toEqual({ level: 2, currentXp: 40, nextLevelXp: 150, ratio: 40 / 150 });
  });

  it('migrates schema 5 fixture to schema 6, refunds unlocked skill points, and sets safe zone', () => {
    const rawJson = readFileSync(resolve('tests/fixtures/schema5.json'), 'utf8');
    const storage = makeMemoryStorage({ [SAVE_KEY]: rawJson });
    const loaded = loadProfile(storage);

    expect(loaded.status).toBe('migrated');
    expect(loaded.profile.schema).toBe(SAVE_SCHEMA);
    expect(loaded.profile.xp).toBe(140);
    expect(loaded.profile.coins).toBe(680);
    expect(loaded.profile.completedCases).toEqual(['chest-pa']);
    expect(loaded.profile.bestScores['chest-pa']).toBe(88);
    expect(loaded.profile.equipped).toEqual(['pixel-coat']);
    // 1 existing SP + 2 refunded unlocked schema-5 skills = 3 SP
    expect(loaded.profile.skillPoints).toBe(3);
    expect(loaded.profile.unlockedSkills).toEqual([]);
    expect(loaded.profile.questStates['q1-first-day']).toBe('completed');
    expect(loaded.profile.questStates['q2-chest-pa']).toBe('completed');
    expect(loaded.profile.questStates['q3-debrief-skills']).toBe('completed');
    // Safely routes out of legacy noise-lab zone on core overhaul build
    expect(loaded.profile.currentZone).toBe('hospital');
    expect(loaded.profile.worldPositions.hospital).toEqual({ x: 288, y: 192 });
  });

  it('backs up corrupt JSON to radtech-pixel-profile.bak and resets safely', () => {
    const corrupt = '{invalid-json: [broken';
    const storage = makeMemoryStorage({ [SAVE_KEY]: corrupt });
    const loaded = loadProfile(storage);

    expect(loaded.status).toBe('corrupt_recovered');
    expect(storage.store[BACKUP_KEY]).toBe(corrupt);
    expect(loaded.profile.schema).toBe(SAVE_SCHEMA);
    expect(loaded.profile.xp).toBe(0);
    expect(loaded.profile.coins).toBe(500);
  });

  it('backs up structurally broken payload and preserves schema 6 roundtrip', () => {
    const badSchema = JSON.stringify({ schema: 6, xp: -50, coins: 'bad' });
    const storage = makeMemoryStorage({ [SAVE_KEY]: badSchema });
    const recovered = loadProfile(storage);
    expect(recovered.status).toBe('corrupt_recovered');
    expect(storage.store[BACKUP_KEY]).toBe(badSchema);

    recovered.profile.xp = 210;
    saveProfile(recovered.profile, storage);
    const reloaded = loadProfile(storage);
    expect(reloaded.status).toBe('loaded');
    expect(reloaded.profile.xp).toBe(210);
    expect(migrateProfile(null)).toBeNull();
  });

  it('preserves schema-6 legacyState (relationships, defeatedMonsters, dailyClaimDate) across reload', () => {
    const profileWithLegacy = loadProfile(makeMemoryStorage()).profile;
    profileWithLegacy.xp = 150;
    profileWithLegacy.legacyState = {
      relationships: { 'mentor-maya': 35, 'nurse-reception': 20 },
      defeatedMonsters: ['scatter-wraith'],
      dailyClaimDate: '2026-11-27',
      dailyStartMissions: 2,
    };

    const storage = makeMemoryStorage();
    saveProfile(profileWithLegacy, storage);
    const reloaded = loadProfile(storage);

    expect(reloaded.status).toBe('loaded');
    expect(reloaded.profile.legacyState).toEqual({
      relationships: { 'mentor-maya': 35, 'nurse-reception': 20 },
      defeatedMonsters: ['scatter-wraith'],
      dailyClaimDate: '2026-11-27',
      dailyStartMissions: 2,
    });
  });

  it('preserves clearedDungeons (clears, bestScore, pityCounter) across save/load roundtrip', () => {
    const profile = loadProfile(makeMemoryStorage()).profile;
    profile.clearedDungeons = {
      'dungeon.scatter_crypt': { clears: 2, bestScore: 91, pityCounter: 2 },
      'dungeon.helix_vortex': { clears: 1, bestScore: 76, pityCounter: 0 },
    };
    profile.questProgress['dg:dungeon.scatter_crypt:clears'] = 2;
    profile.questProgress['dg:dungeon.scatter_crypt:pity'] = 2;

    const storage = makeMemoryStorage();
    saveProfile(profile, storage);
    const reloaded = loadProfile(storage);

    expect(reloaded.status).toBe('loaded');
    expect(reloaded.profile.clearedDungeons).toEqual({
      'dungeon.scatter_crypt': { clears: 2, bestScore: 91, pityCounter: 2 },
      'dungeon.helix_vortex': { clears: 1, bestScore: 76, pityCounter: 0 },
    });
  });

  it('recovers clearedDungeons from questProgress["dg:<id>:clears|pity"] and bestScores when clearedDungeons was wiped', () => {
    const wipedPayload = {
      ...loadProfile(makeMemoryStorage()).profile,
      clearedDungeons: {},
      bestScores: { 'dungeon.scatter_crypt': 88 },
      questProgress: {
        'dg:dungeon.scatter_crypt:clears': 3,
        'dg:dungeon.scatter_crypt:pity': 1,
      },
    };
    const storage = makeMemoryStorage({ [SAVE_KEY]: JSON.stringify(wipedPayload) });
    const loaded = loadProfile(storage);

    expect(loaded.profile.clearedDungeons['dungeon.scatter_crypt']).toEqual({
      clears: 3,
      bestScore: 88,
      pityCounter: 1,
    });
  });

  it('backs up previous valid profile to BACKUP_KEY atomically before overwriting SAVE_KEY', () => {
    const first = loadProfile(makeMemoryStorage()).profile;
    first.xp = 120;
    const second = { ...first, xp: 450 };

    const storage = makeMemoryStorage();
    saveProfile(first, storage);
    saveProfile(second, storage);

    const backupParsed = JSON.parse(storage.store[BACKUP_KEY]) as { xp: number };
    const currentParsed = JSON.parse(storage.store[SAVE_KEY]) as { xp: number };
    expect(backupParsed.xp).toBe(120);
    expect(currentParsed.xp).toBe(450);
  });

  it('preserves quarantined corrupt payload in BACKUP_KEY across subsequent auto-saves', () => {
    const storage = makeMemoryStorage({ [SAVE_KEY]: '{BROKEN_SAVE_JSON' });
    const recovered = loadProfile(storage);
    expect(recovered.status).toBe('corrupt_recovered');
    expect(storage.store[BACKUP_KEY]).toBe('{BROKEN_SAVE_JSON');

    // Simulate a follow-up scene spawn auto-save
    const nextSave = { ...recovered.profile, currentZone: 'hospital' };
    saveProfile(nextSave, storage);
    expect(storage.store[BACKUP_KEY]).toBe('{BROKEN_SAVE_JSON');
  });
});
