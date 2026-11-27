import Phaser from 'phaser';
import { eventBus } from '../../core/EventBus';
import { gameStore } from '../../core/GameStore';
import { getLocale, t } from '../../core/i18n';
import { createThaiText } from '../../core/ThaiText';
import { craftingSystem } from '../../systems/CraftingSystem';
import { equipmentSystem } from '../../systems/EquipmentSystem';
import { shopSystem } from '../../systems/ShopSystem';
import { createNineSlicePanel } from '../Panel9Slice';
import { makeModalButton } from './ModalShared';

export type EconomyTab = 'shop' | 'craft' | 'sell';

/**
 * Floating 1000x576 Hospital Economy Modal hosting all 7 Specialty Shops,
 * the 100%-Deterministic Craft Workbench, and 40%-Value Item Salvage/Sell tab.
 */
export class ShopCraftOverlayModal {
  private readonly scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private activeTab: EconomyTab = 'shop';
  private activeShopId = 'shop.supply_depot';
  private selectedRecipeId = 'recipe.alara_apron_plus';
  private readonly onCloseCallback: () => void;

  constructor(scene: Phaser.Scene, onClose: () => void) {
    this.scene = scene;
    this.onCloseCallback = onClose;
  }

  isOpen(): boolean {
    return Boolean(this.container);
  }

  openShop(shopId: string): void {
    this.activeTab = 'shop';
    if (shopSystem.getShop(shopId)) {
      this.activeShopId = shopId;
    }
    this.render();
  }

  openCraft(): void {
    this.activeTab = 'craft';
    this.render();
  }

  destroy(): void {
    if (this.container) {
      for (const ch of this.container.list) ch.removeAllListeners();
      this.container.destroy(true);
      this.container = undefined;
    }
  }

  private render(): void {
    this.destroy();
    const items: Phaser.GameObjects.GameObject[] = [];
    const profile = gameStore.getProfile();
    const isEn = getLocale() === 'en';

    const shade = this.scene.add.rectangle(640, 360, 1280, 720, 0x060c20, 0.76).setInteractive();
    shade.on('pointerdown', () => this.onCloseCallback());
    items.push(shade);

    const mx = 140;
    const my = 74;
    const mw = 1000;
    const mh = 576;
    const shield = this.scene.add.rectangle(mx, my, mw, mh, 0x000000, 0).setOrigin(0).setInteractive();
    items.push(shield, createNineSlicePanel(this.scene, mx, my, mw, mh, 'navy'));

    const headerTitle =
      this.activeTab === 'craft'
        ? isEn
          ? 'Craft Workbench (100% Deterministic)'
          : 'โต๊ะคราฟต์อุปกรณ์รังสีฯ (สำเร็จ 100%)'
        : this.activeTab === 'sell'
          ? isEn
            ? 'Hospital Salvage & Buyback (40% Value)'
            : 'ขายคืนอุปกรณ์ & วัสดุคงคลัง (40% Coins)'
          : isEn
            ? 'Hospital Specialty Shops (7 Departments)'
            : 'ศูนย์ร้านค้าแผนกรังสีฯ (7 ร้านเฉพาะทาง)';

    items.push(
      createThaiText(this.scene, mx + 26, my + 16, headerTitle, {
        preset: 'heading',
        fontSize: '18px',
        color: '#ffdb72',
      }),
    );

    items.push(
      createThaiText(
        this.scene,
        mx + 474,
        my + 20,
        `◆ ${profile.coins} Coins    ★ ${profile.dutyTokens} Tokens    ⚡ ${profile.worldStamina}/${profile.maxWorldStamina}`,
        { preset: 'hud', fontSize: '13px', color: '#8ef8c8' },
      ),
    );

    const makeBtn = (
      bx: number,
      by: number,
      bw: number,
      bh: number,
      label: string,
      variant: 'navy' | 'gold',
      onPress: () => void,
      color?: string,
    ) => makeModalButton(this.scene, items, bx, by, bw, bh, label, variant, onPress, color);

    makeBtn(mx + mw - 122, my + 12, 102, 42, t('common.close'), 'gold', () => this.onCloseCallback());

    // Top Mode Tabs
    const modeTabs: Array<{ id: EconomyTab; label: string }> = [
      { id: 'shop', label: isEn ? '◈ 7 Hospital Shops' : '◈ ร้านค้า (7 ร้าน)' },
      { id: 'craft', label: isEn ? '⚒ Craft Bench (100%)' : '⚒ โต๊ะคราฟต์ (100%)' },
      { id: 'sell', label: isEn ? '◆ Sell Surplus (40%)' : '◆ ขายของคืนคลัง' },
    ];
    modeTabs.forEach((tab, idx) => {
      makeBtn(mx + 26 + idx * 214, my + 54, 204, 32, tab.label, this.activeTab === tab.id ? 'gold' : 'navy', () => {
        this.activeTab = tab.id;
        this.render();
      });
    });

    if (this.activeTab === 'shop') {
      this.renderShopTab(items, mx, my, mw, mh, makeBtn, isEn);
    } else if (this.activeTab === 'craft') {
      this.renderCraftTab(items, mx, my, mw, mh, makeBtn, isEn);
    } else {
      this.renderSellTab(items, mx, my, makeBtn, isEn);
    }

    this.container = this.scene.add.container(0, 0, items).setDepth(84);
  }

