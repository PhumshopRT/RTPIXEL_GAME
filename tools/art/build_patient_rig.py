"""
Phase 1 Technical Spike — Crisp 14-Joint Modular Patient Rig Atlas ($0 Art Identity Lock).
Uses Patient Somchai's verified 48x64 frames (Front #5, Back #6) plus Student Side Profile (#0)
recolored cleanly to Hospital Gown (`#E6F4FF/#B3D9F5/#7DAED4`) so Front, Back, and True Lateral
all share identical chibi proportions, shaggy brown hair, shading, and clean 1px #141A33 outlines.
"""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageOps

from build_hospital_chars import INK, apply_clean_outline, hex_rgba, recolor_hair_sprite

ROOT = Path(".")
OUT_PUB = ROOT / "public/assets"
OUT_REV = ROOT / "art/review"
OUT_PUB.mkdir(parents=True, exist_ok=True)
OUT_REV.mkdir(parents=True, exist_ok=True)
C = hex_rgba


def make_patient_recolor(src: Image.Image) -> Image.Image:
    """Recolors blue scrubs & coat pixels cleanly into Patient Somchai's pale blue gown + brown hair."""
    spr = recolor_hair_sprite(src, "#8F6149", "#5C392B", "#3B221B")
    arr = np.array(spr.convert("RGBA"), dtype=np.uint8)
    h, w, _ = arr.shape
    c_hi, c_mid, c_sh = C("gown_hi")[:3], C("gown_base")[:3], C("gown_shade")[:3]
    for py in range(29, min(52, h)):
        for px in range(w):
            if arr[py, px, 3] == 0:
                continue
            rr, gg, bb = int(arr[py, px, 0]), int(arr[py, px, 1]), int(arr[py, px, 2])
            if max(rr, gg, bb) < 70:
                continue
            is_skin = rr > 195 and gg > 140 and bb > 120 and (rr - bb) > 18
            if is_skin and py <= 35:
                continue
            if py <= 50 and (bb >= rr - 8 or (rr > 210 and gg > 210 and bb > 210)):
                lum = (rr + gg + bb) / 3.0
                arr[py, px, :3] = c_hi if lum > 170 else (c_mid if lum > 110 else c_sh)
    return Image.fromarray(arr, "RGBA")


def extract_clean_torso(src_48x64: Image.Image, fill_arm_sockets: bool = True) -> Image.Image:
    """Carves ONLY the central gown trunk (x=16..32, y=30..50) without old hanging sleeves/hands."""
    sub = src_48x64.crop((16, 30, 32, 50)).convert("RGBA")
    arr = np.array(sub, dtype=np.uint8)
    # Paint clean inner gown tone over any cropped side sleeve crease on outer columns
    if fill_arm_sockets:
        for py in range(2, 16):
            for px in [1, 2, arr.shape[1] - 3, arr.shape[1] - 2]:
                if arr[py, px, 3] > 0:
                    lum = (int(arr[py, px, 0]) + int(arr[py, px, 1]) + int(arr[py, px, 2])) / 3.0
                    # Replace flesh-toned side pixels or dark line pixels inside trunk margin with gown fill
                    rr, bb = int(arr[py, px, 0]), int(arr[py, px, 2])
                    if (rr - bb > 20) or lum < 90:
                        arr[py, px, :3] = C("gown_base")[:3] if px < 8 else C("gown_shade")[:3]
    # Add clean left/right 1px #141A33 border only on columns 0 and width-1 where gown exists
    for py in range(arr.shape[0]):
        row_fg = np.where(arr[py, :, 3] > 128)[0]
        if len(row_fg) >= 2:
            l_idx, r_idx = int(row_fg[0]), int(row_fg[-1])
            arr[py, l_idx] = INK
            arr[py, r_idx] = INK
    return Image.fromarray(arr, "RGBA")


def extract_clean_head(src_48x64: Image.Image) -> Image.Image:
    """Preserves original single-pixel #141A33 hair/face outline cleanly without fat double halo."""
    crop = src_48x64.crop((10, 1, 38, 30)).convert("RGBA")
    arr = np.array(crop, dtype=np.uint8)
    # Seal just bottom-most chin/neck pixel edge lightly
    for px in range(10, 18):
        if arr[-1, px, 3] > 128 and np.mean(arr[-1, px, :3]) > 100:
            arr[-1, px] = INK
    return Image.fromarray(arr, "RGBA")


