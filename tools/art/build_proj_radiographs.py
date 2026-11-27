"""
Generates multi-layer 160x184 pixel-art simulated radiographs for all 5 Phase 2 projections:
- Chest Lateral Left (`chest-lat-*`)
- Hand PA Tabletop (`hand-pa-*`)
- Wrist PA Tabletop (`wrist-pa-*`)
- Knee AP Supine (`knee-ap-*`)
- C-Spine Lateral Erect (`cspine-lat-*`)
Strict calibrated monochrome-blue film contrast, crisp pathology/positioning artifact layers, $0 cost.
Outputs:
- public/assets/xray-proj-layers.{png,json}
- art/review/proj-radiographs-review.png
"""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(".")
OUT_PUB = ROOT / "public/assets"
OUT_REV = ROOT / "art/review"
OUT_PUB.mkdir(parents=True, exist_ok=True)
OUT_REV.mkdir(parents=True, exist_ok=True)

W, H = 160, 184

BONE_HI = (236, 244, 255, 240)
BONE_MID = (202, 218, 240, 225)
BONE_SOFT = (158, 178, 208, 195)
TISSUE = (96, 114, 144, 155)
AIR = (14, 22, 38, 235)
METAL = (255, 255, 255, 255)


def pack_atlas(items: dict[str, Image.Image], pad: int = 2) -> tuple[Image.Image, dict]:
    max_w = 1024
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

    atlas_h = max(64, y + row_h + pad)
    sheet = Image.new("RGBA", (max_w, atlas_h), (0, 0, 0, 0))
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
    return sheet, {"frames": frames, "meta": {"size": {"w": max_w, "h": atlas_h}}}


def blank() -> Image.Image:
    return Image.new("RGBA", (W, H), (0, 0, 0, 0))


