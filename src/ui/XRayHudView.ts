import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale, t } from '../core/i18n';
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import {
  computeExposurePhysicsForTarget,
  computeFifteenPercentMas,
  type ChestPAEvaluation,
} from '../systems/ExposureModel';
import { procedureSystem, type XRayStationId } from '../systems/ProcedureSystem';
import { skillTreeSystem } from '../systems/SkillTreeSystem';
import { ChestXrayPreview } from './ChestXrayPreview';
import { createNineSlicePanel } from './Panel9Slice';
import { StationDrawer } from './StationDrawer';

/**
 * Full XRayRoom HUD view matching REF-XRAY coordinates inside UIScene (zoom = 1, 1280x720):
 * - Top-center Mission 5-pip progress pill (435,11 - 851,96)
 * - Upper-left Checklists VERIFY PATIENT / POSITION / COLLIMATE (21,116 - 237,252)
 * - Right Image Preview (ChestXrayPreview) + Tip! panel (1004,132 - 1267,540)
 * - Bottom-left Maya mentor portrait & dynamic speech bubble (8,506 - 384,704)
 * - Bottom-center/right Technique Console (kVp / mAs / SID hold-to-accelerate steppers + golden EXPOSE)
 * - Post-exposure Clinical Review modal + zero-heart retryable ALARA debrief
 */
export class XRayHudView {
  private readonly scene: Phaser.Scene;
  private readonly bag: SceneDisposalBag;
  private readonly preview: ChestXrayPreview;
  private readonly drawer: StationDrawer;

  private readonly pipCircles: Phaser.GameObjects.Arc[] = [];
  private readonly pipLines: Phaser.GameObjects.Rectangle[] = [];
  private readonly checkMarks: Phaser.GameObjects.Text[] = [];
  private readonly checkLabels: Phaser.GameObjects.Text[] = [];

  private readonly kvpValueText: Phaser.GameObjects.Text;
  private readonly masValueText: Phaser.GameObjects.Text;
  private readonly sidValueText: Phaser.GameObjects.Text;
  private readonly skillReadoutText: Phaser.GameObjects.Text;
  private readonly tipBodyText: Phaser.GameObjects.Text;
  private readonly mayaBubbleText: Phaser.GameObjects.Text;
  private readonly mayaPortrait: Phaser.GameObjects.Image;
  private readonly missionTitleText: Phaser.GameObjects.Text;
  private readonly caseSwitchText?: Phaser.GameObjects.Text;
  private readonly exposeSparkle?: Phaser.GameObjects.Sprite;

