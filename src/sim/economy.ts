// Valuation, comps, sales and company accounts. Formulas follow the design
// doc (section 04): V = F x (1 + C), comps ripple and fade, assessed value lags.

import type { Company, CompanyId, MonthLedger, OwnerId, Parcel, Status, Use, World } from "./types";

export const B = {
  compFade: 0.92,
  compSaleCap: 0.3,
  compMin: -0.4,
  compMax: 0.6,
  ripple: [1, 0.5, 0.3, 0.15] as const,
  rippleDistrict: 0.05,
  rentStepCap: 1.2,
  yield: { housing: 0.06, retail: 0.075, office: 0.065 } as Record<Use, number>,
  afford: { housing: 0.25, retail: 0.3, office: 0.25 } as Record<Use, number>,
  revBase: { housing: 9000, retail: 11000, office: 12000 } as Record<Use, number>,
  taxRate: 0.024,
  upkeepRate: 0.012,
  inflation: 1.002,
  wageComp: 0.5,
  baseRate: 0.06,
  heatDecay: 2,
};

export function desirMult(d: number): number {
  return 0.6 + (0.8 * d) / 100;
}

/** Fundamental value F. */
export function fundamental(w: World, p: Parcel): number {
  return p.land * w.demand * desirMult(p.desir[p.use]) * w.priceLevel;
}

/** Market value V = F x (1 + C). */
export function value(w: World, p: Parcel): number {
  return fundamental(w, p) * (1 + p.comp);
}

export function marketRent(w: World, p: Parcel): number {
  return (value(w, p) * B.yield[p.use]) / 12;
}

export function potentialRevenue(w: World, p: Parcel): number {
  return B.revBase[p.use] * desirMult(p.desir[p.use]) * w.demand * w.priceLevel;
}

export function tenantRevenue(w: World, p: Parcel): number {
  return p.tenant ? p.tenant.scale * potentialRevenue(w, p) : 0;
}

export function rentBurden(w: World, p: Parcel): number {
  const rev = tenantRevenue(w, p);
  return rev > 0 ? p.rent / rev : 0;
}

export function avgComp(w: World): number {
  let s = 0;
  for (const p of w.parcels) s += p.comp;
  return s / w.parcels.length;
}

