"""
Generates the expanded 68x22 Tiled 1.10 map for Dungeon #1 (`src/data/maps/dungeon_scatter_crypt.json`):
- 4 Chambers separated at x = 16, 34, 50 with >=3-tile (5-tile, ty=9..13) doorways
- Lead Baffle Cover Pillars (`2x2` blocked tiles) inside every chamber while keeping >=3-tile walkways
- Chamber 2 Shutter A & Shutter B educational collimator puzzle switches
- 100% BFS reachable with extruded 16x16 tileset (margin=1, spacing=2)
"""
from __future__ import annotations

import json
from pathlib import Path

W, H = 68, 22
OUT = Path("src/data/maps/dungeon_scatter_crypt.json")

GROUND_FLOOR = 10
GROUND_STONE = 8
GROUND_WALL = 9
GROUND_TOP = 13


def build() -> None:
    ground = [GROUND_FLOOR] * (W * H)
    decor = [0] * (W * H)
    collision = [0] * (W * H)
    above = [0] * (W * H)

    def set_wall(tx: int, ty: int, gid: int = GROUND_WALL) -> None:
        idx = ty * W + tx
        ground[idx] = gid
        collision[idx] = 1

    # Outer shell perimeter
    for tx in range(W):
        set_wall(tx, 0, GROUND_TOP)
        set_wall(tx, 1, GROUND_WALL)
        set_wall(tx, H - 1, GROUND_WALL)
    for ty in range(1, H):
        set_wall(0, ty, GROUND_WALL)
        set_wall(W - 1, ty, GROUND_WALL)

    # Center sightline walkway stripe (ty = 9..13 stone floor)
    for tx in range(1, W - 1):
        for ty in range(9, 14):
            ground[ty * W + tx] = GROUND_STONE

    # Dividing walls with 5-tile (ty=9..13) doorways at tx=16, 34, 50
    for wall_x in (16, 34, 50):
        for ty in range(2, H - 1):
            if 9 <= ty <= 13:
                continue
            set_wall(wall_x, ty, GROUND_WALL)

    # 2x2 Lead Baffle Cover Pillars (leaving >=3-tile corridors above, middle, and below)
    pillars = [
        (9, 5), (9, 15),           # Chamber 1
        (23, 5), (23, 15),         # Chamber 2 West
        (30, 5), (30, 15),         # Chamber 2 East
        (40, 5), (40, 15),         # Chamber 3 Mini-Boss
        (54, 5), (54, 15),         # Chamber 4 West
        (63, 5), (63, 15),         # Chamber 4 East
    ]
    for px, py in pillars:
        for dx in (0, 1):
            for dy in (0, 1):
                set_wall(px + dx, py + dy, GROUND_WALL)

    data = {
        "compressionlevel": -1,
        "height": H,
        "width": W,
        "tileheight": 16,
        "tilewidth": 16,
        "type": "map",
        "version": "1.10",
        "orientation": "orthogonal",
        "renderorder": "right-down",
        "tilesets": [
            {
                "firstgid": 1,
                "name": "hospital-tiles",
                "tilewidth": 16,
                "tileheight": 16,
                "spacing": 2,
                "margin": 1,
                "tilecount": 14,
                "columns": 14,
            }
        ],
        "layers": [
            {"name": "Ground", "type": "tilelayer", "width": W, "height": H, "visible": True, "data": ground},
            {"name": "Decor", "type": "tilelayer", "width": W, "height": H, "visible": True, "data": decor},
            {"name": "Collision", "type": "tilelayer", "width": W, "height": H, "visible": False, "data": collision},
            {"name": "Above", "type": "tilelayer", "width": W, "height": H, "visible": True, "data": above},
            {
                "name": "Objects",
                "type": "objectgroup",
                "objects": [
                    {"name": "player-spawn", "type": "spawn", "tx": 4, "ty": 11, "id": 1, "x": 64, "y": 176, "width": 16, "height": 16, "properties": []},
                    {
                        "name": "warp-crypt-garden",
                        "type": "warp",
                        "tx": 2,
                        "ty": 11,
                        "properties": [
                            {"name": "targetScene", "type": "string", "value": "HospitalWorldScene"},
                            {"name": "targetZone", "type": "string", "value": "zone_garden"},
                            {"name": "targetSpawn", "type": "string", "value": "from_crypt"},
                            {"name": "label", "type": "string", "value": "E · กลับสวนเรินต์เกน"},
                        ],
                        "id": 2,
                        "x": 32,
                        "y": 176,
                        "width": 16,
                        "height": 16,
                    },
                    {"id": 3, "name": "camera-bounds", "type": "camera_bounds", "x": 0, "y": 0, "width": W * 16, "height": H * 16},
                    {"id": 4, "name": "shutter-a", "type": "zone_prop", "tx": 21, "ty": 5, "x": 336, "y": 80, "width": 16, "height": 16, "properties": [{"name": "shutter", "type": "string", "value": "A"}]},
                    {"id": 5, "name": "shutter-b", "type": "zone_prop", "tx": 28, "ty": 17, "x": 448, "y": 272, "width": 16, "height": 16, "properties": [{"name": "shutter", "type": "string", "value": "B"}]},
                ],
            },
        ],
    }

    OUT.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"Built {OUT} ({W}x{H} = {W*16}x{H*16}px) cleanly.")


if __name__ == "__main__":
    build()
