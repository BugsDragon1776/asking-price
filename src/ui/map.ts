// Canvas map of Brasswick, drawn with pixel-art sprites. Tap a parcel to select it.
//
// The district is composed on a small offscreen canvas at native art resolution,
// scaled up with nearest-neighbour to a whole multiple, then fitted to the screen
// ("sharp bilinear"), so pixels stay crisp and evenly sized at any phone width.
// Text (price tags, the selected parcel's code, street names) is drawn afterwards
// at screen resolution. Sprites and the atlas come from tools/sprites/gen.py.
//
// Ownership reads at a glance: whoever owns a parcel tints its roof and ground
// plate in their colour and gets a bright frame round it (you: teal; rivals:
// their company colour; independent locals: neutral slate). A shop run by a
// company gets that company's awning and crest.

import { B, LOCALS, YOU, rentBurden, type OwnerId, type Parcel, type World } from "../sim";
import { streetCols } from "../sim/world";
import sheetUrl from "../assets/sprites.png";
import { ATLAS, LAYOUT, PLATE_LOCALS, SWAPS } from "../assets/sprites";

export type Overlay = "owner" | "comps" | "squeeze";

export interface MapView {
  draw(w: World, selected: number | null, overlay: Overlay): void;
  resize(): void;
}

const C = {
  bg: "#0e1219",
  gold: "#e3b341",
  goldDark: "#9c7420",
  ink: "#1a1405",
  dim: "#8b93a7",
  you: "#2bb39a",
  rival: "#d64b5a",
  ink2: "#0b0e14",
};

const { cellW, cellH, street, top, margin } = LAYOUT;
/** Sprites sit 1 px inside their cell, leaving 2 px alleys between parcels. */
const SPR_W = cellW - 2;
const SPR_H = cellH - 2;
/** How far the Ashcombe Building rises above its cell, into Ledger Square. */
const PRIME_RISE = ATLAS["prime_n"]![3] - SPR_H;
const STREET_ROWS = ["st_cross", "st_lamp", "st_tree", "st_car", "st_lamp", "st_cross", "st_tree", "st_car2", "st_lamp", "st_tree"];

// The sheet is loaded before this module finishes evaluating, so the first draw has it.
const sheet = new Image();
sheet.src = sheetUrl;
let sheetPx: ImageData | null = null;
try {
  await sheet.decode();
  const c = document.createElement("canvas");
  c.width = sheet.naturalWidth;
  c.height = sheet.naturalHeight;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(sheet, 0, 0);
  sheetPx = g.getImageData(0, 0, c.width, c.height);
} catch {
  // Offline with a cold cache: draw plates and markers without building art.
}

/** Deterministic integer hash (mirrors mix() in tools/sprites/gen.py). Never touches the sim RNG. */
function mix(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

const VARIANTS: Record<Parcel["use"], number> = { housing: 4, office: 3, retail: 3 };
const FRONTS = ["f_cafe", "f_records", "f_bakery", "f_books", "f_boutique"];
const FRONT_BY_NAME: [RegExp, string][] = [
  [/caf|diner|taqu|wine|tea/i, "f_cafe"],
  [/record|tattoo/i, "f_records"],
  [/bak/i, "f_bakery"],
  [/book|bike/i, "f_books"],
  [/concept|vintage|phone|groom/i, "f_boutique"],
];

/** Building variant per parcel: hashed from its id, nudged off a same-use neighbour's. */
function pickVariants(w: World): number[] {
  const out: number[] = [];
  for (const p of w.parcels) {
    const n = VARIANTS[p.use];
    const avoid = new Set<number>();
    const left = p.x > 0 ? w.parcels[p.id - 1] : undefined;
    const up = p.y > 0 ? w.parcels[p.id - w.w] : undefined;
    if (left && left.use === p.use) avoid.add(out[left.id]!);
    if (up && up.use === p.use) avoid.add(out[up.id]!);
    const start = mix(p.id) % n;
    let v = start;
    for (let k = 0; k < n; k++) {
      v = (start + k) % n;
      if (!avoid.has(v)) break;
    }
    out.push(v);
  }
  return out;
}

// ---------------------------------------------------------------- colour helpers

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, "0")).join("");
}

