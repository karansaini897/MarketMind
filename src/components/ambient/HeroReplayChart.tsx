import React, { useEffect, useMemo, useRef } from 'react';
import { getStockHistory } from '../../services/marketService';
import { subscribeAmbientClock } from '../../utils/ambientClock';
import { useAmbientLoopActive } from '../../hooks/useAmbientAllowed';
import { formatINR } from '../../utils/formatters';

interface HeroReplayChartProps {
  symbol: string;
}

const VISIBLE_CANDLES = 36;
const CONE_STEPS = 8;
const VIEW_W = 640;
const VIEW_H = 220;
const PAD_L = 12;
const PAD_R = 132;
const PAD_T = 22;
const PAD_B = 24;
const PLOT_W = VIEW_W - PAD_L - PAD_R;
const PLOT_H = VIEW_H - PAD_T - PAD_B;
const CANDLE_MS = 1150;
const SCAN_MS = 8000;

const HeroReplayChart: React.FC<HeroReplayChartProps> = ({ symbol }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { active, isMobile, reduced } = useAmbientLoopActive(containerRef, {
    disableOnMobile: true,
  });

  const allCandles = useMemo(() => {
    const raw = getStockHistory(symbol, '6M');
    if (raw.length >= VISIBLE_CANDLES + 10) return raw.slice(-72);
    return raw;
  }, [symbol]);

  // SVG DOM refs updated directly by ambientClock (ZERO per-frame React state)
  const wickRefs = useRef<(SVGLineElement | null)[]>([]);
  const bodyRefs = useRef<(SVGRectElement | null)[]>([]);
  const lineRef = useRef<SVGPolylineElement | null>(null);
  const coneRef = useRef<SVGPolygonElement | null>(null);
  const medianRef = useRef<SVGPolylineElement | null>(null);
  const scanLineRef = useRef<SVGLineElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const tooltipDateRef = useRef<HTMLSpanElement | null>(null);
  const tooltipPriceRef = useRef<HTMLSpanElement | null>(null);
  const lastPriceTagRef = useRef<HTMLSpanElement | null>(null);

  const stateRef = useRef({
    candleCursor: VISIBLE_CANDLES,
    candleElapsed: 0,
    scanElapsed: 0,
    minP: 0,
    maxP: 1,
    activeSlice: allCandles.slice(0, VISIBLE_CANDLES),
  });

  const drawFrame = (cursor: number, progress: number) => {
    const total = allCandles.length;
    if (total === 0) return;

    const slice = [];
    for (let i = VISIBLE_CANDLES - 1; i >= 0; i--) {
      const idx = ((cursor - i) % total + total) % total;
      slice.push(allCandles[idx]);
    }
    stateRef.current.activeSlice = slice;

    let minP = Infinity;
    let maxP = -Infinity;
    for (const c of slice) {
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
    }
    const pad = Math.max((maxP - minP) * 0.14, 1);
    minP -= pad;
    maxP += pad;
    const span = maxP - minP;
    stateRef.current.minP = minP;
    stateRef.current.maxP = maxP;

    const toY = (price: number) => PAD_T + ((maxP - price) / span) * PLOT_H;
    const stepX = PLOT_W / VISIBLE_CANDLES;
    const shiftX = -progress * stepX;

    const closePts: string[] = [];
    let lastY = PAD_T + PLOT_H / 2;
    let lastClose = slice[slice.length - 1]?.close ?? 0;

    for (let i = 0; i < VISIBLE_CANDLES; i++) {
      const c = slice[i];
      const wick = wickRefs.current[i];
      const body = bodyRefs.current[i];
      if (!c || !wick || !body) continue;

      const xCenter = PAD_L + (i + 0.5) * stepX + shiftX;
      const isUp = c.close >= c.open;
      const isLast = i === VISIBLE_CANDLES - 1;
      const lerpClose = isLast ? c.open + (c.close - c.open) * Math.min(1, progress * 1.15) : c.close;

      const highY = toY(isLast ? Math.max(c.open, lerpClose, (c.high + c.open) * 0.5) : c.high);
      const lowY = toY(isLast ? Math.min(c.open, lerpClose, (c.low + c.open) * 0.5) : c.low);
      const openY = toY(c.open);
      const closeY = toY(lerpClose);
      const color = isUp ? '#10B981' : '#F43F5E';

      wick.setAttribute('x1', xCenter.toFixed(1));
      wick.setAttribute('x2', xCenter.toFixed(1));
      wick.setAttribute('y1', highY.toFixed(1));
      wick.setAttribute('y2', lowY.toFixed(1));
      wick.setAttribute('stroke', color);

      const bodyW = Math.max(3, stepX * 0.56);
      body.setAttribute('x', (xCenter - bodyW / 2).toFixed(1));
      body.setAttribute('y', Math.min(openY, closeY).toFixed(1));
      body.setAttribute('width', bodyW.toFixed(1));
      body.setAttribute('height', Math.max(1.5, Math.abs(closeY - openY)).toFixed(1));
      body.setAttribute('fill', color);

      closePts.push(`${xCenter.toFixed(1)},${closeY.toFixed(1)}`);
      if (isLast) {
        lastY = closeY;
        lastClose = lerpClose;
      }
    }

    if (lineRef.current) {
      lineRef.current.setAttribute('points', closePts.join(' '));
    }

    // Pink forecast cone re-fanning from the latest candle
    const startX = PAD_L + (VISIBLE_CANDLES - 0.5) * stepX + shiftX;
    const coneW = PAD_R - 14;
    const upperPts: string[] = [`${startX.toFixed(1)},${lastY.toFixed(1)}`];
    const lowerPts: string[] = [];
    const medianPts: string[] = [`${startX.toFixed(1)},${lastY.toFixed(1)}`];

    // Estimate recent realized spread from visible slice
    let sumAbs = 0;
    for (let i = 1; i < slice.length; i++) {
      const prev = slice[i - 1].close || 1;
      sumAbs += Math.abs(slice[i].close - prev) / prev;
    }
    const avgStepVol = Math.max(0.008, sumAbs / Math.max(1, slice.length - 1));
    const drift = slice.length > 5 ? (slice[slice.length - 1].close - slice[slice.length - 6].close) / (slice[slice.length - 6].close || 1) : 0;

    for (let s = 1; s <= CONE_STEPS; s++) {
      const t = s / CONE_STEPS;
      const x = startX + t * coneW;
      const spreadPx = lastClose * avgStepVol * Math.sqrt(s) * 1.45;
      const medPx = lastClose * (1 + Math.max(-0.04, Math.min(0.04, drift * 0.35)) * t);
      upperPts.push(`${x.toFixed(1)},${toY(medPx + spreadPx).toFixed(1)}`);
      lowerPts.unshift(`${x.toFixed(1)},${toY(medPx - spreadPx).toFixed(1)}`);
      medianPts.push(`${x.toFixed(1)},${toY(medPx).toFixed(1)}`);
    }

    if (coneRef.current) {
      coneRef.current.setAttribute('points', [...upperPts, ...lowerPts].join(' '));
    }
    if (medianRef.current) {
      medianRef.current.setAttribute('points', medianPts.join(' '));
    }
    if (lastPriceTagRef.current && lastClose > 0) {
      lastPriceTagRef.current.textContent = formatINR(lastClose, 0);
    }
  };

  // Paint initial static final frame immediately (also serves reduced-motion & mobile)
  useEffect(() => {
    stateRef.current.candleCursor = Math.max(VISIBLE_CANDLES - 1, allCandles.length - 1);
    drawFrame(stateRef.current.candleCursor, 1);
    if (scanLineRef.current) {
      scanLineRef.current.setAttribute('opacity', '0');
    }
    if (tooltipRef.current) {
      tooltipRef.current.style.opacity = '0';
    }
  }, [allCandles]);

  // Continuous loop via shared ambientClock (pauses offscreen, hidden tab, reduced motion, <768px)
  useEffect(() => {
    if (!active || allCandles.length === 0) {
      if (tooltipRef.current) tooltipRef.current.style.opacity = '0';
      if (scanLineRef.current) scanLineRef.current.setAttribute('opacity', '0');
      return;
    }

    return subscribeAmbientClock((_now, dt) => {
      const st = stateRef.current;
      st.candleElapsed += dt;
      while (st.candleElapsed >= CANDLE_MS) {
        st.candleElapsed -= CANDLE_MS;
        st.candleCursor = (st.candleCursor + 1) % allCandles.length;
      }
      const candleProgress = st.candleElapsed / CANDLE_MS;
      drawFrame(st.candleCursor, candleProgress);

      // Vertical scan line sweeping left-to-right every 8s
      st.scanElapsed = (st.scanElapsed + dt) % SCAN_MS;
      const scanT = st.scanElapsed / SCAN_MS;
      const scanX = PAD_L + scanT * PLOT_W;

      if (scanLineRef.current) {
        scanLineRef.current.setAttribute('x1', scanX.toFixed(1));
        scanLineRef.current.setAttribute('x2', scanX.toFixed(1));
        const edgeFade = scanT < 0.05 ? scanT / 0.05 : scanT > 0.94 ? (1 - scanT) / 0.06 : 1;
        scanLineRef.current.setAttribute('opacity', (0.65 * edgeFade).toFixed(2));
      }

      const candleIdx = Math.min(
        VISIBLE_CANDLES - 1,
        Math.max(0, Math.floor(scanT * VISIBLE_CANDLES))
      );
      const hovered = st.activeSlice[candleIdx];
      if (tooltipRef.current && hovered && containerRef.current) {
        const pctX = (scanX / VIEW_W) * 100;
        const clampedPct = Math.max(4, Math.min(68, pctX - 6));
        const edgeFade = scanT < 0.04 ? 0 : scanT > 0.95 ? 0 : 1;
        tooltipRef.current.style.transform = `translate3d(${clampedPct}%, 0, 0)`;
        tooltipRef.current.style.opacity = String(edgeFade);
        if (tooltipDateRef.current) tooltipDateRef.current.textContent = hovered.time.slice(5);
        if (tooltipPriceRef.current) tooltipPriceRef.current.textContent = formatINR(hovered.close, 0);
      }
    });
  }, [active, allCandles]);

  const coneAnimClass = active && !reduced && !isMobile ? 'ambient-cone-breathe' : 'opacity-20';

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-hidden rounded border border-[rgba(28,25,21,0.14)] bg-[#FCFBF7] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815]"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-[rgba(28,25,21,0.1)] px-3 py-1.5 font-mono-tabular text-[10px] dark:border-[rgba(244,239,229,0.1)]">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">{symbol}</span>
          <span className="text-[#635B50] dark:text-[#9D9587]">6M OHLC</span>
          <span
            ref={lastPriceTagRef}
            className="text-[#1D4ED8] dark:text-[#60A5FA]"
          >
            {allCandles.length ? formatINR(allCandles[allCandles.length - 1].close, 0) : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[#A91E73] dark:text-[#EC72C5]">Forecast cone</span>
        </div>
      </div>

      {/* Chart SVG + Floating Scan Tooltip */}
      <div className="relative h-[220px] w-full">
        <div
          ref={tooltipRef}
          aria-hidden="true"
          style={{ left: 0, width: '100%' }}
          className="pointer-events-none absolute top-2 z-10 opacity-0 transition-opacity duration-150"
        >
          <div className="inline-flex items-center gap-1.5 rounded border border-[rgba(28,25,21,0.18)] bg-[#FCFBF7] px-2 py-0.5 font-mono-tabular text-[10px] text-[#1C1915] dark:border-[rgba(244,239,229,0.2)] dark:bg-[#201E1A] dark:text-[#F4EFE5]">
            <span ref={tooltipDateRef} className="text-[#635B50] dark:text-[#9D9587]" />
            <span ref={tooltipPriceRef} className="font-semibold" />
          </div>
        </div>

        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${symbol} candlestick replay chart with breathing forecast cone`}
          className="block h-full w-full"
        >
          {/* Horizontal hairlines */}
          {[0.25, 0.5, 0.75].map((r) => (
            <line
              key={r}
              x1={PAD_L}
              x2={VIEW_W - 12}
              y1={PAD_T + r * PLOT_H}
              y2={PAD_T + r * PLOT_H}
              stroke="currentColor"
              className="text-[rgba(28,25,21,0.07)] dark:text-[rgba(244,239,229,0.06)]"
              strokeWidth={1}
            />
          ))}

          {/* Divider between replay history and forecast cone */}
          <line
            x1={VIEW_W - PAD_R}
            x2={VIEW_W - PAD_R}
            y1={PAD_T - 4}
            y2={VIEW_H - PAD_B + 4}
            stroke="currentColor"
            strokeDasharray="3 3"
            className="text-[rgba(28,25,21,0.18)] dark:text-[rgba(244,239,229,0.16)]"
            strokeWidth={1}
          />

          {/* Pink Forecast Cone (opacity-only 6s breathing cycle) */}
          <polygon
            ref={coneRef}
            fill="#EC72C5"
            className={coneAnimClass}
          />
          <polyline
            ref={medianRef}
            fill="none"
            stroke="#EC72C5"
            strokeWidth={1.6}
            strokeDasharray="4 3"
          />

          {/* Replay Candlesticks */}
          {Array.from({ length: VISIBLE_CANDLES }).map((_, i) => (
            <g key={i}>
              <line
                ref={(el) => {
                  wickRefs.current[i] = el;
                }}
                strokeWidth={1}
              />
              <rect
                ref={(el) => {
                  bodyRefs.current[i] = el;
                }}
                rx={0.5}
              />
            </g>
          ))}

          {/* Blue close line */}
          <polyline
            ref={lineRef}
            fill="none"
            stroke="#3B82F6"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />

          {/* Sweeping Vertical Scan Line */}
          <line
            ref={scanLineRef}
            x1={PAD_L}
            x2={PAD_L}
            y1={PAD_T - 6}
            y2={VIEW_H - PAD_B + 6}
            stroke="#EC72C5"
            strokeWidth={1}
            opacity={0}
          />
        </svg>
      </div>
    </div>
  );
};

export default HeroReplayChart;
