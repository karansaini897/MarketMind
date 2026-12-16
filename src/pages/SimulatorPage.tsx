import React, { useMemo, useState } from 'react';
import { RotateCcw, Sliders } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getMarketOverview, runScenarioSimulation } from '../services/marketService';
import type { ScenarioInputs } from '../types/market';
import { formatINR, formatSignedPercent } from '../utils/formatters';
import { ButtonToProgress, PageTransition } from '../components/motion/MotionPrimitives';
import { DemoDisclosure, SignedDeltaText } from '../components/ui/SignalBadges';

const BASELINE_INPUTS: ScenarioInputs = {
  interestRateBpsDelta: 0,
  inflationDeltaPct: 0,
  crudeOilDeltaPct: 0,
  usdInrDeltaPct: 0,
  volatilityShockPct: 0,
  niftyShockPct: 0,
  sectorTilt: 'None',
};

export const SimulatorPage: React.FC = () => {
  const { portfolios, activePortfolioId, pushToast } = useApp();
  const overview = getMarketOverview();
  const activePortfolio =
    portfolios.find((p) => p.id === activePortfolioId) ?? portfolios[0];

  const [inputs, setInputs] = useState<ScenarioInputs>({
    ...BASELINE_INPUTS,
    interestRateBpsDelta: 50,
    crudeOilDeltaPct: 12,
    niftyShockPct: -2.5,
  });

  const output = useMemo(
    () => runScenarioSimulation(inputs, activePortfolio),
    [inputs, activePortfolio]
  );

  const deltaValue = output.simulatedPortfolioValue - output.baselinePortfolioValue;

  const applyPreset = (name: 'hike' | 'oil' | 'rally' | 'reset') => {
    if (name === 'hike') {
      setInputs({
        interestRateBpsDelta: 100,
        inflationDeltaPct: 1.4,
        crudeOilDeltaPct: 10,
        usdInrDeltaPct: 2.5,
        volatilityShockPct: 25,
        niftyShockPct: -4.5,
        sectorTilt: 'IT',
      });
    } else if (name === 'oil') {
      setInputs({
        interestRateBpsDelta: 25,
        inflationDeltaPct: 1.8,
        crudeOilDeltaPct: 30,
        usdInrDeltaPct: 3.5,
        volatilityShockPct: 30,
        niftyShockPct: -3.5,
        sectorTilt: 'Energy',
      });
    } else if (name === 'rally') {
      setInputs({
        interestRateBpsDelta: -50,
        inflationDeltaPct: -0.8,
        crudeOilDeltaPct: -12,
        usdInrDeltaPct: -1.5,
        volatilityShockPct: -15,
        niftyShockPct: 5.5,
        sectorTilt: 'Banking',
      });
    } else {
      setInputs(BASELINE_INPUTS);
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Scenario Simulator
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Hypothetical macro stress-testing across sectors, stocks, and your active simulated
              portfolio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyPreset('hike')}
              className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-white/10 dark:bg-[#12151B] dark:hover:bg-[#181C24]"
            >
              Rate Hike Stress
            </button>
            <button
              type="button"
              onClick={() => applyPreset('oil')}
              className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-white/10 dark:bg-[#12151B] dark:hover:bg-[#181C24]"
            >
              Crude Supply Shock
            </button>
            <button
              type="button"
              onClick={() => applyPreset('rally')}
              className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-white/10 dark:bg-[#12151B] dark:hover:bg-[#181C24]"
            >
              Soft-Landing Rally
            </button>
            <button
              type="button"
              onClick={() => applyPreset('reset')}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-[#12151B] dark:text-slate-300"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Macro Sliders */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-white/8 dark:bg-[#12151B]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-white/8">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-indigo-500" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Hypothetical Macro Inputs
                </h2>
              </div>
              <ButtonToProgress
                label="Run Stress Test"
                runningLabel="Stressing"
                doneLabel="Simulated"
                onRun={() => {
                  pushToast({
                    type: 'info',
                    title: 'Hypothetical scenario evaluated',
                    description: `Simulated portfolio delta: ${formatSignedPercent(
                      output.portfolioDeltaPct
                    )}`,
                  });
                }}
                className="h-8 min-w-[136px] px-3"
              />
            </div>

            <div className="mt-4 space-y-4 text-xs">
              {[
                {
                  key: 'interestRateBpsDelta' as const,
                  label: 'Interest Rate Shift (RBI Repo)',
                  min: -150,
                  max: 150,
                  step: 25,
                  fmt: (v: number) => `${v >= 0 ? '+' : ''}${v} bps`,
                },
                {
                  key: 'inflationDeltaPct' as const,
                  label: 'CPI Inflation Shock',
                  min: -2,
                  max: 3,
                  step: 0.2,
                  fmt: (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`,
                },
                {
                  key: 'crudeOilDeltaPct' as const,
                  label: 'Brent Crude Oil Move',
                  min: -30,
                  max: 40,
                  step: 2,
                  fmt: (v: number) => `${v >= 0 ? '+' : ''}${v}%`,
                },
                {
                  key: 'usdInrDeltaPct' as const,
                  label: 'USD/INR Currency Shift',
                  min: -5,
                  max: 8,
                  step: 0.5,
                  fmt: (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`,
                },
                {
                  key: 'volatilityShockPct' as const,
                  label: 'India VIX / Volatility Shock',
                  min: -20,
                  max: 60,
                  step: 5,
                  fmt: (v: number) => `${v >= 0 ? '+' : ''}${v}%`,
                },
                {
                  key: 'niftyShockPct' as const,
                  label: 'Broad NIFTY 50 Index Move',
                  min: -15,
                  max: 15,
                  step: 0.5,
                  fmt: (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`,
                },
              ].map((ctrl) => (
                <div key={ctrl.key}>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={`slider-${ctrl.key}`}
                      className="font-medium text-slate-700 dark:text-slate-300"
                    >
                      {ctrl.label}
                    </label>
                    <span className="font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                      {ctrl.fmt(inputs[ctrl.key])}
                    </span>
                  </div>
                  <input
                    id={`slider-${ctrl.key}`}
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={inputs[ctrl.key]}
                    onChange={(e) =>
                      setInputs((prev) => ({
                        ...prev,
                        [ctrl.key]: Number(e.target.value),
                      }))
                    }
                    className="mt-1.5 w-full accent-indigo-600"
                  />
                </div>
              ))}

              <div>
                <label
                  htmlFor="sector-tilt-select"
                  className="block font-medium text-slate-700 dark:text-slate-300"
                >
                  Hypothetical Sector Rotation Tailwind
                </label>
                <select
                  id="sector-tilt-select"
                  value={inputs.sectorTilt}
                  onChange={(e) =>
                    setInputs((prev) => ({ ...prev, sectorTilt: e.target.value }))
                  }
                  className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-white/10 dark:bg-[#181C24] dark:text-slate-100"
                >
                  <option value="None">None (Neutral Sector Weights)</option>
                  {overview.sectors.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name} (+2.4% relative tilt)
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Outputs: Baseline vs Modified + Sector Difference */}
          <div className="flex flex-col gap-6 lg:col-span-7">
            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Baseline vs Modified Portfolio ({activePortfolio.name})
                </h2>
                <DemoDisclosure compact />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/8 dark:bg-[#161A22]">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Baseline Value
                  </div>
                  <div className="mt-1 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                    {formatINR(output.baselinePortfolioValue, 0)}
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/8 p-4">
                  <div className="text-[11px] text-indigo-600 dark:text-indigo-300">
                    Simulated Scenario Value
                  </div>
                  <div className="mt-1 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                    {formatINR(output.simulatedPortfolioValue, 0)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/8 dark:bg-[#161A22]">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Net Scenario Impact
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-mono-tabular text-lg font-bold">
                    <SignedDeltaText
                      value={output.portfolioDeltaPct}
                      formatted={formatSignedPercent(output.portfolioDeltaPct)}
                    />
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    {deltaValue >= 0 ? '+' : ''}
                    {formatINR(deltaValue, 0)} vs baseline
                  </div>
                </div>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {output.narrative}
              </p>
              <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-400">
                Notice: This is a hypothetical sensitivity simulation using illustrative factor
                betas, not a market forecast.
              </p>
            </section>

            {/* Sector Difference Chart */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Sector Sensitivity Impact
              </h2>
              <div className="mt-4 space-y-2.5">
                {output.sectorImpacts.map((sec) => {
                  const pos = sec.deltaPct >= 0;
                  const barW = Math.min(100, Math.abs(sec.deltaPct) * 5);
                  return (
                    <div key={sec.sector} className="grid grid-cols-12 items-center gap-3 text-xs">
                      <span className="col-span-3 font-medium text-slate-800 dark:text-slate-200">
                        {sec.sector}
                      </span>
                      <div className="col-span-7 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                        <div
                          style={{ width: `${barW}%` }}
                          className={`h-full rounded-full transition-all duration-200 ${
                            pos ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                      </div>
                      <div className="col-span-2 text-right">
                        <SignedDeltaText
                          value={sec.deltaPct}
                          formatted={formatSignedPercent(sec.deltaPct)}
                          showArrow={false}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        {/* Stock Level Breakdown */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Simulated Stock-by-Stock Price Impact
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500 dark:border-white/8 dark:text-slate-400">
                <tr>
                  <th className="pb-2.5 font-medium">Stock</th>
                  <th className="pb-2.5 font-medium">Sector</th>
                  <th className="pb-2.5 text-right font-medium">Baseline Price</th>
                  <th className="pb-2.5 text-right font-medium">Simulated Price</th>
                  <th className="pb-2.5 text-right font-medium">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {output.stockImpacts.map((s) => (
                  <tr key={s.symbol} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <td className="py-2.5 font-semibold text-slate-900 dark:text-white">
                      {s.symbol}{' '}
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        · {s.name}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-600 dark:text-slate-300">{s.sector}</td>
                    <td className="py-2.5 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
                      {formatINR(s.baselinePrice)}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular font-semibold text-slate-900 dark:text-white">
                      {formatINR(s.simulatedPrice)}
                    </td>
                    <td className="py-2.5 text-right">
                      <SignedDeltaText
                        value={s.deltaPct}
                        formatted={formatSignedPercent(s.deltaPct)}
                      />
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
