"""1x1 parcel buildings: housing, retail, offices and the Ashcombe Building."""

from __future__ import annotations

from iso import Iso, selout
from kit import FLOOR, awning_l, block, brick, crest, door_l, flat_roof, gable_roof, hsh, lit, plain, siding, stone, windows
from palette import (BRICK, CONCRETE, COPPER, CREAM, CRIMSON, DARK, FLAG, FOREST, GLASS, GOLD, INDIGO, INK, LEAF, LIT,
                     MUSTARD, PINK, PLUM, ROOF, SAGE, SIDING, STONE, TRUNK, WHITE, WOOD)

# ---------------------------------------------------------------- housing


def h_walkup() -> Iso:
    s = Iso(1, 96)
    h = 3 * FLOOR + 2
    b = block(s, 3, 3, 29, 29, 0, h, brick(BRICK))
    # stone string courses
    for z in (FLOOR - 1, 2 * FLOOR - 1):
        b.lrect(0, z, 26, 1, STONE[3])
        b.rrect(0, z, 26, 1, STONE[1])
    b.lrect(0, h - 2, 26, 2, STONE[4])
    b.rrect(0, h - 2, 26, 2, STONE[2])
    windows(b, [FLOOR + 3, 2 * FLOOR + 3], [2, 8, 15, 21], [2, 8, 15, 21], sill=STONE[4], seed=1)
    windows(b, [3], [2, 21], [2, 8, 15, 21], sill=STONE[4], seed=2)
    door_l(b, 11, 5, 8, FOREST, STONE[4])
    b.lrect(9, 9, 9, 1, STONE[4])
    # fire escape on the shaded wall
    for z in (FLOOR, 2 * FLOOR):
        b.rrect(13, z, 12, 1, INK)
        for i in range(13, 25, 2):
            b.r(i, z + 3, "#3a4252")
        b.rrect(13, z + 4, 12, 1, "#3a4252")
    for k in range(9):
        b.r(23 - k, FLOOR + 1 + k, "#566074")
    flat_roof(s, 3, 3, 29, 29, h)
    # water tank on the roof
    s.cylinder(12, 12, h, 5, 9, WOOD + [WOOD[4]])
    for z in range(0, 4):
        pass
    selout(s)
    return s


# ---------------------------------------------------------------- retail

def shop(name: str) -> Iso:
    spec = SHOPS[name]
    floors = spec.get("floors", 2)
    s = Iso(1, 104)
    h = floors * FLOOR + 4
    u0, v0, u1, v1 = 3, 3, 29, 27
    b = block(s, u0, v0, u1, v1, 0, h, spec["wall"])
    wr = spec["wall_ramp"]
    # cornice
    b.lrect(0, h - 2, b.wl, 2, wr[4])
    b.rrect(0, h - 2, b.wr, 2, wr[3])
    # upper floors
    ups = [FLOOR + 4 + k * FLOOR for k in range(floors - 1)]
    vac = name == "r_vacant"
    windows(b, ups, [3, 10, 17], [2, 9, 16], sill=wr[4], seed=hsh(len(name), ord(name[2])), p=0 if vac else 60)
    # shopfront: fascia, display windows, door
    fas = spec.get("fascia", INK)
    b.lrect(0, 12, b.wl, 3, fas)
    b.lrect(0, 12, b.wl, 1, spec.get("fascia_lo", fas))
    glow = spec.get("glow", True) and not vac
    for (i0, w) in ((1, 9), (16, 9)):
        b.lrect(i0 - 1, 1, w + 2, 10, spec.get("frame", INK))
        b.lrect(i0, 2, w, 8, (lambda a, z: LIT[3] if (a + z) % 9 == 0 else LIT[2] if z < 7 else LIT[1]) if glow
                else (lambda a, z: DARK[3] if (a + z) % 9 == 0 else DARK[2]))
    b.lrect(11, 0, 4, 10, spec.get("frame", INK))
    b.lrect(12, 0, 2, 9, LIT[1] if glow else DARK[1])
    if "display" in spec and not vac:
        spec["display"](b)
    # right wall: side window on the shop floor
    b.rwin(4, 3, 6, 6, glow, wr[4])
    b.rwin(14, 3, 6, 6, glow and lit(len(name)), wr[4])
    if spec.get("awning"):
        a, c = spec["awning"]
        awning_l(s, b, 0, b.wl, 12, 4, a, c)
    if spec.get("roof") == "gable":
        gable_roof(s, u0, v0, u1, v1, h, 10, "u", wr[1], over=1)
    else:
        flat_roof(s, u0, v0, u1, v1, h)
        if spec.get("roof_extra"):
            spec["roof_extra"](s, h)
    if "extra" in spec:
        spec["extra"](s, b)
    selout(s)
    return s


