import "./ui/style.css";
import {
  BACKGROUNDS,
  YOU,
  closeMonth,
  dateLabel,
  decide,
  deserialize,
  monthAccounts,
  netWorth,
  newSandbox,
  newStory,
  serialize,
  BIZ,
  GOODS,
  depotTile,
  quotes,
  type Background,
  type Good,
  parcelTile,
  type GameEvent,
  type Result,
  type World,
} from "./sim";
import { h, money } from "./ui/dom";
import { createMap, type Overlay } from "./ui/iso";
import { marketPanel } from "./ui/market";
import { statSheet } from "./ui/stats";
import { holdingsSheet } from "./ui/holdings";
import { booksPanel, hallPanel, helpPanel, parcelPanel, rivalPanel, shownWorth, statusPill, type Ctx, type Tab } from "./ui/panels";

declare const __APP_VERSION__: string;
const VERSION = __APP_VERSION__;
const SLOTS = 3;
const slotKey = (n: number) => `asking-price-slot-${n}`;
const LAST_SLOT = "asking-price-last-slot";
/** Real milliseconds per game month at each speed. */
const MONTH_MS = [0, 7000, 3500, 1500];

let slot = Number(localStorage.getItem(LAST_SLOT) ?? "0") || 0;
let w: World = loadSlot(slot) ?? newStory(1);
let inMenu = !loadSlot(slot);
let tab: Tab = "parcel";
let selected: number | null = null;
let rival: string | null = null;
let good: Good | null = null;
let overlay: Overlay = "owner";
let speed = 0;
let progress = 0;
let banners: GameEvent[] = [];
let modal: HTMLElement | null = null;
const sliders: Record<string, number> = {};
let toastTimer = 0;

function loadSlot(n: number): World | null {
  try {
    const s = localStorage.getItem(slotKey(n));
    return s ? deserialize(s) : null;
  } catch {
    return null;
  }
}

function save(): void {
  if (inMenu) return;
  try {
    localStorage.setItem(slotKey(slot), serialize(w));
    localStorage.setItem(LAST_SLOT, String(slot));
  } catch {
    /* storage full or blocked: the game still runs */
  }
}

// ---------------------------------------------------------------- shell

const app = document.getElementById("app")!;
const topbar = h("header", { class: "top" });
const progressBar = h("div", { class: "progress" }, h("i", {}));
const canvas = h("canvas", { class: "map" }) as HTMLCanvasElement;
const overlays = h("div", { class: "overlays" });
const ticker = h("div", { class: "ticker" });
const bannerBox = h("div", { class: "banners" });
const tabs = h("nav", { class: "tabs" });
const sheet = h("section", { class: "sheet" });
const toast = h("div", { class: "toast" });
app.append(topbar, progressBar, h("div", { class: "mapwrap" }, canvas, overlays), ticker, bannerBox, tabs, sheet, toast);

const map = createMap(
  canvas,
  (id) => selectParcel(id),
  () => w,
  (id) => {
    const s = w.sites[id];
    if (!s) return;
    good = Object.keys(s.goods)[0] as Good;
    tab = "market";
    renderAll();
    sheet.scrollTop = 0;
  },
);

function selectParcel(id: number): void {
  selected = id;
  tab = "parcel";
  renderAll();
  sheet.scrollTop = 0;
}

function ctx(): Ctx {
  return {
    w,
    selected,
    rival,
    good,
    sliders,
    act,
    select: (id) => {
      const t = parcelTile(w, w.parcels[id]!);
      map.focusTile(t.tx, t.ty);
      selectParcel(id);
    },
    openGood: (g) => {
      good = g;
      tab = "market";
      renderAll();
      sheet.scrollTop = 0;
    },
    focusSite: (id) => {
      const s = w.sites[id];
      if (s) map.focusTile(s.tx + 1, s.ty + 1, 1.6);
    },
    openRival: (id) => {
      rival = id;
      tab = "rival";
      renderAll();
      sheet.scrollTop = 0;
    },
    openDecision: decisionModal,
    rerender: renderAll,
  };
}

