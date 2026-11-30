import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import itemsData from '../data/items.json';
import type { ItemDef } from '../systems/EquipmentSystem';
import { attachSkillTooltipTrigger, SkillTooltipView } from './SkillTooltipView';

const ITEMS = itemsData as ItemDef[];
const UTILITY_ITEM_CANDIDATES = [
  'item-hospital-corn-soup',
  'item-honey-lime-electrolyte',
  'item-hospital-ration',
  'item-electrolyte-drink',
  'consumable-hospital-bento',
  'consumable-electrolyte',
];

function getUtilityStock(): { itemId: string | null; count: number } {
  const profile = gameStore.getProfile();
  const slotSix = profile.hotbarSlots[6];
  if (slotSix && (profile.inventory[slotSix] ?? 0) > 0) {
    return { itemId: slotSix, count: profile.inventory[slotSix] ?? 0 };
  }
  for (const id of UTILITY_ITEM_CANDIDATES) {
    const qty = profile.inventory[id] ?? 0;
    if (qty > 0) return { itemId: id, count: qty };
  }
  const anyHeal = ITEMS.find((it) => it.category === 'consumable' && (profile.inventory[it.id] ?? 0) > 0);
  if (anyHeal) return { itemId: anyHeal.id, count: profile.inventory[anyHeal.id] ?? 0 };
  return { itemId: slotSix ?? null, count: 0 };
}

/**
 * Tactile analog virtual joystick + right-side combat/interact cluster built inside UIScene (zoom=1).
 * Sized so on 844x390 landscape (scale 0.5417):
 * - Attack >= 72 CSS px (r=68, dia=136 -> 73.7 CSS px)
 * - Ult >= 60 CSS px (r=58, dia=116 -> 62.8 CSS px)
 * - Utility, Cycle Target, Dodge >= 44 CSS px (r=44, dia=88 -> 47.7 CSS px)
 * Positioned clear of left joystick, top HUD, and mobile 1-5 skill buttons.
 */
export class TouchControls {
  private readonly container: Phaser.GameObjects.Container;
  private readonly stickGroup: Phaser.GameObjects.Container;
  private readonly ring: Phaser.GameObjects.Arc;
  private readonly crossH: Phaser.GameObjects.Rectangle;
  private readonly crossV: Phaser.GameObjects.Rectangle;
  private readonly thumb: Phaser.GameObjects.Arc;
  private readonly interactBtn: Phaser.GameObjects.Arc;
  private readonly interactLabel: Phaser.GameObjects.Text;
  private readonly tooltip: SkillTooltipView;

