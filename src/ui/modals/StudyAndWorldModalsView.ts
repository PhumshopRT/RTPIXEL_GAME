import { gameStore } from '../../core/GameStore';
import { getLocale } from '../../core/i18n';
import { createThaiText } from '../../core/ThaiText';
import { lessonSystem } from '../../systems/LessonSystem';
import { questSystem } from '../../systems/QuestSystem';
import { createNineSlicePanel } from '../Panel9Slice';
import type { ModalRenderContext } from './ModalShared';

export interface LearningModalState {
  selectedLessonId: string;
  quizActive: boolean;
  quizQuestionIndex: number;
  quizAnswers: number[];
  quizResult: ReturnType<typeof lessonSystem.submitQuiz> | null;
}

export function renderLearningContent(ctx: ModalRenderContext, state: LearningModalState): void {
  const { scene, items, mx, my, mh, makeBtn, reRender } = ctx;
  const isEn = getLocale() === 'en';
  const lessons = lessonSystem.getAllLessons();

  lessons.forEach((lesson, idx) => {
    const ly = my + 82 + idx * 82;
    const unlocked = lessonSystem.isUnlocked(lesson);
    const completed = lessonSystem.isCompleted(lesson.id);
    const selected = lesson.id === state.selectedLessonId;
    const prefix = !unlocked ? '🔒 ' : completed ? '✔ ' : `${lesson.order}. `;
    makeBtn(
      mx + 30,
      ly,
      320,
      68,
      `${prefix}${isEn ? lesson.titleEn : lesson.titleTh}`,
      selected ? 'gold' : 'navy',
      () => {
        state.selectedLessonId = lesson.id;
        state.quizActive = false;
        state.quizResult = null;
        reRender('learning');
      },
      selected ? '#19223d' : unlocked ? '#edf5ff' : '#8598bf',
    );
  });

  const lesson = lessonSystem.getLesson(state.selectedLessonId) ?? lessons[0];
  const unlocked = lessonSystem.isUnlocked(lesson);
  const rx = mx + 368;
  const ry = my + 82;
  const rw = 598;
  items.push(createNineSlicePanel(scene, rx, ry, rw, mh - 114, 'navy'));

  items.push(
    createThaiText(scene, rx + 20, ry + 18, isEn ? lesson.titleEn : lesson.titleTh, {
      preset: 'hud',
      fontSize: '15px',
      color: '#ffdb72',
      wrapWidth: rw - 40,
    }),
  );

  if (!unlocked) {
    items.push(
      createThaiText(
        scene,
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

  if (!state.quizActive) {
    items.push(
      createThaiText(scene, rx + 20, ry + 64, isEn ? lesson.summaryEn : lesson.summaryTh, {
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
        createThaiText(
          scene,
          rx + 20,
          ry + 328,
          isEn ? `Best Quiz Score: ${scoreBefore}%` : `คะแนนแบบทดสอบสูงสุด: ${scoreBefore}%`,
          { preset: 'hud', fontSize: '13px', color: '#52eb94' },
        ),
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
        state.quizActive = true;
        state.quizQuestionIndex = 0;
        state.quizAnswers = [];
        state.quizResult = null;
        reRender('learning');
      },
    );
  } else if (state.quizResult) {
    const r = state.quizResult;
    const explainLines = lesson.quiz
      .map((qItem, qIdx) => {
        const ok = state.quizAnswers[qIdx] === qItem.answerIndex;
        return `${ok ? '✅' : '❌'} ${isEn ? `Q${qIdx + 1}` : `ข้อ ${qIdx + 1}`}: ${isEn ? (qItem.explainEn ?? qItem.explainTh) : qItem.explainTh}`;
      })
      .join('\n');
    const headerMsg = isEn
      ? `${r.passed ? '🎉 Passed!' : '⚠️ Below Passing Score (66%)'}  —  ${r.correctCount} / ${r.totalQuestions} (${r.percent}%)${
          r.xpAwarded > 0 ? `  (+${r.xpAwarded} EXP, +${r.coinsAwarded} Coins)` : ''
        }`
      : `${r.passed ? '🎉 ผ่านแบบทดสอบ!' : '⚠️ ยังไม่ผ่านเกณฑ์ (66%)'}  —  ถูก ${r.correctCount} / ${r.totalQuestions} ข้อ (${r.percent}%)${
          r.xpAwarded > 0 ? `  (+${r.xpAwarded} EXP, +${r.coinsAwarded} เหรียญ)` : ''
        }`;
    items.push(
      createThaiText(scene, rx + 20, ry + 68, `${headerMsg}\n\n${explainLines}`, {
        preset: 'body',
        fontSize: '13px',
        color: r.passed ? '#8ef8b2' : '#ffd0d6',
        wrapWidth: rw - 40,
        lineSpacing: 6,
      }),
    );
    makeBtn(rx + 20, ry + 384, 220, 48, isEn ? 'Back to Summary' : 'กลับไปดูสรุปเนื้อหา', 'gold', () => {
      state.quizActive = false;
      state.quizResult = null;
      reRender('learning');
    });
  } else {
    const q = lesson.quiz[state.quizQuestionIndex];
    items.push(
      createThaiText(
        scene,
        rx + 20,
        ry + 62,
        isEn
          ? `Question ${state.quizQuestionIndex + 1} / ${lesson.quiz.length}: ${q.questionEn}`
          : `ข้อที่ ${state.quizQuestionIndex + 1} / ${lesson.quiz.length}: ${q.questionTh}`,
        { preset: 'hud', fontSize: '14px', color: '#e6f2ff', wrapWidth: rw - 40, lineSpacing: 6 },
      ),
    );

    const choices = isEn ? q.choicesEn : q.choicesTh;
    choices.forEach((choiceTxt, cIdx) => {
      makeBtn(rx + 20, ry + 150 + cIdx * 70, rw - 40, 56, choiceTxt, 'navy', () => {
        state.quizAnswers[state.quizQuestionIndex] = cIdx;
        if (state.quizQuestionIndex + 1 < lesson.quiz.length) {
          state.quizQuestionIndex++;
        } else {
          state.quizResult = lessonSystem.submitQuiz(lesson.id, state.quizAnswers);
        }
        reRender('learning');
      });
    });
  }
}

export function renderQuestContent(ctx: ModalRenderContext): void {
  const { scene, items, mx, my } = ctx;
  const isEn = getLocale() === 'en';
  const quests = questSystem.getAllQuests();
  quests.forEach((q, idx) => {
    const qy = my + 82 + idx * 92;
    const st = questSystem.getState(q.id);
    const badgeColor =
      st === 'completed' ? '#52eb94' : st === 'ready_to_turn_in' ? '#ffcf56' : st === 'active' ? '#7dd7ff' : '#8598bf';
    items.push(createNineSlicePanel(scene, mx + 32, qy, 936, 80, 'navy'));
    items.push(
      createThaiText(
        scene,
        mx + 50,
        qy + 12,
        `[${q.kind.toUpperCase()}] ${isEn ? q.titleEn : q.titleTh}   —   ${st.toUpperCase()}`,
        {
          preset: 'hud',
          fontSize: '14px',
          color: badgeColor,
        },
      ),
    );
    items.push(
      createThaiText(scene, mx + 50, qy + 40, isEn ? q.objectiveEn : q.objectiveTh, {
        preset: 'body',
        fontSize: '12px',
        color: '#e5f1ff',
        wrapWidth: 880,
      }),
    );
  });
}

export function renderMapContent(ctx: ModalRenderContext): void {
  const { scene, items, mx, my, mw } = ctx;
  const isEn = getLocale() === 'en';
  const zones = isEn
    ? [
        '• Central Building (RADIOLOGY): Cutaway Lobby with Reception Counter (Accept CXR PA Orders) & Chest Lightbox.',
        '• Courtyard Fountain Plaza: Female Radiologist / Mentor Maya (Garden Marker Quest & Q3 Skill Debrief) & Safety Specialist.',
        '• East Medical Wing (Signpost Doors): Open X-Ray Room (Chest PA Erect Simulation); CT & MRI Wings unlock in upcoming chapters.',
        '• West Roadside: Ambulance Bay & Hospital Shuttle Stop.',
      ]
    : [
        '• อาคารกลาง (RADIOLOGY): ประตูกระจกเปิดกว้าง เดินเข้าล็อบบี้รับใบส่งตรวจ CXR PA ที่ Reception & Lightbox',
        '• ลานน้ำพุกลางแจ้ง: คุณหมอหญิง / อาจารย์มายา (เควสต์ R/L Marker และ Q3 Debrief) และคุณหมอแว่น (ความปลอดภัยรังสี)',
        '• ปีกขวา (ตามป้าย X-Ray / CT / MRI Room): เข้าประตู X-Ray Room เพื่อฝึก Chest PA · CT & MRI ล็อกในบทเรียนนี้',
        '• ด้านซ้าย: ถนนรถพยาบาลและจุดรอรถประจำทาง',
      ];
  items.push(
    createThaiText(scene, mx + 38, my + 96, zones.join('\n\n'), {
      preset: 'body',
      fontSize: '14px',
      color: '#e6f0ff',
      wrapWidth: mw - 76,
      lineSpacing: 6,
    }),
  );
}
