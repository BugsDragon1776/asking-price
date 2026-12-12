"""Build the isometric sprite sheet for the pan/zoom city.

    python tools/sprites-iso/gen.py [--preview DIR]

Writes src/assets/iso.png and src/assets/iso.ts (ISO_ATLAS, ISO_SWAPS, ISO_ANCHOR,
sizes). With --preview, also writes iso-sheet.png, iso-scene.png (a 10x10 mock
city) and iso-scene2.png (traffic, walkers, industry) to DIR. Deterministic: same
code, same pixels.

Anchoring: every tile sprite is 64*n px wide with its n x n footprint diamond
filling the bottom 32*n rows, bottom vertex at bottom-centre. Empty rows above the
art are trimmed, so draw at (tileCentreX - 32n, diamondBottomY - h). Free-standing
sprites (vehicles, walkers, ov_flag) are cropped tight instead and carry an anchor
pixel in ISO_ANCHOR: draw at (groundX - ax, groundY - ay).
"""

from __future__ import annotations

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from PIL import Image  # noqa: E402

import ground as G  # noqa: E402
import industry as I  # noqa: E402
import parcels as P  # noqa: E402
import supply as S  # noqa: E402
import vehicles as V  # noqa: E402
from iso import PAINT, SHIRT, Iso  # noqa: E402
from palette import BG, CRIMSON, FLAG, ROOF  # noqa: E402
from pix import rgba, swap  # noqa: E402


def _nudge(c: str) -> str:
    r, g, b, _ = rgba(c)
    return f"#{min(255, r + 2):02x}{g:02x}{min(255, b + 1):02x}"

ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
OUT_PNG = os.path.join(ROOT, "src", "assets", "iso.png")
OUT_TS = os.path.join(ROOT, "src", "assets", "iso.ts")

GROUND = ["g_grass", "g_plaza", "g_road_x", "g_road_y", "g_road_cross", "g_water", "g_quay", "g_lot", "g_yard"]
SUPPLY = ["s_brickyard", "s_sawmill", "s_steel", "s_glassworks", "s_concrete", "s_linen", "s_coffee", "s_flour",
          "s_market", "s_fuel", "s_paper", "s_clothing", "s_bread", "s_furniture"]
INDUSTRY = ["i_shed", "i_workshop", "i_papermill", "i_garment", "i_bakery", "i_furniture"]
VEHICLES = [f"v_{k}_{d}" for k in ("car", "van", "truck", "bus") for d in V.FACINGS]
WALKERS = [f"p_walk_{d}_{f}" for d in V.FACINGS for f in (0, 1)]

# Which sprites may carry each runtime swap ramp. Anything else carrying one is a bug.
RAMP_OWNERS = {
    "flag": lambda k: k in ("prime_building", "ov_flag"),
    "company": lambda k: k == "r_company",
    "paint": lambda k: k.startswith(("v_car", "v_van", "v_truck")),
    "shirt": lambda k: k.startswith("p_walk"),
}
SHOPS = ["r_cafe", "r_records", "r_bakery", "r_books", "r_boutique", "r_grocer", "r_diner", "r_generic", "r_company",
         "r_vacant"]


ANCHOR: dict[str, tuple[int, int]] = {}


def build() -> dict[str, Iso]:
    spr: dict[str, Iso] = {}
    ANCHOR.clear()
    for k in GROUND:
        spr[k] = getattr(I if k == "g_yard" else G, k)()
    for k in ("h_row", "h_walkup", "h_loft", "h_duplex", "o_low", "o_glass", "o_tower", "prime_building"):
        spr[k] = getattr(P, k)()
    for k in SHOPS:
        spr[k] = P.shop(k)
    for k in ("ov_tolet", "ov_boarded", "d_tree", "d_lamp", "d_bench"):
        spr[k] = getattr(G, k)()
    for k in SUPPLY:
        spr[k] = getattr(S if hasattr(S, k) else I, k)()
    for k in INDUSTRY + ["ov_picket", "ov_scaffold"]:
        spr[k] = getattr(I, k)()
    # free-standing sprites: (sprite, anchor) pairs, cropped tight below
    free = {"ov_flag": I.ov_flag()}
    for k in VEHICLES:
        _, kind, d = k.split("_")
        free[k] = V.vehicle(kind, d)
    for k in WALKERS:
        d, f = k.split("_")[2:]
        free[k] = V.walker(d, int(f))
    for k, (s, (ax, ay)) in free.items():
        x0, y0, x1, y1 = s.im.getbbox()
        s.im = s.im.crop((x0, y0, x1, y1))
        s.w, s.h = x1 - x0, y1 - y0
        s.px = s.im.load()
        ANCHOR[k] = (ax - x0, ay - y0)
        spr[k] = s
    # Only company-run shopfronts may carry the exact company ramp: nudge incidental
    # reds elsewhere (book spines, the pediment crest, TO LET lettering) one step off
    # so a runtime swap can never catch them.
    nudge = {c: _nudge(c) for c in CRIMSON}
    for k, s in spr.items():
        if k != "r_company":
            swapped = swap(s, nudge)
            s.im, s.px = swapped.im, swapped.im.load()
    for k, s in spr.items():
        if k in GROUND:
            assert (s.w, s.h) == (64, 32), k
            continue
        if k not in ANCHOR:
            trim_top(s)
    check_ramps(spr)
    return spr


