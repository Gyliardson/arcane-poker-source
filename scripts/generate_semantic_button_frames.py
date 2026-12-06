"""Generate semantic Emerald and Crimson 9-slice button PNG frames from the canonical Gold matrix.

Directly reuses ``make_chamfered_frame``, ``hex_rgba``, and ``write_png`` from
``scripts/generate_pixel_assets.py`` so Emerald and Crimson inherit the exact 48x48
chamfered geometry (chamfer=4, slice=7, double_bevel=False), bevel thickness, groove,
translucent inner filigree, and corner specular studs of ``frame-btn-gold.png`` while
keeping the 145-PNG inventory under ``frontend/src/assets/pixel/`` untouched.
"""

from __future__ import annotations

from pathlib import Path
import sys

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from generate_pixel_assets import hex_rgba, make_chamfered_frame, write_png

REPO_ROOT = SCRIPTS_DIR.parent
OUT_DIR = REPO_ROOT / "frontend" / "src" / "assets" / "frames"


def gen_semantic_button_frames() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Emerald — sibling matrix to frame-btn-gold.png (48x48, chamfer 4, slice 7 -> CSS 7px 1:1)
    btn_emerald = make_chamfered_frame(
        size=48,
        chamfer=4,
        outer_shadow=hex_rgba("#051912", 255),
        rim_bright=hex_rgba("#c6fae2", 255),
        rim_mid=hex_rgba("#46a882", 255),
        rim_dark=hex_rgba("#17523c", 255),
        inner_line=hex_rgba("#86e8be", 190),
        fill_top=hex_rgba("#278562", 255),
        fill_bot=hex_rgba("#134a36", 255),
        corner_accent=hex_rgba("#e2fff1", 255),
        double_bevel=False,
    )
    write_png(OUT_DIR / "frame-btn-emerald.png", btn_emerald)

    btn_emerald_hover = make_chamfered_frame(
        size=48,
        chamfer=4,
        outer_shadow=hex_rgba("#051912", 255),
        rim_bright=hex_rgba("#e2fff1", 255),
        rim_mid=hex_rgba("#5bc29a", 255),
        rim_dark=hex_rgba("#1f664b", 255),
        inner_line=hex_rgba("#a8f7d4", 225),
        fill_top=hex_rgba("#319c74", 255),
        fill_bot=hex_rgba("#1a5c44", 255),
        corner_accent=hex_rgba("#e2fff1", 255),
        double_bevel=False,
    )
    write_png(OUT_DIR / "frame-btn-emerald-hover.png", btn_emerald_hover)

    # 2. Crimson — sibling matrix to frame-btn-gold.png (48x48, chamfer 4, slice 7 -> CSS 7px 1:1)
    btn_crimson = make_chamfered_frame(
        size=48,
        chamfer=4,
        outer_shadow=hex_rgba("#1c050a", 255),
        rim_bright=hex_rgba("#ffd4d0", 255),
        rim_mid=hex_rgba("#c95462", 255),
        rim_dark=hex_rgba("#6b1a28", 255),
        inner_line=hex_rgba("#f59ea6", 190),
        fill_top=hex_rgba("#a62b3f", 255),
        fill_bot=hex_rgba("#5e1322", 255),
        corner_accent=hex_rgba("#ffe6e2", 255),
        double_bevel=False,
    )
    write_png(OUT_DIR / "frame-btn-crimson.png", btn_crimson)

    btn_crimson_hover = make_chamfered_frame(
        size=48,
        chamfer=4,
        outer_shadow=hex_rgba("#1c050a", 255),
        rim_bright=hex_rgba("#ffebe8", 255),
        rim_mid=hex_rgba("#de6876", 255),
        rim_dark=hex_rgba("#802232", 255),
        inner_line=hex_rgba("#ffbfc6", 225),
        fill_top=hex_rgba("#bf364c", 255),
        fill_bot=hex_rgba("#731a2c", 255),
        corner_accent=hex_rgba("#ffe6e2", 255),
        double_bevel=False,
    )
    write_png(OUT_DIR / "frame-btn-crimson-hover.png", btn_crimson_hover)


if __name__ == "__main__":
    gen_semantic_button_frames()
    for p in sorted(OUT_DIR.glob("frame-btn-*.png")):
        print(f"Wrote {p.name} ({p.stat().st_size} bytes)")
