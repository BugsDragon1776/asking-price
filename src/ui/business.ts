// Parcel card sections for running businesses and converting land.

import {
  BIZ,
  FACTORIES,
  GOODS,
  units,
  PLAIN,
  SHOPS,
  UNREST_LABEL,
  YOU,
  ZONE_LABEL,
  applyRezone,
  bonus,
  buyShortfall,
  crewNeed,
  rezoneBlocked,
  rezoneFee,
  rezoneOdds,
  setOutput,
  sweetenerFee,
  type Zone,
  buyoutCost,
  canConvert,
  closeWorks,
  convert,
  dateLabel,
  floorTalk,
  hasIntel,
  moraleTarget,
  recStaff,
  setStaff,
  setWorksFlags,
  settle,
  shortfall,
  shortfallCost,
  staffEff,
  wageRate,
  type BizKind,
  type Good,
  type Parcel,
} from "../sim";
import { exact, h, money } from "./dom";
import type { Ctx } from "./panels";

function kv(lbl: string, val: Node | string, cls = "", key?: string): HTMLElement {
  return h("div", key ? { class: `kv tap ${cls}`, "data-stat": key } : { class: `kv ${cls}` }, h("span", {}, lbl), h("b", {}, val, key ? h("i", { class: "chev" }, " ›") : null));
}

function meter(v: number, cls: string): HTMLElement {
  return h("div", { class: `bar ${cls}` }, h("i", { style: `width:${Math.max(2, Math.min(100, v))}%` }));
}

