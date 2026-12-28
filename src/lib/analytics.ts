import { format, parseISO, subDays } from 'date-fns';
import type {
  DailyRuleCheck,
  Rule,
  Trade,
  TradeDirection,
  TradeExit,
  TradeOutcome,
  TradeRuleCheck,
} from '../types';

// -----------------------------------------------------------------------------
// Per-Trade Core Math
// -----------------------------------------------------------------------------

export interface TradeCalculationInput {
  direction: TradeDirection;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number | null;
  exitPrice: number | null;
  exitLegs?: TradeExit[];
  quantity: number;
  contractMultiplier: number;
  fees: number;
  initialRiskUsdOverride: number | null;
  manualPnlOverride: number | null;
  beToleranceUsd: number;
}

export interface TradeCalculationResult {
  riskDistance: number;
  rewardDistance: number | null;
  plannedRR: number | null;
  grossDelta: number | null;
  averageExitPrice: number | null;
  computedPnl: number | null;
  netPnl: number | null;
  initialRiskUsd: number;
  realizedR: number | null;
  outcome: TradeOutcome | null;
}

export function calculateRiskDistance(entryPrice: number, stopLoss: number): number {
  return Math.abs(entryPrice - stopLoss);
}

export function calculateRewardDistance(
  entryPrice: number,
  takeProfit: number | null,
): number | null {
  if (takeProfit === null || !Number.isFinite(takeProfit)) return null;
  return Math.abs(takeProfit - entryPrice);
}

export function calculatePlannedRR(
  entryPrice: number,
  stopLoss: number,
  takeProfit: number | null,
): number | null {
  const riskDistance = calculateRiskDistance(entryPrice, stopLoss);
  const rewardDistance = calculateRewardDistance(entryPrice, takeProfit);
  if (riskDistance <= 0 || rewardDistance === null) return null;
  return rewardDistance / riskDistance;
}

export function calculateGrossDelta(
  direction: TradeDirection,
  entryPrice: number,
  exitPrice: number,
): number {
  return direction === 'LONG' ? exitPrice - entryPrice : entryPrice - exitPrice;
}

export function calculateAverageExitPrice(exitLegs: TradeExit[]): number | null {
  const validLegs = exitLegs.filter(
    (leg) =>
      Number.isFinite(leg.quantity) &&
      leg.quantity > 0 &&
      Number.isFinite(leg.price),
  );
  const totalQuantity = validLegs.reduce((sum, leg) => sum + leg.quantity, 0);
  if (totalQuantity <= 0) return null;
  return validLegs.reduce((sum, leg) => sum + leg.price * leg.quantity, 0) / totalQuantity;
}

export function calculateComputedPnl(
  direction: TradeDirection,
  entryPrice: number,
  exitPrice: number,
  quantity: number,
  contractMultiplier: number,
  fees: number,
): number {
  const grossDelta = calculateGrossDelta(direction, entryPrice, exitPrice);
  return grossDelta * quantity * contractMultiplier - fees;
}

export function calculateInitialRiskUsd(
  entryPrice: number,
  stopLoss: number,
  quantity: number,
  contractMultiplier: number,
  userOverrideRiskUsd: number | null,
): number {
  if (userOverrideRiskUsd !== null && Number.isFinite(userOverrideRiskUsd)) {
    return Math.max(0, userOverrideRiskUsd);
  }
  const riskDistance = calculateRiskDistance(entryPrice, stopLoss);
  return riskDistance * quantity * contractMultiplier;
}

export function calculateRealizedR(netPnl: number, initialRiskUsd: number): number | null {
  if (!Number.isFinite(initialRiskUsd) || initialRiskUsd <= 0) return null;
  return netPnl / initialRiskUsd;
}

export function classifyOutcome(netPnl: number, beToleranceUsd: number): TradeOutcome {
  if (Math.abs(netPnl) <= Math.max(0, beToleranceUsd)) return 'BE';
  return netPnl > 0 ? 'WIN' : 'LOSS';
}

