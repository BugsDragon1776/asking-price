// Tiny DOM helpers: no framework, just enough to build panels quickly.

type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;

export function h(tag: string, attrs: Attrs = {}, ...children: (Child | Child[])[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (typeof v === "function") el.addEventListener(k.replace(/^on/, ""), v as EventListener);
    else if (k === "class") el.className = String(v);
    else if (k === "html") el.innerHTML = String(v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function money(n: number, signed = false): string {
  const sign = n < 0 ? "−" : signed ? "+" : "";
  const a = Math.abs(n);
  let s: string;
  if (a >= 1e6) s = `${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  else if (a >= 1e4) s = `${Math.round(a / 1e3)}k`;
  else if (a >= 1e3) s = `${(a / 1e3).toFixed(1)}k`;
  else s = `${Math.round(a)}`;
  return `${sign}$${s}`;
}

export function exact(n: number): string {
  return `${n < 0 ? "−" : ""}$${Math.round(Math.abs(n)).toLocaleString("en-US")}`;
}

export function pct(n: number, signed = true): string {
  const v = Math.round(n * 100);
  return `${v > 0 && signed ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}%`;
}
