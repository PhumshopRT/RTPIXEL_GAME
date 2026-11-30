import Phaser from 'phaser';
import { attachDevReferenceOverlay } from '../core/devHooks';
import { eventBus, type MenuId } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { t, getLocale } from '../core/i18n';
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import { truncateThaiGraphemes } from '../core/thaiWrap';
import { hotbarSystem } from '../systems/HotbarSystem';
import { questSystem } from '../systems/QuestSystem';
import { procedureSystem } from '../systems/ProcedureSystem';
import { skillTreeSystem } from '../systems/SkillTreeSystem';
import { DialogueBox } from '../ui/DialogueBox';
import { FxManager } from '../ui/FxManager';
import { MenuModalRenderer } from '../ui/MenuModals';
import { MinimapWidget } from '../ui/MinimapWidget';
import { createNineSlicePanel } from '../ui/Panel9Slice';
import { DungeonOverlayView } from '../ui/modals/DungeonOverlayView';
import { FellowPartyModalView } from '../ui/modals/FellowPartyModalView';
import { QaLabOverlayModal } from '../ui/modals/QaLabModalView';
import { ShopCraftOverlayModal } from '../ui/modals/ShopCraftModalView';
import { TouchControls } from '../ui/TouchControls';
import { XRayHudView } from '../ui/XRayHudView';

interface UIData {
  mode?: 'hospital' | 'xray' | 'dungeon';
}

/**
 * Parallel HUD & overlay scene running at fixed zoom = 1 on logical 1280x720.
 * Matches REF-HOSPITAL coordinates, self-hosted ui-atlas 9-slice frames & icons,
 * live minimap, typewriter dialogue, touch controls, and clickable Map modal.
 */