export function computeTradeMetrics(input: TradeCalculationInput): TradeCalculationResult {
  const riskDistance = calculateRiskDistance(input.entryPrice, input.stopLoss);
  const rewardDistance = calculateRewardDistance(input.entryPrice, input.takeProfit);
  const plannedRR = calculatePlannedRR(input.entryPrice, input.stopLoss, input.takeProfit);
  const initialRiskUsd = calculateInitialRiskUsd(
    input.entryPrice,
    input.stopLoss,
    input.quantity,
    input.contractMultiplier,
    input.initialRiskUsdOverride,
  );

  const exitLegs = input.exitLegs?.filter(
    (leg) =>
      Number.isFinite(leg.quantity) &&
      leg.quantity > 0 &&
      Number.isFinite(leg.price),
  ) ?? [];
  const usesExitLegs = exitLegs.length > 0;
  const averageExitPrice = usesExitLegs
    ? calculateAverageExitPrice(exitLegs)
    : input.exitPrice !== null && Number.isFinite(input.exitPrice)
      ? input.exitPrice
      : null;
  const grossDelta =
    averageExitPrice !== null
      ? calculateGrossDelta(input.direction, input.entryPrice, averageExitPrice)
      : null;
  const computedPnl =
    averageExitPrice === null
      ? null
      : usesExitLegs
        ? exitLegs.reduce(
            (total, leg) =>
              total +
              calculateGrossDelta(input.direction, input.entryPrice, leg.price) *
                leg.quantity *
                input.contractMultiplier,
            -input.fees,
          )
        : calculateComputedPnl(
            input.direction,
            input.entryPrice,
            averageExitPrice,
            input.quantity,
            input.contractMultiplier,
            input.fees,
          );

  const netPnl =
    input.manualPnlOverride !== null && Number.isFinite(input.manualPnlOverride)
      ? input.manualPnlOverride
      : computedPnl;

  const realizedR = netPnl !== null ? calculateRealizedR(netPnl, initialRiskUsd) : null;
  const outcome = netPnl !== null ? classifyOutcome(netPnl, input.beToleranceUsd) : null;

  return {
    riskDistance,
    rewardDistance,
    plannedRR,
    grossDelta,
    averageExitPrice,
    computedPnl,
    netPnl,
    initialRiskUsd,
    realizedR,
    outcome,
  };
}

export interface TradeSanityWarning {
  code: 'SL_WRONG_SIDE' | 'SL_EQUALS_ENTRY' | 'TP_MISSING' | 'TP_WRONG_SIDE' | 'HIGH_RISK';
  message: string;
  severity: 'warn' | 'error';
}

export function validateTradeSanity(params: {
  direction: TradeDirection;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number | null;
  initialRiskUsd: number;
  accountBalance: number;
  defaultRiskPct: number;
}): TradeSanityWarning[] {
  const warnings: TradeSanityWarning[] = [];
  if (params.entryPrice > 0 && params.stopLoss > 0) {
    if (params.stopLoss === params.entryPrice) {
      warnings.push({
        code: 'SL_EQUALS_ENTRY',
        message: 'Stop Loss equals Entry — R-multiple cannot be divided by zero.',
        severity: 'error',
      });
    } else if (params.direction === 'LONG' && params.stopLoss > params.entryPrice) {
      warnings.push({
        code: 'SL_WRONG_SIDE',
        message: 'Stop Loss is above Entry on a LONG trade.',
        severity: 'error',
      });
    } else if (params.direction === 'SHORT' && params.stopLoss < params.entryPrice) {
      warnings.push({
        code: 'SL_WRONG_SIDE',
        message: 'Stop Loss is below Entry on a SHORT trade.',
        severity: 'error',
      });
    }
  }

  if (params.takeProfit === null || params.takeProfit <= 0) {
    warnings.push({
      code: 'TP_MISSING',
      message: 'Take Profit is missing — Planned R:R will not be tracked.',
      severity: 'warn',
    });
  } else if (params.entryPrice > 0) {
    if (params.direction === 'LONG' && params.takeProfit < params.entryPrice) {
      warnings.push({
        code: 'TP_WRONG_SIDE',
        message: 'Take Profit is below Entry on a LONG trade.',
        severity: 'error',
      });
    } else if (params.direction === 'SHORT' && params.takeProfit > params.entryPrice) {
      warnings.push({
        code: 'TP_WRONG_SIDE',
        message: 'Take Profit is above Entry on a SHORT trade.',
        severity: 'error',
      });
    }
  }

  if (params.accountBalance > 0 && params.defaultRiskPct > 0) {
    const riskPct = (params.initialRiskUsd / params.accountBalance) * 100;
    if (riskPct > params.defaultRiskPct * 2) {
      warnings.push({
        code: 'HIGH_RISK',
        message: `Risk (${riskPct.toFixed(2)}%) exceeds 2× your default risk (${params.defaultRiskPct}%).`,
        severity: 'warn',
      });
    }
  }

  return warnings;
}

