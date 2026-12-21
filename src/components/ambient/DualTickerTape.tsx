import React, { useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { subscribeDataSource, getStockList, getMarketIndices } from '../../services/marketService';
import { subscribeAmbientClock } from '../../utils/ambientClock';
import { useAmbientLoopActive } from '../../hooks/useAmbientAllowed';
import { formatINR, formatIndexValue, formatSignedPercent } from '../../utils/formatters';
import { SignedDeltaText } from '../ui/SignalBadges';

export interface DualTickerTapeProps {
  sessionStatus: string;
}

const DualTickerTape: React.FC<DualTickerTapeProps> = ({ sessionStatus }) => {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const { active, isMobile, reduced } = useAmbientLoopActive(rootRef, { disableOnMobile: true });
  const priceRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  const flashRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  const lastQuotesRef = useRef<Map<string, number>>(new Map());
  const tickTimerRef = useRef(0);

  const indices = useMemo(() => getMarketIndices(), []);
  const stocks = useMemo(() => getStockList(), []);

  const rowA = useMemo(() => {
    const first = stocks.slice(0, Math.min(20, Math.ceil(stocks.length / 2)));
    return first;
  }, [stocks]);

  const rowB = useMemo(() => {
    const start = Math.min(20, Math.ceil(stocks.length / 2));
    const second = stocks.slice(start, start + 20);
    return second.length > 0 ? second : stocks.slice(0, 14);
  }, [stocks]);

  // Seed baseline prices for real quote-update flash comparisons
  useEffect(() => {
    for (const s of stocks) {
      if (!lastQuotesRef.current.has(s.symbol)) {
        lastQuotesRef.current.set(s.symbol, s.price);
      }
    }
  }, [stocks]);

  const triggerQuoteFlash = (symbol: string, newPrice: number, direction: 'up' | 'down') => {
    const priceEl = priceRefs.current.get(symbol);
    const flashEl = flashRefs.current.get(symbol);
    if (priceEl) {
      priceEl.textContent = formatINR(newPrice, 0);
      priceEl.animate(
        [
          { transform: direction === 'up' ? 'translateY(6px)' : 'translateY(-6px)', opacity: 0.45 },
          { transform: 'translateY(0)', opacity: 1 },
        ],
        { duration: 360, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
    }
    if (flashEl) {
      flashEl.style.backgroundColor =
        direction === 'up' ? 'rgba(16, 185, 129, 0.24)' : 'rgba(244, 63, 94, 0.24)';
      flashEl.classList.remove('ambient-quote-flash');
      void flashEl.offsetWidth;
      flashEl.classList.add('ambient-quote-flash');
    }
  };

  // Real quote arrival listener (fires digit roll + brief green/red flash when live quotes arrive)
  useEffect(() => {
    if (reduced) return;
    return subscribeDataSource(() => {
      const fresh = getStockList();
      for (const s of fresh) {
        const prev = lastQuotesRef.current.get(s.symbol);
        if (typeof prev === 'number' && Math.abs(s.price - prev) > 0.01) {
          triggerQuoteFlash(s.symbol, s.price, s.price > prev ? 'up' : 'down');
          lastQuotesRef.current.set(s.symbol, s.price);
        }
      }
    });
  }, [reduced]);

  // Subtle periodic digit-roll replay on real quote change signs (only when visible & active on desktop)
  useEffect(() => {
    if (!active) return;
    let cursor = 0;
    return subscribeAmbientClock((_now, dt) => {
      tickTimerRef.current += dt;
      if (tickTimerRef.current < 3800) return;
      tickTimerRef.current = 0;
      const item = stocks[cursor % stocks.length];
      cursor += 1;
      if (!item) return;
      const priceEl = priceRefs.current.get(item.symbol);
      const flashEl = flashRefs.current.get(item.symbol);
      const isUp = item.changePercent >= 0;
      if (priceEl && typeof priceEl.animate === 'function') {
        priceEl.animate(
          [
            { transform: isUp ? 'translateY(4px)' : 'translateY(-4px)', opacity: 0.65 },
            { transform: 'translateY(0)', opacity: 1 },
          ],
          { duration: 340, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
        );
      }
      if (flashEl) {
        flashEl.style.backgroundColor = isUp
          ? 'rgba(16, 185, 129, 0.22)'
          : 'rgba(244, 63, 94, 0.22)';
        flashEl.classList.remove('ambient-quote-flash');
        void flashEl.offsetWidth;
        flashEl.classList.add('ambient-quote-flash');
      }
    });
  }, [active, stocks]);

  const pauseClass = active ? '' : 'ambient-paused';

  const renderStockItem = (
    stk: (typeof stocks)[number],
    keyPrefix: string,
    trackRef: boolean
  ) => (
    <button
      key={`${keyPrefix}-${stk.symbol}`}
      type="button"
      onClick={() => navigate(`/stocks/${stk.symbol}`)}
      className="relative flex shrink-0 cursor-pointer items-center gap-2 overflow-hidden px-3 py-1 font-mono-tabular text-[11px] whitespace-nowrap hover:underline"
    >
      <span
        ref={
          trackRef
            ? (el) => {
                if (el) flashRefs.current.set(stk.symbol, el);
                else flashRefs.current.delete(stk.symbol);
              }
            : undefined
        }
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0"
      />
      <span className="relative z-10 font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
        {stk.symbol}
      </span>
      <span
        ref={
          trackRef
            ? (el) => {
                if (el) priceRefs.current.set(stk.symbol, el);
                else priceRefs.current.delete(stk.symbol);
              }
            : undefined
        }
        className="relative z-10 inline-block text-[#474139] dark:text-[#C6BEB0]"
      >
        {formatINR(stk.price, 0)}
      </span>
      <span className="relative z-10">
        <SignedDeltaText
          value={stk.changePercent}
          formatted={formatSignedPercent(stk.changePercent)}
        />
      </span>
    </button>
  );

  // Mobile (<768px): single calm scrollable strip for performance & clarity
  if (isMobile) {
    return (
      <div
        ref={rootRef}
        aria-label="NSE market snapshot strip"
        className="border-b border-[rgba(28,25,21,0.14)] bg-[#EFECE3] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815]"
      >
        <div className="mx-auto flex max-w-[1360px] items-center gap-5 overflow-x-auto px-4 py-2 font-mono-tabular text-[11px]">
          <span className="shrink-0 text-[#635B50] dark:text-[#9D9587]">
            NSE {sessionStatus}
          </span>
          {indices.map((idx) => (
            <div key={idx.id} className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">{idx.symbol}</span>
              <span className="text-[#474139] dark:text-[#C6BEB0]">{formatIndexValue(idx.value)}</span>
              <SignedDeltaText value={idx.changePercent} formatted={formatSignedPercent(idx.changePercent)} />
            </div>
          ))}
          {stocks.slice(0, 6).map((stk) => renderStockItem(stk, 'mob', false))}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      aria-label="NSE live ticker tape"
      className="ambient-marquee-pause overflow-hidden border-b border-[rgba(28,25,21,0.14)] bg-[#EFECE3] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815]"
    >
      {/* Row 1: left scroll (48s) with indices + first half of NIFTY 50 */}
      <div className="overflow-hidden border-b border-[rgba(28,25,21,0.08)] py-1 dark:border-[rgba(244,239,229,0.07)]">
        <div className={`ambient-marquee-track ${pauseClass}`}>
          {[0, 1].map((dup) => (
            <div
              key={`r1-${dup}`}
              aria-hidden={dup === 1 ? true : undefined}
              className="flex shrink-0 items-center gap-3 pr-3"
            >
              <span className="shrink-0 px-3 font-mono-tabular text-[10px] text-[#635B50] dark:text-[#9D9587]">
                NSE {sessionStatus}
              </span>
              {indices.map((idx) => (
                <div
                  key={`r1-${dup}-${idx.id}`}
                  className="flex shrink-0 items-center gap-2 px-2 font-mono-tabular text-[11px] whitespace-nowrap"
                >
                  <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    {idx.symbol}
                  </span>
                  <span className="text-[#474139] dark:text-[#C6BEB0]">
                    {formatIndexValue(idx.value)}
                  </span>
                  <SignedDeltaText
                    value={idx.changePercent}
                    formatted={formatSignedPercent(idx.changePercent)}
                  />
                </div>
              ))}
              <span
                aria-hidden="true"
                className="h-3 w-px shrink-0 bg-[rgba(28,25,21,0.16)] dark:bg-[rgba(244,239,229,0.16)]"
              />
              {rowA.map((stk) => renderStockItem(stk, `r1-${dup}`, dup === 0))}
            </div>
          ))}
        </div>
      </div>

      {/* Row 2: opposite scroll (62s) with second half of NIFTY 50 */}
      <div className="overflow-hidden py-1">
        <div className={`ambient-marquee-track-reverse ${pauseClass}`}>
          {[0, 1].map((dup) => (
            <div
              key={`r2-${dup}`}
              aria-hidden={dup === 1 ? true : undefined}
              className="flex shrink-0 items-center gap-3 pr-3"
            >
              {rowB.map((stk) => renderStockItem(stk, `r2-${dup}`, dup === 0))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default DualTickerTape;
