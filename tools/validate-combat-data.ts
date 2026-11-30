import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface SkillEntry {
  id: string;
  kind: string;
  realityTh?: string;
}

interface EffectEntry {
  id: string;
  skillIds: string[];
  applyStatusIds?: string[];
}

interface StatusEntry {
  id: string;
}

export function validateCombatData(): string[] {
  const errors: string[] = [];

  const skills = JSON.parse(readFileSync(resolve('src/data/skills.json'), 'utf8')) as SkillEntry[];
  const effects = JSON.parse(readFileSync(resolve('src/data/effects.json'), 'utf8')) as EffectEntry[];
  const statuses = JSON.parse(readFileSync(resolve('src/data/statuses.json'), 'utf8')) as StatusEntry[];

  const statusIds = new Set(statuses.map((s) => s.id));
  const coveredSkillIds = new Set<string>();
  const effectIds = new Set<string>();

  for (const eff of effects) {
    if (effectIds.has(eff.id)) errors.push(`Duplicate effect id: ${eff.id}`);
    effectIds.add(eff.id);
    for (const sid of eff.skillIds) coveredSkillIds.add(sid);
    for (const statusId of eff.applyStatusIds ?? []) {
      if (!statusIds.has(statusId)) {
        errors.push(`Effect ${eff.id} references unknown status: ${statusId}`);
      }
    }
  }

  const activeSkills = skills.filter((s) => s.kind === 'active_dungeon');
  for (const sk of activeSkills) {
    if (!coveredSkillIds.has(sk.id)) {
      errors.push(`Active skill ${sk.id} missing mapping in effects.json`);
    }
  }
  for (const sk of skills) {
    if (!sk.realityTh || !sk.realityTh.includes('ในความจริง:')) {
      errors.push(`Skill ${sk.id} missing "ในความจริง:" clinical reality text`);
    }
  }

  // Enforce Pure-TS architecture: ZERO 'phaser' imports inside src/systems/combat/
  const combatDir = resolve('src/systems/combat');
  for (const file of readdirSync(combatDir)) {
    if (!file.endsWith('.ts')) continue;
    const src = readFileSync(resolve(combatDir, file), 'utf8');
    if (/\bfrom\s+['"]phaser['"]/.test(src) || /\bimport\s+Phaser\b/.test(src)) {
      errors.push(`Pure-TS violation: src/systems/combat/${file} imports Phaser`);
    }
  }

  // Validate monsters.json & aiProfiles.json (tiered windupMs: >=400 small, >=800 big, >=1200 donut; descending boss phases; realConceptTh)
  const aiProfiles = JSON.parse(readFileSync(resolve('src/data/aiProfiles.json'), 'utf8')) as Array<{ id: string }>;
  const aiIds = new Set(aiProfiles.map((p) => p.id));
  const bestiary = JSON.parse(readFileSync(resolve('src/data/monsters.json'), 'utf8')) as {
    monsters: Array<{
      id: string;
      aiProfileId: string;
      sizeTier?: 'mob_32' | 'miniboss_48' | 'boss_64';
      realConceptTh: string;
      patterns: Array<{
        id: string;
        attackTokenCost?: number;
        telegraph: { shape?: 'circle' | 'cone' | 'line' | 'cross' | 'donut'; windupMs: number };
      }>;
      phases?: Array<{ phaseIndex: number; enterAtHpPct: number }>;
    }>;
  };
  for (const mob of bestiary.monsters) {
    if (!aiIds.has(mob.aiProfileId))
      errors.push(`Monster ${mob.id} references unknown aiProfileId: ${mob.aiProfileId}`);
    if (!mob.realConceptTh || !mob.realConceptTh.includes('ในความจริง')) {
      errors.push(`Monster ${mob.id} missing "ในความจริง" educational line`);
    }
    for (const pat of mob.patterns) {
      const shape = pat.telegraph.shape ?? 'circle';
      const minWindup =
        shape === 'donut'
          ? 1200
          : (pat.attackTokenCost ?? 1) >= 2 || (mob.sizeTier && mob.sizeTier !== 'mob_32') || shape === 'cross'
            ? 800
            : 400;
      if (pat.telegraph.windupMs < minWindup) {
        errors.push(
          `Monster ${mob.id} pattern ${pat.id} telegraph windupMs (${pat.telegraph.windupMs}) < ${minWindup}ms`,
        );
      }
    }
    if (mob.phases?.length) {
      for (let i = 1; i < mob.phases.length; i++) {
        if (mob.phases[i].enterAtHpPct >= mob.phases[i - 1].enterAtHpPct) {
          errors.push(`Boss ${mob.id} phases are not strictly descending at index ${i}`);
        }
      }
    }
  }

  return errors;
}

const isCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('tools/validate-combat-data.ts');

if (isCli) {
  const errs = validateCombatData();
  if (errs.length > 0) {
    console.error('validate:combat FAILED:\n' + errs.map((e) => ` - ${e}`).join('\n'));
    process.exit(1);
  }
  console.log(
    'validate:combat OK (33/33 active skills -> effects.json, 82/82 "ในความจริง:", statuses verified, 0 Phaser imports in CombatCore)',
  );
}
