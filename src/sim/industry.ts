// Businesses you run: factories on industrial land and shops on commercial
// land. Each has staff, pay and morale. Short-staff it and the crew works
// harder for a while, then grumbles, meets, votes, and walks out. Strikes
// spread through a trade: every shaky workplace in it, and the supply
// houses that sell its goods.
//
// Also here: conversions (change what a parcel is used for, within its
// zone, paying in cash and building materials) and standing deliveries.

import { clamp, label, potentialRevenue, revenueMod, approvalMult, spend, value as valueOf, wageIndex } from "./economy";
import { GOODS, ask, bid, buyGoods, haul, price, quotes, sellGoods, siteDist, units, storageCap, storageUsed, type Good } from "./market";
import { emit, say } from "./news";
import { chance, next } from "./rng";
import { LOCALS, YOU, type BizKind, type Company, type Order, type Parcel, type Use, type Works, type World, type Zone } from "./types";

// ---------------------------------------------------------------- data

export interface BizDef {
  id: BizKind;
  name: string;
  /** Factory: makes goods from goods. Shop: sells to the public. */
  type: "factory" | "shop";
  zone: Zone;
  use: Use;
  /** Default trading name. */
  title: string;
  /** Factories: what it makes and what one unit takes. */
  out?: Good;
  recipe: Partial<Record<Good, number>>;
  /** Factories: units a month at full staff for 10,000 sq ft. */
  rate?: number;
  /** Staff recommended per 1,000 sq ft. */
  staffPer1k: number;
  minSqft: number;
  /** Fit-out: cash for labour and kit, plus building materials. */
  cash: number;
  mats: Partial<Record<Good, number>>;
  months: number;
  /** The trade it belongs to, for spreading strikes. */
  trade: string;
  blurb: string;
}

export const BIZ: Record<BizKind, BizDef> = {
  papermill: {
    id: "papermill", name: "Paper mill", type: "factory", zone: "ind", use: "industry", title: "Paper Mill",
    out: "paper" as Good, recipe: { timber: 0.15, fuel: 0.05 }, rate: 120, staffPer1k: 0.22, minSqft: 12000,
    cash: 55000, mats: { steel: 20, bricks: 40, concrete: 30 }, months: 3, trade: "paper",
    blurb: "Pulps timber into paper. Every office in town gets through it.",
  },
  garment: {
    id: "garment", name: "Garment works", type: "factory", zone: "ind", use: "industry", title: "Garment Works",
    out: "clothing" as Good, recipe: { linen: 1.2, fuel: 0.02 }, rate: 85, staffPer1k: 0.3, minSqft: 9000,
    cash: 40000, mats: { timber: 20, glass: 20, steel: 6 }, months: 2, trade: "clothing",
    blurb: "Cuts and sews linen into clothes for every boutique and hatter.",
  },
  bakery: {
    id: "bakery", name: "Bakery plant", type: "factory", zone: "ind", use: "industry", title: "Bread Plant",
    out: "bread" as Good, recipe: { flour: 0.5, fuel: 0.05 }, rate: 300, staffPer1k: 0.25, minSqft: 9000,
    cash: 45000, mats: { bricks: 50, steel: 10, concrete: 20 }, months: 2, trade: "bread",
    blurb: "Ovens running all night. Grocers, cafés and diners buy the bread.",
  },
  furniture: {
    id: "furniture", name: "Furniture works", type: "factory", zone: "ind", use: "industry", title: "Furniture Works",
    out: "furniture" as Good, recipe: { timber: 0.7, steel: 0.05, linen: 0.25 }, rate: 35, staffPer1k: 0.25, minSqft: 15000,
    cash: 50000, mats: { timber: 30, steel: 15, concrete: 20 }, months: 3, trade: "furniture",
    blurb: "Sofas, desks and wardrobes. Pricey to haul; offices and flats need them.",
  },
  cafe: { id: "cafe", name: "Café", type: "shop", zone: "com", use: "retail", title: "Coffee Co.", recipe: { coffee: 0.22, bread: 0.06 } as Partial<Record<Good, number>>, staffPer1k: 1.3, minSqft: 1200, cash: 18000, mats: { glass: 10, timber: 10 }, months: 1, trade: "hospitality", blurb: "Flat whites at a mark-up. Lives on coffee and bread." },
  bakeshop: { id: "bakeshop", name: "Bakery", type: "shop", zone: "com", use: "retail", title: "Bakehouse", recipe: { flour: 0.28, fuel: 0.05 }, staffPer1k: 1.4, minSqft: 1200, cash: 20000, mats: { bricks: 20, glass: 6 }, months: 1, trade: "bread", blurb: "Bakes its own. Feels every rise in flour." },
  boutique: { id: "boutique", name: "Boutique", type: "shop", zone: "com", use: "retail", title: "Outfitters", recipe: { clothing: 0.32 } as Partial<Record<Good, number>>, staffPer1k: 1.0, minSqft: 1500, cash: 16000, mats: { glass: 12, timber: 8 }, months: 1, trade: "clothing", blurb: "Buys clothes wholesale. Own a garment works and stock it yourself." },
  grocer: { id: "grocer", name: "Grocer", type: "shop", zone: "com", use: "retail", title: "Provisions", recipe: { produce: 0.24, bread: 0.06 } as Partial<Record<Good, number>>, staffPer1k: 1.2, minSqft: 1800, cash: 14000, mats: { timber: 12, glass: 6 }, months: 1, trade: "hospitality", blurb: "Thin margins, steady trade." },
  diner: { id: "diner", name: "Diner", type: "shop", zone: "com", use: "retail", title: "Diner", recipe: { produce: 0.2, bread: 0.05, fuel: 0.04 } as Partial<Record<Good, number>>, staffPer1k: 1.5, minSqft: 1500, cash: 22000, mats: { steel: 6, glass: 8, timber: 8 }, months: 1, trade: "hospitality", blurb: "Late nights, big plates, bigger wage bill." },
  furnishop: { id: "furnishop", name: "Furniture showroom", type: "shop", zone: "com", use: "retail", title: "Interiors", recipe: { furniture: 0.35 } as Partial<Record<Good, number>>, staffPer1k: 0.6, minSqft: 2500, cash: 15000, mats: { glass: 15, timber: 6 }, months: 1, trade: "furniture", blurb: "Big floor, few staff, chunky mark-ups." },
};

