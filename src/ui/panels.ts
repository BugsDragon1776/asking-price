// The bottom-sheet panels: parcel card, rival dossier, city hall, books, help.

import {
  B,
  BILLS,
  BILL_COST,
  COMMITTEE_MONTHS,
  avgNet,
  billSupport,
  borrow,
  buyAtAsk,
  creditGrade,
  creditLimit,
  dateLabel,
  fundamental,
  interestRate,
  listParcel,
  lobby,
  lobbyCost,
  makeOffer,
  marketRent,
  monthAccounts,
  netWorth,
  portfolioValue,
  proposeBill,
  rentBurden,
  repay,
  runway,
  setStandingOffer,
  squeezeMeter,
  value,
  type BillId,
  type Parcel,
  type Result,
  type Status,
  type World,
} from "../sim";
import { exact, h, money, pct } from "./dom";

export type Tab = "parcel" | "rival" | "hall" | "books" | "help";

export interface Ctx {
  w: World;
  selected: number | null;
  sliders: Record<string, number>;
  act: (r: Result) => void;
  select: (id: number) => void;
  rerender: () => void;
}

const USE_LABEL: Record<Parcel["use"], string> = { housing: "Housing", retail: "Retail", office: "Offices" };
const OWNER_LABEL = { you: "You", ashcombe: "Ashcombe Estates", locals: "Local owner" } as const;

export function statusPill(s: Status): HTMLElement {
  return h("span", { class: `pill st-${s}` }, s.toUpperCase());
}

function row(label: string, val: Node | string, cls = ""): HTMLElement {
  return h("div", { class: `kv ${cls}` }, h("span", {}, label), h("b", {}, val));
}

function slider(ctx: Ctx, key: string, min: number, max: number, def: number, onLabel: (v: number) => string): [HTMLElement, () => number] {
  const v0 = ctx.sliders[key] ?? def;
  const label = h("span", { class: "slider-val" }, onLabel(v0));
  const input = h("input", { type: "range", min, max, step: 1, value: v0 }) as HTMLInputElement;
  input.addEventListener("input", () => {
    ctx.sliders[key] = Number(input.value);
    label.textContent = onLabel(Number(input.value));
  });
  return [h("div", { class: "slider" }, input, label), () => Number(input.value)];
}

function btn(text: string, onClick: () => void, cls = "", disabled = false): HTMLElement {
  return h("button", { class: `btn ${cls}`, onclick: onClick, disabled }, text);
}

// ---------------------------------------------------------------- parcel

