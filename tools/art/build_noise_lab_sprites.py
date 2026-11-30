"""
Generates Noise Laboratory monster/boss/pylon sprites & player combat action frames
locked to `art/palette/radtech.palette.json`, `#141A33` 1px outlines, binary alpha 0/255,
and bottom-center `(0.5, 1)` feet pivot.

Outputs:
- public/assets/dungeon-noise-lab.{png,json}
- public/assets/player-combat-actions.{png,json}
- art/review/noise-lab-sprites-review.png
- art/review/player-combat-actions-review.png
"""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(".")
PALETTE = json.loads((ROOT / "art/palette/radtech.palette.json").read_text(encoding="utf-8"))["colors"]
OUT_PUB = ROOT / "public" / "assets"
OUT_REV = ROOT / "art" / "review"


def c(name: str) -> tuple[int, int, int, int]:
    h = PALETTE[name].lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


INK = c("ink_deep")


def draw_checker_shadow(im: Image.Image, x0: int, y0: int, x1: int, y1: int) -> None:
    """Crisp binary-alpha dithered ground contact shadow (0 semi-alpha)."""
    px = im.load()
    cx = (x0 + x1) / 2.0
    cy = (y0 + y1) / 2.0
    rx = max(1.0, (x1 - x0) / 2.0)
    ry = max(1.0, (y1 - y0) / 2.0)
    for y in range(max(0, y0), min(im.height, y1 + 1)):
        for x in range(max(0, x0), min(im.width, x1 + 1)):
            nx = (x - cx) / rx
            ny = (y - cy) / ry
            if nx * nx + ny * ny <= 1.0 and ((x + y) & 1) == 0:
                px[x, y] = c("ui_bg_dark")