export const FACTORIES: BizKind[] = ["papermill", "garment", "bakery", "furniture"];
export const SHOPS: BizKind[] = ["cafe", "bakeshop", "boutique", "grocer", "diner", "furnishop"];

/** Plain conversions that you rent out to local tenants afterwards. */
export const PLAIN: Record<Zone, { use: Use; name: string; cash: number; mats: Partial<Record<Good, number>>; months: number }[]> = {
  res: [{ use: "housing", name: "Flats", cash: 30000, mats: { bricks: 40, timber: 20, glass: 10, furniture: 6 } as Partial<Record<Good, number>>, months: 2 }],
  com: [
    { use: "retail", name: "Shop units", cash: 22000, mats: { glass: 20, timber: 15 }, months: 1 },
    { use: "office", name: "Offices", cash: 35000, mats: { glass: 30, steel: 10, concrete: 15, furniture: 5 } as Partial<Record<Good, number>>, months: 2 },
  ],
  ind: [{ use: "industry", name: "Workshop units", cash: 18000, mats: { bricks: 25, steel: 8, concrete: 15 }, months: 1 }],
};

export const ZONE_LABEL: Record<Zone, string> = { res: "Residential", com: "Commercial", ind: "Industrial" };

// ---------------------------------------------------------------- staffing

/** The going monthly wage for one worker. */
export function wageRate(w: World): number {
  return 1500 * wageIndex(w) * w.priceLevel;
}

export function recStaff(p: Parcel, kind: BizKind): number {
  return Math.max(2, Math.round((p.sqft / 1000) * BIZ[kind].staffPer1k));
}

/** Output per head relative to a full crew: short-staffed crews work harder (for a while). */
export function staffEff(staff: number, rec: number): number {
  if (staff <= 0) return 0;
  const r = staff / rec;
  return r < 1 ? Math.pow(r, 0.7) : 1 + 0.12 * (1 - 1 / r);
}

/** Crew needed at the chosen output level. */
export function crewNeed(p: Parcel, x: Pick<Works, "kind" | "output">): number {
  return Math.max(1, Math.round(recStaff(p, x.kind) * (x.output ?? 1)));
}

export function moraleTarget(w: World, p: Parcel, x: Works): number {
  const r = x.staff / crewNeed(p, x);
  const overwork = Math.max(0, 1 - r) * 95;
  const unrest = (w.unrest[BIZ[x.kind].trade] ?? 0) * 0.25;
  return clamp(62 + (x.pay - 1) * 70 - overwork - unrest, 0, 100);
}

export const UNREST_LABEL = ["Content", "Grumbling", "Union meeting called", "Strike vote"] as const;

/** A line from the shop floor. */
export function floorTalk(w: World, x: Works): string {
  if (x.strikeUntil > w.month) return "ON STRIKE. A picket at the gate and a brazier going. Nothing's moving.";
  if (x.unrest === 3) return "Strike vote called. Somebody's painting placards in the loading bay.";
  if (x.unrest === 2) return "Union meeting on Thursday. Your name came up, and not kindly.";
  if (x.unrest === 1) return "'Short again,' the shift lead says. 'We're carrying this place.'";
  if (x.morale >= 75) return "The crew's in good spirits. Somebody brought cake.";
  return "Steady. Complaints about the vending machine, nothing more.";
}

/** Short-term saving from paying less than the going rate, shown before you do it. */
export function worksWages(w: World, x: Works): number {
  return x.staff * wageRate(w) * x.pay;
}

