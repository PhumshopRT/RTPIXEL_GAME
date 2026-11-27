import { eventBus, type DialoguePayload, type MenuId } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import { inputManager } from '../core/InputManager';
import dialogueEn from '../data/dialogue.en.json';
import dialogueTh from '../data/dialogue.th.json';
import { achievementSystem } from './AchievementSystem';
import { collectionSystem } from './CollectionSystem';
import { questSystem } from './QuestSystem';

interface DialogueChoice {
  id: string;
  label: string;
  nextNodeId: string | null;
  actions?: string[];
}

interface DialogueNode {
  speakerId: string;
  speakerName: string;
  portraitKey: string;
  expression: 'neutral' | 'smile' | 'talk' | 'concern';
  title?: string;
  text: string;
  choices?: DialogueChoice[];
}

interface DialogueBundle {
  nodes: Record<string, DialogueNode>;
}

const PORTRAIT_MAP: Record<string, string> = {
  'nurse-reception': 'nurse',
  'doctor-female': 'doctor-f',
  'doctor-male': 'doctor-m',
  'mentor-maya': 'maya',
  student: 'student',
};

/** Orchestrates localized NPC conversations, dialogue choices, and quest/item side-effects. */
export class DialogueSystem {
  private currentNodeId: string | null = null;
  private lastClosedAtMs = 0;

  private getBundle(): DialogueBundle {
    return (getLocale() === 'en' ? dialogueEn : dialogueTh) as DialogueBundle;
  }

  openNode(nodeId: string): boolean {
    const bundle = this.getBundle();
    const node = bundle.nodes[nodeId];
    if (!node) return false;
    this.currentNodeId = nodeId;
    gameStore.setDialogueOpen(true);
    inputManager.setLocked(true);

    const payload: DialoguePayload = {
      speakerId: node.speakerId,
      speakerName: node.speakerName,
      portraitKey: PORTRAIT_MAP[node.speakerId] ?? 'nurse',
      expression: node.expression,
      title: node.title,
      text: node.text,
      choices: node.choices?.map((c) => ({ id: c.id, label: c.label })),
    };
    eventBus.emit('dialogue:open', payload);
    return true;
  }

  openNpcConversation(npcId: string): boolean {
    if (Date.now() - this.lastClosedAtMs < 120) return false;
    if (
      npcId === 'nurse-reception' ||
      npcId === 'doctor-female' ||
      npcId === 'doctor-male' ||
      npcId === 'mentor-maya'
    ) {
      collectionSystem.addRep(npcId, 5);
    }
    if (npcId === 'nurse-reception') {
      const q1 = questSystem.getState('q1-first-day');
      if (q1 === 'available' || q1 === 'active') {
        return this.openNode('reception-q1');
      }
      return this.openNode('reception-q1-accepted');
    }

    if (npcId === 'doctor-female') {
      const s1 = questSystem.getState('s1-garden-marker');
      const q2 = questSystem.getState('q2-chest-pa');
      const q3 = questSystem.getState('q3-debrief-skills');
      if (q2 === 'ready_to_turn_in') {
        questSystem.turnInQuest('q2-chest-pa');
        questSystem.startQuest('q3-debrief-skills');
        return this.openNode('maya-q3-debrief');
      }
      if (q3 === 'active' || q3 === 'ready_to_turn_in') {
        return this.openNode('maya-q3-debrief');
      }
      if (s1 === 'ready_to_turn_in') {
        return this.openNode('doctor-f-s1-turnin');
      }
      return this.openNode('doctor-f-s1');
    }

    if (npcId === 'doctor-male' || npcId === 'safety-board') {
      return this.openNode('doctor-m-s2');
    }

    if (npcId === 'door-ct' || npcId === 'door-mri') {
      return this.openNode('wing-locked');
    }

    return this.openNode('welcome-intro');
  }

  selectChoice(choiceId: string): void {
    if (!this.currentNodeId) return;
    const bundle = this.getBundle();
    const node = bundle.nodes[this.currentNodeId];
    const choice = node?.choices?.find((c) => c.id === choiceId);
    if (!choice) {
      this.close();
      return;
    }

    for (const action of choice.actions ?? []) {
      this.executeAction(action);
    }

    if (choice.nextNodeId) {
      this.openNode(choice.nextNodeId);
    } else {
      this.close();
    }
  }

  advanceDefault(): void {
    if (!this.currentNodeId) return;
    const bundle = this.getBundle();
    const node = bundle.nodes[this.currentNodeId];
    if (node?.choices && node.choices.length === 1) {
      this.selectChoice(node.choices[0].id);
    } else {
      this.close();
    }
  }

  close(): void {
    this.currentNodeId = null;
    this.lastClosedAtMs = Date.now();
    gameStore.setDialogueOpen(false);
    inputManager.setLocked(gameStore.getActiveMenu() !== null);
    eventBus.emit('dialogue:close');
  }

  private executeAction(action: string): void {
    const [kind, arg1, arg2] = action.split(':');
    if (kind === 'startQuest' && arg1) {
      questSystem.startQuest(arg1);
    } else if (kind === 'completeObjective' && arg1 && arg2) {
      questSystem.completeObjective(arg1, arg2);
      achievementSystem.syncAllFromProfile();
    } else if (kind === 'turnInQuest' && arg1) {
      questSystem.turnInQuest(arg1);
      achievementSystem.syncAllFromProfile();
    } else if (kind === 'giveItem' && arg1) {
      gameStore.mutateProfile('quest_step', (draft) => {
        draft.inventory[arg1] = (draft.inventory[arg1] ?? 0) + 1;
      });
    } else if (kind === 'openMenu' && arg1) {
      eventBus.emit('menu:open', { menu: arg1 as MenuId });
    }
  }
}

export const dialogueSystem = new DialogueSystem();
