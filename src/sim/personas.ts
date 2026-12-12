// Rival personalities. Story mode uses the six hand-made rivals; sandbox
// rolls new ones from the same archetypes.

import { next, pick, range, type RngState } from "./rng";
import type { Archetype, Background, Company, CompanyId, Persona } from "./types";

export const PERSONAS: Record<Archetype, Persona> = {
  heir: { archetype: "heir", thrift: 0.6, industrial: 0.1, aggression: 0.25, dirt: 0.15, pride: 0.45, cushion: 6, lifestyle: true, vulture: 0.1, lobbyist: 0.6, favourites: ["lawsuit", "sweetener", "rumour"] },
  disruptor: { archetype: "disruptor", thrift: 0.9, industrial: 0.5, aggression: 0.7, dirt: 0.45, pride: 0.1, cushion: 2, lifestyle: false, vulture: 0.2, lobbyist: 0.2, favourites: ["poach", "rumour", "smear"] },
  fixer: { archetype: "fixer", thrift: 0.5, industrial: 0.3, aggression: 0.55, dirt: 0.9, pride: 0.2, cushion: 4, lifestyle: false, vulture: 0.3, lobbyist: 0.9, favourites: ["inspector", "agitator", "sweetener", "lawsuit"] },
  ledger: { archetype: "ledger", thrift: 0.4, industrial: 0.6, aggression: 0.2, dirt: 0.1, pride: 0.25, cushion: 12, lifestyle: false, vulture: 0.95, lobbyist: 0.2, favourites: ["intel", "lawsuit"] },
  conglomerate: { archetype: "conglomerate", thrift: 0.25, industrial: 0.9, aggression: 0.35, dirt: 0.35, pride: 0.3, cushion: 8, lifestyle: false, vulture: 0.5, lobbyist: 0.7, favourites: ["rumour", "lawsuit", "intel"] },
  brand: { archetype: "brand", thrift: 0.5, industrial: 0.4, aggression: 0.5, dirt: 0.6, pride: 0.2, cushion: 5, lifestyle: false, vulture: 0.3, lobbyist: 0.4, favourites: ["poach", "smear", "agitator", "mould"] },
};

export const ARCHETYPE_LABEL: Record<Archetype, string> = {
  heir: "The Heir",
  disruptor: "The Disruptor",
  fixer: "The Fixer",
  ledger: "The Ledger",
  conglomerate: "The Conglomerate",
  brand: "The Brand",
};

const COLORS = ["#d64b5a", "#8e6bd6", "#e08a3a", "#4a8fe0", "#c45fb0", "#d6c14b", "#5fc4c4", "#a3763f", "#7fbf4f", "#e06b9a"];

export interface RivalSeed {
  id: CompanyId;
  name: string;
  short: string;
  boss: string;
  archetype: Archetype;
  blurb: string;
}

/** The six rivals from the design doc (story mode). */
export const STORY_RIVALS: RivalSeed[] = [
  { id: "ashcombe", name: "Ashcombe Estates", short: "Ashcombe", boss: "Barnaby Ashcombe III", archetype: "heir", blurb: "Old money. Huge prestige portfolio, little cash. Won't sell to new money unless forced." },
  { id: "zeller", name: "Zeller Spaces", short: "Zeller", boss: "Kip Zeller", archetype: "disruptor", blurb: "Startup founder burning investor cash. Undercuts everyone, panics easily." },
  { id: "marsh", name: "Marsh Consulting", short: "Marsh", boss: "Dolores Marsh", archetype: "fixer", blurb: "Ex-council aide who works the permit office. Always hot, always has dirt." },
  { id: "holloway", name: "Holloway Capital", short: "Holloway", boss: "Greta Holloway", archetype: "ledger", blurb: "Cautious value investor. Low debt. Buys only what others are forced to sell." },
  { id: "omnihold", name: "OmniHold", short: "OmniHold", boss: "The Board", archetype: "conglomerate", blurb: "Board-run giant. Huge, slow and press-shy." },
  { id: "harmony", name: "Harmony Living", short: "Harmony", boss: "Sunny Hale", archetype: "brand", blurb: "An 'ethical' developer brand. Ruthless underneath; its reputation is its business." },
];

