import { findGridPath, type WalkGrid } from '../../core/GridPathfinder';
import aiProfilesData from '../../data/aiProfiles.json';
import monstersData from '../../data/monsters.json';
import type { AttackTokenPool } from './AttackTokenPool';
import type { BossScript } from './BossScript';
import { FIXED_TICK_MS } from './StatusSystem';
import type { ThreatTable } from './ThreatTable';
import type { CombatEntityState, GroundZoneSpec, TelegraphInstance } from './types';

export type HfsmState =
  | 'idle'
  | 'patrol'
  | 'aggro_alert'
  | 'approach'
  | 'reposition'
  | 'windup'
  | 'attack'
  | 'recover'
  | 'staggered'
  | 'enraged'
  | 'dead'
  | 'leash_reset';

export interface MonsterPatternDef {
  id: string;
  nameTh: string;
  cooldownMs: number;
  attackTokenCost: 1 | 2;
  damage: number;
  applyStatusId?: string;
  knockbackPx?: number;
  lungeDistancePx?: number;
  phaseAfterMs?: number;
  customRecoverMs?: number;
  groundZone?: GroundZoneSpec;
  telegraph: {
    id: string;
    shape: 'circle' | 'cone' | 'line' | 'cross' | 'donut';
    radiusOrLengthPx: number;
    innerRadiusPx?: number;
    widthOrAngleDeg: number;
    windupMs: number;
    lingerMs: number;
  };
}

export interface BossPhaseSpec {
  phaseIndex: 1 | 2 | 3;
  enterAtHpPct: number;
  speedMult: number;
  cooldownMult: number;
  unlockedPatternIds: string[];
  clinicalBurstId?: string;
  counterWindowMs?: number;
}

export interface MonsterSpec {
  id: string;
  nameTh: string;
  nameEn: string;
  archetype: string;
  sizeTier: 'mob_32' | 'miniboss_48' | 'boss_64';
  visualScale?: number;
  isElite?: boolean;
  knockbackImmune?: boolean;
  spriteKey: string;
  framePrefix: string;
  pivot: { x: number; y: number };
  maxHp: number;
  armor: number;
  maxPoise: number;
  usesBreakGauge: boolean;
  moveSpeedPx: number;
  attackRangePx: number;
  attackCooldownMs: number;
  attackDamage: number;
  aggroRadiusPx: number;
  leashRadiusPx: number;
  attackTokenCost: 1 | 2;
  startsStealthed?: boolean;
  weaknessTags: string[];
  resistTags: string[];
  statusImmunities: string[];
  aiProfileId: string;
  patterns: MonsterPatternDef[];
  phases?: BossPhaseSpec[];
  enrageAfterSec?: number;
  counterDamageMult?: number;
  realConceptTh: string;
  realConceptEn: string;
  srcIds: string[];
}

export interface AffixSpec {
  id: string;
  nameTh: string;
  nameEn: string;
  hpMult: number;
  armorAdd: number;
  speedMult: number;
  damageMult: number;
}

interface AiProfileEntry {
  id: string;
  archetype: string;
  preferredRangePx: { min: number; max: number };
  moveSpeedPx: number;
  aggroRadiusPx: number;
  strafeWeight: number;
  retreatOnLowHpPct?: number;
  patternRotation: 'weighted' | 'sequential' | 'phase_driven';
}

export interface MobAiRuntime {
  entityId: string;
  kind: string;
  affixId?: string;
  state: HfsmState;
  spawnPos: { x: number; y: number };
  patrolOffset: number;
  targetId: string | null;
  stateEnteredAtTick: number;
  nextPatternReadyAtTick: number;
  patternCursor: number;
  activePattern: MonsterPatternDef | null;
  windupEndsAtTick: number;
  recoverEndsAtTick: number;
  cachedPath: Array<{ x: number; y: number }>;
  lastPathCalcAtTick: number;
  lastProgressCheckPos: { x: number; y: number };
  stuckSinceTick: number;
}

