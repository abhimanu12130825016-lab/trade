import { format, parseISO } from 'date-fns';
import type { BaseCurrency, DailyRuleCheck, EmotionTag, Rule, Trade, TradeRuleCheck } from '../types';
import {
  classifyOutcome,
  computeAggregateStats,
  computeDisciplineEdgeGrade,
  computePerRuleImpact,
  getTradePlannedRR,
  getTradeRealizedR,
  groupTradesBy,
} from './analytics';
import { formatCurrency, formatPercent, formatR } from './format';

export type InsightCategory = 'EDGE' | 'LEAK' | 'DISCIPLINE' | 'RISK' | 'SAMPLE_WARNING';

export interface InsightCard {
  id: string;
  category: InsightCategory;
  title: string;
  summary: string;
  metricBadge: string;
  severity: 'positive' | 'negative' | 'warning' | 'neutral';
  detail?: string;
}

export interface InsightsReport {
  grade: ReturnType<typeof computeDisciplineEdgeGrade>;
  cards: InsightCard[];
  bannerTakeaways: InsightCard[];
  nextWeekGamePlan: {
    doubleDown: string;
    stopDoing: string;
    enforceRule: string;
  };
  sampleCount: number;
}

const CALM_EMOTIONS = new Set<EmotionTag>(['Calm', 'Confident', 'Disciplined']);
const TILT_EMOTIONS = new Set<EmotionTag>(['FOMO', 'Revenge', 'Greedy', 'Anxious', 'Hesitant']);

