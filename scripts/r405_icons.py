#!/usr/bin/env python3
"""part23 Stage D §7.2 — regenerate the desktop/installer icon assets from
the authoritative Mineral identity (upload/Design System.svg).

The mark geometry is the canvas bowtie, extracted VERBATIM from the SVG
source path (M48.64 1222.56L44.48 1218.92H52.8Z / M48.64 1222.56L44.48
1226.2H52.8Z — apex-joined triangles, glyph 8.32 x 7.28, apex dead center,
stroke 0.832 = 10% of glyph width, round caps/joins), normalized to the
icon master: glyph 616 wide × 539 tall centered on the cool mineral tile
#F4F7F8 with the hairline ink edge, painted in the authoritative deep teal
#076F73. The old green growth-arrow mark (the theme/logo mismatch the r402
baseline named RC-5) is retired.

Outputs (both carriers keep their recorded paths — no config churn):
  packaging/windows/assets/pharmaml.ico   layers 16/24/32/48/64/128/256
  packaging/windows/assets/logo_1024.png  the master raster
"""
from PIL import Image, ImageDraw
from pathlib import Path

TEAL = (7, 111, 115, 255)        # #076F73 — the canvas action teal
TILE = (244, 247, 248, 255)      # #F4F7F8 — the canvas cool surface
INK = (20, 35, 44, 255)          # #14232C — the canvas ink (tile edge)

MASTER = 1024
TILE_RADIUS = 164                # ≈16% — the modern app-tile read
GLYPH_W = 616                    # 16 units on the 24-grid
GLYPH_H = 539                    # 14 units (the verbatim 8.32:7.28 ratio)
STROKE = round(GLYPH_W * 0.10)   # the source's own 10%-of-glyph-width stroke

ASSETS = Path("/home/z/my-project/pharma-ml-toolkit/packaging/windows/assets")


def build_master() -> Image.Image:
    im = Image.new("RGBA", (MASTER, MASTER), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # the flat mineral tile with a hairline ink edge (1 px rule at every size)
    d.rounded_rectangle(
        (0, 0, MASTER - 1, MASTER - 1), radius=TILE_RADIUS, fill=TILE,
        outline=INK, width=4,
    )
    # the verbatim bowtie: apex at the glyph's center, bases top and bottom
    cx = MASTER // 2
    cy = MASTER // 2
    x0 = cx - GLYPH_W // 2             # 204
    x1 = cx + GLYPH_W // 2             # 820
    y_top = cy - GLYPH_H // 2          # 242
    y_bot = cy + GLYPH_H // 2          # 782
    r = STROKE // 2
    for tri in (
        ((cx, cy), (x0, y_top), (x1, y_top)),   # top triangle (apex-joined)
        ((cx, cy), (x0, y_bot), (x1, y_bot)),   # bottom triangle
    ):
        pts = list(tri) + [tri[0]]  # close the triangle
        d.line(pts, fill=TEAL, width=STROKE, joint="curve")
        for (vx, vy) in tri:       # round caps at every vertex
            d.ellipse((vx - r, vy - r, vx + r, vy + r), fill=TEAL)
    return im


def main() -> None:
    ASSETS.mkdir(parents=True, exist_ok=True)
    master = build_master()
    master.save(ASSETS / "logo_1024.png")
    sizes = [16, 24, 32, 48, 64, 128, 256]
    ico_src = master.resize((256, 256), Image.LANCZOS)
    ico_src.save(
        ASSETS / "pharmaml.ico",
        format="ICO",
        sizes=[(s, s) for s in sizes],
    )
    # verify: re-read the layer table
    chk = Image.open(ASSETS / "pharmaml.ico")
    got = sorted(chk.info.get("sizes", []))
    print("ICO layers:", got)
    assert got == sorted({(s, s) for s in sizes}), "ICO layer table mismatch"
    # verify the geometry: the apex pixel (dead center) is teal; the tile
    # corner outside the rounded rect is transparent
    assert master.getpixel((MASTER // 2, MASTER // 2)) == TEAL, "apex not teal"
    assert master.getpixel((2, 2))[3] == 0, "corner not transparent"
    assert master.getpixel((512, 60)) == TILE, "tile fill not mineral"
    print("master:", master.size, "apex px:", master.getpixel((512, 512)))
    print("ICON-REGEN-DONE")


if __name__ == "__main__":
    main()
