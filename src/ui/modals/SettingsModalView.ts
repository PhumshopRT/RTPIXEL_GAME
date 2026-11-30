import { eventBus } from '../../core/EventBus';
import { gameStore } from '../../core/GameStore';
import { t } from '../../core/i18n';
import { createThaiText } from '../../core/ThaiText';
import type { ModalRenderContext } from './ModalShared';

export interface SettingsModalState {
  resetConfirmStep: number;
}

export function renderSettingsContent(ctx: ModalRenderContext, state: SettingsModalState): void {
  const { scene, items, mx, my, makeBtn, reRender, closeAll } = ctx;
  const s = gameStore.getProfile().settings;
  const isEn = s.locale === 'en';

  const row = (ry: number, label: string) => {
    items.push(createThaiText(scene, mx + 40, ry + 14, label, { preset: 'hud', fontSize: '14px', color: '#eaf3ff' }));
  };

  row(my + 86, `${isEn ? 'BGM Volume' : 'เสียงดนตรีพื้นหลัง (BGM)'}: ${Math.round(s.bgmVolume * 100)}%`);
  makeBtn(mx + 420, my + 82, 56, 44, '−', 'navy', () => {
    gameStore.mutateProfile('settings', (d) => {
      d.settings.bgmVolume = Math.max(0, Math.round((d.settings.bgmVolume - 0.1) * 10) / 10);
    });
    reRender('settings');
  });
  makeBtn(mx + 486, my + 82, 56, 44, '+', 'navy', () => {
    gameStore.mutateProfile('settings', (d) => {
      d.settings.bgmVolume = Math.min(1, Math.round((d.settings.bgmVolume + 0.1) * 10) / 10);
    });
    reRender('settings');
  });

  row(my + 142, `${isEn ? 'SFX Volume' : 'เสียงเอฟเฟกต์ (SFX)'}: ${Math.round(s.sfxVolume * 100)}%`);
  makeBtn(mx + 420, my + 138, 56, 44, '−', 'navy', () => {
    gameStore.mutateProfile('settings', (d) => {
      d.settings.sfxVolume = Math.max(0, Math.round((d.settings.sfxVolume - 0.1) * 10) / 10);
    });
    reRender('settings');
  });
  makeBtn(mx + 486, my + 138, 56, 44, '+', 'navy', () => {
    gameStore.mutateProfile('settings', (d) => {
      d.settings.sfxVolume = Math.min(1, Math.round((d.settings.sfxVolume + 0.1) * 10) / 10);
    });
    reRender('settings');
  });

  row(my + 198, isEn ? 'Display Language:' : 'ภาษาแสดงผล (Language):');
  makeBtn(mx + 420, my + 194, 100, 44, 'ภาษาไทย', s.locale === 'th' ? 'gold' : 'navy', () => {
    gameStore.mutateProfile('settings', (d) => {
      d.settings.locale = 'th';
    });
    eventBus.emit('locale:changed', { locale: 'th' });
    reRender('settings');
  });
  makeBtn(mx + 530, my + 194, 100, 44, 'English', s.locale === 'en' ? 'gold' : 'navy', () => {
    gameStore.mutateProfile('settings', (d) => {
      d.settings.locale = 'en';
    });
    eventBus.emit('locale:changed', { locale: 'en' });
    reRender('settings');
  });

  makeBtn(
    mx + 648,
    my + 194,
    286,
    44,
    isEn ? '⚡ Boost to Lv.12 (Crypt)' : '⚡ เสก Lv.12 (ลงดันเจี้ยนเลย)',
    'gold',
    () => {
      gameStore.mutateProfile('settings', (d) => {
        if (d.xp < 5300) {
          d.xp = 5300;
        }
        for (const sid of ['pc-calm-breath', 'common-swift-scrubs', 'com-alara-ethos']) {
          if (!d.unlockedSkills.includes(sid)) d.unlockedSkills.push(sid);
        }
        if (!d.hotbarSlots[0]) d.hotbarSlots[0] = 'pc-calm-breath';
        if (!d.hotbarSlots[1]) d.hotbarSlots[1] = 'common-swift-scrubs';
        if (!d.hotbarSlots[2]) d.hotbarSlots[2] = 'com-alara-ethos';
        for (const z of ['zone_garden', 'zone_guild_hall']) {
          if (!d.unlockedZones.includes(z)) d.unlockedZones.push(z);
        }
      });
      eventBus.emit('audio:play', { cue: 'level_up' });
      eventBus.emit('toast:show', {
        message: isEn
          ? 'Boosted to Lv.12 with starter Hotbar skills — Scatter Crypt unlocked!'
          : 'เสก Lv.12 พร้อมสกิล Hotbar เรียบร้อย! เข้าดันเจี้ยน Scatter Crypt ได้เลย',
        tone: 'success',
      });
      reRender('settings');
    },
  );

  row(my + 254, isEn ? 'Dialogue Text Speed:' : 'ความเร็วข้อความสนทนา:');
  (['normal', 'fast', 'instant'] as const).forEach((spd, idx) => {
    makeBtn(mx + 420 + idx * 96, my + 250, 88, 44, spd.toUpperCase(), s.textSpeed === spd ? 'gold' : 'navy', () => {
      gameStore.mutateProfile('settings', (d) => {
        d.settings.textSpeed = spd;
      });
      reRender('settings');
    });
  });

  row(my + 310, isEn ? 'Clinical Hints Overlay:' : 'แสดงคำใบ้ Tip! ระหว่างฝึก:');
  makeBtn(mx + 420, my + 306, 100, 44, s.showHints ? 'ON' : 'OFF', s.showHints ? 'gold' : 'navy', () => {
    gameStore.mutateProfile('settings', (d) => {
      d.settings.showHints = !d.settings.showHints;
    });
    reRender('settings');
  });

  items.push(
    createThaiText(scene, mx + 540, my + 320, t('settings.font_scale'), {
      preset: 'hud',
      fontSize: '13px',
      color: '#eaf3ff',
    }),
  );
  makeBtn(mx + 740, my + 306, 92, 44, t('settings.font_normal'), s.fontScale === 'normal' ? 'gold' : 'navy', () => {
    gameStore.mutateProfile('settings', (d) => {
      d.settings.fontScale = 'normal';
    });
    eventBus.emit('locale:changed', { locale: s.locale });
    reRender('settings');
  });
  makeBtn(mx + 842, my + 306, 92, 44, t('settings.font_large'), s.fontScale === 'large' ? 'gold' : 'navy', () => {
    gameStore.mutateProfile('settings', (d) => {
      d.settings.fontScale = 'large';
    });
    eventBus.emit('locale:changed', { locale: s.locale });
    reRender('settings');
  });

  items.push(
    createThaiText(
      scene,
      mx + 40,
      my + 372,
      isEn
        ? 'Controls: WASD / Arrows Move · E / Space / Enter Interact · B Bag · K Skills · U Achievement · L Learning · M Map · J Quests · Esc Close/Settings'
        : 'ปุ่มควบคุม: WASD/ลูกศร เดิน · E/Space/Enter โต้ตอบ · B กระเป๋า · K สกิล · U ความสำเร็จ · L บทเรียน · M แผนที่ · J ภารกิจ · Esc ปิด/ตั้งค่า',
      { preset: 'body', fontSize: '12px', color: '#b8d4ff', wrapWidth: 900 },
    ),
  );

  items.push(
    createThaiText(scene, mx + 540, my + 452, t('settings.reduced_motion'), {
      preset: 'hud',
      fontSize: '13px',
      color: '#eaf3ff',
    }),
  );
  makeBtn(mx + 740, my + 440, 120, 44, s.reducedMotion ? 'ON (WCAG)' : 'OFF', s.reducedMotion ? 'gold' : 'navy', () => {
    gameStore.mutateProfile('settings', (d) => {
      d.settings.reducedMotion = !d.settings.reducedMotion;
    });
    reRender('settings');
  });

  const resetLabel =
    state.resetConfirmStep === 0
      ? t('settings.reset_save')
      : state.resetConfirmStep === 1
        ? t('settings.reset_confirm_2')
        : 'OK';

  makeBtn(
    mx + 40,
    my + 440,
    360,
    48,
    resetLabel,
    state.resetConfirmStep === 1 ? 'gold' : 'navy',
    () => {
      if (state.resetConfirmStep === 0) {
        state.resetConfirmStep = 1;
        reRender('settings');
      } else {
        state.resetConfirmStep = 0;
        gameStore.resetSave();
        closeAll();
        eventBus.emit('scene:navigate', { target: 'TitleScene' });
        eventBus.emit('toast:show', { message: isEn ? 'Save reset to fresh game.' : 'รีเซ็ตข้อมูลเซฟเรียบร้อยแล้ว' });
      }
    },
    state.resetConfirmStep === 1 ? '#19223d' : '#ff8e9b',
  );
}
