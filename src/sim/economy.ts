// Valuation, comps, sales and company accounts. Formulas follow the design
// doc (section 04): V = F x (1 + C), comps ripple and fade, assessed value lags.

import { inputMult } from "./market";
import { LOCALS, YOU, type Company, type CompanyId, type MonthLedger, type OwnerId, type Parcel, type Status, type Use, type World } from "./types";

export const B = {
  compFade: 0.92,
  compSaleCap: 0.3,
  compMin: -0.4,
  compMax: 0.6,
  ripple: [1, 0.5, 0.3, 0.15] as const,
  rippleDistrict: 0.05,
  rentStepCap: 1.2,
  yield: { housing: 0.06, retail: 0.075, office: 0.065, industry: 0.08 } as Record<Use, number>,
  afford: { housing: 0.25, retail: 0.3, office: 0.25, industry: 0.3 } as Record<Use, number>,
  revBase: { housing: 9000, retail: 11000, office: 12000, industry: 10000 } as Record<Use, number>,
  taxRate: 0.024,
  upkeepRate: 0.012,
  inflation: 1.002,
  wageComp: 0.5,
  baseRate: 0.06,
  heatDecay: 2,
  lawyersFee: 6000,
  prFee: 5000,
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
  return fundamental(w, p) * (1 + p.comp) + (p.fitout ?? 0) * w.priceLevel;
}

export function marketRent(w: World, p: Parcel): number {
  return (value(w, p) * B.yield[p.use]) / 12;
}

export function potentialRevenue(w: World, p: Parcel): number {
  return B.revBase[p.use] * desirMult(p.desir[p.use]) * w.demand * w.priceLevel;
}

/** Combined effect of smears, inspections and the like on this parcel's business. */
export function revenueMod(w: World, p: Parcel): number {
  let m = 1;
  for (const x of p.mods) if (x.until > w.month) m *= x.mult;
  return m;
}

/** Low public approval hurts the businesses a company runs. */
export function approvalMult(c: Company | undefined): number {
  if (!c) return 1;
  return c.approval >= 50 ? 1 : 0.8 + (0.4 * c.approval) / 100;
}

export function tenantRevenue(w: World, p: Parcel): number {
  if (!p.tenant) return 0;
  if (p.works) return p.works.hist[p.works.hist.length - 1]?.sales ?? 0;
  const opCo = p.tenant.op !== LOCALS ? w.companies[p.tenant.op] : undefined;
  return p.tenant.scale * potentialRevenue(w, p) * revenueMod(w, p) * approvalMult(opCo) * inputMult(w, p);
}

