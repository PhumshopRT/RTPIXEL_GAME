import Phaser from 'phaser';
import { eventBus } from '../../core/EventBus';
import { getLocale, t } from '../../core/i18n';
import { createThaiText } from '../../core/ThaiText';
import { dungeonSystem } from '../../systems/DungeonSystem';
import { fellowSystem } from '../../systems/FellowSystem';
import { createNineSlicePanel } from '../Panel9Slice';
import { makeModalButton } from './ModalShared';

/**
 * Floating 1000x576 AI Clinical Fellows & Dungeon Squad Modal (accessed via Guild Hall Party Board).
 * Manages up to 3 active AI Fellows, showcases Async Lobby Ghosts, and launches Scatter Crypt.
 */
export class FellowPartyModalView {
  private readonly scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private readonly onCloseCallback: () => void;

  constructor(scene: Phaser.Scene, onClose: () => void) {
    this.scene = scene;
    this.onCloseCallback = onClose;
  }

  isOpen(): boolean {
    return Boolean(this.container);
  }

  open(): void {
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
    const isEn = getLocale() === 'en';
    const fellows = fellowSystem.getAllFellows();
    const activeSet = new Set(fellowSystem.getActiveFellows().map((f) => f.id));
    const ghosts = fellowSystem.getLobbyGhosts();
    const pity = dungeonSystem.getPityState('dungeon.scatter_crypt');

    const shade = this.scene.add.rectangle(640, 360, 1280, 720, 0x060c20, 0.78).setInteractive();
    shade.on('pointerdown', () => this.onCloseCallback());
    items.push(shade);

    const mx = 140;
    const my = 74;
    const mw = 1000;
    const mh = 576;
    const shield = this.scene.add.rectangle(mx, my, mw, mh, 0, 0).setOrigin(0).setInteractive();
    items.push(shield, createNineSlicePanel(this.scene, mx, my, mw, mh, 'navy'));

    items.push(
      createThaiText(
        this.scene,
        mx + 26,
        my + 16,
        isEn ? 'AI Clinical Fellows & Scatter Crypt Party Board' : 'จัดทีม AI Clinical Fellows & บอร์ดดันเจี้ยน',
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

    // Left: 3 Selectable AI Clinical Fellows
    items.push(
      createThaiText(
        this.scene,
        mx + 28,
        my + 68,
        isEn
          ? `Active AI Squad (${activeSet.size}/3 · 100% Full Solo Rewards)`
          : `ทีมสหาย AI ช่วยลงดันเจี้ยน (${activeSet.size}/3 คน · รับรางวัลเต็ม 100%)`,
        { preset: 'hud', fontSize: '14px', color: '#9ee7ff' },
      ),
    );

    fellows.forEach((f, idx) => {
      const fy = my + 102 + idx * 116;
      const picked = activeSet.has(f.id);
      items.push(createNineSlicePanel(this.scene, mx + 26, fy, 540, 104, picked ? 'gold' : 'navy'));
      items.push(
        createThaiText(
          this.scene,
          mx + 44,
          fy + 12,
          `${picked ? '★ ' : ''}${isEn ? f.nameEn : f.nameTh}  ·  ${isEn ? f.skillNameEn : f.skillNameTh}`,
          { preset: 'hud', fontSize: '13px', color: picked ? '#19223d' : '#ffdb72', wrapWidth: 364 },
        ),
      );
      items.push(
        createThaiText(this.scene, mx + 44, fy + 50, isEn ? f.descEn : f.descTh, {
          preset: 'body',
          fontSize: '11px',
          color: picked ? '#243056' : '#dcebff',
          wrapWidth: 364,
        }),
      );
      makeBtn(
        mx + 422,
        fy + 30,
        128,
        44,
        picked ? (isEn ? '✔ Active' : '✔ ร่วมทีมอยู่') : isEn ? '+ Recruit' : '+ เพิ่มเข้าทีม',
        picked ? 'navy' : 'gold',
        () => {
          fellowSystem.toggleFellow(f.id);
          this.render();
        },
        picked ? '#7af5b5' : '#19223d',
      );
    });

    // Right: Async Senior Ghosts + Direct Scatter Crypt Entry
    const rx = mx + 586;
    const ry = my + 102;
    const rw = 388;
    const rh = mh - 128;
    items.push(createNineSlicePanel(this.scene, rx, ry, rw, rh, 'navy'));
    items.push(
      createThaiText(
        this.scene,
        rx + 18,
        ry + 16,
        isEn ? 'Async Hospital Lobby Ghosts (Peers)' : 'รุ่นพี่จำลองในโรงพยาบาล (Async Ghosts)',
        { preset: 'hud', fontSize: '14px', color: '#ffdb72' },
      ),
    );

    ghosts.forEach((g, idx) => {
      const gy = ry + 48 + idx * 108;
      items.push(createNineSlicePanel(this.scene, rx + 16, gy, rw - 32, 96, 'navy'));
      items.push(
        createThaiText(this.scene, rx + 30, gy + 12, `✦ ${g.handle}  (${g.specLabel} · Grade ${g.bestGrade})`, {
          preset: 'hud',
          fontSize: '12px',
          color: '#8ef8c8',
        }),
      );
      items.push(
        createThaiText(this.scene, rx + 30, gy + 36, isEn ? g.messageEn : g.messageTh, {
          preset: 'body',
          fontSize: '11px',
          color: '#e5f1ff',
          wrapWidth: rw - 60,
        }),
      );
    });

    const sum = fellowSystem.getTeamSummary();
    items.push(
      createThaiText(
        this.scene,
        rx + 20,
        ry + 278,
        isEn
          ? `Team Buff: +${sum.scatterResPct}% Scatter Res · +${sum.dpsBonus} AI DPS\nCrypt Clears: ${pity.clears} · Pity: ${pity.pity}/6`
          : `โบนัสทีม AI: ต้าน Scatter +${sum.scatterResPct}% · พลังยิง AI +${sum.dpsBonus}\nผ่าน Scatter Crypt: ${pity.clears} รอบ (Pity ${pity.pity}/6)`,
        { preset: 'caption', fontSize: '12px', color: '#cfe3ff', lineSpacing: 6 },
      ),
    );

    makeBtn(
      rx + 20,
      ry + rh - 64,
      rw - 40,
      48,
      isEn ? '✦ Enter Scatter Phantom Crypt' : '✦ เข้าลุย Scatter Phantom Crypt ทันที',
      'gold',
      () => {
        this.onCloseCallback();
        eventBus.emit('scene:navigate', { target: 'DungeonScene', data: { dungeonId: 'dungeon.scatter_crypt' } });
      },
    );

    this.container = this.scene.add.container(0, 0, items).setDepth(84);
  }
}
