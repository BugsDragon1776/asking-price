// Dirty tricks. Every company, player or AI, draws from this same list.
// Each one costs cash, raises Heat, and may leave Evidence that an audit can find.

import { label, marketRent, spend } from "./economy";
import { chance } from "./rng";
import { emit, say } from "./news";
import { BIZ, strike } from "./industry";
import { LOCALS, YOU, type CompanyId, type Parcel, type SchemeId, type World } from "./types";

export type Target = { parcel: number } | { company: CompanyId };

export interface SchemeDef {
  id: SchemeId;
  name: string;
  tier: 1 | 2 | 3;
  blurb: string;
  /** What it needs as a target. */
  on: "shop" | "rented" | "parcel" | "company";
  cost: number;
  heat: number;
  /** Chance it leaves an Evidence token. */
  evidence: number;
  /** Chance the victim finds out who did it. */
  traced: number;
}

export const SCHEMES: Record<SchemeId, SchemeDef> = {
  lawsuit: { id: "lawsuit", name: "Nuisance lawsuit", tier: 1, blurb: "Freeze a rival's parcel for 4 months: it can't be sold.", on: "parcel", cost: 6000, heat: 3, evidence: 0, traced: 1 },
  poach: { id: "poach", name: "Tenant poaching", tier: 1, blurb: "Offer their tenant 3 months rent-free in your empty unit of the same type.", on: "rented", cost: 0, heat: 2, evidence: 0, traced: 1 },
  intel: { id: "intel", name: "Private investigator", tier: 1, blurb: "Exact cash, margins and plans on a rival for 6 months.", on: "company", cost: 8000, heat: 4, evidence: 0.1, traced: 0.2 },
  rumour: { id: "rumour", name: "Whisper to the bank", tier: 2, blurb: "'Liquidity concerns.' Their interest rate rises 2 points for 6 months.", on: "company", cost: 10000, heat: 8, evidence: 0.2, traced: 0.35 },
  smear: { id: "smear", name: "Smear video", tier: 2, blurb: "Pay an influencer to roast one of their businesses. Sales -15% for 3 months; their approval drops.", on: "shop", cost: 8000, heat: 7, evidence: 0.15, traced: 0.3 },
  mould: { id: "mould", name: "Mouldy produce", tier: 3, blurb: "Someone slips spoiled food onto their shelves. Sales -35% for 2 months.", on: "shop", cost: 12000, heat: 14, evidence: 0.3, traced: 0.3 },
  inspector: { id: "inspector", name: "Greased inspector", tier: 3, blurb: "A building inspector finds 'violations'. A business shuts for most of a month; a rented unit loses its tenant.", on: "parcel", cost: 20000, heat: 18, evidence: 0.35, traced: 0.25 },
  agitator: { id: "agitator", name: "Union organiser", tier: 2, blurb: "Pay a 'concerned organiser' to work their factory gate. Crew morale -22; a shaky crew may vote to strike.", on: "shop", cost: 9000, heat: 9, evidence: 0.2, traced: 0.3 },
  sweetener: { id: "sweetener", name: "Council sweetener", tier: 3, blurb: "An envelope for a councillor: +35% support on the bill in committee.", on: "company", cost: 15000, heat: 16, evidence: 0.3, traced: 0.2 },
};

export const SCHEME_ORDER: SchemeId[] = ["lawsuit", "poach", "intel", "rumour", "smear", "agitator", "mould", "inspector", "sweetener"];

/** Above this Heat no fixer will take your money. */
export const HEAT_CEILING = 80;
/** Months a business stays on guard after a trick. */
export const GUARD_MONTHS = 8;

/** How often c used this scheme in the last 12 months. */
export function recentUses(w: World, by: CompanyId, id: SchemeId): number {
  const log = w.companies[by]?.schemeLog?.[id] ?? [];
  return log.filter((m) => w.month - m < 12).length;
}

/** The ex-cop background gets cheaper intel and inspectors. Repeat jobs cost more: word gets around. */
export function schemeCost(w: World, by: CompanyId, id: SchemeId): number {
  const c = w.companies[by]!;
  let base = SCHEMES[id].cost * (1 + 0.6 * recentUses(w, by, id));
  if (c.background === "excop" && (id === "intel" || id === "inspector")) base *= 0.6;
  return Math.round(base / 500) * 500;
}

