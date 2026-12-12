import type { RngState } from "./rng";
import type { Good, Inventory, Site } from "./market";

export type Use = "housing" | "retail" | "office";
export const USES: readonly Use[] = ["housing", "retail", "office"];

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
  net: number;
  cash: number;
}

export type SchemeId = "smear" | "mould" | "lawsuit" | "rumour" | "inspector" | "poach" | "intel" | "sweetener";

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
  /** Parcel where bought goods are delivered. */
  depot: number | null;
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
}
