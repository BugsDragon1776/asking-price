"""2x2 supply houses (128 px wide, 128x64 footprint). Each one says what it sells
on its wall or a sign, and shows its goods in the yard."""

from __future__ import annotations

import math

from iso import Box, Iso, selout
from kit import FLOOR, block, brick, gable_roof, hsh, lit, plain, siding, stone, windows
from palette import (BRICK, CONCRETE, CREAM, DARK, GLASS, GOLD, INK, LEAF, LIT, PAVE, ROOF, SIDING, STONE, TRUNK,
                     WHITE, WOOD, ASPHALT)
from pix import FONT

GLYPHS = dict(FONT)
GLYPHS.update({
    "B": ["##.", "#.#", "##.", "#.#", "##."],
    "K": ["#.#", "#.#", "##.", "#.#", "#.#"],
    "M": ["#...#", "##.##", "#.#.#", "#...#", "#...#"],
    "U": ["#.#", "#.#", "#.#", "#.#", "###"],
    "P": ["##.", "#.#", "##.", "#..", "#.."],
})

RUST = ["#3a1a10", "#6e3420", "#9a4a2a", "#b8603a", "#d88a5a"]
WHITEWASH = ["#3a3d45", "#9aa0ad", "#cfd3da", "#e9ecf0", "#ffffff"]
BURLAP = ["#4a3220", "#7a5a38", "#a07a4e", "#c49a64", "#dcb88a"]


def text_w(msg: str) -> int:
    return sum(len(GLYPHS[c][0]) + 1 for c in msg) - 1


def wall_text(b: Box, side: str, i: int, z: int, msg: str, col) -> None:
    """Paint lettering onto a wall; (i, z) is the bottom-left of the first glyph."""
    put = b.l if side == "l" else b.r
    for ch in msg:
        g = GLYPHS[ch]
        for gy, row in enumerate(g):
            for gx, c in enumerate(row):
                if c == "#":
                    put(i + gx, z + 4 - gy, col)
        i += len(g[0]) + 1


def signboard(s: Iso, cx: int, bottom: int, msg: str, bg, fg, post=WOOD[1], legs=6) -> None:
    """A flat sign on two posts, facing the viewer, centred on cx with its feet at bottom."""
    w = text_w(msg) + 6
    x0 = cx - w // 2
    y0 = bottom - legs - 9
    s.vl(x0 + 2, y0 + 9, legs, post)
    s.vl(x0 + w - 3, y0 + 9, legs, post)
    s.rect(x0, y0, w, 9, bg)
    s.frame(x0, y0, w, 9, INK)
    s.hl(x0 + 1, y0 + 1, w - 2, "#ffffff33")
    x = x0 + 3
    for ch in msg:
        s.grid(x, y0 + 2, GLYPHS[ch], {"#": fg})
        x += len(GLYPHS[ch][0]) + 1


def yard(s: Iso, fn) -> None:
    s.top(0, 0, 64, 64, 0, fn)


def speckle(base, *alts, seed=0, p=9):
    def f(x, y):
        n = hsh(x, y, seed) % (p * len(alts) + p)
        return alts[n] if n < len(alts) else base
    return f


def at(s: Iso, u, v, z=0) -> tuple[int, int]:
    x, y = s.P(u, v, z)
    return int(x), int(y)


def smoke(s: Iso, x: int, y: int) -> None:
    for (dx, dy, r) in ((0, 0, 3), (3, -5, 4), (1, -11, 5), (5, -17, 4)):
        for yy in range(-r, r + 1):
            for xx in range(-r, r + 1):
                if xx * xx + yy * yy <= r * r:
                    s.p(x + dx + xx, y + dy + yy, "#9aa3b566" if xx + yy < 0 else "#6c748866")


def cone(s: Iso, u, v, z0, r0, r1, h, ramp, mouth=None) -> None:
    """Tapered round tower (kiln cones, windmills)."""
    for z in range(h):
        r = r0 + (r1 - r0) * z / max(1, h - 1)
        cx, cy = s.P(u, v, z0 + z)
        for xi in range(int(cx - r) - 1, int(cx + r) + 2):
            dx = (xi + 0.5 - cx) / r
            if abs(dx) > 1:
                continue
            ey = math.sqrt(1 - dx * dx) * r / 2
            t = (dx + 1) / 2
            col = ramp[4] if t < 0.15 else ramp[3] if t < 0.4 else ramp[2] if t < 0.72 else ramp[1]
            s.p(xi, int(cy + ey), col)
            s.p(xi, int(cy + ey) - 1, col)
    cx, cy = s.P(u, v, z0 + h)
    s.ellipse(cx, cy, r1, mouth or ramp[1], ramp[0])


