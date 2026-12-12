// Materials market. Several supply houses around the city trade each good.
// Each house's price follows its own stock: buy a house out and its price
// climbs (and it notices you're desperate); dump stock on it and it falls.
// Hauling costs money per tile, so the cheapest sticker price is not always
// the cheapest delivered price. Shops that use a good feel its price.

import { parcelTile, siteSlots, tileDist } from "./city";
import { clamp, spend } from "./economy";
import { emit, say } from "./news";
import { chance, next, range } from "./rng";
import { YOU, type Company, type Parcel, type World } from "./types";

export type Good = "timber" | "bricks" | "steel" | "glass" | "concrete" | "linen" | "coffee" | "flour" | "produce" | "fuel" | "paper" | "clothing" | "bread" | "furniture";

export interface GoodDef {
  id: Good;
  name: string;
  unit: string;
  base: number;
  /** Hauling weight: cost per unit per tile scales with it. */
  weight: number;
  /** Share of your stock that spoils each month. */
  spoil: number;
  /** Winter demand multiplier. */
  winter: number;
  /** Building material: used in conversions and fit-outs. */
  build: boolean;
  /** Made from other goods: wholesale price follows what the inputs cost. */
  made?: Partial<Record<Good, number>>;
}

/** "box" → "boxes", "crate" → "crates". */
export function units(g: Good, n = 2): string {
  const u = GOODS[g].unit;
  return n === 1 ? u : /(x|s|ch|sh)$/.test(u) ? `${u}es` : `${u}s`;
}

export const GOODS: Record<Good, GoodDef> = {
  timber: { id: "timber", name: "Timber", unit: "pallet", base: 120, weight: 3, spoil: 0, winter: 0.8, build: true },
  bricks: { id: "bricks", name: "Bricks", unit: "pallet", base: 90, weight: 4, spoil: 0, winter: 0.7, build: true },
  steel: { id: "steel", name: "Steel", unit: "tonne", base: 450, weight: 5, spoil: 0, winter: 0.9, build: true },
  glass: { id: "glass", name: "Glass", unit: "crate", base: 160, weight: 2, spoil: 0.01, winter: 0.9, build: true },
  concrete: { id: "concrete", name: "Concrete", unit: "m³", base: 110, weight: 5, spoil: 0.05, winter: 0.6, build: true },
  linen: { id: "linen", name: "Linen", unit: "bolt", base: 60, weight: 1, spoil: 0, winter: 1.1, build: false },
  coffee: { id: "coffee", name: "Coffee", unit: "sack", base: 180, weight: 1, spoil: 0.02, winter: 1.15, build: false },
  flour: { id: "flour", name: "Flour", unit: "sack", base: 35, weight: 1, spoil: 0.03, winter: 1.1, build: false },
  produce: { id: "produce", name: "Produce", unit: "crate", base: 25, weight: 1, spoil: 0.25, winter: 1, build: false },
  fuel: { id: "fuel", name: "Heating fuel", unit: "barrel", base: 70, weight: 2, spoil: 0, winter: 1.9, build: false },
  paper: { id: "paper", name: "Paper", unit: "carton", base: 100, weight: 1, spoil: 0, winter: 1, build: false, made: { timber: 0.75, fuel: 0.25 } },
  clothing: { id: "clothing", name: "Clothing", unit: "box", base: 240, weight: 1, spoil: 0, winter: 1.05, build: false, made: { linen: 0.92, fuel: 0.08 } },
  bread: { id: "bread", name: "Bread", unit: "tray", base: 70, weight: 1, spoil: 0.4, winter: 1.05, build: false, made: { flour: 0.8, fuel: 0.2 } },
  furniture: { id: "furniture", name: "Furniture", unit: "piece", base: 400, weight: 4, spoil: 0, winter: 0.9, build: false, made: { timber: 0.6, steel: 0.15, linen: 0.25 } },
};