/** Staff, pay, morale and output for a business with a crew. */
export function businessSection(ctx: Ctx, p: Parcel): HTMLElement | null {
  const { w } = ctx;
  const x = p.works;
  if (!x || !p.tenant) return null;
  const def = BIZ[x.kind];
  const mine = p.tenant.op === YOU;
  const last = x.hist[x.hist.length - 1];
  const striking = x.strikeUntil > w.month;
  if (!mine) {
    // Outsiders only see what's public: a picket line, or rumours.
    const seen = hasIntel(w, YOU, p.tenant.op);
    return h(
      "div",
      { class: "biz" },
      h("div", { class: "label" }, `${def.name} · ${x.staff} staff`),
      striking ? h("p", { class: "note bad" }, `On strike until ${dateLabel(x.strikeUntil)}. Nothing's being made.`) : x.unrest >= 2 || seen ? h("p", { class: "note" }, `Word on the street: ${UNREST_LABEL[x.unrest].toLowerCase()}.`) : null,
      seen && last ? h("div", { class: "grid2" }, kv("Profit", `${money(last.profit, true)}/mo`, last.profit < 0 ? "down" : "up", `b:${p.id}:profit`), kv("Morale", `${Math.round(x.morale)}`, "", `b:${p.id}:morale`)) : null,
    );
  }
  const key = `staff-${p.id}`;
  const payKey = `pay-${p.id}`;
  const outKey = `out-${p.id}`;
  const floorKey = `floor-${p.id}`;
  const isFactory = def.type === "factory";
  const output = ctx.sliders[outKey] ?? Math.round((x.output ?? 1) * 100);
  const floor = ctx.sliders[floorKey] ?? Math.round((x.floor ?? 0) * 100);
  const need = () => crewNeed(p, { kind: x.kind, output: (ctx.sliders[outKey] ?? Math.round((x.output ?? 1) * 100)) / 100 });
  const staff = ctx.sliders[key] ?? x.staff;
  const pay = ctx.sliders[payKey] ?? Math.round(x.pay * 100);
  const wageLbl = h("span", { class: "slider-val" });
  const effLbl = h("p", { class: "dim small" });
  const upd = () => {
    const s = ctx.sliders[key] ?? x.staff;
    const pp = ctx.sliders[payKey] ?? Math.round(x.pay * 100);
    wageLbl.textContent = `${exact(s * wageRate(w) * (pp / 100))}/mo`;
    const o = (ctx.sliders[outKey] ?? Math.round((x.output ?? 1) * 100)) / 100;
    const n = need();
    const t = moraleTarget(w, p, { ...x, staff: s, pay: pp / 100, output: o });
    effLbl.textContent = `${s} of ${n} needed${isFactory ? ` at ${Math.round(o * 100)}% output` : ""} · crew pace ${Math.round(staffEff(s, n) * 100)}% · morale heads to ${Math.round(t)}${t < 30 ? " (strike territory)" : t < 50 ? " (trouble brewing)" : ""}`;
  };
  const staffIn = h("input", { type: "range", min: 0, max: recStaff(p, x.kind) * 2, step: 1, value: staff }) as HTMLInputElement;
  const outIn = h("input", { type: "range", min: 40, max: 100, step: 10, value: output }) as HTMLInputElement;
  const outLbl = h("span", { class: "slider-val" }, `${output}%`);
  outIn.addEventListener("input", () => {
    ctx.sliders[outKey] = Number(outIn.value);
    outLbl.textContent = `${outIn.value}%`;
    upd();
  });
  const floorChips = h(
    "div",
    { class: "chips" },
    ...[0, 80, 90, 100, 110].map((f) =>
      h(
        "button",
        {
          class: `chip ${floor === f ? "on" : ""}`,
          onclick: () => {
            ctx.sliders[floorKey] = f;
            ctx.rerender();
          },
        },
        f ? `≥ ${f}%` : "Any price",
      ),
    ),
  );
  staffIn.addEventListener("input", () => {
    ctx.sliders[key] = Number(staffIn.value);
    upd();
  });
  const payIn = h("input", { type: "range", min: 60, max: 160, step: 5, value: pay }) as HTMLInputElement;
  const payLbl = h("span", { class: "slider-val" }, `${pay}%`);
  payIn.addEventListener("input", () => {
    ctx.sliders[payKey] = Number(payIn.value);
    payLbl.textContent = `${payIn.value}%`;
    upd();
  });
  upd();
  const moraleCls = x.morale >= 50 ? "ok" : x.morale >= 30 ? "warn" : "bad";
  const inputs = Object.entries(def.recipe) as [Good, number][];
  return h(
    "div",
    { class: "biz" },
    h("div", { class: "label" }, `Your ${def.name.toLowerCase()}`),
    h("p", { class: `talk ${striking ? "bad" : x.unrest >= 2 ? "warn" : ""}` }, `“${floorTalk(w, x)}”`),
    h("div", { class: "kv tap", "data-stat": `b:${p.id}:morale` }, h("span", {}, "Morale"), h("b", {}, `${Math.round(x.morale)} · ${striking ? "On strike" : UNREST_LABEL[x.unrest]}`, h("i", { class: "chev" }, " ›"))),
    meter(x.morale, moraleCls),
    last
      ? h(
          "div",
          { class: "grid2" },
          def.type === "factory" ? kv("Made last month", `${last.made} ${units(def.out!, last.made)}`, "", `b:${p.id}:made`) : null,
          kv("Sales", `${money(last.sales)}/mo`, "", `b:${p.id}:sales`),
          kv("Supplies", `${money(-last.supplies, true)}/mo`, "down", `b:${p.id}:supplies`),
          kv("Wages", `${money(-last.wages, true)}/mo`, "down", `b:${p.id}:wages`),
          kv("Profit", `${money(last.profit, true)}/mo`, last.profit < 0 ? "down" : "up", `b:${p.id}:profit`),
        )
      : h("p", { class: "dim small" }, "First month's figures arrive at month end."),
    isFactory ? h("div", { class: "label" }, "Output") : null,
    isFactory ? h("div", { class: "slider" }, outIn, outLbl) : null,
    isFactory ? h("p", { class: "dim small" }, "Flooding the market drives your own price down. Run lighter and the crew you need shrinks with it.") : null,
    h("div", { class: "label" }, "Staff"),
    h("div", { class: "slider" }, staffIn, wageLbl),
    h("div", { class: "label" }, "Pay vs the going rate"),
    h("div", { class: "slider" }, payIn, payLbl),
    effLbl,
    h(
      "div",
      { class: "row wrap" },
      h(
        "button",
        {
          class: "btn primary",
          onclick: () => {
            if (isFactory) setOutput(w, p.id, (ctx.sliders[outKey] ?? (x.output ?? 1) * 100) / 100, (ctx.sliders[floorKey] ?? (x.floor ?? 0) * 100) / 100);
            ctx.act(setStaff(w, p.id, ctx.sliders[key] ?? x.staff, (ctx.sliders[payKey] ?? x.pay * 100) / 100));
          },
        },
        "Apply",
      ),
      h("button", { class: "btn", onclick: () => ctx.act(bonus(w, p.id)) }, `Bonus · ${money(x.staff * wageRate(w) * 0.25)}`),
      striking
        ? h(
            "button",
            {
              class: "btn",
              onclick: () => {
                for (const k of [key, payKey, outKey, floorKey]) delete ctx.sliders[k];
                ctx.act(settle(w, p.id));
              },
            },
            `Settle · ${money(x.staff * wageRate(w) * 0.6)}`,
          )
        : null,
    ),
    h(
      "p",
      { class: "dim small" },
      "Short-staffed crews work harder for a while, so profit goes up, then they grumble, call a union meeting and vote. Strikes spread through the trade to any workplace where morale is shaky, rivals included. Selling the land sells the business with it, and buyers don't check morale.",
    ),
    h("div", { class: "label" }, "Supplies"),
    h(
      "ul",
      { class: "plist small" },
      ...inputs.map(([g, per]) => {
        const have = w.companies[YOU]!.inventory[g]?.qty ?? 0;
        return h("li", { class: "tap", "data-stat": `g:${g}` }, h("b", {}, GOODS[g].name), h("span", {}, `${def.type === "factory" ? `${per} per ${GOODS[def.out!].unit}` : `${Math.round(per * 100)}% of sales`} · you hold ${Math.floor(have)} · price ${(w.priceIndex[g] ?? 1).toFixed(2)}×`));
      }),
    ),
    h(
      "div",
      { class: "row wrap toggles" },
      def.type === "factory"
        ? h("button", { class: `btn small ${x.autoBuy ? "on" : ""}`, onclick: () => ctx.act(setWorksFlags(w, p.id, { autoBuy: !x.autoBuy })) }, x.autoBuy ? "✓ Auto-buy supplies" : "Auto-buy supplies: off")
        : h("button", { class: `btn small ${x.ownStock ? "on" : ""}`, onclick: () => ctx.act(setWorksFlags(w, p.id, { ownStock: !x.ownStock })) }, x.ownStock ? "✓ Use my own stock first" : "Use my own stock: off"),
      def.type === "factory"
        ? h("button", { class: `btn small ${x.autoSell ? "on" : ""}`, onclick: () => ctx.act(setWorksFlags(w, p.id, { autoSell: !x.autoSell })) }, x.autoSell ? `✓ Auto-sell ${GOODS[def.out!].name.toLowerCase()}` : `Keep ${GOODS[def.out!].name.toLowerCase()} in stock`)
        : null,
    ),
    isFactory && x.autoSell ? h("div", { class: "label" }, "Don't sell below (vs normal price)") : null,
    isFactory && x.autoSell ? floorChips : null,
    def.type === "factory"
      ? h("p", { class: "dim small" }, x.autoSell ? "Output goes to the best-paying houses each month; anything they won't pay your floor for stays in your depot. Tap Apply to save." : "Output piles up in your depot: stock your own shops, or sell it on the Market tab when the price is right.")
      : h("p", { class: "dim small" }, "With your own stock, the shop uses what's in your depot (already paid for) before buying at market."),
    ctx.sliders[`close-${p.id}`]
      ? h(
          "div",
          { class: "row wrap" },
          h("button", { class: "btn danger small", onclick: () => ctx.act(closeWorks(w, p.id)) }, `Yes, close it for good · ${money(x.staff * wageRate(w))} redundancy`),
          h(
            "button",
            {
              class: "btn ghost small",
              onclick: () => {
                delete ctx.sliders[`close-${p.id}`];
                ctx.rerender();
              },
            },
            "Keep it",
          ),
        )
      : h(
          "button",
          {
            class: "btn ghost small",
            onclick: () => {
              ctx.sliders[`close-${p.id}`] = 1;
              ctx.rerender();
            },
          },
          `Close it… (redundancy ${money(x.staff * wageRate(w))})`,
        ),
  );
}

