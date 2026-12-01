"""
Bakes RADTECH PIXEL Combat PixelFX sheets from `../pixelfx-workbench` (--no-actor),
strictly quantized onto `art/palette/radtech.palette.json` (binary alpha 0/255, <=2048x1024).

Usage:
  python tools/art/bake_combat_fx.py --batch m1
"""
from __future__ import annotations

import argparse
import json
import math
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw

REPO_ROOT = Path(".")
WORKBENCH = Path(r"C:\Users\phumshop\Desktop\pixelfx-workbench")
SCRATCH_RAW = Path(
    r"C:\Users\phumshop\.gemini\antigravity\brain\c6505594-0593-4514-8ffe-bfde76ec7726\scratch\pixelfx_combat_raw"
)
PALETTE_PATH = REPO_ROOT / "art" / "palette" / "radtech.palette.json"
FX_PALETTES_PATH = REPO_ROOT / "src" / "data" / "fx-palettes.json"
OUT_FX_DIR = REPO_ROOT / "public" / "assets" / "fx"
REVIEW_DIR = REPO_ROOT / "art" / "review"

BAYER_4X4 = (
    (0, 8, 2, 10),
    (12, 4, 14, 6),
    (3, 11, 1, 9),
    (15, 7, 13, 5),
)


def hex_to_rgb(hex_str: str) -> tuple[int, int, int]:
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def load_master_palette() -> list[tuple[int, int, int]]:
    data = json.loads(PALETTE_PATH.read_text(encoding="utf-8"))
    return [hex_to_rgb(v) for v in data["colors"].values()]


def load_ramps() -> dict[str, list[str]]:
    data = json.loads(FX_PALETTES_PATH.read_text(encoding="utf-8"))
    return data["ramps"]


def build_color_mapper(palette: list[tuple[int, int, int]]):
    cache: dict[tuple[int, int, int], tuple[int, int, int]] = {}

    def nearest(r: int, g: int, b: int) -> tuple[int, int, int]:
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


def render_from_workbench(
    fx_id: str, prefix: str, seed: int, fps: int, opts: dict | None
) -> tuple[Path, Path, str]:
    out_prefix = SCRATCH_RAW / prefix
    out_prefix.mkdir(parents=True, exist_ok=True)
    cmd = [
        "node",
        str(WORKBENCH / "tools" / "render.mjs"),
        fx_id,
        "--no-actor",
        "--sheet",
        "--fps",
        str(fps),
        "--seed",
        str(seed),
        "--bg",
        "none",
        "--out",
        str(out_prefix),
    ]
    if opts:
        cmd.extend(["--opts", json.dumps(opts, separators=(",", ":"))])
    res = subprocess.run(cmd, cwd=str(WORKBENCH), capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"render.mjs failed for {fx_id}: {res.stderr or res.stdout}")
    name = fx_id.split("/")[1]
    base_dir = out_prefix / fx_id
    cmd_str = (
        f"node tools/render.mjs {fx_id} --no-actor --sheet --fps {fps} --seed {seed} --bg none"
        + (f" --opts '{json.dumps(opts, separators=(',', ':'))}'" if opts else "")
    )
    return base_dir / f"{name}.png", base_dir / f"{name}.json", cmd_str


def quantize_and_extract_frames(
    png_path: Path,
    json_path: Path,
    prefix: str,
    target_frames: int,
    strip_strobe: bool,
    scale_factor: float,
    trim_head_ratio: float,
    trim_tail_ratio: float,
    mapper,
    ramp_name: str = "CYAN",
) -> list[dict]:
    img = Image.open(png_path).convert("RGBA")
    meta = json.loads(json_path.read_text(encoding="utf-8"))
    raw_frames = meta.get("frames")
    frame_rects: list[tuple[int, int, int, int]] = []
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

    active_indices: list[int] = []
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
                    if r >= 242 and g >= 242 and b >= 242:
                        bright_cnt += 1
        if vis_cnt < 8:
            continue
        if strip_strobe and vis_cnt > 180 and (bright_cnt / vis_cnt) > 0.44:
            continue
        active_indices.append(idx)

    if not active_indices:
        active_indices = list(range(start_idx, end_idx))

    if len(active_indices) > target_frames:
        chosen = [active_indices[math.floor(i * len(active_indices) / target_frames)] for i in range(target_frames)]
    else:
        chosen = active_indices

    processed: list[Image.Image] = []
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
                is_dark_smoke = cmax < 135 and sat < 45 and a < 240
                keep = False
                if not is_dark_smoke:
                    if a >= 140:
                        keep = True
                    elif a >= 88 and cmax >= 145:
                        thresh = 88 + (b_row[xx & 3] / 16.0) * 52.0
                        keep = a >= thresh
                if not keep:
                    px[xx, yy] = (0, 0, 0, 0)
                else:
                    if strip_strobe and r >= 245 and g >= 245 and b >= 245:
                        r, g, b = (255, 240, 166) if ramp_name == "GOLD" else (217, 251, 255)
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
        aligned = crop.crop((ux0, uy0, ux1, uy1))
        if prefix in ("skill-photon-travel", "skill-fireball-gold"):
            tx, ty, tw, th = 0, 0, shared_w, shared_h
            trimmed = aligned
        else:
            bbox = aligned.getbbox()
            if not bbox:
                trimmed = Image.new("RGBA", (2, 2), (0, 0, 0, 0))
                tx, ty, tw, th = 0, 0, 2, 2
            else:
                tx, ty, bx2, by2 = bbox
                tw, th = bx2 - tx, by2 - ty
                trimmed = aligned.crop(bbox)
        extracted.append(
            {
                "name": f"{prefix}-{out_idx}",
                "img": trimmed,
                "trim": (tx, ty, tw, th),
                "src_size": (shared_w, shared_h),
                "full_img": aligned,
            }
        )
    return extracted


