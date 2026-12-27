import { useState } from 'react';
import { Calendar, Filter, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { getActiveFilterCount } from '../../lib/filters';
import { useApp } from '../../state/appStore';
import type {
  AssetClass,
  EmotionTag,
  GroupingInterval,
  RuleFilterStatus,
  TimeframePreset,
  TradeDirection,
  TradeOutcome,
  TradingSession,
} from '../../types';

const PRESETS: Array<{ id: TimeframePreset; label: string }> = [
  { id: 'TODAY', label: 'Today' },
  { id: 'WEEKLY', label: 'Weekly' },
  { id: 'MONTHLY', label: 'Monthly' },
  { id: 'YEARLY', label: 'Yearly' },
  { id: 'ALL', label: 'All Time' },
  { id: 'ROLLING', label: 'Last N' },
  { id: 'CUSTOM_RANGE', label: 'Range' },
];

const ASSET_CLASSES: Array<AssetClass | 'ALL'> = [
  'ALL',
  'FOREX',
  'METALS',
  'CRYPTO',
  'INDICES',
  'STOCKS',
  'FUTURES',
];

const SESSIONS: Array<TradingSession | 'ALL'> = [
  'ALL',
  'Asian',
  'London',
  'New York',
  'Off-Session',
];

const EMOTIONS: Array<EmotionTag | 'ALL'> = [
  'ALL',
  'Calm',
  'Confident',
  'Disciplined',
  'Anxious',
  'FOMO',
  'Revenge',
  'Greedy',
  'Hesitant',
];

export function GlobalFilterBar() {
  const { filters, setFilters, resetFilters, trades, filteredTrades } = useApp();
  const [expanded, setExpanded] = useState(false);
  const activeCount = getActiveFilterCount(filters);

  return (
    <div className="border-b border-hairline bg-panel/80 px-3 py-2.5 backdrop-blur-sm sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Timeframe presets */}
        <div className="flex max-w-full items-center gap-1 overflow-x-auto pb-0.5">
          {PRESETS.map((p) => {
            const active = filters.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, preset: p.id }))}
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-cyan-accent/15 text-cyan-accent ring-1 ring-cyan-accent/40'
                    : 'text-text-muted hover:bg-elevated hover:text-text-primary'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-2">
          <span className="tabular-nums-mono hidden text-[11px] text-text-muted sm:inline">
            {filteredTrades.length}/{trades.length} trades
          </span>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              expanded || activeCount > 0
                ? 'border-cyan-accent/40 bg-cyan-accent/10 text-cyan-accent'
                : 'border-hairline bg-elevated text-text-muted hover:text-text-primary'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filters</span>
            {activeCount > 0 && (
              <span className="tabular-nums-mono rounded bg-cyan-accent px-1.5 py-0 text-[10px] font-bold text-obsidian">
                {activeCount}
              </span>
            )}
          </button>
          {(activeCount > 0 || filters.preset !== 'ALL') && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-md border border-hairline bg-elevated px-2 py-1 text-xs text-text-muted transition hover:text-text-primary"
              title="Reset filters"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Conditional rolling / custom range row */}
      {(filters.preset === 'ROLLING' || filters.preset === 'CUSTOM_RANGE') && (
        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-hairline/70 pt-2 text-xs">
          <Calendar className="h-3.5 w-3.5 text-cyan-accent" />
          {filters.preset === 'ROLLING' ? (
            <>
              <span className="text-text-muted">Rolling last</span>
              <input
                type="number"
                min={1}
                max={3650}
                value={filters.rollingDays}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    rollingDays: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className="tabular-nums-mono w-16 rounded-md border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
              />
              <span className="text-text-muted">days</span>
              <div className="ml-2 flex items-center gap-1">
                {[7, 14, 30, 90].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, rollingDays: d }))}
                    className={`tabular-nums-mono rounded border px-1.5 py-0.5 text-[11px] ${
                      filters.rollingDays === d
                        ? 'border-cyan-accent/50 bg-cyan-accent/15 text-cyan-accent'
                        : 'border-hairline bg-elevated text-text-muted hover:text-text-primary'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-1">
                <span className="text-text-muted">Group:</span>
                {(['DAILY', 'WEEKLY', 'MONTHLY'] as GroupingInterval[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, grouping: g }))}
                    className={`rounded px-2 py-0.5 text-[11px] ${
                      filters.grouping === g
                        ? 'bg-elevated text-cyan-accent ring-1 ring-cyan-accent/40'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    {g[0] + g.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-text-muted">
                <span>From</span>
                <input
                  type="date"
                  value={filters.customFrom ?? ''}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, customFrom: e.target.value || null }))
                  }
                  className="tabular-nums-mono rounded-md border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-1.5 text-text-muted">
                <span>To</span>
                <input
                  type="date"
                  value={filters.customTo ?? ''}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, customTo: e.target.value || null }))
                  }
                  className="tabular-nums-mono rounded-md border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* Secondary filter chips */}
      {expanded && (
        <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-hairline/70 pt-2.5 sm:grid-cols-4 lg:grid-cols-8">
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-medium uppercase tracking-wider text-text-muted">
              Instrument
            </label>
            <input
              type="text"
              placeholder="e.g. XAUUSD"
              value={filters.instrument}
              onChange={(e) => setFilters((prev) => ({ ...prev, instrument: e.target.value }))}
              className="rounded-md border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary placeholder:text-text-muted/60 focus:border-cyan-accent focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-medium uppercase tracking-wider text-text-muted">
              Asset Class
            </label>
            <select
              value={filters.assetClass}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, assetClass: e.target.value as AssetClass | 'ALL' }))
              }
              className="rounded-md border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
            >
              {ASSET_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c === 'ALL' ? 'All Classes' : c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-medium uppercase tracking-wider text-text-muted">
              Direction
            </label>
            <select
              value={filters.direction}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, direction: e.target.value as TradeDirection | 'ALL' }))
              }
              className="rounded-md border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
            >
              <option value="ALL">Both</option>
              <option value="LONG">LONG</option>
              <option value="SHORT">SHORT</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-medium uppercase tracking-wider text-text-muted">
              Outcome
            </label>
            <select
              value={filters.outcome}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, outcome: e.target.value as TradeOutcome | 'ALL' }))
              }
              className="rounded-md border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
            >
              <option value="ALL">All</option>
              <option value="WIN">WIN</option>
              <option value="LOSS">LOSS</option>
              <option value="BE">BE</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-medium uppercase tracking-wider text-text-muted">
              Setup
            </label>
            <input
              type="text"
              placeholder="e.g. Breakout"
              value={filters.setupTag}
              onChange={(e) => setFilters((prev) => ({ ...prev, setupTag: e.target.value }))}
              className="rounded-md border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary placeholder:text-text-muted/60 focus:border-cyan-accent focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-medium uppercase tracking-wider text-text-muted">
              Session
            </label>
            <select
              value={filters.session}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, session: e.target.value as TradingSession | 'ALL' }))
              }
              className="rounded-md border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
            >
              {SESSIONS.map((s) => (
                <option key={s} value={s}>
                  {s === 'ALL' ? 'All Sessions' : s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-medium uppercase tracking-wider text-text-muted">
              Emotion
            </label>
            <select
              value={filters.emotion}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, emotion: e.target.value as EmotionTag | 'ALL' }))
              }
              className="rounded-md border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
            >
              {EMOTIONS.map((em) => (
                <option key={em} value={em}>
                  {em === 'ALL' ? 'All Emotions' : em}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-medium uppercase tracking-wider text-text-muted">
              <span className="inline-flex items-center gap-1">
                <Filter className="h-2.5 w-2.5" /> Rules
              </span>
            </label>
            <select
              value={filters.ruleStatus}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, ruleStatus: e.target.value as RuleFilterStatus }))
              }
              className="rounded-md border border-hairline bg-obsidian px-2 py-1 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
            >
              <option value="ALL">All</option>
              <option value="ALL_FOLLOWED">All Followed</option>
              <option value="RULE_BROKEN">Rule Broken</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
