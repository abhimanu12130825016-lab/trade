import type {
  BackupPayload,
  DailyRuleCheck,
  Profile,
  Rule,
  RuleDraft,
  Trade,
  TradeDraft,
  TradeRuleCheck,
} from '../types';
import { computeTradeMetrics } from './analytics';
import type { DataRepository, WorkspaceSnapshot } from './repository';
import { createDemoSnapshot } from './seedData';

const DEMO_STORAGE_KEY = 'edgeterminal_demo_workspace_v1';

function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function readLocal(): WorkspaceSnapshot {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceSnapshot;
      if (parsed && parsed.profile && Array.isArray(parsed.trades) && Array.isArray(parsed.rules)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh demo seed
  }
  const seeded = createDemoSnapshot();
  writeLocal(seeded);
  return seeded;
}

function writeLocal(snapshot: WorkspaceSnapshot): void {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(snapshot));
}

export class LocalDemoRepository implements DataRepository {
  async loadSnapshot(): Promise<WorkspaceSnapshot> {
    return readLocal();
  }

  async updateProfile(patch: Partial<Omit<Profile, 'id' | 'createdAt'>>): Promise<Profile> {
    const snap = readLocal();
    const updated: Profile = { ...snap.profile, ...patch };
    writeLocal({ ...snap, profile: updated });
    return updated;
  }

