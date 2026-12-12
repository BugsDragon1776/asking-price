// Scenarios. Story: "Squeeze the Heir" (Brasswick, you vs Barnaby Ashcombe III).
// Sandbox: a bigger Brasswick with 1-10 procedurally generated rivals.

import { B, clamp, marketRent, monthAccounts, potentialRevenue, value } from "./economy";
import { BACKGROUNDS, STORY_RIVALS, makeCompany, makePlayer, procgenRivals, type RivalSeed } from "./personas";
import { next, pick, range, type RngState } from "./rng";
import { personName, rollTrait } from "./tenants";
import { councillors } from "./bills";
import { initMarket } from "./market";
import { BIZ, openWorks, settleMorale, worksTick } from "./industry";
import { recordHistory } from "./history";
import { LOCALS, YOU, type Archetype, type Background, type Company, type Parcel, type Use, type World } from "./types";

export { BILLS } from "./bills";

export const SAVE_VERSION = 4;
export const SCENARIO_MONTHS = 60;
export const START_YEAR = 2031;
export const COLS = 6;
export const ROWS = 10;
/** Lark Street, the retail spine, runs north-south between these columns (story map). */
export const MAIN_COLS = [2, 3];

/** The two columns that flank Lark Street on this map. */
export function streetCols(w: World): [number, number] {
  const left = Math.floor(w.w / 2) - 1;
  return [left, left + 1];
}

export const PRIME = { x: 2, y: 0 };
const ROW_LETTER = "ABCDEFGHIJKLMNOP";

const LAND: Record<Use, number> = { housing: 235000, retail: 270000, office: 320000, industry: 190000 };
/** Rows of industrial estate along the south edge of the district. */
export const IND_ROWS = 1;
const SQFT: Record<Use, [number, number]> = { housing: [3000, 7000], retail: [1800, 4500], office: [6000, 16000], industry: [9000, 28000] };

const NPC_NAMES: Record<Use, string[]> = {
  housing: [],
  retail: ["Record shop", "Taqueria", "Vintage clothes", "Bike repair", "Bakery", "Bookshop", "Tattoo parlour", "Late-night diner", "Grocer", "Laundromat"],
  office: ["Ad agency", "Law chambers", "Design studio", "Insurance brokers", "Start-up loft", "Accountants"],
  industry: ["Joinery", "Van hire", "Print shop", "Cold store", "Scrap dealer", "Bottling plant", "Sign makers", "Tyre fitters"],
};

const SHOP_NAMES = ["Fine Goods", "Tea Room", "Hatters", "Provisions", "Wine Bar", "Market", "Coffee Co.", "Outfitters", "Deli", "Barbers"];

function desirFor(r: RngState, x: number, y: number, cols: number, rows: number, main: number[]): Record<Use, number> {
  const onMain = main.includes(x);
  const north = (rows - 1 - y) / (rows - 1); // 1 at the Ledger Square edge
  const edge = x === 0 || x === cols - 1;
  const n = () => range(r, -7, 7);
  return {
    housing: clamp(48 + (onMain ? -14 : 8) + (edge ? 8 : 0) - north * 12 + n(), 5, 95),
    retail: clamp(40 + (onMain ? 30 : -12) + north * 6 + n(), 5, 95),
    office: clamp(30 + north * 45 + (onMain ? 6 : 0) + n(), 5, 95),
    industry: clamp(20 - north * 15 + n(), 5, 95),
  };
}

function useFor(x: number, y: number, d: Record<Use, number>, main: number[]): Use {
  if (y <= 1) return "office";
  if (main.includes(x)) return "retail";
  return d.housing >= d.retail ? "housing" : "retail";
}

function emptyWorld(seed: number, mode: World["mode"], scenario: string, cols: number, rows: number, months: number): World {
  const rng: RngState = { s: seed | 0 };
  const main = [Math.floor(cols / 2) - 1, Math.floor(cols / 2)];
  const parcels: Parcel[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const desir = desirFor(rng, x, y, cols, rows, main);
      const use = useFor(x, y, desir, main);
      parcels.push({
        id: parcels.length,
        x,
        y,
        code: `${ROW_LETTER[y]}-${x + 1}`,
        use,
        zone: use === "housing" ? "res" : use === "industry" ? "ind" : "com",
        sqft: 0,
        land: LAND[use] * range(rng, 0.9, 1.1),
        desir,
        comp: 0,
        assessed: 0,
        owner: LOCALS,
        tenant: null,
        rent: 0,
        leasePhase: Math.floor(range(rng, 0, 6)),
        vacantFor: 0,
        boardedUntil: 0,
        ask: null,
        listedAt: 0,
        frozenUntil: 0,
        mods: [],
        causes: [],
      });
    }
  }
  return {
    version: SAVE_VERSION,
    seed,
    rng,
    mode,
    scenario,
    month: 0,
    months,
    w: cols,
    h: rows,
    parcels,
    order: [YOU],
    companies: {},
    demand: 1,
    priceLevel: 1,
    baseRate: B.baseRate,
    offers: [],
    councillors: councillors(),
    bill: null,
    billsDone: [],
    effects: [],
    news: [],
    events: [],
    decisions: [],
    nextId: 1,
    outcome: null,
    sites: [],
    priceIndex: {},
    marketBase: {},
    orders: [],
    unrest: {},
  };
}

