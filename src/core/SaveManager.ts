import effectsData from '../data/effects.json';
import type { Locale } from './i18n';

export const SAVE_KEY = 'radtech-pixel-profile';
export const BACKUP_KEY = 'radtech-pixel-profile.bak';
export const SAVE_SCHEMA = 10;
export const MAX_LEVEL = 99;
export const HOTBAR_SLOT_COUNT = 7;
export const MAX_BAG_SLOTS = 99;
export const MAX_ITEM_STACK = 999;

export function tryAddInventoryWithBagProtection(
  inventory: Record<string, number>,
  itemId: string,
  qty: number,
): { added: number; bagFull: boolean } {
  if (qty <= 0) return { added: 0, bagFull: false };
  const existing = inventory[itemId];
  if (existing !== undefined) {
    const next = Math.min(MAX_ITEM_STACK, existing + qty);
    const added = next - existing;
    inventory[itemId] = next;
    return { added, bagFull: added === 0 };
  }
  if (Object.keys(inventory).length >= MAX_BAG_SLOTS) {
    return { added: 0, bagFull: true };
  }
  const added = Math.min(MAX_ITEM_STACK, qty);
  inventory[itemId] = added;
  return { added, bagFull: false };
}

export interface CombatRecords {
  noiseLabClears?: number;
  noiseLabAdvancedClears?: number;
  noiseLabBestSec?: number;
  totalBossDefeats?: number;
}

const ULTIMATE_SKILL_IDS = new Set<string>(
  (effectsData as Array<{ skillIds?: string[]; ultCost?: number; tags?: string[] }>)
    .filter((e) => (e.ultCost ?? 0) > 0 || e.tags?.includes('ult'))
    .flatMap((e) => e.skillIds ?? []),
);

export type QuestLifecycle = 'locked' | 'available' | 'active' | 'ready_to_turn_in' | 'completed';
export type SpecId = 'none' | 'xray' | 'ct' | 'mri' | 'rt';
export type AgeGroupId = 'under10' | '10to20' | 'adult';

export interface PdpaConsentState {
  consented: boolean;
  ageGroup: AgeGroupId;
  quickChatOnly: boolean;
  consentTimestamp: number;
}

export interface DungeonProgressEntry {
  clears: number;
  bestScore: number;
  pityCounter: number;
}

export const EQUIP_SLOTS = [
  'uniform',
  'apron',
  'dosimeter',
  'markers',
  'eyewear',
  'footwear',
  'tool_main',
  'badge_aura',
  'headwear',
  'title',
] as const;

export type EquipSlotId = (typeof EQUIP_SLOTS)[number];

export interface PlayerSettings {
  bgmVolume: number;
  sfxVolume: number;
  locale: Locale;
  textSpeed: 'normal' | 'fast' | 'instant';
  fontScale: 'normal' | 'large';
  showHints: boolean;
  reducedMotion: boolean;
  screenShake: boolean;
  damageNumbers: boolean;
  overheadSkillNames: boolean;
  autoLoot: boolean;
}

export interface ProfileV10 {
  schema: 10;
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
  skillLevels?: Record<string, number>;
  tutorialCombatSkillGranted?: boolean;
  tutorialUtilityProvisioned?: boolean;
  combatRecords?: CombatRecords;
  specId: SpecId;
  secondarySpecId: SpecId;
  hotbarSlots: Array<string | null>;
  hotbarOverflowBackup?: Array<string | null>;
  hotbarMigrationNoticePending?: boolean;
  questStates: Record<string, QuestLifecycle>;
  questProgress: Record<string, number>;
  inventory: Record<string, number>;
  equipped: string[];
  equippedSlots: Record<EquipSlotId, string | null>;
  achievements: string[];
  completedLessons: string[];
  lessonScores: Record<string, number>;
  hiddenFinds: string[];
  visitedZones: string[];
  unlockedZones: string[];
  unlockedPorters: string[];
  dutyTokens: number;
  mentorshipRep: Record<string, number>;
  currentZone: string;
  worldPositions: Record<string, { x: number; y: number }>;
  pdpa: PdpaConsentState;
  onlineHandle: string;
  activeFellowIds: string[];
  clearedDungeons: Record<string, DungeonProgressEntry>;
  codexCards: string[];
  dungeonBestiarySeen: string[];
  mutedPlayers: string[];
  cloudLastSyncAt: number;
  settings: PlayerSettings;
  legacyState: {
    relationships: Record<string, number>;
    defeatedMonsters: string[];
    dailyClaimDate: string;
    dailyStartMissions: number;
  };
}

