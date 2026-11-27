import type { Locale } from './i18n';

export const SAVE_KEY = 'radtech-pixel-profile';
export const BACKUP_KEY = 'radtech-pixel-profile.bak';
export const SAVE_SCHEMA = 6;

export type QuestLifecycle = 'locked' | 'available' | 'active' | 'ready_to_turn_in' | 'completed';

export interface PlayerSettings {
  bgmVolume: number;
  sfxVolume: number;
  locale: Locale;
  textSpeed: 'normal' | 'fast' | 'instant';
  fontScale: 'normal' | 'large';
  showHints: boolean;
}

export interface ProfileV6 {
  schema: 6;
  xp: number;
  coins: number;
  worldStamina: number;
  maxWorldStamina: number;
  chapter: number;
  missions: number;
  completedCases: string[];
  bestScores: Record<string, number>;
  skillPoints: number;
  unlockedSkills: string[];
  questStates: Record<string, QuestLifecycle>;
  questProgress: Record<string, number>;
  inventory: Record<string, number>;
  equipped: string[];
  achievements: string[];
  completedLessons: string[];
  lessonScores: Record<string, number>;
  hiddenFinds: string[];
  visitedZones: string[];
  currentZone: string;
  worldPositions: Record<string, { x: number; y: number }>;
  settings: PlayerSettings;
  legacyState: {
    relationships: Record<string, number>;
    defeatedMonsters: string[];
    dailyClaimDate: string;
    dailyStartMissions: number;
  };
}

export const DEFAULT_WORLD_SPAWN = { x: 336, y: 204 };

export const DEFAULT_SETTINGS: Readonly<PlayerSettings> = {
  bgmVolume: 0.35,
  sfxVolume: 0.7,
  locale: 'th',
  textSpeed: 'normal',
  fontScale: 'normal',
  showHints: true,
};

/** Returns a fresh, validated default schema-6 profile. */
export function createDefaultProfile(): ProfileV6 {
  return {
    schema: SAVE_SCHEMA,
    xp: 0,
    coins: 500,
    worldStamina: 100,
    maxWorldStamina: 100,
    chapter: 1,
    missions: 0,
    completedCases: [],
    bestScores: {},
    skillPoints: 0,
    unlockedSkills: [],
    questStates: {
      'q1-first-day': 'available',
      'q2-chest-pa': 'locked',
      'q3-debrief-skills': 'locked',
      's1-garden-marker': 'available',
      's2-safety-board': 'available',
    },
    questProgress: {},
    inventory: { 'student-id': 1 },
    equipped: [],
    achievements: [],
    completedLessons: [],
    lessonScores: {},
    hiddenFinds: [],
    visitedZones: ['hospital'],
    currentZone: 'hospital',
    worldPositions: { hospital: { ...DEFAULT_WORLD_SPAWN } },
    settings: { ...DEFAULT_SETTINGS },
    legacyState: {
      relationships: {},
      defeatedMonsters: [],
      dailyClaimDate: '',
      dailyStartMissions: 0,
    },
  };
}

/** Brief 6.6 linear progression step curve: xpToNext = 100 + 50 * (Lv - 1). */
export function expToNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 100 + 50 * (safeLevel - 1);
}

