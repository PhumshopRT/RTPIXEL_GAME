import type { CombatEntityState } from './types';

const HYSTERESIS_MULT = 1.15; // Switch target only when challenger exceeds active target threat by >=15%

/** Per-enemy Threat / Aggro table with 15% switch hysteresis to avoid aggro ping-pong. */
export class ThreatTable {
  private readonly threatByMob = new Map<string, Map<string, number>>();
  private readonly currentTargetByMob = new Map<string, string>();

  addThreat(mobId: string, sourceId: string, amount: number, roleMult = 1): void {
    if (amount <= 0) return;
    let map = this.threatByMob.get(mobId);
    if (!map) {
      map = new Map<string, number>();
      this.threatByMob.set(mobId, map);
    }
    map.set(sourceId, (map.get(sourceId) ?? 0) + amount * roleMult);
  }

  seedInitialThreat(mobId: string, allies: readonly CombatEntityState[]): void {
    for (const ally of allies) {
      if (ally.team !== 'player' || ally.hp <= 0 || ally.isOarNode) continue;
      const mult = ally.kind === 'fellow.sompong' ? 1.5 : 1.0;
      this.addThreat(mobId, ally.id, 10, mult);
    }
  }

  selectTarget(mob: CombatEntityState, entities: readonly CombatEntityState[]): CombatEntityState | null {
    const livingAllies = entities.filter((e) => e.team === 'player' && e.hp > 0 && !e.isOarNode);
    if (livingAllies.length === 0) return null;

    let map = this.threatByMob.get(mob.id);
    if (!map || map.size === 0) {
      this.seedInitialThreat(mob.id, livingAllies);
      map = this.threatByMob.get(mob.id)!;
    }

    const activeId = this.currentTargetByMob.get(mob.id);
    const activeTarget = activeId ? livingAllies.find((a) => a.id === activeId) : undefined;
    const activeThreat = activeTarget ? (map.get(activeTarget.id) ?? 0) : 0;

    let best = activeTarget ?? null;
    let bestThreat = activeThreat;

    for (const candidate of livingAllies) {
      const score = map.get(candidate.id) ?? 0;
      if (!best) {
        best = candidate;
        bestThreat = score;
        continue;
      }
      if (candidate.id !== best.id && score >= bestThreat * HYSTERESIS_MULT && score > 0) {
        best = candidate;
        bestThreat = score;
      }
    }

    if (!best) {
      // Fallback nearest
      best = [...livingAllies].sort(
        (a, b) => Math.hypot(a.x - mob.x, a.y - mob.y) - Math.hypot(b.x - mob.x, b.y - mob.y),
      )[0];
    }

    if (best) this.currentTargetByMob.set(mob.id, best.id);
    return best;
  }

  getThreatSnapshot(mobId: string): { currentTargetId: string | null; topThreat: number } {
    const tid = this.currentTargetByMob.get(mobId) ?? null;
    const score = tid ? (this.threatByMob.get(mobId)?.get(tid) ?? 0) : 0;
    return { currentTargetId: tid, topThreat: Math.round(score) };
  }

  clearMob(mobId: string): void {
    this.threatByMob.delete(mobId);
    this.currentTargetByMob.delete(mobId);
  }
}
