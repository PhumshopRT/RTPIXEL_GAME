import type { WalkGrid } from '../../core/GridPathfinder';
import type { ComputedEquipmentSummary } from '../EquipmentSystem';
import type { ComputedSkillModifiers } from '../SkillTreeSystem';

export type CombatTeam = 'player' | 'enemy' | 'neutral';

export type EffectType =
  | 'damage'
  | 'projectile'
  | 'beam'
  | 'aoe'
  | 'ground'
  | 'dash'
  | 'shield'
  | 'heal'
  | 'buff'
  | 'debuff'
  | 'knockback'
  | 'status'
  | 'summon'
  | 'reveal'
  | 'cleanse'
  | 'counter';

export type EffectTargeting = 'self' | 'single' | 'ground' | 'direction' | 'cone' | 'line' | 'party';

export interface GroundZoneSpec {
  radiusPx: number;
  durationMs: number;
  tickIntervalMs: number;
  damagePerTick?: number;
  applyStatusId?: string;
  slowPct?: number;
}

export interface SummonSpec {
  kind: string;
  count: number;
  hp?: number;
  durationMs?: number;
}

export interface EffectSpec {
  id: string;
  skillIds: string[];
  type: EffectType;
  power: number;
  powerPct?: number;
  potencyRatio: number;
  poiseDamage: number;
  knockbackPx?: number;
  energyCost?: number;
  rangePx: number;
  shape: {
    kind: 'single' | 'circle' | 'cone' | 'line' | 'ring';
    radiusPx?: number;
    innerRadiusPx?: number;
    widthPx?: number;
    angleDeg?: number;
  };
  targeting: EffectTargeting;
  durationMs: number;
  cooldownMs: number;
  ultCost?: number;
  bypassGcd?: boolean;
  excludeAlliesAndOar?: boolean;
  tags: string[];
  applyStatusIds?: string[];
  cleanseTags?: string[];
  groundZone?: GroundZoneSpec;
  summonSpec?: SummonSpec;
  fx: { windup?: string; cast?: string; travel?: string; impact?: string; loop?: string; end?: string };
  sfx: string;
  timings: { windupMs: number; impactMs: number; hitStopMs: number; recoveryMs: number; cancelAfterMs: number };
}

export interface StatusDef {
  id: string;
  nameTh: string;
  nameEn: string;
  targetType: 'player' | 'enemy' | 'both';
  polarity: 'buff' | 'debuff';
  cleanseTag?: 'osmolar' | 'sar' | 'contaminate' | 'stun' | 'blind';
  durationMs: number;
  maxStacks: number;
  stackPolicy: 'refresh' | 'replace' | 'stack';
  tickIntervalMs?: number;
  tickValue?: number;
  statMods?: Partial<Record<'moveSpeedPct' | 'damageTakenMult' | 'damageDealtMult' | 'cooldownRateMult', number>>;
  locksMovement?: boolean;
  locksSkills?: boolean;
  fxLoopId: string;
}

export interface ActiveStatusInstance {
  statusId: string;
  sourceId: string;
  stacks: number;
  appliedAtTick: number;
  expiresAtTick: number;
  nextTickAtTick: number;
}

export interface CombatStats {
  maxShield: number;
  maxHp: number;
  atk: number;
  def: number;
  potency: number;
  scatterDef: number;
  critRatePct: number;
  critRate: number;
  critMult: number;
  critDmg: number;
  maxEnergy: number;
  energyRegenCombat: number;
  energyRegenOoc: number;
  cdrPct: number;
  moveSpeedPx: number;
  poiseBreakMult: number;
  flashResistPct: number;
}

export interface CombatEntityState {
  id: string;
  kind: string;
  name: string;
  team: CombatTeam;
  isBoss: boolean;
  isElite?: boolean;
  knockbackImmune?: boolean;
  isOarNode?: boolean;
  x: number;
  y: number;
  facingDeg: number;
  radiusPx: number;
  hp: number;
  maxHp: number;
  energy?: number;
  maxEnergy?: number;
  tempShield: number;
  armor: number;
  poise: number;
  maxPoise: number;
  breakGauge: number; // 0..100 for bosses/mini-bosses
  usesBreakGauge: boolean;
  stealthed: boolean;
  phased?: boolean;
  phasedUntilTick?: number;
  spawnInvulnUntilTick?: number;
  splitDone?: boolean;
  summon50Done?: boolean;
  shieldHp?: number;
  shieldMaxHp?: number;
  staggerMax?: number;
  sizeTier?: 'mob_32' | 'miniboss_48' | 'boss_64';
  lastHitTick?: number;
  kbVx?: number;
  kbVy?: number;
  exposedUntilTick: number;
  iframeUntilTick: number;
  counterWindowUntilTick: number;
  stunnedUntilTick: number;
  weaknessTags: string[];
  resistTags: string[];
  statusImmunities: string[];
  statuses: ActiveStatusInstance[];
}

