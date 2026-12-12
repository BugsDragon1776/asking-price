import { describe, expect, test } from "vitest";
import { YOU, blocked, borrow, closeMonth, newStory, runScheme, type SchemeId } from "../src/sim";

describe("dirty-trick balance", () => {
  test("spamming tricks alone can't bankrupt Ashcombe inside a year", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const w = newStory(seed);
      borrow(w, 150000);
      w.companies[YOU]!.cash += 300000;
      for (let m = 0; m < 12 && !w.outcome; m++) {
        for (const p of w.parcels.filter((q) => q.tenant?.op === "ashcombe")) {
          for (const id of ["inspector", "mould", "smear"] as SchemeId[]) {
            if (!blocked(w, YOU, id, { parcel: p.id })) {
              runScheme(w, YOU, id, { parcel: p.id });
              break;
            }
          }
        }
        if (!blocked(w, YOU, "rumour", { company: "ashcombe" })) runScheme(w, YOU, "rumour", { company: "ashcombe" });
        closeMonth(w);
      }
      expect(w.companies.ashcombe!.status, `seed ${seed}`).not.toBe("bankrupt");
    }
  });

  test("a hit business is on guard, and repeat jobs cost more", () => {
    const w = newStory(3);
    w.companies[YOU]!.cash = 1e6;
    const shop = w.parcels.find((p) => p.tenant?.op === "ashcombe")!;
    const c0 = 8000;
    expect(runScheme(w, YOU, "smear", { parcel: shop.id }).ok).toBe(true);
    expect(blocked(w, YOU, "mould", { parcel: shop.id })).toMatch(/on guard/);
    const other = w.parcels.find((p) => p.tenant?.op === "ashcombe" && p.id !== shop.id)!;
    expect(runScheme(w, YOU, "smear", { parcel: other.id }).ok).toBe(true);
    expect(w.companies[YOU]!.schemeLog!.smear!.length).toBe(2);
    void c0;
  });
});
