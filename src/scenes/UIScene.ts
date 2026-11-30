import Phaser from 'phaser';
import { attachDevReferenceOverlay } from '../core/devHooks';
import { eventBus, type MenuId } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale, t } from '../core/i18n';
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import { hotbarSystem } from '../systems/HotbarSystem';
import { procedureSystem } from '../systems/ProcedureSystem';
import { questSystem } from '../systems/QuestSystem';
import { CombatHotbarView } from '../ui/CombatHotbarView';
import { CombatHudView } from '../ui/CombatHudView';
import { DialogueBox } from '../ui/DialogueBox';
import { FxManager } from '../ui/FxManager';
import { MenuModalRenderer } from '../ui/MenuModals';
import { MinimapWidget } from '../ui/MinimapWidget';
import { createNineSlicePanel } from '../ui/Panel9Slice';
import { TouchControls } from '../ui/TouchControls';
import { XRayHudView } from '../ui/XRayHudView';
import { DungeonOverlayView } from '../ui/modals/DungeonOverlayView';
import { FellowPartyModalView } from '../ui/modals/FellowPartyModalView';
import { QaLabOverlayModal } from '../ui/modals/QaLabModalView';
import { ShopCraftOverlayModal } from '../ui/modals/ShopCraftModalView';

interface UIData {
  mode?: 'hospital' | 'xray' | 'dungeon';
}

function mapRejectionReasonThai(reason: string, isEn: boolean, remainingMs?: number): string {
  if (reason === 'insufficient_energy' || reason === 'insufficient_gauge') {
    return isEn ? 'Not enough Energy!' : 'EN ไม่พอสำหรับสกิลนี้';
  }
  if (reason === 'on_cooldown') {
    const sec = remainingMs ? ` (${(remainingMs / 1000).toFixed(1)}s)` : '';
    return isEn ? `On Cooldown${sec}` : `กำลังคูลดาวน์${sec}`;
  }
  if (reason === 'not_learned') {
    return isEn ? 'Skill locked' : 'สกิลยังไม่ปลดล็อก';
  }
  if (reason === 'out_of_stock') {
    return isEn ? 'No utility items left' : 'ไอเทมฟื้นฟูหมด';
  }
  if (reason === 'empty_slot') {
    return isEn ? 'Slot is empty' : 'ช่องสกิลยังว่าง';
  }
  if (reason === 'out_of_range') {
    return isEn ? 'Out of range' : 'เป้าหมายอยู่นอกระยะ';
  }
  return isEn ? `Cannot cast (${reason})` : 'ไม่สามารถใช้สกิลได้ในขณะนี้';
}

/**
 * Parallel HUD & overlay scene running at fixed zoom = 1 on logical 1280x720.
 * Hosts HospitalWorld HUD, XRayRoom HUD, or CombatHudView + CombatHotbarView + TouchControls + DungeonOverlayView.
 */
