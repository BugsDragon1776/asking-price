// Named tenants with personalities, and the trouble they bring.
// The player gets a choice; AI landlords decide by personality.

import { clamp, marketRent, spend } from "./economy";
import { emit, say } from "./news";
import { chance, next, pick } from "./rng";
import { LOCALS, YOU, type Decision, type Parcel, type TenantTrait, type World } from "./types";

const TRAITS: TenantTrait[] = ["model", "model", "model", "late", "party", "shady", "artsy", "family"];

export const TRAIT_LABEL: Record<TenantTrait, string> = {
  model: "Model tenant",
  late: "Often late",
  party: "Throws parties",
  shady: "Keeps odd hours",
  artsy: "Artist",
  family: "Young family",
};

const PEOPLE = ["the Okafors", "Dmitri", "Rosa & Lee", "Big Tony", "the Pembertons", "Marguerite", "Jules", "the Nguyens", "Ferris", "Aunt Bev", "Kofi", "Stellan", "Ines", "the Duffys", "Yusuf", "Wren"];

export function rollTrait(w: World): TenantTrait {
  return pick(w.rng, TRAITS);
}

export function personName(w: World): string {
  return pick(w.rng, PEOPLE);
}

interface Incident {
  kind: string;
  traits: TenantTrait[];
  uses: Parcel["use"][];
  chance: number;
  make: (w: World, p: Parcel) => Omit<Decision, "id" | "month" | "parcel" | "kind">;
}

const INCIDENTS: Incident[] = [
  {
    kind: "lab",
    traits: ["shady"],
    uses: ["housing"],
    chance: 0.025,
    make: (_w, p) => ({
      title: `Chemical smell at ${p.code}`,
      text: `Neighbours report a "chemistry hobby" in ${p.tenant!.name}'s flat. The windows are covered in foil.`,
      options: [
        { label: "Renovate and evict ($50k)", detail: "Clean and legal. Costs $50k and the eviction makes the papers: approval -6." },
        { label: "Pay them to leave quietly ($15k)", detail: "They take the money and go. Nobody needs to know." },
        { label: "Anonymous tip to the police", detail: "Free. The raid empties the flat, but they trash it on the way out: boarded up 3 months, value -10%." },
      ],
      fallback: 2,
    }),
  },
  {
    kind: "late",
    traits: ["late", "artsy"],
    uses: ["housing", "retail", "office"],
    chance: 0.03,
    make: (_w, p) => ({
      title: `${p.tenant!.name} can't pay rent`,
      text: `${p.tenant!.name} at ${p.code} is two months behind and asking for time.`,
      options: [
        { label: "Evict", detail: "Unit goes vacant. Approval -3." },
        { label: "Payment plan", detail: "Half rent for 3 months. They stay." },
        { label: "Forgive it", detail: "Lose a month's rent. Approval +3, and they'll remember." },
      ],
      fallback: 0,
    }),
  },
  {
    kind: "party",
    traits: ["party"],
    uses: ["housing"],
    chance: 0.035,
    make: (_w, p) => ({
      title: `Noise complaints at ${p.code}`,
      text: `${p.tenant!.name}'s parties have the whole block awake. Neighbouring tenants are threatening to leave.`,
      options: [
        { label: "Soundproof the unit ($8k)", detail: "Problem solved. Everyone stays." },
        { label: "Evict them", detail: "Unit goes vacant. Approval -2." },
        { label: "Ignore it", detail: "Free. Neighbouring values dip 3% while it goes on." },
      ],
      fallback: 2,
    }),
  },
  {
    kind: "viral",
    traits: ["artsy", "model"],
    uses: ["retail"],
    chance: 0.012,
    make: (_w, p) => ({
      title: `${p.tenant!.name} goes viral`,
      text: `A video of ${p.tenant!.name} at ${p.code} hit two million views. There's a queue round the block.`,
      options: [
        { label: "Raise their rent 15% now", detail: "Strike while it's hot. They might resent it and leave at renewal." },
        { label: "Leave it", detail: "Let them grow. Busier street, better comps nearby." },
      ],
      fallback: 1,
    }),
  },
];