export const GOOD_ORDER: Good[] = ["produce", "flour", "coffee", "linen", "fuel", "bread", "clothing", "paper", "furniture", "timber", "bricks", "glass", "steel", "concrete"];
/** Groups for the market sheet. */
export const GOOD_GROUPS: [string, Good[]][] = [
  ["Raw goods", ["produce", "flour", "coffee", "linen", "fuel"]],
  ["Made goods", ["bread", "clothing", "paper", "furniture"]],
  ["Building materials", ["timber", "bricks", "glass", "steel", "concrete"]],
];

export interface SiteGood {
  stock: number;
  target: number;
  /** This house's own price level (some are pricier, some cheaper). */
  base: number;
  /** Bought this month by the player (desperation). Fades. */
  bought: number;
  shock: number;
  shockUntil: number;
  hist: number[];
}

export interface Site {
  id: number;
  name: string;
  district: string;
  sprite: string;
  tx: number;
  ty: number;
  goods: Partial<Record<Good, SiteGood>>;
}

export type Inventory = Partial<Record<Good, { qty: number; cost: number }>>;

type Band = "west" | "east" | "south" | "north";

interface SiteSeed {
  name: string;
  district: string;
  sprite: string;
  band: Band;
  goods: Partial<Record<Good, number>>;
}

// Several houses per good, spread around the city so distance matters.
const SITES: SiteSeed[] = [
  { name: "Pinemoss Wholesale Market", district: "Pinemoss", sprite: "s_market", band: "west", goods: { produce: 0.95, flour: 1.05, coffee: 1.12 } },
  { name: "Northgate Sawmill", district: "Pinemoss", sprite: "s_sawmill", band: "west", goods: { timber: 0.92 } },
  { name: "Millers' Guild", district: "Pinemoss", sprite: "s_flour", band: "west", goods: { flour: 0.9 } },
  { name: "Pinemoss Linen Mill", district: "Pinemoss", sprite: "s_linen", band: "west", goods: { linen: 0.9 } },
  { name: "Farmgate Co-op", district: "Pinemoss", sprite: "s_market", band: "west", goods: { produce: 0.85 } },
  { name: "Brightpane Glass", district: "Pinemoss", sprite: "s_glassworks", band: "west", goods: { glass: 1.05 } },
  { name: "Wharf 9 Coffee Importers", district: "The Docks", sprite: "s_coffee", band: "east", goods: { coffee: 0.88 } },
  { name: "Docklands Metal Exchange", district: "The Docks", sprite: "s_steel", band: "east", goods: { steel: 0.95 } },
  { name: "Harbour Textile Bond", district: "The Docks", sprite: "s_linen", band: "east", goods: { linen: 1.02 } },
  { name: "Canal Fuel Depot", district: "The Docks", sprite: "s_fuel", band: "east", goods: { fuel: 0.92 } },
  { name: "Docks Timber Wharf", district: "The Docks", sprite: "s_sawmill", band: "east", goods: { timber: 1.0 } },
  { name: "Riverside Concrete", district: "The Docks", sprite: "s_concrete", band: "east", goods: { concrete: 1.05 } },
  { name: "Kilnworks Brick Co.", district: "Kilnworks", sprite: "s_brickyard", band: "south", goods: { bricks: 0.88 } },
  { name: "Sump Ready-Mix", district: "The Sump", sprite: "s_concrete", band: "south", goods: { concrete: 0.9 } },
  { name: "Quill Glassworks", district: "Kilnworks", sprite: "s_glassworks", band: "south", goods: { glass: 0.9 } },
  { name: "Sump Scrap & Steel", district: "The Sump", sprite: "s_steel", band: "south", goods: { steel: 0.88 } },
  { name: "Sump Fuel Co.", district: "The Sump", sprite: "s_fuel", band: "south", goods: { fuel: 1.0 } },
  { name: "Roastery Row", district: "Kilnworks", sprite: "s_coffee", band: "south", goods: { coffee: 1.0 } },
  { name: "Kilnworks Grain Store", district: "Kilnworks", sprite: "s_flour", band: "south", goods: { flour: 1.0, produce: 1.05 } },
  { name: "Harrow Clay & Brick", district: "Gilt Hill Rd", sprite: "s_brickyard", band: "north", goods: { bricks: 1.0 } },
  { name: "Gilt Hill Coal & Oil", district: "Gilt Hill Rd", sprite: "s_fuel", band: "north", goods: { fuel: 1.08 } },
  { name: "Brasswick Builders' Merchant", district: "Ledger Sq.", sprite: "s_steel", band: "north", goods: { timber: 1.18, bricks: 1.18, glass: 1.2, steel: 1.15 } },
  { name: "Ledger Paper Merchants", district: "Ledger Sq.", sprite: "s_paper", band: "north", goods: { paper: 1.08 } },
  { name: "Docks Paper Wharf", district: "The Docks", sprite: "s_paper", band: "east", goods: { paper: 0.94 } },
  { name: "Rag Trade Exchange", district: "The Docks", sprite: "s_clothing", band: "east", goods: { clothing: 1.0 } },
  { name: "Pinemoss Garment Wholesale", district: "Pinemoss", sprite: "s_clothing", band: "west", goods: { clothing: 0.93 } },
  { name: "Morning Loaf Depot", district: "Kilnworks", sprite: "s_bread", band: "south", goods: { bread: 0.95 } },
  { name: "Pinemoss Bread Co.", district: "Pinemoss", sprite: "s_bread", band: "west", goods: { bread: 1.02 } },
  { name: "Sump Furniture Warehouse", district: "The Sump", sprite: "s_furniture", band: "south", goods: { furniture: 0.9 } },
  { name: "Gilt Hill Showrooms", district: "Gilt Hill Rd", sprite: "s_furniture", band: "north", goods: { furniture: 1.15 } },
];

