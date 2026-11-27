import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { getLocale } from '../core/i18n';
import { createThaiText } from '../core/ThaiText';
import { procedureSystem, type XRayStationId } from '../systems/ProcedureSystem';
import { skillTreeSystem } from '../systems/SkillTreeSystem';
import { createNineSlicePanel } from './Panel9Slice';

/**
 * Floating workstation drawer centered in upper-mid X-Ray clear space (256..988, 108..490).
 * Keeps Chest PA button geometry pixel-identical while adapting dynamically across all 6 Core Projections
 * (Chest PA, Chest Lateral, Hand PA, Wrist PA, Knee AP, C-Spine Lateral) with Mouse & Touch controls.
 */
export class StationDrawer {
  private readonly scene: Phaser.Scene;
  private root?: Phaser.GameObjects.Container;
  private activeStation: XRayStationId | null = null;
  private breathBarFill?: Phaser.GameObjects.Rectangle;
  private breathStateText?: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  getOpenStation(): XRayStationId | null {
    return this.activeStation;
  }

  open(station: XRayStationId | null): void {
    this.close();
    if (!station || station === 'console') {
      this.activeStation = null;
      return;
    }
    this.activeStation = station;
    this.render(station);
  }

  refreshIfOpen(): void {
    if (this.activeStation) {
      this.render(this.activeStation);
    }
  }

  /** Lightweight per-frame updater for respiratory / immobilization status bar. */
  updateBreathIndicator(): void {
    if (this.activeStation !== 'patient' || !this.breathBarFill || !this.breathStateText) return;
    const snap = procedureSystem.getSnapshot();
    const activeCase = procedureSystem.getActiveCase();
    if (!activeCase.pose.requiresBreathHold) {
      this.breathBarFill.width = snap.breathHeld ? 236 : 110;
      this.breathBarFill.setFillStyle(snap.breathHeld ? 0x4ce08a : 0xffb347);
      this.breathStateText.setText(
        snap.breathHeld ? 'ตรึงอวัยวะนิ่งสนิทแล้ว (Ready)' : 'กด [ตรึงนิ่ง!] ก่อนกด EXPOSE เพื่อกัน Motion Blur',
      );
      this.breathStateText.setColor(snap.breathHeld ? '#73ffad' : '#cfe3ff');
      return;
    }

    const ratio = snap.breathHeld ? snap.breathQuality : snap.breathPhase;
    this.breathBarFill.width = Math.round(236 * Math.max(0.05, Math.min(1, ratio)));
    const mods = skillTreeSystem.getModifiers();
    const threshold = Math.max(0.4, 0.65 - mods.breathWindowBonus);
    const inGreen = ratio >= threshold;
    this.breathBarFill.setFillStyle(inGreen ? 0x4ce08a : 0xffb347);
    if (snap.breathHeld) {
      this.breathStateText.setText(
        snap.breathQuality >= 0.72
          ? activeCase.id === 'c-spine-lat'
            ? 'กลั้นหายใจออกสุดแล้ว — ไหล่ลดต่ำลง'
            : 'กลั้นหายใจเต็มปอดแล้ว (10+ ribs)'
          : 'หายใจเข้ายังไม่ลึกพอ (ลองกดปล่อยแล้วจับใหม่)',
      );
      this.breathStateText.setColor(snap.breathQuality >= 0.72 ? '#73ffad' : '#ffb86c');
    } else {
      this.breathStateText.setText(inGreen ? 'กำลังถึงจังหวะเหมาะสม — กด [กลั้น!]' : 'กำลังหายใจเข้า-ออก... รอแถบเขียว');
      this.breathStateText.setColor(inGreen ? '#73ffad' : '#cfe3ff');
    }
  }

  close(): void {
    if (this.root) {
      for (const ch of this.root.list) {
        ch.removeAllListeners();
      }
      this.root.destroy(true);
      this.root = undefined;
    }
    this.breathBarFill = undefined;
    this.breathStateText = undefined;
    this.activeStation = null;
  }

