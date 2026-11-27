"""
Generates Phase 3 XRayRoom pixel art matching docs/reference/ref-xray.png and the
HospitalWorld anime-chibi style & master palette:
- xray-room-walls.png (640x360 clinical suite backdrop + control booth glass + safety poster)
- xray-equipment.{png,json} (ceiling rail tube, chest bucky, table, console, cart, plants, shelf)
- xray-actors-strip.png (48x64 spritesheet: blue-scrubs student frames + patient Somchai poses)
- xray-chest-layers.{png,json} (separated radiographic anatomy layers for live ExposureModel synthesis)
"""
from __future__ import annotations

import json
import random
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

from build_hospital_chars import (
    INK,
    PALETTE,
    STRIP_SRC,
    apply_clean_outline,
    chroma_key_magenta,
    downscale_crisp,
    hex_rgba,
    recolor_hair_sprite,
    scrubs_to_coat,
)

ROOT = Path(".")
OUT_PUB = ROOT / "public/assets"
OUT_REV = ROOT / "art/review"
OUT_PUB.mkdir(parents=True, exist_ok=True)
OUT_REV.mkdir(parents=True, exist_ok=True)

C = hex_rgba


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

    atlas_w = max_w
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


def build_room_backdrop() -> Image.Image:
    W, H = 640, 360
    bg = Image.new("RGBA", (W, H), C("wall_base"))
    d = ImageDraw.Draw(bg)

    # Upper wall clinical paneling & crown trim
    d.rectangle([0, 0, W, 214], fill=(210, 222, 240, 255))
    for px in range(0, W, 64):
        d.line([(px, 0), (px, 214)], fill=(186, 200, 224, 255), width=2)
        d.rectangle([px + 6, 48, px + 58, 180], outline=(192, 206, 228, 255), width=1)
    # Recessed back bay around Chest Bucky (x=250..495)
    d.rectangle([250, 20, 494, 214], fill=(196, 212, 234, 255), outline=C("wall_shade"), width=2)
    d.rectangle([262, 32, 482, 208], fill=(219, 230, 246, 255), outline=(170, 188, 214, 255))
    # Subtle clinical lighting glow behind patient exam bay
    d.rectangle([294, 48, 450, 206], fill=(230, 240, 252, 255))

    # Wainscoting base trim along bottom of wall (y=200..216)
    d.rectangle([0, 202, W, 216], fill=(154, 174, 204, 255))
    d.line([(0, 202), (W, 202)], fill=C("wall_hi"), width=2)
    d.line([(0, 215), (W, 215)], fill=INK, width=2)

    # Tiled clinical floor (y=216..360) with subtle perspective seams
    d.rectangle([0, 216, W, H], fill=(198, 214, 234, 255))
    for row_i, gy in enumerate(range(216, H, 18)):
        shade = 194 - row_i * 2
        d.rectangle([0, gy, W, gy + 17], fill=(shade, shade + 14, min(255, shade + 34), 255))
        d.line([(0, gy), (W, gy)], fill=(162, 180, 206, 255))
    for cx in range(0, W + 40, 32):
        slope = (cx - W // 2) * 0.16
        d.line([(cx, 216), (int(cx + slope), H)], fill=(166, 184, 210, 255))

    # Yellow painted Radiation Controlled Area floor perimeter box around exam table/stand
    d.polygon([(268, 232), (478, 232), (496, 294), (250, 294)], outline=C("trefoil_yellow"), width=3)
    d.line([(272, 234), (474, 234)], fill=(255, 236, 130, 255), width=1)

    # Left glass Control Booth window (x=6..148, y=54..176)
    d.rounded_rectangle([6, 54, 148, 176], radius=4, fill=C("ui_bg_mid"), outline=INK, width=2)
    # Booth interior dimly lit workstations + ceiling monitor silhouette
    d.rectangle([12, 60, 142, 170], fill=(42, 68, 114, 255))
    d.rectangle([12, 60, 142, 92], fill=(56, 86, 136, 255))
    d.rectangle([28, 116, 68, 144], fill=(24, 42, 78, 255), outline=(72, 136, 198, 255))
    d.rectangle([32, 120, 64, 140], fill=(70, 184, 238, 255))
    d.rectangle([86, 120, 124, 146], fill=(24, 42, 78, 255), outline=(72, 136, 198, 255))
    d.rectangle([90, 124, 120, 142], fill=(64, 162, 224, 255))
    d.rectangle([12, 146, 142, 170], fill=(68, 92, 128, 255))
    # Glass diagonal reflections
    d.polygon([(18, 60), (44, 60), (12, 112), (12, 86)], fill=(142, 214, 250, 70))
    d.polygon([(74, 60), (96, 60), (36, 170), (16, 170)], fill=(176, 232, 255, 55))
    d.line([(12, 174), (144, 174)], fill=C("wall_hi"), width=2)

    # RADIATION SAFETY wall poster (x=156..234, y=62..166) matching REF-XRAY
    d.rectangle([156, 62, 234, 166], fill=C("wall_hi"), outline=C("ink_soft"), width=2)
    d.rectangle([160, 66, 230, 88], fill=(224, 236, 250, 255))
    # Tiny crisp pixel trefoil icon on poster
    cx, cy = 195, 108
    d.ellipse([cx - 15, cy - 15, cx + 15, cy + 15], fill=C("trefoil_yellow"), outline=INK, width=2)
    for ang0, ang1 in [(-115, -65), (5, 55), (125, 175)]:
        d.pieslice([cx - 12, cy - 12, cx + 12, cy + 12], start=ang0, end=ang1, fill=C("ui_bg_dark"))
    d.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=C("trefoil_yellow"), outline=C("ui_bg_dark"))
    # Bullet rows (Justify / Optimize / Limit rendered cleanly via crisp bar/dot cues; live Phaser text can overlay)
    for by in [132, 143, 154]:
        d.rectangle([168, by, 171, by + 3], fill=C("scrub_base"))
        d.rectangle([176, by + 1, 218, by + 3], fill=(92, 114, 152, 255))

    # Wall mounted digital status panel beside patient booth
    d.rounded_rectangle([258, 104, 282, 146], radius=3, fill=(134, 154, 186, 255), outline=INK, width=2)
    d.rectangle([262, 110, 278, 126], fill=C("ui_bg_dark"))
    d.rectangle([264, 113, 276, 118], fill=C("glass_hi"))
    d.rectangle([266, 132, 274, 138], fill=C("ok_green"))

    # Overhead Ceiling Tube Track Rail (y=12..34, x=260..480)
    d.rectangle([256, 10, 488, 24], fill=(124, 144, 176, 255), outline=INK, width=2)
    d.rectangle([260, 14, 484, 19], fill=C("wall_hi"))
    d.line([(260, 28), (484, 28)], fill=(96, 118, 150, 255), width=2)

    return bg