// ---------------------------------------------------------------- monthly

/** Where a company's goods come and go: the depot tile is used for hauling. */
function opCompany(w: World, p: Parcel): Company | undefined {
  const op = p.tenant?.op;
  return op && op !== LOCALS ? w.companies[op] : undefined;
}

/** Run every works for a month. Records sales, wages and supplies on each operator. */
export function worksTick(w: World): void {
  for (const id of w.order) delete w.companies[id]!.works;
  // Unrest in each trade fades.
  for (const k of Object.keys(w.unrest)) {
    w.unrest[k] = Math.max(0, (w.unrest[k] ?? 0) * 0.8 - 2);
    if ((w.unrest[k] ?? 0) <= 0) delete w.unrest[k];
  }
  for (const p of w.parcels) {
    const x = p.works;
    if (!x) continue;
    if (!p.tenant) {
      // The operator left (evicted, priced out, gone bust): the plant stands idle.
      p.works = undefined;
      continue;
    }
    const c = opCompany(w, p);
    const def = BIZ[x.kind];
    staffFor(w, p, x);
    // The vote happens before the month's work: a walkout means nothing gets made.
    if (x.strikeUntil <= w.month) {
      x.morale += (moraleTarget(w, p, x) - x.morale) * 0.25;
      x.unrest = x.morale >= 50 ? 0 : x.morale >= 40 ? 1 : x.morale >= 30 ? 2 : 3;
      if (x.unrest === 3 && chance(w.rng, 0.45)) strike(w, p, x, null);
    }
    const striking = x.strikeUntil > w.month;
    const rec = crewNeed(p, x);
    const eff = striking ? 0 : staffEff(x.staff, rec) * (x.unrest === 1 ? 0.95 : x.unrest >= 2 ? 0.88 : 1);
    // On strike nobody is paid, but the plant still costs money to keep idle.
    const wages = striking ? x.staff * wageRate(w) * 0.45 : worksWages(w, x);
    let sales = 0;
    let supplies = 0;
    let made = 0;
    if (def.type === "factory") {
      const r = runFactory(w, p, x, c, eff);
      sales = r.sales;
      supplies = r.supplies;
      made = r.made;
    } else {
      const base = potentialRevenue(w, p) * 1.3 * eff * revenueMod(w, p) * approvalMult(c);
      sales = base * shopDemand(w, def);
      supplies = shopSupplies(w, x, c, sales);
      made = 0;
    }
    if (c) {
      const acc = (c.works ??= { sales: 0, wages: 0, supplies: 0 });
      acc.sales += sales;
      acc.wages += wages;
      acc.supplies += supplies;
    }
    if (striking && x.strikeUntil === w.month + 1) {
      x.morale = Math.max(x.morale, 48);
    }
    x.hist.push({ month: w.month, made: Math.round(made), sales: Math.round(sales), supplies: Math.round(supplies), wages: Math.round(wages), profit: Math.round(sales - supplies - wages), morale: Math.round(x.morale), staff: x.staff, strike: striking });
    if (x.hist.length > 36) x.hist.shift();
  }
}

/** Rivals staff a works the way their boss is wired; locals keep the pay they set. You choose. */
export function staffFor(w: World, p: Parcel, x: Works): void {
  const c = opCompany(w, p);
  if (c?.id === YOU) return;
  if (c) {
    const thrift = c.ai?.thrift ?? 0.3;
    x.staff = Math.max(1, Math.round(crewNeed(p, x) * (1 - 0.22 * thrift)));
    x.pay = 1 - 0.14 * thrift;
    x.autoBuy = true;
    x.autoSell = true;
  } else x.staff = crewNeed(p, x);
}

/** Set a works' morale to where it's heading anyway (new games start settled). */
export function settleMorale(w: World, p: Parcel, x: Works): void {
  staffFor(w, p, x);
  x.morale = moraleTarget(w, p, x);
  x.unrest = x.morale >= 50 ? 0 : x.morale >= 40 ? 1 : x.morale >= 30 ? 2 : 3;
}

/** Shops sell what the public wants: input prices push their sales down. */
function shopDemand(w: World, def: BizDef): number {
  let m = 1;
  for (const [g, share] of Object.entries(def.recipe) as [Good, number][]) m -= share * ((w.priceIndex[g] ?? 1) - 1) * 0.6;
  return clamp(m, 0.4, 1.25);
}

/** What a shop's supplies cost this month: from your own stock first (if set), else at market. */
function shopSupplies(w: World, x: Works, c: Company | undefined, sales: number): number {
  const def = BIZ[x.kind];
  let cost = 0;
  for (const [g, share] of Object.entries(def.recipe) as [Good, number][]) {
    const normal = GOODS[g].base * w.priceLevel;
    let need = (sales * share) / normal; // units at normal price
    const inv = c?.inventory[g];
    if (x.ownStock && inv && inv.qty > 0) {
      // Already paid for: using it costs nothing more this month.
      const used = Math.min(inv.qty, need);
      inv.qty -= used;
      need -= used;
      if (inv.qty <= 0.5) delete c!.inventory[g];
    }
    cost += need * normal * (w.priceIndex[g] ?? 1);
  }
  return cost;
}

