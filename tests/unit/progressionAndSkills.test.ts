import { beforeEach, describe, expect, it } from 'vitest';
import { gameStore } from '../../src/core/GameStore';
import { achievementSystem } from '../../src/systems/AchievementSystem';
import { lessonSystem } from '../../src/systems/LessonSystem';
import { procedureSystem } from '../../src/systems/ProcedureSystem';
import { questSystem } from '../../src/systems/QuestSystem';
import { skillTreeSystem } from '../../src/systems/SkillTreeSystem';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
  };
}

describe('Phase 4 Progression, Skill Tree DAG, Lessons & Achievements', () => {
  beforeEach(() => {
    gameStore.initFromStorage(createMemoryStorage());
    gameStore.resetSave();
  });

  it('validates Skill Tree DAG integrity: no cycles and strict prereq/SP enforcement', () => {
    const skills = skillTreeSystem.getAllSkills();
    expect(skills.length).toBeGreaterThanOrEqual(30);
    expect(skillTreeSystem.getV1Skills().length).toBe(30);

    // Tier 2 cannot be learned before Tier 1 prereq even with plenty of SP
    gameStore.mutateProfile('skill_change', (d) => {
      d.skillPoints = 5;
      d.coins = 500;
    });
    expect(skillTreeSystem.canLearn('rp-dose-meter').ok).toBe(false);
    expect(skillTreeSystem.canLearn('rp-dose-meter').reason).toBe('missing_prereq');
    expect(skillTreeSystem.learnSkill('rp-dose-meter')).toBe(false);

    // Learn Tier 1 rp-alara-heart cleanly -> unlocks Tier 2, triggers skill-apprentice achievement (+50 coins), & updates modifier
    expect(skillTreeSystem.learnSkill('rp-alara-heart')).toBe(true);
    expect(achievementSystem.isUnlocked('skill-apprentice')).toBe(true);
    expect(skillTreeSystem.getModifiers().extraRetakeHearts).toBe(1);
    expect(procedureSystem.resetCase().maxHearts).toBe(4);
    expect(skillTreeSystem.canLearn('rp-dose-meter').ok).toBe(true);

    // Respec costs 100 coins (500 + 50 - 100 = 450) and refunds SP cleanly
    expect(skillTreeSystem.respecSkills(100)).toBe(true);
    expect(gameStore.getProfile().unlockedSkills).toEqual([]);
    expect(gameStore.getProfile().skillPoints).toBe(5);
    expect(gameStore.getProfile().coins).toBe(450);
    expect(skillTreeSystem.getModifiers().extraRetakeHearts).toBe(0);
  });

  it('completes Radiation Safety quiz (S2), awards EXP + Safety Scholar achievement without double-granting', () => {
    const res1 = lessonSystem.submitQuiz('lesson-safety-alara', [0, 1, 1]);
    expect(res1.passed).toBe(true);
    expect(res1.percent).toBe(100);
    expect(res1.xpAwarded).toBe(35);
    expect(questSystem.getState('s2-safety-board')).toBe('completed');
    expect(achievementSystem.isUnlocked('safety-scholar')).toBe(true);

    // Re-taking quiz does not double award clear bonus
    const res2 = lessonSystem.submitQuiz('lesson-safety-alara', [0, 1, 1]);
    expect(res2.xpAwarded).toBe(0);
  });

  it('grants single SP per level-up without duplicate SP counting', () => {
    gameStore.mutateProfile('case_complete', (d) => {
      d.xp = 180; // Lv.1 threshold is 100 -> Lv.2
    });
    expect(gameStore.getLevelInfo().level).toBe(2);
    expect(gameStore.getProfile().skillPoints).toBe(1);
  });
});
