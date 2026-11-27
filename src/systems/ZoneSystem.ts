import { eventBus } from '../core/EventBus';
import { getFeatureFlags } from '../core/featureFlags';
import { gameStore } from '../core/GameStore';
import { levelInfoForXp, type ProfileV7 } from '../core/SaveManager';
import zonesData from '../data/zones.json';

export interface ZoneDef {
  id: string;
  mapKey?: string;
  scene?: 'HospitalWorldScene' | 'XRayRoomScene';
  nameTh: string;
  nameEn: string;
  short: string;
  tier: 'early' | 'future';
  minLevel: number;
  zoom: number;
  atlasPos: { x: number; y: number };
  connections: string[];
  unlockedByDefault: boolean;
  porterAvailable: boolean;
  mode: string;
  npcs: string[];
}

const ZONES = zonesData as ZoneDef[];

/** Pure TS 13-zone world topology, zone gate rules, and Kafra-style Porter Fast Travel system. */
export class ZoneSystem {
  getAllZones(): readonly ZoneDef[] {
    return ZONES;
  }

  getEarlyZones(): ZoneDef[] {
    return ZONES.filter((z) => z.tier === 'early');
  }

  getZone(id: string): ZoneDef | undefined {
    return ZONES.find((z) => z.id === id);
  }

  isPorterUnlocked(zoneId: string, profile: ProfileV7 = gameStore.getProfile()): boolean {
    if (zoneId === 'hospital' || zoneId === 'zone_lobby') return true;
    return profile.unlockedPorters.includes(zoneId) || profile.visitedZones.includes(zoneId);
  }

  canEnterZone(
    zoneId: string,
    profile: ProfileV7 = gameStore.getProfile(),
  ): { ok: boolean; reason?: 'unknown' | 'future_wing' | 'level_too_low' } {
    const z = this.getZone(zoneId);
    if (!z) return { ok: false, reason: 'unknown' };
    if (z.tier === 'future' && !getFeatureFlags().ctMriWings) {
      return { ok: false, reason: 'future_wing' };
    }
    const lv = levelInfoForXp(profile.xp).level;
    if (lv < z.minLevel) {
      return { ok: false, reason: 'level_too_low' };
    }
    return { ok: true };
  }

  /** Records first-time arrival in a zone and unlocks its Porter Fast Travel waypoint automatically. */
  visitZone(zoneId: string): void {
    const z = this.getZone(zoneId);
    if (!z) return;
    gameStore.mutateProfile('zone_change', (draft) => {
      draft.currentZone = zoneId;
      if (!draft.visitedZones.includes(zoneId)) draft.visitedZones.push(zoneId);
      if (!draft.unlockedZones.includes(zoneId)) draft.unlockedZones.push(zoneId);
      if (z.porterAvailable && !draft.unlockedPorters.includes(zoneId)) {
        draft.unlockedPorters.push(zoneId);
      }
    });
  }

  /** Fast travels through the Radiology Porter Network (0 Coins to unlocked early zones). */
  fastTravel(zoneId: string): { ok: boolean; reason?: string } {
    const check = this.canEnterZone(zoneId);
    if (!check.ok) return { ok: false, reason: check.reason };
    const zone = this.getZone(zoneId)!;
    if (zone.scene === 'XRayRoomScene') {
      eventBus.emit('scene:navigate', { target: 'XRayRoomScene' });
      return { ok: true };
    }
    this.visitZone(zoneId);
    eventBus.emit('zone:transferRequested', {
      targetZone: zoneId,
      targetSpawn: 'from_porter',
      viaPorter: true,
    });
    eventBus.emit('audio:play', { cue: 'step_ok' });
    return { ok: true };
  }
}

export const zoneSystem = new ZoneSystem();
