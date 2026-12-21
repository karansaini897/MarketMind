# MarketPulse AI

*See the signal. Understand the market.*

MarketPulse AI is an Indian equity research and model-evaluation workspace built around transparent provenance, quantitative factor matching, explainable directional forecasts, and zero-risk paper trading. It pairs live or delayed NSE market quotes (fetched through a server-side Yahoo Finance proxy with deterministic seed fallback) with offline-trained machine learning artifacts, Gemini-assisted narrative and news-sentiment analysis, and an immutable client/server forecast ledger that tracks where models succeed and where they fail against naive baselines.

## Proposal vs Implementation

This table documents what was originally proposed against what is actually shipped in this repository, with strict honesty on every substitution.

### Proposed Components

| Component | Status | Reason |
| --- | --- | --- |
| Market data engine | Implemented | Server-side Express proxy fetches delayed/live Yahoo Finance NSE quotes, daily history, and trailing dividend yields with TTL caching and deterministic seed fallback. |
| ML prediction engine | Prototype equivalent | Leak-free training code (`ml/train.py`, `ml/train.ipynb`) runs offline in Python/Colab and exports static JSON loaded by the app; when artifacts are absent, deterministic rule baselines run instead. |
| Sentiment engine | Prototype equivalent | Uses Gemini via server-side `/api/news` and `/api/analyst` endpoints with schema validation and local keyword/neutral fallbacks rather than hosting a FinBERT model. |
| AI StockMatch | Implemented | Ranks the NIFTY 50 universe deterministically against user preferences (horizon, risk, sector, dividend, beta) using computed market fundamentals with factor bars and optional Gemini narrative. |
| Risk and explainability engine | Implemented | Computes rolling volatility, beta, VaR/drawdown, sector sensitivity, and a "What drove this forecast" panel with local plain-language feature translation and confidence breakdown. |
| Dashboard | Implemented | Full 15-route React workspace covering landing, overview, markets, explorer, stock detail, StockMatch, predictions, news, Model Arena, risk, simulator, portfolio lab, history ledger, paper trading, and settings. |
| Paper trading | Implemented | Versioned `localStorage` virtual account (INR 10,00,000 default) with brokerage/slippage modeling, position limits, order history, JSON export/import, inline reset, and forecast-linked ledger entries. |

### Proposed Technologies

| Technology | Status | Reason |
| --- | --- | --- |
| React / TypeScript | Implemented | React 19, TypeScript, Vite, Tailwind CSS v4, and React Router v7 power the frontend. |
| FastAPI | Prototype equivalent | Express (`server.ts` + `server/*`) replaces FastAPI to run seamlessly in the Node.js single-port runtime alongside Vite. |
| scikit-learn / XGBoost | Prototype equivalent | Implemented in offline Python pipeline (`ml/train.py`, `ml/train.ipynb`) for Colab training; pre-trained JSON outputs are served statically from `public/models/`. |
| PyTorch | Prototype equivalent | Optional LSTM training path lives inside `ml/train.py` (enabled when torch is installed and `--skip-lstm` is omitted); no PyTorch runtime runs in production. |
| FinBERT | Prototype equivalent | Gemini (`GEMINI_MODEL`, default `gemini-helium`) replaces self-hosted FinBERT for news sentiment scoring and structured explanations, with explicit unavailable fallbacks. |
| PostgreSQL | Prototype equivalent | Server JSON file storage (`server/ledgerStore.ts`) and browser `localStorage` replace PostgreSQL so the workspace runs without external database provisioning. |
| Recharts | Prototype equivalent | TradingView `lightweight-charts` v5 and lightweight custom SVG charts replace Recharts for sharper financial candlesticks, volume, and forecast cones. |
| Vercel / Render | Roadmap | Currently configured for single-container Node.js execution (`npm run build && npm start`); split frontend/backend cloud deployment templates are not yet committed. |

## Real vs Simulated Data

Every surface in MarketPulse AI discloses its source directly in the UI and on `/settings`.