export function schemeHeat(w: World, by: CompanyId, id: SchemeId): number {
  const c = w.companies[by]!;
  const mult = (c.pr ? 0.7 : 1) * (c.background === "excop" ? 0.8 : 1) * (1 + 0.3 * recentUses(w, by, id));
  return SCHEMES[id].heat * mult;
}

function victimOf(w: World, id: SchemeId, t: Target): CompanyId | null {
  if ("company" in t) return t.company;
  const p = w.parcels[t.parcel];
  if (!p) return null;
  const s = SCHEMES[id];
  if (s.on === "shop") return p.tenant && p.tenant.op !== LOCALS ? p.tenant.op : null;
  if (s.on === "rented") return p.owner !== LOCALS && p.tenant?.op === LOCALS ? p.owner : null;
  if (id === "inspector") {
    if (p.tenant && p.tenant.op !== LOCALS) return p.tenant.op;
    return p.owner !== LOCALS && p.tenant ? p.owner : null;
  }
  return p.owner !== LOCALS ? p.owner : null;
}

function vacantMatch(w: World, by: CompanyId, p: Parcel): Parcel | undefined {
  return w.parcels.find((q) => q.owner === by && !q.tenant && q.use === p.use && q.boardedUntil <= w.month);
}

/** Why this scheme can't run right now, or null if it can. */
export function blocked(w: World, by: CompanyId, id: SchemeId, t: Target): string | null {
  const s = SCHEMES[id];
  const c = w.companies[by]!;
  if (w.outcome) return "The game is over.";
  const victim = victimOf(w, id, t);
  if (!victim || !w.companies[victim]) return s.on === "shop" ? "Needs a business a rival runs." : "Needs a rival's property.";
  if (victim === by) return "That's your own.";
  if (w.companies[victim]!.status === "bankrupt") return "They're already finished.";
  if (c.cash < schemeCost(w, by, id)) return `Costs $${schemeCost(w, by, id).toLocaleString()}.`;
  if (s.tier >= 2 && c.heat >= HEAT_CEILING) return `Your Heat is ${Math.round(c.heat)}. Nobody will touch a job for you until it's under ${HEAT_CEILING}.`;
  if ("parcel" in t) {
    const p = w.parcels[t.parcel]!;
    if ((s.on === "shop" || id === "inspector") && (p.guardUntil ?? 0) > w.month)
      return `They're on guard after the last incident: cameras, a night watchman, a lawyer on call. Wait until ${monthName(p.guardUntil!)}.`;
    if (id === "lawsuit" && p.frozenUntil > w.month) return "Already tied up in court.";
    if (id === "poach" && !vacantMatch(w, by, p)) return `You need an empty ${p.use} unit to move them into.`;
    if ((id === "smear" || id === "mould") && p.mods.some((m) => m.until > w.month && m.mult < 1)) return "That business is already reeling.";
    if (id === "mould" && p.use !== "retail") return "Only works on a shop.";
    if (id === "agitator" && !p.works) return "No crew there to stir up.";
    if (id === "agitator" && p.works && p.works.strikeUntil > w.month) return "They're already out on strike.";
  }
  if (id === "sweetener" && (!w.bill || w.bill.result)) return "No bill in committee.";
  if (id === "rumour" && (w.companies[victim]!.rateBumpUntil ?? 0) > w.month) return `Their bank is already nervous, until ${monthName(w.companies[victim]!.rateBumpUntil!)}. It doesn't stack.`;
  if (id === "intel" && (c.intel[victim] ?? 0) > w.month + 1) return "Your investigator is already on it.";
  return null;
}

export interface SchemeResult {
  ok: boolean;
  msg: string;
}

