import { Room, type Client } from 'colyseus';
import {
  SERVER_CONFIG,
  clampAuthoritativeMove,
  filterPeersByInterestRadius,
  type PeerSnapshot,
} from '../shared/ServerValidator.js';

interface MovePayload {
  x: number;
  y: number;
  dir: number;
  state: 'idle' | 'walk';
  equipHash?: string;
}

/**
 * Sharded Hospital Hub Room (Singapore ap-southeast-1, 20 Hz tick, max 50 players/channel).
 * Enforces Quick-Chat-only policy inside public hubs (`dec.15`) + 480x320 Interest Radius snapshots.
 */
export class HospitalChannelRoom extends Room {
  maxClients = SERVER_CONFIG.hubMaxClients;
  private readonly peers = new Map<string, PeerSnapshot>();
  private readonly lastMoveMs = new Map<string, number>();

  onCreate(): void {
    this.setSimulationInterval(() => this.broadcastInterests(), SERVER_CONFIG.tickMs);

    this.onMessage('presence:update', (client: Client, data: MovePayload) => {
      const now = Date.now();
      const prev = this.peers.get(client.sessionId) ?? {
        id: client.sessionId,
        qx: Math.round(data.x),
        qy: Math.round(data.y),
        dir: 0,
        state: 'idle',
        equipHash: 'base',
      };
      const dt = now - (this.lastMoveMs.get(client.sessionId) ?? now - 50);
      this.lastMoveMs.set(client.sessionId, now);

      const safePos = clampAuthoritativeMove({ x: prev.qx, y: prev.qy }, { x: data.x, y: data.y }, dt);
      this.peers.set(client.sessionId, {
        id: client.sessionId,
        qx: safePos.x,
        qy: safePos.y,
        dir: data.dir ?? 0,
        state: data.state === 'walk' ? 'walk' : 'idle',
        equipHash: String(data.equipHash ?? 'base').slice(0, 16),
      });
    });

    this.onMessage('chat:quick', (client: Client, data: { presetId: string }) => {
      this.broadcast('chat:message', {
        senderId: client.sessionId,
        channel: 'public_hub',
        presetId: String(data.presetId ?? ''),
        timestamp: Date.now(),
      });
    });
  }

  onJoin(client: Client): void {
    this.peers.set(client.sessionId, {
      id: client.sessionId,
      qx: 336,
      qy: 204,
      dir: 0,
      state: 'idle',
      equipHash: 'base',
    });
  }

  onLeave(client: Client): void {
    this.peers.delete(client.sessionId);
    this.lastMoveMs.delete(client.sessionId);
  }

  private broadcastInterests(): void {
    const all = [...this.peers.values()];
    for (const client of this.clients) {
      const me = this.peers.get(client.sessionId);
      if (!me) continue;
      client.send('presence:snapshot', filterPeersByInterestRadius(me, all));
    }
  }
}
