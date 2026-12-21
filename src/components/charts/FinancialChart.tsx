import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
  type IChartApi,
} from 'lightweight-charts';
import { Maximize2, Minimize2 } from 'lucide-react';
import type { CandlePoint, ChartStyle } from '../../types/market';
import { useApp } from '../../context/AppContext';
import { calculateBollingerBands, calculateEMA, calculateSMA } from '../../utils/indicators';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { formatCompactVolume, formatIndexValue } from '../../utils/formatters';

export interface IndicatorToggles {
  sma20?: boolean;
  ema50?: boolean;
  bollinger?: boolean;
  volume?: boolean;
}

interface FinancialChartProps {
  candles: CandlePoint[];
  chartStyle: ChartStyle;
  indicators?: IndicatorToggles;
  height?: number;
  isCurrency?: boolean;
  loading?: boolean;
  label?: string;
  expandable?: boolean;
  onCandleClick?: (candle: CandlePoint) => void;
}

const ChartCanvas: React.FC<{
  candles: CandlePoint[];
  chartStyle: ChartStyle;
  indicators: IndicatorToggles;
  height: number;
  isDark: boolean;
  onHoverChange: (point: CandlePoint | null) => void;
  onCandleClick?: (point: CandlePoint) => void;
}> = ({ candles, chartStyle, indicators, height, isDark, onHoverChange, onCandleClick }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const candleByTime = useMemo(() => new Map(candles.map((c) => [c.time, c])), [candles]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: isDark ? '#A5B1C7' : '#4A566E',
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(155,177,215,0.06)' : 'rgba(15,23,42,0.05)' },
        horzLines: { color: isDark ? 'rgba(155,177,215,0.07)' : 'rgba(15,23,42,0.06)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isDark ? 'rgba(76, 165, 255, 0.5)' : 'rgba(37, 99, 235, 0.45)',
          labelBackgroundColor: isDark ? '#131E33' : '#1E3A8A',
        },
        horzLine: {
          color: isDark ? 'rgba(76, 165, 255, 0.5)' : 'rgba(37, 99, 235, 0.45)',
          labelBackgroundColor: isDark ? '#131E33' : '#1E3A8A',
        },
      },
      rightPriceScale: {
        borderColor: isDark ? 'rgba(155,177,215,0.12)' : 'rgba(15,23,42,0.09)',
      },
      timeScale: {
        borderColor: isDark ? 'rgba(155,177,215,0.12)' : 'rgba(15,23,42,0.09)',
        timeVisible: false,
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
      },
    });
    chartRef.current = chart;

    const positiveColor = isDark ? '#10B981' : '#059669';
    const negativeColor = isDark ? '#F43F5E' : '#DC2626';
    const electricBlue = isDark ? '#4CA5FF' : '#2563EB';

    if (chartStyle === 'candlestick') {
      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: positiveColor,
        downColor: negativeColor,
        borderUpColor: positiveColor,
        borderDownColor: negativeColor,
        wickUpColor: positiveColor,
        wickDownColor: negativeColor,
      });
      candleSeries.setData(
        candles.map((c) => ({
          time: c.time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
    } else if (chartStyle === 'area') {
      const areaSeries = chart.addSeries(AreaSeries, {
        lineColor: electricBlue,
        lineWidth: 2,
        topColor: isDark ? 'rgba(76, 165, 255, 0.25)' : 'rgba(37, 99, 235, 0.16)',
        bottomColor: 'rgba(0, 0, 0, 0)',
      });
      areaSeries.setData(candles.map((c) => ({ time: c.time, value: c.close })));
    } else {
      const lineSeries = chart.addSeries(LineSeries, {
        color: electricBlue,
        lineWidth: 2,
      });
      lineSeries.setData(candles.map((c) => ({ time: c.time, value: c.close })));
    }

    if (indicators.volume) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: {
          top: 0.8,
          bottom: 0,
        },
      });
      volSeries.setData(
        candles.map((c) => ({
          time: c.time,
          value: c.volume,
          color:
            c.close >= c.open
              ? isDark
                ? 'rgba(16, 185, 129, 0.25)'
                : 'rgba(5, 150, 105, 0.22)'
              : isDark
                ? 'rgba(244, 63, 94, 0.25)'
                : 'rgba(220, 38, 38, 0.22)',
        }))
      );
    }

    const closes = candles.map((c) => c.close);

    if (indicators.sma20) {
      const sma20 = calculateSMA(closes, 20);
      const smaSeries = chart.addSeries(LineSeries, {
        color: '#F59E0B',
        lineWidth: 1,
        priceLineVisible: false,
      });
      smaSeries.setData(
        candles
          .map((c, i) => (sma20[i] !== null ? { time: c.time, value: sma20[i] as number } : null))
          .filter((d): d is { time: string; value: number } => d !== null)
      );
    }

    if (indicators.ema50) {
      const ema50 = calculateEMA(closes, Math.min(50, Math.max(10, Math.floor(closes.length / 2))));
      const emaSeries = chart.addSeries(LineSeries, {
        color: '#48D9E8',
        lineWidth: 1,
        priceLineVisible: false,
      });
      emaSeries.setData(
        candles
          .map((c, i) => (ema50[i] !== null ? { time: c.time, value: ema50[i] as number } : null))
          .filter((d): d is { time: string; value: number } => d !== null)
      );
    }

    if (indicators.bollinger) {
      const bb = calculateBollingerBands(closes, 20, 2);
      const upperSeries = chart.addSeries(LineSeries, {
        color: isDark ? 'rgba(165, 177, 199, 0.45)' : 'rgba(100, 116, 139, 0.5)',
        lineWidth: 1,
        lineStyle: 2,
        priceLineVisible: false,
      });
      const lowerSeries = chart.addSeries(LineSeries, {
        color: isDark ? 'rgba(165, 177, 199, 0.45)' : 'rgba(100, 116, 139, 0.5)',
        lineWidth: 1,
        lineStyle: 2,
        priceLineVisible: false,
      });
      upperSeries.setData(
        candles
          .map((c, i) =>
            bb.upper[i] !== null ? { time: c.time, value: bb.upper[i] as number } : null
          )
          .filter((d): d is { time: string; value: number } => d !== null)
      );
      lowerSeries.setData(
        candles
          .map((c, i) =>
            bb.lower[i] !== null ? { time: c.time, value: bb.lower[i] as number } : null
          )
          .filter((d): d is { time: string; value: number } => d !== null)
      );
    }

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        onHoverChange(null);
        return;
      }
      const match = candleByTime.get(String(param.time));
      if (match) onHoverChange(match);
    });

    if (onCandleClick) {
      chart.subscribeClick((param) => {
        if (!param.time) return;
        const match = candleByTime.get(String(param.time));
        if (match) onCandleClick(match);
      });
    }

    chart.timeScale().fitContent();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: entry.contentRect.width });
        }
      }
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, chartStyle, indicators, height, isDark, candleByTime, onHoverChange, onCandleClick]);

  return (
    <div
      ref={containerRef}
      data-testid="financial-chart-canvas"
      className={`w-full ${onCandleClick ? 'cursor-pointer' : ''}`}
    />
  );
};

