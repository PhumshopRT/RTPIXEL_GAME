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
  // Positioned in the clear upper-left margin (below Main Mission y=222 and well above yard signpost y=450 & Dock y=608)
  private readonly baseX = 88;
  private readonly baseY = 344;
  private readonly maxRadius = 40;
  private activePointerId: number | null = null;

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag, mode: 'hospital' | 'dungeon' = 'hospital') {
    this.container = scene.add.container(0, 0).setDepth(40);
    const isCoarse =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window || window.innerWidth <= 960);

    const ring = scene.add.circle(this.baseX, this.baseY, 48, 0x122658, 0.52).setStrokeStyle(3, 0x8bc6ff, 0.85);
    const crossH = scene.add.rectangle(this.baseX, this.baseY, 74, 2, 0x8bc6ff, 0.28);
    const crossV = scene.add.rectangle(this.baseX, this.baseY, 2, 74, 0x8bc6ff, 0.28);
    this.thumb = scene.add.circle(this.baseX, this.baseY, 20, 0x56c9ff, 0.92).setStrokeStyle(3, 0xe4f5ff);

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

    ring.setVisible(isCoarse);
    crossH.setVisible(isCoarse);
    crossV.setVisible(isCoarse);
    this.thumb.setVisible(isCoarse);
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
          this.container.setVisible(false);
        }),
      );
      bag.trackCleanup(
        eventBus.on('dialogue:close', () => {
          this.container.setVisible(true);
        }),
      );
    }

    this.container.add([ring, crossH, crossV, this.thumb, this.interactBtn, this.interactLabel, ...extraControls]);
  }
}