const BESTIARY = monstersData as { affixes: AffixSpec[]; monsters: MonsterSpec[] };
const MONSTER_MAP = new Map<string, MonsterSpec>(BESTIARY.monsters.map((m) => [m.id, m]));
const AFFIX_MAP = new Map<string, AffixSpec>(BESTIARY.affixes.map((a) => [a.id, a]));
const AI_PROFILE_MAP = new Map<string, AiProfileEntry>((aiProfilesData as AiProfileEntry[]).map((p) => [p.id, p]));

const STUCK_LIMIT_TICKS = Math.round(2000 / FIXED_TICK_MS); // 2,000ms stuck guard
const LOD_FULL_RADIUS_PX = 360;

export function getMonsterSpec(kind: string): MonsterSpec | undefined {
  return MONSTER_MAP.get(kind);
}

export function getAllMonsterSpecs(): readonly MonsterSpec[] {
  return BESTIARY.monsters;
}

export function getAffixSpec(affixId: string): AffixSpec | undefined {
  return AFFIX_MAP.get(affixId);
}

/** 10-State HFSM Monster AI + Orthogonal Grid A* + 2000ms Stuck Guard + Attack Token consumer + LOD. */
export class MonsterAI {
  private readonly runtimes = new Map<string, MobAiRuntime>();

  registerMob(entity: CombatEntityState, affixId?: string): void {
    const existing = this.runtimes.get(entity.id);
    if (existing) return;
    this.runtimes.set(entity.id, {
      entityId: entity.id,
      kind: entity.kind,
      affixId,
      state: 'idle',
      spawnPos: { x: entity.x, y: entity.y },
      patrolOffset: 1,
      targetId: null,
      stateEnteredAtTick: 0,
      nextPatternReadyAtTick: 12,
      patternCursor: 0,
      activePattern: null,
      windupEndsAtTick: 0,
      recoverEndsAtTick: 0,
      cachedPath: [],
      lastPathCalcAtTick: -999,
      lastProgressCheckPos: { x: entity.x, y: entity.y },
      stuckSinceTick: 0,
    });
  }

  getRuntime(entityId: string): MobAiRuntime | undefined {
    return this.runtimes.get(entityId);
  }

  getAllRuntimes(): readonly MobAiRuntime[] {
    return [...this.runtimes.values()];
  }

  clear(): void {
    this.runtimes.clear();
  }

  markDead(entityId: string): void {
    const rt = this.runtimes.get(entityId);
    if (rt) {
      rt.state = 'dead';
      rt.activePattern = null;
    }
  }

  cancelWindup(entityId: string): void {
    const rt = this.runtimes.get(entityId);
    if (rt && rt.state === 'windup') {
      rt.state = 'staggered';
      rt.activePattern = null;
    }
  }

