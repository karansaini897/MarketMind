import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw, RotateCcw, Sliders, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getMarketOverview, runScenarioSimulation } from '../services/marketService';
import {
  requestScenarioNarrative,
  type ScenarioNarrativeData,
} from '../services/analystService';
import type { ScenarioInputs } from '../types/market';
import { analyzePortfolio, buildWhatIfTrajectory } from '../utils/analytics';
import { getStockList } from '../services/marketService';
import { formatINR, formatSignedPercent } from '../utils/formatters';
import {
  ButtonToProgress,
  PageTransition,
  TabPillGuide,
} from '../components/motion/MotionPrimitives';
import { ScenarioTrajectoryChart } from '../components/charts/DataVisuals';
import { AISignalTag, SignedDeltaText } from '../components/ui/SignalBadges';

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
  const [searchParams] = useSearchParams();
  const { portfolios, activePortfolioId, pushToast } = useApp();
  const overview = getMarketOverview();
  const stocks = getStockList();
  const stockMap = useMemo(
    () => Object.fromEntries(stocks.map((s) => [s.symbol, s])),
    [stocks]
  );
  const activePortfolio =
    portfolios.find((p) => p.id === activePortfolioId) ?? portfolios[0];

  const [horizonDays, setHorizonDays] = useState<30 | 90 | 180>(90);
  const [inputs, setInputs] = useState<ScenarioInputs>(() => ({
    ...BASELINE_INPUTS,
    interestRateBpsDelta: Number(searchParams.get('rate') ?? 50),
    inflationDeltaPct: Number(searchParams.get('inflation') ?? 0),
    crudeOilDeltaPct: Number(searchParams.get('oil') ?? 12),
    niftyShockPct: Number(searchParams.get('nifty') ?? -2.5),
    sectorTilt: searchParams.get('sector') || 'None',
  }));
  const [narrativeLang, setNarrativeLang] = useState<'en' | 'hi'>('en');
  const [narrativeLoading, setNarrativeLoading] = useState(false);
  const [narrativeError, setNarrativeError] = useState<string | null>(null);
  const [aiNarrative, setAiNarrative] = useState<ScenarioNarrativeData | null>(null);

  const output = useMemo(
    () => runScenarioSimulation(inputs, activePortfolio),
    [inputs, activePortfolio]
  );
  const portfolioMetrics = useMemo(
    () => analyzePortfolio(activePortfolio, stockMap),
    [activePortfolio, stockMap]
  );
  const trajectoryPoints = useMemo(
    () =>
      buildWhatIfTrajectory(
        output.baselinePortfolioValue,
        Math.max(12, portfolioMetrics.estimatedAnnualVol),
        output.portfolioDeltaPct,
        horizonDays
      ),
    [
      output.baselinePortfolioValue,
      portfolioMetrics.estimatedAnnualVol,
      output.portfolioDeltaPct,
      horizonDays,
    ]
  );

  const deltaValue = output.simulatedPortfolioValue - output.baselinePortfolioValue;

  const handleGenerateNarrative = async (lang: 'en' | 'hi' = narrativeLang) => {
    setNarrativeLang(lang);
    setNarrativeLoading(true);
    setNarrativeError(null);
    const res = await requestScenarioNarrative({
      language: lang,
      inputs,
      output,
    });
    setNarrativeLoading(false);
    if (res.ok) {
      setAiNarrative(res.data);
    } else {
      setNarrativeError(res.error);
      pushToast({
        type: 'warning',
        title: 'AI narrative unavailable',
        description: res.error,
      });
    }
  };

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
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(28,25,21,0.08)] pb-4 lg:flex-row lg:items-end dark:border-[rgba(244,239,229,0.12)]">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
                What-If Scenario Simulator
              </h1>
              <AISignalTag label="Hypothetical Stress" compact />
            </div>
            <p className="mt-1 text-sm text-[#474139] dark:text-[#C6BEB0]">
              Model interest rate, crude oil, inflation, and FX shocks against your simulated portfolio trajectory.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyPreset('hike')}
              className="cursor-pointer rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-3 py-1.5 text-xs font-medium hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A] dark:hover:bg-[#312D27]"
            >
              Rate Hike Stress
            </button>
            <button
              type="button"
              onClick={() => applyPreset('oil')}
              className="cursor-pointer rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-3 py-1.5 text-xs font-medium hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A] dark:hover:bg-[#312D27]"
            >
              Crude Supply Shock
            </button>
            <button
              type="button"
              onClick={() => applyPreset('rally')}
              className="cursor-pointer rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-3 py-1.5 text-xs font-medium hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A] dark:hover:bg-[#312D27]"
            >
              Soft-Landing Rally
            </button>
            <button
              type="button"
              onClick={() => applyPreset('reset')}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-3 py-1.5 text-xs font-medium text-[#474139] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A] dark:text-[#C6BEB0]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Macro Sliders */}
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex items-center justify-between border-b border-[rgba(28,25,21,0.08)] pb-3 dark:border-[rgba(244,239,229,0.12)]">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
                <h2 className="font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Hypothetical Macro Levers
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
                      className="font-medium text-[#474139] dark:text-[#C6BEB0]"
                    >
                      {ctrl.label}
                    </label>
                    <span className="font-mono-tabular font-semibold text-[#2563EB] dark:text-[#60A5FA]">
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
                    className="mt-1.5 w-full accent-[#2563EB]"
                  />
                </div>
              ))}

              <div>
                <label
                  htmlFor="sector-tilt-select"
                  className="block font-medium text-[#474139] dark:text-[#C6BEB0]"
                >
                  Hypothetical Sector Rotation Tailwind
                </label>
                <select
                  id="sector-tilt-select"
                  value={inputs.sectorTilt}
                  onChange={(e) =>
                    setInputs((prev) => ({ ...prev, sectorTilt: e.target.value }))
                  }
                  className="mt-1.5 h-9 w-full rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-3 text-xs text-[#1C1915] dark:border-[rgba(244,239,229,0.15)] dark:bg-[#282520] dark:text-[#F4EFE5]"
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

          {/* Outputs: What-If Trajectory Cone + Baseline vs Modified + Sector Difference */}
          <div className="flex flex-col gap-6 lg:col-span-7">
            <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(28,25,21,0.08)] pb-3 dark:border-[rgba(244,239,229,0.12)]">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    Simulated What-If Trajectory ({activePortfolio.name})
                  </h2>
                  <p className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
                    Baseline Bull/Bear volatility cone vs custom macro shock trajectory
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <TabPillGuide
                    ariaLabel="Scenario horizon days"
                    value={String(horizonDays)}
                    onChange={(v) => setHorizonDays(Number(v) as 30 | 90 | 180)}
                    options={[
                      { value: '30', label: '30D' },
                      { value: '90', label: '90D' },
                      { value: '180', label: '180D' },
                    ]}
                  />
                </div>
              </div>

              <div className="mt-4">
                <ScenarioTrajectoryChart points={trajectoryPoints} />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-md border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-3.5 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520]">
                  <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
                    Baseline Value
                  </div>
                  <div className="mt-1 font-mono-tabular text-base font-bold text-[#1C1915] dark:text-[#F4EFE5]">
                    {formatINR(output.baselinePortfolioValue, 0)}
                  </div>
                </div>

                <div className="rounded-md border border-[#EC72C5]/35 bg-[#EC72C5]/10 p-3.5">
                  <div className="text-[11px] text-[#C83D9A] dark:text-[#EC72C5]">
                    Shocked Scenario Value
                  </div>
                  <div className="mt-1 font-mono-tabular text-base font-bold text-[#1C1915] dark:text-[#F4EFE5]">
                    {formatINR(output.simulatedPortfolioValue, 0)}
                  </div>
                </div>

                <div className="rounded-md border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-3.5 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520]">
                  <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
                    Net Scenario Impact
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-mono-tabular text-base font-bold">
                    <SignedDeltaText
                      value={output.portfolioDeltaPct}
                      formatted={formatSignedPercent(output.portfolioDeltaPct)}
                    />
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                    {deltaValue >= 0 ? '+' : ''}
                    {formatINR(deltaValue, 0)} vs baseline
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-md border border-[rgba(28,25,21,0.08)] bg-[#F6F3EC]/80 p-4 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    Scenario Narrative
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-md border border-[rgba(28,25,21,0.12)] p-0.5 text-[10px] font-semibold dark:border-[rgba(244,239,229,0.15)]">
                      <button
                        type="button"
                        onClick={() => void handleGenerateNarrative('en')}
                        className={`cursor-pointer rounded px-2 py-0.5 ${
                          narrativeLang === 'en'
                            ? 'bg-[#2563EB] text-white'
                            : 'text-[#635B50] dark:text-[#C6BEB0]'
                        }`}
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGenerateNarrative('hi')}
                        className={`cursor-pointer rounded px-2 py-0.5 ${
                          narrativeLang === 'hi'
                            ? 'bg-[#2563EB] text-white'
                            : 'text-[#635B50] dark:text-[#C6BEB0]'
                        }`}
                      >
                        HI
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={narrativeLoading}
                      onClick={() => void handleGenerateNarrative(narrativeLang)}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[#EC72C5]/45 bg-[#EC72C5]/12 px-2.5 text-[11px] font-semibold text-[#A91E73] hover:bg-[#EC72C5]/20 disabled:opacity-60 whitespace-nowrap dark:text-[#EC72C5]"
                    >
                      {narrativeLoading ? (
                        <RefreshCw className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      {narrativeLoading ? 'Writing...' : 'Explain with Gemini'}
                    </button>
                  </div>
                </div>
                {narrativeError && (
                  <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">
                    AI unavailable: {narrativeError}
                  </p>
                )}
                <p className="mt-2 text-xs leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
                  {aiNarrative ? aiNarrative.narrative : output.narrative}
                </p>
                {aiNarrative && (
                  <p className="mt-1.5 text-[11px] font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                    Takeaway: {aiNarrative.keyTakeaway}
                  </p>
                )}
              </div>
              <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-400">
                Notice: Hypothetical sensitivity model using approximate factor betas, not a market forecast. AI narrative uses only the computed numbers shown above.
              </p>
            </section>

            {/* Sector Difference Chart */}
            <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Sector Sensitivity Impact
              </h2>
              <div className="mt-4 space-y-2.5">
                {output.sectorImpacts.map((sec) => {
                  const pos = sec.deltaPct >= 0;
                  const barW = Math.min(100, Math.abs(sec.deltaPct) * 5);
                  return (
                    <div key={sec.sector} className="grid grid-cols-12 items-center gap-3 text-xs">
                      <span className="col-span-3 font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                        {sec.sector}
                      </span>
                      <div className="col-span-7 h-2 overflow-hidden rounded-full bg-[#EBE6DA] dark:bg-[#1A1815]">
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
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
            Simulated Stock-by-Stock Price Impact
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[rgba(28,25,21,0.08)] text-[#635B50] dark:border-[rgba(244,239,229,0.12)] dark:text-[#9D9587]">
                <tr>
                  <th className="pb-2.5 font-medium">Stock</th>
                  <th className="pb-2.5 font-medium">Sector</th>
                  <th className="pb-2.5 text-right font-medium">Baseline Price</th>
                  <th className="pb-2.5 text-right font-medium">Simulated Price</th>
                  <th className="pb-2.5 text-right font-medium">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(28,25,21,0.06)] dark:divide-[rgba(244,239,229,0.08)]">
                {output.stockImpacts.map((s) => (
                  <tr key={s.symbol} className="hover:bg-[#EBE6DA]/70 dark:hover:bg-[#282520]">
                    <td className="py-2.5 font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                      {s.symbol}{' '}
                      <span className="font-normal text-[#635B50] dark:text-[#C6BEB0]">
                        · {s.name}
                      </span>
                    </td>
                    <td className="py-2.5 text-[#474139] dark:text-[#C6BEB0]">{s.sector}</td>
                    <td className="py-2.5 text-right font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                      {formatINR(s.baselinePrice)}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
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
