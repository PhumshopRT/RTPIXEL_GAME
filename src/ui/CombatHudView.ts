import Phaser from 'phaser';
import { eventBus, type AppEvents } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import statusesData from '../data/statuses.json';
import type { StatusDef } from '../systems/combat/types';
import { createNineSlicePanel } from './Panel9Slice';

const STATUS_MAP = new Map<string, StatusDef>((statusesData as StatusDef[]).map((s) => [s.id, s]));

/**
 * Modular Dungeon Combat HUD rendered in UIScene (zoom = 1):
 * - Top-left Portrait Card (Lv, animated HP red, Energy blue, thin EXP bar) + buff/debuff timers underneath
 * - Top-center Target Frame -> Boss Bar (70% & 35% phase ticks, delayed white dmg bar, stagger gauge, shield/pylons)
 * - Top-right WAVE X/3 + remaining mobs + timer + compact Exit button (clear of Coins/Settings & mobile joystick)
 */
export class CombatHudView {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;

  private readonly hpBarW = 248;
  private readonly enBarW = 248;
  private readonly expBarW = 248;
  private readonly targetBarW = 420;

  private lvText!: Phaser.GameObjects.Text;
  private hpText!: Phaser.GameObjects.Text;
  private hpTrailFill!: Phaser.GameObjects.Rectangle;
  private hpFill!: Phaser.GameObjects.Rectangle;
  private enText!: Phaser.GameObjects.Text;
  private enFill!: Phaser.GameObjects.Rectangle;
  private expFill!: Phaser.GameObjects.Rectangle;
  private buffContainer!: Phaser.GameObjects.Container;

  private stageBadgeText!: Phaser.GameObjects.Text;
  private targetNameText!: Phaser.GameObjects.Text;
  private targetTrailFill!: Phaser.GameObjects.Rectangle;
  private targetFill!: Phaser.GameObjects.Rectangle;
  private phaseTick35!: Phaser.GameObjects.Rectangle;
  private phaseTick70!: Phaser.GameObjects.Rectangle;
  private staggerFill!: Phaser.GameObjects.Rectangle;
  private bossShieldText!: Phaser.GameObjects.Text;

  private waveText!: Phaser.GameObjects.Text;
  private fellowText?: Phaser.GameObjects.Text;
  private dashText?: Phaser.GameObjects.Text;

