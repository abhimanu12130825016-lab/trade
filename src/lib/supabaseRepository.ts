import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AssetClass,
  BackupPayload,
  BaseCurrency,
  DailyRuleCheck,
  EmotionTag,
  Profile,
  Rule,
  RuleCategory,
  RuleCheckStatus,
  RuleDraft,
  Trade,
  TradeDirection,
  TradeDraft,
  TradeExit,
  TradeOutcome,
  TradeRuleCheck,
  TradeStatus,
  TradingSession,
} from '../types';
import { computeTradeMetrics } from './analytics';
import type { DataRepository, WorkspaceSnapshot } from './repository';

interface ProfileRow {
  id: string;
  display_name: string;
  starting_balance: number;
  base_currency: BaseCurrency;
  default_risk_pct: number;
  be_tolerance_usd: number;
  include_be_in_winrate: boolean;
  timezone: string;
  created_at: string;
}

interface TradeRow {
  id: string;
  user_id: string;
  instrument: string;
  asset_class: AssetClass;
  direction: TradeDirection;
  entry_price: number;
  stop_loss: number;
  take_profit: number | null;
  exit_price: number | null;
  exit_legs: TradeExit[] | null;
  quantity: number;
  contract_multiplier: number;
  fees: number;
  initial_risk_usd: number | null;
  net_pnl: number;
  manual_pnl_override: number | null;
  status: TradeStatus;
  outcome: TradeOutcome | null;
  opened_at: string;
  closed_at: string | null;
  session: TradingSession;
  setup_tag: string;
  emotion: EmotionTag;
  confidence: number;
  screenshot_url: string | null;
  notes_entry: string;
  notes_review: string;
  created_at: string;
  updated_at: string;
}

