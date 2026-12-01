import Phaser from 'phaser';
import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import { truncateThaiGraphemes } from '../core/thaiWrap';
import effectsData from '../data/effects.json';
import itemsData from '../data/items.json';
import type { ItemDef } from '../systems/EquipmentSystem';
import { hotbarSystem } from '../systems/HotbarSystem';
import { skillTreeSystem } from '../systems/SkillTreeSystem';
import { resolveViewportInputMode } from './inputMode';
import { createNineSlicePanel } from './Panel9Slice';
import {
  attachSkillTooltipTrigger,
  SkillTooltipView,
  type ExtendedSkillNodeDef,
  type SkillEffectMeta,
} from './SkillTooltipView';

const EFFECTS = effectsData as SkillEffectMeta[];
const ITEMS = itemsData as ItemDef[];

const UTILITY_ITEM_CANDIDATES = [
  'item-hospital-corn-soup',
  'item-honey-lime-electrolyte',
  'item-hospital-ration',
  'item-electrolyte-drink',
  'consumable-hospital-bento',
  'consumable-electrolyte',
];

const TREE_ICON_FALLBACK: Record<string, string> = {
  common: 'icon-heart',
  xray: 'icon-target',
  ct: 'icon-bulb',
  mri: 'icon-skills',
  rt: 'icon-skills',
};

const COMBAT_SKILL_ICON_MAP: Record<string, string> = {
  'skill.combat.pulse_scan': 'icon-skill-pulse-scan',
  'skill.combat.photon_burst': 'icon-skill-photon-burst',
  'skill.combat.shield_barrier': 'icon-skill-shield-barrier',
  'skill.combat.static_field': 'icon-skill-static-field',
  'skill.combat.resonance_wave': 'icon-skill-resonance-wave',
  'skill.combat.xray_overdrive': 'icon-skill-xray-overdrive',
};

const CONSUMABLE_ICON_BY_ID: Record<string, string> = {
  'item-hospital-corn-soup': 'icon-consumable-corn-soup',
  'item-hospital-ration': 'icon-consumable-bento',
  'consumable-hospital-bento': 'icon-consumable-bento',
  'item-honey-lime-electrolyte': 'icon-consumable-electrolyte',
  'item-electrolyte-drink': 'icon-consumable-coffee',
  'consumable-electrolyte': 'icon-consumable-coffee',
};

function resolveConsumableIconFrame(itemId: string | null): string {
  if (!itemId) return 'icon-consumable-bento';
  const mapped = CONSUMABLE_ICON_BY_ID[itemId];
  if (mapped) return mapped;
  const def = ITEMS.find((i) => i.id === itemId);
  return def?.iconKey === 'icon-consumable-coffee' ? 'icon-consumable-coffee' : 'icon-consumable-bento';
}

export interface HotbarHudState {
  energy: number;
  maxEnergy: number;
  ultGauge: number;
  utilityCooldownMs: number;
  utilityTotalCdMs: number;
  utilityItemId: string | null;
}

interface SlotVisualRef {
  key: string;
  slotIndex?: number;
  size: number;
  baseX: number;
  baseY: number;
  container: Phaser.GameObjects.Container;
  skillId?: string | null;
  learned?: boolean;
  isUltStyle?: boolean;
  enCost?: number;
  enText?: Phaser.GameObjects.Text;
  lastEnColor?: string;
  isGoldBase?: boolean;
  cdSweep?: Phaser.GameObjects.Rectangle;
  cdLabel?: Phaser.GameObjects.Text;
  readyRing?: Phaser.GameObjects.Rectangle;
  countText?: Phaser.GameObjects.Text;
  lastCountColor?: string;
  isUtility?: boolean;
}

function resolveEnCost(skillId: string, level: number): number {
  const def = skillTreeSystem.getSkill(skillId) as ExtendedSkillNodeDef | undefined;
  const eff = EFFECTS.find((e) => e.skillIds.includes(skillId));
  const base = def?.energyCost ?? eff?.energyCost ?? 0;
  return base <= 0 ? 0 : Math.max(0, base - (level >= 4 ? 3 : 0));
}

