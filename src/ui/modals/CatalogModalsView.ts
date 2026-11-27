import { eventBus } from '../../core/EventBus';
import { gameStore } from '../../core/GameStore';
import { getLocale } from '../../core/i18n';
import type { SpecId } from '../../core/SaveManager';
import { createThaiText } from '../../core/ThaiText';
import itemsData from '../../data/items.json';
import { achievementSystem } from '../../systems/AchievementSystem';
import { equipmentSystem, type ItemDef } from '../../systems/EquipmentSystem';
import { hotbarSystem } from '../../systems/HotbarSystem';
import { SPEC_UNLOCK_LEVEL, skillTreeSystem, type SkillNodeDef, type TreeTabId } from '../../systems/SkillTreeSystem';
import { createNineSlicePanel } from '../Panel9Slice';
import type { ModalRenderContext } from './ModalShared';

const ITEMS = itemsData as ItemDef[];

const BRANCH_META: Array<{ id: SkillNodeDef['branch']; labelTh: string; labelEn: string }> = [
  { id: 'patient_care', labelTh: 'การดูแลผู้ป่วย', labelEn: 'Patient Care' },
  { id: 'positioning', labelTh: 'จัดท่าทางรังสี', labelEn: 'Positioning' },
  { id: 'exposure_physics', labelTh: 'ฟิสิกส์การถ่ายภาพ', labelEn: 'Exposure Physics' },
  { id: 'radiation_protection', labelTh: 'ป้องกันรังสี ALARA', labelEn: 'Protection & ALARA' },
];

export type SkillModalTab = 'overview' | TreeTabId;

export interface CatalogModalState {
  selectedSkillId: string;
  selectedItemId: string;
  activeSkillTab: SkillModalTab;
  bagPage?: number;
}

const OVERVIEW_IDS = new Set([
  'pc-identifier-highlight',
  'pc-metal-alert',
  'pc-calm-breath',
  'pc-empathy-coins',
  'pos-t7-guide',
  'pos-scapula-cue',
  'pos-rotation-snap',
  'pos-collimate-snap',
  'exp-tech-chart',
  'exp-di-meter',
  'exp-15pct-helper',
  'exp-review-xray-layers',
  'rp-alara-heart',
  'rp-dose-meter',
  'rp-marker-remind',
  'rp-alara-bonus',
]);

