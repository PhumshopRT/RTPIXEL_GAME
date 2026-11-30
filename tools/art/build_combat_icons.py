"""
Generates crisp 24x24 pixel combat skill & hospital consumable icons matching
`public/assets/ui-atlas.png` size (24x24), #141A33 outline, and strict
51-color `art/palette/radtech.palette.json` palette (binary alpha 0/255).

Outputs:
- public/assets/combat-icons.{png,json}
- art/review/combat-icons-review.png
"""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(".")
PALETTE = json.loads((ROOT / "art/palette/radtech.palette.json").read_text(encoding="utf-8"))["colors"]
OUT_PUB = ROOT / "public" / "assets"
OUT_REV = ROOT / "art" / "review"


def c(name: str) -> tuple[int, int, int, int]:
    h = PALETTE[name].lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


INK = c("ink_deep")


def make_icon(draw_fn) -> Image.Image:
    im = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    draw_fn(d, im)
    return im


def icon_basic_attack(d: ImageDraw.ImageDraw, _im: Image.Image) -> None:
    # Diagonal luminous pulse slash (no trefoil!)
    d.polygon([(4, 19), (7, 13), (15, 5), (20, 4), (19, 9), (11, 17)], fill=c("scrub_base"), outline=INK)
    d.line([(6, 17), (17, 6)], fill=c("water_base"), width=2)
    d.line([(8, 15), (18, 5)], fill=c("water_hi"), width=1)
    d.rectangle([17, 4, 19, 6], fill=c("coat_hi"))
    # Handle / collimator grip
    d.polygon([(3, 18), (6, 21), (8, 19), (5, 16)], fill=c("ui_gold_base"), outline=INK)
    d.point((14, 14), fill=c("water_hi"))
    d.point((10, 8), fill=c("coat_hi"))


def icon_pulse_scan(d: ImageDraw.ImageDraw, _im: Image.Image) -> None:
    # Diagnostic radar / wireframe diamond scan
    d.rounded_rectangle([2, 2, 21, 21], radius=4, fill=c("ui_bg_dark"), outline=INK)
    d.arc([4, 4, 19, 19], 200, 340, fill=c("water_base"), width=2)
    d.arc([4, 4, 19, 19], 20, 160, fill=c("scrub_hi"), width=2)
    d.polygon([(12, 5), (18, 12), (12, 18), (6, 12)], outline=c("water_hi"))
    d.line([(12, 3), (12, 8)], fill=c("coat_hi"))
    d.line([(12, 16), (12, 20)], fill=c("coat_hi"))
    d.line([(3, 12), (8, 12)], fill=c("coat_hi"))
    d.line([(16, 12), (20, 12)], fill=c("coat_hi"))
    d.rectangle([11, 11, 13, 13], fill=c("coat_hi"))


def icon_photon_burst(d: ImageDraw.ImageDraw, _im: Image.Image) -> None:
    # High-velocity cyan plasma burst orb with 3-streak comet tail (no trefoil!)
    d.line([(2, 19), (10, 11)], fill=c("scrub_base"), width=2)
    d.line([(3, 13), (9, 9)], fill=c("water_base"), width=1)
    d.line([(7, 20), (12, 14)], fill=c("water_base"), width=1)
    d.ellipse([9, 4, 20, 15], fill=c("water_base"), outline=INK)
    d.ellipse([11, 6, 18, 13], fill=c("water_hi"))
    d.ellipse([13, 7, 16, 10], fill=c("coat_hi"))
    # Speed sparks
    d.point((18, 3), fill=c("coat_hi"))
    d.point((20, 16), fill=c("water_hi"))
    d.point((4, 17), fill=c("water_hi"))


def icon_shield_barrier(d: ImageDraw.ImageDraw, _im: Image.Image) -> None:
    # Hexagonal beveled energy shield crest
    pts = [(12, 2), (20, 6), (20, 14), (12, 21), (4, 14), (4, 6)]
    d.polygon(pts, fill=c("scrub_base"), outline=INK)
    inner = [(12, 4), (18, 7), (18, 13), (12, 19), (6, 13), (6, 7)]
    d.polygon(inner, fill=c("scrub_hi"), outline=c("ui_border_light"))
    d.line([(12, 4), (12, 19)], fill=c("water_hi"), width=1)
    d.line([(6, 10), (18, 10)], fill=c("water_hi"), width=1)
    d.rectangle([8, 6, 11, 8], fill=c("coat_hi"))


