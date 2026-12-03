"""Structural and dimensional integrity tests for deterministic pixel-art assets."""

from pathlib import Path
import struct
import zlib

PIXEL_ROOT = Path(__file__).resolve().parents[1] / "frontend" / "src" / "assets" / "pixel"

EXPECTED_DIMENSIONS: dict[str, tuple[int, int]] = {
    # Power medallions (full, medium, compact)
    "powers/transmutacao.png": (48, 48),
    "powers/transmutacao-md.png": (32, 32),
    "powers/transmutacao-sm.png": (16, 16),
    "powers/escolha_arcana.png": (48, 48),
    "powers/escolha_arcana-md.png": (32, 32),
    "powers/escolha_arcana-sm.png": (16, 16),
    "powers/reescrever_destino.png": (48, 48),
    "powers/reescrever_destino-md.png": (32, 32),
    "powers/reescrever_destino-sm.png": (16, 16),
    "powers/eco_do_passado.png": (48, 48),
    "powers/eco_do_passado-md.png": (32, 32),
    "powers/eco_do_passado-sm.png": (16, 16),
    "powers/olho_arcano.png": (48, 48),
    "powers/olho_arcano-md.png": (32, 32),
    "powers/olho_arcano-sm.png": (16, 16),
    "powers/pressagio.png": (48, 48),
    "powers/pressagio-md.png": (32, 32),
    "powers/pressagio-sm.png": (16, 16),
    "powers/oraculo.png": (48, 48),
    "powers/oraculo-md.png": (32, 32),
    "powers/oraculo-sm.png": (16, 16),
    "powers/escudo_arcano.png": (48, 48),
    "powers/escudo_arcano-md.png": (32, 32),
    "powers/escudo_arcano-sm.png": (16, 16),
    "powers/ancora.png": (48, 48),
    "powers/ancora-md.png": (32, 32),
    "powers/ancora-sm.png": (16, 16),
    "powers/silencio.png": (48, 48),
    "powers/silencio-md.png": (32, 32),
    "powers/silencio-sm.png": (16, 16),
    "powers/desorientar.png": (48, 48),
    "powers/desorientar-md.png": (32, 32),
    "powers/desorientar-sm.png": (16, 16),
    "powers/espelho.png": (48, 48),
    "powers/espelho-md.png": (32, 32),
    "powers/espelho-sm.png": (16, 16),
    "powers/investida_arcana.png": (48, 48),
    "powers/investida_arcana-md.png": (32, 32),
    "powers/investida_arcana-sm.png": (16, 16),
    "powers/catalisador.png": (48, 48),
    "powers/catalisador-md.png": (32, 32),
    "powers/catalisador-sm.png": (16, 16),
    "powers/pacto_arcano.png": (48, 48),
    "powers/pacto_arcano-md.png": (32, 32),
    "powers/pacto_arcano-sm.png": (16, 16),
    "powers/marca_do_destino.png": (48, 48),
    "powers/marca_do_destino-md.png": (32, 32),
    "powers/marca_do_destino-sm.png": (16, 16),
    "powers/dissipacao.png": (48, 48),
    "powers/dissipacao-md.png": (32, 32),
    "powers/dissipacao-sm.png": (16, 16),
    "powers/transposicao_arcana.png": (48, 48),
    "powers/transposicao_arcana-md.png": (32, 32),
    "powers/transposicao_arcana-sm.png": (16, 16),
    # Archetype crests (full + compact)
    "archetypes/calculista.png": (56, 64),
    "archetypes/calculista-sm.png": (42, 48),
    "archetypes/trapaceiro.png": (56, 64),
    "archetypes/trapaceiro-sm.png": (42, 48),
    "archetypes/alquimista.png": (56, 64),
    "archetypes/alquimista-sm.png": (42, 48),
    "archetypes/sentinela.png": (56, 64),
    "archetypes/sentinela-sm.png": (42, 48),
    "archetypes/boss.png": (56, 64),
    "archetypes/boss-sm.png": (42, 48),
    # Cards, suits, court glyphs
    "cards/card-face.png": (80, 112),
    "cards/card-back.png": (80, 112),
    "cards/card-back-compact.png": (68, 96),
    "cards/card-back-lg.png": (88, 124),
    "cards/card-deck-stack.png": (88, 124),
    "cards/card-deck-stack-compact.png": (76, 108),
    "cards/suit-C.png": (32, 32),
    "cards/suit-C-md.png": (24, 24),
    "cards/suit-C-sm.png": (12, 12),
    "cards/suit-C-xs.png": (10, 10),
    "cards/suit-D.png": (32, 32),
    "cards/suit-D-md.png": (24, 24),
    "cards/suit-D-sm.png": (12, 12),
    "cards/suit-D-xs.png": (10, 10),
    "cards/suit-H.png": (32, 32),
    "cards/suit-H-md.png": (24, 24),
    "cards/suit-H-sm.png": (12, 12),
    "cards/suit-H-xs.png": (10, 10),
    "cards/suit-S.png": (32, 32),
    "cards/suit-S-md.png": (24, 24),
    "cards/suit-S-sm.png": (12, 12),
    "cards/suit-S-xs.png": (10, 10),
    "cards/court-J.png": (40, 40),
    "cards/court-J-sm.png": (32, 32),
    "cards/court-Q.png": (40, 40),
    "cards/court-Q-sm.png": (32, 32),
    "cards/court-K.png": (40, 40),
    "cards/court-K-sm.png": (32, 32),
    # 9-slice frames
    "frames/frame-panel-gold.png": (64, 64),
    "frames/frame-table-brass.png": (80, 80),
    "frames/frame-card-face.png": (48, 48),
    "frames/frame-plaque-gold.png": (48, 48),
    "frames/frame-btn-gold.png": (48, 48),
    "frames/frame-btn-gold-hover.png": (48, 48),
    "frames/frame-btn-arcane.png": (48, 48),
    "frames/frame-btn-slate.png": (48, 48),
    "frames/frame-phase-active.png": (84, 28),
    "frames/frame-phase-idle.png": (84, 28),
    "frames/frame-power-manipulation.png": (64, 64),
    "frames/frame-power-information.png": (64, 64),
    "frames/frame-power-protection.png": (64, 64),
    "frames/frame-power-interference.png": (64, 64),
    "frames/frame-power-selected.png": (64, 64),
    # HUD glyphs
    "hud/brand-crest.png": (64, 64),
    "hud/brand-crest-sm.png": (32, 32),
    "hud/arcana-gem-full.png": (22, 22),
    "hud/arcana-gem-empty.png": (22, 22),
    "hud/arcana-gem-sm.png": (14, 14),
    "hud/heart-full.png": (18, 16),
    "hud/heart-empty.png": (18, 16),
    "hud/laurel-left.png": (16, 32),
    "hud/laurel-right.png": (16, 32),
    "hud/boss-skull.png": (22, 22),
    "hud/candle-arcane.png": (36, 104),
    "hud/icon-settings.png": (24, 24),
    "hud/icon-settings-sm.png": (16, 16),
    "hud/icon-codex.png": (24, 24),
    "hud/icon-codex-sm.png": (16, 16),
    "hud/icon-crown.png": (24, 24),
    "hud/icon-crown-sm.png": (16, 16),
    "hud/icon-swords.png": (24, 24),
    "hud/icon-swords-sm.png": (16, 16),
    "hud/icon-reroll.png": (24, 24),
    "hud/icon-reroll-sm.png": (16, 16),
    "hud/icon-flag.png": (24, 24),
    "hud/icon-flag-sm.png": (16, 16),
    "hud/icon-reticle.png": (24, 24),
    "hud/icon-reticle-sm.png": (16, 16),
    "hud/icon-chevrons.png": (24, 24),
    "hud/icon-chevrons-sm.png": (16, 16),
    # Scenes & seamless textures
    "scenes/table-sigil.png": (384, 384),
    "scenes/chronicle-compass.png": (192, 192),
    "scenes/sanctuary-altar.png": (560, 196),
    "scenes/event-altar.png": (48, 48),
    "scenes/event-reroll.png": (48, 48),
    "scenes/event-scout.png": (48, 48),
    "scenes/event-vital.png": (48, 48),
    "textures/felt-tile.png": (128, 128),
    "textures/wood-tile.png": (128, 128),
    "textures/parchment-tile.png": (96, 96),
    "textures/slate-tile.png": (128, 128),
}


