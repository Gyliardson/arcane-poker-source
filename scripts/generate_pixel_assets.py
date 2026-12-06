"""Arcane Poker — Original Pixel-Art Asset Generator ("Pixel Arcano Clean" v0.3.1).

Generates deterministic, palette-unified, crisp pixel-art sprites, seamless
material textures, 9-slice beveled metallic frames, playing card faces/backs,
all 12 arcane power medallions (48x48, 32x32 compact, 16x16 mini-sigils),
5 archetype heraldic shields (56x64 and 42x48), exact-grid HUD sprites & micro-icons,
and the refined Sanctuary Between Acts pixel-art vignette directly into
frontend/src/assets/pixel/.

Requires only Python stdlib + numpy (zero external image APIs or runtime deps).
"""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path
from typing import Callable, Tuple

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "frontend" / "src" / "assets" / "pixel"

RGBA = Tuple[int, int, int, int]


# =============================================================================
# Core PNG Writer, Reader & Pixel Drawing Primitives
# =============================================================================


def write_png(path: Path, img: np.ndarray) -> None:
    """Write an HxWx4 uint8 RGBA numpy array as a lossless PNG file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    h, w, c = img.shape
    assert c == 4 and img.dtype == np.uint8

    raw = b"".join(b"\x00" + img[y].tobytes() for y in range(h))
    compressed = zlib.compress(raw, level=9)

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", compressed)
        + chunk(b"IEND", b"")
    )
    path.write_bytes(png)


def read_png(path: Path) -> np.ndarray:
    """Read an RGBA PNG file into an HxWx4 uint8 numpy array."""
    data = path.read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    pos = 8
    w = h = 0
    idat = bytearray()
    while pos < len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        tag = data[pos + 4 : pos + 8]
        payload = data[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if tag == b"IHDR":
            w, h = struct.unpack(">II", payload[:8])
        elif tag == b"IDAT":
            idat.extend(payload)
    raw = zlib.decompress(bytes(idat))
    stride = 1 + w * 4
    arr = np.zeros((h, w, 4), dtype=np.uint8)
    for y in range(h):
        row = raw[y * stride + 1 : (y + 1) * stride]
        arr[y] = np.frombuffer(row, dtype=np.uint8).reshape((w, 4))
    return arr


def hex_rgba(h: str, a: int = 255) -> RGBA:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def make_canvas(w: int, h: int, fill: RGBA = (0, 0, 0, 0)) -> np.ndarray:
    img = np.zeros((h, w, 4), dtype=np.uint8)
    img[:, :] = fill
    return img


def blend_px(img: np.ndarray, x: int, y: int, col: RGBA) -> None:
    h, w, _ = img.shape
    if x < 0 or y < 0 or x >= w or y >= h:
        return
    sr, sg, sb, sa = col
    if sa == 0:
        return
    if sa == 255 or img[y, x, 3] == 0:
        img[y, x] = (sr, sg, sb, sa)
        return
    a = sa / 255.0
    da = img[y, x, 3] / 255.0
    out_a = a + da * (1.0 - a)
    if out_a <= 0:
        return
    dr, dg, db = int(img[y, x, 0]), int(img[y, x, 1]), int(img[y, x, 2])
    img[y, x, 0] = int(min(255, (sr * a + dr * da * (1.0 - a)) / out_a))
    img[y, x, 1] = int(min(255, (sg * a + dg * da * (1.0 - a)) / out_a))
    img[y, x, 2] = int(min(255, (sb * a + db * da * (1.0 - a)) / out_a))
    img[y, x, 3] = int(min(255, out_a * 255.0))


def set_px(img: np.ndarray, x: int, y: int, col: RGBA) -> None:
    h, w, _ = img.shape
    if 0 <= x < w and 0 <= y < h:
        img[y, x] = col


def fill_rect(img: np.ndarray, x0: int, y0: int, w: int, h: int, col: RGBA) -> None:
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            blend_px(img, x, y, col)


def draw_line(
    img: np.ndarray, x0: int, y0: int, x1: int, y1: int, col: RGBA, thickness: int = 1
) -> None:
    dx = abs(x1 - x0)
    dy = abs(y1 - y0)
    sx = 1 if x0 < x1 else -1
    sy = 1 if y0 < y1 else -1
    err = dx - dy
    while True:
        if thickness == 1:
            blend_px(img, x0, y0, col)
        else:
            r = thickness // 2
            for oy in range(-r, r + 1):
                for ox in range(-r, r + 1):
                    if ox * ox + oy * oy <= r * r + 1:
                        blend_px(img, x0 + ox, y0 + oy, col)
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 > -dy:
            err -= dy
            x0 += sx
        if e2 < dx:
            err += dx
            y0 += sy


def draw_circle(
    img: np.ndarray,
    cx: float,
    cy: float,
    r: float,
    fill: RGBA | None = None,
    stroke: RGBA | None = None,
    stroke_w: float = 1.0,
) -> None:
    h, w, _ = img.shape
    x0 = max(0, int(cx - r - stroke_w - 2))
    x1 = min(w - 1, int(cx + r + stroke_w + 2))
    y0 = max(0, int(cy - r - stroke_w - 2))
    y1 = min(h - 1, int(cy + r + stroke_w + 2))
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            if stroke is not None and abs(d - r) <= stroke_w * 0.55:
                blend_px(img, x, y, stroke)
            elif fill is not None and d <= r:
                blend_px(img, x, y, fill)


def draw_ellipse(
    img: np.ndarray,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    fill: RGBA | None = None,
    stroke: RGBA | None = None,
) -> None:
    h, w, _ = img.shape
    x0 = max(0, int(cx - rx - 2))
    x1 = min(w - 1, int(cx + rx + 2))
    y0 = max(0, int(cy - ry - 2))
    y1 = min(h - 1, int(cy + ry + 2))
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            nx = (x + 0.5 - cx) / max(rx, 0.1)
            ny = (y + 0.5 - cy) / max(ry, 0.1)
            d = math.hypot(nx, ny)
            if stroke is not None and 0.85 <= d <= 1.08:
                blend_px(img, x, y, stroke)
            elif fill is not None and d <= 1.0:
                blend_px(img, x, y, fill)


def fill_poly(img: np.ndarray, pts: list[tuple[float, float]], col: RGBA) -> None:
    h, w, _ = img.shape
    min_y = max(0, int(min(p[1] for p in pts)))
    max_y = min(h - 1, int(max(p[1] for p in pts)))
    n = len(pts)
    for y in range(min_y, max_y + 1):
        py = y + 0.5
        xs: list[float] = []
        for i in range(n):
            x1, y1 = pts[i]
            x2, y2 = pts[(i + 1) % n]
            if (y1 <= py < y2) or (y2 <= py < y1):
                xs.append(x1 + (py - y1) * (x2 - x1) / (y2 - y1))
        xs.sort()
        for i in range(0, len(xs) - 1, 2):
            sx = max(0, int(math.floor(xs[i])))
            ex = min(w - 1, int(math.ceil(xs[i + 1])))
            for x in range(sx, ex + 1):
                if x + 0.5 >= xs[i] and x + 0.5 <= xs[i + 1]:
                    blend_px(img, x, y, col)


def stroke_poly(
    img: np.ndarray, pts: list[tuple[float, float]], col: RGBA, thickness: int = 1
) -> None:
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        draw_line(img, int(round(x1)), int(round(y1)), int(round(x2)), int(round(y2)), col, thickness)


def add_radial_glow(
    img: np.ndarray, cx: float, cy: float, radius: float, color: tuple[int, int, int], max_alpha: int
) -> None:
    h, w, _ = img.shape
    x0 = max(0, int(cx - radius))
    x1 = min(w - 1, int(cx + radius))
    y0 = max(0, int(cy - radius))
    y1 = min(h - 1, int(cy + radius))
    r, g, b = color
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy) / max(radius, 0.1)
            if d < 1.0:
                falloff = (1.0 - d) ** 2
                a = int(max_alpha * falloff)
                if a > 0:
                    blend_px(img, x, y, (r, g, b, a))


def draw_pixel_art_grid(
    img: np.ndarray,
    grid: list[str],
    palette: dict[str, RGBA],
    ox: int = 0,
    oy: int = 0,
    scale: int = 1,
) -> None:
    for r, row in enumerate(grid):
        for c, ch in enumerate(row):
            if ch in palette:
                col = palette[ch]
                if scale == 1:
                    blend_px(img, ox + c, oy + r, col)
                else:
                    fill_rect(img, ox + c * scale, oy + r * scale, scale, scale, col)


def hash_noise(x: int, y: int, seed: int = 0) -> float:
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


# =============================================================================
# Unified "Pixel Arcano Clean" Palette
# =============================================================================

GOLD_SPEC = hex_rgba("#fff3c4")
GOLD_BRIGHT = hex_rgba("#f0cf7b")
GOLD_MID = hex_rgba("#c99f49")
GOLD_DARK = hex_rgba("#836226")
GOLD_DEEP = hex_rgba("#4a3613")
GOLD_INK = hex_rgba("#211708")

FELT_LIGHT = hex_rgba("#165244")
FELT_MID = hex_rgba("#0f3d32")
FELT_DARK = hex_rgba("#092821")
FELT_DEEP = hex_rgba("#061b16")

SLATE_TOP = hex_rgba("#171d31")
SLATE_MID = hex_rgba("#111526")
SLATE_DARK = hex_rgba("#0a0d19")
SLATE_DEEP = hex_rgba("#060811")

WOOD_LIGHT = hex_rgba("#291f2e")
WOOD_MID = hex_rgba("#1a1421")
WOOD_DARK = hex_rgba("#110d17")

PARCH_LIGHT = hex_rgba("#f7f0df")
PARCH_MID = hex_rgba("#eee2c8")
PARCH_EDGE = hex_rgba("#d9c6a1")
PARCH_LINE = hex_rgba("#bfa77d")
PARCH_SHADOW = hex_rgba("#9c845c")

INK_DARK = hex_rgba("#1b2230")
INK_MID = hex_rgba("#2e384d")
CRIMSON_BRIGHT = hex_rgba("#db3a45")
CRIMSON_MID = hex_rgba("#b82532")
CRIMSON_DARK = hex_rgba("#781420")

PURPLE_LIGHT = hex_rgba("#4c2d80")
PURPLE_MID = hex_rgba("#2d1952")
PURPLE_DARK = hex_rgba("#1b0f36")
PURPLE_DEEP = hex_rgba("#120926")

CYAN_SPEC = hex_rgba("#e0f7ff")
CYAN_BRIGHT = hex_rgba("#6ee2ff")
CYAN_MID = hex_rgba("#23a8e0")
CYAN_DARK = hex_rgba("#0f5e8a")
CYAN_DEEP = hex_rgba("#09324d")

EMERALD_SPEC = hex_rgba("#c7ffea")
EMERALD_BRIGHT = hex_rgba("#4be3a0")
EMERALD_MID = hex_rgba("#1ea36c")
EMERALD_DARK = hex_rgba("#10573a")

VIOLET_SPEC = hex_rgba("#f3d9ff")
VIOLET_BRIGHT = hex_rgba("#c77dff")
VIOLET_MID = hex_rgba("#8e44d6")
VIOLET_DARK = hex_rgba("#4b1e7d")


# =============================================================================
# 1. Seamless Tileable Material Textures
# =============================================================================


def gen_felt_tile() -> None:
    """128x128 seamless woven emerald felt pixel texture."""
    w = h = 128
    img = make_canvas(w, h)
    base = np.array([15, 62, 51], dtype=np.float32)
    for y in range(h):
        for x in range(w):
            weave = ((x + y) % 4 == 0) * 4.5 - ((x - y) % 4 == 0) * 3.5
            micro = (hash_noise((x // 2) % 64, (y // 2) % 64, 11) - 0.5) * 12.0
            fine = (hash_noise(x % w, y % h, 23) - 0.5) * 6.5
            delta = weave + micro + fine
            r = int(np.clip(base[0] + delta * 0.55, 4, 52))
            g = int(np.clip(base[1] + delta * 1.1, 20, 102))
            b = int(np.clip(base[2] + delta * 0.88, 16, 86))
            img[y, x] = (r, g, b, 255)
    write_png(OUT_DIR / "textures" / "felt-tile.png", img)


def gen_wood_surround_tile() -> None:
    """128x128 seamless dark walnut-obsidian table surround texture."""
    w = h = 128
    img = make_canvas(w, h)
    for y in range(h):
        plank_seam = 1.0 if y % 32 == 0 else (0.5 if y % 32 == 1 else 0.0)
        for x in range(w):
            wave = math.sin((x / w) * math.tau * 2 + math.sin((y / h) * math.tau) * 1.4) * 3.0
            grain = (hash_noise((x // 4) % 32, y % h, 7) - 0.5) * 8.0
            speck = (hash_noise(x % w, y % h, 91) - 0.5) * 3.5
            d = wave + grain + speck - plank_seam * 9.0
            r = int(np.clip(22 + d * 0.85, 7, 46))
            g = int(np.clip(17 + d * 0.65, 6, 36))
            b = int(np.clip(30 + d * 0.9, 12, 54))
            img[y, x] = (r, g, b, 255)
    write_png(OUT_DIR / "textures" / "wood-tile.png", img)


def gen_slate_panel_tile() -> None:
    """128x128 subtle textured arcane slate/vellum for Chronicle and panels."""
    w = h = 128
    img = make_canvas(w, h)
    for y in range(h):
        for x in range(w):
            cross = 1.5 if (x % 4 == 0 and y % 4 == 0) else 0.0
            grain = (hash_noise((x // 2) % 64, (y // 2) % 64, 41) - 0.5) * 6.5
            fine = (hash_noise(x % w, y % h, 59) - 0.5) * 3.0
            d = cross + grain + fine
            r = int(np.clip(17 + d * 0.75, 8, 34))
            g = int(np.clip(21 + d * 0.85, 10, 40))
            b = int(np.clip(38 + d * 1.05, 18, 62))
            img[y, x] = (r, g, b, 255)
    write_png(OUT_DIR / "textures" / "slate-tile.png", img)


def gen_parchment_tile() -> None:
    """96x96 seamless warm antique card parchment texture."""
    w = h = 96
    img = make_canvas(w, h)
    for y in range(h):
        for x in range(w):
            fiber = (hash_noise((x // 3) % 32, y % h, 3) - 0.5) * 7.0
            dot = (hash_noise(x % w, y % h, 71) - 0.5) * 5.0
            d = fiber + dot
            r = int(np.clip(244 + d * 0.8, 224, 252))
            g = int(np.clip(235 + d * 0.9, 212, 246))
            b = int(np.clip(214 + d * 1.1, 188, 232))
            img[y, x] = (r, g, b, 255)
    write_png(OUT_DIR / "textures" / "parchment-tile.png", img)


# =============================================================================
# 2. Chamfered 9-Slice Pixel-Art Frames (Continuous Corners & Exact Slices)
# =============================================================================


def _bevel_tone(
    x: int,
    y: int,
    size: int,
    rim_bright: RGBA,
    rim_mid: RGBA,
    rim_dark: RGBA,
) -> RGBA:
    """Smooth directional bevel tone across edges and 45-degree chamfers."""
    dx_l = x
    dx_r = size - 1 - x
    dy_t = y
    dy_b = size - 1 - y
    lit_dist = min(dx_l, dy_t)
    shd_dist = min(dx_r, dy_b)
    if lit_dist < shd_dist:
        return rim_bright
    if shd_dist < lit_dist:
        return rim_dark
    return rim_mid


def make_chamfered_frame(
    size: int,
    chamfer: int,
    outer_shadow: RGBA,
    rim_bright: RGBA,
    rim_mid: RGBA,
    rim_dark: RGBA,
    inner_line: RGBA,
    fill_top: RGBA,
    fill_bot: RGBA,
    corner_accent: RGBA | None = None,
    double_bevel: bool = True,
) -> np.ndarray:
    """Build a continuous chamfered 9-slice metallic frame with matched diagonal bevel thickness."""
    img = make_canvas(size, size)

    def manhattan_corner_dist(x: int, y: int) -> int:
        dx = min(x, size - 1 - x)
        dy = min(y, size - 1 - y)
        return dx + dy

    def edge_dist(x: int, y: int) -> int:
        return min(x, size - 1 - x, y, size - 1 - y)

    for y in range(size):
        t = y / max(1, size - 1)
        for x in range(size):
            c_dist = manhattan_corner_dist(x, y)
            e_dist = edge_dist(x, y)
            if c_dist < chamfer:
                continue

            # Compensate diagonal sqrt(2) step so diagonal rim thickness matches straight sides cleanly
            delta_c = c_dist - chamfer
            diag_depth = 0 if delta_c == 0 else int(math.floor(delta_c * 0.72 + 0.35))
            depth = min(e_dist, diag_depth)

            tone = _bevel_tone(x, y, size, rim_bright, rim_mid, rim_dark)

            if depth == 0:
                img[y, x] = outer_shadow
            elif depth == 1:
                img[y, x] = tone
            elif depth == 2:
                img[y, x] = rim_mid if double_bevel else tone
            elif depth == 3 and double_bevel:
                img[y, x] = tone if tone != rim_bright else rim_mid
            elif depth == 4 and double_bevel:
                img[y, x] = outer_shadow
            elif depth == 5 and double_bevel:
                img[y, x] = inner_line
            elif depth == 3 and not double_bevel:
                img[y, x] = outer_shadow
            elif depth == 4 and not double_bevel:
                img[y, x] = inner_line
            else:
                if fill_top[3] > 0 or fill_bot[3] > 0:
                    r = int(fill_top[0] * (1 - t) + fill_bot[0] * t)
                    g = int(fill_top[1] * (1 - t) + fill_bot[1] * t)
                    b = int(fill_top[2] * (1 - t) + fill_bot[2] * t)
                    a = int(fill_top[3] * (1 - t) + fill_bot[3] * t)
                    img[y, x] = (r, g, b, a)

    # Integrated corner specular stud directly on the chamfer diagonal (never breaks straight edge)
    if corner_accent is not None:
        d_stud = max(2, chamfer // 2 + 1)
        for sx, sy in [
            (d_stud, d_stud),
            (size - 1 - d_stud, d_stud),
            (d_stud, size - 1 - d_stud),
            (size - 1 - d_stud, size - 1 - d_stud),
        ]:
            # Only highlight top-left strongest, keep others softly integrated
            if sx < size // 2 and sy < size // 2:
                blend_px(img, sx, sy, corner_accent)
            else:
                blend_px(img, sx, sy, (corner_accent[0], corner_accent[1], corner_accent[2], 145))

    return img


def gen_frames() -> None:
    fdir = OUT_DIR / "frames"

    # 1. Main Duel Table Brass Frame (80x80, chamfer 11, slice 16 -> CSS 16px 1:1)
    table_frame = make_chamfered_frame(
        size=80,
        chamfer=11,
        outer_shadow=hex_rgba("#120c05", 255),
        rim_bright=hex_rgba("#f0cf7b", 255),
        rim_mid=hex_rgba("#b88e3b", 255),
        rim_dark=hex_rgba("#6e4f1c", 255),
        inner_line=hex_rgba("#a37d32", 220),
        fill_top=(0, 0, 0, 0),
        fill_bot=(0, 0, 0, 0),
        corner_accent=GOLD_SPEC,
        double_bevel=True,
    )
    # Ornate corner L-filigree strictly inside the 16x16 corner slice
    for ox, oy, dx, dy in [
        (8, 8, 1, 1),
        (71, 8, -1, 1),
        (8, 71, 1, -1),
        (71, 71, -1, -1),
    ]:
        for k in range(5):
            blend_px(table_frame, ox + dx * k, oy, hex_rgba("#d9b45a", 185))
            blend_px(table_frame, ox, oy + dy * k, hex_rgba("#d9b45a", 185))
        blend_px(table_frame, ox + dx * 2, oy + dy * 2, GOLD_SPEC)
    write_png(fdir / "frame-table-brass.png", table_frame)

    # 2. Chronicle / Modal Chamfered Gold Panel Frame (64x64, chamfer 8, slice 12 -> CSS 12px 1:1)
    panel_frame = make_chamfered_frame(
        size=64,
        chamfer=8,
        outer_shadow=hex_rgba("#090b14", 255),
        rim_bright=hex_rgba("#e2be67", 255),
        rim_mid=hex_rgba("#a88235", 255),
        rim_dark=hex_rgba("#604719", 255),
        inner_line=hex_rgba("#7a5d26", 195),
        fill_top=hex_rgba("#13182b", 245),
        fill_bot=hex_rgba("#0b0e1a", 250),
        corner_accent=GOLD_BRIGHT,
        double_bevel=True,
    )
    write_png(fdir / "frame-panel-gold.png", panel_frame)

    # 3. Heraldic Plaque (48x48, chamfer 6, slice 9 -> CSS 9px 1:1)
    plaque_frame = make_chamfered_frame(
        size=48,
        chamfer=6,
        outer_shadow=hex_rgba("#070910", 245),
        rim_bright=hex_rgba("#e5c26c", 255),
        rim_mid=hex_rgba("#9c7830", 255),
        rim_dark=hex_rgba("#584015", 255),
        inner_line=hex_rgba("#8a6a2a", 170),
        fill_top=hex_rgba("#121728", 236),
        fill_bot=hex_rgba("#0a0e19", 244),
        corner_accent=GOLD_SPEC,
        double_bevel=False,
    )
    write_png(fdir / "frame-plaque-gold.png", plaque_frame)

    # 4. Primary & Secondary Buttons (48x48, chamfer 4, slice 7 -> CSS 7px 1:1)
    btn_gold = make_chamfered_frame(
        size=48,
        chamfer=4,
        outer_shadow=hex_rgba("#1b1204", 255),
        rim_bright=hex_rgba("#fff0ba", 255),
        rim_mid=hex_rgba("#cfa449", 255),
        rim_dark=hex_rgba("#725119", 255),
        inner_line=hex_rgba("#f5d784", 190),
        fill_top=hex_rgba("#b58730", 255),
        fill_bot=hex_rgba("#6e4c14", 255),
        corner_accent=GOLD_SPEC,
        double_bevel=False,
    )
    write_png(fdir / "frame-btn-gold.png", btn_gold)

    btn_gold_hover = make_chamfered_frame(
        size=48,
        chamfer=4,
        outer_shadow=hex_rgba("#1b1204", 255),
        rim_bright=hex_rgba("#fff8d6", 255),
        rim_mid=hex_rgba("#e3b95c", 255),
        rim_dark=hex_rgba("#856020", 255),
        inner_line=hex_rgba("#ffeaad", 225),
        fill_top=hex_rgba("#cb9b3d", 255),
        fill_bot=hex_rgba("#825c1a", 255),
        corner_accent=GOLD_SPEC,
        double_bevel=False,
    )
    write_png(fdir / "frame-btn-gold-hover.png", btn_gold_hover)

    btn_slate = make_chamfered_frame(
        size=48,
        chamfer=4,
        outer_shadow=hex_rgba("#060812", 255),
        rim_bright=hex_rgba("#9c834c", 255),
        rim_mid=hex_rgba("#66573a", 255),
        rim_dark=hex_rgba("#383128", 255),
        inner_line=hex_rgba("#4c5678", 170),
        fill_top=hex_rgba("#1d243b", 248),
        fill_bot=hex_rgba("#111526", 252),
        corner_accent=GOLD_MID,
        double_bevel=False,
    )
    write_png(fdir / "frame-btn-slate.png", btn_slate)

    btn_arcane = make_chamfered_frame(
        size=48,
        chamfer=4,
        outer_shadow=hex_rgba("#060c14", 255),
        rim_bright=hex_rgba("#7dd8ff", 255),
        rim_mid=hex_rgba("#2f8ec0", 255),
        rim_dark=hex_rgba("#164c6d", 255),
        inner_line=hex_rgba("#5ec6f2", 175),
        fill_top=hex_rgba("#163854", 248),
        fill_bot=hex_rgba("#0d2236", 252),
        corner_accent=CYAN_SPEC,
        double_bevel=False,
    )
    write_png(fdir / "frame-btn-arcane.png", btn_arcane)

    # 5. School-Framed Power Cards (64x64, chamfer 7, slice 9 -> CSS 9px 1:1)
    school_specs = {
        "manipulation": (
            hex_rgba("#f5ce70"),
            hex_rgba("#c79332"),
            hex_rgba("#6c4b14"),
            hex_rgba("#8a6220", 170),
            hex_rgba("#181a2c", 246),
            hex_rgba("#0e101c", 250),
            GOLD_SPEC,
        ),
        "information": (
            hex_rgba("#7be1ff"),
            hex_rgba("#2a9ac7"),
            hex_rgba("#144c69"),
            hex_rgba("#277da3", 175),
            hex_rgba("#111d2e", 246),
            hex_rgba("#0a1220", 250),
            CYAN_SPEC,
        ),
        "protection": (
            hex_rgba("#6ff0b6"),
            hex_rgba("#259c6b"),
            hex_rgba("#125238"),
            hex_rgba("#227a54", 175),
            hex_rgba("#102124", 246),
            hex_rgba("#0a1418", 250),
            EMERALD_SPEC,
        ),
        "interference": (
            hex_rgba("#d89bff"),
            hex_rgba("#9246d4"),
            hex_rgba("#4c2078"),
            hex_rgba("#7334ab", 175),
            hex_rgba("#1b142e", 246),
            hex_rgba("#100c1e", 250),
            VIOLET_SPEC,
        ),
        "selected": (
            hex_rgba("#fff4c2"),
            hex_rgba("#eab94f"),
            hex_rgba("#8f671e"),
            hex_rgba("#f7d67e", 215),
            hex_rgba("#232740", 250),
            hex_rgba("#14182b", 252),
            GOLD_SPEC,
        ),
    }
    for name, (rb, rm, rd, il, ft, fb, ca) in school_specs.items():
        pf = make_chamfered_frame(
            size=64,
            chamfer=7,
            outer_shadow=hex_rgba("#060812", 245),
            rim_bright=rb,
            rim_mid=rm,
            rim_dark=rd,
            inner_line=il,
            fill_top=ft,
            fill_bot=fb,
            corner_accent=ca,
            double_bevel=True,
        )
        write_png(fdir / f"frame-power-{name}.png", pf)

    # 6. Pointed Hexagonal Phase Stepper Banners (84x28, slice 6 14 6 14 -> CSS 6px 14px, 28px tall 1:1)
    for state, (rb, rm, rd, ft, fb) in {
        "active": (
            hex_rgba("#fff2bd"),
            hex_rgba("#d9ac4c"),
            hex_rgba("#7f5c1c"),
            hex_rgba("#f0ca6e", 255),
            hex_rgba("#b7842a", 255),
        ),
        "idle": (
            hex_rgba("#769686"),
            hex_rgba("#4a6859"),
            hex_rgba("#243930"),
            hex_rgba("#0d2822", 232),
            hex_rgba("#081c18", 238),
        ),
    }.items():
        w, h = 84, 28
        img = make_canvas(w, h)
        mid_y = (h - 1) / 2.0
        tip = 11.0
        # Signed inward distance from pointed hexagonal silhouette (smooth perpendicular slant!)
        slope_norm = math.hypot(tip, mid_y)
        for y in range(h):
            dy = abs(y - mid_y)
            t = y / max(1, h - 1)
            for x in range(w):
                dx_left = x - (dy / mid_y) * tip
                dx_right = (w - 1 - x) - (dy / mid_y) * tip
                # Perpendicular distance to the slanted faces
                perp_l = dx_left * (mid_y / slope_norm)
                perp_r = dx_right * (mid_y / slope_norm)
                d_perp = min(y, h - 1 - y, perp_l, perp_r)
                if d_perp < -0.15:
                    continue
                if d_perp < 0.85:
                    img[y, x] = hex_rgba("#09110f", 240)
                elif d_perp < 1.95:
                    img[y, x] = rb if y < mid_y else rd
                elif d_perp < 2.95:
                    img[y, x] = rm
                else:
                    r = int(ft[0] * (1 - t) + fb[0] * t)
                    g = int(ft[1] * (1 - t) + fb[1] * t)
                    b = int(ft[2] * (1 - t) + fb[2] * t)
                    img[y, x] = (r, g, b, ft[3])
        write_png(fdir / f"frame-phase-{state}.png", img)

    # 7. 9-Slice Card Face Border + 4-Corner Filigree (48x48, slice 14 -> CSS 14px 1:1 over parchment)
    cf = make_canvas(48, 48)
    s = 48
    for y in range(s):
        for x in range(s):
            c = min(x, s - 1 - x) + min(y, s - 1 - y)
            if c < 3:
                continue
            d = min(x, s - 1 - x, y, s - 1 - y, c - 3)
            if d == 0:
                cf[y, x] = hex_rgba("#6e5b3e")
            elif d == 1:
                cf[y, x] = hex_rgba("#f9f3e3") if (x + y) < s else hex_rgba("#bba57d")
            elif d == 2:
                cf[y, x] = hex_rgba("#e3d3b1")
            elif d == 5:
                cf[y, x] = hex_rgba("#cbb483", 160)
    filigree = [
        (0, 0), (1, 0), (2, 0), (3, 0), (4, 0), (5, 0), (6, 0), (7, 0),
        (0, 1), (0, 2), (0, 3), (0, 4), (0, 5), (0, 6), (0, 7),
        (1, 1), (2, 2), (3, 2), (2, 3), (4, 1), (1, 4), (5, 2), (2, 5),
        (3, 4), (4, 3), (6, 1), (1, 6),
    ]
    for cx, cy, dx, dy in [
        (5, 5, 1, 1),
        (s - 6, 5, -1, 1),
        (5, s - 6, 1, -1),
        (s - 6, s - 6, -1, -1),
    ]:
        for px, py in filigree:
            if dx == 1 and dy == 1 and (px + py > 4):
                continue
            col = hex_rgba("#c8a359", 215) if (px + py <= 4) else hex_rgba("#d4b679", 155)
            blend_px(cf, cx + dx * px, cy + dy * py, col)
    write_png(fdir / "frame-card-face.png", cf)


# =============================================================================
# 3. Playing Cards: Native Multi-Size Backs, Faces, Deck Stack, Suits & Courts
# =============================================================================


def build_card_back(w: int, h: int) -> np.ndarray:
    """Parameterized crisp pixel-art Arcane Card Back for exact native rendering."""
    img = make_canvas(w, h)
    scale = w / 80.0

    for y in range(h):
        for x in range(w):
            c = min(x, w - 1 - x) + min(y, h - 1 - y)
            if c < 3:
                continue
            d = min(x, w - 1 - x, y, h - 1 - y, c - 3)
            if d == 0:
                img[y, x] = hex_rgba("#160e26")
            elif d == 1:
                img[y, x] = GOLD_BRIGHT if (x + y) < (w + h) // 2 else GOLD_DARK
            elif d == 2:
                img[y, x] = GOLD_MID
            elif d == 3:
                img[y, x] = PURPLE_DEEP
            elif d == 4:
                img[y, x] = PURPLE_DARK
            elif d == 5:
                img[y, x] = hex_rgba("#9c7733")
            else:
                ny = y / h
                nx = abs(x - w / 2) / (w / 2)
                radial = max(0.0, 1.0 - math.hypot((x - w / 2) / (36.0 * scale), (y - h / 2) / (50.0 * scale)))
                step = max(8, int(round(10 * scale)))
                lattice = 1.0 if ((x + y) % step == 0 or (x - y) % step == 0) else 0.0
                dot = 1.0 if ((x % step == step // 2) and (y % step == step // 2)) else 0.0
                n = (hash_noise(x, y, 17) - 0.5) * 6.0
                r = int(np.clip(28 + radial * 30 + lattice * 14 + dot * 10 - ny * 8 + n, 14, 92))
                g = int(np.clip(16 + radial * 15 + lattice * 9 + dot * 8 - nx * 5 + n * 0.6, 8, 56))
                b = int(np.clip(54 + radial * 40 + lattice * 22 + dot * 12 - ny * 10 + n, 28, 132))
                img[y, x] = (r, g, b, 255)

    corners = [
        (7, 7, 1, 1),
        (w - 8, 7, -1, 1),
        (7, h - 8, 1, -1),
        (w - 8, h - 8, -1, -1),
    ]
    arm = max(8, int(round(11 * scale)))
    for cx, cy, dx, dy in corners:
        for k in range(arm):
            blend_px(img, cx + dx * k, cy, GOLD_MID)
            blend_px(img, cx, cy + dy * k, GOLD_MID)
        for px, py, col in [
            (2, 2, GOLD_BRIGHT),
            (3, 2, GOLD_MID),
            (2, 3, GOLD_MID),
            (4, 3, GOLD_BRIGHT),
            (3, 4, GOLD_BRIGHT),
            (1, 1, GOLD_SPEC),
        ]:
            blend_px(img, cx + dx * px, cy + dy * py, col)

    for mx, my in [(w // 2, 7), (w // 2, h - 8), (7, h // 2), (w - 8, h // 2)]:
        for ox, oy in [(0, -2), (-2, 0), (2, 0), (0, 2)]:
            blend_px(img, mx + ox, my + oy, GOLD_MID)
        for ox, oy in [(0, -1), (-1, 0), (1, 0), (0, 1)]:
            blend_px(img, mx + ox, my + oy, GOLD_BRIGHT)
        blend_px(img, mx, my, GOLD_SPEC)

    cx, cy = w / 2.0, h / 2.0
    add_radial_glow(img, cx, cy, 26 * scale, (240, 185, 80), 82)
    add_radial_glow(img, cx, cy, 14 * scale, (255, 230, 150), 95)
    draw_circle(img, cx, cy, 19.5 * scale, stroke=hex_rgba("#9a7432", 150), stroke_w=1.0)
    draw_circle(img, cx, cy, 15.5 * scale, stroke=hex_rgba("#c99f49", 180), stroke_w=1.0)

    diag_pts = []
    for i in range(8):
        ang = math.pi / 4 + i * math.pi / 4
        rad = (17.0 if i % 2 == 0 else 5.2) * scale
        diag_pts.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
    fill_poly(img, diag_pts, hex_rgba("#9c722c", 220))
    stroke_poly(img, diag_pts, GOLD_BRIGHT, 1)

    main_pts = [
        (cx, cy - 30 * scale),
        (cx + 4.8 * scale, cy - 6.0 * scale),
        (cx + 20 * scale, cy),
        (cx + 4.8 * scale, cy + 6.0 * scale),
        (cx, cy + 30 * scale),
        (cx - 4.8 * scale, cy + 6.0 * scale),
        (cx - 20 * scale, cy),
        (cx - 4.8 * scale, cy - 6.0 * scale),
    ]
    fill_poly(img, main_pts, GOLD_MID)
    highlight_pts = [
        (cx, cy - 27 * scale),
        (cx + 2.5 * scale, cy - 4.5 * scale),
        (cx + 17 * scale, cy),
        (cx, cy),
        (cx - 17 * scale, cy),
        (cx - 2.5 * scale, cy - 4.5 * scale),
    ]
    fill_poly(img, highlight_pts, GOLD_BRIGHT)
    stroke_poly(img, main_pts, GOLD_SPEC, 1)

    draw_circle(img, cx, cy, max(3.2, 4.2 * scale), fill=GOLD_DARK, stroke=GOLD_SPEC, stroke_w=1.0)
    draw_circle(img, cx, cy, max(1.6, 2.2 * scale), fill=GOLD_SPEC)
    return img


def build_deck_stack(card_back: np.ndarray) -> np.ndarray:
    bh, bw, _ = card_back.shape
    w, h = bw + 8, bh + 12
    img = make_canvas(w, h)
    layers = [
        (6, 10, hex_rgba("#241910"), hex_rgba("#7a6235")),
        (5, 8, hex_rgba("#382817"), hex_rgba("#9c7d42")),
        (4, 6, hex_rgba("#2a1c3f"), hex_rgba("#baa06a")),
        (3, 4, hex_rgba("#d5c39c"), hex_rgba("#8e6d32")),
        (2, 2, hex_rgba("#eadbc0"), hex_rgba("#c9a14c")),
    ]
    for ox, oy, body_col, rim_col in layers:
        for y in range(bh):
            for x in range(bw):
                if card_back[y, x, 3] == 0:
                    continue
                d = min(x, bw - 1 - x, y, bh - 1 - y)
                img[oy + y, ox + x] = rim_col if d <= 1 else body_col
    for y in range(bh):
        for x in range(bw):
            if card_back[y, x, 3] > 0:
                img[y, x] = card_back[y, x]
    return img


def gen_cards() -> None:
    cdir = OUT_DIR / "cards"

    # Native 80x112 (md), 68x96 (compact 720p), 88x124 (lg)
    cb_md = build_card_back(80, 112)
    cb_sm = build_card_back(68, 96)
    cb_lg = build_card_back(88, 124)
    write_png(cdir / "card-back.png", cb_md)
    write_png(cdir / "card-back-compact.png", cb_sm)
    write_png(cdir / "card-back-lg.png", cb_lg)
    write_png(cdir / "card-deck-stack.png", build_deck_stack(cb_md))
    write_png(cdir / "card-deck-stack-compact.png", build_deck_stack(cb_sm))

    # Standard 80x112 card face (kept for compatibility / contact sheet)
    w, h = 80, 112
    face = make_canvas(w, h)
    for y in range(h):
        for x in range(w):
            c = min(x, w - 1 - x) + min(y, h - 1 - y)
            if c < 3:
                continue
            d = min(x, w - 1 - x, y, h - 1 - y, c - 3)
            if d == 0:
                face[y, x] = hex_rgba("#6e5b3e")
            elif d == 1:
                face[y, x] = hex_rgba("#f9f3e3") if (x + y) < (w + h) // 2 else hex_rgba("#bba57d")
            elif d == 2:
                face[y, x] = hex_rgba("#e3d3b1")
            else:
                ex = abs(x - w / 2.0) / (w / 2.0)
                ey = abs(y - h / 2.0) / (h / 2.0)
                vig = max(0.0, (ex ** 2 + ey ** 2) * 0.5 - 0.15) * 18.0
                grain = (hash_noise(x // 2, y // 2, 31) - 0.5) * 7.0
                fine = (hash_noise(x, y, 47) - 0.5) * 3.5
                r = int(np.clip(247 - vig * 0.65 + grain + fine, 212, 253))
                g = int(np.clip(239 - vig * 0.95 + grain + fine, 198, 248))
                b = int(np.clip(220 - vig * 1.35 + grain + fine, 170, 234))
                face[y, x] = (r, g, b, 255)
    for x in range(6, w - 6):
        blend_px(face, x, 5, hex_rgba("#cbb483", 155))
        blend_px(face, x, h - 6, hex_rgba("#bfa571", 170))
    for y in range(6, h - 6):
        blend_px(face, 5, y, hex_rgba("#cbb483", 155))
        blend_px(face, w - 6, y, hex_rgba("#bfa571", 170))
    write_png(cdir / "card-face.png", face)


def shade_suit_mask(
    mask: np.ndarray,
    main_col: RGBA,
    hi_col: RGBA,
    dark_col: RGBA,
    outline_col: RGBA,
) -> np.ndarray:
    """Symmetrical crisp pixel-art shading for suit icons."""
    h, w = mask.shape
    img = make_canvas(w, h)
    for y in range(h):
        for x in range(w):
            if not mask[y, x]:
                continue
            top_empty = y == 0 or not mask[y - 1, x]
            left_empty = x == 0 or not mask[y, x - 1]
            bot_empty = y == h - 1 or not mask[y + 1, x]
            right_empty = x == w - 1 or not mask[y, x + 1]
            if bot_empty or right_empty:
                img[y, x] = dark_col
            elif top_empty or left_empty:
                img[y, x] = outline_col
            else:
                top2 = y >= 2 and not mask[y - 2, x]
                left2 = x >= 2 and not mask[y, x - 2]
                if h >= 20 and ((top2 and left2) or (y < h * 0.38 and x < w * 0.45 and (top2 or left2))):
                    img[y, x] = hi_col
                else:
                    img[y, x] = main_col
    return img


def gen_suits() -> None:
    """Crisp pixel-art suits at exact native sizes: 32x32, 24x24 (-md), 12x12 (-sm), 10x10 (-xs)."""
    sdir = OUT_DIR / "cards"

    def make_heart(n: int) -> np.ndarray:
        m = np.zeros((n, n), dtype=bool)
        for y in range(n):
            ny = (y + 0.5) / n
            for x in range(n):
                nx = (x + 0.5) / n - 0.5
                lobe_l = math.hypot(nx + 0.21, ny - 0.33) <= 0.23
                lobe_r = math.hypot(nx - 0.21, ny - 0.33) <= 0.23
                if 0.32 <= ny <= 0.90:
                    t = (ny - 0.32) / 0.58
                    half_w = 0.44 * ((1.0 - t) ** 0.88)
                    body = abs(nx) <= half_w
                else:
                    body = False
                cleft = ny < 0.26 and abs(nx) < 0.05
                if (lobe_l or lobe_r or body) and not cleft:
                    m[y, x] = True
        return m

    def make_diamond(n: int) -> np.ndarray:
        m = np.zeros((n, n), dtype=bool)
        c = n / 2.0
        for y in range(n):
            dy = abs(y + 0.5 - c) / (n * 0.44)
            for x in range(n):
                dx = abs(x + 0.5 - c) / (n * 0.35)
                if (dx ** 0.88 + dy ** 0.88) <= 1.0:
                    m[y, x] = True
        return m

    def make_spade(n: int) -> np.ndarray:
        m = np.zeros((n, n), dtype=bool)
        for y in range(n):
            ny = (y + 0.5) / n
            for x in range(n):
                nx = (x + 0.5) / n - 0.5
                if 0.08 <= ny <= 0.58:
                    t = (ny - 0.08) / 0.50
                    half_w = 0.42 * (t ** 0.82)
                    arch = abs(nx) <= half_w
                else:
                    arch = False
                lobe_l = math.hypot(nx + 0.21, ny - 0.56) <= 0.205
                lobe_r = math.hypot(nx - 0.21, ny - 0.56) <= 0.205
                if 0.64 <= ny <= 0.92:
                    st = (ny - 0.64) / 0.28
                    stem_w = 0.055 + (st ** 1.6) * 0.19
                    stem = abs(nx) <= stem_w
                else:
                    stem = False
                bridge = 0.45 <= ny <= 0.67 and abs(nx) <= 0.12
                if arch or lobe_l or lobe_r or bridge or stem:
                    m[y, x] = True
        return m

    def make_club(n: int) -> np.ndarray:
        m = np.zeros((n, n), dtype=bool)
        for y in range(n):
            ny = (y + 0.5) / n
            for x in range(n):
                nx = (x + 0.5) / n - 0.5
                r = 0.195
                c_top = math.hypot(nx, ny - 0.26) <= r
                c_left = math.hypot(nx + 0.22, ny - 0.53) <= r
                c_right = math.hypot(nx - 0.22, ny - 0.53) <= r
                center = math.hypot(nx, ny - 0.46) <= 0.11
                if 0.58 <= ny <= 0.92:
                    st = (ny - 0.58) / 0.34
                    stem_w = 0.055 + (st ** 1.7) * 0.19
                    stem = abs(nx) <= stem_w
                else:
                    stem = False
                if c_top or c_left or c_right or center or stem:
                    m[y, x] = True
        return m

    red_pal = (CRIMSON_MID, CRIMSON_BRIGHT, CRIMSON_DARK, hex_rgba("#9c1d28"))
    blk_pal = (INK_DARK, INK_MID, hex_rgba("#0d111a"), hex_rgba("#273042"))

    for sz, suffix in [(32, ""), (24, "-md")]:
        write_png(sdir / f"suit-H{suffix}.png", shade_suit_mask(make_heart(sz), *red_pal))
        write_png(sdir / f"suit-D{suffix}.png", shade_suit_mask(make_diamond(sz), *red_pal))
        write_png(sdir / f"suit-S{suffix}.png", shade_suit_mask(make_spade(sz), *blk_pal))
        write_png(sdir / f"suit-C{suffix}.png", shade_suit_mask(make_club(sz), *blk_pal))

    # Hand-crafted pixel-exact 12x12 corner suits (100% symmetric, crisp silhouettes)
    corner_12 = {
        "H": [
            "............",
            "..xxx..xxx..",
            ".xxxx..xxxx.",
            ".xxxxxxxxxx.",
            ".xxxxxxxxxx.",
            "..xxxxxxxx..",
            "...xxxxxx...",
            "....xxxx....",
            ".....xx.....",
            "............",
            "............",
            "............",
        ],
        "D": [
            ".....xx.....",
            "....xxxx....",
            "...xxxxxx...",
            "..xxxxxxxx..",
            ".xxxxxxxxxx.",
            ".xxxxxxxxxx.",
            "..xxxxxxxx..",
            "...xxxxxx...",
            "....xxxx....",
            ".....xx.....",
            "............",
            "............",
        ],
        "S": [
            ".....xx.....",
            "....xxxx....",
            "...xxxxxx...",
            "..xxxxxxxx..",
            ".xxxxxxxxxx.",
            ".xxxxxxxxxx.",
            ".xxxx..xxxx.",
            "..xx.xx.xx..",
            ".....xx.....",
            "....xxxx....",
            "...xxxxxx...",
            "............",
        ],
        "C": [
            "....xxxx....",
            "...xxxxxx...",
            "...xxxxxx...",
            "....xxxx....",
            ".xxxx..xxxx.",
            "xxxxxxxxxxxx",
            "xxxxxxxxxxxx",
            ".xxx.xx.xxx.",
            ".....xx.....",
            "....xxxx....",
            "...xxxxxx...",
            "............",
        ],
    }

    # Hand-crafted 10x10 mini corner suits for 'sm' cards
    corner_10 = {
        "H": [
            ".xxx..xxx.",
            "xxxxxxxxxx",
            "xxxxxxxxxx",
            "xxxxxxxxxx",
            ".xxxxxxxx.",
            "..xxxxxx..",
            "...xxxx...",
            "....xx....",
            "..........",
            "..........",
        ],
        "D": [
            "....xx....",
            "...xxxx...",
            "..xxxxxx..",
            ".xxxxxxxx.",
            "xxxxxxxxxx",
            ".xxxxxxxx.",
            "..xxxxxx..",
            "...xxxx...",
            "....xx....",
            "..........",
        ],
        "S": [
            "....xx....",
            "...xxxx...",
            "..xxxxxx..",
            ".xxxxxxxx.",
            "xxxxxxxxxx",
            "xxxxxxxxxx",
            ".xx.xx.xx.",
            "....xx....",
            "..xxxxxx..",
            "..........",
        ],
        "C": [
            "...xxxx...",
            "..xxxxxx..",
            "...xxxx...",
            ".xxx..xxx.",
            "xxxxxxxxxx",
            "xxxxxxxxxx",
            ".xx.xx.xx.",
            "....xx....",
            "..xxxxxx..",
            "..........",
        ],
    }

    for suit_code, grid in corner_12.items():
        n = 12
        m = np.zeros((n, n), dtype=bool)
        for r, row in enumerate(grid):
            for c, ch in enumerate(row):
                if ch == "x":
                    m[r, c] = True
        pal = (CRIMSON_MID, CRIMSON_BRIGHT, CRIMSON_DARK, CRIMSON_MID) if suit_code in ("H", "D") else (INK_DARK, INK_MID, INK_DARK, INK_DARK)
        # Keep tiny corner pips clean flat+subtle shadow so they read razor sharp
        img = make_canvas(n, n)
        main_col = CRIMSON_MID if suit_code in ("H", "D") else INK_DARK
        dark_col = CRIMSON_DARK if suit_code in ("H", "D") else hex_rgba("#0d111a")
        for r in range(n):
            for c in range(n):
                if m[r, c]:
                    bot = r == n - 1 or not m[r + 1, c]
                    img[r, c] = dark_col if bot else main_col
        write_png(sdir / f"suit-{suit_code}-sm.png", img)

    for suit_code, grid in corner_10.items():
        n = 10
        img = make_canvas(n, n)
        main_col = CRIMSON_MID if suit_code in ("H", "D") else INK_DARK
        for r, row in enumerate(grid):
            for c, ch in enumerate(row):
                if ch == "x":
                    img[r, c] = main_col
        write_png(sdir / f"suit-{suit_code}-xs.png", img)

    # Royal court watermark accents (40x40 and 32x32)
    for sz, sfx in [(40, ""), (32, "-sm")]:
        for rank_id in ["J", "Q", "K"]:
            cr = make_canvas(sz, sz)
            sc = sz / 40.0
            col_g = hex_rgba("#c9a354", 82)
            col_hi = hex_rgba("#dec07a", 108)
            draw_circle(cr, 20 * sc, 20 * sc, 17 * sc, stroke=col_g, stroke_w=1.2)
            if rank_id == "K":
                pts = [(11*sc, 11*sc), (12*sc, 5*sc), (16*sc, 8*sc), (20*sc, 3*sc), (24*sc, 8*sc), (28*sc, 5*sc), (29*sc, 11*sc)]
                fill_poly(cr, pts, col_hi)
            elif rank_id == "Q":
                pts = [(12*sc, 11*sc), (15*sc, 6*sc), (20*sc, 4*sc), (25*sc, 6*sc), (28*sc, 11*sc)]
                fill_poly(cr, pts, col_hi)
            else:
                pts = [(20*sc, 3*sc), (24*sc, 7*sc), (20*sc, 11*sc), (16*sc, 7*sc)]
                fill_poly(cr, pts, col_hi)
            write_png(sdir / f"court-{rank_id}{sfx}.png", cr)


# =============================================================================
# 4. Power Medallions (48x48 Full, 32x32 Compact, 16x16 Mini-Sigils)
# =============================================================================

SCHOOL_PALETTES = {
    "manipulation": (
        hex_rgba("#fff0b5"),
        hex_rgba("#e2b046"),
        hex_rgba("#8a611b"),
        hex_rgba("#241a0d"),
        (235, 178, 56),
    ),
    "information": (
        hex_rgba("#d8f6ff"),
        hex_rgba("#48c6f2"),
        hex_rgba("#19668f"),
        hex_rgba("#0c1c2b"),
        (72, 198, 242),
    ),
    "protection": (
        hex_rgba("#cfffe9"),
        hex_rgba("#3bd18f"),
        hex_rgba("#166b48"),
        hex_rgba("#0b211b"),
        (59, 209, 143),
    ),
    "interference": (
        hex_rgba("#f2d4ff"),
        hex_rgba("#b76bf2"),
        hex_rgba("#5d2491"),
        hex_rgba("#1b0e2b"),
        (183, 107, 242),
    ),
}

POWER_SCHOOL_MAP = {
    "investida_arcana": "manipulation",
    "catalisador": "information",
    "pacto_arcano": "manipulation",
    "marca_do_destino": "information",
    "dissipacao": "interference",
    "transposicao_arcana": "manipulation",
    "transmutacao": "manipulation",
    "escolha_arcana": "manipulation",
    "reescrever_destino": "manipulation",
    "eco_do_passado": "manipulation",
    "olho_arcano": "information",
    "pressagio": "information",
    "oraculo": "information",
    "escudo_arcano": "protection",
    "ancora": "protection",
    "silencio": "interference",
    "desorientar": "interference",
    "espelho": "interference",
}


def make_medallion_base(school: str, n: int = 48) -> np.ndarray:
    cx = cy = n / 2.0
    img = make_canvas(n, n)
    spec, mid, dark, bg, glow = SCHOOL_PALETTES[school]
    sc = n / 48.0

    add_radial_glow(img, cx, cy, 23.2 * sc, glow, 50)

    outer_r = 21.8 * sc
    dark_r = 20.4 * sc
    bevel_r = 18.8 * sc
    mid_r = 17.4 * sc
    inner_r = 16.4 * sc

    for y in range(n):
        for x in range(n):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            top_left = (x + y) < n
            if d > outer_r:
                continue
            elif d > dark_r:
                img[y, x] = hex_rgba("#080a12", 242)
            elif d > bevel_r:
                img[y, x] = spec if top_left else dark
            elif d > mid_r:
                img[y, x] = mid
            elif d > inner_r:
                img[y, x] = dark
            else:
                rad = max(0.0, 1.0 - d / max(1.0, inner_r))
                r = int(np.clip(bg[0] + glow[0] * rad * 0.28, 0, 255))
                g = int(np.clip(bg[1] + glow[1] * rad * 0.28, 0, 255))
                b = int(np.clip(bg[2] + glow[2] * rad * 0.28, 0, 255))
                img[y, x] = (r, g, b, 255)

    # 4 cardinal studs cleanly centered
    if n >= 32:
        st = max(1, int(round(4 * sc)))
        for sx, sy in [(n // 2, st), (n // 2, n - st), (st, n // 2), (n - st, n // 2)]:
            blend_px(img, sx - 1, sy - 1, spec)
            blend_px(img, sx, sy - 1, spec)
            blend_px(img, sx - 1, sy, spec)
            blend_px(img, sx, sy, mid)
    return img


def _draw_power_symbol(img: np.ndarray, pid: str, n: int) -> None:
    """Draw power glyph cleanly parameterized for both 48x48 and 32x32 medallions."""
    sc = n / 48.0
    cx = cy = n / 2.0

    def p(v: float) -> int:
        return int(round(v * sc))

    def pf(v: float) -> float:
        return v * sc

    if pid == "reescrever_destino":
        add_radial_glow(img, cx, cy, pf(14), (245, 195, 75), 90)
        fill_rect(img, p(15), p(11), p(18), max(2, p(3)), GOLD_MID)
        fill_rect(img, p(16), p(11), p(16), 1, GOLD_SPEC)
        fill_rect(img, p(15), p(34), p(18), max(2, p(3)), GOLD_MID)
        fill_rect(img, p(16), p(36), p(16), 1, GOLD_DARK)
        fill_rect(img, p(16), p(14), max(1, p(2)), p(20), GOLD_DARK)
        fill_rect(img, p(30), p(14), max(1, p(2)), p(20), GOLD_DARK)
        fill_rect(img, p(16), p(14), 1, p(20), GOLD_BRIGHT)
        top_b = [(pf(18), pf(14)), (pf(30), pf(14)), (pf(29), pf(19)), (pf(25), pf(24)), (pf(23), pf(24)), (pf(19), pf(19))]
        bot_b = [(pf(23), pf(24)), (pf(25), pf(24)), (pf(29), pf(29)), (pf(30), pf(34)), (pf(18), pf(34)), (pf(19), pf(29))]
        fill_poly(img, top_b, hex_rgba("#2d2210", 230))
        fill_poly(img, bot_b, hex_rgba("#2d2210", 230))
        stroke_poly(img, top_b, GOLD_BRIGHT, 1)
        stroke_poly(img, bot_b, GOLD_BRIGHT, 1)
        fill_poly(img, [(pf(20), pf(17)), (pf(28), pf(17)), (pf(25), pf(22)), (pf(23), pf(22))], GOLD_BRIGHT)
        draw_line(img, p(24), p(22), p(24), p(32), GOLD_SPEC, 1)
        fill_poly(img, [(pf(24), pf(29)), (pf(29), pf(33)), (pf(19), pf(33))], GOLD_BRIGHT)

    elif pid == "investida_arcana":
        add_radial_glow(img, cx, cy, pf(15), (245, 170, 55), 115)
        # Bold surging crimson-and-gold arcane lance piercing diagonally NE with trailing flame
        flame_outer = [(pf(11), pf(35)), (pf(19), pf(24)), (pf(25), pf(30)), (pf(15), pf(37))]
        fill_poly(img, flame_outer, CRIMSON_MID)
        flame_inner = [(pf(14), pf(34)), (pf(21), pf(25)), (pf(24), pf(28)), (pf(16), pf(35))]
        fill_poly(img, flame_inner, CRIMSON_BRIGHT)
        # Heavy gilded spear shaft + crossguard
        shaft = [(pf(14), pf(32)), (pf(28), pf(18)), (pf(31), pf(21)), (pf(17), pf(35))]
        fill_poly(img, shaft, GOLD_MID)
        draw_line(img, p(16), p(32), p(29), p(19), GOLD_SPEC, max(1, p(1.4)))
        guard = [(pf(21), pf(17)), (pf(31), pf(27)), (pf(29), pf(29)), (pf(19), pf(19))]
        fill_poly(img, guard, GOLD_BRIGHT)
        stroke_poly(img, guard, GOLD_DARK, 1)
        # Razor-sharp luminous spearhead
        blade = [(pf(36), pf(12)), (pf(32), pf(25)), (pf(28), pf(20)), (pf(23), pf(16))]
        fill_poly(img, blade, GOLD_SPEC)
        stroke_poly(img, blade, GOLD_DARK, 1)
        # Flanking speed streaks
        draw_line(img, p(12), p(25), p(18), p(19), GOLD_BRIGHT, 1)
        draw_line(img, p(23), p(36), p(29), p(30), GOLD_BRIGHT, 1)

    elif pid == "catalisador":
        add_radial_glow(img, cx, cy, pf(15), (75, 215, 255), 120)
        # Ornate arcane alembic / prism core surging with cyan-gold energy
        # Brass pedestal base
        fill_rect(img, p(16), p(34), p(16), max(2, p(3)), GOLD_MID)
        fill_rect(img, p(17), p(34), p(14), 1, GOLD_SPEC)
        fill_rect(img, p(21), p(30), p(6), max(2, p(4)), GOLD_DARK)
        # Central faceted tall cyan crystal core
        core_l = [(pf(24), pf(10)), (pf(24), pf(31)), (pf(16), pf(22))]
        core_r = [(pf(24), pf(10)), (pf(32), pf(22)), (pf(24), pf(31))]
        fill_poly(img, core_l, CYAN_BRIGHT)
        fill_poly(img, core_r, CYAN_MID)
        fill_poly(img, [(pf(24), pf(10)), (pf(24), pf(21)), (pf(18), pf(21))], CYAN_SPEC)
        stroke_poly(img, [(pf(24), pf(10)), (pf(32), pf(22)), (pf(24), pf(31)), (pf(16), pf(22))], CYAN_SPEC, 1)
        # Bright central gold energy star
        star = [(pf(24), pf(17)), (pf(26), pf(21)), (pf(29), pf(22)), (pf(26), pf(23)), (pf(24), pf(27)), (pf(22), pf(23)), (pf(19), pf(22)), (pf(22), pf(21))]
        fill_poly(img, star, GOLD_SPEC)
        # Twin crackling golden energy arcs embracing the crystal
        for side in (-1, 1):
            arc_pts = [
                (pf(24 + side * 10), pf(15)),
                (pf(24 + side * 13), pf(22)),
                (pf(24 + side * 10), pf(29)),
            ]
            stroke_poly(img, arc_pts, GOLD_BRIGHT, max(1, p(1.5)))
            set_px(img, p(24 + side * 12), p(13), GOLD_SPEC)

    elif pid == "pacto_arcano":
        add_radial_glow(img, cx, cy, pf(15), (220, 68, 92), 115)
        # Ritual crimson-gold pact chalice with rising sapphire Arcana flame
        # Chalice foot & stem
        fill_rect(img, p(16), p(34), p(16), max(2, p(3)), GOLD_MID)
        fill_rect(img, p(17), p(34), p(14), 1, GOLD_SPEC)
        fill_rect(img, p(22), p(28), p(4), max(3, p(6)), GOLD_BRIGHT)
        # Chalice cup
        cup = [(pf(14), pf(20)), (pf(34), pf(20)), (pf(30), pf(29)), (pf(18), pf(29))]
        fill_poly(img, cup, GOLD_MID)
        stroke_poly(img, cup, GOLD_SPEC, 1)
        # Crimson blood-wax pool at brim
        fill_rect(img, p(16), p(20), p(16), max(2, p(3)), CRIMSON_BRIGHT)
        # Rising twin-tone Arcana flame (crimson heart -> sapphire tip)
        flame_b = [(pf(24), pf(10)), (pf(30), pf(18)), (pf(27), pf(22)), (pf(21), pf(22)), (pf(18), pf(18))]
        fill_poly(img, flame_b, CRIMSON_MID)
        stroke_poly(img, flame_b, CRIMSON_BRIGHT, 1)
        flame_c = [(pf(24), pf(11)), (pf(27), pf(17)), (pf(24), pf(20)), (pf(21), pf(17))]
        fill_poly(img, flame_c, CYAN_BRIGHT)
        fill_poly(img, [(pf(24), pf(13)), (pf(25.5), pf(16.5)), (pf(24), pf(19)), (pf(22.5), pf(16.5))], CYAN_SPEC)

    elif pid == "marca_do_destino":
        add_radial_glow(img, cx, cy, pf(15), (75, 210, 255), 110)
        # Distinct angular 4-corner lock-on brackets (zero circular confusion with Oraculo!)
        # Dark slate card diamond behind the brand
        card_back = [(pf(16), pf(13)), (pf(32), pf(13)), (pf(32), pf(35)), (pf(16), pf(35))]
        fill_poly(img, card_back, hex_rgba("#101b30"))
        stroke_poly(img, card_back, GOLD_MID, 1)
        # 4 sharp glowing cyan corner lock brackets
        corners = [
            ((12, 12), (18, 12), (12, 18)),
            ((36, 12), (30, 12), (36, 18)),
            ((12, 36), (18, 36), (12, 30)),
            ((36, 36), (30, 36), (36, 30)),
        ]
        for (x0, y0), (x1, y1), (x2, y2) in corners:
            draw_line(img, p(x0), p(y0), p(x1), p(y1), CYAN_SPEC, max(1, p(1.8)))
            draw_line(img, p(x0), p(y0), p(x2), p(y2), CYAN_SPEC, max(1, p(1.8)))
        # Burning crimson-and-gold stamped destiny brand at center
        outer_brand = [(pf(24), pf(15)), (pf(31), pf(24)), (pf(24), pf(33)), (pf(17), pf(24))]
        fill_poly(img, outer_brand, CRIMSON_MID)
        stroke_poly(img, outer_brand, GOLD_SPEC, max(1, p(1.4)))
        inner_brand = [(pf(24), pf(19)), (pf(27.5), pf(24)), (pf(24), pf(29)), (pf(20.5), pf(24))]
        fill_poly(img, inner_brand, GOLD_BRIGHT)
        draw_circle(img, cx, cy, max(1.4, pf(2.0)), fill=CYAN_SPEC)

    elif pid == "dissipacao":
        add_radial_glow(img, cx, cy, pf(15), (195, 105, 255), 115)
        # Shattering ward shield split VERTICALLY by jagged lightning (zero confusion with Silencio slash!)
        left_half = [(pf(21), pf(12)), (pf(12), pf(16)), (pf(13), pf(28)), (pf(21), pf(35)), (pf(19), pf(26)), (pf(22), pf(21))]
        right_half = [(pf(27), pf(12)), (pf(36), pf(16)), (pf(35), pf(28)), (pf(27), pf(35)), (pf(29), pf(26)), (pf(26), pf(21))]
        fill_poly(img, left_half, VIOLET_DARK)
        fill_poly(img, right_half, VIOLET_DARK)
        stroke_poly(img, left_half, VIOLET_BRIGHT, max(1, p(1.5)))
        stroke_poly(img, right_half, VIOLET_BRIGHT, max(1, p(1.5)))
        # Jagged vertical arcane lightning fissure tearing the shield apart
        bolt = [(pf(24), pf(10)), (pf(22), pf(19)), (pf(26), pf(23)), (pf(23), pf(30)), (pf(24), pf(37))]
        for i in range(len(bolt) - 1):
            draw_line(img, int(round(bolt[i][0])), int(round(bolt[i][1])), int(round(bolt[i + 1][0])), int(round(bolt[i + 1][1])), GOLD_SPEC, max(1, p(1.8)))
        # Outward bursting violet shards
        for sx, sy in ((11, 13), (37, 13), (10, 31), (38, 31)):
            fill_rect(img, p(sx - 1), p(sy - 1), max(2, p(2.2)), max(2, p(2.2)), VIOLET_SPEC)

    elif pid == "transposicao_arcana":
        add_radial_glow(img, cx, cy, pf(15), (240, 190, 80), 105)
        # Two bold high-contrast cards (Ivory-Crimson vs Obsidian-Gold) + crisp double horizontal swap arrows
        c1 = [(pf(11), pf(16)), (pf(21), pf(16)), (pf(21), pf(31)), (pf(11), pf(31))]
        fill_poly(img, c1, PARCH_LIGHT)
        stroke_poly(img, c1, GOLD_SPEC, max(1, p(1.2)))
        fill_poly(img, [(pf(16), pf(20)), (pf(19), pf(23.5)), (pf(16), pf(27)), (pf(13), pf(23.5))], CRIMSON_BRIGHT)
        c2 = [(pf(27), pf(17)), (pf(37), pf(17)), (pf(37), pf(32)), (pf(27), pf(32))]
        fill_poly(img, c2, hex_rgba("#181f38"))
        stroke_poly(img, c2, GOLD_BRIGHT, max(1, p(1.2)))
        fill_poly(img, [(pf(32), pf(21)), (pf(35), pf(24.5)), (pf(32), pf(28)), (pf(29), pf(24.5))], GOLD_SPEC)
        # Bold top arrow (->) and bottom arrow (<-)
        draw_line(img, p(15), p(12), p(31), p(12), GOLD_SPEC, max(1, p(1.8)))
        fill_poly(img, [(pf(34), pf(12)), (pf(29), pf(9)), (pf(29), pf(15))], GOLD_SPEC)
        draw_line(img, p(33), p(36), p(17), p(36), GOLD_BRIGHT, max(1, p(1.8)))
        fill_poly(img, [(pf(14), pf(36)), (pf(19), pf(33)), (pf(19), pf(39))], GOLD_BRIGHT)

    elif pid == "transmutacao":
        add_radial_glow(img, cx, cy, pf(13), (250, 190, 65), 85)
        cw_r = max(6, p(8))
        ch_r = max(10, p(14))
        x0, y0 = int(cx - cw_r // 2), int(cy - ch_r // 2)
        fill_rect(img, x0, y0, cw_r, ch_r, PARCH_MID)
        fill_rect(img, x0 + 1, y0 + 1, cw_r - 2, ch_r - 2, GOLD_SPEC)
        fill_rect(img, int(cx - 1), int(cy - 2), 2, max(3, p(4)), CRIMSON_MID)
        rad_arc = pf(12.2)
        for deg in range(-150, -18, 3):
            rad = math.radians(deg)
            blend_px(img, int(round(cx + math.cos(rad) * rad_arc)), int(round(cy + math.sin(rad) * rad_arc)), GOLD_BRIGHT)
            blend_px(img, int(round(cx + math.cos(rad) * (rad_arc - 0.8))), int(round(cy + math.sin(rad) * (rad_arc - 0.8))), GOLD_SPEC)
        for deg in range(30, 162, 3):
            rad = math.radians(deg)
            blend_px(img, int(round(cx + math.cos(rad) * rad_arc)), int(round(cy + math.sin(rad) * rad_arc)), GOLD_MID)
            blend_px(img, int(round(cx + math.cos(rad) * (rad_arc - 0.8))), int(round(cy + math.sin(rad) * (rad_arc - 0.8))), GOLD_BRIGHT)
        fill_poly(img, [(pf(36), pf(20)), (pf(31), pf(15)), (pf(37), pf(14))], GOLD_SPEC)
        fill_poly(img, [(pf(12), pf(28)), (pf(17), pf(33)), (pf(11), pf(34))], GOLD_BRIGHT)

    elif pid == "escolha_arcana":
        add_radial_glow(img, pf(26), pf(22), pf(14), (245, 195, 75), 95)
        fill_rect(img, p(13), p(16), p(12), p(18), GOLD_DARK)
        fill_rect(img, p(14), p(17), p(10), p(16), PURPLE_MID)
        fill_rect(img, p(15), p(18), p(8), p(14), PURPLE_LIGHT)
        fill_rect(img, p(22), p(13), p(13), p(19), GOLD_MID)
        fill_rect(img, p(23), p(14), p(11), p(17), PARCH_LIGHT)
        fill_rect(img, p(24), p(15), p(9), p(15), GOLD_SPEC)
        fill_poly(img, [(pf(28.5), pf(17)), (pf(30), pf(21)), (pf(33), pf(22.5)), (pf(30), pf(24)), (pf(28.5), pf(28)), (pf(27), pf(24)), (pf(24), pf(22.5)), (pf(27), pf(21))], GOLD_MID)
        fill_rect(img, p(28), p(22), max(1, p(2)), max(1, p(2)), CRIMSON_BRIGHT)

    elif pid == "eco_do_passado":
        add_radial_glow(img, cx, cy, pf(13), (230, 168, 55), 85)
        fill_rect(img, p(22), p(10), max(2, p(4)), max(2, p(3)), GOLD_BRIGHT)
        draw_circle(img, cx, pf(25), pf(11.5), fill=hex_rgba("#1e160b", 240), stroke=GOLD_BRIGHT, stroke_w=max(1.2, pf(1.8)))
        draw_circle(img, cx, pf(25), pf(8.5), stroke=GOLD_DARK, stroke_w=1.0)
        for a in range(0, 360, 45):
            r = math.radians(a)
            set_px(img, int(round(cx + math.cos(r) * pf(8))), int(round(pf(25) + math.sin(r) * pf(8))), GOLD_SPEC)
        draw_line(img, p(24), p(25), p(24), p(18), GOLD_SPEC, max(1, p(1.6)))
        draw_line(img, p(24), p(25), p(19), p(28), GOLD_BRIGHT, max(1, p(1.6)))
        fill_poly(img, [(pf(11), pf(18)), (pf(15), pf(13)), (pf(17), pf(18))], GOLD_SPEC)

    elif pid == "olho_arcano":
        add_radial_glow(img, cx, cy, pf(15), (65, 215, 255), 115)
        eye_pts = [
            (pf(10), pf(24)), (pf(14), pf(18)), (pf(20), pf(15)), (pf(28), pf(15)), (pf(34), pf(18)), (pf(38), pf(24)),
            (pf(34), pf(30)), (pf(28), pf(33)), (pf(20), pf(33)), (pf(14), pf(30)),
        ]
        fill_poly(img, eye_pts, CYAN_DEEP)
        stroke_poly(img, eye_pts, CYAN_BRIGHT, max(1, p(1.6)))
        inner_eye = [
            (pf(13), pf(24)), (pf(17), pf(19)), (pf(24), pf(17)), (pf(31), pf(19)), (pf(35), pf(24)),
            (pf(31), pf(29)), (pf(24), pf(31)), (pf(17), pf(29)),
        ]
        fill_poly(img, inner_eye, hex_rgba("#185c82", 220))
        draw_circle(img, cx, cy, pf(6.2), fill=CYAN_BRIGHT, stroke=CYAN_SPEC, stroke_w=1.0)
        draw_circle(img, cx, cy, pf(3.8), fill=CYAN_MID)
        fill_rect(img, p(23), p(20), max(1, p(2)), p(8), hex_rgba("#071828"))
        fill_rect(img, p(21), p(20), max(1, p(2)), max(1, p(2)), CYAN_SPEC)

    elif pid == "pressagio":
        add_radial_glow(img, cx, cy, pf(15), (80, 215, 255), 110)
        outer = [(pf(24), pf(10)), (pf(35), pf(24)), (pf(24), pf(38)), (pf(13), pf(24))]
        fill_poly(img, outer, CYAN_MID)
        fill_poly(img, [(pf(24), pf(10)), (pf(24), pf(24)), (pf(13), pf(24))], CYAN_BRIGHT)
        fill_poly(img, [(pf(24), pf(10)), (pf(35), pf(24)), (pf(24), pf(24))], CYAN_SPEC)
        fill_poly(img, [(pf(24), pf(24)), (pf(35), pf(24)), (pf(24), pf(38))], CYAN_DARK)
        stroke_poly(img, outer, CYAN_SPEC, 1)
        fill_poly(img, [(pf(24), pf(18)), (pf(26), pf(23)), (pf(30), pf(24)), (pf(26), pf(25)), (pf(24), pf(30)), (pf(22), pf(25)), (pf(18), pf(24)), (pf(22), pf(23))], CYAN_SPEC)

    elif pid == "oraculo":
        add_radial_glow(img, cx, cy, pf(14), (110, 210, 255), 100)
        draw_circle(img, cx, cy, pf(12.2), stroke=GOLD_BRIGHT, stroke_w=max(1.0, pf(1.5)))
        draw_ellipse(img, cx, cy, pf(11.8), pf(5.2), stroke=CYAN_BRIGHT)
        draw_ellipse(img, cx, cy, pf(5.2), pf(11.8), stroke=CYAN_MID)
        draw_line(img, p(24), p(10), p(24), p(38), hex_rgba("#9ce8ff", 170), 1)
        draw_line(img, p(10), p(24), p(38), p(24), hex_rgba("#9ce8ff", 170), 1)
        fill_poly(img, [(pf(24), pf(17)), (pf(26), pf(22)), (pf(31), pf(24)), (pf(26), pf(26)), (pf(24), pf(31)), (pf(22), pf(26)), (pf(17), pf(24)), (pf(22), pf(22))], GOLD_SPEC)
        draw_circle(img, cx, cy, max(1.5, pf(2.2)), fill=CYAN_SPEC)

    elif pid == "escudo_arcano":
        add_radial_glow(img, cx, cy, pf(15), (65, 225, 155), 105)
        shield_pts = [(pf(24), pf(10)), (pf(35), pf(14)), (pf(35), pf(24)), (pf(32), pf(31)), (pf(24), pf(38)), (pf(16), pf(31)), (pf(13), pf(24)), (pf(13), pf(14))]
        fill_poly(img, shield_pts, EMERALD_DARK)
        left_half = [(pf(24), pf(12)), (pf(24), pf(36)), (pf(17), pf(30)), (pf(15), pf(24)), (pf(15), pf(15))]
        fill_poly(img, left_half, EMERALD_MID)
        stroke_poly(img, shield_pts, EMERALD_BRIGHT, max(1, p(1.6)))
        fill_poly(img, [(pf(24), pf(16)), (pf(29), pf(23)), (pf(24), pf(30)), (pf(19), pf(23))], EMERALD_SPEC)
        fill_poly(img, [(pf(24), pf(19)), (pf(26.5), pf(23)), (pf(24), pf(27)), (pf(21.5), pf(23))], EMERALD_DARK)

    elif pid == "ancora":
        add_radial_glow(img, cx, pf(26), pf(14), (70, 220, 155), 95)
        draw_circle(img, cx, pf(14), pf(3.2), stroke=GOLD_BRIGHT, stroke_w=max(1.2, pf(1.6)))
        fill_rect(img, p(22), p(17), max(2, p(4)), p(18), EMERALD_BRIGHT)
        fill_rect(img, p(23), p(17), max(1, p(2)), p(18), EMERALD_SPEC)
        fill_rect(img, p(16), p(20), p(16), max(2, p(3)), GOLD_BRIGHT)
        fill_rect(img, p(16), p(22), p(16), 1, GOLD_DARK)
        for deg in range(15, 166, 3):
            rad = math.radians(deg)
            x = int(round(cx + math.cos(rad) * pf(11.5)))
            y = int(round(pf(26) + math.sin(rad) * pf(9.5)))
            fill_rect(img, x - 1, y - 1, max(2, p(2.5)), max(2, p(2.5)), EMERALD_BRIGHT)
            set_px(img, x, y, EMERALD_SPEC)
        fill_poly(img, [(pf(11), pf(25)), (pf(15), pf(23)), (pf(14), pf(29))], GOLD_SPEC)
        fill_poly(img, [(pf(37), pf(25)), (pf(33), pf(23)), (pf(34), pf(29))], GOLD_SPEC)

    elif pid == "silencio":
        add_radial_glow(img, cx, cy, pf(15), (185, 95, 245), 110)
        draw_circle(img, cx, cy, pf(12.2), stroke=VIOLET_BRIGHT, stroke_w=max(1.2, pf(1.8)))
        draw_circle(img, cx, cy, pf(8.0), stroke=VIOLET_MID, stroke_w=1.2)
        fill_rect(img, p(20), p(18), max(1, p(2)), p(11), VIOLET_BRIGHT)
        fill_rect(img, p(26), p(17), max(1, p(2)), p(9), VIOLET_BRIGHT)
        fill_rect(img, p(23), p(15), max(1, p(2)), p(16), VIOLET_MID)
        draw_line(img, p(14), p(14), p(34), p(34), hex_rgba("#160726"), max(2, p(3.8)))
        draw_line(img, p(14), p(14), p(34), p(34), VIOLET_SPEC, max(1, p(2.0)))

    elif pid == "desorientar":
        add_radial_glow(img, cx, cy, pf(15), (175, 95, 245), 105)
        px_w = 2 if n >= 48 else 1
        for arm in [0.0, math.pi]:
            for step in range(44):
                t = step / 43.0
                ang = arm + t * math.tau * 1.45
                rad = pf(2.4 + t * 10.8)
                x = int(round(cx + math.cos(ang) * rad))
                y = int(round(cy + math.sin(ang) * rad))
                col = VIOLET_SPEC if t < 0.35 else (VIOLET_BRIGHT if t < 0.72 else VIOLET_MID)
                fill_rect(img, x - (px_w - 1), y - (px_w - 1), px_w, px_w, col)
        draw_circle(img, cx, cy, max(1.4, pf(2.4)), fill=VIOLET_SPEC)

    elif pid == "espelho":
        add_radial_glow(img, cx, pf(23), pf(14), (195, 130, 255), 100)
        fill_rect(img, p(22), p(33), max(2, p(4)), p(6), GOLD_MID)
        fill_rect(img, p(23), p(33), 1, p(6), GOLD_SPEC)
        draw_ellipse(img, cx, pf(22), pf(9.5), pf(11.8), fill=hex_rgba("#281a4a"), stroke=GOLD_BRIGHT)
        draw_ellipse(img, cx, pf(22), pf(7.2), pf(9.6), fill=hex_rgba("#452b7a"))
        draw_line(img, p(19), p(17), p(26), p(24), VIOLET_SPEC, max(1, p(1.8)))
        draw_line(img, p(22), p(14), p(29), p(21), CYAN_SPEC, 1)
        draw_line(img, p(19), p(24), p(25), p(30), VIOLET_BRIGHT, 1)
        fill_rect(img, p(23), p(9), max(1, p(2)), max(1, p(2)), VIOLET_SPEC)


def _gen_mini_power_16(pid: str, school: str) -> np.ndarray:
    """Purpose-drawn 16x16 simplified high-contrast iconic power glyphs for 16px UI tags & logs."""
    img = make_canvas(16, 16)
    spec, mid, dark, bg, _ = SCHOOL_PALETTES[school]

    # Crisp 16x16 circular school-rimmed chip
    for y in range(16):
        for x in range(16):
            d = math.hypot(x + 0.5 - 8.0, y + 0.5 - 8.0)
            if d > 7.6:
                continue
            if d > 6.8:
                img[y, x] = hex_rgba("#060811", 240)
            elif d > 5.7:
                img[y, x] = spec if (x + y) < 16 else dark
            else:
                img[y, x] = bg

    grids: dict[str, list[str]] = {
        "investida_arcana": [
            "................",
            "................",
            "..........sss...",
            ".........ssss...",
            "........mmss....",
            ".......mmms.....",
            "......mmmmm.....",
            ".....rmmm.m.....",
            "....rrmm........",
            "...rrm..........",
            "...rr...........",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "catalisador": [
            "................",
            "................",
            ".......ss.......",
            "......smms......",
            "....g.smms.g....",
            "...g..sgms..g...",
            "...g..sggs..g...",
            "....g.smms.g....",
            "......smms......",
            ".......dd.......",
            ".....gggggg.....",
            "......dddd......",
            "................",
            "................",
            "................",
            "................",
        ],
        "pacto_arcano": [
            "................",
            "................",
            ".......cc.......",
            "......rscr......",
            ".....rrccrr.....",
            "....gggggggg....",
            "....grrrrrrg....",
            ".....gmmmmg.....",
            "......gmmg......",
            ".......gg.......",
            ".....gggggg.....",
            "......dddd......",
            "................",
            "................",
            "................",
            "................",
        ],
        "marca_do_destino": [
            "................",
            "................",
            "...sss....sss...",
            "...s........s...",
            "...s...gg...s...",
            "......grrg......",
            ".....grccrg.....",
            "......grrg......",
            "...s...gg...s...",
            "...s........s...",
            "...sss....sss...",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "dissipacao": [
            "................",
            "................",
            ".......gg.......",
            "....mm.g..mm....",
            "...mkk.g..kkm...",
            "...mkk..g.kkm...",
            "...mkk..g.kkm...",
            "....mk.g..km....",
            ".....m.g..m.....",
            ".......gg.......",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "transposicao_arcana": [
            "................",
            "................",
            ".........g......",
            ".....gggggg.....",
            ".........g......",
            "...xxxx..ssss...",
            "...xrrx..skks...",
            "...xrrx..skgs...",
            "...xxxx..ssss...",
            "......g.........",
            ".....gggggg.....",
            "......g.........",
            "................",
            "................",
            "................",
            "................",
        ],
        "reescrever_destino": [
            "................",
            "................",
            "....ssssssss....",
            "....mmmmmmmm....",
            ".....m....m.....",
            ".....ms..sm.....",
            "......m..m......",
            ".......ss.......",
            "......m..m......",
            ".....m.ss.m.....",
            "....m.ssss.m....",
            "....mmmmmmmm....",
            "....dddddddd....",
            "................",
            "................",
            "................",
        ],
        "transmutacao": [
            "................",
            "................",
            "....ssssssss....",
            "...s........s...",
            "..m...ssss......",
            "..m...sxxs......",
            "......sxxs...m..",
            "......sxxs...m..",
            "......ssss...m..",
            "....s.......m...",
            "....mmmmmmmm....",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "escolha_arcana": [
            "................",
            "................",
            ".......sssss....",
            "....pp.sxxxs....",
            "....pp.sxrxs....",
            "....pp.sxxxs....",
            "....pp.sssss....",
            "....pp..........",
            "....pp..........",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "eco_do_passado": [
            "................",
            "......ssss......",
            ".....m....m.....",
            "...ss......m....",
            "...s...s....m...",
            "...s...s....m...",
            ".......ss...m...",
            ".........s..m...",
            "............m...",
            ".....m....m.....",
            "......mmmm......",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "olho_arcano": [
            "................",
            "................",
            "................",
            ".....ssssss.....",
            "...ss..mm..ss...",
            "..s..mmssmm..s..",
            ".s..mmmsdmmm..s.",
            "..s..mmssmm..s..",
            "...ss..mm..ss...",
            ".....ssssss.....",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "pressagio": [
            "................",
            ".......ss.......",
            "......smsm......",
            ".....smssms.....",
            "....smssssms....",
            "...smssssssms...",
            "....mmmmdddd....",
            ".....mmmddd.....",
            "......mmdd......",
            ".......md.......",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "oraculo": [
            "................",
            ".....mmmmmm.....",
            "...mm......mm...",
            "..m....ss....m..",
            "..m....ss....m..",
            ".m..ssssssss..m.",
            "..m....ss....m..",
            "..m....ss....m..",
            "...mm......mm...",
            ".....mmmmmm.....",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "escudo_arcano": [
            "................",
            "....ssssssss....",
            "....smmmmmms....",
            "....smssssms....",
            "....smsddsms....",
            "....smssssms....",
            ".....smmmms.....",
            "......smms......",
            ".......ss.......",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "ancora": [
            "................",
            "......ssss......",
            "......s..s......",
            ".......ss.......",
            "....mmmmmmmm....",
            ".......ss.......",
            ".......ss.......",
            "...s...ss...s...",
            "...s...ss...s...",
            "....m..ss..m....",
            ".....mmmmmm.....",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "silencio": [
            "................",
            "................",
            "...ss..mm..mm...",
            "...sss.mm.......",
            "....sssmm..m....",
            ".....ssss..m....",
            "....m.ssss......",
            "....m..msss.....",
            ".......mmsss....",
            "...mm..mm..ss...",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "desorientar": [
            "................",
            ".....ssssss.....",
            "...ss......mm...",
            "..s...ssss..m...",
            "..s..s....m.m...",
            "..s..s.ss.m.m...",
            "..m..m....s.s...",
            "...m..mmmm..s...",
            "....mm....ss....",
            "......mmmm......",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        "espelho": [
            "................",
            "......ssss......",
            ".....s....s.....",
            "....s..ss..s....",
            "....s.ss...s....",
            "....s...ss.s....",
            ".....s....s.....",
            "......ssss......",
            ".......mm.......",
            ".......mm.......",
            ".......dd.......",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
    }

    pal = {
        "s": spec,
        "m": mid,
        "d": dark,
        "x": PARCH_LIGHT,
        "r": CRIMSON_BRIGHT,
        "p": PURPLE_LIGHT,
        "g": GOLD_BRIGHT,
        "c": CYAN_BRIGHT,
        "k": INK_DARK,
    }
    # Shift grid slightly down/center to sit neatly inside 16x16 circle
    if pid in grids:
        draw_pixel_art_grid(img, grids[pid], pal, ox=0, oy=1, scale=1)
    else:
        _draw_power_symbol(img, pid, 16)
    return img


def gen_power_medallions() -> None:
    pdir = OUT_DIR / "powers"
    for pid, school in POWER_SCHOOL_MAP.items():
        # 48x48 full medallion
        img48 = make_medallion_base(school, 48)
        _draw_power_symbol(img48, pid, 48)
        write_png(pdir / f"{pid}.png", img48)

        # 32x32 compact medallion
        img32 = make_medallion_base(school, 32)
        _draw_power_symbol(img32, pid, 32)
        write_png(pdir / f"{pid}-md.png", img32)

        # 16x16 purpose-drawn mini sigil
        img16 = _gen_mini_power_16(pid, school)
        write_png(pdir / f"{pid}-sm.png", img16)


# =============================================================================
# 5. Archetype Heraldic Shields (56x64 Desktop & 42x48 Compact)
# =============================================================================


def make_shield_base(
    w: int, h: int, accent_bright: RGBA, is_boss: bool = False
) -> np.ndarray:
    img = make_canvas(w, h)
    sx = w / 56.0
    sy = h / 64.0
    cx = w / 2.0

    def pt(x: float, y: float) -> tuple[float, float]:
        return (x * sx, y * sy)

    outer = [pt(28, 3), pt(48, 10), pt(50, 14), pt(49, 32), pt(43, 45), pt(35, 55), pt(28, 60), pt(21, 55), pt(13, 45), pt(7, 32), pt(6, 14), pt(8, 10)]
    mid = [pt(28, 6), pt(45, 12), pt(47, 15), pt(46, 31), pt(40, 43), pt(33, 52), pt(28, 56), pt(23, 52), pt(16, 43), pt(10, 31), pt(9, 15), pt(11, 12)]
    inner = [pt(28, 9), pt(42, 14), pt(44, 17), pt(43, 31), pt(38, 41), pt(32, 49), pt(28, 53), pt(24, 49), pt(18, 41), pt(13, 31), pt(12, 17), pt(14, 14)]

    fill_poly(img, outer, GOLD_DARK)
    stroke_poly(img, outer, GOLD_INK, 1)
    fill_poly(img, mid, GOLD_MID)
    draw_line(img, int(round(28 * sx)), int(round(4 * sy)), int(round(8 * sx)), int(round(10 * sy)), GOLD_SPEC, 1)
    draw_line(img, int(round(8 * sx)), int(round(10 * sy)), int(round(7 * sx)), int(round(31 * sy)), GOLD_BRIGHT, 1)
    draw_line(img, int(round(28 * sx)), int(round(4 * sy)), int(round(48 * sx)), int(round(10 * sy)), GOLD_BRIGHT, 1)

    field_col = hex_rgba("#2b0f22") if is_boss else hex_rgba("#221747")
    fill_poly(img, inner, field_col)
    for y in range(int(9 * sy), int(54 * sy)):
        for x in range(int(12 * sx), w // 2):
            if img[y, x, 0] == field_col[0] and img[y, x, 1] == field_col[1] and img[y, x, 2] == field_col[2]:
                img[y, x] = (
                    min(255, field_col[0] + 10),
                    min(255, field_col[1] + 8),
                    min(255, field_col[2] + 16),
                    255,
                )
    stroke_poly(img, inner, accent_bright, 1)
    fill_rect(img, w // 2 - 1, int(round(4 * sy)), 2, max(2, int(round(3 * sy))), GOLD_SPEC)
    add_radial_glow(img, cx, 30 * sy, 17 * sx, accent_bright[:3], 45)
    return img


def gen_archetype_shields() -> None:
    adir = OUT_DIR / "archetypes"

    for w, h, sfx in [(56, 64, ""), (42, 48, "-sm")]:
        sx = w / 56.0
        sy = h / 64.0

        def px(v: float) -> int:
            return int(round(v * sx))

        def py(v: float) -> int:
            return int(round(v * sy))

        # Sentinela
        img = make_shield_base(w, h, EMERALD_BRIGHT)
        fill_rect(img, px(27), py(17), max(2, px(2)), py(27), GOLD_BRIGHT)
        fill_rect(img, px(21), py(43), px(14), max(2, py(3)), GOLD_MID)
        fill_rect(img, px(22), py(43), px(12), 1, GOLD_SPEC)
        fill_rect(img, px(15), py(22), px(26), max(2, py(2)), GOLD_SPEC)
        draw_circle(img, 28 * sx, 18 * sy, max(1.6, 2.2 * sx), fill=GOLD_SPEC)
        for pan_x in [17, 39]:
            draw_line(img, px(pan_x), py(24), px(pan_x - 4), py(34), GOLD_MID, 1)
            draw_line(img, px(pan_x), py(24), px(pan_x + 4), py(34), GOLD_MID, 1)
            fill_poly(img, [((pan_x - 5) * sx, 34 * sy), ((pan_x + 5) * sx, 34 * sy), ((pan_x + 3) * sx, 38 * sy), ((pan_x - 3) * sx, 38 * sy)], GOLD_BRIGHT)
            fill_rect(img, px(pan_x - 4), py(34), px(8), 1, GOLD_SPEC)
        write_png(adir / f"sentinela{sfx}.png", img)

        # Calculista
        img = make_shield_base(w, h, CYAN_BRIGHT)
        draw_circle(img, 28 * sx, 30 * sy, 11.5 * sx, stroke=GOLD_MID, stroke_w=1.2)
        eye = [(16*sx, 30*sy), (21*sx, 24*sy), (28*sx, 22*sy), (35*sx, 24*sy), (40*sx, 30*sy), (35*sx, 36*sy), (28*sx, 38*sy), (21*sx, 36*sy)]
        fill_poly(img, eye, CYAN_DEEP)
        stroke_poly(img, eye, CYAN_BRIGHT, 1)
        draw_circle(img, 28 * sx, 30 * sy, 4.5 * sx, fill=CYAN_BRIGHT)
        fill_rect(img, px(27), py(27), max(1, px(2)), py(6), SLATE_DEEP)
        fill_rect(img, px(26), py(28), 1, max(1, py(2)), CYAN_SPEC)
        write_png(adir / f"calculista{sfx}.png", img)

        # Alquimista
        img = make_shield_base(w, h, GOLD_BRIGHT)
        fill_rect(img, px(24), py(16), px(8), max(1, py(2)), GOLD_SPEC)
        fill_rect(img, px(25), py(18), px(6), py(7), GOLD_MID)
        flask = [(25*sx, 25*sy), (31*sx, 25*sy), (38*sx, 38*sy), (37*sx, 43*sy), (19*sx, 43*sy), (18*sx, 38*sy)]
        fill_poly(img, flask, hex_rgba("#2b1e0c"))
        liquid = [(21*sx, 34*sy), (35*sx, 34*sy), (37*sx, 42*sy), (19*sx, 42*sy)]
        fill_poly(img, liquid, GOLD_BRIGHT)
        fill_rect(img, px(22), py(35), px(12), max(1, py(2)), GOLD_SPEC)
        stroke_poly(img, flask, GOLD_BRIGHT, max(1, px(1.6)))
        draw_circle(img, 26 * sx, 30 * sy, max(1.0, 1.4 * sx), fill=GOLD_SPEC)
        draw_circle(img, 30 * sx, 28 * sy, max(1.0, 1.2 * sx), fill=GOLD_BRIGHT)
        write_png(adir / f"alquimista{sfx}.png", img)

        # Trapaceiro
        img = make_shield_base(w, h, VIOLET_BRIGHT)
        draw_line(img, px(17), py(19), px(39), py(41), VIOLET_MID, max(1, px(2)))
        draw_line(img, px(39), py(19), px(17), py(41), VIOLET_MID, max(1, px(2)))
        star = [(28*sx, 16*sy), (31*sx, 27*sy), (41*sx, 30*sy), (31*sx, 33*sy), (28*sx, 44*sy), (25*sx, 33*sy), (15*sx, 30*sy), (25*sx, 27*sy)]
        fill_poly(img, star, VIOLET_BRIGHT)
        stroke_poly(img, star, VIOLET_SPEC, 1)
        draw_circle(img, 28 * sx, 30 * sy, max(2.2, 3.0 * sx), fill=GOLD_SPEC)
        write_png(adir / f"trapaceiro{sfx}.png", img)

        # Boss
        img = make_shield_base(w, h, CRIMSON_BRIGHT, is_boss=True)
        crown = [(15*sx, 39*sy), (14*sx, 22*sy), (21*sx, 29*sy), (28*sx, 17*sy), (35*sx, 29*sy), (42*sx, 22*sy), (41*sx, 39*sy)]
        fill_poly(img, crown, GOLD_MID)
        stroke_poly(img, crown, GOLD_SPEC, 1)
        fill_rect(img, px(15), py(37), px(26), max(2, py(4)), GOLD_BRIGHT)
        fill_rect(img, px(15), py(40), px(26), max(1, py(2)), GOLD_DARK)
        fill_poly(img, [(28*sx, 28*sy), (31*sx, 32*sy), (28*sx, 36*sy), (25*sx, 32*sy)], CRIMSON_BRIGHT)
        fill_rect(img, px(27), py(30), max(1, px(2)), max(1, py(2)), hex_rgba("#ffc2ca"))
        fill_rect(img, px(19), py(33), max(1, px(2)), max(1, py(2)), CYAN_BRIGHT)
        fill_rect(img, px(35), py(33), max(1, px(2)), max(1, py(2)), CYAN_BRIGHT)
        write_png(adir / f"boss{sfx}.png", img)


# =============================================================================
# 6. Core HUD Sprites, Exact-Grid Micro-Icons (16x16 & 24x24), Crest & Candle
# =============================================================================


def _build_brand_crest(n: int) -> np.ndarray:
    img = make_canvas(n, n)
    sc = n / 64.0
    cx = cy = n / 2.0
    add_radial_glow(img, cx, cy, 28 * sc, (235, 180, 75), 75)
    crest_outer = [(32*sc, 4*sc), (44*sc, 19*sc), (56*sc, 32*sc), (47*sc, 45*sc), (39*sc, 53*sc), (32*sc, 60*sc), (25*sc, 53*sc), (17*sc, 45*sc), (8*sc, 32*sc), (20*sc, 19*sc)]
    fill_poly(img, crest_outer, PURPLE_DARK)
    stroke_poly(img, crest_outer, GOLD_BRIGHT, max(1, int(round(2 * sc))))
    crest_inner = [(32*sc, 10*sc), (41*sc, 22*sc), (49*sc, 32*sc), (42*sc, 42*sc), (32*sc, 53*sc), (22*sc, 42*sc), (15*sc, 32*sc), (23*sc, 22*sc)]
    fill_poly(img, crest_inner, PURPLE_MID)
    stroke_poly(img, crest_inner, GOLD_MID, 1)
    star = [(32*sc, 13*sc), (36*sc, 27*sc), (47*sc, 32*sc), (36*sc, 37*sc), (32*sc, 50*sc), (28*sc, 37*sc), (17*sc, 32*sc), (28*sc, 27*sc)]
    fill_poly(img, star, GOLD_MID)
    fill_poly(img, [(32*sc, 16*sc), (34*sc, 28*sc), (43*sc, 32*sc), (32*sc, 32*sc), (21*sc, 32*sc), (30*sc, 28*sc)], GOLD_SPEC)
    stroke_poly(img, star, GOLD_SPEC, 1)
    draw_circle(img, cx, cy, max(2.8, 4.2 * sc), fill=PURPLE_DEEP, stroke=GOLD_BRIGHT, stroke_w=1.0)
    draw_circle(img, cx, cy, max(1.4, 2.0 * sc), fill=CYAN_SPEC)
    return img


def gen_hud_sprites() -> None:
    hdir = OUT_DIR / "hud"

    # 1. Brand Crest (64x64 Menu + 32x32 TopBar)
    write_png(hdir / "brand-crest.png", _build_brand_crest(64))
    write_png(hdir / "brand-crest-sm.png", _build_brand_crest(32))

    # 2. Faceted Arcana Crystal Gems (22x22 HUD meter + 14x14 crisp badge crystal)
    for filled in [True, False]:
        img = make_canvas(22, 22)
        cx, cy = 11.0, 11.0
        pts = [(11, 2), (20, 11), (11, 20), (2, 11)]
        if filled:
            add_radial_glow(img, cx, cy, 10.5, (65, 210, 255), 110)
            fill_poly(img, pts, CYAN_MID)
            fill_poly(img, [(11, 2), (11, 11), (2, 11)], CYAN_BRIGHT)
            fill_poly(img, [(11, 2), (20, 11), (11, 11)], CYAN_SPEC)
            fill_poly(img, [(11, 11), (20, 11), (11, 20)], CYAN_DARK)
            stroke_poly(img, pts, CYAN_SPEC, 1)
            fill_poly(img, [(11, 6), (14, 11), (11, 16), (8, 11)], CYAN_SPEC)
        else:
            fill_poly(img, pts, hex_rgba("#09111d", 225))
            stroke_poly(img, pts, hex_rgba("#526b82", 220), 1)
            stroke_poly(img, [(11, 5), (17, 11), (11, 17), (5, 11)], hex_rgba("#1e2d3d", 190), 1)
        write_png(hdir / f"arcana-gem-{'full' if filled else 'empty'}.png", img)

    # 14x14 hand-crafted crisp Arcana cost gem (1:1 inside PowerCard cost badges)
    gem_sm_grid = [
        "......ss......",
        ".....sbws.....",
        "....sbbwws....",
        "...sbbbwwws...",
        "..sbbbbwwwws..",
        ".sbbbmwwmmwws.",
        "sbbbmwwwwmmmds",
        "sbbbmmmmmmmdss",
        ".sbbmmmmmmdds.",
        "..sbmmmmmdds..",
        "...smmmmdds...",
        "....smmdds....",
        ".....smds.....",
        "......ss......",
    ]
    gem_sm = make_canvas(14, 14)
    draw_pixel_art_grid(
        gem_sm,
        gem_sm_grid,
        {
            "s": CYAN_SPEC,
            "w": CYAN_SPEC,
            "b": CYAN_BRIGHT,
            "m": CYAN_MID,
            "d": CYAN_DARK,
        },
    )
    write_png(hdir / "arcana-gem-sm.png", gem_sm)

    # 3. Hand-aligned 18x16 Symmetrical Pixel Hearts (1:1 in RunTopBar)
    heart_grid = [
        "..................",
        "..oooo....oooo....",
        ".oBBBBoo.ooMMMo...",
        "oBBWWBBoooMMMMMo..",
        "oBWWWWBBoMMMMMMDo.",
        "oBWWWWBMMMMMMMDDDo",
        "oBBBBMMMMMMMMDDDDo",
        ".oBBMMMMMMMMDDDDo.",
        "..oMMMMMMMMDDDDo..",
        "...oMMMMMMDDDDo...",
        "....oMMMMDDDDo....",
        ".....oMMDDDo......",
        "......oMMDo.......",
        ".......oDo........",
        "........o.........",
        "..................",
    ]
    for filled in [True, False]:
        img = make_canvas(18, 16)
        pal = (
            {
                "o": hex_rgba("#5e0d1b"),
                "W": hex_rgba("#ffd9df"),
                "B": hex_rgba("#ff6b7f"),
                "M": hex_rgba("#d93244"),
                "D": hex_rgba("#991828"),
            }
            if filled
            else {
                "o": hex_rgba("#6b3c4c"),
                "W": hex_rgba("#2f1a24"),
                "B": hex_rgba("#28161f"),
                "M": hex_rgba("#1e1017"),
                "D": hex_rgba("#150b10"),
            }
        )
        draw_pixel_art_grid(img, heart_grid, pal)
        write_png(hdir / f"heart-{'full' if filled else 'empty'}.png", img)

    # 4. Crisp 22x22 Boss Skull (1:1 in RunTopBar)
    skull = make_canvas(22, 22)
    add_radial_glow(skull, 11, 11, 10.5, (220, 50, 80), 65)
    draw_circle(skull, 11, 9.5, 6.2, fill=hex_rgba("#e2dad0"), stroke=hex_rgba("#614e4b"), stroke_w=1.0)
    fill_rect(skull, 7, 13, 8, 5, hex_rgba("#cfc4b6"))
    fill_rect(skull, 7, 8, 3, 3, hex_rgba("#210912"))
    fill_rect(skull, 12, 8, 3, 3, hex_rgba("#210912"))
    set_px(skull, 8, 9, CRIMSON_BRIGHT)
    set_px(skull, 13, 9, CRIMSON_BRIGHT)
    fill_rect(skull, 10, 11, 2, 2, hex_rgba("#210912"))
    for tx in [8, 10, 12, 14]:
        fill_rect(skull, tx, 15, 1, 3, hex_rgba("#36262a"))
    write_png(hdir / "boss-skull.png", skull)

    # 5. Crisp 16x32 Golden Laurel Sprigs (1:1 for Scoreboard & Victory banners)
    laurel = make_canvas(16, 32)
    for step in range(26):
        t = step / 25.0
        x = int(round(11 - math.sin(t * math.pi) * 5.8))
        y = int(round(3 + t * 25))
        blend_px(laurel, x, y, GOLD_MID)
        if step % 4 == 2 and 1 < step < 24:
            fill_poly(laurel, [(x, y), (x - 3, y - 2), (x - 4, y), (x - 1, y + 1)], GOLD_BRIGHT)
            fill_poly(laurel, [(x, y), (x + 3, y - 2), (x + 3, y), (x + 1, y + 1)], GOLD_MID)
            set_px(laurel, x - 2, y - 1, GOLD_SPEC)
    write_png(hdir / "laurel-left.png", laurel)
    write_png(hdir / "laurel-right.png", np.fliplr(laurel).copy())

    # 6. Ambient Pixel Arcane Candle (36x104 -> 1:1 native)
    img = make_canvas(36, 104)
    add_radial_glow(img, 18, 24, 18, (145, 70, 245), 115)
    add_radial_glow(img, 18, 22, 10, (115, 205, 255), 110)
    fill_poly(img, [(18, 9), (22, 18), (21, 26), (18, 29), (15, 26), (14, 18)], hex_rgba("#c084fc"))
    fill_poly(img, [(18, 14), (20, 21), (18, 27), (16, 21)], hex_rgba("#e0f7ff"))
    fill_rect(img, 17, 29, 2, 3, hex_rgba("#1e1628"))
    fill_rect(img, 12, 32, 12, 50, hex_rgba("#3b334f"))
    fill_rect(img, 13, 32, 4, 50, hex_rgba("#584c73"))
    fill_rect(img, 21, 32, 3, 50, hex_rgba("#272038"))
    fill_rect(img, 12, 32, 12, 2, hex_rgba("#7c6f9c"))
    fill_rect(img, 13, 34, 2, 10, hex_rgba("#6e618c"))
    fill_rect(img, 20, 34, 2, 7, hex_rgba("#544870"))
    fill_rect(img, 8, 82, 20, 4, GOLD_MID)
    fill_rect(img, 9, 82, 18, 2, GOLD_BRIGHT)
    fill_rect(img, 12, 86, 12, 6, GOLD_DARK)
    fill_rect(img, 10, 92, 16, 4, GOLD_MID)
    fill_rect(img, 11, 92, 14, 1, GOLD_SPEC)
    write_png(hdir / "candle-arcane.png", img)

    # 7. Crisp 24x24 Icons (for modal/stage headings) + Purpose-Drawn 16x16 Micro-Icons (1:1 for buttons/topbar)
    def save_icon24(name: str, fn: Callable[[np.ndarray], None]) -> None:
        ic = make_canvas(24, 24)
        fn(ic)
        write_png(hdir / f"icon-{name}.png", ic)

    def draw_codex(ic: np.ndarray) -> None:
        fill_rect(ic, 3, 4, 9, 15, GOLD_MID)
        fill_rect(ic, 12, 4, 9, 15, GOLD_DARK)
        fill_rect(ic, 4, 5, 7, 13, PARCH_MID)
        fill_rect(ic, 13, 5, 7, 13, PARCH_EDGE)
        fill_rect(ic, 11, 5, 2, 14, GOLD_INK)
        for ly in [8, 11, 14]:
            fill_rect(ic, 5, ly, 5, 1, GOLD_DARK)
            fill_rect(ic, 14, ly, 5, 1, GOLD_DARK)

    def draw_settings(ic: np.ndarray) -> None:
        draw_circle(ic, 12, 12, 6.5, fill=GOLD_MID, stroke=GOLD_BRIGHT, stroke_w=1.2)
        for a in range(0, 360, 45):
            r = math.radians(a)
            x, y = int(round(12 + math.cos(r) * 8.2)), int(round(12 + math.sin(r) * 8.2))
            fill_rect(ic, x - 1, y - 1, 3, 3, GOLD_BRIGHT)
        draw_circle(ic, 12, 12, 3.0, fill=SLATE_DARK, stroke=GOLD_DARK, stroke_w=1.0)

    def draw_reroll(ic: np.ndarray) -> None:
        for deg in range(-140, -15, 6):
            r = math.radians(deg)
            fill_rect(ic, int(round(12 + math.cos(r) * 7.2)), int(round(12 + math.sin(r) * 7.2)), 2, 2, GOLD_BRIGHT)
        for deg in range(40, 165, 6):
            r = math.radians(deg)
            fill_rect(ic, int(round(12 + math.cos(r) * 7.2)), int(round(12 + math.sin(r) * 7.2)), 2, 2, GOLD_MID)
        fill_poly(ic, [(20, 10), (16, 6), (20, 5)], GOLD_SPEC)
        fill_poly(ic, [(4, 14), (8, 18), (4, 19)], GOLD_BRIGHT)

    def draw_reticle(ic: np.ndarray) -> None:
        draw_circle(ic, 12, 12, 6.8, stroke=CYAN_BRIGHT, stroke_w=1.5)
        draw_circle(ic, 12, 12, 2.2, fill=CYAN_SPEC)
        fill_rect(img=ic, x0=11, y0=2, w=2, h=4, col=CYAN_BRIGHT)
        fill_rect(img=ic, x0=11, y0=18, w=2, h=4, col=CYAN_BRIGHT)
        fill_rect(img=ic, x0=2, y0=11, w=4, h=2, col=CYAN_BRIGHT)
        fill_rect(img=ic, x0=18, y0=11, w=4, h=2, col=CYAN_BRIGHT)

    def draw_chevrons(ic: np.ndarray) -> None:
        for ox in [0, 6]:
            draw_line(ic, 5 + ox, 5, 11 + ox, 12, GOLD_SPEC, 2)
            draw_line(ic, 11 + ox, 12, 5 + ox, 19, GOLD_BRIGHT, 2)

    def draw_swords(ic: np.ndarray) -> None:
        draw_line(ic, 5, 19, 19, 5, GOLD_SPEC, 2)
        draw_line(ic, 19, 19, 5, 5, GOLD_BRIGHT, 2)
        fill_rect(ic, 6, 15, 4, 2, GOLD_MID)
        fill_rect(ic, 14, 15, 4, 2, GOLD_MID)

    def draw_crown(ic: np.ndarray) -> None:
        pts = [(3, 18), (3, 8), (8, 12), (12, 5), (16, 12), (21, 8), (21, 18)]
        fill_poly(ic, pts, GOLD_MID)
        stroke_poly(ic, pts, GOLD_SPEC, 1)
        fill_rect(ic, 4, 16, 16, 3, GOLD_BRIGHT)
        fill_rect(ic, 11, 12, 2, 3, CRIMSON_BRIGHT)

    def draw_flag(ic: np.ndarray) -> None:
        fill_rect(ic, 5, 3, 2, 18, GOLD_BRIGHT)
        fill_poly(ic, [(7, 4), (19, 4), (16, 8), (19, 12), (7, 12)], hex_rgba("#526b9c"))
        stroke_poly(ic, [(7, 4), (19, 4), (16, 8), (19, 12), (7, 12)], GOLD_MID, 1)

    save_icon24("codex", draw_codex)
    save_icon24("settings", draw_settings)
    save_icon24("reroll", draw_reroll)
    save_icon24("reticle", draw_reticle)
    save_icon24("chevrons", draw_chevrons)
    save_icon24("swords", draw_swords)
    save_icon24("crown", draw_crown)
    save_icon24("flag", draw_flag)

    # Hand-aligned 16x16 pixel-grid micro-icons (zero downscaling artifacts!)
    sm_icons: dict[str, tuple[list[str], dict[str, RGBA]]] = {
        "codex": (
            [
                "................",
                ".mmmmmm..dddddd.",
                ".mppppmkkmpppdd.",
                ".mpddpmkkmppddd.",
                ".mppppmkkmpppdd.",
                ".mpddpmkkmppddd.",
                ".mppppmkkmpppdd.",
                ".mpddpmkkmppddd.",
                ".mppppmkkmpppdd.",
                ".mppppmkkmpppdd.",
                ".mmmmmmkkmddddd.",
                "..kkkkk..kkkkk..",
                "................",
                "................",
                "................",
                "................",
            ],
            {"m": GOLD_MID, "d": GOLD_DARK, "p": PARCH_MID, "k": GOLD_INK},
        ),
        "settings": (
            [
                "......bbbb......",
                "......bmmb......",
                "..bb..bmmb..bb..",
                "..bmbbmmmmbbmb..",
                "...bmmmmmmmmb...",
                "...mmmdkkkmmmd..",
                "bbbmmk....kmmbbb",
                "bmmmmk....kmmmmb",
                "bmmmmk....kmmmmb",
                "bbbmmk....kmmbbb",
                "...mmmdkkkmmmd..",
                "...bmmmmmmmmb...",
                "..bmbbmmmmbbmb..",
                "..bb..bmmb..bb..",
                "......bmmb......",
                "......bbbb......",
            ],
            {"b": GOLD_BRIGHT, "m": GOLD_MID, "d": GOLD_DARK, "k": SLATE_DEEP},
        ),
        "reroll": (
            [
                "................",
                "....bbbbbb..ss..",
                "...bb....bbsbs..",
                "..bb......bbbb..",
                "..b........bbb..",
                "..b.............",
                "................",
                ".............m..",
                "..mmm........m..",
                "..mmbm......mm..",
                "..mmbmm....mm...",
                "..m..mmmmmmm....",
                "................",
                "................",
                "................",
                "................",
            ],
            {"s": GOLD_SPEC, "b": GOLD_BRIGHT, "m": GOLD_MID},
        ),
        "reticle": (
            [
                ".......cc.......",
                ".......cc.......",
                "....cccccccc....",
                "...cc......cc...",
                "..cc........cc..",
                "..c..........c..",
                "..c....ss....c..",
                "ccc...ssss...ccc",
                "ccc...ssss...ccc",
                "..c....ss....c..",
                "..c..........c..",
                "..cc........cc..",
                "...cc......cc...",
                "....cccccccc....",
                ".......cc.......",
                ".......cc.......",
            ],
            {"c": CYAN_BRIGHT, "s": CYAN_SPEC},
        ),
        "chevrons": (
            [
                "................",
                "................",
                "..ss.....ss.....",
                "...ss.....ss....",
                "....ss.....ss...",
                ".....ss.....ss..",
                "......ss.....ss.",
                "......bb.....bb.",
                ".....bb.....bb..",
                "....bb.....bb...",
                "...bb.....bb....",
                "..bb.....bb.....",
                "................",
                "................",
                "................",
                "................",
            ],
            {"s": GOLD_SPEC, "b": GOLD_BRIGHT},
        ),
        "swords": (
            [
                "................",
                ".ss..........ss.",
                ".sss........bss.",
                "..sss......bss..",
                "...sss....bss...",
                "....sss..bss....",
                ".....ssbbss.....",
                "......sbbs......",
                ".....mmbbmm.....",
                "...mm.m..m.mm...",
                "..mm..d..d..mm..",
                "..d..........d..",
                "................",
                "................",
                "................",
                "................",
            ],
            {"s": GOLD_SPEC, "b": GOLD_BRIGHT, "m": GOLD_MID, "d": GOLD_DARK},
        ),
        "crown": (
            [
                "................",
                ".......ss.......",
                ".......ss.......",
                ".ss...smms...ss.",
                ".sms..smms..sms.",
                ".smmssmmmmssmms.",
                ".smmmmrmmrmmmms.",
                ".smmmmrmmrmmmms.",
                ".sbbbbbbbbbbbbs.",
                ".sdddddddddddds.",
                "................",
                "................",
                "................",
                "................",
                "................",
                "................",
            ],
            {"s": GOLD_SPEC, "b": GOLD_BRIGHT, "m": GOLD_MID, "d": GOLD_DARK, "r": CRIMSON_BRIGHT},
        ),
        "flag": (
            [
                "................",
                "...ss...........",
                "...sbmmmmmmmm...",
                "...sbfbbbbbbm...",
                "...sbfbbbbbmm...",
                "...sbfbbbbbm....",
                "...sbfbbbbbmm...",
                "...sbfbbbbbbm...",
                "...sbmmmmmmmm...",
                "...sb...........",
                "...sb...........",
                "...sb...........",
                "...sb...........",
                "...sd...........",
                "................",
                "................",
            ],
            {"s": GOLD_SPEC, "b": GOLD_BRIGHT, "m": GOLD_MID, "d": GOLD_DARK, "f": hex_rgba("#526b9c")},
        ),
    }

    for name, (grid, pal) in sm_icons.items():
        ic = make_canvas(16, 16)
        oy = 2 if name in ("codex", "reroll") else 0
        draw_pixel_art_grid(ic, grid, pal, ox=0, oy=oy, scale=1)
        write_png(hdir / f"icon-{name}-sm.png", ic)


# =============================================================================
# 7. Watermarks & Refined Sanctuary Vignette
# =============================================================================


def gen_watermarks_and_scenes() -> None:
    sdir = OUT_DIR / "scenes"

    # 1. Etched Table Felt Arcane Compass Sigil (384x384 -> 1:1 native)
    n = 384
    cx = cy = n / 2.0
    sig = make_canvas(n, n)
    jade_line = hex_rgba("#55b396", 72)
    jade_soft = hex_rgba("#4aa387", 44)
    jade_bright = hex_rgba("#76d4b7", 92)

    draw_circle(sig, cx, cy, 178, stroke=jade_soft, stroke_w=1.5)
    draw_circle(sig, cx, cy, 164, stroke=jade_line, stroke_w=1.8)
    draw_circle(sig, cx, cy, 138, stroke=jade_soft, stroke_w=1.3)
    draw_circle(sig, cx, cy, 88, stroke=jade_line, stroke_w=1.5)
    draw_circle(sig, cx, cy, 38, stroke=jade_bright, stroke_w=1.5)

    for i in range(36):
        ang = i * (math.tau / 36.0)
        r0 = 164 if i % 3 != 0 else 154
        r1 = 178
        draw_line(
            sig,
            int(round(cx + math.cos(ang) * r0)),
            int(round(cy + math.sin(ang) * r0)),
            int(round(cx + math.cos(ang) * r1)),
            int(round(cy + math.sin(ang) * r1)),
            jade_line if i % 3 == 0 else jade_soft,
            1,
        )
        if i % 3 == 0:
            rx = cx + math.cos(ang) * 149
            ry = cy + math.sin(ang) * 149
            fill_poly(sig, [(rx, ry - 4.5), (rx + 4.5, ry), (rx, ry + 4.5), (rx - 4.5, ry)], jade_bright)

    for offset in [0.0, math.pi / 4.0]:
        sq = [(cx + math.cos(offset + k * math.pi / 2) * 138, cy + math.sin(offset + k * math.pi / 2) * 138) for k in range(4)]
        stroke_poly(sig, sq, jade_soft, 1)

    for i in range(8):
        ang = i * (math.pi / 4.0)
        tip = 158 if i % 2 == 0 else 104
        side = 18 if i % 2 == 0 else 12
        p_tip = (cx + math.cos(ang) * tip, cy + math.sin(ang) * tip)
        p_l = (cx + math.cos(ang - 0.35) * side, cy + math.sin(ang - 0.35) * side)
        p_r = (cx + math.cos(ang + 0.35) * side, cy + math.sin(ang + 0.35) * side)
        fill_poly(sig, [(cx, cy), p_l, p_tip], hex_rgba("#6cc9ac", 38 if i % 2 == 0 else 24))
        stroke_poly(sig, [(cx, cy), p_l, p_tip, p_r], jade_line, 1)

    draw_circle(sig, cx, cy, 9, fill=jade_bright)
    write_png(sdir / "table-sigil.png", sig)

    # 2. Chronicle Sidebar Bottom Etched Compass Rose (192x192 -> 1:1 native)
    m = 192
    mc = m / 2.0
    comp = make_canvas(m, m)
    c_line = hex_rgba("#7f8eb8", 58)
    c_soft = hex_rgba("#6474a1", 34)
    draw_circle(comp, mc, mc, 80, stroke=c_soft, stroke_w=1.2)
    draw_circle(comp, mc, mc, 64, stroke=c_line, stroke_w=1.2)
    draw_circle(comp, mc, mc, 23, stroke=c_line, stroke_w=1.2)
    for i in range(8):
        ang = i * (math.pi / 4.0)
        tip = 82 if i % 2 == 0 else 53
        side = 11 if i % 2 == 0 else 7.5
        p_tip = (mc + math.cos(ang) * tip, mc + math.sin(ang) * tip)
        p_l = (mc + math.cos(ang - 0.35) * side, mc + math.sin(ang - 0.35) * side)
        p_r = (mc + math.cos(ang + 0.35) * side, mc + math.sin(ang + 0.35) * side)
        fill_poly(comp, [(mc, mc), p_l, p_tip], hex_rgba("#8da0d1", 28))
        stroke_poly(comp, [(mc, mc), p_l, p_tip, p_r], c_line, 1)
    write_png(sdir / "chronicle-compass.png", comp)

    # 3. Refined Sanctuary Between Acts Vignette (560x196 -> 1:1 native pixel scale!)
    sw, sh = 560, 196
    sc = make_canvas(sw, sh)
    cx_s = sw / 2.0

    # Deep twilight sanctuary masonry backdrop with subtle carved stone courses
    for y in range(sh):
        t = y / sh
        mortar_y = (y % 22 == 0)
        course = y // 22
        for x in range(sw):
            mortar_x = ((x + (course % 2) * 24) % 48 == 0)
            stone_var = (hash_noise((x + (course % 2) * 24) // 48, course, 19) - 0.5) * 6.0
            fine = (hash_noise(x // 2, y // 2, 13) - 0.5) * 4.0
            seam = -4.5 if (mortar_y or mortar_x) else 0.0
            r = int(np.clip(12 + t * 7 + stone_var + fine + seam, 6, 36))
            g = int(np.clip(15 + t * 10 + stone_var + fine + seam, 8, 42))
            b = int(np.clip(28 + t * 13 + stone_var * 1.2 + fine + seam, 14, 62))
            sc[y, x] = (r, g, b, 255)

    # Recessed twilight arch interior + atmospheric moonlight glow
    arch_cx, arch_cy = cx_s, 134.0
    arch_outer_r = 122.0
    arch_inner_r = 104.0
    for y in range(134):
        for x in range(int(cx_s - 126), int(cx_s + 127)):
            d = math.hypot(x + 0.5 - arch_cx, y + 0.5 - arch_cy)
            if d < arch_inner_r:
                # Deeper recessed alcove behind sigil
                rad = max(0.0, 1.0 - d / arch_inner_r)
                n_a = (hash_noise(x // 2, y // 2, 73) - 0.5) * 3.0
                sc[y, x] = (
                    int(np.clip(9 + rad * 10 + n_a, 5, 30)),
                    int(np.clip(13 + rad * 18 + n_a, 7, 45)),
                    int(np.clip(26 + rad * 26 + n_a, 14, 68)),
                    255,
                )

    add_radial_glow(sc, cx_s, 84, 145, (48, 165, 220), 60)
    add_radial_glow(sc, 148, 94, 72, (120, 88, 245), 75)
    add_radial_glow(sc, 412, 94, 72, (120, 88, 245), 75)

    # Sculpted stone arch voussoirs & brass trim
    for y in range(136):
        for x in range(int(cx_s - 128), int(cx_s + 129)):
            d = math.hypot(x + 0.5 - arch_cx, y + 0.5 - arch_cy)
            if arch_inner_r <= d <= arch_outer_r:
                ang = math.atan2(arch_cy - y, x - arch_cx)
                joint = abs((ang % (math.pi / 11.0))) < 0.028
                if abs(d - arch_inner_r) <= 1.2:
                    sc[y, x] = GOLD_MID
                elif abs(d - arch_outer_r) <= 1.2:
                    sc[y, x] = hex_rgba("#090b14")
                elif abs(d - (arch_outer_r - 2.2)) <= 1.0:
                    sc[y, x] = hex_rgba("#4e5982")
                elif joint:
                    sc[y, x] = hex_rgba("#121626")
                else:
                    stone_tint = 4 if (x + y) < 320 else -3
                    sc[y, x] = (
                        int(np.clip(32 + stone_tint, 18, 52)),
                        int(np.clip(38 + stone_tint, 22, 60)),
                        int(np.clip(62 + stone_tint, 34, 88)),
                        255,
                    )

    # Keystone crest at arch apex
    keystone = [(cx_s - 9, 10), (cx_s + 9, 10), (cx_s + 6, 31), (cx_s - 6, 31)]
    fill_poly(sc, keystone, hex_rgba("#2b3252"))
    stroke_poly(sc, keystone, GOLD_MID, 1)
    fill_poly(sc, [(cx_s, 15), (cx_s + 3, 20), (cx_s, 25), (cx_s - 3, 20)], GOLD_BRIGHT)

    # Fluted flanking stone pillars supporting the arch
    for px0 in [156, 376]:
        fill_rect(sc, px0, 128, 28, 12, hex_rgba("#2b3252"))
        fill_rect(sc, px0 + 3, 134, 22, 24, hex_rgba("#1d233a"))
        for flute in [6, 11, 16]:
            fill_rect(sc, px0 + flute, 134, 2, 24, hex_rgba("#121628"))
        fill_rect(sc, px0, 128, 28, 2, GOLD_MID)
        fill_rect(sc, px0 + 1, 128, 26, 1, GOLD_BRIGHT)

    # Carved Obsidian Altar Table in clean perspective
    altar_top = [(102, 132), (458, 132), (508, 170), (52, 170)]
    fill_poly(sc, altar_top, hex_rgba("#111626"))
    # Perspective specular sheen on polished obsidian
    fill_poly(sc, [(112, 134), (448, 134), (464, 144), (96, 144)], hex_rgba("#1b2238", 160))
    stroke_poly(sc, altar_top, GOLD_MID, 1)

    # Woven Emerald Felt Runner on the altar with double gold border
    runner = [(154, 138), (406, 138), (434, 164), (126, 164)]
    fill_poly(sc, runner, FELT_MID)
    for y in range(138, 164):
        for x in range(126, 434):
            if sc[y, x, 0] == FELT_MID[0] and sc[y, x, 1] == FELT_MID[1]:
                weave = 3 if ((x + y) % 4 == 0) else (-2 if (x - y) % 4 == 0 else 0)
                # Subtle cyan-gold light pool under center sigil
                dist_c = math.hypot((x - cx_s) / 95.0, (y - 150.0) / 14.0)
                glow_c = max(0.0, 1.0 - dist_c) * 14.0
                sc[y, x] = (
                    int(np.clip(14 + weave + glow_c * 0.7, 6, 48)),
                    int(np.clip(58 + weave + glow_c * 1.1, 20, 96)),
                    int(np.clip(48 + weave + glow_c * 0.9, 16, 82)),
                    255,
                )
    stroke_poly(sc, runner, GOLD_DARK, 1)
    inner_run = [(160, 140), (400, 140), (424, 162), (136, 162)]
    stroke_poly(sc, inner_run, hex_rgba("#bfa054", 130), 1)

    # Beveled Altar Front Apron & Brass Trim
    fill_rect(sc, 52, 170, 456, 26, hex_rgba("#0c101d"))
    fill_rect(sc, 52, 170, 456, 3, GOLD_DARK)
    fill_rect(sc, 53, 170, 454, 1, GOLD_BRIGHT)
    fill_rect(sc, 78, 176, 404, 15, hex_rgba("#080b14"))
    fill_rect(sc, 78, 176, 404, 1, hex_rgba("#6c5425", 180))
    # Brass corner brackets on front apron
    for bx in [58, 486]:
        fill_rect(sc, bx, 174, 16, 18, GOLD_DARK)
        fill_rect(sc, bx + 2, 176, 12, 14, hex_rgba("#14192b"))
        fill_rect(sc, bx + 5, 180, 6, 6, GOLD_MID)
        set_px(sc, bx + 7, 182, GOLD_SPEC)

    # Floating Intricate Arcane Compass Sigil above altar center
    sy_c = 84.0
    add_radial_glow(sc, cx_s, sy_c, 44, (240, 200, 95), 95)
    draw_circle(sc, cx_s, sy_c, 36, stroke=hex_rgba("#6fdcff", 165), stroke_w=1.4)
    draw_circle(sc, cx_s, sy_c, 28, stroke=hex_rgba("#4ec5f0", 120), stroke_w=1.0)
    draw_circle(sc, cx_s, sy_c, 22, stroke=GOLD_BRIGHT, stroke_w=1.3)
    # 12 degree ticks around sigil ring
    for i in range(12):
        ang = i * (math.tau / 12.0)
        draw_line(
            sc,
            int(round(cx_s + math.cos(ang) * 32)),
            int(round(sy_c + math.sin(ang) * 32)),
            int(round(cx_s + math.cos(ang) * 36)),
            int(round(sy_c + math.sin(ang) * 36)),
            CYAN_SPEC,
            1,
        )
    # Diagonal secondary star
    d_star = []
    for i in range(8):
        ang = math.pi / 4 + i * math.pi / 4
        rad = 22.0 if i % 2 == 0 else 7.0
        d_star.append((cx_s + math.cos(ang) * rad, sy_c + math.sin(ang) * rad))
    fill_poly(sc, d_star, hex_rgba("#9c722c", 220))
    stroke_poly(sc, d_star, GOLD_BRIGHT, 1)
    # Slender primary 4-point compass star
    star = [
        (cx_s, sy_c - 32),
        (cx_s + 4.5, sy_c - 5.5),
        (cx_s + 28, sy_c),
        (cx_s + 4.5, sy_c + 5.5),
        (cx_s, sy_c + 32),
        (cx_s - 4.5, sy_c + 5.5),
        (cx_s - 28, sy_c),
        (cx_s - 4.5, sy_c - 5.5),
    ]
    fill_poly(sc, star, GOLD_MID)
    fill_poly(sc, [(cx_s, sy_c - 29), (cx_s + 2.5, sy_c - 4.5), (cx_s + 24, sy_c), (cx_s, sy_c), (cx_s - 24, sy_c), (cx_s - 2.5, sy_c - 4.5)], GOLD_BRIGHT)
    stroke_poly(sc, star, GOLD_SPEC, 1)
    draw_circle(sc, cx_s, sy_c, 4.8, fill=PURPLE_DEEP, stroke=GOLD_SPEC, stroke_w=1.1)
    draw_circle(sc, cx_s, sy_c, 2.4, fill=CYAN_SPEC)

    # Sculpted Twin Arcane Candles & Brass Sconces on Altar Left & Right
    for cx_c in [148, 412]:
        # Soft light pool on obsidian surface
        add_radial_glow(sc, cx_c, 146, 26, (90, 195, 255), 55)
        # Brass candlestick base
        fill_rect(sc, cx_c - 10, 142, 20, 4, GOLD_MID)
        fill_rect(sc, cx_c - 9, 142, 18, 1, GOLD_SPEC)
        fill_rect(sc, cx_c - 6, 138, 12, 4, GOLD_DARK)
        fill_rect(sc, cx_c - 8, 135, 16, 3, GOLD_BRIGHT)
        # Melted purple wax column + drips
        fill_rect(sc, cx_c - 5, 108, 10, 27, hex_rgba("#38314c"))
        fill_rect(sc, cx_c - 4, 108, 3, 27, hex_rgba("#584c73"))
        fill_rect(sc, cx_c + 2, 108, 3, 27, hex_rgba("#241e36"))
        fill_rect(sc, cx_c - 5, 108, 10, 2, hex_rgba("#7c6f9c"))
        fill_rect(sc, cx_c - 4, 110, 2, 9, hex_rgba("#6e618c"))
        fill_rect(sc, cx_c + 1, 110, 2, 6, hex_rgba("#4c4268"))
        # Wick + layered cyan-violet flame
        fill_rect(sc, cx_c - 1, 105, 2, 3, hex_rgba("#1e1628"))
        fill_poly(sc, [(cx_c, 85), (cx_c + 5, 96), (cx_c + 4, 103), (cx_c, 105), (cx_c - 4, 103), (cx_c - 5, 96)], hex_rgba("#b77bff"))
        fill_poly(sc, [(cx_c, 90), (cx_c + 3, 98), (cx_c, 104), (cx_c - 3, 98)], CYAN_BRIGHT)
        fill_rect(sc, cx_c - 1, 97, 2, 5, CYAN_SPEC)

    # Clean beveled gold vignette frame border
    for x in range(sw):
        set_px(sc, x, 0, GOLD_DARK)
        set_px(sc, x, 1, GOLD_MID)
        set_px(sc, x, sh - 2, GOLD_DARK)
        set_px(sc, x, sh - 1, hex_rgba("#2b1e08"))
    for y in range(sh):
        set_px(sc, 0, y, GOLD_DARK)
        set_px(sc, 1, y, GOLD_MID)
        set_px(sc, sw - 2, y, GOLD_DARK)
        set_px(sc, sw - 1, y, hex_rgba("#2b1e08"))

    write_png(sdir / "sanctuary-altar.png", sc)

    # 4. Event Choice Medallions (48x48)
    e1 = make_medallion_base("information", 48)
    add_radial_glow(e1, 24, 24, 14, (75, 210, 255), 100)
    for deg in range(-140, -15, 4):
        r = math.radians(deg)
        fill_rect(e1, int(round(24 + math.cos(r) * 11)), int(round(24 + math.sin(r) * 11)), 2, 2, CYAN_BRIGHT)
    for deg in range(40, 165, 4):
        r = math.radians(deg)
        fill_rect(e1, int(round(24 + math.cos(r) * 11)), int(round(24 + math.sin(r) * 11)), 2, 2, GOLD_BRIGHT)
    fill_poly(e1, [(36, 20), (31, 14), (37, 13)], CYAN_SPEC)
    fill_poly(e1, [(12, 28), (17, 34), (11, 35)], GOLD_SPEC)
    write_png(sdir / "event-reroll.png", e1)

    e2 = make_medallion_base("protection", 48)
    add_radial_glow(e2, 24, 24, 14, (230, 65, 90), 90)
    hmask = np.zeros((24, 24), dtype=bool)
    for y in range(24):
        ny = -((y + 0.5) / 24.0 * 2.35 - 1.15)
        for x in range(24):
            nx = (x + 0.5) / 24.0 * 2.35 - 1.17
            if (nx * nx + ny * ny - 0.56) ** 3 - (nx * nx) * (ny ** 3) * 1.15 <= 0:
                hmask[y, x] = True
    hs = shade_suit_mask(hmask, CRIMSON_MID, hex_rgba("#ff8fa0"), CRIMSON_DARK, CRIMSON_BRIGHT)
    for y in range(24):
        for x in range(24):
            if hs[y, x, 3] > 0:
                blend_px(e2, 12 + x, 13 + y, tuple(hs[y, x]))
    write_png(sdir / "event-vital.png", e2)

    e3 = make_medallion_base("information", 48)
    add_radial_glow(e3, 24, 24, 14, (90, 215, 255), 100)
    fill_poly(e3, [(11, 24), (18, 16), (30, 16), (37, 24), (30, 32), (18, 32)], CYAN_DEEP)
    stroke_poly(e3, [(11, 24), (18, 16), (30, 16), (37, 24), (30, 32), (18, 32)], GOLD_BRIGHT, 2)
    draw_circle(e3, 24, 24, 5.2, fill=CYAN_BRIGHT, stroke=CYAN_SPEC, stroke_w=1.0)
    fill_rect(e3, 23, 21, 2, 6, SLATE_DEEP)
    write_png(sdir / "event-scout.png", e3)

    e4 = make_medallion_base("interference", 48)
    add_radial_glow(e4, 24, 24, 14, (195, 110, 255), 105)
    star4 = [(24, 10), (27, 21), (37, 24), (27, 27), (24, 38), (21, 27), (11, 24), (21, 21)]
    fill_poly(e4, star4, VIOLET_BRIGHT)
    stroke_poly(e4, star4, VIOLET_SPEC, 1)
    draw_circle(e4, 24, 24, 3.2, fill=GOLD_SPEC)
    write_png(sdir / "event-altar.png", e4)


def gen_contact_sheet(out_path: Path | None = None) -> Path:
    """Render an audit contact sheet of pixel assets at 1:1 native display scales."""
    cw, ch = 840, 520
    sheet = make_canvas(cw, ch, hex_rgba("#0d111e"))

    def place(rel: str, ox: int, oy: int, scale: int = 1) -> None:
        arr = read_png(OUT_DIR / rel)
        h, w, _ = arr.shape
        if scale > 1:
            arr = np.repeat(np.repeat(arr, scale, axis=0), scale, axis=1)
            h *= scale
            w *= scale
        for y in range(h):
            for x in range(w):
                if 0 <= ox + x < cw and 0 <= oy + y < ch:
                    blend_px(sheet, ox + x, oy + y, tuple(arr[y, x]))

    # Row 1: Cards + Suits (32px + 12px) + Crest + Gems + Hearts + Skull + Candle
    place("cards/card-back.png", 16, 16, 1)
    place("cards/card-deck-stack.png", 108, 12, 1)
    place("cards/card-face.png", 208, 16, 1)
    place("cards/suit-S.png", 232, 56, 1)
    place("cards/suit-H.png", 304, 24, 1)
    place("cards/suit-D.png", 344, 24, 1)
    place("cards/suit-C.png", 384, 24, 1)
    place("cards/suit-S.png", 424, 24, 1)
    place("cards/suit-H-sm.png", 314, 68, 1)
    place("cards/suit-D-sm.png", 354, 68, 1)
    place("cards/suit-C-sm.png", 394, 68, 1)
    place("cards/suit-S-sm.png", 434, 68, 1)
    place("hud/brand-crest.png", 476, 16, 1)
    place("hud/brand-crest-sm.png", 492, 88, 1)
    place("hud/arcana-gem-full.png", 554, 22, 1)
    place("hud/arcana-gem-empty.png", 582, 22, 1)
    place("hud/arcana-gem-sm.png", 612, 26, 1)
    place("hud/heart-full.png", 636, 25, 1)
    place("hud/heart-empty.png", 662, 25, 1)
    place("hud/boss-skull.png", 690, 22, 1)
    place("hud/candle-arcane.png", 786, 14, 1)

    # Row 1b: 16x16 Micro HUD Icons
    for i, ic in enumerate(["codex", "settings", "reroll", "reticle", "chevrons", "swords", "crown", "flag"]):
        place(f"hud/icon-{ic}-sm.png", 554 + i * 22, 62, 1)
        place(f"hud/icon-{ic}.png", 550 + i * 28, 90, 1)

    # Row 2: All 12 Power Medallions (48x48, 32x32, and 16x16)
    powers = [
        "transmutacao", "escolha_arcana", "reescrever_destino", "eco_do_passado",
        "olho_arcano", "pressagio", "oraculo", "escudo_arcano",
        "ancora", "silencio", "desorientar", "espelho",
    ]
    for i, pid in enumerate(powers):
        place(f"powers/{pid}.png", 16 + i * 64, 148, 1)
        place(f"powers/{pid}-md.png", 24 + i * 64, 202, 1)
        place(f"powers/{pid}-sm.png", 32 + i * 64, 240, 1)

    # Row 3: Archetype Shields + Frames
    archs = ["sentinela", "calculista", "alquimista", "trapaceiro", "boss"]
    for i, aid in enumerate(archs):
        place(f"archetypes/{aid}.png", 16 + i * 66, 270, 1)
        place(f"archetypes/{aid}-sm.png", 23 + i * 66, 342, 1)

    place("frames/frame-table-brass.png", 360, 270, 1)
    place("frames/frame-power-manipulation.png", 452, 270, 1)
    place("frames/frame-power-information.png", 526, 270, 1)
    place("frames/frame-power-protection.png", 600, 270, 1)
    place("frames/frame-power-interference.png", 674, 270, 1)
    place("frames/frame-panel-gold.png", 748, 270, 1)

    # Row 4: Phase Banners + Buttons + Laurels + Event Medallions + Sanctuary
    place("frames/frame-phase-active.png", 360, 356, 1)
    place("frames/frame-phase-idle.png", 454, 356, 1)
    place("frames/frame-btn-gold.png", 548, 350, 1)
    place("frames/frame-btn-slate.png", 606, 350, 1)
    place("frames/frame-btn-arcane.png", 664, 350, 1)
    place("frames/frame-plaque-gold.png", 722, 350, 1)
    place("hud/laurel-left.png", 360, 404, 1)
    place("hud/laurel-right.png", 384, 404, 1)
    place("scenes/event-reroll.png", 420, 404, 1)
    place("scenes/event-vital.png", 476, 404, 1)
    place("scenes/event-scout.png", 532, 404, 1)
    place("scenes/event-altar.png", 588, 404, 1)

    target = out_path or (OUT_DIR.parent.parent.parent / "reports" / "pixel-assets-contact-sheet.png")
    write_png(target, sheet)
    return target


def main() -> None:
    gen_felt_tile()
    gen_wood_surround_tile()
    gen_slate_panel_tile()
    gen_parchment_tile()
    gen_frames()
    gen_cards()
    gen_suits()
    gen_power_medallions()
    gen_archetype_shields()
    gen_hud_sprites()
    gen_watermarks_and_scenes()
    files = list(OUT_DIR.rglob("*.png"))
    print(f"[OK] Generated {len(files)} original pixel-art PNG assets in {OUT_DIR}")


if __name__ == "__main__":
    main()
