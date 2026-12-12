import { describe, expect, test } from "vitest";
import { closeMonth, newSandbox, newStory, runScheme, stateHash, YOU } from "../src/sim";

describe("sandbox", () => {
  test("is deterministic for a seed", () => {
    const a = newSandbox(7, { rivals: 6, background: "newcomer" });
    const b = newSandbox(7, { rivals: 6, background: "newcomer" });
    for (let i = 0; i < 36; i++) {
      closeMonth(a);
      closeMonth(b);
    }
    expect(stateHash(a)).toBe(stateHash(b));
  });

  test("respects the rival count and gives rivals unique names", () => {
    for (const n of [1, 5, 10]) {
      const w = newSandbox(3, { rivals: n, background: "excop" });
      const rivals = w.order.filter((id) => id !== YOU).map((id) => w.companies[id]!);
      expect(rivals.length).toBe(n);
      expect(new Set(rivals.map((c) => c.boss)).size).toBe(n);
    }
  });

  test("rivals scheme against each other over ten years", () => {
    const w = newSandbox(11, { rivals: 8, background: "newcomer" });
    for (let i = 0; i < 120; i++) closeMonth(w);
    const dirty = w.order.filter((id) => id !== YOU && w.companies[id]!.ai && Object.keys(w.companies[id]!.grudges).length > 0);
    expect(dirty.length).toBeGreaterThan(0);
  });
});

describe("schemes", () => {
  test("a smear costs cash, raises heat and cuts the target's sales", () => {
    const w = newStory(2);
    const shop = w.parcels.find((p) => p.tenant?.op === "ashcombe")!;
    const you = w.companies[YOU]!;
    const cash = you.cash;
    const r = runScheme(w, YOU, "smear", { parcel: shop.id });
    expect(r.ok).toBe(true);
    expect(you.cash).toBe(cash - 8000);
    expect(you.heat).toBeCloseTo(7);
    expect(shop.mods[0]!.mult).toBe(0.85);
    expect(runScheme(w, YOU, "smear", { parcel: shop.id }).ok).toBe(false);
  });

  test("high heat brings audits and fines", () => {
    const w = newStory(4);
    const you = w.companies[YOU]!;
    you.heat = 95;
    you.evidence = [1, 2, 3].map((m) => ({ scheme: "mould" as const, month: m, against: "ashcombe" }));
    const cash = you.cash;
    for (let i = 0; i < 12 && you.evidence.length === 3; i++) {
      you.heat = 95;
      closeMonth(w);
    }
    expect(you.evidence.length).toBeLessThan(3);
    expect(you.cash).toBeLessThan(cash);
  });
});