def icon_static_field(d: ImageDraw.ImageDraw, _im: Image.Image) -> None:
    # Indigo-cyan floor field ring + pulsing nodes
    d.ellipse([3, 10, 20, 20], fill=c("ui_bg_mid"), outline=INK)
    d.ellipse([5, 12, 18, 18], outline=c("water_base"), width=2)
    d.ellipse([9, 14, 14, 16], fill=c("water_hi"))
    # Vertical field arcs
    d.line([(6, 11), (8, 5), (10, 9)], fill=c("ui_border_light"))
    d.line([(17, 11), (15, 5), (13, 9)], fill=c("ui_border_light"))
    d.rectangle([11, 4, 12, 11], fill=c("coat_hi"))
    d.point((5, 7), fill=c("water_hi"))
    d.point((18, 7), fill=c("water_hi"))


def icon_resonance_wave(d: ImageDraw.ImageDraw, _im: Image.Image) -> None:
    # Concentric shockwave / acoustic-magnetic pulse rings
    d.ellipse([2, 2, 21, 21], fill=c("ui_bg_dark"), outline=INK)
    d.ellipse([4, 4, 19, 19], outline=c("scrub_hi"), width=2)
    d.ellipse([7, 7, 16, 16], outline=c("water_hi"), width=2)
    d.ellipse([10, 10, 13, 13], fill=c("coat_hi"))
    d.point((6, 6), fill=c("coat_hi"))
    d.point((17, 17), fill=c("water_base"))


def icon_xray_overdrive(d: ImageDraw.ImageDraw, _im: Image.Image) -> None:
    # Radiant gold-and-cyan starburst overdrive (NO trefoil!)
    d.polygon(
        [(12, 2), (14, 9), (21, 12), (14, 14), (12, 21), (9, 14), (2, 12), (9, 9)],
        fill=c("ui_gold_base"),
        outline=INK,
    )
    d.polygon([(6, 6), (11, 10), (17, 6), (13, 12), (17, 17), (12, 13), (6, 17), (10, 12)], fill=c("ui_gold_hi"))
    d.ellipse([9, 9, 14, 14], fill=c("water_hi"), outline=c("ui_gold_shade"))
    d.rectangle([11, 11, 12, 12], fill=c("coat_hi"))


def icon_consumable_bento(d: ImageDraw.ImageDraw, _im: Image.Image) -> None:
    # Hospital cafeteria balanced bento meal box (+35% HP, no drug names!)
    d.rounded_rectangle([3, 6, 20, 19], radius=3, fill=c("brick_shade"), outline=INK)
    d.rectangle([5, 8, 18, 17], fill=c("brick_hi"))
    # Divider + rice + greens + warm protein
    d.line([(12, 8), (12, 17)], fill=c("brick_shade"), width=1)
    d.rectangle([6, 9, 11, 16], fill=c("coat_hi"))
    d.rectangle([13, 9, 17, 12], fill=c("foliage_hi"))
    d.rectangle([13, 13, 17, 16], fill=c("alert_red"))
    d.point((8, 11), fill=c("ui_gold_base"))
    d.point((15, 14), fill=c("ui_gold_hi"))


def icon_consumable_coffee(d: ImageDraw.ImageDraw, _im: Image.Image) -> None:
    # Hospital cafeteria iced beverage / coffee cup with straw (+50 EN, no drug names!)
    d.line([(14, 3), (12, 8)], fill=c("scrub_hi"), width=2)
    d.polygon([(6, 8), (17, 8), (15, 20), (8, 20)], fill=c("coat_hi"), outline=INK)
    d.rectangle([5, 6, 18, 9], fill=c("glass_hi"), outline=INK)
    # Amber/caramel drink inside + ice highlight
    d.polygon([(8, 11), (15, 11), (14, 19), (9, 19)], fill=c("hair_brown_base"))
    d.rectangle([9, 11, 14, 14], fill=c("ui_gold_base"))
    d.rectangle([10, 12, 11, 13], fill=c("coat_hi"))


