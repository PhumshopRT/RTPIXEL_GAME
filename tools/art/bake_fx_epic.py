"""
Bakes epic, high-contrast PixelFX sprite-sheet atlases from `../pixelfx-workbench`
recolored to match `art/palette/radtech.palette.json` (`0` semi-alpha, `<=2048x1024`).

Run: `python tools/art/bake_fx_epic.py`
"""
from __future__ import annotations

import json
import math
import subprocess
from pathlib import Path
from PIL import Image

REPO_ROOT = Path(".")
WORKBENCH = Path(r"c:\Users\phumshop\Desktop\pixelfx-workbench")
SCRATCH_RAW = Path(r"C:\Users\phumshop\.gemini\antigravity\brain\ce755fa7-6c34-4039-831d-fc668f338da4\scratch\pixelfx_epic_raw")
PALETTE_PATH = REPO_ROOT / "art" / "palette" / "radtech.palette.json"
OUT_DIR = REPO_ROOT / "public" / "assets"
REVIEW_OUT = REPO_ROOT / "test-results" / "fx-batch1-review.png"

PAL_CYAN = ["#1A4096", "#2587D1", "#52CFFF", "#CFF5FF", "#D9FBFF", "#FFFFFF"]
PAL_GOLD = ["#E88E1F", "#FFC94A", "#FFD447", "#FFF0A6", "#FFFFFF"]
PAL_EMERALD = ["#276B3E", "#4AA04F", "#4CE08A", "#84D96A", "#D9FBFF", "#FFFFFF"]
PAL_CRIMSON = ["#6E4332", "#EF4D65", "#E88E1F", "#FFD447", "#FFF0A6", "#FFFFFF"]

BAYER_4X4 = (
    (0, 8, 2, 10),
    (12, 4, 14, 6),
    (3, 11, 1, 9),
    (15, 7, 13, 5),
)

# (fx_id, prefix, target_frames, strip_strobe, scale, opts_dict, trim_head_ratio, trim_tail_ratio)
PACKS = {
    "pixelfx-core-ui": [
        ("ui/crit-number", "ui-crit-call", 10, False, 0.72, {"palette": PAL_GOLD}, 0.0, 1.0),
        ("ui/countdown", "ui-counter-ring", 10, False, 0.65, {"palette": PAL_CYAN}, 0.0, 1.0),
        ("pickups/xp-orb", "ui-xp-orb", 8, False, 0.92, {"palette": PAL_EMERALD, "light": 1.3}, 0.0, 1.0),
        ("pickups/loot-beam", "loot-rare-beam", 12, False, 0.78, {"palette": PAL_GOLD, "light": 1.25}, 0.0, 1.0),
        ("pickups/chest-open", "loot-chest-open", 12, False, 0.74, {"palette": PAL_GOLD}, 0.0, 1.0),
    ],
    "pixelfx-combat-common": [
        ("lightning/zap-hit", "combat-hit-normal", 10, False, 0.70, {"palette": PAL_CYAN, "light": 1.2}, 0.06, 0.92),
        ("explosions/plasma-explosion", "combat-hit-crit", 12, True, 0.70, {"palette": PAL_GOLD, "light": 1.25}, 0.04, 0.78),
        ("lightning/thunderclap", "combat-combo3", 10, True, 0.72, {"palette": PAL_CYAN, "light": 1.35}, 0.08, 0.48),
        ("projectiles/plasma-shot", "combat-muzzle", 8, False, 0.66, {"palette": PAL_CYAN, "light": 1.2}, 0.0, 1.0),
        ("holy/divine-shield", "combat-lead-dome", 12, False, 0.70, {"palette": PAL_CYAN, "light": 1.2}, 0.05, 0.95),
        ("holy/heal-aoe", "combat-calm-wave", 12, False, 0.68, {"palette": PAL_EMERALD, "light": 1.2}, 0.05, 0.95),
        ("melee/heavy-cleave", "combat-scapula-strike", 10, False, 0.72, {"palette": PAL_CRIMSON, "light": 1.2}, 0.16, 0.52),
        ("spawn/shatter-death", "combat-enemy-poof", 11, False, 0.70, {"palette": PAL_CYAN, "light": 1.2}, 0.36, 0.90),
        ("pickups/collect-burst", "combat-loot-drop", 10, False, 0.68, {"palette": PAL_GOLD, "light": 1.2}, 0.0, 1.0),
        ("spawn/summon-rise", "combat-spawn-portal", 10, False, 0.68, {"palette": PAL_CYAN, "light": 1.2}, 0.08, 0.92),
    ],
    "pixelfx-crypt-pack": [
        ("scifi/emp-blast", "crypt-scatter-nova", 12, True, 0.74, {"palette": PAL_CRIMSON, "light": 1.25}, 0.04, 0.90),
        ("arcane/magic-circle-cast", "crypt-bucky-core", 13, True, 0.68, {"palette": PAL_CYAN, "light": 1.2}, 0.30, 0.90),
        ("scifi/force-field", "crypt-boss-barrier", 12, False, 0.66, {"palette": PAL_GOLD, "light": 1.2}, 0.0, 1.0),
        ("holy/holy-pillar", "crypt-barrier-shatter", 13, True, 0.68, {"palette": PAL_GOLD, "light": 1.25}, 0.16, 0.90),
        ("ice/frost-nova", "crypt-mottle-nova", 12, False, 0.70, {"palette": PAL_CYAN, "light": 1.2}, 0.06, 0.92),
        ("lightning/lightning-strike", "crypt-lightning-strike", 12, True, 0.68, {"palette": PAL_CYAN, "light": 1.25}, 0.22, 0.85),
        ("arcane/star-fall", "crypt-star-fall", 13, False, 0.68, {"palette": PAL_GOLD, "light": 1.25}, 0.14, 0.85),
        ("ice/blizzard-vortex", "crypt-blizzard-vortex", 10, False, 0.74, {"palette": PAL_CYAN, "light": 1.65}, 0.0, 1.0),
        ("explosions/implosion", "crypt-implosion", 12, True, 0.70, {"palette": PAL_CYAN, "light": 1.25}, 0.04, 0.92),
        ("holy/sunburst", "crypt-sunburst", 10, False, 0.74, {"palette": PAL_GOLD, "light": 1.2}, 0.0, 1.0),
    ],
}


