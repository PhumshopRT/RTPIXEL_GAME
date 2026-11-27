import Phaser from 'phaser';
import { eventBus, type DialoguePayload } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { t } from '../core/i18n';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import { dialogueSystem } from '../systems/DialogueSystem';
import { createNineSlicePanel } from './Panel9Slice';

/**
 * Bottom-right RPG dialogue panel matching REF-HOSPITAL (821,589 - 1262,702)
 * with overlapping character portrait halo, typewriter reveal, blinking advance arrow,
 * and clickable choice pills.
 */
export class DialogueBox {
  private readonly scene: Phaser.Scene;
  private readonly bag: SceneDisposalBag;
  private readonly container: Phaser.GameObjects.Container;
  private readonly portraitHalo: Phaser.GameObjects.Arc;
  private readonly portraitImg: Phaser.GameObjects.Image;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly bodyText: Phaser.GameObjects.Text;
  private readonly nextArrow: Phaser.GameObjects.Text;
  private readonly choiceGroup: Phaser.GameObjects.Container;

  private fullText = '';
  private charIndex = 0;
  private isTyping = false;
  private isModalDialogue = false;
  private lastOpenedAtMs = 0;
  private typeTimer: Phaser.Time.TimerEvent | null = null;
  private choices: Array<{ id: string; label: string }> = [];

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag) {
    this.scene = scene;
    this.bag = bag;
    this.container = scene.add.container(0, 0).setDepth(45);

    const panel = createNineSlicePanel(scene, 821, 589, 441, 113, {
      variant: 'navy',
      onClick: () => this.onAdvancePressed(),
    });
    bag.trackCleanup(() => panel.destroy());

    // Portrait frame protruding smoothly above top-left corner matching REF-HOSPITAL
    this.portraitHalo = scene.add.circle(874, 636, 48, 0x4cc9ff, 0.28);
    const portKey = scene.textures.exists('portraits-cast') ? 'portraits-cast' : 'portrait-student';
    const portFrame = scene.textures.exists('portraits-cast') ? 'nurse-smile' : undefined;
    this.portraitImg = scene.add.image(874, 634, portKey, portFrame).setDisplaySize(96, 96).setOrigin(0.5);

    this.titleText = createThaiText(scene, 932, 598, t('hud.welcome_title'), {
      preset: 'hud',
      fontSize: '15px',
      color: '#ffdf78',
    });

    this.bodyText = createThaiText(scene, 932, 624, t('hud.welcome_body'), {
      preset: 'body',
      fontSize: '14px',
      color: '#eef5ff',
      wrapWidth: 312,
    });

    this.nextArrow = createThaiText(scene, 1244, 686, '▼', {
      preset: 'badge',
      fontSize: '13px',
      color: '#ffffff',
    }).setOrigin(0.5);

    const arrowTween = scene.tweens.add({
      targets: this.nextArrow,
      y: 691,
      duration: 420,
      yoyo: true,
      repeat: -1,
    });
    bag.trackTween(arrowTween);

    this.choiceGroup = scene.add.container(0, 0);
    this.container.add([
      panel,
      this.portraitHalo,
      this.portraitImg,
      this.titleText,
      this.bodyText,
      this.nextArrow,
      this.choiceGroup,
    ]);

    bag.trackCleanup(eventBus.on('dialogue:open', (payload) => this.showPayload(payload)));
    bag.trackCleanup(eventBus.on('dialogue:close', () => this.showIdleGreeting()));
    bag.trackCleanup(
      eventBus.on('locale:changed', () => {
        if (!this.isModalDialogue) this.showIdleGreeting();
      }),
    );
    bag.trackCleanup(
      eventBus.on('player:interact-trigger', () => {
        if (this.isModalDialogue && !gameStore.getActiveMenu()) this.onAdvancePressed();
      }),
    );
  }

  showIdleGreeting(): void {
    this.isModalDialogue = false;
    this.clearTyping();
    this.clearChoices();
    this.setPortrait('nurse', 'smile');
    this.titleText.setText(t('hud.welcome_title'));
    this.bodyText.setText(t('hud.welcome_body'));
    this.nextArrow.setVisible(true);
  }

  private showPayload(payload: DialoguePayload): void {
    this.isModalDialogue = true;
    this.lastOpenedAtMs = Date.now();
    this.clearTyping();
    this.clearChoices();
    this.setPortrait(payload.portraitKey, payload.expression);
    this.titleText.setText(payload.title || payload.speakerName);

    this.fullText = payload.text;
    this.choices = payload.choices ?? [];

    const speed = gameStore.getProfile().settings.textSpeed;
    if (speed === 'instant') {
      this.charIndex = this.fullText.length;
      this.bodyText.setText(this.fullText);
      this.isTyping = false;
      this.renderChoices();
      return;
    }

    const delayMs = speed === 'fast' ? 12 : 24;
    this.charIndex = 0;
    this.isTyping = true;
    this.bodyText.setText('');

    this.typeTimer = this.scene.time.addEvent({
      delay: delayMs,
      repeat: Math.max(0, this.fullText.length - 1),
      callback: () => {
        if (!this.bodyText.active) return;
        this.charIndex++;
        this.bodyText.setText(this.fullText.slice(0, this.charIndex));
        if (this.charIndex % 4 === 0) {
          eventBus.emit('audio:play', { cue: 'dialogue_tick' });
        }
        if (this.charIndex >= this.fullText.length) {
          this.isTyping = false;
          this.renderChoices();
        }
      },
    });
    this.bag.trackTimer(this.typeTimer);
  }

  onAdvancePressed(): void {
    if (!this.isModalDialogue) return;
    if (Date.now() - this.lastOpenedAtMs < 80) return;
    if (this.isTyping) {
      this.clearTyping();
      this.isTyping = false;
      this.charIndex = this.fullText.length;
      this.bodyText.setText(this.fullText);
      this.renderChoices();
      return;
    }
    if (this.choices.length <= 1) {
      eventBus.emit('audio:play', { cue: 'ui_click' });
      dialogueSystem.advanceDefault();
    }
  }

  private renderChoices(): void {
    this.clearChoices();
    this.choices.forEach((choice, idx) => {
      const btnW = 356;
      const btnH = 38;
      const bx = 900;
      const by = 540 - idx * 46;
      const bg = createNineSlicePanel(this.scene, bx, by, btnW, btnH, {
        variant: idx === 0 ? 'gold' : 'navy',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          dialogueSystem.selectChoice(choice.id);
        },
      });
      const label = createThaiText(this.scene, bx + btnW / 2, by + btnH / 2, choice.label, {
        preset: 'hud',
        fontSize: '14px',
        color: idx === 0 ? '#18223d' : '#ffffff',
      }).setOrigin(0.5);
      this.choiceGroup.add([bg, label]);
    });
  }

  private clearChoices(): void {
    for (const child of this.choiceGroup.list) {
      child.removeAllListeners();
    }
    this.choiceGroup.removeAll(true);
  }

  private clearTyping(): void {
    if (this.typeTimer) {
      this.typeTimer.remove(false);
      this.typeTimer = null;
    }
  }

  private setPortrait(role: string, expr: 'neutral' | 'smile' | 'talk' | 'concern'): void {
    if (this.scene.textures.exists('portraits-cast')) {
      const key = `${role}-${expr}`;
      const tex = this.scene.textures.get('portraits-cast');
      if (tex.has(key)) {
        this.portraitImg.setTexture('portraits-cast', key);
        return;
      }
    }
    if (this.scene.textures.exists('portrait-student')) {
      this.portraitImg.setTexture('portrait-student');
    }
  }
}
