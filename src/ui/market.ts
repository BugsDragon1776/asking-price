// The Market tab: a spreadsheet of materials. Tap a row for every supply
// house that trades it, sorted by delivered price from your depot.

import {
  GOODS,
  GOOD_GROUPS,
  YOU,
  addOrder,
  removeOrder,
  toggleOrder,
  buyGoods,
  haul,
  inputsOf,
  quoteBuy,
  quoteSell,
  quotes,
  sellGoods,
  siteDist,
  storageCap,
  storageUsed,
  type Good,
  type World,
} from "../sim";
import { h, money } from "./dom";
import type { Ctx } from "./panels";

const USED_BY: Record<Good, string> = {
  produce: "grocers, delis, diners and bars",
  flour: "bakeries and tea rooms",
  coffee: "cafés and tea rooms",
  linen: "garment works and furniture makers",
  fuel: "bakeries, laundromats, and every flat in winter",
  timber: "conversions, paper mills and furniture works",
  bricks: "conversions and fit-outs",
  glass: "conversions and shopfronts",
  steel: "conversions, factory kit and furniture",
  concrete: "conversions and factory floors",
  bread: "cafés, grocers and diners",
  clothing: "boutiques, hatters and outfitters",
  paper: "every office in town",
  furniture: "offices, flats and showrooms",
};

function avgHist(w: World, g: Good): number[] {
  const hs = w.sites.map((s) => s.goods[g]?.hist).filter((x): x is number[] => !!x);
  if (!hs.length) return [];
  const n = Math.min(...hs.map((x) => x.length));
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(hs.reduce((s, x) => s + x[x.length - n + i]!, 0) / hs.length);
  return out;
}

