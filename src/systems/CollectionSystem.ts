import { gameStore } from '../core/GameStore';
import type { ProfileV8 } from '../core/SaveManager';

export interface CodexCardMeta {
  itemId: string;
  dungeonId: string;
  titleTh: string;
  titleEn: string;
  loreTh: string;
  loreEn: string;
}

export interface MentorDef {
  id: string;
  nameTh: string;
  nameEn: string;
  deptTh: string;
  deptEn: string;
  perkTh: string;
  perkEn: string;
}

export const CODEX_CARDS: readonly CodexCardMeta[] = [
  {
    itemId: 'card-scattered-photon',
    dungeonId: 'dungeon.scatter_crypt',
    titleTh: 'Lord Scattered Photon',
    titleEn: 'Lord Scattered Photon',
    loreTh: 'บอส X-Ray · จำกฎ +15% kVp ลด mAs ลง 50% และบีบ Collimation พอดีอวัยวะ',
    loreEn: 'X-Ray Boss · +15% kVp rule halves mAs while tight collimation suppresses Compton scatter.',
  },
  {
    itemId: 'card-dose-creep',
    dungeonId: 'dungeon.helix_vortex',
    titleTh: 'Dr. Dose-Creep (CT Helix)',
    titleEn: 'Dr. Dose-Creep (CT Helix)',
    loreTh: 'บอส CT · ตรวจ eGFR (<30 mL/min ระวังสารทึบรังสี) และเทียบ DRL ICRP 135 ก่อนสแกน',
    loreEn: 'CT Boss · Screen eGFR (<30 contrast risk) & benchmark CTDIvol/DLP against ICRP 135 DRLs.',
  },
  {
    itemId: 'card-tesla-poltergeist',
    dungeonId: 'dungeon.tesla_quench',
    titleTh: 'Tesla Poltergeist (MRI 3.0T)',
    titleEn: 'Tesla Poltergeist (MRI 3.0T)',
    loreTh: 'บอส MRI · คัดกรองโลหะ Zone I–IV เข้มงวด ห้ามนำถัง O2 เหล็กเข้า Zone IV และควบคุม SAR',
    loreEn: 'MRI Boss · Strict Zone I–IV ferromagnetic gating; zero steel tanks in Zone IV & SAR vigilance.',
  },
  {
    itemId: 'card-isocenter',
    dungeonId: 'dungeon.bunker_isocenter',
    titleTh: 'Phantom Isocenter (LINAC)',
    titleEn: 'Phantom Isocenter (LINAC)',
    loreTh: 'บอส RT · ทวนความแม่นยำ AAPM TG-142 (±2 mm) และยืนยัน MV/CBCT IGRT ปกป้อง OAR',
    loreEn: 'RT Boss · Verify AAPM TG-142 ±2 mm isocenter QA & IGRT alignment sparing OARs.',
  },
  {
    itemId: 'card-halflife-chimera',
    dungeonId: 'dungeon.isotope_vault',
    titleTh: 'Half-Life Chimera (18F-FDG)',
    titleEn: 'Half-Life Chimera (18F-FDG)',
    loreTh: 'บอส NucMed · งดอาหาร 4–6 ชม. รอ Uptake 60 นาที ใช้หลัก ALARA เวลา-ระยะทาง-กำบังทังสเตน',
    loreEn: 'NucMed Boss · 4–6h fasting, 60-min FDG uptake rest & strict Time-Distance-Shielding.',
  },
];

