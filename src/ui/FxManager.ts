import Phaser from 'phaser';
import { gameStore } from '../core/GameStore';
import { queueManifestKey } from '../core/ManifestLoader';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import fxCatalogData from '../data/fx.json';
import fxPalettesData from '../data/fx-palettes.json';
import statusesData from '../data/statuses.json';
import { fxBindingRegistry, type FxBindingSpec } from '../systems/combat/FxBindings';
import type { CombatEntityState, StatusDef, TelegraphInstance } from '../systems/combat/types';
import { globalFlashGovernor, resolveSafeFlashParams, shouldDedupeFx } from '../systems/FxSafety';
import {
  ensureHitFlashTexture,
  ensurePixelSwatchTexture,
  ensureTargetReticleTexture,
  ensureTelegraphTextures,
  type TelegraphShapeKind,
} from './fx/FxTextureFactory';

export type FxLayerBand =
  | 'ground-fx'
  | 'ground_decal'
  | 'world_floor'
  | 'telegraph'
  | 'fx-low'
  | 'fx_low'
  | 'fx-high'
  | 'fx_high'
  | 'world_actor_over'
  | 'floating_txt'
  | 'hud_below_modal';

export type FxPriority = 'low' | 'normal' | 'high' | 'critical';
export type FxFlashClass = 'none' | 'soft' | 'strobe-guarded';
export type FxRampId = 'CYAN' | 'BLUE' | 'PURPLE' | 'WHITE' | 'GOLD';
export type DamageNumberKind = 'normal' | 'crit' | 'player_hit' | 'heal' | 'absorb';
export type ShakeReason = 'crit' | 'ult' | 'boss_hit' | 'normal';

export interface FxCatalogEffectSpec {
  fxId: string;
  atlasKey: string;
  framePrefix: string;
  paletteRamp?: FxRampId;
  fps: number;
  loop?: boolean;
  scale?: number;
  pivot?: { x: number; y: number };
  layer: FxLayerBand;
  blend?: 'NORMAL' | 'ADD';
  priority?: FxPriority;
  flashClass?: FxFlashClass;
  dedupeMs?: number;
  maxConcurrent?: number;
  preloadGroup: string;
  reducedMotionMode?: 'skip' | 'static_fade' | 'low_alpha';
}

export interface ExtendedTelegraph extends Omit<TelegraphInstance, 'shape'> {
  shape: TelegraphShapeKind;
  innerRadiusPx?: number;
}

export interface FxStatsSnapshot {
  role: 'world' | 'hud';
  rendererType: 'webgl' | 'canvas' | 'headless';
  activeSprites: number;
  poolCapacity: number;
  activeParticles: number;
  particleCapacity: number;
  activeTelegraphs: number;
  telegraphCapacity: number;
  activeDamageNumbers: number;
  damageNumberCapacity: number;
  activeBeams: number;
  dedupedCount: number;
  evictedCount: number;
  flashesAllowed: number;
  flashesRejected: number;
  reducedMotion: boolean;
}

interface SpritePoolEntry {
  fxId: string;
  key: string;
  sprite: Phaser.GameObjects.Sprite;
  priority: FxPriority;
  startedAt: number;
  loopTimer?: Phaser.Time.TimerEvent;
}

interface PixelParticle {
  img: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  gravityY: number;
  ageMs: number;
  lifeMs: number;
  active: boolean;
}

interface TelegraphPoolEntry {
  base: Phaser.GameObjects.Image;
  fill: Phaser.GameObjects.Image;
}

interface DamageNumberEntry {
  text: Phaser.GameObjects.Text;
  tween?: Phaser.Tweens.Tween;
  startedAt: number;
  active: boolean;
}

interface OverheadLabelEntry {
  text: Phaser.GameObjects.Text;
  timer?: Phaser.Time.TimerEvent;
  active: boolean;
}

interface CastBarEntry {
  bg: Phaser.GameObjects.Rectangle;
  fill: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

interface HitFlashEntry {
  overlay?: Phaser.GameObjects.Image;
  timer?: Phaser.Time.TimerEvent;
  target: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
}

export interface MobOverheadBarInput {
  id: string;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  isElite?: boolean;
  isBoss?: boolean;
  isTargeted?: boolean;
  lastHitAtMs?: number;
}

interface MobBarEntry {
  bg: Phaser.GameObjects.Rectangle;
  fill: Phaser.GameObjects.Rectangle;
  nameText: Phaser.GameObjects.Text;
}

interface CombatVisualSettings {
  reducedMotion: boolean;
  screenShake?: boolean;
  damageNumbers?: boolean;
  overheadSkillNames?: boolean;
}

interface ActiveProjectile {
  entry: SpritePoolEntry;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  targetObj?: { x: number; y: number; scene?: Phaser.Scene };
  targetOffsetY: number;
  elapsedMs: number;
  durationMs: number;
  sparkTimerMs: number;
  ramp: FxRampId;
  critical: boolean;
  reduced: boolean;
  impactFxId?: string;
  impactParticles: number;
}

const PRIORITY_RANK: Record<FxPriority, number> = {
  low: 0,
  normal: 1,
  high: 2,
  critical: 3,
};

export const FX_DEPTH_BANDS = {
  'ground-fx': 10,
  ground_decal: 10,
  world_floor: 10,
  telegraph: 20,
  'fx-low': 860,
  fx_low: 860,
  'fx-high': 920,
  fx_high: 920,
  world_actor_over: 920,
  floating_txt: 950,
  hud_below_modal: 48,
} as const satisfies Record<FxLayerBand, number>;

const MAX_DAMAGE_NUMBERS = 30;
const MAX_OVERHEAD_LABELS = 10;

interface FxJsonShape {
  sparkSwatches?: {
    atlasKey: string;
    ramps: Record<string, { swatchFrame: string; pipFrames: string[] }>;
  };
  effects?: FxCatalogEffectSpec[];
}

const FX_JSON = fxCatalogData as FxJsonShape;
const FX_CATALOG_MAP = new Map<string, FxCatalogEffectSpec>((FX_JSON.effects ?? []).map((e) => [e.fxId, e]));
const FX_PALETTE_RAMPS: Record<string, number[]> = Object.fromEntries(
  Object.entries((fxPalettesData as { ramps: Record<string, string[]> }).ramps).map(([k, arr]) => [
    k,
    arr.map((hex) => Number.parseInt(hex.replace('#', ''), 16)),
  ]),
);

const STATUS_DEF_MAP = new Map<string, StatusDef>((statusesData as StatusDef[]).map((s) => [s.id, s]));
const STATUS_PIP_COLOR_OVERRIDE: Record<string, number> = {
  'status.enemy.stunned': 0xffd447,
  'status.player.stunned': 0xffd447,
  'status.enemy.chilled': 0x52cfff,
  'status.player.scatter_slow': 0x52cfff,
  'status.player.sar_burn': 0xef4d65,
  'status.enemy.armor_cracked': 0xef4d65,
  'status.player.contaminated': 0xef4d65,
  'status.player.flash_blind': 0xffd447,
  'status.enemy.exposed_stealth': 0xffd447,
  'status.enemy.roi_marked': 0xffd447,
  'status.player.alara_dome': 0x4ce08a,
  'status.player.bismuth_shield': 0x4ce08a,
  'status.player.quench_aegis': 0x4ce08a,
  'status.player.shield_regen': 0x4ce08a,
  'status.player.haste': 0x88c8ff,
  'status.player.triage_focus': 0x88c8ff,
};

function resolveStatusPipColor(statusId: string): number {
  const override = STATUS_PIP_COLOR_OVERRIDE[statusId];
  if (override !== undefined) return override;
  const def = STATUS_DEF_MAP.get(statusId);
  if (def?.locksMovement || def?.locksSkills) return 0xffd447;
  if (def?.polarity === 'buff') return 0x4ce08a;
  if (def?.polarity === 'debuff') return 0xef4d65;
  return 0x88c8ff;
}

/**
 * Unified Scene-scoped PixelFX Manager supporting:
 * - fxBindings.json + optional fx.json catalog lookup
 * - Strict depth bands (ground-fx < telegraph < y-sort actors < fx-low < fx-high < UI)
 * - Per-key sprite object pools with 40 desktop / 24 mobile concurrent caps & priority eviction
 * - Pooled 1-3px pixel particle emitter (<=150 desktop / <=80 mobile)
 * - Pre-baked pooled telegraph textures (circle, line, cross, donut, cone; zero per-frame Graphics.clear)
 * - Pooled floating damage numbers (max 30) & RO overhead cast skill names (0.8s)
 * - Canvas-safe white hit-flash silhouette fallback when renderer is Phaser.CANVAS
 * - <=2px toggleable camera shake, hit-stop (40-100ms), WCAG 2.3.1 <=3/s FlashGovernor & debug overlay
 */
export class FxManager {
  private readonly scene: Phaser.Scene;
  private readonly bag: SceneDisposalBag;
  private readonly role: 'world' | 'hud';
  private readonly isCoarse: boolean;
  private readonly maxActiveFx: number;
  private readonly maxParticles: number;
  private readonly maxTelegraphs: number;

