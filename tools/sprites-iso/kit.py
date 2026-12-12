"""Shared building parts: wall textures, roofs, shopfronts."""

from __future__ import annotations

from iso import Box, Iso
from palette import CRIMSON, DARK, GOLD, INK, LIT, ROOF, WHITE

FLOOR = 12  # px per storey


def hsh(*k: int) -> int:
    v = 2166136261
    for n in k:
        v = ((v ^ (n & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    return v


def lit(*k: int, p: int = 55) -> bool:
    return hsh(*k) % 100 < p


# -- wall textures: return (left_fn, right_fn) for Iso.box -------------------

def brick(r):
    def L(i, z):
        if z % 3 == 2:
            return r[2]
        return r[2] if (i + (z // 3) * 3) % 6 == 0 else r[3]

    def R(i, z):
        if z % 3 == 2:
            return r[1]
        return r[1] if (i + (z // 3) * 3) % 6 == 0 else r[2]
    return L, R


def plain(r):
    return (lambda i, z: r[3]), (lambda i, z: r[2])


def siding(r):
    return (lambda i, z: r[2] if z % 2 == 0 else r[3]), (lambda i, z: r[1] if z % 2 == 0 else r[2])


def stone(r):
    def L(i, z):
        return r[2] if z % 4 == 3 else r[4] if (i + z) % 13 == 0 else r[3]

    def R(i, z):
        return r[1] if z % 4 == 3 else r[2]
    return L, R


def block(s: Iso, u0, v0, u1, v1, z0, h, tex, top=None) -> Box:
    L, R = tex
    return s.box(u0, v0, u1, v1, z0, h, top, L, R)


def flat_roof(s: Iso, u0, v0, u1, v1, z, rim=2) -> None:
    """Parapet rim + recessed deck in the swap-able ROOF ramp."""
    s.top(u0, v0, u1, v1, z, ROOF[4])
    s.top(u0 + rim, v0 + rim, u1 - rim + 1, v1 - rim + 1, z, ROOF[3])
    s.top(u0 + rim, v0 + rim, u1 - rim, v1 - rim, z, ROOF[1])
    s.top(u0 + rim + 1, v0 + rim + 1, u1 - rim, v1 - rim, z, lambda x, y: ROOF[2] if (x * 3 + y * 7) % 17 else ROOF[1])


def gable_roof(s: Iso, u0, v0, u1, v1, ze, rise, along, wall_end, over=2) -> None:
    def shingle_lit(x, y):
        return ROOF[2] if y % 3 == 0 and (x // 2 + y) % 3 else ROOF[3]

    def shingle_back(x, y):
        return ROOF[1] if y % 3 == 0 else ROOF[2]

    def shingle_shade(x, y):
        return ROOF[0] if y % 3 == 0 and (x // 2) % 2 else ROOF[1]

    if along == "u":
        s.gable(u0 - over, v0 - over, u1 + over, v1 + over, ze, ze + rise, "u", shingle_lit, shingle_shade, shingle_back, wall_end)
    else:
        s.gable(u0 - over, v0 - over, u1 + over, v1 + over, ze, ze + rise, "v", shingle_lit, shingle_shade, shingle_back, wall_end)


def windows(b: Box, floors: list[int], lefts: list[int], rights: list[int], w=4, h=6, sill=None, seed=0, p=55) -> None:
    for fz in floors:
        for i in lefts:
            b.lwin(i, fz, w, h, lit(seed, fz, i, 1, p=p), sill)
        for i in rights:
            b.rwin(i, fz, w, h, lit(seed, fz, i, 2, p=p), sill)


def door_l(b: Box, i, w, h, col, frame) -> None:
    b.lrect(i - 1, 0, w + 2, h + 1, frame)
    b.lrect(i, 0, w, h, lambda a, z: col[1] if a == 0 else col[2])
    b.l(i + w - 1, h // 2, GOLD[3])


def awning_l(s: Iso, b: Box, i0: int, i1: int, z: int, depth: int, a, c, valance=True) -> None:
    """Striped awning sloping out from the left wall (the +v face), from column i0 to i1."""
    v = b.v1
    u0, u1 = b.u0 + i0, b.u0 + i1

    def stripe(x, y):
        return a if (x // 3) % 2 == 0 else c
    s.poly([(u0, v, z), (u1, v, z), (u1, v + depth, z - depth + 1), (u0, v + depth, z - depth + 1)], stripe)
    if valance:
        for k in range(u0, u1):
            x, y = s.P(k + 0.5, v + depth, z - depth + 1)
            col = stripe(int(x), 0)
            s.p(int(x), int(y), col)
            if k % 3 != 2:
                s.p(int(x), int(y) + 1, col)


CREST = [
    ".g.g.g.",
    ".ggggg.",
    "gwwrwwg",
    "gwrrrwg",
    "gwwrwwg",
    ".gwwwg.",
    "..ggg..",
]


def crest(s: Iso, x: int, y: int) -> None:
    s.grid(x, y, CREST, {"g": GOLD[2], "w": CRIMSON[4], "r": CRIMSON[1]})


def hanging_sign(s: Iso, x: int, y: int, rows: list[str], cmap: dict) -> None:
    """A little flat sign on a bracket, facing the viewer."""
    s.hl(x, y - 1, len(rows[0]) + 1, INK)
    s.grid(x, y, rows, cmap)


__all__ = ["FLOOR", "hsh", "lit", "brick", "plain", "siding", "stone", "block", "flat_roof", "gable_roof",
           "windows", "door_l", "awning_l", "crest", "hanging_sign", "DARK", "LIT", "WHITE"]
