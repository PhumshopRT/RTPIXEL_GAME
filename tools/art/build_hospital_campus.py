"""
Generates the 16-bit Hospital Campus visual bundle + extruded 16x16 tileset +
double-bordered navy pixel UI atlas + 42x26 Tiled map JSON (`src/data/maps/hospital.json`).
Outputs:
  - public/assets/hospital-tiles.png (extruded 16x16, margin=1, spacing=2)
  - public/assets/hospital-campus.png + public/assets/hospital-campus.json
  - public/assets/ui-atlas.png + public/assets/ui-atlas.json
  - src/data/maps/hospital.json
  - art/review/campus-props-review.png, art/review/ui-atlas-review.png
"""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(".")
PALETTE = json.loads((ROOT / "art/palette/radtech.palette.json").read_text(encoding="utf-8"))["colors"]
OUT_PUB = ROOT / "public/assets"
OUT_REV = ROOT / "art/review"
OUT_MAP = ROOT / "src/data/maps/hospital.json"
OUT_PUB.mkdir(parents=True, exist_ok=True)
OUT_REV.mkdir(parents=True, exist_ok=True)

def c(name_or_hex: str, a: int = 255) -> tuple[int, int, int, int]:
    h = PALETTE.get(name_or_hex, name_or_hex).lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)

INK = c("ink_deep")

