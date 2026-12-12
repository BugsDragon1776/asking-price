import type { RngState } from "./rng";
import type { Good, Inventory, Site } from "./market";

export type Use = "housing" | "retail" | "office" | "industry";
export const USES: readonly Use[] = ["housing", "retail", "office", "industry"];
/** Zoning: what a parcel may be used for. Commercial covers shops and offices. */
export type Zone = "res" | "com" | "ind";

/** "you" is the player; every other company id is an AI rival. */
export type CompanyId = string;
export const YOU: CompanyId = "you";
/** A company id, or "locals" for independent small owners. */
export type OwnerId = string;
export const LOCALS: OwnerId = "locals";

export type Status = "healthy" | "strained" | "distressed" | "default" | "bankrupt";
export type BillId = "noise" | "plaza" | "towers";
export type Mode = "story" | "sandbox";
export type Outcome = null | "won-lot" | "won-bankrupt" | "won-last" | "lost-bankrupt" | "timeout";
export type Archetype = "heir" | "disruptor" | "fixer" | "ledger" | "conglomerate" | "brand";
export type Background = "newcomer" | "heir" | "excop" | "techbro";

export interface Persona {
  archetype: Archetype;
  /** 0-1: how often it goes on the attack. */
  aggression: number;
  /** 0-1: willingness to use the dirtiest schemes. */
  dirt: number;
  /** Added to the price it demands before selling (pride). */
  pride: number;
  /** Months of costs it keeps as a cushion before spending. */
  cushion: number;
  /** Spends spare cash on lifestyle (the yacht). */
  lifestyle: boolean;
  /** 0-1: appetite for standing offers on distressed rivals. */
  vulture: number;
  /** 0-1: how stingy it runs a works: fewer staff, lower pay, shakier crews. */
  thrift: number;
  /** 0-1: appetite for opening factories. */
  industrial: number;
  /** 0-1: how hard it lobbies. */
  lobbyist: number;
  /** Favourite schemes, most preferred first. */
  favourites: SchemeId[];
}

export type TenantTrait = "model" | "late" | "party" | "shady" | "artsy" | "family";

export interface Tenant {
  /** Who runs the business: an independent ("locals") or a company. */
  op: OwnerId;
  name: string;
  /** Productivity relative to the parcel's potential revenue. */
  scale: number;
  trait?: TenantTrait;
  /** Rent-free until this month (tenant poaching). */
  freeUntil?: number;
  /** Pays half rent until this month (payment plan). */
  halfUntil?: number;
}

export interface Cause {
  month: number;
  delta: number;
  text: string;
}

export interface Mod {
  /** Multiplies the business revenue on this parcel. */
  mult: number;
  until: number;
  why: string;
}

export interface Parcel {
  id: number;
  x: number;
  y: number;
  code: string;
  name?: string;
  prime?: boolean;
  use: Use;
  zone: Zone;
  /** Floor area. Factories need room. */
  sqft: number;
  land: number;
  desir: Record<Use, number>;
  comp: number;
  assessed: number;
  owner: OwnerId;
  tenant: Tenant | null;
  rent: number;
  leasePhase: number;
  vacantFor: number;
  /** Can't be re-let before this month (trashed, under repair). */
  boardedUntil: number;
  ask: number | null;
  listedAt: number;
  frozenUntil: number;
  mods: Mod[];
  causes: Cause[];
  /** On guard after a dirty trick: no more tricks on it before this month. */
  guardUntil?: number;
  /** A business run with staff: your factories and shops. */
  works?: Works;
  /** A rezoning application before the council. */
  rezone?: { to: Zone; until: number; odds: number; sweet: boolean };
  /** Under conversion until this month. */
  build?: { until: number; to: string; cost: number };
  /** Value of the fit-out (machinery, shopfront), added to land value. */
  fitout?: number;
  /** Monthly history: value and business revenue (last 36 months). */
  hist?: { v: number[]; rev: number[]; rent: number[] };
}

/** Businesses you can run: factories on industrial land, shops on commercial. */
export type BizKind = "papermill" | "garment" | "bakery" | "furniture" | "cafe" | "bakeshop" | "boutique" | "grocer" | "diner" | "furnishop";

export interface WorksMonth {
  month: number;
  made: number;
  sales: number;
  supplies: number;
  wages: number;
  profit: number;
  morale: number;
  staff: number;
  strike: boolean;
}

export interface Works {
  kind: BizKind;
  staff: number;
  /** Pay against the going rate (1 = market wage). */
  pay: number;
  morale: number;
  /** 0 content, 1 grumbling, 2 union meeting, 3 strike vote. */
  unrest: 0 | 1 | 2 | 3;
  strikeUntil: number;
  /** Buy missing inputs from the cheapest delivered house automatically. */
  autoBuy: boolean;
  /** Sell output to the best net bid automatically (else keep it in stock). */
  autoSell: boolean;
  /** Shops: use your own stock of supplies first (at what you paid). */
  ownStock: boolean;
  /** Share of full capacity to run at (0.4-1). The crew needed scales with it. */
  output?: number;
  /** Auto-sell only where the price is at least this share of normal (0 = sell anywhere). */
  floor?: number;
  hist: WorksMonth[];
}

