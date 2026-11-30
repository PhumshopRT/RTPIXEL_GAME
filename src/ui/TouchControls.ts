import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';

/**
 * Tactile analog virtual joystick + E interact button built directly inside UIScene (zoom=1).
 * Carefully positioned clear of Main Mission (top-left), Dock (bottom-left), and Dialogue (bottom-right)
 * so touch devices & 844x390 landscape phones have zero overlap.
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
  // Resting visual hint position (clear of top-left cards & bottom-left Dock); dynamically relocates on touch!
  private readonly restX = 88;
  private readonly restY = 344;
  private anchorX = 88;
  private anchorY = 344;
  private readonly maxRadius = 44;
  private readonly followTether = 72;
  private readonly leftZoneMaxX = 600;
  private activePointerId: number | null = null;

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag, mode: 'hospital' | 'dungeon' = 'hospital') {
    this.container = scene.add.container(0, 0).setDepth(40);
    const isCoarse =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches ||
        'ontouchstart' in window ||
        (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
        window.innerWidth <= 960);

    // Ensure multi-touch (left floating joystick + right attack/dash buttons simultaneously on iPad/mobile)
    if (isCoarse && scene.input.manager.pointersTotal < 4) {
      scene.input.addPointer(2);
    }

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
      this.anchorY = Phaser.Math.Clamp(ay, 128, 600);
      this.stickGroup.setPosition(this.anchorX, this.anchorY);
    };

    const updateStick = (px: number, py: number) => {
      let dx = px - this.anchorX;
      let dy = py - this.anchorY;
      let dist = Math.hypot(dx, dy);

      // Soft dynamic tether follow for wide iPad thumb sweeps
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
      const minY = 112;
      const maxY = mode === 'hospital' ? 604 : 618;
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
      resetStick();
    });

    // Always-visible tactile E / Attack action button (radius 44 = >=47 CSS px even on 844x390 landscape!)
    this.interactBtn = scene.add
      .circle(1198, 492, 44, 0xffc845, 0.96)
      .setStrokeStyle(3, 0xfff0a6)
      .setInteractive({ useHandCursor: true });
    this.interactLabel = createThaiText(scene, 1198, 492, mode === 'dungeon' ? '⚡ ยิง' : 'E · ใช้', {
      preset: 'hud',
      fontSize: '13px',
      color: '#1b2442',
      align: 'center',
      wrapWidth: 74,
    }).setOrigin(0.5);

    this.interactBtn.on('pointerdown', () => {
      this.interactBtn.setScale(0.93);
      if (mode === 'dungeon') {
        eventBus.emit('dungeon:combatAction', { action: 'primaryAttack' });
      } else {
        inputManager.triggerVirtualInteract();
      }
    });
    const releaseBtn = () => this.interactBtn.setScale(1);
    this.interactBtn.on('pointerup', releaseBtn);
    this.interactBtn.on('pointerout', releaseBtn);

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
      const makeCombatPad = (
        cx: number,
        cy: number,
        radius: number,
        fill: number,
        stroke: number,
        text: string,
        action: 'dodge' | 'cycleTarget',
      ) => {
        const pad = scene.add
          .circle(cx, cy, radius, fill, 0.92)
          .setStrokeStyle(3, stroke)
          .setInteractive({ useHandCursor: true })
          .setVisible(isCoarse);
        const lbl = createThaiText(scene, cx, cy, text, {
          preset: 'caption',
          fontSize: '12px',
          color: '#f4f8ff',
          align: 'center',
          wrapWidth: radius * 1.7,
        })
          .setOrigin(0.5)
          .setVisible(isCoarse);
        pad.on('pointerdown', () => {
          pad.setScale(0.93);
          eventBus.emit('dungeon:combatAction', { action });
        });
        const releasePad = () => pad.setScale(1);
        pad.on('pointerup', releasePad);
        pad.on('pointerout', releasePad);
        bag.trackCleanup(() => pad.removeAllListeners());
        extraControls.push(pad, lbl);
      };

      // Dash (84px dia = 45.5 CSS px) & Target Cycle (84px dia) clear of center HUD/retreat
      makeCombatPad(1096, 512, 42, 0x264b8c, 0x8bc6ff, 'หลบ\nShift', 'dodge');
      makeCombatPad(1198, 386, 42, 0x2a3d72, 0x9bd0ff, 'เป้า\nTab', 'cycleTarget');
    }

    if (isCoarse) {
      bag.trackCleanup(
        eventBus.on('dialogue:open', () => {
          resetStick();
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
}
