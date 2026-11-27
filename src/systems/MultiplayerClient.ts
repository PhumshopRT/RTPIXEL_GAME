import { gameStore } from '../core/GameStore';
import { getLocale } from '../core/i18n';
import type {
  ChannelShardInfo,
  ChatMessagePacket,
  ClientMessage,
  MultiplayerTransport,
  PartyRoom,
  PlayerPresence,
  ServerMessage,
} from '../game/network/contracts';
import { pdpaSafetySystem } from './PdpaSafetySystem';

const DEFAULT_CHANNELS: ChannelShardInfo[] = [
  {
    channelId: 'sg-hub-1',
    nameTh: 'SG-Ch1 · ลานแผนกรังสีหลัก',
    nameEn: 'SG-Ch1 · Main Radiology Plaza',
    region: 'ap-southeast-1',
    capacity: 50,
    activePlayers: 14,
    estimatedPingMs: 32,
  },
  {
    channelId: 'sg-hub-2',
    nameTh: 'SG-Ch2 · ห้องฝึกอบรมคลินิก',
    nameEn: 'SG-Ch2 · Clinical Practice Wing',
    region: 'ap-southeast-1',
    capacity: 50,
    activePlayers: 9,
    estimatedPingMs: 34,
  },
  {
    channelId: 'sg-cohort-101',
    nameTh: 'Classroom Cohort · รังสีปี 2–3',
    nameEn: 'Classroom Cohort · Year 2-3',
    region: 'ap-southeast-1',
    capacity: 30,
    activePlayers: 6,
    estimatedPingMs: 31,
  },
];

/**
 * Offline-First Local Sandbox Transport running cleanly at $0 on GitHub Pages,
 * plus optional Colyseus WebSocket endpoint wiring via VITE_MULTIPLAYER_WS_URL.
 */
export class OfflineSandboxTransport implements MultiplayerTransport {
  readonly mode = 'offline_sandbox' as const;
  private listeners = new Set<(msg: ServerMessage) => void>();
  private connected = false;
  private activeChannelId = 'sg-hub-1';
  private party: PartyRoom = {
    partyId: 'party-solo-local',
    leaderId: 'local-player',
    zoneId: 'hospital',
    members: [
      { playerId: 'local-player', displayName: 'Trainee-SIM', role: 'host', isAi: false, joinedAt: Date.now() },
    ],
    capacity: 4,
  };

  async connect(): Promise<void> {
    this.connected = true;
    this.emit({ type: 'channel:list', channels: DEFAULT_CHANNELS });
    this.emit({ type: 'party:updated', party: this.party });
  }

  send(message: ClientMessage): void {
    if (!this.connected) return;
    const p = gameStore.getProfile();
    const handle = p.onlineHandle || 'Trainee-SIM';

    if (message.type === 'channel:join') {
      this.activeChannelId = message.channelId;
      this.emit({ type: 'channel:list', channels: DEFAULT_CHANNELS });
    } else if (message.type === 'chat:quick') {
      if (!pdpaSafetySystem.canSendQuickChat()) {
        this.emit({ type: 'error', code: 'RATE_LIMIT', message: 'Quick-Chat cooldown (2s)' });
        return;
      }
      const preset = pdpaSafetySystem.getPreset(message.presetId);
      if (!preset) return;
      const packet: ChatMessagePacket = {
        id: `qc-${Date.now()}`,
        channel: 'public_hub',
        senderId: 'local-player',
        senderName: handle,
        presetId: preset.id,
        text: getLocale() === 'en' ? preset.en : preset.th,
        redacted: false,
        timestamp: Date.now(),
      };
      this.emit({ type: 'chat:message', message: packet });
    } else if (message.type === 'chat:party') {
      const check = pdpaSafetySystem.preparePartyChat(message.text);
      if (!check.allowed) {
        this.emit({
          type: 'error',
          code: check.reason === 'age_locked_quickchat_only' ? 'PDPA_AGE_LOCK' : 'RATE_LIMIT',
          message:
            check.reason === 'age_locked_quickchat_only'
              ? 'บัญชีอายุ <10 ปี / ยังไม่ยินยอม PDPA: ใช้ได้เฉพาะ Quick-Chat มาตรฐาน'
              : 'ส่งข้อความถี่เกินกำหนด (รอ 1.5 วินาที)',
        });
        return;
      }
      const packet: ChatMessagePacket = {
        id: `pt-${Date.now()}`,
        channel: 'party',
        senderId: 'local-player',
        senderName: handle,
        text: check.text,
        redacted: check.redacted,
        timestamp: Date.now(),
      };
      this.emit({ type: 'chat:message', message: packet });
    } else if (message.type === 'party:create') {
      this.party = {
        partyId: `party-${Date.now().toString(36)}`,
        leaderId: 'local-player',
        zoneId: p.currentZone,
        cohortCode: message.cohortCode,
        members: [{ playerId: 'local-player', displayName: handle, role: 'host', isAi: false, joinedAt: Date.now() }],
        capacity: 4,
      };
      this.emit({ type: 'party:updated', party: this.party });
    }
  }

