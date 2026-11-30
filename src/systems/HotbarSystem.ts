import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import { HOTBAR_SLOT_COUNT } from '../core/SaveManager';
import { equipmentSystem } from './EquipmentSystem';
import { skillTreeSystem } from './SkillTreeSystem';

export interface HotbarTriggerResult {
  fired: boolean;
  skillId?: string;
  itemId?: string;
  isConsumable?: boolean;
  hpRestorePct?: number;
  energyRestore?: number;
  reason?: 'invalid_slot' | 'empty_slot' | 'not_learned' | 'not_active' | 'on_cooldown' | 'out_of_stock';
  remainingMs?: number;
}

/**
 * Pure TS 7-slot active combat & utility hotbar (`[1-5] Skills`, `[5]=6/R Ult`, `[6]=Q/7 Utility`)
 * with unified input parity helpers (`basicAttack`, `useSlot`, `cycleTarget`) and consumable cooldowns.
 */
export class HotbarSystem {
  private readonly cooldownEndMs = new Map<string, number>();

  resetCooldowns(): void {
    this.cooldownEndMs.clear();
  }

  /** Unified basic attack trigger across keyboard, mouse, and touch controls. */
  basicAttack(): void {
    eventBus.emit('dungeon:combatAction', { action: 'primaryAttack' });
  }

  /** Unified target cycling helper (`+1` Tab forward, `-1` Shift+Tab backward). */
  cycleTarget(direction: 1 | -1 = 1): void {
    eventBus.emit('dungeon:combatAction', { action: 'cycleTarget', direction });
  }

  /** Consumes the 1-time 6->7 slot hotbar migration notice flag cleanly. */
  consumeMigrationNotice(): { show: boolean; overflow: Array<string | null> } {
    const profile = gameStore.getProfile();
    if (!profile.hotbarMigrationNoticePending) {
      return { show: false, overflow: [] };
    }
    const overflow = [...(profile.hotbarOverflowBackup ?? [])];
    gameStore.mutateProfile('hotbar_change', (draft) => {
      draft.hotbarMigrationNoticePending = false;
    });
    return { show: true, overflow };
  }

  /** Auto-equips a combat hospital food/drink consumable in Utility slot [6] if currently empty. */
  ensureUtilityConsumable(): string | null {
    const profile = gameStore.getProfile();
    if (profile.hotbarSlots[6]) return profile.hotbarSlots[6];
    const preferredOrder = ['item-hospital-corn-soup', 'item-honey-lime-electrolyte'];
    const found =
      preferredOrder.find((id) => (profile.inventory[id] ?? 0) > 0) ??
      equipmentSystem.getAllItems().find((it) => it.category === 'consumable' && (profile.inventory[it.id] ?? 0) > 0)
        ?.id;
    if (!found) return null;
    this.assignSlot(6, found);
    return found;
  }

  assignSlot(slotIndex: number, entryId: string | null): boolean {
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= HOTBAR_SLOT_COUNT) return false;
    const profile = gameStore.getProfile();
    if (entryId !== null) {
      if (slotIndex === 6) {
        const itemDef = equipmentSystem.getItem(entryId);
        const skillDef = skillTreeSystem.getSkill(entryId);
        const isConsumable = Boolean(
          itemDef && itemDef.category === 'consumable' && (profile.inventory[entryId] ?? 0) > 0,
        );
        const isActiveSkill = Boolean(
          skillDef && skillDef.kind === 'active_dungeon' && profile.unlockedSkills.includes(entryId),
        );
        if (!isConsumable && !isActiveSkill) return false;
      } else {
        const def = skillTreeSystem.getSkill(entryId);
        if (!def || def.kind !== 'active_dungeon' || !profile.unlockedSkills.includes(entryId)) {
          return false;
        }
      }
    }

