import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import { t } from '../core/i18n';
import { gameStore } from '../core/GameStore';
import { zoneSystem } from '../systems/ZoneSystem';
import { createNineSlicePanel } from './Panel9Slice';

const MAP_WORLD_W = 42 * 16;
const MAP_WORLD_H = 26 * 16;

/**
 * Live radar minimap inside top-right REF-HOSPITAL frame (1056,90 - 1263,275).
 * Displays stylized campus geometry, real-time glowing cyan player diamond,
 * pulsing quest pin, and opens the expanded Hospital Map modal on click.
 */
export class MinimapWidget {
  private readonly boxX = 1056;
  private readonly boxY = 90;
  private readonly boxW = 207;
  private readonly boxH = 185;
  private readonly mapX = 1068;
  private readonly mapY = 132;
  private readonly mapW = 183;
  private readonly mapH = 113;

  private readonly playerDot: Phaser.GameObjects.Rectangle;
  private readonly playerGlow: Phaser.GameObjects.Arc;
  private readonly targetPin: Phaser.GameObjects.Arc;
  private readonly coordsText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag) {
    const bg = createNineSlicePanel(scene, this.boxX, this.boxY, this.boxW, this.boxH, {
      variant: 'navy',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('menu:open', { menu: 'map' });
      },
    });
    bag.trackCleanup(() => bg.destroy());
    createThaiText(scene, this.boxX + this.boxW / 2, this.boxY + 12, t('hud.hospital_map'), {
      preset: 'hud',
      fontSize: '13px',
      color: '#ffffff',
    }).setOrigin(0.5, 0);

    // Draw stylized miniature schematic matching 42x26 campus tiles
    const g = scene.add.graphics();
    const sx = (wx: number) => this.mapX + (wx / MAP_WORLD_W) * this.mapW;
    const sy = (wy: number) => this.mapY + (wy / MAP_WORLD_H) * this.mapH;
    const sw = (ww: number) => (ww / MAP_WORLD_W) * this.mapW;
    const sh = (wh: number) => (wh / MAP_WORLD_H) * this.mapH;

    // Grass base & inner frame
    g.fillStyle(0x3a8448, 1).fillRect(this.mapX, this.mapY, this.mapW, this.mapH);
    // Left asphalt road
    g.fillStyle(0x3e4960, 1).fillRect(sx(0), sy(0), sw(5 * 16), sh(MAP_WORLD_H));
    // Courtyard plaza brick walkway
    g.fillStyle(0xd9c2a2, 1).fillRect(sx(7 * 16), sy(10 * 16), sw(29 * 16), sh(4 * 16));
    g.fillRect(sx(18 * 16), sy(14 * 16), sw(6 * 16), sh(10 * 16));
    g.fillRect(sx(16 * 16), sy(16 * 16), sw(10 * 16), sh(6 * 16));
    // RADIOLOGY building wing + cutaway ivory lobby
    g.fillStyle(0xc9d7f0, 1).fillRect(sx(11 * 16), sy(0), sw(20 * 16), sh(9 * 16));
    g.fillStyle(0x2d69b8, 1).fillRect(sx(17 * 16), sy(1.5 * 16), sw(8 * 16), sh(2 * 16));
    // Circular courtyard fountain
    g.fillStyle(0x52cfff, 1).fillCircle(sx(21 * 16), sy(19 * 16), 8);
    // Right X-Ray/CT/MRI hallway
    g.fillStyle(0x8bb6df, 1).fillRect(sx(34 * 16), sy(10 * 16), sw(3 * 16), sh(12 * 16));
    g.lineStyle(2, 0x8bc6ff, 1).strokeRect(this.mapX, this.mapY, this.mapW, this.mapH);

    this.targetPin = scene.add.circle(sx(248), sy(104), 5, 0xffd54f).setStrokeStyle(2, 0x141a33).setDepth(21);
    const pinTween = scene.tweens.add({
      targets: this.targetPin,
      scale: { from: 0.85, to: 1.3 },
      duration: 520,
      yoyo: true,
      repeat: -1,
    });
    bag.trackTween(pinTween);

    this.playerGlow = scene.add.circle(sx(320), sy(240), 7, 0x4be3ff, 0.35).setDepth(22);
    this.playerDot = scene.add
      .rectangle(sx(320), sy(240), 7, 7, 0x70f4ff)
      .setRotation(Math.PI / 4)
      .setStrokeStyle(1.5, 0xffffff)
      .setDepth(23);

    this.coordsText = createThaiText(
      scene,
      this.boxX + this.boxW / 2,
      this.mapY + this.mapH + 4,
      'RADIOLOGY · คลิกขยาย',
      {
        preset: 'caption',
        fontSize: '10px',
        color: '#bfe3ff',
      },
    ).setOrigin(0.5, 0);
  }

  updatePositions(playerX: number, playerY: number, targetPos: { x: number; y: number } | null): void {
    const px = this.mapX + Phaser.Math.Clamp(playerX / MAP_WORLD_W, 0, 1) * this.mapW;
    const py = this.mapY + Phaser.Math.Clamp(playerY / MAP_WORLD_H, 0, 1) * this.mapH;
    this.playerDot.setPosition(px, py);
    this.playerGlow.setPosition(px, py);

    if (targetPos) {
      const tx = this.mapX + Phaser.Math.Clamp(targetPos.x / MAP_WORLD_W, 0, 1) * this.mapW;
      const ty = this.mapY + Phaser.Math.Clamp(targetPos.y / MAP_WORLD_H, 0, 1) * this.mapH;
      this.targetPin.setVisible(true).setPosition(tx, ty);
    } else {
      this.targetPin.setVisible(false);
    }

    const curZone = gameStore.getProfile().currentZone || 'hospital';
    if (curZone === 'hospital') {
      const insideLobby = playerY < 146 && playerX >= 176 && playerX <= 496;
      this.coordsText.setText(insideLobby ? 'Lobby ภายใน · คลิกแผนที่' : 'ลานหน้าแผนก · คลิกแผนที่');
    } else {
      const z = zoneSystem.getZone(curZone);
      this.coordsText.setText(`${z?.short ?? curZone} · คลิก M แผนที่`);
    }
  }
}