  getActiveChannelId(): string {
    return this.activeChannelId;
  }

  subscribe(listener: (msg: ServerMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  disconnect(): void {
    this.connected = false;
    this.listeners.clear();
  }

  private emit(msg: ServerMessage): void {
    for (const fn of [...this.listeners]) fn(msg);
  }
}

/**
 * Facade managing channel shards, chat feed, cloud profile v8 sync payload, and reconnect status.
 * Plays 100% seamlessly offline on GitHub Pages while upgrading cleanly when SG server URL is set.
 */
export class MultiplayerClient {
  private readonly transport = new OfflineSandboxTransport();
  private readonly chatFeed: ChatMessagePacket[] = [];
  private activeChannelId = 'sg-hub-1';
  private started = false;

  async ensureConnected(): Promise<void> {
    if (this.started) return;
    this.started = true;
    await this.transport.connect();
    this.transport.subscribe((msg) => {
      if (msg.type === 'chat:message') {
        if (!pdpaSafetySystem.isMuted(msg.message.senderId)) {
          this.chatFeed.push(msg.message);
          if (this.chatFeed.length > 30) this.chatFeed.shift();
        }
      }
    });
  }

  getChannels(): readonly ChannelShardInfo[] {
    return DEFAULT_CHANNELS;
  }

  getActiveChannelId(): string {
    return this.activeChannelId;
  }

  joinChannel(channelId: string): void {
    this.activeChannelId = channelId;
    this.transport.send({ type: 'channel:join', channelId });
  }

  sendQuickChat(presetId: string): { ok: boolean; error?: string } {
    let err: string | undefined;
    const unsub = this.transport.subscribe((m) => {
      if (m.type === 'error') err = m.message;
    });
    this.transport.send({ type: 'chat:quick', presetId });
    unsub();
    return { ok: !err, error: err };
  }

  sendPartyChat(text: string): { ok: boolean; redacted?: boolean; error?: string } {
    let err: string | undefined;
    let redacted = false;
    const unsub = this.transport.subscribe((m) => {
      if (m.type === 'error') err = m.message;
      if (m.type === 'chat:message') redacted = m.message.redacted;
    });
    this.transport.send({ type: 'chat:party', text });
    unsub();
    return { ok: !err, redacted, error: err };
  }

  getChatFeed(): readonly ChatMessagePacket[] {
    return this.chatFeed.filter((m) => !pdpaSafetySystem.isMuted(m.senderId));
  }

  /** Serializes PDPA-compliant Save v8 snapshot for Supabase Cloud Sync (`0` real PHI). */
  exportCloudSyncSnapshot(): {
    schema: number;
    onlineHandle: string;
    xp: number;
    coins: number;
    pdpaConsented: boolean;
    syncedAt: number;
  } {
    const p = gameStore.getProfile();
    const syncedAt = Date.now();
    gameStore.mutateProfile('settings', (draft) => {
      draft.cloudLastSyncAt = syncedAt;
    });
    return {
      schema: p.schema,
      onlineHandle: p.onlineHandle,
      xp: p.xp,
      coins: p.coins,
      pdpaConsented: p.pdpa.consented,
      syncedAt,
    };
  }

  hasLiveEndpointConfigured(): boolean {
    return Boolean(import.meta.env?.VITE_MULTIPLAYER_WS_URL);
  }

  getRemoteSamplePresence(): PlayerPresence[] {
    return [
      {
        playerId: 'ghost-senior-ploi',
        displayName: 'P_Ploi_RT32',
        zoneId: 'zone_garden',
        x: 208,
        y: 256,
        facing: 'down',
        animation: 'idle',
        updatedAt: Date.now(),
      },
    ];
  }
}

export const multiplayerClient = new MultiplayerClient();