function act(r: Result): void {
  showToast(r.msg, r.ok);
  drainEvents();
  save();
  renderAll();
}

function showToast(msg: string, ok: boolean): void {
  toast.textContent = msg;
  toast.className = `toast show ${ok ? "ok" : "err"}`;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.className = "toast"), 3200);
}

/** The rival the top bar keeps an eye on: Ashcombe in story, the leader in sandbox. */
function watched(): string | null {
  const alive = w.order.filter((id) => id !== YOU && w.companies[id]!.status !== "bankrupt");
  if (w.mode === "story") return w.companies.ashcombe ? "ashcombe" : alive[0] ?? null;
  return alive.sort((a, b) => shownWorth(w, b) - shownWorth(w, a))[0] ?? null;
}

function renderTop(): void {
  const y = w.companies[YOU]!;
  const acc = monthAccounts(w, y);
  const net = acc.net - acc.other;
  const left = w.months > 0 ? h("small", { title: "months left" }, ` · ${Math.max(0, w.months - w.month)} mo`) : null;
  const rankList = [...w.order].sort((a, b) => shownWorth(w, b) - shownWorth(w, a));
  const target = watched();
  const tc = target ? w.companies[target]! : null;
  topbar.replaceChildren(
    h(
      "div",
      { class: "row1" },
      h("button", { class: "brand", onclick: openMenu, "aria-label": "Main menu" }, "ASKING PRICE"),
      h("div", { class: "date" }, dateLabel(w.month), left),
      h(
        "div",
        { class: "speeds" },
        ...["❚❚", "▶", "▶▶", "▶▶▶"].map((lbl, i) =>
          h(
            "button",
            {
              class: `sp ${speed === i ? "on" : ""}`,
              "aria-label": i === 0 ? "Pause" : `Speed ${i}`,
              onclick: () => {
                if (w.outcome) return;
                if (i > 0 && w.decisions.length) {
                  decisionModal(w.decisions[0]!.id);
                  return;
                }
                speed = i;
                if (i > 0) banners = [];
                renderAll();
              },
            },
            lbl,
          ),
        ),
      ),
    ),
    h(
      "div",
      { class: "row2" },
      h("span", { class: "tap", "data-stat": "co:you:cash" }, "Cash ", h("b", {}, money(y.cash))),
      h("span", { class: "tap", "data-stat": "co:you:net" }, "Net ", h("b", { class: net < 0 ? "down" : "up" }, `${money(net, true)}/mo`)),
      h("span", { class: "tap", "data-stat": "co:you:worth" }, "Worth ", h("b", {}, money(netWorth(w, YOU)))),
      h("span", { class: "tap", "data-stat": "co:you:heat" }, "Heat ", h("b", { class: y.heat >= 50 ? "down" : "" }, `${Math.round(y.heat)}`)),
      h("button", { class: "own-chip", onclick: openHoldings, "aria-label": "What you own" }, "★ ", h("b", {}, `${w.parcels.filter((p) => p.owner === YOU).length}`), " owned"),
      w.mode === "sandbox" ? h("span", {}, "Rank ", h("b", {}, `#${rankList.indexOf(YOU) + 1}/${rankList.length}`)) : null,
      w.decisions.length ? h("button", { class: "pill st-distressed", onclick: () => decisionModal(w.decisions[0]!.id) }, `⚠ ${w.decisions.length}`) : null,
      tc
        ? h(
            "span",
            {
              class: "ash",
              onclick: () => {
                rival = tc.id;
                tab = "rival";
                renderAll();
              },
            },
            `${tc.short} `,
            statusPill(tc.status),
          )
        : null,
    ),
  );
}

