import Phaser from 'phaser';
import { eventBus, type MenuId } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { t } from '../core/i18n';
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';

interface UIData {
  mode?: 'hospital' | 'xray';
}

/**
 * Parallel UI overlay scene rendered at fixed zoom = 1 on logical 1280x720.
 * Displays Thai HUD elements via Phaser.GameObjects.Text + handles ?ref= dev overlays.
 */
export class UIScene extends Phaser.Scene {
  private readonly bag = new SceneDisposalBag();
  private mode: 'hospital' | 'xray' = 'hospital';
  private levelText!: Phaser.GameObjects.Text;
  private expText!: Phaser.GameObjects.Text;
  private expFill!: Phaser.GameObjects.Rectangle;
  private heartText!: Phaser.GameObjects.Text;
  private coinText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private toastBg!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('UIScene');
  }

  init(data?: UIData): void {
    this.mode = data?.mode ?? 'hospital';
  }

  create(): void {
    this.cameras.main.setZoom(1).setRoundPixels(true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.bag.disposeAll();
    });

    this.buildTopHud();
    if (this.mode === 'hospital') {
      this.buildHospitalHud();
    } else {
      this.buildXRayHudStub();
    }
    this.buildFooterNotice();
    this.buildToastOverlay();

    if (import.meta.env.VITE_TEST_HOOKS === '1') {
      this.maybeAttachReferenceOverlay();
    }

    this.bag.trackCleanup(
      eventBus.on('store:changed', () => {
        if (this.scene.isActive()) this.refreshFromStore();
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('save:corrupt-recovered', () => {
        this.showToast(t('save.corrupt_recovered'));
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('toast:show', ({ message }) => {
        this.showToast(message);
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('menu:open', ({ menu }) => {
        this.toggleSimpleMenuBanner(menu);
      }),
    );

    if (gameStore.getLoadStatus() === 'corrupt_recovered') {
      this.showToast(t('save.corrupt_recovered'));
    }

    this.refreshFromStore();
  }

  private buildTopHud(): void {
    // Player card (REF 14,11-390,100)
    this.addPanelFrame(14, 11, 376, 89);
    this.add.rectangle(58, 55, 68, 68, 0x20407c).setStrokeStyle(2, 0x8cc9ff);
    if (this.textures.exists('portrait-student')) {
      this.add.image(58, 55, 'portrait-student').setDisplaySize(64, 64);
    }

    this.levelText = createThaiText(this, 102, 17, '', {
      preset: 'hud',
      fontSize: '15px',
      color: '#ffffff',
    });

    createThaiText(this, 102, 42, 'EXP', { preset: 'badge', fontSize: '11px', color: '#7dd7ff' });
    this.expText = createThaiText(this, 374, 42, '0 / 100', {
      preset: 'badge',
      fontSize: '11px',
      color: '#d9ecff',
    }).setOrigin(1, 0);

    this.add.rectangle(102, 78, 270, 10, 0x0b1736).setOrigin(0, 0.5).setStrokeStyle(1, 0x4b70aa);
    this.expFill = this.add.rectangle(104, 78, 0, 6, 0x3ec8ff).setOrigin(0, 0.5);

    // Hearts + Coins + Settings (REF 942..1263)
    this.addPanelFrame(942, 17, 110, 48);
    createThaiText(this, 960, 41, '❤', { preset: 'hud', fontSize: '18px', color: '#ff5c72' }).setOrigin(0.5);
    this.heartText = createThaiText(this, 1012, 41, '100', { preset: 'badge', fontSize: '14px', color: '#ffffff' }).setOrigin(
      0.5,
    );

    this.addPanelFrame(1064, 17, 119, 48);
    createThaiText(this, 1084, 41, '●', { preset: 'hud', fontSize: '16px', color: '#ffd54f' }).setOrigin(0.5);
    this.coinText = createThaiText(this, 1134, 41, '500', { preset: 'badge', fontSize: '14px', color: '#ffffff' }).setOrigin(
      0.5,
    );

    const gearBg = this.addPanelFrame(1198, 15, 65, 58).setInteractive({ useHandCursor: true });
    createThaiText(this, 1230, 44, '⚙', { preset: 'hud', fontSize: '22px', color: '#ffffff' }).setOrigin(0.5);
    gearBg.on('pointerdown', () => eventBus.emit('menu:open', { menu: 'settings' }));
    this.bag.trackCleanup(() => gearBg.removeAllListeners());
  }

  private buildHospitalHud(): void {
    // Main Mission box (15,119-268,222)
    this.addPanelFrame(15, 119, 253, 103);
    createThaiText(this, 52, 130, t('hud.main_mission'), {
      preset: 'hud',
      fontSize: '15px',
      color: '#ffdb72',
    });
    this.add.circle(34, 176, 8, 0x10224d).setStrokeStyle(2, 0xc7e3ff);
    createThaiText(this, 50, 160, t('hud.first_mission_text'), {
      preset: 'body',
      fontSize: '13px',
      color: '#eef5ff',
      wrapWidth: 205,
    });

    // Hospital Map minimap frame (1056,90-1263,275)
    const mapFrame = this.addPanelFrame(1056, 90, 207, 185).setInteractive({ useHandCursor: true });
    createThaiText(this, 1160, 104, t('hud.hospital_map'), {
      preset: 'hud',
      fontSize: '13px',
      color: '#ffffff',
    }).setOrigin(0.5, 0);
    mapFrame.on('pointerdown', () => eventBus.emit('menu:open', { menu: 'map' }));
    this.bag.trackCleanup(() => mapFrame.removeAllListeners());

    // Bottom-left 4 Dock Buttons: Bag, Skills, Achievement, Learning
    const dockItems: Array<{ id: MenuId; label: string; icon: string }> = [
      { id: 'bag', label: t('hud.dock.bag'), icon: '🎒' },
      { id: 'skills', label: t('hud.dock.skills'), icon: '📘' },
      { id: 'achievement', label: t('hud.dock.achievement'), icon: '🏆' },
      { id: 'learning', label: t('hud.dock.learning'), icon: '📖' },
    ];
    dockItems.forEach((item, index) => {
      const bx = 23 + index * 110;
      const by = 608;
      const btn = this.addPanelFrame(bx, by, 96, 92).setInteractive({ useHandCursor: true });
      createThaiText(this, bx + 48, by + 34, item.icon, { preset: 'hud', fontSize: '26px' }).setOrigin(0.5);
      createThaiText(this, bx + 48, by + 72, item.label, { preset: 'caption', fontSize: '12px', color: '#ffffff' }).setOrigin(
        0.5,
      );
      btn.on('pointerdown', () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('menu:open', { menu: item.id });
      });
      this.bag.trackCleanup(() => btn.removeAllListeners());
    });

    // Bottom-right Dialogue preview panel (821,589-1262,702)
    this.addPanelFrame(821, 589, 441, 113);
    createThaiText(this, 926, 602, t('hud.welcome_title'), {
      preset: 'hud',
      fontSize: '15px',
      color: '#ffffff',
    });
    createThaiText(this, 926, 634, t('hud.welcome_body'), {
      preset: 'body',
      fontSize: '14px',
      color: '#dbeeff',
      wrapWidth: 318,
    });
  }

  private buildXRayHudStub(): void {
    this.addPanelFrame(435, 11, 416, 85);
    createThaiText(this, 643, 36, t('xray.mission_title'), {
      preset: 'hud',
      fontSize: '16px',
      color: '#ffffff',
    }).setOrigin(0.5);
  }

  private buildFooterNotice(): void {
    createThaiText(this, 640, 710, t('app.safety_notice'), {
      preset: 'caption',
      fontSize: '10px',
      color: '#9db7e0',
    }).setOrigin(0.5, 1);
  }

  private buildToastOverlay(): void {
    this.toastBg = this.add.rectangle(640, 128, 560, 44, 0x0d1f48, 0.94).setStrokeStyle(2, 0xffd564).setVisible(false);
    this.toastText = createThaiText(this, 640, 128, '', {
      preset: 'body',
      fontSize: '14px',
      color: '#fff4c8',
      wrapWidth: 530,
      align: 'center',
    })
      .setOrigin(0.5)
      .setVisible(false);
  }

  private showToast(message: string): void {
    this.toastText.setText(message);
    this.toastBg.setVisible(true);
    this.toastText.setVisible(true);
    const timer = this.time.delayedCall(3200, () => {
      if (this.toastBg.active) this.toastBg.setVisible(false);
      if (this.toastText.active) this.toastText.setVisible(false);
    });
    this.bag.trackTimer(timer);
  }

  private toggleSimpleMenuBanner(menu: MenuId): void {
    const nextMenu = gameStore.getActiveMenu() === menu ? null : menu;
    gameStore.setActiveMenu(nextMenu);
    inputManager.setLocked(Boolean(nextMenu));
    this.showToast(nextMenu ? `เปิดเมนู: ${nextMenu.toUpperCase()} (Phase 4 เต็มรูปแบบ)` : `ปิดเมนูแล้ว`);
  }

  private refreshFromStore(): void {
    const profile = gameStore.getProfile();
    const lv = gameStore.getLevelInfo();
    this.levelText.setText(`Lv.${lv.level}  ${t('hud.student_title')}`);
    this.expText.setText(`${lv.currentXp} / ${lv.nextLevelXp}`);
    this.expFill.width = Math.round(266 * Math.min(1, lv.ratio));
    this.heartText.setText(String(this.mode === 'xray' ? 3 : profile.worldStamina));
    this.coinText.setText(profile.coins.toLocaleString('en-US'));
  }

  private addPanelFrame(x: number, y: number, w: number, h: number): Phaser.GameObjects.Rectangle {
    const bg = this.add.rectangle(x, y, w, h, 0x132652, 0.92).setOrigin(0).setStrokeStyle(3, 0x8bc6ff);
    this.add.rectangle(x + 3, y + 3, w - 6, h - 6, 0x0e1d42, 0).setOrigin(0).setStrokeStyle(1, 0x3b649e);
    return bg;
  }

  private maybeAttachReferenceOverlay(): void {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const refMode = params.get('ref');
    if (refMode !== 'hospital' && refMode !== 'xray') return;

    const url = `/__dev_ref/${refMode}.png`;
    if (this.textures.exists(`dev-ref-${refMode}`)) {
      this.add.image(640, 360, `dev-ref-${refMode}`).setDisplaySize(1280, 720).setAlpha(0.5).setDepth(999);
      return;
    }
    this.load.image(`dev-ref-${refMode}`, url);
    this.load.once(`filecomplete-image-dev-ref-${refMode}`, () => {
      if (this.scene.isActive()) {
        this.add.image(640, 360, `dev-ref-${refMode}`).setDisplaySize(1280, 720).setAlpha(0.5).setDepth(999);
      }
    });
    this.load.start();
  }
}
