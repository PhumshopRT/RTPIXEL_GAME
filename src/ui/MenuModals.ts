import Phaser from 'phaser';
import { eventBus, type MenuId } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale, t } from '../core/i18n';
import { createThaiText } from '../core/ThaiText';
import itemsData from '../data/items.json';
import { achievementSystem } from '../systems/AchievementSystem';
import { lessonSystem } from '../systems/LessonSystem';
import { questSystem } from '../systems/QuestSystem';
import { skillTreeSystem, type SkillNodeDef } from '../systems/SkillTreeSystem';
import { createNineSlicePanel } from './Panel9Slice';

interface ItemDef {
  id: string;
  nameTh: string;
  nameEn: string;
  category: string;
  descriptionTh: string;
  descriptionEn: string;
  iconKey: string;
}

const ITEMS = itemsData as ItemDef[];

const BRANCH_META: Array<{ id: SkillNodeDef['branch']; labelTh: string; labelEn: string }> = [
  { id: 'patient_care', labelTh: 'การดูแลผู้ป่วย', labelEn: 'Patient Care' },
  { id: 'positioning', labelTh: 'จัดท่าทางรังสี', labelEn: 'Positioning' },
  { id: 'exposure_physics', labelTh: 'ฟิสิกส์การถ่ายภาพ', labelEn: 'Exposure Physics' },
  { id: 'radiation_protection', labelTh: 'ป้องกันรังสี ALARA', labelEn: 'Protection & ALARA' },
];

/**
 * Modular interactive 9-slice modals hosted cleanly in UIScene (zoom = 1, 1280x720).
 * Covers Skill Tree DAG, Bag inventory, Achievements (10), Learning lessons & quizzes (5),
 * Quests log, Campus Map, and Settings with 2-step Save Reset & BGM/SFX/Locale switches.
 */
export class MenuModalRenderer {
  private readonly scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private selectedSkillId: string = 'exp-tech-chart';
  private selectedItemId: string = 'student-id';
  private selectedLessonId: string = 'lesson-patient-id';
  private quizActive = false;
  private quizQuestionIndex = 0;
  private quizAnswers: number[] = [];
  private quizResult: ReturnType<typeof lessonSystem.submitQuiz> | null = null;
  private resetConfirmStep = 0;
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
    // Absorb pointer clicks inside the modal body so clicking empty panel space never triggers outer shade close
    const surfaceShield = this.scene.add.rectangle(mx, my, mw, mh, 0x000000, 0).setOrigin(0).setInteractive();
    items.push(surfaceShield);
    const frame = createNineSlicePanel(this.scene, mx, my, mw, mh, 'navy');
    items.push(frame);

    const titleMap: Record<MenuId, string> = {
      bag: isEn ? 'Bag & Equipment Inventory' : 'กระเป๋าและอุปกรณ์ฝึกปฏิบัติ (Bag)',
      skills: isEn
        ? `Skill Tree · Available SP: ${gameStore.getProfile().skillPoints}`
        : `ผังทักษะนักรังสีเทคนิค (Skill Tree) · แต้มคงเหลือ: ${gameStore.getProfile().skillPoints} SP`,
      achievement: isEn
        ? `Achievements (${gameStore.getProfile().achievements.length} / 10)`
        : `ความสำเร็จ (${gameStore.getProfile().achievements.length} / 10)`,
      learning: isEn ? 'Radiography Study & Quizzes' : 'คลังความรู้และแบบทดสอบรังสีเทคนิค (Learning)',
      quest: isEn ? 'Mission & Side Quest Log' : 'รายการภารกิจหลักและภารกิจเสริม (Quests)',
      map: isEn ? 'Hospital Campus Directory' : 'แผนที่แผนกรังสีวิทยา (Hospital Campus Map)',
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

    const makeBtn = (
      bx: number,
      by: number,
      bw: number,
      bh: number,
      label: string,
      variant: 'navy' | 'gold',
      onPress: () => void,
      textColor?: string,
    ) => {
      const panel = createNineSlicePanel(this.scene, bx, by, bw, bh, {
        variant,
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          onPress();
        },
      });
      const lbl = createThaiText(this.scene, bx + bw / 2, by + bh / 2, label, {
        preset: 'hud',
        fontSize: '12px',
        color: textColor ?? (variant === 'gold' ? '#19223d' : '#edf5ff'),
        wrapWidth: bw - 14,
        align: 'center',
      }).setOrigin(0.5);
      items.push(panel, lbl);
    };