interface RuleRow {
  id: string;
  user_id: string;
  title: string;
  category: RuleCategory;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

interface TradeRuleCheckRow {
  id: string;
  user_id: string;
  trade_id: string;
  rule_id: string;
  status: RuleCheckStatus;
}

interface DailyRuleCheckRow {
  id: string;
  user_id: string;
  check_date: string;
  rule_id: string;
  completed: boolean;
  note: string | null;
}

const mapProfile = (r: ProfileRow): Profile => ({
  id: r.id,
  displayName: r.display_name,
  startingBalance: Number(r.starting_balance),
  baseCurrency: r.base_currency,
  defaultRiskPct: Number(r.default_risk_pct),
  beToleranceUsd: Number(r.be_tolerance_usd),
  includeBeInWinrate: r.include_be_in_winrate,
  timezone: r.timezone,
  createdAt: r.created_at,
});

const mapTrade = (r: TradeRow): Trade => ({
  id: r.id,
  userId: r.user_id,
  instrument: r.instrument,
  assetClass: r.asset_class,
  direction: r.direction,
  entryPrice: Number(r.entry_price),
  stopLoss: Number(r.stop_loss),
  takeProfit: r.take_profit !== null ? Number(r.take_profit) : null,
  exitPrice: r.exit_price !== null ? Number(r.exit_price) : null,
  exitLegs: r.exit_legs ?? [],
  quantity: Number(r.quantity),
  contractMultiplier: Number(r.contract_multiplier),
  fees: Number(r.fees),
  initialRiskUsd: r.initial_risk_usd !== null ? Number(r.initial_risk_usd) : null,
  netPnl: Number(r.net_pnl),
  manualPnlOverride: r.manual_pnl_override !== null ? Number(r.manual_pnl_override) : null,
  status: r.status,
  outcome: r.outcome,
  openedAt: r.opened_at,
  closedAt: r.closed_at,
  session: r.session,
  setupTag: r.setup_tag ?? '',
  emotion: r.emotion ?? 'Calm',
  confidence: Number(r.confidence ?? 3),
  screenshotUrl: r.screenshot_url,
  notesEntry: r.notes_entry ?? '',
  notesReview: r.notes_review ?? '',
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const mapRule = (r: RuleRow): Rule => ({
  id: r.id,
  userId: r.user_id,
  title: r.title,
  category: r.category,
  description: r.description,
  isActive: r.is_active,
  sortOrder: r.sort_order,
  createdAt: r.created_at,
});

const mapTradeRuleCheck = (r: TradeRuleCheckRow): TradeRuleCheck => ({
  id: r.id,
  userId: r.user_id,
  tradeId: r.trade_id,
  ruleId: r.rule_id,
  status: r.status,
});

const mapDailyRuleCheck = (r: DailyRuleCheckRow): DailyRuleCheck => ({
  id: r.id,
  userId: r.user_id,
  checkDate: r.check_date,
  ruleId: r.rule_id,
  completed: r.completed,
  note: r.note,
});

export class SupabaseRepository implements DataRepository {
  constructor(
    private readonly client: SupabaseClient,
    private readonly userId: string,
  ) {}

  private async ensureProfile(): Promise<ProfileRow> {
    const { data, error } = await this.client
      .from('profiles')
      .select('*')
      .eq('id', this.userId)
      .maybeSingle();

    if (!error && data) return data as ProfileRow;
    if (error) throw error;

    const { data: created, error: createError } = await this.client
      .from('profiles')
      .insert({ id: this.userId })
      .select('*')
      .single();
    if (createError) throw createError;
    return created as ProfileRow;
  }

  async loadSnapshot(): Promise<WorkspaceSnapshot> {
    await this.ensureProfile();
    const [profileRes, tradesRes, rulesRes, trcRes, drcRes] = await Promise.all([
      this.client.from('profiles').select('*').eq('id', this.userId).single(),
      this.client.from('trades').select('*').eq('user_id', this.userId).order('opened_at', { ascending: false }),
      this.client.from('rules').select('*').eq('user_id', this.userId).order('sort_order', { ascending: true }),
      this.client.from('trade_rule_checks').select('*').eq('user_id', this.userId),
      this.client.from('daily_rule_checks').select('*').eq('user_id', this.userId),
    ]);

    if (profileRes.error) throw profileRes.error;
    if (tradesRes.error) throw tradesRes.error;
    if (rulesRes.error) throw rulesRes.error;
    if (trcRes.error) throw trcRes.error;
    if (drcRes.error) throw drcRes.error;

    return {
      profile: mapProfile(profileRes.data as ProfileRow),
      trades: (tradesRes.data as TradeRow[]).map(mapTrade),
      rules: (rulesRes.data as RuleRow[]).map(mapRule),
      tradeRuleChecks: (trcRes.data as TradeRuleCheckRow[]).map(mapTradeRuleCheck),
      dailyRuleChecks: (drcRes.data as DailyRuleCheckRow[]).map(mapDailyRuleCheck),
    };
  }

  async updateProfile(patch: Partial<Omit<Profile, 'id' | 'createdAt'>>): Promise<Profile> {
    const payload: Record<string, unknown> = {};
    if (patch.displayName !== undefined) payload.display_name = patch.displayName;
    if (patch.startingBalance !== undefined) payload.starting_balance = patch.startingBalance;
    if (patch.baseCurrency !== undefined) payload.base_currency = patch.baseCurrency;
    if (patch.defaultRiskPct !== undefined) payload.default_risk_pct = patch.defaultRiskPct;
    if (patch.beToleranceUsd !== undefined) payload.be_tolerance_usd = patch.beToleranceUsd;
    if (patch.includeBeInWinrate !== undefined) payload.include_be_in_winrate = patch.includeBeInWinrate;
    if (patch.timezone !== undefined) payload.timezone = patch.timezone;

    const { data, error } = await this.client
      .from('profiles')
      .update(payload)
      .eq('id', this.userId)
      .select('*')
      .single();
    if (error) throw error;
    return mapProfile(data as ProfileRow);
  }

  async upsertTrade(draft: TradeDraft): Promise<{ trade: Trade; checks: TradeRuleCheck[] }> {
    const profile = await this.ensureProfile();
    const beToleranceUsd = Number(profile.be_tolerance_usd ?? 2);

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
      beToleranceUsd,
    });

    const rowPayload = {
      user_id: this.userId,
      instrument: draft.instrument.trim().toUpperCase(),
      asset_class: draft.assetClass,
      direction: draft.direction,
      entry_price: draft.entryPrice,
      stop_loss: draft.stopLoss,
      take_profit: draft.takeProfit,
      exit_price: draft.status === 'CLOSED' ? calc.averageExitPrice : null,
      exit_legs: draft.status === 'CLOSED' ? (draft.exitLegs ?? []) : [],
      quantity: draft.quantity,
      contract_multiplier: draft.contractMultiplier,
      fees: draft.fees,
      initial_risk_usd: draft.initialRiskUsd,
      net_pnl: draft.status === 'CLOSED' ? Number((calc.netPnl ?? 0).toFixed(2)) : 0,
      manual_pnl_override: draft.status === 'CLOSED' ? draft.manualPnlOverride : null,
      status: draft.status,
      outcome: draft.status === 'CLOSED' ? calc.outcome : null,
      opened_at: draft.openedAt,
      closed_at: draft.status === 'CLOSED' ? (draft.closedAt ?? draft.openedAt) : null,
      session: draft.session,
      setup_tag: draft.setupTag.trim(),
      emotion: draft.emotion,
      confidence: draft.confidence,
      screenshot_url: draft.screenshotUrl,
      notes_entry: draft.notesEntry,
      notes_review: draft.notesReview,
    };

    const query = draft.id
      ? this.client.from('trades').update(rowPayload).eq('id', draft.id).eq('user_id', this.userId)
      : this.client.from('trades').insert(rowPayload);

    const { data, error } = await query.select('*').single();
    if (error) throw error;
    const trade = mapTrade(data as TradeRow);

    let checks: TradeRuleCheck[] = [];
    if (draft.ruleChecks) {
      await this.client
        .from('trade_rule_checks')
        .delete()
        .eq('user_id', this.userId)
        .eq('trade_id', trade.id);

      if (draft.ruleChecks.length > 0) {
        const { data: checkData, error: checkErr } = await this.client
          .from('trade_rule_checks')
          .insert(
            draft.ruleChecks.map((rc) => ({
              user_id: this.userId,
              trade_id: trade.id,
              rule_id: rc.ruleId,
              status: rc.status,
            })),
          )
          .select('*');
        if (checkErr) throw checkErr;
        checks = (checkData as TradeRuleCheckRow[]).map(mapTradeRuleCheck);
      }
    }

    return { trade, checks };
  }

  async bulkInsertTrades(drafts: TradeDraft[]): Promise<Trade[]> {
    const results: Trade[] = [];
    for (const draft of drafts) {
      const { trade } = await this.upsertTrade({ ...draft, id: undefined });
      results.push(trade);
    }
    return results;
  }

  async deleteTrade(tradeId: string): Promise<void> {
    const { error } = await this.client
      .from('trades')
      .delete()
      .eq('id', tradeId)
      .eq('user_id', this.userId);
    if (error) throw error;
  }

  async createRule(draft: RuleDraft): Promise<Rule> {
    const { data: existing } = await this.client
      .from('rules')
      .select('sort_order')
      .eq('user_id', this.userId)
      .order('sort_order', { ascending: false })
      .limit(1);
    const nextOrder = existing && existing[0] ? Number(existing[0].sort_order) + 1 : 0;

    const { data, error } = await this.client
      .from('rules')
      .insert({
        user_id: this.userId,
        title: draft.title.trim(),
        category: draft.category,
        description: draft.description?.trim() || null,
        is_active: draft.isActive,
        sort_order: nextOrder,
      })
      .select('*')
      .single();
    if (error) throw error;
    return mapRule(data as RuleRow);
  }

  async updateRule(
    ruleId: string,
    patch: Partial<RuleDraft> & { sortOrder?: number },
  ): Promise<Rule> {
    const payload: Record<string, unknown> = {};
    if (patch.title !== undefined) payload.title = patch.title.trim();
    if (patch.category !== undefined) payload.category = patch.category;
    if (patch.description !== undefined) payload.description = patch.description;
    if (patch.isActive !== undefined) payload.is_active = patch.isActive;
    if (patch.sortOrder !== undefined) payload.sort_order = patch.sortOrder;

    const { data, error } = await this.client
      .from('rules')
      .update(payload)
      .eq('id', ruleId)
      .eq('user_id', this.userId)
      .select('*')
      .single();
    if (error) throw error;
    return mapRule(data as RuleRow);
  }

  async reorderRules(orderedRuleIds: string[]): Promise<Rule[]> {
    for (let i = 0; i < orderedRuleIds.length; i += 1) {
      await this.client
        .from('rules')
        .update({ sort_order: i })
        .eq('id', orderedRuleIds[i])
        .eq('user_id', this.userId);
    }
    const { data, error } = await this.client
      .from('rules')
      .select('*')
      .eq('user_id', this.userId)
      .order('sort_order', { ascending: true });
    if (error) throw error;
    return (data as RuleRow[]).map(mapRule);
  }

  async deleteRule(ruleId: string): Promise<void> {
    const { error } = await this.client
      .from('rules')
      .delete()
      .eq('id', ruleId)
      .eq('user_id', this.userId);
    if (error) throw error;
  }

  async setDailyRuleCheck(params: {
    checkDate: string;
    ruleId: string;
    completed: boolean;
    note?: string | null;
  }): Promise<DailyRuleCheck> {
    const { data, error } = await this.client
      .from('daily_rule_checks')
      .upsert(
        {
          user_id: this.userId,
          check_date: params.checkDate,
          rule_id: params.ruleId,
          completed: params.completed,
          note: params.note ?? null,
        },
        { onConflict: 'user_id,check_date,rule_id' },
      )
      .select('*')
      .single();
    if (error) throw error;
    return mapDailyRuleCheck(data as DailyRuleCheckRow);
  }

  async uploadScreenshot(file: File): Promise<string> {
    const ext = file.name.split('.').pop() || 'png';
    const path = `${this.userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await this.client.storage.from('trade-screenshots').upload(path, file, {
      upsert: false,
    });
    if (error) throw error;
    const { data: signed, error: signErr } = await this.client.storage
      .from('trade-screenshots')
      .createSignedUrl(path, 60 * 60 * 24 * 365);
    if (signErr) throw signErr;
    return signed.signedUrl;
  }

  async importBackup(payload: BackupPayload): Promise<WorkspaceSnapshot> {
    await this.updateProfile({
      displayName: payload.profile.displayName,
      startingBalance: payload.profile.startingBalance,
      baseCurrency: payload.profile.baseCurrency,
      defaultRiskPct: payload.profile.defaultRiskPct,
      beToleranceUsd: payload.profile.beToleranceUsd,
      includeBeInWinrate: payload.profile.includeBeInWinrate,
      timezone: payload.profile.timezone,
    });
    for (const r of payload.rules) {
      await this.createRule({
        title: r.title,
        category: r.category,
        description: r.description,
        isActive: r.isActive,
      });
    }
    await this.bulkInsertTrades(
      payload.trades.map((t) => ({
        instrument: t.instrument,
        assetClass: t.assetClass,
        direction: t.direction,
        entryPrice: t.entryPrice,
        stopLoss: t.stopLoss,
        takeProfit: t.takeProfit,
        exitPrice: t.exitPrice,
        exitLegs: t.exitLegs,
        quantity: t.quantity,
        contractMultiplier: t.contractMultiplier,
        fees: t.fees,
        initialRiskUsd: t.initialRiskUsd,
        manualPnlOverride: t.manualPnlOverride,
        status: t.status,
        openedAt: t.openedAt,
        closedAt: t.closedAt,
        session: t.session,
        setupTag: t.setupTag,
        emotion: t.emotion,
        confidence: t.confidence,
        screenshotUrl: t.screenshotUrl,
        notesEntry: t.notesEntry,
        notesReview: t.notesReview,
      })),
    );
    return this.loadSnapshot();
  }

  async resetAccountData(): Promise<void> {
    await Promise.all([
      this.client.from('trade_rule_checks').delete().eq('user_id', this.userId),
      this.client.from('daily_rule_checks').delete().eq('user_id', this.userId),
      this.client.from('trades').delete().eq('user_id', this.userId),
      this.client.from('rules').delete().eq('user_id', this.userId),
    ]);
  }
}
