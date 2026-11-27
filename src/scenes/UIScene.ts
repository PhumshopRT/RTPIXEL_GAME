import Phaser from 'phaser';
import { attachDevReferenceOverlay } from '../core/devHooks';
import { eventBus, type MenuId } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { t } from '../core/i18n';
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import { questSystem } from '../systems/QuestSystem';
import { procedureSystem } from '../systems/ProcedureSystem';
import { DialogueBox } from '../ui/DialogueBox';
import { MenuModalRenderer } from '../ui/MenuModals';
import { MinimapWidget } from '../ui/MinimapWidget';
import { createNineSlicePanel } from '../ui/Panel9Slice';
import { TouchControls } from '../ui/TouchControls';
import { XRayHudView } from '../ui/XRayHudView';

interface UIData {
  mode?: 'hospital' | 'xray';
}

/**
 * Parallel HUD & overlay scene running at fixed zoom = 1 on logical 1280x720.
 * Matches REF-HOSPITAL coordinates, self-hosted ui-atlas 9-slice frames & icons,
 * live minimap, typewriter dialogue, touch controls, and clickable Map modal.
 */
export class UIScene extends Phaser.Scene {
  private readonly bag = new SceneDisposalBag();
  private mode: 'hospital' | 'xray' = 'hospital';
  private levelText!: Phaser.GameObjects.Text;
  private expText!: Phaser.GameObjects.Text;
  private expFill!: Phaser.GameObjects.Rectangle;
  private heartText!: Phaser.GameObjects.Text;
  private coinText!: Phaser.GameObjects.Text;
  private missionText?: Phaser.GameObjects.Text;
  private missionCheckDone?: Phaser.GameObjects.Image;
  private minimap?: MinimapWidget;
  private toastText!: Phaser.GameObjects.Text;
  private toastBg!: Phaser.GameObjects.Container;
  private modalRenderer?: MenuModalRenderer;
  private xrayHud?: XRayHudView;
  private mainMissionLabel?: Phaser.GameObjects.Text;
  private dockLabels: Phaser.GameObjects.Text[] = [];
  private lastKnownLevel = 1;

  constructor() {
    super('UIScene');
  }

  init(data?: UIData): void {
    this.mode = data?.mode ?? 'hospital';
  }

  create(): void {
    this.cameras.main.setZoom(1).setRoundPixels(true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.closeModalOverlay();
      this.bag.disposeAll();
    });

    this.buildTopHud();
    if (this.mode === 'hospital') {
      this.buildHospitalHud();
      new TouchControls(this, this.bag);
      new DialogueBox(this, this.bag);
    } else {
      this.xrayHud = new XRayHudView(this, this.bag);
    }
    this.buildFooterNotice();
    this.buildToastOverlay();

    if (import.meta.env.VITE_TEST_HOOKS === '1') {
      attachDevReferenceOverlay(this);
    }