export const DEPARTMENT_MENTORS: readonly MentorDef[] = [
  {
    id: 'nurse-reception',
    nameTh: "พยาบาลหน้าแผนก (P'Nok)",
    nameEn: 'Reception Nurse Nok',
    deptTh: 'คัดกรอง & ระบุตัวตน 2 ตัวบ่งชี้',
    deptEn: 'Intake & 2-Identifier Gate',
    perkTh: 'ความสนิทสนมช่วยจำลองการซักประวัติรวดเร็วขึ้น (SIM)',
    perkEn: 'High rapport reflects smooth simulated patient handoff.',
  },
  {
    id: 'doctor-female',
    nameTh: 'แพทย์หญิงประจำแผนก (อ.พิม)',
    nameEn: 'Attending Dr. Pim',
    deptTh: 'General Radiography & ER',
    deptEn: 'General Radiography & ER',
    perkTh: 'ความไว้วางใจในเคสตรวจและจัดท่ามาตรฐาน Bontrager',
    perkEn: 'Clinical trust earned via accurate positioning cases.',
  },
  {
    id: 'doctor-male',
    nameTh: 'ดร.ก้อง / นพ.อีเลียส (Safety)',
    nameEn: 'Dr. Elias (Radiation Safety)',
    deptTh: 'ICRP · Justify · Optimize · Limit',
    deptEn: 'ICRP · Justify · Optimize · Limit',
    perkTh: 'พัฒนาจากแบบทดสอบความปลอดภัยและผล QA Lab',
    perkEn: 'Grows with safety board quizzes & QA troubleshooting.',
  },
  {
    id: 'mentor-maya',
    nameTh: 'อาจารย์มายา (Mentor Maya)',
    nameEn: 'Senior Tech Mentor Maya',
    deptTh: 'หัวหน้าผู้ฝึกสอนแผนก X-Ray / CT / MRI / RT',
    deptEn: 'Chief Modality Preceptor',
    perkTh: 'เพิ่มขึ้นจากการเรียน Skill Tree และการพิชิตดันเจี้ยน',
    perkEn: 'Rises via Skill Tree mastery & Dungeon Boss clears.',
  },
];

export function getMentorRankLabel(rep: number, isEn: boolean): string {
  if (rep >= 90) return isEn ? 'Honorary Fellow (★ MAX)' : 'ภาคีรังสีเกียรติยศ (★ MAX)';
  if (rep >= 60) return isEn ? 'Trusted Senior Tech' : 'ผู้ช่วยคนสำคัญของแผนก';
  if (rep >= 25) return isEn ? 'Junior Colleague' : 'เพื่อนร่วมเวรคลินิก';
  return isEn ? 'First-Year Intern' : 'นักศึกษาฝึกปฏิบัติปี 1';
}

/**
 * Pure TS Phase 6 Collection Codex (`collection: true`) & Department Mentorship Relationships (`relationships: true`).
 */
export class CollectionSystem {
  hasCard(cardId: string, profile: ProfileV8 = gameStore.getProfile()): boolean {
    return profile.codexCards.includes(cardId) || (profile.inventory[cardId] ?? 0) > 0;
  }

  getCollectedCount(profile: ProfileV8 = gameStore.getProfile()): number {
    return CODEX_CARDS.filter((c) => this.hasCard(c.itemId, profile)).length;
  }

  getRep(mentorId: string, profile: ProfileV8 = gameStore.getProfile()): number {
    return profile.mentorshipRep[mentorId] ?? profile.legacyState.relationships[mentorId] ?? 0;
  }

  addRep(mentorId: string, delta: number): number {
    let nextVal = 0;
    gameStore.mutateProfile('quest_step', (draft) => {
      const cur = draft.mentorshipRep[mentorId] ?? draft.legacyState.relationships[mentorId] ?? 0;
      nextVal = Math.max(0, Math.min(100, cur + Math.round(delta)));
      draft.mentorshipRep[mentorId] = nextVal;
      draft.legacyState.relationships[mentorId] = nextVal;
    });
    return nextVal;
  }

  unlockCodexCard(cardId: string): boolean {
    if (!CODEX_CARDS.some((c) => c.itemId === cardId)) return false;
    let added = false;
    gameStore.mutateProfile('case_complete', (draft) => {
      if (!draft.codexCards.includes(cardId)) {
        draft.codexCards.push(cardId);
        added = true;
      }
      if ((draft.inventory[cardId] ?? 0) === 0) {
        draft.inventory[cardId] = 1;
        added = true;
      }
    });
    return added;
  }
}

export const collectionSystem = new CollectionSystem();
