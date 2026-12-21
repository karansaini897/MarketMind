# MarketPulse AI: 2-Minute Demo Script

*Centerpiece: AI StockMatch connected to explainable forecasts, linked paper trading, honest model evaluation, and source provenance.*

**Before you start**: Open the app at `/stockmatch` (or start at `/` and click into the workspace). Keep light/dark toggle handy if showing theme parity. Use `Cmd/Ctrl+K` only once to demonstrate the command bar.

---

### 0:00 to 0:20 | Set Preferences on AI StockMatch (`/stockmatch`)
- Point to the **MarketPulse AI** header and tagline: *"See the signal. Understand the market."*
- Adjust **Horizon** (for example, Medium Term), **Risk Tolerance** (Moderate), and toggle a **Sector** preference or minimum **Dividend Yield** slider.
- **Say**: "Instead of starting with a raw screener table, StockMatch ranks NIFTY 50 stocks deterministically against the researcher's own constraints using computed returns, volatility, beta, drawdown, and trailing 12-month dividend yield."

### 0:20 to 0:40 | Watch Live Ranking & Open Factor Bars
- Highlight the top-ranked card reshuffling smoothly as sliders change.
- Expand/open a top-ranked stock card to reveal its **factor breakdown bars**.
- **Say**: "Every point of the match score is decomposable. Blue shows historical and user-aligned metrics; Neon Pink is reserved strictly for AI and forecast layers. Nothing is hidden inside a black-box score."

### 0:40 to 1:05 | Open the Stock & Show "What Drove This Forecast" (`/stocks/:symbol` and `/predictions`)
- Click through from the card to the stock detail terminal, showing the candlestick chart with historical overlays and volatility cone (noting clearly that bands represent rolling volatility, not price targets).
- Navigate to **AI Predictions** (`/predictions`) and focus on **"What drove this forecast"**.
- Point to the top 6 plain-language feature bars and the **Confidence breakdown** (model disagreement, volatility regime, data staleness, and calibration hit rate).
- **Say**: "If Gemini is unavailable, the summary still renders locally from those four computed inputs and clearly shows an AI unavailable state."

### 1:05 to 1:25 | Place a Linked Paper Trade
- Open the **Paper Trade** drawer (from the stock terminal, StockMatch card, or `Cmd/Ctrl+K` typing `paper buy 10 INFY`).
- Keep **Attach current forecast** checked, submit the simulated buy, and point to the fill price, brokerage (0.03%), slippage (0.05%), and explicit data source label next to the fill.
- **Say**: "Paper trading runs on a INR 10,00,000 virtual account stored in localStorage with full cash, limit, and reset guardrails. Attaching the forecast turns every simulated trade into a live out-of-sample evaluation."

### 1:25 to 1:40 | Show Ledger & Calibration (`/history`)
- Open **Prediction History** (`/history`) and point to the newly logged forecast entry and calibration summary.
- **Say**: "Every linked trade and logged run stays auditable here so we can compare stated confidence against realized outcomes over time."

### 1:40 to 1:52 | Show Model Arena Honestly (`/models`)
- Open **Model Arena** (`/models`) and highlight at least one strategy or model that **fails to beat Buy & Hold** after transaction costs.
- **Say**: "We keep losing models visible. Public OHLCV signals are noisy, and honest evaluation matters more than flattering backtest curves."

### 1:52 to 2:00 | End on the Data Source Panel (`/settings`)
- Click the header data source badge (or open `/settings`) to show the **"What is real vs simulated"** provenance table.
- **Say**: "MarketPulse AI is strictly transparent about live versus delayed versus simulated inputs. It is an educational research tool, not investment advice, and not SEBI registered."
