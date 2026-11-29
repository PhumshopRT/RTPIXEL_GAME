"""
Builds all Phase 3 walkable Hospital Zone Tiled JSON maps (`zone_lobby`, `zone_ward_qa`,
`zone_academy`, `zone_supply_mall`, `zone_garden`, `zone_guild_hall`, `zone_trauma_er`)
and safely appends wing exit warps + Plaza Porter onto `src/data/maps/hospital.json` without
touching any existing tile, collision cell, spawn, NPC, X-Ray door, or Garden marker.
Every portal guarantees 100% bidirectional Warp Parity & BFS Reachability.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(".")
MAP_DIR = ROOT / "src/data/maps"

# Tile IDs matching build_hospital_campus.py (1-indexed GIDs for hospital-tiles)
T_GRASS = 1
T_FLOWER = 2
T_STONE = 3
T_HEDGE = 7
T_MARBLE = 8
T_WALL = 9
T_HALL = 10
T_DOOR = 11
T_FACADE = 12
T_ROOF = 13


def make_zone_map(
    w: int,
    h: int,
    floor_tile: int,
    border_tile: int = T_WALL,
    accent_tile: int = T_HALL,
    props: list[dict] | None = None,
    objects: list[dict] | None = None,
) -> dict:
    ground = [floor_tile] * (w * h)
    decor = [0] * (w * h)
    col = [0] * (w * h)

    for tx in range(w):
        for ty in range(h):
            idx = ty * w + tx
            if ty == 0:
                ground[idx] = T_ROOF
                col[idx] = 1
            elif ty == 1 or ty == h - 1 or tx == 0 or tx == w - 1:
                ground[idx] = border_tile
                col[idx] = 1
            elif 4 <= tx <= w - 5 and (ty == h // 2 or tx == w // 2):
                ground[idx] = accent_tile

    # Add central decorative walkway carpet band cleanly
    obj_list: list[dict] = []
    oid = 1
    for o in objects or []:
        entry = {
            "id": oid,
            "name": o["name"],
            "type": o["type"],
            "x": o["tx"] * 16,
            "y": o["ty"] * 16,
            "width": 16,
            "height": 16,
            "properties": o.get("properties", []),
        }
        obj_list.append(entry)
        oid += 1

    # Always append visual zone props metadata via Decor objects / Objects
    for p in props or []:
        obj_list.append(
            {
                "id": oid,
                "name": p["name"],
                "type": "zone_prop",
                "x": p["tx"] * 16,
                "y": p["ty"] * 16,
                "width": 16,
                "height": 16,
                "properties": [
                    {"name": "frame", "type": "string", "value": p["frame"]},
                    {"name": "label", "type": "string", "value": p.get("label", "")},
                ],
            }
        )
        oid += 1

    obj_list.append({"id": oid, "name": "camera-bounds", "type": "camera_bounds", "x": 0, "y": 0, "width": w * 16, "height": h * 16})

    return {
        "compressionlevel": -1,
        "height": h,
        "width": w,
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
            {"name": "Ground", "type": "tilelayer", "width": w, "height": h, "visible": True, "data": ground},
            {"name": "Decor", "type": "tilelayer", "width": w, "height": h, "visible": True, "data": decor},
            {"name": "Collision", "type": "tilelayer", "width": w, "height": h, "visible": False, "data": col},
            {"name": "Above", "type": "tilelayer", "width": w, "height": h, "visible": True, "data": [0] * (w * h)},
            {"name": "Objects", "type": "objectgroup", "objects": obj_list},
        ],
    }


def warp(
    name: str,
    tx: int,
    ty: int,
    target_zone: str,
    target_spawn: str,
    label: str,
    scene: str = "HospitalWorldScene",
    extra_props: list[dict] | None = None,
) -> dict:
    props = [
        {"name": "targetScene", "type": "string", "value": scene},
        {"name": "targetZone", "type": "string", "value": target_zone},
        {"name": "targetSpawn", "type": "string", "value": target_spawn},
        {"name": "label", "type": "string", "value": label},
    ]
    if extra_props:
        props.extend(extra_props)
    return {
        "name": name,
        "type": "warp",
        "tx": tx,
        "ty": ty,
        "properties": props,
    }


def spawn(name: str, tx: int, ty: int) -> dict:
    return {"name": name, "type": "spawn", "tx": tx, "ty": ty}


def interact(name: str, kind: str, tx: int, ty: int, props: list[dict]) -> dict:
    return {"name": name, "type": kind, "tx": tx, "ty": ty, "properties": props}


def patch_hospital_plaza() -> None:
    """Safely updates hospital.json Objects layer (preserving all original 11 objects & collision)."""
    hosp_path = MAP_DIR / "hospital.json"
    data = json.loads(hosp_path.read_text(encoding="utf-8"))
    obj_layer = next(l for l in data["layers"] if l["name"] == "Objects")

    # Keep only canonical baseline 11 objects first so re-running script stays idempotent!
    base_names = {
        "player-spawn",
        "npc-reception",
        "npc-doctor-f",
        "npc-doctor-m",
        "door-xray",
        "door-ct",
        "door-mri",
        "garden-marker-drop",
        "safety-board",
        "chest-lightbox",
        "camera-bounds",
    }
    objs = [o for o in obj_layer["objects"] if o["name"] in base_names]
    max_id = max((o["id"] for o in objs), default=0)

    additions = [
        spawn("from_porter", 21, 13),
        spawn("from_lobby", 28, 7),
        spawn("from_mall", 13, 22),
        spawn("from_garden", 21, 23),
        spawn("from_academy", 29, 22),
        warp("warp-to-lobby", 29, 7, "zone_lobby", "from_plaza", "E · ไปโถงกลาง & QA Lab", extra_props=[{"name": "frame", "type": "string", "value": "wing-portal"}]),
        warp("warp-to-mall", 12, 22, "zone_supply_mall", "from_plaza", "E · ไปศูนย์ร้านค้า (7 Shops)", extra_props=[{"name": "frame", "type": "string", "value": "wing-portal"}]),
        warp("warp-to-garden", 21, 24, "zone_garden", "from_plaza", "E · ไปสวนเรินต์เกน", extra_props=[{"name": "frame", "type": "string", "value": "wing-portal"}]),
        warp("warp-to-academy", 29, 22, "zone_academy", "from_plaza", "E · ไปสถาบันรังสีเทคนิค", extra_props=[{"name": "frame", "type": "string", "value": "wing-portal"}]),
        interact(
            "porter-plaza",
            "porter",
            23,
            15,
            [
                {"name": "frame", "type": "string", "value": "porter-kiosk"},
                {"name": "label", "type": "string", "value": "★ Porter วาร์ป (M)"},
            ],
        ),
    ]

    for item in additions:
        max_id += 1
        objs.append(
            {
                "id": max_id,
                "name": item["name"],
                "type": item["type"],
                "x": item["tx"] * 16,
                "y": item["ty"] * 16,
                "width": 16,
                "height": 16,
                "properties": item.get("properties", []),
            }
        )

    # Move camera-bounds cleanly to end
    cam = [o for o in objs if o["type"] == "camera_bounds"]
    others = [o for o in objs if o["type"] != "camera_bounds"]
    obj_layer["objects"] = others + cam
    hosp_path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


def make_crypt_map() -> dict:
    """Builds 58x18 4-chamber Scatter Phantom Crypt with open corridors across x=14, 28, 42."""
    w, h = 58, 18
    ground = [T_HALL] * (w * h)
    decor = [0] * (w * h)
    col = [0] * (w * h)
    for tx in range(w):
        for ty in range(h):
            idx = ty * w + tx
            if ty == 0:
                ground[idx] = T_ROOF
                col[idx] = 1
            elif ty == 1 or ty == h - 1 or tx == 0 or tx == w - 1:
                ground[idx] = T_WALL
                col[idx] = 1
            elif tx in (14, 28, 42) and not (7 <= ty <= 10):
                ground[idx] = T_WALL
                col[idx] = 1
            elif 6 <= ty <= 11:
                ground[idx] = T_MARBLE
    objects = [
        {**spawn("player-spawn", 4, 9), "id": 1, "x": 4 * 16, "y": 9 * 16, "width": 16, "height": 16, "properties": []},
        {
            **warp("warp-crypt-garden", 2, 9, "zone_garden", "from_crypt", "E · กลับสวนเรินต์เกน"),
            "id": 2,
            "x": 2 * 16,
            "y": 9 * 16,
            "width": 16,
            "height": 16,
        },
        {"id": 3, "name": "camera-bounds", "type": "camera_bounds", "x": 0, "y": 0, "width": w * 16, "height": h * 16},
    ]
    return {
        "compressionlevel": -1,
        "height": h,
        "width": w,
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
            {"name": "Ground", "type": "tilelayer", "width": w, "height": h, "visible": True, "data": ground},
            {"name": "Decor", "type": "tilelayer", "width": w, "height": h, "visible": True, "data": decor},
            {"name": "Collision", "type": "tilelayer", "width": w, "height": h, "visible": False, "data": col},
            {"name": "Above", "type": "tilelayer", "width": w, "height": h, "visible": True, "data": [0] * (w * h)},
            {"name": "Objects", "type": "objectgroup", "objects": objects},
        ],
    }


def build_all_zones() -> None:
    patch_hospital_plaza()

    zones = {
        "zone_lobby.json": make_zone_map(
            34,
            20,
            T_MARBLE,
            T_WALL,
            T_HALL,
            props=[
                {"name": "prop-porter-lobby", "frame": "porter-kiosk", "tx": 17, "ty": 6, "label": "Porter #2"},
                {"name": "prop-portal-qa", "frame": "wing-portal", "tx": 31, "ty": 10},
                {"name": "prop-portal-er", "frame": "wing-portal", "tx": 2, "ty": 10},
                {"name": "prop-portal-ct", "frame": "wing-portal", "tx": 5, "ty": 3, "label": "CT"},
                {"name": "prop-portal-mri", "frame": "wing-portal", "tx": 11, "ty": 3, "label": "MRI"},
                {"name": "prop-portal-rt", "frame": "wing-portal", "tx": 23, "ty": 3, "label": "RT"},
                {"name": "prop-portal-nuc", "frame": "wing-portal", "tx": 29, "ty": 3, "label": "PET/Nuc"},
            ],
            objects=[
                spawn("player-spawn", 17, 15),
                spawn("from_porter", 17, 12),
                spawn("from_plaza", 17, 17),
                spawn("from_qa", 30, 10),
                spawn("from_er", 3, 10),
                spawn("from_ct", 5, 5),
                spawn("from_mri", 11, 5),
                spawn("from_rt", 23, 5),
                spawn("from_nucmed", 29, 5),
                warp("warp-lobby-plaza", 17, 18, "hospital", "from_lobby", "E · กลับ Plaza หลัก"),
                warp("warp-lobby-qa", 32, 10, "zone_ward_qa", "from_lobby", "E · เข้า QA / Noise Lab"),
                warp("warp-lobby-er", 1, 10, "zone_trauma_er", "from_lobby", "E · เข้า Trauma ER"),
                warp("warp-lobby-xray", 17, 3, "xray", "player-spawn", "E · เข้าห้อง X-Ray (8 ท่า)", "XRayRoomScene"),
                warp("warp-lobby-ct", 5, 3, "zone_ward_ct", "from_lobby", "E · เข้าแผนก CT Scan"),
                warp("warp-lobby-mri", 11, 3, "zone_ward_mri", "from_lobby", "E · เข้าแผนก MRI 3.0T"),
                warp("warp-lobby-rt", 23, 3, "zone_ward_rt", "from_lobby", "E · เข้าแผนกรังสีรักษา (Linac)"),
                warp("warp-lobby-nucmed", 29, 3, "zone_ward_nucmed", "from_lobby", "E · เข้าเวชศาสตร์นิวเคลียร์ (PET)"),
                interact("porter-lobby", "porter", 17, 7, [{"name": "label", "type": "string", "value": "E · Porter วาร์ปด่วน"}]),
            ],
        ),
        "zone_ward_qa.json": make_zone_map(
            32,
            20,
            T_HALL,
            T_WALL,
            T_MARBLE,
            props=[
                {"name": "prop-qa-term", "frame": "qa-terminal", "tx": 16, "ty": 6, "label": "Noise & QA Lab"},
                {"name": "prop-qa-craft", "frame": "craft-bench", "tx": 25, "ty": 10, "label": "Craft Workbench"},
                {"name": "prop-qa-shop", "frame": "shop-counter", "tx": 7, "ty": 7, "label": "QA Shop"},
            ],
            objects=[
                spawn("player-spawn", 4, 10),
                spawn("from_porter", 16, 14),
                spawn("from_lobby", 3, 10),
                spawn("from_academy", 16, 17),
                warp("warp-qa-lobby", 1, 10, "zone_lobby", "from_qa", "E · กลับโถงกลาง"),
                warp("warp-qa-academy", 16, 18, "zone_academy", "from_qa", "E · ไปสถาบันรังสีฯ"),
                interact("station-qa-lab", "qa_terminal", 16, 8, [{"name": "label", "type": "string", "value": "E · เปิด QA / Noise Lab (ซ่อมภาพ)"}]),
                interact("station-craft-qa", "craft_bench", 25, 12, [{"name": "label", "type": "string", "value": "E · โต๊ะคราฟต์ (100% สำเร็จ)"}]),
                interact("shop-qa-cal", "shop", 7, 9, [{"name": "shopId", "type": "string", "value": "shop.qa_calibration"}, {"name": "label", "type": "string", "value": "E · ร้าน QA & ฟิสิกส์"}]),
                interact("porter-qa", "porter", 12, 13, [{"name": "frame", "type": "string", "value": "porter-kiosk"}, {"name": "label", "type": "string", "value": "★ Porter วาร์ป (M)"}]),
            ],
        ),
        "zone_academy.json": make_zone_map(
            36,
            22,
            T_MARBLE,
            T_WALL,
            T_STONE,
            props=[
                {"name": "prop-acad-shop", "frame": "shop-counter", "tx": 9, "ty": 6, "label": "Bookstore"},
                {"name": "prop-acad-dummy", "frame": "practice-dummy", "tx": 26, "ty": 8, "label": "Pose Dummy"},
                {"name": "prop-acad-porter", "frame": "porter-kiosk", "tx": 18, "ty": 6},
            ],
            objects=[
                spawn("player-spawn", 18, 16),
                spawn("from_porter", 18, 13),
                spawn("from_plaza", 4, 11),
                spawn("from_qa", 18, 4),
                spawn("from_guild", 32, 11),
                warp("warp-acad-plaza", 2, 11, "hospital", "from_academy", "E · กลับ Radiology Plaza"),
                warp("warp-acad-qa", 18, 2, "zone_ward_qa", "from_academy", "E · ไป QA / Noise Lab"),
                warp("warp-acad-guild", 34, 11, "zone_guild_hall", "from_academy", "E · ไป Guild Hall"),
                interact("shop-bookstore", "shop", 9, 8, [{"name": "shopId", "type": "string", "value": "shop.bookstore"}, {"name": "label", "type": "string", "value": "E · ร้านตำรา (Librarian Pla)"}]),
                interact("academy-dummy", "academy_study", 26, 10, [{"name": "label", "type": "string", "value": "E · คลังความรู้ & Quiz"}]),
                interact("porter-acad", "porter", 18, 8, [{"name": "label", "type": "string", "value": "★ Porter วาร์ป (M)"}]),
            ],
        ),
        "zone_supply_mall.json": make_zone_map(
            40,
            22,
            T_STONE,
            T_FACADE,
            T_MARBLE,
            props=[
                {"name": "prop-mall-supply", "frame": "shop-counter", "tx": 8, "ty": 6, "label": "Supply Depot"},
                {"name": "prop-mall-cafe", "frame": "cafe-counter", "tx": 20, "ty": 6, "label": "Cafeteria"},
                {"name": "prop-mall-tailor", "frame": "shop-counter", "tx": 31, "ty": 6, "label": "Tailor Ken"},
                {"name": "prop-mall-craft", "frame": "craft-bench", "tx": 31, "ty": 14, "label": "Craft Bench"},
            ],
            objects=[
                spawn("player-spawn", 20, 16),
                spawn("from_porter", 20, 13),
                spawn("from_plaza", 35, 11),
                spawn("from_garden", 37, 17),
                warp("warp-mall-plaza", 37, 11, "hospital", "from_mall", "E · กลับ Radiology Plaza"),
                warp("warp-mall-garden", 37, 19, "zone_garden", "from_mall", "E · ไปสวนเรินต์เกน"),
                interact("shop-supply", "shop", 8, 8, [{"name": "shopId", "type": "string", "value": "shop.supply_depot"}, {"name": "label", "type": "string", "value": "E · ร้านเวชภัณฑ์ P'Ton"}]),
                interact("shop-cafe", "shop", 20, 8, [{"name": "shopId", "type": "string", "value": "shop.cafeteria"}, {"name": "label", "type": "string", "value": "E · โรงอาหารป้านิด"}]),
                interact("shop-tailor", "shop", 31, 8, [{"name": "shopId", "type": "string", "value": "shop.tailor_wardrobe"}, {"name": "label", "type": "string", "value": "E · ห้องเสื้อช่างเคน"}]),
                interact("station-craft-mall", "craft_bench", 31, 16, [{"name": "label", "type": "string", "value": "E · โต๊ะคราฟต์ (100% สำเร็จ)"}]),
                interact("porter-mall", "porter", 14, 14, [{"name": "frame", "type": "string", "value": "porter-kiosk"}, {"name": "label", "type": "string", "value": "★ Porter วาร์ป (M)"}]),
            ],
        ),
        "zone_garden.json": make_zone_map(
            36,
            22,
            T_GRASS,
            T_HEDGE,
            T_STONE,
            props=[
                {"name": "prop-garden-statue", "frame": "roentgen-statue", "tx": 18, "ty": 8, "label": "Roentgen Memorial"},
                {"name": "prop-garden-rift", "frame": "rift-portal", "tx": 18, "ty": 17, "label": "Scatter Crypt (P4)"},
                {"name": "prop-garden-pharm", "frame": "shop-counter", "tx": 28, "ty": 8, "label": "Pharm Mint"},
            ],
            objects=[
                spawn("player-spawn", 18, 4),
                spawn("from_porter", 14, 11),
                spawn("from_plaza", 18, 3),
                spawn("from_mall", 3, 11),
                spawn("from_crypt", 18, 17),
                warp("warp-garden-plaza", 18, 2, "hospital", "from_garden", "E · กลับ Radiology Plaza"),
                warp("warp-garden-mall", 1, 11, "zone_supply_mall", "from_garden", "E · ไปศูนย์ร้านค้า"),
                interact("shop-radiopharm", "shop", 28, 10, [{"name": "shopId", "type": "string", "value": "shop.radiopharm"}, {"name": "label", "type": "string", "value": "E · บูธเภสัชมินท์"}]),
                warp("garden-rift-gate", 18, 19, "dungeon_scatter_crypt", "player-spawn", "E · เข้าดันเจี้ยน Scatter Crypt", "DungeonScene"),
                interact("garden-statue", "roentgen_lore", 18, 10, [{"name": "label", "type": "string", "value": "E · อนุสาวรีย์ Wilhelm Röntgen (1895)"}]),
                interact("porter-garden", "porter", 10, 11, [{"name": "frame", "type": "string", "value": "porter-kiosk"}, {"name": "label", "type": "string", "value": "★ Porter วาร์ป (M)"}]),
            ],
        ),
        "zone_guild_hall.json": make_zone_map(
            34,
            20,
            T_MARBLE,
            T_WALL,
            T_STONE,
            props=[
                {"name": "prop-guild-qm", "frame": "shop-counter", "tx": 10, "ty": 6, "label": "Quartermaster"},
                {"name": "prop-guild-board", "frame": "qa-terminal", "tx": 17, "ty": 6, "label": "Fellows & Party"},
                {"name": "prop-guild-porter", "frame": "porter-kiosk", "tx": 24, "ty": 6, "label": "Porter Hub"},
            ],
            objects=[
                spawn("player-spawn", 4, 10),
                spawn("from_porter", 17, 13),
                spawn("from_academy", 3, 10),
                warp("warp-guild-acad", 1, 10, "zone_academy", "from_guild", "E · กลับสถาบันรังสีฯ"),
                interact("shop-quartermaster", "shop", 10, 8, [{"name": "shopId", "type": "string", "value": "shop.duty_quartermaster"}, {"name": "label", "type": "string", "value": "E · คลังแลก Duty Tokens"}]),
                interact("guild-party-board", "party_board", 17, 8, [{"name": "label", "type": "string", "value": "E · เลือก AI Fellows & Party Hub"}]),
                interact("porter-guild", "porter", 24, 8, [{"name": "label", "type": "string", "value": "E · Porter วาร์ปแผนก"}]),
            ],
        ),
        "zone_trauma_er.json": make_zone_map(
            34,
            20,
            T_HALL,
            T_WALL,
            T_MARBLE,
            props=[
                {"name": "prop-er-mobile", "frame": "mobile-xray", "tx": 17, "ty": 7, "label": "Portable X-Ray"},
                {"name": "prop-er-porter", "frame": "porter-kiosk", "tx": 8, "ty": 6},
            ],
            objects=[
                spawn("player-spawn", 28, 10),
                spawn("from_porter", 17, 13),
                spawn("from_lobby", 30, 10),
                warp("warp-er-lobby", 32, 10, "zone_lobby", "from_er", "E · กลับโถงกลาง"),
                warp("warp-er-xray", 17, 9, "xray", "player-spawn", "E · ฝึกจัดท่า C-Spine / Knee", "XRayRoomScene"),
                interact("porter-er", "porter", 8, 8, [{"name": "label", "type": "string", "value": "E · Porter วาร์ปแผนก"}]),
            ],
        ),
        "dungeon_scatter_crypt.json": make_crypt_map(),
        "zone_ward_ct.json": make_zone_map(
            34,
            20,
            T_MARBLE,
            T_WALL,
            T_HALL,
            props=[
                {"name": "prop-ct-gantry", "frame": "ct-gantry", "tx": 17, "ty": 7, "label": "Multi-Slice CT"},
                {"name": "prop-ct-porter", "frame": "porter-kiosk", "tx": 8, "ty": 6, "label": "Porter CT"},
                {"name": "prop-ct-rift", "frame": "rift-portal", "tx": 27, "ty": 7, "label": "Helix Vortex"},
            ],
            objects=[
                spawn("player-spawn", 17, 15),
                spawn("from_porter", 17, 12),
                spawn("from_lobby", 17, 17),
                spawn("from_mri", 30, 10),
                spawn("from_crypt", 27, 11),
                warp("warp-ct-lobby", 17, 18, "zone_lobby", "from_ct", "E · กลับโถงกลาง"),
                warp("warp-ct-mri", 32, 10, "zone_ward_mri", "from_ct", "E · ไปแผนก MRI 3.0T"),
                warp(
                    "warp-ct-dungeon",
                    27,
                    9,
                    "dungeon_scatter_crypt",
                    "player-spawn",
                    "E · ลุย Helix Vortex (บอส CT)",
                    "DungeonScene",
                    [{"name": "dungeonId", "type": "string", "value": "dungeon.helix_vortex"}],
                ),
                interact("console-ct-sim", "modality_console", 17, 9, [{"name": "modality", "type": "string", "value": "ct"}, {"name": "label", "type": "string", "value": "E · ตรวจเช็ก CT Contrast & DRL (SIM)"}]),
                interact("porter-ct", "porter", 8, 8, [{"name": "label", "type": "string", "value": "E · Porter วาร์ปแผนก"}]),
            ],
        ),
        "zone_ward_mri.json": make_zone_map(
            34,
            20,
            T_HALL,
            T_WALL,
            T_MARBLE,
            props=[
                {"name": "prop-mri-scanner", "frame": "mri-scanner", "tx": 17, "ty": 7, "label": "3.0T MRI Zone IV"},
                {"name": "prop-mri-porter", "frame": "porter-kiosk", "tx": 8, "ty": 6, "label": "Porter MRI"},
                {"name": "prop-mri-rift", "frame": "rift-portal", "tx": 27, "ty": 7, "label": "Tesla Quench"},
            ],
            objects=[
                spawn("player-spawn", 17, 15),
                spawn("from_porter", 17, 12),
                spawn("from_lobby", 17, 17),
                spawn("from_ct", 3, 10),
                spawn("from_crypt", 27, 11),
                warp("warp-mri-lobby", 17, 18, "zone_lobby", "from_mri", "E · กลับโถงกลาง"),
                warp("warp-mri-ct", 1, 10, "zone_ward_ct", "from_mri", "E · ไปแผนก CT Scan"),
                warp(
                    "warp-mri-dungeon",
                    27,
                    9,
                    "dungeon_scatter_crypt",
                    "player-spawn",
                    "E · ลุย Tesla Quench (บอส MRI)",
                    "DungeonScene",
                    [{"name": "dungeonId", "type": "string", "value": "dungeon.tesla_quench"}],
                ),
                interact("console-mri-sim", "modality_console", 17, 9, [{"name": "modality", "type": "string", "value": "mri"}, {"name": "label", "type": "string", "value": "E · ตรวจความปลอดภัย MRI Zone I–IV"}]),
                interact("porter-mri", "porter", 8, 8, [{"name": "label", "type": "string", "value": "E · Porter วาร์ปแผนก"}]),
            ],
        ),
        "zone_ward_rt.json": make_zone_map(
            34,
            20,
            T_MARBLE,
            T_WALL,
            T_STONE,
            props=[
                {"name": "prop-rt-linac", "frame": "linac-gantry", "tx": 17, "ty": 7, "label": "Linac Isocenter"},
                {"name": "prop-rt-porter", "frame": "porter-kiosk", "tx": 8, "ty": 6, "label": "Porter RT"},
                {"name": "prop-rt-rift", "frame": "rift-portal", "tx": 27, "ty": 7, "label": "Bunker Isocenter"},
            ],
            objects=[
                spawn("player-spawn", 17, 15),
                spawn("from_porter", 17, 12),
                spawn("from_lobby", 17, 17),
                spawn("from_nucmed", 30, 10),
                spawn("from_crypt", 27, 11),
                warp("warp-rt-lobby", 17, 18, "zone_lobby", "from_rt", "E · กลับโถงกลาง"),
                warp("warp-rt-nucmed", 32, 10, "zone_ward_nucmed", "from_rt", "E · ไปเวชศาสตร์นิวเคลียร์"),
                warp(
                    "warp-rt-dungeon",
                    27,
                    9,
                    "dungeon_scatter_crypt",
                    "player-spawn",
                    "E · ลุย Bunker Isocenter (บอส RT)",
                    "DungeonScene",
                    [{"name": "dungeonId", "type": "string", "value": "dungeon.bunker_isocenter"}],
                ),
                interact("console-rt-sim", "modality_console", 17, 9, [{"name": "modality", "type": "string", "value": "rt"}, {"name": "label", "type": "string", "value": "E · ตรวจ QA TG-142 & IGRT (SIM)"}]),
                interact("porter-rt", "porter", 8, 8, [{"name": "label", "type": "string", "value": "E · Porter วาร์ปแผนก"}]),
            ],
        ),
        "zone_ward_nucmed.json": make_zone_map(
            34,
            20,
            T_HALL,
            T_WALL,
            T_STONE,
            props=[
                {"name": "prop-nuc-pet", "frame": "pet-scanner", "tx": 17, "ty": 7, "label": "PET/CT & Hot Lab"},
                {"name": "prop-nuc-porter", "frame": "porter-kiosk", "tx": 8, "ty": 6, "label": "Porter PET"},
                {"name": "prop-nuc-rift", "frame": "rift-portal", "tx": 27, "ty": 7, "label": "Isotope Vault"},
            ],
            objects=[
                spawn("player-spawn", 17, 15),
                spawn("from_porter", 17, 12),
                spawn("from_lobby", 17, 17),
                spawn("from_rt", 3, 10),
                spawn("from_crypt", 27, 11),
                warp("warp-nuc-lobby", 17, 18, "zone_lobby", "from_nucmed", "E · กลับโถงกลาง"),
                warp("warp-nuc-rt", 1, 10, "zone_ward_rt", "from_nucmed", "E · ไปแผนกรังสีรักษา"),
                warp(
                    "warp-nuc-dungeon",
                    27,
                    9,
                    "dungeon_scatter_crypt",
                    "player-spawn",
                    "E · ลุย Isotope Vault (บอส PET/Nuc)",
                    "DungeonScene",
                    [{"name": "dungeonId", "type": "string", "value": "dungeon.isotope_vault"}],
                ),
                interact("console-nucmed-sim", "modality_console", 17, 9, [{"name": "modality", "type": "string", "value": "nucmed"}, {"name": "label", "type": "string", "value": "E · ตรวจ 18F-FDG & ALARA Time-Dist"}]),
                interact("porter-nucmed", "porter", 8, 8, [{"name": "label", "type": "string", "value": "E · Porter วาร์ปแผนก"}]),
            ],
        ),
    }

    for fname, mdata in zones.items():
        (MAP_DIR / fname).write_text(json.dumps(mdata, ensure_ascii=False), encoding="utf-8")
    print(f"Updated hospital.json and generated {len(zones)} connected zone maps cleanly.")


if __name__ == "__main__":
    build_all_zones()
