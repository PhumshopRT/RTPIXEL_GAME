import type { ComputedEquipmentSummary } from '../EquipmentSystem';
import type { ComputedSkillModifiers } from '../SkillTreeSystem';
import type { SeededRng } from './SeededRng';
import type { StatusSystem } from './StatusSystem';
import type { CombatEntityState, CombatStats, EffectSpec } from './types';

export const COMBAT_ARMOR_K = 100;
export const MAX_COMBAT_DAMAGE = 9999;
export const MAX_GEAR_POWER_GAIN_RATIO = 0.3; // Gear never exceeds +30% power delta over naked baseline
export const MAX_COMBAT_ENERGY = 100;
export const ENERGY_REGEN_COMBAT_PER_SEC = 4;
export const ENERGY_REGEN_OOC_PER_SEC = 8;
export const ENERGY_ON_BASIC_HIT = 3;

/** Computes CombatStats enforcing the <=30% equipment power cap and active status modifiers. */
export function computeCombatStats(
  level: number,
  equipment: ComputedEquipmentSummary,
  skillMods: ComputedSkillModifiers,
  playerEntity?: CombatEntityState,
  statusSystem?: StatusSystem,
): CombatStats {
  const safeLv = Math.max(1, Math.min(99, Math.floor(level)));
  const baseShield = 100 + (safeLv - 1) * 4;
  const basePotency = 20 + Math.floor(safeLv * 1.5);

  // Cap gear bonus contributions strictly at <= 30% above baseline so skill > wallet/grind
  const cappedStamina = Math.min(equipment.bonusStamina, Math.round(baseShield * MAX_GEAR_POWER_GAIN_RATIO));
  const cappedPotency = Math.min(equipment.skillPotencyBonus, Math.round(basePotency * MAX_GEAR_POWER_GAIN_RATIO));

  // Unify all CT/MRI/RT passive skills into non-physics combat readiness & ALARA survival boosts
  const passiveShieldBonus =
    skillMods.extraRetakeHearts * 12 + (skillMods.ctDrlAlert ? 10 : 0) + (skillMods.mriInterlock ? 10 : 0);
  const passivePotencyBonus =
    (skillMods.ctPitchCue ? 4 : 0) + (skillMods.rtLaserCue ? 4 : 0) + (skillMods.rtDecayClock ? 4 : 0);
  const passiveCritBonus =
    (skillMods.ctRenalCue ? 3 : 0) + (skillMods.mriFerroCue ? 3 : 0) + (skillMods.rtUptakeCue ? 3 : 0);
  const passiveCdrBonus = (skillMods.mriSarCue ? 5 : 0) + (skillMods.breathWindowBonus >= 0.05 ? 5 : 0);

  const statusMods =
    playerEntity && statusSystem
      ? statusSystem.getAggregatedMods(playerEntity)
      : { moveSpeedPct: 0, damageTakenMult: 1, damageDealtMult: 1, cooldownRateMult: 1, locked: false };

  const moveSpeedBase = 96 * Math.min(1.25, equipment.moveSpeedMult);
  const moveSpeedPx = Math.max(45, Math.min(160, Math.round(moveSpeedBase * (1 + statusMods.moveSpeedPct))));

  const rawCritPct =
    5 + passiveCritBonus + (playerEntity?.statuses.some((s) => s.statusId === 'status.player.triage_focus') ? 12 : 0);
  const rawCdrPct = passiveCdrBonus + Math.round((statusMods.cooldownRateMult - 1) * 100);

  const maxShield = Math.min(550, Math.max(100, baseShield + cappedStamina + passiveShieldBonus));
  const potency = Math.min(250, Math.max(20, basePotency + cappedPotency + passivePotencyBonus));
  const scatterDef = Math.min(220, equipment.scatterResPct * 2 + (skillMods.mriInterlock ? 8 : 0));
  const critRatePct = Math.min(65, Math.max(5, rawCritPct));
  const critMult = 1.5;

  return {
    maxShield,
    maxHp: maxShield,
    atk: potency,
    def: scatterDef,
    potency,
    scatterDef,
    critRatePct,
    critRate: critRatePct / 100,
    critMult,
    critDmg: critMult,
    maxEnergy: MAX_COMBAT_ENERGY,
    energyRegenCombat: ENERGY_REGEN_COMBAT_PER_SEC,
    energyRegenOoc: ENERGY_REGEN_OOC_PER_SEC,
    cdrPct: Math.min(40, Math.max(0, rawCdrPct)),
    moveSpeedPx,
    poiseBreakMult: Math.min(1.5, 1 + (skillMods.rtLaserCue ? 0.12 : 0) + (skillMods.collimationSnap ? 0.1 : 0)),
    flashResistPct: Math.min(60, equipment.flashResistPct),
  };
}

