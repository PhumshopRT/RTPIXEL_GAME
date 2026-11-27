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
  private readonly thumb: Phaser.GameObjects.Arc;
  private readonly interactBtn: Phaser.GameObjects.Arc;
  private readonly interactLabel: Phaser.GameObjects.Text;
  private readonly baseX = 112;
  private readonly baseY = 472;
  private readonly maxRadius = 44;
  private activePointerId: number | null = null;

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag) {
    this.container = scene.add.container(0, 0).setDepth(40);
    const isCoarse =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window || window.innerWidth <= 960);

    // Joystick base placed neatly at x=112, y=472 (safe gap between Main Mission y=222 and Dock y=608)
    const ring = scene.add.circle(this.baseX, this.baseY, 54, 0x122658, 0.52).setStrokeStyle(3, 0x8bc6ff, 0.85);
    const crossH = scene.add.rectangle(this.baseX, this.baseY, 84, 2, 0x8bc6ff, 0.28);
    const crossV = scene.add.rectangle(this.baseX, this.baseY, 2, 84, 0x8bc6ff, 0.28);
    this.thumb = scene.add.circle(this.baseX, this.baseY, 22, 0x56c9ff, 0.92).setStrokeStyle(3, 0xe4f5ff);

    ring.setInteractive({ useHandCursor: true });
    const updateStick = (px: number, py: number) => {
      const dx = px - this.baseX;
      const dy = py - this.baseY;
      const dist = Math.hypot(dx, dy);
      const clamp = dist > this.maxRadius ? this.maxRadius / dist : 1;
      this.thumb.setPosition(this.baseX + dx * clamp, this.baseY + dy * clamp);
      const norm = Math.min(1, dist / this.maxRadius);
      if (norm < 0.14 || dist === 0) {
        inputManager.setJoystickVector(0, 0);
      } else {
        const mag = (norm - 0.14) / 0.86;
        inputManager.setJoystickVector((dx / dist) * mag, (dy / dist) * mag);
      }
    };

    const resetStick = () => {
      this.activePointerId = null;
      this.thumb.setPosition(this.baseX, this.baseY);
      inputManager.setJoystickVector(0, 0);
    };

    ring.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      this.activePointerId = ptr.id;
      updateStick(ptr.x, ptr.y);
    });
    const onMove = (ptr: Phaser.Input.Pointer) => {
      if (this.activePointerId === ptr.id) updateStick(ptr.x, ptr.y);
    };
    const onUp = (ptr: Phaser.Input.Pointer) => {
      if (this.activePointerId === ptr.id) resetStick();
    };
    scene.input.on('pointermove', onMove);
    scene.input.on('pointerup', onUp);
    scene.input.on('pointerupoutside', onUp);

    bag.trackCleanup(() => {
      ring.removeAllListeners();
      scene.input.off('pointermove', onMove);
      scene.input.off('pointerup', onUp);
      scene.input.off('pointerupoutside', onUp);
      resetStick();
    });

    // Always-visible tactile E action button at x=1205, y=496 (cleanly above Dialogue box y=589!)
    this.interactBtn = scene.add
      .circle(1205, 496, 36, 0xffc845, 0.96)
      .setStrokeStyle(3, 0xfff0a6)
      .setInteractive({ useHandCursor: true });
    this.interactLabel = createThaiText(scene, 1205, 496, 'E · ใช้', {
      preset: 'hud',
      fontSize: '15px',
      color: '#1b2442',
    }).setOrigin(0.5);

    this.interactBtn.on('pointerdown', () => {
      this.interactBtn.setScale(0.93);
      inputManager.triggerVirtualInteract();
    });
    const releaseBtn = () => this.interactBtn.setScale(1);
    this.interactBtn.on('pointerup', releaseBtn);
    this.interactBtn.on('pointerout', releaseBtn);

    bag.trackCleanup(() => this.interactBtn.removeAllListeners());
    bag.trackCleanup(
      eventBus.on('player:interact-target', ({ targetId, label }) => {
        if (!this.interactBtn.active) return;
        this.interactBtn.setFillStyle(targetId ? 0xffd54f : 0x3b5c99, targetId ? 0.98 : 0.78);
        this.interactBtn.setStrokeStyle(3, targetId ? 0xffffff : 0x7cb5eb);
        this.interactLabel.setColor(targetId ? '#18203c' : '#e6f1ff');
        this.interactLabel.setText(targetId ? (label ?? 'E · คุย') : 'E');
      }),
    );

    ring.setVisible(isCoarse);
    crossH.setVisible(isCoarse);
    crossV.setVisible(isCoarse);
    this.thumb.setVisible(isCoarse);
    this.interactBtn.setVisible(isCoarse);
    this.interactLabel.setVisible(isCoarse);

    if (isCoarse) {
      bag.trackCleanup(
        eventBus.on('dialogue:open', () => {
          this.container.setVisible(false);
        }),
      );
      bag.trackCleanup(
        eventBus.on('dialogue:close', () => {
          this.container.setVisible(true);
        }),
      );
    }

    this.container.add([ring, crossH, crossV, this.thumb, this.interactBtn, this.interactLabel]);
  }
}
