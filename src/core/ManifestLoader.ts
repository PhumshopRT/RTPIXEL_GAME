import Phaser from 'phaser';
import manifestData from '../data/assets.manifest.json';

export interface ManifestEntry {
  key: string;
  type: 'image' | 'spritesheet' | 'atlas';
  path: string;
  frameWidth?: number;
  frameHeight?: number;
  atlasJson?: string;
}

/** Queues manifest assets into a Phaser loader using import.meta.env.BASE_URL safely. */
export function queueManifestAssets(scene: Phaser.Scene): void {
  const rawBase = import.meta.env.BASE_URL || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const entries = manifestData.assets as ManifestEntry[];

  for (const entry of entries) {
    if (scene.textures.exists(entry.key)) continue;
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
}
