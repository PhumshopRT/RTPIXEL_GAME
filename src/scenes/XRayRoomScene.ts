import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';

/** Phase 1 XRayRoom scaffold validating scene transitions & cleanup; rebuilt in Phase 3. */
export class XRayRoomScene extends Phaser.Scene {
  private readonly bag = new SceneDisposalBag();

  constructor() {
    super('XRayRoomScene');
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.bag.disposeAll();
    });

    this.add.rectangle(640, 360, 1280, 720, 0x162952);
    createThaiText(this, 640, 290, 'X-Ray Room (Phase 1 Foundation Stub — Phase 3 Builds Full 3/4 Training)', {
      preset: 'heading',
      fontSize: '20px',
      color: '#ffd86b',
      wrapWidth: 820,
      align: 'center',
    }).setOrigin(0.5);

    const backBtn = this.add.rectangle(640, 390, 240, 48, 0x204d8f).setStrokeStyle(3, 0x89ceff).setInteractive({
      useHandCursor: true,
    });
    createThaiText(this, 640, 390, 'กลับหน้าแผนกรังสีวิทยา', { preset: 'hud', fontSize: '16px' }).setOrigin(0.5);

    backBtn.on('pointerdown', () => eventBus.emit('scene:navigate', { target: 'HospitalWorldScene' }));
    this.bag.trackCleanup(() => backBtn.removeAllListeners());
  }
}