/** The industrial estate: extra rows along the south edge. Drawn from a separate stream so the rest of the town is unchanged. */
function addEstate(w: World): void {
  const r: RngState = { s: (w.seed * 7919 + 17) | 0 };
  const rows = w.h;
  for (let y = rows; y < rows + IND_ROWS; y++) {
    for (let x = 0; x < w.w; x++) {
      const desir = { housing: 10, retail: 12, office: 8, industry: clamp(55 + range(r, -10, 10), 5, 95) };
      w.parcels.push({
        id: w.parcels.length, x, y, code: `${ROW_LETTER[y]}-${x + 1}`, use: "industry", zone: "ind", sqft: 0,
        land: LAND.industry * range(r, 0.9, 1.1), desir, comp: 0, assessed: 0, owner: LOCALS, tenant: null, rent: 0,
        leasePhase: Math.floor(range(r, 0, 6)), vacantFor: 0, boardedUntil: 0, ask: null, listedAt: 0, frozenUntil: 0, mods: [], causes: [],
      });
    }
  }
  w.h = rows + IND_ROWS;
  for (const p of w.parcels) {
    const [lo, hi] = SQFT[p.use];
    p.sqft = Math.round((lo + ((p.id * 2654435761) % 1000) / 1000 * (hi - lo)) / 100) * 100;
  }
  // A couple of the estate's units stand empty from the start.
  const est = w.parcels.filter((p) => p.use === "industry");
  for (let i = 0; i < est.length; i += 3) est[i]!.boardedUntil = -1;
}

/** Independent tenants everywhere, at market rent with a 15-21% rent burden. */
function letEverything(w: World): void {
  let i = 0;
  for (const p of w.parcels) {
    if (p.tenant) continue;
    if (p.boardedUntil < 0) {
      p.boardedUntil = 0;
      p.assessed = value(w, p);
      continue;
    }
    const name = p.use === "housing" ? personName(w) : NPC_NAMES[p.use][i++ % NPC_NAMES[p.use].length]!;
    p.tenant = { op: LOCALS, name, scale: 1, trait: rollTrait(w) };
    p.assessed = value(w, p);
    p.rent = marketRent(w, p);
    p.tenant.scale = p.rent / (range(w.rng, 0.15, 0.21) * potentialRevenue(w, p));
  }
}

function openShop(w: World, p: Parcel, c: Company, name: string, burden = 0.16): void {
  p.use = "retail";
  p.assessed = value(w, p);
  p.rent = marketRent(w, p);
  p.tenant = { op: c.id, name, scale: p.rent / (burden * potentialRevenue(w, p)) };
}

/** Debt at a loan-to-value ratio, wages set so the company clears `targetNet` a month. */
function calibrate(w: World, c: Company, ltv: number, targetNet: number): void {
  c.debt = Math.round(w.parcels.filter((p) => p.owner === c.id).reduce((s, p) => s + value(w, p), 0) * ltv);
  const l = monthAccounts(w, c);
  if (w.parcels.some((p) => p.tenant?.op === c.id)) {
    c.wages = Math.round(l.revenue + l.rentIn - l.rentOut - l.tax - l.upkeep - l.interest - c.allowance - targetNet);
  }
}

function addCompany(w: World, c: Company): void {
  w.companies[c.id] = c;
  if (!w.order.includes(c.id)) w.order.push(c.id);
}

function startPlayer(w: World, bg: Background, homes: { x: number; y: number }[]): void {
  addCompany(w, makePlayer(bg));
  const spots = bg === "heir" ? homes.slice(0, 3) : homes.slice(0, 1);
  for (const s of spots) w.parcels[s.y * w.w + s.x]!.owner = YOU;
}

function intro(w: World): void {
  w.news.push({ month: 0, paper: "Gutter Press", text: "Brasswick rents 'reasonable', says man who owns most of Brasswick", tone: "info" });
}

// ---------------------------------------------------------------- story