export function renderSkillTreeContent(ctx: ModalRenderContext, state: CatalogModalState): void {
  const { scene, items, mx, my, mh, makeBtn, reRender } = ctx;
  const profile = gameStore.getProfile();
  const lv = gameStore.getLevelInfo().level;
  const isEn = getLocale() === 'en';
  const allSkills = skillTreeSystem.getAllSkills();

  // Top Branch & Specialization Tab Strip (y = my + 48..74 -> cleanly above Overview grid)
  const tabs: Array<{ id: SkillModalTab; label: string }> = [
    { id: 'overview', label: isEn ? 'Overview' : 'ภาพรวม' },
    { id: 'common', label: isEn ? 'Common (6)' : 'พื้นฐาน (6)' },
    { id: 'xray', label: isEn ? 'X-Ray (6)' : 'X-Ray (6)' },
    { id: 'ct', label: isEn ? 'CT Spec (6)' : 'สาย CT (6)' },
    { id: 'mri', label: isEn ? 'MRI Spec (6)' : 'สาย MRI (6)' },
    { id: 'rt', label: isEn ? 'RT/Nuc (6)' : 'สาย RT (6)' },
  ];
  tabs.forEach((tab, idx) => {
    makeBtn(mx + 26 + idx * 112, my + 48, 106, 26, tab.label, state.activeSkillTab === tab.id ? 'gold' : 'navy', () => {
      state.activeSkillTab = tab.id;
      const firstInTab =
        tab.id === 'overview'
          ? allSkills.find((s) => OVERVIEW_IDS.has(s.id))
          : skillTreeSystem.getSkillsByTree(tab.id)[0];
      if (firstInTab) state.selectedSkillId = firstInTab.id;
      reRender('skills');
    });
  });

  // Top-right button straight to 10-slot Character Gear Sheet cleanly left of Close (mx+878)
  makeBtn(mx + 716, my + 48, 156, 26, isEn ? '👤 Gear (Key C)' : '👤 ชุด & 10 ช่อง (C)', 'navy', () => {
    reRender('character');
  });

  if (state.activeSkillTab === 'overview') {
    const overviewNodes = allSkills.filter((s) => OVERVIEW_IDS.has(s.id));
    const lineG = scene.add.graphics();
    items.push(lineG);

    const posOf = (s: SkillNodeDef) => {
      const colIdx = BRANCH_META.findIndex((b) => b.id === s.branch);
      // Keep exact 4-column Tier 1-4 layout preserving rp-alara-heart at (750, 218)
      const visualTier =
        s.id === 'pc-metal-alert' ? 2 : s.id === 'pc-calm-breath' ? 3 : s.id === 'rp-alara-bonus' ? 4 : s.tier;
      return { nx: mx + 52 + colIdx * 164, ny: my + 118 + (visualTier - 1) * 84 };
    };

    for (const s of overviewNodes) {
      const { nx, ny } = posOf(s);
      for (const preId of s.prereqs) {
        const pre = overviewNodes.find((n) => n.id === preId);
        if (!pre) continue;
        const { nx: px, ny: py } = posOf(pre);
        const unlockedBoth = profile.unlockedSkills.includes(s.id) && profile.unlockedSkills.includes(pre.id);
        const prereqReady = profile.unlockedSkills.includes(pre.id);
        lineG.lineStyle(4, unlockedBoth ? 0xffcf56 : prereqReady ? 0x58c7ff : 0x3a4d78, 0.95);
        lineG.lineBetween(px + 66, py + 50, nx + 66, ny + 4);
      }
    }

    BRANCH_META.forEach((b, idx) => {
      items.push(
        createThaiText(scene, mx + 52 + idx * 164 + 66, my + 84, isEn ? b.labelEn : b.labelTh, {
          preset: 'hud',
          fontSize: '12px',
          color: '#7dd7ff',
          align: 'center',
        }).setOrigin(0.5),
      );
    });

    for (const s of overviewNodes) {
      const { nx, ny } = posOf(s);
      const learned = profile.unlockedSkills.includes(s.id);
      const check = skillTreeSystem.canLearn(s.id, profile);
      const selected = state.selectedSkillId === s.id;

      const nodeBg = createNineSlicePanel(scene, nx, ny, 132, 52, {
        variant: learned ? 'gold' : 'navy',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          state.selectedSkillId = s.id;
          reRender('skills');
        },
      });
      items.push(nodeBg);

      if (selected) {
        items.push(scene.add.rectangle(nx + 66, ny + 26, 138, 58).setStrokeStyle(3, 0xffffff, 0.95));
      }

      const tag = learned ? (s.kind === 'active_dungeon' ? '✔ ⚡' : '✔') : check.ok ? `${s.cost} SP` : `T${s.tier}`;
      const col = learned ? '#18223d' : check.ok ? '#8ef8b2' : '#94abd1';
      items.push(
        createThaiText(scene, nx + 66, ny + 18, isEn ? s.nameEn : s.nameTh, {
          preset: 'caption',
          fontSize: '10px',
          color: learned ? '#18223d' : '#eef5ff',
          wrapWidth: 122,
          align: 'center',
        }).setOrigin(0.5),
      );
      items.push(
        createThaiText(scene, nx + 66, ny + 40, tag, { preset: 'badge', fontSize: '10px', color: col }).setOrigin(0.5),
      );
    }
  } else {
    // Dedicated v1 Tree Tab (6 nodes per tree + Lv.25 Specialization Banner)
    const tabId = state.activeSkillTab;
    const nodes = skillTreeSystem.getSkillsByTree(tabId);
    const isSpecTab = tabId === 'ct' || tabId === 'mri' || tabId === 'rt';

    if (isSpecTab) {
      const hasThisSpec = profile.specId === tabId || profile.secondarySpecId === tabId;
      const specStatusTxt = hasThisSpec
        ? isEn
          ? `★ Active Specialization: ${tabId.toUpperCase()}`
          : `★ สายเฉพาะทางของคุณ: ${tabId.toUpperCase()}`
        : lv >= SPEC_UNLOCK_LEVEL
          ? isEn
            ? `Lv.${lv} Eligible: Click to choose ${tabId.toUpperCase()} Specialization!`
            : `Lv.${lv} พร้อมเลือกสาย: คลิกเพื่อรับเข็มเฉพาะทาง ${tabId.toUpperCase()}!`
          : isEn
            ? `Requires Lv.${SPEC_UNLOCK_LEVEL} to choose ${tabId.toUpperCase()} Specialization (Currently Lv.${lv})`
            : `ปลดล็อกสายเฉพาะทาง ${tabId.toUpperCase()} เมื่อถึง Lv.${SPEC_UNLOCK_LEVEL} (ปัจจุบัน Lv.${lv})`;

      if (!hasThisSpec && lv >= SPEC_UNLOCK_LEVEL) {
        makeBtn(mx + 34, my + 84, 650, 34, specStatusTxt, 'gold', () => {
          if (skillTreeSystem.chooseSpecialization(tabId as Exclude<SpecId, 'none'>)) {
            eventBus.emit('toast:show', {
              message: isEn
                ? `Specialization unlocked: ${tabId.toUpperCase()}`
                : `เลือกสาย ${tabId.toUpperCase()} สำเร็จ!`,
              tone: 'success',
            });
            reRender('skills');
          }
        });
      } else {
        items.push(createNineSlicePanel(scene, mx + 34, my + 84, 650, 34, hasThisSpec ? 'gold' : 'navy'));
        items.push(
          createThaiText(scene, mx + 359, my + 101, specStatusTxt, {
            preset: 'hud',
            fontSize: '12px',
            color: hasThisSpec ? '#19223d' : '#ffcf56',
          }).setOrigin(0.5),
        );
      }
    } else {
      items.push(
        createThaiText(
          scene,
          mx + 34,
          my + 92,
          isEn
            ? `v1 ${tabId.toUpperCase()} Tree (${nodes.length} Nodes · Spec: ${profile.specId.toUpperCase()})`
            : `สายทักษะ ${tabId.toUpperCase()} (${nodes.length} สกิล · สายปัจจุบัน: ${profile.specId.toUpperCase()})`,
          { preset: 'hud', fontSize: '13px', color: '#8ad8ff' },
        ),
      );
    }

    nodes.forEach((s, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const nx = mx + 34 + col * 332;
      const ny = my + 130 + row * 124;
      const learned = profile.unlockedSkills.includes(s.id);
      const check = skillTreeSystem.canLearn(s.id, profile);
      const selected = state.selectedSkillId === s.id;

      const card = createNineSlicePanel(scene, nx, ny, 316, 108, {
        variant: learned ? 'gold' : 'navy',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          state.selectedSkillId = s.id;
          reRender('skills');
        },
      });
      items.push(card);
      if (selected) {
        items.push(scene.add.rectangle(nx + 158, ny + 54, 322, 114).setStrokeStyle(3, 0xffffff, 0.95));
      }

      const kindBadge =
        s.kind === 'active_dungeon' ? `⚡ ACTIVE ${Math.round((s.cooldownMs ?? 6000) / 1000)}s` : 'UX / PASSIVE';
      items.push(
        createThaiText(scene, nx + 14, ny + 12, isEn ? s.nameEn : s.nameTh, {
          preset: 'hud',
          fontSize: '13px',
          color: learned ? '#18223d' : '#ffdb72',
          wrapWidth: 288,
        }),
      );
      items.push(
        createThaiText(scene, nx + 14, ny + 38, isEn ? s.descEn : s.descTh, {
          preset: 'body',
          fontSize: '11px',
          color: learned ? '#243056' : '#dcebff',
          wrapWidth: 288,
        }),
      );
      const stateTag = learned
        ? `✔ ${isEn ? 'LEARNED' : 'ปลดล็อกแล้ว'} · ${kindBadge}`
        : `${s.cost} SP · T${s.tier} · ${kindBadge}${check.ok ? '' : ' 🔒'}`;
      items.push(
        createThaiText(scene, nx + 14, ny + 84, stateTag, {
          preset: 'badge',
          fontSize: '10px',
          color: learned ? '#1b4728' : check.ok ? '#8ef8b2' : '#a8bce0',
        }),
      );
    });
  }

  // Right Inspector Panel (preserves Unlock button at exact (986, 481)!)
  const ix = mx + 716;
  const iy = my + 82;
  items.push(createNineSlicePanel(scene, ix, iy, 260, mh - 112, 'navy'));

  const sel = skillTreeSystem.getSkill(state.selectedSkillId) ?? allSkills[0];
  const selLearned = profile.unlockedSkills.includes(sel.id);
  const selCan = skillTreeSystem.canLearn(sel.id, profile);
  const prereqNames =
    sel.prereqs
      .map((pid) => (isEn ? skillTreeSystem.getSkill(pid)?.nameEn : skillTreeSystem.getSkill(pid)?.nameTh) ?? pid)
      .join(', ') || (isEn ? 'None (Tier 1)' : 'ไม่มี (ทักษะขั้นต้น)');

  items.push(
    createThaiText(scene, ix + 18, iy + 18, isEn ? sel.nameEn : sel.nameTh, {
      preset: 'hud',
      fontSize: '14px',
      color: '#ffdb72',
      wrapWidth: 224,
    }),
  );
  items.push(
    createThaiText(
      scene,
      ix + 18,
      iy + 60,
      isEn
        ? `${sel.descEn}\n\n• Tier ${sel.tier} · Cost: ${sel.cost} SP\n• Prereq: ${prereqNames}\n• Spec: ${(sel.specRequired ?? 'none').toUpperCase()}\n\nNote (SIM): Skills aid UX/dungeons only; never alter physics.`
        : `${sel.descTh}\n\n• Tier ${sel.tier} · ใช้ ${sel.cost} SP\n• เงื่อนไข: ${prereqNames}\n• สาย: ${(sel.specRequired ?? 'none').toUpperCase()}\n\nหมายเหตุ (SIM): ทักษะไม่แก้กฎฟิสิกส์มาตรฐาน`,
      { preset: 'body', fontSize: '11px', color: '#e5f1ff', wrapWidth: 224, lineSpacing: 4 },
    ),
  );

  if (selLearned) {
    items.push(
      createThaiText(scene, ix + 130, iy + 276, isEn ? '✔ LEARNED' : '✔ ปลดล็อกใช้งานแล้ว', {
        preset: 'hud',
        fontSize: '13px',
        color: '#52eb94',
      }).setOrigin(0.5),
    );
    if (sel.kind === 'active_dungeon') {
      items.push(
        createThaiText(scene, ix + 130, iy + 298, isEn ? 'Assign Active Hotbar Slot:' : 'ใส่ช่อง Hotbar (Key 1–6):', {
          preset: 'caption',
          fontSize: '11px',
          color: '#ffdb72',
        }).setOrigin(0.5),
      );
      for (let slotIdx = 0; slotIdx < 6; slotIdx++) {
        const assigned = profile.hotbarSlots[slotIdx] === sel.id;
        makeBtn(ix + 16 + slotIdx * 38, iy + 314, 34, 28, `${slotIdx + 1}`, assigned ? 'gold' : 'navy', () => {
          hotbarSystem.assignSlot(slotIdx, assigned ? null : sel.id);
          reRender('skills');
        });
      }
    }
  } else if (selCan.ok) {
    makeBtn(
      ix + 24,
      iy + 302,
      212,
      46,
      isEn ? `Unlock (${sel.cost} SP)` : `ยืนยันปลดล็อก (${sel.cost} SP)`,
      'gold',
      () => {
        skillTreeSystem.learnSkill(sel.id);
        reRender('skills');
      },
    );
  } else {
    const msg =
      selCan.reason === 'missing_prereq'
        ? isEn
          ? 'Requires Prerequisite Skill'
          : 'ต้องปลดล็อกทักษะก่อนหน้า'
        : selCan.reason?.startsWith('requires_spec_')
          ? isEn
            ? `Choose ${sel.specRequired?.toUpperCase()} Spec @ Lv.25`
            : `ต้องเลือกสาย ${sel.specRequired?.toUpperCase()} (Lv.25)`
          : isEn
            ? `Need ${sel.cost} SP (Earn EXP via X-Ray)`
            : `ต้องการ ${sel.cost} SP (เก็บจากเลเวลอัป)`;
    items.push(
      createThaiText(scene, ix + 130, iy + 324, msg, {
        preset: 'caption',
        fontSize: '11px',
        color: '#ff96a3',
        wrapWidth: 220,
        align: 'center',
      }).setOrigin(0.5),
    );
  }

  const respecCost = skillTreeSystem.getRespecCost(lv);
  if (profile.unlockedSkills.length > 0) {
    const respecLabel =
      respecCost === 0
        ? isEn
          ? 'Free Respec (≤ Lv.25)'
          : 'รีเซ็ตสกิลฟรี (≤ Lv.25)'
        : isEn
          ? `Respec All (${respecCost} Coins)`
          : `รีเซ็ตสกิล (${respecCost} เหรียญ)`;
    makeBtn(
      ix + 24,
      iy + 372,
      212,
      46,
      respecLabel,
      'navy',
      () => {
        if (skillTreeSystem.respecSkills()) {
          eventBus.emit('toast:show', { message: isEn ? 'Skills refunded!' : 'คืนแต้ม SP ทั้งหมดแล้ว!' });
          reRender('skills');
        } else {
          eventBus.emit('toast:show', {
            message: isEn ? `Need ${respecCost} Coins!` : `เหรียญไม่พอ (${respecCost} เหรียญ)`,
          });
        }
      },
      '#ffd97a',
    );
  }
}

