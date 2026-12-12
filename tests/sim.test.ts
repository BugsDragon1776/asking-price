import { describe, expect, test } from "vitest";
import {
  B,
  billSupport,
  closeMonth,
  deserialize,
  makeOffer,
  marketRent,
  newWorld,
  parcelAt,
  proposeBill,
  serialize,
  stateHash,
  value,
} from "../src/sim";
import { squeezeScript } from "./script";

describe("determinism", () => {
  test("same seed and actions give the same state", () => {
    const a = newWorld(42);
    const b = newWorld(42);
    squeezeScript(a, 24);
    squeezeScript(b, 24);
    expect(stateHash(a)).toBe(stateHash(b));
  });

  test("different seeds differ", () => {
    expect(stateHash(newWorld(1))).not.toBe(stateHash(newWorld(2)));
  });

  test("save and load mid-game continues identically", () => {
    const a = newWorld(7);
    squeezeScript(a, 6);
    const b = deserialize(serialize(a))!;
    for (let i = 0; i < 12; i++) {
      closeMonth(a);
      closeMonth(b);
    }
    expect(stateHash(b)).toBe(stateHash(a));
  });

  test("rejects saves from another version", () => {
    const s = serialize(newWorld(1)).replace('"version":4', '"version":999');
    expect(deserialize(s)).toBeNull();
    expect(deserialize("not json")).toBeNull();
  });
});

describe("comps", () => {
  test("paying over value ripples outward and fades", () => {
    const w = newWorld(3);
    const target = parcelAt(w, 2, 5)!;
    const n1 = parcelAt(w, 3, 5)!;
    const n2 = parcelAt(w, 4, 5)!;
    const far = parcelAt(w, 5, 0)!;
    const v = value(w, target);
    w.companies.you.cash = 10_000_000;
    const r = makeOffer(w, target.id, v * 1.2);
    expect(r.ok).toBe(true);
    expect(value(w, target)).toBeCloseTo(v * 1.2, -2);
    expect(n1.comp).toBeCloseTo(0.1, 5);
    expect(n2.comp).toBeCloseTo(0.06, 5);
    expect(far.comp).toBeCloseTo(0.01, 5);
    expect(n1.causes[0]!.text).toContain(target.code);
    closeMonth(w);
    expect(n1.comp).toBeCloseTo(0.1 * B.compFade, 5);
  });

  test("a single sale moves the premium at most 30%", () => {
    const w = newWorld(3);
    const p = parcelAt(w, 0, 9)!;
    w.companies.you.cash = 10_000_000;
    makeOffer(w, p.id, value(w, p) * 3);
    expect(p.comp).toBeCloseTo(0.3, 5);
  });
});

describe("rent", () => {
  test("renewal follows market but rises at most 20%", () => {
    const w = newWorld(5);
    const p = w.parcels.find((q) => q.owner === "locals" && q.tenant?.op === "locals")!;
    p.comp = 0.6;
    const old = p.rent;
    while (w.month % 6 !== (p.leasePhase + 5) % 6) closeMonth(w);
    const before = p.rent;
    expect(before).toBe(old);
    closeMonth(w);
    if (p.tenant) expect(p.rent).toBeLessThanOrEqual(before * 1.2 + 1e-6);
    expect(marketRent(w, p)).toBeGreaterThan(before);
  });
});

describe("balance", () => {
  test("left alone, Ashcombe stays healthy", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = newWorld(seed);
      let healthy = 0;
      for (let m = 0; m < 60; m++) {
        closeMonth(w);
        if (w.companies.ashcombe.status === "healthy") healthy++;
      }
      expect(healthy, `seed ${seed}`).toBeGreaterThanOrEqual(55);
      expect(w.outcome).toBe("timeout");
    }
  });

  test("the scripted squeeze usually wins the building", () => {
    let wins = 0;
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
    for (const seed of seeds) {
      const w = newWorld(seed);
      squeezeScript(w, 60);
      if (w.outcome === "won-lot") wins++;
      expect(w.outcome, `seed ${seed}`).not.toBe("lost-bankrupt");
    }
    // First-pass tuning: a simple script should win about half the time.
    expect(wins).toBeGreaterThanOrEqual(4);
  });

  test("the noise bill needs whipping: unlobbied it fails", () => {
    const w = newWorld(1);
    proposeBill(w, "noise");
    for (let m = 0; m < 3; m++) closeMonth(w);
    expect(w.bill!.result).toBe("failed");
    expect(billSupport(w).yes).toBeLessThan(4);
  });
});