def crate(s: Iso, u, v, z, w, d, h, top, left, right) -> Box:
    return s.box(u, v, u + w, v + d, z, h, top, left, right)


def sack(s: Iso, x: int, y: int, ramp) -> None:
    s.grid(x, y, [".aab.", "abbbc", "abbbc", ".ccc."], {"a": ramp[4], "b": ramp[3], "c": ramp[1]})


# ---------------------------------------------------------------- the ten supply houses

def s_brickyard() -> Iso:
    s = Iso(2, 170)
    yard(s, speckle("#6b4a36", "#7d5840", "#5a3c2c", "#8a6040", seed=1))
    b = block(s, 6, 8, 44, 30, 0, 16, brick(BRICK))
    for i in (3, 11, 19, 27):  # kiln mouths
        b.lrect(i, 0, 6, 8, lambda a, z: "#e8693a" if z < 2 else ("#ffb84d" if 1 < a < 4 and z < 5 else INK))
    wall_text(b, "l", 6, 10, "BRICKS", CREAM[4])
    gable_roof(s, 6, 8, 44, 30, 16, 8, "u", BRICK[1], over=1)
    # beehive kiln
    s.cylinder(54, 18, 0, 9, 8, BRICK + [BRICK[4]])
    for k in range(5):
        s.ellipse(*s.P(54, 18, 8 + k * 2), 9 - k * 1.8, BRICK[3] if k < 3 else BRICK[2], BRICK[0] if k == 4 else None)
    # two chimneys with smoke
    for (u, v, hh) in ((32, 12, 60), (40, 22, 50)):
        s.box(u, v, u + 4, v + 4, 0, hh, INK, *brick(BRICK))
        smoke(s, *at(s, u + 2, v + 2, hh + 4))
    # pallets of bricks in the yard
    for (u, v) in ((8, 40), (20, 42), (8, 52), (34, 44), (22, 54), (46, 52)):
        crate(s, u, v, 0, 8, 6, 2, WOOD[3], WOOD[2], WOOD[1])
        bb = crate(s, u, v, 2, 8, 6, 6, lambda x, y: BRICK[4] if (x + y) % 3 else BRICK[3], *brick(BRICK))
    # wheelbarrow
    x, y = at(s, 42, 38)
    s.grid(x, y - 4, ["kkkk.", "kbbbk", ".kkk.", "..o.."], {"k": INK, "b": BRICK[3], "o": "#3a4252"})
    selout(s)
    return s


def s_sawmill() -> Iso:
    s = Iso(2, 150)
    yard(s, speckle("#8a7354", "#9c8462", "#76603f", "#b49a6a", seed=2))
    plank = (lambda i, z: WOOD[2] if i % 4 == 0 else WOOD[3]), (lambda i, z: WOOD[1] if i % 4 == 0 else WOOD[2])
    b = s.box(6, 6, 40, 30, 0, 20, None, *plank)
    b.lrect(8, 0, 18, 12, lambda a, z: DARK[1] if z > 1 else "#b49a6a")
    # the saw: a big circular blade glinting inside
    cx, cy = b.lxy(16, 5)
    for yy in range(-4, 5):
        for xx in range(-4, 5):
            if xx * xx + yy * yy <= 16:
                s.p(cx + xx, cy + yy, "#cfd6e0" if (xx + yy) % 3 else "#8e96a4")
    s.p(cx, cy, INK)
    wall_text(b, "l", 6, 14, "TIMBER", CREAM[4])
    gable_roof(s, 6, 6, 40, 30, 20, 9, "u", WOOD[1], over=1)
    # log piles: logs lie along v, their cut ends face the street
    for (bu, n) in ((6, 4), (34, 3)):
        for row in range(n - 1):
            for k in range(n - row):
                u = bu + k * 6 + row * 3
                z = row * 5
                s.box(u, 38, u + 5, 58, z, 5, WOOD[1], WOOD[1], WOOD[0])
                ex, ey = at(s, u + 2.5, 58, z + 2.5)
                s.ellipse(ex, ey, 3.2, "#d9b47a", "#a87a48")
                s.p(ex, ey, "#a87a48")
    # sawn planks
    for k in range(3):
        crate(s, 50, 36, k * 2, 12, 8, 2, "#d9b47a" if k % 2 else "#c9a06a", "#c9a06a", "#a07a4e")
    # stray sawdust heap
    for k in range(4):
        s.ellipse(*s.P(54, 54, k), 6 - k * 1.4, "#c4a878")
    selout(s)
    return s