    this.bag.trackCleanup(
      eventBus.on('store:changed', () => {
        if (this.scene.isActive()) this.refreshFromStore();
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('quest:updated', () => {
        if (this.scene.isActive()) this.refreshFromStore();
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('xray:step-updated', () => {
        if (this.scene.isActive()) this.refreshFromStore();
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('world:player-moved', ({ x, y, targetMarkerPos }) => {
        this.minimap?.updatePositions(x, y, targetMarkerPos);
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
        this.handleMenuToggle(menu);
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('menu:close', () => {
        this.closeModalOverlay();
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('input:escape', () => {
        if (!this.scene.isActive()) return;
        if (gameStore.getActiveMenu() !== null) {
          this.closeModalOverlay();
        } else if (this.xrayHud?.closeStationDrawerIfOpen()) {
          return;
        } else if (this.xrayHud?.hasBlockingReviewModal()) {
          return;
        } else if (gameStore.isDialogueOpen()) {
          gameStore.setDialogueOpen(false);
          inputManager.setLocked(false);
          eventBus.emit('dialogue:close');
        } else {
          this.handleMenuToggle('settings');
        }
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('locale:changed', () => {
        if (!this.scene.isActive()) return;
        this.mainMissionLabel?.setText(t('hud.main_mission'));
        const dockKeys = ['hud.dock.bag', 'hud.dock.skills', 'hud.dock.achievement', 'hud.dock.learning'];
        this.dockLabels.forEach((lbl, idx) => lbl.setText(t(dockKeys[idx])));
        this.refreshFromStore();
      }),
    );

    if (gameStore.getLoadStatus() === 'corrupt_recovered') {
      this.showToast(t('save.corrupt_recovered'));
    }

    this.lastKnownLevel = gameStore.getLevelInfo().level;
    this.refreshFromStore();
  }

  private playCelebrateFx(texKey: 'fx-level-up' | 'fx-quest-complete', x: number, y: number): void {
    if (!this.textures.exists(texKey) || !this.scene.isActive()) return;
    if (gameStore.getActiveMenu() !== null || this.xrayHud?.hasBlockingReviewModal()) return;
    const animKey = `${texKey}-anim`;
    if (!this.anims.exists(animKey)) {
      const frames = this.textures
        .get(texKey)
        .getFrameNames()
        .filter((n) => n !== '__BASE');
      if (frames.length > 0) {
        this.anims.create({
          key: animKey,
          frames: frames.map((frame) => ({ key: texKey, frame })),
          frameRate: 24,
          repeat: 0,
        });
      }
    }
    if (!this.anims.exists(animKey)) return;
    // Keep celebratory FX safely beneath Toast (60), StationDrawer (70), MenuModals (82), and ReviewModal (85)
    const fx = this.add.sprite(x, y, texKey).setDepth(48).setScale(0.75);
    fx.play(animKey);
    fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (fx.active) fx.destroy();
    });
  }

  private buildTopHud(): void {
    // Player Card (14,11 - 390,100)
    createNineSlicePanel(this, 14, 11, 376, 89, 'navy');
    this.add.rectangle(58, 55, 68, 68, 0x1e3c78).setStrokeStyle(2, 0x8bc6ff);
    if (this.textures.exists('portrait-student-coat') && this.mode === 'hospital') {
      this.add.image(58, 55, 'portrait-student-coat').setDisplaySize(64, 64);
    } else if (this.textures.exists('portrait-student')) {
      this.add.image(58, 55, 'portrait-student').setDisplaySize(64, 64);
    }

    this.levelText = createThaiText(this, 102, 16, '', {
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

    // Top-right Hearts (942,17 - 1052,65), Coins (1064,17 - 1183,65), Gear (1198,15 - 1263,73)
    createNineSlicePanel(this, 942, 17, 110, 48, 'navy');
    if (this.textures.exists('ui-atlas')) {
      this.add.image(966, 41, 'ui-atlas', 'icon-heart').setDisplaySize(24, 24);
    }
    this.heartText = createThaiText(this, 1016, 41, '100', {
      preset: 'badge',
      fontSize: '14px',
      color: '#ffffff',
    }).setOrigin(0.5);

    createNineSlicePanel(this, 1064, 17, 119, 48, 'navy');
    if (this.textures.exists('ui-atlas')) {
      this.add.image(1088, 41, 'ui-atlas', 'icon-coin').setDisplaySize(24, 24);
    }
    this.coinText = createThaiText(this, 1140, 41, '500', {
      preset: 'badge',
      fontSize: '14px',
      color: '#ffffff',
    }).setOrigin(0.5);

    const gearBtn = createNineSlicePanel(this, 1198, 15, 65, 58, {
      variant: 'navy',
      onClick: () => eventBus.emit('menu:open', { menu: 'settings' }),
    });
    this.bag.trackCleanup(() => gearBtn.destroy());
    if (this.textures.exists('ui-atlas')) {
      this.add.image(1230, 44, 'ui-atlas', 'icon-gear').setDisplaySize(28, 28);
    }
  }

  private buildHospitalHud(): void {
    this.dockLabels = [];
    // Main Mission box (15,119 - 268,222) - clickable to open Quest Log!
    const missionPanel = createNineSlicePanel(this, 15, 119, 253, 103, {
      variant: 'navy',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('menu:open', { menu: 'quest' });
      },
    });
    this.bag.trackCleanup(() => missionPanel.destroy());
    if (this.textures.exists('ui-atlas')) {
      this.add.image(34, 140, 'ui-atlas', 'icon-clipboard').setDisplaySize(24, 24);
    }
    this.mainMissionLabel = createThaiText(this, 54, 127, t('hud.main_mission'), {
      preset: 'hud',
      fontSize: '15px',
      color: '#ffdb72',
    });

    this.add.circle(34, 180, 9, 0x10224d).setStrokeStyle(2, 0xc7e3ff);
    if (this.textures.exists('ui-atlas')) {
      this.missionCheckDone = this.add
        .image(34, 180, 'ui-atlas', 'icon-check')
        .setDisplaySize(18, 18)
        .setVisible(false);
    }
    this.missionText = createThaiText(this, 50, 160, questSystem.getTrackedObjectiveText(), {
      preset: 'body',
      fontSize: '13px',
      color: '#eef5ff',
      wrapWidth: 205,
    });

    // Live clickable Minimap (1056,90 - 1263,275)
    this.minimap = new MinimapWidget(this, this.bag);

    // Bottom-left 4 Dock Buttons: Bag, Skills, Achievement, Learning
    const dockItems: Array<{ id: MenuId; label: string; iconFrame: string }> = [
      { id: 'bag', label: t('hud.dock.bag'), iconFrame: 'icon-bag' },
      { id: 'skills', label: t('hud.dock.skills'), iconFrame: 'icon-skills' },
      { id: 'achievement', label: t('hud.dock.achievement'), iconFrame: 'icon-achievement' },
      { id: 'learning', label: t('hud.dock.learning'), iconFrame: 'icon-learning' },
    ];
    dockItems.forEach((item, index) => {
      const bx = 23 + index * 110;
      const by = 608;
      const btn = createNineSlicePanel(this, bx, by, 96, 92, {
        variant: 'navy',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          eventBus.emit('menu:open', { menu: item.id });
        },
      });
      this.bag.trackCleanup(() => btn.destroy());
      if (this.textures.exists('ui-atlas')) {
        this.add.image(bx + 48, by + 35, 'ui-atlas', item.iconFrame).setDisplaySize(40, 40);
      }
      const dockTxt = createThaiText(this, bx + 48, by + 72, item.label, {
        preset: 'caption',
        fontSize: '12px',
        color: '#ffffff',
      }).setOrigin(0.5);
      this.dockLabels.push(dockTxt);
    });
  }

  private buildFooterNotice(): void {
    createThaiText(this, 640, 712, t('app.safety_notice'), {
      preset: 'caption',
      fontSize: '10px',
      color: '#a8c2ec',
      stroke: '#0a1430',
      strokeThickness: 2,
    }).setOrigin(0.5, 1);
  }

  private buildToastOverlay(): void {
    this.toastBg = createNineSlicePanel(this, 360, 108, 560, 46, 'navy').setDepth(60).setVisible(false);
    this.toastText = createThaiText(this, 640, 131, '', {
      preset: 'body',
      fontSize: '14px',
      color: '#fff4c8',
      wrapWidth: 530,
      align: 'center',
    })
      .setOrigin(0.5)
      .setDepth(61)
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

  private handleMenuToggle(menu: MenuId): void {
    const currently = gameStore.getActiveMenu();
    if (currently === menu) {
      this.closeModalOverlay();
      return;
    }
    this.closeModalOverlay();
    gameStore.setActiveMenu(menu);
    inputManager.setLocked(true);

    this.modalRenderer = new MenuModalRenderer(this, () => this.closeModalOverlay());
    this.modalRenderer.renderMenu(menu);
  }

  private closeModalOverlay(): void {
    this.modalRenderer?.destroy();
    this.modalRenderer = undefined;
    gameStore.setActiveMenu(null);
    inputManager.setLocked(gameStore.isDialogueOpen() || Boolean(this.xrayHud?.hasBlockingReviewModal()));
  }

  private refreshFromStore(): void {
    const profile = gameStore.getProfile();
    const lv = gameStore.getLevelInfo();
    if (lv.level > this.lastKnownLevel) {
      this.playCelebrateFx('fx-level-up', 640, 240);
    }
    this.lastKnownLevel = lv.level;
    this.levelText.setText(`Lv.${lv.level}  ${t('hud.student_title')}`);
    this.expText.setText(`${lv.currentXp} / ${lv.nextLevelXp}`);
    this.expFill.width = Math.round(266 * Math.min(1, lv.ratio));
    this.heartText.setText(
      String(this.mode === 'xray' ? procedureSystem.getSnapshot().heartsRemaining : profile.worldStamina),
    );
    this.coinText.setText(profile.coins.toLocaleString('en-US'));

    if (this.missionText) {
      this.missionText.setText(questSystem.getTrackedObjectiveText());
      const tracked = questSystem.getPrimaryTrackedQuest();
      this.missionCheckDone?.setVisible(
        !tracked || (tracked.kind === 'main' && profile.questStates[tracked.id] === 'completed'),
      );
    }
  }
}