  private renderShopTab(
    items: Phaser.GameObjects.GameObject[],
    mx: number,
    my: number,
    _mw: number,
    mh: number,
    makeBtn: (
      bx: number,
      by: number,
      bw: number,
      bh: number,
      lbl: string,
      v: 'navy' | 'gold',
      cb: () => void,
      c?: string,
    ) => void,
    isEn: boolean,
  ): void {
    const profile = gameStore.getProfile();
    const shops = shopSystem.getAllShops();
    const activeShop = shopSystem.getShop(this.activeShopId) ?? shops[0];

    // Left Column: 7 Shop Selector Buttons
    shops.forEach((sh, idx) => {
      const sy = my + 98 + idx * 64;
      const sel = sh.id === activeShop.id;
      const tag = sh.currency === 'dutyTokens' ? '★' : '◆';
      makeBtn(mx + 26, sy, 296, 56, `${tag} ${isEn ? sh.nameEn : sh.nameTh}`, sel ? 'gold' : 'navy', () => {
        this.activeShopId = sh.id;
        this.render();
      });
    });

    // Right Column: Selected Shop Inventory
    const rx = mx + 336;
    const ry = my + 98;
    const rw = 640;
    const rh = mh - 120;
    items.push(createNineSlicePanel(this.scene, rx, ry, rw, rh, 'navy'));
    items.push(
      createThaiText(
        sceneOf(items, this.scene),
        rx + 18,
        ry + 14,
        `${isEn ? activeShop.nameEn : activeShop.nameTh}  ·  ${isEn ? activeShop.keeperEn : activeShop.keeperTh}`,
        { preset: 'hud', fontSize: '14px', color: '#ffdb72', wrapWidth: rw - 36 },
      ),
    );

    const isTokenShop = activeShop.currency === 'dutyTokens';
    const balance = isTokenShop ? profile.dutyTokens : profile.coins;
    const curUnit = isTokenShop ? 'Tokens' : 'G';

    activeShop.stock.slice(0, 5).forEach((entry, idx) => {
      const itemDef = equipmentSystem.getItem(entry.itemId);
      const ey = ry + 48 + idx * 78;
      const owned = profile.inventory[entry.itemId] ?? 0;
      const afford = balance >= entry.price;

      items.push(createNineSlicePanel(this.scene, rx + 16, ey, rw - 32, 70, 'navy'));
      items.push(
        createThaiText(
          this.scene,
          rx + 30,
          ey + 10,
          `${isEn ? (itemDef?.nameEn ?? entry.itemId) : (itemDef?.nameTh ?? entry.itemId)}   (มี ${owned})`,
          { preset: 'hud', fontSize: '13px', color: '#ffffff', wrapWidth: 420 },
        ),
      );
      items.push(
        createThaiText(
          this.scene,
          rx + 30,
          ey + 36,
          isEn ? (itemDef?.descriptionEn ?? '') : (itemDef?.descriptionTh ?? ''),
          { preset: 'caption', fontSize: '11px', color: '#bdd8ff', wrapWidth: 420 },
        ),
      );

      makeBtn(
        rx + rw - 170,
        ey + 14,
        136,
        42,
        afford ? `ซื้อ ${entry.price} ${curUnit}` : `ไม่พอ (${entry.price} ${curUnit})`,
        afford ? 'gold' : 'navy',
        () => {
          const res = shopSystem.buyItem(activeShop.id, entry.itemId, 1);
          if (!res.ok) {
            eventBus.emit('toast:show', {
              message: isEn ? `Insufficient ${curUnit}` : `ยอด ${curUnit} ไม่พอ`,
              tone: 'warning',
            });
          }
          this.render();
        },
        afford ? '#19223d' : '#ff9ca8',
      );
    });
  }

