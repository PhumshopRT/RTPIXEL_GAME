import Phaser from 'phaser';
import { gameStore } from '../../core/GameStore';
import { getLocale, t } from '../../core/i18n';
import { createThaiText } from '../../core/ThaiText';
import { qaEngine, type QaAttemptResult, type QaCaseDef } from '../../systems/QaEngine';
import { skillTreeSystem } from '../../systems/SkillTreeSystem';
import { createNineSlicePanel } from '../Panel9Slice';
import { makeModalButton } from './ModalShared';

/**
 * Floating 1000x576 Interactive QA & Noise Lab Workstation (`zone.ward_qa`).
 * Features simulated defect radiograph previews + instant clinical rationale + material rewards.
 */
export class QaLabOverlayModal {
  private readonly scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private selectedCaseId = 'qa-quantum-mottle';
  private lastResult: QaAttemptResult | null = null;
  private readonly onCloseCallback: () => void;

  constructor(scene: Phaser.Scene, onClose: () => void) {
    this.scene = scene;
    this.onCloseCallback = onClose;
  }

  isOpen(): boolean {
    return Boolean(this.container);
  }

  open(caseId?: string): void {
    if (caseId && qaEngine.getCase(caseId)) {
      this.selectedCaseId = caseId;
    }
    this.lastResult = null;
    this.render();
  }

  destroy(): void {
    if (this.container) {
      for (const ch of this.container.list) ch.removeAllListeners();
      this.container.destroy(true);
      this.container = undefined;
    }
  }

