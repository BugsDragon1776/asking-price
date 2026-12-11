// The monthly close: comps fade, leases renew, tenants come and go, books
// close, the rival acts, the council votes.

import {
  B,
  avgNet,
  creditLimit,
  clamp,
  dist,
  marketRent,
  monthAccounts,
  potentialRevenue,
  rentBurden,
  runway,
  sell,
  statusFor,
  value,
} from "./economy";
import { chance, pick, range } from "./rng";
import type { Company, GameEvent, News, Parcel, Status, World } from "./types";
import { BILLS, SCENARIO_MONTHS, dateLabel } from "./world";

export function say(w: World, paper: string, text: string, tone: News["tone"] = "info"): void {
  w.news.push({ month: w.month, paper, text, tone });
  if (w.news.length > 60) w.news.splice(0, w.news.length - 60);
}

export function emit(w: World, kind: GameEvent["kind"], text: string, pause: boolean, parcel?: number): void {
  w.events.push({ month: w.month, kind, text, pause, ...(parcel !== undefined ? { parcel } : {}) });
}

const NPC_NEW: Record<Parcel["use"], string[]> = {
  housing: ["Young professionals", "Grad-student flatshare", "Retired couple", "Remote workers"],
  retail: ["Oat-milk café", "Concept store", "Phone repair", "Natural wine bar", "Dog groomer"],
  office: ["Crypto 'studio'", "Architects", "Recruitment agency", "Podcast network"],
};

export function closeMonth(w: World): void {
  if (w.outcome) return;
  w.month++;
  w.priceLevel *= B.inflation;

  // Lobbied desirability changes phase in.
  for (const e of w.effects) {
    if (e.monthsLeft <= 0) continue;
    for (const p of w.parcels) p.desir[e.use] = clamp(p.desir[e.use] + e.perMonth, 0, 100);
    e.monthsLeft--;
  }
  w.effects = w.effects.filter((e) => e.monthsLeft > 0);

  for (const p of w.parcels) p.comp *= B.compFade;

  if (w.month % 3 === 0) {
    for (const p of w.parcels) p.assessed += 0.5 * (value(w, p) - p.assessed);
  }

  leases(w);
  vacancies(w);
  books(w);
  updateDemand(w);
  for (const id of ["you", "ashcombe"] as const) updateStatus(w, w.companies[id]);
  rivalTurn(w);
  market(w);
  heat(w);
  council(w);
  checkOutcome(w);
  if (w.month % 3 === 0 && !w.outcome) emit(w, "report", `Quarter closed: ${dateLabel(w.month - 1)}`, true);
}

function leases(w: World): void {
  for (const p of w.parcels) {
    if (!p.tenant || w.month % 6 !== p.leasePhase) continue;
    const mr = marketRent(w, p);
    const old = p.rent;
    p.rent = Math.min(mr, old * B.rentStepCap);
    if (p.tenant.op === "locals" && rentBurden(w, p) > B.afford[p.use]) {
      const name = p.tenant.name;
      p.tenant = null;
      p.vacantFor = 0;
      if (p.owner === "you") emit(w, "tenant", `${name} at ${p.code} couldn't afford the new rent and left.`, false, p.id);
      else if (chance(w.rng, 0.35))
        say(w, "Gutter Press", `${name.toUpperCase()} PRICED OUT OF ${p.code} AFTER ${Math.round((p.rent / old - 1) * 100)}% RENT HIKE`, "info");
    }
  }
}

function vacancies(w: World): void {
  for (const p of w.parcels) {
    if (p.tenant) continue;
    p.vacantFor++;
    if (!chance(w.rng, 0.35)) continue;
    const scale = range(w.rng, 0.85, 1.15);
    const rev = scale * potentialRevenue(w, p);
    p.tenant = { op: "locals", name: pick(w.rng, NPC_NEW[p.use]), scale };
    p.rent = Math.min(marketRent(w, p), B.afford[p.use] * 0.9 * rev);
    p.leasePhase = w.month % 6;
    p.vacantFor = 0;
    if (p.owner === "you") emit(w, "tenant", `${p.tenant.name} signed a lease at ${p.code}.`, false, p.id);
  }
}

function books(w: World): void {
  for (const id of ["you", "ashcombe"] as const) {
    const c = w.companies[id];
    if (c.status === "bankrupt") continue;
    const l = monthAccounts(w, c);
    c.cash += l.net - l.other; // one-offs already left the account when they happened
    l.cash = c.cash;
    c.pendingOther = 0;
    c.ledger.push(l);
    if (c.ledger.length > 36) c.ledger.shift();
  }
}