  async upsertTrade(draft: TradeDraft): Promise<{ trade: Trade; checks: TradeRuleCheck[] }> {
    const snap = readLocal();
    const nowIso = new Date().toISOString();
    const isEdit = Boolean(draft.id);
    const tradeId = draft.id ?? uid('trade');
    const existing = snap.trades.find((t) => t.id === tradeId);

    const calc = computeTradeMetrics({
      direction: draft.direction,
      entryPrice: draft.entryPrice,
      stopLoss: draft.stopLoss,
      takeProfit: draft.takeProfit,
      exitPrice: draft.status === 'CLOSED' ? draft.exitPrice : null,
      exitLegs: draft.status === 'CLOSED' ? draft.exitLegs : [],
      quantity: draft.quantity,
      contractMultiplier: draft.contractMultiplier,
      fees: draft.fees,
      initialRiskUsdOverride: draft.initialRiskUsd,
      manualPnlOverride: draft.status === 'CLOSED' ? draft.manualPnlOverride : null,
      beToleranceUsd: snap.profile.beToleranceUsd,
    });

    const trade: Trade = {
      id: tradeId,
      userId: snap.profile.id,
      instrument: draft.instrument.trim().toUpperCase(),
      assetClass: draft.assetClass,
      direction: draft.direction,
      entryPrice: draft.entryPrice,
      stopLoss: draft.stopLoss,
      takeProfit: draft.takeProfit,
      exitPrice: draft.status === 'CLOSED' ? calc.averageExitPrice : null,
      exitLegs: draft.status === 'CLOSED' ? (draft.exitLegs ?? []) : [],
      quantity: draft.quantity,
      contractMultiplier: draft.contractMultiplier,
      fees: draft.fees,
      initialRiskUsd: draft.initialRiskUsd,
      netPnl: draft.status === 'CLOSED' ? Number((calc.netPnl ?? 0).toFixed(2)) : 0,
      manualPnlOverride: draft.status === 'CLOSED' ? draft.manualPnlOverride : null,
      status: draft.status,
      outcome: draft.status === 'CLOSED' ? calc.outcome : null,
      openedAt: draft.openedAt,
      closedAt: draft.status === 'CLOSED' ? (draft.closedAt ?? draft.openedAt) : null,
      session: draft.session,
      setupTag: draft.setupTag.trim(),
      emotion: draft.emotion,
      confidence: draft.confidence,
      screenshotUrl: draft.screenshotUrl,
      notesEntry: draft.notesEntry,
      notesReview: draft.notesReview,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    const nextTrades = isEdit
      ? snap.trades.map((t) => (t.id === tradeId ? trade : t))
      : [trade, ...snap.trades];

    const retainedChecks = snap.tradeRuleChecks.filter((c) => c.tradeId !== tradeId);
    const nextTradeChecks: TradeRuleCheck[] = (draft.ruleChecks ?? []).map((rc) => ({
      id: uid('trc'),
      userId: snap.profile.id,
      tradeId,
      ruleId: rc.ruleId,
      status: rc.status,
    }));

    writeLocal({
      ...snap,
      trades: nextTrades,
      tradeRuleChecks: [...retainedChecks, ...nextTradeChecks],
    });

    return { trade, checks: nextTradeChecks };
  }

  async bulkInsertTrades(drafts: TradeDraft[]): Promise<Trade[]> {
    const inserted: Trade[] = [];
    for (const draft of drafts) {
      const res = await this.upsertTrade({ ...draft, id: undefined });
      inserted.push(res.trade);
    }
    return inserted;
  }

  async deleteTrade(tradeId: string): Promise<void> {
    const snap = readLocal();
    writeLocal({
      ...snap,
      trades: snap.trades.filter((t) => t.id !== tradeId),
      tradeRuleChecks: snap.tradeRuleChecks.filter((c) => c.tradeId !== tradeId),
    });
  }

  async createRule(draft: RuleDraft): Promise<Rule> {
    const snap = readLocal();
    const maxOrder = snap.rules.reduce((m, r) => Math.max(m, r.sortOrder), -1);
    const rule: Rule = {
      id: uid('rule'),
      userId: snap.profile.id,
      title: draft.title.trim(),
      category: draft.category,
      description: draft.description?.trim() || null,
      isActive: draft.isActive,
      sortOrder: maxOrder + 1,
      createdAt: new Date().toISOString(),
    };
    writeLocal({ ...snap, rules: [...snap.rules, rule] });
    return rule;
  }

  async updateRule(
    ruleId: string,
    patch: Partial<RuleDraft> & { sortOrder?: number },
  ): Promise<Rule> {
    const snap = readLocal();
    let updated: Rule | null = null;
    const nextRules = snap.rules.map((r) => {
      if (r.id !== ruleId) return r;
      updated = {
        ...r,
        title: patch.title !== undefined ? patch.title.trim() : r.title,
        category: patch.category ?? r.category,
        description: patch.description !== undefined ? patch.description : r.description,
        isActive: patch.isActive ?? r.isActive,
        sortOrder: patch.sortOrder ?? r.sortOrder,
      };
      return updated;
    });
    if (!updated) throw new Error('Rule not found');
    writeLocal({ ...snap, rules: nextRules });
    return updated;
  }

  async reorderRules(orderedRuleIds: string[]): Promise<Rule[]> {
    const snap = readLocal();
    const orderMap = new Map<string, number>();
    orderedRuleIds.forEach((id, idx) => orderMap.set(id, idx));
    const nextRules = snap.rules
      .map((r) => ({
        ...r,
        sortOrder: orderMap.get(r.id) ?? r.sortOrder,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    writeLocal({ ...snap, rules: nextRules });
    return nextRules;
  }

  async deleteRule(ruleId: string): Promise<void> {
    const snap = readLocal();
    writeLocal({
      ...snap,
      rules: snap.rules.filter((r) => r.id !== ruleId),
      tradeRuleChecks: snap.tradeRuleChecks.filter((c) => c.ruleId !== ruleId),
      dailyRuleChecks: snap.dailyRuleChecks.filter((c) => c.ruleId !== ruleId),
    });
  }

  async setDailyRuleCheck(params: {
    checkDate: string;
    ruleId: string;
    completed: boolean;
    note?: string | null;
  }): Promise<DailyRuleCheck> {
    const snap = readLocal();
    const existing = snap.dailyRuleChecks.find(
      (c) => c.checkDate === params.checkDate && c.ruleId === params.ruleId,
    );
    const next: DailyRuleCheck = {
      id: existing?.id ?? uid('drc'),
      userId: snap.profile.id,
      checkDate: params.checkDate,
      ruleId: params.ruleId,
      completed: params.completed,
      note: params.note !== undefined ? params.note : (existing?.note ?? null),
    };
    const filtered = snap.dailyRuleChecks.filter(
      (c) => !(c.checkDate === params.checkDate && c.ruleId === params.ruleId),
    );
    writeLocal({ ...snap, dailyRuleChecks: [...filtered, next] });
    return next;
  }

  async uploadScreenshot(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Could not read screenshot file'));
      };
      reader.onerror = () => reject(new Error('Screenshot upload failed'));
      reader.readAsDataURL(file);
    });
  }

  async importBackup(payload: BackupPayload): Promise<WorkspaceSnapshot> {
    const snap: WorkspaceSnapshot = {
      profile: payload.profile,
      trades: payload.trades,
      rules: payload.rules,
      tradeRuleChecks: payload.tradeRuleChecks,
      dailyRuleChecks: payload.dailyRuleChecks,
    };
    writeLocal(snap);
    return snap;
  }

  async resetAccountData(): Promise<void> {
    const fresh = createDemoSnapshot();
    writeLocal(fresh);
  }
}

export function clearDemoStorage(): void {
  localStorage.removeItem(DEMO_STORAGE_KEY);
}