export function parcelPanel(ctx: Ctx): HTMLElement {
  const { w } = ctx;
  if (ctx.selected === null) {
    return h(
      "div",
      { class: "panel empty" },
      h("p", {}, "Tap a parcel on the map."),
      h("p", { class: "dim" }, "Red: Ashcombe's land. Dashed red border: a shop Ashcombe runs on rented land. Green: yours. Gold tags: for sale."),
    );
  }
  const p = w.parcels[ctx.selected]!;
  const v = value(w, p);
  const f = fundamental(w, p);
  const you = w.companies.you;
  const els: (HTMLElement | null)[] = [];

  els.push(
    h(
      "div",
      { class: "card-head" },
      h("div", {}, h("h3", {}, p.name ?? `Parcel ${p.code}`), h("div", { class: "dim" }, `${p.code} · ${USE_LABEL[p.use]} · ${OWNER_LABEL[p.owner]}`)),
      p.ask !== null ? h("div", { class: "ask" }, "Asking", h("b", {}, money(p.ask))) : null,
    ),
  );

  const t = p.tenant;
  const burden = rentBurden(w, p);
  els.push(
    h(
      "div",
      { class: "grid2" },
      row("Value", money(v)),
      row("Comp premium", pct(p.comp), p.comp > 0.005 ? "up" : p.comp < -0.005 ? "down" : ""),
      row("Rent", t ? `${money(p.rent)}/mo` : "Vacant"),
      row("Market rent", `${money(marketRent(w, p))}/mo`),
      row("Tenant", t ? (t.op === "ashcombe" ? `${t.name} (Ashcombe)` : t.name) : "—"),
      row("Rent burden", t ? `${Math.round(burden * 100)}% of sales` : "—", t && burden > B.afford[p.use] * 0.85 ? "down" : ""),
      row("Assessed (tax)", money(p.assessed)),
      row("Desirability", `${Math.round(p.desir[p.use])}/100`),
    ),
  );
  if (t?.op === "ashcombe") {
    els.push(
      h(
        "p",
        { class: "note bad" },
        `Ashcombe runs this shop and pays ${money(p.rent)}/mo rent here. When nearby comps rise, his rent jumps at renewal (every 6 months, next in ${(p.leasePhase - (w.month % 6) + 6) % 6 || 6} mo).`,
      ),
    );
  }
  if (p.frozenUntil > w.month) els.push(h("p", { class: "note bad" }, `⚖ Frozen by a lawsuit until ${dateLabel(p.frozenUntil)}.`));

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

  // Actions.
  if (p.owner !== "you") {
    if (p.ask !== null) {
      els.push(
        h(
          "div",
          { class: "actions" },
          btn(`Buy at asking price · ${money(p.ask)}`, () => ctx.act(buyAtAsk(w, p.id)), "primary", you.cash < p.ask),
          you.cash < p.ask ? h("p", { class: "dim" }, `You have ${money(you.cash)}. Borrow on the Books tab.`) : null,
          h("p", { class: "dim" }, `Buying at ${pct(p.ask / v - 1)} over value records a high comp: neighbours' values, taxes and rents go up.`),
        ),
      );
    }
    const key = `offer-${p.id}`;
    const [sl, get] = slider(ctx, key, 70, 140, 100, (x) => `${x}% · ${money((v * x) / 100)}`);
    const hint =
      p.owner === "locals"
        ? p.ask !== null
          ? "The owner will take a bit under asking."
          : "Not for sale, but every owner has a price (about 110% of value)."
        : w.companies.ashcombe.status === "healthy"
          ? "Ashcombe is too proud to sell cheaply while he's healthy."
          : `Ashcombe is ${w.companies.ashcombe.status}. He's more flexible now.`;
    els.push(
      h(
        "div",
        { class: "actions" },
        h("div", { class: "label" }, "Make an offer"),
        sl,
        btn("Send offer", () => ctx.act(makeOffer(w, p.id, (v * get()) / 100))),
        h("p", { class: "dim" }, hint),
      ),
    );
    if (p.owner === "ashcombe") {
      const existing = w.offers.find((o) => o.parcel === p.id);
      const k2 = `vulture-${p.id}`;
      const [sl2, get2] = slider(ctx, k2, 75, 100, 80, (x) => `${x}% · ${money((v * x) / 100)}`);
      const can = you.cash + creditLimit(w, "you");
      els.push(
        h(
          "div",
          { class: "actions vulture" },
          h("div", { class: "label" }, "Standing offer (vulture)"),
          h("p", { class: "dim" }, "Fires automatically the moment Ashcombe is distressed, before he lists publicly. Uses your credit line if needed."),
          existing ? h("p", { class: "note good" }, `Active: ${exact(existing.price)} (${Math.round((existing.price / v) * 100)}% of today's value)`) : null,
          existing && existing.price > can ? h("p", { class: "note bad" }, `You can only cover ${money(can)} right now. It won't fire.`) : null,
          sl2,
          h(
            "div",
            { class: "row" },
            btn(existing ? "Update offer" : "Place standing offer", () => ctx.act(setStandingOffer(w, p.id, Math.round((v * get2()) / 100))), "primary"),
            existing ? btn("Cancel", () => ctx.act(setStandingOffer(w, p.id, 0))) : null,
          ),
        ),
      );
    }
  } else {
    const key = `list-${p.id}`;
    const [sl, get] = slider(ctx, key, 85, 140, 110, (x) => `${x}% · ${money((v * x) / 100)}`);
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
        h("p", { class: "dim" }, "Cheap listings sell fast, and Ashcombe hunts for bargains."),
      ),
    );
  }
  return h("div", { class: "panel" }, ...els);
}

// ---------------------------------------------------------------- rival

