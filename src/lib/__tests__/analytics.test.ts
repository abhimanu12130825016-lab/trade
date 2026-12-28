import { describe, expect, it } from 'vitest';
import type { DailyRuleCheck, Rule, Trade, TradeRuleCheck } from '../../types';
import {
  calculatePlannedRR,
  classifyOutcome,
  computeAggregateStats,
  computePerRuleImpact,
  computeTradeMetrics,
  validateTradeSanity,
} from '../analytics';

function makeTrade(overrides: Partial<Trade>): Trade {
  return {
    id: overrides.id ?? 't1',
    userId: 'u1',
    instrument: 'XAUUSD',
    assetClass: 'METALS',
    direction: 'LONG',
    entryPrice: 2300,
    stopLoss: 2290,
    takeProfit: 2320,
    exitPrice: 2320,
    quantity: 1,
    contractMultiplier: 100,
    fees: 0,
    initialRiskUsd: null,
    netPnl: 2000,
    manualPnlOverride: null,
    status: 'CLOSED',
    outcome: 'WIN',
    openedAt: '2026-10-01T13:00:00Z',
    closedAt: '2026-10-01T15:00:00Z',
    session: 'New York',
    setupTag: 'Breakout',
    emotion: 'Calm',
    confidence: 4,
    screenshotUrl: null,
    notesEntry: '',
    notesReview: '',
    createdAt: '2026-10-01T13:00:00Z',
    updatedAt: '2026-10-01T15:00:00Z',
    ...overrides,
  };
}