function renderOverlays(): void {
  const opts: [Overlay, string][] = [
    ["owner", "Owner"],
    ["mine", "★ Mine"],
    ["comps", "Comps"],
    ["squeeze", "Squeeze"],
  ];
  overlays.replaceChildren(
    ...opts.map(([o, lbl]) =>
      h(
        "button",
        {
          class: `chip ${overlay === o ? "on" : ""}`,
          onclick: () => {
            overlay = o;
            renderAll();
          },
        },
        lbl,
      ),
    ),
  );
}

function renderTicker(): void {
  const items = w.news.slice(-6).reverse();
  ticker.replaceChildren(h("div", { class: "ticker-track" }, ...items.map((n) => h("span", { class: `news ${n.tone}` }, h("b", {}, n.paper), " ", n.text))));
}

function renderBanners(): void {
  bannerBox.replaceChildren(
    ...banners.slice(-3).map((e) =>
      h(
        "div",
        { class: `banner k-${e.kind}` },
        h("span", {}, e.text),
        e.parcel !== undefined ? h("button", { class: "btn small", onclick: () => selectParcel(e.parcel!) }, "View") : null,
        h(
          "button",
          {
            class: "btn small ghost",
            onclick: () => {
              banners = banners.filter((b) => b !== e);
              renderAll();
            },
          },
          "✕",
        ),
      ),
    ),
  );
}

function renderTabs(): void {
  const list: [Tab, string][] = [
    ["parcel", "Parcel"],
    ["rival", w.order.length > 2 ? "Rivals" : "Rival"],
    ["market", "Market"],
    ["hall", "Hall"],
    ["books", "Books"],
    ["help", "?"],
  ];
  tabs.replaceChildren(
    ...list.map(([t, lbl]) =>
      h(
        "button",
        {
          class: `tab ${tab === t ? "on" : ""}`,
          onclick: () => {
            if (t === "rival" && tab === "rival") rival = null;
            else if (t === "market" && tab === "market") good = null;
            else if (t === "rival" && w.order.length === 2) rival = w.order[1]!;
            tab = t;
            renderAll();
            sheet.scrollTop = 0;
          },
        },
        lbl,
      ),
    ),
    h(
      "button",
      {
        class: `tab expand ${full ? "on" : ""}`,
        "aria-label": full ? "Show the map" : "Full-screen panel",
        title: full ? "Show the map" : "Full-screen panel",
        onclick: () => setFull(!full),
      },
      full ? "▾" : "▴",
    ),
  );
}

/** Full-screen panel: hides the map and ticker so deep menus get the whole phone. */
let full = (() => {
  try {
    return localStorage.getItem("ap-full") === "1";
  } catch {
    return false;
  }
})();
document.body.classList.toggle("sheet-full", full);
function setFull(on: boolean): void {
  full = on;
  document.body.classList.toggle("sheet-full", on);
  try {
    localStorage.setItem("ap-full", on ? "1" : "0");
  } catch {
    /* private mode */
  }
  renderTabs();
  if (!on) requestAnimationFrame(() => map.resize());
}

function renderSheet(): void {
  const scroll = sheet.scrollTop;
  const c = ctx();
  const body =
    tab === "parcel" ? parcelPanel(c) : tab === "rival" ? rivalPanel(c) : tab === "market" ? marketPanel(c) : tab === "hall" ? hallPanel(c) : tab === "books" ? booksPanel(c) : helpPanel(w, VERSION, openMenu);
  sheet.replaceChildren(body);
  sheet.scrollTop = scroll;
}

function renderAll(): void {
  renderTop();
  renderOverlays();
  renderTicker();
  renderBanners();
  renderTabs();
  // Don't rebuild the panel under the player's thumb while they drag a slider.
  const active = document.activeElement;
  if (!(active instanceof HTMLInputElement && sheet.contains(active))) renderSheet();
  map.draw(w, selected, overlay, tab === "market" ? good : null);
  syncTrips();
}