def _decode_rgba_png(path: Path) -> tuple[int, int, list[bytes]]:
    raw = path.read_bytes()
    assert raw[:8] == b"\x89PNG\r\n\x1a\n", f"Invalid PNG header: {path}"
    pos = 8
    width = height = 0
    idat_parts: list[bytes] = []
    while pos < len(raw):
        length = struct.unpack(">I", raw[pos : pos + 4])[0]
        ctype = raw[pos + 4 : pos + 8]
        data = raw[pos + 8 : pos + 8 + length]
        if ctype == b"IHDR":
            width, height, bit_depth, color_type, comp, flt, interlace = struct.unpack(">IIBBBBB", data)
            assert (bit_depth, color_type, comp, flt, interlace) == (8, 6, 0, 0, 0), f"Unsupported PNG format in {path}"
        elif ctype == b"IDAT":
            idat_parts.append(data)
        elif ctype == b"IEND":
            break
        pos += 12 + length
    decompressed = zlib.decompress(b"".join(idat_parts))
    stride = 1 + width * 4
    rows: list[bytes] = []
    for y in range(height):
        start = y * stride
        assert decompressed[start] == 0, f"Expected filter byte 0 in {path}"
        rows.append(decompressed[start + 1 : start + stride])
    return width, height, rows


def test_pixel_asset_inventory_dimensions_and_non_empty_content():
    actual = {p.relative_to(PIXEL_ROOT).as_posix() for p in PIXEL_ROOT.rglob("*.png")}
    assert actual == set(EXPECTED_DIMENSIONS.keys()), (
        f"Asset inventory drift: missing={set(EXPECTED_DIMENSIONS) - actual}, extra={actual - set(EXPECTED_DIMENSIONS)}"
    )
    for rel, (exp_w, exp_h) in EXPECTED_DIMENSIONS.items():
        w, h, rows = _decode_rgba_png(PIXEL_ROOT / rel)
        assert (w, h) == (exp_w, exp_h), f"{rel} rendered {w}x{h}, expected {exp_w}x{exp_h}"
        opaque = 0
        min_x, max_x, min_y, max_y = w, -1, h, -1
        for y, row in enumerate(rows):
            for x in range(w):
                a = row[x * 4 + 3]
                if a > 20:
                    opaque += 1
                    min_x = min(min_x, x)
                    max_x = max(max_x, x)
                    min_y = min(min_y, y)
                    max_y = max(max_y, y)
        assert opaque > 0, f"{rel} has no visible pixels"
        if rel.startswith(("powers/", "hud/icon-", "cards/suit-")):
            span_w = max_x - min_x + 1
            span_h = max_y - min_y + 1
            assert span_w >= w // 2 and span_h >= h // 2, f"{rel} glyph content too small ({span_w}x{span_h} in {w}x{h})"


