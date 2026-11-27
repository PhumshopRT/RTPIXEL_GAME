/**
 * Shared Phase 5 Authoritative Multiplayer & Client-Adapter Contracts (`dec.13`, `dec.14`, `dec.15`).
 * Reused across Phaser 3 client (`MultiplayerClient`) and deployable Singapore Colyseus Room Server (`server/`).
 */
export interface PlayerPresence {
  playerId: string;
  displayName: string;
  zoneId: string;
  x: number;
  y: number;
  facing: 'up' | 'down' | 'left' | 'right';
  animation: 'idle' | 'walk';
  updatedAt: number;
  equipHash?: string;
}

export interface ChannelShardInfo {
  channelId: string;
  nameTh: string;
  nameEn: string;
  region: 'ap-southeast-1';
  capacity: number;
  activePlayers: number;
  estimatedPingMs: number;
}

export interface PartyMember {
  playerId: string;
  displayName?: string;
  role: 'host' | 'member';
  isAi?: boolean;
  joinedAt: number;
}

export interface PartyRoom {
  partyId: string;
  leaderId: string;
  zoneId: string;
  cohortCode?: string;
  members: PartyMember[];
  capacity: 2 | 3 | 4;
}

export interface CoOpInstance {
  instanceId: string;
  partyId: string;
  scenarioId: string;
  state: 'waiting' | 'active' | 'complete' | 'abandoned';
  reconnectGraceSec?: number;
  createdAt: number;
}

export interface ChatMessagePacket {
  id: string;
  channel: 'public_hub' | 'party';
  senderId: string;
  senderName: string;
  presetId?: string;
  text: string;
  redacted: boolean;
  timestamp: number;
}

export interface LeaderboardEntry {
  playerId: string;
  displayName: string;
  seasonId: string;
  score: number;
  rank: 'C' | 'B' | 'A' | 'S';
  submittedAt: number;
}

export type ClientMessage =
  | { type: 'presence:update'; presence: PlayerPresence }
  | { type: 'channel:join'; channelId: string }
  | { type: 'chat:quick'; presetId: string }
  | { type: 'chat:party'; text: string }
  | { type: 'party:create'; cohortCode?: string }
  | { type: 'party:invite'; partyId: string; targetPlayerId: string }
  | { type: 'party:respond'; partyId: string; accept: boolean }
  | { type: 'instance:join'; instanceId: string }
  | { type: 'instance:leave'; instanceId: string };

export type ServerMessage =
  | { type: 'presence:snapshot'; players: PlayerPresence[] }
  | { type: 'channel:list'; channels: ChannelShardInfo[] }
  | { type: 'chat:message'; message: ChatMessagePacket }
  | { type: 'party:updated'; party: PartyRoom }
  | { type: 'instance:updated'; instance: CoOpInstance }
  | { type: 'error'; code: string; message: string };

export interface MultiplayerTransport {
  readonly mode: 'offline_sandbox' | 'colyseus_ws';
  connect(sessionToken: string): Promise<void>;
  send(message: ClientMessage): void;
  subscribe(listener: (message: ServerMessage) => void): () => void;
  disconnect(): void;
}