    gameStore.mutateProfile('hotbar_change', (draft) => {
      const next = [...draft.hotbarSlots];
      while (next.length < HOTBAR_SLOT_COUNT) next.push(null);
      if (entryId !== null) {
        // Keep each skill/item assigned to at most one slot for clean UX
        for (let i = 0; i < next.length; i++) {
          if (next[i] === entryId) next[i] = null;
        }
      }
      next[slotIndex] = entryId;
      draft.hotbarSlots = next.slice(0, HOTBAR_SLOT_COUNT);
    });
    return true;
  }

  getRemainingCooldownMs(entryId: string, nowMs = Date.now()): number {
    const end = this.cooldownEndMs.get(entryId) ?? 0;
    return Math.max(0, end - nowMs);
  }

  getSlotCooldownState(
    slotIndex: number,
    nowMs = Date.now(),
  ): { skillId: string | null; remainingMs: number; totalMs: number; ratio: number } {
    const entryId = gameStore.getProfile().hotbarSlots[slotIndex] ?? null;
    if (!entryId) return { skillId: null, remainingMs: 0, totalMs: 0, ratio: 0 };
    const skillDef = skillTreeSystem.getSkill(entryId);
    const itemDef = !skillDef ? equipmentSystem.getItem(entryId) : undefined;
    const totalMs = skillDef?.cooldownMs ?? itemDef?.cooldownMs ?? 6000;
    const remainingMs = this.getRemainingCooldownMs(entryId, nowMs);
    return {
      skillId: entryId,
      remainingMs,
      totalMs,
      ratio: totalMs > 0 ? Math.min(1, remainingMs / totalMs) : 0,
    };
  }

  /** Unified slot trigger supporting skills [0..4], Ult [5], and Utility/Consumables [6]. */
  useSlot(slotIndex: number, nowMs = Date.now(), fxWorldPos = { x: 640, y: 360 }): HotbarTriggerResult {
    return this.triggerSlot(slotIndex, nowMs, fxWorldPos);
  }

  triggerSlot(slotIndex: number, nowMs = Date.now(), fxWorldPos = { x: 640, y: 360 }): HotbarTriggerResult {
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= HOTBAR_SLOT_COUNT) {
      return { fired: false, reason: 'invalid_slot' };
    }
    const profile = gameStore.getProfile();
    const entryId = profile.hotbarSlots[slotIndex];
    if (!entryId) {
      return { fired: false, reason: 'empty_slot' };
    }

    // Check if entry is a Utility Consumable item (slot 6 or consumable item ID)
    const itemDef = equipmentSystem.getItem(entryId);
    if (itemDef && itemDef.category === 'consumable') {
      const qty = profile.inventory[entryId] ?? 0;
      if (qty <= 0) {
        return { fired: false, reason: 'out_of_stock', itemId: entryId };
      }
      const rem = this.getRemainingCooldownMs(entryId, nowMs);
      if (rem > 0) {
        return { fired: false, reason: 'on_cooldown', itemId: entryId, remainingMs: rem };
      }
      const cd = itemDef.cooldownMs ?? 12000;
      this.cooldownEndMs.set(entryId, nowMs + cd);
      gameStore.mutateProfile('equipment_change', (draft) => {
        const left = Math.max(0, (draft.inventory[entryId] ?? 0) - 1);
        if (left === 0) delete draft.inventory[entryId];
        else draft.inventory[entryId] = left;
        if (itemDef.staminaRestore) {
          draft.worldStamina = Math.min(draft.maxWorldStamina, draft.worldStamina + itemDef.staminaRestore);
        }
      });
      eventBus.emit('audio:play', { cue: 'step_ok' });
      eventBus.emit('fx:play', {
        fxId: 'fx-quest-complete',
        x: fxWorldPos.x,
        y: fxWorldPos.y,
        layer: 'world_actor_over',
        scale: 0.65,
        critical: false,
      });
      const isEn = getLocale() === 'en';
      eventBus.emit('toast:show', {
        message: `🥤 [Utility] ${isEn ? itemDef.nameEn : itemDef.nameTh}`,
        tone: 'success',
      });
      eventBus.emit('hotbar:triggered', { slotIndex, skillId: entryId, remainingMs: cd, cooldownMs: cd });
      return {
        fired: true,
        itemId: entryId,
        isConsumable: true,
        hpRestorePct: itemDef.hpRestorePct ?? 0,
        energyRestore: itemDef.energyRestore ?? 0,
      };
    }

    if (!profile.unlockedSkills.includes(entryId)) {
      return { fired: false, reason: 'not_learned', skillId: entryId };
    }
    const def = skillTreeSystem.getSkill(entryId);
    if (!def || def.kind !== 'active_dungeon') {
      return { fired: false, reason: 'not_active', skillId: entryId };
    }

    const rem = this.getRemainingCooldownMs(entryId, nowMs);
    if (rem > 0) {
      return { fired: false, reason: 'on_cooldown', skillId: entryId, remainingMs: rem };
    }

    const cd = def.cooldownMs ?? 6000;
    this.cooldownEndMs.set(entryId, nowMs + cd);
    eventBus.emit('audio:play', { cue: 'step_ok' });
    eventBus.emit('fx:play', {
      fxId: def.fxId ?? 'fx-gold-sparkle',
      x: fxWorldPos.x,
      y: fxWorldPos.y,
      layer: 'world_actor_over',
      scale: 0.65,
      critical: false,
    });
    const isEn = getLocale() === 'en';
    const tag = slotIndex === 5 ? 'R/Ult' : `${slotIndex + 1}`;
    eventBus.emit('toast:show', {
      message: `⚡ [${tag}] ${isEn ? def.nameEn : def.nameTh}`,
      tone: 'info',
    });
    eventBus.emit('hotbar:triggered', { slotIndex, skillId: entryId, remainingMs: cd, cooldownMs: cd });
    return { fired: true, skillId: entryId };
  }
}

export const hotbarSystem = new HotbarSystem();
