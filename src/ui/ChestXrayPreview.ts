import Phaser from 'phaser';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import type { ChestPAEvaluation } from '../systems/ExposureModel';
import { procedureSystem, type ProcedureSnapshot } from '../systems/ProcedureSystem';
import { skillTreeSystem } from '../systems/SkillTreeSystem';

const PROJ_ATLAS_PREFIX: Record<string, string> = {
  'chest-lateral': 'chest-lat',
  'hand-pa': 'hand-pa',
  'wrist-pa': 'wrist-pa',
  'knee-ap': 'knee-ap',
  'c-spine-lat': 'cspine-lat',
  'skull-caldwell': 'skull-caldwell',
  'l-spine-ap': 'lspine-ap',
};

/**
 * Interactive Image Preview viewport inside UIScene (right-hand panel in REF-XRAY).
 * Renders separated Chest PA radiograph anatomy (`xray-chest-layers`) AND multi-projection layers
 * for Cases 2-5 + C-Spine Lateral (`xray-proj-layers`), complete with artifact feedback & scanner sweep.
 */
export class ChestXrayPreview {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly viewW = 200;
  private readonly viewH = 228;
  private readonly originX: number;
  private readonly originY: number;

  // Dynamic Chest PA & multi-projection layer sprites
  private readonly filmBg: Phaser.GameObjects.Image;
  private readonly softTissue: Phaser.GameObjects.Image;
  private readonly lungs: Phaser.GameObjects.Image;
  private readonly mediastinum: Phaser.GameObjects.Image;
  private readonly ribsUpper: Phaser.GameObjects.Image;
  private readonly ribsLower: Phaser.GameObjects.Image;
  private readonly clavicles: Phaser.GameObjects.Image;
  private readonly scapulaeOver: Phaser.GameObjects.Image;
  private readonly necklaceLayer: Phaser.GameObjects.Image;
  private readonly projBase?: Phaser.GameObjects.Image;
  private readonly projArtifact?: Phaser.GameObjects.Image;
  private readonly noiseLayer: Phaser.GameObjects.Image;
  private readonly darkWash: Phaser.GameObjects.Rectangle;
  private readonly collimationMaskG: Phaser.GameObjects.Graphics;
  private readonly overlayG: Phaser.GameObjects.Graphics;
  private readonly markerBadge: Phaser.GameObjects.Text;
  private readonly statusTag: Phaser.GameObjects.Text;
  private readonly scanSprite?: Phaser.GameObjects.Sprite;