export function runScheme(w: World, by: CompanyId, id: SchemeId, t: Target): SchemeResult {
  const why = blocked(w, by, id, t);
  if (why) return { ok: false, msg: why };
  const s = SCHEMES[id];
  const c = w.companies[by]!;
  const victim = victimOf(w, id, t)!;
  const v = w.companies[victim]!;
  spend(c, schemeCost(w, by, id));
  c.heat = Math.min(100, c.heat + schemeHeat(w, by, id));
  const log = ((c.schemeLog ??= {})[id] ??= []);
  log.push(w.month);
  while (log.length && w.month - log[0]! >= 12) log.shift();
  if (chance(w.rng, s.evidence)) c.evidence.push({ scheme: id, month: w.month, against: victim });
  const traced = chance(w.rng, s.traced);
  if (traced) v.grudges[by] = (v.grudges[by] ?? 0) + s.tier * 10;

  const p = "parcel" in t ? w.parcels[t.parcel]! : null;
  const place = p ? p.tenant?.name ?? p.code : "";
  if (p && (s.on === "shop" || id === "inspector")) p.guardUntil = w.month + GUARD_MONTHS;
  // Lawyered-up victims sometimes get it thrown out.
  if (v.lawyers && (id === "inspector" || id === "lawsuit") && chance(w.rng, 0.5)) {
    c.heat = Math.min(100, c.heat + 5);
    v.grudges[by] = (v.grudges[by] ?? 0) + 10;
    if (victim === YOU) emit(w, "attack", `Someone tried ${s.name.toLowerCase()} on you. Your lawyers got it thrown out.`, false, p?.id);
    return { ok: true, msg: `${v.short}'s lawyers had it thrown out within a week. Your money's gone, and they're asking who paid.` };
  }
  let msg = "";
  switch (id) {
    case "lawsuit":
      p!.frozenUntil = w.month + 4;
      p!.ask = null;
      msg = `${p!.code} is frozen in court for 4 months.`;
      break;
    case "poach": {
      const dest = vacantMatch(w, by, p!)!;
      dest.tenant = { ...p!.tenant!, freeUntil: w.month + 3 };
      dest.rent = Math.min(marketRent(w, dest), p!.rent);
      dest.leasePhase = w.month % 6;
      dest.vacantFor = 0;
      p!.tenant = null;
      p!.vacantFor = 0;
      msg = `${dest.tenant.name} moved from ${p!.code} to your ${dest.code}, rent-free for 3 months.`;
      break;
    }
    case "intel":
      c.intel[victim] = w.month + 6;
      msg = `Your investigator is on ${v.short} for 6 months.`;
      break;
    case "rumour":
      v.rateBump = 0.02 * (v.background === "techbro" ? 2 : 1) * (v.ai?.archetype === "disruptor" ? 2 : 1);
      v.rateBumpUntil = w.month + 6;
      msg = `${v.short}'s bank is 'reviewing the relationship'. Their rate is up ${Math.round(v.rateBump * 100)} points.`;
      break;
    case "smear":
      p!.mods.push({ mult: 0.85, until: w.month + 3, why: "Smear video" });
      v.approval = Math.max(0, v.approval - 6);
      msg = `The video about ${place} is everywhere. Sales down 15% for 3 months.`;
      break;
    case "mould":
      p!.mods.push({ mult: 0.65, until: w.month + 2, why: "Mould scandal" });
      v.approval = Math.max(0, v.approval - 4);
      msg = `Health scare at ${place}. Sales down 35% for 2 months.`;
      break;
    case "inspector":
      if (p!.tenant && p!.tenant.op !== LOCALS) {
        p!.mods.push({ mult: 0.3, until: w.month + 1, why: "Shut for repairs after inspection" });
        msg = `${place} is shut most of next month fixing 'violations'.`;
      } else {
        const name = p!.tenant!.name;
        p!.tenant = null;
        p!.vacantFor = 0;
        p!.boardedUntil = w.month + 2;
        msg = `${p!.code} failed inspection. ${name} moved out.`;
      }
      break;
    case "agitator": {
      const x = p!.works!;
      x.morale = Math.max(0, x.morale - 22);
      x.unrest = x.morale >= 50 ? 0 : x.morale >= 40 ? 1 : x.morale >= 30 ? 2 : 3;
      const trade = BIZ[x.kind].trade;
      w.unrest[trade] = (w.unrest[trade] ?? 0) + 10;
      if (x.unrest === 3 && chance(w.rng, 0.5)) {
        strike(w, p!, x, null);
        msg = `The organiser had them out by Friday. ${place} is on strike.`;
      } else msg = `Leaflets at the gate of ${place}. Morale's down to ${Math.round(x.morale)}.`;
      break;
    }
    case "sweetener": {
      const b = w.bill!;
      const wants = b.sponsor === by ? 1 : -1;
      const swing = w.councillors
        .filter((k) => k.buyable)
        .sort((x, y) => Math.abs((b.support[x.id] ?? 0) - 0.5) - Math.abs((b.support[y.id] ?? 0) - 0.5))[0]!;
      b.support[swing.id] = Math.max(0, Math.min(1, (b.support[swing.id] ?? 0) + 0.35 * wants));
      msg = `Cllr. ${swing.name} found an envelope in their coat. Support ${wants > 0 ? "up" : "down"}.`;
      break;
    }
  }

  // Tell the player when they're hit, or when they did it.
  if (victim === YOU) {
    emit(w, "attack", traced ? `${label(w, by)}: ${s.name}. ${msg}` : `Someone hit you: ${s.name}. ${msg}`, s.tier >= 2, p?.id);
  }
  if (s.tier >= 2 && chance(w.rng, 0.6)) say(w, "Gutter Press", headline(w, id, victim, traced ? by : null), "info");
  return { ok: true, msg };
}

