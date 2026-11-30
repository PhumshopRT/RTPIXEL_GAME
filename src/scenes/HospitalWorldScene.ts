import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import {
  buildWalkGrid,
  findGridPath,
  isTileBlocked,
  tileToWorldCenter,
  worldToTile,
  type TiledMapData,
  type WalkGrid,
} from '../core/GridPathfinder';
import { t } from '../core/i18n';
import { getFeatureFlags } from '../core/featureFlags';
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import hospitalMapJson from '../data/maps/hospital.json';
import zoneAcademyJson from '../data/maps/zone_academy.json';
import zoneGardenJson from '../data/maps/zone_garden.json';
import zoneGuildHallJson from '../data/maps/zone_guild_hall.json';
import zoneLobbyJson from '../data/maps/zone_lobby.json';
import zoneSupplyMallJson from '../data/maps/zone_supply_mall.json';
import zoneTraumaErJson from '../data/maps/zone_trauma_er.json';
import zoneWardCtJson from '../data/maps/zone_ward_ct.json';
import zoneWardMriJson from '../data/maps/zone_ward_mri.json';
import zoneWardNucmedJson from '../data/maps/zone_ward_nucmed.json';
import zoneWardQaJson from '../data/maps/zone_ward_qa.json';
import zoneWardRtJson from '../data/maps/zone_ward_rt.json';
import { achievementSystem } from '../systems/AchievementSystem';
import { dialogueSystem } from '../systems/DialogueSystem';
import { equipmentSystem } from '../systems/EquipmentSystem';
import { questSystem } from '../systems/QuestSystem';
import { skillTreeSystem } from '../systems/SkillTreeSystem';
import { zoneSystem } from '../systems/ZoneSystem';
import { buildHospitalWorldProps } from './hospital/HospitalWorldProps';

const MOVE_SPEED = 84;
const CORNER_SLIDE_MAX_PX = 6;
const WORLD_ZOOM = 3;

const ZONE_MAPS: Record<string, TiledMapData> = {
  hospital: hospitalMapJson as unknown as TiledMapData,
  zone_lobby: zoneLobbyJson as unknown as TiledMapData,
  zone_ward_qa: zoneWardQaJson as unknown as TiledMapData,
  zone_academy: zoneAcademyJson as unknown as TiledMapData,
  zone_supply_mall: zoneSupplyMallJson as unknown as TiledMapData,
  zone_garden: zoneGardenJson as unknown as TiledMapData,
  zone_guild_hall: zoneGuildHallJson as unknown as TiledMapData,
  zone_trauma_er: zoneTraumaErJson as unknown as TiledMapData,
  zone_ward_ct: zoneWardCtJson as unknown as TiledMapData,
  zone_ward_mri: zoneWardMriJson as unknown as TiledMapData,
  zone_ward_rt: zoneWardRtJson as unknown as TiledMapData,
  zone_ward_nucmed: zoneWardNucmedJson as unknown as TiledMapData,
};

interface NpcEntity {
  id: string;
  roleIndex: number;
  sprite: Phaser.Physics.Arcade.Sprite;
  homeFacing: number;
  badgeText?: Phaser.GameObjects.Text;
  fxExclamation?: Phaser.GameObjects.Sprite;
}

interface InteractablePoint {
  id: string;
  kind: string;
  x: number;
  y: number;
  label: string;
  targetScene?: string;
  targetZone?: string;
  targetSpawn?: string;
  shopId?: string;
  dungeonId?: string;
  modality?: string;
}

/**
 * Multi-zone top-down 3/4 Hospital campus scene supporting all 8 walkable maps + portals.
 * Uses 16px extruded Tiled layers, dynamic 9-slice zone props, Paper-Doll layers,
 * animated chibi NPCs, and shared-grid A* + keyboard/touch movement.
 */
export class HospitalWorldScene extends Phaser.Scene {
  private readonly bag = new SceneDisposalBag();
  private currentZoneId = 'hospital';
  private requestedSpawn: string | undefined;
  private mapData: TiledMapData = ZONE_MAPS.hospital;
  private walkGrid!: WalkGrid;
  private player!: Phaser.Physics.Arcade.Sprite;
  private dollLayers: Array<{ layerKey: string; sprite: Phaser.GameObjects.Image }> = [];
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private collisionLayer!: Phaser.Tilemaps.TilemapLayer;
  private facing = 0; // 0 down, 1 up, 2 left, 3 right
  private clickPath: Array<{ x: number; y: number }> = [];
  private interactPoints: InteractablePoint[] = [];
  private npcs: NpcEntity[] = [];
  private droppedMarkerSprite?: Phaser.GameObjects.Image;
  private questPointer!: Phaser.GameObjects.Text;
  private worldPromptText!: Phaser.GameObjects.Text;
  private activeTargetId: string | null = null;
  private saveClockMs = 0;
  private minimapClockMs = 0;
  private debugGraphic: Phaser.GameObjects.Graphics | null = null;

