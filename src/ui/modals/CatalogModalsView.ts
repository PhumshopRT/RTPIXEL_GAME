import Phaser from 'phaser';
import { eventBus } from '../../core/EventBus';
import { gameStore } from '../../core/GameStore';
import { getLocale } from '../../core/i18n';
import type { SpecId } from '../../core/SaveManager';
import { createThaiText } from '../../core/ThaiText';
import { truncateThaiGraphemes } from '../../core/thaiWrap';
import itemsData from '../../data/items.json';
import { achievementSystem } from '../../systems/AchievementSystem';
import { CODEX_CARDS, collectionSystem, DEPARTMENT_MENTORS, getMentorRankLabel } from '../../systems/CollectionSystem';
import { equipmentSystem, type ItemDef } from '../../systems/EquipmentSystem';
import { hotbarSystem } from '../../systems/HotbarSystem';
import {
  SECONDARY_SPEC_LEVEL,
  SPEC_UNLOCK_LEVEL,
  skillTreeSystem,
  type SkillNodeDef,
  type TreeTabId,
} from '../../systems/SkillTreeSystem';
import { createNineSlicePanel } from '../Panel9Slice';
import type { ExtendedSkillNodeDef } from '../SkillTooltipView';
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
  skillPage?: number;
  bagPage?: number;
  achPage?: number;
  achTab?: 'achievements' | 'codex';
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

const COMBAT_SKILL_ICONS: Record<string, string> = {
  'skill.combat.pulse_scan': 'icon-skill-pulse-scan',
  'skill.combat.photon_burst': 'icon-skill-photon-burst',
  'skill.combat.shield_barrier': 'icon-skill-shield-barrier',
  'skill.combat.static_field': 'icon-skill-static-field',
  'skill.combat.resonance_wave': 'icon-skill-resonance-wave',
  'skill.combat.xray_overdrive': 'icon-skill-xray-overdrive',
};

