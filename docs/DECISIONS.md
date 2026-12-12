# Design decisions (from the owner's questionnaire, Dec 11 2026)

These override the v0.1 PDF where they differ.

## Big picture
- **Deep and numbers-heavy.** Sessions of 20–30 minutes. Dry satire.
- **Main mode is an open sandbox**, with story scenarios alongside it. Story mode has 6 hand-made rivals; sandbox has **1–10 procedurally generated rivals**.
- **You pick a background** with perks (heir, ex-cop, tech bro and so on).

## Economy
- **You can demolish and build.** Running your own businesses comes later.
- **Named tenants with stories and problems.** Example: a drug lab in one of your flats. You choose to pay $50k to renovate (and lose standing), pay the resident to leave, or leave an anonymous tip (they trash the place).
- Real-time with pause. Rival numbers are **fuzzy unless you pay for intel**. Booms, busts and rate shocks are in.
- **Full supply chains** with dynamic prices, in the spirit of Bannerlord-style trading: prices react to what you do. Buying out a vendor's stock raises their price because they know you're desperate. Buying out the local linen supplier sends clothing prices up, so poor districts go out less in winter. Deep, dynamic chains.

## Sleaze
- **Everything short of violence:** blackmail, fake scandals, slipping mouldy food into a rival's grocery store, paying people to film smear videos.
- **The AI can do everything the player can.** Every AI owner has their own personality.
- If you're caught: **fines and frozen assets** (no jail game-over).
- A clean path is a real alternative, but rivals slow honest growth, so you mostly play dirty **unless you hire lawyers and PR people**.
- Rivals use the dirty tricks on you at full force.

## Rivals and politics
- Keep the 6 rivals from the PDF for story mode. **Deals with rivals:** joint ventures and betrayals.
- No multiplayer.
- **Back candidates in council elections**, but no running for office. Quarterly front page you can plant stories in.

## City
- Districts next, in order: Ledger Square → The Sump → Gilt Hill → the rest.
- Fixed Lienhaven for now, procedurally generated cities later.

## Look and feel
- **One-handed portrait first**, landscape later.
- **A bigger map you can zoom**, in modern pixel art.
- **Full soundtrack** using royalty-free sounds and music only. **No AI-generated audio.**
- Guided first scenario as the tutorial.
- **Several save slots**, so a sandbox and a story run can exist at the same time.

## Build priority
Dirty tricks → rivals → districts → building → art and polish → balance.

## December 2026 sprint: industry, markets, ownership, ambience

**Asked for:** deeper supply chains, a market page with green and red prices, clearer ownership, cars on the streets, dirty tricks that can't flatten every rival, zoned conversions (industrial unit → paper mill), deliveries, a graph behind every number, and real staffing levels with strikes you can trigger on purpose.

- **Everything shown on screen can be tapped.** Numbers open a stat sheet: a 36-month graph with a tap crosshair, the change over 12 months, and how the figure is built up. Rivals' figures stay locked until you buy intel. *Why:* the user asked to "tap any value and see a graph". It also follows Dustline's habit of putting tap-for-detail first.
- **Colour has one meaning.** Green means good for you and red means bad. A price is green when it's below that house's normal level when buying, or above it when selling. Hauling is left out of the colour so that selling isn't always red.
- **Dirty tricks are capped, not removed.** Dirty tricks are blocked once your heat is 80 or more. A victim is protected from further tricks for 8 months. Each repeat in a year costs 60% more and draws 30% more heat. Lawyered victims get half of the cases thrown out. AI rivals take a bridge loan before they default. *Why:* spamming tricks could bankrupt all three rivals within a year. Dirty play should stay the main path, but it has to be paced.
- **Zoning is fixed per parcel** (residential, commercial, industrial). Conversions stay inside the zone. Rezoning through the council is a possible future feature. A new row of industrial units was added along the edge of the city.
- **You run businesses yourself, with real staff.** The recommended crew is based on floor area. Short-staffing raises output per worker for 2–3 months. After that morale falls through grumbling, a union meeting and a strike vote. A strike lasts 2–4 months, spreads to workplaces in the same trade where morale is low (rivals' included), and hits the supply houses that sell that good. *The gambit:* run a works short-staffed, sell it before the vote, then buy into a rival town's version of the trade.
- **Made goods follow their inputs.** Paper, clothing, bread and furniture are priced from the cost of what they're made from. Cornering linen pushes clothing above +15%, and every boutique feels it.
- **Standing deliveries.** "Buy/sell N every month" at a supply house. A delivery skips a month if the price moves 25% against you. Vans and trucks drive each route on the map.
- **Ambience.** Cars, vans, buses and pedestrians drive and walk on the roads. A strike puts a picket line with a brazier outside the factory. Scaffolding goes up during conversions, and a teal flag marks each roof you own. A "★ Mine" map view fades out everything that isn't yours.
- **Saves reset** (save version 4), because the save format changed.

## December 2026 QA and deepening sprint

- **Rivals and locals run factories.** Before this, only the player ran a works, so a strike had nothing to spread to. Story mode now has Ashcombe Mills, the heir's family garment mill, run stingily with a shaky crew. That makes the hero moment possible: your strike spreads to his mill.
- **Persona traits `thrift` and `industrial`.** Stingy bosses run small crews on low pay. Industrial bosses open factories.
- **Trade credit for the AI.** Rivals' works buy supplies on account. Before this, a rival short on cash couldn't buy inputs, its output went to zero while wages kept running, and it defaulted. A cornered input still throttles their output.
- **Output level and sell floor for your factories.** Full output flooded the market, so the recommended crew was the wrong choice. Now you choose how much to make and the lowest price you'll sell at.
- **Union organiser trick.** It lets the player, and dirty rivals, aim at a crew directly.
- **Rezoning goes through the planning committee:** a fee, odds and an optional envelope. Zones were fixed; now changing one is a political cost rather than a free action.
- **Fuzz testing:** a chaos bot plays 18 full games pressing random buttons. Every number must stay finite, stock can't go negative, works have to sit in the right zone, and saves must round-trip exactly. It found a works left running with no operator after an inspector evicted a local works.
