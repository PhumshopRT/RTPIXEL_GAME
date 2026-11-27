"""
Generates $0 16-bit SNES/GBA pixel art sprites for Expansion Phase 4 (`dungeon.scatter_crypt`):
- Quantum Mottle Slime (`enemy-mottle-slime-0/1`)
- Radiopaque Artifact Mimic (`enemy-artifact-mimic-0/1`)
- 90-degree Compton Scatter Bat (`enemy-scatter-bat-0/1`)
- Mini-Boss Foggy Grid Wraith (`boss-fog-wraith-0`)
- Main Boss Lord Scattered Photon (`boss-lord-scatter-0/1`)
- Duty Treasure Chests (`loot-chest-closed`, `loot-chest-open`)
- Crisp Pixel Combat VFX (`fx-collimator-ray`, `fx-lead-dome`)

Strictly locks onto `art/palette/radtech.palette.json` + `#141A33` 1px outlines.
Outputs:
- public/assets/dungeon-crypt.{png,json}
- art/review/dungeon-crypt-review.png
"""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw

from build_hospital_campus import INK, c
from build_zone_props import pack_atlas

ROOT = Path(".")
OUT_PUB = ROOT / "public/assets"
OUT_REV = ROOT / "art/review"
OUT_PUB.mkdir(parents=True, exist_ok=True)
OUT_REV.mkdir(parents=True, exist_ok=True)


def make_mottle_slime(frame: int) -> Image.Image:
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    dy = 2 if frame == 1 else 0
    w_pad = -2 if frame == 1 else 0
    # Shadow
    d.ellipse([6, 25, 25, 30], fill=c("ink_deep", 90))
    # Gelatinous dithered dome
    d.rounded_rectangle([4 - w_pad, 10 + dy, 27 + w_pad, 27], radius=9, fill=c("scrub_base"), outline=INK)
    d.rounded_rectangle([6 - w_pad, 12 + dy, 24 + w_pad, 20], radius=5, fill=c("scrub_hi"))
    # Quantum Mottle noise speckles
    for sx, sy, col in [
        (9, 14, "coat_hi"),
        (13, 17, "ink_soft"),
        (20, 15, "glass_hi"),
        (17, 21, "ink_soft"),
        (11, 22, "coat_hi"),
        (22, 20, "ink_soft"),
    ]:
        d.rectangle([sx, sy + dy, sx + 1, sy + 1 + dy], fill=c(col))
    # Expressive eyes
    d.rectangle([10, 17 + dy, 12, 20 + dy], fill=INK)
    d.rectangle([19, 17 + dy, 21, 20 + dy], fill=INK)
    d.point((10, 17 + dy), fill=c("coat_hi"))
    d.point((19, 17 + dy), fill=c("coat_hi"))
    return im