// -----------------------------------------------------------------------------
// Portfolio & Aggregate Metrics
// -----------------------------------------------------------------------------

export interface DrawdownStats {
  maxDrawdownUsd: number;
  maxDrawdownPct: number;
  peakBalance: number;
  currentDrawdownUsd: number;
  currentDrawdownPct: number;
}

export interface StreakStats {
  currentWinStreak: number;
  longestWinStreak: number;
  currentLossStreak: number;
  longestLossStreak: number;
  dailyRuleStreak: number;
}

export interface EquityPoint {
  date: string; // YYYY-MM-DD
  timestamp: number;
  equity: number;
  drawdownUsd: number;
  drawdownPct: number;
  tradePnl: number;
  tradeId: string;
}

export interface AggregateStats {
  totalTrades: number;
  closedTrades: number;
  openTrades: number;
  wins: number;
  losses: number;
  breakevens: number;
  netPnl: number;
  netPnlPct: number;
  grossProfit: number;
  grossLoss: number;
  winRate: number;
  lossRate: number;
  breakevenRate: number;
  profitFactor: number | null;
  profitFactorInfinite: boolean;
  avgWin: number;
  avgLoss: number;
  expectancyUsd: number;
  expectancyR: number | null;
  avgPlannedRR: number | null;
  avgRealizedR: number | null;
  avgRealizedRWinning: number | null;
  avgRealizedRLosing: number | null;
  maxDrawdown: DrawdownStats;
  streaks: StreakStats;
  ruleAdherencePct: number | null;
  followedChecks: number;
  brokenChecks: number;
  skippedChecks: number;
  equityCurve: EquityPoint[];
}

export function getEffectiveOutcome(trade: Trade, beToleranceUsd: number): TradeOutcome | null {
  if (trade.status !== 'CLOSED') return null;
  return classifyOutcome(trade.netPnl, beToleranceUsd);
}

export function getTradeRealizedR(trade: Trade): number | null {
  const initialRiskUsd = calculateInitialRiskUsd(
    trade.entryPrice,
    trade.stopLoss,
    trade.quantity,
    trade.contractMultiplier,
    trade.initialRiskUsd,
  );
  return calculateRealizedR(trade.netPnl, initialRiskUsd);
}

export function getTradePlannedRR(trade: Trade): number | null {
  return calculatePlannedRR(trade.entryPrice, trade.stopLoss, trade.takeProfit);
}

export function sortClosedChronologically(trades: Trade[]): Trade[] {
  return [...trades]
    .filter((t) => t.status === 'CLOSED')
    .sort((a, b) => {
      const ta = new Date(a.closedAt ?? a.openedAt).getTime();
      const tb = new Date(b.closedAt ?? b.openedAt).getTime();
      return ta - tb;
    });
}