def _cafe_display(b):
    for i in (3, 6, 19, 22):
        b.lrect(i, 3, 1, 3, PLUM[1])
        b.l(i, 6, PLUM[2])


def _cafe_extra(s, b):
    # sidewalk table and chairs in front of the left wall
    x, y = s.P(10, 31, 0)
    x, y = int(x), int(y)
    s.hl(x - 2, y - 5, 5, WHITE)
    s.vl(x, y - 4, 4, "#c9c3b5")
    s.p(x - 4, y - 3, WOOD[3])
    s.p(x + 4, y - 3, WOOD[3])
    s.vl(x - 4, y - 2, 2, WOOD[1])
    s.vl(x + 4, y - 2, 2, WOOD[1])
    s.p(x - 1, y - 6, "#c0805a")


def _records_display(b):
    for k, c in enumerate(("#f2c14e", "#3fb0a5", PINK, "#e06a3a")):
        b.lrect(2 + k * 2, 4, 2, 2, c)
        b.lrect(17 + k * 2, 4, 2, 2, ("#6a63b8", "#e3b341", "#3fb0a5", "#d64b5a")[k])


def _records_extra(s, b):
    # neon vinyl sign above the fascia at the front corner
    x, y = b.lxy(20, 16)
    s.grid(x, y - 5, [
        ".kkkk.",
        "kkppkk",
        "kpwwpk",
        "kkppkk",
        ".kkkk.",
    ], {"k": INK, "p": PINK, "w": WHITE})
    for i in range(1, 25, 2):
        b.l(i, 11, PINK)


def _bakery_display(b):
    for i in (2, 5, 8, 17, 20, 23):
        b.lrect(i, 3, 2, 1, "#b46a2e")
        b.l(i, 4, "#d99146")


def _bakery_extra(s, b):
    x, y = b.lxy(4, 17)
    s.grid(x, y - 4, ["kkkkkk", "kbbbbk", "bBbBbb", "kbbbbk", "kkkkkk"], {"k": WOOD[0], "b": "#d99146", "B": "#7c3f1a"})


def _books_display(b):
    spines = ("#b8394a", "#3fb0a5", "#e3b341", "#6a63b8", "#e8e0c8", "#e06a3a", "#4f9259")
    for i in range(1, 25):
        if 10 <= i <= 15:
            continue
        b.lrect(i, 2, 1, 3 + (i % 2), spines[(i * 3) % len(spines)])


def _books_extra(s, b):
    for i in range(4, 22):
        if i % 4 != 3:
            b.l(i, 13, GOLD[3])
    x, y = s.P(22, 31, 0)
    s.hl(int(x) - 3, int(y) - 4, 7, WOOD[2])
    for k, c in enumerate(("#b8394a", "#e3b341", "#3fb0a5", "#6a63b8")):
        s.p(int(x) - 2 + k, int(y) - 5, c)
    s.p(int(x) - 3, int(y) - 3, INK)
    s.p(int(x) + 3, int(y) - 3, INK)


def _boutique_display(b):
    b.lrect(4, 2, 2, 3, INK)
    b.l(4, 5, CRIMSON[3])
    b.lrect(20, 2, 1, 4, "#c9bc9f")


def _boutique_extra(s, b):
    for i in range(9, 17):
        b.l(i, 13, "#e9e6df")
    x, y = s.P(26, 30, 0)
    s.rect(int(x) - 1, int(y) - 4, 3, 3, "#c9bc9f")
    s.p(int(x), int(y) - 6, LEAF[3])
    s.p(int(x) - 1, int(y) - 5, LEAF[2])
    s.p(int(x) + 1, int(y) - 5, LEAF[4])


