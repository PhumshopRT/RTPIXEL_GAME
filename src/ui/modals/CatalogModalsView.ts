import { eventBus } from '../../core/EventBus';
import { gameStore } from '../../core/GameStore';
import { getLocale } from '../../core/i18n';
import { createThaiText } from '../../core/ThaiText';
import itemsData from '../../data/items.json';
import { achievementSystem } from '../../systems/AchievementSystem';
import { skillTreeSystem, type SkillNodeDef } from '../../systems/SkillTreeSystem';
import { createNineSlicePanel } from '../Panel9Slice';
import type { ModalRenderContext } from './ModalShared';

interface ItemDef {
  id: string;
  nameTh: string;
  nameEn: string;
  category: string;
  descriptionTh: string;
  descriptionEn: string;
  iconKey: string;
}

const ITEMS = itemsData as ItemDef[];

const BRANCH_META: Array<{ id: SkillNodeDef['branch']; labelTh: string; labelEn: string }> = [
  { id: 'patient_care', labelTh: 'การดูแลผู้ป่วย', labelEn: 'Patient Care' },
  { id: 'positioning', labelTh: 'จัดท่าทางรังสี', labelEn: 'Positioning' },
  { id: 'exposure_physics', labelTh: 'ฟิสิกส์การถ่ายภาพ', labelEn: 'Exposure Physics' },
  { id: 'radiation_protection', labelTh: 'ป้องกันรังสี ALARA', labelEn: 'Protection & ALARA' },
];

export interface CatalogModalState {
  selectedSkillId: string;
  selectedItemId: string;
}

export function renderSkillTreeContent(ctx: ModalRenderContext, state: CatalogModalState): void {
  const { scene, items, mx, my, mh, makeBtn, reRender } = ctx;
  const profile = gameStore.getProfile();
  const isEn = getLocale() === 'en';
  const allSkills = skillTreeSystem.getAllSkills();

  const lineG = scene.add.graphics();
  items.push(lineG);

  const posOf = (s: SkillNodeDef) => {
    const colIdx = BRANCH_META.findIndex((b) => b.id === s.branch);
    return { nx: mx + 52 + colIdx * 164, ny: my + 118 + (s.tier - 1) * 84 };
  };

  for (const s of allSkills) {
    const { nx, ny } = posOf(s);
    for (const preId of s.prereqs) {
      const pre = skillTreeSystem.getSkill(preId);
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
      createThaiText(scene, mx + 52 + idx * 164 + 66, my + 82, isEn ? b.labelEn : b.labelTh, {
        preset: 'hud',
        fontSize: '12px',
        color: '#7dd7ff',
        align: 'center',
      }).setOrigin(0.5),
    );
  });

  for (const s of allSkills) {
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

    const tag = learned ? '✔' : check.ok ? `${s.cost} SP` : `T${s.tier}`;
    const col = learned ? '#18223d' : check.ok ? '#8ef8b2' : '#94abd1';
    items.push(
      createThaiText(scene, nx + 66, ny + 18, isEn ? s.nameEn : s.nameTh, {
        preset: 'caption',
        fontSize: '11px',
        color: learned ? '#18223d' : '#eef5ff',
        wrapWidth: 120,
        align: 'center',
      }).setOrigin(0.5),
    );
    items.push(
      createThaiText(scene, nx + 66, ny + 40, tag, { preset: 'badge', fontSize: '10px', color: col }).setOrigin(0.5),
    );
  }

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
      fontSize: '15px',
      color: '#ffdb72',
      wrapWidth: 224,
    }),
  );
  items.push(
    createThaiText(
      scene,
      ix + 18,
      iy + 64,
      isEn
        ? `${sel.descEn}\n\n• Tier ${sel.tier} · Cost: ${sel.cost} SP\n• Prereq: ${prereqNames}\n\nNote (SIM): Skills provide UX guides only without altering physics truth.`
        : `${sel.descTh}\n\n• Tier ${sel.tier} · Cost: ${sel.cost} SP\n• เงื่อนไขก่อนหน้า: ${prereqNames}\n\nหมายเหตุ (SIM): ทักษะช่วยอำนวยความสะดวกและวิเคราะห์ผล ไม่เปลี่ยนกฎฟิสิกส์มาตรฐาน`,
      { preset: 'body', fontSize: '12px', color: '#e5f1ff', wrapWidth: 224, lineSpacing: 4 },
    ),
  );

  if (selLearned) {
    items.push(
      createThaiText(scene, ix + 130, iy + 324, isEn ? '✔ LEARNED' : '✔ ปลดล็อกใช้งานแล้ว', {
        preset: 'hud',
        fontSize: '14px',
        color: '#52eb94',
      }).setOrigin(0.5),
    );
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
        : isEn
          ? `Need ${sel.cost} SP (Earn EXP via X-Ray)`
          : `ต้องการ ${sel.cost} SP (เก็บจากเลเวลอัป)`;
    items.push(
      createThaiText(scene, ix + 130, iy + 324, msg, {
        preset: 'caption',
        fontSize: '12px',
        color: '#ff96a3',
        wrapWidth: 220,
        align: 'center',
      }).setOrigin(0.5),
    );
  }

  if (profile.unlockedSkills.length > 0) {
    makeBtn(
      ix + 24,
      iy + 372,
      212,
      46,
      isEn ? 'Respec All (100 Coins)' : 'รีเซ็ตสกิลทั้งหมด (100 เหรียญ)',
      'navy',
      () => {
        if (skillTreeSystem.respecSkills(100)) {
          eventBus.emit('toast:show', { message: isEn ? 'Skills refunded!' : 'คืนแต้ม SP ทั้งหมดแล้ว!' });
          reRender('skills');
        } else {
          eventBus.emit('toast:show', { message: isEn ? 'Need 100 Coins!' : 'เหรียญไม่พอ 100 เหรียญ' });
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

  if (ownedIds.length === 0) {
    items.push(
      createThaiText(scene, mx + 36, my + 110, isEn ? 'Bag is empty.' : 'ยังไม่มีไอเทมในกระเป๋า', {
        preset: 'body',
        fontSize: '14px',
      }),
    );
    return;
  }

  ownedIds.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = mx + 34 + col * 290;
    const by = my + 84 + row * 72;
    const qty = profile.inventory[item.id] ?? 0;
    const sel = item.id === state.selectedItemId;
    makeBtn(bx, by, 274, 58, `${isEn ? item.nameEn : item.nameTh}  ×${qty}`, sel ? 'gold' : 'navy', () => {
      state.selectedItemId = item.id;
      reRender('bag');
    });
  });

  const active = ITEMS.find((i) => i.id === state.selectedItemId) ?? ownedIds[0];
  items.push(createNineSlicePanel(scene, mx + 634, my + 84, 336, mh - 120, 'navy'));
  items.push(
    createThaiText(scene, mx + 654, my + 106, isEn ? active.nameEn : active.nameTh, {
      preset: 'hud',
      fontSize: '16px',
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
        ? `Category: ${active.category.toUpperCase()}\nQuantity: ${profile.inventory[active.id] ?? 0}\n\n${active.descriptionEn}`
        : `ประเภท: ${active.category.toUpperCase()}\nจำนวนในกระเป๋า: ${profile.inventory[active.id] ?? 0}\n\n${active.descriptionTh}`,
      { preset: 'body', fontSize: '13px', color: '#e6f1ff', wrapWidth: 296, lineSpacing: 6 },
    ),
  );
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