export function rivalPanel(ctx: Ctx): HTMLElement {
  const { w } = ctx;
  const a = w.companies.ashcombe;
  const acc = monthAccounts(w, a);
  const net = avgNet(w, a);
  const sq = squeezeMeter(w);
  const shops = w.parcels.filter((p) => p.tenant?.op === "ashcombe");
  const land = w.parcels.filter((p) => p.owner === "ashcombe");
  const band = (n: number) => `${money(n * 0.85)} – ${money(n * 1.15)}`;

  const meter =
    a.status === "distressed" || a.status === "default"
      ? h("div", { class: "meter hot" }, "He's selling. Watch the listings.")
      : !isFinite(sq.months)
        ? h("div", { class: "meter cool" }, "Profitable. No squeeze yet.")
        : h("div", { class: "meter warm" }, `Distress in ~${Math.max(1, Math.round(sq.lo))}–${Math.max(1, Math.round(sq.hi))} months at this rate`);

  const spark = sparkline(a.ledger.map((l) => l.net - l.other));

  return h(
    "div",
    { class: "panel" },
    h(
      "div",
      { class: "card-head" },
      h("div", {}, h("h3", {}, "Barnaby Ashcombe III"), h("div", { class: "dim" }, '"The Heir" · Ashcombe Estates')),
      statusPill(a.status),
    ),
    h("p", { class: "dim" }, "Old money. Huge prestige portfolio, little cash. Won't sell to new money unless forced."),
    h("div", { class: "label" }, "Squeeze meter"),
    meter,
    h(
      "div",
      { class: "grid2" },
      row("Cash (est.)", band(Math.max(0, a.cash))),
      row("Monthly net (est.)", `${money(net * 0.9, true)} – ${money(net * 1.1, true)}`, net < 0 ? "down" : "up"),
      row("Shop sales", `${money(acc.revenue)}/mo`),
      row("Rent he pays", `${money(acc.rentOut)}/mo`),
      row("Wages", `${money(acc.wages)}/mo`),
      row("Estate & yacht", `${money(acc.estate)}/mo`),
      row("Debt (est.)", band(a.debt)),
      row("Runway", isFinite(runway(w, a)) ? `${Math.round(runway(w, a))} mo` : "∞"),
    ),
    spark,
    h("div", { class: "label" }, "His shops (rented land: rent hikes hurt him)"),
    h(
      "ul",
      { class: "plist" },
      ...shops.map((p) =>
        h(
          "li",
          { onclick: () => ctx.select(p.id) },
          h("b", {}, p.tenant!.name),
          h("span", {}, `${p.code} · rent ${money(p.rent)} · ${Math.round(rentBurden(w, p) * 100)}% of sales`),
        ),
      ),
    ),
    h("div", { class: "label" }, "His land"),
    h(
      "ul",
      { class: "plist" },
      ...land.map((p) =>
        h(
          "li",
          { onclick: () => ctx.select(p.id) },
          h("b", {}, p.name ?? `${p.code} · ${USE_LABEL[p.use]}`),
          h("span", {}, `${money(value(w, p))}${p.ask !== null ? ` · LISTED ${money(p.ask)}` : ""}${w.offers.some((o) => o.parcel === p.id) ? " · your standing offer" : ""}`),
        ),
      ),
    ),
    h(
      "p",
      { class: "dim" },
      "How to break him: raise the rent on his shops (pay over asking nearby so comps rise), cut his shops' sales (lobby against retail), and wait with a standing offer.",
    ),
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
  const els: (HTMLElement | null)[] = [];
  els.push(h("h3", {}, "City Hall"), h("p", { class: "dim" }, "Seven seats. A bill needs four votes. Lobbying costs cash and raises your Heat."));

  if (b && !b.result) {
    const def = BILLS[b.id];
    const s = billSupport(w);
    els.push(
      h(
        "div",
        { class: "bill active" },
        h("div", { class: "label" }, `In committee · vote ${dateLabel(b.voteMonth)}`),
        h("h4", {}, def.title),
        effects(def.effect),
        h("div", { class: `whip ${s.yes >= 4 ? "good" : "bad"}` }, `Whip count: ${s.yes} yes / ${s.no} no ${s.yes >= 4 ? "· passing" : "· failing"}`),
      ),
    );
    els.push(
      h(
        "ul",
        { class: "council" },
        ...w.councillors.map((c) => {
          let sup = b.support[c.id] ?? 0;
          const brackBlock = c.id === "brack" && w.heat > 30;
          if (brackBlock) sup = 0;
          const yes = sup >= 0.5;
          const cost = lobbyCost(w, c.id);
          return h(
            "li",
            {},
            h("div", { class: "who" }, h("b", {}, c.name), h("span", { class: "dim" }, `${c.ward} · ${c.wants}`)),
            h("div", { class: "bar" }, h("i", { style: `width:${Math.round(sup * 100)}%` }), h("em", {})),
            h("span", { class: `vote ${yes ? "yes" : "no"}` }, yes ? "YES" : "NO"),
            c.buyable
              ? btn(`Lobby ${money(cost)}`, () => ctx.act(lobby(w, c.id)), "small", w.companies.you.cash < cost)
              : h("span", { class: "dim small" }, brackBlock ? "Heat > 30: votes no" : "Unbuyable"),
          );
        }),
      ),
    );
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
          done ? h("p", { class: "dim" }, "Already voted on this term.") : btn("Propose", () => ctx.act(proposeBill(w, id)), "primary", w.companies.you.cash < BILL_COST),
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
  const y = w.companies.you;
  const acc = monthAccounts(w, y);
  const lim = creditLimit(w, "you");
  const mine = w.parcels.filter((p) => p.owner === "you");
  const line = (k: string, v: number) => (Math.abs(v) >= 1 ? row(k, money(v, true), v < 0 ? "down" : "up") : null);
  return h(
    "div",
    { class: "panel" },
    h("div", { class: "card-head" }, h("div", {}, h("h3", {}, "Your books"), h("div", { class: "dim" }, `Net worth ${money(netWorth(w, "you"))}`)), statusPill(y.status)),
    h(
      "div",
      { class: "grid2" },
      row("Cash", exact(y.cash)),
      row("Land value", money(portfolioValue(w, "you"))),
      row("Debt", money(y.debt)),
      row("Credit grade", `${creditGrade(w, "you")} · ${(interestRate(w, "you") * 100).toFixed(1)}%`),
      row("Can borrow", money(lim)),
      row("Heat", `${Math.round(w.heat)}/100`, w.heat >= 50 ? "down" : ""),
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
    h("div", { class: "label" }, "This month, projected"),
    h(
      "div",
      { class: "grid2" },
      line("Rent in", acc.rentIn),
      line("Property tax", -acc.tax),
      line("Upkeep", -acc.upkeep),
      line("Interest", -acc.interest),
      row("Net", money(acc.net - acc.other, true), acc.net - acc.other < 0 ? "down" : "up"),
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
          h("span", {}, `${money(value(w, p))} · ${p.tenant ? `rent ${money(p.rent)}` : "vacant"}${p.ask !== null ? " · " : ""}${p.ask !== null ? `listed ${money(p.ask)}` : ""}`),
        ),
      ),
    ),
    h("p", { class: "dim" }, "Land you buy over asking is great collateral while the comp lasts. Comps fade, so pumped values drift back down."),
  );
}

// ---------------------------------------------------------------- help

export function helpPanel(version: string, onNew: () => void): HTMLElement {
  return h(
    "div",
    { class: "panel help" },
    h("h3", {}, "Squeeze the Heir"),
    h(
      "p",
      {},
      "Barnaby Ashcombe III owns ",
      h("b", {}, "The Ashcombe Building"),
      " (★, top of Lark Street). He'll never sell it. Make him. You have 5 years.",
    ),
    h("ol", {}, h("li", {}, h("b", {}, "Raise his rent. "), "Ashcombe runs three shops on rented land (dashed red). Buy parcels near them over asking price: the high sale is a ", h("i", {}, "comp"), " that lifts neighbouring values, so his landlords raise his rent at renewal and his wages creep up."),
      h("li", {}, h("b", {}, "Cut his sales. "), "Lobby City Hall. A bill that hurts retail hurts his shops. Count the votes, sway councillors, and watch your Heat."),
      h("li", {}, h("b", {}, "Wait with a knife. "), "Place a standing offer on his building. The moment he's distressed, it fires before anyone else gets a look."),
    ),
    h("p", { class: "dim" }, "Overlays: Owner shows who holds what. Comps shows where prices were pumped (gold) or dumped (blue). Squeeze shows how close each tenant is to being priced out (red)."),
    h("p", { class: "dim" }, "Time runs in months. The game pauses itself when something big happens. It saves every month."),
    h("div", { class: "row" }, btn("New game", onNew)),
    h("p", { class: "dim small" }, `Asking Price · vertical slice · build ${version}`),
  );
}