  private lastTargetPct = 1;
  private lastHpPct = 1;
  private lastBuffSig = '';
  private lastBossShieldColor = '#52cfff';
  private lastTargetFillColor = 0xef4d65;
  private targetTrailTween?: Phaser.Tweens.Tween;
  private hpTrailTween?: Phaser.Tweens.Tween;

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag) {
    this.scene = scene;
    this.root = scene.add.container(0, 0).setDepth(28);

    this.buildTopLeftPortraitCard();
    this.buildTopCenterTargetBossBar();
    this.buildTopRightWaveAndExit();

    bag.trackCleanup(() => this.destroy());
  }

  private buildTopLeftPortraitCard(): void {
    const objs: Phaser.GameObjects.GameObject[] = [];
    objs.push(createNineSlicePanel(this.scene, 14, 11, 376, 108, 'navy'));
    objs.push(this.scene.add.rectangle(58, 64, 68, 68, 0x1e3c78).setStrokeStyle(2, 0x8bc6ff));
    if (this.scene.textures.exists('portrait-student')) {
      objs.push(this.scene.add.image(58, 64, 'portrait-student').setDisplaySize(64, 64));
    }

    this.lvText = createThaiText(this.scene, 102, 14, 'Lv.1', {
      preset: 'hud',
      fontSize: '13px',
      color: '#ffdb72',
    });
    objs.push(this.lvText);

    // HP bar (red + delayed white trail)
    this.hpText = createThaiText(this.scene, 374, 15, '100 / 100', {
      preset: 'badge',
      fontSize: '11px',
      color: '#ffd6dc',
    }).setOrigin(1, 0);
    objs.push(this.hpText);
    objs.push(
      this.scene.add.rectangle(102, 43, this.hpBarW, 11, 0x09132c).setOrigin(0, 0.5).setStrokeStyle(1, 0x4b70aa),
    );
    this.hpTrailFill = this.scene.add.rectangle(103, 43, this.hpBarW - 2, 9, 0xffffff, 0.85).setOrigin(0, 0.5);
    this.hpFill = this.scene.add.rectangle(103, 43, this.hpBarW - 2, 9, 0xef4d65).setOrigin(0, 0.5);
    objs.push(this.hpTrailFill, this.hpFill);

    // Energy bar (blue) — spaced cleanly below EN text (accounting for ThaiText 6px padding)
    this.enText = createThaiText(this.scene, 374, 49, 'EN 100/100', {
      preset: 'badge',
      fontSize: '10px',
      color: '#9ee7ff',
    }).setOrigin(1, 0);
    objs.push(this.enText);
    objs.push(
      this.scene.add.rectangle(102, 77, this.enBarW, 10, 0x09132c).setOrigin(0, 0.5).setStrokeStyle(1, 0x3b68ad),
    );
    this.enFill = this.scene.add.rectangle(103, 77, this.enBarW - 2, 8, 0x2da8ff).setOrigin(0, 0.5);
    objs.push(this.enFill);

    // Thin EXP bar along bottom of card
    objs.push(
      createThaiText(this.scene, 102, 89, 'EXP', {
        preset: 'badge',
        fontSize: '9px',
        color: '#88c8ff',
      }),
    );
    objs.push(
      this.scene.add
        .rectangle(132, 100, this.expBarW - 30, 5, 0x09132c)
        .setOrigin(0, 0.5)
        .setStrokeStyle(1, 0x2c4775),
    );
    this.expFill = this.scene.add.rectangle(133, 100, 0, 3, 0xffd447).setOrigin(0, 0.5);
    objs.push(this.expFill);

    // Buff / Debuff strip underneath portrait card
    this.buffContainer = this.scene.add.container(14, 124);
    objs.push(this.buffContainer);

    // Compact AI Fellows & Dash strip on desktop only (clear of mobile joystick; sized for 1-2 lines)
    const isCoarse =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window || window.innerWidth <= 960);
    if (!isCoarse) {
      objs.push(createNineSlicePanel(this.scene, 14, 152, 360, 44, 'navy'));
      this.fellowText = createThaiText(this.scene, 24, 160, 'Fellows Ready', {
        preset: 'caption',
        fontSize: '10px',
        color: '#8ef8c8',
        wrapWidth: 252,
      });
      this.dashText = createThaiText(this.scene, 362, 174, 'DASH ●●', {
        preset: 'badge',
        fontSize: '10px',
        color: '#88c8ff',
      }).setOrigin(1, 0.5);
      objs.push(this.fellowText, this.dashText);
    }

    this.root.add(objs);
  }

  private buildTopCenterTargetBossBar(): void {
    const objs: Phaser.GameObjects.GameObject[] = [];
    objs.push(createNineSlicePanel(this.scene, 410, 14, 460, 96, 'navy'));

    this.stageBadgeText = createThaiText(this.scene, 640, 21, 'TARGET', {
      preset: 'caption',
      fontSize: '10px',
      color: '#9ee7ff',
    }).setOrigin(0.5, 0);
    this.targetNameText = createThaiText(this.scene, 640, 38, 'Target Ready', {
      preset: 'hud',
      fontSize: '13px',
      color: '#ffdb72',
    }).setOrigin(0.5, 0);

    // Target HP bar + delayed white damage trail + 70% / 35% Boss Phase ticks
    objs.push(
      this.scene.add.rectangle(430, 68, this.targetBarW, 13, 0x09132c).setOrigin(0, 0.5).setStrokeStyle(1, 0x4b70aa),
    );
    this.targetTrailFill = this.scene.add.rectangle(430, 68, this.targetBarW, 11, 0xffffff, 0.9).setOrigin(0, 0.5);
    this.targetFill = this.scene.add.rectangle(430, 68, this.targetBarW, 11, 0xef4d65).setOrigin(0, 0.5);

    this.phaseTick35 = this.scene.add
      .rectangle(Math.round(430 + this.targetBarW * 0.35), 68, 2, 15, 0xffd447, 0.95)
      .setVisible(false);
    this.phaseTick70 = this.scene.add
      .rectangle(Math.round(430 + this.targetBarW * 0.7), 68, 2, 15, 0xffd447, 0.95)
      .setVisible(false);

    // Stagger gauge underneath
    objs.push(
      this.scene.add.rectangle(430, 82, this.targetBarW, 6, 0x09132c).setOrigin(0, 0.5).setStrokeStyle(1, 0x2c4775),
    );
    this.staggerFill = this.scene.add.rectangle(430, 82, 0, 4, 0xffd447).setOrigin(0, 0.5);

    this.bossShieldText = createThaiText(this.scene, 640, 96, '', {
      preset: 'badge',
      fontSize: '10px',
      color: '#52cfff',
    }).setOrigin(0.5);

    objs.push(
      this.stageBadgeText,
      this.targetNameText,
      this.targetTrailFill,
      this.targetFill,
      this.phaseTick35,
      this.phaseTick70,
      this.staggerFill,
      this.bossShieldText,
    );
    this.root.add(objs);
  }

  private buildTopRightWaveAndExit(): void {
    const objs: Phaser.GameObjects.GameObject[] = [];
    // Wave X/3 + remaining mobs + timer cleanly below Coins/Gear (942..1263, y=74..114)
    objs.push(createNineSlicePanel(this.scene, 942, 74, 321, 38, 'navy'));
    this.waveText = createThaiText(this.scene, 1102, 93, 'WAVE 1/3  |  Mobs: 0  |  00:00', {
      preset: 'badge',
      fontSize: '11px',
      color: '#eef5ff',
    }).setOrigin(0.5);
    objs.push(this.waveText);

    const isEn = getLocale() === 'en';
    const exitBtn = createNineSlicePanel(this.scene, 1126, 118, 137, 30, {
      variant: 'navy',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('dungeon:combatAction', { action: 'retreat' });
      },
    });
    const exitLbl = createThaiText(this.scene, 1194, 133, isEn ? '← Exit Dungeon' : '← ออกจากดันเจี้ยน', {
      preset: 'caption',
      fontSize: '11px',
      color: '#e5f1ff',
    }).setOrigin(0.5);

    objs.push(exitBtn, exitLbl);
    this.root.add(objs);
  }

  updateFromStore(): void {
    const lv = gameStore.getLevelInfo();
    const nextLv = `Lv.${lv.level}`;
    if (this.lvText.text !== nextLv) this.lvText.setText(nextLv);
    this.expFill.width = Math.round((this.expBarW - 32) * Math.min(1, lv.ratio));
  }

  updateSnapshot(snap: AppEvents['dungeon:hudUpdate']): void {
    if (!this.scene.scene.isActive()) return;
    const isEn = getLocale() === 'en';
    const reduced = gameStore.getProfile().settings.reducedMotion;

    // 1. Player HP & Energy
    const maxHp = Math.max(1, snap.maxShield);
    const hp = Math.max(0, Math.min(maxHp, snap.shield));
    const hpPct = hp / maxHp;
    const nextHpText = `${Math.round(hp)} / ${Math.round(maxHp)}`;
    if (this.hpText.text !== nextHpText) this.hpText.setText(nextHpText);
    this.hpFill.width = Math.round((this.hpBarW - 2) * hpPct);

    if (hpPct < this.lastHpPct && !reduced) {
      this.hpTrailTween?.stop();
      this.hpTrailTween = this.scene.tweens.add({
        targets: this.hpTrailFill,
        width: this.hpFill.width,
        duration: 420,
        ease: 'Sine.Out',
      });
    } else {
      this.hpTrailFill.width = this.hpFill.width;
    }
    this.lastHpPct = hpPct;

    const maxEn = Math.max(1, snap.maxEnergy ?? 100);
    const en = Math.max(0, Math.min(maxEn, snap.energy ?? 100));
    const nextEnText = `EN ${Math.round(en)}/${Math.round(maxEn)}`;
    if (this.enText.text !== nextEnText) this.enText.setText(nextEnText);
    this.enFill.width = Math.round((this.enBarW - 2) * (en / maxEn));

    this.updateFromStore();

    // 2. Buff / Debuff badges
    this.renderBuffs(snap.activeBuffs ?? [], isEn);

    // 3. Target Frame / Boss Bar
    const isBoss = Boolean(snap.targetIsBoss);
    const prefix = isBoss ? '★ BOSS' : snap.targetIsElite ? '◆ ELITE' : 'TARGET';
    const nextStageBadge = `${prefix} · ${snap.stageTitle}`;
    if (this.stageBadgeText.text !== nextStageBadge) this.stageBadgeText.setText(nextStageBadge);

    const targetLabel = snap.chestWaiting
      ? isEn
        ? '✦ Boss Defeated — Open Loot Chest (E/Space)'
        : '✦ ปราบบอสแล้ว — กด E/Space หรือคลิกหีบสมบัติ'
      : `${snap.targetName} (${Math.round(snap.targetHp)}/${Math.round(snap.targetMaxHp)})`;
    if (this.targetNameText.text !== targetLabel) this.targetNameText.setText(targetLabel);

    const targetPct = snap.chestWaiting
      ? 1
      : snap.targetMaxHp > 0
        ? Math.max(0, Math.min(1, snap.targetHp / snap.targetMaxHp))
        : 0;
    this.targetFill.width = Math.round(this.targetBarW * targetPct);
    const nextFillColor = snap.chestWaiting ? 0xffd447 : 0xef4d65;
    if (this.lastTargetFillColor !== nextFillColor) {
      this.lastTargetFillColor = nextFillColor;
      this.targetFill.setFillStyle(nextFillColor);
    }

    if (targetPct < this.lastTargetPct && !reduced) {
      this.targetTrailTween?.stop();
      this.targetTrailTween = this.scene.tweens.add({
        targets: this.targetTrailFill,
        width: this.targetFill.width,
        duration: 450,
        ease: 'Sine.Out',
      });
    } else {
      this.targetTrailFill.width = this.targetFill.width;
    }
    this.lastTargetPct = targetPct;

    this.phaseTick35.setVisible(isBoss);
    this.phaseTick70.setVisible(isBoss);

    const staggerMax = Math.max(1, snap.staggerMax ?? 100);
    const staggerPct = Math.max(0, Math.min(1, (snap.breakGauge ?? 0) / staggerMax));
    this.staggerFill.width = Math.round(this.targetBarW * staggerPct);

    let nextShieldText = '';
    let nextShieldColor = this.lastBossShieldColor;
    if (snap.bossCounterActive) {
      nextShieldText = '★ COUNTER WINDOW! (+50% DMG)';
      nextShieldColor = '#ffd447';
    } else if ((snap.bossShieldHp ?? 0) > 0 || (snap.bossPylonsRemaining ?? 0) > 0) {
      const pylons = snap.bossPylonsRemaining ?? 0;
      const sh = Math.round(snap.bossShieldHp ?? 0);
      nextShieldText = isEn ? `🛡 SHIELD ${sh} · Pylons: ${pylons}` : `🛡 เกราะบอส ${sh} · เสา Pylon เหลือ: ${pylons}`;
      nextShieldColor = '#52cfff';
    } else if (isBoss && snap.bossPhase) {
      nextShieldText = `Phase ${snap.bossPhase}/3`;
      nextShieldColor = '#9ee7ff';
    }
    if (this.bossShieldText.text !== nextShieldText) this.bossShieldText.setText(nextShieldText);
    if (this.lastBossShieldColor !== nextShieldColor) {
      this.lastBossShieldColor = nextShieldColor;
      this.bossShieldText.setColor(nextShieldColor);
    }

    // 4. Wave + Timer
    const mins = Math.floor(snap.elapsedSec / 60)
      .toString()
      .padStart(2, '0');
    const secs = Math.floor(snap.elapsedSec % 60)
      .toString()
      .padStart(2, '0');
    const nextWaveText = `WAVE ${snap.stage}/${snap.totalStages}  |  ${isEn ? 'Mobs' : 'ศัตรู'}: ${snap.enemiesRemaining}  |  ⏱ ${mins}:${secs}`;
    if (this.waveText.text !== nextWaveText) this.waveText.setText(nextWaveText);

    if (this.fellowText) {
      const nextFellow = `AI: ${snap.fellowNames.join(' · ') || 'Solo'}`;
      if (this.fellowText.text !== nextFellow) this.fellowText.setText(nextFellow);
    }
    if (this.dashText) {
      const dc = snap.dashCharges ?? 2;
      const dm = snap.maxDashCharges ?? 2;
      const nextDash = `DASH ${'●'.repeat(dc)}${'○'.repeat(Math.max(0, dm - dc))}`;
      if (this.dashText.text !== nextDash) this.dashText.setText(nextDash);
    }
  }

  private renderBuffs(
    buffs: Array<{ statusId: string; remainingMs: number; polarity: 'buff' | 'debuff' }>,
    isEn: boolean,
  ): void {
    const shown = buffs.slice(0, 6);
    const sig =
      shown.map((b) => `${b.statusId}:${Math.max(1, Math.ceil(b.remainingMs / 1000))}:${b.polarity}`).join(',') +
      `|${isEn ? 'en' : 'th'}`;
    if (sig === this.lastBuffSig) return;
    this.lastBuffSig = sig;

    this.buffContainer.removeAll(true);
    shown.forEach((b, idx) => {
      const bx = idx * 60;
      const def = STATUS_MAP.get(b.statusId);
      const label = def
        ? (isEn ? def.nameEn : def.nameTh).slice(0, 5)
        : (b.statusId.split('.').pop()?.slice(0, 5) ?? 'FX');
      const sec = Math.max(1, Math.ceil(b.remainingMs / 1000));
      const stroke = b.polarity === 'buff' ? 0x4ce08a : 0xef4d65;
      const bg = this.scene.add.rectangle(bx, 0, 56, 22, 0x0d1b3e, 0.92).setOrigin(0).setStrokeStyle(1.5, stroke);
      const txt = createThaiText(this.scene, bx + 28, 11, `${label} ${sec}s`, {
        preset: 'caption',
        fontSize: '9px',
        color: b.polarity === 'buff' ? '#8ef8c8' : '#ff96a3',
      }).setOrigin(0.5);
      this.buffContainer.add([bg, txt]);
    });
  }

  destroy(): void {
    this.targetTrailTween?.stop();
    this.hpTrailTween?.stop();
    this.buffContainer?.removeAll(true);
    this.root.destroy(true);
  }
}