export function renderBagContent(ctx: ModalRenderContext, state: CatalogModalState): void {
  const { scene, items, mx, my, mh, makeBtn, reRender } = ctx;
  const profile = gameStore.getProfile();
  const isEn = getLocale() === 'en';
  const ownedIds = ITEMS.filter((it) => (profile.inventory[it.id] ?? 0) > 0);
  if (ownedIds.length > 0 && !ownedIds.some((i) => i.id === state.selectedItemId)) {
    state.selectedItemId = ownedIds[0].id;
  }

  // Quick link straight to 10-slot Character Gear Sheet cleanly left of Close (mx+878)
  makeBtn(
    mx + 634,
    my + 44,
    238,
    30,
    isEn ? '👤 Character & 10 Slots (C)' : '👤 ชุด & อุปกรณ์ 10 ช่อง (Key C)',
    'gold',
    () => reRender('character'),
  );

  if (ownedIds.length === 0) {
    items.push(
      createThaiText(scene, mx + 36, my + 110, isEn ? 'Bag is empty.' : 'ยังไม่มีไอเทมในกระเป๋า', {
        preset: 'body',
        fontSize: '14px',
      }),
    );
    return;
  }

  const PAGE_SIZE = 12;
  const totalPages = Math.max(1, Math.ceil(ownedIds.length / PAGE_SIZE));
  const curPage = Math.max(0, Math.min(totalPages - 1, state.bagPage ?? 0));
  state.bagPage = curPage;
  const pageItems = ownedIds.slice(curPage * PAGE_SIZE, curPage * PAGE_SIZE + PAGE_SIZE);

  pageItems.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = mx + 34 + col * 290;
    const by = my + 84 + row * 70;
    const qty = profile.inventory[item.id] ?? 0;
    const isEq = Boolean(item.slot && profile.equippedSlots[item.slot] === item.id);
    const sel = item.id === state.selectedItemId;
    const label = `${isEq ? '★ ' : ''}${isEn ? item.nameEn : item.nameTh}  ×${qty}`;
    makeBtn(bx, by, 274, 58, label, sel ? 'gold' : 'navy', () => {
      state.selectedItemId = item.id;
      reRender('bag');
    });
  });

  if (totalPages > 1) {
    makeBtn(mx + 34, my + mh - 46, 120, 32, '◀ Prev', 'navy', () => {
      state.bagPage = Math.max(0, curPage - 1);
      reRender('bag');
    });
    makeBtn(mx + 168, my + mh - 46, 120, 32, `Next (${curPage + 1}/${totalPages}) ▶`, 'navy', () => {
      state.bagPage = Math.min(totalPages - 1, curPage + 1);
      reRender('bag');
    });
  }

  const active = ITEMS.find((i) => i.id === state.selectedItemId) ?? ownedIds[0];
  items.push(createNineSlicePanel(scene, mx + 634, my + 84, 336, mh - 120, 'navy'));
  items.push(
    createThaiText(scene, mx + 654, my + 106, isEn ? active.nameEn : active.nameTh, {
      preset: 'hud',
      fontSize: '15px',
      color: '#ffdb72',
      wrapWidth: 296,
    }),
  );
  items.push(
    createThaiText(
      scene,
      mx + 654,
      my + 162,
      isEn
        ? `Category: ${active.category.toUpperCase()}${active.slot ? ` (${active.slot})` : ''}\nQuantity: ${profile.inventory[active.id] ?? 0}\n\n${active.descriptionEn}`
        : `ประเภท: ${active.category.toUpperCase()}${active.slot ? ` (ช่อง ${active.slot})` : ''}\nจำนวนในกระเป๋า: ${profile.inventory[active.id] ?? 0}\n\n${active.descriptionTh}`,
      { preset: 'body', fontSize: '13px', color: '#e6f1ff', wrapWidth: 296, lineSpacing: 6 },
    ),
  );

  if (active.category === 'consumable') {
    makeBtn(
      mx + 654,
      my + 412,
      296,
      44,
      isEn
        ? `✚ Use Item (+${active.staminaRestore ?? 20} Stamina)`
        : `✚ กดใช้เพิ่มพลัง (+${active.staminaRestore ?? 20} Stamina)`,
      'gold',
      () => {
        equipmentSystem.useConsumable(active.id);
        reRender('bag');
      },
    );
  } else if (active.slot) {
    const targetSlot = active.slot;
    const currentlyEq = profile.equippedSlots[targetSlot] === active.id;
    makeBtn(
      mx + 654,
      my + 412,
      296,
      44,
      currentlyEq ? (isEn ? 'Unequip Slot' : 'ถอดอุปกรณ์ออกจากช่อง') : isEn ? 'Equip to Slot' : 'สวมใส่ลงช่องอุปกรณ์',
      currentlyEq ? 'navy' : 'gold',
      () => {
        equipmentSystem.equipItem(targetSlot, currentlyEq ? null : active.id);
        reRender('bag');
      },
    );
  } else if (active.category === 'scroll') {
    makeBtn(mx + 654, my + 412, 296, 44, isEn ? '◈ Open Learning Codex' : '◈ เปิดคลังความรู้รังสีเทคนิค', 'navy', () =>
      reRender('learning'),
    );
  }
}

