// Isometric sprite sheet: loading, lookup and owner-colour palette swaps.
//
// The atlas module is read defensively: newer exports (ISO_ANCHOR, extra swap
// ramps such as "paint" and "shirt") may not exist yet, and every lookup
// returns null when a sprite is missing so callers can fall back.

import sheetUrl from "../assets/iso.png";
import * as ART from "../assets/iso";

type Rect = readonly [number, number, number, number];
const A = ART as unknown as Record<string, unknown>;
const ATLAS = (A.ISO_ATLAS ?? {}) as Record<string, Rect>;
const SWAPS = (A.ISO_SWAPS ?? {}) as Record<string, readonly string[]>;
const ANCHOR = (A.ISO_ANCHOR ?? {}) as Record<string, readonly [number, number]>;

/** A swap ramp name from ISO_SWAPS ("roof", "flag", "company", "paint", "shirt", ...). */
export type SwapKind = string;

const INK = "#0b0e14";
let sheetPx: ImageData | null = null;
let sheet: HTMLCanvasElement | null = null;
const waiting: (() => void)[] = [];

const img = new Image();
img.onload = () => {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  sheetPx = g.getImageData(0, 0, c.width, c.height);
  sheet = c;
  for (const f of waiting.splice(0)) f();
};
img.src = sheetUrl;

export function onArtReady(f: () => void): void {
  if (sheet) f();
  else waiting.push(f);
}

export function size(name: string): readonly [number, number] | null {
  const r = ATLAS[name];
  return sheet && r ? [r[2], r[3]] : null;
}

/** The pixel inside a sprite that sits on its ground point, if the atlas gives one. */
export function anchor(name: string): readonly [number, number] | null {
  return ANCHOR[name] ?? null;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, "0")).join("");
}

/** Dark-to-light ramp built from one colour (mirrors tint_ramp() in the generator). */
function tintRamp(kind: SwapKind, c: string, len: number): string[] {
  const d0 = mixHex(c, INK, 0.72);
  const d1 = mixHex(c, INK, 0.4);
  const l1 = mixHex(c, "#ffffff", 0.25);
  const l2 = mixHex(c, "#ffffff", 0.5);
  if (len === 4) return [d0, d1, c, l1];
  if (kind === "company") return [d0, d1, mixHex(c, INK, 0.15), c, l2];
  if (len === 5) return [d0, d1, c, l1, l2];
  // Any other length: spread evenly from dark to light around c.
  const out: string[] = [];
  for (let i = 0; i < len; i++) {
    const t = len === 1 ? 0.5 : i / (len - 1);
    out.push(t < 0.5 ? mixHex(c, INK, (0.5 - t) * 1.44) : mixHex(c, "#ffffff", t - 0.5));
  }
  return out;
}

const cache = new Map<string, HTMLCanvasElement>();

function tinted(name: string, swaps: [SwapKind, string][]): HTMLCanvasElement | null {
  const key = `${name}|${swaps.map((s) => s.join(":")).join("+")}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = ATLAS[name];
  if (!r || !sheetPx) return null;
  const map = new Map<number, [number, number, number]>();
  for (const [k, col] of swaps) {
    const from = SWAPS[k];
    if (!from) continue;
    const to = tintRamp(k, col, from.length);
    from.forEach((f, i) => {
      const [a, b, c] = rgb(f);
      map.set((a << 16) | (b << 8) | c, rgb(to[i]!));
    });
  }
  const cv = document.createElement("canvas");
  cv.width = r[2];
  cv.height = r[3];
  const g = cv.getContext("2d")!;
  const out = g.createImageData(r[2], r[3]);
  const src = sheetPx.data;
  const dst = out.data;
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
  g.putImageData(out, 0, 0);
  cache.set(key, cv);
  return cv;
}

export interface Source {
  img: CanvasImageSource;
  sx: number;
  sy: number;
  w: number;
  h: number;
}

/** Where to blit a sprite from (a tinted copy if swaps are given), or null if it isn't available. */
export function source(name: string, swaps: [SwapKind, string][] = []): Source | null {
  const r = ATLAS[name];
  if (!r || !sheet) return null;
  const live = swaps.filter(([k]) => SWAPS[k]);
  if (live.length) {
    const cv = tinted(name, live);
    return cv ? { img: cv, sx: 0, sy: 0, w: r[2], h: r[3] } : null;
  }
  return { img: sheet, sx: r[0], sy: r[1], w: r[2], h: r[3] };
}

/** Draw a sprite with its top-left at (x, y). Returns false if the art isn't available. */
export function sprite(g: CanvasRenderingContext2D, name: string, x: number, y: number, swaps: [SwapKind, string][] = []): boolean {
  const s = source(name, swaps);
  if (!s) return false;
  g.drawImage(s.img, s.sx, s.sy, s.w, s.h, Math.round(x), Math.round(y), s.w, s.h);
  return true;
}

/** Topmost fully opaque pixel of a sprite (a chimney top, say), or null. */
export function topPoint(name: string): [number, number] | null {
  const r = ATLAS[name];
  if (!r || !sheetPx) return null;
  for (let y = 0; y < r[3]; y++) {
    for (let x = 0; x < r[2]; x++) {
      if (sheetPx.data[((r[1] + y) * sheetPx.width + r[0] + x) * 4 + 3] === 255) return [x, y];
    }
  }
  return null;
}
