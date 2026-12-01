import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { buildWalkGrid, findGridPath, isTileBlocked, type TiledMapData, type WalkGrid } from '../core/GridPathfinder';
import { getLocale } from '../core/i18n';
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import classicArenaMapJson from '../data/dungeon_arena_classic.json';
import cryptMapJson from '../data/maps/dungeon_scatter_crypt.json';
import { getFeatureFlags } from '../core/featureFlags';
import { gameStore } from '../core/GameStore';
import { AiFellowController } from '../systems/combat/AiFellowController';
import { CombatCore } from '../systems/combat/CombatCore';
import { EffectRegistry } from '../systems/combat/EffectRegistry';
import { fxBindingRegistry } from '../systems/combat/FxBindings';
import { LocalPlayerController } from '../systems/combat/LocalPlayerController';
import { getMonsterSpec } from '../systems/combat/MonsterAI';
import type { CombatEntityState, CombatSnapshot } from '../systems/combat/types';
import {
  dungeonSystem,
  type ClinicalBurstDef,
  type DungeonDef,
  type DungeonEnemySpawn,
} from '../systems/DungeonSystem';
import { equipmentSystem } from '../systems/EquipmentSystem';
import { fellowSystem } from '../systems/FellowSystem';
import { hotbarSystem } from '../systems/HotbarSystem';
import { lootSystem, type PartyContributionStats } from '../systems/LootSystem';
import { skillTreeSystem } from '../systems/SkillTreeSystem';
import { FxManager } from '../ui/FxManager';

interface LiveEnemy {
  id: string;
  kind: string;
  name: string;
  hp: number;
  maxHp: number;
  boss: boolean;
  spriteKey: string;
  sprite: Phaser.GameObjects.Image;
  hpFill: Phaser.GameObjects.Rectangle;
  hpBg: Phaser.GameObjects.Rectangle;
  scatterRateMs: number;
  nextAttackAtMs: number;
  stunUntilMs: number;
}

interface TelegraphHazard {
  x: number;
  y: number;
  radius: number;
  triggerAtMs: number;
  graphic: Phaser.GameObjects.Graphics;
}

const MOVE_SPEED = 96;
const DUNGEON_ZOOM = 3;

/**
 * Playable Phase 4 Action-Tactical Dungeon (`dungeon.scatter_crypt`, 4 Stages + Boss Clinical Bursts).
 * Hosted at zoom=3 while `UIScene` (`mode: 'dungeon'`) renders crisp zoom=1 HUD, Hotbar & Burst Modals.
 */
export class DungeonScene extends Phaser.Scene {
  private readonly bag = new SceneDisposalBag();
  private mapData: TiledMapData = cryptMapJson as unknown as TiledMapData;
  private walkGrid!: WalkGrid;
  private dungeonDef!: DungeonDef;
  private collisionLayer!: Phaser.Tilemaps.TilemapLayer;

  private player!: Phaser.Physics.Arcade.Sprite;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private dollLayers: Array<{ layerKey: string; sprite: Phaser.GameObjects.Image }> = [];
  private fellowSprites: Array<{ id: string; roleIndex: number; sprite: Phaser.GameObjects.Sprite }> = [];
  private leadDomeSprite?: Phaser.GameObjects.Image;
  private facing = 3; // start facing right down crypt corridor

  private difficulty: 'normal' | 'advanced' = 'normal';
  private stageIndex = 0; // 0..3
  private checkpointStageIndex = 0;
  private defeated = false;
  private waveBreakUntilMs = 0;
  private pendingWaveSpawns: DungeonEnemySpawn[] = [];
  private lastHitAtMsByEntity = new Map<string, number>();
  private floorDrops: Array<{ x: number; y: number; itemId: string; qty: number; node: Phaser.GameObjects.Arc }> = [];
  private lastV2Snap: CombatSnapshot | null = null;
  private lastHudSig = '';
  private lastEmittedEnergyInt = -1;
  private lastEmittedInCombat = false;
  private liveEnemies: LiveEnemy[] = [];
  private hazards: TelegraphHazard[] = [];
  private shutters: Array<{
    id: string;
    label: string;
    x: number;
    y: number;
    solved: boolean;
    plate: Phaser.GameObjects.Rectangle;
    text: Phaser.GameObjects.Text;
  }> = [];
  private chestSprite?: Phaser.GameObjects.Image;
  private chestPromptText?: Phaser.GameObjects.Text;
  private chestWaiting = false;
  private chestOpened = false;
  private bankedMaterials: Record<string, number> = {};
  private encounteredKinds: string[] = [];
  private partyContrib: PartyContributionStats = { sompongAssists: 0, maliHeals: 0, kengHintsAndStrikes: 0 };

  private shield = 100;
  private maxShield = 100;
  private hitsTaken = 0;
  private burstSolvedCount = 0;
  private triggeredBursts = new Set<string>();
  private activeBurst: ClinicalBurstDef | null = null;
  private burstPaused = false;
  private cleared = false;

  private startTimeMs = 0;
  private lastPlayerShotMs = 0;
  private lastAiShotMs = 0;
  private lastHealAtMs = 0;
  private leadShieldUntilMs = 0;
  private lastDashAtMs = -9999;
  private lockedTargetId: string | null = null;
  private hudSyncClockMs = 0;
  private combatCore?: CombatCore;
  private localController?: LocalPlayerController;
  private readonly effectRegistry = new EffectRegistry();
  private readonly hitStopUntilByEntity = new Map<string, number>();
  private autoApproachTargetId: string | null = null;
  private aiDebugEnabled = false;
  private aiDebugGraphic?: Phaser.GameObjects.Graphics;
  private aiDebugTexts: Phaser.GameObjects.Text[] = [];
  private worldFx?: FxManager;

  constructor() {
    super('DungeonScene');
  }

  private isCombatV2Enabled(): boolean {
    if (getFeatureFlags().combatV2Core) return true;
    if (import.meta.env.VITE_TEST_HOOKS === '1' && typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('combatV2') === '1';
    }
    return false;
  }

  private rebuildCombatCoreForStage(): void {
    if (!this.isCombatV2Enabled()) {
      this.combatCore = undefined;
      this.localController?.dispose();
      this.localController = undefined;
      return;
    }
    const profile = gameStore.getProfile();
    const lv = gameStore.getLevelInfo().level;
    const eq = equipmentSystem.getSummary();
    const mods = skillTreeSystem.getModifiers();

    const makeCoreEntity = (
      partial: Partial<CombatEntityState> & Pick<CombatEntityState, 'id' | 'kind' | 'name' | 'team'>,
    ): CombatEntityState => ({
      isBoss: false,
      x: 0,
      y: 0,
      facingDeg: 0,
      radiusPx: 10,
      hp: 100,
      maxHp: 100,
      tempShield: 0,
      armor: 0,
      poise: 0,
      maxPoise: 0,
      breakGauge: 0,
      usesBreakGauge: false,
      stealthed: false,
      exposedUntilTick: 0,
      iframeUntilTick: 0,
      counterWindowUntilTick: 0,
      stunnedUntilTick: 0,
      weaknessTags: [],
      resistTags: [],
      statusImmunities: [],
      statuses: [],
      ...partial,
    });

    const playerEntity = makeCoreEntity({
      id: 'player',
      kind: 'player',
      name: 'Player',
      team: 'player',
      x: this.player.x,
      y: this.player.y,
      facingDeg: this.facing === 2 ? 180 : this.facing === 1 ? -90 : this.facing === 0 ? 90 : 0,
      hp: this.shield,
      maxHp: this.maxShield,
    });

    const activeFellows = fellowSystem.getActiveFellows();
    const fellowEntities: CombatEntityState[] = this.fellowSprites.map((fs) => {
      const fDef = activeFellows.find((a) => a.id === fs.id);
      return makeCoreEntity({
        id: fs.id,
        kind: fs.id,
        name: fDef?.nameEn ?? fs.id,
        team: 'player',
        x: fs.sprite.x,
        y: fs.sprite.y,
        hp: this.maxShield,
        maxHp: this.maxShield,
      });
    });

    const enemyEntities: CombatEntityState[] = this.liveEnemies.map((e) => {
      const spec = getMonsterSpec(e.kind);
      return makeCoreEntity({
        id: e.id,
        kind: e.kind,
        name: e.name,
        team: 'enemy',
        isBoss: e.boss,
        isElite: Boolean(spec?.isElite),
        knockbackImmune: Boolean(spec?.knockbackImmune),
        sizeTier: spec?.sizeTier ?? 'mob_32',
        staggerMax: e.kind === 'boss.noise_king' ? 150 : 100,
        x: e.sprite.x,
        y: e.sprite.y,
        facingDeg: 180,
        radiusPx: e.boss ? 20 : spec?.sizeTier === 'miniboss_48' ? 18 : 12,
        hp: e.hp,
        maxHp: e.maxHp,
        armor: spec?.armor ?? (e.boss ? 38 : 14),
        maxPoise: spec?.maxPoise ?? (e.boss ? 100 : 28),
        usesBreakGauge: spec?.usesBreakGauge ?? e.boss,
        weaknessTags: spec?.weaknessTags ?? ['collimation', 'xray'],
        resistTags: spec?.resistTags ?? [],
        statusImmunities: spec?.statusImmunities ?? [],
        spawnInvulnUntilTick: this.dungeonDef.id === 'dungeon.noise_lab' ? 12 : 0,
      });
    });

    if (this.combatCore && this.localController) {
      this.combatCore.loadStageEnemies(enemyEntities);
      this.lastV2Snap = null;
      this.lastHudSig = '';
      return;
    }

    this.localController?.dispose();
    this.localController = new LocalPlayerController('player');
    this.combatCore = new CombatCore({
      seed: 1000 + this.stageIndex,
      level: lv,
      equipment: eq,
      skillModifiers: mods,
      unlockedSkills: profile.unlockedSkills,
      skillLevels: profile.skillLevels,
      hotbarSlots: profile.hotbarSlots,
      walkGrid: this.walkGrid,
      entities: [playerEntity, ...fellowEntities, ...enemyEntities],
      enableMonsterAi: true,
      advanced: this.difficulty === 'advanced',
      maxAttackTokens: 3,
    });

    for (const fs of this.fellowSprites) {
      const fDef = activeFellows.find((a) => a.id === fs.id);
      if (fDef) {
        this.combatCore.attachController(new AiFellowController(fs.id, fDef.role));
      }
    }
  }