def _grocer_extra(s, b):
    # crates of produce out front, under the awning
    for k, c in enumerate(("#e0502e", "#f2c14e", "#79b872", "#e06a8a", "#f08a3a")):
        x, y = s.P(4 + k * 5, 30, 0)
        x, y = int(x), int(y)
        s.rect(x - 2, y - 3, 4, 3, WOOD[2])
        s.hl(x - 2, y - 3, 4, WOOD[3])
        s.hl(x - 2, y - 4, 4, c)
        s.p(x - 1, y - 5, c)
        s.p(x, y - 4, "#ffffff55" if k % 2 else c)


def _diner_display(b):
    for i in range(1, 25, 3):
        if not 10 <= i <= 15:
            b.lrect(i, 5, 1, 2, "#e0505e")


def _diner_extra(s, b):
    # chrome band and a neon "EAT" style squiggle on the corner
    b.lrect(0, 11, b.wl, 1, "#cfd6e0")
    b.rrect(0, 11, b.wr, 1, "#8e96a4")
    x, y = b.lxy(22, 18)
    s.grid(x, y - 4, ["ppp.pp.ppp", "p...pp..p.", "pp.p..p.p.", "ppp.pppp.p"], {"p": "#ff6f6f"})


def _generic_display(b):
    for i in (3, 19):
        b.lrect(i, 3, 3, 3, "#c9bc9f")


def _company_extra(s, b):
    # gold crest on the fascia, brass lamps, a strip of red carpet
    x, y = b.lxy(10, 18)
    crest(s, x, y - 3)
    for i in (9, 16):
        b.l(i, 7, GOLD[3])
    for k in range(5):
        x, y = s.P(13 + k, 28 + k * 0.6, 0)
        s.p(int(x), int(y), CRIMSON[2])


def _vacant_extra(s, b):
    # plywood over the shop windows
    for (i0, w) in ((1, 9), (16, 9)):
        b.lrect(i0, 2, w, 8, lambda a, z: "#8f6a42" if a % 4 == 3 or a == z else "#b48a5a")
    b.lrect(12, 0, 2, 9, "#8f6a42")


SHOPS = {
    "r_cafe": dict(wall=brick(BRICK), wall_ramp=BRICK, awning=(SAGE[3], CREAM[3]), fascia=FOREST[1], frame=SAGE[0],
                   display=_cafe_display, extra=_cafe_extra, roof="gable"),
    "r_records": dict(wall=plain(PLUM), wall_ramp=PLUM, fascia=INDIGO[2], fascia_lo=INDIGO[0], frame=PLUM[0], floors=2,
                      display=_records_display, extra=_records_extra),
    "r_bakery": dict(wall=plain(CREAM), wall_ramp=CREAM, awning=(MUSTARD[2], CREAM[4]), fascia=WOOD[1], frame=WOOD[0],
                     display=_bakery_display, extra=_bakery_extra, roof="gable"),
    "r_books": dict(wall=brick(BRICK), wall_ramp=BRICK, fascia=FOREST[2], fascia_lo=FOREST[0], frame=FOREST[0], floors=3,
                    display=_books_display, extra=_books_extra),
    "r_boutique": dict(wall=plain(["#2b2f39", "#9aa0ad", "#cfcbc3", "#e9e6df", "#f6f4ef"]),
                       wall_ramp=["#2b2f39", "#9aa0ad", "#cfcbc3", "#e9e6df", "#f6f4ef"], fascia="#1b1e26",
                       frame="#1b1e26", display=_boutique_display, extra=_boutique_extra),
    "r_grocer": dict(wall=siding(SIDING), wall_ramp=SIDING, awning=(LEAF[3], WHITE), fascia=LEAF[1], frame=SIDING[0],
                     extra=_grocer_extra, roof="gable"),
    "r_diner": dict(wall=plain(["#1c3a3a", "#2f6f6a", "#3f8f86", "#5fb3a8", "#9ad8cc"]),
                    wall_ramp=["#1c3a3a", "#2f6f6a", "#3f8f86", "#5fb3a8", "#9ad8cc"], fascia="#cfd6e0",
                    frame="#3a4252", floors=1, display=_diner_display, extra=_diner_extra),
    "r_generic": dict(wall=stone(CONCRETE), wall_ramp=CONCRETE, awning=(INDIGO[3], INDIGO[1]), fascia=INDIGO[1],
                      frame=CONCRETE[0], display=_generic_display),
    "r_company": dict(wall=plain(WOOD), wall_ramp=WOOD, awning=(CRIMSON[3], CRIMSON[1]), fascia=CRIMSON[0],
                      frame=WOOD[0], extra=_company_extra, floors=3),
    "r_vacant": dict(wall=stone(CONCRETE), wall_ramp=CONCRETE, fascia=CONCRETE[1], frame=CONCRETE[0], glow=False,
                     extra=_vacant_extra),
}