FX_PALETTE_KEYS = {
    "ui_bg_mid",
    "ui_border_light",
    "ui_border_inner",
    "ui_gold_hi",
    "ui_gold_base",
    "ui_gold_shade",
    "coat_hi",
    "coat_base",
    "scrub_hi",
    "scrub_base",
    "scrub_shade",
    "gown_hi",
    "gown_base",
    "grass_hi",
    "grass_base",
    "foliage_hi",
    "glass_hi",
    "glass_base",
    "glass_dark",
    "water_hi",
    "water_base",
    "water_dark",
    "alert_red",
    "ok_green",
    "trefoil_yellow",
}


def load_palette():
    data = json.loads(PALETTE_PATH.read_text(encoding="utf-8"))
    rgbs = []
    for key, hex_str in data["colors"].items():
        if key not in FX_PALETTE_KEYS:
            continue
        h = hex_str.lstrip("#")
        rgbs.append((int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)))
    return rgbs


def build_color_mapper(palette):
    cache = {}

    def nearest(r, g, b):
        key = (r, g, b)
        hit = cache.get(key)
        if hit is not None:
            return hit
        best = palette[0]
        best_d = 1e18
        for pr, pg, pb in palette:
            dr = r - pr
            dg = g - pg
            db = b - pb
            d = dr * dr * 2 + dg * dg * 4 + db * db * 3
            if d < best_d:
                best_d = d
                best = (pr, pg, pb)
        cache[key] = best
        return best

    return nearest


def export_effect(fx_id: str, prefix: str, opts: dict | None):
    out_prefix = SCRATCH_RAW / prefix
    out_prefix.mkdir(parents=True, exist_ok=True)
    cmd = [
        "node",
        str(WORKBENCH / "tools" / "render.mjs"),
        fx_id,
        "--no-actor",
        "--sheet",
        "--fps",
        "15",
        "--bg",
        "none",
        "--out",
        str(out_prefix),
    ]
    if opts:
        cmd.extend(["--opts", json.dumps(opts)])
    res = subprocess.run(cmd, cwd=str(WORKBENCH), capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"render.mjs failed for {fx_id}: {res.stderr or res.stdout}")
    name = fx_id.split("/")[1]
    base_dir = out_prefix / fx_id
    return base_dir / f"{name}.png", base_dir / f"{name}.json"