def check_ramps(spr) -> None:
    ramps = {"flag": FLAG, "company": CRIMSON, "paint": PAINT, "shirt": SHIRT}
    sets = {n: {rgba(c) for c in r} for n, r in ramps.items()}
    for k, s in spr.items():
        cols = {c for _, c in s.im.getcolors(1 << 16)}
        for n, cs in sets.items():
            if cols & cs and not RAMP_OWNERS[n](k):
                raise SystemExit(f"{k} carries the {n} swap ramp")


def trim_top(s: Iso) -> None:
    bbox = s.im.getbbox()
    if not bbox or bbox[1] == 0:
        return
    top = bbox[1]
    s.im = s.im.crop((0, top, s.w, s.h))
    s.h -= top
    s.Y0 -= top
    s.px = s.im.load()


def pack(spr: dict[str, Iso], width: int = 1024):
    order = sorted(spr, key=lambda k: (-spr[k].h, -spr[k].w, k))
    x = y = shelf = 0
    rects: dict[str, tuple[int, int, int, int]] = {}
    for k in order:
        s = spr[k]
        if x + s.w > width:
            x, y, shelf = 0, y + shelf + 1, 0
        rects[k] = (x, y, s.w, s.h)
        x += s.w + 1
        shelf = max(shelf, s.h)
    sheet = Image.new("RGBA", (width, y + shelf), (0, 0, 0, 0))
    for k, (x, y, _, _) in rects.items():
        sheet.alpha_composite(spr[k].im, (x, y))
    return sheet, rects


def write_ts(rects, sheet: Image.Image) -> None:
    q = '"'
    lines = [
        "// Generated by tools/sprites-iso/gen.py. Do not edit by hand: change the generator and re-run it.",
        "//",
        "// 2:1 isometric sprites. Ground tiles are 64x32 diamonds. A building or decor sprite is",
        "// 64*n px wide; its n x n footprint diamond fills the bottom 32*n rows with the bottom vertex",
        "// at bottom-centre, so draw it at (tileCentreX - 32*n, diamondBottomY - h).",
        "",
        "export const ISO_TILE = { w: 64, h: 32 } as const;",
        "",
        "/** Footprint in tiles per side (tile sprites not listed are 1). */",
        "export const ISO_FOOTPRINT: Record<string, number> = {",
        *[f'  "{k}": 2,' for k in SUPPLY],
        "};",
        "",
        "/**",
        " * Ramps swapped at runtime, dark -> light. roof/flag/company are identical to SWAPS in sprites.ts.",
        " *   roof:    every building, i_* and s_* sprite",
        " *   flag:    prime_building and ov_flag",
        " *   company: r_company only",
        " *   paint:   v_car_*, v_van_*, v_truck_* bodies (buses keep a fixed livery)",
        " *   shirt:   p_walk_* tops",
        " */",
        "export const ISO_SWAPS = {",
        f"  roof: [{', '.join(q + c + q for c in ROOF)}],",
        f"  flag: [{', '.join(q + c + q for c in FLAG)}],",
        f"  company: [{', '.join(q + c + q for c in CRIMSON)}],",
        f"  paint: [{', '.join(q + c + q for c in PAINT)}],",
        f"  shirt: [{', '.join(q + c + q for c in SHIRT)}],",
        "} as const;",
        "",
        "/**",
        " * Free-standing sprites (vehicles, walkers, ov_flag): the pixel inside the sprite that sits on",
        " * the ground point it stands on (a vehicle's footprint centre, a walker's feet, the flag's pole",
        " * base). Draw at (groundX - ax, groundY - ay). Tile sprites use the bottom-diamond rule instead.",
        " * Vehicle facings name the screen direction of travel: se = +x, nw = -x, sw = +y, ne = -y.",
        " */",
        "export const ISO_ANCHOR: Record<string, readonly [number, number]> = {",
        *[f'  "{k}": [{a[0]}, {a[1]}],' for k, a in sorted(ANCHOR.items())],
        "};",
        "",
        f"export const ISO_SHEET_SIZE = [{sheet.width}, {sheet.height}] as const;",
        "",
        "/** name -> [sx, sy, w, h] in iso.png */",
        "export const ISO_ATLAS: Record<string, readonly [number, number, number, number]> = {",
    ]
    for k in sorted(rects):
        x, y, w, h = rects[k]
        lines.append(f'  "{k}": [{x}, {y}, {w}, {h}],')
    lines += ["};", ""]
    with open(OUT_TS, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))


