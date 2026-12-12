// "What you own": every parcel, business and crate you hold, in one list.

import { GOODS, UNREST_LABEL, YOU, ZONE_LABEL, dateLabel, units, monthAccounts, netWorth, portfolioValue, rentPaid, tenantRevenue, value, type Good, type World } from "../sim";
import { exact, h, money } from "./dom";

export function holdingsSheet(w: World, onClose: () => void, onSelect: (id: number) => void): HTMLElement {
  const you = w.companies[YOU]!;
  const land = w.parcels.filter((p) => p.owner === YOU);
  const run = w.parcels.filter((p) => p.tenant?.op === YOU);
  const acc = monthAccounts(w, you);
  const pending = w.parcels.filter((p) => p.owner === YOU && (p.rezone || (p.build && p.build.until > w.month)));
  const orders = w.orders.filter((o) => o.by === YOU);
  const goods = Object.entries(you.inventory) as [Good, { qty: number; cost: number }][];
  const item = (id: number, title: string, sub: string, right: string, cls = "") =>
    h("li", { class: cls, onclick: () => onSelect(id) }, h("div", {}, h("b", {}, title), h("span", {}, sub)), h("em", {}, right));
  return h(
    "div",
    { class: "statsheet holdings" },
    h("div", { class: "stat-head" }, h("h3", {}, "What you own"), h("button", { class: "btn small ghost", onclick: onClose, "aria-label": "Close" }, "✕")),
    h(
      "div",
      { class: "hero tap", "data-stat": "co:you:worth" },
      money(netWorth(w, YOU)),
      h("span", { class: "delta" }, "net worth ›"),
    ),
    h(
      "div",
      { class: "own-sum" },
      h("div", {}, h("b", {}, `${land.length}`), h("span", {}, "parcels")),
      h("div", {}, h("b", {}, money(portfolioValue(w, YOU))), h("span", {}, "land value")),
      h("div", {}, h("b", {}, `${money(acc.rentIn)}`), h("span", {}, "rent / mo")),
      h("div", {}, h("b", {}, `${run.length}`), h("span", {}, "businesses")),
    ),
    h("div", { class: "label" }, "Land"),
    land.length
      ? h(
          "ul",
          { class: "plist own" },
          ...land.map((p) =>
            item(
              p.id,
              p.name ?? `${p.code} · ${p.use}`,
              p.tenant ? `${p.tenant.op === YOU ? "Your business: " : ""}${p.tenant.name}${p.tenant.op === YOU ? "" : ` · pays ${money(rentPaid(w, p))}/mo`}` : p.boardedUntil > w.month ? "Boarded up" : "Vacant",
              money(value(w, p)),
              p.ask !== null ? "listed" : !p.tenant ? "vacant" : "",
            ),
          ),
        )
      : h("p", { class: "dim small" }, "No land yet. Gold tags on the map are for sale."),
    run.length ? h("div", { class: "label" }, "Businesses you run") : null,
    run.length
      ? h(
          "ul",
          { class: "plist own" },
          ...run.map((p) => {
            const x = p.works;
            const last = x?.hist[x.hist.length - 1];
            const mood = !x ? "" : x.strikeUntil > w.month ? " · ON STRIKE" : ` · ${UNREST_LABEL[x.unrest].toLowerCase()}`;
            const profit = last ? last.profit : tenantRevenue(w, p);
            return item(p.id, p.tenant!.name, `${p.code}${p.owner === YOU ? " · your land" : ` · rent ${money(p.rent)}/mo`}${mood}`, `${money(profit, true)}/mo`, x && (x.strikeUntil > w.month || x.unrest >= 2) ? "warn" : "");
          }),
        )
      : null,
    pending.length ? h("div", { class: "label" }, "In the works") : null,
    pending.length
      ? h(
          "ul",
          { class: "plist own" },
          ...pending.map((p) =>
            item(
              p.id,
              p.code,
              p.rezone ? `Rezoning to ${ZONE_LABEL[p.rezone.to].toLowerCase()} · ${Math.round(p.rezone.odds * 100)}% likely` : `Converting · ready ${dateLabel(p.build!.until)}`,
              p.rezone ? `${p.rezone.until - w.month} mo` : `${p.build!.until - w.month} mo`,
            ),
          ),
        )
      : null,
    orders.length ? h("div", { class: "label" }, "Standing deliveries") : null,
    orders.length
      ? h(
          "ul",
          { class: "plist own" },
          ...orders.map((o) =>
            h(
              "li",
              {},
              h("div", {}, h("b", {}, `${o.kind === "buy" ? "Buy" : "Sell"} ${o.qty} ${units(o.good as Good, o.qty)} of ${GOODS[o.good as Good].name.toLowerCase()}`), h("span", {}, `${w.sites[o.site]?.name ?? "?"}${o.active ? "" : " · paused"}`)),
              h("em", {}, "monthly"),
            ),
          ),
        )
      : null,
    h("div", { class: "label" }, "Stock in your depot"),
    goods.length
      ? h(
          "ul",
          { class: "plist own" },
          ...goods.map(([g, v]) =>
            h(
              "li",
              { class: "tap", "data-stat": `g:${g}` },
              h("div", {}, h("b", {}, `${Math.floor(v.qty)} ${units(g, Math.floor(v.qty))} of ${GOODS[g].name.toLowerCase()}`), h("span", {}, `bought at ${exact(v.cost)} each`)),
              h("em", {}, money(v.qty * v.cost)),
            ),
          ),
        )
      : h("p", { class: "dim small" }, "Nothing stored. Buy materials on the Market tab."),
  );
}
