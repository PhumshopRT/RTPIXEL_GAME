import { AttackTokenPool } from './AttackTokenPool';
import { BossScript } from './BossScript';
import { EffectRegistry } from './EffectRegistry';
import { computeCombatStats, computePlayerDamageTaken } from './ModifierAggregator';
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
  IActorController,
  TelegraphInstance,
} from './types';

const GCD_TICKS = Math.round(600 / FIXED_TICK_MS); // 600ms Global Cooldown
const BUFFER_TICKS = Math.round(120 / FIXED_TICK_MS); // 120ms input buffer
const DASH_RECHARGE_TICKS = Math.round(4000 / FIXED_TICK_MS); // 4s per dash charge
const DASH_IFRAME_TICKS = Math.round(250 / FIXED_TICK_MS); // 250ms i-frame
const COMBO_RESET_TICKS = Math.round(1200 / FIXED_TICK_MS); // 1.2s combo decay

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
  private pendingIntents: ActorIntent[] = [];
  private replayLog: ActorIntent[] = [];
  private bufferedSkillIntent: { intent: ActorIntent; expiresAtTick: number } | null = null;

  private tickCount = 0;
  private accumulatorMs = 0;
  private eventSeq = 0;
  private frameEvents: CombatEvent[] = [];

  private readonly playerId: string;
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
  private readonly skillCooldownByActor = new Map<string, Map<string, number>>();

  constructor(config: CombatSessionConfig) {
    this.config = config;
    this.playerId = config.playerId ?? 'player';
    this.rng = new SeededRng(config.seed);
    this.tokenPool = new AttackTokenPool(config.maxAttackTokens ?? 2);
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
        const affixId = config.mobAffixes?.[ent.id];
        const affix = affixId ? getAffixSpec(affixId) : undefined;
        if (affix) {
          ent.maxHp = Math.round(ent.maxHp * affix.hpMult);
          ent.hp = ent.maxHp;
          ent.armor += affix.armorAdd;
        }
        const spec = getMonsterSpec(ent.kind);
        if (spec?.startsStealthed) ent.stealthed = true;
        this.monsterAI.registerMob(ent, affixId);
        if (ent.isBoss) this.bossScript.registerBoss(ent.id, 0);
      }
    }
  }

  attachController(controller: IActorController): void {
    this.controllers.push(controller);
  }

  /** Swaps next stage's enemy encounter cleanly while preserving player gauges, dash charges, & cooldowns. */
  loadStageEnemies(nextEnemies: CombatEntityState[], mobAffixes?: Record<string, string>): void {
    this.telegraphs = [];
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
        const affix = affixId ? getAffixSpec(affixId) : undefined;
        if (affix) {
          ent.maxHp = Math.round(ent.maxHp * affix.hpMult);
          ent.hp = ent.maxHp;
          ent.armor += affix.armorAdd;
        }
        const spec = getMonsterSpec(ent.kind);
        if (spec?.startsStealthed) ent.stealthed = true;
        this.monsterAI.registerMob(ent, affixId);
        if (ent.isBoss) this.bossScript.registerBoss(ent.id, this.tickCount);
      }
    }
    this.entities = [...allies, ...clonedEnemies];
  }

  private readonly nextSeq = (): number => ++this.eventSeq;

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

    // 1. Recharge Dash & Decay Attack Combo
    if (this.dashCharges < this.maxDashCharges && this.tickCount >= this.dashRechargeAtTick) {
      this.dashCharges += 1;
      if (this.dashCharges < this.maxDashCharges) {
        this.dashRechargeAtTick = this.tickCount + DASH_RECHARGE_TICKS;
      }
    }
    if (this.comboStep !== 1 && this.tickCount > this.comboExpiresAtTick) {
      this.comboStep = 1;
    }

    // 2. Tick Statuses on all entities
    for (const entity of this.entities) {
      this.statusSystem.tickEntity(entity, this.tickCount, this.frameEvents, this.nextSeq);
      if (entity.counterWindowUntilTick > 0 && this.tickCount >= entity.counterWindowUntilTick) {
        entity.counterWindowUntilTick = 0;
      }
      if (entity.exposedUntilTick > 0 && this.tickCount >= entity.exposedUntilTick) {
        entity.exposedUntilTick = 0;
      }
    }

    // 3. Process Buffered Skill Intent if GCD just cleared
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

    // 4b. Tick Boss Phase Scripts & Monster HFSM AI
    if (this.config.enableMonsterAi) {
      for (const enemy of this.entities) {
        if (enemy.team !== 'enemy' || enemy.hp <= 0) continue;
        const spec = getMonsterSpec(enemy.kind);
        if (!spec) continue;

        if (enemy.isBoss) {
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
    if (actorMods.locked && intent.action !== 'cycle_target') {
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
      this.lockedTargetId = this.targeting.cycleManualTarget(this.lockedTargetId, this.entities);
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
      const cdEnd = this.primaryCooldownByActor.get(actor.id) ?? 0;
      if (this.tickCount < cdEnd) return;
      const isHuman = actor.id === this.playerId;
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
        if (res.hitCount > 0 && this.comboStep === 3) {
          this.adjustUlt(5);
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

      if (isHuman && spec.ultCost && this.ultGauge < spec.ultCost) {
        this.emitRejected(actor.id, slotSkillId, 'insufficient_gauge', spec.ultCost - this.ultGauge);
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
      const effectiveCdMs = Math.round(spec.cooldownMs * (1 - Math.min(0.4, stats.cdrPct / 100)));
      actorCds.set(slotSkillId, this.tickCount + Math.max(1, Math.round(effectiveCdMs / FIXED_TICK_MS)));
      if (isHuman && !spec.bypassGcd) {
        this.gcdEndsAtTick = this.tickCount + GCD_TICKS;
      }
      actor.facingDeg = aim;
      this.executeSpec(actor, stats, spec, aim, slotSkillId);
    }
  }

  private executeSpec(
    actor: CombatEntityState,
    stats: CombatStats,
    spec: EffectSpec,
    aimAngleDeg: number,
    skillId = spec.skillIds[0],
  ): { hitCount: number; targetPoint: { x: number; y: number } } {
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
        onDamageEnemy: (enemy, amount, isCrit, poiseDmg) =>
          this.applyDamageToEnemy(actor.id, enemy, amount, isCrit, poiseDmg),
        isAlaraPrecision: this.alaraFocus >= 80,
      },
      spec,
    );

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

  private applyDamageToEnemy(
    sourceId: string,
    enemy: CombatEntityState,
    amount: number,
    isCrit: boolean,
    poiseDamage: number,
  ): void {
    if (enemy.hp <= 0) return;
    enemy.hp = Math.max(0, enemy.hp - amount);
    const attacker = this.getEntity(sourceId);
    const roleMult = attacker?.kind.includes('sompong') ? 1.5 : 1.0;
    this.threatTable.addThreat(enemy.id, sourceId, amount, roleMult);

    this.frameEvents.push({
      seq: this.nextSeq(),
      tick: this.tickCount,
      type: isCrit ? 'combat.crit' : 'combat.hit',
      payload: { sourceId, targetId: enemy.id, amount, pos: { x: enemy.x, y: enemy.y } },
    });

    if (enemy.hp === 0) {
      this.tokenPool.releaseToken(enemy.id);
      this.threatTable.clearMob(enemy.id);
      this.frameEvents.push({
        seq: this.nextSeq(),
        tick: this.tickCount,
        type: 'combat.entity.defeated',
        payload: { entityId: enemy.id, kind: enemy.kind, isBoss: enemy.isBoss, killerId: sourceId },
      });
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
        this.statusSystem.apply(enemy, 'status.enemy.stunned', sourceId, this.tickCount);
      }
    }
  }

  private resolveTelegraphs(player: CombatEntityState, stats: CombatStats): void {
    const active: TelegraphInstance[] = [];
    for (const tel of this.telegraphs) {
      if (this.tickCount < tel.endsAtTick) {
        active.push(tel);
        continue;
      }
      const inside = this.isPointInsideTelegraph(player.x, player.y, tel);
      if (inside) {
        const res = computePlayerDamageTaken({
          rawDamage: tel.damage,
          stats,
          target: player,
          statusSystem: this.statusSystem,
          nowTick: this.tickCount,
        });
        if (res.dodgedByIframe) {
          this.adjustAlara(6);
          this.adjustUlt(12);
          this.frameEvents.push({
            seq: this.nextSeq(),
            tick: this.tickCount,
            type: 'combat.telegraph.end',
            payload: { telegraphId: tel.id, dodged: true, actorId: player.id },
          });
        } else {
          player.hp = Math.max(0, player.hp - res.finalDamage);
          this.adjustAlara(-8);
          if (tel.applyStatusId) {
            this.statusSystem.apply(player, tel.applyStatusId, tel.sourceId, this.tickCount, stats.flashResistPct);
          }
          this.frameEvents.push({
            seq: this.nextSeq(),
            tick: this.tickCount,
            type: 'combat.hit',
            payload: {
              sourceId: tel.sourceId,
              targetId: player.id,
              amount: res.finalDamage,
              blockedByTempShield: res.blockedByTempShield,
              pos: { x: player.x, y: player.y },
            },
          });
          this.frameEvents.push({
            seq: this.nextSeq(),
            tick: this.tickCount,
            type: 'combat.telegraph.end',
            payload: { telegraphId: tel.id, dodged: false, actorId: player.id },
          });
        }
      } else {
        this.adjustAlara(4);
        this.frameEvents.push({
          seq: this.nextSeq(),
          tick: this.tickCount,
          type: 'combat.telegraph.end',
          payload: { telegraphId: tel.id, dodged: true, actorId: player.id },
        });
      }
    }
    this.telegraphs = active;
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
      alaraFocus: this.alaraFocus,
      ultGauge: this.ultGauge,
      dashCharges: this.dashCharges,
      maxDashCharges: this.maxDashCharges,
      comboStep: this.comboStep,
      gcdEndsAtTick: this.gcdEndsAtTick,
      lockedTargetId: this.lockedTargetId,
      entities: this.entities.map((e) => ({ ...e, statuses: [...e.statuses] })),
      telegraphs: this.telegraphs.map((t) => ({ ...t })),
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