export const FinancialChart: React.FC<FinancialChartProps> = ({
  candles,
  chartStyle,
  indicators = { volume: true },
  height = 380,
  isCurrency = false,
  loading = false,
  label = 'Price Chart',
  expandable = true,
  onCandleClick,
}) => {
  const { preferences } = useApp();
  const isDark = preferences.theme === 'dark';
  const latestCandle = candles[candles.length - 1];
  const [hovered, setHovered] = useState<CandlePoint | null>(null);
  const [expanded, setExpanded] = useState(false);
  const expandedTrapRef = useFocusTrap<HTMLDivElement>({
    active: expanded,
    onEscape: () => setExpanded(false),
  });

  if (loading) {
    return (
      <div
        style={{ height }}
        className="shimmer-wave flex items-center justify-center rounded-xl border border-slate-200 bg-slate-100/60 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#131E33]"
      >
        <span className="text-xs text-slate-500 dark:text-[#A5B1C7]">Loading chart series...</span>
      </div>
    );
  }

  if (candles.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center dark:border-[rgba(155,177,215,0.15)] dark:bg-[#10182B]"
      >
        <p className="text-sm font-medium text-slate-700 dark:text-[#F5F7FF]">
          No historical points available
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-[#A5B1C7]">
          Select a different range or symbol to inspect price action.
        </p>
      </div>
    );
  }

  const activePoint = hovered ?? latestCandle;
  const fmt = (v: number) => `${isCurrency ? '₹' : ''}${formatIndexValue(v)}`;

  const ohlcvBar = activePoint && (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-slate-500 dark:text-[#A5B1C7]">
        <span className="font-medium text-slate-800 dark:text-[#F5F7FF]">{activePoint.time}</span>
        <span>O {fmt(activePoint.open)}</span>
        <span>H {fmt(activePoint.high)}</span>
        <span>L {fmt(activePoint.low)}</span>
        <span>C {fmt(activePoint.close)}</span>
        <span>Vol {formatCompactVolume(activePoint.volume)}</span>
      </div>
      {expandable && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-label={expanded ? 'Exit expanded chart' : 'Expand chart'}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600 transition-colors hover:border-blue-400/40 hover:text-blue-600 dark:border-[rgba(155,177,215,0.15)] dark:text-[#A5B1C7] dark:hover:border-[#4CA5FF]/40 dark:hover:text-[#F5F7FF]"
        >
          {expanded ? (
            <>
              <Minimize2 className="h-3 w-3" />
              <span>Close</span>
            </>
          ) : (
            <>
              <Maximize2 className="h-3 w-3" />
              <span>Expand</span>
            </>
          )}
        </button>
      )}
    </div>
  );

  return (
    <>
      <div className="relative w-full" aria-label={label}>
        {ohlcvBar}
        <ChartCanvas
          candles={candles}
          chartStyle={chartStyle}
          indicators={indicators}
          height={height}
          isDark={isDark}
          onHoverChange={setHovered}
          onCandleClick={onCandleClick}
        />
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070A12]/80 p-4 backdrop-blur-sm sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={`${label} expanded view`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpanded(false);
          }}
        >
          <div
            ref={expandedTrapRef}
            tabIndex={-1}
            className="w-full max-w-6xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl focus:outline-none dark:border-[rgba(155,177,215,0.16)] dark:bg-[#10182B]"
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-[rgba(155,177,215,0.12)]">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  {label}
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#A5B1C7]">
                  Interactive OHLCV inspection {onCandleClick ? '· Click any candle to explain the move' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[rgba(155,177,215,0.16)] dark:text-[#F5F7FF] dark:hover:bg-[#1A2942]"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                Exit Full View
              </button>
            </div>
            {ohlcvBar}
            <ChartCanvas
              candles={candles}
              chartStyle={chartStyle}
              indicators={indicators}
              height={500}
              isDark={isDark}
              onHoverChange={setHovered}
              onCandleClick={onCandleClick}
            />
          </div>
        </div>
      )}
    </>
  );
};