def draw_extruded_tileset() -> None:
    """Builds 16px tiles extruded by 1px (cell stride 18x18) for zero seam bleeding."""
    tw = 16
    margin = 1
    spacing = 2
    stride = tw + spacing
    count = 14
    sheet = Image.new("RGBA", (count * stride, stride), (0, 0, 0, 0))

    def make_tile(idx: int, draw_fn) -> Image.Image:
        tile = Image.new("RGBA", (tw, tw), (0, 0, 0, 255))
        td = ImageDraw.Draw(tile)
        draw_fn(td)
        # Paste center + 1px edge extrusion
        ox = margin + idx * stride
        oy = margin
        sheet.paste(tile, (ox, oy))
        # Extrude edges
        top_row = tile.crop((0, 0, tw, 1))
        bot_row = tile.crop((0, tw - 1, tw, tw))
        left_col = tile.crop((0, 0, 1, tw))
        right_col = tile.crop((tw - 1, 0, tw, tw))
        sheet.paste(top_row, (ox, oy - 1))
        sheet.paste(bot_row, (ox, oy + tw))
        sheet.paste(left_col, (ox - 1, oy))
        sheet.paste(right_col, (ox + tw, oy))
        sheet.putpixel((ox - 1, oy - 1), tile.getpixel((0, 0)))
        sheet.putpixel((ox + tw, oy - 1), tile.getpixel((tw - 1, 0)))
        sheet.putpixel((ox - 1, oy + tw), tile.getpixel((0, tw - 1)))
        sheet.putpixel((ox + tw, oy + tw), tile.getpixel((tw - 1, tw - 1)))
        return tile

    # 0: grass plain
    def t_grass(d: ImageDraw.ImageDraw):
        d.rectangle([0, 0, 15, 15], fill=c("grass_base"))
        for x, y in [(2, 3), (3, 3), (9, 2), (12, 7), (5, 11), (13, 13)]:
            d.point((x, y), fill=c("grass_hi"))
        for x, y in [(6, 5), (11, 10), (3, 14)]:
            d.point((x, y), fill=c("grass_shade"))

    # 1: wildflower grass
    def t_grass_flowers(d: ImageDraw.ImageDraw):
        t_grass(d)
        for x, y in [(3, 4), (4, 3), (4, 4), (11, 10), (12, 10), (11, 11)]:
            d.point((x, y), fill=c("foliage_hi"))
        d.rectangle([3, 3, 4, 4], fill=c("ui_gold_base"))
        d.rectangle([11, 11, 12, 12], fill=c("alert_red"))

    # 2: warm cream courtyard stone pavers (REF walkway)
    def t_plaza_stone(d: ImageDraw.ImageDraw):
        d.rectangle([0, 0, 15, 15], fill=c("brick_base"))
        d.line([(0, 0), (15, 0), (15, 15)], fill=c("brick_shade"))
        d.line([(0, 8), (15, 8)], fill=c("brick_shade"))
        d.line([(8, 0), (8, 8)], fill=c("brick_shade"))
        d.line([(3, 8), (3, 15)], fill=c("brick_shade"))
        d.rectangle([1, 1, 6, 3], fill=c("brick_hi"))
        d.rectangle([5, 9, 13, 11], fill=c("brick_hi"))

    # 3: asphalt road dark slate
    def t_road(d: ImageDraw.ImageDraw):
        d.rectangle([0, 0, 15, 15], fill=c("road_dark"))
        for x, y in [(2, 4), (9, 2), (5, 12), (13, 9)]:
            d.point((x, y), fill=c("road_base"))

    # 4: dashed centerline road
    def t_road_dash(d: ImageDraw.ImageDraw):
        t_road(d)
        d.rectangle([7, 2, 8, 9], fill=c("wall_hi"))
        d.rectangle([7, 13, 8, 15], fill=c("wall_hi"))

    # 5: raised stone sidewalk curb
    def t_curb(d: ImageDraw.ImageDraw):
        d.rectangle([0, 0, 15, 15], fill=c("wall_base"))
        d.rectangle([0, 0, 13, 14], fill=c("brick_hi"))
        d.rectangle([14, 0, 15, 15], fill=c("wall_shade"))
        d.line([(0, 7), (13, 7)], fill=c("brick_base"))

    # 6: trimmed garden hedge
    def t_hedge(d: ImageDraw.ImageDraw):
        d.rectangle([0, 0, 15, 15], fill=c("grass_shade"))
        d.rounded_rectangle([1, 1, 14, 14], radius=3, fill=c("foliage_mid"))
        d.rectangle([2, 2, 12, 6], fill=c("foliage_hi"))
        d.rectangle([2, 11, 13, 14], fill=c("foliage_dark"))

    # 7: interior cutaway lobby checkered ivory marble
    def t_lobby_floor(d: ImageDraw.ImageDraw):
        d.rectangle([0, 0, 15, 15], fill=c("wall_hi"))
        d.rectangle([0, 0, 7, 7], fill=c("wall_base"))
        d.rectangle([8, 8, 15, 15], fill=c("wall_base"))
        d.line([(0, 0), (15, 0)], fill=c("wall_shade"))

    # 8: interior reception warm accent wall/floor shadow strip
    def t_lobby_wall(d: ImageDraw.ImageDraw):
        d.rectangle([0, 0, 15, 15], fill=c("wall_base"))
        d.rectangle([0, 0, 15, 10], fill=c("wall_hi"))
        d.rectangle([0, 11, 15, 15], fill=c("wall_shade"))
        d.line([(0, 10), (15, 10)], fill=c("ui_border_inner"))

    # 9: east clinical hallway tile (slightly cool mint-blue floor)
    def t_hall_tile(d: ImageDraw.ImageDraw):
        d.rectangle([0, 0, 15, 15], fill=c("gown_base"))
        d.rectangle([1, 1, 14, 14], fill=c("gown_hi"))
        d.line([(0, 15), (15, 15)], fill=c("gown_shade"))
        d.line([(15, 0), (15, 15)], fill=c("gown_shade"))

    # 10: glass floor reflection threshold (doorway)
    def t_door_threshold(d: ImageDraw.ImageDraw):
        t_lobby_floor(d)
        d.rectangle([0, 4, 15, 11], fill=c("glass_hi"))
        d.line([(0, 4), (15, 4)], fill=c("glass_base"))
        d.line([(0, 11), (15, 11)], fill=c("glass_dark"))

    # 11: hospital outer facade wall trim base
    def t_facade_wall(d: ImageDraw.ImageDraw):
        d.rectangle([0, 0, 15, 15], fill=c("wall_base"))
        d.rectangle([0, 2, 15, 4], fill=c("wall_hi"))
        d.rectangle([0, 12, 15, 15], fill=c("wall_shade"))

    # 12: roof slate blue
    def t_roof(d: ImageDraw.ImageDraw):
        d.rectangle([0, 0, 15, 15], fill=c("ui_bg_mid"))
        d.line([(0, 4), (15, 4)], fill=c("ui_border_inner"))
        d.line([(0, 12), (15, 12)], fill=c("ui_bg_dark"))

    # 13: soft dirt garden bed
    def t_soil(d: ImageDraw.ImageDraw):
        d.rectangle([0, 0, 15, 15], fill=c("brick_shade"))
        d.rectangle([2, 2, 13, 13], fill="#8C674B")

    fns = [
        t_grass, t_grass_flowers, t_plaza_stone, t_road, t_road_dash, t_curb,
        t_hedge, t_lobby_floor, t_lobby_wall, t_hall_tile, t_door_threshold, t_facade_wall, t_roof, t_soil,
    ]
    for i, fn in enumerate(fns):
        make_tile(i, fn)

    sheet.save(OUT_PUB / "hospital-tiles.png")

