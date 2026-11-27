import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildWalkGrid,
  computeReachableTiles,
  isTileBlocked,
  worldToTile,
  type TiledMapData,
} from '../src/core/GridPathfinder';

const KNOWN_SCENES = new Set(['TitleScene', 'HospitalWorldScene', 'XRayRoomScene']);
const REQUIRED_LAYERS = ['Ground', 'Decor', 'Collision', 'Above', 'Objects'];

function main(): void {
  const mapPath = resolve('src/data/maps/hospital.json');
  if (!existsSync(mapPath)) {
    console.error('Missing src/data/maps/hospital.json');
    process.exit(1);
  }

  const map = JSON.parse(readFileSync(mapPath, 'utf8')) as TiledMapData;
  const errors: string[] = [];

  for (const required of REQUIRED_LAYERS) {
    if (!map.layers.some((layer) => layer.name === required)) {
      errors.push(`Missing required map layer: ${required}`);
    }
  }

  const grid = buildWalkGrid(map);
  const objectsLayer = map.layers.find((layer) => layer.name === 'Objects' && layer.type === 'objectgroup');
  const objects = objectsLayer?.objects ?? [];

  const spawn = objects.find((obj) => obj.type === 'spawn');
  if (!spawn) {
    errors.push('Missing object of type "spawn" in Objects layer');
  }

  const mapPixelW = grid.width * grid.tileWidth;
  const mapPixelH = grid.height * grid.tileHeight;

  let reachable = new Set<number>();
  if (spawn) {
    const spTile = worldToTile(grid, spawn.x + spawn.width / 2, spawn.y + spawn.height / 2);
    if (isTileBlocked(grid, spTile.tx, spTile.ty)) {
      errors.push(`Spawn (${spawn.name}) sits on blocked tile (${spTile.tx}, ${spTile.ty})`);
    } else {
      reachable = computeReachableTiles(grid, spTile.tx, spTile.ty);
    }
  }

  for (const obj of objects) {
    if (obj.type === 'camera_bounds') continue;
    const cx = obj.x + obj.width / 2;
    const cy = obj.y + obj.height / 2;
    if (cx < 0 || cy < 0 || cx >= mapPixelW || cy >= mapPixelH) {
      errors.push(`Object "${obj.name}" (${cx}, ${cy}) is out of map bounds (${mapPixelW}x${mapPixelH})`);
      continue;
    }

    const tile = worldToTile(grid, cx, cy);
    if (isTileBlocked(grid, tile.tx, tile.ty)) {
      errors.push(`Object "${obj.name}" (${obj.type}) overlaps blocked collision tile (${tile.tx}, ${tile.ty})`);
      continue;
    }

    if (spawn && reachable.size > 0) {
      const idx = tile.ty * grid.width + tile.tx;
      if (!reachable.has(idx)) {
        errors.push(`Object "${obj.name}" (${obj.type}) at tile (${tile.tx}, ${tile.ty}) is unreachable from spawn`);
      }
    }

    if (obj.type === 'warp') {
      const targetProp = obj.properties?.find((p) => p.name === 'targetScene');
      const targetScene = typeof targetProp?.value === 'string' ? targetProp.value : '';
      if (!KNOWN_SCENES.has(targetScene)) {
        errors.push(`Warp "${obj.name}" points to invalid targetScene: "${targetScene}"`);
      }
    }
  }

  if (errors.length > 0) {
    console.error('Map validation failed:\n- ' + errors.join('\n- '));
    process.exit(1);
  }

  console.log(
    `validate:maps OK (${grid.width}x${grid.height} tiles @ ${grid.tileWidth}px, ${objects.length} objects, ${reachable.size} reachable tiles)`,
  );
}

main();