/** A standing delivery: every month, buy at one house and bring it to your depot, or haul stock to a house and sell. */
export interface Order {
  id: number;
  by: CompanyId;
  good: string;
  qty: number;
  kind: "buy" | "sell";
  site: number;
  /** Price limit per unit: don't buy above / sell below. 0 = none. */
  limit: number;
  active: boolean;
  last: string;
}

export interface MonthLedger {
  month: number;
  rentIn: number;
  revenue: number;
  rentOut: number;
  wages: number;
  tax: number;
  upkeep: number;
  interest: number;
  estate: number;
  services: number;
  other: number;
  /** Supplies bought for your businesses, and hauling. */
  supplies: number;
  net: number;
  cash: number;
  worth?: number;
  heat?: number;
  approval?: number;
  debt?: number;
}

export type SchemeId = "smear" | "mould" | "lawsuit" | "rumour" | "inspector" | "poach" | "intel" | "sweetener" | "agitator";

export interface Evidence {
  scheme: SchemeId;
  month: number;
  against: CompanyId;
}

export interface Company {
  id: CompanyId;
  name: string;
  /** Short display name ("Ashcombe"). */
  short: string;
  /** Person behind it and their nickname. */
  boss: string;
  title: string;
  blurb: string;
  color: string;
  ai: Persona | null;
  cash: number;
  debt: number;
  status: Status;
  missed: number;
  allowance: number;
  wages: number;
  pendingOther: number;
  ledger: MonthLedger[];
  heat: number;
  evidence: Evidence[];
  /** Public approval 0-100; low approval hurts the businesses it runs. */
  approval: number;
  lawyers: boolean;
  pr: boolean;
  rateBump: number;
  rateBumpUntil: number;
  /** Who has hurt this company, and how much. */
  grudges: Record<CompanyId, number>;
  /** Insider intel on other companies until this month. */
  intel: Record<CompanyId, number>;
  background?: Background;
  inventory: Inventory;
  /** Months each scheme was used (last 12 months), for escalating prices. */
  schemeLog?: Partial<Record<SchemeId, number[]>>;
  /** Parcel where bought goods are delivered. */
  depot: number | null;
  /** This month's business figures from the works tick (sales, wages, supplies). */
  works?: { sales: number; wages: number; supplies: number };
}

export interface Offer {
  by: CompanyId;
  parcel: number;
  price: number;
}

export interface Councillor {
  id: string;
  name: string;
  ward: string;
  wants: string;
  lean: Record<BillId, number>;
  price: number;
  heat: number;
  buyable: boolean;
  lobbied: number;
}

export interface BillDef {
  id: BillId;
  title: string;
  blurb: string;
  effect: Record<Use, number>;
}

export interface BillState {
  id: BillId;
  sponsor: CompanyId;
  voteMonth: number;
  support: Record<string, number>;
  result: null | "passed" | "failed";
}

export interface Effect {
  use: Use;
  perMonth: number;
  monthsLeft: number;
}

export interface News {
  month: number;
  paper: string;
  text: string;
  tone: "good" | "bad" | "info";
}

export type EventKind =
  | "distress"
  | "listing"
  | "vulture"
  | "vote"
  | "report"
  | "outcome"
  | "audit"
  | "lawsuit"
  | "tenant"
  | "attack"
  | "decision";

export interface GameEvent {
  month: number;
  kind: EventKind;
  text: string;
  pause: boolean;
  parcel?: number;
}

export interface DecisionOption {
  label: string;
  detail: string;
}

/** A choice the player must make (tenant trouble and the like). */
export interface Decision {
  id: number;
  month: number;
  kind: string;
  parcel: number;
  title: string;
  text: string;
  options: DecisionOption[];
  /** Option taken automatically if ignored for 2 months. */
  fallback: number;
}

export interface World {
  version: number;
  seed: number;
  rng: RngState;
  mode: Mode;
  scenario: string;
  month: number;
  /** 0 = no time limit. */
  months: number;
  w: number;
  h: number;
  parcels: Parcel[];
  order: CompanyId[];
  companies: Record<CompanyId, Company>;
  demand: number;
  priceLevel: number;
  baseRate: number;
  offers: Offer[];
  councillors: Councillor[];
  bill: BillState | null;
  billsDone: BillId[];
  effects: Effect[];
  news: News[];
  events: GameEvent[];
  decisions: Decision[];
  nextId: number;
  outcome: Outcome;
  sites: Site[];
  /** Average price vs normal, per good (1 = normal). */
  priceIndex: Partial<Record<Good, number>>;
  marketBase: Partial<Record<Good, number>>;
  /** City-wide monthly history (last 36 months). */
  hist?: CityHist;
  orders: Order[];
  /** Labour unrest per trade (0-100): strikes spread. */
  unrest: Partial<Record<string, number>>;
}

export interface CityHist {
  demand: number[];
  prices: number[];
  rate: number[];
  idx: Partial<Record<Good, number[]>>;
}
