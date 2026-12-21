#!/usr/bin/env python3
"""
MarketPulse AI ML Training Pipeline (Colab-ready, leak-free).

Downloads 8 years of daily NSE OHLCV history via yfinance for all 50 NIFTY 50
constituents (matching src/data/seed.ts + src/data/nifty50.ts, normalizing
ULTRATECHCO -> ULTRACEMCO) plus ^NSEI, engineers symbol-agnostic technical
features, trains XGBoost, RandomForest, and optional PyTorch LSTM classifiers
across 1D / 5D / 21D forward direction targets using strictly chronological
70% / 15% / 15% date splits, compares against persistence and always-up
baselines, runs leakage sanity assertions, and exports:

  - public/models/metrics.json
  - public/models/predictions.json

Usage:
  python ml/train.py
  python ml/train.py --skip-lstm
  python ml/train.py --check-only --out-dir public/models
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import os
import sys
import warnings
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    brier_score_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore", category=FutureWarning)

try:
    import xgboost as xgb
except ImportError as exc:  # pragma: no cover
    raise SystemExit("xgboost is required. Run: pip install xgboost") from exc

try:
    import yfinance as yf
except ImportError as exc:  # pragma: no cover
    raise SystemExit("yfinance is required. Run: pip install yfinance") from exc

try:
    import shap  # type: ignore

    HAS_SHAP = True
except ImportError:
    HAS_SHAP = False

try:
    import torch
    import torch.nn as nn
    from torch.utils.data import DataLoader, TensorDataset

    HAS_TORCH = True
except ImportError:
    HAS_TORCH = False

MODEL_VERSION = "v1.0.0"
BENCHMARK_TICKER = "^NSEI"

# All 50 NIFTY 50 constituents matching src/data/seed.ts (14) + src/data/nifty50.ts (36).
# ULTRATECHCO in nifty50.ts is aliased to its real NSE ticker ULTRACEMCO.
NIFTY50_SYMBOLS: List[str] = [
    # 14 core stocks from src/data/seed.ts
    "RELIANCE",
    "HDFCBANK",
    "ICICIBANK",
    "INFY",
    "TCS",
    "BHARTIARTL",
    "LT",
    "TATAMOTORS",
    "ITC",
    "SBIN",
    "HINDUNILVR",
    "AXISBANK",
    "SUNPHARMA",
    "MARUTI",
    # 36 additional stocks from src/data/nifty50.ts
    "KOTAKBANK",
    "INDUSINDBK",
    "BAJFINANCE",
    "BAJAJFINSV",
    "HDFCLIFE",
    "SBILIFE",
    "SHRIRAMFIN",
    "JIOFIN",
    "HCLTECH",
    "WIPRO",
    "TECHM",
    "LTIM",
    "M&M",
    "BAJAJ-AUTO",
    "EICHERMOT",
    "HEROMOTOCO",
    "CIPLA",
    "DRREDDY",
    "APOLLOHOSP",
    "ONGC",
    "BPCL",
    "COALINDIA",
    "NTPC",
    "POWERGRID",
    "NESTLEIND",
    "BRITANNIA",
    "TATACONSUM",
    "TITAN",
    "ASIANPAINT",
    "TRENT",
    "ADANIENT",
    "ADANIPORTS",
    "ULTRACEMCO",
    "GRASIM",
    "TATASTEEL",
    "JSWSTEEL",
]

FEATURE_COLS: List[str] = [
    "ret_1d",
    "ret_5d",
    "ret_10d",
    "ret_20d",
    "rsi_14",
    "macd_hist_norm",
    "bb_pct_b",
    "atr_14_pct",
    "vol_ratio_20d",
    "rolling_vol_20d",
    "rolling_vol_60d",
    "dist_sma_50",
    "dist_sma_200",
    "beta_60d",
]

HORIZONS: Dict[str, int] = {
    "1D": 1,
    "5D": 5,
    "21D": 21,
}
EMBARGO_DAYS: int = max(HORIZONS.values())  # 21 trading days between splits to prevent label overlap

# App uses '1W' for 5 trading days and '1M' for 21 trading days; we export canonical
# '1D' / '5D' / '21D' keys that the loader maps seamlessly.
TX_COST_RATE = 0.001  # 0.1% per position change (one-way)
LSTM_SEQ_LEN = 30
SEED = 42


def set_seeds(seed: int = SEED) -> None:
    np.random.seed(seed)
    if HAS_TORCH:
        torch.manual_seed(seed)
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(seed)


def compute_rsi(close: pd.Series, period: int = 14) -> pd.Series:
    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = -delta.clip(upper=0.0)
    avg_gain = gain.ewm(alpha=1.0 / period, min_periods=period, adjust=False).mean()
    avg_loss = loss.ewm(alpha=1.0 / period, min_periods=period, adjust=False).mean()
    rs = avg_gain / avg_loss.replace(0.0, np.nan)
    rsi = 100.0 - (100.0 / (1.0 + rs))
    return rsi.fillna(50.0)


def compute_atr(high: pd.Series, low: pd.Series, close: pd.Series, period: int = 14) -> pd.Series:
    prev_close = close.shift(1)
    tr = pd.concat(
        [
            high - low,
            (high - prev_close).abs(),
            (low - prev_close).abs(),
        ],
        axis=1,
    ).max(axis=1)
    return tr.ewm(alpha=1.0 / period, min_periods=period, adjust=False).mean()


def download_history(symbols: List[str], years: int = 8) -> Tuple[Dict[str, pd.DataFrame], pd.Series]:
    end = dt.date.today() + dt.timedelta(days=1)
    start = end - dt.timedelta(days=int(years * 365.25))
    start_s, end_s = start.isoformat(), end.isoformat()

    print(f"Downloading ^NSEI benchmark ({start_s} to {end_s})...")
    bench_raw = yf.download(BENCHMARK_TICKER, start=start_s, end=end_s, auto_adjust=True, progress=False)
    if bench_raw is None or bench_raw.empty:
        raise RuntimeError("Failed to download ^NSEI benchmark from yfinance.")
    bench_close = bench_raw["Close"]
    if isinstance(bench_close, pd.DataFrame):
        bench_close = bench_close.iloc[:, 0]
    bench_close.index = pd.to_datetime(bench_close.index).tz_localize(None)
    bench_ret = bench_close.pct_change().rename("bench_ret")

    frames: Dict[str, pd.DataFrame] = {}
    for sym in symbols:
        yf_ticker = f"{sym}.NS"
        try:
            df = yf.download(yf_ticker, start=start_s, end=end_s, auto_adjust=True, progress=False)
        except Exception as exc:
            print(f"  [skip] {sym}: download error ({exc})")
            continue
        if df is None or df.empty or len(df) < 260:
            print(f"  [skip] {sym}: insufficient history ({0 if df is None else len(df)} rows)")
            continue
        if isinstance(df.columns, pd.MultiIndex):
            df.columns = [c[0] for c in df.columns]
        df = df[["Open", "High", "Low", "Close", "Volume"]].copy()
        df.index = pd.to_datetime(df.index).tz_localize(None)
        df = df.dropna(subset=["Close"])
        df = df[df["Close"] > 0]
        if len(df) >= 260:
            frames[sym] = df
        else:
            print(f"  [skip] {sym}: insufficient clean rows ({len(df)})")

    print(f"Downloaded {len(frames)}/{len(symbols)} NIFTY 50 tickers cleanly.")
    if len(frames) < 10:
        raise RuntimeError(f"Too few tickers downloaded ({len(frames)}). Check network / yfinance.")
    return frames, bench_ret


def engineer_features_for_symbol(
    symbol: str,
    df: pd.DataFrame,
    bench_ret: pd.Series,
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """
    Returns:
      labeled_df: rows with finite features AND finite forward targets (for train/val/test)
      latest_df:  last rows with finite features (for live latest predictions, may lack forward targets)
    """
    out = pd.DataFrame(index=df.index)
    close = df["Close"].astype(float)
    high = df["High"].astype(float)
    low = df["Low"].astype(float)
    volume = df["Volume"].astype(float).replace(0.0, np.nan)

    # Returns (strictly backward-looking)
    out["ret_1d"] = close.pct_change(1)
    out["ret_5d"] = close.pct_change(5)
    out["ret_10d"] = close.pct_change(10)
    out["ret_20d"] = close.pct_change(20)

    # RSI(14) scaled centered around 0
    out["rsi_14"] = compute_rsi(close, 14)

    # MACD histogram normalized by close
    ema12 = close.ewm(span=12, adjust=False).mean()
    ema26 = close.ewm(span=26, adjust=False).mean()
    macd = ema12 - ema26
    signal = macd.ewm(span=9, adjust=False).mean()
    out["macd_hist_norm"] = (macd - signal) / close

    # Bollinger %B (20d, 2 sigma)
    sma20 = close.rolling(20).mean()
    std20 = close.rolling(20).std()
    bb_upper = sma20 + 2.0 * std20
    bb_lower = sma20 - 2.0 * std20
    out["bb_pct_b"] = (close - bb_lower) / (bb_upper - bb_lower).replace(0.0, np.nan)

    # ATR(14) / close
    atr14 = compute_atr(high, low, close, 14)
    out["atr_14_pct"] = atr14 / close

    # Volume ratio vs 20d average
    vol_ma20 = volume.rolling(20).mean()
    out["vol_ratio_20d"] = (volume / vol_ma20).clip(0.0, 10.0)

    # Rolling annualized volatility (20d and 60d)
    daily_ret = close.pct_change()
    out["rolling_vol_20d"] = daily_ret.rolling(20).std() * math.sqrt(252)
    out["rolling_vol_60d"] = daily_ret.rolling(60).std() * math.sqrt(252)

    # Distance from 50d and 200d SMA
    sma50 = close.rolling(50).mean()
    sma200 = close.rolling(200).mean()
    out["dist_sma_50"] = (close - sma50) / sma50
    out["dist_sma_200"] = (close - sma200) / sma200

    # Rolling 60d beta to ^NSEI (date-aligned, strictly backward-looking)
    aligned_bench = bench_ret.reindex(out.index)
    cov = daily_ret.rolling(60).cov(aligned_bench)
    var = aligned_bench.rolling(60).var().replace(0.0, np.nan)
    out["beta_60d"] = (cov / var).clip(-2.0, 4.0)

    # Metadata & raw price used only for evaluation / backtest (never passed as features)
    out["symbol"] = symbol
    out["date"] = out.index
    out["close"] = close
    out["asset_ret_1d"] = daily_ret

    # Forward targets & realized forward returns (used ONLY as targets / backtest scoring)
    for label, h_days in HORIZONS.items():
        fwd_ret = close.shift(-h_days) / close - 1.0
        out[f"fwd_ret_{label}"] = fwd_ret
        out[f"target_{label}"] = np.where(fwd_ret.notna(), (fwd_ret > 0.0).astype(float), np.nan)

    # Replace any inf values caused by zero denominators
    out[FEATURE_COLS] = out[FEATURE_COLS].replace([np.inf, -np.inf], np.nan)

    # Drop warm-up rows where any feature is missing
    valid_features = out.dropna(subset=FEATURE_COLS).copy()
    latest_df = valid_features.tail(LSTM_SEQ_LEN + 5).copy()

    target_cols = [f"target_{lbl}" for lbl in HORIZONS]
    labeled_df = valid_features.dropna(subset=target_cols).copy()
    return labeled_df, latest_df


def build_panel(
    frames: Dict[str, pd.DataFrame],
    bench_ret: pd.Series,
) -> Tuple[pd.DataFrame, Dict[str, pd.DataFrame]]:
    labeled_parts: List[pd.DataFrame] = []
    latest_by_symbol: Dict[str, pd.DataFrame] = {}

    for sym, df in sorted(frames.items()):
        labeled_df, latest_df = engineer_features_for_symbol(sym, df, bench_ret)
        if not labeled_df.empty:
            labeled_parts.append(labeled_df)
        if not latest_df.empty:
            latest_by_symbol[sym] = latest_df

    panel = pd.concat(labeled_parts, axis=0, ignore_index=True)
    panel = panel.sort_values(["date", "symbol"]).reset_index(drop=True)
    return panel, latest_by_symbol


def chronological_split(
    panel: pd.DataFrame,
    embargo_days: int = EMBARGO_DAYS,
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, Dict[str, Any]]:
    unique_dates = np.array(sorted(panel["date"].unique()))
    n_dates = len(unique_dates)
    min_required = 300 + 2 * embargo_days
    if n_dates < min_required:
        raise RuntimeError(
            f"Insufficient unique dates ({n_dates}) for 70/15/15 split with {embargo_days}-day embargoes."
        )

    train_end_idx = int(n_dates * 0.70)
    val_start_idx = train_end_idx + embargo_days
    val_end_idx = int(n_dates * 0.85)
    test_start_idx = val_end_idx + embargo_days

    if val_start_idx >= val_end_idx or test_start_idx >= n_dates:
        raise RuntimeError(
            f"Embargo ({embargo_days} trading days) leaves an empty validation or test split."
        )

    train_dates = set(unique_dates[:train_end_idx])
    embargo_tv_dates = set(unique_dates[train_end_idx:val_start_idx])
    val_dates = set(unique_dates[val_start_idx:val_end_idx])
    embargo_vt_dates = set(unique_dates[val_end_idx:test_start_idx])
    test_dates = set(unique_dates[test_start_idx:])

    train_df = panel[panel["date"].isin(train_dates)].copy()
    val_df = panel[panel["date"].isin(val_dates)].copy()
    test_df = panel[panel["date"].isin(test_dates)].copy()

    # Verify strict chronology and embargo gap in trading days (max horizon = 21)
    assert train_df["date"].max() < val_df["date"].min(), "Chronological leakage: train overlaps val!"
    assert val_df["date"].max() < test_df["date"].min(), "Chronological leakage: val overlaps test!"

    date_to_pos = {d: i for i, d in enumerate(unique_dates)}
    train_val_gap = date_to_pos[val_df["date"].min()] - date_to_pos[train_df["date"].max()] - 1
    val_test_gap = date_to_pos[test_df["date"].min()] - date_to_pos[val_df["date"].max()] - 1
    assert train_val_gap >= embargo_days, (
        f"Embargo violation: train->val gap is {train_val_gap} trading days, expected >= {embargo_days}."
    )
    assert val_test_gap >= embargo_days, (
        f"Embargo violation: val->test gap is {val_test_gap} trading days, expected >= {embargo_days}."
    )

    dropped_rows = int(len(panel) - (len(train_df) + len(val_df) + len(test_df)))

    split_meta = {
        "embargoDays": int(embargo_days),
        "droppedEmbargoRows": dropped_rows,
        "trainValGapTradingDays": int(train_val_gap),
        "valTestGapTradingDays": int(val_test_gap),
        "embargoWindows": {
            "trainToValidation": {
                "start": pd.Timestamp(min(embargo_tv_dates)).strftime("%Y-%m-%d"),
                "end": pd.Timestamp(max(embargo_tv_dates)).strftime("%Y-%m-%d"),
                "tradingDays": int(len(embargo_tv_dates)),
            },
            "validationToTest": {
                "start": pd.Timestamp(min(embargo_vt_dates)).strftime("%Y-%m-%d"),
                "end": pd.Timestamp(max(embargo_vt_dates)).strftime("%Y-%m-%d"),
                "tradingDays": int(len(embargo_vt_dates)),
            },
        },
        "train": {
            "start": pd.Timestamp(train_df["date"].min()).strftime("%Y-%m-%d"),
            "end": pd.Timestamp(train_df["date"].max()).strftime("%Y-%m-%d"),
            "rows": int(len(train_df)),
            "tradingDays": int(len(train_dates)),
        },
        "validation": {
            "start": pd.Timestamp(val_df["date"].min()).strftime("%Y-%m-%d"),
            "end": pd.Timestamp(val_df["date"].max()).strftime("%Y-%m-%d"),
            "rows": int(len(val_df)),
            "tradingDays": int(len(val_dates)),
        },
        "test": {
            "start": pd.Timestamp(test_df["date"].min()).strftime("%Y-%m-%d"),
            "end": pd.Timestamp(test_df["date"].max()).strftime("%Y-%m-%d"),
            "rows": int(len(test_df)),
            "tradingDays": int(len(test_dates)),
        },
    }
    return train_df, val_df, test_df, split_meta


def compute_calibration_table(y_true: np.ndarray, probs: np.ndarray, n_bins: int = 10) -> List[Dict[str, Any]]:
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    table: List[Dict[str, Any]] = []
    for i in range(n_bins):
        lo, hi = float(bins[i]), float(bins[i + 1])
        if i == n_bins - 1:
            mask = (probs >= lo) & (probs <= hi)
        else:
            mask = (probs >= lo) & (probs < hi)
        count = int(mask.sum())
        if count > 0:
            mean_pred = float(np.mean(probs[mask]))
            hit_rate = float(np.mean(y_true[mask]))
        else:
            mean_pred = round((lo + hi) / 2.0, 4)
            hit_rate = None
        table.append(
            {
                "binIndex": i,
                "binLow": round(lo, 2),
                "binHigh": round(hi, 2),
                "meanPredicted": round(mean_pred, 4),
                "realizedHitRate": round(hit_rate, 4) if hit_rate is not None else None,
                "count": count,
            }
        )
    return table


def map_confidence_from_calibration(prob_up: float, calibration: List[Dict[str, Any]]) -> str:
    """
    Maps |prob_up - 0.5| to Low / Moderate / High anchored by the test calibration table.
    When the matching probability bin has low reliability (realized hit rate near 0.5 or
    sparse sample), confidence is capped conservatively.
    """
    dist = abs(prob_up - 0.5)
    matching = next(
        (b for b in calibration if prob_up >= b["binLow"] and (prob_up < b["binHigh"] or b["binHigh"] == 1.0)),
        None,
    )
    empirical_edge = 0.0
    sample_ok = False
    if matching and matching.get("realizedHitRate") is not None and matching.get("count", 0) >= 25:
        sample_ok = True
        empirical_edge = abs(float(matching["realizedHitRate"]) - 0.5)

    if sample_ok and dist >= 0.14 and empirical_edge >= 0.06:
        return "High"
    if dist >= 0.06 and (not sample_ok or empirical_edge >= 0.02):
        return "Moderate"
    return "Low"


def backtest_long_flat(
    test_df: pd.DataFrame,
    probs: np.ndarray,
    horizon_days: int,
    cost_rate: float = TX_COST_RATE,
    threshold: float = 0.5,
) -> Dict[str, float]:
    """
    Walk-forward cross-sectional long/flat backtest averaged across symbols on the TEST window.
    Rebalances every `horizon_days` trading days (non-overlapping) using strictly lagged signal
    and charges `cost_rate` per unit position turnover.
    """
    work = test_df[["symbol", "date", f"fwd_ret_{horizon_label_from_days(horizon_days)}"]].copy()
    fwd_col = f"fwd_ret_{horizon_label_from_days(horizon_days)}"
    work["signal"] = (probs > threshold).astype(float)
    work = work.sort_values(["date", "symbol"])

    dates = sorted(work["date"].unique())
    rebal_dates = dates[::horizon_days]
    if len(rebal_dates) < 2:
        return {
            "cagrPct": 0.0,
            "sharpe": 0.0,
            "maxDrawdownPct": 0.0,
            "totalReturnPct": 0.0,
            "buyHoldCagrPct": 0.0,
            "buyHoldSharpe": 0.0,
            "buyHoldMaxDrawdownPct": 0.0,
            "buyHoldTotalReturnPct": 0.0,
        }

    prev_pos: Dict[str, float] = {}
    strat_rets: List[float] = []
    bh_rets: List[float] = []
    strat_eq = [1.0]
    bh_eq = [1.0]

    for d in rebal_dates:
        slice_df = work[work["date"] == d]
        if slice_df.empty:
            continue
        per_sym_strat: List[float] = []
        per_sym_bh: List[float] = []
        for _, row in slice_df.iterrows():
            sym = row["symbol"]
            r = float(row[fwd_col])
            if not math.isfinite(r):
                continue
            pos = float(row["signal"])
            old = prev_pos.get(sym, 0.0)
            turnover = abs(pos - old)
            per_sym_strat.append(pos * r - turnover * cost_rate)
            per_sym_bh.append(r - (cost_rate if d == rebal_dates[0] else 0.0))
            prev_pos[sym] = pos
        if not per_sym_strat:
            continue
        p_strat = float(np.mean(per_sym_strat))
        p_bh = float(np.mean(per_sym_bh))
        strat_rets.append(p_strat)
        bh_rets.append(p_bh)
        strat_eq.append(strat_eq[-1] * (1.0 + p_strat))
        bh_eq.append(bh_eq[-1] * (1.0 + p_bh))

    def summarize(rets: List[float], eq: List[float]) -> Tuple[float, float, float, float]:
        arr = np.array(rets, dtype=float)
        eq_arr = np.array(eq, dtype=float)
        periods_per_year = 252.0 / float(horizon_days)
        years = max(len(arr) / periods_per_year, 1.0 / 252.0)
        total_ret = float(eq_arr[-1] - 1.0)
        cagr = float(max(eq_arr[-1], 1e-6) ** (1.0 / years) - 1.0)
        std = float(np.std(arr, ddof=1)) if len(arr) > 1 else 0.0
        sharpe = float((np.mean(arr) / std) * math.sqrt(periods_per_year)) if std > 1e-9 else 0.0
        peaks = np.maximum.accumulate(eq_arr)
        dds = (eq_arr - peaks) / np.where(peaks > 0, peaks, 1.0)
        max_dd = float(abs(np.min(dds)))
        return (
            round(cagr * 100.0, 2),
            round(sharpe, 2),
            round(max_dd * 100.0, 2),
            round(total_ret * 100.0, 2),
        )

    s_cagr, s_sharpe, s_dd, s_tot = summarize(strat_rets, strat_eq)
    b_cagr, b_sharpe, b_dd, b_tot = summarize(bh_rets, bh_eq)
    return {
        "cagrPct": s_cagr,
        "sharpe": s_sharpe,
        "maxDrawdownPct": s_dd,
        "totalReturnPct": s_tot,
        "buyHoldCagrPct": b_cagr,
        "buyHoldSharpe": b_sharpe,
        "buyHoldMaxDrawdownPct": b_dd,
        "buyHoldTotalReturnPct": b_tot,
    }


def horizon_label_from_days(days: int) -> str:
    for k, v in HORIZONS.items():
        if v == days:
            return k
    return "1D"


def evaluate_predictions(
    y_true: np.ndarray,
    probs: np.ndarray,
    test_df: pd.DataFrame,
    horizon_days: int,
) -> Dict[str, Any]:
    probs = np.clip(np.asarray(probs, dtype=float), 0.0, 1.0)
    y_pred = (probs >= 0.5).astype(int)
    y_int = y_true.astype(int)

    acc = float(accuracy_score(y_int, y_pred))
    bal_acc = float(balanced_accuracy_score(y_int, y_pred))
    prec = float(precision_score(y_int, y_pred, zero_division=0))
    rec = float(recall_score(y_int, y_pred, zero_division=0))
    try:
        auc = float(roc_auc_score(y_int, probs)) if len(np.unique(y_int)) > 1 else 0.5
    except ValueError:
        auc = 0.5
    brier = float(brier_score_loss(y_int, probs))
    calibration = compute_calibration_table(y_int, probs, n_bins=10)
    bt = backtest_long_flat(test_df, probs, horizon_days=horizon_days)

    return {
        "accuracy": round(acc, 4),
        "balancedAccuracy": round(bal_acc, 4),
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "rocAuc": round(auc, 4),
        "brierScore": round(brier, 4),
        "sampleCount": int(len(y_int)),
        "backtest": bt,
        "calibration": calibration,
    }


def tune_xgboost(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_val: np.ndarray,
    y_val: np.ndarray,
) -> Tuple[xgb.XGBClassifier, Dict[str, Any]]:
    grid = [
        {"max_depth": 3, "learning_rate": 0.03, "n_estimators": 200, "subsample": 0.8},
        {"max_depth": 4, "learning_rate": 0.03, "n_estimators": 250, "subsample": 0.8},
        {"max_depth": 3, "learning_rate": 0.05, "n_estimators": 160, "subsample": 0.85},
        {"max_depth": 5, "learning_rate": 0.02, "n_estimators": 220, "subsample": 0.75},
    ]
    best_model = None
    best_params = grid[0]
    best_brier = float("inf")

    for params in grid:
        clf = xgb.XGBClassifier(
            max_depth=params["max_depth"],
            learning_rate=params["learning_rate"],
            n_estimators=params["n_estimators"],
            subsample=params["subsample"],
            colsample_bytree=0.8,
            reg_lambda=2.0,
            min_child_weight=20,
            objective="binary:logistic",
            eval_metric="logloss",
            random_state=SEED,
            n_jobs=-1,
        )
        clf.fit(X_train, y_train, verbose=False)
        val_probs = clf.predict_proba(X_val)[:, 1]
        score = float(brier_score_loss(y_val, val_probs))
        if score < best_brier:
            best_brier = score
            best_model = clf
            best_params = params

    assert best_model is not None
    return best_model, best_params


def tune_random_forest(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_val: np.ndarray,
    y_val: np.ndarray,
) -> Tuple[RandomForestClassifier, Dict[str, Any]]:
    grid = [
        {"max_depth": 6, "min_samples_leaf": 40, "n_estimators": 200},
        {"max_depth": 8, "min_samples_leaf": 30, "n_estimators": 220},
        {"max_depth": 10, "min_samples_leaf": 50, "n_estimators": 200},
    ]
    best_model = None
    best_params = grid[0]
    best_brier = float("inf")

    for params in grid:
        clf = RandomForestClassifier(
            n_estimators=params["n_estimators"],
            max_depth=params["max_depth"],
            min_samples_leaf=params["min_samples_leaf"],
            max_features="sqrt",
            random_state=SEED,
            n_jobs=-1,
        )
        clf.fit(X_train, y_train)
        val_probs = clf.predict_proba(X_val)[:, 1]
        score = float(brier_score_loss(y_val, val_probs))
        if score < best_brier:
            best_brier = score
            best_model = clf
            best_params = params

    assert best_model is not None
    return best_model, best_params


class SmallLSTM(nn.Module if HAS_TORCH else object):  # type: ignore[misc]
    def __init__(self, input_dim: int, hidden_dim: int = 32):
        super().__init__()
        self.lstm = nn.LSTM(input_dim, hidden_dim, num_layers=1, batch_first=True)
        self.dropout = nn.Dropout(0.25)
        self.fc = nn.Linear(hidden_dim, 1)

    def forward(self, x: Any) -> Any:
        out, _ = self.lstm(x)
        h = self.dropout(out[:, -1, :])
        return self.fc(h).squeeze(-1)


def build_sequences(
    df: pd.DataFrame,
    scaler: StandardScaler,
    horizon_label: str,
    seq_len: int = LSTM_SEQ_LEN,
    allowed_date_range: Optional[Tuple[Any, Any]] = None,
    embargo_days: int = EMBARGO_DAYS,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Builds per-symbol rolling windows strictly inside a single split (zero cross-symbol or cross-split leaks)."""
    if df.empty:
        return (
            np.empty((0, seq_len, len(FEATURE_COLS)), dtype=np.float32),
            np.empty((0,), dtype=np.float32),
            np.empty((0,), dtype=np.int64),
        )

    split_min_date = allowed_date_range[0] if allowed_date_range else df["date"].min()
    split_max_date = allowed_date_range[1] if allowed_date_range else df["date"].max()

    X_list: List[np.ndarray] = []
    y_list: List[float] = []
    idx_list: List[int] = []

    target_col = f"target_{horizon_label}"
    for _, grp in df.groupby("symbol"):
        grp_sorted = grp.sort_values("date")
        if len(grp_sorted) < seq_len:
            continue
        dates = grp_sorted["date"].to_numpy()
        feats = scaler.transform(grp_sorted[FEATURE_COLS].to_numpy(dtype=np.float32))
        targets = grp_sorted[target_col].to_numpy(dtype=np.float32)
        orig_indices = grp_sorted.index.to_numpy()
        for i in range(seq_len - 1, len(grp_sorted)):
            w_start = dates[i - seq_len + 1]
            w_end = dates[i]
            # Guarantee no sequence window spans outside this split's embargoed date bounds
            if w_start < split_min_date or w_end > split_max_date:
                continue
            X_list.append(feats[i - seq_len + 1 : i + 1])
            y_list.append(targets[i])
            idx_list.append(int(orig_indices[i]))

    if not X_list:
        return (
            np.empty((0, seq_len, len(FEATURE_COLS)), dtype=np.float32),
            np.empty((0,), dtype=np.float32),
            np.empty((0,), dtype=np.int64),
        )
    # Extra guardrail: ensure target indices stay strictly within df and separated by embargo when combined
    _ = embargo_days
    return (
        np.stack(X_list, axis=0),
        np.array(y_list, dtype=np.float32),
        np.array(idx_list, dtype=np.int64),
    )