export function generateInsightsReport(params: {
  trades: Trade[];
  rules: Rule[];
  tradeRuleChecks: TradeRuleCheck[];
  dailyRuleChecks: DailyRuleCheck[];
  startingBalance: number;
  baseCurrency: BaseCurrency;
  beToleranceUsd: number;
  includeBeInWinrate: boolean;
}): InsightsReport {
  const {
    trades,
    rules,
    tradeRuleChecks,
    dailyRuleChecks,
    startingBalance,
    baseCurrency,
    beToleranceUsd,
    includeBeInWinrate,
  } = params;

  const closed = trades.filter((t) => t.status === 'CLOSED');
  const stats = computeAggregateStats({
    trades,
    tradeRuleChecks,
    dailyRuleChecks,
    rules,
    startingBalance,
    beToleranceUsd,
    includeBeInWinrate,
  });
  const grade = computeDisciplineEdgeGrade(stats);
  const ruleImpact = computePerRuleImpact({
    rules,
    trades,
    tradeRuleChecks,
    beToleranceUsd,
    includeBeInWinrate,
  });

  const cards: InsightCard[] = [];

  if (closed.length === 0) {
    return {
      grade,
      cards: [],
      bannerTakeaways: [],
      nextWeekGamePlan: {
        doubleDown: 'Log your first closed trade with a predefined stop loss and setup tag.',
        stopDoing: 'Avoid entering trades without recording entry thesis and rule checks.',
        enforceRule: 'Complete your daily discipline checklist before market open.',
      },
      sampleCount: 0,
    };
  }

  // 1. Sample Size Guardrail
  if (closed.length < 15) {
    cards.push({
      id: 'sample-warning',
      category: 'SAMPLE_WARNING',
      title: `Small Sample Window (${closed.length} closed trades)`,
      summary:
        'Statistical variance is high below 15 trades. Aim for 30+ closed trades before drawing firm conclusions on setup, day-of-week, or session splits.',
      metricBadge: `${closed.length} / 30 trades`,
      severity: 'warning',
    });
  }

  // 2. Biggest Profit Leak Rule
  const brokenRules = ruleImpact
    .filter((r) => r.brokenCount > 0)
    .sort((a, b) => a.netPnlBroken - b.netPnlBroken);
  const worstRule = brokenRules[0];
  let enforceRuleText = 'Keep maintaining rule compliance on every logged trade.';

  if (worstRule) {
    const wrDrop =
      worstRule.winRateFollowed !== null && worstRule.winRateBroken !== null
        ? worstRule.winRateFollowed - worstRule.winRateBroken
        : null;
    const detailParts = [
      `Broken ${worstRule.brokenCount}× (exact Net PnL: ${formatCurrency(worstRule.netPnlBroken, baseCurrency, { signed: true })}).`,
    ];
    if (wrDrop !== null) {
      detailParts.push(
        `Win rate drops from ${formatPercent(worstRule.winRateFollowed)} to ${formatPercent(worstRule.winRateBroken)} when broken.`,
      );
    }
    if (worstRule.estimatedCostOfBreaking > 0) {
      detailParts.push(
        `Estimated opportunity cost: ${formatCurrency(worstRule.estimatedCostOfBreaking, baseCurrency)} (avg delta × broken count).`,
      );
    }
    cards.push({
      id: 'biggest-rule-leak',
      category: 'DISCIPLINE',
      title: `Biggest Rule Leak: ${worstRule.title}`,
      summary: detailParts.join(' '),
      metricBadge: formatCurrency(worstRule.netPnlBroken, baseCurrency, { signed: true }),
      severity: worstRule.netPnlBroken < 0 ? 'negative' : 'warning',
      detail: `Adherence: ${formatPercent(worstRule.adherencePct)} (${worstRule.followedCount} followed / ${worstRule.brokenCount} broken)`,
    });
    enforceRuleText = `Strictly enforce "${worstRule.title}" — breaking it cost ${formatCurrency(worstRule.netPnlBroken, baseCurrency, { signed: true })} in exact PnL.`;
  }

  // 3. Best Edge Combo (Instrument + Direction + Session, or Setup)
  const minThreshold = closed.length < 25 ? 3 : 5;
  const comboBuckets = groupTradesBy(
    closed,
    (t) => `${t.instrument} ${t.direction} · ${t.session}`,
    beToleranceUsd,
    includeBeInWinrate,
  ).filter((b) => b.trades >= minThreshold);
  const setupBuckets = groupTradesBy(
    closed,
    (t) => t.setupTag || 'Untagged',
    beToleranceUsd,
    includeBeInWinrate,
  ).filter((b) => b.trades >= minThreshold && b.key !== 'Untagged');

  const bestCombo = comboBuckets[0];
  const bestSetup = setupBuckets[0];
  const bestEdge =
    bestCombo && bestSetup
      ? bestCombo.netPnl >= bestSetup.netPnl
        ? { label: bestCombo.key, bucket: bestCombo }
        : { label: `${bestSetup.key} setup`, bucket: bestSetup }
      : bestCombo
        ? { label: bestCombo.key, bucket: bestCombo }
        : bestSetup
          ? { label: `${bestSetup.key} setup`, bucket: bestSetup }
          : null;

  let doubleDownText = 'Collect at least 3 trades per setup to unlock your highest-edge playbook.';
  if (bestEdge) {
    cards.push({
      id: 'best-edge-combo',
      category: 'EDGE',
      title: `Top Edge: ${bestEdge.label}`,
      summary: `${bestEdge.bucket.trades} trades at ${formatPercent(bestEdge.bucket.winRate)} win rate, avg ${formatR(bestEdge.bucket.avgR)}, generating ${formatCurrency(bestEdge.bucket.netPnl, baseCurrency, { signed: true })}.`,
      metricBadge: formatCurrency(bestEdge.bucket.netPnl, baseCurrency, { signed: true }),
      severity: bestEdge.bucket.netPnl >= 0 ? 'positive' : 'neutral',
    });
    doubleDownText = `Double down on ${bestEdge.label} (${formatPercent(bestEdge.bucket.winRate)} WR, ${formatR(bestEdge.bucket.avgR)} avg R).`;
  }

  // 4. Execution Leak Detection
  const winningWithBothR = closed
    .filter((t) => classifyOutcome(t.netPnl, beToleranceUsd) === 'WIN')
    .map((t) => ({ planned: getTradePlannedRR(t), realized: getTradeRealizedR(t) }))
    .filter((p): p is { planned: number; realized: number } => p.planned !== null && p.planned > 0 && p.realized !== null);

  if (winningWithBothR.length >= 2) {
    const avgPlannedWin = winningWithBothR.reduce((s, p) => s + p.planned, 0) / winningWithBothR.length;
    const avgRealizedWin = winningWithBothR.reduce((s, p) => s + p.realized, 0) / winningWithBothR.length;
    const captureRatio = avgPlannedWin > 0 ? avgRealizedWin / avgPlannedWin : 1;

    if (captureRatio < 0.7) {
      cards.push({
        id: 'cutting-winners-early',
        category: 'LEAK',
        title: 'Execution Leak: Cutting Winners Early',
        summary: `Average realized win (${formatR(avgRealizedWin)}) is only ${(captureRatio * 100).toFixed(0)}% of your average planned target (${formatR(avgPlannedWin)}).`,
        metricBadge: `${(captureRatio * 100).toFixed(0)}% TP capture`,
        severity: 'negative',
      });
    }
  }

  if (stats.avgRealizedRLosing !== null && stats.avgRealizedRLosing < -1.15) {
    cards.push({
      id: 'oversized-losses',
      category: 'RISK',
      title: 'Risk Leak: Losses Exceed -1.15R Average',
      summary: `Average losing trade is ${formatR(stats.avgRealizedRLosing)} (worse than -1.00R planned risk), signaling moved stop losses, wide fills, or excess slippage.`,
      metricBadge: formatR(stats.avgRealizedRLosing),
      severity: 'negative',
    });
  }

  // 5. Emotional Cost
  const calmTrades = closed.filter((t) => CALM_EMOTIONS.has(t.emotion));
  const tiltTrades = closed.filter((t) => TILT_EMOTIONS.has(t.emotion));
  if (calmTrades.length >= 2 && tiltTrades.length >= 1) {
    const calmPnl = calmTrades.reduce((s, t) => s + t.netPnl, 0);
    const tiltPnl = tiltTrades.reduce((s, t) => s + t.netPnl, 0);
    const calmWins = calmTrades.filter((t) => classifyOutcome(t.netPnl, beToleranceUsd) === 'WIN').length;
    const tiltWins = tiltTrades.filter((t) => classifyOutcome(t.netPnl, beToleranceUsd) === 'WIN').length;
    const calmWr = (calmWins / calmTrades.length) * 100;
    const tiltWr = (tiltWins / tiltTrades.length) * 100;

    cards.push({
      id: 'emotional-cost',
      category: tiltPnl < 0 ? 'LEAK' : 'DISCIPLINE',
      title: 'Emotional Execution Cost',
      summary: `Calm/Confident/Disciplined (${calmTrades.length}): ${formatCurrency(calmPnl, baseCurrency, { signed: true })} (${formatPercent(calmWr)} WR) vs FOMO/Revenge/Greedy/Anxious (${tiltTrades.length}): ${formatCurrency(tiltPnl, baseCurrency, { signed: true })} (${formatPercent(tiltWr)} WR).`,
      metricBadge: formatCurrency(tiltPnl, baseCurrency, { signed: true }),
      severity: tiltPnl < 0 ? 'negative' : 'neutral',
    });
  }

  // 6. Time-Based Leak (worst day-of-week, session, or overtrading > 4 trades/day)
  const dayBuckets = groupTradesBy(
    closed,
    (t) => format(parseISO(t.closedAt ?? t.openedAt), 'EEEE'),
    beToleranceUsd,
    includeBeInWinrate,
  ).filter((b) => b.trades >= 2);
  const worstDay = dayBuckets[dayBuckets.length - 1];

  const sessionBuckets = groupTradesBy(
    closed,
    (t) => t.session,
    beToleranceUsd,
    includeBeInWinrate,
  ).filter((b) => b.trades >= 2);
  const worstSession = sessionBuckets[sessionBuckets.length - 1];

  const byDayCount = new Map<string, { count: number; pnl: number }>();
  for (const t of closed) {
    const key = format(parseISO(t.closedAt ?? t.openedAt), 'yyyy-MM-dd');
    const entry = byDayCount.get(key) ?? { count: 0, pnl: 0 };
    entry.count += 1;
    entry.pnl += t.netPnl;
    byDayCount.set(key, entry);
  }
  const overtradingDays = Array.from(byDayCount.values()).filter((d) => d.count > 4);
  const overtradingPnl = overtradingDays.reduce((s, d) => s + d.pnl, 0);

  let stopDoingText = 'Stop trading low-conviction setups outside your primary session.';
  if (worstDay && worstDay.netPnl < 0) {
    const extra =
      overtradingDays.length > 0
        ? ` Overtrading days (>4 trades) occurred ${overtradingDays.length}× (${formatCurrency(overtradingPnl, baseCurrency, { signed: true })}).`
        : '';
    cards.push({
      id: 'time-leak-day',
      category: 'LEAK',
      title: `Time-Based Leak: ${worstDay.key}s`,
      summary: `${worstDay.key} trades (${worstDay.trades}) returned ${formatCurrency(worstDay.netPnl, baseCurrency, { signed: true })} at ${formatPercent(worstDay.winRate)} WR.${extra}`,
      metricBadge: formatCurrency(worstDay.netPnl, baseCurrency, { signed: true }),
      severity: 'negative',
    });
    stopDoingText = `Reduce size or avoid ${worstDay.key} entries (${formatCurrency(worstDay.netPnl, baseCurrency, { signed: true })} across ${worstDay.trades} trades).`;
  } else if (worstSession && worstSession.netPnl < 0) {
    cards.push({
      id: 'time-leak-session',
      category: 'LEAK',
      title: `Session Leak: ${worstSession.key}`,
      summary: `${worstSession.key} session (${worstSession.trades} trades) netted ${formatCurrency(worstSession.netPnl, baseCurrency, { signed: true })} at ${formatPercent(worstSession.winRate)} WR.`,
      metricBadge: formatCurrency(worstSession.netPnl, baseCurrency, { signed: true }),
      severity: 'negative',
    });
    stopDoingText = `Stop forcing entries during ${worstSession.key} (${formatCurrency(worstSession.netPnl, baseCurrency, { signed: true })}).`;
  }

  // Pick top 3 high-signal banner takeaways
  const priorityOrder: Record<InsightCategory, number> = {
    SAMPLE_WARNING: 1,
    DISCIPLINE: 2,
    EDGE: 3,
    LEAK: 4,
    RISK: 5,
  };
  const bannerTakeaways = cards
    .slice()
    .sort((a, b) => priorityOrder[a.category] - priorityOrder[b.category])
    .slice(0, 3);

  return {
    grade,
    cards,
    bannerTakeaways,
    nextWeekGamePlan: {
      doubleDown: doubleDownText,
      stopDoing: stopDoingText,
      enforceRule: enforceRuleText,
    },
    sampleCount: closed.length,
  };
}
