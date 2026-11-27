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
import { inputManager } from '../core/InputManager';
import { SceneDisposalBag } from '../core/SceneRouter';
import hospitalMapJson from '../data/maps/hospital.json';

const MOVE_SPEED = 78;
const CORNER_SLIDE_MAX_PX = 6;
const WORLD_ZOOM = 3;

/**
 * Top-down hospital campus world using Tiled JSON collision & integer zoom 3 on 1280x720.
 * Phase 1 renders the verified walkable courtyard + cutaway lobby layout scaffold;
 * Phase 2 upgrades all tiles, sprites, animated fountain/ambulance, NPCs, and portraits.
 */
export class HospitalWorldScene extends Phaser.Scene {
  private readonly bag = new SceneDisposalBag();
  private mapData = hospitalMapJson as unknown as TiledMapData;
  private walkGrid!: WalkGrid;
  private player!: Phaser.Physics.Arcade.Sprite;
  private collisionLayer!: Phaser.Tilemaps.TilemapLayer;
  private facing = 0; // 0 down, 1 up, 2 left, 3 right
  private clickPath: Array<{ x: number; y: number }> = [];
  private interactZones: Array<{ id: string; kind: string; x: number; y: number; targetScene?: string }> = [];
  private activeTargetId: string | null = null;
  private saveClockMs = 0;
  private debugGraphic: Phaser.GameObjects.Graphics | null = null;