def build_equipment_atlas() -> dict[str, Image.Image]:
    props: dict[str, Image.Image] = {}

    # 1. Overhead X-Ray Tube Head & Collimator Assembly (48x78)
    tube = Image.new("RGBA", (48, 78), (0, 0, 0, 0))
    td = ImageDraw.Draw(tube)
    # Trolley rail clamp
    td.rectangle([12, 2, 36, 12], fill=(116, 136, 168, 255), outline=INK, width=2)
    td.rectangle([19, 12, 29, 34], fill=(176, 194, 222, 255), outline=INK, width=2)
    td.rectangle([21, 14, 24, 32], fill=C("wall_hi"))
    # Cylindrical tube head
    td.rounded_rectangle([6, 32, 42, 54], radius=5, fill=(224, 234, 248, 255), outline=INK, width=2)
    td.rectangle([8, 35, 40, 41], fill=C("coat_hi"))
    td.rectangle([8, 47, 40, 52], fill=C("wall_shade"))
    td.ellipse([10, 38, 18, 46], fill=C("scrub_base"), outline=INK)
    # Collimator box + blade knobs + emission port
    td.rectangle([14, 54, 34, 70], fill=(82, 104, 142, 255), outline=INK, width=2)
    td.rectangle([17, 57, 31, 63], fill=C("ui_bg_dark"))
    td.rectangle([19, 59, 25, 61], fill=C("trefoil_yellow"))
    td.rectangle([18, 70, 30, 75], fill=(214, 232, 252, 255), outline=INK)
    props["tube-carriage"] = tube

    # 2. Upright Chest Bucky / Detector Stand (74x118)
    bucky = Image.new("RGBA", (74, 118), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bucky)
    # Upright pillar & base
    bd.rectangle([28, 6, 46, 110], fill=(166, 186, 214, 255), outline=INK, width=2)
    bd.rectangle([18, 104, 56, 115], fill=(118, 138, 168, 255), outline=INK, width=2)
    # Overhead chin rest / patient grip handles
    bd.rectangle([4, 28, 12, 54], fill=(118, 138, 168, 255), outline=INK)
    bd.rectangle([62, 28, 70, 54], fill=(118, 138, 168, 255), outline=INK)
    # Detector cassette frame (48x58 centered)
    bd.rounded_rectangle([12, 16, 62, 74], radius=4, fill=(228, 238, 250, 255), outline=INK, width=2)
    bd.rectangle([16, 20, 58, 70], fill=(182, 204, 232, 255), outline=C("ink_soft"))
    # Alignment crosshairs on Bucky surface
    bd.line([(37, 22), (37, 68)], fill=(124, 152, 192, 255), width=1)
    bd.line([(18, 45), (56, 45)], fill=(124, 152, 192, 255), width=1)
    props["chest-bucky"] = bucky

    # 3. Sleek Exam Table / Step Platform foreground/base (176x48) matching REF-XRAY silhouette cleanly
    tbl = Image.new("RGBA", (176, 48), (0, 0, 0, 0))
    tb = ImageDraw.Draw(tbl)
    # Pedestal & base plinth
    tb.rectangle([62, 18, 114, 38], fill=(154, 174, 204, 255), outline=INK, width=2)
    tb.rectangle([48, 36, 128, 44], fill=(104, 124, 156, 255), outline=INK, width=2)
    # Tabletop pad (sleek thin medical top)
    tb.polygon([(14, 4), (162, 4), (172, 15), (4, 15)], fill=C("coat_hi"), outline=INK, width=2)
    tb.rectangle([4, 15, 172, 22], fill=(176, 196, 226, 255), outline=INK, width=2)
    tb.rectangle([8, 6, 168, 11], fill=(238, 246, 255, 255))
    props["exam-platform"] = tbl

    # 4. Operator Control Console Desk (62x74)
    con = Image.new("RGBA", (62, 74), (0, 0, 0, 0))
    cd = ImageDraw.Draw(con)
    cd.rectangle([8, 28, 54, 68], fill=(184, 202, 228, 255), outline=INK, width=2)
    cd.rectangle([12, 34, 50, 64], fill=(152, 172, 202, 255))
    # Slanted display hood
    cd.polygon([(6, 12), (50, 6), (58, 28), (4, 32)], fill=(224, 235, 249, 255), outline=INK, width=2)
    # Glowing console monitor & control keys
    cd.polygon([(12, 15), (44, 11), (48, 24), (10, 26)], fill=C("ui_bg_dark"))
    cd.polygon([(14, 17), (42, 13), (44, 21), (13, 23)], fill=C("glass_base"))
    cd.rectangle([14, 27, 22, 30], fill=C("trefoil_yellow"))
    cd.rectangle([26, 27, 34, 30], fill=C("ok_green"))
    cd.rectangle([38, 27, 46, 30], fill=C("glass_hi"))
    props["control-console"] = con

    # 5. Left Mobile Cart + Hazard Triangle (50x50)
    cart = Image.new("RGBA", (50, 50), (0, 0, 0, 0))
    crd = ImageDraw.Draw(cart)
    crd.rectangle([6, 16, 44, 21], fill=(192, 208, 232, 255), outline=INK, width=2)
    crd.rectangle([8, 21, 12, 44], fill=(118, 138, 168, 255), outline=INK)
    crd.rectangle([38, 21, 42, 44], fill=(118, 138, 168, 255), outline=INK)
    crd.rectangle([10, 32, 40, 36], fill=(144, 164, 196, 255), outline=INK)
    crd.ellipse([7, 42, 13, 48], fill=INK)
    crd.ellipse([37, 42, 43, 48], fill=INK)
    # Amber radiation pyramid sign on top
    crd.polygon([(25, 2), (37, 17), (13, 17)], fill=C("trefoil_yellow"), outline=INK, width=2)
    crd.ellipse([22, 9, 28, 14], fill=C("ui_bg_dark"))
    props["hazard-cart"] = cart

    # 6. Lush Corner Potted Plant (38x54)
    pl = Image.new("RGBA", (38, 54), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pl)
    pd.polygon([(9, 32), (29, 32), (26, 51), (12, 51)], fill=C("hair_brown_base"), outline=INK, width=2)
    pd.rectangle([7, 29, 31, 34], fill=C("hair_brown_hi"), outline=INK, width=2)
    for lx, ly, rx, ry, col in [
        (19, 10, 11, 8, "foliage_mid"),
        (11, 18, 9, 7, "foliage_hi"),
        (27, 17, 9, 7, "foliage_mid"),
        (19, 21, 8, 6, "foliage_hi"),
    ]:
        pd.ellipse([lx - rx, ly - ry, lx + rx, ly + ry], fill=C(col), outline=INK)
    props["potted-plant"] = pl

    # 7. Right Wall Supply Cabinet (56x76)
    cab = Image.new("RGBA", (56, 76), (0, 0, 0, 0))
    cbd = ImageDraw.Draw(cab)
    cbd.rectangle([4, 8, 52, 72], fill=(170, 190, 218, 255), outline=INK, width=2)
    cbd.rectangle([8, 12, 48, 36], fill=(134, 154, 188, 255), outline=C("ink_soft"))
    # Supply folders & lead apron/marker rack
    cbd.rectangle([12, 16, 20, 34], fill=C("scrub_base"), outline=INK)
    cbd.rectangle([22, 18, 30, 34], fill=C("trefoil_yellow"), outline=INK)
    cbd.rectangle([32, 15, 42, 34], fill=C("wall_hi"), outline=INK)
    cbd.rectangle([8, 42, 48, 68], fill=(198, 214, 236, 255), outline=C("ink_soft"))
    cbd.line([(28, 42), (28, 68)], fill=C("ink_soft"), width=2)
    props["shelf-right"] = cab

    return props


