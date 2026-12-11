import {
  billSupport,
  borrow,
  buyAtAsk,
  closeMonth,
  lobby,
  makeOffer,
  proposeBill,
  setStandingOffer,
  value,
  type World,
} from "../src/sim";

/** A scripted "good player": blitz near the shops, pass the noise bill, wait with a vulture offer. */
export function squeezeScript(w: World, months: number): void {
  borrow(w, 150000);
  for (const p of w.parcels.filter((q) => q.ask !== null && q.owner === "locals")) {
    if (Math.abs(p.x - 2) <= 1 && p.y >= 5) buyAtAsk(w, p.id);
  }
  proposeBill(w, "noise");
  const prime = w.parcels.find((p) => p.prime)!;
  for (let m = 0; m < months && !w.outcome; m++) {
    if (prime.owner === "ashcombe") setStandingOffer(w, prime.id, Math.round(value(w, prime) * 0.76));
    for (let k = 0; k < 2 && w.bill && !w.bill.result && billSupport(w).yes < 5; k++) {
      const target = w.councillors
        .filter((c) => c.buyable && (w.bill!.support[c.id] ?? 0) < 0.5)
        .sort((x, y) => (w.bill!.support[y.id] ?? 0) - (w.bill!.support[x.id] ?? 0))[0];
      if (target) lobby(w, target.id);
    }
    // Every 9 months while he's still standing, overpay for one more parcel next to his shops.
    if (m > 0 && m % 9 === 0 && w.companies.ashcombe.status === "healthy") {
      const shops = w.parcels.filter((p) => p.tenant?.op === "ashcombe");
      const next = w.parcels.find((p) => p.owner === "locals" && shops.some((s) => Math.max(Math.abs(s.x - p.x), Math.abs(s.y - p.y)) === 1));
      if (next) {
        const price = Math.round(value(w, next) * 1.3);
        // Only with spare cash: keep the credit line free so the standing offer can fire.
        if (w.companies.you.cash - price >= 60000) makeOffer(w, next.id, price);
      }
    }
    closeMonth(w);
  }
}

