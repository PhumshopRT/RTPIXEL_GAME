import Phaser from 'phaser';
import { getLocale } from '../core/i18n';
import { SceneDisposalBag } from '../core/SceneRouter';
import { createThaiText } from '../core/ThaiText';
import effectsData from '../data/effects.json';
import itemsData from '../data/items.json';
import { equipmentSystem, type ItemDef } from '../systems/EquipmentSystem';
import { skillTreeSystem, type SkillNodeDef } from '../systems/SkillTreeSystem';
import { createNineSlicePanel } from './Panel9Slice';

export interface SkillEffectMeta {
  id: string;
  skillIds: string[];
  type: string;
  power?: number;
  powerPct?: number;
  rangePx?: number;
  cooldownMs?: number;
  energyCost?: number;
  ultCost?: number;
}

export interface ExtendedSkillNodeDef extends SkillNodeDef {
  energyCost?: number;
  maxLevel?: number;
  realityTh?: string;
  realityEn?: string;
  isUltimate?: boolean;
}

const EFFECTS = effectsData as SkillEffectMeta[];
const ITEMS = itemsData as ItemDef[];

function getEffectForSkill(skillId: string): SkillEffectMeta | undefined {
  return EFFECTS.find((e) => e.skillIds.includes(skillId));
}

function defaultClinicalReality(skill: SkillNodeDef, isEn: boolean): string {
  const tab = skill.treeTab ?? 'common';
  if (tab === 'xray') {
    return isEn
      ? 'In reality: Collimation and scapular positioning sharpen lung field clarity while cutting scattered patient dose.'
      : 'ในความจริง: การบีบลำแสง (Collimation) และจัดท่าสะบักช่วยให้ภาพปอดคมชัดและลดปริมาณรังสีกระเจิงต่อผู้ป่วย';
  }
  if (tab === 'ct') {
    return isEn
      ? 'In reality: Helical pitch & iterative reconstruction balance image noise against radiation dose (CTDIvol/DLP).'
      : 'ในความจริง: การปรับ Pitch และ Iterative Reconstruction ช่วยลดจุดรบกวน (Noise) โดยไม่ต้องเพิ่มปริมาณรังสีมากเกินไป';
  }
  if (tab === 'mri') {
    return isEn
      ? 'In reality: RF pulses, SAR limits, and cryogen/5-Gauss safety protect patients from thermal & projectile hazards.'
      : 'ในความจริง: การคุมค่า SAR และแนวเขต 5-Gauss ช่วยป้องกันอันตรายจากความร้อนคลื่นวิทยุและแรงดูดแม่เหล็ก';
  }
  if (tab === 'rt') {
    return isEn
      ? 'In reality: MLC shaping and isocenter verification maximize target conformity while sparing nearby OAR organs.'
      : 'ในความจริง: การจัดใบมีด MLC และตรวจ Isocenter ช่วยให้รังสีรักษาตรงก้อนเป้าหมายและถนอมอวัยวะข้างเคียง';
  }
  return isEn
    ? 'In reality: ALARA (Time, Distance, Shielding) and clear patient communication keep every exam safe and accurate.'
    : 'ในความจริง: หลัก ALARA (เวลา-ระยะทาง-กำบัง) และการสื่อสารกับผู้ป่วยช่วยให้ตรวจได้อย่างปลอดภัยและแม่นยำ';
}

/**
 * Reusable zoom=1 combat & skill-tree tooltip card supporting desktop hover and 400ms touch hold.
 * Displays Thai/EN name, level, dmg/power, CD, EN cost, range, effect, next-level preview, and "ในความจริง:".
 */
