// The bottom-sheet panels: parcel card, rivals, city hall, books, help.

import {
  B,
  BILLS,
  BILL_COST,
  COMMITTEE_MONTHS,
  SCHEMES,
  SCHEME_ORDER,
  BUY_DUTY,
  SELL_FEE,
  HEAT_CEILING,
  recentUses,
  schemeHeat,
  TRAIT_LABEL,
  YOU,
  LOCALS,
  avgNet,
  billSupport,
  blocked,
  borrow,
  buyAtAsk,
  creditGrade,
  creditLimit,
  dateLabel,
  fundamental,
  hasIntel,
  interestRate,
  label,
  listParcel,
  lobby,
  lobbyCost,
  makeOffer,
  marketRent,
  monthAccounts,
  netWorth,
  proposeBill,
  rentBurden,
  repay,
  runway,
  scheme,
  schemeCost,
  setServices,
  setStandingOffer,
  squeezeMeter,
  tenantRevenue,
  value,
  type BillId,
  type Company,
  type Good,
  type Parcel,
  type Result,
  type SchemeId,
  type Status,
  type World,
} from "../sim";
import { exact, h, money, pct } from "./dom";
import { businessSection, convertSection } from "./business";
import { ZONE_LABEL } from "../sim";

export type Tab = "parcel" | "rival" | "market" | "hall" | "books" | "help";

export interface Ctx {
  w: World;
  selected: number | null;
  rival: string | null;
  good: Good | null;
  sliders: Record<string, number>;
  act: (r: Result) => void;
  select: (id: number) => void;
  openRival: (id: string | null) => void;
  openDecision: (id: number) => void;
  openGood: (g: Good | null) => void;
  focusSite: (id: number) => void;
  rerender: () => void;
}

export const USE_LABEL: Record<Parcel["use"], string> = { housing: "Housing", retail: "Retail", office: "Offices", industry: "Industrial" };

export function statusPill(s: Status): HTMLElement {
  return h("span", { class: `pill st-${s}` }, s.toUpperCase());
}

function dot(c: Company): HTMLElement {
  return h("i", { class: "cdot", style: `background:${c.color}` });
}

/** A label/value line. With a stat key, tapping it opens the graph sheet. */
function row(lbl: string, val: Node | string, cls = "", key?: string): HTMLElement {
  return h("div", key ? { class: `kv tap ${cls}`, "data-stat": key } : { class: `kv ${cls}` }, h("span", {}, lbl), h("b", {}, val, key ? h("i", { class: "chev" }, " ›") : null));
}

function slider(ctx: Ctx, key: string, min: number, max: number, def: number, onLabel: (v: number) => string): [HTMLElement, () => number] {
  const v0 = ctx.sliders[key] ?? def;
  const lbl = h("span", { class: "slider-val" }, onLabel(v0));
  const input = h("input", { type: "range", min, max, step: 1, value: v0 }) as HTMLInputElement;
  input.addEventListener("input", () => {
    ctx.sliders[key] = Number(input.value);
    lbl.textContent = onLabel(Number(input.value));
  });
  return [h("div", { class: "slider" }, input, lbl), () => Number(input.value)];
}

function btn(text: string, onClick: () => void, cls = "", disabled = false): HTMLElement {
  return h("button", { class: `btn ${cls}`, onclick: onClick, disabled }, text);
}

/** Stable per-quarter noise so estimates don't flicker every frame. */
function fuzz(w: World, id: string, salt: number): number {
  let x = (w.seed ^ Math.floor(w.month / 3) ^ (salt * 2654435761)) >>> 0;
  for (let i = 0; i < id.length; i++) x = Math.imul(x ^ id.charCodeAt(i), 16777619) >>> 0;
  return 0.8 + ((x % 1000) / 1000) * 0.4;
}

/** Net worth as the player sees it: exact for you and rivals under investigation, rumoured otherwise. */
export function shownWorth(w: World, id: string): number {
  const n = netWorth(w, id);
  return id === YOU || hasIntel(w, YOU, id) ? n : n * fuzz(w, id, 7);
}

/** What the player knows about a rival's number: exact with intel, a fuzzy band without. */
function est(w: World, c: Company, n: number, salt: number, signed = false): string {
  if (hasIntel(w, YOU, c.id)) return money(n, signed);
  const m = n * fuzz(w, c.id, salt);
  const a = m * 0.8;
  const b = m * 1.2;
  return `${money(Math.min(a, b), signed)} – ${money(Math.max(a, b), signed)}`;
}

// ---------------------------------------------------------------- dirty tricks