def build_xray_actors_sheet() -> Image.Image:
    """
    48x64 strip (8 frames horizontally: 384x64):
    - Frame 0: Blue-scrubs Student idle right-facing (at control console)
    - Frame 1: Blue-scrubs Student operating console (right arm raised forward)
    - Frame 2: Blue-scrubs Student front facing
    - Frame 3: Blue-scrubs Student facing back/patient
    - Frame 4: Patient Somchai standing neutral front WITH metallic necklace
    - Frame 5: Patient Somchai standing front WITHOUT metallic necklace
    - Frame 6: Patient Somchai Chest PA Erect (back view facing chest bucky, hands-on-hips, shoulders forward!)
    - Frame 7: Patient Somchai rotated posture cue (showing shoulder turn error)
    """
    W, H = 48, 64
    sheet = Image.new("RGBA", (W * 8, H), (0, 0, 0, 0))

    raw_strip = chroma_key_magenta(Image.open(STRIP_SRC))
    sw, sh = raw_strip.size
    cw = sw // 4
    s_down = apply_clean_outline(downscale_crisp(raw_strip.crop((0, 0, cw, sh)), W, H, 2, 28))
    s_up = apply_clean_outline(downscale_crisp(raw_strip.crop((cw, 0, 2 * cw, sh)), W, H, 2, 28))
    s_right = apply_clean_outline(downscale_crisp(raw_strip.crop((2 * cw, 0, 3 * cw, sh)), W, H, 2, 28))

    # Frame 1: Student right-facing operating console (extend forearm cleanly right)
    f0 = s_right
    f1 = s_right.copy()
    f1d = ImageDraw.Draw(f1)
    f1d.rectangle([28, 39, 36, 44], fill=C("scrub_base"), outline=INK)
    f1d.rectangle([34, 38, 39, 43], fill=C("skin_base"), outline=INK)
    f2 = s_down
    f3 = s_up

    # Clean patient Somchai transform: recolor scrubs (blue) & collar neatly into pale patient gown without wing artifacts
    def make_patient(src: Image.Image) -> Image.Image:
        spr = recolor_hair_sprite(src, "#8F6149", "#5C392B", "#3B221B")
        arr = np.array(spr.convert("RGBA"), dtype=np.uint8)
        h, w, _ = arr.shape
        yy, xx = np.indices((h, w))
        r, g, b, a = arr[:, :, 0].astype(int), arr[:, :, 1].astype(int), arr[:, :, 2].astype(int), arr[:, :, 3]
        # Replace student blue scrubs & bright white coat shoulders on torso (y >= 31, y <= 52) with clean hospital gown colors
        is_torso = (a > 0) & (yy >= 31) & (yy <= 52) & (yy < 50)
        c_hi, c_mid, c_sh = C("gown_hi")[:3], C("gown_base")[:3], C("gown_shade")[:3]
        for py in range(31, 53):
            for px in range(w):
                if a[py, px] == 0:
                    continue
                rr, gg, bb = int(arr[py, px, 0]), int(arr[py, px, 1]), int(arr[py, px, 2])
                # Skip deep outline pixels and face/skin pixels
                if max(rr, gg, bb) < 70:
                    continue
                is_skin = rr > 195 and gg > 140 and bb > 120 and (rr - bb) > 18
                if is_skin and py <= 35:
                    continue
                if py <= 51 and (bb >= rr - 8 or (rr > 210 and gg > 210 and bb > 210)):
                    lum = (rr + gg + bb) / 3.0
                    arr[py, px, :3] = c_hi if lum > 170 else (c_mid if lum > 110 else c_sh)
        return apply_clean_outline(Image.fromarray(arr, "RGBA"))

    p_front_clean = make_patient(s_down)
    p_back = make_patient(s_up)

    # Frame 4: Somchai with bright gold/silver metallic necklace right on upper sternum/neck (y=32..39)
    p_necklace = p_front_clean.copy()
    nd = ImageDraw.Draw(p_necklace)
    nd.arc([17, 29, 31, 38], start=12, end=168, fill=C("trefoil_yellow"), width=2)
    nd.rectangle([22, 36, 26, 40], fill=C("wall_hi"), outline=INK)

    # Frame 6: Chest PA erect (back view facing chest bucky, elbows out hands at hips!)
    p_pa = p_back.copy()
    pad = ImageDraw.Draw(p_pa)
    pad.rectangle([10, 38, 15, 47], fill=C("gown_base"), outline=INK)
    pad.rectangle([33, 38, 38, 47], fill=C("gown_base"), outline=INK)
    pad.rectangle([14, 45, 17, 48], fill=C("skin_base"))
    pad.rectangle([31, 45, 34, 48], fill=C("skin_base"))

    # Frame 7: Rotated torso posture (asymmetric oblique width)
    p_rot = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    skewed = p_pa.crop((8, 6, 40, 62)).resize((26, 56), Image.Resampling.NEAREST)
    p_rot.paste(skewed, (11, 6))
    p_rot = apply_clean_outline(p_rot)

    frames = [f0, f1, f2, f3, p_necklace, p_front_clean, p_pa, p_rot]
    for idx, fr in enumerate(frames):
        sheet.paste(fr, (idx * W, 0))
    return sheet


