import Phaser from 'phaser';
import { eventBus, type SceneId } from '../core/EventBus';
import { queueManifestAssets } from '../core/ManifestLoader';
import { createThaiText, ensureFontsLoaded } from '../core/ThaiText';

/** Preloads self-hosted fonts and manifest assets while reporting deterministic load progress. */
export class PreloadScene extends Phaser.Scene {
  private fontsReady = false;
  private assetsReady = false;
  private started = false;

  constructor() {
    super('PreloadScene');
  }

  preload(): void {
    const bg = this.add.rectangle(640, 360, 1280, 720, 0x0e193d);
    bg.setOrigin(0.5);

    const frame = this.add.rectangle(640, 390, 440, 26, 0x10224f).setStrokeStyle(3, 0x7dc2ff);
    frame.setOrigin(0.5);
    const bar = this.add.rectangle(424, 390, 0, 18, 0x47d2ff).setOrigin(0, 0.5);

    const label = this.add
      .text(640, 344, 'LOADING RADTECH PIXEL...', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#dbeeff',
      })
      .setOrigin(0.5);

    this.load.on('progress', (value: number) => {
      bar.width = Math.round(432 * value);
    });
    this.load.once('complete', () => {
      label.setText('READY');
      this.assetsReady = true;
      this.tryAdvance();
    });

    queueManifestAssets(this);
  }

  create(): void {
    void ensureFontsLoaded(import.meta.env.BASE_URL || '/').then(() => {
      this.fontsReady = true;
      // Warm up Thai text layout metrics cleanly
      const warmup = createThaiText(this, -500, -500, 'ปั๊ที่ฟุ้งฎฐฏ', { preset: 'body' });
      warmup.destroy();
      this.tryAdvance();
    });

    if (!this.load.isLoading()) {
      this.assetsReady = true;
      this.tryAdvance();
    }
  }

  private tryAdvance(): void {
    if (!this.fontsReady || !this.assetsReady || this.started) return;
    this.started = true;

    let target: SceneId = 'TitleScene';
    if (import.meta.env.VITE_TEST_HOOKS === '1' && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const override = params.get('scene');
      if (
        override === 'HospitalWorldScene' ||
        override === 'XRayRoomScene' ||
        override === 'DungeonScene' ||
        override === 'TitleScene'
      ) {
        target = override;
      }
    }

    eventBus.emit('scene:navigate', { target });
  }
}
