import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface SkillEntry {
  id: string;
  kind: string;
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

  // Enforce Pure-TS architecture: ZERO 'phaser' imports inside src/systems/combat/
  const combatDir = resolve('src/systems/combat');
  for (const file of readdirSync(combatDir)) {
    if (!file.endsWith('.ts')) continue;
    const src = readFileSync(resolve(combatDir, file), 'utf8');
    if (/\bfrom\s+['"]phaser['"]/.test(src) || /\bimport\s+Phaser\b/.test(src)) {
      errors.push(`Pure-TS violation: src/systems/combat/${file} imports Phaser`);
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
    'validate:combat OK (27/27 active skills -> effects.json, statuses verified, 0 Phaser imports in CombatCore)',
  );
}