def h_row() -> Iso:
    """Two narrow row houses, fronts on the lit wall, slate roofs with chimneys."""
    s = Iso(1, 96)
    h = 2 * FLOOR + 2
    for k, (u0, u1, ramp, dcol) in enumerate(((3, 16, BRICK, INDIGO), (16, 29, CREAM, FOREST))):
        tex = brick(ramp) if ramp is BRICK else plain(ramp)
        b = block(s, u0, 5, u1, 27, 0, h, tex)
        b.lrect(0, h - 2, b.wl, 2, STONE[4] if ramp is BRICK else ramp[4])
        door_l(b, 2, 3, 8, dcol, WHITE)
        # bay window
        b.lrect(7, 1, 5, 7, ramp[1])
        b.lwin(8, 2, 3, 5, True)
        b.lwin(2, FLOOR + 3, 3, 6, lit(k, 1), ramp[4])
        b.lwin(8, FLOOR + 3, 3, 6, lit(k, 2), ramp[4])
        if k == 1:
            windows(b, [3, FLOOR + 3], [], [4, 14], w=3, sill=ramp[3], seed=7)
        gable_roof(s, u0, 5, u1, 27, h, 9, "u", ramp[1] if ramp is BRICK else ramp[2], over=1)
        # chimney on the ridge
        s.box(u0 + 2, 14, u0 + 5, 17, h + 6, 8, BRICK[3], BRICK[3], BRICK[1])
        # stoop
        x, y = b.lxy(3, 0)
        s.hl(x - 1, y + 1, 4, CONCRETE[3])
        s.hl(x, y + 2, 4, CONCRETE[1])
    selout(s)
    return s


def h_loft() -> Iso:
    """A converted warehouse: big factory windows, sawtooth roof with skylights."""
    s = Iso(1, 100)
    h = 3 * FLOOR
    b = block(s, 3, 3, 29, 29, 0, h, brick(BRICK))
    for z in (FLOOR, 2 * FLOOR):
        b.lrect(0, z - 1, 26, 1, BRICK[1])
        b.rrect(0, z - 1, 26, 1, BRICK[0])

    def factory(rect, i0, z0, on):
        rect(i0 - 1, z0 - 1, 12, 10, CONCRETE[1])
        rect(i0, z0, 10, 8, lambda a, z: CONCRETE[0] if a % 4 == 3 or z == 4 else
             ((LIT[1] if z == 7 else LIT[2]) if on else (DARK[1] if z == 7 else DARK[2])))
    for k, z in enumerate((FLOOR + 2, 2 * FLOOR + 2)):
        factory(b.lrect, 2, z, lit(k, 3, p=60))
        factory(b.lrect, 14, z, lit(k, 4, p=60))
        factory(b.rrect, 2, z, lit(k, 5, p=50))
        factory(b.rrect, 14, z, lit(k, 6, p=50))
    # ground floor: roller door + mural
    b.lrect(3, 0, 10, 9, lambda a, z: CONCRETE[2] if z % 2 else CONCRETE[1])
    b.lrect(2, 9, 12, 1, CONCRETE[4])
    for (i, z, c) in ((17, 3, "#e06a8a"), (18, 4, "#e06a8a"), (19, 3, "#f2c14e"), (20, 5, "#f2c14e"), (21, 4, "#3fb0a5"),
                      (22, 2, "#3fb0a5"), (18, 2, "#f2c14e"), (20, 6, "#e06a8a")):
        b.l(i, z, c)
        b.l(i, z + 1, c)
    b.rwin(5, 2, 4, 5, True)
    # sawtooth roof: three ridges, glazed north faces
    for k in range(3):
        v0, v1 = 3 + k * 9 - (1 if k == 2 else 0), 12 + k * 9 - (1 if k == 2 else 0)
        v1 = min(v1, 29)
        s.poly([(3, v0, h), (29, v0, h), (29, v0, h + 9), (3, v0, h + 9)], lambda x, y: GLASS[3] if (x + y) % 5 else GLASS[4])
        s.poly([(3, v0, h + 9), (29, v0, h + 9), (29, v1, h), (3, v1, h)],
               lambda x, y: ROOF[2] if y % 3 == 0 else ROOF[3])
        s.poly([(29, v0, h), (29, v1, h), (29, v0, h + 9)], BRICK[1])
    planter_x, planter_y = s.P(22, 31, 0)
    s.hl(int(planter_x) - 3, int(planter_y) - 2, 6, WOOD[2])
    for k in range(6):
        s.p(int(planter_x) - 3 + k, int(planter_y) - 3, (LEAF[3], PINK, LEAF[4], "#ffd35c")[k % 4])
    selout(s)
    return s


