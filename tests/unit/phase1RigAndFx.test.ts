import { describe, expect, it } from 'vitest';
import { FlashGovernor, resolveSafeFlashParams } from '../../src/systems/FxSafety';
import { clampJointDeg, quantizeDeg, resolvePatientPose, solveTwoBoneIk } from '../../src/systems/PoseRigMath';

describe('Phase 1 FxSafety (WCAG 2.3.1) & 14-Joint PoseRigMath', () => {
  it('enforces WCAG 2.3.1 max 3 flashes per rolling 1000ms window', () => {
    const gov = new FlashGovernor(3, 1000);
    expect(gov.tryAcquireFlash(100)).toBe(true);
    expect(gov.tryAcquireFlash(300)).toBe(true);
    expect(gov.tryAcquireFlash(600)).toBe(true);
    // 4th flash inside 1000ms must be blocked
    expect(gov.tryAcquireFlash(900)).toBe(false);
    // Once first flash leaves 1000ms window, another flash is allowed cleanly
    expect(gov.tryAcquireFlash(1150)).toBe(true);
  });

  it('caps flash alpha & duration under Reduced Motion', () => {
    expect(resolveSafeFlashParams(0.75, 340, false)).toEqual({ alpha: 0.75, durationMs: 340 });
    const safe = resolveSafeFlashParams(0.75, 340, true);
    expect(safe.alpha).toBeLessThanOrEqual(0.18);
    expect(safe.durationMs).toBeLessThanOrEqual(220);
  });

  it('clamps joints to anatomical ROM and solves 2-bone arm IK without NaN', () => {
    expect(clampJointDeg('spine_lumbar', 90)).toBe(15);
    expect(clampJointDeg('head_skull', -80)).toBe(-30);
    expect(quantizeDeg(7, 5)).toBe(5);
    expect(quantizeDeg(7, 2)).toBe(8);

    const ik = solveTwoBoneIk({ x: -8, y: -27 }, { x: -12, y: -18 }, 7, 7, 1);
    expect(Number.isFinite(ik.shoulderAngleDeg)).toBe(true);
    expect(Number.isFinite(ik.elbowAngleDeg)).toBe(true);
    expect(Math.hypot(ik.wristPos.x - ik.elbowPos.x, ik.wristPos.y - ik.elbowPos.y)).toBeCloseTo(7, 2);
  });

  it('maps clinical posture presets (Chest PA vs Chest Lateral vs C-Spine Lat) into distinct rig poses', () => {
    const ap = resolvePatientPose({
      viewMode: 'stand_ap',
      rotationDeg: 0,
      shouldersForward: false,
      metalRemoved: false,
    });
    expect(ap.facing).toBe('front');
    expect(ap.showNecklace).toBe(true);

    const pa = resolvePatientPose({ viewMode: 'chest_pa', rotationDeg: 0, shouldersForward: true, metalRemoved: true });
    expect(pa.facing).toBe('back');
    expect(pa.showNecklace).toBe(false);

    const lat = resolvePatientPose({
      viewMode: 'chest_lat',
      rotationDeg: 0,
      shouldersForward: false,
      metalRemoved: true,
    });
    expect(lat.facing).toBe('lat_l');
    expect(lat.leftArmTarget.x).toBeLessThanOrEqual(-14); // arms extended forward clear of cheek/chin and lung field
    expect(lat.leftArmTarget.y).toBeLessThanOrEqual(-29);
  });
});
