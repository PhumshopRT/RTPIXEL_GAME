import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import { levelInfoForXp } from '../core/SaveManager';
import achievementsData from '../data/achievements.json';

export interface AchievementDef {
  id: string;
  titleTh: string;
  titleEn: string;
  descTh: string;
  descEn: string;
  targetCount: number;
  rewardXp: number;
  rewardCoins: number;
}

const ACHIEVEMENTS = achievementsData as AchievementDef[];

/** Tracks & grants unlocked Chapter 1 clinical, exploration, skill, and study achievements. */
export class AchievementSystem {
  getAll(): readonly AchievementDef[] {
    return ACHIEVEMENTS;
  }

  isUnlocked(id: string): boolean {
    return gameStore.getProfile().achievements.includes(id);
  }

  unlock(id: string): boolean {
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def || this.isUnlocked(id)) return false;

    gameStore.mutateProfile('quest_step', (draft) => {
      if (draft.achievements.includes(id)) return;
      draft.achievements.push(id);
      draft.xp += def.rewardXp;
      draft.coins += def.rewardCoins;
    });

    const isEn = getLocale() === 'en';
    eventBus.emit('audio:play', { cue: 'level_up' });
    eventBus.emit('toast:show', {
      message: `🏆 ${isEn ? def.titleEn : def.titleTh} (+${def.rewardXp} EXP, +${def.rewardCoins} 🪙)`,
      tone: 'success',
    });
    return true;
  }

  syncAllFromProfile(): void {
    const p = gameStore.getProfile();
    if (p.completedCases.includes('chest-pa')) {
      this.unlock('first-exposure');
    }
    if ((p.bestScores['chest-pa'] ?? 0) >= 92) {
      this.unlock('perfect-rank-s');
    }
    if (p.questStates['s1-garden-marker'] === 'completed') {
      this.unlock('garden-finder');
    }
    if (p.questStates['s2-safety-board'] === 'completed') {
      this.unlock('safety-scholar');
    }
    if (p.unlockedSkills.length >= 1) {
      this.unlock('skill-apprentice');
    }
    if (p.completedLessons.length >= 5) {
      this.unlock('bookworm-tech');
    }
    if (
      p.questStates['q1-first-day'] === 'completed' &&
      p.questStates['q2-chest-pa'] === 'completed' &&
      p.questStates['q3-debrief-skills'] === 'completed'
    ) {
      this.unlock('chapter-1-clear');
    }
    const allFiveIds = [
      'dungeon.scatter_crypt',
      'dungeon.helix_vortex',
      'dungeon.tesla_quench',
      'dungeon.bunker_isocenter',
      'dungeon.isotope_vault',
    ];
    if (allFiveIds.every((id) => p.completedCases.includes(id) || (p.clearedDungeons[id]?.clears ?? 0) > 0)) {
      this.unlock('all-5-dungeons-clear');
    }
    if (levelInfoForXp(p.xp).level >= 75 && p.secondarySpecId !== 'none') {
      this.unlock('radiography-master-99');
    }
  }
}

export const achievementSystem = new AchievementSystem();
