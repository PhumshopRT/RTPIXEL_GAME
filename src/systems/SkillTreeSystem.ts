import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import type { ProfileV6 } from '../core/SaveManager';
import skillsData from '../data/skills.json';
import { achievementSystem } from './AchievementSystem';
import { questSystem } from './QuestSystem';

export interface SkillNodeDef {
  id: string;
  branch: 'patient_care' | 'positioning' | 'exposure_physics' | 'radiation_protection';
  tier: number;
  cost: number;
  prereqs: string[];
  nameTh: string;
  nameEn: string;
  descTh: string;
  descEn: string;
  icon: string;
  effect: { type: string; value: number };
}

export interface ComputedSkillModifiers {
  highlightMismatch: boolean;
  highlightMetal: boolean;
  breathWindowBonus: number;
  verifyXpMult: number;
  showT7Guide: boolean;
  showScapulaCue: boolean;
  showRotationGauge: boolean;
  collimationSnap: boolean;
  showTechniqueChart: boolean;
  showDiPreview: boolean;
  show15PctHint: boolean;
  detailedReviewOverlay: boolean;
  extraRetakeHearts: number;
  showDoseProxy: boolean;
  markerReminder: boolean;
  lowDoseCoinBonus: number;
}

const SKILLS = skillsData as SkillNodeDef[];

export class SkillTreeSystem {
  getAllSkills(): readonly SkillNodeDef[] {
    return SKILLS;
  }

  getSkill(id: string): SkillNodeDef | undefined {
    return SKILLS.find((s) => s.id === id);
  }

  hasSkill(id: string, profile: ProfileV6 = gameStore.getProfile()): boolean {
    return profile.unlockedSkills.includes(id);
  }

  canLearn(id: string, profile: ProfileV6 = gameStore.getProfile()): { ok: boolean; reason?: string } {
    const skill = this.getSkill(id);
    if (!skill) return { ok: false, reason: 'unknown_skill' };
    if (profile.unlockedSkills.includes(id)) return { ok: false, reason: 'already_unlocked' };
    for (const prereq of skill.prereqs) {
      if (!profile.unlockedSkills.includes(prereq)) {
        return { ok: false, reason: 'missing_prereq' };
      }
    }
    if (profile.skillPoints < skill.cost) {
      return { ok: false, reason: 'insufficient_sp' };
    }
    return { ok: true };
  }

  learnSkill(id: string): boolean {
    const check = this.canLearn(id);
    if (!check.ok) return false;
    const skill = this.getSkill(id)!;
    gameStore.mutateProfile('skill_change', (draft) => {
      if (draft.skillPoints >= skill.cost && !draft.unlockedSkills.includes(id)) {
        draft.skillPoints -= skill.cost;
        draft.unlockedSkills.push(id);
      }
    });
    if (
      questSystem.getState('q3-debrief-skills') === 'active' ||
      questSystem.getState('q3-debrief-skills') === 'available'
    ) {
      questSystem.completeObjective('q3-debrief-skills', 'obj-learn-first-skill');
    }
    achievementSystem.syncAllFromProfile();
    eventBus.emit('audio:play', { cue: 'level_up' });
    return true;
  }

  respecSkills(costCoins = 100): boolean {
    const profile = gameStore.getProfile();
    if (profile.unlockedSkills.length === 0 || profile.coins < costCoins) return false;

    const refunded = profile.unlockedSkills.reduce((acc, sid) => acc + (this.getSkill(sid)?.cost ?? 1), 0);
    gameStore.mutateProfile('skill_change', (draft) => {
      draft.coins = Math.max(0, draft.coins - costCoins);
      draft.skillPoints += refunded;
      draft.unlockedSkills = [];
    });
    eventBus.emit('audio:play', { cue: 'ui_click' });
    return true;
  }

  /** Computes all active clinical UX/feedback/reward modifiers cleanly via a single deterministic pass. */
  getModifiers(profile: ProfileV6 = gameStore.getProfile()): ComputedSkillModifiers {
    const mods: ComputedSkillModifiers = {
      highlightMismatch: false,
      highlightMetal: false,
      breathWindowBonus: 0,
      verifyXpMult: 0,
      showT7Guide: false,
      showScapulaCue: false,
      showRotationGauge: false,
      collimationSnap: false,
      showTechniqueChart: false,
      showDiPreview: false,
      show15PctHint: false,
      detailedReviewOverlay: false,
      extraRetakeHearts: 0,
      showDoseProxy: false,
      markerReminder: false,
      lowDoseCoinBonus: 0,
    };

    for (const id of profile.unlockedSkills) {
      const skill = this.getSkill(id);
      if (!skill) continue;
      switch (skill.effect.type) {
        case 'highlight_mismatch':
          mods.highlightMismatch = true;
          break;
        case 'highlight_metal':
          mods.highlightMetal = true;
          break;
        case 'breath_window_bonus':
          mods.breathWindowBonus += skill.effect.value;
          break;
        case 'verify_xp_mult':
          mods.verifyXpMult += skill.effect.value;
          break;
        case 'show_t7_guide':
          mods.showT7Guide = true;
          break;
        case 'show_scapula_cue':
          mods.showScapulaCue = true;
          break;
        case 'show_rotation_gauge':
          mods.showRotationGauge = true;
          break;
        case 'collimation_snap':
          mods.collimationSnap = true;
          break;
        case 'show_technique_chart':
          mods.showTechniqueChart = true;
          break;
        case 'show_di_preview':
          mods.showDiPreview = true;
          break;
        case 'show_15pct_hint':
          mods.show15PctHint = true;
          break;
        case 'detailed_review_overlay':
          mods.detailedReviewOverlay = true;
          break;
        case 'extra_retake_heart':
          mods.extraRetakeHearts += Math.round(skill.effect.value);
          break;
        case 'show_dose_proxy':
          mods.showDoseProxy = true;
          break;
        case 'marker_reminder':
          mods.markerReminder = true;
          break;
        case 'low_dose_coin_bonus':
          mods.lowDoseCoinBonus += skill.effect.value;
          break;
      }
    }
    return mods;
  }
}

export const skillTreeSystem = new SkillTreeSystem();