/** What you can turn this parcel into, given its zoning and floor area. */
export function convertSection(ctx: Ctx, p: Parcel): HTMLElement | null {
  const { w } = ctx;
  if (p.owner !== YOU) return null;
  const you = w.companies[YOU]!;
  if (p.build && p.build.until > w.month) {
    const target = (BIZ as Record<string, { name: string } | undefined>)[p.build.to]?.name ?? PLAIN[p.zone].find((x) => x.use === p.build!.to)?.name ?? p.build.to;
    return h("div", { class: "note" }, `🏗 Under conversion to ${target.toLowerCase()}. Ready ${dateLabel(p.build.until)}.`);
  }
  const why = canConvert(w, p);
  const kinds: BizKind[] = [...FACTORIES, ...SHOPS].filter((k) => BIZ[k].zone === p.zone);
  const plain = PLAIN[p.zone];
  const sel = ctx.sliders[`conv-${p.id}`];
  const options: { id: string; name: string; blurb: string; ok: string | null; mats: Partial<Record<Good, number>>; cash: number; months: number }[] = [
    ...plain.map((x) => ({ id: x.use, name: `${x.name} (let to locals)`, blurb: "Rent it out.", ok: x.use === p.use && !p.works ? "That's what it is now." : null, mats: x.mats, cash: x.cash, months: x.months })),
    ...kinds.map((k) => {
      const d = BIZ[k];
      return { id: k, name: `${d.name} (you run it)`, blurb: d.blurb, ok: p.sqft < d.minSqft ? `Needs ${d.minSqft.toLocaleString()} sq ft` : p.works?.kind === k ? "That's what it is now." : null, mats: d.mats, cash: d.cash, months: d.months };
    }),
  ];
  const pick = options[sel ?? -1];
  const body: (HTMLElement | null)[] = [];
  if (pick) {
    const miss = shortfall(you, pick.mats);
    const buyout = buyoutCost(p);
    const cash = pick.cash * w.priceLevel + buyout;
    body.push(
      h("p", { class: "dim small" }, pick.blurb),
      h(
        "ul",
        { class: "mats" },
        ...(Object.entries(pick.mats) as [Good, number][]).map(([g, n]) => {
          const have = Math.floor(you.inventory[g]?.qty ?? 0);
          return h("li", { class: have >= n ? "ok" : "short" }, h("b", {}, `${n} ${GOODS[g].name.toLowerCase()}`), h("span", {}, have >= n ? "✓ in stock" : `have ${have}`));
        }),
        h("li", {}, h("b", {}, exact(cash)), h("span", {}, `labour${buyout ? ` + tenant buy-out ${exact(buyout)}` : ""} · ${pick.months} month${pick.months > 1 ? "s" : ""}`)),
      ),
      h(
        "div",
        { class: "row wrap" },
        miss.length ? h("button", { class: "btn", onclick: () => ctx.act(buyShortfall(w, pick.mats)) }, `Buy missing · ~${money(shortfallCost(w, you, pick.mats))}`) : null,
        h("button", { class: "btn primary", disabled: !!pick.ok || !!miss.length || !!why, onclick: () => ctx.act(convert(w, p.id, pick.id)) }, "Start conversion"),
      ),
      pick.ok ? h("p", { class: "note bad" }, pick.ok) : null,
    );
  }
  return h(
    "details",
    { class: "convert", open: sel !== undefined || ctx.sliders[`rz-${p.id}`] !== undefined || ctx.sliders[`rzs-${p.id}`] !== undefined || !!p.rezone },
    h("summary", {}, `Convert · ${ZONE_LABEL[p.zone]} zone · ${p.sqft.toLocaleString()} sq ft`),
    why ? h("p", { class: "note bad" }, why) : null,
    h(
      "div",
      { class: "chips" },
      ...options.map((o, i) =>
        h(
          "button",
          {
            class: `chip ${sel === i ? "on" : ""} ${o.ok ? "off" : ""}`,
            onclick: () => {
              ctx.sliders[`conv-${p.id}`] = i;
              ctx.rerender();
            },
          },
          o.name,
        ),
      ),
    ),
    ...body,
    rezoneBox(ctx, p),
    h("p", { class: "dim small" }, `Zoning decides what's allowed: ${ZONE_LABEL[p.zone].toLowerCase()} land can't become ${p.zone === "ind" ? "shops or flats" : p.zone === "com" ? "factories or flats" : "shops or factories"}. Materials come from your depot; buy them on the Market tab.`),
  );
}

