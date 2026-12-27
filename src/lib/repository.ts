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

export interface WorkspaceSnapshot {
  profile: Profile;
  trades: Trade[];
  rules: Rule[];
  tradeRuleChecks: TradeRuleCheck[];
  dailyRuleChecks: DailyRuleCheck[];
}

export interface DataRepository {
  loadSnapshot(): Promise<WorkspaceSnapshot>;
  updateProfile(patch: Partial<Omit<Profile, 'id' | 'createdAt'>>): Promise<Profile>;

  upsertTrade(draft: TradeDraft): Promise<{ trade: Trade; checks: TradeRuleCheck[] }>;
  bulkInsertTrades(drafts: TradeDraft[]): Promise<Trade[]>;
  deleteTrade(tradeId: string): Promise<void>;

  createRule(draft: RuleDraft): Promise<Rule>;
  updateRule(ruleId: string, patch: Partial<RuleDraft> & { sortOrder?: number }): Promise<Rule>;
  reorderRules(orderedRuleIds: string[]): Promise<Rule[]>;
  deleteRule(ruleId: string): Promise<void>;

  setDailyRuleCheck(params: {
    checkDate: string;
    ruleId: string;
    completed: boolean;
    note?: string | null;
  }): Promise<DailyRuleCheck>;

  uploadScreenshot(file: File): Promise<string>;
  importBackup(payload: BackupPayload): Promise<WorkspaceSnapshot>;
  resetAccountData(): Promise<void>;
}
