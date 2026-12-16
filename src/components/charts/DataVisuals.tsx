import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type {
  CorrelationMatrixData,
  ModelForecast,
  NewsArticle,
  PredictionSeriesPoint,
  SentimentTimelinePoint,
} from '../../types/market';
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

  const stroke = positive ? '#10B981' : '#EF4444';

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
 * 2. PREDICTION FAN CHART (Historical + Projected Confidence Interval)
 * ========================================================================== */
export const PredictionFanChart: React.FC<{
  series: PredictionSeriesPoint[];
  height?: number;
  animateDraw?: boolean;
}> = ({ series, height = 310, animateDraw = true }) => {
  const motionEnabled = useMotionEnabled();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const pad = { top: 20, right: 20, bottom: 32, left: 62 };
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
    const min = Math.min(...allVals) * 0.992;
    const max = Math.max(...allVals) * 1.008;
    return { minVal: min, maxVal: max, anchorIdx: anchor };
  }, [series]);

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
          <linearGradient id="predBandGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366F1" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#6366F1" stopOpacity="0.06" />
          </linearGradient>
        </defs>

        {/* Future projected backdrop */}
        <rect
          x={anchorX}
          y={pad.top}
          width={width - pad.right - anchorX}
          height={plotH}
          className="fill-indigo-500/[0.04] dark:fill-indigo-400/[0.05]"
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
                className="stroke-slate-200 dark:stroke-white/[0.07]"
                strokeDasharray="3 3"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 font-mono-tabular text-[10px] dark:fill-slate-400"
              >
                {Math.round(tick).toLocaleString('en-IN')}
              </text>
            </g>
          );
        })}

        {/* Prediction generation marker line */}
        <line
          x1={anchorX}
          x2={anchorX}
          y1={pad.top}
          y2={pad.top + plotH}
          stroke="#6366F1"
          strokeDasharray="4 4"
          strokeWidth="1.2"
        />
        <text
          x={width - pad.right - 6}
          y={pad.top + 12}
          textAnchor="end"
          className="fill-indigo-600 text-[10px] font-medium dark:fill-indigo-400"
        >
          Projected Horizon (Simulated)
        </text>

        {/* Uncertainty cone */}
        {bandPath && (
          <motion.path
            d={bandPath}
            fill="url(#predBandGrad)"
            initial={motionEnabled && animateDraw ? { opacity: 0 } : undefined}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, delay: 0.15 }}
          />
        )}

        {/* Historical actual price path */}
        <motion.polyline
          points={actualPts}
          fill="none"
          className="stroke-slate-800 dark:stroke-slate-200"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={motionEnabled && animateDraw ? { pathLength: 0 } : undefined}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        />

        {/* Central predicted path */}
        <motion.polyline
          points={centralPts}
          fill="none"
          stroke="#6366F1"
          strokeWidth="2.2"
          strokeDasharray="5 4"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={motionEnabled && animateDraw ? { pathLength: 0 } : undefined}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.55, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
        />

        {/* X-axis sparse non-overlapping labels */}
        {(() => {
          const lastIdx = series.length - 1;
          const candidateIndices = [
            0,
            Math.floor(anchorIdx / 2),
            anchorIdx,
            lastIdx,
          ];
          const chosen: number[] = [];
          for (const idx of candidateIndices) {
            if (idx < 0 || idx > lastIdx) continue;
            const x = toX(idx);
            if (chosen.every((prev) => Math.abs(toX(prev) - x) >= 62)) {
              chosen.push(idx);
            }
          }
          return chosen.map((idx) => (
            <text
              key={series[idx].date + idx}
              x={toX(idx)}
              y={height - 8}
              textAnchor={idx === lastIdx ? 'end' : idx === 0 ? 'start' : 'middle'}
              className="fill-slate-400 font-mono-tabular text-[10px]"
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
            r="4"
            fill="#6366F1"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
        )}

        {/* Hover capture columns */}
        {series.map((p, idx) => {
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
              className="stroke-slate-400/50"
            />
            {activePoint.actual !== undefined && (
              <circle
                cx={toX(hoverIdx)}
                cy={toY(activePoint.actual)}
                r="4"
                className="fill-slate-900 dark:fill-white"
              />
            )}
            {activePoint.predictedCentral !== undefined && (
              <circle
                cx={toX(hoverIdx)}
                cy={toY(activePoint.predictedCentral)}
                r="4"
                fill="#6366F1"
              />
            )}
          </g>
        )}
      </svg>

      {activePoint && (
        <div className="mt-1 flex flex-wrap items-center gap-4 text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
          <span className="font-semibold">{activePoint.date}</span>
          {activePoint.actual !== undefined && (
            <span>Actual: {formatINR(activePoint.actual)}</span>
          )}
          {activePoint.predictedCentral !== undefined && (
            <span className="text-indigo-600 dark:text-indigo-400">
              Central Estimate: {formatINR(activePoint.predictedCentral)}
            </span>
          )}
          {activePoint.lowerBound !== undefined && activePoint.upperBound !== undefined && (
            <span className="text-slate-500 dark:text-slate-400">
              Band: {formatINR(activePoint.lowerBound)} – {formatINR(activePoint.upperBound)}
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
        <span className="font-mono-tabular text-slate-500 dark:text-slate-400">{active.date}</span>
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
              className="stroke-slate-200 dark:stroke-white/[0.06]"
              strokeDasharray="3 3"
            />
            <text x={pad.left - 6} y={toY(v) + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono-tabular">
              {v}%
            </text>
          </g>
        ))}
        <polyline points={bullPts} fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" />
        <polyline points={neutPts} fill="none" stroke="#F59E0B" strokeWidth="1.6" strokeDasharray="3 3" />
        <polyline points={bearPts} fill="none" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" />
        {data.map((d, i) => (
          <g key={d.date}>
            {i % 3 === 0 && (
              <text x={toX(i)} y={h - 6} textAnchor="middle" className="fill-slate-400 text-[9px] font-mono-tabular">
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
const ALLOC_COLORS = ['#6366F1', '#10B981', '#0EA5E9', '#F59E0B', '#EC4899', '#8B5CF6', '#14B8A6'];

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
            className="stroke-slate-100 dark:stroke-white/[0.06]"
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
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            {hoveredIdx !== null ? items[hoveredIdx]?.label : centerTitle}
          </span>
          <span className="mt-0.5 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100">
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
            className="flex cursor-pointer items-center justify-between rounded px-1.5 py-0.5 transition-colors hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <span className="flex items-center gap-2 truncate text-slate-700 dark:text-slate-300">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-xs"
                style={{ backgroundColor: ALLOC_COLORS[idx % ALLOC_COLORS.length] }}
              />
              <span className="truncate">{item.label}</span>
            </span>
            <span className="ml-2 shrink-0 font-mono-tabular text-slate-900 dark:text-slate-100">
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
  const pad = { top: 14, right: 16, bottom: 26, left: 44 };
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
          <stop offset="0%" stopColor="#EF4444" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#EF4444" stopOpacity="0.28" />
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
              className="stroke-slate-200 dark:stroke-white/[0.07]"
              strokeDasharray="3 3"
            />
            <text x={pad.left - 6} y={y + 3} textAnchor="end" className="fill-slate-400 font-mono-tabular text-[10px]">
              {val.toFixed(1)}%
            </text>
          </g>
        );
      })}
      <path d={areaPath} fill="url(#ddGrad)" />
      <polyline points={linePts} fill="none" stroke="#EF4444" strokeWidth="1.8" />
      {data.map((d, i) =>
        i === 0 || i === Math.floor(data.length / 2) || i === data.length - 1 ? (
          <text key={d.date} x={toX(i)} y={h - 6} textAnchor="middle" className="fill-slate-400 font-mono-tabular text-[9px]">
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
            <span className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
              {b.frequency}
            </span>
            <div className="flex h-28 w-full items-end">
              <div
                style={{ height: `${heightPct}%` }}
                className={`w-full rounded-t transition-all ${
                  b.isTail ? 'bg-rose-500/80' : 'bg-indigo-500/75 dark:bg-indigo-400/75'
                }`}
              />
            </div>
            <span className="font-mono-tabular text-[9px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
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
    if (v >= 0.85) return 'bg-indigo-600/85 text-white';
    if (v >= 0.6) return 'bg-indigo-500/45 text-slate-900 dark:text-white';
    if (v >= 0.35) return 'bg-indigo-500/20 text-slate-800 dark:text-slate-200';
    if (v >= 0.1) return 'bg-slate-200/70 text-slate-700 dark:bg-white/10 dark:text-slate-300';
    return 'bg-emerald-500/25 text-emerald-900 dark:text-emerald-200';
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center font-mono-tabular text-[11px]">
          <thead>
            <tr>
              <th className="p-1.5 text-left text-slate-400 font-normal">Ticker</th>
              {data.symbols.map((sym) => (
                <th key={sym} className="p-1.5 font-medium text-slate-600 dark:text-slate-300">
                  {sym.slice(0, 6)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.symbols.map((rowSym, i) => (
              <tr key={rowSym}>
                <td className="p-1.5 text-left font-medium text-slate-700 dark:text-slate-300">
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
      <div className="text-xs text-slate-500 dark:text-slate-400">
        {selectedCell
          ? `${data.symbols[selectedCell.i]} vs ${data.symbols[selectedCell.j]} simulated 1Y return correlation: ${selectedCell.val.toFixed(2)}`
          : 'Hover any matrix cell to inspect pair correlation.'}
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. MODEL COMPARISON CHART (Multi-model projected paths)
 * ========================================================================== */
const MODEL_LINE_COLORS = [
  '#94A3B8',
  '#38BDF8',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#6366F1',
];

export const ModelComparisonChart: React.FC<{
  models: ModelForecast[];
  selectedIds: string[];
}> = ({ models, selectedIds }) => {
  const visible = models.filter((m) => selectedIds.includes(m.modelId));
  if (visible.length === 0) {
    return (
      <div className="flex h-60 items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-500 dark:border-white/10">
        Select at least one model below to compare trajectories.
      </div>
    );
  }

  const w = 700;
  const h = 250;
  const pad = { top: 20, right: 90, bottom: 28, left: 60 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const allPts = visible.flatMap((m) => m.projectedPath);
  const minVal = Math.min(...allPts) * 0.994;
  const maxVal = Math.max(...allPts) * 1.006;

  const steps = visible[0].projectedPath.length;
  const toX = (i: number) => pad.left + (i / Math.max(1, steps - 1)) * plotW;
  const toY = (v: number) => pad.top + plotH - ((v - minVal) / (maxVal - minVal || 1)) * plotH;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Model forecast comparison chart">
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
              className="stroke-slate-200 dark:stroke-white/[0.07]"
              strokeDasharray="3 3"
            />
            <text x={pad.left - 8} y={y + 4} textAnchor="end" className="fill-slate-400 font-mono-tabular text-[10px]">
              {Math.round(val).toLocaleString('en-IN')}
            </text>
          </g>
        );
      })}

      {visible.map((m) => {
        const origIdx = models.findIndex((x) => x.modelId === m.modelId);
        const color = MODEL_LINE_COLORS[origIdx % MODEL_LINE_COLORS.length];
        const pts = m.projectedPath.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
        const lastVal = m.projectedPath[m.projectedPath.length - 1];
        return (
          <g key={m.modelId}>
            <polyline
              points={pts}
              fill="none"
              stroke={color}
              strokeWidth={m.modelName === 'Ensemble' ? 2.8 : 1.8}
              strokeDasharray={m.modelName === 'Linear Regression' ? '4 4' : undefined}
              strokeLinecap="round"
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

      {Array.from({ length: steps }, (_, i) => (
        <text
          key={i}
          x={toX(i)}
          y={h - 6}
          textAnchor="middle"
          className="fill-slate-400 font-mono-tabular text-[10px]"
        >
          {i === 0 ? 'Now' : `Step ${i}`}
        </text>
      ))}
    </svg>
  );
};

/* ============================================================================
 * 8. INTERACTIVE EVENT IMPACT MAP (News -> Sector -> Company -> Market Impact)
 * ========================================================================== */
export const EventImpactMap: React.FC<{
  article: NewsArticle;
  onSelectSymbol: (symbol: string) => void;
}> = ({ article, onSelectSymbol }) => {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-white/10 dark:bg-[#161A22]">
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">01. Trigger Event</div>
        <div className="mt-1.5 text-xs font-semibold leading-snug text-slate-900 dark:text-slate-100">
          {article.mainEvent}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-white/10 dark:bg-[#161A22]">
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">02. Exposed Sectors</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {article.affectedSectors.map((sec) => (
            <span
              key={sec}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 dark:border-white/10 dark:bg-[#1E232E] dark:text-slate-200"
            >
              {sec}
            </span>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-white/10 dark:bg-[#161A22]">
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">03. Linked Stocks</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {article.relatedSymbols.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => onSelectSymbol(sym)}
              className="cursor-pointer rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 font-mono-tabular text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-500/20 dark:text-indigo-300"
            >
              {sym}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-white/10 dark:bg-[#161A22]">
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">04. Possible Market Impact</div>
        <div className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          {article.possibleMarketImpact}
        </div>
      </div>
    </div>
  );
};
