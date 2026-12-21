import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Link2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePaper } from '../../context/PaperContext';
import { useApp } from '../../context/AppContext';
import { useMlArtifacts } from '../../hooks/useMlArtifacts';
import {
  getModelConsensus,
  getPredictions,
  getStockDetails,
  getStockList,
} from '../../services/marketService';
import type { PredictionHorizon } from '../../types/market';
import {
  deriveForecastConfidencePct,
  derivePositions,
  validatePaperOrder,
  type PaperQuoteSource,
  type PaperSide,
} from '../../utils/paper';
import { formatINR } from '../../utils/formatters';
import { useMotionEnabled } from '../motion/MotionPrimitives';

const HORIZONS: PredictionHorizon[] = ['1D', '1W', '1M', '3M'];

function sourceTone(src: PaperQuoteSource): string {
  if (src === 'live') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  }
  if (src === 'delayed') {
    return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  }
  return 'border-slate-300 bg-slate-100 text-slate-700 dark:border-[rgba(155,177,215,0.22)] dark:bg-[#131E33] dark:text-[#A5B1C7]';
}

export const PaperOrderDrawer: React.FC = () => {
  const {
    state,
    drawerRequest,
    closeOrderTicket,
    latestPrices,
    quoteSourceLabel,
    placeOrder,
  } = usePaper();
  const { preferences } = useApp();
  const mlState = useMlArtifacts();
  const motionEnabled = useMotionEnabled();
  const navigate = useNavigate();

  const stocks = useMemo(() => getStockList(), [latestPrices]);
  const [symbol, setSymbol] = useState('INFY');
  const [side, setSide] = useState<PaperSide>('BUY');
  const [quantityInput, setQuantityInput] = useState('1');
  const [attachForecast, setAttachForecast] = useState(true);
  const [horizon, setHorizon] = useState<PredictionHorizon>(preferences.defaultHorizon);
  const [submitErrors, setSubmitErrors] = useState<string[]>([]);
  const [lastFilledId, setLastFilledId] = useState<string | null>(null);

  useEffect(() => {
    if (drawerRequest) {
      setSymbol(drawerRequest.symbol.toUpperCase());
      setSide(drawerRequest.side);
      setQuantityInput(String(drawerRequest.quantity ?? 1));
      setHorizon(preferences.defaultHorizon);
      setSubmitErrors([]);
      setLastFilledId(null);
    }
  }, [drawerRequest, preferences.defaultHorizon]);

  useEffect(() => {
    if (!drawerRequest) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeOrderTicket();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerRequest, closeOrderTicket]);

  const details = useMemo(() => getStockDetails(symbol), [symbol, latestPrices]);
  const stock = details.stock;
  const spotPrice = stock.price;
  const quoteSource: PaperQuoteSource =
    details.meta.source === 'live'
      ? 'live'
      : details.meta.source === 'delayed'
        ? 'delayed'
        : quoteSourceLabel;

  const parsedQty = quantityInput.trim() === '' ? NaN : Number(quantityInput);

  const currentHolding = useMemo(() => {
    const derived = derivePositions(state.orders, latestPrices);
    return derived.positions.find((p) => p.symbol === stock.symbol)?.quantity ?? 0;
  }, [state.orders, latestPrices, stock.symbol]);

  const validation = useMemo(
    () =>
      validatePaperOrder({
        state,
        symbol: stock.symbol,
        side,
        quantity: parsedQty,
        spotPrice,
        latestPrices,
      }),
    [state, stock.symbol, side, parsedQty, spotPrice, latestPrices]
  );

  const volForecast = useMemo(
    () => getPredictions(stock.symbol, horizon),
    [stock.symbol, horizon, spotPrice]
  );

  const modelConsensus = useMemo(
    () => getModelConsensus(stock.symbol, horizon),
    [stock.symbol, horizon, mlState.status, mlState.trainedAt]
  );

  const forecastSnapshot = useMemo(() => {
    const probUp = modelConsensus.consensusProbUp ?? volForecast.directionalProbability / 100;
    const direction = modelConsensus.consensusDirection ?? volForecast.predictedDirection;
    const confidence = modelConsensus.consensusConfidence ?? volForecast.confidenceTier;
    const isMl = modelConsensus.available && modelConsensus.source !== 'baseline';
    const modelId = isMl
      ? modelConsensus.source === 'ml-stale'
        ? 'ml-consensus-stale'
        : 'ml-consensus-v1'
      : 'rule-baseline-v1';
    const modelLabel = isMl
      ? modelConsensus.source === 'ml-stale'
        ? 'ML Ensemble (Stale)'
        : 'ML Ensemble'
      : 'Rule Baseline';
    return {
      direction,
      probUp,
      confidence,
      statedConfidencePct: deriveForecastConfidencePct(probUp, volForecast.directionalProbability),
      horizon,
      rangeLow: volForecast.expectedLow,
      rangeHigh: volForecast.expectedHigh,
      modelId,
      modelLabel,
      source: modelConsensus.source,
    };
  }, [modelConsensus, volForecast, horizon]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitErrors([]);
    const res = placeOrder({
      symbol: stock.symbol,
      side,
      quantity: parsedQty,
      spotPrice,
      source: quoteSource,
      attachForecast: attachForecast ? forecastSnapshot : null,
    });
    if (!res.ok) {
      setSubmitErrors(res.errors);
      return;
    }
    setLastFilledId(res.order.id);
  };

  const activeErrors = submitErrors.length > 0 ? submitErrors : validation.errors;

  return (
    <AnimatePresence>
      {drawerRequest && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Paper trading order ticket"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeOrderTicket}
            className="fixed inset-0 bg-[#070A12]/70 backdrop-blur-xs"
          />

          <motion.aside
            initial={motionEnabled ? { x: '100%' } : { opacity: 0 }}
            animate={motionEnabled ? { x: 0 } : { opacity: 1 }}
            exit={motionEnabled ? { x: '100%' } : { opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[rgba(11,16,32,0.12)] bg-white shadow-2xl dark:border-[rgba(155,177,215,0.16)] dark:bg-[#0B1020]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[rgba(11,16,32,0.09)] px-5 py-3.5 dark:border-[rgba(155,177,215,0.12)]">
              <div>
                <h2 className="font-display text-base font-bold text-[#0A1020] dark:text-[#F5F7FF]">
                  Paper Order Ticket
                </h2>
                <p className="text-[11px] text-[#6E7D96] dark:text-[#A5B1C7]">
                  Simulated money and simulated fills
                </p>
              </div>
              <button
                type="button"
                onClick={closeOrderTicket}
                aria-label="Close order ticket"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[rgba(11,16,32,0.12)] text-[#465570] hover:bg-[#EDF2FA] dark:border-[rgba(155,177,215,0.15)] dark:text-[#A5B1C7] dark:hover:bg-[#131E33]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              noValidate
              className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4"
            >
              {/* Side Switch */}
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#EDF2FA] p-1 dark:bg-[#131E33]">
                <button
                  type="button"
                  onClick={() => {
                    setSide('BUY');
                    setSubmitErrors([]);
                    setLastFilledId(null);
                  }}
                  className={`flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors ${
                    side === 'BUY'
                      ? 'bg-[#3478F6] text-white shadow-xs'
                      : 'text-[#465570] hover:text-[#0A1020] dark:text-[#A5B1C7] dark:hover:text-[#F5F7FF]'
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  Buy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSide('SELL');
                    setSubmitErrors([]);
                    setLastFilledId(null);
                  }}
                  className={`flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors ${
                    side === 'SELL'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-[#465570] hover:text-[#0A1020] dark:text-[#A5B1C7] dark:hover:text-[#F5F7FF]'
                  }`}
                >
                  <TrendingDown className="h-3.5 w-3.5" />
                  Sell
                </button>
              </div>

              {/* Symbol & Price */}
              <div className="space-y-1.5">
                <label
                  htmlFor="paper-symbol-select"
                  className="block text-[11px] font-semibold tracking-wide text-[#465570] uppercase dark:text-[#A5B1C7]"
                >
                  Instrument (NSE)
                </label>
                <select
                  id="paper-symbol-select"
                  value={stock.symbol}
                  onChange={(e) => {
                    setSymbol(e.target.value);
                    setSubmitErrors([]);
                    setLastFilledId(null);
                  }}
                  className="h-10 w-full rounded-lg border border-[rgba(11,16,32,0.14)] bg-white px-3 text-sm font-medium text-[#0A1020] focus:border-[#3478F6] focus:outline-none dark:border-[rgba(155,177,215,0.18)] dark:bg-[#10182B] dark:text-[#F5F7FF]"
                >
                  {stocks.map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol} ({s.name})
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono-tabular font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                    Latest quote: {formatINR(spotPrice)}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase ${sourceTone(quoteSource)}`}
                  >
                    Source: {quoteSource}
                  </span>
                </div>
              </div>

              {/* Quantity */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="paper-qty-input"
                    className="text-[11px] font-semibold tracking-wide text-[#465570] uppercase dark:text-[#A5B1C7]"
                  >
                    Quantity (Shares)
                  </label>
                  <span className="font-mono-tabular text-[11px] text-[#6E7D96] dark:text-[#A5B1C7]">
                    Held: {currentHolding} sh
                  </span>
                </div>
                <input
                  id="paper-qty-input"
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  value={quantityInput}
                  onChange={(e) => {
                    setQuantityInput(e.target.value);
                    setSubmitErrors([]);
                    setLastFilledId(null);
                  }}
                  className="h-10 w-full rounded-lg border border-[rgba(11,16,32,0.14)] bg-white px-3 font-mono-tabular text-sm font-semibold text-[#0A1020] focus:border-[#3478F6] focus:outline-none dark:border-[rgba(155,177,215,0.18)] dark:bg-[#10182B] dark:text-[#F5F7FF]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[1, 5, 10, 25, 50].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setQuantityInput(String(preset));
                        setSubmitErrors([]);
                      }}
                      className="cursor-pointer rounded border border-[rgba(11,16,32,0.12)] px-2 py-0.5 font-mono-tabular text-[11px] text-[#465570] hover:border-[#3478F6]/50 hover:text-[#3478F6] dark:border-[rgba(155,177,215,0.16)] dark:text-[#A5B1C7] dark:hover:text-[#4CA5FF]"
                    >
                      {preset}
                    </button>
                  ))}
                  {side === 'SELL' && currentHolding > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuantityInput(String(currentHolding));
                        setSubmitErrors([]);
                      }}
                      className="cursor-pointer rounded border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-rose-700 dark:text-rose-300"
                    >
                      All ({currentHolding})
                    </button>
                  )}
                </div>
              </div>

              {/* Fill Preview */}
              <div className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-[#F7F9FC] p-3.5 text-xs dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-[#465570] dark:text-[#A5B1C7]">
                  <span>Estimated Fill & Fees</span>
                  <span className="font-mono-tabular text-[10px] uppercase">{quoteSource}</span>
                </div>
                <dl className="space-y-1.5 font-mono-tabular text-[12px]">
                  <div className="flex justify-between">
                    <dt className="text-[#6E7D96] dark:text-[#A5B1C7]">
                      Est. fill ({state.settings.slippagePct}% slip)
                    </dt>
                    <dd className="font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                      {validation.preview ? formatINR(validation.preview.fillPrice) : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#6E7D96] dark:text-[#A5B1C7]">
                      Brokerage ({state.settings.brokeragePct}%)
                    </dt>
                    <dd className="text-[#0A1020] dark:text-[#F5F7FF]">
                      {validation.preview ? formatINR(validation.preview.brokerageFee) : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#6E7D96] dark:text-[#A5B1C7]">Slippage cost</dt>
                    <dd className="text-[#0A1020] dark:text-[#F5F7FF]">
                      {validation.preview ? formatINR(validation.preview.slippageCost) : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-[rgba(11,16,32,0.08)] pt-1.5 font-semibold dark:border-[rgba(155,177,215,0.12)]">
                    <dt className="text-[#465570] dark:text-[#A5B1C7]">
                      {side === 'BUY' ? 'Total debit' : 'Est. proceeds'}
                    </dt>
                    <dd className="text-[#0A1020] dark:text-[#F5F7FF]">
                      {validation.preview
                        ? formatINR(Math.abs(validation.preview.cashDelta))
                        : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <dt className="text-[#6E7D96] dark:text-[#A5B1C7]">Available cash</dt>
                    <dd className="text-[#0A1020] dark:text-[#F5F7FF]">{formatINR(state.cash)}</dd>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <dt className="text-[#6E7D96] dark:text-[#A5B1C7]">
                      Post-trade position % (max {state.settings.maxPositionPct}%)
                    </dt>
                    <dd
                      className={
                        validation.projectedPositionPct !== null &&
                        validation.projectedPositionPct > state.settings.maxPositionPct
                          ? 'font-semibold text-rose-600 dark:text-rose-400'
                          : 'text-[#0A1020] dark:text-[#F5F7FF]'
                      }
                    >
                      {validation.projectedPositionPct !== null
                        ? `${validation.projectedPositionPct.toFixed(1)}%`
                        : 'N/A'}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Optional Forecast Link (Neon Pink AI Layer) */}
              <div className="rounded-xl border border-[#F16BC8]/35 bg-[#F16BC8]/[0.06] p-3.5 dark:bg-[#191124]">
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={attachForecast}
                    onChange={(e) => setAttachForecast(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#F16BC8]"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B41E8A] dark:text-[#F16BC8]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Attach current forecast to ledger
                    </span>
                    <p className="mt-0.5 text-[11px] text-[#465570] dark:text-[#A5B1C7]">
                      Records an immutable forecast snapshot scored when the horizon matures.
                    </p>
                  </div>
                </label>

                {attachForecast && (
                  <div className="mt-3 space-y-2 border-t border-[#F16BC8]/20 pt-2.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#465570] dark:text-[#A5B1C7]">
                        Horizon
                      </span>
                      <div className="flex gap-1">
                        {HORIZONS.map((h) => (
                          <button
                            key={h}
                            type="button"
                            onClick={() => setHorizon(h)}
                            className={`cursor-pointer rounded px-2 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                              horizon === h
                                ? 'bg-[#F16BC8] text-white'
                                : 'bg-white text-[#465570] dark:bg-[#10182B] dark:text-[#A5B1C7]'
                            }`}
                          >
                            {h}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono-tabular text-[#0A1020] dark:text-[#F5F7FF]">
                      <span className="text-[#6E7D96] dark:text-[#A5B1C7]">Model</span>
                      <span className="text-right font-semibold">{forecastSnapshot.modelLabel}</span>
                      <span className="text-[#6E7D96] dark:text-[#A5B1C7]">Direction / P(Up)</span>
                      <span className="text-right font-semibold">
                        {forecastSnapshot.direction} ({Math.round(forecastSnapshot.probUp * 100)}%)
                      </span>
                      <span className="text-[#6E7D96] dark:text-[#A5B1C7]">Range cone</span>
                      <span className="text-right">
                        {formatINR(forecastSnapshot.rangeLow, 0)} to {formatINR(forecastSnapshot.rangeHigh, 0)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-[#B41E8A] dark:text-[#F16BC8]">
                      <Link2 className="h-3 w-3" />
                      <span>Linked trades populate the Model Scorecard on /paper</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Validation Errors */}
              {activeErrors.length > 0 && (
                <div
                  role="alert"
                  className="space-y-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-300"
                >
                  {activeErrors.map((err, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{err}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Success Confirmation */}
              {lastFilledId && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Order filled ({lastFilledId.slice(0, 12)})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeOrderTicket();
                      navigate('/paper');
                    }}
                    className="cursor-pointer font-semibold underline"
                  >
                    View /paper
                  </button>
                </div>
              )}

              {/* Submit Footer */}
              <div className="mt-auto space-y-2 border-t border-[rgba(11,16,32,0.08)] pt-3 dark:border-[rgba(155,177,215,0.12)]">
                <button
                  type="submit"
                  className={`flex h-10 w-full cursor-pointer items-center justify-center rounded-lg text-sm font-semibold text-white transition-colors ${
                    side === 'BUY'
                      ? 'bg-[#3478F6] hover:bg-[#2563EB]'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  Confirm Paper {side === 'BUY' ? 'Buy' : 'Sell'} ({stock.symbol})
                </button>
                <p className="text-center text-[10px] text-[#6E7D96] dark:text-[#697790]">
                  Simulated money, simulated fills, no guarantee that real execution would match.
                </p>
              </div>
            </form>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
