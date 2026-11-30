import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import { tryAddInventoryWithBagProtection } from '../core/SaveManager';
import monstersData from '../data/monsters.json';
import { dungeonSystem, type DungeonRunMetrics, type DungeonScoreReport } from './DungeonSystem';
import { equipmentSystem, type ItemRarity } from './EquipmentSystem';

export interface MonsterBestiaryNote {
  kind: string;
  name: string;
  concept: string;
}

export interface PartyContributionStats {
  sompongAssists: number;
  maliHeals: number;
  kengHintsAndStrikes: number;
}

export interface EnrichedDungeonDebrief extends DungeonScoreReport {
  dungeonId: string;
  dungeonName: string;
  rareItemRarity?: ItemRarity;
  bankedMaterials: Record<string, number>;
  bestiaryNotes: MonsterBestiaryNote[];
  partySummary: string;
  setBonusLabel?: string;
}

interface MonsterMeta {
  id: string;
  nameTh: string;
  nameEn: string;
  realConceptTh: string;
  realConceptEn: string;
}

const MONSTER_MAP = new Map<string, MonsterMeta>((monstersData.monsters as MonsterMeta[]).map((m) => [m.id, m]));

export interface DropTableEntry {
  itemId: string;
  qty: number;
  rate: number;
}

const MATERIAL_BY_MONSTER: Record<string, string> = {
  'enemy.mottle_slime': 'mat-phantom-wax',
  'enemy.artifact_mimic': 'mat-phantom-wax',
  'enemy.scatter_bat': 'mat-tungsten-foil',
  'enemy.lead_baffle_golem': 'mat-lead-plate',
  'enemy.collimator_drone': 'mat-quartz-lens',
  'enemy.ferro_imp': 'mat-quartz-lens',
  'enemy.noise_slime': 'mat-noise-crystal',
  'enemy.mini_noise_slime': 'mat-noise-crystal',
  'enemy.motion_phantom': 'mat-phantom-shard',
  'enemy.elite_noise_slime': 'mat-phantom-shard',
  'enemy.noise_pylon': 'mat-noise-crystal',
  'boss.fog_wraith': 'mat-quartz-lens',
  'boss.lord_scatter': 'mat-lead-plate',
  'boss.dr_dose_creep': 'mat-lead-plate',
  'boss.tesla_poltergeist': 'mat-tungsten-foil',
  'boss.phantom_linac': 'mat-tungsten-foil',
  'boss.halflife_chimera': 'mat-tungsten-foil',
  'boss.noise_king': 'mat-noise-king-core',
};

const DROP_RATE_TABLE: Record<string, DropTableEntry> = {
  'enemy.noise_slime': { itemId: 'mat-noise-crystal', qty: 1, rate: 1 },
  'enemy.mini_noise_slime': { itemId: 'mat-noise-crystal', qty: 1, rate: 0.5 },
  'enemy.motion_phantom': { itemId: 'mat-phantom-shard', qty: 1, rate: 1 },
  'enemy.elite_noise_slime': { itemId: 'mat-phantom-shard', qty: 2, rate: 1 },
  'enemy.noise_pylon': { itemId: 'mat-noise-crystal', qty: 1, rate: 1 },
  'boss.noise_king': { itemId: 'mat-noise-king-core', qty: 1, rate: 1 },
};

const CONSUMABLE_BY_MONSTER: Record<string, string> = {
  'enemy.mottle_slime': 'item-hospital-corn-soup',
  'enemy.scatter_bat': 'item-honey-lime-electrolyte',
  'enemy.elite_noise_slime': 'item-hospital-corn-soup',
  'boss.fog_wraith': 'item-honey-lime-electrolyte',
  'boss.lord_scatter': 'item-hospital-corn-soup',
  'boss.noise_king': 'item-honey-lime-electrolyte',
};

/**
 * Pure TS Dungeon Loot, Material Banking & Bestiary Service:
 * - Banks deterministic crafting materials immediately on enemy defeat (kept even on wipe)
 * - Tracks encountered monsters for "ในความจริง" Bestiary debriefs
 * - Wraps DungeonSystem clear evaluation with rarity, ALARA Sentinel set bonus, & party summary
 */