const ASHCOMBE_LAND = [
  { x: 5, y: 2 },
  { x: 0, y: 4 },
  { x: 5, y: 9 },
];
const ASHCOMBE_SHOPS = [
  { x: 2, y: 6, name: "Ashcombe Fine Goods" },
  { x: 2, y: 7, name: "The Ashcombe Tea Room" },
  { x: 3, y: 8, name: "Ashcombe & Daughters, Hatters" },
];
const START_LISTINGS = [
  { x: 3, y: 6, mult: 1.18 },
  { x: 1, y: 7, mult: 1.15 },
  { x: 1, y: 2, mult: 1.12 },
  { x: 4, y: 9, mult: 1.2 },
];

/** Story scenario 1: Squeeze the Heir. */
export function newStory(seed: number, bg: Background = "newcomer"): World {
  const w = emptyWorld(seed, "story", "heir", COLS, ROWS, SCENARIO_MONTHS);
  addEstate(w);
  const at = (x: number, y: number) => w.parcels[y * COLS + x]!;
  const prime = at(PRIME.x, PRIME.y);
  prime.prime = true;
  prime.name = "The Ashcombe Building";
  prime.desir.office = 88;
  prime.land *= 1.6;

  startPlayer(w, bg, [
    { x: 4, y: 3 },
    { x: 0, y: 8 },
    { x: 4, y: 5 },
  ]);
  const ash = makeCompany(STORY_RIVALS[0]!, 0, 30000, null);
  addCompany(w, ash);
  prime.owner = ash.id;
  for (const a of ASHCOMBE_LAND) at(a.x, a.y).owner = ash.id;

  letEverything(w);
  for (const s of ASHCOMBE_SHOPS) openShop(w, at(s.x, s.y), ash, s.name);
  // The family firm: an old garment mill, run the way Grandfather ran it.
  const units = estateUnits(w);
  const mill = units.shift();
  if (mill) {
    mill.owner = ash.id;
    openWorks(mill, "garment", ash.id, "Ashcombe Mills", 0.9);
  }
  const bakery = units.shift();
  if (bakery) openWorks(bakery, "bakery", LOCALS, "Brasswick Bakeries", 0.9);
  prime.tenant = { op: LOCALS, name: "Fennimore & Crane, Solicitors", scale: prime.tenant!.scale, trait: "model" };

  ash.allowance = 1500;
  calibrate(w, ash, 0.5, 900);

  for (const l of START_LISTINGS) {
    const p = at(l.x, l.y);
    p.ask = Math.round((value(w, p) * l.mult) / 1000) * 1000;
  }
  w.news.push({ month: 0, paper: "The Lienhaven Ledger", text: "ASHCOMBE HEIR VOWS FAMILY BUILDING 'WILL NEVER BE SOLD, EXCEPT PERHAPS TO A DUKE'", tone: "info" });
  initMarket(w);
  settleWorks(w);
  recordHistory(w);
  intro(w);
  return w;
}

/** Let, tenanted estate units big enough for any factory, smallest first. */
function estateUnits(w: World): Parcel[] {
  return w.parcels.filter((p) => p.zone === "ind" && p.tenant?.op === LOCALS && !p.works && p.sqft >= 9000).sort((a, b) => a.sqft - b.sqft);
}

/** Run the works once so the opening books include them, then fold their profit into overheads. */
function settleWorks(w: World): void {
  for (const p of w.parcels) if (p.works) settleMorale(w, p, p.works);
  worksTick(w);
  for (const id of w.order) {
    const c = w.companies[id]!;
    if (id === YOU || !c.works) continue;
    const profit = c.works.sales - c.works.wages - c.works.supplies;
    c.wages = Math.max(0, Math.round(c.wages + profit));
  }
}

/** Back-compat for tests and old call sites. */
export function newWorld(seed: number): World {
  return newStory(seed);
}

// ---------------------------------------------------------------- sandbox

const START_CASH: Record<Archetype, number> = { heir: 40000, disruptor: 260000, fixer: 120000, ledger: 420000, conglomerate: 650000, brand: 160000 };
const LAND_COUNT: Record<Archetype, [number, number]> = { heir: [3, 5], disruptor: [1, 2], fixer: [2, 3], ledger: [2, 4], conglomerate: [4, 6], brand: [2, 3] };
const SHOP_COUNT: Record<Archetype, [number, number]> = { heir: [2, 3], disruptor: [3, 4], fixer: [1, 2], ledger: [0, 0], conglomerate: [2, 3], brand: [2, 3] };
const LTV: Record<Archetype, number> = { heir: 0.5, disruptor: 0.35, fixer: 0.4, ledger: 0.1, conglomerate: 0.45, brand: 0.4 };
const NET: Record<Archetype, number> = { heir: 900, disruptor: -2500, fixer: 1500, ledger: 2500, conglomerate: 4000, brand: 1500 };

