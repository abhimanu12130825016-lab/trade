import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Settings, Terminal } from 'lucide-react';
import { getSupabaseClient, getStoredSupabaseConfig, saveSupabaseConfig } from '../lib/supabase';
import { useApp } from '../state/appStore';

type AuthTab = 'SIGN_IN' | 'SIGN_UP' | 'RESET';

export function AuthPage() {
  const { isSupabaseReady, launchDemoMode } = useApp();
  const navigate = useNavigate();
  const [tab, setTab] = useState<AuthTab>('SIGN_IN');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const [showConfig, setShowConfig] = useState(false);
  const storedConfig = getStoredSupabaseConfig();
  const [configUrl, setConfigUrl] = useState(storedConfig.url);
  const [configKey, setConfigKey] = useState(storedConfig.anonKey);

  const handleSaveConfig = (e: FormEvent) => {
    e.preventDefault();
    saveSupabaseConfig(configUrl, configKey);
    setShowConfig(false);
    setMessage({
      type: 'success',
      text: 'Supabase credentials saved successfully. Connection updated!',
    });
    window.location.reload();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const client = getSupabaseClient();
    if (!client) {
      setMessage({
        type: 'error',
        text: 'Supabase env keys are not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env or use Demo Mode.',
      });
      return;
    }

    setBusy(true);
    setMessage(null);
    try {
      if (tab === 'SIGN_IN') {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate('/');
      } else if (tab === 'SIGN_UP') {
        const { error } = await client.auth.signUp({
          email,
          password,
          options: { data: { display_name: displayName || email.split('@')[0] } },
        });
        if (error) throw error;
        setMessage({
          type: 'success',
          text: 'Account created! Check your email to confirm (or sign in directly if email confirmation is disabled).',
        });
      } else {
        const { error } = await client.auth.resetPasswordForEmail(email);
        if (error) throw error;
        setMessage({
          type: 'success',
          text: 'Password reset link sent to your email address.',
        });
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Authentication failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-obsidian px-4 py-10 terminal-grid">
      <div className="w-full max-w-md">
        <Link
          to="/"
          className="mb-4 inline-flex items-center gap-1.5 text-xs text-text-muted transition hover:text-text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Landing
        </Link>

        <div className="rounded-2xl border border-hairline bg-panel p-6 shadow-2xl">
          <div className="mb-5 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-accent/40 bg-cyan-accent/10 text-cyan-accent">
              <Terminal className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-bold text-text-primary">
                Edge<span className="text-cyan-accent">Terminal</span> Access
              </h1>
              <p className="text-[11px] text-text-muted">Multi-user journal with Supabase RLS</p>
            </div>
          </div>

          {!isSupabaseReady && (
            <div className="mb-4 rounded-lg border border-amber-warn/30 bg-amber-warn/10 p-3 text-xs text-amber-warn">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">Supabase Not Connected</p>
                  <p className="mt-1 text-[11px] text-text-primary/80">
                    Set <code className="rounded bg-obsidian px-1 py-0.5">VITE_SUPABASE_URL</code> and{' '}
                    <code className="rounded bg-obsidian px-1 py-0.5">VITE_SUPABASE_ANON_KEY</code> in
                    your <code className="rounded bg-obsidian px-1 py-0.5">.env</code> file, configure them below, or use Demo Mode.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConfig(!showConfig)}
                  className="shrink-0 rounded bg-amber-warn/20 px-2 py-1 text-[11px] font-semibold text-amber-warn transition hover:bg-amber-warn/30"
                >
                  <Settings className="inline h-3 w-3 mr-1" />
                  {showConfig ? 'Hide Setup' : 'Configure'}
                </button>
              </div>

              {showConfig && (
                <form onSubmit={handleSaveConfig} className="mt-3 space-y-2 border-t border-amber-warn/20 pt-3">
                  <div>
                    <label className="block text-[11px] font-medium text-text-primary">Supabase URL</label>
                    <input
                      type="text"
                      required
                      value={configUrl}
                      onChange={(e) => setConfigUrl(e.target.value)}
                      placeholder="https://xyz.supabase.co"
                      className="w-full rounded border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-text-primary">Supabase Anon / Publishable Key</label>
                    <input
                      type="password"
                      required
                      value={configKey}
                      onChange={(e) => setConfigKey(e.target.value)}
                      placeholder="eyJ..."
                      className="w-full rounded border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded bg-cyan-accent py-1.5 text-xs font-semibold text-obsidian transition hover:brightness-110"
                  >
                    Save &amp; Connect Supabase
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Tabs */}
          <div className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-obsidian p-1">
            {(
              [
                { id: 'SIGN_IN', label: 'Sign In' },
                { id: 'SIGN_UP', label: 'Sign Up' },
                { id: 'RESET', label: 'Reset' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setMessage(null);
                }}
                className={`rounded-md py-1.5 text-xs font-medium transition ${
                  tab === t.id
                    ? 'bg-elevated text-cyan-accent ring-1 ring-cyan-accent/30'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {message && (
            <div
              className={`mb-4 flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
                message.type === 'error'
                  ? 'border-loss/40 bg-loss/10 text-loss'
                  : 'border-profit/40 bg-profit/10 text-profit'
              }`}
            >
              {message.type === 'error' ? (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            {tab === 'SIGN_UP' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-text-muted">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-text-primary focus:border-cyan-accent focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-text-muted">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="trader@domain.com"
                className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-text-primary focus:border-cyan-accent focus:outline-none"
              />
            </div>

            {tab !== 'RESET' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-text-muted">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-text-primary focus:border-cyan-accent focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-cyan-accent py-2.5 text-sm font-semibold text-obsidian transition hover:brightness-110 disabled:opacity-50"
            >
              {busy
                ? 'Please wait…'
                : tab === 'SIGN_IN'
                  ? 'Sign In'
                  : tab === 'SIGN_UP'
                    ? 'Create Account'
                    : 'Send Reset Link'}
            </button>
          </form>

          <div className="mt-5 border-t border-hairline pt-4">
            <button
              type="button"
              onClick={() => {
                void launchDemoMode();
                navigate('/');
              }}
              className="w-full rounded-lg border border-hairline bg-elevated py-2 text-xs font-medium text-text-primary transition hover:border-cyan-accent/50"
            >
              Explore Instant Demo Mode (45 Sample Trades)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