  private renderCraftTab(
    items: Phaser.GameObjects.GameObject[],
    mx: number,
    my: number,
    _mw: number,
    mh: number,
    makeBtn: (
      bx: number,
      by: number,
      bw: number,
      bh: number,
      lbl: string,
      v: 'navy' | 'gold',
      cb: () => void,
      c?: string,
    ) => void,
    isEn: boolean,
  ): void {
    const profile = gameStore.getProfile();
    const recipes = craftingSystem.getAllRecipes();
    const activeRecipe = craftingSystem.getRecipe(this.selectedRecipeId) ?? recipes[0];

    recipes.forEach((rec, idx) => {
      const ry = my + 98 + idx * 84;
      const sel = rec.id === activeRecipe.id;
      const ready = craftingSystem.canCraft(rec.id).ok;
      makeBtn(
        mx + 26,
        ry,
        360,
        74,
        `${ready ? '✔ ' : ''}${isEn ? rec.nameEn : rec.nameTh}\n(${rec.coinCost} Coins · 100%)`,
        sel ? 'gold' : 'navy',
        () => {
          this.selectedRecipeId = rec.id;
          this.render();
        },
      );
    });

    // Right Recipe Inspector
    const rx = mx + 402;
    const ry = my + 98;
    const rw = 572;
    const rh = mh - 120;
    items.push(createNineSlicePanel(this.scene, rx, ry, rw, rh, 'navy'));
    items.push(
      createThaiText(this.scene, rx + 20, ry + 18, isEn ? activeRecipe.nameEn : activeRecipe.nameTh, {
        preset: 'heading',
        fontSize: '16px',
        color: '#ffdb72',
        wrapWidth: rw - 40,
      }),
    );
    items.push(
      createThaiText(this.scene, rx + 20, ry + 58, isEn ? activeRecipe.descEn : activeRecipe.descTh, {
        preset: 'body',
        fontSize: '12px',
        color: '#e5f1ff',
        wrapWidth: rw - 40,
      }),
    );

    const ingLines = activeRecipe.ingredients.map((ing) => {
      const def = equipmentSystem.getItem(ing.itemId);
      const have = profile.inventory[ing.itemId] ?? 0;
      const ok = have >= ing.qty;
      const nm = isEn ? (def?.nameEn ?? ing.itemId) : (def?.nameTh ?? ing.itemId);
      return `${ok ? '✔' : '✖'} ${nm}: ${have} / ${ing.qty}`;
    });
    const coinOk = profile.coins >= activeRecipe.coinCost;
    ingLines.push(`${coinOk ? '✔' : '✖'} Coins: ${profile.coins} / ${activeRecipe.coinCost} G`);

    items.push(
      createThaiText(
        this.scene,
        rx + 20,
        ry + 118,
        `${isEn ? 'Required Materials (Zero Breakage):' : 'วัตถุดิบที่ต้องใช้ (ไม่มีแตกหัก / ไม่มีสุ่มล้มเหลว):'}\n\n${ingLines.join('\n')}`,
        { preset: 'body', fontSize: '13px', color: '#9ee7ff', lineSpacing: 8, wrapWidth: rw - 40 },
      ),
    );

    const canNow = craftingSystem.canCraft(activeRecipe.id);
    makeBtn(
      rx + 22,
      ry + rh - 66,
      rw - 44,
      48,
      canNow.ok
        ? isEn
          ? `⚒ Craft Now (100% Guaranteed)`
          : `⚒ ยืนยันสร้างอุปกรณ์ทันที (สำเร็จ 100%)`
        : canNow.reason === 'insufficient_coins'
          ? isEn
            ? `Need ${activeRecipe.coinCost} Coins`
            : `เหรียญไม่พอ (${activeRecipe.coinCost} G)`
          : isEn
            ? 'Missing Required Materials (Visit QA Lab / Shops)'
            : 'วัตถุดิบยังไม่ครบ (หาเพิ่มได้จาก QA Lab / ร้านค้า)',
      canNow.ok ? 'gold' : 'navy',
      () => {
        if (craftingSystem.craft(activeRecipe.id)) {
          this.render();
        }
      },
      canNow.ok ? '#19223d' : '#ff9ca8',
    );
  }

