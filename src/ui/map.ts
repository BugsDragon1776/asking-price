// Canvas map of Brasswick. Tap a parcel to select it.

import { B, rentBurden, type Parcel, type World } from "../sim";
import { MAIN_COLS } from "../sim/world";

export type Overlay = "owner" | "comps" | "squeeze";

const C = {
  bg: "#10141c",
  street: "#1b2130",
  you: "#2bb39a",
  ash: "#d64b5a",
  locals: { housing: "#3a4256", retail: "#45405a", office: "#3b4d5c" },
  gold: "#e3b341",
  text: "#e8ebf2",
  dim: "#8b93a7",
};

const ICON: Record<Parcel["use"], string> = { housing: "⌂", retail: "◈", office: "▤" };

export interface MapView {
  draw(w: World, selected: number | null, overlay: Overlay): void;
  resize(): void;
}

const STREET_GAP = 12;
const TOP_LABEL = 30;

export function createMap(canvas: HTMLCanvasElement, onPick: (id: number) => void, getWorld: () => World): MapView {
  const ctx = canvas.getContext("2d")!;
  let cw = 0;
  let ch = 0;
  let pad = 4;
  let last: [number | null, Overlay] = [null, "owner"];

  const cellX = (x: number) => pad + x * cw + (x >= MAIN_COLS[1]! ? STREET_GAP : 0);
  const cellY = (y: number) => TOP_LABEL + y * ch;

  function resize(): void {
    const w = getWorld();
    const r = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pad = 4;
    cw = (r.width - pad * 2 - STREET_GAP) / w.w;
    ch = (r.height - TOP_LABEL - 4) / w.h;
    draw(w, last[0], last[1]);
  }

  function fillFor(w: World, p: Parcel, overlay: Overlay): string {
    if (overlay === "comps") {
      const c = p.comp;
      if (Math.abs(c) < 0.01) return "#2a3040";
      const t = Math.min(1, Math.abs(c) / 0.3);
      return c > 0 ? `rgba(227,179,65,${0.25 + 0.75 * t})` : `rgba(90,140,230,${0.25 + 0.75 * t})`;
    }
    if (overlay === "squeeze") {
      if (!p.tenant) return "#1d2230";
      const b = rentBurden(w, p) / B.afford[p.use];
      if (b < 0.7) return "#2f4a3e";
      if (b < 0.85) return "#6b6a2e";
      if (b < 1) return "#8a5a26";
      return "#9a2f38";
    }
    if (p.owner === "you") return C.you;
    if (p.owner === "ashcombe") return C.ash;
    return C.locals[p.use];
  }

  function roundRect(x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw(w: World, selected: number | null, overlay: Overlay): void {
    last = [selected, overlay];
    const r = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, r.width, r.height);

    // Lark Street and the Ledger Square edge.
    const sx = cellX(MAIN_COLS[1]!) - STREET_GAP;
    ctx.fillStyle = C.street;
    ctx.fillRect(sx + 1, TOP_LABEL, STREET_GAP - 2, r.height);
    ctx.save();
    ctx.translate(sx + STREET_GAP / 2 + 3.5, r.height - 8);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = C.dim;
    ctx.font = "600 9px system-ui, sans-serif";
    ctx.fillText("LARK ST", 0, 0);
    ctx.restore();
    ctx.fillStyle = C.dim;
    ctx.font = "600 10px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("▲ LEDGER SQUARE", pad + 2, TOP_LABEL / 2);
    ctx.textAlign = "right";
    

    const g = 2;
    for (const p of w.parcels) {
      const x = cellX(p.x) + g;
      const y = cellY(p.y) + g;
      const pw = cw - g * 2;
      const ph = ch - g * 2;
      roundRect(x, y, pw, ph, 5);
      ctx.fillStyle = fillFor(w, p, overlay);
      ctx.fill();

      // Ashcombe-run shops get a red border wherever they sit.
      if (p.tenant?.op === "ashcombe") {
        ctx.lineWidth = 2;
        ctx.strokeStyle = C.ash;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (!p.tenant) {
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fill();
      }

      const big = Math.min(pw, ph);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = overlay === "owner" && p.owner !== "locals" ? "#0b0e14" : C.text;
      ctx.font = `600 ${Math.max(9, Math.round(big * 0.2))}px system-ui, sans-serif`;
      ctx.globalAlpha = 0.85;
      ctx.fillText(p.code, x + 4, y + 3);
      ctx.globalAlpha = 1;
      ctx.textAlign = "right";
      ctx.font = `${Math.max(10, Math.round(big * 0.26))}px system-ui, sans-serif`;
      ctx.fillText(p.prime ? "★" : ICON[p.use], x + pw - 4, y + 2);

      if (p.tenant?.op === "ashcombe") {
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillStyle = overlay === "owner" ? "#ffd3d8" : C.ash;
        ctx.font = `700 ${Math.max(8, Math.round(big * 0.18))}px system-ui, sans-serif`;
        ctx.fillText("A·SHOP", x + 4, y + ph - 3);
      }
      if (p.ask !== null) {
        const tag = p.owner === "you" ? "LISTED" : "$" + Math.round(p.ask / 1000) + "k";
        ctx.font = `700 ${Math.max(9, Math.round(big * 0.2))}px system-ui, sans-serif`;
        const tw = ctx.measureText(tag).width + 8;
        const th = Math.max(13, Math.round(big * 0.26));
        ctx.fillStyle = C.gold;
        roundRect(x + pw - tw - 3, y + ph - th - 3, tw, th, 3);
        ctx.fill();
        ctx.fillStyle = "#1a1405";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(tag, x + pw - tw / 2 - 3, y + ph - th / 2 - 3);
      }
      if (p.frozenUntil > w.month) {
        ctx.fillStyle = "rgba(120,160,255,0.85)";
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.font = `${Math.max(10, Math.round(big * 0.24))}px system-ui, sans-serif`;
        ctx.fillText("⚖", x + 3, y + ph - 2);
      }
      if (w.offers.some((o) => o.parcel === p.id)) {
        ctx.fillStyle = C.you;
        ctx.beginPath();
        ctx.arc(x + pw - 6, y + ph / 2, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (p.id === selected) {
        roundRect(x - 1, y - 1, pw + 2, ph + 2, 6);
        ctx.lineWidth = 3;
        ctx.strokeStyle = C.gold;
        ctx.stroke();
      }
    }
  }

  canvas.addEventListener("click", (e) => {
    const w = getWorld();
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const y = Math.floor((py - TOP_LABEL) / ch);
    for (let x = 0; x < w.w; x++) {
      const x0 = cellX(x);
      if (px >= x0 && px < x0 + cw && y >= 0 && y < w.h) {
        onPick(y * w.w + x);
        return;
      }
    }
  });

  return { draw, resize };
}