def build_spark_swatches(ramps: dict[str, list[str]]) -> list[dict]:
    """Builds 6-step pixel ramp swatches + 1px/2px/3px crisp spark pips per ramp."""
    entries: list[dict] = []
    for ramp_name, hexes in ramps.items():
        rkey = ramp_name.lower()
        # 24x6 crisp horizontal ramp swatch (4x6 block per tone)
        sw = Image.new("RGBA", (len(hexes) * 4, 6), (0, 0, 0, 0))
        d = ImageDraw.Draw(sw)
        for i, hx in enumerate(hexes):
            d.rectangle([i * 4, 0, i * 4 + 3, 5], fill=(*hex_to_rgb(hx), 255))
        entries.append(
            {
                "name": f"spark-swatch-{rkey}",
                "img": sw,
                "trim": (0, 0, sw.width, sw.height),
                "src_size": (sw.width, sw.height),
                "full_img": sw,
            }
        )
        # 1px, 2px, 3px spark pips using bright & mid ramp steps
        tip_rgb = hex_to_rgb(hexes[-1])
        mid_rgb = hex_to_rgb(hexes[min(3, len(hexes) - 1)])
        rim_rgb = hex_to_rgb(hexes[min(1, len(hexes) - 1)])
        for sz in (1, 2, 3):
            pip = Image.new("RGBA", (sz, sz), (*tip_rgb, 255))
            if sz == 2:
                pip.putpixel((1, 1), (*mid_rgb, 255))
            elif sz == 3:
                p = Image.new("RGBA", (3, 3), (0, 0, 0, 0))
                p.putpixel((1, 0), (*mid_rgb, 255))
                p.putpixel((0, 1), (*mid_rgb, 255))
                p.putpixel((1, 1), (*tip_rgb, 255))
                p.putpixel((2, 1), (*mid_rgb, 255))
                p.putpixel((1, 2), (*rim_rgb, 255))
                pip = p
            entries.append(
                {
                    "name": f"spark-pip-{rkey}-{sz}",
                    "img": pip,
                    "trim": (0, 0, sz, sz),
                    "src_size": (sz, sz),
                    "full_img": pip,
                }
            )
    return entries


def pack_atlas(out_dir: Path, pack_name: str, entries: list[dict], max_w: int = 1024) -> tuple[Path, Path, tuple[int, int]]:
    out_dir.mkdir(parents=True, exist_ok=True)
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

    atlas_h = max(32, cur_y + row_h + gutter)
    used_w = max((x + e["img"].width + gutter) for e, x, _ in placements)
    atlas_w = min(2048, max(32, used_w))
    if atlas_h > 1024:
        raise RuntimeError(f"{pack_name} height {atlas_h} exceeds 1024px safety budget!")

    sheet = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames_json = {}
    for e, px_x, px_y in placements:
        sheet.paste(e["img"], (px_x, px_y))
        tx, ty, tw, th = e["trim"]
        sw, sh = e["src_size"]
        frames_json[e["name"]] = {
            "frame": {"x": px_x, "y": px_y, "w": tw, "h": th},
            "rotated": False,
            "trimmed": (tw != sw or th != sh),
            "spriteSourceSize": {"x": tx, "y": ty, "w": tw, "h": th},
            "sourceSize": {"w": sw, "h": sh},
        }

    out_png = out_dir / f"{pack_name}.png"
    out_json = out_dir / f"{pack_name}.json"
    sheet.save(out_png, optimize=True)
    atlas_meta = {
        "frames": frames_json,
        "meta": {
            "app": "RADTECH-PIXELFX-COMBAT-BAKER",
            "version": "1.0",
            "image": f"{pack_name}.png",
            "format": "RGBA8888",
            "size": {"w": atlas_w, "h": atlas_h},
            "scale": "1",
        },
    }
    out_json.write_text(json.dumps(atlas_meta, indent=2), encoding="utf-8")
    return out_png, out_json, (atlas_w, atlas_h)


