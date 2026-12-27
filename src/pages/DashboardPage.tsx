import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Flame,
  Lightbulb,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { CalendarHeatmap } from '../components/charts/CalendarHeatmap';
import { EquityCurveChart } from '../components/charts/EquityCurveChart';
import { TradeDetailModal } from '../components/trade/TradeDetailModal';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { buildDailyPnlMap, groupTradesBy } from '../lib/analytics';
import {
  formatCurrency,
  formatPercent,
  formatProfitFactor,
  formatR,
} from '../lib/format';
import { useApp } from '../state/appStore';
import type { Trade } from '../types';

export function DashboardPage() {
  const {
    profile,
    filteredTrades,
    rules,
    tradeRuleChecks,
    dailyRuleChecks,
    stats,
    insights,
    openNewTradeDrawer,
  } = useApp();
  const [selectedTrade, setSelectedTrade] = useState<Trade | null>(null);

  const currency = profile?.baseCurrency ?? 'USD';
  const startingBalance = profile?.startingBalance ?? 10000;
  const beTol = profile?.beToleranceUsd ?? 2;
  const includeBe = profile?.includeBeInWinrate ?? false;

  const dailyMap = useMemo(
    () =>
      buildDailyPnlMap({
        trades: filteredTrades,
        tradeRuleChecks,
        dailyRuleChecks,
        rules,
      }),
    [filteredTrades, tradeRuleChecks, dailyRuleChecks, rules],
  );

  const assetBreakdown = useMemo(
    () => groupTradesBy(filteredTrades, (t) => t.instrument, beTol, includeBe),
    [filteredTrades, beTol, includeBe],
  );

  const directionBreakdown = useMemo(
    () => groupTradesBy(filteredTrades, (t) => t.direction, beTol, includeBe),
    [filteredTrades, beTol, includeBe],
  );

  const recentTrades = useMemo(
    () =>
      filteredTrades
        .slice()
        .sort(
          (a, b) =>
            new Date(b.closedAt ?? b.openedAt).getTime() -
            new Date(a.closedAt ?? a.openedAt).getTime(),
        )
        .slice(0, 6),
    [filteredTrades],
  );

  if (!stats || stats.totalTrades === 0) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary">Command Dashboard</h1>
          <p className="text-xs text-text-muted">
            Your institutional performance cockpit — no fabricated stats on empty accounts.
          </p>
        </div>
        <EmptyState
          title="No trades logged in this period"
          description="Log your first trade (or press N) to unlock your live equity curve, R-multiple expectancy, rule cost matrix, and conclusion engine."
          actionLabel="Log Your First Trade"
          onAction={openNewTradeDrawer}
        />
      </div>
    );
  }

  const bestAsset = assetBreakdown[0];
  const worstAsset = assetBreakdown[assetBreakdown.length - 1];
  const longStats = directionBreakdown.find((d) => d.key === 'LONG');
  const shortStats = directionBreakdown.find((d) => d.key === 'SHORT');

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary">Command Dashboard</h1>
          <p className="tabular-nums-mono text-xs text-text-muted">
            {stats.closedTrades} closed · {stats.openTrades} open · Current balance{' '}
            <span className="text-text-primary">
              {formatCurrency(startingBalance + stats.netPnl, currency)}
            </span>
          </p>
        </div>
        {stats.streaks.dailyRuleStreak > 0 && (
          <Badge tone="cyan" mono>
            <Flame className="h-3 w-3" /> {stats.streaks.dailyRuleStreak}-day discipline streak
          </Badge>
        )}
      </div>

      {/* Verdict / Conclusion Banner */}
      {insights && (
        <div className="rounded-xl border border-cyan-accent/30 bg-gradient-to-r from-panel via-elevated/80 to-panel p-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-cyan-accent/40 bg-obsidian">
                <span className="tabular-nums-mono text-base font-bold text-cyan-accent">
                  {insights.grade.grade}
                </span>
                <span className="tabular-nums-mono text-[9px] text-text-muted">
                  {insights.grade.score}/100
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-accent">
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>Trader Verdict · {insights.grade.label}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-primary/90">
                  {insights.bannerTakeaways.map((item) => (
                    <span key={item.id} className="inline-flex items-center gap-1.5">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          item.severity === 'positive'
                            ? 'bg-profit'
                            : item.severity === 'negative'
                              ? 'bg-loss'
                              : 'bg-amber-warn'
                        }`}
                      />
                      <span className="text-[11px]">{item.title}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <Link
              to="/insights"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-accent/40 bg-cyan-accent/10 px-3 py-1.5 text-xs font-semibold text-cyan-accent transition hover:bg-cyan-accent hover:text-obsidian"
            >
              <span>Full Conclusion</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-hairline bg-panel p-3">
          <div className="text-[10px] uppercase tracking-wider text-text-muted">Net PnL</div>
          <div
            className={`tabular-nums-mono mt-1 text-base font-bold ${
              stats.netPnl > 0 ? 'text-profit' : stats.netPnl < 0 ? 'text-loss' : 'text-text-primary'
            }`}
          >
            {formatCurrency(stats.netPnl, currency, { signed: true })}
          </div>
          <div className="tabular-nums-mono text-[10px] text-text-muted">
            {formatPercent(stats.netPnlPct, { signed: true })}
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-panel p-3">
          <div className="text-[10px] uppercase tracking-wider text-text-muted">Win / Loss / BE</div>
          <div className="tabular-nums-mono mt-1 text-base font-bold text-text-primary">
            {formatPercent(stats.winRate)}
          </div>
          <div className="tabular-nums-mono text-[10px] text-text-muted">
            L {formatPercent(stats.lossRate)} · BE {formatPercent(stats.breakevenRate)}
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-panel p-3">
          <div className="text-[10px] uppercase tracking-wider text-text-muted">Profit Factor</div>
          <div className="tabular-nums-mono mt-1 text-base font-bold text-cyan-accent">
            {formatProfitFactor(stats.profitFactor, stats.profitFactorInfinite)}
          </div>
          <div className="tabular-nums-mono text-[10px] text-text-muted">
            {stats.wins}W / {stats.losses}L / {stats.breakevens}BE
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-panel p-3">
          <div className="text-[10px] uppercase tracking-wider text-text-muted">Expectancy</div>
          <div
            className={`tabular-nums-mono mt-1 text-base font-bold ${
              stats.expectancyUsd >= 0 ? 'text-profit' : 'text-loss'
            }`}
          >
            {formatR(stats.expectancyR)}
          </div>
          <div className="tabular-nums-mono text-[10px] text-text-muted">
            {formatCurrency(stats.expectancyUsd, currency, { signed: true })}/trade
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-panel p-3">
          <div className="text-[10px] uppercase tracking-wider text-text-muted">Max Drawdown</div>
          <div className="tabular-nums-mono mt-1 text-base font-bold text-loss">
            -{formatPercent(stats.maxDrawdown.maxDrawdownPct)}
          </div>
          <div className="tabular-nums-mono text-[10px] text-text-muted">
            -{formatCurrency(stats.maxDrawdown.maxDrawdownUsd, currency)}
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-panel p-3">
          <div className="text-[10px] uppercase tracking-wider text-text-muted">Rule Adherence</div>
          <div
            className={`tabular-nums-mono mt-1 text-base font-bold ${
              (stats.ruleAdherencePct ?? 0) >= 80
                ? 'text-profit'
                : (stats.ruleAdherencePct ?? 0) >= 60
                  ? 'text-amber-warn'
                  : 'text-loss'
            }`}
          >
            {stats.ruleAdherencePct !== null ? formatPercent(stats.ruleAdherencePct) : '—'}
          </div>
          <div className="tabular-nums-mono text-[10px] text-text-muted">
            Plan {formatR(stats.avgPlannedRR, { signed: false })} vs {formatR(stats.avgRealizedR)}
          </div>
        </div>
      </div>

      {/* Main Chart Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 overflow-hidden rounded-xl border border-hairline bg-panel p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Equity Curve & Drawdown</h2>
              <p className="text-[11px] text-text-muted">
                Powered by TradingView Lightweight Charts v5
              </p>
            </div>
            <Badge tone={stats.netPnl >= 0 ? 'profit' : 'loss'} mono>
              {stats.netPnl >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              {formatPercent(stats.netPnlPct, { signed: true })}
            </Badge>
          </div>
          <EquityCurveChart
            points={stats.equityCurve}
            startingBalance={startingBalance}
            currency={currency}
          />
        </div>

        {/* Mini Panels */}
        <div className="space-y-3">
          {/* Best vs Worst Asset */}
          <div className="rounded-xl border border-hairline bg-panel p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-text-muted">
              Best vs Worst Asset
            </h2>
            <div className="space-y-2">
              {bestAsset && (
                <div className="flex items-center justify-between rounded-lg border border-profit/30 bg-profit/10 px-3 py-2">
                  <div>
                    <div className="tabular-nums-mono text-xs font-bold text-text-primary">
                      {bestAsset.key}
                    </div>
                    <div className="tabular-nums-mono text-[10px] text-text-muted">
                      {bestAsset.trades} trades · {formatPercent(bestAsset.winRate)} WR
                    </div>
                  </div>
                  <span className="tabular-nums-mono text-xs font-bold text-profit">
                    {formatCurrency(bestAsset.netPnl, currency, { signed: true })}
                  </span>
                </div>
              )}
              {worstAsset && worstAsset.key !== bestAsset?.key && (
                <div className="flex items-center justify-between rounded-lg border border-loss/30 bg-loss/10 px-3 py-2">
                  <div>
                    <div className="tabular-nums-mono text-xs font-bold text-text-primary">
                      {worstAsset.key}
                    </div>
                    <div className="tabular-nums-mono text-[10px] text-text-muted">
                      {worstAsset.trades} trades · {formatPercent(worstAsset.winRate)} WR
                    </div>
                  </div>
                  <span className="tabular-nums-mono text-xs font-bold text-loss">
                    {formatCurrency(worstAsset.netPnl, currency, { signed: true })}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Long vs Short Split */}
          <div className="rounded-xl border border-hairline bg-panel p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-text-muted">
              Long vs Short Split
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-hairline bg-obsidian p-2.5">
                <div className="text-[10px] font-semibold text-profit">LONG</div>
                <div className="tabular-nums-mono mt-0.5 text-sm font-bold text-text-primary">
                  {longStats ? formatCurrency(longStats.netPnl, currency, { signed: true }) : '—'}
                </div>
                <div className="tabular-nums-mono text-[10px] text-text-muted">
                  {longStats ? `${longStats.trades}t · ${formatPercent(longStats.winRate)}` : '0 trades'}
                </div>
              </div>
              <div className="rounded-lg border border-hairline bg-obsidian p-2.5">
                <div className="text-[10px] font-semibold text-loss">SHORT</div>
                <div className="tabular-nums-mono mt-0.5 text-sm font-bold text-text-primary">
                  {shortStats ? formatCurrency(shortStats.netPnl, currency, { signed: true }) : '—'}
                </div>
                <div className="tabular-nums-mono text-[10px] text-text-muted">
                  {shortStats ? `${shortStats.trades}t · ${formatPercent(shortStats.winRate)}` : '0 trades'}
                </div>
              </div>
            </div>
          </div>

          {/* Compliance Gauge */}
          <div className="rounded-xl border border-hairline bg-panel p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                <ShieldCheck className="h-3.5 w-3.5 text-cyan-accent" /> Rule Compliance
              </span>
              <span className="tabular-nums-mono text-xs font-bold text-cyan-accent">
                {stats.ruleAdherencePct !== null ? formatPercent(stats.ruleAdherencePct) : '—'}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-obsidian">
              <div
                style={{ width: `${Math.min(100, stats.ruleAdherencePct ?? 0)}%` }}
                className={`h-full rounded-full transition-all ${
                  (stats.ruleAdherencePct ?? 0) >= 80
                    ? 'bg-profit'
                    : (stats.ruleAdherencePct ?? 0) >= 60
                      ? 'bg-amber-warn'
                      : 'bg-loss'
                }`}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] text-text-muted tabular-nums-mono">
              <span>{stats.followedChecks} followed</span>
              <span>{stats.brokenChecks} broken</span>
            </div>
          </div>
        </div>
      </div>

      {/* Heatmap + Recent Trades */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 overflow-hidden rounded-xl border border-hairline bg-panel p-4 lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold text-text-primary">
            Interactive Calendar P&L Heatmap
          </h2>
          <CalendarHeatmap
            dailyMap={dailyMap}
            trades={filteredTrades}
            currency={currency}
            onSelectTrade={setSelectedTrade}
          />
        </div>

        <div className="rounded-xl border border-hairline bg-panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-text-primary">Recent Trades</h2>
            <Link to="/history" className="text-[11px] font-medium text-cyan-accent hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-2">
            {recentTrades.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTrade(t)}
                className="flex w-full items-center justify-between rounded-lg border border-hairline bg-obsidian/70 px-3 py-2 text-left transition hover:border-cyan-accent/40"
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
          <div className="mt-3 flex items-center justify-between border-t border-hairline pt-2.5 text-[10px] text-text-muted">
            <span className="inline-flex items-center gap-1">
              <Award className="h-3 w-3 text-profit" /> Best streak: {stats.streaks.longestWinStreak}W
            </span>
            <span className="tabular-nums-mono">Worst streak: {stats.streaks.longestLossStreak}L</span>
          </div>
        </div>
      </div>

      <TradeDetailModal trade={selectedTrade} onClose={() => setSelectedTrade(null)} />
    </div>
  );
}
