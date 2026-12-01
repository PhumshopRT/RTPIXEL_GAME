/** Strongly-typed application event payloads separating systems, Phaser scenes, and UI. */
export type MenuId = 'bag' | 'character' | 'skills' | 'achievement' | 'learning' | 'quest' | 'map' | 'settings';
export type SceneId = 'TitleScene' | 'HospitalWorldScene' | 'XRayRoomScene' | 'DungeonScene';
export type AudioCueId =
  | 'ui_click'
  | 'dialogue_tick'
  | 'step_ok'
  | 'xray_expose'
  | 'level_up'
  | 'coin'
  | 'error'
  | 'attack_hit'
  | 'attack_crit'
  | 'skill_cast'
  | 'boss_warning'
  | 'loot_pickup';

export interface DialoguePayload {
  speakerId: string;
  speakerName: string;
  portraitKey: string;
  expression: 'neutral' | 'smile' | 'talk' | 'concern';
  title?: string;
  text: string;
  choices?: Array<{ id: string; label: string }>;
}

export interface AppEvents {
  'store:changed': { reason: string };
  'locale:changed': { locale: 'th' | 'en' };
  'scene:navigate': { target: SceneId; data?: Record<string, unknown> };
  'menu:open': { menu: MenuId };
  'menu:close': { menu?: MenuId };
  'dialogue:open': DialoguePayload;
  'dialogue:close': undefined;
  'dialogue:choice': { choiceId: string };
  'audio:play': { cue: AudioCueId };
  'toast:show': { message: string; tone?: 'info' | 'success' | 'warning' | 'error' };
  'save:corrupt-recovered': { backupKey: string };
  'player:interact-target': { targetId: string | null; label?: string };
  'player:interact-trigger': undefined;
  'world:player-moved': { x: number; y: number; targetMarkerPos: { x: number; y: number } | null };
  'quest:updated': undefined;
  'xray:step-updated': { stepIndex: number; completedSteps: string[] };
  'xray:exposed': { score: number; rank: string; passed: boolean };
  'xray:station-open': { station: 'patient' | 'tube' | 'console' | null };
  'xray:case-changed': { caseId: string };
  'pose:jointChanged': { jointId: string; angleDeg: number };
  'skill:respecCompleted': { refundSp: number; coinCost: number };
  'hotbar:triggerSlot': { slotIndex: number; skillId: string };
  'hotbar:triggered': { slotIndex: number; skillId: string; remainingMs: number; cooldownMs: number };
  'zone:transferRequested': { targetZone: string; targetSpawn: string; viaPorter: boolean };
  'shop:open': { shopId: string };
  'craft:open': { workbenchId?: string };
  'qa:open': { caseId?: string };
  'economy:craftSuccess': { recipeId: string; resultItemId: string };
  'dungeon:enter': { dungeonId: string; difficulty?: 'normal' | 'advanced' };
  'dungeon:hudUpdate': {
    dungeonName: string;
    stage: number;
    totalStages: number;
    stageTitle: string;
    shield: number;
    maxShield: number;
    hitsTaken: number;
    targetName: string;
    targetHp: number;
    targetMaxHp: number;
    fellowNames: string[];
    elapsedSec: number;
    enemiesRemaining: number;
    alaraFocus?: number;
    ultGauge?: number;
    energy?: number;
    maxEnergy?: number;
    dashCharges?: number;
    maxDashCharges?: number;
    breakGauge?: number;
    staggerMax?: number;
    bossCounterActive?: boolean;
    bossPhase?: number;
    bossShieldHp?: number;
    bossPylonsRemaining?: number;
    targetId?: string | null;
    targetIsBoss?: boolean;
    targetIsElite?: boolean;
    activeBuffs?: Array<{ statusId: string; remainingMs: number; polarity: 'buff' | 'debuff' }>;
    shutterSolvedCount?: number;
    chestWaiting?: boolean;
  };
  'dungeon:burstPrompt': {
    burstId: string;
    title: string;
    prompt: string;
    choices: string[];
    hintText: string | null;
    timerSec: number;
  };
  'dungeon:burstAnswer': { choiceIndex: number; timedOut?: boolean };
  'dungeon:combatAction': {
    action:
      'shoot' | 'retreat' | 'replay' | 'dodge' | 'cycleTarget' | 'clearTarget' | 'primaryAttack' | 'ult' | 'interact';
    direction?: 1 | -1;
  };
  'combat:hit': {
    sourceId: string;
    targetId: string;
    amount: number;
    isCrit: boolean;
    isPlayerTarget: boolean;
    x: number;
    y: number;
  };
  'combat:skillCast': {
    actorId: string;
    skillId: string;
    effectId: string;
    fxId: string;
    origin: { x: number; y: number };
    targetPoint: { x: number; y: number };
    hitCount: number;
  };
  'combat:skillRejected': { actorId: string; skillId: string; reason: string; remainingMs?: number };
  'combat:statusChanged': { targetId: string; statusId: string; active: boolean; durationMs?: number };
  'combat:targetChanged': {
    targetId: string | null;
    targetName?: string;
    hp?: number;
    maxHp?: number;
    isBoss?: boolean;
    isElite?: boolean;
  };
  'combat:waveChanged': { wave: number; totalWaves: number; title: string; breakSec?: number };
  'combat:bossPhase': { bossId: string; fromPhase: number; toPhase: number; hpPct: number };
  'combat:bossStagger': { bossId: string; gauge: number; maxGauge: number; stunned: boolean };
  'combat:counterWindow': { bossId: string; active: boolean; durationMs?: number; success?: boolean };
  'combat:energyChanged': { energy: number; maxEnergy: number; inCombat: boolean };
  'combat:lootDropped': { itemId: string; qty: number; x: number; y: number; autoLooted: boolean };
  'combat:defeated': { fatalAttackName: string; tip: string; checkpointWave: number };
  'combat:hitstop': { attackerId: string; targetId: string; durationMs: number };
  'combat:knockback': { targetId: string; dx: number; dy: number; immune: boolean; staggerAdded: number };
  'combat:consumableUsed': { itemId: string; hpRestored: number; enRestored: number; cooldownMs: number };
  'dungeon:debrief': {
    runScore: number;
    grade: 'S' | 'A' | 'B' | 'C';
    alaraPerfection: boolean;
    xpAwarded: number;
    coinsAwarded: number;
    tokensAwarded: number;
    rareItemDropped: string | null;
    codexCardDropped: string | null;
    pityCounter: number;
    totalClears: number;
    dungeonName?: string;
    rareItemRarity?: 'common' | 'uncommon' | 'rare' | 'epic';
    bankedMaterials?: Record<string, number>;
    bestiaryNotes?: Array<{ kind: string; name: string; concept: string }>;
    partySummary?: string;
    setBonusLabel?: string;
  };
  'party:open': undefined;
  'input:escape': undefined;
  'debug:toggle-physics': { enabled: boolean };
  'fx:play': {
    fxId: string;
    x: number;
    y: number;
    layer?: 'world_floor' | 'world_actor_over' | 'hud_below_modal';
    critical?: boolean;
    scale?: number;
  };
}

