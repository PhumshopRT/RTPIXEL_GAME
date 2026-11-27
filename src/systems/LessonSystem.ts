import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import lessonsData from '../data/lessons.json';
import { achievementSystem } from './AchievementSystem';
import { questSystem } from './QuestSystem';

export interface QuizQuestionDef {
  id: string;
  questionTh: string;
  questionEn: string;
  choicesTh: string[];
  choicesEn: string[];
  answerIndex: number;
  explainTh: string;
  explainEn?: string;
}

export interface LessonDef {
  id: string;
  order: number;
  unlockRequirement: string;
  titleTh: string;
  titleEn: string;
  summaryTh: string;
  summaryEn: string;
  quiz: QuizQuestionDef[];
}

export interface QuizSubmissionResult {
  correctCount: number;
  totalQuestions: number;
  percent: number;
  passed: boolean;
  xpAwarded: number;
  coinsAwarded: number;
}

const LESSONS = lessonsData as LessonDef[];

/** Educational lessons & quizzes engine decoupled from UI scenes. */
export class LessonSystem {
  getAllLessons(): readonly LessonDef[] {
    return LESSONS;
  }

  getLesson(id: string): LessonDef | undefined {
    return LESSONS.find((l) => l.id === id);
  }

  isUnlocked(lesson: LessonDef): boolean {
    if (lesson.unlockRequirement === 'always') return true;
    return gameStore.getProfile().questStates[lesson.unlockRequirement] === 'completed';
  }

  isCompleted(lessonId: string): boolean {
    return gameStore.getProfile().completedLessons.includes(lessonId);
  }

  submitQuiz(lessonId: string, selectedIndices: number[]): QuizSubmissionResult {
    const lesson = this.getLesson(lessonId);
    if (!lesson) {
      return { correctCount: 0, totalQuestions: 0, percent: 0, passed: false, xpAwarded: 0, coinsAwarded: 0 };
    }

    let correctCount = 0;
    lesson.quiz.forEach((q, idx) => {
      if (selectedIndices[idx] === q.answerIndex) correctCount++;
    });
    const total = Math.max(1, lesson.quiz.length);
    const percent = Math.round((correctCount / total) * 100);
    const passed = percent >= 66;

    let xpAwarded = 0;
    let coinsAwarded = 0;

    if (passed) {
      const firstClear = !this.isCompleted(lessonId);
      xpAwarded = firstClear ? 35 : 0;
      coinsAwarded = firstClear ? 45 : 0;

      gameStore.mutateProfile('quest_step', (draft) => {
        draft.lessonScores[lessonId] = Math.max(draft.lessonScores[lessonId] ?? 0, percent);
        if (!draft.completedLessons.includes(lessonId)) {
          draft.completedLessons.push(lessonId);
          draft.xp += xpAwarded;
          draft.coins += coinsAwarded;
        }
      });

      if (lessonId === 'lesson-safety-alara') {
        questSystem.completeObjective('s2-safety-board', 'obj-quiz-safety');
        questSystem.turnInQuest('s2-safety-board');
      }
      achievementSystem.syncAllFromProfile();
      eventBus.emit('audio:play', { cue: 'step_ok' });
    } else {
      eventBus.emit('audio:play', { cue: 'error' });
    }

    return { correctCount, totalQuestions: lesson.quiz.length, percent, passed, xpAwarded, coinsAwarded };
  }
}

export const lessonSystem = new LessonSystem();
