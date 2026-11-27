import Phaser from 'phaser';
import { gameStore } from '../core/GameStore';
import { queueManifestKey } from '../core/ManifestLoader';
import { SceneDisposalBag } from '../core/SceneRouter';

export type FxLayerBand = 'world_floor' | 'world_actor_over' | 'hud_below_modal';

interface PoolEntry {
  sprite: Phaser.GameObjects.Sprite;
  critical: boolean;
  startedAt: number;
}

const LAYER_DEPTH: Record<FxLayerBand, number> = {
  world_floor: 5,
  world_actor_over: 990,
  hud_below_modal: 48,
};

const MAX_ACTIVE_FX = 12;

/**
 * Object-pooled Phaser PixelFX manager with strict depth isolation (never overlaps modals),
 * pool cap eviction (max 12 concurrent active sprites), Reduced Motion guard, and lazy manifest loading.
 */
export class FxManager {
  private readonly scene: Phaser.Scene;
  private readonly pool: PoolEntry[] = [];

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag) {
    this.scene = scene;
    bag.trackCleanup(() => this.disposeAll());
  }

  playBurst(
    texKey: string,
    x: number,
    y: number,
    opts: { layer?: FxLayerBand; scale?: number; critical?: boolean; frameRate?: number } = {},
  ): boolean {
    if (!this.scene.scene.isActive()) return false;
    const reduced = gameStore.getProfile().settings.reducedMotion;
    if (reduced && !opts.critical) {
      return false;
    }

    if (!this.scene.textures.exists(texKey)) {
      if (queueManifestKey(this.scene, texKey) && !this.scene.load.isLoading()) {
        this.scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
          if (this.scene.scene.isActive()) this.spawnInternal(texKey, x, y, opts, reduced);
        });
        this.scene.load.start();
      }
      return false;
    }

    return this.spawnInternal(texKey, x, y, opts, reduced);
  }

  private spawnInternal(
    texKey: string,
    x: number,
    y: number,
    opts: { layer?: FxLayerBand; scale?: number; critical?: boolean; frameRate?: number },
    reduced: boolean,
  ): boolean {
    const animKey = `${texKey}-pooled-anim`;
    if (!this.scene.anims.exists(animKey)) {
      const frames = this.scene.textures
        .get(texKey)
        .getFrameNames()
        .filter((n) => n !== '__BASE');
      if (frames.length === 0) return false;
      this.scene.anims.create({
        key: animKey,
        frames: frames.map((frame) => ({ key: texKey, frame })),
        frameRate: opts.frameRate ?? (reduced ? 14 : 24),
        repeat: 0,
      });
    }

    this.reclaimInactive();
    if (this.pool.length >= MAX_ACTIVE_FX) {
      const idx = this.pool.findIndex((p) => !p.critical);
      if (idx === -1) return false;
      const [evicted] = this.pool.splice(idx, 1);
      evicted.sprite.setActive(false).setVisible(false).stop();
    }

    const depth = LAYER_DEPTH[opts.layer ?? 'hud_below_modal'];
    let entry = this.pool.find((p) => !p.sprite.active || !p.sprite.visible);
    if (!entry) {
      const sprite = this.scene.add.sprite(x, y, texKey).setDepth(depth);
      entry = { sprite, critical: Boolean(opts.critical), startedAt: Date.now() };
      this.pool.push(entry);
    } else {
      entry.sprite.setTexture(texKey).setPosition(x, y).setDepth(depth).setActive(true).setVisible(true);
      entry.critical = Boolean(opts.critical);
      entry.startedAt = Date.now();
    }

    const scale = opts.scale ?? 0.75;
    entry.sprite.setScale(scale).setAlpha(reduced ? 0.65 : 1);
    entry.sprite.removeAllListeners(Phaser.Animations.Events.ANIMATION_COMPLETE);
    entry.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (entry && entry.sprite.scene) {
        entry.sprite.setActive(false).setVisible(false);
      }
    });
    entry.sprite.play(animKey);
    return true;
  }

  private reclaimInactive(): void {
    for (let i = this.pool.length - 1; i >= 0; i--) {
      if (!this.pool[i].sprite.scene) {
        this.pool.splice(i, 1);
      }
    }
  }

  disposeAll(): void {
    for (const entry of this.pool) {
      if (entry.sprite.scene) {
        entry.sprite.removeAllListeners();
        entry.sprite.destroy();
      }
    }
    this.pool.length = 0;
  }
}