def test_chamfered_frames_and_textures_integrity():
    chamfered = [
        ("frames/frame-panel-gold.png", 8),
        ("frames/frame-btn-gold.png", 4),
        ("frames/frame-btn-arcane.png", 4),
        ("frames/frame-btn-slate.png", 4),
        ("frames/frame-power-selected.png", 7),
    ]
    for rel, chamfer in chamfered:
        w, h, rows = _decode_rgba_png(PIXEL_ROOT / rel)
        # Outer chamfer corners must remain transparent; interior center must be non-transparent (or filled backdrop)
        assert rows[0][3] == 0 and rows[0][(w - 1) * 4 + 3] == 0, f"{rel} top chamfer corners should be transparent"
        assert rows[h - 1][3] == 0 and rows[h - 1][(w - 1) * 4 + 3] == 0, f"{rel} bottom chamfer corners should be transparent"
        # Top straight edge pixel just inside chamfer must be crisp opaque
        assert rows[0][chamfer * 4 + 3] >= 230, f"{rel} top border broken at x={chamfer}"

    # Tileable textures must be fully opaque across all pixels
    for rel in ("textures/felt-tile.png", "textures/wood-tile.png", "textures/parchment-tile.png", "textures/slate-tile.png"):
        w, h, rows = _decode_rgba_png(PIXEL_ROOT / rel)
        alphas = {rows[y][x * 4 + 3] for y in range(h) for x in range(w)}
        assert alphas == {255}, f"{rel} texture must be 100% opaque, got alphas {alphas}"