  private reviewModal?: Phaser.GameObjects.Container;
  private caseModal?: Phaser.GameObjects.Container;
  private repeatTimer?: Phaser.Time.TimerEvent;
  private repeatStartDelay?: Phaser.Time.TimerEvent;

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag) {
    this.scene = scene;
    this.bag = bag;
    this.drawer = new StationDrawer(scene);

    // 1. Top-center Mission 5-pip bar (435,11 - 851,96) matching REF-XRAY
    createNineSlicePanel(scene, 435, 11, 416, 85, 'navy');
    this.missionTitleText = createThaiText(scene, 643, 28, t('xray.mission_title'), {
      preset: 'hud',
      fontSize: '15px',
      color: '#ffdb72',
    }).setOrigin(0.5);

    const pipStartX = 507;
    const pipGap = 68;
    for (let i = 0; i < 4; i++) {
      const line = scene.add.rectangle(pipStartX + i * pipGap + 12, 65, pipGap - 24, 3, 0x3b68ad).setOrigin(0, 0.5);
      this.pipLines.push(line);
    }
    for (let i = 0; i < 5; i++) {
      const pip = scene.add.circle(pipStartX + i * pipGap, 65, 11, 0x10214e).setStrokeStyle(2.5, 0x88c8ff);
      this.pipCircles.push(pip);
    }

    // Back-to-Hospital safe escape pill (top-left next to card / below checklist)
    const backBtn = createNineSlicePanel(scene, 21, 260, 216, 36, {
      variant: 'navy',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        this.closeReviewModal();
        this.drawer.close();
        eventBus.emit('scene:navigate', { target: 'HospitalWorldScene' });
      },
    });
    createThaiText(scene, 129, 278, t('xray.back_hospital'), {
      preset: 'caption',
      fontSize: '12px',
      color: '#d4e8ff',
    }).setOrigin(0.5);
    bag.trackCleanup(() => backBtn.destroy());

    // Quick Station Tabs right above/beside checklist so mouse/keyboard both work smoothly
    const stationTabs: Array<{ id: XRayStationId; label: string }> = [
      { id: 'patient', label: t('xray.tab_patient') },
      { id: 'tube', label: t('xray.tab_tube') },
      { id: 'console', label: t('xray.tab_console') },
    ];
    stationTabs.forEach((st, idx) => {
      const sb = createNineSlicePanel(scene, 21 + idx * 73, 304, 69, 30, {
        variant: 'navy',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          eventBus.emit('xray:station-open', { station: st.id });
        },
      });
      createThaiText(scene, 21 + idx * 73 + 34, 319, st.label, {
        preset: 'caption',
        fontSize: '11px',
        color: '#ffdf78',
      }).setOrigin(0.5);
      bag.trackCleanup(() => sb.destroy());
    });

    const cases = procedureSystem.getAllCases();
    if (cases.length > 1) {
      const caseBtn = createNineSlicePanel(scene, 21, 342, 216, 30, {
        variant: 'gold',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          this.openCasePickerModal();
        },
      });
      this.caseSwitchText = createThaiText(scene, 129, 357, `${t('xray.switch_case')}: Chest PA ▾`, {
        preset: 'caption',
        fontSize: '11px',
        color: '#19223d',
      }).setOrigin(0.5);
      bag.trackCleanup(() => caseBtn.destroy());
    }

    // 2. Upper-left Checklist Box (21,112 - 237,252)
    createNineSlicePanel(scene, 21, 112, 216, 138, 'navy');
    const stepLabels = [t('xray.verify_patient'), t('xray.position'), t('xray.collimate')];
    const stepStations: XRayStationId[] = ['patient', 'patient', 'tube'];
    stepLabels.forEach((lbl, idx) => {
      const ry = 136 + idx * 42;
      const boxBg = scene.add
        .rectangle(41, ry, 22, 22, 0x0f2046)
        .setStrokeStyle(2, 0x8cc8ff)
        .setInteractive({ useHandCursor: true });
      boxBg.on('pointerdown', () => eventBus.emit('xray:station-open', { station: stepStations[idx] }));
      bag.trackCleanup(() => boxBg.removeAllListeners());

      const mark = createThaiText(scene, 41, ry, '✓', {
        preset: 'badge',
        fontSize: '14px',
        color: '#52eb94',
      })
        .setOrigin(0.5)
        .setVisible(false);
      const txt = createThaiText(scene, 62, ry, lbl, {
        preset: 'hud',
        fontSize: '13px',
        color: '#d8e8ff',
      }).setOrigin(0, 0.5);
      this.checkMarks.push(mark);
      this.checkLabels.push(txt);
    });

    // 3. Right Image Preview + Tip! Panel (1004,132 - 1267,540)
    createNineSlicePanel(scene, 1004, 132, 263, 256, 'navy');
    createThaiText(scene, 1135, 148, t('xray.image_preview'), {
      preset: 'hud',
      fontSize: '14px',
      color: '#e5f2ff',
    }).setOrigin(0.5);
    this.preview = new ChestXrayPreview(scene, bag, 1135, 162);

    createNineSlicePanel(scene, 1004, 396, 263, 144, 'navy');
    createThaiText(scene, 1020, 408, `💡 ${t('xray.tip_title')}`, {
      preset: 'hud',
      fontSize: '14px',
      color: '#ffdb72',
    });
    this.tipBodyText = createThaiText(scene, 1020, 434, t('xray.tip_default'), {
      preset: 'body',
      fontSize: '12px',
      color: '#eef6ff',
      wrapWidth: 230,
    });
    this.skillReadoutText = createThaiText(scene, 1020, 514, '', {
      preset: 'caption',
      fontSize: '11px',
      color: '#73ffad',
      wrapWidth: 230,
    });

    // 4. Bottom-left Mentor Maya Portrait + Bright Cream Speech Bubble (matching REF-XRAY!)
    const mayaKey = scene.textures.exists('portraits-cast') ? 'portraits-cast' : 'portrait-student';
    const mayaFrame = scene.textures.exists('portraits-cast') ? 'maya-smile' : undefined;
    scene.add.circle(72, 628, 56, 0x204788, 0.65).setStrokeStyle(3, 0x8cc8ff).setDepth(32);
    this.mayaPortrait = scene.add.image(72, 622, mayaKey, mayaFrame).setDisplaySize(108, 108).setDepth(33);

    const bubbleG = scene.add.graphics().setDepth(34);
    bubbleG.fillStyle(0xfffdf4, 0.98).fillRoundedRect(138, 526, 246, 90, 12);
    bubbleG.lineStyle(3, 0x162447, 1).strokeRoundedRect(138, 526, 246, 90, 12);
    bubbleG.fillStyle(0xfffdf4, 0.98).fillTriangle(140, 588, 124, 606, 154, 600);
    bubbleG.lineStyle(3, 0x162447, 1).lineBetween(140, 588, 124, 606);

    this.mayaBubbleText = createThaiText(scene, 152, 538, t('xray.mentor_prompt'), {
      preset: 'body',
      fontSize: '13px',
      color: '#18223d',
      wrapWidth: 220,
    }).setDepth(35);

    // 5. Bottom Console Bar (396,554 - 1266,698)
    createNineSlicePanel(scene, 396, 554, 870, 144, 'navy');
    this.kvpValueText = this.buildTechniqueStepper(
      422,
      574,
      194,
      t('xray.kvp'),
      () => procedureSystem.stepKvp(-1),
      () => procedureSystem.stepKvp(1),
    );
    this.masValueText = this.buildTechniqueStepper(
      634,
      574,
      194,
      t('xray.mas'),
      () => procedureSystem.stepMas(-1),
      () => procedureSystem.stepMas(1),
    );
    this.sidValueText = this.buildTechniqueStepper(
      846,
      574,
      194,
      t('xray.sid'),
      () => procedureSystem.stepSid(-5),
      () => procedureSystem.stepSid(5),
    );

    // Golden EXPOSE Button (1062,572 - 1248,682) with crisp dark 16-bit radiation trefoil matching REF-XRAY
    const exposeBtn = createNineSlicePanel(scene, 1062, 572, 186, 108, {
      variant: 'gold',
      onClick: () => this.onExposePressed(),
    });
    bag.trackCleanup(() => exposeBtn.destroy());
    const trefoilG = scene.add.graphics().setDepth(35);
    const tx = 1155;
    const ty = 606;
    trefoilG.lineStyle(2, 0x19223d, 1).strokeCircle(tx, ty, 16);
    for (const [a0, a1] of [
      [-115, -65],
      [5, 55],
      [125, 175],
    ]) {
      trefoilG.fillStyle(0x19223d, 1);
      trefoilG.slice(tx, ty, 14, Phaser.Math.DegToRad(a0), Phaser.Math.DegToRad(a1), false);
      trefoilG.fillPath();
    }
    trefoilG.fillStyle(0xffcf56, 1).fillCircle(tx, ty, 4);
    trefoilG.fillStyle(0x19223d, 1).fillCircle(tx, ty, 2);
    createThaiText(scene, 1155, 650, t('xray.expose'), {
      preset: 'heading',
      fontSize: '20px',
      color: '#19223d',
    })
      .setOrigin(0.5)
      .setDepth(35);

    if (scene.textures.exists('fx-gold-sparkle')) {
      if (!scene.anims.exists('gold-sparkle-loop')) {
        const frames = scene.textures
          .get('fx-gold-sparkle')
          .getFrameNames()
          .filter((n) => n !== '__BASE');
        if (frames.length > 0) {
          scene.anims.create({
            key: 'gold-sparkle-loop',
            frames: frames.map((frame) => ({ key: 'fx-gold-sparkle', frame })),
            frameRate: 24,
            repeat: -1,
          });
        }
      }
      if (scene.anims.exists('gold-sparkle-loop')) {
        this.exposeSparkle = scene.add
          .sprite(1155, 626, 'fx-gold-sparkle')
          .setDisplaySize(196, 114)
          .setDepth(36)
          .setVisible(false);
      }
    }

    // Subscribe to XRay room events cleanly
    bag.trackCleanup(
      eventBus.on('xray:step-updated', () => {
        if (this.scene.scene.isActive()) this.syncFromProcedure();
      }),
    );
    bag.trackCleanup(
      eventBus.on('xray:station-open', ({ station }) => {
        if (!this.scene.scene.isActive()) return;
        this.drawer.open(station);
        if (station) procedureSystem.setStation(station);
      }),
    );
    bag.trackCleanup(
      eventBus.on('store:changed', () => {
        if (this.scene.scene.isActive()) this.syncFromProcedure();
      }),
    );
    bag.trackCleanup(
      eventBus.on('locale:changed', () => {
        if (this.scene.scene.isActive()) this.syncFromProcedure();
      }),
    );
    bag.trackCleanup(() => {
      this.stopStepperHold();
      this.drawer.close();
      this.closeCaseModal();
      this.closeReviewModal();
    });

    // Breathing loop updater while drawer stays open
    const tick = scene.time.addEvent({
      delay: 60,
      loop: true,
      callback: () => {
        if (scene.scene.isActive()) this.drawer.updateBreathIndicator();
      },
    });
    bag.trackTimer(tick);

    this.syncFromProcedure();
  }

  hasBlockingReviewModal(): boolean {
    return Boolean(this.reviewModal || this.caseModal);
  }

  closeStationDrawerIfOpen(): boolean {
    if (this.caseModal) {
      this.closeCaseModal();
      return true;
    }
    const st = this.drawer.getOpenStation();
    if (st && st !== 'console') {
      this.drawer.close();
      procedureSystem.setStation('console');
      return true;
    }
    return false;
  }

  private buildTechniqueStepper(
    x: number,
    y: number,
    w: number,
    title: string,
    onDec: () => void,
    onInc: () => void,
  ): Phaser.GameObjects.Text {
    createThaiText(this.scene, x + w / 2, y + 6, title, {
      preset: 'hud',
      fontSize: '14px',
      color: '#ffdb72',
    }).setOrigin(0.5);

    this.scene.add.rectangle(x + w / 2, y + 58, w - 58, 56, 0x0b1634).setStrokeStyle(2, 0x5c94de);
    const valTxt = createThaiText(this.scene, x + w / 2, y + 58, '0', {
      preset: 'heading',
      fontSize: '20px',
      color: '#ffffff',
    }).setOrigin(0.5);

    const bindHoldBtn = (bx: number, by: number, sym: string, stepFn: () => void) => {
      const btn = createNineSlicePanel(this.scene, bx, by, 38, 48, 'navy');
      // 46x52 invisible hit area guarantees comfortable >=44px target on mobile & desktop
      const hit = this.scene.add
        .rectangle(bx + 19, by + 24, 46, 52, 0x000000, 0)
        .setInteractive({ useHandCursor: true });
      createThaiText(this.scene, bx + 19, by + 24, sym, {
        preset: 'hud',
        fontSize: '16px',
        color: '#a8e0ff',
      }).setOrigin(0.5);

      hit.on('pointerdown', () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        stepFn();
        this.stopStepperHold();
        this.repeatStartDelay = this.scene.time.delayedCall(260, () => {
          this.repeatTimer = this.scene.time.addEvent({
            delay: 75,
            loop: true,
            callback: () => {
              if (this.scene.scene.isActive()) stepFn();
            },
          });
        });
      });
      const stop = () => this.stopStepperHold();
      hit.on('pointerup', stop);
      hit.on('pointerout', stop);
      this.bag.trackCleanup(() => {
        hit.removeAllListeners();
        btn.destroy();
      });
    };

    bindHoldBtn(x, y + 34, '▼', onDec);
    bindHoldBtn(x + w - 34, y + 34, '▲', onInc);
    return valTxt;
  }

  private stopStepperHold(): void {
    this.repeatStartDelay?.remove(false);
    this.repeatStartDelay = undefined;
    this.repeatTimer?.remove(false);
    this.repeatTimer = undefined;
  }

  private onExposePressed(): void {
    this.drawer.close();
    const snapBefore = procedureSystem.getSnapshot();
    const mods = skillTreeSystem.getModifiers();
    if (
      mods.markerReminder &&
      snapBefore.markerSide === 'none' &&
      !snapBefore.sessionComplete &&
      !snapBefore.sessionFailedOut
    ) {
      eventBus.emit('toast:show', {
        message: '⚠️ Marker Guard: คุณยังไม่ได้วาง R หรือ L Marker บนภาพ!',
        tone: 'warning',
      });
    }

    const evaluation = procedureSystem.expose();
    const snapAfter = procedureSystem.getSnapshot();
    this.preview.playExposeReveal(snapAfter, evaluation);

    // Wait briefly for the PixelFX scanner sweep, then present full debrief card
    const revealTimer = this.scene.time.delayedCall(720, () => {
      if (this.scene.scene.isActive()) {
        this.openReviewModal(evaluation);
      }
    });
    this.bag.trackTimer(revealTimer);
  }

  private syncFromProcedure(): void {
    const snap = procedureSystem.getSnapshot();
    const mods = skillTreeSystem.getModifiers();

    // Update 5 mission pips & lines
    const flags = [snap.verifyDone, snap.positionDone, snap.collimateDone, snap.techniqueReady, snap.sessionComplete];
    this.pipCircles.forEach((pip, idx) => {
      const done = flags[idx];
      const current = idx === snap.stepIndex && !done;
      pip.setFillStyle(done ? 0x4ce08a : current ? 0xffcf56 : 0x10214e);
      pip.setStrokeStyle(2.5, done ? 0xe5fff0 : 0x88c8ff);
    });
    this.pipLines.forEach((line, idx) => {
      line.setFillStyle(flags[idx] ? 0x4ce08a : 0x3b68ad);
    });

    // Update left 3 checklists
    const chk = [snap.verifyDone, snap.positionDone, snap.collimateDone];
    this.checkMarks.forEach((m, i) => m.setVisible(chk[i]));
    this.checkLabels.forEach((l, i) => l.setColor(chk[i] ? '#7effb5' : '#d8e8ff'));

    // Console readouts
    this.kvpValueText.setText(String(snap.kvp));
    this.masValueText.setText(snap.mas.toFixed(snap.mas >= 10 || Number.isInteger(snap.mas) ? 1 : 2));
    this.sidValueText.setText(`${snap.sid} cm`);

    // Live Physics Skill overlays on Tip panel adapted to active clinical projection
    const activeCase = procedureSystem.getActiveCase();
    const isEn = getLocale() === 'en';
    this.missionTitleText.setText(
      activeCase.id === 'chest-pa'
        ? t('xray.mission_title')
        : isEn
          ? `Mission : ${activeCase.titleEn}`
          : `เคสตรวจ : ${activeCase.short}`,
    );
    this.caseSwitchText?.setText(`${t('xray.switch_case')}: ${activeCase.short} ▾`);

    const phys = computeExposurePhysicsForTarget(
      snap.kvp,
      snap.mas,
      snap.sid,
      activeCase.targetTechnique,
      activeCase.patient.habitusFactor,
      snap.breathQuality,
    );
    const tt = activeCase.targetTechnique;
    const lines: string[] = [];
    if (mods.showTechniqueChart) {
      lines.push(`Chart: ${tt.kvpMin}–${tt.kvpMax} kVp · ~${tt.masIdeal} mAs · ${tt.sidIdeal} cm`);
    }
    if (mods.showDiPreview) {
      const sign = phys.deviationIndex >= 0 ? '+' : '';
      lines.push(`Pre-DI: ${sign}${phys.deviationIndex.toFixed(1)} (${phys.diBand})`);
    }
    if (mods.showDoseProxy) {
      lines.push(`Dose Proxy: ${phys.relativeDoseProxy.toFixed(2)}×`);
    }
    if (mods.show15PctHint && snap.kvp < tt.kvpMin) {
      const nextKvp = Math.min(130, Math.round(snap.kvp * 1.15));
      const nextMas = computeFifteenPercentMas(snap.kvp, snap.mas, nextKvp);
      lines.push(`15% Rule: ${nextKvp} kVp ≈ ${nextMas} mAs`);
    }
    this.skillReadoutText.setText(lines.join('  |  '));

    const showHints = gameStore.getProfile().settings.showHints;
    this.tipBodyText.setText(showHints ? procedureSystem.getActiveCoachingTip() : t('xray.tip_hidden'));
    this.mayaBubbleText.setText(
      snap.lastEvaluation
        ? snap.lastEvaluation.passed
          ? isEn
            ? `Great work! Grade ${snap.lastEvaluation.grade} (${snap.lastEvaluation.totalScore}/100) ♥`
            : `เยี่ยมมาก! ได้เกรด ${snap.lastEvaluation.grade} (${snap.lastEvaluation.totalScore}/100) ♥`
          : isEn
            ? `Almost there — ${snap.heartsRemaining} ALARA hearts left. Adjust and retry!`
            : `ยังต้องปรับอีกนิด เหลือหัวใจอีก ${snap.heartsRemaining} ดวง ลองแก้ไขดูนะคะ!`
        : snap.verifyDone && snap.positionDone && snap.collimateDone
          ? t('xray.mentor_prompt')
          : showHints
            ? procedureSystem.getActiveCoachingTip()
            : t('xray.mentor_prompt'),
    );

    if (this.scene.textures.exists('portraits-cast')) {
      const expr = snap.lastEvaluation && !snap.lastEvaluation.passed ? 'maya-concern' : 'maya-smile';
      if (this.scene.textures.get('portraits-cast').has(expr)) {
        this.mayaPortrait.setTexture('portraits-cast', expr);
      }
    }

    const readyToExpose =
      snap.verifyDone && snap.positionDone && snap.collimateDone && !snap.sessionComplete && !snap.sessionFailedOut;
    if (this.exposeSparkle && this.scene.anims.exists('gold-sparkle-loop')) {
      this.exposeSparkle.setVisible(readyToExpose);
      if (readyToExpose && !this.exposeSparkle.anims.isPlaying) {
        this.exposeSparkle.play('gold-sparkle-loop');
      }
    }

    this.preview.updateLiveScout(snap);
    this.drawer.refreshIfOpen();
  }

  private openReviewModal(evaluation: ChestPAEvaluation): void {
    this.closeReviewModal();
    inputManager.setLocked(true);
    const snap = procedureSystem.getSnapshot();
    const isEn = getLocale() === 'en';
    const items: Phaser.GameObjects.GameObject[] = [];

    const shade = this.scene.add.rectangle(640, 360, 1280, 720, 0x050a18, 0.72).setInteractive();
    const frame = createNineSlicePanel(this.scene, 240, 108, 740, 444, 'navy');
    items.push(shade, frame);

    const headerColor = evaluation.passed ? '#52eb94' : '#ff7b89';
    const headerTitle = snap.sessionFailedOut
      ? isEn
        ? '0 ALARA Hearts Remaining — Review & Retry Case'
        : 'หัวใจ ALARA หมด (3/3) — ทบทวนข้อผิดพลาดและเริ่มฝึกใหม่'
      : evaluation.passed
        ? isEn
          ? `GRADE ${evaluation.grade} · Score ${evaluation.totalScore}/100 (PASSED)`
          : `สรุปผลการถ่ายภาพ: เกรด ${evaluation.grade} · ${evaluation.totalScore}/100 คะแนน (ผ่าน)`
        : isEn
          ? `RETAKE REQUIRED · GRADE ${evaluation.grade} (${evaluation.totalScore}/100)`
          : `ต้องถ่ายซ้ำ (Retake) · เกรด ${evaluation.grade} (${evaluation.totalScore}/100 คะแนน)`;

    items.push(
      createThaiText(this.scene, 610, 134, headerTitle, {
        preset: 'heading',
        fontSize: '18px',
        color: headerColor,
      }).setOrigin(0.5),
    );

    const b = evaluation.breakdown;
    const p = evaluation.physics;
    items.push(
      createThaiText(
        this.scene,
        268,
        166,
        isEn
          ? `Sub-scores: Verify ${b.verify}/20 · Position ${b.position}/25 · Collimate ${b.collimate}/15 · Exposure ${b.exposure}/25 · ALARA ${b.doseAlara}/10 · Marker ${b.marker}/5\n` +
              `Physics (SIM): DI = ${p.deviationIndex >= 0 ? '+' : ''}${p.deviationIndex.toFixed(1)} (${p.diBand}) · E = ${p.relativeExposure.toFixed(2)} · Dose Proxy = ${p.relativeDoseProxy.toFixed(2)}× · Ribs = ${p.posteriorRibsShown}`
          : `คะแนนย่อย: Verify ${b.verify}/20 · Position ${b.position}/25 · Collimate ${b.collimate}/15 · Exposure ${b.exposure}/25 · ALARA ${b.doseAlara}/10 · Marker ${b.marker}/5\n` +
              `ค่าฟิสิกส์ (SIM): DI = ${p.deviationIndex >= 0 ? '+' : ''}${p.deviationIndex.toFixed(1)} (${p.diBand}) · E = ${p.relativeExposure.toFixed(2)} · Dose Proxy = ${p.relativeDoseProxy.toFixed(2)}× · Ribs = ${p.posteriorRibsShown}`,
        { preset: 'body', fontSize: '12px', color: '#cfe7ff', wrapWidth: 684, lineSpacing: 5 },
      ),
    );

    const bullets = [
      ...(isEn ? evaluation.retakeReasonsEn : evaluation.retakeReasonsTh).map((r) => `⛔ ${r}`),
      ...(isEn ? evaluation.improvementsEn : evaluation.improvementsTh).map((i) => `⚠️ ${i}`),
      ...(isEn ? evaluation.strengthsEn : evaluation.strengthsTh).map((s) => `✅ ${s}`),
    ];
    items.push(
      createThaiText(this.scene, 268, 224, bullets.slice(0, 8).join('\n'), {
        preset: 'body',
        fontSize: '13px',
        color: '#f3f8ff',
        wrapWidth: 684,
        lineSpacing: 6,
      }),
    );

    if (snap.sessionComplete) {
      const lv = gameStore.getLevelInfo();
      items.push(
        createThaiText(
          this.scene,
          268,
          444,
          isEn
            ? `Rewards: +XP (Current Lv.${lv.level}, Skill Points = ${gameStore.getProfile().skillPoints}) · +Coins`
            : `รางวัล: +XP (เลเวลปัจจุบัน Lv.${lv.level}, Skill Points = ${gameStore.getProfile().skillPoints}) · +Coins`,
          { preset: 'hud', fontSize: '13px', color: '#ffdf78' },
        ),
      );
      const doneBtn = createNineSlicePanel(this.scene, 470, 488, 280, 44, {
        variant: 'gold',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          this.closeReviewModal();
          eventBus.emit('scene:navigate', { target: 'HospitalWorldScene' });
        },
      });
      const doneLbl = createThaiText(
        this.scene,
        610,
        510,
        isEn ? 'Return to Radiology (Report to Maya)' : 'กลับแผนกรังสีวิทยา (ส่งผลอาจารย์มายา)',
        {
          preset: 'hud',
          fontSize: '14px',
          color: '#19223d',
        },
      ).setOrigin(0.5);
      items.push(doneBtn, doneLbl);
    } else if (snap.sessionFailedOut) {
      const restartBtn = createNineSlicePanel(this.scene, 470, 488, 280, 44, {
        variant: 'gold',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          this.closeReviewModal();
          const fresh = procedureSystem.resetCase();
          this.preview.resetToScout(fresh);
          this.syncFromProcedure();
        },
      });
      const restartLbl = createThaiText(
        this.scene,
        610,
        510,
        isEn ? 'Restart Chest PA Practice (Reset 3 ❤)' : 'เริ่มฝึกเคส Chest PA ใหม่ (Reset 3 ❤)',
        {
          preset: 'hud',
          fontSize: '14px',
          color: '#19223d',
        },
      ).setOrigin(0.5);
      items.push(restartBtn, restartLbl);
    } else {
      const retryBtn = createNineSlicePanel(this.scene, 470, 488, 280, 44, {
        variant: 'gold',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          this.closeReviewModal();
          this.preview.resetToScout(procedureSystem.getSnapshot());
        },
      });
      const retryLbl = createThaiText(
        this.scene,
        610,
        510,
        isEn
          ? `Adjust & Retry Exposure (${snap.heartsRemaining} ❤ left)`
          : `แก้ไขแล้วถ่ายซ้ำ (เหลือ ${snap.heartsRemaining} ❤)`,
        { preset: 'hud', fontSize: '14px', color: '#19223d' },
      ).setOrigin(0.5);
      items.push(retryBtn, retryLbl);
    }

    this.reviewModal = this.scene.add.container(0, 0, items).setDepth(85);
  }

  private openCasePickerModal(page = 0): void {
    this.drawer.close();
    this.closeCaseModal();
    inputManager.setLocked(true);
    const isEn = getLocale() === 'en';
    const cases = procedureSystem.getAllCases();
    const PAGE_SIZE = 6;
    const totalPages = Math.max(1, Math.ceil(cases.length / PAGE_SIZE));
    const curPage = Math.max(0, Math.min(totalPages - 1, page));
    const pageCases = cases.slice(curPage * PAGE_SIZE, curPage * PAGE_SIZE + PAGE_SIZE);
    const profile = gameStore.getProfile();
    const activeId = procedureSystem.getActiveCase().id;
    const items: Phaser.GameObjects.GameObject[] = [];

    const shade = this.scene.add.rectangle(640, 360, 1280, 720, 0x050a18, 0.72).setInteractive();
    shade.on('pointerdown', () => this.closeCaseModal());
    const px = 220;
    const py = 112;
    const pw = 840;
    const ph = 468;
    const shield = this.scene.add.rectangle(px, py, pw, ph, 0x000000, 0).setOrigin(0).setInteractive();
    items.push(shade, shield, createNineSlicePanel(this.scene, px, py, pw, ph, 'navy'));

    items.push(
      createThaiText(
        this.scene,
        px + 28,
        py + 18,
        isEn ? `Select Projection (${cases.length} Clinical Cases)` : `เลือกเคสถ่ายภาพรังสีวินิจฉัย (${cases.length} ท่าคลินิก)`,
        { preset: 'heading', fontSize: '17px', color: '#ffdb72' },
      ),
    );

    if (totalPages > 1) {
      for (let p = 0; p < totalPages; p++) {
        const bx = px + 462 + p * 136;
        const pBtn = createNineSlicePanel(this.scene, bx, py + 14, 128, 32, {
          variant: p === curPage ? 'gold' : 'navy',
          onClick: () => {
            eventBus.emit('audio:play', { cue: 'ui_click' });
            this.openCasePickerModal(p);
          },
        });
        const pLbl = createThaiText(
          this.scene,
          bx + 64,
          py + 30,
          p === 0 ? (isEn ? 'Core 1–6' : 'หลัก 1–6') : isEn ? 'Endgame 7–8' : 'ขั้นสูง 7–8',
          { preset: 'caption', fontSize: '11px', color: p === curPage ? '#19223d' : '#cfe3ff' },
        ).setOrigin(0.5);
        items.push(pBtn, pLbl);
      }
    }

    const closeBtn = createNineSlicePanel(this.scene, px + pw - 96, py + 14, 76, 32, {
      variant: 'gold',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        this.closeCaseModal();
      },
    });
    const closeLbl = createThaiText(this.scene, px + pw - 58, py + 30, t('common.close'), {
      preset: 'caption',
      fontSize: '12px',
      color: '#19223d',
    }).setOrigin(0.5);
    items.push(closeBtn, closeLbl);

    pageCases.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = px + 26 + col * 400;
      const cy = py + 74 + row * 122;
      const best = profile.bestScores[c.id];
      const passed = profile.completedCases.includes(c.id);
      const selected = c.id === activeId;

      const card = createNineSlicePanel(this.scene, cx, cy, 386, 108, {
        variant: selected ? 'gold' : 'navy',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          this.closeCaseModal();
          const fresh = procedureSystem.selectCase(c.id);
          this.preview.resetToScout(fresh);
          this.syncFromProcedure();
        },
      });
      items.push(card);

      const globalIdx = curPage * PAGE_SIZE + idx + 1;
      items.push(
        createThaiText(this.scene, cx + 16, cy + 12, `${globalIdx}. ${isEn ? c.titleEn : c.titleTh}`, {
          preset: 'hud',
          fontSize: '13px',
          color: selected ? '#19223d' : '#ffdb72',
          wrapWidth: 354,
        }),
      );
      const statusTxt = passed
        ? isEn
          ? `✔ Passed · Best: ${best ?? 0}/100`
          : `✔ ผ่านแล้ว · สูงสุด: ${best ?? 0}/100`
        : isEn
          ? 'Ready to practice'
          : 'พร้อมฝึกจัดท่า & ตั้งค่าเทคนิค';
      items.push(
        createThaiText(
          this.scene,
          cx + 16,
          cy + 56,
          `${c.targetTechnique.kvpIdeal} kVp · ${c.targetTechnique.masIdeal} mAs · ${c.targetTechnique.sidIdeal} cm (CR ${c.pose.crAngleTargetDeg >= 0 ? '+' : ''}${c.pose.crAngleTargetDeg}°)\n${statusTxt}`,
          { preset: 'body', fontSize: '11px', color: selected ? '#243056' : '#d6e9ff', wrapWidth: 354, lineSpacing: 4 },
        ),
      );
    });

    this.caseModal = this.scene.add.container(0, 0, items).setDepth(86);
  }

  private closeCaseModal(): void {
    if (this.caseModal) {
      for (const ch of this.caseModal.list) ch.removeAllListeners();
      this.caseModal.destroy(true);
      this.caseModal = undefined;
    }
    inputManager.setLocked(Boolean(this.reviewModal));
  }

  private closeReviewModal(): void {
    if (this.reviewModal) {
      for (const ch of this.reviewModal.list) ch.removeAllListeners();
      this.reviewModal.destroy(true);
      this.reviewModal = undefined;
    }
    inputManager.setLocked(false);
  }
}
