import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  buildSeedFundamentals,
  buildVolatilityRangeForecast,
  getStockList,
} from '../../services/marketService';
import {
  DEFAULT_STOCKMATCH_PREFERENCES,
  rankStockMatches,
  type StockMatchPreferences,
} from '../../utils/stockmatch';
import { subscribeAmbientClock } from '../../utils/ambientClock';
import { useAmbientLoopActive } from '../../hooks/useAmbientAllowed';

interface PresetSpec {
  id: string;
  label: string;
  patch: Partial<StockMatchPreferences>;
}

const PRESETS: PresetSpec[] = [
  {
    id: 'balanced',
    label: 'Balanced',
    patch: { riskTolerance: 'Moderate', horizon: '3M', styles: ['Stable'] },
  },
  {
    id: 'low-risk',
    label: 'Low Risk',
    patch: { riskTolerance: 'Low', horizon: '6M+', styles: ['Stable', 'Dividend'] },
  },
  {
    id: 'growth',
    label: 'Growth',
    patch: { riskTolerance: 'High', horizon: '1M', styles: ['Growth'] },
  },
  {
    id: 'dividend',
    label: 'Income',
    patch: { riskTolerance: 'Low', horizon: '6M+', styles: ['Dividend'] },
  },
];

const CHIP_CYCLE_MS = 2500;

const StockMatchDemoLoop: React.FC = () => {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const { active, reduced } = useAmbientLoopActive(rootRef);
  const [presetIdx, setPresetIdx] = useState(0);
  const [hovered, setHovered] = useState(false);
  const elapsedRef = useRef(0);

  const features = useMemo(() => {
    const stocks = getStockList().slice(0, 14);
    return stocks.map((stk) => {
      const f = buildSeedFundamentals(stk.symbol);
      return {
        symbol: stk.symbol,
        name: stk.name,
        sector: stk.sector,
        capTier: stk.marketCapTier,
        price: stk.price,
        avgVolume20d: f.avgVolume20d ?? stk.avgVolume,
        trailingReturn1M: f.trailingReturn1M,
        trailingReturn3M: f.trailingReturn3M,
        trailingReturn6M: f.trailingReturn6M,
        trailingReturn1Y: f.trailingReturn1Y,
        realizedVol60d: f.realizedVol60d,
        beta: f.beta,
        maxDrawdown1Y: f.maxDrawdown1Y,
        trailingDividendYield: f.trailingDividendYield,
        source: f.source,
      };
    });
  }, []);

  const currentPreset = PRESETS[presetIdx];

  const ranked = useMemo(() => {
    const prefs: StockMatchPreferences = {
      ...DEFAULT_STOCKMATCH_PREFERENCES,
      sectors: [],
      capTiers: ['Large Cap'],
      ...currentPreset.patch,
    };
    return rankStockMatches(features, prefs).matches.slice(0, 4);
  }, [features, currentPreset]);

  useEffect(() => {
    if (!active || hovered) return;
    return subscribeAmbientClock((_now, dt) => {
      elapsedRef.current += dt;
      if (elapsedRef.current < CHIP_CYCLE_MS) return;
      elapsedRef.current = 0;
      setPresetIdx((prev) => (prev + 1) % PRESETS.length);
    });
  }, [active, hovered]);

  return (
    <div
      ref={rootRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Preference Chips */}
      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="StockMatch preset loop">
        {PRESETS.map((preset, idx) => {
          const selected = idx === presetIdx;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                elapsedRef.current = 0;
                setPresetIdx(idx);
              }}
              className={`cursor-pointer rounded border px-2.5 py-1 font-mono-tabular text-[11px] font-medium transition-colors ${
                selected
                  ? 'border-[#1D4ED8] bg-[#1D4ED8] text-[#FCFBF7] dark:border-[#60A5FA] dark:bg-[#2563EB]'
                  : 'border-[rgba(28,25,21,0.16)] bg-[#FCFBF7] text-[#474139] hover:border-[#1D4ED8] dark:border-[rgba(244,239,229,0.16)] dark:bg-[#201E1A] dark:text-[#C6BEB0]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
        <span className="ml-auto font-mono-tabular text-[10px] text-[#635B50] dark:text-[#9D9587]">
          Auto-cycling presets
        </span>
      </div>

      {/* Shared Layout Ranking Rows */}
      <div className="divide-y divide-[rgba(28,25,21,0.14)] border-y border-[rgba(28,25,21,0.14)] dark:divide-[rgba(244,239,229,0.12)] dark:border-[rgba(244,239,229,0.12)]">
        {ranked.map((m, idx) => {
          const cone = buildVolatilityRangeForecast(m.symbol, '3M');
          return (
            <motion.button
              key={m.symbol}
              layout={!reduced}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              type="button"
              onClick={() => navigate('/stockmatch')}
              className="grid w-full cursor-pointer grid-cols-1 gap-3 py-4 text-left transition-colors hover:bg-[#E2DCCE]/60 sm:grid-cols-12 sm:items-center dark:hover:bg-[#282520]"
            >
              <div className="flex items-baseline gap-3 sm:col-span-5">
                <span
                  className={`font-mono-tabular text-xs font-semibold ${
                    idx === 0
                      ? 'text-[#9A7420] dark:text-[#D9B15C]'
                      : 'text-[#1D4ED8] dark:text-[#60A5FA]'
                  }`}
                >
                  0{idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                      {m.symbol}
                    </span>
                    {idx === 0 && (
                      <span className="rounded border border-[#9A7420]/50 px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold uppercase tracking-wide text-[#9A7420] dark:border-[#D9B15C]/60 dark:text-[#D9B15C]">
                        Top match
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs text-[#635B50] dark:text-[#9D9587]">
                    {m.sector} · {m.riskClass} risk
                  </div>
                </div>
              </div>

              <div className="space-y-2 sm:col-span-6">
                <div className="grid grid-cols-[90px_1fr_42px] items-center gap-2 font-mono-tabular text-[11px]">
                  <span className="text-[#1D4ED8] dark:text-[#60A5FA]">Match Fit</span>
                  <div className="h-1.5 overflow-hidden bg-[#DDD6C6] dark:bg-[#312D27]">
                    <div
                      style={{
                        transform: `scaleX(${Math.max(0.04, m.matchScore / 100)})`,
                      }}
                      className="h-full w-full origin-left bg-[#1D4ED8] transition-transform duration-500 ease-out dark:bg-[#60A5FA]"
                    />
                  </div>
                  <span className="text-right font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    {m.matchScore}
                  </span>
                </div>
                <div className="grid grid-cols-[90px_1fr_42px] items-center gap-2 font-mono-tabular text-[11px]">
                  <span className="text-[#A91E73] dark:text-[#EC72C5]">3M Vol Range</span>
                  <div className="h-1.5 overflow-hidden bg-[#DDD6C6] dark:bg-[#312D27]">
                    <div
                      style={{
                        transform: `scaleX(${Math.max(0.04, cone.directionalProbability / 100)})`,
                      }}
                      className="h-full w-full origin-left bg-[#A91E73] transition-transform duration-500 ease-out dark:bg-[#EC72C5]"
                    />
                  </div>
                  <span className="text-right font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    {cone.directionalProbability}%
                  </span>
                </div>
              </div>

              <div className="hidden justify-end sm:col-span-1 sm:flex">
                <ArrowUpRight className="h-4 w-4 text-[#635B50] dark:text-[#9D9587]" aria-hidden="true" />
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};

export default StockMatchDemoLoop;
