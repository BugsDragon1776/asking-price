// "Tap any number": a detail sheet with a history graph and what drives it.
// Anything rendered with stat("key") becomes tappable; main.ts listens for it.

import {
  B,
  GOODS,
  LOCALS,
  YOU,
  avgComp,
  creditGrade,
  dateLabel,
  desirMult,
  fundamental,
  hasIntel,
  interestRate,
  label,
  marketRent,
  monthAccounts,
  netWorth,
  portfolioValue,
  potentialRevenue,
  price,
  rentBurden,
  revenueMod,
  tenantRevenue,
  value,
  inputMult,
  type Good,
  type MonthLedger,
  type World,
} from "../sim";
import { exact, h, money, pct } from "./dom";

/** Attributes that make an element open a stat sheet when tapped. */
export function stat(key: string): Record<string, string> {
  return { "data-stat": key };
}

interface StatDef {
  title: string;
  sub?: string;
  now: string;
  series: number[];
  /** Month of the last point. */
  end: number;
  fmt: (n: number) => string;
  /** Is a rising line good news for you? Colours the change. */
  upGood: boolean | null;
  lines?: [string, string, string?][];
  notes?: string[];
  locked?: string;
}

const LEDGER_FIELDS: Record<string, [string, boolean, string]> = {
  cash: ["Cash", true, "Money in the bank at each month's close."],
  net: ["Monthly net", true, "Everything in minus everything out, each month."],
  worth: ["Net worth", true, "Cash plus land at market value, minus debt."],
  heat: ["Heat", false, "How much attention the authorities are paying. Over 50, audits start; over 80, no fixer will work for you."],
  approval: ["Public approval", true, "What the town thinks. Under 50 it hurts sales at the businesses you run."],
  debt: ["Debt", false, "Outstanding loans."],
  rentIn: ["Rent collected", true, "Rent from your tenants each month."],
  revenue: ["Business sales", true, "Sales at the businesses you run."],
  rentOut: ["Rent paid", false, "Rent you pay other landlords for shops you run."],
  wages: ["Wages", false, "Staff costs."],
  tax: ["Property tax", false, `${(B.taxRate * 100).toFixed(1)}% of assessed value a year.`],
  upkeep: ["Upkeep", false, `${(B.upkeepRate * 100).toFixed(1)}% of market value a year.`],
  interest: ["Interest", false, "What your loans cost each month."],
  services: ["Lawyers & PR", false, "Retainers."],
  other: ["One-offs", true, "Purchases, sales, schemes, fines and trades."],
};

function ledgerSeries(ls: MonthLedger[], f: keyof MonthLedger): number[] {
  return ls.map((l) => Number(l[f] ?? 0));
}