def icon_consumable_corn_soup(d: ImageDraw.ImageDraw, _im: Image.Image) -> None:
    # Warm hospital cafeteria corn soup bowl (+35% HP, no drug names!)
    d.arc([7, 2, 11, 7], 90, 270, fill=c("coat_hi"), width=1)
    d.arc([13, 2, 17, 7], 90, 270, fill=c("coat_hi"), width=1)
    d.pieslice([4, 5, 19, 20], 0, 180, fill=c("coat_base"), outline=INK)
    d.rectangle([8, 19, 15, 21], fill=c("coat_shade"), outline=INK)
    d.ellipse([3, 8, 20, 14], fill=c("coat_hi"), outline=INK)
    d.ellipse([5, 9, 18, 13], fill=c("ui_gold_base"))
    d.point((9, 11), fill=c("ui_gold_hi"))
    d.point((14, 11), fill=c("ui_gold_hi"))


def icon_consumable_electrolyte(d: ImageDraw.ImageDraw, _im: Image.Image) -> None:
    # Chilled honey-lime electrolyte cup (+50 EN, no drug names!)
    d.line([(14, 3), (12, 8)], fill=c("water_base"), width=2)
    d.polygon([(6, 8), (17, 8), (15, 20), (8, 20)], fill=c("glass_hi"), outline=INK)
    d.rectangle([5, 6, 18, 9], fill=c("coat_hi"), outline=INK)
    d.polygon([(8, 10), (15, 10), (14, 19), (9, 19)], fill=c("ui_gold_base"))
    d.rectangle([9, 10, 14, 13], fill=c("trefoil_yellow"))
    d.ellipse([15, 5, 20, 10], fill=c("ok_green"), outline=INK)
    d.point((10, 12), fill=c("coat_hi"))


def build() -> None:
    OUT_PUB.mkdir(parents=True, exist_ok=True)
    OUT_REV.mkdir(parents=True, exist_ok=True)

    icons = {
        "icon-basic-attack": make_icon(icon_basic_attack),
        "icon-skill-pulse-scan": make_icon(icon_pulse_scan),
        "icon-skill-photon-burst": make_icon(icon_photon_burst),
        "icon-skill-shield-barrier": make_icon(icon_shield_barrier),
        "icon-skill-static-field": make_icon(icon_static_field),
        "icon-skill-resonance-wave": make_icon(icon_resonance_wave),
        "icon-skill-xray-overdrive": make_icon(icon_xray_overdrive),
        "icon-consumable-bento": make_icon(icon_consumable_bento),
        "icon-consumable-coffee": make_icon(icon_consumable_coffee),
        "icon-consumable-corn-soup": make_icon(icon_consumable_corn_soup),
        "icon-consumable-electrolyte": make_icon(icon_consumable_electrolyte),
    }

    pad = 2
    cols = 5
    cell = 24
    rows = (len(icons) + cols - 1) // cols
    w = cols * (cell + pad) + pad
    h = rows * (cell + pad) + pad

    atlas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    frames = {}
    for idx, (key, im) in enumerate(icons.items()):
        r, col = divmod(idx, cols)
        px = pad + col * (cell + pad)
        py = pad + r * (cell + pad)
        atlas.paste(im, (px, py))
        frames[key] = {
            "frame": {"x": px, "y": py, "w": 24, "h": 24},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": 24, "h": 24},
            "sourceSize": {"w": 24, "h": 24},
        }

    out_png = OUT_PUB / "combat-icons.png"
    out_json = OUT_PUB / "combat-icons.json"
    atlas.save(out_png, optimize=True)
    out_json.write_text(
        json.dumps(
            {
                "frames": frames,
                "meta": {
                    "app": "RADTECH-COMBAT-ICONS",
                    "version": "1.0",
                    "image": "combat-icons.png",
                    "format": "RGBA8888",
                    "size": {"w": w, "h": h},
                    "scale": "1",
                },
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    rev_bg = Image.new("RGBA", (w * 3, h * 3), c("ui_bg_dark"))
    rev_fg = atlas.resize((w * 3, h * 3), Image.Resampling.NEAREST)
    rev_bg.alpha_composite(rev_fg)
    rev_bg.save(OUT_REV / "combat-icons-review.png")
    print(f"PACKED {out_png}: {w}x{h} px, {len(icons)} icons, {out_png.stat().st_size} bytes")


if __name__ == "__main__":
    build()