function resolveUtilityItem(profile: ReturnType<typeof gameStore.getProfile>): {
  itemId: string | null;
  count: number;
} {
  const slotSix = profile.hotbarSlots[6];
  if (slotSix && (profile.inventory[slotSix] ?? 0) > 0) {
    return { itemId: slotSix, count: profile.inventory[slotSix] ?? 0 };
  }
  for (const id of UTILITY_ITEM_CANDIDATES) {
    const qty = profile.inventory[id] ?? 0;
    if (qty > 0) return { itemId: id, count: qty };
  }
  const anyHeal = ITEMS.find((it) => it.category === 'consumable' && (profile.inventory[it.id] ?? 0) > 0);
  if (anyHeal) return { itemId: anyHeal.id, count: profile.inventory[anyHeal.id] ?? 0 };
  return { itemId: slotSix ?? null, count: 0 };
}

/**
 * Combat & World Hotbar View rendered in UIScene (zoom = 1):
 * - Desktop: bottom-center `[Attack] [1][2][3][4][5] [Ult] [Utility]`
 * - Mobile (`844x390`): non-overlapping `>=48 CSS px` skill pads `[1..5]` paired with TouchControls
 * - Updates cooldown sweeps, EN colors, and utility counts IN-PLACE without destroying hitboxes mid-click!
 */
export class CombatHotbarView {
  private readonly scene: Phaser.Scene;
  private readonly bag: SceneDisposalBag;
  private readonly mode: 'hospital' | 'xray' | 'dungeon';
  private readonly tooltip: SkillTooltipView;
  private container?: Phaser.GameObjects.Container;
  private cooldownTimer?: Phaser.Time.TimerEvent;
  private rejectBannerBg?: Phaser.GameObjects.Container;
  private rejectBannerText?: Phaser.GameObjects.Text;
  private rejectTimer?: Phaser.Time.TimerEvent;
  private readonly slotsByKey = new Map<string, SlotVisualRef>();
  private readonly prevCooldownRemaining = new Map<string, number>();
  private lastLayoutSignature = '';
  private utilityCooldownEndMs = 0;