  private render(station: XRayStationId): void {
    if (this.root) {
      for (const ch of this.root.list) ch.removeAllListeners();
      this.root.destroy(true);
    }
    const items: Phaser.GameObjects.GameObject[] = [];
    const snap = procedureSystem.getSnapshot();
    const activeCase = procedureSystem.getActiveCase();
    const mods = skillTreeSystem.getModifiers();
    const isEn = getLocale() === 'en';
    const isChestPa = activeCase.id === 'chest-pa';

    const px = 256;
    const py = 108;
    const pw = 720;
    const ph = 376;

    // Absorb drawer clicks so XRayRoom floor click-to-walk never fires behind drawer
    items.push(this.scene.add.rectangle(px, py, pw, ph, 0x000000, 0).setOrigin(0).setInteractive());
    items.push(createNineSlicePanel(this.scene, px, py, pw, ph, 'navy'));

    const headerTitle =
      station === 'patient'
        ? isEn
          ? `STATION 1 · VERIFY & POSE (${activeCase.short})`
          : `สถานี 1 · ตรวจผู้ป่วยและจัดท่า ${isChestPa ? 'Chest PA Erect' : activeCase.short}`
        : isEn
          ? `STATION 2 · ${activeCase.pose.landmarkName} CENTERING, COLLIMATION & MARKER`
          : `สถานี 2 · เล็ง ${activeCase.pose.landmarkName}, บีบ Collimation และวาง Marker`;

    items.push(
      createThaiText(this.scene, px + 22, py + 14, headerTitle, {
        preset: 'hud',
        fontSize: '15px',
        color: '#ffdb72',
      }),
    );

    const closeBtn = createNineSlicePanel(this.scene, px + pw - 86, py + 10, 72, 28, {
      variant: 'gold',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('xray:station-open', { station: 'console' });
      },
    });
    const closeLbl = createThaiText(this.scene, px + pw - 50, py + 24, isEn ? 'Hide' : 'ซ่อน', {
      preset: 'caption',
      fontSize: '12px',
      color: '#19223f',
    }).setOrigin(0.5);
    items.push(closeBtn, closeLbl);