const TARGET: Record<Good, number> = { timber: 600, bricks: 400, steel: 160, glass: 200, concrete: 260, linen: 1800, coffee: 180, flour: 2000, produce: 900, fuel: 500, paper: 2500, clothing: 1600, bread: 4000, furniture: 700 };

export function initMarket(w: World): void {
  const slots = siteSlots(w);
  const used: Record<Band, number> = { west: 0, east: 0, south: 0, north: 0 };
  const order: Band[] = ["west", "east", "south", "north"];
  w.sites = [];
  for (const s of SITES) {
    let band = s.band;
    // Fall back to any band with room.
    if (used[band] >= slots[band].length) band = order.find((b) => used[b] < slots[b].length) ?? band;
    const slot = slots[band][used[band]++];
    if (!slot) continue;
    const goods: Partial<Record<Good, SiteGood>> = {};
    for (const [g, mult] of Object.entries(s.goods) as [Good, number][]) {
      const target = TARGET[g] * range(w.rng, 0.8, 1.2);
      goods[g] = { stock: target * range(w.rng, 0.85, 1.15), target, base: mult, bought: 0, shock: 1, shockUntil: 0, hist: [] };
    }
    w.sites.push({ id: w.sites.length, name: s.name, district: s.district, sprite: s.sprite, tx: slot.tx, ty: slot.ty, goods });
  }
  w.priceIndex = {};
  w.marketBase = {};
  for (const g of GOOD_ORDER) {
    w.priceIndex[g] = 1;
    w.marketBase[g] = usage(w, g);
  }
  for (const s of w.sites) for (const g of Object.keys(s.goods) as Good[]) s.goods[g]!.hist.push(price(w, s, g));
}

// ---------------------------------------------------------------- prices

/** Mid price at a house, from its stock. */
export function price(w: World, s: Site, g: Good, stock?: number): number {
  const sg = s.goods[g]!;
  const st = Math.max(1, stock ?? sg.stock);
  return GOODS[g].base * sg.base * clamp(Math.pow(sg.target / st, 0.55), 0.55, 3.2) * w.priceLevel;
}

/** Extra markup once you've bought a big share of a house's stock this month. */
export function desperation(s: Site, g: Good): number {
  const sg = s.goods[g]!;
  return 1 + Math.max(0, sg.bought / sg.target - 0.3) * 1.5;
}

export const ASK_SPREAD = 1.06;
export const BID_SPREAD = 0.86;

export function ask(w: World, s: Site, g: Good): number {
  return price(w, s, g) * ASK_SPREAD * desperation(s, g);
}

