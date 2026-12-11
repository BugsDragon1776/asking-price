// Everything the player can do. Each action validates, mutates the world and
// returns a short result the UI can show. All actions are deterministic.

import { creditLimit, sell, value } from "./economy";
import { emit, say } from "./tick";
import type { BillId, Parcel, World } from "./types";
import { BILLS } from "./world";

export interface Result {
  ok: boolean;
  msg: string;
}

const fail = (msg: string): Result => ({ ok: false, msg });
const ok = (msg: string): Result => ({ ok: true, msg });
const $ = (n: number) => `$${Math.round(n).toLocaleString()}`;

/** One-off spending: leaves cash now, shows as 'other' on this month's ledger. */
function spend(w: World, amount: number): void {
  w.companies.you.cash -= amount;
  w.companies.you.pendingOther -= amount;
}

export const BILL_COST = 15000;
export const COMMITTEE_MONTHS = 3;

function parcel(w: World, id: number): Parcel | undefined {
  return w.parcels[id];
}

function live(w: World): Result | null {
  if (w.outcome) return fail("The game is over.");
  if (w.companies.you.status === "bankrupt") return fail("You're bankrupt.");
  return null;
}

export function buyAtAsk(w: World, id: number): Result {
  const dead = live(w);
  if (dead) return dead;
  const p = parcel(w, id);
  if (!p || p.ask === null) return fail("That parcel isn't for sale.");
  if (p.owner === "you") return fail("You already own it.");
  if (w.companies.you.cash < p.ask) return fail(`You need ${$(p.ask)} in cash. Borrow against your land?`);
  const price = p.ask;
  const from = p.owner;
  sell(w, p, "you", price, "buy");
  if (from === "ashcombe") say(w, "The Lienhaven Ledger", `ASHCOMBE OFFLOADS ${p.name?.toUpperCase() ?? p.code}`, "good");
  return ok(`Bought ${p.name ?? p.code} for ${$(price)}.`);
}

/** Price at which the owner says yes to an unsolicited offer. */
export function acceptThreshold(w: World, p: Parcel): number {
  const v = value(w, p);
  if (p.owner === "locals") return p.ask !== null ? p.ask * 0.94 : v * 1.1;
  const a = w.companies.ashcombe;
  const pride = p.prime ? 0.15 : 0;
  const base = { healthy: 1.45, strained: 1.2, distressed: 0.9, default: 0.8, bankrupt: 0.7 }[a.status];
  return v * (base + pride);
}

export function makeOffer(w: World, id: number, price: number): Result {
  const dead = live(w);
  if (dead) return dead;
  const p = parcel(w, id);
  if (!p || p.owner === "you") return fail("You can't make an offer on that.");
  if (p.frozenUntil > w.month) return fail("That parcel is tied up in a lawsuit.");
  if (!(price > 0)) return fail("Offer must be above zero.");
  if (w.companies.you.cash < price) return fail(`You don't have ${$(price)} in cash.`);
  if (price < acceptThreshold(w, p)) {
    const who = p.owner === "ashcombe" ? "Ashcombe" : "The owner";
    return fail(`${who} turned down ${$(price)}.`);
  }
  sell(w, p, "you", price, "offer");
  return ok(`Offer accepted: ${p.name ?? p.code} is yours for ${$(price)}.`);
}

export function setStandingOffer(w: World, id: number, price: number): Result {
  const dead = live(w);
  if (dead) return dead;
  const p = parcel(w, id);
  if (!p || p.owner !== "ashcombe") return fail("Standing offers only work on a rival's land.");
  w.offers = w.offers.filter((o) => o.parcel !== id);
  if (price <= 0) return ok("Standing offer cancelled.");
  w.offers.push({ parcel: id, price });
  return ok(`Standing offer of ${$(price)} on ${p.name ?? p.code}. It fires the moment Ashcombe is distressed, if it's at least 75% of value.`);
}

export function listParcel(w: World, id: number, ask: number | null): Result {
  const dead = live(w);
  if (dead) return dead;
  const p = parcel(w, id);
  if (!p || p.owner !== "you") return fail("You don't own that.");
  if (ask === null) {
    p.ask = null;
    return ok(`${p.code} taken off the market.`);
  }
  if (p.frozenUntil > w.month) return fail("Frozen by a lawsuit: it can't be sold yet.");
  if (!(ask > 0)) return fail("Asking price must be above zero.");
  p.ask = Math.round(ask);
  p.listedAt = w.month;
  return ok(`${p.code} listed at ${$(ask)}.`);
}

export function borrow(w: World, amount: number): Result {
  const dead = live(w);
  if (dead) return dead;
  const lim = creditLimit(w, "you");
  if (!(amount > 0)) return fail("Amount must be above zero.");
  if (amount > lim + 0.5) return fail(`The bank will lend at most ${$(lim)} more.`);
  w.companies.you.debt += amount;
  w.companies.you.cash += amount;
  return ok(`Borrowed ${$(amount)}.`);
}

export function repay(w: World, amount: number): Result {
  const dead = live(w);
  if (dead) return dead;
  const c = w.companies.you;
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
  if (w.companies.you.cash < BILL_COST) return fail(`Filing and lobbyists cost ${$(BILL_COST)}.`);
  spend(w, BILL_COST);
  const support: Record<string, number> = {};
  for (const c of w.councillors) {
    support[c.id] = c.lean[id];
    c.lobbied = 0;
  }
  w.bill = { id, voteMonth: w.month + COMMITTEE_MONTHS, support, result: null };
  say(w, "The Lienhaven Ledger", `${BILLS[id].title.toUpperCase()} SENT TO COMMITTEE`, "info");
  if (BILLS[id].effect.retail < 0) emit(w, "vote", "Ashcombe's shops would lose out under this bill. Expect him to lobby against it.", false);
  return ok(`${BILLS[id].title} is in committee. Vote in ${COMMITTEE_MONTHS} months.`);
}

export function lobbyCost(w: World, councillorId: string): number {
  const c = w.councillors.find((k) => k.id === councillorId);
  if (!c) return 0;
  return Math.round(c.price * Math.pow(1.5, c.lobbied));
}

export function lobby(w: World, councillorId: string): Result {
  const dead = live(w);
  if (dead) return dead;
  const b = w.bill;
  if (!b || b.result) return fail("There's no bill in committee.");
  const c = w.councillors.find((k) => k.id === councillorId);
  if (!c) return fail("No such councillor.");
  if (!c.buyable) return fail(`${c.name} can't be bought. Keep your Heat under 30 and he votes on the merits.`);
  if (c.id === "okafor" && w.heat > 40) return fail("Okafor-Finch won't take your calls while your Heat is over 40.");
  const cost = lobbyCost(w, c.id);
  if (w.companies.you.cash < cost) return fail(`You need ${$(cost)}.`);
  spend(w, cost);
  b.support[c.id] = Math.min(1, (b.support[c.id] ?? 0) + 0.2);
  c.lobbied++;
  w.heat = Math.min(100, w.heat + c.heat);
  return ok(`${c.name} is warming to the bill (+Heat ${c.heat}).`);
}