function schemeButtons(ctx: Ctx, ids: SchemeId[], target: () => { parcel: number } | { company: string }): HTMLElement[] {
  const { w } = ctx;
  return ids.map((id) => {
    const s = SCHEMES[id];
    const why = blocked(w, YOU, id, target());
    const cost = schemeCost(w, YOU, id);
    const heat = Math.round(schemeHeat(w, YOU, id));
    const uses = recentUses(w, YOU, id);
    return h(
      "div",
      { class: `scheme t${s.tier}` },
      h(
        "div",
        { class: "scheme-head" },
        h("b", {}, s.name),
        h("span", { class: `small ${uses ? "warn-t" : "dim"}` }, `${cost ? money(cost) : "free"} · Heat +${heat}${s.evidence ? ` · ${Math.round(s.evidence * 100)}% evidence` : ""}`),
      ),
      h("p", { class: "dim small" }, s.blurb),
      uses ? h("p", { class: "small warn-t" }, `Used ${uses}× this year: word's out, so it costs more and runs hotter each time.`) : null,
      why ? h("p", { class: "dim small blocked" }, why) : btn("Do it", () => ctx.act(scheme(w, id, target())), s.tier === 3 ? "danger small" : "small"),
    );
  });
}

/** Where your Heat stands against the audit line and the fixers' ceiling. */
function heatLine(w: World): string {
  const heat = Math.round(w.companies[YOU]!.heat);
  if (heat >= HEAT_CEILING) return `Your Heat: ${heat}. Auditors are on you, and no fixer will take a serious job until it's under ${HEAT_CEILING}.`;
  if (heat >= 50) return `Your Heat: ${heat}. Auditors are looking: expect fines each quarter until it cools. Over ${HEAT_CEILING}, fixers stop answering.`;
  return `Your Heat: ${heat}. At 50 the city starts auditing you (fines each quarter). Heat cools a little every month.`;
}

function parcelSchemes(ctx: Ctx, p: Parcel): HTMLElement | null {
  const { w } = ctx;
  const rivalOwner = p.owner !== LOCALS && p.owner !== YOU;
  const rivalShop = !!p.tenant && p.tenant.op !== LOCALS && p.tenant.op !== YOU;
  if (!rivalOwner && !rivalShop) return null;
  const ids = SCHEME_ORDER.filter((id) => {
    const on = SCHEMES[id].on;
    if (on === "company") return false;
    if (id === "lawsuit") return rivalOwner;
    if (id === "agitator") return rivalShop && !!p.works;
    if (on === "shop") return rivalShop;
    if (on === "rented") return rivalOwner && p.tenant?.op === LOCALS;
    return true;
  });
  if (!ids.length) return null;
  const victim = rivalShop ? p.tenant!.op : p.owner;
  return h(
    "details",
    { class: "tricks" },
    h("summary", {}, `Dirty tricks against ${label(w, victim)}`),
    h("p", { class: "dim small" }, heatLine(w)),
    ...schemeButtons(ctx, ids, () => ({ parcel: p.id })),
  );
}

// ---------------------------------------------------------------- parcel