function updateDemand(w: World): void {
  const vac = w.parcels.filter((p) => !p.tenant).length / w.parcels.length;
  const target = clamp(1 - 1.5 * Math.max(0, vac - 0.03), 0.85, 1);
  w.demand += 0.25 * (target - w.demand);
}

const STATUS_RANK: Record<Status, number> = { healthy: 0, strained: 1, distressed: 2, default: 3, bankrupt: 4 };

function updateStatus(w: World, c: Company): void {
  c.missed = c.cash < 0 ? c.missed + 1 : 0;
  const before = c.status;
  c.status = statusFor(w, c);
  if (c.status === before) return;
  const worse = STATUS_RANK[c.status] > STATUS_RANK[before];
  if (c.id === "ashcombe") {
    const msg: Record<Status, string> = {
      healthy: "Ashcombe Estates is back on its feet.",
      strained: "Ashcombe Estates is STRAINED: under 6 months of cash left.",
      distressed: "Ashcombe Estates is DISTRESSED. He has to sell land.",
      default: "Ashcombe Estates MISSED A LOAN PAYMENT.",
      bankrupt: "Ashcombe Estates is BANKRUPT.",
    };
    emit(w, "distress", msg[c.status], worse && c.status !== "strained");
    if (worse && c.status === "distressed")
      say(w, "The Lienhaven Ledger", "ASHCOMBE ESTATES 'EXPLORING STRATEGIC OPTIONS', SOURCES SAY", "good");
    if (worse && c.status === "strained")
      say(w, "Gutter Press", "Ashcombe heir spotted selling the family silver. Literally. On a market stall.", "good");
  } else if (worse) {
    const msg: Record<Status, string> = {
      healthy: "",
      strained: "Your company is STRAINED: under 6 months of cash at this burn rate.",
      distressed: "Your company is DISTRESSED: under 2 months of cash left.",
      default: "You MISSED A LOAN PAYMENT. Three in a row and the bank takes everything.",
      bankrupt: "You are bankrupt.",
    };
    emit(w, "distress", msg[c.status], c.status !== "strained");
  }
}

/** Sale proceeds after paying down the debt secured on the parcel. */
function netProceeds(w: World, c: Company, p: Parcel, price: number): number {
  let pv = 0;
  for (const q of w.parcels) if (q.owner === c.id) pv += value(w, q);
  return price - (pv > 0 ? (c.debt * value(w, p)) / pv : 0);
}