def quantize_and_extract_frames(
    png_path, json_path, prefix, target_frames, strip_strobe, scale_factor, trim_head_ratio, trim_tail_ratio, mapper
):
    img = Image.open(png_path).convert("RGBA")
    meta = json.loads(json_path.read_text(encoding="utf-8"))
    raw_frames = meta.get("frames")
    frame_rects = []
    if isinstance(raw_frames, dict):
        keys = sorted(raw_frames.keys(), key=lambda k: int(k.rsplit("_", 1)[-1]) if "_" in k else 0)
        for k in keys:
            fr = raw_frames[k]["frame"]
            frame_rects.append((fr["x"], fr["y"], fr["w"], fr["h"]))
    elif isinstance(raw_frames, list):
        for entry in raw_frames:
            fr = entry["frame"]
            frame_rects.append((fr["x"], fr["y"], fr["w"], fr["h"]))
    else:
        raise RuntimeError(f"Unexpected sheet JSON format for {prefix}")

    n = len(frame_rects)
    if n == 0:
        raise RuntimeError(f"Zero frames extracted for {prefix}")

    end_idx = max(1, min(n, int(round(n * trim_tail_ratio))))
    start_idx = min(max(0, int(round(n * trim_head_ratio))), max(0, end_idx - target_frames))

    # Keep only active non-empty & non-strobe frames
    active_indices = []
    for idx in range(start_idx, end_idx):
        fx, fy, fw, fh = frame_rects[idx]
        crop = img.crop((fx, fy, fx + fw, fy + fh))
        px = crop.load()
        vis_cnt = 0
        bright_cnt = 0
        for yy in range(fh):
            for xx in range(fw):
                r, g, b, a = px[xx, yy]
                if a >= 50:
                    vis_cnt += 1
                    if r >= 240 and g >= 240 and b >= 240:
                        bright_cnt += 1
        if vis_cnt < 10:
            continue
        if strip_strobe and vis_cnt > 180 and (bright_cnt / vis_cnt) > 0.42:
            continue
        active_indices.append(idx)

    if not active_indices:
        active_indices = list(range(start_idx, end_idx))

    if len(active_indices) > target_frames:
        chosen = [active_indices[math.floor(i * len(active_indices) / target_frames)] for i in range(target_frames)]
    else:
        chosen = active_indices

    # First pass: resample & quantize onto strict 51-palette with Bayer alpha dither for crisp glows
    processed = []
    ux0, uy0, ux1, uy1 = 10**9, 10**9, 0, 0
    for src_idx in chosen:
        fx, fy, fw, fh = frame_rects[src_idx]
        crop = img.crop((fx, fy, fx + fw, fy + fh))
        nw = max(4, int(round(fw * scale_factor)))
        nh = max(4, int(round(fh * scale_factor)))
        if (nw, nh) != (fw, fh):
            crop = crop.resize((nw, nh), Image.Resampling.NEAREST)
        cw, ch = crop.size
        px = crop.load()
        for yy in range(ch):
            b_row = BAYER_4X4[yy & 3]
            for xx in range(cw):
                r, g, b, a = px[xx, yy]
                cmax = max(r, g, b)
                sat = cmax - min(r, g, b)
                is_dark_smoke = cmax < 95 and sat < 32 and a < 235
                keep = False
                if not is_dark_smoke:
                    if a >= 104:
                        keep = True
                    elif a >= 52:
                        # Ordered 4x4 Bayer dither converts soft glow fringes cleanly into crisp sparkles
                        thresh = 52 + (b_row[xx & 3] / 16.0) * 52.0
                        keep = a >= thresh
                if not keep:
                    px[xx, yy] = (0, 0, 0, 0)
                else:
                    if strip_strobe and r >= 245 and g >= 245 and b >= 245:
                        r, g, b = 217, 251, 255
                    qr, qg, qb = mapper(r, g, b)
                    px[xx, yy] = (qr, qg, qb, 255)
        bbox = crop.getbbox()
        if bbox:
            ux0 = min(ux0, bbox[0])
            uy0 = min(uy0, bbox[1])
            ux1 = max(ux1, bbox[2])
            uy1 = max(uy1, bbox[3])
        processed.append(crop)

    if ux1 <= ux0 or uy1 <= uy0:
        ux0, uy0, ux1, uy1 = 0, 0, processed[0].width, processed[0].height

    shared_w = ux1 - ux0
    shared_h = uy1 - uy0
    extracted = []
    for out_idx, crop in enumerate(processed):
        # Crop each frame to per-frame tight bbox while keeping consistent shared union sourceSize!
        aligned = crop.crop((ux0, uy0, ux1, uy1))
        bbox = aligned.getbbox()
        if not bbox:
            trimmed = Image.new("RGBA", (2, 2), (0, 0, 0, 0))
            tx, ty, tw, th = 0, 0, 2, 2
        else:
            tx, ty, bx2, by2 = bbox
            tw, th = bx2 - tx, by2 - ty
            trimmed = aligned.crop(bbox)
        extracted.append({
            "name": f"{prefix}-{out_idx}",
            "img": trimmed,
            "trim": (tx, ty, tw, th),
            "src_size": (shared_w, shared_h),
        })
    return extracted


