import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  History,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Plus,
  Settings,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useApp } from '../../state/appStore';
import { GlobalFilterBar } from './GlobalFilterBar';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { to: '/history', label: 'History', shortLabel: 'Trades', icon: History },
  { to: '/rules', label: 'Rules', shortLabel: 'Rules', icon: ShieldCheck },
  { to: '/analytics', label: 'Analytics', shortLabel: 'Stats', icon: BarChart3 },
  { to: '/insights', label: 'Insights', shortLabel: 'Edge', icon: Lightbulb },
];

const SHOW_FILTER_BAR_PATHS = new Set(['/', '/history', '/rules', '/analytics', '/insights']);

export function AppShell({ children }: { children: ReactNode }) {
  const {
    mode,
    profile,
    openNewTradeDrawer,
    closeTradeDrawer,
    exitDemoMode,
    signOut,
  } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Global keyboard shortcuts: N (new trade), / (focus search on history), Esc (close drawer)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        closeTradeDrawer();
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openNewTradeDrawer();
      } else if (e.key === '/') {
        e.preventDefault();
        if (location.pathname !== '/history') {
          navigate('/history');
          window.setTimeout(() => {
            document.getElementById('history-search-input')?.focus();
          }, 80);
        } else {
          document.getElementById('history-search-input')?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openNewTradeDrawer, closeTradeDrawer, location.pathname, navigate]);

  const showFilterBar = SHOW_FILTER_BAR_PATHS.has(location.pathname);

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-obsidian text-text-primary">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-hairline bg-panel transition-all duration-200 md:flex ${
          collapsed ? 'w-16' : 'w-56'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-hairline px-3">
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-accent/40 bg-cyan-accent/10 text-cyan-accent">
              <Terminal className="h-4 w-4" />
            </div>
            {!collapsed && (
              <div className="leading-tight">
                <div className="text-sm font-bold tracking-tight text-text-primary">
                  Edge<span className="text-cyan-accent">Terminal</span>
                </div>
                <div className="text-[10px] uppercase tracking-widest text-text-muted">
                  {mode === 'DEMO' ? 'Demo Mode' : 'Live Journal'}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-1 text-text-muted transition hover:bg-elevated hover:text-text-primary"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <div className="p-2.5">
          <button
            type="button"
            onClick={openNewTradeDrawer}
            className={`flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-accent py-2 text-xs font-semibold text-obsidian transition hover:brightness-110 ${
              collapsed ? 'px-0' : 'px-3'
            }`}
            title="Log Trade (Shortcut: N)"
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!collapsed && (
              <>
                <span>Log Trade</span>
                <kbd className="ml-auto rounded bg-obsidian/20 px-1.5 py-0.5 text-[10px] font-bold">
                  N
                </kbd>
              </>
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-2 py-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                  isActive
                    ? 'border border-cyan-accent/30 bg-cyan-accent/10 text-cyan-accent'
                    : 'border border-transparent text-text-muted hover:bg-elevated hover:text-text-primary'
                }`
              }
              title={label}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-1 border-t border-hairline p-2">
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                isActive
                  ? 'border border-cyan-accent/30 bg-cyan-accent/10 text-cyan-accent'
                  : 'border border-transparent text-text-muted hover:bg-elevated hover:text-text-primary'
              }`
            }
            title="Settings"
          >
            <Settings className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Settings</span>}
          </NavLink>
          <button
            type="button"
            onClick={() => (mode === 'DEMO' ? exitDemoMode() : void signOut())}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-text-muted transition hover:bg-elevated hover:text-loss"
            title={mode === 'DEMO' ? 'Exit Demo Mode' : 'Sign Out'}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{mode === 'DEMO' ? 'Exit Demo' : 'Sign Out'}</span>}
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-hairline bg-panel/90 px-3 backdrop-blur-md sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-cyan-accent/40 bg-cyan-accent/10 text-cyan-accent md:hidden">
              <Terminal className="h-3.5 w-3.5" />
            </div>
            <span className="truncate text-sm font-semibold text-text-primary md:hidden">
              Edge<span className="text-cyan-accent">Terminal</span>
            </span>
            {mode === 'DEMO' && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-warn/40 bg-amber-warn/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-warn">
                <Activity className="h-2.5 w-2.5" />
                Demo
              </span>
            )}
            <span className="hidden truncate text-xs text-text-muted md:inline">
              {profile?.displayName ?? 'Trader'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <NavLink
              to="/settings"
              className="rounded-lg border border-hairline bg-elevated p-1.5 text-text-muted transition hover:text-text-primary md:hidden"
              aria-label="Account settings"
            >
              <Settings className="h-4 w-4" />
            </NavLink>
            <button
              type="button"
              onClick={openNewTradeDrawer}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-cyan-accent px-3 py-1.5 text-xs font-semibold text-obsidian transition hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Log Trade</span>
            </button>
          </div>
        </header>

        {showFilterBar && <GlobalFilterBar />}

        <main className="min-w-0 flex-1 px-3 py-4 pb-24 sm:px-5 md:pb-8">{children}</main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        className="fixed right-0 bottom-0 left-0 z-40 flex items-center justify-around border-t border-hairline bg-panel/95 px-1 py-1.5 backdrop-blur-md md:hidden"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map(({ to, shortLabel, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1 text-[10px] font-medium transition ${
                isActive ? 'text-cyan-accent' : 'text-text-muted'
              }`
            }
          >
            <Icon className="h-4 w-4" />
            <span>{shortLabel}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
