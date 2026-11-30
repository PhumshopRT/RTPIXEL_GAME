import statusesData from '../../data/statuses.json';
import type { ActiveStatusInstance, CombatEntityState, CombatEvent, StatusDef } from './types';

export const FIXED_TICK_MS = 50; // 20 Hz simulation
const CC_DR_WINDOW_TICKS = Math.round(10000 / FIXED_TICK_MS); // 10s DR window
const CC_DR_DECAY_TICKS = Math.round(8000 / FIXED_TICK_MS); // 8s reset after last expiry

type CcCategory = 'stun' | 'slow' | 'knockback';

interface DrRecord {
  count: number;
  lastAppliedTick: number;
}

const STATUS_DEFS = new Map<string, StatusDef>((statusesData as StatusDef[]).map((s) => [s.id, s]));

/** Pure-TS status lifecycle, stacking, clean-tag cleansing, and 10s CC Diminishing Returns manager. */
export class StatusSystem {
  private readonly drMap = new Map<string, Partial<Record<CcCategory, DrRecord>>>();

  getDef(statusId: string): StatusDef | undefined {
    return STATUS_DEFS.get(statusId);
  }

  getAllDefs(): readonly StatusDef[] {
    return statusesData as StatusDef[];
  }

  reset(): void {
    this.drMap.clear();
  }

  private resolveCcCategory(def: StatusDef): CcCategory | null {
    if (def.cleanseTag === 'stun' || def.locksMovement) return 'stun';
    if ((def.statMods?.moveSpeedPct ?? 0) < 0) return 'slow';
    return null;
  }

  apply(
    target: CombatEntityState,
    statusId: string,
    sourceId: string,
    nowTick: number,
    flashResistPct = 0,
    overrideDurationMs?: number,
  ): { applied: boolean; reason?: 'unknown' | 'immune' | 'dr_immune'; durationMs?: number } {
    const def = this.getDef(statusId);
    if (!def) return { applied: false, reason: 'unknown' };

    if (
      target.statusImmunities.includes(statusId) ||
      (def.cleanseTag && target.statusImmunities.includes(def.cleanseTag))
    ) {
      return { applied: false, reason: 'immune' };
    }

    // Active Quench Aegis grants stun immunity while active
    if (def.cleanseTag === 'stun' && target.statuses.some((s) => s.statusId === 'status.player.quench_aegis')) {
      return { applied: false, reason: 'immune' };
    }

    let durationMs = overrideDurationMs ?? def.durationMs;
    if (def.cleanseTag === 'blind' && flashResistPct > 0) {
      durationMs = Math.max(400, Math.round(durationMs * (1 - Math.min(0.6, flashResistPct / 100))));
    }

    // Enforce 10s CC Diminishing Returns (100% -> 50% -> 25% -> Immune)
    const ccCat = this.resolveCcCategory(def);
    if (ccCat) {
      const entityDr = this.drMap.get(target.id) ?? {};
      const prev = entityDr[ccCat];
      let nextCount = 1;
      if (prev) {
        const withinWindow = nowTick - prev.lastAppliedTick <= CC_DR_WINDOW_TICKS;
        const pastReset = nowTick - prev.lastAppliedTick > CC_DR_DECAY_TICKS + Math.ceil(durationMs / FIXED_TICK_MS);
        if (withinWindow && !pastReset) {
          nextCount = prev.count + 1;
        }
      }
      if (nextCount >= 4) {
        return { applied: false, reason: 'dr_immune' };
      }
      const drMult = nextCount === 1 ? 1 : nextCount === 2 ? 0.5 : 0.25;
      durationMs = Math.max(250, Math.round(durationMs * drMult));
      entityDr[ccCat] = { count: nextCount, lastAppliedTick: nowTick };
      this.drMap.set(target.id, entityDr);
    }

    const durTicks = Math.max(1, Math.ceil(durationMs / FIXED_TICK_MS));
    const existingIdx = target.statuses.findIndex((s) => s.statusId === statusId);
    const tickIntervalTicks = def.tickIntervalMs ? Math.max(1, Math.round(def.tickIntervalMs / FIXED_TICK_MS)) : 0;

    if (existingIdx >= 0) {
      const existing = target.statuses[existingIdx];
      if (def.stackPolicy === 'refresh') {
        existing.expiresAtTick = nowTick + durTicks;
        existing.appliedAtTick = nowTick;
      } else if (def.stackPolicy === 'replace') {
        target.statuses[existingIdx] = {
          statusId,
          sourceId,
          stacks: 1,
          appliedAtTick: nowTick,
          expiresAtTick: nowTick + durTicks,
          nextTickAtTick: tickIntervalTicks > 0 ? nowTick + tickIntervalTicks : Number.MAX_SAFE_INTEGER,
        };
      } else {
        existing.stacks = Math.min(def.maxStacks, existing.stacks + 1);
        existing.expiresAtTick = nowTick + durTicks;
      }
    } else {
      const inst: ActiveStatusInstance = {
        statusId,
        sourceId,
        stacks: 1,
        appliedAtTick: nowTick,
        expiresAtTick: nowTick + durTicks,
        nextTickAtTick: tickIntervalTicks > 0 ? nowTick + tickIntervalTicks : Number.MAX_SAFE_INTEGER,
      };
      target.statuses.push(inst);
    }

    if (def.locksMovement || def.locksSkills) {
      target.stunnedUntilTick = Math.max(target.stunnedUntilTick, nowTick + durTicks);
    }
    if (statusId === 'status.enemy.exposed_stealth') {
      target.stealthed = false;
      target.exposedUntilTick = Math.max(target.exposedUntilTick, nowTick + durTicks);
    }

    return { applied: true, durationMs };
  }

