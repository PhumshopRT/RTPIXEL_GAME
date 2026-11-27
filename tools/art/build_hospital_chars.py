"""
Unified 16-bit anime-chibi character atlas & portraits generator.
Uses the approved Radiography Student anatomy, eyes, limbs, and stride geometry as
a shared anatomical rig so EVERY cast member (player, nurse, female/male doctor, mentor Maya,
and patient) shares identical proportions, cel shading, crisp outlines, and smooth walk cycles.
"""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(".")
PALETTE = json.loads((ROOT / "art/palette/radtech.palette.json").read_text(encoding="utf-8"))["colors"]
OUT_PUB = ROOT / "public/assets"
OUT_REV = ROOT / "art/review"
OUT_PUB.mkdir(parents=True, exist_ok=True)
OUT_REV.mkdir(parents=True, exist_ok=True)

STRIP_SRC = Path(r"C:\Users\phumshop\.gemini\antigravity\brain\ce755fa7-6c34-4039-831d-fc668f338da4\student_strip_raw_v2_1795757311802.jpg")
PORTRAIT_SRC = Path(r"C:\Users\phumshop\.gemini\antigravity\brain\ce755fa7-6c34-4039-831d-fc668f338da4\student_portrait_raw_1795757213389.jpg")

def hex_rgb(name_or_hex: str) -> tuple[int, int, int]:
    h = PALETTE.get(name_or_hex, name_or_hex).lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))

def hex_rgba(name_or_hex: str, a: int = 255) -> tuple[int, int, int, int]:
    return (*hex_rgb(name_or_hex), a)

INK = hex_rgba("ink_deep")

def apply_clean_outline(img: Image.Image) -> Image.Image:
    arr = np.array(img.convert("RGBA"), dtype=np.uint8)
    fg = arr[:, :, 3] > 128
    out = np.zeros_like(arr)
    for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        sh = np.roll(np.roll(fg, dy, axis=0), dx, axis=1)
        if dy == 1: sh[0, :] = False
        if dy == -1: sh[-1, :] = False
        if dx == 1: sh[:, 0] = False
        if dx == -1: sh[:, -1] = False
        edge = sh & ~fg
        out[edge] = INK
    out[fg] = arr[fg]
    out[fg, 3] = 255
    return Image.fromarray(out, "RGBA")