  private showingRadiograph = false;

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag, centerX: number, topY: number) {
    this.scene = scene;
    this.originX = Math.round(centerX - this.viewW / 2);
    this.originY = topY;
    this.root = scene.add.container(0, 0).setDepth(35);

    const cx = this.originX + this.viewW / 2;
    const cy = this.originY + this.viewH / 2;
    const key = 'xray-chest-layers';

    const makeLayer = (frame: string) =>
      scene.add.image(cx, cy, key, frame).setDisplaySize(this.viewW, this.viewH).setOrigin(0.5);

    this.filmBg = makeLayer('film-bg');
    this.softTissue = makeLayer('soft-tissue');
    this.lungs = makeLayer('lungs');
    this.mediastinum = makeLayer('mediastinum');
    this.ribsUpper = makeLayer('ribs-upper');
    this.ribsLower = makeLayer('ribs-lower');
    this.clavicles = makeLayer('clavicles');
    this.scapulaeOver = makeLayer('scapulae-over');
    this.necklaceLayer = makeLayer('necklace-artifact');

    if (scene.textures.exists('xray-proj-layers')) {
      this.projBase = scene.add
        .image(cx, cy, 'xray-proj-layers', 'chest-lat-base')
        .setDisplaySize(this.viewW, this.viewH)
        .setOrigin(0.5)
        .setVisible(false);
      this.projArtifact = scene.add
        .image(cx, cy, 'xray-proj-layers', 'chest-lat-artifact')
        .setDisplaySize(this.viewW, this.viewH)
        .setOrigin(0.5)
        .setVisible(false);
    }

    this.noiseLayer = makeLayer('noise-grain');
    this.darkWash = scene.add.rectangle(cx, cy, this.viewW, this.viewH, 0x050914, 0.45);

    this.collimationMaskG = scene.add.graphics();
    this.overlayG = scene.add.graphics();

    this.markerBadge = createThaiText(scene, this.originX + 14, this.originY + 12, '', {
      preset: 'badge',
      fontSize: '14px',
      color: '#fff6b0',
      stroke: '#091229',
      strokeThickness: 3,
    }).setOrigin(0.5);

    this.statusTag = createThaiText(scene, cx, this.originY + this.viewH - 12, 'SCOUT VIEW', {
      preset: 'caption',
      fontSize: '10px',
      color: '#8bd0ff',
      stroke: '#091229',
      strokeThickness: 2,
    }).setOrigin(0.5);

    const children: Phaser.GameObjects.GameObject[] = [
      this.filmBg,
      this.softTissue,
      this.lungs,
      this.mediastinum,
      this.ribsUpper,
      this.ribsLower,
      this.clavicles,
      this.scapulaeOver,
      this.necklaceLayer,
    ];
    if (this.projBase) children.push(this.projBase);
    if (this.projArtifact) children.push(this.projArtifact);
    children.push(
      this.noiseLayer,
      this.darkWash,
      this.collimationMaskG,
      this.overlayG,
      this.markerBadge,
      this.statusTag,
    );
    this.root.add(children);

    if (scene.textures.exists('fx-scanner')) {
      if (!scene.anims.exists('xray-scan-sweep')) {
        const frames = scene.textures
          .get('fx-scanner')
          .getFrameNames()
          .filter((n) => n !== '__BASE');
        if (frames.length > 0) {
          scene.anims.create({
            key: 'xray-scan-sweep',
            frames: frames.map((frame) => ({ key: 'fx-scanner', frame })),
            frameRate: 84,
            repeat: 0,
          });
        }
      }
      if (scene.anims.exists('xray-scan-sweep')) {
        this.scanSprite = scene.add
          .sprite(cx, cy, 'fx-scanner')
          .setDisplaySize(this.viewW, this.viewH)
          .setVisible(false)
          .setDepth(36);
        this.root.add(this.scanSprite);
      }
    }

    bag.trackCleanup(() => this.root.destroy(true));
  }

  updateLiveScout(snap: ProcedureSnapshot): void {
    if (this.showingRadiograph && snap.lastEvaluation) return;
    this.renderState(snap, false, snap.lastEvaluation);
  }

  playExposeReveal(snap: ProcedureSnapshot, evaluation: ChestPAEvaluation): void {
    this.showingRadiograph = true;
    this.renderState(snap, true, evaluation);
    if (this.scanSprite && this.scene.anims.exists('xray-scan-sweep')) {
      this.scanSprite.setVisible(true).play('xray-scan-sweep');
      this.scanSprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        if (this.scanSprite?.active) this.scanSprite.setVisible(false);
      });
    }
  }

  resetToScout(snap: ProcedureSnapshot): void {
    this.showingRadiograph = false;
    this.renderState(snap, false, null);
  }

  private renderState(snap: ProcedureSnapshot, exposed: boolean, evalRes: ChestPAEvaluation | null): void {
    const ox = this.originX;
    const oy = this.originY;
    const w = this.viewW;
    const h = this.viewH;
    const cx = ox + w / 2;
    const cy = oy + h / 2;

    const projPrefix = PROJ_ATLAS_PREFIX[snap.caseId];
    const chestLayers = [
      this.softTissue,
      this.lungs,
      this.mediastinum,
      this.ribsUpper,
      this.ribsLower,
      this.clavicles,
      this.scapulaeOver,
      this.necklaceLayer,
    ];

    if (projPrefix && this.projBase && this.projArtifact && this.scene.textures.exists('xray-proj-layers')) {
      for (const l of chestLayers) l.setVisible(false);
      const tex = this.scene.textures.get('xray-proj-layers');
      const baseFrame = `${projPrefix}-base`;
      const artFrame = `${projPrefix}-artifact`;
      const activeCase = procedureSystem.getActiveCase();
      const rotDelta = Math.max(
        -10,
        Math.min(10, Math.round((snap.rotationDeg - activeCase.pose.targetRotationDeg) * 0.5)),
      );

      this.projBase
        .setFrame(tex.has(baseFrame) ? baseFrame : 'chest-lat-base')
        .setPosition(cx + rotDelta, cy)
        .setAlpha(exposed ? 0.96 : 0.36)
        .setVisible(true);

      const showArt = !snap.metalRemoved || !snap.shouldersForward;
      this.projArtifact
        .setFrame(tex.has(artFrame) ? artFrame : 'chest-lat-artifact')
        .setPosition(cx + rotDelta, cy)
        .setAlpha(exposed ? 0.95 : 0.55)
        .setVisible(showArt);
    } else {
      if (this.projBase) this.projBase.setVisible(false);
      if (this.projArtifact) this.projArtifact.setVisible(false);
      this.softTissue.setVisible(true);
      this.lungs.setVisible(true);
      this.mediastinum.setVisible(true);
      this.ribsUpper.setVisible(true);
      this.ribsLower.setVisible(true);
      this.clavicles.setVisible(true);

      const baseVis = exposed ? 1 : 0.34;
      this.softTissue.setAlpha(baseVis);
      this.lungs.setAlpha(exposed ? Math.min(1, 0.72 + (evalRes?.physics.lungBrightness ?? 1) * 0.25) : 0.35);
      this.mediastinum.setAlpha(exposed ? 0.96 : 0.36);

      const mag = evalRes?.physics.magnificationRatio ?? 1 + Math.max(0, 180 - snap.sid) * 0.0025;
      this.mediastinum.setDisplaySize(Math.round(w * mag), h);

      const skewPx = Math.round(snap.rotationDeg * 1.1);
      this.clavicles.setPosition(cx + skewPx, cy).setAlpha(exposed ? 0.96 : 0.4);

      const ribsCount = evalRes?.physics.posteriorRibsShown ?? Math.round(7 + snap.breathQuality * 4);
      this.ribsUpper.setAlpha(exposed ? 0.92 : 0.32);
      this.ribsLower.setAlpha(exposed && ribsCount >= 10 ? 0.92 : exposed ? 0.22 : 0.15);

      this.scapulaeOver.setVisible(!snap.shouldersForward).setAlpha(exposed ? 0.85 : 0.42);
      this.necklaceLayer.setVisible(!snap.metalRemoved).setAlpha(exposed ? 1 : 0.85);
    }

    if (exposed && evalRes) {
      const di = evalRes.physics.deviationIndex;
      if (di < -0.5) {
        this.darkWash.setFillStyle(0xd9e8ff, Math.min(0.58, Math.abs(di) * 0.08)).setVisible(true);
      } else if (di > 0.8) {
        this.darkWash.setFillStyle(0x020408, Math.min(0.74, (di - 0.5) * 0.14)).setVisible(true);
      } else {
        this.darkWash.setVisible(false);
      }
      this.noiseLayer.setAlpha(evalRes.physics.quantumMottleAlpha);
    } else {
      this.darkWash.setFillStyle(0x0a1632, 0.42).setVisible(true);
      this.noiseLayer.setAlpha(0.08);
    }

    this.collimationMaskG.clear();
    const col = snap.collimation;
    const lx = ox + col.left * w;
    const rx = ox + col.right * w;
    const ty = oy + col.top * h;
    const by = oy + col.bottom * h;
    this.collimationMaskG.fillStyle(0x030712, exposed ? 0.96 : 0.56);
    this.collimationMaskG.fillRect(ox, oy, lx - ox, h);
    this.collimationMaskG.fillRect(rx, oy, ox + w - rx, h);
    this.collimationMaskG.fillRect(lx, oy, rx - lx, ty - oy);
    this.collimationMaskG.fillRect(lx, by, rx - lx, oy + h - by);

    this.overlayG.clear();
    if (!exposed) {
      this.overlayG.lineStyle(2, snap.collimateDone ? 0x52eb94 : 0x56c9ff, 0.9);
      this.overlayG.strokeRect(lx, ty, rx - lx, by - ty);
      this.overlayG.lineStyle(1.5, snap.t7Centered ? 0x52eb94 : 0xffcf56, 0.85);
      this.overlayG.lineBetween(cx - 12, oy + h * 0.44, cx + 12, oy + h * 0.44);
      this.overlayG.lineBetween(cx, oy + h * 0.44 - 12, cx, oy + h * 0.44 + 12);
    } else if (evalRes) {
      const mods = skillTreeSystem.getModifiers();
      if (mods.detailedReviewOverlay) {
        this.overlayG.lineStyle(2, snap.breathQuality >= 0.72 ? 0x4ce08a : 0xff5a6b, 0.9);
        this.overlayG.strokeCircle(ox + w * 0.34, oy + h * 0.72, 10);
        this.overlayG.lineStyle(2, snap.shouldersForward ? 0x4ce08a : 0xffcf56, 0.9);
        this.overlayG.strokeCircle(ox + w * 0.24, oy + h * 0.36, 10);
      }
    }

    if (snap.markerSide === 'none') {
      this.markerBadge.setVisible(false);
    } else {
      const mx = snap.markerSide === 'R' ? ox + w * col.left + 12 : ox + w * col.right - 12;
      const my = oy + h * col.top + 14;
      this.markerBadge.setPosition(mx, my).setText(snap.markerSide).setVisible(true);
    }

    if (exposed && evalRes) {
      const colTxt = evalRes.passed ? '#52eb94' : '#ff6b78';
      this.statusTag
        .setText(
          `GRADE ${evalRes.grade} · DI ${evalRes.physics.deviationIndex >= 0 ? '+' : ''}${evalRes.physics.deviationIndex.toFixed(1)}`,
        )
        .setColor(colTxt);
    } else {
      this.statusTag.setText(snap.t7Centered ? 'LIGHT FIELD READY' : 'SCOUT PREVIEW').setColor('#8bd0ff');
    }
  }
}