function runFactory(w: World, p: Parcel, x: Works, c: Company | undefined, eff: number): { sales: number; supplies: number; made: number } {
  const def = BIZ[x.kind];
  const out = def.out!;
  let can = ((def.rate! * p.sqft) / 10000) * (x.output ?? 1) * eff;
  let supplies = 0;
  if (!c || c.id !== YOU) {
    // Rivals and locals buy on trade credit at market prices. A cornered input
    // throttles them: the stuff simply isn't there to buy.
    for (const [g, per] of Object.entries(def.recipe) as [Good, number][]) can *= clamp((1.25 / Math.max(1e-6, w.priceIndex[g] ?? 1)) ** 2, 0.2, 1) ** (per > 0.1 ? 1 : 0.3);
    for (const [g, per] of Object.entries(def.recipe) as [Good, number][]) supplies += can * per * GOODS[g].base * w.priceLevel * (w.priceIndex[g] ?? 1) * 1.08;
    pushOutput(w, out, can);
    return { sales: can * GOODS[out].base * w.priceLevel * (w.priceIndex[out] ?? 1) * 0.86, supplies, made: Math.round(can) };
  }
  // Yours: inputs from stock, then buy what's missing if allowed.
  for (const [g, per] of Object.entries(def.recipe) as [Good, number][]) {
    const need = can * per;
    let have = c.inventory[g]?.qty ?? 0;
    if (have < need && x.autoBuy) {
      const qs = quotes(w, c, g).sort((a, b) => a.delivered - b.delivered);
      for (const q of qs) {
        const want = Math.ceil(need - have);
        if (want <= 0) break;
        const take = Math.min(want, Math.floor(q.site.goods[g]!.stock * 0.6));
        if (take <= 0) continue;
        // Bought through the market so prices move; cost lands in supplies, not cash.
        const before = c.cash;
        const beforeOther = c.pendingOther;
        const r = buyGoods(w, c.id, q.site.id, g, take, true);
        if (r.ok) {
          supplies += before - c.cash;
          c.cash = before;
          c.pendingOther = beforeOther;
          have = c.inventory[g]?.qty ?? 0;
        }
      }
    }
    can = Math.min(can, have / per);
  }
  let inputCost = 0;
  for (const [g, per] of Object.entries(def.recipe) as [Good, number][]) {
    const inv = c.inventory[g];
    if (!inv) continue;
    const used = can * per;
    inputCost += used * inv.cost;
    inv.qty -= used;
    if (inv.qty <= 0.01) delete c.inventory[g];
  }
  const made = Math.floor(can);
  let sales = 0;
  if (made > 0) {
    const inv = (c.inventory[out] ??= { qty: 0, cost: 0 });
    const unitCost = (inputCost + worksWages(w, x)) / made;
    inv.cost = (inv.cost * inv.qty + unitCost * made) / (inv.qty + made);
    inv.qty += made;
    if (x.autoSell) {
      const qs = quotes(w, c, out).sort((a, b) => b.netBid - a.netBid);
      let left = made;
      for (const q of qs) {
        if (left <= 0) break;
        if (x.floor && priceLevelAt(w, q.site.goods[out]!.base, out, q.site.goods[out]!.stock, q.site) < x.floor) continue;
        const take = Math.min(left, Math.max(1, Math.floor(q.target * 0.22)));
        const before = c.cash;
        const beforeOther = c.pendingOther;
        const r = sellGoods(w, c.id, q.site.id, out, take, true);
        if (r.ok) {
          sales += c.cash - before;
          c.cash = before;
          c.pendingOther = beforeOther;
          left -= take;
        }
      }
    }
  }
  return { sales, supplies, made };
}

/** A house's price for a good against its own normal (1 = normal). */
export function priceLevelAt(w: World, siteBase: number, g: Good, stock: number, s: Parameters<typeof price>[1]): number {
  return price(w, s, g, stock) / (GOODS[g].base * siteBase * w.priceLevel);
}

function pushOutput(w: World, g: Good, q: number): void {
  const sites = w.sites.filter((s) => s.goods[g]);
  for (const s of sites) s.goods[g]!.stock += q / sites.length;
}

