export type AssetClass =
  | 'FOREX'
  | 'METALS'
  | 'CRYPTO'
  | 'INDICES'
  | 'STOCKS'
  | 'FUTURES';

export type TradeDirection = 'LONG' | 'SHORT';
export type TradeStatus = 'OPEN' | 'CLOSED';
export type TradeOutcome = 'WIN' | 'LOSS' | 'BE';

export type BaseCurrency = 'USD' | 'INR' | 'EUR' | 'GBP';

export type TradingSession = 'Asian' | 'London' | 'New York' | 'Off-Session';

export type EmotionTag =
  | 'Calm'
  | 'Confident'
  | 'Disciplined'
  | 'Anxious'
  | 'FOMO'
  | 'Revenge'
  | 'Greedy'
  | 'Hesitant';

export type RuleCategory =
  | 'PRE_MARKET'
  | 'ENTRY'
  | 'RISK'
  | 'EXIT_PSYCHOLOGY';

export type RuleCheckStatus = 'FOLLOWED' | 'BROKEN' | 'SKIPPED';

export interface Profile {
  id: string;
  displayName: string;
  startingBalance: number;
  baseCurrency: BaseCurrency;
  defaultRiskPct: number;
  beToleranceUsd: number;
  includeBeInWinrate: boolean;
  timezone: string;
  createdAt: string;
}

export interface TradeExit {
  quantity: number;
  price: number;
}

export interface Trade {
  id: string;
  userId: string;
  instrument: string;
  assetClass: AssetClass;
  direction: TradeDirection;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number | null;
  exitPrice: number | null;
  exitLegs?: TradeExit[];
  quantity: number;
  contractMultiplier: number;
  fees: number;
  /** Manual override for CFD/FX lot math when broker pip values differ */
  initialRiskUsd: number | null;
  /** Computed net PnL unless manualPnlOverride is supplied */
  netPnl: number;
  /** Optional explicit override from broker statement */
  manualPnlOverride: number | null;
  status: TradeStatus;
  outcome: TradeOutcome | null;
  openedAt: string;
  closedAt: string | null;
  session: TradingSession;
  setupTag: string;
  emotion: EmotionTag;
  confidence: number;
  screenshotUrl: string | null;
  notesEntry: string;
  notesReview: string;
  createdAt: string;
  updatedAt: string;
}

export interface TradeDraft {
  id?: string;
  instrument: string;
  assetClass: AssetClass;
  direction: TradeDirection;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number | null;
  exitPrice: number | null;
  exitLegs?: TradeExit[];
  quantity: number;
  contractMultiplier: number;
  fees: number;
  initialRiskUsd: number | null;
  manualPnlOverride: number | null;
  status: TradeStatus;
  openedAt: string;
  closedAt: string | null;
  session: TradingSession;
  setupTag: string;
  emotion: EmotionTag;
  confidence: number;
  screenshotUrl: string | null;
  notesEntry: string;
  notesReview: string;
  ruleChecks?: Array<{ ruleId: string; status: RuleCheckStatus }>;
}

export interface Rule {
  id: string;
  userId: string;
  title: string;
  category: RuleCategory;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface RuleDraft {
  title: string;
  category: RuleCategory;
  description: string | null;
  isActive: boolean;
}

export interface TradeRuleCheck {
  id: string;
  userId: string;
  tradeId: string;
  ruleId: string;
  status: RuleCheckStatus;
}

export interface DailyRuleCheck {
  id: string;
  userId: string;
  checkDate: string; // YYYY-MM-DD
  ruleId: string;
  completed: boolean;
  note: string | null;
}

export type TimeframePreset = 'TODAY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'ALL' | 'CUSTOM_RANGE' | 'ROLLING';
export type GroupingInterval = 'DAILY' | 'WEEKLY' | 'MONTHLY';
export type RuleFilterStatus = 'ALL' | 'ALL_FOLLOWED' | 'RULE_BROKEN';

export interface GlobalFilters {
  preset: TimeframePreset;
  customFrom: string | null; // YYYY-MM-DD
  customTo: string | null; // YYYY-MM-DD
  rollingDays: number;
  grouping: GroupingInterval;
  instrument: string;
  assetClass: AssetClass | 'ALL';
  direction: TradeDirection | 'ALL';
  outcome: TradeOutcome | 'ALL';
  setupTag: string;
  session: TradingSession | 'ALL';
  emotion: EmotionTag | 'ALL';
  ruleStatus: RuleFilterStatus;
}

export const DEFAULT_FILTERS: GlobalFilters = {
  preset: 'ALL',
  customFrom: null,
  customTo: null,
  rollingDays: 30,
  grouping: 'DAILY',
  instrument: '',
  assetClass: 'ALL',
  direction: 'ALL',
  outcome: 'ALL',
  setupTag: '',
  session: 'ALL',
  emotion: 'ALL',
  ruleStatus: 'ALL',
};

export interface BackupPayload {
  version: number;
  exportedAt: string;
  profile: Profile;
  trades: Trade[];
  rules: Rule[];
  tradeRuleChecks: TradeRuleCheck[];
  dailyRuleChecks: DailyRuleCheck[];
}
