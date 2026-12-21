# MARKETMIND: The Intelligence Exchange

An honest, AI-native research workspace for Indian equities (NSE). Built with React 19, TypeScript, Vite, Tailwind v4, TradingView Lightweight Charts v5, Express, and server-side Gemini (`@google/genai` Interactions API). It replaces hype-driven stock predictions with realized-volatility ranges, walk-forward backtests with transaction costs, Google Search-grounded move explanations, an immutable prediction ledger, and portfolio variance X-Ray diagnostics.

## Screenshots

- *Overview Command Center & Data Source Badge*: `docs/screenshots/overview.png` (placeholder)
- *Stock Detail & Gemini "Why did this move?" Drawer*: `docs/screenshots/stock-explain.png` (placeholder)
- *Model Arena (Walk-Forward Quant Rules vs Buy & Hold)*: `docs/screenshots/model-arena.png` (placeholder)
- *Prediction Ledger & Calibration*: `docs/screenshots/ledger.png` (placeholder)
- *Portfolio X-Ray & CSV Import*: `docs/screenshots/portfolio-xray.png` (placeholder)

## Architecture

```mermaid
flowchart LR
  UI["React 19 + Vite UI<br/>(13 Routes, Dark/Light)"] --> API["Express Server (server.ts)<br/>Rate Limit + TTL Cache"]
  API --> YF["Yahoo Finance Chart Proxy<br/>(.NS / ^NSEI, 60s/15m TTL)"]
  YF -. fallback .-> SEED["Deterministic Seed Fallback<br/>(50 NIFTY 50 + 6 Indices)"]
  API --> GEM["Gemini Interactions API<br/>(gemini-helium, Search Grounding, Zod)"]
  UI --> LS["LocalStorage<br/>(Watchlist, Portfolios, Ledger)"]
  API --> LEDGER["Immutable Server Ledger<br/>(.data/prediction-ledger.json)"]
```

## Real vs Simulated

| Dataset / Feature | Source | Notes |
| --- | --- | --- |
| Equity & Index Quotes (NIFTY 50 + 6 Indices) | Live / Delayed Yahoo Finance proxy, Seed fallback | 60s server TTL cache; header badge always reports active source |
| Daily OHLCV Price History | Live Yahoo Finance proxy, Lazy Seed fallback | 15m server TTL cache |
| "Why did this move?" & Daily Brief | Gemini (`gemini-helium`) + Google Search grounding | Server-side only; falls back cleanly to "AI unavailable" |
| News Feed & Sentiment | Sample baseline + Gemini sentiment scoring | Clicking "Score with Gemini" computes -1 to +1 tone, rationale, entities |
| Volatility Range Cone & Model Arena | Computed mathematically client-side | 60d realized stdev scaled by `sqrt(horizon)`; 5 no-lookahead rules |
| Prediction Ledger & Calibration | Real user ledger (`localStorage` + `/api/ledger`) | Hash-locked; auto-scored after maturity; separate from seed archive |
| Portfolio X-Ray & Shock Replays | Computed from candles + approximate macro betas | 2008 / 2020 / 2022 shocks explicitly labelled approximate |

## Quick Setup

```bash
npm install
cp .env.example .env
# Add GEMINI_API_KEY in .env (server-side only, never exposed to client)
npm run dev
```

Open `http://localhost:3000`.

### Scripts

- `npm run dev` — Run Express + Vite middleware dev server (`tsx server.ts`)
- `npm run build` — Build production client bundle (`vite build`)
- `npm start` — Serve production build (`NODE_ENV=production tsx server.ts`)
- `npm run lint` — Type-check strictly (`tsc --noEmit`)
- `npm test` — Run all unit tests (`tsx --test src/utils/*.test.ts server/*.test.ts`)
- `npm run clean` — Remove `dist`, `server.js`, and `.data`

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Optional (needed for AI features) | Server-side Gemini API key (`process.env.GEMINI_API_KEY`). App degrades gracefully if unset. |
| `PORT` | Optional (default `3000`) | HTTP port for Express server. |

## API Routes

- `GET /api/health` — Server health check
- `GET /api/market/status` — Market feed cache status
- `GET /api/market/quotes?symbols=...` — Batch NSE/BSE quotes (60s TTL cache)
- `GET /api/market/history/:symbol?range=...` — Daily OHLCV history (15m TTL cache)
- `GET /api/analyst/status` — Reports whether `GEMINI_API_KEY` is configured
- `POST /api/analyst/explain-move` — Grounded move explanation for a clicked candle
- `POST /api/analyst/brief` — 5-bullet grounded daily market brief
- `POST /api/analyst/news-sentiment` — Batch sentiment scoring (-1 to +1, rationale, entities)
- `POST /api/analyst/scenario-narrative` — EN/HI scenario explanation strictly using supplied numbers
- `POST /api/analyst/command` — Natural-language command bar tool call mapping
- `POST /api/analyst/portfolio-summary` — 3-sentence X-Ray risk summary
- `GET /api/ledger` / `POST /api/ledger` — Immutable prediction ledger persistence

## Known Limitations

- Yahoo Finance chart endpoints are unofficial and may return delayed quotes or rate-limit requests inside restricted containers; when unreachable, the app falls back transparently to deterministic seed data.
- Historical shock replays (2008, 2020, 2022) use sector/beta approximations rather than tick-level historical reconstructions.
- News baseline headlines are illustrative sample items until connected to a licensed Indian financial news API.
- Not SEBI-registered; educational research workspace only.

## Roadmap

- Licensed NSE/BSE corporate filing & earnings transcript ingestion.
- Walk-forward cross-asset factor backtests with slippage curves and dividend adjustments.
- Server-backed user accounts for cross-device ledger sync.