type Listener<T> = (payload: T) => void;

/** Lightweight, framework-agnostic typed pub/sub event bus safe for Phaser and Vitest. */
export class TypedEventBus {
  private readonly listeners = new Map<keyof AppEvents, Set<Listener<never>>>();

  on<K extends keyof AppEvents>(event: K, fn: Listener<AppEvents[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Listener<never>);
    return () => this.off(event, fn);
  }

  once<K extends keyof AppEvents>(event: K, fn: Listener<AppEvents[K]>): () => void {
    const unsub = this.on(event, ((payload: AppEvents[K]) => {
      unsub();
      fn(payload);
    }) as Listener<AppEvents[K]>);
    return unsub;
  }

  off<K extends keyof AppEvents>(event: K, fn: Listener<AppEvents[K]>): void {
    this.listeners.get(event)?.delete(fn as Listener<never>);
  }

  emit<K extends keyof AppEvents>(
    ...args: AppEvents[K] extends undefined ? [event: K] : [event: K, payload: AppEvents[K]]
  ): void {
    const [event, payload] = args as [K, AppEvents[K]];
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      (fn as Listener<AppEvents[K]>)(payload);
    }
  }

  listenerCount(event?: keyof AppEvents): number {
    if (event) return this.listeners.get(event)?.size ?? 0;
    let total = 0;
    for (const set of this.listeners.values()) total += set.size;
    return total;
  }

  clear(): void {
    this.listeners.clear();
  }
}

export const eventBus = new TypedEventBus();
