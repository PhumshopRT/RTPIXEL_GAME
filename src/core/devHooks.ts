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
    sceneReady: boolean;
    profile: ReturnType<typeof gameStore.getProfile>;
    levelInfo: ReturnType<typeof gameStore.getLevelInfo>;
    activeMenu: ReturnType<typeof gameStore.getActiveMenu>;
    dialogueOpen: boolean;
    playerPos: { x: number; y: number } | null;
    totalListeners: number;
    actualFps: number;
    mission: ProcedureSnapshot;
  };
  goToScene: (scene: SceneId) => void;
  goToZone?: (zoneId: string, spawnName?: string) => void;
  teleport: (x: number, y: number) => boolean;
  getDungeonState?: () => {
    dungeonId: string;
    stage: number;
    shield: number;
    maxShield: number;
    energy?: number;
    maxEnergy?: number;
    enemiesRemaining: number;
    burstActive: boolean;
    activeBurstId: string | null;
    cleared: boolean;
    hitsTaken: number;
    playerX: number;
    combatV2Active?: boolean;
    alaraFocus?: number;
    ultGauge?: number;
    dashCharges?: number;
    lockedTargetId?: string | null;
    tokensUsed?: number;
    tokensMax?: number;
    aiStates?: string[];
  } | null;
  readState?: () => Record<string, unknown>;
  setHpEn?: (hp: number, en?: number) => boolean;
  resetCooldowns?: () => void;
  spawnWave?: (waveIndex: number) => boolean;
  jumpBossPhase?: (phase: 1 | 2 | 3) => boolean;
  setSeed?: (seed: number) => boolean;
  setQuestState: (questId: string, state: QuestLifecycle) => void;
  grantXp: (amount: number) => void;
  setTechnique: (kvp: number, mas: number, sid: number) => void;
  setKeyDown: (code: string, down: boolean) => void;
  triggerBlur: () => void;
  selectCase?: (caseId: string) => void;
  setRigPreviewMode?: (
    mode:
      | 'stand_ap'
      | 'chest_pa'
      | 'chest_lat'
      | 'hand_pa'
      | 'wrist_pa'
      | 'knee_ap'
      | 'cspine_lat'
      | 'skull_caldwell'
      | 'l_spine_ap'
      | null,
  ) => void;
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
      const activeScene = sceneRouter.getActiveScene();
      const playerPos =
        activeScene === 'HospitalWorldScene' && worldScene?.getPlayerPosition ? worldScene.getPlayerPosition() : null;
      return {
        activeScene,
        sceneReady: game.scene.isActive(activeScene) && !game.scene.isActive('PreloadScene'),
        profile: gameStore.getProfile(),
        levelInfo: gameStore.getLevelInfo(),
        activeMenu: gameStore.getActiveMenu(),
        dialogueOpen: gameStore.isDialogueOpen(),
        playerPos,
        totalListeners: eventBus.listenerCount(),
        actualFps: Math.round(game.loop.actualFps),
        mission: procedureSystem.getSnapshot(),
      };
    },
    goToScene: (scene: SceneId) => {
      eventBus.emit('scene:navigate', { target: scene });
    },
    goToZone: (zoneId: string, spawnName?: string) => {
      eventBus.emit('scene:navigate', { target: 'HospitalWorldScene', data: { zoneId, spawnName } });
    },
    getDungeonState: () => {
      const dg = game.scene.getScene('DungeonScene') as Phaser.Scene & {
        getDungeonState?: () => ReturnType<NonNullable<RTTestHooksApi['getDungeonState']>>;
      };
      return dg?.scene.isActive() && dg.getDungeonState ? dg.getDungeonState() : null;
    },
    readState: () => ({
      ...window.__RTPIXEL__!.getState(),
      dungeon: window.__RTPIXEL__!.getDungeonState?.() ?? null,
    }),
    setHpEn: (hp: number, en?: number) => {
      const dg = game.scene.getScene('DungeonScene') as Phaser.Scene & {
        devSetHpEn?: (h: number, e?: number) => boolean;
      };
      return Boolean(dg?.scene.isActive() && dg.devSetHpEn?.(hp, en));
    },
    resetCooldowns: () => {
      const dg = game.scene.getScene('DungeonScene') as Phaser.Scene & {
        devResetCooldowns?: () => void;
      };
      if (dg?.scene.isActive()) dg.devResetCooldowns?.();
    },
    spawnWave: (waveIndex: number) => {
      const dg = game.scene.getScene('DungeonScene') as Phaser.Scene & {
        devSpawnWave?: (w: number) => boolean;
      };
      return Boolean(dg?.scene.isActive() && dg.devSpawnWave?.(waveIndex));
    },
    jumpBossPhase: (phase: 1 | 2 | 3) => {
      const dg = game.scene.getScene('DungeonScene') as Phaser.Scene & {
        devJumpBossPhase?: (p: 1 | 2 | 3) => boolean;
      };
      return Boolean(dg?.scene.isActive() && dg.devJumpBossPhase?.(phase));
    },
    setSeed: (seed: number) => {
      const dg = game.scene.getScene('DungeonScene') as Phaser.Scene & {
        devSetSeed?: (s: number) => boolean;
      };
      return Boolean(dg?.scene.isActive() && dg.devSetSeed?.(seed));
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
    selectCase: (caseId: string) => {
      procedureSystem.selectCase(caseId);
    },
    setKeyDown: (code: string, down: boolean) => {
      inputManager.setKeyForTest(code, down);
    },
    triggerBlur: () => {
      window.dispatchEvent(new Event('blur'));
    },
    setRigPreviewMode: (mode) => {
      const xrayScene = game.scene.getScene('XRayRoomScene') as Phaser.Scene & {
        setRigPreviewMode?: (m: typeof mode) => void;
      };
      if (xrayScene?.scene.isActive() && xrayScene.setRigPreviewMode) {
        xrayScene.setRigPreviewMode(mode);
      }
    },
  };
}

/**
 * Attaches ?ref=hospital|xray 50% dev comparison overlay strictly when VITE_TEST_HOOKS=1.
 * Kept as a top-level function rather than a class method so Rollup strips /__dev_ref cleanly in prod.
 */
export function attachDevReferenceOverlay(scene: Phaser.Scene): void {
  if (import.meta.env.VITE_TEST_HOOKS !== '1' || typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  const refMode = params.get('ref');
  if (refMode !== 'hospital' && refMode !== 'xray') return;

  const url = `/__dev_ref/${refMode}.png`;
  if (scene.textures.exists(`dev-ref-${refMode}`)) {
    scene.add.image(640, 360, `dev-ref-${refMode}`).setDisplaySize(1280, 720).setAlpha(0.5).setDepth(999);
    return;
  }
  scene.load.image(`dev-ref-${refMode}`, url);
  scene.load.once(`filecomplete-image-dev-ref-${refMode}`, () => {
    if (scene.scene.isActive()) {
      scene.add.image(640, 360, `dev-ref-${refMode}`).setDisplaySize(1280, 720).setAlpha(0.5).setDepth(999);
    }
  });
  scene.load.start();
}
