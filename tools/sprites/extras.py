"""Map markers, 16 px UI icons and 32 px portraits."""

from __future__ import annotations

from palette import CRIMSON, GOLD, INK, LEAF, TEAL, WHITE, CREAM, WOOD, GLASS, OFFWHITE, STONE, CONCRETE
from pix import Spr, text, text_width

# ---------------------------------------------------------------- markers


def m_gavel() -> Spr:
    """Lawsuit badge: a judge's gavel over its sound block, on an ice-blue roundel."""
    s = Spr(11, 11)
    s.grid(0, 0, [
        "...rrrrr...",
        "..rnnnnnr..",
        ".rbhhhhhbr.",
        "rnbhhhhhbnr",
        "rnnnnwnnnnr",
        "rnnnnwnnnnr",
        "rnnnnwnnnnr",
        "rnnsssssnnr",
        ".rnddddddr.",
        "..rnnnnnr..",
        "...rrrrr...",
    ], {"r": "#8fb3ff", "n": "#1c2747", "h": "#d9a46a", "b": "#f5d77a", "w": "#a8744f",
        "s": "#c9a072", "d": "#6b4a30"})
    s.hl(4, 2, 3, "#f0c890")
    return s


def m_pin() -> Spr:
    s = Spr(7, 9)
    s.grid(0, 0, [
        ".ooooo.",
        "otlttto",
        "otwwwto",
        "otwwwto",
        "ottttto",
        ".ottto.",
        "..oto..",
        "..oto..",
        "...o...",
    ], {"o": TEAL[0], "t": TEAL[2], "l": TEAL[4], "w": WHITE})
    return s


def m_tolet() -> Spr:
    tw = text_width("TO LET")
    s = Spr(tw + 4, 12)
    s.vl(3, 8, 4, WOOD[1])
    s.vl(tw, 8, 4, WOOD[1])
    s.box(0, 0, tw + 4, 9, WHITE, CRIMSON[1])
    s.hl(1, 7, tw + 2, OFFWHITE)
    text(s, 2, 2, "TO LET", CRIMSON[2])
    return s


