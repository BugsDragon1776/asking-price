// City ambience: cars wandering the roads, a bus on the ring road, delivery
// vans on fixed routes, and pedestrians on Ledger Square and the shopping
// pavements. Purely visual: uses Math.random, never touches the sim RNG.
// Positions are continuous tile coordinates (tile (tx, ty) spans tx..tx+1).

import type { CityLayout } from "../sim";

export type Dir = 0 | 1 | 2 | 3;
/** +x, -x, +y, -y */
export const DX = [1, -1, 0, 0] as const;
export const DY = [0, 0, 1, -1] as const;
/** Sprite facing per Dir: +x runs down-right (se), +y down-left (sw). */
export const FACING = ["se", "nw", "sw", "ne"] as const;
const REV: readonly Dir[] = [1, 0, 3, 2];
const DIRS: readonly Dir[] = [0, 1, 2, 3];

export type VehicleKind = "car" | "bus" | "van" | "truck";

export interface Vehicle {
  kind: VehicleKind;
  tx: number;
  ty: number;
  dir: Dir;
  /** Progress from this tile's centre to the next one's, 0-1. */
  t: number;
  speed: number;
  max: number;
  color: string;
  /** Current lane offset (eases toward the right-hand lane of `dir`). */
  ox: number;
  oy: number;
  x: number;
  y: number;
  ring: boolean;
  /** Delivery route (tile coords), or null to wander. */
  path: [number, number][] | null;
  pi: number;
  pause: number;
}

export interface Walker {
  x: number;
  y: number;
  /** Facing as Dir (for the sprite). */
  dir: Dir;
  frame: 0 | 1;
  ft: number;
  speed: number;
  color: string;
  pause: number;
  plaza: boolean;
  // Plaza strollers: goal point.
  gx: number;
  gy: number;
  // Pavement walkers: tile, which side of the road, walking direction, progress.
  tx: number;
  ty: number;
  side: Dir;
  along: Dir;
  p: number;
}

export interface Trip {
  from: { tx: number; ty: number };
  to: { tx: number; ty: number };
  kind: "van" | "truck";
  color: string;
}

const PAINT = ["#8a4b3a", "#4f6f8f", "#6a7488", "#b9a98a", "#3f5a40", "#7a6a58", "#a08a70", "#5a5a66", "#c8c2b0", "#2f4560", "#8f4f3c", "#6b4a5a"];
const SHIRTS = ["#c94a4a", "#3a7ab8", "#e3b341", "#5a9a5a", "#8a5ab0", "#d0d0c8", "#2bb39a", "#d9792b", "#4c566b"];
const LANE = 0.19;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pickOf = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

export class Traffic {
  vehicles: Vehicle[] = [];
  walkers: Walker[] = [];
  private readonly W: number;
  private readonly H: number;
  private readonly road: Uint8Array;
  private readonly cross: Uint8Array;
  private readonly ring: Uint8Array;
  private readonly plaza: Uint8Array;
  /** Bitmask per road tile: bit d set if the tile's side in direction d is a pavement by shops. */
  private readonly pave: Uint8Array;
  private readonly roadList: number[] = [];
  private readonly plazaList: number[] = [];
  private readonly paveList: number[] = [];

