import { format, subDays } from 'date-fns';
import type {
  AssetClass,
  DailyRuleCheck,
  EmotionTag,
  Profile,
  Rule,
  RuleCheckStatus,
  Trade,
  TradeDirection,
  TradeRuleCheck,
  TradingSession,
} from '../types';
import { computeTradeMetrics } from './analytics';
import type { WorkspaceSnapshot } from './repository';

const DEMO_USER_ID = 'demo-trader-0000-0000-000000000001';

// Deterministic PRNG so Demo Mode always looks crisp and repeatable
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDemoSnapshot(referenceDate: Date = new Date()): WorkspaceSnapshot {
  const rng = mulberry32(20261228);

  const profile: Profile = {
    id: DEMO_USER_ID,
    displayName: 'Alex Mercer (Demo)',
    startingBalance: 25000,
    baseCurrency: 'USD',
    defaultRiskPct: 1,
    beToleranceUsd: 15,
    includeBeInWinrate: false,
    timezone: 'UTC',
    createdAt: subDays(referenceDate, 125).toISOString(),
  };

  const rules: Rule[] = [
    {
      id: 'rule-1',
      userId: DEMO_USER_ID,
      title: 'Check HTF Bias & Key Liquidity Levels',
      category: 'PRE_MARKET',
      description: 'Mark D1/H4 highs, lows, and session opens before placing any limit or market order.',
      isActive: true,
      sortOrder: 0,
      createdAt: profile.createdAt,
    },
    {
      id: 'rule-2',
      userId: DEMO_USER_ID,
      title: 'Wait for M15/M5 Confirmation Close',
      category: 'ENTRY',
      description: 'Never anticipate a breakout or front-run a level mid-candle.',
      isActive: true,
      sortOrder: 1,
      createdAt: profile.createdAt,
    },
    {
      id: 'rule-3',
      userId: DEMO_USER_ID,
      title: 'Risk Strictly ≤ 1% Per Trade',
      category: 'RISK',
      description: 'Verify lot size and dollar risk before hitting execute.',
      isActive: true,
      sortOrder: 2,
      createdAt: profile.createdAt,
    },
    {
      id: 'rule-4',
      userId: DEMO_USER_ID,
      title: 'Never Widen Stop Loss',
      category: 'RISK',
      description: 'Invalidate the idea cleanly at the predefined SL — no averaging down.',
      isActive: true,
      sortOrder: 3,
      createdAt: profile.createdAt,
    },
    {
      id: 'rule-5',
      userId: DEMO_USER_ID,
      title: 'No Revenge / FOMO Re-Entry',
      category: 'EXIT_PSYCHOLOGY',
      description: 'Wait at least 30 minutes after a stop-out before scanning again.',
      isActive: true,
      sortOrder: 4,
      createdAt: profile.createdAt,
    },
    {
      id: 'rule-6',
      userId: DEMO_USER_ID,
      title: 'Let Winners Reach ≥ 1.8R Target',
      category: 'EXIT_PSYCHOLOGY',
      description: 'Avoid manual early closes purely out of anxiety when structure holds.',
      isActive: true,
      sortOrder: 5,
      createdAt: profile.createdAt,
    },
  ];

  interface Template {
    instrument: string;
    assetClass: AssetClass;
    basePrice: number;
    stopDist: number;
    multiplier: number;
    qty: number;
    fees: number;
    sessions: TradingSession[];
    setups: string[];
  }

  const templates: Template[] = [
    {
      instrument: 'XAUUSD',
      assetClass: 'METALS',
      basePrice: 2645,
      stopDist: 8,
      multiplier: 100,
      qty: 0.3, // ~$240 risk (~1%)
      fees: 4,
      sessions: ['London', 'New York'],
      setups: ['Liquidity Sweep', 'OB Retest', 'NY Open Break'],
    },
    {
      instrument: 'BTCUSD',
      assetClass: 'CRYPTO',
      basePrice: 91500,
      stopDist: 900,
      multiplier: 1,
      qty: 0.28, // ~$252 risk
      fees: 14,
      sessions: ['New York', 'Asian', 'Off-Session'],
      setups: ['Range Breakout', 'VWAP Bounce', 'Funding Squeeze'],
    },
    {
      instrument: 'EURUSD',
      assetClass: 'FOREX',
      basePrice: 1.0845,
      stopDist: 0.0022,
      multiplier: 100000,
      qty: 1.1, // ~$242 risk
      fees: 7,
      sessions: ['London', 'New York'],
      setups: ['London Judas', 'FVG Fill', 'HTF Continuation'],
    },
    {
      instrument: 'NAS100',
      assetClass: 'INDICES',
      basePrice: 21150,
      stopDist: 45,
      multiplier: 1,
      qty: 5.5, // ~$247.5 risk
      fees: 5,
      sessions: ['New York'],
      setups: ['NY Open Break', 'IB Breakout', 'Mean Reversion'],
    },
  ];

  const trades: Trade[] = [];
  const tradeRuleChecks: TradeRuleCheck[] = [];
  const TOTAL_TRADES = 45;

  // Spread 45 trades realistically across ~115 days (4 months)
  for (let i = 0; i < TOTAL_TRADES; i += 1) {
    const daysAgo = Math.round(115 - (i / (TOTAL_TRADES - 1)) * 114);
    const openDate = subDays(referenceDate, daysAgo);
    const dayOfWeek = openDate.getDay(); // 0 Sun, 5 Fri
    const hourOffset = 7 + Math.floor(rng() * 11);
    openDate.setUTCHours(hourOffset, Math.floor(rng() * 55), 0, 0);

    const tpl =
      rng() < 0.35
        ? templates[0]
        : rng() < 0.62
          ? templates[1]
          : rng() < 0.82
            ? templates[2]
            : templates[3];

    const direction: TradeDirection = rng() < 0.56 ? 'LONG' : 'SHORT';
    const session = tpl.sessions[Math.floor(rng() * tpl.sessions.length)];
    const setupTag = tpl.setups[Math.floor(rng() * tpl.setups.length)];

    // Inject realistic behavioral edge & leaks:
    // - XAUUSD New York & London LONGs have strong edge
    // - Fridays & Off-Session have higher tilt probability
    const isFriday = dayOfWeek === 5;
    const isTilt = (isFriday && rng() < 0.55) || (session === 'Off-Session' && rng() < 0.7) || rng() < 0.14;
    const emotion: EmotionTag = isTilt
      ? (['FOMO', 'Revenge', 'Greedy', 'Anxious'][Math.floor(rng() * 4)] as EmotionTag)
      : (['Calm', 'Confident', 'Disciplined'][Math.floor(rng() * 3)] as EmotionTag);

    const drift = (rng() - 0.48) * tpl.basePrice * 0.03;
    const decimals = tpl.assetClass === 'FOREX' ? 5 : tpl.assetClass === 'METALS' ? 2 : 1;
    const round = (n: number) => Number(n.toFixed(decimals));

    const entryPrice = round(tpl.basePrice + drift);
    const stopLoss = round(
      direction === 'LONG' ? entryPrice - tpl.stopDist : entryPrice + tpl.stopDist,
    );
    const plannedRMult = 2.1 + rng() * 0.9; // 2.1R - 3.0R targets
    const takeProfit = round(
      direction === 'LONG'
        ? entryPrice + tpl.stopDist * plannedRMult
        : entryPrice - tpl.stopDist * plannedRMult,
    );

    const winProb = isTilt ? 0.24 : tpl.instrument === 'XAUUSD' && direction === 'LONG' ? 0.68 : 0.56;
    const roll = rng();
    let realizedRMult: number;
    if (roll < 0.09) {
      // Breakeven trade
      realizedRMult = (rng() - 0.5) * 0.04;
    } else if (roll < winProb) {
      // Win: sometimes reaches target, sometimes cut slightly early
      realizedRMult = rng() < 0.6 ? 1.7 + rng() * (plannedRMult - 1.5) : 0.9 + rng() * 0.7;
    } else {
      // Loss: occasionally slips beyond -1R when tilt
      realizedRMult = isTilt && rng() < 0.5 ? -(1.18 + rng() * 0.35) : -(0.95 + rng() * 0.12);
    }

    const exitPrice = round(
      direction === 'LONG'
        ? entryPrice + tpl.stopDist * realizedRMult
        : entryPrice - tpl.stopDist * realizedRMult,
    );

    const holdMinutes = 35 + Math.floor(rng() * 340);
    const closeDate = new Date(openDate.getTime() + holdMinutes * 60_000);

    const calc = computeTradeMetrics({
      direction,
      entryPrice,
      stopLoss,
      takeProfit,
      exitPrice,
      quantity: tpl.qty,
      contractMultiplier: tpl.multiplier,
      fees: tpl.fees,
      initialRiskUsdOverride: null,
      manualPnlOverride: null,
      beToleranceUsd: profile.beToleranceUsd,
    });

    const tradeId = `demo-trade-${String(i + 1).padStart(3, '0')}`;
    const isLatestOpen = false;

    trades.push({
      id: tradeId,
      userId: DEMO_USER_ID,
      instrument: tpl.instrument,
      assetClass: tpl.assetClass,
      direction,
      entryPrice,
      stopLoss,
      takeProfit,
      exitPrice: isLatestOpen ? null : exitPrice,
      quantity: tpl.qty,
      contractMultiplier: tpl.multiplier,
      fees: tpl.fees,
      initialRiskUsd: null,
      netPnl: Number((calc.netPnl ?? 0).toFixed(2)),
      manualPnlOverride: null,
      status: isLatestOpen ? 'OPEN' : 'CLOSED',
      outcome: calc.outcome,
      openedAt: openDate.toISOString(),
      closedAt: isLatestOpen ? null : closeDate.toISOString(),
      session,
      setupTag,
      emotion,
      confidence: isTilt ? Math.max(1, Math.min(3, Math.floor(rng() * 3) + 1)) : 3 + Math.floor(rng() * 3),
      screenshotUrl: null,
      notesEntry: isTilt
        ? `Entered hastily on ${setupTag} during ${session} without full confirmation.`
        : `Clean ${setupTag} aligned with H4 bias during ${session} session.`,
      notesReview:
        (calc.netPnl ?? 0) > 0
          ? 'Respected structure and managed partials calmly.'
          : isTilt
            ? 'Clear discipline leak — rushed entry outside plan.'
            : 'Good risk control; valid setup simply stopped out.',
      createdAt: openDate.toISOString(),
      updatedAt: closeDate.toISOString(),
    });

    // Attach per-trade rule checks
    rules.forEach((rule, rIdx) => {
      let status: RuleCheckStatus = 'FOLLOWED';
      if (isTilt) {
        if (rule.id === 'rule-2' || rule.id === 'rule-5') {
          status = rng() < 0.72 ? 'BROKEN' : 'FOLLOWED';
        } else if (rule.id === 'rule-4' && realizedRMult < -1.1) {
          status = 'BROKEN';
        } else if (rng() < 0.18) {
          status = 'BROKEN';
        }
      } else if (rule.id === 'rule-6' && realizedRMult > 0 && realizedRMult < 1.3) {
        status = 'BROKEN';
      } else if (rng() < 0.06) {
        status = 'SKIPPED';
      }

      tradeRuleChecks.push({
        id: `demo-trc-${i + 1}-${rIdx + 1}`,
        userId: DEMO_USER_ID,
        tradeId,
        ruleId: rule.id,
        status,
      });
    });
  }

  // Seed a 6-day active daily rule streak ending today
  const dailyRuleChecks: DailyRuleCheck[] = [];
  for (let d = 0; d < 14; d += 1) {
    const dateKey = format(subDays(referenceDate, d), 'yyyy-MM-dd');
    const allDone = d <= 5 || d === 7 || d === 8 || d === 10;
    rules.forEach((rule, rIdx) => {
      const completed = allDone ? true : rng() < 0.6;
      dailyRuleChecks.push({
        id: `demo-drc-${dateKey}-${rIdx + 1}`,
        userId: DEMO_USER_ID,
        checkDate: dateKey,
        ruleId: rule.id,
        completed,
        note: null,
      });
    });
  }

  return {
    profile,
    trades,
    rules,
    tradeRuleChecks,
    dailyRuleChecks,
  };
}
