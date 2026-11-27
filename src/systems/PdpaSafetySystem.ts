import { gameStore } from '../core/GameStore';
import type { AgeGroupId, PdpaConsentState } from '../core/SaveManager';
import quickChatsData from '../data/quickChats.json';

export interface QuickChatPreset {
  id: string;
  th: string;
  en: string;
}

export interface SanitizedChatResult {
  allowed: boolean;
  text: string;
  redacted: boolean;
  reason?: 'empty' | 'age_locked_quickchat_only' | 'rate_limited';
}

const PRESETS = quickChatsData as QuickChatPreset[];

// Matches 13-digit Thai Citizen ID (e.g., 1-2345-67890-12-3 or 1234567890123), Thai mobile phones, and raw hospital HN without -SIM-
const THAI_CID_RE = /\b\d(?:[-\s]?\d){12}\b/g;
const RAW_HN_RE = /\bHN(?!-SIM)[-:\s]?\d{4,10}\b/gi;
const PHONE_TH_RE = /\b0[689]\d(?:[-\s]?\d){7}\b/g;
const PROFANITY_RE = /\b(?:fuck|shit|bitch|asshole|ไอ้เหี้ย|ควาย|สัส)\b/gi;

/**
 * Enforces Thai PDPA B.E. 2562 Section 20 (Minor Protection) & Section 26 (Zero Real PHI):
 * redacts real citizen IDs/phones/HNs, enforces 16 Quick-Chat presets, rate limits, and 1-click Mute/Report.
 */
export class PdpaSafetySystem {
  private lastPublicQuickAt = 0;
  private lastPartyChatAt = 0;
  private readonly reportLogs: Array<{ targetId: string; reason: string; timestamp: number }> = [];

  getQuickChatPresets(): readonly QuickChatPreset[] {
    return PRESETS;
  }

  getPreset(id: string): QuickChatPreset | undefined {
    return PRESETS.find((p) => p.id === id);
  }

  getConsentState(): PdpaConsentState {
    return gameStore.getProfile().pdpa;
  }

  setAgeGroupAndConsent(ageGroup: AgeGroupId, consented: boolean, handle?: string): PdpaConsentState {
    const quickChatOnly = ageGroup === 'under10' ? true : ageGroup === '10to20' ? !consented : false;
    const cleanHandle = handle ? this.sanitizeHandle(handle) : undefined;
    const next: PdpaConsentState = {
      consented,
      ageGroup,
      quickChatOnly,
      consentTimestamp: consented ? Date.now() : 0,
    };
    gameStore.mutateProfile('settings', (draft) => {
      draft.pdpa = next;
      if (cleanHandle) draft.onlineHandle = cleanHandle;
    });
    return next;
  }

  sanitizeHandle(raw: string): string {
    const cleaned = raw.replace(/[^a-zA-Z0-9ก-๙_-]/g, '').slice(0, 18);
    return cleaned.length >= 2 ? cleaned : 'Trainee-SIM';
  }

  /** Redacts any Thai 13-digit National ID, Phone number, non-SIM HN, or profanity cleanly (`ม.26`). */
  redactSensitiveText(rawText: string): { text: string; redacted: boolean } {
    let text = rawText.trim().slice(0, 160);
    const before = text;
    text = text
      .replace(THAI_CID_RE, '[REDACTED-ID]')
      .replace(RAW_HN_RE, 'HN-SIM-REDACTED')
      .replace(PHONE_TH_RE, '[REDACTED-TEL]')
      .replace(PROFANITY_RE, '***');
    return { text, redacted: text !== before };
  }

  /** Evaluates & rate-limits Quick-Chat (`<= 1 per 2s`) or Party Chat (`<= 1 per 1.5s`, blocked if `under10`). */
  preparePartyChat(rawText: string, nowMs = Date.now()): SanitizedChatResult {
    const pdpa = this.getConsentState();
    if (pdpa.ageGroup === 'under10' || pdpa.quickChatOnly) {
      return { allowed: false, text: '', redacted: false, reason: 'age_locked_quickchat_only' };
    }
    if (nowMs - this.lastPartyChatAt < 1500) {
      return { allowed: false, text: '', redacted: false, reason: 'rate_limited' };
    }
    const { text, redacted } = this.redactSensitiveText(rawText);
    if (!text) return { allowed: false, text: '', redacted: false, reason: 'empty' };
    this.lastPartyChatAt = nowMs;
    return { allowed: true, text, redacted };
  }

  canSendQuickChat(nowMs = Date.now()): boolean {
    if (nowMs - this.lastPublicQuickAt < 2000) return false;
    this.lastPublicQuickAt = nowMs;
    return true;
  }

  mutePlayer(targetId: string): void {
    gameStore.mutateProfile('settings', (draft) => {
      if (!draft.mutedPlayers.includes(targetId)) {
        draft.mutedPlayers.push(targetId);
      }
    });
  }

  isMuted(targetId: string): boolean {
    return gameStore.getProfile().mutedPlayers.includes(targetId);
  }

  reportPlayer(targetId: string, reason: string): void {
    this.mutePlayer(targetId);
    this.reportLogs.push({ targetId, reason: this.redactSensitiveText(reason).text, timestamp: Date.now() });
  }

  getReportLogs(): readonly { targetId: string; reason: string; timestamp: number }[] {
    return this.reportLogs;
  }

  resetCooldownsForTest(): void {
    this.lastPublicQuickAt = 0;
    this.lastPartyChatAt = 0;
  }
}

export const pdpaSafetySystem = new PdpaSafetySystem();