function spark(vals: number[], cls = ""): HTMLElement | null {
  if (vals.length < 2) return null;
  const W = 120;
  const H = 26;
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  const pts = vals.map((v, i) => `${((i / (vals.length - 1)) * W).toFixed(1)},${(H - 2 - ((v - lo) / span) * (H - 4)).toFixed(1)}`).join(" ");
  return h("div", { class: `mspark ${cls}`, html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts}"/></svg>` });
}

/** Green when a price is above normal, red when below. */
function tone(ratio: number): string {
  return ratio > 1.04 ? "hi" : ratio < 0.96 ? "lo" : "";
}

function idxCell(idx: number): HTMLElement {
  const d = Math.round((idx - 1) * 100);
  return h("span", { class: `px ${tone(idx)}` }, d === 0 ? "—" : `${d > 0 ? "▲" : "▼"}${Math.abs(d)}%`);
}

/** Last month's move, as a small arrow. */
function trend(vals: number[] | undefined): HTMLElement | null {
  if (!vals || vals.length < 2) return null;
  const a = vals[vals.length - 2]!;
  const b = vals[vals.length - 1]!;
  const d = (b - a) / (a || 1);
  if (Math.abs(d) < 0.01) return null;
  return h("i", { class: `tr ${d > 0 ? "hi" : "lo"}` }, d > 0 ? " ↑" : " ↓");
}

export function marketPanel(ctx: Ctx): HTMLElement {
  const { w } = ctx;
  const you = w.companies[YOU]!;
  if (ctx.good) return goodDetail(ctx, ctx.good);
  const mine = w.parcels.filter((p) => p.owner === YOU);
  const used = storageUsed(you);
  const cap = storageCap(w, you);
  const depotSel = h(
    "select",
    {
      class: "depot",
      onchange: (e: Event) => {
        you.depot = Number((e.target as HTMLSelectElement).value);
        ctx.rerender();
      },
    },
    ...mine.map((p) => {
      const o = h("option", { value: p.id }, p.name ?? p.code) as HTMLOptionElement;
      o.selected = (you.depot ?? mine[0]?.id) === p.id;
      return o;
    }),
  );
  return h(
    "div",
    { class: "panel" },
    h("h3", {}, "Market"),
    h("p", { class: "dim small" }, "Best prices delivered to your depot, hauling included. Tap a row for every supply house; tap the % for its price history."),
    h("div", { class: "legend small" }, h("span", { class: "px hi" }, "■ above normal"), h("span", { class: "px lo" }, "■ below normal"), h("span", { class: "dim" }, "Buy low, sell high.")),
    h(
      "div",
      { class: "depotrow" },
      h("span", { class: "dim small" }, "Depot"),
      mine.length ? depotSel : h("span", { class: "small" }, "None (buy land first; goods go to the city centre)"),
      h("span", { class: "dim small" }, `Storage ${Math.round(used)}/${cap}`),
    ),
    h("div", { class: "store" }, h("i", { style: `width:${Math.min(100, (used / cap) * 100)}%` })),
    h(
      "table",
      { class: "sheet-table" },
      h("thead", {}, h("tr", {}, h("th", {}, "Good"), h("th", {}, "Buy"), h("th", {}, "Sell"), h("th", {}, "vs normal"), h("th", {}, "Have"))),
      h(
        "tbody",
        {},
        ...GOOD_GROUPS.flatMap(([title, list]) => [h("tr", { class: "mgroup" }, h("th", { colspan: 5 }, title)), ...list.map((g) => {
          const qs = quotes(w, you, g);
          const bq = qs.reduce((x, y) => (y.delivered < x.delivered ? y : x));
          const sq = qs.reduce((x, y) => (y.netBid > x.netBid ? y : x));
          const buy = bq.delivered;
          const sell = sq.netBid;
          // Colour by each house's price against its own normal, not hauling.
          const level = (q: (typeof qs)[number]) => q.ask / q.site.goods[g]!.base / GOODS[g].base / w.priceLevel / 1.06;
          const have = you.inventory[g]?.qty ?? 0;
          return h(
            "tr",
            { onclick: () => ctx.openGood(g) },
            h("td", {}, h("b", {}, GOODS[g].name), h("span", { class: "dim small" }, ` /${GOODS[g].unit}`)),
            h("td", {}, h("span", { class: `px ${tone(level(bq))}` }, money(buy))),
            h("td", {}, h("span", { class: `px ${tone(level(sq))}` }, money(sell))),
            h("td", { "data-stat": `g:${g}`, class: "tap" }, idxCell(w.priceIndex[g] ?? 1), trend(w.hist?.idx[g])),
            h("td", {}, have ? `${Math.floor(have)}` : h("span", { class: "dim" }, "·")),
          );
        })]),
      ),
    ),
    h("p", { class: "dim small" }, "Buy a house out and its price climbs; it can tell you're desperate. Made goods follow their inputs: corner the linen and clothing gets dear, and every boutique in town suffers."),
    deliveries(ctx),
  );
}

/** Standing deliveries: every month, buy here or sell there. */
function deliveries(ctx: Ctx): HTMLElement {
  const { w } = ctx;
  const mine = w.orders.filter((o) => o.by === YOU);
  return h(
    "div",
    { class: "orders-box" },
    h("div", { class: "label" }, `Standing deliveries (${mine.length})`),
    mine.length
      ? h(
          "ul",
          { class: "plist orders" },
          ...mine.map((o) => {
            const s = w.sites[o.site]!;
            const g = o.good as Good;
            return h(
              "li",
              {},
              h("div", {}, h("b", {}, `${o.kind === "buy" ? "Buy" : "Sell"} ${o.qty} ${GOODS[g].name.toLowerCase()} ${o.kind === "buy" ? "from" : "to"} ${s.name}`), h("span", {}, `${o.active ? "" : "Paused · "}${o.last}`)),
              h("div", { class: "row" }, h("button", { class: "btn small", onclick: () => ctx.act(toggleOrder(w, o.id)) }, o.active ? "Pause" : "Resume"), h("button", { class: "btn small ghost", onclick: () => ctx.act(removeOrder(w, o.id)) }, "✕")),
            );
          }),
        )
      : h("p", { class: "dim small" }, "None yet. Open a good and tap “Every month” on a house to set up a regular run. The trucks show on the map."),
  );
}

const QTYS = [10, 50, 100, 250];

function goodDetail(ctx: Ctx, g: Good): HTMLElement {
  const { w } = ctx;
  const you = w.companies[YOU]!;
  const def = GOODS[g];
  const key = `qty-${g}`;
  const qty = ctx.sliders[key] ?? 50;
  const have = you.inventory[g];
  const qs = quotes(w, you, g).sort((a, b) => a.delivered - b.delivered);
  const bestBuy = qs[0]?.site.id;
  const bestSell = [...qs].sort((a, b) => b.netBid - a.netBid)[0]?.site.id;
  const shops = w.parcels.filter((p) => (inputsOf(p)[g] ?? 0) > 0);
  const rivalShops = shops.filter((p) => p.tenant && p.tenant.op !== "locals" && p.tenant.op !== YOU);
  const room = Math.floor((storageCap(w, you) - storageUsed(you)) / def.weight);

  return h(
    "div",
    { class: "panel" },
    h("button", { class: "btn ghost small", onclick: () => ctx.openGood(null) }, "‹ All materials"),
    h(
      "div",
      { class: "card-head" },
      h("div", {}, h("h3", {}, def.name), h("div", { class: "dim" }, `per ${def.unit} · used by ${USED_BY[g]}`)),
      h("div", { class: "ask tap", "data-stat": `g:${g}` }, "vs normal", h("b", {}, idxCell(w.priceIndex[g] ?? 1))),
    ),
    spark(avgHist(w, g), "wide"),
    h(
      "p",
      { class: "dim small" },
      `${shops.length} shop${shops.length === 1 ? " in town uses" : "s in town use"} it${rivalShops.length ? `, ${rivalShops.length} run by rivals` : ""}. ` +
        (have ? `You hold ${have.qty} (avg cost ${money(have.cost)}). ` : "") +
        `Room for ${room} more.${def.spoil >= 0.05 ? ` Spoils ${Math.round(def.spoil * 100)}% a month in storage.` : ""}`,
    ),
    h(
      "div",
      { class: "seg qty" },
      ...QTYS.map((n) =>
        h(
          "button",
          {
            class: `btn small ${qty === n ? "on" : ""}`,
            onclick: () => {
              ctx.sliders[key] = n;
              ctx.rerender();
            },
          },
          `${n}`,
        ),
      ),
    ),
    h(
      "ul",
      { class: "houses" },
      ...qs.map((q) => {
        const s = q.site;
        const fill = Math.min(1, q.stock / q.target);
        const buyQ = Math.min(qty, Math.floor(q.stock * 0.9), room);
        const sellQ = Math.min(qty, have?.qty ?? 0);
        const buyCost = buyQ > 0 ? quoteBuy(w, s, g, buyQ) + haul(w, g, q.dist, buyQ) : 0;
        const sellNet = sellQ > 0 ? quoteSell(w, s, g, sellQ) - haul(w, g, siteDist(w, you, s), sellQ) : 0;
        return h(
          "li",
          { class: `${s.id === bestBuy ? "best-buy" : ""} ${s.id === bestSell ? "best-sell" : ""}` },
          h(
            "div",
            { class: "house-head" },
            h("div", {}, h("b", {}, s.name), h("span", { class: "dim small" }, `${s.district} · ${q.dist} blocks away`)),
            h("button", { class: "btn ghost small", onclick: () => ctx.focusSite(s.id) }, "Map"),
          ),
          h(
            "div",
            { class: "house-nums" },
            h("span", { class: "tap", "data-stat": `s:${s.id}:${g}` }, h("i", { class: "dim" }, "Price "), h("b", { class: `px ${tone(q.ask / (def.base * w.priceLevel * s.goods[g]!.base * 1.06))}` }, money(q.ask))),
            h("span", {}, h("i", { class: "dim" }, "Delivered "), h("b", {}, money(q.delivered))),
            h("span", {}, h("i", { class: "dim" }, "They pay you "), h("b", {}, money(q.netBid))),
          ),
          h("div", { class: "stockbar", title: "Stock" }, h("i", { style: `width:${Math.round(fill * 100)}%`, class: fill < 0.4 ? "low" : "" }), h("span", {}, `${Math.round(q.stock)} in stock`)),
          spark(s.goods[g]!.hist),
          h(
            "div",
            { class: "row" },
            h("button", { class: "btn small primary", disabled: buyQ <= 0 || you.cash < buyCost, onclick: () => ctx.act(buyGoods(w, YOU, s.id, g, buyQ)) }, buyQ > 0 ? `Buy ${buyQ} · ${money(buyCost)}` : "Can't buy"),
            sellQ > 0 ? h("button", { class: "btn small", disabled: sellNet <= 0, onclick: () => ctx.act(sellGoods(w, YOU, s.id, g, sellQ)) }, `Sell ${sellQ} · ${money(sellNet)}`) : null,
          ),
          h(
            "div",
            { class: "row" },
            h("button", { class: "btn small ghost", onclick: () => ctx.act(addOrder(w, { good: g, qty, kind: "buy", site: s.id, limit: Math.round(q.delivered * 1.25) })) }, `↻ Buy ${qty} every month`),
            h("button", { class: "btn small ghost", onclick: () => ctx.act(addOrder(w, { good: g, qty, kind: "sell", site: s.id, limit: Math.max(1, Math.round(q.netBid * 0.8)) })) }, `↻ Sell ${qty} every month`),
          ),
        );
      }),
    ),
    h("p", { class: "dim small" }, "Green edge: cheapest delivered. Gold edge: best place to sell. Hauling costs more for heavy goods and longer trips; change your depot on the Market list. Monthly runs skip a month if the price goes 25% against you."),
  );
}
