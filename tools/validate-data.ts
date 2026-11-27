import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { TiledMapData } from '../src/core/GridPathfinder';

interface ManifestAsset {
  key: string;
  type: string;
  path: string;
  atlasJson?: string;
}

interface ManifestData {
  maxTotalBytes: number;
  fonts: Array<{ key: string; path: string; family: string }>;
  assets: ManifestAsset[];
}

interface SkillNode {
  id: string;
  branch: string;
  treeTab?: string;
  mvpV1?: boolean;
  tier: number;
  cost: number;
  prereqs: string[];
  effect: { type: string; value: number };
}

interface QuestDef {
  id: string;
  prereqs: string[];
  targetMarkerId: string;
  objectives: Array<{
    id: string;
    type: string;
    targetId?: string;
    caseId?: string;
    itemId?: string;
    lessonId?: string;
  }>;
  rewards: { items?: string[]; unlocksQuests?: string[] };
}

interface DialogueData {
  nodes: Record<
    string,
    { speakerId: string; text: string; choices?: Array<{ id: string; nextNodeId: string | null; actions?: string[] }> }
  >;
}

function readJson<T>(relPath: string): T {
  const fullPath = resolve(relPath);
  if (!existsSync(fullPath)) {
    throw new Error(`Missing required data file: ${relPath}`);
  }
  return JSON.parse(readFileSync(fullPath, 'utf8')) as T;
}

function walkBytes(dirPath: string): number {
  if (!existsSync(dirPath)) return 0;
  let total = 0;
  for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
    const full = resolve(dirPath, entry.name);
    if (entry.isDirectory()) total += walkBytes(full);
    else total += statSync(full).size;
  }
  return total;
}