def build_all_layers() -> dict[str, Image.Image]:
    layers: dict[str, Image.Image] = {}

    # --- 1. Chest Lateral Left ---
    cl_base = blank()
    d = ImageDraw.Draw(cl_base)
    d.polygon([(38, 18), (118, 18), (126, 170), (32, 170)], fill=TISSUE)
    d.polygon([(46, 30), (108, 32), (112, 148), (42, 152)], fill=AIR)  # Lateral aerated lung + retrosternal clear space
    d.ellipse([42, 76, 86, 138], fill=BONE_MID)  # Anterior cardiac shadow
    for sy in range(28, 150, 12):
        d.rectangle([94, sy, 108, sy + 8], fill=BONE_HI)  # Posterior thoracic bodies
        d.arc([44, sy, 108, sy + 18], start=170, end=350, fill=BONE_SOFT, width=2)
    d.pieslice([32, 134, 128, 194], start=180, end=360, fill=BONE_MID)
    layers["chest-lat-base"] = cl_base

    cl_arms = blank()
    ad = ImageDraw.Draw(cl_arms)
    ad.rectangle([50, 14, 70, 96], fill=(214, 226, 244, 185))  # Humeri superimposed over lung apices when not raised!
    ad.rectangle([72, 14, 88, 92], fill=(186, 202, 226, 155))
    layers["chest-lat-artifact"] = cl_arms

    # --- 2. Hand PA Tabletop ---
    hp_base = blank()
    hd = ImageDraw.Draw(hp_base)
    hd.polygon([(52, 122), (108, 122), (102, 174), (56, 174)], fill=TISSUE)
    fingers = [
        [(52, 132), (34, 102), (24, 82)],   # 1st thumb
        [(62, 126), (56, 78), (54, 40)],    # 2nd index
        [(76, 126), (76, 72), (76, 28)],    # 3rd middle (centered!)
        [(90, 126), (96, 78), (98, 38)],    # 4th ring
        [(102, 128), (116, 92), (122, 58)], # 5th pinky
    ]
    # Soft-tissue envelopes wrapping every digit & palm before bone rays
    for pts in fingers:
        hd.line(pts, fill=TISSUE, width=12)
        hd.ellipse([pts[-1][0] - 5, pts[-1][1] - 5, pts[-1][0] + 5, pts[-1][1] + 5], fill=TISSUE)
    hd.polygon([(46, 86), (112, 86), (106, 146), (52, 146)], fill=TISSUE)
    # Carpal block & distal radius/ulna
    hd.rectangle([58, 146, 74, 174], fill=BONE_MID)
    hd.rectangle([82, 148, 96, 174], fill=BONE_MID)
    hd.rounded_rectangle([54, 128, 104, 144], radius=4, fill=BONE_SOFT)
    for pts in fingers:
        hd.line(pts, fill=BONE_HI, width=5)
        for jx, jy in pts:
            hd.ellipse([jx - 3, jy - 3, jx + 3, jy + 3], fill=BONE_HI)
    layers["hand-pa-base"] = hp_base

    hp_art = blank()
    had = ImageDraw.Draw(hp_art)
    had.ellipse([86, 84, 102, 94], outline=METAL, width=3)  # Ring artifact
    layers["hand-pa-artifact"] = hp_art

    # --- 3. Wrist PA Tabletop ---
    wp_base = blank()
    wd = ImageDraw.Draw(wp_base)
    wd.polygon([(46, 20), (114, 20), (110, 174), (50, 174)], fill=TISSUE)
    wd.polygon([(56, 102), (80, 104), (78, 172), (56, 172)], fill=BONE_HI)   # Distal Radius + styloid flare
    wd.polygon([(86, 110), (102, 106), (102, 172), (86, 172)], fill=BONE_HI) # Distal Ulna + styloid
    # Anatomical Carpal rows (proximal: Scaphoid, Lunate, Triquetrum; distal: Trapezium, Trapezoid, Capitate, Hamate)
    for px0, py0, px1, py1 in [
        (56, 89, 68, 102), (69, 89, 81, 101), (82, 91, 95, 103),
        (56, 74, 67, 87), (68, 74, 79, 86), (80, 72, 91, 88), (92, 76, 103, 89),
    ]:
        wd.rounded_rectangle([px0, py0, px1, py1], radius=3, fill=BONE_MID, outline=BONE_HI)
    for mx in (58, 72, 86, 98):
        wd.polygon([(mx - 3, 28), (mx + 3, 28), (mx + 4, 70), (mx - 4, 70)], fill=BONE_HI)
    layers["wrist-pa-base"] = wp_base

    wp_art = blank()
    wad = ImageDraw.Draw(wp_art)
    wad.rectangle([50, 126, 110, 134], fill=METAL)  # Bracelet artifact
    layers["wrist-pa-artifact"] = wp_art

    # --- 4. Knee AP Supine ---
    ka_base = blank()
    kd = ImageDraw.Draw(ka_base)
    kd.rectangle([42, 14, 118, 174], fill=TISSUE)
    # Distal Femur + Condyles
    kd.polygon([(58, 14), (102, 14), (110, 74), (98, 86), (62, 86), (50, 74)], fill=BONE_HI)
    kd.ellipse([64, 48, 96, 82], fill=(246, 250, 255, 165), outline=BONE_HI)  # Patella faint shadow
    # Open Femorotibial Joint Space gap (y=87..93)
    # Tibial plateau & shaft
    kd.polygon([(52, 94), (108, 94), (96, 124), (94, 174), (66, 174), (64, 124)], fill=BONE_HI)
    # Fibular head laterally (0.5cm normal slight superimposition)
    kd.polygon([(102, 102), (114, 104), (112, 174), (102, 174)], fill=BONE_MID)
    layers["knee-ap-base"] = ka_base

    ka_art = blank()
    kad = ImageDraw.Draw(ka_art)
    kad.ellipse([106, 48, 118, 60], fill=METAL)  # Metal button/zipper
    layers["knee-ap-artifact"] = ka_art

    # --- 5. C-Spine Lateral Erect ---
    cs_base = blank()
    csd = ImageDraw.Draw(cs_base)
    csd.polygon([(38, 16), (116, 16), (126, 174), (32, 174)], fill=TISSUE)
    # Skull base & mandible contour top-left
    csd.polygon([(38, 18), (94, 18), (74, 52), (40, 48)], fill=BONE_MID)
    # Dark tracheal airway column
    csd.rectangle([46, 56, 58, 170], fill=AIR)
    # C1..C7 cervical bodies + spinous processes
    for idx in range(7):
        cy = 42 + idx * 17
        csd.rounded_rectangle([68, cy, 86, cy + 12], radius=2, fill=BONE_HI)
        csd.polygon([(86, cy + 3), (108 + (2 if idx == 6 else 0), cy + 7), (86, cy + 10)], fill=BONE_MID)
    layers["cspine-lat-base"] = cs_base

    cs_art = blank()
    csad = ImageDraw.Draw(cs_art)
    # Un-depressed shoulders obscuring C6-C7-T1 at bottom!
    csad.pieslice([30, 122, 130, 200], start=180, end=360, fill=(238, 245, 255, 232))
    csad.ellipse([44, 34, 52, 42], outline=METAL, width=2)  # Earring metal
    layers["cspine-lat-artifact"] = cs_art

    # --- 6. Skull Caldwell PA Axial (-15 deg Caudad) ---
    sc_base = blank()
    sd = ImageDraw.Draw(sc_base)
    sd.ellipse([28, 18, 132, 166], fill=TISSUE, outline=BONE_SOFT, width=2)  # Outer scalp & soft tissue
    sd.ellipse([34, 24, 126, 152], fill=BONE_MID, outline=BONE_HI, width=4)  # Calvarium cortical table
    sd.ellipse([40, 32, 120, 136], fill=(54, 70, 96, 185))  # Endocranial cavity
    # Frontal sinuses + Crista galli + Ethmoids
    sd.pieslice([62, 50, 98, 76], start=180, end=360, fill=AIR, outline=BONE_HI)
    sd.line([(80, 58), (80, 82)], fill=BONE_HI, width=2)  # Crista galli / nasal septum
    # Bilaterally symmetric orbits with petrous ridges cleanly projected into lower 1/3 (-15 deg Caudad!)
    sd.ellipse([46, 68, 74, 96], fill=(20, 32, 52, 235), outline=BONE_HI, width=2)
    sd.ellipse([86, 68, 114, 96], fill=(20, 32, 52, 235), outline=BONE_HI, width=2)
    sd.polygon([(46, 88), (74, 88), (74, 98), (46, 98)], fill=BONE_HI)  # Petrous ridge lower 1/3 L
    sd.polygon([(86, 88), (114, 88), (114, 98), (86, 98)], fill=BONE_HI)  # Petrous ridge lower 1/3 R
    # Maxilla & mandible lower arch
    sd.arc([48, 98, 112, 154], start=0, end=180, fill=BONE_HI, width=5)
    layers["skull-caldwell-base"] = sc_base

    sc_art = blank()
    sad = ImageDraw.Draw(sc_art)
    # Petrous ridges riding too high inside orbits (0 deg instead of -15 deg) + twin earrings
    sad.rectangle([47, 73, 73, 87], fill=(224, 235, 250, 210))
    sad.rectangle([87, 73, 113, 87], fill=(224, 235, 250, 210))
    sad.ellipse([30, 108, 39, 118], outline=METAL, width=2)
    sad.ellipse([121, 108, 130, 118], outline=METAL, width=2)
    layers["skull-caldwell-artifact"] = sc_art

    # --- 7. L-Spine AP Supine (CR @ Iliac Crest L4-L5) ---
    ls_base = blank()
    ld = ImageDraw.Draw(ls_base)
    ld.polygon([(34, 14), (126, 14), (132, 174), (28, 174)], fill=TISSUE)
    # Bilateral iliac wings + sacral ala cleanly framing L4-L5 crest line
    ld.pieslice([18, 110, 74, 178], start=210, end=360, fill=BONE_SOFT, outline=BONE_HI)
    ld.pieslice([86, 110, 142, 178], start=180, end=330, fill=BONE_SOFT, outline=BONE_HI)
    ld.polygon([(62, 138), (98, 138), (88, 172), (72, 172)], fill=BONE_MID, outline=BONE_HI)  # Sacrum
    # L1..L5 Lumbar Vertebral Bodies, symmetric pedicles & midline spinous processes
    for idx in range(5):
        vy = 20 + idx * 23
        ld.rounded_rectangle([62, vy, 98, vy + 18], radius=3, fill=BONE_HI, outline=BONE_MID)
        ld.ellipse([66, vy + 4, 72, vy + 11], fill=(120, 140, 172, 220), outline=BONE_HI)  # Pedicle R
        ld.ellipse([88, vy + 4, 94, vy + 11], fill=(120, 140, 172, 220), outline=BONE_HI)  # Pedicle L
        ld.rectangle([78, vy + 5, 82, vy + 14], fill=METAL)  # Midline spinous process
        ld.rectangle([48, vy + 6, 62, vy + 11], fill=BONE_SOFT)  # Transverse R
        ld.rectangle([98, vy + 6, 112, vy + 11], fill=BONE_SOFT)  # Transverse L
    layers["lspine-ap-base"] = ls_base

    ls_art = blank()
    lad = ImageDraw.Draw(ls_art)
    # Unremoved metallic belt buckle artifact across L4-L5!
    lad.rounded_rectangle([54, 110, 106, 132], radius=4, outline=METAL, width=4)
    lad.line([(80, 110), (80, 132)], fill=METAL, width=3)
    layers["lspine-ap-artifact"] = ls_art

    return layers


def main() -> None:
    layers = build_all_layers()
    sheet, meta = pack_atlas(layers)
    sheet.save(OUT_PUB / "xray-proj-layers.png", optimize=True)
    (OUT_PUB / "xray-proj-layers.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Build review sheet showing all 7 multi-projection clean radiographs side by side
    keys = (
        "chest-lat-base",
        "hand-pa-base",
        "wrist-pa-base",
        "knee-ap-base",
        "cspine-lat-base",
        "skull-caldwell-base",
        "lspine-ap-base",
    )
    review = Image.new("RGBA", (len(keys) * (W + 12) + 12, H + 24), (8, 12, 20, 255))
    for idx, k in enumerate(keys):
        bg = Image.new("RGBA", (W, H), (8, 12, 20, 255))
        bg.paste(layers[k], (0, 0), layers[k])
        review.paste(bg, (12 + idx * (W + 12), 12))
    review.save(OUT_REV / "proj-radiographs-review.png", optimize=True)
    print(f"Built xray-proj-layers ({len(layers)} frames) & review sheet cleanly.")


if __name__ == "__main__":
    main()
