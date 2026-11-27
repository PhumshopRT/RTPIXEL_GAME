import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

OUT_RAW = Path("art/raw")
OUT_REVIEW = Path("art/review")
OUT_RAW.mkdir(parents=True, exist_ok=True)
OUT_REVIEW.mkdir(parents=True, exist_ok=True)

STRIP_SRC = Path(r"C:\Users\phumshop\.gemini\antigravity\brain\ce755fa7-6c34-4039-831d-fc668f338da4\student_strip_raw_v2_1795757311802.jpg")
PORTRAIT_SRC = Path(r"C:\Users\phumshop\.gemini\antigravity\brain\ce755fa7-6c34-4039-831d-fc668f338da4\student_portrait_raw_1795757213389.jpg")

def chroma_key_magenta(img: Image.Image) -> Image.Image:
    arr = np.array(img.convert("RGBA"), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    # Pure magenta distance + green deficit mask
    magenta_dist = np.sqrt((r - 255.0) ** 2 + g ** 2 + (b - 255.0) ** 2)
    is_bg = (magenta_dist < 135.0) & (r > 135) & (b > 135) & (g < 115)
    fringe = (magenta_dist < 190.0) & (r > g + 35) & (b > g + 35) & ~is_bg
    out = arr.copy()
    out[is_bg, 3] = 0
    # Neutralize subtle purple/magenta spill on outline edges
    out[fringe, 0] = np.minimum(out[fringe, 0], out[fringe, 1] * 0.8 + 30)
    out[fringe, 2] = np.minimum(out[fringe, 2], out[fringe, 1] * 0.8 + 45)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")

def chroma_key_green(img: Image.Image) -> Image.Image:
    arr = np.array(img.convert("RGBA"), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    is_bg = (g > 150) & (g > r + 45) & (g > b + 45)
    fringe = (g > r + 20) & (g > b + 20) & ~is_bg
    out = arr.copy()
    out[is_bg, 3] = 0
    out[fringe, 1] = np.minimum(out[fringe, 1], np.maximum(out[fringe, 0], out[fringe, 2]) + 8)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")

def quantize_crisp_sprite(rgba: Image.Image, target_w: int, target_h: int, max_colors: int = 28) -> Image.Image:
    bbox = rgba.getbbox()
    if not bbox:
        return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    crop = rgba.crop(bbox)
    # Fit nicely inside target with 1px bottom margin and 2px head/side headroom
    avail_w = target_w - 4
    avail_h = target_h - 4
    scale = min(avail_w / crop.width, avail_h / crop.height)
    new_w = max(8, round(crop.width * scale))
    new_h = max(8, round(crop.height * scale))
    resized = crop.resize((new_w, new_h), Image.Resampling.LANCZOS)

    arr = np.array(resized, dtype=np.uint8)
    alpha = arr[:, :, 3] >= 120
    rgb_img = Image.fromarray(arr[:, :, :3], "RGB").quantize(colors=max_colors, method=Image.Quantize.MEDIANCUT).convert("RGB")
    q_arr = np.array(rgb_img, dtype=np.uint8)

    cell = np.zeros((target_h, target_w, 4), dtype=np.uint8)
    ox = (target_w - new_w) // 2
    oy = target_h - 2 - new_h
    cell[oy : oy + new_h, ox : ox + new_w, :3] = q_arr
    cell[oy : oy + new_h, ox : ox + new_w, 3] = np.where(alpha, 255, 0)

    # Crisp 1px selective dark navy outline (#141A33) outside opaque silhouette
    alpha_mask = cell[:, :, 3] > 0
    outline = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    out_arr = np.array(outline, dtype=np.uint8)
    for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        shifted = np.roll(np.roll(alpha_mask, dy, axis=0), dx, axis=1)
        if dy == 1: shifted[0, :] = False
        if dy == -1: shifted[-1, :] = False
        if dx == 1: shifted[:, 0] = False
        if dx == -1: shifted[:, -1] = False
        edge = shifted & (~alpha_mask)
        out_arr[edge] = [20, 26, 51, 255]
    # Overlay core on top of outline
    fg = alpha_mask
    out_arr[fg] = cell[fg]
    return Image.fromarray(out_arr, "RGBA")

if STRIP_SRC.exists():
    raw_strip = chroma_key_magenta(Image.open(STRIP_SRC))
    w, h = raw_strip.size
    col_w = w // 4
    poses = []
    for i in range(4):
        piece = raw_strip.crop((i * col_w, 0, (i + 1) * col_w, h))
        q = quantize_crisp_sprite(piece, 32, 48, 24)
        poses.append(q)
    sheet = Image.new("RGBA", (128, 48), (0, 0, 0, 0))
    for i, p in enumerate(poses):
        sheet.paste(p, (i * 32, 0))
    sheet.save(OUT_RAW / "student_scrubs_pilot_4frames.png")
    sheet.resize((512, 192), Image.Resampling.NEAREST).save(OUT_REVIEW / "student_scrubs_pilot_4x.png")
    print("Saved student_scrubs_pilot_4frames.png")

if PORTRAIT_SRC.exists():
    raw_port = chroma_key_green(Image.open(PORTRAIT_SRC))
    # Crop centered upper bust square
    pw, ph = raw_port.size
    q_port = quantize_crisp_sprite(raw_port, 64, 64, 32)
    q_port.save(OUT_RAW / "student_portrait_64.png")
    q_port.resize((256, 256), Image.Resampling.NEAREST).save(OUT_REVIEW / "student_portrait_64_4x.png")
    print("Saved student_portrait_64.png")