export type ProfileV9 = ProfileV10;
export type ProfileV8 = ProfileV10;

/** Backward-compatible type aliases for existing system signatures. */
export type ProfileV7 = ProfileV10;
export type ProfileV6 = ProfileV10;

export const DEFAULT_PDPA_STATE: Readonly<PdpaConsentState> = {
  consented: false,
  ageGroup: '10to20',
  quickChatOnly: true,
  consentTimestamp: 0,
};

export const DEFAULT_WORLD_SPAWN = { x: 336, y: 204 };

export const DEFAULT_SETTINGS: Readonly<PlayerSettings> = {
  bgmVolume: 0.35,
  sfxVolume: 0.7,
  locale: 'th',
  textSpeed: 'normal',
  fontScale: 'normal',
  showHints: true,
  reducedMotion: false,
  screenShake: true,
  damageNumbers: true,
  overheadSkillNames: true,
  autoLoot: true,
};

export function createDefaultEquippedSlots(): Record<EquipSlotId, string | null> {
  return {
    uniform: 'uniform-intern-scrubs',
    apron: null,
    dosimeter: null,
    markers: null,
    eyewear: null,
    footwear: null,
    tool_main: null,
    badge_aura: null,
    headwear: null,
    title: 'title-junior-intern',
  };
}

/** Returns a fresh, validated default schema-9 profile. */
export function createDefaultProfile(): ProfileV9 {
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
    skillLevels: {},
    tutorialCombatSkillGranted: false,
    tutorialUtilityProvisioned: false,
    specId: 'none',
    secondarySpecId: 'none',
    hotbarSlots: [null, null, null, null, null, null, null],
    hotbarOverflowBackup: [],
    hotbarMigrationNoticePending: false,
    questStates: {
      'q1-first-day': 'available',
      'q2-chest-pa': 'locked',
      'q3-debrief-skills': 'locked',
      's1-garden-marker': 'available',
      's2-safety-board': 'available',
    },
    questProgress: {},
    inventory: {
      'student-id': 1,
      'uniform-intern-scrubs': 1,
      'title-junior-intern': 1,
    },
    equipped: ['uniform-intern-scrubs', 'title-junior-intern'],
    equippedSlots: createDefaultEquippedSlots(),
    achievements: [],
    completedLessons: [],
    lessonScores: {},
    hiddenFinds: [],
    visitedZones: ['hospital'],
    unlockedZones: ['hospital'],
    unlockedPorters: [],
    dutyTokens: 0,
    mentorshipRep: {},
    currentZone: 'hospital',
    worldPositions: { hospital: { ...DEFAULT_WORLD_SPAWN } },
    pdpa: { ...DEFAULT_PDPA_STATE },
    onlineHandle: 'Trainee-SIM',
    activeFellowIds: ['fellow.sompong', 'fellow.mali', 'fellow.dr_keng'],
    clearedDungeons: {},
    codexCards: [],
    dungeonBestiarySeen: [],
    mutedPlayers: [],
    cloudLastSyncAt: 0,
    settings: { ...DEFAULT_SETTINGS },
    legacyState: {
      relationships: {},
      defeatedMonsters: [],
      dailyClaimDate: '',
      dailyStartMissions: 0,
    },
  };
}

/**
 * Piecewise Lv.1-99 EXP threshold matching Chapter 1 baseline at Lv.1-3 (100, 150, 200)
 * and smooth clinical year-tier quadratic progression through Lv.99.
 */
export function expToNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  if (safeLevel >= MAX_LEVEL) return 0;
  if (safeLevel <= 3) return 100 + 50 * (safeLevel - 1);
  if (safeLevel <= 19) return 100 + 40 * (safeLevel - 1) + 5 * (safeLevel - 1) * (safeLevel - 1);
  if (safeLevel <= 49) return 2450 + 180 * (safeLevel - 20) + 12 * (safeLevel - 20) * (safeLevel - 20);
  if (safeLevel <= 79) return 18000 + 550 * (safeLevel - 50) + 28 * (safeLevel - 50) * (safeLevel - 50);
  return 58500 + 1600 * (safeLevel - 80) + 85 * (safeLevel - 80) * (safeLevel - 80);
}

