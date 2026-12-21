import React from 'react';
import type { CalibrationBin } from '../../services/providers/mlProvider';

export const CalibrationPlot: React.FC<{
  series: Array<{
    key: string;
    label: string;
    color: string;
    bins: CalibrationBin[];
  }>;
  height?: number;
}> = ({ series, height = 220 }) => {
  const width = 460;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const toX = (p: number) => padL + p * plotW;
  const toY = (r: number) => padT + (1 - r) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        role="img"
        aria-label="10-bin probability calibration curve comparing predicted probability vs realized hit rate"
      >
        {ticks.map((t) => (
          <g key={`grid-${t}`}>
            <line
              x1={padL}
              x2={width - padR}
              y1={toY(t)}
              y2={toY(t)}
              stroke="currentColor"
              strokeDasharray="3 3"
              className="text-slate-200 dark:text-[rgba(244,239,229,0.12)]"
            />
            <line
              x1={toX(t)}
              x2={toX(t)}
              y1={padT}
              y2={height - padB}
              stroke="currentColor"
              strokeDasharray="3 3"
              className="text-slate-200 dark:text-[rgba(244,239,229,0.12)]"
            />
            <text
              x={padL - 6}
              y={toY(t) + 3}
              textAnchor="end"
              className="fill-[#635B50] font-mono-tabular text-[9.5px] dark:fill-[#9D9587]"
            >
              {Math.round(t * 100)}%
            </text>
            <text
              x={toX(t)}
              y={height - padB + 14}
              textAnchor="middle"
              className="fill-[#635B50] font-mono-tabular text-[9.5px] dark:fill-[#9D9587]"
            >
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}

        {/* Ideal calibration diagonal */}
        <line
          x1={toX(0)}
          y1={toY(0)}
          x2={toX(1)}
          y2={toY(1)}
          stroke="#9D9587"
          strokeWidth="1.25"
          strokeDasharray="4 4"
        />

        {series.map((s) => {
          const valid = s.bins.filter(
            (b): b is CalibrationBin & { realizedHitRate: number } =>
              b.realizedHitRate !== null && b.count > 0
          );
          if (valid.length === 0) return null;
          const d = valid
            .map((b, i) => `${i === 0 ? 'M' : 'L'}${toX(b.meanPredicted).toFixed(1)},${toY(b.realizedHitRate).toFixed(1)}`)
            .join(' ');
          return (
            <g key={s.key}>
              <path d={d} fill="none" stroke={s.color} strokeWidth="2.1" strokeOpacity="0.95" />
              {valid.map((b) => (
                <circle
                  key={`${s.key}-${b.binIndex}`}
                  cx={toX(b.meanPredicted)}
                  cy={toY(b.realizedHitRate)}
                  r={Math.min(5.5, Math.max(2.5, Math.sqrt(b.count) * 0.22))}
                  fill={s.color}
                  fillOpacity="0.85"
                >
                  <title>
                    {`${s.label} bin ${Math.round(b.binLow * 100)}-${Math.round(b.binHigh * 100)}%: predicted ${(b.meanPredicted * 100).toFixed(1)}%, realized ${(b.realizedHitRate * 100).toFixed(1)}% (n=${b.count})`}
                  </title>
                </circle>
              ))}
            </g>
          );
        })}

        <text
          x={padL + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          className="fill-[#635B50] text-[10px] dark:fill-[#C6BEB0]"
        >
          Mean Predicted Prob(Up)
        </text>
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0 w-4 border-t border-dashed border-[#9D9587]" />
          Perfect calibration
        </span>
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
};
