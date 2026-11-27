import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { t } from '../core/i18n';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';

/** Main entry screen (1280x720) providing New Game, Continue, Settings, and TH/EN quick switch. */
export class TitleScene extends Phaser.Scene {
  private readonly bag = new SceneDisposalBag();

  constructor() {
    super('TitleScene');
  }

  create(): void {
    this.cameras.main.fadeIn(180, 10, 19, 48);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.bag.disposeAll();
    });

    // Stylized sky-to-navy backdrop matching the 16-bit palette
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x132757, 0x132757, 0x0b1533, 0x0b1533, 1);
    bg.fillRect(0, 0, 1280, 720);

    // Architectural card frame centered
    const panel = this.add.rectangle(640, 360, 760, 490, 0x132653, 0.96).setStrokeStyle(4, 0x8cc6ff);
    panel.setOrigin(0.5);
    this.add.rectangle(640, 360, 744, 474, 0x0f1f45, 0.4).setStrokeStyle(2, 0x35588f);

    // Trefoil emblem + main title
    const trefoil = this.add.circle(640, 178, 36, 0xffd056).setStrokeStyle(3, 0x142246);
    trefoil.setOrigin(0.5);
    this.add.circle(640, 178, 10, 0x142246);

    createThaiText(this, 640, 240, t('app.title'), {
      preset: 'heading',
      fontSize: '42px',
      color: '#ffd966',
      stroke: '#0b1430',
      strokeThickness: 6,
    }).setOrigin(0.5);

    createThaiText(this, 640, 286, t('app.subtitle'), {
      preset: 'heading',
      fontSize: '18px',
      color: '#7cd7ff',
    }).setOrigin(0.5);

    createThaiText(this, 640, 326, t('hud.first_mission_text'), {
      preset: 'body',
      fontSize: '16px',
      color: '#dbe8ff',
      wrapWidth: 620,
      align: 'center',
    }).setOrigin(0.5);

    const canContinue = gameStore.hasContinueSave();
    let confirmReset = false;

    const newBtn = this.createActionButton(640, 398, 280, 50, t('menu.new_game'), true, () => {
      eventBus.emit('audio:play', { cue: 'ui_click' });
      if (canContinue && !confirmReset) {
        confirmReset = true;
        newBtn.label.setText(t('menu.confirm_new_game'));
        return;
      }
      gameStore.resetSave();
      eventBus.emit('scene:navigate', { target: 'HospitalWorldScene' });
    });

    this.createActionButton(640, 462, 280, 48, t('menu.continue'), canContinue, () => {
      if (!canContinue) return;
      eventBus.emit('audio:play', { cue: 'ui_click' });
      eventBus.emit('scene:navigate', { target: 'HospitalWorldScene' });
    });

    const langLabel =
      gameStore.getProfile().settings.locale === 'th'
        ? `${t('menu.settings')} · ภาษา: ไทย`
        : `${t('menu.settings')} · EN`;
    this.createActionButton(640, 524, 280, 42, langLabel, true, () => {
      eventBus.emit('audio:play', { cue: 'ui_click' });
      const nextLocale = gameStore.getProfile().settings.locale === 'th' ? 'en' : 'th';
      gameStore.mutateProfile('settings', (draft) => {
        draft.settings.locale = nextLocale;
      });
      eventBus.emit('locale:changed', { locale: nextLocale });
      this.scene.restart();
    });

    createThaiText(this, 640, 684, t('app.safety_notice'), {
      preset: 'caption',
      fontSize: '12px',
      color: '#88a4d4',
    }).setOrigin(0.5);

    // Keyboard accessibility: Enter starts/continues, Up/Down cycles quick focus feedback
    const kb = this.input.keyboard;
    if (kb) {
      const onEnter = () => eventBus.emit('scene:navigate', { target: 'HospitalWorldScene' });
      const onTabOrLang = () => {
        const nextLocale = gameStore.getProfile().settings.locale === 'th' ? 'en' : 'th';
        gameStore.mutateProfile('settings', (d) => {
          d.settings.locale = nextLocale;
        });
        eventBus.emit('locale:changed', { locale: nextLocale });
        this.scene.restart();
      };
      kb.on('keydown-ENTER', onEnter);
      kb.on('keydown-TAB', onTabOrLang);
      this.bag.trackCleanup(() => {
        kb.off('keydown-ENTER', onEnter);
        kb.off('keydown-TAB', onTabOrLang);
      });
    }
  }

  private createActionButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    enabled: boolean,
    onClick: () => void,
  ): { rect: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text } {
    const fill = enabled ? (y < 420 ? 0xf5b841 : 0x1f4987) : 0x1a2848;
    const stroke = enabled ? (y < 420 ? 0xffe48c : 0x7fc4ff) : 0x455880;
    const textColor = enabled ? (y < 420 ? '#18223d' : '#ffffff') : '#6e81a6';

    const rect = this.add.rectangle(x, y, w, h, fill).setStrokeStyle(3, stroke);
    const txt = createThaiText(this, x, y, label, {
      preset: 'hud',
      fontSize: '16px',
      color: textColor,
    }).setOrigin(0.5);

    if (enabled) {
      rect.setInteractive({ useHandCursor: true });
      rect.on('pointerover', () => rect.setFillStyle(y < 420 ? 0xffcb5c : 0x2a61b0));
      rect.on('pointerout', () => rect.setFillStyle(fill));
      rect.on('pointerdown', onClick);
      this.bag.trackCleanup(() => rect.removeAllListeners());
    } else {
      txt.setAlpha(0.75);
    }
    return { rect, label: txt };
  }
}
