/**
 * Authoritative Singapore Server Validator (Zero Client Tamper + Rate Limiting + 480x320 Interest Radius + PDPA).
 */
export interface PeerSnapshot {
  id: string;
  qx: number;
  qy: number;
  dir: number;
  state: 'idle' | 'walk';
  equipHash: string;
}

const THAI_CID_RE = /\b\d(?:[-\s]?\d){12}\b/g;
const RAW_HN_RE = /\bHN(?!-SIM)[-:\s]?\d{4,10}\b/gi;
const PHONE_TH_RE = /\b0[689]\d(?:[-\s]?\d){7}\b/g;
const PROFANITY_RE = /\b(?:fuck|shit|bitch|asshole|ไอ้เหี้ย|ควาย|สัส)\b/gi;

export const SERVER_CONFIG = {
  region: 'ap-southeast-1',
  tickHz: 20,
  tickMs: 50,
  hubMaxClients: 50,
  dungeonMaxClients: 4,
  reconnectGraceSec: 45,
  interestHalfW: 240, // 480px total width
  interestHalfH: 160, // 320px total height
  maxInputRatePerSec: 25,
} as const;

export function filterPeersByInterestRadius(
  viewer: PeerSnapshot,
  allPeers: readonly PeerSnapshot[],
): PeerSnapshot[] {
  return allPeers.filter(
    (p) =>
      p.id !== viewer.id &&
      Math.abs(p.qx - viewer.qx) <= SERVER_CONFIG.interestHalfW &&
      Math.abs(p.qy - viewer.qy) <= SERVER_CONFIG.interestHalfH,
  );
}

export function sanitizeServerChat(raw: string, ageGroup: 'under10' | '10to20' | 'adult'): {
  allowed: boolean;
  text: string;
  redacted: boolean;
} {
  if (ageGroup === 'under10') {
    return { allowed: false, text: '', redacted: false };
  }
  const trimmed = raw.trim().slice(0, 160);
  const cleaned = trimmed
    .replace(THAI_CID_RE, '[REDACTED-ID]')
    .replace(RAW_HN_RE, 'HN-SIM-REDACTED')
    .replace(PHONE_TH_RE, '[REDACTED-TEL]')
    .replace(PROFANITY_RE, '***');
  return {
    allowed: cleaned.length > 0,
    text: cleaned,
    redacted: cleaned !== trimmed,
  };
}

export function clampAuthoritativeMove(
  prev: { x: number; y: number },
  next: { x: number; y: number },
  dtMs: number,
  maxSpeedPxPerSec = 140,
): { x: number; y: number; corrected: boolean } {
  const maxStep = Math.max(8, (maxSpeedPxPerSec * Math.min(250, Math.max(16, dtMs))) / 1000) + 12;
  const dist = Math.hypot(next.x - prev.x, next.y - prev.y);
  if (dist > maxStep) {
    return { x: Math.round(prev.x), y: Math.round(prev.y), corrected: true };
  }
  return { x: Math.round(next.x), y: Math.round(next.y), corrected: false };
}

export function computeAuthoritativeDungeonRewards(params: {
  baseCoins: number;
  baseXp: number;
  humanCount: number;
  hitsTaken: number;
  burstsSolved: number;
  burstTotal: number;
}): { coins: number; xp: number; tokens: number; bonusPct: number } {
  const humans = Math.max(1, Math.min(4, Math.floor(params.humanCount)));
  const bonusPct = humans === 1 ? 0 : humans === 2 ? 10 : humans === 3 ? 15 : 25;
  const alaraPerfect = params.hitsTaken <= 2 && params.burstsSolved >= params.burstTotal;
  const coins = Math.round(params.baseCoins * (1 + bonusPct / 100) * (alaraPerfect ? 1.15 : 1));
  const xp = Math.round(params.baseXp * (1 + bonusPct / 100));
  const tokens = 2 + (alaraPerfect ? 1 : 0) + (humans >= 2 ? 1 : 0);
  return { coins, xp, tokens, bonusPct };
}