export class UIScene extends Phaser.Scene {
  private readonly bag = new SceneDisposalBag();
  private mode: 'hospital' | 'xray' | 'dungeon' = 'hospital';
  private levelText?: Phaser.GameObjects.Text;
  private expText?: Phaser.GameObjects.Text;
  private expFill?: Phaser.GameObjects.Rectangle;
  private heartText?: Phaser.GameObjects.Text;
  private coinText?: Phaser.GameObjects.Text;
  private missionText?: Phaser.GameObjects.Text;
  private missionCheckDone?: Phaser.GameObjects.Image;
  private minimap?: MinimapWidget;
  private toastText?: Phaser.GameObjects.Text;
  private toastBg?: Phaser.GameObjects.Container;
  private levelUpBanner?: Phaser.GameObjects.Container;
  private levelUpTween?: Phaser.Tweens.Tween;
  private modalRenderer?: MenuModalRenderer;
  private shopCraftModal?: ShopCraftOverlayModal;
  private qaLabModal?: QaLabOverlayModal;
  private fellowPartyModal?: FellowPartyModalView;
  private dungeonOverlay?: DungeonOverlayView;
  private combatHud?: CombatHudView;
  private combatHotbar?: CombatHotbarView;
  private xrayHud?: XRayHudView;
  private fxManager?: FxManager;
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
      this.levelUpTween?.stop();
      this.levelUpTween = undefined;
      this.levelUpBanner?.destroy(true);
      this.levelUpBanner = undefined;
      this.dungeonOverlay?.destroy();
      this.dungeonOverlay = undefined;
      this.combatHud?.destroy();
      this.combatHud = undefined;
      this.combatHotbar?.destroy();
      this.combatHotbar = undefined;
      this.levelText = undefined;
      this.expText = undefined;
      this.expFill = undefined;
      this.heartText = undefined;
      this.coinText = undefined;
      this.missionText = undefined;
      this.missionCheckDone = undefined;
      this.minimap = undefined;
      this.toastBg = undefined;
      this.toastText = undefined;
      this.xrayHud = undefined;
      this.fxManager = undefined;
      this.mainMissionLabel = undefined;
      this.dockLabels = [];
      this.bag.disposeAll();
    });

    this.buildTopHud();
    if (this.mode === 'hospital') {
      this.buildHospitalHud();
      new TouchControls(this, this.bag);
      new DialogueBox(this, this.bag);
    } else if (this.mode === 'dungeon') {
      this.combatHud = new CombatHudView(this, this.bag);
      new TouchControls(this, this.bag, 'dungeon');
      this.dungeonOverlay = new DungeonOverlayView(this);
    } else {
      this.xrayHud = new XRayHudView(this, this.bag);
    }

    if (this.mode === 'hospital' || this.mode === 'dungeon') {
      this.combatHotbar = new CombatHotbarView(this, this.bag, this.mode);
    }

    this.buildFooterNotice();
    this.buildToastOverlay();
    this.fxManager = new FxManager(this, this.bag, 'hud');

    this.bag.trackCleanup(
      eventBus.on('fx:play', ({ fxId, x, y, layer, critical, scale }) => {
        if (!this.scene.isActive()) return;
        const resolvedLayer = layer ?? (this.mode === 'hospital' ? 'hud_below_modal' : 'fx-high');
        if (resolvedLayer === 'hud_below_modal') {
          this.fxManager?.playBurst(fxId, x, y, { layer: 'hud_below_modal', critical, scale });
        }
      }),
    );

    if (import.meta.env.VITE_TEST_HOOKS === '1') {
      attachDevReferenceOverlay(this);
      this.bag.trackCleanup(
        eventBus.on('debug:toggle-physics', () => {
          if (this.scene.isActive()) {
            this.fxManager?.toggleDebugOverlay();
          }
        }),
      );
    }

    this.bag.trackCleanup(
      eventBus.on('hotbar:triggerSlot', ({ slotIndex }) => {
        if (!this.scene.isActive() || this.mode !== 'hospital') return;
        const pos = gameStore.getProfile().worldPositions.hospital ?? { x: 640, y: 360 };
        const res = hotbarSystem.triggerSlot(slotIndex, Date.now(), pos);
        if (!res.fired && res.reason) {
          const isEn = getLocale() === 'en';
          this.combatHotbar?.showRejection(
            `slot:${slotIndex}`,
            mapRejectionReasonThai(res.reason, isEn, res.remainingMs),
          );
        }
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('hotbar:triggered', () => {
        if (!this.scene.isActive()) return;
        this.combatHotbar?.refresh();
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('combat:skillRejected', ({ skillId, reason, remainingMs }) => {
        if (!this.scene.isActive() || this.mode !== 'dungeon') return;
        const isEn = getLocale() === 'en';
        const idx = gameStore.getProfile().hotbarSlots.indexOf(skillId);
        const key = idx === 6 || reason === 'out_of_stock' ? 'utility' : idx >= 0 ? `slot:${idx}` : 'attack';
        this.combatHotbar?.showRejection(key, mapRejectionReasonThai(reason, isEn, remainingMs));
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('combat:energyChanged', ({ energy, maxEnergy }) => {
        if (!this.scene.isActive() || this.mode !== 'dungeon') return;
        this.combatHotbar?.updateCombatState({ energy, maxEnergy });
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('combat:consumableUsed', ({ itemId, cooldownMs }) => {
        if (!this.scene.isActive() || this.mode !== 'dungeon') return;
        this.combatHotbar?.updateCombatState({
          utilityItemId: itemId,
          utilityCooldownMs: cooldownMs,
          utilityTotalCdMs: Math.max(1000, cooldownMs),
        });
      }),
    );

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
        this.combatHud?.updateSnapshot(snap);
        this.combatHotbar?.updateCombatState({
          energy: snap.energy ?? 100,
          maxEnergy: snap.maxEnergy ?? 100,
          ultGauge: snap.ultGauge ?? 0,
        });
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
        inputManager.setLocked(true);
        this.dungeonOverlay?.showDebrief(report);
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('combat:defeated', (payload) => {
        if (!this.scene.isActive() || this.mode !== 'dungeon') return;
        inputManager.setLocked(true);
        this.dungeonOverlay?.showDefeat(payload);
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
    } else if (this.mode === 'hospital' || this.mode === 'dungeon') {
      const mig = hotbarSystem.consumeMigrationNotice();
      if (mig.show) {
        const isEn = getLocale() === 'en';
        this.showToast(
          isEn
            ? 'Hotbar upgraded to 7 slots ([1-5][Ult][Utility])! Check Skills (K) to review.'
            : 'อัปเกรด Hotbar เป็น 7 ช่อง ([1-5][Ult][Utility]) แล้ว — ตรวจสอบการจัดสกิลได้ที่ปุ่ม K',
        );
      }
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
    this.fxManager?.playBurst(texKey, x, y, { layer: 'hud_below_modal', scale: 1, critical: false });
  }

  private showNonBlockingLevelUpBanner(newLevel: number): void {
    if (!this.scene.isActive()) return;
    this.levelUpTween?.stop();
    this.levelUpBanner?.destroy(true);

    const isEn = getLocale() === 'en';
    const bg = createNineSlicePanel(this, -170, -24, 340, 48, 'gold');
    const lbl = createThaiText(
      this,
      0,
      0,
      isEn ? `★ LEVEL UP! Lv.${newLevel} (+1 SP)` : `★ เลเวลอัป! Lv.${newLevel} (+1 SP)`,
      {
        preset: 'heading',
        fontSize: '15px',
        color: '#19223d',
      },
    ).setOrigin(0.5);

    const banner = this.add.container(640, 146, [bg, lbl]).setDepth(55);
    this.levelUpBanner = banner;

    const reduced = gameStore.getProfile().settings.reducedMotion;
    if (reduced) {
      const tmr = this.time.delayedCall(2000, () => {
        if (banner.scene) banner.destroy(true);
        if (this.levelUpBanner === banner) this.levelUpBanner = undefined;
      });
      this.bag.trackTimer(tmr);
      return;
    }

    this.levelUpTween = this.tweens.add({
      targets: banner,
      y: 132,
      alpha: { from: 1, to: 0 },
      delay: 1500,
      duration: 700,
      onComplete: () => {
        if (banner.scene) banner.destroy(true);
        if (this.levelUpBanner === banner) this.levelUpBanner = undefined;
      },
    });
  }

  private buildTopHud(): void {
    if (this.mode !== 'dungeon') {
      // Player Card (14,11 - 390,100) for Hospital & XRay scenes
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

      // Top-right Hearts (942,17 - 1052,65)
      createNineSlicePanel(this, 942, 17, 110, 48, 'navy');
      if (this.textures.exists('ui-atlas')) {
        this.add.image(966, 41, 'ui-atlas', 'icon-heart').setDisplaySize(24, 24);
      }
      this.heartText = createThaiText(this, 1016, 41, '100', {
        preset: 'badge',
        fontSize: '14px',
        color: '#ffffff',
      }).setOrigin(0.5);
    }

    // Top-right Coins (1064,17 - 1183,65) & Gear (1198,15 - 1263,73)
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

    // Bottom-left 4 Dock Buttons: Bag, Skills, Achievement, Learning (Hospital only — never in dungeon)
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
    this.toastBg = createNineSlicePanel(this, 360, 114, 560, 44, 'navy').setDepth(60).setVisible(false);
    this.toastText = createThaiText(this, 640, 136, '', {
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
    if (!this.toastText?.active || !this.toastBg?.active) return;
    this.toastText.setText(message);
    this.toastBg.setVisible(true);
    this.toastText.setVisible(true);
    const timer = this.time.delayedCall(3200, () => {
      if (this.toastBg?.active) this.toastBg.setVisible(false);
      if (this.toastText?.active) this.toastText.setVisible(false);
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
    if (!this.scene.isActive()) return;
    const profile = gameStore.getProfile();
    const lv = gameStore.getLevelInfo();
    if (lv.level > this.lastKnownLevel) {
      this.playCelebrateFx('fx-level-up', 640, 240);
      this.showNonBlockingLevelUpBanner(lv.level);
    }
    this.lastKnownLevel = lv.level;
    if (this.levelText?.active) this.levelText.setText(`Lv.${lv.level}  ${t('hud.student_title')}`);
    if (this.expText?.active) this.expText.setText(`${lv.currentXp} / ${lv.nextLevelXp}`);
    if (this.expFill?.active) {
      this.expFill.width = Math.round(266 * Math.min(1, lv.ratio));
    }
    if (this.heartText?.active) {
      this.heartText.setText(
        String(this.mode === 'xray' ? procedureSystem.getSnapshot().heartsRemaining : profile.worldStamina),
      );
    }
    if (this.coinText?.active) {
      this.coinText.setText(profile.coins.toLocaleString('en-US'));
    }
    this.combatHud?.updateFromStore();
    this.combatHotbar?.refresh();

    if (this.missionText?.active) {
      this.missionText.setText(questSystem.getTrackedObjectiveText());
      const tracked = questSystem.getPrimaryTrackedQuest();
      if (this.missionCheckDone?.active) {
        this.missionCheckDone.setVisible(
          !tracked || (tracked.kind === 'main' && profile.questStates[tracked.id] === 'completed'),
        );
      }
    }
  }
}