  constructor() {
    super('HospitalWorldScene');
  }

  init(data?: { zoneId?: string; spawnName?: string }): void {
    const savedZone = gameStore.getProfile().currentZone;
    const pickedZone = data?.zoneId ?? (savedZone && ZONE_MAPS[savedZone] ? savedZone : 'hospital');
    this.currentZoneId = ZONE_MAPS[pickedZone] ? pickedZone : 'hospital';
    this.requestedSpawn = data?.spawnName;
    this.mapData = ZONE_MAPS[this.currentZoneId] ?? ZONE_MAPS.hospital;
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.bag.disposeAll();
      this.debugGraphic?.destroy();
      this.debugGraphic = null;
      this.clickPath = [];
      this.npcs = [];
      this.interactPoints = [];
      this.dollLayers = [];
    });

    zoneSystem.visitZone(this.currentZoneId);
    this.walkGrid = buildWalkGrid(this.mapData);
    const mapW = this.walkGrid.width * this.walkGrid.tileWidth;
    const mapH = this.walkGrid.height * this.walkGrid.tileHeight;

    this.physics.world.setBounds(0, 0, mapW, mapH);
    this.cameras.main.setZoom(WORLD_ZOOM).setRoundPixels(true).setBounds(0, 0, mapW, mapH).fadeIn(180, 10, 19, 48);

    this.buildTileLayers();
    if (this.currentZoneId === 'hospital') {
      buildHospitalWorldProps(this, this.bag);
    }
    this.spawnNpcsAndDroppedItems();
    if (this.requestedSpawn) {
      const zDef = zoneSystem.getZone(this.currentZoneId);
      if (zDef) {
        eventBus.emit('toast:show', {
          message: `◆ ${zDef.nameTh}`,
          tone: 'info',
        });
      }
    }

    const spawnPos = this.resolveSafeSpawnPosition();
    this.playerShadow = this.add.ellipse(spawnPos.x, spawnPos.y, 14, 5, 0x0b1228, 0.35).setDepth(spawnPos.y - 1);
    this.player = this.physics.add
      .sprite(spawnPos.x, spawnPos.y, 'hospital-chars', 0)
      .setOrigin(0.5, 1)
      .setCollideWorldBounds(true)
      .setSize(12, 8)
      .setOffset(10, 38);
    this.player.setDepth(this.player.y);

    // Live 10-slot Paper-Doll pixel overlays synced pixel-for-pixel onto student frames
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
        const img = this.add.image(spawnPos.x, spawnPos.y, 'paper-doll-layers', `${layerKey}_0`).setOrigin(0.5, 1);
        this.dollLayers.push({ layerKey, sprite: img });
      }
      this.syncPaperDollVisibility();
    }

    this.physics.add.collider(this.player, this.collisionLayer);
    for (const npc of this.npcs) {
      this.physics.add.collider(this.player, npc.sprite);
    }

    this.cameras.main.startFollow(this.player, true, 0.16, 0.16);

    // Floating in-world interaction label ("E · TALK" / "E · ENTER") anchored near active target
    this.worldPromptText = createThaiText(this, 0, 0, 'E', {
      preset: 'caption',
      fontSize: '8px',
      color: '#ffffff',
      stroke: '#0d1b3e',
      strokeThickness: 3,
    })
      .setOrigin(0.5, 1)
      .setDepth(995)
      .setVisible(false);

    // Bouncing golden objective pointer ▼ over active Quest target
    this.questPointer = createThaiText(this, 0, 0, '▼', {
      preset: 'badge',
      fontSize: '9px',
      color: '#ffd54f',
      stroke: '#141a33',
      strokeThickness: 3,
    })
      .setOrigin(0.5, 1)
      .setDepth(996);
    const ptrTween = this.tweens.add({
      targets: this.questPointer,
      y: '-=4',
      duration: 420,
      yoyo: true,
      repeat: -1,
    });
    this.bag.trackTween(ptrTween);

    // Click / tap ground for A* pathfinding using validate-maps grid (with nearest open-tile fallback when clicking NPC/door/prop)
    const onPointerDown = (pointer: Phaser.Input.Pointer) => {
      if (inputManager.isLocked()) return;
      // On touchscreens (iPad/mobile), left-half touches drive the floating virtual joystick instead of click-to-walk
      if (pointer.wasTouch && pointer.x <= 600 && pointer.y >= 112 && pointer.y <= 604) return;
      const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      let goalTile = worldToTile(this.walkGrid, worldPt.x, worldPt.y);
      if (isTileBlocked(this.walkGrid, goalTile.tx, goalTile.ty)) {
        let nearest: { tx: number; ty: number; d: number } | null = null;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const cx = goalTile.tx + dx;
            const cy = goalTile.ty + dy;
            if (!isTileBlocked(this.walkGrid, cx, cy)) {
              const d = dx * dx + dy * dy;
              if (!nearest || d < nearest.d) nearest = { tx: cx, ty: cy, d };
            }
          }
        }
        if (!nearest) return;
        goalTile = { tx: nearest.tx, ty: nearest.ty };
      }
      this.clickPath = findGridPath(
        this.walkGrid,
        { x: this.player.x, y: this.player.y },
        tileToWorldCenter(this.walkGrid, goalTile.tx, goalTile.ty),
      );
    };
    this.input.on('pointerdown', onPointerDown);
    this.bag.trackCleanup(() => this.input.off('pointerdown', onPointerDown));

    this.bag.trackCleanup(
      eventBus.on('player:interact-trigger', () => {
        if (!this.scene.isActive() || gameStore.getActiveMenu() || gameStore.isDialogueOpen()) return;
        this.triggerInteraction();
      }),
    );

    this.bag.trackCleanup(eventBus.on('quest:updated', () => this.refreshWorldIndicators()));
    this.bag.trackCleanup(
      eventBus.on('store:changed', () => {
        this.refreshWorldIndicators();
        this.syncPaperDollVisibility();
      }),
    );

    if (import.meta.env.VITE_TEST_HOOKS === '1') {
      this.bag.trackCleanup(
        eventBus.on('debug:toggle-physics', () => {
          if (this.debugGraphic) {
            this.debugGraphic.destroy();
            this.debugGraphic = null;
            this.physics.world.drawDebug = false;
          } else {
            this.debugGraphic = this.physics.world.createDebugGraphic();
            this.physics.world.drawDebug = true;
          }
        }),
      );
    }

    this.refreshWorldIndicators();
    this.emitMovedEvent();
  }

  update(time: number, delta: number): void {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    let vec = inputManager.getMovementVector();

    if (vec.x !== 0 || vec.y !== 0) {
      this.clickPath = [];
    } else if (this.clickPath.length > 0 && !inputManager.isLocked()) {
      const next = this.clickPath[0];
      const dx = next.x - this.player.x;
      const dy = next.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 3) {
        this.clickPath.shift();
      } else {
        vec = { x: dx / dist, y: dy / dist };
      }
    }

    const effectiveSpeed = MOVE_SPEED * equipmentSystem.getSummary().moveSpeedMult;
    body.setVelocity(vec.x * effectiveSpeed, vec.y * effectiveSpeed);
    this.applyCornerSlideNudge(vec.x, vec.y, body);

    let frameIdx: number;
    if (vec.x !== 0 || vec.y !== 0) {
      this.facing = Math.abs(vec.x) > Math.abs(vec.y) ? (vec.x < 0 ? 2 : 3) : vec.y < 0 ? 1 : 0;
      const step = Math.floor(time / 135) % 4;
      frameIdx = this.facing * 4 + step;
      this.player.setFrame(frameIdx);
    } else {
      frameIdx = this.facing * 4;
      this.player.setFrame(frameIdx);
    }

    this.player.setDepth(this.player.y);
    const tex = this.textures.exists('paper-doll-layers') ? this.textures.get('paper-doll-layers') : null;
    this.dollLayers.forEach((entry, idx) => {
      entry.sprite.setPosition(this.player.x, this.player.y).setDepth(this.player.y + 0.01 * (idx + 1));
      const fName = `${entry.layerKey}_${frameIdx}`;
      if (tex?.has(fName)) {
        entry.sprite.setFrame(fName);
      }
    });
    this.playerShadow.setPosition(this.player.x, this.player.y - 1).setDepth(this.player.y - 1);
    this.updateInteractTarget();

    this.minimapClockMs += delta;
    if (this.minimapClockMs >= 100) {
      this.minimapClockMs = 0;
      this.emitMovedEvent();
    }

    this.saveClockMs += delta;
    if (this.saveClockMs >= 1600) {
      this.saveClockMs = 0;
      const rx = Math.round(this.player.x);
      const ry = Math.round(this.player.y);
      const saved = gameStore.getProfile().worldPositions[this.currentZoneId];
      if (!saved || Math.hypot(saved.x - rx, saved.y - ry) >= 4) {
        gameStore.mutateProfile('zone_change', (draft) => {
          draft.currentZone = this.currentZoneId;
          draft.worldPositions[this.currentZoneId] = { x: rx, y: ry };
        });
      }
    }
  }

  public getPlayerPosition(): { x: number; y: number } | null {
    if (!this.player || !this.player.active) return null;
    return { x: Math.round(this.player.x), y: Math.round(this.player.y) };
  }

  public setPlayerPosition(x: number, y: number): boolean {
    if (!this.player || !this.player.active) return false;
    const safe = this.validateWorldPosition(x, y);
    this.player.setPosition(safe.x, safe.y);
    this.clickPath = [];
    this.emitMovedEvent();
    return true;
  }

  private emitMovedEvent(): void {
    const targetId = questSystem.getPrimaryTargetMarkerId();
    const targetPt = targetId ? (this.interactPoints.find((p) => p.id === targetId) ?? null) : null;
    eventBus.emit('world:player-moved', {
      x: this.player.x,
      y: this.player.y,
      targetMarkerPos: targetPt ? { x: targetPt.x, y: targetPt.y } : null,
    });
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
    const decorData = this.mapData.layers.find((l) => l.name === 'Decor')?.data ?? [];
    const colData = this.mapData.layers.find((l) => l.name === 'Collision')?.data ?? [];

    const ground = map.createBlankLayer('Ground', tileset, 0, 0);
    const decor = map.createBlankLayer('Decor', tileset, 0, 0);
    const collision = map.createBlankLayer('Collision', tileset, 0, 0);
    if (!ground || !decor || !collision) return;

    ground.setDepth(-10);
    decor.setDepth(-5);

    for (let i = 0; i < groundData.length; i++) {
      const tx = i % this.walkGrid.width;
      const ty = Math.floor(i / this.walkGrid.width);
      if (groundData[i] > 0) ground.putTileAt(groundData[i] - 1, tx, ty);
      if (decorData[i] > 0) decor.putTileAt(decorData[i] - 1, tx, ty);
      if (colData[i] > 0) collision.putTileAt(0, tx, ty);
    }
    collision.setCollisionBetween(0, 16);
    collision.setVisible(false);
    this.collisionLayer = collision;
  }

  private spawnNpcsAndDroppedItems(): void {
    if (this.currentZoneId === 'hospital') {
      const npcConfigs: Array<{
        id: string;
        roleIndex: number;
        x: number;
        y: number;
        homeFacing: number;
        label: string;
      }> = [
        { id: 'nurse-reception', roleIndex: 2, x: 256, y: 92, homeFacing: 0, label: 'E · คุย' },
        { id: 'doctor-female', roleIndex: 3, x: 256, y: 180, homeFacing: 0, label: 'E · คุย' },
        { id: 'doctor-male', roleIndex: 4, x: 432, y: 180, homeFacing: 0, label: 'E · คุย' },
      ];

      for (const cfg of npcConfigs) {
        this.add.ellipse(cfg.x, cfg.y, 14, 5, 0x0b1228, 0.3).setDepth(cfg.y - 2);
        const spr = this.physics.add
          .sprite(cfg.x, cfg.y, 'hospital-chars', cfg.roleIndex * 16 + cfg.homeFacing * 4)
          .setOrigin(0.5, 1)
          .setImmovable(true)
          .setSize(12, 8)
          .setOffset(10, 38)
          .setDepth(cfg.y);

        const badge = createThaiText(this, cfg.x, cfg.y - 46, '!', {
          preset: 'badge',
          fontSize: '10px',
          color: '#ffdf5e',
          stroke: '#141a33',
          strokeThickness: 3,
        })
          .setOrigin(0.5, 1)
          .setDepth(992)
          .setVisible(false);

        this.npcs.push({
          id: cfg.id,
          roleIndex: cfg.roleIndex,
          sprite: spr,
          homeFacing: cfg.homeFacing,
          badgeText: badge,
        });
      }

      // Gentle non-blocking sidewalk stroll for Patient Somchai along outer yard
      const patient = this.add
        .sprite(152, 344, 'hospital-chars', 6 * 16)
        .setOrigin(0.5, 1)
        .setDepth(344);
      const patTween = this.tweens.add({
        targets: patient,
        x: 204,
        duration: 2800,
        yoyo: true,
        repeat: -1,
        onUpdate: () => {
          patient.setDepth(patient.y);
        },
      });
      this.bag.trackTween(patTween);

      // Lost R/L Marker item on lawn for Side Quest S1
      this.droppedMarkerSprite = this.add
        .image(264, 328, 'hospital-campus', 'dropped-markers')
        .setOrigin(0.5, 1)
        .setDepth(326);
      const sparkleTween = this.tweens.add({
        targets: this.droppedMarkerSprite,
        y: 325,
        duration: 500,
        yoyo: true,
        repeat: -1,
      });
      this.bag.trackTween(sparkleTween);
    }

    if (this.currentZoneId === 'zone_garden') {
      const ghost = this.add
        .sprite(208, 256, 'hospital-chars', 2 * 16)
        .setOrigin(0.5, 1)
        .setAlpha(0.74)
        .setTint(0x9ee7ff)
        .setDepth(256);
      createThaiText(this, 208, 210, '✦ P_Ploi (Lv.32 Ghost)', {
        preset: 'caption',
        fontSize: '7px',
        color: '#88f4ff',
        stroke: '#101830',
        strokeThickness: 2,
      })
        .setOrigin(0.5, 1)
        .setDepth(990);
      const bob = this.tweens.add({
        targets: ghost,
        y: 253,
        duration: 900,
        yoyo: true,
        repeat: -1,
      });
      this.bag.trackTween(bob);
    }

    const INTERACT_KINDS = new Set([
      'npc',
      'warp',
      'interact',
      'quest_target',
      'porter',
      'shop',
      'craft_bench',
      'qa_terminal',
      'academy_study',
      'party_board',
      'dungeon_preview',
      'roentgen_lore',
      'modality_console',
    ]);

    // Build props & interactable zone triggers from Tiled Objects
    const objects = this.mapData.layers.find((l) => l.name === 'Objects')?.objects ?? [];
    for (const obj of objects) {
      const propVal = (key: string) => obj.properties?.find((p) => p.name === key)?.value;
      const explicitFrame = propVal('frame');
      const labelProp = propVal('label');
      const px = obj.x + obj.width / 2;
      const py = obj.y + obj.height;

      // Guarantee every non-door warp renders a glowing portal sprite & every warp/porter shows a crisp sign
      const frameName =
        typeof explicitFrame === 'string'
          ? explicitFrame
          : obj.type === 'warp' && obj.name !== 'door-xray'
            ? 'wing-portal'
            : undefined;

      if (typeof frameName === 'string' && this.textures.exists('zone-props')) {
        const propImg = this.add.image(px, py, 'zone-props', frameName).setOrigin(0.5, 1).setDepth(py);
        if (obj.type === 'warp' && frameName === 'wing-portal') {
          propImg.setAlpha(0.92);
          const pulse = this.tweens.add({
            targets: propImg,
            y: py - 2,
            alpha: 1,
            duration: 900,
            yoyo: true,
            repeat: -1,
          });
          this.bag.trackTween(pulse);
        }
      }

      if (
        (obj.type === 'zone_prop' || obj.type === 'warp' || obj.type === 'porter') &&
        obj.name !== 'door-xray' &&
        typeof labelProp === 'string' &&
        labelProp.length > 0
      ) {
        const signText = labelProp.replace(/^E\s*[·-]\s*/, '');
        const isZoneProp = obj.type === 'zone_prop';
        createThaiText(this, px, isZoneProp ? py + 3 : py - (obj.type === 'porter' ? 46 : 30), signText, {
          preset: 'caption',
          fontSize: '7px',
          color: obj.type === 'porter' ? '#8ef8c8' : '#fff4c8',
          stroke: '#141a33',
          strokeThickness: 2,
        })
          .setOrigin(0.5, isZoneProp ? 0 : 1)
          .setDepth(990);
      }

      if (INTERACT_KINDS.has(obj.type)) {
        const cx = obj.x + obj.width / 2;
        const cy = obj.y + obj.height / 2;
        const npcIdProp = propVal('npcId');
        const targetScene = propVal('targetScene');
        const targetZone = propVal('targetZone');
        const targetSpawn = propVal('targetSpawn');
        const shopId = propVal('shopId');
        const dungeonId = propVal('dungeonId');
        const modality = propVal('modality');
        const resolvedId = typeof npcIdProp === 'string' ? npcIdProp : obj.name;
        const defaultLabel =
          resolvedId === 'door-ct'
            ? 'E · เข้า CT (Lv.25+)'
            : resolvedId === 'door-mri'
              ? 'E · เข้า MRI (Lv.35+)'
              : obj.type === 'warp'
                ? 'E · เข้า'
                : obj.type === 'quest_target'
                  ? 'E · เก็บ'
                  : 'E · คุย';

        this.interactPoints.push({
          id: resolvedId,
          kind: obj.type,
          x: cx,
          y: cy,
          label:
            resolvedId === 'door-ct' || resolvedId === 'door-mri'
              ? defaultLabel
              : typeof labelProp === 'string' && labelProp.length > 0
                ? labelProp
                : defaultLabel,
          targetScene: typeof targetScene === 'string' ? targetScene : undefined,
          targetZone: typeof targetZone === 'string' ? targetZone : undefined,
          targetSpawn: typeof targetSpawn === 'string' ? targetSpawn : undefined,
          shopId: typeof shopId === 'string' ? shopId : undefined,
          dungeonId: typeof dungeonId === 'string' ? dungeonId : undefined,
          modality: typeof modality === 'string' ? modality : undefined,
        });
      }
    }
  }

  private syncPaperDollVisibility(): void {
    if (this.dollLayers.length === 0) return;
    const active = equipmentSystem.getSummary().visibleLayers;
    for (const entry of this.dollLayers) {
      entry.sprite.setVisible(active.includes(entry.layerKey));
    }
  }

  private refreshWorldIndicators(): void {
    for (const npc of this.npcs) {
      const ind = questSystem.getNpcIndicator(npc.id);
      npc.badgeText?.setText(ind ?? '').setVisible(Boolean(ind));
    }

    const s1State = questSystem.getState('s1-garden-marker');
    const alreadyPicked = (gameStore.getProfile().inventory['lead-markers-rl'] ?? 0) > 0;
    this.droppedMarkerSprite?.setVisible(!alreadyPicked && s1State !== 'completed');

    const trackedId = questSystem.getPrimaryTargetMarkerId();
    const pt = trackedId
      ? this.interactPoints.find((p) => p.id === trackedId || this.matchesQuestTarget(p.id, trackedId))
      : null;
    if (pt) {
      this.questPointer.setPosition(pt.x, pt.y - 36).setVisible(true);
    } else {
      this.questPointer.setVisible(false);
    }
  }

  private matchesQuestTarget(interactId: string, markerId: string): boolean {
    if (markerId === 'npc-reception') return interactId === 'nurse-reception';
    if (markerId === 'npc-doctor-f') return interactId === 'doctor-female';
    if (markerId === 'npc-doctor-m') return interactId === 'doctor-male';
    return interactId === markerId;
  }

  private updateInteractTarget(): void {
    let best: InteractablePoint | null = null;
    let bestDist = Infinity;
    for (const pt of this.interactPoints) {
      if (pt.id === 'garden-marker-drop' && !this.droppedMarkerSprite?.visible) continue;
      const dist = Math.hypot(pt.x - this.player.x, pt.y - this.player.y);
      const maxRange =
        pt.kind === 'warp'
          ? 40
          : pt.kind === 'shop' || pt.kind === 'craft_bench' || pt.kind === 'qa_terminal' || pt.kind === 'porter'
            ? 42
            : 32;
      if (dist <= maxRange && dist < bestDist) {
        best = pt;
        bestDist = dist;
      }
    }

    const nextId = best?.id ?? null;
    if (nextId !== this.activeTargetId) {
      this.activeTargetId = nextId;
      eventBus.emit('player:interact-target', { targetId: nextId, label: best?.label });
    }

    if (best) {
      const hasVisibleBadge = Boolean(this.npcs.find((n) => n.id === best.id && n.badgeText?.visible));
      const promptOffsetY = hasVisibleBadge ? 60 : 48;
      this.worldPromptText
        .setText(best.label)
        .setPosition(best.x, best.y - promptOffsetY)
        .setVisible(true);
    } else {
      this.worldPromptText.setVisible(false);
    }
  }

  private triggerInteraction(): void {
    const pt = this.interactPoints.find((p) => p.id === this.activeTargetId);
    if (!pt) return;

    eventBus.emit('audio:play', { cue: 'ui_click' });

    // Face NPC cleanly toward player before conversing
    const npc = this.npcs.find((n) => n.id === pt.id);
    if (npc) {
      const dx = this.player.x - npc.sprite.x;
      const dy = this.player.y - npc.sprite.y;
      const faceTo = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : dy < 0 ? 1 : 0;
      npc.sprite.setFrame(npc.roleIndex * 16 + faceTo * 4);
      dialogueSystem.openNpcConversation(npc.id);
      return;
    }

    if (pt.id === 'garden-marker-drop') {
      gameStore.mutateProfile('quest_step', (draft) => {
        draft.inventory['lead-markers-rl'] = (draft.inventory['lead-markers-rl'] ?? 0) + 1;
      });
      questSystem.completeObjective('s1-garden-marker', 'obj-collect-markers');
      eventBus.emit('audio:play', { cue: 'coin' });
      eventBus.emit('toast:show', { message: 'เก็บเครื่องหมายตะกั่ว R/L แล้ว! นำไปส่งคืนคุณหมอหญิง', tone: 'success' });
      this.refreshWorldIndicators();
      return;
    }

    if (pt.id === 'door-xray') {
      const q1Done = questSystem.getState('q1-first-day') === 'completed';
      if (!q1Done) {
        eventBus.emit('audio:play', { cue: 'error' });
        eventBus.emit('toast:show', {
          message: 'กรุณาเข้าไปรับใบส่งตรวจ CXR PA ที่เคาน์เตอร์ใน RADIOLOGY ก่อนเข้าห้องตรวจ',
          tone: 'warning',
        });
        return;
      }
      gameStore.mutateProfile('zone_change', (draft) => {
        draft.worldPositions[this.currentZoneId] = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
      });
      eventBus.emit('scene:navigate', { target: 'XRayRoomScene' });
      return;
    }

    if (pt.kind === 'warp') {
      gameStore.mutateProfile('zone_change', (draft) => {
        draft.worldPositions[this.currentZoneId] = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
      });
      if (pt.targetScene === 'XRayRoomScene') {
        eventBus.emit('scene:navigate', { target: 'XRayRoomScene' });
        return;
      }
      if (pt.targetScene === 'DungeonScene') {
        eventBus.emit('dungeon:enter', { dungeonId: pt.dungeonId ?? 'dungeon.scatter_crypt' });
        return;
      }
      if (pt.targetZone) {
        const enterCheck = zoneSystem.canEnterZone(pt.targetZone);
        if (!enterCheck.ok) {
          eventBus.emit('audio:play', { cue: 'error' });
          const reqLv = zoneSystem.getZone(pt.targetZone)?.minLevel ?? 1;
          eventBus.emit('toast:show', {
            message:
              enterCheck.reason === 'level_too_low'
                ? `แผนกนี้ต้องใช้เลเวล ${reqLv}+ เพื่อเข้าฝึกปฏิบัติ`
                : 'แผนกนี้ยังไม่เปิดให้บริการในขณะนี้',
            tone: 'warning',
          });
          return;
        }
        eventBus.emit('zone:transferRequested', {
          targetZone: pt.targetZone,
          targetSpawn: pt.targetSpawn ?? 'player-spawn',
          viaPorter: false,
        });
        return;
      }
    }

    if (pt.kind === 'modality_console') {
      const mods = skillTreeSystem.getModifiers();
      const baseTips: Record<string, string> = {
        ct: 'CT SIM Console: ตรวจ eGFR (<30 mL/min ระวังสารทึบรังสี) + คัดกรอง DRL ICRP 135 (CTDIvol/DLP) ก่อนสแกนเสมอ',
        mri: 'MRI Zone I–IV Console: ตรวจโลหะ/เครื่องกระตุ้นหัวใจ/ถังออกซิเจนก่อนเข้า Zone IV (3.0T) และห้ามกด Quench โดยไม่จำเป็น',
        rt: 'LINAC RT QA Console: ทวนผล AAPM TG-142 (±2 mm Isocenter) + วางโครงสร้างสำคัญ (OAR) ก่อนฉายรังสีทุกครั้ง (SIM)',
        nucmed:
          'PET/CT Hot Lab Console: 18F-FDG งดอาหาร 4–6 ชม., ค่าน้ำตาลในเลือดเหมาะสม, รอ Uptake 45–60 นาที, ใช้ ALARA ระยะ-เวลา-กำบัง',
      };
      const unlockedCues: string[] = [];
      if (pt.modality === 'ct') {
        if (mods.ctRenalCue) unlockedCues.push('Renal eGFR Cue');
        if (mods.ctPitchCue) unlockedCues.push('Pitch/Spiral Guide');
        if (mods.ctDrlAlert) unlockedCues.push('DRL ICRP-135 Guard');
      } else if (pt.modality === 'mri') {
        if (mods.mriFerroCue) unlockedCues.push('Ferro Wand Check');
        if (mods.mriSarCue) unlockedCues.push('SAR Limit Alert');
        if (mods.mriInterlock) unlockedCues.push('Zone IV Interlock');
      } else if (pt.modality === 'rt') {
        if (mods.rtLaserCue) unlockedCues.push('Isocenter Laser Cue');
        if (mods.rtUptakeCue) unlockedCues.push('OAR DVH Margin Cue');
      } else if (pt.modality === 'nucmed') {
        if (mods.rtDecayClock) unlockedCues.push('Half-Life Decay Clock');
        if (mods.rtUptakeCue) unlockedCues.push('FDG Uptake Cue');
      }
      const modKey = pt.modality ?? 'ct';
      const suffix = unlockedCues.length > 0 ? ` [Passive: ${unlockedCues.join(' · ')}]` : '';
      eventBus.emit('toast:show', {
        message: `${baseTips[modKey] ?? baseTips.ct}${suffix}`,
        tone: 'info',
      });
      return;
    }

    if (pt.kind === 'party_board') {
      eventBus.emit('party:open');
      return;
    }

    if (pt.kind === 'porter') {
      eventBus.emit('menu:open', { menu: 'map' });
      return;
    }

    if (pt.kind === 'shop') {
      eventBus.emit('shop:open', { shopId: pt.shopId ?? 'shop.supply_depot' });
      return;
    }

    if (pt.kind === 'craft_bench') {
      eventBus.emit('craft:open', { workbenchId: pt.id });
      return;
    }

    if (pt.kind === 'qa_terminal') {
      eventBus.emit('qa:open', {});
      return;
    }

    if (pt.kind === 'academy_study') {
      eventBus.emit('menu:open', { menu: 'learning' });
      return;
    }

    if (pt.kind === 'dungeon_preview') {
      eventBus.emit('toast:show', {
        message: 'ประตูดันเจี้ยน Scatter Crypt (เปิดลุยจริงใน Phase 4 — เตรียมอุปกรณ์ที่ QA Lab & Craft Bench รอได้เลย!)',
        tone: 'info',
      });
      return;
    }

    if (pt.kind === 'roentgen_lore') {
      eventBus.emit('toast:show', {
        message: 'อนุสาวรีย์ Wilhelm Conrad Röntgen (1895) · หลัก ALARA: เวลา · ระยะทาง · กำบัง',
        tone: 'info',
      });
      return;
    }

    if (pt.id === 'chest-lightbox') {
      achievementSystem.unlock('explorer');
      eventBus.emit('toast:show', {
        message: 'Lightbox: ภาพ Chest PA มาตรฐาน — เห็น posterior ribs >= 10 ซี่และ scapula พ้นปอด (SIM)',
        tone: 'info',
      });
      return;
    }

    if (pt.id === 'door-ct' || pt.id === 'door-mri') {
      if (!getFeatureFlags().ctMriWings) {
        eventBus.emit('audio:play', { cue: 'error' });
        eventBus.emit('toast:show', { message: t('sign.locked_department'), tone: 'info' });
        dialogueSystem.openNpcConversation(pt.id);
        return;
      }
      const targetWing = pt.id === 'door-ct' ? 'zone_ward_ct' : 'zone_ward_mri';
      const check = zoneSystem.canEnterZone(targetWing);
      if (!check.ok) {
        eventBus.emit('audio:play', { cue: 'error' });
        const reqLv = zoneSystem.getZone(targetWing)?.minLevel ?? 25;
        eventBus.emit('toast:show', {
          message: `แผนกนี้ต้องใช้ Lv.${reqLv}+ (กด M หรือปุ่ม "วาร์ป / แผนที่" ด้านขวาเพื่อวาร์ปไปโซนที่เปิดแล้วได้เลย!)`,
          tone: 'warning',
        });
        return;
      }
      gameStore.mutateProfile('zone_change', (draft) => {
        draft.worldPositions[this.currentZoneId] = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
      });
      eventBus.emit('zone:transferRequested', {
        targetZone: targetWing,
        targetSpawn: 'from_lobby',
        viaPorter: false,
      });
      return;
    }

    dialogueSystem.openNpcConversation(pt.id);
  }

  private resolveSafeSpawnPosition(): { x: number; y: number } {
    const objects = this.mapData.layers.find((l) => l.name === 'Objects')?.objects ?? [];
    if (this.requestedSpawn) {
      const target = objects.find((o) => o.type === 'spawn' && o.name === this.requestedSpawn);
      if (target) return this.validateWorldPosition(target.x + target.width / 2, target.y + target.height / 2);
    }
    const saved = gameStore.getProfile().worldPositions[this.currentZoneId];
    if (saved) return this.validateWorldPosition(saved.x, saved.y);
    const spawn = objects.find((o) => o.type === 'spawn');
    return spawn ? { x: spawn.x + spawn.width / 2, y: spawn.y + spawn.height / 2 } : { x: 240, y: 180 };
  }

  private validateWorldPosition(x: number, y: number): { x: number; y: number } {
    const maxW = this.walkGrid.width * this.walkGrid.tileWidth;
    const maxH = this.walkGrid.height * this.walkGrid.tileHeight;
    if (Number.isFinite(x) && Number.isFinite(y) && x >= 16 && y >= 16 && x < maxW - 16 && y < maxH - 16) {
      const tile = worldToTile(this.walkGrid, x, y);
      if (!isTileBlocked(this.walkGrid, tile.tx, tile.ty)) return { x, y };
    }
    const objects = this.mapData.layers.find((l) => l.name === 'Objects')?.objects ?? [];
    const spawn = objects.find((o) => o.type === 'spawn');
    return spawn ? { x: spawn.x + spawn.width / 2, y: spawn.y + spawn.height / 2 } : { x: 320, y: 240 };
  }

  private applyCornerSlideNudge(vx: number, vy: number, body: Phaser.Physics.Arcade.Body): void {
    const tw = this.walkGrid.tileWidth;
    if (Math.abs(vx) > 0.25 && Math.abs(vy) < 0.1 && (body.blocked.left || body.blocked.right)) {
      const aheadTx = Math.floor((this.player.x + Math.sign(vx) * 10) / tw);
      const currTy = Math.floor(this.player.y / tw);
      const offsetInTile = this.player.y % tw;
      if (isTileBlocked(this.walkGrid, aheadTx, currTy)) {
        if (offsetInTile <= CORNER_SLIDE_MAX_PX && !isTileBlocked(this.walkGrid, aheadTx, currTy - 1)) {
          this.player.y -= 1;
        } else if (offsetInTile >= tw - CORNER_SLIDE_MAX_PX && !isTileBlocked(this.walkGrid, aheadTx, currTy + 1)) {
          this.player.y += 1;
        }
      }
    } else if (Math.abs(vy) > 0.25 && Math.abs(vx) < 0.1 && (body.blocked.up || body.blocked.down)) {
      const aheadTy = Math.floor((this.player.y + Math.sign(vy) * 10) / tw);
      const currTx = Math.floor(this.player.x / tw);
      const offsetInTile = this.player.x % tw;
      if (isTileBlocked(this.walkGrid, currTx, aheadTy)) {
        if (offsetInTile <= CORNER_SLIDE_MAX_PX && !isTileBlocked(this.walkGrid, currTx - 1, aheadTy)) {
          this.player.x -= 1;
        } else if (offsetInTile >= tw - CORNER_SLIDE_MAX_PX && !isTileBlocked(this.walkGrid, currTx + 1, aheadTy)) {
          this.player.x += 1;
        }
      }
    }
  }
}