def chroma_key_magenta(img: Image.Image) -> Image.Image:
    arr = np.array(img.convert("RGBA"), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    dist = np.sqrt((r - 255.0) ** 2 + g ** 2 + (b - 255.0) ** 2)
    is_bg = (dist < 140.0) & (r > 130) & (b > 130) & (g < 120)
    fringe = (dist < 195.0) & (r > g + 30) & (b > g + 30) & ~is_bg
    out = arr.copy()
    out[is_bg, 3] = 0
    out[fringe, 0] = np.minimum(out[fringe, 0], out[fringe, 1] * 0.8 + 24)
    out[fringe, 2] = np.minimum(out[fringe, 2], out[fringe, 1] * 0.8 + 38)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")

def chroma_key_green(img: Image.Image) -> Image.Image:
    arr = np.array(img.convert("RGBA"), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    is_bg = (g > 148) & (g > r + 42) & (g > b + 42)
    fringe = (g > r + 18) & (g > b + 18) & ~is_bg
    out = arr.copy()
    out[is_bg, 3] = 0
    out[fringe, 1] = np.minimum(out[fringe, 1], np.maximum(out[fringe, 0], out[fringe, 2]) + 6)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")

def downscale_crisp(rgba: Image.Image, w: int, h: int, margin_bottom: int = 2, colors: int = 28) -> Image.Image:
    bbox = rgba.getbbox()
    if not bbox:
        return Image.new("RGBA", (w, h), (0, 0, 0, 0))
    crop = rgba.crop(bbox)
    avail_w = w - 6
    avail_h = h - 5
    scale = min(avail_w / crop.width, avail_h / crop.height)
    nw = max(8, round(crop.width * scale))
    nh = max(8, round(crop.height * scale))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    arr = np.array(resized, dtype=np.uint8)
    alpha = arr[:, :, 3] >= 125
    q = Image.fromarray(arr[:, :, :3], "RGB").quantize(colors=colors, method=Image.Quantize.MEDIANCUT).convert("RGB")
    q_arr = np.array(q, dtype=np.uint8)
    cell = np.zeros((h, w, 4), dtype=np.uint8)
    ox = (w - nw) // 2
    oy = h - margin_bottom - nh
    cell[oy : oy + nh, ox : ox + nw, :3] = q_arr
    cell[oy : oy + nh, ox : ox + nw, 3] = np.where(alpha, 255, 0)
    return apply_clean_outline(Image.fromarray(cell, "RGBA"))

def clean_back_sleeve_artifacts(sprite: Image.Image) -> Image.Image:
    arr = np.array(sprite, dtype=np.uint8)
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    yellowish = (a > 0) & (r > 160) & (g > 160) & (b < 155)
    yy, _ = np.indices((arr.shape[0], arr.shape[1]))
    mask = yellowish & (yy >= 24) & (yy <= 38)
    arr[mask, :3] = hex_rgb("skin_base")
    return Image.fromarray(arr, "RGBA")

def scrubs_to_coat(sprite: Image.Image, accent_hex: str = "#2566D4", coat_palette: tuple[str, str, str] = ("#FFFFFF", "#EAF0FA", "#BAC7DF")) -> Image.Image:
    arr = np.array(sprite, dtype=np.uint8)
    h, w, _ = arr.shape
    out = arr.copy()
    yy, _ = np.indices((h, w))
    r, g, b, a = arr[:, :, 0].astype(int), arr[:, :, 1].astype(int), arr[:, :, 2].astype(int), arr[:, :, 3]
    is_blue_shirt = (a > 0) & (yy >= 21) & (yy <= 35) & (b > r + 24) & (b > g + 4)
    c_hi, c_mid, c_sh = [hex_rgb(c) for c in coat_palette]
    acc = hex_rgb(accent_hex)
    for y in range(21, min(37, h)):
        for x in range(w):
            if not is_blue_shirt[y, x]:
                continue
            bright = (r[y, x] + g[y, x] + b[y, x]) / 3.0
            if 14 <= x <= 17 and 22 <= y <= 31 and bright > 70 and y < 30:
                out[y, x, :3] = acc
            elif bright > 115:
                out[y, x, :3] = c_hi
            elif bright > 85:
                out[y, x, :3] = c_mid
            else:
                out[y, x, :3] = c_sh
    return Image.fromarray(out, "RGBA")

def recolor_hair_sprite(sprite: Image.Image, hi_hex: str, mid_hex: str, dark_hex: str) -> Image.Image:
    arr = np.array(sprite, dtype=np.uint8)
    h, w, _ = arr.shape
    out = arr.copy()
    r, g, b, a = arr[:, :, 0].astype(int), arr[:, :, 1].astype(int), arr[:, :, 2].astype(int), arr[:, :, 3]
    # Brown hair detection on upper region y <= 23
    is_hair = (a > 0) & (r > b + 10) & (r > 65) & (r < 210) & ((r - g) < 75) & (g < 140)
    yy, _ = np.indices((h, w))
    is_hair = is_hair & (yy <= 23)
    c_hi, c_mid, c_dk = hex_rgb(hi_hex), hex_rgb(mid_hex), hex_rgb(dark_hex)
    for y in range(24):
        for x in range(w):
            if not is_hair[y, x]:
                continue
            lum = (r[y, x] + g[y, x] + b[y, x]) / 3.0
            if lum > 118:
                out[y, x, :3] = c_hi
            elif lum > 82:
                out[y, x, :3] = c_mid
            else:
                out[y, x, :3] = c_dk
    return Image.fromarray(out, "RGBA")

def customize_npc_sprite(
    base_sprite: Image.Image,
    direction: str,
    hair_hi: str,
    hair_mid: str,
    hair_dk: str,
    accent: str,
    coat_pal: tuple[str, str, str] = ("#FFFFFF", "#EAF0FA", "#BAC7DF"),
    cap: bool = False,
    long_hair: bool = False,
    ponytail: bool = False,
    glasses: bool = False,
    clipboard: bool = False,
    is_patient: bool = False,
) -> Image.Image:
    """Customizes a clean base frame from student rig preserving anime eyes & grounded legs."""
    spr = recolor_hair_sprite(clean_back_sleeve_artifacts(base_sprite), hair_hi, hair_mid, hair_dk)
    if is_patient:
        spr = scrubs_to_coat(spr, "#8BBCE6", ("#E6F4FF", "#B3D9F5", "#7DAED4"))
    else:
        spr = scrubs_to_coat(spr, accent, coat_pal)

    arr = np.array(spr, dtype=np.uint8)
    # Remove lanyard/yellow chest badge on non-student NPCs if coat or patient
    overlay = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    h_hi, h_mid, h_dk = hex_rgba(hair_hi), hex_rgba(hair_mid), hex_rgba(hair_dk)

    if long_hair:
        # Swept tapering hair curls tucked behind ears & shoulders
        if direction == "down":
            od.polygon([(6, 14), (9, 14), (8, 28), (5, 25)], fill=h_mid)
            od.polygon([(23, 14), (26, 14), (27, 25), (24, 28)], fill=h_dk)
            od.line([(7, 16), (6, 23)], fill=h_hi)
        elif direction == "up":
            od.polygon([(7, 15), (24, 15), (23, 28), (8, 28)], fill=h_mid)
            od.line([(9, 25), (22, 25)], fill=h_dk)
        elif direction == "right":
            od.polygon([(6, 14), (11, 14), (10, 27), (5, 24)], fill=h_mid)
            od.line([(7, 16), (7, 23)], fill=h_hi)
        elif direction == "left":
            od.polygon([(20, 14), (25, 14), (26, 24), (21, 27)], fill=h_mid)
            od.line([(23, 16), (23, 23)], fill=h_hi)

    if ponytail:
        ribbon = hex_rgba("ui_gold_base")
        if direction in ("down", "left"):
            od.polygon([(21, 10), (26, 11), (28, 19), (24, 24), (21, 18)], fill=h_mid)
            od.line([(24, 12), (26, 18)], fill=h_hi)
            od.rectangle([20, 10, 22, 12], fill=ribbon)
        elif direction == "right":
            od.polygon([(11, 10), (6, 11), (4, 19), (8, 24), (11, 18)], fill=h_mid)
            od.line([(8, 12), (6, 18)], fill=h_hi)
            od.rectangle([9, 10, 11, 12], fill=ribbon)
        else:
            od.polygon([(13, 11), (19, 11), (20, 22), (16, 26), (12, 22)], fill=h_dk)
            od.line([(15, 13), (15, 21)], fill=h_hi)
            od.rectangle([14, 10, 18, 12], fill=ribbon)

    if glasses and direction != "up":
        g_col = (128, 188, 235, 255)
        if direction == "down":
            od.line([(10, 15), (14, 15), (14, 19), (10, 19), (10, 15)], fill=g_col)
            od.line([(17, 15), (21, 15), (21, 19), (17, 19), (17, 15)], fill=g_col)
            od.line([(15, 17), (16, 17)], fill=g_col)
        elif direction == "right":
            od.line([(18, 15), (22, 15), (22, 19), (18, 19), (18, 15)], fill=g_col)
        elif direction == "left":
            od.line([(9, 15), (13, 15), (13, 19), (9, 19), (9, 15)], fill=g_col)

    if is_patient:
        # Pale hospital slippers on feet row
        arr = np.array(Image.alpha_composite(Image.fromarray(arr, "RGBA"), overlay), dtype=np.uint8)
        yy_f, _ = np.indices((48, 32))
        foot_mask = (arr[:, :, 3] > 0) & (yy_f >= 41) & (arr[:, :, 2] > arr[:, :, 0] + 15)
        arr[foot_mask, :3] = hex_rgb("gown_hi")
        return apply_clean_outline(Image.fromarray(arr, "RGBA"))

    if clipboard and direction in ("down", "left", "right"):
        cx = 21 if direction != "left" else 7
        od.rectangle([cx, 29, cx + 4, 34], fill=hex_rgba("brick_shade"))
        od.rectangle([cx + 1, 30, cx + 3, 33], fill=(255, 255, 255, 255))

    if cap:
        od.polygon([(11, 6), (13, 2), (19, 2), (21, 6)], fill=(255, 255, 255, 255))
        if direction != "up":
            od.rectangle([15, 3, 17, 5], fill=hex_rgba("alert_red"))
            od.point((16, 2), fill=hex_rgba("alert_red"))
            od.point((16, 5), fill=hex_rgba("alert_red"))

    combined = Image.alpha_composite(Image.fromarray(arr, "RGBA"), overlay)
    return apply_clean_outline(combined)

def make_walk_variants(idle: Image.Image, direction: str) -> list[Image.Image]:
    base = np.array(idle, dtype=np.uint8)
    if direction in ("left", "right"):
        f0 = base.copy()
        f1 = np.zeros_like(base)
        f1[:-1] = base[1:]
        f1[44:47] = base[44:47]
        f2 = f0.copy()
        f2[39:46, 10:22] = np.roll(base[39:46, 10:22], -1 if direction == "right" else 1, axis=1)
        return [Image.fromarray(f0, "RGBA"), Image.fromarray(f1, "RGBA"), Image.fromarray(f2, "RGBA"), Image.fromarray(f1, "RGBA")]

    f0 = base.copy()
    f1 = np.zeros_like(base)
    f1[:-1] = base[1:]
    f1[43:47] = base[43:47]
    f1[42:47, 9:16] = np.roll(base[42:47, 9:16], -1, axis=0)
    f2 = f0.copy()
    f3 = np.zeros_like(base)
    f3[:-1] = base[1:]
    f3[43:47] = base[43:47]
    f3[42:47, 16:23] = np.roll(base[42:47, 16:23], -1, axis=0)
    return [Image.fromarray(f0, "RGBA"), Image.fromarray(f1, "RGBA"), Image.fromarray(f2, "RGBA"), Image.fromarray(f3, "RGBA")]

def recolor_portrait_hair(port: Image.Image, hi_hex: str, mid_hex: str, dark_hex: str) -> Image.Image:
    arr = np.array(port, dtype=np.uint8)
    h, w, _ = arr.shape
    out = arr.copy()
    r, g, b, a = arr[:, :, 0].astype(int), arr[:, :, 1].astype(int), arr[:, :, 2].astype(int), arr[:, :, 3]
    yy, _ = np.indices((h, w))
    is_hair = (a > 0) & (yy <= 42) & (r > b + 8) & (r > 60) & (r < 215) & ((r - g) < 80) & (g < 145)
    c_hi, c_mid, c_dk = hex_rgb(hi_hex), hex_rgb(mid_hex), hex_rgb(dark_hex)
    for y in range(43):
        for x in range(w):
            if not is_hair[y, x]:
                continue
            lum = (r[y, x] + g[y, x] + b[y, x]) / 3.0
            out[y, x, :3] = c_hi if lum > 118 else (c_mid if lum > 82 else c_dk)
    return Image.fromarray(out, "RGBA")

def customize_portrait(
    base_port: Image.Image,
    expr: str,
    hair_hi: str,
    hair_mid: str,
    hair_dk: str,
    accent: str,
    cap: bool = False,
    long_hair: bool = False,
    ponytail: bool = False,
    glasses: bool = False,
) -> Image.Image:
    """Transforms the high-craft 64x64 anime student bust into unified cast portraits with 4 expressions."""
    p = recolor_portrait_hair(base_port, hair_hi, hair_mid, hair_dk)
    arr = np.array(p, dtype=np.uint8)
    yy, xx = np.indices((64, 64))
    r, g, b, a = arr[:, :, 0].astype(int), arr[:, :, 1].astype(int), arr[:, :, 2].astype(int), arr[:, :, 3]
    # Recolor shirt torso (y >= 44) into crisp white coat + accent collar
    is_shirt = (a > 0) & (yy >= 44) & (b > r + 15)
    c_hi, c_mid, c_sh = hex_rgb("coat_hi"), hex_rgb("coat_base"), hex_rgb("coat_shade")
    acc = hex_rgb(accent)
    for y in range(44, 64):
        for x in range(64):
            if not is_shirt[y, x]:
                continue
            lum = (r[y, x] + g[y, x] + b[y, x]) / 3.0
            if abs(x - 35) <= 6 and y <= 57 and g[y, x] > 105:
                arr[y, x, :3] = acc
            elif abs(x - 35) <= 2 and y >= 48 and y <= 59:
                arr[y, x, :3] = acc
            else:
                arr[y, x, :3] = c_hi if lum > 105 else (c_mid if lum > 80 else c_sh)

    # Erase lanyard card gently with coat colors
    for y in range(45, 64):
        for x in range(28, 44):
            if a[y, x] > 0 and r[y, x] > 180 and g[y, x] > 180 and b[y, x] > 180 and abs(x - 35) > 2:
                arr[y, x, :3] = c_mid

    overlay = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    h_hi, h_mid, h_dk = hex_rgba(hair_hi), hex_rgba(hair_mid), hex_rgba(hair_dk)

    if long_hair:
        od.polygon([(14, 22), (18, 22), (19, 46), (14, 52), (10, 44)], fill=h_mid)
        od.polygon([(47, 22), (51, 22), (54, 44), (50, 52), (46, 46)], fill=h_dk)
        od.line([(15, 26), (13, 44)], fill=h_hi, width=2)
        od.line([(50, 26), (51, 44)], fill=h_mid, width=1)

    if ponytail:
        ribbon = hex_rgba("ui_gold_base")
        od.polygon([(46, 16), (54, 18), (58, 28), (56, 41), (50, 45), (47, 36), (48, 25)], fill=h_mid)
        od.line([(52, 21), (55, 34)], fill=h_hi, width=2)
        od.line([(56, 28), (54, 41)], fill=h_dk, width=2)
        od.rectangle([45, 15, 49, 20], fill=ribbon, outline=INK)

    # Mouth/brow expression tweaks over lower face (cx ~ 36, mouth y ~ 40)
    skin_base = hex_rgba("skin_base")
    if expr == "talk":
        od.ellipse([33, 39, 39, 43], fill=hex_rgba("alert_red"), outline=INK)
    elif expr == "concern":
        od.rectangle([33, 39, 40, 42], fill=skin_base)
        od.arc([32, 40, 40, 44], 190, 350, fill=INK)
        od.line([(24, 27), (30, 26)], fill=h_dk)
        od.line([(40, 26), (46, 27)], fill=h_dk)
    elif expr == "neutral":
        od.rectangle([33, 39, 40, 42], fill=skin_base)
        od.line([(33, 41), (39, 41)], fill=INK)

    if glasses:
        frame = hex_rgba("ui_border_light")
        od.rounded_rectangle([24, 28, 33, 36], radius=2, outline=frame)
        od.rounded_rectangle([39, 28, 48, 36], radius=2, outline=frame)
        od.line([(34, 32), (38, 32)], fill=frame)

    if cap:
        od.polygon([(20, 12), (24, 3), (40, 3), (44, 12)], fill=(255, 255, 255, 255), outline=INK)
        od.rectangle([30, 5, 34, 10], fill=hex_rgba("alert_red"))
        od.rectangle([28, 7, 36, 9], fill=hex_rgba("alert_red"))

    combined = Image.alpha_composite(Image.fromarray(arr, "RGBA"), overlay)
    return apply_clean_outline(combined)

def build_all():
    raw_strip = chroma_key_magenta(Image.open(STRIP_SRC))
    sw, sh = raw_strip.size
    cw = sw // 4
    s_down = downscale_crisp(raw_strip.crop((0, 0, cw, sh)), 32, 48, 2, 26)
    s_up = clean_back_sleeve_artifacts(downscale_crisp(raw_strip.crop((cw, 0, 2 * cw, sh)), 32, 48, 2, 26))
    s_right = downscale_crisp(raw_strip.crop((2 * cw, 0, 3 * cw, sh)), 32, 48, 2, 26)
    s_left = s_right.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    base_dirs = [s_down, s_up, s_left, s_right]
    dirs = ["down", "up", "left", "right"]

    cast_configs = [
        ("player-coat", lambda d, b: scrubs_to_coat(b, "#2566D4")),
        ("player-scrubs", lambda d, b: b),
        ("nurse-reception", lambda d, b: customize_npc_sprite(b, d, "#B86E56", "#7A4636", "#4A2721", "#F285AC", cap=True, long_hair=True)),
        ("doctor-female", lambda d, b: customize_npc_sprite(b, d, "#C78058", "#8A4D38", "#502920", "#38A9C9", long_hair=True, clipboard=True)),
        ("doctor-male", lambda d, b: customize_npc_sprite(b, d, "#5C688C", "#343D59", "#1E2236", "#27539E", glasses=True)),
        ("mentor-maya", lambda d, b: customize_npc_sprite(b, d, "#B5785A", "#754534", "#47251D", "#53BDF0", ponytail=True, clipboard=True)),
        ("patient-somchai", lambda d, b: customize_npc_sprite(b, d, "#8F6149", "#5C392B", "#3B221B", "#7DAED4", is_patient=True)),
    ]

    atlas = Image.new("RGBA", (32 * 16, 48 * len(cast_configs)), (0, 0, 0, 0))
    for r_idx, (_role, make_fn) in enumerate(cast_configs):
        for d_idx, d_name in enumerate(dirs):
            idle_frame = make_fn(d_name, base_dirs[d_idx])
            walk_frames = make_walk_variants(idle_frame, d_name)
            for s_idx, wf in enumerate(walk_frames):
                atlas.paste(wf, ((d_idx * 4 + s_idx) * 32, r_idx * 48))

    atlas.save(OUT_PUB / "hospital-chars.png")
    atlas.resize((atlas.width * 2, atlas.height * 2), Image.Resampling.NEAREST).save(OUT_REV / "chars-review.png")

    # Build portraits aligned with student_portrait_raw
    raw_port = chroma_key_green(Image.open(PORTRAIT_SRC))
    student_scrubs_64 = downscale_crisp(raw_port, 64, 64, 0, 30)
    # Build coat & expressions always directly from clean student_scrubs_64 to preserve hair highlights
    student_coat_64 = customize_portrait(student_scrubs_64, "smile", "#9C694F", "#6E4332", "#422723", "#2566D4")
    student_scrubs_64.save(OUT_PUB / "portrait-student.png")
    student_coat_64.save(OUT_PUB / "portrait-student-coat.png")

    exprs = ["neutral", "smile", "talk", "concern"]
    portrait_specs = [
        ("student", None),
        ("nurse", dict(hair_hi="#B86E56", hair_mid="#7A4636", hair_dk="#4A2721", accent="#F285AC", cap=True, long_hair=True)),
        ("doctor-f", dict(hair_hi="#C78058", hair_mid="#8A4D38", hair_dk="#502920", accent="#38A9C9", long_hair=True)),
        ("doctor-m", dict(hair_hi="#5C688C", hair_mid="#343D59", hair_dk="#1E2236", accent="#27539E", glasses=True)),
        ("maya", dict(hair_hi="#B5785A", hair_mid="#754534", hair_dk="#47251D", accent="#53BDF0", ponytail=True)),
    ]

    port_atlas = Image.new("RGBA", (64 * 4, 64 * len(portrait_specs)), (0, 0, 0, 0))
    frames_meta = {}
    for r_idx, (crole, spec) in enumerate(portrait_specs):
        for ex_idx, ex in enumerate(exprs):
            if spec is None:
                img = customize_portrait(student_scrubs_64, ex, "#9C694F", "#6E4332", "#422723", "#2566D4")
            else:
                img = customize_portrait(student_scrubs_64, ex, **spec)
            px, py = ex_idx * 64, r_idx * 64
            port_atlas.paste(img, (px, py))
            frames_meta[f"{crole}-{ex}"] = {"frame": {"x": px, "y": py, "w": 64, "h": 64}}

    port_atlas.save(OUT_PUB / "portraits-cast.png")
    (OUT_PUB / "portraits-cast.json").write_text(
        json.dumps({"frames": frames_meta, "meta": {"size": {"w": port_atlas.width, "h": port_atlas.height}}}, indent=2),
        encoding="utf-8",
    )
    port_atlas.resize((port_atlas.width * 2, port_atlas.height * 2), Image.Resampling.NEAREST).save(OUT_REV / "portraits-review.png")
    print("Generated cohesive anime-chibi chars & cast portraits cleanly.")

if __name__ == "__main__":
    build_all()
