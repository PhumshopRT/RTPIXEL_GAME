import effectsData from '../../data/effects.json';
import type { WalkGrid } from '../../core/GridPathfinder';
import { computeSkillDamage } from './ModifierAggregator';
import type { SeededRng } from './SeededRng';
import type { StatusSystem } from './StatusSystem';
import type { TargetingSystem } from './TargetingSystem';
import type { CombatEntityState, CombatEvent, CombatStats, EffectSpec } from './types';

const EFFECTS = effectsData as EffectSpec[];
const EFFECT_BY_ID = new Map<string, EffectSpec>(EFFECTS.map((e) => [e.id, e]));
const EFFECTS_BY_SKILL = new Map<string, EffectSpec[]>();
for (const eff of EFFECTS) {
  for (const sid of eff.skillIds) {
    const arr = EFFECTS_BY_SKILL.get(sid) ?? [];
    arr.push(eff);
    EFFECTS_BY_SKILL.set(sid, arr);
  }
}

export interface EffectExecContext {
  nowTick: number;
  caster: CombatEntityState;
  casterStats: CombatStats;
  aimAngleDeg: number;
  lockedTargetId: string | null;
  entities: CombatEntityState[];
  walkGrid?: WalkGrid;
  bounds?: { minX: number; maxX: number; minY: number; maxY: number };
  targeting: TargetingSystem;
  statusSystem: StatusSystem;
  rng: SeededRng;
  nextSeq: () => number;
  events: CombatEvent[];
  onAlaraDelta: (delta: number) => void;
  onUltDelta: (delta: number) => void;
  onDamageEnemy: (
    target: CombatEntityState,
    amount: number,
    isCrit: boolean,
    poiseDmg: number,
    spec: EffectSpec,
  ) => void;
  isAlaraPrecision: boolean;
}

/** Data-driven effect resolver & executor mapping all 27 Active Skills cleanly into EffectSpecs. */
export class EffectRegistry {
  getAllEffects(): readonly EffectSpec[] {
    return EFFECTS;
  }

  getEffect(effectId: string): EffectSpec | undefined {
    return EFFECT_BY_ID.get(effectId);
  }

  resolveSkillEffects(skillId: string): readonly EffectSpec[] {
    return EFFECTS_BY_SKILL.get(skillId) ?? [];
  }

