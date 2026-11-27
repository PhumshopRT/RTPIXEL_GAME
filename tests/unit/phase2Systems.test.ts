import { beforeEach, describe, expect, it } from 'vitest';
import { gameStore } from '../../src/core/GameStore';
import { SAVE_SCHEMA, expToNextLevel, levelInfoForXp, loadProfile, saveProfile } from '../../src/core/SaveManager';
import { equipmentSystem } from '../../src/systems/EquipmentSystem';
import { evaluateChestPA } from '../../src/systems/ExposureModel';
import { hotbarSystem } from '../../src/systems/HotbarSystem';
import { procedureSystem } from '../../src/systems/ProcedureSystem';
import { skillTreeSystem } from '../../src/systems/SkillTreeSystem';

function makeMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };
}

describe('Phase 2 Core Systems: 6 Projections, 30 v1 Skills, Hotbar & 10-Slot Equipment', () => {
  beforeEach(() => {
    gameStore.initFromStorage(makeMemoryStorage());
    gameStore.resetSave();
    hotbarSystem.resetCooldowns();
  });

  it('upgrades schema-6 save cleanly to schema-7 without losing fields', () => {
    const storage = makeMemoryStorage();
    const v6Payload = {
      schema: 6,
      xp: 240,
      coins: 990,
      worldStamina: 95,
      maxWorldStamina: 100,
      chapter: 1,
      missions: 2,
      completedCases: ['chest-pa'],
      bestScores: { 'chest-pa': 96 },
      skillPoints: 2,
      unlockedSkills: ['rp-alara-heart'],
      questStates: { 'q1-first-day': 'completed', 'q2-chest-pa': 'completed' },
      questProgress: {},
      inventory: { 'student-id': 1, 'lead-apron': 1, 'dosimeter-badge': 1 },
      equipped: ['lead-apron', 'dosimeter-badge'],
      achievements: ['first-exposure'],
      completedLessons: [],
      lessonScores: {},
      hiddenFinds: [],
      visitedZones: ['hospital'],
      currentZone: 'hospital',
      worldPositions: { hospital: { x: 300, y: 210 } },
      legacyState: {
        relationships: { 'mentor-maya': 40 },
        defeatedMonsters: [],
        dailyClaimDate: '',
        dailyStartMissions: 0,
      },
    };
    storage.setItem('radtech-pixel-profile', JSON.stringify(v6Payload));
    const res = loadProfile(storage);
    expect(res.status).toBe('migrated');
    expect(res.profile.schema).toBe(SAVE_SCHEMA);
    expect(res.profile.equippedSlots.apron).toBe('lead-apron');
    expect(res.profile.equippedSlots.dosimeter).toBe('dosimeter-badge');
    expect(res.profile.hotbarSlots).toHaveLength(6);
    expect(res.profile.legacyState.relationships['mentor-maya']).toBe(40);
  });

  it('scales Lv.1-99 piecewise EXP curve monotonically and caps cleanly at Lv.99', () => {
    let prev = expToNextLevel(1);
    for (let lv = 2; lv <= 98; lv++) {
      const next = expToNextLevel(lv);
      expect(next).toBeGreaterThan(prev);
      prev = next;
    }
    expect(expToNextLevel(99)).toBe(0);
    expect(levelInfoForXp(999_999_999).level).toBe(99);
  });

  it('enforces Lv.25 Spec Gate, Free Respec <= Lv.25, and Scientific Truth Guard', () => {
    // 30 canonical v1 nodes: 6 common + 6 per specialty
    expect(skillTreeSystem.getSkillsByTree('common')).toHaveLength(6);
    expect(skillTreeSystem.getSkillsByTree('xray')).toHaveLength(6);
    expect(skillTreeSystem.getSkillsByTree('ct')).toHaveLength(6);
    expect(skillTreeSystem.getSkillsByTree('mri')).toHaveLength(6);
    expect(skillTreeSystem.getSkillsByTree('rt')).toHaveLength(6);

    // Locked spec before Lv.25
    expect(skillTreeSystem.chooseSpecialization('ct')).toBe(false);

    // Grant Lv.25 XP + 5 SP -> pick CT Spec -> learn renal scanner & MRI stays locked
    gameStore.mutateProfile('skill_change', (d) => {
      d.xp = 60_000;
      d.skillPoints = 8;
    });
    expect(gameStore.getLevelInfo().level).toBeGreaterThanOrEqual(25);
    expect(skillTreeSystem.chooseSpecialization('ct')).toBe(true);
    expect(skillTreeSystem.learnSkill('pc-identifier-highlight')).toBe(true);
    expect(skillTreeSystem.canLearn('ct-renal-scanner').ok).toBe(true);
    expect(skillTreeSystem.canLearn('mri-ferro-wand').ok).toBe(false);

    // Truth Guard: clinical score & DI remain invariant with vs without skills unlocked
    const sample = {
      idMatched: true,
      dobMatched: true,
      orderCorrect: true,
      metalRemoved: true,
      erectPaSelected: true,
      shouldersForward: true,
      rotationDeg: 1.5,
      breathQuality: 0.9,
      t7Centered: true,
      collimation: { left: 0.11, right: 0.89, top: 0.08, bottom: 0.92 },
      markerSide: 'L' as const,
      kvp: 112,
      mas: 2.5,
      sid: 180,
    };
    const scoreWithSkills = evaluateChestPA(sample);

    // Reset back to Lv.5 -> free respec costs 0 coins!
    gameStore.resetSave();
    gameStore.mutateProfile('skill_change', (d) => {
      d.xp = 400; // Lv.4
      d.skillPoints = 3;
      d.coins = 100;
    });
    expect(skillTreeSystem.learnSkill('pc-identifier-highlight')).toBe(true);
    expect(skillTreeSystem.learnSkill('pc-metal-alert')).toBe(true);
    const coinsBeforeRespec = gameStore.getProfile().coins;
    expect(skillTreeSystem.getRespecCost()).toBe(0);
    expect(skillTreeSystem.respecSkills()).toBe(true);
    expect(gameStore.getProfile().coins).toBe(coinsBeforeRespec);
    expect(gameStore.getProfile().unlockedSkills).toEqual([]);
    expect(evaluateChestPA(sample)).toEqual(scoreWithSkills);
  });

  it('equips 10 slots for paper-doll overlays and triggers 6-slot active hotbar with cooldowns', () => {
    gameStore.mutateProfile('equipment_change', (d) => {
      d.inventory['uniform-white-coat'] = 1;
      d.inventory['eyewear-leaded-goggles'] = 1;
      d.inventory['lead-apron'] = 1;
      d.inventory['headwear-surgical-cap'] = 1;
      d.skillPoints = 5;
    });

    expect(equipmentSystem.equipItem('uniform', 'uniform-white-coat')).toBe(true);
    expect(equipmentSystem.equipItem('eyewear', 'eyewear-leaded-goggles')).toBe(true);
    expect(equipmentSystem.equipItem('apron', 'lead-apron')).toBe(true);
    expect(equipmentSystem.equipItem('headwear', 'headwear-surgical-cap')).toBe(true);

    const summary = equipmentSystem.getSummary();
    expect(summary.visibleLayers).toContain('uniform-coat');
    expect(summary.visibleLayers).toContain('eyewear-glasses');
    expect(summary.visibleLayers).toContain('apron-lead');
    expect(summary.scatterResPct).toBe(15);
    expect(summary.flashResistPct).toBe(20);

    // Learn active common skills -> auto-slotted & runnable with cooldown tracking
    expect(skillTreeSystem.learnSkill('pc-identifier-highlight')).toBe(true);
    expect(skillTreeSystem.learnSkill('pc-metal-alert')).toBe(true);
    expect(skillTreeSystem.learnSkill('common-swift-scrubs')).toBe(true);
    expect(hotbarSystem.assignSlot(0, 'common-swift-scrubs')).toBe(true);

    const hit = hotbarSystem.triggerSlot(0, 1000);
    expect(hit.fired).toBe(true);
    const cd = hotbarSystem.triggerSlot(0, 2000);
    expect(cd.fired).toBe(false);
    expect(cd.reason).toBe('on_cooldown');
    const readyAgain = hotbarSystem.triggerSlot(0, 8000);
    expect(readyAgain.fired).toBe(true);
    saveProfile(gameStore.getProfile(), makeMemoryStorage());
  });

  it('evaluates all 8 Clinical Projections cleanly with Grade S on accurate pose/technique and penalties on errors', () => {
    const cases = procedureSystem.getAllCases();
    expect(cases).toHaveLength(8);

    for (const c of cases) {
      procedureSystem.selectCase(c.id);
      procedureSystem.toggleIdMatched(true);
      procedureSystem.toggleDobMatched(true);
      procedureSystem.setOrderChoice('chest-pa-erect');
      procedureSystem.removeMetalArtifact();
      procedureSystem.setErectPa(true);
      procedureSystem.setShouldersForward(true);
      procedureSystem.setRotationDeg(c.pose.targetRotationDeg);
      procedureSystem.setCrAngleDeg(c.pose.crAngleTargetDeg);
      procedureSystem.holdBreathAtCurrentOrFull(true);
      procedureSystem.applyPresetTightCollimation();
      procedureSystem.setMarkerSide(c.pose.requiredMarker);
      procedureSystem.setTechniqueDirect(
        c.targetTechnique.kvpIdeal,
        c.targetTechnique.masIdeal,
        c.targetTechnique.sidIdeal,
      );

      const passEval = procedureSystem.expose();
      expect(passEval.passed).toBe(true);
      expect(passEval.grade).toBe('S');
      expect(passEval.totalScore).toBeGreaterThanOrEqual(92);
    }

    // Verify Knee AP penalizes wrong CR angle / wrong rotation
    procedureSystem.selectCase('knee-ap');
    procedureSystem.toggleIdMatched(true);
    procedureSystem.toggleDobMatched(true);
    procedureSystem.setOrderChoice('chest-pa-erect');
    procedureSystem.removeMetalArtifact();
    procedureSystem.setErectPa(true);
    procedureSystem.setShouldersForward(false);
    procedureSystem.setRotationDeg(30); // off internal 3 deg
    procedureSystem.setCrAngleDeg(-15); // wrong caudad instead of +5 cephalad
    procedureSystem.holdBreathAtCurrentOrFull(true);
    procedureSystem.applyPresetTightCollimation();
    procedureSystem.setMarkerSide('R');
    procedureSystem.setTechniqueDirect(65, 6.3, 100);
    const badKnee = procedureSystem.expose();
    expect(badKnee.breakdown.position).toBeLessThan(15);
    expect(badKnee.improvementsTh.length).toBeGreaterThanOrEqual(2);
  });
});