  private render(): void {
    this.destroy();
    const items: Phaser.GameObjects.GameObject[] = [];
    const cases = qaEngine.getAllCases();
    const active = qaEngine.getCase(this.selectedCaseId) ?? cases[0];
    const isEn = getLocale() === 'en';
    const clearedTotal = cases.filter((c) => qaEngine.isCleared(c.id)).length;

    const shade = this.scene.add.rectangle(640, 360, 1280, 720, 0x060c20, 0.78).setInteractive();
    shade.on('pointerdown', () => this.onCloseCallback());
    items.push(shade);

    const mx = 140;
    const my = 74;
    const mw = 1000;
    const mh = 576;
    const shield = this.scene.add.rectangle(mx, my, mw, mh, 0x000000, 0).setOrigin(0).setInteractive();
    items.push(shield, createNineSlicePanel(this.scene, mx, my, mw, mh, 'navy'));

    items.push(
      createThaiText(
        this.scene,
        mx + 26,
        my + 16,
        isEn
          ? `QA & Noise Lab Workstation (${clearedTotal}/${cases.length} Cleared)`
          : `ศูนย์ตรวจแก้คุณภาพภาพรังสี (QA / Noise Lab · ผ่าน ${clearedTotal}/${cases.length})`,
        { preset: 'heading', fontSize: '18px', color: '#ffdb72' },
      ),
    );

    const makeBtn = (
      bx: number,
      by: number,
      bw: number,
      bh: number,
      label: string,
      variant: 'navy' | 'gold',
      onPress: () => void,
      color?: string,
    ) => makeModalButton(this.scene, items, bx, by, bw, bh, label, variant, onPress, color);

    makeBtn(mx + mw - 122, my + 12, 102, 42, t('common.close'), 'gold', () => this.onCloseCallback());

    // Left Case Selector + Simulated Defect Radiograph Preview
    cases.forEach((c, idx) => {
      const cy = my + 62 + idx * 52;
      const sel = c.id === active.id;
      const ok = qaEngine.isCleared(c.id);
      makeBtn(mx + 24, cy, 344, 44, `${ok ? '✔ ' : '◈ '}${isEn ? c.titleEn : c.titleTh}`, sel ? 'gold' : 'navy', () => {
        this.selectedCaseId = c.id;
        this.lastResult = null;
        this.render();
      });
    });

    // Simulated Diagnostic Preview Box
    const px = mx + 24;
    const py = my + 332;
    const pw = 344;
    const ph = 216;
    items.push(createNineSlicePanel(this.scene, px, py, pw, ph, 'navy'));
    this.drawDefectPreview(items, active, px + 18, py + 28, pw - 36, ph - 44, isEn);

    // Right Diagnostic Question + Choices + Clinical Feedback
    const rx = mx + 382;
    const ry = my + 62;
    const rw = 594;
    const rh = mh - 86;
    items.push(createNineSlicePanel(this.scene, rx, ry, rw, rh, 'navy'));

    items.push(
      createThaiText(this.scene, rx + 20, ry + 18, isEn ? active.titleEn : active.titleTh, {
        preset: 'heading',
        fontSize: '16px',
        color: '#ffdb72',
        wrapWidth: rw - 40,
      }),
    );

    items.push(
      createThaiText(
        this.scene,
        rx + 20,
        ry + 54,
        `${isEn ? 'Observed Film Issue:' : 'อาการผิดปกติบนภาพรังสี:'}\n${isEn ? active.symptomEn : active.symptomTh}`,
        { preset: 'body', fontSize: '12px', color: '#cfe3ff', wrapWidth: rw - 40, lineSpacing: 4 },
      ),
    );

    items.push(
      createThaiText(this.scene, rx + 20, ry + 124, isEn ? active.questionEn : active.questionTh, {
        preset: 'hud',
        fontSize: '13px',
        color: '#7af5ff',
        wrapWidth: rw - 40,
      }),
    );

    const choices = isEn ? active.choicesEn : active.choicesTh;
    choices.forEach((choiceText, idx) => {
      makeBtn(
        rx + 20,
        ry + 162 + idx * 66,
        rw - 40,
        56,
        `${idx + 1}. ${choiceText}`,
        'navy',
        () => {
          this.lastResult = qaEngine.submitAnswer(active.id, idx);
          this.render();
        },
        '#edf5ff',
      );
    });

    // Clinical Rationale / Result Feedback Box
    const fbY = ry + 366;
    if (this.lastResult) {
      const ok = this.lastResult.passed;
      items.push(createNineSlicePanel(this.scene, rx + 20, fbY, rw - 40, 108, ok ? 'gold' : 'navy'));
      const rewardBanner = ok
        ? isEn
          ? `✔ QA PASS! (+${this.lastResult.xpAwarded} EXP, +${this.lastResult.coinsAwarded} Coins${this.lastResult.dutyTokensAwarded > 0 ? `, +${this.lastResult.dutyTokensAwarded} Tokens` : ''})`
          : `✔ ผ่านการตรวจสอบ QA! (+${this.lastResult.xpAwarded} EXP, +${this.lastResult.coinsAwarded} Coins${this.lastResult.dutyTokensAwarded > 0 ? `, +${this.lastResult.dutyTokensAwarded} Tokens` : ''})`
        : isEn
          ? '✖ Not optimal yet — review radiographic rationale & retry!'
          : '✖ ยังไม่ตรงจุด — อ่านเหตุผลทางเทคนิคแล้วเลือกแก้ไขใหม่';

      items.push(
        createThaiText(this.scene, rx + 34, fbY + 10, rewardBanner, {
          preset: 'hud',
          fontSize: '13px',
          color: ok ? '#19223d' : '#ff9ca8',
        }),
      );
      items.push(
        createThaiText(this.scene, rx + 34, fbY + 38, this.lastResult.explanation, {
          preset: 'body',
          fontSize: '11px',
          color: ok ? '#243056' : '#e5f1ff',
          wrapWidth: rw - 68,
          lineSpacing: 3,
        }),
      );
    } else {
      const p = gameStore.getProfile();
      const mods = skillTreeSystem.getModifiers(p);
      const passiveTags = [
        mods.ctDrlAlert ? 'CT DRL Alert' : null,
        mods.ctPitchCue ? 'CT Pitch' : null,
        mods.mriSarCue ? 'MRI SAR' : null,
        mods.rtLaserCue ? 'RT Laser' : null,
        mods.rtDecayClock ? 'Decay Clock' : null,
      ].filter(Boolean);
      const cueSuffix = passiveTags.length > 0 ? ` · Cues: ${passiveTags.join(', ')}` : '';
      items.push(
        createThaiText(
          this.scene,
          rx + 20,
          fbY + 12,
          isEn
            ? `Rewards: +${active.rewards.xp} EXP · +${active.rewards.coins} Coins · +${active.rewards.dutyTokens} Duty Tokens · Craft Mats\nCoins: ${p.coins} · Tokens: ${p.dutyTokens}${cueSuffix}`
            : `รางวัลเคสนี้: +${active.rewards.xp} EXP · +${active.rewards.coins} Coins · +${active.rewards.dutyTokens} Tokens · วัตถุดิบคราฟต์\nยอดปัจจุบัน: ${p.coins} G · ${p.dutyTokens} Tokens${cueSuffix}`,
          { preset: 'caption', fontSize: '11px', color: '#9ee7ff', wrapWidth: rw - 40, lineSpacing: 5 },
        ),
      );
    }

    this.container = this.scene.add.container(0, 0, items).setDepth(84);
  }