def make_noise_slime(frame: int) -> Image.Image:
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    draw_checker_shadow(im, 6, 27, 25, 31)
    if frame == 1:
        x0, y0, x1, y1 = 4, 13, 27, 29
    elif frame == 2:
        x0, y0, x1, y1 = 7, 6, 24, 24
    elif frame == 3:
        x0, y0, x1, y1 = 3, 15, 28, 30
    elif frame == 4:
        x0, y0, x1, y1 = 6, 11, 26, 28
    else:
        x0, y0, x1, y1 = 5, 10, 26, 29

    fill_col = c("coat_hi") if frame == 4 else c("scrub_base")
    hi_col = c("coat_hi") if frame == 4 else c("water_base")
    d.rounded_rectangle([x0, y0, x1, y1], radius=8, fill=fill_col, outline=INK)
    d.rounded_rectangle([x0 + 2, y0 + 2, x1 - 3, (y0 + y1) // 2 + 1], radius=5, fill=hi_col)
    if frame != 4:
        # Quantum noise speckles
        for sx, sy, col in [
            (x0 + 5, y0 + 4, "water_hi"),
            (x0 + 9, y0 + 8, "ink_soft"),
            (x1 - 6, y0 + 5, "coat_hi"),
            (x1 - 7, y1 - 5, "hair_dark_hi"),
            (x0 + 6, y1 - 5, "glass_hi"),
        ]:
            d.rectangle([sx, sy, sx + 1, sy + 1], fill=c(col))
    eye_y = (y0 + y1) // 2
    d.rectangle([10, eye_y - 1, 12, eye_y + 2], fill=INK)
    d.rectangle([19, eye_y - 1, 21, eye_y + 2], fill=INK)
    d.point((10, eye_y - 1), fill=c("coat_hi"))
    d.point((19, eye_y - 1), fill=c("coat_hi"))
    return im


def make_mini_slime(frame: int) -> Image.Image:
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    draw_checker_shadow(im, 10, 28, 21, 31)
    dy = -3 if frame == 1 else 0
    fill_col = c("coat_hi") if frame == 2 else c("water_dark")
    hi_col = c("coat_hi") if frame == 2 else c("water_base")
    d.rounded_rectangle([9, 18 + dy, 22, 29 + dy], radius=5, fill=fill_col, outline=INK)
    d.rounded_rectangle([11, 19 + dy, 19, 24 + dy], radius=3, fill=hi_col)
    d.rectangle([12, 23 + dy, 13, 25 + dy], fill=INK)
    d.rectangle([18, 23 + dy, 19, 25 + dy], fill=INK)
    d.point((12, 23 + dy), fill=c("coat_hi"))
    d.point((18, 23 + dy), fill=c("coat_hi"))
    return im


def make_motion_phantom(frame: int) -> Image.Image:
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    draw_checker_shadow(im, 8, 27, 23, 31)
    dx = -2 if frame == 2 else (2 if frame == 3 else 0)
    dy = -1 if frame in (1, 2) else 0
    # Motion-blur echo trail behind phantom
    if frame in (2, 3):
        echo_dx = -dx * 2
        d.polygon(
            [(16 + echo_dx, 5), (24 + echo_dx, 14), (22 + echo_dx, 27), (10 + echo_dx, 27), (8 + echo_dx, 14)],
            fill=c("hair_dark_base"),
            outline=c("ink_soft"),
        )
    cloak_col = c("coat_hi") if frame == 4 else c("ui_bg_mid")
    inner_col = c("water_hi") if frame == 4 else c("hair_dark_hi")
    d.polygon(
        [
            (16 + dx, 4 + dy),
            (25 + dx, 13 + dy),
            (24 + dx, 28 + dy),
            (20 + dx, 25 + dy),
            (16 + dx, 29 + dy),
            (12 + dx, 25 + dy),
            (8 + dx, 28 + dy),
            (7 + dx, 13 + dy),
        ],
        fill=cloak_col,
        outline=INK,
    )
    d.polygon([(16 + dx, 8 + dy), (21 + dx, 14 + dy), (20 + dx, 22 + dy), (12 + dx, 22 + dy), (11 + dx, 14 + dy)], fill=inner_col)
    # Horizontal motion-blur streak bands
    for sy in (11, 18, 22):
        d.line([(9 + dx, sy + dy), (22 + dx, sy + dy)], fill=c("water_base"))
    d.rectangle([12 + dx, 13 + dy, 14 + dx, 16 + dy], fill=c("water_hi"))
    d.rectangle([18 + dx, 13 + dy, 20 + dx, 16 + dy], fill=c("water_hi"))
    return im


def make_elite_noise_slime(frame: int) -> Image.Image:
    """2x sized (64x64) armored/crowned Elite Noise Slime."""
    im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    draw_checker_shadow(im, 10, 56, 53, 62)
    if frame == 1:
        x0, y0, x1, y1 = 8, 22, 55, 58
    elif frame == 2:
        x0, y0, x1, y1 = 12, 12, 51, 52
    elif frame == 3:
        x0, y0, x1, y1 = 5, 28, 58, 59
    elif frame == 4:
        x0, y0, x1, y1 = 10, 20, 53, 57
    else:
        x0, y0, x1, y1 = 9, 18, 54, 58

    body_col = c("coat_hi") if frame == 4 else c("ui_bg_mid")
    hi_col = c("coat_hi") if frame == 4 else c("scrub_base")
    d.rounded_rectangle([x0, y0, x1, y1], radius=16, fill=body_col, outline=INK)
    d.rounded_rectangle([x0 + 4, y0 + 4, x1 - 6, (y0 + y1) // 2 + 2], radius=10, fill=hi_col)
    # Jagged crystal crown on top
    cy = y0 + 2
    d.polygon([(20, cy), (24, cy - 9), (29, cy - 2), (32, cy - 12), (35, cy - 2), (40, cy - 9), (44, cy)], fill=c("ui_gold_base"), outline=INK)
    d.point((32, cy - 9), fill=c("ui_gold_hi"))
    # Noise crystals & eyes
    if frame != 4:
        for sx, sy, col in [
            (x0 + 10, y0 + 10, "water_hi"),
            (x0 + 18, y0 + 15, "ui_gold_base"),
            (x1 - 14, y0 + 11, "water_base"),
            (x1 - 15, y1 - 10, "hair_dark_hi"),
            (x0 + 12, y1 - 10, "scrub_hi"),
        ]:
            d.rectangle([sx, sy, sx + 2, sy + 2], fill=c(col))
    ey = (y0 + y1) // 2
    d.rectangle([20, ey - 2, 25, ey + 4], fill=INK)
    d.rectangle([38, ey - 2, 43, ey + 4], fill=INK)
    d.rectangle([21, ey - 1, 23, ey + 1], fill=c("trefoil_yellow"))
    d.rectangle([39, ey - 1, 41, ey + 1], fill=c("trefoil_yellow"))
    return im


def make_noise_king(frame: int) -> Image.Image:
    """3-phase Noise King boss (64x64, bottom-center (0.5, 1) feet pivot, no trefoil)."""
    im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    draw_checker_shadow(im, 12, 56, 51, 62)
    bob = -2 if frame in (1, 2, 4) else (2 if frame == 3 else 0)
    is_hit = frame == 6
    is_shield = frame in (4, 5)

    cape_col = c("coat_hi") if is_hit else (c("scrub_base") if is_shield else c("hair_dark_base"))
    armor_col = c("coat_hi") if is_hit else (c("ui_bg_mid") if not is_shield else c("ui_border_inner"))
    trim_col = c("ui_gold_hi") if is_shield else c("ui_gold_base")

    # Twin floating waveform shoulder pylons
    arm_dy = -6 if frame == 2 else (4 if frame == 3 else 0)
    d.polygon([(6, 26 + bob + arm_dy), (18, 18 + bob), (18, 42 + bob), (5, 34 + bob + arm_dy)], fill=cape_col, outline=INK)
    d.polygon([(57, 26 + bob + arm_dy), (45, 18 + bob), (45, 42 + bob), (58, 34 + bob + arm_dy)], fill=cape_col, outline=INK)
    d.rectangle([8, 25 + bob + arm_dy, 15, 30 + bob + arm_dy], fill=c("water_base"), outline=INK)
    d.rectangle([48, 25 + bob + arm_dy, 55, 30 + bob + arm_dy], fill=c("water_base"), outline=INK)

    # Armored torso + waveform chest core
    d.rounded_rectangle([19, 14 + bob, 44, 54 + bob], radius=6, fill=armor_col, outline=INK)
    d.rounded_rectangle([22, 18 + bob, 41, 48 + bob], radius=4, fill=c("ui_bg_dark"))
    # Waveform bars on chest (visual noise signal motif)
    for bx, bh in [(26, 6), (29, 11), (32, 15), (35, 11), (38, 6)]:
        col = c("alert_red") if is_shield else c("water_base")
        d.rectangle([bx, 36 - bh // 2 + bob, bx + 1, 36 + bh // 2 + bob], fill=col)

    # Crown & menacing visor
    d.polygon(
        [(20, 15 + bob), (22, 5 + bob), (27, 10 + bob), (32, 3 + bob), (37, 10 + bob), (42, 5 + bob), (44, 15 + bob)],
        fill=trim_col,
        outline=INK,
    )
    d.rectangle([24, 17 + bob, 39, 22 + bob], fill=INK)
    eye_col = c("alert_red") if frame in (3, 5) else c("ui_gold_hi")
    d.rectangle([25, 18 + bob, 29, 21 + bob], fill=eye_col)
    d.rectangle([34, 18 + bob, 38, 21 + bob], fill=eye_col)
    return im


def make_noise_pylon(frame: int) -> Image.Image:
    """Noise Pylon (32x48) anchored at bottom-center (0.5, 1)."""
    im = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    draw_checker_shadow(im, 7, 42, 24, 47)
    # Stone/metal base pedestal
    d.rounded_rectangle([7, 35, 24, 44], radius=2, fill=c("road_dark"), outline=INK)
    d.rectangle([9, 37, 22, 41], fill=c("wall_shade"))

    if frame == 2:
        # Shattered/deactivated pylon stump
        d.polygon([(11, 36), (13, 25), (18, 28), (20, 36)], fill=c("hair_dark_base"), outline=INK)
        d.point((15, 27), fill=c("water_base"))
        return im

    bob = -2 if frame == 1 else 0
    core_col = c("water_hi") if frame == 1 else c("water_base")
    # Floating crystal obelisk
    d.polygon([(16, 6 + bob), (23, 18 + bob), (21, 32 + bob), (10, 32 + bob), (8, 18 + bob)], fill=c("ui_bg_mid"), outline=INK)
    d.polygon([(16, 10 + bob), (20, 18 + bob), (18, 29 + bob), (13, 29 + bob), (11, 18 + bob)], fill=c("scrub_base"))
    d.polygon([(16, 13 + bob), (18, 19 + bob), (16, 26 + bob), (13, 19 + bob)], fill=core_col)
    d.point((16, 16 + bob), fill=c("coat_hi"))
    return im


def build_player_combat_actions() -> None:
    """Builds 32x48 player combat action frames from approved hospital-chars.png base."""
    chars = Image.open(OUT_PUB / "hospital-chars.png").convert("RGBA")
    dirs = ["down", "up", "left", "right"]
    roles = [("player-scrubs", 1), ("player-coat", 0)]

    frames: dict[str, Image.Image] = {}
    review_rows: list[tuple[str, list[Image.Image]]] = []

    for role_name, row_idx in roles:
        role_imgs: list[Image.Image] = []
        for d_idx, d_name in enumerate(dirs):
            base = chars.crop((d_idx * 4 * 32, row_idx * 48, (d_idx * 4 + 1) * 32, (row_idx + 1) * 48))
            b_arr = np.array(base, dtype=np.uint8)

            # 3-frame attack: windup lean, strike burst + cyan arc tip, follow-through
            for f_idx, (shift_x, shift_y, add_slash) in enumerate([(-1, 1, False), (2, 0, True), (1, 0, False)]):
                canvas = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
                ox = max(-3, min(3, shift_x if d_name != "left" else -shift_x))
                canvas.paste(base, (ox, shift_y))
                if add_slash:
                    sd = ImageDraw.Draw(canvas)
                    if d_name == "right":
                        sd.line([(21, 25), (30, 22)], fill=c("water_base"), width=2)
                        sd.line([(23, 24), (30, 22)], fill=c("coat_hi"), width=1)
                    elif d_name == "left":
                        sd.line([(10, 25), (1, 22)], fill=c("water_base"), width=2)
                        sd.line([(8, 24), (1, 22)], fill=c("coat_hi"), width=1)
                    elif d_name == "down":
                        sd.line([(10, 35), (22, 35)], fill=c("water_base"), width=2)
                        sd.line([(12, 35), (20, 35)], fill=c("coat_hi"), width=1)
                    else:
                        sd.line([(10, 4), (22, 4)], fill=c("water_base"), width=2)
                        sd.line([(12, 4), (20, 4)], fill=c("coat_hi"), width=1)
                key = f"{role_name}-attack-{d_name}-{f_idx}"
                frames[key] = canvas
                if role_name == "player-scrubs":
                    role_imgs.append(canvas)

            # 2-frame cast: lifted hand focus + bright aura pip
            for f_idx in range(2):
                canvas = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
                canvas.paste(base, (0, -1 if f_idx == 1 else 0))
                cd = ImageDraw.Draw(canvas)
                gx = 24 if d_name == "right" else (7 if d_name == "left" else 16)
                gy = 21 if f_idx == 1 else 23
                col = c("coat_hi") if f_idx == 1 else c("water_base")
                cd.rectangle([gx - 1, gy - 1, gx + 1, gy + 1], fill=col)
                cd.point((gx, gy), fill=c("coat_hi"))
                frames[f"{role_name}-cast-{d_name}-{f_idx}"] = canvas
                if role_name == "player-scrubs":
                    role_imgs.append(canvas)

            # Dash frame
            dash_im = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
            dash_dx = 2 if d_name == "right" else (-2 if d_name == "left" else 0)
            dash_im.paste(base, (dash_dx, 2))
            dd = ImageDraw.Draw(dash_im)
            trail_x = 4 if d_name == "right" else 26
            dd.line([(trail_x, 22), (trail_x, 34)], fill=c("water_hi"))
            frames[f"{role_name}-dash-{d_name}-0"] = dash_im
            if role_name == "player-scrubs":
                role_imgs.append(dash_im)

            # Hurt recoil frame (readable shaded red flash keeping #141A33 outlines intact)
            hurt_arr = b_arr.copy()
            fg = hurt_arr[:, :, 3] >= 128
            is_dark_line = fg & (hurt_arr[:, :, 0] < 64) & (hurt_arr[:, :, 1] < 64) & (hurt_arr[:, :, 2] < 80)
            tint_mask = fg & ~is_dark_line
            hurt_rgb = np.array(c("alert_red")[:3], dtype=np.float32)
            blended = np.clip(hurt_arr[tint_mask, :3].astype(np.float32) * 0.42 + hurt_rgb * 0.58, 0, 255).astype(np.uint8)
            hurt_arr[tint_mask, :3] = blended
            hurt_im = Image.fromarray(hurt_arr, "RGBA")
            frames[f"{role_name}-hurt-{d_name}-0"] = hurt_im
            if role_name == "player-scrubs":
                role_imgs.append(hurt_im)

        if role_imgs:
            review_rows.append((role_name, role_imgs))

    # Quantize all frames strictly onto 51-color radtech.palette.json with binary alpha 0/255
    pal_rgbs = [c(k)[:3] for k in PALETTE.keys()]
    color_cache: dict[tuple[int, int, int], tuple[int, int, int]] = {}

    def map_rgb(r: int, g: int, b: int) -> tuple[int, int, int]:
        key = (r, g, b)
        if key in color_cache:
            return color_cache[key]
        best = pal_rgbs[0]
        best_d = 1e18
        for pr, pg, pb in pal_rgbs:
            d = (r - pr) ** 2 * 2 + (g - pg) ** 2 * 4 + (b - pb) ** 2 * 3
            if d < best_d:
                best_d = d
                best = (pr, pg, pb)
        color_cache[key] = best
        return best

    for k, im in list(frames.items()):
        im = im.copy()
        px = im.load()
        for yy in range(im.height):
            for xx in range(im.width):
                r, g, b, a = px[xx, yy]
                if a < 128:
                    px[xx, yy] = (0, 0, 0, 0)
                else:
                    px[xx, yy] = (*map_rgb(r, g, b), 255)
        frames[k] = im

    # Pack into <= 1024x1024 atlas
    pad = 2
    cols = 12
    cw, ch = 32, 48
    rows = (len(frames) + cols - 1) // cols
    aw = cols * (cw + pad) + pad
    ah = rows * (ch + pad) + pad
    sheet = Image.new("RGBA", (aw, ah), (0, 0, 0, 0))
    fmeta = {}
    for idx, (k, im) in enumerate(frames.items()):
        r, col = divmod(idx, cols)
        px = pad + col * (cw + pad)
        py = pad + r * (ch + pad)
        sheet.paste(im, (px, py))
        fmeta[k] = {
            "frame": {"x": px, "y": py, "w": cw, "h": ch},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": cw, "h": ch},
            "sourceSize": {"w": cw, "h": ch},
        }

    out_png = OUT_PUB / "player-combat-actions.png"
    out_json = OUT_PUB / "player-combat-actions.json"
    sheet.save(out_png, optimize=True)
    out_json.write_text(
        json.dumps(
            {
                "frames": fmeta,
                "meta": {
                    "app": "RADTECH-PLAYER-COMBAT-ACTIONS",
                    "version": "1.0",
                    "image": "player-combat-actions.png",
                    "format": "RGBA8888",
                    "size": {"w": aw, "h": ah},
                    "pivot": {"x": 0.5, "y": 1},
                    "scale": "1",
                },
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    rev_bg = Image.new("RGBA", (aw * 2, ah * 2), c("ui_bg_dark"))
    rev_bg.alpha_composite(sheet.resize((aw * 2, ah * 2), Image.Resampling.NEAREST))
    rev_bg.save(OUT_REV / "player-combat-actions-review.png")
    print(f"PACKED {out_png}: {aw}x{ah} px, {len(frames)} frames, {out_png.stat().st_size} bytes")


def build_noise_lab_sprites() -> None:
    OUT_PUB.mkdir(parents=True, exist_ok=True)
    OUT_REV.mkdir(parents=True, exist_ok=True)

    frames: dict[str, Image.Image] = {}
    for i in range(5):
        frames[f"enemy-noise-slime-{i}"] = make_noise_slime(i)
        frames[f"enemy-motion-phantom-{i}"] = make_motion_phantom(i)
        frames[f"enemy-elite-noise-slime-{i}"] = make_elite_noise_slime(i)
    for i in range(3):
        frames[f"enemy-mini-slime-{i}"] = make_mini_slime(i)
        frames[f"prop-noise-pylon-{i}"] = make_noise_pylon(i)
    for i in range(7):
        frames[f"boss-noise-king-{i}"] = make_noise_king(i)

    # Shelf pack <= 1024x1024
    pad = 2
    max_w = 512
    cx, cy, rh = pad, pad, 0
    placements = []
    for k, im in sorted(frames.items(), key=lambda kv: (-kv[1].height, kv[0])):
        if cx + im.width + pad > max_w:
            cx = pad
            cy += rh + pad
            rh = 0
        placements.append((k, im, cx, cy))
        cx += im.width + pad
        rh = max(rh, im.height)
    aw = max(x + im.width + pad for _, im, x, _ in placements)
    ah = cy + rh + pad

    sheet = Image.new("RGBA", (aw, ah), (0, 0, 0, 0))
    fmeta = {}
    for k, im, px, py in placements:
        sheet.paste(im, (px, py))
        fmeta[k] = {
            "frame": {"x": px, "y": py, "w": im.width, "h": im.height},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": im.width, "h": im.height},
            "sourceSize": {"w": im.width, "h": im.height},
        }

    out_png = OUT_PUB / "dungeon-noise-lab.png"
    out_json = OUT_PUB / "dungeon-noise-lab.json"
    sheet.save(out_png, optimize=True)
    out_json.write_text(
        json.dumps(
            {
                "frames": fmeta,
                "meta": {
                    "app": "RADTECH-NOISE-LAB-SPRITES",
                    "version": "1.0",
                    "image": "dungeon-noise-lab.png",
                    "format": "RGBA8888",
                    "size": {"w": aw, "h": ah},
                    "pivot": {"x": 0.5, "y": 1},
                    "scale": "1",
                },
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    rev_bg = Image.new("RGBA", (aw * 2, ah * 2), c("ui_bg_dark"))
    rev_bg.alpha_composite(sheet.resize((aw * 2, ah * 2), Image.Resampling.NEAREST))
    rev_bg.save(OUT_REV / "noise-lab-sprites-review.png")
    print(f"PACKED {out_png}: {aw}x{ah} px, {len(frames)} frames, {out_png.stat().st_size} bytes")


if __name__ == "__main__":
    build_noise_lab_sprites()
    build_player_combat_actions()