def bake_batch(specs: list[tuple], pack_name: str, review_name: str, include_swatches: bool = False) -> list[dict]:
    palette = load_master_palette()
    mapper = build_color_mapper(palette)
    ramps = load_ramps()

    all_entries: list[dict] = []
    review_strips: list[tuple[str, list[Image.Image]]] = []
    records: list[dict] = []

    for fx_id, prefix, ramp_name, seed, fps, target_frames, strip_strobe, scale, extra_opts, th, tt in specs:
        opts = {"palette": ramps[ramp_name], **extra_opts}
        png_p, json_p, cmd_str = render_from_workbench(fx_id, prefix, seed, fps, opts)
        frames = quantize_and_extract_frames(png_p, json_p, prefix, target_frames, strip_strobe, scale, th, tt, mapper, ramp_name)
        all_entries.extend(frames)
        review_strips.append((f"{prefix} ({ramp_name})", [f["full_img"] for f in frames]))
        records.append(
            {
                "prefix": prefix,
                "fx_id": fx_id,
                "ramp": ramp_name,
                "seed": seed,
                "fps": fps,
                "frame_count": len(frames),
                "source_size": frames[0]["src_size"],
                "cmd": cmd_str,
            }
        )

    swatches = build_spark_swatches(ramps) if include_swatches else []
    all_entries.extend(swatches)

    out_png, _out_json, dims = pack_atlas(OUT_FX_DIR, pack_name, all_entries, max_w=1920)
    print(f"PACKED {out_png}: {dims[0]}x{dims[1]} px, {len(all_entries)} frames, {out_png.stat().st_size} bytes")

    REVIEW_DIR.mkdir(parents=True, exist_ok=True)
    max_cols = max(len(imgs) for _, imgs in review_strips)
    cell_w = min(148, max(max(im.width for _, imgs in review_strips for im in imgs), 48) + 8)
    cell_h = min(124, max(max(im.height for _, imgs in review_strips for im in imgs), 48) + 8)
    rev_w = max_cols * cell_w
    rev_h = len(review_strips) * cell_h + (64 if swatches else 8)
    rev = Image.new("RGBA", (rev_w, rev_h), (*hex_to_rgb("#10214E"), 255))
    for r_idx, (_label, imgs) in enumerate(review_strips):
        for c_idx, im in enumerate(imgs):
            ox = c_idx * cell_w + (cell_w - im.width) // 2
            oy = r_idx * cell_h + (cell_h - im.height) // 2
            rev.paste(im, (ox, oy), im)

    if swatches:
        sx = 16
        sy = len(review_strips) * cell_h + 16
        for sw_entry in swatches:
            if sw_entry["name"].startswith("spark-swatch-"):
                s_img = sw_entry["img"].resize(
                    (sw_entry["img"].width * 3, sw_entry["img"].height * 3), Image.Resampling.NEAREST
                )
                rev.paste(s_img, (sx, sy), s_img)
                sx += s_img.width + 16

    rev_2x = rev.resize((rev.width * 2, rev.height * 2), Image.Resampling.NEAREST)
    rev_path = REVIEW_DIR / review_name
    rev_2x.save(rev_path)
    print(f"REVIEW -> {rev_path}")
    print("RECORDS=" + json.dumps(records, indent=2))
    return records


def bake_m1_proof() -> None:
    specs = [
        ("impacts/hit-spark", "combat-hit-normal-m1", "CYAN", 101, 20, 8, False, 0.62, {"light": 0.65}, 0.0, 0.90),
        (
            "impacts/blunt-hit",
            "combat-hit-heavy-m1",
            "BLUE",
            202,
            20,
            8,
            False,
            0.68,
            {"warm": "#88C8FF", "dust": "#5FB5FF", "clod": "#1A4096", "light": 0.65},
            0.0,
            0.65,
        ),
        ("impacts/crit-hit", "combat-hit-crit-m1", "GOLD", 303, 20, 12, True, 0.58, {"light": 0.65}, 0.02, 0.85),
    ]
    bake_batch(specs, "pixelfx-combat-m1", "fx-m1-proof-review.png", include_swatches=True)