export function bid(w: World, s: Site, g: Good): number {
  return price(w, s, g) * BID_SPREAD;
}

/** Cost of buying q units, walking the price up as stock falls. */
export function quoteBuy(w: World, s: Site, g: Good, q: number): number {
  const sg = s.goods[g]!;
  const steps = 20;
  const d = q / steps;
  let total = 0;
  for (let i = 0; i < steps; i++) {
    const st = sg.stock - d * (i + 0.5);
    const desp = 1 + Math.max(0, (sg.bought + d * i) / sg.target - 0.3) * 1.5;
    total += price(w, s, g, st) * ASK_SPREAD * desp * d;
  }
  return total;
}

/** Proceeds from selling q units, walking the price down as stock rises. */
export function quoteSell(w: World, s: Site, g: Good, q: number): number {
  const sg = s.goods[g]!;
  const steps = 20;
  const d = q / steps;
  let total = 0;
  for (let i = 0; i < steps; i++) total += price(w, s, g, sg.stock + d * (i + 0.5)) * BID_SPREAD * d;
  return total;
}

/** Hauling cost for q units over dist tiles. */
export function haul(w: World, g: Good, dist: number, q: number): number {
  return q * (1 + GOODS[g].weight * dist * 0.4) * w.priceLevel;
}

/** Where goods are delivered to or collected from: the company's depot parcel, else the district centre. */
export function depotTile(w: World, c: Company): { tx: number; ty: number } {
  const p = c.depot !== null && c.depot !== undefined ? w.parcels[c.depot] : undefined;
  const own = p && p.owner === c.id ? p : w.parcels.find((q) => q.owner === c.id);
  if (own) return parcelTile(w, own);
  return parcelTile(w, w.parcels[Math.floor(w.parcels.length / 2)]!);
}

export function siteDist(w: World, c: Company, s: Site): number {
  return Math.round(tileDist(depotTile(w, c), s));
}

export interface Quote {
  site: Site;
  dist: number;
  ask: number;
  bid: number;
  /** Per unit, including hauling to/from your depot. */
  delivered: number;
  netBid: number;
  stock: number;
  target: number;
}

/** Every house that trades g, with delivered prices from c's depot. */
export function quotes(w: World, c: Company, g: Good): Quote[] {
  const out: Quote[] = [];
  for (const s of w.sites) {
    const sg = s.goods[g];
    if (!sg) continue;
    const dist = siteDist(w, c, s);
    const a = ask(w, s, g);
    const b = bid(w, s, g);
    const h = haul(w, g, dist, 1);
    out.push({ site: s, dist, ask: a, bid: b, delivered: a + h, netBid: b - h, stock: sg.stock, target: sg.target });
  }
  return out;
}

// ---------------------------------------------------------------- inventory

export function storageCap(w: World, c: Company): number {
  return 400 + 300 * w.parcels.filter((p) => p.owner === c.id).length;
}

export function storageUsed(c: Company): number {
  let s = 0;
  for (const [g, v] of Object.entries(c.inventory) as [Good, { qty: number }][]) s += v.qty * GOODS[g].weight;
  return s;
}

export interface TradeResult {
  ok: boolean;
  msg: string;
}

const $ = (n: number) => `$${Math.round(n).toLocaleString()}`;

export function buyGoods(w: World, by: string, siteId: number, g: Good, qty: number, direct = false): TradeResult {
  const c = w.companies[by]!;
  const s = w.sites[siteId];
  const sg = s?.goods[g];
  if (!s || !sg) return { ok: false, msg: "They don't sell that." };
  const q = Math.floor(qty);
  if (q <= 0) return { ok: false, msg: "Pick an amount." };
  if (q > sg.stock * 0.9) return { ok: false, msg: `${s.name} only has ${Math.floor(sg.stock * 0.9)} to sell.` };
  const room = storageCap(w, c) - storageUsed(c);
  if (!direct && q * GOODS[g].weight > room) return { ok: false, msg: `No room: you can store ${Math.floor(room / GOODS[g].weight)} more ${units(g)}. Own more land for more space.` };
  const cost = quoteBuy(w, s, g, q) + haul(w, g, siteDist(w, c, s), q);
  if (c.cash < cost) return { ok: false, msg: `That's ${$(cost)} delivered. You have ${$(c.cash)}.` };
  spend(c, cost);
  sg.stock -= q;
  sg.bought += q;
  const inv = (c.inventory[g] ??= { qty: 0, cost: 0 });
  inv.cost = (inv.cost * inv.qty + cost) / (inv.qty + q);
  inv.qty += q;
  if (!direct && sg.bought > sg.target * 0.5 && by === YOU) say(w, "Gutter Press", `Mystery buyer empties ${s.name}. Staff 'baffled, delighted'.`, "info");
  return { ok: true, msg: `Bought ${q} ${units(g)} of ${GOODS[g].name.toLowerCase()} for ${$(cost)} delivered (${$(cost / q)} each).` };
}

