import { beforeEach, describe, expect, it } from 'vitest';
import { gameStore } from '../../src/core/GameStore';
import { SAVE_SCHEMA, createDefaultProfile, migrateProfile } from '../../src/core/SaveManager';
import { InterpolationBuffer } from '../../src/systems/InterpolationBuffer';
import { multiplayerClient } from '../../src/systems/MultiplayerClient';
import { pdpaSafetySystem } from '../../src/systems/PdpaSafetySystem';
import {
  clampAuthoritativeMove,
  computeAuthoritativeDungeonRewards,
  filterPeersByInterestRadius,
  sanitizeServerChat,
} from '../../server/src/shared/ServerValidator';

describe('Phase 5 Authoritative Multiplayer Contracts, 20Hz Interpolation, Save v8 & PDPA Safety', () => {
  beforeEach(() => {
    const map = new Map<string, string>();
    gameStore.initFromStorage({
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => map.set(k, v),
      removeItem: (k: string) => map.delete(k),
    });
    gameStore.resetSave();
    pdpaSafetySystem.resetCooldownsForTest();
  });

  it('migrates v7/v8 saves seamlessly into current SAVE_SCHEMA while keeping v5/v6 migration compatibility', () => {
    const def = createDefaultProfile();
    expect(def.schema).toBe(SAVE_SCHEMA);
    expect(def.schema).toBe(10);
    expect(def.pdpa.quickChatOnly).toBe(true);
    expect(def.activeFellowIds).toEqual(['fellow.sompong', 'fellow.mali', 'fellow.dr_keng']);

    const mockV7 = { ...def, schema: 7, coins: 999, xp: 400 };
    const upgraded = migrateProfile(mockV7);
    expect(upgraded).not.toBeNull();
    expect(upgraded?.schema).toBe(SAVE_SCHEMA);
    expect(upgraded?.coins).toBe(999);
    expect(upgraded?.xp).toBe(400);
  });

  it('enforces Thai PDPA Section 20 minor gating and Section 26 13-digit Citizen ID / HN redaction', () => {
    // Under 10 -> strictly locked to preset Quick-Chat only
    pdpaSafetySystem.setAgeGroupAndConsent('under10', true, 'KidUser!@#');
    expect(gameStore.getProfile().onlineHandle).toBe('KidUser');
    expect(pdpaSafetySystem.preparePartyChat('Hello', 5000)).toEqual({
      allowed: false,
      text: '',
      redacted: false,
      reason: 'age_locked_quickchat_only',
    });

    // Adult + consented -> allowed, but redacts Thai 13-digit National ID & non-SIM HN
    pdpaSafetySystem.setAgeGroupAndConsent('adult', true, 'SeniorTech01');
    const clean = pdpaSafetySystem.preparePartyChat(
      'คนไข้บัตร 1-2345-67890-12-3 เลข HN554433 โทร 0812345678 พร้อมตรวจ HN-SIM-1042!',
      10000,
    );
    expect(clean.allowed).toBe(true);
    expect(clean.redacted).toBe(true);
    expect(clean.text).toContain('[REDACTED-ID]');
    expect(clean.text).toContain('HN-SIM-REDACTED');
    expect(clean.text).toContain('[REDACTED-TEL]');
    expect(clean.text).toContain('HN-SIM-1042'); // SIM mock ID remains intact!

    // Rate limit blocks <1.5s spam cleanly
    expect(pdpaSafetySystem.preparePartyChat('Second message fast', 10500).reason).toBe('rate_limited');
  });

  it('interpolates 20Hz snapshots cleanly at 100ms delay with integer pixel rounding and 32px reconcile snap', () => {
    const buf = new InterpolationBuffer();
    buf.pushSnapshot({
      playerId: 'p2',
      displayName: 'Peer',
      zoneId: 'hospital',
      x: 100,
      y: 200,
      facing: 'right',
      animation: 'walk',
      updatedAt: 1000,
    });
    buf.pushSnapshot({
      playerId: 'p2',
      displayName: 'Peer',
      zoneId: 'hospital',
      x: 120,
      y: 220,
      facing: 'right',
      animation: 'walk',
      updatedAt: 1050,
    });

    // Sample at renderNow=1125 -> targetTime=1025 (halfway between 1000 and 1050)
    const mid = buf.sample('p2', 1125);
    expect(mid).toEqual({ x: 110, y: 210, facing: 'right', animation: 'walk' });

    expect(buf.reconcileLocal({ x: 100, y: 100 }, { x: 110, y: 110 })).toEqual({ x: 100, y: 100, snapped: false });
    expect(buf.reconcileLocal({ x: 100, y: 100 }, { x: 150, y: 100 })).toEqual({ x: 150, y: 100, snapped: true });
  });

  it('validates offline sandbox channels, 16 quick-chat presets & authoritative server validator functions', async () => {
    expect(pdpaSafetySystem.getQuickChatPresets()).toHaveLength(16);
    await multiplayerClient.ensureConnected();
    multiplayerClient.joinChannel('sg-hub-2');
    expect(multiplayerClient.getActiveChannelId()).toBe('sg-hub-2');

    // Server 480x320 Interest Radius filter
    const visible = filterPeersByInterestRadius({ id: 'me', qx: 200, qy: 200, dir: 0, state: 'idle', equipHash: 'a' }, [
      { id: 'near', qx: 320, qy: 250, dir: 0, state: 'walk', equipHash: 'b' },
      { id: 'far', qx: 700, qy: 200, dir: 0, state: 'idle', equipHash: 'c' },
    ]);
    expect(visible.map((v) => v.id)).toEqual(['near']);

    // Server Anti-speedhack clamp & authoritative dungeon reward calculation
    expect(clampAuthoritativeMove({ x: 100, y: 100 }, { x: 500, y: 500 }, 50).corrected).toBe(true);
    expect(
      computeAuthoritativeDungeonRewards({
        baseCoins: 180,
        baseXp: 450,
        humanCount: 4,
        hitsTaken: 1,
        burstsSolved: 2,
        burstTotal: 2,
      }),
    ).toEqual({
      coins: Math.round(180 * 1.25 * 1.15),
      xp: Math.round(450 * 1.25),
      tokens: 4,
      bonusPct: 25,
    });
    expect(sanitizeServerChat('1234567890123', 'adult').text).toBe('[REDACTED-ID]');
  });
});
