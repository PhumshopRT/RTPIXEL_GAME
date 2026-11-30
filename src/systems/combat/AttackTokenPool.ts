/**
 * DOOM-inspired Attack Token Pool preventing simultaneous multi-mob burst stacking.
 * Leases concurrency slots to windups/attacks and releases on recovery, stun, or defeat.
 */
export class AttackTokenPool {
  private maxTokens: number;
  private readonly leases = new Map<string, { cost: number; expiresAtTick: number }>();

  constructor(maxTokens = 2) {
    this.maxTokens = Math.max(1, maxTokens);
  }

  setMaxTokens(maxTokens: number): void {
    this.maxTokens = Math.max(1, maxTokens);
  }

  getUsedTokens(nowTick: number): number {
    this.pruneExpired(nowTick);
    let total = 0;
    for (const lease of this.leases.values()) total += lease.cost;
    return total;
  }

  getMaxTokens(): number {
    return this.maxTokens;
  }

  requestToken(entityId: string, cost: number, nowTick: number, leaseTicks = 40): boolean {
    this.pruneExpired(nowTick);
    if (this.leases.has(entityId)) return true;
    const used = this.getUsedTokens(nowTick);
    // Allow boss cost-2 preemption against idle headroom, otherwise enforce strict cap
    if (used + cost > this.maxTokens) return false;
    this.leases.set(entityId, { cost, expiresAtTick: nowTick + leaseTicks });
    return true;
  }

  releaseToken(entityId: string): void {
    this.leases.delete(entityId);
  }

  pruneExpired(nowTick: number): void {
    for (const [id, lease] of this.leases.entries()) {
      if (nowTick >= lease.expiresAtTick) this.leases.delete(id);
    }
  }

  clear(): void {
    this.leases.clear();
  }
}
