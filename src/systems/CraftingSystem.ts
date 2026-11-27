import { eventBus } from '../core/EventBus';
import { getFeatureFlags } from '../core/featureFlags';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import recipesData from '../data/recipes.json';
import { equipmentSystem } from './EquipmentSystem';

export interface CraftIngredient {
  itemId: string;
  qty: number;
}

export interface CraftRecipeDef {
  id: string;
  nameTh: string;
  nameEn: string;
  descTh: string;
  descEn: string;
  ingredients: CraftIngredient[];
  coinCost: number;
  resultItemId: string;
  resultQty: number;
}

const RECIPES = recipesData as CraftRecipeDef[];

/**
 * Pure TS Deterministic Craft Workbench (dec.05):
 * 100% deterministic success rate — zero RNG item breakage or upgrade failure.
 */
export class CraftingSystem {
  getAllRecipes(): readonly CraftRecipeDef[] {
    return RECIPES;
  }

  getRecipe(id: string): CraftRecipeDef | undefined {
    return RECIPES.find((r) => r.id === id);
  }

  canCraft(recipeId: string): { ok: boolean; reason?: 'disabled' | 'unknown' | 'missing_mats' | 'insufficient_coins' } {
    if (!getFeatureFlags().crafting) return { ok: false, reason: 'disabled' };
    const recipe = this.getRecipe(recipeId);
    if (!recipe) return { ok: false, reason: 'unknown' };
    const p = gameStore.getProfile();
    for (const ing of recipe.ingredients) {
      if ((p.inventory[ing.itemId] ?? 0) < ing.qty) {
        return { ok: false, reason: 'missing_mats' };
      }
    }
    if (p.coins < recipe.coinCost) {
      return { ok: false, reason: 'insufficient_coins' };
    }
    return { ok: true };
  }

  craft(recipeId: string): boolean {
    const check = this.canCraft(recipeId);
    if (!check.ok) return false;
    const recipe = this.getRecipe(recipeId)!;

    gameStore.mutateProfile('equipment_change', (draft) => {
      draft.coins = Math.max(0, draft.coins - recipe.coinCost);
      for (const ing of recipe.ingredients) {
        const nextQty = Math.max(0, (draft.inventory[ing.itemId] ?? 0) - ing.qty);
        if (nextQty === 0) delete draft.inventory[ing.itemId];
        else draft.inventory[ing.itemId] = nextQty;
      }
      draft.inventory[recipe.resultItemId] = (draft.inventory[recipe.resultItemId] ?? 0) + recipe.resultQty;
    });

    const outItem = equipmentSystem.getItem(recipe.resultItemId);
    const isEn = getLocale() === 'en';
    eventBus.emit('economy:craftSuccess', { recipeId: recipe.id, resultItemId: recipe.resultItemId });
    eventBus.emit('audio:play', { cue: 'level_up' });
    eventBus.emit('toast:show', {
      message: isEn
        ? `⚒ Crafted ${outItem?.nameEn ?? recipe.resultItemId} ×${recipe.resultQty} (100%)!`
        : `⚒ สร้าง ${outItem?.nameTh ?? recipe.resultItemId} ×${recipe.resultQty} สำเร็จ 100%!`,
      tone: 'success',
    });
    return true;
  }
}

export const craftingSystem = new CraftingSystem();
