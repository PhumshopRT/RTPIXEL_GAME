import Phaser from 'phaser';
import { eventBus, type AppEvents } from '../../core/EventBus';
import { gameStore } from '../../core/GameStore';
import { getLocale } from '../../core/i18n';
import { createThaiText } from '../../core/ThaiText';
import { equipmentSystem } from '../../systems/EquipmentSystem';
import { createNineSlicePanel } from '../Panel9Slice';
import { makeModalButton } from './ModalShared';

export interface ExtendedDebriefPayload {
  elapsedSec?: number;
  damageDealt?: number;
  damageTaken?: number;
  dodges?: number;
  isFirstClear?: boolean;
  isNewRecord?: boolean;
  firstClearReward?: string | null;
  guaranteedCoreQty?: number;
}

const RARITY_BORDER: Record<'common' | 'uncommon' | 'rare' | 'epic', number> = {
  common: 0x9eb0d1,
  uncommon: 0x4ce08a,
  rare: 0x52cfff,
  epic: 0xffd447,
};

/**
 * Floating zoom=1 Dungeon Overlays hosted inside UIScene (`mode === 'dungeon'`):
 * - Tactical Clinical Burst (18-20s Boss Barrier Puzzle)
 * - DUNGEON CLEAR (S/A/B/C grade, combat metrics, animated EXP & coin count-up, rarity items, First Clear / New Record, Retry/Hospital/Upgrade Skills)
 * - DEFEAT (fatal attack name, tactical tip, Retry from Wave Checkpoint / Exit)
 */
export class DungeonOverlayView {
  private readonly scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private timerEvent?: Phaser.Time.TimerEvent;
  private readonly activeTweens: Phaser.Tweens.Tween[] = [];
  private mode: 'none' | 'burst' | 'debrief' | 'defeat' = 'none';

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  isOpen(): boolean {
    return this.mode !== 'none';
  }

