import type { WalkGrid } from '../../core/GridPathfinder';
import type { CombatEntityState, EffectSpec } from './types';

function angleDiffDeg(a: number, b: number): number {
  let diff = ((((a - b + 180) % 360) + 360) % 360) - 180;
  if (diff < -180) diff += 360;
  return Math.abs(diff);
}

function pointToSegmentDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

/** Pure-TS geometry, LoS wall check, OAR exclusion filter, and touch aim-assist resolver. */
export class TargetingSystem {
  /** Checks tile line-of-sight using supercover grid stepping; returns true when no blocked tile intersects. */
  hasLineOfSight(ax: number, ay: number, bx: number, by: number, grid?: WalkGrid): boolean {
    if (!grid) return true;
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil((dist / Math.min(grid.tileWidth, grid.tileHeight)) * 2));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      const tx = Math.floor(px / grid.tileWidth);
      const ty = Math.floor(py / grid.tileHeight);
      if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height) return false;
      if (grid.blocked[ty * grid.width + tx] === 1) return false;
    }
    return true;
  }

  /** Optional touch/mobile auto-aim assist: snaps within +-22 degrees of locked/nearest hostiles in front. */
  resolveAimAngle(
    caster: CombatEntityState,
    requestedAngleDeg: number | undefined,
    lockedTargetId: string | null,
    entities: readonly CombatEntityState[],
    rangePx = 240,
  ): number {
    const baseAngle = requestedAngleDeg ?? caster.facingDeg;
    const enemies = entities.filter((e) => e.team === 'enemy' && e.hp > 0 && !e.stealthed && !e.phased);
    if (enemies.length === 0) return baseAngle;

    const locked = lockedTargetId ? enemies.find((e) => e.id === lockedTargetId) : undefined;
    const inRange = enemies.filter((e) => Math.hypot(e.x - caster.x, e.y - caster.y) <= rangePx);
    const inFront = inRange
      .filter((e) => {
        const deg = (Math.atan2(e.y - caster.y, e.x - caster.x) * 180) / Math.PI;
        return angleDiffDeg(baseAngle, deg) <= 75;
      })
      .sort((a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y));

    const nearestAny = inRange.sort(
      (a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y),
    )[0];

    const preferred =
      locked && Math.hypot(locked.x - caster.x, locked.y - caster.y) <= rangePx * 1.5
        ? locked
        : (inFront[0] ?? nearestAny);

    if (!preferred) return baseAngle;
    const angleToTarget = (Math.atan2(preferred.y - caster.y, preferred.x - caster.x) * 180) / Math.PI;
    if (requestedAngleDeg === undefined || angleDiffDeg(baseAngle, angleToTarget) <= 22) {
      return angleToTarget;
    }
    return baseAngle;
  }

  resolveTargets(params: {
    caster: CombatEntityState;
    spec: EffectSpec;
    aimAngleDeg: number;
    lockedTargetId: string | null;
    entities: readonly CombatEntityState[];
    grid?: WalkGrid;
  }): CombatEntityState[] {
    const { caster, spec, aimAngleDeg, lockedTargetId, entities, grid } = params;
    const isHelpful = spec.type === 'heal' || spec.type === 'shield' || spec.type === 'buff' || spec.type === 'cleanse';

    if (spec.targeting === 'self') {
      if (spec.shape.kind === 'single') return [caster];
      if (isHelpful && spec.tags.includes('shield') && spec.id === 'eff.rt.tungsten_wall') return [caster];
    }

    if (isHelpful && spec.targeting === 'party') {
      return entities.filter(
        (e) =>
          e.team === caster.team &&
          e.hp > 0 &&
          !e.isOarNode &&
          Math.hypot(e.x - caster.x, e.y - caster.y) <= Math.max(spec.rangePx, spec.shape.radiusPx ?? 160),
      );
    }

    // Hostile target pool strictly excludes same-team allies & protected OAR structures
    const candidates = entities.filter((e) => {
      if (e.hp <= 0) return false;
      if (e.team === caster.team) return false;
      if (spec.excludeAlliesAndOar && (e.team === 'player' || e.isOarNode)) return false;
      if (e.isOarNode && caster.team === 'player') return false;
      return true;
    });

    if (spec.targeting === 'single') {
      const targetable = candidates.filter((e) => !e.phased && !e.stealthed);
      const locked = lockedTargetId ? targetable.find((e) => e.id === lockedTargetId) : undefined;
      const chosen =
        locked &&
        Math.hypot(locked.x - caster.x, locked.y - caster.y) <= spec.rangePx &&
        this.hasLineOfSight(caster.x, caster.y, locked.x, locked.y, grid)
          ? locked
          : targetable
              .filter(
                (e) =>
                  Math.hypot(e.x - caster.x, e.y - caster.y) <= spec.rangePx &&
                  this.hasLineOfSight(caster.x, caster.y, e.x, e.y, grid),
              )
              .sort(
                (a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y),
              )[0];
      return chosen ? [chosen] : [];
    }

    if (spec.targeting === 'cone' || spec.shape.kind === 'cone') {
      const halfCone = (spec.shape.angleDeg ?? 90) / 2;
      const r = spec.shape.radiusPx ?? spec.rangePx;
      return candidates.filter((e) => {
        const d = Math.hypot(e.x - caster.x, e.y - caster.y);
        if (d > r + e.radiusPx) return false;
        const deg = (Math.atan2(e.y - caster.y, e.x - caster.x) * 180) / Math.PI;
        return angleDiffDeg(aimAngleDeg, deg) <= halfCone && this.hasLineOfSight(caster.x, caster.y, e.x, e.y, grid);
      });
    }

    if (spec.targeting === 'line' || spec.shape.kind === 'line') {
      const rad = (aimAngleDeg * Math.PI) / 180;
      const ex = caster.x + Math.cos(rad) * spec.rangePx;
      const ey = caster.y + Math.sin(rad) * spec.rangePx;
      const halfW = (spec.shape.widthPx ?? 18) / 2;
      const hits = candidates
        .filter((e) => {
          const segDist = pointToSegmentDist(e.x, e.y, caster.x, caster.y, ex, ey);
          return segDist <= halfW + e.radiusPx && this.hasLineOfSight(caster.x, caster.y, e.x, e.y, grid);
        })
        .sort((a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y));
      if (hits.length === 0) return [];
      return spec.tags.includes('pierce') ? hits : [hits[0]];
    }

    // Circle / ground / reveal AoE
    const r = spec.shape.radiusPx ?? spec.rangePx;
    return candidates.filter((e) => {
      const d = Math.hypot(e.x - caster.x, e.y - caster.y);
      return d <= r + e.radiusPx && (spec.type === 'reveal' || this.hasLineOfSight(caster.x, caster.y, e.x, e.y, grid));
    });
  }

  cycleManualTarget(
    currentTargetId: string | null,
    entities: readonly CombatEntityState[],
    direction: 1 | -1 = 1,
  ): string | null {
    const living = entities
      .filter((e) => e.team === 'enemy' && e.hp > 0 && !e.stealthed && !e.phased)
      .sort((a, b) => a.id.localeCompare(b.id));
    if (living.length === 0) return null;
    const idx = living.findIndex((e) => e.id === currentTargetId);
    if (idx === -1) return direction >= 0 ? living[0].id : living[living.length - 1].id;
    const nextIdx = (idx + direction + living.length) % living.length;
    return living[nextIdx].id;
  }

  /** Auto-retargets at 1.5x active range when locked target dies, phases/stealths, or moves out of bounds. */
  resolveAutoRetarget(
    caster: CombatEntityState,
    lockedTargetId: string | null,
    entities: readonly CombatEntityState[],
    baseRangePx = 200,
  ): string | null {
    if (!lockedTargetId) return null;
    const maxDist = baseRangePx * 1.5;
    const living = entities.filter((e) => e.team === 'enemy' && e.hp > 0 && !e.stealthed && !e.phased);
    const current = living.find((e) => e.id === lockedTargetId);
    if (current && Math.hypot(current.x - caster.x, current.y - caster.y) <= maxDist) {
      return current.id;
    }
    const nearest = living
      .filter((e) => Math.hypot(e.x - caster.x, e.y - caster.y) <= maxDist)
      .sort((a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y))[0];
    return nearest?.id ?? null;
  }
}
