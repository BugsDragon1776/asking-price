// Scenario setup for the vertical slice: "Squeeze the Heir".
// One district (Brasswick, 6 x 10 parcels), you vs Barnaby Ashcombe III.

import { B, clamp, marketRent, monthAccounts, potentialRevenue, value } from "./economy";
import { range, type RngState } from "./rng";
import type { BillDef, BillId, Company, Councillor, Parcel, Use, World } from "./types";

export const SAVE_VERSION = 1;
export const SCENARIO_MONTHS = 60;
export const START_YEAR = 2031;
export const COLS = 6;
export const ROWS = 10;
/** Lark Street, the retail spine, runs north-south through columns 2 and 3. */
export const MAIN_COLS = [2, 3];

export const PRIME = { x: 2, y: 0 };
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
const YOUR_START = { x: 4, y: 3 };
const START_LISTINGS = [
  { x: 3, y: 6, mult: 1.18 },
  { x: 1, y: 7, mult: 1.15 },
  { x: 1, y: 2, mult: 1.12 },
  { x: 4, y: 9, mult: 1.2 },
];

export const BILLS: Record<BillId, BillDef> = {
  noise: {
    id: "noise",
    title: "Brasswick Quiet Nights Ordinance",
    blurb: "Shops and bars close at 9 p.m. Residents sleep; Lark Street's tills go quiet.",
    effect: { housing: 14, retail: -16, office: 2 },
  },
  plaza: {
    id: "plaza",
    title: "Lark Street Pedestrian Plaza",
    blurb: "Close Lark Street to cars. Foot traffic up, deliveries and commuters furious.",
    effect: { housing: -4, retail: 14, office: -6 },
  },
  towers: {
    id: "towers",
    title: "Brasswick North Office Upzoning",
    blurb: "Let the towers creep south from Ledger Square. Neighbours lose their light.",
    effect: { housing: -8, retail: 2, office: 15 },
  },
};

function councillors(): Councillor[] {
  const c = (
    id: string,
    name: string,
    ward: string,
    wants: string,
    lean: Record<BillId, number>,
    price: number,
    heat: number,
    buyable = true,
  ): Councillor => ({ id, name, ward, wants, lean, price, heat, buyable, lobbied: 0 });
  return [
    c("vane", "Prudence Vane-Whitlock", "Gilt Hill", "Heritage, quiet", { noise: 0.7, plaza: 0.45, towers: 0.1 }, 12000, 3),
    c("pell", "Garrison Pell", "Ledger Sq.", "Low taxes", { noise: 0.4, plaza: 0.42, towers: 0.62 }, 6000, 4),
    c("brack", "Wendell Brack", "Sump", "Reform. Can't be bought", { noise: 0.56, plaza: 0.48, towers: 0.35 }, 0, 0, false),
    c("rusk", '"Big" Dale Rusk', "Kilnworks", "Jobs, unions", { noise: 0.3, plaza: 0.55, towers: 0.6 }, 10000, 5),
    c("okafor", "Marisol Okafor-Finch", "Pinemoss", "Schools, safety", { noise: 0.74, plaza: 0.5, towers: 0.4 }, 9000, 1),
    c("lark", "Teddy Lark", "Brasswick", "Nightlife, himself", { noise: 0.05, plaza: 0.62, towers: 0.42 }, 4000, 6),
    c("halvorsen", "Dr. Ines Halvorsen", "Quill Heights", "Innovation, transit", { noise: 0.4, plaza: 0.56, towers: 0.7 }, 11000, 1),
  ];
}

const ROW_LETTER = "ABCDEFGHIJ";

function desirFor(r: RngState, x: number, y: number): Record<Use, number> {
  const onMain = MAIN_COLS.includes(x);
  const north = (ROWS - 1 - y) / (ROWS - 1); // 1 at the Ledger Square edge
  const edge = x === 0 || x === COLS - 1;
  const n = () => range(r, -7, 7);
  return {
    housing: clamp(48 + (onMain ? -14 : 8) + (edge ? 8 : 0) - north * 12 + n(), 5, 95),
    retail: clamp(40 + (onMain ? 30 : -12) + north * 6 + n(), 5, 95),
    office: clamp(30 + north * 45 + (onMain ? 6 : 0) + n(), 5, 95),
  };
}

function useFor(x: number, y: number, d: Record<Use, number>): Use {
  if (y <= 1) return "office";
  if (MAIN_COLS.includes(x)) return "retail";
  return d.housing >= d.retail ? "housing" : "retail";
}

const LAND: Record<Use, number> = { housing: 235000, retail: 270000, office: 320000 };