| Surface / Dataset | Source Type | Details |
| --- | --- | --- |
| NSE quotes & intraday summary | Live / delayed (with seed fallback) | Fetched via `/api/market/quotes` from Yahoo Finance; automatically falls back to deterministic seeded closes when upstream is rate-limited or unreachable. |
| Historical OHLCV candles | Live / delayed (with seed fallback) | Daily history served by `/api/market/history` for technical overlays, volatility bands, beta, and backtesting. |
| StockMatch fundamentals | Computed from fetched history | Trailing 1M/3M/6M/1Y returns, 60d realized vol, beta vs NIFTY 50, 1Y max drawdown, and trailing 12M dividend yield (`events=div`) computed server-side; seed values used only if upstream fails. |
| ML directional forecasts | Real offline artifacts or deterministic rules | Static JSON loaded from `public/models/predictions.json` and `public/models/metrics.json` when present; otherwise falls back strictly to 5 deterministic candle-based rules (never random noise). |
| Rule-based Model Arena strategies | Real walk-forward math on loaded history | Momentum 12-1, Mean Reversion z-score, Volatility-Regime filter, Naive baseline, and Buy & Hold computed with transaction costs and zero lookahead. |
| News headlines & sentiment | Live search / sample desk + Gemini | Live RSS/news endpoint and Gemini scoring when `GEMINI_API_KEY` is configured; deterministic demo desk articles (`src/data/seed.ts`) clearly labeled when offline or unconfigured. |
| AI briefs, explainers, rewrites | Gemini API (with deterministic fallback) | Server-side `@google/genai` proxy validated with Zod schemas; model controlled by `GEMINI_MODEL` env var (`gemini-helium` default). UI displays `"AI unavailable"` and local computed output on failure. |
| Forecast ledger & calibration | Real logged runs (local + JSON store) | Records forecast snapshots and paper-trade-linked entries for `/history` auditability, persisted via `/api/ledger` JSON store and browser `localStorage`. |
| Paper trading fills & account | Simulated virtual execution | Fills at latest available quote (source labeled per fill: live, delayed, or seed close) with configurable brokerage (0.03%) and slippage (0.05%) in browser `localStorage`. |
| Notifications & analyst persona | Simulated demo UI | Header alert items and analyst profile (`Aarav Mehta`) are illustrative demo chrome. |

## Architecture

```mermaid
flowchart LR
  User[Browser Client\nReact 19 + Vite + Tailwind v4]
  LS[(localStorage\nPaper Account, Prefs,\nWatchlist, Sentiment Cache)]
  Charts[lightweight-charts v5\n+ SVG Visuals]
  Models[/public/models/*.json\nStatic Colab ML Artifacts/]

  subgraph Server["Node.js / Express Server (server.ts)"]
    Market["/api/market/*\nYahoo NSE Proxy + TTL Cache"]
    Analyst["/api/analyst/*\nGemini Proxy + Zod Validation"]
    News["/api/news/*\nHeadlines + Sentiment Scoring"]
    Ledger["/api/ledger/*\nJSON File Store"]
  end

  Yahoo[Yahoo Finance\nChart & Dividend API]
  Gemini[Gemini API\nGEMINI_MODEL env var]
  Colab[Offline Python / Colab\nml/train.py + train.ipynb]

  User <--> LS
  User --> Charts
  User --> Models
  Colab -. exports JSON .-> Models
  User --> Market
  User --> Analyst
  User --> News
  User --> Ledger
  Market --> Yahoo
  Analyst --> Gemini
  News --> Gemini
```

## Quick Start

```bash
npm install
cp .env.example .env
# Set GEMINI_API_KEY in .env (optional; all core features fall back locally without it)
# Optionally override GEMINI_MODEL (defaults to "gemini-helium")
npm run dev
```

Available scripts:

- `npm run dev`: Starts Express + Vite dev middleware on port 3000.
- `npm run build`: Builds the production frontend bundle into `dist/`.
- `npm start`: Runs the production Express server serving `dist/` and `/api/*`.
- `npm run lint`: Type-checks the project with `tsc --noEmit`.
- `npm test`: Runs unit tests across `src/utils/*.test.ts` and `server/*.test.ts`.

## Offline ML Training

See [`ml/README.md`](ml/README.md) to run `ml/train.py` or `ml/train.ipynb` in Google Colab and export leak-free `metrics.json` and `predictions.json` into `public/models/`.

## Known Limitations

- **Yahoo Finance rate limits**: Upstream unofficial endpoints can throttle or return HTTP 429/5xx; when this happens, affected symbols fall back to seeded prices and are flagged by the data source badge.
- **Delayed market data**: Quotes and daily bars are not exchange-direct tick feeds and should never be used for live order execution.
- **Small calibration samples**: Out-of-sample confidence bins and logged ledger counts can be small per horizon, so empirical hit rates carry wide sampling variance.
- **Modest predictive edge**: Public daily OHLCV directional models are noisy and are only marginally better than naive baselines on most horizons, sometimes trailing Buy & Hold after transaction costs. Training enforces a 21-trading-day embargo between train/validation/test splits to avoid overlapping forward-return labels, which reduces sample count slightly at split boundaries and avoids inflated metrics.
- **Not investment advice**: MarketPulse AI is an educational research and simulation workspace. Nothing in the app constitutes a buy, sell, or hold recommendation.
- **Not SEBI registered**: This software is not operated by or affiliated with a SEBI-registered investment adviser or research analyst. Always verify prices and filings against official NSE/BSE disclosures.
