// Everything the player can do. Each action validates, mutates the world and
// returns a short result the UI can show. All actions are deterministic.

import { BILLS } from "./bills";
import { BUY_DUTY, creditLimit, label, sell, spend, value } from "./economy";
import { emit, say } from "./news";
import { runScheme, type Target } from "./schemes";
import { resolve } from "./tenants";
import { LOCALS, YOU, type BillId, type Parcel, type SchemeId, type World } from "./types";

export interface Result {
  ok: boolean;
  msg: string;
}

const fail = (msg: string): Result => ({ ok: false, msg });
const ok = (msg: string): Result => ({ ok: true, msg });
const $ = (n: number) => `$${Math.round(n).toLocaleString()}`;

export const BILL_COST = 15000;
export const COMMITTEE_MONTHS = 3;

const you = (w: World) => w.companies[YOU]!;

function live(w: World): Result | null {
  if (w.outcome) return fail("The game is over.");
  if (you(w).status === "bankrupt") return fail("You're bankrupt.");
  return null;
}

export function buyAtAsk(w: World, id: number): Result {
  const dead = live(w);
  if (dead) return dead;
  const p = w.parcels[id];
  if (!p || p.ask === null) return fail("That parcel isn't for sale.");
  if (p.owner === YOU) return fail("You already own it.");
  if (you(w).cash < p.ask * (1 + BUY_DUTY)) return fail(`You need ${$(p.ask * (1 + BUY_DUTY))} in cash, stamp duty included. Borrow against your land?`);
  const price = p.ask;
  const from = p.owner;
  sell(w, p, YOU, price, "buy");
  if (from !== LOCALS) say(w, "The Lienhaven Ledger", `${label(w, from).toUpperCase()} OFFLOADS ${p.name?.toUpperCase() ?? p.code}`, "good");
  return ok(`Bought ${p.name ?? p.code} for ${$(price)}.`);
}

/** Price at which the owner says yes to an unsolicited offer. */
export function acceptThreshold(w: World, p: Parcel): number {
  const v = value(w, p);
  if (p.owner === LOCALS) return p.ask !== null ? p.ask * 0.94 : v * 1.1;
  const c = w.companies[p.owner]!;
  const pride = (c.ai?.pride ?? 0.3) + (p.prime ? 0.15 : 0);
  const base = { healthy: 1 + pride, strained: 1 + pride * 0.45, distressed: 0.9, default: 0.8, bankrupt: 0.7 }[c.status];
  return v * base;
}

export function makeOffer(w: World, id: number, price: number): Result {
  const dead = live(w);
  if (dead) return dead;
  const p = w.parcels[id];
  if (!p || p.owner === YOU) return fail("You can't make an offer on that.");
  if (p.frozenUntil > w.month) return fail("That parcel is tied up in court.");
  if (!(price > 0)) return fail("Offer must be above zero.");
  if (you(w).cash < price) return fail(`You don't have ${$(price)} in cash.`);
  if (price < acceptThreshold(w, p)) {
    const who = p.owner === LOCALS ? "The owner" : label(w, p.owner);
    return fail(`${who} turned down ${$(price)}.`);
  }
  sell(w, p, YOU, price, "offer");
  return ok(`Offer accepted: ${p.name ?? p.code} is yours for ${$(price)}.`);
}

export function setStandingOffer(w: World, id: number, price: number): Result {
  const dead = live(w);
  if (dead) return dead;
  const p = w.parcels[id];
  if (!p || p.owner === LOCALS || p.owner === YOU) return fail("Standing offers only work on a rival's land.");
  w.offers = w.offers.filter((o) => !(o.parcel === id && o.by === YOU));
  if (price <= 0) return ok("Standing offer cancelled.");
  w.offers.push({ by: YOU, parcel: id, price });
  return ok(`Standing offer of ${$(price)} on ${p.name ?? p.code}. It fires when ${label(w, p.owner)} is distressed, if it's at least 75% of value.`);
}

export function listParcel(w: World, id: number, ask: number | null): Result {
  const dead = live(w);
  if (dead) return dead;
  const p = w.parcels[id];
  if (!p || p.owner !== YOU) return fail("You don't own that.");
  if (ask === null) {
    p.ask = null;
    return ok(`${p.code} taken off the market.`);
  }
  if (p.frozenUntil > w.month) return fail("Frozen: it can't be sold yet.");
  if (!(ask > 0)) return fail("Asking price must be above zero.");
  p.ask = Math.round(ask);
  p.listedAt = w.month;
  return ok(`${p.code} listed at ${$(ask)}.`);
}