export function sellGoods(w: World, by: string, siteId: number, g: Good, qty: number, _direct = false): TradeResult {
  const c = w.companies[by]!;
  const s = w.sites[siteId];
  const sg = s?.goods[g];
  const inv = c.inventory[g];
  if (!s || !sg) return { ok: false, msg: "They don't buy that." };
  const q = Math.min(Math.floor(qty), Math.floor(inv?.qty ?? 0));
  if (q <= 0) return { ok: false, msg: `You have no ${GOODS[g].name.toLowerCase()}.` };
  const proceeds = quoteSell(w, s, g, q) - haul(w, g, siteDist(w, c, s), q);
  if (proceeds <= 0) return { ok: false, msg: "Hauling it there costs more than they'd pay." };
  c.cash += proceeds;
  c.pendingOther += proceeds;
  sg.stock += q;
  const profit = proceeds - inv!.cost * q;
  inv!.qty -= q;
  if (inv!.qty <= 0) delete c.inventory[g];
  return { ok: true, msg: `Sold ${q} ${units(g)} for ${$(proceeds)} after hauling: ${profit >= 0 ? "profit" : "loss"} ${$(Math.abs(profit))}.` };
}

// ---------------------------------------------------------------- shops

type Uses = Partial<Record<Good, number>>;
const KINDS: [RegExp, Uses][] = [
  [/caf|coffee|roast|espresso|tea room/i, { coffee: 0.22, bread: 0.06, produce: 0.05 }],
  [/bak|patisser/i, { flour: 0.3, produce: 0.05, fuel: 0.05 }],
  [/hat|cloth|vintage|outfit|boutique|concept|fine goods|tailor|barber/i, { clothing: 0.24 }],
  [/grocer|deli|provision|market|taqueria|diner|ramen|kitchen|wine|bar\b/i, { produce: 0.22, bread: 0.06, fuel: 0.04 }],
  [/laundr/i, { fuel: 0.15, linen: 0.05 }],
  [/interior|furnit/i, { furniture: 0.35 }],
];

export function inputsOf(p: Parcel): Uses {
  if (p.works) return {};
  if (p.use === "office" && p.tenant) return { paper: 0.06, furniture: 0.02 };
  if (p.use !== "retail" || !p.tenant) return {};
  for (const [re, u] of KINDS) if (re.test(p.tenant.name)) return u;
  return {};
}

/** How a shop's sales respond to what its inputs cost right now. */
export function inputMult(w: World, p: Parcel): number {
  if (!w.priceIndex) return 1;
  const u = inputsOf(p);
  let m = 1;
  for (const [g, share] of Object.entries(u) as [Good, number][]) m -= share * ((w.priceIndex[g] ?? 1) - 1) * 0.9;
  return clamp(m, 0.35, 1.3);
}

function usage(w: World, g: Good): number {
  let u = 0;
  for (const p of w.parcels) u += inputsOf(p)[g] ?? 0;
  if (g === "fuel") u += w.parcels.filter((p) => p.use === "housing" && p.tenant).length * 0.05;
  return u;
}

// ---------------------------------------------------------------- monthly

function winter(w: World): boolean {
  const m = w.month % 12;
  return m <= 1 || m >= 10;
}

