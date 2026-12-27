import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Lightbulb,
  ShieldCheck,
  Terminal,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { computeAggregateStats } from '../lib/analytics';
import { formatCurrency, formatPercent, formatProfitFactor, formatR } from '../lib/format';
import { createDemoSnapshot } from '../lib/seedData';
import { useApp } from '../state/appStore';

export function LandingPage() {
  const { launchDemoMode, isSupabaseReady } = useApp();

  const demoPreview = useMemo(() => {
    const snap = createDemoSnapshot();
    const s = computeAggregateStats({
      trades: snap.trades,
      tradeRuleChecks: snap.tradeRuleChecks,
      dailyRuleChecks: snap.dailyRuleChecks,
      rules: snap.rules,
      startingBalance: snap.profile.startingBalance,
      beToleranceUsd: snap.profile.beToleranceUsd,
      includeBeInWinrate: snap.profile.includeBeInWinrate,
    });
    return [
      {
        label: 'Net PnL (Demo)',
        value: formatCurrency(s.netPnl, snap.profile.baseCurrency, { signed: true }),
        tone: s.netPnl >= 0 ? 'text-profit' : 'text-loss',
      },
      {
        label: 'Profit Factor',
        value: formatProfitFactor(s.profitFactor, s.profitFactorInfinite),
        tone: 'text-cyan-accent',
      },
      {
        label: 'Rule Adherence',
        value: s.ruleAdherencePct !== null ? formatPercent(s.ruleAdherencePct) : '—',
        tone: 'text-text-primary',
      },
      {
        label: 'Expectancy R',
        value: formatR(s.expectancyR),
        tone: (s.expectancyR ?? 0) >= 0 ? 'text-profit' : 'text-loss',
      },
    ];
  }, []);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-obsidian text-text-primary terminal-grid">
      {/* Top nav */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-accent/40 bg-cyan-accent/10 text-cyan-accent">
            <Terminal className="h-4 w-4" />
          </div>
          <span className="text-base font-bold tracking-tight">
            Edge<span className="text-cyan-accent">Terminal</span>
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/auth"
            className="rounded-lg border border-hairline bg-panel px-3.5 py-1.5 text-xs font-medium text-text-primary transition hover:border-cyan-accent/50"
          >
            Log In
          </Link>
          <button
            type="button"
            onClick={() => void launchDemoMode()}
            className="rounded-lg bg-cyan-accent px-3.5 py-1.5 text-xs font-semibold text-obsidian transition hover:brightness-110"
          >
            Try Demo
          </button>
        </div>
      </header>

      {/* Hero */}
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-16 sm:px-6 sm:pt-16">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-accent/30 bg-cyan-accent/10 px-3 py-1 text-[11px] font-medium text-cyan-accent">
            <Zap className="h-3 w-3" />
            Built for Forex, Gold, Crypto, Indices, Futures & Stocks
          </div>
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-text-primary sm:text-5xl">
            Institutional Trading Journal.{' '}
            <span className="text-cyan-accent">Zero Guesswork.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">
            Log trades in under 30 seconds, measure exact R-multiples and rule adherence cost,
            and get deterministic edge & leak diagnostics — without paid AI APIs or cluttered
            spreadsheets.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => void launchDemoMode()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-accent px-6 py-3 text-sm font-semibold text-obsidian shadow-lg shadow-cyan-accent/20 transition hover:brightness-110 sm:w-auto"
            >
              <span>Launch Demo Mode</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <Link
              to="/auth"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-hairline bg-panel px-6 py-3 text-sm font-medium text-text-primary transition hover:border-cyan-accent/50 sm:w-auto"
            >
              {isSupabaseReady ? 'Sign Up / Log In' : 'Open Account Access'}
            </Link>
          </div>
          <p className="mt-3 text-[11px] text-text-muted">
            Demo Mode loads 45 pre-seeded multi-asset trades & 6 strategy rules into local storage in 1 click.
          </p>
        </div>

        {/* Terminal preview strip */}
        <div className="mt-12 rounded-2xl border border-hairline bg-panel/90 p-4 shadow-2xl sm:p-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {demoPreview.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-hairline bg-elevated/70 p-3.5"
              >
                <div className="text-[11px] text-text-muted">{item.label}</div>
                <div className={`tabular-nums-mono mt-1 text-lg font-bold sm:text-xl ${item.tone}`}>
                  {item.value}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-hairline pt-3 text-[11px] text-text-muted">
            <span className="inline-flex items-center gap-1 text-profit">
              <CheckCircle2 className="h-3.5 w-3.5" /> TradingView Lightweight Charts v5
            </span>
            <span className="inline-flex items-center gap-1 text-cyan-accent">
              <CheckCircle2 className="h-3.5 w-3.5" /> PostgreSQL RLS Multi-User Isolation
            </span>
            <span className="inline-flex items-center gap-1 text-text-primary">
              <CheckCircle2 className="h-3.5 w-3.5" /> 100% Deterministic Conclusion Engine
            </span>
          </div>
        </div>

        {/* Feature grid */}
        <section className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: TrendingUp,
              title: '<30s Trade Logger',
              desc: 'Live Planned R:R, dollar risk, realized R, multiplier presets, sanity warnings, and rule toggles as you type.',
            },
            {
              icon: ShieldCheck,
              title: 'Rule Cost Matrix',
              desc: 'Track exact PnL and win-rate drop every time you break a rule, plus standalone daily discipline streaks.',
            },
            {
              icon: BarChart3,
              title: 'Deep Analytics',
              desc: 'Equity/drawdown curve, calendar heatmap, session × day grid, emotion cost, and R-multiple distribution.',
            },
            {
              icon: Lightbulb,
              title: 'Conclusion Engine',
              desc: 'Automatic Edge, Leak, Execution, and Sample-Size insights with a shareable PNG scorecard.',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-xl border border-hairline bg-panel p-4 transition hover:border-cyan-accent/30"
            >
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-hairline bg-elevated text-cyan-accent">
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-text-muted">{desc}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