export function borrow(w: World, amount: number): Result {
  const dead = live(w);
  if (dead) return dead;
  const lim = creditLimit(w, YOU);
  if (!(amount > 0)) return fail("Amount must be above zero.");
  if (amount > lim + 0.5) return fail(`The bank will lend at most ${$(lim)} more.`);
  you(w).debt += amount;
  you(w).cash += amount;
  return ok(`Borrowed ${$(amount)}.`);
}

export function repay(w: World, amount: number): Result {
  const dead = live(w);
  if (dead) return dead;
  const c = you(w);
  const amt = Math.min(amount, c.debt, Math.max(0, c.cash));
  if (!(amt > 0)) return fail("Nothing to repay.");
  c.debt -= amt;
  c.cash -= amt;
  return ok(`Repaid ${$(amt)}.`);
}

export function proposeBill(w: World, id: BillId): Result {
  const dead = live(w);
  if (dead) return dead;
  if (w.bill && !w.bill.result) return fail("A bill is already in committee.");
  if (w.billsDone.includes(id)) return fail("The council already voted on that this term.");
  if (you(w).cash < BILL_COST) return fail(`Filing and lobbyists cost ${$(BILL_COST)}.`);
  spend(you(w), BILL_COST);
  const support: Record<string, number> = {};
  for (const c of w.councillors) {
    support[c.id] = c.lean[id];
    c.lobbied = 0;
  }
  w.bill = { id, sponsor: YOU, voteMonth: w.month + COMMITTEE_MONTHS, support, result: null };
  say(w, "The Lienhaven Ledger", `${BILLS[id].title.toUpperCase()} SENT TO COMMITTEE`, "info");
  emit(w, "vote", "Rivals whose businesses lose out will lobby against it.", false);
  return ok(`${BILLS[id].title} is in committee. Vote in ${COMMITTEE_MONTHS} months.`);
}

export function lobbyCost(w: World, councillorId: string): number {
  const c = w.councillors.find((k) => k.id === councillorId);
  if (!c) return 0;
  const discount = you(w).background === "heir" ? 0.7 : 1;
  return Math.round(c.price * Math.pow(1.5, c.lobbied) * discount);
}

export function lobby(w: World, councillorId: string): Result {
  const dead = live(w);
  if (dead) return dead;
  const b = w.bill;
  if (!b || b.result) return fail("There's no bill in committee.");
  const c = w.councillors.find((k) => k.id === councillorId);
  if (!c) return fail("No such councillor.");
  if (!c.buyable) return fail(`${c.name} can't be bought. Keep your Heat under 30 and he votes on the merits.`);
  if (c.id === "okafor" && you(w).heat > 40) return fail("Okafor-Finch won't take your calls while your Heat is over 40.");
  const cost = lobbyCost(w, c.id);
  if (you(w).cash < cost) return fail(`You need ${$(cost)}.`);
  spend(you(w), cost);
  const dir = b.sponsor === YOU ? 1 : -1;
  b.support[c.id] = Math.max(0, Math.min(1, (b.support[c.id] ?? 0) + 0.2 * dir));
  c.lobbied++;
  you(w).heat = Math.min(100, you(w).heat + c.heat);
  return ok(`${c.name} is warming to your view (+Heat ${c.heat}).`);
}

export function scheme(w: World, id: SchemeId, target: Target): Result {
  const dead = live(w);
  if (dead) return dead;
  return runScheme(w, YOU, id, target);
}

export function setServices(w: World, lawyers: boolean, pr: boolean): Result {
  const c = you(w);
  c.lawyers = lawyers;
  c.pr = pr;
  return ok(`${lawyers ? "Lawyers on retainer" : "No lawyers"} · ${pr ? "PR firm hired" : "No PR firm"}.`);
}

export function decide(w: World, decisionId: number, choice: number): Result {
  const d = w.decisions.find((x) => x.id === decisionId);
  if (!d) return fail("That's already been dealt with.");
  return ok(resolve(w, d, choice));
}
