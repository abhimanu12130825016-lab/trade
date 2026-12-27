import { useMemo, useState, type FormEvent } from 'react';
import { format } from 'date-fns';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Flame,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '../components/ui/Badge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { computeDailyRuleStreak } from '../lib/analytics';
import { formatCurrency, formatPercent } from '../lib/format';
import { useApp } from '../state/appStore';
import type { Rule, RuleCategory } from '../types';

const CATEGORIES: Array<{ id: RuleCategory; label: string }> = [
  { id: 'PRE_MARKET', label: 'Pre-Market' },
  { id: 'ENTRY', label: 'Entry' },
  { id: 'RISK', label: 'Risk' },
  { id: 'EXIT_PSYCHOLOGY', label: 'Exit & Psychology' },
];

export function RulesPage() {
  const {
    profile,
    rules,
    ruleImpact,
    dailyRuleChecks,
    createRule,
    updateRule,
    reorderRules,
    deleteRule,
    toggleDailyRule,
  } = useApp();

  const [checkDate, setCheckDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RuleCategory>('ENTRY');
  const [description, setDescription] = useState('');
  const [editingRule, setEditingRule] = useState<Rule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Rule | null>(null);

  const currency = profile?.baseCurrency ?? 'USD';
  const sortedRules = useMemo(
    () => rules.slice().sort((a, b) => a.sortOrder - b.sortOrder),
    [rules],
  );
  const activeRules = useMemo(() => sortedRules.filter((r) => r.isActive), [sortedRules]);

  const dailyStreak = useMemo(
    () => computeDailyRuleStreak(dailyRuleChecks, rules),
    [dailyRuleChecks, rules],
  );

  const completedTodayCount = useMemo(() => {
    const doneIds = new Set(
      dailyRuleChecks
        .filter((c) => c.checkDate === checkDate && c.completed)
        .map((c) => c.ruleId),
    );
    return activeRules.filter((r) => doneIds.has(r.id)).length;
  }, [dailyRuleChecks, checkDate, activeRules]);

  const completionPct =
    activeRules.length > 0 ? Math.round((completedTodayCount / activeRules.length) * 100) : 0;

  const handleSaveRule = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (editingRule) {
      await updateRule(editingRule.id, {
        title,
        category,
        description: description || null,
      });
      setEditingRule(null);
    } else {
      await createRule({
        title,
        category,
        description: description || null,
        isActive: true,
      });
    }
    setTitle('');
    setDescription('');
  };

  const moveRule = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= sortedRules.length) return;
    const copy = sortedRules.slice();
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    await reorderRules(copy.map((r) => r.id));
  };

  const chartData = ruleImpact.map((r) => ({
    name: r.title.length > 18 ? `${r.title.slice(0, 18)}…` : r.title,
    Followed: r.followedCount,
    Broken: r.brokenCount,
  }));

  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (completionPct / 100) * circumference;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary">
            Rules & Discipline Center
          </h1>
          <p className="text-xs text-text-muted">
            Daily discipline checklist, strategy rule CRUD, and exact PnL cost of breaking each rule.
          </p>
        </div>
        <Badge tone="cyan" mono>
          <Flame className="h-3 w-3" /> {dailyStreak}-day streak
        </Badge>
      </div>

      {/* Daily Rule Checklist */}
      <section className="rounded-xl border border-hairline bg-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
          <div className="flex items-center gap-4">
            {/* Completion SVG Ring */}
            <div className="relative h-16 w-16 shrink-0">
              <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r={radius}
                  stroke="#1F293B"
                  strokeWidth="6"
                  fill="none"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={radius}
                  stroke={completionPct === 100 ? '#10B981' : '#06B6D4'}
                  strokeWidth="6"
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <span className="tabular-nums-mono absolute inset-0 flex items-center justify-center text-xs font-bold text-text-primary">
                {completionPct}%
              </span>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Daily Discipline Checklist</h2>
              <p className="tabular-nums-mono text-xs text-text-muted">
                {completedTodayCount}/{activeRules.length} rules completed · works even on non-trading days
              </p>
            </div>
          </div>

          <input
            type="date"
            value={checkDate}
            onChange={(e) => setCheckDate(e.target.value)}
            className="tabular-nums-mono rounded-lg border border-hairline bg-obsidian px-3 py-1.5 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
          />
        </div>

        {activeRules.length === 0 ? (
          <div className="pt-4">
            <EmptyState
              icon={ShieldCheck}
              title="No active rules yet"
              description="Add your core pre-market, entry, risk, and exit rules below."
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {activeRules.map((rule) => {
              const checked = dailyRuleChecks.some(
                (c) => c.checkDate === checkDate && c.ruleId === rule.id && c.completed,
              );
              return (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => void toggleDailyRule(checkDate, rule.id, !checked)}
                  className={`flex items-start gap-3 rounded-lg border p-3 text-left transition ${
                    checked
                      ? 'border-profit/40 bg-profit/10'
                      : 'border-hairline bg-obsidian/60 hover:border-cyan-accent/40'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? 'border-profit bg-profit text-obsidian'
                        : 'border-hairline bg-panel text-transparent'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-text-primary">{rule.title}</div>
                    {rule.description && (
                      <div className="mt-0.5 text-[11px] text-text-muted">{rule.description}</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Rule Performance Matrix */}
      {ruleImpact.length > 0 && (
        <section className="grid gap-4 lg:grid-cols-3">
          <div className="overflow-x-auto rounded-xl border border-hairline bg-panel p-4 lg:col-span-2">
            <div className="mb-3">
              <h2 className="text-sm font-semibold text-text-primary">Rule Performance Matrix</h2>
              <p className="text-[11px] text-text-muted">
                Exact Net PnL when broken alongside estimated opportunity cost (avg delta × broken count).
              </p>
            </div>
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-hairline text-[10px] uppercase tracking-wider text-text-muted">
                <tr>
                  <th className="py-2 pr-2">Rule</th>
                  <th className="px-2 py-2 text-center">F / B</th>
                  <th className="px-2 py-2 text-right">Adherence</th>
                  <th className="px-2 py-2 text-right">WR (F vs B)</th>
                  <th className="px-2 py-2 text-right">Exact Broken PnL</th>
                  <th className="py-2 pl-2 text-right">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline/60">
                {ruleImpact.map((r) => (
                  <tr key={r.ruleId}>
                    <td className="py-2.5 pr-2 font-medium text-text-primary">{r.title}</td>
                    <td className="tabular-nums-mono px-2 py-2.5 text-center text-text-muted">
                      <span className="text-profit">{r.followedCount}</span> /{' '}
                      <span className="text-loss">{r.brokenCount}</span>
                    </td>
                    <td className="tabular-nums-mono px-2 py-2.5 text-right text-text-primary">
                      {r.adherencePct !== null ? formatPercent(r.adherencePct) : '—'}
                    </td>
                    <td className="tabular-nums-mono px-2 py-2.5 text-right text-text-muted">
                      {r.winRateFollowed !== null ? formatPercent(r.winRateFollowed, { decimals: 0 }) : '—'}{' '}
                      vs{' '}
                      {r.winRateBroken !== null ? formatPercent(r.winRateBroken, { decimals: 0 }) : '—'}
                    </td>
                    <td
                      className={`tabular-nums-mono px-2 py-2.5 text-right font-bold ${
                        r.netPnlBroken < 0 ? 'text-loss' : 'text-text-muted'
                      }`}
                    >
                      {r.brokenCount > 0
                        ? formatCurrency(r.netPnlBroken, currency, { signed: true })
                        : '—'}
                    </td>
                    <td className="tabular-nums-mono py-2.5 pl-2 text-right text-amber-warn">
                      {r.estimatedCostOfBreaking > 0
                        ? `~${formatCurrency(r.estimatedCostOfBreaking, currency)}`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-hairline bg-panel p-4">
            <h2 className="mb-3 text-sm font-semibold text-text-primary">Followed vs Broken</h2>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ left: 0, right: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F293B" />
                  <XAxis type="number" stroke="#7D8590" fontSize={10} />
                  <YAxis type="category" dataKey="name" stroke="#7D8590" fontSize={10} width={110} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#131926',
                      border: '1px solid #1F293B',
                      borderRadius: 8,
                      fontSize: 11,
                    }}
                  />
                  <Bar dataKey="Followed" stackId="a" fill="#10B981" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="Broken" stackId="a" fill="#F43F5E" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

      {/* CRUD Rule Manager */}
      <section className="rounded-xl border border-hairline bg-panel p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-semibold text-text-primary">
          {editingRule ? 'Edit Strategy Rule' : 'Manage Strategy Rules'}
        </h2>
        <form onSubmit={(e) => void handleSaveRule(e)} className="mb-4 grid gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            required
            placeholder="Rule title (e.g. Wait for candle close before entry)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-lg border border-hairline bg-obsidian px-3 py-2 text-xs text-text-primary sm:col-span-5 focus:border-cyan-accent focus:outline-none"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as RuleCategory)}
            className="rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-text-primary sm:col-span-3 focus:border-cyan-accent focus:outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Optional description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="rounded-lg border border-hairline bg-obsidian px-3 py-2 text-xs text-text-primary sm:col-span-2 focus:border-cyan-accent focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-cyan-accent px-3 py-2 text-xs font-semibold text-obsidian sm:col-span-2 hover:brightness-110"
          >
            <Plus className="h-3.5 w-3.5" />
            {editingRule ? 'Update' : 'Add Rule'}
          </button>
        </form>

        <div className="space-y-2">
          {sortedRules.map((rule, idx) => (
            <div
              key={rule.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${
                rule.isActive
                  ? 'border-hairline bg-obsidian/70'
                  : 'border-hairline/50 bg-obsidian/30 opacity-60'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-text-primary">{rule.title}</span>
                  <Badge tone="neutral">{rule.category.replace('_', ' ')}</Badge>
                  {!rule.isActive && <Badge tone="amber">Archived</Badge>}
                </div>
                {rule.description && (
                  <p className="mt-0.5 text-[11px] text-text-muted">{rule.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void moveRule(idx, -1)}
                  disabled={idx === 0}
                  className="rounded p-1 text-text-muted hover:bg-elevated hover:text-text-primary disabled:opacity-30"
                  aria-label="Move rule up"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void moveRule(idx, 1)}
                  disabled={idx === sortedRules.length - 1}
                  className="rounded p-1 text-text-muted hover:bg-elevated hover:text-text-primary disabled:opacity-30"
                  aria-label="Move rule down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingRule(rule);
                    setTitle(rule.title);
                    setCategory(rule.category);
                    setDescription(rule.description ?? '');
                  }}
                  className="rounded p-1 text-text-muted hover:bg-elevated hover:text-cyan-accent"
                  aria-label="Edit rule"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void updateRule(rule.id, { isActive: !rule.isActive })}
                  className="rounded p-1 text-text-muted hover:bg-elevated hover:text-amber-warn"
                  title={rule.isActive ? 'Archive rule' : 'Restore rule'}
                  aria-label="Toggle archive rule"
                >
                  <Archive className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(rule)}
                  className="rounded p-1 text-text-muted hover:bg-elevated hover:text-loss"
                  aria-label="Delete rule"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Permanently delete "${deleteTarget?.title ?? ''}"?`}
        description="This cascades and removes all historical per-trade and daily check records linked to this rule. Consider archiving instead to preserve history."
        confirmLabel="Hard Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) void deleteRule(target.id);
        }}
      />
    </div>
  );
}
