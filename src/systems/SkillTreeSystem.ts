import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { levelInfoForXp, type ProfileV7, type SpecId } from '../core/SaveManager';
import skillsData from '../data/skills.json';
import { achievementSystem } from './AchievementSystem';
import { questSystem } from './QuestSystem';

export type TreeTabId = 'common' | 'xray' | 'ct' | 'mri' | 'rt';

export interface SkillNodeDef {
  id: string;
  branch: 'patient_care' | 'positioning' | 'exposure_physics' | 'radiation_protection';
  treeTab?: TreeTabId;
  specRequired?: SpecId;
  mvpV1?: boolean;
  kind?: 'passive_ux' | 'active_dungeon';
  cooldownMs?: number;
  fxId?: string;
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
  ctRenalCue: boolean;
  ctPitchCue: boolean;
  ctDrlAlert: boolean;
  mriFerroCue: boolean;
  mriSarCue: boolean;
  mriInterlock: boolean;
  rtLaserCue: boolean;
  rtDecayClock: boolean;
  rtUptakeCue: boolean;
}

export const SPEC_UNLOCK_LEVEL = 25;
export const SECONDARY_SPEC_LEVEL = 75;

const SKILLS = skillsData as SkillNodeDef[];

export class SkillTreeSystem {
  getAllSkills(): readonly SkillNodeDef[] {
    return SKILLS;
  }

  /** Returns the canonical 30 MVP v1 nodes (6 Common + 4x6 Specialty). */
  getV1Skills(): SkillNodeDef[] {
    return SKILLS.filter((s) => s.mvpV1 !== false);
  }

  getSkillsByTree(tab: TreeTabId, includeEndgame = false): SkillNodeDef[] {
    return SKILLS.filter((s) => (includeEndgame || s.mvpV1 !== false) && (s.treeTab ?? 'common') === tab);
  }

  getAllSkillsByTree(tab: TreeTabId): SkillNodeDef[] {
    return this.getSkillsByTree(tab, true);
  }

  getActiveSkills(profile: ProfileV7 = gameStore.getProfile()): SkillNodeDef[] {
    return SKILLS.filter((s) => s.kind === 'active_dungeon' && profile.unlockedSkills.includes(s.id));
  }

  getSkill(id: string): SkillNodeDef | undefined {
    return SKILLS.find((s) => s.id === id);
  }

  hasSkill(id: string, profile: ProfileV7 = gameStore.getProfile()): boolean {
    return profile.unlockedSkills.includes(id);
  }

  getRespecCost(level = levelInfoForXp(gameStore.getProfile().xp).level): number {
    return level <= SPEC_UNLOCK_LEVEL ? 0 : 200 + 25 * level;
  }

  canChooseSpecialization(
    spec: Exclude<SpecId, 'none'>,
    profile: ProfileV7 = gameStore.getProfile(),
  ): { ok: boolean; slot: 'primary' | 'secondary'; reason?: string } {
    const level = levelInfoForXp(profile.xp).level;
    if (profile.specId === 'none') {
      if (level < SPEC_UNLOCK_LEVEL) return { ok: false, slot: 'primary', reason: 'below_lv25' };
      return { ok: true, slot: 'primary' };
    }
    if (profile.specId === spec || profile.secondarySpecId === spec) {
      return { ok: false, slot: 'secondary', reason: 'already_selected' };
    }
    if (profile.secondarySpecId === 'none') {
      if (level < SECONDARY_SPEC_LEVEL) return { ok: false, slot: 'secondary', reason: 'below_lv75' };
      return { ok: true, slot: 'secondary' };
    }
    return { ok: false, slot: 'secondary', reason: 'slots_full' };
  }