export function computeDailyRuleStreak(
  dailyChecks: DailyRuleCheck[],
  activeRules: Rule[],
  referenceDate: Date = new Date(),
): number {
  const activeRuleIds = new Set(activeRules.filter((r) => r.isActive).map((r) => r.id));
  if (activeRuleIds.size === 0) return 0;

  const byDate = new Map<string, Set<string>>();
  for (const check of dailyChecks) {
    if (!check.completed || !activeRuleIds.has(check.ruleId)) continue;
    const set = byDate.get(check.checkDate) ?? new Set<string>();
    set.add(check.ruleId);
    byDate.set(check.checkDate, set);
  }

  let streak = 0;
  // Allow starting from today or yesterday (if today isn't finished yet)
  const todayKey = format(referenceDate, 'yyyy-MM-dd');
  const todayDone = (byDate.get(todayKey)?.size ?? 0) >= activeRuleIds.size;
  let cursor = todayDone ? referenceDate : subDays(referenceDate, 1);

  for (let i = 0; i < 365; i += 1) {
    const key = format(cursor, 'yyyy-MM-dd');
    const doneCount = byDate.get(key)?.size ?? 0;
    if (doneCount >= activeRuleIds.size) {
      streak += 1;
      cursor = subDays(cursor, 1);
    } else {
      break;
    }
  }

  return streak;
}

