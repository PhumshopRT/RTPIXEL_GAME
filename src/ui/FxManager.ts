import Phaser from 'phaser';
import { gameStore } from '../core/GameStore';
import { queueManifestKey } from '../core/ManifestLoader';
import { SceneDisposalBag } from '../core/SceneRouter';
import { fxBindingRegistry } from '../systems/combat/FxBindings';
import type { CombatEntityState, TelegraphInstance } from '../systems/combat/types';
import { globalFlashGovernor, resolveSafeFlashParams, shouldDedupeFx } from '../systems/FxSafety';

export type FxLayerBand = 'world_floor' | 'world_actor_over' | 'hud_below_modal';

interface PoolEntry {
  sprite: Phaser.GameObjects.Sprite;
  critical: boolean;
  startedAt: number;
}

const LAYER_DEPTH: Record<FxLayerBand, number> = {
  world_floor: 5,
  world_actor_over: 920,
  hud_below_modal: 48,
};

/**
 * Scene-scoped PixelFX Manager supporting:
 * - Batch 1 multi-effect prefix atlases + legacy per-atlas keys
 * - Frame-rate & mobile/desktop pool caps (16 desktop / 8 mobile)
 * - Global WCAG 2.3.1 FlashGovernor (<=3/1000ms) + Reduced Motion guards
 * - Dedupe window (dedupeMs), integer Seg-Beam rendering (no rotated baked sprites),
 *   Pooled Colorblind-Safe Telegraphs (GFX-Pool), and Tween-Bbox Status Overlays.
 */