type SwapKind = keyof typeof SWAPS;

/** Dark-to-light ramp built from one colour (mirrors tint_ramp() in gen.py). */
function tintRamp(kind: SwapKind, c: string): string[] {
  const d0 = mixHex(c, C.ink2, 0.72);
  const d1 = mixHex(c, C.ink2, 0.4);
  const l1 = mixHex(c, "#ffffff", 0.25);
  const l2 = mixHex(c, "#ffffff", 0.5);
  if (kind === "flag") return [d0, d1, c, l1];
  if (kind === "company") return [d0, d1, mixHex(c, C.ink2, 0.15), c, l2];
  return [d0, d1, c, l1, l2];
}

/** Ground, forecourt and rim of a parcel's plate (mirrors plate_colours() in gen.py). */
function plateColours(col: string | null): readonly string[] {
  if (!col) return PLATE_LOCALS;
  return [mixHex(PLATE_LOCALS[0], col, 0.22), mixHex(PLATE_LOCALS[1], col, 0.38), col];
}

function ownerColour(w: World, owner: OwnerId): string | null {
  if (owner === LOCALS) return null;
  if (owner === YOU) return C.you;
  const c = w.companies[owner]?.color;
  return c && /^#[0-9a-f]{6}$/i.test(c) ? c : C.rival;
}

/** Palette-swapped copies of sprites, cached per sprite, ramps and colour. */
const tintCache = new Map<string, HTMLCanvasElement>();

function tinted(name: string, kinds: SwapKind[], col: string): HTMLCanvasElement | null {
  const key = `${name}|${kinds.join("+")}|${col}`;
  const hit = tintCache.get(key);
  if (hit) return hit;
  const r = ATLAS[name];
  if (!r || !sheetPx) return null;
  const map = new Map<number, [number, number, number]>();
  for (const k of kinds) {
    const to = tintRamp(k, col);
    SWAPS[k].forEach((from, i) => {
      const [a, b, c] = rgb(from);
      map.set((a << 16) | (b << 8) | c, rgb(to[i]!));
    });
  }
  const cv = document.createElement("canvas");
  cv.width = r[2];
  cv.height = r[3];
  const g = cv.getContext("2d")!;
  const img = g.createImageData(r[2], r[3]);
  const src = sheetPx.data;
  const dst = img.data;
  for (let y = 0; y < r[3]; y++) {
    for (let x = 0; x < r[2]; x++) {
      const si = ((r[1] + y) * sheetPx.width + r[0] + x) * 4;
      const di = (y * r[2] + x) * 4;
      const to = map.get((src[si]! << 16) | (src[si + 1]! << 8) | src[si + 2]!);
      dst[di] = to ? to[0] : src[si]!;
      dst[di + 1] = to ? to[1] : src[si + 1]!;
      dst[di + 2] = to ? to[2] : src[si + 2]!;
      dst[di + 3] = src[si + 3]!;
    }
  }
  g.putImageData(img, 0, 0);
  tintCache.set(key, cv);
  return cv;
}

function frontFor(p: Parcel): string {
  const t = p.tenant;
  if (!t) return "f_boarded";
  if (t.op !== LOCALS) return "f_company";
  for (const [re, name] of FRONT_BY_NAME) if (re.test(t.name)) return name;
  return FRONTS[mix(p.id * 7 + 3) % FRONTS.length]!;
}

/** Overlay colour for a parcel, or null for "no data" (drawn greyed out). */
function overlayColour(w: World, p: Parcel, overlay: Overlay): { col: string; t: number } | null {
  if (overlay === "comps") {
    const c = p.comp;
    if (Math.abs(c) < 0.01) return null;
    return { col: c > 0 ? "#e3b341" : "#5a8ce6", t: Math.min(1, Math.abs(c) / 0.3) };
  }
  if (overlay === "squeeze") {
    if (!p.tenant) return null;
    const b = rentBurden(w, p) / B.afford[p.use];
    if (b < 0.7) return { col: "#4cc38a", t: 0.75 };
    if (b < 0.85) return { col: "#d9c44a", t: 0.85 };
    if (b < 1) return { col: "#e8893a", t: 0.95 };
    return { col: "#e0505e", t: 1 };
  }
  return null;
}

