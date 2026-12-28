import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  DEFAULT_FILTERS,
  type BackupPayload,
  type DailyRuleCheck,
  type GlobalFilters,
  type Profile,
  type Rule,
  type RuleDraft,
  type Trade,
  type TradeDraft,
  type TradeRuleCheck,
} from '../types';
import {
  computeAggregateStats,
  computePerRuleImpact,
  type AggregateStats,
  type RuleImpactRow,
} from '../lib/analytics';
import { filterTrades } from '../lib/filters';
import { generateInsightsReport, type InsightsReport } from '../lib/insightsEngine';
import { clearDemoStorage, LocalDemoRepository } from '../lib/localDemoRepository';
import type { DataRepository } from '../lib/repository';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import { SupabaseRepository } from '../lib/supabaseRepository';

export type AppMode = 'LANDING' | 'DEMO' | 'AUTH';

const MODE_STORAGE_KEY = 'edgeterminal_mode_v1';

interface ToastMessage {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  mode: AppMode;
  loading: boolean;
  error: string | null;
  session: Session | null;
  isSupabaseReady: boolean;

  profile: Profile | null;
  trades: Trade[];
  filteredTrades: Trade[];
  rules: Rule[];
  tradeRuleChecks: TradeRuleCheck[];
  dailyRuleChecks: DailyRuleCheck[];

  stats: AggregateStats | null;
  ruleImpact: RuleImpactRow[];
  insights: InsightsReport | null;

  filters: GlobalFilters;
  setFilters: React.Dispatch<React.SetStateAction<GlobalFilters>>;
  resetFilters: () => void;

  // Drawer / Modal orchestration
  drawerOpen: boolean;
  editingTrade: Trade | null;
  openNewTradeDrawer: () => void;
  openEditTradeDrawer: (trade: Trade) => void;
  closeTradeDrawer: () => void;

  // Mode & Auth actions
  launchDemoMode: () => Promise<void>;
  exitDemoMode: () => void;
  signOut: () => Promise<void>;

  // Data actions
  updateProfile: (patch: Partial<Omit<Profile, 'id' | 'createdAt'>>) => Promise<void>;
  saveTrade: (draft: TradeDraft) => Promise<Trade>;
  importTrades: (drafts: TradeDraft[]) => Promise<number>;
  deleteTrade: (tradeId: string) => Promise<void>;
  createRule: (draft: RuleDraft) => Promise<void>;
  updateRule: (ruleId: string, patch: Partial<RuleDraft> & { sortOrder?: number }) => Promise<void>;
  reorderRules: (orderedIds: string[]) => Promise<void>;
  deleteRule: (ruleId: string) => Promise<void>;
  toggleDailyRule: (checkDate: string, ruleId: string, completed: boolean, note?: string | null) => Promise<void>;
  uploadScreenshot: (file: File) => Promise<string>;
  importBackup: (payload: BackupPayload) => Promise<void>;
  resetAccountData: () => Promise<void>;
  refreshData: () => Promise<void>;

