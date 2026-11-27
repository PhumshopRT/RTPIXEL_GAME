import Phaser from 'phaser';
import { audioManager } from '../core/AudioManager';
import { eventBus, type SceneId } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { t } from '../core/i18n';
import { inputManager } from '../core/InputManager';
import { sceneRouter } from '../core/SceneRouter';

/** Initializes core singletons and coordinates scene routing before preloading assets. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    gameStore.initFromStorage();
    inputManager.bindWindow();
    audioManager.bind();
    const profile = gameStore.getProfile();
    audioManager.setVolumes(profile.settings.sfxVolume, profile.settings.bgmVolume);
    this.syncRotatePromptLocale();

    eventBus.on('locale:changed', () => {
      this.syncRotatePromptLocale();
    });

    const WORLD_SCENES: SceneId[] = ['TitleScene', 'HospitalWorldScene', 'XRayRoomScene'];
    sceneRouter.bind((target, data) => {
      if (this.scene.isActive('PreloadScene')) {
        this.scene.stop('PreloadScene');
      }
      for (const sceneKey of WORLD_SCENES) {
        if (sceneKey !== target && this.scene.isActive(sceneKey)) {
          this.scene.stop(sceneKey);
        }
      }
      if (target === 'HospitalWorldScene' || target === 'XRayRoomScene') {
        if (this.scene.isActive('UIScene')) {
          this.scene.stop('UIScene');
        }
        this.scene.launch('UIScene', { mode: target === 'XRayRoomScene' ? 'xray' : 'hospital' });
      } else if (this.scene.isActive('UIScene')) {
        this.scene.stop('UIScene');
      }

      gameStore.setActiveScene(target);
      this.scene.start(target, data);
      if (this.scene.isActive('UIScene')) {
        this.scene.bringToTop('UIScene');
      }
    });

    eventBus.on('zone:transferRequested', ({ targetZone, targetSpawn }) => {
      sceneRouter.goTo('HospitalWorldScene', { zoneId: targetZone, spawnName: targetSpawn });
    });

    this.scene.start('PreloadScene');
  }

  private syncRotatePromptLocale(): void {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('rotate-prompt-text');
    if (el) el.textContent = t('app.rotate_prompt');
  }
}
