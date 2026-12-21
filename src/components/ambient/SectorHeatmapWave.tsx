import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import type { SectorSummary } from '../../types/market';
import { subscribeAmbientClock } from '../../utils/ambientClock';
import { useAmbientLoopActive } from '../../hooks/useAmbientAllowed';
import { formatSignedPercent } from '../../utils/formatters';

interface SectorHeatmapWaveProps {
  sectors: SectorSummary[];
}

const WAVE_INTERVAL_MS = 5000;

const SectorHeatmapWave: React.FC<SectorHeatmapWaveProps> = ({ sectors }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const { active } = useAmbientLoopActive(rootRef);
  const elapsedRef = useRef(0);
  const [sortMode, setSortMode] = useState<'change' | 'breadth' | 'alpha'>('change');
  const [waveCellIdx, setWaveCellIdx] = useState<number>(-1);

  const orderedSectors = useMemo(() => {
    const copy = [...sectors];
    if (sortMode === 'change') {
      copy.sort((a, b) => b.changePercent - a.changePercent);
    } else if (sortMode === 'breadth') {
      copy.sort(
        (a, b) =>
          b.advancing / Math.max(1, b.advancing + b.declining) -
          a.advancing / Math.max(1, a.advancing + a.declining)
      );
    } else {
      copy.sort((a, b) => a.name.localeCompare(b.name));
    }
    return copy;
  }, [sectors, sortMode]);

  useEffect(() => {
    if (!active || sectors.length === 0) {
      setWaveCellIdx(-1);
      return;
    }

    const modes: Array<'change' | 'breadth' | 'alpha'> = ['change', 'breadth', 'alpha'];
    let modeIdx = 0;
    let waveCursor = 0;
    let waveTick = 0;

    return subscribeAmbientClock((_now, dt) => {
      elapsedRef.current += dt;
      waveTick += dt;

      // Cross-fade wave across cells one at a time
      if (waveTick >= 420) {
        waveTick = 0;
        setWaveCellIdx(waveCursor % sectors.length);
        waveCursor += 1;
      }

      // Every 5s cycle sort order smoothly from real sector metrics
      if (elapsedRef.current >= WAVE_INTERVAL_MS) {
        elapsedRef.current = 0;
        modeIdx = (modeIdx + 1) % modes.length;
        setSortMode(modes[modeIdx]);
      }
    });
  }, [active, sectors.length]);

  const sortLabel =
    sortMode === 'change'
      ? 'Sorted by session change'
      : sortMode === 'breadth'
        ? 'Sorted by adv/decl breadth'
        : 'Sorted A to Z';

  return (
    <div ref={rootRef} aria-label="Live sector heatmap wave">
      <div className="mb-2.5 flex items-center justify-between font-mono-tabular text-[11px] text-[#635B50] dark:text-[#9D9587]">
        <span>{sectors.length} NSE sectors</span>
        <span>{sortLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {orderedSectors.map((sec, idx) => {
          const isPos = sec.changePercent > 0;
          const isNeg = sec.changePercent < 0;
          const isWaving = active && waveCellIdx === idx;
          const breadthPct = Math.round(
            (sec.advancing / Math.max(1, sec.advancing + sec.declining)) * 100
          );
          const toneClass = isPos
            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            : isNeg
              ? 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              : 'border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 text-[#474139] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#201E1A] dark:text-[#C6BEB0]';
          const Icon = isPos ? TrendingUp : isNeg ? TrendingDown : Minus;

          return (
            <div
              key={sec.id}
              style={{
                opacity: isWaving ? 0.72 : 1,
                transform: isWaving ? 'translate3d(0, -1px, 0)' : 'translate3d(0, 0, 0)',
              }}
              className={`rounded border p-3 transition-[opacity,transform] duration-500 ${toneClass}`}
            >
              <div className="truncate text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                {sec.name}
              </div>
              <div className="mt-1 flex items-center gap-1 font-mono-tabular text-sm font-semibold">
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{formatSignedPercent(sec.changePercent)}</span>
              </div>
              <div className="mt-1 font-mono-tabular text-[10px] text-[#635B50] dark:text-[#9D9587]">
                {sec.advancing} adv / {sec.declining} dec ({breadthPct}%)
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SectorHeatmapWave;