export function renderAchievementContent(ctx: ModalRenderContext): void {
  const { scene, items, mx, my } = ctx;
  const isEn = getLocale() === 'en';
  const all = achievementSystem.getAll();
  all.forEach((ach, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const ax = mx + 32 + col * 474;
    const ay = my + 82 + row * 94;
    const unlocked = achievementSystem.isUnlocked(ach.id);
    items.push(createNineSlicePanel(scene, ax, ay, 458, 82, unlocked ? 'gold' : 'navy'));
    items.push(
      createThaiText(
        scene,
        ax + 16,
        ay + 12,
        `${unlocked ? '🏆 [✔]' : '🔒 [  ]'} ${isEn ? ach.titleEn : ach.titleTh}`,
        {
          preset: 'hud',
          fontSize: '13px',
          color: unlocked ? '#19223d' : '#ffdb72',
          wrapWidth: 424,
        },
      ),
    );
    items.push(
      createThaiText(
        scene,
        ax + 16,
        ay + 38,
        `${isEn ? ach.descEn : ach.descTh}  (+${ach.rewardXp} EXP / +${ach.rewardCoins} 🪙)`,
        {
          preset: 'body',
          fontSize: '11px',
          color: unlocked ? '#243056' : '#d6e7ff',
          wrapWidth: 424,
        },
      ),
    );
  });
}