/** Rent actually paid this month (after rent-free and payment-plan deals). */
export function rentPaid(w: World, p: Parcel): number {
  const t = p.tenant;
  if (!t) return 0;
  if (t.freeUntil !== undefined && t.freeUntil > w.month) return 0;
  if (t.halfUntil !== undefined && t.halfUntil > w.month) return p.rent / 2;
  return p.rent;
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

export function shopsOf(w: World, who: CompanyId): Parcel[] {
  return w.parcels.filter((p) => p.tenant?.op === who);
}

export function portfolioValue(w: World, who: OwnerId): number {
  let s = 0;
  for (const p of w.parcels) if (p.owner === who) s += value(w, p);
  return s;
}

export function netWorth(w: World, id: CompanyId): number {
  const c = w.companies[id]!;
  return c.cash + portfolioValue(w, id) - c.debt;
}

export function rivals(w: World): Company[] {
  return w.order.filter((id) => id !== YOU).map((id) => w.companies[id]!);
}

export function alive(c: Company): boolean {
  return c.status !== "bankrupt";
}

export function label(w: World, who: OwnerId): string {
  if (who === LOCALS) return "A local owner";
  if (who === YOU) return "You";
  return w.companies[who]?.short ?? who;
}

export type Grade = "A" | "B" | "C" | "D";

export function creditGrade(w: World, id: CompanyId): Grade {
  const c = w.companies[id]!;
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
  const c = w.companies[id]!;
  const bump = c.rateBumpUntil > w.month ? c.rateBump : 0;
  return w.baseRate + SPREAD[creditGrade(w, id)] + bump;
}

/** How much more a company can borrow (70% loan-to-value ceiling). */
export function creditLimit(w: World, id: CompanyId): number {
  const c = w.companies[id]!;
  if (c.status === "default" || c.status === "bankrupt") return 0;
  return Math.max(0, 0.7 * portfolioValue(w, id) - c.debt);
}

/**
 * Transfer a parcel at `price`. Records the sale as a comparable and
 * ripples the premium through the district.
 */
/** Agent's fee on every sale, and stamp duty on every purchase. Flipping has a cost. */
export const SELL_FEE = 0.03;
export const BUY_DUTY = 0.015;

export function sell(w: World, p: Parcel, buyer: OwnerId, price: number, how: string): void {
  const v = value(w, p);
  const seller = p.owner;
  if (seller !== LOCALS) {
    const c = w.companies[seller]!;
    // Pay down the share of debt secured on this parcel.
    const pv = portfolioValue(w, seller);
    const payoff = pv > 0 ? Math.min(c.debt, (c.debt * v) / pv) : 0;
    c.debt -= payoff;
    // The agent takes their cut.
    c.cash += price * (1 - SELL_FEE) - payoff;
  }
  if (buyer !== LOCALS) w.companies[buyer]!.cash -= price * (1 + BUY_DUTY);

  if (p.works && p.tenant?.op === seller) {
    p.tenant.op = buyer;
    if (buyer === LOCALS) p.tenant.name = p.tenant.name.replace(/^\S+/, "Brasswick");
  }
  p.owner = buyer;
  p.ask = null;
  p.frozenUntil = 0;
  w.offers = w.offers.filter((o) => o.parcel !== p.id);

  const c = clamp(price / v - 1, -B.compSaleCap, B.compSaleCap);
  const pct = Math.round((price / v) * 100);
  const who = buyer === LOCALS ? "A local" : buyer === YOU ? "Your" : `${label(w, buyer)}'s`;
  const text = `${who} ${how} at ${p.code} at ${pct}% of value`;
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
  return { month, rentIn: 0, revenue: 0, rentOut: 0, wages: 0, tax: 0, upkeep: 0, interest: 0, estate: 0, services: 0, other: 0, supplies: 0, net: 0, cash: 0 };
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
      if (t && t.op !== c.id) l.rentIn += rentPaid(w, p);
    }
    if (t && t.op === c.id) {
      if (!p.works) shops++;
      if (!p.works) l.revenue += tenantRevenue(w, p);
      if (p.owner !== c.id) l.rentOut += rentPaid(w, p);
    }
  }
  l.wages = shops > 0 ? c.wages * wageIndex(w) * w.priceLevel : 0;
  l.interest = (c.debt * interestRate(w, c.id)) / 12;
  l.estate = c.allowance;
  l.services = (c.lawyers ? B.lawyersFee : 0) + (c.pr ? B.prFee : 0);
  l.other = c.pendingOther;
  if (c.works) {
    l.revenue += c.works.sales;
    l.wages += c.works.wages;
    l.supplies += c.works.supplies;
  }
  l.net = l.rentIn + l.revenue - l.rentOut - l.wages - l.tax - l.upkeep - l.interest - l.estate - l.services - l.supplies + l.other;
  return l;
}

/** Average operating net over the last n closed months (falls back to a projection). */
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

/** One-off spending: leaves cash now, shows as "other" on this month's ledger. */
export function spend(c: Company, amount: number): void {
  c.cash -= amount;
  c.pendingOther -= amount;
}

/** Does `viewer` have insider intel on `target` right now? */
export function hasIntel(w: World, viewer: CompanyId, target: CompanyId): boolean {
  return (w.companies[viewer]?.intel[target] ?? -1) > w.month;
}