export function computeAggregateStats(params: {
  trades: Trade[];
  tradeRuleChecks: TradeRuleCheck[];
  dailyRuleChecks: DailyRuleCheck[];
  rules: Rule[];
  startingBalance: number;
  beToleranceUsd: number;
  includeBeInWinrate: boolean;
  referenceDate?: Date;
}): AggregateStats {
  const {
    trades,
    tradeRuleChecks,
    dailyRuleChecks,
    rules,
    startingBalance,
    beToleranceUsd,
    includeBeInWinrate,
    referenceDate,
  } = params;

  const closed = sortClosedChronologically(trades);
  const openTrades = trades.filter((t) => t.status === 'OPEN').length;

  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let netPnl = 0;

  let currentWinStreak = 0;
  let longestWinStreak = 0;
  let currentLossStreak = 0;
  let longestLossStreak = 0;

  let runningEquity = startingBalance;
  let peakBalance = startingBalance;
  let maxDrawdownUsd = 0;
  let maxDrawdownPct = 0;

  const equityCurve: EquityPoint[] = [];
  const winPnls: number[] = [];
  const lossPnls: number[] = [];
  const plannedRRs: number[] = [];
  const realizedRs: number[] = [];
  const winningRealizedRs: number[] = [];
  const losingRealizedRs: number[] = [];

  for (const t of closed) {
    const outcome = classifyOutcome(t.netPnl, beToleranceUsd);
    netPnl += t.netPnl;

    if (outcome === 'WIN') {
      wins += 1;
      grossProfit += t.netPnl;
      winPnls.push(t.netPnl);
      currentWinStreak += 1;
      currentLossStreak = 0;
      if (currentWinStreak > longestWinStreak) longestWinStreak = currentWinStreak;
    } else if (outcome === 'LOSS') {
      losses += 1;
      grossLoss += t.netPnl;
      lossPnls.push(t.netPnl);
      currentLossStreak += 1;
      currentWinStreak = 0;
      if (currentLossStreak > longestLossStreak) longestLossStreak = currentLossStreak;
    } else {
      breakevens += 1;
    }

    const prr = getTradePlannedRR(t);
    if (prr !== null && Number.isFinite(prr)) plannedRRs.push(prr);

    const rr = getTradeRealizedR(t);
    if (rr !== null && Number.isFinite(rr)) {
      realizedRs.push(rr);
      if (outcome === 'WIN') winningRealizedRs.push(rr);
      if (outcome === 'LOSS') losingRealizedRs.push(rr);
    }

    runningEquity += t.netPnl;
    if (runningEquity > peakBalance) {
      peakBalance = runningEquity;
    }
    const ddUsd = Math.max(0, peakBalance - runningEquity);
    const ddPct = peakBalance > 0 ? (ddUsd / peakBalance) * 100 : 0;
    if (ddUsd > maxDrawdownUsd) maxDrawdownUsd = ddUsd;
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;

    const dt = parseISO(t.closedAt ?? t.openedAt);
    equityCurve.push({
      date: format(dt, 'yyyy-MM-dd'),
      timestamp: dt.getTime(),
      equity: runningEquity,
      drawdownUsd: ddUsd,
      drawdownPct: ddPct,
      tradePnl: t.netPnl,
      tradeId: t.id,
    });
  }

  const totalClosed = closed.length;
  const winRateDenom = includeBeInWinrate ? wins + losses + breakevens : wins + losses;
  const winRate = winRateDenom > 0 ? (wins / winRateDenom) * 100 : 0;
  const lossRate = winRateDenom > 0 ? (losses / winRateDenom) * 100 : 0;
  const breakevenRate = totalClosed > 0 ? (breakevens / totalClosed) * 100 : 0;

  const absGrossLoss = Math.abs(grossLoss);
  const profitFactorInfinite = grossProfit > 0 && absGrossLoss === 0;
  const profitFactor =
    absGrossLoss > 0 ? grossProfit / absGrossLoss : profitFactorInfinite ? null : null;

  const avgWin = winPnls.length > 0 ? winPnls.reduce((s, v) => s + v, 0) / winPnls.length : 0;
  const avgLoss = lossPnls.length > 0 ? lossPnls.reduce((s, v) => s + v, 0) / lossPnls.length : 0;

  const winProb = totalClosed > 0 ? wins / totalClosed : 0;
  const lossProb = totalClosed > 0 ? losses / totalClosed : 0;
  const expectancyUsd = winProb * avgWin - lossProb * Math.abs(avgLoss);

  const avg = (arr: number[]): number | null =>
    arr.length > 0 ? arr.reduce((s, v) => s + v, 0) / arr.length : null;

  // Rule adherence scoped strictly to trades in current filtered set
  const tradeIds = new Set(trades.map((t) => t.id));
  let followedChecks = 0;
  let brokenChecks = 0;
  let skippedChecks = 0;
  for (const check of tradeRuleChecks) {
    if (!tradeIds.has(check.tradeId)) continue;
    if (check.status === 'FOLLOWED') followedChecks += 1;
    else if (check.status === 'BROKEN') brokenChecks += 1;
    else skippedChecks += 1;
  }
  const denomChecks = followedChecks + brokenChecks;
  const ruleAdherencePct = denomChecks > 0 ? (followedChecks / denomChecks) * 100 : null;

  const currentDrawdownUsd = Math.max(0, peakBalance - runningEquity);
  const currentDrawdownPct = peakBalance > 0 ? (currentDrawdownUsd / peakBalance) * 100 : 0;

  return {
    totalTrades: trades.length,
    closedTrades: totalClosed,
    openTrades,
    wins,
    losses,
    breakevens,
    netPnl,
    netPnlPct: startingBalance > 0 ? (netPnl / startingBalance) * 100 : 0,
    grossProfit,
    grossLoss,
    winRate,
    lossRate,
    breakevenRate,
    profitFactor,
    profitFactorInfinite,
    avgWin,
    avgLoss,
    expectancyUsd,
    expectancyR: avg(realizedRs),
    avgPlannedRR: avg(plannedRRs),
    avgRealizedR: avg(realizedRs),
    avgRealizedRWinning: avg(winningRealizedRs),
    avgRealizedRLosing: avg(losingRealizedRs),
    maxDrawdown: {
      maxDrawdownUsd,
      maxDrawdownPct,
      peakBalance,
      currentDrawdownUsd,
      currentDrawdownPct,
    },
    streaks: {
      currentWinStreak,
      longestWinStreak,
      currentLossStreak,
      longestLossStreak,
      dailyRuleStreak: computeDailyRuleStreak(dailyRuleChecks, rules, referenceDate),
    },
    ruleAdherencePct,
    followedChecks,
    brokenChecks,
    skippedChecks,
    equityCurve,
  };
}

// -----------------------------------------------------------------------------
// Per-Rule Impact Matrix
// -----------------------------------------------------------------------------

