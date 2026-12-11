"""Tiny pixel-drawing toolkit for the Asking Price sprite generator.

Everything is drawn into RGBA Pillow images one pixel at a time so the output is
exactly reproducible. Colours are hex strings from palette.py.
"""

from __future__ import annotations

from PIL import Image


def rgba(c: str | tuple | None) -> tuple[int, int, int, int]:
    if c is None:
        return (0, 0, 0, 0)
    if isinstance(c, tuple):
        return c if len(c) == 4 else (*c, 255)
    c = c.lstrip("#")
    a = int(c[6:8], 16) if len(c) == 8 else 255
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), a)


class Spr:
    def __init__(self, w: int, h: int):
        self.w, self.h = w, h
        self.im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        self.px = self.im.load()

    # -- primitives -------------------------------------------------------
    def p(self, x: int, y: int, c) -> None:
        if 0 <= x < self.w and 0 <= y < self.h and c is not None:
            self.px[x, y] = rgba(c)

    def get(self, x: int, y: int):
        return self.px[x, y]

    def rect(self, x: int, y: int, w: int, h: int, c) -> None:
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.p(xx, yy, c)

    def hl(self, x: int, y: int, w: int, c) -> None:
        self.rect(x, y, w, 1, c)

    def vl(self, x: int, y: int, h: int, c) -> None:
        self.rect(x, y, 1, h, c)

    def frame(self, x: int, y: int, w: int, h: int, c) -> None:
        self.hl(x, y, w, c)
        self.hl(x, y + h - 1, w, c)
        self.vl(x, y, h, c)
        self.vl(x + w - 1, y, h, c)

    def box(self, x: int, y: int, w: int, h: int, fill, line) -> None:
        self.rect(x, y, w, h, fill)
        self.frame(x, y, w, h, line)

    def grid(self, x: int, y: int, rows: list[str], cmap: dict) -> None:
        """Stamp an ASCII grid. '.' and ' ' are transparent; other chars look up cmap."""
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch in ". ":
                    continue
                self.p(x + i, y + j, cmap[ch])

    def blit(self, other: "Spr", x: int, y: int) -> None:
        self.im.alpha_composite(other.im, (x, y))
        self.px = self.im.load()

    def dither(self, x: int, y: int, w: int, h: int, c, phase: int = 0) -> None:
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                if (xx + yy + phase) % 2 == 0:
                    self.p(xx, yy, c)

    def copy(self) -> "Spr":
        s = Spr(self.w, self.h)
        s.im = self.im.copy()
        s.px = s.im.load()
        return s


def swap(src: Spr, mapping: dict) -> Spr:
    """Return a copy with exact colours remapped (palette swap)."""
    m = {rgba(k): rgba(v) for k, v in mapping.items()}
    out = src.copy()
    for y in range(out.h):
        for x in range(out.w):
            c = out.px[x, y]
            if c in m:
                out.px[x, y] = m[c]
    return out


def ramp_map(a: list[str], b: list[str]) -> dict:
    return {x: y for x, y in zip(a, b)}


# 3x5 pixel font for the handful of signs that carry words.
FONT = {
    "T": ["###", ".#.", ".#.", ".#.", ".#."],
    "O": ["###", "#.#", "#.#", "#.#", "###"],
    "L": ["#..", "#..", "#..", "#..", "###"],
    "E": ["###", "#..", "##.", "#..", "###"],
    "A": [".#.", "#.#", "###", "#.#", "#.#"],
    "S": ["###", "#..", "###", "..#", "###"],
    "H": ["#.#", "#.#", "###", "#.#", "#.#"],
    "C": ["###", "#..", "#..", "#..", "###"],
    "N": ["##.", "#.#", "#.#", "#.#", "#.#"],
    "R": ["##.", "#.#", "##.", "#.#", "#.#"],
    "F": ["###", "#..", "##.", "#..", "#..", ],
    "W": ["#.#", "#.#", "#.#", "###", "#.#"],
    "D": ["##.", "#.#", "#.#", "#.#", "##."],
    "G": ["###", "#..", "#.#", "#.#", "###"],
    "I": ["###", ".#.", ".#.", ".#.", "###"],
    " ": ["..", "..", "..", "..", ".."],
}


def text(s: Spr, x: int, y: int, msg: str, c) -> int:
    for ch in msg:
        g = FONT[ch]
        s.grid(x, y, g, {"#": c})
        x += len(g[0]) + 1
    return x


def text_width(msg: str) -> int:
    return sum(len(FONT[ch][0]) + 1 for ch in msg) - 1
