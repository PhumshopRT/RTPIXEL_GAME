import { gameStore } from '../../core/GameStore';
import { getLocale } from '../../core/i18n';
import { createThaiText } from '../../core/ThaiText';
import { questSystem } from '../../systems/QuestSystem';
import { shopSystem } from '../../systems/ShopSystem';
import { zoneSystem } from '../../systems/ZoneSystem';
import { createNineSlicePanel } from '../Panel9Slice';
import type { ModalRenderContext } from './ModalShared';

export interface AtlasModalState {
  selectedZoneId: string;
}

/** Maps canonical atlasPos (x: 86..334, y: 92..318) cleanly into the 594x484 atlas canvas. */
function projectNodePos(pos: { x: number; y: number }, canvasX: number, canvasY: number): { nx: number; ny: number } {
  const normX = (pos.x - 86) / (334 - 86);
  const normY = (pos.y - 92) / (318 - 92);
  return {
    nx: Math.round(canvasX + 68 + normX * 452),
    ny: Math.round(canvasY + 72 + normY * 340),
  };
}

/** Interactive 13-Zone Hospital Atlas & Porter Fast-Travel Matrix (Key M / Minimap). */
export function renderWorldAtlasContent(ctx: ModalRenderContext, state: AtlasModalState): void {
  const { scene, items, mx, my, makeBtn, reRender, closeAll } = ctx;
  const profile = gameStore.getProfile();
  const lv = gameStore.getLevelInfo().level;
  const isEn = getLocale() === 'en';
  const zones = zoneSystem.getAllZones();

  if (!zoneSystem.getZone(state.selectedZoneId)) {
    state.selectedZoneId = profile.currentZone || 'hospital';
  }
  const activeZone = zoneSystem.getZone(state.selectedZoneId) ?? zones[0];

  const cx = mx + 24;
  const cy = my + 62;
  const cw = 594;
  const ch = 486;

  // Left Interactive Topology Canvas
  items.push(createNineSlicePanel(scene, cx, cy, cw, ch, 'navy'));
  const unlockedZonesCount = zones.filter((z) => zoneSystem.canEnterZone(z.id, profile).ok).length;
  items.push(
    createThaiText(
      scene,
      cx + 16,
      cy + 12,
      isEn
        ? `Hospital Atlas (${unlockedZonesCount}/${zones.length} Zones Accessible · Lv.${lv})`
        : `โครงข่ายแผนกรังสีฯ (พร้อมเข้า ${unlockedZonesCount}/${zones.length} โซน · Lv.${lv})`,
      { preset: 'caption', fontSize: '12px', color: '#9ee7ff' },
    ),
  );

  // Subtle backdrop divider between Future P6 wings (top row) and Early Hospital Wing
  const gfx = scene.add.graphics();
  items.push(gfx);
  gfx.fillStyle(0x0b1634, 0.72).fillRoundedRect(cx + 14, cy + 36, cw - 28, 76, 8);
  gfx.lineStyle(1, 0x3b5898, 0.7).strokeRoundedRect(cx + 14, cy + 36, cw - 28, 76, 8);
  gfx.lineStyle(2, 0x3d6cb8, 0.75);

  const posCache = new Map<string, { nx: number; ny: number }>();
  for (const z of zones) {
    posCache.set(z.id, projectNodePos(z.atlasPos, cx, cy));
  }

  // Draw bi-directional zone links cleanly behind buttons
  const drawnPairs = new Set<string>();
  for (const z of zones) {
    const a = posCache.get(z.id)!;
    for (const targetId of z.connections) {
      const b = posCache.get(targetId);
      if (!b) continue;
      const edgeKey = [z.id, targetId].sort().join('::');
      if (drawnPairs.has(edgeKey)) continue;
      drawnPairs.add(edgeKey);
      const tgt = zoneSystem.getZone(targetId);
      const isFutureEdge = z.tier === 'future' || tgt?.tier === 'future';
      gfx.lineStyle(isFutureEdge ? 1.5 : 2.5, isFutureEdge ? 0x3b4d7c : 0x5ab2ff, isFutureEdge ? 0.55 : 0.85);
      gfx.beginPath();
      gfx.moveTo(a.nx, a.ny);
      gfx.lineTo(b.nx, b.ny);
      gfx.strokePath();
    }
  }

  // Quest active target hint highlight driven dynamically from active Quest targetZone
  const allQuests = questSystem.getAllQuests();

  // Render interactive nodes
  for (const z of zones) {
    const { nx, ny } = posCache.get(z.id)!;
    const isCurrent = profile.currentZone === z.id;
    const isSel = activeZone.id === z.id;
    const check = zoneSystem.canEnterZone(z.id, profile);
    const porterOk = zoneSystem.isPorterUnlocked(z.id, profile);
    const hasQuestPin = allQuests.some((q) => {
      const st = questSystem.getState(q.id);
      return q.targetZone === z.id && (st === 'available' || st === 'active' || st === 'ready_to_turn_in');
    });

    const bw = z.tier === 'future' ? 98 : 114;
    const bh = z.tier === 'future' ? 38 : 44;
    const tagPrefix = isCurrent ? '★ ' : !check.ok ? '🔒 ' : porterOk ? '✦ ' : '';
    const shortCompact = z.short === 'Plaza/Lobby' ? 'Plaza' : z.short.replace(' Wing', '').replace(' Suite', '');
    const nodeLbl = `${tagPrefix}${shortCompact}${hasQuestPin ? ' [!]' : ''}`;
    const variant: 'navy' | 'gold' = isSel ? 'gold' : 'navy';
    const textColor = isSel ? '#19223d' : check.ok ? (isCurrent ? '#6ef7ff' : '#edf5ff') : '#7d90b8';

    makeBtn(
      nx - bw / 2,
      ny - bh / 2,
      bw,
      bh,
      nodeLbl,
      variant,
      () => {
        state.selectedZoneId = z.id;
        reRender('map');
      },
      textColor,
    );
  }

  // Bottom Legend inside left canvas
  items.push(
    createThaiText(
      scene,
      cx + 22,
      cy + ch - 30,
      isEn
        ? '★ Current Zone   ✦ Porter Unlocked (Free Warp)   [!] Active Quest   🔒 Lv / P6 Wing'
        : '★ อยู่ปัจจุบัน   ✦ ปลดล็อก Porter (วาร์ปฟรี 0 G)   [!] เควสต์รออยู่   🔒 ยังไม่เปิด',
      { preset: 'caption', fontSize: '11px', color: '#cfe3ff' },
    ),
  );

  // Right Zone Inspector + Direct Porter Fast Travel Panel
  const rx = mx + 634;
  const ry = my + 62;
  const rw = 342;
  const rh = 486;
  items.push(createNineSlicePanel(scene, rx, ry, rw, rh, 'navy'));

  const enterCheck = zoneSystem.canEnterZone(activeZone.id, profile);
  const visited = profile.visitedZones.includes(activeZone.id);
  const porterUnlocked = zoneSystem.isPorterUnlocked(activeZone.id, profile);
  const shopsHere = shopSystem.getShopsInZone(activeZone.id);
  const connectedNames = activeZone.connections.map((cid) => zoneSystem.getZone(cid)?.short ?? cid).join(' · ');

  items.push(
    createThaiText(scene, rx + 18, ry + 18, isEn ? activeZone.nameEn : activeZone.nameTh, {
      preset: 'heading',
      fontSize: '15px',
      color: '#ffdb72',
      wrapWidth: rw - 36,
    }),
  );

  const badgeText =
    activeZone.tier === 'future'
      ? isEn
        ? `Endgame Modality Wing · Req Lv.${activeZone.minLevel} · Your Lv.${lv} · ${visited ? 'Explored' : 'Unvisited'}`
        : `แผนกเฉพาะทางระดับสูง · แนะนำ Lv.${activeZone.minLevel} (คุณ Lv.${lv}) · ${visited ? 'สำรวจแล้ว' : 'ยังไม่เคยเข้า'}`
      : isEn
        ? `Tier: Early Hospital · Req Lv.${activeZone.minLevel} · Your Lv.${lv}`
        : `โซนโรงพยาบาลระยะต้น · แนะนำ Lv.${activeZone.minLevel} · สถานะ: ${visited ? 'สำรวจแล้ว' : 'ยังไม่เคยเข้า'}`;

  items.push(
    createThaiText(scene, rx + 18, ry + 70, badgeText, {
      preset: 'caption',
      fontSize: '11px',
      color: enterCheck.ok ? '#7af5b5' : '#ff9ca8',
      wrapWidth: rw - 36,
    }),
  );

  const shopListStr =
    shopsHere.length > 0
      ? shopsHere.map((s) => (isEn ? s.nameEn : s.nameTh)).join('\n  • ')
      : isEn
        ? 'None in this zone'
        : 'ไม่มีร้านค้าในโซนนี้';

  const detailsStr = isEn
    ? `Porter Network: ${porterUnlocked ? '✔ Unlocked (Free 0 G)' : 'Walk in once to register'}\nLinks: ${connectedNames}\n\nKey Stations & NPCs:\n  • ${activeZone.npcs.join('\n  • ')}\n\nSpecialty Shops:\n  • ${shopListStr}`
    : `เครือข่าย Porter: ${porterUnlocked ? '✔ ลงทะเบียนแล้ว (วาร์ปฟรี 0 G)' : 'เดินเข้าแผนกเพื่อเชื่อมต่อ'}\nทางเชื่อมเดินถึง: ${connectedNames}\n\nจุดบริการและ NPC สำคัญ:\n  • ${activeZone.npcs.join('\n  • ')}\n\nร้านค้าประจำโซน:\n  • ${shopListStr}`;

  items.push(
    createThaiText(scene, rx + 18, ry + 104, detailsStr, {
      preset: 'body',
      fontSize: '12px',
      color: '#e6f1ff',
      wrapWidth: rw - 36,
      lineSpacing: 4,
    }),
  );

  // Action Footer
  const canWarpNow = enterCheck.ok && !(profile.currentZone === activeZone.id && activeZone.scene !== 'XRayRoomScene');
  if (!enterCheck.ok) {
    makeBtn(
      rx + 22,
      ry + rh - 64,
      rw - 44,
      46,
      isEn ? `🔒 Locked (${activeZone.mode})` : `🔒 ยังไม่เปิด (${activeZone.mode})`,
      'navy',
      () => undefined,
      '#9cb0d8',
    );
  } else if (profile.currentZone === activeZone.id && activeZone.scene !== 'XRayRoomScene') {
    makeBtn(
      rx + 22,
      ry + rh - 64,
      rw - 44,
      46,
      isEn ? '★ Currently Exploring Here (Resume)' : '★ คุณกำลังอยู่ในโซนนี้ (ปิดแผนที่)',
      'gold',
      () => closeAll(),
    );
  } else if (canWarpNow) {
    makeBtn(
      rx + 22,
      ry + rh - 64,
      rw - 44,
      46,
      isEn ? `✦ Fast Travel to ${activeZone.short} (0 G)` : `✦ วาร์ปด่วนไป ${activeZone.short} (Porter · 0 G)`,
      'gold',
      () => {
        closeAll();
        zoneSystem.fastTravel(activeZone.id);
      },
    );
  }
}
