import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import {
  buildRDistribution,
  getTradePlannedRR,
  getTradeRealizedR,
  groupTradesBy,
} from '../lib/analytics';
import { formatCurrency, formatPercent, formatR } from '../lib/format';
import { useApp } from '../state/appStore';

type TabKey = 'INSTRUMENT' | 'DIRECTION' | 'SETUP' | 'TIME' | 'EMOTION' | 'EXECUTION';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SESSIONS = ['Asian', 'London', 'New York', 'Off-Session'];

export function AnalyticsPage() {
  const { profile, filteredTrades, openNewTradeDrawer } = useApp();
  const [tab, setTab] = useState<TabKey>('INSTRUMENT');

  const currency = profile?.baseCurrency ?? 'USD';
  const beTol = profile?.beToleranceUsd ?? 2;
  const includeBe = profile?.includeBeInWinrate ?? false;

  const closedTrades = useMemo(
    () => filteredTrades.filter((t) => t.status === 'CLOSED'),
    [filteredTrades],
  );

  const byInstrument = useMemo(
    () => groupTradesBy(closedTrades, (t) => t.instrument, beTol, includeBe),
    [closedTrades, beTol, includeBe],
  );
  const byDirection = useMemo(
    () => groupTradesBy(closedTrades, (t) => t.direction, beTol, includeBe),
    [closedTrades, beTol, includeBe],
  );
  const bySetup = useMemo(
    () => groupTradesBy(closedTrades, (t) => t.setupTag || 'Untagged', beTol, includeBe),
    [closedTrades, beTol, includeBe],
  );
  const byEmotion = useMemo(
    () => groupTradesBy(closedTrades, (t) => t.emotion, beTol, includeBe),
    [closedTrades, beTol, includeBe],
  );
  const rDist = useMemo(() => buildRDistribution(closedTrades), [closedTrades]);

  // Day of Week x Session matrix
  const daySessionMap = useMemo(() => {
    const map = new Map<string, { pnl: number; count: number }>();
    for (const t of closedTrades) {
      const day = format(parseISO(t.closedAt ?? t.openedAt), 'EEEE');
      const key = `${day}::${t.session}`;
      const curr = map.get(key) ?? { pnl: 0, count: 0 };
      curr.pnl += t.netPnl;
      curr.count += 1;
      map.set(key, curr);
    }
    return map;
  }, [closedTrades]);

  // Hold Time vs Outcome scatter
  const holdScatter = useMemo(
    () =>
      closedTrades
        .filter((t) => t.closedAt)
        .map((t) => {
          const mins = Math.max(
            1,
            Math.round((new Date(t.closedAt!).getTime() - new Date(t.openedAt).getTime()) / 60000),
          );
          return {
            instrument: t.instrument,
            minutes: mins,
            pnl: Number(t.netPnl.toFixed(2)),
          };
        }),
    [closedTrades],
  );

  // Planned vs Realized R:R scatter
  const rrScatter = useMemo(
    () =>
      closedTrades
        .map((t) => {
          const planned = getTradePlannedRR(t);
          const realized = getTradeRealizedR(t);
          if (planned === null || realized === null) return null;
          return {
            instrument: t.instrument,
            planned: Number(planned.toFixed(2)),
            realized: Number(realized.toFixed(2)),
          };
        })
        .filter((x): x is { instrument: string; planned: number; realized: number } => x !== null),
    [closedTrades],
  );

  if (closedTrades.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold tracking-tight text-text-primary">Deep Analytics</h1>
        <EmptyState
          icon={BarChart3}
          title="No closed trades to analyze"
          description="Close at least one trade to inspect instrument, setup, session, emotion, and R-multiple breakdowns."
          actionLabel="Log Trade"
          onAction={openNewTradeDrawer}
        />
      </div>
    );
  }

  const tabs: Array<{ id: TabKey; label: string }> = [
    { id: 'INSTRUMENT', label: 'Instrument' },
    { id: 'DIRECTION', label: 'Long vs Short' },
    { id: 'SETUP', label: 'Setup' },
    { id: 'TIME', label: 'Day × Session' },
    { id: 'EMOTION', label: 'Emotion Cost' },
    { id: 'EXECUTION', label: 'R-Dist & R:R Gap' },
  ];

  const renderBucketSection = (title: string, rows: typeof byInstrument) => (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="rounded-xl border border-hairline bg-panel p-4 lg:col-span-3">
        <h2 className="mb-3 text-sm font-semibold text-text-primary">{title} — Net PnL</h2>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1F293B" />
              <XAxis
                dataKey="key"
                stroke="#7D8590"
                fontSize={10}
                angle={-15}
                textAnchor="end"
              />
              <YAxis stroke="#7D8590" fontSize={10} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#131926',
                  border: '1px solid #1F293B',
                  borderRadius: 8,
                  fontSize: 11,
                }}
                formatter={(val: number) => formatCurrency(val, currency, { signed: true })}
              />
              <ReferenceLine y={0} stroke="#7D8590" />
              <Bar dataKey="netPnl" radius={[4, 4, 0, 0]}>
                {rows.map((row) => (
                  <Cell key={row.key} fill={row.netPnl >= 0 ? '#10B981' : '#F43F5E'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-hairline bg-panel p-4 lg:col-span-2">
        <h2 className="mb-3 text-sm font-semibold text-text-primary">Metrics Breakdown</h2>
        <table className="w-full min-w-[280px] text-left text-xs">
          <thead className="border-b border-hairline text-[10px] uppercase tracking-wider text-text-muted">
            <tr>
              <th className="py-2">Group</th>
              <th className="py-2 text-right">Trades</th>
              <th className="py-2 text-right">WR</th>
              <th className="py-2 text-right">Avg R</th>
              <th className="py-2 text-right">Net PnL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline/60">
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="py-2 font-medium text-text-primary">{r.key}</td>
                <td className="tabular-nums-mono py-2 text-right text-text-muted">{r.trades}</td>
                <td className="tabular-nums-mono py-2 text-right text-text-primary">
                  {formatPercent(r.winRate, { decimals: 0 })}
                </td>
                <td className="tabular-nums-mono py-2 text-right text-text-muted">
                  {formatR(r.avgR)}
                </td>
                <td
                  className={`tabular-nums-mono py-2 text-right font-bold ${
                    r.netPnl >= 0 ? 'text-profit' : 'text-loss'
                  }`}
                >
                  {formatCurrency(r.netPnl, currency, { signed: true })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-text-primary">Deep Analytics</h1>
        <p className="text-xs text-text-muted">
          Multi-dimensional breakdowns across {closedTrades.length} closed trades in your active filter window.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-hairline bg-panel p-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              tab === t.id
                ? 'bg-cyan-accent/15 text-cyan-accent ring-1 ring-cyan-accent/40'
                : 'text-text-muted hover:bg-elevated hover:text-text-primary'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'INSTRUMENT' && renderBucketSection('By Instrument', byInstrument)}
      {tab === 'DIRECTION' && renderBucketSection('Long vs Short', byDirection)}
      {tab === 'SETUP' && renderBucketSection('By Setup / Strategy', bySetup)}
      {tab === 'EMOTION' && renderBucketSection('Cost of Emotion (Calm vs FOMO / Revenge)', byEmotion)}

      {tab === 'TIME' && (
        <div className="overflow-x-auto rounded-xl border border-hairline bg-panel p-4">
          <h2 className="mb-3 text-sm font-semibold text-text-primary">Day of Week × Session Heatmap</h2>
          <table className="w-full min-w-[520px] border-separate border-spacing-1.5 text-xs">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-text-muted">
                <th className="py-1 text-left">Day</th>
                {SESSIONS.map((s) => (
                  <th key={s} className="py-1 text-center">
                    {s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAYS.map((day) => (
                <tr key={day}>
                  <td className="pr-2 font-medium text-text-muted">{day.slice(0, 3)}</td>
                  {SESSIONS.map((session) => {
                    const entry = daySessionMap.get(`${day}::${session}`);
                    const bg = !entry
                      ? 'bg-obsidian/60 text-text-muted/40'
                      : entry.pnl > 0
                        ? 'bg-profit/20 text-profit border border-profit/30'
                        : entry.pnl < 0
                          ? 'bg-loss/20 text-loss border border-loss/30'
                          : 'bg-elevated text-text-primary';
                    return (
                      <td
                        key={session}
                        className={`tabular-nums-mono rounded-lg px-2 py-3 text-center ${bg}`}
                      >
                        {entry ? (
                          <div>
                            <div className="text-xs font-bold">
                              {formatCurrency(entry.pnl, currency, { signed: true, compact: true })}
                            </div>
                            <div className="text-[10px] text-text-muted">{entry.count}t</div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'EXECUTION' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* R-Multiple Histogram */}
          <div className="rounded-xl border border-hairline bg-panel p-4">
            <h2 className="mb-3 text-sm font-semibold text-text-primary">
              R-Multiple Distribution Histogram
            </h2>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rDist}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F293B" />
                  <XAxis dataKey="bucket" stroke="#7D8590" fontSize={10} />
                  <YAxis stroke="#7D8590" fontSize={10} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#131926',
                      border: '1px solid #1F293B',
                      borderRadius: 8,
                      fontSize: 11,
                    }}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {rDist.map((b) => (
                      <Cell key={b.bucket} fill={b.isPositive ? '#10B981' : '#F43F5E'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Planned vs Realized R:R Scatter */}
          <div className="rounded-xl border border-hairline bg-panel p-4">
            <h2 className="mb-1 text-sm font-semibold text-text-primary">
              Planned vs Realized R:R Gap
            </h2>
            <p className="mb-3 text-[11px] text-text-muted">
              Points below planned target reveal early exits; negative outliers reveal widened stops.
            </p>
            <div className="h-[245px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F293B" />
                  <XAxis type="number" dataKey="planned" name="Planned RR" stroke="#7D8590" fontSize={10} unit="R" />
                  <YAxis type="number" dataKey="realized" name="Realized R" stroke="#7D8590" fontSize={10} unit="R" />
                  <ReferenceLine y={0} stroke="#7D8590" />
                  <ReferenceLine y={-1} stroke="#F43F5E" strokeDasharray="4 4" />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    contentStyle={{
                      backgroundColor: '#131926',
                      border: '1px solid #1F293B',
                      borderRadius: 8,
                      fontSize: 11,
                    }}
                  />
                  <Scatter data={rrScatter} fill="#06B6D4" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Hold Time vs Outcome */}
          <div className="rounded-xl border border-hairline bg-panel p-4 lg:col-span-2">
            <h2 className="mb-3 text-sm font-semibold text-text-primary">
              Hold Time (minutes) vs Net PnL
            </h2>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F293B" />
                  <XAxis type="number" dataKey="minutes" name="Hold Time" unit="m" stroke="#7D8590" fontSize={10} />
                  <YAxis type="number" dataKey="pnl" name="Net PnL" stroke="#7D8590" fontSize={10} />
                  <ReferenceLine y={0} stroke="#7D8590" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#131926',
                      border: '1px solid #1F293B',
                      borderRadius: 8,
                      fontSize: 11,
                    }}
                    formatter={(val: number, name: string) =>
                      name === 'Net PnL' ? formatCurrency(val, currency, { signed: true }) : `${val} min`
                    }
                  />
                  <Scatter data={holdScatter}>
                    {holdScatter.map((pt, idx) => (
                      <Cell key={idx} fill={pt.pnl >= 0 ? '#10B981' : '#F43F5E'} />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