def extract_clean_torso_lat(lat_48x64: Image.Image) -> Image.Image:
    """Carves clean standing lateral trunk facing left without walking sleeve nubs."""
    sub = lat_48x64.crop((17, 30, 30, 50)).convert("RGBA")
    arr = np.array(sub, dtype=np.uint8)
    for py in range(2, 18):
        for px in range(2, 10):
            if arr[py, px, 3] > 128:
                rr, bb = int(arr[py, px, 0]), int(arr[py, px, 2])
                if (rr - bb > 18) or np.mean(arr[py, px, :3]) < 95:
                    arr[py, px, :3] = C("gown_hi")[:3] if px < 5 else C("gown_base")[:3]
    for py in range(arr.shape[0]):
        row_fg = np.where(arr[py, :, 3] > 128)[0]
        if len(row_fg) >= 2:
            arr[py, int(row_fg[0])] = INK
            arr[py, int(row_fg[-1])] = INK
    return Image.fromarray(arr, "RGBA")


def build_standing_legs_lat() -> Image.Image:
    """Neat upright standing lateral legs facing left (no walking mid-stride spread) matching #141A33 palette."""
    img = Image.new("RGBA", (14, 15), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([3, 1, 10, 5], fill=C("gown_base"))
    d.rectangle([3, 1, 5, 5], fill=C("gown_hi"))
    d.rectangle([8, 1, 10, 5], fill=C("gown_shade"))
    d.rectangle([4, 5, 9, 10], fill=C("wall_base"))
    d.rectangle([7, 5, 9, 10], fill=C("wall_shade"))
    d.rectangle([3, 10, 10, 13], fill=C("scrub_base"))
    d.rectangle([2, 11, 6, 13], fill=C("scrub_hi"))
    d.rectangle([7, 11, 10, 13], fill=C("scrub_shade"))
    return apply_clean_outline(img)


def build_arm_segments() -> tuple[Image.Image, Image.Image]:
    """Slim crisp 6x10 sleeve upper arm & 5x10 forearm/hand matching 16px trunk scale."""
    upper = Image.new("RGBA", (6, 10), (0, 0, 0, 0))
    ud = ImageDraw.Draw(upper)
    ud.rounded_rectangle([1, 1, 4, 8], radius=2, fill=C("gown_base"))
    ud.rectangle([2, 2, 3, 7], fill=C("gown_hi"))
    upper = apply_clean_outline(upper)

    lower = Image.new("RGBA", (5, 10), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lower)
    ld.rounded_rectangle([1, 1, 3, 8], radius=1, fill=C("skin_base"))
    ld.line([(3, 2), (3, 7)], fill=C("skin_shade"))
    lower = apply_clean_outline(lower)
    return upper, lower


def build_necklace_part() -> Image.Image:
    """Crisp dainty gold/silver radiopaque necklace matching Frame 4 scale (14x9)."""
    img = Image.new("RGBA", (14, 9), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.arc([1, 0, 12, 6], start=10, end=170, fill=C("trefoil_yellow"), width=1)
    d.rectangle([5, 5, 8, 8], fill=C("wall_hi"), outline=INK)
    return img


def pack_parts(parts: dict[str, Image.Image]) -> tuple[Image.Image, dict]:
    pad = 4
    atlas_w = 256
    x, y, row_h = pad, pad, 0
    placed: list[tuple[str, int, int, Image.Image]] = []
    for name, img in parts.items():
        if x + img.width + pad > atlas_w:
            x = pad
            y += row_h + pad
            row_h = 0
        placed.append((name, x, y, img))
        x += img.width + pad
        row_h = max(row_h, img.height)

    atlas_h = max(64, y + row_h + pad)
    sheet = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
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
    return sheet, {"frames": frames, "meta": {"size": {"w": atlas_w, "h": atlas_h}}}


def compose_sample_pose(parts: dict[str, Image.Image], mode: str) -> Image.Image:
    canvas = Image.new("RGBA", (56, 72), (0, 0, 0, 0))
    cx, foot_y = 28, 69

    def blit(key: str, ax: int, ay: int, anchor_x: float = 0.5, anchor_y: float = 1.0, rot: float = 0.0) -> None:
        p = parts[key]
        if abs(rot) > 0.1:
            p = p.rotate(-rot, resample=Image.Resampling.NEAREST, expand=True)
        px = round(ax - p.width * anchor_x)
        py = round(ay - p.height * anchor_y)
        canvas.alpha_composite(p, (px, py))

    if mode == "stand_ap":
        blit("legs-pa", cx, foot_y)
        blit("torso-ap", cx, foot_y - 12)
        blit("necklace", cx, foot_y - 23)
        blit("arm-upper", cx - 8, foot_y - 29, 0.5, 0.2, 10)
        blit("arm-lower", cx - 9, foot_y - 21, 0.5, 0.2, 4)
        blit("arm-upper", cx + 8, foot_y - 29, 0.5, 0.2, -10)
        blit("arm-lower", cx + 9, foot_y - 21, 0.5, 0.2, -4)
        blit("head-front", cx, foot_y - 29)
    elif mode == "chest_pa":
        blit("arm-upper", cx - 8, foot_y - 28, 0.5, 0.2, 26)
        blit("arm-lower", cx - 10, foot_y - 22, 0.5, 0.2, -24)
        blit("arm-upper", cx + 8, foot_y - 28, 0.5, 0.2, -26)
        blit("arm-lower", cx + 10, foot_y - 22, 0.5, 0.2, 24)
        blit("legs-pa", cx, foot_y)
        blit("torso-pa", cx, foot_y - 12)
        blit("head-back", cx, foot_y - 29)
    elif mode == "chest_lat":
        blit("legs-lat", cx, foot_y)
        blit("torso-lat", cx, foot_y - 12)
        blit("head-lat", cx, foot_y - 29)
        # Raised arms reaching forward left out of chest field
        blit("arm-upper", cx - 3, foot_y - 29, 0.5, 0.2, 85)
        blit("arm-lower", cx - 11, foot_y - 30, 0.5, 0.2, 105)
    elif mode == "skull_caldwell":
        blit("legs-pa", cx, foot_y)
        blit("torso-pa", cx, foot_y - 12)
        blit("arm-upper", cx - 8, foot_y - 29, 0.5, 0.2, 8)
        blit("arm-lower", cx - 9, foot_y - 21, 0.5, 0.2, 4)
        blit("arm-upper", cx + 8, foot_y - 29, 0.5, 0.2, -8)
        blit("arm-lower", cx + 9, foot_y - 21, 0.5, 0.2, -4)
        blit("head-back", cx, foot_y - 29, 0.5, 1.0, -15)
    return canvas


def main() -> None:
    strip = Image.open(OUT_PUB / "xray-actors-strip.png").convert("RGBA")
    f_right = strip.crop((0, 0, 48, 64))
    f_left_pat = make_patient_recolor(ImageOps.mirror(f_right))
    f_front = strip.crop((5 * 48, 0, 6 * 48, 64))
    f_back = strip.crop((6 * 48, 0, 7 * 48, 64))

    parts = {
        "head-front": extract_clean_head(f_front),
        "head-back": extract_clean_head(f_back),
        "head-lat": extract_clean_head(f_left_pat),
        "torso-ap": extract_clean_torso(f_front),
        "torso-pa": extract_clean_torso(f_back),
        "torso-lat": extract_clean_torso_lat(f_left_pat),
        "legs-pa": f_front.crop((13, 49, 35, 64)).convert("RGBA"),
        "legs-lat": build_standing_legs_lat(),
    }
    arm_u, arm_l = build_arm_segments()
    parts["arm-upper"] = arm_u
    parts["arm-lower"] = arm_l
    parts["necklace"] = build_necklace_part()

    sheet, meta = pack_parts(parts)
    sheet.save(OUT_PUB / "patient-rig-parts.png", "PNG")
    (OUT_PUB / "patient-rig-parts.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    rev_w, rev_h = 560, 320
    rev = Image.new("RGBA", (rev_w, rev_h), (24, 38, 72, 255))
    rd = ImageDraw.Draw(rev)
    rd.text((12, 8), "PHASE 1 RIG SPIKE v2 - Crisp Chibi Parts & Assembled Poses (2x)", fill=(255, 224, 130, 255))
    px = 14
    for _, img in parts.items():
        scaled = img.resize((img.width * 2, img.height * 2), Image.Resampling.NEAREST)
        if px + scaled.width < rev_w - 10:
            rev.alpha_composite(scaled, (px, 34))
            px += scaled.width + 8

    for idx, mode in enumerate(["stand_ap", "chest_pa", "chest_lat", "skull_caldwell"]):
        comp = compose_sample_pose(parts, mode)
        scaled = comp.resize((comp.width * 2, comp.height * 2), Image.Resampling.NEAREST)
        ox = 22 + idx * 134
        rd.rectangle([ox - 4, 148, ox + scaled.width + 4, 304], outline=(136, 200, 255, 255), fill=(16, 33, 78, 255))
        rev.alpha_composite(scaled, (ox, 154))
        rd.text((ox, 286), mode, fill=(215, 236, 255, 255))

    rev.save(OUT_REV / "patient-rig-spike-sheet.png", "PNG")
    print(f"OK patient-rig-parts.png {sheet.size}, parts={len(parts)}")


if __name__ == "__main__":
    main()