export function parcelPanel(ctx: Ctx): HTMLElement {
  const { w } = ctx;
  if (ctx.selected === null) {
    return h(
      "div",
      { class: "panel empty" },
      h("p", {}, "Tap a parcel on the map."),
      h("p", { class: "dim" }, "Coloured frames show who owns land: teal is you, each rival has a colour. A coloured awning is a business a rival runs. Gold tags: for sale. TO LET: empty."),
    );
  }
  const p = w.parcels[ctx.selected]!;
  const v = value(w, p);
  const f = fundamental(w, p);
  const you = w.companies[YOU]!;
  const owner = w.companies[p.owner];
  const els: (HTMLElement | null)[] = [];

  els.push(
    h(
      "div",
      { class: "card-head" },
      h(
        "div",
        {},
        h("h3", {}, p.name ?? `Parcel ${p.code}`),
        h("div", { class: "dim" }, owner ? dot(owner) : null, `${p.code} · ${USE_LABEL[p.use]} · ${owner ? owner.name : "Local owner"}`),
        p.owner === YOU || p.tenant?.op === YOU
          ? h("div", { class: "mine-badges" }, p.owner === YOU ? h("span", { class: "mine-badge" }, "★ YOU OWN THIS") : null, p.tenant?.op === YOU ? h("span", { class: "mine-badge run" }, "YOU RUN THIS BUSINESS") : null)
          : null,
      ),
      p.ask !== null ? h("div", { class: "ask" }, "Asking", h("b", {}, money(p.ask))) : null,
    ),
  );

  const t = p.tenant;
  const op = t && t.op !== LOCALS ? w.companies[t.op] : undefined;
  const burden = rentBurden(w, p);
  const tenantText = t ? `${t.name}${op ? ` (${op.id === YOU ? "yours" : op.short})` : ""}` : p.boardedUntil > w.month ? "Boarded up" : "—";
  els.push(
    h(
      "div",
      { class: "grid2" },
      row("Value", money(v), "", `p:${p.id}:v`),
      row("Comp premium", pct(p.comp), p.comp > 0.005 ? "up" : p.comp < -0.005 ? "down" : "", `p:${p.id}:v`),
      row("Rent", t ? `${money(p.rent)}/mo` : "Vacant", "", `p:${p.id}:rent`),
      row("Market rent", `${money(marketRent(w, p))}/mo`),
      row("Tenant", tenantText),
      t ? row("Their sales", `${money(tenantRevenue(w, p))}/mo`, "", `p:${p.id}:rev`) : null,
      row("Rent burden", t ? `${Math.round(burden * 100)}% of sales` : "—", t && burden > B.afford[p.use] * 0.85 ? "down" : ""),
      row("Assessed (tax)", money(p.assessed)),
      row("Desirability", `${Math.round(p.desir[p.use])}/100`),
      row("Zoning", ZONE_LABEL[p.zone]),
      row("Floor area", `${p.sqft.toLocaleString()} sq ft`),
    ),
  );
  els.push(businessSection(ctx, p));
  if (t?.trait && !op && (p.owner === YOU || hasIntel(w, YOU, p.owner))) {
    els.push(h("p", { class: "dim small" }, `Tenant: ${TRAIT_LABEL[t.trait]}.${t.freeUntil && t.freeUntil > w.month ? ` Rent-free until ${dateLabel(t.freeUntil)}.` : ""}${t.halfUntil && t.halfUntil > w.month ? ` Half rent until ${dateLabel(t.halfUntil)}.` : ""}`));
  }
  for (const m of p.mods) if (m.until > w.month) els.push(h("p", { class: `note ${m.mult < 1 ? "bad" : "good"}` }, `${m.why}: sales ${m.mult < 1 ? "-" : "+"}${Math.round(Math.abs(1 - m.mult) * 100)}% until ${dateLabel(m.until)}.`));
  if (op && op.id !== YOU) {
    const next = (p.leasePhase - (w.month % 6) + 6) % 6 || 6;
    els.push(
      p.owner === op.id
        ? h("p", { class: "note" }, `${op.short} owns the land and runs the business: no rent to squeeze. Hit the business itself, or its supplies.`)
        : h("p", { class: "note bad" }, `${op.short} runs this business and pays ${money(p.rent)}/mo rent. When nearby comps rise, the rent jumps at renewal (next in ${next} mo).`),
    );
  }
  if (p.frozenUntil > w.month) els.push(h("p", { class: "note bad" }, `⚖ Frozen until ${dateLabel(p.frozenUntil)}: it can't be sold.`));
  const pending = w.decisions.find((d) => d.parcel === p.id);
  if (pending) els.push(h("div", { class: "note bad" }, h("b", {}, pending.title), " ", btn("Decide", () => ctx.openDecision(pending.id), "small primary")));

  if (p.causes.length) {
    els.push(
      h(
        "details",
        { class: "why" },
        h("summary", {}, "Why did the price move?"),
        h("ul", {}, ...p.causes.map((c) => h("li", {}, h("b", { class: c.delta > 0 ? "up" : "down" }, pct(c.delta)), ` ${c.text} (${dateLabel(c.month)})`))),
        h("p", { class: "dim" }, `Comps fade ${Math.round((1 - B.compFade) * 100)}% a month. Fundamental value: ${money(f)}.`),
      ),
    );
  }

  if (p.owner !== YOU) {
    if (p.ask !== null) {
      els.push(
        h(
          "div",
          { class: "actions" },
          btn(`Buy at asking price · ${money(p.ask)} + ${money(p.ask * BUY_DUTY)} duty`, () => ctx.act(buyAtAsk(w, p.id)), "primary", you.cash < p.ask * (1 + BUY_DUTY)),
          you.cash < p.ask ? h("p", { class: "dim" }, `You have ${money(you.cash)}. Borrow on the Books tab.`) : null,
          h("p", { class: "dim" }, `Buying at ${pct(p.ask / v - 1)} over value records a high comp: neighbours' values, taxes and rents go up.`),
        ),
      );
    }
    const [sl, get] = slider(ctx, `offer-${p.id}`, 70, 140, 100, (x) => `${x}% · ${money((v * x) / 100)}`);
    const hint = !owner
      ? p.ask !== null
        ? "The owner will take a bit under asking."
        : "Not for sale, but every owner has a price (about 110% of value)."
      : owner.status === "healthy"
        ? `${owner.short} won't sell cheaply while healthy.`
        : `${owner.short} is ${owner.status}. More flexible now.`;
    els.push(h("div", { class: "actions" }, h("div", { class: "label" }, "Make an offer"), sl, btn("Send offer", () => ctx.act(makeOffer(w, p.id, (v * get()) / 100))), h("p", { class: "dim" }, hint)));
    if (owner) {
      const existing = w.offers.find((o) => o.parcel === p.id && o.by === YOU);
      const rivalsWaiting = w.offers.filter((o) => o.parcel === p.id && o.by !== YOU).length;
      const [sl2, get2] = slider(ctx, `vulture-${p.id}`, 75, 100, 80, (x) => `${x}% · ${money((v * x) / 100)}`);
      const can = you.cash + creditLimit(w, YOU);
      els.push(
        h(
          "div",
          { class: "actions vulture" },
          h("div", { class: "label" }, "Standing offer (vulture)"),
          h("p", { class: "dim" }, `Fires the moment ${owner.short} is distressed, before it's listed. Uses your credit line if needed.`),
          rivalsWaiting ? h("p", { class: "note bad" }, `${rivalsWaiting} rival${rivalsWaiting > 1 ? "s are" : " is"} circling this one too. Highest offer wins.`) : null,
          existing ? h("p", { class: "note good" }, `Active: ${exact(existing.price)} (${Math.round((existing.price / v) * 100)}% of today's value)`) : null,
          existing && existing.price > can ? h("p", { class: "note bad" }, `You can only cover ${money(can)} right now. It won't fire.`) : null,
          sl2,
          h(
            "div",
            { class: "row" },
            btn(existing ? "Update offer" : "Place standing offer", () => ctx.act(setStandingOffer(w, p.id, Math.round((v * get2()) / 100))), "primary"),
            existing ? btn("Cancel", () => ctx.act(setStandingOffer(w, p.id, 0))) : null,
          ),
          btn(`Dossier: ${owner.name}`, () => ctx.openRival(owner.id), "ghost small"),
        ),
      );
    }
    els.push(parcelSchemes(ctx, p));
  } else {
    const [sl, get] = slider(ctx, `list-${p.id}`, 85, 140, 110, (x) => `${x}% · ${money((v * x) / 100)} · you net ${money(((v * x) / 100) * (1 - SELL_FEE))}`);
    els.push(
      h(
        "div",
        { class: "actions" },
        h("div", { class: "label" }, p.ask !== null ? `Listed at ${money(p.ask)}` : "Sell"),
        sl,
        h(
          "div",
          { class: "row" },
          btn(p.ask !== null ? "Change price" : "List for sale", () => ctx.act(listParcel(w, p.id, (v * get()) / 100))),
          p.ask !== null ? btn("Take off market", () => ctx.act(listParcel(w, p.id, null))) : null,
        ),
        h("p", { class: "dim" }, "Cheap listings sell fast, and rivals hunt for bargains."),
      ),
    );
    els.push(convertSection(ctx, p));
    const circling = w.offers.filter((o) => o.parcel === p.id);
    if (circling.length) els.push(h("p", { class: "note bad" }, `Circling: ${circling.map((o) => label(w, o.by)).join(", ")}. If you're distressed, they get it.`));
    if (op && op.id !== YOU) els.push(parcelSchemes(ctx, p));
  }
  return h("div", { class: "panel" }, ...els);
}

