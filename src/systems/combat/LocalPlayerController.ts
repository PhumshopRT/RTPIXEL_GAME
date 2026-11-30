import type { ActorActionType, ActorIntent, CombatSnapshot, IActorController } from './types';

/** Local human input queue translating keyboard/mouse/touch commands into deterministic ActorIntents. */
export class LocalPlayerController implements IActorController {
  readonly kind = 'local' as const;
  readonly actorId: string;
  private seq = 0;
  private queuedActions: ActorIntent[] = [];
  private currentMoveVec = { x: 0, y: 0 };
  private currentAimAngleDeg?: number;

  constructor(actorId = 'player') {
    this.actorId = actorId;
  }

  setMovement(x: number, y: number): void {
    this.currentMoveVec = { x, y };
    if (x !== 0 || y !== 0) {
      this.currentAimAngleDeg = (Math.atan2(y, x) * 180) / Math.PI;
    }
  }

  queueAction(
    action: Exclude<ActorActionType, 'move'>,
    opts: { slotIndex?: number; skillId?: string; aimAngleDeg?: number; targetId?: string; direction?: 1 | -1 } = {},
  ): ActorIntent {
    const intent: ActorIntent = {
      actorId: this.actorId,
      clientSeq: ++this.seq,
      action,
      aimAngleDeg: opts.aimAngleDeg ?? this.currentAimAngleDeg,
      slotIndex: opts.slotIndex,
      skillId: opts.skillId,
      targetId: opts.targetId,
      direction: opts.direction,
    };
    this.queuedActions.push(intent);
    return intent;
  }

  pollQueuedActions(tick: number): ActorIntent[] {
    if (this.queuedActions.length === 0) return [];
    const out = this.queuedActions.slice(0, 8).map((next) => ({ ...next, tick }));
    this.queuedActions.splice(0, out.length);
    return out;
  }

  pollIntent(tick: number, _simView: CombatSnapshot): ActorIntent | null {
    if (this.queuedActions.length > 0) {
      const next = this.queuedActions.shift()!;
      return { ...next, tick };
    }
    if (this.currentMoveVec.x !== 0 || this.currentMoveVec.y !== 0) {
      return {
        actorId: this.actorId,
        tick,
        clientSeq: ++this.seq,
        action: 'move',
        moveVec: { ...this.currentMoveVec },
        aimAngleDeg: this.currentAimAngleDeg,
      };
    }
    return null;
  }

  dispose(): void {
    this.queuedActions = [];
    this.currentMoveVec = { x: 0, y: 0 };
  }
}
