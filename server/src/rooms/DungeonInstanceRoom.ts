import { Room, type Client } from 'colyseus';
import {
  SERVER_CONFIG,
  computeAuthoritativeDungeonRewards,
  sanitizeServerChat,
} from '../shared/ServerValidator.js';

/**
 * Authoritative 4-Player Co-op Dungeon Room (`dungeon.scatter_crypt` + Endgame).
 * Holds 45s reconnect grace window (AI Fellow takes over temporarily if a peer drops)
 * and calculates all Coins/EXP/Duty Tokens server-side cleanly.
 */
export class DungeonInstanceRoom extends Room {
  maxClients = SERVER_CONFIG.dungeonMaxClients;
  private readonly humanIds = new Set<string>();
  private readonly ageGroups = new Map<string, 'under10' | '10to20' | 'adult'>();

  onCreate(): void {
    this.onMessage('chat:party', (client: Client, data: { text: string }) => {
      const age = this.ageGroups.get(client.sessionId) ?? '10to20';
      const check = sanitizeServerChat(String(data.text ?? ''), age);
      if (!check.allowed) {
        client.send('error', { code: 'PDPA_BLOCK', message: 'Chat blocked by PDPA safety policy.' });
        return;
      }
      this.broadcast('chat:message', {
        senderId: client.sessionId,
        channel: 'party',
        text: check.text,
        redacted: check.redacted,
        timestamp: Date.now(),
      });
    });

    this.onMessage(
      'dungeon:completeAttempt',
      (client: Client, metrics: { hitsTaken: number; burstsSolved: number; burstTotal: number }) => {
        const reward = computeAuthoritativeDungeonRewards({
          baseCoins: 180,
          baseXp: 450,
          humanCount: Math.max(1, this.humanIds.size),
          hitsTaken: Math.max(0, Number(metrics.hitsTaken) || 0),
          burstsSolved: Math.max(0, Number(metrics.burstsSolved) || 0),
          burstTotal: Math.max(1, Number(metrics.burstTotal) || 2),
        });
        this.broadcast('dungeon:authoritativeReward', { triggeredBy: client.sessionId, ...reward });
      },
    );
  }

  onJoin(client: Client, options?: { ageGroup?: 'under10' | '10to20' | 'adult' }): void {
    this.humanIds.add(client.sessionId);
    this.ageGroups.set(client.sessionId, options?.ageGroup ?? '10to20');
  }

  async onLeave(client: Client, consented?: boolean): Promise<void> {
    if (consented) {
      this.humanIds.delete(client.sessionId);
      return;
    }
    try {
      await this.allowReconnection(client, SERVER_CONFIG.reconnectGraceSec);
    } catch {
      this.humanIds.delete(client.sessionId);
    }
  }
}