// ---------------------------------------------------------------- rivals

export function rivalPanel(ctx: Ctx): HTMLElement {
  const { w } = ctx;
  if (ctx.rival && w.companies[ctx.rival]) return dossier(ctx, w.companies[ctx.rival]!);
  const ranked = [...w.order].sort((a, b) => shownWorth(w, b) - shownWorth(w, a));
  const myRank = ranked.indexOf(YOU) + 1;
  return h(
    "div",
    { class: "panel" },
    h("h3", {}, "Rivals"),
    h("p", { class: "dim" }, `You're #${myRank} of ${ranked.length} by net worth. Rivals' numbers are rumours unless you hire an investigator.`),
    h(
      "ul",
      { class: "rivals" },
      ...ranked.map((id, i) => {
        const c = w.companies[id]!;
        const me = id === YOU;
        const grudge = !me && (c.grudges[YOU] ?? 0) > 0;
        return h(
          "li",
          { class: me ? "me" : "", onclick: me ? () => {} : () => ctx.openRival(id) },
          h("span", { class: "rank" }, `${i + 1}`),
          dot(c),
          h("div", { class: "who" }, h("b", {}, me ? "You" : c.name), h("span", { class: "dim small" }, me ? c.title : `${c.boss} · ${c.title}${grudge ? " · has it in for you" : ""}`)),
          h("span", { class: "worth" }, `${me || hasIntel(w, YOU, id) ? "" : "~"}${money(shownWorth(w, id))}`),
          statusPill(c.status),
        );
      }),
    ),
  );
}

