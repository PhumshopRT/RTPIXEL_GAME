import Phaser from 'phaser';
import { eventBus, type AppEvents } from '../../core/EventBus';
import { getLocale } from '../../core/i18n';
import { createThaiText } from '../../core/ThaiText';
import { equipmentSystem } from '../../systems/EquipmentSystem';
import { createNineSlicePanel } from '../Panel9Slice';
import { makeModalButton } from './ModalShared';

/**
 * Floating zoom=1 Dungeon Overlays hosted inside UIScene (`mode === 'dungeon'`):
 * - Tactical Clinical Burst (18-20s Boss Barrier Puzzle)
 * - Grade S/A/B/C Clear Loot & Pity Debrief Card
 */
export class DungeonOverlayView {
  private readonly scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private timerEvent?: Phaser.Time.TimerEvent;
  private mode: 'none' | 'burst' | 'debrief' = 'none';

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  isOpen(): boolean {
    return this.mode !== 'none';
  }

  destroy(): void {
    this.timerEvent?.remove(false);
    this.timerEvent = undefined;
    if (this.container) {
      for (const ch of this.container.list) ch.removeAllListeners();
      this.container.destroy(true);
      this.container = undefined;
    }
    this.mode = 'none';
  }

  showBurst(payload: AppEvents['dungeon:burstPrompt']): void {
    this.destroy();
    this.mode = 'burst';
    const items: Phaser.GameObjects.GameObject[] = [];
    const isEn = getLocale() === 'en';

    const shade = this.scene.add.rectangle(640, 360, 1280, 720, 0x050a1c, 0.8).setInteractive();
    items.push(shade);

    const mx = 190;
    const my = 104;
    const mw = 900;
    const mh = 510;
    const shield = this.scene.add.rectangle(mx, my, mw, mh, 0, 0).setOrigin(0).setInteractive();
    items.push(shield, createNineSlicePanel(this.scene, mx, my, mw, mh, 'navy'));

    items.push(
      createThaiText(this.scene, mx + 26, my + 20, payload.title, {
        preset: 'heading',
        fontSize: '18px',
        color: '#ffdb72',
        wrapWidth: 680,
      }),
    );

    let remaining = Math.max(5, payload.timerSec);
    const timerTxt = createThaiText(this.scene, mx + mw - 26, my + 22, `⏱ ${remaining}s`, {
      preset: 'hud',
      fontSize: '18px',
      color: '#ff96a3',
    }).setOrigin(1, 0);
    items.push(timerTxt);

    this.timerEvent = this.scene.time.addEvent({
      delay: 1000,
      repeat: remaining - 1,
      callback: () => {
        remaining = Math.max(0, remaining - 1);
        if (timerTxt.active) timerTxt.setText(`⏱ ${remaining}s`);
        if (remaining === 0 && this.mode === 'burst') {
          this.destroy();
          eventBus.emit('dungeon:burstAnswer', { choiceIndex: -1, timedOut: true });
        }
      },
    });

    items.push(
      createThaiText(this.scene, mx + 28, my + 70, payload.prompt, {
        preset: 'body',
        fontSize: '14px',
        color: '#edf5ff',
        wrapWidth: mw - 56,
        lineSpacing: 5,
      }),
    );

    if (payload.hintText) {
      items.push(createNineSlicePanel(this.scene, mx + 26, my + 128, mw - 52, 52, 'navy'));
      items.push(
        createThaiText(this.scene, mx + 42, my + 142, payload.hintText, {
          preset: 'caption',
          fontSize: '12px',
          color: '#7af5c8',
          wrapWidth: mw - 84,
        }),
      );
    }

    payload.choices.forEach((choice, idx) => {
      makeModalButton(
        this.scene,
        items,
        mx + 28,
        my + 200 + idx * 82,
        mw - 56,
        66,
        `${idx + 1}. ${choice}`,
        'navy',
        () => {
          this.destroy();
          eventBus.emit('dungeon:burstAnswer', { choiceIndex: idx, timedOut: false });
        },
        '#ffffff',
      );
    });

    items.push(
      createThaiText(
        this.scene,
        mx + mw / 2,
        my + mh - 24,
        isEn
          ? 'Answer correctly to shatter Boss Clinical Barrier & deal stun burst!'
          : 'ตอบให้ถูกต้องเพื่อทำลายเกราะบอสและทำให้บอส Stun ทันที!',
        { preset: 'caption', fontSize: '11px', color: '#9ee7ff' },
      ).setOrigin(0.5),
    );

    this.container = this.scene.add.container(0, 0, items).setDepth(86);
  }

