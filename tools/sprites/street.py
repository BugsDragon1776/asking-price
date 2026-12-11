"""Lark Street tiles (16 x 32) and the Ledger Square strip along the top of the map."""

from __future__ import annotations

from palette import ASPHALT, CONCRETE, GLASS, GOLD, INK, LANE, LEAF, LIT, PAVE, ROOF, STONE, TRUNK, WHITE, COPPER, CRIMSON, TEAL
from pix import Spr
from buildings import tree, _h

SW, SH = 16, 32


def road() -> Spr:
    s = Spr(SW, SH)
    s.rect(0, 0, 3, SH, PAVE[2])
    s.rect(13, 0, 3, SH, PAVE[2])
    for yy in range(0, SH, 4):
        s.hl(0, yy, 3, PAVE[1])
        s.hl(13, yy, 3, PAVE[1])
    s.vl(3, 0, SH, PAVE[4])
    s.vl(12, 0, SH, PAVE[3])
    s.rect(4, 0, 8, SH, ASPHALT[2])
    for yy in range(SH):
        for xx in range(4, 12):
            v = _h(xx, yy, 7) % 17
            if v == 0:
                s.p(xx, yy, ASPHALT[3])
            elif v == 1:
                s.p(xx, yy, ASPHALT[1])
    s.vl(4, 0, SH, ASPHALT[0])
    for yy in range(SH):
        if yy % 8 < 4:
            s.p(7, yy, LANE)
            s.p(8, yy, LANE)
    return s


def lamp(s: Spr, x: int, y: int) -> None:
    # pool of light on the pavement
    for dy in range(-2, 3):
        for dx in range(-1, 3):
            xx, yy = x + dx, y + 9 + dy
            if 0 <= xx < 3 or 13 <= xx < 16:
                s.p(xx, yy, PAVE[4] if abs(dy) < 2 else PAVE[3])
    s.vl(x, y + 2, 9, INK)
    s.p(x, y + 11, "#3a4252")
    s.hl(x - 1, y, 3, INK)
    s.p(x, y + 1, LIT[3])
    s.p(x - 1, y + 1, LIT[2])
    s.p(x + 1, y + 1, LIT[2])


def tile_plain() -> Spr:
    return road()


def tile_lamp() -> Spr:
    s = road()
    lamp(s, 1, 4)
    lamp(s, 14, 18)
    return s


def tile_tree() -> Spr:
    s = road()
    # tree pit
    s.rect(13, 25, 3, 2, TRUNK[1])
    tree(s, 14, 10, 9)
    s.vl(14, 19, 7, TRUNK[1])
    s.rect(0, 5, 3, 2, TRUNK[1])
    tree(s, 1, 0, 7)
    s.vl(1, 7, 0, TRUNK[1])
    return s


def tile_cross() -> Spr:
    s = road()
    for yy in range(10, 20):
        for xx in range(4, 12):
            s.p(xx, yy, WHITE if xx % 2 == 0 else ASPHALT[2])
    s.hl(4, 9, 8, ASPHALT[1])
    s.hl(4, 20, 8, ASPHALT[1])
    # belisha beacons
    for bx in (1, 14):
        s.vl(bx, 11, 8, WHITE)
        for yy in range(12, 19, 2):
            s.p(bx, yy, INK)
        s.p(bx, 10, "#f2a541")
        s.p(bx, 9, "#ffd27a")
    return s


def car(s: Spr, x: int, y: int, body, dark) -> None:
    s.grid(x, y, [
        ".bbbb.",
        "bwwwwb",
        "bwwwwb",
        "bbbbbb",
        "bbbbbb",
        "bbbbbb",
        "bggggb",
        "dbbbbd",
        "l.dd.l",
    ], {"b": body, "w": GLASS[3], "g": GLASS[2], "d": dark, "l": LIT[3]})


def tile_car() -> Spr:
    s = road()
    car(s, 5, 6, "#e3b341", "#9c7420")
    return s