/** Delivery vans and trucks on the map for your standing orders and factories. */
let tripsKey = "";
function syncTrips(): void {
  const key = `${w.seed}:${w.month}:${w.orders.length}:${w.parcels.filter((p) => p.works && p.tenant?.op === YOU).length}`;
  if (key === tripsKey) return;
  tripsKey = key;
  const you = w.companies[YOU]!;
  const depot = depotTile(w, you);
  const list: { from: { tx: number; ty: number }; to: { tx: number; ty: number }; kind: "van" | "truck"; color: string }[] = [];
  const siteTile = (id: number) => ({ tx: w.sites[id]!.tx + 1, ty: w.sites[id]!.ty + 1 });
  for (const o of w.orders) if (o.by === YOU && o.active && w.sites[o.site]) list.push({ from: siteTile(o.site), to: depot, kind: GOODS[o.good as Good].weight >= 3 ? "truck" : "van", color: "#2bb39a" });
  for (const p of w.parcels) {
    const x = p.works;
    if (!x || p.tenant?.op !== YOU || x.strikeUntil > w.month) continue;
    const def = BIZ[x.kind];
    const at = parcelTile(w, p);
    for (const g of Object.keys(def.recipe) as Good[]) {
      const q = quotes(w, you, g).sort((a, b) => a.delivered - b.delivered)[0];
      if (q) list.push({ from: siteTile(q.site.id), to: at, kind: GOODS[g].weight >= 3 ? "truck" : "van", color: "#2bb39a" });
    }
    if (def.out && x.autoSell) {
      const q = quotes(w, you, def.out).sort((a, b) => b.netBid - a.netBid)[0];
      if (q) list.push({ from: at, to: siteTile(q.site.id), kind: "van", color: "#2bb39a" });
    }
  }
  map.trips(list.slice(0, 16));
}

// ---------------------------------------------------------------- modals

const sheetStack: HTMLElement[] = [];

function openModal(content: HTMLElement, cls = "", stack = false): void {
  if (stack && modal) {
    modal.remove();
    sheetStack.push(modal);
    modal = null;
  } else {
    sheetStack.length = 0;
    closeModal();
  }
  speed = 0;
  const bg = h("div", { class: `modal-bg ${cls}` }, h("div", { class: "modal" }, content));
  // Info sheets close on a tap outside them; decisions and endings need an answer.
  if (cls.includes("stat-modal")) bg.addEventListener("click", (e) => e.target === bg && closeModal());
  modal = bg;
  document.body.append(modal);
  renderAll();
}

/** Tap anything marked data-stat for its graph sheet. */
document.addEventListener(
  "click",
  (e) => {
    const el = (e.target as Element | null)?.closest?.("[data-stat]");
    if (!el) return;
    const key = el.getAttribute("data-stat")!;
    const sh = statSheet(w, key, closeModal);
    if (!sh) return;
    e.preventDefault();
    e.stopPropagation();
    openModal(sh, "stat-modal", !!modal?.classList.contains("stat-modal"));
  },
  true,
);

function openHoldings(): void {
  openModal(
    holdingsSheet(w, closeModal, (id) => {
      closeModal();
      ctx().select(id);
    }),
    "stat-modal",
  );
}

function closeModal(): void {
  modal?.remove();
  modal = sheetStack.pop() ?? null;
  if (modal) document.body.append(modal);
}

function decisionModal(id: number): void {
  const d = w.decisions.find((x) => x.id === id);
  if (!d) return;
  const p = w.parcels[d.parcel]!;
  openModal(
    h(
      "div",
      { class: "report decision" },
      h("div", { class: "label" }, `Tenant trouble · ${p.code}`),
      h("h2", {}, d.title),
      h("p", {}, d.text),
      ...d.options.map((o, i) =>
        h(
          "button",
          {
            class: `btn option ${i === 0 ? "primary" : ""}`,
            onclick: () => {
              closeModal();
              act(decide(w, d.id, i));
              const nextD = w.decisions[0];
              if (nextD) decisionModal(nextD.id);
            },
          },
          h("b", {}, o.label),
          h("span", { class: "small" }, o.detail),
        ),
      ),
      h("p", { class: "dim small" }, `Ignore it and it sorts itself out in 2 months: "${d.options[d.fallback]!.label}".`),
      h("button", { class: "btn ghost", onclick: () => (closeModal(), renderAll()) }, "Later"),
    ),
  );
}

