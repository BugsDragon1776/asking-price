"""Industrial parcels (1x1), wholesaler supply houses (2x2), the yard tile, and the
picket / scaffold / flag overlays."""

from __future__ import annotations

import math

import ground as G
from iso import Iso, selout
from kit import FLOOR, block, brick, flat_roof, hsh, lit, plain, stone, windows
from palette import (BRICK, CONCRETE, CREAM, DARK, FLAG, GLASS, GOLD, INDIGO, INK, LEAF, LIT, MUSTARD, PLUM, ROOF,
                     SAGE, SIDING, STONE, WHITE, WOOD)
from pix import Spr, rgba
from supply import GLYPHS, WHITEWASH, at, crate, signboard, smoke, text_w, wall_text
from vehicles import STAND, draw_vehicle, stamp_figure

GLYPHS.setdefault("i", ["#", "#", "#", "#", "#"])  # narrow I, for words that only just fit a wall

CARDBOARD = ["#4a3522", "#7d5a3a", "#a47a50", "#c49a68", "#dcb88a"]
HAZARD = ("#e3b341", INK)
OILDRUM = ["#16243a", "#24406a", "#33598f", "#4a78b0", "#7aa4d4"]
BREADVAN = ["#4f3a10", "#a87a26", "#d9a441", "#efc66a", "#f7dc9a"]
GARMENTVAN = ["#1d1430", "#3a2a5c", "#544082", "#7058a6", "#9a86c8"]


# ---------------------------------------------------------------- shared bits

def uvof(s: Iso, x: int, y: int) -> tuple[float, float]:
    a = x + 0.5 - s.X0
    b = 2 * (y + 0.5 - s.Y0)
    return (a + b) / 2, (b - a) / 2


