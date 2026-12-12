"""Vehicles (4 facings) and pedestrians (4 facings x 2 walk frames).

These are free-standing sprites, not tile sprites: each returns (sprite, (ax, ay)),
where (ax, ay) is the pixel that sits on the ground point the sprite stands on
(a vehicle's footprint centre, a walker's feet). gen.py crops them tight and
exports the anchor as ISO_ANCHOR.

Facing names are the screen direction of travel: se = +u, nw = -u, sw = +v, ne = -v.
"""

from __future__ import annotations

from iso import PAINT, SHIRT, Iso, selout
from palette import CREAM, GLASS, LIT

# Fixed colours.
BUS = ["#0c2628", "#143c3e", "#1d5452", "#2a6d69", "#46908a"]
BOXG = ["#2b2621", "#574e45", "#776b5e", "#93877a", "#b0a596"]
UNDER = "#161a23"
TYRE = "#12151c"
HUB = "#5b6272"
TAIL = ["#e2432f", "#ff7a5c"]
HEAD = [LIT[2], LIT[3]]
AMBER = "#ffb84d"
SHADOW = "#0b0e1450"

FACINGS = ("se", "sw", "ne", "nw")


class Frame:
    """Draws boxes in a vehicle-local frame: t runs rear -> front (0..L), b across (0..W)."""

    def __init__(self, s: Iso, facing: str, L: int, W: int, ou: int, ov: int):
        self.s, self.L, self.W, self.ou, self.ov = s, L, W, ou, ov
        self.ax = "u" if facing in ("se", "nw") else "v"
        self.fwd = facing in ("se", "sw")
        # +v faces are lit. The long side is the left (+v) face when travelling along u.
        self.side_lit = self.ax == "u"
        self.end_lit = not self.side_lit
        self.parts = []

    def part(self, t0, t1, b0, b1, z0, h, top, side, end):
        a0, a1 = (t0, t1) if self.fwd else (self.L - t1, self.L - t0)
        self.parts.append((a0, z0, a1, b0, b1, h, top, side, end))

    def draw(self) -> None:
        s = self.s
        for (a0, z0, a1, b0, b1, h, top, side, end) in sorted(self.parts, key=lambda p: (p[0], p[1])):
            front = self.fwd  # the visible end face (at a1) is the front when moving forward

            def tt(a):
                return a if self.fwd else self.L - 1 - a

            if self.ax == "u":
                L_ = lambda i, z, side=side, a0=a0: side(tt(a0 + i), z, self.side_lit)
                R_ = lambda i, z, end=end, b1=b1: end(b1 - 1 - i, z, front, self.end_lit)
                s.box(self.ou + a0, self.ov + b0, self.ou + a1, self.ov + b1, z0, h, top, L_, R_)
            else:
                L_ = lambda i, z, end=end, b0=b0: end(b0 + i, z, front, self.end_lit)
                R_ = lambda i, z, side=side, a1=a1: side(tt(a1 - 1 - i), z, self.side_lit)
                s.box(self.ou + b0, self.ov + a0, self.ou + b1, self.ov + a1, z0, h, top, L_, R_)

    def shadow(self) -> None:
        if self.ax == "u":
            self.s.top(self.ou - 1, self.ov - 1, self.ou + self.L + 1, self.ov + self.W + 2, 0, SHADOW)
        else:
            self.s.top(self.ou - 1, self.ov - 1, self.ou + self.W + 2, self.ov + self.L + 1, 0, SHADOW)

    def anchor(self) -> tuple[int, int]:
        if self.ax == "u":
            x, y = self.s.P(self.ou + self.L / 2, self.ov + self.W / 2, 0)
        else:
            x, y = self.s.P(self.ou + self.W / 2, self.ov + self.L / 2, 0)
        return int(x), int(y)


def _wheel(t, z, centres, base):
    """Wheel pixels on a long side: 3 columns wide, 2 rows tall, with an arch above."""
    for c in centres:
        if abs(t - c) <= 1:
            if z == 0:
                return TYRE
            if z == 1:
                return HUB if t == c else TYRE
            if z == 2:
                return base
    return None


