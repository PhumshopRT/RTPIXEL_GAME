import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { buildWalkGrid, isTileBlocked, type TiledMapData, type WalkGrid } from '../core/GridPathfinder';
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
import { fxBindingRegistry } from '../systems/combat/FxBindings';
import { LocalPlayerController } from '../systems/combat/LocalPlayerController';
import type { CombatEntityState } from '../systems/combat/types';
import { dungeonSystem, type ClinicalBurstDef, type DungeonDef } from '../systems/DungeonSystem';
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

  private stageIndex = 0; // 0..3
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

    const enemyEntities: CombatEntityState[] = this.liveEnemies.map((e) =>
      makeCoreEntity({
        id: e.id,
        kind: e.kind,
        name: e.name,
        team: 'enemy',
        isBoss: e.boss,
        x: e.sprite.x,
        y: e.sprite.y,
        facingDeg: 180,
        radiusPx: e.boss ? 20 : 12,
        hp: e.hp,
        maxHp: e.maxHp,
        armor: e.boss ? 38 : 14,
        maxPoise: e.boss ? 100 : 28,
        usesBreakGauge: e.boss,
        weaknessTags: ['collimation', 'xray'],
      }),
    );

    if (this.combatCore && this.localController) {
      this.combatCore.loadStageEnemies(enemyEntities);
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
      hotbarSlots: profile.hotbarSlots,
      walkGrid: this.walkGrid,
      entities: [playerEntity, ...fellowEntities, ...enemyEntities],
      enableMonsterAi: true,
      maxAttackTokens: 2,
    });

    for (const fs of this.fellowSprites) {
      const fDef = activeFellows.find((a) => a.id === fs.id);
      if (fDef) {
        this.combatCore.attachController(new AiFellowController(fs.id, fDef.role));
      }
    }
  }

  init(data?: { dungeonId?: string }): void {
    this.dungeonDef = dungeonSystem.getDungeon(data?.dungeonId ?? 'dungeon.scatter_crypt')!;
    this.mapData = (this.dungeonDef.id === 'dungeon.scatter_crypt'
      ? cryptMapJson
      : classicArenaMapJson) as unknown as TiledMapData;
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.bag.disposeAll();
      this.liveEnemies = [];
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
      inputManager.setLocked(false);
    });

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
    this.spawnStageEnemies(0);
    this.rebuildCombatCoreForStage();
    this.bindEvents();
    this.emitHudSnapshot();
  }

  update(time: number, delta: number): void {
    if (this.cleared) return;

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (this.burstPaused || inputManager.isLocked()) {
      body.setVelocity(0, 0);
      return;
    }

    const vec = inputManager.getMovementVector();
    const speed = MOVE_SPEED * equipmentSystem.getSummary().moveSpeedMult;
    body.setVelocity(vec.x * speed, vec.y * speed);

    if (this.combatCore && this.localController) {
      const pEnt = this.combatCore.getPlayer();
      pEnt.x = this.player.x;
      pEnt.y = this.player.y;
      pEnt.facingDeg = this.facing === 2 ? 180 : this.facing === 1 ? -90 : this.facing === 0 ? 90 : 0;
      this.localController.setMovement(vec.x, vec.y);
      const preSnap = this.combatCore.getSnapshot();
      for (let q = 0; q < 8; q++) {
        const polled = this.localController.pollIntent(preSnap.tick + 1, preSnap);
        if (!polled || polled.action === 'move') break;
        this.combatCore.submitIntent(polled);
      }

      for (const step of this.combatCore.advanceTime(Math.min(250, delta))) {
        this.shield = step.snapshot.shield;
        this.maxShield = step.snapshot.maxShield;
        const hasSkillCast = step.events.some((e) => e.type === 'combat.skill.cast');
        for (const ev of step.events) {
          if (ev.type === 'combat.hit' || ev.type === 'combat.crit') {
            const targetId = String(ev.payload.targetId ?? '');
            const sourceId = String(ev.payload.sourceId ?? '');
            const amount = Number(ev.payload.amount ?? 0);
            if (targetId === 'player') {
              this.hitsTaken += 1;
              this.worldFx?.playBurst('fx.combat.player.hit_normal', this.player.x, this.player.y - 10, { scale: 0.7 });
              this.spawnFloatingTag(this.player.x, this.player.y - 26, `-${amount}`, '#ef4d65');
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
                  : sourceId.startsWith('fellow.')
                    ? this.fellowSprites.find((f) => f.id === sourceId)?.sprite
                    : undefined;
              if (srcObj) {
                const isPlayerBeam = sourceId === 'player';
                if (isPlayerBeam) {
                  this.worldFx?.playBurst('fx.combat.player.muzzle', srcObj.x, srcObj.y - 14, { scale: 0.85 });
                }
                this.worldFx?.playSegmentedBeam(
                  srcObj.x,
                  srcObj.y - 14,
                  fxX,
                  fxY,
                  isPlayerBeam ? 0xd9fbff : 0xa6f7cb,
                  isPlayerBeam ? 0x52cfff : 0x4ce08a,
                );
              }
            }
            if (ev.type === 'combat.crit' || amount >= 28) {
              const scale = ev.type === 'combat.crit' ? 1.18 : 1.05;
              this.worldFx?.playBurst('fx.combat.player.combo3', fxX, fxY, { critical: true, scale });
              this.worldFx?.playBurst('fx.combat.player.hit_crit', fxX, fxY, { critical: true, scale });
              this.worldFx?.triggerSafeFlash(0.16, 110, [255, 212, 71]);
              this.worldFx?.triggerCameraShake(0.0028, 80);
            } else {
              this.worldFx?.playBurst('fx.combat.player.hit_normal', fxX, fxY);
            }
            if (enemy) {
              if (enemy.sprite.scene && enemy.hp > amount) {
                enemy.sprite.setTintFill(0xffffff);
                const flashTimer = this.time.delayedCall(65, () => {
                  if (this.scene.isActive() && enemy.sprite.scene) {
                    enemy.sprite.clearTint();
                  }
                });
                this.bag.trackCleanup(() => flashTimer.remove(false));
              }
              const ent = this.combatCore.getEntity(targetId);
              if (ent) enemy.hp = ent.hp;
              const barW = enemy.boss ? 44 : 28;
              enemy.hpFill.width = Math.max(0, Math.round((enemy.hp / enemy.maxHp) * barW));
              this.spawnFloatingTag(
                enemy.sprite.x,
                enemy.sprite.y - (enemy.boss ? 40 : 28),
                `${ev.type === 'combat.crit' ? 'CRIT ' : ''}-${amount}`,
                ev.type === 'combat.crit' ? '#ffd447' : '#88c8ff',
              );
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
          } else if (ev.type === 'combat.skill.cast') {
            const fxId = String(ev.payload.fxId ?? '');
            const skillId = String(ev.payload.skillId ?? '');
            const origin = ev.payload.origin as { x?: number; y?: number } | undefined;
            const targetPoint = ev.payload.targetPoint as { x?: number; y?: number } | undefined;
            const binding = fxId ? fxBindingRegistry.get(fxId) : undefined;
            const fxX = Number(targetPoint?.x ?? origin?.x ?? this.player.x);
            const fxY = Number(targetPoint?.y ?? origin?.y ?? this.player.y);
            if (binding?.shapeHint === 'seg_beam' && origin && targetPoint) {
              this.worldFx?.playBurst(
                'fx.combat.player.muzzle',
                Number(origin.x ?? this.player.x),
                Number(origin.y ?? this.player.y) - 14,
              );
              this.worldFx?.playSegmentedBeam(
                Number(origin.x ?? this.player.x),
                Number(origin.y ?? this.player.y) - 14,
                fxX,
                fxY,
                0xfff0a6,
                0x52cfff,
              );
            }
            if (fxId) {
              const isUlt = skillId.includes('iterative') || skillId.includes('isocenter') || fxId.includes('pillar');
              this.worldFx?.playBurst(fxId, fxX, fxY, { critical: isUlt, scale: isUlt ? 1.25 : 1.08 });
              if (isUlt) {
                this.worldFx?.playBurst('fx.boss.lord_scatter.barrier_shatter', fxX, fxY, {
                  critical: true,
                  scale: 1.15,
                });
                this.worldFx?.playBurst('fx.combat.boss.sunburst', fxX, fxY - 12, { critical: true });
                this.worldFx?.triggerSafeFlash(0.2, 130, [255, 240, 166]);
                this.worldFx?.triggerCameraShake(0.004, 110);
              }
            }
          } else if (ev.type === 'combat.entity.defeated') {
            const defeatedId = String(ev.payload.entityId ?? '');
            if (defeatedId === 'player' && !this.cleared) {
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
              const matId = lootSystem.recordMonsterDefeat(deadEnemy.kind);
              if (matId) this.bankedMaterials[matId] = (this.bankedMaterials[matId] ?? 0) + 1;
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
            this.worldFx?.playBurst('fx.combat.player.dash_wind', this.player.x, this.player.y - 10);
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
              this.worldFx?.triggerCameraShake(0.004, 110);
            }
            const bid = String(ev.payload.clinicalBurstId ?? '');
            const bDef = bid ? this.dungeonDef.clinicalBursts.find((b) => b.id === bid) : undefined;
            if (bDef && !this.triggeredBursts.has(bDef.id)) {
              this.triggerClinicalBurst(bDef);
            }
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
              this.worldFx?.triggerCameraShake(0.0045, 120);
            }
            eventBus.emit('toast:show', {
              message: getLocale() === 'en' ? 'COUNTER WINDOW! (1.35x DMG)' : 'เกราะแตก! โอกาสโต้กลับ (1.35× DMG)',
              tone: 'success',
            });
          } else if (ev.type === 'combat.skill.rejected') {
            const r = String(ev.payload.reason ?? '');
            if (r === 'insufficient_gauge' || r === 'out_of_range' || r === 'on_cooldown') {
              eventBus.emit('toast:show', { message: `Combat: ${r}`, tone: 'warning' });
            }
          }
          if (ev.type === 'combat.hit' || ev.type === 'combat.crit') {
            const src = String(ev.payload.sourceId ?? '');
            if (src === 'fellow.dr_keng') this.partyContrib.kengHintsAndStrikes += 1;
            else if (src === 'fellow.sompong') this.partyContrib.sompongAssists += 1;
          }
        }
      }

      // Sync CombatCore enemy/fellow positions, render V2 telegraphs & status overlays, & draw optional F1 AI overlay
      const v2Snap = this.combatCore.getSnapshot();
      for (const enemy of this.liveEnemies) {
        const ent = this.combatCore.getEntity(enemy.id);
        if (!ent || enemy.hp <= 0) continue;
        enemy.sprite.setPosition(Math.round(ent.x), Math.round(ent.y)).setDepth(ent.y);
        const barY = Math.round(ent.y) - (enemy.boss ? 56 : 36);
        const barW = enemy.boss ? 44 : 28;
        enemy.hpBg.setPosition(Math.round(ent.x), barY);
        enemy.hpFill.setPosition(Math.round(ent.x) - barW / 2, barY);
      }

      this.worldFx?.syncTelegraphs(v2Snap.telegraphs, v2Snap.tick);
      this.worldFx?.syncStatusOverlays(v2Snap.entities);
      if (import.meta.env.VITE_TEST_HOOKS === '1') {
        this.renderAiDebugOverlay();
      }

      if (!this.chestWaiting && this.liveEnemies.length > 0 && this.liveEnemies.every((e) => e.hp <= 0)) {
        this.onStageCleared();
        if (!this.chestWaiting) {
          this.rebuildCombatCoreForStage();
        }
      }
    }

    this.checkShutterInteractions();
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
      tokensUsed: dbg?.tokensUsed,
      tokensMax: dbg?.tokensMax,
      aiStates: dbg?.mobs.map((m) => m.state),
    };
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

  private spawnStageEnemies(stageIdx: number): void {
    for (const old of this.liveEnemies) {
      old.sprite.destroy();
      old.hpBg.destroy();
      old.hpFill.destroy();
    }
    for (const h of this.hazards) h.graphic.destroy();
    this.hazards = [];
    this.liveEnemies = [];

    const stage = this.dungeonDef.stages[stageIdx];
    if (!stage) return;

    const scaling = fellowSystem.getPartyScaling(1).enemyHpMultiplier;
    const isEn = getLocale() === 'en';
    const hasTex = this.textures.exists('dungeon-crypt');

    for (const e of stage.enemies) {
      if (!this.encounteredKinds.includes(e.kind)) {
        this.encounteredKinds.push(e.kind);
      }
      const scaledHp = Math.round(e.maxHp * scaling);
      const frame = hasTex ? `${e.sprite}-0` : undefined;
      const spr = this.add
        .image(e.x, e.y, hasTex ? 'dungeon-crypt' : 'ui-atlas', frame)
        .setOrigin(0.5, 1)
        .setDepth(e.y);
      const barW = e.boss ? 44 : 28;
      const barOffset = e.boss ? 56 : 36;
      const hpBg = this.add
        .rectangle(e.x, e.y - barOffset, barW, 4, 0x0d152a)
        .setStrokeStyle(1, 0x141a33)
        .setDepth(900);
      const hpFill = this.add
        .rectangle(e.x - barW / 2, e.y - barOffset, barW, 4, e.boss ? 0xef4d65 : 0x5fb5ff)
        .setOrigin(0, 0.5)
        .setDepth(901);

      this.liveEnemies.push({
        id: e.id,
        kind: e.kind,
        name: isEn ? e.nameEn : e.nameTh,
        hp: scaledHp,
        maxHp: scaledHp,
        boss: e.boss,
        spriteKey: e.sprite,
        sprite: spr,
        hpBg,
        hpFill,
        scatterRateMs: e.scatterRateMs,
        nextAttackAtMs: this.time.now + 1100,
        stunUntilMs: 0,
      });
      this.worldFx?.playBurst('fx.combat.enemy.spawn_portal', e.x, e.y, { scale: e.boss ? 1.2 : 0.9 });
    }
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
      eventBus.on('dungeon:combatAction', ({ action }) => {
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
          if (this.localController) this.localController.queueAction('cycle_target');
          else this.cycleActiveTarget();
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
            data: { dungeonId: this.dungeonDef.id },
          });
        }
      }),
    );

    this.bag.trackCleanup(
      eventBus.on('hotbar:triggerSlot', ({ slotIndex }) => {
        if (!this.scene.isActive() || this.burstPaused || this.cleared) return;
        const res = hotbarSystem.triggerSlot(slotIndex, Date.now(), { x: this.player.x, y: this.player.y });
        if (!res.fired) {
          if (res.reason === 'on_cooldown' && res.remainingMs) {
            const sec = (res.remainingMs / 1000).toFixed(1);
            eventBus.emit('toast:show', {
              message: getLocale() === 'en' ? `Cooldown: ${sec}s` : `สกิลกำลังคูลดาวน์ (${sec} วิ)`,
              tone: 'warning',
            });
          }
          return;
        }
        if (!res.skillId) return;
        if (this.localController) {
          this.localController.queueAction('skill_slot', { slotIndex, skillId: res.skillId });
        } else if (res.skillId.includes('calm') || res.skillId.includes('heart')) {
          this.shield = Math.min(this.maxShield, this.shield + 28);
          this.spawnFloatingTag(this.player.x, this.player.y - 28, '+28 SHIELD', '#6fe3c1');
        } else if (res.skillId.includes('shield') || res.skillId.includes('alara')) {
          this.leadShieldUntilMs = this.time.now + 4500;
          this.spawnFloatingTag(this.player.x, this.player.y - 28, 'LEAD SHIELD!', '#88c8ff');
        } else {
          this.firePlayerCollimatorRay(true);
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
    eventBus.emit('audio:play', { cue: 'xray_expose' });

    if (target) {
      this.animateRayBolt(this.player.x, this.player.y - 14, target.sprite.x, target.sprite.y);
      this.damageEnemy(target, dmg, empowered ? '#ffd447' : '#88c8ff');
    } else {
      const dx = this.facing === 2 ? -60 : this.facing === 3 ? 60 : 0;
      const dy = this.facing === 1 ? -60 : this.facing === 0 ? 60 : 0;
      this.animateRayBolt(this.player.x, this.player.y - 14, this.player.x + dx, this.player.y + dy);
    }
  }

  private animateRayBolt(sx: number, sy: number, ex: number, ey: number): void {
    this.worldFx?.playSegmentedBeam(sx, sy, ex, ey);
  }

  private findNearestLivingEnemy(): LiveEnemy | null {
    if (this.lockedTargetId) {
      const locked = this.liveEnemies.find((e) => e.id === this.lockedTargetId && e.hp > 0);
      if (locked && Math.hypot(locked.sprite.x - this.player.x, locked.sprite.y - this.player.y) <= 320) {
        return locked;
      }
      this.lockedTargetId = null;
    }
    let best: LiveEnemy | null = null;
    let bestD = 260;
    for (const e of this.liveEnemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.sprite.x - this.player.x, e.sprite.y - this.player.y);
      if (d <= bestD) {
        bestD = d;
        best = e;
      }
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

  private cycleActiveTarget(): void {
    const living = this.liveEnemies.filter((e) => e.hp > 0);
    if (living.length === 0) {
      this.lockedTargetId = null;
      return;
    }
    const idx = living.findIndex((e) => e.id === this.lockedTargetId);
    const next = living[(idx + 1) % living.length];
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

  private onStageCleared(): void {
    if (this.stageIndex + 1 < this.dungeonDef.stages.length) {
      this.stageIndex += 1;
      const next = this.dungeonDef.stages[this.stageIndex];
      this.spawnStageEnemies(this.stageIndex);
      eventBus.emit('audio:play', { cue: 'step_ok' });
      eventBus.emit('toast:show', {
        message: `▶ ${getLocale() === 'en' ? next.titleEn : next.titleTh}`,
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
    const v2Snap = this.combatCore?.getSnapshot();
    const targetEnt = target && this.combatCore ? this.combatCore.getEntity(target.id) : undefined;
    const bossEnt = v2Snap?.entities.find((e) => e.isBoss && e.hp > 0);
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
      elapsedSec: Math.round((this.time.now - this.startTimeMs) / 1000),
      enemiesRemaining: this.liveEnemies.filter((e) => e.hp > 0).length,
      alaraFocus: v2Snap?.alaraFocus,
      ultGauge: v2Snap?.ultGauge,
      dashCharges: v2Snap?.dashCharges,
      maxDashCharges: v2Snap?.maxDashCharges,
      breakGauge: (targetEnt?.usesBreakGauge ? targetEnt.breakGauge : bossEnt?.breakGauge) ?? 0,
      bossCounterActive: Boolean(bossEnt && v2Snap && bossEnt.counterWindowUntilTick > v2Snap.tick),
      shutterSolvedCount: this.shutters.filter((s) => s.solved).length,
      chestWaiting: this.chestWaiting,
    });
  }
}
