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
import type { CandlePoint, ChartStyle } from '../../types/market';
import { useApp } from '../../context/AppContext';
import { calculateBollingerBands, calculateEMA, calculateSMA } from '../../utils/indicators';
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
}

export const FinancialChart: React.FC<FinancialChartProps> = ({
  candles,
  chartStyle,
  indicators = { volume: true },
  height = 380,
  isCurrency = false,
  loading = false,
  label = 'Price Chart',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const { preferences } = useApp();
  const isDark = preferences.theme === 'dark';

  const latestCandle = candles[candles.length - 1];
  const [hovered, setHovered] = useState<{
    time: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  } | null>(null);

  const candleByTime = useMemo(
    () => new Map(candles.map((c) => [c.time, c])),
    [candles]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: isDark ? '#94A3B8' : '#525F73',
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.05)' },
        horzLines: { color: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.06)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isDark ? 'rgba(129, 140, 248, 0.45)' : 'rgba(67, 56, 202, 0.4)',
          labelBackgroundColor: isDark ? '#1E2433' : '#312E81',
        },
        horzLine: {
          color: isDark ? 'rgba(129, 140, 248, 0.45)' : 'rgba(67, 56, 202, 0.4)',
          labelBackgroundColor: isDark ? '#1E2433' : '#312E81',
        },
      },
      rightPriceScale: {
        borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.09)',
      },
      timeScale: {
        borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.09)',
        timeVisible: false,
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
      },
    });
    chartRef.current = chart;

    const positiveColor = isDark ? '#10B981' : '#059669';
    const negativeColor = isDark ? '#EF4444' : '#DC2626';
    const accentColor = isDark ? '#6366F1' : '#4338CA';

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
      const first = candles[0]?.close ?? 0;
      const last = candles[candles.length - 1]?.close ?? 0;
      const isUp = last >= first;
      const stroke = isUp ? positiveColor : negativeColor;
      const areaSeries = chart.addSeries(AreaSeries, {
        lineColor: stroke,
        lineWidth: 2,
        topColor: isUp
          ? isDark
            ? 'rgba(16, 185, 129, 0.24)'
            : 'rgba(5, 150, 105, 0.18)'
          : isDark
            ? 'rgba(239, 68, 68, 0.24)'
            : 'rgba(220, 38, 38, 0.16)',
        bottomColor: 'rgba(0, 0, 0, 0)',
      });
      areaSeries.setData(candles.map((c) => ({ time: c.time, value: c.close })));
    } else {
      const lineSeries = chart.addSeries(LineSeries, {
        color: accentColor,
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
                ? 'rgba(16, 185, 129, 0.28)'
                : 'rgba(5, 150, 105, 0.25)'
              : isDark
                ? 'rgba(239, 68, 68, 0.28)'
                : 'rgba(220, 38, 38, 0.25)',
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
        color: '#38BDF8',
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
        color: isDark ? 'rgba(148, 163, 184, 0.5)' : 'rgba(100, 116, 139, 0.55)',
        lineWidth: 1,
        lineStyle: 2,
        priceLineVisible: false,
      });
      const lowerSeries = chart.addSeries(LineSeries, {
        color: isDark ? 'rgba(148, 163, 184, 0.5)' : 'rgba(100, 116, 139, 0.55)',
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
        setHovered(null);
        return;
      }
      const match = candleByTime.get(String(param.time));
      if (match) {
        setHovered(match);
      }
    });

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
  }, [candles, chartStyle, indicators, height, isDark, candleByTime]);

  if (loading) {
    return (
      <div
        style={{ height }}
        className="shimmer-wave flex items-center justify-center rounded-xl border border-slate-200 bg-slate-100/60 dark:border-white/10 dark:bg-[#161A22]"
      >
        <span className="text-xs text-slate-500 dark:text-slate-400">Loading chart series...</span>
      </div>
    );
  }

  if (candles.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center dark:border-white/10 dark:bg-[#12151B]"
      >
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
          No historical points available
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Select a different range or symbol to inspect price action.
        </p>
      </div>
    );
  }

  const activePoint = hovered ?? latestCandle;
  const fmt = (v: number) => `${isCurrency ? '₹' : ''}${formatIndexValue(v)}`;

  return (
    <div className="relative w-full" aria-label={label}>
      {activePoint && (
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-200">{activePoint.time}</span>
          <span>O {fmt(activePoint.open)}</span>
          <span>H {fmt(activePoint.high)}</span>
          <span>L {fmt(activePoint.low)}</span>
          <span>C {fmt(activePoint.close)}</span>
          <span>Vol {formatCompactVolume(activePoint.volume)}</span>
        </div>
      )}
      <div ref={containerRef} data-testid="financial-chart-canvas" className="w-full" />
    </div>
  );
};