function quarterReport(): void {
  const y = w.companies[YOU]!;
  const q = y.ledger.slice(-3);
  const sum = (k: "rentIn" | "revenue" | "tax" | "upkeep" | "interest" | "services" | "other" | "net") => q.reduce((s, l) => s + l[k], 0);
  const news = w.news.filter((n) => n.month > w.month - 3).slice(-5);
  const others = w.order.filter((id) => id !== YOU).slice(0, 6);
  openModal(
    h(
      "div",
      { class: "report" },
      h("div", { class: "label" }, "Quarterly report"),
      h("h2", {}, `Quarter ending ${dateLabel(w.month - 1)}`),
      h(
        "div",
        { class: "grid2" },
        h("div", { class: "kv" }, h("span", {}, "Rent & sales"), h("b", {}, money(sum("rentIn") + sum("revenue")))),
        h("div", { class: "kv" }, h("span", {}, "Tax + upkeep"), h("b", { class: "down" }, money(-(sum("tax") + sum("upkeep"))))),
        h("div", { class: "kv" }, h("span", {}, "Interest"), h("b", { class: "down" }, money(-sum("interest")))),
        h("div", { class: "kv" }, h("span", {}, "Schemes, lobbying, fines"), h("b", {}, money(sum("other") - sum("services"), true))),
        h("div", { class: "kv" }, h("span", {}, "Net"), h("b", { class: sum("net") < 0 ? "down" : "up" }, money(sum("net"), true))),
        h("div", { class: "kv" }, h("span", {}, "Net worth"), h("b", {}, money(netWorth(w, YOU)))),
      ),
      h("div", { class: "rivalrow" }, ...others.map((id) => h("span", {}, `${w.companies[id]!.short} `, statusPill(w.companies[id]!.status)))),
      news.length ? h("ul", { class: "headlines" }, ...news.map((n) => h("li", {}, h("b", {}, n.paper), " ", n.text))) : null,
      h(
        "div",
        { class: "row" },
        h("button", { class: "btn primary", onclick: () => (closeModal(), (speed = 1), renderAll()) }, "Continue"),
        h("button", { class: "btn", onclick: () => (closeModal(), renderAll()) }, "Stay paused"),
      ),
    ),
  );
}

function outcomeModal(): void {
  const o = w.outcome;
  const T: Record<string, [string, string]> = {
    "won-lot": ["The Ashcombe Building is yours.", `It took ${w.month} months. The heir is said to be "taking some time abroad."`],
    "won-bankrupt": ["Ashcombe Estates is bankrupt.", "His land goes to auction. Close enough."],
    "won-last": ["Last one standing.", `Every rival is gone. Brasswick is yours, ${dateLabel(w.month)}.`],
    "lost-bankrupt": ["The bank took everything.", "Three missed payments. The Gutter Press is enjoying this."],
    timeout: ["Five years are up.", "Ashcombe still holds the building. He's telling everyone at the club."],
  };
  const [title, sub] = T[o ?? "timeout"]!;
  openModal(
    h(
      "div",
      { class: `report outcome ${o?.startsWith("won") ? "won" : "lost"}` },
      h("h2", {}, title),
      h("p", {}, sub),
      h("p", {}, `Final net worth: ${money(netWorth(w, YOU))} · Heat ${Math.round(w.companies[YOU]!.heat)}`),
      h("div", { class: "row" }, h("button", { class: "btn primary", onclick: openMenu }, "Main menu"), h("button", { class: "btn", onclick: () => (closeModal(), renderAll()) }, "Look around")),
    ),
  );
}

// ---------------------------------------------------------------- main menu & slots