def s_steel() -> Iso:
    s = Iso(2, 160)
    yard(s, speckle(CONCRETE[1], CONCRETE[2], CONCRETE[0], seed=3))
    corr = (lambda i, z: SIDING[3] if i % 2 else SIDING[2]), (lambda i, z: SIDING[2] if i % 2 else SIDING[1])
    b = s.box(4, 4, 46, 30, 0, 26, None, *corr)
    b.lrect(14, 0, 16, 17, lambda a, z: "#e8693a" if z == 0 else ("#ffb84d" if z < 2 and a % 5 == 2 else DARK[1]))
    b.lrect(13, 17, 18, 1, INK)
    wall_text(b, "l", 3, 19, "STEEL", WHITE)
    windows(b, [19], [], [4, 12, 20], w=4, h=4, seed=3, p=70)
    gable_roof(s, 4, 4, 46, 30, 26, 6, "u", SIDING[1], over=1)
    # stacked I-beams
    for (v0, n) in ((38, 3), (48, 2)):
        for k in range(n):
            crate(s, 8, v0, k * 3, 34, 4, 3, RUST[3], lambda i, z: RUST[2] if z != 1 else RUST[1], RUST[1])
    # gantry crane over the girder yard
    Y = ["#4f3a10", "#9c7420", "#e3b341", "#f5d77a"]
    for (u, v) in ((4, 36), (4, 60), (48, 36), (48, 60)):
        s.box(u, v, u + 2, v + 2, 0, 36, Y[3], lambda i, z: Y[2] if (z // 4) % 2 else INK, Y[1])
    s.box(4, 36, 6, 62, 36, 3, Y[3], Y[2], Y[1])
    s.box(48, 36, 50, 62, 36, 3, Y[3], Y[2], Y[1])
    s.box(4, 46, 50, 50, 39, 3, Y[3], Y[2], Y[1])
    hx, hy = at(s, 26, 48, 39)
    s.vl(hx, hy, 18, "#3a4252")
    s.rect(hx - 1, hy + 18, 3, 3, Y[1])
    s.p(hx, hy + 21, INK)
    signboard(s, *at(s, 60, 34), "STEEL", "#2c3242", WHITE)
    selout(s)
    return s


def s_glassworks() -> Iso:
    s = Iso(2, 170)
    yard(s, speckle(PAVE[1], PAVE[2], PAVE[0], seed=4))
    b = block(s, 6, 6, 38, 36, 0, 22, brick(BRICK))
    # glowing furnace door
    b.lrect(10, 0, 12, 13, lambda a, z: INK if (a in (0, 11) or z == 12) else
            (LIT[3] if 3 < a < 8 and z < 8 else LIT[2] if 1 < a < 10 and z < 10 else "#e8693a"))
    wall_text(b, "l", 2, 14, "GLASS", CREAM[4])
    windows(b, [8], [], [4, 12, 20], w=4, h=5, seed=4, p=80)
    gable_roof(s, 6, 6, 38, 36, 22, 8, "u", BRICK[1], over=1)
    # the cone
    cone(s, 50, 18, 0, 12, 5, 54, BRICK + [BRICK[4]], mouth=INK)
    mx, my = at(s, 50, 18, 54)
    s.p(mx, my, "#ff9a3a")
    smoke(s, mx, my - 4)
    # warm glow spilling on the ground
    gx, gy = at(s, 22, 40)
    s.ellipse(gx, gy, 10, "#ffb84d33")
    # crates of glass sheets
    for (u, v) in ((10, 46), (24, 50), (42, 44)):
        crate(s, u, v, 0, 8, 6, 5, WOOD[3], WOOD[2], WOOD[1])
        for k in range(3):
            s.box(u + 1 + k * 2, v + 2, u + 2 + k * 2, v + 5, 5, 6, GLASS[4], GLASS[3], GLASS[2])
    selout(s)
    return s


def s_concrete() -> Iso:
    s = Iso(2, 170)
    yard(s, speckle(CONCRETE[2], CONCRETE[1], CONCRETE[3], seed=5))
    # aggregate heaps
    for (u, v, col) in ((48, 10, "#c9a072"), (56, 24, "#8e96a4")):
        for k in range(5):
            s.ellipse(*s.P(u, v, k * 2), 10 - k * 2, col if k % 2 == 0 else ("#b48a5a" if col == "#c9a072" else "#727a89"))
    # silos on legs
    for (u, v) in ((12, 12), (28, 10)):
        for (du, dv) in ((-5, -5), (5, -5), (-5, 5), (5, 5)):
            x, y = at(s, u + du, v + dv)
            s.vl(x, y - 14, 14, "#3a4252")
        s.cylinder(u, v, 14, 9, 36, WHITEWASH)
        for zb in (24, 36):
            cx, cy = s.P(u, v, 14 + zb)
            for xi in range(int(cx - 9), int(cx + 9)):
                dx = (xi + 0.5 - cx) / 9
                if abs(dx) <= 1:
                    s.p(xi, int(cy + math.sqrt(1 - dx * dx) * 4.5), CONCRETE[1])
    # conveyor up to the silo tops
    s.poly([(36, 28, 2), (40, 28, 2), (32, 14, 50), (28, 14, 50)], lambda x, y: "#3a4252" if y % 3 else "#8e96a4")
    # batching shed with the name on it
    b = s.box(26, 30, 62, 40, 0, 12, None, *plain(CONCRETE))
    wall_text(b, "l", 3, 4, "CONCRETE", "#e3b341")
    s.top(26, 30, 62, 40, 12, ROOF[2])
    # two mixer trucks
    for (u, v) in ((6, 44), (30, 50)):
        s.box(u, v, u + 18, v + 7, 2, 2, INK, "#2a3040", INK)
        s.box(u + 13, v, u + 18, v + 7, 4, 7, "#f5d77a", "#e3b341", "#9c7420")
        s.box(u + 14, v + 6, u + 17, v + 7, 7, 3, GLASS[4], GLASS[3], GLASS[3])
        for k in range(12):
            cx, cy = s.P(u + 1 + k, v + 3.5, 9)
            s.ellipse(cx, cy, 4.2 - abs(k - 6) * 0.22, "#e8963e" if (k // 3) % 2 else WHITE, "#7a3a10")
        for du in (3, 15):
            x, y = at(s, u + du, v + 7, 1)
            s.rect(x - 1, y - 1, 3, 3, INK)
    selout(s)
    return s


def s_linen() -> Iso:
    s = Iso(2, 160)
    yard(s, speckle(STONE[1], STONE[2], "#766446", seed=6))
    b = block(s, 4, 6, 46, 32, 0, 24, brick(BRICK))
    windows(b, [2, 15], [2, 8, 30, 36], [3, 9, 15, 21], w=4, h=6, sill=STONE[4], seed=6, p=70)
    b.lrect(14, 8, text_w("LINEN") + 4, 7, BRICK[1])
    wall_text(b, "l", 16, 9, "LINEN", CREAM[4])
    # sawtooth roof, glazed faces
    for k in range(4):
        v0 = 6 + k * 6.5
        v1 = v0 + 6.5
        s.poly([(4, v0, 24), (46, v0, 24), (46, v0, 31), (4, v0, 31)], lambda x, y: GLASS[3] if (x + y) % 6 else GLASS[4])
        s.poly([(4, v0, 31), (46, v0, 31), (46, v1, 24), (4, v1, 24)], lambda x, y: ROOF[2] if y % 3 == 0 else ROOF[3])
        s.poly([(46, v0, 24), (46, v1, 24), (46, v0, 31)], BRICK[1])
    # mill chimney
    s.cylinder(52, 10, 0, 4, 64, BRICK + [BRICK[4]], cap=INK)
    smoke(s, *at(s, 52, 10, 68))
    # washing lines full of linen
    for v in (44, 54):
        p1, p2 = at(s, 8, v), at(s, 44, v)
        for (x, y) in (p1, p2):
            s.vl(x, y - 16, 16, WOOD[1])
        for k in range(36):
            x, y = at(s, 8 + k, v, 15)
            s.p(x, y, "#c9c3b5")
            if k % 5 in (1, 2, 3) and 2 < k < 34:
                col = ("#f4efe4", "#e2d7bc", "#cfe0ee", "#f6d3d8")[(k // 5 + v) % 4]
                s.vl(x, y + 1, 7, col)
                s.p(x, y + 8, "#a9a59a")
    # bolts of cloth on a cart
    s.box(50, 40, 60, 48, 2, 2, WOOD[3], WOOD[2], WOOD[1])
    for k, c in enumerate(("#e06a8a", "#3fb0a5", "#f2c14e", "#6a63b8")):
        x, y = at(s, 52 + k * 2, 46, 6)
        s.ellipse(x, y, 2.4, c, INK)
    selout(s)
    return s


def s_coffee() -> Iso:
    s = Iso(2, 170)

    def ground(x, y):
        u = ((x + 0.5 - 64) + 2 * (y + 0.5 - (s.Y0))) / 2
        v = (2 * (y + 0.5 - s.Y0) - (x + 0.5 - 64)) / 2
        if v > 61:
            return CONCRETE[0]
        if v > 59:
            return "#e3b341" if int(u // 3) % 2 == 0 else INK
        return CONCRETE[2] if (int(u // 8) + int(v // 8)) % 2 else CONCRETE[1]
    yard(s, ground)
    b = block(s, 4, 4, 44, 40, 0, 34, brick(BRICK))
    # loading doors stacked up the gable end, with a hoist
    for z in (1, 12, 23):
        b.lrect(15, z, 9, 9, lambda a, zz: WOOD[1] if a in (0, 8) or zz == 8 else WOOD[2])
        b.lrect(19, z, 1, 8, WOOD[0])
    hx, hy = b.lxy(19, 34)
    s.rect(hx - 1, hy - 1, 3, 2, WOOD[0])
    s.vl(hx + 1, hy + 1, 10, "#c9c3b5")
    windows(b, [5, 18], [4, 30], [6, 16, 26], w=4, h=5, sill=STONE[4], seed=8, p=50)
    wall_text(b, "r", 7, 28, "COFFEE", CREAM[4])
    gable_roof(s, 4, 4, 44, 40, 34, 14, "v", BRICK[3], over=1)
    # sacks of beans
    for (u, v, n) in ((10, 46, 4), (28, 48, 3), (46, 30, 3)):
        for row in range(n):
            for k in range(n - row):
                x, y = at(s, u + k * 4 + row * 2, v, row * 3)
                sack(s, x - 2, y - 4, BURLAP)
    # bollards on the quay
    for u in (12, 36, 56):
        x, y = at(s, u, 58)
        s.rect(x - 1, y - 3, 3, 3, INK)
        s.hl(x - 1, y - 4, 3, "#566074")
    selout(s)
    return s


def s_flour() -> Iso:
    s = Iso(2, 170)
    yard(s, speckle(LEAF[2], LEAF[3], LEAF[1], "#5d5446", seed=7))
    # mill shed
    b = block(s, 38, 8, 60, 30, 0, 14, plain(CREAM))
    wall_text(b, "l", 2, 6, "FLOUR", WOOD[1])
    b.rwin(6, 3, 4, 5, True)
    gable_roof(s, 38, 8, 60, 30, 14, 8, "u", CREAM[2], over=1)
    # the windmill
    cone(s, 20, 20, 0, 12, 8, 40, WHITEWASH)
    tx, ty = at(s, 20, 20, 40)
    for k in range(5):
        s.ellipse(tx, ty - k * 2, 9 - k * 1.7, ROOF[3] if k < 3 else ROOF[2], ROOF[0] if k == 0 else None)
    b2x, b2y = at(s, 20, 30, 18)
    s.rect(b2x - 2, b2y - 6, 4, 6, WOOD[1])
    # sails on the front, an X of lattice blades
    hx, hy = at(s, 22, 30, 34)
    for ang in (40, 130, 220, 310):
        a = math.radians(ang)
        for r in range(3, 24):
            x = hx + r * math.cos(a)
            y = hy + r * math.sin(a) * 0.9
            px, py = int(round(x)), int(round(y))
            s.p(px, py, WOOD[0])
            # cloth panel on one side of each spar
            nx, ny = -math.sin(a), math.cos(a)
            for w in range(1, 4):
                c = WHITE if (r + w) % 4 else "#c9c3b5"
                s.p(int(round(x + nx * w)), int(round(y + ny * w * 0.9)), c if r > 5 else WOOD[1])
    s.rect(hx - 1, hy - 1, 3, 3, WOOD[0])
    # flour sacks and a cart
    for (u, v, n) in ((36, 40, 3), (50, 46, 2)):
        for row in range(n):
            for k in range(n - row):
                x, y = at(s, u + k * 4 + row * 2, v, row * 3)
                sack(s, x - 2, y - 4, WHITEWASH)
                s.p(x, y - 2, "#5a83c8")
    selout(s)
    return s


def s_market() -> Iso:
    s = Iso(2, 140)
    yard(s, speckle(STONE[2], STONE[1], STONE[3], seed=9))
    b = s.box(4, 6, 60, 38, 0, 16, None, *stone(STONE))
    # arcade of lit stalls
    for (rect, n, ah) in ((b.lrect, 7, 10), (b.rrect, 4, 7)):
        for k in range(n):
            i0 = 2 + k * 8
            rect(i0, 0, 6, ah, lambda a, z, ah=ah, k=k: STONE[1] if z == ah - 1 else (LIT[2] if z > 3 else
                 ("#e0502e", "#f2c14e", "#79b872", "#f08a3a")[(a + k) % 4]))
    wall_text(b, "r", 3, 8, "MARKET", INK)
    gable_roof(s, 4, 6, 60, 38, 16, 12, "u", STONE[2], over=2)
    # glazed lantern along the ridge
    s.box(10, 20, 54, 24, 28, 3, GLASS[4], GLASS[3], GLASS[2])
    # stalls and crates out front
    for k in range(4):
        u = 8 + k * 13
        x, y = at(s, u + 4, 50)
        for j, c in enumerate(("#e0502e", "#f2c14e", "#79b872", "#e06a8a")):
            crate(s, u + j * 2, 46, 0, 2, 4, 3, c, WOOD[2], WOOD[1])
        cols = (("#d64b5a" if False else "#3fb0a5", WHITE), ("#e3b341", WHITE), ("#6a63b8", WHITE), (LEAF[3], WHITE))[k]
        s.poly([(u - 1, 44, 12), (u + 10, 44, 12), (u + 10, 52, 9), (u - 1, 52, 9)],
               lambda xx, yy, cols=cols: cols[(xx // 3) % 2])
        for du in (0, 9):
            x, y = at(s, u + du, 52)
            s.vl(x, y - 9, 9, WOOD[1])
    selout(s)
    return s


def s_fuel() -> Iso:
    s = Iso(2, 130)

    def ground(x, y):
        n = hsh(x, y, 10) % 17
        return ASPHALT[3] if n == 0 else ASPHALT[2]
    yard(s, ground)
    # pipes between the tanks
    for (u0, v0, u1, v1) in ((14, 30, 16, 52), (14, 30, 46, 32), (44, 14, 46, 32)):
        s.box(u0, v0, u1, v1, 1, 2, "#8e96a4", "#727a89", "#575e6d")
    # tanks: whitewash with a red band
    for (u, v, r, h) in ((16, 16, 12, 20), (46, 14, 10, 16), (16, 48, 9, 12)):
        s.cylinder(u, v, 0, r, h // 2, WHITEWASH)
        s.cylinder(u, v, h // 2, r, 3, ["#3a1a14", "#8a2e24", "#c84a3a", "#e06a5a", "#f08a7a"])
        s.cylinder(u, v, h // 2 + 3, r, h - h // 2 - 3, WHITEWASH)
    # pump island under a canopy
    s.box(40, 44, 56, 52, 0, 2, CONCRETE[3], CONCRETE[2], CONCRETE[1])
    for u in (43, 51):
        s.box(u, 47, u + 2, 49, 2, 6, "#e3b341", "#c84a3a", "#8a2e24")
    s.box(38, 42, 58, 54, 14, 2, ROOF[3], ROOF[2], ROOF[1])
    for (u, v) in ((39, 43), (56, 43), (39, 52), (56, 52)):
        s.box(u, v, u + 1, v + 1, 0, 14, None, CONCRETE[3], CONCRETE[1])
    signboard(s, *at(s, 30, 62), "FUEL", "#e3b341", INK)
    # hazard stripes along the kerb
    for k in range(0, 60, 2):
        x, y = at(s, k + 2, 63)
        s.p(x, y - 1, "#e3b341" if (k // 2) % 2 else INK)
    selout(s)
    return s
