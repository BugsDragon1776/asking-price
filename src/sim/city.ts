// The wider city around the playable district, in tile coordinates.
// The district (parcels) sits in the middle; Lark Street and cross
// streets split it into blocks; a ring road circles it; industrial
// districts, docks and farms sit outside. Both the market (distances)
// and the isometric renderer use this layout.

import type { Parcel, World } from "./types";

/** Tiles of outskirts on the west and north. */
export const OFF = 7;
/** A cross street after every this many parcel rows. */
export const BLOCK_ROWS = 4;
const EAST_BAND = 10;
const SOUTH_BAND = 8;

export type Ground = "grass" | "plaza" | "road_x" | "road_y" | "road_cross" | "water" | "quay" | "lot" | "parcel" | "site";

export interface CityLayout {
  W: number;
  H: number;
  /** District bounds in tiles (inclusive start, exclusive end). */
  dx0: number;
  dy0: number;
  dx1: number;
  dy1: number;
  streetTx: number;
  crossTy: number[];
  ground: Ground[];
}

function streetCol(w: World): number {
  return Math.floor(w.w / 2);
}

export function parcelTile(w: World, p: Parcel): { tx: number; ty: number } {
  return { tx: OFF + p.x + (p.x >= streetCol(w) ? 1 : 0), ty: OFF + p.y + Math.floor(p.y / BLOCK_ROWS) };
}

export function layout(w: World): CityLayout {
  const crosses = Math.floor((w.h - 1) / BLOCK_ROWS);
  const dw = w.w + 1;
  const dh = w.h + crosses;
  const W = OFF + dw + 1 + EAST_BAND;
  const H = OFF + dh + 1 + SOUTH_BAND;
  const dx0 = OFF;
  const dy0 = OFF;
  const dx1 = OFF + dw;
  const dy1 = OFF + dh;
  const streetTx = OFF + streetCol(w);
  const crossTy: number[] = [];
  for (let i = 1; i <= crosses; i++) crossTy.push(OFF + i * BLOCK_ROWS + (i - 1));
  const ground: Ground[] = new Array(W * H).fill("grass");
  const set = (x: number, y: number, g: Ground) => {
    if (x >= 0 && y >= 0 && x < W && y < H) ground[y * W + x] = g;
  };
  // Ring road.
  for (let x = dx0 - 1; x <= dx1; x++) {
    set(x, dy0 - 1, "road_x");
    set(x, dy1, "road_x");
  }
  for (let y = dy0 - 1; y <= dy1; y++) {
    set(dx0 - 1, y, ground[y * W + dx0 - 1] === "road_x" ? "road_cross" : "road_y");
    set(dx1, y, ground[y * W + dx1] === "road_x" ? "road_cross" : "road_y");
  }
  // Lark Street and cross streets.
  for (let y = dy0; y < dy1; y++) set(streetTx, y, "road_y");
  for (const ty of crossTy) for (let x = dx0; x < dx1; x++) set(x, ty, x === streetTx ? "road_cross" : "road_x");
  set(streetTx, dy0 - 1, "road_cross");
  set(streetTx, dy1, "road_cross");
  // Arterials out of the district.
  for (let y = 0; y < dy0 - 1; y++) set(streetTx, y, "road_y");
  for (let y = dy1 + 1; y < H; y++) set(streetTx, y, "road_y");
  const midY = dy0 + Math.floor(dh / 2);
  for (let x = 0; x < dx0 - 1; x++) set(x, midY, "road_x");
  for (let x = dx1 + 1; x < W - 3; x++) set(x, midY, "road_x");
  // Ledger Square plaza to the north, the river to the east.
  for (let y = dy0 - 3; y < dy0 - 1; y++) for (let x = dx0; x < dx1; x++) if (x !== streetTx) set(x, y, "plaza");
  for (let y = 0; y < H; y++) {
    set(W - 3, y, "quay");
    set(W - 2, y, "water");
    set(W - 1, y, "water");
  }
  for (const p of w.parcels) {
    const t = parcelTile(w, p);
    set(t.tx, t.ty, "parcel");
  }
  return { W, H, dx0, dy0, dx1, dy1, streetTx, crossTy, ground };
}

/** Where outskirts sites go: four bands, each a list of 2x2 slots (top tile). */
export function siteSlots(w: World): Record<"west" | "east" | "south" | "north", { tx: number; ty: number }[]> {
  const L = layout(w);
  const west: { tx: number; ty: number }[] = [];
  const east: { tx: number; ty: number }[] = [];
  const south: { tx: number; ty: number }[] = [];
  const north: { tx: number; ty: number }[] = [];
  for (let y = L.dy0; y + 1 < L.dy1; y += 3) {
    west.push({ tx: OFF - 4, ty: y }, { tx: OFF - 7, ty: y });
    east.push({ tx: L.dx1 + 2, ty: y }, { tx: L.dx1 + 5, ty: y });
  }
  for (let x = L.dx0 - 6; x + 1 < L.W - 4; x += 3) {
    south.push({ tx: x, ty: L.dy1 + 2 }, { tx: x, ty: L.dy1 + 5 });
  }
  for (let x = L.dx0 - 6; x + 1 < L.dx0 - 1; x += 3) north.push({ tx: x, ty: 0 }, { tx: x, ty: 3 });
  for (let x = L.dx1 + 2; x + 1 < L.W - 4; x += 3) north.push({ tx: x, ty: 0 }, { tx: x, ty: 3 });
  // Keep slots off the arterial roads.
  const clear = (s: { tx: number; ty: number }) => {
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const g = L.ground[(s.ty + dy) * L.W + s.tx + dx];
      if (g !== "grass") return false;
    }
    return true;
  };
  return { west: west.filter(clear), east: east.filter(clear), south: south.filter(clear), north: north.filter(clear) };
}

/** Road distance in tiles (Manhattan), parcel to a 2x2 site. */
export function tileDist(a: { tx: number; ty: number }, b: { tx: number; ty: number }): number {
  return Math.abs(a.tx - (b.tx + 0.5)) + Math.abs(a.ty - (b.ty + 0.5));
}