  private readonly spritePoolsByKey = new Map<string, SpritePoolEntry[]>();
  private readonly activeSprites: SpritePoolEntry[] = [];
  private readonly particles: PixelParticle[] = [];
  private readonly telegraphPool: TelegraphPoolEntry[] = [];
  private readonly damageNumbers: DamageNumberEntry[] = [];
  private readonly overheadLabels: OverheadLabelEntry[] = [];
  private readonly castBars = new Map<string, CastBarEntry>();
  private readonly mobBars = new Map<string, MobBarEntry>();
  private readonly activeHitFlashes = new Map<Phaser.GameObjects.Sprite | Phaser.GameObjects.Image, HitFlashEntry>();
  private readonly activeBeams = new Set<Phaser.GameObjects.Graphics>();
  private readonly lastPlayedAt = new Map<string, number>();
  private readonly extraSpecs = new Map<string, Partial<FxBindingSpec> & { priority?: FxPriority }>();

  private statusOverlayGraphic?: Phaser.GameObjects.Graphics;
  private lastStatusSignature = '';
  private targetReticle?: Phaser.GameObjects.Image;
  private debugText?: Phaser.GameObjects.Text;
  private debugEnabled = false;
  private activeFlashUntilMs = 0;

  private dedupedCount = 0;
  private evictedCount = 0;
  private flashesAllowed = 0;
  private flashesRejected = 0;
  private trauma = 0;
  private traumaClock = 0;
  private readonly activeProjectiles: ActiveProjectile[] = [];

  private readonly onSceneUpdate = (_time: number, delta: number): void => {
    this.updateProjectiles(delta);
    this.updateParticles(delta);
    this.updateTraumaShake(delta);
    for (const flash of this.activeHitFlashes.values()) {
      if (flash.overlay?.scene && flash.target.scene) {
        flash.overlay
          .setPosition(Math.round(flash.target.x), Math.round(flash.target.y))
          .setFlip(flash.target.flipX, flash.target.flipY)
          .setDepth(flash.target.depth + 0.1);
      }
    }
    if (this.debugEnabled) {
      this.refreshDebugOverlay();
    }
  };

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag, role: 'world' | 'hud' = 'hud') {
    this.scene = scene;
    this.bag = bag;
    this.role = role;
    this.isCoarse =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window || window.innerWidth <= 960);

    this.maxActiveFx = this.isCoarse ? 24 : 40;
    this.maxParticles = this.isCoarse ? 80 : 150;
    this.maxTelegraphs = this.isCoarse ? 8 : 16;

