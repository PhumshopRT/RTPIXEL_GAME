import Phaser from 'phaser';
import manifestData from '../data/assets.manifest.json';

export interface ManifestEntry {
  key: string;
  type: 'image' | 'spritesheet' | 'atlas';
  path: string;
  preload?: boolean;
  frameWidth?: number;
  frameHeight?: number;
  atlasJson?: string;
}

function enqueueEntry(scene: Phaser.Scene, entry: ManifestEntry, base: string): void {
  if (scene.textures.exists(entry.key)) return;
  const url = `${base}${entry.path}`;

  if (entry.type === 'image') {
    scene.load.image(entry.key, url);
  } else if (entry.type === 'spritesheet') {
    scene.load.spritesheet(entry.key, url, {
      frameWidth: entry.frameWidth ?? 32,
      frameHeight: entry.frameHeight ?? 32,
    });
  } else if (entry.type === 'atlas' && entry.atlasJson) {
    scene.load.atlas(entry.key, url, `${base}${entry.atlasJson}`);
  }
}

/** Queues core manifest assets into a Phaser loader, deferring `preload: false` entries until needed. */
export function queueManifestAssets(scene: Phaser.Scene, opts: { includeDeferred?: boolean } = {}): void {
  const rawBase = import.meta.env.BASE_URL || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const entries = manifestData.assets as ManifestEntry[];

  for (const entry of entries) {
    if (!opts.includeDeferred && entry.preload === false) continue;
    enqueueEntry(scene, entry, base);
  }
}

/** Queues a single deferred manifest key for on-demand zone/FX lazy loading. */
export function queueManifestKey(scene: Phaser.Scene, key: string): boolean {
  const rawBase = import.meta.env.BASE_URL || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const entry = (manifestData.assets as ManifestEntry[]).find((a) => a.key === key);
  if (!entry) return false;
  enqueueEntry(scene, entry, base);
  return true;
}
