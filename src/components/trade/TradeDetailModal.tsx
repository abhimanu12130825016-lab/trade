import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  Ban,
  Check,
  Copy,
  Edit3,
  Maximize2,
  Minus,
  Trash2,
  X,
} from 'lucide-react';
import {
  classifyOutcome,
  getTradePlannedRR,
  getTradeRealizedR,
} from '../../lib/analytics';
import { formatCurrency, formatPrice, formatR } from '../../lib/format';
import { useApp } from '../../state/appStore';
import type { Trade } from '../../types';
import { Badge } from '../ui/Badge';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface TradeDetailModalProps {
  trade: Trade | null;
  onClose: () => void;
}

export function TradeDetailModal({ trade, onClose }: TradeDetailModalProps) {
  const { profile, rules, tradeRuleChecks, openEditTradeDrawer, saveTrade, deleteTrade } = useApp();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  if (!trade) return null;

  const currency = profile?.baseCurrency ?? 'USD';
  const beTol = profile?.beToleranceUsd ?? 2;
  const outcome = trade.status === 'CLOSED' ? classifyOutcome(trade.netPnl, beTol) : null;
  const plannedRR = getTradePlannedRR(trade);
  const realizedR = getTradeRealizedR(trade);
  const checks = tradeRuleChecks.filter((c) => c.tradeId === trade.id);

  // Price ladder positioning
  const prices = [
    trade.stopLoss,
    trade.entryPrice,
    ...(trade.takeProfit !== null ? [trade.takeProfit] : []),
    ...(trade.exitLegs?.length
      ? trade.exitLegs.map((leg) => leg.price)
      : trade.exitPrice !== null
        ? [trade.exitPrice]
        : []),
  ];
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const span = Math.max(0.000001, maxP - minP);
  const pct = (p: number) => Math.max(0, Math.min(100, ((p - minP) / span) * 100));

  const handleDuplicate = async () => {
    await saveTrade({
      instrument: trade.instrument,
      assetClass: trade.assetClass,
      direction: trade.direction,
      entryPrice: trade.entryPrice,
      stopLoss: trade.stopLoss,
      takeProfit: trade.takeProfit,
      exitPrice: trade.exitPrice,
      exitLegs: trade.exitLegs,
      quantity: trade.quantity,
      contractMultiplier: trade.contractMultiplier,
      fees: trade.fees,
      initialRiskUsd: trade.initialRiskUsd,
      manualPnlOverride: trade.manualPnlOverride,
      status: trade.status,
      openedAt: new Date().toISOString(),
      closedAt: trade.status === 'CLOSED' ? new Date().toISOString() : null,
      session: trade.session,
      setupTag: trade.setupTag,
      emotion: trade.emotion,
      confidence: trade.confidence,
      screenshotUrl: trade.screenshotUrl,
      notesEntry: trade.notesEntry,
      notesReview: trade.notesReview,
      ruleChecks: checks.map((c) => ({ ruleId: c.ruleId, status: c.status })),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-hairline bg-panel shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-hairline px-5 py-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="tabular-nums-mono text-lg font-bold text-text-primary">
                {trade.instrument}
              </h2>
              <Badge tone={trade.direction === 'LONG' ? 'profit' : 'loss'}>
                {trade.direction}
              </Badge>
              {outcome ? (
                <Badge tone={outcome === 'WIN' ? 'profit' : outcome === 'LOSS' ? 'loss' : 'neutral'}>
                  {outcome}
                </Badge>
              ) : (
                <Badge tone="cyan">OPEN</Badge>
              )}
              <Badge tone="neutral">{trade.session}</Badge>
            </div>
            <p className="tabular-nums-mono text-[11px] text-text-muted">
              {format(parseISO(trade.openedAt), 'MMM d, yyyy · HH:mm')}
              {trade.closedAt ? ` → ${format(parseISO(trade.closedAt), 'HH:mm')}` : ''}
              {trade.setupTag ? ` · ${trade.setupTag}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-text-muted hover:bg-elevated hover:text-text-primary"
            aria-label="Close trade detail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* KPI Row */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-hairline bg-elevated/60 p-3">
              <div className="text-[10px] uppercase tracking-wider text-text-muted">Net PnL</div>
              <div
                className={`tabular-nums-mono mt-0.5 text-base font-bold ${
                  trade.netPnl > 0 ? 'text-profit' : trade.netPnl < 0 ? 'text-loss' : 'text-text-primary'
                }`}
              >
                {trade.status === 'CLOSED'
                  ? formatCurrency(trade.netPnl, currency, { signed: true })
                  : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-hairline bg-elevated/60 p-3">
              <div className="text-[10px] uppercase tracking-wider text-text-muted">
                Weighted Realized R
              </div>
              <div className="tabular-nums-mono mt-0.5 text-base font-bold text-text-primary">
                {formatR(realizedR)}
              </div>
            </div>
            <div className="rounded-xl border border-hairline bg-elevated/60 p-3">
              <div className="text-[10px] uppercase tracking-wider text-text-muted">Planned R:R</div>
              <div className="tabular-nums-mono mt-0.5 text-base font-bold text-cyan-accent">
                {plannedRR !== null ? `1 : ${plannedRR.toFixed(2)}` : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-hairline bg-elevated/60 p-3">
              <div className="text-[10px] uppercase tracking-wider text-text-muted">Size / Fees</div>
              <div className="tabular-nums-mono mt-0.5 text-sm font-semibold text-text-primary">
                {trade.quantity} × {trade.contractMultiplier}
              </div>
              <div className="tabular-nums-mono text-[10px] text-text-muted">
                Fees: {formatCurrency(trade.fees, currency)}
              </div>
            </div>
          </div>

          {/* Price Ladder Visualization */}
          <div className="rounded-xl border border-hairline bg-obsidian p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-text-primary">Price Execution Ladder</span>
              <span className="text-[10px] text-text-muted">SL → Entry → Exit / TP</span>
            </div>
            <div className="relative my-6 h-2 rounded-full bg-elevated">
              {[
                { label: 'SL', price: trade.stopLoss, color: 'bg-loss text-loss' },
                { label: 'ENTRY', price: trade.entryPrice, color: 'bg-cyan-accent text-cyan-accent' },
                ...(trade.exitLegs?.length
                  ? trade.exitLegs.map((leg, legIndex) => ({
                      label: `EXIT ${legIndex + 1}`,
                      price: leg.price,
                      color: 'bg-text-primary text-text-primary',
                    }))
                  : trade.exitPrice !== null
                    ? [{ label: 'EXIT', price: trade.exitPrice, color: 'bg-text-primary text-text-primary' }]
                    : []),
                ...(trade.takeProfit !== null
                  ? [{ label: 'TP', price: trade.takeProfit, color: 'bg-profit text-profit' }]
                  : []),
              ].map((marker, idx) => (
                <div
                  key={`${marker.label}-${idx}`}
                  style={{ left: `${pct(marker.price)}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                >
                  <div className={`h-4 w-4 rounded-full border-2 border-obsidian ${marker.color.split(' ')[0]}`} />
                  <div
                    className={`tabular-nums-mono absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-bold ${
                      idx % 2 === 0 ? '-top-5' : 'top-5'
                    } ${marker.color.split(' ')[1]}`}
                  >
                    {marker.label} {formatPrice(marker.price, trade.instrument)}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-8 grid grid-cols-2 gap-2 border-t border-hairline pt-2.5 text-[11px] sm:grid-cols-4">
              <div>
                <span className="text-text-muted">Entry:</span>{' '}
                <span className="tabular-nums-mono text-text-primary">
                  {formatPrice(trade.entryPrice, trade.instrument)}
                </span>
              </div>
              <div>
                <span className="text-text-muted">SL:</span>{' '}
                <span className="tabular-nums-mono text-loss">
                  {formatPrice(trade.stopLoss, trade.instrument)}
                </span>
              </div>
              <div>
                <span className="text-text-muted">TP:</span>{' '}
                <span className="tabular-nums-mono text-profit">
                  {formatPrice(trade.takeProfit, trade.instrument)}
                </span>
              </div>
              <div>
                <span className="text-text-muted">Avg Exit:</span>{' '}
                <span className="tabular-nums-mono text-text-primary">
                  {formatPrice(trade.exitPrice, trade.instrument)}
                </span>
              </div>
            </div>
            {trade.exitLegs && trade.exitLegs.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-hairline pt-3">
                <div className="grid grid-cols-[1fr_1fr_1fr] text-[10px] uppercase tracking-wider text-text-muted">
                  <span>Exit fill</span>
                  <span>Quantity @ price</span>
                  <span className="text-right">Gross PnL</span>
                </div>
                {trade.exitLegs.map((leg, index) => {
                  const grossPnl =
                    (trade.direction === 'LONG'
                      ? leg.price - trade.entryPrice
                      : trade.entryPrice - leg.price) *
                    leg.quantity *
                    trade.contractMultiplier;
                  return (
                    <div
                      key={`${leg.quantity}-${leg.price}-${index}`}
                      className="grid grid-cols-[1fr_1fr_1fr] text-[11px]"
                    >
                      <span className="text-text-primary">Exit {index + 1}</span>
                      <span className="tabular-nums-mono text-text-primary">
                        {leg.quantity} @ {formatPrice(leg.price, trade.instrument)}
                      </span>
                      <span className={`tabular-nums-mono text-right ${grossPnl >= 0 ? 'text-profit' : 'text-loss'}`}>
                        {formatCurrency(grossPnl, currency, { signed: true })}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Psychology & Notes */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-hairline bg-elevated/40 p-3.5">
              <div className="text-[11px] font-semibold text-text-primary">Entry Thesis</div>
              <p className="mt-1 text-xs leading-relaxed text-text-muted">
                {trade.notesEntry || 'No entry notes recorded.'}
              </p>
              <div className="mt-2.5 flex items-center gap-2 text-[11px]">
                <Badge tone="neutral">{trade.emotion}</Badge>
                <span className="tabular-nums-mono text-text-muted">
                  Confidence {trade.confidence}/5
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-hairline bg-elevated/40 p-3.5">
              <div className="text-[11px] font-semibold text-text-primary">Post-Trade Review</div>
              <p className="mt-1 text-xs leading-relaxed text-text-muted">
                {trade.notesReview || 'No review notes recorded.'}
              </p>
            </div>
          </div>

          {/* Rule breakdown */}
          {checks.length > 0 && (
            <div className="rounded-xl border border-hairline bg-elevated/40 p-3.5">
              <div className="mb-2 text-[11px] font-semibold text-text-primary">
                Rule Compliance Breakdown
              </div>
              <div className="space-y-1.5">
                {checks.map((c) => {
                  const rule = rules.find((r) => r.id === c.ruleId);
                  if (!rule) return null;
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-hairline bg-obsidian/70 px-3 py-1.5 text-xs"
                    >
                      <span className="text-text-primary">{rule.title}</span>
                      <Badge
                        tone={
                          c.status === 'FOLLOWED'
                            ? 'profit'
                            : c.status === 'BROKEN'
                              ? 'loss'
                              : 'neutral'
                        }
                      >
                        {c.status === 'FOLLOWED' ? (
                          <Check className="h-3 w-3" />
                        ) : c.status === 'BROKEN' ? (
                          <Ban className="h-3 w-3" />
                        ) : (
                          <Minus className="h-3 w-3" />
                        )}
                        {c.status}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Screenshot */}
          {trade.screenshotUrl && (
            <div className="rounded-xl border border-hairline bg-obsidian p-2">
              <div className="relative overflow-hidden rounded-lg">
                <img
                  src={trade.screenshotUrl}
                  alt={`${trade.instrument} chart`}
                  className="max-h-72 w-full cursor-zoom-in rounded-lg object-contain"
                  onClick={() => setZoomed(true)}
                />
                <button
                  type="button"
                  onClick={() => setZoomed(true)}
                  className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-obsidian/80 px-2 py-1 text-[10px] text-text-primary hover:bg-obsidian"
                >
                  <Maximize2 className="h-3 w-3" /> Zoom
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-panel px-5 py-3">
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-loss/40 bg-loss/10 px-3 py-1.5 text-xs font-medium text-loss transition hover:bg-loss hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDuplicate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition hover:border-cyan-accent/50"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                openEditTradeDrawer(trade);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-accent px-3.5 py-1.5 text-xs font-semibold text-obsidian transition hover:brightness-110"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Trade
            </button>
          </div>
        </div>
      </div>

      {/* Screenshot zoom lightbox */}
      {zoomed && trade.screenshotUrl && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/95 p-4"
          onClick={() => setZoomed(false)}
        >
          <img
            src={trade.screenshotUrl}
            alt="Zoomed chart"
            className="max-h-full max-w-full rounded-lg object-contain"
          />
          <button
            type="button"
            onClick={() => setZoomed(false)}
            className="fixed top-4 right-4 rounded-full bg-panel p-2 text-text-primary"
            aria-label="Close zoom"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${trade.instrument} trade?`}
        description="This permanently removes the trade and its associated rule check records."
        confirmLabel="Delete Trade"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteTrade(trade.id).then(onClose);
        }}
      />
    </div>
  );
}