  private readonly restX: number;
  private readonly restY: number;
  private anchorX: number;
  private anchorY: number;
  private readonly maxRadius = 44;
  private readonly followTether = 72;
  private readonly leftZoneMaxX: number;
  private activePointerId: number | null = null;
  private attackHoldTimer?: Phaser.Time.TimerEvent;
  private utilityLabel?: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag, mode: 'hospital' | 'dungeon' = 'hospital') {
    this.container = scene.add.container(0, 0).setDepth(40);
    this.tooltip = new SkillTooltipView(scene, bag);

    const isCoarse =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches ||
        'ontouchstart' in window ||
        (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
        window.innerWidth <= 960);

    if (isCoarse && scene.input.manager.pointersTotal < 4) {
      scene.input.addPointer(2);
    }

    this.restX = mode === 'dungeon' ? 104 : 88;
    this.restY = mode === 'dungeon' ? 520 : 344;
    this.anchorX = this.restX;
    this.anchorY = this.restY;
    this.leftZoneMaxX = mode === 'dungeon' ? 480 : 600;

    this.ring = scene.add.circle(0, 0, 48, 0x122658, 0.52).setStrokeStyle(3, 0x8bc6ff, 0.88);
    this.crossH = scene.add.rectangle(0, 0, 74, 2, 0x8bc6ff, 0.28);
    this.crossV = scene.add.rectangle(0, 0, 2, 74, 0x8bc6ff, 0.28);
    this.thumb = scene.add.circle(0, 0, 20, 0x56c9ff, 0.94).setStrokeStyle(3, 0xe4f5ff);
    this.stickGroup = scene.add
      .container(this.restX, this.restY, [this.ring, this.crossH, this.crossV, this.thumb])
      .setAlpha(0.36)
      .setVisible(isCoarse);

    const placeAnchor = (ax: number, ay: number) => {
      this.anchorX = Phaser.Math.Clamp(ax, 56, this.leftZoneMaxX - 20);
      this.anchorY = Phaser.Math.Clamp(ay, 150, mode === 'dungeon' ? 640 : 600);
      this.stickGroup.setPosition(this.anchorX, this.anchorY);
    };

    const updateStick = (px: number, py: number) => {
      let dx = px - this.anchorX;
      let dy = py - this.anchorY;
      let dist = Math.hypot(dx, dy);

      if (dist > this.followTether && dist > 0) {
        const shift = dist - this.followTether;
        placeAnchor(this.anchorX + (dx / dist) * shift, this.anchorY + (dy / dist) * shift);
        dx = px - this.anchorX;
        dy = py - this.anchorY;
        dist = Math.hypot(dx, dy);
      }

      const clamp = dist > this.maxRadius ? this.maxRadius / dist : 1;
      this.thumb.setPosition(dx * clamp, dy * clamp);
      const norm = Math.min(1, dist / this.maxRadius);
      if (norm < 0.12 || dist === 0) {
        inputManager.setJoystickVector(0, 0);
      } else {
        const mag = (norm - 0.12) / 0.88;
        inputManager.setJoystickVector((dx / dist) * mag, (dy / dist) * mag);
      }
    };

    const resetStick = () => {
      this.activePointerId = null;
      this.anchorX = this.restX;
      this.anchorY = this.restY;
      this.stickGroup.setPosition(this.restX, this.restY).setAlpha(0.36);
      this.thumb.setPosition(0, 0);
      inputManager.setJoystickVector(0, 0);
    };

    const onDown = (ptr: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
      if (!this.container.visible || inputManager.isLocked()) return;
      if (this.activePointerId !== null) return;
      if (!isCoarse && !ptr.wasTouch) return;
      if (currentlyOver.length > 0) return;
      const minY = mode === 'dungeon' ? 148 : 112;
      const maxY = mode === 'hospital' ? 604 : 680;
      if (ptr.x > this.leftZoneMaxX || ptr.y < minY || ptr.y > maxY) return;

      this.activePointerId = ptr.id;
      this.stickGroup.setVisible(true).setAlpha(1);
      placeAnchor(ptr.x, ptr.y);
      updateStick(ptr.x, ptr.y);
    };
    const onMove = (ptr: Phaser.Input.Pointer) => {
      if (this.activePointerId === ptr.id) {
        if (inputManager.isLocked() || !this.container.visible) {
          resetStick();
          return;
        }
        updateStick(ptr.x, ptr.y);
      }
    };
    const onUp = (ptr: Phaser.Input.Pointer) => {
      if (this.activePointerId === ptr.id) resetStick();
    };
    const onGameOut = () => {
      if (this.activePointerId !== null) resetStick();
      this.stopAttackHold();
    };
    scene.input.on('pointerdown', onDown);
    scene.input.on('pointermove', onMove);
    scene.input.on('pointerup', onUp);
    scene.input.on('pointerupoutside', onUp);
    scene.input.on('gameout', onGameOut);

    bag.trackCleanup(() => {
      scene.input.off('pointerdown', onDown);
      scene.input.off('pointermove', onMove);
      scene.input.off('pointerup', onUp);
      scene.input.off('pointerupoutside', onUp);
      scene.input.off('gameout', onGameOut);
      this.stopAttackHold();
      resetStick();
    });

    const isEn = getLocale() === 'en';

    // Primary Button: Attack in dungeon (r=68, dia=136 -> 73.7 CSS px >= 72), Interact in hospital (r=44)
    const primaryX = mode === 'dungeon' ? 1184 : 1198;
    const primaryY = mode === 'dungeon' ? 596 : 492;
    const primaryR = mode === 'dungeon' ? 68 : 44;

    this.interactBtn = scene.add
      .circle(primaryX, primaryY, primaryR, 0xffc845, 0.96)
      .setStrokeStyle(3, 0xfff0a6)
      .setInteractive({ useHandCursor: true });
    this.interactLabel = createThaiText(
      scene,
      primaryX,
      primaryY,
      mode === 'dungeon' ? (isEn ? '⚡ ATK' : '⚡ โจมตี') : 'E · ใช้',
      {
        preset: 'hud',
        fontSize: mode === 'dungeon' ? '18px' : '13px',
        color: '#1b2442',
        align: 'center',
        wrapWidth: primaryR * 1.6,
      },
    ).setOrigin(0.5);

    this.interactBtn.on('pointerdown', () => {
      this.interactBtn.setScale(0.94);
      if (mode === 'dungeon') {
        eventBus.emit('dungeon:combatAction', { action: 'primaryAttack' });
        this.stopAttackHold();
        this.attackHoldTimer = scene.time.addEvent({
          delay: 240,
          loop: true,
          callback: () => {
            if (!inputManager.isLocked() && this.container.visible) {
              eventBus.emit('dungeon:combatAction', { action: 'primaryAttack' });
            }
          },
        });
        bag.trackTimer(this.attackHoldTimer);
      } else {
        inputManager.triggerVirtualInteract();
      }
    });
    const releasePrimary = () => {
      this.interactBtn.setScale(1);
      this.stopAttackHold();
    };
    this.interactBtn.on('pointerup', releasePrimary);
    this.interactBtn.on('pointerout', releasePrimary);

    bag.trackCleanup(() => this.interactBtn.removeAllListeners());
    bag.trackCleanup(
      eventBus.on('player:interact-target', ({ targetId, label }) => {
        if (!this.interactBtn.active || mode === 'dungeon') return;
        this.interactBtn.setFillStyle(targetId ? 0xffd54f : 0x3b5c99, targetId ? 0.98 : 0.78);
        this.interactBtn.setStrokeStyle(3, targetId ? 0xffffff : 0x7cb5eb);
        this.interactLabel.setColor(targetId ? '#18203c' : '#e6f1ff');
        const shortTouch = !targetId
          ? 'E'
          : label && label.length <= 12
            ? label
            : label?.startsWith('E ·')
              ? 'E · กดใช้'
              : 'E · ใช้';
        this.interactLabel.setText(shortTouch);
      }),
    );

    this.interactBtn.setVisible(isCoarse);
    this.interactLabel.setVisible(isCoarse);

    const extraControls: Phaser.GameObjects.GameObject[] = [];
    if (mode === 'dungeon') {
      // 1. Ultimate (r=58, dia=116 -> 62.8 CSS px >= 60)
      const ultPad = scene.add
        .circle(1044, 616, 58, 0xe8961e, 0.94)
        .setStrokeStyle(3, 0xfff0a6)
        .setInteractive({ useHandCursor: true })
        .setVisible(isCoarse);
      const ultLbl = createThaiText(scene, 1044, 616, '★ ULT\n6/R', {
        preset: 'hud',
        fontSize: '15px',
        color: '#19223d',
        align: 'center',
      })
        .setOrigin(0.5)
        .setVisible(isCoarse);

      ultPad.on('pointerdown', () => ultPad.setScale(0.94));
      const resetUlt = () => ultPad.setScale(1);
      ultPad.on('pointerup', resetUlt);
      ultPad.on('pointerout', resetUlt);
      attachSkillTooltipTrigger(
        scene,
        ultPad,
        bag,
        () => this.tooltip.showForSkill('skill.combat.xray_overdrive', 1044, 548),
        () => this.tooltip.hide(),
        () => eventBus.emit('dungeon:combatAction', { action: 'ult' }),
      );
      bag.trackCleanup(() => ultPad.removeAllListeners());
      extraControls.push(ultPad, ultLbl);

      // 2. Dodge / Dash (r=44, dia=88 -> 47.7 CSS px >= 44)
      const dodgePad = scene.add
        .circle(932, 628, 44, 0x264b8c, 0.92)
        .setStrokeStyle(3, 0x8bc6ff)
        .setInteractive({ useHandCursor: true })
        .setVisible(isCoarse);
      const dodgeLbl = createThaiText(scene, 932, 628, isEn ? 'Dash' : 'หลบ', {
        preset: 'hud',
        fontSize: '13px',
        color: '#f4f8ff',
        align: 'center',
      })
        .setOrigin(0.5)
        .setVisible(isCoarse);
      dodgePad.on('pointerdown', () => {
        dodgePad.setScale(0.93);
        eventBus.emit('dungeon:combatAction', { action: 'dodge' });
      });
      const resetDodge = () => dodgePad.setScale(1);
      dodgePad.on('pointerup', resetDodge);
      dodgePad.on('pointerout', resetDodge);
      bag.trackCleanup(() => dodgePad.removeAllListeners());
      extraControls.push(dodgePad, dodgeLbl);

      // 3. Cycle Target (r=44, dia=88 -> 47.7 CSS px >= 44)
      const targetPad = scene.add
        .circle(1208, 464, 44, 0x2a3d72, 0.92)
        .setStrokeStyle(3, 0x9bd0ff)
        .setInteractive({ useHandCursor: true })
        .setVisible(isCoarse);
      const targetLbl = createThaiText(scene, 1208, 464, isEn ? 'Target\nTab' : 'เป้า\nTab', {
        preset: 'caption',
        fontSize: '12px',
        color: '#f4f8ff',
        align: 'center',
      })
        .setOrigin(0.5)
        .setVisible(isCoarse);
      targetPad.on('pointerdown', () => {
        targetPad.setScale(0.93);
        eventBus.emit('dungeon:combatAction', { action: 'cycleTarget' });
      });
      const resetTarget = () => targetPad.setScale(1);
      targetPad.on('pointerup', resetTarget);
      targetPad.on('pointerout', resetTarget);
      bag.trackCleanup(() => targetPad.removeAllListeners());
      extraControls.push(targetPad, targetLbl);

      // 4. Utility Consumable (r=44, dia=88 -> 47.7 CSS px >= 44)
      const utilPad = scene.add
        .circle(1208, 362, 44, 0x1b4728, 0.92)
        .setStrokeStyle(3, 0x6fe3c1)
        .setInteractive({ useHandCursor: true })
        .setVisible(isCoarse);
      const stock = getUtilityStock();
      this.utilityLabel = createThaiText(scene, 1208, 362, `${isEn ? 'Item' : 'ฟื้นฟู'}\n×${stock.count}`, {
        preset: 'caption',
        fontSize: '12px',
        color: '#f4f8ff',
        align: 'center',
      })
        .setOrigin(0.5)
        .setVisible(isCoarse);
      utilPad.on('pointerdown', () => utilPad.setScale(0.93));
      const resetUtil = () => utilPad.setScale(1);
      utilPad.on('pointerup', resetUtil);
      utilPad.on('pointerout', resetUtil);
      attachSkillTooltipTrigger(
        scene,
        utilPad,
        bag,
        () => {
          const cur = getUtilityStock();
          this.tooltip.showForUtility(cur.itemId, cur.count, 1140, 310);
        },
        () => this.tooltip.hide(),
        () => {
          const cur = getUtilityStock();
          eventBus.emit('hotbar:triggerSlot', { slotIndex: 6, skillId: cur.itemId ?? 'utility' });
        },
      );
      bag.trackCleanup(() => utilPad.removeAllListeners());
      bag.trackCleanup(
        eventBus.on('store:changed', () => {
          if (!this.utilityLabel?.active) return;
          const cur = getUtilityStock();
          this.utilityLabel.setText(`${getLocale() === 'en' ? 'Item' : 'ฟื้นฟู'}\n×${cur.count}`);
        }),
      );
      extraControls.push(utilPad, this.utilityLabel);
    }

    if (isCoarse) {
      bag.trackCleanup(
        eventBus.on('dialogue:open', () => {
          resetStick();
          this.stopAttackHold();
          this.container.setVisible(false);
        }),
      );
      bag.trackCleanup(
        eventBus.on('dialogue:close', () => {
          this.container.setVisible(true);
        }),
      );
    }

    this.container.add([this.stickGroup, this.interactBtn, this.interactLabel, ...extraControls]);
  }

  private stopAttackHold(): void {
    this.attackHoldTimer?.remove(false);
    this.attackHoldTimer = undefined;
  }
}
