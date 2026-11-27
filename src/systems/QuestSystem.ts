import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import type { QuestLifecycle } from '../core/SaveManager';
import questsData from '../data/quests.json';

export interface QuestObjectiveDef {
  id: string;
  type: 'reach' | 'talk' | 'procedure' | 'learn' | 'quiz' | 'collect';
  targetId?: string;
  caseId?: string;
  minGrade?: string;
  itemId?: string;
  lessonId?: string;
  count: number;
}

export interface QuestDef {
  id: string;
  kind: 'main' | 'side';
  chapter: number;
  titleTh: string;
  titleEn: string;
  objectiveTh: string;
  objectiveEn: string;
  prereqs: string[];
  giverNpc: string;
  turnInNpc: string;
  targetZone: string;
  targetMarkerId: string;
  objectives: QuestObjectiveDef[];
  rewards: {
    xp: number;
    coins: number;
    items?: string[];
    skillPoints?: number;
    unlocksQuests?: string[];
  };
}

const QUESTS = questsData as QuestDef[];

/** Pure data-driven Chapter 1 Quest & Objective manager decoupled from Phaser scenes. */
export class QuestSystem {
  getAllQuests(): readonly QuestDef[] {
    return QUESTS;
  }

  getQuest(id: string): QuestDef | undefined {
    return QUESTS.find((q) => q.id === id);
  }

  getState(id: string): QuestLifecycle {
    return gameStore.getProfile().questStates[id] ?? 'locked';
  }

  /** Returns currently prioritized main quest for the HUD tracker. */
  getPrimaryTrackedQuest(): QuestDef | null {
    const states = gameStore.getProfile().questStates;
    const activeMain = QUESTS.find(
      (q) => q.kind === 'main' && (states[q.id] === 'active' || states[q.id] === 'ready_to_turn_in'),
    );
    if (activeMain) return activeMain;
    const availMain = QUESTS.find((q) => q.kind === 'main' && states[q.id] === 'available');
    if (availMain) return availMain;
    const activeSide = QUESTS.find((q) => states[q.id] === 'active' || states[q.id] === 'ready_to_turn_in');
    return activeSide ?? null;
  }

  getTrackedObjectiveText(): string {
    const q = this.getPrimaryTrackedQuest();
    const locale = getLocale();
    if (!q) {
      return locale === 'en'
        ? 'Chapter 1 Complete! Practice or explore Radiology.'
        : 'ภารกิจบทที่ 1 ครบแล้ว! เดินสำรวจหรือฝึกซ้ำได้';
    }
    return locale === 'en' ? q.objectiveEn : q.objectiveTh;
  }

  getPrimaryTargetMarkerId(): string | null {
    const q = this.getPrimaryTrackedQuest();
    return q ? q.targetMarkerId : null;
  }

  /** Returns world indicator symbol above an NPC ('!' available, '?' turn-in ready, or null). */
  getNpcIndicator(npcId: string): '!' | '?' | null {
    const states = gameStore.getProfile().questStates;
    for (const q of QUESTS) {
      const st = states[q.id];
      if (st === 'ready_to_turn_in' && q.turnInNpc === npcId) return '?';
      if (st === 'available' && q.giverNpc === npcId) return '!';
      if (st === 'active' && q.id === 'q1-first-day' && q.turnInNpc === npcId) return '!';
      if (st === 'active' && q.id === 'q3-debrief-skills' && q.giverNpc === npcId) return '!';
    }
    return null;
  }

  startQuest(questId: string): void {
    const def = this.getQuest(questId);
    if (!def) return;
    const current = this.getState(questId);
    if (current !== 'available' && current !== 'locked') return;
    gameStore.mutateProfile('quest_step', (draft) => {
      draft.questStates[questId] = 'active';
    });
    eventBus.emit('quest:updated');
  }

  completeObjective(questId: string, objectiveId: string): void {
    const def = this.getQuest(questId);
    if (!def) return;
    const obj = def.objectives.find((o) => o.id === objectiveId);
    if (!obj) return;

    gameStore.mutateProfile('quest_step', (draft) => {
      if (draft.questStates[questId] === 'available') {
        draft.questStates[questId] = 'active';
      }
      if (draft.questStates[questId] !== 'active') return;
      const key = `${questId}:${objectiveId}`;
      draft.questProgress[key] = obj.count;

      const allMet = def.objectives.every(
        (entry) => (draft.questProgress[`${questId}:${entry.id}`] ?? 0) >= entry.count,
      );
      if (allMet) {
        if (questId === 'q1-first-day' || questId === 'q3-debrief-skills') {
          this.applyQuestRewardsToDraft(draft, def);
        } else {
          draft.questStates[questId] = 'ready_to_turn_in';
        }
      }
    });
  }

  turnInQuest(questId: string): boolean {
    const def = this.getQuest(questId);
    if (!def) return false;
    const state = this.getState(questId);
    if (state !== 'ready_to_turn_in' && state !== 'active') return false;

    gameStore.mutateProfile('quest_step', (draft) => {
      this.applyQuestRewardsToDraft(draft, def);
    });
    eventBus.emit('audio:play', { cue: 'step_ok' });
    return true;
  }

  private applyQuestRewardsToDraft(
    draft: ReturnType<typeof gameStore.getProfile> extends infer P ? { -readonly [K in keyof P]: P[K] } : never,
    def: QuestDef,
  ): void {
    if (draft.questStates[def.id] === 'completed') return;
    draft.questStates[def.id] = 'completed';
    draft.xp += def.rewards.xp;
    draft.coins += def.rewards.coins;
    if (def.rewards.skillPoints) {
      draft.skillPoints += def.rewards.skillPoints;
    }
    for (const itemId of def.rewards.items ?? []) {
      draft.inventory[itemId] = (draft.inventory[itemId] ?? 0) + 1;
    }
    for (const nextId of def.rewards.unlocksQuests ?? []) {
      if ((draft.questStates[nextId] ?? 'locked') === 'locked') {
        draft.questStates[nextId] = nextId === 'q2-chest-pa' ? 'active' : 'available';
      }
    }
  }
}

export const questSystem = new QuestSystem();
