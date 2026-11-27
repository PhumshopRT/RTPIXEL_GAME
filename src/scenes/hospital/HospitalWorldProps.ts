import Phaser from 'phaser';
import { t } from '../../core/i18n';
import { SceneDisposalBag } from '../../core/SceneRouter';
import { createThaiText } from '../../core/ThaiText';

/** Places static/animated exterior & cutaway lobby props cleanly for HospitalWorldScene. */
export function buildHospitalWorldProps(scene: Phaser.Scene, bag: SceneDisposalBag): void {
  const atlas = 'hospital-campus';

  scene.add.image(336, 160, atlas, 'radiology-facade').setOrigin(0.5, 1).setDepth(50);
  createThaiText(scene, 344, 114, t('sign.radiology'), {
    preset: 'heading',
    fontSize: '11px',
    color: '#ffffff',
    stroke: '#0c1f4a',
    strokeThickness: 2,
  })
    .setOrigin(0.5)
    .setDepth(55);

  // Cutaway indoor lobby props
  scene.add.image(252, 86, atlas, 'lobby-desk').setOrigin(0.5, 1).setDepth(76);
  scene.add.image(424, 80, atlas, 'lobby-lightbox').setOrigin(0.5, 1).setDepth(60);
  scene.add.image(356, 86, atlas, 'waiting-seats').setOrigin(0.5, 1).setDepth(74);
  scene.add.image(194, 88, atlas, 'potted-plant').setOrigin(0.5, 1).setDepth(88);
  scene.add.image(474, 88, atlas, 'potted-plant').setOrigin(0.5, 1).setDepth(88);

  // Left lane ambulance + flashing siren beacons
  scene.add.image(40, 150, atlas, 'ambulance').setOrigin(0.5, 1).setDepth(150);
  const sirenBlue = scene.add.circle(34, 118, 5, 0x3ec8ff, 0.85).setDepth(155);
  const sirenRed = scene.add.circle(46, 118, 5, 0xff4c65, 0.15).setDepth(155);
  bag.trackTimer(
    scene.time.addEvent({
      delay: 380,
      loop: true,
      callback: () => {
        if (!sirenBlue.active || !sirenRed.active) return;
        const flip = sirenBlue.alpha > 0.5;
        sirenBlue.setAlpha(flip ? 0.15 : 0.9);
        sirenRed.setAlpha(flip ? 0.9 : 0.15);
      },
    }),
  );

  scene.add.image(102, 162, atlas, 'bus-stop').setOrigin(0.5, 1).setDepth(162);

  // Central courtyard stone fountain + PixelFX loop
  scene.add.image(336, 326, atlas, 'fountain-basin').setOrigin(0.5, 1).setDepth(306);
  if (scene.textures.exists('fx-fountain')) {
    if (!scene.anims.exists('fountain-loop')) {
      scene.anims.create({
        key: 'fountain-loop',
        frames: scene.anims.generateFrameNames('fx-fountain', { prefix: 'fountain ', start: 0, end: 59 }),
        frameRate: 24,
        repeat: -1,
      });
    }
    scene.add.sprite(336, 316, 'fx-fountain').setOrigin(0.5, 1).setScale(0.52).setDepth(316).play('fountain-loop');
  }

  // Oak trees with Y-sorted trunks and canopy overhead layers
  for (const [tx, ty] of [
    [9, 13],
    [9, 20],
    [30, 13],
    [30, 20],
    [14, 23],
    [27, 23],
  ] as const) {
    const cx = (tx + 0.5) * 16;
    const by = (ty + 1) * 16;
    scene.add
      .image(cx, by, atlas, 'tree-trunk')
      .setOrigin(0.5, 1)
      .setDepth(by - 2);
    scene.add
      .image(cx, by - 12, atlas, 'tree-canopy')
      .setOrigin(0.5, 1)
      .setDepth(900);
  }

  for (const [lx, ly] of [
    [240, 212],
    [432, 212],
    [252, 344],
    [420, 344],
  ]) {
    scene.add.image(lx, ly, atlas, 'streetlamp').setOrigin(0.5, 1).setDepth(ly);
  }
  scene.add.image(216, 224, atlas, 'bench').setOrigin(0.5, 1).setDepth(224);
  scene.add.image(456, 224, atlas, 'bench').setOrigin(0.5, 1).setDepth(224);
  for (const [fx, fy] of [
    [136, 250],
    [254, 248],
    [440, 254],
    [172, 360],
    [428, 360],
  ]) {
    scene.add
      .image(fx, fy, atlas, 'flowerbed')
      .setOrigin(0.5, 1)
      .setDepth(fy - 10);
  }

  scene.add.image(168, 176, atlas, 'safety-board').setOrigin(0.5, 1).setDepth(176);
  scene.add.image(456, 176, atlas, 'safety-board').setOrigin(0.5, 1).setDepth(176);

  scene.add.image(190, 286, atlas, 'signpost-3way').setOrigin(0.5, 1).setDepth(286);
  for (const [labelText, dy] of [
    ['X-Ray Room >', -45],
    ['CT Room >', -30],
    ['MRI Room >', -15],
  ] as const) {
    createThaiText(scene, 190, 286 + dy, labelText, {
      preset: 'hud',
      fontSize: '7px',
      color: '#ffffff',
      stroke: '#0d224f',
      strokeThickness: 2,
    })
      .setOrigin(0.5)
      .setDepth(288);
  }

  for (const [doorY, frame, label, color] of [
    [208, 'ward-door-open', 'X-Ray Room', '#ffd86b'],
    [272, 'ward-door-locked', 'CT Room', '#b4cce8'],
    [336, 'ward-door-locked', 'MRI Room', '#b4cce8'],
  ] as const) {
    scene.add.image(600, doorY, atlas, frame).setOrigin(0.5, 1).setDepth(doorY);
    createThaiText(scene, 600, doorY - 38, label, {
      preset: 'caption',
      fontSize: '7px',
      color,
      stroke: '#0e1d44',
      strokeThickness: 2,
    })
      .setOrigin(0.5)
      .setDepth(doorY + 2);
  }
}
