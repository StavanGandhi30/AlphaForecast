# AlphaForecast

A high-fidelity prototype of an AI-powered predictive supply chain management platform, built for
Meridian Devices — a fictional ~$800M electronics manufacturer. Every control is wired to a real,
hand-rolled Node.js backend and a deterministic simulation engine; there is no mocked-up UI state.

## Setup

```bash
npm install     # installs tailwindcss, chart.js, and self-hosted fonts
npm run build   # compiles Tailwind CSS + copies chart.js and font assets into public/
npm start        # serves the app at http://localhost:3000
```

For active development, use `npm run dev` (runs the server with `--watch` alongside Tailwind's
`--watch` compiler). Run `npm test` to run the engine's unit tests (`node:test`).

If you see a warning on boot that `public/css/styles.css` is missing, run `npm run build` first —
the pages reference the compiled CSS and vendor bundle, so the build step is required before `npm start`.

## Project structure

- `server.js` / `lib/` — hand-rolled HTTP server, router, static file server, and JSON body parser
  (no Express/Fastify/Koa).
- `engine/` — pure, deterministic simulation functions: `propagate.js` (blast-radius BFS across the
  supply graph), `whatif.js` (shock cost modeling), `mitigations.js` (mitigation generation, grounded
  in the graph — e.g. a reroute is only offered if an alternate lane actually exists).
- `data/seed.json` — the seeded world for Meridian Devices (12 nodes, 12 lanes, 12 SKUs, 20 purchase
  orders, 30 external events). Nodes carry real lat/lon; `scripts/generate-seed.js` projects them
  into map coordinates via `scripts/lib/project.js`. Never mutated; `data/state.json` (gitignored)
  holds the live session state and is restored from seed on first boot or via **Reset demo data**.
- `public/js/worldmap-data.js` — a static SVG path of real coastlines (Natural Earth land data via
  the `world-atlas` package), generated once by `scripts/generate-worldmap.js` using the same
  projection as the seed nodes so everything lines up on the Digital Twin map. Like `seed.json`,
  it's committed as a generated static asset — `world-atlas`/`topojson-client` are dev-only and
  never shipped to the browser.
- `public/` — plain HTML + vanilla JS front end, one JS file per page plus shared `api.js` (fetch
  wrappers) and `ui.js` (top bar, toasts, formatting helpers).

## Demo script (~90 seconds)

1. **Idle twin** — Land on the Digital Twin page. Point out the live signal feed ticking in the
   left sidebar and the network health bar.
2. **Inject a disruption** — Press `1` (or select "Rotterdam Port Strike" and click **Inject
   disruption**). Watch the port pulse critical red, the Hamburg DC lane recolor, and the impact
   panel slide in with animated revenue-at-risk and orders-delayed counters.
3. **Review the blast radius** — Scroll the impact panel: top impacted SKUs, then ranked
   mitigations (reroute, safety stock, air freight, backup supplier) — each priced with cost,
   averted amount, confidence, and lead time.
4. **Apply the reroute** — Click **Apply** on the reroute mitigation. The lane turns green, the
   disrupted node returns to operational, and the Costs Averted KPI ticks upward with a toast
   confirmation.
5. **Show costs averted in Reports** — Navigate to Reports. The "Costs Averted Over Time" chart now
   has a real data point from the mitigation you just applied, and the audit log shows the entry.

Press `0` at any time on the Digital Twin page to reset the demo back to the seeded state.

## Keyboard shortcuts (Digital Twin page)

- `1` — inject the Rotterdam Port Strike scenario
- `0` — reset demo data

## API surface

See `server.js` for the full hand-rolled route table: `/api/state`, `/api/events`, `/api/disrupt`,
`/api/mitigate`, `/api/whatif`, `/api/scenarios`, `/api/alerts/:id/ack`, `/api/alerts/:id/resolve`,
`/api/reset`, `/api/report/export`, `/api/settings`.