describe('Trade core math', () => {
  it('computes LONG trade PnL, Planned RR, Realized R, and outcome accurately', () => {
    const res = computeTradeMetrics({
      direction: 'LONG',
      entryPrice: 2300,
      stopLoss: 2290,
      takeProfit: 2325,
      exitPrice: 2320,
      quantity: 0.5,
      contractMultiplier: 100,
      fees: 10,
      initialRiskUsdOverride: null,
      manualPnlOverride: null,
      beToleranceUsd: 2,
    });
    expect(res.riskDistance).toBe(10);
    expect(res.rewardDistance).toBe(25);
    expect(res.plannedRR).toBeCloseTo(2.5);
    expect(res.grossDelta).toBe(20);
    expect(res.computedPnl).toBe(990);
    expect(res.netPnl).toBe(990);
    expect(res.initialRiskUsd).toBe(500);
    expect(res.realizedR).toBeCloseTo(1.98);
    expect(res.outcome).toBe('WIN');
  });

  it('computes SHORT trade reversal math accurately', () => {
    const res = computeTradeMetrics({
      direction: 'SHORT',
      entryPrice: 1.1,
      stopLoss: 1.105,
      takeProfit: 1.09,
      exitPrice: 1.0925,
      quantity: 1,
      contractMultiplier: 100000,
      fees: 7,
      initialRiskUsdOverride: null,
      manualPnlOverride: null,
      beToleranceUsd: 2,
    });
    expect(res.plannedRR).toBeCloseTo(2);
    expect(res.computedPnl).toBeCloseTo(743);
    expect(res.realizedR).toBeCloseTo(1.486, 2);
    expect(res.outcome).toBe('WIN');
  });

  it('calculates weighted average exit, aggregate PnL, and realized R across partial exits', () => {
    const res = computeTradeMetrics({
      direction: 'LONG',
      entryPrice: 100,
      stopLoss: 90,
      takeProfit: 120,
      exitPrice: null,
      exitLegs: [
        { quantity: 1, price: 110 },
        { quantity: 2, price: 105 },
      ],
      quantity: 3,
      contractMultiplier: 2,
      fees: 3,
      initialRiskUsdOverride: null,
      manualPnlOverride: null,
      beToleranceUsd: 2,
    });

    expect(res.averageExitPrice).toBeCloseTo(106.6667, 3);
    expect(res.grossDelta).toBeCloseTo(6.6667, 3);
    expect(res.computedPnl).toBe(37);
    expect(res.netPnl).toBe(37);
    expect(res.initialRiskUsd).toBe(60);
    expect(res.realizedR).toBeCloseTo(37 / 60);
  });

  it('guards against divide-by-zero when SL === Entry', () => {
    expect(calculatePlannedRR(100, 100, 120)).toBeNull();
    const res = computeTradeMetrics({
      direction: 'LONG',
      entryPrice: 100,
      stopLoss: 100,
      takeProfit: 120,
      exitPrice: 110,
      quantity: 2,
      contractMultiplier: 1,
      fees: 0,
      initialRiskUsdOverride: null,
      manualPnlOverride: null,
      beToleranceUsd: 2,
    });
    expect(res.plannedRR).toBeNull();
    expect(res.realizedR).toBeNull();
    expect(res.netPnl).toBe(20);
  });

  it('respects manual PnL and initialRiskUsd overrides', () => {
    const res = computeTradeMetrics({
      direction: 'LONG',
      entryPrice: 100,
      stopLoss: 98,
      takeProfit: 106,
      exitPrice: 102,
      quantity: 1,
      contractMultiplier: 1,
      fees: 0,
      initialRiskUsdOverride: 50,
      manualPnlOverride: 150,
      beToleranceUsd: 2,
    });
    expect(res.initialRiskUsd).toBe(50);
    expect(res.netPnl).toBe(150);
    expect(res.realizedR).toBe(3);
  });

  it('classifies breakeven within tolerance threshold', () => {
    expect(classifyOutcome(1.5, 2)).toBe('BE');
    expect(classifyOutcome(-2, 2)).toBe('BE');
    expect(classifyOutcome(2.01, 2)).toBe('WIN');
    expect(classifyOutcome(-2.01, 2)).toBe('LOSS');
  });

  it('emits sanity warnings for SL wrong side, missing TP, and high risk', () => {
    const warnings = validateTradeSanity({
      direction: 'LONG',
      entryPrice: 100,
      stopLoss: 105,
      takeProfit: null,
      initialRiskUsd: 500,
      accountBalance: 10000,
      defaultRiskPct: 1,
    });
    const codes = warnings.map((w) => w.code);
    expect(codes).toContain('SL_WRONG_SIDE');
    expect(codes).toContain('TP_MISSING');
    expect(codes).toContain('HIGH_RISK');
  });
});

