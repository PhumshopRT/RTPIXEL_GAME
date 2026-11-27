"""
Generates 100%-silhouette-locked 32x48 Paper-Doll pixel overlays directly aligned to
public/assets/hospital-chars.png row 0 (Blue-Scrubs Student: 4 dirs x 4 frames = 16 frames).
Preserves crisp #141A33 outlines and master 52-color palette at $0 cost.
Outputs:
- public/assets/paper-doll-layers.{png,json}
- art/review/paper-doll-review.png (3x visual composite sheet across all 4 directions)
"""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

from build_hospital_chars import INK, hex_rgba

ROOT = Path(".")
CHAR_PATH = ROOT / "public/assets/hospital-chars.png"
OUT_PUB = ROOT / "public/assets"
OUT_REV = ROOT / "art/review"
OUT_PUB.mkdir(parents=True, exist_ok=True)
OUT_REV.mkdir(parents=True, exist_ok=True)

DIRS = ("down", "up", "left", "right")
LAYERS = (
    "uniform-coat",
    "apron-lead",
    "dosimeter-osl",
    "eyewear-glasses",
    "footwear-white",
    "tool-pointer",
    "headwear-cap",
    "badge-aura",
)


def extract_student_frames(sheet: Image.Image) -> list[Image.Image]:
    """Row 0 of hospital-chars.png is the player's 16 frames (4 dirs x 4 frames @ 32x48)."""
    return [sheet.crop((i * 32, 0, (i + 1) * 32, 48)) for i in range(16)]


def make_coat_overlay(base: Image.Image) -> Image.Image:
    """Recolors scrub shirt pixels cleanly into clinical lab coat with navy collar accent."""
    arr = np.array(base, dtype=np.uint8)
    out = np.zeros_like(arr)
    yy, _ = np.indices((48, 32))
    r, g, b, a = arr[:, :, 0].astype(int), arr[:, :, 1].astype(int), arr[:, :, 2].astype(int), arr[:, :, 3]
    is_blue = (a > 0) & (yy >= 21) & (yy <= 35) & (b > r + 24) & (b > g + 4)
    c_hi = hex_rgba("coat_hi")
    c_mid = hex_rgba("coat_base")
    c_sh = hex_rgba("coat_shade")
    acc = hex_rgba("scrub_base")
    for y in range(21, 36):
        for x in range(32):
            if not is_blue[y, x]:
                continue
            bright = (r[y, x] + g[y, x] + b[y, x]) / 3.0
            if 14 <= x <= 17 and 22 <= y <= 29 and bright > 75:
                out[y, x] = acc
            elif bright > 115:
                out[y, x] = c_hi
            elif bright > 85:
                out[y, x] = c_mid
            else:
                out[y, x] = c_sh
    return Image.fromarray(out, "RGBA")


def find_torso_bounds(base: Image.Image) -> tuple[int, int, int]:
    """Finds vertical torso band inside 32x48 cell so aprons & badges follow walk bob cleanly."""
    arr = np.array(base, dtype=np.uint8)
    alpha = arr[:, :, 3] > 0
    for y in range(20, 34):
        xs = np.where(alpha[y])[0]
        if len(xs) >= 6:
            return int(xs.min()), int(xs.max()), y
    return 11, 20, 24


