import Phaser from 'phaser';
import { eventBus } from '../../core/EventBus';
import { gameStore } from '../../core/GameStore';
import { getLocale, t } from '../../core/i18n';
import { createThaiText } from '../../core/ThaiText';
import { dungeonSystem } from '../../systems/DungeonSystem';
import { fellowSystem } from '../../systems/FellowSystem';
import { multiplayerClient } from '../../systems/MultiplayerClient';
import { pdpaSafetySystem } from '../../systems/PdpaSafetySystem';
import { createNineSlicePanel } from '../Panel9Slice';
import { makeModalButton } from './ModalShared';

export type PartyModalTab = 'fellows' | 'channels' | 'pdpa';

/**
 * Floating 1000x576 Phase 4-5 Hub Modal (`KeyP` / Guild Hall Party Board):
 * - Tab 1: AI Clinical Fellows (1-3 Squad) + Async Lobby Ghosts + Scatter Crypt Launch
 * - Tab 2: Sharded SG Channels + 16 Clinical Quick-Chat Presets + Filtered Party Chat (`ม.26`)
 * - Tab 3: Thai PDPA Age Gate (`ม.20`) + Zero-PHI Consent + Save v8 Cloud Snapshot
 */
export class FellowPartyModalView {
  private readonly scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private activeTab: PartyModalTab = 'fellows';
  private selectedDungeonId = 'dungeon.scatter_crypt';
  private selectedDifficulty: 'normal' | 'advanced' = 'normal';
  private quickChatPage = 0;
  private lastStatusBanner = '';
  private readonly onCloseCallback: () => void;

  constructor(scene: Phaser.Scene, onClose: () => void) {
    this.scene = scene;
    this.onCloseCallback = onClose;
  }

  isOpen(): boolean {
    return Boolean(this.container);
  }

