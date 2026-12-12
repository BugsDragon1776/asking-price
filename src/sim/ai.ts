// Rival AI. Every rival runs this same brain; its Persona decides how.
import { BIZ, FACTORIES, buyoutCost } from "./industry";
// Rivals use the same moves as the player: buying, standing offers,
// lobbying and the scheme list.

import {
  avgNet,
  creditLimit,
  dist,
  label,
  monthAccounts,
  netWorth,
  runway,
  sell,
  shopsOf,
  spend,
  value,
} from "./economy";
import { emit, say } from "./news";
import { chance, next } from "./rng";
import { SCHEMES, blocked, runScheme, schemeCost, type Target } from "./schemes";
import { LOCALS, YOU, type Company, type CompanyId, type Parcel, type SchemeId, type World } from "./types";
import { BILLS } from "./bills";

/** Sale proceeds after paying down the debt secured on the parcel. */
function netProceeds(w: World, c: Company, p: Parcel, price: number): number {
  let pv = 0;
  for (const q of w.parcels) if (q.owner === c.id) pv += value(w, q);
  return price - (pv > 0 ? (c.debt * value(w, p)) / pv : 0);
}

/** Monthly operating costs, for cushions. */
function burnBase(w: World, c: Company): number {
  const l = monthAccounts(w, c);
  return Math.max(3000, l.rentOut + l.wages + l.tax + l.upkeep + l.interest + l.estate + l.services);
}