  tickMob(params: {
    mob: CombatEntityState;
    entities: readonly CombatEntityState[];
    player: CombatEntityState;
    nowTick: number;
    tokenPool: AttackTokenPool;
    threatTable: ThreatTable;
    bossScript?: BossScript;
    walkGrid?: WalkGrid;
    spawnTelegraph: (tel: Omit<TelegraphInstance, 'startsAtTick'>) => void;
    moveAlongGrid: (entity: CombatEntityState, ux: number, uy: number, dist: number) => void;
  }): void {
    const {
      mob,
      entities,
      player,
      nowTick,
      tokenPool,
      threatTable,
      bossScript,
      walkGrid,
      spawnTelegraph,
      moveAlongGrid,
    } = params;

    if (mob.hp <= 0) {
      const deadRt = this.runtimes.get(mob.id);
      if (deadRt) {
        deadRt.state = 'dead';
        deadRt.activePattern = null;
      }
      tokenPool.releaseToken(mob.id);
      return;
    }

    let rt = this.runtimes.get(mob.id);
    if (!rt) {
      this.registerMob(mob);
      rt = this.runtimes.get(mob.id)!;
    }

    const spec = getMonsterSpec(mob.kind);
    if (!spec) return;
    const profile = AI_PROFILE_MAP.get(spec.aiProfileId);
    const affix = rt.affixId ? getAffixSpec(rt.affixId) : undefined;

    // 1. Staggered / Stunned Guard
    if (mob.stunnedUntilTick > nowTick) {
      if (rt.state !== 'staggered') {
        rt.state = 'staggered';
        rt.stateEnteredAtTick = nowTick;
        rt.activePattern = null;
        bossScript?.setActiveWindup(mob.id, null);
        tokenPool.releaseToken(mob.id);
      }
      return;
    } else if (rt.state === 'staggered') {
      rt.state = 'reposition';
      rt.stateEnteredAtTick = nowTick;
    }

    // 2. LOD distance check (>360px updates at 1/4 tick frequency)
    const distToPlayer = Math.hypot(player.x - mob.x, player.y - mob.y);
    if (distToPlayer > LOD_FULL_RADIUS_PX && rt.state !== 'windup' && nowTick % 4 !== 0) {
      return;
    }

    const target = threatTable.selectTarget(mob, entities);
    rt.targetId = target?.id ?? null;

    // 3. Leash radius guard (reset to spawnPos if pulled far away)
    const distFromSpawn = Math.hypot(mob.x - rt.spawnPos.x, mob.y - rt.spawnPos.y);
    if (rt.state === 'leash_reset') {
      this.stepMoveToward(mob, rt.spawnPos, spec.moveSpeedPx * 1.35, walkGrid, rt, nowTick, moveAlongGrid);
      if (distFromSpawn <= 16) {
        rt.state = 'idle';
        rt.stateEnteredAtTick = nowTick;
        mob.hp = Math.min(mob.maxHp, Math.round(mob.hp + mob.maxHp * 0.15));
      }
      return;
    }
    if (!mob.isBoss && distFromSpawn > spec.leashRadiusPx) {
      rt.state = 'leash_reset';
      rt.stateEnteredAtTick = nowTick;
      rt.activePattern = null;
      tokenPool.releaseToken(mob.id);
      return;
    }

    if (!target) {
      rt.state = 'idle';
      return;
    }

    const distToTarget = Math.hypot(target.x - mob.x, target.y - mob.y);
    const aggroR = profile?.aggroRadiusPx ?? spec.aggroRadiusPx;

    // 4. Idle -> Patrol -> Aggro_Alert transitions
    if (rt.state === 'idle' || rt.state === 'patrol') {
      if (distToTarget <= aggroR) {
        rt.state = 'aggro_alert';
        rt.stateEnteredAtTick = nowTick;
        mob.stealthed = false;
        return;
      }
      if (rt.state === 'idle' && nowTick - rt.stateEnteredAtTick >= 30) {
        rt.state = 'patrol';
        rt.stateEnteredAtTick = nowTick;
        rt.patrolOffset = -rt.patrolOffset;
      } else if (rt.state === 'patrol') {
        const patrolTarget = { x: rt.spawnPos.x + rt.patrolOffset * 20, y: rt.spawnPos.y };
        this.stepMoveToward(mob, patrolTarget, spec.moveSpeedPx * 0.45, walkGrid, rt, nowTick, moveAlongGrid);
        if (Math.hypot(mob.x - patrolTarget.x, mob.y - patrolTarget.y) < 6 || nowTick - rt.stateEnteredAtTick >= 35) {
          rt.state = 'idle';
          rt.stateEnteredAtTick = nowTick;
        }
      }
      return;
    }

    if (rt.state === 'aggro_alert') {
      if (nowTick - rt.stateEnteredAtTick >= 4) {
        rt.state = 'approach';
        rt.stateEnteredAtTick = nowTick;
      }
      return;
    }

    // 5. Active Windup -> Attack -> Recover cycle
    if (rt.state === 'windup' && rt.activePattern) {
      if (nowTick >= rt.windupEndsAtTick) {
        rt.state = 'attack';
        rt.stateEnteredAtTick = nowTick;
        if ((rt.activePattern.lungeDistancePx ?? 0) > 0) {
          const rad = (mob.facingDeg * Math.PI) / 180;
          moveAlongGrid(mob, Math.cos(rad), Math.sin(rad), rt.activePattern.lungeDistancePx!);
        }
        if ((rt.activePattern.phaseAfterMs ?? 0) > 0) {
          mob.phased = true;
          mob.phasedUntilTick = nowTick + Math.max(1, Math.round(rt.activePattern.phaseAfterMs! / FIXED_TICK_MS));
        }
      }
      return;
    }

    if (rt.state === 'attack') {
      const recoverMs = rt.activePattern?.customRecoverMs ?? 400;
      rt.state = 'recover';
      rt.stateEnteredAtTick = nowTick;
      rt.recoverEndsAtTick = nowTick + Math.max(2, Math.round(recoverMs / FIXED_TICK_MS));
      bossScript?.setActiveWindup(mob.id, null);
      tokenPool.releaseToken(mob.id);
      return;
    }

    if (rt.state === 'recover') {
      if (nowTick >= rt.recoverEndsAtTick) {
        const isEnraged = Boolean(bossScript?.getState(mob.id)?.enraged);
        rt.state = isEnraged ? 'enraged' : 'reposition';
        rt.stateEnteredAtTick = nowTick;
      }
      return;
    }

    // 6. Boss phase modifiers & pattern filtering
    const bossMods = bossScript?.getPhaseModifiers(mob, spec, nowTick) ?? {
      speedMult: 1,
      cooldownMult: 1,
      damageMult: 1,
      unlockedPatternIds: null as string[] | null,
    };

    const speedPx = spec.moveSpeedPx * (affix?.speedMult ?? 1) * bossMods.speedMult;
    const minPref = profile?.preferredRangePx.min ?? 24;
    const maxPref = profile?.preferredRangePx.max ?? spec.attackRangePx;

    // Select & start windup if ready, in range, and token approved
    if (nowTick >= rt.nextPatternReadyAtTick && distToTarget <= Math.max(spec.attackRangePx, maxPref + 8)) {
      const candidatePatterns = bossMods.unlockedPatternIds
        ? spec.patterns.filter((p) => bossMods.unlockedPatternIds!.includes(p.id))
        : spec.patterns;
      const pattern =
        bossScript?.pickPattern(mob.id, candidatePatterns, rt.patternCursor) ??
        candidatePatterns[rt.patternCursor % Math.max(1, candidatePatterns.length)] ??
        spec.patterns[0];
      if (pattern && tokenPool.requestToken(mob.id, pattern.attackTokenCost, nowTick, 45)) {
        rt.patternCursor += 1;
        rt.activePattern = pattern;
        rt.state = 'windup';
        rt.stateEnteredAtTick = nowTick;
        bossScript?.setActiveWindup(mob.id, pattern.id);
        const windupTicks = Math.max(
          Math.round(400 / FIXED_TICK_MS),
          Math.round(pattern.telegraph.windupMs / FIXED_TICK_MS),
        );
        rt.windupEndsAtTick = nowTick + windupTicks;
        const cdTicks = Math.max(10, Math.round((pattern.cooldownMs * bossMods.cooldownMult) / FIXED_TICK_MS));
        rt.nextPatternReadyAtTick = nowTick + windupTicks + cdTicks;

        const aimDeg = (Math.atan2(target.y - mob.y, target.x - mob.x) * 180) / Math.PI;
        mob.facingDeg = aimDeg;
        const dmgScale = (affix?.damageMult ?? 1) * bossMods.damageMult;
        spawnTelegraph({
          id: `${mob.id}-tel-${nowTick}`,
          sourceId: mob.id,
          patternId: pattern.id,
          shape: pattern.telegraph.shape,
          x: mob.x,
          y: mob.y,
          angleDeg: aimDeg,
          radiusOrLengthPx: pattern.telegraph.radiusOrLengthPx,
          innerRadiusPx: pattern.telegraph.innerRadiusPx,
          widthOrAngleDeg: pattern.telegraph.widthOrAngleDeg,
          endsAtTick: rt.windupEndsAtTick,
          damage: Math.round(pattern.damage * dmgScale),
          applyStatusId: pattern.applyStatusId,
          knockbackPx: pattern.knockbackPx,
          groundZone: pattern.groundZone,
        });
        return;
      }
    }

    // 7. Reposition (ranged kiting / strafe) vs Approach (A* pathing)
    if (
      profile?.retreatOnLowHpPct &&
      (mob.hp / mob.maxHp) * 100 <= profile.retreatOnLowHpPct &&
      distToTarget < minPref
    ) {
      rt.state = 'reposition';
      const awayX = mob.x - target.x;
      const awayY = mob.y - target.y;
      const mag = Math.hypot(awayX, awayY) || 1;
      moveAlongGrid(mob, awayX / mag, awayY / mag, speedPx * (FIXED_TICK_MS / 1000));
      return;
    }

    if (distToTarget > maxPref) {
      rt.state = 'approach';
      this.stepMoveToward(mob, target, speedPx, walkGrid, rt, nowTick, moveAlongGrid);
    } else if (distToTarget < minPref) {
      rt.state = 'reposition';
      const awayX = mob.x - target.x;
      const awayY = mob.y - target.y;
      const mag = Math.hypot(awayX, awayY) || 1;
      moveAlongGrid(mob, awayX / mag, awayY / mag, speedPx * 0.7 * (FIXED_TICK_MS / 1000));
    } else {
      rt.state = 'reposition';
      // Gentle tangential strafing around target
      const dx = target.x - mob.x;
      const dy = target.y - mob.y;
      const mag = Math.hypot(dx, dy) || 1;
      const side = (nowTick >> 5) % 2 === 0 ? 1 : -1;
      const sx = (-dy / mag) * side;
      const sy = (dx / mag) * side;
      moveAlongGrid(mob, sx, sy, speedPx * (profile?.strafeWeight ?? 0.25) * (FIXED_TICK_MS / 1000));
    }
  }

