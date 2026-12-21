# MarketPulse AI ML Training Pipeline

This directory holds the leak-free training code used to generate real out-of-sample model artifacts for **MarketPulse AI**. AI Studio does not run training; you run it in Google Colab (or locally) and commit the generated JSON files to `public/models/`.

## Files

- `train.py`: End-to-end training, evaluation, calibration, SHAP attribution, leakage sanity assertions, and JSON export script.
- `train.ipynb`: Colab-ready notebook with `pip install` commands in the first cell.

## How to Run in Google Colab

1. Open [Google Colab](https://colab.research.google.com/) and upload `ml/train.ipynb` (or open directly from GitHub).
2. Upload `ml/train.py` into a folder named `ml/` inside the Colab file pane (or clone your repository in Cell 2).
3. Optional: switch runtime to **T4 GPU** (`Runtime -> Change runtime type`) if you want faster PyTorch LSTM training.
4. Run all cells. If you only want XGBoost and RandomForest on CPU, add `--skip-lstm` to Cell 3.
5. Cell 4 runs `--check-only` sanity assertions to fail immediately if any test metric looks leaked (for example accuracy > 0.75 or ROC-AUC > 0.85).
6. Cell 6 downloads `metrics.json` and `predictions.json`.

## Expected Runtime

- **Data download (`yfinance`, 50 NSE tickers + `^NSEI`, 8 years)**: ~1 to 2 minutes.
- **XGBoost + RandomForest + SHAP (`--skip-lstm`, Colab CPU)**: ~3 to 6 minutes.
- **Including PyTorch LSTM (Colab T4 GPU)**: ~5 to 10 minutes total. (CPU LSTM can take 15 to 25 minutes.)

## Copying Artifacts Into the App

Place the two exported JSON files in `public/models/`:

```text
public/models/
  metrics.json
  predictions.json
```

Commit and deploy. The app fetches `/models/metrics.json` and `/models/predictions.json` via `src/services/providers/mlProvider.ts`, validates both with Zod, and flags them as stale automatically if `trainedAt` is older than 14 days.

## Re-Running Sanity Checks Locally

```bash
python ml/train.py --check-only --out-dir public/models
```

## Methodology & Honest Expectations

- **Strict chronological split with 21-day embargo**: Unique trading dates are split into 70% train, 15% validation (hyperparameter tuning only), and 15% test (reported metrics only) with a purged **21 trading day embargo** (matching the maximum 21D label horizon) dropped between train/validation and validation/test so forward return labels never overlap across splits. The script records `embargoDays` in `metrics.json` `splits` metadata and asserts both gap lengths are at least 21 trading days. LSTM rolling sequences (`build_sequences`) are built strictly inside each embargoed split so no sequence spans a split boundary.
- **No lookahead**: Scalers (`StandardScaler`) fit on train only. Every feature uses strictly backward-looking rolling windows (`close`, `high`, `low`, `volume`, and date-aligned `^NSEI` returns).
- **Transaction costs**: Walk-forward long/flat backtest deducts 0.1% per unit turnover and benchmarks against Buy & Hold, persistence, and always-up baselines.
- **SHAP fallback**: When `shap` is installed, tree predictions export signed `TreeExplainer` contributions (`signed: true`). Otherwise global feature importances are exported with `signed: false`.
- **Realistic performance expectation**: Public daily OHLCV technical indicators on efficient large-cap NIFTY 50 equities have very low signal-to-noise ratio. These models are expected to be only marginally better than (and on some horizons worse than) simple always-up, persistence, or Buy & Hold baselines out of sample. Treat outputs strictly as calibrated directional probabilities, never as price targets or trading advice.
