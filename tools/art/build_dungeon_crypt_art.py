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


def make_fog_wraith(frame: int = 0) -> Image.Image:
    im = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    dy = -2 if frame == 1 else 0
    d.ellipse([10, 40, 38, 45], fill=c("ink_deep", 95))
    # Jagged foggy cloak
    d.polygon([(24, 5 + dy), (39, 16 + dy), (37, 40 + dy), (30, 35 + dy), (24, 41 + dy), (18, 35 + dy), (11, 40 + dy), (9, 16 + dy)], fill=c("wall_shade"), outline=INK)
    d.polygon([(24, 9 + dy), (34, 17 + dy), (33, 33 + dy), (24, 36 + dy), (15, 33 + dy), (14, 17 + dy)], fill=c("ui_bg_mid"))
    # Upside-down Grid stripes across face
    for gx in range(17, 32, 3):
        d.line([(gx, 14 + dy), (gx, 28 + dy)], fill=c("scrub_hi"), width=1)
    d.rectangle([17, 19 + dy, 21, 22 + dy], fill=c("trefoil_yellow"), outline=INK)
    d.rectangle([27, 19 + dy, 31, 22 + dy], fill=c("trefoil_yellow"), outline=INK)
    return im


def make_ferro_imp(frame: int) -> Image.Image:
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    dy = -2 if frame == 1 else 0
    d.ellipse([7, 25, 24, 29], fill=c("ink_deep", 90))
    # Magnetized metallic torso + O2 cylinder horns
    d.rounded_rectangle([8, 10 + dy, 23, 24 + dy], radius=4, fill=c("alert_red"), outline=INK)
    d.rectangle([10, 12 + dy, 21, 17 + dy], fill=c("coat_hi"))
    d.polygon([(9, 10 + dy), (5, 4 + dy), (12, 9 + dy)], fill=c("wall_shade"), outline=INK)
    d.polygon([(22, 10 + dy), (26, 4 + dy), (19, 9 + dy)], fill=c("wall_shade"), outline=INK)
    d.rectangle([11, 18 + dy, 13, 21 + dy], fill=INK)
    d.rectangle([18, 18 + dy, 20, 21 + dy], fill=INK)
    return im


def make_dr_dose_creep(frame: int) -> Image.Image:
    im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    bob = -2 if frame == 1 else 0
    d.ellipse([12, 53, 52, 60], fill=c("ink_deep", 110))
    # Outer CT Helical Ring Halo
    d.ellipse([8, 8 + bob, 55, 51 + bob], outline=c("ui_gold_base"), width=4)
    d.ellipse([11, 11 + bob, 52, 48 + bob], outline=INK, width=2)
    # Armored Gantry Core & glowing X-ray fan beam eyes
    d.rounded_rectangle([18, 16 + bob, 45, 44 + bob], radius=8, fill=c("coat_base"), outline=INK)
    d.ellipse([23, 21 + bob, 40, 38 + bob], fill=c("ui_bg_dark"), outline=INK)
    beam_col = c("trefoil_yellow") if frame == 1 else c("alert_red")
    d.rectangle([26, 26 + bob, 30, 31 + bob], fill=beam_col)
    d.rectangle([33, 26 + bob, 37, 31 + bob], fill=beam_col)
    d.rectangle([22, 42 + bob, 41, 49 + bob], fill=c("scrub_base"), outline=INK)
    return im


def make_tesla_poltergeist(frame: int) -> Image.Image:
    im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    bob = -2 if frame == 1 else 0
    d.ellipse([12, 53, 52, 60], fill=c("ink_deep", 100))
    # Cryogenic Quench Plume & 3.0T Horseshoe Field Arcs
    d.arc([6, 8 + bob, 57, 52 + bob], start=190, end=350, fill=c("water_hi"), width=3)
    d.polygon([(14, 48 + bob), (18, 16 + bob), (32, 6 + bob), (46, 16 + bob), (50, 48 + bob), (38, 42 + bob), (32, 49 + bob), (25, 42 + bob)], fill=c("glass_base"), outline=INK)
    d.polygon([(20, 40 + bob), (23, 18 + bob), (32, 12 + bob), (41, 18 + bob), (44, 40 + bob)], fill=c("water_hi" if frame == 1 else "glass_hi"))
    d.rectangle([24, 23 + bob, 29, 27 + bob], fill=INK)
    d.rectangle([35, 23 + bob, 40, 27 + bob], fill=INK)
    d.rectangle([26, 32 + bob, 37, 36 + bob], fill=c("alert_red"), outline=INK)
    return im


def make_phantom_linac(frame: int) -> Image.Image:
    im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    bob = -2 if frame == 1 else 0
    d.ellipse([12, 53, 52, 60], fill=c("ink_deep", 110))
    # C-Arm Isocenter Armor + MLC Jaw Wings
    d.rectangle([8, 22 + bob, 22, 38 + bob], fill=c("wall_shade"), outline=INK)
    d.rectangle([41, 22 + bob, 55, 38 + bob], fill=c("wall_shade"), outline=INK)
    d.rounded_rectangle([18, 10 + bob, 45, 48 + bob], radius=6, fill=c("coat_shade"), outline=INK)
    d.rectangle([22, 14 + bob, 41, 30 + bob], fill=c("ui_bg_mid"), outline=INK)
    # Green/Red Laser Isocenter Crosshair Core
    laser = c("scrub_hi") if frame == 0 else c("ui_gold_hi")
    d.line([(32, 16 + bob), (32, 44 + bob)], fill=laser, width=2)
    d.line([(20, 32 + bob), (43, 32 + bob)], fill=laser, width=2)
    d.ellipse([28, 28 + bob, 36, 36 + bob], fill=c("alert_red"), outline=INK)
    return im