def concrete(s: Iso, seed: int, lanes=None):
    """Industrial concrete: 16-unit slabs, faint stains, optional painted lines."""
    def f(x, y):
        u, v = uvof(s, x, y)
        if lanes:
            c = lanes(u, v)
            if c:
                return c
        if u % 16 < 0.8 or v % 16 < 0.8:
            return "#4d5361"
        if hsh(int(u // 6), int(v // 5), seed) % 9 == 0 and hsh(x, y, seed) % 3:
            return "#515766"  # oil stain, a whisker darker than the slab
        n = hsh(x, y, seed + 1) % 31
        if n == 0:
            return CONCRETE[2]
        if n == 1:
            return "#4d5361"
        return CONCRETE[1]
    return f


def yard(s: Iso, fn) -> None:
    """Paved surface over the sprite's whole n x n footprint."""
    s.top(0, 0, 32 * s.n, 32 * s.n, 0, fn)


def corr(r):
    return (lambda i, z: r[3] if i % 2 else r[2]), (lambda i, z: r[2] if i % 2 else r[1])


def corr_roof(s: Iso, u0, v0, u1, v1, ze, rise, along, end, over=1) -> None:
    """Corrugated pitched roof in the ROOF ramp (ribs run down the slope)."""
    if along == "u":
        def lit_(x, y):
            return ROOF[3] if ((x + 2 * y) // 2) % 2 else ROOF[2]

        def back(x, y):
            return ROOF[2] if ((x + 2 * y) // 2) % 2 else ROOF[1]
        s.gable(u0 - over, v0 - over, u1 + over, v1 + over, ze, ze + rise, "u", lit_, None, back, end)
    else:
        def shade(x, y):
            return ROOF[1] if ((x - 2 * y) // 2) % 2 else ROOF[0]

        def back(x, y):
            return ROOF[3] if ((x - 2 * y) // 2) % 2 else ROOF[2]
        s.gable(u0 - over, v0 - over, u1 + over, v1 + over, ze, ze + rise, "v", None, shade, back, end)


def sawtooth(s: Iso, u0, v0, u1, v1, z, teeth, rise, end) -> None:
    """North-light roof: glazed faces toward -v, ROOF slopes toward the street."""
    step = (v1 - v0) / teeth
    for k in range(teeth):
        a, b = v0 + k * step, v0 + (k + 1) * step
        s.poly([(u0, a, z), (u1, a, z), (u1, a, z + rise), (u0, a, z + rise)],
               lambda x, y: GLASS[3] if (x + y) % 5 else GLASS[4])
        s.poly([(u0, a, z + rise), (u1, a, z + rise), (u1, b, z), (u0, b, z)],
               lambda x, y: ROOF[2] if y % 3 == 0 else ROOF[3])
        s.poly([(u1, a, z), (u1, b, z), (u1, a, z + rise)], end)


def blend(s, x: int, y: int, col) -> None:
    """Composite a translucent colour over whatever is already drawn (Spr.p replaces)."""
    if not (0 <= x < s.w and 0 <= y < s.h):
        return
    sr, sg, sb, sa = rgba(col)
    dr, dg, db, da = s.px[x, y]
    a = sa / 255
    oa = a + da / 255 * (1 - a)
    if oa <= 0:
        return
    mix = lambda c1, c0: round((c1 * a + c0 * da / 255 * (1 - a)) / oa)
    s.px[x, y] = (mix(sr, dr), mix(sg, dg), mix(sb, db), round(oa * 255))


def steam(s: Iso, x: int, y: int, big=False) -> None:
    puffs = ((0, 0, 3), (2, -5, 4), (-1, -11, 5), (3, -18, 5)) if big else ((0, 0, 2), (1, -4, 3), (-1, -8, 3))
    done = set()
    for (dx, dy, r) in puffs:
        for yy in range(-r, r + 1):
            for xx in range(-r, r + 1):
                p = (x + dx + xx, y + dy + yy)
                if xx * xx + yy * yy <= r * r and p not in done:
                    done.add(p)
                    blend(s, *p, "#e6ebf277" if xx + yy < 0 else "#b8c1cf66")


def glow(s: Iso, u, v, r, col="#ffb84d30") -> None:
    cx, cy = s.P(u, v, 0)
    for y in range(int(cy - r / 2) - 1, int(cy + r / 2) + 2):
        for x in range(int(cx - r) - 1, int(cx + r) + 2):
            dx, dy = (x + 0.5 - cx) / r, (y + 0.5 - cy) / (r / 2)
            if dx * dx + dy * dy <= 1:
                blend(s, x, y, col)


def weeds(s: Iso, pts) -> None:
    for (u, v) in pts:
        x, y = at(s, u, v)
        s.p(x, y - 1, LEAF[3])
        s.p(x - 1, y - 2, LEAF[4])
        s.p(x + 1, y - 2, LEAF[3])
        s.p(x, y - 3, LEAF[4])


def pallet_stack(s: Iso, u, v, n, load=None) -> None:
    for k in range(n):
        crate(s, u, v, k * 2, 6, 6, 1, WOOD[3], WOOD[2], WOOD[1])
        crate(s, u, v, k * 2 + 1, 6, 6, 1, WOOD[1], WOOD[0], WOOD[0])
    if load:
        crate(s, u, v, n * 2, 6, 6, load[0], load[1], load[2], load[3])


def drum(s: Iso, u, v, ramp=OILDRUM) -> None:
    s.cylinder(u, v, 0, 2.2, 5, ramp)


def roll(s: Iso, u, v, z=0, r=3.2, h=7) -> None:
    """An upright reel of paper."""
    s.cylinder(u, v, z, r, h, WHITEWASH)
    x, y = s.P(u, v, z + h)
    s.ellipse(x, y, r * 0.38, "#a07a4e")


def sofa(s: Iso, u, v, ramp, along="u") -> None:
    if along == "u":
        crate(s, u, v, 0, 10, 4, 3, ramp[3], ramp[2], ramp[1])   # seat
        crate(s, u, v, 3, 10, 1, 3, ramp[2], ramp[3], ramp[1])   # back
        crate(s, u - 1, v, 0, 1, 4, 4, ramp[3], ramp[2], ramp[1])
        crate(s, u + 10, v, 0, 1, 4, 4, ramp[3], ramp[2], ramp[1])
    else:
        crate(s, u, v, 0, 4, 10, 3, ramp[3], ramp[2], ramp[1])
        crate(s, u, v, 3, 1, 10, 3, ramp[2], ramp[3], ramp[1])
        crate(s, u, v - 1, 0, 4, 1, 4, ramp[3], ramp[2], ramp[1])
        crate(s, u, v + 10, 0, 4, 1, 4, ramp[3], ramp[2], ramp[1])


def chair_stack(s: Iso, u, v, n, col=WOOD) -> None:
    for k in range(n):
        z = k * 3
        crate(s, u, v, z + 2, 4, 4, 1, col[3], col[2], col[1])
        crate(s, u, v, z + 3, 1, 4, 3, col[2], col[3], col[1])
        for (du, dv) in ((0, 3), (3, 3)):
            x, y = at(s, u + du, v + dv, z)
            s.vl(x, y - 2, 2, col[0])


def lettering_band(b, side, i, z, msg, bg, fg) -> None:
    rect = b.lrect if side == "l" else b.rrect
    rect(i - 2, z - 1, text_w(msg) + 4, 7, bg)
    wall_text(b, side, i, z, msg, fg)


def shutter(b, i, w, h, closed=True, inside=None) -> None:
    b.lrect(i - 1, 0, w + 2, h + 1, CONCRETE[1])
    if closed:
        b.lrect(i, 0, w, h, lambda a, z: CONCRETE[2] if z % 2 else CONCRETE[3])
    else:
        b.lrect(i, h - 2, w, 2, lambda a, z: CONCRETE[2] if z % 2 else CONCRETE[3])
        b.lrect(i, 0, w, h - 2, inside or (lambda a, z: LIT[1] if z > 2 else "#6b5a40"))


# ---------------------------------------------------------------- ground

def g_yard() -> Iso:
    def lanes(u, v):
        if 22.6 < v < 23.8:
            return "#b8963c"
        if v > 23.8 and u % 10 < 1.1:
            return "#b8963c"
        if u < 6 and v < 7 and (u + v) % 4 < 1.6:
            return "#a5883a"
        return None
    s = Iso(1, 32)
    s.top(0, 0, 32, 32, 0, concrete(s, 21, lanes))
    return s


# ---------------------------------------------------------------- 1x1 industrial parcels

def _unit(s: Iso, walls, h=14, door_open=False, inside=None):
    b = s.box(3, 3, 27, 21, 0, h, None, *walls)
    b.lrect(0, 0, 24, 1, CONCRETE[1])
    b.rrect(0, 0, 18, 1, CONCRETE[0])
    shutter(b, 4, 11, 10, closed=not door_open, inside=inside)
    return b


def i_shed() -> Iso:
    """An empty unit: closed roller door, dark windows, weeds in the cracks."""
    s = Iso(1, 70)
    yard(s, concrete(s, 31))
    # cracks
    for k in range(9):
        x, y = at(s, 6 + k * 2, 26 + (k % 3))
        s.p(x, y, "#3f4552")
    b = _unit(s, corr(SIDING))
    b.lrect(17, 0, 4, 8, DARK[1])
    b.lrect(16, 8, 6, 1, CONCRETE[1])
    for i in (3, 10):
        b.rwin(i, 7, 4, 3, False)
    b.lrect(4, 11, 11, 2, CONCRETE[3])  # blank fascia where a sign used to be
    corr_roof(s, 3, 3, 27, 21, 14, 5, "u", SIDING[1])
    weeds(s, ((7, 27), (21, 23), (28, 12), (25, 29), (14, 22)))
    # a lone leaning pallet
    x, y = at(s, 28, 18, 0)
    s.grid(x - 2, y - 7, ["kkkk", "wwww", "kkkk", "wwww", "kkkk", "wwww", "kkkk"], {"k": WOOD[1], "w": WOOD[3]})
    selout(s)
    return s


def i_workshop() -> Iso:
    """A busy little light-industry unit rented to locals."""
    s = Iso(1, 70)
    yard(s, concrete(s, 32))
    glow(s, 10, 25, 9)

    def inside(a, z):
        if z <= 3 and 2 <= a <= 8:
            return INK if z == 3 or a in (2, 8) else "#3a2e24"  # workbench
        if z == 7 and a == 5:
            return LIT[3]
        return LIT[2] if z > 4 else LIT[1]
    L, R = brick(BRICK)
    b = _unit(s, (lambda i, z: L(i, z) if z < 5 else MUSTARD[3] if i % 2 else MUSTARD[2],
                  lambda i, z: R(i, z) if z < 5 else MUSTARD[2] if i % 2 else MUSTARD[1]), door_open=True, inside=inside)
    b.lrect(17, 0, 4, 8, WOOD[1])
    b.l(20, 4, GOLD[3])
    b.rwin(4, 6, 4, 4, True)
    b.rwin(11, 6, 4, 4, True)
    corr_roof(s, 3, 3, 27, 21, 14, 5, "u", MUSTARD[1])
    # flue with a wisp
    s.cylinder(22, 9, 14, 1.5, 12, CONCRETE + [CONCRETE[4]])
    smoke(s, *at(s, 22, 9, 30))
    pallet_stack(s, 18, 24, 3, (3, CARDBOARD[3], CARDBOARD[2], CARDBOARD[1]))
    pallet_stack(s, 25, 23, 2)
    drum(s, 29, 14)
    drum(s, 29, 18)
    drum(s, 26, 16, ["#3a1a14", "#8a2e24", "#c84a3a", "#e06a5a", "#f08a7a"])
    selout(s)
    return s


def i_papermill() -> Iso:
    s = Iso(1, 130)
    yard(s, concrete(s, 33))
    b = block(s, 2, 3, 25, 17, 0, 26, brick(BRICK))
    for z in (3, 17):
        for i in range(1, 22, 4):
            b.lwin(i, z, 3, 5, lit(33, z, i, p=75))
        for i in range(1, 13, 4):
            b.rwin(i, z, 3, 5, lit(34, z, i, p=60))
    lettering_band(b, "l", 2, 10, "PAPER", BRICK[1], CREAM[4])
    corr_roof(s, 2, 3, 25, 17, 26, 7, "u", BRICK[1])
    # roof vent puffing steam
    s.box(10, 8, 14, 11, 31, 4, CONCRETE[4], CONCRETE[3], CONCRETE[1])
    steam(s, *at(s, 12, 9, 38))
    # the tall stack
    s.cylinder(28.5, 6.5, 0, 3, 78, BRICK + [BRICK[4]], cap=INK)
    for z in (60, 74):
        cx, cy = s.P(28.5, 6.5, z)
        for xi in range(int(cx - 3), int(cx + 3)):
            s.p(xi, int(cy) + 1, STONE[3])
    steam(s, *at(s, 28.5, 6.5, 82), big=True)
    # reels of paper waiting in the yard
    for (u, v) in ((5, 23), (11, 23), (8, 28), (19, 24), (25, 27)):
        roll(s, u, v)
    roll(s, 28, 21, 0, 3.2, 7)
    selout(s)
    return s


def i_garment() -> Iso:
    s = Iso(1, 80)
    yard(s, concrete(s, 34))
    b = block(s, 1, 3, 31, 19, 0, 26, brick(BRICK))
    for z in (2, 17):
        for i in range(1, 29, 4):
            b.lwin(i, z, 3, 5, lit(35, z, i, p=88))
        for i in range(1, 15, 4):
            b.rwin(i, z, 3, 5, lit(36, z, i, p=80))
    b.lrect(0, 9, 30, 7, BRICK[1])
    wall_text(b, "l", 1, 10, "CLOTHiNG", CREAM[4])
    b.rrect(0, 9, 16, 7, BRICK[0])
    sawtooth(s, 1, 3, 31, 19, 26, 3, 7, BRICK[1])
    # rails of finished garments waiting in the yard
    for (u, v) in ((5, 25), (16, 26)):
        for k in range(8):
            x, y = at(s, u + k, v, 8)
            col = ("#e06a8a", "#3fb0a5", "#f2c14e", "#6a63b8", WHITE, "#d9a441", "#79b872", "#e06a8a")[(k + u) % 8]
            s.vl(x, y + 1, 5, col)
            s.p(x, y, "#8e96a4")
        for du in (0, 7):
            x, y = at(s, u + du, v)
            s.vl(x, y - 8, 8, "#8e96a4")
    for k in range(3):
        crate(s, 26, 24, k * 3, 4, 4, 3, CARDBOARD[3], CARDBOARD[2], CARDBOARD[1])
    selout(s)
    return s


def i_bakery() -> Iso:
    s = Iso(1, 80)
    yard(s, concrete(s, 35))
    glow(s, 20, 24, 10, "#ffb84d38")
    b = block(s, 3, 3, 26, 19, 0, 16, plain(CREAM))
    b.lrect(0, 0, 23, 2, BRICK[2])
    b.rrect(0, 0, 16, 2, BRICK[1])
    for i in (1, 7):
        b.lwin(i, 3, 4, 5, True, STONE[4])
    # open bay, ovens glowing inside
    b.lrect(13, 0, 9, 9, lambda a, z: INK if a in (0, 8) or z == 8 else
            ("#ff9a3a" if z < 3 and 2 <= a <= 6 else LIT[3] if z == 5 and a % 3 == 1 else LIT[2]))
    lettering_band(b, "l", 2, 10, "BREAD", WOOD[1], CREAM[4])
    for i in (2, 9):
        b.rwin(i, 4, 4, 5, True, STONE[4])
    flat_roof(s, 3, 3, 26, 19, 16)
    # vents and an extractor, all breathing warm steam
    for (u, v) in ((8, 8), (16, 7)):
        s.box(u, v, u + 3, v + 3, 16, 6, CONCRETE[4], CONCRETE[3], CONCRETE[1])
        s.box(u - 1, v - 1, u + 4, v + 4, 22, 1, CONCRETE[3], CONCRETE[2], CONCRETE[1])
        steam(s, *at(s, u + 1.5, v + 1.5, 27))
    s.cylinder(21, 14, 16, 2.5, 5, WHITEWASH)
    # trolleys of bread trays
    for (u, v) in ((27, 21), (27, 27)):
        for k in range(4):
            crate(s, u, v, 1 + k * 2, 4, 5, 2, "#c98a4a", "#a86a34", "#7a4a22")
        x, y = at(s, u + 2, v + 5)
        s.hl(x - 3, y - 1, 4, INK)
    selout(s)
    return s


def i_furniture() -> Iso:
    s = Iso(1, 90)
    yard(s, concrete(s, 36))
    glow(s, 9, 24, 8)
    plank = (lambda i, z: WOOD[2] if i % 4 == 0 else WOOD[3]), (lambda i, z: WOOD[1] if i % 4 == 0 else WOOD[2])
    L, R = brick(BRICK)
    b = s.box(3, 3, 23, 20, 0, 18, None, lambda i, z: L(i, z) if z < 6 else plank[0](i, z),
              lambda i, z: R(i, z) if z < 6 else plank[1](i, z))
    b.lrect(2, 0, 10, 10, lambda a, z: INK if a in (0, 9) or z == 9 else
            ("#3fb0a5" if 1 <= z <= 2 and 2 <= a <= 7 else "#2b8478" if z == 3 and 2 <= a <= 7 else
             LIT[2] if z > 4 else LIT[1]))
    b.lwin(14, 4, 4, 4, True)
    b.rwin(4, 9, 4, 4, True)
    b.rwin(10, 9, 4, 4, False)
    flat_roof(s, 3, 3, 23, 20, 18)
    signboard(s, *at(s, 16, 14, 18), "FURNITURE", "#2c5743", CREAM[4], post=INK, legs=4)
    # lumber stack down the side of the yard
    for k in range(3):
        for j in range(2 - (k // 2)):
            crate(s, 25 + j * 3, 5, k * 2, 3, 14, 2, "#d9b47a" if (k + j) % 2 else "#c9a06a", "#c9a06a", "#a07a4e")
    # a sofa and a stack of chairs waiting for the van
    sofa(s, 12, 24, ["#173a36", "#1f5a50", "#2b8478", "#3fb0a5"])
    chair_stack(s, 4, 25, 3)
    chair_stack(s, 25, 24, 2, ["#2a1a14", "#4a3020", "#6a4630", "#8a6040"])
    selout(s)
    return s


# ---------------------------------------------------------------- 2x2 wholesalers

def s_paper() -> Iso:
    s = Iso(2, 150)
    yard(s, concrete(s, 41))
    b = block(s, 4, 4, 46, 30, 0, 24, brick(BRICK))
    windows(b, [15], [3, 9, 27, 33], [4, 11, 18], w=4, h=5, sill=STONE[4], seed=41, p=60)
    lettering_band(b, "l", 15, 16, "PAPER", BRICK[1], CREAM[4])
    # loading dock with three bays
    s.box(4, 30, 46, 35, 0, 4, CONCRETE[3], CONCRETE[2], CONCRETE[1])
    for k, i in enumerate((4, 17, 30)):
        b.lrect(i, 4, 8, 9, lambda a, z: CONCRETE[1] if a in (0, 7) or z == 8 else (LIT[2] if z > 3 else
                ("#f3ecdb" if a % 3 else "#d8d2c4")))
    corr_roof(s, 4, 4, 46, 30, 24, 10, "u", BRICK[1])
    # pallets of reams, wrapped and banded
    for (u, v, n) in ((8, 42, 3), (18, 44, 2), (8, 52, 2), (30, 40, 3)):
        pallet_stack(s, u, v, 1)
        for k in range(n):
            crate(s, u, v, 2 + k * 3, 6, 6, 3, "#f3ecdb", "#e2d7bc" if k % 2 else "#d8d2c4", "#b3a78f")
            x, y = at(s, u + 3, v + 6, 3 + k * 3)
            s.p(x, y, "#5a83c8")
    # big reels by the side door
    for (u, v) in ((52, 12), (58, 20), (52, 26), (58, 34), (52, 40)):
        roll(s, u, v, 0, 5, 11)
    # forklift carrying a pallet of reams
    Y = ["#4f3a10", "#9c7420", "#e3b341", "#f5d77a"]
    s.box(40, 50, 48, 56, 1, 6, Y[3], Y[2], Y[1])
    s.box(41, 51, 45, 55, 7, 5, None, lambda i, z: INK if z < 4 else Y[2], lambda i, z: INK if z < 4 else Y[1])
    s.box(41, 51, 45, 55, 12, 1, Y[3], Y[2], Y[1])
    s.box(39, 50, 40, 56, 1, 14, "#3a4252", "#3a4252", INK)
    crate(s, 32, 50, 3, 6, 6, 4, "#f3ecdb", "#e2d7bc", "#b3a78f")
    for (u, v) in ((42, 56), (47, 56)):
        x, y = at(s, u, v, 1)
        s.rect(x - 1, y - 1, 3, 3, INK)
    selout(s)
    return s


def s_clothing() -> Iso:
    s = Iso(2, 140)

    def lanes(u, v):
        if 46 < v < 47 or (v > 47 and u % 14 < 0.9 and u > 30):
            return "#b8963c"
        return None
    yard(s, concrete(s, 42, lanes))
    stripe = corr(SIDING)
    b = s.box(4, 4, 58, 32, 0, 22, None, lambda i, z: PLUM[2] if 15 <= z <= 16 else stripe[0](i, z),
              lambda i, z: PLUM[1] if 15 <= z <= 16 else stripe[1](i, z))
    lettering_band(b, "l", 4, 9, "GARMENTS", PLUM[1], WHITE)
    # three roller doors, one up with racks of clothes inside

    def racks(a, z):
        if z == 6:
            return "#8e96a4"
        if 1 <= z <= 5:
            return ("#e06a8a", "#3fb0a5", "#f2c14e", "#6a63b8", WHITE, "#79b872")[a % 6]
        return LIT[1]
    for i, open_ in ((40, True), (28, False)):
        b.lrect(i - 1, 0, 11, 9, CONCRETE[1])
        if open_:
            b.lrect(i, 0, 9, 8, racks)
        else:
            b.lrect(i, 0, 9, 8, lambda a, z: CONCRETE[2] if z % 2 else CONCRETE[3])
    b.lrect(2, 0, 4, 7, GLASS[2])
    windows(b, [3, 12], [], [3, 9, 15, 21], w=3, h=4, seed=42, p=55)
    flat_roof(s, 4, 4, 58, 32, 22)
    for (u, v) in ((14, 10), (30, 14), (44, 9)):
        s.box(u, v, u + 6, v + 5, 22, 3, CONCRETE[4], CONCRETE[3], CONCRETE[1])
    # rails of stock in the yard, and boxes ready to ship
    for (u, v) in ((8, 40), (8, 52), (22, 40)):
        for k in range(10):
            x, y = at(s, u + k, v, 9)
            s.vl(x, y + 1, 6, ("#e06a8a", "#3fb0a5", "#f2c14e", "#6a63b8", WHITE, "#d9a441")[(k + v) % 6])
            s.p(x, y, "#8e96a4")
        for du in (0, 9):
            x, y = at(s, u + du, v)
            s.vl(x, y - 9, 9, "#8e96a4")
    for (u, v, n) in ((24, 54, 3), (30, 52, 2)):
        for k in range(n):
            crate(s, u, v, k * 4, 5, 5, 4, CARDBOARD[3], CARDBOARD[2], CARDBOARD[1])
    draw_vehicle(s, "van", "se", 36, 50, GARMENTVAN)
    selout(s)
    return s


def s_bread() -> Iso:
    s = Iso(2, 130)

    def lanes(u, v):
        if u > 35 and v < 42 and (v % 11) < 0.9:
            return "#c9c09a"
        return None
    yard(s, concrete(s, 43, lanes))
    glow(s, 20, 46, 14, "#ffb84d30")
    b = block(s, 4, 4, 34, 42, 0, 16, plain(CREAM))
    b.lrect(0, 0, 30, 2, BRICK[2])
    b.rrect(0, 0, 38, 2, BRICK[1])
    lettering_band(b, "l", 6, 9, "BREAD", MUSTARD[1], WHITE)
    b.lrect(19, 0, 8, 8, lambda a, z: INK if a in (0, 7) or z == 7 else (LIT[3] if z == 4 and a % 3 == 1 else LIT[2]))
    b.lwin(2, 3, 3, 4, True)
    # loading doors on the yard side, vans backed up to them
    for k in range(3):
        b.rrect(3 + k * 11, 0, 7, 9, lambda a, z: CONCRETE[1] if a in (0, 6) or z == 8 else LIT[1])
    flat_roof(s, 4, 4, 34, 42, 16)
    for (u, v) in ((12, 12), (22, 26)):
        s.box(u, v, u + 3, v + 3, 16, 7, CONCRETE[4], CONCRETE[3], CONCRETE[1])
        s.box(u - 1, v - 1, u + 4, v + 4, 23, 1, CONCRETE[3], CONCRETE[2], CONCRETE[1])
        steam(s, *at(s, u + 1.5, v + 1.5, 28), big=True)
    for k in range(3):
        draw_vehicle(s, "van", "se", 37, 6 + k * 11, BREADVAN)
    # trays of loaves on trolleys
    for (u, v) in ((8, 48), (14, 50), (8, 56)):
        for k in range(5):
            crate(s, u, v, 1 + k * 2, 5, 5, 2, "#c98a4a", "#a86a34", "#7a4a22")
            x, y = at(s, u + 2, v + 5, 2 + k * 2)
            s.p(x, y, "#e8b070")
    selout(s)
    return s


def s_furniture() -> Iso:
    s = Iso(2, 140)
    yard(s, concrete(s, 44))
    glow(s, 24, 40, 18, "#ffb84d2a")
    b = block(s, 4, 4, 50, 34, 0, 24, stone(STONE))

    def showroom(a, z):
        if a % 11 == 0 or z == 11:
            return STONE[1]
        k = a // 11
        if k % 2 == 0 and 1 <= z <= 3 and 2 <= a % 11 <= 8:
            return ("#2b8478", "#a86a34", "#6a63b8", "#d9a441")[k % 4] if z < 3 else INK  # sofas on show
        if k % 2 == 1 and a % 11 == 5 and z < 8:
            return INK if z < 7 else LIT[3]  # standard lamps
        return LIT[2] if z > 4 else LIT[1]
    b.lrect(0, 0, 45, 12, showroom)
    b.lrect(0, 12, 46, 1, STONE[4])
    lettering_band(b, "l", 6, 15, "FURNITURE", "#2c5743", CREAM[4])
    windows(b, [4, 15], [], [4, 11, 18, 25], w=4, h=5, seed=44, p=50)
    flat_roof(s, 4, 4, 50, 34, 24)
    # rooftop goods lift
    s.box(36, 8, 44, 16, 24, 8, ROOF[3], CONCRETE[3], CONCRETE[1])
    # stock out front: sofas, armchairs, stacked chairs, a wardrobe in its crate
    sofa(s, 8, 42, ["#2a1a14", "#6d3a2a", "#a65f47", "#c27c5e"])
    sofa(s, 24, 46, ["#1c1a3d", "#34306e", "#4b4596", "#6a63b8"])
    chair_stack(s, 42, 42, 3)
    chair_stack(s, 47, 40, 2, ["#173a36", "#1f5a50", "#2b8478", "#3fb0a5"])
    crate(s, 54, 20, 0, 6, 5, 14, WOOD[3], lambda i, z: WOOD[2] if i % 3 else WOOD[1], WOOD[1])
    crate(s, 54, 28, 0, 6, 5, 10, CARDBOARD[3], CARDBOARD[2], CARDBOARD[1])
    for (u, v) in ((6, 56), (40, 54)):
        s.cylinder(u, v, 0, 2, 3, ["#38231a", "#64402d", "#85573b", "#a2714d", "#c29068"])
        x, y = at(s, u, v, 3)
        s.ellipse(x, y - 2, 3, LEAF[3], LEAF[1])
    selout(s)
    return s


# ---------------------------------------------------------------- overlays

PICKETS = [
    ["#12261d", "#1f3f30", "#2c5743", "#3e7259"],
    ["#4f3a10", "#a87a26", "#d9a441", "#efc66a"],
    ["#1c1a3d", "#34306e", "#4b4596", "#6a63b8"],
    ["#3b1f1d", "#6a382d", "#8a4a38", "#a65f47"],
]


def ov_picket() -> Iso:
    """A peaceful picket line: workers with blank placards and a brazier."""
    s = Iso(1, 60)
    # brazier glow first, so it sits under everything
    bx, by = at(s, 3, 26)
    s.ellipse(bx, by, 9, "#ffb84d26")
    s.ellipse(bx, by, 5, "#ffb84d30")
    spots = ((8, 29), (13, 30), (18, 30), (23, 29))
    for k, (u, v) in enumerate(spots):
        x, y = at(s, u, v)
        stamp_figure(s, x, y, STAND, PICKETS[k], hair={"H": ("#3b2a22", "#6b4a2a", "#1c1a22", "#a0a0a0")[k],
                                                       "h": ("#2a1d18", "#4a3420", "#121016", "#7a7a7a")[k]})
        # placard on a stick, held up beside the head
        px = x - 3 + (k % 2)
        s.vl(px + 3, y - 16, 6, WOOD[1])
        s.rect(px, y - 22, 7, 5, WHITE)
        s.hl(px, y - 18, 7, "#d8d2c4")
        s.frame(px - 1, y - 23, 9, 7, "#7a7468")
    # the brazier: a drum with flames
    s.cylinder(3, 26, 0, 2, 4, ["#1a1414", "#2e2420", "#46362c", "#5a463a", "#6e5848"], cap="#ff9a3a")
    s.p(bx - 1, by - 7, "#ffb84d")
    s.p(bx, by - 8, LIT[3])
    s.p(bx + 1, by - 7, "#ff9a3a")
    s.p(bx, by - 6, LIT[2])
    return s


def ov_scaffold() -> Iso:
    """Scaffolding round the two street faces of a 1x1 building, and a hazard barrier."""
    s = Iso(1, 80)
    TOP = 38
    POLE = ("#a9b0bc", "#6e7686")

    def pole(u, v):
        x, y = at(s, u, v)
        s.vl(x, y - TOP, TOP, POLE[0])
        s.p(x, y, POLE[1])
        s.p(x, y - TOP, POLE[1])

    def line(p0, p1, col):
        (u0, v0, z0), (u1, v1, z1) = p0, p1
        n = int(max(abs(u1 - u0), abs(v1 - v0), abs(z1 - z0)) * 1.5) + 1
        for k in range(n + 1):
            t = k / n
            x, y = s.P(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, z0 + (z1 - z0) * t)
            s.p(int(x), int(y), col)

    us = (2, 10, 18, 26)
    # right face (u = 31) first, it sits behind the front corner
    for v in us:
        pole(31, v)
    for z in (12, 24, 36):
        s.box(29, 2, 31, 30, z - 1, 1, WOOD[3], WOOD[2], WOOD[1])
        line((31, 2, z + 5), (31, 30, z + 5), POLE[1])
    for k, v in enumerate(us[:-1]):
        z0 = 12 * (k % 3)
        line((31, v, z0), (31, v + 8, z0 + 12), POLE[1])
    # left face (v = 31)
    for u in us:
        pole(u, 31)
    for z in (12, 24, 36):
        s.box(2, 29, 30, 31, z - 1, 1, WOOD[3], WOOD[2], WOOD[1])
        line((2, 31, z + 5), (30, 31, z + 5), POLE[0])
    for k, u in enumerate(us[:-1]):
        z0 = 12 * ((k + 1) % 3)
        line((u, 31, z0), (u + 8, 31, z0 + 12), POLE[0])
    pole(31, 31)
    # toe boards
    for z in (12, 24, 36):
        line((2, 31, z), (31, 31, z), WOOD[1])
        line((31, 2, z), (31, 31, z), WOOD[0])
    # hazard-striped barrier along the front-left edge
    for k in range(24):
        x, y = at(s, 4 + k, 32)
        c = HAZARD[(k // 3) % 2]
        s.p(x, y - 5, c)
        s.p(x, y - 6, c)
        if k in (1, 22):
            s.vl(x, y - 4, 4, "#3a4252")
    x, y = at(s, 30, 30)
    s.grid(x - 2, y - 5, ["..o..", ".owo.", "owwwo", "ooooo"], {"o": "#f07a2a", "w": WHITE})
    return s


def ov_flag():
    """A small pennant on a pole; the renderer plants its base on a roof."""
    s = Spr(9, 16)
    s.vl(1, 1, 14, "#c9c3b5")
    s.vl(0, 2, 13, "#7a7468")
    s.p(1, 0, GOLD[3])
    s.p(0, 0, GOLD[2])
    s.p(1, 15, "#7a7468")
    s.grid(2, 1, [
        "ooooo..",
        "hhbbboo",
        "hbbbbbo",
        "bbbsso.",
        "oooo...",
    ], {"o": FLAG[0], "s": FLAG[1], "b": FLAG[2], "h": FLAG[3]})
    return s, (1, 15)