function slotSummary(n: number): string | null {
  const s = loadSlot(n);
  if (!s) return null;
  const mode = s.mode === "story" ? "Story · Squeeze the Heir" : `Sandbox · ${s.order.length - 1} rivals`;
  const end = s.outcome ? (s.outcome.startsWith("won") ? " · WON" : " · OVER") : "";
  return `${mode} · ${dateLabel(s.month)} · ${money(netWorth(s, YOU))}${end}`;
}

function openMenu(): void {
  save();
  openModal(
    h(
      "div",
      { class: "report menu" },
      h("h2", { class: "title" }, "ASKING PRICE"),
      h("p", { class: "dim" }, "A city economy sim about the price of everything."),
      h("div", { class: "label" }, "Save slots"),
      ...Array.from({ length: SLOTS }, (_, n) => {
        const sum = slotSummary(n);
        return h(
          "div",
          { class: `slot ${n === slot && !inMenu ? "on" : ""}` },
          h("div", {}, h("b", {}, `Slot ${n + 1}`), h("span", { class: "dim small" }, sum ?? "Empty")),
          sum
            ? h(
                "div",
                { class: "row" },
                h("button", { class: "btn primary small", onclick: () => loadInto(n) }, n === slot && !inMenu ? "Resume" : "Load"),
                h("button", { class: "btn ghost small", onclick: () => confirmDelete(n) }, "Delete"),
              )
            : h("button", { class: "btn small", onclick: () => setupModal(n) }, "New game"),
        );
      }),
      h("p", { class: "dim small" }, `Each slot saves itself every month. Build ${VERSION}.`),
    ),
    "menu-bg",
  );
}

function loadInto(n: number): void {
  const s = loadSlot(n);
  if (!s) return;
  w = s;
  slot = n;
  inMenu = false;
  selected = null;
  rival = null;
  good = null;
  banners = [];
  speed = 0;
  progress = 0;
  closeModal();
  save();
  renderAll();
  map.resize();
  if (w.outcome) outcomeModal();
}

function confirmDelete(n: number): void {
  openModal(
    h(
      "div",
      { class: "report" },
      h("h2", {}, `Delete slot ${n + 1}?`),
      h("p", {}, slotSummary(n) ?? ""),
      h("p", { class: "dim" }, "This can't be undone."),
      h(
        "div",
        { class: "row" },
        h(
          "button",
          {
            class: "btn danger",
            onclick: () => {
              localStorage.removeItem(slotKey(n));
              if (n === slot) inMenu = true;
              openMenu();
            },
          },
          "Delete",
        ),
        h("button", { class: "btn", onclick: openMenu }, "Cancel"),
      ),
    ),
    "menu-bg",
  );
}

function setupModal(n: number): void {
  let mode: "story" | "sandbox" = "story";
  let bg: Background = "newcomer";
  let rivals = 5;
  const body = h("div", { class: "report setup" });
  const draw = () => {
    body.replaceChildren(
      h("div", { class: "label" }, `New game · slot ${n + 1}`),
      h(
        "div",
        { class: "seg" },
        h("button", { class: `btn ${mode === "story" ? "on" : ""}`, onclick: () => ((mode = "story"), draw()) }, "Story"),
        h("button", { class: `btn ${mode === "sandbox" ? "on" : ""}`, onclick: () => ((mode = "sandbox"), draw()) }, "Sandbox"),
      ),
      mode === "story"
        ? h("p", { class: "dim" }, "Scenario 1: Squeeze the Heir. Barnaby Ashcombe III owns the grandest building on Lark Street. You have five years to own it.")
        : h(
            "div",
            {},
            h("p", { class: "dim" }, "A bigger Brasswick and a pack of procedurally generated rivals, each with its own temperament. No time limit. Last one standing wins."),
            h(
              "div",
              { class: "slider" },
              (() => {
                const i = h("input", { type: "range", min: 1, max: 10, step: 1, value: rivals }) as HTMLInputElement;
                i.addEventListener("input", () => {
                  rivals = Number(i.value);
                  (i.nextSibling as HTMLElement).textContent = `${rivals} rival${rivals > 1 ? "s" : ""}`;
                });
                return i;
              })(),
              h("span", { class: "slider-val" }, `${rivals} rival${rivals > 1 ? "s" : ""}`),
            ),
          ),
      h("div", { class: "label" }, "Who are you?"),
      ...(Object.keys(BACKGROUNDS) as Background[]).map((k) =>
        h(
          "button",
          { class: `btn option ${bg === k ? "on" : ""}`, onclick: () => ((bg = k), draw()) },
          h("b", {}, BACKGROUNDS[k].name),
          h("span", { class: "small" }, `${BACKGROUNDS[k].blurb} ${BACKGROUNDS[k].perks}`),
        ),
      ),
      h(
        "div",
        { class: "row" },
        h(
          "button",
          {
            class: "btn primary",
            onclick: () => {
              const seed = Date.now() % 1_000_000;
              w = mode === "story" ? newStory(seed, bg) : newSandbox(seed, { rivals, background: bg });
              slot = n;
              inMenu = false;
              selected = null;
              rival = null;
              good = null;
              banners = [];
              speed = 0;
              progress = 0;
              tab = "help";
              closeModal();
              save();
              renderAll();
              map.resize();
            },
          },
          "Start",
        ),
        h("button", { class: "btn", onclick: openMenu }, "Back"),
      ),
    );
  };
  draw();
  openModal(body, "menu-bg");
}

