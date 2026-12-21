import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Sparkles } from 'lucide-react';
import {
  getMarketIndices,
  getModelConsensus,
  getPredictions,
  getStockList,
  getTechnicalSnapshot,
} from '../services/marketService';
import { useMlArtifacts } from '../hooks/useMlArtifacts';
import type { PredictionHorizon } from '../types/market';
import {
  createLedgerEntry,
  loadLocalLedger,
  saveLocalLedger,
  syncEntryToServerLedger,
} from '../utils/ledger';
import { formatINR, formatIndexValue, formatSignedPercent } from '../utils/formatters';
import {
  ButtonToProgress,
  PageTransition,
  SignalSweepPanel,
  SkeletonHandoff,
  TabPillGuide,
} from '../components/motion/MotionPrimitives';
import { PredictionFanChart, SignedAttributionChart } from '../components/charts/DataVisuals';
import {
  AISignalTag,
  DirectionIndicator,
  SignedDeltaText,
} from '../components/ui/SignalBadges';
import { MlStatusBadge } from '../components/ui/MlStatusBadge';
import { useApp } from '../context/AppContext';

export const PredictionsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { preferences, pushToast } = useApp();
  const stocks = getStockList();
  const indices = getMarketIndices();

  const initialParam = searchParams.get('symbol') || 'RELIANCE';
  const validInstruments = useMemo(
    () => new Set([...stocks.map((s) => s.symbol), ...indices.map((i) => i.symbol)]),
    [stocks, indices]
  );

  const [symbol, setSymbol] = useState(
    validInstruments.has(initialParam.toUpperCase())
      ? initialParam.toUpperCase()
      : validInstruments.has(initialParam)
        ? initialParam
        : 'RELIANCE'
  );
  const [horizon, setHorizon] = useState<PredictionHorizon>(preferences.defaultHorizon);
  const [loading, setLoading] = useState(false);
  const [evalCount, setEvalCount] = useState(0);

  const matchedIndex = useMemo(
    () => indices.find((i) => i.symbol === symbol || i.id === symbol),
    [indices, symbol]
  );
  const matchedStock = useMemo(
    () => stocks.find((s) => s.symbol === symbol),
    [stocks, symbol]
  );

  const mlState = useMlArtifacts();
  const prediction = useMemo(() => getPredictions(symbol, horizon), [symbol, horizon]);
  const consensus = useMemo(
    () => getModelConsensus(symbol, horizon),
    [symbol, horizon, mlState.status, mlState.trainedAt]
  );
  const mlProbBullCount = consensus.models.filter((m) => m.direction === 'Bullish').length;
  const mlProbBearCount = consensus.models.filter((m) => m.direction === 'Bearish').length;
  const mlProbNeutCount = consensus.models.filter((m) => m.direction === 'Neutral').length;
  const techSnap = useMemo(
    () => (matchedStock ? getTechnicalSnapshot(matchedStock.symbol) : null),
    [matchedStock]
  );
  const primaryMlWithFeatures = useMemo(
    () => consensus.models.find((m) => m.topFeatures.length > 0) ?? null,
    [consensus.models]
  );
  const displayDirection = consensus.available && consensus.consensusDirection
    ? consensus.consensusDirection
    : prediction.predictedDirection;
  const displayProbPct = consensus.available && consensus.consensusProbUp !== null
    ? Math.round(consensus.consensusProbUp * 100)
    : prediction.directionalProbability;
  const displayConfidence = consensus.available && consensus.consensusConfidence
    ? consensus.consensusConfidence
    : prediction.confidenceTier;

  const expectedDeltaPct =
    ((prediction.centralTarget - prediction.currentPrice) / prediction.currentPrice) * 100;

  const formatTarget = (val: number, decimals = 2) =>
    matchedIndex ? formatIndexValue(val) : formatINR(val, decimals);

  const handleSymbolChange = (next: string) => {
    setLoading(true);
    setSymbol(next);
    setSearchParams({ symbol: next });
    setTimeout(() => setLoading(false), 180);
  };

  const handleHorizonChange = (next: PredictionHorizon) => {
    setLoading(true);
    setHorizon(next);
    setTimeout(() => setLoading(false), 160);
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Header & Controls */}
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(11,16,32,0.08)] pb-4 lg:flex-row lg:items-end dark:border-[rgba(155,177,215,0.12)]">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A1020] dark:text-[#F5F7FF]">
                AI Predictions & Reasoning
              </h1>
              <AISignalTag label="Volatility-Based Range" compact />
              <MlStatusBadge
                status={mlState.status}
                trainedAt={mlState.trainedAt}
                ageDays={mlState.ageDays}
              />
            </div>
            <p className="mt-1 text-sm text-[#465570] dark:text-[#A5B1C7]">
              Realized volatility range cone (not a price target), ML probability and direction when loaded, and immutable ledger recording.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 lg:flex-nowrap">
            <select
              aria-label="Select stock or index for prediction"
              value={symbol}
              onChange={(e) => handleSymbolChange(e.target.value)}
              className="h-9 w-full sm:w-64 rounded-lg border border-[rgba(11,16,32,0.12)] bg-white px-3 text-xs font-medium text-[#0A1020] focus:border-[#3478F6] focus:outline-none dark:border-[rgba(155,177,215,0.15)] dark:bg-[#10182B] dark:text-[#F5F7FF]"
            >
              <optgroup label="Benchmark Indices">
                {indices.map((idx) => (
                  <option key={idx.id} value={idx.symbol}>
                    {idx.symbol} · {idx.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="NSE Equities">
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} · {s.name}
                  </option>
                ))}
              </optgroup>
            </select>

            <TabPillGuide
              ariaLabel="Prediction horizon"
              value={horizon}
              onChange={(v) => handleHorizonChange(v as PredictionHorizon)}
              options={[
                { value: '1D', label: '1D' },
                { value: '1W', label: '1W' },
                { value: '1M', label: '1M' },
                { value: '3M', label: '3M' },
              ]}
            />

            <ButtonToProgress
              label="Save to Ledger"
              runningLabel="Locking"
              doneLabel="Locked"
              icon={<Sparkles className="h-3.5 w-3.5" />}
              onRun={() => {
                setEvalCount((c) => c + 1);
                const entry = createLedgerEntry({
                  symbol: prediction.symbol,
                  horizon,
                  priceAtCreation: prediction.currentPrice,
                  direction: displayDirection,
                  rangeLow: prediction.expectedLow,
                  rangeHigh: prediction.expectedHigh,
                  statedConfidencePct: displayProbPct,
                  modelId: consensus.available ? `ml-${consensus.mlHorizon}` : 'volatility-cone-v1',
                });
                const existing = loadLocalLedger();
                if (!existing.some((e) => e.hash === entry.hash)) {
                  saveLocalLedger([entry, ...existing]);
                  void syncEntryToServerLedger(entry);
                }
                pushToast({
                  type: 'success',
                  title: `Locked ${prediction.symbol} (${horizon}) in Ledger`,
                  description: `Hash ${entry.hash.slice(0, 8)} · Matures ${entry.maturityDate}`,
                });
              }}
            />
          </div>
        </div>

        {/* Prediction Overview Strip */}
        <SignalSweepPanel
          sweepKey={evalCount}
          className="grid grid-cols-2 gap-4 rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 sm:grid-cols-3 lg:grid-cols-6 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]"
        >
          <div>
            <div className="text-[11px] text-[#6E7D96] dark:text-[#697790]">
              {matchedIndex ? 'Index · Current' : 'Stock · Current'}
            </div>
            <div className="mt-1 font-mono-tabular text-sm font-bold text-[#0A1020] dark:text-[#F5F7FF]">
              {prediction.symbol} · {formatTarget(prediction.currentPrice)}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#6E7D96] dark:text-[#697790]">
              {consensus.available ? `ML Direction (${consensus.mlHorizon})` : 'Baseline Direction'}
            </div>
            <div className="mt-1 text-sm">
              <DirectionIndicator direction={displayDirection} />
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#6E7D96] dark:text-[#697790]">
              Cone Midpoint ({horizon})
            </div>
            <div className="mt-1 flex items-center gap-2 font-mono-tabular text-sm font-bold text-[#C83D9A] dark:text-[#F16BC8]">
              <span>{formatTarget(prediction.centralTarget)}</span>
              <SignedDeltaText
                value={expectedDeltaPct}
                formatted={formatSignedPercent(expectedDeltaPct)}
                showArrow={false}
              />
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#6E7D96] dark:text-[#697790]">
              1-Sigma Vol Cone
            </div>
            <div className="mt-1 font-mono-tabular text-sm font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
              {formatTarget(prediction.expectedLow, 0)} - {formatTarget(prediction.expectedHigh, 0)}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#6E7D96] dark:text-[#697790]">
              {consensus.available ? 'ML Prob(Up) & Conf.' : 'Vol-Derived Score'}
            </div>
            <div className="mt-1 text-sm font-semibold text-[#3478F6] dark:text-[#4CA5FF]">
              {displayConfidence} ({displayProbPct}%)
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#6E7D96] dark:text-[#697790]">
              Risk Class · Source
            </div>
            <div className="mt-1 text-xs font-medium text-[#465570] dark:text-[#A5B1C7]">
              {prediction.riskClass} · {consensus.source === 'ml' ? 'ML Artifact' : consensus.source === 'ml-stale' ? 'ML (Stale)' : 'Rule Baseline'}
            </div>
          </div>
        </SignalSweepPanel>

        {/* Chart + Confidence & Cross-Model Agreement */}
        <SkeletonHandoff
          loading={loading}
          skeleton={
            <div className="h-[380px] rounded-xl border border-[rgba(11,16,32,0.09)] bg-white dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]" />
          }
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-8 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(11,16,32,0.08)] pb-3 dark:border-[rgba(155,177,215,0.12)]">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                    Historical Price (Blue) vs Volatility-Based Range Cone (Pink)
                  </h2>
                  <p className="text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                    Derived from 60-day realized daily stdev scaled by sqrt(horizon). Volatility-based range, not a price target.
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <PredictionFanChart
                  series={prediction.series}
                  technicalReference={techSnap?.sma20}
                  height={320}
                />
              </div>
            </section>

            {/* Confidence & Model Agreement Matrix */}
            <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-4 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
              <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                {consensus.available ? 'ML Probability Consensus' : 'Rule Baseline Consensus'}
              </h2>
              <p className="mt-1 text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                {consensus.available
                  ? `Trained classifier probability of positive ${consensus.mlHorizon} forward return. Not a price target.`
                  : 'ML artifacts are not loaded. Showing deterministic candle-based rule signals (zero random noise).'}
              </p>

              <div className="mt-4 rounded-xl border border-[rgba(11,16,32,0.08)] bg-[#EDF2FA]/70 p-4 dark:border-[rgba(155,177,215,0.12)] dark:bg-[#131E33]">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                    {consensus.available ? 'Ensemble Prob(Up)' : 'Baseline Tilt'}
                  </span>
                  <span className="font-mono-tabular text-2xl font-bold text-[#C83D9A] dark:text-[#F16BC8]">
                    {displayProbPct}%
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-1.5">
                  {(['Low', 'Moderate', 'High'] as const).map((tier) => {
                    const active = displayConfidence === tier;
                    return (
                      <div
                        key={tier}
                        className={`rounded-md py-1.5 text-center text-[11px] font-medium ${
                          active
                            ? 'bg-[#3478F6] text-white'
                            : 'bg-white/70 text-[#6E7D96] dark:bg-[#0B1020] dark:text-[#697790]'
                        }`}
                      >
                        {tier}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Per-Model Probability Votes */}
              <div className="mt-4 space-y-2 border-t border-[rgba(11,16,32,0.08)] pt-4 dark:border-[rgba(155,177,215,0.12)]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                    {consensus.models.length} {consensus.available ? 'ML Models' : 'Rule Baselines'}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(`/models?symbol=${encodeURIComponent(symbol)}`)}
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#3478F6] hover:underline dark:text-[#4CA5FF]"
                  >
                    Model Arena
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex items-center justify-between font-mono-tabular text-xs text-[#465570] dark:text-[#A5B1C7]">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Bull: {mlProbBullCount}
                  </span>
                  <span>Neutral: {mlProbNeutCount}</span>
                  <span className="text-rose-600 dark:text-rose-400">
                    Bear: {mlProbBearCount}
                  </span>
                </div>
                <div className="space-y-1.5 pt-1">
                  {consensus.models.map((m) => (
                    <div key={m.modelKey} className="flex items-center justify-between text-[11px]">
                      <span className="truncate text-[#0A1020] dark:text-[#F5F7FF]">
                        {m.modelLabel}
                      </span>
                      <div className="flex shrink-0 items-center gap-2 font-mono-tabular">
                        <span className="text-[#465570] dark:text-[#A5B1C7]">
                          {(m.probUp * 100).toFixed(1)}%
                        </span>
                        <DirectionIndicator direction={m.direction} compact />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between pt-1 text-[11px] text-[#6E7D96] dark:text-[#697790]">
                  <span>Generation Anchor</span>
                  <span className="font-mono-tabular">{prediction.generationDate}</span>
                </div>
                <div className="flex justify-between text-[11px] text-[#6E7D96] dark:text-[#697790]">
                  <span>Evaluation Run</span>
                  <span className="font-mono-tabular">#{evalCount + 1} · {prediction.lastUpdated}</span>
                </div>
              </div>
            </section>
          </div>
        </SkeletonHandoff>

        {/* "Why this forecast?" Signed Attribution + Prediction Scenarios */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-7 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                  Why is the model predicting this?
                </h2>
                <p className="mt-1 text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                  {primaryMlWithFeatures
                    ? `${primaryMlWithFeatures.modelLabel} ${primaryMlWithFeatures.topFeatures.some((f) => f.signed) ? 'SHAP signed contributions' : 'feature importances (unsigned)'}.`
                    : 'Deterministic volatility & technical factors behind the baseline range cone.'}
                </p>
              </div>
              <AISignalTag
                label={primaryMlWithFeatures ? (primaryMlWithFeatures.topFeatures.some((f) => f.signed) ? 'SHAP' : 'Importances') : 'Volatility Factors'}
                compact
              />
            </div>

            {primaryMlWithFeatures ? (
              <div className="mt-4 space-y-2.5">
                {primaryMlWithFeatures.topFeatures.map((feat) => {
                  const isSigned = feat.signed !== false && feat.signedContribution !== 0;
                  const maxImp = Math.max(0.01, ...primaryMlWithFeatures.topFeatures.map((f) => f.importance));
                  const pct = Math.min(100, (feat.importance / maxImp) * 100);
                  const positive = feat.signedContribution >= 0;
                  return (
                    <div key={feat.feature} className="grid grid-cols-[130px_1fr_72px] items-center gap-3 text-xs">
                      <span className="truncate font-mono-tabular text-[#0A1020] dark:text-[#F5F7FF]">
                        {feat.feature}
                      </span>
                      <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-[#0B1020]">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full ${
                            !isSigned
                              ? 'bg-[#3478F6] dark:bg-[#4CA5FF]'
                              : positive
                                ? 'bg-emerald-500'
                                : 'bg-rose-500'
                          }`}
                        />
                      </div>
                      <span className="text-right font-mono-tabular text-[11px] text-[#465570] dark:text-[#A5B1C7]">
                        {isSigned
                          ? `${positive ? '+' : ''}${feat.signedContribution.toFixed(4)}`
                          : `${feat.importance.toFixed(4)}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4">
                <SignedAttributionChart contributions={prediction.contributions} />
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-5 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
            <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
              Conditional Scenario Paths ({horizon})
            </h2>
            <p className="mt-1 text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
              Divergent outcomes under differing simulated macro & volatility conditions.
            </p>

            <div className="mt-4 space-y-3">
              {prediction.scenarios.map((sc) => (
                <div
                  key={sc.name}
                  className="rounded-xl border border-[rgba(11,16,32,0.08)] bg-[#EDF2FA]/50 p-4 dark:border-[rgba(155,177,215,0.12)] dark:bg-[#131E33]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                      {sc.name} Case
                    </span>
                    <div className="flex items-center gap-2 font-mono-tabular text-sm font-bold">
                      <span>{formatTarget(sc.targetPrice)}</span>
                      <SignedDeltaText
                        value={sc.changePercent}
                        formatted={formatSignedPercent(sc.changePercent)}
                      />
                    </div>
                  </div>
                  <div className="mt-1 text-[11px] text-[#6E7D96] dark:text-[#697790]">
                    {sc.probabilityNote}
                  </div>
                  <ul className="mt-2.5 space-y-1 text-xs text-[#465570] dark:text-[#A5B1C7]">
                    {sc.assumptions.map((a) => (
                      <li key={a}>· {a}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Disclaimer */}
        <div className="flex items-center gap-2.5 rounded-xl border border-[rgba(11,16,32,0.09)] bg-white px-4 py-3 text-xs text-[#465570] dark:border-[rgba(155,177,215,0.12)] dark:bg-[#10182B] dark:text-[#A5B1C7]">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
          <span>
            AI-generated forecasts are illustrative simulated estimates, not guarantees or investment advice. Market conditions can shift rapidly.
          </span>
        </div>
      </div>
    </PageTransition>
  );
};