function traits(c: Company): string[] {
  const a = c.ai!;
  const t: string[] = [];
  if (a.aggression > 0.55) t.push("Aggressive");
  if (a.dirt > 0.6) t.push("Plays very dirty");
  else if (a.dirt < 0.2) t.push("Plays clean");
  if (a.vulture > 0.6) t.push("Circles the weak");
  if (a.lobbyist > 0.6) t.push("Works City Hall");
  if (a.lifestyle) t.push("Expensive habits");
  if (a.pride > 0.4) t.push("Proud: won't sell cheap");
  if (a.cushion <= 2) t.push("Lives on the edge");
  return t;
}

function dossier(ctx: Ctx, a: Company): HTMLElement {
  const { w } = ctx;
  const acc = monthAccounts(w, a);
  const net = avgNet(w, a);
  const intel = hasIntel(w, YOU, a.id);
  const shops = w.parcels.filter((p) => p.tenant?.op === a.id);
  const land = w.parcels.filter((p) => p.owner === a.id);
  const sq = squeezeMeter(w, a.id);
  const r = runway(w, a);

  const meter =
    a.status === "bankrupt"
      ? h("div", { class: "meter cool" }, "Finished.")
      : a.status === "distressed" || a.status === "default"
        ? h("div", { class: "meter hot" }, "Selling. Watch the listings.")
        : !isFinite(sq.months)
          ? h("div", { class: "meter cool" }, "Profitable. No squeeze yet.")
          : h("div", { class: "meter warm" }, `Distress in ~${Math.max(1, Math.round(sq.lo))}–${Math.max(1, Math.round(sq.hi))} months at this rate`);

  return h(
    "div",
    { class: "panel" },
    btn("‹ All rivals", () => ctx.openRival(null), "ghost small"),
    h("div", { class: "card-head" }, h("div", {}, h("h3", {}, dot(a), a.boss), h("div", { class: "dim" }, `"${a.title}" · ${a.name}`)), statusPill(a.status)),
    h("p", { class: "dim" }, a.blurb),
    h("div", { class: "tags" }, ...traits(a).map((t) => h("span", { class: "tag" }, t))),
    intel ? h("p", { class: "note good" }, `Investigator's file: exact figures until ${dateLabel(w.companies[YOU]!.intel[a.id]!)}.`) : null,
    intel && (a.grudges[YOU] ?? 0) > 0 ? h("p", { class: "note bad" }, `They know what you did. Grudge: ${a.grudges[YOU]}.`) : null,
    h("div", { class: "label" }, "Squeeze meter"),
    meter,
    h(
      "div",
      { class: "grid2" },
      row(intel ? "Cash" : "Cash (rumoured)", est(w, a, Math.max(0, a.cash), 1), "", `co:${a.id}:cash`),
      row(intel ? "Monthly net" : "Net (rumoured)", est(w, a, net, 2, true), net < 0 ? "down" : "up", `co:${a.id}:net`),
      row("Business sales", intel ? `${money(acc.revenue)}/mo` : `~${money(acc.revenue * fuzz(w, a.id, 3))}/mo`),
      row("Rent they pay", `${money(acc.rentOut)}/mo`),
      row("Debt", est(w, a, a.debt, 4), "", `co:${a.id}:debt`),
      row("Runway", intel ? (isFinite(r) ? `${Math.round(r)} mo` : "∞") : "?"),
      row("Approval", `${Math.round(a.approval)}%`, a.approval < 40 ? "down" : "", `co:${a.id}:approval`),
      row("Heat", intel ? `${Math.round(a.heat)}` : a.heat > 40 ? "Under scrutiny" : "?"),
    ),
    sparkline(intel ? a.ledger.map((l) => l.net - l.other) : []),
    shops.length ? h("div", { class: "label" }, "Their businesses (rent hikes and bad press hurt them)") : null,
    h(
      "ul",
      { class: "plist" },
      ...shops.map((p) =>
        h("li", { onclick: () => ctx.select(p.id) }, h("b", {}, p.tenant!.name), h("span", {}, `${p.code} · rent ${money(p.rent)} · ${Math.round(rentBurden(w, p) * 100)}% of sales`)),
      ),
    ),
    h("div", { class: "label" }, `Their land (${land.length})`),
    h(
      "ul",
      { class: "plist" },
      ...land.map((p) =>
        h(
          "li",
          { onclick: () => ctx.select(p.id) },
          h("b", {}, p.name ?? `${p.code} · ${USE_LABEL[p.use]}`),
          h("span", {}, `${money(value(w, p))}${p.ask !== null ? ` · LISTED ${money(p.ask)}` : ""}${w.offers.some((o) => o.parcel === p.id && o.by === YOU) ? " · your standing offer" : ""}`),
        ),
      ),
    ),
    a.status !== "bankrupt"
      ? h(
          "details",
          { class: "tricks" },
          h("summary", {}, "Moves against the company"),
          ...schemeButtons(ctx, ["intel", "rumour"], () => ({ company: a.id })),
          h("p", { class: "dim small" }, "Business-level tricks (smears, inspectors, poaching) are on each parcel's card."),
        )
      : null,
  );
}

