import type { RngState } from "./rng";

export type Use = "housing" | "retail" | "office";
export const USES: readonly Use[] = ["housing", "retail", "office"];

export type CompanyId = "you" | "ashcombe";
export type OwnerId = CompanyId | "locals";
export type Status = "healthy" | "strained" | "distressed" | "default" | "bankrupt";
export type BillId = "noise" | "plaza" | "towers";
export type Outcome = null | "won-lot" | "won-bankrupt" | "lost-bankrupt" | "timeout";

export interface Tenant {
  /** Who runs the business: an independent ("locals") or a company. */
  op: OwnerId;
  name: string;
  /** Productivity relative to the parcel's potential revenue. */
  scale: number;
}

export interface Cause {
  month: number;
  delta: number;
  text: string;
}

export interface Parcel {
  id: number;
  x: number;
  y: number;
  code: string;
  name?: string;
  prime?: boolean;
  use: Use;
  /** Base land value before desirability, demand and price level. */
  land: number;
  desir: Record<Use, number>;
  /** Comp premium C, -0.40 .. +0.60. */
  comp: number;
  assessed: number;
  owner: OwnerId;
  tenant: Tenant | null;
  /** Contract rent per month. */
  rent: number;
  leasePhase: number;
  vacantFor: number;
  ask: number | null;
  listedAt: number;
  frozenUntil: number;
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
  other: number;
  net: number;
  cash: number;
}

export interface Company {
  id: CompanyId;
  name: string;
  cash: number;
  debt: number;
  status: Status;
  missed: number;
  /** Lifestyle spending treated as a running cost (Ashcombe's estate, yacht, club fees). */
  allowance: number;
  /** Base monthly wages for businesses the company operates. */
  wages: number;
  /** One-off costs/income this month (lobbying, fines, lawsuits). */
  pendingOther: number;
  ledger: MonthLedger[];
}

export interface Offer {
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

export type EventKind = "distress" | "listing" | "vulture" | "vote" | "report" | "outcome" | "audit" | "lawsuit" | "tenant";

export interface GameEvent {
  month: number;
  kind: EventKind;
  text: string;
  pause: boolean;
  parcel?: number;
}

export interface World {
  version: number;
  seed: number;
  rng: RngState;
  month: number;
  w: number;
  h: number;
  parcels: Parcel[];
  companies: Record<CompanyId, Company>;
  demand: number;
  priceLevel: number;
  baseRate: number;
  heat: number;
  offers: Offer[];
  councillors: Councillor[];
  bill: BillState | null;
  billsDone: BillId[];
  effects: Effect[];
  news: News[];
  events: GameEvent[];
  outcome: Outcome;
}
