import { eventBus } from '../../core/EventBus';
import { gameStore } from '../../core/GameStore';
import { getLocale } from '../../core/i18n';
import { EQUIP_SLOTS, type EquipSlotId } from '../../core/SaveManager';
import { createThaiText } from '../../core/ThaiText';
import { equipmentSystem, SLOT_META } from '../../systems/EquipmentSystem';
import { createNineSlicePanel } from '../Panel9Slice';
import type { ModalRenderContext } from './ModalShared';

export interface CharacterModalState {
  previewDir: number; // 0=down, 1=up, 2=left, 3=right
}

const LAYER_ORDER = [
  'uniform-coat',
  'footwear-white',
  'apron-lead',
  'dosimeter-osl',
  'eyewear-glasses',
  'tool-pointer',
  'headwear-cap',
  'badge-aura',
] as const;

export function renderCharacterGearContent(ctx: ModalRenderContext, state: CharacterModalState): void {
  const { scene, items, mx, my, mh, makeBtn, reRender } = ctx;
  const profile = gameStore.getProfile();
  const lv = gameStore.getLevelInfo();
  const summary = equipmentSystem.getSummary(profile);
  const isEn = getLocale() === 'en';

  // Top sub-navigation tabs cleanly matching Catalog modals
  const subTabs: Array<{ id: 'character' | 'bag' | 'skills'; label: string }> = [
    { id: 'character', label: isEn ? 'Character (10 Slots)' : 'ตัวละคร & อุปกรณ์ (10 ช่อง)' },
    { id: 'bag', label: isEn ? 'Bag Inventory' : 'กระเป๋า' },
    { id: 'skills', label: isEn ? 'Skill Tree (v1 30)' : 'ผังสกิล (30)' },
  ];
  subTabs.forEach((tab, idx) => {
    makeBtn(mx + 28 + idx * 190, my + 52, 180, 26, tab.label, tab.id === 'character' ? 'gold' : 'navy', () => {
      if (tab.id !== 'character') reRender(tab.id);
    });
  });

  // Left Card: Live 3x Pixel Paper-Doll Preview + Stats Summary
  const lx = mx + 28;
  const ly = my + 86;
  items.push(createNineSlicePanel(scene, lx, ly, 310, mh - 114, 'navy'));

  // Preview frame (32x48 * 3 = 96x144)
  items.push(scene.add.rectangle(lx + 155, ly + 96, 126, 162, 0x0c193b).setStrokeStyle(2, 0x6ea8e8));
  const frameIdx = state.previewDir * 4;
  if (scene.textures.exists('hospital-chars')) {
    items.push(
      scene.add
        .image(lx + 155, ly + 168, 'hospital-chars', frameIdx)
        .setOrigin(0.5, 1)
        .setScale(3),
    );
  }
  if (scene.textures.exists('paper-doll-layers')) {
    const tex = scene.textures.get('paper-doll-layers');
    for (const layerKey of LAYER_ORDER) {
      if (!summary.visibleLayers.includes(layerKey)) continue;
      const frameName = `${layerKey}_${frameIdx}`;
      if (tex.has(frameName)) {
        items.push(
          scene.add
            .image(lx + 155, ly + 168, 'paper-doll-layers', frameName)
            .setOrigin(0.5, 1)
            .setScale(3),
        );
      }
    }
  }

  // Rotate Paper-Doll ◀ ▶
  makeBtn(lx + 42, ly + 184, 96, 28, isEn ? '◀ Turn' : '◀ หมุนซ้าย', 'navy', () => {
    state.previewDir = (state.previewDir + 3) % 4;
    reRender('character');
  });
  makeBtn(lx + 172, ly + 184, 96, 28, isEn ? 'Turn ▶' : 'หมุนขวา ▶', 'navy', () => {
    state.previewDir = (state.previewDir + 1) % 4;
    reRender('character');
  });

  const specLabel =
    profile.specId === 'none'
      ? isEn
        ? 'Unassigned (Unlock @ Lv.25)'
        : 'ยังไม่เลือกสาย (ปลดล็อก Lv.25)'
      : profile.specId.toUpperCase();

  items.push(
    createThaiText(
      scene,
      lx + 20,
      ly + 224,
      isEn
        ? `Level ${lv.level} · Spec: ${specLabel}\n` +
            `Safety Stamina: ${profile.worldStamina}/${100 + summary.bonusStamina}\n` +
            `Move Speed: ${Math.round(summary.moveSpeedMult * 100)}% · Scatter Res: ${summary.scatterResPct}%\n` +
            `Flash Guard: ${summary.flashResistPct}% · Skill Potency: +${summary.skillPotencyBonus}\n` +
            `Bonus Coins/XP (UX Only): +${Math.round(summary.extraCoinMult * 100)}% / +${Math.round(summary.extraXpMult * 100)}%\n\n` +
            `Note: Gear boosts safety & mobility — never alters clinical X-Ray physics.`
        : `Lv.${lv.level} · สาย: ${specLabel}\n` +
            `Safety Stamina: ${profile.worldStamina}/${100 + summary.bonusStamina}\n` +
            `ความเร็วเดิน: ${Math.round(summary.moveSpeedMult * 100)}% · กัน Scatter: ${summary.scatterResPct}%\n` +
            `ลด Flash/Blind: ${summary.flashResistPct}% · พลังสกิล: +${summary.skillPotencyBonus}\n` +
            `โบนัส Coin/EXP (UX): +${Math.round(summary.extraCoinMult * 100)}% / +${Math.round(summary.extraXpMult * 100)}%\n\n` +
            `* อุปกรณ์ช่วยความปลอดภัย/สกิล ไม่แก้สูตรฟิสิกส์รังสีจริง`,
      { preset: 'body', fontSize: '12px', color: '#dff0ff', wrapWidth: 270, lineSpacing: 5 },
    ),
  );

  // Right Grid: 10 Equipment Slots (2 columns x 5 rows)
  const gx = mx + 354;
  const gy = my + 86;
  EQUIP_SLOTS.forEach((slot: EquipSlotId, idx: number) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = gx + col * 314;
    const sy = gy + row * 94;
    const meta = SLOT_META[slot];
    const eqId = profile.equippedSlots[slot];
    const eqDef = eqId ? equipmentSystem.getItem(eqId) : undefined;
    const owned = equipmentSystem.getOwnedItemsForSlot(slot, profile);

    const panel = createNineSlicePanel(scene, sx, sy, 300, 84, {
      variant: eqDef ? 'gold' : 'navy',
      onClick: () => {
        eventBus.emit('audio:play', { cue: 'ui_click' });
        if (owned.length === 0) {
          eventBus.emit('toast:show', {
            message: isEn ? `No items owned for ${meta.labelEn} yet.` : `ยังไม่มีไอเทมสำหรับช่อง ${meta.labelTh}`,
            tone: 'info',
          });
          return;
        }
        const nextId = equipmentSystem.cycleSlotItem(slot);
        eventBus.emit('toast:show', {
          message: nextId
            ? `${meta.labelEn}: Equipped`
            : isEn
              ? `Unequipped ${meta.labelEn}`
              : `ถอด ${meta.labelTh} แล้ว`,
          tone: 'success',
        });
        reRender('character');
      },
    });
    items.push(panel);

    items.push(
      createThaiText(scene, sx + 14, sy + 10, `${idx + 1}. ${isEn ? meta.labelEn : meta.labelTh}`, {
        preset: 'badge',
        fontSize: '11px',
        color: eqDef ? '#1b2747' : '#8fd2ff',
      }),
    );

    const itemTxt = eqDef
      ? isEn
        ? eqDef.nameEn
        : eqDef.nameTh
      : owned.length > 0
        ? isEn
          ? `Click to Equip (${owned.length} owned)`
          : `คลิกเพื่อสวมใส่ (มี ${owned.length} ชิ้น)`
        : isEn
          ? 'Empty (Earn via Quests/Lv)'
          : 'ว่าง (หาได้จากเควสต์/เลเวล)';

    items.push(
      createThaiText(scene, sx + 14, sy + 32, itemTxt, {
        preset: 'body',
        fontSize: '12px',
        color: eqDef ? '#141a33' : owned.length > 0 ? '#eaf5ff' : '#7f93bd',
        wrapWidth: 272,
      }),
    );
  });
}
