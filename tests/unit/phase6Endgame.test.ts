import { beforeEach, describe, expect, it } from 'vitest';
import { gameStore } from '../../src/core/GameStore';
import { achievementSystem } from '../../src/systems/AchievementSystem';
import {
  CODEX_CARDS,
  collectionSystem,
  DEPARTMENT_MENTORS,
  getMentorRankLabel,
} from '../../src/systems/CollectionSystem';
import { dungeonSystem } from '../../src/systems/DungeonSystem';
import { evaluateChestPA } from '../../src/systems/ExposureModel';
import { resolvePatientPose } from '../../src/systems/PoseRigMath';
import { procedureSystem } from '../../src/systems/ProcedureSystem';
import { SECONDARY_SPEC_LEVEL, skillTreeSystem } from '../../src/systems/SkillTreeSystem';
import { ZoneSystem } from '../../src/systems/ZoneSystem';

function createMemoryStorage() {
  const mem = new Map<string, string>();
  return {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: (k: string) => {
      mem.delete(k);
    },
  };
}

describe('Phase 6 Endgame: 76 Skills, 5 Dungeons, 8 Clinical Cases, 13 Zones, Codex & Dual Spec', () => {
  beforeEach(() => {
    gameStore.initFromStorage(createMemoryStorage());
    gameStore.resetSave();
  });

  it('provides exact 82 acyclic skills (18 Common incl. 6 Combat + 4x16 Spec) & Lv.75 Dual Spec with Truth Guard', () => {
    const all = skillTreeSystem.getAllSkills();
    expect(all).toHaveLength(82);
    expect(skillTreeSystem.getV1Skills()).toHaveLength(30);
    expect(skillTreeSystem.getAllSkillsByTree('common')).toHaveLength(18);
    expect(skillTreeSystem.getAllSkillsByTree('xray')).toHaveLength(16);
    expect(skillTreeSystem.getAllSkillsByTree('ct')).toHaveLength(16);
    expect(skillTreeSystem.getAllSkillsByTree('mri')).toHaveLength(16);
    expect(skillTreeSystem.getAllSkillsByTree('rt')).toHaveLength(16);

    // Choose CT Primary at Lv.30 -> Secondary stays gated below Lv.75
    gameStore.mutateProfile('skill_change', (d) => {
      d.xp = 120_000;
      d.skillPoints = 40;
    });
    expect(skillTreeSystem.chooseSpecialization('ct')).toBe(true);
    expect(skillTreeSystem.canChooseSpecialization('mri').reason).toBe('below_lv75');

    // Grant Lv.82+ XP -> unlock Secondary Spec (mri) -> unlock radiography-master-99
    gameStore.mutateProfile('skill_change', (d) => {
      d.xp = 1_500_000;
    });
    expect(gameStore.getLevelInfo().level).toBeGreaterThanOrEqual(SECONDARY_SPEC_LEVEL);
    expect(skillTreeSystem.chooseSpecialization('mri')).toBe(true);
    expect(gameStore.getProfile().secondarySpecId).toBe('mri');
    expect(achievementSystem.isUnlocked('radiography-master-99')).toBe(true);

    // Unlock prerequisite chain cleanly down to Phase 6 Lv.75+ CT/MRI capstones
    const unlockOrder = [
      'pc-identifier-highlight',
      'pc-metal-alert',
      'ct-renal-scanner',
      'ct-pitch-compass',
      'ct-helix-sweep',
      'ct-extravasation-aid',
      'ct-cone-reconstruction',
      'ct-grand-helical',
      'mri-ferro-wand',
      'mri-sar-gauge',
      'mri-gauss-shield',
      'mri-cryo-coolant',
      'mri-quench-wall',
      'mri-superconduct-nova',
    ];
    for (const sid of unlockOrder) {
      expect(skillTreeSystem.learnSkill(sid)).toBe(true);
    }

    // Truth Guard: Chest PA clinical score & DI stay identical with 0 vs 14 endgame skills unlocked
    const evalWithSkills = evaluateChestPA({
      idMatched: true,
      dobMatched: true,
      orderCorrect: true,
      metalRemoved: true,
      erectPaSelected: true,
      shouldersForward: true,
      rotationDeg: 0,
      breathQuality: 0.9,
      t7Centered: true,
      collimation: { left: 0.14, right: 0.86, top: 0.08, bottom: 0.92 },
      markerSide: 'L',
      kvp: 118,
      mas: 2.5,
      sid: 180,
    });
    skillTreeSystem.respecSkills(0);
    const evalWithoutSkills = evaluateChestPA({
      idMatched: true,
      dobMatched: true,
      orderCorrect: true,
      metalRemoved: true,
      erectPaSelected: true,
      shouldersForward: true,
      rotationDeg: 0,
      breathQuality: 0.9,
      t7Centered: true,
      collimation: { left: 0.14, right: 0.86, top: 0.08, bottom: 0.92 },
      markerSide: 'L',
      kvp: 118,
      mas: 2.5,
      sid: 180,
    });
    expect(evalWithSkills.totalScore).toBe(evalWithoutSkills.totalScore);
    expect(evalWithSkills.physics.deviationIndex).toBe(evalWithoutSkills.physics.deviationIndex);
  });

  it('clears all dungeons, collects all 5 Codex Cards, tracks Mentorship Rep & all-5 achievement', () => {
    const dungeons = dungeonSystem.getAllDungeons();
    expect(dungeons).toHaveLength(6);
    expect(CODEX_CARDS).toHaveLength(5);
    expect(DEPARTMENT_MENTORS).toHaveLength(4);

    for (const dg of dungeons) {
      const report = dungeonSystem.recordDungeonClear(dg.id, {
        burstSolvedCount: dg.clinicalBursts.length,
        burstTotal: dg.clinicalBursts.length,
        hitsTaken: 0,
        elapsedSec: 55,
      });
      expect(report.grade).toBe('S');
      if (dg.rewards.codexCardId) {
        expect(report.codexCardDropped).toBe(dg.rewards.codexCardId);
      }
    }

    expect(collectionSystem.getCollectedCount()).toBe(5);
    expect(achievementSystem.isUnlocked('all-5-dungeons-clear')).toBe(true);

    // Verify Mentorship Reputation progression & rank transitions
    expect(collectionSystem.addRep('doctor-female', 65)).toBe(65);
    expect(getMentorRankLabel(65, true)).toContain('Trusted Senior Tech');
    expect(collectionSystem.addRep('doctor-female', 60)).toBe(100);
    expect(getMentorRankLabel(100, false)).toContain('MAX');
  });

  it('supports 8 X-Ray cases (including Skull Caldwell -15° & L-Spine AP) + all 13 walkable hospital zones', () => {
    const cases = procedureSystem.getAllCases();
    expect(cases).toHaveLength(8);
    expect(cases.map((c) => c.id)).toContain('skull-caldwell');
    expect(cases.map((c) => c.id)).toContain('l-spine-ap');

    const caldwellPose = resolvePatientPose({
      viewMode: 'skull_caldwell',
      rotationDeg: 0,
      shouldersForward: false,
      metalRemoved: true,
    });
    expect(caldwellPose.headTiltDeg).toBe(-15);

    const lspinePose = resolvePatientPose({
      viewMode: 'l_spine_ap',
      rotationDeg: 0,
      shouldersForward: false,
      metalRemoved: true,
    });
    expect(lspinePose.facing).toBe('front');

    const zoneSys = new ZoneSystem();
    expect(zoneSys.getAllZones()).toHaveLength(13);
    // Lv.1 stays cleanly gated out of Lv.25+ CT Suite until leveled
    expect(zoneSys.canEnterZone('zone_ward_ct').reason).toBe('level_too_low');
    gameStore.mutateProfile('case_complete', (d) => {
      d.xp = 650_000;
    });
    for (const wid of ['zone_ward_ct', 'zone_ward_mri', 'zone_ward_rt', 'zone_ward_nucmed']) {
      expect(zoneSys.canEnterZone(wid).ok).toBe(true);
    }
  });
});