  showDebrief(payload: AppEvents['dungeon:debrief']): void {
    this.destroy();
    this.mode = 'debrief';
    const items: Phaser.GameObjects.GameObject[] = [];
    const isEn = getLocale() === 'en';

    const shade = this.scene.add.rectangle(640, 360, 1280, 720, 0x050a1c, 0.82).setInteractive();
    items.push(shade);

    const mx = 210;
    const my = 104;
    const mw = 860;
    const mh = 510;
    const shield = this.scene.add.rectangle(mx, my, mw, mh, 0, 0).setOrigin(0).setInteractive();
    items.push(shield, createNineSlicePanel(this.scene, mx, my, mw, mh, 'navy'));

    items.push(
      createThaiText(
        this.scene,
        mx + 28,
        my + 22,
        isEn ? 'Scatter Crypt Cleared — Combat & ALARA Report' : 'พิชิต Scatter Phantom Crypt สำเร็จ — สรุปผลปฏิบัติการ',
        { preset: 'heading', fontSize: '19px', color: '#ffdb72' },
      ),
    );

    // Big Grade Badge
    items.push(createNineSlicePanel(this.scene, mx + 28, my + 74, 210, 224, 'gold'));
    items.push(
      createThaiText(this.scene, mx + 133, my + 148, payload.grade, {
        preset: 'heading',
        fontSize: '74px',
        color: '#19223d',
      }).setOrigin(0.5),
    );
    items.push(
      createThaiText(
        this.scene,
        mx + 133,
        my + 232,
        isEn ? `Score: ${payload.runScore} / 100` : `คะแนนรวม: ${payload.runScore} / 100`,
        { preset: 'hud', fontSize: '15px', color: '#19223d' },
      ).setOrigin(0.5),
    );
    if (payload.alaraPerfection) {
      items.push(
        createThaiText(this.scene, mx + 133, my + 266, '★ ALARA PERFECTION (+15%)', {
          preset: 'badge',
          fontSize: '9px',
          color: '#1b4728',
          wrapWidth: 196,
          align: 'center',
        }).setOrigin(0.5),
      );
    }

    // Loot & Duty Token Pity Details
    items.push(createNineSlicePanel(this.scene, mx + 256, my + 74, mw - 284, 304, 'navy'));
    const rareName = payload.rareItemDropped
      ? isEn
        ? (equipmentSystem.getItem(payload.rareItemDropped)?.nameEn ?? payload.rareItemDropped)
        : (equipmentSystem.getItem(payload.rareItemDropped)?.nameTh ?? payload.rareItemDropped)
      : isEn
        ? `None (Pity Progress: ${payload.pityCounter}/6)`
        : `ยังไม่ออกรอบนี้ (สะสม Pity: ${payload.pityCounter}/6 การันตีรอบที่ 6)`;

    const cardName = payload.codexCardDropped
      ? isEn
        ? (equipmentSystem.getItem(payload.codexCardDropped)?.nameEn ?? payload.codexCardDropped)
        : (equipmentSystem.getItem(payload.codexCardDropped)?.nameTh ?? payload.codexCardDropped)
      : isEn
        ? 'Check Bag/Character if already collected'
        : 'การ์ด Codex สะสมแล้วหรือรอสุ่มรอบถัดไป';

    const summary = isEn
      ? `• EXP Earned: +${payload.xpAwarded} EXP\n• Coins Earned: +${payload.coinsAwarded} G\n• Duty Tokens (Pity): +${payload.tokensAwarded} Tokens\n• Rare Drop: ${rareName}\n• Boss Codex Card: ${cardName}\n• Total Crypt Clears: ${payload.totalClears}`
      : `• ค่าประสบการณ์: +${payload.xpAwarded} EXP\n• เหรียญรางวัล: +${payload.coinsAwarded} Coins\n• เหรียญ Duty Tokens: +${payload.tokensAwarded} Tokens (ใช้แลกร้าน Quartermaster)\n• Rare Blueprint Drop: ${rareName}\n• การ์ด Boss Codex: ${cardName}\n• จำนวนรอบที่พิชิตสำเร็จ: ${payload.totalClears} รอบ`;

    items.push(
      createThaiText(this.scene, mx + 278, my + 98, summary, {
        preset: 'body',
        fontSize: '13px',
        color: '#edf5ff',
        wrapWidth: mw - 328,
        lineSpacing: 10,
      }),
    );

    makeModalButton(
      this.scene,
      items,
      mx + 28,
      my + mh - 74,
      392,
      50,
      isEn ? '✦ Return to Hospital (Garden)' : '✦ กลับโรงพยาบาล (สวนเรินต์เกน)',
      'gold',
      () => {
        this.destroy();
        eventBus.emit('dungeon:combatAction', { action: 'retreat' });
      },
    );

    makeModalButton(
      this.scene,
      items,
      mx + 440,
      my + mh - 74,
      392,
      50,
      isEn ? '↻ Replay Scatter Crypt' : '↻ ลงดันเจี้ยนอีกรอบ (Replay)',
      'navy',
      () => {
        this.destroy();
        eventBus.emit('dungeon:combatAction', { action: 'replay' });
      },
      '#7af5ff',
    );

    this.container = this.scene.add.container(0, 0, items).setDepth(86);
  }
}