    const makeToggleBtn = (
      bx: number,
      by: number,
      bw: number,
      bh: number,
      label: string,
      active: boolean,
      onPress: () => void,
      highlight = false,
    ) => {
      const btn = createNineSlicePanel(sceneOrThis(this.scene), bx, by, bw, bh, {
        variant: active ? 'gold' : 'navy',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          const beforeStation = this.activeStation;
          onPress();
          if (this.activeStation === beforeStation && this.activeStation === station) {
            this.render(station);
          }
        },
      });
      const txt = createThaiText(this.scene, bx + 12, by + bh / 2, label, {
        preset: 'body',
        fontSize: '12px',
        color: active ? '#18223d' : highlight ? '#ffd86b' : '#eaf2ff',
        wrapWidth: bw - 22,
      }).setOrigin(0, 0.5);
      items.push(btn, txt);
    };

    if (station === 'patient') {
      // Left Column: Patient Identification & Metal Removal (exact Chest PA coordinates preserved!)
      items.push(
        createThaiText(this.scene, px + 22, py + 48, `ใบส่งตรวจ vs ป้ายข้อมือ (${activeCase.patient.hn})`, {
          preset: 'hud',
          fontSize: '13px',
          color: '#7cd8ff',
        }),
      );
      items.push(
        createThaiText(
          this.scene,
          px + 22,
          py + 70,
          `${activeCase.patient.nameTh}\nวันเกิด: ${activeCase.patient.dob} · คำสั่ง: ${activeCase.patient.orderName}`,
          {
            preset: 'body',
            fontSize: '12px',
            color: mods.highlightMismatch ? '#9effbc' : '#d8e9ff',
            wrapWidth: 324,
          },
        ),
      );

      makeToggleBtn(
        px + 22,
        py + 118,
        326,
        34,
        `${snap.idMatched ? '[✔]' : '[  ]'} ตรวจชื่อ + HN ตรงกัน (${activeCase.patient.hn})`,
        snap.idMatched,
        () => procedureSystem.toggleIdMatched(!snap.idMatched),
        mods.highlightMismatch,
      );
      makeToggleBtn(
        px + 22,
        py + 158,
        326,
        34,
        `${snap.dobMatched ? '[✔]' : '[  ]'} ตรวจวันเกิดตรงกัน (${activeCase.patient.dob})`,
        snap.dobMatched,
        () => procedureSystem.toggleDobMatched(!snap.dobMatched),
        mods.highlightMismatch,
      );

      items.push(
        createThaiText(this.scene, px + 22, py + 200, 'เลือกคำสั่งตรวจที่ถูกต้อง (Order Verification):', {
          preset: 'hud',
          fontSize: '12px',
          color: '#ffdb72',
        }),
      );
      makeToggleBtn(
        px + 22,
        py + 222,
        158,
        36,
        activeCase.patient.orderName,
        snap.orderChoice === 'chest-pa-erect',
        () => procedureSystem.setOrderChoice('chest-pa-erect'),
        mods.highlightMismatch,
      );
      makeToggleBtn(
        px + 190,
        py + 222,
        158,
        36,
        activeCase.patient.distractorOrderName,
        snap.orderChoice === 'chest-ap-supine',
        () => procedureSystem.setOrderChoice('chest-ap-supine'),
      );
      if (snap.orderChoice === 'chest-ap-supine') {
        items.push(
          createThaiText(this.scene, px + 22, py + 259, `⚠️ ไม่ตรงกับใบส่งตรวจ ${activeCase.patient.orderName}!`, {
            preset: 'caption',
            fontSize: '11px',
            color: '#ff8a96',
          }),
        );
      }

      makeToggleBtn(
        px + 22,
        py + 272,
        326,
        38,
        snap.metalRemoved
          ? `[✔] ถอด ${activeCase.patient.metalArtifact} แล้ว`
          : `ถอดสิ่งแปลกปลอม (${activeCase.patient.metalArtifact})`,
        snap.metalRemoved,
        () => procedureSystem.removeMetalArtifact(),
        mods.highlightMetal && !snap.metalRemoved,
      );

      // Right Column: Posture, Rotation (or 2° Fine Snap), and Respiration / Immobilization
      const rx = px + 368;
      items.push(
        createThaiText(this.scene, rx, py + 48, `จัดท่า ${activeCase.short} & ควบคุมการเคลื่อนไหว`, {
          preset: 'hud',
          fontSize: '13px',
          color: '#7cd8ff',
        }),
      );

      makeToggleBtn(
        rx,
        py + 74,
        326,
        36,
        `${snap.erectPaSelected ? '[✔]' : '[  ]'} ${isEn ? activeCase.pose.postureLabelEn : activeCase.pose.postureLabelTh}`,
        snap.erectPaSelected,
        () => procedureSystem.setErectPa(!snap.erectPaSelected),
      );
      makeToggleBtn(
        rx,
        py + 116,
        326,
        36,
        `${snap.shouldersForward ? '[✔]' : '[  ]'} ${isEn ? activeCase.pose.aidLabelEn : activeCase.pose.aidLabelTh}`,
        snap.shouldersForward,
        () => procedureSystem.setShouldersForward(!snap.shouldersForward),
        mods.showScapulaCue && !snap.shouldersForward,
      );

      const targetRot = activeCase.pose.targetRotationDeg;
      const rotErr = Math.abs(snap.rotationDeg - targetRot);
      const rotColor = rotErr <= activeCase.pose.rotationToleranceDeg ? '#73ffad' : '#ffb86c';
      const stepDeg = isChestPa ? 2.5 : mods.showRotationGauge ? 2 : 5;

      items.push(
        createThaiText(
          this.scene,
          rx,
          py + 162,
          `มุมหมุน/แกนตัว: ${snap.rotationDeg >= 0 ? '+' : ''}${snap.rotationDeg}°${mods.showRotationGauge ? ` · เป้า ${targetRot}°` : ''}`,
          { preset: 'body', fontSize: '12px', color: rotColor },
        ),
      );
      makeToggleBtn(rx, py + 186, 98, 32, `หมุนซ้าย -${stepDeg}°`, false, () =>
        procedureSystem.adjustRotationDeg(-stepDeg),
      );
      makeToggleBtn(
        rx + 106,
        py + 186,
        114,
        32,
        targetRot === 0 ? 'จัดตรง 0°' : `จัดเป้า ${targetRot}°`,
        rotErr <= 1,
        () => procedureSystem.setRotationDeg(targetRot),
      );
      makeToggleBtn(rx + 228, py + 186, 98, 32, `หมุนขวา +${stepDeg}°`, false, () =>
        procedureSystem.adjustRotationDeg(stepDeg),
      );

      items.push(
        createThaiText(this.scene, rx, py + 230, isEn ? activeCase.pose.breathLabelEn : activeCase.pose.breathLabelTh, {
          preset: 'hud',
          fontSize: '12px',
          color: '#ffdb72',
          wrapWidth: 326,
        }),
      );
      const trackBg = this.scene.add
        .rectangle(rx, py + 260, 236, 16, 0x0b1736)
        .setOrigin(0, 0.5)
        .setStrokeStyle(1, 0x6ba7e6);
      this.breathBarFill = this.scene.add.rectangle(rx, py + 260, 80, 12, 0x4ce08a).setOrigin(0, 0.5);
      items.push(trackBg, this.breathBarFill);

      const holdTxt = activeCase.pose.requiresBreathHold
        ? snap.breathHeld
          ? 'ปล่อย'
          : 'กลั้น!'
        : snap.breathHeld
          ? 'ตรึงแล้ว'
          : 'ตรึงนิ่ง!';
      makeToggleBtn(rx + 244, py + 244, 82, 34, holdTxt, snap.breathHeld, () => {
        if (snap.breathHeld) procedureSystem.releaseBreath();
        else procedureSystem.holdBreathAtCurrentOrFull(false);
      });

      this.breathStateText = createThaiText(this.scene, rx, py + 278, '', {
        preset: 'caption',
        fontSize: '11px',
        color: '#cfe3ff',
      });
      items.push(this.breathStateText);

      makeToggleBtn(
        px + pw - 214,
        py + 324,
        192,
        36,
        'ถัดไป: สถานีหลอดเอกซเรย์ →',
        snap.verifyDone && snap.positionDone,
        () => eventBus.emit('xray:station-open', { station: 'tube' }),
      );
    } else {
      // Station 2: Landmark Centering, CR Tube Angle (NEW!), Collimation & Marker
      items.push(
        createThaiText(this.scene, px + 22, py + 48, `1) จุดศูนย์กลาง (${activeCase.pose.landmarkName}) & Collimation`, {
          preset: 'hud',
          fontSize: '13px',
          color: '#7cd8ff',
        }),
      );
      makeToggleBtn(
        px + 22,
        py + 76,
        326,
        38,
        `${snap.t7Centered ? '[✔]' : '[  ]'} เล็ง Central Ray ที่ระดับ ${activeCase.pose.landmarkName}`,
        snap.t7Centered,
        () => procedureSystem.setT7Centered(!snap.t7Centered),
        mods.showT7Guide && !snap.t7Centered,
      );

      const col = snap.collimation;
      items.push(
        createThaiText(
          this.scene,
          px + 22,
          py + 126,
          `ขนาดไฟ Collimation: กว้าง ${Math.round((col.right - col.left) * 100)}% × สูง ${Math.round((col.bottom - col.top) * 100)}%`,
          { preset: 'body', fontSize: '12px', color: '#e6f0ff' },
        ),
      );
      makeToggleBtn(
        px + 22,
        py + 154,
        326,
        38,
        `ตั้งค่า Collimation พอดี (${activeCase.short})`,
        snap.collimateDone,
        () => procedureSystem.applyPresetTightCollimation(),
        mods.collimationSnap,
      );
      makeToggleBtn(px + 22, py + 200, 158, 34, 'บีบขอบเขตแคบลง (-4%)', false, () =>
        procedureSystem.setCollimation({
          left: col.left + 0.03,
          right: col.right - 0.03,
          top: col.top + 0.02,
          bottom: col.bottom - 0.02,
        }),
      );
      makeToggleBtn(px + 190, py + 200, 158, 34, 'เปิดกว้างขึ้น (+4%)', false, () =>
        procedureSystem.setCollimation({
          left: col.left - 0.03,
          right: col.right + 0.03,
          top: col.top - 0.02,
          bottom: col.bottom + 0.02,
        }),
      );

      // Interactive CR Tube Angle Stepper (key clinical mechanic on Knee AP +5° & Skull/C-Spine!)
      const crTarget = activeCase.pose.crAngleTargetDeg;
      const crOk = Math.abs(snap.crAngleDeg - crTarget) <= activeCase.pose.crAngleToleranceDeg;
      items.push(
        createThaiText(
          this.scene,
          px + 22,
          py + 246,
          `มุมหลอด CR Tube Angle: ${snap.crAngleDeg >= 0 ? '+' : ''}${snap.crAngleDeg}° (เป้า ${crTarget >= 0 ? '+' : ''}${crTarget}°)`,
          { preset: 'body', fontSize: '12px', color: crOk ? '#73ffad' : '#ffb86c' },
        ),
      );
      makeToggleBtn(px + 22, py + 270, 96, 34, 'Caudad -5°', false, () => procedureSystem.adjustCrAngleDeg(-5));
      makeToggleBtn(px + 126, py + 270, 114, 34, `ตั้งตรง ${crTarget >= 0 ? '+' : ''}${crTarget}°`, crOk, () =>
        procedureSystem.setCrAngleDeg(crTarget),
      );
      makeToggleBtn(px + 248, py + 270, 100, 34, 'Cephalad +5°', false, () => procedureSystem.adjustCrAngleDeg(5));

      // Right Column: R/L Lead Marker (exact positions preserved at rx + 0/168, py + 80!)
      const rx = px + 368;
      items.push(
        createThaiText(this.scene, rx, py + 48, `2) วาง Lead Marker (${activeCase.pose.requiredMarker}) พ้นโครงสร้าง`, {
          preset: 'hud',
          fontSize: '13px',
          color: '#7cd8ff',
        }),
      );
      makeToggleBtn(rx, py + 80, 156, 40, 'วาง R (ขอบซ้ายจอ)', snap.markerSide === 'R', () =>
        procedureSystem.setMarkerSide('R'),
      );
      makeToggleBtn(rx + 168, py + 80, 156, 40, 'วาง L (ขอบขวาจอ)', snap.markerSide === 'L', () =>
        procedureSystem.setMarkerSide('L'),
      );
      makeToggleBtn(rx, py + 130, 156, 34, 'นำออก (None)', snap.markerSide === 'none', () =>
        procedureSystem.setMarkerSide('none'),
      );

      items.push(
        createThaiText(
          this.scene,
          rx,
          py + 184,
          `หมายเหตุ (${activeCase.short}): วาง Marker ฝั่ง ${activeCase.pose.requiredMarker} ให้ชัดนอกส่วนสำคัญของอวัยวะ (SIM)`,
          { preset: 'body', fontSize: '12px', color: '#cfe3ff', wrapWidth: 320 },
        ),
      );

      makeToggleBtn(px + pw - 246, py + 324, 224, 36, 'ถัดไป: เดินไปคอนโซลตั้งค่า kVp/mAs →', snap.collimateDone, () =>
        eventBus.emit('xray:station-open', { station: 'console' }),
      );
    }

    this.root = this.scene.add.container(0, 0, items).setDepth(70);
    this.updateBreathIndicator();
  }
}

function sceneOrThis(s: Phaser.Scene): Phaser.Scene {
  return s;
}