def build_layers_for_frame(base: Image.Image, frame_idx: int) -> dict[str, Image.Image]:
    direction = DIRS[frame_idx // 4]
    bob = -1 if (frame_idx % 4) in (1, 3) else 0
    arr = np.array(base, dtype=np.uint8)
    alpha = arr[:, :, 3] > 0
    top_ys = np.where(alpha.any(axis=1))[0]
    head_top = int(top_ys.min()) if len(top_ys) else 4

    res: dict[str, Image.Image] = {}

    # 1. White Lab Coat
    res["uniform-coat"] = make_coat_overlay(base)

    # 2. Lead Protective Apron (0.5mm Pb + Thyroid Collar)
    apron = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
    ad = ImageDraw.Draw(apron)
    tx0, tx1, ty0 = find_torso_bounds(base)
    cx = (tx0 + tx1) // 2
    if direction == "down":
        ad.rectangle([cx - 3, ty0 + 1, cx + 3, ty0 + 3], fill=(44, 86, 168, 255), outline=INK)
        ad.polygon([(cx - 4, ty0 + 3), (cx + 4, ty0 + 3), (cx + 5, ty0 + 13), (cx - 5, ty0 + 13)], fill=(54, 102, 192, 255), outline=INK)
        ad.line([(cx - 2, ty0 + 5), (cx - 2, ty0 + 11)], fill=(96, 152, 232, 255))
    elif direction == "up":
        # Back-wrap velcro straps + subtle navy shield border
        ad.rectangle([cx - 3, ty0 + 3, cx + 3, ty0 + 12], fill=(44, 86, 168, 255), outline=INK)
        ad.line([(cx - 2, ty0 + 6), (cx + 2, ty0 + 6)], fill=(214, 226, 244, 255))
        ad.line([(cx - 2, ty0 + 10), (cx + 2, ty0 + 10)], fill=(214, 226, 244, 255))
    elif direction == "left":
        ad.rectangle([cx - 4, ty0 + 2, cx + 2, ty0 + 13], fill=(54, 102, 192, 255), outline=INK)
    else:
        ad.rectangle([cx - 2, ty0 + 2, cx + 4, ty0 + 13], fill=(54, 102, 192, 255), outline=INK)
    res["apron-lead"] = apron

    # 3. OSL Dosimeter Badge clipped onto chest pocket
    dos = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
    dd = ImageDraw.Draw(dos)
    if direction != "up":
        bx = cx - 3 if direction == "down" else (cx - 2 if direction == "left" else cx + 1)
        by = ty0 + 4
        dd.rectangle([bx, by, bx + 2, by + 3], fill=(255, 224, 92, 255), outline=INK)
        dd.point((bx + 1, by + 1), fill=(76, 224, 138, 255))
    res["dosimeter-osl"] = dos

    # 4. Leaded Glasses (centered squarely over irises without poking outside profile outline)
    eye_y = head_top + 12
    eyewear = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
    ed = ImageDraw.Draw(eyewear)
    g_frame = (118, 204, 248, 255)
    if direction == "down":
        ed.rectangle([10, eye_y, 14, eye_y + 3], outline=g_frame)
        ed.rectangle([17, eye_y, 21, eye_y + 3], outline=g_frame)
        ed.line([(15, eye_y + 1), (16, eye_y + 1)], fill=g_frame)
    elif direction == "right":
        ed.rectangle([18, eye_y, 21, eye_y + 3], outline=g_frame)
    elif direction == "left":
        ed.rectangle([10, eye_y, 13, eye_y + 3], outline=g_frame)
    res["eyewear-glasses"] = eyewear

    # 5. Clinical White Clogs (clean pixel footwear over bottom shoe pixels y=43..46)
    shoes = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shoes)
    for y in range(43, 47):
        for x in range(32):
            if arr[y, x, 3] > 0 and tuple(arr[y, x, :3]) != INK[:3]:
                sd.point((x, y), fill=(238, 246, 255, 255) if y < 46 else (154, 178, 214, 255))
    res["footwear-white"] = shoes

    # 6. Portable Alignment Laser / Clipboard Tool held at side hand
    tool = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
    td = ImageDraw.Draw(tool)
    if direction == "down":
        td.rectangle([20, 29 + bob, 24, 35 + bob], fill=(214, 152, 82, 255), outline=INK)
        td.rectangle([21, 30 + bob, 23, 34 + bob], fill=(246, 250, 255, 255))
    elif direction == "right":
        td.rectangle([19, 29 + bob, 23, 35 + bob], fill=(214, 152, 82, 255), outline=INK)
    elif direction == "left":
        td.rectangle([8, 29 + bob, 12, 35 + bob], fill=(214, 152, 82, 255), outline=INK)
    res["tool-pointer"] = tool

    # 7. Crisp Surgical / Procedure Cap perched cleanly on crown
    cap = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
    cd = ImageDraw.Draw(cap)
    cy0 = max(1, head_top - 2)
    cd.polygon([(9, cy0 + 4), (11, cy0), (20, cy0), (22, cy0 + 4)], fill=(86, 176, 236, 255), outline=INK)
    cd.line([(12, cy0 + 1), (19, cy0 + 1)], fill=(156, 220, 255, 255))
    cd.line([(10, cy0 + 4), (21, cy0 + 4)], fill=(44, 112, 184, 255))
    res["headwear-cap"] = cap

    # 8. Roentgen Golden Ray Halo / Specialization Aura over crown
    aura = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
    aud = ImageDraw.Draw(aura)
    ay = max(0, head_top - 4)
    aud.ellipse([11, ay, 20, ay + 3], outline=(255, 214, 92, 230))
    aud.point((15, ay), fill=(255, 252, 210, 255))
    aud.point((16, ay), fill=(255, 252, 210, 255))
    res["badge-aura"] = aura

    return res


def main() -> None:
    sheet = Image.open(CHAR_PATH).convert("RGBA")
    student_frames = extract_student_frames(sheet)

    cols = 16
    rows = len(LAYERS)
    atlas_img = Image.new("RGBA", (cols * 32, rows * 48), (0, 0, 0, 0))
    frames_meta: dict[str, dict] = {}

    for row_idx, layer_name in enumerate(LAYERS):
        for f_idx, base_spr in enumerate(student_frames):
            layers = build_layers_for_frame(base_spr, f_idx)
            tile = layers[layer_name]
            px = f_idx * 32
            py = row_idx * 48
            atlas_img.paste(tile, (px, py))
            frames_meta[f"{layer_name}_{f_idx}"] = {
                "frame": {"x": px, "y": py, "w": 32, "h": 48},
                "rotated": False,
                "trimmed": False,
                "spriteSourceSize": {"x": 0, "y": 0, "w": 32, "h": 48},
                "sourceSize": {"w": 32, "h": 48},
            }

    atlas_img.save(OUT_PUB / "paper-doll-layers.png", optimize=True)
    meta = {"frames": frames_meta, "meta": {"size": {"w": cols * 32, "h": rows * 48}}}
    (OUT_PUB / "paper-doll-layers.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Render crisp 3x visual review sheet showing base + coat + apron + eyewear + cap + aura in 4 dirs
    review = Image.new("RGBA", (4 * 120, 200), (16, 32, 74, 255))
    for d_i, f_i in enumerate((0, 4, 8, 12)):
        comp = student_frames[f_i].copy()
        l_dict = build_layers_for_frame(student_frames[f_i], f_i)
        for key in ("uniform-coat", "footwear-white", "apron-lead", "dosimeter-osl", "eyewear-glasses", "tool-pointer", "headwear-cap", "badge-aura"):
            comp.paste(l_dict[key], (0, 0), l_dict[key])
        scaled = comp.resize((96, 144), Image.Resampling.NEAREST)
        review.paste(scaled, (d_i * 120 + 12, 28), scaled)
    review.save(OUT_REV / "paper-doll-review.png", optimize=True)
    print(f"Built paper-doll-layers ({cols*32}x{rows*48}, {len(frames_meta)} frames) & review sheet cleanly.")


if __name__ == "__main__":
    main()
