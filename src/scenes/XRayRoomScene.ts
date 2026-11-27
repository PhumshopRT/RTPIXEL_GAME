import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import { PatientPoseRig } from '../game/rig/PatientPoseRig';
import { FlashGovernor, resolveSafeFlashParams } from '../systems/FxSafety';
import { type RigViewMode } from '../systems/PoseRigMath';
import { procedureSystem, type XRayStationId } from '../systems/ProcedureSystem';
import { skillTreeSystem } from '../systems/SkillTreeSystem';
import { FxManager } from '../ui/FxManager';

interface StationTarget {
  id: XRayStationId;
  x: number;
  y: number;
  walkX: number;
  walkY: number;
  label: string;
}

/**
 * Interactive 3/4 view clinical X-Ray Suite (640x360 logical @ zoom 2 -> 1280x720) matching REF-XRAY.
 * Player can walk cleanly with WASD/Arrows or click equipment hotspots to auto-walk between:
 * Station 1 (Patient Somchai), Station 2 (Overhead Tube / Chest Bucky), and Station 3 (Operator Console).
 */
export class XRayRoomScene extends Phaser.Scene {
  private readonly bag = new SceneDisposalBag();
  private readonly flashGovernor = new FlashGovernor(3, 1000);
  private fxManager!: FxManager;
  private player!: Phaser.GameObjects.Sprite;
  private patientRig!: PatientPoseRig;
  private rigPreviewOverride: RigViewMode | null = null;
  private tubeCarriage!: Phaser.GameObjects.Image;
  private collimatorBeamG!: Phaser.GameObjects.Graphics;
  private flashOverlay!: Phaser.GameObjects.Rectangle;
  private promptText!: Phaser.GameObjects.Text;
  private t7LaserLine!: Phaser.GameObjects.Graphics;

  private readonly stations: StationTarget[] = [
    { id: 'console', x: 184, y: 242, walkX: 170, walkY: 246, label: 'E · คอนโซลควบคุม' },
    { id: 'patient', x: 376, y: 214, walkX: 334, walkY: 248, label: 'E · ตรวจและจัดท่าผู้ป่วย' },
    { id: 'tube', x: 376, y: 112, walkX: 376, walkY: 248, label: 'E · ปรับหลอด & Collimator' },
  ];

  private activeStationId: XRayStationId | null = 'patient';
  private walkTarget: { x: number; y: number; openStation?: XRayStationId } | null = null;
  private breathClock = 0;

  constructor() {
    super('XRayRoomScene');
  }