def bake_m3_skills() -> None:
    specs = [
        ("arcane/spell-charge", "combat-charge", "CYAN", 401, 18, 12, False, 0.56, {"light": 0.75}, 0.0, 1.0),
        ("fire/fireball", "skill-photon-travel", "CYAN", 402, 22, 12, False, 0.62, {"light": 0.9}, 0.0, 1.0),
        ("fire/fireball", "skill-fireball-gold", "GOLD", 412, 22, 12, False, 0.62, {"light": 0.9}, 0.0, 1.0),
        ("arcane/mana-burst", "skill-photon-impact", "CYAN", 403, 20, 12, True, 0.54, {"light": 0.70}, 0.04, 0.85),
        ("ice/frost-nova", "skill-resonance-wave", "BLUE", 404, 18, 12, False, 0.52, {"light": 0.75}, 0.06, 0.86),
        ("arcane/rune-circle", "skill-static-field", "PURPLE", 405, 15, 12, False, 0.62, {"light": 0.75}, 0.0, 1.0),
        ("scifi/force-field", "skill-shield-loop", "BLUE", 406, 15, 12, False, 0.52, {"light": 0.70}, 0.0, 1.0),
        ("impacts/shield-block", "skill-shield-hit", "CYAN", 407, 20, 10, False, 0.58, {"light": 0.70}, 0.0, 0.90),
        ("ice/ice-shatter", "skill-shield-break", "BLUE", 408, 18, 10, False, 0.52, {"light": 0.70}, 0.28, 0.84),
        ("scifi/hologram", "skill-pulse-scan", "CYAN", 409, 16, 12, False, 0.54, {"light": 0.75}, 0.0, 1.0),
        ("arcane/magic-circle-cast", "skill-xray-overdrive", "GOLD", 410, 18, 12, True, 0.52, {"light": 0.70}, 0.24, 0.88),
    ]
    bake_batch(specs, "pixelfx-combat-m3", "fx-m3-skills-review.png", include_swatches=False)


def bake_m456_world() -> None:
    specs = [
        ("spawn/spawn-portal", "monster-spawn", "PURPLE", 501, 18, 10, False, 0.50, {"light": 0.70}, 0.05, 0.82),
        ("spawn/poof", "monster-death-poof", "WHITE", 502, 20, 10, False, 0.58, {"light": 0.65}, 0.04, 0.85),
        ("ice/ice-shatter", "monster-death-shatter", "PURPLE", 503, 20, 10, False, 0.48, {"light": 0.65}, 0.28, 0.84),
        ("arcane/mana-burst", "monster-death-dissolve", "PURPLE", 504, 20, 10, True, 0.44, {"light": 0.65}, 0.12, 0.85),
        ("arcane/magic-circle-cast", "boss-phase", "PURPLE", 505, 18, 12, True, 0.56, {"light": 0.70}, 0.14, 0.86),
        ("ice/ice-shatter", "boss-shield-break", "GOLD", 506, 20, 12, False, 0.58, {"light": 0.70}, 0.25, 0.85),
        ("shadow/dark-explosion", "boss-death", "PURPLE", 507, 18, 12, True, 0.54, {"light": 0.70}, 0.05, 0.80),
        ("spawn/coin-drop", "loot-drop-common", "GOLD", 508, 18, 10, False, 0.58, {"light": 0.65}, 0.0, 0.75),
        ("pickups/loot-beam", "loot-drop-rare", "CYAN", 509, 15, 10, False, 0.54, {"light": 0.70}, 0.0, 1.0),
        ("pickups/collect-burst", "loot-pickup", "GOLD", 510, 20, 10, False, 0.54, {"light": 0.65}, 0.0, 0.85),
        ("holy/holy-pillar", "char-levelup", "GOLD", 511, 18, 12, True, 0.52, {"light": 0.70}, 0.12, 0.88),
    ]
    bake_batch(specs, "pixelfx-combat-m456", "fx-m456-world-review.png", include_swatches=False)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--batch", default="m1", choices=["m1", "m3", "m456"])
    args = parser.parse_args()
    if args.batch == "m1":
        bake_m1_proof()
    elif args.batch == "m3":
        bake_m3_skills()
    elif args.batch == "m456":
        bake_m456_world()


if __name__ == "__main__":
    main()
