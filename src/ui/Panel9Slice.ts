import Phaser from 'phaser';

export type PanelVariant = 'navy' | 'gold';

export interface PanelOptions {
  variant?: PanelVariant;
  onClick?: () => void;
}

/**
 * Draws a crisp 16-bit double-bordered pixel frame compatible with Phaser.CANVAS and WebGL.
 * Wraps graphics & hit proxy inside one Container so setVisible(), setDepth(), and destroy()
 * consistently affect the entire panel.
 */
export function createNineSlicePanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  variantOrOpts: PanelVariant | PanelOptions = 'navy',
): Phaser.GameObjects.Container {
  const opts: PanelOptions = typeof variantOrOpts === 'string' ? { variant: variantOrOpts } : variantOrOpts;
  const isGold = (opts.variant ?? 'navy') === 'gold';

  const container = scene.add.container(x, y);
  const g = scene.add.graphics();

  const outerInk = 0x0a1330;
  const rimLight = isGold ? 0xfff0a6 : 0x8cc8ff;
  const innerRim = isGold ? 0xd98016 : 0x3b68ad;
  const fillTop = isGold ? 0xffcf56 : 0x1e3c80;
  const fillBot = isGold ? 0xe5961e : 0x10224f;
  const topHighlight = isGold ? 0xffe48a : 0x2c56ad;

  // Use Canvas+WebGL-safe solid fills rather than WebGL-only fillGradientStyle
  g.fillStyle(outerInk, 0.96).fillRoundedRect(0, 0, width, height, 6);
  g.fillStyle(fillBot, 0.96).fillRoundedRect(3, 3, width - 6, height - 6, 4);
  g.fillStyle(fillTop, 0.92).fillRoundedRect(3, 3, width - 6, Math.max(4, Math.floor((height - 6) * 0.52)), 3);
  g.fillStyle(topHighlight, 0.55).fillRect(6, 5, Math.max(0, width - 12), 2);
  g.lineStyle(2, rimLight, 1).strokeRoundedRect(1, 1, width - 2, height - 2, 5);
  g.lineStyle(1.5, innerRim, 0.95).strokeRoundedRect(5, 5, width - 10, height - 10, 3);
  container.add(g);

  if (opts.onClick) {
    const hit = scene.add.rectangle(0, 0, width, height, 0x000000, 0).setOrigin(0).setInteractive({
      useHandCursor: true,
    });
    hit.on('pointerdown', opts.onClick);
    container.add(hit);
    container.once(Phaser.GameObjects.Events.DESTROY, () => {
      hit.removeAllListeners();
    });
  }

  return container;
}