  private renderSellTab(
    items: Phaser.GameObjects.GameObject[],
    mx: number,
    my: number,
    makeBtn: (
      bx: number,
      by: number,
      bw: number,
      bh: number,
      lbl: string,
      v: 'navy' | 'gold',
      cb: () => void,
      c?: string,
    ) => void,
    isEn: boolean,
  ): void {
    const profile = gameStore.getProfile();
    const sellableIds = Object.keys(profile.inventory).filter((id) => {
      const qty = profile.inventory[id] ?? 0;
      return qty > 0 && shopSystem.getSellPrice(id) > 0;
    });

    if (sellableIds.length === 0) {
      items.push(
        createThaiText(
          this.scene,
          mx + 36,
          my + 130,
          isEn ? 'No sellable surplus items in your bag.' : 'ไม่มีไอเทมหรือวัสดุที่ขายคืนได้ในกระเป๋า',
          { preset: 'body', fontSize: '14px', color: '#cfe3ff' },
        ),
      );
      return;
    }

    sellableIds.slice(0, 10).forEach((itemId, idx) => {
      const def = equipmentSystem.getItem(itemId);
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = mx + 26 + col * 478;
      const by = my + 102 + row * 84;
      const qty = profile.inventory[itemId] ?? 0;
      const val = shopSystem.getSellPrice(itemId);
      const isEquipped = Object.values(profile.equippedSlots).includes(itemId);
      const blockedLast = isEquipped && qty <= 1;

      items.push(createNineSlicePanel(this.scene, bx, by, 464, 72, 'navy'));
      items.push(
        createThaiText(
          this.scene,
          bx + 14,
          by + 12,
          `${isEn ? (def?.nameEn ?? itemId) : (def?.nameTh ?? itemId)} ×${qty}`,
          { preset: 'hud', fontSize: '13px', color: '#ffffff', wrapWidth: 290 },
        ),
      );
      items.push(
        createThaiText(
          this.scene,
          bx + 14,
          by + 38,
          blockedLast ? (isEn ? 'Equipped (Unequip to sell)' : 'สวมใส่อยู่ (ถอดก่อนขาย)') : `+${val} Coins / item`,
          { preset: 'caption', fontSize: '11px', color: blockedLast ? '#ffd369' : '#8ef8b2' },
        ),
      );

      makeBtn(
        bx + 322,
        by + 14,
        126,
        44,
        blockedLast ? '🔒 ใส่อยู่' : `ขาย 1 (+${val}G)`,
        blockedLast ? 'navy' : 'gold',
        () => {
          if (shopSystem.sellItem(itemId, 1).ok) {
            this.render();
          }
        },
        blockedLast ? '#8ea5cf' : '#19223d',
      );
    });
  }
}

function sceneOf(_items: Phaser.GameObjects.GameObject[], scene: Phaser.Scene): Phaser.Scene {
  return scene;
}
