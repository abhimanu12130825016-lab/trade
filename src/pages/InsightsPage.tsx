import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  Share2,
  ShieldAlert,
  Target,
  TrendingUp,
} from 'lucide-react';
import { ScorecardModal } from '../components/insights/ScorecardModal';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import type { InsightCategory } from '../lib/insightsEngine';
import { useApp } from '../state/appStore';

const CATEGORY_META: Record<
  InsightCategory,
  { label: string; tone: 'profit' | 'loss' | 'cyan' | 'amber' | 'neutral'; icon: typeof Lightbulb }
> = {
  EDGE: { label: 'EDGE', tone: 'profit', icon: TrendingUp },
  LEAK: { label: 'LEAK', tone: 'loss', icon: AlertTriangle },
  DISCIPLINE: { label: 'DISCIPLINE', tone: 'cyan', icon: ShieldAlert },
  RISK: { label: 'RISK', tone: 'loss', icon: ShieldAlert },
  SAMPLE_WARNING: { label: 'SAMPLE WARNING', tone: 'amber', icon: AlertTriangle },
};

export function InsightsPage() {
  const { profile, stats, insights, filters, openNewTradeDrawer } = useApp();
  const [scorecardOpen, setScorecardOpen] = useState(false);

  const currency = profile?.baseCurrency ?? 'USD';

  if (!stats || !insights || insights.sampleCount === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold tracking-tight text-text-primary">
          Automated Conclusion Engine
        </h1>
        <EmptyState
          icon={Lightbulb}
          title="Not enough closed trades yet"
          description="The deterministic TypeScript engine runs locally on your filtered trades — zero external AI APIs required."
          actionLabel="Log First Trade"
          onAction={openNewTradeDrawer}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary">
            Automated Conclusion Engine
          </h1>
          <p className="text-xs text-text-muted">
            100% deterministic TypeScript diagnostics over {insights.sampleCount} closed trades.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setScorecardOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-accent px-4 py-2 text-xs font-semibold text-obsidian transition hover:brightness-110"
        >
          <Share2 className="h-3.5 w-3.5" />
          Shareable PNG Scorecard
        </button>
      </div>

      {/* Overall Grade Card */}
      <div className="rounded-xl border border-cyan-accent/30 bg-panel p-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl border border-cyan-accent/40 bg-obsidian">
            <span className="tabular-nums-mono text-2xl font-bold text-cyan-accent">
              {insights.grade.grade}
            </span>
            <span className="tabular-nums-mono text-[10px] text-text-muted">
              Score {insights.grade.score}
            </span>
          </div>
          <div className="flex-1 space-y-2">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-cyan-accent" />
              <h2 className="text-sm font-bold text-text-primary">
                Next Week Game Plan — {insights.grade.label}
              </h2>
            </div>
            <ul className="space-y-1.5 text-xs text-text-primary/90">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-profit" />
                <span>
                  <strong className="text-profit">Double down:</strong>{' '}
                  {insights.nextWeekGamePlan.doubleDown}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-loss" />
                <span>
                  <strong className="text-loss">Stop doing:</strong>{' '}
                  {insights.nextWeekGamePlan.stopDoing}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-warn" />
                <span>
                  <strong className="text-amber-warn">Enforce rule:</strong>{' '}
                  {insights.nextWeekGamePlan.enforceRule}
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Categorized Insight Cards */}
      <div className="grid gap-3 md:grid-cols-2">
        {insights.cards.map((card) => {
          const meta = CATEGORY_META[card.category];
          const Icon = meta.icon;
          return (
            <article
              key={card.id}
              className="flex flex-col justify-between rounded-xl border border-hairline bg-panel p-4 transition hover:border-cyan-accent/40"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={meta.tone}>
                    <Icon className="h-3 w-3" />
                    {meta.label}
                  </Badge>
                  <Badge
                    tone={
                      card.severity === 'positive'
                        ? 'profit'
                        : card.severity === 'negative'
                          ? 'loss'
                          : card.severity === 'warning'
                            ? 'amber'
                            : 'neutral'
                    }
                    mono
                  >
                    {card.metricBadge}
                  </Badge>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-text-primary">{card.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-text-muted">{card.summary}</p>
              </div>
              {card.detail && (
                <div className="tabular-nums-mono mt-3 border-t border-hairline pt-2 text-[11px] text-text-muted">
                  {card.detail}
                </div>
              )}
            </article>
          );
        })}
      </div>

      <ScorecardModal
        open={scorecardOpen}
        onClose={() => setScorecardOpen(false)}
        stats={stats}
        grade={insights.grade}
        currency={currency}
        periodLabel={filters.preset === 'ALL' ? 'All Time' : filters.preset}
      />
    </div>
  );
}