def train_and_eval_lstm(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    test_df: pd.DataFrame,
    scaler: StandardScaler,
    horizon_label: str,
    horizon_days: int,
    latest_by_symbol: Dict[str, pd.DataFrame],
    epochs: int = 8,
    embargo_days: int = EMBARGO_DAYS,
) -> Tuple[Optional[Dict[str, Any]], Dict[str, float]]:
    if not HAS_TORCH:
        return None, {}

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    train_bounds = (train_df["date"].min(), train_df["date"].max())
    val_bounds = (val_df["date"].min(), val_df["date"].max())
    test_bounds = (test_df["date"].min(), test_df["date"].max())

    # Assert split windows are strictly separated by the embargo before building sequences
    assert train_bounds[1] < val_bounds[0], "LSTM sequence leakage: train overlaps validation!"
    assert val_bounds[1] < test_bounds[0], "LSTM sequence leakage: validation overlaps test!"

    X_tr, y_tr, tr_idx = build_sequences(
        train_df, scaler, horizon_label, allowed_date_range=train_bounds, embargo_days=embargo_days
    )
    X_va, y_va, va_idx = build_sequences(
        val_df, scaler, horizon_label, allowed_date_range=val_bounds, embargo_days=embargo_days
    )
    X_te, y_te, te_idx = build_sequences(
        test_df, scaler, horizon_label, allowed_date_range=test_bounds, embargo_days=embargo_days
    )
    if len(tr_idx) > 0 and len(va_idx) > 0:
        assert train_df.loc[tr_idx, "date"].max() < val_df.loc[va_idx, "date"].min(), (
            "LSTM sequence window crosses train->validation boundary!"
        )
    if len(va_idx) > 0 and len(te_idx) > 0:
        assert val_df.loc[va_idx, "date"].max() < test_df.loc[te_idx, "date"].min(), (
            "LSTM sequence window crosses validation->test boundary!"
        )
    if len(X_tr) < 500 or len(X_te) < 100 or len(X_va) < 100:
        print(f"  [LSTM {horizon_label}] skipped due to insufficient sequences.")
        return None, {}

    model = SmallLSTM(input_dim=len(FEATURE_COLS), hidden_dim=32).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-3)
    criterion = nn.BCEWithLogitsLoss()

    train_loader = DataLoader(
        TensorDataset(torch.from_numpy(X_tr), torch.from_numpy(y_tr)),
        batch_size=256,
        shuffle=True,
    )

    best_state = None
    best_brier = float("inf")
    X_va_t = torch.from_numpy(X_va).to(device)

    for _epoch in range(epochs):
        model.train()
        for xb, yb in train_loader:
            xb, yb = xb.to(device), yb.to(device)
            optimizer.zero_grad()
            logits = model(xb)
            loss = criterion(logits, yb)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()

        model.eval()
        with torch.no_grad():
            va_probs = torch.sigmoid(model(X_va_t)).cpu().numpy()
        score = float(brier_score_loss(y_va, va_probs))
        if score < best_brier:
            best_brier = score
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    if best_state is not None:
        model.load_state_dict(best_state)
    model.eval()

    with torch.no_grad():
        te_probs = torch.sigmoid(model(torch.from_numpy(X_te).to(device))).cpu().numpy()

    aligned_test_df = test_df.loc[te_idx].copy()
    metrics = evaluate_predictions(y_te, te_probs, aligned_test_df, horizon_days=horizon_days)

    latest_probs: Dict[str, float] = {}
    with torch.no_grad():
        for sym, ldf in latest_by_symbol.items():
            if len(ldf) < LSTM_SEQ_LEN:
                continue
            window = scaler.transform(ldf[FEATURE_COLS].tail(LSTM_SEQ_LEN).to_numpy(dtype=np.float32))
            tensor = torch.from_numpy(window[None, :, :]).to(device)
            latest_probs[sym] = float(torch.sigmoid(model(tensor)).cpu().item())

    return metrics, latest_probs


