import { describe, expect, test } from "vitest";
import {
  BIZ,
  YOU,
  applyRezone,
  buyShortfall,
  closeMonth,
  convert,
  crewNeed,
  newSandbox,
  newStory,
  runScheme,
  setOutput,
  setStaff,
  strike,
  type World,
} from "../src/sim";

function millOf(w: World) {
  return w.parcels.find((p) => p.tenant?.name === "Ashcombe Mills")!;
}

function yourGarmentWorks(w: World) {
  const you = w.companies[YOU]!;
  you.cash = 5e6;
  const p = w.parcels.filter((q) => q.zone === "ind" && !q.works).sort((a, b) => b.sqft - a.sqft)[0]!;
  p.owner = YOU;
  buyShortfall(w, BIZ.garment.mats);
  expect(convert(w, p.id, "garment").ok).toBe(true);
  for (let m = 0; m < 3; m++) closeMonth(w);
  expect(p.works?.kind).toBe("garment");
  return p;
}

describe("industry", () => {
  test("Ashcombe runs a stingy family mill with a shaky crew", () => {
    const w = newStory(1);
    const mill = millOf(w);
    expect(mill.works!.kind).toBe("garment");
    expect(mill.works!.staff).toBeLessThan(crewNeed(mill, mill.works!));
    for (let m = 0; m < 6; m++) closeMonth(w);
    expect(mill.works!.morale).toBeLessThan(52);
    expect(mill.works!.hist.at(-1)!.profit).toBeGreaterThan(0);
  });

  test("a strike at your garment works can spread to Ashcombe Mills", () => {
    let spread = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const w = newStory(seed);
      const p = yourGarmentWorks(w);
      strike(w, p, p.works!, null);
      if (millOf(w).works!.strikeUntil > w.month) spread++;
    }
    // 55% per shaky works: most runs, not all.
    expect(spread).toBeGreaterThanOrEqual(3);
    expect(spread).toBeLessThanOrEqual(9);
  });

  test("a union organiser can tip a shaky crew into a strike", () => {
    let struck = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const w = newStory(seed);
      w.companies[YOU]!.cash = 1e6;
      const mill = millOf(w);
      const r = runScheme(w, YOU, "agitator", { parcel: mill.id });
      expect(r.ok, r.msg).toBe(true);
      if (mill.works!.strikeUntil > w.month) struck++;
    }
    expect(struck).toBeGreaterThan(0);
  });

  test("running at lower output needs fewer staff, and short-staffing still angers them", () => {
    const w = newStory(2);
    const p = yourGarmentWorks(w);
    const full = crewNeed(p, p.works!);
    setOutput(w, p.id, 0.6, 0.9);
    const part = crewNeed(p, p.works!);
    expect(part).toBeLessThan(full);
    setStaff(w, p.id, part, 1);
    for (let m = 0; m < 6; m++) closeMonth(w);
    expect(p.works!.morale).toBeGreaterThan(55);
  });

  test("rezoning goes to committee and resolves", () => {
    let approved = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = newStory(seed);
      w.companies[YOU]!.cash = 1e6;
      const p = w.parcels.find((q) => q.owner === YOU)!;
      expect(applyRezone(w, p.id, "com", seed % 2 === 0).ok).toBe(true);
      expect(applyRezone(w, p.id, "ind", false).ok).toBe(false);
      for (let m = 0; m < 2; m++) closeMonth(w);
      expect(p.rezone).toBeUndefined();
      if (p.zone === "com") approved++;
    }
    expect(approved).toBeGreaterThan(2);
    expect(approved).toBeLessThan(12);
  });

  test("sandbox rivals open factories over time", () => {
    let works = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const w = newSandbox(seed, { rivals: 4, background: "newcomer" });
      for (let m = 0; m < 48; m++) closeMonth(w);
      works += w.parcels.filter((p) => p.works && p.tenant?.op !== YOU && p.tenant?.op !== "locals").length;
    }
    expect(works).toBeGreaterThan(1);
  });
});