function monthName(m: number): string {
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m % 12]} ${2031 + Math.floor(m / 12)}`;
}

function headline(w: World, id: SchemeId, victim: CompanyId, by: CompanyId | null): string {
  const v = label(w, victim);
  const who = by ? ` ${label(w, by)} denies involvement.` : "";
  switch (id) {
    case "rumour":
      return `Banks 'quietly nervous' about ${v}.${who}`;
    case "smear":
      return `${v} business roasted in viral video: 'the worst flat white in Lienhaven'.${who}`;
    case "mould":
      return `HEALTH SCARE: shoppers find 'something furry' at ${v} store.${who}`;
    case "inspector":
      return `Inspectors find 'irregularities' at ${v} property.${who}`;
    case "agitator":
      return `'Conditions are Victorian', says organiser outside ${v} works.${who}`;
    case "sweetener":
      return `Councillor spotted with 'unusually thick' birthday card.`;
    default:
      return `${v} has a bad week.${who}`;
  }
}

/** Monthly: Heat cools, old evidence expires, audits roll. */
export function heatTick(w: World): void {
  for (const id of w.order) {
    const c = w.companies[id]!;
    if (c.status === "bankrupt") continue;
    const decay = 2 + (c.pr ? 3 : 0) + (c.background === "excop" ? 2 : 0);
    c.heat = Math.max(0, c.heat - decay);
    c.evidence = c.evidence.filter((e) => w.month - e.month < 24);
    // Approval drifts back toward 55; PR speeds it up.
    c.approval += (55 - c.approval) * (c.pr ? 0.15 : 0.05);
    if (c.heat < 50 || !chance(w.rng, 0.25)) continue;
    // Audit.
    let found = 0;
    c.evidence = c.evidence.filter(() => {
      if (chance(w.rng, c.lawyers ? 0.15 : 0.35)) {
        found++;
        return false;
      }
      return true;
    });
    const fine = Math.round((10000 + found * (15000 + Math.max(0, c.cash) * 0.04)) * (c.lawyers ? 0.5 : 1));
    spend(c, fine);
    c.heat = Math.max(0, c.heat - 10);
    let frozen = "";
    if (c.heat >= 65 && found > 0) {
      const asset = w.parcels.filter((p) => p.owner === id && p.frozenUntil <= w.month).sort((a, b) => b.land - a.land)[0];
      if (asset) {
        asset.frozenUntil = w.month + 6;
        asset.ask = null;
        frozen = ` ${asset.code} is frozen for 6 months.`;
      }
    }
    if (id === YOU) {
      emit(w, "audit", `City auditors fined you $${fine.toLocaleString()}${found ? ` and found ${found} piece${found > 1 ? "s" : ""} of evidence` : ""}.${frozen}`, true);
    }
    say(w, "The Lienhaven Ledger", `AUDITORS FINE ${label(w, id).toUpperCase()} $${Math.round(fine / 1000)}K${found ? " AFTER 'DISTURBING' FINDINGS" : ""}`, id === YOU ? "bad" : "good");
  }
}