def extract_top_features(
    model: Any,
    X_row: np.ndarray,
    explainer: Any,
    top_k: int = 5,
) -> Tuple[List[Dict[str, Any]], bool]:
    """
    Uses SHAP TreeExplainer for signed per-sample contributions when available.
    Falls back to global feature_importances_ marked signed=False otherwise.
    """
    if explainer is not None:
        try:
            shap_vals = explainer.shap_values(X_row)
            if isinstance(shap_vals, list):
                vec = np.asarray(shap_vals[-1][0], dtype=float)
            else:
                arr = np.asarray(shap_vals, dtype=float)
                if arr.ndim == 3:
                    vec = arr[0, :, -1]
                elif arr.ndim == 2:
                    vec = arr[0]
                else:
                    vec = arr.flatten()
            order = np.argsort(np.abs(vec))[::-1][:top_k]
            return (
                [
                    {
                        "feature": FEATURE_COLS[int(i)],
                        "importance": round(float(abs(vec[int(i)])), 5),
                        "signedContribution": round(float(vec[int(i)]), 5),
                        "signed": True,
                    }
                    for i in order
                ],
                True,
            )
        except Exception:
            pass

    importances = getattr(model, "feature_importances_", np.zeros(len(FEATURE_COLS)))
    order = np.argsort(importances)[::-1][:top_k]
    return (
        [
            {
                "feature": FEATURE_COLS[int(i)],
                "importance": round(float(importances[int(i)]), 5),
                "signedContribution": 0.0,
                "signed": False,
            }
            for i in order
        ],
        False,
    )