export class UIScene extends Phaser.Scene {
  private readonly bag = new SceneDisposalBag();
  private mode: 'hospital' | 'xray' | 'dungeon' = 'hospital';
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
  private shopCraftModal?: ShopCraftOverlayModal;
  private qaLabModal?: QaLabOverlayModal;
  private fellowPartyModal?: FellowPartyModalView;
  private dungeonOverlay?: DungeonOverlayView;
  private dungeonStageText?: Phaser.GameObjects.Text;
  private dungeonTargetText?: Phaser.GameObjects.Text;
  private dungeonTargetFill?: Phaser.GameObjects.Rectangle;
  private dungeonBreakFill?: Phaser.GameObjects.Rectangle;
  private dungeonFellowText?: Phaser.GameObjects.Text;
  private dungeonFocusFill?: Phaser.GameObjects.Rectangle;
  private dungeonFocusText?: Phaser.GameObjects.Text;
  private dungeonUltText?: Phaser.GameObjects.Text;
  private dungeonDashText?: Phaser.GameObjects.Text;
  private dungeonShield = 100;
  private xrayHud?: XRayHudView;
  private fxManager?: FxManager;
  private mainMissionLabel?: Phaser.GameObjects.Text;
  private dockLabels: Phaser.GameObjects.Text[] = [];
  private hotbarContainer?: Phaser.GameObjects.Container;
  private hotbarCooldownTimer?: Phaser.Time.TimerEvent;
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
      this.dungeonOverlay?.destroy();
      this.dungeonOverlay = undefined;
      this.bag.disposeAll();
    });

    this.buildTopHud();
    if (this.mode === 'hospital') {
      this.buildHospitalHud();
      new TouchControls(this, this.bag);
      new DialogueBox(this, this.bag);
    } else if (this.mode === 'dungeon') {
      this.buildDungeonHud();
      new TouchControls(this, this.bag, 'dungeon');
      this.dungeonOverlay = new DungeonOverlayView(this);
    } else {
      this.xrayHud = new XRayHudView(this, this.bag);
    }
    this.buildFooterNotice();
    this.buildToastOverlay();
    this.fxManager = new FxManager(this, this.bag, 'hud');

    this.bag.trackCleanup(
      eventBus.on('fx:play', ({ fxId, x, y, layer, critical, scale }) => {
        if (!this.scene.isActive()) return;
        const resolvedLayer = layer ?? (this.mode === 'hospital' ? 'hud_below_modal' : 'world_actor_over');
        if (resolvedLayer === 'hud_below_modal') {
          this.fxManager?.playBurst(fxId, x, y, { layer: 'hud_below_modal', critical, scale });
        }
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('hotbar:triggerSlot', ({ slotIndex }) => {
        if (!this.scene.isActive() || this.mode !== 'hospital') return;
        const pos = gameStore.getProfile().worldPositions.hospital ?? { x: 640, y: 360 };
        const res = hotbarSystem.triggerSlot(slotIndex, Date.now(), pos);
        if (!res.fired && res.reason === 'on_cooldown' && res.remainingMs) {
          const sec = (res.remainingMs / 1000).toFixed(1);
          eventBus.emit('toast:show', {
            message: getLocale() === 'en' ? `Cooldown: ${sec}s` : `สกิลกำลังคูลดาวน์ (${sec} วิ)`,
            tone: 'warning',
          });
        }
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('hotbar:triggered', () => {
        if (!this.scene.isActive()) return;
        this.refreshHotbarStrip();
      }),
    );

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
      eventBus.on('shop:open', ({ shopId }) => {
        if (!this.scene.isActive()) return;
        this.closeModalOverlay();
        inputManager.setLocked(true);
        this.shopCraftModal = new ShopCraftOverlayModal(this, () => this.closeModalOverlay());
        this.shopCraftModal.openShop(shopId);
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('craft:open', () => {
        if (!this.scene.isActive()) return;
        this.closeModalOverlay();
        inputManager.setLocked(true);
        this.shopCraftModal = new ShopCraftOverlayModal(this, () => this.closeModalOverlay());
        this.shopCraftModal.openCraft();
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('qa:open', ({ caseId }) => {
        if (!this.scene.isActive()) return;
        this.closeModalOverlay();
        inputManager.setLocked(true);
        this.qaLabModal = new QaLabOverlayModal(this, () => this.closeModalOverlay());
        this.qaLabModal.open(caseId);
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('party:open', () => {
        if (!this.scene.isActive()) return;
        this.closeModalOverlay();
        inputManager.setLocked(true);
        this.fellowPartyModal = new FellowPartyModalView(this, () => this.closeModalOverlay());
        this.fellowPartyModal.open();
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('dungeon:hudUpdate', (snap) => {
        if (!this.scene.isActive() || this.mode !== 'dungeon') return;
        this.dungeonShield = snap.shield;
        this.heartText.setText(String(snap.shield));
        const shutterBadge =
          snap.shutterSolvedCount !== undefined && snap.shutterSolvedCount > 0
            ? `  |  Shutter ${Math.min(2, snap.shutterSolvedCount)}/2`
            : '';
        const bossTag = snap.bossCounterActive ? '  |  ★ COUNTER!' : '';
        this.dungeonStageText?.setText(
          `Stage ${snap.stage}/${snap.totalStages}: ${snap.stageTitle}  |  Hits: ${snap.hitsTaken}${shutterBadge}${bossTag}`,
        );
        const targetLabel = snap.chestWaiting
          ? getLocale() === 'en'
            ? '✦ Boss Defeated — Open Loot Chest (E/Space)'
            : '✦ ปราบบอสแล้ว — กด E/Space หรือคลิกหีบสมบัติ'
          : `${snap.targetName} (${snap.targetHp}/${snap.targetMaxHp})`;
        this.dungeonTargetText?.setText(targetLabel);
        if (this.dungeonTargetFill) {
          const pct = snap.chestWaiting
            ? 1
            : snap.targetMaxHp > 0
              ? Math.max(0, Math.min(1, snap.targetHp / snap.targetMaxHp))
              : 0;
          this.dungeonTargetFill.width = Math.round(420 * pct);
          this.dungeonTargetFill.setFillStyle(snap.chestWaiting ? 0xffd447 : 0xef4d65);
        }
        if (this.dungeonBreakFill) {
          const bpct = Math.max(0, Math.min(1, (snap.breakGauge ?? 0) / 100));
          this.dungeonBreakFill.width = Math.round(420 * bpct);
        }
        const alara = Math.round(snap.alaraFocus ?? 50);
        if (this.dungeonFocusFill) {
          this.dungeonFocusFill.width = Math.round(136 * Math.max(0, Math.min(1, alara / 100)));
        }
        this.dungeonFocusText?.setText(`ALARA ${alara}`);
        const ult = Math.round(snap.ultGauge ?? 0);
        this.dungeonUltText?.setText(`ULT ${ult}%`).setColor(ult >= 100 ? '#ffd447' : '#d9e8ff');
        const dc = snap.dashCharges ?? 2;
        const dm = snap.maxDashCharges ?? 2;
        this.dungeonDashText?.setText(`DASH ${'●'.repeat(dc)}${'○'.repeat(Math.max(0, dm - dc))}`);
        this.dungeonFellowText?.setText(
          `AI Fellows: ${snap.fellowNames.join(' · ') || 'Solo'}\nEnemies Left: ${snap.enemiesRemaining}  |  Time: ${snap.elapsedSec}s`,
        );
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('dungeon:burstPrompt', (payload) => {
        if (!this.scene.isActive() || this.mode !== 'dungeon') return;
        this.dungeonOverlay?.showBurst(payload);
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('dungeon:debrief', (report) => {
        if (!this.scene.isActive() || this.mode !== 'dungeon') return;
        this.dungeonOverlay?.showDebrief(report);
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('input:escape', () => {
        if (!this.scene.isActive()) return;
        if (
          gameStore.getActiveMenu() !== null ||
          this.shopCraftModal?.isOpen() ||
          this.qaLabModal?.isOpen() ||
          this.fellowPartyModal?.isOpen()
        ) {
          this.closeModalOverlay();
        } else if (this.xrayHud?.closeStationDrawerIfOpen()) {
          return;
        } else if (this.xrayHud?.hasBlockingReviewModal() || this.dungeonOverlay?.isOpen()) {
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
    if (!this.scene.isActive()) return;
    if (
      gameStore.getActiveMenu() !== null ||
      this.shopCraftModal?.isOpen() ||
      this.qaLabModal?.isOpen() ||
      this.fellowPartyModal?.isOpen() ||
      this.dungeonOverlay?.isOpen() ||
      this.xrayHud?.hasBlockingReviewModal()
    ) {
      return;
    }
    this.fxManager?.playBurst(texKey, x, y, { layer: 'hud_below_modal', scale: 0.75, critical: false });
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

    createThaiText(this, 102, 45, 'EXP', { preset: 'badge', fontSize: '12px', color: '#7dd7ff' });
    this.expText = createThaiText(this, 374, 45, '0 / 100', {
      preset: 'badge',
      fontSize: '12px',
      color: '#d9ecff',
    }).setOrigin(1, 0);

    this.add.rectangle(102, 80, 270, 10, 0x0b1736).setOrigin(0, 0.5).setStrokeStyle(1, 0x4b70aa);
    this.expFill = this.add.rectangle(104, 80, 0, 6, 0x3ec8ff).setOrigin(0, 0.5);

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

    // Live clickable Minimap (1056,90 - 1263,275) + Instant Atlas/Warp & Dungeon Quick Pills
    this.minimap = new MinimapWidget(this, this.bag);

    const atlasBtn = createNineSlicePanel(this, 1056, 282, 207, 34, {
      variant: 'gold',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('menu:open', { menu: 'map' });
      },
    });
    this.bag.trackCleanup(() => atlasBtn.destroy());
    createThaiText(this, 1159, 299, '✦ วาร์ป / แผนที่ (M)', {
      preset: 'hud',
      fontSize: '12px',
      color: '#19223d',
    }).setOrigin(0.5);

    const partyBtn = createNineSlicePanel(this, 1056, 320, 207, 32, {
      variant: 'navy',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('party:open');
      },
    });
    this.bag.trackCleanup(() => partyBtn.destroy());
    createThaiText(this, 1159, 336, '◈ ดันเจี้ยน & AI (P)', {
      preset: 'caption',
      fontSize: '11px',
      color: '#88f4ff',
    }).setOrigin(0.5);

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

  private buildDungeonHud(): void {
    // Top-center Stage + Active Target HP & Break Gauge Card (410, 14, width 460, height 92)
    createNineSlicePanel(this, 410, 14, 460, 92, 'navy');
    this.dungeonStageText = createThaiText(this, 640, 22, 'Stage 1/4: Scatter Phantom Crypt', {
      preset: 'caption',
      fontSize: '11px',
      color: '#9ee7ff',
    }).setOrigin(0.5, 0);
    this.dungeonTargetText = createThaiText(this, 640, 44, 'Target Ready', {
      preset: 'hud',
      fontSize: '13px',
      color: '#ffdb72',
    }).setOrigin(0.5, 0);
    this.add.rectangle(430, 74, 420, 11, 0x0b152a).setOrigin(0, 0.5).setStrokeStyle(1, 0x4b70aa);
    this.dungeonTargetFill = this.add.rectangle(430, 74, 420, 9, 0xef4d65).setOrigin(0, 0.5);
    this.add.rectangle(430, 88, 420, 5, 0x0b152a).setOrigin(0, 0.5).setStrokeStyle(1, 0x2c4775);
    this.dungeonBreakFill = this.add.rectangle(430, 88, 0, 4, 0xffd447).setOrigin(0, 0.5);

    // Left AI Clinical Fellows Card (14, 114, width 340, height 82)
    createNineSlicePanel(this, 14, 114, 340, 82, 'navy');
    this.dungeonFellowText = createThaiText(this, 28, 122, 'AI Fellows Ready', {
      preset: 'caption',
      fontSize: '11px',
      color: '#8ef8c8',
      wrapWidth: 312,
      lineSpacing: 3,
    });

    // Combat V2 Gauge Strip: ALARA Focus + Ult % + Dash Pips (14, 202, width 340, height 44)
    createNineSlicePanel(this, 14, 202, 340, 44, 'navy');
    this.dungeonFocusText = createThaiText(this, 26, 210, 'ALARA 50', {
      preset: 'caption',
      fontSize: '10px',
      color: '#6fe3c1',
    });
    this.add.rectangle(26, 232, 136, 7, 0x0b152a).setOrigin(0, 0.5).setStrokeStyle(1, 0x2e6478);
    this.dungeonFocusFill = this.add.rectangle(26, 232, 68, 5, 0x4ce08a).setOrigin(0, 0.5);
    this.dungeonUltText = createThaiText(this, 184, 217, 'ULT 0%', {
      preset: 'hud',
      fontSize: '11px',
      color: '#d9e8ff',
    }).setInteractive({ useHandCursor: true });
    this.dungeonUltText.on('pointerdown', () => eventBus.emit('dungeon:combatAction', { action: 'ult' }));
    this.dungeonDashText = createThaiText(this, 262, 217, 'DASH ●●', {
      preset: 'hud',
      fontSize: '11px',
      color: '#88c8ff',
    }).setInteractive({ useHandCursor: true });
    this.dungeonDashText.on('pointerdown', () => eventBus.emit('dungeon:combatAction', { action: 'dodge' }));

    // Bottom Center Primary Fire Button + Top-Right Retreat
    const fireBtn = createNineSlicePanel(this, 510, 622, 260, 52, {
      variant: 'gold',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('dungeon:combatAction', { action: 'shoot' });
      },
    });
    this.bag.trackCleanup(() => fireBtn.destroy());
    createThaiText(this, 640, 648, '⚡ Collimator Beam (Space)', {
      preset: 'hud',
      fontSize: '13px',
      color: '#19223d',
    }).setOrigin(0.5);

    const exitBtn = createNineSlicePanel(this, 1054, 622, 208, 52, {
      variant: 'navy',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('dungeon:combatAction', { action: 'retreat' });
      },
    });
    this.bag.trackCleanup(() => exitBtn.destroy());
    createThaiText(this, 1158, 648, '← ออกจากดันเจี้ยน', {
      preset: 'hud',
      fontSize: '12px',
      color: '#e5f1ff',
    }).setOrigin(0.5);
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
    this.shopCraftModal?.destroy();
    this.shopCraftModal = undefined;
    this.qaLabModal?.destroy();
    this.qaLabModal = undefined;
    this.fellowPartyModal?.destroy();
    this.fellowPartyModal = undefined;
    gameStore.setActiveMenu(null);
    inputManager.setLocked(
      gameStore.isDialogueOpen() ||
        Boolean(this.xrayHud?.hasBlockingReviewModal()) ||
        Boolean(this.dungeonOverlay?.isOpen()),
    );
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
      String(
        this.mode === 'xray'
          ? procedureSystem.getSnapshot().heartsRemaining
          : this.mode === 'dungeon'
            ? this.dungeonShield
            : profile.worldStamina,
      ),
    );
    this.coinText.setText(profile.coins.toLocaleString('en-US'));
    if (this.mode === 'hospital' || this.mode === 'dungeon') {
      this.refreshHotbarStrip();
    }

    if (this.missionText) {
      this.missionText.setText(questSystem.getTrackedObjectiveText());
      const tracked = questSystem.getPrimaryTrackedQuest();
      this.missionCheckDone?.setVisible(
        !tracked || (tracked.kind === 'main' && profile.questStates[tracked.id] === 'completed'),
      );
    }
  }

  private refreshHotbarStrip(): void {
    this.hotbarCooldownTimer?.remove(false);
    this.hotbarCooldownTimer = undefined;
    this.hotbarContainer?.destroy(true);
    this.hotbarContainer = undefined;
    const slots = gameStore.getProfile().hotbarSlots;
    if (!slots.some((s) => Boolean(s))) return;

    const isCoarse =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window || window.innerWidth <= 960);
    const isEn = getLocale() === 'en';
    const slotSize = isCoarse ? 82 : 44;
    const stride = isCoarse ? 88 : 50;
    const nowMs = Date.now();
    let anyOnCooldown = false;

    const objs: Phaser.GameObjects.GameObject[] = [];
    for (let i = 0; i < 6; i++) {
      let sx: number;
      let sy: number;
      if (isCoarse) {
        if (this.mode === 'dungeon') {
          sx = 180 + (i % 3) * stride;
          sy = 524 + Math.floor(i / 3) * stride;
        } else {
          sx = 706 + i * stride;
          sy = 610;
        }
      } else {
        sx = (this.mode === 'dungeon' ? 32 : 478) + i * stride;
        sy = 640;
      }

      const skillId = slots[i];
      const def = skillId ? skillTreeSystem.getSkill(skillId) : undefined;
      const cd = hotbarSystem.getSlotCooldownState(i, nowMs);
      if (cd.remainingMs > 0) anyOnCooldown = true;

      const panel = createNineSlicePanel(this, sx, sy, slotSize, slotSize, {
        variant: def && cd.remainingMs === 0 ? 'gold' : 'navy',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          eventBus.emit('hotbar:triggerSlot', { slotIndex: i, skillId: skillId ?? '' });
        },
      });
      objs.push(panel);

      objs.push(
        createThaiText(this, sx + slotSize / 2, sy + (isCoarse ? 20 : 12), `${i + 1}`, {
          preset: 'badge',
          fontSize: isCoarse ? '14px' : '10px',
          color: def && cd.remainingMs === 0 ? '#19223d' : '#7ea8dc',
        }).setOrigin(0.5),
      );

      if (def) {
        const rawName = isEn ? def.nameEn : def.nameTh;
        const shortName = truncateThaiGraphemes(rawName, isCoarse ? 7 : 5);
        objs.push(
          createThaiText(this, sx + slotSize / 2, sy + (isCoarse ? 52 : 30), shortName, {
            preset: 'caption',
            fontSize: isCoarse ? '12px' : '8px',
            color: cd.remainingMs > 0 ? '#b7cfff' : '#19223d',
          }).setOrigin(0.5),
        );
      }

      if (cd.remainingMs > 0) {
        const shadeH = Math.max(8, Math.round((slotSize - 4) * cd.ratio));
        objs.push(this.add.rectangle(sx + 2, sy + slotSize - 2, slotSize - 4, shadeH, 0x09132c, 0.72).setOrigin(0, 1));
        objs.push(
          createThaiText(this, sx + slotSize / 2, sy + slotSize / 2, `${Math.ceil(cd.remainingMs / 1000)}s`, {
            preset: 'badge',
            fontSize: isCoarse ? '16px' : '12px',
            color: '#ffd54f',
            stroke: '#0b142c',
            strokeThickness: 3,
          }).setOrigin(0.5),
        );
      }
    }

    this.hotbarContainer = this.add.container(0, 0, objs).setDepth(32);

    if (anyOnCooldown) {
      this.hotbarCooldownTimer = this.time.delayedCall(250, () => {
        if (this.scene.isActive() && (this.mode === 'hospital' || this.mode === 'dungeon')) {
          this.refreshHotbarStrip();
        }
      });
      this.bag.trackTimer(this.hotbarCooldownTimer);
    }
  }
}