  open(tab: PartyModalTab = 'fellows'): void {
    this.activeTab = tab;
    this.lastStatusBanner = '';
    void multiplayerClient.ensureConnected();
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
    const isEn = getLocale() === 'en';

    const shade = this.scene.add.rectangle(640, 360, 1280, 720, 0x060c20, 0.78).setInteractive();
    shade.on('pointerdown', () => this.onCloseCallback());
    items.push(shade);

    const mx = 140;
    const my = 74;
    const mw = 1000;
    const mh = 576;
    const shield = this.scene.add.rectangle(mx, my, mw, mh, 0, 0).setOrigin(0).setInteractive();
    items.push(shield, createNineSlicePanel(this.scene, mx, my, mw, mh, 'navy'));

    items.push(
      createThaiText(
        this.scene,
        mx + 26,
        my + 16,
        isEn
          ? 'AI Fellows · SG Multiplayer Channels · PDPA Shield (Key P)'
          : 'สหาย AI · ช่องออนไลน์ (SG) · ศูนย์ความปลอดภัย PDPA (Key P)',
        { preset: 'heading', fontSize: '17px', color: '#ffdb72' },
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

    // Top 3 Mode Tabs cleanly aligned at my + 52 (y=126)
    const tabs: Array<{ id: PartyModalTab; label: string }> = [
      { id: 'fellows', label: isEn ? '★ AI Fellows & Crypt' : '★ AI Fellows & ดันเจี้ยน' },
      { id: 'channels', label: isEn ? '◈ Channels & Quick-Chat' : '◈ แชนแนล & Quick-Chat' },
      { id: 'pdpa', label: isEn ? '✦ PDPA & Cloud Sync v8' : '✦ PDPA & คลาวด์เซฟ v8' },
    ];
    tabs.forEach((tb, idx) => {
      makeBtn(mx + 26 + idx * 286, my + 52, 276, 30, tb.label, this.activeTab === tb.id ? 'gold' : 'navy', () => {
        this.activeTab = tb.id;
        this.lastStatusBanner = '';
        this.render();
      });
    });

    if (this.activeTab === 'fellows') {
      this.renderFellowsTab(items, mx, my, mw, mh, makeBtn, isEn);
    } else if (this.activeTab === 'channels') {
      this.renderChannelsTab(items, mx, my, mw, mh, makeBtn, isEn);
    } else {
      this.renderPdpaTab(items, mx, my, mw, mh, makeBtn, isEn);
    }

    this.container = this.scene.add.container(0, 0, items).setDepth(84);
  }

  private renderFellowsTab(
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
    const fellows = fellowSystem.getAllFellows();
    const activeSet = new Set(fellowSystem.getActiveFellows().map((f) => f.id));
    const ghosts = fellowSystem.getLobbyGhosts();
    const pity = dungeonSystem.getPityState('dungeon.scatter_crypt');

    fellows.forEach((f, idx) => {
      const fy = my + 102 + idx * 116;
      const picked = activeSet.has(f.id);
      items.push(createNineSlicePanel(this.scene, mx + 26, fy, 540, 104, picked ? 'gold' : 'navy'));
      items.push(
        createThaiText(
          this.scene,
          mx + 44,
          fy + 12,
          `${picked ? '★ ' : ''}${isEn ? f.nameEn : f.nameTh}  ·  ${isEn ? f.skillNameEn : f.skillNameTh}`,
          { preset: 'hud', fontSize: '13px', color: picked ? '#19223d' : '#ffdb72', wrapWidth: 364 },
        ),
      );
      items.push(
        createThaiText(this.scene, mx + 44, fy + 50, isEn ? f.descEn : f.descTh, {
          preset: 'body',
          fontSize: '11px',
          color: picked ? '#243056' : '#dcebff',
          wrapWidth: 364,
        }),
      );
      makeBtn(
        mx + 422,
        fy + 30,
        128,
        44,
        picked ? (isEn ? '✔ Active' : '✔ ร่วมทีมอยู่') : isEn ? '+ Recruit' : '+ เพิ่มเข้าทีม',
        picked ? 'navy' : 'gold',
        () => {
          fellowSystem.toggleFellow(f.id);
          this.render();
        },
        picked ? '#7af5b5' : '#19223d',
      );
    });

    const rx = mx + 586;
    const ry = my + 102;
    const rw = 388;
    const rh = mh - 128;
    items.push(createNineSlicePanel(this.scene, rx, ry, rw, rh, 'navy'));
    items.push(
      createThaiText(
        this.scene,
        rx + 18,
        ry + 16,
        isEn ? 'Async Hospital Lobby Ghosts (Peers)' : 'รุ่นพี่จำลองในโรงพยาบาล (Async Ghosts)',
        { preset: 'hud', fontSize: '14px', color: '#ffdb72' },
      ),
    );

    ghosts.forEach((g, idx) => {
      const gy = ry + 48 + idx * 108;
      items.push(createNineSlicePanel(this.scene, rx + 16, gy, rw - 32, 96, 'navy'));
      items.push(
        createThaiText(this.scene, rx + 30, gy + 12, `✦ ${g.handle}  (${g.specLabel} · Grade ${g.bestGrade})`, {
          preset: 'hud',
          fontSize: '12px',
          color: '#8ef8c8',
        }),
      );
      items.push(
        createThaiText(this.scene, rx + 30, gy + 36, isEn ? g.messageEn : g.messageTh, {
          preset: 'body',
          fontSize: '11px',
          color: '#e5f1ff',
          wrapWidth: rw - 60,
        }),
      );
    });

    const sum = fellowSystem.getTeamSummary();
    const lv = gameStore.getLevelInfo().level;
    const allDungeons = dungeonSystem.getAllDungeons();
    const selectedDg =
      allDungeons.find((d) => d.id === this.selectedDungeonId) ??
      allDungeons.find((d) => d.id === 'dungeon.noise_lab') ??
      allDungeons[0];
    items.push(
      createThaiText(
        this.scene,
        rx + 20,
        ry + 254,
        isEn
          ? `Team Buff: +${sum.scatterResPct}% Scatter Res · +${sum.dpsBonus} AI DPS\nClears: ${pity.clears} · Pity: ${pity.pity}/6 (${allDungeons.length} Dungeons)`
          : `โบนัสทีม AI: ต้าน Scatter +${sum.scatterResPct}% · พลังยิง AI +${sum.dpsBonus}\nเคลียร์สะสม: ${pity.clears} รอบ · Pity: ${pity.pity}/6 (${allDungeons.length} ดันเจี้ยน)`,
        { preset: 'caption', fontSize: '11px', color: '#cfe3ff', lineSpacing: 4 },
      ),
    );

    const pillById: Record<string, string> = {
      'dungeon.noise_lab': 'Noise Lab',
      'dungeon.scatter_crypt': 'Crypt',
      'dungeon.helix_vortex': 'CT',
      'dungeon.tesla_quench': 'MRI',
      'dungeon.bunker_isocenter': 'RT',
      'dungeon.isotope_vault': 'PET',
    };
    const cols = allDungeons.length > 5 ? 3 : allDungeons.length;
    const pillW = allDungeons.length > 5 ? 114 : 66;
    const pillH = allDungeons.length > 5 ? 30 : 36;
    const pillGapX = allDungeons.length > 5 ? 122 : 70;
    allDungeons.forEach((dg, idx) => {
      const unlocked = lv >= dg.minLevel;
      const pickedDg = selectedDg.id === dg.id;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const px = rx + 20 + col * pillGapX;
      const py = (allDungeons.length > 5 ? ry + 302 : ry + 334) + row * 34;
      makeBtn(
        px,
        py,
        pillW,
        pillH,
        unlocked ? (pillById[dg.id] ?? `D${idx + 1}`) : `🔒Lv.${dg.minLevel}`,
        pickedDg ? 'gold' : 'navy',
        () => {
          this.selectedDungeonId = dg.id;
          this.render();
        },
        pickedDg ? '#19223d' : unlocked ? '#dcebff' : '#7b8eb8',
      );
    });

    // Normal vs Advanced Difficulty Toggle
    makeBtn(
      rx + 20,
      ry + 372,
      174,
      26,
      isEn ? 'Normal (1.0×)' : 'ปกติ Normal (1.0×)',
      this.selectedDifficulty === 'normal' ? 'gold' : 'navy',
      () => {
        this.selectedDifficulty = 'normal';
        this.render();
      },
    );
    makeBtn(
      rx + 204,
      ry + 372,
      174,
      26,
      isEn ? 'Advanced (+40% HP · 1.5×)' : 'ขั้นสูง Advanced (1.5×)',
      this.selectedDifficulty === 'advanced' ? 'gold' : 'navy',
      () => {
        this.selectedDifficulty = 'advanced';
        this.render();
      },
    );

    const dgShortTitle = selectedDg.nameEn.split(' (')[0];
    const canEnterSelected = lv >= selectedDg.minLevel;
    makeBtn(
      rx + 20,
      ry + rh - 54,
      rw - 40,
      44,
      canEnterSelected
        ? isEn
          ? `✦ Enter ${dgShortTitle} (${this.selectedDifficulty === 'advanced' ? 'ADV' : 'Normal'})`
          : `✦ เข้าลุย ${dgShortTitle} (${this.selectedDifficulty === 'advanced' ? 'ขั้นสูง' : 'ปกติ'})`
        : isEn
          ? `🔒 Requires Lv.${selectedDg.minLevel} (You: Lv.${lv})`
          : `🔒 ต้องใช้ Lv.${selectedDg.minLevel}+ (ตอนนี้ Lv.${lv})`,
      canEnterSelected ? 'gold' : 'navy',
      () => {
        if (!canEnterSelected) {
          eventBus.emit('audio:play', { cue: 'error' });
          const msg = isEn
            ? `Requires Lv.${selectedDg.minLevel} to enter ${dgShortTitle}`
            : `ต้องมี Lv.${selectedDg.minLevel}+ เพื่อเข้า ${dgShortTitle}`;
          this.lastStatusBanner = msg;
          eventBus.emit('toast:show', { message: msg, tone: 'warning' });
          this.render();
          return;
        }
        this.onCloseCallback();
        const payload = {
          dungeonId: selectedDg.id,
          difficulty: this.selectedDifficulty,
        } as { dungeonId: string };
        eventBus.emit('dungeon:enter', payload);
      },
      canEnterSelected ? '#19223d' : '#9eb3dc',
    );
  }

  private renderChannelsTab(
    items: Phaser.GameObjects.GameObject[],
    mx: number,
    my: number,
    mw: number,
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
    const channels = multiplayerClient.getChannels();
    const activeCh = multiplayerClient.getActiveChannelId();
    const presets = pdpaSafetySystem.getQuickChatPresets();
    const liveUrl = multiplayerClient.hasLiveEndpointConfigured();

    // Left: Channel Shards (SG)
    items.push(
      createThaiText(
        this.scene,
        mx + 26,
        my + 98,
        liveUrl
          ? 'Live SG Server Connected (Colyseus WSS)'
          : isEn
            ? 'Offline Sandbox Mode (Zero-Cost GitHub Pages)'
            : 'โหมดซิมูเลชันออฟไลน์ (พร้อมต่อเซิร์ฟเวอร์ SG)',
        { preset: 'caption', fontSize: '12px', color: liveUrl ? '#7af5b5' : '#9ee7ff' },
      ),
    );

    channels.forEach((ch, idx) => {
      const cy = my + 126 + idx * 66;
      const sel = ch.channelId === activeCh;
      makeBtn(
        mx + 26,
        cy,
        340,
        56,
        `${sel ? '★ ' : ''}${isEn ? ch.nameEn : ch.nameTh}\n(${ch.activePlayers}/${ch.capacity} · ~${ch.estimatedPingMs}ms SG)`,
        sel ? 'gold' : 'navy',
        () => {
          multiplayerClient.joinChannel(ch.channelId);
          this.lastStatusBanner = `Joined ${ch.channelId}`;
          this.render();
        },
      );
    });

    // Bottom Left: PHI Masking Self-Check Trigger + Status
    makeBtn(
      mx + 26,
      my + 344,
      340,
      46,
      isEn ? '◈ Test Party PHI Filter (13-Digit ID)' : '◈ ทดสอบระบบกรองข้อมูลส่วนตัว (PHI Guard)',
      'navy',
      () => {
        const res = multiplayerClient.sendPartyChat('ผลตรวจผู้ป่วยเลขบัตร 1234567890123 HN987654');
        this.lastStatusBanner = res.ok
          ? `Party Chat sent (redacted: ${String(res.redacted)})`
          : (res.error ?? 'Blocked');
        this.render();
      },
      '#ffd97a',
    );

    makeBtn(
      mx + 26,
      my + 402,
      340,
      42,
      isEn ? '◈ Mute/Clear Test Log' : '◈ บันทึก Report Demo (Safe Moderation)',
      'navy',
      () => {
        pdpaSafetySystem.reportPlayer('demo-spammer', 'Spam alert test');
        this.lastStatusBanner = isEn ? 'Report logged safely.' : 'บันทึก Report & Mute สำเร็จ (ปลอดภัยตาม PDPA)';
        this.render();
      },
    );

    if (this.lastStatusBanner) {
      items.push(
        createThaiText(this.scene, mx + 26, my + 458, this.lastStatusBanner, {
          preset: 'caption',
          fontSize: '11px',
          color: '#7af5b5',
          wrapWidth: 340,
        }),
      );
    }

    // Right: 16 Structured Quick-Chat Presets + Live Feed
    const rx = mx + 382;
    const ry = my + 98;
    const rw = mw - 408;
    items.push(createNineSlicePanel(this.scene, rx, ry, rw, mh - 122, 'navy'));
    items.push(
      createThaiText(
        this.scene,
        rx + 18,
        ry + 14,
        isEn
          ? `Clinical Quick-Chat Presets (${presets.length})`
          : `ข้อความด่วนวิชาชีพ (Quick-Chat ${presets.length} ประโยค)`,
        { preset: 'hud', fontSize: '14px', color: '#ffdb72' },
      ),
    );

    const perPage = 6;
    const totalPages = Math.ceil(presets.length / perPage);
    this.quickChatPage = Math.max(0, Math.min(totalPages - 1, this.quickChatPage));
    const slice = presets.slice(this.quickChatPage * perPage, this.quickChatPage * perPage + perPage);

    slice.forEach((p, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = rx + 16 + col * 282;
      const by = ry + 48 + row * 56;
      makeBtn(bx, by, 272, 46, isEn ? p.en : p.th, 'navy', () => {
        const res = multiplayerClient.sendQuickChat(p.id);
        this.lastStatusBanner = res.ok ? `Sent Quick-Chat: ${p.id}` : (res.error ?? 'Rate limited');
        this.render();
      });
    });

    makeBtn(rx + 16, ry + 224, 110, 28, '◀ Prev', 'navy', () => {
      this.quickChatPage = Math.max(0, this.quickChatPage - 1);
      this.render();
    });
    makeBtn(rx + 138, ry + 224, 130, 28, `Page ${this.quickChatPage + 1}/${totalPages} ▶`, 'navy', () => {
      this.quickChatPage = Math.min(totalPages - 1, this.quickChatPage + 1);
      this.render();
    });

    // Live Chat Feed Panel
    const feed = multiplayerClient.getChatFeed().slice(-4);
    items.push(createNineSlicePanel(this.scene, rx + 16, ry + 266, rw - 32, 168, 'navy'));
    const feedStr =
      feed.length > 0
        ? feed.map((m) => `[${m.channel === 'party' ? 'PARTY' : 'HUB'}] ${m.senderName}: ${m.text}`).join('\n')
        : isEn
          ? 'No messages yet — click any Quick-Chat preset above!'
          : 'ยังไม่มีข้อความ — กดเลือก Quick-Chat ด้านบนเพื่อส่งลงห้องได้เลย';
    items.push(
      createThaiText(this.scene, rx + 30, ry + 282, feedStr, {
        preset: 'body',
        fontSize: '12px',
        color: '#e5f1ff',
        wrapWidth: rw - 64,
        lineSpacing: 6,
      }),
    );
  }

  private renderPdpaTab(
    items: Phaser.GameObjects.GameObject[],
    mx: number,
    my: number,
    mw: number,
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
    const pdpa = profile.pdpa;

    items.push(createNineSlicePanel(this.scene, mx + 26, my + 100, mw - 52, mh - 126, 'navy'));
    items.push(
      createThaiText(
        this.scene,
        mx + 46,
        my + 96,
        isEn
          ? 'Thai PDPA B.E. 2562 Protection & Zero-PHI Online Profile (Save Schema v8)'
          : 'การคุ้มครองข้อมูลส่วนบุคคล (พ.ร.บ. PDPA พ.ศ. 2562 ม.20 / ม.26) & Save v8',
        { preset: 'heading', fontSize: '15px', color: '#ffdb72' },
      ),
    );

    items.push(
      createThaiText(
        this.scene,
        mx + 46,
        my + 122,
        isEn
          ? `Online Alias: ${profile.onlineHandle}  ·  Age Tier: ${pdpa.ageGroup}  ·  Quick-Chat Only: ${pdpa.quickChatOnly}\nRule (Sec. 26): Never enter real patient names, Citizen IDs (13 digits), or real clinical HN.`
          : `นามแฝงออนไลน์: ${profile.onlineHandle}  ·  ช่วงอายุ: ${pdpa.ageGroup}  ·  ล็อกเฉพาะ Quick-Chat: ${pdpa.quickChatOnly ? 'เปิดล็อกปลอดภัย' : 'แชทปาร์ตี้พร้อมตัวกรอง'}\nข้อห้าม (ม.26): ห้ามกรอกชื่อผู้ป่วยจริง เลขบัตรประชาชน 13 หลัก หรือ HN โรงพยาบาลจริง`,
        { preset: 'body', fontSize: '11px', color: '#cfe3ff', wrapWidth: mw - 92, lineSpacing: 2 },
      ),
    );

    // 3 Age Group Buttons cleanly aligned below PDPA notice text at my + 170 (center y=266)
    const ages: Array<{ id: 'under10' | '10to20' | 'adult'; label: string }> = [
      { id: 'under10', label: isEn ? '< 10 yrs (Safe Lock)' : 'อายุ < 10 ปี (ล็อก Quick-Chat)' },
      { id: '10to20', label: isEn ? '10–20 yrs (Student Notice)' : 'อายุ 10–20 ปี (นักศึกษา)' },
      { id: 'adult', label: isEn ? '20+ yrs (Adult Trainee)' : 'อายุ 20+ ปี (บุคลากร/ทั่วไป)' },
    ];
    ages.forEach((a, idx) => {
      makeBtn(mx + 46 + idx * 308, my + 170, 294, 44, a.label, pdpa.ageGroup === a.id ? 'gold' : 'navy', () => {
        pdpaSafetySystem.setAgeGroupAndConsent(a.id, pdpa.consented);
        this.lastStatusBanner = `Updated Age Tier: ${a.id}`;
        this.render();
      });
    });

    makeBtn(
      mx + 46,
      my + 228,
      440,
      48,
      pdpa.consented
        ? isEn
          ? '✔ PDPA Notice Accepted (Click to Withdraw)'
          : '✔ ยินยอมเงื่อนไข PDPA แล้ว (คลิกเพื่อถอนความยินยอม)'
        : isEn
          ? '✦ Accept PDPA Notice & Enable Party Filter'
          : '✦ ยินยอมประกาศ PDPA เพื่อเปิดใช้ Party Chat',
      pdpa.consented ? 'navy' : 'gold',
      () => {
        pdpaSafetySystem.setAgeGroupAndConsent(pdpa.ageGroup, !pdpa.consented, profile.onlineHandle);
        this.lastStatusBanner = `PDPA Consent = ${!pdpa.consented}`;
        this.render();
      },
      pdpa.consented ? '#7af5b5' : '#19223d',
    );

    makeBtn(
      mx + 506,
      my + 228,
      446,
      48,
      isEn ? '◈ Sync Save v8 Cloud Snapshot (Zero-PHI)' : '◈ ซิงก์ Save v8 Snapshot (พร้อมส่งขึ้น Supabase)',
      'gold',
      () => {
        const snap = multiplayerClient.exportCloudSyncSnapshot();
        this.lastStatusBanner = `Save v${snap.schema} snapshot synced @ ${new Date(snap.syncedAt).toLocaleTimeString()}`;
        this.render();
      },
    );

    const statusInfo =
      this.lastStatusBanner ||
      (isEn
        ? `Schema: v${profile.schema} · Server Ready: Colyseus SG + Supabase SQL`
        : `โครงสร้างเซฟ: v${profile.schema} · แพ็กเกจเซิร์ฟเวอร์พร้อมติดตั้งใน server/`);
    items.push(
      createThaiText(this.scene, mx + 46, my + 306, statusInfo, {
        preset: 'hud',
        fontSize: '13px',
        color: '#8ef8c8',
        wrapWidth: mw - 92,
      }),
    );
  }
}