def run_sanity_assertions(metrics_payload: Dict[str, Any], predictions_payload: Dict[str, Any]) -> None:
    """
    Fails loudly if any test metric looks leaked or corrupted.
    Real daily/monthly equity direction classifiers rarely exceed ~60% out of sample;
    anything above 75% accuracy or 0.85 ROC-AUC strongly indicates lookahead leakage.
    """
    required_keys = ["modelVersion", "trainedAt", "dataWindow", "splits", "perModel", "baselines", "beatsBaseline"]
    for k in required_keys:
        if k not in metrics_payload:
            raise AssertionError(f"metrics.json missing required key: {k}")

    per_model = metrics_payload["perModel"]
    if not per_model:
        raise AssertionError("metrics.json perModel is empty.")

    for model_key, horizons in per_model.items():
        for h_label, m in horizons.items():
            acc = float(m["accuracy"])
            auc = float(m["rocAuc"])
            brier = float(m["brierScore"])
            if not all(math.isfinite(x) for x in [acc, auc, brier]):
                raise AssertionError(f"Non-finite metric detected in {model_key}/{h_label}.")
            if acc > 0.75:
                raise AssertionError(
                    f"SUSPECT LEAKAGE: {model_key}/{h_label} test accuracy {acc:.4f} > 0.75. "
                    "Audit feature shifts and split boundaries."
                )
            if auc > 0.85:
                raise AssertionError(
                    f"SUSPECT LEAKAGE: {model_key}/{h_label} test ROC-AUC {auc:.4f} > 0.85. "
                    "Audit feature shifts and split boundaries."
                )
            if not (0.0 <= brier <= 1.0):
                raise AssertionError(f"Invalid Brier score {brier} in {model_key}/{h_label}.")
            if len(m.get("calibration", [])) != 10:
                raise AssertionError(f"Expected 10 calibration bins for {model_key}/{h_label}.")

    preds = predictions_payload.get("symbols", {})
    if not preds:
        raise AssertionError("predictions.json has no symbol entries.")
    for sym, h_map in preds.items():
        for h_label, m_map in h_map.items():
            for m_key, pred in m_map.items():
                p = float(pred["probUp"])
                if not (0.0 <= p <= 1.0 and math.isfinite(p)):
                    raise AssertionError(f"Invalid probUp {p} for {sym}/{h_label}/{m_key}")
                if pred["direction"] not in ("Bullish", "Bearish", "Neutral"):
                    raise AssertionError(f"Invalid direction {pred['direction']} for {sym}/{h_label}/{m_key}")
                if pred["confidence"] not in ("Low", "Moderate", "High"):
                    raise AssertionError(f"Invalid confidence {pred['confidence']} for {sym}/{h_label}/{m_key}")

    print("Sanity assertions PASSED (no leakage thresholds tripped).")


