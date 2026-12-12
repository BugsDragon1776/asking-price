// Isometric city map with pan and pinch-zoom.
//
// The whole city is painted at native pixel scale into an offscreen canvas
// whenever the world changes (rebuild). Panning and zooming only blit that
// canvas with nearest-neighbour scaling (present), so it stays smooth on a
// phone. Text (price tags, labels) is drawn in screen space so it stays crisp.

import { B, LOCALS, YOU, ask, layout, parcelTile, rentBurden, type CityLayout, type Good, type Parcel, type Site, type World } from "../sim";
import { anchor, onArtReady, size, source, sprite, topPoint, type Source, type SwapKind } from "./isoart";
import { FACING, Traffic, type Trip, type VehicleKind } from "./traffic";

export type Overlay = "owner" | "mine" | "comps" | "squeeze";

export interface MapView {
  draw(w: World, selected: number | null, overlay: Overlay, good?: Good | null): void;
  resize(): void;
  focusTile(tx: number, ty: number, zoom?: number): void;
  /** Delivery vehicles shuttling between two points; replaces any previous set. */
  trips(list: Trip[]): void;
  /** Street life runs at this multiple of normal speed; 0 freezes it (game paused). */
  setPace(pace: number): void;
}

/** A recorded sprite blit: native-pixel destination and a depth key (tile centre sum). */
interface Item {
  src: Source;
  x: number;
  y: number;
  d: number;
  /** Faded (the "Mine" overlay greys out everyone else's buildings). */
  a?: number;
}

const TW = 64;
const TH = 32;
const TOP = 150; // headroom for tall buildings on the back row

const C = {
  bg: "#0d1118",
  grass: ["#243328", "#273a2c", "#22302a"],
  plaza: ["#3a3f4c", "#353a46"],
  road: "#2a2e38",
  roadEdge: "#3b404c",
  roadLine: "#c9a64a",
  water: ["#16304b", "#1a3856"],
  quay: "#4b505c",
  parcel: "#232a37",
  lit: "#f3c76a",
  litDim: "#b98d45",
  dark: "#202634",
  locals: "#4c566b",
  you: "#2bb39a",
};