export function wageIndex(w: World): number {
  return 1 + B.wageComp * avgComp(w);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(a: Parcel, b: Parcel): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

export function owned(w: World, who: OwnerId): Parcel[] {
  return w.parcels.filter((p) => p.owner === who);
}

export function portfolioValue(w: World, who: OwnerId): number {
  let s = 0;
  for (const p of w.parcels) if (p.owner === who) s += value(w, p);
  return s;
}

export function netWorth(w: World, id: CompanyId): number {
  const c = w.companies[id];
  return c.cash + portfolioValue(w, id) - c.debt;
}

export type Grade = "A" | "B" | "C" | "D";

export function creditGrade(w: World, id: CompanyId): Grade {
  const c = w.companies[id];
  const v = portfolioValue(w, id);
  if (c.status === "default" || c.status === "bankrupt") return "D";
  const ltv = v > 0 ? c.debt / v : c.debt > 0 ? 9 : 0;
  if (ltv <= 0.5) return "A";
  if (ltv <= 0.6) return "B";
  if (ltv <= 0.7) return "C";
  return "D";
}

const SPREAD: Record<Grade, number> = { A: 0.01, B: 0.025, C: 0.05, D: 0.08 };

export function interestRate(w: World, id: CompanyId): number {
  return w.baseRate + SPREAD[creditGrade(w, id)];
}

/** How much more a company can borrow (70% loan-to-value ceiling). */
export function creditLimit(w: World, id: CompanyId): number {
  const c = w.companies[id];
  if (c.status === "default" || c.status === "bankrupt") return 0;
  return Math.max(0, 0.7 * portfolioValue(w, id) - c.debt);
}

const OWNER_LABEL: Record<OwnerId, string> = { you: "Your", ashcombe: "Ashcombe's", locals: "A local" };

/**
 * Transfer a parcel at `price`. Records the sale as a comparable and
 * ripples the premium through the district.
 */
export function sell(w: World, p: Parcel, buyer: OwnerId, price: number, how: string): void {
  const v = value(w, p);
  const seller = p.owner;
  if (seller !== "locals") {
    const c = w.companies[seller];
    // Pay down the share of debt secured on this parcel.
    const pv = portfolioValue(w, seller);
    const payoff = pv > 0 ? Math.min(c.debt, (c.debt * v) / pv) : 0;
    c.debt -= payoff;
    c.cash += price - payoff;
  }
  if (buyer !== "locals") w.companies[buyer].cash -= price;

  p.owner = buyer;
  p.ask = null;
  p.frozenUntil = 0;
  // A company buying the parcel it already operates on stops paying itself rent.
  w.offers = w.offers.filter((o) => o.parcel !== p.id);

  const c = clamp(price / v - 1, -B.compSaleCap, B.compSaleCap);
  const pct = Math.round((price / v) * 100);
  const text = `${OWNER_LABEL[buyer]} ${how} at ${p.code} at ${pct}% of value`;
  for (const q of w.parcels) {
    const d = dist(p, q);
    let delta: number;
    if (d === 0) delta = (1 + q.comp) * (1 + c) - 1 - q.comp;
    else if (d < B.ripple.length) delta = c * B.ripple[d]!;
    else delta = c * B.rippleDistrict;
    const before = q.comp;
    q.comp = clamp(q.comp + delta, B.compMin, B.compMax);
    const applied = q.comp - before;
    if (Math.abs(applied) >= 0.004) {
      q.causes.unshift({ month: w.month, delta: applied, text });
      if (q.causes.length > 6) q.causes.length = 6;
    }
  }
}

export function emptyLedger(month: number): MonthLedger {
  return { month, rentIn: 0, revenue: 0, rentOut: 0, wages: 0, tax: 0, upkeep: 0, interest: 0, estate: 0, other: 0, net: 0, cash: 0 };
}

/** Compute one month of accounts for a company without applying it. */
export function monthAccounts(w: World, c: Company): MonthLedger {
  const l = emptyLedger(w.month);
  let shops = 0;
  for (const p of w.parcels) {
    const t = p.tenant;
    if (p.owner === c.id) {
      l.tax += (p.assessed * B.taxRate) / 12;
      l.upkeep += (value(w, p) * B.upkeepRate) / 12;
      if (t && t.op !== c.id) l.rentIn += p.rent;
    }
    if (t && t.op === c.id) {
      shops++;
      l.revenue += tenantRevenue(w, p);
      if (p.owner !== c.id) l.rentOut += p.rent;
    }
  }
  l.wages = shops > 0 ? c.wages * wageIndex(w) * w.priceLevel : 0;
  l.interest = (c.debt * interestRate(w, c.id)) / 12;
  l.estate = c.allowance;
  l.other = c.pendingOther;
  l.net = l.rentIn + l.revenue - l.rentOut - l.wages - l.tax - l.upkeep - l.interest - l.estate + l.other;
  return l;
}

/** Average net over the last n closed months (falls back to a projection). */
export function avgNet(w: World, c: Company, n = 3): number {
  const recent = c.ledger.slice(-n);
  if (recent.length === 0) return monthAccounts(w, c).net;
  let s = 0;
  for (const l of recent) s += l.net - l.other;
  return s / recent.length;
}

/** Months of cash left at the recent burn rate (Infinity if profitable). */
export function runway(w: World, c: Company): number {
  const net = avgNet(w, c);
  if (net >= 0) return Infinity;
  return Math.max(0, c.cash) / -net;
}

export function statusFor(w: World, c: Company): Status {
  if (c.status === "bankrupt") return "bankrupt";
  if (c.cash < 0) return c.missed >= 3 ? "bankrupt" : "default";
  const r = runway(w, c);
  if (r < 2) return "distressed";
  if (r < 6) return "strained";
  return "healthy";
}
