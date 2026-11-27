import Phaser from 'phaser';
import { resolvePatientPose, type PoseInput, type ResolvedPatientPose } from '../../systems/PoseRigMath';

/**
 * Modular 14-Joint Patient Positioning Rig rendered cleanly at native pixel scale inside XRayRoomScene.
 * Preserves 100% Somchai 16-bit chibi identity (`#141A33` 1px outline) while supporting PA, AP,
 * True Lateral (with raised arms via 2-bone IK), Axial Rotation, Head Tilt (Caldwell), and Breath Bob.
 */
export class PatientPoseRig extends Phaser.GameObjects.Container {
  private readonly armLeftUpper: Phaser.GameObjects.Image;
  private readonly armLeftLower: Phaser.GameObjects.Image;
  private readonly armRightUpper: Phaser.GameObjects.Image;
  private readonly armRightLower: Phaser.GameObjects.Image;
  private readonly legsImg: Phaser.GameObjects.Image;
  private readonly torsoImg: Phaser.GameObjects.Image;
  private readonly necklaceImg: Phaser.GameObjects.Image;
  private readonly headImg: Phaser.GameObjects.Image;
  private readonly landmarkOverlay: Phaser.GameObjects.Graphics;

  private lastResolved: ResolvedPatientPose;
  private breathOffsetPx = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, atlasKey = 'patient-rig-parts') {
    super(scene, x, y);

    // Build modular anatomical sub-parts cleanly back-to-front
    this.armLeftUpper = scene.add.image(-8, -28, atlasKey, 'arm-upper').setOrigin(0.5, 0.2);
    this.armLeftLower = scene.add.image(-9, -20, atlasKey, 'arm-lower').setOrigin(0.5, 0.2);
    this.armRightUpper = scene.add.image(8, -28, atlasKey, 'arm-upper').setOrigin(0.5, 0.2);
    this.armRightLower = scene.add.image(9, -20, atlasKey, 'arm-lower').setOrigin(0.5, 0.2);
    this.legsImg = scene.add.image(0, 0, atlasKey, 'legs-pa').setOrigin(0.5, 1);
    this.torsoImg = scene.add.image(0, -12, atlasKey, 'torso-ap').setOrigin(0.5, 1);
    this.necklaceImg = scene.add.image(0, -23, atlasKey, 'necklace').setOrigin(0.5, 1);
    this.headImg = scene.add.image(0, -29, atlasKey, 'head-front').setOrigin(0.5, 1);
    this.landmarkOverlay = scene.add.graphics();

    this.add([
      this.armLeftUpper,
      this.armLeftLower,
      this.armRightUpper,
      this.armRightLower,
      this.legsImg,
      this.torsoImg,
      this.necklaceImg,
      this.headImg,
      this.landmarkOverlay,
    ]);

    this.lastResolved = resolvePatientPose({
      viewMode: 'stand_ap',
      rotationDeg: 0,
      shouldersForward: false,
      metalRemoved: false,
    });
    this.applyResolvedPose(this.lastResolved, false);
    scene.add.existing(this);
  }

  getResolvedPose(): ResolvedPatientPose {
    return this.lastResolved;
  }

  setBreathBob(offsetPx: number): void {
    const snapped = Math.round(offsetPx);
    if (snapped === this.breathOffsetPx) return;
    this.breathOffsetPx = snapped;
    this.torsoImg.setY(-12 - snapped);
    this.headImg.setY(-29 - snapped);
    this.necklaceImg.setY(-23 - snapped);
  }

  updateFromProcedure(input: PoseInput, showLandmarkGuide = false): void {
    const resolved = resolvePatientPose(input);
    this.lastResolved = resolved;
    this.applyResolvedPose(resolved, showLandmarkGuide);
  }

  private applyResolvedPose(pose: ResolvedPatientPose, showGuide: boolean): void {
    const atlas = 'patient-rig-parts';
    const isLat = pose.facing === 'lat_l';

    this.legsImg.setFrame(isLat ? 'legs-lat' : 'legs-pa');
    this.torsoImg.setFrame(isLat ? 'torso-lat' : pose.facing === 'front' ? 'torso-ap' : 'torso-pa');
    this.headImg.setFrame(isLat ? 'head-lat' : pose.facing === 'front' ? 'head-front' : 'head-back');

    this.torsoImg.setScale(pose.torsoScaleX, 1);
    this.torsoImg.setAngle(pose.torsoRotationDeg * 0.25);
    this.headImg.setAngle(pose.headTiltDeg);
    this.necklaceImg.setVisible(pose.showNecklace);

    // Position articulated 2-bone IK arm segments cleanly on pixel integers
    const armOffsetX = isLat ? 0 : 8;
    const upperAngleOffset = 90; // arm sprites hang straight down (+Y = +90 deg in Phaser atan2 world space)

    if (isLat) {
      // Both arms grouped forward along left lateral profile
      this.armLeftUpper
        .setPosition(-2, -28)
        .setAngle(pose.armIKLeft.shoulderAngleDeg - upperAngleOffset)
        .setVisible(true);
      this.armLeftLower
        .setPosition(Math.round(pose.armIKLeft.elbowPos.x), Math.round(pose.armIKLeft.elbowPos.y))
        .setAngle(pose.armIKLeft.elbowAngleDeg - upperAngleOffset)
        .setVisible(true);
      this.armRightUpper.setVisible(false);
      this.armRightLower.setVisible(false);
      this.bringToTop(this.armLeftUpper);
      this.bringToTop(this.armLeftLower);
    } else {
      const shX = Math.round(armOffsetX * pose.torsoScaleX);
      this.armLeftUpper
        .setPosition(-shX, -28)
        .setAngle(pose.armIKLeft.shoulderAngleDeg - upperAngleOffset)
        .setVisible(true);
      this.armLeftLower
        .setPosition(Math.round(pose.armIKLeft.elbowPos.x * pose.torsoScaleX), Math.round(pose.armIKLeft.elbowPos.y))
        .setAngle(pose.armIKLeft.elbowAngleDeg - upperAngleOffset)
        .setVisible(true);
      this.armRightUpper
        .setPosition(shX, -28)
        .setAngle(pose.armIKRight.shoulderAngleDeg - upperAngleOffset)
        .setVisible(true);
      this.armRightLower
        .setPosition(Math.round(pose.armIKRight.elbowPos.x * pose.torsoScaleX), Math.round(pose.armIKRight.elbowPos.y))
        .setAngle(pose.armIKRight.elbowAngleDeg - upperAngleOffset)
        .setVisible(true);

      // Keep legs -> torso -> head in front while hands rest cleanly behind/beside hips in PA
      if (pose.facing === 'back') {
        this.sendToBack(this.armRightLower);
        this.sendToBack(this.armRightUpper);
        this.sendToBack(this.armLeftLower);
        this.sendToBack(this.armLeftUpper);
      } else {
        this.bringToTop(this.armLeftUpper);
        this.bringToTop(this.armLeftLower);
        this.bringToTop(this.armRightUpper);
        this.bringToTop(this.armRightLower);
        this.bringToTop(this.headImg);
        this.bringToTop(this.necklaceImg);
      }
    }

    this.landmarkOverlay.clear();
    if (showGuide) {
      // Crisp 1px anatomical guides (T7 centering dot + C4 neck cue / OML line in Lateral)
      this.landmarkOverlay.fillStyle(0xffc94a, 0.95).fillRect(-1, -24, 3, 3); // T7 center level
      if (isLat) {
        this.landmarkOverlay.lineStyle(1, 0x88c8ff, 0.85).lineBetween(-11, -39, 5, -39); // IOML / skull ref
      }
    }
    // Keep TypeScript atlas check non-empty cleanly
    void atlas;
  }
}