def tile_car2() -> Spr:
    s = road()
    car(s, 5, 15, "#5a83c8", "#2f4a78")
    lamp(s, 1, 2)
    return s


# ---------------------------------------------------------------- Ledger Square

def ledger_strip(width: int, height: int, street_x: int) -> Spr:
    """Downtown skyline behind a paved square. street_x: left edge of Lark Street."""
    s = Spr(width, height)
    # sky band (dusk)
    s.rect(0, 0, width, height, "#141a28")
    # distant towers
    x = 0
    k = 0
    while x < width:
        tw = 10 + _h(k, 1) % 12
        th = 6 + _h(k, 2) % 9
        top = 13 - th
        shade = ["#1b2234", "#202a40", "#1d263a"][k % 3]
        s.rect(x, max(0, top), tw, 14 - max(0, top), shade)
        s.hl(x, max(0, top), tw, "#2a3550")
        for yy in range(max(0, top) + 2, 13, 2):
            for xx in range(x + 1, x + tw - 1, 2):
                if _h(xx, yy, k) % 9 == 0:
                    s.p(xx, yy, "#c99a4a")
                elif _h(xx, yy, k) % 9 == 1:
                    s.p(xx, yy, "#3a4866")
        if _h(k, 3) % 4 == 0 and top > 1:
            s.vl(x + tw // 2, top - 3, 3, "#2a3550")
            s.p(x + tw // 2, top - 4, "#d64b5a")
        x += tw + 1 + _h(k, 4) % 3
        k += 1
    # paved square
    s.rect(0, 13, width, height - 13, STONE[1])
    s.hl(0, 13, width, STONE[3])
    for yy in range(14, height - 2):
        for xx in range(width):
            if (xx + (yy % 2) * 2) % 4 == 0:
                s.p(xx, yy, "#766446")
            elif (xx * 3 + yy * 5) % 23 == 0:
                s.p(xx, yy, STONE[2])
    # kerb and the street that runs along the top of Brasswick
    s.hl(0, height - 2, width, PAVE[4])
    s.hl(0, height - 1, width, ASPHALT[1])
    # Lark Street meets the square
    s.rect(street_x + 4, 14, 8, height - 14, ASPHALT[2])
    s.vl(street_x + 4, 14, height - 14, ASPHALT[0])
    for yy in range(14, height):
        if yy % 8 < 4:
            s.p(street_x + 7, yy, LANE)
            s.p(street_x + 8, yy, LANE)
    # benches, planters and a statue of somebody's great-grandfather
    def bench(bx: int) -> None:
        s.hl(bx, 16, 6, "#8c5a3c")
        s.hl(bx, 17, 6, "#5e3b28")
        s.p(bx, 18, INK)
        s.p(bx + 5, 18, INK)

    def planter_tree(bx: int) -> None:
        s.rect(bx - 1, 17, 4, 2, CONCRETE[3])
        s.hl(bx - 1, 19, 4, CONCRETE[1])
        tree(s, bx + 1, 9, 7)
        s.vl(bx + 1, 16, 1, TRUNK[1])

    def statue(bx: int) -> None:
        s.rect(bx, 16, 5, 4, STONE[3])
        s.hl(bx, 16, 5, STONE[4])
        s.vl(bx + 4, 16, 4, STONE[1])
        s.grid(bx + 1, 9, [
            ".c.",
            "ccc",
            ".c.",
            "ccc",
            "ccc",
            "c.c",
            "c.c",
        ], {"c": COPPER[3]})
        s.p(bx + 1, 9, COPPER[4])

    for bx in range(8, width, 37):
        if abs(bx - street_x) < 22:
            continue
        if (bx // 37) % 3 == 0:
            planter_tree(bx)
        elif (bx // 37) % 3 == 1:
            bench(bx)
        else:
            statue(bx)
    # pigeons
    for px in (30, 33, 120, 250, 290):
        if px < width:
            s.p(px, 19, "#9aa3b5")
    return s