/** Roll new incidents on company-owned parcels. */
export function tenantTick(w: World): void {
  for (const p of w.parcels) {
    const t = p.tenant;
    if (!t || t.op !== LOCALS || p.owner === LOCALS || !t.trait) continue;
    if (w.decisions.some((d) => d.parcel === p.id)) continue;
    for (const inc of INCIDENTS) {
      if (!inc.traits.includes(t.trait) || !inc.uses.includes(p.use) || !chance(w.rng, inc.chance)) continue;
      const d: Decision = { id: w.nextId++, month: w.month, parcel: p.id, kind: inc.kind, ...inc.make(w, p) };
      if (p.owner === YOU) {
        w.decisions.push(d);
        emit(w, "decision", d.title, true, p.id);
      } else {
        // AI landlords choose by temperament: dirty ones take the cheap, nasty option.
        const ai = w.companies[p.owner]!.ai!;
        const cash = w.companies[p.owner]!.cash;
        const lab = ai.dirt > 0.5 || cash < 25000 ? 2 : cash > 120000 && ai.archetype !== "brand" ? 0 : 1;
        const choice = inc.kind === "lab" ? lab : inc.kind === "viral" ? 0 : inc.kind === "party" ? 2 : next(w.rng) < 0.5 ? 0 : 1;
        resolve(w, d, choice);
      }
      break;
    }
  }
  // Ignored decisions resolve themselves after 2 months.
  for (const d of [...w.decisions]) if (w.month - d.month >= 2) resolve(w, d, d.fallback);
}

export function resolve(w: World, d: Decision, choice: number): string {
  w.decisions = w.decisions.filter((x) => x.id !== d.id);
  const p = w.parcels[d.parcel]!;
  const owner = w.companies[p.owner];
  if (!owner || !p.tenant) return "The tenant is gone already.";
  const name = p.tenant.name;
  const evict = () => {
    p.tenant = null;
    p.vacantFor = 0;
  };
  let msg = "";
  switch (`${d.kind}:${choice}`) {
    case "lab:0":
      spend(owner, 50000);
      owner.approval = clamp(owner.approval - 6, 0, 100);
      evict();
      msg = `Renovated ${p.code}. ${name} is gone.`;
      if (p.owner !== YOU) say(w, "Gutter Press", `${owner.short} evicts 'chemistry enthusiast' from ${p.code}`, "info");
      break;
    case "lab:1":
      spend(owner, 15000);
      evict();
      msg = `${name} took the money and left.`;
      break;
    case "lab:2":
      evict();
      p.boardedUntil = w.month + 3;
      p.comp = clamp(p.comp - 0.1, -0.4, 0.6);
      msg = `Police raided ${p.code}. The flat is trashed: boarded up for 3 months.`;
      say(w, "The Lienhaven Ledger", `POLICE RAID FLAT AT ${p.code}; LANDLORD 'SHOCKED'`, "info");
      break;
    case "late:0":
      owner.approval = clamp(owner.approval - 3, 0, 100);
      evict();
      msg = `Evicted ${name}.`;
      break;
    case "late:1":
      p.tenant.halfUntil = w.month + 3;
      msg = `${name} is on half rent for 3 months.`;
      break;
    case "late:2":
      spend(owner, p.rent);
      owner.approval = clamp(owner.approval + 3, 0, 100);
      p.tenant.trait = "model";
      msg = `You forgave ${name}'s arrears. They're grateful.`;
      break;
    case "party:0":
      spend(owner, 8000);
      p.tenant.trait = "model";
      msg = `${p.code} is soundproofed.`;
      break;
    case "party:1":
      owner.approval = clamp(owner.approval - 2, 0, 100);
      evict();
      msg = `Evicted ${name}.`;
      break;
    case "party:2":
      for (const q of w.parcels) if (q !== p && Math.abs(q.x - p.x) <= 1 && Math.abs(q.y - p.y) <= 1) q.comp = clamp(q.comp - 0.03, -0.4, 0.6);
      msg = "You ignored it. The neighbours are not happy.";
      break;
    case "viral:0":
      p.rent = Math.min(p.rent * 1.15, marketRent(w, p) * 1.3);
      if (chance(w.rng, 0.4)) p.tenant.trait = "late";
      msg = `${name}'s rent is up 15%.`;
      break;
    case "viral:1":
      p.tenant.scale *= 1.2;
      for (const q of w.parcels) if (Math.abs(q.x - p.x) <= 1 && Math.abs(q.y - p.y) <= 1) q.comp = clamp(q.comp + 0.04, -0.4, 0.6);
      msg = `${name} is booming. The block is getting busier.`;
      break;
  }
  return msg;
}