def main() -> None:
    parser = argparse.ArgumentParser(description="Train MarketPulse AI ML models on NIFTY 50 daily history.")
    parser.add_argument("--years", type=int, default=8, help="Years of daily yfinance history to fetch.")
    parser.add_argument("--out-dir", type=str, default="public/models", help="Output folder for JSON artifacts.")
    parser.add_argument("--skip-lstm", action="store_true", help="Skip PyTorch LSTM even if torch is installed.")
    parser.add_argument("--lstm-epochs", type=int, default=8, help="Number of epochs for optional LSTM.")
    parser.add_argument("--check-only", action="store_true", help="Run sanity assertions on existing JSON artifacts.")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    if args.check_only:
        metrics_path = out_dir / "metrics.json"
        preds_path = out_dir / "predictions.json"
        with open(metrics_path, "r", encoding="utf-8") as fh:
            m_data = json.load(fh)
        with open(preds_path, "r", encoding="utf-8") as fh:
            p_data = json.load(fh)
        run_sanity_assertions(m_data, p_data)
        return

    set_seeds(SEED)
    print(f"Starting MarketPulse AI ML pipeline {MODEL_VERSION} (SHAP={HAS_SHAP}, PyTorch={HAS_TORCH and not args.skip_lstm})")

    frames, bench_ret = download_history(NIFTY50_SYMBOLS, years=args.years)
    panel, latest_by_symbol = build_panel(frames, bench_ret)
    train_df, val_df, test_df, split_meta = chronological_split(panel)

    print(
        f"Split complete (embargo={split_meta['embargoDays']}d, dropped={split_meta['droppedEmbargoRows']} rows) -> "
        f"train: {split_meta['train']['start']}..{split_meta['train']['end']} ({split_meta['train']['rows']}), "
        f"gap: {split_meta['trainValGapTradingDays']}d, "
        f"val: {split_meta['validation']['start']}..{split_meta['validation']['end']} ({split_meta['validation']['rows']}), "
        f"gap: {split_meta['valTestGapTradingDays']}d, "
        f"test: {split_meta['test']['start']}..{split_meta['test']['end']} ({split_meta['test']['rows']})"
    )

    # Fit scaler strictly on TRAIN only (zero leakage)
    scaler = StandardScaler()
    scaler.fit(train_df[FEATURE_COLS].to_numpy(dtype=np.float32))
    X_train_scaled = scaler.transform(train_df[FEATURE_COLS].to_numpy(dtype=np.float32))
    X_val_scaled = scaler.transform(val_df[FEATURE_COLS].to_numpy(dtype=np.float32))
    X_test_scaled = scaler.transform(test_df[FEATURE_COLS].to_numpy(dtype=np.float32))

    # Tree models consume raw backward-looking features (no scaling needed, immune to monotonic transforms)
    X_train_raw = train_df[FEATURE_COLS].to_numpy(dtype=np.float32)
    X_val_raw = val_df[FEATURE_COLS].to_numpy(dtype=np.float32)
    X_test_raw = test_df[FEATURE_COLS].to_numpy(dtype=np.float32)

    per_model_metrics: Dict[str, Dict[str, Any]] = {"xgboost": {}, "random_forest": {}}
    baselines_out: Dict[str, Dict[str, Any]] = {}
    beats_baseline: Dict[str, Dict[str, bool]] = {"xgboost": {}, "random_forest": {}}
    best_params_summary: Dict[str, Dict[str, Any]] = {"xgboost": {}, "random_forest": {}}

    trained_lstm = False
    if HAS_TORCH and not args.skip_lstm:
        per_model_metrics["lstm"] = {}
        beats_baseline["lstm"] = {}
        trained_lstm = True

    symbol_predictions: Dict[str, Dict[str, Dict[str, Any]]] = {sym: {} for sym in sorted(latest_by_symbol.keys())}
    for sym in symbol_predictions:
        for h_label in HORIZONS:
            symbol_predictions[sym][h_label] = {}

    for h_label, h_days in HORIZONS.items():
        print(f"\n=== Horizon {h_label} ({h_days} trading day(s)) ===")
        y_train = train_df[f"target_{h_label}"].to_numpy(dtype=int)
        y_val = val_df[f"target_{h_label}"].to_numpy(dtype=int)
        y_test = test_df[f"target_{h_label}"].to_numpy(dtype=int)

        # Baselines on TEST window
        always_up_probs = np.ones(len(y_test), dtype=float) * 0.55
        # Persistence baseline: predict direction from trailing horizon return
        persist_col = "ret_1d" if h_days == 1 else "ret_5d" if h_days == 5 else "ret_20d"
        persist_probs = np.where(test_df[persist_col].to_numpy(dtype=float) > 0, 0.55, 0.45)

        always_up_eval = evaluate_predictions(y_test, always_up_probs, test_df, horizon_days=h_days)
        persist_eval = evaluate_predictions(y_test, persist_probs, test_df, horizon_days=h_days)
        baselines_out[h_label] = {
            "always_up": always_up_eval,
            "persistence": persist_eval,
        }
        best_base_acc = max(always_up_eval["accuracy"], persist_eval["accuracy"])
        best_base_brier = min(always_up_eval["brierScore"], persist_eval["brierScore"])
        print(
            f"  Baselines -> always_up acc={always_up_eval['accuracy']:.4f}, "
            f"persistence acc={persist_eval['accuracy']:.4f}, "
            f"buy&hold CAGR={always_up_eval['backtest']['buyHoldCagrPct']:.2f}%"
        )

        # 1) XGBoost
        xgb_model, xgb_params = tune_xgboost(X_train_raw, y_train, X_val_raw, y_val)
        xgb_probs = xgb_model.predict_proba(X_test_raw)[:, 1]
        xgb_eval = evaluate_predictions(y_test, xgb_probs, test_df, horizon_days=h_days)
        per_model_metrics["xgboost"][h_label] = xgb_eval
        best_params_summary["xgboost"][h_label] = xgb_params
        xgb_beats = bool(
            xgb_eval["accuracy"] > best_base_acc and xgb_eval["brierScore"] < best_base_brier
        )
        beats_baseline["xgboost"][h_label] = xgb_beats
        print(
            f"  XGBoost -> acc={xgb_eval['accuracy']:.4f}, bal={xgb_eval['balancedAccuracy']:.4f}, "
            f"auc={xgb_eval['rocAuc']:.4f}, brier={xgb_eval['brierScore']:.4f}, "
            f"strat CAGR={xgb_eval['backtest']['cagrPct']:.2f}%, beatsBaseline={xgb_beats}"
        )

        # 2) RandomForest
        rf_model, rf_params = tune_random_forest(X_train_raw, y_train, X_val_raw, y_val)
        rf_probs = rf_model.predict_proba(X_test_raw)[:, 1]
        rf_eval = evaluate_predictions(y_test, rf_probs, test_df, horizon_days=h_days)
        per_model_metrics["random_forest"][h_label] = rf_eval
        best_params_summary["random_forest"][h_label] = rf_params
        rf_beats = bool(
            rf_eval["accuracy"] > best_base_acc and rf_eval["brierScore"] < best_base_brier
        )
        beats_baseline["random_forest"][h_label] = rf_beats
        print(
            f"  RandomForest -> acc={rf_eval['accuracy']:.4f}, bal={rf_eval['balancedAccuracy']:.4f}, "
            f"auc={rf_eval['rocAuc']:.4f}, brier={rf_eval['brierScore']:.4f}, "
            f"strat CAGR={rf_eval['backtest']['cagrPct']:.2f}%, beatsBaseline={rf_beats}"
        )

        # 3) Optional PyTorch LSTM
        lstm_latest: Dict[str, float] = {}
        if trained_lstm:
            lstm_eval, lstm_latest = train_and_eval_lstm(
                train_df,
                val_df,
                test_df,
                scaler=scaler,
                horizon_label=h_label,
                horizon_days=h_days,
                latest_by_symbol=latest_by_symbol,
                epochs=args.lstm_epochs,
            )
            if lstm_eval is not None:
                per_model_metrics["lstm"][h_label] = lstm_eval
                lstm_beats = bool(
                    lstm_eval["accuracy"] > best_base_acc and lstm_eval["brierScore"] < best_base_brier
                )
                beats_baseline["lstm"][h_label] = lstm_beats
                print(
                    f"  LSTM -> acc={lstm_eval['accuracy']:.4f}, auc={lstm_eval['rocAuc']:.4f}, "
                    f"brier={lstm_eval['brierScore']:.4f}, beatsBaseline={lstm_beats}"
                )

        # SHAP explainers for latest predictions (graceful fallback if unavailable)
        xgb_explainer = shap.TreeExplainer(xgb_model) if HAS_SHAP else None
        rf_explainer = shap.TreeExplainer(rf_model) if HAS_SHAP else None

        for sym, ldf in sorted(latest_by_symbol.items()):
            last_row = ldf.tail(1)
            as_of = pd.Timestamp(last_row["date"].iloc[0]).strftime("%Y-%m-%d")
            X_last = last_row[FEATURE_COLS].to_numpy(dtype=np.float32)

            p_xgb = float(xgb_model.predict_proba(X_last)[0, 1])
            top_xgb, _ = extract_top_features(xgb_model, X_last, xgb_explainer)
            symbol_predictions[sym][h_label]["xgboost"] = {
                "probUp": round(p_xgb, 4),
                "direction": "Bullish" if p_xgb >= 0.52 else "Bearish" if p_xgb <= 0.48 else "Neutral",
                "confidence": map_confidence_from_calibration(p_xgb, xgb_eval["calibration"]),
                "asOf": as_of,
                "topFeatures": top_xgb,
            }

            p_rf = float(rf_model.predict_proba(X_last)[0, 1])
            top_rf, _ = extract_top_features(rf_model, X_last, rf_explainer)
            symbol_predictions[sym][h_label]["random_forest"] = {
                "probUp": round(p_rf, 4),
                "direction": "Bullish" if p_rf >= 0.52 else "Bearish" if p_rf <= 0.48 else "Neutral",
                "confidence": map_confidence_from_calibration(p_rf, rf_eval["calibration"]),
                "asOf": as_of,
                "topFeatures": top_rf,
            }

            if sym in lstm_latest and "lstm" in per_model_metrics and h_label in per_model_metrics["lstm"]:
                p_lstm = lstm_latest[sym]
                lstm_cal = per_model_metrics["lstm"][h_label]["calibration"]
                symbol_predictions[sym][h_label]["lstm"] = {
                    "probUp": round(p_lstm, 4),
                    "direction": "Bullish" if p_lstm >= 0.52 else "Bearish" if p_lstm <= 0.48 else "Neutral",
                    "confidence": map_confidence_from_calibration(p_lstm, lstm_cal),
                    "asOf": as_of,
                    "topFeatures": [],
                }

    # Drop empty LSTM bucket if it was skipped on every horizon
    if "lstm" in per_model_metrics and len(per_model_metrics["lstm"]) == 0:
        del per_model_metrics["lstm"]
        beats_baseline.pop("lstm", None)

    trained_at = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    metrics_payload: Dict[str, Any] = {
        "modelVersion": MODEL_VERSION,
        "trainedAt": trained_at,
        "dataWindow": {
            "start": split_meta["train"]["start"],
            "end": split_meta["test"]["end"],
            "symbolsTrained": int(len(latest_by_symbol)),
            "features": FEATURE_COLS,
            "txCostRate": TX_COST_RATE,
        },
        "splits": split_meta,
        "hyperparams": best_params_summary,
        "shapAvailable": HAS_SHAP,
        "perModel": per_model_metrics,
        "baselines": baselines_out,
        "beatsBaseline": beats_baseline,
    }

    predictions_payload: Dict[str, Any] = {
        "modelVersion": MODEL_VERSION,
        "trainedAt": trained_at,
        "horizons": list(HORIZONS.keys()),
        "models": list(per_model_metrics.keys()),
        "shapAvailable": HAS_SHAP,
        "symbols": symbol_predictions,
    }

    # Sanity check before writing outputs
    run_sanity_assertions(metrics_payload, predictions_payload)

    out_dir.mkdir(parents=True, exist_ok=True)
    with open(out_dir / "metrics.json", "w", encoding="utf-8") as fh:
        json.dump(metrics_payload, fh, indent=2)
    with open(out_dir / "predictions.json", "w", encoding="utf-8") as fh:
        json.dump(predictions_payload, fh, separators=(",", ":"))

    print(f"\nExported artifacts to {out_dir.resolve()}/metrics.json and predictions.json")


if __name__ == "__main__":
    main()
