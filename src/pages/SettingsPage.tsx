import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, LogOut, RotateCcw, Save, ShieldAlert, Upload } from 'lucide-react';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { exportBackupJson, exportTradesCsv } from '../lib/csv';
import { useApp } from '../state/appStore';
import type { BackupPayload, BaseCurrency } from '../types';

const CURRENCIES: BaseCurrency[] = ['USD', 'INR', 'EUR', 'GBP'];
const TIMEZONES = [
  'UTC',
  'America/New_York',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function SettingsPage() {
  const navigate = useNavigate();
  const {
    mode,
    profile,
    trades,
    rules,
    tradeRuleChecks,
    dailyRuleChecks,
    updateProfile,
    importBackup,
    resetAccountData,
    exitDemoMode,
    notify,
  } = useApp();

  const [displayName, setDisplayName] = useState('');
  const [startingBalance, setStartingBalance] = useState(10000);
  const [baseCurrency, setBaseCurrency] = useState<BaseCurrency>('USD');
  const [defaultRiskPct, setDefaultRiskPct] = useState(1);
  const [beToleranceUsd, setBeToleranceUsd] = useState(2);
  const [includeBeInWinrate, setIncludeBeInWinrate] = useState(false);
  const [timezone, setTimezone] = useState('UTC');
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setStartingBalance(profile.startingBalance);
    setBaseCurrency(profile.baseCurrency);
    setDefaultRiskPct(profile.defaultRiskPct);
    setBeToleranceUsd(profile.beToleranceUsd);
    setIncludeBeInWinrate(profile.includeBeInWinrate);
    setTimezone(profile.timezone);
  }, [profile]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        displayName: displayName.trim() || 'Trader',
        startingBalance: Math.max(1, Number(startingBalance) || 10000),
        baseCurrency,
        defaultRiskPct: Math.max(0.05, Math.min(100, Number(defaultRiskPct) || 1)),
        beToleranceUsd: Math.max(0, Number(beToleranceUsd) || 0),
        includeBeInWinrate,
        timezone,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleJsonExport = () => {
    if (!profile) return;
    exportBackupJson({
      version: 1,
      exportedAt: new Date().toISOString(),
      profile,
      trades,
      rules,
      tradeRuleChecks,
      dailyRuleChecks,
    });
    notify('Full JSON backup downloaded.', 'success');
  };

  const handleCsvExport = () => {
    exportTradesCsv(trades);
    notify('Trades CSV exported.', 'success');
  };

  const handleJsonImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      if (!parsed.profile || !Array.isArray(parsed.trades) || !Array.isArray(parsed.rules)) {
        throw new Error('Invalid EdgeTerminal backup JSON.');
      }
      await importBackup(parsed);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to import JSON backup.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-text-primary">Account Settings</h1>
        <p className="text-xs text-text-muted">
          Configure account parameters, win-rate calculation rules, backups, and timezone.
        </p>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="space-y-4 rounded-xl border border-hairline bg-panel p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-text-muted">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-text-primary focus:border-cyan-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-muted">Base Currency</label>
            <select
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value as BaseCurrency)}
              className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-text-primary focus:border-cyan-accent focus:outline-none"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-muted">
              Starting Balance
            </label>
            <input
              type="number"
              min={1}
              step="any"
              value={startingBalance}
              onChange={(e) => setStartingBalance(Number(e.target.value))}
              className="tabular-nums-mono w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-text-primary focus:border-cyan-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-muted">
              Default Risk per Trade (%)
            </label>
            <input
              type="number"
              min={0.05}
              max={100}
              step={0.05}
              value={defaultRiskPct}
              onChange={(e) => setDefaultRiskPct(Number(e.target.value))}
              className="tabular-nums-mono w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-text-primary focus:border-cyan-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-muted">
              Breakeven Tolerance ({baseCurrency})
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={beToleranceUsd}
              onChange={(e) => setBeToleranceUsd(Number(e.target.value))}
              className="tabular-nums-mono w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-text-primary focus:border-cyan-accent focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-text-muted">
              Closed trades with |Net PnL| ≤ tolerance are classified as BE.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-muted">Timezone</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-text-primary focus:border-cyan-accent focus:outline-none"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-hairline bg-elevated/60 p-3.5">
          <div>
            <div className="text-xs font-semibold text-text-primary">
              Include Breakeven (BE) Trades in Win Rate
            </div>
            <div className="text-[11px] text-text-muted">
              {includeBeInWinrate
                ? 'Formula: wins / (wins + losses + BEs) × 100'
                : 'Default formula: wins / (wins + losses) × 100'}
            </div>
          </div>
          <input
            type="checkbox"
            checked={includeBeInWinrate}
            onChange={(e) => setIncludeBeInWinrate(e.target.checked)}
            className="h-4 w-4 accent-cyan-accent"
          />
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-accent px-4 py-2 text-xs font-semibold text-obsidian transition hover:brightness-110 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving…' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {mode === 'DEMO' && (
        <section className="flex flex-col justify-between gap-3 rounded-xl border border-hairline bg-panel p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-text-primary">Switch to your account</h2>
            <p className="text-xs text-text-muted">
              Exit Demo Mode to sign in or create a Supabase account. Your demo data will be kept.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              exitDemoMode();
              navigate('/auth');
            }}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-hairline bg-elevated px-3.5 py-2 text-xs font-medium text-text-primary transition hover:border-cyan-accent/50"
          >
            <LogOut className="h-3.5 w-3.5 text-cyan-accent" />
            Exit Demo &amp; Sign In
          </button>
        </section>
      )}

      {/* Backups */}
      <section className="space-y-3 rounded-xl border border-hairline bg-panel p-5">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">Backups & Data Portability</h2>
          <p className="text-xs text-text-muted">
            Supabase Free Tier projects pause after 1 week of inactivity with no automatic backups —
            export a JSON snapshot regularly.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleJsonExport}
            className="inline-flex items-center gap-2 rounded-lg border border-hairline bg-elevated px-3.5 py-2 text-xs font-medium text-text-primary transition hover:border-cyan-accent/50"
          >
            <Download className="h-3.5 w-3.5 text-cyan-accent" />
            Export Full JSON Backup
          </button>
          <button
            type="button"
            onClick={handleCsvExport}
            className="inline-flex items-center gap-2 rounded-lg border border-hairline bg-elevated px-3.5 py-2 text-xs font-medium text-text-primary transition hover:border-cyan-accent/50"
          >
            <Download className="h-3.5 w-3.5 text-profit" />
            Export Trades CSV
          </button>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-hairline bg-elevated px-3.5 py-2 text-xs font-medium text-text-primary transition hover:border-cyan-accent/50">
            <Upload className="h-3.5 w-3.5 text-amber-warn" />
            Restore JSON Backup
            <input type="file" accept=".json,application/json" onChange={(e) => void handleJsonImport(e)} className="hidden" />
          </label>
        </div>
      </section>

      {/* Danger zone */}
      <section className="rounded-xl border border-loss/30 bg-panel p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-loss" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">
                {mode === 'DEMO' ? 'Reset Demo Workspace' : 'Reset Account Data'}
              </h2>
              <p className="text-xs text-text-muted">
                {mode === 'DEMO'
                  ? 'Restores the original 45 multi-asset demo trades and 6 rules.'
                  : 'Permanently deletes all trades, rules, and rule check logs for your account.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-loss/40 bg-loss/10 px-3.5 py-2 text-xs font-semibold text-loss transition hover:bg-loss hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {mode === 'DEMO' ? 'Restore Demo Data' : 'Reset All Data'}
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmReset}
        title={mode === 'DEMO' ? 'Restore original demo dataset?' : 'Permanently delete all account data?'}
        description={
          mode === 'DEMO'
            ? 'Any trades or rules you edited inside Demo Mode will be replaced with the fresh 45-trade seed.'
            : 'This wipes every trade, rule, and check record in your database. Export a JSON backup first.'
        }
        confirmLabel={mode === 'DEMO' ? 'Restore Demo' : 'Delete Everything'}
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          void resetAccountData();
        }}
      />
    </div>
  );
}