export interface RuleImpactRow {
  ruleId: string;
  title: string;
  category: Rule['category'];
  isActive: boolean;
  followedCount: number;
  brokenCount: number;
  skippedCount: number;
  adherencePct: number | null;
  winRateFollowed: number | null;
  winRateBroken: number | null;
  netPnlFollowed: number;
  netPnlBroken: number;
  avgPnlFollowed: number;
  avgPnlBroken: number;
  /** (avgPnlFollowed - avgPnlBroken) * brokenCount — explicitly an estimate */
  estimatedCostOfBreaking: number;
}

export function computePerRuleImpact(params: {
  rules: Rule[];
  trades: Trade[];
  tradeRuleChecks: TradeRuleCheck[];
  beToleranceUsd: number;
  includeBeInWinrate: boolean;
}): RuleImpactRow[] {
  const { rules, trades, tradeRuleChecks, beToleranceUsd, includeBeInWinrate } = params;
  const closedById = new Map<string, Trade>();
  for (const t of trades) {
    if (t.status === 'CLOSED') closedById.set(t.id, t);
  }

  const calcWinRate = (list: Trade[]): number | null => {
    if (list.length === 0) return null;
    let w = 0;
    let l = 0;
    let be = 0;
    for (const t of list) {
      const out = classifyOutcome(t.netPnl, beToleranceUsd);
      if (out === 'WIN') w += 1;
      else if (out === 'LOSS') l += 1;
      else be += 1;
    }
    const denom = includeBeInWinrate ? w + l + be : w + l;
    return denom > 0 ? (w / denom) * 100 : null;
  };

  return rules
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((rule) => {
      const followedTrades: Trade[] = [];
      const brokenTrades: Trade[] = [];
      let skippedCount = 0;

      for (const check of tradeRuleChecks) {
        if (check.ruleId !== rule.id) continue;
        const trade = closedById.get(check.tradeId);
        if (!trade) continue;
        if (check.status === 'FOLLOWED') followedTrades.push(trade);
        else if (check.status === 'BROKEN') brokenTrades.push(trade);
        else skippedCount += 1;
      }

      const followedCount = followedTrades.length;
      const brokenCount = brokenTrades.length;
      const adherenceDenom = followedCount + brokenCount;
      const adherencePct = adherenceDenom > 0 ? (followedCount / adherenceDenom) * 100 : null;

      const netPnlFollowed = followedTrades.reduce((s, t) => s + t.netPnl, 0);
      const netPnlBroken = brokenTrades.reduce((s, t) => s + t.netPnl, 0);
      const avgPnlFollowed = followedCount > 0 ? netPnlFollowed / followedCount : 0;
      const avgPnlBroken = brokenCount > 0 ? netPnlBroken / brokenCount : 0;

      const estimatedCostOfBreaking =
        followedCount > 0 && brokenCount > 0
          ? (avgPnlFollowed - avgPnlBroken) * brokenCount
          : brokenCount > 0 && netPnlBroken < 0
            ? Math.abs(netPnlBroken)
            : 0;

      return {
        ruleId: rule.id,
        title: rule.title,
        category: rule.category,
        isActive: rule.isActive,
        followedCount,
        brokenCount,
        skippedCount,
        adherencePct,
        winRateFollowed: calcWinRate(followedTrades),
        winRateBroken: calcWinRate(brokenTrades),
        netPnlFollowed,
        netPnlBroken,
        avgPnlFollowed,
        avgPnlBroken,
        estimatedCostOfBreaking,
      };
    });
}

// -----------------------------------------------------------------------------
// Grouped Breakdowns & Heatmaps
// -----------------------------------------------------------------------------

export interface BreakdownBucket {
  key: string;
  trades: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number;
  netPnl: number;
  avgR: number | null;
  profitFactor: number | null;
}