function main(): void {
  const errors: string[] = [];

  const manifest = readJson<ManifestData>('src/data/assets.manifest.json');
  const seenKeys = new Set<string>();
  for (const font of manifest.fonts) {
    if (seenKeys.has(font.key)) errors.push(`Duplicate font manifest key: ${font.key}`);
    seenKeys.add(font.key);
    if (!existsSync(resolve('public', font.path))) {
      errors.push(`Missing font asset in public/: ${font.path}`);
    }
  }
  for (const asset of manifest.assets) {
    if (seenKeys.has(asset.key)) errors.push(`Duplicate manifest key: ${asset.key}`);
    seenKeys.add(asset.key);
    if (!existsSync(resolve('public', asset.path))) {
      errors.push(`Missing public asset: ${asset.path}`);
    }
    if (asset.atlasJson && !existsSync(resolve('public', asset.atlasJson))) {
      errors.push(`Missing atlasJson file: ${asset.atlasJson}`);
    }
  }

  const totalAssetBytes = walkBytes(resolve('public/assets'));
  if (totalAssetBytes > manifest.maxTotalBytes) {
    errors.push(`public/assets exceeds maxTotalBytes budget: ${totalAssetBytes} > ${manifest.maxTotalBytes}`);
  }

  const items = readJson<Array<{ id: string }>>('src/data/items.json');
  const itemIds = new Set(items.map((i) => i.id));

  const skills = readJson<SkillNode[]>('src/data/skills.json');
  const skillMap = new Map<string, SkillNode>();
  for (const s of skills) {
    if (skillMap.has(s.id)) errors.push(`Duplicate skill id: ${s.id}`);
    skillMap.set(s.id, s);
  }
  const v1Skills = skills.filter((s) => s.mvpV1 !== false);
  if (v1Skills.length !== 30) {
    errors.push(`Expected exact 30 mvpV1 skills (6 Common + 4x6 Spec), found ${v1Skills.length}`);
  }
  if (skills.length !== 76) {
    errors.push(`Expected exact 76 total Phase 6 skills (12 Common + 4x16 Spec), found ${skills.length}`);
  }
  for (const s of skills) {
    for (const prereq of s.prereqs) {
      if (!skillMap.has(prereq)) errors.push(`Skill ${s.id} references unknown prereq: ${prereq}`);
    }
  }
  // Cycle detection DFS on skill graph
  const state = new Map<string, 0 | 1 | 2>();
  const dfsCycle = (id: string): boolean => {
    state.set(id, 1);
    const node = skillMap.get(id);
    if (node) {
      for (const prereq of node.prereqs) {
        const s = state.get(prereq) ?? 0;
        if (s === 1) return true;
        if (s === 0 && dfsCycle(prereq)) return true;
      }
    }
    state.set(id, 2);
    return false;
  };
  for (const s of skills) {
    if ((state.get(s.id) ?? 0) === 0 && dfsCycle(s.id)) {
      errors.push(`Cycle detected in skill tree prerequisites involving: ${s.id}`);
    }
  }

  const lessons =
    readJson<Array<{ id: string; quiz: Array<{ answerIndex: number; choicesTh: string[]; choicesEn: string[] }> }>>(
      'src/data/lessons.json',
    );
  const lessonIds = new Set(lessons.map((l) => l.id));
  for (const l of lessons) {
    for (const q of l.quiz) {
      if (q.choicesTh.length < 2 || q.choicesEn.length !== q.choicesTh.length) {
        errors.push(`Lesson ${l.id} has mismatched bilingual quiz choices`);
      }
      if (q.answerIndex < 0 || q.answerIndex >= q.choicesTh.length) {
        errors.push(`Lesson ${l.id} has invalid quiz answerIndex: ${q.answerIndex}`);
      }
    }
  }

  const caseFiles = readdirSync(resolve('src/data/cases')).filter((f) => f.endsWith('.json'));
  const caseIds = new Set<string>();
  for (const cf of caseFiles) {
    const cDef = readJson<{ id: string }>(`src/data/cases/${cf}`);
    caseIds.add(cDef.id);
  }
  if (caseIds.size < 8) {
    errors.push(`Expected >= 8 clinical cases (including Skull Caldwell & L-Spine AP), found ${caseIds.size}`);
  }

  const map = readJson<TiledMapData>('src/data/maps/hospital.json');
  const mapObjectNames = new Set(
    (map.layers.find((l) => l.name === 'Objects' && l.type === 'objectgroup')?.objects ?? []).map((o) => o.name),
  );

  const quests = readJson<QuestDef[]>('src/data/quests.json');
  const questIds = new Set(quests.map((q) => q.id));
  for (const q of quests) {
    for (const prereq of q.prereqs) {
      if (!questIds.has(prereq)) errors.push(`Quest ${q.id} references unknown prereq: ${prereq}`);
    }
    if (!mapObjectNames.has(q.targetMarkerId)) {
      errors.push(`Quest ${q.id} targetMarkerId "${q.targetMarkerId}" missing from hospital.json Objects`);
    }
    for (const obj of q.objectives) {
      if (obj.itemId && !itemIds.has(obj.itemId)) errors.push(`Quest ${q.id} unknown itemId: ${obj.itemId}`);
      if (obj.caseId && !caseIds.has(obj.caseId)) errors.push(`Quest ${q.id} unknown caseId: ${obj.caseId}`);
      if (obj.lessonId && !lessonIds.has(obj.lessonId)) errors.push(`Quest ${q.id} unknown lessonId: ${obj.lessonId}`);
    }
    for (const rewardItem of q.rewards.items ?? []) {
      if (!itemIds.has(rewardItem)) errors.push(`Quest ${q.id} unknown reward item: ${rewardItem}`);
    }
    for (const unlockQ of q.rewards.unlocksQuests ?? []) {
      if (!questIds.has(unlockQ)) errors.push(`Quest ${q.id} unlocks unknown quest: ${unlockQ}`);
    }
  }

  const dialogueTh = readJson<DialogueData>('src/data/dialogue.th.json');
  const dialogueEn = readJson<DialogueData>('src/data/dialogue.en.json');
  const thKeys = Object.keys(dialogueTh.nodes);
  const enKeys = Object.keys(dialogueEn.nodes);
  for (const k of thKeys) {
    if (!dialogueEn.nodes[k]) errors.push(`dialogue.en.json missing node "${k}" present in dialogue.th.json`);
  }
  for (const k of enKeys) {
    if (!dialogueTh.nodes[k]) errors.push(`dialogue.th.json missing node "${k}" present in dialogue.en.json`);
  }

  for (const [lang, data] of [
    ['th', dialogueTh],
    ['en', dialogueEn],
  ] as const) {
    for (const [nodeId, node] of Object.entries(data.nodes)) {
      for (const ch of node.choices ?? []) {
        if (ch.nextNodeId && !data.nodes[ch.nextNodeId]) {
          errors.push(`dialogue.${lang}.json node ${nodeId} choice ${ch.id} targets missing node: ${ch.nextNodeId}`);
        }
        for (const action of ch.actions ?? []) {
          const [kind, arg1] = action.split(':');
          if (
            (kind === 'startQuest' || kind === 'turnInQuest' || kind === 'completeObjective') &&
            !questIds.has(arg1)
          ) {
            errors.push(`dialogue.${lang}.json ${nodeId} action "${action}" references unknown quest: ${arg1}`);
          }
          if (kind === 'giveItem' && !itemIds.has(arg1)) {
            errors.push(`dialogue.${lang}.json ${nodeId} action "${action}" references unknown item: ${arg1}`);
          }
        }
      }
    }
  }

  const achievements = readJson<Array<{ id: string }>>('src/data/achievements.json');
  if (achievements.length < 8) {
    errors.push(`Expected >= 8 achievements, found ${achievements.length}`);
  }

  // Validate Phase 3 Zone, Shop, Recipe & QA catalogs
  const zones = readJson<Array<{ id: string; tier: string }>>('src/data/zones.json');
  const zoneIds = new Set(zones.map((z) => z.id));
  if (zones.filter((z) => z.tier === 'early').length < 9) {
    errors.push(`Expected >= 9 early zones in zones.json`);
  }

  const shops =
    readJson<Array<{ id: string; zoneId: string; stock: Array<{ itemId: string; price: number }> }>>(
      'src/data/shops.json',
    );
  if (shops.length < 7) errors.push(`Expected 7 shops in shops.json, found ${shops.length}`);
  for (const sh of shops) {
    if (!zoneIds.has(sh.zoneId)) errors.push(`Shop ${sh.id} references unknown zoneId: ${sh.zoneId}`);
    for (const st of sh.stock) {
      if (!itemIds.has(st.itemId)) errors.push(`Shop ${sh.id} references unknown itemId: ${st.itemId}`);
      if (st.price <= 0) errors.push(`Shop ${sh.id} item ${st.itemId} has non-positive price`);
    }
  }

  const recipes =
    readJson<Array<{ id: string; resultItemId: string; ingredients: Array<{ itemId: string; qty: number }> }>>(
      'src/data/recipes.json',
    );
  for (const r of recipes) {
    if (!itemIds.has(r.resultItemId)) errors.push(`Recipe ${r.id} unknown resultItemId: ${r.resultItemId}`);
    for (const ing of r.ingredients) {
      if (!itemIds.has(ing.itemId)) errors.push(`Recipe ${r.id} unknown ingredient: ${ing.itemId}`);
    }
  }

  const qaCases = readJson<
    Array<{
      id: string;
      correctIndex: number;
      choicesTh: string[];
      choicesEn: string[];
      rewards: { items: string[] };
    }>
  >('src/data/qaCases.json');
  for (const qa of qaCases) {
    if (qa.correctIndex < 0 || qa.correctIndex >= qa.choicesTh.length || qa.choicesTh.length !== qa.choicesEn.length) {
      errors.push(`QA case ${qa.id} has invalid bilingual choices or correctIndex`);
    }
    for (const rItem of qa.rewards.items) {
      if (!itemIds.has(rItem)) errors.push(`QA case ${qa.id} unknown reward item: ${rItem}`);
    }
  }

  // Validate Phase 4 Dungeons & AI Clinical Fellows
  const dungeons = readJson<
    Array<{
      id: string;
      stages: Array<{ stage: number; enemies: Array<{ id: string }> }>;
      clinicalBursts: Array<{ id: string; correctIndex: number; choicesTh: string[]; choicesEn: string[] }>;
      rewards: { rarePool: string[]; codexCardId?: string };
    }>
  >('src/data/dungeons.json');
  if (dungeons.length !== 5)
    errors.push(`Expected exact 5 endgame dungeons in dungeons.json, found ${dungeons.length}`);
  for (const dg of dungeons) {
    if (dg.stages.length < 4) errors.push(`Dungeon ${dg.id} expected 4 stages`);
    for (const b of dg.clinicalBursts) {
      if (b.correctIndex < 0 || b.correctIndex >= b.choicesTh.length || b.choicesTh.length !== b.choicesEn.length) {
        errors.push(`Dungeon ${dg.id} burst ${b.id} has invalid choices`);
      }
    }
    for (const rId of dg.rewards.rarePool) {
      if (!itemIds.has(rId)) errors.push(`Dungeon ${dg.id} unknown rarePool item: ${rId}`);
    }
    if (dg.rewards.codexCardId && !itemIds.has(dg.rewards.codexCardId)) {
      errors.push(`Dungeon ${dg.id} unknown codexCardId: ${dg.rewards.codexCardId}`);
    }
  }

  const fellows = readJson<Array<{ id: string; role: string }>>('src/data/fellows.json');
  if (fellows.length < 3) errors.push(`Expected >= 3 AI Clinical Fellows in fellows.json, found ${fellows.length}`);

  if (errors.length > 0) {
    console.error('Data validation failed:\n- ' + errors.join('\n- '));
    process.exit(1);
  }

  console.log(
    `validate:data OK (${manifest.assets.length} assets, ${(totalAssetBytes / 1024).toFixed(1)} KB, ${skills.length} skills, ${quests.length} quests, ${lessons.length} lessons, ${achievements.length} achievements)`,
  );
}

main();