def h_duplex() -> Iso:
    """A two-family clapboard house: gable end to the street, porch, garden tree."""
    s = Iso(1, 100)
    h = 2 * FLOOR
    u0, v0, u1, v1 = 6, 4, 28, 24
    b = block(s, u0, v0, u1, v1, 0, h, siding(SIDING))
    windows(b, [FLOOR + 3], [3, 15], [3, 9, 15], w=4, h=5, sill=WHITE, seed=11)
    windows(b, [3], [], [5, 13], w=4, h=5, sill=WHITE, seed=12)
    door_l(b, 4, 3, 8, PLUM, WHITE)
    door_l(b, 15, 3, 8, MUSTARD, WHITE)
    b.lwin(9, 3, 4, 4, True)
    # roof: ridge along v, the gable end faces the street (lit, with a round window)
    gable_roof(s, u0, v0, u1, v1, h, 13, "v", SIDING[3], over=2)
    gx, gy = s.P(17, v1 + 2, h + 5)
    s.rect(int(gx) - 2, int(gy) - 2, 4, 3, LIT[2])
    s.hl(int(gx) - 2, int(gy) - 2, 4, LIT[1])
    s.hl(int(gx) - 3, int(gy) + 1, 6, WHITE)
    # porch roof and posts
    s.box(u0, v1, u1, v1 + 5, 10, 1, ROOF[3], ROOF[2], ROOF[1])
    for u in (u0, 17, u1 - 1):
        s.box(u, v1 + 4, u + 1, v1 + 5, 0, 10, WHITE, WHITE, "#c9c3b5")
    # garden: hedge and a small tree on the right
    for k in range(8):
        x, y = s.P(30, 6 + k * 2, 0)
        s.rect(int(x) - 1, int(y) - 3, 3, 3, LEAF[2 if k % 2 else 3])
    tx, ty = s.P(31, 3, 0)
    tx, ty = int(tx), int(ty)
    s.vl(tx, ty - 8, 8, TRUNK[1])
    for yy in range(-7, 7):
        for xx in range(-6, 7):
            if xx * xx + yy * yy * 1.4 <= 36:
                t = xx + yy
                s.p(tx + xx, ty - 14 + yy, LEAF[4] if t < -6 else LEAF[3] if t < 0 else LEAF[2] if t < 5 else LEAF[1])
    selout(s)
    return s


# ---------------------------------------------------------------- offices

def _hvac(s, u, v, z):
    s.box(u, v, u + 6, v + 5, z, 4, CONCRETE[4], CONCRETE[3], CONCRETE[1])
    s.ellipse(*s.P(u + 3, v + 2.5, z + 4), 2, CONCRETE[1])