  constructor(L: CityLayout, shop: (tx: number, ty: number) => boolean) {
    this.W = L.W;
    this.H = L.H;
    const N = L.W * L.H;
    this.road = new Uint8Array(N);
    this.cross = new Uint8Array(N);
    this.ring = new Uint8Array(N);
    this.plaza = new Uint8Array(N);
    this.pave = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const g = L.ground[i];
      if (g === "road_x" || g === "road_y" || g === "road_cross") {
        this.road[i] = 1;
        this.roadList.push(i);
        if (g === "road_cross") this.cross[i] = 1;
      } else if (g === "plaza") {
        this.plaza[i] = 1;
        this.plazaList.push(i);
      }
    }
    for (let y = L.dy0 - 1; y <= L.dy1; y++) {
      for (let x = L.dx0 - 1; x <= L.dx1; x++) {
        if (x !== L.dx0 - 1 && x !== L.dx1 && y !== L.dy0 - 1 && y !== L.dy1) continue;
        if (this.isRoad(x, y)) this.ring[y * L.W + x] = 1;
      }
    }
    for (const i of this.roadList) {
      if (this.cross[i]) continue;
      const x = i % L.W;
      const y = (i - x) / L.W;
      let m = 0;
      for (const d of DIRS) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (!this.inside(nx, ny)) continue;
        if (shop(nx, ny) || this.plaza[ny * L.W + nx]) m |= 1 << d;
      }
      if (m) {
        this.pave[i] = m;
        this.paveList.push(i);
      }
    }
  }

  private inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.W && y < this.H;
  }

  isRoad(x: number, y: number): boolean {
    return this.inside(x, y) && this.road[y * this.W + x] === 1;
  }

  get roadTiles(): number {
    return this.roadList.length;
  }

  // ---------------------------------------------------------- population

  /** Grow or shrink the wandering population toward these counts. */
  setDensity(cars: number, walkers: number): void {
    const wander = this.vehicles.filter((v) => !v.path && v.kind === "car");
    for (let i = wander.length; i < cars; i++) this.spawnCar("car");
    if (wander.length > cars) {
      const drop = new Set(wander.slice(cars));
      this.vehicles = this.vehicles.filter((v) => !drop.has(v));
    }
    if (!this.vehicles.some((v) => v.kind === "bus") && this.ring.some((r) => r === 1)) {
      this.spawnCar("bus");
      if (cars > 30) this.spawnCar("bus");
    }
    for (let i = this.walkers.length; i < walkers; i++) this.spawnWalker();
    if (this.walkers.length > walkers) this.walkers.length = walkers;
  }

  private spawnCar(kind: VehicleKind): void {
    const bus = kind === "bus";
    for (let tries = 0; tries < 40; tries++) {
      const i = bus ? pickOf(this.roadList.filter((j) => this.ring[j] && !this.cross[j])) : pickOf(this.roadList);
      if (i === undefined || this.cross[i]) continue;
      const tx = i % this.W;
      const ty = (i - tx) / this.W;
      const dirs = DIRS.filter((d) => this.isRoad(tx + DX[d], ty + DY[d]));
      if (!dirs.length) continue;
      const dir = pickOf(dirs);
      // Keep clear of anyone already here.
      if (this.vehicles.some((v) => v.tx === tx && v.ty === ty && v.dir === dir)) continue;
      const max = bus ? 0.9 : rand(1.1, 1.9);
      const v: Vehicle = {
        kind,
        tx,
        ty,
        dir,
        t: Math.random() * 0.8,
        speed: max,
        max,
        color: bus ? "#2f6b6b" : pickOf(PAINT),
        ox: -DY[dir] * LANE,
        oy: DX[dir] * LANE,
        x: 0,
        y: 0,
        ring: bus,
        path: null,
        pi: 0,
        pause: 0,
      };
      this.place(v);
      this.vehicles.push(v);
      return;
    }
  }

  private spawnWalker(): void {
    const plaza = this.plazaList.length > 0 && (this.paveList.length === 0 || Math.random() < 0.4);
    const w: Walker = {
      x: 0,
      y: 0,
      dir: 0,
      frame: 0,
      ft: Math.random() * 0.3,
      speed: rand(0.25, 0.42),
      color: pickOf(SHIRTS),
      pause: Math.random() * 2,
      plaza,
      gx: 0,
      gy: 0,
      tx: 0,
      ty: 0,
      side: 0,
      along: 0,
      p: rand(-0.5, 0.5),
    };
    if (plaza) {
      const i = pickOf(this.plazaList);
      const tx = i % this.W;
      const ty = (i - tx) / this.W;
      w.x = w.gx = tx + rand(0.2, 0.8);
      w.y = w.gy = ty + rand(0.2, 0.8);
    } else {
      if (!this.paveList.length) return;
      const i = pickOf(this.paveList);
      w.tx = i % this.W;
      w.ty = (i - w.tx) / this.W;
      const sides = DIRS.filter((d) => this.pave[i]! & (1 << d));
      w.side = pickOf(sides);
      w.along = pickOf(DIRS.filter((d) => DX[d] !== 0 ? DX[w.side] === 0 : DY[w.side] === 0));
      this.placeWalker(w);
    }
    this.walkers.push(w);
  }

  // ---------------------------------------------------------- delivery routes

  setTrips(list: Trip[]): void {
    this.vehicles = this.vehicles.filter((v) => !v.path);
    for (const trip of list) {
      const a = this.nearestRoad(trip.from.tx, trip.from.ty);
      const b = this.nearestRoad(trip.to.tx, trip.to.ty);
      if (!a || !b) continue;
      const path = this.route(a, b);
      if (!path || path.length < 2) continue;
      const max = trip.kind === "truck" ? 1.0 : 1.3;
      const v: Vehicle = {
        kind: trip.kind,
        tx: path[0]![0],
        ty: path[0]![1],
        dir: this.dirBetween(path[0]!, path[1]!),
        t: 0,
        speed: max,
        max,
        color: trip.color,
        ox: 0,
        oy: 0,
        x: 0,
        y: 0,
        ring: false,
        path,
        pi: 0,
        pause: Math.random() * 3,
      };
      v.ox = -DY[v.dir] * LANE;
      v.oy = DX[v.dir] * LANE;
      this.place(v);
      this.vehicles.push(v);
    }
  }

  private dirBetween(a: [number, number], b: [number, number]): Dir {
    if (b[0] > a[0]) return 0;
    if (b[0] < a[0]) return 1;
    if (b[1] > a[1]) return 2;
    return 3;
  }

  private nearestRoad(tx: number, ty: number): [number, number] | null {
    const cx = Math.round(tx);
    const cy = Math.round(ty);
    for (let r = 0; r < 16; r++) {
      for (let dx = -r; dx <= r; dx++) {
        const dy = r - Math.abs(dx);
        if (this.isRoad(cx + dx, cy + dy)) return [cx + dx, cy + dy];
        if (dy !== 0 && this.isRoad(cx + dx, cy - dy)) return [cx + dx, cy - dy];
      }
    }
    return null;
  }

  private route(a: [number, number], b: [number, number]): [number, number][] | null {
    const N = this.W * this.H;
    const prev = new Int32Array(N).fill(-1);
    const start = a[1] * this.W + a[0];
    const goal = b[1] * this.W + b[0];
    prev[start] = start;
    const q = [start];
    for (let h = 0; h < q.length; h++) {
      const i = q[h]!;
      if (i === goal) break;
      const x = i % this.W;
      const y = (i - x) / this.W;
      for (const d of DIRS) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (!this.isRoad(nx, ny)) continue;
        const j = ny * this.W + nx;
        if (prev[j] !== -1) continue;
        prev[j] = i;
        q.push(j);
      }
    }
    if (prev[goal] === -1) return null;
    const out: [number, number][] = [];
    for (let i = goal; ; i = prev[i]!) {
      const x = i % this.W;
      out.push([x, (i - x) / this.W]);
      if (i === start) break;
    }
    return out.reverse();
  }

  // ---------------------------------------------------------- stepping

  private place(v: Vehicle): void {
    v.x = v.tx + 0.5 + DX[v.dir] * v.t + v.ox;
    v.y = v.ty + 0.5 + DY[v.dir] * v.t + v.oy;
  }

  private placeWalker(w: Walker): void {
    w.x = w.tx + 0.5 + DX[w.side] * 0.42 + DX[w.along] * w.p;
    w.y = w.ty + 0.5 + DY[w.side] * 0.42 + DY[w.along] * w.p;
    w.dir = w.along;
  }

  private chooseDir(v: Vehicle): Dir {
    const opts = DIRS.filter((d) => d !== REV[v.dir] && this.isRoad(v.tx + DX[d], v.ty + DY[d]));
    if (!opts.length) return this.isRoad(v.tx + DX[REV[v.dir]], v.ty + DY[REV[v.dir]]) ? REV[v.dir] : v.dir;
    if (v.ring) {
      const onRing = opts.filter((d) => this.ring[(v.ty + DY[d]) * this.W + v.tx + DX[d]]);
      if (onRing.length) return onRing.includes(v.dir) ? v.dir : onRing[0]!;
    }
    const straight = opts.includes(v.dir);
    if (straight && (!this.cross[v.ty * this.W + v.tx] || Math.random() < 0.5)) return v.dir;
    return pickOf(opts);
  }

  private blocked(v: Vehicle): boolean {
    const fx = DX[v.dir];
    const fy = DY[v.dir];
    const gap = v.kind === "bus" || v.kind === "truck" ? 0.55 : 0.42;
    for (const o of this.vehicles) {
      if (o === v || o.pause > 0 && o.path) continue;
      const rx = o.x - v.x;
      const ry = o.y - v.y;
      const along = rx * fx + ry * fy;
      if (along <= 0 || along > gap) continue;
      const perp = Math.abs(rx * -fy + ry * fx);
      if (perp < 0.14) return true;
    }
    return false;
  }

  step(dt: number): void {
    for (const v of this.vehicles) {
      if (v.pause > 0) {
        v.pause -= dt;
        continue;
      }
      const target = this.blocked(v) ? 0 : v.max;
      v.speed += (target - v.speed) * Math.min(1, dt * (target < v.speed ? 9 : 2.5));
      v.t += v.speed * dt;
      while (v.t >= 1) {
        v.t -= 1;
        if (v.path) {
          v.pi++;
          if (v.pi >= v.path.length - 1) {
            v.path.reverse();
            v.pi = 0;
            v.t = 0;
            v.pause = rand(1.5, 3);
            v.speed = 0;
          }
          const a = v.path[v.pi]!;
          v.tx = a[0];
          v.ty = a[1];
          v.dir = this.dirBetween(a, v.path[v.pi + 1]!);
        } else {
          v.tx += DX[v.dir];
          v.ty += DY[v.dir];
          v.dir = this.chooseDir(v);
        }
      }
      const k = Math.min(1, dt * 5);
      v.ox += (-DY[v.dir] * LANE - v.ox) * k;
      v.oy += (DX[v.dir] * LANE - v.oy) * k;
      this.place(v);
    }
    for (const w of this.walkers) this.stepWalker(w, dt);
  }

  private stepWalker(w: Walker, dt: number): void {
    if (w.pause > 0) {
      w.pause -= dt;
      w.frame = 0;
      return;
    }
    w.ft += dt;
    if (w.ft > 0.28) {
      w.ft = 0;
      w.frame = w.frame ? 0 : 1;
    }
    if (w.plaza) {
      const dx = w.gx - w.x;
      const dy = w.gy - w.y;
      const d = Math.hypot(dx, dy);
      const s = w.speed * dt;
      if (d <= s) {
        w.x = w.gx;
        w.y = w.gy;
        if (Math.random() < 0.35) w.pause = rand(0.8, 3.5);
        // Next goal: somewhere on this or a neighbouring plaza tile.
        const tx = Math.floor(w.x);
        const ty = Math.floor(w.y);
        const opts: [number, number][] = [[tx, ty]];
        for (const dd of DIRS) {
          const nx = tx + DX[dd];
          const ny = ty + DY[dd];
          if (this.inside(nx, ny) && this.plaza[ny * this.W + nx]) opts.push([nx, ny]);
        }
        const [gx, gy] = pickOf(opts);
        w.gx = gx + rand(0.15, 0.85);
        w.gy = gy + rand(0.15, 0.85);
        return;
      }
      w.x += (dx / d) * s;
      w.y += (dy / d) * s;
      w.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 1) : dy > 0 ? 2 : 3;
      return;
    }
    w.p += w.speed * dt;
    if (w.p > 0.5) {
      const nx = w.tx + DX[w.along];
      const ny = w.ty + DY[w.along];
      const j = ny * this.W + nx;
      if (this.inside(nx, ny) && this.pave[j]! & (1 << w.side)) {
        w.tx = nx;
        w.ty = ny;
        w.p -= 1;
      } else {
        w.along = REV[w.along];
        w.p = -w.p;
        if (Math.random() < 0.5) w.pause = rand(0.5, 2.5);
      }
    }
    if (Math.random() < dt * 0.04) w.pause = rand(1, 4);
    this.placeWalker(w);
  }
}
