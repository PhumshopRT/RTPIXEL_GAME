import Phaser from 'phaser';
import { eventBus, type MenuId } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { t } from '../core/i18n';
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import { questSystem } from '../systems/QuestSystem';
import { procedureSystem } from '../systems/ProcedureSystem';
import { DialogueBox } from '../ui/DialogueBox';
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
  private modalContainer?: Phaser.GameObjects.Container;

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
      new XRayHudView(this, this.bag);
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

    if (gameStore.getLoadStatus() === 'corrupt_recovered') {
      this.showToast(t('save.corrupt_recovered'));
    }

    this.refreshFromStore();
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
    this.heartText = createThaiText(this, 1016, 41, '100', { preset: 'badge', fontSize: '14px', color: '#ffffff' }).setOrigin(
      0.5,
    );

    createNineSlicePanel(this, 1064, 17, 119, 48, 'navy');
    if (this.textures.exists('ui-atlas')) {
      this.add.image(1088, 41, 'ui-atlas', 'icon-coin').setDisplaySize(24, 24);
    }
    this.coinText = createThaiText(this, 1140, 41, '500', { preset: 'badge', fontSize: '14px', color: '#ffffff' }).setOrigin(
      0.5,
    );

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
    // Main Mission box (15,119 - 268,222)
    createNineSlicePanel(this, 15, 119, 253, 103, 'navy');
    if (this.textures.exists('ui-atlas')) {
      this.add.image(34, 140, 'ui-atlas', 'icon-clipboard').setDisplaySize(24, 24);
    }
    createThaiText(this, 54, 127, t('hud.main_mission'), {
      preset: 'hud',
      fontSize: '15px',
      color: '#ffdb72',
    });

    this.add.circle(34, 180, 9, 0x10224d).setStrokeStyle(2, 0xc7e3ff);
    if (this.textures.exists('ui-atlas')) {
      this.missionCheckDone = this.add.image(34, 180, 'ui-atlas', 'icon-check').setDisplaySize(18, 18).setVisible(false);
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
      createThaiText(this, bx + 48, by + 72, item.label, {
        preset: 'caption',
        fontSize: '12px',
        color: '#ffffff',
      }).setOrigin(0.5);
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

    if (menu === 'map') {
      this.openFullMapModal();
    } else {
      this.openPlaceholderMenuModal(menu);
    }
  }

  private openFullMapModal(): void {
    const shade = this.add.rectangle(640, 360, 1280, 720, 0x060c20, 0.72).setInteractive();
    const frame = createNineSlicePanel(this, 240, 110, 800, 500, 'navy');
    const title = createThaiText(this, 640, 138, 'แผนที่แผนกรังสีวิทยา (Hospital Campus Map)', {
      preset: 'heading',
      fontSize: '20px',
      color: '#ffd966',
    }).setOrigin(0.5);

    const legend = createThaiText(
      this,
      300,
      195,
      [
        '• อาคารกลาง (RADIOLOGY): ประตูกระจกเดินเข้าล็อบบี้รับใบส่งตรวจที่ Reception & Lightbox',
        '• ลานน้ำพุกลางแจ้ง: คุณหมอหญิง (เควสต์ R/L Marker) และคุณหมอแว่น (ความปลอดภัยรังสี)',
        '• ด้านขวา (ตามป้ายลูกศร): X-Ray Room (พร้อมฝึก), CT Room (ล็อก), MRI Room (ล็อก)',
        '• ด้านซ้าย: ถนนรถพยาบาลและป้ายรถประจำทาง',
      ].join('\n'),
      { preset: 'body', fontSize: '14px', color: '#e6f0ff', wrapWidth: 680, lineSpacing: 8 },
    );

    const closeBtn = createNineSlicePanel(this, 550, 534, 180, 44, {
      variant: 'gold',
      onClick: () => this.closeModalOverlay(),
    });
    const closeLbl = createThaiText(this, 640, 556, t('common.close'), {
      preset: 'hud',
      fontSize: '15px',
      color: '#1b2442',
    }).setOrigin(0.5);

    shade.on('pointerdown', () => this.closeModalOverlay());

    this.modalContainer = this.add
      .container(0, 0, [shade, frame, title, legend, closeBtn, closeLbl])
      .setDepth(80);
  }

  private openPlaceholderMenuModal(menu: MenuId): void {
    const shade = this.add.rectangle(640, 360, 1280, 720, 0x060c20, 0.65).setInteractive();
    const frame = createNineSlicePanel(this, 360, 180, 560, 340, 'navy');
    const title = createThaiText(this, 640, 224, `เมนู: ${menu.toUpperCase()}`, {
      preset: 'heading',
      fontSize: '22px',
      color: '#ffd966',
    }).setOrigin(0.5);
    const note = createThaiText(
      this,
      640,
      305,
      menu === 'bag'
        ? `ไอเทมในกระเป๋า: ${Object.entries(gameStore.getProfile().inventory).map(([k, v]) => `${k} ×${v}`).join(', ')}`
        : 'กำลังปลดล็อกระบบเต็มรูปแบบใน Phase 4',
      { preset: 'body', fontSize: '15px', color: '#e6f0ff', wrapWidth: 480, align: 'center' },
    ).setOrigin(0.5);

    const closeBtn = createNineSlicePanel(this, 560, 446, 160, 42, {
      variant: 'gold',
      onClick: () => this.closeModalOverlay(),
    });
    const closeLbl = createThaiText(this, 640, 467, t('common.close'), {
      preset: 'hud',
      fontSize: '15px',
      color: '#1b2442',
    }).setOrigin(0.5);

    shade.on('pointerdown', () => this.closeModalOverlay());
    this.modalContainer = this.add
      .container(0, 0, [shade, frame, title, note, closeBtn, closeLbl])
      .setDepth(80);
  }

  private closeModalOverlay(): void {
    if (this.modalContainer) {
      for (const child of this.modalContainer.list) {
        child.removeAllListeners();
      }
      this.modalContainer.destroy(true);
      this.modalContainer = undefined;
    }
    gameStore.setActiveMenu(null);
    inputManager.setLocked(gameStore.isDialogueOpen());
  }

  private refreshFromStore(): void {
    const profile = gameStore.getProfile();
    const lv = gameStore.getLevelInfo();
    this.levelText.setText(`Lv.${lv.level}  ${t('hud.student_title')}`);
    this.expText.setText(`${lv.currentXp} / ${lv.nextLevelXp}`);
    this.expFill.width = Math.round(266 * Math.min(1, lv.ratio));
    this.heartText.setText(String(this.mode === 'xray' ? procedureSystem.getSnapshot().heartsRemaining : profile.worldStamina));
    this.coinText.setText(profile.coins.toLocaleString('en-US'));

    if (this.missionText) {
      this.missionText.setText(questSystem.getTrackedObjectiveText());
      const tracked = questSystem.getPrimaryTrackedQuest();
      this.missionCheckDone?.setVisible(!tracked || tracked.kind === 'main' && profile.questStates[tracked.id] === 'completed');
    }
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