function sparkline(vals: number[]): HTMLElement | null {
  if (vals.length < 2) return null;
  const W = 300;
  const H = 48;
  const lo = Math.min(0, ...vals);
  const hi = Math.max(0, ...vals);
  const span = hi - lo || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * W},${H - ((v - lo) / span) * H}`).join(" ");
  const zero = H - ((0 - lo) / span) * H;
  return h("div", {
    class: "spark",
    html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${zero}" y2="${zero}" class="zero"/><polyline points="${pts}"/></svg><span>Monthly net, last ${vals.length} months</span>`,
  });
}

// ---------------------------------------------------------------- city hall

export function hallPanel(ctx: Ctx): HTMLElement {
  const { w } = ctx;
  const b = w.bill;
  const you = w.companies[YOU]!;
  const els: (HTMLElement | null)[] = [];
  els.push(h("h3", {}, "City Hall"), h("p", { class: "dim" }, "Seven seats. A bill needs four votes. Lobbying costs cash and raises your Heat. Rivals lobby too."));

  if (b && !b.result) {
    const def = BILLS[b.id];
    const s = billSupport(w);
    const sponsor = w.companies[b.sponsor];
    els.push(
      h(
        "div",
        { class: "bill active" },
        h("div", { class: "label" }, `In committee · vote ${dateLabel(b.voteMonth)} · sponsor: ${sponsor ? label(w, sponsor.id) : "?"}`),
        h("h4", {}, def.title),
        effects(def.effect),
        h("div", { class: `whip ${s.yes >= 4 ? "good" : "bad"}` }, `Whip count: ${s.yes} yes / ${s.no} no ${s.yes >= 4 ? "· passing" : "· failing"}`),
      ),
    );
    const brackHeat = (sponsor?.heat ?? 0) > 30;
    els.push(
      h(
        "ul",
        { class: "council" },
        ...w.councillors.map((c) => {
          let sup = b.support[c.id] ?? 0;
          const brackBlock = c.id === "brack" && brackHeat;
          if (brackBlock) sup = 0;
          const yes = sup >= 0.5;
          const cost = lobbyCost(w, c.id);
          return h(
            "li",
            {},
            h("div", { class: "who" }, h("b", {}, c.name), h("span", { class: "dim" }, `${c.ward} · ${c.wants}`)),
            h("div", { class: "bar" }, h("i", { style: `width:${Math.round(Math.min(1, sup) * 100)}%` }), h("em", {})),
            h("span", { class: `vote ${yes ? "yes" : "no"}` }, yes ? "YES" : "NO"),
            c.buyable
              ? btn(`${b.sponsor === YOU ? "Lobby" : "Lobby no"} ${money(cost)}`, () => ctx.act(lobby(w, c.id)), "small", you.cash < cost)
              : h("span", { class: "dim small" }, brackBlock ? "Sponsor's Heat > 30: votes no" : "Unbuyable"),
          );
        }),
      ),
    );
    const anyRival = w.order.find((id) => id !== YOU && w.companies[id]!.status !== "bankrupt");
    if (anyRival) {
      els.push(
        h(
          "details",
          { class: "tricks" },
          h("summary", {}, "Under the table"),
          ...schemeButtons(ctx, ["sweetener"], () => ({ company: anyRival })),
          h("p", { class: "dim small" }, b.sponsor === YOU ? "Pushes the closest swing vote toward yes." : "Pushes the closest swing vote toward no."),
        ),
      );
    }
  } else {
    if (b?.result) els.push(h("p", { class: `note ${b.result === "passed" ? "good" : "bad"}` }, `${BILLS[b.id].title}: ${b.result.toUpperCase()}.`));
    els.push(h("div", { class: "label" }, `Propose a bill · ${money(BILL_COST)} · vote after ${COMMITTEE_MONTHS} months`));
    for (const id of Object.keys(BILLS) as BillId[]) {
      const def = BILLS[id];
      const done = w.billsDone.includes(id);
      els.push(
        h(
          "div",
          { class: "bill" },
          h("h4", {}, def.title),
          h("p", { class: "dim" }, def.blurb),
          effects(def.effect),
          done ? h("p", { class: "dim" }, "Already voted on this term.") : btn("Propose", () => ctx.act(proposeBill(w, id)), "primary", you.cash < BILL_COST),
        ),
      );
    }
  }
  if (w.effects.length) {
    els.push(h("p", { class: "note good" }, `Passed laws still phasing in: ${w.effects.map((e) => `${e.use} ${e.perMonth > 0 ? "+" : ""}${Math.round(e.perMonth * e.monthsLeft)}`).join(", ")}.`));
  }
  return h("div", { class: "panel" }, ...els);
}