function rivalTurn(w: World): void {
  const a = w.companies.ashcombe;
  if (a.status === "bankrupt") return;
  const mine = w.parcels.filter((p) => p.owner === "ashcombe");
  const burn = Math.max(0, -avgNet(w, a));

  // Every January the heir "reviews" the family allowance: up with income,
  // and only cut once things are dire.
  if (w.month % 12 === 0 && a.status === "healthy") {
    const n = avgNet(w, a, 12);
    if (n > 800) a.allowance += 0.7 * (n - 800);
  }
  if ((a.status === "distressed" || a.status === "default") && a.allowance > 400) {
    a.allowance = Math.round(a.allowance * 0.5);
    say(w, "Gutter Press", "Ashcombe yacht 'Noblesse Oblige' quietly listed for sale", "good");
  }

  // Counter-lobby a bill that hurts his shops.
  if (w.bill && !w.bill.result && BILLS[w.bill.id].effect.retail < 0 && a.cash > 15000 && chance(w.rng, 0.6)) {
    const swing = w.councillors
      .filter((c) => c.buyable && (w.bill!.support[c.id] ?? 0) >= 0.5)
      .sort((x, y) => (w.bill!.support[x.id] ?? 0) - (w.bill!.support[y.id] ?? 0))[0];
    if (swing) {
      w.bill.support[swing.id] = (w.bill.support[swing.id] ?? 0) - 0.1;
      a.cash -= 2500;
      a.pendingOther -= 2500;
      if (chance(w.rng, 0.5)) say(w, "Gutter Press", `Ashcombe's lobbyist seen lunching with Cllr. ${swing.name}. He had the lobster.`, "bad");
    }
  }

  if (a.status === "healthy") {
    // Old money spends like old money: cash above the cushion goes on the yacht.
    if (a.cash > 35000) {
      const spend = (a.cash - 35000) * 0.6;
      a.cash -= spend;
      a.pendingOther -= spend;
    }
    // Bargain hunting on credit: anything listed under value, yours included.
    const deal = w.parcels.find(
      (p) => p.owner !== "ashcombe" && p.ask !== null && w.month - p.listedAt >= 1 && p.ask <= value(w, p) * 0.97,
    );
    if (deal && deal.ask! - 10000 <= creditLimit(w, "ashcombe") && a.cash > 20000) {
      const price = deal.ask!;
      a.debt += price;
      a.cash += price;
      const from = deal.owner;
      sell(w, deal, "ashcombe", price, "buy");
      if (from === "you") emit(w, "listing", `Ashcombe bought your ${deal.code} for $${Math.round(price).toLocaleString()}.`, false, deal.id);
      say(w, "The Lienhaven Ledger", `Ashcombe Estates snaps up ${deal.code} 'for the family'`, "bad");
    }
    return;
  }

  // Strained: strike back with a nuisance lawsuit on one of your parcels near his shops.
  if (a.status === "strained" && a.cash > 12000 && chance(w.rng, 0.2)) {
    const shops = w.parcels.filter((p) => p.tenant?.op === "ashcombe");
    const target = w.parcels.find(
      (p) => p.owner === "you" && p.frozenUntil <= w.month && shops.some((s) => dist(s, p) <= 2),
    );
    if (target) {
      target.frozenUntil = w.month + 4;
      target.ask = null;
      a.cash -= 4000;
      a.pendingOther -= 4000;
      emit(w, "lawsuit", `Ashcombe filed a nuisance lawsuit: ${target.code} is frozen for 4 months (can't be sold).`, true, target.id);
      say(w, "The Lienhaven Ledger", `ASHCOMBE SUES NEIGHBOUR OVER 'VULGAR' BEHAVIOUR AT ${target.code}`, "bad");
    }
  }

  if (a.status !== "distressed" && a.status !== "default") return;

  // Distressed: raise cash. Standing offers fire first, then a public listing.
  const need = Math.max(0, -a.cash) + 6 * burn;
  const offers = w.offers
    .map((o) => ({ o, p: w.parcels[o.parcel]! }))
    .filter(({ o, p }) => p.owner === "ashcombe" && o.price >= value(w, p) * 0.75 && w.companies.you.cash + creditLimit(w, "you") >= o.price)
    .sort((x, y) => y.o.price / value(w, y.p) - x.o.price / value(w, x.p));
  const hit = offers[0];
  if (hit) {
    // Standing offers come with pre-approved financing: draw on the credit line if needed.
    const you = w.companies.you;
    const short = hit.o.price - you.cash;
    if (short > 0) {
      you.debt += short;
      you.cash += short;
    }
    sell(w, hit.p, "you", hit.o.price, "vulture offer");
    emit(w, "vulture", `Your standing offer fired: you bought ${hit.p.name ?? hit.p.code} from Ashcombe for $${Math.round(hit.o.price).toLocaleString()}.`, true, hit.p.id);
    say(w, "The Lienhaven Ledger", `ASHCOMBE SELLS ${hit.p.code} IN QUIET DEAL; BUYER 'DELIGHTED'`, "good");
    return;
  }
  if (mine.some((p) => p.ask !== null)) return;
  const sellable = mine.filter((p) => p.frozenUntil <= w.month);
  if (sellable.length === 0) return;
  const disc = a.status === "default" ? 0.82 : 0.9;
  const minor = sellable.filter((p) => !p.prime).sort((x, y) => netProceeds(w, a, x, value(w, x) * disc) - netProceeds(w, a, y, value(w, y) * disc));
  let pick: Parcel | undefined = minor.find((p) => netProceeds(w, a, p, value(w, p) * disc) >= need);
  if (!pick) pick = a.status === "default" || minor.length === 0 ? sellable.find((p) => p.prime) ?? minor[minor.length - 1] : minor[minor.length - 1];
  if (!pick) return;
  pick.ask = Math.round((value(w, pick) * disc) / 1000) * 1000;
  pick.listedAt = w.month;
  emit(w, "listing", `Ashcombe listed ${pick.name ?? pick.code} at $${pick.ask.toLocaleString()} (${Math.round(disc * 100)}% of value).`, true, pick.id);
  if (pick.prime) say(w, "The Lienhaven Ledger", "UNTHINKABLE: THE ASHCOMBE BUILDING IS FOR SALE", "good");
}

