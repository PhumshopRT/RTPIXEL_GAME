"""
Generates cohesive 16-bit SNES/GBA pixel props for Phase 3 Hospital Zones (`zone.*`)
using the master palette (`art/palette/radtech.palette.json`) and crisp #141A33 outlines at $0 cost.
Outputs:
- public/assets/zone-props.{png,json}
- art/review/zone-props-review.png
"""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw

from build_hospital_campus import INK, c

ROOT = Path(".")
OUT_PUB = ROOT / "public/assets"
OUT_REV = ROOT / "art/review"
OUT_PUB.mkdir(parents=True, exist_ok=True)
OUT_REV.mkdir(parents=True, exist_ok=True)


def pack_atlas(items: dict[str, Image.Image], pad: int = 2) -> tuple[Image.Image, dict]:
    max_w = 512
    x = pad
    y = pad
    row_h = 0
    placed: list[tuple[str, int, int, Image.Image]] = []
    for name, img in items.items():
        if x + img.width + pad > max_w:
            x = pad
            y += row_h + pad
            row_h = 0
        placed.append((name, x, y, img))
        x += img.width + pad
        row_h = max(row_h, img.height)

    atlas_h = max(64, y + row_h + pad)
    sheet = Image.new("RGBA", (max_w, atlas_h), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for name, px, py, img in placed:
        sheet.paste(img, (px, py))
        frames[name] = {
            "frame": {"x": px, "y": py, "w": img.width, "h": img.height},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": img.width, "h": img.height},
            "sourceSize": {"w": img.width, "h": img.height},
        }
    return sheet, {"frames": frames, "meta": {"size": {"w": max_w, "h": atlas_h}}}


def make_craft_bench() -> Image.Image:
    im = Image.new("RGBA", (64, 42), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([2, 12, 61, 39], radius=3, fill=c("brick_shade"), outline=INK)
    d.rectangle([4, 14, 59, 21], fill=c("wall_hi"))
    d.rectangle([4, 22, 59, 37], fill=c("brick_base"))
    # Oscilloscope & lead plate tray on workbench
    d.rectangle([8, 4, 28, 17], fill=c("ui_bg_mid"), outline=INK)
    d.rectangle([10, 6, 26, 15], fill=c("ok_green"))
    d.line([(11, 10), (15, 7), (19, 13), (24, 9)], fill=INK, width=1)
    # Golden calibration tool & lead block
    d.rectangle([34, 8, 46, 17], fill=c("ui_gold_base"), outline=INK)
    d.rectangle([48, 10, 57, 17], fill=c("scrub_base"), outline=INK)
    return im


def make_qa_terminal() -> Image.Image:
    im = Image.new("RGBA", (58, 44), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([2, 14, 55, 41], radius=3, fill=c("ui_bg_mid"), outline=INK)
    d.rectangle([4, 16, 53, 23], fill=c("wall_base"))
    # Dual DICOM monitors showing diagnostic waveform & chest mini silhouette
    for mx in (7, 30):
        d.rectangle([mx, 3, mx + 20, 17], fill=c("ui_bg_dark"), outline=INK)
        d.rectangle([mx + 2, 5, mx + 18, 15], fill=c("glass_base"))
    d.ellipse([12, 7, 21, 13], fill=c("coat_hi"))
    d.line([(33, 10), (46, 10)], fill=c("trefoil_yellow"), width=2)
    # Acrylic phantom cube on desk right
    d.rectangle([42, 26, 52, 34], fill=c("glass_hi"), outline=INK)
    return im


def make_shop_counter() -> Image.Image:
    im = Image.new("RGBA", (68, 44), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([2, 12, 65, 41], radius=4, fill=c("ui_bg_mid"), outline=INK)
    d.rectangle([4, 14, 63, 21], fill=c("coat_hi"))
    d.rectangle([4, 22, 63, 39], fill=c("scrub_base"))
    # Display boxes + register
    d.rectangle([10, 4, 26, 16], fill=c("ui_gold_base"), outline=INK)
    d.rectangle([32, 6, 46, 16], fill=c("ui_bg_dark"), outline=INK)
    d.rectangle([34, 8, 44, 13], fill=c("glass_hi"))
    d.rectangle([50, 7, 60, 16], fill=c("ok_green"), outline=INK)
    return im


def make_cafe_counter() -> Image.Image:
    im = Image.new("RGBA", (68, 44), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Striped teal-and-cream cafe canopy edge + espresso counter
    d.rounded_rectangle([2, 12, 65, 41], radius=4, fill=c("brick_shade"), outline=INK)
    d.rectangle([4, 14, 63, 21], fill=c("coat_hi"))
    for sx in range(4, 60, 12):
        d.rectangle([sx, 14, sx + 5, 20], fill=c("ui_gold_base"))
    d.rectangle([4, 22, 63, 39], fill=c("brick_base"))
    # Thai tea cup + espresso unit
    d.rectangle([10, 4, 26, 16], fill=c("wall_base"), outline=INK)
    d.rectangle([13, 7, 23, 13], fill=c("ui_bg_dark"))
    d.rectangle([40, 8, 46, 16], fill=c("ui_gold_hi"), outline=INK)
    d.rectangle([50, 8, 56, 16], fill=c("alert_red"), outline=INK)
    return im


def make_porter_kiosk() -> Image.Image:
    im = Image.new("RGBA", (38, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Pedestal + glowing Kafra-style Radiology Porter beacon
    d.rounded_rectangle([5, 16, 32, 45], radius=4, fill=c("ui_bg_mid"), outline=INK)
    d.rectangle([7, 18, 30, 26], fill=c("ui_gold_base"), outline=INK)
    d.rectangle([9, 28, 28, 42], fill=c("scrub_base"))
    # Beacon sign post
    d.rectangle([16, 4, 21, 18], fill=c("wall_base"), outline=INK)
    d.ellipse([11, 2, 26, 13], fill=c("water_hi"), outline=INK, width=2)
    d.ellipse([15, 5, 22, 10], fill=c("coat_hi"))
    return im


def make_roentgen_statue() -> Image.Image:
    im = Image.new("RGBA", (44, 58), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([4, 34, 39, 55], radius=3, fill=c("wall_shade"), outline=INK, width=2)
    d.rectangle([7, 36, 36, 46], fill=c("wall_hi"))
    d.rectangle([12, 48, 31, 52], fill=c("ui_gold_base"), outline=INK)
    # Stone/gold memorial bust + aura halo disc
    d.ellipse([13, 6, 30, 22], fill=c("ui_gold_hi"), outline=INK, width=2)
    d.polygon([(10, 35), (14, 21), (29, 21), (33, 35)], fill=c("coat_base"), outline=INK)
    d.ellipse([17, 10, 26, 17], fill=c("ui_gold_base"))
    return im


def make_rift_portal() -> Image.Image:
    im = Image.new("RGBA", (54, 62), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Stone/metal dungeon arch + shimmering scatter vortex core
    d.rounded_rectangle([3, 4, 50, 58], radius=18, fill=c("ui_bg_mid"), outline=INK, width=2)
    d.rounded_rectangle([9, 10, 44, 56], radius=14, fill=c("ui_bg_dark"), outline=c("water_hi"))
    d.ellipse([13, 16, 40, 50], fill=(74, 152, 232, 220))
    d.ellipse([18, 22, 35, 44], fill=(158, 228, 255, 240))
    d.rectangle([18, 8, 35, 13], fill=c("trefoil_yellow"), outline=INK)
    return im


def make_mobile_xray() -> Image.Image:
    im = Image.new("RGBA", (48, 52), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Rolling wheels & base carriage
    d.ellipse([8, 41, 17, 50], fill=INK)
    d.ellipse([30, 41, 39, 50], fill=INK)
    d.rounded_rectangle([8, 24, 39, 43], radius=3, fill=c("coat_base"), outline=INK, width=2)
    d.rectangle([12, 27, 25, 36], fill=c("scrub_base"))
    # Vertical mast + overhead tube arm
    d.rectangle([28, 6, 34, 26], fill=c("wall_base"), outline=INK)
    d.rectangle([12, 6, 34, 12], fill=c("coat_hi"), outline=INK)
    d.rectangle([10, 12, 20, 19], fill=c("ui_gold_base"), outline=INK)
    return im


def make_practice_dummy() -> Image.Image:
    im = Image.new("RGBA", (36, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle([14, 32, 21, 45], fill=c("wall_shade"), outline=INK)
    d.rectangle([9, 42, 26, 46], fill=c("ui_bg_mid"), outline=INK)
    d.rounded_rectangle([9, 14, 26, 34], radius=3, fill=c("gown_base"), outline=INK)
    d.ellipse([12, 4, 23, 15], fill=c("gown_hi"), outline=INK)
    return im


def make_wing_portal() -> Image.Image:
    im = Image.new("RGBA", (36, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([2, 2, 33, 29], radius=4, fill=c("ui_bg_mid"), outline=INK, width=2)
    d.rectangle([5, 5, 30, 26], fill=c("glass_base"), outline=c("ui_gold_base"))
    d.polygon([(14, 10), (24, 15), (14, 21)], fill=c("ui_gold_hi"))
    return im


def make_ct_gantry() -> Image.Image:
    im = Image.new("RGBA", (64, 56), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([10, 46, 54, 53], fill=c("ink_deep", 95))
    # Multi-slice CT donut gantry frame + warning yellow ring
    d.rounded_rectangle([10, 4, 53, 45], radius=12, fill=c("coat_base"), outline=INK, width=2)
    d.rounded_rectangle([14, 8, 49, 41], radius=10, fill=c("wall_base"))
    d.ellipse([19, 12, 44, 37], fill=c("ui_bg_dark"), outline=c("trefoil_yellow"), width=2)
    d.ellipse([23, 16, 40, 33], fill=c("ui_bg_mid"))
    # Motorized CT couch extending forward
    d.rounded_rectangle([22, 28, 41, 49], radius=3, fill=c("scrub_base"), outline=INK)
    d.rectangle([25, 31, 38, 45], fill=c("coat_hi"))
    d.rectangle([42, 10, 48, 16], fill=c("ok_green"), outline=INK)
    return im


def make_mri_scanner() -> Image.Image:
    im = Image.new("RGBA", (64, 56), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([10, 46, 54, 53], fill=c("ink_deep", 95))
    # 3.0T cylindrical cryogen magnet shell + Zone IV magnetic alert strip
    d.rounded_rectangle([8, 4, 55, 45], radius=14, fill=c("coat_hi"), outline=INK, width=2)
    d.rounded_rectangle([12, 8, 51, 20], radius=6, fill=c("wall_base"))
    d.ellipse([18, 12, 45, 38], fill=c("glass_dark"), outline=c("water_base"), width=2)
    d.ellipse([23, 17, 40, 33], fill=c("ui_bg_dark"))
    # Quench warning triangle + coil bed
    d.rounded_rectangle([22, 27, 41, 49], radius=3, fill=c("wall_shade"), outline=INK)
    d.rectangle([25, 31, 38, 45], fill=c("gown_base"))
    d.rectangle([12, 12, 16, 18], fill=c("alert_red"), outline=INK)
    return im


def make_linac_gantry() -> Image.Image:
    im = Image.new("RGBA", (64, 58), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([12, 48, 52, 55], fill=c("ink_deep", 95))
    # Upright gantry stand + rotating C-arm head & treatment couch
    d.rounded_rectangle([16, 4, 47, 42], radius=6, fill=c("wall_base"), outline=INK, width=2)
    d.rounded_rectangle([20, 8, 43, 22], radius=4, fill=c("scrub_shade"), outline=INK)
    # Beam collimator head + green isocenter laser cross
    d.rectangle([25, 22, 38, 30], fill=c("ui_gold_base"), outline=INK)
    d.line([(31, 30), (31, 44)], fill=c("ok_green"), width=2)
    # Radiotherapy couch & base pedestal
    d.rounded_rectangle([22, 36, 41, 49], radius=3, fill=c("coat_base"), outline=INK)
    d.rectangle([24, 38, 39, 44], fill=c("ui_bg_mid"))
    return im


def make_pet_scanner() -> Image.Image:
    im = Image.new("RGBA", (64, 56), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([10, 46, 54, 53], fill=c("ink_deep", 95))
    # Twin-ring PET/CT gantry + 511keV crystal shimmer + trefoil FDG cart
    d.rounded_rectangle([10, 4, 53, 45], radius=10, fill=c("wall_hi"), outline=INK, width=2)
    d.ellipse([18, 12, 45, 38], fill=c("ui_bg_dark"), outline=c("ui_gold_base"), width=2)
    d.ellipse([23, 17, 40, 33], fill=c("scrub_shade"))
    d.rounded_rectangle([22, 28, 41, 49], radius=3, fill=c("coat_base"), outline=INK)
    # Radioisotope Yellow FDG injector caddy on side
    d.rounded_rectangle([46, 26, 57, 45], radius=2, fill=c("trefoil_yellow"), outline=INK)
    d.rectangle([49, 29, 54, 34], fill=c("alert_red"))
    return im


def main() -> None:
    items = {
        "craft-bench": make_craft_bench(),
        "qa-terminal": make_qa_terminal(),
        "shop-counter": make_shop_counter(),
        "cafe-counter": make_cafe_counter(),
        "porter-kiosk": make_porter_kiosk(),
        "roentgen-statue": make_roentgen_statue(),
        "rift-portal": make_rift_portal(),
        "mobile-xray": make_mobile_xray(),
        "practice-dummy": make_practice_dummy(),
        "wing-portal": make_wing_portal(),
        "ct-gantry": make_ct_gantry(),
        "mri-scanner": make_mri_scanner(),
        "linac-gantry": make_linac_gantry(),
        "pet-scanner": make_pet_scanner(),
    }
    sheet, meta = pack_atlas(items)
    sheet.save(OUT_PUB / "zone-props.png", optimize=True)
    (OUT_PUB / "zone-props.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Save visual inspection sheet at 2x scale
    rw = 512
    rh = max(240, sheet.height * 2 + 24)
    rev = Image.new("RGBA", (rw, rh), (16, 32, 74, 255))
    scaled = sheet.resize((sheet.width, sheet.height), Image.Resampling.NEAREST)
    rev.paste(scaled, (0, 12), scaled)
    rev.save(OUT_REV / "zone-props-review.png", optimize=True)
    print(f"Built zone-props ({len(items)} props) & review sheet cleanly.")


if __name__ == "__main__":
    main()