/** Walkout. Spreads to every shaky workplace in the trade and to the houses that sell its goods. */
export function strike(w: World, p: Parcel, x: Works, from: string | null): void {
  const def = BIZ[x.kind];
  const len = 2 + Math.floor(next(w.rng) * 3);
  x.strikeUntil = w.month + len;
  x.unrest = 3;
  const op = p.tenant!.op;
  const who = op === LOCALS ? "a local firm" : label(w, op);
  if (op === YOU) emit(w, "attack", `STRIKE at your ${def.name.toLowerCase()} (${p.code})${from ? `, in sympathy with ${from}` : ""}. Nothing gets made for ${len} months unless you settle.`, true, p.id);
  else if (from === null || chance(w.rng, 0.5)) say(w, "The Lienhaven Ledger", `WALKOUT AT ${(p.tenant!.name).toUpperCase()} (${who.toUpperCase()}); MANAGEMENT 'SURPRISED'`, op === YOU ? "bad" : "info");
  if (from !== null) return;
  // It spreads.
  const t = def.trade;
  w.unrest[t] = Math.min(100, (w.unrest[t] ?? 0) + 45);
  for (const q of w.parcels) {
    const y = q.works;
    if (!y || q === p || BIZ[y.kind].trade !== t || y.strikeUntil > w.month) continue;
    if (y.morale < 52 && chance(w.rng, 0.55)) strike(w, q, y, p.tenant!.name);
    else y.morale -= 8;
  }
  const out = def.out;
  if (out) {
    for (const s of w.sites) {
      const sg = s.goods[out];
      if (!sg || sg.shockUntil > w.month || !chance(w.rng, 0.5)) continue;
      sg.shock = 0.35;
      sg.shockUntil = w.month + 2 + Math.floor(next(w.rng) * 2);
      say(w, "Gutter Press", `Sympathy walkout at ${s.name}. ${GOODS[out].name} 'in short supply, like sympathy'.`, "info");
    }
  }
}

// ---------------------------------------------------------------- actions

export interface ActResult {
  ok: boolean;
  msg: string;
}

const $ = (n: number) => `$${Math.round(n).toLocaleString()}`;

function newWorks(kind: BizKind, staff: number): Works {
  return { kind, staff, pay: 1, morale: 62, unrest: 0, strikeUntil: 0, autoBuy: true, autoSell: true, ownStock: true, hist: [] };
}

/** Materials still needed from stock for a fit-out. */
export function shortfall(c: Company, mats: Partial<Record<Good, number>>): [Good, number][] {
  const out: [Good, number][] = [];
  for (const [g, n] of Object.entries(mats) as [Good, number][]) {
    const have = c.inventory[g]?.qty ?? 0;
    if (have < n) out.push([g, Math.ceil(n - have)]);
  }
  return out;
}

/** Cost to buy the shortfall at the cheapest delivered prices right now. */
export function shortfallCost(w: World, c: Company, mats: Partial<Record<Good, number>>): number {
  let s = 0;
  for (const [g, n] of shortfall(c, mats)) {
    const q = quotes(w, c, g).sort((a, b) => a.delivered - b.delivered)[0];
    s += q ? q.delivered * n * 1.05 : 0;
  }
  return s;
}

/** Buy everything missing for a fit-out from the cheapest houses. */
export function buyShortfall(w: World, mats: Partial<Record<Good, number>>): ActResult {
  const c = w.companies[YOU]!;
  const miss = shortfall(c, mats);
  if (!miss.length) return { ok: true, msg: "You have everything already." };
  const bought: string[] = [];
  for (const [g, n] of miss) {
    let left = n;
    for (const q of quotes(w, c, g).sort((a, b) => a.delivered - b.delivered)) {
      if (left <= 0) break;
      const take = Math.min(left, Math.floor(q.site.goods[g]!.stock * 0.9));
      if (take <= 0) continue;
      const r = buyGoods(w, YOU, q.site.id, g, take);
      if (!r.ok) return { ok: false, msg: r.msg };
      left -= take;
    }
    bought.push(`${n} ${GOODS[g].name.toLowerCase()}`);
  }
  return { ok: true, msg: `Bought ${bought.join(", ")}.` };
}

export function canConvert(w: World, p: Parcel): string | null {
  if (p.owner !== YOU) return "You need to own it.";
  if (p.build && p.build.until > w.month) return "Already under conversion.";
  if (p.frozenUntil > w.month) return "It's frozen in court.";
  if (p.ask !== null) return "Take it off the market first.";
  return null;
}

/** Cost to get a sitting tenant out: three months' rent. */
export function buyoutCost(p: Parcel): number {
  return p.tenant && p.tenant.op !== YOU ? p.rent * 3 : 0;
}