def m_works() -> Spr:
    """Under repair (boarded up after being trashed): a striped barrier and a cone."""
    s = Spr(20, 8)
    for x in range(1, 15):
        c = CRIMSON[3] if (x // 2) % 2 == 0 else WHITE
        s.p(x, 2, c)
        s.p(x, 3, c)
    s.hl(1, 1, 14, CRIMSON[0])
    s.hl(1, 4, 14, CRIMSON[0])
    for lx in (2, 13):
        s.vl(lx, 5, 3, "#3a4252")
    s.p(2, 0, "#ffb84d")
    s.p(13, 0, "#ffb84d")
    s.grid(15, 1, [
        "..o..",
        "..o..",
        ".owo.",
        ".ooo.",
        "owwwo",
        "ooooo",
        "ddddd",
    ], {"o": "#f07a2a", "w": WHITE, "d": "#7a3a10"})
    return s


# ---------------------------------------------------------------- 16 px UI icons


def _circle(s: Spr, cx: float, cy: float, r: float, fill, rim=None, hi=None) -> None:
    for y in range(s.h):
        for x in range(s.w):
            d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2
            if d <= r * r:
                c = fill
                if rim is not None and d > (r - 1.1) ** 2:
                    c = rim
                elif hi is not None and (x + 0.5 - cx) + (y + 0.5 - cy) < -r * 0.6:
                    c = hi
                s.p(x, y, c)


def i_cash() -> Spr:
    s = Spr(16, 16)
    # banknote behind
    s.box(0, 3, 12, 8, "#4f9259", "#16301f")
    s.rect(1, 4, 10, 1, "#79b872")
    s.rect(4, 5, 4, 4, "#367049")
    s.p(5, 6, "#a8d79a")
    s.p(6, 7, "#a8d79a")
    # coin in front
    _circle(s, 11, 11, 4.6, GOLD[2], GOLD[0], GOLD[3])
    s.grid(9, 8, [
        ".ss.",
        "s...",
        ".ss.",
        "...s",
        ".ss.",
    ], {"s": GOLD[0]})
    return s


def i_heat() -> Spr:
    s = Spr(16, 16)
    s.grid(0, 0, [
        "................",
        ".......o........",
        "......oro.......",
        "......orro......",
        ".....orrro...o..",
        "....orryrro.oro.",
        "....orryyrrorro.",
        "...orryyyyrrrro.",
        "..orryywyyyrrro.",
        "..orryywwyyyrro.",
        "..orryywwwyyrro.",
        "..orryywwwyyrro.",
        "...orryywyyrro..",
        "....orryyyrro...",
        ".....ooooooo....",
        "................",
    ], {"o": "#5c1a10", "r": "#e2552f", "y": "#f6a623", "w": "#ffe9a8"})
    return s


def i_worth() -> Spr:
    s = Spr(16, 16)
    for i, (x, h) in enumerate(((1, 4), (5, 7), (9, 10))):
        s.box(x, 15 - h, 4, h, [TEAL[1], TEAL[2], TEAL[3]][i], TEAL[0])
        s.vl(x + 1, 16 - h, h - 2, TEAL[4])
    s.grid(9, 0, [
        "..aaaa.",
        "....aa.",
        "...a.a.",
        "..a..a.",
        ".a.....",
    ], {"a": GOLD[3]})
    s.p(13, 0, GOLD[2])
    return s


def i_council() -> Spr:
    s = Spr(16, 16)
    s.grid(0, 0, [
        "................",
        ".......ss.......",
        ".....ssllss.....",
        "...sslllllss....",
        ".ssllllgllllss..",
        "ssssssssssssss..",
        ".hhhhhhhhhhhh...",
        "..cc.cc.cc.cc...",
        "..cd.cd.cd.cd...",
        "..cd.cd.cd.cd...",
        "..cd.cd.cd.cd...",
        "..cd.cd.cd.cd...",
        "..cc.cc.cc.cc...",
        ".hhhhhhhhhhhh...",
        "ssssssssssssss..",
        "................",
    ], {"s": STONE[0], "l": STONE[4], "h": STONE[3], "c": STONE[4], "d": STONE[2], "g": GOLD[2]})
    # shift right by one to centre
    out = Spr(16, 16)
    out.blit(s, 1, 0)
    return out


def i_news() -> Spr:
    s = Spr(16, 16)
    s.box(1, 2, 13, 12, CREAM[3], CREAM[0])
    s.vl(14, 3, 11, CREAM[1])
    s.hl(2, 14, 13, CREAM[1])
    s.rect(3, 4, 9, 2, INK)
    s.rect(3, 7, 4, 4, "#6a7f9b")
    s.p(4, 8, "#8ca1bb")
    for y in (7, 9, 11):
        s.hl(8, y, 4, CREAM[1])
    s.hl(3, 12, 9, CREAM[1])
    return s


# ---------------------------------------------------------------- 32 px portraits

SKIN = {
    "pale": ["#5a3328", "#c98f78", "#efc2a4", "#fbdcc4"],
    "rosy": ["#5a2e2a", "#c47a68", "#e8a88e", "#f6c8b0"],
    "tan": ["#4a2c1e", "#a86e4c", "#d39a72", "#e8b892"],
    "olive": ["#3e2a1c", "#9a6c48", "#c4935f", "#dcb084"],
    "brown": ["#2e1a12", "#6e4026", "#965c38", "#b5784e"],
    "deep": ["#1e110c", "#4f2c1c", "#6e4028", "#8c5636"],
}


def _ellipse(s: Spr, cx, cy, rx, ry, c, x0=0, x1=99, y0=0, y1=99) -> None:
    for y in range(max(0, y0), min(s.h, y1)):
        for x in range(max(0, x0), min(s.w, x1)):
            if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1:
                s.p(x, y, c)


def portrait(bg, skin: str, hair: str | None, hair_c, suit, shirt, extras=()) -> Spr:
    sk = SKIN[skin]
    s = Spr(32, 32)
    # rounded card background with a soft vignette
    s.rect(1, 0, 30, 32, bg[1])
    s.rect(0, 1, 32, 30, bg[1])
    _ellipse(s, 16, 12, 14, 12, bg[2])
    # shoulders
    _ellipse(s, 16, 33, 14, 9, suit[0])
    _ellipse(s, 16, 33, 13, 8, suit[1])
    _ellipse(s, 14, 33, 10, 7, suit[2])
    # shirt V
    for k in range(6):
        s.hl(16 - (5 - k) // 2 - 1, 26 + k, (5 - k) // 2 * 2 + 2, shirt)
    # neck
    s.rect(13, 21, 6, 5, sk[1])
    s.hl(13, 21, 6, sk[0])
    # head
    _ellipse(s, 16, 14, 7.2, 8.4, sk[0])
    _ellipse(s, 16, 14, 6.4, 7.6, sk[2])
    _ellipse(s, 14.6, 12.5, 4, 5, sk[3])
    _ellipse(s, 20.5, 16, 2.5, 4, sk[1], x0=19)
    # ears
    for ex in (8, 23):
        s.rect(ex, 13, 1, 3, sk[1])
    # eyes + brows + nose + mouth
    s.p(13, 14, INK)
    s.p(19, 14, INK)
    s.p(12, 14, WHITE)
    s.p(18, 14, WHITE)
    s.hl(12, 12, 2, hair_c[0] if hair_c else sk[0])
    s.hl(18, 12, 2, hair_c[0] if hair_c else sk[0])
    s.vl(16, 15, 2, sk[1])
    s.p(17, 17, sk[1])
    s.hl(14, 19, 4, sk[0])
    s.p(13, 18, sk[1])

    hc = hair_c
    if hair == "short":
        _ellipse(s, 16, 9.5, 7.4, 4.6, hc[1], y1=10)
        s.rect(9, 8, 2, 5, hc[1])
        s.rect(22, 8, 2, 5, hc[1])
        _ellipse(s, 14, 7.5, 4, 2, hc[2], y1=9)
    elif hair == "slick":
        _ellipse(s, 16, 9.0, 7.6, 4.8, hc[1], y1=10)
        for x in range(10, 22, 2):
            s.p(x, 7, hc[2])
            s.p(x + 1, 8, hc[2])
        s.rect(9, 8, 1, 6, hc[1])
        s.rect(23, 8, 1, 6, hc[1])
    elif hair == "bun":
        _ellipse(s, 16, 4, 3.4, 3, hc[1])
        _ellipse(s, 15.4, 3.4, 1.6, 1.4, hc[2])
        _ellipse(s, 16, 9.5, 7.4, 4.4, hc[1], y1=10)
        _ellipse(s, 14, 8, 4, 2, hc[2], y1=9)
    elif hair == "bob":
        _ellipse(s, 16, 11, 8.6, 7.8, hc[1], y1=20)
        _ellipse(s, 16, 15, 6.4, 7.6, sk[2], y0=11, y1=23)
        _ellipse(s, 14.6, 13.5, 4, 4.5, sk[3], y0=11)
        s.p(13, 14, INK)
        s.p(19, 14, INK)
        s.p(12, 14, WHITE)
        s.p(18, 14, WHITE)
        s.rect(9, 10, 2, 9, hc[1])
        s.rect(21, 10, 3, 9, hc[1])
        s.hl(10, 10, 12, hc[1])
        _ellipse(s, 13, 6.5, 4, 2, hc[2], y1=8)
        s.hl(12, 12, 2, hc[0])
        s.hl(18, 12, 2, hc[0])
    elif hair == "puff":
        _ellipse(s, 16, 6.5, 10, 6.5, hc[1], y1=11)
        for (x, y) in ((9, 3), (13, 1), (19, 1), (23, 3), (11, 6), (21, 6), (16, 3)):
            s.p(x, y, hc[2])
            s.p(x + 1, y + 1, hc[0])
        s.rect(8, 8, 2, 5, hc[1])
        s.rect(22, 8, 2, 5, hc[1])
    elif hair == "pomp":
        _ellipse(s, 15, 6, 8, 4.4, hc[1], y1=10)
        _ellipse(s, 13, 4.6, 5, 2.2, hc[2], y1=6)
        s.rect(9, 8, 2, 6, hc[1])
        s.rect(22, 8, 2, 6, hc[1])
        s.hl(9, 9, 15, hc[1])
    elif hair == "sides":  # balding with tufts
        s.rect(8, 10, 2, 5, hc[1])
        s.rect(22, 10, 2, 5, hc[1])
        s.p(9, 9, hc[2])
        s.p(22, 9, hc[2])
        s.hl(14, 6, 3, sk[3])

    for e in extras:
        if e == "tophat":
            s.rect(9, 6, 14, 1, INK)
            s.rect(11, -1 + 1, 10, 6, "#1c1c26")
            s.hl(11, 0, 10, "#2c2c3a")
            s.hl(11, 4, 10, CRIMSON[2])
            s.vl(12, 1, 3, "#34344a")
            s.hl(8, 7, 16, "#1c1c26")
        elif e == "monocle":
            s.frame(17, 13, 4, 3, GOLD[2])
            s.p(18, 14, GLASS[4])
            s.vl(20, 16, 6, GOLD[1])
        elif e == "chops":
            s.rect(9, 13, 2, 6, hair_c[1])
            s.rect(21, 13, 2, 6, hair_c[1])
            s.hl(13, 18, 6, hair_c[1])
            s.p(12, 19, hair_c[1])
            s.p(19, 19, hair_c[1])
            s.hl(14, 19, 4, sk[0])
        elif e == "glasses":
            fr = "#3a3446"
            for gx in (10, 17):
                s.frame(gx, 12, 5, 4, fr)
                s.rect(gx + 1, 13, 3, 2, sk[3])
                s.p(gx + 1, 13, "#e8f2fa")
            s.p(13, 14, INK)
            s.p(19, 14, INK)
            s.hl(15, 13, 2, fr)
        elif e == "cateye":
            s.grid(10, 12, [
                "m...m.m...m",
                ".mmm...mmm.",
                ".mwm...mwm.",
                "..m.....m..",
            ][0:3], {"m": "#7a3a8c", "w": GLASS[4]})
            s.hl(15, 13, 2, "#7a3a8c")
            s.p(12, 14, INK)
            s.p(18, 14, INK)
        elif e == "shades":
            s.rect(11, 13, 4, 2, INK)
            s.rect(17, 13, 4, 2, INK)
            s.hl(15, 13, 2, INK)
            s.p(12, 13, "#5279a0")
            s.p(18, 13, "#5279a0")
        elif e == "pearls":
            for k, x in enumerate(range(11, 22, 2)):
                s.p(x, 25 + (1 if 13 <= x <= 19 else 0), WHITE)
        elif e == "tie":
            s.vl(16, 26, 6, CRIMSON[2])
            s.vl(15, 27, 5, CRIMSON[2])
            s.p(16, 26, CRIMSON[3])
        elif e == "cravat":
            s.rect(14, 25, 4, 3, CRIMSON[2])
            s.p(15, 25, CRIMSON[4])
            s.rect(15, 28, 2, 2, CRIMSON[1])
            s.p(16, 27, GOLD[3])
        elif e == "bowtie":
            s.grid(13, 25, ["b.b.b"[0:0] + "bb.bb", "bbbbb", "bb.bb"], {"b": "#3fb0a5"})
        elif e == "hardhat":
            _ellipse(s, 16, 8, 8, 5, "#e3b341", y1=9)
            _ellipse(s, 14, 6, 4, 2, "#f5d77a", y1=7)
            s.hl(7, 8, 18, "#9c7420")
            s.hl(8, 9, 16, "#c9982f")
            s.vl(16, 3, 5, "#c9982f")
        elif e == "beard":
            _ellipse(s, 16, 18.5, 6.4, 4.2, hair_c[1], y0=16)
            s.hl(14, 18, 4, sk[0])
            s.rect(9, 13, 2, 5, hair_c[1])
            s.rect(22, 13, 2, 5, hair_c[1])
        elif e == "earrings":
            s.p(8, 17, GOLD[3])
            s.p(23, 17, GOLD[3])
        elif e == "chain":
            for x in range(13, 20):
                s.p(x, 27 + (1 if 14 < x < 18 else 0), GOLD[3])
        elif e == "grin":
            s.hl(13, 18, 6, sk[0])
            s.hl(14, 19, 4, WHITE)
        elif e == "smirk":
            s.hl(14, 19, 4, sk[2])
            s.hl(15, 19, 4, sk[0])
            s.p(19, 18, sk[0])
        elif e == "frown":
            s.hl(14, 19, 4, sk[2])
            s.hl(14, 19, 4, sk[0])
            s.p(13, 20, sk[0])
            s.p(18, 20, sk[0])
        elif e == "headset":
            s.vl(8, 12, 5, INK)
            s.hl(9, 18, 4, INK)
            s.p(13, 18, "#3fb0a5")
        elif e == "turtleneck":
            s.rect(12, 22, 8, 4, suit[2])
            s.hl(12, 22, 8, suit[1])
        elif e == "cardigan":
            s.vl(14, 26, 6, suit[0])
            s.vl(18, 26, 6, suit[0])
            s.p(15, 28, GOLD[1])
            s.p(15, 30, GOLD[1])
        elif e == "pin":
            s.p(10, 28, GOLD[3])
    # card outline
    for y in range(32):
        for x in range(32):
            if (x, y) in ((0, 0), (31, 0), (0, 31), (31, 31)):
                s.px[x, y] = (0, 0, 0, 0)
    s.hl(1, 0, 30, bg[0])
    s.hl(1, 31, 30, bg[0])
    s.vl(0, 1, 30, bg[0])
    s.vl(31, 1, 30, bg[0])
    return s


HAIR = {
    "ginger": ["#4a1f10", "#b45a2a", "#dd8a48"],
    "grey": ["#4a4a52", "#a9a9b4", "#d6d6de"],
    "black": ["#0d0d12", "#24232c", "#3e3c4a"],
    "brown": ["#22140d", "#5a3a26", "#7e5638"],
    "blond": ["#6b5220", "#d9b660", "#f2dc94"],
    "salt": ["#2c2c32", "#6c6c74", "#9a9aa4"],
}

BGS = {
    "crimson": ["#2a0d14", "#4a1622", "#5e1d2a"],
    "navy": ["#0e1424", "#1a2540", "#243258"],
    "plum": ["#1a1024", "#2e1f40", "#3d2a54"],
    "forest": ["#0d1f17", "#17352a", "#1f4636"],
    "slate": ["#14181f", "#232a36", "#2f3848"],
    "teal": ["#0a2522", "#123f38", "#18554b"],
    "amber": ["#24190a", "#3e2c12", "#54401c"],
    "rose": ["#2a1018", "#4a1c2e", "#5e2840"],
}

SUITS = {
    "black": ["#0d0e14", "#1c1d28", "#2a2c3c"],
    "navy": ["#0c1326", "#1a2850", "#26386a"],
    "lav": ["#2c2238", "#6a5a8c", "#8a7aaa"],
    "brown": ["#24170f", "#5e4430", "#7a5a40"],
    "plaid": ["#3a0f12", "#8e2b2b", "#b84040"],
    "teal": ["#0b3530", "#157062", "#2bb39a"],
    "pink": ["#4a1530", "#c0407a", "#e86aa0"],
    "turtle": ["#101014", "#22222a", "#32323e"],
}


def portraits() -> dict[str, Spr]:
    return {
        "p_ashcombe": portrait(BGS["crimson"], "pale", "short", HAIR["ginger"], SUITS["black"], WHITE,
                               ("chops", "tophat", "monocle", "cravat", "smirk")),
        "p_vane": portrait(BGS["plum"], "pale", "bun", HAIR["grey"], SUITS["lav"], CREAM[3],
                           ("cateye", "pearls", "frown")),
        "p_pell": portrait(BGS["navy"], "rosy", "slick", HAIR["salt"], SUITS["navy"], WHITE,
                           ("tie", "smirk", "pin")),
        "p_brack": portrait(BGS["slate"], "olive", "sides", HAIR["brown"], SUITS["brown"], "#c9bc9f",
                            ("glasses", "cardigan")),
        "p_rusk": portrait(BGS["amber"], "tan", None, HAIR["brown"], SUITS["plaid"], "#d9cdb4",
                           ("beard", "hardhat", "grin")),
        "p_okafor": portrait(BGS["forest"], "deep", "puff", HAIR["black"], SUITS["teal"], WHITE,
                             ("earrings", "smirk")),
        "p_lark": portrait(BGS["rose"], "brown", "pomp", HAIR["black"], SUITS["pink"], "#ffd27a",
                           ("shades", "grin", "chain")),
        "p_halvorsen": portrait(BGS["teal"], "pale", "bob", HAIR["blond"], SUITS["turtle"], "#22222a",
                                ("glasses", "turtleneck", "headset")),
    }
