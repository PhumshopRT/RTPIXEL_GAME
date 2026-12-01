import type { ActorIntent, CombatEntityState, CombatSnapshot, IActorController } from './types';

export type FellowAiRole = 'tank' | 'healer' | 'dps_hint';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/** InverseLerp mapped 0..1: returns 1 at `bestVal`, 0 at `worstVal`. */
export function inverseLerp01(value: number, worstVal: number, bestVal: number): number {
  const span = bestVal - worstVal;
  if (Math.abs(span) < 1e-6) return value >= bestVal ? 1 : 0;
  return clamp01((value - worstVal) / span);
}

/** Multiplicative utility compensation (prevents extra considerations dragging scores to 0 while keeping 0 as veto). */
export function compensateUtility(product: number, factorCount: number): number {
  if (product <= 0 || factorCount <= 1) return clamp01(product);
  const modFactor = 1 - 1 / factorCount;
  const makeupValue = (1 - product) * modFactor;
  return clamp01(product + makeupValue * product);
}

/**
 * Pure-TS Utility-scored AI Fellow Controller (ai-behavior-trees-utility-ai):
 * - Blackboard snapshot + normalized 0..1 response curves + 0.05 target-inertia hysteresis
 * - fellow.sompong (Tank): engages highest-threat frontline enemy & maintains frontline presence
 * - fellow.mali (Medic): casts Calm Wave heal when player < 65% HP, fires support shots otherwise
 * - fellow.dr_keng (Sniper): prioritizes Revealed/Pylon/Boss targets, kites enemies closer than 68px
 */
export class AiFellowController implements IActorController {
  readonly kind = 'ai_fellow' as const;
  readonly actorId: string;
  readonly role: FellowAiRole;
  private seq = 0;
  private nextActionAtTick = 10;
  private lastTargetId: string | null = null;

  constructor(actorId: string, role: FellowAiRole) {
    this.actorId = actorId;
    this.role = role;
  }

  private scoreTarget(self: CombatEntityState, player: CombatEntityState, enemy: CombatEntityState): number {
    const dist = Math.hypot(enemy.x - self.x, enemy.y - self.y);
    const maxRange = this.role === 'tank' ? 240 : 300;
    const dist01 = inverseLerp01(dist, maxRange, 28);
    const lowHpBonus = 0.65 + 0.35 * inverseLerp01(enemy.hp / Math.max(1, enemy.maxHp), 1, 0.15);

    let tactical01 = 0.55;
    if (this.role === 'tank') {
      const distToPlayer = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      tactical01 = 0.45 + 0.55 * inverseLerp01(distToPlayer, 180, 24);
    } else if (this.role === 'dps_hint') {
      const isRevealed = enemy.statuses.some((s) => s.statusId.includes('reveal'));
      const isPylon = enemy.kind.includes('pylon');
      tactical01 = isPylon ? 1.0 : isRevealed ? 0.92 : enemy.isBoss ? 0.8 : 0.55;
    }

    const base = compensateUtility(dist01 * lowHpBonus * tactical01, 3);
    // 0.05 hysteresis inertia prevents flip-flopping targets between adjacent ticks
    return base + (enemy.id === this.lastTargetId ? 0.05 : 0);
  }

  private pickUtilityTarget(
    self: CombatEntityState,
    player: CombatEntityState,
    enemies: CombatEntityState[],
  ): CombatEntityState | undefined {
    let best: CombatEntityState | undefined;
    let bestScore = -1;
    for (const enemy of enemies) {
      const score = this.scoreTarget(self, player, enemy);
      if (score > bestScore) {
        bestScore = score;
        best = enemy;
      }
    }
    if (best) this.lastTargetId = best.id;
    return best;
  }

  pollIntent(tick: number, simView: CombatSnapshot): ActorIntent | null {
    const self = simView.entities.find((e) => e.id === this.actorId && e.hp > 0);
    const player = simView.entities.find((e) => e.id === simView.playerId);
    if (!self || !player) return null;

    const enemies = simView.entities.filter((e) => e.team === 'enemy' && e.hp > 0 && !e.stealthed);
    const bestTarget = this.pickUtilityTarget(self, player, enemies);
    const nearest =
      enemies.length === 0
        ? undefined
        : enemies.reduce((a, b) =>
            Math.hypot(a.x - self.x, a.y - self.y) <= Math.hypot(b.x - self.x, b.y - self.y) ? a : b,
          );

    // 1. Reactive Dodge: move out if standing inside any active enemy telegraph
    const danger = simView.telegraphs.find((t) => Math.hypot(self.x - t.x, self.y - t.y) <= t.radiusOrLengthPx + 10);
    if (danger) {
      const dx = self.x - danger.x || 1;
      const dy = self.y - danger.y;
      return {
        actorId: this.actorId,
        tick,
        clientSeq: ++this.seq,
        action: 'move',
        moveVec: { x: dx, y: dy },
      };
    }

    // 2. Role utility action decision
    if (tick >= this.nextActionAtTick) {
      if (this.role === 'healer' && player.hp / Math.max(1, player.maxHp) < 0.65) {
        this.nextActionAtTick = tick + 120; // 6s internal heal CD
        return {
          actorId: this.actorId,
          tick,
          clientSeq: ++this.seq,
          action: 'skill_slot',
          skillId: 'pc-calm-breath',
        };
      }

      const engageTarget = bestTarget ?? nearest;
      const attackRange = this.role === 'tank' ? 85 : 195;
      if (engageTarget && Math.hypot(engageTarget.x - self.x, engageTarget.y - self.y) <= attackRange) {
        this.nextActionAtTick = tick + (this.role === 'dps_hint' ? 26 : this.role === 'healer' ? 38 : 40);
        const angle = (Math.atan2(engageTarget.y - self.y, engageTarget.x - self.x) * 180) / Math.PI;
        return {
          actorId: this.actorId,
          tick,
          clientSeq: ++this.seq,
          action: 'primary_attack',
          aimAngleDeg: angle,
          targetId: engageTarget.id,
        };
      }
    }

    // 3. Tactical positioning / sniper kiting
    if (this.role === 'tank' && bestTarget) {
      const d = Math.hypot(bestTarget.x - self.x, bestTarget.y - self.y);
      if (d > 38) {
        return {
          actorId: this.actorId,
          tick,
          clientSeq: ++this.seq,
          action: 'move',
          moveVec: { x: bestTarget.x - self.x, y: bestTarget.y - self.y },
        };
      }
    } else if (this.role === 'dps_hint' && nearest && Math.hypot(nearest.x - self.x, nearest.y - self.y) < 68) {
      // Sniper kiting away from melee threat while staying near player
      const awayX = self.x - nearest.x;
      const awayY = self.y - nearest.y;
      return {
        actorId: this.actorId,
        tick,
        clientSeq: ++this.seq,
        action: 'move',
        moveVec: { x: awayX || 1, y: awayY },
      };
    } else {
      const anchorX = player.x + (this.role === 'healer' ? -26 : -38);
      const anchorY = player.y + (this.role === 'healer' ? 14 : -14);
      if (Math.hypot(anchorX - self.x, anchorY - self.y) > 12) {
        return {
          actorId: this.actorId,
          tick,
          clientSeq: ++this.seq,
          action: 'move',
          moveVec: { x: anchorX - self.x, y: anchorY - self.y },
        };
      }
    }

    return null;
  }

  dispose(): void {
    this.nextActionAtTick = 10;
    this.lastTargetId = null;
  }
}