  private hudState: HotbarHudState = {
    energy: 100,
    maxEnergy: 100,
    ultGauge: 0,
    utilityCooldownMs: 0,
    utilityTotalCdMs: 12000,
    utilityItemId: null,
  };

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag, mode: 'hospital' | 'xray' | 'dungeon') {
    this.scene = scene;
    this.bag = bag;
    this.mode = mode;
    this.tooltip = new SkillTooltipView(scene, bag);

    bag.trackCleanup(() => this.destroy());
    const onResize = () => {
      if (this.scene.scene.isActive()) this.refresh();
    };
    this.scene.scale.on('resize', onResize);
    bag.trackCleanup(() => this.scene.scale.off('resize', onResize));
  }

  updateCombatState(partial: Partial<HotbarHudState>): void {
    const prevUltReady = this.hudState.ultGauge >= 100;
    const prevEnInt = Math.floor(this.hudState.energy);
    if (partial.utilityCooldownMs !== undefined && partial.utilityCooldownMs > 0) {
      this.utilityCooldownEndMs = Date.now() + partial.utilityCooldownMs;
    }
    Object.assign(this.hudState, partial);
    const nextUltReady = this.hudState.ultGauge >= 100;
    if (prevUltReady !== nextUltReady) {
      this.refresh();
    } else if (
      (partial.energy !== undefined && Math.floor(this.hudState.energy) !== prevEnInt) ||
      partial.utilityCooldownMs !== undefined ||
      partial.utilityItemId !== undefined
    ) {
      this.updateDynamicState();
    }
  }

  showRejection(slotKey: string, reasonThai: string): void {
    if (!this.scene.scene.isActive()) return;
    const ref = this.slotsByKey.get(slotKey);
    const reduced = gameStore.getProfile().settings.reducedMotion;
    if (ref && ref.container.scene && !reduced) {
      this.scene.tweens.killTweensOf(ref.container);
      ref.container.x = ref.baseX;
      this.scene.tweens.add({
        targets: ref.container,
        x: { from: ref.baseX - 2, to: ref.baseX + 2 },
        duration: 45,
        yoyo: true,
        repeat: 2,
        onComplete: () => {
          if (ref.container.scene) ref.container.x = ref.baseX;
        },
      });
    }

    if (!this.rejectBannerBg || !this.rejectBannerText) {
      this.rejectBannerBg = createNineSlicePanel(this.scene, 470, 582, 340, 32, 'navy').setDepth(75);
      this.rejectBannerText = createThaiText(this.scene, 640, 598, '', {
        preset: 'caption',
        fontSize: '12px',
        color: '#ff96a3',
        align: 'center',
      })
        .setOrigin(0.5)
        .setDepth(76);
    }

    this.rejectBannerText.setText(reasonThai);
    this.rejectBannerBg.setVisible(true);
    this.rejectBannerText.setVisible(true);
    this.rejectTimer?.remove(false);
    this.rejectTimer = this.scene.time.delayedCall(1200, () => {
      this.rejectBannerBg?.setVisible(false);
      this.rejectBannerText?.setVisible(false);
    });
    this.bag.trackTimer(this.rejectTimer);
  }

  refresh(): void {
    if (this.mode !== 'hospital' && this.mode !== 'dungeon') return;

    const profile = gameStore.getProfile();
    const slots = profile.hotbarSlots;
    const { useCompactPhoneHotbar: isCoarse } = resolveViewportInputMode();

    if (this.mode === 'hospital' && !slots.some((s) => Boolean(s))) {
      this.destroy();
      return;
    }

    const isEn = getLocale() === 'en';
    const skillLevels = (profile as { skillLevels?: Record<string, number> }).skillLevels ?? {};
    const util = resolveUtilityItem(profile);
    const ultFallbackReady = !slots[5] && this.hudState.ultGauge >= 100 ? '1' : '0';
    const sig = [
      this.mode,
      isCoarse ? 'touch' : 'desk',
      isEn ? 'en' : 'th',
      slots.map((s) => s ?? '').join(','),
      profile.unlockedSkills.join(','),
      JSON.stringify(skillLevels),
      util.itemId ?? '',
      ultFallbackReady,
    ].join('|');

    if (sig !== this.lastLayoutSignature || !this.container) {
      this.rebuildLayout(sig, slots, skillLevels, isCoarse, isEn);
    }

    this.updateDynamicState();
  }

  private rebuildLayout(
    sig: string,
    slots: ReadonlyArray<string | null>,
    skillLevels: Record<string, number>,
    isCoarse: boolean,
    isEn: boolean,
  ): void {
    this.lastLayoutSignature = sig;
    this.tooltip.hide();
    this.slotsByKey.clear();
    this.container?.destroy(true);
    this.container = undefined;

    const profile = gameStore.getProfile();
    const rootItems: Phaser.GameObjects.GameObject[] = [];

    if (this.mode === 'dungeon') {
      // Unified bottom 8-slot RPG bar [SPC] [1..5] [6/R] [Q] across Desktop, Tablet, and Compact Mobile (>=44 CSS px)
      const cfg = isCoarse
        ? {
            y: 618,
            atkY: 618,
            atkSize: 82,
            slotX: 277,
            stride: 85,
            slotSize: 82,
            ultX: 702,
            ultY: 617,
            ultSize: 84,
            utilX: 790,
            utilSize: 82,
            atkX: 192,
            shieldX: 186,
            shieldW: 692,
            shieldH: 92,
          }
        : {
            y: 626,
            atkY: 623,
            atkSize: 62,
            slotX: 462,
            stride: 60,
            slotSize: 56,
            ultX: 762,
            ultY: 623,
            ultSize: 62,
            utilX: 830,
            utilSize: 56,
            atkX: 394,
            shieldX: 388,
            shieldW: 504,
            shieldH: 70,
          };
      const barShield = this.scene.add
        .rectangle(cfg.shieldX, cfg.y - 6, cfg.shieldW, cfg.shieldH, 0x000000, 0)
        .setOrigin(0)
        .setInteractive();
      rootItems.push(barShield);

      rootItems.push(this.buildNormalAttackSlot(cfg.atkX, cfg.atkY, cfg.atkSize, isEn));

      for (let i = 0; i < 5; i++) {
        const sx = cfg.slotX + i * cfg.stride;
        const skillId = slots[i] ?? null;
        rootItems.push(this.buildSkillSlot(sx, cfg.y, cfg.slotSize, i, `${i + 1}`, skillId, skillLevels, isEn, false));
      }

      const ultSkillId = slots[5] ?? 'skill.combat.xray_overdrive';
      const ultHasSkill = slots[5]
        ? true
        : profile.unlockedSkills.includes('skill.combat.xray_overdrive') || this.hudState.ultGauge >= 100;
      rootItems.push(
        this.buildSkillSlot(
          cfg.ultX,
          cfg.ultY,
          cfg.ultSize,
          5,
          '6/R',
          ultHasSkill ? ultSkillId : null,
          skillLevels,
          isEn,
          true,
        ),
      );

      rootItems.push(this.buildUtilitySlot(cfg.utilX, cfg.y, cfg.utilSize, isEn));
    } else {
      const slotSize = isCoarse ? 66 : 48;
      const stride = isCoarse ? 72 : 54;
      for (let i = 0; i < 6; i++) {
        const sx = (isCoarse ? 720 : 472) + i * stride;
        const sy = isCoarse ? 616 : 636;
        const skillId = slots[i] ?? null;
        rootItems.push(this.buildSkillSlot(sx, sy, slotSize, i, `${i + 1}`, skillId, skillLevels, isEn, i === 5));
      }
    }

    this.container = this.scene.add.container(0, 0, rootItems).setDepth(34);
  }

  private updateDynamicState(): void {
    if (!this.scene.scene.isActive() || !this.container) return;
    const nowMs = Date.now();
    const profile = gameStore.getProfile();
    let anyOnCooldown = false;

    for (const ref of this.slotsByKey.values()) {
      if (ref.isUtility) {
        const { count } = resolveUtilityItem(profile);
        if (ref.countText) {
          const nextCountTxt = `×${count}`;
          const nextCountColor = count > 0 ? '#ffd447' : '#ef4d65';
          if (ref.countText.text !== nextCountTxt) ref.countText.setText(nextCountTxt);
          if (ref.lastCountColor !== nextCountColor) {
            ref.lastCountColor = nextCountColor;
            ref.countText.setColor(nextCountColor);
          }
        }
        const cdState = hotbarSystem.getSlotCooldownState(6, nowMs);
        const timerRem = Math.max(0, this.utilityCooldownEndMs - nowMs);
        const remMs = Math.max(cdState.remainingMs, timerRem);
        const totalMs = Math.max(1000, cdState.totalMs || this.hudState.utilityTotalCdMs);
        const ratio = Math.min(1, remMs / totalMs);
        if (remMs > 0) anyOnCooldown = true;
        this.applyCooldownVisual(ref, remMs, ratio);
        continue;
      }

      if (ref.slotIndex !== undefined) {
        const cd =
          ref.slotIndex === 5 && !profile.hotbarSlots[5]
            ? { skillId: ref.skillId ?? null, remainingMs: 0, totalMs: 25000, ratio: 0 }
            : hotbarSystem.getSlotCooldownState(ref.slotIndex, nowMs);
        if (cd.remainingMs > 0) anyOnCooldown = true;

        const prevRem = this.prevCooldownRemaining.get(ref.key) ?? 0;
        this.prevCooldownRemaining.set(ref.key, cd.remainingMs);
        if (prevRem > 0 && cd.remainingMs === 0 && ref.learned && ref.readyRing && !profile.settings.reducedMotion) {
          ref.readyRing.setVisible(true).setAlpha(1).setScale(1.08);
          this.scene.tweens.add({
            targets: ref.readyRing,
            alpha: { from: 1, to: 0 },
            scale: { from: 1.08, to: 1 },
            duration: 360,
            onComplete: () => {
              if (ref.readyRing?.scene) ref.readyRing.setVisible(false);
            },
          });
        }

        if (ref.enText && ref.enCost !== undefined && ref.enCost > 0) {
          const hasEnoughEn = this.hudState.energy >= ref.enCost;
          const nextEnColor = hasEnoughEn ? (ref.isGoldBase ? '#104a78' : '#7dd7ff') : '#ef4d65';
          if (ref.lastEnColor !== nextEnColor) {
            ref.lastEnColor = nextEnColor;
            ref.enText.setColor(nextEnColor);
          }
        }

        this.applyCooldownVisual(ref, cd.remainingMs, cd.ratio);
      }
    }

    this.cooldownTimer?.remove(false);
    this.cooldownTimer = undefined;
    if (anyOnCooldown) {
      this.cooldownTimer = this.scene.time.delayedCall(120, () => {
        if (this.scene.scene.isActive() && (this.mode === 'hospital' || this.mode === 'dungeon')) {
          this.updateDynamicState();
        }
      });
      this.bag.trackTimer(this.cooldownTimer);
    }
  }

  private applyCooldownVisual(ref: SlotVisualRef, remainingMs: number, ratio: number): void {
    if (!ref.cdSweep || !ref.cdLabel) return;
    if (remainingMs > 0) {
      const steps = Math.max(1, Math.min(16, Math.ceil(ratio * 16)));
      const shadeH = Math.max(4, Math.round(((ref.size - 4) * steps) / 16));
      ref.cdSweep.setSize(ref.size - 4, shadeH).setVisible(true);
      const nextCdText = `${(remainingMs / 1000).toFixed(1)}s`;
      if (ref.cdLabel.text !== nextCdText) ref.cdLabel.setText(nextCdText);
      ref.cdLabel.setVisible(true);
    } else {
      ref.cdSweep.setVisible(false);
      ref.cdLabel.setVisible(false);
    }
  }

  private buildNormalAttackSlot(x: number, y: number, size: number, isEn: boolean): Phaser.GameObjects.Container {
    const slotKey = 'attack';
    const c = this.scene.add.container(x, y);
    const panel = createNineSlicePanel(this.scene, 0, 0, size, size, 'gold');
    c.add(panel);

    if (this.scene.textures.exists('combat-icons')) {
      c.add(this.scene.add.image(size / 2, size / 2 - 4, 'combat-icons', 'icon-basic-attack').setDisplaySize(26, 26));
    } else if (this.scene.textures.exists('ui-atlas')) {
      c.add(
        this.scene.add
          .image(size / 2, size / 2 - 4, 'ui-atlas', 'icon-target')
          .setDisplaySize(size >= 70 ? 32 : 24, size >= 70 ? 32 : 24),
      );
    } else {
      c.add(
        createThaiText(this.scene, size / 2, size / 2 - 4, '⚡', {
          preset: 'badge',
          fontSize: '18px',
          color: '#19223d',
        }).setOrigin(0.5),
      );
    }
    c.add(
      createThaiText(this.scene, 4, 2, 'Spc', {
        preset: 'badge',
        fontSize: '9px',
        color: '#19223d',
      }),
    );
    c.add(
      createThaiText(this.scene, size / 2, size - 2, isEn ? 'ATK' : 'โจมตี', {
        preset: 'caption',
        fontSize: '9px',
        color: '#19223d',
      }).setOrigin(0.5, 1),
    );

    const hit = this.scene.add.rectangle(0, 0, size, size, 0x000000, 0).setOrigin(0).setInteractive({
      useHandCursor: true,
    });
    hit.on('pointerdown', () => {
      c.y = y + 1;
    });
    const resetY = () => {
      c.y = y;
    };
    hit.on('pointerup', resetY);
    hit.on('pointerout', resetY);

    attachSkillTooltipTrigger(
      this.scene,
      hit,
      this.bag,
      () => this.tooltip.showForNormalAttack(x + size / 2, y),
      () => this.tooltip.hide(),
      () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('dungeon:combatAction', { action: 'primaryAttack' });
      },
    );

    c.add(hit);
    this.slotsByKey.set(slotKey, { key: slotKey, size, baseX: x, baseY: y, container: c });
    return c;
  }

  private buildSkillSlot(
    x: number,
    y: number,
    size: number,
    slotIndex: number,
    keyLabel: string,
    skillId: string | null,
    skillLevels: Record<string, number>,
    isEn: boolean,
    isUltStyle: boolean,
  ): Phaser.GameObjects.Container {
    const slotKey = `slot:${slotIndex}`;
    const c = this.scene.add.container(x, y);
    const profile = gameStore.getProfile();
    const slots = profile.hotbarSlots;
    const def = skillId ? (skillTreeSystem.getSkill(skillId) as ExtendedSkillNodeDef | undefined) : undefined;
    const learned = Boolean(def && profile.unlockedSkills.includes(def.id));
    const level = def ? Math.max(1, skillLevels[def.id] ?? 1) : 1;
    const enCost = def ? resolveEnCost(def.id, level) : 0;

    const variant: 'gold' | 'navy' = isUltStyle || learned ? 'gold' : 'navy';
    const panel = createNineSlicePanel(this.scene, 0, 0, size, size, variant);
    c.add(panel);

    const combatIcon = def
      ? (COMBAT_SKILL_ICON_MAP[def.id] ?? (def.icon.startsWith('icon-skill-') ? def.icon : undefined))
      : undefined;
    const iconKey = def ? (TREE_ICON_FALLBACK[def.treeTab ?? 'common'] ?? 'icon-skills') : 'icon-skills';
    if (def && combatIcon && this.scene.textures.exists('combat-icons')) {
      c.add(
        this.scene.add
          .image(size / 2, size / 2 - 5, 'combat-icons', combatIcon)
          .setDisplaySize(Math.round(size * 0.44), Math.round(size * 0.44))
          .setAlpha(learned ? 1 : 0.45),
      );
    } else if (this.scene.textures.exists('ui-atlas') && def) {
      c.add(
        this.scene.add
          .image(size / 2, size / 2 - 5, 'ui-atlas', iconKey)
          .setDisplaySize(Math.round(size * 0.4), Math.round(size * 0.4))
          .setAlpha(learned ? 1 : 0.45),
      );
    }

    // Keybind top-left
    c.add(
      createThaiText(this.scene, 4, 1, keyLabel, {
        preset: 'badge',
        fontSize: size >= 70 ? '12px' : '9px',
        color: variant === 'gold' ? '#19223d' : '#88c8ff',
      }),
    );

    let enText: Phaser.GameObjects.Text | undefined;
    if (def) {
      if (this.mode === 'dungeon' && enCost > 0) {
        enText = createThaiText(this.scene, size - 4, 1, `${enCost}`, {
          preset: 'badge',
          fontSize: size >= 70 ? '11px' : '9px',
          color: variant === 'gold' ? '#104a78' : '#7dd7ff',
          stroke: variant === 'gold' ? undefined : '#09122b',
          strokeThickness: variant === 'gold' ? 0 : 2,
        }).setOrigin(1, 0);
        c.add(enText);
      }

      const rawName = isEn ? def.nameEn : def.nameTh;
      const shortName = truncateThaiGraphemes(rawName, size >= 70 ? 7 : 5);
      c.add(
        createThaiText(this.scene, size / 2, size - (size >= 70 ? 22 : 17), shortName, {
          preset: 'caption',
          fontSize: size >= 70 ? '11px' : '8px',
          color: variant === 'gold' ? '#19223d' : '#dcebff',
          align: 'center',
        }).setOrigin(0.5),
      );
      c.add(
        createThaiText(this.scene, 4, size - 2, `Lv.${level}`, {
          preset: 'badge',
          fontSize: size >= 70 ? '10px' : '8px',
          color: variant === 'gold' ? '#243056' : '#ffdb72',
        }).setOrigin(0, 1),
      );
    } else {
      c.add(
        createThaiText(this.scene, size / 2, size / 2 + 2, isUltStyle ? 'ULT' : '—', {
          preset: 'caption',
          fontSize: '10px',
          color: '#7895c4',
        }).setOrigin(0.5),
      );
    }

    const lockReason = !def
      ? isEn
        ? 'Assign an active skill in Skills (K)'
        : 'ติดตั้งสกิลในหน้าทักษะ (K)'
      : !learned
        ? isEn
          ? 'Unlock this skill in Skill Tree (K)'
          : 'ยังไม่ปลดล็อกสกิลนี้ (เปิดหน้า K เพื่อปลดล็อก)'
        : undefined;

    if (lockReason) {
      c.add(this.scene.add.rectangle(2, 2, size - 4, size - 4, 0x060c20, 0.52).setOrigin(0));
      c.add(
        createThaiText(this.scene, size - 3, size - 2, '🔒', {
          preset: 'caption',
          fontSize: size >= 70 ? '14px' : '10px',
          color: '#ffdb72',
        }).setOrigin(1, 1),
      );
    }

    const cdSweep = this.scene.add
      .rectangle(2, size - 2, size - 4, 4, 0x09132c, 0.74)
      .setOrigin(0, 1)
      .setVisible(false);
    const cdLabel = createThaiText(this.scene, size / 2, size / 2, '', {
      preset: 'badge',
      fontSize: size >= 70 ? '15px' : '11px',
      color: '#ffd447',
      stroke: '#09122b',
      strokeThickness: 3,
    })
      .setOrigin(0.5)
      .setVisible(false);
    c.add([cdSweep, cdLabel]);

    const readyRing = this.scene.add
      .rectangle(size / 2, size / 2, size + 4, size + 4)
      .setStrokeStyle(2, 0xfff0a6, 0.95)
      .setVisible(false);
    c.add(readyRing);

    const hit = this.scene.add.rectangle(0, 0, size, size, 0x000000, 0).setOrigin(0).setInteractive({
      useHandCursor: true,
    });
    hit.on('pointerdown', () => {
      c.y = y + 1;
    });
    const resetY = () => {
      c.y = y;
    };
    hit.on('pointerup', resetY);
    hit.on('pointerout', resetY);

    attachSkillTooltipTrigger(
      this.scene,
      hit,
      this.bag,
      () => {
        if (def) {
          this.tooltip.showForSkill(def.id, x + size / 2, y, { level, lockReason });
        }
      },
      () => this.tooltip.hide(),
      () => {
        if (
          isUltStyle &&
          !slots[5] &&
          !profile.unlockedSkills.includes('skill.combat.xray_overdrive') &&
          this.hudState.ultGauge >= 100
        ) {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          eventBus.emit('dungeon:combatAction', { action: 'ult' });
          return;
        }
        if (lockReason) {
          eventBus.emit('audio:play', { cue: 'error' });
          this.showRejection(slotKey, isEn ? 'Skill locked' : 'สกิลยังไม่ปลดล็อก');
          return;
        }
        if (this.mode === 'dungeon') {
          // Delegate EN & cooldown checks to authoritative CombatCore/HotbarSystem (emits combat:skillRejected)
          eventBus.emit('audio:play', { cue: 'ui_click' });
          eventBus.emit('hotbar:triggerSlot', { slotIndex, skillId: def?.id ?? '' });
          return;
        }
        const curCd = hotbarSystem.getSlotCooldownState(slotIndex, Date.now());
        if (curCd.remainingMs > 0) {
          eventBus.emit('audio:play', { cue: 'error' });
          this.showRejection(
            slotKey,
            isEn
              ? `Cooldown ${(curCd.remainingMs / 1000).toFixed(1)}s`
              : `กำลังคูลดาวน์ (${(curCd.remainingMs / 1000).toFixed(1)} วิ)`,
          );
          return;
        }
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('hotbar:triggerSlot', { slotIndex, skillId: def?.id ?? '' });
      },
    );

    c.add(hit);
    this.slotsByKey.set(slotKey, {
      key: slotKey,
      slotIndex,
      size,
      baseX: x,
      baseY: y,
      container: c,
      skillId,
      learned,
      isUltStyle,
      enCost,
      enText,
      isGoldBase: variant === 'gold',
      cdSweep,
      cdLabel,
      readyRing,
    });
    return c;
  }

  private buildUtilitySlot(x: number, y: number, size: number, isEn: boolean): Phaser.GameObjects.Container {
    const slotKey = 'utility';
    const c = this.scene.add.container(x, y);
    const profile = gameStore.getProfile();
    const { itemId, count } = resolveUtilityItem(profile);

    const panel = createNineSlicePanel(this.scene, 0, 0, size, size, 'navy');
    c.add(panel);

    const utilIconSz = size >= 70 ? 32 : 24;
    if (this.scene.textures.exists('combat-icons')) {
      c.add(
        this.scene.add
          .image(size / 2, size / 2 - 5, 'combat-icons', resolveConsumableIconFrame(itemId))
          .setDisplaySize(utilIconSz, utilIconSz)
          .setAlpha(count > 0 ? 1 : 0.4),
      );
    } else if (this.scene.textures.exists('ui-atlas')) {
      c.add(
        this.scene.add
          .image(size / 2, size / 2 - 5, 'ui-atlas', 'icon-bag')
          .setDisplaySize(utilIconSz - 2, utilIconSz - 2)
          .setAlpha(count > 0 ? 1 : 0.4),
      );
    }

    const badgePx = size >= 70 ? '11px' : '9px';
    const subPx = size >= 70 ? '10px' : '8px';
    c.add(createThaiText(this.scene, 4, 1, 'Q', { preset: 'badge', fontSize: badgePx, color: '#8ef8c8' }));
    c.add(
      createThaiText(this.scene, 4, size - 2, isEn ? 'Item' : 'ฟื้นฟู', {
        preset: 'caption',
        fontSize: subPx,
        color: '#dcebff',
      }).setOrigin(0, 1),
    );
    const countText = createThaiText(this.scene, size - 3, size - 2, `×${count}`, {
      preset: 'badge',
      fontSize: badgePx,
      color: count > 0 ? '#ffd447' : '#ef4d65',
    }).setOrigin(1, 1);
    c.add(countText);

    const cdSweep = this.scene.add
      .rectangle(2, size - 2, size - 4, 4, 0x09132c, 0.74)
      .setOrigin(0, 1)
      .setVisible(false);
    const cdLabel = createThaiText(this.scene, size / 2, size / 2, '', {
      preset: 'badge',
      fontSize: '11px',
      color: '#ffd447',
    })
      .setOrigin(0.5)
      .setVisible(false);
    c.add([cdSweep, cdLabel]);

    const hit = this.scene.add.rectangle(0, 0, size, size, 0x000000, 0).setOrigin(0).setInteractive({
      useHandCursor: true,
    });
    hit.on('pointerdown', () => {
      c.y = y + 1;
    });
    const resetY = () => {
      c.y = y;
    };
    hit.on('pointerup', resetY);
    hit.on('pointerout', resetY);

    attachSkillTooltipTrigger(
      this.scene,
      hit,
      this.bag,
      () => {
        const cur = resolveUtilityItem(gameStore.getProfile());
        this.tooltip.showForUtility(cur.itemId, cur.count, x + size / 2, y);
      },
      () => this.tooltip.hide(),
      () => {
        const cur = resolveUtilityItem(gameStore.getProfile());
        if (this.mode === 'dungeon') {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          eventBus.emit('hotbar:triggerSlot', { slotIndex: 6, skillId: cur.itemId ?? 'utility' });
          return;
        }
        if (cur.count <= 0) {
          eventBus.emit('audio:play', { cue: 'error' });
          this.showRejection(slotKey, isEn ? 'No utility items left' : 'ไอเทมฟื้นฟูหมด');
          return;
        }
        const curCd = hotbarSystem.getSlotCooldownState(6, Date.now());
        const rem = Math.max(curCd.remainingMs, Math.max(0, this.utilityCooldownEndMs - Date.now()));
        if (rem > 0) {
          eventBus.emit('audio:play', { cue: 'error' });
          this.showRejection(slotKey, isEn ? 'Item on cooldown' : 'ไอเทมกำลังคูลดาวน์');
          return;
        }
        eventBus.emit('audio:play', { cue: 'ui_click' });
        eventBus.emit('hotbar:triggerSlot', { slotIndex: 6, skillId: cur.itemId ?? 'utility' });
      },
    );

    c.add(hit);
    this.slotsByKey.set(slotKey, {
      key: slotKey,
      slotIndex: 6,
      size,
      baseX: x,
      baseY: y,
      container: c,
      isUtility: true,
      countText,
      cdSweep,
      cdLabel,
    });
    return c;
  }

  destroy(): void {
    this.cooldownTimer?.remove(false);
    this.cooldownTimer = undefined;
    this.rejectTimer?.remove(false);
    this.rejectTimer = undefined;
    this.rejectBannerBg?.destroy(true);
    this.rejectBannerBg = undefined;
    this.rejectBannerText?.destroy(true);
    this.rejectBannerText = undefined;
    this.tooltip.hide();
    this.slotsByKey.clear();
    this.lastLayoutSignature = '';
    this.container?.destroy(true);
    this.container = undefined;
  }
}
