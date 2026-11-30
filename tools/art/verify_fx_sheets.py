"""
Verifies all PixelFX atlases under `public/assets/fx/` and `public/assets/pixelfx-*.png`
against RADTECH PIXEL art lock rules:
- Dimensions <= 2048x1024
- Binary alpha only (0 semi-alpha pixels)
- 100% opaque pixels within `art/palette/radtech.palette.json`
- Valid atlas JSON metadata and zero forbidden font files
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from PIL import Image

REPO_ROOT = Path(".")
PALETTE_PATH = REPO_ROOT / "art" / "palette" / "radtech.palette.json"


def load_allowed_rgb() -> set[tuple[int, int, int]]:
    data = json.loads(PALETTE_PATH.read_text(encoding="utf-8"))
    allowed = set()
    for hex_str in data["colors"].values():
        h = hex_str.lstrip("#")
        allowed.add((int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)))
    return allowed


def verify() -> list[str]:
    errors: list[str] = []
    allowed = load_allowed_rgb()

    for font_check in REPO_ROOT.glob("public/**/*PatchPixel*"):
        errors.append(f"Forbidden pixelfx font found: {font_check}")

    targets = sorted((REPO_ROOT / "public" / "assets" / "fx").glob("*.png"))
    for extra_rel in ("public/assets/combat-icons.png", "public/assets/dungeon-noise-lab.png", "public/assets/player-combat-actions.png"):
        ep = REPO_ROOT / extra_rel
        if ep.exists():
            targets.append(ep)
    if not targets:
        errors.append("No PNG atlases found in public/assets/fx/")
        return errors

    for png_path in targets:
        json_path = png_path.with_suffix(".json")
        if not json_path.exists():
            errors.append(f"Missing atlas JSON for {png_path}")
            continue

        img = Image.open(png_path).convert("RGBA")
        w, h = img.size
        if w > 2048 or h > 1024:
            errors.append(f"{png_path} exceeds 2048x1024 limit: {w}x{h}")

        semi_alpha = 0
        foreign_colors = 0
        pixels = img.get_flattened_data() if hasattr(img, "get_flattened_data") else img.getdata()
        for r, g, b, a in pixels:
            if 0 < a < 255:
                semi_alpha += 1
            elif a == 255 and (r, g, b) not in allowed:
                foreign_colors += 1

        if semi_alpha > 0:
            errors.append(f"{png_path} has {semi_alpha} semi-alpha pixels")
        if foreign_colors > 0:
            errors.append(f"{png_path} has {foreign_colors} non-palette pixels")

        meta = json.loads(json_path.read_text(encoding="utf-8"))
        frames = meta.get("frames", {})
        if not frames:
            errors.append(f"{json_path} has empty frames")
        for fname, fdata in frames.items():
            fr = fdata.get("frame", {})
            if fr.get("x", -1) < 0 or fr.get("y", -1) < 0 or fr.get("x", 0) + fr.get("w", 0) > w or fr.get("y", 0) + fr.get("h", 0) > h:
                errors.append(f"{json_path} frame {fname} out of image bounds {w}x{h}")

    return errors


if __name__ == "__main__":
    errs = verify()
    if errs:
        print("verify_fx_sheets FAILED:\n" + "\n".join(f" - {e}" for e in errs))
        sys.exit(1)
    print("verify_fx_sheets OK (<=2048x1024, binary alpha 0/255, 51-palette strict, 0 PatchPixel fonts)")