function define(w: World, key: string): StatDef | null {
  const [kind, a, b] = key.split(":");
  const fmtM = (n: number) => money(n);
  if (kind === "co" && a && b) {
    const c = w.companies[a];
    const meta = LEDGER_FIELDS[b];
    if (!c || !meta) return null;
    const mine = a === YOU;
    const ls = c.ledger;
    const lastL = ls[ls.length - 1];
    const end = lastL?.month ?? w.month;
    const who = mine ? "You" : c.short;
    const def: StatDef = {
      title: `${meta[0]}${mine ? "" : ` · ${c.short}`}`,
      sub: meta[2],
      now: "",
      series: [],
      end,
      fmt: fmtM,
      upGood: mine ? meta[1] : meta[1] === null ? null : !meta[1],
    };
    const secret = !mine && !hasIntel(w, YOU, a) && b !== "approval";
    if (secret) {
      def.locked = `${c.short}'s books are private. Hire a private investigator (Rivals tab) to see them for 6 months.`;
      def.now = "?";
      return def;
    }
    if (b === "worth") {
      def.now = money(netWorth(w, a));
      def.series = ledgerSeries(ls, "worth");
      def.lines = [
        ["Cash", exact(c.cash)],
        ["Land at market value", exact(portfolioValue(w, a)), `${w.parcels.filter((p) => p.owner === a).length} parcels`],
        ["Debt", exact(-c.debt)],
      ];
    } else if (b === "cash") {
      def.now = exact(c.cash);
      def.series = ledgerSeries(ls, "cash");
      const acc = monthAccounts(w, c);
      def.lines = [["This month so far (one-offs)", exact(c.pendingOther)], ["Projected operating net", exact(acc.net - acc.other)]];
    } else if (b === "net") {
      const acc = monthAccounts(w, c);
      def.now = `${money(acc.net - acc.other, true)}/mo`;
      def.series = ls.map((l) => l.net - l.other);
      def.lines = (["rentIn", "revenue", "rentOut", "wages", "tax", "upkeep", "interest", "estate", "services"] as const)
        .filter((k) => acc[k] !== 0)
        .map((k) => {
          const neg = !["rentIn", "revenue"].includes(k);
          return [LEDGER_FIELDS[k]?.[0] ?? "Allowance", exact(neg ? -acc[k] : acc[k]), `stat:co:${a}:${k}`];
        });
      def.notes = [`${who === "You" ? "Your" : `${c.short}'s`} net excludes one-offs like purchases and fines.`];
    } else if (b === "heat") {
      def.now = `${Math.round(c.heat)}`;
      def.series = ledgerSeries(ls, "heat");
      def.fmt = (n) => `${Math.round(n)}`;
      def.lines = [
        ["Cools by", `${2 + (c.pr ? 3 : 0) + (c.background === "excop" ? 2 : 0)} a month`],
        ["Evidence on file", `${c.evidence.length}`],
        ["Lawyers", c.lawyers ? "Retained (halves fines)" : "None"],
      ];
    } else if (b === "approval") {
      def.now = `${Math.round(c.approval)}`;
      def.series = ledgerSeries(ls, "approval");
      def.fmt = (n) => `${Math.round(n)}`;
    } else if (b === "debt") {
      def.now = exact(c.debt);
      def.series = ledgerSeries(ls, "debt");
      def.lines = [
        ["Interest rate", `${(interestRate(w, a) * 100).toFixed(1)}%`],
        ["Credit grade", creditGrade(w, a)],
      ];
    } else {
      const f = b as keyof MonthLedger;
      def.series = ledgerSeries(ls, f);
      def.now = exact(lastL ? Number(lastL[f] ?? 0) : 0);
    }
    return def;
  }
  if (kind === "p" && a && b) {
    const p = w.parcels[Number(a)];
    if (!p) return null;
    const name = p.name ?? p.code;
    const hist = p.hist ?? { v: [], rev: [], rent: [] };
    if (b === "v") {
      const lines: [string, string, string?][] = [
        ["Land", exact(p.land * w.priceLevel)],
        ["× town demand", w.demand.toFixed(2), "stat:city:demand"],
        [`× ${p.use} desirability ${Math.round(p.desir[p.use])}`, desirMult(p.desir[p.use]).toFixed(2)],
        ["= fundamental", exact(fundamental(w, p))],
        ["× recent sales nearby (comps)", pct(p.comp)],
      ];
      return {
        title: `Value · ${name}`,
        sub: "What it would sell for today. Nearby sales above or below value push it up or down, then fade.",
        now: exact(value(w, p)),
        series: hist.v,
        end: w.month,
        fmt: fmtM,
        upGood: p.owner === YOU ? true : null,
        lines,
        notes: p.causes.slice(0, 5).map((c) => `${dateLabel(c.month)}: ${c.delta >= 0 ? "+" : "−"}${Math.abs(Math.round(c.delta * 100))}% — ${c.text}`),
      };
    }
    if (b === "rent") {
      return {
        title: `Rent · ${name}`,
        sub: "Leases renew every 6 months toward market rent, rising at most 20% at a time.",
        now: p.tenant ? `${exact(p.rent)}/mo` : "Vacant",
        series: hist.rent,
        end: w.month,
        fmt: fmtM,
        upGood: p.owner === YOU ? true : p.tenant?.op === YOU ? false : null,
        lines: [
          ["Market rent", `${exact(marketRent(w, p))}/mo`],
          ["Tenant's rent burden", p.tenant ? pct(rentBurden(w, p), false) : "—"],
          ["They leave above", pct(B.afford[p.use], false)],
        ],
      };
    }
    if (b === "rev") {
      return {
        title: `Business sales · ${name}`,
        sub: p.tenant ? `${p.tenant.name}, run by ${p.tenant.op === LOCALS ? "a local" : label(w, p.tenant.op)}.` : "Nobody's trading here.",
        now: `${exact(tenantRevenue(w, p))}/mo`,
        series: hist.rev,
        end: w.month,
        fmt: fmtM,
        upGood: p.tenant?.op === YOU || p.owner === YOU ? true : null,
        lines: [
          ["Potential for this spot", exact(potentialRevenue(w, p))],
          ["× how good the operator is", (p.tenant?.scale ?? 0).toFixed(2)],
          ["× scandals and closures", revenueMod(w, p).toFixed(2)],
          ["× what their supplies cost", inputMult(w, p).toFixed(2)],
        ],
      };
    }
  }
  if (kind === "g" && a) {
    const g = a as Good;
    const def = GOODS[g];
    if (!def) return null;
    const idx = w.priceIndex?.[g] ?? 1;
    const lines: [string, string, string?][] = w.sites
      .filter((s) => s.goods[g])
      .map((s) => [s.name, `$${price(w, s, g).toFixed(0)}`, `stat:s:${s.id}:${g}`]);
    return {
      title: `${def.name} prices`,
      sub: `Average across every house, against normal (1.00). Normal is about $${Math.round(def.base * w.priceLevel)} a ${def.unit}.`,
      now: `${idx.toFixed(2)}×`,
      series: w.hist?.idx[g] ?? [],
      end: w.month,
      fmt: (n) => `${n.toFixed(2)}×`,
      upGood: null,
      lines,
    };
  }
  if (kind === "s" && a && b) {
    const s = w.sites[Number(a)];
    const g = b as Good;
    const sg = s?.goods[g];
    if (!s || !sg) return null;
    return {
      title: `${GOODS[g].name} · ${s.name}`,
      sub: `${s.district}. Price follows stock: when they run low it climbs.`,
      now: `$${price(w, s, g).toFixed(0)}`,
      series: sg.hist,
      end: w.month,
      fmt: (n) => `$${n.toFixed(0)}`,
      upGood: null,
      lines: [
        ["Stock", `${Math.round(sg.stock)} / ${Math.round(sg.target)} normal`],
        ["Price level here", `${sg.base.toFixed(2)}× the town average`],
        sg.shockUntil > w.month ? ["Disruption", `${sg.shock < 1 ? "Strike" : "Glut"} until ${dateLabel(sg.shockUntil)}`] : ["Disruption", "None"],
      ],
    };
  }
  if (kind === "b" && a && b) {
    const p = w.parcels[Number(a)];
    const x = p?.works;
    if (!p || !x) return null;
    const H = x.hist;
    const end = H[H.length - 1]?.month ?? w.month;
    const name = p.tenant?.name ?? p.code;
    const map: Record<string, [string, (m: (typeof H)[number]) => number, (n: number) => string, boolean, string]> = {
      profit: ["Profit", (m) => m.profit, (n) => money(n, true), true, "Sales minus supplies and wages. Rent, tax and upkeep are on your books."],
      sales: ["Sales", (m) => m.sales, fmtM, true, "What it sold last month."],
      supplies: ["Supplies", (m) => m.supplies, fmtM, false, "Inputs bought, hauling included."],
      wages: ["Wages", (m) => m.wages, fmtM, false, "Staff costs. On strike, the idle plant still costs money."],
      made: ["Output", (m) => m.made, (n) => `${Math.round(n)}`, true, "Units made."],
      morale: ["Morale", (m) => m.morale, (n) => `${Math.round(n)}`, true, "Under 50 they grumble, under 40 they meet, under 30 they vote to strike."],
    };
    const d = map[b];
    if (!d) return null;
    const last = H[H.length - 1];
    return {
      title: `${d[0]} · ${name}`,
      sub: d[4],
      now: last ? d[2](d[1](last)) : "—",
      series: H.map(d[1]),
      end,
      fmt: d[2],
      upGood: d[3],
      notes: H.filter((m) => m.strike).length ? [`On strike ${H.filter((m) => m.strike).length} of the last ${H.length} months.`] : undefined,
    };
  }
  if (kind === "city" && a) {
    const h0 = w.hist ?? { demand: [], prices: [], rate: [], idx: {} };
    if (a === "demand")
      return {
        title: "Town demand",
        sub: "How badly people want to be in Brasswick. Empty units drag it down; it scales every value and rent.",
        now: w.demand.toFixed(2),
        series: h0.demand,
        end: w.month,
        fmt: (n) => n.toFixed(2),
        upGood: true,
        lines: [
          ["Empty units", `${w.parcels.filter((p) => !p.tenant).length} of ${w.parcels.length}`],
          ["Average comps", pct(avgComp(w))],
        ],
      };
    if (a === "prices")
      return { title: "Price level", sub: "General inflation: about 2.4% a year.", now: w.priceLevel.toFixed(3), series: h0.prices, end: w.month, fmt: (n) => n.toFixed(3), upGood: null };
  }
  return null;
}

/** A line chart with a touch crosshair. */
function chart(def: StatDef): HTMLElement {
  const vals = def.series;
  if (vals.length < 2) return h("p", { class: "dim small chart-empty" }, "Not enough history yet: the graph fills in month by month.");
  const W = 320;
  const H = 150;
  const padT = 10;
  const padB = 18;
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (hi - lo < Math.abs(hi) * 0.02 + 1e-6) {
    lo -= Math.abs(lo) * 0.05 + 1;
    hi += Math.abs(hi) * 0.05 + 1;
    if (Math.min(...vals) >= 0) lo = Math.max(0, lo);
  }
  const span = hi - lo;
  const x = (i: number) => (i / (vals.length - 1)) * W;
  const y = (v: number) => padT + (1 - (v - lo) / span) * (H - padT - padB);
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `0,${H - padB} ${pts} ${W},${H - padB}`;
  const zero = lo < 0 && hi > 0 ? `<line class="zero" x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/>` : "";
  const first = def.end - vals.length + 1;
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <line class="grid" x1="0" x2="${W}" y1="${y(hi)}" y2="${y(hi)}"/>
    <line class="grid" x1="0" x2="${W}" y1="${y(lo)}" y2="${y(lo)}"/>${zero}
    <polygon class="area" points="${area}"/>
    <polyline class="ln" points="${pts}"/>
    <line class="xh" x1="0" x2="0" y1="${padT}" y2="${H - padB}" visibility="hidden"/>
    <circle class="dot" r="4" cx="${x(vals.length - 1)}" cy="${y(vals[vals.length - 1]!)}"/>
  </svg>`;
  const tip = h("div", { class: "chart-tip" });
  const box = h(
    "div",
    { class: "chart" },
    h("div", { class: "chart-plot", html: svg }),
    h("span", { class: "ax hi" }, def.fmt(hi)),
    h("span", { class: "ax lo" }, def.fmt(lo)),
    h("span", { class: "ax l" }, dateLabel(first)),
    h("span", { class: "ax r" }, dateLabel(def.end)),
    tip,
  );
  const plot = box.firstElementChild as HTMLElement;
  const show = (clientX: number) => {
    const r = plot.getBoundingClientRect();
    const i = Math.max(0, Math.min(vals.length - 1, Math.round(((clientX - r.left) / r.width) * (vals.length - 1))));
    const s = plot.querySelector("svg")!;
    const xh = s.querySelector(".xh")!;
    const dot = s.querySelector(".dot")!;
    xh.setAttribute("x1", `${x(i)}`);
    xh.setAttribute("x2", `${x(i)}`);
    xh.setAttribute("visibility", "visible");
    dot.setAttribute("cx", `${x(i)}`);
    dot.setAttribute("cy", `${y(vals[i]!)}`);
    tip.textContent = `${dateLabel(first + i)} · ${def.fmt(vals[i]!)}`;
    tip.style.left = `${Math.min(70, Math.max(0, (i / (vals.length - 1)) * 100 - 15))}%`;
    tip.classList.add("on");
  };
  plot.addEventListener("pointerdown", (e) => show(e.clientX));
  plot.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" && e.buttons === 0) return;
    show(e.clientX);
  });
  return box;
}

/** The sheet for one key, or null if the key isn't known. */
export function statSheet(w: World, key: string, onClose: () => void): HTMLElement | null {
  const def = define(w, key);
  if (!def) return null;
  const vals = def.series;
  let change: HTMLElement | null = null;
  if (vals.length >= 2 && !def.locked) {
    const back = Math.min(12, vals.length - 1);
    const d = vals[vals.length - 1]! - vals[vals.length - 1 - back]!;
    const good = def.upGood === null ? "" : d === 0 ? "" : (d > 0) === def.upGood ? "up" : "down";
    const arrow = d > 0 ? "▲" : d < 0 ? "▼" : "■";
    change = h("span", { class: `delta ${good}` }, `${arrow} ${def.fmt(Math.abs(d)).replace(/^[−+]/, "")} over ${back} month${back > 1 ? "s" : ""}`);
  }
  return h(
    "div",
    { class: "statsheet" },
    h("div", { class: "stat-head" }, h("h3", {}, def.title), h("button", { class: "btn small ghost", onclick: onClose, "aria-label": "Close" }, "✕")),
    h("div", { class: "hero" }, def.now, change),
    def.sub ? h("p", { class: "dim small" }, def.sub) : null,
    def.locked ? h("p", { class: "note" }, def.locked) : chart(def),
    def.lines && !def.locked
      ? h(
          "div",
          { class: "stat-lines" },
          ...def.lines.map(([k, v, link]) => h("div", link?.startsWith("stat:") ? { class: "kv tap", "data-stat": link.slice(5) } : { class: "kv" }, h("span", {}, k), h("b", {}, v, link?.startsWith("stat:") ? h("i", { class: "chev" }, " ›") : null))),
        )
      : null,
    ...(def.notes ?? []).map((n) => h("p", { class: "dim small" }, n)),
  );
}
