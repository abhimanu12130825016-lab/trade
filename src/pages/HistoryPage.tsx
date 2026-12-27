import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  ArrowDownUp,
  ChevronDown,
  ChevronRight,
  Download,
  History,
  LayoutList,
  Search,
  Table2,
  Upload,
} from 'lucide-react';
import { TradeDetailModal } from '../components/trade/TradeDetailModal';
import { CsvImportModal } from '../components/trade/CsvImportModal';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { classifyOutcome, getTradeRealizedR } from '../lib/analytics';
import { exportBackupJson, exportTradesCsv } from '../lib/csv';
import { formatCurrency, formatPrice, formatR } from '../lib/format';
import { useApp } from '../state/appStore';
import type { Trade } from '../types';

type ViewMode = 'ACCORDION' | 'TABLE';
type SortKey = 'date' | 'instrument' | 'pnl' | 'r';

export function HistoryPage() {
  const {
    profile,
    filteredTrades,
    trades,
    rules,
    tradeRuleChecks,
    dailyRuleChecks,
    openNewTradeDrawer,
    notify,
  } = useApp();

  const [view, setView] = useState<ViewMode>('ACCORDION');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedTrade, setSelectedTrade] = useState<Trade | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});

  const currency = profile?.baseCurrency ?? 'USD';
  const beTol = profile?.beToleranceUsd ?? 2;

  const ruleScoreForTrade = (tradeId: string): { followed: number; total: number } => {
    const checks = tradeRuleChecks.filter(
      (c) => c.tradeId === tradeId && (c.status === 'FOLLOWED' || c.status === 'BROKEN'),
    );
    return {
      followed: checks.filter((c) => c.status === 'FOLLOWED').length,
      total: checks.length,
    };
  };

  const visibleTrades = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = filteredTrades.filter((t) => {
      if (!q) return true;
      return (
        t.instrument.toLowerCase().includes(q) ||
        t.setupTag.toLowerCase().includes(q) ||
        t.session.toLowerCase().includes(q) ||
        t.emotion.toLowerCase().includes(q) ||
        t.notesEntry.toLowerCase().includes(q)
      );
    });

    return matched.sort((a, b) => {
      let diff = 0;
      if (sortKey === 'date') {
        diff =
          new Date(a.closedAt ?? a.openedAt).getTime() -
          new Date(b.closedAt ?? b.openedAt).getTime();
      } else if (sortKey === 'instrument') {
        diff = a.instrument.localeCompare(b.instrument);
      } else if (sortKey === 'pnl') {
        diff = a.netPnl - b.netPnl;
      } else if (sortKey === 'r') {
        diff = (getTradeRealizedR(a) ?? -999) - (getTradeRealizedR(b) ?? -999);
      }
      return sortAsc ? diff : -diff;
    });
  }, [filteredTrades, search, sortKey, sortAsc]);

  const groupedDays = useMemo(() => {
    const map = new Map<string, Trade[]>();
    for (const t of visibleTrades) {
      const key = format(parseISO(t.closedAt ?? t.openedAt), 'yyyy-MM-dd');
      const arr = map.get(key) ?? [];
      arr.push(t);
      map.set(key, arr);
    }
    return Array.from(map.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [visibleTrades]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const handleExportJson = () => {
    if (!profile) return;
    exportBackupJson({
      version: 1,
      exportedAt: new Date().toISOString(),
      profile,
      trades,
      rules,
      tradeRuleChecks,
      dailyRuleChecks,
    });
    notify('JSON backup exported.', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary">Trade History</h1>
          <p className="text-xs text-text-muted">
            {visibleTrades.length} matching trades · Click any row for price ladder & screenshot zoom.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-panel px-3 py-1.5 text-xs font-medium text-text-primary transition hover:border-cyan-accent/50"
          >
            <Upload className="h-3.5 w-3.5 text-cyan-accent" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={() => exportTradesCsv(visibleTrades)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-panel px-3 py-1.5 text-xs font-medium text-text-primary transition hover:border-cyan-accent/50"
          >
            <Download className="h-3.5 w-3.5 text-profit" />
            CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-panel px-3 py-1.5 text-xs font-medium text-text-primary transition hover:border-cyan-accent/50"
          >
            <Download className="h-3.5 w-3.5 text-amber-warn" />
            JSON
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-panel p-2.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
          <input
            id="history-search-input"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search symbol, setup, session, emotion… (Shortcut: /)"
            className="w-full rounded-lg border border-hairline bg-obsidian py-1.5 pr-3 pl-8 text-xs text-text-primary placeholder:text-text-muted/60 focus:border-cyan-accent focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-obsidian p-0.5 border border-hairline">
          <button
            type="button"
            onClick={() => setView('ACCORDION')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              view === 'ACCORDION' ? 'bg-elevated text-cyan-accent' : 'text-text-muted'
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">By Date</span>
          </button>
          <button
            type="button"
            onClick={() => setView('TABLE')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              view === 'TABLE' ? 'bg-elevated text-cyan-accent' : 'text-text-muted'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Table</span>
          </button>
        </div>
      </div>

      {visibleTrades.length === 0 ? (
        <EmptyState
          icon={History}
          title="No trades match this view"
          description="Log your first trade or broaden your timeframe and filter chips."
          actionLabel="Log First Trade"
          onAction={openNewTradeDrawer}
        />
      ) : view === 'ACCORDION' ? (
        <div className="space-y-2.5">
          {groupedDays.map(([dateKey, dayTrades]) => {
            const isExpanded = expandedDays[dateKey] ?? true;
            const dayPnl = dayTrades.reduce((s, t) => s + t.netPnl, 0);
            const wins = dayTrades.filter(
              (t) => t.status === 'CLOSED' && classifyOutcome(t.netPnl, beTol) === 'WIN',
            ).length;
            const losses = dayTrades.filter(
              (t) => t.status === 'CLOSED' && classifyOutcome(t.netPnl, beTol) === 'LOSS',
            ).length;
            const rs = dayTrades
              .map((t) => getTradeRealizedR(t))
              .filter((r): r is number => r !== null);
            const avgR = rs.length > 0 ? rs.reduce((s, v) => s + v, 0) / rs.length : null;
            const ruleFollowed = dayTrades.reduce((s, t) => s + ruleScoreForTrade(t.id).followed, 0);
            const ruleTotal = dayTrades.reduce((s, t) => s + ruleScoreForTrade(t.id).total, 0);

            return (
              <div key={dateKey} className="overflow-hidden rounded-xl border border-hairline bg-panel">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedDays((prev) => ({ ...prev, [dateKey]: !isExpanded }))
                  }
                  className="flex w-full flex-wrap items-center justify-between gap-2 bg-elevated/50 px-4 py-2.5 text-left transition hover:bg-elevated"
                >
                  <div className="flex items-center gap-2">
                    {isExpanded ? (
                      <ChevronDown className="h-4 w-4 text-text-muted" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-text-muted" />
                    )}
                    <span className="tabular-nums-mono text-xs font-bold text-text-primary">
                      {format(parseISO(dateKey), 'EEE, MMM d, yyyy')}
                    </span>
                    <Badge tone="neutral" mono>
                      {wins}W · {losses}L
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    {ruleTotal > 0 && (
                      <Badge
                        tone={ruleFollowed === ruleTotal ? 'profit' : 'amber'}
                        mono
                      >
                        {ruleFollowed}/{ruleTotal} rules
                      </Badge>
                    )}
                    <span className="tabular-nums-mono text-[11px] text-text-muted">
                      Avg {formatR(avgR)}
                    </span>
                    <span
                      className={`tabular-nums-mono font-bold ${
                        dayPnl > 0 ? 'text-profit' : dayPnl < 0 ? 'text-loss' : 'text-text-primary'
                      }`}
                    >
                      {formatCurrency(dayPnl, currency, { signed: true })}
                    </span>
                  </div>
                </button>

                {isExpanded && (
                  <div className="divide-y divide-hairline/70">
                    {dayTrades.map((t) => {
                      const out = t.status === 'CLOSED' ? classifyOutcome(t.netPnl, beTol) : null;
                      const rr = getTradeRealizedR(t);
                      const score = ruleScoreForTrade(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTrade(t)}
                          className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left transition hover:bg-elevated/40"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="tabular-nums-mono text-xs font-bold text-text-primary">
                              {t.instrument}
                            </span>
                            <Badge tone={t.direction === 'LONG' ? 'profit' : 'loss'}>
                              {t.direction}
                            </Badge>
                            {out && (
                              <Badge
                                tone={out === 'WIN' ? 'profit' : out === 'LOSS' ? 'loss' : 'neutral'}
                              >
                                {out}
                              </Badge>
                            )}
                            <span className="hidden truncate text-[11px] text-text-muted sm:inline">
                              {t.setupTag || t.session}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            {score.total > 0 && (
                              <span className="tabular-nums-mono hidden rounded border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] text-text-muted sm:inline">
                                {score.followed}/{score.total}
                              </span>
                            )}
                            <span className="tabular-nums-mono text-xs text-text-muted">
                              {formatR(rr)}
                            </span>
                            <span
                              className={`tabular-nums-mono min-w-[74px] text-right text-xs font-bold ${
                                t.netPnl > 0 ? 'text-profit' : t.netPnl < 0 ? 'text-loss' : 'text-text-primary'
                              }`}
                            >
                              {t.status === 'CLOSED'
                                ? formatCurrency(t.netPnl, currency, { signed: true })
                                : 'OPEN'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-hairline bg-panel">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-hairline bg-elevated/60 text-[10px] uppercase tracking-wider text-text-muted">
              <tr>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-text-primary"
                  >
                    Date <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('instrument')}
                    className="inline-flex items-center gap-1 hover:text-text-primary"
                  >
                    Symbol <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">Side</th>
                <th className="px-3 py-2.5">Entry / Exit</th>
                <th className="px-3 py-2.5">Setup</th>
                <th className="px-3 py-2.5">Rules</th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('r')}
                    className="inline-flex items-center gap-1 hover:text-text-primary"
                  >
                    R <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('pnl')}
                    className="inline-flex items-center gap-1 hover:text-text-primary"
                  >
                    Net PnL <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline/60">
              {visibleTrades.map((t) => {
                const out = t.status === 'CLOSED' ? classifyOutcome(t.netPnl, beTol) : null;
                const rr = getTradeRealizedR(t);
                const score = ruleScoreForTrade(t.id);
                return (
                  <tr
                    key={t.id}
                    onClick={() => setSelectedTrade(t)}
                    className="cursor-pointer transition hover:bg-elevated/40"
                  >
                    <td className="tabular-nums-mono px-3 py-2 text-text-muted">
                      {format(parseISO(t.closedAt ?? t.openedAt), 'MMM d, HH:mm')}
                    </td>
                    <td className="tabular-nums-mono px-3 py-2 font-bold text-text-primary">
                      {t.instrument}
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={t.direction === 'LONG' ? 'profit' : 'loss'}>
                        {t.direction}
                      </Badge>
                    </td>
                    <td className="tabular-nums-mono px-3 py-2 text-text-muted">
                      {formatPrice(t.entryPrice, t.instrument)} → {formatPrice(t.exitPrice, t.instrument)}
                    </td>
                    <td className="px-3 py-2 text-text-muted">
                      {t.setupTag || '—'}
                    </td>
                    <td className="px-3 py-2">
                      {score.total > 0 ? (
                        <Badge
                          tone={score.followed === score.total ? 'profit' : 'amber'}
                          mono
                        >
                          {score.followed}/{score.total}
                        </Badge>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </td>
                    <td className="tabular-nums-mono px-3 py-2 text-right text-text-primary">
                      {formatR(rr)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <span
                        className={`tabular-nums-mono font-bold ${
                          out === 'WIN'
                            ? 'text-profit'
                            : out === 'LOSS'
                              ? 'text-loss'
                              : 'text-text-primary'
                        }`}
                      >
                        {t.status === 'CLOSED'
                          ? formatCurrency(t.netPnl, currency, { signed: true })
                          : 'OPEN'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <TradeDetailModal trade={selectedTrade} onClose={() => setSelectedTrade(null)} />
      <CsvImportModal open={csvOpen} onClose={() => setCsvOpen(false)} />
    </div>
  );
}