  destroy(): void {
    this.timerEvent?.remove(false);
    this.timerEvent = undefined;
    for (const tw of this.activeTweens) {
      tw.stop();
    }
    this.activeTweens.length = 0;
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

  showDebrief(payload: AppEvents['dungeon:debrief'] & ExtendedDebriefPayload): void {
    this.destroy();
    this.mode = 'debrief';
    const items: Phaser.GameObjects.GameObject[] = [];
    const isEn = getLocale() === 'en';
    const reduced = gameStore.getProfile().settings.reducedMotion;

    const shade = this.scene.add.rectangle(640, 360, 1280, 720, 0x050a1c, 0.84).setInteractive();
    items.push(shade);

    const mx = 180;
    const my = 78;
    const mw = 920;
    const mh = 564;
    const shield = this.scene.add.rectangle(mx, my, mw, mh, 0, 0).setOrigin(0).setInteractive();
    items.push(shield, createNineSlicePanel(this.scene, mx, my, mw, mh, 'navy'));

    const dgTitle = payload.dungeonName ?? 'Scatter Phantom Crypt';
    items.push(
      createThaiText(
        this.scene,
        mx + 28,
        my + 18,
        isEn ? `DUNGEON CLEAR — ${dgTitle}` : `DUNGEON CLEAR · พิชิต ${dgTitle} สำเร็จ`,
        { preset: 'heading', fontSize: '18px', color: '#ffdb72' },
      ),
    );

    // First Clear / New Record Badges
    const badgeParts: string[] = [];
    if (payload.isFirstClear || payload.totalClears === 1) {
      badgeParts.push(isEn ? '★ FIRST CLEAR' : '★ เคลียร์ครั้งแรก');
    }
    if (payload.isNewRecord) {
      badgeParts.push(isEn ? '✦ NEW RECORD' : '✦ สถิติใหม่');
    }
    if (badgeParts.length > 0) {
      items.push(
        createThaiText(this.scene, mx + mw - 28, my + 20, badgeParts.join('  ·  '), {
          preset: 'badge',
          fontSize: '12px',
          color: '#4ce08a',
        }).setOrigin(1, 0),
      );
    }

    // Left Grade Badge Card
    items.push(createNineSlicePanel(this.scene, mx + 28, my + 66, 210, 236, 'gold'));
    items.push(
      createThaiText(this.scene, mx + 133, my + 134, payload.grade, {
        preset: 'heading',
        fontSize: '74px',
        color: '#19223d',
      }).setOrigin(0.5),
    );
    items.push(
      createThaiText(
        this.scene,
        mx + 133,
        my + 216,
        isEn ? `Score: ${payload.runScore} / 100` : `คะแนนรวม: ${payload.runScore} / 100`,
        { preset: 'hud', fontSize: '14px', color: '#19223d' },
      ).setOrigin(0.5),
    );
    if (payload.alaraPerfection) {
      items.push(
        createThaiText(this.scene, mx + 133, my + 248, '★ ALARA PERFECTION (+15%)', {
          preset: 'badge',
          fontSize: '9px',
          color: '#1b4728',
          wrapWidth: 196,
          align: 'center',
        }).setOrigin(0.5),
      );
    }

    // Combat Telemetry Metrics under Grade Card
    const timeStr =
      payload.elapsedSec !== undefined
        ? `${Math.floor(payload.elapsedSec / 60)}:${String(Math.floor(payload.elapsedSec % 60)).padStart(2, '0')}`
        : '--:--';
    const dealtStr = payload.damageDealt !== undefined ? payload.damageDealt.toLocaleString('en-US') : '—';
    const takenStr = payload.damageTaken !== undefined ? payload.damageTaken.toLocaleString('en-US') : '—';
    const dodgeStr = payload.dodges !== undefined ? String(payload.dodges) : '—';
    items.push(createNineSlicePanel(this.scene, mx + 28, my + 314, 210, 152, 'navy'));
    items.push(
      createThaiText(
        this.scene,
        mx + 42,
        my + 328,
        isEn
          ? `⏱ Time: ${timeStr}\n⚔ DMG Dealt: ${dealtStr}\n🛡 DMG Taken: ${takenStr}\n💨 Dodges: ${dodgeStr}\n🏆 Clears: ${payload.totalClears}`
          : `⏱ เวลาที่ใช้: ${timeStr}\n⚔ ดาเมจที่ทำ: ${dealtStr}\n🛡 ดาเมจที่รับ: ${takenStr}\n💨 หลบหลีก: ${dodgeStr} ครั้ง\n🏆 เคลียร์สะสม: ${payload.totalClears}`,
        { preset: 'caption', fontSize: '11px', color: '#dcebff', lineSpacing: 6 },
      ),
    );

    // Right Rewards, Animated EXP & Coin Count-Up + Rarity-Framed Loot Cards
    items.push(createNineSlicePanel(this.scene, mx + 256, my + 66, mw - 284, 400, 'navy'));

    const coinLabel = createThaiText(
      this.scene,
      mx + 276,
      my + 84,
      isEn
        ? `Rewards: +${payload.xpAwarded} EXP  ·  +${reduced ? payload.coinsAwarded : 0} Coins  ·  +${payload.tokensAwarded} Tokens`
        : `รางวัล: +${payload.xpAwarded} EXP  ·  +${reduced ? payload.coinsAwarded : 0} เหรียญ  ·  +${payload.tokensAwarded} Tokens`,
      { preset: 'hud', fontSize: '13px', color: '#ffdb72' },
    );
    items.push(coinLabel);

    if (!reduced && payload.coinsAwarded > 0) {
      const counter = { val: 0 };
      const tw = this.scene.tweens.add({
        targets: counter,
        val: payload.coinsAwarded,
        duration: 650,
        ease: 'Cubic.Out',
        onUpdate: () => {
          if (coinLabel.active) {
            const c = Math.round(counter.val);
            coinLabel.setText(
              isEn
                ? `Rewards: +${payload.xpAwarded} EXP  ·  +${c} Coins  ·  +${payload.tokensAwarded} Tokens`
                : `รางวัล: +${payload.xpAwarded} EXP  ·  +${c} เหรียญ  ·  +${payload.tokensAwarded} Tokens`,
            );
          }
        },
      });
      this.activeTweens.push(tw);
    }

    // Animated EXP Progress Bar
    const lv = gameStore.getLevelInfo();
    items.push(
      createThaiText(this.scene, mx + 276, my + 114, `Lv.${lv.level} EXP (${lv.currentXp}/${lv.nextLevelXp})`, {
        preset: 'caption',
        fontSize: '11px',
        color: '#88c8ff',
      }),
    );
    const expTrackW = mw - 324;
    items.push(
      this.scene.add
        .rectangle(mx + 276, my + 140, expTrackW, 10, 0x09132c)
        .setOrigin(0, 0.5)
        .setStrokeStyle(1, 0x3b68ad),
    );
    const targetExpW = Math.max(4, Math.round(expTrackW * Math.min(1, lv.ratio)));
    const expBar = this.scene.add
      .rectangle(mx + 276, my + 140, reduced ? targetExpW : 4, 8, 0x3ec8ff)
      .setOrigin(0, 0.5);
    items.push(expBar);
    if (!reduced) {
      this.activeTweens.push(
        this.scene.tweens.add({
          targets: expBar,
          width: targetExpW,
          duration: 650,
          ease: 'Sine.Out',
        }),
      );
    }

    // Rarity-framed item slots
    const lootCards: Array<{ title: string; subtitle: string; rarity: 'common' | 'uncommon' | 'rare' | 'epic' }> = [];
    if (payload.firstClearReward) {
      const titleDef = equipmentSystem.getItem(payload.firstClearReward);
      lootCards.push({
        title: isEn ? (titleDef?.nameEn ?? payload.firstClearReward) : (titleDef?.nameTh ?? payload.firstClearReward),
        subtitle: 'FIRST CLEAR TITLE (+2 SP)',
        rarity: 'epic',
      });
    }
    if (payload.guaranteedCoreQty && payload.guaranteedCoreQty > 0) {
      const coreDef = equipmentSystem.getItem('mat-noise-king-core');
      lootCards.push({
        title: `${isEn ? (coreDef?.nameEn ?? 'Noise King Core') : (coreDef?.nameTh ?? 'Noise King Core')} ×${payload.guaranteedCoreQty}`,
        subtitle: 'CHEST GUARANTEED',
        rarity: 'epic',
      });
    }
    if (payload.rareItemDropped) {
      const itemDef = equipmentSystem.getItem(payload.rareItemDropped);
      lootCards.push({
        title: isEn ? (itemDef?.nameEn ?? payload.rareItemDropped) : (itemDef?.nameTh ?? payload.rareItemDropped),
        subtitle: (payload.rareItemRarity ?? 'rare').toUpperCase(),
        rarity: payload.rareItemRarity ?? 'rare',
      });
    }
    if (payload.codexCardDropped) {
      const cardDef = equipmentSystem.getItem(payload.codexCardDropped);
      lootCards.push({
        title: isEn ? (cardDef?.nameEn ?? payload.codexCardDropped) : (cardDef?.nameTh ?? payload.codexCardDropped),
        subtitle: 'CODEX CARD',
        rarity: 'epic',
      });
    }
    for (const [id, qty] of Object.entries(payload.bankedMaterials ?? {})) {
      if (qty <= 0) continue;
      const matDef = equipmentSystem.getItem(id);
      lootCards.push({
        title: `${isEn ? (matDef?.nameEn ?? id) : (matDef?.nameTh ?? id)} ×${qty}`,
        subtitle: 'MATERIAL',
        rarity: id.includes('core') ? 'epic' : id.includes('shard') ? 'rare' : 'uncommon',
      });
    }

    items.push(
      createThaiText(
        this.scene,
        mx + 276,
        my + 162,
        isEn
          ? `Loot & Materials (Pity ${payload.pityCounter}/6):`
          : `ไอเทมและวัตถุดิบที่ได้รับ (Pity ${payload.pityCounter}/6):`,
        { preset: 'hud', fontSize: '12px', color: '#9ee7ff' },
      ),
    );

    if (lootCards.length === 0) {
      items.push(
        createThaiText(
          this.scene,
          mx + 276,
          my + 194,
          isEn ? 'No rare gear this run — pity counter increased!' : 'รอบนี้ยังไม่มีดรอปหายาก — สะสม Pity เพิ่มขึ้นแล้ว',
          { preset: 'caption', fontSize: '11px', color: '#b8d4ff' },
        ),
      );
    } else {
      lootCards.slice(0, 6).forEach((lc, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = mx + 276 + col * 298;
        const cy = my + 188 + row * 56;
        const border = RARITY_BORDER[lc.rarity];
        items.push(this.scene.add.rectangle(cx, cy, 286, 48, 0x0b1636, 0.95).setOrigin(0).setStrokeStyle(2, border));
        items.push(
          createThaiText(this.scene, cx + 10, cy + 7, lc.title, {
            preset: 'hud',
            fontSize: '11px',
            color: '#ffffff',
            wrapWidth: 266,
          }),
        );
        items.push(
          createThaiText(this.scene, cx + 10, cy + 28, lc.subtitle, {
            preset: 'badge',
            fontSize: '9px',
            color: `#${border.toString(16).padStart(6, '0')}`,
          }),
        );
      });
    }

    const extraNotes: string[] = [];
    if (payload.setBonusLabel) extraNotes.push(`• Active Set: ${payload.setBonusLabel}`);
    if (payload.partySummary) extraNotes.push(`• ${payload.partySummary}`);
    if (payload.bestiaryNotes?.length) {
      for (const b of payload.bestiaryNotes.slice(0, 2)) {
        extraNotes.push(`📘 ${b.name}: ${b.concept}`);
      }
    }
    if (extraNotes.length > 0) {
      items.push(
        createThaiText(this.scene, mx + 276, my + 362, extraNotes.join('\n'), {
          preset: 'caption',
          fontSize: '11px',
          color: '#dcebff',
          wrapWidth: mw - 324,
          lineSpacing: 4,
        }),
      );
    }

    // 3 Bottom Action Buttons: Hospital (left, preserves (434, 565) E2E click) | Retry | Upgrade Skills
    makeModalButton(
      this.scene,
      items,
      mx + 28,
      my + mh - 86,
      274,
      52,
      isEn ? '✦ Return to Hospital' : '✦ กลับโรงพยาบาล',
      'gold',
      () => {
        this.destroy();
        eventBus.emit('dungeon:combatAction', { action: 'retreat' });
      },
    );

    makeModalButton(
      this.scene,
      items,
      mx + 322,
      my + mh - 86,
      276,
      52,
      isEn ? '↻ Retry Dungeon' : '↻ เล่นใหม่อีกรอบ',
      'navy',
      () => {
        this.destroy();
        eventBus.emit('dungeon:combatAction', { action: 'replay' });
      },
      '#7af5ff',
    );

    makeModalButton(
      this.scene,
      items,
      mx + 618,
      my + mh - 86,
      274,
      52,
      isEn ? '▲ Upgrade Skills (K)' : '▲ อัปเกรดสกิล (K)',
      'navy',
      () => {
        this.destroy();
        eventBus.emit('menu:open', { menu: 'skills' });
      },
      '#ffd447',
    );

    this.container = this.scene.add.container(0, 0, items).setDepth(86);
  }

  showDefeat(payload: AppEvents['combat:defeated']): void {
    this.destroy();
    this.mode = 'defeat';
    const items: Phaser.GameObjects.GameObject[] = [];
    const isEn = getLocale() === 'en';

    const shade = this.scene.add.rectangle(640, 360, 1280, 720, 0x16050b, 0.84).setInteractive();
    items.push(shade);

    const mx = 260;
    const my = 150;
    const mw = 760;
    const mh = 420;
    const shield = this.scene.add.rectangle(mx, my, mw, mh, 0, 0).setOrigin(0).setInteractive();
    items.push(shield, createNineSlicePanel(this.scene, mx, my, mw, mh, 'navy'));

    items.push(
      createThaiText(
        this.scene,
        mx + mw / 2,
        my + 36,
        isEn ? 'DEFEAT — MISSION PAUSED' : 'DEFEAT · พ่ายแพ้ในการปฏิบัติการ',
        { preset: 'heading', fontSize: '24px', color: '#ef4d65' },
      ).setOrigin(0.5),
    );

    items.push(createNineSlicePanel(this.scene, mx + 36, my + 84, mw - 72, 224, 'navy'));
    items.push(
      createThaiText(
        this.scene,
        mx + 56,
        my + 108,
        isEn ? `Fatal Attack: ${payload.fatalAttackName}` : `ท่าโจมตีปิดฉาก: ${payload.fatalAttackName}`,
        { preset: 'hud', fontSize: '16px', color: '#ff96a3', wrapWidth: mw - 112 },
      ),
    );
    items.push(
      createThaiText(this.scene, mx + 56, my + 158, isEn ? `Clinical Tip: ${payload.tip}` : `คำแนะนำ: ${payload.tip}`, {
        preset: 'body',
        fontSize: '14px',
        color: '#edf5ff',
        wrapWidth: mw - 112,
        lineSpacing: 5,
      }),
    );
    items.push(
      createThaiText(
        this.scene,
        mx + 56,
        my + 256,
        isEn ? `Checkpoint saved at Wave ${payload.checkpointWave}` : `บันทึกจุดเซฟไว้ที่ Wave ${payload.checkpointWave} แล้ว`,
        { preset: 'caption', fontSize: '12px', color: '#8ef8c8' },
      ),
    );

    makeModalButton(
      this.scene,
      items,
      mx + 36,
      my + mh - 82,
      334,
      54,
      isEn ? `↻ Retry from Wave ${payload.checkpointWave}` : `↻ สู้ต่อจาก Wave ${payload.checkpointWave}`,
      'gold',
      () => {
        this.destroy();
        eventBus.emit('dungeon:combatAction', { action: 'replay' });
      },
    );

    makeModalButton(
      this.scene,
      items,
      mx + mw - 370,
      my + mh - 82,
      334,
      54,
      isEn ? '← Exit to Hospital' : '← กลับโรงพยาบาล',
      'navy',
      () => {
        this.destroy();
        eventBus.emit('dungeon:combatAction', { action: 'retreat' });
      },
      '#eaf3ff',
    );

    this.container = this.scene.add.container(0, 0, items).setDepth(86);
  }
}
