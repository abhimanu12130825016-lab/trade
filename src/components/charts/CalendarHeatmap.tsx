import { useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  parseISO,
  startOfMonth,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { DailyPnlCell } from '../../lib/analytics';
import { formatCurrency, formatR } from '../../lib/format';
import type { BaseCurrency, Trade } from '../../types';
import { Badge } from '../ui/Badge';

interface CalendarHeatmapProps {
  dailyMap: Map<string, DailyPnlCell>;
  trades: Trade[];
  currency: BaseCurrency;
  onSelectTrade: (trade: Trade) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function CalendarHeatmap({
  dailyMap,
  trades,
  currency,
  onSelectTrade,
}: CalendarHeatmapProps) {
  const [cursor, setCursor] = useState<Date>(() => startOfMonth(new Date()));
  const [activeDate, setActiveDate] = useState<string | null>(null);

  const monthDays = useMemo(
    () => eachDayOfInterval({ start: startOfMonth(cursor), end: endOfMonth(cursor) }),
    [cursor],
  );

  // Convert JS getDay (0 Sun..6 Sat) to Monday-first offset (0 Mon..6 Sun)
  const leadingBlanks = (getDay(monthDays[0]) + 6) % 7;

  const maxAbsPnl = useMemo(() => {
    let max = 100;
    for (const d of monthDays) {
      const cell = dailyMap.get(format(d, 'yyyy-MM-dd'));
      if (cell) max = Math.max(max, Math.abs(cell.netPnl));
    }
    return max;
  }, [monthDays, dailyMap]);

  const monthSummary = useMemo(() => {
    let net = 0;
    let count = 0;
    for (const d of monthDays) {
      const cell = dailyMap.get(format(d, 'yyyy-MM-dd'));
      if (cell) {
        net += cell.netPnl;
        count += cell.tradeCount;
      }
    }
    return { net, count };
  }, [monthDays, dailyMap]);

  const dayTrades = useMemo(() => {
    if (!activeDate) return [];
    return trades.filter((t) => {
      const key = format(parseISO(t.closedAt ?? t.openedAt), 'yyyy-MM-dd');
      return key === activeDate;
    });
  }, [activeDate, trades]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCursor((c) => subMonths(c, 1))}
            className="rounded-md border border-hairline bg-elevated p-1 text-text-muted hover:text-text-primary"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="tabular-nums-mono min-w-[116px] text-center text-xs font-bold text-text-primary">
            {format(cursor, 'MMMM yyyy')}
          </span>
          <button
            type="button"
            onClick={() => setCursor((c) => addMonths(c, 1))}
            className="rounded-md border border-hairline bg-elevated p-1 text-text-muted hover:text-text-primary"
            aria-label="Next month"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <span className="tabular-nums-mono text-text-muted">{monthSummary.count} trades</span>
          <span
            className={`tabular-nums-mono font-bold ${
              monthSummary.net > 0 ? 'text-profit' : monthSummary.net < 0 ? 'text-loss' : 'text-text-muted'
            }`}
          >
            {formatCurrency(monthSummary.net, currency, { signed: true })}
          </span>
        </div>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium uppercase tracking-wider text-text-muted">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      {/* Calendar cells */}
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: leadingBlanks }).map((_, i) => (
          <div key={`blank-${i}`} className="h-12 rounded-md bg-transparent sm:h-16" />
        ))}
        {monthDays.map((day) => {
          const key = format(day, 'yyyy-MM-dd');
          const cell = dailyMap.get(key);
          const hasTrades = Boolean(cell && cell.tradeCount > 0);
          const intensity = cell ? Math.min(0.45, Math.max(0.12, (Math.abs(cell.netPnl) / maxAbsPnl) * 0.45)) : 0;
          const bgStyle = hasTrades
            ? cell!.netPnl > 0
              ? { backgroundColor: `rgba(16, 185, 129, ${intensity})` }
              : cell!.netPnl < 0
                ? { backgroundColor: `rgba(244, 63, 94, ${intensity})` }
                : { backgroundColor: 'rgba(19, 25, 38, 0.9)' }
            : undefined;

          const borderCls = hasTrades
            ? cell!.netPnl > 0
              ? 'border-profit/40'
              : cell!.netPnl < 0
                ? 'border-loss/40'
                : 'border-hairline'
            : 'border-hairline/60 bg-obsidian/50';

          const dotColor = cell?.dailyRuleCompleted
            ? 'bg-cyan-accent'
            : cell && cell.ruleBroken > 0
              ? 'bg-amber-warn'
              : null;

          return (
            <button
              key={key}
              type="button"
              disabled={!hasTrades && !cell?.dailyRuleCompleted}
              onClick={() => hasTrades && setActiveDate(key)}
              style={bgStyle}
              className={`group relative flex h-12 flex-col items-start justify-between rounded-md border p-1 text-left transition sm:h-16 sm:p-1.5 ${borderCls} ${
                hasTrades ? 'cursor-pointer hover:ring-1 hover:ring-cyan-accent' : 'cursor-default'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="tabular-nums-mono text-[10px] font-medium text-text-muted">
                  {format(day, 'd')}
                </span>
                {dotColor && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${dotColor}`}
                    title={cell?.dailyRuleCompleted ? 'Daily checklist completed' : 'Rule broken'}
                  />
                )}
              </div>
              {hasTrades && (
                <div className="w-full overflow-hidden">
                  <div
                    className={`tabular-nums-mono truncate text-[9px] font-bold sm:text-[11px] ${
                      cell!.netPnl > 0
                        ? 'text-profit'
                        : cell!.netPnl < 0
                          ? 'text-loss'
                          : 'text-text-primary'
                    }`}
                  >
                    {formatCurrency(cell!.netPnl, currency, { signed: true, compact: true })}
                  </div>
                  <div className="tabular-nums-mono hidden text-[9px] text-text-muted sm:block">
                    {cell!.tradeCount}t · {formatR(cell!.avgR)}
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 pt-1 text-[10px] text-text-muted">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-cyan-accent" /> Daily checklist complete
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-warn" /> Rule broken on trade
        </span>
      </div>

      {/* Selected Day Trades Modal */}
      {activeDate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-hairline bg-panel p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-hairline pb-2.5">
              <div>
                <h3 className="tabular-nums-mono text-sm font-bold text-text-primary">
                  {format(parseISO(activeDate), 'EEEE, MMM d, yyyy')}
                </h3>
                <p className="text-[11px] text-text-muted">{dayTrades.length} logged trades</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDate(null)}
                className="rounded p-1 text-text-muted hover:bg-elevated hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {dayTrades.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveDate(null);
                    onSelectTrade(t);
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-hairline bg-elevated/60 px-3 py-2 text-left transition hover:border-cyan-accent/40"
                >
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums-mono text-xs font-bold text-text-primary">
                      {t.instrument}
                    </span>
                    <Badge tone={t.direction === 'LONG' ? 'profit' : 'loss'}>
                      {t.direction}
                    </Badge>
                  </div>
                  <span
                    className={`tabular-nums-mono text-xs font-bold ${
                      t.netPnl > 0 ? 'text-profit' : t.netPnl < 0 ? 'text-loss' : 'text-text-primary'
                    }`}
                  >
                    {formatCurrency(t.netPnl, currency, { signed: true })}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
