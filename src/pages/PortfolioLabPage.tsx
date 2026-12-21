import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Download, Plus, RefreshCw, Sparkles, Trash2, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCandleMapForSymbols, getStockList } from '../services/marketService';
import {
  requestPortfolioSummary,
  type PortfolioSummaryData,
} from '../services/analystService';
import { analyzePortfolio } from '../utils/analytics';
import {
  computePortfolioXray,
  generateSamplePortfolioCsv,
  parseHoldingsCsv,
} from '../utils/portfolioXray';
import { formatINR, formatSignedPercent } from '../utils/formatters';
import { PageTransition } from '../components/motion/MotionPrimitives';
import { AllocationDonutChart } from '../components/charts/DataVisuals';
import { AISignalTag, SignedDeltaText } from '../components/ui/SignalBadges';

export const PortfolioLabPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    portfolios,
    activePortfolioId,
    setActivePortfolioId,
    savePortfolio,
    createPortfolio,
    deletePortfolio,
    pushToast,
  } = useApp();

  const stocks = getStockList();
  const stockMap = useMemo(
    () => Object.fromEntries(stocks.map((s) => [s.symbol, s])),
    [stocks]
  );

  const activePortfolio =
    portfolios.find((p) => p.id === activePortfolioId) ?? portfolios[0];

  const analytics = useMemo(
    () => analyzePortfolio(activePortfolio, stockMap),
    [activePortfolio, stockMap]
  );

  const [addSymbol, setAddSymbol] = useState(stocks[0].symbol);
  const [addQty, setAddQty] = useState('20');
  const [addPrice, setAddPrice] = useState(String(stocks[0].price));

  const [newPfName, setNewPfName] = useState('');
  const [newPfCash, setNewPfCash] = useState('100000');
  const [formError, setFormError] = useState('');
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<PortfolioSummaryData | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const knownSymbols = useMemo(() => new Set(stocks.map((s) => s.symbol)), [stocks]);
  const candleMap = useMemo(
    () => getCandleMapForSymbols(activePortfolio.holdings.map((h) => h.symbol)),
    [activePortfolio.holdings]
  );
  const xray = useMemo(
    () => computePortfolioXray(activePortfolio.holdings, stockMap, candleMap),
    [activePortfolio.holdings, stockMap, candleMap]
  );

  const handleDownloadSampleCsv = () => {
    const csv = generateSamplePortfolioCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'marketpulse-ai-sample-portfolio.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvUpload = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseHoldingsCsv(text, knownSymbols);
    if (parsed.holdings.length === 0) {
      setCsvFeedback(parsed.errors[0] || 'No valid holdings found in CSV.');
      return;
    }
    savePortfolio({
      ...activePortfolio,
      holdings: parsed.holdings,
    });
    setCsvFeedback(
      `Imported ${parsed.holdings.length} holdings${
        parsed.skipped > 0 ? ` (${parsed.skipped} rows skipped)` : ''
      }.`
    );
    pushToast({
      type: 'success',
      title: `Imported ${parsed.holdings.length} holdings from CSV`,
      description: parsed.errors[0] || 'Portfolio X-Ray recomputed from loaded candles.',
    });
  };

  const handleSummarizeXray = async () => {
    setAiLoading(true);
    setAiError(null);
    const res = await requestPortfolioSummary({
      portfolioName: activePortfolio.name,
      totalEquityValue: Math.round(xray.totalEquityValue),
      portfolioAnnualVolPct: xray.portfolioAnnualVolPct,
      effectiveHoldingsCount: xray.effectiveHoldingsCount,
      topSector: xray.topSector,
      topVarianceContributors: xray.varianceContributions.slice(0, 3),
      highCorrelationClusters: xray.highCorrelationClusters.slice(0, 2),
      singleBiggestRisk: xray.singleBiggestRisk,
    });
    setAiLoading(false);
    if (res.ok) setAiSummary(res.data);
    else setAiError(res.error);
  };

  const handleSelectAddSymbol = (sym: string) => {
    setAddSymbol(sym);
    const stk = stockMap[sym];
    if (stk) setAddPrice(String(stk.price));
  };

  const handleAddHolding = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(addQty);
    const price = Number(addPrice);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
      setFormError('Enter a valid positive quantity and simulated purchase price.');
      return;
    }
    setFormError('');

    const existing = activePortfolio.holdings.find((h) => h.symbol === addSymbol);
    const nextHoldings = existing
      ? activePortfolio.holdings.map((h) => {
          if (h.symbol !== addSymbol) return h;
          const totalQty = h.quantity + qty;
          const weightedAvg = (h.quantity * h.avgBuyPrice + qty * price) / totalQty;
          return {
            symbol: h.symbol,
            quantity: totalQty,
            avgBuyPrice: Number(weightedAvg.toFixed(2)),
          };
        })
      : [...activePortfolio.holdings, { symbol: addSymbol, quantity: qty, avgBuyPrice: price }];

    savePortfolio({
      ...activePortfolio,
      holdings: nextHoldings,
    });
    pushToast({
      type: 'success',
      title: `Added ${qty} × ${addSymbol}`,
      description: `Updated "${activePortfolio.name}" in local state.`,
    });
  };

  const handleUpdateHolding = (symbol: string, quantity: number, avgBuyPrice: number) => {
    if (quantity <= 0) return;
    savePortfolio({
      ...activePortfolio,
      holdings: activePortfolio.holdings.map((h) =>
        h.symbol === symbol ? { ...h, quantity, avgBuyPrice: Math.max(1, avgBuyPrice) } : h
      ),
    });
  };

  const handleRemoveHolding = (symbol: string) => {
    savePortfolio({
      ...activePortfolio,
      holdings: activePortfolio.holdings.filter((h) => h.symbol !== symbol),
    });
  };

  const handleCreatePortfolio = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPfName.trim()) {
      setFormError('Enter a portfolio name before creating.');
      return;
    }
    const cash = Math.max(0, Number(newPfCash) || 0);
    setFormError('');
    createPortfolio(newPfName, cash);
    setNewPfName('');
  };

  const allComparisons = useMemo(
    () =>
      portfolios.map((pf) => ({
        pf,
        metrics: analyzePortfolio(pf, stockMap),
      })),
    [portfolios, stockMap]
  );

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(28,25,21,0.08)] pb-4 lg:flex-row lg:items-end dark:border-[rgba(244,239,229,0.12)]">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
              Portfolio Lab
            </h1>
            <p className="mt-1 text-sm text-[#474139] dark:text-[#C6BEB0]">
              CSV import, variance-contribution X-Ray, correlation clusters, and approximate historical shock replays.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                void handleCsvUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-3 text-xs font-medium text-[#474139] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A] dark:text-[#C6BEB0]"
            >
              <Download className="h-3.5 w-3.5" />
              Sample CSV
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#2563EB]/40 bg-[#2563EB]/10 px-3 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB]/18 dark:border-[#60A5FA]/40 dark:text-[#60A5FA]"
            >
              <Upload className="h-3.5 w-3.5" />
              Import CSV
            </button>
          </div>
        </div>
        {csvFeedback && (
          <div className="rounded-lg border border-[#2563EB]/25 bg-[#2563EB]/8 px-3.5 py-2 text-xs text-[#1C1915] dark:text-[#F4EFE5]">
            {csvFeedback}
          </div>
        )}

        {/* Portfolio Switcher + Create */}
        <section className="flex flex-col justify-between gap-4 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 lg:flex-row lg:items-center dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="flex flex-wrap items-center gap-2">
            {portfolios.map((pf) => {
              const active = pf.id === activePortfolio.id;
              return (
                <div key={pf.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => setActivePortfolioId(pf.id)}
                    className={`cursor-pointer whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-[rgba(28,25,21,0.1)] bg-[#EBE6DA]/70 text-[#1C1915] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#C6BEB0] dark:hover:bg-[#312D27]'
                    }`}
                  >
                    {pf.name}
                  </button>
                  {portfolios.length > 1 && active && (
                    <button
                      type="button"
                      onClick={() => deletePortfolio(pf.id)}
                      aria-label={`Delete ${pf.name}`}
                      className="ml-1 cursor-pointer rounded p-1 text-[#635B50] hover:text-rose-500 dark:text-[#9D9587] dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={handleCreatePortfolio} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newPfName}
              onChange={(e) => setNewPfName(e.target.value)}
              placeholder="New simulated portfolio..."
              aria-label="New portfolio name"
              className="h-8 w-44 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-2.5 text-xs text-[#1C1915] placeholder:text-[#635B50] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#F4EFE5] dark:placeholder:text-[#9D9587]"
            />
            <input
              type="number"
              min="0"
              value={newPfCash}
              onChange={(e) => setNewPfCash(e.target.value)}
              aria-label="Initial cash reserve"
              className="h-8 w-28 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-2.5 font-mono-tabular text-xs text-[#1C1915] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#F4EFE5]"
            />
            <button
              type="submit"
              className="inline-flex h-8 cursor-pointer whitespace-nowrap shrink-0 items-center gap-1 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-3 text-xs font-medium text-[#1C1915] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#F4EFE5] dark:hover:bg-[#312D27]"
            >
              <Plus className="h-3.5 w-3.5" />
              Create
            </button>
          </form>
        </section>

        {formError && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-700 dark:text-rose-300">
            {formError}
          </div>
        )}

        {/* Portfolio KPIs */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Total Value (Sim)</div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#1C1915] dark:text-[#F4EFE5]">
              {formatINR(analytics.totalValue, 0)}
            </div>
          </div>

          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Daily Change</div>
            <div className="mt-1 text-base font-bold">
              <SignedDeltaText
                value={analytics.dailyChangePct}
                formatted={formatSignedPercent(analytics.dailyChangePct)}
              />
            </div>
            <div className="mt-0.5 font-mono-tabular text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              {analytics.dailyChangeAbs >= 0 ? '+' : ''}
              {formatINR(analytics.dailyChangeAbs, 0)}
            </div>
          </div>

          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Total Return</div>
            <div className="mt-1 text-base font-bold">
              <SignedDeltaText
                value={analytics.totalReturnPct}
                formatted={formatSignedPercent(analytics.totalReturnPct)}
              />
            </div>
            <div className="mt-0.5 font-mono-tabular text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              {analytics.totalReturnAbs >= 0 ? '+' : ''}
              {formatINR(analytics.totalReturnAbs, 0)}
            </div>
          </div>

          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Diversification</div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#2563EB] dark:text-[#60A5FA]">
              {analytics.diversificationScore} / 100
            </div>
          </div>

          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Portfolio Beta</div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#1C1915] dark:text-[#F4EFE5]">
              {analytics.weightedBeta.toFixed(2)}
            </div>
          </div>

          <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Cash Reserve</div>
            <input
              type="number"
              min="0"
              aria-label="Edit portfolio cash reserve"
              value={activePortfolio.cashReserve}
              onChange={(e) =>
                savePortfolio({
                  ...activePortfolio,
                  cashReserve: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="mt-1 h-7 w-full rounded border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-2 font-mono-tabular text-xs font-semibold text-[#1C1915] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#F4EFE5]"
            />
          </div>
        </section>

        {/* Portfolio X-Ray */}
        <section className="space-y-4 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(28,25,21,0.08)] pb-3 dark:border-[rgba(244,239,229,0.12)]">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Portfolio X-Ray
              </h2>
              <AISignalTag label="Risk Decomposition" compact />
            </div>
            <button
              type="button"
              disabled={aiLoading || activePortfolio.holdings.length === 0}
              onClick={() => void handleSummarizeXray()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#EC72C5]/45 bg-[#EC72C5]/12 px-3 text-xs font-semibold text-[#A91E73] hover:bg-[#EC72C5]/20 disabled:opacity-60 dark:text-[#EC72C5]"
            >
              {aiLoading ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {aiLoading ? 'Summarizing...' : 'Summarize X-Ray with Gemini'}
            </button>
          </div>

          <div className="flex items-start gap-2.5 rounded-md border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Single biggest risk:{' '}
              </span>
              <span className="text-[#474139] dark:text-[#C6BEB0]">
                {xray.singleBiggestRisk}
              </span>
            </div>
          </div>

          {aiError && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              AI unavailable: {aiError}
            </p>
          )}
          {aiSummary && (
            <div className="rounded-md border border-[#EC72C5]/35 bg-[#EC72C5]/8 p-4 text-xs">
              <p className="leading-relaxed text-[#1C1915] dark:text-[#F4EFE5]">
                {aiSummary.summary}
              </p>
              <p className="mt-2 font-medium text-[#A91E73] dark:text-[#EC72C5]">
                Focus: {aiSummary.biggestRiskAction}
              </p>
              <p className="mt-1 text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
                AI-generated from computed X-Ray metrics above. Not investment advice.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Variance contribution per holding */}
            <div className="lg:col-span-5">
              <h3 className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Variance Contribution vs Weight
              </h3>
              <div className="mt-2.5 space-y-2 text-xs">
                {xray.varianceContributions.map((v) => (
                  <div key={v.symbol} className="space-y-1">
                    <div className="flex justify-between font-mono-tabular text-[11px]">
                      <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                        {v.symbol}
                      </span>
                      <span className="text-[#635B50] dark:text-[#C6BEB0]">
                        Wt {v.weightPct}% · Risk {v.varianceSharePct}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#EBE6DA] dark:bg-[#1A1815]">
                      <div
                        style={{ width: `${Math.min(100, v.varianceSharePct)}%` }}
                        className="h-full rounded-full bg-[#EC72C5]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Correlation Clusters */}
            <div className="lg:col-span-3">
              <h3 className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Correlation Clusters
              </h3>
              {xray.highCorrelationClusters.length === 0 ? (
                <p className="mt-2 text-xs text-[#635B50] dark:text-[#C6BEB0]">
                  No pairs above 0.45 realized correlation in the trailing 90 sessions.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2 text-xs">
                  {xray.highCorrelationClusters.map((c) => (
                    <li
                      key={`${c.pair[0]}-${c.pair[1]}`}
                      className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#F6F3EC]/70 px-3 py-2 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520]"
                    >
                      <div className="flex justify-between font-mono-tabular font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                        <span>
                          {c.pair[0]} / {c.pair[1]}
                        </span>
                        <span className="text-[#0E90A0] dark:text-[#4CC9D6]">
                          {c.correlation.toFixed(2)}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
                        {c.label}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Approximate Historical Shock Replays */}
            <div className="lg:col-span-4">
              <h3 className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Historical Shock Replays (Approximate)
              </h3>
              <ul className="mt-2.5 space-y-2 text-xs">
                {xray.shockReplays.map((sh) => (
                  <li
                    key={sh.id}
                    className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#F6F3EC]/70 p-2.5 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                        {sh.name}
                      </span>
                      <span className="font-mono-tabular font-bold text-rose-600 dark:text-rose-400">
                        {sh.estimatedPortfolioDropPct}%
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
                      Est. drawdown: {formatINR(sh.estimatedLossInr, 0)} · {sh.period}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Allocation Charts */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <h2 className="mb-4 font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              Asset Allocation (Including Cash)
            </h2>
            <AllocationDonutChart
              items={[
                ...analytics.assetAllocations.map((a) => ({
                  label: a.symbol,
                  value: a.value,
                  weightPct: a.weightPct,
                })),
                ...(analytics.cashReserve > 0
                  ? [
                      {
                        label: 'Cash Reserve',
                        value: analytics.cashReserve,
                        weightPct:
                          analytics.totalValue > 0
                            ? (analytics.cashReserve / analytics.totalValue) * 100
                            : 100,
                      },
                    ]
                  : []),
              ]}
              centerTitle="Total"
              centerValue={formatINR(analytics.totalValue, 0)}
            />
          </section>

          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <h2 className="mb-4 font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              Equity Sector Exposure
            </h2>
            {analytics.sectorAllocations.length === 0 ? (
              <p className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
                Add holdings below to inspect sector concentration.
              </p>
            ) : (
              <AllocationDonutChart
                items={analytics.sectorAllocations.map((s) => ({
                  label: s.sector,
                  value: s.value,
                  weightPct: s.weightPct,
                }))}
                centerTitle="Sectors"
                centerValue={`${analytics.sectorAllocations.length}`}
              />
            )}
          </section>
        </div>

        {/* Add Holding + Holdings Table */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="flex flex-col justify-between gap-4 border-b border-[rgba(28,25,21,0.08)] pb-4 lg:flex-row lg:items-center dark:border-[rgba(244,239,229,0.1)]">
            <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              Simulated Holdings ({activePortfolio.holdings.length})
            </h2>

            <form onSubmit={handleAddHolding} className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Stock to add"
                value={addSymbol}
                onChange={(e) => handleSelectAddSymbol(e.target.value)}
                className="h-9 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-2.5 text-xs text-[#1C1915] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#F4EFE5]"
              >
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} ({formatINR(s.price)})
                  </option>
                ))}
              </select>

              <input
                type="number"
                min="1"
                value={addQty}
                onChange={(e) => setAddQty(e.target.value)}
                placeholder="Qty"
                aria-label="Quantity to add"
                className="h-9 w-20 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-2.5 font-mono-tabular text-xs text-[#1C1915] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#F4EFE5]"
              />

              <input
                type="number"
                step="0.01"
                min="1"
                value={addPrice}
                onChange={(e) => setAddPrice(e.target.value)}
                placeholder="Avg Buy"
                aria-label="Simulated buy price"
                className="h-9 w-28 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-2.5 font-mono-tabular text-xs text-[#1C1915] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#F4EFE5]"
              />

              <button
                type="submit"
                className="inline-flex h-9 cursor-pointer whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#60A5FA]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Holding
              </button>
            </form>
          </div>

          {activePortfolio.holdings.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#635B50] dark:text-[#C6BEB0]">
              0 holdings in this simulated portfolio. Add a NIFTY 50 ticker, quantity, and entry price above to compute beta, weights, and drawdown.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[rgba(28,25,21,0.08)] text-[#635B50] dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
                  <tr>
                    <th className="pb-2.5 font-medium">Stock</th>
                    <th className="pb-2.5 text-right font-medium">Qty</th>
                    <th className="pb-2.5 text-right font-medium">Avg Buy (Sim)</th>
                    <th className="pb-2.5 text-right font-medium">Current (Sim)</th>
                    <th className="pb-2.5 text-right font-medium">Value</th>
                    <th className="pb-2.5 text-right font-medium">Return</th>
                    <th className="pb-2.5 text-right font-medium">Weight</th>
                    <th className="pb-2.5 text-right font-medium">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(28,25,21,0.06)] dark:divide-[rgba(244,239,229,0.07)]">
                  {activePortfolio.holdings.map((h) => {
                    const stk = stockMap[h.symbol];
                    if (!stk) return null;
                    const value = h.quantity * stk.price;
                    const retPct = ((stk.price - h.avgBuyPrice) / h.avgBuyPrice) * 100;
                    const weightPct =
                      analytics.totalValue > 0 ? (value / analytics.totalValue) * 100 : 0;

                    return (
                      <tr
                        key={h.symbol}
                        className="hover:bg-[#EBE6DA]/55 dark:hover:bg-[#312D27]/45"
                      >
                        <td className="py-2.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/stocks/${stk.symbol}`)}
                            className="cursor-pointer text-left font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                          >
                            {stk.symbol}
                          </button>
                          <div className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                            {stk.sector}
                          </div>
                        </td>
                        <td className="py-2.5 text-right">
                          <input
                            type="number"
                            min="1"
                            aria-label={`Quantity for ${h.symbol}`}
                            value={h.quantity}
                            onChange={(e) =>
                              handleUpdateHolding(
                                h.symbol,
                                Math.max(1, Number(e.target.value) || 1),
                                h.avgBuyPrice
                              )
                            }
                            className="h-7 w-18 rounded border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-2 text-right font-mono-tabular text-[#1C1915] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#F4EFE5]"
                          />
                        </td>
                        <td className="py-2.5 text-right">
                          <input
                            type="number"
                            min="1"
                            step="0.5"
                            aria-label={`Buy price for ${h.symbol}`}
                            value={h.avgBuyPrice}
                            onChange={(e) =>
                              handleUpdateHolding(
                                h.symbol,
                                h.quantity,
                                Math.max(1, Number(e.target.value) || 1)
                              )
                            }
                            className="h-7 w-24 rounded border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-2 text-right font-mono-tabular text-[#1C1915] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#F4EFE5]"
                          />
                        </td>
                        <td className="py-2.5 text-right font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
                          {formatINR(stk.price)}
                        </td>
                        <td className="py-2.5 text-right font-mono-tabular font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                          {formatINR(value, 0)}
                        </td>
                        <td className="py-2.5 text-right">
                          <SignedDeltaText
                            value={retPct}
                            formatted={formatSignedPercent(retPct)}
                          />
                        </td>
                        <td className="py-2.5 text-right font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                          {weightPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveHolding(h.symbol)}
                            aria-label={`Remove ${h.symbol}`}
                            className="cursor-pointer rounded p-1 text-[#635B50] hover:text-rose-500 dark:text-[#9D9587] dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Portfolio Comparison */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
            Saved Portfolio Comparison (Local State)
          </h2>
          <p className="mt-0.5 text-xs text-[#635B50] dark:text-[#C6BEB0]">
            Local portfolios only. No brokerage links or order execution.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[rgba(28,25,21,0.08)] text-[#635B50] dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
                <tr>
                  <th className="pb-2.5 font-medium">Portfolio Name</th>
                  <th className="pb-2.5 text-right font-medium">Total Value</th>
                  <th className="pb-2.5 text-right font-medium">Total Return</th>
                  <th className="pb-2.5 text-right font-medium">Est. Volatility</th>
                  <th className="pb-2.5 text-right font-medium">Beta</th>
                  <th className="pb-2.5 text-right font-medium">Diversification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(28,25,21,0.06)] dark:divide-[rgba(244,239,229,0.07)]">
                {allComparisons.map(({ pf, metrics }) => (
                  <tr
                    key={pf.id}
                    onClick={() => setActivePortfolioId(pf.id)}
                    className={`cursor-pointer transition-colors hover:bg-[#EBE6DA]/60 dark:hover:bg-[#312D27]/50 ${
                      pf.id === activePortfolio.id ? 'bg-[#2563EB]/6 dark:bg-[#60A5FA]/8' : ''
                    }`}
                  >
                    <td className="py-2.5 font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                      {pf.name}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
                      {formatINR(metrics.totalValue, 0)}
                    </td>
                    <td className="py-2.5 text-right">
                      <SignedDeltaText
                        value={metrics.totalReturnPct}
                        formatted={formatSignedPercent(metrics.totalReturnPct)}
                      />
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                      {metrics.estimatedAnnualVol.toFixed(1)}%
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                      {metrics.weightedBeta.toFixed(2)}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                      {metrics.diversificationScore}/100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PageTransition>
  );
};
