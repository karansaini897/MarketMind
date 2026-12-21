import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSignalsWorthWatching, getStockList } from '../../services/marketService';
import { subscribeAmbientClock } from '../../utils/ambientClock';
import { useAmbientLoopActive } from '../../hooks/useAmbientAllowed';
import { formatSignedPercent } from '../../utils/formatters';

interface FeedItem {
  id: string;
  instrument: string;
  strength: 'Strong' | 'Moderate' | 'Weak';
  summary: string;
  route: string;
}

const VISIBLE_COUNT = 6;
const STEP_MS = 4000;

const LiveSignalFeed: React.FC = () => {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const { active } = useAmbientLoopActive(rootRef);
  const elapsedRef = useRef(0);

  const pool = useMemo<FeedItem[]>(() => {
    const base = getSignalsWorthWatching().map((s) => ({
      id: s.id,
      instrument: s.instrument,
      strength: s.strength,
      summary: s.whatHappened,
      route: s.route,
    }));

    const stocks = getStockList();
    const extras: FeedItem[] = stocks
      .slice()
      .sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent))
      .slice(0, 8)
      .map((stk) => ({
        id: `obs-${stk.symbol}`,
        instrument: stk.symbol,
        strength:
          Math.abs(stk.changePercent) >= 2.2
            ? 'Strong'
            : Math.abs(stk.changePercent) >= 1.1
              ? 'Moderate'
              : 'Weak',
        summary: `${stk.sector} move ${formatSignedPercent(stk.changePercent)} vs prior close`,
        route: `/stocks/${stk.symbol}`,
      }));

    const merged = [...base, ...extras];
    const seen = new Set<string>();
    return merged.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, []);

  const [offset, setOffset] = useState(0);

  useEffect(() => {
    if (!active || pool.length <= VISIBLE_COUNT) return;
    return subscribeAmbientClock((_now, dt) => {
      elapsedRef.current += dt;
      if (elapsedRef.current < STEP_MS) return;
      elapsedRef.current = 0;
      setOffset((prev) => (prev + 1) % pool.length);
    });
  }, [active, pool.length]);

  const visibleItems = useMemo(() => {
    const out: FeedItem[] = [];
    const count = Math.min(VISIBLE_COUNT, pool.length);
    for (let i = 0; i < count; i++) {
      out.push(pool[(offset + i) % pool.length]);
    }
    return out;
  }, [pool, offset]);

  return (
    <div
      ref={rootRef}
      aria-label="Recent deterministic signals"
      className="rounded border border-[rgba(28,25,21,0.14)] bg-[#FCFBF7] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815]"
    >
      <div className="flex items-center justify-between border-b border-[rgba(28,25,21,0.1)] px-3 py-2 font-mono-tabular text-[10px] dark:border-[rgba(244,239,229,0.1)]">
        <span className="flex items-center gap-1.5 font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
          <span
            aria-hidden="true"
            className="ambient-live-dot h-1.5 w-1.5 rounded-full bg-emerald-500"
          />
          SIGNAL FEED
        </span>
        <span className="text-[#635B50] dark:text-[#9D9587]">Deterministic · 6 rows</span>
      </div>

      <ul className="divide-y divide-[rgba(28,25,21,0.08)] overflow-hidden dark:divide-[rgba(244,239,229,0.08)]">
        {visibleItems.map((item, idx) => {
          const isBottom = idx === visibleItems.length - 1;
          const badgeTone =
            item.strength === 'Strong'
              ? 'text-[#A91E73] dark:text-[#EC72C5]'
              : item.strength === 'Moderate'
                ? 'text-[#0E7490] dark:text-[#4CC9D6]'
                : 'text-[#635B50] dark:text-[#9D9587]';
          return (
            <li
              key={item.id}
              style={{
                opacity: isBottom ? 0.55 : 1,
                transform: 'translate3d(0, 0, 0)',
              }}
              className="transition-[opacity,transform] duration-500"
            >
              <button
                type="button"
                onClick={() => navigate(item.route)}
                className="flex w-full cursor-pointer items-start justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-[#EFECE3]/70 dark:hover:bg-[#282520]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-mono-tabular text-[11px]">
                    <span
                      aria-hidden="true"
                      className={`ambient-live-dot h-1.5 w-1.5 shrink-0 rounded-full ${
                        item.strength === 'Strong' ? 'bg-[#EC72C5]' : 'bg-[#3B82F6]'
                      }`}
                    />
                    <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                      {item.instrument}
                    </span>
                    <span className={`text-[10px] ${badgeTone}`}>{item.strength}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#474139] dark:text-[#C6BEB0]">
                    {item.summary}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default LiveSignalFeed;