/** Computes current level (1..99), remainder XP in current level, and threshold to next level. */
export function levelInfoForXp(totalXp: number): {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  ratio: number;
} {
  let remaining = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (level < MAX_LEVEL) {
    const req = expToNextLevel(level);
    if (req <= 0 || remaining < req) break;
    remaining -= req;
    level++;
  }
  const nextLevelXp = expToNextLevel(level);
  return {
    level,
    currentXp: remaining,
    nextLevelXp,
    ratio: nextLevelXp > 0 ? remaining / nextLevelXp : 1,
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

function sanitizeNumberRecord(value: unknown, min = -Infinity): Record<string, number> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] >= min,
    ),
  );
}

function sanitizeSpecId(value: unknown): SpecId {
  return value === 'xray' || value === 'ct' || value === 'mri' || value === 'rt' ? value : 'none';
}

function sanitizeClearedDungeons(
  rawValue: unknown,
  questProgress: Record<string, number>,
  bestScores: Record<string, number>,
): Record<string, DungeonProgressEntry> {
  const out: Record<string, DungeonProgressEntry> = {};
  if (isRecord(rawValue)) {
    for (const [dungeonId, entry] of Object.entries(rawValue)) {
      if (!isRecord(entry)) continue;
      out[dungeonId] = {
        clears: Math.floor(finiteNonNegative(entry.clears, 0)),
        bestScore: Math.floor(finiteNonNegative(entry.bestScore, 0)),
        pityCounter: Math.floor(finiteNonNegative(entry.pityCounter, 0)),
      };
    }
  }
  // Recover historical clears/pity tracked in questProgress['dg:<id>:clears|pity'] if clearedDungeons was wiped.
  for (const [key, value] of Object.entries(questProgress)) {
    const match = key.match(/^dg:(.+):clears$/);
    if (!match) continue;
    const dungeonId = match[1];
    const qpClears = Math.floor(finiteNonNegative(value, 0));
    const qpPity = Math.floor(finiteNonNegative(questProgress[`dg:${dungeonId}:pity`], 0));
    const existing = out[dungeonId];
    if (existing) {
      existing.clears = Math.max(existing.clears, qpClears);
      existing.bestScore = Math.max(existing.bestScore, Math.floor(finiteNonNegative(bestScores[dungeonId], 0)));
    } else if (qpClears > 0 || qpPity > 0) {
      out[dungeonId] = {
        clears: qpClears,
        bestScore: Math.floor(finiteNonNegative(bestScores[dungeonId], 0)),
        pityCounter: qpPity,
      };
    }
  }
  return out;
}

function migrateHotbarSlots(
  value: unknown,
  existingOverflow?: unknown,
  existingNoticePending?: unknown,
): {
  slots: Array<string | null>;
  overflowBackup: Array<string | null>;
  noticePending: boolean;
} {
  const empty7: Array<string | null> = [null, null, null, null, null, null, null];
  const prevOverflow = Array.isArray(existingOverflow)
    ? existingOverflow.map((v) => (typeof v === 'string' && v ? v : null))
    : [];

  if (!Array.isArray(value)) {
    return { slots: empty7, overflowBackup: prevOverflow, noticePending: Boolean(existingNoticePending) };
  }

  // Already on 7-slot [1-5][Ult][Utility] layout
  if (value.length >= HOTBAR_SLOT_COUNT) {
    const out: Array<string | null> = [];
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      out.push(typeof value[i] === 'string' && value[i] ? (value[i] as string) : null);
    }
    return { slots: out, overflowBackup: prevOverflow, noticePending: Boolean(existingNoticePending) };
  }

  // Legacy <= 6-slot migration -> [1-5 (0..4), Ult (5), Utility (6)] without losing assignments
  const legacyClean = value.slice(0, 6).map((v) => (typeof v === 'string' && v ? v : null));
  const assigned = legacyClean.filter((v): v is string => Boolean(v));
  const ults = assigned.filter((id) => ULTIMATE_SKILL_IDS.has(id));
  const normals = assigned.filter((id) => !ULTIMATE_SKILL_IDS.has(id));

  const out: Array<string | null> = [...empty7];
  for (let i = 0; i < Math.min(5, normals.length); i++) {
    out[i] = normals[i];
  }
  out[5] = ults[0] ?? null;
  out[6] = null;

  const overflowed = [...normals.slice(5), ...ults.slice(1)];
  const hasAnyMoved = overflowed.length > 0 || (ults.length > 0 && legacyClean[5] !== ults[0]) || assigned.length > 0;
  const backup = overflowed.length > 0 ? legacyClean : prevOverflow;
  const noticePending =
    typeof existingNoticePending === 'boolean'
      ? existingNoticePending
      : overflowed.length > 0 || (hasAnyMoved && legacyClean[5] !== null && legacyClean[5] !== out[5]);

  return { slots: out, overflowBackup: backup, noticePending };
}