    this.scene.events.on(Phaser.Scenes.Events.UPDATE, this.onSceneUpdate);
    bag.trackCleanup(() => this.disposeAll());
  }

  /** Optional runtime registration for additional fx.json specs merged on top of fxBindings.json. */
  registerFxSpecs(specs: ReadonlyArray<Partial<FxBindingSpec> & { fxId: string; priority?: FxPriority }>): void {
    for (const spec of specs) {
      this.extraSpecs.set(spec.fxId, spec);
    }
  }

  preloadGroup(groupKey: string): void {
    const keys = new Set(fxBindingRegistry.getAtlasKeysForGroup(groupKey));
    for (const spec of FX_CATALOG_MAP.values()) {
      if (spec.preloadGroup === groupKey) keys.add(spec.atlasKey);
    }
    if (groupKey === 'dungeon:common' && FX_JSON.sparkSwatches?.atlasKey) {
      keys.add(FX_JSON.sparkSwatches.atlasKey);
    }
    let queued = false;
    for (const k of keys) {
      if (queueManifestKey(this.scene, k)) queued = true;
    }
    if (queued && !this.scene.load.isLoading()) {
      this.scene.load.start();
    }
  }

  playBurst(
    fxIdOrKey: string,
    x: number,
    y: number,
    opts: {
      layer?: FxLayerBand;
      scale?: number;
      critical?: boolean;
      priority?: FxPriority;
      frameRate?: number;
      bucketKey?: string;
      durationMs?: number;
      flipX?: boolean;
      rotationRad?: number;
    } = {},
  ): boolean {
    if (!this.scene.scene.isActive()) return false;
    const cat = FX_CATALOG_MAP.get(fxIdOrKey);
    const binding = fxBindingRegistry.get(fxIdOrKey);
    const extra = this.extraSpecs.get(fxIdOrKey);
    const layer =
      opts.layer ??
      extra?.layer ??
      cat?.layer ??
      binding?.layer ??
      (this.role === 'hud' ? 'hud_below_modal' : 'fx-high');

    if (this.role === 'hud' && layer !== 'hud_below_modal') return false;
    if (this.role === 'world' && layer === 'hud_below_modal') return false;

    const priority: FxPriority =
      opts.priority ?? extra?.priority ?? cat?.priority ?? (opts.critical ? 'critical' : 'normal');
    const reduced = this.getCombatSettings().reducedMotion;
    if (reduced && priority !== 'critical' && cat?.reducedMotionMode !== 'low_alpha') return false;

    const maxConc = cat?.maxConcurrent;
    if (maxConc !== undefined && maxConc > 0) {
      const sameActive = this.activeSprites.filter(
        (e) => e.fxId === fxIdOrKey && e.sprite.active && e.sprite.visible,
      ).length;
      if (sameActive >= maxConc) return false;
    }

    const nowMs = Date.now();
    const dedupeMs = extra?.dedupeMs ?? cat?.dedupeMs ?? binding?.dedupeMs ?? 60;
    const dedupeKey = opts.bucketKey ? `${fxIdOrKey}:${opts.bucketKey}` : fxIdOrKey;
    if (shouldDedupeFx(this.lastPlayedAt, dedupeKey, dedupeMs, nowMs)) {
      this.dedupedCount += 1;
      return false;
    }

    const texKey = extra?.atlasKey ?? cat?.atlasKey ?? binding?.atlasKey ?? fxIdOrKey;
    const framePrefix = extra?.framePrefix ?? cat?.framePrefix ?? binding?.framePrefix;
    const fps = opts.frameRate ?? extra?.fps ?? cat?.fps ?? binding?.fps ?? 15;
    const scale = opts.scale ?? cat?.scale ?? 1;
    const pivot = cat?.pivot;
    const loop = cat?.loop ?? false;

    if (!this.scene.textures.exists(texKey)) {
      if (queueManifestKey(this.scene, texKey) && !this.scene.load.isLoading()) {
        this.scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
          if (this.scene.scene.isActive()) {
            this.spawnInternal(
              fxIdOrKey,
              texKey,
              framePrefix,
              x,
              y,
              { ...opts, layer, frameRate: fps, priority, scale, pivot, loop },
              reduced,
            );
          }
        });
        this.scene.load.start();
      }
      return false;
    }

    return Boolean(
      this.spawnInternal(
        fxIdOrKey,
        texKey,
        framePrefix,
        x,
        y,
        { ...opts, layer, frameRate: fps, priority, scale, pivot, loop },
        reduced,
      ),
    );
  }

  /**
   * Fires a smooth linear-velocity PixelFX fireball/orb projectile from `(fromX, fromY)` to `(toX, toY)`
   * (optionally tracking a live target sprite), with oriented flame tail, trailing embers, and arrival impact.
   */
  playProjectileTravel(
    fxIdOrKey: string,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    opts: {
      scale?: number;
      durationMs?: number;
      ramp?: FxRampId;
      critical?: boolean;
      impactFxId?: string;
      impactParticles?: number;
      targetObj?: { x: number; y: number; scene?: Phaser.Scene };
      targetOffsetY?: number;
    } = {},
  ): boolean {
    if (!this.scene.scene.isActive()) return false;
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dist = Math.max(8, Math.hypot(dx, dy));
    const speedPxPerMs = 0.52;
    const travelMs = Math.max(140, Math.min(340, opts.durationMs ?? Math.round(dist / speedPxPerMs)));
    const rawAngle = Math.atan2(dy, dx);
    const ramp: FxRampId = opts.ramp ?? (opts.critical ? 'GOLD' : 'CYAN');
    const reduced = this.getCombatSettings().reducedMotion;

    const resolvedFxId =
      fxIdOrKey === 'fx.combat.skill.photon_burst.travel' && (opts.critical || ramp === 'GOLD')
        ? 'fx.combat.skill.fireball.gold'
        : fxIdOrKey;
    const cat = FX_CATALOG_MAP.get(resolvedFxId);
    const binding = fxBindingRegistry.get(resolvedFxId);
    const texKey = cat?.atlasKey ?? binding?.atlasKey ?? resolvedFxId;
    const framePrefix = cat?.framePrefix ?? binding?.framePrefix;
    const fps = cat?.fps ?? binding?.fps ?? 22;

    // Subtle crisp barrel ember puff at launch point
    this.emitPixelParticles(fromX, fromY, {
      ramp,
      count: opts.critical ? 5 : 3,
      speedMin: 20,
      speedMax: 48,
      lifeMs: 130,
      critical: opts.critical,
    });

    const spawnFallbackImpact = (): void => {
      if (opts.impactFxId) {
        const hitTmr = this.scene.time.delayedCall(Math.min(140, travelMs), () => {
          if (!this.scene.scene.isActive()) return;
          this.playBurst(opts.impactFxId!, toX, toY, { critical: opts.critical });
          if ((opts.impactParticles ?? 0) > 0) {
            this.emitPixelParticles(toX, toY, { ramp, count: opts.impactParticles, critical: opts.critical });
          }
        });
        this.bag.trackTimer(hitTmr);
      }
    };

    if (!this.scene.textures.exists(texKey)) {
      queueManifestKey(this.scene, texKey);
      spawnFallbackImpact();
      return true;
    }

    const effectiveDuration = reduced ? Math.min(110, travelMs) : travelMs;
    const entry = this.spawnInternal(
      resolvedFxId,
      texKey,
      framePrefix,
      fromX,
      fromY,
      {
        layer: 'fx-high',
        scale: opts.scale ?? 0.96,
        critical: opts.critical,
        priority: opts.critical ? 'critical' : 'high',
        frameRate: fps,
        pivot: cat?.pivot ?? { x: 0.72, y: 0.5 },
        loop: true,
        durationMs: effectiveDuration + 600,
        rotationRad: rawAngle,
      },
      reduced,
    );

    if (!entry) {
      spawnFallbackImpact();
      return true;
    }

    // Cancel any leftover loopTimer; updateProjectiles owns lifecycle deterministically
    entry.loopTimer?.remove(false);
    entry.loopTimer = undefined;

    this.activeProjectiles.push({
      entry,
      fromX,
      fromY,
      toX,
      toY,
      targetObj: opts.targetObj,
      targetOffsetY: opts.targetOffsetY ?? -14,
      elapsedMs: 0,
      durationMs: effectiveDuration,
      sparkTimerMs: 0,
      ramp,
      critical: Boolean(opts.critical),
      reduced,
      impactFxId: opts.impactFxId,
      impactParticles: opts.impactParticles ?? 0,
    });
    return true;
  }

  private updateProjectiles(deltaMs: number): void {
    if (this.activeProjectiles.length === 0) return;
    for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
      const p = this.activeProjectiles[i];
      const sp = p.entry.sprite;
      if (!sp.scene || !sp.active || !sp.visible) {
        this.activeProjectiles.splice(i, 1);
        continue;
      }

      if (p.targetObj?.scene) {
        p.toX = p.targetObj.x;
        p.toY = p.targetObj.y + p.targetOffsetY;
      }

      p.elapsedMs += deltaMs;
      const t = Math.min(1, p.elapsedMs / Math.max(1, p.durationMs));
      const ang = Math.atan2(p.toY - p.fromY, p.toX - p.fromX);
      const cx = p.fromX + (p.toX - p.fromX) * t;
      const cy = p.fromY + (p.toY - p.fromY) * t;
      sp.setPosition(cx, cy).setRotation(ang);

      p.sparkTimerMs += deltaMs;
      if (!p.reduced && p.sparkTimerMs >= 38 && t < 0.92) {
        p.sparkTimerMs = 0;
        this.emitPixelParticles(cx - Math.cos(ang) * 10, cy - Math.sin(ang) * 10, {
          ramp: p.ramp,
          count: 1,
          speedMin: 8,
          speedMax: 24,
          lifeMs: 150,
        });
      }

      if (t >= 1) {
        this.activeProjectiles.splice(i, 1);
        sp.setRotation(0).setFlip(false, false).setActive(false).setVisible(false).stop();
        const activeIdx = this.activeSprites.indexOf(p.entry);
        if (activeIdx >= 0) this.activeSprites.splice(activeIdx, 1);

        if (this.scene.scene.isActive()) {
          if (p.impactFxId) {
            this.playBurst(p.impactFxId, p.toX, p.toY, { critical: p.critical });
          }
          if (p.impactParticles > 0) {
            this.emitPixelParticles(p.toX, p.toY, {
              ramp: p.ramp,
              count: p.impactParticles,
              critical: p.critical,
            });
          }
        }
      }
    }
  }

  /**
   * Multi-layer playback for M3 combat skills (`fx.combat.charge` + `fx.combat.skill.*` + particles/flash).
   */
  playSkillMultiLayerFx(
    skillId: string,
    casterPos: { x: number; y: number },
    targetPos?: { x: number; y: number },
  ): boolean {
    if (!this.scene.scene.isActive()) return false;
    const tx = targetPos?.x ?? casterPos.x;
    const ty = targetPos?.y ?? casterPos.y;

    if (skillId === 'skill.combat.photon_burst') {
      const startX = casterPos.x;
      const startY = casterPos.y - 16;
      const endX = tx;
      const endY = ty - 12;
      this.playBurst('fx.combat.charge', startX, startY + 6, { scale: 0.72, durationMs: 200 });
      this.playProjectileTravel('fx.combat.skill.photon_burst.travel', startX, startY, endX, endY, {
        scale: 1.04,
        durationMs: 240,
        ramp: 'CYAN',
        impactFxId: 'fx.combat.skill.photon_burst.impact',
        impactParticles: 10,
      });
      return true;
    }

    if (skillId === 'skill.combat.pulse_scan') {
      this.playBurst('fx.combat.skill.pulse_scan', tx, ty - 8);
      this.emitPixelParticles(tx, ty - 8, { ramp: 'CYAN', count: 8 });
      return true;
    }

    if (skillId === 'skill.combat.shield_barrier') {
      this.playBurst('fx.combat.skill.shield_barrier.loop', casterPos.x, casterPos.y - 6, { durationMs: 3200 });
      this.emitPixelParticles(casterPos.x, casterPos.y - 10, { ramp: 'BLUE', count: 8 });
      return true;
    }

    if (skillId === 'skill.combat.static_field') {
      this.playBurst('fx.combat.skill.static_field.loop', tx, ty, { durationMs: 3500 });
      this.emitPixelParticles(tx, ty, { ramp: 'PURPLE', count: 10 });
      return true;
    }

    if (skillId === 'skill.combat.resonance_wave') {
      this.playBurst('fx.combat.charge', casterPos.x, casterPos.y - 8, { durationMs: 240 });
      this.playBurst('fx.combat.skill.resonance_wave', casterPos.x, casterPos.y);
      this.emitPixelParticles(casterPos.x, casterPos.y, { ramp: 'BLUE', count: 12 });
      return true;
    }

    if (skillId === 'skill.combat.xray_overdrive') {
      this.playBurst('fx.combat.charge', casterPos.x, casterPos.y - 10, { durationMs: 320, critical: true });
      this.playBurst('fx.combat.skill.xray_overdrive', tx, ty - 8, { critical: true });
      this.emitPixelParticles(tx, ty - 8, { ramp: 'GOLD', count: 16, critical: true });
      this.triggerSafeFlash(0.18, 120, [255, 212, 71]);
      this.triggerCameraShake(0.0018, 100, 'ult');
      return true;
    }

    return false;
  }

  /** Pooled 1-3px pixel particle burst (<=150 desktop / <=80 mobile, Canvas-safe swatches & fx.json pips). */
  emitPixelParticles(
    x: number,
    y: number,
    opts: {
      count?: number;
      ramp?: FxRampId;
      colors?: number[];
      minSize?: 1 | 2 | 3;
      maxSize?: 1 | 2 | 3;
      speedMin?: number;
      speedMax?: number;
      lifeMs?: number;
      gravityY?: number;
      angleDeg?: number;
      spreadDeg?: number;
      depth?: number;
      critical?: boolean;
    } = {},
  ): number {
    if (!this.scene.scene.isActive()) return 0;
    const reduced = this.getCombatSettings().reducedMotion;
    if (reduced && !opts.critical) return 0;

    const requested = opts.count ?? 8;
    const count = reduced ? Math.min(4, requested) : this.isCoarse ? Math.ceil(requested * 0.65) : requested;
    const rampColors = opts.ramp ? FX_PALETTE_RAMPS[opts.ramp] : undefined;
    const colors =
      opts.colors && opts.colors.length > 0
        ? opts.colors
        : rampColors && rampColors.length > 0
          ? rampColors
          : [0xffd447, 0x52cfff, 0xffffff];
    const minSize = opts.minSize ?? 1;
    const maxSize = Math.max(minSize, opts.maxSize ?? 3) as 1 | 2 | 3;
    const speedMin = opts.speedMin ?? 24;
    const speedMax = opts.speedMax ?? 88;
    const lifeMs = opts.lifeMs ?? 280;
    const gravityY = opts.gravityY ?? 120;
    const baseAngle = opts.angleDeg ?? -90;
    const spread = opts.spreadDeg ?? 360;
    const depth = opts.depth ?? FX_DEPTH_BANDS['fx-high'];

    const swatchCfg = opts.ramp ? FX_JSON.sparkSwatches : undefined;
    const pipFrames = swatchCfg && opts.ramp ? swatchCfg.ramps[opts.ramp]?.pipFrames : undefined;
    const useBakedPips = Boolean(
      swatchCfg && pipFrames && pipFrames.length > 0 && this.scene.textures.exists(swatchCfg.atlasKey),
    );

    let spawned = 0;
    for (let i = 0; i < count; i++) {
      let slot = this.particles.find((p) => !p.active);
      if (!slot) {
        if (this.particles.length >= this.maxParticles) {
          slot = this.particles.reduce((oldest, cur) => (cur.ageMs > oldest.ageMs ? cur : oldest), this.particles[0]);
        } else {
          const placeholderKey = ensurePixelSwatchTexture(this.scene, 1, colors[0]);
          if (!placeholderKey) break;
          const img = this.scene.add.image(x, y, placeholderKey).setActive(false).setVisible(false);
          slot = { img, vx: 0, vy: 0, gravityY: 0, ageMs: 0, lifeMs: 1, active: false };
          this.particles.push(slot);
        }
      }

      const sizeIdx = Math.floor(Math.random() * (maxSize - minSize + 1));
      const size = (minSize + sizeIdx) as 1 | 2 | 3;
      const rad = Phaser.Math.DegToRad(baseAngle + (Math.random() - 0.5) * spread);
      const spd = speedMin + Math.random() * Math.max(0, speedMax - speedMin);

      if (useBakedPips && swatchCfg && pipFrames) {
        const frameName = pipFrames[Math.min(pipFrames.length - 1, size - 1)];
        slot.img.setTexture(swatchCfg.atlasKey, frameName);
      } else {
        const color = colors[i % colors.length];
        const texKey = ensurePixelSwatchTexture(this.scene, size, color);
        if (!texKey) continue;
        slot.img.setTexture(texKey);
      }

      slot.img.setPosition(Math.round(x), Math.round(y)).setDepth(depth).setAlpha(1).setActive(true).setVisible(true);
      slot.vx = Math.cos(rad) * spd;
      slot.vy = Math.sin(rad) * spd;
      slot.gravityY = gravityY;
      slot.ageMs = 0;
      slot.lifeMs = Math.max(60, lifeMs + (Math.random() - 0.5) * 80);
      slot.active = true;
      spawned += 1;
    }
    return spawned;
  }

  /**
   * Fires a smooth PixelFX fireball projectile along `(sx, sy) -> (ex, ey)` instead of dotted line rects.
   */
  playSegmentedBeam(sx: number, sy: number, ex: number, ey: number, coreColor = 0xd9fbff, _rimColor = 0x52cfff): void {
    const isGold = coreColor === 0xfff0a6 || coreColor === 0xffd447;
    this.playProjectileTravel(
      isGold ? 'fx.combat.skill.fireball.gold' : 'fx.combat.skill.photon_burst.travel',
      sx,
      sy,
      ex,
      ey,
      {
        scale: isGold ? 1.0 : 0.92,
        durationMs: 220,
        ramp: isGold ? 'GOLD' : 'CYAN',
        critical: isGold,
        impactFxId: isGold ? 'fx.combat.hit.crit' : 'fx.combat.hit.normal',
        impactParticles: 4,
      },
    );
  }

  /**
   * Trauma-based smooth dual-sine camera shake (game-feel skill), strictly capped <= 2px
   * on crit, ult, or boss big hits, decaying in real time and returning cleanly to (0, 0).
   */
  triggerCameraShake(intensity = 0.0015, _durationMs = 90, reason: ShakeReason = 'crit'): void {
    if (!this.scene.scene.isActive() || !this.scene.cameras?.main) return;
    const settings = this.getCombatSettings();
    if (settings.reducedMotion || settings.screenShake === false) return;
    if (reason === 'normal') return;

    const add = reason === 'ult' ? 0.85 : reason === 'boss_hit' ? 0.65 : Math.min(0.7, Math.max(0.35, intensity * 350));
    this.trauma = Math.min(1, this.trauma + add);
  }

  private updateTraumaShake(deltaMs: number): void {
    const cam = this.scene.cameras?.main;
    if (!cam) return;
    const settings = this.getCombatSettings();
    if (settings.reducedMotion || settings.screenShake === false || this.trauma <= 0) {
      if (this.trauma > 0 || cam.followOffset.x !== 0 || cam.followOffset.y !== 0) {
        this.trauma = 0;
        cam.followOffset.set(0, 0);
      }
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
    this.trauma = Math.max(0, this.trauma - 2.8 * dt);
    if (this.trauma <= 0.001) {
      this.trauma = 0;
      cam.followOffset.set(0, 0);
      return;
    }

    const shake = this.trauma * this.trauma; // trauma^2 curve capped <= 2px
    this.traumaClock += dt * 36;
    const ox = Math.round(2 * shake * Math.sin(this.traumaClock * 1.7));
    const oy = Math.round(2 * shake * Math.sin(this.traumaClock * 2.3));
    cam.followOffset.set(ox, oy);
  }

  /** Brief elastic squash & stretch pop on hit/cast (always settles back to exact base scale). */
  triggerSquashStretch(
    target: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image | undefined,
    peakScaleX = 1.14,
    peakScaleY = 0.88,
    durationMs = 110,
  ): void {
    if (!target || !target.scene || this.getCombatSettings().reducedMotion) return;
    const baseScale = Math.abs(target.scaleX) > 1.5 ? 2 : 1;
    const signX = target.scaleX < 0 ? -1 : 1;
    this.scene.tweens.killTweensOf(target);
    target.setScale(signX * baseScale * peakScaleX, baseScale * peakScaleY);
    this.scene.tweens.add({
      targets: target,
      scaleX: signX * baseScale,
      scaleY: baseScale,
      duration: Math.max(60, Math.min(180, durationMs)),
      ease: 'Back.easeOut',
    });
  }

  /** Host-safe hit-stop (40..100ms) pausing only attacker/target animations without freezing timers/HUD. */
  triggerHitStop(durationMs = 60, targets: ReadonlyArray<Phaser.GameObjects.Sprite | undefined> = []): void {
    if (!this.scene.scene.isActive()) return;
    if (this.getCombatSettings().reducedMotion) return;
    const clampedMs = Math.max(40, Math.min(100, Math.round(durationMs)));
    const paused: Phaser.GameObjects.Sprite[] = [];
    for (const sp of targets) {
      if (sp && sp.scene && sp.anims?.isPlaying && !sp.anims.isPaused) {
        sp.anims.pause();
        paused.push(sp);
      }
    }
    if (paused.length === 0) return;
    const timer = this.scene.time.delayedCall(clampedMs, () => {
      for (const sp of paused) {
        if (sp.scene && sp.anims) sp.anims.resume();
      }
    });
    this.bag.trackTimer(timer);
  }

  /**
   * Hit flash on a sprite/image using setTintFill in WebGL or a cached Canvas-safe silhouette overlay
   * when running under Phaser.CANVAS.
   */
  triggerHitFlash(
    target: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image,
    durationMs = 65,
    color = 0xffffff,
  ): void {
    if (!this.scene.scene.isActive() || !target.scene) return;
    const existing = this.activeHitFlashes.get(target);
    if (existing) {
      existing.timer?.remove(false);
      existing.overlay?.destroy();
      this.activeHitFlashes.delete(target);
    }

    const clampedMs = Math.max(35, Math.min(140, durationMs));
    const isWebGl = this.scene.game?.renderer?.type === Phaser.WEBGL;

    if (isWebGl) {
      target.setTintFill(color);
      const timer = this.scene.time.delayedCall(clampedMs, () => {
        if (target.scene) target.clearTint();
        this.activeHitFlashes.delete(target);
      });
      this.bag.trackTimer(timer);
      this.activeHitFlashes.set(target, { target, timer });
      return;
    }

    // Phaser.CANVAS fallback: cached matching-frame solid silhouette overlay
    const flashKey = ensureHitFlashTexture(this.scene, target.texture.key, target.frame.name, color);
    if (!flashKey) return;

    const overlay = this.scene.add
      .image(Math.round(target.x), Math.round(target.y), flashKey)
      .setOrigin(target.originX, target.originY)
      .setScale(target.scaleX, target.scaleY)
      .setFlip(target.flipX, target.flipY)
      .setRotation(target.rotation)
      .setAlpha(0.88)
      .setDepth(target.depth + 0.1);

    const timer = this.scene.time.delayedCall(clampedMs, () => {
      overlay.destroy();
      this.activeHitFlashes.delete(target);
    });
    this.bag.trackTimer(timer);
    this.activeHitFlashes.set(target, { target, overlay, timer });
  }

  /** WCAG 2.3.1 governed camera/screen flash shared across scenes with non-stacking luminance lock. */
  triggerSafeFlash(alpha = 0.25, durationMs = 180, colorRgb: [number, number, number] = [255, 240, 166]): boolean {
    if (!this.scene.scene.isActive() || !this.scene.cameras?.main) return false;
    const nowMs = Date.now();
    if (!globalFlashGovernor.tryAcquireFlash(nowMs)) {
      this.flashesRejected += 1;
      return false;
    }
    this.flashesAllowed += 1;
    const reduced = this.getCombatSettings().reducedMotion;
    const nonStackingAlpha = nowMs < this.activeFlashUntilMs ? Math.min(alpha, 0.14) : alpha;
    const safe = resolveSafeFlashParams(nonStackingAlpha, durationMs, reduced);
    this.activeFlashUntilMs = nowMs + safe.durationMs;

    const rect = this.scene.add
      .rectangle(640, 360, 1280, 720, Phaser.Display.Color.GetColor(colorRgb[0], colorRgb[1], colorRgb[2]), safe.alpha)
      .setScrollFactor(0)
      .setDepth(this.role === 'hud' ? FX_DEPTH_BANDS.hud_below_modal : 980);
    this.scene.tweens.add({
      targets: rect,
      alpha: 0,
      duration: safe.durationMs,
      onComplete: () => rect.destroy(),
    });
    return true;
  }

  /**
   * Pooled pre-baked telegraph sprites (circle, line, cross, donut, cone) with non-color patterns
   * and smooth fill progress. Never clears/redraws Graphics every frame.
   */
  syncTelegraphs(telegraphs: ReadonlyArray<Readonly<ExtendedTelegraph | TelegraphInstance>>, nowTick: number): void {
    if (!this.scene.scene.isActive()) return;
    const activeCount = Math.min(this.maxTelegraphs, telegraphs.length);

    while (this.telegraphPool.length < activeCount) {
      const base = this.scene.add.image(0, 0, '__DEFAULT').setDepth(FX_DEPTH_BANDS.telegraph).setVisible(false);
      const fill = this.scene.add
        .image(0, 0, '__DEFAULT')
        .setDepth(FX_DEPTH_BANDS.telegraph + 1)
        .setVisible(false);
      this.telegraphPool.push({ base, fill });
    }

    for (let idx = 0; idx < this.telegraphPool.length; idx++) {
      const entry = this.telegraphPool[idx];
      const tel = idx < activeCount ? telegraphs[idx] : undefined;
      if (!tel) {
        entry.base.setVisible(false).setActive(false);
        entry.fill.setVisible(false).setActive(false);
        continue;
      }

      const shape = tel.shape as TelegraphShapeKind;
      const innerR = 'innerRadiusPx' in tel ? tel.innerRadiusPx : undefined;
      const subMetric = shape === 'donut' ? (innerR ?? Math.round(tel.radiusOrLengthPx * 0.45)) : tel.widthOrAngleDeg;
      const baked = ensureTelegraphTextures(this.scene, shape, tel.radiusOrLengthPx, subMetric);
      if (!baked) {
        entry.base.setVisible(false);
        entry.fill.setVisible(false);
        continue;
      }

      const totalTicks = Math.max(1, tel.endsAtTick - tel.startsAtTick);
      const progress = Math.max(0, Math.min(1, (nowTick - tel.startsAtTick) / totalTicks));
      const rx = Math.round(tel.x);
      const ry = Math.round(tel.y);
      const rad = Phaser.Math.DegToRad(tel.angleDeg);

      entry.base.setTexture(baked.baseKey).setActive(true).setVisible(true).setAlpha(0.95);
      entry.fill
        .setTexture(baked.fillKey)
        .setActive(true)
        .setVisible(true)
        .setAlpha(0.45 + progress * 0.45);
      entry.fill.setCrop();

      if (shape === 'line') {
        const targetW = Math.max(16, tel.radiusOrLengthPx + 8);
        const targetH = Math.max(16, tel.widthOrAngleDeg + 8);
        entry.base.setOrigin(0, 0.5).setPosition(rx, ry).setRotation(rad).setDisplaySize(targetW, targetH);
        entry.fill.setOrigin(0, 0.5).setPosition(rx, ry).setRotation(rad).setDisplaySize(targetW, targetH);
        const cropW = Math.max(1, Math.round(baked.texWidth * progress));
        entry.fill.setCrop(0, 0, cropW, baked.texHeight);
      } else {
        const span = tel.radiusOrLengthPx * 2 + 8;
        const rot = shape === 'cone' ? rad : 0;
        entry.base.setOrigin(0.5, 0.5).setPosition(rx, ry).setRotation(rot).setDisplaySize(span, span);
        const fillScale = shape === 'donut' ? 1 : 0.15 + progress * 0.85;
        entry.fill
          .setOrigin(0.5, 0.5)
          .setPosition(rx, ry)
          .setRotation(rot)
          .setDisplaySize(Math.max(4, Math.round(span * fillScale)), Math.max(4, Math.round(span * fillScale)));
      }
    }
  }

  /** Pooled floating combat damage/heal/absorb numbers (max 30). */
  playDamageNumber(x: number, y: number, value: number | string, kind: DamageNumberKind = 'normal'): boolean {
    if (!this.scene.scene.isActive()) return false;
    const settings = this.getCombatSettings();
    if (settings.damageNumbers === false) return false;

    let slot = this.damageNumbers.find((d) => !d.active);
    if (!slot) {
      if (this.damageNumbers.length >= MAX_DAMAGE_NUMBERS) {
        slot = this.damageNumbers.reduce(
          (oldest, cur) => (cur.startedAt < oldest.startedAt ? cur : oldest),
          this.damageNumbers[0],
        );
        slot.tween?.stop();
      } else {
        const txt = createThaiText(this.scene, x, y, '', {
          preset: 'badge',
          fontSize: '13px',
          color: '#ffffff',
          stroke: '#141a33',
          strokeThickness: 3,
        })
          .setOrigin(0.5)
          .setDepth(FX_DEPTH_BANDS.floating_txt)
          .setVisible(false);
        slot = { text: txt, startedAt: 0, active: false };
        this.damageNumbers.push(slot);
      }
    }

    const label =
      kind === 'absorb'
        ? typeof value === 'string'
          ? value
          : 'Absorb'
        : kind === 'heal'
          ? `+${value}`
          : kind === 'crit'
            ? `CRIT ${value}!`
            : `${value}`;

    const color =
      kind === 'crit'
        ? '#ffd447'
        : kind === 'player_hit'
          ? '#ef4d65'
          : kind === 'heal'
            ? '#4ce08a'
            : kind === 'absorb'
              ? '#52cfff'
              : '#ffffff';

    const fontSize = kind === 'crit' ? '16px' : kind === 'player_hit' ? '14px' : kind === 'absorb' ? '12px' : '13px';
    const rx = Math.round(x + (Math.random() - 0.5) * 10);
    const ry = Math.round(y);
    const reduced = settings.reducedMotion;

    slot.tween?.stop();
    slot.startedAt = Date.now();
    slot.active = true;
    slot.text
      .setText(label)
      .setColor(color)
      .setFontSize(fontSize)
      .setPosition(rx, ry)
      .setAlpha(1)
      .setScale(kind === 'crit' && !reduced ? 1.28 : 1)
      .setActive(true)
      .setVisible(true);

    const risePx = kind === 'crit' ? 24 : 18;
    const duration = kind === 'crit' ? 680 : 540;
    slot.tween = this.scene.tweens.add({
      targets: slot.text,
      y: ry - (reduced ? 8 : risePx),
      scale: 1,
      alpha: { from: 1, to: 0 },
      duration: reduced ? 360 : duration,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        if (slot) {
          slot.active = false;
          if (slot.text.scene) slot.text.setActive(false).setVisible(false);
        }
      },
    });
    return true;
  }

  /** Target reticle positioned cleanly under the locked/soft target's feet. */
  syncTargetReticle(target: { x: number; y: number; radiusPx?: number; isBoss?: boolean } | null): void {
    if (!this.scene.scene.isActive()) return;
    if (!target) {
      this.targetReticle?.setVisible(false);
      return;
    }
    const key = ensureTargetReticleTexture(this.scene);
    if (!key) return;
    if (!this.targetReticle) {
      this.targetReticle = this.scene.add
        .image(0, 0, key)
        .setDepth(FX_DEPTH_BANDS['ground-fx'] + 2)
        .setOrigin(0.5);
    }
    const scale = target.isBoss ? 1.35 : Math.max(0.85, Math.min(1.5, (target.radiusPx ?? 16) / 16));
    this.targetReticle
      .setPosition(Math.round(target.x), Math.round(target.y + 2))
      .setScale(scale)
      .setVisible(true);
  }

  /** RO-style overhead floating cast skill name above caster head (0.8s, non-overlapping, toggleable). */
  playOverheadSkillName(
    x: number,
    y: number,
    skillName: string,
    opts: { color?: string; durationMs?: number } = {},
  ): boolean {
    if (!this.scene.scene.isActive() || !skillName) return false;
    const settings = this.getCombatSettings();
    if (settings.overheadSkillNames === false) return false;

    const rx = Math.round(x);
    let ry = Math.round(y);
    // Avoid overlapping labels on rapid combo/skill casts
    for (let pass = 0; pass < 4; pass++) {
      const collides = this.overheadLabels.some(
        (l) => l.active && l.text.scene && Math.abs(l.text.x - rx) < 80 && Math.abs(l.text.y - ry) < 16,
      );
      if (!collides) break;
      ry -= 16;
    }

    let slot = this.overheadLabels.find((l) => !l.active);
    if (!slot) {
      if (this.overheadLabels.length >= MAX_OVERHEAD_LABELS) {
        slot = this.overheadLabels[0];
        slot.timer?.remove(false);
      } else {
        const text = createThaiText(this.scene, rx, ry, '', {
          preset: 'caption',
          fontSize: '11px',
          color: '#ffef9f',
          stroke: '#0a1330',
          strokeThickness: 3,
        })
          .setOrigin(0.5)
          .setDepth(FX_DEPTH_BANDS.floating_txt + 2)
          .setVisible(false);
        slot = { text, active: false };
        this.overheadLabels.push(slot);
      }
    }

    slot.timer?.remove(false);
    slot.active = true;
    slot.text
      .setText(skillName)
      .setColor(opts.color ?? '#ffef9f')
      .setPosition(rx, ry)
      .setAlpha(1)
      .setVisible(true);

    const dur = opts.durationMs ?? 800;
    slot.timer = this.scene.time.delayedCall(dur, () => {
      if (slot) {
        slot.active = false;
        if (slot.text.scene) slot.text.setVisible(false);
      }
    });
    this.bag.trackTimer(slot.timer);
    return true;
  }

  /** Pooled cast progress bar for casts >= 300ms. */
  syncCastBar(
    casterId: string,
    x: number,
    y: number,
    label: string,
    progress01: number,
    durationMs: number,
    active: boolean,
  ): void {
    if (!this.scene.scene.isActive()) return;
    const existing = this.castBars.get(casterId);
    if (!active || durationMs < 300) {
      if (existing) {
        existing.bg.setVisible(false);
        existing.fill.setVisible(false);
        existing.label.setVisible(false);
      }
      return;
    }

    const barW = 46;
    const barH = 5;
    let entry = existing;
    if (!entry) {
      const bg = this.scene.add
        .rectangle(0, 0, barW, barH, 0x0a1330, 0.92)
        .setStrokeStyle(1, 0x88c8ff)
        .setDepth(FX_DEPTH_BANDS.floating_txt - 2);
      const fill = this.scene.add
        .rectangle(0, 0, barW - 2, barH - 2, 0xffd447, 1)
        .setOrigin(0, 0.5)
        .setDepth(FX_DEPTH_BANDS.floating_txt - 1);
      const lbl = createThaiText(this.scene, 0, 0, label, {
        preset: 'caption',
        fontSize: '9px',
        color: '#fff4c8',
        stroke: '#0a1330',
        strokeThickness: 2,
      })
        .setOrigin(0.5, 1)
        .setDepth(FX_DEPTH_BANDS.floating_txt - 1);
      entry = { bg, fill, label: lbl };
      this.castBars.set(casterId, entry);
    }

    const rx = Math.round(x);
    const ry = Math.round(y);
    const pct = Math.max(0, Math.min(1, progress01));
    entry.bg.setPosition(rx, ry).setVisible(true);
    entry.fill
      .setPosition(rx - (barW - 2) / 2, ry)
      .setSize(Math.max(1, Math.round((barW - 2) * pct)), barH - 2)
      .setVisible(true);
    if (entry.label.text !== label) entry.label.setText(label);
    entry.label.setPosition(rx, ry - 4).setVisible(true);
  }

  /**
   * Pooled overhead mob HP bars:
   * - Normal mobs show on hit or target lock and fade out after 3s
   * - Elite mobs always display HP bar + name badge
   */
  syncMobHpBars(mobs: ReadonlyArray<MobOverheadBarInput>, nowMs = Date.now()): void {
    if (!this.scene.scene.isActive()) return;
    const seen = new Set<string>();

    for (const mob of mobs) {
      if (mob.hp <= 0 || mob.isBoss) continue;
      const sinceHit = mob.lastHitAtMs ? nowMs - mob.lastHitAtMs : Infinity;
      const shouldShow = Boolean(mob.isElite || mob.isTargeted || sinceHit < 3000);
      if (!shouldShow) continue;

      seen.add(mob.id);
      let entry = this.mobBars.get(mob.id);
      const barW = mob.isElite ? 40 : 28;
      const barH = mob.isElite ? 5 : 4;
      if (!entry) {
        const bg = this.scene.add
          .rectangle(0, 0, barW, barH, 0x0a1330, 0.92)
          .setStrokeStyle(1, mob.isElite ? 0xffd447 : 0x4b70aa)
          .setDepth(900);
        const fill = this.scene.add
          .rectangle(0, 0, barW - 2, barH - 2, mob.isElite ? 0xffa73b : 0xef4d65, 1)
          .setOrigin(0, 0.5)
          .setDepth(901);
        const nameText = createThaiText(this.scene, 0, 0, mob.name, {
          preset: 'caption',
          fontSize: '9px',
          color: mob.isElite ? '#ffd447' : '#eaf3ff',
          stroke: '#0a1330',
          strokeThickness: 2,
        })
          .setOrigin(0.5, 1)
          .setDepth(902);
        entry = { bg, fill, nameText };
        this.mobBars.set(mob.id, entry);
      }

      let alpha = 1;
      if (!mob.isElite && !mob.isTargeted && sinceHit >= 2200) {
        alpha = Math.max(0, 1 - (sinceHit - 2200) / 800);
      }
      const rx = Math.round(mob.x);
      const ry = Math.round(mob.y - (mob.isElite ? 42 : 34));
      const pct = mob.maxHp > 0 ? Math.max(0, Math.min(1, mob.hp / mob.maxHp)) : 0;

      entry.bg.setPosition(rx, ry).setAlpha(alpha).setVisible(true);
      entry.fill
        .setPosition(rx - (barW - 2) / 2, ry)
        .setSize(Math.max(1, Math.round((barW - 2) * pct)), barH - 2)
        .setAlpha(alpha)
        .setVisible(pct > 0);
      const nameVisible = Boolean(mob.isElite || mob.isTargeted);
      entry.nameText.setVisible(nameVisible);
      if (nameVisible) {
        const nextName = mob.isElite ? `◆ ${mob.name}` : mob.name;
        if (entry.nameText.text !== nextName) entry.nameText.setText(nextName);
        entry.nameText.setPosition(rx, ry - 4).setAlpha(alpha);
      }
    }

    for (const [id, entry] of this.mobBars.entries()) {
      if (!seen.has(id)) {
        entry.bg.setVisible(false);
        entry.fill.setVisible(false);
        entry.nameText.setVisible(false);
      }
    }
  }

  /** Status indicator micro-pips above entities (only redraws when entity positions/statuses change). */
  syncStatusOverlays(entities: readonly CombatEntityState[]): void {
    if (!this.scene.scene.isActive()) return;
    if (!this.statusOverlayGraphic) {
      this.statusOverlayGraphic = this.scene.add.graphics().setDepth(FX_DEPTH_BANDS['fx-high'] + 15);
    }

    let sig = '';
    for (const ent of entities) {
      if (ent.hp <= 0 || ent.statuses.length === 0) continue;
      sig += `${ent.id}:${Math.round(ent.x)},${Math.round(ent.y)}:${ent.statuses.map((s) => s.statusId).join(',')};`;
    }
    if (sig === this.lastStatusSignature) return;
    this.lastStatusSignature = sig;

    const g = this.statusOverlayGraphic;
    g.clear();
    if (!sig) return;

    for (const ent of entities) {
      if (ent.hp <= 0 || ent.statuses.length === 0) continue;
      let offset = -((ent.statuses.length - 1) * 5);
      for (const st of ent.statuses) {
        const color = resolveStatusPipColor(st.statusId);
        const pipY = Math.round(ent.y - (ent.isBoss ? 68 : 52));
        g.fillStyle(0x141a33, 1);
        g.fillRect(Math.round(ent.x + offset - 3), pipY - 3, 6, 6);
        g.fillStyle(color, 1);
        g.fillRect(Math.round(ent.x + offset - 2), pipY - 2, 4, 4);
        offset += 8;
      }
    }
  }

  /** Toggles a lightweight dev FX telemetry overlay (active pools, particles, FlashGovernor). */
  setDebugOverlayEnabled(enabled: boolean): void {
    this.debugEnabled = enabled;
    if (!enabled) {
      this.debugText?.setVisible(false);
      return;
    }
    if (!this.debugText) {
      this.debugText = this.scene.add
        .text(8, 8, '', {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#8ef8c8',
          backgroundColor: 'rgba(10, 19, 48, 0.78)',
          padding: { x: 4, y: 3 },
        })
        .setScrollFactor(0)
        .setDepth(999);
    }
    this.debugText.setVisible(true);
    this.refreshDebugOverlay();
  }

  toggleDebugOverlay(): boolean {
    this.setDebugOverlayEnabled(!this.debugEnabled);
    return this.debugEnabled;
  }

  getFxStats(): FxStatsSnapshot {
    const renderer = this.scene.game?.renderer?.type;
    return {
      role: this.role,
      rendererType: renderer === Phaser.WEBGL ? 'webgl' : renderer === Phaser.CANVAS ? 'canvas' : 'headless',
      activeSprites: this.activeSprites.filter((e) => e.sprite.active && e.sprite.visible).length,
      poolCapacity: this.maxActiveFx,
      activeParticles: this.particles.filter((p) => p.active).length,
      particleCapacity: this.maxParticles,
      activeTelegraphs: this.telegraphPool.filter((t) => t.base.visible).length,
      telegraphCapacity: this.maxTelegraphs,
      activeDamageNumbers: this.damageNumbers.filter((d) => d.active).length,
      damageNumberCapacity: MAX_DAMAGE_NUMBERS,
      activeBeams: this.activeBeams.size,
      dedupedCount: this.dedupedCount,
      evictedCount: this.evictedCount,
      flashesAllowed: this.flashesAllowed,
      flashesRejected: this.flashesRejected,
      reducedMotion: this.getCombatSettings().reducedMotion,
    };
  }

  private refreshDebugOverlay(): void {
    if (!this.debugText?.scene) return;
    const s = this.getFxStats();
    this.debugText.setText(
      `FX(${s.role}/${s.rendererType}) sp:${s.activeSprites}/${s.poolCapacity} pt:${s.activeParticles}/${s.particleCapacity} tel:${s.activeTelegraphs}/${s.telegraphCapacity} dmg:${s.activeDamageNumbers}/${s.damageNumberCapacity} fl:${s.flashesAllowed}/${s.flashesRejected} ded:${s.dedupedCount} ev:${s.evictedCount}`,
    );
  }

  private getCombatSettings(): CombatVisualSettings {
    return gameStore.getProfile().settings as CombatVisualSettings;
  }

  private updateParticles(deltaMs: number): void {
    if (this.particles.length === 0) return;
    const dt = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
    for (const p of this.particles) {
      if (!p.active) continue;
      p.ageMs += deltaMs;
      if (p.ageMs >= p.lifeMs || !p.img.scene) {
        p.active = false;
        if (p.img.scene) p.img.setActive(false).setVisible(false);
        continue;
      }
      p.vy += p.gravityY * dt;
      p.img.x = Math.round(p.img.x + p.vx * dt);
      p.img.y = Math.round(p.img.y + p.vy * dt);
      const t = p.ageMs / p.lifeMs;
      p.img.setAlpha(t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4));
    }
  }

  private spawnInternal(
    fxId: string,
    texKey: string,
    framePrefix: string | undefined,
    x: number,
    y: number,
    opts: {
      layer: FxLayerBand;
      scale?: number;
      critical?: boolean;
      priority: FxPriority;
      frameRate?: number;
      pivot?: { x: number; y: number };
      loop?: boolean;
      durationMs?: number;
      flipX?: boolean;
      rotationRad?: number;
    },
    reduced: boolean,
  ): SpritePoolEntry | null {
    const poolKey = `${texKey}:${framePrefix ?? '*'}`;
    const animKey = framePrefix ? `${texKey}:${framePrefix}:${opts.loop ? 'loop' : 'pooled'}` : `${texKey}-pooled-anim`;
    if (!this.scene.anims.exists(animKey)) {
      let frames = this.scene.textures
        .get(texKey)
        .getFrameNames()
        .filter((n) => n !== '__BASE');
      if (framePrefix) {
        frames = frames
          .filter((n) => n === framePrefix || n.startsWith(`${framePrefix}-`))
          .sort((a, b) => {
            const na = Number.parseInt(a.split('-').pop() ?? '0', 10) || 0;
            const nb = Number.parseInt(b.split('-').pop() ?? '0', 10) || 0;
            return na - nb;
          });
      }
      if (frames.length === 0) return null;
      this.scene.anims.create({
        key: animKey,
        frames: frames.map((frame) => ({ key: texKey, frame })),
        frameRate: opts.frameRate ?? (reduced ? 14 : 16),
        repeat: opts.loop ? -1 : 0,
      });
    }

    this.reclaimInactiveSprites();
    if (this.activeSprites.length >= this.maxActiveFx) {
      const evicted = this.evictLowestPrioritySprite(opts.priority);
      if (!evicted) return null;
    }

    const depth = FX_DEPTH_BANDS[opts.layer];
    const rx = Math.round(x);
    const ry = Math.round(y);
    let bucket = this.spritePoolsByKey.get(poolKey);
    if (!bucket) {
      bucket = [];
      this.spritePoolsByKey.set(poolKey, bucket);
    }

    let entry = bucket.find((e) => e.sprite.scene && (!e.sprite.active || !e.sprite.visible));
    if (!entry) {
      const sprite = this.scene.add.sprite(rx, ry, texKey).setDepth(depth);
      entry = { fxId, key: poolKey, sprite, priority: opts.priority, startedAt: Date.now() };
      bucket.push(entry);
    } else {
      entry.fxId = fxId;
      entry.sprite.setTexture(texKey).setPosition(rx, ry).setDepth(depth).setActive(true).setVisible(true);
      entry.priority = opts.priority;
      entry.startedAt = Date.now();
    }

    if (opts.pivot) {
      entry.sprite.setOrigin(opts.pivot.x, opts.pivot.y);
    } else {
      entry.sprite.setOrigin(0.5, 0.5);
    }

    // Cancel any leftover activeProjectiles or tweens attached to recycled entry
    this.scene.tweens?.killTweensOf(entry.sprite);
    for (let pi = this.activeProjectiles.length - 1; pi >= 0; pi--) {
      if (this.activeProjectiles[pi].entry === entry) this.activeProjectiles.splice(pi, 1);
    }

    this.activeSprites.push(entry);
    const scale = opts.scale ?? 1;
    entry.sprite
      .setScale(scale)
      .setAlpha(reduced ? 0.65 : 1)
      .setRotation(opts.rotationRad ?? 0)
      .setFlip(Boolean(opts.flipX), false);
    entry.loopTimer?.remove(false);
    entry.loopTimer = undefined;
    entry.sprite.removeAllListeners(Phaser.Animations.Events.ANIMATION_COMPLETE);
    if (!opts.loop) {
      entry.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        if (entry && entry.sprite.scene) {
          entry.sprite.setRotation(0).setFlip(false, false).setActive(false).setVisible(false);
        }
        const idx = this.activeSprites.indexOf(entry!);
        if (idx >= 0) this.activeSprites.splice(idx, 1);
      });
    } else {
      const ttl = Math.max(180, opts.durationMs ?? 3000);
      entry.loopTimer = this.scene.time.delayedCall(ttl, () => {
        if (entry && entry.sprite.scene) {
          entry.sprite.stop();
          entry.sprite.setRotation(0).setFlip(false, false).setActive(false).setVisible(false);
        }
        const idx = this.activeSprites.indexOf(entry!);
        if (idx >= 0) this.activeSprites.splice(idx, 1);
      });
      this.bag.trackTimer(entry.loopTimer);
    }
    entry.sprite.play(animKey);
    return entry;
  }

  private evictLowestPrioritySprite(incomingPriority: FxPriority): boolean {
    const incomingRank = PRIORITY_RANK[incomingPriority];
    let bestIdx = -1;
    let bestRank = Infinity;
    let bestStartedAt = Infinity;

    for (let i = 0; i < this.activeSprites.length; i++) {
      const cand = this.activeSprites[i];
      const rank = PRIORITY_RANK[cand.priority];
      // Never evict critical FX unless incoming is also critical
      if (cand.priority === 'critical' && incomingPriority !== 'critical') continue;
      if (rank > incomingRank) continue;
      if (rank < bestRank || (rank === bestRank && cand.startedAt < bestStartedAt)) {
        bestIdx = i;
        bestRank = rank;
        bestStartedAt = cand.startedAt;
      }
    }

    if (bestIdx === -1) return false;
    const [victim] = this.activeSprites.splice(bestIdx, 1);
    victim.loopTimer?.remove(false);
    victim.loopTimer = undefined;
    for (let pi = this.activeProjectiles.length - 1; pi >= 0; pi--) {
      if (this.activeProjectiles[pi].entry === victim) this.activeProjectiles.splice(pi, 1);
    }
    if (victim.sprite.scene) {
      this.scene.tweens?.killTweensOf(victim.sprite);
      victim.sprite.removeAllListeners(Phaser.Animations.Events.ANIMATION_COMPLETE);
      victim.sprite.setRotation(0).setFlip(false, false).setActive(false).setVisible(false).stop();
    }
    this.evictedCount += 1;
    return true;
  }

  private reclaimInactiveSprites(): void {
    for (let i = this.activeSprites.length - 1; i >= 0; i--) {
      const e = this.activeSprites[i];
      if (!e.sprite.scene || !e.sprite.active || !e.sprite.visible) {
        this.activeSprites.splice(i, 1);
      }
    }
  }

  disposeAll(): void {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.onSceneUpdate);

    for (const bucket of this.spritePoolsByKey.values()) {
      for (const entry of bucket) {
        entry.loopTimer?.remove(false);
        if (entry.sprite.scene) {
          entry.sprite.removeAllListeners();
          entry.sprite.destroy();
        }
      }
    }
    this.spritePoolsByKey.clear();
    this.activeSprites.length = 0;

    for (const p of this.particles) {
      if (p.img.scene) p.img.destroy();
    }
    this.particles.length = 0;

    for (const t of this.telegraphPool) {
      if (t.base.scene) t.base.destroy();
      if (t.fill.scene) t.fill.destroy();
    }
    this.telegraphPool.length = 0;

    for (const d of this.damageNumbers) {
      d.tween?.stop();
      if (d.text.scene) d.text.destroy();
    }
    this.damageNumbers.length = 0;

    for (const l of this.overheadLabels) {
      l.timer?.remove(false);
      if (l.text.scene) l.text.destroy();
    }
    this.overheadLabels.length = 0;

    for (const bar of this.castBars.values()) {
      if (bar.bg.scene) bar.bg.destroy();
      if (bar.fill.scene) bar.fill.destroy();
      if (bar.label.scene) bar.label.destroy();
    }
    this.castBars.clear();

    for (const mb of this.mobBars.values()) {
      if (mb.bg.scene) mb.bg.destroy();
      if (mb.fill.scene) mb.fill.destroy();
      if (mb.nameText.scene) mb.nameText.destroy();
    }
    this.mobBars.clear();

    for (const flash of this.activeHitFlashes.values()) {
      flash.timer?.remove(false);
      flash.overlay?.destroy();
      if (flash.target.scene) flash.target.clearTint();
    }
    this.activeHitFlashes.clear();

    this.activeProjectiles.length = 0;

    for (const b of this.activeBeams) {
      if (b.scene) b.destroy();
    }
    this.activeBeams.clear();

    this.trauma = 0;
    this.traumaClock = 0;
    this.scene.cameras?.main?.followOffset?.set(0, 0);

    this.targetReticle?.destroy();
    this.targetReticle = undefined;
    this.statusOverlayGraphic?.destroy();
    this.statusOverlayGraphic = undefined;
    this.lastStatusSignature = '';
    this.debugText?.destroy();
    this.debugText = undefined;
    this.lastPlayedAt.clear();
  }
}
