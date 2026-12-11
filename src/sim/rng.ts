// Deterministic PRNG (mulberry32). The state lives inside the World so saves
// and replays reproduce exactly.

export interface RngState {
  s: number;
}

export function next(r: RngState): number {
  r.s = (r.s + 0x6d2b79f5) | 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function range(r: RngState, lo: number, hi: number): number {
  return lo + (hi - lo) * next(r);
}

export function chance(r: RngState, p: number): boolean {
  return next(r) < p;
}

export function pick<T>(r: RngState, items: readonly T[]): T {
  return items[Math.floor(next(r) * items.length)]!;
}
