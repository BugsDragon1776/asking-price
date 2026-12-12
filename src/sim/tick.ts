// The monthly close: comps fade, leases renew, tenants come and go, books
// close, rivals act, the council votes, auditors audit.

import { aiTurn, raiseCash } from "./ai";
import { BILLS } from "./bills";
import { B, clamp, marketRent, monthAccounts, potentialRevenue, rentBurden, runway, sell, statusFor, value } from "./economy";
import { emit, say } from "./news";
import { chance, pick, range } from "./rng";
import { heatTick } from "./schemes";
import { marketTick } from "./market";
import { recordHistory } from "./history";
import { buildTick, ordersTick, worksTick, rezoneTick } from "./industry";
import { personName, rollTrait, tenantTick } from "./tenants";
import { LOCALS, YOU, type Company, type Parcel, type Status, type World } from "./types";
import { dateLabel } from "./world";

export { say, emit } from "./news";

const NPC_NEW: Record<Parcel["use"], string[]> = {
  housing: [],
  retail: ["Oat-milk café", "Concept store", "Phone repair", "Natural wine bar", "Dog groomer", "Ramen bar"],
  office: ["Crypto 'studio'", "Architects", "Recruitment agency", "Podcast network"],
  industry: ["Van hire", "Cold store", "Joinery", "Sign makers", "Microbrewery", "Scrap dealer"],
};

export function closeMonth(w: World): void {
  if (w.outcome) return;
  w.month++;
  w.priceLevel *= B.inflation;

  for (const e of w.effects) {
    if (e.monthsLeft <= 0) continue;
    for (const p of w.parcels) p.desir[e.use] = clamp(p.desir[e.use] + e.perMonth, 0, 100);
    e.monthsLeft--;
  }
  w.effects = w.effects.filter((e) => e.monthsLeft > 0);

  for (const p of w.parcels) {
    p.comp *= B.compFade;
    if (p.mods.length) p.mods = p.mods.filter((m) => m.until > w.month);
  }
  if (w.month % 3 === 0) for (const p of w.parcels) p.assessed += 0.5 * (value(w, p) - p.assessed);

  marketTick(w);
  buildTick(w);
  rezoneTick(w);
  worksTick(w);
  ordersTick(w);
  leases(w);
  vacancies(w);
  tenantTick(w);
  books(w);
  updateDemand(w);
  for (const id of w.order) updateStatus(w, w.companies[id]!);
  // Rivals act in a rotating order so nobody always moves first.
  const n = w.order.length;
  for (let i = 0; i < n; i++) aiTurn(w, w.order[(i + w.month) % n]!);
  const you = w.companies[YOU]!;
  if (you.status === "distressed" || you.status === "default") raiseCash(w, you);
  market(w);
  heatTick(w);
  council(w);
  // No orphaned plant: a works needs someone running it.
  for (const p of w.parcels) if (p.works && !p.tenant) p.works = undefined;
  recordHistory(w);
  checkOutcome(w);
  if (w.month % 3 === 0 && !w.outcome) emit(w, "report", `Quarter closed: ${dateLabel(w.month - 1)}`, true);
}

function leases(w: World): void {
  for (const p of w.parcels) {
    if (!p.tenant || w.month % 6 !== p.leasePhase) continue;
    const mr = marketRent(w, p);
    const old = p.rent;
    p.rent = Math.min(mr, old * B.rentStepCap);
    if (p.tenant.op === LOCALS && rentBurden(w, p) > B.afford[p.use]) {
      const name = p.tenant.name;
      p.tenant = null;
      p.vacantFor = 0;
      if (p.owner === YOU) emit(w, "tenant", `${name} at ${p.code} couldn't afford the new rent and left.`, false, p.id);
      else if (chance(w.rng, 0.35)) say(w, "Gutter Press", `${name.toUpperCase()} PRICED OUT OF ${p.code} AFTER ${Math.round((p.rent / old - 1) * 100)}% RENT HIKE`, "info");
    }
  }
}

function vacancies(w: World): void {
  for (const p of w.parcels) {
    if (p.tenant) continue;
    p.vacantFor++;
    if (p.boardedUntil > w.month || !chance(w.rng, 0.35)) continue;
    const scale = range(w.rng, 0.85, 1.15);
    const rev = scale * potentialRevenue(w, p);
    const name = p.use === "housing" ? personName(w) : pick(w.rng, NPC_NEW[p.use]);
    p.tenant = { op: LOCALS, name, scale, trait: rollTrait(w) };
    p.rent = Math.min(marketRent(w, p), B.afford[p.use] * 0.9 * rev);
    p.leasePhase = w.month % 6;
    p.vacantFor = 0;
    if (p.owner === YOU) emit(w, "tenant", `${name} signed a lease at ${p.code}.`, false, p.id);
  }
}