export function marketTick(w: World): void {
  if (!w.sites) return;
  const win = winter(w);
  const avg: Partial<Record<Good, [number, number]>> = {};
  for (const s of w.sites) {
    for (const [g, sg] of Object.entries(s.goods) as [Good, SiteGood][]) {
      const def = GOODS[g];
      if (sg.shockUntil <= w.month) sg.shock = 1;
      const base = w.marketBase?.[g] ?? 0;
      const cityMult = def.build ? w.demand : base > 0 ? 0.6 + (0.4 * usage(w, g)) / base : 1;
      const p0 = def.base * sg.base * w.priceLevel;
      const p = price(w, s, g);
      const flow = sg.target * 0.25;
      // Made goods also sell out of town, so their buyers are pickier about price.
      const demand = flow * cityMult * (win ? def.winter : 1) * Math.pow(p0 / p, def.made ? 1.4 : 0.6) * range(w.rng, 0.92, 1.08);
      // Suppliers send more when prices are high, less when they're low.
      let supply = flow * sg.shock * clamp(Math.pow(p / p0, 0.7), 0.5, 1.6);
      if (def.made) {
        let cost = 0;
        for (const [ig, share] of Object.entries(def.made) as [Good, number][]) cost += share * (w.priceIndex?.[ig] ?? 1);
        // Makers cut output when inputs are dear; about 70% of an input rise reaches the shelf.
        supply *= clamp(Math.pow(cost, -0.8), 0.3, 1.25);
      }
      sg.stock = Math.max(sg.target * 0.04, sg.stock + supply - demand);
      sg.bought *= 0.3;
      // Shocks: booms and busts, strikes and fires.
      if (sg.shockUntil <= w.month && chance(w.rng, 0.012)) {
        const r = next(w.rng);
        if (r < 0.45) {
          sg.shock = 0.3;
          sg.shockUntil = w.month + 3 + Math.floor(next(w.rng) * 3);
          say(w, "The Lienhaven Ledger", `STRIKE AT ${s.name.toUpperCase()}: ${def.name.toUpperCase()} DELIVERIES 'INDEFINITELY DELAYED'`, "info");
        } else if (r < 0.75) {
          sg.stock *= 0.35;
          say(w, "Gutter Press", `Fire at ${s.name}. Nobody hurt; ${def.name.toLowerCase()} 'mostly smoke now'.`, "info");
        } else {
          sg.shock = 1.8;
          sg.shockUntil = w.month + 3;
          say(w, "The Lienhaven Ledger", `${def.name.toUpperCase()} GLUT: ${s.name.toUpperCase()} 'CAN'T GIVE IT AWAY'`, "info");
        }
      }
      const np = price(w, s, g);
      sg.hist.push(np);
      if (sg.hist.length > 24) sg.hist.shift();
      const a = (avg[g] ??= [0, 0]);
      a[0] += np / (def.base * sg.base * w.priceLevel);
      a[1]++;
    }
  }
  w.priceIndex ??= {};
  for (const [g, [sum, n]] of Object.entries(avg) as [Good, [number, number]][]) w.priceIndex[g] = sum / n;

  // Inventory: spoilage and storage fees.
  for (const id of w.order) {
    const c = w.companies[id]!;
    if (!c.inventory) continue;
    let fee = 0;
    for (const [g, v] of Object.entries(c.inventory) as [Good, { qty: number; cost: number }][]) {
      const lost = Math.floor(v.qty * GOODS[g].spoil);
      if (lost > 0 && id === YOU && lost >= 5) emit(w, "tenant", `${lost} ${units(g)} of your ${GOODS[g].name.toLowerCase()} spoiled.`, false);
      v.qty -= lost;
      fee += v.qty * v.cost * 0.004;
      if (v.qty <= 0) delete c.inventory[g];
    }
    if (fee > 0) spend(c, fee);
  }
}

/** Most expensive and cheapest goods right now, for headlines and the ticker. */
export function movers(w: World): { g: Good; idx: number }[] {
  return GOOD_ORDER.map((g) => ({ g, idx: w.priceIndex?.[g] ?? 1 })).sort((a, b) => Math.abs(b.idx - 1) - Math.abs(a.idx - 1));
}