  private stepMoveToward(
    mob: CombatEntityState,
    goal: { x: number; y: number },
    speedPx: number,
    walkGrid: WalkGrid | undefined,
    rt: MobAiRuntime,
    nowTick: number,
    moveAlongGrid: (entity: CombatEntityState, ux: number, uy: number, dist: number) => void,
  ): void {
    const prevX = mob.x;
    const prevY = mob.y;
    let nextWaypoint = goal;

    if (walkGrid) {
      if (rt.cachedPath.length === 0 || nowTick - rt.lastPathCalcAtTick >= 10) {
        rt.cachedPath = findGridPath(walkGrid, { x: mob.x, y: mob.y }, goal);
        rt.lastPathCalcAtTick = nowTick;
      }
      if (rt.cachedPath.length > 0) {
        nextWaypoint = rt.cachedPath[0];
        if (Math.hypot(nextWaypoint.x - mob.x, nextWaypoint.y - mob.y) <= 8) {
          rt.cachedPath.shift();
          nextWaypoint = rt.cachedPath[0] ?? goal;
        }
      }
    }

    const dx = nextWaypoint.x - mob.x;
    const dy = nextWaypoint.y - mob.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      moveAlongGrid(mob, dx / dist, dy / dist, speedPx * (FIXED_TICK_MS / 1000));
      mob.facingDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    }

    // 2,000ms Stuck Guard: reset cached path or trigger leash reset if blocked too long
    const movedSinceCheck = Math.hypot(mob.x - rt.lastProgressCheckPos.x, mob.y - rt.lastProgressCheckPos.y);
    if (movedSinceCheck >= 4) {
      rt.lastProgressCheckPos = { x: mob.x, y: mob.y };
      rt.stuckSinceTick = nowTick;
    } else if (nowTick - rt.stuckSinceTick >= STUCK_LIMIT_TICKS) {
      rt.cachedPath = [];
      rt.stuckSinceTick = nowTick;
      if (Math.hypot(prevX - rt.spawnPos.x, prevY - rt.spawnPos.y) > 40) {
        rt.state = 'leash_reset';
      }
    }
  }
}
