import { eventBus, type MenuId, type SceneId } from './EventBus';
import { setLocale } from './i18n';
import { setThaiFontScale } from './ThaiText';
import {
  createDefaultProfile,
  levelInfoForXp,
  loadProfile,
  resetProfile,
  saveProfile,
  type ProfileV6,
  type StorageLike,
} from './SaveManager';

export type SaveReason =
  | 'zone_change'
  | 'quest_step'
  | 'case_complete'
  | 'settings'
  | 'skill_change'
  | 'equipment_change'
  | 'hotbar_change'
  | 'manual';

export interface ActiveMissionState {
  caseId: string;
  currentStep: number;
  heartsRemaining: number;
  maxHearts: number;
  verified: boolean;
  positioned: boolean;
  collimated: boolean;
  exposedCount: number;
}

/** Centralized deterministic game state store synchronized to localStorage via SaveManager. */
export class GameStore {
  private profile: ProfileV6;
  private activeScene: SceneId = 'TitleScene';
  private activeMenu: MenuId | null = null;
  private dialogueOpen = false;
  private activeMission: ActiveMissionState | null = null;
  private storage?: StorageLike;
  private lastLoadStatus: 'fresh' | 'loaded' | 'migrated' | 'corrupt_recovered' = 'fresh';

  constructor(storage?: StorageLike) {
    this.storage = storage;
    this.profile = createDefaultProfile();
  }

  initFromStorage(storage?: StorageLike): 'fresh' | 'loaded' | 'migrated' | 'corrupt_recovered' {
    if (storage) this.storage = storage;
    const result = loadProfile(this.storage);
    this.profile = result.profile;
    this.lastLoadStatus = result.status;
    setLocale(this.profile.settings.locale);
    setThaiFontScale(this.profile.settings.fontScale);
    if (result.status === 'corrupt_recovered') {
      eventBus.emit('save:corrupt-recovered', { backupKey: 'radtech-pixel-profile.bak' });
    }
    eventBus.emit('store:changed', { reason: `init:${result.status}` });
    return result.status;
  }

  hasContinueSave(): boolean {
    return this.profile.xp > 0 || this.profile.missions > 0 || this.profile.questStates['q1-first-day'] !== 'available';
  }

  getLoadStatus(): 'fresh' | 'loaded' | 'migrated' | 'corrupt_recovered' {
    return this.lastLoadStatus;
  }

  getProfile(): Readonly<ProfileV6> {
    return this.profile;
  }

  getLevelInfo() {
    return levelInfoForXp(this.profile.xp);
  }

  getActiveScene(): SceneId {
    return this.activeScene;
  }

  setActiveScene(scene: SceneId): void {
    if (this.activeScene === 'XRayRoomScene' && scene !== 'XRayRoomScene') {
      // Cleanly reset in-progress mission steps if exiting room mid-case (no deadlocks)
      this.activeMission = null;
    }
    this.activeScene = scene;
    eventBus.emit('store:changed', { reason: `scene:${scene}` });
  }

  getActiveMenu(): MenuId | null {
    return this.activeMenu;
  }

  setActiveMenu(menu: MenuId | null): void {
    this.activeMenu = menu;
    eventBus.emit('store:changed', { reason: menu ? `menu:${menu}` : 'menu:closed' });
  }

  isDialogueOpen(): boolean {
    return this.dialogueOpen;
  }

  setDialogueOpen(open: boolean): void {
    this.dialogueOpen = open;
    eventBus.emit('store:changed', { reason: open ? 'dialogue:open' : 'dialogue:close' });
  }

  getActiveMission(): Readonly<ActiveMissionState> | null {
    return this.activeMission;
  }

  setActiveMission(mission: ActiveMissionState | null): void {
    this.activeMission = mission;
    eventBus.emit('store:changed', { reason: 'mission:updated' });
  }

  mutateProfile(reason: SaveReason, mutator: (draft: ProfileV6) => void): void {
    const prevLevel = levelInfoForXp(this.profile.xp).level;
    mutator(this.profile);
    const nextLevel = levelInfoForXp(this.profile.xp).level;
    if (nextLevel > prevLevel) {
      this.profile.skillPoints += nextLevel - prevLevel;
      eventBus.emit('audio:play', { cue: 'level_up' });
    }
    setLocale(this.profile.settings.locale);
    setThaiFontScale(this.profile.settings.fontScale);
    saveProfile(this.profile, this.storage);
    eventBus.emit('store:changed', { reason });
  }

  resetSave(): void {
    this.profile = resetProfile(this.storage);
    saveProfile(this.profile, this.storage);
    this.activeMission = null;
    this.activeMenu = null;
    this.dialogueOpen = false;
    setLocale(this.profile.settings.locale);
    setThaiFontScale(this.profile.settings.fontScale);
    eventBus.emit('store:changed', { reason: 'reset' });
  }
}

export const gameStore = new GameStore();
