/**
 * Shared orthogonal collision grid & A* pathfinder used identically by
 * tools/validate-maps.ts (BFS reachability checks) and HospitalWorldScene (click/tap-to-walk).
 */
export interface TiledLayer {
  name: string;
  type: 'tilelayer' | 'objectgroup';
  width?: number;
  height?: number;
  visible?: boolean;
  data?: number[];
  objects?: Array<{
    id: number;
    name: string;
    type: string;
    x: number;
    y: number;
    width: number;
    height: number;
    properties?: Array<{ name: string; type: string; value: unknown }>;
  }>;
}

export interface TiledMapData {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: TiledLayer[];
}

export interface WalkGrid {
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  blocked: Uint8Array;
}

/** Builds a binary walkability grid (1 = blocked, 0 = walkable) from a Tiled map's Collision layer. */
export function buildWalkGrid(map: TiledMapData): WalkGrid {
  const collisionLayer = map.layers.find((layer) => layer.name === 'Collision' && layer.type === 'tilelayer');
  if (!collisionLayer || !collisionLayer.data) {
    throw new Error('Map is missing required Collision tilelayer with data');
  }
  if (collisionLayer.data.length !== map.width * map.height) {
    throw new Error(
      `Collision layer data length (${collisionLayer.data.length}) does not match map size ${map.width}x${map.height}`,
    );
  }
  const blocked = new Uint8Array(map.width * map.height);
  for (let i = 0; i < collisionLayer.data.length; i++) {
    blocked[i] = collisionLayer.data[i] !== 0 ? 1 : 0;
  }
  return {
    width: map.width,
    height: map.height,
    tileWidth: map.tilewidth,
    tileHeight: map.tileheight,
    blocked,
  };
}

export function worldToTile(grid: WalkGrid, wx: number, wy: number): { tx: number; ty: number } {
  return {
    tx: Math.max(0, Math.min(grid.width - 1, Math.floor(wx / grid.tileWidth))),
    ty: Math.max(0, Math.min(grid.height - 1, Math.floor(wy / grid.tileHeight))),
  };
}

export function tileToWorldCenter(grid: WalkGrid, tx: number, ty: number): { x: number; y: number } {
  return {
    x: (tx + 0.5) * grid.tileWidth,
    y: (ty + 0.5) * grid.tileHeight,
  };
}

export function isTileBlocked(grid: WalkGrid, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height) return true;
  return grid.blocked[ty * grid.width + tx] === 1;
}

/** Returns all tile indices reachable via 4-way BFS starting from the origin tile. */
export function computeReachableTiles(grid: WalkGrid, startTx: number, startTy: number): Set<number> {
  const visited = new Set<number>();
  if (isTileBlocked(grid, startTx, startTy)) return visited;
  const startIdx = startTy * grid.width + startTx;
  const queue: number[] = [startIdx];
  visited.add(startIdx);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const cx = idx % grid.width;
    const cy = Math.floor(idx / grid.width);
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (isTileBlocked(grid, nx, ny)) continue;
      const nIdx = ny * grid.width + nx;
      if (!visited.has(nIdx)) {
        visited.add(nIdx);
        queue.push(nIdx);
      }
    }
  }
  return visited;
}

/** Finds an orthogonal A* tile path (returns world centers, omitting start tile). */
export function findGridPath(
  grid: WalkGrid,
  startWorld: { x: number; y: number },
  goalWorld: { x: number; y: number },
): Array<{ x: number; y: number }> {
  const start = worldToTile(grid, startWorld.x, startWorld.y);
  const goal = worldToTile(grid, goalWorld.x, goalWorld.y);
  if (isTileBlocked(grid, start.tx, start.ty) || isTileBlocked(grid, goal.tx, goal.ty)) {
    return [];
  }
  const startIdx = start.ty * grid.width + start.tx;
  const goalIdx = goal.ty * grid.width + goal.tx;
  if (startIdx === goalIdx) return [];

  const total = grid.width * grid.height;
  const gScore = new Float64Array(total).fill(Infinity);
  const fScore = new Float64Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const open = new Set<number>([startIdx]);
  const closed = new Uint8Array(total);

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.abs(goal.tx - start.tx) + Math.abs(goal.ty - start.ty);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (open.size > 0) {
    let current = -1;
    let lowestF = Infinity;
    for (const candidate of open) {
      if (fScore[candidate] < lowestF) {
        lowestF = fScore[candidate];
        current = candidate;
      }
    }
    if (current === -1) break;
    if (current === goalIdx) {
      const path: Array<{ x: number; y: number }> = [];
      let cursor = current;
      while (cursor !== -1 && cursor !== startIdx) {
        const tx = cursor % grid.width;
        const ty = Math.floor(cursor / grid.width);
        path.push(tileToWorldCenter(grid, tx, ty));
        cursor = cameFrom[cursor];
      }
      path.reverse();
      return path;
    }

    open.delete(current);
    closed[current] = 1;
    const cx = current % grid.width;
    const cy = Math.floor(current / grid.width);

    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (isTileBlocked(grid, nx, ny)) continue;
      const nIdx = ny * grid.width + nx;
      if (closed[nIdx] === 1) continue;
      const tentativeG = gScore[current] + 1;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.abs(goal.tx - nx) + Math.abs(goal.ty - ny);
        open.add(nIdx);
      }
    }
  }

  return [];
}