function effects(e: Record<string, number>): HTMLElement {
  return h(
    "div",
    { class: "effects" },
    ...Object.entries(e)
      .filter(([, v]) => v !== 0)
      .map(([k, v]) => h("span", { class: v > 0 ? "up" : "down" }, `${USE_LABEL[k as Parcel["use"]]} ${v > 0 ? "+" : ""}${v}`)),
  );
}

// ---------------------------------------------------------------- books

export function booksPanel(ctx: Ctx): HTMLElement {
  const { w } = ctx;
  const y = w.companies[YOU]!;
  const acc = monthAccounts(w, y);
  const lim = creditLimit(w, YOU);
  const mine = w.parcels.filter((p) => p.owner === YOU);
  const line = (k: string, v: number, f: string) => (Math.abs(v) >= 1 ? row(k, money(v, true), v < 0 ? "down" : "up", `co:you:${f}`) : null);
  const heatCls = y.heat >= 50 ? "down" : "";
  return h(
    "div",
    { class: "panel" },
    h("div", { class: "card-head" }, h("div", {}, h("h3", {}, "Your books"), h("div", { class: "dim" }, `${y.title} · net worth ${money(netWorth(w, YOU))}`)), statusPill(y.status)),
    w.decisions.length
      ? h(
          "div",
          { class: "note bad" },
          h("b", {}, `${w.decisions.length} tenant problem${w.decisions.length > 1 ? "s" : ""} waiting`),
          ...w.decisions.map((d) => btn(d.title, () => ctx.openDecision(d.id), "small")),
        )
      : null,
    h(
      "div",
      { class: "grid2" },
      row("Cash", exact(y.cash), "", "co:you:cash"),
      row("Net worth", money(netWorth(w, YOU)), "", "co:you:worth"),
      row("Debt", money(y.debt), "", "co:you:debt"),
      row("Credit grade", `${creditGrade(w, YOU)} · ${(interestRate(w, YOU) * 100).toFixed(1)}%`, y.rateBumpUntil > w.month ? "down" : ""),
      row("Can borrow", money(lim)),
      row("Approval", `${Math.round(y.approval)}%`, y.approval < 40 ? "down" : "", "co:you:approval"),
      row("Town demand", w.demand.toFixed(2), w.demand < 0.95 ? "down" : "", "city:demand"),
    ),
    h(
      "div",
      { class: "row wrap" },
      btn("Borrow $50k", () => ctx.act(borrow(w, Math.min(50000, lim))), "", lim < 1),
      btn("Borrow $200k", () => ctx.act(borrow(w, Math.min(200000, lim))), "", lim < 1),
      btn("Borrow max", () => ctx.act(borrow(w, lim)), "", lim < 1),
      btn("Repay $50k", () => ctx.act(repay(w, 50000)), "", y.debt < 1),
      btn("Repay all", () => ctx.act(repay(w, y.debt)), "", y.debt < 1),
    ),
    h("div", { class: "label" }, "Heat & cover"),
    h(
      "div",
      { class: "grid2" },
      row("Heat", `${Math.round(y.heat)}/100`, heatCls, "co:you:heat"),
      row("Loose ends", `${y.evidence.length} piece${y.evidence.length === 1 ? "" : "s"} of evidence`, y.evidence.length ? "down" : ""),
    ),
    h("p", { class: "dim small" }, y.heat >= 50 ? "Auditors are looking at you: 25% chance of an audit each month. Fines grow with every piece of evidence they find; at Heat 65+ they freeze land." : "Below 50 Heat nobody audits you. Heat cools a little every month."),
    h(
      "div",
      { class: "row wrap" },
      btn(y.lawyers ? "✓ Lawyers ($6k/mo)" : "Hire lawyers ($6k/mo)", () => ctx.act(setServices(w, !y.lawyers, y.pr)), y.lawyers ? "on" : ""),
      btn(y.pr ? "✓ PR firm ($5k/mo)" : "Hire PR firm ($5k/mo)", () => ctx.act(setServices(w, y.lawyers, !y.pr)), y.pr ? "on" : ""),
    ),
    h("p", { class: "dim small" }, "Lawyers halve fines and hide most evidence. PR cuts the Heat your schemes make, cools you faster, and rebuilds approval."),
    h("div", { class: "label" }, "This month, projected"),
    h(
      "div",
      { class: "grid2" },
      line("Rent in", acc.rentIn, "rentIn"),
      line("Business sales", acc.revenue, "revenue"),
      line("Rent out", -acc.rentOut, "rentOut"),
      line("Wages", -acc.wages, "wages"),
      line("Property tax", -acc.tax, "tax"),
      line("Upkeep", -acc.upkeep, "upkeep"),
      line("Interest", -acc.interest, "interest"),
      line("Lawyers & PR", -acc.services, "services"),
      row("Net", money(acc.net - acc.other, true), acc.net - acc.other < 0 ? "down" : "up", "co:you:net"),
    ),
    h("div", { class: "label" }, `Your parcels (${mine.length})`),
    h(
      "ul",
      { class: "plist" },
      ...mine.map((p) =>
        h(
          "li",
          { onclick: () => ctx.select(p.id) },
          h("b", {}, p.name ?? `${p.code} · ${USE_LABEL[p.use]}`),
          h("span", {}, `${money(value(w, p))} · ${p.tenant ? `${p.tenant.name}, rent ${money(p.rent)}` : "vacant"}${p.ask !== null ? ` · listed ${money(p.ask)}` : ""}`),
        ),
      ),
    ),
    h("p", { class: "dim" }, "Land you buy over asking is great collateral while the comp lasts. Comps fade, so pumped values drift back down."),
  );
}