/** Convert a parcel you own. `to` is a BizKind (you run it) or a Use (let it to locals). */
export function convert(w: World, id: number, to: string): ActResult {
  const p = w.parcels[id];
  if (!p) return { ok: false, msg: "No such parcel." };
  const c = w.companies[YOU]!;
  const why = canConvert(w, p);
  if (why) return { ok: false, msg: why };
  const biz = (BIZ as Record<string, BizDef | undefined>)[to];
  const plain = PLAIN[p.zone].find((x) => x.use === to);
  if (!biz && !plain) return { ok: false, msg: "Not allowed in this zone." };
  if (biz && biz.zone !== p.zone) return { ok: false, msg: `${biz.name}s need ${ZONE_LABEL[biz.zone].toLowerCase()} zoning. This is ${ZONE_LABEL[p.zone].toLowerCase()}.` };
  if (biz && p.sqft < biz.minSqft) return { ok: false, msg: `A ${biz.name.toLowerCase()} needs ${biz.minSqft.toLocaleString()} sq ft. This has ${p.sqft.toLocaleString()}.` };
  if (plain && plain.use === p.use && !p.works) return { ok: false, msg: `It's already ${plain.name.toLowerCase()}.` };
  const mats = biz?.mats ?? plain!.mats;
  const miss = shortfall(c, mats);
  if (miss.length) return { ok: false, msg: `Missing: ${miss.map(([g, n]) => `${n} ${GOODS[g].name.toLowerCase()}`).join(", ")}.` };
  const cash = (biz?.cash ?? plain!.cash) * w.priceLevel + buyoutCost(p);
  if (c.cash < cash) return { ok: false, msg: `Costs ${$(cash)} in labour${buyoutCost(p) ? " and the tenant buy-out" : ""}. You have ${$(c.cash)}.` };
  spend(c, cash);
  let matCost = 0;
  for (const [g, n] of Object.entries(mats) as [Good, number][]) {
    const inv = c.inventory[g]!;
    matCost += inv.cost * n;
    inv.qty -= n;
    if (inv.qty <= 0) delete c.inventory[g];
  }
  const months = biz?.months ?? plain!.months;
  const old = p.tenant?.name;
  p.tenant = null;
  p.works = undefined;
  p.vacantFor = 0;
  p.boardedUntil = w.month + months;
  p.build = { until: w.month + months, to, cost: cash + matCost };
  const name = biz?.name ?? plain!.name;
  return { ok: true, msg: `${old ? `${old} bought out. ` : ""}Builders are in: ${name.toLowerCase()} ready in ${months} month${months > 1 ? "s" : ""}. ${$(cash + matCost)} all in.` };
}

/** Finish conversions whose time is up. */
export function buildTick(w: World): void {
  for (const p of w.parcels) {
    const b = p.build;
    if (!b || b.until > w.month) continue;
    p.build = undefined;
    // Half of what went in shows up in the value.
    p.fitout = ((p.fitout ?? 0) * 0.5 + b.cost * 0.5) / w.priceLevel;
    const biz = (BIZ as Record<string, BizDef | undefined>)[b.to];
    if (biz) {
      p.use = biz.use;
      const c = w.companies[p.owner];
      const short = c?.short ?? "Local";
      p.tenant = { op: p.owner, name: `${p.owner === YOU ? "Your" : short} ${biz.title}`, scale: 1 };
      if (p.owner === YOU) p.tenant.name = `${biz.title} ${p.code}`;
      p.works = newWorks(biz.id, recStaff(p, biz.id));
      p.rent = 0;
      if (p.owner === YOU) emit(w, "tenant", `Your ${biz.name.toLowerCase()} at ${p.code} is open. ${recStaff(p, biz.id)} staff hired at the going rate.`, true, p.id);
    } else {
      p.use = b.to as Use;
      if (p.owner === YOU) emit(w, "tenant", `${p.code} is ready: ${p.use === "industry" ? "workshop units" : p.use}. Waiting for a tenant.`, false, p.id);
    }
  }
}

export function setStaff(w: World, id: number, staff: number, pay: number): ActResult {
  const p = w.parcels[id];
  const x = p?.works;
  if (!p || !x || p.tenant?.op !== YOU) return { ok: false, msg: "Not your business." };
  const s = Math.max(0, Math.round(staff));
  const before = x.staff;
  x.staff = s;
  x.pay = clamp(Math.round(pay * 100) / 100, 0.6, 1.6);
  if (s < before) x.morale -= Math.min(15, (before - s) * 3); // layoffs sting
  return { ok: true, msg: `${s} staff at ${Math.round(x.pay * 100)}% of the going rate: ${$(worksWages(w, x))}/mo.` };
}

export function setWorksFlags(w: World, id: number, flags: Partial<Pick<Works, "autoBuy" | "autoSell" | "ownStock">>): ActResult {
  const p = w.parcels[id];
  const x = p?.works;
  if (!p || !x || p.tenant?.op !== YOU) return { ok: false, msg: "Not your business." };
  Object.assign(x, flags);
  return { ok: true, msg: "Updated." };
}

/** One-off bonus: lifts morale now. */
export function bonus(w: World, id: number): ActResult {
  const p = w.parcels[id];
  const x = p?.works;
  if (!p || !x || p.tenant?.op !== YOU) return { ok: false, msg: "Not your business." };
  const c = w.companies[YOU]!;
  const cost = x.staff * wageRate(w) * 0.25;
  if (c.cash < cost) return { ok: false, msg: `Costs ${$(cost)}.` };
  spend(c, cost);
  x.morale = Math.min(100, x.morale + 15);
  x.unrest = x.morale >= 50 ? 0 : x.morale >= 40 ? 1 : x.morale >= 30 ? 2 : 3;
  return { ok: true, msg: `Bonus paid (${$(cost)}). Morale up.` };
}