  init(data?: { dungeonId?: string; difficulty?: 'normal' | 'advanced'; stageIndex?: number }): void {
    this.dungeonDef = dungeonSystem.getDungeon(data?.dungeonId ?? 'dungeon.scatter_crypt')!;
    this.difficulty = data?.difficulty === 'advanced' ? 'advanced' : 'normal';
    const maxStageIdx = Math.max(0, this.dungeonDef.stages.length - 1);
    const startIdx = Math.max(0, Math.min(maxStageIdx, Math.floor(data?.stageIndex ?? 0)));
    this.stageIndex = startIdx;
    this.checkpointStageIndex = startIdx;
    this.defeated = false;
    this.waveBreakUntilMs = 0;
    this.pendingWaveSpawns = [];
    this.lastHitAtMsByEntity.clear();
    this.mapData = (this.dungeonDef.id === 'dungeon.scatter_crypt'
      ? cryptMapJson
      : classicArenaMapJson) as unknown as TiledMapData;
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.bag.disposeAll();
      this.liveEnemies = [];
      this.pendingWaveSpawns = [];
      this.lastV2Snap = null;
      this.lastHudSig = '';
      this.lastEmittedEnergyInt = -1;
      this.lastEmittedInCombat = false;
      this.lastHitAtMsByEntity.clear();
      for (const drop of this.floorDrops) drop.node.destroy();
      this.floorDrops = [];
      for (const h of this.hazards) h.graphic.destroy();
      this.hazards = [];
      for (const s of this.shutters) {
        s.plate.destroy();
        s.text.destroy();
      }
      this.shutters = [];
      this.chestSprite?.destroy();
      this.chestSprite = undefined;
      this.chestPromptText?.destroy();
      this.chestPromptText = undefined;
      this.chestWaiting = false;
      this.chestOpened = false;
      this.defeated = false;
      this.waveBreakUntilMs = 0;
      this.bankedMaterials = {};
      this.encounteredKinds = [];
      this.partyContrib = { sompongAssists: 0, maliHeals: 0, kengHintsAndStrikes: 0 };
      this.fellowSprites = [];
      this.dollLayers = [];
      this.worldFx = undefined;
      this.aiDebugGraphic?.destroy();
      this.aiDebugGraphic = undefined;
      for (const t of this.aiDebugTexts) t.destroy();
      this.aiDebugTexts = [];
      this.aiDebugEnabled = false;
      this.localController?.dispose();
      this.localController = undefined;
      this.combatCore = undefined;
      this.hitStopUntilByEntity.clear();
      this.autoApproachTargetId = null;
      this.lockedTargetId = null;
      inputManager.setSceneContext('world');
      inputManager.setLocked(false);
    });

    inputManager.setSceneContext('dungeon');
    if (skillTreeSystem.grantTutorialCombatSkill()) {
      eventBus.emit('toast:show', {
        message:
          getLocale() === 'en'
            ? 'Tutorial Skill Unlocked: Photon Burst (Lv.1) assigned! Unlock all 6 in [K] -> Common -> Page 2.'
            : 'ปลดล็อกสกิลฝึกหัดฟรี: Photon Burst (Lv.1) แล้ว! (เปิด [K] สายพื้นฐาน หน้า 2 เพื่อปลดล็อกครบ 6 สกิล)',
        tone: 'success',
      });
    }
    const starterCheck = gameStore.getProfile();
    const hasStarterFood =
      (starterCheck.inventory['item-hospital-corn-soup'] ?? 0) > 0 ||
      (starterCheck.inventory['item-honey-lime-electrolyte'] ?? 0) > 0;
    if (!starterCheck.tutorialUtilityProvisioned && !hasStarterFood) {
      gameStore.mutateProfile('hotbar_change', (draft) => {
        draft.inventory['item-hospital-corn-soup'] = (draft.inventory['item-hospital-corn-soup'] ?? 0) + 2;
        draft.tutorialUtilityProvisioned = true;
      });
    } else if (!starterCheck.tutorialUtilityProvisioned) {
      gameStore.mutateProfile('hotbar_change', (draft) => {
        draft.tutorialUtilityProvisioned = true;
      });
    }
    hotbarSystem.ensureUtilityConsumable();
    const migNotice = hotbarSystem.consumeMigrationNotice();
    if (migNotice.show) {
      eventBus.emit('toast:show', {
        message:
          getLocale() === 'en'
            ? 'Hotbar upgraded to [1-5][Ult][Utility]! Overflow saved to backup.'
            : 'อัปเกรด Hotbar เป็น [1-5][Ult][Utility] แล้ว (เก็บสกิลสำรองไว้ใน Loadout สำรอง)',
        tone: 'info',
      });
    }
    this.stageIndex = 0;
    this.hitsTaken = 0;
    this.burstSolvedCount = 0;
    this.triggeredBursts.clear();
    this.activeBurst = null;
    this.burstPaused = false;
    this.cleared = false;
    this.chestWaiting = false;
    this.chestOpened = false;
    this.chestSprite = undefined;
    this.chestPromptText = undefined;
    this.bankedMaterials = {};
    this.encounteredKinds = [];
    this.partyContrib = { sompongAssists: 0, maliHeals: 0, kengHintsAndStrikes: 0 };
    this.startTimeMs = this.time.now;

    const eq = equipmentSystem.getSummary();
    this.maxShield = 100 + eq.bonusStamina;
    this.shield = this.maxShield;

    this.walkGrid = buildWalkGrid(this.mapData);
    const mapW = this.walkGrid.width * this.walkGrid.tileWidth;
    const mapH = this.walkGrid.height * this.walkGrid.tileHeight;

    this.physics.world.setBounds(0, 0, mapW, mapH);
    this.cameras.main.setZoom(DUNGEON_ZOOM).setRoundPixels(true).setBounds(0, 0, mapW, mapH).fadeIn(180, 10, 19, 48);

    this.buildTileLayers();
    this.buildShutterSwitches();
    this.worldFx = new FxManager(this, this.bag, 'world');
    this.worldFx.preloadGroup('dungeon:common');
    this.worldFx.preloadGroup('dungeon:scatter_crypt');
    this.spawnPlayerAndFellows();
    this.spawnStageEnemies(this.stageIndex);
    this.rebuildCombatCoreForStage();
    this.bindEvents();
    this.emitHudSnapshot();
  }

  update(time: number, delta: number): void {
    if (this.cleared || this.defeated) return;

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (this.burstPaused || inputManager.isLocked()) {
      body.setVelocity(0, 0);
      return;
    }

    let vec = inputManager.getMovementVector();
    if (vec.x !== 0 || vec.y !== 0) {
      this.autoApproachTargetId = null;
    } else if (this.autoApproachTargetId) {
      const targetEnt = this.combatCore?.getEntity(this.autoApproachTargetId);
      const targetLive = this.liveEnemies.find((e) => e.id === this.autoApproachTargetId && e.hp > 0);
      const tx = targetEnt?.x ?? targetLive?.sprite.x;
      const ty = targetEnt?.y ?? targetLive?.sprite.y;
      if (tx === undefined || ty === undefined || (targetEnt && targetEnt.hp <= 0) || !targetLive) {
        this.autoApproachTargetId = null;
      } else {
        const dist = Math.hypot(tx - this.player.x, ty - this.player.y);
        if (dist <= 160) {
          this.autoApproachTargetId = null;
          this.facing =
            Math.abs(tx - this.player.x) > Math.abs(ty - this.player.y)
              ? tx < this.player.x
                ? 2
                : 3
              : ty < this.player.y
                ? 1
                : 0;
          if (this.localController) {
            this.localController.queueAction('primary_attack', {
              aimAngleDeg: (Math.atan2(ty - this.player.y, tx - this.player.x) * 180) / Math.PI,
              targetId: targetLive.id,
            });
          } else {
            this.firePlayerCollimatorRay();
          }
        } else {
          const path = findGridPath(this.walkGrid, { x: this.player.x, y: this.player.y }, { x: tx, y: ty });
          const wp = path[0] ?? { x: tx, y: ty };
          const dx = wp.x - this.player.x;
          const dy = wp.y - this.player.y;
          const mag = Math.hypot(dx, dy) || 1;
          vec = { x: dx / mag, y: dy / mag };
        }
      }
    }

    const playerHitStopped = time < (this.hitStopUntilByEntity.get('player') ?? 0);
    const speed = MOVE_SPEED * equipmentSystem.getSummary().moveSpeedMult;
    body.setVelocity(playerHitStopped ? 0 : vec.x * speed, playerHitStopped ? 0 : vec.y * speed);

    if (inputManager.isAttackHeld() && !playerHitStopped) {
      if (this.localController) {
        this.localController.queueAction('primary_attack');
      } else {
        this.firePlayerCollimatorRay();
      }
    }

    if (this.combatCore && this.localController) {
      const pEnt = this.combatCore.getPlayer();
      pEnt.x = this.player.x;
      pEnt.y = this.player.y;
      pEnt.facingDeg = this.facing === 2 ? 180 : this.facing === 1 ? -90 : this.facing === 0 ? 90 : 0;
      this.localController.setMovement(vec.x, vec.y);
      for (const polled of this.localController.pollQueuedActions(this.combatCore.getTick() + 1)) {
        this.combatCore.submitIntent(polled);
      }

      const steps = this.combatCore.advanceTime(Math.min(250, delta));
      for (const step of steps) {
        this.lastV2Snap = step.snapshot;
        this.shield = step.snapshot.shield;
        this.maxShield = step.snapshot.maxShield;
        this.lockedTargetId = step.snapshot.lockedTargetId;
        const hasSkillCast = step.events.some((e) => e.type === 'combat.skill.cast');
        for (const ev of step.events) {
          if (ev.type === 'combat.hit' || ev.type === 'combat.crit') {
            const targetId = String(ev.payload.targetId ?? '');
            const sourceId = String(ev.payload.sourceId ?? '');
            const amount = Number(ev.payload.amount ?? 0);
            const isCrit = ev.type === 'combat.crit';
            if (targetId === 'player') {
              this.hitsTaken += 1;
              this.worldFx?.playBurst('fx.combat.hit.normal', this.player.x, this.player.y - 10, { scale: 0.7 });
              this.worldFx?.triggerHitFlash(this.player, 70, 0xef4d65);
              if (this.worldFx?.playDamageNumber) {
                this.worldFx.playDamageNumber(this.player.x, this.player.y - 26, amount, 'player_hit');
              } else {
                this.spawnFloatingTag(this.player.x, this.player.y - 26, `-${amount}`, '#ef4d65');
              }
              eventBus.emit('combat:hit', {
                sourceId,
                targetId,
                amount,
                isCrit,
                isPlayerTarget: true,
                x: this.player.x,
                y: this.player.y,
              });
              continue;
            }
            const enemy = this.liveEnemies.find((e) => e.id === targetId);
            const pos = ev.payload.pos as { x?: number; y?: number } | undefined;
            const fxX = enemy?.sprite.x ?? Number(pos?.x ?? this.player.x);
            const fxY = (enemy?.sprite.y ?? Number(pos?.y ?? this.player.y)) - 14;
            if (!hasSkillCast) {
              const srcObj =
                sourceId === 'player'
                  ? this.player
                  : this.fellowSprites.some((f) => f.id === sourceId)
                    ? this.fellowSprites.find((f) => f.id === sourceId)?.sprite
                    : undefined;
              if (srcObj) {
                const isPlayerBeam = sourceId === 'player';
                const boltRamp = isCrit ? 'GOLD' : isPlayerBeam ? 'CYAN' : 'WHITE';
                const hitFxId = isCrit
                  ? 'fx.combat.hit.crit'
                  : amount >= 28
                    ? 'fx.combat.hit.heavy'
                    : 'fx.combat.hit.normal';
                if (isPlayerBeam) {
                  this.worldFx?.triggerSquashStretch(this.player, 1.08, 0.93, 90);
                }
                this.worldFx?.playProjectileTravel(
                  'fx.combat.skill.photon_burst.travel',
                  srcObj.x,
                  srcObj.y - 16,
                  fxX,
                  fxY,
                  {
                    scale: isCrit ? 1.12 : isPlayerBeam ? 0.96 : 0.82,
                    durationMs: isPlayerBeam ? 190 : 220,
                    ramp: boltRamp,
                    critical: isCrit,
                    impactFxId: hitFxId,
                    impactParticles: isCrit ? 8 : 4,
                    targetObj: enemy?.sprite,
                    targetOffsetY: -14,
                  },
                );
              }
            } else if (isCrit) {
              this.worldFx?.playBurst('fx.combat.hit.crit', fxX, fxY, { critical: true, scale: 1.1 });
            } else if (amount >= 28) {
              this.worldFx?.playBurst('fx.combat.hit.heavy', fxX, fxY, { scale: 1.04 });
            } else {
              this.worldFx?.playBurst('fx.combat.hit.normal', fxX, fxY);
            }
            if (isCrit) {
              this.worldFx?.triggerSafeFlash(0.16, 110, [255, 212, 71]);
              this.worldFx?.triggerCameraShake(0.0018, 80, 'crit');
              if (sourceId === 'player') eventBus.emit('audio:play', { cue: 'attack_crit' });
            } else if (amount >= 28) {
              this.worldFx?.triggerCameraShake(0.0014, 70, 'boss_hit');
              if (sourceId === 'player') eventBus.emit('audio:play', { cue: 'attack_hit' });
            } else if (sourceId === 'player') {
              eventBus.emit('audio:play', { cue: 'attack_hit' });
            }
            eventBus.emit('combat:hit', {
              sourceId,
              targetId,
              amount,
              isCrit,
              isPlayerTarget: false,
              x: fxX,
              y: fxY,
            });
            if (enemy) {
              if (enemy.sprite.scene && enemy.hp > amount) {
                this.worldFx?.triggerHitFlash(enemy.sprite, 70, 0xffffff);
                this.worldFx?.triggerSquashStretch(enemy.sprite, 1.12, 0.88, 95);
              }
              const ent = this.combatCore.getEntity(targetId);
              if (ent) enemy.hp = ent.hp;
              const barW = enemy.boss ? 44 : 28;
              enemy.hpFill.width = Math.max(0, Math.round((enemy.hp / enemy.maxHp) * barW));
              if (this.worldFx?.playDamageNumber) {
                this.worldFx.playDamageNumber(
                  enemy.sprite.x,
                  enemy.sprite.y - (enemy.boss ? 40 : 28),
                  amount,
                  isCrit ? 'crit' : 'normal',
                );
              } else {
                this.spawnFloatingTag(
                  enemy.sprite.x,
                  enemy.sprite.y - (enemy.boss ? 40 : 28),
                  `${isCrit ? 'CRIT ' : ''}-${amount}`,
                  isCrit ? '#ffd447' : '#88c8ff',
                );
              }
              if (enemy.boss && enemy.hp > 0 && this.stageIndex === this.dungeonDef.stages.length - 1) {
                const pct = (enemy.hp / enemy.maxHp) * 100;
                for (const burst of this.dungeonDef.clinicalBursts) {
                  if (!this.triggeredBursts.has(burst.id) && pct <= burst.triggerHpPct) {
                    this.triggerClinicalBurst(burst);
                    break;
                  }
                }
              }
              if (enemy.hp === 0) {
                enemy.sprite.clearTint().setVisible(false);
                enemy.hpBg.setVisible(false);
                enemy.hpFill.setVisible(false);
              }
            }
          } else if (ev.type === 'combat.hitstop') {
            if (!gameStore.getProfile().settings.reducedMotion) {
              const durationMs = Number(ev.payload.durationMs ?? 40);
              const attackerId = String(ev.payload.attackerId ?? '');
              const targetId = String(ev.payload.targetId ?? '');
              if (attackerId) this.hitStopUntilByEntity.set(attackerId, time + durationMs);
              if (targetId) this.hitStopUntilByEntity.set(targetId, time + durationMs);
              const targetSprite = this.liveEnemies.find((e) => e.id === targetId)?.sprite;
              this.worldFx?.triggerHitStop(durationMs, [
                this.player,
                targetSprite instanceof Phaser.GameObjects.Sprite ? targetSprite : undefined,
              ]);
              eventBus.emit('combat:hitstop', { attackerId, targetId, durationMs });
            }
          } else if (ev.type === 'combat.knockback') {
            eventBus.emit('combat:knockback', {
              targetId: String(ev.payload.targetId ?? ''),
              dx: Number(ev.payload.dx ?? 0),
              dy: Number(ev.payload.dy ?? 0),
              immune: Boolean(ev.payload.immune),
              staggerAdded: Number(ev.payload.staggerAdded ?? 0),
            });
          } else if (ev.type === 'combat.target.changed') {
            eventBus.emit('combat:targetChanged', {
              targetId: (ev.payload.targetId as string | null) ?? null,
              targetName: ev.payload.targetName as string | undefined,
              hp: ev.payload.hp as number | undefined,
              maxHp: ev.payload.maxHp as number | undefined,
              isBoss: ev.payload.isBoss as boolean | undefined,
              isElite: ev.payload.isElite as boolean | undefined,
            });
          } else if (ev.type === 'combat.energy.changed') {
            const enVal = Number(ev.payload.energy ?? 100);
            const enInt = Math.floor(enVal);
            const inCombatFlag = Boolean(ev.payload.inCombat);
            if (enInt !== this.lastEmittedEnergyInt || inCombatFlag !== this.lastEmittedInCombat) {
              this.lastEmittedEnergyInt = enInt;
              this.lastEmittedInCombat = inCombatFlag;
              eventBus.emit('combat:energyChanged', {
                energy: enVal,
                maxEnergy: Number(ev.payload.maxEnergy ?? 100),
                inCombat: inCombatFlag,
              });
            }
          } else if (ev.type === 'combat.status.applied' || ev.type === 'combat.status.removed') {
            eventBus.emit('combat:statusChanged', {
              targetId: String(ev.payload.targetId ?? ''),
              statusId: String(ev.payload.statusId ?? ''),
              active: ev.type === 'combat.status.applied',
              durationMs: ev.payload.durationMs as number | undefined,
            });
          } else if (ev.type === 'combat.skill.cast') {
            const fxId = String(ev.payload.fxId ?? '');
            const skillId = String(ev.payload.skillId ?? '');
            const effectId = String(ev.payload.effectId ?? '');
            const origin = ev.payload.origin as { x?: number; y?: number } | undefined;
            const targetPoint = ev.payload.targetPoint as { x?: number; y?: number } | undefined;
            const binding = fxId ? fxBindingRegistry.get(fxId) : undefined;
            const fxX = Number(targetPoint?.x ?? origin?.x ?? this.player.x);
            const fxY = Number(targetPoint?.y ?? origin?.y ?? this.player.y);
            const resolvedSpec =
              this.effectRegistry.resolveSkillEffects(skillId)[0] ?? this.effectRegistry.getEffect(effectId);
            const isUlt = Boolean(resolvedSpec?.ultCost || resolvedSpec?.tags.includes('ult'));
            const skillDef = skillTreeSystem.getSkill(skillId);
            if (skillDef) {
              const skName = getLocale() === 'en' ? skillDef.nameEn : skillDef.nameTh;
              this.worldFx?.playOverheadSkillName(this.player.x, this.player.y - 34, skName);
            }
            const handledMulti = fxId
              ? this.worldFx?.playSkillMultiLayerFx?.(
                  skillId,
                  { x: Number(origin?.x ?? this.player.x), y: Number(origin?.y ?? this.player.y) },
                  { x: fxX, y: fxY },
                )
              : false;
            if (!handledMulti && binding?.shapeHint === 'seg_beam' && origin && targetPoint) {
              this.worldFx?.playBurst(
                'fx.combat.player.muzzle',
                Number(origin.x ?? this.player.x),
                Number(origin.y ?? this.player.y) - 16,
                { scale: 0.72, flipX: fxX < Number(origin.x ?? this.player.x) },
              );
              this.worldFx?.playSegmentedBeam(
                Number(origin.x ?? this.player.x),
                Number(origin.y ?? this.player.y) - 16,
                fxX,
                fxY,
                0xfff0a6,
                0x52cfff,
              );
            }
            if (fxId) {
              if (!handledMulti) {
                this.worldFx?.playBurst(fxId, fxX, fxY, { critical: isUlt, scale: isUlt ? 1.25 : 1.08 });
              }
              if (isUlt) {
                this.worldFx?.playBurst('fx.boss.lord_scatter.barrier_shatter', fxX, fxY, {
                  critical: true,
                  scale: 1.15,
                });
                this.worldFx?.playBurst('fx.combat.boss.sunburst', fxX, fxY - 12, { critical: true });
                this.worldFx?.triggerSafeFlash(0.2, 130, [255, 240, 166]);
                this.worldFx?.triggerCameraShake(0.002, 110, 'ult');
              }
            }
            if (String(ev.payload.actorId ?? 'player') === 'player') {
              this.worldFx?.triggerSquashStretch(this.player, isUlt ? 1.16 : 1.1, isUlt ? 0.86 : 0.92, 105);
              eventBus.emit('audio:play', { cue: isUlt ? 'xray_expose' : 'skill_cast' });
            }
            eventBus.emit('combat:skillCast', {
              actorId: String(ev.payload.actorId ?? 'player'),
              skillId,
              effectId,
              fxId,
              origin: { x: Number(origin?.x ?? this.player.x), y: Number(origin?.y ?? this.player.y) },
              targetPoint: { x: fxX, y: fxY },
              hitCount: Number(ev.payload.hitCount ?? 0),
            });
          } else if (ev.type === 'combat.entity.defeated') {
            const defeatedId = String(ev.payload.entityId ?? '');
            if (defeatedId === 'player' && !this.cleared && !this.defeated) {
              if (this.dungeonDef.id === 'dungeon.noise_lab') {
                this.defeated = true;
                this.shield = 0;
                inputManager.setLocked(true);
                this.emitHudSnapshot();
                eventBus.emit('combat:defeated', {
                  fatalAttackName:
                    getLocale() === 'en' ? 'Excessive Noise / Scatter Overload' : 'สัญญาณรบกวนสะสมเกินพิกัด (SIM)',
                  tip:
                    getLocale() === 'en'
                      ? 'Watch floor telegraphs, break Noise Pylons in Phase 2, and keep EN ready for Shield Barrier / Pulse Scan.'
                      : 'สังเกตวงเตือนบนพื้น ทำลายเสา Pylon ในเฟส 2 และใช้ Shield Barrier หรือ Pulse Scan จังหวะเหมาะสม',
                  checkpointWave: this.checkpointStageIndex + 1,
                });
                break;
              }
              this.cleared = true;
              inputManager.setLocked(false);
              eventBus.emit('toast:show', {
                message:
                  getLocale() === 'en'
                    ? 'Safety Shield depleted — Emergency Triage Warp back to Garden!'
                    : 'Safety Shield หมด! วาร์ปกลับจุดคัดกรองสวนเรินต์เกนโดยไม่เสียของ',
                tone: 'warning',
              });
              eventBus.emit('scene:navigate', {
                target: 'HospitalWorldScene',
                data: { zoneId: this.dungeonDef.returnZone ?? 'zone_garden', spawnName: 'from_crypt' },
              });
              break;
            }
            const deadEnemy = this.liveEnemies.find((e) => e.id === defeatedId);
            if (deadEnemy) {
              const dropRes = lootSystem.recordMonsterDefeatDetailed(deadEnemy.kind, this.difficulty);
              if (dropRes.bagFull) {
                eventBus.emit('toast:show', {
                  message:
                    getLocale() === 'en'
                      ? 'Inventory full! Clear items before picking up more drops.'
                      : 'กระเป๋าเต็ม! โปรดจัดการไอเทมก่อนเก็บเพิ่ม',
                  tone: 'warning',
                });
              }
              if (dropRes.itemId) {
                this.bankedMaterials[dropRes.itemId] = (this.bankedMaterials[dropRes.itemId] ?? 0) + dropRes.qty;
                this.spawnFloorDropOrb(deadEnemy.sprite.x, deadEnemy.sprite.y, dropRes.itemId, dropRes.qty);
              }
              if (!this.encounteredKinds.includes(deadEnemy.kind)) {
                this.encounteredKinds.push(deadEnemy.kind);
              }
              this.worldFx?.playBurst('fx.combat.enemy.poof', deadEnemy.sprite.x, deadEnemy.sprite.y - 14, {
                critical: true,
              });
              this.worldFx?.playBurst('fx.combat.enemy.loot_drop', deadEnemy.sprite.x, deadEnemy.sprite.y);
            }
          } else if (ev.type === 'combat.dash') {
            this.player.setPosition(Number(ev.payload.x ?? this.player.x), Number(ev.payload.y ?? this.player.y));
            this.worldFx?.emitPixelParticles(this.player.x, this.player.y - 6, {
              ramp: 'CYAN',
              count: 8,
              speedMin: 25,
              speedMax: 65,
              lifeMs: 180,
            });
            this.spawnFloatingTag(
              this.player.x,
              this.player.y - 26,
              ev.payload.perfectDodge ? 'PERFECT DODGE!' : 'DASH',
              '#8ef8c8',
            );
          } else if (ev.type === 'combat.heal' || ev.type === 'combat.shield') {
            const healer = String(ev.payload.sourceId ?? '');
            if (healer === 'fellow.mali') this.partyContrib.maliHeals += 1;
            else if (healer === 'fellow.sompong') this.partyContrib.sompongAssists += 1;
            this.spawnFloatingTag(
              this.player.x,
              this.player.y - 26,
              `+${Number(ev.payload.amount ?? 0)} SHIELD`,
              '#6fe3c1',
            );
          } else if (ev.type === 'combat.boss.stagger') {
            eventBus.emit('combat:bossStagger', {
              bossId: String(ev.payload.bossId ?? ''),
              gauge: Number(ev.payload.gauge ?? 0),
              maxGauge: Number(ev.payload.maxGauge ?? 150),
              stunned: Boolean(ev.payload.stunned),
            });
          } else if (ev.type === 'combat.boss.phase') {
            const boss = this.liveEnemies.find((e) => e.boss && e.hp > 0);
            if (boss) {
              this.worldFx?.playBurst('fx.boss.lord_scatter.barrier_raise', boss.sprite.x, boss.sprite.y - 24, {
                critical: true,
                scale: 1.15,
              });
              this.worldFx?.playBurst('fx.combat.boss.sunburst', boss.sprite.x, boss.sprite.y - 24, {
                critical: true,
              });
              this.worldFx?.triggerSafeFlash(0.2, 160, [255, 212, 71]);
              this.worldFx?.triggerCameraShake(0.004, 110, 'boss_hit');
              eventBus.emit('audio:play', { cue: 'boss_warning' });
            }
            const bid = String(ev.payload.clinicalBurstId ?? '');
            const bDef = bid ? this.dungeonDef.clinicalBursts.find((b) => b.id === bid) : undefined;
            if (bDef && !this.triggeredBursts.has(bDef.id)) {
              this.triggerClinicalBurst(bDef);
            }
            eventBus.emit('combat:bossPhase', {
              bossId: String(ev.payload.bossId ?? boss?.id ?? ''),
              fromPhase: Number(ev.payload.fromPhase ?? 1),
              toPhase: Number(ev.payload.toPhase ?? 2),
              hpPct: Number(ev.payload.hpPct ?? 100),
            });
          } else if (ev.type === 'combat.boss.break') {
            const boss = this.liveEnemies.find((e) => e.boss && e.hp > 0);
            if (boss) {
              this.worldFx?.playBurst('fx.ui.combat.counter_ring', boss.sprite.x, boss.sprite.y - 24, {
                critical: true,
              });
              this.worldFx?.playBurst('fx.skill.rt.isocenter_pillar', boss.sprite.x, boss.sprite.y - 24, {
                critical: true,
                scale: 1.25,
              });
              this.worldFx?.playBurst('fx.boss.lord_scatter.barrier_shatter', boss.sprite.x, boss.sprite.y - 24, {
                critical: true,
                scale: 1.15,
              });
              this.worldFx?.playBurst('fx.combat.boss.sunburst', boss.sprite.x, boss.sprite.y - 24, {
                critical: true,
              });
              this.worldFx?.triggerCameraShake(0.002, 120, 'ult');
            }
            eventBus.emit('combat:counterWindow', {
              bossId: String(ev.payload.bossId ?? boss?.id ?? ''),
              active: true,
              durationMs: Number(ev.payload.counterDurationMs ?? 1200),
            });
            eventBus.emit('toast:show', {
              message: ev.payload.counterCancelled
                ? getLocale() === 'en'
                  ? 'COUNTER CANCEL! (+50% DMG · 3s STUN)'
                  : 'เคาน์เตอร์สำเร็จ! (+50% DMG · Stun 3 วิ)'
                : getLocale() === 'en'
                  ? 'COUNTER WINDOW! (1.35x DMG)'
                  : 'เกราะแตก! โอกาสโต้กลับ (1.35× DMG)',
              tone: 'success',
            });
          } else if (ev.type === 'combat.skill.rejected') {
            const r = String(ev.payload.reason ?? '');
            eventBus.emit('combat:skillRejected', {
              actorId: String(ev.payload.actorId ?? 'player'),
              skillId: String(ev.payload.skillId ?? ''),
              reason: r,
              remainingMs: ev.payload.remainingMs as number | undefined,
            });
            if (
              r === 'insufficient_gauge' ||
              r === 'insufficient_energy' ||
              r === 'out_of_range' ||
              r === 'on_cooldown'
            ) {
              eventBus.emit('toast:show', { message: `Combat: ${r}`, tone: 'warning' });
            }
          }
          if (ev.type === 'combat.hit' || ev.type === 'combat.crit') {
            const src = String(ev.payload.sourceId ?? '');
            const tgt = String(ev.payload.targetId ?? '');
            if (tgt && tgt !== 'player') this.lastHitAtMsByEntity.set(tgt, time);
            if (src === 'fellow.dr_keng') this.partyContrib.kengHintsAndStrikes += 1;
            else if (src === 'fellow.sompong') this.partyContrib.sompongAssists += 1;
          }
        }
      }

      // Sync CombatCore enemy/fellow positions, dynamic spawns, mob HP bars, telegraphs & overlays on 20Hz ticks
      const v2Snap = steps.length > 0 ? steps[steps.length - 1].snapshot : null;
      if (v2Snap) {
        this.syncDynamicCombatEnemies(v2Snap.entities);
        this.drainPendingWaveSpawns();
        for (const enemy of this.liveEnemies) {
          const ent = this.combatCore.getEntity(enemy.id);
          if (!ent || enemy.hp <= 0) continue;
          if (time < (this.hitStopUntilByEntity.get(enemy.id) ?? 0)) continue;
          enemy.sprite.setPosition(Math.round(ent.x), Math.round(ent.y)).setDepth(ent.y);
          enemy.sprite.setAlpha(ent.phased ? 0.35 : 1);
          const barY = Math.round(ent.y) - (enemy.boss ? 56 : 36);
          const barW = enemy.boss ? 44 : 28;
          enemy.hpBg.setPosition(Math.round(ent.x), barY);
          enemy.hpFill.setPosition(Math.round(ent.x) - barW / 2, barY);
        }

        let reticleTarget = this.lockedTargetId ? this.combatCore.getEntity(this.lockedTargetId) : undefined;
        if (!reticleTarget || reticleTarget.hp <= 0 || reticleTarget.stealthed || reticleTarget.phased) {
          let bestDist = Infinity;
          reticleTarget = undefined;
          for (const e of v2Snap.entities) {
            if (e.team !== 'enemy' || e.hp <= 0 || e.stealthed || e.phased) continue;
            const d = Math.hypot(e.x - this.player.x, e.y - this.player.y);
            if (d < bestDist) {
              bestDist = d;
              reticleTarget = e;
            }
          }
        }
        this.worldFx?.syncTargetReticle(
          reticleTarget && reticleTarget.hp > 0
            ? { x: reticleTarget.x, y: reticleTarget.y, radiusPx: reticleTarget.radiusPx, isBoss: reticleTarget.isBoss }
            : null,
        );
        if (this.worldFx?.syncMobHpBars) {
          const mobBars: Array<{
            id: string;
            name: string;
            x: number;
            y: number;
            hp: number;
            maxHp: number;
            isBoss: boolean;
            isElite?: boolean;
            isTargeted: boolean;
            lastHitAtMs?: number;
          }> = [];
          for (const e of v2Snap.entities) {
            if (e.team !== 'enemy' || e.hp <= 0 || e.isBoss) continue;
            mobBars.push({
              id: e.id,
              name: e.name,
              x: e.x,
              y: e.y,
              hp: e.hp,
              maxHp: e.maxHp,
              isBoss: e.isBoss,
              isElite: e.isElite,
              isTargeted: e.id === reticleTarget?.id,
              lastHitAtMs: this.lastHitAtMsByEntity.get(e.id),
            });
          }
          this.worldFx.syncMobHpBars(mobBars, time);
        }
        this.worldFx?.syncTelegraphs(v2Snap.telegraphs, v2Snap.tick);
        this.worldFx?.syncStatusOverlays(v2Snap.entities);
        if (import.meta.env.VITE_TEST_HOOKS === '1' && this.aiDebugEnabled) {
          this.renderAiDebugOverlay();
        }
      }

      if (this.waveBreakUntilMs > 0) {
        if (time >= this.waveBreakUntilMs) {
          this.waveBreakUntilMs = 0;
          this.spawnStageEnemies(this.stageIndex);
          this.rebuildCombatCoreForStage();
          this.combatCore?.grantWaveBreakEnergyBonus();
          this.emitHudSnapshot();
        }
      } else if (
        !this.chestWaiting &&
        this.pendingWaveSpawns.length === 0 &&
        this.liveEnemies.length > 0 &&
        this.liveEnemies.every((e) => e.hp <= 0)
      ) {
        this.onStageCleared(time);
        if (!this.chestWaiting && this.waveBreakUntilMs === 0) {
          this.rebuildCombatCoreForStage();
        }
      }
    }

    this.checkShutterInteractions();
    this.collectNearbyFloorDrops();
    if (
      this.chestWaiting &&
      !this.chestOpened &&
      this.chestSprite &&
      Math.hypot(this.player.x - this.chestSprite.x, this.player.y - this.chestSprite.y) <= 44
    ) {
      this.openBossChest();
      return;
    }

    let frameIdx: number;
    if (vec.x !== 0 || vec.y !== 0) {
      this.facing = Math.abs(vec.x) > Math.abs(vec.y) ? (vec.x < 0 ? 2 : 3) : vec.y < 0 ? 1 : 0;
      frameIdx = this.facing * 4 + (Math.floor(time / 130) % 4);
    } else {
      frameIdx = this.facing * 4;
    }
    this.player.setFrame(frameIdx).setDepth(this.player.y);
    this.playerShadow.setPosition(this.player.x, this.player.y - 1).setDepth(this.player.y - 1);

    const tex = this.textures.exists('paper-doll-layers') ? this.textures.get('paper-doll-layers') : null;
    this.dollLayers.forEach((entry, idx) => {
      entry.sprite.setPosition(this.player.x, this.player.y).setDepth(this.player.y + 0.01 * (idx + 1));
      const fn = `${entry.layerKey}_${frameIdx}`;
      if (tex?.has(fn)) entry.sprite.setFrame(fn);
    });

    if (this.leadDomeSprite) {
      const hasDome = fellowSystem.getActiveFellows().some((f) => f.role === 'tank') || time < this.leadShieldUntilMs;
      this.leadDomeSprite
        .setVisible(hasDome)
        .setPosition(this.player.x, this.player.y - 14)
        .setAlpha(time < this.leadShieldUntilMs ? 0.55 : 0.25)
        .setDepth(this.player.y + 2);
    }

    // Orbit AI Fellows smoothly (or sync CombatCore fellow coords when V2 active)
    this.fellowSprites.forEach((f, idx) => {
      const v2Ent = this.combatCore?.getEntity(f.id);
      if (v2Ent && this.combatCore) {
        f.sprite.x += (v2Ent.x - f.sprite.x) * Math.min(1, delta * 0.015);
        f.sprite.y += (v2Ent.y - f.sprite.y) * Math.min(1, delta * 0.015);
      } else {
        const offsetX = -22 - idx * 14;
        const offsetY = idx === 0 ? -10 : idx === 1 ? 12 : -2;
        const targetX = Phaser.Math.Clamp(this.player.x + offsetX, 20, 900);
        const targetY = Phaser.Math.Clamp(this.player.y + offsetY, 36, 260);
        f.sprite.x += (targetX - f.sprite.x) * Math.min(1, delta * 0.008);
        f.sprite.y += (targetY - f.sprite.y) * Math.min(1, delta * 0.008);
      }
      f.sprite.setFrame(f.roleIndex * 16 + this.facing * 4).setDepth(f.sprite.y);
    });

    if (!this.combatCore) {
      this.updateStageAdvancement();
      this.updateEnemiesAndHazards(time);

      // Mali <65% auto-heal check (V2 uses AiFellowController inside CombatCore)
      const heal = fellowSystem.shouldAutoHeal(this.shield, this.maxShield, this.lastHealAtMs, time);
      if (heal > 0) {
        this.lastHealAtMs = time;
        this.shield = Math.min(this.maxShield, this.shield + heal);
        this.spawnFloatingTag(this.player.x, this.player.y - 28, `+${heal} SHIELD`, '#6fe3c1');
        eventBus.emit('audio:play', { cue: 'step_ok' });
      }
    }

    this.hudSyncClockMs += delta;
    if (this.hudSyncClockMs >= 160) {
      this.hudSyncClockMs = 0;
      this.emitHudSnapshot();
    }
  }

  private renderAiDebugOverlay(): void {
    if (import.meta.env.VITE_TEST_HOOKS !== '1') return;
    if (!this.aiDebugEnabled || !this.combatCore) {
      this.aiDebugGraphic?.clear();
      for (const t of this.aiDebugTexts) t.setVisible(false);
      return;
    }
    if (!this.aiDebugGraphic) {
      this.aiDebugGraphic = this.add.graphics().setDepth(960);
    }
    this.aiDebugGraphic.clear();
    const dbg = this.combatCore.getAiDebugState();

    while (this.aiDebugTexts.length < dbg.mobs.length + 1) {
      this.aiDebugTexts.push(
        createThaiText(this, 0, 0, '', { preset: 'caption', fontSize: '6px', color: '#ffd447' }).setDepth(961),
      );
    }
    this.aiDebugTexts[0]
      .setPosition(this.player.x - 30, this.player.y - 36)
      .setText(`TKN ${dbg.tokensUsed}/${dbg.tokensMax}`)
      .setVisible(true);

    dbg.mobs.forEach((m, i) => {
      const mobEnt = this.combatCore?.getEntity(m.id);
      const lbl = this.aiDebugTexts[i + 1];
      if (!mobEnt || mobEnt.hp <= 0) {
        lbl.setVisible(false);
        return;
      }
      lbl
        .setPosition(mobEnt.x - 18, mobEnt.y - 32)
        .setText(`${m.state}`)
        .setVisible(true);
      const tgt = m.targetId ? this.combatCore?.getEntity(m.targetId) : undefined;
      if (tgt) {
        this.aiDebugGraphic!.lineStyle(1, 0xef4d65, 0.7);
        this.aiDebugGraphic!.lineBetween(mobEnt.x, mobEnt.y, tgt.x, tgt.y);
      }
      if (m.waypoints.length > 0) {
        this.aiDebugGraphic!.lineStyle(1, 0x56c9ff, 0.7);
        let px = mobEnt.x;
        let py = mobEnt.y;
        for (const wp of m.waypoints) {
          this.aiDebugGraphic!.lineBetween(px, py, wp.x, wp.y);
          px = wp.x;
          py = wp.y;
        }
      }
    });
  }

  public getDungeonState(): {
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
  } {
    const snap = this.combatCore?.getSnapshot();
    const dbg = this.combatCore?.getAiDebugState();
    return {
      dungeonId: this.dungeonDef.id,
      stage: this.stageIndex + 1,
      shield: this.shield,
      maxShield: this.maxShield,
      energy: snap?.energy,
      maxEnergy: snap?.maxEnergy,
      enemiesRemaining: this.liveEnemies.filter((e) => e.hp > 0).length,
      burstActive: Boolean(this.activeBurst),
      activeBurstId: this.activeBurst?.id ?? null,
      cleared: this.cleared,
      hitsTaken: this.hitsTaken,
      playerX: Math.round(this.player?.x ?? 0),
      combatV2Active: Boolean(this.combatCore),
      alaraFocus: snap?.alaraFocus,
      ultGauge: snap?.ultGauge,
      dashCharges: snap?.dashCharges,
      lockedTargetId: snap?.lockedTargetId ?? this.lockedTargetId,
      tokensUsed: dbg?.tokensUsed,
      tokensMax: dbg?.tokensMax,
      aiStates: dbg?.mobs.map((m) => m.state),
    };
  }

  public devSetHpEn(hp: number, en?: number): boolean {
    if (import.meta.env.VITE_TEST_HOOKS !== '1') return false;
    this.shield = Math.max(0, Math.min(this.maxShield, Math.round(hp)));
    this.combatCore?.setPlayerHpEn(hp, en);
    this.lastV2Snap = null;
    this.lastHudSig = '';
    this.emitHudSnapshot();
    return true;
  }

  public devResetCooldowns(): void {
    if (import.meta.env.VITE_TEST_HOOKS !== '1') return;
    hotbarSystem.resetCooldowns();
    this.combatCore?.resetCooldowns();
    this.lastPlayerShotMs = 0;
    this.lastDashAtMs = -9999;
  }

  public devSpawnWave(waveIndex: number): boolean {
    if (import.meta.env.VITE_TEST_HOOKS !== '1') return false;
    const idx = Math.max(0, Math.min(this.dungeonDef.stages.length - 1, Math.floor(waveIndex)));
    this.stageIndex = idx;
    this.spawnStageEnemies(idx);
    this.rebuildCombatCoreForStage();
    this.emitHudSnapshot();
    return true;
  }

  public devJumpBossPhase(phase: 1 | 2 | 3): boolean {
    if (import.meta.env.VITE_TEST_HOOKS !== '1') return false;
    const boss = this.liveEnemies.find((e) => e.boss && e.hp > 0);
    if (!boss) return false;
    const pct = phase === 1 ? 0.95 : phase === 2 ? 0.65 : 0.28;
    const nextHp = Math.max(1, Math.round(boss.maxHp * pct));
    boss.hp = nextHp;
    const ent = this.combatCore?.getEntity(boss.id);
    if (ent) ent.hp = nextHp;
    const barW = boss.boss ? 44 : 28;
    boss.hpFill.width = Math.max(0, Math.round((boss.hp / boss.maxHp) * barW));
    this.emitHudSnapshot();
    return true;
  }

  public devSetSeed(seed: number): boolean {
    if (import.meta.env.VITE_TEST_HOOKS !== '1') return false;
    this.combatCore?.setSeed(seed);
    return true;
  }

  private buildTileLayers(): void {
    const map = this.make.tilemap({
      tileWidth: this.walkGrid.tileWidth,
      tileHeight: this.walkGrid.tileHeight,
      width: this.walkGrid.width,
      height: this.walkGrid.height,
    });
    const tileset = map.addTilesetImage('hospital-tiles', 'hospital-tiles', 16, 16, 1, 2);
    if (!tileset) return;

    const groundData = this.mapData.layers.find((l) => l.name === 'Ground')?.data ?? [];
    const colData = this.mapData.layers.find((l) => l.name === 'Collision')?.data ?? [];

    const ground = map.createBlankLayer('Ground', tileset, 0, 0);
    const col = map.createBlankLayer('Collision', tileset, 0, 0);
    if (!ground || !col) return;
    ground.setDepth(-10).setTint(0x6b7fa8);

    for (let i = 0; i < groundData.length; i++) {
      const tx = i % this.walkGrid.width;
      const ty = Math.floor(i / this.walkGrid.width);
      if (groundData[i] > 0) ground.putTileAt(groundData[i] - 1, tx, ty);
      if (colData[i] > 0) col.putTileAt(0, tx, ty);
    }
    col.setCollisionBetween(0, 16).setVisible(false);
    this.collisionLayer = col;

    // Chamber Roman banners cleanly above doorways
    this.dungeonDef.stages.forEach((st, idx) => {
      const centerX = Math.round((st.arenaBounds.minX + st.arenaBounds.maxX) / 2);
      createThaiText(this, centerX, 24, `Chamber ${idx + 1}`, {
        preset: 'caption',
        fontSize: '8px',
        color: '#88c8ff',
        stroke: '#101830',
        strokeThickness: 2,
      })
        .setOrigin(0.5)
        .setDepth(-4);
    });
  }

  private buildShutterSwitches(): void {
    const objects = this.mapData.layers.find((l) => l.name === 'Objects')?.objects ?? [];
    for (const obj of objects) {
      if (obj.type !== 'zone_prop' || !obj.name.startsWith('shutter-')) continue;
      const sx = Math.round(obj.x + (obj.width ?? 16) / 2);
      const sy = Math.round(obj.y + (obj.height ?? 16) / 2);
      const label = obj.name === 'shutter-a' ? 'Shutter A' : 'Shutter B';
      const plate = this.add.rectangle(sx, sy, 18, 18, 0x1d3c6a, 0.92).setStrokeStyle(1.5, 0xffd447).setDepth(-5);
      const text = createThaiText(this, sx, sy - 14, label, {
        preset: 'caption',
        fontSize: '7px',
        color: '#ffd447',
        stroke: '#101830',
        strokeThickness: 2,
      })
        .setOrigin(0.5)
        .setDepth(-4);
      this.shutters.push({ id: obj.name, label, x: sx, y: sy, solved: false, plate, text });
    }
  }

  private checkShutterInteractions(): void {
    if (this.stageIndex !== 1 || this.shutters.length === 0) return;
    for (const s of this.shutters) {
      if (s.solved) continue;
      if (Math.hypot(this.player.x - s.x, this.player.y - s.y) <= 24) {
        s.solved = true;
        s.plate.setFillStyle(0x4ce08a, 0.95).setStrokeStyle(1.5, 0xffffff);
        s.text.setText(`${s.label} OK`).setColor('#4ce08a');
        this.shield = Math.min(this.maxShield, this.shield + 10);
        if (this.combatCore) {
          this.combatCore.getPlayer().hp = this.shield;
        }
        this.worldFx?.playBurst('fx.skill.common.calm_wave', s.x, s.y);
        this.spawnFloatingTag(s.x, s.y - 16, `${s.label} +10`, '#4ce08a');
        const allSolved = this.shutters.every((x) => x.solved);
        if (allSolved) {
          eventBus.emit('toast:show', {
            message:
              getLocale() === 'en'
                ? 'Collimator Shutters A/B Aligned! -25% Scatter Hazard'
                : 'บีบ Collimator Shutter A/B ครบ! ลดอันตราย Scatter ลง 25%',
            tone: 'success',
          });
        }
        this.emitHudSnapshot();
      }
    }
  }

  private spawnPlayerAndFellows(): void {
    const objects = this.mapData.layers.find((l) => l.name === 'Objects')?.objects ?? [];
    const sp = objects.find((o) => o.type === 'spawn');
    const startX = sp ? Math.round(sp.x + 8) : 72;
    const startY = sp ? Math.round(sp.y + 8) : 152;
    this.playerShadow = this.add.ellipse(startX, startY, 14, 5, 0x0b1228, 0.38).setDepth(startY - 1);
    this.player = this.physics.add
      .sprite(startX, startY, 'hospital-chars', 12)
      .setOrigin(0.5, 1)
      .setCollideWorldBounds(true)
      .setSize(12, 8)
      .setOffset(10, 38)
      .setDepth(startY);

    const activeLayers = equipmentSystem.getSummary().visibleLayers;
    this.dollLayers = [];
    if (this.textures.exists('paper-doll-layers')) {
      for (const layerKey of [
        'uniform-coat',
        'footwear-white',
        'apron-lead',
        'dosimeter-osl',
        'eyewear-glasses',
        'tool-pointer',
        'headwear-cap',
        'badge-aura',
      ]) {
        const img = this.add
          .image(startX, startY, 'paper-doll-layers', `${layerKey}_12`)
          .setOrigin(0.5, 1)
          .setVisible(activeLayers.includes(layerKey));
        this.dollLayers.push({ layerKey, sprite: img });
      }
    }

    if (this.textures.exists('dungeon-crypt')) {
      this.leadDomeSprite = this.add
        .image(startX, startY - 14, 'dungeon-crypt', 'fx-lead-dome')
        .setDisplaySize(38, 38)
        .setAlpha(0.25);
    }

    this.physics.add.collider(this.player, this.collisionLayer);
    this.cameras.main.startFollow(this.player, true, 0.16, 0.16);

    const team = fellowSystem.getActiveFellows();
    this.fellowSprites = team.map((f, idx) => {
      const spr = this.add
        .sprite(startX - 18 - idx * 12, startY + (idx % 2 === 0 ? -8 : 10), 'hospital-chars', f.roleIndex * 16 + 12)
        .setOrigin(0.5, 1)
        .setAlpha(0.92);
      return { id: f.id, roleIndex: f.roleIndex, sprite: spr };
    });
  }

  private getActiveEnemyCap(): number {
    if (typeof window !== 'undefined' && (window.innerWidth <= 900 || navigator.maxTouchPoints > 0)) {
      return 8;
    }
    return 12;
  }

  private resolveSpawnPointFarFromPlayer(rawX: number, rawY: number): { x: number; y: number } {
    const px = this.player?.x ?? 160;
    const py = this.player?.y ?? 224;
    const minDist = this.dungeonDef.id === 'dungeon.noise_lab' ? 160 : 64; // >=5 tiles in Noise Lab
    let sx = rawX;
    let sy = rawY;
    const dx = sx - px;
    const dy = sy - py;
    const dist = Math.hypot(dx, dy);
    if (dist < minDist) {
      const ang = dist > 1 ? Math.atan2(dy, dx) : 0;
      const mapW = this.walkGrid ? this.walkGrid.width * this.walkGrid.tileWidth - 48 : 880;
      const mapH = this.walkGrid ? this.walkGrid.height * this.walkGrid.tileHeight - 48 : 420;
      sx = Phaser.Math.Clamp(Math.round(px + Math.cos(ang) * minDist), 48, mapW);
      sy = Phaser.Math.Clamp(Math.round(py + Math.sin(ang) * minDist), 48, mapH);
    }
    return { x: sx, y: sy };
  }

  private createLiveEnemyVisual(params: {
    id: string;
    kind: string;
    name: string;
    spriteKeyFallback: string;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    scatterRateMs: number;
    boss: boolean;
  }): void {
    if (this.liveEnemies.some((e) => e.id === params.id)) return;
    if (!this.encounteredKinds.includes(params.kind)) {
      this.encounteredKinds.push(params.kind);
    }
    const spec = getMonsterSpec(params.kind);
    const desiredTex = spec?.spriteKey;
    const texKey =
      desiredTex && this.textures.exists(desiredTex)
        ? desiredTex
        : this.textures.exists('dungeon-crypt')
          ? 'dungeon-crypt'
          : 'ui-atlas';
    const framePrefix = spec?.framePrefix ?? params.spriteKeyFallback;
    const texObj = this.textures.get(texKey);
    const frame = texKey !== 'ui-atlas' && texObj.has(`${framePrefix}-0`) ? `${framePrefix}-0` : undefined;
    const spr = this.add
      .image(params.x, params.y, texKey, frame)
      .setOrigin(0.5, 1)
      .setDepth(params.y)
      .setScale(1)
      .setInteractive({ useHandCursor: true });
    spr.on('pointerdown', () => {
      if (this.burstPaused || this.cleared || this.defeated) return;
      const live = this.liveEnemies.find((x) => x.id === params.id && x.hp > 0);
      if (!live) return;
      this.lockedTargetId = params.id;
      this.autoApproachTargetId = params.id;
      this.localController?.queueAction('set_target', { targetId: params.id });
      this.emitHudSnapshot();
    });

    const barW = params.boss ? 44 : 28;
    const barOffset = params.boss ? 56 : 36;
    const showLegacyBar = !this.worldFx || params.boss;
    const hpBg = this.add
      .rectangle(params.x, params.y - barOffset, barW, 4, 0x0d152a)
      .setStrokeStyle(1, 0x141a33)
      .setVisible(showLegacyBar)
      .setDepth(900);
    const hpFill = this.add
      .rectangle(params.x - barW / 2, params.y - barOffset, barW, 4, params.boss ? 0xef4d65 : 0x5fb5ff)
      .setOrigin(0, 0.5)
      .setVisible(showLegacyBar)
      .setDepth(901);

    this.liveEnemies.push({
      id: params.id,
      kind: params.kind,
      name: params.name,
      hp: params.hp,
      maxHp: params.maxHp,
      boss: params.boss,
      spriteKey: framePrefix,
      sprite: spr,
      hpBg,
      hpFill,
      scatterRateMs: params.scatterRateMs,
      nextAttackAtMs: this.time.now + 1100,
      stunUntilMs: 0,
    });
    this.worldFx?.playBurst('fx.combat.enemy.spawn_portal', params.x, params.y, { scale: params.boss ? 1.2 : 0.9 });
  }

  private syncDynamicCombatEnemies(entities: ReadonlyArray<CombatEntityState>): void {
    for (const ent of entities) {
      if (ent.team !== 'enemy' || ent.hp <= 0) continue;
      if (this.liveEnemies.some((e) => e.id === ent.id)) continue;
      const spec = getMonsterSpec(ent.kind);
      const isEn = getLocale() === 'en';
      this.createLiveEnemyVisual({
        id: ent.id,
        kind: ent.kind,
        name: spec ? (isEn ? spec.nameEn : spec.nameTh) : ent.name,
        spriteKeyFallback: spec?.framePrefix ?? 'enemy-noise-slime',
        x: Math.round(ent.x),
        y: Math.round(ent.y),
        hp: ent.hp,
        maxHp: ent.maxHp,
        scatterRateMs: spec?.attackCooldownMs ?? 2400,
        boss: ent.isBoss,
      });
    }
  }

  private drainPendingWaveSpawns(): void {
    if (this.pendingWaveSpawns.length === 0 || !this.combatCore) return;
    const cap = this.getActiveEnemyCap();
    const living = this.liveEnemies.filter((e) => e.hp > 0).length;
    if (living >= cap) return;
    const slots = Math.min(cap - living, this.pendingWaveSpawns.length);
    const scaling = fellowSystem.getPartyScaling(1).enemyHpMultiplier;
    const advMult = this.difficulty === 'advanced' ? 1.4 : 1;
    const isEn = getLocale() === 'en';
    const curTick = this.combatCore.getSnapshot().tick;
    for (let i = 0; i < slots; i++) {
      const next = this.pendingWaveSpawns.shift()!;
      const pos = this.resolveSpawnPointFarFromPlayer(next.x, next.y);
      const scaledHp = Math.round(next.maxHp * scaling);
      this.createLiveEnemyVisual({
        id: next.id,
        kind: next.kind,
        name: isEn ? next.nameEn : next.nameTh,
        spriteKeyFallback: next.sprite,
        x: pos.x,
        y: pos.y,
        hp: Math.round(scaledHp * advMult),
        maxHp: Math.round(scaledHp * advMult),
        scatterRateMs: next.scatterRateMs,
        boss: next.boss,
      });
      const spec = getMonsterSpec(next.kind);
      this.combatCore.addEnemyEntity({
        id: next.id,
        kind: next.kind,
        name: isEn ? next.nameEn : next.nameTh,
        team: 'enemy',
        isBoss: next.boss,
        x: pos.x,
        y: pos.y,
        facingDeg: 180,
        radiusPx: next.boss ? 20 : spec?.sizeTier === 'miniboss_48' ? 18 : 12,
        hp: scaledHp,
        maxHp: scaledHp,
        tempShield: 0,
        armor: spec?.armor ?? 10,
        poise: 0,
        maxPoise: spec?.maxPoise ?? 24,
        breakGauge: 0,
        usesBreakGauge: Boolean(spec?.usesBreakGauge),
        stealthed: Boolean(spec?.startsStealthed),
        spawnInvulnUntilTick: this.dungeonDef.id === 'dungeon.noise_lab' ? curTick + 12 : 0,
        exposedUntilTick: 0,
        iframeUntilTick: 0,
        counterWindowUntilTick: 0,
        stunnedUntilTick: 0,
        weaknessTags: spec?.weaknessTags ?? [],
        resistTags: spec?.resistTags ?? [],
        statusImmunities: spec?.statusImmunities ?? [],
        statuses: [],
      });
    }
  }

  private spawnStageEnemies(stageIdx: number): void {
    for (const old of this.liveEnemies) {
      old.sprite.destroy();
      old.hpBg.destroy();
      old.hpFill.destroy();
    }
    for (const h of this.hazards) h.graphic.destroy();
    this.hazards = [];
    this.liveEnemies = [];
    this.pendingWaveSpawns = [];

    const stage = this.dungeonDef.stages[stageIdx];
    if (!stage) return;

    const scaling = fellowSystem.getPartyScaling(1).enemyHpMultiplier;
    const isEn = getLocale() === 'en';
    const cap = this.getActiveEnemyCap();

    stage.enemies.forEach((e, idx) => {
      if (idx >= cap) {
        this.pendingWaveSpawns.push(e);
        return;
      }
      const pos = this.resolveSpawnPointFarFromPlayer(e.x, e.y);
      const scaledHp = Math.round(e.maxHp * scaling);
      this.createLiveEnemyVisual({
        id: e.id,
        kind: e.kind,
        name: isEn ? e.nameEn : e.nameTh,
        spriteKeyFallback: e.sprite,
        x: pos.x,
        y: pos.y,
        hp: scaledHp,
        maxHp: scaledHp,
        scatterRateMs: e.scatterRateMs,
        boss: e.boss,
      });
    });
  }

  private bindEvents(): void {
    this.bag.trackCleanup(
      eventBus.on('fx:play', (payload) => {
        if (!this.scene.isActive() || !this.worldFx) return;
        const binding = fxBindingRegistry.get(payload.fxId);
        const layer = payload.layer ?? binding?.layer ?? 'world_actor_over';
        if (layer === 'world_floor' || layer === 'world_actor_over') {
          this.worldFx.playBurst(payload.fxId, payload.x, payload.y, {
            layer,
            scale: payload.scale,
            critical: payload.critical,
          });
        }
      }),
    );
    if (import.meta.env.VITE_TEST_HOOKS === '1') {
      this.bag.trackCleanup(
        eventBus.on('debug:toggle-physics', () => {
          if (!this.scene.isActive()) return;
          this.aiDebugEnabled = !this.aiDebugEnabled;
          this.renderAiDebugOverlay();
        }),
      );
    }

    this.bag.trackCleanup(
      eventBus.on('player:interact-trigger', () => {
        if (!this.scene.isActive() || this.burstPaused || this.cleared) return;
        if (this.chestWaiting && !this.chestOpened) {
          this.openBossChest();
          return;
        }
        if (this.localController) {
          this.localController.queueAction('primary_attack');
        } else {
          this.firePlayerCollimatorRay();
        }
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('input:escape', () => {
        if (!this.scene.isActive() || this.burstPaused || this.cleared) return;
        if (this.lockedTargetId || this.autoApproachTargetId) {
          this.lockedTargetId = null;
          this.autoApproachTargetId = null;
          this.localController?.queueAction('clear_target');
          this.emitHudSnapshot();
        }
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('dungeon:combatAction', ({ action, direction }) => {
        if (!this.scene.isActive()) return;
        if (
          this.chestWaiting &&
          !this.chestOpened &&
          (action === 'interact' || action === 'shoot' || action === 'primaryAttack')
        ) {
          this.openBossChest();
          return;
        }
        if ((action === 'shoot' || action === 'primaryAttack') && !this.burstPaused && !this.cleared) {
          if (this.localController) this.localController.queueAction('primary_attack');
          else this.firePlayerCollimatorRay();
        } else if (action === 'dodge' && !this.burstPaused && !this.cleared) {
          if (this.localController) this.localController.queueAction('dash');
          else this.performDash();
        } else if (action === 'cycleTarget' && !this.burstPaused && !this.cleared) {
          if (this.localController) this.localController.queueAction('cycle_target', { direction: direction ?? 1 });
          else this.cycleActiveTarget(direction ?? 1);
        } else if (action === 'clearTarget' && !this.burstPaused && !this.cleared) {
          this.lockedTargetId = null;
          this.autoApproachTargetId = null;
          this.localController?.queueAction('clear_target');
          this.emitHudSnapshot();
        } else if (action === 'ult' && !this.burstPaused && !this.cleared) {
          if (this.localController) this.localController.queueAction('ult');
        } else if (action === 'retreat') {
          eventBus.emit('scene:navigate', {
            target: 'HospitalWorldScene',
            data: { zoneId: this.dungeonDef.returnZone ?? 'zone_garden', spawnName: 'from_crypt' },
          });
        } else if (action === 'replay') {
          eventBus.emit('scene:navigate', {
            target: 'DungeonScene',
            data: {
              dungeonId: this.dungeonDef.id,
              difficulty: this.difficulty,
              stageIndex: this.defeated ? this.checkpointStageIndex : 0,
            },
          });
        }
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('hotbar:triggerSlot', ({ slotIndex }) => {
        if (!this.scene.isActive() || this.burstPaused || this.cleared) return;
        const res = hotbarSystem.useSlot(slotIndex, Date.now(), { x: this.player.x, y: this.player.y });
        if (!res.fired) {
          if (res.reason === 'on_cooldown' && res.remainingMs) {
            const sec = (res.remainingMs / 1000).toFixed(1);
            eventBus.emit('toast:show', {
              message: getLocale() === 'en' ? `Cooldown: ${sec}s` : `สกิลกำลังคูลดาวน์ (${sec} วิ)`,
              tone: 'warning',
            });
          } else if (res.reason === 'out_of_stock') {
            eventBus.emit('toast:show', {
              message: getLocale() === 'en' ? 'Out of utility items!' : 'ไอเทมช่อง Utility หมด!',
              tone: 'warning',
            });
          }
          eventBus.emit('combat:skillRejected', {
            actorId: 'player',
            skillId: res.skillId ?? res.itemId ?? '',
            reason: res.reason ?? 'unknown',
            remainingMs: res.remainingMs,
          });
          return;
        }
        if (res.isConsumable && res.itemId) {
          const hpRestored = res.hpRestorePct ? Math.max(1, Math.round(this.maxShield * res.hpRestorePct)) : 0;
          const enRestored = res.energyRestore ?? 0;
          if (hpRestored > 0) {
            this.shield = Math.min(this.maxShield, this.shield + hpRestored);
          }
          if (this.combatCore) {
            const p = this.combatCore.getPlayer();
            const curEn = this.combatCore.getSnapshot().energy;
            this.combatCore.setPlayerHpEn(
              hpRestored > 0 ? Math.min(this.maxShield, p.hp + hpRestored) : p.hp,
              enRestored > 0 ? Math.min(100, curEn + enRestored) : curEn,
            );
          }
          if (hpRestored > 0) {
            this.worldFx?.playDamageNumber?.(this.player.x, this.player.y - 28, hpRestored, 'heal');
          }
          if (enRestored > 0) {
            this.spawnFloatingTag(this.player.x, this.player.y - 38, `+${enRestored} EN`, '#52cfff');
          }
          eventBus.emit('combat:consumableUsed', {
            itemId: res.itemId,
            hpRestored,
            enRestored,
            cooldownMs: equipmentSystem.getItem(res.itemId)?.cooldownMs ?? 12000,
          });
          this.emitHudSnapshot();
          return;
        }
        if (!res.skillId) return;
        if (this.localController) {
          this.localController.queueAction('skill_slot', { slotIndex, skillId: res.skillId });
        } else {
          const spec = this.effectRegistry.resolveSkillEffects(res.skillId)[0];
          if (spec?.type === 'heal' || spec?.type === 'cleanse') {
            this.shield = Math.min(this.maxShield, this.shield + 28);
            this.spawnFloatingTag(this.player.x, this.player.y - 28, '+28 SHIELD', '#6fe3c1');
          } else if (spec?.type === 'shield' || spec?.type === 'buff') {
            this.leadShieldUntilMs = this.time.now + 4500;
            this.spawnFloatingTag(this.player.x, this.player.y - 28, 'LEAD SHIELD!', '#88c8ff');
          } else {
            this.firePlayerCollimatorRay(true);
          }
        }
        this.emitHudSnapshot();
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('dungeon:burstAnswer', ({ choiceIndex, timedOut }) => {
        if (!this.scene.isActive() || !this.activeBurst) return;
        const burst = this.activeBurst;
        this.activeBurst = null;
        this.burstPaused = false;
        inputManager.setLocked(false);

        const boss = this.liveEnemies.find((e) => e.boss && e.hp > 0);
        const solved = !timedOut && choiceIndex === burst.correctIndex;
        if (boss && this.combatCore) {
          this.combatCore.resolveClinicalBurst(boss.id, solved);
        }
        if (solved) {
          this.burstSolvedCount += 1;
          eventBus.emit('audio:play', { cue: 'level_up' });
          if (boss) {
            boss.stunUntilMs = this.time.now + 2400;
            if (this.combatCore) {
              const ent = this.combatCore.getEntity(boss.id);
              if (ent && ent.hp > 0) {
                ent.hp = Math.max(1, ent.hp - 55);
                boss.hp = ent.hp;
                const barW = boss.boss ? 44 : 28;
                boss.hpFill.width = Math.max(0, Math.round((boss.hp / boss.maxHp) * barW));
                this.spawnFloatingTag(boss.sprite.x, boss.sprite.y - 26, '-55', '#ffd447');
              }
            } else {
              this.damageEnemy(boss, 55, '#ffd447');
            }
          }
          eventBus.emit('toast:show', {
            message: getLocale() === 'en' ? 'Clinical Barrier Shattered!' : 'ทำลายเกราะคลินิกสำเร็จ! บอสติด Stun!',
            tone: 'success',
          });
        } else {
          this.hitsTaken += 1;
          this.shield = Math.max(5, this.shield - 28);
          if (this.combatCore) {
            this.combatCore.getPlayer().hp = this.shield;
          }
          this.spawnFloatingTag(this.player.x, this.player.y - 26, 'REPEAT DOSE -28', '#ef4d65');
          eventBus.emit('audio:play', { cue: 'error' });
        }
        this.emitHudSnapshot();
      }),
    );
  }

  private firePlayerCollimatorRay(empowered = false): void {
    const now = this.time.now;
    if (!empowered && now - this.lastPlayerShotMs < 240) return;
    this.lastPlayerShotMs = now;

    const target = this.findNearestLivingEnemy();
    const dmg = (empowered ? 44 : 24) + equipmentSystem.getSummary().skillPotencyBonus;
    eventBus.emit('audio:play', { cue: empowered ? 'xray_expose' : 'attack_hit' });

    if (target) {
      this.animateRayBolt(this.player.x, this.player.y - 16, target.sprite.x, target.sprite.y - 12, empowered);
      this.damageEnemy(target, dmg, empowered ? '#ffd447' : '#88c8ff');
    } else {
      const dx = this.facing === 2 ? -60 : this.facing === 3 ? 60 : 0;
      const dy = this.facing === 1 ? -60 : this.facing === 0 ? 60 : 0;
      this.animateRayBolt(this.player.x, this.player.y - 16, this.player.x + dx, this.player.y - 16 + dy, empowered);
    }
  }

  private animateRayBolt(sx: number, sy: number, ex: number, ey: number, empowered = false): void {
    this.worldFx?.playProjectileTravel('fx.combat.skill.photon_burst.travel', sx, sy, ex, ey, {
      scale: empowered ? 1.08 : 0.94,
      durationMs: 220,
      ramp: empowered ? 'GOLD' : 'CYAN',
      critical: empowered,
      impactFxId: empowered ? 'fx.combat.hit.crit' : 'fx.combat.hit.normal',
      impactParticles: empowered ? 8 : 4,
    });
  }

  private findNearestLivingEnemy(): LiveEnemy | null {
    const retargetMax = 200 * 1.5;
    if (this.lockedTargetId) {
      const locked = this.liveEnemies.find((e) => e.id === this.lockedTargetId && e.hp > 0);
      if (locked && Math.hypot(locked.sprite.x - this.player.x, locked.sprite.y - this.player.y) <= retargetMax) {
        return locked;
      }
      this.lockedTargetId = null;
    }
    let best: LiveEnemy | null = null;
    let bestD = retargetMax;
    for (const e of this.liveEnemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.sprite.x - this.player.x, e.sprite.y - this.player.y);
      if (d <= bestD) {
        bestD = d;
        best = e;
      }
    }
    if (best && this.lockedTargetId === null) {
      this.lockedTargetId = best.id;
    }
    return best;
  }

  private performDash(): void {
    const now = this.time.now;
    if (now - this.lastDashAtMs < 1100) return;
    this.lastDashAtMs = now;
    const vec = inputManager.getMovementVector();
    const dx = vec.x !== 0 || vec.y !== 0 ? vec.x : this.facing === 2 ? -1 : this.facing === 3 ? 1 : 0;
    const dy = vec.x !== 0 || vec.y !== 0 ? vec.y : this.facing === 1 ? -1 : this.facing === 0 ? 1 : 0;
    const mag = Math.hypot(dx, dy) || 1;
    const ux = dx / mag;
    const uy = dy / mag;
    let bestX = this.player.x;
    let bestY = this.player.y;
    for (const dist of [12, 24, 38]) {
      const cx = Phaser.Math.Clamp(this.player.x + ux * dist, 24, this.walkGrid.width * this.walkGrid.tileWidth - 24);
      const cy = Phaser.Math.Clamp(this.player.y + uy * dist, 24, this.walkGrid.height * this.walkGrid.tileHeight - 24);
      const tx = Math.floor(cx / this.walkGrid.tileWidth);
      const ty = Math.floor(cy / this.walkGrid.tileHeight);
      if (this.walkGrid.blocked[ty * this.walkGrid.width + tx] === 1) break;
      bestX = cx;
      bestY = cy;
    }
    this.player.setPosition(bestX, bestY);
    this.leadShieldUntilMs = Math.max(this.leadShieldUntilMs, now + 250);
    eventBus.emit('audio:play', { cue: 'step_ok' });
    this.spawnFloatingTag(this.player.x, this.player.y - 24, 'DASH', '#8ef8c8');
  }

  private cycleActiveTarget(direction: 1 | -1 = 1): void {
    const living = this.liveEnemies.filter((e) => e.hp > 0);
    if (living.length === 0) {
      this.lockedTargetId = null;
      return;
    }
    const idx = living.findIndex((e) => e.id === this.lockedTargetId);
    const next =
      idx === -1
        ? direction >= 0
          ? living[0]
          : living[living.length - 1]
        : living[(idx + direction + living.length) % living.length];
    this.lockedTargetId = next.id;
    this.spawnFloatingTag(next.sprite.x, next.sprite.y - 26, '◎ TARGET', '#ffdb72');
    this.emitHudSnapshot();
  }

  private damageEnemy(enemy: LiveEnemy, dmg: number, colorHex: string): void {
    if (enemy.hp <= 0 || this.cleared) return;
    enemy.hp = Math.max(0, enemy.hp - dmg);
    const barW = enemy.boss ? 44 : 28;
    enemy.hpFill.width = Math.max(0, Math.round((enemy.hp / enemy.maxHp) * barW));
    this.spawnFloatingTag(enemy.sprite.x, enemy.sprite.y - 22, `-${dmg}`, colorHex);

    // Check Boss Clinical Barrier triggers (70% & 30% HP in Stage 4)
    if (enemy.boss && enemy.hp > 0) {
      const pct = (enemy.hp / enemy.maxHp) * 100;
      for (const burst of this.dungeonDef.clinicalBursts) {
        if (!this.triggeredBursts.has(burst.id) && pct <= burst.triggerHpPct) {
          this.triggerClinicalBurst(burst);
          break;
        }
      }
    }

    if (enemy.hp === 0) {
      enemy.sprite.setVisible(false);
      enemy.hpBg.setVisible(false);
      enemy.hpFill.setVisible(false);
      if (this.liveEnemies.every((e) => e.hp <= 0)) {
        this.onStageCleared();
      }
    }
    this.emitHudSnapshot();
  }

  private triggerClinicalBurst(burst: ClinicalBurstDef): void {
    this.triggeredBursts.add(burst.id);
    this.activeBurst = burst;
    this.burstPaused = true;
    inputManager.setLocked(true);

    for (const h of this.hazards) h.graphic.destroy();
    this.hazards = [];

    const isEn = getLocale() === 'en';
    const sum = fellowSystem.getTeamSummary();
    eventBus.emit('dungeon:burstPrompt', {
      burstId: burst.id,
      title: isEn ? burst.titleEn : burst.titleTh,
      prompt: isEn ? burst.promptEn : burst.promptTh,
      choices: isEn ? burst.choicesEn : burst.choicesTh,
      hintText: sum.hasHintAi ? (isEn ? burst.hintByDrKengEn : burst.hintByDrKengTh) : null,
      timerSec: fellowSystem.getPartyScaling(1).burstTimerSec,
    });
  }

  private spawnFloorDropOrb(x: number, y: number, itemId: string, qty: number): void {
    const isRare = itemId === 'mat-noise-king-core' || itemId === 'mat-phantom-shard';
    const node = this.add
      .circle(x, y - 6, isRare ? 5 : 4, isRare ? 0xffd447 : 0x52cfff, 0.95)
      .setStrokeStyle(1, 0xffffff)
      .setDepth(y);
    const autoLoot = gameStore.getProfile().settings.autoLoot;
    if (autoLoot) {
      this.tweens.add({
        targets: node,
        x: { from: x, to: this.player.x },
        y: { from: y - 16, to: this.player.y - 12 },
        alpha: { from: 1, to: 0.25 },
        duration: 360,
        ease: 'Cubic.In',
        onComplete: () => {
          node.destroy();
          this.worldFx?.playBurst('fx.loot.pickup', this.player.x, this.player.y - 10, { scale: 0.7 });
          eventBus.emit('audio:play', { cue: 'loot_pickup' });
        },
      });
      eventBus.emit('combat:lootDropped', { itemId, qty, x, y, autoLooted: true });
      return;
    }

    this.tweens.add({
      targets: node,
      y: y - 16,
      yoyo: true,
      duration: 180,
      ease: 'Quad.Out',
    });
    this.floorDrops.push({ x, y, itemId, qty, node });
    eventBus.emit('combat:lootDropped', { itemId, qty, x, y, autoLooted: false });
  }

  private collectNearbyFloorDrops(): void {
    if (this.floorDrops.length === 0) return;
    for (let i = this.floorDrops.length - 1; i >= 0; i--) {
      const drop = this.floorDrops[i];
      if (Math.hypot(drop.x - this.player.x, drop.y - this.player.y) <= 44) {
        drop.node.destroy();
        this.floorDrops.splice(i, 1);
        this.worldFx?.playBurst('fx.loot.pickup', this.player.x, this.player.y - 10, { scale: 0.7 });
      }
    }
  }

  private vacuumFloorDrops(): void {
    while (this.floorDrops.length > 0) {
      const drop = this.floorDrops.pop()!;
      const node = drop.node;
      this.tweens.add({
        targets: node,
        x: this.player.x,
        y: this.player.y - 12,
        alpha: 0,
        duration: 280,
        ease: 'Cubic.In',
        onComplete: () => node.destroy(),
      });
    }
  }

  private onStageCleared(nowMs?: number): void {
    this.vacuumFloorDrops();
    if (this.stageIndex + 1 < this.dungeonDef.stages.length) {
      this.stageIndex += 1;
      this.checkpointStageIndex = this.stageIndex;
      const next = this.dungeonDef.stages[this.stageIndex];
      const nextTitle = getLocale() === 'en' ? next.titleEn : next.titleTh;
      if (this.dungeonDef.id === 'dungeon.noise_lab' && nowMs !== undefined) {
        gameStore.mutateProfile('quest_step', (d) => {
          d.questProgress[`dg:${this.dungeonDef.id}:checkpoint`] = this.stageIndex;
        });
        for (const old of this.liveEnemies) {
          old.sprite.destroy();
          old.hpBg.destroy();
          old.hpFill.destroy();
        }
        this.liveEnemies = [];
        this.pendingWaveSpawns = [];
        this.waveBreakUntilMs = nowMs + 3000;
        eventBus.emit('combat:waveChanged', {
          wave: this.stageIndex + 1,
          totalWaves: this.dungeonDef.stages.length,
          title: nextTitle,
          breakSec: 3,
        });
        eventBus.emit('audio:play', { cue: 'step_ok' });
        eventBus.emit('toast:show', {
          message:
            getLocale() === 'en'
              ? `✓ Wave Cleared! +25% EN · ${nextTitle} in 3s`
              : `✓ ผ่าน Wave แล้ว! ฟื้น +25% EN · ${nextTitle} ใน 3 วิ`,
          tone: 'success',
        });
        return;
      }
      this.spawnStageEnemies(this.stageIndex);
      eventBus.emit('audio:play', { cue: 'step_ok' });
      eventBus.emit('toast:show', {
        message: `▶ ${nextTitle}`,
        tone: 'info',
      });
      return;
    }

    // Main Boss defeated -> Spawn Interactive Loot Chest before locking & emitting debrief
    this.chestWaiting = true;
    for (const h of this.hazards) h.graphic.destroy();
    this.hazards = [];
    this.worldFx?.syncTelegraphs([], 0);

    const lastStage = this.dungeonDef.stages[this.dungeonDef.stages.length - 1];
    const chestX = lastStage
      ? Math.round((lastStage.arenaBounds.minX + lastStage.arenaBounds.maxX) / 2)
      : Math.round(this.player.x);
    const chestY = Math.round((this.walkGrid.height * this.walkGrid.tileHeight) / 2);

    if (this.textures.exists('dungeon-crypt')) {
      this.chestSprite = this.add
        .image(chestX, chestY, 'dungeon-crypt', 'loot-chest-closed')
        .setOrigin(0.5, 1)
        .setDepth(chestY)
        .setInteractive({ useHandCursor: true });
      this.chestSprite.on('pointerdown', () => this.openBossChest());
    }
    this.chestPromptText = createThaiText(
      this,
      chestX,
      chestY - 38,
      getLocale() === 'en' ? 'E / Space · Open Chest' : 'E / Space · เปิดหีบสมบัติ',
      { preset: 'badge', fontSize: '8px', color: '#ffd447', stroke: '#101830', strokeThickness: 2 },
    )
      .setOrigin(0.5)
      .setDepth(952);
    this.worldFx?.playBurst('fx.dungeon.loot.rare_beam', chestX, chestY - 10, { critical: true });
    this.emitHudSnapshot();
  }

  private openBossChest(): void {
    if (this.chestOpened || this.cleared) return;
    this.chestOpened = true;
    this.chestWaiting = false;
    this.cleared = true;
    this.vacuumFloorDrops();
    inputManager.setLocked(true);

    if (this.chestSprite && this.textures.exists('dungeon-crypt')) {
      this.chestSprite.setFrame('loot-chest-open');
      this.worldFx?.playBurst('fx.dungeon.loot.chest_open', this.chestSprite.x, this.chestSprite.y - 10, {
        critical: true,
        scale: 1.15,
      });
      this.worldFx?.playBurst('fx.combat.boss.sunburst', this.chestSprite.x, this.chestSprite.y - 18, {
        critical: true,
      });
      this.worldFx?.triggerCameraShake(0.0025, 90);
    }
    this.chestPromptText?.destroy();
    this.chestPromptText = undefined;

    const elapsedSec = Math.max(5, Math.round((this.time.now - this.startTimeMs) / 1000));
    const report = lootSystem.completeDungeonRun(
      this.dungeonDef.id,
      {
        burstSolvedCount: this.burstSolvedCount,
        burstTotal: this.dungeonDef.clinicalBursts.length,
        hitsTaken: this.hitsTaken,
        elapsedSec,
        difficulty: this.difficulty,
        wavesCleared: this.dungeonDef.stages.length,
      },
      this.encounteredKinds,
      this.bankedMaterials,
      this.partyContrib,
      this.shutters.filter((s) => s.solved).length,
    );
    eventBus.emit('dungeon:debrief', report);
  }

  private updateStageAdvancement(): void {
    // Also nudge AI DPS Fellow (Dr. Keng) auto-beam every 2.4s against nearest active enemy
    const now = this.time.now;
    const sum = fellowSystem.getTeamSummary();
    if (sum.dpsBonus > 0 && now - this.lastAiShotMs >= 2400) {
      const target = this.findNearestLivingEnemy();
      if (target) {
        this.lastAiShotMs = now;
        const aiSrc = this.fellowSprites[this.fellowSprites.length - 1]?.sprite;
        this.animateRayBolt(
          aiSrc?.x ?? this.player.x,
          (aiSrc?.y ?? this.player.y) - 12,
          target.sprite.x,
          target.sprite.y,
        );
        this.damageEnemy(target, sum.dpsBonus, '#7af5c8');
      }
    }
  }

  private updateEnemiesAndHazards(time: number): void {
    const hasTex = this.textures.exists('dungeon-crypt');
    const dungeonTex = hasTex ? this.textures.get('dungeon-crypt') : null;
    const frameAlt = Math.floor(time / 340) % 2;

    for (const enemy of this.liveEnemies) {
      if (enemy.hp <= 0) continue;
      if (dungeonTex && dungeonTex.has(`${enemy.spriteKey}-${frameAlt}`)) {
        enemy.sprite.setFrame(`${enemy.spriteKey}-${frameAlt}`);
      }
      if (time < enemy.stunUntilMs) continue;

      if (time >= enemy.nextAttackAtMs) {
        enemy.nextAttackAtMs = time + enemy.scatterRateMs;
        const hx = Math.round(this.player.x + Phaser.Math.Between(-16, 16));
        const hy = Math.round(this.player.y - 6 + Phaser.Math.Between(-14, 14));
        const tx = Math.floor(hx / 16);
        const ty = Math.floor(hy / 16);
        if (!isTileBlocked(this.walkGrid, tx, ty)) {
          const g = this.add.graphics().setDepth(-3);
          this.hazards.push({
            x: hx,
            y: hy,
            radius: enemy.boss ? 26 : 19,
            triggerAtMs: time + 1200,
            graphic: g,
          });
        }
      }
    }

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      const rem = h.triggerAtMs - time;
      const pct = Phaser.Math.Clamp(1 - rem / 1200, 0, 1);
      h.graphic.clear();
      h.graphic.fillStyle(0xef4d65, 0.14 + pct * 0.22).fillCircle(h.x, h.y, h.radius);
      h.graphic.lineStyle(1.5, 0xffd54f, 0.9).strokeCircle(h.x, h.y, h.radius * Math.max(0.25, 1 - pct * 0.55));
      h.graphic.lineStyle(1.5, 0xef4d65, 0.95).strokeCircle(h.x, h.y, h.radius);

      if (rem <= 0) {
        const hitDist = Math.hypot(this.player.x - h.x, this.player.y - 8 - h.y);
        if (hitDist <= h.radius) {
          this.applyScatterDamage(h.radius > 20 ? 18 : 12);
        }
        h.graphic.destroy();
        this.hazards.splice(i, 1);
      }
    }
  }

  private applyScatterDamage(rawDmg: number): void {
    this.hitsTaken += 1;
    const eqRes = equipmentSystem.getSummary().scatterResPct;
    const aiRes = fellowSystem.getTeamSummary().scatterResPct;
    const activeLead = this.time.now < this.leadShieldUntilMs ? 30 : 0;
    const totalRes = Math.min(75, eqRes + aiRes + activeLead);
    const dmg = Math.max(3, Math.round(rawDmg * (1 - totalRes / 100)));

    this.shield = Math.max(0, this.shield - dmg);
    this.spawnFloatingTag(this.player.x, this.player.y - 26, `-${dmg}`, '#ef4d65');
    eventBus.emit('audio:play', { cue: 'error' });

    if (this.shield <= 0) {
      this.cleared = true;
      inputManager.setLocked(false);
      eventBus.emit('toast:show', {
        message:
          getLocale() === 'en'
            ? 'Safety Shield depleted — Emergency Triage Warp back to Garden!'
            : 'Safety Shield หมด! วาร์ปกลับจุดคัดกรองสวนเรินต์เกนโดยไม่เสียของ',
        tone: 'warning',
      });
      eventBus.emit('scene:navigate', {
        target: 'HospitalWorldScene',
        data: { zoneId: this.dungeonDef.returnZone ?? 'zone_garden', spawnName: 'from_crypt' },
      });
    }
  }

  private spawnFloatingTag(x: number, y: number, label: string, color: string): void {
    const txt = createThaiText(this, x, y, label, {
      preset: 'badge',
      fontSize: '8px',
      color,
      stroke: '#101830',
      strokeThickness: 2,
    })
      .setOrigin(0.5)
      .setDepth(950);
    this.tweens.add({
      targets: txt,
      y: y - 16,
      alpha: 0,
      duration: 620,
      onComplete: () => txt.destroy(),
    });
  }

  private emitHudSnapshot(): void {
    const st = this.dungeonDef.stages[this.stageIndex];
    const target = this.findNearestLivingEnemy() ?? this.liveEnemies.find((e) => e.hp > 0) ?? null;
    const isEn = getLocale() === 'en';
    const v2Snap = this.lastV2Snap ?? this.combatCore?.getSnapshot();
    const targetEnt = target && this.combatCore ? this.combatCore.getEntity(target.id) : undefined;
    const entities = this.combatCore ? this.combatCore.getEntities() : v2Snap?.entities;
    let bossEnt: CombatEntityState | undefined;
    let bossPylonsRemaining = 0;
    if (entities) {
      for (const e of entities) {
        if (e.hp <= 0) continue;
        if (e.isBoss && !bossEnt) bossEnt = e;
        if (e.team === 'enemy' && e.kind === 'enemy.noise_pylon') bossPylonsRemaining += 1;
      }
    }
    const bossPhase = bossEnt ? this.combatCore?.getBossPhase(bossEnt.id) : undefined;
    let liveEnemyCount = 0;
    for (const e of this.liveEnemies) {
      if (e.hp > 0) liveEnemyCount += 1;
    }
    const enemiesRemaining = liveEnemyCount + this.pendingWaveSpawns.length;
    const elapsedSec = Math.round((this.time.now - this.startTimeMs) / 1000);
    const energy = v2Snap?.energy ?? 100;
    const maxEnergy = v2Snap?.maxEnergy ?? 100;
    const breakGauge = (targetEnt?.usesBreakGauge ? targetEnt.breakGauge : bossEnt?.breakGauge) ?? 0;
    const staggerMax = (targetEnt?.usesBreakGauge ? targetEnt.staggerMax : bossEnt?.staggerMax) ?? 100;
    const bossShieldHp = bossEnt?.shieldHp ?? 0;
    const bossCounterActive = Boolean(bossEnt && v2Snap && bossEnt.counterWindowUntilTick > v2Snap.tick);
    const shutterSolvedCount = this.shutters.filter((s) => s.solved).length;
    const hudSig = `${this.stageIndex}|${this.shield}|${this.maxShield}|${target?.id ?? ''}|${target?.hp ?? 0}|${enemiesRemaining}|${elapsedSec}|${Math.floor(energy)}|${breakGauge}|${bossShieldHp}|${bossPylonsRemaining}|${bossPhase ?? 0}|${bossCounterActive ? 1 : 0}|${this.chestWaiting ? 1 : 0}|${shutterSolvedCount}`;
    if (hudSig === this.lastHudSig) return;
    this.lastHudSig = hudSig;

    eventBus.emit('dungeon:hudUpdate', {
      dungeonName: isEn ? this.dungeonDef.nameEn : this.dungeonDef.nameTh,
      stage: this.stageIndex + 1,
      totalStages: this.dungeonDef.stages.length,
      stageTitle: st ? (isEn ? st.titleEn : st.titleTh) : '',
      shield: this.shield,
      maxShield: this.maxShield,
      hitsTaken: this.hitsTaken,
      targetName: target?.name ?? (isEn ? 'Chamber Cleared' : 'ผ่านห้องนี้แล้ว'),
      targetHp: target?.hp ?? 0,
      targetMaxHp: target?.maxHp ?? 1,
      fellowNames: fellowSystem.getActiveFellows().map((f) => (isEn ? f.nameEn : f.nameTh)),
      elapsedSec,
      enemiesRemaining,
      alaraFocus: v2Snap?.alaraFocus,
      ultGauge: v2Snap?.ultGauge,
      energy,
      maxEnergy,
      dashCharges: v2Snap?.dashCharges,
      maxDashCharges: v2Snap?.maxDashCharges,
      breakGauge,
      staggerMax,
      bossPhase,
      bossShieldHp,
      bossPylonsRemaining,
      bossCounterActive,
      targetId: target?.id ?? null,
      targetIsBoss: Boolean(target?.boss),
      targetIsElite: Boolean(targetEnt?.isElite),
      shutterSolvedCount,
      chestWaiting: this.chestWaiting,
    });
  }
}
