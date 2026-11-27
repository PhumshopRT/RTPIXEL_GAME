import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { getLocale } from '../core/i18n';
import { createThaiText } from '../core/ThaiText';
import chestPaCase from '../data/cases/chest-pa.json';
import { procedureSystem, type XRayStationId } from '../systems/ProcedureSystem';
import { skillTreeSystem } from '../systems/SkillTreeSystem';
import { createNineSlicePanel } from './Panel9Slice';

/**
 * Clean floating workstation popover centered in the upper-mid X-Ray room clear space (256..988, 108..490).
 * Keeps HUD headers, checklist, Image Preview, Maya dialogue, and Console 100% unobstructed.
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

  /** Lightweight per-frame updater for animated 2nd-inspiration breath bar without rebuilding container. */
  updateBreathIndicator(): void {
    if (this.activeStation !== 'patient' || !this.breathBarFill || !this.breathStateText) return;
    const snap = procedureSystem.getSnapshot();
    const ratio = snap.breathHeld ? snap.breathQuality : snap.breathPhase;
    this.breathBarFill.width = Math.round(236 * Math.max(0.05, Math.min(1, ratio)));
    const mods = skillTreeSystem.getModifiers();
    const threshold = Math.max(0.4, 0.65 - mods.breathWindowBonus);
    const inGreen = ratio >= threshold;
    this.breathBarFill.setFillStyle(inGreen ? 0x4ce08a : 0xffb347);
    if (snap.breathHeld) {
      this.breathStateText.setText(
        snap.breathQuality >= 0.72 ? 'กลั้นหายใจเต็มปอดแล้ว (10+ ribs)' : 'หายใจเข้ายังไม่ลึกพอ (ลองกดปล่อยแล้วจับใหม่)',
      );
      this.breathStateText.setColor(snap.breathQuality >= 0.72 ? '#73ffad' : '#ffb86c');
    } else {
      this.breathStateText.setText(inGreen ? 'กำลังเข้าลึกเต็มที่ — กด [กลั้นหายใจ]!' : 'กำลังหายใจเข้า-ออก... รอแถบเขียว');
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
    const mods = skillTreeSystem.getModifiers();
    const isEn = getLocale() === 'en';

    const px = 256;
    const py = 108;
    const pw = 720;
    const ph = 376;

    // Absorb drawer clicks so XRayRoom floor click-to-walk never fires behind the drawer
    items.push(this.scene.add.rectangle(px, py, pw, ph, 0x000000, 0).setOrigin(0).setInteractive());
    const frame = createNineSlicePanel(this.scene, px, py, pw, ph, 'navy');
    items.push(frame);

    const headerTitle =
      station === 'patient'
        ? isEn
          ? 'STATION 1 · VERIFY PATIENT & POSITIONING'
          : 'สถานี 1 · ตรวจผู้ป่วยและจัดท่า Chest PA Erect'
        : isEn
          ? 'STATION 2 · TUBE CENTERING, COLLIMATION & MARKER'
          : 'สถานี 2 · เล็ง T7, บีบ Collimation และวาง Marker';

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
      const btn = createNineSlicePanel(this.scene, bx, by, bw, bh, {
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
      // Left Column: Patient Identification & Metal Removal
      items.push(
        createThaiText(this.scene, px + 22, py + 48, `ใบส่งตรวจ vs ป้ายข้อมือ (${chestPaCase.patient.hn})`, {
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
          `${chestPaCase.patient.nameTh}\nวันเกิด: ${chestPaCase.patient.dob} · คำสั่ง: ${chestPaCase.patient.orderName}`,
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
        `${snap.idMatched ? '[✔]' : '[  ]'} ตรวจชื่อ + HN ตรงกัน (นายสมชาย ใจดี)`,
        snap.idMatched,
        () => procedureSystem.toggleIdMatched(!snap.idMatched),
        mods.highlightMismatch,
      );
      makeToggleBtn(
        px + 22,
        py + 158,
        326,
        34,
        `${snap.dobMatched ? '[✔]' : '[  ]'} ตรวจวันเกิดตรงกัน (1996-04-12)`,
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
        chestPaCase.patient.orderName,
        snap.orderChoice === 'chest-pa-erect',
        () => procedureSystem.setOrderChoice('chest-pa-erect'),
        mods.highlightMismatch,
      );
      makeToggleBtn(
        px + 190,
        py + 222,
        158,
        36,
        chestPaCase.patient.distractorOrderName,
        snap.orderChoice === 'chest-ap-supine',
        () => procedureSystem.setOrderChoice('chest-ap-supine'),
      );
      if (snap.orderChoice === 'chest-ap-supine') {
        items.push(
          createThaiText(this.scene, px + 22, py + 259, '⚠️ ไม่ตรงกับใบส่งตรวจ Chest PA Erect!', {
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
          ? '[✔] ถอดสร้อยคอโลหะ (Metallic Necklace) แล้ว'
          : 'ถอดสิ่งแปลกปลอมโลหะที่คอ (พบสร้อยคอ!)',
        snap.metalRemoved,
        () => procedureSystem.removeMetalArtifact(),
        mods.highlightMetal && !snap.metalRemoved,
      );

      // Right Column: Chest PA Positioning & 2nd Deep Breath Control
      const rx = px + 368;
      items.push(
        createThaiText(this.scene, rx, py + 48, 'จัดท่า Chest PA Erect & การหายใจ', {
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
        `${snap.erectPaSelected ? '[✔]' : '[  ]'} ยืนหันหน้าชิด Chest Bucky (PA Erect)`,
        snap.erectPaSelected,
        () => procedureSystem.setErectPa(!snap.erectPaSelected),
      );
      makeToggleBtn(
        rx,
        py + 116,
        326,
        36,
        `${snap.shouldersForward ? '[✔]' : '[  ]'} วางหลังมือที่เอว + ห่อไหล่เปิด Scapula`,
        snap.shouldersForward,
        () => procedureSystem.setShouldersForward(!snap.shouldersForward),
        mods.showScapulaCue && !snap.shouldersForward,
      );

      // Axial Rotation Symmetry Adjuster
      const rotColor = Math.abs(snap.rotationDeg) <= 2.5 ? '#73ffad' : '#ffb86c';
      items.push(
        createThaiText(
          this.scene,
          rx,
          py + 162,
          `ความสมมาตร (Rotation): ${snap.rotationDeg >= 0 ? '+' : ''}${snap.rotationDeg}°${mods.showRotationGauge ? ' · เป้าหมาย 0°' : ''}`,
          { preset: 'body', fontSize: '12px', color: rotColor },
        ),
      );
      makeToggleBtn(rx, py + 186, 98, 32, 'หมุนซ้าย -2.5°', false, () => procedureSystem.adjustRotationDeg(-2.5));
      makeToggleBtn(rx + 106, py + 186, 114, 32, 'จัดตรง 0°', Math.abs(snap.rotationDeg) <= 1, () =>
        procedureSystem.setRotationDeg(0),
      );
      makeToggleBtn(rx + 228, py + 186, 98, 32, 'หมุนขวา +2.5°', false, () => procedureSystem.adjustRotationDeg(2.5));

      // 2nd Deep Breath Bar & Hold Control
      items.push(
        createThaiText(this.scene, rx, py + 230, 'การกลั้นหายใจ (2nd Full Inspiration ≥ 10 Ribs):', {
          preset: 'hud',
          fontSize: '12px',
          color: '#ffdb72',
        }),
      );
      const trackBg = this.scene.add.rectangle(rx, py + 260, 236, 16, 0x0b1736).setOrigin(0, 0.5).setStrokeStyle(1, 0x6ba7e6);
      this.breathBarFill = this.scene.add.rectangle(rx, py + 260, 80, 12, 0x4ce08a).setOrigin(0, 0.5);
      items.push(trackBg, this.breathBarFill);

      makeToggleBtn(
        rx + 244,
        py + 244,
        82,
        34,
        snap.breathHeld ? 'ปล่อย' : 'กลั้น!',
        snap.breathHeld,
        () => {
          if (snap.breathHeld) procedureSystem.releaseBreath();
          else procedureSystem.holdBreathAtCurrentOrFull(false);
        },
      );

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
      // Station 2: Tube Centering (T7), Collimation Light Field & Anatomic Marker
      items.push(
        createThaiText(this.scene, px + 22, py + 48, '1) จุดศูนย์กลางลำแสง (CR) & ขอบเขต Collimation', {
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
        `${snap.t7Centered ? '[✔]' : '[  ]'} เล็ง Central Ray ที่ระดับ T7 (ตรง Chest Bucky)`,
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
        'ตั้งค่า Collimation พอดีปอด PA (Apex – Costophrenic)',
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

      // Right Column: R/L Lead Marker
      const rx = px + 368;
      items.push(
        createThaiText(this.scene, rx, py + 48, '2) วาง R / L Lead Anatomic Marker (นอกเนื้อปอด)', {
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
          'หมายเหตุ: ในการถ่าย PA Erect นิยมติด R หรือ L ที่มุมบนด้านข้างพ้นยอดปอดเพื่อให้ทราบฝั่งซ้าย-ขวาชัดเจน (SIM)',
          { preset: 'body', fontSize: '12px', color: '#cfe3ff', wrapWidth: 320 },
        ),
      );

      makeToggleBtn(
        px + pw - 246,
        py + 324,
        224,
        36,
        'ถัดไป: เดินไปคอนโซลตั้งค่า kVp/mAs →',
        snap.collimateDone,
        () => eventBus.emit('xray:station-open', { station: 'console' }),
      );
    }

    this.root = this.scene.add.container(0, 0, items).setDepth(55);
    this.updateBreathIndicator();
  }
}