export class FxManager {
  private readonly scene: Phaser.Scene;
  private readonly role: 'world' | 'hud';
  private readonly maxActiveFx: number;
  private readonly pool: PoolEntry[] = [];
  private readonly lastPlayedAt = new Map<string, number>();
  private telegraphPool: Phaser.GameObjects.Graphics[] = [];
  private statusOverlayGraphic?: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag, role: 'world' | 'hud' = 'hud') {
    this.scene = scene;
    this.role = role;
    const isCoarse =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window || window.innerWidth <= 960);
    this.maxActiveFx = isCoarse ? 8 : 16;
    bag.trackCleanup(() => this.disposeAll());
  }

  preloadGroup(groupKey: string): void {
    const keys = fxBindingRegistry.getAtlasKeysForGroup(groupKey);
    let queued = false;
    for (const k of keys) {
      if (queueManifestKey(this.scene, k)) queued = true;
    }
    if (queued && !this.scene.load.isLoading()) {
      this.scene.load.start();
    }
  }

  playBurst(
    fxIdOrKey: string,
    x: number,
    y: number,
    opts: { layer?: FxLayerBand; scale?: number; critical?: boolean; frameRate?: number } = {},
  ): boolean {
    if (!this.scene.scene.isActive()) return false;
    const binding = fxBindingRegistry.get(fxIdOrKey);
    const layer = opts.layer ?? binding?.layer ?? (this.role === 'hud' ? 'hud_below_modal' : 'world_actor_over');

    // Enforce strict World vs HUD separation (HUD never draws world FX; world ignores hud_below_modal)
    if (this.role === 'hud' && layer !== 'hud_below_modal') return false;
    if (this.role === 'world' && layer === 'hud_below_modal') return false;

    const reduced = gameStore.getProfile().settings.reducedMotion;
    if (reduced && !opts.critical) return false;

    const nowMs = Date.now();
    const dedupeMs = binding?.dedupeMs ?? 60;
    if (shouldDedupeFx(this.lastPlayedAt, fxIdOrKey, dedupeMs, nowMs)) return false;

    const texKey = binding?.atlasKey ?? fxIdOrKey;
    const framePrefix = binding?.framePrefix;
    const fps = opts.frameRate ?? binding?.fps ?? 15;

    if (!this.scene.textures.exists(texKey)) {
      if (queueManifestKey(this.scene, texKey) && !this.scene.load.isLoading()) {
        this.scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
          if (this.scene.scene.isActive()) {
            this.spawnInternal(texKey, framePrefix, x, y, { ...opts, layer, frameRate: fps }, reduced);
          }
        });
        this.scene.load.start();
      }
      return false;
    }

    return this.spawnInternal(texKey, framePrefix, x, y, { ...opts, layer, frameRate: fps }, reduced);
  }

  /** Integer pixel-aligned Segmented Beam (stepped energy rail + glowing plasma nodes + safe spark crackles). */
  playSegmentedBeam(sx: number, sy: number, ex: number, ey: number, coreColor = 0xd9fbff, rimColor = 0x52cfff): void {
    if (!this.scene.scene.isActive()) return;
    const g = this.scene.add.graphics().setDepth(920);
    const dx = ex - sx;
    const dy = ey - sy;
    const dist = Math.max(8, Math.hypot(dx, dy));
    const segments = Math.max(4, Math.min(22, Math.round(dist / 7)));
    const nx = -dy / dist;
    const ny = dx / dist;

    // Outer beam halo glow + alternating stepped lightning-pulse side sparks
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const px = Math.round(sx + dx * t);
      const py = Math.round(sy + dy * t);
      const radius = i === 0 || i === segments ? 6 : i % 3 === 0 ? 4 : 3;
      g.fillStyle(rimColor, 0.45);
      g.fillRect(px - radius - 1, py - radius - 1, (radius + 1) * 2, (radius + 1) * 2);
      g.fillStyle(rimColor, 0.92);
      g.fillRect(px - radius, py - radius, radius * 2, radius * 2);
      g.fillStyle(coreColor, 1);
      g.fillRect(px - (radius - 1), py - (radius - 1), Math.max(2, radius * 2 - 2), Math.max(2, radius * 2 - 2));
      if (i > 0 && i < segments && i % 2 === 1) {
        const jx = Math.round(px + nx * ((i % 4 === 1 ? 1 : -1) * 5));
        const jy = Math.round(py + ny * ((i % 4 === 1 ? 1 : -1) * 5));
        g.fillStyle(0xffffff, 0.95);
        g.fillRect(jx - 1, jy - 1, 2, 2);
      }
    }
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: 180,
      onComplete: () => g.destroy(),
    });
  }

  /** Subtle impact shake respecting Reduced Motion accessibility setting. */
  triggerCameraShake(intensity = 0.0032, durationMs = 90): void {
    if (!this.scene.scene.isActive() || !this.scene.cameras?.main) return;
    if (gameStore.getProfile().settings.reducedMotion) return;
    this.scene.cameras.main.shake(Math.min(160, durationMs), Math.min(0.006, intensity));
  }

  /** WCAG 2.3.1 governed camera/screen flash shared across scenes. */
  triggerSafeFlash(alpha = 0.25, durationMs = 180, colorRgb: [number, number, number] = [255, 240, 166]): boolean {
    if (!this.scene.scene.isActive() || !this.scene.cameras?.main) return false;
    if (!globalFlashGovernor.tryAcquireFlash(Date.now())) return false;
    const reduced = gameStore.getProfile().settings.reducedMotion;
    const safe = resolveSafeFlashParams(alpha, durationMs, reduced);
    const rect = this.scene.add
      .rectangle(640, 360, 1280, 720, Phaser.Display.Color.GetColor(colorRgb[0], colorRgb[1], colorRgb[2]), safe.alpha)
      .setScrollFactor(0)
      .setDepth(this.role === 'hud' ? 48 : 980);
    this.scene.tweens.add({
      targets: rect,
      alpha: 0,
      duration: safe.durationMs,
      onComplete: () => rect.destroy(),
    });
    return true;
  }

  /** Colorblind-safe pooled telegraph outlines + distinct hatch/rail patterns (GFX-Pool, max 16). */
  syncTelegraphs(telegraphs: ReadonlyArray<Readonly<TelegraphInstance>>, nowTick: number): void {
    if (!this.scene.scene.isActive()) return;
    while (this.telegraphPool.length < Math.min(16, telegraphs.length)) {
      this.telegraphPool.push(this.scene.add.graphics().setDepth(20));
    }
    this.telegraphPool.forEach((g, idx) => {
      g.clear();
      const tel = telegraphs[idx];
      if (!tel) return;
      const totalTicks = Math.max(1, tel.endsAtTick - tel.startsAtTick);
      const progress = Math.max(0, Math.min(1, (nowTick - tel.startsAtTick) / totalTicks));
      const rx = Math.round(tel.x);
      const ry = Math.round(tel.y);

      g.lineStyle(1.5, 0xef4d65, 0.92);
      g.fillStyle(0xef4d65, 0.16 + progress * 0.16);
      if (tel.shape === 'circle') {
        g.fillCircle(rx, ry, tel.radiusOrLengthPx);
        g.strokeCircle(rx, ry, tel.radiusOrLengthPx);
        // Inner converging sweep ring for colorblind clarity
        g.lineStyle(1, 0xffd447, 0.85);
        g.strokeCircle(rx, ry, Math.max(4, Math.round(tel.radiusOrLengthPx * (1 - progress * 0.85))));
      } else if (tel.shape === 'cone') {
        const rad = Phaser.Math.DegToRad(tel.angleDeg);
        const half = Phaser.Math.DegToRad(tel.widthOrAngleDeg / 2);
        g.beginPath();
        g.moveTo(rx, ry);
        g.arc(rx, ry, tel.radiusOrLengthPx, rad - half, rad + half, false);
        g.closePath();
        g.fillPath();
        g.strokePath();
        // Diagonal hatch rib inside cone for non-color differentiation
        g.lineStyle(1, 0xffd447, 0.75);
        g.lineBetween(
          rx,
          ry,
          Math.round(rx + Math.cos(rad) * tel.radiusOrLengthPx),
          Math.round(ry + Math.sin(rad) * tel.radiusOrLengthPx),
        );
      } else {
        const rad = Phaser.Math.DegToRad(tel.angleDeg);
        const ex = Math.round(rx + Math.cos(rad) * tel.radiusOrLengthPx);
        const ey = Math.round(ry + Math.sin(rad) * tel.radiusOrLengthPx);
        const nx = -Math.sin(rad) * Math.max(4, tel.widthOrAngleDeg / 2);
        const ny = Math.cos(rad) * Math.max(4, tel.widthOrAngleDeg / 2);
        g.lineStyle(1.5, 0xef4d65, 0.95);
        g.lineBetween(Math.round(rx + nx), Math.round(ry + ny), Math.round(ex + nx), Math.round(ey + ny));
        g.lineBetween(Math.round(rx - nx), Math.round(ry - ny), Math.round(ex - nx), Math.round(ey - ny));
        g.lineStyle(1, 0xffd447, 0.85);
        g.lineBetween(
          rx,
          ry,
          Math.round(rx + Math.cos(rad) * tel.radiusOrLengthPx * progress),
          Math.round(ry + Math.sin(rad) * tel.radiusOrLengthPx * progress),
        );
      }
    });
  }

  /** Tween-Bbox / micro-pip status overlays above entities (no actor-dummy sprites). */
  syncStatusOverlays(entities: readonly CombatEntityState[]): void {
    if (!this.scene.scene.isActive()) return;
    if (!this.statusOverlayGraphic) {
      this.statusOverlayGraphic = this.scene.add.graphics().setDepth(935);
    }
    const g = this.statusOverlayGraphic;
    g.clear();

    for (const ent of entities) {
      if (ent.hp <= 0 || ent.statuses.length === 0) continue;
      let offset = -((ent.statuses.length - 1) * 5);
      for (const st of ent.statuses) {
        const color = st.statusId.includes('stunned')
          ? 0xffd447
          : st.statusId.includes('chilled')
            ? 0x52cfff
            : st.statusId.includes('sar_burn') || st.statusId.includes('armor_cracked')
              ? 0xef4d65
              : st.statusId.includes('dome') || st.statusId.includes('shield') || st.statusId.includes('aegis')
                ? 0x4ce08a
                : 0x88c8ff;
        g.fillStyle(0x141a33, 1);
        g.fillRect(Math.round(ent.x + offset - 3), Math.round(ent.y - (ent.isBoss ? 44 : 29) - 3), 6, 6);
        g.fillStyle(color, 1);
        g.fillRect(Math.round(ent.x + offset - 2), Math.round(ent.y - (ent.isBoss ? 44 : 29) - 2), 4, 4);
        offset += 8;
      }
    }
  }

  private spawnInternal(
    texKey: string,
    framePrefix: string | undefined,
    x: number,
    y: number,
    opts: { layer?: FxLayerBand; scale?: number; critical?: boolean; frameRate?: number },
    reduced: boolean,
  ): boolean {
    const animKey = framePrefix ? `${texKey}:${framePrefix}:pooled` : `${texKey}-pooled-anim`;
    if (!this.scene.anims.exists(animKey)) {
      let frames = this.scene.textures
        .get(texKey)
        .getFrameNames()
        .filter((n) => n !== '__BASE');
      if (framePrefix) {
        frames = frames
          .filter((n) => n === framePrefix || n.startsWith(`${framePrefix}-`))
          .sort((a, b) => {
            const na = Number.parseInt(a.split('-').pop() ?? '0', 10) || 0;
            const nb = Number.parseInt(b.split('-').pop() ?? '0', 10) || 0;
            return na - nb;
          });
      }
      if (frames.length === 0) return false;
      this.scene.anims.create({
        key: animKey,
        frames: frames.map((frame) => ({ key: texKey, frame })),
        frameRate: opts.frameRate ?? (reduced ? 14 : 16),
        repeat: 0,
      });
    }

    this.reclaimInactive();
    if (this.pool.length >= this.maxActiveFx) {
      const idx = this.pool.findIndex((p) => !p.critical);
      if (idx === -1) return false;
      const [evicted] = this.pool.splice(idx, 1);
      evicted.sprite.setActive(false).setVisible(false).stop();
    }

    const baseDepth = LAYER_DEPTH[opts.layer ?? 'hud_below_modal'];
    const depth = opts.layer === 'world_actor_over' ? Math.round(y + 8) : baseDepth;
    const rx = Math.round(x);
    const ry = Math.round(y);
    let entry = this.pool.find((p) => !p.sprite.active || !p.sprite.visible);
    if (!entry) {
      const sprite = this.scene.add.sprite(rx, ry, texKey).setDepth(depth);
      entry = { sprite, critical: Boolean(opts.critical), startedAt: Date.now() };
      this.pool.push(entry);
    } else {
      entry.sprite.setTexture(texKey).setPosition(rx, ry).setDepth(depth).setActive(true).setVisible(true);
      entry.critical = Boolean(opts.critical);
      entry.startedAt = Date.now();
    }

    // Use crisp integer scale by default for baked 0.5x pixel combat atlases
    const scale = opts.scale ?? 1;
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
    for (const g of this.telegraphPool) {
      if (g.scene) g.destroy();
    }
    this.telegraphPool = [];
    this.statusOverlayGraphic?.destroy();
    this.statusOverlayGraphic = undefined;
    this.lastPlayedAt.clear();
  }
}