    if (menu === 'skills') {
      this.renderSkillTreeContent(items, mx, my, mw, mh, makeBtn);
    } else if (menu === 'bag') {
      this.renderBagContent(items, mx, my, mw, mh, makeBtn);
    } else if (menu === 'achievement') {
      this.renderAchievementContent(items, mx, my, mw);
    } else if (menu === 'learning') {
      this.renderLearningContent(items, mx, my, mw, mh, makeBtn);
    } else if (menu === 'quest') {
      this.renderQuestContent(items, mx, my, mw);
    } else if (menu === 'map') {
      this.renderMapContent(items, mx, my, mw);
    } else if (menu === 'settings') {
      this.renderSettingsContent(items, mx, my, mw, makeBtn);
    }

    this.container = this.scene.add.container(0, 0, items).setDepth(82);
  }

  private renderSkillTreeContent(
    items: Phaser.GameObjects.GameObject[],
    mx: number,
    my: number,
    _mw: number,
    mh: number,
    makeBtn: (bx: number, by: number, bw: number, bh: number, l: string, v: 'navy' | 'gold', fn: () => void, c?: string) => void,
  ): void {
    const profile = gameStore.getProfile();
    const isEn = getLocale() === 'en';
    const allSkills = skillTreeSystem.getAllSkills();

    // Draw connecting DAG lines FIRST beneath nodes!
    const lineG = this.scene.add.graphics();
    items.push(lineG);

    const posOf = (s: SkillNodeDef) => {
      const colIdx = BRANCH_META.findIndex((b) => b.id === s.branch);
      const nx = mx + 52 + colIdx * 164;
      const ny = my + 118 + (s.tier - 1) * 84;
      return { nx, ny };
    };

    for (const s of allSkills) {
      const { nx, ny } = posOf(s);
      for (const preId of s.prereqs) {
        const pre = skillTreeSystem.getSkill(preId);
        if (!pre) continue;
        const { nx: px, ny: py } = posOf(pre);
        const unlockedBoth = profile.unlockedSkills.includes(s.id) && profile.unlockedSkills.includes(pre.id);
        const prereqReady = profile.unlockedSkills.includes(pre.id);
        lineG.lineStyle(4, unlockedBoth ? 0xffcf56 : prereqReady ? 0x58c7ff : 0x3a4d78, 0.95);
        lineG.lineBetween(px + 66, py + 50, nx + 66, ny + 4);
      }
    }

    // Column branch headers
    BRANCH_META.forEach((b, idx) => {
      items.push(
        createThaiText(this.scene, mx + 52 + idx * 164 + 66, my + 82, isEn ? b.labelEn : b.labelTh, {
          preset: 'hud',
          fontSize: '12px',
          color: '#7dd7ff',
          align: 'center',
        }).setOrigin(0.5),
      );
    });

    // Interactive Skill Nodes (132 x 52 >= 44px touch height)
    for (const s of allSkills) {
      const { nx, ny } = posOf(s);
      const learned = profile.unlockedSkills.includes(s.id);
      const check = skillTreeSystem.canLearn(s.id, profile);
      const selected = this.selectedSkillId === s.id;

      const nodeBg = createNineSlicePanel(this.scene, nx, ny, 132, 52, {
        variant: learned ? 'gold' : 'navy',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          this.selectedSkillId = s.id;
          this.renderMenu('skills');
        },
      });
      items.push(nodeBg);

      if (selected) {
        const ring = this.scene.add.rectangle(nx + 66, ny + 26, 138, 58).setStrokeStyle(3, 0xffffff, 0.95);
        items.push(ring);
      }

      const tag = learned ? '✔' : check.ok ? `${s.cost} SP` : `T${s.tier}`;
      const col = learned ? '#18223d' : check.ok ? '#8ef8b2' : '#94abd1';
      items.push(
        createThaiText(this.scene, nx + 66, ny + 18, isEn ? s.nameEn : s.nameTh, {
          preset: 'caption',
          fontSize: '11px',
          color: learned ? '#18223d' : '#eef5ff',
          wrapWidth: 120,
          align: 'center',
        }).setOrigin(0.5),
      );
      items.push(
        createThaiText(this.scene, nx + 66, ny + 40, tag, {
          preset: 'badge',
          fontSize: '10px',
          color: col,
        }).setOrigin(0.5),
      );
    }

    // Right-hand Inspector & Unlock Confirmation Card
    const ix = mx + 716;
    const iy = my + 82;
    items.push(createNineSlicePanel(this.scene, ix, iy, 260, mh - 112, 'navy'));

    const sel = skillTreeSystem.getSkill(this.selectedSkillId) ?? allSkills[0];
    const selLearned = profile.unlockedSkills.includes(sel.id);
    const selCan = skillTreeSystem.canLearn(sel.id, profile);
    const prereqNames =
      sel.prereqs.map((pid) => (isEn ? skillTreeSystem.getSkill(pid)?.nameEn : skillTreeSystem.getSkill(pid)?.nameTh) ?? pid).join(', ') ||
      (isEn ? 'None (Tier 1)' : 'ไม่มี (ทักษะขั้นต้น)');

    items.push(
      createThaiText(this.scene, ix + 18, iy + 18, isEn ? sel.nameEn : sel.nameTh, {
        preset: 'hud',
        fontSize: '15px',
        color: '#ffdb72',
        wrapWidth: 224,
      }),
    );
    items.push(
      createThaiText(
        this.scene,
        ix + 18,
        iy + 64,
        `${isEn ? sel.descEn : sel.descTh}\n\n• Tier ${sel.tier} · Cost: ${sel.cost} SP\n• เงื่อนไขก่อนหน้า: ${prereqNames}\n\nหมายเหตุ (SIM): ทักษะช่วยอำนวยความสะดวกและวิเคราะห์ผล ไม่เปลี่ยนกฎฟิสิกส์มาตรฐาน`,
        { preset: 'body', fontSize: '12px', color: '#e5f1ff', wrapWidth: 224, lineSpacing: 4 },
      ),
    );

    if (selLearned) {
      items.push(
        createThaiText(this.scene, ix + 130, iy + 324, isEn ? '✔ LEARNED' : '✔ ปลดล็อกใช้งานแล้ว', {
          preset: 'hud',
          fontSize: '14px',
          color: '#52eb94',
        }).setOrigin(0.5),
      );
    } else if (selCan.ok) {
      makeBtn(
        ix + 24,
        iy + 302,
        212,
        46,
        isEn ? `Unlock (${sel.cost} SP)` : `ยืนยันปลดล็อก (${sel.cost} SP)`,
        'gold',
        () => {
          skillTreeSystem.learnSkill(sel.id);
          this.renderMenu('skills');
        },
      );
    } else {
      const msg =
        selCan.reason === 'missing_prereq'
          ? isEn
            ? 'Requires Prerequisite Skill'
            : 'ต้องปลดล็อกทักษะก่อนหน้า'
          : isEn
            ? `Need ${sel.cost} SP (Earn EXP via X-Ray)`
            : `ต้องการ ${sel.cost} SP (เก็บจากเลเวลอัป)`;
      items.push(
        createThaiText(this.scene, ix + 130, iy + 324, msg, {
          preset: 'caption',
          fontSize: '12px',
          color: '#ff96a3',
          wrapWidth: 220,
          align: 'center',
        }).setOrigin(0.5),
      );
    }

    if (profile.unlockedSkills.length > 0) {
      makeBtn(
        ix + 24,
        iy + 372,
        212,
        46,
        isEn ? 'Respec All (100 Coins)' : 'รีเซ็ตสกิลทั้งหมด (100 เหรียญ)',
        'navy',
        () => {
          if (skillTreeSystem.respecSkills(100)) {
            eventBus.emit('toast:show', { message: isEn ? 'Skills refunded!' : 'คืนแต้ม SP ทั้งหมดแล้ว!' });
            this.renderMenu('skills');
          } else {
            eventBus.emit('toast:show', { message: isEn ? 'Need 100 Coins!' : 'เหรียญไม่พอ 100 เหรียญ' });
          }
        },
        '#ffd97a',
      );
    }
  }

  private renderBagContent(
    items: Phaser.GameObjects.GameObject[],
    mx: number,
    my: number,
    _mw: number,
    mh: number,
    makeBtn: (bx: number, by: number, bw: number, bh: number, l: string, v: 'navy' | 'gold', fn: () => void, c?: string) => void,
  ): void {
    const profile = gameStore.getProfile();
    const isEn = getLocale() === 'en';
    const ownedIds = ITEMS.filter((it) => (profile.inventory[it.id] ?? 0) > 0);
    if (ownedIds.length > 0 && !ownedIds.some((i) => i.id === this.selectedItemId)) {
      this.selectedItemId = ownedIds[0].id;
    }

    if (ownedIds.length === 0) {
      items.push(
        createThaiText(this.scene, mx + 36, my + 110, isEn ? 'Bag is empty.' : 'ยังไม่มีไอเทมในกระเป๋า', {
          preset: 'body',
          fontSize: '14px',
        }),
      );
      return;
    }

    ownedIds.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = mx + 34 + col * 290;
      const by = my + 84 + row * 72;
      const qty = profile.inventory[item.id] ?? 0;
      const sel = item.id === this.selectedItemId;
      makeBtn(
        bx,
        by,
        274,
        58,
        `${isEn ? item.nameEn : item.nameTh}  ×${qty}`,
        sel ? 'gold' : 'navy',
        () => {
          this.selectedItemId = item.id;
          this.renderMenu('bag');
        },
      );
    });

    const active = ITEMS.find((i) => i.id === this.selectedItemId) ?? ownedIds[0];
    items.push(createNineSlicePanel(this.scene, mx + 634, my + 84, 336, mh - 120, 'navy'));
    items.push(
      createThaiText(this.scene, mx + 654, my + 106, isEn ? active.nameEn : active.nameTh, {
        preset: 'hud',
        fontSize: '16px',
        color: '#ffdb72',
        wrapWidth: 296,
      }),
    );
    items.push(
      createThaiText(
        this.scene,
        mx + 654,
        my + 162,
        `ประเภท: ${active.category.toUpperCase()}\nจำนวนในกระเป๋า: ${profile.inventory[active.id] ?? 0}\n\n${isEn ? active.descriptionEn : active.descriptionTh}`,
        { preset: 'body', fontSize: '13px', color: '#e6f1ff', wrapWidth: 296, lineSpacing: 6 },
      ),
    );
  }

  private renderAchievementContent(items: Phaser.GameObjects.GameObject[], mx: number, my: number, _mw: number): void {
    const isEn = getLocale() === 'en';
    const all = achievementSystem.getAll();
    all.forEach((ach, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const ax = mx + 32 + col * 474;
      const ay = my + 82 + row * 94;
      const unlocked = achievementSystem.isUnlocked(ach.id);
      items.push(createNineSlicePanel(this.scene, ax, ay, 458, 82, unlocked ? 'gold' : 'navy'));
      items.push(
        createThaiText(
          this.scene,
          ax + 16,
          ay + 12,
          `${unlocked ? '🏆 [✔]' : '🔒 [  ]'} ${isEn ? ach.titleEn : ach.titleTh}`,
          {
            preset: 'hud',
            fontSize: '13px',
            color: unlocked ? '#19223d' : '#ffdb72',
            wrapWidth: 424,
          },
        ),
      );
      items.push(
        createThaiText(
          this.scene,
          ax + 16,
          ay + 38,
          `${isEn ? ach.descEn : ach.descTh}  (+${ach.rewardXp} EXP / +${ach.rewardCoins} 🪙)`,
          {
            preset: 'body',
            fontSize: '11px',
            color: unlocked ? '#243056' : '#d6e7ff',
            wrapWidth: 424,
          },
        ),
      );
    });
  }

  private renderLearningContent(
    items: Phaser.GameObjects.GameObject[],
    mx: number,
    my: number,
    _mw: number,
    mh: number,
    makeBtn: (bx: number, by: number, bw: number, bh: number, l: string, v: 'navy' | 'gold', fn: () => void, c?: string) => void,
  ): void {
    const isEn = getLocale() === 'en';
    const lessons = lessonSystem.getAllLessons();

    // Left Lesson list (5 buttons)
    lessons.forEach((lesson, idx) => {
      const ly = my + 82 + idx * 82;
      const unlocked = lessonSystem.isUnlocked(lesson);
      const completed = lessonSystem.isCompleted(lesson.id);
      const selected = lesson.id === this.selectedLessonId;
      const prefix = !unlocked ? '🔒 ' : completed ? '✔ ' : `${lesson.order}. `;
      makeBtn(
        mx + 30,
        ly,
        320,
        68,
        `${prefix}${isEn ? lesson.titleEn : lesson.titleTh}`,
        selected ? 'gold' : 'navy',
        () => {
          this.selectedLessonId = lesson.id;
          this.quizActive = false;
          this.quizResult = null;
          this.renderMenu('learning');
        },
        selected ? '#19223d' : unlocked ? '#edf5ff' : '#8598bf',
      );
    });

    const lesson = lessonSystem.getLesson(this.selectedLessonId) ?? lessons[0];
    const unlocked = lessonSystem.isUnlocked(lesson);
    const rx = mx + 368;
    const ry = my + 82;
    const rw = 598;
    items.push(createNineSlicePanel(this.scene, rx, ry, rw, mh - 114, 'navy'));

    items.push(
      createThaiText(this.scene, rx + 20, ry + 18, isEn ? lesson.titleEn : lesson.titleTh, {
        preset: 'hud',
        fontSize: '15px',
        color: '#ffdb72',
        wrapWidth: rw - 40,
      }),
    );

    if (!unlocked) {
      items.push(
        createThaiText(
          this.scene,
          rx + 20,
          ry + 90,
          isEn
            ? `Unlock by completing quest: ${lesson.unlockRequirement}`
            : `ปลดล็อกบทเรียนนี้เมื่อทำภารกิจ (${lesson.unlockRequirement}) สำเร็จ`,
          { preset: 'body', fontSize: '14px', color: '#ff96a3', wrapWidth: rw - 40 },
        ),
      );
      return;
    }

    if (!this.quizActive) {
      items.push(
        createThaiText(this.scene, rx + 20, ry + 64, isEn ? lesson.summaryEn : lesson.summaryTh, {
          preset: 'body',
          fontSize: '14px',
          color: '#eef6ff',
          wrapWidth: rw - 40,
          lineSpacing: 7,
        }),
      );

      const scoreBefore = gameStore.getProfile().lessonScores[lesson.id];
      if (scoreBefore !== undefined) {
        items.push(
          createThaiText(this.scene, rx + 20, ry + 328, `คะแนนแบบทดสอบสูงสุด: ${scoreBefore}%`, {
            preset: 'hud',
            fontSize: '13px',
            color: '#52eb94',
          }),
        );
      }

      makeBtn(
        rx + 20,
        ry + 384,
        260,
        48,
        isEn ? `Start Quiz (${lesson.quiz.length} Qs)` : `เริ่มทำแบบทดสอบ (${lesson.quiz.length} ข้อ)`,
        'gold',
        () => {
          this.quizActive = true;
          this.quizQuestionIndex = 0;
          this.quizAnswers = [];
          this.quizResult = null;
          this.renderMenu('learning');
        },
      );
    } else if (this.quizResult) {
      const r = this.quizResult;
      const explainLines = lesson.quiz
        .map((qItem, qIdx) => {
          const ok = this.quizAnswers[qIdx] === qItem.answerIndex;
          return `${ok ? '✅' : '❌'} ข้อ ${qIdx + 1}: ${qItem.explainTh}`;
        })
        .join('\n');
      items.push(
        createThaiText(
          this.scene,
          rx + 20,
          ry + 68,
          `${r.passed ? '🎉 ผ่านแบบทดสอบ!' : '⚠️ ยังไม่ผ่านเกณฑ์ (66%)'}  —  ถูก ${r.correctCount} / ${r.totalQuestions} ข้อ (${r.percent}%)${
            r.xpAwarded > 0 ? `  (+${r.xpAwarded} EXP, +${r.coinsAwarded} เหรียญ)` : ''
          }\n\n${explainLines}`,
          {
            preset: 'body',
            fontSize: '13px',
            color: r.passed ? '#8ef8b2' : '#ffd0d6',
            wrapWidth: rw - 40,
            lineSpacing: 6,
          },
        ),
      );
      makeBtn(rx + 20, ry + 384, 220, 48, isEn ? 'Back to Summary' : 'กลับไปดูสรุปเนื้อหา', 'gold', () => {
        this.quizActive = false;
        this.quizResult = null;
        this.renderMenu('learning');
      });
    } else {
      const q = lesson.quiz[this.quizQuestionIndex];
      items.push(
        createThaiText(
          this.scene,
          rx + 20,
          ry + 62,
          `ข้อที่ ${this.quizQuestionIndex + 1} / ${lesson.quiz.length}: ${isEn ? q.questionEn : q.questionTh}`,
          { preset: 'hud', fontSize: '14px', color: '#e6f2ff', wrapWidth: rw - 40, lineSpacing: 6 },
        ),
      );

      const choices = isEn ? q.choicesEn : q.choicesTh;
      choices.forEach((choiceTxt, cIdx) => {
        makeBtn(rx + 20, ry + 150 + cIdx * 70, rw - 40, 56, choiceTxt, 'navy', () => {
          this.quizAnswers[this.quizQuestionIndex] = cIdx;
          if (this.quizQuestionIndex + 1 < lesson.quiz.length) {
            this.quizQuestionIndex++;
          } else {
            this.quizResult = lessonSystem.submitQuiz(lesson.id, this.quizAnswers);
          }
          this.renderMenu('learning');
        });
      });
    }
  }

  private renderQuestContent(items: Phaser.GameObjects.GameObject[], mx: number, my: number, _mw: number): void {
    const isEn = getLocale() === 'en';
    const quests = questSystem.getAllQuests();
    quests.forEach((q, idx) => {
      const qy = my + 82 + idx * 92;
      const st = questSystem.getState(q.id);
      const badgeColor =
        st === 'completed' ? '#52eb94' : st === 'ready_to_turn_in' ? '#ffcf56' : st === 'active' ? '#7dd7ff' : '#8598bf';
      items.push(createNineSlicePanel(this.scene, mx + 32, qy, 936, 80, st === 'completed' ? 'navy' : 'navy'));
      items.push(
        createThaiText(
          this.scene,
          mx + 50,
          qy + 12,
          `[${q.kind.toUpperCase()}] ${isEn ? q.titleEn : q.titleTh}   —   ${st.toUpperCase()}`,
          { preset: 'hud', fontSize: '14px', color: badgeColor },
        ),
      );
      items.push(
        createThaiText(this.scene, mx + 50, qy + 40, isEn ? q.objectiveEn : q.objectiveTh, {
          preset: 'body',
          fontSize: '12px',
          color: '#e5f1ff',
          wrapWidth: 880,
        }),
      );
    });
  }

  private renderMapContent(items: Phaser.GameObjects.GameObject[], mx: number, my: number, mw: number): void {
    items.push(
      createThaiText(
        this.scene,
        mx + 38,
        my + 96,
        [
          '• อาคารกลาง (RADIOLOGY): ประตูกระจกเปิดกว้าง เดินเข้าล็อบบี้รับใบส่งตรวจ CXR PA ที่ Reception & Lightbox',
          '• ลานน้ำพุกลางแจ้ง: คุณหมอหญิง / อาจารย์มายา (เควสต์ R/L Marker และ Q3 Debrief) และคุณหมอแว่น (ความปลอดภัยรังสี)',
          '• ปีกขวา (ตามป้าย X-Ray / CT / MRI Room): เข้าประตู X-Ray Room เพื่อฝึก Chest PA · CT & MRI ล็อกในบทเรียนนี้',
          '• ด้านซ้าย: ถนนรถพยาบาลและจุดรอรถประจำทาง',
        ].join('\n\n'),
        { preset: 'body', fontSize: '14px', color: '#e6f0ff', wrapWidth: mw - 76, lineSpacing: 6 },
      ),
    );
  }

  private renderSettingsContent(
    items: Phaser.GameObjects.GameObject[],
    mx: number,
    my: number,
    _mw: number,
    makeBtn: (bx: number, by: number, bw: number, bh: number, l: string, v: 'navy' | 'gold', fn: () => void, c?: string) => void,
  ): void {
    const profile = gameStore.getProfile();
    const s = profile.settings;
    const isEn = s.locale === 'en';

    const row = (ry: number, label: string) => {
      items.push(
        createThaiText(this.scene, mx + 40, ry + 14, label, {
          preset: 'hud',
          fontSize: '14px',
          color: '#eaf3ff',
        }),
      );
    };

    // Audio Sliders
    row(my + 86, `${isEn ? 'BGM Volume' : 'เสียงดนตรีพื้นหลัง (BGM)'}: ${Math.round(s.bgmVolume * 100)}%`);
    makeBtn(mx + 420, my + 82, 56, 44, '−', 'navy', () => {
      gameStore.mutateProfile('settings', (d) => {
        d.settings.bgmVolume = Math.max(0, Math.round((d.settings.bgmVolume - 0.1) * 10) / 10);
      });
      this.renderMenu('settings');
    });
    makeBtn(mx + 486, my + 82, 56, 44, '+', 'navy', () => {
      gameStore.mutateProfile('settings', (d) => {
        d.settings.bgmVolume = Math.min(1, Math.round((d.settings.bgmVolume + 0.1) * 10) / 10);
      });
      this.renderMenu('settings');
    });

    row(my + 142, `${isEn ? 'SFX Volume' : 'เสียงเอฟเฟกต์ (SFX)'}: ${Math.round(s.sfxVolume * 100)}%`);
    makeBtn(mx + 420, my + 138, 56, 44, '−', 'navy', () => {
      gameStore.mutateProfile('settings', (d) => {
        d.settings.sfxVolume = Math.max(0, Math.round((d.settings.sfxVolume - 0.1) * 10) / 10);
      });
      this.renderMenu('settings');
    });
    makeBtn(mx + 486, my + 138, 56, 44, '+', 'navy', () => {
      gameStore.mutateProfile('settings', (d) => {
        d.settings.sfxVolume = Math.min(1, Math.round((d.settings.sfxVolume + 0.1) * 10) / 10);
      });
      this.renderMenu('settings');
    });

    // Locale Toggle (Thai / English)
    row(my + 198, isEn ? 'Display Language:' : 'ภาษาแสดงผล (Language):');
    makeBtn(mx + 420, my + 194, 100, 44, 'ภาษาไทย', s.locale === 'th' ? 'gold' : 'navy', () => {
      gameStore.mutateProfile('settings', (d) => {
        d.settings.locale = 'th';
      });
      eventBus.emit('locale:changed', { locale: 'th' });
      this.renderMenu('settings');
    });
    makeBtn(mx + 530, my + 194, 100, 44, 'English', s.locale === 'en' ? 'gold' : 'navy', () => {
      gameStore.mutateProfile('settings', (d) => {
        d.settings.locale = 'en';
      });
      eventBus.emit('locale:changed', { locale: 'en' });
      this.renderMenu('settings');
    });

    // Text Speed & Hints
    row(my + 254, isEn ? 'Dialogue Text Speed:' : 'ความเร็วข้อความสนทนา:');
    (['normal', 'fast', 'instant'] as const).forEach((spd, idx) => {
      makeBtn(mx + 420 + idx * 96, my + 250, 88, 44, spd.toUpperCase(), s.textSpeed === spd ? 'gold' : 'navy', () => {
        gameStore.mutateProfile('settings', (d) => {
          d.settings.textSpeed = spd;
        });
        this.renderMenu('settings');
      });
    });

    row(my + 310, isEn ? 'Clinical Hints Overlay:' : 'แสดงคำใบ้ Tip! ระหว่างฝึก:');
    makeBtn(mx + 420, my + 306, 130, 44, s.showHints ? 'ON' : 'OFF', s.showHints ? 'gold' : 'navy', () => {
      gameStore.mutateProfile('settings', (d) => {
        d.settings.showHints = !d.settings.showHints;
      });
      this.renderMenu('settings');
    });

    // Keybinds Info Box
    items.push(
      createThaiText(
        this.scene,
        mx + 40,
        my + 372,
        isEn
          ? 'Controls: WASD / Arrows Move · E / Space / Enter Interact · B Bag · K Skills · U Achievement · L Learning · M Map · J Quests · Esc Close/Settings'
          : 'ปุ่มควบคุม: WASD/ลูกศร เดิน · E/Space/Enter โต้ตอบ · B กระเป๋า · K สกิล · U ความสำเร็จ · L บทเรียน · M แผนที่ · J ภารกิจ · Esc ปิด/ตั้งค่า',
        { preset: 'body', fontSize: '12px', color: '#b8d4ff', wrapWidth: 900 },
      ),
    );

    // 2-Step Confirmation Reset Save
    const resetLabel =
      this.resetConfirmStep === 0
        ? t('settings.reset_save')
        : this.resetConfirmStep === 1
          ? t('settings.reset_confirm_2')
          : 'OK';

    makeBtn(
      mx + 40,
      my + 440,
      360,
      48,
      resetLabel,
      this.resetConfirmStep === 1 ? 'gold' : 'navy',
      () => {
        if (this.resetConfirmStep === 0) {
          this.resetConfirmStep = 1;
          this.renderMenu('settings');
        } else {
          this.resetConfirmStep = 0;
          gameStore.resetSave();
          this.onCloseCallback();
          eventBus.emit('scene:navigate', { target: 'TitleScene' });
          eventBus.emit('toast:show', { message: isEn ? 'Save reset to fresh game.' : 'รีเซ็ตข้อมูลเซฟเรียบร้อยแล้ว' });
        }
      },
      this.resetConfirmStep === 1 ? '#19223d' : '#ff8e9b',
    );
  }
}
