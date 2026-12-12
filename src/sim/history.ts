// Monthly history for the "tap any number" graphs.

import { netWorth, tenantRevenue, value } from "./economy";
import { GOOD_ORDER } from "./market";
import type { World } from "./types";

const KEEP = 36;

function push(a: number[], v: number): void {
  a.push(Math.round(v * 1000) / 1000);
  if (a.length > KEEP) a.shift();
}

export function recordHistory(w: World): void {
  const h = (w.hist ??= { demand: [], prices: [], rate: [], idx: {} });
  push(h.demand, w.demand);
  push(h.prices, w.priceLevel);
  push(h.rate, w.baseRate);
  for (const g of GOOD_ORDER) push((h.idx[g] ??= []), w.priceIndex?.[g] ?? 1);
  for (const p of w.parcels) {
    const ph = (p.hist ??= { v: [], rev: [], rent: [] });
    push(ph.v, value(w, p));
    push(ph.rev, tenantRevenue(w, p));
    push(ph.rent, p.tenant ? p.rent : 0);
  }
  for (const id of w.order) {
    const c = w.companies[id]!;
    const l = c.ledger[c.ledger.length - 1];
    if (!l || l.month !== w.month) continue;
    l.worth = Math.round(netWorth(w, id));
    l.heat = Math.round(c.heat);
    l.approval = Math.round(c.approval);
    l.debt = Math.round(c.debt);
  }
}