export function renderSkillTreeContent(ctx: ModalRenderContext, state: CatalogModalState): void {
  const { scene, items, mx, my, mh, makeBtn, reRender } = ctx;
  const profile = gameStore.getProfile();
  const lv = gameStore.getLevelInfo().level;
  const isEn = getLocale() === 'en';
  const allSkills = skillTreeSystem.getAllSkills();

  // Drag-and-drop state scoped to this render and cleaned up on modal destroy
  let dragState: { skillId: string; fromSlot?: number; ghost: Phaser.GameObjects.Container } | null = null;
  const slotDropZones: Array<{ slotIndex: number; x: number; y: number; w: number; h: number }> = [];

  const clearDrag = () => {
    if (dragState) {
      dragState.ghost.destroy(true);
      dragState = null;
    }
  };

  const startSkillDrag = (skillId: string, px: number, py: number, fromSlot?: number) => {
    clearDrag();
    const def = skillTreeSystem.getSkill(skillId);
    if (!def) return;
    const ghostBg = createNineSlicePanel(scene, -44, -18, 88, 36, 'gold');
    const ghostLbl = createThaiText(scene, 0, 0, truncateThaiGraphemes(isEn ? def.nameEn : def.nameTh, 7), {
      preset: 'badge',
      fontSize: '10px',
      color: '#19223d',
    }).setOrigin(0.5);
    const ghost = scene.add.container(px, py, [ghostBg, ghostLbl]).setDepth(120);
    dragState = { skillId, fromSlot, ghost };
  };

  const onDragMove = (ptr: Phaser.Input.Pointer) => {
    if (dragState?.ghost.scene) {
      dragState.ghost.setPosition(ptr.x, ptr.y);
    }
  };

  const onDragUp = (ptr: Phaser.Input.Pointer) => {
    if (!dragState) return;
    const { skillId, fromSlot } = dragState;
    clearDrag();

    const hitZone = slotDropZones.find((z) => ptr.x >= z.x && ptr.x <= z.x + z.w && ptr.y >= z.y && ptr.y <= z.y + z.h);
    if (hitZone) {
      if (fromSlot !== undefined && fromSlot !== hitZone.slotIndex) {
        const targetSkill = gameStore.getProfile().hotbarSlots[hitZone.slotIndex] ?? null;
        hotbarSystem.assignSlot(hitZone.slotIndex, skillId);
        if (targetSkill) hotbarSystem.assignSlot(fromSlot, targetSkill);
      } else {
        hotbarSystem.assignSlot(hitZone.slotIndex, skillId);
      }
      eventBus.emit('audio:play', { cue: 'step_ok' });
      reRender('skills');
    } else if (fromSlot !== undefined) {
      hotbarSystem.assignSlot(fromSlot, null);
      eventBus.emit('audio:play', { cue: 'ui_click' });
      reRender('skills');
    }
  };

  scene.input.on('pointermove', onDragMove);
  scene.input.on('pointerup', onDragUp);
  const modalAnchor = scene.add.rectangle(mx, my, 1, 1, 0, 0).setOrigin(0);
  modalAnchor.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.input.off('pointermove', onDragMove);
    scene.input.off('pointerup', onDragUp);
    clearDrag();
  });
  items.push(modalAnchor);

  // Top Branch & Specialization Tab Strip (y = my + 48..74 -> cleanly above Overview grid)
  const tabs: Array<{ id: SkillModalTab; label: string }> = [
    { id: 'overview', label: isEn ? 'Overview' : 'ภาพรวม' },
    { id: 'common', label: `${isEn ? 'Common' : 'พื้นฐาน'} (${skillTreeSystem.getAllSkillsByTree('common').length})` },
    { id: 'xray', label: `X-Ray (${skillTreeSystem.getAllSkillsByTree('xray').length})` },
    { id: 'ct', label: `CT (${skillTreeSystem.getAllSkillsByTree('ct').length})` },
    { id: 'mri', label: `MRI (${skillTreeSystem.getAllSkillsByTree('mri').length})` },
    { id: 'rt', label: `RT (${skillTreeSystem.getAllSkillsByTree('rt').length})` },
  ];
  tabs.forEach((tab, idx) => {
    makeBtn(mx + 26 + idx * 112, my + 48, 106, 26, tab.label, state.activeSkillTab === tab.id ? 'gold' : 'navy', () => {
      state.activeSkillTab = tab.id;
      state.skillPage = 0;
      const firstInTab =
        tab.id === 'overview'
          ? allSkills.find((s) => OVERVIEW_IDS.has(s.id))
          : skillTreeSystem.getAllSkillsByTree(tab.id)[0];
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
    // Dedicated Tree Tab (all 12/16 nodes paginated cleanly 6-per-page + Lv.25/Lv.75 Dual Spec Banner)
    const tabId = state.activeSkillTab;
    const allNodes = skillTreeSystem.getAllSkillsByTree(tabId);
    const PAGE_SIZE = 6;
    const totalPages = Math.max(1, Math.ceil(allNodes.length / PAGE_SIZE));
    const curPage = Math.max(0, Math.min(totalPages - 1, state.skillPage ?? 0));
    state.skillPage = curPage;
    const nodes = allNodes.slice(curPage * PAGE_SIZE, curPage * PAGE_SIZE + PAGE_SIZE);
    const isSpecTab = tabId === 'ct' || tabId === 'mri' || tabId === 'rt';

    if (isSpecTab) {
      const isPrimary = profile.specId === tabId;
      const isSecondary = profile.secondarySpecId === tabId;
      const hasThisSpec = isPrimary || isSecondary;
      const specCheck = skillTreeSystem.canChooseSpecialization(tabId as Exclude<SpecId, 'none'>);
      const specStatusTxt = hasThisSpec
        ? isEn
          ? `★ ${isPrimary ? 'Primary' : 'Secondary'} Specialization Active: ${tabId.toUpperCase()}`
          : `★ สายเฉพาะทาง${isPrimary ? 'หลัก' : 'รอง (Lv.75+)'} ที่เลือก: ${tabId.toUpperCase()}`
        : specCheck.ok
          ? isEn
            ? `Lv.${lv} Eligible (${specCheck.slot === 'secondary' ? 'Lv.75+ Secondary Spec' : 'Primary Spec'}): Click to unlock ${tabId.toUpperCase()}!`
            : `Lv.${lv} พร้อมปลดล็อกสาย${specCheck.slot === 'secondary' ? 'ที่ 2 (Lv.75+)' : 'หลัก'}: คลิกเลือก ${tabId.toUpperCase()}!`
          : specCheck.reason === 'below_lv75'
            ? isEn
              ? `Primary Spec (${profile.specId.toUpperCase()}) set · Secondary Spec opens @ Lv.${SECONDARY_SPEC_LEVEL} (Now Lv.${lv})`
              : `มีสายหลัก (${profile.specId.toUpperCase()}) แล้ว · สายที่ 2 เปิดปลดล็อกที่ Lv.${SECONDARY_SPEC_LEVEL} (ปัจจุบัน Lv.${lv})`
            : isEn
              ? `Requires Lv.${SPEC_UNLOCK_LEVEL} to choose ${tabId.toUpperCase()} Specialization (Currently Lv.${lv})`
              : `ปลดล็อกสายเฉพาะทาง ${tabId.toUpperCase()} เมื่อถึง Lv.${SPEC_UNLOCK_LEVEL} (ปัจจุบัน Lv.${lv})`;

      if (!hasThisSpec && specCheck.ok) {
        makeBtn(mx + 34, my + 84, 650, 34, specStatusTxt, 'gold', () => {
          if (skillTreeSystem.chooseSpecialization(tabId as Exclude<SpecId, 'none'>)) {
            eventBus.emit('toast:show', {
              message: isEn
                ? `Specialization unlocked: ${tabId.toUpperCase()}`
                : `เลือกสายเฉพาะทาง ${tabId.toUpperCase()} สำเร็จ!`,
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
            ? `${tabId.toUpperCase()} Tree (${allNodes.length} Nodes · Primary: ${profile.specId.toUpperCase()} · Dual: ${profile.secondarySpecId.toUpperCase()})`
            : `สายทักษะ ${tabId.toUpperCase()} (${allNodes.length} สกิล · สายหลัก: ${profile.specId.toUpperCase()} / รอง: ${profile.secondarySpecId.toUpperCase()})`,
          { preset: 'hud', fontSize: '12px', color: '#8ad8ff' },
        ),
      );
      if (tabId === 'common' && totalPages > 1) {
        const jumpLabel =
          curPage === 0
            ? isEn
              ? '⚔️ Combat Skills (6) ▶'
              : '⚔️ สกิลต่อสู้ทั้ง 6 (หน้า 2) ▶'
            : isEn
              ? '◀ Clinical Basics (P.1)'
              : '◀ สกิลคลินิก (หน้า 1)';
        makeBtn(mx + 506, my + 84, 184, 28, jumpLabel, curPage === 0 ? 'gold' : 'navy', () => {
          state.skillPage = curPage === 0 ? 1 : 0;
          const targetNode = allNodes[state.skillPage * PAGE_SIZE];
          if (targetNode) state.selectedSkillId = targetNode.id;
          reRender('skills');
        });
      }
    }

    nodes.forEach((s, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const nx = mx + 34 + col * 332;
      const ny = my + 128 + row * 116;
      const learned = profile.unlockedSkills.includes(s.id);
      const check = skillTreeSystem.canLearn(s.id, profile);
      const selected = state.selectedSkillId === s.id;

      const card = createNineSlicePanel(scene, nx, ny, 316, 102, {
        variant: learned ? 'gold' : 'navy',
        onClick: () => {
          eventBus.emit('audio:play', { cue: 'ui_click' });
          state.selectedSkillId = s.id;
          reRender('skills');
        },
      });
      if (learned && s.kind === 'active_dungeon') {
        const dragProxy = scene.add.rectangle(nx, ny, 316, 102, 0, 0).setOrigin(0).setInteractive({
          useHandCursor: true,
        });
        let downX = 0;
        let downY = 0;
        let dragging = false;
        dragProxy.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
          downX = ptr.x;
          downY = ptr.y;
          dragging = false;
        });
        dragProxy.on('pointermove', (ptr: Phaser.Input.Pointer) => {
          if (ptr.isDown && !dragging && Math.hypot(ptr.x - downX, ptr.y - downY) > 10) {
            dragging = true;
            startSkillDrag(s.id, ptr.x, ptr.y);
          }
        });
        dragProxy.on('pointerup', () => {
          if (!dragging) {
            eventBus.emit('audio:play', { cue: 'ui_click' });
            state.selectedSkillId = s.id;
            reRender('skills');
          }
        });
        items.push(card, dragProxy);
      } else {
        items.push(card);
      }
      if (selected) {
        items.push(scene.add.rectangle(nx + 158, ny + 51, 322, 108).setStrokeStyle(3, 0xffffff, 0.95));
      }

      const kindBadge =
        s.kind === 'active_dungeon' ? `⚡ ACTIVE ${Math.round((s.cooldownMs ?? 6000) / 1000)}s` : 'UX / PASSIVE';
      const iconFrame = COMBAT_SKILL_ICONS[s.id] ?? (s.icon.startsWith('icon-skill-') ? s.icon : undefined);
      const hasCombatIcon = Boolean(iconFrame && scene.textures.exists('combat-icons'));
      if (hasCombatIcon && iconFrame) {
        items.push(scene.add.image(nx + 24, ny + 22, 'combat-icons', iconFrame).setDisplaySize(24, 24));
      }
      items.push(
        createThaiText(scene, nx + (hasCombatIcon ? 42 : 14), ny + 10, isEn ? s.nameEn : s.nameTh, {
          preset: 'hud',
          fontSize: '13px',
          color: learned ? '#18223d' : '#ffdb72',
          wrapWidth: hasCombatIcon ? 260 : 288,
        }),
      );
      items.push(
        createThaiText(scene, nx + 14, ny + 34, isEn ? s.descEn : s.descTh, {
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
        createThaiText(scene, nx + 14, ny + 76, stateTag, {
          preset: 'badge',
          fontSize: '10px',
          color: learned ? '#1b4728' : check.ok ? '#8ef8b2' : '#a8bce0',
        }),
      );
    });

    if (totalPages > 1) {
      makeBtn(mx + 34, my + mh - 46, 128, 30, '◀ Prev', 'navy', () => {
        state.skillPage = Math.max(0, curPage - 1);
        reRender('skills');
      });
      makeBtn(mx + 174, my + mh - 46, 152, 30, `Page ${curPage + 1}/${totalPages} ▶`, 'navy', () => {
        state.skillPage = (curPage + 1) % totalPages;
        reRender('skills');
      });
    }
  }

  // Interactive Bottom Hotbar Loadout Strip (Drag/Drop/Swap/Clear across slots 1-6)
  const barX = mx + 340;
  const barY = my + mh - 56;
  items.push(
    createThaiText(
      scene,
      barX,
      barY - 14,
      isEn ? 'Hotbar Loadout (Drag to assign/swap, drag off to clear):' : 'แถบ Hotbar (ลากวาง/สลับช่อง หรือลากออกเพื่อล้าง):',
      {
        preset: 'caption',
        fontSize: '10px',
        color: '#9ee7ff',
      },
    ),
  );
  for (let slotIdx = 0; slotIdx < 6; slotIdx++) {
    const sx = barX + slotIdx * 58;
    const sw = 54;
    const sh = 42;
    slotDropZones.push({ slotIndex: slotIdx, x: sx, y: barY, w: sw, h: sh });
    const assignedId = profile.hotbarSlots[slotIdx];
    const assignedDef = assignedId ? skillTreeSystem.getSkill(assignedId) : undefined;
    const slotPanel = createNineSlicePanel(scene, sx, barY, sw, sh, assignedDef ? 'gold' : 'navy');
    items.push(slotPanel);
    items.push(
      createThaiText(scene, sx + 4, barY + 2, slotIdx === 5 ? 'Ult' : `${slotIdx + 1}`, {
        preset: 'badge',
        fontSize: '8px',
        color: assignedDef ? '#19223d' : '#7ea8dc',
      }),
    );
    items.push(
      createThaiText(
        scene,
        sx + sw / 2,
        barY + 24,
        assignedDef ? truncateThaiGraphemes(isEn ? assignedDef.nameEn : assignedDef.nameTh, 5) : '+',
        {
          preset: 'caption',
          fontSize: '8px',
          color: assignedDef ? '#19223d' : '#7a96c6',
        },
      ).setOrigin(0.5),
    );
    if (assignedDef) {
      const slotHit = scene.add
        .rectangle(sx, barY, sw - 14, sh, 0, 0)
        .setOrigin(0)
        .setInteractive({
          useHandCursor: true,
        });
      slotHit.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
        startSkillDrag(assignedDef.id, ptr.x, ptr.y, slotIdx);
      });
      const clearHit = scene.add
        .rectangle(sx + sw - 15, barY, 15, 16, 0, 0)
        .setOrigin(0)
        .setInteractive({
          useHandCursor: true,
        });
      clearHit.on('pointerdown', () => {
        hotbarSystem.assignSlot(slotIdx, null);
        eventBus.emit('audio:play', { cue: 'ui_click' });
        reRender('skills');
      });
      items.push(
        slotHit,
        clearHit,
        createThaiText(scene, sx + sw - 4, barY + 1, '×', {
          preset: 'badge',
          fontSize: '10px',
          color: '#7a192a',
        }).setOrigin(1, 0),
      );
    }
  }

  // Right Inspector Panel (preserves Unlock button at exact (986, 481)!)
  const ix = mx + 716;
  const iy = my + 82;
  items.push(createNineSlicePanel(scene, ix, iy, 260, mh - 112, 'navy'));

  const sel = (skillTreeSystem.getSkill(state.selectedSkillId) ?? allSkills[0]) as ExtendedSkillNodeDef;
  const selLearned = profile.unlockedSkills.includes(sel.id);
  const selCan = skillTreeSystem.canLearn(sel.id, profile);
  const selLevel = Math.max(1, skillTreeSystem.getSkillLevel(sel.id, profile));
  const selMaxLevel = skillTreeSystem.getSkillMaxLevel(sel);
  const prereqNames =
    sel.prereqs
      .map((pid) => (isEn ? skillTreeSystem.getSkill(pid)?.nameEn : skillTreeSystem.getSkill(pid)?.nameTh) ?? pid)
      .join(', ') || (isEn ? 'None (Tier 1)' : 'ไม่มี (ทักษะขั้นต้น)');

  items.push(
    createThaiText(
      scene,
      ix + 18,
      iy + 16,
      selLearned && sel.kind === 'active_dungeon'
        ? `${isEn ? sel.nameEn : sel.nameTh} (Lv.${selLevel}/${selMaxLevel})`
        : isEn
          ? sel.nameEn
          : sel.nameTh,
      {
        preset: 'hud',
        fontSize: '13px',
        color: '#ffdb72',
        wrapWidth: 224,
      },
    ),
  );
  const realityLine = (isEn ? sel.realityEn : sel.realityTh) ?? '';
  const curScale = skillTreeSystem.getSkillRankScaling(sel.id, selLevel);
  const nextScale = selLevel < selMaxLevel ? skillTreeSystem.getSkillRankScaling(sel.id, selLevel + 1) : null;
  const rankPreviewLine =
    selLearned && sel.kind === 'active_dungeon' && nextScale
      ? isEn
        ? `\n• Rank: ${Math.round(curScale.damageMult * 100)}% → ${Math.round(nextScale.damageMult * 100)}% DMG | CD ×${nextScale.cooldownMult.toFixed(2)}`
        : `\n• อัปขั้น: พลัง ${Math.round(curScale.damageMult * 100)}% → ${Math.round(nextScale.damageMult * 100)}% | CD ×${nextScale.cooldownMult.toFixed(2)}`
      : '';
  items.push(
    createThaiText(
      scene,
      ix + 18,
      iy + 54,
      isEn
        ? `${sel.descEn}\n\n• Tier ${sel.tier} · Cost: ${sel.cost} SP\n• Prereq: ${prereqNames}\n• Spec: ${(sel.specRequired ?? 'none').toUpperCase()}${rankPreviewLine}${realityLine ? `\n• ${realityLine}` : ''}\n\nNote (SIM): Skills aid UX/dungeons only; never alter physics.`
        : `${sel.descTh}\n\n• Tier ${sel.tier} · ใช้ ${sel.cost} SP\n• เงื่อนไข: ${prereqNames}\n• สาย: ${(sel.specRequired ?? 'none').toUpperCase()}${rankPreviewLine}${realityLine ? `\n• ${realityLine}` : ''}\n\nหมายเหตุ (SIM): ทักษะไม่แก้กฎฟิสิกส์มาตรฐาน`,
      { preset: 'body', fontSize: '11px', color: '#e5f1ff', wrapWidth: 224, lineSpacing: 3 },
    ),
  );

  let hasUpgradeBtn = false;
  if (selLearned) {
    items.push(
      createThaiText(scene, ix + 130, iy + 262, isEn ? '✔ LEARNED' : '✔ ปลดล็อกใช้งานแล้ว', {
        preset: 'hud',
        fontSize: '12px',
        color: '#52eb94',
      }).setOrigin(0.5),
    );
    if (sel.kind === 'active_dungeon') {
      items.push(
        createThaiText(scene, ix + 130, iy + 282, isEn ? 'Assign Active Hotbar Slot:' : 'ใส่ช่อง Hotbar (Key 1–6):', {
          preset: 'caption',
          fontSize: '11px',
          color: '#ffdb72',
        }).setOrigin(0.5),
      );
      for (let slotIdx = 0; slotIdx < 6; slotIdx++) {
        const assigned = profile.hotbarSlots[slotIdx] === sel.id;
        makeBtn(ix + 16 + slotIdx * 38, iy + 298, 34, 28, `${slotIdx + 1}`, assigned ? 'gold' : 'navy', () => {
          hotbarSystem.assignSlot(slotIdx, assigned ? null : sel.id);
          reRender('skills');
        });
      }

      // M3 Skill Rank Upgrade UI (Lv.2-5 / Ult Lv.2-3) wired directly to SkillTreeSystem
      const nextLv = selLevel + 1;
      const costRow = skillTreeSystem.getUpgradeCost(sel, nextLv);
      if (selLevel < selMaxLevel && costRow) {
        hasUpgradeBtn = true;
        const upgCheck = skillTreeSystem.canUpgradeSkill(sel.id, profile);
        const missingCoins = profile.coins < costRow.coins;
        const missingMat = costRow.mats.find((m) => (profile.inventory[m.id] ?? 0) < m.qty);
        const canUpgrade = upgCheck.ok;
        const matTxt = costRow.mats
          .map((m) => {
            const it = equipmentSystem.getItem(m.id);
            const nm = isEn ? (it?.nameEn ?? m.id) : (it?.nameTh ?? m.id);
            return `${m.qty}×${nm.split(' ')[0]}`;
          })
          .join(' ');
        const btnLabel = canUpgrade
          ? isEn
            ? `▲ Upgrade Lv.${selLevel}→${nextLv} (${costRow.coins}G)`
            : `▲ อัปเกรด Lv.${selLevel}→${nextLv} (${costRow.coins}G)`
          : isEn
            ? `Lv.${nextLv}: ${costRow.coins}G + ${matTxt}`
            : `Lv.${nextLv}: ${costRow.coins}G + ${matTxt}`;

        makeBtn(
          ix + 24,
          iy + 334,
          212,
          44,
          btnLabel,
          canUpgrade ? 'gold' : 'navy',
          () => {
            if (canUpgrade && skillTreeSystem.upgradeSkill(sel.id)) {
              eventBus.emit('toast:show', {
                message: isEn ? `Upgraded to Lv.${nextLv}!` : `อัปเกรดสกิลเป็น Lv.${nextLv} สำเร็จ!`,
                tone: 'success',
              });
              reRender('skills');
            } else {
              const matDef = missingMat ? equipmentSystem.getItem(missingMat.id) : undefined;
              const matName = matDef ? (isEn ? matDef.nameEn : matDef.nameTh) : (missingMat?.id ?? '');
              const reason = missingCoins
                ? isEn
                  ? `Need ${costRow.coins} Coins`
                  : `เหรียญไม่พอ (ต้องการ ${costRow.coins} G)`
                : missingMat
                  ? isEn
                    ? `Need ${missingMat.qty}× ${matName}`
                    : `วัตถุดิบไม่พอ (${matName} ×${missingMat.qty})`
                  : isEn
                    ? 'Cannot upgrade skill right now'
                    : 'ยังไม่สามารถอัปเกรดสกิลได้';
              eventBus.emit('audio:play', { cue: 'error' });
              eventBus.emit('toast:show', { message: reason, tone: 'warning' });
            }
          },
          canUpgrade ? '#19223d' : '#ff96a3',
        );
      } else if (selLevel >= selMaxLevel) {
        items.push(
          createThaiText(scene, ix + 130, iy + 344, isEn ? '★ MAX RANK' : '★ ระดับสูงสุดแล้ว', {
            preset: 'badge',
            fontSize: '11px',
            color: '#ffd447',
          }).setOrigin(0.5),
        );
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
      iy + (hasUpgradeBtn ? 390 : 372),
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
    const assignedUtility = profile.hotbarSlots[6] === active.id;
    makeBtn(
      mx + 654,
      my + 464,
      296,
      40,
      assignedUtility
        ? isEn
          ? '✔ Equipped in Utility Slot (Q)'
          : '✔ ติดตั้งในช่อง Utility (Q) แล้ว'
        : isEn
          ? '⚡ Assign to Utility Slot (Q)'
          : '⚡ ใส่ช่อง Utility ดันเจี้ยน (Q)',
      assignedUtility ? 'gold' : 'navy',
      () => {
        hotbarSystem.assignSlot(6, assignedUtility ? null : active.id);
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

export function renderAchievementContent(ctx: ModalRenderContext, state?: CatalogModalState): void {
  const { scene, items, mx, my, mh, makeBtn, reRender } = ctx;
  const isEn = getLocale() === 'en';
  const profile = gameStore.getProfile();
  const activeTab = state?.achTab ?? 'achievements';
  const all = achievementSystem.getAll();
  const unlockedAchCount = all.filter((a) => achievementSystem.isUnlocked(a.id)).length;
  const codexCount = collectionSystem.getCollectedCount(profile);

  makeBtn(
    mx + 28,
    my + 48,
    290,
    28,
    isEn ? `🏆 Achievements (${unlockedAchCount}/${all.length})` : `🏆 ความสำเร็จ (${unlockedAchCount}/${all.length})`,
    activeTab === 'achievements' ? 'gold' : 'navy',
    () => {
      if (state) state.achTab = 'achievements';
      reRender('achievement');
    },
  );
  makeBtn(
    mx + 332,
    my + 48,
    360,
    28,
    isEn ? `◈ Boss Codex (${codexCount}/5) & Mentors` : `◈ การ์ดบอส Codex (${codexCount}/5) & มิตรภาพแผนก`,
    activeTab === 'codex' ? 'gold' : 'navy',
    () => {
      if (state) state.achTab = 'codex';
      reRender('achievement');
    },
  );

  if (activeTab === 'codex') {
    // Left Column: 5 Boss Codex Cards
    items.push(createNineSlicePanel(scene, mx + 26, my + 86, 466, mh - 114, 'navy'));
    items.push(
      createThaiText(
        scene,
        mx + 42,
        my + 96,
        isEn ? `Boss Codex Cards (${codexCount}/5 Collected)` : `สมุดสะสมการ์ดบอส 5 แผนก (${codexCount}/5 ใบ)`,
        { preset: 'hud', fontSize: '13px', color: '#ffdb72' },
      ),
    );
    CODEX_CARDS.forEach((card, idx) => {
      const cy = my + 124 + idx * 84;
      const owned = collectionSystem.hasCard(card.itemId, profile);
      items.push(createNineSlicePanel(scene, mx + 38, cy, 442, 76, owned ? 'gold' : 'navy'));
      items.push(
        createThaiText(
          scene,
          mx + 52,
          cy + 10,
          `${owned ? '★ [✔] ' : '🔒 [  ] '}${isEn ? card.titleEn : card.titleTh}`,
          {
            preset: 'hud',
            fontSize: '12px',
            color: owned ? '#19223d' : '#ffdb72',
            wrapWidth: 414,
          },
        ),
      );
      items.push(
        createThaiText(scene, mx + 52, cy + 32, isEn ? card.loreEn : card.loreTh, {
          preset: 'body',
          fontSize: '10px',
          color: owned ? '#243056' : '#cfe2ff',
          wrapWidth: 414,
          lineSpacing: 3,
        }),
      );
    });

    // Right Column: Department Mentorship Reputation
    items.push(createNineSlicePanel(scene, mx + 508, my + 86, 466, mh - 114, 'navy'));
    items.push(
      createThaiText(
        scene,
        mx + 524,
        my + 96,
        isEn ? 'Department Mentorship Reputation' : 'ความสัมพันธ์และชื่อเสียงประจำแผนก',
        { preset: 'hud', fontSize: '13px', color: '#8ef8c8' },
      ),
    );
    DEPARTMENT_MENTORS.forEach((mentor, idx) => {
      const ry = my + 124 + idx * 105;
      const rep = collectionSystem.getRep(mentor.id, profile);
      const rankLbl = getMentorRankLabel(rep, isEn);
      items.push(createNineSlicePanel(scene, mx + 520, ry, 442, 96, 'navy'));
      items.push(
        createThaiText(scene, mx + 534, ry + 10, `${isEn ? mentor.nameEn : mentor.nameTh}  (${rep}/100)`, {
          preset: 'hud',
          fontSize: '12px',
          color: '#ffdb72',
        }),
      );
      items.push(
        createThaiText(scene, mx + 534, ry + 30, `${isEn ? mentor.deptEn : mentor.deptTh} · ${rankLbl}`, {
          preset: 'caption',
          fontSize: '10px',
          color: '#8ad8ff',
          wrapWidth: 414,
        }),
      );
      items.push(
        scene.add
          .rectangle(mx + 534, ry + 54, 412, 10, 0x0d1630)
          .setOrigin(0, 0.5)
          .setStrokeStyle(1, 0x4c78c8),
      );
      items.push(
        scene.add.rectangle(mx + 536, ry + 54, Math.max(4, Math.round(4.08 * rep)), 6, 0x52eb94).setOrigin(0, 0.5),
      );
      items.push(
        createThaiText(scene, mx + 534, ry + 66, isEn ? mentor.perkEn : mentor.perkTh, {
          preset: 'body',
          fontSize: '10px',
          color: '#dcebff',
          wrapWidth: 414,
        }),
      );
    });
    return;
  }

  const PAGE_SIZE = 8;
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const curPage = Math.max(0, Math.min(totalPages - 1, state?.achPage ?? 0));
  if (state) state.achPage = curPage;
  const pageAch = all.slice(curPage * PAGE_SIZE, curPage * PAGE_SIZE + PAGE_SIZE);

  pageAch.forEach((ach, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const ax = mx + 32 + col * 474;
    const ay = my + 88 + row * 106;
    const unlocked = achievementSystem.isUnlocked(ach.id);
    items.push(createNineSlicePanel(scene, ax, ay, 458, 94, unlocked ? 'gold' : 'navy'));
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
        ay + 40,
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

  if (totalPages > 1) {
    makeBtn(mx + 32, my + mh - 46, 128, 30, '◀ Prev', 'navy', () => {
      if (state) state.achPage = Math.max(0, curPage - 1);
      reRender('achievement');
    });
    makeBtn(mx + 174, my + mh - 46, 152, 30, `Page ${curPage + 1}/${totalPages} ▶`, 'navy', () => {
      if (state) state.achPage = (curPage + 1) % totalPages;
      reRender('achievement');
    });
  }
}
