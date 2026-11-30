import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import { EQUIP_SLOTS, type EquipSlotId, type ProfileV9 } from '../core/SaveManager';
import itemsData from '../data/items.json';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic';
export type EquipmentSetId = 'set.alara_sentinel';

export interface ItemStats {
  bonusStamina?: number;
  moveSpeedPct?: number;
  scatterResPct?: number;
  flashResistPct?: number;
  extraXpPct?: number;
  extraCoinPct?: number;
  skillPotency?: number;
}

export interface ItemDef {
  id: string;
  nameTh: string;
  nameEn: string;
  category: string;
  rarity?: ItemRarity;
  setId?: EquipmentSetId;
  slot?: EquipSlotId;
  paperDollLayer?: string;
  priceCoins?: number;
  staminaRestore?: number;
  hpRestorePct?: number;
  energyRestore?: number;
  cooldownMs?: number;
  descriptionTh: string;
  descriptionEn: string;
  iconKey: string;
  stats?: ItemStats;
}

export interface ComputedEquipmentSummary {
  bonusStamina: number;
  moveSpeedMult: number;
  scatterResPct: number;
  flashResistPct: number;
  extraXpMult: number;
  extraCoinMult: number;
  skillPotencyBonus: number;
  visibleLayers: string[];
  activeTitle: string;
  alaraSetCount: number;
  alaraSetTier: 'none' | '2pc' | '4pc';
}

export function getRarityColor(rarity: ItemRarity): string {
  switch (rarity) {
    case 'epic':
      return '#f0a6ff';
    case 'rare':
      return '#ffd447';
    case 'uncommon':
      return '#4ce08a';
    default:
      return '#d9e8ff';
  }
}

export const SLOT_META: Record<EquipSlotId, { labelTh: string; labelEn: string }> = {
  uniform: { labelTh: 'ชุดปฏิบัติการ', labelEn: 'Uniform' },
  apron: { labelTh: 'กันรังสีตะกั่ว', labelEn: 'Lead PPE' },
  dosimeter: { labelTh: 'เครื่องวัด Dose', labelEn: 'Dosimeter' },
  markers: { labelTh: 'Marker R/L', labelEn: 'R/L Markers' },
  eyewear: { labelTh: 'แว่นตะกั่ว', labelEn: 'Eyewear' },
  footwear: { labelTh: 'รองเท้าคลินิก', labelEn: 'Footwear' },
  tool_main: { labelTh: 'เครื่องมือช่วยจัดท่า', labelEn: 'Align Tool' },
  badge_aura: { labelTh: 'ตราสัญลักษณ์', labelEn: 'Emblem Aura' },
  headwear: { labelTh: 'หมวก/กิ๊บ', labelEn: 'Headwear' },
  title: { labelTh: 'ฉายา', labelEn: 'Title Plate' },
};

const ITEMS = itemsData as ItemDef[];

/** Pure TS 10-slot equipment manager & Paper-Doll layer resolver (zero clinical truth tampering). */
export class EquipmentSystem {
  getAllItems(): readonly ItemDef[] {
    return ITEMS;
  }

  getItem(id: string): ItemDef | undefined {
    return ITEMS.find((i) => i.id === id);
  }

  getOwnedItemsForSlot(slot: EquipSlotId, profile: ProfileV9 = gameStore.getProfile()): ItemDef[] {
    return ITEMS.filter((item) => item.slot === slot && (profile.inventory[item.id] ?? 0) > 0);
  }

  equipItem(slot: EquipSlotId, itemId: string | null): boolean {
    const profile = gameStore.getProfile();
    if (itemId !== null) {
      const def = this.getItem(itemId);
      if (!def || def.slot !== slot || (profile.inventory[itemId] ?? 0) <= 0) {
        return false;
      }
    }

    gameStore.mutateProfile('equipment_change', (draft) => {
      draft.equippedSlots[slot] = itemId;
      draft.equipped = EQUIP_SLOTS.map((s) => draft.equippedSlots[s]).filter((id): id is string => Boolean(id));
      const summary = this.getSummary(draft);
      draft.maxWorldStamina = 100 + summary.bonusStamina;
      draft.worldStamina = Math.min(draft.maxWorldStamina, draft.worldStamina + 10);
    });
    return true;
  }

