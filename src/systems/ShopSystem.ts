import { eventBus } from '../core/EventBus';
import { getFeatureFlags } from '../core/featureFlags';
import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import shopsData from '../data/shops.json';
import { equipmentSystem } from './EquipmentSystem';

export interface ShopStockEntry {
  itemId: string;
  price: number;
}

export interface ShopDef {
  id: string;
  zoneId: string;
  nameTh: string;
  nameEn: string;
  keeperTh: string;
  keeperEn: string;
  currency: 'coins' | 'dutyTokens';
  stock: ShopStockEntry[];
}

export interface TradeResult {
  ok: boolean;
  reason?: 'disabled' | 'unknown_shop' | 'unknown_item' | 'insufficient_funds' | 'not_sellable' | 'insufficient_qty';
}

const SHOPS = shopsData as ShopDef[];

/** Pure TS economy manager driving all 7 hospital specialty shops cleanly with Zero Pay-to-Win. */
export class ShopSystem {
  getAllShops(): readonly ShopDef[] {
    return SHOPS;
  }

  getShop(id: string): ShopDef | undefined {
    return SHOPS.find((s) => s.id === id);
  }

  getShopsInZone(zoneId: string): ShopDef[] {
    return SHOPS.filter((s) => s.zoneId === zoneId);
  }

  buyItem(shopId: string, itemId: string, qty = 1): TradeResult {
    if (!getFeatureFlags().noraShop) return { ok: false, reason: 'disabled' };
    const safeQty = Math.max(1, Math.floor(qty));
    const shop = this.getShop(shopId);
    if (!shop) return { ok: false, reason: 'unknown_shop' };
    const entry = shop.stock.find((st) => st.itemId === itemId);
    if (!entry) return { ok: false, reason: 'unknown_item' };

    const totalCost = entry.price * safeQty;
    const profile = gameStore.getProfile();
    const balance = shop.currency === 'dutyTokens' ? profile.dutyTokens : profile.coins;
    if (balance < totalCost) {
      return { ok: false, reason: 'insufficient_funds' };
    }

    gameStore.mutateProfile('equipment_change', (draft) => {
      if (shop.currency === 'dutyTokens') {
        draft.dutyTokens = Math.max(0, draft.dutyTokens - totalCost);
      } else {
        draft.coins = Math.max(0, draft.coins - totalCost);
      }
      draft.inventory[itemId] = (draft.inventory[itemId] ?? 0) + safeQty;
    });

    const item = equipmentSystem.getItem(itemId);
    const isEn = getLocale() === 'en';
    eventBus.emit('audio:play', { cue: 'coin' });
    eventBus.emit('toast:show', {
      message: isEn
        ? `Purchased ${item?.nameEn ?? itemId} ×${safeQty}`
        : `ซื้อ ${item?.nameTh ?? itemId} ×${safeQty} สำเร็จ`,
      tone: 'success',
    });
    return { ok: true };
  }

  getSellPrice(itemId: string): number {
    const def = equipmentSystem.getItem(itemId);
    if (!def || def.category === 'key' || def.category === 'title' || !def.priceCoins) return 0;
    return Math.max(1, Math.floor(def.priceCoins * 0.4));
  }

  sellItem(itemId: string, qty = 1): TradeResult {
    if (!getFeatureFlags().noraShop) return { ok: false, reason: 'disabled' };
    const safeQty = Math.max(1, Math.floor(qty));
    const profile = gameStore.getProfile();
    const owned = profile.inventory[itemId] ?? 0;
    if (owned < safeQty) return { ok: false, reason: 'insufficient_qty' };

    const def = equipmentSystem.getItem(itemId);
    const sellEach = this.getSellPrice(itemId);
    if (!def || sellEach <= 0) return { ok: false, reason: 'not_sellable' };

    // Prevent selling currently equipped unique item
    const isEquipped = Object.values(profile.equippedSlots).includes(itemId);
    if (isEquipped && owned - safeQty < 1) {
      return { ok: false, reason: 'not_sellable' };
    }

    const earn = sellEach * safeQty;
    gameStore.mutateProfile('equipment_change', (draft) => {
      draft.inventory[itemId] = Math.max(0, (draft.inventory[itemId] ?? 0) - safeQty);
      if (draft.inventory[itemId] === 0) delete draft.inventory[itemId];
      draft.coins += earn;
    });
    eventBus.emit('audio:play', { cue: 'coin' });
    return { ok: true };
  }
}

export const shopSystem = new ShopSystem();