def pack_atlas(pack_name, entries, max_w=1920):
    gutter = 2
    sorted_entries = sorted(entries, key=lambda e: (-e["img"].height, e["name"]))
    cur_x = gutter
    cur_y = gutter
    row_h = 0
    placements = []
    for e in sorted_entries:
        w, h = e["img"].width, e["img"].height
        if cur_x + w + gutter > max_w:
            cur_x = gutter
            cur_y += row_h + gutter
            row_h = 0
        placements.append((e, cur_x, cur_y))
        cur_x += w + gutter
        row_h = max(row_h, h)
    atlas_h = max(64, cur_y + row_h + gutter)
    used_w = max((x + e["img"].width + gutter) for e, x, _ in placements)
    atlas_w = min(2048, max(64, used_w))
    if atlas_h > 1024:
        raise RuntimeError(f"{pack_name} height {atlas_h} exceeds 1024 limit!")

    sheet = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames_json = {}
    for e, px_x, px_y in placements:
        sheet.paste(e["img"], (px_x, px_y))
        tx, ty, tw, th = e["trim"]
        sw, sh = e["src_size"]
        frames_json[e["name"]] = {
            "frame": {"x": px_x, "y": px_y, "w": tw, "h": th},
            "rotated": False,
            "trimmed": True,
            "spriteSourceSize": {"x": tx, "y": ty, "w": tw, "h": th},
            "sourceSize": {"w": sw, "h": sh},
        }

    out_png = OUT_DIR / f"{pack_name}.png"
    out_json = OUT_DIR / f"{pack_name}.json"
    sheet.save(out_png, optimize=True)
    atlas_meta = {
        "frames": frames_json,
        "meta": {
            "app": "RADTECH-PIXELFX-EPIC-PACKER",
            "version": "2.0",
            "image": f"{pack_name}.png",
            "format": "RGBA8888",
            "size": {"w": atlas_w, "h": atlas_h},
            "scale": "1",
        },
    }
    out_json.write_text(json.dumps(atlas_meta, indent=2), encoding="utf-8")
    return out_png, out_png.stat().st_size, (atlas_w, atlas_h), len(placements)


def main():
    palette = load_palette()
    mapper = build_color_mapper(palette)
    review_thumbs = []
    for pack_name, pack_items in PACKS.items():
        all_frames = []
        for fx_id, prefix, frame_cap, strip_strobe, scale_factor, opts, trim_head, trim_tail in pack_items:
            png_p, json_p = export_effect(fx_id, prefix, opts)
            frames = quantize_and_extract_frames(
                png_p, json_p, prefix, frame_cap, strip_strobe, scale_factor, trim_head, trim_tail, mapper
            )
            all_frames.extend(frames)
            mid = frames[min(len(frames) - 1, max(0, len(frames) // 4))]["img"]
            review_thumbs.append((prefix, mid))
        out_png, sz, dims, cnt = pack_atlas(pack_name, all_frames)
        print(f"PACKED {pack_name}: {dims[0]}x{dims[1]} px, {cnt} frames, {sz/1024:.1f} KB -> {out_png}")

    REVIEW_OUT.parent.mkdir(parents=True, exist_ok=True)
    cols = 5
    cell = 136
    rows = math.ceil(len(review_thumbs) / cols)
    rev = Image.new("RGBA", (cols * cell, rows * cell), (16, 33, 78, 255))
    for i, (_, thumb) in enumerate(review_thumbs):
        r, c = divmod(i, cols)
        ox = c * cell + max(0, (cell - thumb.width) // 2)
        oy = r * cell + max(0, (cell - thumb.height) // 2)
        rev.paste(thumb, (ox, oy), thumb)
    rev.save(REVIEW_OUT)
    print(f"REVIEW -> {REVIEW_OUT}")


if __name__ == "__main__":
    main()