  execute(ctx: EffectExecContext, spec: EffectSpec): { hitCount: number; targetPoint: { x: number; y: number } } {
    const rad = (ctx.aimAngleDeg * Math.PI) / 180;
    const endX = ctx.caster.x + Math.cos(rad) * spec.rangePx;
    const endY = ctx.caster.y + Math.sin(rad) * spec.rangePx;

    // 1. Dash / Mobility skill (e.g. common-swift-scrubs moves along WalkGrid without dealing bogus 44 DMG)
    if (spec.type === 'dash') {
      const steps = 6;
      const dist = Math.max(16, spec.power || spec.rangePx);
      let bestX = ctx.caster.x;
      let bestY = ctx.caster.y;
      const b = ctx.bounds ?? { minX: 16, maxX: 2048, minY: 16, maxY: 1024 };
      for (let i = 1; i <= steps; i++) {
        const cx = Math.max(b.minX, Math.min(b.maxX, ctx.caster.x + Math.cos(rad) * dist * (i / steps)));
        const cy = Math.max(b.minY, Math.min(b.maxY, ctx.caster.y + Math.sin(rad) * dist * (i / steps)));
        if (ctx.walkGrid) {
          const tx = Math.floor(cx / ctx.walkGrid.tileWidth);
          const ty = Math.floor(cy / ctx.walkGrid.tileHeight);
          if (tx < 0 || ty < 0 || tx >= ctx.walkGrid.width || ty >= ctx.walkGrid.height) break;
          if (ctx.walkGrid.blocked[ty * ctx.walkGrid.width + tx] === 1) break;
        }
        bestX = Math.round(cx);
        bestY = Math.round(cy);
      }
      ctx.caster.x = bestX;
      ctx.caster.y = bestY;
      ctx.caster.iframeUntilTick = Math.max(ctx.caster.iframeUntilTick, ctx.nowTick + 4); // 200ms dash grace
      this.applyStatuses(ctx, [ctx.caster], spec);
      ctx.events.push({
        seq: ctx.nextSeq(),
        tick: ctx.nowTick,
        type: 'combat.dash',
        payload: { actorId: ctx.caster.id, x: bestX, y: bestY, fromSkill: spec.id },
      });
      return { hitCount: 1, targetPoint: { x: bestX, y: bestY } };
    }

    const targets = ctx.targeting.resolveTargets({
      caster: ctx.caster,
      spec,
      aimAngleDeg: ctx.aimAngleDeg,
      lockedTargetId: ctx.lockedTargetId,
      entities: ctx.entities,
      grid: ctx.walkGrid,
    });

    // 2. Cleanse / Heal / Shield / Buff abilities
    if (spec.type === 'heal' || spec.type === 'shield' || spec.type === 'cleanse' || spec.type === 'buff') {
      const precisionMult = ctx.isAlaraPrecision ? 1.1 : 1.0;
      const amount = Math.round((spec.power + ctx.casterStats.potency * spec.potencyRatio) * precisionMult);

      for (const ally of targets) {
        if (spec.cleanseTags?.length) {
          const cleared = ctx.statusSystem.cleanse(ally, spec.cleanseTags);
          for (const statusId of cleared) {
            ctx.events.push({
              seq: ctx.nextSeq(),
              tick: ctx.nowTick,
              type: 'combat.status.removed',
              payload: { targetId: ally.id, statusId, reason: 'cleansed' },
            });
          }
          if (cleared.length > 0) ctx.onUltDelta(8);
        }

        if (spec.type === 'heal' || spec.type === 'cleanse' || spec.type === 'buff') {
          const restored = Math.min(ally.maxHp - ally.hp, amount);
          ally.hp = Math.min(ally.maxHp, ally.hp + amount);
          if (restored > 0) {
            ctx.events.push({
              seq: ctx.nextSeq(),
              tick: ctx.nowTick,
              type: 'combat.heal',
              payload: { sourceId: ctx.caster.id, targetId: ally.id, amount: restored },
            });
            ctx.onUltDelta(8);
          }
        }

        if (spec.type === 'shield') {
          ally.tempShield = Math.min(ally.maxHp, ally.tempShield + amount);
          ctx.events.push({
            seq: ctx.nextSeq(),
            tick: ctx.nowTick,
            type: 'combat.shield',
            payload: { sourceId: ctx.caster.id, targetId: ally.id, amount },
          });
        }
      }

      this.applyStatuses(ctx, targets, spec);
      ctx.onAlaraDelta(5);
      return { hitCount: targets.length, targetPoint: { x: ctx.caster.x, y: ctx.caster.y } };
    }

    // 3. Offensive / Reveal abilities (+ secondary heal on RT Bragg Convergence)
    let hitCount = 0;
    let firstTargetPoint = { x: endX, y: endY };

    // Chain projectile limit for MRI K-Space Pulse (up to 3 enemies)
    const effectiveTargets =
      spec.id === 'eff.mri.kspace_pulse'
        ? ctx.entities
            .filter(
              (e) =>
                e.team === 'enemy' && e.hp > 0 && Math.hypot(e.x - ctx.caster.x, e.y - ctx.caster.y) <= spec.rangePx,
            )
            .slice(0, 3)
        : targets;

    for (const enemy of effectiveTargets) {
      if (hitCount === 0) firstTargetPoint = { x: enemy.x, y: enemy.y };
      const wasStealthed = enemy.stealthed;
      if (spec.type === 'reveal' && wasStealthed) {
        enemy.stealthed = false;
        ctx.onUltDelta(10);
      }

      const dmgRes = computeSkillDamage({
        spec,
        casterStats: ctx.casterStats,
        caster: ctx.caster,
        target: enemy,
        statusSystem: ctx.statusSystem,
        rng: ctx.rng,
      });
      ctx.onDamageEnemy(enemy, dmgRes.damage, dmgRes.isCrit, spec.poiseDamage, spec);
      if (dmgRes.weaknessMult > 1) ctx.onUltDelta(6);
      hitCount += 1;
    }

    if (hitCount > 0) {
      this.applyStatuses(
        ctx,
        effectiveTargets.filter((e) => e.hp > 0),
        spec,
      );
      // Bragg Convergence & ALARA skills safely restore ally shield without harming OAR
      if (spec.id === 'eff.rt.bragg_convergence') {
        for (const ally of ctx.entities.filter((a) => a.team === ctx.caster.team && a.hp > 0 && !a.isOarNode)) {
          const healAmt = 32;
          ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
          ctx.events.push({
            seq: ctx.nextSeq(),
            tick: ctx.nowTick,
            type: 'combat.heal',
            payload: { sourceId: ctx.caster.id, targetId: ally.id, amount: healAmt },
          });
        }
      }
      if (spec.tags.includes('collimation')) ctx.onAlaraDelta(3);
    }

    // Dual-target self shield on defensive attack skills (e.g. mri-gauss-shield, mri-superconduct-nova)
    if (spec.applyStatusIds?.some((s) => s.startsWith('status.player.'))) {
      this.applyStatuses(ctx, [ctx.caster], spec);
    }

    return { hitCount, targetPoint: firstTargetPoint };
  }

  private applyStatuses(ctx: EffectExecContext, targets: CombatEntityState[], spec: EffectSpec): void {
    if (!spec.applyStatusIds?.length) return;
    for (const target of targets) {
      for (const statusId of spec.applyStatusIds) {
        const def = ctx.statusSystem.getDef(statusId);
        if (!def) continue;
        if (def.targetType === 'player' && target.team !== 'player') continue;
        if (def.targetType === 'enemy' && target.team !== 'enemy') continue;
        const applied = ctx.statusSystem.apply(
          target,
          statusId,
          ctx.caster.id,
          ctx.nowTick,
          ctx.casterStats.flashResistPct,
        );
        if (applied.applied) {
          ctx.events.push({
            seq: ctx.nextSeq(),
            tick: ctx.nowTick,
            type: 'combat.status.applied',
            payload: { targetId: target.id, statusId, durationMs: applied.durationMs, sourceId: ctx.caster.id },
          });
        }
      }
    }
  }
}