export class SkillTooltipView {
  private readonly scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, bag: SceneDisposalBag) {
    this.scene = scene;
    bag.trackCleanup(() => this.hide());
  }

  hide(): void {
    if (this.container) {
      for (const ch of this.container.list) ch.removeAllListeners();
      this.container.destroy(true);
      this.container = undefined;
    }
  }

  showForNormalAttack(anchorX: number, anchorY: number): void {
    const isEn = getLocale() === 'en';
    const e1 = getEffectForSkill('core.basic_hit1');
    const e3 = getEffectForSkill('core.basic_hit3');
    const p1 = Math.round((e1?.powerPct ?? 1) * 100);
    const p3 = Math.round((e3?.powerPct ?? 1.4) * 100);
    const range = e1?.rangePx ?? 180;
    const body = [
      isEn ? 'Normal Attack · 3-Hit Chain' : 'โจมตีปกติ · คอมโบ 3 จังหวะ',
      isEn
        ? `DMG: ${p1}% / ${p1}% / ${p3}% ATK  |  CD: 0.26s  |  EN: 0 (+3/hit)`
        : `พลัง: ${p1}% / ${p1}% / ${p3}% ATK  |  CD: 0.26 วิ  |  EN: 0 (+3/ฮิต)`,
      isEn ? `Range: ${range} px (Hold to chain)` : `ระยะ: ${range} px (กดค้างเพื่อโจมตีต่อเนื่อง)`,
      isEn
        ? 'Effect: Precision optical alignment pulse; 3rd hit deals bonus stagger.'
        : 'ผลลัพธ์: ยิงพัลส์จัดแนว 3 จังหวะ จังหวะที่ 3 สร้าง Stagger เพิ่มและฟื้น +3 EN ต่อการโดนเป้า',
      isEn
        ? 'In reality: Optical collimator light guides positioning with zero ionizing exposure.'
        : 'ในความจริง: แสงไฟ Collimator ใช้จัดแนวและขอบเขตภาพก่อนตรวจโดยไม่ปล่อยรังสีเอกซ์',
    ].join('\n');

    this.renderBox(
      anchorX,
      anchorY,
      isEn ? 'Collimator Pulse (Space / Click)' : 'ลำแสงจัดแนว Collimator (Space / คลิก)',
      body,
    );
  }

  showForUtility(itemId: string | null, count: number, anchorX: number, anchorY: number): void {
    const isEn = getLocale() === 'en';
    const def = itemId ? (equipmentSystem.getItem(itemId) ?? ITEMS.find((i) => i.id === itemId)) : undefined;
    const title = def
      ? `${isEn ? def.nameEn : def.nameTh} (×${count})`
      : isEn
        ? 'Utility Slot (Q / 7)'
        : 'ช่องไอเทมฉุกเฉิน (Q / 7)';
    const desc = def
      ? isEn
        ? def.descriptionEn
        : def.descriptionTh
      : isEn
        ? 'Equip a hospital ration or energy drink from Bag/Shop.'
        : 'พกอาหาร/เครื่องดื่มฟื้นฟูจากโรงพยาบาล (ซื้อหรือดรอปในดันเจี้ยน)';

    const body = [
      isEn
        ? `Stock: ${count}  |  CD: 12–20s  |  EN: 0  |  Range: Self`
        : `คงเหลือ: ${count} ชิ้น  |  CD: 12–20 วิ  |  EN: 0  |  ระยะ: ตนเอง`,
      desc,
      isEn
        ? 'In reality: Hydration & rest keep radiologic technologists alert during long shifts.'
        : 'ในความจริง: การพักดื่มน้ำและเติมพลังงานช่วยให้เจ้าหน้าที่รังสีทำงานได้อย่างแม่นยำปลอดภัยตลอดเวร',
    ].join('\n');

    this.renderBox(anchorX, anchorY, title, body);
  }

  showForSkill(
    skillId: string,
    anchorX: number,
    anchorY: number,
    opts: { level?: number; maxLevel?: number; lockReason?: string } = {},
  ): void {
    const def = skillTreeSystem.getSkill(skillId) as ExtendedSkillNodeDef | undefined;
    if (!def) {
      if (skillId === 'skill.combat.xray_overdrive') {
        const isEn = getLocale() === 'en';
        this.renderBox(
          anchorX,
          anchorY,
          isEn ? 'X-Ray Overdrive (Ultimate · 6/R)' : 'X-Ray Overdrive (อัลติเมต · 6/R)',
          isEn
            ? 'Wide precision pulse + heavy stagger damage.\nIn reality: High-output diagnostic pulse must remain strictly controlled.'
            : 'ปล่อยคลื่นโอเวอร์ไดรฟ์ความแม่นยำสูง สร้าง Stagger รุนแรงต่อบอส\nในความจริง: การใช้พลังงานสูงต้องควบคุมเวลาและขอบเขตอย่างเคร่งครัดตามหลัก ALARA',
        );
      }
      return;
    }
    const isEn = getLocale() === 'en';
    const eff = getEffectForSkill(skillId);
    const level = Math.max(1, opts.level ?? 1);
    const maxLevel = opts.maxLevel ?? def.maxLevel ?? (def.isUltimate ? 3 : 5);

    const basePct = eff?.powerPct ? Math.round(eff.powerPct * 100) : Math.round((eff?.power ?? 40) * 2.5);
    const curScale = skillTreeSystem.getSkillRankScaling(skillId, level);
    const nextScale = skillTreeSystem.getSkillRankScaling(skillId, level + 1);
    const dmgPct = Math.round(basePct * curScale.damageMult);
    const nextDmgPct = Math.round(basePct * nextScale.damageMult);
    const baseCdMs = eff?.cooldownMs ?? def.cooldownMs ?? 6000;
    const cdSec = ((baseCdMs * curScale.cooldownMult) / 1000).toFixed(1);
    const nextCdSec = ((baseCdMs * nextScale.cooldownMult) / 1000).toFixed(1);
    const baseEn = def.energyCost ?? eff?.energyCost ?? 0;
    const enCost = baseEn <= 0 ? 0 : Math.max(0, baseEn - curScale.energyReduction);
    const rangePx = eff?.rangePx ?? 140;

    const title = isEn ? `${def.nameEn} (Lv.${level}/${maxLevel})` : `${def.nameTh} (Lv.${level}/${maxLevel})`;
    const lines: string[] = [
      isEn
        ? `DMG/Pow: ${dmgPct}%  |  CD: ${cdSec}s  |  EN: ${enCost}  |  Range: ${rangePx} px`
        : `พลัง: ${dmgPct}%  |  CD: ${cdSec} วิ  |  EN: ${enCost}  |  ระยะ: ${rangePx} px`,
      isEn ? `Effect: ${def.descEn}` : `ผลลัพธ์: ${def.descTh}`,
    ];

    if (level < maxLevel) {
      lines.push(
        isEn
          ? `Next Lv.${level + 1}: Power ${dmgPct}% → ${nextDmgPct}% | CD ${nextCdSec}s${level + 1 === 4 && baseEn > 0 ? ' (-3 EN)' : ''}`
          : `เลเวลถัดไป Lv.${level + 1}: พลัง ${dmgPct}% → ${nextDmgPct}% | CD ${nextCdSec} วิ${level + 1 === 4 && baseEn > 0 ? ' (ลด -3 EN)' : ''}`,
      );
    } else {
      lines.push(isEn ? 'Max Level Reached' : 'ระดับสูงสุดแล้ว');
    }

    const reality = isEn ? def.realityEn : def.realityTh;
    lines.push(reality || defaultClinicalReality(def, isEn));

    if (opts.lockReason) {
      lines.push(`🔒 ${opts.lockReason}`);
    }

    this.renderBox(anchorX, anchorY, title, lines.join('\n'));
  }

  private renderBox(anchorX: number, anchorY: number, title: string, body: string): void {
    this.hide();
    if (!this.scene.scene.isActive()) return;

    const width = 340;
    const padX = 14;
    const padY = 12;

    const titleObj = createThaiText(this.scene, padX, padY, title, {
      preset: 'hud',
      fontSize: '13px',
      color: '#ffdb72',
      wrapWidth: width - padX * 2,
    });
    const bodyObj = createThaiText(this.scene, padX, padY + Math.max(22, titleObj.height + 4), body, {
      preset: 'caption',
      fontSize: '11px',
      color: '#eaf3ff',
      wrapWidth: width - padX * 2,
      lineSpacing: 3,
    });

    const height = Math.min(320, Math.max(110, Math.ceil(bodyObj.y + bodyObj.height + padY)));
    const x = Math.round(Phaser.Math.Clamp(anchorX - width / 2, 12, 1280 - width - 12));
    const y = Math.round(Phaser.Math.Clamp(anchorY - height - 10, 12, 720 - height - 12));

    const shield = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0).setOrigin(0).setInteractive();
    const bg = createNineSlicePanel(this.scene, 0, 0, width, height, 'navy');
    this.container = this.scene.add.container(x, y, [shield, bg, titleObj, bodyObj]).setDepth(92);
  }
}

