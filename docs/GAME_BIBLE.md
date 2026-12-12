# Asking Price: Game Bible

This is the living design doc. If code and this document disagree, update this document first, then the code. The decisions and the reasons behind them are logged in [DECISIONS.md](DECISIONS.md).

## Vision

**Pitch.** You're a property shark in Lienhaven, a satirical city. Buy the block, squeeze the tenants, corner the linen, starve a rival's shops and sell the factory the week before the strike.

**The feeling:** smug, scheming, plausible.

**Pillars**
1. **Every number is a lever.** Prices, rents, morale and heat all react to what you do. You can tap any number to see why it is what it is.
2. **Dirty is the fast path, not the free one.** Every trick costs money, heat and time. You pace your crimes.
3. **One-handed on a phone.** Portrait, thumb-reachable controls, readable at a glance. Real-time with pause.

**Anti-pillars**
- **No violence.** The worst you do is blackmail, mould and smear videos.
- **Not a build-mode game.** You convert what's already there and never place roads or zones by hand.
- **No grind screens.** If a choice would be a spreadsheet, show it as a coloured number you can tap.
- **No AI-generated art or audio.** Sprites are hand-coded procedurally, and sounds come from royalty-free libraries.

**Hero moment.** You quietly run your garment works short-staffed and sell it to a rival at full price. Two months later the strike vote hits, spreads to their other works, and clothing prices jump. You already hold the linen.

## Core loop

| Timescale | What you do |
|---|---|
| 30 s | Tap a parcel or price, read the coloured number and decide. Buy, list, lobby, or play a trick. |
| 5 min (≈ a year) | Build a position: a cluster of land, a factory with its supplies, a cornered good. Watch morale and heat. |
| Session (story: 60 months) | Squeeze the heir out of the Ashcombe Building, or set your own goal in sandbox mode. Booms and busts come through. |

## Systems

### Land and value
Value = land × town demand × desirability for its use × recent comps nearby + fit-out. A sale above value is a *comp* that pushes up the neighbours' values, and landlords then raise rents.

### Zones
| Zone | Plain use | Businesses you can run |
|---|---|---|
| Residential | Flats | — |
| Commercial | Shops, offices | Café, bakeshop, boutique, grocer, diner, furniture shop |
| Industrial | Workshop units | Paper mill, garment works, bakery plant, furniture works |

### Supply chain
Raw goods (produce, flour, coffee, linen, fuel, timber, steel) → made goods (paper, clothing, bread, furniture) → shops and offices. Building materials (bricks, concrete, glass, steel, timber) are used for conversions.

The price at each supply house is `base × house × clamp((target / stock)^0.55, 0.55, 3.2) × price level`. You pay the ask (×1.06) and sell at the bid (×0.86). Buying a house out raises its price because it knows you're desperate. The supply of made goods shrinks as its inputs get dearer, roughly cost^−0.8.

### Factories (data: `src/sim/industry.ts`)

| Works | Makes | Recipe (per unit) | Min sq ft | Crew per 1k sq ft | Fit-out |
|---|---|---|---|---|---|
| Paper mill | Paper (carton) | timber 0.15, fuel 0.05 | 12,000 | 0.22 | $55k + steel, bricks, concrete · 3 mo |
| Garment works | Clothing (box) | linen 1.2, fuel 0.02 | 9,000 | 0.30 | $40k + timber, glass, steel · 2 mo |
| Bakery plant | Bread (tray) | flour 0.5, fuel 0.05 | 9,000 | 0.25 | $45k + bricks, steel, concrete · 2 mo |
| Furniture works | Furniture (piece) | timber 0.7, steel 0.05, linen 0.25 | 15,000 | 0.25 | $50k + timber, steel, concrete · 3 mo |

At full crew on the largest unit, a works makes roughly +$1–7k a month. That's tuned to sit beside rent, not to replace it.

### Staff, morale, strikes
- Morale drifts toward `62 + (pay − 1)×70 − overwork×95 − trade unrest×0.25`.
- Below 50 the crew grumbles, below 40 it holds a meeting, and below 30 it votes. A vote passes 45% of the time each month.
- A strike lasts 2–4 months. Wages are still paid at 45% and nothing is made. It spreads through the same trade to any works with morale under 52 (55% chance each) and knocks back stock at the supply houses that sell that good.
- You can settle a strike for 0.6× a month's wages, or pay a bonus of 0.25× to raise morale.

### Dirty tricks
| Rule | Value |
|---|---|
| Heat ceiling for tier 2+ tricks | 80 |
| Protection after a victim is hit | 8 months |
| Repeat in 12 months | cost ×(1+0.6n), heat ×(1+0.3n) |
| Lawyered victim | 50% chance the case is thrown out |

## Art and audio
- **Art:** isometric pixel art on 64×32 tiles, generated in code (`tools/sprites-iso/`). The sky is ink-dark and each owner's colour is swapped onto their roofs. **Teal `#2bb39a` is always you**, brass is the UI accent, and green/red are reserved for good/bad.
- **Ambience:** cars, vans, trucks, a bus and walkers on the streets. Smoke rises from chimneys, and steam from bakeries. A strike shows pickets and a brazier, a conversion shows scaffolding, and your roofs carry a teal pennant.
- **Type:** the UI uses a serif for headings and a condensed sans for numbers.
- **Audio:** royalty-free libraries only (to do).

## Tech
Vite + TypeScript with a vanilla DOM `h()` helper. The sim is deterministic: seeded mulberry32 and an FNV-1a state hash in tests. The sim (`src/sim`) never imports the UI. The renderer bakes the ground and builds a depth-sorted display list, with moving agents merged in. Saves live in localStorage with a version number, now v4. Add `?debug` to the URL to get `window.game` with `w`, `step(n)`, `select(id)` and `focus(id)`.

## Backlog
1. Rezoning through the council, as a lobbying target.
2. AI rivals running factories and trading goods. The hooks are already in `worksTick`.
3. Sound pass: royalty-free ambience, a ledger tick and a picket chant.
4. Districts: The Sump and Gilt Hill.
5. Joint ventures and betrayals with rivals.
6. Landscape layout.

## Open questions
- Should strikes ever spread to rivals' towns, rather than only to works in Lienhaven?
- Should owning several factories trigger a "monopoly" news cycle and extra heat?
EOF
