// A chaotic bot presses random buttons for whole games; the world must stay sane.

import { describe, expect, test } from "vitest";
import {
  BIZ,
  FACTORIES,
  GOOD_ORDER,
  SCHEME_ORDER,
  SHOPS,
  YOU,
  addOrder,
  bonus,
  borrow,
  buyAtAsk,
  buyGoods,
  buyShortfall,
  closeMonth,
  closeWorks,
  convert,
  decide,
  deserialize,
  listParcel,
  makeOffer,
  newSandbox,
  newStory,
  removeOrder,
  repay,
  runScheme,
  sellGoods,
  serialize,
  setStaff,
  setWorksFlags,
  settle,
  stateHash,
  toggleOrder,
  value,
  type Background,
  type World,
} from "../src/sim";
import { next } from "../src/sim/rng";

/** Every number anywhere in the world must be finite. Returns the first bad path. */
function badNumber(v: unknown, path = "w", seen = new Set<unknown>()): string | null {
  if (typeof v === "number") return Number.isFinite(v) ? null : `${path} = ${v}`;
  if (!v || typeof v !== "object" || seen.has(v)) return null;
  seen.add(v);
  for (const [k, x] of Object.entries(v)) {
    const bad = badNumber(x, `${path}.${k}`, seen);
    if (bad) return bad;
  }
  return null;
}

function invariants(w: World): string[] {
  const errs: string[] = [];
  const bad = badNumber(w);
  if (bad) errs.push(`non-finite: ${bad}`);
  for (const s of w.sites) for (const [g, st] of Object.entries(s.goods)) if (st!.stock < 0) errs.push(`negative stock ${s.name} ${g}`);
  for (const c of Object.values(w.companies)) {
    for (const [g, inv] of Object.entries(c.inventory)) if (inv!.qty < -1e-6) errs.push(`${c.id} negative ${g}`);
    if (c.debt < -1) errs.push(`${c.id} negative debt ${c.debt}`);
  }
  for (const p of w.parcels) {
    if (!(p.owner === "locals" || w.companies[p.owner])) errs.push(`parcel ${p.code} owner ${p.owner}`);
    const x = p.works;
    if (x) {
      if (!p.tenant) errs.push(`works without tenant ${p.code}`);
      if (BIZ[x.kind].zone !== p.zone) errs.push(`${x.kind} in ${p.zone} zone at ${p.code}`);
      if (x.morale < 0 || x.morale > 100) errs.push(`morale ${x.morale} at ${p.code}`);
      if (x.staff < 0) errs.push(`staff ${x.staff} at ${p.code}`);
    }
    if (value(w, p) < 0) errs.push(`negative value ${p.code}`);
  }
  return errs;
}

function chaos(w: World, seed: number, months: number): string[] {
  const st = { s: seed * 7717 + 3 };
  const r = () => next(st);
  const pick = <T>(a: T[]): T | undefined => a[Math.floor(r() * a.length)];
  const errs: string[] = [];
  const you = w.companies[YOU]!;
  for (let m = 0; m < months && !w.outcome; m++) {
    for (let k = 0; k < 4; k++) {
      const roll = r();
      const mine = w.parcels.filter((p) => p.owner === YOU);
      if (roll < 0.12) {
        const p = pick(w.parcels.filter((q) => q.ask !== null && q.owner !== YOU));
        if (p) buyAtAsk(w, p.id);
      } else if (roll < 0.18) {
        const p = pick(w.parcels.filter((q) => q.owner !== YOU));
        if (p) makeOffer(w, p.id, Math.round(value(w, p) * (0.8 + r() * 0.6)));
      } else if (roll < 0.22) {
        const p = pick(mine);
        if (p) listParcel(w, p.id, r() < 0.3 ? null : Math.round(value(w, p) * (0.8 + r() * 0.5)));
      } else if (roll < 0.3) {
        const p = pick(mine);
        if (p) {
          const opts = [...FACTORIES, ...SHOPS].filter((b) => BIZ[b].zone === p.zone);
          const to = pick(opts as string[]) ?? "housing";
          buyShortfall(w, (BIZ as Record<string, { mats: Record<string, number> }>)[to]?.mats ?? {});
          convert(w, p.id, to);
        }
      } else if (roll < 0.42) {
        const p = pick(mine.filter((q) => q.works && q.tenant?.op === YOU));
        if (p) {
          const a = r();
          if (a < 0.4) setStaff(w, p.id, Math.floor(r() * 20), 0.6 + r());
          else if (a < 0.55) bonus(w, p.id);
          else if (a < 0.7) settle(w, p.id);
          else if (a < 0.85) setWorksFlags(w, p.id, { autoBuy: r() < 0.5, autoSell: r() < 0.5, ownStock: r() < 0.5 });
          else if (a < 0.9) closeWorks(w, p.id);
        }
      } else if (roll < 0.52) {
        const g = pick(GOOD_ORDER)!;
        const s = pick(w.sites.filter((x) => x.goods[g]));
        if (s) {
          if (r() < 0.6) buyGoods(w, YOU, s.id, g, Math.floor(r() * 300));
          else sellGoods(w, YOU, s.id, g, Math.floor(r() * 300));
        }
      } else if (roll < 0.58) {
        const g = pick(GOOD_ORDER)!;
        const s = pick(w.sites.filter((x) => x.goods[g]));
        if (s) addOrder(w, { good: g, qty: 1 + Math.floor(r() * 80), kind: r() < 0.5 ? "buy" : "sell", site: s.id, limit: Math.round(500 * r()) });
        const o = pick(w.orders);
        if (o && r() < 0.3) toggleOrder(w, o.id);
        if (o && r() < 0.2) removeOrder(w, o.id);
      } else if (roll < 0.7) {
        const id = pick(SCHEME_ORDER)!;
        const rival = pick(Object.values(w.companies).filter((c) => c.id !== YOU));
        const shop = pick(w.parcels.filter((p) => p.tenant && p.tenant.op !== YOU));
        runScheme(w, YOU, id, { company: rival?.id ?? "", parcel: shop?.id } as Parameters<typeof runScheme>[3]);
      } else if (roll < 0.76) {
        if (r() < 0.5) borrow(w, Math.round(r() * 200000));
        else repay(w, Math.round(r() * you.cash));
      }
    }
    for (const d of w.decisions.slice()) decide(w, d.id, Math.floor(r() * 3));
    closeMonth(w);
    const e = invariants(w);
    if (e.length) {
      errs.push(...e.map((x) => `month ${w.month}: ${x}`));
      break;
    }
  }
  return errs;
}

describe("fuzz", () => {
  const bgs: Background[] = ["newcomer", "heir", "excop", "techbro"];
  test("random play keeps the world sane (story)", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = newStory(seed, bgs[seed % 4]);
      const errs = chaos(w, seed, 60);
      expect(errs.slice(0, 5), `seed ${seed}`).toEqual([]);
    }
  });

  test("random play keeps the world sane (sandbox)", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const w = newSandbox(seed, { rivals: 3, background: bgs[seed % 4]! });
      const errs = chaos(w, seed + 100, 72);
      expect(errs.slice(0, 5), `seed ${seed}`).toEqual([]);
    }
  });

  test("a chaotic save survives a round trip and replays identically", () => {
    const w = newStory(9);
    chaos(w, 9, 20);
    const copy = deserialize(serialize(w))!;
    expect(copy).not.toBeNull();
    expect(stateHash(copy)).toBe(stateHash(w));
    closeMonth(w);
    closeMonth(copy);
    expect(stateHash(copy)).toBe(stateHash(w));
  });
});
