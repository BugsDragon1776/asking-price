"""Parcel sprites: front-facing 3/4 view, 50x30 px (a 52x32 cell minus a 1 px alley).

The building stands on rows 0..26; rows 27..29 are the forecourt, where the
owner's ground plate shows through (drawn at runtime). Roofs use the neutral ROOF
ramp only and windows the LIT ramp only, so owner tints and vacancy are palette swaps.
"""

from __future__ import annotations

from palette import (
    BRICK, CONCRETE, COPPER, CREAM, DARK, FLAG, FOREST, GLASS, GOLD, INDIGO, INK, LEAF, LIT,
    MUSTARD, OFFWHITE, PINK, PLUM, ROOF, SAGE, SIDING, STONE, TRUNK, WHITE, WOOD, CRIMSON,
)
from pix import Spr, text, text_width

W, H = 50, 30
GROUND = 26  # last row of the building


def _h(*k: int) -> int:
    v = 2166136261
    for n in k:
        v = ((v ^ (n & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    return v


def win(s: Spr, x: int, y: int, w: int, h: int, ramp, lit: bool | None = None, sill=True, lintel=True) -> None:
    """A recessed window: lintel shadow above, glass, light sill below."""
    if lit is None:
        lit = _h(x, y, w) % 100 < 52
    if lit:
        s.rect(x, y, w, h, LIT[2])
        s.hl(x, y, w, LIT[1])
        if h >= 3:
            s.p(x, y + 1, LIT[3])
    else:
        s.rect(x, y, w, h, DARK[2])
        s.hl(x, y, w, DARK[1])
        if h >= 3 and w >= 2:
            s.p(x + w - 1, y + 1, DARK[3])
    if lintel:
        s.hl(x, y - 1, w, ramp[1])
    if sill:
        s.hl(x - (1 if w >= 3 else 0), y + h, w + (2 if w >= 3 else 0), ramp[4])


def side_outline(s: Spr, x: int, y0: int, y1: int, w: int, ramp) -> None:
    s.vl(x, y0, y1 - y0 + 1, ramp[0])
    s.vl(x + w - 1, y0, y1 - y0 + 1, ramp[0])


def base_course(s: Spr, x: int, w: int, ramp) -> None:
    s.hl(x, GROUND, w, ramp[0])
    s.hl(x + 1, GROUND - 1, w - 2, ramp[1])


def shingles(s: Spr, x: int, y: int, w: int, h: int) -> None:
    s.rect(x, y, w, h, ROOF[2])
    for yy in range(y, y + h):
        for xx in range(x, x + w):
            if (yy - y) % 2 == 1 and (xx + (yy // 2) * 2) % 4 == 0:
                s.p(xx, yy, ROOF[1])


def door(s: Spr, x: int, y: int, w: int, h: int, col, ramp_frame, knob=GOLD[3]) -> None:
    s.rect(x - 1, y - 1, w + 2, h + 1, ramp_frame[4])
    s.rect(x, y, w, h, col[2])
    s.vl(x, y, h, col[1])
    s.hl(x, y, w, col[1])
    if w >= 3:
        s.rect(x + 1, y + 2, w - 2, 1, col[3])
    s.p(x + w - 2, y + h // 2 + 1, knob)


def chimney(s: Spr, x: int, y: int, h: int) -> None:
    s.rect(x, y, 3, h, BRICK[2])
    s.vl(x + 2, y, h, BRICK[1])
    s.hl(x - 1, y, 5, BRICK[0])
    s.hl(x, y + 1, 3, BRICK[3])


def shrub(s: Spr, x: int, y: int, w: int = 4) -> None:
    s.hl(x + 1, y, w - 2, LEAF[3])
    s.hl(x, y + 1, w, LEAF[2])
    s.p(x + 1, y + 1, LEAF[4])
    s.hl(x, y + 2, w, LEAF[1])


def planter(s: Spr, x: int, y: int, w: int) -> None:
    s.hl(x, y + 1, w, WOOD[2])
    s.hl(x, y + 2, w, WOOD[1])
    for i in range(w):
        s.p(x + i, y, [LEAF[3], PINK, LEAF[2], "#ffd35c"][(x + i) % 4])


def tree(s: Spr, cx: int, top: int, size: int = 9) -> None:
    """Round street tree; trunk to the ground line."""
    r = size // 2
    for yy in range(size):
        for xx in range(size):
            dx, dy = xx - r, yy - r
            if dx * dx + dy * dy <= r * r + 1:
                c = LEAF[2]
                if dx + dy < -r // 2:
                    c = LEAF[3]
                if dx + dy < -r:
                    c = LEAF[4]
                if dx + dy > r // 2 + 1:
                    c = LEAF[1]
                s.p(cx - r + xx, top + yy, c)
    # rim
    for yy in range(size):
        for xx in range(size):
            dx, dy = xx - r, yy - r
            inside = dx * dx + dy * dy <= r * r + 1
            if inside:
                for ox, oy in ((1, 0), (0, 1)):
                    ddx, ddy = dx + ox, dy + oy
                    if ddx * ddx + ddy * ddy > r * r + 1:
                        s.p(cx - r + xx + ox, top + yy + oy, LEAF[0])
    s.vl(cx, top + size, max(0, GROUND + 1 - (top + size)), TRUNK[1])
    s.p(cx, top + size, TRUNK[0])


# ---------------------------------------------------------------- housing

def house_row() -> Spr:
    s = Spr(W, H)
    ramps = [BRICK, CREAM, SAGE]
    for i in range(3):
        x0, w = 1 + i * 16, 16
        r = ramps[i]
        # mansard roof band
        s.hl(x0, 3, w, ROOF[0])
        s.hl(x0, 4, w, ROOF[4])
        shingles(s, x0, 5, w, 3)
        s.hl(x0, 8, w, ROOF[1])
        s.vl(x0, 3, 6, ROOF[0])
        s.vl(x0 + w - 1, 3, 6, ROOF[0])
        # dormer
        dx = x0 + 5
        s.rect(dx - 1, 2, 7, 1, ROOF[0])
        s.rect(dx, 3, 5, 4, r[3])
        s.vl(dx - 1, 3, 4, ROOF[0])
        s.vl(dx + 5, 3, 4, ROOF[0])
        win(s, dx + 1, 4, 3, 2, r, sill=False, lintel=False)
        # facade
        s.rect(x0, 9, w, GROUND - 9 + 1, r[2])
        s.hl(x0, 9, w, r[4])
        s.hl(x0, 10, w, r[1])
        if r is BRICK:
            for yy in range(12, GROUND, 3):
                for xx in range(x0 + 1 + (yy % 2) * 2, x0 + w - 1, 4):
                    s.p(xx, yy, r[1])
        side_outline(s, x0, 3, GROUND, w, r)
        # upper floor
        win(s, x0 + 3, 12, 3, 4, r)
        win(s, x0 + 10, 12, 3, 4, r)
        # door + bay
        door(s, x0 + 3, 20, 3, 6, [WOOD, INDIGO, FOREST][i], r)
        s.rect(x0 + 8, 18, 6, 1, r[4])
        win(s, x0 + 9, 19, 4, 4, r, lit=True, lintel=False)
        s.hl(x0 + 8, 23, 6, r[0])
        s.hl(x0 + 8, 24, 6, r[1])
        base_course(s, x0, w, r)
        # stoop
        s.hl(x0 + 2, 27, 5, CONCRETE[3])
        s.hl(x0 + 2, 28, 5, CONCRETE[1])
    chimney(s, 15, 0, 4)
    chimney(s, 31, 0, 4)
    return s


def house_walkup() -> Spr:
    s = Spr(W, H)
    x0, w = 2, 46
    r = BRICK
    # flat roof seen from above: parapet + roof deck + water tank
    s.hl(x0, 2, w, ROOF[0])
    s.rect(x0, 3, w, 3, ROOF[2])
    s.hl(x0, 3, w, ROOF[3])
    for xx in range(x0 + 2, x0 + w - 2, 5):
        s.p(xx, 4, ROOF[1])
    # water tank on stilts
    s.rect(34, 0, 6, 3, WOOD[2])
    s.hl(34, 0, 6, WOOD[3])
    s.vl(39, 0, 3, WOOD[1])
    s.hl(33, 0, 1, WOOD[0])
    s.p(35, 3, WOOD[0])
    s.p(38, 3, WOOD[0])
    s.vl(x0, 2, 5, ROOF[0])
    s.vl(x0 + w - 1, 2, 5, ROOF[0])
    # cornice
    s.hl(x0 - 1, 6, w + 2, STONE[3])
    s.hl(x0 - 1, 7, w + 2, STONE[1])
    # facade
    s.rect(x0, 8, w, GROUND - 8 + 1, r[2])
    for yy in range(9, GROUND, 2):
        for xx in range(x0 + 1 + (yy % 4), x0 + w - 1, 6):
            s.p(xx, yy, r[1])
    side_outline(s, x0, 2, GROUND, w, r)
    # three floors x 5 windows, centre bay is the stairwell
    for fl, y in enumerate((10, 15)):
        for k, xx in enumerate((5, 12, 22, 32, 39)):
            if k == 2:
                win(s, xx + 1, y, 3, 3, r)
            else:
                win(s, xx, y, 4, 3, r)
    # ground floor
    win(s, 5, 21, 4, 3, r)
    win(s, 12, 21, 4, 3, r)
    win(s, 32, 21, 4, 3, r)
    win(s, 39, 21, 4, 3, r)
    # entrance with canopy
    s.hl(20, 19, 9, STONE[3])
    s.hl(20, 20, 9, STONE[1])
    door(s, 23, 21, 4, 5, FOREST, STONE)
    s.p(21, 22, LIT[3])
    s.p(27, 22, LIT[3])
    # fire escape on the right bays
    for y in (14, 19):
        s.hl(30, y, 15, INK)
        for xx in range(30, 45, 2):
            s.p(xx, y - 1, "#3a4252")
    s.vl(44, 9, 10, "#3a4252")
    for k in range(4):
        s.p(41 - k, 15 + k, "#566074")
    base_course(s, x0, w, r)
    s.hl(22, 27, 6, CONCRETE[3])
    s.hl(22, 28, 6, CONCRETE[1])
    # bins
    s.rect(9, 26, 3, 3, "#3f5a4b")
    s.hl(9, 26, 3, "#5d7d69")
    return s


def house_lofts() -> Spr:
    s = Spr(W, H)
    x0, w = 1, 48
    r = CONCRETE
    # sawtooth roof: four teeth with skylights
    for t in range(4):
        tx = x0 + t * 12
        for k in range(12):
            top = 1 + (11 - k) // 3
            s.vl(tx + k, top, 7 - top + 1, ROOF[2])
            s.p(tx + k, top, ROOF[0])
        s.vl(tx + 11, 1, 7, ROOF[0])
        s.rect(tx + 9, 2, 2, 5, GLASS[3])
        s.vl(tx + 10, 2, 5, GLASS[2])
        s.hl(tx, 7, 12, ROOF[1])
    # facade: pale concrete with brick ground floor
    s.rect(x0, 8, w, GROUND - 8 + 1, r[3])
    s.hl(x0, 8, w, r[4])
    s.rect(x0, 18, w, GROUND - 18 + 1, BRICK[2])
    for yy in range(19, GROUND, 2):
        for xx in range(x0 + 1 + (yy % 4), x0 + w - 1, 5):
            s.p(xx, yy, BRICK[1])
    side_outline(s, x0, 1, GROUND, w, r)
    s.hl(x0, 17, w, r[1])
    # huge factory windows with muntins
    for k in range(3):
        wx = 4 + k * 15
        s.rect(wx - 1, 9, 13, 8, r[1])
        lit = k != 1
        for yy in range(10, 16):
            for xx in range(wx, wx + 11):
                if (xx - wx) % 4 == 3 or yy == 13:
                    s.p(xx, yy, r[0])
                else:
                    s.p(xx, yy, (LIT[2] if lit else DARK[2]) if yy != 10 else (LIT[1] if lit else DARK[1]))
        s.hl(wx - 1, 16, 13, r[4])
    # a mural splash on the brick
    s.grid(4, 19, [
        ".mm..",
        "mmyy.",
        ".tyy.",
        "..t..",
    ], {"m": "#e06a8a", "y": "#f2c14e", "t": "#3fb0a5"})
    # loading door + roll shutter
    s.rect(20, 19, 10, 8, CONCRETE[1])
    for yy in range(20, 27, 2):
        s.hl(21, yy, 8, CONCRETE[2])
    s.hl(19, 18, 12, CONCRETE[4])
    # ground windows
    win(s, 35, 20, 4, 4, BRICK)
    win(s, 42, 20, 4, 4, BRICK)
    win(s, 12, 20, 4, 4, BRICK)
    base_course(s, x0, w, BRICK)
    # bike + plant
    s.grid(32, 26, ["o.o", ".#.", "o.o"][1:], {"o": INK, "#": "#e3b341"})
    planter(s, 40, 26, 6)
    return s


def house_duplex() -> Spr:
    s = Spr(W, H)
    r = SIDING
    x0, w = 6, 38
    # gable roof, front-facing ridge
    for row in range(10):
        y = 1 + row
        half = 3 + row * 2
        cx = x0 + w // 2
        s.hl(cx - half, y, half * 2, ROOF[2] if row > 0 else ROOF[0])
        s.p(cx - half, y, ROOF[0])
        s.p(cx + half - 1, y, ROOF[0])
        if row > 0 and row % 2 == 0:
            for xx in range(cx - half + 1 + (row % 4), cx + half - 1, 4):
                s.p(xx, y, ROOF[1])
        if 0 < row:
            s.p(cx - half + 1, y, ROOF[3])
    s.hl(x0 - 3, 11, w + 6, ROOF[1])
    # gable end (siding triangle) with round window
    cx = x0 + w // 2
    for row in range(2, 9):
        half = row + 0
        s.hl(cx - half, 2 + row, half * 2, r[3])
    s.rect(cx - 2, 6, 4, 3, LIT[2])
    s.hl(cx - 2, 6, 4, LIT[1])
    s.hl(cx - 3, 9, 6, r[4])
    # walls with clapboard lines
    s.rect(x0, 12, w, GROUND - 12 + 1, r[2])
    for yy in range(13, GROUND, 2):
        s.hl(x0 + 1, yy, w - 2, r[3])
    side_outline(s, x0, 12, GROUND, w, r)
    s.vl(cx - 1, 12, GROUND - 12, r[1])
    # upper windows (two per unit)
    for xx in (9, 15, 28, 34):
        win(s, xx, 13, 4, 4, r)
        s.p(xx - 1, 13, WHITE)
        s.p(xx + 4, 13, WHITE)
    # porch roof + posts
    s.hl(x0 - 2, 19, w + 4, ROOF[3])
    s.hl(x0 - 2, 20, w + 4, ROOF[1])
    for px in (x0 - 1, cx - 1, x0 + w):
        s.vl(px, 21, 6, WHITE)
    # doors and windows on porch
    door(s, 12, 22, 3, 5, PLUM, SIDING)
    door(s, 30, 22, 3, 5, MUSTARD + [MUSTARD[3]], SIDING)
    win(s, 18, 22, 5, 3, r, lit=True, lintel=False)
    win(s, 36, 22, 5, 3, r, lit=False, lintel=False)
    base_course(s, x0, w, r)
    # porch rail + steps
    s.hl(x0, 24, 4, WHITE)
    s.hl(x0 + w - 4, 24, 4, WHITE)
    s.hl(12, 27, 4, CONCRETE[3])
    s.hl(30, 27, 4, CONCRETE[3])
    # garden: tree left, hedge right
    tree(s, 3, 9, 7)
    shrub(s, 44, 24, 5)
    shrub(s, 1, 24, 4)
    return s


# ---------------------------------------------------------------- retail

def retail_upper(kind: int) -> Spr:
    """Upper storeys of a Lark Street shop (rows 0..15). Front is stamped on later."""
    s = Spr(W, H)
    x0, w = 1, 48
    if kind == 0:  # brick with stone cornice and a pitched slate roof
        r = BRICK
        s.hl(x0, 1, w, ROOF[0])
        s.hl(x0, 2, w, ROOF[4])
        shingles(s, x0, 3, w, 3)
        s.vl(x0, 1, 5, ROOF[0])
        s.vl(x0 + w - 1, 1, 5, ROOF[0])
        chimney(s, 8, 0, 3)
        s.hl(x0 - 1, 6, w + 2, STONE[4])
        s.hl(x0 - 1, 7, w + 2, STONE[1])
        s.rect(x0, 8, w, 9, r[2])
        for yy in range(9, 16, 2):
            for xx in range(x0 + 1 + (yy % 4), x0 + w - 1, 5):
                s.p(xx, yy, r[1])
        for xx in (5, 14, 31, 40):
            win(s, xx, 10, 4, 4, r)
        # arched centre window
        s.rect(22, 10, 6, 4, LIT[2])
        s.hl(23, 9, 4, LIT[1])
        s.hl(21, 14, 8, r[4])
        s.hl(22, 9, 1, r[1])
        s.hl(27, 9, 1, r[1])
    elif kind == 1:  # cream stucco, flat roof with a rooftop garden
        r = CREAM
        s.hl(x0, 3, w, ROOF[0])
        s.rect(x0, 4, w, 3, ROOF[2])
        s.hl(x0, 4, w, ROOF[3])
        s.vl(x0, 3, 4, ROOF[0])
        s.vl(x0 + w - 1, 3, 4, ROOF[0])
        for xx in range(6, 44, 7):
            s.p(xx, 3, LEAF[3])
            s.p(xx + 1, 2, LEAF[4])
            s.p(xx + 1, 3, LEAF[2])
        s.rect(x0, 7, w, 10, r[2])
        s.hl(x0, 7, w, r[4])
        s.hl(x0, 8, w, r[1])
        for xx in (5, 13, 21, 29, 37):
            win(s, xx, 10, 5, 4, r)
            s.hl(xx, 14, 5, WOOD[2])
            s.p(xx + 1, 13, PINK if xx % 2 else LEAF[3])
    else:  # blue siding over the shop, gabled dormers
        r = SIDING
        for k in range(2):
            gx = 6 + k * 24
            for row in range(5):
                s.hl(gx + 6 - row * 2, 1 + row, 2 + row * 4, ROOF[2])
                s.p(gx + 6 - row * 2, 1 + row, ROOF[0])
                s.p(gx + 7 + row * 2, 1 + row, ROOF[0])
        s.hl(x0, 5, w, ROOF[0])
        s.rect(x0, 6, w, 2, ROOF[2])
        s.hl(x0, 6, w, ROOF[3])
        s.vl(x0, 5, 3, ROOF[0])
        s.vl(x0 + w - 1, 5, 3, ROOF[0])
        for k in range(2):
            gx = 6 + k * 24
            win(s, gx + 5, 3, 4, 3, r, lintel=False, sill=False)
        s.rect(x0, 8, w, 9, r[2])
        for yy in range(9, 16, 2):
            s.hl(x0 + 1, yy, w - 2, r[3])
        for xx in (5, 13, 22, 31, 39):
            win(s, xx, 10, 4, 4, r)
    side_outline(s, x0, 1, 16, w, r)
    return s


def _awning(s: Spr, y: int, a, b, scallop=True, x0: int = 1, w: int = 48) -> None:
    """Striped awning spanning the shopfront, 3 rows + scallops."""
    for yy in range(y, y + 3):
        for xx in range(x0, x0 + w):
            s.p(xx, yy, a if ((xx - x0) // 3) % 2 == 0 else b)
    s.hl(x0, y, w, "#00000033")
    for xx in range(x0, x0 + w):
        stripe = a if ((xx - x0) // 3) % 2 == 0 else b
        if scallop and (xx - x0) % 3 != 2:
            s.p(xx, y + 3, stripe)
    s.hl(x0 - 1, y - 1, w + 2, INK)


def _shopwindow(s: Spr, x: int, y: int, w: int, h: int, frame, warm=True) -> None:
    s.rect(x - 1, y - 1, w + 2, h + 2, frame)
    s.rect(x, y, w, h, LIT[2] if warm else GLASS[3])
    s.hl(x, y, w, LIT[1] if warm else GLASS[2])
    # diagonal glint
    for k in range(min(w, h) - 1):
        if x + 2 + k < x + w:
            s.p(x + 2 + k, y + h - 1 - k, LIT[3] if warm else GLASS[4])


def _shop_base(s: Spr, wall) -> None:
    s.rect(1, 17, 48, 10, wall[2])
    s.vl(1, 16, 11, wall[0])
    s.vl(48, 16, 11, wall[0])
    s.hl(1, GROUND, 48, wall[0])


def front_cafe() -> Spr:
    s = Spr(W, H)
    _shop_base(s, SAGE)
    s.rect(1, 16, 48, 2, FOREST[1])
    _awning(s, 18, SAGE[3], CREAM[3])
    _shopwindow(s, 4, 22, 16, 4, SAGE[0])
    _shopwindow(s, 30, 22, 16, 4, SAGE[0])
    # people silhouettes in the window
    s.vl(9, 24, 2, PLUM[1])
    s.p(9, 23, PLUM[2])
    s.vl(37, 24, 2, INDIGO[1])
    s.p(37, 23, INDIGO[2])
    s.rect(22, 22, 6, 5, SAGE[0])
    s.rect(23, 23, 4, 4, LIT[1])
    s.p(26, 25, GOLD[3])
    # hanging cup sign
    s.grid(43, 11, [
        "xxxxx",
        "xwwwx",
        "xwwgx",
        "xwwgx",
        "xxxxx",
    ], {"x": FOREST[0], "w": WHITE, "g": WHITE})
    s.p(48, 11, INK)
    # sidewalk table
    s.hl(2, 27, 5, WHITE)
    s.vl(4, 28, 2, OFFWHITE)
    s.p(1, 28, WOOD[3])
    s.p(7, 28, WOOD[3])
    s.p(3, 26, "#c0805a")
    return s


def front_records() -> Spr:
    s = Spr(W, H)
    _shop_base(s, PLUM)
    # fascia with a big vinyl
    s.rect(1, 16, 48, 4, INDIGO[1])
    s.hl(1, 16, 48, INDIGO[3])
    s.hl(1, 19, 48, INDIGO[0])
    s.grid(22, 14, [
        ".kkkk.",
        "kkppkk",
        "kpwwpk",
        "kkppkk",
        ".kkkk.",
    ], {"k": INK, "p": PINK, "w": WHITE})
    # neon strip
    s.hl(3, 18, 16, PINK)
    s.hl(31, 18, 16, PINK)
    _shopwindow(s, 4, 21, 15, 5, PLUM[0])
    # album covers in the window
    for k, c in enumerate(("#f2c14e", "#3fb0a5", PINK, "#e06a3a")):
        s.rect(5 + k * 3, 23, 2, 2, c)
    s.rect(22, 21, 6, 6, PLUM[0])
    s.rect(23, 22, 4, 5, DARK[2])
    s.p(26, 24, GOLD[3])
    _shopwindow(s, 31, 21, 15, 5, PLUM[0])
    for k, c in enumerate(("#6a63b8", "#e3b341", "#3fb0a5", "#d64b5a")):
        s.rect(32 + k * 3, 23, 2, 2, c)
    # sandwich board
    s.grid(44, 26, ["kk", "wk", "kk"], {"k": INK, "w": PINK})
    return s


def front_bakery() -> Spr:
    s = Spr(W, H)
    _shop_base(s, CREAM)
    s.rect(1, 16, 48, 2, WOOD[1])
    _awning(s, 18, MUSTARD[2], CREAM[4])
    _shopwindow(s, 3, 22, 17, 4, WOOD[0])
    _shopwindow(s, 30, 22, 17, 4, WOOD[0])
    # loaves & croissants on the shelf
    for xx in (5, 10, 15, 32, 37, 42):
        s.hl(xx, 24, 3, "#b46a2e")
        s.p(xx + 1, 23, "#d99146")
        s.p(xx, 25, "#7c3f1a")
        s.p(xx + 2, 25, "#7c3f1a")
    s.rect(22, 22, 6, 5, WOOD[0])
    s.rect(23, 23, 4, 4, WOOD[2])
    s.p(23, 24, LIT[3])
    s.p(26, 25, GOLD[3])
    # bread sign
    s.grid(4, 11, [
        "kkkkkk",
        "kbbbbk",
        "bBbBbb",
        "kbbbbk",
        "kkkkkk",
    ], {"k": WOOD[0], "b": "#d99146", "B": "#7c3f1a"})
    s.vl(3, 11, 5, INK)
    # flour sacks
    s.rect(45, 26, 3, 3, CREAM[4])
    s.hl(45, 26, 3, CREAM[2])
    return s


def front_books() -> Spr:
    s = Spr(W, H)
    _shop_base(s, FOREST + [FOREST[3]])
    s.rect(1, 16, 48, 4, FOREST[2])
    s.hl(1, 16, 48, FOREST[3])
    s.hl(1, 19, 48, FOREST[0])
    # gold lettering squiggle
    for xx in range(14, 37):
        if xx % 4 != 3:
            s.p(xx, 17 + (xx % 2), GOLD[3])
    _shopwindow(s, 4, 21, 15, 5, FOREST[0])
    _shopwindow(s, 31, 21, 15, 5, FOREST[0])
    spines = ("#b8394a", "#3fb0a5", "#e3b341", "#6a63b8", "#e8e0c8", "#e06a3a", "#4f9259")
    for k in range(14):
        c = spines[(k * 3) % len(spines)]
        s.vl(4 + k, 23 + (k % 3 == 0), 3 - (k % 3 == 0), c)
        s.vl(31 + k, 23 + (k % 4 == 1), 3 - (k % 4 == 1), spines[(k * 5 + 1) % len(spines)])
    s.rect(22, 21, 6, 6, FOREST[0])
    s.rect(23, 22, 4, 5, LIT[1])
    s.p(26, 24, GOLD[3])
    # bargain cart
    s.hl(40, 27, 7, WOOD[2])
    s.p(41, 26, "#b8394a")
    s.p(42, 26, "#e3b341")
    s.p(43, 26, "#3fb0a5")
    s.p(40, 28, INK)
    s.p(46, 28, INK)
    return s


def front_boutique() -> Spr:
    """Concept store: white, minimal, one plant, no prices anywhere."""
    s = Spr(W, H)
    _shop_base(s, ["#2b2f39", "#9aa0ad", "#e9e6df", "#f6f4ef", "#ffffff"])
    s.rect(1, 16, 48, 3, "#1b1e26")
    s.hl(20, 17, 10, "#e9e6df")
    s.rect(4, 20, 42, 6, "#c7d3df")
    s.hl(4, 20, 42, "#9fb0c2")
    for xx in (18, 32):
        s.vl(xx, 20, 6, "#1b1e26")
    for k in range(4):
        s.p(10 + k, 25 - k, "#eef4fa")
        s.p(36 + k, 25 - k, "#eef4fa")
    s.rect(22, 21, 6, 5, "#1b1e26")
    s.p(26, 23, GOLD[3])
    # a single, expensive object on a plinth
    s.rect(10, 23, 3, 3, "#1b1e26")
    s.p(11, 22, "#d64b5a")
    # one plant
    s.rect(40, 26, 3, 2, "#c9bc9f")
    s.p(41, 24, LEAF[3])
    s.p(40, 25, LEAF[2])
    s.p(42, 25, LEAF[4])
    return s


CREST = [
    ".g.g.g.",
    ".ggggg.",
    "gwwrwwg",
    "gwrrrwg",
    "gwwrwwg",
    ".gwwwg.",
    "..ggg..",
]


def front_ashcombe() -> Spr:
    """An Ashcombe-run shop: crimson awning, dark panelling, gold crest."""
    s = Spr(W, H)
    _shop_base(s, WOOD)
    s.rect(1, 16, 48, 2, CRIMSON[0])
    _awning(s, 18, CRIMSON[3], CRIMSON[1])
    _shopwindow(s, 4, 22, 15, 4, WOOD[0])
    _shopwindow(s, 31, 22, 15, 4, WOOD[0])
    # wares: hats and teacups, very dear
    s.grid(6, 23, ["kkk.", "kkkk"], {"k": INK})
    s.grid(12, 24, ["ww", "ww"], {"w": WHITE})
    s.grid(33, 23, [".kk.", "kkkk"], {"k": "#3b2a3d"})
    s.grid(40, 24, ["ww", "ww"], {"w": WHITE})
    s.rect(22, 21, 6, 6, WOOD[0])
    s.rect(23, 22, 4, 5, CRIMSON[1])
    s.p(26, 24, GOLD[3])
    # crest on the fascia, overlapping the awning
    s.grid(21, 10, CREST, {"g": GOLD[2], "w": CRIMSON[4], "r": CRIMSON[1]})
    s.hl(22, 17, 5, GOLD[1])
    # brass lamps
    s.p(20, 21, GOLD[3])
    s.p(29, 21, GOLD[3])
    # red carpet
    s.hl(22, 27, 6, CRIMSON[2])
    s.hl(22, 28, 6, CRIMSON[1])
    return s


def front_boarded() -> Spr:
    s = Spr(W, H)
    _shop_base(s, CONCRETE)
    s.rect(1, 16, 48, 4, CONCRETE[1])
    s.hl(1, 16, 48, CONCRETE[2])
    # torn awning frame
    s.hl(1, 20, 48, INK)
    for xx in (2, 16, 33, 47):
        s.p(xx, 21, INK)
    # plywood
    for (x, w) in ((3, 17), (21, 8), (30, 17)):
        s.rect(x, 21, w, 6, "#b48a5a")
        s.hl(x, 21, w, "#c9a072")
        for xx in range(x + 4, x + w, 5):
            s.vl(xx, 21, 6, "#8f6a42")
        for k in range(min(w, 6)):
            s.p(x + k + (w - 6) // 2, 21 + k, "#8f6a42")
    # stray posters
    s.rect(6, 22, 3, 3, "#d9cdb4")
    s.p(7, 23, "#b8394a")
    s.rect(41, 22, 2, 3, "#e3b341")
    # TO LET board on the fascia
    tw = text_width("TO LET")
    bx = (W - (tw + 4)) // 2
    s.box(bx, 9, tw + 4, 9, WHITE, CRIMSON[1])
    text(s, bx + 2, 11, "TO LET", CRIMSON[2])
    # litter
    s.p(12, 28, OFFWHITE)
    s.p(36, 27, "#8a8f9c")
    return s


# ---------------------------------------------------------------- offices

def office_lowrise() -> Spr:
    s = Spr(W, H)
    r = STONE
    x0, w = 2, 46
    # roof deck with HVAC
    s.hl(x0, 5, w, ROOF[0])
    s.rect(x0, 6, w, 3, ROOF[2])
    s.hl(x0, 6, w, ROOF[3])
    s.vl(x0, 5, 4, ROOF[0])
    s.vl(x0 + w - 1, 5, 4, ROOF[0])
    s.box(8, 3, 7, 4, CONCRETE[3], CONCRETE[0])
    s.hl(9, 4, 5, CONCRETE[1])
    s.box(32, 2, 5, 5, CONCRETE[3], CONCRETE[0])
    s.p(34, 4, CONCRETE[1])
    s.box(39, 4, 4, 3, CONCRETE[2], CONCRETE[0])
    # facade with ribbon windows
    s.rect(x0, 9, w, GROUND - 9 + 1, r[3])
    s.hl(x0, 9, w, r[4])
    side_outline(s, x0, 5, GROUND, w, r)
    for y in (11, 17):
        s.hl(x0 + 2, y - 1, w - 4, r[1])
        for xx in range(x0 + 2, x0 + w - 2):
            seg = (xx - x0 - 2) // 7
            lit = _h(seg, y, 3) % 10 < 3
            col = LIT[2] if lit else DARK[2]
            if (xx - x0 - 2) % 7 == 6:
                col = r[1]
            s.vl(xx, y, 4, col)
            s.p(xx, y, LIT[1] if lit and (xx - x0 - 2) % 7 != 6 else (DARK[1] if (xx - x0 - 2) % 7 != 6 else r[1]))
        s.hl(x0 + 1, y + 4, w - 2, r[4])
    # entrance canopy
    s.hl(18, 22, 14, CONCRETE[0])
    s.hl(19, 23, 12, GLASS[3])
    s.rect(20, 23, 10, 4, GLASS[3])
    s.hl(20, 23, 10, LIT[2])
    s.vl(25, 23, 4, GLASS[1])
    s.rect(4, 23, 12, 3, r[1])
    s.rect(34, 23, 12, 3, r[1])
    base_course(s, x0, w, r)
    # flags out front? Just tidy hedges.
    shrub(s, 5, 26, 6)
    shrub(s, 39, 26, 6)
    return s


def office_glass() -> Spr:
    s = Spr(W, H)
    x0, w = 4, 42
    # roof crown
    s.hl(x0, 0, w, ROOF[0])
    s.rect(x0, 1, w, 2, ROOF[2])
    s.hl(x0, 1, w, ROOF[4])
    s.vl(x0, 0, 3, ROOF[0])
    s.vl(x0 + w - 1, 0, 3, ROOF[0])
    s.rect(20, 0, 2, 1, ROOF[3])
    # curtain wall
    s.rect(x0, 3, w, GROUND - 3 + 1, GLASS[2])
    for yy in range(3, GROUND):
        for xx in range(x0, x0 + w):
            col = GLASS[2]
            if (xx - x0) % 6 == 0:
                col = GLASS[0]
            elif yy % 4 == 2:
                col = GLASS[1]
            else:
                # sky reflections: diagonal bands
                d = (xx + yy * 1) % 23
                if d < 3:
                    col = GLASS[4] if d == 1 else GLASS[3]
                elif (xx // 6 + yy // 4) % 5 == 0 and yy < 21:
                    col = LIT[2] if yy % 4 != 3 else LIT[1]
            s.p(xx, yy, col)
    side_outline(s, x0, 0, GROUND, w, GLASS)
    # lobby
    s.rect(x0 + 1, 21, w - 2, 6, LIT[2])
    s.hl(x0 + 1, 21, w - 2, CONCRETE[0])
    for xx in range(x0 + 4, x0 + w - 1, 6):
        s.vl(xx, 22, 5, GLASS[1])
    s.rect(22, 23, 6, 4, GLASS[1])
    s.vl(25, 23, 4, GLASS[0])
    # little lobby people & a plant
    s.vl(12, 24, 3, INK)
    s.vl(33, 24, 3, "#3a2a40")
    s.p(39, 24, LEAF[3])
    s.p(38, 25, LEAF[2])
    s.p(40, 25, LEAF[4])
    s.vl(39, 26, 1, WOOD[1])
    s.hl(x0, GROUND, w, GLASS[0])
    # plaza steps
    s.hl(x0 + 2, 27, w - 4, CONCRETE[3])
    s.hl(x0 + 4, 28, w - 8, CONCRETE[2])
    return s


def office_chambers() -> Spr:
    s = Spr(W, H)
    r = BRICK
    x0, w = 2, 46
    # mansard with dormers
    s.hl(x0 + 2, 1, w - 4, ROOF[0])
    s.hl(x0 + 1, 2, w - 2, ROOF[4])
    shingles(s, x0, 3, w, 4)
    s.vl(x0, 2, 5, ROOF[0])
    s.vl(x0 + w - 1, 2, 5, ROOF[0])
    for xx in (8, 22, 36):
        s.rect(xx - 1, 1, 7, 1, STONE[1])
        s.rect(xx, 2, 5, 4, STONE[3])
        s.p(xx + 2, 1, STONE[3])
        win(s, xx + 1, 3, 3, 3, STONE, sill=False, lintel=False)
    # stone cornice with dentils
    s.hl(x0 - 1, 7, w + 2, STONE[4])
    for xx in range(x0, x0 + w, 2):
        s.p(xx, 8, STONE[1])
    # brick facade, stone quoins
    s.rect(x0, 9, w, GROUND - 9 + 1, r[2])
    for yy in range(9, GROUND):
        for xx in range(x0 + 1 + ((yy // 2) % 2) * 2, x0 + w - 1, 4):
            if yy % 2 == 0:
                s.p(xx, yy, r[3])
    for yy in range(9, GROUND, 2):
        s.p(x0 + 1, yy, STONE[3])
        s.p(x0 + w - 2, yy, STONE[3])
    side_outline(s, x0, 2, GROUND, w, r)
    # arched windows, two floors
    for xx in (6, 14, 30, 38):
        for y in (11, 17):
            s.hl(xx + 1, y - 1, 2, STONE[3])
            s.p(xx, y, STONE[3])
            s.p(xx + 3, y, STONE[3])
            win(s, xx, y, 4, 4, r, lintel=False)
            s.p(xx, y, STONE[3])
            s.p(xx + 3, y, STONE[3])
    # centre bay: stone surround, arched door, brass plaque
    s.rect(20, 9, 10, 18, STONE[2])
    s.vl(20, 9, 18, STONE[1])
    s.vl(29, 9, 18, STONE[1])
    win(s, 22, 11, 6, 4, STONE)
    s.rect(22, 19, 6, 8, WOOD[0])
    s.hl(23, 18, 4, WOOD[0])
    s.rect(23, 19, 4, 8, WOOD[2])
    s.vl(25, 19, 8, WOOD[1])
    s.p(23, 19, LIT[3])
    s.p(26, 19, LIT[3])
    s.rect(31, 23, 2, 2, GOLD[2])
    base_course(s, x0, w, r)
    s.hl(20, 27, 10, STONE[3])
    s.hl(19, 28, 12, STONE[1])
    # lamps
    s.p(19, 21, LIT[3])
    s.p(30, 21, LIT[3])
    return s


# ---------------------------------------------------------------- the Ashcombe Building

def ashcombe_building() -> Spr:
    """50 x 46: rises 16 px above its cell into Ledger Square's skyline."""
    s = Spr(W, 46)
    off = 16  # rows 16..45 correspond to a normal sprite's rows 0..29
    G = GROUND + off
    st = STONE
    # clock tower
    tx, tw = 19, 12
    s.rect(tx, 7, tw, 12, st[3])
    s.vl(tx, 7, 12, st[0])
    s.vl(tx + tw - 1, 7, 12, st[0])
    s.vl(tx + tw - 2, 8, 10, st[1])
    # copper cupola
    for row in range(6):
        half = 2 + row
        s.hl(tx + tw // 2 - half, 1 + row, half * 2, COPPER[2])
        s.p(tx + tw // 2 - half, 1 + row, COPPER[0])
        s.p(tx + tw // 2 + half - 1, 1 + row, COPPER[0])
        s.p(tx + tw // 2 - half + 1, 1 + row, COPPER[4])
    s.hl(tx - 1, 6, tw + 2, COPPER[1])
    s.hl(tx - 1, 7, tw + 2, st[4])
    # flagpole + flag (FLAG ramp is swapped to the owner's colours)
    s.vl(25, 0, 2, GOLD[2])
    s.vl(24, 0, 2, GOLD[1])
    s.grid(26, 0, [], {})
    # clock face
    s.grid(tx + 2, 9, [
        ".kkkkkk.",
        "kwwwwwwk",
        "kwwwkwwk",
        "kwwwkkwk",
        "kwwwwwwk",
        ".kkkkkk.",
    ], {"k": GOLD[1], "w": WHITE})
    s.hl(tx + 3, 16, 6, st[1])
    # main block roof (balustrade)
    s.hl(1, 17, 48, ROOF[0])
    s.rect(1, 18, 48, 2, ROOF[2])
    s.hl(1, 18, 48, ROOF[3])
    for xx in range(2, 48, 2):
        s.p(xx, 16, st[3])
    s.hl(1, 15, 48, st[4])
    s.vl(1, 15, 5, st[0])
    s.vl(48, 15, 5, st[0])
    # re-draw tower base over the balustrade
    s.rect(tx, 15, tw, 5, st[3])
    s.vl(tx, 15, 5, st[0])
    s.vl(tx + tw - 1, 15, 5, st[0])
    s.hl(tx + 1, 16, tw - 2, st[1])
    # entablature
    s.hl(0, 20, 50, st[4])
    s.hl(0, 21, 50, st[2])
    s.hl(0, 22, 50, st[1])
    # wings with tall windows
    s.rect(1, 23, 48, G - 23 + 1, st[3])
    for yy in range(25, G, 3):
        s.hl(2, yy, 46, st[2])
    side_outline(s, 1, 20, G, 48, st)
    for xx in (4, 9, 38, 43):
        win(s, xx, 25, 3, 5, st, lintel=False)
        win(s, xx, 33, 3, 6, st, lintel=False)
    # portico: pediment + columns
    for row in range(5):
        half = 4 + row * 3
        s.hl(25 - half, 23 + row, half * 2, st[4] if row == 0 else st[3])
        s.p(25 - half, 23 + row, st[0])
        s.p(25 + half - 1, 23 + row, st[0])
    s.grid(22, 24, ["..g..", ".grg.", "..g.."], {"g": GOLD[2], "r": CRIMSON[2]})
    s.hl(12, 28, 26, st[0])
    s.hl(12, 29, 26, st[4])
    s.rect(13, 30, 24, G - 30 + 1, DARK[1])
    s.rect(14, 31, 22, 9, LIT[2])
    s.hl(14, 31, 22, LIT[1])
    for xx in range(13, 38, 4):
        s.vl(xx, 30, G - 30, st[4])
        s.vl(xx + 1, 30, G - 30, st[2])
        s.p(xx, 30, st[3])
        s.p(xx + 1, 30, st[3])
    s.rect(23, 37, 4, G - 37 + 1, WOOD[1])
    s.vl(25, 37, G - 37 + 1, WOOD[0])
    # steps & lamps
    s.hl(0, G, 50, st[0])
    s.hl(10, G + 1, 30, st[4])
    s.hl(9, G + 2, 32, st[2])
    s.hl(8, G + 3, 34, st[1])
    for lx in (6, 43):
        s.vl(lx, G - 3, 4, INK)
        s.p(lx, G - 4, LIT[3])
        s.p(lx - 1, G - 4, LIT[2])
        s.p(lx + 1, G - 4, LIT[2])
    # topiary
    for bx in (2, 46):
        s.rect(bx, G, 2, 3, LEAF[2])
        s.p(bx, G, LEAF[4])
    return s


def ashcombe_flag(s: Spr) -> None:
    s.grid(26, 0, [
        "aaaaab",
        "abbbbc",
        "aaaac.",
    ], {"a": FLAG[2], "b": FLAG[1], "c": FLAG[0]})


def vacant_lot() -> Spr:
    """Empty plot with a chain-link fence and weeds (for future use: demolition)."""
    s = Spr(W, H)
    s.rect(1, 14, 48, 13, "#4a4236")
    for yy in range(15, 27):
        for xx in range(1, 49):
            v = _h(xx, yy) % 13
            if v == 0:
                s.p(xx, yy, LEAF[3])
            elif v == 1:
                s.p(xx, yy, "#5d5446")
            elif v == 2:
                s.p(xx, yy, "#3a342b")
    for xx in range(1, 49):
        s.p(xx, 20 + (xx % 2), "#6b7387")
    s.hl(1, 19, 48, "#8a92a5")
    for xx in range(1, 49, 8):
        s.vl(xx, 18, 9, "#8a92a5")
    tw = text_width("TO LET")
    s.box(14, 11, tw + 4, 9, WHITE, CRIMSON[1])
    text(s, 16, 13, "TO LET", CRIMSON[2])
    s.vl(17, 20, 7, WOOD[1])
    s.vl(32, 20, 7, WOOD[1])
    return s