function hash(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

const SHOP_COLORS: [RegExp, string][] = [
  [/caf|coffee|tea|roast/i, "#7a4b2e"],
  [/bak/i, "#c98b4a"],
  [/record|tattoo/i, "#6b4aa0"],
  [/book/i, "#2f6b4e"],
  [/grocer|deli|market|provision|taqueria|diner|ramen|wine|bar/i, "#3f7a3a"],
  [/vintage|boutique|concept|cloth|outfit|hat/i, "#a04a6b"],
];

export function createMap(
  canvas: HTMLCanvasElement,
  onPick: (id: number) => void,
  getWorld: () => World,
  onPickSite: (id: number) => void = () => {},
): MapView {
  const ctx = canvas.getContext("2d")!;
  const nat = document.createElement("canvas");
  const n = nat.getContext("2d")!;
  let L: CityLayout | null = null;
  let layoutKey = "";
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let cssW = 1;
  let cssH = 1;
  let dpr = 1;
  let fitted = false;
  /** The player has panned or zoomed; stop auto-framing. */
  let touched = false;
  let worldKey = "";
  let sel: number | null = null;
  let good: Good | null = null;
  let overlay: Overlay = "owner";
  /** Screen-space hit boxes, in native coords: [x0, y0, x1, y1, kind, id]. */
  let hits: [number, number, number, number, "p" | "s", number][] = [];
  /** Building height per parcel id, for selection outlines and tags. */
  const heights = new Map<number, number>();
  /** Buildings, sites, trees: replayed every frame so moving things tuck behind them. */
  let list: Item[] = [];
  let fade = 1;
  let curOverlay: Overlay = "owner";
  let curDepth = 0;
  let traffic: Traffic | null = null;
  let pendingTrips: Trip[] = [];
  /** Supply-house chimneys (native px) that puff smoke. */
  let chimneys: { x: number; y: number; k: number }[] = [];
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const originX = () => (L ? L.H * (TW / 2) : 0);
  const iso = (tx: number, ty: number) => ({ x: originX() + (tx - ty) * (TW / 2), y: TOP + (tx + ty) * (TH / 2) });

  // ------------------------------------------------------------ painting

  function diamond(x: number, y: number, w2: number, h2: number, fill: string): void {
    n.fillStyle = fill;
    n.beginPath();
    n.moveTo(x, y);
    n.lineTo(x + w2, y + h2);
    n.lineTo(x, y + 2 * h2);
    n.lineTo(x - w2, y + h2);
    n.closePath();
    n.fill();
  }

  function ground(tx: number, ty: number, g: string): void {
    const { x, y } = iso(tx, ty);
    const k = hash(tx * 131 + ty * 7);
    const art = g === "parcel" ? "g_plaza" : `g_${g}`;
    if (sprite(n, art, x - TW / 2, y)) return;
    switch (g) {
      case "grass":
        diamond(x, y, TW / 2, TH / 2, C.grass[Math.floor(k * 3)]!);
        if (k > 0.6) {
          n.fillStyle = "#2f4634";
          n.fillRect(x - 8 + Math.floor(k * 16), y + 10 + Math.floor(k * 8), 2, 1);
        }
        break;
      case "plaza":
        diamond(x, y, TW / 2, TH / 2, C.plaza[(tx + ty) & 1]!);
        break;
      case "water": {
        diamond(x, y, TW / 2, TH / 2, C.water[Math.floor(k * 2)]!);
        n.fillStyle = "#2a5478";
        n.fillRect(x - 10 + Math.floor(k * 14), y + 12 + Math.floor(k * 6), 6, 1);
        break;
      }
      case "quay":
        diamond(x, y, TW / 2, TH / 2, C.quay);
        n.fillStyle = "#2b2f38";
        n.fillRect(x + 6, y + 10, 3, 3);
        break;
      case "road_x":
      case "road_y":
      case "road_cross": {
        diamond(x, y, TW / 2, TH / 2, C.roadEdge);
        diamond(x, y + 3, TW / 2 - 6, TH / 2 - 3, C.road);
        if (g !== "road_cross") {
          n.fillStyle = C.roadLine;
          // Dashes along the road's direction.
          const dir = g === "road_x" ? 1 : -1;
          for (const t of [-0.25, 0.25]) n.fillRect(Math.round(x + dir * t * TW * 0.5) - 2, Math.round(y + TH / 2 + t * TH * 0.5), 4, 1);
        } else {
          n.fillStyle = "#e8e2d0";
          for (let i = -2; i <= 2; i++) n.fillRect(x + i * 4 - 1, y + TH / 2 - 1, 2, 2);
        }
        break;
      }
      default:
        diamond(x, y, TW / 2, TH / 2, C.parcel);
    }
  }

  /** An extruded box on a footprint whose bottom vertex is at (cx, by). */
  function box(cx: number, by: number, hw: number, hh: number, height: number, wall: string, roof: string): { L: [number, number]; B: [number, number]; R: [number, number] } {
    const Lp: [number, number] = [cx - hw, by - hh];
    const Bp: [number, number] = [cx, by];
    const Rp: [number, number] = [cx + hw, by - hh];
    const Tp: [number, number] = [cx, by - 2 * hh];
    n.fillStyle = shade(wall, 1.0);
    n.beginPath();
    n.moveTo(Lp[0], Lp[1]);
    n.lineTo(Bp[0], Bp[1]);
    n.lineTo(Bp[0], Bp[1] - height);
    n.lineTo(Lp[0], Lp[1] - height);
    n.fill();
    n.fillStyle = shade(wall, 0.68);
    n.beginPath();
    n.moveTo(Bp[0], Bp[1]);
    n.lineTo(Rp[0], Rp[1]);
    n.lineTo(Rp[0], Rp[1] - height);
    n.lineTo(Bp[0], Bp[1] - height);
    n.fill();
    n.fillStyle = roof;
    n.beginPath();
    n.moveTo(Lp[0], Lp[1] - height);
    n.lineTo(Bp[0], Bp[1] - height);
    n.lineTo(Rp[0], Rp[1] - height);
    n.lineTo(Tp[0], Tp[1] - height);
    n.fill();
    // Rim light on the front edge.
    n.fillStyle = shade(wall, 1.25);
    n.fillRect(Bp[0], Bp[1] - height, 1, height);
    return { L: Lp, B: Bp, R: Rp };
  }

  function windows(a: [number, number], b: [number, number], height: number, floor: number, seed: number, litP: number, from = 0): void {
    const cols = 3;
    for (let f = from; (f + 1) * floor <= height - 3; f++) {
      for (let c = 0; c < cols; c++) {
        const u = (c + 0.5) / cols;
        const x = Math.round(a[0] + u * (b[0] - a[0])) - 1;
        const y = Math.round(a[1] + u * (b[1] - a[1])) - f * floor - floor + 2;
        const r = hash(seed * 97 + f * 13 + c);
        n.fillStyle = r < litP ? (r < litP * 0.5 ? C.lit : C.litDim) : C.dark;
        n.fillRect(x, y, 3, 4);
      }
    }
  }

  /** Record a sprite at native (x, y) at the current depth. False if the art isn't available. */
  function put(name: string, x: number, y: number, swaps: [SwapKind, string][] = []): boolean {
    const src = source(name, swaps);
    if (!src) return false;
    list.push({ src, x: Math.round(x), y: Math.round(y), d: curDepth, a: fade < 1 ? fade : undefined });
    return true;
  }

  function ownerColor(w: World, owner: string): string {
    if (owner === LOCALS) return C.locals;
    return w.companies[owner]?.color ?? C.locals;
  }

  const HOUSES = ["h_row", "h_walkup", "h_loft", "h_duplex"];
  const OFFICES = ["o_low", "o_glass", "o_low"];
  const SHOPS: [RegExp, string][] = [
    [/caf|coffee|tea|roast/i, "r_cafe"],
    [/record|tattoo|podcast/i, "r_records"],
    [/bak/i, "r_bakery"],
    [/book|bike/i, "r_books"],
    [/vintage|boutique|concept|cloth|outfit|hat|groom|phone/i, "r_boutique"],
    [/grocer|deli|market|provision|laundr/i, "r_grocer"],
    [/diner|taqueria|ramen|wine|bar\b|kitchen/i, "r_diner"],
  ];

  const WORKS_ART: Record<string, string> = {
    papermill: "i_papermill", garment: "i_garment", bakery: "i_bakery", furniture: "i_furniture",
    cafe: "r_cafe", bakeshop: "r_bakery", boutique: "r_boutique", grocer: "r_grocer", diner: "r_diner", furnishop: "r_generic",
  };

  function artName(w: World, p: Parcel, k: number): { name: string; swaps: [SwapKind, string][] } {
    const own: [SwapKind, string][] = p.owner !== LOCALS ? [["roof", ownerColor(w, p.owner)]] : [];
    if (p.works && WORKS_ART[p.works.kind] && size(WORKS_ART[p.works.kind]!)) return { name: WORKS_ART[p.works.kind]!, swaps: own };
    if (p.use === "industry") return { name: p.tenant ? "i_workshop" : "i_shed", swaps: own };
    if (p.prime) return { name: "prime_building", swaps: p.owner !== LOCALS ? [...own, ["flag", ownerColor(w, p.owner)]] : [] };
    if (p.use === "office") return { name: OFFICES[Math.floor(k * OFFICES.length)]!, swaps: own };
    if (p.use === "housing") return { name: HOUSES[Math.floor(k * HOUSES.length)]!, swaps: own };
    const t = p.tenant;
    if (!t) return { name: "r_vacant", swaps: own };
    if (t.op !== LOCALS) {
      const col = t.op === YOU ? C.you : w.companies[t.op]?.color ?? C.locals;
      return { name: "r_company", swaps: [...own, ["company", col]] };
    }
    for (const [re, nm] of SHOPS) if (re.test(t.name)) return { name: nm, swaps: own };
    return { name: "r_generic", swaps: own };
  }

  /** Paint a parcel from the sprite sheet. False if the art isn't loaded. */
  function artParcel(w: World, p: Parcel, x: number, y: number, k: number): boolean {
    const { name, swaps } = artName(w, p, k);
    const sz = size(name);
    if (!sz) return false;
    const bottom = y + TH;
    if (p.owner !== LOCALS) {
      // Owner's colour as a thin rim on the plot.
      n.strokeStyle = ownerColor(w, p.owner);
      n.lineWidth = 1;
      n.beginPath();
      n.moveTo(x, y + 1.5);
      n.lineTo(x + TW / 2 - 2.5, y + TH / 2);
      n.lineTo(x, y + TH - 1.5);
      n.lineTo(x - TW / 2 + 2.5, y + TH / 2);
      n.closePath();
      n.stroke();
    }
    fade = curOverlay === "mine" && p.owner !== YOU && p.tenant?.op !== YOU ? 0.35 : 1;
    put(name, x - TW / 2, bottom - sz[1], swaps);
    const building = p.build && p.build.until > w.month;
    if (building) {
      const sz2 = size("ov_scaffold");
      if (sz2) put("ov_scaffold", x - TW / 2, bottom - sz2[1]);
    }
    if (p.works && p.works.strikeUntil > w.month) {
      const pz = size("ov_picket");
      if (pz) put("ov_picket", x - TW / 2, bottom - pz[1]);
    }
    if (p.owner === YOU) {
      // A teal pennant on every roof you own.
      const fz = size("ov_flag");
      const an = anchor("ov_flag");
      if (fz) put("ov_flag", x + 4 - (an?.[0] ?? 1), bottom - sz[1] + 8 - (an?.[1] ?? 15), [["flag", C.you]]);
    }
    fade = 1;
    if (!building && !p.tenant && p.use !== "retail" && p.use !== "industry") {
      const oz = size("ov_tolet");
      if (oz) put("ov_tolet", x - TW / 2, bottom - oz[1]);
    }
    if (p.boardedUntil > w.month && !building) {
      const bz = size("ov_boarded");
      if (bz) put("ov_boarded", x - TW / 2, bottom - bz[1]);
    }
    hits.push([x - 30, bottom - sz[1], x + 30, bottom, "p", p.id]);
    heights.set(p.id, Math.max(12, sz[1] - TH - 4));
    return true;
  }

  function parcelBuilding(w: World, p: Parcel): void {
    const t = parcelTile(w, p);
    const { x, y } = iso(t.tx, t.ty);
    const by = y + TH - 3;
    const k = hash(p.id * 31 + 5);
    const roof = ownerColor(w, p.owner);
    const vacant = !p.tenant;
    const litP = vacant ? 0 : 0.55;
    if (artParcel(w, p, x, y, k)) return;
    // Ground plate: owner's colour edge.
    if (p.owner !== LOCALS) {
      diamond(x, y + 1, TW / 2 - 1, TH / 2 - 1, shade(roof, 0.55));
      diamond(x, y + 3, TW / 2 - 5, TH / 2 - 3, C.parcel);
    }
    let h: number;
    let wall: string;
    let floor = 9;
    if (p.prime) {
      h = 58;
      wall = "#cfc4a8";
      const f = box(x, by, 26, 13, h, wall, shade(roof, 0.9));
      windows(f.L, f.B, h, 11, p.id, 0.7);
      windows(f.B, f.R, h, 11, p.id + 1, 0.6);
      // Portico columns.
      n.fillStyle = "#e9e1cc";
      for (let i = 0; i < 5; i++) n.fillRect(Math.round(f.L[0] + 4 + i * 4.6), Math.round(f.L[1] + i * 2.3) - 14, 2, 12);
      // Clock tower.
      const t2 = box(x, by - 13, 7, 4, h + 30, "#d8ccb0", shade(roof, 1.1));
      n.fillStyle = "#f1e6c6";
      n.fillRect(t2.B[0] - 4, t2.B[1] - h - 22, 5, 5);
      n.fillStyle = "#3a3020";
      n.fillRect(t2.B[0] - 2, t2.B[1] - h - 21, 1, 3);
      n.fillStyle = roof;
      n.fillRect(t2.B[0], t2.B[1] - h - 44, 1, 8);
      n.fillRect(t2.B[0] + 1, t2.B[1] - h - 44, 5, 3);
      hits.push([x - 28, by - h - 46, x + 28, by + 2, "p", p.id]);
      heights.set(p.id, h + 30);
      return;
    }
    if (p.use === "office") {
      h = 34 + Math.floor(k * 30);
      wall = k > 0.5 ? "#4f6f8f" : "#8a8278";
      floor = 8;
    } else if (p.use === "retail") {
      h = 22 + Math.floor(k * 10);
      wall = k > 0.6 ? "#b9a98a" : k > 0.3 ? "#8f4f3c" : "#6f7a8c";
    } else {
      h = 18 + Math.floor(k * 12);
      wall = k > 0.66 ? "#8a4b3a" : k > 0.33 ? "#6a7488" : "#9a7b5a";
    }
    const f = box(x, by, 26, 13, h, wall, shade(roof, p.owner === LOCALS ? 0.9 : 1));
    windows(f.L, f.B, h, floor, p.id, litP, p.use === "retail" ? 1 : 0);
    windows(f.B, f.R, h, floor, p.id + 7, litP * 0.8, p.use === "retail" ? 1 : 0);
    // Roof detail: a vent or water tank.
    n.fillStyle = shade(roof, 0.7);
    n.fillRect(x - 3 + Math.floor(k * 8), by - h - 16, 4, 3);
    if (p.use === "retail") {
      // Shopfront glass and awning on the street-facing (left) wall.
      const op = p.tenant && p.tenant.op !== LOCALS ? w.companies[p.tenant.op] : undefined;
      let aw = "#4a5266";
      if (op) aw = op.color;
      else if (p.tenant) for (const [re, col] of SHOP_COLORS) if (re.test(p.tenant.name)) aw = col;
      for (let i = 0; i < 13; i++) {
        const u = i / 13;
        const sx = Math.round(f.L[0] + u * (f.B[0] - f.L[0]));
        const sy = Math.round(f.L[1] + u * (f.B[1] - f.L[1]));
        n.fillStyle = vacant ? "#1b2029" : i % 3 === 1 ? C.litDim : "#2c3444";
        n.fillRect(sx, sy - 7, 2, 6);
        n.fillStyle = op && i % 2 ? "#f1e6c6" : aw;
        n.fillRect(sx, sy - 10, 2, 3);
      }
      if (op) {
        n.fillStyle = "#e3b341";
        n.fillRect(Math.round((f.L[0] + f.B[0]) / 2) - 1, Math.round((f.L[1] + f.B[1]) / 2) - 14, 3, 3);
      }
    } else if (p.use === "housing" && k > 0.5) {
      // A front step and a tree.
      n.fillStyle = "#2f4634";
      n.fillRect(f.L[0] + 2, f.L[1] - 6, 4, 6);
      n.fillStyle = "#3d5e42";
      n.fillRect(f.L[0] + 1, f.L[1] - 10, 6, 5);
    }
    if (vacant) {
      // TO LET board.
      n.fillStyle = "#e8e2d0";
      n.fillRect(x - 9, by - 14, 18, 7);
      n.fillStyle = "#b0303f";
      n.fillRect(x - 8, by - 13, 16, 5);
      n.fillStyle = "#f1e6c6";
      n.fillRect(x - 6, by - 11, 12, 1);
    }
    if (p.boardedUntil > w.month) {
      n.fillStyle = "#e3b341";
      for (let i = 0; i < 5; i++) n.fillRect(x - 12 + i * 5, by - 4, 3, 2);
      n.fillStyle = "#d9792b";
      n.fillRect(x + 12, by - 7, 3, 5);
    }
    hits.push([x - 27, by - h - 20, x + 27, by + 2, "p", p.id]);
    heights.set(p.id, h);
  }

  function siteBuilding(s: Site): void {
    // 2x2 footprint; bottom vertex is under tile (tx+1, ty+1).
    const { x, y } = iso(s.tx + 1, s.ty + 1);
    const by = y + TH - 2;
    const sz = size(s.sprite);
    if (sz && put(s.sprite, x - sz[0] / 2, y + TH - sz[1])) {
      hits.push([x - 60, y + TH - sz[1], x + 60, y + TH, "s", s.id]);
      if (SMOKY.has(s.sprite)) {
        const tp = topPoint(s.sprite);
        if (tp) chimneys.push({ x: Math.round(x - sz[0] / 2) + tp[0] + 1, y: Math.round(y + TH - sz[1]) + tp[1], k: hash(s.id * 7) });
      }
      return;
    }
    diamond(x, y - TH + 2, TW - 2, TH - 1, "#2c313c");
    const k = hash(s.id * 17 + 3);
    let wall = "#7a6a58";
    let roof = "#555d6e";
    let h = 20;
    switch (s.sprite) {
      case "s_brickyard":
        wall = "#8a4b3a";
        roof = "#5a3a30";
        break;
      case "s_glassworks":
        wall = "#6a7a8a";
        roof = "#3f4a58";
        h = 22;
        break;
      case "s_concrete":
        wall = "#9a9890";
        roof = "#6c6c68";
        break;
      case "s_steel":
        wall = "#5a6470";
        roof = "#3f4650";
        h = 24;
        break;
      case "s_linen":
        wall = "#a08a70";
        roof = "#6a5a4a";
        break;
      case "s_coffee":
        wall = "#6b4a32";
        roof = "#4a3424";
        break;
      case "s_flour":
        wall = "#b9a98a";
        roof = "#7a6a52";
        break;
      case "s_market":
        wall = "#6f7f5a";
        roof = "#4c5a3c";
        h = 16;
        break;
      case "s_fuel":
        wall = "#5a5a52";
        roof = "#3c3c36";
        h = 12;
        break;
      case "s_sawmill":
        wall = "#7a5a3a";
        roof = "#4c3a28";
        break;
    }
    const f = box(x - 10, by - 6, 40, 20, h, wall, roof);
    // Big doors and a few windows.
    n.fillStyle = "#1b2029";
    n.fillRect(Math.round((f.L[0] + f.B[0]) / 2) - 4, Math.round((f.L[1] + f.B[1]) / 2) - 10, 8, 10);
    windows(f.B, f.R, h, 9, s.id, 0.4);
    // Signature feature.
    n.fillStyle = shade(wall, 0.8);
    if (s.sprite === "s_brickyard" || s.sprite === "s_glassworks") {
      box(x + 24, by - 14, 5, 3, h + 26, "#6a5a50", "#3a3430");
      n.fillStyle = s.sprite === "s_glassworks" ? "#f08a3a" : "#e0b070";
      n.fillRect(x + 22, by - 22, 4, 3);
    } else if (s.sprite === "s_concrete" || s.sprite === "s_flour") {
      box(x + 24, by - 12, 7, 4, h + 22, s.sprite === "s_flour" ? "#d8ccb0" : "#b0aea6", "#8a8880");
    } else if (s.sprite === "s_fuel") {
      for (const [dx, dy] of [[14, -4], [30, -12]] as const) box(x + dx, by + dy, 9, 5, 16, "#c8c2b0", "#9a9484");
    } else if (s.sprite === "s_steel") {
      n.fillStyle = "#e3b341";
      n.fillRect(x + 14, by - 46, 2, 34);
      n.fillRect(x - 6, by - 46, 22, 2);
    } else if (s.sprite === "s_sawmill") {
      n.fillStyle = "#a07a4a";
      for (let i = 0; i < 4; i++) n.fillRect(x + 12 + i * 2, by - 10 - i * 3, 16, 3);
    } else if (s.sprite === "s_market" || s.sprite === "s_coffee") {
      n.fillStyle = s.sprite === "s_coffee" ? "#8a6a4a" : "#c98b4a";
      for (let i = 0; i < 5; i++) n.fillRect(x + 14 + (i % 3) * 5, by - 8 - Math.floor(i / 3) * 4, 4, 3);
    } else if (s.sprite === "s_linen") {
      n.fillStyle = "#e8e2d0";
      for (let i = 0; i < 4; i++) n.fillRect(x + 14 + i * 4, by - 10, 3, 6);
    }
    hits.push([x - 52, by - h - 50, x + 52, by + 2, "s", s.id]);
    void k;
  }

  function tower(tx: number, ty: number): void {
    const { x, y } = iso(tx, ty);
    const k = hash(tx * 53 + ty * 19);
    const tn = k > 0.55 ? "o_tower" : "o_glass";
    const tz = size(tn);
    if (tz && put(tn, x - TW / 2, y + TH - tz[1])) return;
    const h = 50 + Math.floor(k * 70);
    const f = box(x, y + TH - 3, 24, 12, h, k > 0.5 ? "#3f5a78" : "#6a6560", k > 0.5 ? "#2f4560" : "#4a4744");
    windows(f.L, f.B, h, 8, tx * 7 + ty, 0.5);
    windows(f.B, f.R, h, 8, tx * 5 + ty, 0.35);
  }

  function tree(tx: number, ty: number): void {
    const { x, y } = iso(tx, ty);
    const k = hash(tx * 11 + ty * 23);
    const dz = size("d_tree");
    if (dz && put("d_tree", x - TW / 2, y + TH - dz[1])) return;
    const ox = Math.round((k - 0.5) * 20);
    n.fillStyle = "#3a2c22";
    n.fillRect(x + ox, y + 12, 2, 6);
    n.fillStyle = k > 0.5 ? "#2f5a3a" : "#3d6a42";
    n.fillRect(x + ox - 5, y + 2, 12, 10);
    n.fillStyle = "#4a7a4e";
    n.fillRect(x + ox - 3, y + 2, 6, 3);
  }

  function rebuild(w: World): void {
    const key = `${w.w}x${w.h}`;
    if (key !== layoutKey) {
      L = layout(w);
      layoutKey = key;
      nat.width = (L.W + L.H) * (TW / 2);
      nat.height = TOP + (L.W + L.H) * (TH / 2) + 8;
    }
    const wk = `${key}:${w.seed}:${w.mode}`;
    if (wk !== worldKey) {
      worldKey = wk;
      fitted = false;
      touched = false;
    }
    const lay = L!;
    hits = [];
    list = [];
    chimneys = [];
    n.fillStyle = C.bg;
    n.fillRect(0, 0, nat.width, nat.height);
    // Ground pass.
    for (let ty = 0; ty < lay.H; ty++) for (let tx = 0; tx < lay.W; tx++) ground(tx, ty, lay.ground[ty * lay.W + tx]!);

    curOverlay = overlay;
    // Overlay tints on parcel ground.
    if (overlay === "mine") {
      for (const p of w.parcels) {
        if (p.owner !== YOU && p.tenant?.op !== YOU) continue;
        const t = parcelTile(w, p);
        const { x, y } = iso(t.tx, t.ty);
        diamond(x, y, TW / 2, TH / 2, p.owner === YOU ? "rgba(43,179,154,0.75)" : "rgba(43,179,154,0.35)");
      }
    } else if (overlay !== "owner") {
      for (const p of w.parcels) {
        const t = parcelTile(w, p);
        const { x, y } = iso(t.tx, t.ty);
        let col: string | null = null;
        if (overlay === "comps") {
          const c = Math.max(-1, Math.min(1, p.comp / 0.3));
          col = c > 0.03 ? `rgba(227,179,65,${0.25 + 0.6 * c})` : c < -0.03 ? `rgba(74,143,224,${0.25 - 0.6 * c})` : null;
        } else if (p.tenant) {
          const r = rentBurden(w, p) / B.afford[p.use];
          col = `rgba(214,75,90,${Math.max(0, Math.min(0.9, (r - 0.5) * 1.6))})`;
        }
        if (col) diamond(x, y, TW / 2, TH / 2, col);
      }
    }

    // Objects, back to front. Depth keys are tile-centre sums (tx + ty + 1 for a
    // 1x1 tile; a 2x2 site uses its front tile) so moving agents slot in between.
    type Job = [number, number, () => void];
    const items: Job[] = [];
    const site = new Set<number>();
    for (const s of w.sites ?? []) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) site.add((s.ty + dy) * lay.W + s.tx + dx);
    for (const p of w.parcels) {
      const t = parcelTile(w, p);
      items.push([t.tx + t.ty + 1, t.tx, () => parcelBuilding(w, p)]);
    }
    for (const s of w.sites ?? []) items.push([s.tx + s.ty + 3, s.tx + 1, () => siteBuilding(s)]);
    for (let ty = 0; ty < lay.H; ty++) {
      for (let tx = 0; tx < lay.W; tx++) {
        const i = ty * lay.W + tx;
        if (lay.ground[i] !== "grass" || site.has(i)) continue;
        const k = hash(tx * 131 + ty * 7 + 1);
        const north = ty < lay.dy0 - 3 && tx >= lay.dx0 - 2 && tx <= lay.dx1 + 1;
        if (north && k < 0.75) items.push([tx + ty + 1, tx, () => tower(tx, ty)]);
        else if (k < 0.18) items.push([tx + ty + 1, tx, () => tree(tx, ty)]);
      }
    }
    items.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const it of items) {
      curDepth = it[0] + it[1] * 1e-4;
      it[2]();
    }
    syncTraffic(w);
  }

  // ------------------------------------------------------------ ambience

  function syncTraffic(w: World): void {
    if (!L) return;
    const key = `${layoutKey}:${worldKey}`;
    if (!traffic || trafficKey !== key) {
      const shops = new Set<number>();
      for (const p of w.parcels) {
        if (p.use !== "retail") continue;
        const t = parcelTile(w, p);
        shops.add(t.ty * L.W + t.tx);
      }
      const lay = L;
      traffic = new Traffic(lay, (tx, ty) => shops.has(ty * lay.W + tx));
      trafficKey = key;
      if (pendingTrips.length) traffic.setTrips(pendingTrips);
    }
    const dem = Math.max(0.7, Math.min(1.15, w.demand || 1));
    const cars = Math.round(Math.min(60, traffic.roadTiles * 0.3) * dem);
    const walkers = Math.round(Math.min(30, 12 + w.parcels.filter((p) => p.use === "retail" && p.tenant).length) * dem);
    traffic.setDensity(cars, walkers);
    // Reduced motion: let the parked cars settle into place once.
    if (reduced) traffic.step(0);
    startLoop();
  }
  let trafficKey = "";

  /** Procedural stand-ins for vehicle and pedestrian sprites, cached. */
  const fallback = new Map<string, { src: Source; ax: number; ay: number }>();
  const VSIZE: Record<VehicleKind, [number, number, number]> = { car: [0.17, 0.09, 5], van: [0.2, 0.1, 8], truck: [0.28, 0.11, 9], bus: [0.36, 0.12, 10] };

  function vehicleArt(kind: VehicleKind, dir: number, color: string): { src: Source; ax: number; ay: number } | null {
    const name = `v_${kind}_${FACING[dir]}`;
    const real = source(name, [["paint", color]]);
    if (real) {
      const a = anchor(name) ?? [real.w / 2, real.h - 3];
      return { src: real, ax: a[0], ay: a[1] };
    }
    const key = `${kind}|${dir}|${color}`;
    const hit = fallback.get(key);
    if (hit) return hit;
    const [Lh, Wh, h] = VSIZE[kind];
    const alongX = dir < 2;
    const a = alongX ? Lh : Wh; // half extent along tile x
    const b = alongX ? Wh : Lh; // half extent along tile y
    const P = (u: number, v: number, z = 0): [number, number] => [(u - v) * 32, (u + v) * 16 - z];
    const cv = document.createElement("canvas");
    cv.width = 40;
    cv.height = 32;
    const g = cv.getContext("2d")!;
    g.translate(20, 24);
    const poly = (pts: [number, number][], fill: string) => {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(pts[0]![0], pts[0]![1]);
      for (const q of pts.slice(1)) g.lineTo(q[0], q[1]);
      g.closePath();
      g.fill();
    };
    poly([P(-a, b), P(a, b), P(a, b, h), P(-a, b, h)], shade(color, 1));
    poly([P(a, -b), P(a, b), P(a, b, h), P(a, -b, h)], shade(color, 0.68));
    poly([P(-a, -b, h), P(a, -b, h), P(a, b, h), P(-a, b, h)], shade(color, 1.18));
    if (kind === "car") poly([P(-a * 0.5, -b * 0.8, h), P(a * 0.4, -b * 0.8, h), P(a * 0.4, b * 0.8, h), P(-a * 0.5, b * 0.8, h)], "#1c2230");
    if (kind === "bus") {
      g.fillStyle = C.lit;
      for (let i = -2; i <= 2; i++) {
        const [px, py] = P(alongX ? (i * a) / 3 : -a, alongX ? b : (i * b) / 3, h - 3);
        g.fillRect(Math.round(px) - 1, Math.round(py), 2, 2);
      }
    }
    const out = { src: { img: cv, sx: 0, sy: 0, w: cv.width, h: cv.height }, ax: 20, ay: 24 };
    fallback.set(key, out);
    return out;
  }

  function walkerArt(dir: number, frame: number, color: string): { src: Source; ax: number; ay: number } | null {
    const name = `p_walk_${FACING[dir]}_${frame}`;
    const real = source(name, [["shirt", color]]);
    if (real) {
      const a = anchor(name) ?? [real.w / 2, real.h - 1];
      return { src: real, ax: a[0], ay: a[1] };
    }
    const key = `w|${frame}|${color}`;
    const hit = fallback.get(key);
    if (hit) return hit;
    const cv = document.createElement("canvas");
    cv.width = 5;
    cv.height = 10;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#1c2230";
    g.fillRect(1, 7, 1, 3 - frame);
    g.fillRect(3, 7, 1, 2 + frame);
    g.fillStyle = color;
    g.fillRect(1, 3, 3, 4);
    g.fillStyle = "#d8b090";
    g.fillRect(1, 0, 3, 3);
    const out = { src: { img: cv, sx: 0, sy: 0, w: 5, h: 10 }, ax: 2, ay: 9 };
    fallback.set(key, out);
    return out;
  }

  const SMOKY = new Set(["s_brickyard", "s_glassworks", "s_steel", "s_concrete", "i_papermill", "i_bakery"]);

  // ------------------------------------------------------------ present

  function clampPan(): void {
    const w = nat.width * zoom;
    const h = nat.height * zoom;
    const m = 80;
    panX = Math.min(m, Math.max(cssW - w - m, panX));
    panY = Math.min(m, Math.max(cssH - h - m, panY));
    if (w < cssW) panX = (cssW - w) / 2;
    if (h < cssH) panY = (cssH - h) / 2;
  }

  function fit(): void {
    if (!L) return;
    // Frame the district.
    const a = iso(L.dx0, L.dy1);
    const b = iso(L.dx1, L.dy0);
    const top = iso(L.dx0, L.dy0);
    const bot = iso(L.dx1, L.dy1);
    const wPx = b.x - a.x + TW;
    const hPx = bot.y - top.y + TH + 60;
    zoom = Math.max(0.3, Math.min(cssW / wPx, cssH / hPx) * 1.15);
    panX = cssW / 2 - ((a.x + b.x) / 2) * zoom;
    panY = cssH / 2 - ((top.y + bot.y) / 2 + TH / 2 - 20) * zoom;
    clampPan();
    fitted = true;
  }

  let raf = 0;
  function present(): void {
    raf = 0;
    const w = getWorld();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(nat, panX, panY, nat.width * zoom, nat.height * zoom);
    const S = (x: number, y: number) => [panX + x * zoom, panY + y * zoom] as const;
    scene(performance.now() / 1000);

    // Selection.
    if (sel !== null && w.parcels[sel]) {
      const t = parcelTile(w, w.parcels[sel]!);
      const { x, y } = iso(t.tx, t.ty);
      const hh = heights.get(sel) ?? 20;
      const by = y + TH - 3;
      const Lg = S(x - 26, by - 13);
      const Bg = S(x, by);
      const Rg = S(x + 26, by - 13);
      const Lt = S(x - 26, by - 13 - hh);
      const Bt = S(x, by - hh);
      const Rt = S(x + 26, by - 13 - hh);
      const Tt = S(x, by - 26 - hh);
      ctx.strokeStyle = "#e3b341";
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(Lt[0], Lt[1]);
      ctx.lineTo(Tt[0], Tt[1]);
      ctx.lineTo(Rt[0], Rt[1]);
      ctx.lineTo(Rg[0], Rg[1]);
      ctx.lineTo(Bg[0], Bg[1]);
      ctx.lineTo(Lg[0], Lg[1]);
      ctx.closePath();
      ctx.moveTo(Lt[0], Lt[1]);
      ctx.lineTo(Bt[0], Bt[1]);
      ctx.lineTo(Rt[0], Rt[1]);
      ctx.moveTo(Bt[0], Bt[1]);
      ctx.lineTo(Bg[0], Bg[1]);
      ctx.stroke();
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const tag = (text: string, sx: number, sy: number, bg: string, fg = "#1a1405") => {
      ctx.font = "700 11px system-ui, sans-serif";
      const tw = ctx.measureText(text).width + 10;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(sx - tw / 2, sy - 9, tw, 18, 5);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.fillText(text, sx, sy + 0.5);
    };
    const short = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : `$${Math.round(v / 1000)}k`);

    // Parcel markers.
    for (const p of w.parcels) {
      const t = parcelTile(w, p);
      const { x, y } = iso(t.tx, t.ty);
      const [sx, sy] = S(x, y + TH / 2 - (heights.get(p.id) ?? 20) - 4);
      if (sx < -40 || sy < -40 || sx > cssW + 40 || sy > cssH + 40) continue;
      if (p.ask !== null && zoom > 0.45) tag(p.owner === YOU ? "LISTED" : short(p.ask), sx, sy, "#e3b341");
      if (p.frozenUntil > w.month) tag("⚖", sx + 22, sy + 10, "#b0303f", "#fff");
      if (w.offers.some((o) => o.parcel === p.id && o.by === YOU)) {
        ctx.fillStyle = C.you;
        ctx.beginPath();
        ctx.arc(sx - 22, sy + 10, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (w.decisions.some((d) => d.parcel === p.id)) tag("!", sx, sy - 20, "#d64b5a", "#fff");
    }

    // Supply houses: names when zoomed in; prices when a material is open.
    for (const s of w.sites ?? []) {
      const { x, y } = iso(s.tx + 1, s.ty + 1);
      const [sx, sy] = S(x, y - 30);
      if (sx < -80 || sy < -40 || sx > cssW + 80 || sy > cssH + 40) continue;
      const sg = good ? s.goods[good] : undefined;
      if (good && sg) {
        tag(`$${Math.round(ask(w, s, good))}`, sx, sy, "#2bb39a", "#06140f");
      } else if (!good && zoom > 1.1) {
        ctx.font = "600 10px system-ui, sans-serif";
        ctx.fillStyle = "rgba(10,13,18,0.75)";
        const tw = ctx.measureText(s.name).width + 8;
        ctx.fillRect(sx - tw / 2, sy - 7, tw, 14);
        ctx.fillStyle = "#cfd6e4";
        ctx.fillText(s.name, sx, sy);
      }
    }
  }

  /** Same key as a building on the agent's tile; ties go before buildings further right (larger tx). */
  function agentDepth(x: number, y: number): number {
    const tx = Math.floor(x);
    return tx + Math.floor(y) + 1 + tx * 1e-4 + 5e-5;
  }

  /** Shimmer, then buildings and moving agents merged back to front, then smoke. */
  function scene(now: number): void {
    const vx0 = -panX / zoom;
    const vy0 = -panY / zoom;
    const vx1 = vx0 + cssW / zoom;
    const vy1 = vy0 + cssH / zoom;
    const blit = (s: Source, x: number, y: number) => {
      if (x > vx1 || y > vy1 || x + s.w < vx0 || y + s.h < vy0) return;
      ctx.drawImage(s.img, s.sx, s.sy, s.w, s.h, panX + x * zoom, panY + y * zoom, s.w * zoom, s.h * zoom);
    };

    // Water shimmer: a few slow-sliding glints.
    if (L && !reduced) {
      ctx.fillStyle = "rgba(150,195,235,0.28)";
      for (let ty = 0; ty < L.H; ty++) {
        for (let tx = L.W - 2; tx < L.W; tx++) {
          const { x, y } = iso(tx, ty);
          if (x + 32 < vx0 || x - 32 > vx1 || y + 32 < vy0 || y > vy1) continue;
          const k = hash(tx * 37 + ty * 101);
          const ph = (now * 0.12 + k) % 1;
          const gx = x - 12 + ph * 20;
          const gy = y + 10 + k * 10 - ph * 4;
          const a = Math.sin(ph * Math.PI);
          ctx.globalAlpha = a;
          ctx.fillRect(panX + gx * zoom, panY + gy * zoom, 6 * zoom, Math.max(1, zoom * 0.8));
        }
      }
      ctx.globalAlpha = 1;
    }

    // Agents with their native position and depth.
    type Ag = { d: number; art: { src: Source; ax: number; ay: number }; x: number; y: number };
    const ags: Ag[] = [];
    if (traffic) {
      for (const v of traffic.vehicles) {
        const art = vehicleArt(v.kind, v.dir, v.color);
        if (!art) continue;
        const p = iso(v.x, v.y);
        ags.push({ d: agentDepth(v.x, v.y), art, x: p.x, y: p.y });
      }
      for (const wk of traffic.walkers) {
        const art = walkerArt(wk.dir, wk.frame, wk.color);
        if (!art) continue;
        const p = iso(wk.x, wk.y);
        ags.push({ d: agentDepth(wk.x, wk.y), art, x: p.x, y: p.y });
      }
      ags.sort((a, b) => a.d - b.d);
    }
    let j = 0;
    for (const it of list) {
      while (j < ags.length && ags[j]!.d < it.d) {
        const a = ags[j++]!;
        blit(a.art.src, a.x - a.art.ax, a.y - a.art.ay);
      }
      if (it.a !== undefined) {
        ctx.globalAlpha = it.a;
        blit(it.src, it.x, it.y);
        ctx.globalAlpha = 1;
      } else blit(it.src, it.x, it.y);
    }
    for (; j < ags.length; j++) {
      const a = ags[j]!;
      blit(a.art.src, a.x - a.art.ax, a.y - a.art.ay);
    }

    // Smoke: soft puffs rising from chimneys.
    if (!reduced) {
      for (const c of chimneys) {
        if (c.x < vx0 - 30 || c.x > vx1 + 30 || c.y < vy0 - 60 || c.y > vy1 + 10) continue;
        for (let i = 0; i < 3; i++) {
          const ph = (now / 4 + c.k + i / 3) % 1;
          const r = 1.5 + ph * 4.5;
          ctx.fillStyle = `rgba(190,190,195,${0.32 * (1 - ph)})`;
          ctx.beginPath();
          ctx.arc(panX + (c.x + ph * 6 + Math.sin(ph * 6 + c.k * 9) * 1.5) * zoom, panY + (c.y - 3 - ph * 26) * zoom, r * zoom, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // ------------------------------------------------------------ animation loop

  let anim = 0;
  let lastStep = 0;
  let lastDraw = 0;
  let dirty = false;
  let onScreen = true;
  let pace = 1;

  function animating(): boolean {
    return !reduced && pace > 0 && onScreen && !document.hidden && !!traffic;
  }

  function loop(t: number): void {
    anim = 0;
    if (!animating()) return;
    anim = requestAnimationFrame(loop);
    if (!dirty && t - lastDraw < 30) return;
    const dt = lastStep ? Math.min(0.1, (t - lastStep) / 1000) : 0;
    lastStep = t;
    lastDraw = t;
    dirty = false;
    traffic!.step(dt * pace);
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    present();
  }

  function startLoop(): void {
    if (anim || !animating()) return;
    lastStep = 0;
    anim = requestAnimationFrame(loop);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    startLoop();
    schedule();
  });
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver((es) => {
      onScreen = es.some((e) => e.isIntersecting);
      if (onScreen) startLoop();
    }).observe(canvas);
  }

  function schedule(): void {
    if (anim) {
      // The loop is running: draw on its next tick, without waiting for the 30 fps gate.
      dirty = true;
      return;
    }
    if (!raf) raf = requestAnimationFrame(present);
  }

  // ------------------------------------------------------------ input

  const pointers = new Map<number, { x: number; y: number }>();
  let downAt: { x: number; y: number; t: number } | null = null;
  let moved = 0;
  let pinch: { d: number; mx: number; my: number } | null = null;

  const local = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function zoomAt(f: number, x: number, y: number): void {
    touched = true;
    const nz = Math.max(0.3, Math.min(6, zoom * f));
    panX = x - ((x - panX) * nz) / zoom;
    panY = y - ((y - panY) * nz) / zoom;
    zoom = nz;
    clampPan();
    schedule();
  }

  canvas.addEventListener("pointerdown", (e) => {
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or already-released pointer */
    }
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) {
      downAt = { ...p, t: performance.now() };
      moved = 0;
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), mx: (a!.x + b!.x) / 2, my: (a!.y + b!.y) / 2 };
      moved = 99;
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) {
      panX += p.x - prev.x;
      panY += p.y - prev.y;
      moved += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y);
      if (moved > 8) touched = true;
      clampPan();
      schedule();
    } else if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const mx = (a!.x + b!.x) / 2;
      const my = (a!.y + b!.y) / 2;
      panX += mx - pinch.mx;
      panY += my - pinch.my;
      zoomAt(d / Math.max(1, pinch.d), mx, my);
      pinch = { d, mx, my };
    }
  });
  const end = (e: PointerEvent) => {
    const had = pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!had || pointers.size > 0) return;
    if (downAt && moved < 8 && performance.now() - downAt.t < 600) pick(local(e));
    downAt = null;
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const p = local(e);
      zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    },
    { passive: false },
  );
  canvas.addEventListener("dblclick", (e) => {
    const p = local(e);
    zoomAt(1.8, p.x, p.y);
  });

  function pick(p: { x: number; y: number }): void {
    const nx = (p.x - panX) / zoom;
    const ny = (p.y - panY) / zoom;
    // Front-most hit wins (hits were pushed back to front).
    for (let i = hits.length - 1; i >= 0; i--) {
      const [x0, y0, x1, y1, kind, id] = hits[i]!;
      if (nx >= x0 && nx <= x1 && ny >= y0 && ny <= y1) {
        if (kind === "p") onPick(id);
        else onPickSite(id);
        return;
      }
    }
  }

  // ------------------------------------------------------------ api

  function resize(): void {
    const r = canvas.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    cssW = Math.max(1, r.width);
    cssH = Math.max(1, r.height);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    if (!L) rebuild(getWorld());
    if (!fitted || !touched) fit();
    clampPan();
    schedule();
  }

  onArtReady(() => {
    if (!L) return;
    rebuild(getWorld());
    schedule();
  });

  return {
    draw(w, selected, ov, g = null) {
      sel = selected;
      good = g;
      overlay = ov;
      rebuild(w);
      if (!fitted && cssW > 1) fit();
      schedule();
    },
    resize,
    trips(list) {
      pendingTrips = list;
      if (traffic) traffic.setTrips(list);
      schedule();
    },
    setPace(p) {
      if (p === pace) return;
      pace = p;
      if (pace > 0) startLoop();
      else if (anim) {
        cancelAnimationFrame(anim);
        anim = 0;
      }
    },
    focusTile(tx, ty, z) {
      if (!L) return;
      touched = true;
      if (z) zoom = z;
      else zoom = Math.max(zoom, 1);
      const { x, y } = iso(tx, ty);
      panX = cssW / 2 - x * zoom;
      panY = cssH / 2 - (y + TH / 2) * zoom;
      clampPan();
      schedule();
    },
  };
}