  constructor() {
    super('HospitalWorldScene');
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.bag.disposeAll();
      this.debugGraphic?.destroy();
      this.debugGraphic = null;
      this.clickPath = [];
    });

    this.walkGrid = buildWalkGrid(this.mapData);
    const mapPixelW = this.walkGrid.width * this.walkGrid.tileWidth;
    const mapPixelH = this.walkGrid.height * this.walkGrid.tileHeight;

    this.physics.world.setBounds(0, 0, mapPixelW, mapPixelH);
    this.cameras.main.setZoom(WORLD_ZOOM).setRoundPixels(true).setBounds(0, 0, mapPixelW, mapPixelH);

    this.createPlaceholderTileTextures();
    this.buildTilemapLayers();

    const spawnPos = this.resolveSafeSpawnPosition();
    this.player = this.physics.add.sprite(spawnPos.x, spawnPos.y, 'hospital-people', 32);
    // Compact foot hitbox (~60% visual width, bottom ~35% height) so doorways & corners stay snag-free
    this.player.setScale(0.15).setCollideWorldBounds(true).setSize(64, 52).setOffset(32, 132);
    this.player.setDepth(this.player.y);

    this.physics.add.collider(this.player, this.collisionLayer);
    this.cameras.main.startFollow(this.player, true, 0.16, 0.16);

    // Click/tap ground A* pathfinding using the shared validate-maps grid
    const onPointerDown = (pointer: Phaser.Input.Pointer) => {
      if (inputManager.isLocked()) return;
      const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const goalTile = worldToTile(this.walkGrid, worldPt.x, worldPt.y);
      if (isTileBlocked(this.walkGrid, goalTile.tx, goalTile.ty)) return;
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
        if (!this.scene.isActive() || inputManager.isLocked()) return;
        this.handleInteract();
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
  }

  update(time: number, delta: number): void {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    let vec = inputManager.getMovementVector();

    if (vec.x !== 0 || vec.y !== 0) {
      // Manual movement cancels any pending click-to-walk path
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

    body.setVelocity(vec.x * MOVE_SPEED, vec.y * MOVE_SPEED);
    this.applyCornerSlideNudge(vec.x, vec.y, body);

    if (vec.x !== 0 || vec.y !== 0) {
      this.facing = Math.abs(vec.x) > Math.abs(vec.y) ? (vec.x < 0 ? 2 : 3) : vec.y < 0 ? 1 : 0;
      const frameIdx = Math.floor(time / 130) % 4;
      this.player.setFrame(32 + this.facing * 4 + frameIdx);
    } else {
      this.player.setFrame(32 + this.facing * 4);
    }

    this.player.setDepth(this.player.y);
    this.updateInteractTarget();

    this.saveClockMs += delta;
    if (this.saveClockMs >= 1500) {
      this.saveClockMs = 0;
      const rx = Math.round(this.player.x);
      const ry = Math.round(this.player.y);
      const saved = gameStore.getProfile().worldPositions.hospital;
      if (!saved || Math.hypot(saved.x - rx, saved.y - ry) >= 4) {
        gameStore.mutateProfile('zone_change', (draft) => {
          draft.currentZone = 'hospital';
          draft.worldPositions.hospital = { x: rx, y: ry };
        });
      }
    }
  }

  public getPlayerPosition(): { x: number; y: number } {
    return { x: Math.round(this.player.x), y: Math.round(this.player.y) };
  }

  public setPlayerPosition(x: number, y: number): boolean {
    const safe = this.validateWorldPosition(x, y);
    this.player.setPosition(safe.x, safe.y);
    this.clickPath = [];
    return true;
  }

  private resolveSafeSpawnPosition(): { x: number; y: number } {
    const saved = gameStore.getProfile().worldPositions.hospital;
    if (saved) {
      return this.validateWorldPosition(saved.x, saved.y);
    }
    const objects = this.mapData.layers.find((l) => l.name === 'Objects')?.objects ?? [];
    const spawn = objects.find((o) => o.type === 'spawn');
    if (spawn) {
      return { x: spawn.x + spawn.width / 2, y: spawn.y + spawn.height / 2 };
    }
    return { x: 288, y: 192 };
  }

  /** Snaps out-of-bounds or collider-overlapping positions safely to the authored spawn tile. */
  private validateWorldPosition(x: number, y: number): { x: number; y: number } {
    const maxW = this.walkGrid.width * this.walkGrid.tileWidth;
    const maxH = this.walkGrid.height * this.walkGrid.tileHeight;
    if (Number.isFinite(x) && Number.isFinite(y) && x >= 8 && y >= 8 && x < maxW - 8 && y < maxH - 8) {
      const tile = worldToTile(this.walkGrid, x, y);
      if (!isTileBlocked(this.walkGrid, tile.tx, tile.ty)) {
        return { x, y };
      }
    }
    const objects = this.mapData.layers.find((l) => l.name === 'Objects')?.objects ?? [];
    const spawn = objects.find((o) => o.type === 'spawn');
    return spawn ? { x: spawn.x + spawn.width / 2, y: spawn.y + spawn.height / 2 } : { x: 288, y: 192 };
  }

  /** Helps players glide smoothly past <= 6px tile corners on orthogonal walls. */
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

  private createPlaceholderTileTextures(): void {
    if (this.textures.exists('hospital-p1-tiles')) return;
    // 1 px extruded tiles (stride 18 for 16px tiles) prevent seam bleeding under camera zoom
    const tw = 16;
    const margin = 1;
    const spacing = 2;
    const tileCount = 12;
    const canvasTex = this.textures.createCanvas('hospital-p1-tiles', tileCount * (tw + spacing), tw + spacing);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();
    const palette: Record<number, string> = {
      0: '#428755', // grass
      1: '#49915d', // lawn
      2: '#d5c4b0', // courtyard stone
      3: '#3c4962', // road asphalt
      4: '#31446c', // collision block / building wall
      5: '#4697c8', // cutaway lobby floor / glass
      6: '#7c93b6',
      7: '#d9c69f', // lobby light floor
      8: '#dce2ec', // interior lobby floor
      9: '#65b6e5',
    };

    for (let id = 0; id < tileCount; id++) {
      const x0 = margin + id * (tw + spacing);
      const y0 = margin;
      ctx.fillStyle = palette[id] ?? '#3b4e78';
      ctx.fillRect(x0 - 1, y0 - 1, tw + 2, tw + 2);
      ctx.fillStyle = id === 0 ? '#509a64' : id === 2 ? '#e0d1bf' : id === 8 ? '#e6ecf6' : palette[id] ?? '#4c6191';
      ctx.fillRect(x0 + 2, y0 + 2, tw - 4, tw - 4);
    }
    canvasTex.refresh();
  }

  private buildTilemapLayers(): void {
    const map = this.make.tilemap({
      tileWidth: this.walkGrid.tileWidth,
      tileHeight: this.walkGrid.tileHeight,
      width: this.walkGrid.width,
      height: this.walkGrid.height,
    });
    const tileset = map.addTilesetImage('hospital-tiles', 'hospital-p1-tiles', 16, 16, 1, 2);
    if (!tileset) return;

    const groundLayerData = this.mapData.layers.find((l) => l.name === 'Ground')?.data ?? [];
    const colLayerData = this.mapData.layers.find((l) => l.name === 'Collision')?.data ?? [];

    const ground = map.createBlankLayer('Ground', tileset, 0, 0);
    const collision = map.createBlankLayer('Collision', tileset, 0, 0);
    if (!ground || !collision) return;

    for (let i = 0; i < groundLayerData.length; i++) {
      const tx = i % this.walkGrid.width;
      const ty = Math.floor(i / this.walkGrid.width);
      const gTile = Math.max(0, (groundLayerData[i] || 1) - 1);
      ground.putTileAt(gTile, tx, ty);
      const cVal = colLayerData[i] || 0;
      if (cVal > 0) {
        collision.putTileAt(Math.max(0, cVal - 1), tx, ty);
      }
    }
    collision.setCollisionBetween(1, 16);
    collision.setAlpha(0.75);
    this.collisionLayer = collision;

    // Register interactive zones cleanly from map Objects
    this.interactZones = [];
    const objects = this.mapData.layers.find((l) => l.name === 'Objects')?.objects ?? [];
    for (const obj of objects) {
      if (obj.type === 'npc' || obj.type === 'warp' || obj.type === 'interact' || obj.type === 'quest_target') {
        const cx = obj.x + obj.width / 2;
        const cy = obj.y + obj.height / 2;
        const targetScene = obj.properties?.find((p) => p.name === 'targetScene')?.value;
        this.interactZones.push({
          id: obj.name,
          kind: obj.type,
          x: cx,
          y: cy,
          targetScene: typeof targetScene === 'string' ? targetScene : undefined,
        });
        const markerColor = obj.type === 'warp' ? 0xffcf56 : obj.type === 'npc' ? 0x67d8ff : 0x8ef5a7;
        this.add.circle(cx, cy, 4, markerColor).setDepth(cy - 1);
      }
    }
  }

  private updateInteractTarget(): void {
    let best: { id: string; dist: number } | null = null;
    for (const z of this.interactZones) {
      const dist = Math.hypot(z.x - this.player.x, z.y - this.player.y);
      if (dist <= 26 && (!best || dist < best.dist)) {
        best = { id: z.id, dist };
      }
    }
    const nextId = best?.id ?? null;
    if (nextId !== this.activeTargetId) {
      this.activeTargetId = nextId;
      eventBus.emit('player:interact-target', { targetId: nextId });
    }
  }

  private handleInteract(): void {
    const zone = this.interactZones.find((z) => z.id === this.activeTargetId);
    if (!zone) return;
    if (zone.kind === 'warp' && zone.targetScene === 'XRayRoomScene') {
      eventBus.emit('scene:navigate', { target: 'XRayRoomScene' });
    }
  }
}
