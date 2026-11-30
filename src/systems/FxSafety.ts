/**
 * Pure TypeScript photosensitive accessibility & FX safety logic (WCAG 2.3.1 Three Flashes or Below).
 * Keeps total flashes strictly <= 3 within any rolling 1,000 ms window and caps alpha under Reduced Motion.
 */
export class FlashGovernor {
  private readonly maxFlashesPerSec: number;
  private readonly windowMs: number;
  private timestamps: number[] = [];

  constructor(maxFlashesPerSec = 3, windowMs = 1000) {
    this.maxFlashesPerSec = Math.max(1, maxFlashesPerSec);
    this.windowMs = Math.max(250, windowMs);
  }

  /** Returns true if a flash at `nowMs` stays within the WCAG <= 3/sec threshold; records it when allowed. */
  tryAcquireFlash(nowMs: number): boolean {
    this.timestamps = this.timestamps.filter((t) => nowMs - t < this.windowMs);
    if (this.timestamps.length >= this.maxFlashesPerSec) {
      return false;
    }
    this.timestamps.push(nowMs);
    return true;
  }

  /** Clears tracked flash history (e.g. scene reset). */
  reset(): void {
    this.timestamps = [];
  }

  getRecentFlashCount(nowMs: number): number {
    return this.timestamps.filter((t) => nowMs - t < this.windowMs).length;
  }
}

/** Resolves safe flash overlay alpha & duration respecting Reduced Motion mode. */
export function resolveSafeFlashParams(
  requestedAlpha: number,
  requestedDurationMs: number,
  reducedMotion: boolean,
): { alpha: number; durationMs: number } {
  const clamped = Math.max(0, Math.min(0.85, requestedAlpha));
  if (!reducedMotion) {
    return { alpha: clamped, durationMs: requestedDurationMs };
  }
  return {
    alpha: Math.min(0.18, clamped * 0.25),
    durationMs: Math.min(220, requestedDurationMs),
  };
}

/** Shared cross-scene flash governor enforcing <=3 screen flashes per rolling 1000ms globally. */
export const globalFlashGovernor = new FlashGovernor(3, 1000);

/** Prevents noisy duplicate FX playback for identical fxId within `dedupeMs`. */
export function shouldDedupeFx(
  lastPlayedMap: Map<string, number>,
  key: string,
  dedupeMs: number,
  nowMs: number,
): boolean {
  const prev = lastPlayedMap.get(key) ?? -Infinity;
  if (nowMs - prev < dedupeMs) return true;
  lastPlayedMap.set(key, nowMs);
  return false;
}