def make_artifact_mimic(frame: int) -> Image.Image:
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    lid_open = 4 if frame == 1 else 0
    d.ellipse([5, 25, 26, 30], fill=c("ink_deep", 90))
    # Metal chest base
    d.rounded_rectangle([4, 15, 27, 27], radius=2, fill=c("road_dark"), outline=INK)
    d.rectangle([6, 17, 25, 25], fill=c("road_base"))
    # Lid + metallic artifact hazard glint (#FFC94A)
    d.rounded_rectangle([3, 7 - lid_open, 28, 16 - lid_open // 2], radius=3, fill=c("wall_shade"), outline=INK)
    d.rectangle([13, 14 - lid_open // 2, 18, 19], fill=c("ui_gold_base"), outline=INK)
    if frame == 1:
        # Teeth & glowing red necklace pendant core
        d.rectangle([6, 14, 25, 17], fill=c("alert_red"))
        for tx in (7, 11, 16, 21):
            d.rectangle([tx, 13, tx + 2, 15], fill=c("coat_hi"))
    else:
        d.rectangle([5, 9, 26, 11], fill=c("ui_gold_base"))
    return im


def make_scatter_bat(frame: int) -> Image.Image:
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    wing_y = 6 if frame == 0 else 14
    # Wings (strict 90 deg angular silhouettes)
    d.polygon([(16, 15), (2, wing_y), (5, 21), (13, 19)], fill=c("ink_soft"), outline=INK)
    d.polygon([(16, 15), (29, wing_y), (26, 21), (19, 19)], fill=c("ink_soft"), outline=INK)
    # Body core
    d.ellipse([11, 11, 20, 22], fill=c("ui_bg_mid"), outline=INK)
    # Glowing hazard scatter eyes & trefoil crest
    d.rectangle([13, 15, 14, 17], fill=c("trefoil_yellow"))
    d.rectangle([17, 15, 18, 17], fill=c("trefoil_yellow"))
    d.rectangle([14, 9, 17, 11], fill=c("glass_hi"))
    return im


def make_fog_wraith() -> Image.Image:
    im = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([10, 40, 38, 45], fill=c("ink_deep", 95))
    # Jagged foggy cloak
    d.polygon([(24, 5), (39, 16), (37, 40), (30, 35), (24, 41), (18, 35), (11, 40), (9, 16)], fill=c("wall_shade"), outline=INK)
    d.polygon([(24, 9), (34, 17), (33, 33), (24, 36), (15, 33), (14, 17)], fill=c("ui_bg_mid"))
    # Upside-down Grid stripes across face
    for gx in range(17, 32, 3):
        d.line([(gx, 14), (gx, 28)], fill=c("scrub_hi"), width=1)
    d.rectangle([17, 19, 21, 22], fill=c("trefoil_yellow"), outline=INK)
    d.rectangle([27, 19, 31, 22], fill=c("trefoil_yellow"), outline=INK)
    return im


def make_lord_scatter(frame: int) -> Image.Image:
    im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    bob = -2 if frame == 1 else 0
    d.ellipse([12, 53, 52, 60], fill=c("ink_deep", 110))
    # Twin radiating Compton scatter wing pylons
    d.polygon([(8, 28 + bob), (22, 18 + bob), (22, 42 + bob), (6, 36 + bob)], fill=c("ui_bg_mid"), outline=INK)
    d.polygon([(55, 28 + bob), (41, 18 + bob), (41, 42 + bob), (57, 36 + bob)], fill=c("ui_bg_mid"), outline=INK)
    d.rectangle([10, 26 + bob, 18, 32 + bob], fill=c("alert_red"))
    d.rectangle([45, 26 + bob, 53, 32 + bob], fill=c("alert_red"))
    # Central Armored Collimator Torso + Crown
    d.rounded_rectangle([20, 12 + bob, 43, 48 + bob], radius=6, fill=c("scrub_shade"), outline=INK)
    d.rounded_rectangle([23, 15 + bob, 40, 44 + bob], radius=4, fill=c("ui_bg_mid"))
    # Radiation Trefoil Core
    core_col = c("ui_gold_hi") if frame == 1 else c("trefoil_yellow")
    d.ellipse([25, 24 + bob, 38, 37 + bob], fill=core_col, outline=INK)
    d.ellipse([29, 28 + bob, 34, 33 + bob], fill=c("alert_red"), outline=INK)
    # Visor Crown
    d.polygon([(22, 12 + bob), (27, 4 + bob), (32, 9 + bob), (37, 4 + bob), (41, 12 + bob)], fill=c("ui_gold_base"), outline=INK)
    d.rectangle([25, 16 + bob, 38, 20 + bob], fill=c("glass_hi"), outline=INK)
    return im


def make_loot_chest(opened: bool) -> Image.Image:
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([5, 25, 26, 30], fill=c("ink_deep", 90))
    d.rounded_rectangle([4, 15, 27, 27], radius=2, fill=c("scrub_base"), outline=INK)
    if not opened:
        d.rounded_rectangle([4, 9, 27, 17], radius=3, fill=c("ui_gold_base"), outline=INK)
        d.rectangle([14, 14, 17, 19], fill=c("coat_hi"), outline=INK)
    else:
        d.rounded_rectangle([4, 5, 27, 13], radius=2, fill=c("ui_gold_shade"), outline=INK)
        d.ellipse([10, 11, 21, 18], fill=c("ui_gold_hi"), outline=INK)
    return im


def make_collimator_ray() -> Image.Image:
    im = Image.new("RGBA", (64, 20), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([2, 4, 61, 15], radius=5, fill=c("scrub_hi", 220), outline=INK)
    d.rounded_rectangle([6, 7, 57, 12], radius=3, fill=c("glass_hi"))
    d.line([(10, 9), (53, 9)], fill=c("coat_hi"), width=2)
    return im


def make_lead_dome() -> Image.Image:
    im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([2, 2, 61, 61], fill=c("glass_base", 75), outline=c("ui_border_light", 220), width=2)
    d.arc([6, 6, 57, 57], start=200, end=340, fill=c("coat_hi", 210), width=2)
    d.polygon([(32, 12), (48, 22), (48, 42), (32, 52), (16, 42), (16, 22)], outline=c("ui_border_light", 140))
    return im


def build() -> None:
    frames = {
        "enemy-mottle-slime-0": make_mottle_slime(0),
        "enemy-mottle-slime-1": make_mottle_slime(1),
        "enemy-artifact-mimic-0": make_artifact_mimic(0),
        "enemy-artifact-mimic-1": make_artifact_mimic(1),
        "enemy-scatter-bat-0": make_scatter_bat(0),
        "enemy-scatter-bat-1": make_scatter_bat(1),
        "boss-fog-wraith-0": make_fog_wraith(),
        "boss-lord-scatter-0": make_lord_scatter(0),
        "boss-lord-scatter-1": make_lord_scatter(1),
        "loot-chest-closed": make_loot_chest(False),
        "loot-chest-open": make_loot_chest(True),
        "fx-collimator-ray": make_collimator_ray(),
        "fx-lead-dome": make_lead_dome(),
    }
    sheet, meta = pack_atlas(frames, pad=2)
    sheet.save(OUT_PUB / "dungeon-crypt.png")
    (OUT_PUB / "dungeon-crypt.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Save 2x crisp review sheet for visual inspection
    review = sheet.resize((sheet.width * 2, sheet.height * 2), Image.Resampling.NEAREST)
    bg = Image.new("RGBA", review.size, c("ui_bg_dark"))
    bg.alpha_composite(review)
    bg.save(OUT_REV / "dungeon-crypt-review.png")
    print(f"Built dungeon-crypt ({len(frames)} sprites) & review sheet cleanly.")


if __name__ == "__main__":
    build()
