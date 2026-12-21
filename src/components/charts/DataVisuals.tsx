import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type {
  CorrelationMatrixData,
  HistoricalForecastRecord,
  ModelForecast,
  NewsArticle,
  PredictionFactorContribution,
  PredictionSeriesPoint,
  SentimentTimelinePoint,
} from '../../types/market';
import type { NormalizedSeriesItem, ScenarioPathPoint } from '../../utils/analytics';
import { formatINR } from '../../utils/formatters';
import { useMotionEnabled } from '../motion/MotionPrimitives';

/* ============================================================================
 * 1. SPARKLINE
 * ========================================================================== */
export const Sparkline: React.FC<{
  values: number[];
  positive: boolean;
  width?: number;
  height?: number;
}> = ({ values, positive, width = 88, height = 28 }) => {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - 3 - ((v - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const stroke = positive ? '#10B981' : '#F43F5E';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <polyline
        points={pts}
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/* ============================================================================
 * 2. PREDICTION FAN CHART (Historical Electric Blue + AI Forecast Neon Pink)
 * ========================================================================== */
export const PredictionFanChart: React.FC<{
  series: PredictionSeriesPoint[];
  height?: number;
  animateDraw?: boolean;
  technicalReference?: number;
}> = ({ series, height = 310, animateDraw = true, technicalReference }) => {
  const motionEnabled = useMotionEnabled();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const pad = { top: 22, right: 20, bottom: 32, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { minVal, maxVal, anchorIdx } = useMemo(() => {
    const allVals: number[] = [];
    let anchor = 0;
    series.forEach((p, idx) => {
      if (p.actual !== undefined) allVals.push(p.actual);
      if (p.upperBound !== undefined) allVals.push(p.upperBound);
      if (p.lowerBound !== undefined) allVals.push(p.lowerBound);
      if (p.predictedCentral !== undefined) allVals.push(p.predictedCentral);
      if (p.actual !== undefined && p.predictedCentral !== undefined) {
        anchor = idx;
      }
    });
    if (technicalReference !== undefined) allVals.push(technicalReference);
    const min = Math.min(...allVals) * 0.992;
    const max = Math.max(...allVals) * 1.008;
    return { minVal: min, maxVal: max, anchorIdx: anchor };
  }, [series, technicalReference]);

  if (series.length < 2) return null;

  const toX = (idx: number) => pad.left + (idx / (series.length - 1)) * plotW;
  const toY = (val: number) =>
    pad.top + plotH - ((val - minVal) / (maxVal - minVal || 1)) * plotH;

  const actualPts = series
    .map((p, i) => (p.actual !== undefined ? `${toX(i).toFixed(1)},${toY(p.actual).toFixed(1)}` : null))
    .filter(Boolean)
    .join(' ');

  const forecastEntries = series
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.predictedCentral !== undefined);

  const centralPts = forecastEntries
    .map(({ p, i }) => `${toX(i).toFixed(1)},${toY(p.predictedCentral as number).toFixed(1)}`)
    .join(' ');

  const upperPoly = forecastEntries
    .map(({ p, i }) => `${toX(i).toFixed(1)},${toY(p.upperBound as number).toFixed(1)}`);
  const lowerPoly = [...forecastEntries]
    .reverse()
    .map(({ p, i }) => `${toX(i).toFixed(1)},${toY(p.lowerBound as number).toFixed(1)}`);
  const bandPath =
    upperPoly.length > 0 ? `M ${upperPoly.join(' L ')} L ${lowerPoly.join(' L ')} Z` : '';

  const anchorX = toX(anchorIdx);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minVal + (maxVal - minVal) * t);
  const activePoint = hoverIdx !== null ? series[hoverIdx] : null;

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible select-none"
        role="img"
        aria-label="Historical price and projected AI uncertainty band chart"
      >
        <defs>
          <linearGradient id="predPinkBandGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EC72C5" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#EC72C5" stopOpacity="0.05" />
          </linearGradient>
        </defs>

        {/* Future projected backdrop */}
        <rect
          x={anchorX}
          y={pad.top}
          width={width - pad.right - anchorX}
          height={plotH}
          className="fill-pink-500/[0.04] dark:fill-[#EC72C5]/[0.05]"
        />

        {/* Horizontal gridlines & Y ticks */}
        {yTicks.map((tick, idx) => {
          const y = toY(tick);
          return (
            <g key={idx}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-[rgba(244,239,229,0.09)]"
                strokeDasharray="3 3"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 font-mono-tabular text-[10px] dark:fill-[#9D9587]"
              >
                {Math.round(tick).toLocaleString('en-IN')}
              </text>
            </g>
          );
        })}

        {/* Optional technical reference level in Cyan */}
        {technicalReference !== undefined && (
          <g>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={toY(technicalReference)}
              y2={toY(technicalReference)}
              stroke="#4CC9D6"
              strokeDasharray="2 4"
              strokeWidth="1.1"
              opacity={0.75}
            />
            <text
              x={pad.left + 6}
              y={toY(technicalReference) - 4}
              fill="#4CC9D6"
              className="text-[9px] font-mono-tabular"
            >
              SMA20 Ref: {Math.round(technicalReference).toLocaleString('en-IN')}
            </text>
          </g>
        )}

        {/* Prediction generation marker line */}
        <line
          x1={anchorX}
          x2={anchorX}
          y1={pad.top}
          y2={pad.top + plotH}
          stroke="#EC72C5"
          strokeDasharray="4 4"
          strokeWidth="1.2"
          opacity={0.7}
        />
        <text
          x={width - pad.right - 6}
          y={pad.top + 12}
          textAnchor="end"
          className="fill-pink-600 text-[10px] font-medium dark:fill-[#EC72C5]"
        >
          Projected Horizon (Simulated AI Band)
        </text>

        {/* Uncertainty cone */}
        {bandPath && (
          <motion.path
            d={bandPath}
            fill="url(#predPinkBandGrad)"
            initial={motionEnabled && animateDraw ? { opacity: 0 } : undefined}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, delay: 0.25 }}
          />
        )}

        {/* Historical actual price path in Electric Blue */}
        <motion.polyline
          points={actualPts}
          fill="none"
          className="stroke-blue-600 dark:stroke-[#60A5FA]"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={motionEnabled && animateDraw ? { pathLength: 0 } : undefined}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        />

        {/* Central AI forecast path in Neon Pink */}
        <motion.polyline
          points={centralPts}
          fill="none"
          stroke="#EC72C5"
          strokeWidth="2.4"
          strokeDasharray="5 4"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={motionEnabled && animateDraw ? { pathLength: 0 } : undefined}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.55, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
        />

        {/* X-axis sparse non-overlapping labels */}
        {(() => {
          const lastIdx = series.length - 1;
          const candidateIndices = [0, Math.floor(anchorIdx / 2), anchorIdx, lastIdx];
          const chosen: number[] = [];
          for (const idx of candidateIndices) {
            if (idx < 0 || idx > lastIdx) continue;
            const x = toX(idx);
            if (chosen.every((prev) => Math.abs(toX(prev) - x) >= 64)) {
              chosen.push(idx);
            }
          }
          return chosen.map((idx) => (
            <text
              key={series[idx].date + idx}
              x={toX(idx)}
              y={height - 8}
              textAnchor={idx === lastIdx ? 'end' : idx === 0 ? 'start' : 'middle'}
              className="fill-slate-400 font-mono-tabular text-[10px] dark:fill-[#9D9587]"
            >
              {series[idx].date.length === 10 ? series[idx].date.slice(5) : series[idx].date}
            </text>
          ));
        })()}

        {/* Anchor point */}
        {series[anchorIdx]?.actual !== undefined && (
          <circle
            cx={anchorX}
            cy={toY(series[anchorIdx].actual as number)}
            r="4.2"
            fill="#EC72C5"
            stroke="#141311"
            strokeWidth="1.5"
          />
        )}

        {/* Hover capture columns */}
        {series.map((_p, idx) => {
          const x = toX(idx);
          const colW = plotW / series.length;
          return (
            <rect
              key={idx}
              x={x - colW / 2}
              y={pad.top}
              width={Math.max(8, colW)}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          );
        })}

        {hoverIdx !== null && activePoint && (
          <g pointerEvents="none">
            <line
              x1={toX(hoverIdx)}
              x2={toX(hoverIdx)}
              y1={pad.top}
              y2={pad.top + plotH}
              className="stroke-slate-400/50 dark:stroke-[#C6BEB0]/35"
            />
            {activePoint.actual !== undefined && (
              <circle
                cx={toX(hoverIdx)}
                cy={toY(activePoint.actual)}
                r="4"
                fill="#60A5FA"
              />
            )}
            {activePoint.predictedCentral !== undefined && (
              <circle
                cx={toX(hoverIdx)}
                cy={toY(activePoint.predictedCentral)}
                r="4"
                fill="#EC72C5"
              />
            )}
          </g>
        )}
      </svg>

      {activePoint && (
        <div className="mt-1 flex flex-wrap items-center gap-4 text-[11px] font-mono-tabular text-slate-600 dark:text-[#C6BEB0]">
          <span className="font-semibold text-slate-900 dark:text-[#F4EFE5]">{activePoint.date}</span>
          {activePoint.actual !== undefined && (
            <span className="text-blue-600 dark:text-[#60A5FA]">
              Historical: {formatINR(activePoint.actual)}
            </span>
          )}
          {activePoint.predictedCentral !== undefined && (
            <span className="text-pink-600 dark:text-[#EC72C5]">
              AI Central: {formatINR(activePoint.predictedCentral)}
            </span>
          )}
          {activePoint.lowerBound !== undefined && activePoint.upperBound !== undefined && (
            <span>
              Uncertainty Cone: {formatINR(activePoint.lowerBound)} – {formatINR(activePoint.upperBound)}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. SENTIMENT TIMELINE CHART
 * ========================================================================== */
export const SentimentTimelineChart: React.FC<{ data: SentimentTimelinePoint[] }> = ({ data }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 520;
  const h = 165;
  const pad = { top: 14, right: 16, bottom: 26, left: 32 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  if (data.length < 2) return null;

  const toX = (i: number) => pad.left + (i / (data.length - 1)) * plotW;
  const toY = (v: number) => pad.top + plotH - (v / 80) * plotH;

  const bullPts = data.map((d, i) => `${toX(i)},${toY(d.bullish)}`).join(' ');
  const neutPts = data.map((d, i) => `${toX(i)},${toY(d.neutral)}`).join(' ');
  const bearPts = data.map((d, i) => `${toX(i)},${toY(d.bearish)}`).join(' ');
  const active = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1];

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-mono-tabular text-slate-500 dark:text-[#C6BEB0]">{active.date}</span>
        <div className="flex items-center gap-3 font-mono-tabular text-[11px]">
          <span className="text-emerald-600 dark:text-emerald-400">Bullish {active.bullish}%</span>
          <span className="text-amber-600 dark:text-amber-400">Neutral {active.neutral}%</span>
          <span className="text-rose-600 dark:text-rose-400">Bearish {active.bearish}%</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Sentiment trend chart">
        {[20, 40, 60].map((v) => (
          <g key={v}>
            <line
              x1={pad.left}
              x2={w - pad.right}
              y1={toY(v)}
              y2={toY(v)}
              className="stroke-slate-200 dark:stroke-[rgba(244,239,229,0.09)]"
              strokeDasharray="3 3"
            />
            <text x={pad.left - 6} y={toY(v) + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono-tabular dark:fill-[#9D9587]">
              {v}%
            </text>
          </g>
        ))}
        <polyline points={bullPts} fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" />
        <polyline points={neutPts} fill="none" stroke="#F59E0B" strokeWidth="1.6" strokeDasharray="3 3" />
        <polyline points={bearPts} fill="none" stroke="#F43F5E" strokeWidth="2" strokeLinecap="round" />
        {data.map((d, i) => (
          <g key={d.date}>
            {i % 3 === 0 && (
              <text x={toX(i)} y={h - 6} textAnchor="middle" className="fill-slate-400 text-[9px] font-mono-tabular dark:fill-[#9D9587]">
                {d.date.slice(5)}
              </text>
            )}
            <rect
              x={toX(i) - 18}
              y={pad.top}
              width={36}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          </g>
        ))}
      </svg>
    </div>
  );
};

/* ============================================================================
 * 4. ALLOCATION DONUT CHART
 * ========================================================================== */
const ALLOC_COLORS = ['#60A5FA', '#EC72C5', '#4CC9D6', '#10B981', '#F59E0B', '#8B5CF6', '#94A3B8'];

export const AllocationDonutChart: React.FC<{
  items: { label: string; value: number; weightPct: number }[];
  centerTitle: string;
  centerValue: string;
}> = ({ items, centerTitle, centerValue }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const size = 190;
  const cx = size / 2;
  const cy = size / 2;
  const r = 68;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * r;

  let cumulative = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative shrink-0">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            strokeWidth={strokeWidth}
            className="stroke-slate-100 dark:stroke-[#312D27]"
          />
          {items.map((item, idx) => {
            const pct = Math.max(0, item.weightPct) / 100;
            const dash = pct * circumference;
            const offset = -cumulative * circumference;
            cumulative += pct;
            const color = ALLOC_COLORS[idx % ALLOC_COLORS.length];
            const isHovered = hoveredIdx === idx;
            return (
              <circle
                key={item.label}
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={color}
                strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
                transform={`rotate(-90 ${cx} ${cy})`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer transition-all duration-150"
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] text-slate-500 dark:text-[#C6BEB0]">
            {hoveredIdx !== null ? items[hoveredIdx]?.label : centerTitle}
          </span>
          <span className="mt-0.5 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-[#F4EFE5]">
            {hoveredIdx !== null ? `${items[hoveredIdx]?.weightPct.toFixed(1)}%` : centerValue}
          </span>
        </div>
      </div>

      <ul className="w-full space-y-1.5 text-xs">
        {items.slice(0, 7).map((item, idx) => (
          <li
            key={item.label}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            className="flex cursor-pointer items-center justify-between rounded px-1.5 py-0.5 transition-colors hover:bg-[#EBE6DA] dark:hover:bg-[#312D27]"
          >
            <span className="flex items-center gap-2 truncate text-slate-700 dark:text-[#C6BEB0]">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-xs"
                style={{ backgroundColor: ALLOC_COLORS[idx % ALLOC_COLORS.length] }}
              />
              <span className="truncate">{item.label}</span>
            </span>
            <span className="ml-2 shrink-0 font-mono-tabular text-slate-900 dark:text-[#F4EFE5]">
              {item.weightPct.toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/* ============================================================================
 * 5. DRAWDOWN CHART & RETURN DISTRIBUTION
 * ========================================================================== */
export const DrawdownChart: React.FC<{ data: { date: string; drawdown: number }[] }> = ({ data }) => {
  if (data.length < 2) return null;
  const w = 540;
  const h = 190;
  const pad = { top: 14, right: 16, bottom: 26, left: 46 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;
  const minDd = Math.min(-2, ...data.map((d) => d.drawdown)) * 1.1;

  const toX = (i: number) => pad.left + (i / (data.length - 1)) * plotW;
  const toY = (dd: number) => pad.top + (dd / minDd) * plotH;

  const linePts = data.map((d, i) => `${toX(i).toFixed(1)},${toY(d.drawdown).toFixed(1)}`).join(' ');
  const areaPath = `M ${toX(0)},${pad.top} L ${linePts.replace(/ /g, ' L ')} L ${toX(data.length - 1)},${pad.top} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Historical drawdown chart">
      <defs>
        <linearGradient id="ddGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#F43F5E" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((t) => {
        const val = minDd * t;
        const y = toY(val);
        return (
          <g key={t}>
            <line
              x1={pad.left}
              x2={w - pad.right}
              y1={y}
              y2={y}
              className="stroke-slate-200 dark:stroke-[rgba(244,239,229,0.09)]"
              strokeDasharray="3 3"
            />
            <text x={pad.left - 6} y={y + 3} textAnchor="end" className="fill-slate-400 font-mono-tabular text-[10px] dark:fill-[#9D9587]">
              {val.toFixed(1)}%
            </text>
          </g>
        );
      })}
      <path d={areaPath} fill="url(#ddGrad)" />
      <polyline points={linePts} fill="none" stroke="#F43F5E" strokeWidth="1.8" />
      {data.map((d, i) =>
        i === 0 || i === Math.floor(data.length / 2) || i === data.length - 1 ? (
          <text key={`${d.date}-${i}`} x={toX(i)} y={h - 6} textAnchor="middle" className="fill-slate-400 font-mono-tabular text-[9px] dark:fill-[#9D9587]">
            {d.date.slice(2, 7)}
          </text>
        ) : null
      )}
    </svg>
  );
};

export const ReturnDistributionChart: React.FC<{
  buckets: { bucket: string; frequency: number; isTail: boolean }[];
}> = ({ buckets }) => {
  const maxFreq = Math.max(1, ...buckets.map((b) => b.frequency));
  return (
    <div className="flex h-44 items-end gap-2 pt-4">
      {buckets.map((b) => {
        const heightPct = Math.max(6, (b.frequency / maxFreq) * 100);
        return (
          <div key={b.bucket} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="font-mono-tabular text-[10px] text-slate-500 dark:text-[#C6BEB0]">
              {b.frequency}
            </span>
            <div className="flex h-28 w-full items-end">
              <div
                style={{ height: `${heightPct}%` }}
                className={`w-full rounded-t transition-all ${
                  b.isTail ? 'bg-rose-500/85' : 'bg-blue-600/80 dark:bg-[#60A5FA]/80'
                }`}
              />
            </div>
            <span className="font-mono-tabular text-[9px] text-slate-500 dark:text-[#9D9587] whitespace-nowrap">
              {b.bucket}
            </span>
          </div>
        );
      })}
    </div>
  );
};

/* ============================================================================
 * 6. CORRELATION HEATMAP
 * ========================================================================== */
export const CorrelationHeatmap: React.FC<{ data: CorrelationMatrixData }> = ({ data }) => {
  const [selectedCell, setSelectedCell] = useState<{ i: number; j: number; val: number } | null>(
    null
  );

  const cellBg = (v: number) => {
    if (v >= 0.85) return 'bg-[#2563EB]/85 text-white';
    if (v >= 0.6) return 'bg-[#60A5FA]/45 text-slate-900 dark:text-white';
    if (v >= 0.35) return 'bg-[#60A5FA]/20 text-slate-800 dark:text-[#F4EFE5]';
    if (v >= 0.1) return 'bg-[#DDD6C6]/70 text-slate-700 dark:bg-[#312D27] dark:text-[#C6BEB0]';
    return 'bg-[#4CC9D6]/20 text-teal-900 dark:text-[#4CC9D6]';
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center font-mono-tabular text-[11px]">
          <thead>
            <tr>
              <th className="p-1.5 text-left text-slate-400 font-normal dark:text-[#9D9587]">Ticker</th>
              {data.symbols.map((sym) => (
                <th key={sym} className="p-1.5 font-medium text-slate-600 dark:text-[#C6BEB0]">
                  {sym.slice(0, 6)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.symbols.map((rowSym, i) => (
              <tr key={rowSym}>
                <td className="p-1.5 text-left font-medium text-slate-700 dark:text-[#F4EFE5]">
                  {rowSym}
                </td>
                {data.matrix[i].map((val, j) => (
                  <td key={`${i}-${j}`} className="p-0.5">
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedCell({ i, j, val })}
                      onFocus={() => setSelectedCell({ i, j, val })}
                      className={`w-full cursor-pointer rounded py-2 transition-transform hover:scale-[1.03] ${cellBg(val)}`}
                    >
                      {val.toFixed(2)}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="text-xs text-slate-500 dark:text-[#C6BEB0]">
        {selectedCell
          ? `${data.symbols[selectedCell.i]} vs ${data.symbols[selectedCell.j]} simulated 1Y return correlation: ${selectedCell.val.toFixed(2)}`
          : 'Hover any matrix cell to inspect pair correlation.'}
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. MODEL COMPARISON CHART (Multi-model Divergence Animation)
 * ========================================================================== */
const MODEL_LINE_COLORS = [
  '#94A3B8', // Linear Regression
  '#4CC9D6', // Random Forest (Cyan)
  '#60A5FA', // XGBoost (Electric Blue)
  '#10B981', // LSTM (Emerald)
  '#F59E0B', // GRU (Amber)
  '#8B5CF6', // Transformer (Violet)
  '#EC72C5', // Ensemble (Neon Pink AI Signature)
];

export const ModelComparisonChart: React.FC<{
  models: ModelForecast[];
  selectedIds: string[];
}> = ({ models, selectedIds }) => {
  const motionEnabled = useMotionEnabled();
  const [hoverStep, setHoverStep] = useState<number | null>(null);
  const visible = models.filter((m) => selectedIds.includes(m.modelId));

  if (visible.length === 0) {
    return (
      <div className="flex h-60 items-center justify-center rounded-md border border-dashed border-slate-300 text-xs text-slate-500 dark:border-[rgba(244,239,229,0.16)] dark:text-[#C6BEB0]">
        Select at least one model below to compare trajectories.
      </div>
    );
  }

  const w = 700;
  const h = 260;
  const pad = { top: 20, right: 94, bottom: 28, left: 62 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const allPts = visible.flatMap((m) => m.projectedPath);
  const minVal = Math.min(...allPts) * 0.994;
  const maxVal = Math.max(...allPts) * 1.006;

  const steps = visible[0].projectedPath.length;
  const toX = (i: number) => pad.left + (i / Math.max(1, steps - 1)) * plotW;
  const toY = (v: number) => pad.top + plotH - ((v - minVal) / (maxVal - minVal || 1)) * plotH;

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full select-none" role="img" aria-label="Model forecast comparison chart">
        {[0, 0.5, 1].map((t) => {
          const val = minVal + (maxVal - minVal) * t;
          const y = toY(val);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={w - pad.right}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-[rgba(244,239,229,0.09)]"
                strokeDasharray="3 3"
              />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" className="fill-slate-400 font-mono-tabular text-[10px] dark:fill-[#9D9587]">
                {Math.round(val).toLocaleString('en-IN')}
              </text>
            </g>
          );
        })}

        {visible.map((m, visIdx) => {
          const origIdx = models.findIndex((x) => x.modelId === m.modelId);
          const color = MODEL_LINE_COLORS[origIdx % MODEL_LINE_COLORS.length];
          const pts = m.projectedPath.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
          const lastVal = m.projectedPath[m.projectedPath.length - 1];
          return (
            <g key={m.modelId}>
              <motion.polyline
                points={pts}
                fill="none"
                stroke={color}
                strokeWidth={m.modelName === 'Ensemble' ? 2.8 : 1.85}
                strokeDasharray={m.modelName === 'Linear Regression' ? '4 4' : undefined}
                strokeLinecap="round"
                initial={motionEnabled ? { pathLength: 0 } : undefined}
                animate={{ pathLength: 1 }}
                transition={{
                  duration: 0.55,
                  delay: visIdx * 0.06,
                  ease: [0.16, 1, 0.3, 1],
                }}
              />
              <circle cx={toX(steps - 1)} cy={toY(lastVal)} r="3.5" fill={color} />
              <text
                x={toX(steps - 1) + 8}
                y={toY(lastVal) + 3}
                fill={color}
                className="text-[10px] font-medium"
              >
                {m.modelName === 'Linear Regression' ? 'LinReg' : m.modelName}
              </text>
            </g>
          );
        })}

        {/* Hover step guideline */}
        {hoverStep !== null && (
          <line
            x1={toX(hoverStep)}
            x2={toX(hoverStep)}
            y1={pad.top}
            y2={pad.top + plotH}
            className="stroke-slate-400/50 dark:stroke-[#C6BEB0]/35"
          />
        )}

        {Array.from({ length: steps }, (_, i) => {
          const x = toX(i);
          const colW = plotW / Math.max(1, steps - 1);
          return (
            <g key={i}>
              <text
                x={x}
                y={h - 6}
                textAnchor="middle"
                className="fill-slate-400 font-mono-tabular text-[10px] dark:fill-[#9D9587]"
              >
                {i === 0 ? 'Now' : `Step ${i}`}
              </text>
              <rect
                x={x - colW / 2}
                y={pad.top}
                width={colW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverStep(i)}
                onMouseLeave={() => setHoverStep(null)}
              />
            </g>
          );
        })}
      </svg>

      {hoverStep !== null && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-slate-600 dark:text-[#C6BEB0]">
          <span className="font-semibold text-slate-900 dark:text-[#F4EFE5]">
            {hoverStep === 0 ? 'Baseline' : `Step ${hoverStep}`}
          </span>
          {visible.map((m) => {
            const origIdx = models.findIndex((x) => x.modelId === m.modelId);
            const color = MODEL_LINE_COLORS[origIdx % MODEL_LINE_COLORS.length];
            return (
              <span key={m.modelId} style={{ color }}>
                {m.modelName === 'Linear Regression' ? 'LinReg' : m.modelName}:{' '}
                {formatINR(m.projectedPath[hoverStep])}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 8. NORMALIZED COMPARISON CHART (Base 100 Multi-Instrument View)
 * ========================================================================== */
const COMPARE_COLORS = ['#60A5FA', '#EC72C5', '#4CC9D6', '#10B981', '#F59E0B', '#8B5CF6'];

export const NormalizedComparisonChart: React.FC<{
  series: NormalizedSeriesItem[];
  height?: number;
}> = ({ series, height = 250 }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (series.length === 0 || series[0].points.length < 2) return null;

  const w = 720;
  const pad = { top: 18, right: 20, bottom: 28, left: 50 };
  const plotW = w - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allValues = series.flatMap((s) => s.points.map((p) => p.value));
  const minVal = Math.min(95, ...allValues) * 0.992;
  const maxVal = Math.max(105, ...allValues) * 1.008;
  const len = series[0].points.length;

  const toX = (i: number) => pad.left + (i / (len - 1)) * plotW;
  const toY = (v: number) => pad.top + plotH - ((v - minVal) / (maxVal - minVal || 1)) * plotH;
  const activeStep = hoverIdx !== null ? hoverIdx : len - 1;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-mono-tabular text-slate-500 dark:text-[#C6BEB0]">
          Indexed Date: {series[0].points[activeStep]?.date} (Base = 100)
        </span>
        <div className="flex flex-wrap items-center gap-4 font-mono-tabular text-[11px]">
          {series.map((s, idx) => {
            const color = COMPARE_COLORS[idx % COMPARE_COLORS.length];
            const pt = s.points[Math.min(activeStep, s.points.length - 1)];
            const delta = pt ? pt.value - 100 : s.totalReturnPct;
            return (
              <span key={s.id} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                <span className="font-medium text-slate-800 dark:text-[#F4EFE5]">{s.label}</span>
                <span style={{ color }}>
                  {pt?.value.toFixed(1)} ({delta >= 0 ? '+' : ''}
                  {delta.toFixed(2)}%)
                </span>
              </span>
            );
          })}
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${height}`} className="w-full select-none" role="img" aria-label="Normalized Base 100 comparison chart">
        {[minVal, 100, maxVal].map((val, i) => {
          const y = toY(val);
          return (
            <g key={i}>
              <line
                x1={pad.left}
                x2={w - pad.right}
                y1={y}
                y2={y}
                className={val === 100 ? 'stroke-slate-400/50 dark:stroke-[#C6BEB0]/35' : 'stroke-slate-200 dark:stroke-[rgba(244,239,229,0.08)]'}
                strokeDasharray={val === 100 ? '4 4' : '2 3'}
              />
              <text x={pad.left - 8} y={y + 3} textAnchor="end" className="fill-slate-400 font-mono-tabular text-[10px] dark:fill-[#9D9587]">
                {val.toFixed(0)}
              </text>
            </g>
          );
        })}

        {series.map((s, idx) => {
          const color = COMPARE_COLORS[idx % COMPARE_COLORS.length];
          const pts = s.points
            .map((p, i) => `${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`)
            .join(' ');
          return (
            <polyline
              key={s.id}
              points={pts}
              fill="none"
              stroke={color}
              strokeWidth={idx === 0 ? 2.3 : 1.8}
              strokeLinecap="round"
            />
          );
        })}

        {hoverIdx !== null && (
          <line
            x1={toX(hoverIdx)}
            x2={toX(hoverIdx)}
            y1={pad.top}
            y2={pad.top + plotH}
            className="stroke-slate-400/50 dark:stroke-[#C6BEB0]/35"
          />
        )}

        {[0, Math.floor(len / 2), len - 1].map((idx) => (
          <text
            key={idx}
            x={toX(idx)}
            y={height - 6}
            textAnchor={idx === len - 1 ? 'end' : idx === 0 ? 'start' : 'middle'}
            className="fill-slate-400 font-mono-tabular text-[10px] dark:fill-[#9D9587]"
          >
            {series[0].points[idx]?.date.slice(5)}
          </text>
        ))}

        {series[0].points.map((_, idx) => {
          const colW = plotW / len;
          return (
            <rect
              key={idx}
              x={toX(idx) - colW / 2}
              y={pad.top}
              width={Math.max(4, colW)}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          );
        })}
      </svg>
    </div>
  );
};

/* ============================================================================
 * 9. SIGNED ATTRIBUTION CHART ("Why this forecast?" — Center-Zero Diverging Bars)
 * ========================================================================== */
export const SignedAttributionChart: React.FC<{
  contributions: PredictionFactorContribution[];
}> = ({ contributions }) => {
  const maxAbs = Math.max(25, ...contributions.map((c) => Math.abs(c.contribution)));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5 font-mono-tabular text-[10px] text-slate-400 dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
        <span>− Headwind Driver</span>
        <span>0 Baseline</span>
        <span>+ Tailwind Driver</span>
      </div>
      {contributions.map((item) => {
        const isPos = item.contribution >= 0;
        const pctWidth = Math.min(50, (Math.abs(item.contribution) / maxAbs) * 48);
        return (
          <div key={item.factor} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate font-medium text-slate-900 dark:text-[#F4EFE5]">
                  {item.factor}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-[#9D9587]">
                  · {item.category}
                </span>
              </div>
              <span
                className={`shrink-0 font-mono-tabular font-semibold ${
                  isPos
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isPos ? '+' : ''}
                {item.contribution} pts
              </span>
            </div>

            {/* Center-zero diverging track */}
            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#EBE6DA] dark:bg-[#1A1815]">
              <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300 dark:bg-[rgba(244,239,229,0.28)]" />
              <div
                style={{
                  width: `${pctWidth}%`,
                  left: isPos ? '50%' : `${50 - pctWidth}%`,
                }}
                className={`absolute inset-y-0 rounded-sm transition-all duration-300 ${
                  isPos ? 'bg-emerald-500/85' : 'bg-rose-500/85'
                }`}
              />
            </div>

            <p className="text-[11px] leading-relaxed text-slate-600 dark:text-[#C6BEB0]">
              {item.explanation}
            </p>
          </div>
        );
      })}
    </div>
  );
};

/* ============================================================================
 * 10. SCENARIO TRAJECTORY CHART (What-If Cone + Macro Shock Line)
 * ========================================================================== */
export const ScenarioTrajectoryChart: React.FC<{
  points: ScenarioPathPoint[];
}> = ({ points }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (points.length < 2) return null;

  const w = 680;
  const h = 235;
  const pad = { top: 18, right: 20, bottom: 28, left: 74 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const allVals = points.flatMap((p) => [p.bull, p.bear, p.base, p.shocked]);
  const minVal = Math.min(...allVals) * 0.99;
  const maxVal = Math.max(...allVals) * 1.01;

  const toX = (i: number) => pad.left + (i / (points.length - 1)) * plotW;
  const toY = (v: number) => pad.top + plotH - ((v - minVal) / (maxVal - minVal || 1)) * plotH;

  const upperPoly = points.map((p, i) => `${toX(i).toFixed(1)},${toY(p.bull).toFixed(1)}`);
  const lowerPoly = [...points].reverse().map((p, i) => `${toX(points.length - 1 - i).toFixed(1)},${toY(p.bear).toFixed(1)}`);
  const conePath = `M ${upperPoly.join(' L ')} L ${lowerPoly.join(' L ')} Z`;
  const basePts = points.map((p, i) => `${toX(i).toFixed(1)},${toY(p.base).toFixed(1)}`).join(' ');
  const shockedPts = points.map((p, i) => `${toX(i).toFixed(1)},${toY(p.shocked).toFixed(1)}`).join(' ');
  const active = hoverIdx !== null ? points[hoverIdx] : points[points.length - 1];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
        <span className="text-slate-500 dark:text-[#C6BEB0]">Horizon Step: {active.step}</span>
        <div className="flex flex-wrap items-center gap-4 text-[11px]">
          <span className="text-blue-600 dark:text-[#60A5FA]">Baseline: {formatINR(active.base)}</span>
          <span className="text-pink-600 dark:text-[#EC72C5]">Shocked: {formatINR(active.shocked)}</span>
          <span className="text-slate-500 dark:text-[#9D9587]">
            Bull/Bear Cone: {formatINR(active.bear)} – {formatINR(active.bull)}
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full select-none" role="img" aria-label="What-if scenario portfolio trajectory cone">
        <defs>
          <linearGradient id="scenBandGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.04" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((t) => {
          const val = minVal + (maxVal - minVal) * t;
          const y = toY(val);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={w - pad.right}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-[rgba(244,239,229,0.09)]"
                strokeDasharray="3 3"
              />
              <text x={pad.left - 8} y={y + 3} textAnchor="end" className="fill-slate-400 font-mono-tabular text-[10px] dark:fill-[#9D9587]">
                {formatINR(val)}
              </text>
            </g>
          );
        })}

        <path d={conePath} fill="url(#scenBandGrad)" />
        <polyline points={basePts} fill="none" stroke="#60A5FA" strokeWidth="1.8" strokeDasharray="4 4" />
        <polyline points={shockedPts} fill="none" stroke="#EC72C5" strokeWidth="2.5" strokeLinecap="round" />

        {points.map((p, idx) => {
          const colW = plotW / points.length;
          return (
            <g key={p.step}>
              {idx % 3 === 0 && (
                <text x={toX(idx)} y={h - 6} textAnchor="middle" className="fill-slate-400 font-mono-tabular text-[9px] dark:fill-[#9D9587]">
                  {p.step}
                </text>
              )}
              <rect
                x={toX(idx) - colW / 2}
                y={pad.top}
                width={Math.max(12, colW)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/* ============================================================================
 * 11. MODEL PERFORMANCE TIMELINE CHART (Prediction History Accountability)
 * ========================================================================== */
export const ModelPerformanceTimelineChart: React.FC<{
  records: HistoricalForecastRecord[];
}> = ({ records }) => {
  if (records.length < 2) return null;
  const ordered = [...records].sort((a, b) => a.predictionDate.localeCompare(b.predictionDate));
  const w = 700;
  const h = 190;
  const pad = { top: 18, right: 20, bottom: 28, left: 46 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxErr = Math.max(4, ...ordered.map((r) => r.errorPct)) * 1.15;
  const toX = (i: number) => pad.left + (i / (ordered.length - 1)) * plotW;
  const toY = (err: number) => pad.top + plotH - (err / maxErr) * plotH;

  const errPts = ordered.map((r, i) => `${toX(i).toFixed(1)},${toY(r.errorPct).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full select-none" role="img" aria-label="Historical forecast error and outcome timeline">
      {[0, maxErr * 0.5, maxErr].map((v, i) => {
        const y = toY(v);
        return (
          <g key={i}>
            <line
              x1={pad.left}
              x2={w - pad.right}
              y1={y}
              y2={y}
              className="stroke-slate-200 dark:stroke-[rgba(244,239,229,0.09)]"
              strokeDasharray="3 3"
            />
            <text x={pad.left - 8} y={y + 3} textAnchor="end" className="fill-slate-400 font-mono-tabular text-[10px] dark:fill-[#9D9587]">
              {v.toFixed(1)}%
            </text>
          </g>
        );
      })}

      <polyline points={errPts} fill="none" stroke="#60A5FA" strokeWidth="1.9" />

      {ordered.map((r, i) => {
        const color =
          r.outcome === 'Hit' ? '#10B981' : r.outcome === 'Directional Hit' ? '#4CC9D6' : '#F43F5E';
        return (
          <g key={r.id}>
            <circle cx={toX(i)} cy={toY(r.errorPct)} r="4.5" fill={color} stroke="#1A1815" strokeWidth="1.2" />
            {(i === 0 || i === Math.floor(ordered.length / 2) || i === ordered.length - 1) && (
              <text
                x={toX(i)}
                y={h - 6}
                textAnchor={i === ordered.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'}
                className="fill-slate-400 font-mono-tabular text-[9px] dark:fill-[#9D9587]"
              >
                {r.predictionDate.slice(5)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

/* ============================================================================
 * 12. MARKET BREADTH BAR
 * ========================================================================== */
export const MarketBreadthBar: React.FC<{
  advancing: number;
  declining: number;
  unchanged: number;
}> = ({ advancing, declining, unchanged }) => {
  const total = Math.max(1, advancing + declining + unchanged);
  const advPct = (advancing / total) * 100;
  const unchPct = (unchanged / total) * 100;
  const decPct = (declining / total) * 100;
  const ratio = (advancing / Math.max(1, declining)).toFixed(2);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600 dark:text-[#C6BEB0]">Market Breadth A/D</span>
        <span className="font-mono-tabular font-semibold text-slate-900 dark:text-[#F4EFE5]">
          {ratio}x Ratio
        </span>
      </div>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#DDD6C6] dark:bg-[#1A1815]">
        <div style={{ width: `${advPct}%` }} className="bg-emerald-500" title={`Advancing: ${advancing}`} />
        <div style={{ width: `${unchPct}%` }} className="bg-slate-400" title={`Unchanged: ${unchanged}`} />
        <div style={{ width: `${decPct}%` }} className="bg-rose-500" title={`Declining: ${declining}`} />
      </div>
      <div className="flex items-center justify-between font-mono-tabular text-[11px] text-slate-500 dark:text-[#C6BEB0]">
        <span className="text-emerald-600 dark:text-emerald-400">▲ {advancing} Adv</span>
        <span>• {unchanged} Flat</span>
        <span className="text-rose-600 dark:text-rose-400">▼ {declining} Dec</span>
      </div>
    </div>
  );
};

/* ============================================================================
 * 13. INTERACTIVE EVENT IMPACT MAP (News -> Sector -> Company -> Market Impact)
 * ========================================================================== */
export const EventImpactMap: React.FC<{
  article: NewsArticle;
  onSelectSymbol: (symbol: string) => void;
}> = ({ article, onSelectSymbol }) => {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
      <div className="rounded-md border border-slate-200 bg-[#F6F3EC]/70 p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#282520]">
        <div className="text-[11px] font-medium text-slate-500 dark:text-[#9D9587]">01. Trigger Event</div>
        <div className="mt-1.5 text-xs font-semibold leading-snug text-slate-900 dark:text-[#F4EFE5]">
          {article.mainEvent}
        </div>
      </div>

      <div className="rounded-md border border-slate-200 bg-[#F6F3EC]/70 p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#282520]">
        <div className="text-[11px] font-medium text-slate-500 dark:text-[#9D9587]">02. Exposed Sectors</div>
        <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1 text-xs font-medium text-slate-800 dark:text-[#F4EFE5]">
          {article.affectedSectors.map((sec, idx) => (
            <React.Fragment key={sec}>
              {idx > 0 && <span className="text-slate-400 dark:text-[#9D9587]">·</span>}
              <span>{sec}</span>
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="rounded-md border border-slate-200 bg-[#F6F3EC]/70 p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#282520]">
        <div className="text-[11px] font-medium text-slate-500 dark:text-[#9D9587]">03. Linked Stocks</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {article.relatedSymbols.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => onSelectSymbol(sym)}
              className="cursor-pointer rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-1 font-mono-tabular text-xs font-medium text-blue-700 transition-colors hover:bg-blue-500/20 dark:border-[#60A5FA]/35 dark:bg-[#60A5FA]/12 dark:text-[#60A5FA]"
            >
              {sym}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-md border border-slate-200 bg-[#F6F3EC]/70 p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#282520]">
        <div className="text-[11px] font-medium text-slate-500 dark:text-[#9D9587]">04. Possible Market Impact</div>
        <div className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-[#C6BEB0]">
          {article.possibleMarketImpact}
        </div>
      </div>
    </div>
  );
};
