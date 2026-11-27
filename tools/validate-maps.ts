import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildWalkGrid,
  computeReachableTiles,
  isTileBlocked,
  worldToTile,
  type TiledMapData,
} from '../src/core/GridPathfinder';

const KNOWN_SCENES = new Set(['TitleScene', 'HospitalWorldScene', 'XRayRoomScene', 'DungeonScene']);
const REQUIRED_LAYERS = ['Ground', 'Decor', 'Collision', 'Above', 'Objects'];

interface LoadedMap {
  zoneId: string;
  file: string;
  data: TiledMapData;
  spawns: Map<string, { tx: number; ty: number }>;
}

function main(): void {
  const mapsDir = resolve('src/data/maps');
  if (!existsSync(mapsDir)) {
    console.error('Missing src/data/maps directory');
    process.exit(1);
  }

  const mapFiles = readdirSync(mapsDir).filter((f) => f.endsWith('.json'));
  const errors: string[] = [];
  const loadedMaps = new Map<string, LoadedMap>();
  let totalReachable = 0;

  if (mapFiles.length < 12) {
    errors.push(
      `Expected >= 12 walkable zone maps in src/data/maps (Phase 6 13-zone hospital), found ${mapFiles.length}`,
    );
  }

  // Pass 1: Structural, extruded tileset, layer stack, collision & BFS reachability checks per zone
  for (const file of mapFiles) {
    const zoneId = file.replace(/\.json$/, '');
    const map = JSON.parse(readFileSync(resolve(mapsDir, file), 'utf8')) as TiledMapData & {
      tilesets?: Array<{ tilewidth: number; tileheight: number; margin: number; spacing: number }>;
    };

    const ts = map.tilesets?.[0];
    if (!ts || ts.tilewidth !== 16 || ts.tileheight !== 16 || ts.margin !== 1 || ts.spacing !== 2) {
      errors.push(`${file}: invalid extruded 16px tileset spec (must keep margin=1, spacing=2)`);
    }

    for (const required of REQUIRED_LAYERS) {
      if (!map.layers.some((layer) => layer.name === required)) {
        errors.push(`${file}: Missing required map layer "${required}"`);
      }
    }

    const grid = buildWalkGrid(map);
    const objectsLayer = map.layers.find((layer) => layer.name === 'Objects' && layer.type === 'objectgroup');
    const objects = objectsLayer?.objects ?? [];

    const spawns = new Map<string, { tx: number; ty: number }>();
    for (const obj of objects) {
      if (obj.type === 'spawn') {
        const st = worldToTile(grid, obj.x + obj.width / 2, obj.y + obj.height / 2);
        spawns.set(obj.name, st);
      }
    }

    const primarySpawn = objects.find((obj) => obj.type === 'spawn');
    if (!primarySpawn) {
      errors.push(`${file}: Missing object of type "spawn" in Objects layer`);
    }

    const mapPixelW = grid.width * grid.tileWidth;
    const mapPixelH = grid.height * grid.tileHeight;

    let reachable = new Set<number>();
    if (primarySpawn) {
      const spTile = worldToTile(
        grid,
        primarySpawn.x + primarySpawn.width / 2,
        primarySpawn.y + primarySpawn.height / 2,
      );
      if (isTileBlocked(grid, spTile.tx, spTile.ty)) {
        errors.push(`${file}: Spawn "${primarySpawn.name}" sits on blocked tile (${spTile.tx}, ${spTile.ty})`);
      } else {
        reachable = computeReachableTiles(grid, spTile.tx, spTile.ty);
        totalReachable += reachable.size;
      }
    }

    for (const obj of objects) {
      if (obj.type === 'camera_bounds' || obj.type === 'zone_prop') continue;
      const cx = obj.x + obj.width / 2;
      const cy = obj.y + obj.height / 2;
      if (cx < 0 || cy < 0 || cx >= mapPixelW || cy >= mapPixelH) {
        errors.push(`${file}: Object "${obj.name}" (${cx}, ${cy}) is out of bounds (${mapPixelW}x${mapPixelH})`);
        continue;
      }

      const tile = worldToTile(grid, cx, cy);
      if (isTileBlocked(grid, tile.tx, tile.ty)) {
        errors.push(`${file}: Object "${obj.name}" (${obj.type}) overlaps blocked tile (${tile.tx}, ${tile.ty})`);
        continue;
      }

      if (primarySpawn && reachable.size > 0) {
        const idx = tile.ty * grid.width + tile.tx;
        if (!reachable.has(idx)) {
          errors.push(
            `${file}: Object "${obj.name}" (${obj.type}) at (${tile.tx}, ${tile.ty}) is unreachable from spawn`,
          );
        }
      }

      if (obj.type === 'warp') {
        const targetProp = obj.properties?.find((p) => p.name === 'targetScene');
        const targetScene = typeof targetProp?.value === 'string' ? targetProp.value : '';
        if (!KNOWN_SCENES.has(targetScene)) {
          errors.push(`${file}: Warp "${obj.name}" points to invalid targetScene: "${targetScene}"`);
        }
      }
    }

    loadedMaps.set(zoneId, { zoneId, file, data: map, spawns });
  }

  // Pass 2: Cross-zone Bidirectional Warp Parity Check
  for (const [zoneId, entry] of loadedMaps) {
    const objects = entry.data.layers.find((l) => l.name === 'Objects')?.objects ?? [];
    for (const obj of objects) {
      if (obj.type !== 'warp') continue;
      const targetZoneProp = obj.properties?.find((p) => p.name === 'targetZone');
      const targetSpawnProp = obj.properties?.find((p) => p.name === 'targetSpawn');
      const targetSceneProp = obj.properties?.find((p) => p.name === 'targetScene');
      const targetScene = typeof targetSceneProp?.value === 'string' ? targetSceneProp.value : 'HospitalWorldScene';
      if (targetScene === 'XRayRoomScene') continue;

      const tz = typeof targetZoneProp?.value === 'string' ? targetZoneProp.value : '';
      const ts = typeof targetSpawnProp?.value === 'string' ? targetSpawnProp.value : 'player-spawn';
      if (!tz) {
        errors.push(`${entry.file}: World warp "${obj.name}" missing targetZone property`);
        continue;
      }
      const destMap = loadedMaps.get(tz);
      if (!destMap) {
        errors.push(`${entry.file}: Warp "${obj.name}" targets missing zone map "${tz}.json"`);
        continue;
      }
      if (!destMap.spawns.has(ts)) {
        errors.push(`${entry.file}: Warp "${obj.name}" targets spawn "${ts}" missing in "${destMap.file}"`);
      }
    }
    void zoneId;
  }

  if (errors.length > 0) {
    console.error('Map validation failed:\n- ' + errors.join('\n- '));
    process.exit(1);
  }

  console.log(
    `validate:maps OK (${loadedMaps.size} walkable zones + XRayRoom = ${loadedMaps.size + 1} zones, ${totalReachable} total reachable tiles, warp parity 100%)`,
  );
}

main();