/** Computes current level, remainder XP in current level, and threshold to next level. */
export function levelInfoForXp(totalXp: number): {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  ratio: number;
} {
  let remaining = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (remaining >= expToNextLevel(level)) {
    remaining -= expToNextLevel(level);
    level++;
  }
  const nextLevelXp = expToNextLevel(level);
  return {
    level,
    currentXp: remaining,
    nextLevelXp,
    ratio: nextLevelXp > 0 ? remaining / nextLevelXp : 0,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNonNegative(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function sanitizeStringArray(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  if (!value.every((entry) => typeof entry === 'string')) return null;
  return [...new Set(value)];
}

function mapLegacyQuestStepToStates(step: number, completedQuests: string[]): Record<string, QuestLifecycle> {
  const base = createDefaultProfile().questStates;
  if (step >= 5 || completedQuests.includes('first-exposure')) {
    base['q1-first-day'] = 'completed';
    base['q2-chest-pa'] = 'completed';
    base['q3-debrief-skills'] = 'completed';
  } else if (step >= 4) {
    base['q1-first-day'] = 'completed';
    base['q2-chest-pa'] = 'completed';
    base['q3-debrief-skills'] = 'ready_to_turn_in';
  } else if (step >= 2) {
    base['q1-first-day'] = 'completed';
    base['q2-chest-pa'] = 'active';
  } else if (step === 1) {
    base['q1-first-day'] = 'active';
  }
  if (completedQuests.includes('hidden-cache-clue')) {
    base['s1-garden-marker'] = 'completed';
  }
  if (completedQuests.includes('library-notes')) {
    base['s2-safety-board'] = 'completed';
  }
  return base;
}

/**
 * Validates and migrates raw parsed JSON (schema 5 or schema 6) into a strict ProfileV6.
 * Returns null if structurally invalid/corrupt so loadProfile can back it up and reset safely.
 */
export function migrateProfile(raw: unknown): ProfileV6 | null {
  if (!isRecord(raw)) return null;
  const schema = raw.schema;
  if (schema !== 5 && schema !== 6) return null;

  if (typeof raw.xp !== 'number' || !Number.isFinite(raw.xp) || raw.xp < 0) return null;
  if (typeof raw.coins !== 'number' || !Number.isFinite(raw.coins) || raw.coins < 0) return null;

  const base = createDefaultProfile();

  if (schema === 5) {
    const completed = sanitizeStringArray(raw.completed);
    const equipped = sanitizeStringArray(raw.equipped);
    const oldSkills = sanitizeStringArray(raw.unlockedSkills);
    const completedQuests = sanitizeStringArray(raw.completedQuests);
    const hiddenFinds = sanitizeStringArray(raw.hiddenFinds);
    const visitedZones = sanitizeStringArray(raw.visitedZones);
    if (!completed || !equipped || !oldSkills || !completedQuests || !hiddenFinds || !visitedZones) {
      return null;
    }

    const bestScores: Record<string, number> = {};
    if (isRecord(raw.bestScores)) {
      for (const [k, v] of Object.entries(raw.bestScores)) {
        if (typeof v === 'number' && Number.isFinite(v)) bestScores[k] = v;
      }
    }

    const inventory: Record<string, number> = { ...base.inventory };
    if (isRecord(raw.inventory)) {
      for (const [k, v] of Object.entries(raw.inventory)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          inventory[k] = Math.floor(v);
        }
      }
    }

    const refundedSkillPoints = finiteNonNegative(raw.skillPoints, 0) + oldSkills.length;
    const questStep = finiteNonNegative(raw.questStep, 0);

    // Always restore safely onto hospital zone coordinates (old noise-lab zone gated in P6)
    const migratedZone = 'hospital';
    const rawWorld = isRecord(raw.worldPositions) && isRecord(raw.worldPositions.academy)
      ? raw.worldPositions.academy
      : null;
    const migratedPos =
      rawWorld && typeof rawWorld.x === 'number' && typeof rawWorld.y === 'number'
        ? { x: rawWorld.x, y: rawWorld.y }
        : { ...DEFAULT_WORLD_SPAWN };

    return {
      ...base,
      xp: Math.floor(raw.xp),
      coins: Math.floor(raw.coins),
      worldStamina: Math.min(100, finiteNonNegative(raw.hp, 100)),
      maxWorldStamina: finiteNonNegative(raw.maxHp, 100) || 100,
      chapter: Math.max(1, finiteNonNegative(raw.chapter, 1)),
      missions: finiteNonNegative(raw.missions, 0),
      completedCases: completed,
      bestScores,
      skillPoints: refundedSkillPoints,
      unlockedSkills: [],
      questStates: mapLegacyQuestStepToStates(questStep, completedQuests),
      inventory,
      equipped,
      achievements: completed.includes('chest-pa') ? ['first-exposure'] : [],
      hiddenFinds,
      visitedZones: [...new Set(visitedZones.map((z) => (z === 'academy' ? 'hospital' : z)))],
      currentZone: migratedZone,
      worldPositions: { hospital: migratedPos },
      legacyState: {
        relationships: isRecord(raw.relationships)
          ? Object.fromEntries(
              Object.entries(raw.relationships).filter((entry): entry is [string, number] => typeof entry[1] === 'number'),
            )
          : {},
        defeatedMonsters: sanitizeStringArray(raw.defeatedMonsters) ?? [],
        dailyClaimDate: typeof raw.dailyClaimDate === 'string' ? raw.dailyClaimDate : '',
        dailyStartMissions: finiteNonNegative(raw.dailyStartMissions, 0),
      },
    };
  }

  // Schema 6 validation
  const completedCases = sanitizeStringArray(raw.completedCases);
  const unlockedSkills = sanitizeStringArray(raw.unlockedSkills);
  const equipped = sanitizeStringArray(raw.equipped);
  const achievements = sanitizeStringArray(raw.achievements);
  const completedLessons = sanitizeStringArray(raw.completedLessons);
  const hiddenFinds = sanitizeStringArray(raw.hiddenFinds);
  const visitedZones = sanitizeStringArray(raw.visitedZones);
  if (
    !completedCases ||
    !unlockedSkills ||
    !equipped ||
    !achievements ||
    !completedLessons ||
    !hiddenFinds ||
    !visitedZones
  ) {
    return null;
  }

  const questStates: Record<string, QuestLifecycle> = { ...base.questStates };
  if (isRecord(raw.questStates)) {
    for (const [k, v] of Object.entries(raw.questStates)) {
      if (v === 'locked' || v === 'available' || v === 'active' || v === 'ready_to_turn_in' || v === 'completed') {
        questStates[k] = v;
      }
    }
  }

  const settings = isRecord(raw.settings) ? raw.settings : {};
  const worldPositions: Record<string, { x: number; y: number }> = { hospital: { ...DEFAULT_WORLD_SPAWN } };
  if (isRecord(raw.worldPositions)) {
    for (const [zone, pos] of Object.entries(raw.worldPositions)) {
      if (isRecord(pos) && typeof pos.x === 'number' && typeof pos.y === 'number' && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
        worldPositions[zone] = { x: pos.x, y: pos.y };
      }
    }
  }

  return {
    ...base,
    xp: Math.floor(raw.xp),
    coins: Math.floor(raw.coins),
    worldStamina: Math.min(100, finiteNonNegative(raw.worldStamina, 100)),
    maxWorldStamina: finiteNonNegative(raw.maxWorldStamina, 100) || 100,
    chapter: Math.max(1, finiteNonNegative(raw.chapter, 1)),
    missions: finiteNonNegative(raw.missions, 0),
    completedCases,
    bestScores: isRecord(raw.bestScores)
      ? Object.fromEntries(
          Object.entries(raw.bestScores).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1])),
        )
      : {},
    skillPoints: finiteNonNegative(raw.skillPoints, 0),
    unlockedSkills,
    questStates,
    questProgress: isRecord(raw.questProgress)
      ? Object.fromEntries(
          Object.entries(raw.questProgress).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1])),
        )
      : {},
    inventory: isRecord(raw.inventory)
      ? Object.fromEntries(
          Object.entries(raw.inventory).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] >= 0),
        )
      : { ...base.inventory },
    equipped,
    achievements,
    completedLessons,
    lessonScores: isRecord(raw.lessonScores)
      ? Object.fromEntries(
          Object.entries(raw.lessonScores).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1])),
        )
      : {},
    hiddenFinds,
    visitedZones: visitedZones.length > 0 ? visitedZones : ['hospital'],
    currentZone: typeof raw.currentZone === 'string' && raw.currentZone ? raw.currentZone : 'hospital',
    worldPositions,
    settings: {
      bgmVolume: typeof settings.bgmVolume === 'number' ? Math.max(0, Math.min(1, settings.bgmVolume)) : DEFAULT_SETTINGS.bgmVolume,
      sfxVolume: typeof settings.sfxVolume === 'number' ? Math.max(0, Math.min(1, settings.sfxVolume)) : DEFAULT_SETTINGS.sfxVolume,
      locale: settings.locale === 'en' ? 'en' : 'th',
      textSpeed: settings.textSpeed === 'fast' || settings.textSpeed === 'instant' ? settings.textSpeed : 'normal',
      fontScale: settings.fontScale === 'large' ? 'large' : 'normal',
      showHints: typeof settings.showHints === 'boolean' ? settings.showHints : true,
    },
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LoadResult {
  profile: ProfileV6;
  status: 'fresh' | 'loaded' | 'migrated' | 'corrupt_recovered';
}