def build_chest_radiograph_layers() -> dict[str, Image.Image]:
    """
    Creates separated 160x184 Chest PA radiograph layers composited dynamically in Phaser
    from ExposureModel physics (DI brightness, kVp bone contrast, SID cardiac magnification,
    inspiration rib count, rotation clavicle skew, scapula clearance, metallic necklace, and noise).
    """
    W, H = 160, 184
    layers: dict[str, Image.Image] = {}

    # 1. Calibrated dark radiographic film background & subtle border
    bg = Image.new("RGBA", (W, H), (8, 12, 20, 255))
    bgd = ImageDraw.Draw(bg)
    bgd.rectangle([2, 2, W - 3, H - 3], outline=(24, 38, 64, 255))
    layers["film-bg"] = bg

    # 2. Soft tissue silhouette & diaphragmatic domes
    soft = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(soft)
    # Shoulder & lateral thoracic contour (greyish soft-tissue attenuation)
    sd.polygon([(38, 18), (122, 18), (144, 52), (138, 174), (22, 174), (16, 52)], fill=(96, 114, 144, 150))
    sd.rectangle([58, 4, 102, 24], fill=(104, 122, 152, 160))
    # Subdiaphragmatic abdominal soft-tissue density (bright white-blue dome at bottom)
    sd.pieslice([18, 124, 90, 204], start=180, end=360, fill=(212, 224, 244, 225))
    sd.pieslice([70, 130, 142, 210], start=180, end=360, fill=(208, 220, 240, 220))
    sd.rectangle([20, 160, 140, 176], fill=(206, 218, 238, 220))
    layers["soft-tissue"] = soft

    # 3. Radiographic aerated lung fields with crisp lung apices and sharp costophrenic angles!
    lungs = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lungs)
    # Right lung (viewer left) & Left lung (viewer right) reaching clean sharp costophrenic recesses
    ld.polygon([(46, 28), (68, 30), (70, 134), (20, 156), (22, 68), (32, 38)], fill=(14, 22, 38, 232))
    ld.polygon([(92, 30), (114, 28), (128, 38), (138, 68), (140, 156), (90, 134)], fill=(14, 22, 38, 232))
    # Subtle linear pulmonary vascular markings from hila
    for x0, dx in [(68, -1), (92, 1)]:
        for dy in range(-32, 48, 12):
            ld.line([(x0, 74), (x0 + dx * 32, 74 + dy)], fill=(78, 98, 128, 90), width=2)
            ld.line([(x0 + dx * 20, 74 + dy // 2), (x0 + dx * 48, 74 + dy + 12)], fill=(64, 82, 110, 70), width=1)
    layers["lungs"] = lungs

    # 4. Mediastinum, trachea air column, aortic knob, and cardiac shadow (scalable by SID!)
    med = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    md = ImageDraw.Draw(med)
    # Upper mediastinum & thoracic spine core
    md.rectangle([66, 14, 94, 168], fill=(214, 226, 244, 235))
    # Trachea translucent dark airway + carina bifurcation
    md.rectangle([76, 14, 84, 62], fill=(82, 102, 132, 190))
    md.line([(79, 60), (66, 72)], fill=(82, 102, 132, 180), width=3)
    md.line([(81, 60), (94, 72)], fill=(82, 102, 132, 180), width=3)
    # Heart shadow leaning toward left hemithorax (viewer right)
    md.ellipse([58, 78, 112, 144], fill=(224, 234, 248, 240))
    md.ellipse([64, 84, 106, 138], fill=(238, 244, 252, 240))
    # Spinous process notches along midline
    for sy in range(20, 152, 12):
        md.rectangle([78, sy, 82, sy + 6], fill=(246, 250, 255, 245))
    layers["mediastinum"] = med

    # 5. Upper posterior ribs 1..8 (visible even in shallow breath)
    ribs_up = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rud = ImageDraw.Draw(ribs_up)
    for i in range(8):
        y0 = 28 + i * 12
        # Curve horizontally/gently down laterally (posterior ribs)
        rud.arc([24, y0 - 4, 76, y0 + 20], start=170, end=275, fill=(214, 226, 244, 175), width=3)
        rud.arc([84, y0 - 4, 136, y0 + 20], start=265, end=10, fill=(214, 226, 244, 175), width=3)
        # Faint anterior oblique crossing ribs
        rud.line([(36, y0 + 16), (68, y0 + 28)], fill=(176, 192, 218, 95), width=2)
        rud.line([(124, y0 + 16), (92, y0 + 28)], fill=(176, 192, 218, 95), width=2)
    layers["ribs-upper"] = ribs_up

    # 6. Lower posterior ribs 9..11 (shown clearly when full 2nd inspiration achieves >=10 ribs!)
    ribs_lo = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rld = ImageDraw.Draw(ribs_lo)
    for i in range(8, 11):
        y0 = 28 + i * 12
        rld.arc([24, y0 - 4, 76, y0 + 18], start=175, end=275, fill=(210, 222, 240, 165), width=3)
        rld.arc([84, y0 - 4, 136, y0 + 18], start=265, end=5, fill=(210, 222, 240, 165), width=3)
    layers["ribs-lower"] = ribs_lo

    # 7. Symmetric Clavicle bar overlay (shiftable left/right when torso rotated)
    clav = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    cd = ImageDraw.Draw(clav)
    cd.line([(24, 34), (70, 42)], fill=(238, 244, 255, 225), width=4)
    cd.line([(136, 34), (90, 42)], fill=(238, 244, 255, 225), width=4)
    cd.ellipse([67, 39, 73, 45], fill=(248, 252, 255, 240))
    cd.ellipse([87, 39, 93, 45], fill=(248, 252, 255, 240))
    layers["clavicles"] = clav

    # 8. Unrolled Scapulae overlap (triangular bone density protruding into lateral lung fields)
    scap = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    scd = ImageDraw.Draw(scap)
    scd.polygon([(30, 46), (56, 56), (44, 98)], fill=(198, 212, 232, 160))
    scd.polygon([(130, 46), (104, 56), (116, 98)], fill=(198, 212, 232, 160))
    layers["scapulae-over"] = scap

    # 9. Metallic necklace radiopaque artifact (pure bright white metal!)
    neck = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    nkd = ImageDraw.Draw(neck)
    nkd.arc([58, 12, 102, 54], start=15, end=165, fill=(255, 255, 255, 255), width=3)
    nkd.rectangle([76, 52, 84, 62], fill=(255, 255, 255, 255))
    layers["necklace-artifact"] = neck

    # 10. Quantum noise grain overlay
    rng = random.Random(42)
    noise = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    npx = noise.load()
    for ny in range(0, H, 2):
        for nx in range(0, W, 2):
            v = rng.randint(150, 255)
            a = rng.randint(35, 110)
            for dy in range(2):
                for dx in range(2):
                    npx[nx + dx, ny + dy] = (v, v, min(255, v + 8), a)
    layers["noise-grain"] = noise

    return layers


def build_xray_review() -> None:
    room = build_room_backdrop()
    eq_items = build_equipment_atlas()
    actors = build_xray_actors_sheet()
    chest_layers = build_chest_radiograph_layers()

    eq_sheet, eq_json = pack_atlas(eq_items)
    chest_sheet, chest_json = pack_atlas(chest_layers)

    room.save(OUT_PUB / "xray-room-walls.png", optimize=True)
    eq_sheet.save(OUT_PUB / "xray-equipment.png", optimize=True)
    (OUT_PUB / "xray-equipment.json").write_text(json.dumps(eq_json, indent=2), encoding="utf-8")
    actors.save(OUT_PUB / "xray-actors-strip.png", optimize=True)
    chest_sheet.save(OUT_PUB / "xray-chest-layers.png", optimize=True)
    (OUT_PUB / "xray-chest-layers.json").write_text(json.dumps(chest_json, indent=2), encoding="utf-8")

    # Compose mock composite + actor strip + radiograph review sheet at 2x
    comp = room.copy()
    comp.paste(eq_items["hazard-cart"], (68, 224), eq_items["hazard-cart"])
    comp.paste(eq_items["potted-plant"], (8, 240), eq_items["potted-plant"])
    comp.paste(eq_items["control-console"], (186, 178), eq_items["control-console"])
    comp.paste(eq_items["shelf-right"], (524, 152), eq_items["shelf-right"])
    comp.paste(eq_items["chest-bucky"], (338, 128), eq_items["chest-bucky"])
    comp.paste(eq_items["exam-platform"], (286, 208), eq_items["exam-platform"])
    comp.paste(eq_items["tube-carriage"], (350, 12), eq_items["tube-carriage"])

    # Paste Student (at console) & Patient (at upright stand)
    comp.paste(actors.crop((0, 0, 48, 64)), (144, 174), actors.crop((0, 0, 48, 64)))
    comp.paste(actors.crop((6 * 48, 0, 7 * 48, 64)), (351, 148), actors.crop((6 * 48, 0, 7 * 48, 64)))

    # Composite sample ideal Chest PA radiograph next to scene
    rad = chest_layers["film-bg"].copy()
    for lname in ["soft-tissue", "lungs", "mediastinum", "ribs-upper", "ribs-lower", "clavicles"]:
        rad.paste(chest_layers[lname], (0, 0), chest_layers[lname])

    review = Image.new("RGBA", (860, 460), (14, 22, 46, 255))
    review.paste(comp, (16, 16))
    review.paste(rad, (676, 16))
    review.paste(actors.resize((384, 64), Image.Resampling.NEAREST), (16, 384), actors.resize((384, 64), Image.Resampling.NEAREST))
    review.save(OUT_REV / "xray-review.png", optimize=True)
    print("Built xray-room-walls, xray-equipment.{png,json}, xray-actors-strip, and xray-chest-layers.{png,json} cleanly.")


if __name__ == "__main__":
    build_xray_review()
