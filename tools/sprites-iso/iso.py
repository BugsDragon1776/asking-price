"""2:1 isometric drawing toolkit.

Geometry (shared with the renderer):
  * A ground tile is a 64x32 diamond. Tile +u (x) runs to screen down-right,
    +v (y) to screen down-left. One tile is 32 units along each axis.
  * An n x n sprite is 64n px wide; its footprint diamond fills the bottom 32n
    rows with its bottom vertex at bottom-centre.
  * Light comes from the upper left: +v-facing (left) walls are lit, +u-facing
    (right) walls are in shade.

Screen projection of a point (u, v, z): x = X0 + u - v, y = Y0 + (u + v) / 2 - z,
where (X0, Y0) is the footprint's top vertex. Boxes are rasterised with exact
2-px stair steps so edges stay clean.
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sprites"))

from palette import CRIMSON, FLAG, INK, ROOF  # noqa: E402
from pix import Spr, rgba  # noqa: E402


def _c(fill, *a):
    return fill(*a) if callable(fill) else fill


class Box:
    """A drawn box. lxy/rxy map wall-local (i, z) to screen; i runs left-to-right."""

    def __init__(self, s: "Iso", cx: int, yb: int, wl: int, wr: int, h: int):
        self.s, self.cx, self.yb, self.wl, self.wr, self.h = s, cx, yb, wl, wr, h
        self.T = yb - h

    def lxy(self, i: int, z: int) -> tuple[int, int]:
        d = self.wl - 1 - i
        return self.cx - self.wl + i, self.yb - d // 2 - z

    def rxy(self, i: int, z: int) -> tuple[int, int]:
        return self.cx + i, self.yb - i // 2 - z

    def l(self, i: int, z: int, c) -> None:
        if 0 <= i < self.wl:
            self.s.p(*self.lxy(i, z), c)

    def r(self, i: int, z: int, c) -> None:
        if 0 <= i < self.wr:
            self.s.p(*self.rxy(i, z), c)

    def lrect(self, i0: int, z0: int, w: int, h: int, c) -> None:
        for i in range(i0, i0 + w):
            for z in range(z0, z0 + h):
                self.l(i, z, _c(c, i - i0, z - z0))

    def rrect(self, i0: int, z0: int, w: int, h: int, c) -> None:
        for i in range(i0, i0 + w):
            for z in range(z0, z0 + h):
                self.r(i, z, _c(c, i - i0, z - z0))

    def lwin(self, i0: int, z0: int, w: int, h: int, lit: bool, sill=None) -> None:
        win_paint(self.lrect, i0, z0, w, h, lit, sill)

    def rwin(self, i0: int, z0: int, w: int, h: int, lit: bool, sill=None) -> None:
        win_paint(self.rrect, i0, z0, w, h, lit, sill)


def win_paint(rect, i0, z0, w, h, lit, sill):
    from palette import DARK, LIT
    if lit:
        rect(i0, z0, w, h, lambda i, z: LIT[3] if (i == 0 and z == h - 2) else LIT[1] if z == h - 1 else LIT[2])
    else:
        rect(i0, z0, w, h, lambda i, z: DARK[3] if (i == w - 1 and z == h - 2) else DARK[1] if z == h - 1 else DARK[2])
    if sill:
        rect(i0, z0 - 1, w, 1, sill)


class Iso(Spr):
    def __init__(self, tiles: int, h: int):
        super().__init__(64 * tiles, h)
        self.n = tiles
        self.X0 = 32 * tiles
        self.Y0 = h - 32 * tiles

    # -- projection --------------------------------------------------------
    def P(self, u: float, v: float, z: float) -> tuple[float, float]:
        return self.X0 + u - v, self.Y0 + (u + v) / 2 - z

    # -- exact-stair primitives -------------------------------------------
    def _top(self, cx: int, T: int, wl: int, wr: int, fill) -> None:
        yL, yR = T - wl // 2, T - wr // 2
        for q in range(wl + wr):
            x = cx - wl + q
            d = wl - 1 - q if q < wl else q - wl
            front = T - d // 2
            back = max(yL - q // 2, yR - (wl + wr - 1 - q) // 2)
            for y in range(back, front + 1):
                self.p(x, y, _c(fill, x, y))

    def top(self, u0: int, v0: int, u1: int, v1: int, z: int, fill) -> None:
        """A flat horizontal face (diamond/rhombus) at height z."""
        cx = self.X0 + u1 - v1
        T = self.Y0 + (u1 + v1) // 2 - 1 - z
        self._top(cx, T, u1 - u0, v1 - v0, fill)

    def box(self, u0: int, v0: int, u1: int, v1: int, z0: int, h: int, top, left, right) -> Box:
        """Axis-aligned box from (u0,v0,z0) to (u1,v1,z0+h). Colours may be callables:
        left/right get wall-local (i, z); top gets screen (x, y)."""
        cx = self.X0 + u1 - v1
        yb = self.Y0 + (u1 + v1) // 2 - 1 - z0
        b = Box(self, cx, yb, u1 - u0, v1 - v0, h)
        b.u0, b.v0, b.u1, b.v1, b.z0 = u0, v0, u1, v1, z0
        for i in range(b.wl):
            for z in range(h):
                b.l(i, z, _c(left, i, z))
        for i in range(b.wr):
            for z in range(h):
                b.r(i, z, _c(right, i, z))
        if top is not None:
            self._top(cx, b.T, b.wl, b.wr, top)
        return b

    # -- polygons (roof slopes, gables) -----------------------------------
    def poly(self, pts, fill) -> None:
        sp = [self.P(*p) for p in pts]
        xs = [p[0] for p in sp]
        ys = [p[1] for p in sp]
        for y in range(int(min(ys)) - 1, int(max(ys)) + 2):
            for x in range(int(min(xs)) - 1, int(max(xs)) + 2):
                if _inside(x + 0.5, y + 0.5, sp):
                    self.p(x, y, _c(fill, x, y))

    def gable(self, u0, v0, u1, v1, ze, zr, along: str, lit, shade, back, end, eave=None) -> None:
        """Pitched roof. along='u': ridge runs along u (slopes face -v / +v, gable end at u1).
        along='v': ridge runs along v (slopes face -u / +u, gable end at v1)."""
        if along == "u":
            vm = (v0 + v1) / 2
            self.poly([(u0, v0, ze), (u1, v0, ze), (u1, vm, zr), (u0, vm, zr)], back)
            self.poly([(u0, vm, zr), (u1, vm, zr), (u1, v1, ze), (u0, v1, ze)], lit)
            self.poly([(u1, v0, ze), (u1, v1, ze), (u1, vm, zr)], end)
        else:
            um = (u0 + u1) / 2
            self.poly([(u0, v0, ze), (u0, v1, ze), (um, v1, zr), (um, v0, zr)], back)
            self.poly([(um, v0, zr), (um, v1, zr), (u1, v1, ze), (u1, v0, ze)], shade)
            self.poly([(u0, v1, ze), (u1, v1, ze), (um, v1, zr)], end)

    # -- round things ------------------------------------------------------
    def cylinder(self, u: float, v: float, z0: int, r: float, h: int, ramp, cap=None) -> None:
        """Upright cylinder centred at (u, v); ramp = [outline, dark, base, light, hi]."""
        cx, cy = self.P(u, v, z0)
        for xi in range(int(cx - r) - 1, int(cx + r) + 2):
            dx = (xi + 0.5 - cx) / r
            if abs(dx) > 1:
                continue
            ey = (1 - dx * dx) ** 0.5 * r / 2
            t = (dx + 1) / 2  # 0 left .. 1 right
            col = ramp[3] if t < 0.3 else ramp[2] if t < 0.7 else ramp[1]
            if t < 0.12:
                col = ramp[4] if len(ramp) > 4 else ramp[3]
            for y in range(int(cy - h - ey), int(cy + ey) + 1):
                self.p(xi, y, col)
        self.ellipse(cx, cy - h, r, cap if cap else ramp[3], ramp[0])

    def ellipse(self, cx: float, cy: float, r: float, fill, rim=None) -> None:
        for y in range(int(cy - r / 2) - 1, int(cy + r / 2) + 2):
            for x in range(int(cx - r) - 1, int(cx + r) + 2):
                dx, dy = (x + 0.5 - cx) / r, (y + 0.5 - cy) / (r / 2)
                d = dx * dx + dy * dy
                if d <= 1:
                    self.p(x, y, rim if rim and d > 0.62 else _c(fill, x, y))


def _inside(x: float, y: float, pts) -> bool:
    inside = False
    n = len(pts)
    j = n - 1
    for i in range(n):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi:
            inside = not inside
        j = i
    return inside


def _mixc(c, k, t):
    return tuple(round(c[i] + (k[i] - c[i]) * t) for i in range(3)) + (255,)


# Runtime swap ramps for vehicles and pedestrians (dark -> light). These exact hex
# values appear nowhere else on the sheet.
PAINT = ["#1c2233", "#34405b", "#4b5d82", "#6a80a8", "#97acd0"]
SHIRT = ["#2a1a2c", "#5b2d55", "#80407a", "#a35c9c", "#c98bc2"]

# Outline pass: silhouette pixels darken to their ramp's outline (swap ramps stay
# swap-safe) or to a darker hue of themselves, never to pure black.
_RAMPS = [ROOF, CRIMSON, FLAG, PAINT, SHIRT]


def selout(s: Spr, strength: float = 0.5, skip_bottom: bool = False) -> None:
    ramp_of = {}
    for r in _RAMPS:
        for c in r:
            ramp_of[rgba(c)] = rgba(r[0])
    ink = rgba(INK)
    src = s.im.copy().load()
    for y in range(s.h):
        for x in range(s.w):
            c = src[x, y]
            if c[3] < 255:  # translucent effects (smoke, glow, shadows) keep soft edges
                continue
            edge = False
            for dx, dy in ((1, 0), (-1, 0), (0, -1), (0, 1)):
                xx, yy = x + dx, y + dy
                if skip_bottom and dy == 1:
                    continue
                if not (0 <= xx < s.w and 0 <= yy < s.h) or src[xx, yy][3] < 128:
                    edge = True
                    break
            if edge:
                s.px[x, y] = ramp_of.get(c, _mixc(c, ink, strength))