function mapLegacyEquipItemToSlot(itemId: string): EquipSlotId | null {
  switch (itemId) {
    case 'pixel-coat':
    case 'uniform-intern-scrubs':
    case 'uniform-white-coat':
      return 'uniform';
    case 'lead-apron':
      return 'apron';
    case 'dosimeter-badge':
      return 'dosimeter';
    case 'lead-markers-rl':
      return 'markers';
    case 'eyewear-leaded-goggles':
      return 'eyewear';
    case 'footwear-clogs':
      return 'footwear';
    case 'positioning-sponge':
    case 'tool-collimator-pointer':
      return 'tool_main';
    case 'emblem-golden-ray':
      return 'badge_aura';
    case 'headwear-surgical-cap':
      return 'headwear';
    case 'title-junior-intern':
    case 'title-xray-specialist':
      return 'title';
    default:
      return null;
  }
}

function sanitizeEquippedSlots(rawSlots: unknown, legacyEquipped: string[]): Record<EquipSlotId, string | null> {
  const slots = createDefaultEquippedSlots();
  if (isRecord(rawSlots)) {
    for (const slot of EQUIP_SLOTS) {
      if (rawSlots[slot] === null) {
        slots[slot] = null;
      } else if (typeof rawSlots[slot] === 'string' && rawSlots[slot]) {
        slots[slot] = rawSlots[slot] as string;
      }
    }
    return slots;
  }
  // Upgrade from v5/v6 legacy array cleanly
  for (const itemId of legacyEquipped) {
    const slot = mapLegacyEquipItemToSlot(itemId);
    if (slot) slots[slot] = itemId;
  }
  return slots;
}