export function groupTradesBy(
  trades: Trade[],
  keyFn: (t: Trade) => string,
  beToleranceUsd: number,
  includeBeInWinrate: boolean,
): BreakdownBucket[] {
  const map = new Map<string, Trade[]>();
  for (const t of trades) {
    if (t.status !== 'CLOSED') continue;
    const k = keyFn(t) || 'Unspecified';
    const list = map.get(k) ?? [];
    list.push(t);
    map.set(k, list);
  }

  return Array.from(map.entries())
    .map(([key, list]) => {
      let wins = 0;
      let losses = 0;
      let breakevens = 0;
      let grossProfit = 0;
      let grossLoss = 0;
      let netPnl = 0;
      const rs: number[] = [];

      for (const t of list) {
        const out = classifyOutcome(t.netPnl, beToleranceUsd);
        netPnl += t.netPnl;
        if (out === 'WIN') {
          wins += 1;
          grossProfit += t.netPnl;
        } else if (out === 'LOSS') {
          losses += 1;
          grossLoss += t.netPnl;
        } else {
          breakevens += 1;
        }
        const r = getTradeRealizedR(t);
        if (r !== null) rs.push(r);
      }

      const denom = includeBeInWinrate ? wins + losses + breakevens : wins + losses;
      return {
        key,
        trades: list.length,
        wins,
        losses,
        breakevens,
        winRate: denom > 0 ? (wins / denom) * 100 : 0,
        netPnl,
        avgR: rs.length > 0 ? rs.reduce((s, v) => s + v, 0) / rs.length : null,
        profitFactor: Math.abs(grossLoss) > 0 ? grossProfit / Math.abs(grossLoss) : null,
      };
    })
    .sort((a, b) => b.netPnl - a.netPnl);
}

export interface DailyPnlCell {
  date: string; // YYYY-MM-DD
  netPnl: number;
  tradeCount: number;
  wins: number;
  losses: number;
  avgR: number | null;
  ruleFollowed: number;
  ruleBroken: number;
  dailyRuleCompleted: boolean;
}

export function buildDailyPnlMap(params: {
  trades: Trade[];
  tradeRuleChecks: TradeRuleCheck[];
  dailyRuleChecks: DailyRuleCheck[];
  rules: Rule[];
}): Map<string, DailyPnlCell> {
  const { trades, tradeRuleChecks, dailyRuleChecks, rules } = params;
  const map = new Map<string, DailyPnlCell>();
  const checksByTrade = new Map<string, TradeRuleCheck[]>();

  for (const c of tradeRuleChecks) {
    const arr = checksByTrade.get(c.tradeId) ?? [];
    arr.push(c);
    checksByTrade.set(c.tradeId, arr);
  }

  const rByDate = new Map<string, number[]>();

  for (const t of trades) {
    if (t.status !== 'CLOSED') continue;
    const dateKey = format(parseISO(t.closedAt ?? t.openedAt), 'yyyy-MM-dd');
    const existing = map.get(dateKey) ?? {
      date: dateKey,
      netPnl: 0,
      tradeCount: 0,
      wins: 0,
      losses: 0,
      avgR: null,
      ruleFollowed: 0,
      ruleBroken: 0,
      dailyRuleCompleted: false,
    };

    existing.netPnl += t.netPnl;
    existing.tradeCount += 1;
    if (t.netPnl > 0) existing.wins += 1;
    else if (t.netPnl < 0) existing.losses += 1;

    const r = getTradeRealizedR(t);
    if (r !== null) {
      const rs = rByDate.get(dateKey) ?? [];
      rs.push(r);
      rByDate.set(dateKey, rs);
    }

    for (const check of checksByTrade.get(t.id) ?? []) {
      if (check.status === 'FOLLOWED') existing.ruleFollowed += 1;
      if (check.status === 'BROKEN') existing.ruleBroken += 1;
    }
    map.set(dateKey, existing);
  }

  for (const [dateKey, rs] of rByDate.entries()) {
    const cell = map.get(dateKey);
    if (cell && rs.length > 0) {
      cell.avgR = rs.reduce((s, v) => s + v, 0) / rs.length;
    }
  }

  const activeRuleIds = new Set(rules.filter((r) => r.isActive).map((r) => r.id));
  if (activeRuleIds.size > 0) {
    const completedByDate = new Map<string, Set<string>>();
    for (const d of dailyRuleChecks) {
      if (!d.completed || !activeRuleIds.has(d.ruleId)) continue;
      const set = completedByDate.get(d.checkDate) ?? new Set<string>();
      set.add(d.ruleId);
      completedByDate.set(d.checkDate, set);
    }
    for (const [dateKey, set] of completedByDate.entries()) {
      const existing = map.get(dateKey) ?? {
        date: dateKey,
        netPnl: 0,
        tradeCount: 0,
        wins: 0,
        losses: 0,
        avgR: null,
        ruleFollowed: 0,
        ruleBroken: 0,
        dailyRuleCompleted: false,
      };
      existing.dailyRuleCompleted = set.size >= activeRuleIds.size;
      map.set(dateKey, existing);
    }
  }

  return map;
}

