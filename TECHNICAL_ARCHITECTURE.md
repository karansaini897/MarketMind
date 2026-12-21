# MarketPulse AI: Technical Architecture

## Stack
- React 19 + TypeScript + Vite
- React Router v7 (`BrowserRouter`, lazy-loaded route modules)
- Tailwind CSS v4 (`@custom-variant dark`)
- Motion (`motion/react`)
- TradingView Lightweight Charts v5 (`lightweight-charts`)
- Lucide Icons (`lucide-react`)

## Layer Separation
1. **Types (`src/types/market.ts`)**: Strict domain interfaces for indices, equities, candles, predictions, model comparisons, news, risk profiles, scenarios, portfolios, and forecast audits.
2. **Deterministic Seed (`src/data/seed.ts`)**: Seeded PRNG (`mulberry32`) generating 260 trading sessions with consistent prices, volumes, indicators, news, and model forecasts.
3. **Pure Financial Math (`src/utils/indicators.ts`, `src/utils/analytics.ts`, `src/utils/formatters.ts`)**: Decoupled calculations tested directly via `node:test` (`src/utils/analytics.test.ts`).
4. **Service Boundary (`src/services/marketService.ts`)**: Single `DEMO_MODE = true` abstraction ready to swap to a Python FastAPI + PostgreSQL backend without rewriting UI components.
5. **State (`src/context/AppContext.tsx`)**: Theme, reduced motion, default market/horizon, watchlist, saved simulated portfolios (`localStorage`), notifications, and command palette state.
6. **Motion System (`src/components/motion/MotionPrimitives.tsx`)**: Centralized reduced-motion-aware primitives plus MarketPulse AI signature effects (`SignalSweep`, `ForecastReveal`, `IntelligencePulse`, `ToggleSquash`, `MagneticButton`, `TabPillGuide`, `SkeletonHandoff`, `ButtonToProgress`, `OriginAwareMenu`, `SearchExpand`, `VelocityTilt`, `LiquidHeart`).