function between(r: RngState, [lo, hi]: [number, number]): number {
  return lo + Math.floor(next(r) * (hi - lo + 1));
}

export interface SandboxOptions {
  rivals: number;
  background: Background;
}

export function newSandbox(seed: number, opts: SandboxOptions): World {
  const cols = 8;
  const rows = 12;
  const w = emptyWorld(seed, "sandbox", "sandbox", cols, rows, 0);
  addEstate(w);
  const n = Math.max(1, Math.min(10, Math.round(opts.rivals)));
  const free = () => w.parcels.filter((p) => p.owner === LOCALS && !p.tenant);

  // Player first, on a quiet edge.
  const edges = w.parcels.filter((p) => (p.x === 0 || p.x === cols - 1) && p.y > 2).map((p) => ({ x: p.x, y: p.y }));
  startPlayer(w, opts.background, [edges[3]!, edges[8]!, edges[12]!]);

  const seeds: RivalSeed[] = procgenRivals(w.rng, n);
  seeds.forEach((s, i) => {
    const c = makeCompany(s, i, START_CASH[s.archetype] * range(w.rng, 0.8, 1.2), w.rng);
    addCompany(w, c);
    const pool = free().filter((p) => p.owner === LOCALS);
    for (let k = between(w.rng, LAND_COUNT[s.archetype]); k > 0 && pool.length; k--) {
      const p = pool.splice(Math.floor(next(w.rng) * pool.length), 1)[0]!;
      p.owner = c.id;
    }
  });
  letEverything(w);
  // Shops go on rented land along and near Lark Street.
  const [l, r] = streetCols(w);
  seeds.forEach((s) => {
    const c = w.companies[s.id]!;
    const spots = w.parcels.filter((p) => p.owner === LOCALS && p.tenant?.op === LOCALS && Math.abs(p.x - (l + r) / 2) <= 1.5 && p.y >= 2);
    for (let k = between(w.rng, SHOP_COUNT[s.archetype]); k > 0 && spots.length; k--) {
      const p = spots.splice(Math.floor(next(w.rng) * spots.length), 1)[0]!;
      openShop(w, p, c, `${c.short} ${pick(w.rng, SHOP_NAMES)}`, range(w.rng, 0.14, 0.18));
    }
    if (s.archetype === "heir") c.allowance = 1200;
    calibrate(w, c, LTV[s.archetype], NET[s.archetype]);
  });

  // Some rivals already run a factory; the town has one of its own.
  const units = estateUnits(w);
  seeds.forEach((sd) => {
    const c = w.companies[sd.id]!;
    if ((c.ai?.industrial ?? 0) < 0.5 || !units.length || next(w.rng) < 0.5) return;
    const u = units.splice(Math.floor(next(w.rng) * units.length), 1)[0]!;
    const kinds = (["papermill", "garment", "bakery", "furniture"] as const).filter((k) => u.sqft >= BIZ[k].minSqft);
    u.owner = c.id;
    openWorks(u, pick(w.rng, [...kinds]), c.id, `${c.short} ${pick(w.rng, ["Works", "Mill", "Manufacturing", "Industries"])}`, 1);
  });
  if (units.length) openWorks(units[0]!, "bakery", LOCALS, "Brasswick Bakeries", range(w.rng, 0.86, 0.96));

  // A few listings to get going.
  const locals = w.parcels.filter((p) => p.owner === LOCALS);
  for (let k = 0; k < 5 && locals.length; k++) {
    const p = locals.splice(Math.floor(next(w.rng) * locals.length), 1)[0]!;
    p.ask = Math.round((value(w, p) * range(w.rng, 1.08, 1.2)) / 1000) * 1000;
  }
  w.news.push({ month: 0, paper: "The Lienhaven Ledger", text: `${n} FIRMS CIRCLE BRASSWICK AS 'NEXT BIG THING' BUZZ GROWS`, tone: "info" });
  w.news.push({ month: 0, paper: "Gutter Press", text: `New face in town: ${BACKGROUNDS[opts.background].name.replace("The ", "a ").toLowerCase()} with money to burn`, tone: "info" });
  initMarket(w);
  settleWorks(w);
  recordHistory(w);
  intro(w);
  return w;
}

export function parcelAt(w: World, x: number, y: number): Parcel | undefined {
  if (x < 0 || y < 0 || x >= w.w || y >= w.h) return undefined;
  return w.parcels[y * w.w + x];
}

export function dateLabel(month: number): string {
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][month % 12];
  return `${m} ${START_YEAR + Math.floor(month / 12)}`;
}