  create(): void {
    this.cameras.main.setZoom(2).setRoundPixels(true).centerOn(320, 180).fadeIn(180, 10, 19, 48);
    procedureSystem.resetCase();
    this.flashGovernor.reset();
    this.rigPreviewOverride = null;
    this.fxManager = new FxManager(this, this.bag);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.walkTarget = null;
      this.bag.disposeAll();
    });

    // 1. Room Backdrop (640x360)
    this.add.image(0, 0, 'xray-room-walls').setOrigin(0, 0).setDepth(0);

    // Readable Silkscreen / NotoSans typography centered inside the wall Radiation Safety poster
    createThaiText(this, 195, 76, 'RADIATION\nSAFETY', {
      preset: 'caption',
      fontSize: '5px',
      color: '#1b3d85',
      align: 'center',
      lineSpacing: 1,
    })
      .setOrigin(0.5)
      .setDepth(2);
    createThaiText(this, 174, 130, 'Justify\nOptimize\nLimit', {
      preset: 'caption',
      fontSize: '5px',
      color: '#22355e',
      lineSpacing: 5,
    }).setDepth(2);

    // 2. Room Equipment Props matching REF-XRAY 3/4 geometry
    const eq = 'xray-equipment';
    this.add.image(28, 294, eq, 'potted-plant').setOrigin(0.5, 1).setDepth(294);
    this.add.image(94, 272, eq, 'hazard-cart').setOrigin(0.5, 1).setDepth(272);
    this.add.image(550, 224, eq, 'shelf-right').setOrigin(0.5, 1).setDepth(224);
    this.add.image(376, 222, eq, 'chest-bucky').setOrigin(0.5, 1).setDepth(160);
    this.add.image(376, 256, eq, 'exam-platform').setOrigin(0.5, 1).setDepth(228);

    const consoleProp = this.add.image(216, 248, eq, 'control-console').setOrigin(0.5, 1).setDepth(248);
    this.tubeCarriage = this.add.image(376, 12, eq, 'tube-carriage').setOrigin(0.5, 0).setDepth(260);

    // Light field beam cone + T7 alignment laser
    this.collimatorBeamG = this.add.graphics().setDepth(215);
    this.t7LaserLine = this.add.graphics().setDepth(216);

    // 3. Actors: Blue-Scrubs Radiography Student & Modular 14-Joint Patient Somchai Rig
    this.patientRig = new PatientPoseRig(this, 376, 208).setDepth(208);
    this.patientRig.setSize(38, 60);
    // Container origin is foot center (0, 0), shift interactive hit area upward onto patient body
    this.patientRig.setInteractive(new Phaser.Geom.Rectangle(-19, -58, 38, 60), Phaser.Geom.Rectangle.Contains);
    if (this.patientRig.input) this.patientRig.input.cursor = 'pointer';
    this.player = this.add.sprite(170, 246, 'xray-actors', 0).setOrigin(0.5, 1).setDepth(246);

    // Clickable station hotspots in world so user can click Patient / Tube / Console directly
    this.bindStationHotspot(this.patientRig, 'patient');
    this.bindStationHotspot(this.tubeCarriage, 'tube');
    this.bindStationHotspot(consoleProp, 'console');

    this.promptText = createThaiText(this, 376, 152, '', {
      preset: 'caption',
      fontSize: '7px',
      color: '#ffdf78',
      stroke: '#0d1936',
      strokeThickness: 2,
    })
      .setOrigin(0.5)
      .setDepth(320)
      .setVisible(false);

    // Ground floor click-to-walk inside yellow controlled area & corridor
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
      if (currentlyOver.length > 0 || inputManager.isLocked()) return;
      if (ptr.y < 180 || ptr.y > 548) return; // Ignore UIScene HUD top/bottom bands
      const worldPt = this.cameras.main.getWorldPoint(ptr.x, ptr.y);
      this.walkTarget = {
        x: Phaser.Math.Clamp(worldPt.x, 82, 520),
        y: Phaser.Math.Clamp(worldPt.y, 224, 286),
      };
    });

    // Flash overlay on EXPOSE + FX heart loss
    this.flashOverlay = this.add.rectangle(320, 180, 640, 360, 0xe8f6ff, 0).setDepth(350);

    this.bag.trackCleanup(
      eventBus.on('player:interact-trigger', () => {
        if (!this.scene.isActive() || inputManager.isLocked()) return;
        if (this.activeStationId) {
          eventBus.emit('xray:station-open', { station: this.activeStationId });
        }
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('xray:step-updated', () => {
        if (this.scene.isActive()) this.syncVisualsFromProcedure();
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('xray:case-changed', () => {
        if (this.scene.isActive()) {
          const activeCase = procedureSystem.getActiveCase();
          eventBus.emit('toast:show', {
            message: `เลือกเคส: ${activeCase.titleTh} — กด 1.ผู้ป่วย เพื่อเริ่มตรวจ`,
            tone: 'info',
          });
          this.syncVisualsFromProcedure();
        }
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('xray:exposed', ({ passed }) => {
        if (!this.scene.isActive()) return;
        const reduced = gameStore.getProfile().settings.reducedMotion;
        if (this.flashGovernor.tryAcquireFlash(this.time.now)) {
          const safe = resolveSafeFlashParams(0.75, 340, reduced);
          this.flashOverlay.setAlpha(safe.alpha);
          const flashTween = this.tweens.add({
            targets: this.flashOverlay,
            alpha: 0,
            duration: safe.durationMs,
          });
          this.bag.trackTween(flashTween);
        }

        if (!passed) {
          this.fxManager.playBurst('fx-heart-lost', 376, 150, {
            layer: 'world_actor_over',
            scale: 0.55,
            critical: true,
          });
        }
      }),
    );

    this.syncVisualsFromProcedure();
    const initialCase = procedureSystem.getActiveCase();
    eventBus.emit('toast:show', {
      message: `เคสที่ 1: ${initialCase.titleTh} — คลิกที่ผู้ป่วยหรือกด E เพื่อเริ่มตรวจ`,
      tone: 'info',
    });
  }

  private bindStationHotspot(
    obj: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | Phaser.GameObjects.Container,
    station: XRayStationId,
  ): void {
    if (!obj.input) obj.setInteractive({ useHandCursor: true });
    obj.on('pointerdown', () => {
      if (inputManager.isLocked()) return;
      const st = this.stations.find((s) => s.id === station);
      if (!st) return;
      this.walkTarget = { x: st.walkX, y: st.walkY, openStation: station };
    });
    this.bag.trackCleanup(() => obj.removeAllListeners());
  }

  public setRigPreviewMode(mode: RigViewMode | null): void {
    this.rigPreviewOverride = mode;
    this.syncVisualsFromProcedure();
  }

  override update(_time: number, delta: number): void {
    // 1. Oscillate respiratory wave (~15 breaths/min resting cycle) for 2nd deep inspiration
    this.breathClock += delta * 0.0016;
    const wave = 0.5 + 0.5 * Math.sin(this.breathClock);
    procedureSystem.setBreathWave(wave);

    // Subtle vertical breathing rise on articulated patient torso/head
    const snap = procedureSystem.getSnapshot();
    const bob = snap.breathHeld ? 0 : Math.round((wave - 0.5) * 1.5);
    this.patientRig.setBreathBob(bob);

    // 2. Player movement inside XRayRoom floor zone
    const vec = inputManager.getMovementVector();
    let vx = vec.x;
    let vy = vec.y;
    if (Math.hypot(vx, vy) > 0.1) {
      this.walkTarget = null;
    } else if (this.walkTarget) {
      const dx = this.walkTarget.x - this.player.x;
      const dy = this.walkTarget.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 6) {
        const openSt = this.walkTarget.openStation;
        this.walkTarget = null;
        if (openSt) {
          eventBus.emit('xray:station-open', { station: openSt });
        }
      } else {
        vx = dx / dist;
        vy = dy / dist;
      }
    }

    const speed = 96 * (delta / 1000);
    const nx = Phaser.Math.Clamp(this.player.x + vx * speed, 82, 520);
    const ny = Phaser.Math.Clamp(this.player.y + vy * speed, 224, 288);
    this.player.setPosition(nx, ny).setDepth(ny);

    if (Math.abs(vx) > 0.15) {
      this.player.setFrame(vx > 0 ? 0 : 2);
      this.player.setFlipX(vx < 0);
    } else if (snap.activeStation === 'console') {
      this.player.setFlipX(false);
      this.player.setFrame(this.player.x < 200 ? 1 : 0);
    }

    // 3. Proximity prompt detection
    let best: StationTarget | null = null;
    let bestDist = Infinity;
    for (const st of this.stations) {
      const d = Math.hypot(nx - st.walkX, ny - st.walkY);
      if (d < 54 && d < bestDist) {
        best = st;
        bestDist = d;
      }
    }
    this.activeStationId = best?.id ?? null;
    if (best && !inputManager.isLocked()) {
      const py = best.id === 'tube' ? 98 : best.id === 'console' ? 182 : 148;
      this.promptText.setPosition(best.x, py).setText(best.label).setVisible(true);
    } else {
      this.promptText.setVisible(false);
    }
  }

  private syncVisualsFromProcedure(): void {
    const snap = procedureSystem.getSnapshot();
    const mods = skillTreeSystem.getModifiers();
    const viewMode: RigViewMode =
      this.rigPreviewOverride ??
      (snap.caseId === 'chest-pa' ? (snap.erectPaSelected ? 'chest_pa' : 'stand_ap') : snap.viewMode);

    this.patientRig.updateFromProcedure(
      {
        viewMode,
        rotationDeg: snap.rotationDeg,
        shouldersForward: snap.shouldersForward,
        metalRemoved: snap.metalRemoved,
        fineSnap: mods.showRotationGauge,
      },
      mods.showT7Guide || snap.t7Centered,
    );

    // Slide X-Ray tube along ceiling rail (SID 100..180 cm -> x=308..376) and tilt visibly with CR Angle!
    const sidT = (snap.sid - 100) / 80;
    const tubeX = Math.round(308 + sidT * 68);
    this.tubeCarriage.setX(tubeX).setAngle(snap.crAngleDeg * 0.65);

    // Draw Collimator light field cone onto Patient / Bucky / Tabletop zone with CR tilt
    this.collimatorBeamG.clear();
    const bw = (snap.collimation.right - snap.collimation.left) * 56;
    const crOffset = Math.round(snap.crAngleDeg * 0.8);
    const bx0 = 376 + crOffset - bw / 2;
    const bx1 = 376 + crOffset + bw / 2;
    this.collimatorBeamG.fillStyle(snap.t7Centered ? 0x8be2ff : 0xffdf78, 0.22);
    this.collimatorBeamG.fillTriangle(tubeX, 86, bx0, 212, bx1, 212);

    this.t7LaserLine.clear();
    if (snap.t7Centered) {
      this.t7LaserLine.lineStyle(1, 0x4ce08a, 0.85);
      this.t7LaserLine.lineBetween(350 + crOffset, 178, 402 + crOffset, 178);
      this.t7LaserLine.lineBetween(376 + crOffset, 152, 376 + crOffset, 204);
    }
  }
}