  chooseSpecialization(spec: Exclude<SpecId, 'none'>): boolean {
    const check = this.canChooseSpecialization(spec);
    if (!check.ok) return false;
    gameStore.mutateProfile('skill_change', (draft) => {
      if (check.slot === 'primary') {
        draft.specId = spec;
      } else {
        draft.secondarySpecId = spec;
      }
      if ((draft.inventory['title-xray-specialist'] ?? 0) === 0) {
        draft.inventory['title-xray-specialist'] = 1;
      }
    });
    achievementSystem.syncAllFromProfile();
    eventBus.emit('audio:play', { cue: 'level_up' });
    return true;
  }

  canLearn(id: string, profile: ProfileV7 = gameStore.getProfile()): { ok: boolean; reason?: string } {
    const skill = this.getSkill(id);
    if (!skill) return { ok: false, reason: 'unknown_skill' };
    if (profile.unlockedSkills.includes(id)) return { ok: false, reason: 'already_unlocked' };

    const reqSpec = skill.specRequired ?? 'none';
    if (reqSpec !== 'none' && profile.specId !== reqSpec && profile.secondarySpecId !== reqSpec) {
      return { ok: false, reason: `requires_spec_${reqSpec}` };
    }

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
        if (skill.kind === 'active_dungeon' && !draft.hotbarSlots.includes(id)) {
          const emptyIdx = draft.hotbarSlots.findIndex((s) => s === null);
          if (emptyIdx !== -1) draft.hotbarSlots[emptyIdx] = id;
        }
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

  respecSkills(explicitCost?: number): boolean {
    const profile = gameStore.getProfile();
    const level = levelInfoForXp(profile.xp).level;
    const costCoins = explicitCost ?? this.getRespecCost(level);
    const hasSpecOnly = profile.specId !== 'none' || profile.secondarySpecId !== 'none';
    if ((profile.unlockedSkills.length === 0 && !hasSpecOnly) || profile.coins < costCoins) return false;

    const refunded = profile.unlockedSkills.reduce((acc, sid) => acc + (this.getSkill(sid)?.cost ?? 1), 0);
    gameStore.mutateProfile('skill_change', (draft) => {
      draft.coins = Math.max(0, draft.coins - costCoins);
      draft.skillPoints += refunded;
      draft.unlockedSkills = [];
      draft.hotbarSlots = [null, null, null, null, null, null];
      // Allow respec at ALL levels (including >25 and >75) to reset primary & secondary specializations cleanly
      draft.specId = 'none';
      draft.secondarySpecId = 'none';
    });
    eventBus.emit('skill:respecCompleted', { refundSp: refunded, coinCost: costCoins });
    eventBus.emit('audio:play', { cue: 'ui_click' });
    return true;
  }

  /** Computes active UX/telemetry/aid modifiers cleanly without ever bending clinical physics. */
  getModifiers(profile: ProfileV7 = gameStore.getProfile()): ComputedSkillModifiers {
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
      ctRenalCue: false,
      ctPitchCue: false,
      ctDrlAlert: false,
      mriFerroCue: false,
      mriSarCue: false,
      mriInterlock: false,
      rtLaserCue: false,
      rtDecayClock: false,
      rtUptakeCue: false,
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
        case 'ct_renal_cue':
          mods.ctRenalCue = true;
          break;
        case 'ct_pitch_cue':
          mods.ctPitchCue = true;
          break;
        case 'ct_drl_alert':
          mods.ctDrlAlert = true;
          break;
        case 'mri_ferro_cue':
          mods.mriFerroCue = true;
          break;
        case 'mri_sar_cue':
          mods.mriSarCue = true;
          break;
        case 'mri_interlock':
          mods.mriInterlock = true;
          break;
        case 'rt_laser_cue':
          mods.rtLaserCue = true;
          break;
        case 'rt_decay_clock':
          mods.rtDecayClock = true;
          break;
        case 'rt_uptake_cue':
          mods.rtUptakeCue = true;
          break;
      }
    }
    return mods;
  }
}

export const skillTreeSystem = new SkillTreeSystem();
