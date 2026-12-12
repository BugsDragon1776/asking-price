import type { BillDef, BillId, Councillor } from "./types";

export const BILLS: Record<BillId, BillDef> = {
  noise: {
    id: "noise",
    title: "Brasswick Quiet Nights Ordinance",
    blurb: "Shops and bars close at 9 p.m. Residents sleep; Lark Street's tills go quiet.",
    effect: { housing: 14, retail: -16, office: 2, industry: -6 },
  },
  plaza: {
    id: "plaza",
    title: "Lark Street Pedestrian Plaza",
    blurb: "Close Lark Street to cars. Foot traffic up, deliveries and commuters furious.",
    effect: { housing: -4, retail: 14, office: -6, industry: 0 },
  },
  towers: {
    id: "towers",
    title: "Brasswick North Office Upzoning",
    blurb: "Let the towers creep south from Ledger Square. Neighbours lose their light.",
    effect: { housing: -8, retail: 2, office: 15, industry: -2 },
  },
};

export function councillors(): Councillor[] {
  const c = (
    id: string,
    name: string,
    ward: string,
    wants: string,
    lean: Record<BillId, number>,
    price: number,
    heat: number,
    buyable = true,
  ): Councillor => ({ id, name, ward, wants, lean, price, heat, buyable, lobbied: 0 });
  return [
    c("vane", "Prudence Vane-Whitlock", "Gilt Hill", "Heritage, quiet", { noise: 0.7, plaza: 0.45, towers: 0.1 }, 12000, 3),
    c("pell", "Garrison Pell", "Ledger Sq.", "Low taxes", { noise: 0.4, plaza: 0.42, towers: 0.62 }, 6000, 4),
    c("brack", "Wendell Brack", "Sump", "Reform. Can't be bought", { noise: 0.56, plaza: 0.48, towers: 0.35 }, 0, 0, false),
    c("rusk", '"Big" Dale Rusk', "Kilnworks", "Jobs, unions", { noise: 0.3, plaza: 0.55, towers: 0.6 }, 10000, 5),
    c("okafor", "Marisol Okafor-Finch", "Pinemoss", "Schools, safety", { noise: 0.74, plaza: 0.5, towers: 0.4 }, 9000, 1),
    c("lark", "Teddy Lark", "Brasswick", "Nightlife, himself", { noise: 0.05, plaza: 0.62, towers: 0.42 }, 4000, 6),
    c("halvorsen", "Dr. Ines Halvorsen", "Quill Heights", "Innovation, transit", { noise: 0.4, plaza: 0.56, towers: 0.7 }, 11000, 1),
  ];
}