def o_low() -> Iso:
    s = Iso(1, 100)
    h = 3 * FLOOR + 2
    b = block(s, 3, 3, 29, 29, 0, h, stone(STONE))
    for k in range(3):
        z = 3 + k * FLOOR
        b.lrect(1, z - 1, 24, 7, STONE[1])
        b.rrect(1, z - 1, 24, 7, STONE[0])
        for side, rect in ((1, b.lrect), (2, b.rrect)):
            for seg in range(5):
                on = lit(k, seg, side, p=40)
                rect(2 + seg * 5, z, 4, 5, (lambda a, zz, on=on: (LIT[1] if zz == 4 else LIT[2]) if on else
                                            (DARK[1] if zz == 4 else DARK[2])))
    # glass entrance canopy at the lit corner
    b.lrect(16, 0, 8, 8, lambda a, z: LIT[2] if z < 6 else GLASS[3])
    s.box(13, 29, 22, 32, 8, 1, GLASS[4], GLASS[3], GLASS[2])
    b.lrect(0, h - 1, 26, 1, STONE[4])
    flat_roof(s, 3, 3, 29, 29, h)
    _hvac(s, 8, 8, h)
    _hvac(s, 17, 10, h)
    selout(s)
    return s


def _curtain(r_lit, seed):
    """Glass curtain wall texture with mullions, floor bands, reflections and lit offices."""
    def f(i, z):
        if i % 6 == 0:
            return GLASS[0]
        if z % 12 in (0, 1):
            return CONCRETE[2] if r_lit else CONCRETE[1]
        cell = (i // 6, z // 12)
        if hsh(seed, *cell) % 100 < 24:
            return LIT[1] if z % 12 == 11 else LIT[2]
        d = (i + z) % 19
        if d < 2:
            return GLASS[4] if r_lit else GLASS[3]
        return GLASS[3] if r_lit else GLASS[2]
    return f


def o_glass() -> Iso:
    s = Iso(1, 130)
    h = 5 * FLOOR + 2
    L, R = _curtain(True, 3), _curtain(False, 4)
    b = s.box(3, 3, 29, 29, 0, h, None, L, R)
    # lobby
    b.lrect(1, 0, 24, 9, lambda a, z: GLASS[1] if a % 6 == 0 else LIT[2] if z < 7 else LIT[1])
    b.rrect(1, 0, 24, 9, lambda a, z: GLASS[0] if a % 6 == 0 else LIT[1])
    b.lrect(0, 9, 26, 2, CONCRETE[3])
    b.rrect(0, 9, 26, 2, CONCRETE[1])
    flat_roof(s, 3, 3, 29, 29, h, rim=2)
    s.box(9, 9, 17, 17, h, 5, ROOF[3], CONCRETE[3], CONCRETE[1])
    selout(s)
    return s


def o_tower() -> Iso:
    """A Ledger Square tower: stone piers, banded glass, a setback crown and a mast."""
    s = Iso(1, 180)
    h = 72

    def L(i, z):
        if i % 5 == 0 or i in (24, 25):
            return STONE[3]
        if z % 9 == 0:
            return STONE[2]
        if hsh(9, i // 5, z // 9) % 100 < 18:
            return LIT[2] if z % 9 != 8 else LIT[1]
        return GLASS[3] if (i + z) % 17 > 1 else GLASS[4]

    def R(i, z):
        if i % 5 == 0 or i in (0, 1):
            return STONE[1]
        if z % 9 == 0:
            return STONE[0]
        if hsh(10, i // 5, z // 9) % 100 < 14:
            return LIT[1]
        return GLASS[2]
    b = s.box(3, 3, 29, 29, 0, h, None, L, R)
    b.lrect(0, 0, 26, 8, lambda a, z: STONE[3] if a % 5 == 0 else LIT[2])
    b.rrect(0, 0, 26, 8, lambda a, z: STONE[1] if a % 5 == 0 else LIT[1])
    flat_roof(s, 3, 3, 29, 29, h, rim=2)
    # setback crown
    b2 = s.box(7, 7, 25, 25, h, 18, None, L, R)
    b2.lrect(0, 15, 18, 3, STONE[4])
    b2.rrect(0, 15, 18, 3, STONE[2])
    flat_roof(s, 7, 7, 25, 25, h + 18, rim=1)
    # mast with an aircraft light
    x, y = s.P(16, 16, h + 18)
    s.vl(int(x), int(y) - 22, 22, "#8a92a5")
    s.vl(int(x) - 1, int(y) - 14, 14, "#5d6478")
    s.p(int(x), int(y) - 23, "#ff5a5a")
    s.p(int(x) - 1, int(y) - 23, "#ff9a9a")
    selout(s)
    return s


# ---------------------------------------------------------------- the Ashcombe Building

def prime_building() -> Iso:
    s = Iso(1, 170)
    h = 30
    b = block(s, 3, 3, 29, 27, 0, h, stone(STONE))
    for z in (2, 16):
        for i in (2, 6, 19, 23):
            b.lwin(i, z, 2, 9, lit(i, z, p=70), STONE[4])
        for i in (2, 7, 12, 17):
            b.rwin(i, z, 3, 9, lit(i, z, 7, p=60), STONE[4])
    b.lrect(0, h - 3, b.wl, 3, lambda a, z: STONE[4] if z == 2 else STONE[2])
    b.rrect(0, h - 3, b.wr, 3, lambda a, z: STONE[3] if z == 2 else STONE[1])
    # recessed doorway behind the portico
    b.lrect(11, 0, 4, 12, WOOD[1])
    b.lrect(12, 0, 2, 11, WOOD[2])
    b.lrect(10, 13, 6, 2, LIT[2])
    # balustraded roof in the swap ramp
    flat_roof(s, 3, 3, 29, 27, h, rim=2)
    for k in range(3, 29, 2):
        s.p(*map(int, s.P(k, 27, h + 1)), STONE[4])
    # clock tower
    t = s.box(11, 9, 21, 19, h, 26, None, *stone(STONE))
    for (face, i0) in (("l", 2), ("r", 2)):
        rect = t.lrect if face == "l" else t.rrect
        rect(i0, 12, 6, 7, lambda a, z: GOLD[1] if a in (0, 5) or z in (0, 6) else WHITE)
        rect(i0 + 3, 14, 1, 3, INK)
        rect(i0 + 3, 15, 2, 1, INK)
    t.lrect(0, 22, 10, 2, STONE[4])
    t.rrect(0, 22, 10, 2, STONE[2])
    # copper cupola (pyramid)
    top = h + 26
    s.top(10, 8, 22, 20, top, STONE[4])
    apex = (16, 14, top + 14)
    s.poly([(10, 20, top), (22, 20, top), apex], lambda x, y: COPPER[3] if y % 3 else COPPER[2])
    s.poly([(22, 8, top), (22, 20, top), apex], lambda x, y: COPPER[1] if y % 3 else COPPER[0])
    ax, ay = s.P(*apex)
    ax, ay = int(ax), int(ay)
    s.vl(ax, ay - 14, 14, GOLD[2])
    s.p(ax, ay - 15, GOLD[3])
    s.grid(ax + 1, ay - 14, ["aaaaab", "abbbbc", "aaaac."], {"a": FLAG[2], "b": FLAG[1], "c": FLAG[0]})
    # portico: four columns and a pediment facing the street
    for u in (8, 12, 17, 21):
        s.box(u, 28, u + 2, 30, 0, 20, None, STONE[4], STONE[2])
    s.box(7, 26, 24, 31, 20, 3, STONE[4], STONE[3], STONE[1])
    s.gable(7, 26, 24, 31, 23, 31, "v", None, STONE[2], STONE[3], STONE[3])
    px, py = s.P(15.5, 31, 26)
    s.grid(int(px) - 2, int(py) - 2, ["..g..", ".grg.", "..g.."], {"g": GOLD[2], "r": CRIMSON[2]})
    # steps
    for k in range(3):
        s.box(6 - k, 30 + k, 25 + k, 31 + k, 0, 1, STONE[4] if k % 2 == 0 else STONE[3], STONE[3], STONE[1])
    selout(s)
    return s
