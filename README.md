# Asking Price

A satirical city economy sim. Buy land, rig the comps, lobby the council, squeeze your rivals.
The design overview is in [docs/Asking_Price_Game_Overview_v0.1.pdf](docs/Asking_Price_Game_Overview_v0.1.pdf).

This is the **vertical slice**: one district (Brasswick, 60 parcels), one rival (Barnaby Ashcombe III),
one goal: get the Ashcombe Building within five years.

## Play it on your phone

Every push to `main` runs the tests, builds the game and publishes it to GitHub Pages.

1. Open the Pages URL in Chrome on your phone (it's in the repo's **Settings → Pages**, and in each
   "Test and deploy" run).
2. Menu (⋮) → **Add to home screen** → **Install**.
3. That's it. Launch it from the icon. When you're online, it always loads the newest build, so
   updates take no taps at all. It also works offline and saves every month.

The build number is at the bottom of the **?** tab.

## Develop

```sh
npm install
npm run dev      # http://localhost:5173 (also on your LAN with --host, so your phone can open it)
npm test         # simulation tests: determinism, comps, rent rules, balance
npm run build    # production build in dist/
```

In dev builds, `__ap.advance(6)` in the browser console skips six months.

## Layout

| Path | What |
|---|---|
| `src/sim/` | The simulation. Pure TypeScript, no DOM, deterministic (seeded RNG in the save). |
| `src/sim/economy.ts` | Value, comps, rent, credit, company accounts |
| `src/sim/tick.ts` | The monthly close: leases, tenants, books, distress, rival AI, council votes |
| `src/sim/actions.ts` | Everything the player can do |
| `src/sim/world.ts` | The "Squeeze the Heir" scenario |
| `src/ui/` | Map canvas, panels, styles |
| `tests/` | Vitest suite; CI runs it before every deploy |
| `public/` | Web app manifest, offline service worker, icons |

The old 3DS RTS prototype lives in git history (commit `dfc7895`).