// ---------------------------------------------------------------- help

export function helpPanel(w: World, version: string, onMenu: () => void): HTMLElement {
  const story = w.mode === "story";
  return h(
    "div",
    { class: "panel help" },
    h("h3", {}, story ? "Squeeze the Heir" : "Sandbox"),
    story
      ? h("p", {}, "Barnaby Ashcombe III owns ", h("b", {}, "The Ashcombe Building"), " (★, top of Lark Street). He'll never sell it. Make him. You have 5 years.")
      : h("p", {}, `${w.order.length - 1} rivals want Brasswick. Last one standing wins. There's no time limit.`),
    h(
      "ol",
      {},
      h("li", {}, h("b", {}, "Raise their rent. "), "Rivals run businesses on rented land (coloured awnings). Buy parcels near them over asking: the high sale is a ", h("i", {}, "comp"), " that lifts neighbouring values, so their landlords raise the rent at renewal."),
      h("li", {}, h("b", {}, "Cut their sales. "), "Lobby City Hall for bills that hurt their kind of business. Or play dirty: smear videos, mouldy produce, a greased inspector."),
      h("li", {}, h("b", {}, "Wait with a knife. "), "Place standing offers on their land. The moment they're distressed, the best offer fires before anyone else gets a look."),
    ),
    h(
      "p",
      {},
      h("b", {}, "Industry. "),
      story ? "Ashcombe's family firm runs a garment mill on the estate, the cheap way: a crew one bad month from walking out. " : "",
      "Buy an industrial unit and convert it into a factory. Set the crew, the pay and the output. Short-staff them and profit jumps, until they vote to strike. A strike spreads through the trade to every shaky crew, rivals' included. Corner a factory's input and it grinds to a halt. Tap any number for its history.",
    ),
    h("p", {}, h("b", {}, "Zoning. "), "A parcel's zone decides what it can become. The planning committee can change it: your approval helps, your Heat hurts, and an envelope for the chair helps more."),
    h("p", {}, h("b", {}, "Heat. "), "Every dirty trick raises your Heat and may leave evidence. Over 50, auditors come. Lawyers and a PR firm help, at a monthly price. Rivals play by the same rules, and they will come for you."),
    h("p", { class: "dim" }, "Overlays: Owner shows who holds what. ★ Mine fades everything that isn't yours. Comps shows where prices were pumped (gold) or dumped (blue). Squeeze shows how close each tenant is to being priced out (red)."),
    h("p", { class: "dim" }, "Time runs in months. The game pauses itself when something big happens. It saves every month."),
    h("div", { class: "row" }, btn("Main menu & save slots", onMenu)),
    h("p", { class: "dim small" }, `Asking Price · build ${version}`),
  );
}