export interface GradeResult {
  grade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'D' | 'F' | 'N/A';
  score: number;
  label: string;
}

export function computeDisciplineEdgeGrade(stats: AggregateStats): GradeResult {
  if (stats.closedTrades < 3) {
    return { grade: 'N/A', score: 0, label: 'Need 3+ closed trades' };
  }

  let score = 0;
  // Profit Factor component (30 pts)
  const pf = stats.profitFactorInfinite ? 3.5 : (stats.profitFactor ?? 0);
  score += Math.min(30, Math.max(0, (pf / 2.2) * 30));

  // Expectancy R component (25 pts)
  const expR = stats.expectancyR ?? 0;
  score += Math.min(25, Math.max(0, ((expR + 0.5) / 1.2) * 25));

  // Rule Adherence component (30 pts)
  const adherence = stats.ruleAdherencePct ?? 70;
  score += Math.min(30, Math.max(0, (adherence / 100) * 30));

  // Drawdown control component (15 pts)
  const ddPenalty = Math.min(15, stats.maxDrawdown.maxDrawdownPct * 0.75);
  score += Math.max(0, 15 - ddPenalty);

  const rounded = Math.round(score);
  if (rounded >= 90) return { grade: 'A+', score: rounded, label: 'Institutional Execution' };
  if (rounded >= 80) return { grade: 'A', score: rounded, label: 'Strong Edge & Control' };
  if (rounded >= 70) return { grade: 'B+', score: rounded, label: 'Consistent Edge' };
  if (rounded >= 60) return { grade: 'B', score: rounded, label: 'Profitable, Tighten Leaks' };
  if (rounded >= 50) return { grade: 'C', score: rounded, label: 'Mixed Execution' };
  if (rounded >= 38) return { grade: 'D', score: rounded, label: 'Discipline Leaking' };
  return { grade: 'F', score: rounded, label: 'Critical Edge Reset Needed' };
}

export function buildRDistribution(trades: Trade[]): Array<{ bucket: string; count: number; isPositive: boolean }> {
  const bins = [
    { label: '≤-2R', min: -Infinity, max: -2, count: 0, isPositive: false },
    { label: '-2 to -1R', min: -2, max: -1, count: 0, isPositive: false },
    { label: '-1 to 0R', min: -1, max: 0, count: 0, isPositive: false },
    { label: '0 to 1R', min: 0, max: 1, count: 0, isPositive: true },
    { label: '1 to 2R', min: 1, max: 2, count: 0, isPositive: true },
    { label: '2 to 3R', min: 2, max: 3, count: 0, isPositive: true },
    { label: '3R+', min: 3, max: Infinity, count: 0, isPositive: true },
  ];

  for (const t of trades) {
    if (t.status !== 'CLOSED') continue;
    const r = getTradeRealizedR(t);
    if (r === null) continue;
    for (const bin of bins) {
      if (r > bin.min && r <= bin.max) {
        bin.count += 1;
        break;
      }
      if (bin.min === -Infinity && r <= bin.max) {
        bin.count += 1;
        break;
      }
    }
  }

  return bins.map((b) => ({ bucket: b.label, count: b.count, isPositive: b.isPositive }));
}