export interface GroundZoneInstance {
  id: string;
  sourceId: string;
  team: CombatTeam;
  x: number;
  y: number;
  radiusPx: number;
  startsAtTick: number;
  endsAtTick: number;
  tickIntervalTicks: number;
  nextTickAtTick: number;
  damagePerTick: number;
  applyStatusId?: string;
  fxId?: string;
}

export interface TelegraphInstance {
  id: string;
  sourceId: string;
  patternId?: string;
  shape: 'circle' | 'cone' | 'line' | 'cross' | 'donut';
  x: number;
  y: number;
  angleDeg: number;
  radiusOrLengthPx: number;
  innerRadiusPx?: number;
  widthOrAngleDeg: number;
  startsAtTick: number;
  endsAtTick: number;
  damage: number;
  applyStatusId?: string;
  knockbackPx?: number;
  groundZone?: GroundZoneSpec;
}

export type ActorActionType =
  'move' | 'primary_attack' | 'dash' | 'skill_slot' | 'ult' | 'cycle_target' | 'set_target' | 'clear_target';

export interface ActorIntent {
  actorId: string;
  tick?: number;
  clientSeq: number;
  action: ActorActionType;
  moveVec?: { x: number; y: number };
  aimAngleDeg?: number;
  slotIndex?: number;
  skillId?: string;
  targetId?: string;
  direction?: 1 | -1;
}

export interface CombatEvent {
  seq: number;
  tick: number;
  type:
    | 'combat.hit'
    | 'combat.crit'
    | 'combat.heal'
    | 'combat.shield'
    | 'combat.dash'
    | 'combat.knockback'
    | 'combat.hitstop'
    | 'combat.ground.spawn'
    | 'combat.ground.tick'
    | 'combat.ground.end'
    | 'combat.summon'
    | 'combat.energy.changed'
    | 'combat.target.changed'
    | 'combat.skill.cast'
    | 'combat.skill.rejected'
    | 'combat.status.applied'
    | 'combat.status.removed'
    | 'combat.entity.defeated'
    | 'combat.boss.break'
    | 'combat.boss.stagger'
    | 'combat.boss.phase'
    | 'combat.boss.enrage'
    | 'combat.telegraph.start'
    | 'combat.telegraph.end';
  payload: Record<string, unknown>;
}

export interface CombatSessionConfig {
  seed: number;
  level: number;
  equipment: ComputedEquipmentSummary;
  skillModifiers: ComputedSkillModifiers;
  unlockedSkills: readonly string[];
  skillLevels?: Record<string, number>;
  hotbarSlots: ReadonlyArray<string | null>;
  walkGrid?: WalkGrid;
  bounds?: { minX: number; maxX: number; minY: number; maxY: number };
  entities: CombatEntityState[];
  playerId?: string;
  enableMonsterAi?: boolean;
  advanced?: boolean;
  maxAttackTokens?: number;
  mobAffixes?: Record<string, string>;
}

export interface CombatSnapshot {
  tick: number;
  timeMs: number;
  playerId: string;
  shield: number;
  maxShield: number;
  tempShield: number;
  energy: number;
  maxEnergy: number;
  inCombat: boolean;
  alaraFocus: number;
  ultGauge: number;
  dashCharges: number;
  maxDashCharges: number;
  comboStep: 1 | 2 | 3;
  gcdEndsAtTick: number;
  lockedTargetId: string | null;
  entities: ReadonlyArray<Readonly<CombatEntityState>>;
  telegraphs: ReadonlyArray<Readonly<TelegraphInstance>>;
  groundZones: ReadonlyArray<Readonly<GroundZoneInstance>>;
  stats: CombatStats;
}

export interface CombatStepResult {
  tick: number;
  events: CombatEvent[];
  snapshot: CombatSnapshot;
}

export interface IActorController {
  readonly kind: 'local' | 'ai_fellow' | 'remote';
  readonly actorId: string;
  pollIntent(tick: number, simView: CombatSnapshot): ActorIntent | null;
  dispose(): void;
}
