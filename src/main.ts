import "./ui/style.css";
import {
  closeMonth,
  dateLabel,
  deserialize,
  monthAccounts,
  netWorth,
  newWorld,
  serialize,
  SCENARIO_MONTHS,
  type GameEvent,
  type Result,
  type World,
} from "./sim";
import { h, money } from "./ui/dom";
import { createMap, type Overlay } from "./ui/map";
import { booksPanel, hallPanel, helpPanel, parcelPanel, rivalPanel, statusPill, type Ctx, type Tab } from "./ui/panels";

declare const __APP_VERSION__: string;
const VERSION = __APP_VERSION__;
const SAVE_KEY = "asking-price-save-v1";
/** Real milliseconds per game month at each speed. */
const MONTH_MS = [0, 12000, 6000, 2500];

let w: World = load() ?? newWorld(Date.now() % 1_000_000);
let tab: Tab = "parcel";
let selected: number | null = null;
let overlay: Overlay = "owner";
let speed = 0;
let progress = 0;
let banners: GameEvent[] = [];
let modal: HTMLElement | null = null;
const sliders: Record<string, number> = {};
let toastTimer = 0;

function load(): World | null {
  try {
    const s = localStorage.getItem(SAVE_KEY);
    return s ? deserialize(s) : null;
  } catch {
    return null;
  }
}

