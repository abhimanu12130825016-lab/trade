import {
  endOfDay,
  endOfMonth,
  endOfWeek,
  endOfYear,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
} from 'date-fns';
import type { GlobalFilters, Trade, TradeRuleCheck } from '../types';
import { classifyOutcome } from './analytics';

export function getDateRangeForFilters(
  filters: GlobalFilters,
  now: Date = new Date(),
): { from: Date | null; to: Date | null } {
  switch (filters.preset) {
    case 'TODAY':
      return { from: startOfDay(now), to: endOfDay(now) };
    case 'WEEKLY':
      return { from: startOfWeek(now, { weekStartsOn: 1 }), to: endOfWeek(now, { weekStartsOn: 1 }) };
    case 'MONTHLY':
      return { from: startOfMonth(now), to: endOfMonth(now) };
    case 'YEARLY':
      return { from: startOfYear(now), to: endOfYear(now) };
    case 'ROLLING': {
      const days = Math.max(1, Math.min(3650, Math.round(filters.rollingDays || 30)));
      return { from: startOfDay(subDays(now, days - 1)), to: endOfDay(now) };
    }
    case 'CUSTOM_RANGE': {
      const from = filters.customFrom ? parseISO(filters.customFrom) : null;
      const to = filters.customTo ? parseISO(filters.customTo) : null;
      return {
        from: from && isValid(from) ? startOfDay(from) : null,
        to: to && isValid(to) ? endOfDay(to) : null,
      };
    }
    case 'ALL':
    default:
      return { from: null, to: null };
  }
}

export function filterTrades(params: {
  trades: Trade[];
  tradeRuleChecks: TradeRuleCheck[];
  filters: GlobalFilters;
  beToleranceUsd: number;
  now?: Date;
}): Trade[] {
  const { trades, tradeRuleChecks, filters, beToleranceUsd, now } = params;
  const { from, to } = getDateRangeForFilters(filters, now);

  const checksByTrade = new Map<string, TradeRuleCheck[]>();
  if (filters.ruleStatus !== 'ALL') {
    for (const check of tradeRuleChecks) {
      const arr = checksByTrade.get(check.tradeId) ?? [];
      arr.push(check);
      checksByTrade.set(check.tradeId, arr);
    }
  }

  const instQuery = filters.instrument.trim().toUpperCase();
  const setupQuery = filters.setupTag.trim().toLowerCase();

  return trades.filter((t) => {
    const refDate = parseISO(t.closedAt ?? t.openedAt);
    if (from && refDate < from) return false;
    if (to && refDate > to) return false;

    if (instQuery && !t.instrument.toUpperCase().includes(instQuery)) return false;
    if (filters.assetClass !== 'ALL' && t.assetClass !== filters.assetClass) return false;
    if (filters.direction !== 'ALL' && t.direction !== filters.direction) return false;

    if (filters.outcome !== 'ALL') {
      if (t.status !== 'CLOSED') return false;
      const eff = classifyOutcome(t.netPnl, beToleranceUsd);
      if (eff !== filters.outcome) return false;
    }

    if (setupQuery && !t.setupTag.toLowerCase().includes(setupQuery)) return false;
    if (filters.session !== 'ALL' && t.session !== filters.session) return false;
    if (filters.emotion !== 'ALL' && t.emotion !== filters.emotion) return false;

    if (filters.ruleStatus !== 'ALL') {
      const tChecks = checksByTrade.get(t.id) ?? [];
      const hasBroken = tChecks.some((c) => c.status === 'BROKEN');
      const hasEvaluated = tChecks.some((c) => c.status === 'FOLLOWED' || c.status === 'BROKEN');
      if (filters.ruleStatus === 'RULE_BROKEN' && !hasBroken) return false;
      if (filters.ruleStatus === 'ALL_FOLLOWED' && (hasBroken || !hasEvaluated)) return false;
    }

    return true;
  });
}

export function getActiveFilterCount(filters: GlobalFilters): number {
  let count = 0;
  if (filters.instrument.trim()) count += 1;
  if (filters.assetClass !== 'ALL') count += 1;
  if (filters.direction !== 'ALL') count += 1;
  if (filters.outcome !== 'ALL') count += 1;
  if (filters.setupTag.trim()) count += 1;
  if (filters.session !== 'ALL') count += 1;
  if (filters.emotion !== 'ALL') count += 1;
  if (filters.ruleStatus !== 'ALL') count += 1;
  return count;
}
