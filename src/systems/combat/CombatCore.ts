import { AttackTokenPool } from './AttackTokenPool';
import { BossScript } from './BossScript';
import { EffectRegistry } from './EffectRegistry';
import {
  computeCombatStats,
  computePlayerDamageTaken,
  computeSkillDamage,
  ENERGY_ON_BASIC_HIT,
  MAX_COMBAT_ENERGY,
} from './ModifierAggregator';
import { getAffixSpec, getMonsterSpec, MonsterAI } from './MonsterAI';
import { SeededRng } from './SeededRng';
import { FIXED_TICK_MS, StatusSystem } from './StatusSystem';
import { TargetingSystem } from './TargetingSystem';
import { ThreatTable } from './ThreatTable';
import type {
  ActorIntent,
  CombatEntityState,
  CombatEvent,
  CombatSessionConfig,
  CombatSnapshot,
  CombatStats,
  CombatStepResult,
  EffectSpec,
  GroundZoneInstance,
  GroundZoneSpec,
  IActorController,
  SummonSpec,
  TelegraphInstance,
} from './types';

const GCD_TICKS = Math.round(250 / FIXED_TICK_MS); // 250ms Global Cooldown
const BUFFER_TICKS = Math.ceil(120 / FIXED_TICK_MS); // 120ms input buffer (3 ticks @ 50ms)
const DASH_RECHARGE_TICKS = Math.round(4000 / FIXED_TICK_MS); // 4s per dash charge
const DASH_IFRAME_TICKS = Math.round(250 / FIXED_TICK_MS); // 250ms i-frame
const COMBO_RESET_TICKS = Math.round(1200 / FIXED_TICK_MS); // 1.2s combo decay
const COMBAT_IDLE_TICKS = Math.round(5000 / FIXED_TICK_MS); // 5s OOC transition

/**
 * Pure-TS, framework-agnostic 20 Hz deterministic Combat Simulation Core.
 * Drives 3-hit primary attack chain, 2-charge Dash, GCD + 120ms buffer, 27 Skill Effects,
 * Statuses + CC DR, ALARA Focus, Skill-Earned Ult Gauge, Monster HFSM AI, Attack Tokens & Boss Phases.
 */
export class CombatCore {
  private readonly rng: SeededRng;
  private readonly statusSystem = new StatusSystem();
  private readonly targeting = new TargetingSystem();
  private readonly effects = new EffectRegistry();
  private readonly tokenPool: AttackTokenPool;
  private readonly threatTable = new ThreatTable();
  private readonly monsterAI = new MonsterAI();
  private readonly bossScript = new BossScript();
  private readonly controllers: IActorController[] = [];

  private config: CombatSessionConfig;
  private entities: CombatEntityState[] = [];
  private telegraphs: TelegraphInstance[] = [];
  private groundZones: GroundZoneInstance[] = [];
  private pendingIntents: ActorIntent[] = [];
  private replayLog: ActorIntent[] = [];
  private bufferedPrimaryIntent: { intent: ActorIntent; expiresAtTick: number } | null = null;
  private bufferedSkillIntent: { intent: ActorIntent; expiresAtTick: number } | null = null;

  private tickCount = 0;
  private accumulatorMs = 0;
  private eventSeq = 0;
  private zoneCounter = 0;
  private summonCounter = 0;
  private frameEvents: CombatEvent[] = [];

  private readonly playerId: string;
  private energy = MAX_COMBAT_ENERGY;
  private maxEnergy = MAX_COMBAT_ENERGY;
  private lastCombatTick = -9999;
  private alaraFocus = 60;
  private ultGauge = 0;
  private dashCharges = 2;
  private readonly maxDashCharges = 2;
  private dashRechargeAtTick = 0;
  private comboStep: 1 | 2 | 3 = 1;
  private comboExpiresAtTick = 0;
  private readonly primaryCooldownByActor = new Map<string, number>();
  private gcdEndsAtTick = 0;
  private lockedTargetId: string | null = null;
  private playerDefeatedEmitted = false;
  private readonly skillCooldownByActor = new Map<string, Map<string, number>>();

  constructor(config: CombatSessionConfig) {
    this.config = config;
    this.playerId = config.playerId ?? 'player';
    this.rng = new SeededRng(config.seed);
    this.tokenPool = new AttackTokenPool(config.maxAttackTokens ?? 3);
    this.entities = config.entities.map((e) => ({
      ...e,
      weaknessTags: [...e.weaknessTags],
      resistTags: [...e.resistTags],
      statusImmunities: [...e.statusImmunities],
      statuses: e.statuses.map((s) => ({ ...s })),
    }));
    if (config.enableMonsterAi) {
      for (const ent of this.entities) {
        if (ent.team !== 'enemy') continue;
        this.hydrateEnemyDefaults(ent, config.mobAffixes?.[ent.id]);
        this.monsterAI.registerMob(ent, config.mobAffixes?.[ent.id]);
        if (ent.isBoss) this.bossScript.registerBoss(ent.id, 0);
      }
    }
  }

  private hydrateEnemyDefaults(ent: CombatEntityState, affixId?: string): void {
    const affix = affixId ? getAffixSpec(affixId) : undefined;
    if (affix) {
      ent.maxHp = Math.round(ent.maxHp * affix.hpMult);
      ent.hp = ent.maxHp;
      ent.armor += affix.armorAdd;
    }
    if (this.config.advanced) {
      ent.maxHp = Math.round(ent.maxHp * 1.4);
      ent.hp = ent.maxHp;
    }
    const spec = getMonsterSpec(ent.kind);
    if (spec?.startsStealthed) ent.stealthed = true;
    if (spec?.isElite) ent.isElite = true;
    if (spec?.knockbackImmune) ent.knockbackImmune = true;
    if (spec?.sizeTier) ent.sizeTier = spec.sizeTier;
    if (ent.kind === 'boss.noise_king') ent.staggerMax = 150;
  }

  attachController(controller: IActorController): void {
    this.controllers.push(controller);
  }

  /** Swaps next stage's enemy encounter cleanly while preserving player gauges, dash charges, & cooldowns. */
  loadStageEnemies(nextEnemies: CombatEntityState[], mobAffixes?: Record<string, string>): void {
    this.telegraphs = [];
    this.groundZones = [];
    this.tokenPool.clear();
    this.monsterAI.clear();
    this.bossScript.clear();
    this.lockedTargetId = null;

    const allies = this.entities.filter((e) => e.team !== 'enemy');
    const clonedEnemies = nextEnemies.map((e) => ({
      ...e,
      weaknessTags: [...e.weaknessTags],
      resistTags: [...e.resistTags],
      statusImmunities: [...e.statusImmunities],
      statuses: e.statuses.map((s) => ({ ...s })),
    }));
    if (this.config.enableMonsterAi) {
      for (const ent of clonedEnemies) {
        const affixId = mobAffixes?.[ent.id];
        this.hydrateEnemyDefaults(ent, affixId);
        this.monsterAI.registerMob(ent, affixId);
        if (ent.isBoss) this.bossScript.registerBoss(ent.id, this.tickCount);
      }
    }
    this.entities = [...allies, ...clonedEnemies];
  }

  private readonly nextSeq = (): number => ++this.eventSeq;

  getTick(): number {
    return this.tickCount;
  }

  getBossPhase(bossId: string): number | undefined {
    return this.bossScript.getState(bossId)?.currentPhase;
  }

  getEntities(): readonly CombatEntityState[] {
    return this.entities;
  }

  getEntity(id: string): CombatEntityState | undefined {
    return this.entities.find((e) => e.id === id);
  }

  getPlayer(): CombatEntityState {
    const p = this.getEntity(this.playerId);
    if (!p) throw new Error(`CombatCore missing player entity "${this.playerId}"`);
    return p;
  }

  getStats(player = this.getPlayer()): CombatStats {
    return computeCombatStats(
      this.config.level,
      this.config.equipment,
      this.config.skillModifiers,
      player,
      this.statusSystem,
    );
  }

