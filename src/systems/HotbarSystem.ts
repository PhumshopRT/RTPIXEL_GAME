import { eventBus } from '../core/EventBus';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import { skillTreeSystem } from './SkillTreeSystem';

export interface HotbarTriggerResult {
  fired: boolean;
  skillId?: string;
  reason?: 'invalid_slot' | 'empty_slot' | 'not_learned' | 'not_active' | 'on_cooldown';
  remainingMs?: number;
}

/** Pure TS 6-slot active skill hotbar + cooldown manager (usable across World, HUD & Dungeon). */
export class HotbarSystem {
  private readonly cooldownEndMs = new Map<string, number>();

  resetCooldowns(): void {
    this.cooldownEndMs.clear();
  }

  assignSlot(slotIndex: number, skillId: string | null): boolean {
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= 6) return false;
    const profile = gameStore.getProfile();
    if (skillId !== null) {
      const def = skillTreeSystem.getSkill(skillId);
      if (!def || def.kind !== 'active_dungeon' || !profile.unlockedSkills.includes(skillId)) {
        return false;
      }
    }

    gameStore.mutateProfile('hotbar_change', (draft) => {
      if (skillId !== null) {
        // Keep each skill assigned to at most one slot for clean UX
        draft.hotbarSlots = draft.hotbarSlots.map((id) => (id === skillId ? null : id));
      }
      draft.hotbarSlots[slotIndex] = skillId;
    });
    return true;
  }

  getRemainingCooldownMs(skillId: string, nowMs = Date.now()): number {
    const end = this.cooldownEndMs.get(skillId) ?? 0;
    return Math.max(0, end - nowMs);
  }

  triggerSlot(slotIndex: number, nowMs = Date.now(), fxWorldPos = { x: 640, y: 360 }): HotbarTriggerResult {
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= 6) {
      return { fired: false, reason: 'invalid_slot' };
    }
    const profile = gameStore.getProfile();
    const skillId = profile.hotbarSlots[slotIndex];
    if (!skillId) {
      return { fired: false, reason: 'empty_slot' };
    }
    if (!profile.unlockedSkills.includes(skillId)) {
      return { fired: false, reason: 'not_learned', skillId };
    }
    const def = skillTreeSystem.getSkill(skillId);
    if (!def || def.kind !== 'active_dungeon') {
      return { fired: false, reason: 'not_active', skillId };
    }

    const rem = this.getRemainingCooldownMs(skillId, nowMs);
    if (rem > 0) {
      return { fired: false, reason: 'on_cooldown', skillId, remainingMs: rem };
    }

    const cd = def.cooldownMs ?? 6000;
    this.cooldownEndMs.set(skillId, nowMs + cd);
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
    eventBus.emit('toast:show', {
      message: `⚡ [${slotIndex + 1}] ${isEn ? def.nameEn : def.nameTh}`,
      tone: 'info',
    });
    return { fired: true, skillId };
  }
}

export const hotbarSystem = new HotbarSystem();