const NPC_NAMES: Record<Use, string[]> = {
  housing: ["Walk-up flats", "Row houses", "Artists' lofts", "Duplex", "Studio flats", "Boarding house"],
  retail: ["Record shop", "Taqueria", "Vintage clothes", "Bike repair", "Bakery", "Bookshop", "Tattoo parlour", "Late-night diner"],
  office: ["Ad agency", "Law chambers", "Design studio", "Insurance brokers", "Start-up loft"],
};

export function newWorld(seed: number): World {
  const rng: RngState = { s: seed | 0 };
  const parcels: Parcel[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const desir = desirFor(rng, x, y);
      const use = useFor(x, y, desir);
      const isPrime = x === PRIME.x && y === PRIME.y;
      if (isPrime) desir.office = 88;
      parcels.push({
        id: parcels.length,
        x,
        y,
        code: `${ROW_LETTER[y]}-${x + 1}`,
        use,
        land: LAND[use] * range(rng, 0.9, 1.1) * (isPrime ? 1.6 : 1),
        desir,
        comp: 0,
        assessed: 0,
        owner: "locals",
        tenant: null,
        rent: 0,
        leasePhase: Math.floor(range(rng, 0, 6)),
        vacantFor: 0,
        ask: null,
        listedAt: 0,
        frozenUntil: 0,
        causes: [],
        ...(isPrime ? { prime: true, name: "The Ashcombe Building" } : {}),
      });
    }
  }
  const at = (x: number, y: number) => parcels[y * COLS + x]!;

  const mk = (id: "you" | "ashcombe", name: string, cash: number): Company => ({
    id,
    name,
    cash,
    debt: 0,
    status: "healthy",
    missed: 0,
    wages: 0,
    allowance: 0,
    pendingOther: 0,
    ledger: [],
  });

  const w: World = {
    version: SAVE_VERSION,
    seed,
    rng,
    month: 0,
    w: COLS,
    h: ROWS,
    parcels,
    companies: { you: mk("you", "You", 600000), ashcombe: mk("ashcombe", "Ashcombe Estates", 30000) },
    demand: 1,
    priceLevel: 1,
    baseRate: B.baseRate,
    heat: 0,
    offers: [],
    councillors: councillors(),
    bill: null,
    billsDone: [],
    effects: [],
    news: [],
    events: [],
    outcome: null,
  };

  // Ownership.
  at(PRIME.x, PRIME.y).owner = "ashcombe";
  for (const a of ASHCOMBE_LAND) at(a.x, a.y).owner = "ashcombe";
  at(YOUR_START.x, YOUR_START.y).owner = "you";

  // Tenants: independents everywhere, Ashcombe runs three shops on rented land.
  let i = 0;
  for (const p of parcels) {
    const names = NPC_NAMES[p.use];
    p.tenant = { op: "locals", name: names[i++ % names.length]!, scale: 1 };
    p.assessed = value(w, p);
    p.rent = marketRent(w, p);
    // Pick a scale that puts the starting rent burden at 15-21%.
    p.tenant.scale = p.rent / (range(rng, 0.15, 0.21) * potentialRevenue(w, p));
  }
  for (const s of ASHCOMBE_SHOPS) {
    const p = at(s.x, s.y);
    p.use = "retail";
    p.assessed = value(w, p);
    p.rent = marketRent(w, p);
    p.tenant = { op: "ashcombe", name: s.name, scale: p.rent / (0.16 * potentialRevenue(w, p)) };
  }
  const prime = at(PRIME.x, PRIME.y);
  prime.tenant = { op: "locals", name: "Fennimore & Crane, Solicitors", scale: prime.tenant!.scale };

  // Ashcombe: 50% loan-to-value, wages calibrated so he clears about $900 a month.
  const ash = w.companies.ashcombe;
  let v = 0;
  for (const p of parcels) if (p.owner === "ashcombe") v += value(w, p);
  ash.debt = Math.round(v * 0.5);
  const before = monthAccounts(w, ash);
  ash.wages = Math.round(before.revenue + before.rentIn - before.rentOut - before.tax - before.upkeep - before.interest - 900) - 1500;
  ash.allowance = 1500;

  for (const l of START_LISTINGS) {
    const p = at(l.x, l.y);
    p.ask = Math.round(value(w, p) * l.mult / 1000) * 1000;
    p.listedAt = 0;
  }

  w.news.push({
    month: 0,
    paper: "The Lienhaven Ledger",
    text: "ASHCOMBE HEIR VOWS FAMILY BUILDING 'WILL NEVER BE SOLD, EXCEPT PERHAPS TO A DUKE'",
    tone: "info",
  });
  w.news.push({
    month: 0,
    paper: "Gutter Press",
    text: "Brasswick rents 'reasonable', says man who owns most of Brasswick",
    tone: "info",
  });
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