function save(): void {
  try {
    localStorage.setItem(SAVE_KEY, serialize(w));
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
  (id) => {
    selected = id;
    tab = "parcel";
    renderAll();
    sheet.scrollTop = 0;
  },
  () => w,
);

function ctx(): Ctx {
  return {
    w,
    selected,
    sliders,
    act,
    select: (id) => {
      selected = id;
      tab = "parcel";
      renderAll();
      sheet.scrollTop = 0;
    },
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

function renderTop(): void {
  const y = w.companies.you;
  const acc = monthAccounts(w, y);
  const net = acc.net - acc.other;
  topbar.replaceChildren(
    h(
      "div",
      { class: "row1" },
      h("div", { class: "brand" }, "ASKING PRICE"),
      h("div", { class: "date" }, dateLabel(w.month), h("small", {}, ` · ${Math.max(0, SCENARIO_MONTHS - w.month)}mo left`)),
      h(
        "div",
        { class: "speeds" },
        ...["❚❚", "▶", "▶▶", "▶▶▶"].map((label, i) =>
          h(
            "button",
            {
              class: `sp ${speed === i ? "on" : ""}`,
              "aria-label": i === 0 ? "Pause" : `Speed ${i}`,
              onclick: () => {
                if (w.outcome) return;
                speed = i;
                if (i > 0) banners = [];
                renderAll();
              },
            },
            label,
          ),
        ),
      ),
    ),
    h(
      "div",
      { class: "row2" },
      h("span", {}, "Cash ", h("b", {}, money(y.cash))),
      h("span", {}, "Net ", h("b", { class: net < 0 ? "down" : "up" }, `${money(net, true)}/mo`)),
      h("span", {}, "Worth ", h("b", {}, money(netWorth(w, "you")))),
      h("span", {}, "Heat ", h("b", { class: w.heat >= 50 ? "down" : "" }, `${Math.round(w.heat)}`)),
      h("span", { class: "ash", onclick: () => ((tab = "rival"), renderAll()) }, "Ashcombe ", statusPill(w.companies.ashcombe.status)),
    ),
  );
}

function renderOverlays(): void {
  const opts: [Overlay, string][] = [
    ["owner", "Owner"],
    ["comps", "Comps"],
    ["squeeze", "Squeeze"],
  ];
  overlays.replaceChildren(
    ...opts.map(([o, label]) =>
      h(
        "button",
        {
          class: `chip ${overlay === o ? "on" : ""}`,
          onclick: () => {
            overlay = o;
            renderAll();
          },
        },
        label,
      ),
    ),
  );
}

function renderTicker(): void {
  const items = w.news.slice(-6).reverse();
  ticker.replaceChildren(
    h(
      "div",
      { class: "ticker-track" },
      ...items.map((n) => h("span", { class: `news ${n.tone}` }, h("b", {}, n.paper), " ", n.text)),
    ),
  );
}

function renderBanners(): void {
  bannerBox.replaceChildren(
    ...banners.slice(-3).map((e) =>
      h(
        "div",
        { class: `banner k-${e.kind}` },
        h("span", {}, e.text),
        e.parcel !== undefined
          ? h(
              "button",
              {
                class: "btn small",
                onclick: () => {
                  selected = e.parcel!;
                  tab = "parcel";
                  renderAll();
                },
              },
              "View",
            )
          : null,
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
    ["rival", "Rival"],
    ["hall", "City Hall"],
    ["books", "Books"],
    ["help", "?"],
  ];
  tabs.replaceChildren(
    ...list.map(([t, label]) =>
      h(
        "button",
        {
          class: `tab ${tab === t ? "on" : ""}`,
          onclick: () => {
            tab = t;
            renderAll();
            sheet.scrollTop = 0;
          },
        },
        label,
      ),
    ),
  );
}

function renderSheet(): void {
  const scroll = sheet.scrollTop;
  const c = ctx();
  const body =
    tab === "parcel" ? parcelPanel(c) : tab === "rival" ? rivalPanel(c) : tab === "hall" ? hallPanel(c) : tab === "books" ? booksPanel(c) : helpPanel(VERSION, confirmNewGame);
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
  map.draw(w, selected, overlay);
}

// ---------------------------------------------------------------- modals

function openModal(content: HTMLElement): void {
  closeModal();
  speed = 0;
  modal = h("div", { class: "modal-bg" }, h("div", { class: "modal" }, content));
  document.body.append(modal);
  renderAll();
}

function closeModal(): void {
  modal?.remove();
  modal = null;
}

function quarterReport(): void {
  const y = w.companies.you;
  const a = w.companies.ashcombe;
  const q = y.ledger.slice(-3);
  const sum = (k: "rentIn" | "tax" | "upkeep" | "interest" | "other" | "net") => q.reduce((s, l) => s + l[k], 0);
  const news = w.news.filter((n) => n.month > w.month - 3).slice(-4);
  openModal(
    h(
      "div",
      { class: "report" },
      h("div", { class: "label" }, "Quarterly report"),
      h("h2", {}, `Quarter ending ${dateLabel(w.month - 1)}`),
      h(
        "div",
        { class: "grid2" },
        h("div", { class: "kv" }, h("span", {}, "Rent collected"), h("b", {}, money(sum("rentIn")))),
        h("div", { class: "kv" }, h("span", {}, "Tax + upkeep"), h("b", { class: "down" }, money(-(sum("tax") + sum("upkeep"))))),
        h("div", { class: "kv" }, h("span", {}, "Interest"), h("b", { class: "down" }, money(-sum("interest")))),
        h("div", { class: "kv" }, h("span", {}, "Lobbying & one-offs"), h("b", {}, money(sum("other"), true))),
        h("div", { class: "kv" }, h("span", {}, "Net"), h("b", { class: sum("net") < 0 ? "down" : "up" }, money(sum("net"), true))),
        h("div", { class: "kv" }, h("span", {}, "Net worth"), h("b", {}, money(netWorth(w, "you")))),
      ),
      h("p", {}, "Ashcombe Estates: ", statusPill(a.status)),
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
  const title =
    o === "won-lot"
      ? "The Ashcombe Building is yours."
      : o === "won-bankrupt"
        ? "Ashcombe Estates is bankrupt."
        : o === "lost-bankrupt"
          ? "The bank took everything."
          : "Five years are up.";
  const sub =
    o === "won-lot"
      ? `It took ${w.month} months. The heir is said to be "taking some time abroad."`
      : o === "won-bankrupt"
        ? "His land goes to auction. Close enough."
        : o === "lost-bankrupt"
          ? "Three missed payments. The Gutter Press is enjoying this."
          : "Ashcombe still holds the building. He's telling everyone at the club.";
  openModal(
    h(
      "div",
      { class: `report outcome ${o?.startsWith("won") ? "won" : "lost"}` },
      h("h2", {}, title),
      h("p", {}, sub),
      h("p", {}, `Final net worth: ${money(netWorth(w, "you"))} · Heat ${Math.round(w.heat)}`),
      h("div", { class: "row" }, h("button", { class: "btn primary", onclick: () => newGame() }, "New game"), h("button", { class: "btn", onclick: () => (closeModal(), renderAll()) }, "Look around")),
    ),
  );
}

function confirmNewGame(): void {
  openModal(
    h(
      "div",
      { class: "report" },
      h("h2", {}, "Start over?"),
      h("p", {}, "Your current game will be lost."),
      h("div", { class: "row" }, h("button", { class: "btn primary", onclick: () => newGame() }, "New game"), h("button", { class: "btn", onclick: () => (closeModal(), renderAll()) }, "Cancel")),
    ),
  );
}

function newGame(): void {
  closeModal();
  w = newWorld(Date.now() % 1_000_000);
  selected = null;
  banners = [];
  speed = 0;
  progress = 0;
  tab = "help";
  save();
  renderAll();
}

// ---------------------------------------------------------------- loop

function drainEvents(): void {
  const evs = w.events;
  w.events = [];
  let report = false;
  for (const e of evs) {
    if (e.kind === "report") report = true;
    else if (e.kind === "outcome") continue;
    else if (e.pause) banners.push(e);
    else showToast(e.text, true);
    if (e.pause) speed = 0;
  }
  if (w.outcome) outcomeModal();
  else if (report) quarterReport();
}

let lastT = performance.now();
function frame(t: number): void {
  const dt = Math.min(250, t - lastT);
  lastT = t;
  if (speed > 0 && !modal && !w.outcome) {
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

if (w.month === 0 && w.companies.you.ledger.length === 0) tab = "help";
renderAll();
map.resize();
drainEvents();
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
