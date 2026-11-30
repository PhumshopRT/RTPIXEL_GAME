import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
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

const MATERIAL_BY_MONSTER: Record<string, string> = {
  'enemy.mottle_slime': 'mat-phantom-wax',
  'enemy.artifact_mimic': 'mat-phantom-wax',
  'enemy.scatter_bat': 'mat-tungsten-foil',
  'enemy.lead_baffle_golem': 'mat-lead-plate',
  'enemy.collimator_drone': 'mat-quartz-lens',
  'enemy.ferro_imp': 'mat-quartz-lens',
  'boss.fog_wraith': 'mat-quartz-lens',
  'boss.lord_scatter': 'mat-lead-plate',
  'boss.dr_dose_creep': 'mat-lead-plate',
  'boss.tesla_poltergeist': 'mat-tungsten-foil',
  'boss.phantom_linac': 'mat-tungsten-foil',
  'boss.halflife_chimera': 'mat-tungsten-foil',
};

/**
 * Pure TS Dungeon Loot, Material Banking & Bestiary Service:
 * - Banks deterministic crafting materials immediately on enemy defeat (kept even on wipe)
 * - Tracks encountered monsters for "ในความจริง" Bestiary debriefs
 * - Wraps DungeonSystem clear evaluation with rarity, ALARA Sentinel set bonus, & party summary
 */
export class LootSystem {
  recordMonsterDefeat(kind: string): string | null {
    const matId = MATERIAL_BY_MONSTER[kind] ?? 'mat-lead-plate';
    gameStore.mutateProfile('case_complete', (draft) => {
      draft.inventory[matId] = (draft.inventory[matId] ?? 0) + 1;
      if (!draft.dungeonBestiarySeen.includes(kind)) {
        draft.dungeonBestiarySeen.push(kind);
      }
    });
    return matId;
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