/**
 * Attaches desktop hover + 400ms touch hold tooltip triggers to an interactive Phaser object
 * without leaking timers or letting taps fire after a long-press inspection.
 */
export function attachSkillTooltipTrigger(
  scene: Phaser.Scene,
  target: Phaser.GameObjects.GameObject,
  bag: SceneDisposalBag,
  onShow: () => void,
  onHide: () => void,
  onShortTap?: () => void,
): void {
  let holdTimer: Phaser.Time.TimerEvent | undefined;
  let longPressActive = false;
  let startX = 0;
  let startY = 0;

  const cancelHold = () => {
    holdTimer?.remove(false);
    holdTimer = undefined;
  };

  target.on('pointerover', (ptr: Phaser.Input.Pointer) => {
    if (!ptr.wasTouch) {
      onShow();
    }
  });

  target.on('pointerout', () => {
    cancelHold();
    longPressActive = false;
    onHide();
  });

  target.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
    startX = ptr.x;
    startY = ptr.y;
    longPressActive = false;
    cancelHold();
    if (ptr.wasTouch) {
      holdTimer = scene.time.delayedCall(400, () => {
        longPressActive = true;
        onShow();
      });
      bag.trackTimer(holdTimer);
    }
  });

  target.on('pointermove', (ptr: Phaser.Input.Pointer) => {
    if (holdTimer && Math.hypot(ptr.x - startX, ptr.y - startY) > 14) {
      cancelHold();
    }
  });

  target.on('pointerup', (ptr: Phaser.Input.Pointer) => {
    cancelHold();
    if (longPressActive) {
      longPressActive = false;
      onHide();
      return;
    }
    if (!ptr.wasTouch || Math.hypot(ptr.x - startX, ptr.y - startY) <= 18) {
      onShortTap?.();
    }
  });
}