def make_radiology_facade() -> Image.Image:
    """2-story hospital wing top facade & cutaway glass frame (320x80) matching REF-HOSPITAL."""
    w, h = 320, 80
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Top roof cornice & upper facade piers left/right of open cutaway lobby
    d.rectangle([0, 0, w - 1, 20], fill=c("wall_base"), outline=INK)
    d.rectangle([2, 2, w - 3, 7], fill=c("ui_border_inner"))
    d.rectangle([2, 8, w - 3, 18], fill=c("wall_hi"))

    # Upper-floor frosted blue windows overlooking wing (left & right corners)
    for wx in (14, 46, 248, 280):
        d.rectangle([wx, 10, wx + 22, 46], fill=c("glass_dark"), outline=INK)
        d.rectangle([wx + 2, 12, wx + 20, 44], fill=c("glass_base"))
        d.polygon([(wx + 4, 14), (wx + 12, 14), (wx + 4, 30)], fill=c("glass_hi"))
        d.line([(wx + 11, 12), (wx + 11, 44)], fill=c("wall_hi"))

    # Side wall pillars framing cutaway opening
    d.rectangle([0, 20, 9, h - 1], fill=c("wall_base"), outline=INK)
    d.rectangle([w - 10, 20, w - 1, h - 1], fill=c("wall_base"), outline=INK)

    # Front glass arcade beams (y=64..79 leaves cutaway open above y=20..63 & entrance center open!)
    # Left front glass wall (0..124) and right front glass wall (196..319)
    for gx1, gx2 in [(10, 124), (196, w - 11)]:
        d.rectangle([gx1, 56, gx2, 78], fill=c("glass_dark"), outline=INK)
        d.rectangle([gx1 + 2, 58, gx2 - 2, 74], fill=c("glass_base"))
        for sx in range(gx1 + 10, gx2 - 8, 22):
            d.polygon([(sx, 59), (sx + 7, 59), (sx + 2, 73), (sx - 2, 73)], fill=c("glass_hi"))
            d.line([(sx + 12, 58), (sx + 12, 74)], fill=c("ui_bg_mid"))

    # Prominent RADIOLOGY marquee centered above sliding glass entrance
    d.rounded_rectangle([94, 16, 226, 48], radius=5, fill=c("ui_bg_mid"), outline=INK, width=2)
    d.rounded_rectangle([97, 19, 223, 45], radius=4, fill=c("scrub_base"), outline=c("ui_border_light"))
    # Yellow trefoil emblem on left side of sign
    d.ellipse([104, 22, 124, 42], fill=c("trefoil_yellow"), outline=INK)
    d.pieslice([106, 24, 122, 40], 210, 270, fill=INK)
    d.pieslice([106, 24, 122, 40], 330, 30, fill=INK)
    d.pieslice([106, 24, 122, 40], 90, 150, fill=INK)
    d.ellipse([111, 29, 117, 35], fill=c("trefoil_yellow"), outline=INK)
    # Sliding glass door arch top molding (passable opening 125..195)
    d.rectangle([124, 48, 196, 57], fill=c("ui_border_light"), outline=INK)
    d.rectangle([126, 50, 194, 55], fill=c("glass_hi"))
    return im