  cleanse(target: CombatEntityState, tags: readonly string[]): string[] {
    if (tags.length === 0) return [];
    const removed: string[] = [];
    target.statuses = target.statuses.filter((inst) => {
      const def = this.getDef(inst.statusId);
      if (def && def.polarity === 'debuff' && def.cleanseTag && tags.includes(def.cleanseTag)) {
        removed.push(inst.statusId);
        if (def.locksMovement || def.locksSkills) {
          target.stunnedUntilTick = 0;
        }
        return false;
      }
      return true;
    });
    return removed;
  }

  tickEntity(entity: CombatEntityState, nowTick: number, events: CombatEvent[], nextSeq: () => number): void {
    const remaining: ActiveStatusInstance[] = [];
    for (const inst of entity.statuses) {
      const def = this.getDef(inst.statusId);
      if (!def) continue;

      if (def.tickIntervalMs && def.tickValue && nowTick >= inst.nextTickAtTick && entity.hp > 0) {
        const delta = def.tickValue * inst.stacks;
        if (delta > 0) {
          const healed = Math.min(entity.maxHp - entity.hp, delta);
          entity.hp = Math.min(entity.maxHp, entity.hp + delta);
          if (healed > 0) {
            events.push({
              seq: nextSeq(),
              tick: nowTick,
              type: 'combat.heal',
              payload: { targetId: entity.id, amount: healed, statusId: inst.statusId },
            });
          }
        } else if (delta < 0 && nowTick > entity.iframeUntilTick) {
          const dmg = Math.abs(delta);
          entity.hp = Math.max(0, entity.hp - dmg);
          events.push({
            seq: nextSeq(),
            tick: nowTick,
            type: 'combat.hit',
            payload: {
              sourceId: inst.sourceId,
              targetId: entity.id,
              amount: dmg,
              isDot: true,
              statusId: inst.statusId,
            },
          });
        }
        inst.nextTickAtTick = nowTick + Math.max(1, Math.round(def.tickIntervalMs / FIXED_TICK_MS));
      }

      if (nowTick >= inst.expiresAtTick) {
        events.push({
          seq: nextSeq(),
          tick: nowTick,
          type: 'combat.status.removed',
          payload: { targetId: entity.id, statusId: inst.statusId, reason: 'expired' },
        });
      } else {
        remaining.push(inst);
      }
    }
    entity.statuses = remaining;
    if (entity.stunnedUntilTick > 0 && nowTick >= entity.stunnedUntilTick) {
      entity.stunnedUntilTick = 0;
    }
  }

  getAggregatedMods(entity: CombatEntityState): {
    moveSpeedPct: number;
    damageTakenMult: number;
    damageDealtMult: number;
    cooldownRateMult: number;
    locked: boolean;
  } {
    let moveSpeedPct = 0;
    let damageTakenMult = 1;
    let damageDealtMult = 1;
    let cooldownRateMult = 1;
    let locked = false;

    for (const inst of entity.statuses) {
      const def = this.getDef(inst.statusId);
      if (!def) continue;
      if (def.locksMovement || def.locksSkills) locked = true;
      if (def.statMods?.moveSpeedPct) moveSpeedPct += def.statMods.moveSpeedPct * inst.stacks;
      if (def.statMods?.damageTakenMult) damageTakenMult *= Math.pow(def.statMods.damageTakenMult, inst.stacks);
      if (def.statMods?.damageDealtMult) damageDealtMult *= Math.pow(def.statMods.damageDealtMult, inst.stacks);
      if (def.statMods?.cooldownRateMult) cooldownRateMult *= def.statMods.cooldownRateMult;
    }

    return { moveSpeedPct, damageTakenMult, damageDealtMult, cooldownRateMult, locked };
  }
}
