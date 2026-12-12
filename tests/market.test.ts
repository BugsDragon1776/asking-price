import { describe, expect, test } from "vitest";
import { YOU, buyGoods, closeMonth, haul, inputMult, newSandbox, newStory, quotes, sellGoods, layout, parcelTile } from "../src/sim";

describe("market", () => {
  test("every good has at least two supply houses", () => {
    for (const w of [newStory(1), newSandbox(2, { rivals: 4, background: "newcomer" })]) {
      for (const g of ["timber", "bricks", "steel", "glass", "concrete", "linen", "coffee", "flour", "produce", "fuel"] as const) {
        expect(quotes(w, w.companies[YOU]!, g).length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  test("supply houses sit on open ground, off the district and roads", () => {
    const w = newSandbox(5, { rivals: 6, background: "newcomer" });
    const L = layout(w);
    const taken = new Set(w.parcels.map((p) => { const t = parcelTile(w, p); return `${t.tx},${t.ty}`; }));
    for (const s of w.sites) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const k = `${s.tx + dx},${s.ty + dy}`;
      expect(taken.has(k)).toBe(false);
      expect(L.ground[(s.ty + dy) * L.W + s.tx + dx]).toBe("grass");
    }
  });

  test("delivered price adds hauling by distance", () => {
    const w = newStory(1);
    const you = w.companies[YOU]!;
    for (const q of quotes(w, you, "steel")) expect(q.delivered).toBeCloseTo(q.ask + haul(w, "steel", q.dist, 1));
  });

  test("buying a house out raises its price; selling back loses money", () => {
    const w = newStory(1);
    const you = w.companies[YOU]!;
    you.cash = 1e6;
    const q0 = quotes(w, you, "coffee")[0]!;
    const r = buyGoods(w, YOU, q0.site.id, "coffee", Math.floor(q0.stock * 0.6));
    expect(r.ok).toBe(true);
    const q1 = quotes(w, you, "coffee").find((q) => q.site.id === q0.site.id)!;
    expect(q1.ask).toBeGreaterThan(q0.ask * 1.3);
    const cash = you.cash;
    const qty = you.inventory.coffee!.qty;
    expect(sellGoods(w, YOU, q0.site.id, "coffee", qty).ok).toBe(true);
    expect(you.inventory.coffee).toBeUndefined();
    expect(you.cash - cash).toBeLessThan(qty * you.cash);
  });

  test("cornering linen raises clothing prices, which hurts clothes shops", () => {
    const w = newStory(1);
    const you = w.companies[YOU]!;
    you.cash = 1e8;
    for (let i = 0; i < 12; i++) w.parcels.find((p) => p.owner === "locals" && p.use === "housing")!.owner = YOU; // more storage
    const hatter = w.parcels.find((p) => p.tenant?.name.includes("Hatters"))!;
    const before = inputMult(w, hatter);
    const mill = w.parcels.find((p) => p.tenant?.name === "Ashcombe Mills")!;
    closeMonth(w);
    const made0 = mill.works!.hist.at(-1)!.made;
    for (let m = 0; m < 5; m++) {
      for (const s of w.sites) if (s.goods.linen) buyGoods(w, YOU, s.id, "linen", Math.floor(s.goods.linen.stock * 0.85), true);
      closeMonth(w);
    }
    expect(w.priceIndex.linen!).toBeGreaterThan(1.8);
    expect(w.priceIndex.clothing!).toBeGreaterThan(1.08);
    // The rival's garment mill can't get the linen either.
    expect(mill.works!.hist.at(-1)!.made).toBeLessThan(made0 * 0.6);
    expect(inputMult(w, hatter)).toBeLessThan(before - 0.03);
  });
});
