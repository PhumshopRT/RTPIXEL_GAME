import Phaser from 'phaser';
import { eventBus, type MenuId } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale, t } from '../core/i18n';
import { createThaiText } from '../core/ThaiText';
import { achievementSystem } from '../systems/AchievementSystem';
import { skillTreeSystem } from '../systems/SkillTreeSystem';
import { createNineSlicePanel } from './Panel9Slice';
import {
  renderAchievementContent,
  renderBagContent,
  renderSkillTreeContent,
  type CatalogModalState,
} from './modals/CatalogModalsView';
import { renderCharacterGearContent, type CharacterModalState } from './modals/CharacterGearModalView';
import { makeModalButton, type ModalRenderContext } from './modals/ModalShared';
import { renderSettingsContent, type SettingsModalState } from './modals/SettingsModalView';
import { renderLearningContent, renderQuestContent, type LearningModalState } from './modals/StudyAndWorldModalsView';
import { renderWorldAtlasContent, type AtlasModalState } from './modals/WorldAtlasModalView';

/**
 * Orchestrates modular 9-slice modals hosted cleanly in UIScene (zoom = 1, 1280x720).
 * Individual tab views live in `src/ui/modals/` so each feature stays modular and readable.
 */
export class MenuModalRenderer {
  private readonly scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private readonly catalogState: CatalogModalState = {
    selectedSkillId: 'exp-tech-chart',
    selectedItemId: 'student-id',
    activeSkillTab: 'overview',
    skillPage: 0,
    achPage: 0,
    achTab: 'achievements',
  };
  private readonly characterState: CharacterModalState = {
    previewDir: 0,
  };
  private readonly learningState: LearningModalState = {
    selectedLessonId: 'lesson-patient-id',
    quizActive: false,
    quizQuestionIndex: 0,
    quizAnswers: [],
    quizResult: null,
  };
  private readonly settingsState: SettingsModalState = {
    resetConfirmStep: 0,
  };
  private readonly atlasState: AtlasModalState = {
    selectedZoneId: 'hospital',
  };
  private onCloseCallback: () => void;

  constructor(scene: Phaser.Scene, onClose: () => void) {
    this.scene = scene;
    this.onCloseCallback = onClose;
  }

  destroy(): void {
    if (this.container) {
      for (const ch of this.container.list) ch.removeAllListeners();
      this.container.destroy(true);
      this.container = undefined;
    }
  }

  renderMenu(menu: MenuId): void {
    this.destroy();
    const items: Phaser.GameObjects.GameObject[] = [];
    const isEn = getLocale() === 'en';

    const shade = this.scene.add.rectangle(640, 360, 1280, 720, 0x060c20, 0.75).setInteractive();
    shade.on('pointerdown', () => this.onCloseCallback());
    items.push(shade);

    const mx = 140;
    const my = 74;
    const mw = 1000;
    const mh = 576;
    const surfaceShield = this.scene.add.rectangle(mx, my, mw, mh, 0x000000, 0).setOrigin(0).setInteractive();
    items.push(surfaceShield, createNineSlicePanel(this.scene, mx, my, mw, mh, 'navy'));

    const totalAch = achievementSystem.getAll().length;
    const unlockedAch = gameStore.getProfile().achievements.length;
    const titleMap: Record<MenuId, string> = {
      bag: isEn ? 'Bag & Equipment Inventory' : 'กระเป๋าและอุปกรณ์ฝึกปฏิบัติ (Bag)',
      character: isEn ? 'Character Sheet · 10 Gear Slots & Paper-Doll' : 'ข้อมูลตัวละครและอุปกรณ์สวมใส่ 10 ช่อง (Key C)',
      skills: isEn
        ? `Skill Tree (${skillTreeSystem.getAllSkills().length} Nodes) · Available SP: ${gameStore.getProfile().skillPoints}`
        : `ผังทักษะนักรังสีเทคนิค (${skillTreeSystem.getAllSkills().length} สกิล) · แต้มคงเหลือ: ${gameStore.getProfile().skillPoints} SP`,
      achievement: isEn ? `Achievements (${unlockedAch} / ${totalAch})` : `ความสำเร็จ (${unlockedAch} / ${totalAch})`,
      learning: isEn ? 'Radiography Study & Quizzes' : 'คลังความรู้และแบบทดสอบรังสีเทคนิค (Learning)',
      quest: isEn ? 'Mission & Side Quest Log' : 'รายการภารกิจหลักและภารกิจเสริม (Quests)',
      map: isEn ? 'Hospital Atlas & Porter Network (Key M)' : 'แผนที่แผนกรังสีวิทยา & เครือข่าย Porter (Key M)',
      settings: isEn ? 'Game Settings & Save Management' : 'ตั้งค่าเกมและจัดการข้อมูลเซฟ (Settings)',
    };

    items.push(
      createThaiText(this.scene, mx + 28, my + 18, titleMap[menu], {
        preset: 'heading',
        fontSize: '19px',
        color: '#ffdb72',
      }),
    );

    const closeBtn = createNineSlicePanel(this.scene, mx + mw - 122, my + 12, 102, 44, {
      variant: 'gold',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        this.onCloseCallback();
      },
    });
    const closeLbl = createThaiText(this.scene, mx + mw - 71, my + 34, t('common.close'), {
      preset: 'hud',
      fontSize: '14px',
      color: '#19223d',
    }).setOrigin(0.5);
    items.push(closeBtn, closeLbl);

    const ctx: ModalRenderContext = {
      scene: this.scene,
      items,
      mx,
      my,
      mw,
      mh,
      makeBtn: (bx, by, bw, bh, lbl, variant, onPress, color) =>
        makeModalButton(this.scene, items, bx, by, bw, bh, lbl, variant, onPress, color),
      reRender: (nextMenu) => this.renderMenu(nextMenu),
      closeAll: () => this.onCloseCallback(),
    };

    if (menu === 'skills') renderSkillTreeContent(ctx, this.catalogState);
    else if (menu === 'bag') renderBagContent(ctx, this.catalogState);
    else if (menu === 'character') renderCharacterGearContent(ctx, this.characterState);
    else if (menu === 'achievement') renderAchievementContent(ctx, this.catalogState);
    else if (menu === 'learning') renderLearningContent(ctx, this.learningState);
    else if (menu === 'quest') renderQuestContent(ctx);
    else if (menu === 'map') renderWorldAtlasContent(ctx, this.atlasState);
    else if (menu === 'settings') renderSettingsContent(ctx, this.settingsState);

    this.container = this.scene.add.container(0, 0, items).setDepth(82);
  }
}
