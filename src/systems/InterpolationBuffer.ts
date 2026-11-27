import type { PlayerPresence } from '../game/network/contracts';

export const SERVER_TICK_HZ = 20;
export const SERVER_TICK_MS = 1000 / SERVER_TICK_HZ; // 50ms
export const INTERP_DELAY_MS = 100;
export const RECONCILE_SNAP_PX = 32;

/**
 * Deterministic 20Hz -> 100ms Entity Interpolation Buffer & Pixel-Snapping Reconciliation (`NEXT_MULTIPLAYER.md` §4).
 * Rounds coordinates cleanly via Math.round so pixel-art chibis never shimmer on sub-pixels.
 */
export class InterpolationBuffer {
  private readonly buffers = new Map<string, PlayerPresence[]>();

  pushSnapshot(snapshot: PlayerPresence): void {
    let list = this.buffers.get(snapshot.playerId);
    if (!list) {
      list = [];
      this.buffers.set(snapshot.playerId, list);
    }
    list.push({ ...snapshot });
    list.sort((a, b) => a.updatedAt - b.updatedAt);
    if (list.length > 24) list.splice(0, list.length - 24);
  }

  sample(
    playerId: string,
    renderNowMs: number,
  ): { x: number; y: number; facing: PlayerPresence['facing']; animation: PlayerPresence['animation'] } | null {
    const list = this.buffers.get(playerId);
    if (!list || list.length === 0) return null;

    const targetTime = renderNowMs - INTERP_DELAY_MS;
    if (targetTime <= list[0].updatedAt) {
      const s = list[0];
      return { x: Math.round(s.x), y: Math.round(s.y), facing: s.facing, animation: s.animation };
    }
    const last = list[list.length - 1];
    if (targetTime >= last.updatedAt) {
      return { x: Math.round(last.x), y: Math.round(last.y), facing: last.facing, animation: last.animation };
    }

    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i];
      const b = list[i + 1];
      if (a.updatedAt <= targetTime && targetTime <= b.updatedAt) {
        const span = Math.max(1, b.updatedAt - a.updatedAt);
        const alpha = (targetTime - a.updatedAt) / span;
        return {
          x: Math.round(a.x + (b.x - a.x) * alpha),
          y: Math.round(a.y + (b.y - a.y) * alpha),
          facing: alpha >= 0.5 ? b.facing : a.facing,
          animation: b.animation,
        };
      }
    }
    return { x: Math.round(last.x), y: Math.round(last.y), facing: last.facing, animation: last.animation };
  }

  /** Light reconciliation: ignores jitter <= 32px, smoothly snaps if authoritative state drifts > 32px. */
  reconcileLocal(
    predicted: { x: number; y: number },
    authoritative: { x: number; y: number },
  ): { x: number; y: number; snapped: boolean } {
    const dist = Math.hypot(authoritative.x - predicted.x, authoritative.y - predicted.y);
    if (dist > RECONCILE_SNAP_PX) {
      return { x: Math.round(authoritative.x), y: Math.round(authoritative.y), snapped: true };
    }
    return { x: Math.round(predicted.x), y: Math.round(predicted.y), snapped: false };
  }

  clear(): void {
    this.buffers.clear();
  }
}
