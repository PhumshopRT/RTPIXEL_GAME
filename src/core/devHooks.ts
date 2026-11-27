import type Phaser from 'phaser';
import { eventBus, type SceneId } from './EventBus';
import { gameStore } from './GameStore';
import { inputManager } from './InputManager';
import { sceneRouter } from './SceneRouter';
import type { QuestLifecycle } from './SaveManager';
import { procedureSystem, type ProcedureSnapshot } from '../systems/ProcedureSystem';

export interface RTTestHooksApi {
  getState: () => {
    activeScene: SceneId;
    profile: ReturnType<typeof gameStore.getProfile>;
    levelInfo: ReturnType<typeof gameStore.getLevelInfo>;
    activeMenu: ReturnType<typeof gameStore.getActiveMenu>;
    dialogueOpen: boolean;
    playerPos: { x: number; y: number } | null;
    totalListeners: number;
    mission: ProcedureSnapshot;
  };
  goToScene: (scene: SceneId) => void;
  teleport: (x: number, y: number) => boolean;
  setQuestState: (questId: string, state: QuestLifecycle) => void;
  grantXp: (amount: number) => void;
  setTechnique: (kvp: number, mas: number, sid: number) => void;
  setKeyDown: (code: string, down: boolean) => void;
  triggerBlur: () => void;
}

declare global {
  interface Window {
    __RTPIXEL__?: RTTestHooksApi;
  }
}

/**
 * Attaches window.__RTPIXEL__ strictly when built/served with VITE_TEST_HOOKS=1.
 * Production builds compile this away cleanly via Vite dead-code elimination.
 */
export function installTestHooks(game: Phaser.Game): void {
  if (import.meta.env.VITE_TEST_HOOKS !== '1' || typeof window === 'undefined') return;

  window.__RTPIXEL__ = {
    getState: () => {
      const worldScene = game.scene.getScene('HospitalWorldScene') as Phaser.Scene & {
        getPlayerPosition?: () => { x: number; y: number } | null;
      };
      const playerPos =
        sceneRouter.getActiveScene() === 'HospitalWorldScene' && worldScene?.getPlayerPosition
          ? worldScene.getPlayerPosition()
          : null;
      return {
        activeScene: sceneRouter.getActiveScene(),
        profile: gameStore.getProfile(),
        levelInfo: gameStore.getLevelInfo(),
        activeMenu: gameStore.getActiveMenu(),
        dialogueOpen: gameStore.isDialogueOpen(),
        playerPos,
        totalListeners: eventBus.listenerCount(),
        mission: procedureSystem.getSnapshot(),
      };
    },
    goToScene: (scene: SceneId) => {
      eventBus.emit('scene:navigate', { target: scene });
    },
    teleport: (x: number, y: number) => {
      const worldScene = game.scene.getScene('HospitalWorldScene') as Phaser.Scene & {
        setPlayerPosition?: (px: number, py: number) => boolean;
      };
      if (worldScene?.scene.isActive() && worldScene.setPlayerPosition) {
        return worldScene.setPlayerPosition(x, y);
      }
      return false;
    },
    setQuestState: (questId: string, state: QuestLifecycle) => {
      gameStore.mutateProfile('quest_step', (draft) => {
        draft.questStates[questId] = state;
      });
    },
    grantXp: (amount: number) => {
      gameStore.mutateProfile('case_complete', (draft) => {
        draft.xp += Math.max(0, Math.floor(amount));
      });
    },
    setTechnique: (kvp: number, mas: number, sid: number) => {
      procedureSystem.setTechniqueDirect(kvp, mas, sid);
    },
    setKeyDown: (code: string, down: boolean) => {
      inputManager.setKeyForTest(code, down);
    },
    triggerBlur: () => {
      window.dispatchEvent(new Event('blur'));
    },
  };
}
