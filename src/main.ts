import Phaser from 'phaser';
import './styles/app.css';
import { installTestHooks } from './core/devHooks';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { TitleScene } from './scenes/TitleScene';
import { HospitalWorldScene } from './scenes/HospitalWorldScene';
import { XRayRoomScene } from './scenes/XRayRoomScene';
import { DungeonScene } from './scenes/DungeonScene';
import { UIScene } from './scenes/UIScene';

const game = new Phaser.Game({
  type: Phaser.CANVAS,
  parent: 'game-world',
  width: 1280,
  height: 720,
  backgroundColor: '#0e193d',
  pixelArt: true,
  antialias: false,
  roundPixels: true,
  render: {
    pixelArt: true,
    antialias: false,
    roundPixels: true,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
    },
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, PreloadScene, TitleScene, HospitalWorldScene, XRayRoomScene, DungeonScene, UIScene],
});

if (import.meta.env.VITE_TEST_HOOKS === '1') {
  installTestHooks(game);
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((reg) => reg.update().catch(() => undefined))
      .catch(() => undefined);
  });
}