function books(w: World): void {
  for (const id of w.order) {
    const c = w.companies[id]!;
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
  if (c.status === "bankrupt") return;
  c.missed = c.cash < 0 ? c.missed + 1 : 0;
  const before = c.status;
  c.status = statusFor(w, c);
  if (c.status === before) return;
  const worse = STATUS_RANK[c.status] > STATUS_RANK[before];
  if (c.id !== YOU) {
    const msg: Record<Status, string> = {
      healthy: `${c.short} is back on its feet.`,
      strained: `${c.short} is STRAINED: under 6 months of cash left.`,
      distressed: `${c.short} is DISTRESSED and has to sell land.`,
      default: `${c.short} MISSED A LOAN PAYMENT.`,
      bankrupt: `${c.short} is BANKRUPT.`,
    };
    emit(w, "distress", msg[c.status], worse && c.status !== "strained");
    if (worse && c.status === "distressed") say(w, "The Lienhaven Ledger", `${c.name.toUpperCase()} 'EXPLORING STRATEGIC OPTIONS', SOURCES SAY`, "good");
    if (worse && c.status === "strained" && c.ai?.lifestyle) say(w, "Gutter Press", `${c.boss} spotted selling the family silver. Literally. On a market stall.`, "good");
    if (c.status === "bankrupt") liquidate(w, c);
  } else if (worse) {
    const msg: Record<Status, string> = {
      healthy: "",
      strained: "Your company is STRAINED: under 6 months of cash at this burn rate.",
      distressed: "Your company is DISTRESSED: under 2 months of cash left. Rivals' standing offers on your land can fire.",
      default: "You MISSED A LOAN PAYMENT. Three in a row and the bank takes everything.",
      bankrupt: "You are bankrupt.",
    };
    emit(w, "distress", msg[c.status], c.status !== "strained");
  }
}

/** A bankrupt rival's land goes to auction: standing offers first, then 70% of value. */
function liquidate(w: World, c: Company): void {
  for (const p of w.parcels) {
    if (p.tenant?.op === c.id) {
      p.tenant = null;
      p.vacantFor = 0;
    }
    if (p.owner !== c.id) continue;
    const best = w.offers
      .filter((o) => o.parcel === p.id && o.by !== c.id && w.companies[o.by]?.status !== "bankrupt")
      .sort((a, b) => b.price - a.price)[0];
    const price = best ? Math.max(best.price * 0.9, value(w, p) * 0.7) : value(w, p) * 0.7;
    const buyer = best && w.companies[best.by]!.cash + 1 >= price ? best.by : LOCALS;
    sell(w, p, buyer, price, "foreclosure auction");
    if (buyer === YOU) emit(w, "vulture", `You won ${p.name ?? p.code} at ${c.short}'s foreclosure auction.`, false, p.id);
  }
  c.debt = 0;
  w.offers = w.offers.filter((o) => o.by !== c.id);
}

function market(w: World): void {
  for (const p of w.parcels) {
    if (p.owner === LOCALS && p.ask === null && chance(w.rng, 0.012)) {
      p.ask = Math.round((value(w, p) * range(w.rng, 1.08, 1.22)) / 1000) * 1000;
      p.listedAt = w.month;
    }
    if (p.ask === null) continue;
    const age = w.month - p.listedAt;
    if (p.owner === LOCALS) {
      if (age >= 6) p.ask = null;
      continue;
    }
    // Outside buyers. Cheap listings go fast, but never in the month they appear.
    if (age < 1) continue;
    const ratio = p.ask / value(w, p);
    if (chance(w.rng, clamp((1.15 - ratio) * 1.6, 0.04, 0.85))) {
      const seller = p.owner;
      const label = p.name ?? p.code;
      const price = p.ask;
      sell(w, p, LOCALS, price, "outside buyer");
      if (seller === YOU) emit(w, "listing", `Sold ${label} for $${Math.round(price).toLocaleString()}.`, false, p.id);
      else emit(w, "listing", `An outside buyer bought ${label} from ${w.companies[seller]!.short} for $${Math.round(price).toLocaleString()}.`, !!p.prime, p.id);
      if (p.prime) say(w, "The Lienhaven Ledger", `${label.toUpperCase()} SOLD TO OFFSHORE TRUST`, "bad");
    }
  }
}

export function billSupport(w: World): { yes: number; no: number; votes: Record<string, boolean> } {
  const votes: Record<string, boolean> = {};
  let yes = 0;
  if (!w.bill) return { yes: 0, no: 7, votes };
  const sponsor = w.companies[w.bill.sponsor];
  for (const c of w.councillors) {
    let s = w.bill.support[c.id] ?? 0;
    if (c.id === "brack" && (sponsor?.heat ?? 0) > 30) s = 0;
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
  const you = w.companies[YOU]!;
  const prime = w.parcels.find((p) => p.prime);
  const standing = w.order.filter((id) => id !== YOU && w.companies[id]!.status !== "bankrupt");
  if (you.status === "bankrupt") w.outcome = "lost-bankrupt";
  else if (w.mode === "story" && prime?.owner === YOU) w.outcome = "won-lot";
  else if (w.mode === "story" && standing.length === 0) w.outcome = "won-bankrupt";
  else if (w.mode === "sandbox" && standing.length === 0) w.outcome = "won-last";
  else if (w.months > 0 && w.month >= w.months) w.outcome = "timeout";
  if (w.outcome) emit(w, "outcome", w.outcome, true);
}

/** Rough estimate the player sees: months until a rival is distressed. */
export function squeezeMeter(w: World, id = "ashcombe"): { months: number; lo: number; hi: number } {
  const a = w.companies[id];
  if (!a) return { months: Infinity, lo: Infinity, hi: Infinity };
  const r = runway(w, a);
  if (!isFinite(r)) return { months: Infinity, lo: Infinity, hi: Infinity };
  const months = Math.max(0, r - 2);
  return { months, lo: months * 0.8, hi: months * 1.25 };
}