// ---------------------------------------------------------------- loop

function drainEvents(): void {
  const evs = w.events;
  w.events = [];
  let report = false;
  let decision = false;
  for (const e of evs) {
    if (e.kind === "report") report = true;
    else if (e.kind === "outcome") continue;
    else if (e.kind === "decision") decision = true;
    else if (e.pause) banners.push(e);
    else showToast(e.text, true);
    if (e.pause) speed = 0;
  }
  if (w.outcome) outcomeModal();
  else if (decision && w.decisions.length) decisionModal(w.decisions[w.decisions.length - 1]!.id);
  else if (report) quarterReport();
}

let lastT = performance.now();
function frame(t: number): void {
  const dt = Math.min(250, t - lastT);
  lastT = t;
  const running = speed > 0 && !modal && !w.outcome && !inMenu;
  // Cars and walkers stop when the clock does, and hurry along at higher speeds.
  map.setPace(running ? [0, 1, 1.5, 2][speed]! : 0);
  if (running) {
    progress += dt / MONTH_MS[speed]!;
    if (progress >= 1) {
      progress = 0;
      closeMonth(w);
      drainEvents();
      save();
      renderAll();
    }
  }
  (progressBar.firstChild as HTMLElement).style.width = `${Math.round(progress * 100)}%`;
  requestAnimationFrame(frame);
}

window.addEventListener("resize", () => map.resize());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    speed = 0;
    save();
    renderAll();
  }
});

// Old single-save games (v1) can't load into the new sim; clear them.
localStorage.removeItem("asking-price-save-v1");

renderAll();
map.resize();
if (inMenu) openMenu();
else drainEvents();
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  // Dev-only hook for play-testing: __ap.advance(6) skips six months.
  (window as unknown as Record<string, unknown>).__ap = {
    advance(n: number) {
      for (let i = 0; i < n && !w.outcome; i++) {
        closeModal();
        closeMonth(w);
        drainEvents();
      }
      save();
      renderAll();
      return dateLabel(w.month);
    },
    world: () => w,
  };
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

// Debug hook: ?debug exposes the world for testing in the browser console.
if (new URLSearchParams(location.search).has("debug")) {
  (window as unknown as Record<string, unknown>).game = {
    get w() {
      return w;
    },
    render: renderAll,
    select: selectParcel,
    focus: (id: number) => {
      const t = parcelTile(w, w.parcels[id]!);
      map.focusTile(t.tx, t.ty, 2);
    },
    step: (n = 1) => {
      for (let i = 0; i < n; i++) closeMonth(w);
      drainEvents();
      renderAll();
    },
  };
}