export function createMap(canvas: HTMLCanvasElement, onPick: (id: number) => void, getWorld: () => World): MapView {
  const ctx = canvas.getContext("2d")!;
  const nat = document.createElement("canvas");
  const n = nat.getContext("2d")!;
  const up = document.createElement("canvas");
  const u = up.getContext("2d")!;

  // Native map size, CSS px per art pixel, map offset in CSS px, integer prescale.
  let mapW = LAYOUT.mapW;
  let mapH = LAYOUT.mapH;
  let s = 1;
  let ox = 0;
  let oy = 0;
  let dpr = 1;
  let variants: number[] = [];
  let variantsFor: World | null = null;
  let last: [number | null, Overlay] = [null, "owner"];

  const streetCol = () => streetCols(getWorld())[1];
  const cellX = (x: number) => margin + x * cellW + (x >= streetCol() ? street : 0);
  const cellY = (y: number) => top + y * cellH;
  const streetX = () => margin + streetCol() * cellW;

  function spr(name: string, x: number, y: number): void {
    const r = ATLAS[name];
    if (!r || !sheetPx) return;
    n.drawImage(sheet, r[0], r[1], r[2], r[3], x, y, r[2], r[3]);
  }

  function sprTint(name: string, kinds: SwapKind[], col: string | null, x: number, y: number): void {
    if (!col) return spr(name, x, y);
    const cv = tinted(name, kinds, col);
    if (cv) n.drawImage(cv, x, y);
  }

  function resize(): void {
    const w = getWorld();
    mapW = margin * 2 + w.w * cellW + street;
    mapH = top + w.h * cellH + margin;
    nat.width = mapW;
    nat.height = mapH;
    const r = canvas.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    s = Math.min(r.width / mapW, r.height / mapH);
    // Snap to whole device pixels per art pixel when that costs under 3% of the size.
    const d = s * dpr;
    if (Math.floor(d) >= 1 && Math.floor(d) / d >= 0.97) s = Math.floor(d) / dpr;
    const k = Math.max(1, Math.ceil(s * dpr - 0.001));
    up.width = mapW * k;
    up.height = mapH * k;
    ox = Math.round(((r.width - mapW * s) / 2) * dpr) / dpr;
    oy = 0;
    draw(w, last[0], last[1]);
  }

  function plate(x: number, y: number, c: readonly string[], frame: boolean): void {
    n.fillStyle = c[0]!;
    n.fillRect(x + 1, y, SPR_W - 2, SPR_H);
    n.fillRect(x, y + 1, SPR_W, SPR_H - 2);
    n.fillStyle = c[1]!;
    n.fillRect(x, y + SPR_H - 3, SPR_W, 2);
    n.fillStyle = c[2]!;
    n.fillRect(x + 1, y + SPR_H - 1, SPR_W - 2, 1);
    if (frame) {
      n.fillRect(x + 1, y, SPR_W - 2, 1);
      n.fillRect(x, y + 1, 1, SPR_H - 2);
      n.fillRect(x + SPR_W - 1, y + 1, 1, SPR_H - 2);
    }
  }

  function drawParcel(w: World, p: Parcel, overlay: Overlay, variant: number): void {
    const x = cellX(p.x) + 1;
    const y = cellY(p.y) + 1;
    const owned = overlay === "owner" ? ownerColour(w, p.owner) : null;
    const oc = overlay === "owner" ? null : overlayColour(w, p, overlay);
    const vacant = p.tenant ? "" : "v";
    const boarded = (p.boardedUntil ?? 0) > w.month;

    if (overlay === "owner") plate(x, y, plateColours(owned), owned !== null);
    else {
      const c = oc ? mixHex("#000000", oc.col, 0.4 + 0.6 * oc.t) : "#2a3040";
      plate(x, y, [mixHex(PLATE_LOCALS[0], c, 0.35), mixHex(PLATE_LOCALS[1], c, 0.6), c], false);
    }

    let rise = 0;
    if (p.prime) {
      rise = PRIME_RISE;
      sprTint(`prime_n${vacant}`, ["roof", "flag"], owned, x, y - rise);
    } else if (p.use === "retail") {
      sprTint(`u${variant}_n${vacant}`, ["roof"], owned, x, y);
      const f = frontFor(p);
      if (f === "f_company") sprTint(f, ["company"], ownerColour(w, p.tenant!.op) ?? C.rival, x, y);
      else spr(f, x, y);
    } else {
      sprTint(`${p.use === "housing" ? "h" : "o"}${variant}_n${vacant}`, ["roof"], owned, x, y);
    }
    // Vacant: a TO LET board (shops get one on their boarded front), or road works while it's repaired.
    if (boarded) {
      const r = ATLAS["m_works"]!;
      spr("m_works", x + Math.floor((SPR_W - r[2]) / 2), y + SPR_H - r[3] - 1);
    } else if (!p.tenant && (p.use !== "retail" || p.prime)) {
      const r = ATLAS["m_tolet"]!;
      spr("m_tolet", x + Math.floor((SPR_W - r[2]) / 2), y + SPR_H - r[3]);
    }

    if (overlay !== "owner") {
      // Wash the art in the overlay colour (keeping its light and shade), or grey it out.
      n.save();
      n.globalCompositeOperation = oc ? "color" : "saturation";
      n.globalAlpha = oc ? 0.45 + 0.5 * oc.t : 0.9;
      n.fillStyle = oc ? oc.col : "#808080";
      n.fillRect(x, y - rise, SPR_W, SPR_H + rise);
      if (!oc) {
        n.globalCompositeOperation = "multiply";
        n.globalAlpha = 1;
        n.fillStyle = "#8a8f9a";
        n.fillRect(x, y - rise, SPR_W, SPR_H + rise);
      }
      n.restore();
    }

    if (p.frozenUntil > w.month) spr("m_gavel", x + 1, y + SPR_H - 12);
    if (w.offers.some((o) => o.parcel === p.id && o.by === YOU)) spr("m_pin", x + SPR_W - 8, y + 1 - rise);
  }

  function selection(p: Parcel): void {
    const rise = p.prime ? PRIME_RISE : 0;
    const x = cellX(p.x);
    const y = cellY(p.y) - rise;
    const w = cellW;
    const h = cellH + rise;
    const L = 7;
    n.fillStyle = "rgba(227,179,65,0.2)";
    n.fillRect(x + 1, y + 1, w - 2, h - 2);
    n.fillStyle = C.gold;
    for (const [cx, cy, dx, dy] of [
      [x, y, 1, 1],
      [x + w, y, -1, 1],
      [x, y + h, 1, -1],
      [x + w, y + h, -1, -1],
    ] as const) {
      n.fillRect(dx > 0 ? cx : cx - L, dy > 0 ? cy : cy - 2, L, 2);
      n.fillRect(dx > 0 ? cx : cx - 2, dy > 0 ? cy : cy - L, 2, L);
    }
  }

  function roundRect(x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw(w: World, selected: number | null, overlay: Overlay): void {
    last = [selected, overlay];
    if (variantsFor !== w || variants.length !== w.parcels.length) {
      variants = pickVariants(w);
      variantsFor = w;
    }
    if (nat.width !== margin * 2 + w.w * cellW + street || nat.height !== top + w.h * cellH + margin) return resize();

    // 1. Compose the district at native resolution.
    n.imageSmoothingEnabled = false;
    n.globalCompositeOperation = "source-over";
    n.globalAlpha = 1;
    n.fillStyle = C.bg;
    n.fillRect(0, 0, mapW, mapH);
    const ledger = ATLAS["ledger"]!;
    for (let lx = 0; lx < mapW; lx += ledger[2]) spr("ledger", lx, 0);
    for (let r = 0; r < w.h; r++) spr(STREET_ROWS[r % STREET_ROWS.length]!, streetX(), cellY(r));
    // Row by row, so the Ashcombe Building's tower overlaps the square behind it.
    for (const p of w.parcels) drawParcel(w, p, overlay, variants[p.id]!);
    const sel = selected !== null ? w.parcels[selected] : undefined;
    if (sel) selection(sel);

    // 2. Nearest-neighbour up to a whole multiple, then fit to the screen.
    u.imageSmoothingEnabled = false;
    u.drawImage(nat, 0, 0, up.width, up.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const dw = Math.round(mapW * s * dpr);
    const dh = Math.round(mapH * s * dpr);
    ctx.imageSmoothingEnabled = dw !== up.width;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(up, Math.round(ox * dpr), Math.round(oy * dpr), dw, dh);

    // 3. Crisp text on top, in CSS px.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const X = (nx: number) => ox + nx * s;
    const Y = (ny: number) => oy + ny * s;
    const fs = Math.max(9, Math.round(7.5 * s));

    label("LEDGER SQUARE", X(margin + 3), Y(top - 6), fs);
    ctx.save();
    ctx.translate(X(streetX() + street / 2), Y(mapH - margin - 4));
    ctx.rotate(-Math.PI / 2);
    label("LARK ST", 0, 0, fs - 1);
    ctx.restore();

    for (const p of w.parcels) {
      if (p.ask === null) continue;
      const tag = p.owner === YOU ? "LISTED" : "$" + Math.round(p.ask / 1000) + "k";
      priceTag(tag, X(cellX(p.x) + cellW - 2), Y(cellY(p.y) + cellH - 2), fs);
    }
    if (sel) {
      ctx.font = `700 ${fs}px system-ui, sans-serif`;
      const tw = ctx.measureText(sel.code).width + 8;
      const th = fs + 5;
      const x = X(cellX(sel.x) + 3);
      const y = Y(cellY(sel.y) + 3 - (sel.prime ? PRIME_RISE : 0));
      roundRect(x, y, tw, th, 4);
      ctx.fillStyle = "rgba(11,14,20,0.9)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = C.gold;
      ctx.stroke();
      ctx.fillStyle = C.gold;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sel.code, x + tw / 2, y + th / 2 + 0.5);
    }
  }

  /** A small dim label on a dark pill, left-aligned at (x, y-centre). */
  function label(t: string, x: number, y: number, size: number): void {
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const tw = ctx.measureText(t).width;
    roundRect(x - 4, y - size / 2 - 3, tw + 8, size + 6, 4);
    ctx.fillStyle = "rgba(11,14,20,0.75)";
    ctx.fill();
    ctx.fillStyle = C.dim;
    ctx.fillText(t, x, y + 0.5);
  }

  /** A gold price tag hanging off a parcel's bottom-right corner (right, bottom = anchor). */
  function priceTag(t: string, right: number, bottom: number, size: number): void {
    ctx.font = `800 ${size}px system-ui, sans-serif`;
    const tw = ctx.measureText(t).width + 12;
    const th = size + 5;
    const x = right - tw;
    const y = bottom - th;
    ctx.beginPath();
    ctx.moveTo(x + 5, y);
    ctx.lineTo(x + tw - 2, y);
    ctx.arcTo(x + tw, y, x + tw, y + 2, 2);
    ctx.lineTo(x + tw, y + th - 2);
    ctx.arcTo(x + tw, y + th, x + tw - 2, y + th, 2);
    ctx.lineTo(x + 5, y + th);
    ctx.lineTo(x, y + th / 2);
    ctx.closePath();
    ctx.fillStyle = C.gold;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = C.goldDark;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 4.5, y + th / 2, 1.4, 0, Math.PI * 2);
    ctx.fillStyle = C.ink;
    ctx.fill();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(t, x + 3 + (tw - 3) / 2, y + th / 2 + 0.5);
  }

  canvas.addEventListener("click", (e) => {
    const w = getWorld();
    const r = canvas.getBoundingClientRect();
    const nx = (e.clientX - r.left - ox) / s;
    const ny = (e.clientY - r.top - oy) / s;
    let y = Math.floor((ny - top) / cellH);
    for (let x = 0; x < w.w; x++) {
      const x0 = cellX(x);
      if (nx < x0 || nx >= x0 + cellW) continue;
      // The Ashcombe Building's tower pokes up into Ledger Square: tapping it counts.
      if (y < 0 && ny >= top - PRIME_RISE && w.parcels[x]?.prime) y = 0;
      if (y >= 0 && y < w.h) onPick(y * w.w + x);
      return;
    }
  });

  return { draw, resize };
}