export interface DamageRollResult {
  damage: number;
  isCrit: boolean;
  weaknessMult: number;
}

/** Calculates K=100 ratio-mitigated skill damage clamped strictly in [1, 9999]. */
export function computeSkillDamage(params: {
  spec: EffectSpec;
  casterStats: CombatStats;
  caster: CombatEntityState;
  target: CombatEntityState;
  statusSystem: StatusSystem;
  rng: SeededRng;
  skillLevel?: number;
}): DamageRollResult {
  const { spec, casterStats, caster, target, statusSystem, rng, skillLevel = 1 } = params;
  const casterMods = statusSystem.getAggregatedMods(caster);
  const targetMods = statusSystem.getAggregatedMods(target);

  const isUlt = Boolean(spec.ultCost || spec.tags.includes('ult'));
  const rankMult = 1 + Math.max(0, skillLevel - 1) * (isUlt ? 0.2 : 0.15);
  const baseDamage =
    typeof spec.powerPct === 'number'
      ? casterStats.atk * spec.powerPct
      : spec.power + casterStats.potency * spec.potencyRatio;
  const rawDmg = baseDamage * rankMult * casterMods.damageDealtMult;
  const hasArmorCrack = target.statuses.some((s) => s.statusId === 'status.enemy.armor_cracked');
  const effectiveArmor = Math.max(0, target.armor * (hasArmorCrack ? 0.72 : 1));
  const mitigated = rawDmg * (COMBAT_ARMOR_K / (COMBAT_ARMOR_K + effectiveArmor));

  let weaknessMult = 1.0;
  if (spec.tags.some((t) => target.weaknessTags.includes(t)) || target.exposedUntilTick > 0) {
    weaknessMult = 1.35;
  } else if (spec.tags.some((t) => target.resistTags.includes(t))) {
    weaknessMult = 0.7;
  }
  if (target.counterWindowUntilTick > 0) {
    weaknessMult *= 1.35;
  }

  const roiMarked = target.statuses.some((s) => s.statusId === 'status.enemy.roi_marked');
  const critChance = Math.min(0.65, (casterStats.critRatePct + (roiMarked ? 15 : 0)) / 100);
  const isCrit = rng.nextFloat() < critChance || target.counterWindowUntilTick > 0;
  const critMult = isCrit ? casterStats.critDmg : 1.0;
  const variance = rng.nextRange(0.95, 1.05);

  const scaled = Math.round(mitigated * weaknessMult * targetMods.damageTakenMult * critMult * variance);
  return {
    damage: Math.max(1, Math.min(MAX_COMBAT_DAMAGE, scaled)),
    isCrit,
    weaknessMult,
  };
}

/** Calculates K=100 incoming enemy damage against player/fellows with 55% active barrier cap & min 3 DMG. */
export function computePlayerDamageTaken(params: {
  rawDamage: number;
  stats: CombatStats;
  target: CombatEntityState;
  statusSystem: StatusSystem;
  nowTick: number;
}): { finalDamage: number; blockedByTempShield: number; dodgedByIframe: boolean } {
  const { rawDamage, stats, target, statusSystem, nowTick } = params;
  if (nowTick <= target.iframeUntilTick) {
    return { finalDamage: 0, blockedByTempShield: 0, dodgedByIframe: true };
  }

  const mods = statusSystem.getAggregatedMods(target);
  const barrierReduction = Math.min(0.55, Math.max(0, 1 - mods.damageTakenMult));
  const afterDef = rawDamage * (COMBAT_ARMOR_K / (COMBAT_ARMOR_K + stats.scatterDef));
  const mitigated = Math.max(3, Math.round(afterDef * (1 - barrierReduction)));

  const blockedByTempShield = Math.min(target.tempShield, mitigated);
  target.tempShield -= blockedByTempShield;
  const hpLoss = mitigated - blockedByTempShield;
  return { finalDamage: hpLoss, blockedByTempShield, dodgedByIframe: false };
}
