import { useEffect, useRef } from 'react';
import {
  AreaSeries,
  ColorType,
  createChart,
  HistogramSeries,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { EquityPoint } from '../../lib/analytics';
import type { BaseCurrency } from '../../types';
import { formatCurrency } from '../../lib/format';

interface EquityCurveChartProps {
  points: EquityPoint[];
  startingBalance: number;
  currency: BaseCurrency;
}

export function EquityCurveChart({
  points,
  startingBalance,
  currency,
}: EquityCurveChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || points.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: 310,
      layout: {
        background: { type: ColorType.Solid, color: '#0D111A' },
        textColor: '#7D8590',
        fontFamily: 'JetBrains Mono, ui-monospace, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(31, 41, 59, 0.55)' },
        horzLines: { color: 'rgba(31, 41, 59, 0.55)' },
      },
      rightPriceScale: {
        borderColor: '#1F293B',
      },
      timeScale: {
        borderColor: '#1F293B',
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        vertLine: { color: 'rgba(6, 182, 212, 0.45)', labelBackgroundColor: '#131926' },
        horzLine: { color: 'rgba(6, 182, 212, 0.45)', labelBackgroundColor: '#131926' },
      },
    });

    const isNetPositive = points[points.length - 1].equity >= startingBalance;
    const equitySeries = chart.addSeries(AreaSeries, {
      lineColor: isNetPositive ? '#10B981' : '#F43F5E',
      topColor: isNetPositive ? 'rgba(16, 185, 129, 0.28)' : 'rgba(244, 63, 94, 0.25)',
      bottomColor: 'rgba(7, 9, 15, 0.0)',
      lineWidth: 2,
      priceFormat: {
        type: 'custom',
        formatter: (price: number) => formatCurrency(price, currency, { compact: true }),
      },
    });

    const drawdownSeries = chart.addSeries(
      HistogramSeries,
      {
        color: 'rgba(244, 63, 94, 0.55)',
        priceFormat: {
          type: 'custom',
          formatter: (val: number) => `${val.toFixed(1)}%`,
        },
        priceScaleId: 'dd',
      },
      1, // second pane (lightweight-charts v5 multi-pane)
    );

    chart.priceScale('dd', 1).applyOptions({
      scaleMargins: { top: 0.15, bottom: 0.05 },
      borderColor: '#1F293B',
    });

    // Ensure strictly ascending unique timestamps
    let lastTs = 0;
    const eqData: Array<{ time: UTCTimestamp; value: number }> = [];
    const ddData: Array<{ time: UTCTimestamp; value: number; color: string }> = [];

    // Starting anchor point
    const firstTs = Math.floor(points[0].timestamp / 1000) - 3600;
    eqData.push({ time: firstTs as UTCTimestamp, value: startingBalance });
    ddData.push({ time: firstTs as UTCTimestamp, value: 0, color: 'rgba(244,63,94,0.2)' });
    lastTs = firstTs;

    for (const pt of points) {
      let ts = Math.floor(pt.timestamp / 1000);
      if (ts <= lastTs) ts = lastTs + 60;
      lastTs = ts;
      eqData.push({ time: ts as UTCTimestamp, value: pt.equity });
      ddData.push({
        time: ts as UTCTimestamp,
        value: -pt.drawdownPct,
        color: pt.drawdownPct > 0 ? 'rgba(244, 63, 94, 0.6)' : 'rgba(16, 185, 129, 0.2)',
      });
    }

    equitySeries.setData(eqData);
    drawdownSeries.setData(ddData);

    const panes = chart.panes();
    if (panes.length >= 2) {
      panes[0].setHeight(210);
      panes[1].setHeight(85);
    }

    chart.timeScale().fitContent();

    let lastWidth = el.clientWidth;
    let rafId = 0;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        if (w > 0 && w !== lastWidth) {
          lastWidth = w;
          cancelAnimationFrame(rafId);
          rafId = requestAnimationFrame(() => {
            chart.applyOptions({ width: w });
          });
        }
      }
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      chart.remove();
    };
  }, [points, startingBalance, currency]);

  if (points.length === 0) {
    return (
      <div className="flex h-[240px] items-center justify-center rounded-xl border border-dashed border-hairline bg-obsidian/50 text-xs text-text-muted">
        Close at least one trade to plot your equity & drawdown curve.
      </div>
    );
  }

  return <div ref={containerRef} className="w-full min-w-0 overflow-hidden rounded-lg" />;
}