function sanitizeLegacyState(raw: unknown, fallback: ProfileV7['legacyState']): ProfileV7['legacyState'] {
  if (!isRecord(raw))
    return {
      ...fallback,
      relationships: { ...fallback.relationships },
      defeatedMonsters: [...fallback.defeatedMonsters],
    };
  return {
    relationships: sanitizeNumberRecord(raw.relationships),
    defeatedMonsters: sanitizeStringArray(raw.defeatedMonsters) ?? [],
    dailyClaimDate: typeof raw.dailyClaimDate === 'string' ? raw.dailyClaimDate : '',
    dailyStartMissions: finiteNonNegative(raw.dailyStartMissions, 0),
  };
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
 * Validates and migrates raw parsed JSON (schema 5, 6, 7, 8, or 9) into a strict ProfileV9.
 * Returns null if structurally invalid/corrupt so loadProfile can back it up and reset safely.
 */
export function migrateProfile(raw: unknown): ProfileV10 | null {
  if (!isRecord(raw)) return null;
  const schema = raw.schema;
  if (schema !== 5 && schema !== 6 && schema !== 7 && schema !== 8 && schema !== 9 && schema !== 10) return null;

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

    const bestScores = sanitizeNumberRecord(raw.bestScores);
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
    const migratedZone = 'hospital';
    const rawWorld =
      isRecord(raw.worldPositions) && isRecord(raw.worldPositions.academy) ? raw.worldPositions.academy : null;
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
      equippedSlots: sanitizeEquippedSlots(undefined, equipped),
      achievements: completed.includes('chest-pa') ? ['first-exposure'] : [],
      hiddenFinds,
      visitedZones: [...new Set(visitedZones.map((z) => (z === 'academy' ? 'hospital' : z)))],
      unlockedZones: ['hospital'],
      currentZone: migratedZone,
      worldPositions: { hospital: migratedPos },
      legacyState: sanitizeLegacyState(raw, base.legacyState),
    };
  }

  // Schema 6 -> 7 and Schema 7 validation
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
      if (
        isRecord(pos) &&
        typeof pos.x === 'number' &&
        typeof pos.y === 'number' &&
        Number.isFinite(pos.x) &&
        Number.isFinite(pos.y)
      ) {
        worldPositions[zone] = { x: pos.x, y: pos.y };
      }
    }
  }

  const inv = isRecord(raw.inventory) ? sanitizeNumberRecord(raw.inventory, 0) : { ...base.inventory };
  if ((inv['uniform-intern-scrubs'] ?? 0) === 0) inv['uniform-intern-scrubs'] = 1;
  if ((inv['title-junior-intern'] ?? 0) === 0) inv['title-junior-intern'] = 1;

  const equippedSlots = sanitizeEquippedSlots(raw.equippedSlots, equipped);
  const unlockedZones = sanitizeStringArray(raw.unlockedZones) ?? ['hospital'];
  const unlockedPorters = sanitizeStringArray(raw.unlockedPorters) ?? [];

  const bestScores = sanitizeNumberRecord(raw.bestScores);
  const questProgress = sanitizeNumberRecord(raw.questProgress);
  const migratedHotbar = migrateHotbarSlots(
    raw.hotbarSlots,
    raw.hotbarOverflowBackup,
    raw.hotbarMigrationNoticePending,
  );

  const migratedResult: ProfileV10 = {
    ...base,
    xp: Math.floor(raw.xp),
    coins: Math.floor(raw.coins),
    worldStamina: Math.min(200, finiteNonNegative(raw.worldStamina, 100)),
    maxWorldStamina: finiteNonNegative(raw.maxWorldStamina, 100) || 100,
    chapter: Math.max(1, finiteNonNegative(raw.chapter, 1)),
    missions: finiteNonNegative(raw.missions, 0),
    completedCases,
    bestScores,
    skillPoints: finiteNonNegative(raw.skillPoints, 0),
    unlockedSkills,
    skillLevels: sanitizeNumberRecord(raw.skillLevels, 1),
    tutorialCombatSkillGranted: Boolean(raw.tutorialCombatSkillGranted),
    tutorialUtilityProvisioned: Boolean(raw.tutorialUtilityProvisioned),
    specId: sanitizeSpecId(raw.specId),
    secondarySpecId: sanitizeSpecId(raw.secondarySpecId),
    hotbarSlots: migratedHotbar.slots,
    hotbarOverflowBackup: migratedHotbar.overflowBackup,
    hotbarMigrationNoticePending: migratedHotbar.noticePending,
    questStates,
    questProgress,
    inventory: inv,
    equipped,
    equippedSlots,
    achievements,
    completedLessons,
    lessonScores: sanitizeNumberRecord(raw.lessonScores),
    hiddenFinds,
    visitedZones: visitedZones.length > 0 ? visitedZones : ['hospital'],
    unlockedZones: unlockedZones.length > 0 ? unlockedZones : ['hospital'],
    unlockedPorters,
    dutyTokens: Math.floor(finiteNonNegative(raw.dutyTokens, 0)),
    mentorshipRep: sanitizeNumberRecord(raw.mentorshipRep, 0),
    currentZone: typeof raw.currentZone === 'string' && raw.currentZone ? raw.currentZone : 'hospital',
    worldPositions,
    pdpa: isRecord(raw.pdpa)
      ? {
          consented: Boolean(raw.pdpa.consented),
          ageGroup: raw.pdpa.ageGroup === 'under10' || raw.pdpa.ageGroup === 'adult' ? raw.pdpa.ageGroup : '10to20',
          quickChatOnly:
            raw.pdpa.ageGroup === 'under10'
              ? true
              : typeof raw.pdpa.quickChatOnly === 'boolean'
                ? raw.pdpa.quickChatOnly
                : true,
          consentTimestamp: finiteNonNegative(raw.pdpa.consentTimestamp, 0),
        }
      : { ...DEFAULT_PDPA_STATE },
    onlineHandle:
      typeof raw.onlineHandle === 'string' && raw.onlineHandle.trim().length >= 2
        ? raw.onlineHandle.trim().slice(0, 18)
        : 'Trainee-SIM',
    activeFellowIds: sanitizeStringArray(raw.activeFellowIds)?.length
      ? sanitizeStringArray(raw.activeFellowIds)!
      : ['fellow.sompong', 'fellow.mali', 'fellow.dr_keng'],
    clearedDungeons: sanitizeClearedDungeons(raw.clearedDungeons, questProgress, bestScores),
    codexCards: sanitizeStringArray(raw.codexCards) ?? [],
    dungeonBestiarySeen: sanitizeStringArray(raw.dungeonBestiarySeen) ?? [],
    mutedPlayers: sanitizeStringArray(raw.mutedPlayers) ?? [],
    cloudLastSyncAt: finiteNonNegative(raw.cloudLastSyncAt, 0),
    settings: {
      bgmVolume:
        typeof settings.bgmVolume === 'number'
          ? Math.max(0, Math.min(1, settings.bgmVolume))
          : DEFAULT_SETTINGS.bgmVolume,
      sfxVolume:
        typeof settings.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, settings.sfxVolume))
          : DEFAULT_SETTINGS.sfxVolume,
      locale: settings.locale === 'en' ? 'en' : 'th',
      textSpeed: settings.textSpeed === 'fast' || settings.textSpeed === 'instant' ? settings.textSpeed : 'normal',
      fontScale: settings.fontScale === 'large' ? 'large' : 'normal',
      showHints: typeof settings.showHints === 'boolean' ? settings.showHints : true,
      reducedMotion: typeof settings.reducedMotion === 'boolean' ? settings.reducedMotion : false,
      screenShake: typeof settings.screenShake === 'boolean' ? settings.screenShake : true,
      damageNumbers: typeof settings.damageNumbers === 'boolean' ? settings.damageNumbers : true,
      overheadSkillNames: typeof settings.overheadSkillNames === 'boolean' ? settings.overheadSkillNames : true,
      autoLoot: typeof settings.autoLoot === 'boolean' ? settings.autoLoot : true,
    },
    legacyState: sanitizeLegacyState(raw.legacyState, base.legacyState),
    combatRecords: isRecord(raw.combatRecords)
      ? {
          noiseLabClears: finiteNonNegative(raw.combatRecords.noiseLabClears, 0),
          noiseLabAdvancedClears: finiteNonNegative(raw.combatRecords.noiseLabAdvancedClears, 0),
          noiseLabBestSec:
            typeof raw.combatRecords.noiseLabBestSec === 'number' &&
            Number.isFinite(raw.combatRecords.noiseLabBestSec) &&
            raw.combatRecords.noiseLabBestSec > 0
              ? raw.combatRecords.noiseLabBestSec
              : undefined,
          totalBossDefeats: finiteNonNegative(raw.combatRecords.totalBossDefeats, 0),
        }
      : {},
  };

  // Preserve unknown additive/custom keys from newer or modded snapshots without data loss
  const preserved: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!(k in migratedResult) && k !== 'schema' && k !== 'completed') {
      preserved[k] = v;
    }
  }
  return { ...preserved, ...migratedResult } as ProfileV10;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LoadResult {
  profile: ProfileV10;
  status: 'fresh' | 'loaded' | 'migrated' | 'corrupt_recovered';
}