/** Who to hurt: weak, hated, or simply winning. */
function pickTarget(w: World, me: Company): Company | null {
  let best: Company | null = null;
  let bestScore = -Infinity;
  const leader = w.order.reduce((a, b) => (netWorth(w, a) >= netWorth(w, b) ? a : b));
  for (const id of w.order) {
    if (id === me.id) continue;
    const c = w.companies[id]!;
    if (c.status === "bankrupt") continue;
    const r = runway(w, c);
    let score = (me.grudges[id] ?? 0) + (isFinite(r) ? 30 - Math.min(30, r) : 0) + (id === leader ? 25 : 0) + next(w.rng) * 15;
    if (id === YOU) score += 5; // the newcomer is everyone's favourite target
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

/** A concrete target for a scheme against `victim`, if there is one. */
function aim(w: World, me: Company, id: SchemeId, victim: Company): Target | null {
  const s = SCHEMES[id];
  if (s.on === "company") return { company: victim.id };
  let cands: Parcel[];
  if (s.on === "shop") cands = shopsOf(w, victim.id);
  else if (s.on === "rented") cands = w.parcels.filter((p) => p.owner === victim.id && p.tenant?.op === LOCALS);
  else cands = w.parcels.filter((p) => p.owner === victim.id || p.tenant?.op === victim.id);
  if (id === "agitator") cands = cands.filter((p) => p.works);
  for (const p of cands) if (!blocked(w, me.id, id, { parcel: p.id })) return { parcel: p.id };
  return null;
}

function attack(w: World, me: Company): void {
  const ai = me.ai!;
  if (!chance(w.rng, ai.aggression * 0.3)) return;
  const victim = pickTarget(w, me);
  if (!victim) return;
  const cushion = burnBase(w, me) * ai.cushion * 0.5;
  const list: SchemeId[] = [...ai.favourites, "lawsuit", "rumour", "smear"];
  for (const id of list) {
    const s = SCHEMES[id];
    if (s.tier === 3 && ai.dirt < 0.5) continue;
    if (s.tier === 2 && ai.dirt < 0.25) continue;
    if (me.heat + s.heat > 70) continue; // even crooks lie low sometimes
    if (me.cash - schemeCost(w, me.id, id) < cushion) continue;
    const t = aim(w, me, id, victim);
    if (!t) continue;
    const r = runScheme(w, me.id, id, t);
    if (r.ok) return;
  }
}

function lobby(w: World, me: Company): void {
  const b = w.bill;
  if (!b || b.result || !chance(w.rng, me.ai!.lobbyist * 0.8)) return;
  // How does the bill hit my businesses and land?
  const eff = BILLS[b.id].effect;
  let exposure = 0;
  for (const p of w.parcels) {
    if (p.tenant?.op === me.id) exposure += eff[p.use] * 3;
    if (p.owner === me.id) exposure += eff[p.use];
  }
  if (Math.abs(exposure) < 5 || me.cash < 15000) return;
  const want = exposure > 0 ? 1 : -1;
  const swing = w.councillors
    .filter((c) => c.buyable && ((want < 0 && (b.support[c.id] ?? 0) >= 0.5) || (want > 0 && (b.support[c.id] ?? 0) < 0.5)))
    .sort((x, y) => Math.abs((b.support[x.id] ?? 0) - 0.5) - Math.abs((b.support[y.id] ?? 0) - 0.5))[0];
  if (!swing) return;
  b.support[swing.id] = (b.support[swing.id] ?? 0) + 0.1 * want;
  spend(me, 2500);
  if (chance(w.rng, 0.5)) say(w, "Gutter Press", `${me.short}'s lobbyist seen lunching with Cllr. ${swing.name}. They had the lobster.`, want < 0 ? "bad" : "info");
}

function lifestyle(w: World, me: Company): void {
  if (!me.ai!.lifestyle) return;
  if (w.month % 12 === 0 && me.status === "healthy") {
    const n = avgNet(w, me, 12);
    if (n > 800) me.allowance += 0.7 * (n - 800);
  }
  if ((me.status === "distressed" || me.status === "default") && me.allowance > 600) {
    me.allowance = Math.round(me.allowance * 0.3);
    say(w, "Gutter Press", `${me.boss}'s yacht quietly listed for sale`, "good");
  }
  if (me.status === "healthy" && me.cash > 35000) spend(me, (me.cash - 35000) * 0.6);
}

function bargains(w: World, me: Company): void {
  const ai = me.ai!;
  const cushion = burnBase(w, me) * ai.cushion;
  const deal = w.parcels.find(
    (p) => p.owner !== me.id && p.ask !== null && w.month - p.listedAt >= 1 && p.ask <= value(w, p) * (ai.archetype === "disruptor" ? 1.05 : 0.97),
  );
  if (!deal || me.cash < 20000) return;
  const price = deal.ask!;
  const fromCash = Math.max(0, me.cash - cushion);
  const borrowNeed = Math.max(0, price - fromCash);
  if (borrowNeed > creditLimit(w, me.id) + 10000) return;
  me.debt += borrowNeed;
  me.cash += borrowNeed;
  const from = deal.owner;
  sell(w, deal, me.id, price, "buy");
  if (from === YOU) emit(w, "listing", `${me.short} bought your ${deal.code} for $${Math.round(price).toLocaleString()}.`, false, deal.id);
  say(w, "The Lienhaven Ledger", `${me.name} snaps up ${deal.code}`, from === YOU ? "info" : "bad");
}

/** Now and then a rival opens a factory on an industrial unit: buys one if it must. */
function industry(w: World, me: Company): void {
  const ai = me.ai!;
  const mine = w.parcels.filter((p) => p.tenant?.op === me.id && p.works).length;
  if (mine >= 2 || !chance(w.rng, ai.industrial * 0.04)) return;
  const kind = FACTORIES[Math.floor(next(w.rng) * FACTORIES.length)]!;
  const def = BIZ[kind];
  const site = w.parcels
    .filter((p) => p.zone === "ind" && !p.works && !p.build && p.sqft >= def.minSqft && p.frozenUntil <= w.month && (p.owner === me.id || p.owner === LOCALS))
    .sort((a, b) => (a.owner === me.id ? -1 : 0) - (b.owner === me.id ? -1 : 0) || a.sqft - b.sqft)[0];
  if (!site) return;
  const land = site.owner === me.id ? 0 : Math.round(value(w, site) * 1.1);
  const fit = def.cash * w.priceLevel * 1.4 + buyoutCost(site);
  const cushion = burnBase(w, me) * ai.cushion;
  if (me.cash - cushion < land + fit) return;
  if (land) sell(w, site, me.id, land, "buy");
  spend(me, fit);
  site.tenant = null;
  site.works = undefined;
  site.boardedUntil = w.month + def.months;
  site.build = { until: w.month + def.months, to: kind, cost: fit };
  say(w, "The Lienhaven Ledger", `${me.name} to open ${def.name.toLowerCase()} at ${site.code}: 'jobs, jobs, jobs'`, "info");
}

/** Standing offers on rivals who look shaky. */
function vulture(w: World, me: Company): void {
  const ai = me.ai!;
  if (ai.vulture < 0.3 || !chance(w.rng, ai.vulture * 0.5)) return;
  for (const id of w.order) {
    const c = w.companies[id]!;
    if (id === me.id || (c.status !== "strained" && c.status !== "distressed" && c.status !== "default")) continue;
    const target = w.parcels
      .filter((p) => p.owner === id && !w.offers.some((o) => o.by === me.id && o.parcel === p.id))
      .sort((a, b) => value(w, a) - value(w, b))[0];
    if (!target) continue;
    const price = Math.round(value(w, target) * (0.76 + 0.06 * next(w.rng)));
    if (price > me.cash + creditLimit(w, me.id)) continue;
    w.offers.push({ by: me.id, parcel: target.id, price });
    if (id === YOU) say(w, "Gutter Press", `${me.short} 'circling' your property, sources say`, "bad");
    return;
  }
}

/** Distressed or in default: sell to the best standing offer, else list. */
export function raiseCash(w: World, me: Company): void {
  const burn = Math.max(0, -avgNet(w, me));
  const need = Math.max(0, -me.cash) + 6 * burn;
  // Bridge loan first: the bank lends against the land before anyone defaults.
  if (me.id !== YOU && me.cash < burn * 3) {
    const loan = Math.min(creditLimit(w, me.id), Math.max(0, -me.cash) + burn * 4 + 10000);
    if (loan > 5000) {
      me.debt += loan;
      me.cash += loan;
      if (me.ai?.lifestyle) me.allowance = Math.round(me.allowance * 0.5);
      if (w.mode === "story" || chance(w.rng, 0.5)) say(w, "The Lienhaven Ledger", `${me.short.toUpperCase()} TAKES $${Math.round(loan / 1000)}K BRIDGE LOAN; 'ROUTINE', INSISTS SPOKESMAN`, "good");
    }
  }
  const offers = w.offers
    .map((o) => ({ o, p: w.parcels[o.parcel]! }))
    .filter(({ o, p }) => {
      const buyer = w.companies[o.by];
      return p.owner === me.id && buyer && buyer.status !== "bankrupt" && o.price >= value(w, p) * 0.75 && buyer.cash + creditLimit(w, o.by) >= o.price;
    })
    .sort((x, y) => y.o.price / value(w, y.p) - x.o.price / value(w, x.p));
  const hit = offers[0];
  if (hit) {
    const buyer = w.companies[hit.o.by]!;
    const short = hit.o.price - buyer.cash;
    if (short > 0) {
      buyer.debt += short;
      buyer.cash += short;
    }
    const what = hit.p.name ?? hit.p.code;
    sell(w, hit.p, buyer.id, hit.o.price, "standing offer");
    const price = `$${Math.round(hit.o.price).toLocaleString()}`;
    if (buyer.id === YOU) emit(w, "vulture", `Your standing offer fired: you bought ${what} from ${me.short} for ${price}.`, true, hit.p.id);
    else if (me.id === YOU) emit(w, "vulture", `${buyer.short}'s standing offer fired: you sold ${what} for ${price}.`, true, hit.p.id);
    say(w, "The Lienhaven Ledger", `${me.short.toUpperCase()} SELLS ${hit.p.code} IN QUIET DEAL; ${label(w, buyer.id).toUpperCase()} 'DELIGHTED'`, "info");
    return;
  }
  if (me.id === YOU) return; // the player lists their own land
  const mine = w.parcels.filter((p) => p.owner === me.id);
  if (mine.some((p) => p.ask !== null)) return;
  const sellable = mine.filter((p) => p.frozenUntil <= w.month);
  if (sellable.length === 0) return;
  const disc = me.status === "default" ? 0.82 : 0.9;
  const minor = sellable.filter((p) => !p.prime).sort((x, y) => netProceeds(w, me, x, value(w, x) * disc) - netProceeds(w, me, y, value(w, y) * disc));
  let pickP: Parcel | undefined = minor.find((p) => netProceeds(w, me, p, value(w, p) * disc) >= need);
  if (!pickP) pickP = me.status === "default" || minor.length === 0 ? sellable.find((p) => p.prime) ?? minor[minor.length - 1] : minor[minor.length - 1];
  if (!pickP) return;
  pickP.ask = Math.round((value(w, pickP) * disc) / 1000) * 1000;
  pickP.listedAt = w.month;
  emit(w, "listing", `${me.short} listed ${pickP.name ?? pickP.code} at $${pickP.ask.toLocaleString()} (${Math.round(disc * 100)}% of value).`, true, pickP.id);
  if (pickP.prime) say(w, "The Lienhaven Ledger", `UNTHINKABLE: ${pickP.name!.toUpperCase()} IS FOR SALE`, "good");
}

/** Hire lawyers and PR when the heat is on and the money is there. */
function retainers(w: World, me: Company): void {
  const rich = me.cash > burnBase(w, me) * (me.ai!.cushion + 4);
  if (!me.lawyers && me.heat >= 40 && rich) me.lawyers = true;
  if (!me.pr && me.approval < 40 && rich) me.pr = true;
  if ((me.lawyers || me.pr) && me.status !== "healthy") {
    me.lawyers = false;
    me.pr = false;
  }
}

/** Is this rival near the player's land? Used to aim nuisance lawsuits in story mode. */
export function nearShops(w: World, me: CompanyId, p: Parcel): boolean {
  return shopsOf(w, me).some((s) => dist(s, p) <= 2);
}

export function aiTurn(w: World, id: CompanyId): void {
  const me = w.companies[id]!;
  if (!me.ai || me.status === "bankrupt") return;
  lifestyle(w, me);
  lobby(w, me);
  retainers(w, me);
  if (me.status === "distressed" || me.status === "default") {
    raiseCash(w, me);
    return;
  }
  if (me.status === "healthy") {
    bargains(w, me);
    vulture(w, me);
    industry(w, me);
  }
  attack(w, me);
}
