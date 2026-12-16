# MARKETMIND — THE INTELLIGENCE EXCHANGE: Project Plan

## Objective
Transform the foundational MARKETMIND React + TypeScript + Vite prototype into an institutional-grade financial intelligence workspace with a cohesive Midnight Navy / Electric Blue / Neon Pink / Cyan design system, bespoke page compositions, enhanced quantitative visualizations, and restrained signature motion.

## Transformation Stages
- **Stage 0 — Audit & Architecture Documentation**: Establish `PROJECT_PLAN.md`, `PROJECT_STATUS.md`, `DESIGN_SYSTEM.md`, and `TECHNICAL_ARCHITECTURE.md`; verify baseline unit tests and route inventory.
- **Stage 1 — Visual Design System Foundation**: Apply Midnight Black (`#070A12`), Deep Navy (`#0B1020`), Elevated Surface (`#131E33`), Electric Blue (`#3478F6` / `#4CA5FF`), Neon Pink (`#F16BC8` for AI/forecast signals), and Cyan (`#48D9E8`) with full light-mode parity in `src/index.css`, `BrandLogo.tsx`, and `SignalBadges.tsx`.
- **Stage 2 — Application Shell & Command Center**: Refine `AppShell.tsx` (narrow grouped rail: `MARKET`, `INTELLIGENCE`, `ANALYSIS`, `WORKSPACE`) and `CommandPalette.tsx` (grouped search + quick actions).
- **Stage 3 — Landing Page & Market Overview**: Asymmetric editorial `LandingPage.tsx` with live Intelligence Exchange visualization; command-center `OverviewPage.tsx` with pulse strip, dominant chart + fullscreen expand, contextual intelligence rail, "Signals worth watching" (Signal Sweep), diverging sector heatmap, and dense movers ledger.
- **Stage 4 — Research Pages**: Upgrade `MarketsPage.tsx` (normalized multi-index comparison), `ExplorerPage.tsx` (multi-stock normalized comparison drawer), `StockDetailPage.tsx` (research terminal + sector peer comparison), `PredictionsPage.tsx` (supports stocks & indices, Pink forecast reveal cone, signed center-zero attribution bars), and `ModelArenaPage.tsx` (blue/pink/cyan divergence reveal).
- **Stage 5 — Intelligence & Analysis Pages**: Editorial `NewsPage.tsx` (lead story + event timeline), `RiskPage.tsx` (stock + portfolio risk modes + contextual alerts), `SimulatorPage.tsx` (preset scenarios + simulated trajectory comparison), `PortfolioLabPage.tsx`, `PredictionHistoryPage.tsx` (rolling performance timeline), and `SettingsPage.tsx`.
- **Stage 6 & 7 — Advanced Visualizations & Signature Motion**: Signal Sweep, Forecast Reveal, Model Divergence, Regime Shift, Intelligence Pulse, plus all 9 existing motion primitives.
- **Stage 8 & 9 — QA & Verification**: Run `node:test` unit tests, `tsc --noEmit`, `vite build`, and live headless Chromium verification across desktop and mobile viewports.
