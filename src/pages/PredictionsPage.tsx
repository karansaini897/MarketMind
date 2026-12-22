import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Sparkles } from 'lucide-react';
import {
  getMarketIndices,
  getModelConsensus,
  getPredictions,
  getStockHistory,
  getStockList,
  getTechnicalSnapshot,
} from '../services/marketService';
import { getMlMetrics } from '../services/providers/mlProvider';
import { useMlArtifacts } from '../hooks/useMlArtifacts';
import {
  buildBaselineDriversFromContributions,
  buildTopFeatureDrivers,
  computeConfidenceBreakdown,
} from '../utils/explainability';
import { ForecastDriversPanel } from '../components/analyst/ForecastDriversPanel';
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
import { PredictionFanChart } from '../components/charts/DataVisuals';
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
  const { preferences, pushToast, dataSource } = useApp();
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
  const yearCandles = useMemo(
    () => (matchedStock ? getStockHistory(matchedStock.symbol, '1Y') : []),
    [matchedStock]
  );
  const translatedDrivers = useMemo(() => {
    if (primaryMlWithFeatures && primaryMlWithFeatures.topFeatures.length > 0) {
      return buildTopFeatureDrivers(primaryMlWithFeatures.topFeatures, 6);
    }
    return buildBaselineDriversFromContributions(prediction.contributions, 6);
  }, [primaryMlWithFeatures, prediction.contributions]);

  const confidenceBreakdown = useMemo(() => {
    const metricsState = getMlMetrics();
    const calibrationBins =
      consensus.available && primaryMlWithFeatures && metricsState.metrics
        ? metricsState.metrics.perModel?.[primaryMlWithFeatures.modelKey]?.[consensus.mlHorizon]
            ?.calibration ?? null
        : null;
    const asOf =
      consensus.available && primaryMlWithFeatures
        ? primaryMlWithFeatures.asOf
        : prediction.generationDate;
    return computeConfidenceBreakdown({
      probsUp: consensus.models.map((m) => m.probUp),
      consensusProbUp: consensus.consensusProbUp,
      candles: yearCandles,
      calibrationBins,
      asOf,
    });
  }, [consensus, primaryMlWithFeatures, yearCandles, prediction.generationDate, mlState.status]);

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
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(28,25,21,0.08)] pb-4 lg:flex-row lg:items-end dark:border-[rgba(244,239,229,0.12)]">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
                AI Predictions & Reasoning
              </h1>
              <AISignalTag label="Volatility-Based Range" compact />
              <MlStatusBadge
                status={mlState.status}
                trainedAt={mlState.trainedAt}
                ageDays={mlState.ageDays}
              />
            </div>
            <p className="mt-1 text-sm text-[#474139] dark:text-[#C6BEB0]">
              Realized volatility range cone (not a price target), ML probability and direction when loaded, and immutable ledger recording.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 lg:flex-nowrap">
            <select
              aria-label="Select stock or index for prediction"
              value={symbol}
              onChange={(e) => handleSymbolChange(e.target.value)}
              className="h-9 w-full sm:w-64 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-3 text-xs font-medium text-[#1C1915] focus:border-[#2563EB] focus:outline-none dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A] dark:text-[#F4EFE5]"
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
                  source: dataSource.source,
                });
                const existing = loadLocalLedger();
                if (!existing.some((e) => e.hash === entry.hash)) {
                  saveLocalLedger([entry, ...existing]);
                  void syncEntryToServerLedger(entry, dataSource.source);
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
          className="grid grid-cols-2 gap-4 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 sm:grid-cols-3 lg:grid-cols-6 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]"
        >
          <div>
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
              {matchedIndex ? 'Index · Current' : 'Stock · Current'}
            </div>
            <div className="mt-1 font-mono-tabular text-sm font-bold text-[#1C1915] dark:text-[#F4EFE5]">
              {prediction.symbol} · {formatTarget(prediction.currentPrice)}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
              {consensus.available ? `ML Direction (${consensus.mlHorizon})` : 'Baseline Direction'}
            </div>
            <div className="mt-1 text-sm">
              <DirectionIndicator direction={displayDirection} />
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
              Cone Midpoint ({horizon})
            </div>
            <div className="mt-1 flex items-center gap-2 font-mono-tabular text-sm font-bold text-[#C83D9A] dark:text-[#EC72C5]">
              <span>{formatTarget(prediction.centralTarget)}</span>
              <SignedDeltaText
                value={expectedDeltaPct}
                formatted={formatSignedPercent(expectedDeltaPct)}
                showArrow={false}
              />
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
              1-Sigma Vol Cone
            </div>
            <div className="mt-1 font-mono-tabular text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              {formatTarget(prediction.expectedLow, 0)} - {formatTarget(prediction.expectedHigh, 0)}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
              {consensus.available ? 'ML Prob(Up) & Conf.' : 'Vol-Derived Score'}
            </div>
            <div className="mt-1 text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA]">
              {displayConfidence} ({displayProbPct}%)
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
              Risk Class · Source
            </div>
            <div className="mt-1 text-xs font-medium text-[#474139] dark:text-[#C6BEB0]">
              {prediction.riskClass} · {consensus.source === 'ml' ? 'ML Artifact' : consensus.source === 'ml-stale' ? 'ML (Stale)' : 'Rule Baseline'}
            </div>
          </div>
        </SignalSweepPanel>

        {/* Chart + Confidence & Cross-Model Agreement */}
        <SkeletonHandoff
          loading={loading}
          skeleton={
            <div className="h-[380px] rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]" />
          }
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-8 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(28,25,21,0.08)] pb-3 dark:border-[rgba(244,239,229,0.12)]">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    Historical Price (Blue) vs Volatility-Based Range Cone (Pink)
                  </h2>
                  <p className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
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
            <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                {consensus.available ? 'ML Probability Consensus' : 'Rule Baseline Consensus'}
              </h2>
              <p className="mt-1 text-xs text-[#635B50] dark:text-[#C6BEB0]">
                {consensus.available
                  ? `Trained classifier probability of positive ${consensus.mlHorizon} forward return. Not a price target.`
                  : 'ML artifacts are not loaded. Showing deterministic candle-based rule signals (zero random noise).'}
              </p>

              <div className="mt-4 rounded-md border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-4 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520]">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
                    {consensus.available ? 'Ensemble Prob(Up)' : 'Baseline Tilt'}
                  </span>
                  <span className="font-mono-tabular text-2xl font-bold text-[#C83D9A] dark:text-[#EC72C5]">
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
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-white/70 text-[#635B50] dark:bg-[#1A1815] dark:text-[#9D9587]'
                        }`}
                      >
                        {tier}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Per-Model Probability Votes */}
              <div className="mt-4 space-y-2 border-t border-[rgba(28,25,21,0.08)] pt-4 dark:border-[rgba(244,239,229,0.12)]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    {consensus.models.length} {consensus.available ? 'ML Models' : 'Rule Baselines'}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(`/models?symbol=${encodeURIComponent(symbol)}`)}
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                  >
                    Model Arena
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex items-center justify-between font-mono-tabular text-xs text-[#474139] dark:text-[#C6BEB0]">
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
                      <span className="truncate text-[#1C1915] dark:text-[#F4EFE5]">
                        {m.modelLabel}
                      </span>
                      <div className="flex shrink-0 items-center gap-2 font-mono-tabular">
                        <span className="text-[#474139] dark:text-[#C6BEB0]">
                          {(m.probUp * 100).toFixed(1)}%
                        </span>
                        <DirectionIndicator direction={m.direction} compact />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between pt-1 text-[11px] text-[#635B50] dark:text-[#9D9587]">
                  <span>Generation Anchor</span>
                  <span className="font-mono-tabular">{prediction.generationDate}</span>
                </div>
                <div className="flex justify-between text-[11px] text-[#635B50] dark:text-[#9D9587]">
                  <span>Evaluation Run</span>
                  <span className="font-mono-tabular">#{evalCount + 1} · {prediction.lastUpdated}</span>
                </div>
              </div>
            </section>
          </div>
        </SkeletonHandoff>

        {/* "Why this forecast?" Signed Attribution + Prediction Scenarios */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ForecastDriversPanel
              symbol={prediction.symbol}
              sourceLabel={
                consensus.source === 'ml'
                  ? 'ML Artifact'
                  : consensus.source === 'ml-stale'
                    ? 'ML (Stale)'
                    : 'Rule Baseline'
              }
              isMlSource={Boolean(primaryMlWithFeatures)}
              modelName={primaryMlWithFeatures?.modelLabel}
              drivers={translatedDrivers}
              breakdown={confidenceBreakdown}
            />
          </div>

          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              Conditional Scenario Paths ({horizon})
            </h2>
            <p className="mt-1 text-xs text-[#635B50] dark:text-[#C6BEB0]">
              Divergent outcomes under differing simulated macro & volatility conditions.
            </p>

            <div className="mt-4 space-y-3">
              {prediction.scenarios.map((sc) => (
                <div
                  key={sc.name}
                  className="rounded-md border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/50 p-4 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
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
                  <div className="mt-1 text-[11px] text-[#635B50] dark:text-[#9D9587]">
                    {sc.probabilityNote}
                  </div>
                  <ul className="mt-2.5 space-y-1 text-xs text-[#474139] dark:text-[#C6BEB0]">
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
        <div className="flex items-center gap-2.5 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] px-4 py-3 text-xs text-[#474139] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#201E1A] dark:text-[#C6BEB0]">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
          <span>
            AI-generated forecasts are illustrative simulated estimates, not guarantees or investment advice. Market conditions can shift rapidly.
          </span>
        </div>
      </div>
    </PageTransition>
  );
};