def _body(P, lit, z, top_z):
    if z == top_z:
        return P[4] if lit else P[3]
    if z == 1:
        return P[2] if lit else P[1]
    return P[3] if lit else P[2]


def _glass(lit, k):
    return GLASS[3] if k == 0 else (GLASS[1] if lit else GLASS[0])


# ---------------------------------------------------------------- vehicle designs

def _car(f: Frame, P):
    L, W = f.L, f.W
    wheels = (3, L - 4)

    def side(t, z, lit):
        w = _wheel(t, z, wheels, P[1])
        if w:
            return w
        if z == 0:
            return UNDER
        if z == 2 and t == L - 1:
            return AMBER
        if z == 2 and t == 0:
            return TAIL[0]
        return _body(P, lit, z, 4)

    def end(b, z, front, lit):
        edge = b in (1, W - 2)
        if z == 0:
            return UNDER
        if front:
            if z == 2 and edge:
                return HEAD[1]
            if z == 1:
                return P[1]
        else:
            if z in (2, 3) and edge:
                return TAIL[0] if z == 2 else TAIL[1]
            if z == 2 and b in (W // 2 - 1, W // 2):
                return "#d8d2c4"
            if z == 1:
                return P[1]
        return _body(P, lit, z, 4)

    f.part(0, L, 0, W, 0, 5, P[3], side, end)
    c0, c1 = 1, L - 5

    def cside(t, z, lit):
        if t in (c0, c1 - 1, (c0 + c1) // 2) or z in (0, 3):
            return P[4] if (lit and z == 3) else (P[3] if lit else P[2])
        return _glass(lit, (t + z) % 7)

    def cend(b, z, front, lit):
        if b in (1, W - 2) or z in (0, 3):
            return P[3] if lit else P[2]
        return _glass(lit, (b + z) % 5 if front else 1)

    f.part(c0, c1, 1, W - 1, 5, 4, P[4], cside, cend)


def _van(f: Frame, P):
    L, W = f.L, f.W
    wheels = (3, L - 4)
    tb = L - 5  # the tall body ends here; the nose runs to L

    def side(t, z, lit):
        w = _wheel(t, z, wheels, P[1])
        if w:
            return w
        if z == 0:
            return UNDER
        if z == 2 and t == 0:
            return TAIL[0]
        if 7 <= z <= 10 and tb - 4 <= t <= tb - 1:
            return _glass(lit, (t + z) % 5)
        if t == tb - 5 and 1 <= z <= 10:
            return P[2] if lit else P[1]  # cab door seam
        return _body(P, lit, z, 11)

    def end(b, z, front, lit):
        edge = b in (1, W - 2)
        if z == 0:
            return UNDER
        if front:
            if 6 <= z <= 10 and 0 < b < W - 1:
                return _glass(lit, (b + z) % 6)
        else:
            if z in (2, 3, 4) and edge:
                return TAIL[0] if z < 4 else TAIL[1]
            if b == W // 2 and 1 <= z <= 10:
                return P[1]
            if 8 <= z <= 9 and b not in (0, W // 2, W - 1):
                return _glass(lit, 1)
        return _body(P, lit, z, 11)

    f.part(0, tb, 0, W, 0, 12, P[4], side, end)

    def nside(t, z, lit):
        w = _wheel(t, z, wheels, P[1])
        if w:
            return w
        if z == 0:
            return UNDER
        if z == 2 and t == L - 1:
            return AMBER
        return _body(P, lit, z, 5)

    def nend(b, z, front, lit):
        if z == 0:
            return UNDER
        if z == 3 and b in (1, W - 2):
            return HEAD[1]
        if z in (1, 2) and 1 < b < W - 2:
            return P[1] if z == 1 else UNDER
        return _body(P, lit, z, 5)

    f.part(tb, L, 0, W, 0, 6, P[3], nside, nend)


def _truck(f: Frame, P):
    L, W = f.L, f.W
    cab0 = L - 7
    wheels = (3, 7, L - 4)

    def chside(t, z, lit):
        w = _wheel(t, z, wheels, UNDER)
        if w:
            return w
        if z == 2 and t == 0:
            return TAIL[0]
        return UNDER if z < 2 else ("#2e3442" if lit else "#232835")

    def chend(b, z, front, lit):
        if not front and z == 1 and b in (1, W - 2):
            return TAIL[0]
        return "#2e3442" if lit else "#232835"

    f.part(0, cab0, 1, W - 1, 0, 3, "#2e3442", chside, chend)
    G = BOXG

    def bside(t, z, lit):
        if z == 0:
            return G[1] if lit else G[0]
        if t % 4 == 0:
            return G[2] if lit else G[1]
        return G[4] if (lit and z == 13) else (G[3] if lit else G[2])

    def bend(b, z, front, lit):
        if z == 0:
            return G[1]
        if not front and (b == W // 2 or b in (0, W - 1)):
            return G[1] if not lit else G[2]
        if not front and z == 5 and b in (W // 2 - 1, W // 2 + 1):
            return "#c9c3b5"
        return G[3] if lit else G[2]

    f.part(0, cab0 - 1, 0, W, 3, 14, lambda x, y: G[4] if (x + y) % 9 else G[3], bside, bend)

    def cside(t, z, lit):
        w = _wheel(t, z, wheels, P[1])
        if w:
            return w
        if z <= 1:
            return UNDER
        if 7 <= z <= 10 and cab0 + 2 <= t <= cab0 + 5:
            return _glass(lit, (t + z) % 5)
        if t == cab0 + 1 and 2 <= z <= 10:
            return P[2] if lit else P[1]
        if z == 2 and t == L - 1:
            return AMBER
        return _body(P, lit, z, 12)

    def cend(b, z, front, lit):
        if z <= 1:
            return UNDER
        if front:
            if 7 <= z <= 11 and 0 < b < W - 1:
                return _glass(lit, (b + z) % 6)
            if z == 3 and b in (1, W - 2):
                return HEAD[1]
            if 2 <= z <= 5 and 2 < b < W - 3:
                return UNDER if z % 2 else P[1]
        return _body(P, lit, z, 12)

    f.part(cab0, L, 0, W, 0, 13, P[4], cside, cend)


def _bus(f: Frame, P=None):
    L, W = f.L, f.W
    B, C = BUS, CREAM
    wheels = (6, L - 7)

    def side(t, z, lit):
        w = _wheel(t, z, wheels, B[1])
        if w:
            return w
        if z == 0:
            return UNDER
        if z == 2 and t == 0:
            return TAIL[0]
        if z == 2 and t == L - 1:
            return AMBER
        if L - 5 <= t <= L - 3 and 1 <= z <= 11:  # front door
            return (GLASS[1] if t == L - 4 else B[1]) if z < 11 else B[1]
        if 6 <= z <= 11:
            if t % 5 == 0 or t in (0, L - 1):
                return B[2] if lit else B[1]
            return LIT[1] if z == 6 else LIT[3] if (z == 10 and t % 5 == 1) else LIT[2]
        if z == 5 or z >= 12:
            return C[3] if lit else C[2]
        return B[3] if lit else B[2]

    def end(b, z, front, lit):
        edge = b in (0, W - 1)
        if z == 0:
            return UNDER
        if front:
            if 5 <= z <= 11 and not edge:
                return LIT[2] if z == 11 else _glass(lit, (b + z) % 7)
            if z == 2 and b in (1, W - 2):
                return HEAD[1]
        else:
            if 8 <= z <= 11 and 1 < b < W - 2:
                return _glass(lit, 1)
            if z in (2, 3) and b in (1, W - 2):
                return TAIL[0] if z == 2 else TAIL[1]
            if z == 4 and 2 < b < W - 3:
                return B[1]
        if z == 5 or z >= 12:
            return C[3] if lit else C[2]
        return B[3] if lit else B[2]

    f.part(0, L, 0, W, 0, 14, lambda x, y: C[3] if (x + 2 * y) % 11 else C[4], side, end)
    f.part(L // 2 - 6, L // 2 + 4, 2, W - 2, 14, 2, "#8e96a4", lambda t, z, lit: "#727a89" if lit else "#575e6d",
           lambda b, z, fr, lit: "#727a89" if lit else "#575e6d")


SPECS = {"car": (16, 8, _car), "van": (20, 9, _van), "truck": (28, 10, _truck), "bus": (36, 10, _bus)}


def draw_vehicle(s: Iso, kind: str, facing: str, ou: int, ov: int, paint=PAINT, shadow=True) -> Frame:
    """Draw into an existing Iso canvas with the vehicle's rear-left corner at (ou, ov)."""
    L, W, fn = SPECS[kind]
    f = Frame(s, facing, L, W, ou, ov)
    if shadow:
        f.shadow()
    fn(f, paint)
    f.draw()
    return f


def vehicle(kind: str, facing: str):
    s = Iso(2, 110)
    f = draw_vehicle(s, kind, facing, 16, 16)
    selout(s)
    return s, f.anchor()


# ---------------------------------------------------------------- pedestrians

# One figure, facing down-left (sw), two walk frames. Other facings are mirrors and
# back views. H/h hair, S/s skin, c/b/a shirt (light/base/shade), P/p trousers, K shoes.
WALK = [
    [
        "..HHh.",
        ".HHHHh",
        ".SSHHh",
        "..sSh.",
        ".cbbba",
        "cbbbba",
        "cbbba.",
        "S.bba.",
        ".PPpp.",
        ".P..p.",
        "P....p",
        "K....K",
    ],
    [
        "..HHh.",
        ".HHHHh",
        ".SSHHh",
        "..sSh.",
        ".cbba.",
        ".cbbaa",
        ".cbba.",
        ".Sbbs.",
        ".PPp..",
        "..Pp..",
        "..Pp..",
        ".KKK..",
    ],
]

STAND = [
    "..HHh.",
    ".HHHHh",
    ".SSHHh",
    "..sSh.",
    ".cbba.",
    "cbbbba",
    "cbbbba",
    "S.bbas",
    ".PPpp.",
    ".PP.p.",
    ".PP.p.",
    ".KK.KK",
]

SKIN = {"S": "#e0a882", "s": "#b97f5f"}
HAIR = {"H": "#3b2a22", "h": "#2a1d18"}
LEGS = {"P": "#2e3550", "p": "#232840", "K": "#1c1a22"}

_SWAP_SHADE = {"c": "a", "a": "c", "H": "h", "h": "H", "S": "s", "s": "S", "P": "p", "p": "P"}


def _mirror(rows):
    return ["".join(_SWAP_SHADE.get(ch, ch) for ch in reversed(r)) for r in rows]


def _back(rows):
    """Back of the head: the face becomes hair, a little neck shows."""
    out = []
    for j, r in enumerate(rows):
        if j in (2, 3):
            r = r.replace("S", "H").replace("s", "h")
        out.append(r)
    return out


def figure_rows(facing: str, rows):
    if facing == "sw":
        return rows
    if facing == "se":
        return _mirror(rows)
    if facing == "nw":
        return _back(rows)
    return _mirror(_back(rows))  # ne


def stamp_figure(s, x: int, y: int, rows, shirt, shadow=True, skin=SKIN, hair=HAIR, legs=LEGS) -> None:
    """Stamp a figure whose feet row lands on screen row y, centred on x."""
    w, h = len(rows[0]), len(rows)
    x0, y0 = x - w // 2, y - h + 1
    if shadow:
        for dx in range(-1, w + 1):
            for dy in (0, 1):
                if not (dy == 1 and dx in (-1, w)):
                    s.p(x0 + dx, y + dy, SHADOW)
    cmap = {"c": shirt[3], "b": shirt[2], "a": shirt[1]}
    cmap.update(skin)
    cmap.update(hair)
    cmap.update(legs)
    s.grid(x0, y0, rows, cmap)


def walker(facing: str, frame: int):
    from pix import Spr
    s = Spr(10, 16)
    stamp_figure(s, 5, 13, figure_rows(facing, WALK[frame]), SHIRT)
    return s, (5, 13)