def make_halflife_chimera(frame: int) -> Image.Image:
    im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    bob = -2 if frame == 1 else 0
    d.ellipse([10, 53, 54, 60], fill=c("ink_deep", 110))
    # Coincidence 511 keV Twin Crystal Wings
    d.polygon([(6, 26 + bob), (20, 14 + bob), (22, 38 + bob)], fill=c("trefoil_yellow"), outline=INK)
    d.polygon([(57, 26 + bob), (43, 14 + bob), (41, 38 + bob)], fill=c("water_hi"), outline=INK)
    # FDG Isotopic Core Body + Decay Hourglass Crest
    d.rounded_rectangle([20, 12 + bob, 43, 47 + bob], radius=7, fill=c("ui_bg_mid"), outline=INK)
    d.ellipse([24, 21 + bob, 39, 36 + bob], fill=c("ui_gold_hi" if frame == 1 else "scrub_hi"), outline=INK)
    d.polygon([(27, 8 + bob), (36, 8 + bob), (32, 14 + bob)], fill=c("ui_gold_base"), outline=INK)
    d.rectangle([25, 16 + bob, 29, 19 + bob], fill=c("coat_hi"))
    d.rectangle([34, 16 + bob, 38, 19 + bob], fill=c("coat_hi"))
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


def make_lead_baffle_golem(frame: int) -> Image.Image:
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    dy = -1 if frame == 1 else 0
    # Drop shadow anchored near feet (0.5, 1)
    d.ellipse([5, 26, 26, 31], fill=c("ink_deep", 95))
    # Heavy Pb shoulder blocks & torso
    d.rounded_rectangle([3, 10 + dy, 28, 26 + dy], radius=4, fill=c("road_dark"), outline=INK)
    d.rounded_rectangle([6, 8 + dy, 25, 22 + dy], radius=3, fill=c("wall_shade"), outline=INK)
    d.rectangle([6, 22 + dy, 13, 28], fill=c("road_base"), outline=INK)
    d.rectangle([18, 22 + dy, 25, 28], fill=c("road_base"), outline=INK)
    # Pb stamp & visor slit
    d.rectangle([10, 10 + dy, 21, 13 + dy], fill=INK)
    d.rectangle([12, 11 + dy, 19, 12 + dy], fill=c("ui_gold_hi") if frame == 1 else c("trefoil_yellow"))
    d.rectangle([13, 16 + dy, 18, 20 + dy], fill=c("scrub_hi"), outline=INK)
    return im


def make_collimator_drone(frame: int) -> Image.Image:
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    dy = -1 if frame == 1 else 0
    # Ground hover shadow
    d.ellipse([8, 26, 23, 30], fill=c("ink_deep", 85))
    # Geometric aperture body
    d.rounded_rectangle([6, 8 + dy, 25, 23 + dy], radius=4, fill=c("ui_bg_mid"), outline=INK)
    d.rectangle([8, 10 + dy, 23, 21 + dy], fill=c("road_dark"), outline=INK)
    # Moving collimator blades (frame 0 narrow, frame 1 wide flash)
    gap = 4 if frame == 1 else 2
    d.rectangle([10, 12 + dy, 16 - gap, 19 + dy], fill=c("wall_shade"))
    d.rectangle([16 + gap, 12 + dy, 21, 19 + dy], fill=c("wall_shade"))
    d.rectangle([15 - (1 if frame == 1 else 0), 12 + dy, 16 + (1 if frame == 1 else 0), 19 + dy], fill=c("glass_hi"))
    d.rectangle([14, 5 + dy, 17, 8 + dy], fill=c("ui_gold_base"), outline=INK)
    return im


def build() -> None:
    frames = {
        "enemy-mottle-slime-0": make_mottle_slime(0),
        "enemy-mottle-slime-1": make_mottle_slime(1),
        "enemy-artifact-mimic-0": make_artifact_mimic(0),
        "enemy-artifact-mimic-1": make_artifact_mimic(1),
        "enemy-scatter-bat-0": make_scatter_bat(0),
        "enemy-scatter-bat-1": make_scatter_bat(1),
        "enemy-lead-baffle-golem-0": make_lead_baffle_golem(0),
        "enemy-lead-baffle-golem-1": make_lead_baffle_golem(1),
        "enemy-collimator-drone-0": make_collimator_drone(0),
        "enemy-collimator-drone-1": make_collimator_drone(1),
        "boss-fog-wraith-0": make_fog_wraith(0),
        "boss-fog-wraith-1": make_fog_wraith(1),
        "boss-lord-scatter-0": make_lord_scatter(0),
        "boss-lord-scatter-1": make_lord_scatter(1),
        "enemy-ferro-imp-0": make_ferro_imp(0),
        "enemy-ferro-imp-1": make_ferro_imp(1),
        "boss-dr-dose-creep-0": make_dr_dose_creep(0),
        "boss-dr-dose-creep-1": make_dr_dose_creep(1),
        "boss-tesla-poltergeist-0": make_tesla_poltergeist(0),
        "boss-tesla-poltergeist-1": make_tesla_poltergeist(1),
        "boss-phantom-linac-0": make_phantom_linac(0),
        "boss-phantom-linac-1": make_phantom_linac(1),
        "boss-halflife-chimera-0": make_halflife_chimera(0),
        "boss-halflife-chimera-1": make_halflife_chimera(1),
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
