import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Link2,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Upload,
  XCircle,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePaper } from '../context/PaperContext';
import {
  getCandlesBySymbol,
  getMarketIndices,
  getStockMap,
} from '../services/marketService';
import {
  computeModelScorecard,
  computePaperAnalytics,
  type EquityPoint,
  type PaperQuoteSource,
} from '../utils/paper';
import type { LedgerEntry } from '../utils/ledger';
import { formatINR, formatSignedPercent } from '../utils/formatters';
import { PageTransition } from '../components/motion/MotionPrimitives';
import { AISignalTag } from '../components/ui/SignalBadges';

function sourcePillClass(src: PaperQuoteSource): string {
  if (src === 'live') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  }
  if (src === 'delayed') {
    return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  }
  return 'border-slate-300 bg-[#EBE6DA] text-slate-700 dark:border-[rgba(244,239,229,0.2)] dark:bg-[#282520] dark:text-[#C6BEB0]';
}

const EquityComparisonChart: React.FC<{
  series: EquityPoint[];
  startingBalance: number;
}> = ({ series, startingBalance }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (series.length < 2) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-[rgba(28,25,21,0.14)] text-xs text-[#635B50] dark:border-[rgba(244,239,229,0.16)] dark:text-[#C6BEB0]">
        Place a paper order to begin tracking equity against NIFTY 50.
      </div>
    );
  }

  const width = 680;
  const height = 220;
  const padL = 58;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const allVals = series.flatMap((p) => [p.equity, p.benchmark]);
  allVals.push(startingBalance);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = Math.max(startingBalance * 0.01, rawMax - rawMin);
  const yMin = rawMin - span * 0.12;
  const yMax = rawMax + span * 0.12;

  const xOf = (idx: number) => padL + (idx / Math.max(1, series.length - 1)) * innerW;
  const yOf = (val: number) => padT + innerH - ((val - yMin) / Math.max(1, yMax - yMin)) * innerH;

  const equityPath = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.equity).toFixed(1)}`)
    .join(' ');
  const benchPath = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.benchmark).toFixed(1)}`)
    .join(' ');

  const gridTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + (yMax - yMin) * t);
  const activePt = hoverIdx !== null ? series[hoverIdx] : series[series.length - 1];
  const activeX = hoverIdx !== null ? xOf(hoverIdx) : xOf(series.length - 1);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D5AD1] dark:text-[#60A5FA]">
            <span className="h-0.5 w-4 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]" />
            Paper Equity
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#0E7490] dark:text-[#4CC9D6]">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-[#0E7490] dark:border-[#4CC9D6]" />
            NIFTY 50 Buy & Hold
          </span>
        </div>
        <div className="font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
          {activePt.date}:{' '}
          <strong className="text-[#1D5AD1] dark:text-[#60A5FA]">
            {formatINR(activePt.equity, 0)}
          </strong>{' '}
          vs{' '}
          <strong className="text-[#0E7490] dark:text-[#4CC9D6]">
            {formatINR(activePt.benchmark, 0)}
          </strong>
        </div>
      </div>

      <div className="w-full overflow-hidden rounded-lg border border-[rgba(28,25,21,0.07)] bg-[#F7F9FC] p-2 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#0D1424]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label="Paper equity curve compared to NIFTY 50 buy and hold"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {gridTicks.map((val, i) => {
            const y = yOf(val);
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-[rgba(244,239,229,0.12)]"
                  strokeWidth={1}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#635B50] font-mono text-[9.5px] dark:fill-[#9D9587]"
                >
                  ₹{(val / 100_000).toFixed(2)}L
                </text>
              </g>
            );
          })}

          <path
            d={benchPath}
            fill="none"
            strokeWidth={2}
            strokeDasharray="5 4"
            className="stroke-[#0E7490] dark:stroke-[#4CC9D6]"
          />
          <path
            d={equityPath}
            fill="none"
            strokeWidth={2.5}
            className="stroke-[#2563EB] dark:stroke-[#60A5FA]"
          />

          {hoverIdx !== null && (
            <line
              x1={activeX}
              y1={padT}
              x2={activeX}
              y2={height - padB}
              className="stroke-slate-400/60 dark:stroke-slate-500/60"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          )}

          <circle
            cx={activeX}
            cy={yOf(activePt.equity)}
            r={3.5}
            className="fill-[#2563EB] dark:fill-[#60A5FA]"
          />
          <circle
            cx={activeX}
            cy={yOf(activePt.benchmark)}
            r={3}
            className="fill-[#0E7490] dark:fill-[#4CC9D6]"
          />

          {/* X-axis endpoints */}
          <text
            x={padL}
            y={height - 8}
            textAnchor="start"
            className="fill-[#635B50] font-mono text-[9.5px] dark:fill-[#9D9587]"
          >
            {series[0].date}
          </text>
          <text
            x={width - padR}
            y={height - 8}
            textAnchor="end"
            className="fill-[#635B50] font-mono text-[9.5px] dark:fill-[#9D9587]"
          >
            {series[series.length - 1].date}
          </text>

          {/* Invisible hover columns */}
          {series.map((_, idx) => {
            const colW = innerW / Math.max(1, series.length);
            return (
              <rect
                key={idx}
                x={xOf(idx) - colW / 2}
                y={padT}
                width={colW}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const PaperTradingPage: React.FC = () => {
  const {
    state,
    openOrderTicket,
    latestPrices,
    ledgerEntries,
    refreshLedger,
    updateSettings,
    resetAccount,
    exportJson,
    importJson,
  } = usePaper();
  const navigate = useNavigate();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importText, setImportText] = useState('');
  const [showImportBox, setShowImportBox] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importOk, setImportOk] = useState<string | null>(null);

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetBalanceInput, setResetBalanceInput] = useState(
    String(state.settings.startingBalance)
  );
  const [resetError, setResetError] = useState<string | null>(null);

  const stockMap = useMemo(() => getStockMap(), [latestPrices]);
  const niftyCandles = useMemo(() => {
    const indices = getMarketIndices();
    const nifty = indices.find((i) => i.id === 'nifty50') ?? indices[0];
    return nifty?.candles ?? [];
  }, []);

  const analytics = useMemo(
    () =>
      computePaperAnalytics({
        state,
        latestPrices,
        getSector: (sym) => stockMap[sym.toUpperCase()]?.sector ?? 'Equities',
        getCandles: getCandlesBySymbol,
        niftyCandles,
      }),
    [state, latestPrices, stockMap, niftyCandles]
  );

  const scorecard = useMemo(
    () => computeModelScorecard(state.orders, ledgerEntries),
    [state.orders, ledgerEntries]
  );

  const ledgerById = useMemo(() => {
    const m = new Map<string, LedgerEntry>();
    for (const e of ledgerEntries) m.set(e.id, e);
    return m;
  }, [ledgerEntries]);

  const handleExport = () => {
    const json = exportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `marketpulse-ai-paper-v${state.schemaVersion}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportOk(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importJson(text);
    if (!res.ok) {
      setImportError(res.error);
    } else {
      setImportOk(`Imported "${file.name}" successfully.`);
      setShowImportBox(false);
    }
    e.target.value = '';
  };

  const handleImportPaste = () => {
    setImportError(null);
    setImportOk(null);
    if (!importText.trim()) {
      setImportError('Paste a valid paper account JSON payload first.');
      return;
    }
    const res = importJson(importText);
    if (!res.ok) {
      setImportError(res.error);
    } else {
      setImportOk('Imported pasted JSON successfully.');
      setImportText('');
      setShowImportBox(false);
    }
  };

  const handleConfirmReset = () => {
    setResetError(null);
    const val = Number(resetBalanceInput);
    if (!Number.isFinite(val) || val <= 0) {
      setResetError('Enter a positive starting virtual balance in INR.');
      return;
    }
    resetAccount(val);
    setConfirmResetOpen(false);
  };

  const pnlTone = (val: number) =>
    val > 0
      ? 'text-emerald-600 dark:text-emerald-400'
      : val < 0
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-[#1C1915] dark:text-[#F4EFE5]';

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Masthead */}
        <section className="flex flex-col justify-between gap-4 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 sm:flex-row sm:items-center dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
                Paper Trading
              </h1>
              <span className="rounded border border-[#2563EB]/30 bg-[#2563EB]/10 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#1D5AD1] dark:text-[#60A5FA]">
                Schema v{state.schemaVersion}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#635B50] dark:text-[#C6BEB0]">
              Practice NSE order execution and score linked forecasts against realized market moves.
            </p>
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Simulated money, simulated fills, no guarantee that real execution would match.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refreshLedger}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[rgba(28,25,21,0.12)] px-3 text-xs font-semibold text-[#474139] transition-colors hover:bg-[#EBE6DA] whitespace-nowrap dark:border-[rgba(244,239,229,0.16)] dark:text-[#C6BEB0] dark:hover:bg-[#282520]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Score Ledger
            </button>
            <button
              type="button"
              onClick={() => openOrderTicket({ symbol: 'INFY', side: 'BUY', quantity: 1 })}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              New Paper Order
            </button>
          </div>
        </section>

        {/* KPI Strip */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">Total Equity</div>
            <div className="mt-1 font-mono-tabular text-base font-bold text-[#1C1915] sm:text-lg dark:text-[#F4EFE5]">
              {formatINR(analytics.equity, 0)}
            </div>
            <div className={`mt-0.5 inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold ${pnlTone(analytics.totalPnl)}`}>
              {analytics.totalPnl >= 0 ? (
                <TrendingUp className="h-3 w-3" />
              ) : (
                <TrendingDown className="h-3 w-3" />
              )}
              {formatSignedPercent(analytics.totalPnlPct)}
            </div>
          </div>

          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">Cash Available</div>
            <div className="mt-1 font-mono-tabular text-base font-bold text-[#1C1915] sm:text-lg dark:text-[#F4EFE5]">
              {formatINR(analytics.cash, 0)}
            </div>
            <div className="mt-0.5 font-mono-tabular text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              Invested {formatINR(analytics.investedValue, 0)}
            </div>
          </div>

          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">Realized P&L</div>
            <div className={`mt-1 font-mono-tabular text-base font-bold sm:text-lg ${pnlTone(analytics.realizedPnl)}`}>
              {analytics.realizedPnl > 0 ? '+' : ''}
              {formatINR(analytics.realizedPnl, 0)}
            </div>
            <div className="mt-0.5 font-mono-tabular text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              {analytics.closedCount} closed {analytics.closedCount === 1 ? 'exit' : 'exits'}
            </div>
          </div>

          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">Unrealized P&L</div>
            <div className={`mt-1 font-mono-tabular text-base font-bold sm:text-lg ${pnlTone(analytics.unrealizedPnl)}`}>
              {analytics.unrealizedPnl > 0 ? '+' : ''}
              {formatINR(analytics.unrealizedPnl, 0)}
            </div>
            <div className="mt-0.5 font-mono-tabular text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              Fees {formatINR(analytics.totalFees, 0)}
            </div>
          </div>

          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">Win Rate</div>
            <div className="mt-1 font-mono-tabular text-base font-bold text-[#1C1915] sm:text-lg dark:text-[#F4EFE5]">
              {analytics.winRatePct !== null ? `${analytics.winRatePct.toFixed(1)}%` : 'N/A'}
            </div>
            <div className="mt-0.5 truncate font-mono-tabular text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
              W {analytics.avgWin !== null ? formatINR(analytics.avgWin, 0) : 'N/A'} / L{' '}
              {analytics.avgLoss !== null ? formatINR(analytics.avgLoss, 0) : 'N/A'}
            </div>
          </div>

          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">Max Drawdown</div>
            <div className="mt-1 font-mono-tabular text-base font-bold text-[#1C1915] sm:text-lg dark:text-[#F4EFE5]">
              -{analytics.maxDrawdownPct.toFixed(2)}%
            </div>
            <div className="mt-0.5 font-mono-tabular text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              {analytics.tradesPerWeek.toFixed(1)} trades/wk
            </div>
          </div>
        </section>

        {/* Equity Curve & Sector Exposure */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#1C1915] dark:text-[#F4EFE5]">
                  Equity Curve vs NIFTY 50
                </h2>
                <p className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                  Rebased to starting virtual capital ({formatINR(state.settings.startingBalance, 0)}) on the same start date.
                </p>
              </div>
              {analytics.peakDate && analytics.troughDate && analytics.maxDrawdownPct > 0 && (
                <span className="font-mono-tabular text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                  DD window: {analytics.peakDate} to {analytics.troughDate}
                </span>
              )}
            </div>
            <EquityComparisonChart
              series={analytics.equityCurve}
              startingBalance={state.settings.startingBalance}
            />
          </div>

          <div className="min-w-0 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <h2 className="font-display text-base font-bold text-[#1C1915] dark:text-[#F4EFE5]">
              Sector Exposure
            </h2>
            <p className="mt-0.5 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              Absolute position share of total equity (max {state.settings.maxPositionPct}% per stock)
            </p>
            {analytics.sectorExposure.length === 0 ? (
              <div className="mt-6 rounded-lg border border-dashed border-[rgba(28,25,21,0.14)] p-6 text-center text-xs text-[#635B50] dark:border-[rgba(244,239,229,0.16)] dark:text-[#C6BEB0]">
                0 open sector positions. Execute a buy order to measure weight against the {state.settings.maxPositionPct}% single-stock limit.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {analytics.sectorExposure.map((row) => (
                  <div key={row.sector} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                        {row.sector}
                      </span>
                      <span className="shrink-0 font-mono-tabular text-[11px] text-[#474139] dark:text-[#C6BEB0]">
                        {row.weightPct.toFixed(1)}% · {formatINR(row.marketValue, 0)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#DDD6C6] dark:bg-[#282520]">
                      <div
                        style={{ width: `${Math.min(100, Math.max(2, row.weightPct))}%` }}
                        className="h-full rounded-full bg-[#2563EB] dark:bg-[#60A5FA]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Model Scorecard (Neon Pink AI Layer) */}
        <section className="rounded-md border border-[#EC72C5]/35 bg-[#EC72C5]/[0.04] p-5 dark:border-[#EC72C5]/30 dark:bg-[#161021]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-[#1C1915] dark:text-[#F4EFE5]">
                  Model Scorecard
                </h2>
                <AISignalTag label="Forecast-linked trades only" compact />
              </div>
              <p className="mt-1 text-xs text-[#474139] dark:text-[#C6BEB0]">
                Tracks hit rate once linked ledger entries mature across real subsequent candles.
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono-tabular text-xs">
              <div className="rounded-lg border border-[#EC72C5]/30 bg-[#FCFBF7] px-3 py-1.5 dark:bg-[#201E1A]">
                <span className="text-[#635B50] dark:text-[#C6BEB0]">Hit Rate: </span>
                <strong className="text-[#A91E73] dark:text-[#EC72C5]">
                  {scorecard.hitRatePct !== null ? `${scorecard.hitRatePct.toFixed(1)}%` : 'N/A'}
                </strong>
                <span className="ml-2 text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
                  ({scorecard.maturedCount} matured / {scorecard.pendingCount} pending)
                </span>
              </div>
            </div>
          </div>

          {!scorecard.hasEnoughSamples && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#EC72C5]/30 bg-white/80 px-3 py-2 text-xs text-[#A91E73] dark:bg-[#201E1A]/80 dark:text-[#EC72C5]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>
                Sample status: <strong>{scorecard.sampleNote}</strong> ({scorecard.maturedCount}/20 matured linked trades).
              </span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="overflow-x-auto rounded-lg border border-[#EC72C5]/20 bg-[#FCFBF7] dark:bg-[#201E1A]">
              <table className="w-full min-w-[280px] text-left text-xs">
                <thead className="border-b border-slate-100 text-[10px] font-semibold tracking-wider text-[#635B50] uppercase dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
                  <tr>
                    <th className="px-3 py-2">Model</th>
                    <th className="px-3 py-2 text-right">Linked</th>
                    <th className="px-3 py-2 text-right">Matured</th>
                    <th className="px-3 py-2 text-right">Hit Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono-tabular dark:divide-[rgba(244,239,229,0.08)]">
                  {scorecard.byModel.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center font-sans text-[#635B50] dark:text-[#C6BEB0]">
                        0 forecast-linked trades. Attach a 1D, 5D, or 21D forecast in the order drawer to track hit rate.
                      </td>
                    </tr>
                  ) : (
                    scorecard.byModel.map((row) => (
                      <tr key={row.label}>
                        <td className="px-3 py-2 font-sans font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                          {row.label}
                        </td>
                        <td className="px-3 py-2 text-right">{row.totalLinked}</td>
                        <td className="px-3 py-2 text-right">{row.maturedCount}</td>
                        <td className="px-3 py-2 text-right font-semibold text-[#A91E73] dark:text-[#EC72C5]">
                          {row.hitRatePct !== null ? `${row.hitRatePct.toFixed(1)}%` : 'Pending'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[#EC72C5]/20 bg-[#FCFBF7] dark:bg-[#201E1A]">
              <table className="w-full min-w-[280px] text-left text-xs">
                <thead className="border-b border-slate-100 text-[10px] font-semibold tracking-wider text-[#635B50] uppercase dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
                  <tr>
                    <th className="px-3 py-2">Confidence Tier</th>
                    <th className="px-3 py-2 text-right">Linked</th>
                    <th className="px-3 py-2 text-right">Matured</th>
                    <th className="px-3 py-2 text-right">Hit Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono-tabular dark:divide-[rgba(244,239,229,0.08)]">
                  {scorecard.byConfidence.map((row) => (
                    <tr key={row.label}>
                      <td className="px-3 py-2 font-sans font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                        {row.label}
                      </td>
                      <td className="px-3 py-2 text-right">{row.totalLinked}</td>
                      <td className="px-3 py-2 text-right">{row.maturedCount}</td>
                      <td className="px-3 py-2 text-right font-semibold text-[#A91E73] dark:text-[#EC72C5]">
                        {row.hitRatePct !== null ? `${row.hitRatePct.toFixed(1)}%` : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Open Positions */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#1C1915] dark:text-[#F4EFE5]">
              Open Positions ({analytics.positions.length})
            </h2>
            <span className="font-mono-tabular text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              Gross Exposure: {formatINR(analytics.grossExposure, 0)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-slate-100 text-[10px] font-semibold tracking-wider text-[#635B50] uppercase dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
                <tr>
                  <th className="px-3 py-2">Symbol</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Avg Fill</th>
                  <th className="px-3 py-2 text-right">Mark</th>
                  <th className="px-3 py-2 text-right">Market Value</th>
                  <th className="px-3 py-2 text-right">Unrealized P&L</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-tabular dark:divide-[rgba(244,239,229,0.08)]">
                {analytics.positions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center font-sans text-[#635B50] dark:text-[#C6BEB0]">
                      No open paper positions. Click "New Paper Order" or use Buy/Sell on any stock.
                    </td>
                  </tr>
                ) : (
                  analytics.positions.map((pos) => (
                    <tr key={pos.symbol} className="hover:bg-[#F7F9FC] dark:hover:bg-[#282520]/50">
                      <td className="px-3 py-2.5 font-sans">
                        <button
                          type="button"
                          onClick={() => navigate(`/stocks/${pos.symbol}`)}
                          className="cursor-pointer font-semibold text-[#1D5AD1] hover:underline dark:text-[#60A5FA]"
                        >
                          {pos.symbol}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-right">{pos.quantity}</td>
                      <td className="px-3 py-2.5 text-right">{formatINR(pos.avgEntryPrice)}</td>
                      <td className="px-3 py-2.5 text-right">{formatINR(pos.markPrice)}</td>
                      <td className="px-3 py-2.5 text-right">{formatINR(pos.marketValue)}</td>
                      <td className={`px-3 py-2.5 text-right font-semibold ${pnlTone(pos.unrealizedPnl)}`}>
                        {pos.unrealizedPnl >= 0 ? '+' : ''}
                        {formatINR(pos.unrealizedPnl)} ({formatSignedPercent(pos.unrealizedPnlPct)})
                      </td>
                      <td className="px-3 py-2.5 text-right font-sans">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => openOrderTicket({ symbol: pos.symbol, side: 'BUY', quantity: 1 })}
                            className="cursor-pointer rounded border border-[#2563EB]/40 bg-[#2563EB]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1D5AD1] hover:bg-[#2563EB]/20 dark:text-[#60A5FA]"
                          >
                            Buy
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openOrderTicket({
                                symbol: pos.symbol,
                                side: 'SELL',
                                quantity: Math.max(1, Math.abs(pos.quantity)),
                              })
                            }
                            className="cursor-pointer rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                          >
                            Sell
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Order History & Forecast vs Outcome */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#1C1915] dark:text-[#F4EFE5]">
              Order History & Forecast vs Outcome ({state.orders.length})
            </h2>
            <button
              type="button"
              onClick={() => navigate('/history')}
              className="cursor-pointer text-xs font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
            >
              Open full prediction ledger
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-slate-100 text-[10px] font-semibold tracking-wider text-[#635B50] uppercase dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
                <tr>
                  <th className="px-3 py-2">Timestamp</th>
                  <th className="px-3 py-2">Order</th>
                  <th className="px-3 py-2 text-right">Fill Price</th>
                  <th className="px-3 py-2 text-right">Fees</th>
                  <th className="px-3 py-2">Source</th>
                  <th className="px-3 py-2">Linked Forecast</th>
                  <th className="px-3 py-2">Forecast vs Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[rgba(244,239,229,0.08)]">
                {state.orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-[#635B50] dark:text-[#C6BEB0]">
                      0 orders executed. Fills use the live or delayed quote when available, else the latest seed close, with {state.settings.brokeragePct}% brokerage and {state.settings.slippagePct}% slippage.
                    </td>
                  </tr>
                ) : (
                  state.orders.map((ord) => {
                    const lf = ord.linkedForecast;
                    const entry = lf ? ledgerById.get(lf.ledgerEntryId) : undefined;
                    return (
                      <tr key={ord.id} className="hover:bg-[#F7F9FC] dark:hover:bg-[#282520]/50">
                        <td className="px-3 py-2.5 font-mono-tabular text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                          {new Date(ord.timestamp).toLocaleString('en-IN', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span
                            className={`mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              ord.side === 'BUY'
                                ? 'bg-[#2563EB]/15 text-[#1D5AD1] dark:text-[#60A5FA]'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {ord.side}
                          </span>
                          <span className="font-mono-tabular font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                            {ord.quantity} {ord.symbol}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-tabular">
                          {formatINR(ord.fillPrice)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-tabular text-[#635B50] dark:text-[#C6BEB0]">
                          {formatINR(ord.totalFees)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase ${sourcePillClass(ord.source)}`}
                          >
                            {ord.source}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-[11px]">
                          {lf ? (
                            <div className="space-y-0.5">
                              <div className="inline-flex items-center gap-1 font-semibold text-[#A91E73] dark:text-[#EC72C5]">
                                <Link2 className="h-3 w-3" />
                                {lf.direction} ({Math.round(lf.probUp * 100)}%) · {lf.horizon}
                              </div>
                              <div className="font-mono-tabular text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
                                {lf.modelLabel} · {formatINR(lf.rangeLow, 0)} to {formatINR(lf.rangeHigh, 0)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#635B50] dark:text-[#9D9587]">Unlinked</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-[11px]">
                          {!lf ? (
                            <span className="text-[#635B50] dark:text-[#9D9587]">N/A</span>
                          ) : entry?.status === 'matured' ? (
                            <div className="space-y-0.5">
                              <span
                                className={`inline-flex items-center gap-1 font-semibold ${
                                  entry.directionHit
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {entry.directionHit ? (
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5" />
                                )}
                                {entry.directionHit ? 'Hit' : 'Miss'} ({entry.actualDirection})
                              </span>
                              <div className="font-mono-tabular text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
                                Actual {entry.actualPrice ? formatINR(entry.actualPrice) : 'N/A'}
                              </div>
                            </div>
                          ) : (
                            <span className="font-mono-tabular text-[#635B50] dark:text-[#C6BEB0]">
                              Pending {entry ? `(matures ${entry.maturityDate})` : ''}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Account Settings, Export/Import & In-Page Reset */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <h2 className="font-display text-base font-bold text-[#1C1915] dark:text-[#F4EFE5]">
              Execution & Risk Settings
            </h2>
            <p className="mt-0.5 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              Starting balance ({formatINR(state.settings.startingBalance, 0)}) is locked and editable only during account reset.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[#474139] dark:text-[#C6BEB0]">
                  Brokerage (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  step={0.01}
                  value={state.settings.brokeragePct}
                  onChange={(e) =>
                    updateSettings({ brokeragePct: Number(e.target.value) })
                  }
                  className="h-9 w-full rounded-lg border border-[rgba(28,25,21,0.14)] bg-[#FCFBF7] px-2.5 font-mono-tabular text-xs dark:border-[rgba(244,239,229,0.18)] dark:bg-[#0D1424] dark:text-[#F4EFE5]"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[#474139] dark:text-[#C6BEB0]">
                  Slippage (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  step={0.01}
                  value={state.settings.slippagePct}
                  onChange={(e) =>
                    updateSettings({ slippagePct: Number(e.target.value) })
                  }
                  className="h-9 w-full rounded-lg border border-[rgba(28,25,21,0.14)] bg-[#FCFBF7] px-2.5 font-mono-tabular text-xs dark:border-[rgba(244,239,229,0.18)] dark:bg-[#0D1424] dark:text-[#F4EFE5]"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[#474139] dark:text-[#C6BEB0]">
                  Max Position (%)
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={state.settings.maxPositionPct}
                  onChange={(e) =>
                    updateSettings({ maxPositionPct: Number(e.target.value) })
                  }
                  className="h-9 w-full rounded-lg border border-[rgba(28,25,21,0.14)] bg-[#FCFBF7] px-2.5 font-mono-tabular text-xs dark:border-[rgba(244,239,229,0.18)] dark:bg-[#0D1424] dark:text-[#F4EFE5]"
                />
              </label>
            </div>

            <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-xs text-[#1C1915] dark:text-[#F4EFE5]">
              <input
                type="checkbox"
                checked={state.settings.allowShorting}
                onChange={(e) => updateSettings({ allowShorting: e.target.checked })}
                className="h-4 w-4 accent-[#2563EB]"
              />
              <span>Allow short selling (default off)</span>
            </label>
          </div>

          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <h2 className="font-display text-base font-bold text-[#1C1915] dark:text-[#F4EFE5]">
              Backup & Reset
            </h2>
            <p className="mt-0.5 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              Versioned local storage export/import (schema v{state.schemaVersion}).
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[rgba(28,25,21,0.12)] px-3 text-xs font-semibold text-[#1C1915] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.18)] dark:text-[#F4EFE5] dark:hover:bg-[#282520]"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[rgba(28,25,21,0.12)] px-3 text-xs font-semibold text-[#1C1915] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.18)] dark:text-[#F4EFE5] dark:hover:bg-[#282520]"
              >
                <Upload className="h-3.5 w-3.5" />
                Import File
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => void handleImportFile(e)}
              />
              <button
                type="button"
                onClick={() => setShowImportBox((v) => !v)}
                className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[rgba(28,25,21,0.12)] px-3 text-xs font-medium text-[#474139] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.18)] dark:text-[#C6BEB0] dark:hover:bg-[#282520]"
              >
                {showImportBox ? 'Hide JSON Paste' : 'Paste JSON'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetBalanceInput(String(state.settings.startingBalance));
                  setResetError(null);
                  setConfirmResetOpen((v) => !v);
                }}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Account
              </button>
            </div>

            {importError && (
              <p className="mt-2.5 text-xs text-rose-600 dark:text-rose-400" role="alert">
                {importError}
              </p>
            )}
            {importOk && (
              <p className="mt-2.5 text-xs text-emerald-600 dark:text-emerald-400">
                {importOk}
              </p>
            )}

            {showImportBox && (
              <div className="mt-3 space-y-2">
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  rows={4}
                  placeholder='{"schemaVersion": 1, ...}'
                  className="w-full rounded-lg border border-[rgba(28,25,21,0.14)] bg-[#F7F9FC] p-2.5 font-mono-tabular text-[11px] dark:border-[rgba(244,239,229,0.18)] dark:bg-[#0D1424] dark:text-[#F4EFE5]"
                />
                <button
                  type="button"
                  onClick={handleImportPaste}
                  className="cursor-pointer rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  Validate & Import JSON
                </button>
              </div>
            )}

            {confirmResetOpen && (
              <div className="mt-4 space-y-2.5 rounded-lg border border-rose-500/35 bg-rose-500/10 p-3.5">
                <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                  Confirm full paper account reset? This clears all paper orders and resets cash.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-[11px] text-[#474139] dark:text-[#C6BEB0]">
                    New starting balance (INR)
                  </label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={resetBalanceInput}
                    onChange={(e) => setResetBalanceInput(e.target.value)}
                    className="h-8 w-40 rounded-md border border-rose-500/35 bg-[#FCFBF7] px-2 font-mono-tabular text-xs dark:bg-[#201E1A] dark:text-[#F4EFE5]"
                  />
                </div>
                {resetError && (
                  <p className="text-[11px] text-rose-700 dark:text-rose-300" role="alert">
                    {resetError}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmReset}
                    className="cursor-pointer rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Yes, Reset Paper Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(false)}
                    className="cursor-pointer rounded-md border border-[rgba(28,25,21,0.14)] bg-[#FCFBF7] px-3 py-1.5 text-xs font-medium text-[#474139] dark:border-[rgba(244,239,229,0.2)] dark:bg-[#201E1A] dark:text-[#C6BEB0]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </PageTransition>
  );
};