describe('Aggregate stats & edge cases', () => {
  it('handles zero losses with infinite profit factor', () => {
    const trades = [
      makeTrade({ id: 't1', netPnl: 300 }),
      makeTrade({ id: 't2', netPnl: 200, closedAt: '2026-10-02T15:00:00Z' }),
    ];
    const stats = computeAggregateStats({
      trades,
      tradeRuleChecks: [],
      dailyRuleChecks: [],
      rules: [],
      startingBalance: 10000,
      beToleranceUsd: 2,
      includeBeInWinrate: false,
    });
    expect(stats.profitFactorInfinite).toBe(true);
    expect(stats.profitFactor).toBeNull();
    expect(stats.winRate).toBe(100);
    expect(stats.lossRate).toBe(0);
    expect(stats.maxDrawdown.maxDrawdownUsd).toBe(0);
  });

  it('switches win rate denominator when includeBeInWinrate is toggled', () => {
    const trades = [
      makeTrade({ id: 'w1', netPnl: 200 }),
      makeTrade({ id: 'l1', netPnl: -100, closedAt: '2026-10-02T12:00:00Z' }),
      makeTrade({ id: 'be1', netPnl: 1, closedAt: '2026-10-03T12:00:00Z' }),
    ];
    const excludeBe = computeAggregateStats({
      trades,
      tradeRuleChecks: [],
      dailyRuleChecks: [],
      rules: [],
      startingBalance: 10000,
      beToleranceUsd: 2,
      includeBeInWinrate: false,
    });
    const includeBe = computeAggregateStats({
      trades,
      tradeRuleChecks: [],
      dailyRuleChecks: [],
      rules: [],
      startingBalance: 10000,
      beToleranceUsd: 2,
      includeBeInWinrate: true,
    });
    expect(excludeBe.winRate).toBeCloseTo(50);
    expect(includeBe.winRate).toBeCloseTo(33.33, 1);
    expect(includeBe.breakevenRate).toBeCloseTo(33.33, 1);
    expect(excludeBe.profitFactor).toBeCloseTo(2);
    expect(excludeBe.expectancyUsd).toBeCloseTo(33.33, 1);
  });

  it('computes max drawdown, streaks, and rule adherence excluding SKIPPED', () => {
    const rule: Rule = {
      id: 'r1',
      userId: 'u1',
      title: 'Wait for candle close',
      category: 'ENTRY',
      description: null,
      isActive: true,
      sortOrder: 0,
      createdAt: '2026-10-01T00:00:00Z',
    };
    const trades = [
      makeTrade({ id: 't1', netPnl: 500, closedAt: '2026-10-01T12:00:00Z' }),
      makeTrade({ id: 't2', netPnl: -300, closedAt: '2026-10-02T12:00:00Z' }),
      makeTrade({ id: 't3', netPnl: -200, closedAt: '2026-10-03T12:00:00Z' }),
      makeTrade({ id: 't4', netPnl: 400, closedAt: '2026-10-04T12:00:00Z' }),
    ];
    const checks: TradeRuleCheck[] = [
      { id: 'c1', userId: 'u1', tradeId: 't1', ruleId: 'r1', status: 'FOLLOWED' },
      { id: 'c2', userId: 'u1', tradeId: 't2', ruleId: 'r1', status: 'BROKEN' },
      { id: 'c3', userId: 'u1', tradeId: 't3', ruleId: 'r1', status: 'SKIPPED' },
      { id: 'c4', userId: 'u1', tradeId: 't4', ruleId: 'r1', status: 'FOLLOWED' },
    ];
    const dailyChecks: DailyRuleCheck[] = [
      { id: 'd1', userId: 'u1', checkDate: '2026-10-04', ruleId: 'r1', completed: true, note: null },
      { id: 'd2', userId: 'u1', checkDate: '2026-10-03', ruleId: 'r1', completed: true, note: null },
    ];

    const stats = computeAggregateStats({
      trades,
      tradeRuleChecks: checks,
      dailyRuleChecks: dailyChecks,
      rules: [rule],
      startingBalance: 10000,
      beToleranceUsd: 2,
      includeBeInWinrate: false,
      referenceDate: new Date('2026-10-04T18:00:00Z'),
    });

    expect(stats.maxDrawdown.maxDrawdownUsd).toBe(500);
    expect(stats.maxDrawdown.maxDrawdownPct).toBeCloseTo((500 / 10500) * 100, 2);
    expect(stats.streaks.longestLossStreak).toBe(2);
    expect(stats.streaks.currentWinStreak).toBe(1);
    expect(stats.streaks.dailyRuleStreak).toBe(2);
    // 2 followed / (2 followed + 1 broken) = 66.67% (SKIPPED excluded)
    expect(stats.ruleAdherencePct).toBeCloseTo(66.67, 1);

    const impact = computePerRuleImpact({
      rules: [rule],
      trades,
      tradeRuleChecks: checks,
      beToleranceUsd: 2,
      includeBeInWinrate: false,
    });
    expect(impact[0].followedCount).toBe(2);
    expect(impact[0].brokenCount).toBe(1);
    expect(impact[0].netPnlFollowed).toBe(900);
    expect(impact[0].netPnlBroken).toBe(-300);
    expect(impact[0].estimatedCostOfBreaking).toBe(750);
  });
});