  submitIntent(intent: ActorIntent): void {
    this.pendingIntents.push(intent);
  }

  spawnTelegraph(telegraph: Omit<TelegraphInstance, 'startsAtTick'>): void {
    const full: TelegraphInstance = {
      ...telegraph,
      startsAtTick: this.tickCount,
    };
    this.telegraphs.push(full);
    if (full.patternId === 'pat.noise_king.noise_nova_outer' || full.patternId === 'pat.noise_king.noise_nova_inner') {
      const boss = this.getEntity(full.sourceId);
      if (boss && boss.hp > 0) {
        boss.counterWindowUntilTick = Math.max(boss.counterWindowUntilTick, full.endsAtTick);
      }
    }
    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: 'combat.telegraph.start',
      payload: { telegraphId: full.id, sourceId: full.sourceId, endsAtTick: full.endsAtTick },
    });
  }

  /** Advances simulation by fixed 50ms steps from elapsed deltaMs (caller clamps frame spikes). */
  advanceTime(deltaMs: number): CombatStepResult[] {
    this.accumulatorMs += Math.max(0, Math.min(60_000, deltaMs));
    const results: CombatStepResult[] = [];
    while (this.accumulatorMs >= FIXED_TICK_MS) {
      this.accumulatorMs -= FIXED_TICK_MS;
      results.push(this.stepFixedTick());
    }
    return results;
  }

  stepFixedTick(): CombatStepResult {
    this.tickCount += 1;
    const player = this.getPlayer();
    const stats = this.getStats(player);

    // Sync max shield upward/downward cleanly
    player.maxHp = stats.maxShield;
    if (player.hp > player.maxHp) player.hp = player.maxHp;

    // 1. Recharge Dash, Decay Attack Combo & Regenerate Energy (4/s combat, 8/s OOC)
    if (this.dashCharges < this.maxDashCharges && this.tickCount >= this.dashRechargeAtTick) {
      this.dashCharges += 1;
      if (this.dashCharges < this.maxDashCharges) {
        this.dashRechargeAtTick = this.tickCount + DASH_RECHARGE_TICKS;
      }
    }
    if (this.comboStep !== 1 && this.tickCount > this.comboExpiresAtTick) {
      this.comboStep = 1;
    }
    const inCombat = this.isPlayerInCombat(player);
    const prevEnergy = this.energy;
    const regenRate = inCombat ? stats.energyRegenCombat : stats.energyRegenOoc;
    this.adjustEnergy(regenRate * (FIXED_TICK_MS / 1000));
    if (Math.floor(this.energy) !== Math.floor(prevEnergy)) {
      this.frameEvents.push({
        seq: this.nextSeq(),
        tick: this.tickCount,
        type: 'combat.energy.changed',
        payload: { energy: Math.round(this.energy * 10) / 10, maxEnergy: this.maxEnergy, inCombat },
      });
    }

    // 2. Tick Statuses & Impulse Knockback Physics (velocity + drag, integer px)
    for (const entity of this.entities) {
      this.statusSystem.tickEntity(entity, this.tickCount, this.frameEvents, this.nextSeq);
      if (entity.counterWindowUntilTick > 0 && this.tickCount >= entity.counterWindowUntilTick) {
        entity.counterWindowUntilTick = 0;
      }
      if (entity.exposedUntilTick > 0 && this.tickCount >= entity.exposedUntilTick) {
        entity.exposedUntilTick = 0;
      }
      if (entity.phased && (entity.phasedUntilTick ?? 0) <= this.tickCount) {
        entity.phased = false;
        entity.phasedUntilTick = 0;
      }
      if ((entity.spawnInvulnUntilTick ?? 0) > 0 && this.tickCount >= entity.spawnInvulnUntilTick!) {
        entity.spawnInvulnUntilTick = 0;
      }
      this.stepEntityKnockback(entity);
    }

    // 2b. Tick Persistent Ground Zones
    this.tickGroundZones();

    // 3. Process Buffered Primary / Skill Intents if cooldown/GCD just cleared
    if (this.bufferedPrimaryIntent) {
      const cdEnd = this.primaryCooldownByActor.get(this.bufferedPrimaryIntent.intent.actorId) ?? 0;
      if (this.tickCount > this.bufferedPrimaryIntent.expiresAtTick) {
        this.bufferedPrimaryIntent = null;
      } else if (this.tickCount >= cdEnd) {
        const queued = this.bufferedPrimaryIntent.intent;
        this.bufferedPrimaryIntent = null;
        this.processIntent(queued, stats);
      }
    }
    if (this.bufferedSkillIntent) {
      if (this.tickCount > this.bufferedSkillIntent.expiresAtTick) {
        this.bufferedSkillIntent = null;
      } else if (this.tickCount >= this.gcdEndsAtTick) {
        const queued = this.bufferedSkillIntent.intent;
        this.bufferedSkillIntent = null;
        this.processIntent(queued, stats);
      }
    }

    // 4. Poll attached AI/local controllers & process Queued Actor Intents
    if (this.controllers.length > 0) {
      const snapView = this.getSnapshot();
      for (const ctrl of this.controllers) {
        const polled = ctrl.pollIntent(this.tickCount, snapView);
        if (polled) this.pendingIntents.push(polled);
      }
    }

    const batch = this.pendingIntents.splice(0, this.pendingIntents.length);
    for (const intent of batch) {
      this.replayLog.push(intent);
      this.processIntent(intent, stats);
    }

    // 4a. Hybrid Targeting Auto-Retarget at 1.5x range
    if (this.lockedTargetId) {
      const nextTarget = this.targeting.resolveAutoRetarget(player, this.lockedTargetId, this.entities, 200);
      if (nextTarget !== this.lockedTargetId) {
        this.setLockedTargetInternal(nextTarget);
      }
    }

    // 4b. Tick Boss Phase Scripts & Monster HFSM AI
    if (this.config.enableMonsterAi) {
      for (const enemy of this.entities) {
        if (enemy.team !== 'enemy' || enemy.hp <= 0) continue;
        const spec = getMonsterSpec(enemy.kind);
        if (!spec) continue;

        if (enemy.isBoss) {
          if (enemy.kind === 'boss.noise_king') {
            enemy.staggerMax = 150;
            this.bossScript.tickStaggerDecay(enemy, this.tickCount);
          }
          const bossRes = this.bossScript.evaluateTick(enemy, spec, this.tickCount);
          if (bossRes.transition) {
            this.frameEvents.push({
              seq: this.nextSeq(),
              tick: this.tickCount,
              type: 'combat.boss.phase',
              payload: { ...bossRes.transition },
            });
          }
          if (bossRes.newlyEnraged) {
            this.frameEvents.push({
              seq: this.nextSeq(),
              tick: this.tickCount,
              type: 'combat.boss.enrage',
              payload: { bossId: enemy.id },
            });
          }
          if (enemy.kind === 'boss.noise_king') {
            this.tickNoiseKingMechanics(enemy, bossRes.transition?.toPhase);
          }
        }

        this.monsterAI.tickMob({
          mob: enemy,
          entities: this.entities,
          player,
          nowTick: this.tickCount,
          tokenPool: this.tokenPool,
          threatTable: this.threatTable,
          bossScript: enemy.isBoss ? this.bossScript : undefined,
          walkGrid: this.config.walkGrid,
          spawnTelegraph: (tel) => this.spawnTelegraph(tel),
          moveAlongGrid: (ent, ux, uy, dist) => this.moveDistanceAlongWalkGrid(ent, ux, uy, dist),
        });
      }
    }

    // 5. Resolve Active Telegraphs whose windup reached endsAtTick
    this.resolveTelegraphs(player, stats);

    if (player.hp <= 0) {
      this.emitAllyDefeatedIfZero(player, 'hazard');
    }

    const events = this.frameEvents.splice(0, this.frameEvents.length);
    return {
      tick: this.tickCount,
      events,
      snapshot: this.getSnapshot(),
    };
  }

  resolveClinicalBurst(bossId: string, correct: boolean): void {
    const boss = this.getEntity(bossId);
    if (!boss) return;
    this.bossScript.onClinicalBurstResolved(boss, correct, this.tickCount);
    if (correct) {
      this.frameEvents.push({
        seq: this.nextSeq(),
        tick: this.tickCount,
        type: 'combat.boss.break',
        payload: { bossId: boss.id, counterDurationMs: 1200, viaBurst: true },
      });
    }
  }

  private processIntent(intent: ActorIntent, stats: CombatStats): void {
    const actor = this.getEntity(intent.actorId);
    if (!actor || actor.hp <= 0) return;

    const actorMods = this.statusSystem.getAggregatedMods(actor);
    if (
      actorMods.locked &&
      intent.action !== 'cycle_target' &&
      intent.action !== 'set_target' &&
      intent.action !== 'clear_target'
    ) {
      if (intent.action === 'skill_slot' || intent.action === 'ult' || intent.action === 'primary_attack') {
        this.frameEvents.push({
          seq: this.nextSeq(),
          tick: this.tickCount,
          type: 'combat.skill.rejected',
          payload: { actorId: actor.id, reason: 'stunned' },
        });
      }
      return;
    }

    if (intent.action === 'cycle_target') {
      const next = this.targeting.cycleManualTarget(this.lockedTargetId, this.entities, intent.direction ?? 1);
      this.setLockedTargetInternal(next);
      return;
    }

    if (intent.action === 'set_target') {
      const candidate = intent.targetId
        ? this.entities.find(
            (e) => e.id === intent.targetId && e.team === 'enemy' && e.hp > 0 && !e.stealthed && !e.phased,
          )
        : undefined;
      this.setLockedTargetInternal(candidate?.id ?? null);
      return;
    }

    if (intent.action === 'clear_target') {
      this.setLockedTargetInternal(null);
      return;
    }

    if (intent.action === 'move' && intent.moveVec) {
      this.moveEntity(actor, intent.moveVec.x, intent.moveVec.y, stats.moveSpeedPx);
      return;
    }

    if (intent.action === 'dash') {
      if (actor.id !== this.playerId) return;
      if (this.dashCharges <= 0) {
        this.frameEvents.push({
          seq: this.nextSeq(),
          tick: this.tickCount,
          type: 'combat.skill.rejected',
          payload: { actorId: actor.id, reason: 'no_dash_charge' },
        });
        return;
      }
      this.dashCharges -= 1;
      if (this.dashCharges === this.maxDashCharges - 1) {
        this.dashRechargeAtTick = this.tickCount + DASH_RECHARGE_TICKS;
      }
      const deg = intent.aimAngleDeg ?? actor.facingDeg;
      const rad = (deg * Math.PI) / 180;
      const wasInDanger = this.isPointInsideAnyTelegraph(actor.x, actor.y);
      this.moveDistanceAlongWalkGrid(actor, Math.cos(rad), Math.sin(rad), 52);
      actor.iframeUntilTick = Math.max(actor.iframeUntilTick, this.tickCount + DASH_IFRAME_TICKS);

      if (wasInDanger) {
        this.adjustAlara(6);
        this.adjustUlt(12);
      }
      this.frameEvents.push({
        seq: this.nextSeq(),
        tick: this.tickCount,
        type: 'combat.dash',
        payload: {
          actorId: actor.id,
          x: actor.x,
          y: actor.y,
          perfectDodge: wasInDanger,
          chargesLeft: this.dashCharges,
        },
      });
      return;
    }

    if (intent.action === 'primary_attack') {
      const isHuman = actor.id === this.playerId;
      const cdEnd = this.primaryCooldownByActor.get(actor.id) ?? 0;
      if (this.tickCount < cdEnd) {
        if (isHuman && cdEnd - this.tickCount <= BUFFER_TICKS) {
          this.bufferedPrimaryIntent = { intent, expiresAtTick: this.tickCount + BUFFER_TICKS };
        }
        return;
      }
      const specId = isHuman ? `eff.core.basic_hit${this.comboStep}` : 'eff.core.basic_hit1';
      const spec = this.effects.getEffect(specId);
      if (!spec) return;

      const aim = this.targeting.resolveAimAngle(
        actor,
        intent.aimAngleDeg,
        isHuman ? this.lockedTargetId : (intent.targetId ?? null),
        this.entities,
        spec.rangePx,
      );
      actor.facingDeg = aim;
      const res = this.executeSpec(actor, stats, spec, aim);
      this.primaryCooldownByActor.set(
        actor.id,
        this.tickCount + Math.max(2, Math.round(spec.cooldownMs / FIXED_TICK_MS)),
      );
      if (isHuman) {
        if (res.hitCount > 0) {
          this.lastCombatTick = this.tickCount;
          this.adjustEnergy(ENERGY_ON_BASIC_HIT * res.hitCount);
          this.frameEvents.push({
            seq: this.nextSeq(),
            tick: this.tickCount,
            type: 'combat.energy.changed',
            payload: { energy: Math.round(this.energy * 10) / 10, maxEnergy: this.maxEnergy, inCombat: true },
          });
          if (this.comboStep === 3) {
            this.adjustUlt(5);
          }
        }
        this.comboStep = this.comboStep === 1 ? 2 : this.comboStep === 2 ? 3 : 1;
        this.comboExpiresAtTick = this.tickCount + COMBO_RESET_TICKS;
      }
      return;
    }

    if (intent.action === 'skill_slot' || intent.action === 'ult') {
      const isHuman = actor.id === this.playerId;
      const slotSkillId =
        intent.skillId || (intent.slotIndex !== undefined ? (this.config.hotbarSlots[intent.slotIndex] ?? '') : '');
      if (!slotSkillId) {
        this.emitRejected(actor.id, '', 'empty_slot');
        return;
      }
      if (isHuman && !this.config.unlockedSkills.includes(slotSkillId)) {
        this.emitRejected(actor.id, slotSkillId, 'not_learned');
        return;
      }
      const specs = this.effects.resolveSkillEffects(slotSkillId);
      if (specs.length === 0) {
        this.emitRejected(actor.id, slotSkillId, 'not_active');
        return;
      }
      const spec = specs[0];

      const skillLevel = isHuman ? Math.max(1, this.config.skillLevels?.[slotSkillId] ?? 1) : 1;
      const effectiveEnCost =
        spec.energyCost && spec.energyCost > 0 ? Math.max(0, spec.energyCost - (skillLevel >= 4 ? 3 : 0)) : 0;

      if (isHuman && spec.ultCost && this.ultGauge < spec.ultCost) {
        this.emitRejected(actor.id, slotSkillId, 'insufficient_gauge', spec.ultCost - this.ultGauge);
        return;
      }
      if (isHuman && effectiveEnCost > 0 && this.energy < effectiveEnCost) {
        this.emitRejected(actor.id, slotSkillId, 'insufficient_energy', effectiveEnCost - this.energy);
        return;
      }

      let actorCds = this.skillCooldownByActor.get(actor.id);
      if (!actorCds) {
        actorCds = new Map<string, number>();
        this.skillCooldownByActor.set(actor.id, actorCds);
      }
      const cdEndTick = actorCds.get(slotSkillId) ?? 0;
      if (this.tickCount < cdEndTick) {
        this.emitRejected(actor.id, slotSkillId, 'on_cooldown', (cdEndTick - this.tickCount) * FIXED_TICK_MS);
        return;
      }

      if (isHuman && !spec.bypassGcd && this.tickCount < this.gcdEndsAtTick) {
        const remainingMs = (this.gcdEndsAtTick - this.tickCount) * FIXED_TICK_MS;
        if (this.gcdEndsAtTick - this.tickCount <= BUFFER_TICKS) {
          this.bufferedSkillIntent = {
            intent: { ...intent, skillId: slotSkillId },
            expiresAtTick: this.tickCount + BUFFER_TICKS,
          };
        }
        this.emitRejected(actor.id, slotSkillId, 'gcd_active', remainingMs);
        return;
      }

      const aim = this.targeting.resolveAimAngle(
        actor,
        intent.aimAngleDeg,
        isHuman ? this.lockedTargetId : (intent.targetId ?? null),
        this.entities,
        spec.rangePx,
      );
      if (spec.targeting === 'single') {
        const resolved = this.targeting.resolveTargets({
          caster: actor,
          spec,
          aimAngleDeg: aim,
          lockedTargetId: isHuman ? this.lockedTargetId : (intent.targetId ?? null),
          entities: this.entities,
          grid: this.config.walkGrid,
        });
        if (resolved.length === 0) {
          this.emitRejected(actor.id, slotSkillId, 'out_of_range');
          return;
        }
      }

      if (isHuman && spec.ultCost) {
        this.ultGauge = Math.max(0, this.ultGauge - spec.ultCost);
      }
      if (isHuman && effectiveEnCost > 0) {
        this.adjustEnergy(-effectiveEnCost);
        this.frameEvents.push({
          seq: this.nextSeq(),
          tick: this.tickCount,
          type: 'combat.energy.changed',
          payload: { energy: Math.round(this.energy * 10) / 10, maxEnergy: this.maxEnergy, inCombat: true },
        });
      }
      if (isHuman) this.lastCombatTick = this.tickCount;
      const rankCdMult = Math.max(0.75, 1 - (skillLevel - 1) * 0.05);
      const effectiveCdMs = Math.round(spec.cooldownMs * rankCdMult * (1 - Math.min(0.4, stats.cdrPct / 100)));
      actorCds.set(slotSkillId, this.tickCount + Math.max(1, Math.round(effectiveCdMs / FIXED_TICK_MS)));
      if (isHuman && !spec.bypassGcd) {
        this.gcdEndsAtTick = this.tickCount + GCD_TICKS;
      }
      actor.facingDeg = aim;
      this.executeSpec(actor, stats, spec, aim, slotSkillId, skillLevel);
    }
  }

  private executeSpec(
    actor: CombatEntityState,
    stats: CombatStats,
    spec: EffectSpec,
    aimAngleDeg: number,
    skillId = spec.skillIds[0],
    skillLevel = 1,
  ): { hitCount: number; targetPoint: { x: number; y: number } } {
    let firstTargetId: string | null = null;
    let hadCrit = false;
    const res = this.effects.execute(
      {
        nowTick: this.tickCount,
        caster: actor,
        casterStats: stats,
        aimAngleDeg,
        lockedTargetId: this.lockedTargetId,
        entities: this.entities,
        walkGrid: this.config.walkGrid,
        bounds: this.config.bounds,
        targeting: this.targeting,
        statusSystem: this.statusSystem,
        rng: this.rng,
        nextSeq: this.nextSeq,
        events: this.frameEvents,
        onAlaraDelta: (d) => this.adjustAlara(d),
        onUltDelta: (d) => this.adjustUlt(d),
        onDamageEnemy: (enemy, amount, isCrit, poiseDmg, damageSpec) => {
          if (!firstTargetId) firstTargetId = enemy.id;
          if (isCrit) hadCrit = true;
          this.applyDamageToEnemy(actor.id, enemy, amount, isCrit, poiseDmg, damageSpec, skillId);
        },
        onKnockback: (target, dirX, dirY, distPx) => this.applyKnockback(target, dirX, dirY, distPx),
        onSpawnGroundZone: (caster, gx, gy, effectSpec, zone) => this.spawnGroundZone(caster, gx, gy, effectSpec, zone),
        onSummon: (caster, sx, sy, effectSpec, summon) =>
          this.spawnSummonedEntities(caster, sx, sy, effectSpec, summon),
        isAlaraPrecision: this.alaraFocus >= 80,
        skillLevel,
      },
      spec,
    );

    if (res.hitCount > 0 && firstTargetId) {
      const baseHitStop = spec.timings.hitStopMs;
      const hitStopMs = hadCrit ? 100 : baseHitStop >= 70 ? 70 : baseHitStop > 0 ? 40 : spec.ultCost ? 100 : 0;
      if (hitStopMs > 0) {
        this.frameEvents.push({
          seq: this.nextSeq(),
          tick: this.tickCount,
          type: 'combat.hitstop',
          payload: { attackerId: actor.id, targetId: firstTargetId, durationMs: hitStopMs },
        });
      }
    }

    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: 'combat.skill.cast',
      payload: {
        actorId: actor.id,
        skillId,
        effectId: spec.id,
        origin: { x: actor.x, y: actor.y },
        targetPoint: res.targetPoint,
        fxId: spec.fx.cast ?? '',
        hitCount: res.hitCount,
      },
    });
    return res;
  }

  private tickNoiseKingMechanics(boss: CombatEntityState, toPhase?: 1 | 2 | 3): void {
    const rt = this.bossScript.getState(boss.id);
    if (!rt) return;

    // P1 (<=85% HP): summon 3 Noise Slimes once (+1 in Advanced)
    if (!rt.p1SummonDone && boss.hp <= boss.maxHp * 0.85) {
      rt.p1SummonDone = true;
      this.spawnMonsterKind(boss, 'enemy.noise_slime', this.config.advanced ? 4 : 3);
    }

    // P2 Entry (<=70% HP): 1.5s invuln + 80% Noise Shield + 3 Pylons (150 HP) + 2 Phantoms (+1 in Advanced)
    if ((toPhase === 2 || rt.currentPhase >= 2) && !rt.p2SetupDone) {
      rt.p2SetupDone = true;
      boss.spawnInvulnUntilTick = this.tickCount + Math.round(1500 / FIXED_TICK_MS);
      this.telegraphs = this.telegraphs.filter((t) => t.sourceId !== boss.id);
      this.bossScript.setActiveWindup(boss.id, null);
      this.monsterAI.cancelWindup(boss.id);
      this.tokenPool.releaseToken(boss.id);

      const pylonCount = this.config.advanced ? 4 : 3;
      const phantomCount = this.config.advanced ? 3 : 2;
      this.spawnMonsterKind(boss, 'enemy.noise_pylon', pylonCount, 110);
      this.spawnMonsterKind(boss, 'enemy.motion_phantom', phantomCount, 130);
      const pylons = this.entities.filter((e) => e.team === 'enemy' && e.kind === 'enemy.noise_pylon' && e.hp > 0);
      boss.shieldMaxHp = pylons.reduce((acc, p) => acc + p.maxHp, 0);
      boss.shieldHp = boss.shieldMaxHp;
    }

    // P2 Shield Break Check: killing all Pylons shatters Noise Shield -> 4s stun + 50% dmg
    if (rt.p2SetupDone && !rt.shieldBroken) {
      const pylons = this.entities.filter((e) => e.team === 'enemy' && e.kind === 'enemy.noise_pylon' && e.hp > 0);
      boss.shieldHp = pylons.reduce((acc, p) => acc + p.hp, 0);
      if (pylons.length === 0) {
        rt.shieldBroken = true;
        boss.shieldHp = 0;
        const stunTicks = Math.round(4000 / FIXED_TICK_MS);
        boss.stunnedUntilTick = Math.max(boss.stunnedUntilTick, this.tickCount + stunTicks);
        boss.exposedUntilTick = Math.max(boss.exposedUntilTick, this.tickCount + stunTicks);
        boss.counterWindowUntilTick = Math.max(boss.counterWindowUntilTick, this.tickCount + stunTicks);
        this.statusSystem.apply(boss, 'status.enemy.stunned', this.playerId, this.tickCount, 0, 4000);
        this.frameEvents.push({
          seq: this.nextSeq(),
          tick: this.tickCount,
          type: 'combat.boss.break',
          payload: { bossId: boss.id, counterDurationMs: 4000, reason: 'shield_break' },
        });
      }
    }

    // P3 Entry & periodic 20s slime spawn (+1 in Advanced)
    if (toPhase === 3) {
      rt.p3NextSummonTick = this.tickCount + Math.round(20_000 / FIXED_TICK_MS);
    }
    if (rt.currentPhase >= 3 && rt.p3NextSummonTick > 0 && this.tickCount >= rt.p3NextSummonTick) {
      rt.p3NextSummonTick = this.tickCount + Math.round(20_000 / FIXED_TICK_MS);
      this.spawnMonsterKind(boss, 'enemy.noise_slime', this.config.advanced ? 3 : 2, 100);
    }
  }

  private applyDamageToEnemy(
    sourceId: string,
    enemy: CombatEntityState,
    amount: number,
    isCrit: boolean,
    poiseDamage: number,
    damageSpec?: EffectSpec,
    skillId?: string,
  ): void {
    if (enemy.hp <= 0) return;
    if ((enemy.spawnInvulnUntilTick ?? 0) > this.tickCount) return;

    let effectiveAmount =
      enemy.phased && (enemy.phasedUntilTick ?? 0) > this.tickCount ? Math.max(1, Math.round(amount * 0.3)) : amount;
    if ((enemy.shieldHp ?? 0) > 0) {
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.2));
    }

    this.lastCombatTick = this.tickCount;
    enemy.lastHitTick = this.tickCount;
    enemy.hp = Math.max(0, enemy.hp - effectiveAmount);
    const attacker = this.getEntity(sourceId);
    const roleMult = attacker?.kind === 'fellow.sompong' ? 1.5 : 1.0;
    this.threatTable.addThreat(enemy.id, sourceId, effectiveAmount, roleMult);

    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: isCrit ? 'combat.crit' : 'combat.hit',
      payload: { sourceId, targetId: enemy.id, amount: effectiveAmount, pos: { x: enemy.x, y: enemy.y } },
    });

    if (enemy.hp === 0) {
      this.tokenPool.releaseToken(enemy.id);
      this.threatTable.clearMob(enemy.id);
      this.monsterAI.markDead(enemy.id);
      this.frameEvents.push({
        seq: this.nextSeq(),
        tick: this.tickCount,
        type: 'combat.entity.defeated',
        payload: { entityId: enemy.id, kind: enemy.kind, isBoss: enemy.isBoss, killerId: sourceId },
      });
      return;
    }

    if (enemy.kind === 'enemy.noise_slime' && !enemy.splitDone && enemy.hp <= enemy.maxHp * 0.3) {
      enemy.splitDone = true;
      this.spawnMonsterKind(enemy, 'enemy.mini_noise_slime', 2);
    } else if (enemy.kind === 'enemy.elite_noise_slime' && !enemy.summon50Done && enemy.hp <= enemy.maxHp * 0.5) {
      enemy.summon50Done = true;
      this.spawnMonsterKind(enemy, 'enemy.noise_slime', 3);
    }

    if (enemy.kind === 'boss.noise_king') {
      const isNova = this.bossScript.isNoiseNovaWindup(enemy.id);
      const powerVal = damageSpec
        ? typeof damageSpec.powerPct === 'number'
          ? damageSpec.powerPct * 100
          : damageSpec.power
        : 100;
      let nkStagger =
        skillId === 'skill.combat.resonance_wave'
          ? 20
          : skillId === 'skill.combat.xray_overdrive'
            ? 40
            : Math.max(1, Math.round(powerVal / 20));
      if (isNova) nkStagger *= 2;

      this.bossScript.recordStaggerHit(enemy.id, this.tickCount);
      enemy.breakGauge = Math.min(150, enemy.breakGauge + nkStagger);
      const broken = enemy.breakGauge >= 150;
      this.frameEvents.push({
        seq: this.nextSeq(),
        tick: this.tickCount,
        type: 'combat.boss.stagger',
        payload: { bossId: enemy.id, gauge: enemy.breakGauge, maxGauge: 150, stunned: broken },
      });

      if (broken) {
        enemy.breakGauge = 0;
        const stunTicks = Math.round(3000 / FIXED_TICK_MS);
        enemy.stunnedUntilTick = Math.max(enemy.stunnedUntilTick, this.tickCount + stunTicks);
        enemy.exposedUntilTick = Math.max(enemy.exposedUntilTick, this.tickCount + stunTicks);
        enemy.counterWindowUntilTick = Math.max(enemy.counterWindowUntilTick, this.tickCount + stunTicks);
        this.statusSystem.apply(enemy, 'status.enemy.stunned', sourceId, this.tickCount, 0, 3000);
        if (isNova) {
          this.telegraphs = this.telegraphs.filter((t) => {
            const drop =
              t.sourceId === enemy.id &&
              (t.patternId === 'pat.noise_king.noise_nova_outer' || t.patternId === 'pat.noise_king.noise_nova_inner');
            if (drop) {
              this.frameEvents.push({
                seq: this.nextSeq(),
                tick: this.tickCount,
                type: 'combat.telegraph.end',
                payload: { telegraphId: t.id, dodged: true, cancelled: true, actorId: this.playerId },
              });
            }
            return !drop;
          });
          this.bossScript.setActiveWindup(enemy.id, null);
          this.monsterAI.cancelWindup(enemy.id);
          this.tokenPool.releaseToken(enemy.id);
        }
        this.frameEvents.push({
          seq: this.nextSeq(),
          tick: this.tickCount,
          type: 'combat.boss.break',
          payload: { bossId: enemy.id, counterDurationMs: 3000, counterCancelled: isNova },
        });
      }
      return;
    }

    const poiseAdd = Math.round(poiseDamage * this.getStats().poiseBreakMult);
    if (poiseAdd <= 0) return;

    if (enemy.usesBreakGauge) {
      enemy.breakGauge = Math.min(100, enemy.breakGauge + poiseAdd);
      if (enemy.breakGauge >= 100) {
        enemy.breakGauge = 0;
        enemy.counterWindowUntilTick = this.tickCount + Math.round(1200 / FIXED_TICK_MS);
        this.statusSystem.apply(enemy, 'status.enemy.stunned', sourceId, this.tickCount);
        this.frameEvents.push({
          seq: this.nextSeq(),
          tick: this.tickCount,
          type: 'combat.boss.break',
          payload: { bossId: enemy.id, counterDurationMs: 1200 },
        });
      }
    } else if (enemy.maxPoise > 0) {
      enemy.poise += poiseAdd;
      if (enemy.poise >= enemy.maxPoise) {
        enemy.poise = 0;
        const stunMs = enemy.isElite ? 2000 : undefined;
        this.statusSystem.apply(enemy, 'status.enemy.stunned', sourceId, this.tickCount, 0, stunMs);
        if (enemy.isElite) {
          enemy.stunnedUntilTick = Math.max(enemy.stunnedUntilTick, this.tickCount + Math.round(2000 / FIXED_TICK_MS));
        }
      }
    }
  }

  private spawnMonsterKind(caster: CombatEntityState, kind: string, count: number, ringRadiusPx = 36): void {
    const spec = getMonsterSpec(kind);
    const bounds = this.config.bounds ?? { minX: 48, maxX: 880, minY: 48, maxY: 432 };
    const spawnedIds: string[] = [];
    for (let i = 0; i < count; i++) {
      const id = `sum-${++this.summonCounter}`;
      const angle = (Math.PI * 2 * i) / Math.max(1, count);
      const sx = Math.max(bounds.minX, Math.min(bounds.maxX, Math.round(caster.x + Math.cos(angle) * ringRadiusPx)));
      const sy = Math.max(
        bounds.minY,
        Math.min(bounds.maxY, Math.round(caster.y + Math.sin(angle) * (ringRadiusPx * 0.65))),
      );
      const baseHp = spec?.maxHp ?? 80;
      const scaledHp = this.config.advanced ? Math.round(baseHp * 1.4) : baseHp;
      const ent: CombatEntityState = {
        id,
        kind,
        name: spec?.nameEn ?? kind,
        team: caster.team,
        isBoss: false,
        isElite: Boolean(spec?.isElite),
        knockbackImmune: Boolean(spec?.knockbackImmune),
        sizeTier: spec?.sizeTier ?? 'mob_32',
        x: sx,
        y: sy,
        facingDeg: caster.facingDeg,
        radiusPx: spec?.sizeTier === 'miniboss_48' ? 18 : 11,
        hp: scaledHp,
        maxHp: scaledHp,
        tempShield: 0,
        armor: spec?.armor ?? 6,
        poise: 0,
        maxPoise: spec?.maxPoise ?? 20,
        breakGauge: 0,
        usesBreakGauge: Boolean(spec?.usesBreakGauge),
        stealthed: Boolean(spec?.startsStealthed),
        exposedUntilTick: 0,
        iframeUntilTick: 0,
        counterWindowUntilTick: 0,
        stunnedUntilTick: 0,
        weaknessTags: [...(spec?.weaknessTags ?? [])],
        resistTags: [...(spec?.resistTags ?? [])],
        statusImmunities: [...(spec?.statusImmunities ?? [])],
        statuses: [],
      };
      this.entities.push(ent);
      if (ent.team === 'enemy' && this.config.enableMonsterAi) {
        this.monsterAI.registerMob(ent);
      }
      spawnedIds.push(id);
    }
    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: 'combat.summon',
      payload: { sourceId: caster.id, kind, entityIds: spawnedIds },
    });
  }

  private resolveTelegraphs(player: CombatEntityState, stats: CombatStats): void {
    const active: TelegraphInstance[] = [];
    for (const tel of this.telegraphs) {
      if (this.tickCount < tel.endsAtTick) {
        active.push(tel);
        continue;
      }

      if (tel.groundZone) {
        const caster = this.getEntity(tel.sourceId) ?? {
          ...player,
          id: tel.sourceId,
          team: 'enemy' as const,
        };
        const dummySpec: EffectSpec = {
          id: `eff.mob.zone.${tel.id}`,
          skillIds: [],
          type: 'ground',
          power: 0,
          potencyRatio: 0,
          poiseDamage: 0,
          rangePx: tel.groundZone.radiusPx,
          shape: { kind: 'circle', radiusPx: tel.groundZone.radiusPx },
          targeting: 'ground',
          durationMs: tel.groundZone.durationMs,
          cooldownMs: 0,
          tags: ['ground'],
          fx: { loop: 'fx.telegraph.aoe' },
          sfx: '',
          timings: { windupMs: 0, impactMs: 0, hitStopMs: 0, recoveryMs: 0, cancelAfterMs: 0 },
        };
        this.spawnGroundZone(caster, tel.x, tel.y, dummySpec, tel.groundZone);
      }

      const targets = this.entities.filter((e) => e.team === 'player' && e.hp > 0 && !e.isOarNode);
      for (const target of targets) {
        const isHuman = target.id === player.id;
        const inside = this.isPointInsideTelegraph(target.x, target.y, tel);
        if (inside) {
          const res = computePlayerDamageTaken({
            rawDamage: tel.damage,
            stats,
            target,
            statusSystem: this.statusSystem,
            nowTick: this.tickCount,
          });
          if (res.dodgedByIframe) {
            if (isHuman) {
              this.adjustAlara(6);
              this.adjustUlt(12);
              this.frameEvents.push({
                seq: this.nextSeq(),
                tick: this.tickCount,
                type: 'combat.telegraph.end',
                payload: { telegraphId: tel.id, dodged: true, actorId: target.id },
              });
            }
          } else {
            this.lastCombatTick = this.tickCount;
            target.hp = Math.max(0, target.hp - res.finalDamage);
            if (isHuman) this.adjustAlara(-8);
            if (tel.applyStatusId) {
              this.statusSystem.apply(target, tel.applyStatusId, tel.sourceId, this.tickCount, stats.flashResistPct);
            }
            if ((tel.knockbackPx ?? 0) > 0) {
              this.applyKnockback(target, target.x - tel.x, target.y - tel.y, tel.knockbackPx!);
            }
            this.frameEvents.push({
              seq: this.nextSeq(),
              tick: this.tickCount,
              type: 'combat.hit',
              payload: {
                sourceId: tel.sourceId,
                targetId: target.id,
                amount: res.finalDamage,
                blockedByTempShield: res.blockedByTempShield,
                pos: { x: target.x, y: target.y },
              },
            });
            if (isHuman) {
              this.frameEvents.push({
                seq: this.nextSeq(),
                tick: this.tickCount,
                type: 'combat.telegraph.end',
                payload: { telegraphId: tel.id, dodged: false, actorId: target.id },
              });
            }
            if (target.hp <= 0) {
              this.emitAllyDefeatedIfZero(target, tel.sourceId);
            }
          }
        } else if (isHuman) {
          this.adjustAlara(4);
          this.frameEvents.push({
            seq: this.nextSeq(),
            tick: this.tickCount,
            type: 'combat.telegraph.end',
            payload: { telegraphId: tel.id, dodged: true, actorId: target.id },
          });
        }
      }
    }
    this.telegraphs = active;
  }

  private emitAllyDefeatedIfZero(target: CombatEntityState, sourceId: string): void {
    if (target.hp > 0) return;
    if (target.id === this.playerId) {
      if (this.playerDefeatedEmitted) return;
      this.playerDefeatedEmitted = true;
    }
    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: 'combat.entity.defeated',
      payload: { entityId: target.id, kind: target.kind, isBoss: false, killerId: sourceId },
    });
  }

  private isPointInsideAnyTelegraph(x: number, y: number): boolean {
    return this.telegraphs.some((tel) => this.isPointInsideTelegraph(x, y, tel));
  }

  private isPointInsideTelegraph(x: number, y: number, tel: TelegraphInstance): boolean {
    const dx = x - tel.x;
    const dy = y - tel.y;
    const dist = Math.hypot(dx, dy);
    if (tel.shape === 'circle') {
      return dist <= tel.radiusOrLengthPx;
    }
    if (tel.shape === 'donut') {
      const inner = Math.max(0, tel.innerRadiusPx ?? 0);
      return dist >= inner && dist <= tel.radiusOrLengthPx;
    }
    if (tel.shape === 'cross') {
      const rad = (tel.angleDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rx = dx * cos + dy * sin;
      const ry = -dx * sin + dy * cos;
      const halfThick = Math.max(10, tel.widthOrAngleDeg / 2);
      const halfLen = tel.radiusOrLengthPx;
      const inArmA = Math.abs(rx) <= halfLen && Math.abs(ry) <= halfThick;
      const inArmB = Math.abs(ry) <= halfLen && Math.abs(rx) <= halfThick;
      return inArmA || inArmB;
    }
    if (tel.shape === 'cone') {
      if (dist > tel.radiusOrLengthPx) return false;
      const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      let diff = ((((deg - tel.angleDeg + 180) % 360) + 360) % 360) - 180;
      if (diff < -180) diff += 360;
      return Math.abs(diff) <= tel.widthOrAngleDeg / 2;
    }
    // Line beam
    const rad = (tel.angleDeg * Math.PI) / 180;
    const ex = tel.x + Math.cos(rad) * tel.radiusOrLengthPx;
    const ey = tel.y + Math.sin(rad) * tel.radiusOrLengthPx;
    const abx = ex - tel.x;
    const aby = ey - tel.y;
    const lenSq = abx * abx + aby * aby || 1;
    const t = Math.max(0, Math.min(1, ((x - tel.x) * abx + (y - tel.y) * aby) / lenSq));
    return Math.hypot(x - (tel.x + abx * t), y - (tel.y + aby * t)) <= Math.max(8, tel.widthOrAngleDeg / 2);
  }

  private moveEntity(actor: CombatEntityState, vx: number, vy: number, speedPxPerSec: number): void {
    const mag = Math.hypot(vx, vy);
    if (mag <= 0.001) return;
    const dist = speedPxPerSec * (FIXED_TICK_MS / 1000);
    this.moveDistanceAlongWalkGrid(actor, vx / mag, vy / mag, dist);
    actor.facingDeg = (Math.atan2(vy, vx) * 180) / Math.PI;
  }

  private moveDistanceAlongWalkGrid(actor: CombatEntityState, ux: number, uy: number, dist: number): void {
    const steps = dist > 16 ? 4 : 2;
    const b = this.config.bounds ?? { minX: 16, maxX: 2048, minY: 16, maxY: 1024 };
    for (let i = 1; i <= steps; i++) {
      const nx = Math.max(b.minX, Math.min(b.maxX, actor.x + (ux * dist) / steps));
      const ny = Math.max(b.minY, Math.min(b.maxY, actor.y + (uy * dist) / steps));
      if (this.config.walkGrid) {
        const tx = Math.floor(nx / this.config.walkGrid.tileWidth);
        const ty = Math.floor(ny / this.config.walkGrid.tileHeight);
        if (
          tx < 0 ||
          ty < 0 ||
          tx >= this.config.walkGrid.width ||
          ty >= this.config.walkGrid.height ||
          this.config.walkGrid.blocked[ty * this.config.walkGrid.width + tx] === 1
        ) {
          break;
        }
      }
      actor.x = Math.round(nx * 100) / 100;
      actor.y = Math.round(ny * 100) / 100;
    }
  }

  private isPlayerInCombat(player: CombatEntityState): boolean {
    if (this.tickCount - this.lastCombatTick <= COMBAT_IDLE_TICKS) return true;
    if (this.telegraphs.length > 0) return true;
    return this.entities.some(
      (e) => e.team === 'enemy' && e.hp > 0 && Math.hypot(e.x - player.x, e.y - player.y) <= 220,
    );
  }

  private adjustEnergy(delta: number): void {
    this.energy = Math.max(0, Math.min(this.maxEnergy, this.energy + delta));
  }

  private setLockedTargetInternal(nextId: string | null): void {
    if (this.lockedTargetId === nextId) return;
    this.lockedTargetId = nextId;
    const tgt = nextId ? this.getEntity(nextId) : undefined;
    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: 'combat.target.changed',
      payload: {
        targetId: nextId,
        targetName: tgt?.name,
        hp: tgt?.hp,
        maxHp: tgt?.maxHp,
        isBoss: tgt?.isBoss,
        isElite: tgt?.isElite,
      },
    });
  }

  private applyKnockback(target: CombatEntityState, dirX: number, dirY: number, distancePx: number): void {
    if (target.hp <= 0 || distancePx <= 0) return;
    if (target.isBoss || target.isElite || target.knockbackImmune) {
      const staggerAdd = Math.max(4, Math.round(distancePx * 0.6));
      if (target.usesBreakGauge) {
        target.breakGauge = Math.min(100, target.breakGauge + staggerAdd);
        if (target.breakGauge >= 100) {
          target.breakGauge = 0;
          target.counterWindowUntilTick = this.tickCount + Math.round(1200 / FIXED_TICK_MS);
          this.statusSystem.apply(target, 'status.enemy.stunned', this.playerId, this.tickCount);
          this.frameEvents.push({
            seq: this.nextSeq(),
            tick: this.tickCount,
            type: 'combat.boss.break',
            payload: { bossId: target.id, counterDurationMs: 1200 },
          });
        }
      } else if (target.maxPoise > 0) {
        target.poise += staggerAdd;
        if (target.poise >= target.maxPoise) {
          target.poise = 0;
          this.statusSystem.apply(target, 'status.enemy.stunned', this.playerId, this.tickCount);
        }
      }
      this.frameEvents.push({
        seq: this.nextSeq(),
        tick: this.tickCount,
        type: 'combat.knockback',
        payload: { targetId: target.id, dx: 0, dy: 0, immune: true, staggerAdded: staggerAdd },
      });
      return;
    }

    const mag = Math.hypot(dirX, dirY) || 1;
    const ux = dirX / mag;
    const uy = dirY / mag;
    target.kbVx = ux * distancePx * 0.42;
    target.kbVy = uy * distancePx * 0.42;
    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: 'combat.knockback',
      payload: {
        targetId: target.id,
        dx: Math.round(ux * distancePx),
        dy: Math.round(uy * distancePx),
        immune: false,
        staggerAdded: 0,
      },
    });
  }

  private stepEntityKnockback(entity: CombatEntityState): void {
    const vx = entity.kbVx ?? 0;
    const vy = entity.kbVy ?? 0;
    if (Math.abs(vx) < 0.4 && Math.abs(vy) < 0.4) {
      entity.kbVx = 0;
      entity.kbVy = 0;
      return;
    }
    const stepX = Math.round(vx);
    const stepY = Math.round(vy);
    const dist = Math.hypot(stepX, stepY);
    if (dist > 0) {
      this.moveDistanceAlongWalkGrid(entity, stepX / dist, stepY / dist, dist);
      entity.x = Math.round(entity.x);
      entity.y = Math.round(entity.y);
    }
    entity.kbVx = vx * 0.65;
    entity.kbVy = vy * 0.65;
  }

  private spawnGroundZone(
    caster: CombatEntityState,
    x: number,
    y: number,
    spec: EffectSpec,
    zone: GroundZoneSpec,
  ): void {
    const id = `gz-${++this.zoneCounter}`;
    const durTicks = Math.max(1, Math.round(zone.durationMs / FIXED_TICK_MS));
    const intervalTicks = Math.max(1, Math.round(zone.tickIntervalMs / FIXED_TICK_MS));
    const inst: GroundZoneInstance = {
      id,
      sourceId: caster.id,
      team: caster.team,
      x: Math.round(x),
      y: Math.round(y),
      radiusPx: zone.radiusPx,
      startsAtTick: this.tickCount,
      endsAtTick: this.tickCount + durTicks,
      tickIntervalTicks: intervalTicks,
      nextTickAtTick: this.tickCount + intervalTicks,
      damagePerTick: zone.damagePerTick ?? 0,
      applyStatusId: zone.applyStatusId,
      fxId: spec.fx.loop ?? spec.fx.cast,
    };
    this.groundZones.push(inst);
    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: 'combat.ground.spawn',
      payload: { ...inst },
    });
  }

  private tickGroundZones(): void {
    const active: GroundZoneInstance[] = [];
    for (const gz of this.groundZones) {
      if (this.tickCount >= gz.endsAtTick) {
        this.frameEvents.push({
          seq: this.nextSeq(),
          tick: this.tickCount,
          type: 'combat.ground.end',
          payload: { id: gz.id },
        });
        continue;
      }
      if (this.tickCount >= gz.nextTickAtTick) {
        gz.nextTickAtTick = this.tickCount + gz.tickIntervalTicks;
        const targets = this.entities.filter(
          (e) =>
            e.hp > 0 &&
            e.team !== gz.team &&
            !e.isOarNode &&
            Math.hypot(e.x - gz.x, e.y - gz.y) <= gz.radiusPx + e.radiusPx,
        );
        for (const t of targets) {
          if (gz.damagePerTick > 0) {
            if (t.team === 'enemy') {
              const dummySpec: EffectSpec = {
                id: `eff.zone.${gz.id}`,
                skillIds: [],
                type: 'ground',
                power: gz.damagePerTick,
                potencyRatio: 0,
                poiseDamage: 2,
                rangePx: gz.radiusPx,
                shape: { kind: 'circle', radiusPx: gz.radiusPx },
                targeting: 'ground',
                durationMs: 0,
                cooldownMs: 0,
                tags: ['ground'],
                fx: {},
                sfx: '',
                timings: { windupMs: 0, impactMs: 0, hitStopMs: 0, recoveryMs: 0, cancelAfterMs: 0 },
              };
              const caster = this.getEntity(gz.sourceId) ?? this.getPlayer();
              const dmgRes = computeSkillDamage({
                spec: dummySpec,
                casterStats: this.getStats(),
                caster,
                target: t,
                statusSystem: this.statusSystem,
                rng: this.rng,
              });
              this.applyDamageToEnemy(gz.sourceId, t, dmgRes.damage, dmgRes.isCrit, 2);
            } else {
              const res = computePlayerDamageTaken({
                rawDamage: gz.damagePerTick,
                stats: this.getStats(),
                target: t,
                statusSystem: this.statusSystem,
                nowTick: this.tickCount,
              });
              if (!res.dodgedByIframe) {
                t.hp = Math.max(0, t.hp - res.finalDamage);
                if (t.hp <= 0) {
                  this.emitAllyDefeatedIfZero(t, gz.sourceId);
                }
              }
            }
          }
          if (gz.applyStatusId && t.hp > 0) {
            this.statusSystem.apply(t, gz.applyStatusId, gz.sourceId, this.tickCount);
          }
        }
        this.frameEvents.push({
          seq: this.nextSeq(),
          tick: this.tickCount,
          type: 'combat.ground.tick',
          payload: { id: gz.id, hitCount: targets.length },
        });
      }
      active.push(gz);
    }
    this.groundZones = active;
  }

  private spawnSummonedEntities(
    caster: CombatEntityState,
    x: number,
    y: number,
    spec: EffectSpec,
    summon: SummonSpec,
  ): void {
    const spawnedIds: string[] = [];
    for (let i = 0; i < summon.count; i++) {
      const id = `sum-${++this.summonCounter}`;
      const offset = (i - (summon.count - 1) / 2) * 20;
      const ent: CombatEntityState = {
        id,
        kind: summon.kind,
        name: summon.kind,
        team: caster.team,
        isBoss: false,
        x: Math.round(x + offset),
        y: Math.round(y + (i % 2 === 0 ? -8 : 8)),
        facingDeg: caster.facingDeg,
        radiusPx: 10,
        hp: summon.hp ?? 80,
        maxHp: summon.hp ?? 80,
        tempShield: 0,
        armor: 10,
        poise: 0,
        maxPoise: 20,
        breakGauge: 0,
        usesBreakGauge: false,
        stealthed: false,
        exposedUntilTick: 0,
        iframeUntilTick: 0,
        counterWindowUntilTick: 0,
        stunnedUntilTick: 0,
        weaknessTags: [],
        resistTags: [],
        statusImmunities: [],
        statuses: [],
      };
      this.entities.push(ent);
      if (ent.team === 'enemy' && this.config.enableMonsterAi) {
        this.monsterAI.registerMob(ent);
      }
      spawnedIds.push(id);
    }
    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: 'combat.summon',
      payload: { sourceId: caster.id, effectId: spec.id, kind: summon.kind, entityIds: spawnedIds },
    });
  }

  setPlayerHpEn(hp: number, en?: number): void {
    const player = this.getPlayer();
    player.hp = Math.max(0, Math.min(player.maxHp, Math.round(hp)));
    if (player.hp > 0) this.playerDefeatedEmitted = false;
    if (typeof en === 'number' && Number.isFinite(en)) {
      this.energy = Math.max(0, Math.min(this.maxEnergy, en));
    }
  }

  resetCooldowns(): void {
    this.primaryCooldownByActor.clear();
    this.skillCooldownByActor.clear();
    this.gcdEndsAtTick = 0;
    this.dashCharges = this.maxDashCharges;
  }

  setSeed(seed: number): void {
    this.rng.reseed(seed);
  }

  setLockedTarget(targetId: string | null): void {
    this.setLockedTargetInternal(targetId);
  }

  addEnemyEntity(ent: CombatEntityState): void {
    const clone: CombatEntityState = {
      ...ent,
      weaknessTags: [...ent.weaknessTags],
      resistTags: [...ent.resistTags],
      statusImmunities: [...ent.statusImmunities],
      statuses: ent.statuses.map((s) => ({ ...s })),
    };
    this.hydrateEnemyDefaults(clone);
    this.entities.push(clone);
    if (this.config.enableMonsterAi) {
      this.monsterAI.registerMob(clone);
      if (clone.isBoss) this.bossScript.registerBoss(clone.id, this.tickCount);
    }
  }

  grantWaveBreakEnergyBonus(): void {
    this.adjustEnergy(this.maxEnergy * 0.25);
    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: 'combat.energy.changed',
      payload: { energy: Math.round(this.energy * 10) / 10, maxEnergy: this.maxEnergy, inCombat: false },
    });
  }

  private adjustAlara(delta: number): void {
    this.alaraFocus = Math.max(0, Math.min(100, this.alaraFocus + delta));
  }

  private adjustUlt(delta: number): void {
    this.ultGauge = Math.max(0, Math.min(100, this.ultGauge + delta));
  }

  private emitRejected(actorId: string, skillId: string, reason: string, remainingMs?: number): void {
    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: 'combat.skill.rejected',
      payload: { actorId, skillId, reason, remainingMs },
    });
  }

  getSnapshot(): CombatSnapshot {
    const player = this.getPlayer();
    return {
      tick: this.tickCount,
      timeMs: this.tickCount * FIXED_TICK_MS,
      playerId: this.playerId,
      shield: player.hp,
      maxShield: player.maxHp,
      tempShield: player.tempShield,
      energy: Math.round(this.energy * 10) / 10,
      maxEnergy: this.maxEnergy,
      inCombat: this.isPlayerInCombat(player),
      alaraFocus: this.alaraFocus,
      ultGauge: this.ultGauge,
      dashCharges: this.dashCharges,
      maxDashCharges: this.maxDashCharges,
      comboStep: this.comboStep,
      gcdEndsAtTick: this.gcdEndsAtTick,
      lockedTargetId: this.lockedTargetId,
      entities: this.entities.map((e) => ({ ...e, statuses: [...e.statuses] })),
      telegraphs: this.telegraphs.map((t) => ({ ...t })),
      groundZones: this.groundZones.map((g) => ({ ...g })),
      stats: this.getStats(player),
    };
  }

  getAiDebugState(): {
    tokensUsed: number;
    tokensMax: number;
    mobs: Array<{
      id: string;
      kind: string;
      state: string;
      targetId: string | null;
      topThreat: number;
      waypoints: Array<{ x: number; y: number }>;
      bossPhase: number;
      enraged: boolean;
      breakGauge: number;
    }>;
  } {
    return {
      tokensUsed: this.tokenPool.getUsedTokens(this.tickCount),
      tokensMax: this.tokenPool.getMaxTokens(),
      mobs: this.monsterAI.getAllRuntimes().map((rt) => {
        const threat = this.threatTable.getThreatSnapshot(rt.entityId);
        const bossRt = this.bossScript.getState(rt.entityId);
        const ent = this.getEntity(rt.entityId);
        return {
          id: rt.entityId,
          kind: rt.kind,
          state: rt.state,
          targetId: threat.currentTargetId ?? rt.targetId,
          topThreat: threat.topThreat,
          waypoints: rt.cachedPath.slice(0, 6),
          bossPhase: bossRt?.currentPhase ?? 1,
          enraged: bossRt?.enraged ?? false,
          breakGauge: ent?.breakGauge ?? 0,
        };
      }),
    };
  }

  exportReplayLog(): {
    seed: number;
    tickCount: number;
    intents: readonly ActorIntent[];
    finalSnapshot: CombatSnapshot;
  } {
    return {
      seed: this.config.seed,
      tickCount: this.tickCount,
      intents: [...this.replayLog],
      finalSnapshot: this.getSnapshot(),
    };
  }
}