  // Toast
  notify: (message: string, tone?: ToastMessage['tone']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<AppMode>(() => {
    const saved = localStorage.getItem(MODE_STORAGE_KEY);
    if (saved === 'DEMO') return 'DEMO';
    return 'LANDING';
  });
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [tradeRuleChecks, setTradeRuleChecks] = useState<TradeRuleCheck[]>([]);
  const [dailyRuleChecks, setDailyRuleChecks] = useState<DailyRuleCheck[]>([]);

  const [filters, setFilters] = useState<GlobalFilters>(DEFAULT_FILTERS);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Listen for Supabase Auth session changes
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;

    let mounted = true;
    client.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      if (data.session) {
        setSession(data.session);
        setMode('AUTH');
      }
    });

    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        setMode('AUTH');
        localStorage.removeItem(MODE_STORAGE_KEY);
      } else {
        setMode((prev) => (prev === 'AUTH' ? 'LANDING' : prev));
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const repo: DataRepository | null = useMemo(() => {
    if (mode === 'DEMO') return new LocalDemoRepository();
    if (mode === 'AUTH' && session) {
      const client = getSupabaseClient();
      if (client) return new SupabaseRepository(client, session.user.id);
    }
    return null;
  }, [mode, session]);

  const refreshData = useCallback(async () => {
    if (!repo) {
      setProfile(null);
      setTrades([]);
      setRules([]);
      setTradeRuleChecks([]);
      setDailyRuleChecks([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const snap = await repo.loadSnapshot();
      setProfile(snap.profile);
      setTrades(snap.trades);
      setRules(snap.rules);
      setTradeRuleChecks(snap.tradeRuleChecks);
      setDailyRuleChecks(snap.dailyRuleChecks);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load trading data.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [repo, notify]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const filteredTrades = useMemo(() => {
    if (!profile) return [];
    return filterTrades({
      trades,
      tradeRuleChecks,
      filters,
      beToleranceUsd: profile.beToleranceUsd,
    });
  }, [trades, tradeRuleChecks, filters, profile]);

  const stats = useMemo(() => {
    if (!profile) return null;
    return computeAggregateStats({
      trades: filteredTrades,
      tradeRuleChecks,
      dailyRuleChecks,
      rules,
      startingBalance: profile.startingBalance,
      beToleranceUsd: profile.beToleranceUsd,
      includeBeInWinrate: profile.includeBeInWinrate,
    });
  }, [filteredTrades, tradeRuleChecks, dailyRuleChecks, rules, profile]);

  const ruleImpact = useMemo(() => {
    if (!profile) return [];
    return computePerRuleImpact({
      rules,
      trades: filteredTrades,
      tradeRuleChecks,
      beToleranceUsd: profile.beToleranceUsd,
      includeBeInWinrate: profile.includeBeInWinrate,
    });
  }, [rules, filteredTrades, tradeRuleChecks, profile]);

  const insights = useMemo(() => {
    if (!profile) return null;
    return generateInsightsReport({
      trades: filteredTrades,
      rules,
      tradeRuleChecks,
      dailyRuleChecks,
      startingBalance: profile.startingBalance,
      baseCurrency: profile.baseCurrency,
      beToleranceUsd: profile.beToleranceUsd,
      includeBeInWinrate: profile.includeBeInWinrate,
    });
  }, [filteredTrades, rules, tradeRuleChecks, dailyRuleChecks, profile]);

  const launchDemoMode = useCallback(async () => {
    localStorage.setItem(MODE_STORAGE_KEY, 'DEMO');
    setFilters(DEFAULT_FILTERS);
    setMode('DEMO');
    notify('Demo Mode loaded with 45 multi-asset trades & 6 rules.', 'success');
  }, [notify]);

  const exitDemoMode = useCallback(() => {
    localStorage.removeItem(MODE_STORAGE_KEY);
    setMode('LANDING');
    setFilters(DEFAULT_FILTERS);
  }, []);

  const signOut = useCallback(async () => {
    const client = getSupabaseClient();
    if (client && session) {
      await client.auth.signOut();
    }
    localStorage.removeItem(MODE_STORAGE_KEY);
    setSession(null);
    setMode('LANDING');
    notify('Signed out.', 'info');
  }, [session, notify]);

  const updateProfile = useCallback(
    async (patch: Partial<Omit<Profile, 'id' | 'createdAt'>>) => {
      if (!repo) return;
      const updated = await repo.updateProfile(patch);
      setProfile(updated);
      notify('Account settings saved.', 'success');
    },
    [repo, notify],
  );

  const saveTrade = useCallback(
    async (draft: TradeDraft): Promise<Trade> => {
      if (!repo) throw new Error('No active workspace.');
      const { trade, checks } = await repo.upsertTrade(draft);
      setTrades((prev) => {
        const exists = prev.some((t) => t.id === trade.id);
        return exists ? prev.map((t) => (t.id === trade.id ? trade : t)) : [trade, ...prev];
      });
      if (draft.ruleChecks) {
        setTradeRuleChecks((prev) => [...prev.filter((c) => c.tradeId !== trade.id), ...checks]);
      }
      notify(draft.id ? `Updated ${trade.instrument} trade.` : `Logged ${trade.instrument} trade.`, 'success');
      return trade;
    },
    [repo, notify],
  );

  const importTrades = useCallback(
    async (drafts: TradeDraft[]): Promise<number> => {
      if (!repo) return 0;
      const inserted = await repo.bulkInsertTrades(drafts);
      setTrades((prev) => [...inserted, ...prev]);
      notify(`Imported ${inserted.length} trades.`, 'success');
      return inserted.length;
    },
    [repo, notify],
  );

  const deleteTrade = useCallback(
    async (tradeId: string) => {
      if (!repo) return;
      await repo.deleteTrade(tradeId);
      setTrades((prev) => prev.filter((t) => t.id !== tradeId));
      setTradeRuleChecks((prev) => prev.filter((c) => c.tradeId !== tradeId));
      notify('Trade deleted.', 'info');
    },
    [repo, notify],
  );

  const createRule = useCallback(
    async (draft: RuleDraft) => {
      if (!repo) return;
      const rule = await repo.createRule(draft);
      setRules((prev) => [...prev, rule]);
      notify('Strategy rule created.', 'success');
    },
    [repo, notify],
  );

  const updateRule = useCallback(
    async (ruleId: string, patch: Partial<RuleDraft> & { sortOrder?: number }) => {
      if (!repo) return;
      const rule = await repo.updateRule(ruleId, patch);
      setRules((prev) => prev.map((r) => (r.id === ruleId ? rule : r)));
      notify('Rule updated.', 'success');
    },
    [repo, notify],
  );

  const reorderRules = useCallback(
    async (orderedIds: string[]) => {
      if (!repo) return;
      const next = await repo.reorderRules(orderedIds);
      setRules(next);
    },
    [repo],
  );

  const deleteRule = useCallback(
    async (ruleId: string) => {
      if (!repo) return;
      await repo.deleteRule(ruleId);
      setRules((prev) => prev.filter((r) => r.id !== ruleId));
      setTradeRuleChecks((prev) => prev.filter((c) => c.ruleId !== ruleId));
      setDailyRuleChecks((prev) => prev.filter((c) => c.ruleId !== ruleId));
      notify('Rule permanently deleted.', 'info');
    },
    [repo, notify],
  );

  const toggleDailyRule = useCallback(
    async (checkDate: string, ruleId: string, completed: boolean, note?: string | null) => {
      if (!repo) return;
      const next = await repo.setDailyRuleCheck({ checkDate, ruleId, completed, note });
      setDailyRuleChecks((prev) => [
        ...prev.filter((c) => !(c.checkDate === checkDate && c.ruleId === ruleId)),
        next,
      ]);
    },
    [repo],
  );

  const uploadScreenshot = useCallback(
    async (file: File): Promise<string> => {
      if (!repo) throw new Error('No active workspace.');
      return repo.uploadScreenshot(file);
    },
    [repo],
  );

  const importBackup = useCallback(
    async (payload: BackupPayload) => {
      if (!repo) return;
      const snap = await repo.importBackup(payload);
      setProfile(snap.profile);
      setTrades(snap.trades);
      setRules(snap.rules);
      setTradeRuleChecks(snap.tradeRuleChecks);
      setDailyRuleChecks(snap.dailyRuleChecks);
      notify('Backup restored successfully.', 'success');
    },
    [repo, notify],
  );

  const resetAccountData = useCallback(async () => {
    if (!repo) return;
    if (mode === 'DEMO') clearDemoStorage();
    await repo.resetAccountData();
    await refreshData();
    notify(mode === 'DEMO' ? 'Demo dataset restored.' : 'Account trades & rules cleared.', 'info');
  }, [repo, mode, refreshData, notify]);

  const openNewTradeDrawer = useCallback(() => {
    setEditingTrade(null);
    setDrawerOpen(true);
  }, []);

  const openEditTradeDrawer = useCallback((trade: Trade) => {
    setEditingTrade(trade);
    setDrawerOpen(true);
  }, []);

  const closeTradeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setEditingTrade(null);
  }, []);

  const resetFilters = useCallback(() => setFilters(DEFAULT_FILTERS), []);

  const value: AppContextValue = {
    mode,
    loading,
    error,
    session,
    isSupabaseReady: isSupabaseConfigured(),
    profile,
    trades,
    filteredTrades,
    rules,
    tradeRuleChecks,
    dailyRuleChecks,
    stats,
    ruleImpact,
    insights,
    filters,
    setFilters,
    resetFilters,
    drawerOpen,
    editingTrade,
    openNewTradeDrawer,
    openEditTradeDrawer,
    closeTradeDrawer,
    launchDemoMode,
    exitDemoMode,
    signOut,
    updateProfile,
    saveTrade,
    importTrades,
    deleteTrade,
    createRule,
    updateRule,
    reorderRules,
    deleteRule,
    toggleDailyRule,
    uploadScreenshot,
    importBackup,
    resetAccountData,
    refreshData,
    notify,
    toasts,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
