import { describe, expect, it } from 'vitest';
import type { Rule, Trade, TradeRuleCheck } from '../../types';
import { generateInsightsReport } from '../insightsEngine';

function makeTrade(id: string, overrides: Partial<Trade>): Trade {
  return {
    id,
    userId: 'u1',
    instrument: 'XAUUSD',
    assetClass: 'METALS',
    direction: 'LONG',
    entryPrice: 2300,
    stopLoss: 2290,
    takeProfit: 2330,
    exitPrice: 2310,
    quantity: 1,
    contractMultiplier: 100,
    fees: 0,
    initialRiskUsd: 1000,
    netPnl: 1000,
    manualPnlOverride: null,
    status: 'CLOSED',
    outcome: 'WIN',
    openedAt: '2026-10-05T14:00:00Z',
    closedAt: '2026-10-05T16:00:00Z',
    session: 'New York',
    setupTag: 'OB Retest',
    emotion: 'Calm',
    confidence: 4,
    screenshotUrl: null,
    notesEntry: '',
    notesReview: '',
    createdAt: '2026-10-05T14:00:00Z',
    updatedAt: '2026-10-05T16:00:00Z',
    ...overrides,
  };
}

describe('insightsEngine', () => {
  it('emits SAMPLE_WARNING when closed trades < 15', () => {
    const report = generateInsightsReport({
      trades: [makeTrade('1', { netPnl: 200 }), makeTrade('2', { netPnl: -100 })],
      rules: [],
      tradeRuleChecks: [],
      dailyRuleChecks: [],
      startingBalance: 10000,
      baseCurrency: 'USD',
      beToleranceUsd: 2,
      includeBeInWinrate: false,
    });
    expect(report.cards.some((c) => c.category === 'SAMPLE_WARNING')).toBe(true);
  });

  it('flags cutting winners early, oversized losses, rule leaks, and emotional cost', () => {
    const rule: Rule = {
      id: 'r1',
      userId: 'u1',
      title: 'No chasing candles',
      category: 'ENTRY',
      description: null,
      isActive: true,
      sortOrder: 0,
      createdAt: '2026-10-01T00:00:00Z',
    };
    const trades = [
      // Wins planned for 3R (2330 vs 2290), exited early at 1R (+1000 / 1000)
      makeTrade('1', { netPnl: 1000, initialRiskUsd: 1000, emotion: 'Calm' }),
      makeTrade('2', { netPnl: 900, initialRiskUsd: 1000, emotion: 'Confident' }),
      makeTrade('3', { netPnl: 800, initialRiskUsd: 1000, emotion: 'Disciplined' }),
      // Oversized loss (-1.5R) with FOMO & broken rule
      makeTrade('4', {
        netPnl: -1500,
        initialRiskUsd: 1000,
        emotion: 'FOMO',
        closedAt: '2026-10-09T18:00:00Z', // Friday
      }),
      makeTrade('5', {
        netPnl: -1400,
        initialRiskUsd: 1000,
        emotion: 'Revenge',
        closedAt: '2026-10-09T19:00:00Z',
      }),
    ];
    const checks: TradeRuleCheck[] = [
      { id: 'c1', userId: 'u1', tradeId: '1', ruleId: 'r1', status: 'FOLLOWED' },
      { id: 'c2', userId: 'u1', tradeId: '2', ruleId: 'r1', status: 'FOLLOWED' },
      { id: 'c3', userId: 'u1', tradeId: '4', ruleId: 'r1', status: 'BROKEN' },
      { id: 'c4', userId: 'u1', tradeId: '5', ruleId: 'r1', status: 'BROKEN' },
    ];

    const report = generateInsightsReport({
      trades,
      rules: [rule],
      tradeRuleChecks: checks,
      dailyRuleChecks: [],
      startingBalance: 10000,
      baseCurrency: 'USD',
      beToleranceUsd: 2,
      includeBeInWinrate: false,
    });

    const ids = report.cards.map((c) => c.id);
    expect(ids).toContain('cutting-winners-early');
    expect(ids).toContain('oversized-losses');
    expect(ids).toContain('biggest-rule-leak');
    expect(ids).toContain('emotional-cost');
    expect(ids).toContain('best-edge-combo');
    expect(report.nextWeekGamePlan.enforceRule).toContain('No chasing candles');
  });

  it('handles empty trades cleanly without fabricating fake stats', () => {
    const report = generateInsightsReport({
      trades: [],
      rules: [],
      tradeRuleChecks: [],
      dailyRuleChecks: [],
      startingBalance: 10000,
      baseCurrency: 'USD',
      beToleranceUsd: 2,
      includeBeInWinrate: false,
    });
    expect(report.grade.grade).toBe('N/A');
    expect(report.cards).toHaveLength(0);
    expect(report.sampleCount).toBe(0);
  });
});