/** Ask the planning committee to change a parcel's zone. */
function rezoneBox(ctx: Ctx, p: Parcel): HTMLElement {
  const { w } = ctx;
  if (p.rezone) {
    const left = p.rezone.until - w.month;
    return h("p", { class: "note" }, `🏛 Before the planning committee: ${ZONE_LABEL[p.rezone.to].toLowerCase()}. Decision in ${left} month${left === 1 ? "" : "s"}, about ${Math.round(p.rezone.odds * 100)}% likely.`);
  }
  const why = rezoneBlocked(w, p);
  const zones = (["res", "com", "ind"] as Zone[]).filter((z) => z !== p.zone);
  const zKey = `rz-${p.id}`;
  const sKey = `rzs-${p.id}`;
  const to = zones[ctx.sliders[zKey] ?? 0]!;
  const sweet = !!ctx.sliders[sKey];
  const fee = rezoneFee(w, p) + (sweet ? sweetenerFee(w) : 0);
  return h(
    "div",
    { class: "rezone" },
    h("div", { class: "label" }, "Rezone through the council"),
    h(
      "div",
      { class: "chips" },
      ...zones.map((z, i) =>
        h(
          "button",
          {
            class: `chip ${to === z ? "on" : ""}`,
            onclick: () => {
              ctx.sliders[zKey] = i;
              ctx.rerender();
            },
          },
          ZONE_LABEL[z],
        ),
      ),
      h(
        "button",
        {
          class: `chip ${sweet ? "on" : ""}`,
          onclick: () => {
            ctx.sliders[sKey] = sweet ? 0 : 1;
            ctx.rerender();
          },
        },
        sweet ? "✓ Envelope for the chair" : "Envelope for the chair?",
      ),
    ),
    h(
      "p",
      { class: "dim small" },
      `${Math.round(rezoneOdds(w, p, to, sweet) * 100)}% chance · decided in 2 months · fee ${exact(fee)}${sweet ? " · +12 Heat, and envelopes leave evidence" : ""}. Your approval helps, Heat hurts, and neighbours hate new factories.`,
    ),
    h("button", { class: "btn", disabled: !!why, onclick: () => ctx.act(applyRezone(w, p.id, to, sweet)) }, why ?? `Apply to rezone ${ZONE_LABEL[to].toLowerCase()}`),
  );
}