/** Loads, validates, and migrates saved profile data, backing up corrupt saves to `.bak`. */
export function loadProfile(storage: StorageLike = window.localStorage): LoadResult {
  const rawString = storage.getItem(SAVE_KEY);
  if (!rawString) {
    return { profile: createDefaultProfile(), status: 'fresh' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawString);
  } catch {
    storage.setItem(BACKUP_KEY, rawString);
    const fresh = createDefaultProfile();
    saveProfile(fresh, storage);
    return { profile: fresh, status: 'corrupt_recovered' };
  }

  const wasLegacy = isRecord(parsed) && parsed.schema === 5;
  const migrated = migrateProfile(parsed);
  if (!migrated) {
    storage.setItem(BACKUP_KEY, rawString);
    const fresh = createDefaultProfile();
    saveProfile(fresh, storage);
    return { profile: fresh, status: 'corrupt_recovered' };
  }

  if (wasLegacy) {
    saveProfile(migrated, storage);
    return { profile: migrated, status: 'migrated' };
  }

  return { profile: migrated, status: 'loaded' };
}

/** Persists schema-6 profile atomically into localStorage. */
export function saveProfile(profile: ProfileV6, storage: StorageLike = window.localStorage): void {
  storage.setItem(SAVE_KEY, JSON.stringify(profile));
}

/** Clears active profile while optionally preserving or wiping backup depending on user action. */
export function resetProfile(storage: StorageLike = window.localStorage): ProfileV6 {
  storage.removeItem(SAVE_KEY);
  return createDefaultProfile();
}
