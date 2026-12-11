import type { GameEvent, News, World } from "./types";

export function say(w: World, paper: string, text: string, tone: News["tone"] = "info"): void {
  w.news.push({ month: w.month, paper, text, tone });
  if (w.news.length > 60) w.news.splice(0, w.news.length - 60);
}

export function emit(w: World, kind: GameEvent["kind"], text: string, pause: boolean, parcel?: number): void {
  w.events.push({ month: w.month, kind, text, pause, ...(parcel !== undefined ? { parcel } : {}) });
}