/** Settle a strike: a pay rise and back pay. */
export function settle(w: World, id: number): ActResult {
  const p = w.parcels[id];
  const x = p?.works;
  if (!p || !x || p.tenant?.op !== YOU) return { ok: false, msg: "Not your business." };
  if (x.strikeUntil <= w.month) return { ok: false, msg: "Nobody's on strike." };
  const c = w.companies[YOU]!;
  const cost = x.staff * wageRate(w) * 0.6;
  if (c.cash < cost) return { ok: false, msg: `Settling costs ${$(cost)} in back pay.` };
  spend(c, cost);
  x.pay = Math.min(1.6, Math.max(x.pay, 1) + 0.1);
  x.strikeUntil = w.month;
  x.morale = 58;
  x.unrest = 0;
  const need = crewNeed(p, x);
  const short = x.staff < need ? ` But you're running ${x.staff} of ${need} needed: hire up or they'll be back out within months.` : "";
  return { ok: true, msg: `Settled: back pay ${$(cost)} and pay up to ${Math.round(x.pay * 100)}%. The crew is back Monday.${short}` };
}

/** Close a business you run: staff laid off, the unit stands empty. */
export function closeWorks(w: World, id: number): ActResult {
  const p = w.parcels[id];
  if (!p || !p.works || p.tenant?.op !== YOU) return { ok: false, msg: "Not your business." };
  const c = w.companies[YOU]!;
  const cost = p.works.staff * wageRate(w) * 1;
  spend(c, cost);
  const name = p.tenant.name;
  p.works = undefined;
  p.tenant = null;
  p.vacantFor = 0;
  return { ok: true, msg: `${name} closed. Redundancy pay ${$(cost)}. The unit is empty and can be let.` };
}

/** When land changes hands, the business on it goes with it. */
export function transferWorks(p: Parcel, seller: string, buyer: string): void {
  if (p.works && p.tenant?.op === seller) {
    p.tenant.op = buyer;
    if (buyer === LOCALS) p.tenant.name = p.tenant.name.replace(/^\S+/, "Brasswick");
  }
}

// ---------------------------------------------------------------- deliveries

export function addOrder(w: World, o: Omit<Order, "id" | "by" | "active" | "last">): ActResult {
  if (o.qty <= 0) return { ok: false, msg: "Pick an amount." };
  w.orders.push({ ...o, id: w.nextId++, by: YOU, active: true, last: "Starts at month end." });
  return { ok: true, msg: `Standing ${o.kind === "buy" ? "purchase" : "sale"} set: ${o.qty} ${units(o.good as Good, o.qty)} a month.` };
}

export function removeOrder(w: World, id: number): ActResult {
  w.orders = w.orders.filter((o) => o.id !== id);
  return { ok: true, msg: "Delivery cancelled." };
}

export function toggleOrder(w: World, id: number): ActResult {
  const o = w.orders.find((x) => x.id === id);
  if (!o) return { ok: false, msg: "No such delivery." };
  o.active = !o.active;
  return { ok: true, msg: o.active ? "Delivery resumed." : "Delivery paused." };
}

/** Run standing deliveries at month end. */
export function ordersTick(w: World): void {
  for (const o of w.orders) {
    if (!o.active) continue;
    const c = w.companies[o.by];
    const s = w.sites[o.site];
    const g = o.good as Good;
    if (!c || !s?.goods[g]) continue;
    if (o.kind === "buy") {
      const unit = ask(w, s, g) + haul(w, g, siteDist(w, c, s), 1);
      if (o.limit > 0 && unit > o.limit) {
        o.last = `${w.month}: skipped, $${unit.toFixed(0)} delivered is over your $${o.limit} limit.`;
        continue;
      }
      const room = Math.floor((storageCap(w, c) - storageUsed(c)) / GOODS[g].weight);
      const q = Math.min(o.qty, room, Math.floor(s.goods[g]!.stock * 0.5));
      const r = q > 0 ? buyGoods(w, c.id, s.id, g, q) : { ok: false, msg: room <= 0 ? "Depot full." : "House is out." };
      o.last = r.ok ? `Delivered ${q}.` : r.msg;
    } else {
      const unit = bid(w, s, g) - haul(w, g, siteDist(w, c, s), 1);
      if (o.limit > 0 && unit < o.limit) {
        o.last = `Held: they'd pay $${unit.toFixed(0)} after hauling, under your $${o.limit} floor.`;
        continue;
      }
      const have = Math.floor(c.inventory[g]?.qty ?? 0);
      const q = Math.min(o.qty, have);
      const r = q > 0 ? sellGoods(w, c.id, s.id, g, q) : { ok: false, msg: "Nothing in stock to send." };
      o.last = r.ok ? `Sold ${q}.` : r.msg;
    }
  }
}


