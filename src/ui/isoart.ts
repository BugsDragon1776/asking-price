// Isometric sprite sheet: loading, lookup and owner-colour palette swaps.

import sheetUrl from "../assets/iso.png";
import { ISO_ATLAS, ISO_SWAPS } from "../assets/iso";

export type SwapKind = keyof typeof ISO_SWAPS;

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
  const r = ISO_ATLAS[name];
  return sheet && r ? [r[2], r[3]] : null;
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
function tintRamp(kind: SwapKind, c: string): string[] {
  const d0 = mixHex(c, INK, 0.72);
  const d1 = mixHex(c, INK, 0.4);
  const l1 = mixHex(c, "#ffffff", 0.25);
  const l2 = mixHex(c, "#ffffff", 0.5);
  if (kind === "flag") return [d0, d1, c, l1];
  if (kind === "company") return [d0, d1, mixHex(c, INK, 0.15), c, l2];
  return [d0, d1, c, l1, l2];
}

const cache = new Map<string, HTMLCanvasElement>();

function tinted(name: string, swaps: [SwapKind, string][]): HTMLCanvasElement | null {
  const key = `${name}|${swaps.map((s) => s.join(":")).join("+")}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = ISO_ATLAS[name];
  if (!r || !sheetPx) return null;
  const map = new Map<number, [number, number, number]>();
  for (const [k, col] of swaps) {
    const to = tintRamp(k, col);
    ISO_SWAPS[k].forEach((from, i) => {
      const [a, b, c] = rgb(from);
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

/** Draw a sprite with its top-left at (x, y). Returns false if the art isn't available. */
export function sprite(g: CanvasRenderingContext2D, name: string, x: number, y: number, swaps: [SwapKind, string][] = []): boolean {
  const r = ISO_ATLAS[name];
  if (!r || !sheet) return false;
  if (swaps.length) {
    const cv = tinted(name, swaps);
    if (!cv) return false;
    g.drawImage(cv, Math.round(x), Math.round(y));
  } else {
    g.drawImage(sheet, r[0], r[1], r[2], r[3], Math.round(x), Math.round(y), r[2], r[3]);
  }
  return true;
}