export class LootSystem {
  getDropTableEntry(kind: string): DropTableEntry {
    const explicit = DROP_RATE_TABLE[kind];
    if (explicit) return explicit;
    return { itemId: MATERIAL_BY_MONSTER[kind] ?? 'mat-lead-plate', qty: 1, rate: 1 };
  }

  recordMonsterDefeat(kind: string, difficulty: 'normal' | 'advanced' = 'normal'): string | null {
    return this.recordMonsterDefeatDetailed(kind, difficulty).itemId;
  }

  recordMonsterDefeatDetailed(
    kind: string,
    difficulty: 'normal' | 'advanced' = 'normal',
  ): { itemId: string | null; qty: number; bagFull: boolean } {
    const entry = this.getDropTableEntry(kind);
    const qty = difficulty === 'advanced' ? Math.max(1, Math.round(entry.qty * 1.5)) : entry.qty;
    const consumableId = CONSUMABLE_BY_MONSTER[kind];
    let added = 0;
    let bagFull = false;
    gameStore.mutateProfile('case_complete', (draft) => {
      const matRes = tryAddInventoryWithBagProtection(draft.inventory, entry.itemId, qty);
      added = matRes.added;
      bagFull = matRes.bagFull;
      if (consumableId) {
        tryAddInventoryWithBagProtection(draft.inventory, consumableId, 1);
      }
      if (!draft.dungeonBestiarySeen.includes(kind)) {
        draft.dungeonBestiarySeen.push(kind);
      }
    });
    return { itemId: added > 0 ? entry.itemId : null, qty: added, bagFull };
  }

  getBestiaryNotes(kinds: readonly string[]): MonsterBestiaryNote[] {
    const isEn = getLocale() === 'en';
    const seen = new Set<string>();
    const notes: MonsterBestiaryNote[] = [];
    for (const k of kinds) {
      if (seen.has(k)) continue;
      seen.add(k);
      const meta = MONSTER_MAP.get(k);
      if (!meta) continue;
      notes.push({
        kind: k,
        name: isEn ? meta.nameEn : meta.nameTh,
        concept: isEn ? meta.realConceptEn : meta.realConceptTh,
      });
    }
    return notes;
  }

  buildPartySummary(contrib: PartyContributionStats, shutterSolvedCount = 0): string {
    const isEn = getLocale() === 'en';
    const shutterTag =
      shutterSolvedCount >= 2
        ? isEn
          ? ' · Shutter A/B Collimated (-25% Scatter)'
          : ' · บีบ Shutter A/B ครบ (-25% Scatter)'
        : '';
    return isEn
      ? `Sompong Guard (${contrib.sompongAssists}) · Mali Heals (${contrib.maliHeals}) · Dr. Keng Intel (${contrib.kengHintsAndStrikes})${shutterTag}`
      : `สมพงษ์รับหน้า (${contrib.sompongAssists}) · มะลิฮีล (${contrib.maliHeals}) · ดร.เก่งชี้จุด (${contrib.kengHintsAndStrikes})${shutterTag}`;
  }

  completeDungeonRun(
    dungeonId: string,
    metrics: DungeonRunMetrics,
    encounteredKinds: readonly string[],
    bankedMaterials: Record<string, number>,
    partyContrib: PartyContributionStats,
    shutterSolvedCount = 0,
  ): EnrichedDungeonDebrief {
    const report = dungeonSystem.recordDungeonClear(dungeonId, metrics);
    const dg = dungeonSystem.getDungeon(dungeonId);
    const isEn = getLocale() === 'en';
    const dungeonName = dg ? (isEn ? dg.nameEn : dg.nameTh) : dungeonId;
    const eq = equipmentSystem.getSummary();
    const rareItemRarity = report.rareItemDropped ? equipmentSystem.getItemRarity(report.rareItemDropped) : undefined;
    const setBonusLabel =
      eq.alaraSetTier !== 'none' ? `ALARA Sentinel (${eq.alaraSetTier}: ${eq.alaraSetCount}/4)` : undefined;

    return {
      ...report,
      dungeonId,
      dungeonName,
      rareItemRarity,
      bankedMaterials: { ...bankedMaterials },
      bestiaryNotes: this.getBestiaryNotes(encounteredKinds),
      partySummary: this.buildPartySummary(partyContrib, shutterSolvedCount),
      setBonusLabel,
    };
  }
}

export const lootSystem = new LootSystem();