function market(w: World): void {
  for (const p of w.parcels) {
    // Local owners occasionally list.
    if (p.owner === "locals" && p.ask === null && chance(w.rng, 0.012)) {
      p.ask = Math.round((value(w, p) * range(w.rng, 1.08, 1.22)) / 1000) * 1000;
      p.listedAt = w.month;
    }
    if (p.ask === null) continue;
    const age = w.month - p.listedAt;
    if (p.owner === "locals") {
      if (age >= 6) p.ask = null;
      continue;
    }
    // Outside buyers for company listings. Cheap listings go fast, but never
    // in the month they appear, so you always get a look.
    if (age < 1) continue;
    const ratio = p.ask / value(w, p);
    if (chance(w.rng, clamp((1.15 - ratio) * 1.6, 0.04, 0.85))) {
      const seller = p.owner;
      const label = p.name ?? p.code;
      const price = p.ask;
      sell(w, p, "locals", price, "outside buyer");
      if (seller === "you") emit(w, "listing", `Sold ${label} for $${Math.round(price).toLocaleString()}.`, false, p.id);
      else {
        emit(w, "listing", `An outside buyer bought ${label} from Ashcombe for $${Math.round(price).toLocaleString()}.`, !!p.prime, p.id);
        if (p.prime) say(w, "The Lienhaven Ledger", "ASHCOMBE BUILDING SOLD TO OFFSHORE TRUST", "bad");
      }
    }
  }
}

function heat(w: World): void {
  w.heat = Math.max(0, w.heat - B.heatDecay);
  if (w.heat >= 50 && chance(w.rng, 0.25)) {
    const fine = Math.round(Math.max(10000, w.companies.you.cash * 0.04));
    w.companies.you.cash -= fine;
    w.companies.you.pendingOther -= fine;
    w.heat = Math.max(0, w.heat - 10);
    emit(w, "audit", `City auditors fined you $${fine.toLocaleString()} over 'irregular hospitality'.`, true);
    say(w, "Gutter Press", "AUDITORS FIND COUNCILLORS' LOBSTER BUDGET 'IMPLAUSIBLE'", "bad");
  }
}

export function billSupport(w: World): { yes: number; no: number; votes: Record<string, boolean> } {
  const votes: Record<string, boolean> = {};
  let yes = 0;
  if (!w.bill) return { yes: 0, no: 7, votes };
  for (const c of w.councillors) {
    let s = w.bill.support[c.id] ?? 0;
    if (c.id === "brack" && w.heat > 30) s = 0;
    votes[c.id] = s >= 0.5;
    if (votes[c.id]) yes++;
  }
  return { yes, no: w.councillors.length - yes, votes };
}

function council(w: World): void {
  const b = w.bill;
  if (!b || b.result || w.month < b.voteMonth) return;
  const def = BILLS[b.id];
  const { yes, no } = billSupport(w);
  b.result = yes >= 4 ? "passed" : "failed";
  w.billsDone.push(b.id);
  if (b.result === "passed") {
    for (const use of ["housing", "retail", "office"] as const) {
      if (def.effect[use] !== 0) w.effects.push({ use, perMonth: def.effect[use] / 4, monthsLeft: 4 });
    }
    emit(w, "vote", `${def.title} PASSED ${yes}-${no}. Effects phase in over 4 months.`, true);
    say(w, "The Lienhaven Ledger", `COUNCIL PASSES ${def.title.toUpperCase()}, ${yes}-${no}`, "good");
  } else {
    emit(w, "vote", `${def.title} FAILED ${yes}-${no}.`, true);
    say(w, "The Lienhaven Ledger", `${def.title.toUpperCase()} DEFEATED ${yes}-${no}`, "bad");
  }
}

function checkOutcome(w: World): void {
  const prime = w.parcels.find((p) => p.prime)!;
  if (w.companies.you.status === "bankrupt") w.outcome = "lost-bankrupt";
  else if (prime.owner === "you") w.outcome = "won-lot";
  else if (w.companies.ashcombe.status === "bankrupt") w.outcome = "won-bankrupt";
  else if (w.month >= SCENARIO_MONTHS) w.outcome = "timeout";
  if (w.outcome) emit(w, "outcome", w.outcome, true);
}

/** Rough estimate the player sees: months until Ashcombe is distressed. */
export function squeezeMeter(w: World): { months: number; lo: number; hi: number } {
  const a = w.companies.ashcombe;
  const r = runway(w, a);
  if (!isFinite(r)) return { months: Infinity, lo: Infinity, hi: Infinity };
  const months = Math.max(0, r - 2);
  return { months, lo: months * 0.8, hi: months * 1.25 };
}