const FIRST = ["Vivian", "Rex", "Otto", "Mabel", "Lionel", "Priya", "Dex", "Constance", "Hugo", "Bea", "Silas", "Marguerite", "Tobias", "June", "Ferris", "Odette", "Cyrus", "Nell"];
const LAST = ["Pembrook", "Vance", "Okonjo", "Strand", "Moreau", "Kettering", "Blythe", "Ashdown", "Quill", "Faraday", "Lusk", "Harrow", "Deverell", "Tamsin", "Corwin", "Bellweather"];
const FIRM: Record<Archetype, string[]> = {
  heir: ["Estates", "& Sons", "Family Trust", "Holdings"],
  disruptor: ["Spaces", "Labs", "Stack", "Collective"],
  fixer: ["Consulting", "Associates", "Strategies"],
  ledger: ["Capital", "Partners", "Value Fund"],
  conglomerate: ["Group", "Industries", "International"],
  brand: ["Living", "Commons", "Homes"],
};

function jitter(r: RngState, p: Persona): Persona {
  const j = (v: number) => Math.min(1, Math.max(0, v + range(r, -0.15, 0.15)));
  return { ...p, aggression: j(p.aggression), dirt: j(p.dirt), vulture: j(p.vulture), lobbyist: j(p.lobbyist), favourites: [...p.favourites] };
}

export function procgenRivals(r: RngState, n: number): RivalSeed[] {
  const out: RivalSeed[] = [];
  const used = new Set<string>();
  const types = Object.keys(PERSONAS) as Archetype[];
  for (let i = 0; i < n; i++) {
    let first = pick(r, FIRST);
    for (let k = 0; k < 20 && used.has(first); k++) first = pick(r, FIRST);
    let last = pick(r, LAST);
    for (let k = 0; k < 20 && used.has(last); k++) last = pick(r, LAST);
    used.add(first);
    used.add(last);
    const archetype = types[i < types.length ? (i + Math.floor(next(r) * types.length)) % types.length : Math.floor(next(r) * types.length)]!;
    const firm = pick(r, FIRM[archetype]);
    out.push({
      id: `r${i + 1}`,
      name: `${last} ${firm}`,
      short: last,
      boss: `${first} ${last}`,
      archetype,
      blurb: STORY_RIVALS.find((s) => s.archetype === archetype)!.blurb,
    });
  }
  return out;
}

export function makeCompany(seed: RivalSeed, index: number, cash: number, r: RngState | null): Company {
  const base = PERSONAS[seed.archetype];
  return {
    id: seed.id,
    name: seed.name,
    short: seed.short,
    boss: seed.boss,
    title: ARCHETYPE_LABEL[seed.archetype],
    blurb: seed.blurb,
    color: COLORS[index % COLORS.length]!,
    ai: r ? jitter(r, base) : { ...base, favourites: [...base.favourites] },
    cash,
    debt: 0,
    status: "healthy",
    missed: 0,
    allowance: 0,
    wages: 0,
    pendingOther: 0,
    ledger: [],
    heat: 0,
    evidence: [],
    approval: 60,
    lawyers: false,
    pr: false,
    rateBump: 0,
    rateBumpUntil: 0,
    grudges: {},
    intel: {},
    inventory: {},
    depot: null,
  };
}

export const BACKGROUNDS: Record<Background, { name: string; blurb: string; cash: number; perks: string }> = {
  newcomer: { name: "The Newcomer", blurb: "Nobody knows your name. Yet.", cash: 600000, perks: "$600k, one rental flat. No baggage." },
  heir: { name: "The Black Sheep", blurb: "Disinherited, but you kept the good contacts.", cash: 350000, perks: "$350k, three inherited parcels, cheaper lobbying." },
  excop: { name: "The Ex-Cop", blurb: "Twenty years on the force. You know where the bodies are filed.", cash: 450000, perks: "$450k. Heat fades twice as fast; intel and inspectors cost less." },
  techbro: { name: "The Founder", blurb: "Your last app sold for a fortune. Investors expect a sequel.", cash: 1000000, perks: "$1M, but $400k of it is debt, and rumours hit you twice as hard." },
};

export function makePlayer(bg: Background): Company {
  return {
    id: "you",
    name: "You",
    short: "You",
    boss: "You",
    title: BACKGROUNDS[bg].name,
    blurb: BACKGROUNDS[bg].blurb,
    color: "#2bb39a",
    ai: null,
    cash: BACKGROUNDS[bg].cash,
    debt: bg === "techbro" ? 400000 : 0,
    status: "healthy",
    missed: 0,
    allowance: 0,
    wages: 0,
    pendingOther: 0,
    ledger: [],
    heat: 0,
    evidence: [],
    approval: 55,
    lawyers: false,
    pr: false,
    rateBump: 0,
    rateBumpUntil: 0,
    grudges: {},
    intel: {},
    background: bg,
    inventory: {},
    depot: null,
  };
}