  private drawDefectPreview(
    items: Phaser.GameObjects.GameObject[],
    def: QaCaseDef,
    bx: number,
    by: number,
    bw: number,
    bh: number,
    isEn: boolean,
  ): void {
    const bgGfx = this.scene.add.graphics();
    items.push(bgGfx);
    bgGfx.fillStyle(0x060b18, 1).fillRect(bx, by, bw, bh);

    items.push(
      createThaiText(
        this.scene,
        bx + 6,
        by - 19,
        isEn ? `SIM DEFECT: ${def.previewMode}` : `ภาพจำลอง: ${def.previewMode}`,
        {
          preset: 'caption',
          fontSize: '10px',
          color: '#88d7ff',
        },
      ),
    );

    const cx = bx + bw / 2;
    const cy = by + bh / 2;

    if (def.previewMode === 'cspine_cutoff') {
      const g = this.scene.add.graphics();
      items.push(g);
      for (let i = 0; i < 6; i++) {
        g.fillStyle(0xd8e5f5, 0.85).fillRoundedRect(cx - 12, by + 22 + i * 20, 24, 14, 3);
      }
      // Dense elevated shoulder masking C7-T1
      g.fillStyle(0xeaf2ff, 0.92).fillEllipse(cx - 8, cy + 48, 130, 56);
      g.lineStyle(2, 0xff5a6e, 1).strokeRect(cx - 48, cy + 28, 96, 36);
      g.lineStyle(2, 0x57b9ff, 0.8).strokeRect(bx, by, bw, bh);
      items.push(
        createThaiText(this.scene, cx, by + bh - 20, 'C7–T1 OBSCURED!', {
          preset: 'badge',
          fontSize: '10px',
          color: '#ff96a3',
        }).setOrigin(0.5),
      );
      return;
    }

    // Layered Chest Radiograph using exact atlas frames from xray-chest-layers.json
    const dw = 140;
    const dh = 160;
    if (this.scene.textures.exists('xray-chest-layers')) {
      items.push(this.scene.add.image(cx, cy, 'xray-chest-layers', 'film-bg').setDisplaySize(dw, dh));
      items.push(this.scene.add.image(cx, cy, 'xray-chest-layers', 'soft-tissue').setDisplaySize(dw, dh));
      const lungs = this.scene.add.image(cx, cy, 'xray-chest-layers', 'lungs').setDisplaySize(dw, dh);
      items.push(lungs);
      items.push(this.scene.add.image(cx, cy, 'xray-chest-layers', 'mediastinum').setDisplaySize(dw, dh));
      items.push(this.scene.add.image(cx, cy, 'xray-chest-layers', 'ribs-upper').setDisplaySize(dw, dh));
      items.push(this.scene.add.image(cx, cy, 'xray-chest-layers', 'ribs-lower').setDisplaySize(dw, dh));
      items.push(this.scene.add.image(cx, cy, 'xray-chest-layers', 'clavicles').setDisplaySize(dw, dh));

      if (def.previewMode === 'chest_blur') {
        lungs.setAlpha(0.55);
        items.push(
          this.scene.add
            .image(cx + 8, cy - 2, 'xray-chest-layers', 'lungs')
            .setDisplaySize(dw, dh)
            .setAlpha(0.42),
        );
      } else if (def.previewMode === 'chest_mottle') {
        items.push(
          this.scene.add.image(cx, cy, 'xray-chest-layers', 'noise-grain').setDisplaySize(dw, dh).setAlpha(0.92),
        );
      } else if (def.previewMode === 'chest_scapula') {
        items.push(
          this.scene.add.image(cx, cy, 'xray-chest-layers', 'scapulae-over').setDisplaySize(dw, dh).setAlpha(0.92),
        );
      }
    }

    const overlayGfx = this.scene.add.graphics();
    items.push(overlayGfx);
    if (def.previewMode === 'chest_fog') {
      overlayGfx.fillStyle(0xc8d8ec, 0.34).fillRect(bx + 6, by + 6, bw - 12, bh - 12);
      overlayGfx.lineStyle(2, 0xffd54f, 0.9).strokeRect(bx + 8, by + 8, bw - 16, bh - 16);
    }
    overlayGfx.lineStyle(2, 0x57b9ff, 0.85).strokeRect(bx, by, bw, bh);
  }
}
