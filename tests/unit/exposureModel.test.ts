import { describe, expect, it } from 'vitest';
import {
  computeExposurePhysics,
  computeFifteenPercentMas,
  evaluateChestPA,
  stepMasRenard,
  type ChestPAInput,
} from '../../src/systems/ExposureModel';

function makeIdealInput(overrides: Partial<ChestPAInput> = {}): ChestPAInput {
  return {
    idMatched: true,
    dobMatched: true,
    orderCorrect: true,
    metalRemoved: true,
    erectPaSelected: true,
    shouldersForward: true,
    rotationDeg: 0,
    breathQuality: 0.95,
    t7Centered: true,
    collimation: { left: 0.11, right: 0.89, top: 0.08, bottom: 0.92 },
    markerSide: 'L',
    kvp: 110,
    mas: 2.5,
    sid: 180,
    habitusFactor: 1.0,
    ...overrides,
  };
}

describe('ExposureModel AAPM TG-116 Physics & Chest PA Evaluation', () => {
  it('computes optimal E=1.0 and DI=0.0 at 110 kVp, 2.5 mAs, 180 cm SID', () => {
    const phys = computeExposurePhysics(110, 2.5, 180, 1.0, 1.0);
    expect(phys.relativeExposure).toBeCloseTo(1.0, 5);
    expect(phys.deviationIndex).toBeCloseTo(0.0, 5);
    expect(phys.diBand).toBe('optimal');
    expect(phys.posteriorRibsShown).toBe(11);
    expect(phys.magnificationRatio).toBeCloseTo(1.0, 5);
  });

  it('follows the inverse-square law with SID 100 vs 180 cm', () => {
    const shortSid = computeExposurePhysics(110, 2.5, 100);
    const stdSid = computeExposurePhysics(110, 2.5, 180);
    expect(shortSid.relativeExposure / stdSid.relativeExposure).toBeCloseTo((180 / 100) ** 2, 3);
    expect(shortSid.magnificationRatio).toBeGreaterThan(stdSid.magnificationRatio);
  });

  it('reflects the 15% kVp rule and steps mAs cleanly along R10 Renard series', () => {
    expect(stepMasRenard(2.5, 1)).toBe(3.2);
    expect(stepMasRenard(2.5, -1)).toBe(2.0);
    // Raising kVp by ~15% (110 -> 126.5) approximately halves mAs (5.0 -> 2.5)
    expect(computeFifteenPercentMas(110, 5.0, 126.5)).toBe(2.5);
  });

  it('awards Grade S (>= 92) for complete ideal Chest PA workflow', () => {
    const evalRes = evaluateChestPA(makeIdealInput());
    expect(evalRes.passed).toBe(true);
    expect(evalRes.mandatoryRetake).toBe(false);
    expect(evalRes.totalScore).toBe(100);
    expect(evalRes.grade).toBe('S');
  });

  it('forces mandatory retake when DI < -3.0 (initial 75 kVp, 5 mAs, 100 cm yields poor penetration/DI) or heavy underexposure', () => {
    // At 75 kVp, 1.0 mAs, 180 cm -> DI = 10*log10(0.4 * (75/110)^5) ~ -12.3
    const under = evaluateChestPA(makeIdealInput({ kvp: 75, mas: 1.0, sid: 180 }));
    expect(under.physics.deviationIndex).toBeLessThan(-3);
    expect(under.physics.diBand).toBe('severe_under');
    expect(under.mandatoryRetake).toBe(true);
    expect(under.passed).toBe(false);
    expect(under.grade).toBe('F');
  });

  it('forces mandatory retake when detector is saturated (E > 4.0) or lungs are clipped by collimation', () => {
    const saturated = evaluateChestPA(makeIdealInput({ kvp: 130, mas: 16.0, sid: 180 }));
    expect(saturated.physics.relativeExposure).toBeGreaterThan(4.0);
    expect(saturated.mandatoryRetake).toBe(true);
    expect(saturated.passed).toBe(false);

    const clipped = evaluateChestPA(
      makeIdealInput({ collimation: { left: 0.24, right: 0.76, top: 0.2, bottom: 0.8 } }),
    );
    expect(clipped.mandatoryRetake).toBe(true);
    expect(clipped.passed).toBe(false);
  });

  it('enforces Patient Safety retake block when 2 identifiers or order are unverified/wrong', () => {
    const wrongOrder = evaluateChestPA(makeIdealInput({ orderCorrect: false }));
    expect(wrongOrder.mandatoryRetake).toBe(true);
    expect(wrongOrder.passed).toBe(false);
    expect(wrongOrder.grade).toBe('F');

    const missingId = evaluateChestPA(makeIdealInput({ idMatched: false, dobMatched: false }));
    expect(missingId.mandatoryRetake).toBe(true);
    expect(missingId.passed).toBe(false);
  });

  it('penalizes metallic artifact, missing marker, unrolled scapulae, and shallow breath correctly', () => {
    const imperfect = evaluateChestPA(
      makeIdealInput({
        metalRemoved: false,
        shouldersForward: false,
        rotationDeg: 6,
        breathQuality: 0.3,
        markerSide: 'none',
      }),
    );
    expect(imperfect.breakdown.verify).toBe(15);
    expect(imperfect.breakdown.marker).toBe(0);
    expect(imperfect.physics.posteriorRibsShown).toBeLessThan(10);
    expect(imperfect.improvementsTh.length).toBeGreaterThanOrEqual(4);
  });
});