def make_reception_desk() -> Image.Image:
    im = Image.new("RGBA", (68, 30), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([2, 4, 65, 27], radius=4, fill=c("brick_shade"), outline=INK)
    d.rectangle([4, 5, 63, 12], fill=c("coat_hi"))
    d.rectangle([4, 13, 63, 25], fill=c("brick_base"))
    # Monitor & file holder
    d.rectangle([12, 1, 28, 11], fill=c("ui_bg_dark"), outline=INK)
    d.rectangle([14, 3, 26, 9], fill=c("glass_hi"))
    d.rectangle([42, 2, 56, 10], fill=c("scrub_base"), outline=INK)
    d.rectangle([45, 4, 53, 8], fill=c("wall_hi"))
    return im

def make_chest_lightbox() -> Image.Image:
    im = Image.new("RGBA", (32, 26), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle([1, 1, 30, 23], fill=c("ui_bg_mid"), outline=INK)
    d.rectangle([3, 3, 28, 21], fill=c("glass_hi"), outline=c("ui_border_light"))
    # Mini radiographic lung silhouette inside lightbox
    d.rectangle([6, 5, 14, 19], fill=c("ui_bg_dark"))
    d.rectangle([17, 5, 25, 19], fill=c("ui_bg_dark"))
    for lx in (8, 19):
        d.ellipse([lx, 7, lx + 4, 16], fill=c("glass_dark"))
    d.line([(10, 7), (10, 17)], fill=c("wall_hi"))
    d.line([(21, 7), (21, 17)], fill=c("wall_hi"))
    return im

def make_fountain_basin() -> Image.Image:
    im = Image.new("RGBA", (64, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([2, 10, 61, 45], fill=c("wall_shade"), outline=INK, width=2)
    d.ellipse([5, 12, 58, 41], fill=c("wall_hi"))
    d.ellipse([9, 15, 54, 38], fill=c("water_dark"), outline=c("ui_bg_mid"))
    d.ellipse([13, 18, 50, 35], fill=c("water_base"))
    d.arc([16, 20, 46, 33], 10, 160, fill=c("water_hi"), width=2)
    # Center stone pedestal
    d.rectangle([28, 12, 35, 28], fill=c("wall_base"), outline=INK)
    d.ellipse([24, 9, 39, 15], fill=c("wall_hi"), outline=INK)
    return im

def make_ambulance() -> Image.Image:
    im = Image.new("RGBA", (54, 72), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Wheels
    for wx, wy in [(4, 16), (44, 16), (4, 52), (44, 52)]:
        d.rectangle([wx, wy, wx + 5, wy + 12], fill=INK)
    # Body top-down 3/4 view
    d.rounded_rectangle([7, 4, 46, 66], radius=6, fill=c("coat_hi"), outline=INK, width=2)
    d.rectangle([9, 8, 44, 42], fill=c("coat_base"))
    # Blue hospital stripe + red cross on roof
    d.rectangle([8, 22, 45, 27], fill=c("scrub_base"))
    d.rectangle([23, 10, 30, 22], fill=c("alert_red"))
    d.rectangle([19, 14, 34, 18], fill=c("alert_red"))
    # Cab windshield facing down
    d.polygon([(11, 46), (42, 46), (44, 58), (9, 58)], fill=c("glass_dark"), outline=INK)
    d.polygon([(14, 48), (28, 48), (22, 56), (12, 56)], fill=c("glass_hi"))
    # Headlights & siren bar base
    d.rectangle([12, 62, 18, 65], fill=c("ui_gold_hi"))
    d.rectangle([35, 62, 41, 65], fill=c("ui_gold_hi"))
    d.rectangle([16, 36, 37, 41], fill=c("ui_bg_mid"), outline=INK)
    d.rectangle([17, 37, 24, 40], fill=c("water_base"))
    d.rectangle([29, 37, 36, 40], fill=c("alert_red"))
    return im

def make_bus_stop() -> Image.Image:
    im = Image.new("RGBA", (42, 42), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle([4, 24, 37, 38], fill=c("brick_shade"), outline=INK)
    d.rectangle([6, 26, 35, 32], fill=c("brick_hi"))
    # Glass canopy roof + support poles
    d.line([(6, 12), (6, 38)], fill=INK, width=2)
    d.line([(35, 12), (35, 38)], fill=INK, width=2)
    d.rounded_rectangle([2, 3, 39, 17], radius=3, fill=c("glass_dark"), outline=INK, width=2)
    d.rectangle([4, 5, 37, 13], fill=c("glass_base"))
    d.polygon([(7, 6), (20, 6), (13, 13), (5, 13)], fill=c("glass_hi"))
    return im

def make_tree_parts() -> tuple[Image.Image, Image.Image]:
    # Trunk base
    trunk = Image.new("RGBA", (28, 22), (0, 0, 0, 0))
    td = ImageDraw.Draw(trunk)
    td.ellipse([4, 11, 23, 19], fill=c("grass_shade", 160))
    td.polygon([(10, 2), (17, 2), (20, 16), (7, 16)], fill=c("hair_brown_base"), outline=INK)
    td.line([(12, 4), (11, 14)], fill=c("hair_brown_hi"), width=2)

    # Lush rounded multi-cluster canopy (for Above layer!)
    canopy = Image.new("RGBA", (46, 46), (0, 0, 0, 0))
    cd = ImageDraw.Draw(canopy)
    blobs = [(23, 24, 19), (14, 20, 12), (32, 20, 12), (23, 13, 13), (15, 29, 11), (31, 29, 11)]
    for bx, by, br in blobs:
        cd.ellipse([bx - br, by - br, bx + br, by + br], fill=c("foliage_dark"), outline=INK)
    for bx, by, br in blobs:
        cd.ellipse([bx - br + 2, by - br + 1, bx + br - 2, by + br - 3], fill=c("foliage_mid"))
    for bx, by, br in [(18, 12, 8), (11, 18, 7), (26, 15, 7)]:
        cd.ellipse([bx - br, by - br, bx + br, by + br], fill=c("foliage_hi"))
    return trunk, canopy

def make_courtyard_props() -> dict[str, Image.Image]:
    props: dict[str, Image.Image] = {}
    props["radiology-facade"] = make_radiology_facade()
    props["lobby-desk"] = make_reception_desk()
    props["lobby-lightbox"] = make_chest_lightbox()
    props["fountain-basin"] = make_fountain_basin()
    props["ambulance"] = make_ambulance()
    props["bus-stop"] = make_bus_stop()
    trunk, canopy = make_tree_parts()
    props["tree-trunk"] = trunk
    props["tree-canopy"] = canopy

    # Streetlamp
    lamp = Image.new("RGBA", (20, 44), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lamp)
    ld.rectangle([7, 34, 12, 42], fill=c("ui_bg_dark"), outline=INK)
    ld.rectangle([8, 14, 11, 35], fill=c("road_base"), outline=INK)
    ld.rounded_rectangle([4, 3, 15, 14], radius=3, fill=c("ui_gold_base"), outline=INK)
    ld.rectangle([6, 5, 13, 11], fill=c("ui_gold_hi"))
    props["streetlamp"] = lamp

    # Garden bench
    bench = Image.new("RGBA", (34, 22), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bench)
    bd.rectangle([3, 3, 30, 10], fill=c("hair_brown_base"), outline=INK)
    bd.rectangle([4, 4, 29, 7], fill=c("hair_brown_hi"))
    bd.rectangle([2, 11, 31, 16], fill=c("brick_shade"), outline=INK)
    bd.rectangle([4, 16, 7, 20], fill=c("ink_soft"))
    bd.rectangle([26, 16, 29, 20], fill=c("ink_soft"))
    props["bench"] = bench

    # Flowerbed
    fb = Image.new("RGBA", (42, 20), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fb)
    fd.rounded_rectangle([1, 5, 40, 18], radius=4, fill=c("hair_brown_dark"), outline=INK)
    fd.rounded_rectangle([3, 2, 38, 14], radius=4, fill=c("foliage_mid"), outline=INK)
    for fx, fy, fc in [(8, 6, "alert_red"), (16, 4, "ui_gold_base"), (24, 7, "skin_blush"), (32, 5, "ui_gold_hi"), (12, 9, "glass_hi"), (28, 10, "alert_red")]:
        fd.rectangle([fx, fy, fx + 3, fy + 3], fill=c(fc))
    props["flowerbed"] = fb

    # Signpost 3-way (crisp blank cobalt blades for sharp Phaser HUD/world labels)
    sp = Image.new("RGBA", (82, 54), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sp)
    sd.rectangle([8, 4, 13, 50], fill=c("ui_bg_mid"), outline=INK)
    for row in range(3):
        y0 = 4 + row * 15
        sd.polygon([(6, y0), (74, y0), (80, y0 + 6), (74, y0 + 12), (6, y0 + 12)], fill=c("scrub_base"), outline=INK)
        sd.line([(8, y0 + 2), (72, y0 + 2)], fill=c("ui_border_light"))
    props["signpost-3way"] = sp

    # Notice board / Radiation safety board
    board = Image.new("RGBA", (34, 34), (0, 0, 0, 0))
    brd = ImageDraw.Draw(board)
    brd.rectangle([6, 20, 9, 32], fill=c("hair_brown_dark"), outline=INK)
    brd.rectangle([24, 20, 27, 32], fill=c("hair_brown_dark"), outline=INK)
    brd.rounded_rectangle([2, 2, 31, 22], radius=2, fill=c("hair_brown_base"), outline=INK)
    brd.rectangle([4, 4, 29, 20], fill=c("brick_hi"))
    brd.ellipse([12, 6, 21, 15], fill=c("trefoil_yellow"), outline=INK)
    brd.rectangle([7, 16, 26, 18], fill=c("scrub_base"))
    props["safety-board"] = board

    # Ward doors (right wing X-Ray open, CT/MRI locked)
    for key, locked in [("ward-door-open", False), ("ward-door-locked", True)]:
        wd = Image.new("RGBA", (32, 36), (0, 0, 0, 0))
        wdd = ImageDraw.Draw(wd)
        wdd.rounded_rectangle([2, 2, 29, 34], radius=3, fill=c("ui_bg_mid"), outline=INK)
        wdd.rectangle([5, 5, 26, 33], fill=c("glass_dark" if locked else "glass_base"))
        wdd.rectangle([7, 7, 15, 28], fill=c("glass_base" if locked else "glass_hi"))
        if locked:
            wdd.rectangle([12, 16, 20, 23], fill=c("ui_gold_base"), outline=INK)
            wdd.arc([13, 12, 19, 18], 180, 360, fill=c("ui_gold_hi"), width=2)
        props[key] = wd

    # Lost R/L lead markers shiny garden pickup
    mrk = Image.new("RGBA", (18, 16), (0, 0, 0, 0))
    md = ImageDraw.Draw(mrk)
    md.rectangle([2, 3, 8, 12], fill=c("ui_gold_base"), outline=INK)
    md.rectangle([10, 4, 16, 13], fill=c("ui_border_light"), outline=INK)
    md.point((4, 2), fill=(255, 255, 255, 255))
    props["dropped-markers"] = mrk

    # Indoor waiting seats
    seats = Image.new("RGBA", (36, 18), (0, 0, 0, 0))
    std = ImageDraw.Draw(seats)
    for sx in (2, 19):
        std.rounded_rectangle([sx, 2, sx + 14, 15], radius=3, fill=c("scrub_base"), outline=INK)
        std.rectangle([sx + 2, 4, sx + 12, 10], fill=c("ui_border_light"))
    props["waiting-seats"] = seats

    # Potted fern plant
    plant = Image.new("RGBA", (20, 26), (0, 0, 0, 0))
    pld = ImageDraw.Draw(plant)
    pld.polygon([(5, 16), (14, 16), (13, 24), (6, 24)], fill=c("brick_shade"), outline=INK)
    pld.ellipse([2, 4, 17, 17], fill=c("foliage_dark"), outline=INK)
    pld.ellipse([4, 5, 15, 14], fill=c("foliage_mid"))
    pld.ellipse([6, 6, 11, 10], fill=c("foliage_hi"))
    props["potted-plant"] = plant
    return props

def build_ui_atlas() -> None:
    """Packs 9-slice Navy & Gold frames + crisp 24x24 pixel HUD icons."""
    items: dict[str, Image.Image] = {}

    # Navy 9-slice frame (36x36 crisp double cyan beveled frame)
    pan = Image.new("RGBA", (36, 36), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pan)
    pd.rounded_rectangle([0, 0, 35, 35], radius=4, fill=c("ink_deep"))
    pd.rounded_rectangle([1, 1, 34, 34], radius=3, fill=c("ui_bg_dark"), outline=c("ui_border_light"), width=2)
    pd.rounded_rectangle([4, 4, 31, 31], radius=2, fill=c("ui_bg_mid"), outline=c("ui_border_inner"))
    items["panel-navy"] = pan

    # Gold CTA 9-slice (36x36)
    gpan = Image.new("RGBA", (36, 36), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gpan)
    gd.rounded_rectangle([0, 0, 35, 35], radius=4, fill=c("ink_deep"))
    gd.rounded_rectangle([1, 1, 34, 34], radius=3, fill=c("ui_gold_base"), outline=c("ui_gold_hi"), width=2)
    gd.rectangle([4, 24, 31, 32], fill=c("ui_gold_shade"))
    items["panel-gold"] = gpan

    # 24x24 crisp pixel icons
    def ico(fn) -> Image.Image:
        im = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
        fn(ImageDraw.Draw(im))
        return im

    def i_bag(d: ImageDraw.ImageDraw):
        d.rounded_rectangle([5, 6, 18, 20], radius=3, fill="#D66E2E", outline=INK)
        d.rounded_rectangle([8, 3, 15, 7], radius=2, outline=INK, width=2)
        d.rectangle([6, 9, 17, 13], fill="#F59B42")
        d.rectangle([10, 12, 13, 15], fill=c("ui_gold_hi"), outline=INK)

    def i_skills(d: ImageDraw.ImageDraw):
        d.rounded_rectangle([4, 3, 19, 20], radius=2, fill=c("scrub_base"), outline=INK)
        d.rectangle([7, 4, 18, 19], fill=c("scrub_hi"))
        d.rectangle([10, 7, 16, 14], fill=c("coat_hi"))
        d.rectangle([5, 4, 6, 19], fill=c("ui_bg_dark"))

    def i_trophy(d: ImageDraw.ImageDraw):
        d.polygon([(6, 4), (17, 4), (15, 13), (8, 13)], fill=c("ui_gold_base"), outline=INK)
        d.rectangle([4, 5, 6, 10], outline=c("ui_gold_shade"), width=1)
        d.rectangle([17, 5, 19, 10], outline=c("ui_gold_shade"), width=1)
        d.rectangle([10, 13, 13, 17], fill=c("ui_gold_shade"), outline=INK)
        d.rectangle([7, 17, 16, 20], fill=c("ui_gold_hi"), outline=INK)

    def i_learning(d: ImageDraw.ImageDraw):
        d.rectangle([2, 5, 11, 18], fill=c("coat_hi"), outline=INK)
        d.rectangle([12, 5, 21, 18], fill=c("coat_base"), outline=INK)
        d.line([(4, 9), (9, 9), (4, 12), (9, 12)], fill=c("scrub_base"))
        d.line([(14, 9), (19, 9), (14, 12), (19, 12)], fill=c("scrub_base"))

    def i_heart(d: ImageDraw.ImageDraw):
        d.polygon([(12, 20), (3, 11), (5, 5), (9, 4), (12, 7), (15, 4), (19, 5), (21, 11)], fill=c("alert_red"), outline=INK)
        d.rectangle([6, 7, 8, 9], fill=(255, 225, 230, 255))

    def i_coin(d: ImageDraw.ImageDraw):
        d.ellipse([4, 4, 19, 19], fill=c("ui_gold_base"), outline=INK, width=2)
        d.ellipse([6, 6, 15, 15], fill=c("ui_gold_hi"))
        d.rectangle([11, 8, 12, 15], fill=c("ui_gold_shade"))

    def i_gear(d: ImageDraw.ImageDraw):
        for gx, gy in [(10, 2), (10, 19), (2, 10), (19, 10), (4, 4), (17, 4), (4, 17), (17, 17)]:
            d.rectangle([gx, gy, gx + 3, gy + 3], fill=c("wall_base"), outline=INK)
        d.ellipse([5, 5, 18, 18], fill=c("wall_hi"), outline=INK, width=2)
        d.ellipse([9, 9, 14, 14], fill=c("ui_bg_dark"), outline=INK)

    def i_clipboard(d: ImageDraw.ImageDraw):
        d.rounded_rectangle([5, 5, 18, 21], radius=2, fill=c("brick_shade"), outline=INK)
        d.rectangle([7, 7, 16, 19], fill=c("coat_hi"))
        d.rectangle([9, 3, 14, 6], fill=c("ui_gold_base"), outline=INK)
        d.line([(9, 11), (14, 11)], fill=c("scrub_base"))
        d.line([(9, 14), (14, 14)], fill=c("scrub_base"))

    def i_check(d: ImageDraw.ImageDraw):
        d.rounded_rectangle([3, 3, 20, 20], radius=3, fill=c("ok_green"), outline=INK)
        d.line([(7, 12), (10, 16), (17, 8)], fill=(255, 255, 255, 255), width=2)

    def i_bulb(d: ImageDraw.ImageDraw):
        d.ellipse([6, 3, 17, 14], fill=c("ui_gold_hi"), outline=INK)
        d.rectangle([9, 14, 14, 19], fill=c("wall_base"), outline=INK)

    def i_trefoil(d: ImageDraw.ImageDraw):
        d.ellipse([3, 3, 20, 20], fill=c("trefoil_yellow"), outline=INK)
        d.pieslice([5, 5, 18, 18], 210, 270, fill=INK)
        d.pieslice([5, 5, 18, 18], 330, 30, fill=INK)
        d.pieslice([5, 5, 18, 18], 90, 150, fill=INK)
        d.ellipse([10, 10, 13, 13], fill=c("trefoil_yellow"), outline=INK)

    items["icon-bag"] = ico(i_bag)
    items["icon-skills"] = ico(i_skills)
    items["icon-achievement"] = ico(i_trophy)
    items["icon-learning"] = ico(i_learning)
    items["icon-heart"] = ico(i_heart)
    items["icon-coin"] = ico(i_coin)
    items["icon-gear"] = ico(i_gear)
    items["icon-clipboard"] = ico(i_clipboard)
    items["icon-check"] = ico(i_check)
    items["icon-bulb"] = ico(i_bulb)
    items["icon-trefoil"] = ico(i_trefoil)

    # Pack cleanly into ui-atlas.png
    atlas_w, atlas_h = 256, 128
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames = {}
    x_cur, y_cur, row_h = 2, 2, 0
    for key, im in items.items():
        if x_cur + im.width + 2 > atlas_w:
            x_cur = 2
            y_cur += row_h + 2
            row_h = 0
        atlas.paste(im, (x_cur, y_cur))
        frames[key] = {"frame": {"x": x_cur, "y": y_cur, "w": im.width, "h": im.height}}
        x_cur += im.width + 2
        row_h = max(row_h, im.height)

    atlas.save(OUT_PUB / "ui-atlas.png")
    (OUT_PUB / "ui-atlas.json").write_text(
        json.dumps({"frames": frames, "meta": {"size": {"w": atlas_w, "h": atlas_h}}}, indent=2),
        encoding="utf-8",
    )
    atlas.resize((atlas_w * 2, atlas_h * 2), Image.Resampling.NEAREST).save(OUT_REV / "ui-atlas-review.png")

def pack_campus_atlas(props: dict[str, Image.Image]) -> None:
    atlas_w = 512
    # Simple shelf packer
    x_cur, y_cur, row_h = 2, 2, 0
    placements = {}
    for key, im in sorted(props.items(), key=lambda kv: -kv[1].height):
        if x_cur + im.width + 2 > atlas_w:
            x_cur = 2
            y_cur += row_h + 2
            row_h = 0
        placements[key] = (x_cur, y_cur, im)
        x_cur += im.width + 2
        row_h = max(row_h, im.height)

    atlas_h = max(64, y_cur + row_h + 4)
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames = {}
    for key, (x, y, im) in placements.items():
        atlas.paste(im, (x, y))
        frames[key] = {"frame": {"x": x, "y": y, "w": im.width, "h": im.height}}

    atlas.save(OUT_PUB / "hospital-campus.png")
    (OUT_PUB / "hospital-campus.json").write_text(
        json.dumps({"frames": frames, "meta": {"size": {"w": atlas_w, "h": atlas_h}}}, indent=2),
        encoding="utf-8",
    )
    atlas.resize((atlas_w * 2, atlas_h * 2), Image.Resampling.NEAREST).save(OUT_REV / "campus-props-review.png")

def build_tiled_map_42x26() -> None:
    """Writes rich 42x26 campus Tiled JSON (all 1-based gid referencing tiles 0..13 extruded)."""
    W, H = 42, 26
    # Tile GIDs (1-based)
    T_GRASS = 1
    T_FLOWER = 2
    T_PLAZA = 3
    T_ROAD = 4
    T_DASH = 5
    T_CURB = 6
    T_HEDGE = 7
    T_LOBBY_FLOOR = 8
    T_LOBBY_WALL = 9
    T_HALL = 10
    T_DOOR_TH = 11
    T_FACADE = 12
    T_ROOF = 13

    ground = [T_GRASS] * (W * H)
    decor = [0] * (W * H)
    collision = [0] * (W * H)
    above = [0] * (W * H)

    def set_t(layer: list[int], x: int, y: int, val: int):
        if 0 <= x < W and 0 <= y < H:
            layer[y * W + x] = val

    # 1. Left road (x=0..4) + dashed divider (x=2) + curb (x=5..6)
    for y in range(H):
        for x in range(5):
            set_t(ground, x, y, T_DASH if x == 2 else T_ROAD)
        set_t(ground, 5, y, T_CURB)
        set_t(ground, 6, y, T_CURB)

    # Borders around outer perimeter
    for x in range(W):
        set_t(collision, x, 0, 1)
        set_t(collision, x, H - 1, 1)
    for y in range(H):
        set_t(collision, 0, y, 1)
        set_t(collision, W - 1, y, 1)

    # 2. Top-center RADIOLOGY building (x=11..30, y=0..9)
    for y in range(0, 4):
        for x in range(11, 31):
            set_t(ground, x, y, T_ROOF)
            set_t(collision, x, y, 1)
    for y in range(4, 9):
        for x in range(11, 31):
            set_t(ground, x, y, T_LOBBY_WALL if y == 4 else T_LOBBY_FLOOR)
            if x == 11 or x == 30:
                set_t(collision, x, y, 1)
            if y == 4:
                set_t(collision, x, y, 1)
    # Front glass arcade wall y=9 with wide entrance opening x=19..22!
    for x in range(11, 31):
        if 19 <= x <= 22:
            set_t(ground, x, 9, T_DOOR_TH)
        else:
            set_t(ground, x, 9, T_FACADE)
            set_t(collision, x, 9, 1)

    # Keep row 5..8 wide open inside cutaway lobby so walking straight in and turning left to Reception never snags
    # Counter collider sits directly on row 4 (y=64..80); nurse stands cleanly right at (248, 92)
    for x in range(25, 28):
        set_t(collision, x, 4, 1)

    # 3. Broad front brick plaza (y=10..13, x=7..35) & vertical promenade down through fountain
    for y in range(10, 14):
        for x in range(7, 36):
            set_t(ground, x, y, T_PLAZA)
    for y in range(14, 24):
        for x in range(18, 24):
            set_t(ground, x, y, T_PLAZA)
    # Circular plaza apron around fountain (center tile ~ x=20..21, y=18..19)
    for y in range(16, 22):
        for x in range(16, 26):
            set_t(ground, x, y, T_PLAZA)
    # Fountain collider (compact 2x2 center basin inside 18..22 -> leaves 2 tiles margin around it!)
    for y in range(18, 20):
        for x in range(20, 22):
            set_t(collision, x, y, 1)

    # 4. East Radiology/CT/MRI hallway walkway (x=31..38, y=10..21)
    for y in range(10, 22):
        for x in range(31, 37):
            set_t(ground, x, y, T_HALL if x >= 34 else T_PLAZA)
        # Wing wall & doors at x=37
        set_t(ground, 37, y, T_FACADE)
        if y not in (12, 16, 20):
            set_t(collision, 37, y, 1)

    # Solid static colliders (ambulance, bus stop, courtyard tree trunks, notice/safety boards, flower hedges)
    # Ambulance parked at x=1..3, y=5..9
    for y in range(5, 10):
        for x in range(1, 4):
            set_t(collision, x, y, 1)
    # Bus stop at x=5..7, y=9..10 (sidewalk curb border)
    for x in range(5, 8):
        set_t(collision, x, 9, 1)
    # Courtyard tree trunks (canopies live on Above visually!)
    for tx, ty in [(9, 13), (9, 20), (30, 13), (30, 20), (14, 23), (27, 23)]:
        set_t(collision, tx, ty, 1)
        set_t(ground, tx, ty, T_FLOWER)
    # Safety/notice boards & signpost trunk bases
    set_t(collision, 12, 16, 1) # signpost base (3-way sign)
    set_t(collision, 28, 10, 1) # safety board base
    set_t(collision, 10, 10, 1) # notice board base
    # Scatter flower patches tastefully on grass lawns
    for fx, fy in [(8, 16), (14, 15), (27, 15), (15, 22), (26, 22), (10, 22)]:
        set_t(ground, fx, fy, T_FLOWER)
    # Hedge border top corners
    for x in range(7, 11):
        set_t(decor, x, 8, T_HEDGE)
    for x in range(31, 35):
        set_t(decor, x, 8, T_HEDGE)

    objects = [
        {"id": 1, "name": "player-spawn", "type": "spawn", "x": 328, "y": 196, "width": 16, "height": 16},
        {"id": 2, "name": "npc-reception", "type": "npc", "x": 248, "y": 104, "width": 16, "height": 16, "properties": [{"name": "npcId", "type": "string", "value": "nurse-reception"}]},
        {"id": 3, "name": "npc-doctor-f", "type": "npc", "x": 248, "y": 176, "width": 16, "height": 16, "properties": [{"name": "npcId", "type": "string", "value": "doctor-female"}]},
        {"id": 4, "name": "npc-doctor-m", "type": "npc", "x": 424, "y": 176, "width": 16, "height": 16, "properties": [{"name": "npcId", "type": "string", "value": "doctor-male"}]},
        {"id": 5, "name": "door-xray", "type": "warp", "x": 576, "y": 192, "width": 16, "height": 16, "properties": [{"name": "targetScene", "type": "string", "value": "XRayRoomScene"}]},
        {"id": 6, "name": "door-ct", "type": "interact", "x": 576, "y": 256, "width": 16, "height": 16, "properties": [{"name": "locked", "type": "bool", "value": True}]},
        {"id": 7, "name": "door-mri", "type": "interact", "x": 576, "y": 320, "width": 16, "height": 16, "properties": [{"name": "locked", "type": "bool", "value": True}]},
        {"id": 8, "name": "garden-marker-drop", "type": "quest_target", "x": 256, "y": 320, "width": 16, "height": 16, "properties": [{"name": "questId", "type": "string", "value": "s1-garden-marker"}]},
        {"id": 9, "name": "safety-board", "type": "interact", "x": 448, "y": 176, "width": 16, "height": 16},
        {"id": 10, "name": "chest-lightbox", "type": "interact", "x": 408, "y": 104, "width": 16, "height": 16},
        {"id": 11, "name": "camera-bounds", "type": "camera_bounds", "x": 0, "y": 0, "width": W * 16, "height": H * 16},
    ]

    tiled_map = {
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
            {"name": "Objects", "type": "objectgroup", "objects": objects},
        ],
    }
    OUT_MAP.write_text(json.dumps(tiled_map), encoding="utf-8")

def main():
    draw_extruded_tileset()
    props = make_courtyard_props()
    pack_campus_atlas(props)
    build_ui_atlas()
    build_tiled_map_42x26()
    print("Built hospital-tiles, hospital-campus.{png,json}, ui-atlas.{png,json}, and 42x26 map cleanly.")

if __name__ == "__main__":
    main()