/** Loads, validates, and migrates saved profile data (v5..v9 -> v10), backing up pre-migration & corrupt saves to `.bak`. */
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

  const wasLegacy =
    isRecord(parsed) && typeof parsed.schema === 'number' && parsed.schema >= 5 && parsed.schema < SAVE_SCHEMA;
  const migrated = migrateProfile(parsed);
  if (!migrated) {
    storage.setItem(BACKUP_KEY, rawString);
    const fresh = createDefaultProfile();
    saveProfile(fresh, storage);
    return { profile: fresh, status: 'corrupt_recovered' };
  }

  if (wasLegacy) {
    storage.setItem(BACKUP_KEY, rawString);
    saveProfile(migrated, storage);
    return { profile: migrated, status: 'migrated' };
  }

  return { profile: migrated, status: 'loaded' };
}

function isValidProfileJson(raw: string | null): boolean {
  if (!raw) return false;
  try {
    return migrateProfile(JSON.parse(raw)) !== null;
  } catch {
    return false;
  }
}

/** Persists validated profile into localStorage after copying the last valid snapshot to `.bak`. */
export function saveProfile(profile: ProfileV8, storage: StorageLike = window.localStorage): void {
  const prevRaw = storage.getItem(SAVE_KEY);
  const existingBak = storage.getItem(BACKUP_KEY);
  // Never overwrite a quarantined corrupt save payload inside BACKUP_KEY during recovery auto-saves.
  const bakHoldsQuarantinedCorrupt = existingBak !== null && !isValidProfileJson(existingBak);
  if (!bakHoldsQuarantinedCorrupt && isValidProfileJson(prevRaw) && prevRaw) {
    storage.setItem(BACKUP_KEY, prevRaw);
  }
  storage.setItem(SAVE_KEY, JSON.stringify(profile));
}

/** Clears active profile and creates a clean schema-7 starter profile. */
export function resetProfile(storage: StorageLike = window.localStorage): ProfileV7 {
  storage.removeItem(SAVE_KEY);
  return createDefaultProfile();
}
