import type { ActorIntent, CombatSnapshot, IActorController } from './types';

export type FellowAiRole = 'tank' | 'healer' | 'dps_hint';

/**
 * Pure-TS AI Fellow Controller implementing IActorController for:
 * - fellow.sompong (Tank): engages closest enemy & maintains frontline presence
 * - fellow.mali (Medic): follows near player & casts Calm Wave heal when player drops < 65% HP
 * - fellow.dr_keng (Sniper): dodges telegraphs & fires Collimator Beams from safe range
 */
export class AiFellowController implements IActorController {
  readonly kind = 'ai_fellow' as const;
  readonly actorId: string;
  readonly role: FellowAiRole;
  private seq = 0;
  private nextActionAtTick = 10;

  constructor(actorId: string, role: FellowAiRole) {
    this.actorId = actorId;
    this.role = role;
  }

  pollIntent(tick: number, simView: CombatSnapshot): ActorIntent | null {
    const self = simView.entities.find((e) => e.id === this.actorId && e.hp > 0);
    const player = simView.entities.find((e) => e.id === simView.playerId);
    if (!self || !player) return null;

    const enemies = simView.entities
      .filter((e) => e.team === 'enemy' && e.hp > 0 && !e.stealthed)
      .sort((a, b) => Math.hypot(a.x - self.x, a.y - self.y) - Math.hypot(b.x - self.x, b.y - self.y));
    const nearest = enemies[0];

    // 1. Dodge out of danger if standing inside any enemy telegraph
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

    // 2. Role action cadence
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

      if (nearest && Math.hypot(nearest.x - self.x, nearest.y - self.y) <= (this.role === 'tank' ? 85 : 195)) {
        this.nextActionAtTick = tick + (this.role === 'dps_hint' ? 28 : 42);
        const angle = (Math.atan2(nearest.y - self.y, nearest.x - self.x) * 180) / Math.PI;
        return {
          actorId: this.actorId,
          tick,
          clientSeq: ++this.seq,
          action: 'primary_attack',
          aimAngleDeg: angle,
          targetId: nearest.id,
        };
      }
    }

    // 3. Tactical formation movement
    if (this.role === 'tank' && nearest) {
      const d = Math.hypot(nearest.x - self.x, nearest.y - self.y);
      if (d > 38) {
        return {
          actorId: this.actorId,
          tick,
          clientSeq: ++this.seq,
          action: 'move',
          moveVec: { x: nearest.x - self.x, y: nearest.y - self.y },
        };
      }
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
  }
}