// ---------------------------------------------------------------- output & selling

export function setOutput(w: World, id: number, output: number, floor: number): ActResult {
  const p = w.parcels[id];
  const x = p?.works;
  if (!p || !x || p.tenant?.op !== YOU) return { ok: false, msg: "Not yours to run." };
  x.output = clamp(output, 0.4, 1);
  x.floor = clamp(floor, 0, 1.5);
  return { ok: true, msg: `Running at ${Math.round(x.output * 100)}%: ${crewNeed(p, x)} staff needed. ${x.floor ? `Won't sell below ${Math.round(x.floor * 100)}% of normal.` : "Sells at any price."}` };
}

// ---------------------------------------------------------------- operators set up at the start

/** Give a parcel a running works, operated by `op` (a company id or locals). */
export function openWorks(p: Parcel, kind: BizKind, op: string, name: string, pay: number): void {
  const def = BIZ[kind];
  p.use = def.use;
  p.tenant = { op, name, scale: 1 };
  p.rent = op === p.owner ? 0 : p.rent;
  p.works = newWorks(kind, recStaff(p, kind));
  p.works.pay = pay;
  p.works.morale = clamp(62 + (pay - 1) * 70, 30, 80);
}

// ---------------------------------------------------------------- rezoning

export const REZONE_MONTHS = 2;

export function rezoneFee(w: World, p: Parcel): number {
  return Math.round(Math.max(8000 * w.priceLevel, valueOf(w, p) * 0.04) / 500) * 500;
}

export function sweetenerFee(w: World): number {
  return Math.round((15000 * w.priceLevel) / 500) * 500;
}

/** Chance the council says yes. Your standing and Heat matter; NIMBYs hate new factories. */
export function rezoneOdds(w: World, p: Parcel, to: Zone, sweet: boolean): number {
  const you = w.companies[YOU]!;
  let o = 0.5 + (you.approval - 50) / 150 - you.heat / 250;
  if (to === "ind") o -= 0.2;
  if (p.zone === "ind" && to === "res") o += 0.1;
  if (sweet) o += 0.25;
  return clamp(o, 0.05, 0.92);
}

export function rezoneBlocked(w: World, p: Parcel): string | null {
  if (p.owner !== YOU) return "You need to own it.";
  if (p.prime) return "The council won't touch a listed building.";
  if (p.rezone) return "Already before the council.";
  if (p.build && p.build.until > w.month) return "Wait for the builders to finish.";
  if (p.works) return "Close the business first.";
  return null;
}

export function applyRezone(w: World, id: number, to: Zone, sweet: boolean): ActResult {
  const p = w.parcels[id];
  if (!p) return { ok: false, msg: "No such parcel." };
  const why = rezoneBlocked(w, p);
  if (why) return { ok: false, msg: why };
  if (to === p.zone) return { ok: false, msg: `It's already ${ZONE_LABEL[to].toLowerCase()}.` };
  const c = w.companies[YOU]!;
  const fee = rezoneFee(w, p) + (sweet ? sweetenerFee(w) : 0);
  if (c.cash < fee) return { ok: false, msg: `The application costs ${$(fee)}. You have ${$(c.cash)}.` };
  const odds = rezoneOdds(w, p, to, sweet);
  spend(c, fee);
  if (sweet) {
    c.heat = Math.min(100, c.heat + 12);
    if (chance(w.rng, 0.3)) c.evidence.push({ scheme: "sweetener", month: w.month, against: YOU });
  }
  p.rezone = { to, until: w.month + REZONE_MONTHS, odds, sweet };
  return { ok: true, msg: `Application filed: ${p.code} to ${ZONE_LABEL[to].toLowerCase()}. The planning committee sits in ${REZONE_MONTHS} months. ${Math.round(odds * 100)}% by your reckoning.` };
}

/** The planning committee rules on applications whose time is up. */
export function rezoneTick(w: World): void {
  for (const p of w.parcels) {
    const r = p.rezone;
    if (!r || r.until > w.month) continue;
    p.rezone = undefined;
    if (chance(w.rng, r.odds)) {
      p.zone = r.to;
      emit(w, "tenant", `Planning approved: ${p.code} is now ${ZONE_LABEL[r.to].toLowerCase()}. Convert it from the parcel card.`, true, p.id);
      say(w, "The Lienhaven Ledger", `Committee waves through rezoning at ${p.code}${r.sweet ? " after 'a very productive lunch'" : ""}`, "info");
    } else {
      emit(w, "tenant", `Planning refused for ${p.code}. 'Out of character with the area.' The fee is gone.`, true, p.id);
      if (r.to === "ind") say(w, "Gutter Press", `Residents cheer as factory plan at ${p.code} is binned`, "info");
    }
  }
}