# ---------------------------------------------------------------- previews

def _mix(a: str, b: str, t: float) -> str:
    x, y = rgba(a), rgba(b)
    return "#" + "".join(f"{round(x[i] + (y[i] - x[i]) * t):02x}" for i in range(3))


def tint_ramp(kind: str, c: str) -> list[str]:
    """Same formula as tintRamp() in src/ui/map.ts (preview only)."""
    ink = "#0b0e14"
    d0, d1, l1, l2 = _mix(c, ink, 0.72), _mix(c, ink, 0.4), _mix(c, "#ffffff", 0.25), _mix(c, "#ffffff", 0.5)
    if kind == "flag":
        return [d0, d1, c, l1]
    if kind == "company":
        return [d0, d1, _mix(c, ink, 0.15), c, l2]
    return [d0, d1, c, l1, l2]


def scene(spr: dict[str, Iso]) -> Image.Image:
    N = 10
    W, H = N * 64 + 64, N * 32 + 200
    ox, oy = W // 2, 170
    img = Image.new("RGBA", (W, H), rgba(BG))
    ground: dict[tuple[int, int], str] = {}
    for ty in range(N):
        for tx in range(N):
            g = "g_grass"
            if ty <= 1:
                g = "g_plaza"
            if ty == 4:
                g = "g_road_x"
            if tx == 5:
                g = "g_road_y" if ty != 4 else "g_road_cross"
            if ty == 9 and tx >= 6:
                g = "g_water"
            ground[(tx, ty)] = g
    ground[(5, 9)] = "g_quay"
    ground[(4, 8)] = "g_lot"
    for (tx, ty), g in ground.items():
        sx, sy = ox + (tx - ty) * 32, oy + (tx + ty) * 16
        img.alpha_composite(spr[g].im, (sx - 32, sy))
    objs = {
        (0, 0): "o_low", (2, 0): "d_tree", (3, 0): "d_lamp", (7, 0): "o_tower", (8, 0): "o_tower", (9, 0): "o_glass",
        (4, 1): "prime_building", (6, 1): "o_glass", (8, 1): "d_bench", (9, 1): "o_tower", (1, 1): "d_tree",
        (0, 2): "h_row", (1, 2): "h_walkup", (2, 2): "h_loft", (3, 2): "h_duplex", (4, 2): "d_tree",
        (6, 2): "h_walkup", (7, 2): "h_row", (8, 2): "h_duplex", (9, 2): "h_loft",
        (0, 3): "r_cafe", (1, 3): "r_records", (2, 3): "r_company", (3, 3): "r_bakery", (4, 3): "r_books",
        (6, 3): "r_diner", (7, 3): "r_grocer", (8, 3): "r_boutique", (9, 3): "r_generic",
        (0, 5): "r_vacant", (1, 5): "h_duplex", (2, 5): "h_row", (3, 5): "d_lamp", (4, 5): "h_walkup",
        (6, 5): "r_company", (7, 5): "d_tree",
        (0, 7): "s_brickyard", (2, 7): "s_steel", (6, 7): "s_coffee", (8, 5): "s_market",
        (3, 9): "d_tree",
    }
    overlays = {(0, 5): "ov_tolet", (2, 5): "ov_boarded"}
    # owners, tinted the way the renderer does it (teal = you, crimson = Ashcombe)
    owners = {(4, 1): "#d64b5a", (1, 2): "#d64b5a", (2, 3): "#d64b5a", (6, 7): "#d64b5a", (8, 2): "#d64b5a",
              (3, 2): "#2bb39a", (0, 3): "#2bb39a", (7, 3): "#2bb39a", (2, 7): "#2bb39a", (6, 5): "#2bb39a"}

    def front(k):
        n = spr[objs[k]].w // 64
        return (k[0] + n - 1) + (k[1] + n - 1), k[0]
    for k in sorted(objs, key=front):
        s = spr[objs[k]]
        if k in owners:
            kinds = ["roof", "flag"] if objs[k] == "prime_building" else ["roof"]
            for kd in kinds:
                src = {"roof": ROOF, "flag": FLAG}[kd]
                s = swap(s, dict(zip(src, tint_ramp(kd, owners[k]))))
        if objs[k] == "r_company":
            s = swap(s, dict(zip(CRIMSON, tint_ramp("company", "#d64b5a" if k != (6, 5) else "#8a6cf0"))))
        n = s.w // 64
        tx, ty = k
        cx = ox + (tx - ty) * 32
        bottom = oy + (tx + ty) * 16 + 32 * n
        img.alpha_composite(s.im, (cx - s.w // 2, bottom - s.h))
        if k in overlays:
            o = spr[overlays[k]]
            img.alpha_composite(o.im, (cx - 32, bottom - o.h))
    return img


def scene2(spr) -> Image.Image:
    """Traffic, walkers, the six industrial parcels and the four new wholesalers."""
    NX, NY = 12, 8
    W, H = (NX + NY) * 32 + 64, (NX + NY) * 16 + 200
    ox, oy = NY * 32 + 32, 170
    img = Image.new("RGBA", (W, H), rgba(BG))

    def scr(gu, gv):  # world units (32 per tile) -> screen
        return ox + gu - gv, oy + (gu + gv) / 2

    ground: dict[tuple[int, int], str] = {}
    for ty in range(NY):
        for tx in range(NX):
            g = "g_yard" if ty <= 1 else "g_grass"
            if ty == 2 or ty == 5:
                g = "g_road_x"
            if tx == 8:
                g = "g_road_cross" if ty in (2, 5) else "g_road_y"
            if ty in (3, 4) and tx < 8:
                g = "g_yard"
            if ty >= 6 and tx > 8:
                g = "g_lot" if (tx + ty) % 3 == 0 else "g_grass"
            ground[(tx, ty)] = g
    for (tx, ty), g in ground.items():
        x, y = scr(tx * 32, ty * 32)
        img.alpha_composite(spr[g].im, (int(x) - 32, int(y)))
    items = []  # (depth, image, x, y)

    def tile_obj(name, tx, ty, paint=None):
        s = spr[name]
        n = s.w // 64
        if paint:
            s = swap(s, dict(zip(ROOF, tint_ramp("roof", paint))))
        x, y = scr(tx * 32, ty * 32)
        items.append(((tx + n) * 32 + (ty + n) * 32, s.im, int(x) - s.w // 2, int(y) + 32 * n - s.h))

    def free_obj(name, gu, gv, ramp=None, col=None, z=0, depth=None):
        s = spr[name]
        if ramp is not None:
            s = swap(s, dict(zip(ramp, tint_ramp("roof", col))))
        ax, ay = ANCHOR[name]
        x, y = scr(gu, gv)
        items.append((depth or gu + gv + 1, s.im, int(x) - ax, int(y) - z - ay))

    for (k, tx) in zip(("s_paper", "s_clothing", "s_bread", "s_furniture"), (0, 2, 4, 6)):
        tile_obj(k, tx, 0, "#2bb39a" if k == "s_bread" else None)
    tile_obj("s_brickyard", 9, 0)
    for k, name in enumerate(INDUSTRY):
        tile_obj(name, k + 1, 3, "#d64b5a" if name == "i_garment" else None)
    tile_obj("o_low", 10, 3)
    tile_obj("h_walkup", 9, 4, "#2bb39a")
    tile_obj("r_cafe", 10, 4)
    tile_obj("i_workshop", 0, 4)
    tile_obj("r_generic", 9, 6)
    tile_obj("d_tree", 0, 3)
    tile_obj("d_tree", 7, 6)
    # overlays on two parcels, a flag on an owned roof
    for (name, tx) in (("ov_picket", 4), ("ov_scaffold", 1)):
        o = spr[name]
        x, y = scr(tx * 32, 3 * 32)
        items.append(((tx + 1) * 32 + 4 * 32 + 0.5, o.im, int(x) - 32, int(y) + 32 - o.h))
    free_obj("ov_flag", 9 * 32 + 12, 4 * 32 + 12, z=40, depth=(10 + 5) * 32 + 0.5)  # on h_walkup's roof
    # traffic on the two x-roads (lanes at v = 10.5 and 21.5) and the y-road (u = 10.5 / 21.5)
    paints = ["#c84a3a", "#2bb39a", "#e3b341", "#8a6cf0", "#e8e4dc", "#3a6fd0", "#5c4a3a", "#d06aa0"]
    cars = [("v_car_se", 1 * 32 + 6, 2 * 32 + 21.5), ("v_van_se", 4 * 32 + 2, 2 * 32 + 21.5),
            ("v_bus_nw", 6 * 32 + 4, 2 * 32 + 10.5), ("v_car_nw", 2 * 32 + 10, 2 * 32 + 10.5),
            ("v_truck_nw", 10 * 32 + 8, 2 * 32 + 10.5), ("v_car_se", 9 * 32 + 20, 2 * 32 + 21.5),
            ("v_truck_se", 2 * 32 + 4, 5 * 32 + 21.5), ("v_car_nw", 6 * 32 + 6, 5 * 32 + 10.5),
            ("v_bus_se", 10 * 32 + 2, 5 * 32 + 21.5), ("v_van_nw", 0 * 32 + 20, 5 * 32 + 10.5),
            ("v_car_sw", 8 * 32 + 10.5, 0 * 32 + 20), ("v_truck_sw", 8 * 32 + 10.5, 3 * 32 + 26),
            ("v_van_ne", 8 * 32 + 21.5, 4 * 32 + 6), ("v_car_ne", 8 * 32 + 21.5, 6 * 32 + 20),
            ("v_bus_ne", 8 * 32 + 21.5, 1 * 32 + 6), ("v_car_sw", 8 * 32 + 10.5, 7 * 32 + 6)]
    for k, (name, gu, gv) in enumerate(cars):
        free_obj(name, gu, gv, None if "bus" in name else PAINT, paints[k % len(paints)])
    shirts = ["#d64b5a", "#3fb0a5", "#e3b341", "#6a63b8", "#79b872", "#e8e4dc", "#f08a3a"]
    walkers = [("p_walk_se_0", 1 * 32 + 3, 2 * 32 + 29), ("p_walk_se_1", 3 * 32 + 14, 2 * 32 + 29),
               ("p_walk_nw_0", 5 * 32 + 8, 2 * 32 + 30), ("p_walk_sw_1", 8 * 32 + 29, 3 * 32 + 8),
               ("p_walk_ne_0", 8 * 32 + 2, 4 * 32 + 12), ("p_walk_nw_1", 6 * 32 + 20, 5 * 32 + 2),
               ("p_walk_se_0", 2 * 32 + 26, 5 * 32 + 3), ("p_walk_sw_0", 8 * 32 + 30, 6 * 32 + 22)]
    for k, (name, gu, gv) in enumerate(walkers):
        free_obj(name, gu, gv, SHIRT, shirts[k % len(shirts)])
    for _, im, x, y in sorted(items, key=lambda it: it[0]):
        img.alpha_composite(im, (x, y))
    return img


def preview_sheet(spr: dict[str, Iso]) -> Image.Image:
    keys = list(spr)
    cols = 8
    cell_w, cell_h = 136, 190
    rows = (len(keys) + cols - 1) // cols
    img = Image.new("RGBA", (cols * cell_w, rows * cell_h), rgba(BG))
    for i, k in enumerate(keys):
        s = spr[k]
        x = (i % cols) * cell_w + (cell_w - s.w) // 2
        y = (i // cols) * cell_h + cell_h - 6 - s.h
        img.alpha_composite(s.im, (x, max(0, y)))
    return img


def main() -> None:
    spr = build()
    sheet, rects = pack(spr)
    os.makedirs(os.path.dirname(OUT_PNG), exist_ok=True)
    sheet.save(OUT_PNG, optimize=True)
    write_ts(rects, sheet)
    print(f"{len(spr)} sprites -> {OUT_PNG} ({sheet.width}x{sheet.height})")
    if "--preview" in sys.argv:
        d = sys.argv[sys.argv.index("--preview") + 1]
        os.makedirs(d, exist_ok=True)
        p = preview_sheet(spr)
        p.resize((p.width * 2, p.height * 2), Image.NEAREST).save(os.path.join(d, "iso-sheet.png"))
        sc = scene(spr)
        sc.save(os.path.join(d, "iso-scene-1x.png"))
        sc.resize((sc.width * 2, sc.height * 2), Image.NEAREST).save(os.path.join(d, "iso-scene.png"))
        sc2 = scene2(spr)
        sc2.save(os.path.join(d, "iso-scene2-1x.png"))
        sc2.resize((sc2.width * 2, sc2.height * 2), Image.NEAREST).save(os.path.join(d, "iso-scene2.png"))
        print("previews ->", d)


if __name__ == "__main__":
    main()
