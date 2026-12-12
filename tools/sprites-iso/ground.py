"""Flat 64x32 ground tiles, 1x1 decor, and the overlays drawn on top of a building."""

from __future__ import annotations

from iso import Iso, selout
from palette import (ASPHALT, CONCRETE, CRIMSON, GLASS, INK, LANE, LEAF, LIT, PAVE, STONE, TRUNK, WHITE, WOOD)
from pix import text, text_width


def _h(*k: int) -> int:
    v = 2166136261
    for n in k:
        v = ((v ^ (n & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    return v


def uv(x: int, y: int) -> tuple[float, float]:
    """Tile-local (u, v) in 0..32 for a pixel of a 64x32 ground tile."""
    a = x + 0.5 - 32
    b = 2 * (y + 0.5)
    return (a + b) / 2, (b - a) / 2


def tile(fill) -> Iso:
    s = Iso(1, 32)
    s.top(0, 0, 32, 32, 0, lambda x, y: fill(x, y, *uv(x, y)))
    return s


def g_grass() -> Iso:
    def f(x, y, u, v):
        n = _h(x, y) % 23
        if n == 0:
            return LEAF[4]
        if n < 3:
            return LEAF[3]
        if n < 5:
            return LEAF[1]
        return LEAF[2] if (x // 2 + y) % 7 else LEAF[3]
    s = tile(f)
    # a few tufts and a flower
    for (x, y) in ((20, 12), (40, 18), (30, 24)):
        s.p(x, y, LEAF[4])
        s.p(x + 1, y - 1, LEAF[4])
    s.p(44, 13, "#ffd35c")
    s.p(18, 18, "#ff7fb0")
    return s


def g_plaza() -> Iso:
    def f(x, y, u, v):
        # stone flags laid on the iso grid, 8 units square, offset every other row
        fu = (u + (4 if int(v // 8) % 2 else 0)) % 8
        fv = v % 8
        if fu < 0.9 or fv < 0.9:
            return "#766446"
        if _h(int(u // 8), int(v // 8)) % 5 == 0:
            return STONE[3]
        return STONE[2]
    return tile(f)


def _road(axis: str):
    """Road running along tile u ('x') or v ('y'): pavements on both edges, dashed centre line."""
    def f(x, y, u, v):
        a, b = (u, v) if axis == "x" else (v, u)  # a: along the road, b: across it
        if b < 5 or b > 27:
            return PAVE[4] if (b < 1.2 or b > 30.8) else (PAVE[2] if int(a // 4) % 2 else PAVE[3])
        if b < 6 or b > 26:
            return PAVE[4] if b < 6 else ASPHALT[0]
        if 15.2 < b < 16.8 and int(a // 6) % 2 == 0:
            return LANE
        n = _h(x, y, 3) % 19
        return ASPHALT[3] if n == 0 else ASPHALT[1] if n == 1 else ASPHALT[2]
    return f


def g_road_x() -> Iso:
    return tile(_road("x"))


def g_road_y() -> Iso:
    return tile(_road("y"))


def g_road_cross() -> Iso:
    def f(x, y, u, v):
        cu, cv = min(u, 32 - u), min(v, 32 - v)
        if cu < 5 and cv < 5:
            return PAVE[3] if (cu > 1.2 and cv > 1.2) else PAVE[4]  # pavement corners
        # zebra crossings on all four arms
        if cu < 5 or cv < 5:
            along = v if cu < 5 else u
            return WHITE if int(along // 2.5) % 2 == 0 else ASPHALT[2]
        n = _h(x, y, 5) % 19
        return ASPHALT[3] if n == 0 else ASPHALT[2]
    return tile(f)


def g_water() -> Iso:
    def f(x, y, u, v):
        w = (x + 2 * y) % 16
        n = _h(x // 3, y, 9) % 11
        if n == 0 and w < 5:
            return "#7fb6d8"
        if n == 1:
            return "#2a5578"
        return "#1f4466" if (y // 2) % 3 else "#24507a"
    return tile(f)


def g_quay() -> Iso:
    def f(x, y, u, v):
        # dock edge along the front-left (v = 32) side: yellow safety line and kerb
        if v > 30:
            return CONCRETE[0]
        if v > 28.5:
            return "#e3b341" if int(u // 3) % 2 == 0 else INK
        fu, fv = u % 8, v % 8
        if fu < 0.9 or fv < 0.9:
            return CONCRETE[1]
        return CONCRETE[2] if _h(int(u // 8), int(v // 8)) % 4 else CONCRETE[3]
    s = tile(f)
    # mooring bollards
    for (u, v) in ((8, 26), (24, 26)):
        x, y = s.P(u, v, 0)
        x, y = int(x), int(y)
        s.rect(x - 1, y - 3, 3, 3, INK)
        s.hl(x - 1, y - 4, 3, "#3a4252")
        s.p(x - 1, y - 3, "#566074")
    return s


def g_lot() -> Iso:
    def f(x, y, u, v):
        n = _h(x, y, 11) % 13
        if n == 0:
            return LEAF[3]
        if n == 1:
            return "#5d5446"
        if n == 2:
            return "#3a342b"
        return "#4a4236"
    s = tile(f)
    # chain-link fence along the two front edges (stays inside the 32 rows)
    for k in range(0, 31):
        for (u, v) in ((k + 1, 31), (31, k + 1)):
            x, y = s.P(u, v, 0)
            x, y = int(x), int(y) - 1
            post = k % 8 == 0
            for zz in range(1, 6):
                if post or (zz in (5,)) or ((x + zz) % 2 == 0 and zz > 1):
                    s.p(x, y - zz, "#8a92a5" if post or zz == 5 else "#5d6478")
    return s


# ---------------------------------------------------------------- decor (1x1)

def d_tree() -> Iso:
    s = Iso(1, 60)
    cx, cy = s.P(16, 16, 0)
    cx, cy = int(cx), int(cy)
    s.ellipse(cx, cy - 1, 8, "#00000040")
    s.rect(cx - 1, cy - 14, 3, 14, TRUNK[1])
    s.vl(cx - 1, cy - 14, 14, TRUNK[2])
    s.vl(cx + 1, cy - 14, 14, TRUNK[0])
    # layered canopy blobs
    for (ox, oy, r) in ((0, -26, 11), (-6, -20, 8), (6, -19, 8), (0, -34, 7)):
        for y in range(-r, r + 1):
            for x in range(-r, r + 1):
                d = (x * x + y * y * 1.25) / (r * r)
                if d <= 1:
                    t = (x + y) / r
                    c = LEAF[4] if t < -1.1 else LEAF[3] if t < -0.3 else LEAF[2] if t < 0.7 else LEAF[1]
                    if _h(x + ox, y + oy) % 11 == 0 and c != LEAF[1]:
                        c = LEAF[3] if c == LEAF[2] else LEAF[2]
                    s.p(cx + ox + x, cy + oy + y, c)
    selout(s, 0.45)
    return s


def d_lamp() -> Iso:
    s = Iso(1, 64)
    cx, cy = s.P(16, 16, 0)
    cx, cy = int(cx), int(cy)
    # pool of light on the ground
    s.ellipse(cx, cy - 1, 14, "#ffc96722")
    s.ellipse(cx, cy - 1, 8, "#ffc96733")
    s.rect(cx - 1, cy - 3, 3, 3, "#2a3040")
    s.vl(cx, cy - 34, 32, "#3a4252")
    s.vl(cx - 1, cy - 30, 26, "#2a3040")
    s.hl(cx - 3, cy - 36, 7, INK)
    s.rect(cx - 2, cy - 35, 5, 3, LIT[2])
    s.hl(cx - 2, cy - 35, 5, LIT[3])
    s.p(cx, cy - 37, INK)
    # glow halo
    for (dx, dy) in ((-4, -34), (4, -34), (-3, -31), (3, -31), (0, -39)):
        s.p(cx + dx, cy + dy, "#ffc96766")
    return s


def d_bench() -> Iso:
    s = Iso(1, 40)
    # seat along u, legs, back rest
    s.box(8, 15, 24, 19, 4, 1, WOOD[3], WOOD[2], WOOD[1])
    s.box(8, 14, 24, 15, 4, 6, WOOD[2], WOOD[2], WOOD[1])
    for u in (9, 22):
        s.box(u, 17, u + 1, 18, 0, 4, INK, "#3a4252", INK)
    selout(s, 0.4)
    return s


# ---------------------------------------------------------------- overlays

def ov_tolet() -> Iso:
    """A TO LET board planted in front of the left wall, facing the viewer."""
    s = Iso(1, 48)
    tw = text_width("TO LET")
    bx, by = 6, 24
    s.vl(bx + 3, by + 9, 8, WOOD[1])
    s.vl(bx + tw, by + 9, 8, WOOD[1])
    s.rect(bx, by, tw + 4, 9, WHITE)
    s.frame(bx, by, tw + 4, 9, CRIMSON[1])
    s.hl(bx + 1, by + 7, tw + 2, "#d8d2c4")
    text(s, bx + 2, by + 2, "TO LET", CRIMSON[2])
    return s


def ov_boarded() -> Iso:
    """Under repair: a striped barrier across the front and a traffic cone."""
    s = Iso(1, 40)
    # barrier runs along the left wall's front edge
    for k in range(22):
        x, y = s.P(6 + k, 31, 0)
        x, y = int(x), int(y)
        c = CRIMSON[3] if (k // 3) % 2 == 0 else WHITE
        s.p(x, y - 6, c)
        s.p(x, y - 7, c)
        s.p(x, y - 8, CRIMSON[0] if c != WHITE else "#c9c3b5")
        if k in (1, 20):
            s.vl(x, y - 5, 5, "#3a4252")
    x, y = s.P(30, 26, 0)
    x, y = int(x), int(y)
    s.grid(x - 2, y - 8, [
        "..o..",
        "..o..",
        ".owo.",
        ".ooo.",
        "owwwo",
        "ooooo",
        "ddddd",
    ], {"o": "#f07a2a", "w": WHITE, "d": "#7a3a10"})
    x, y = s.P(30, 30, 0)
    s.p(int(x) - 8, int(y) - 1, "#ffb84d")
    return s