  cycleSlotItem(slot: EquipSlotId): string | null {
    const profile = gameStore.getProfile();
    const owned = this.getOwnedItemsForSlot(slot, profile);
    if (owned.length === 0) return null;
    const current = profile.equippedSlots[slot];
    if (!current) {
      this.equipItem(slot, owned[0].id);
      return owned[0].id;
    }
    const idx = owned.findIndex((i) => i.id === current);
    if (idx === -1 || idx + 1 >= owned.length) {
      // Allow unequipping optional slots; uniform keeps fallback cycling
      if (slot === 'uniform') {
        this.equipItem(slot, owned[0].id);
        return owned[0].id;
      }
      this.equipItem(slot, null);
      return null;
    }
    const next = owned[idx + 1].id;
    this.equipItem(slot, next);
    return next;
  }

  useConsumable(itemId: string): boolean {
    const profile = gameStore.getProfile();
    const def = this.getItem(itemId);
    if (!def || def.category !== 'consumable' || !def.staminaRestore || (profile.inventory[itemId] ?? 0) <= 0) {
      return false;
    }
    const maxStamina = 100 + this.getSummary(profile).bonusStamina;
    gameStore.mutateProfile('equipment_change', (draft) => {
      const rem = Math.max(0, (draft.inventory[itemId] ?? 0) - 1);
      if (rem === 0) delete draft.inventory[itemId];
      else draft.inventory[itemId] = rem;
      draft.maxWorldStamina = maxStamina;
      draft.worldStamina = Math.min(maxStamina, draft.worldStamina + (def.staminaRestore ?? 0));
    });
    return true;
  }

  getItemRarity(itemId: string): ItemRarity {
    return this.getItem(itemId)?.rarity ?? 'common';
  }

  getSummary(profile: ProfileV9 = gameStore.getProfile()): ComputedEquipmentSummary {
    const locale = getLocale();
    let bonusStamina = 0;
    let moveSpeedPct = 0;
    let scatterResPct = 0;
    let flashResistPct = 0;
    let extraXpPct = 0;
    let extraCoinPct = 0;
    let skillPotencyBonus = 0;
    let alaraSetCount = 0;
    const visibleLayers: string[] = [];

    for (const slot of EQUIP_SLOTS) {
      const itemId = profile.equippedSlots[slot];
      if (!itemId) continue;
      const def = this.getItem(itemId);
      if (!def) continue;
      if (def.paperDollLayer) visibleLayers.push(def.paperDollLayer);
      if (def.setId === 'set.alara_sentinel') alaraSetCount += 1;
      const st = def.stats;
      if (!st) continue;
      bonusStamina += st.bonusStamina ?? 0;
      moveSpeedPct += st.moveSpeedPct ?? 0;
      scatterResPct += st.scatterResPct ?? 0;
      flashResistPct += st.flashResistPct ?? 0;
      extraXpPct += st.extraXpPct ?? 0;
      extraCoinPct += st.extraCoinPct ?? 0;
      skillPotencyBonus += st.skillPotency ?? 0;
    }

    const alaraSetTier: 'none' | '2pc' | '4pc' = alaraSetCount >= 4 ? '4pc' : alaraSetCount >= 2 ? '2pc' : 'none';
    if (alaraSetTier === '2pc') {
      scatterResPct += 4;
      skillPotencyBonus += 5;
    } else if (alaraSetTier === '4pc') {
      bonusStamina += 10;
      scatterResPct += 8;
      skillPotencyBonus += 12;
    }

    const titleId = profile.equippedSlots.title;
    const titleDef = titleId ? this.getItem(titleId) : undefined;
    const activeTitle = titleDef ? (locale === 'en' ? titleDef.nameEn : titleDef.nameTh) : 'Trainee';

    return {
      bonusStamina,
      moveSpeedMult: 1 + moveSpeedPct / 100,
      scatterResPct: Math.min(60, scatterResPct),
      flashResistPct: Math.min(60, flashResistPct),
      extraXpMult: extraXpPct / 100,
      extraCoinMult: extraCoinPct / 100,
      // Keep gear power bonus cleanly bounded within <= 30% core envelope
      skillPotencyBonus: Math.min(45, skillPotencyBonus),
      visibleLayers,
      activeTitle,
      alaraSetCount,
      alaraSetTier,
    };
  }
}

export const equipmentSystem = new EquipmentSystem();
