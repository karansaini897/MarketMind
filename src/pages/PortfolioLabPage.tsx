import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getStockList } from '../services/marketService';
import { analyzePortfolio } from '../utils/analytics';
import { formatINR, formatSignedPercent } from '../utils/formatters';
import { PageTransition } from '../components/motion/MotionPrimitives';
import { AllocationDonutChart } from '../components/charts/DataVisuals';
import { DemoDisclosure, SignedDeltaText } from '../components/ui/SignalBadges';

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

  // Add holding form state
  const [addSymbol, setAddSymbol] = useState(stocks[0].symbol);
  const [addQty, setAddQty] = useState('20');
  const [addPrice, setAddPrice] = useState(String(stocks[0].price));

  // New portfolio form
  const [newPfName, setNewPfName] = useState('');
  const [newPfCash, setNewPfCash] = useState('100000');
  const [formError, setFormError] = useState('');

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
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Portfolio Lab
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Simulated multi-portfolio builder, sector allocation analyzer, and diversification
              lab.
            </p>
          </div>
          <DemoDisclosure compact />
        </div>

        {/* Portfolio Switcher + Create */}
        <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center dark:border-white/8 dark:bg-[#12151B]">
          <div className="flex flex-wrap items-center gap-2">
            {portfolios.map((pf) => {
              const active = pf.id === activePortfolio.id;
              return (
                <div key={pf.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => setActivePortfolioId(pf.id)}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[#181C24] dark:text-slate-300'
                    }`}
                  >
                    {pf.name}
                  </button>
                  {portfolios.length > 1 && active && (
                    <button
                      type="button"
                      onClick={() => deletePortfolio(pf.id)}
                      aria-label={`Delete ${pf.name}`}
                      className="ml-1 cursor-pointer rounded p-1 text-slate-400 hover:text-rose-500"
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
              className="h-8 w-44 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs dark:border-white/10 dark:bg-[#181C24]"
            />
            <input
              type="number"
              min="0"
              value={newPfCash}
              onChange={(e) => setNewPfCash(e.target.value)}
              aria-label="Initial cash reserve"
              className="h-8 w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono-tabular text-xs dark:border-white/10 dark:bg-[#181C24]"
            />
            <button
              type="submit"
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium hover:bg-slate-50 dark:border-white/10 dark:bg-[#181C24] dark:hover:bg-[#202632]"
            >
              <Plus className="h-3.5 w-3.5" />
              Create
            </button>
          </form>
        </section>

        {formError && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-600 dark:text-rose-300">
            {formError}
          </div>
        )}

        {/* Portfolio KPIs */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/8 dark:bg-[#12151B]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Value (Sim)</div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
              {formatINR(analytics.totalValue, 0)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/8 dark:bg-[#12151B]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Daily Change</div>
            <div className="mt-1 text-base font-bold">
              <SignedDeltaText
                value={analytics.dailyChangePct}
                formatted={formatSignedPercent(analytics.dailyChangePct)}
              />
            </div>
            <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
              {analytics.dailyChangeAbs >= 0 ? '+' : ''}
              {formatINR(analytics.dailyChangeAbs, 0)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/8 dark:bg-[#12151B]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Return</div>
            <div className="mt-1 text-base font-bold">
              <SignedDeltaText
                value={analytics.totalReturnPct}
                formatted={formatSignedPercent(analytics.totalReturnPct)}
              />
            </div>
            <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
              {analytics.totalReturnAbs >= 0 ? '+' : ''}
              {formatINR(analytics.totalReturnAbs, 0)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/8 dark:bg-[#12151B]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Diversification</div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-indigo-600 dark:text-indigo-400">
              {analytics.diversificationScore} / 100
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/8 dark:bg-[#12151B]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Portfolio Beta</div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
              {analytics.weightedBeta.toFixed(2)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/8 dark:bg-[#12151B]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Cash Reserve</div>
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
              className="mt-1 h-7 w-full rounded border border-slate-200 bg-slate-50 px-2 font-mono-tabular text-xs font-semibold dark:border-white/10 dark:bg-[#181C24]"
            />
          </div>
        </section>

        {/* Allocation Charts */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
            <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">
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

          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
            <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">
              Equity Sector Exposure
            </h2>
            {analytics.sectorAllocations.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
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
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center dark:border-white/8">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Simulated Holdings ({activePortfolio.holdings.length})
            </h2>

            <form onSubmit={handleAddHolding} className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Stock to add"
                value={addSymbol}
                onChange={(e) => handleSelectAddSymbol(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs dark:border-white/10 dark:bg-[#181C24]"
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
                className="h-9 w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono-tabular text-xs dark:border-white/10 dark:bg-[#181C24]"
              />

              <input
                type="number"
                step="0.01"
                min="1"
                value={addPrice}
                onChange={(e) => setAddPrice(e.target.value)}
                placeholder="Avg Buy"
                aria-label="Simulated buy price"
                className="h-9 w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono-tabular text-xs dark:border-white/10 dark:bg-[#181C24]"
              />

              <button
                type="submit"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Holding
              </button>
            </form>
          </div>

          {activePortfolio.holdings.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No equity holdings in this simulated portfolio yet. Use the form above to add a
              position.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-slate-500 dark:border-white/8 dark:text-slate-400">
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
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {activePortfolio.holdings.map((h) => {
                    const stk = stockMap[h.symbol];
                    if (!stk) return null;
                    const value = h.quantity * stk.price;
                    const retPct = ((stk.price - h.avgBuyPrice) / h.avgBuyPrice) * 100;
                    const weightPct =
                      analytics.totalValue > 0 ? (value / analytics.totalValue) * 100 : 0;

                    return (
                      <tr key={h.symbol} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                        <td className="py-2.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/stocks/${stk.symbol}`)}
                            className="cursor-pointer text-left font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            {stk.symbol}
                          </button>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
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
                            className="h-7 w-18 rounded border border-slate-200 bg-slate-50 px-2 text-right font-mono-tabular dark:border-white/10 dark:bg-[#181C24]"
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
                            className="h-7 w-24 rounded border border-slate-200 bg-slate-50 px-2 text-right font-mono-tabular dark:border-white/10 dark:bg-[#181C24]"
                          />
                        </td>
                        <td className="py-2.5 text-right font-mono-tabular">
                          {formatINR(stk.price)}
                        </td>
                        <td className="py-2.5 text-right font-mono-tabular font-semibold">
                          {formatINR(value, 0)}
                        </td>
                        <td className="py-2.5 text-right">
                          <SignedDeltaText
                            value={retPct}
                            formatted={formatSignedPercent(retPct)}
                          />
                        </td>
                        <td className="py-2.5 text-right font-mono-tabular text-slate-600 dark:text-slate-300">
                          {weightPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveHolding(h.symbol)}
                            aria-label={`Remove ${h.symbol}`}
                            className="cursor-pointer rounded p-1 text-slate-400 hover:text-rose-500"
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
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Saved Portfolio Comparison (Local State)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Simulated portfolios only — no real brokerage links or order execution.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500 dark:border-white/8 dark:text-slate-400">
                <tr>
                  <th className="pb-2.5 font-medium">Portfolio Name</th>
                  <th className="pb-2.5 text-right font-medium">Total Value</th>
                  <th className="pb-2.5 text-right font-medium">Total Return</th>
                  <th className="pb-2.5 text-right font-medium">Est. Volatility</th>
                  <th className="pb-2.5 text-right font-medium">Beta</th>
                  <th className="pb-2.5 text-right font-medium">Diversification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {allComparisons.map(({ pf, metrics }) => (
                  <tr
                    key={pf.id}
                    onClick={() => setActivePortfolioId(pf.id)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  >
                    <td className="py-2.5 font-semibold text-slate-900 dark:text-white">
                      {pf.name}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular">
                      {formatINR(metrics.totalValue, 0)}
                    </td>
                    <td className="py-2.5 text-right">
                      <SignedDeltaText
                        value={metrics.totalReturnPct}
                        formatted={formatSignedPercent(metrics.totalReturnPct)}
                      />
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular">
                      {metrics.estimatedAnnualVol.toFixed(1)}%
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular">
                      {metrics.weightedBeta.toFixed(2)}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular text-indigo-600 dark:text-indigo-400">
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
