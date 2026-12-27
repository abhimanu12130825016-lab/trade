import { useEffect, useRef, useState } from 'react';
import { Download, Eye, EyeOff, X } from 'lucide-react';
import type { AggregateStats, GradeResult } from '../../lib/analytics';
import { formatCurrency, formatPercent, formatProfitFactor, formatR } from '../../lib/format';
import type { BaseCurrency } from '../../types';

interface ScorecardModalProps {
  open: boolean;
  onClose: () => void;
  stats: AggregateStats;
  grade: GradeResult;
  currency: BaseCurrency;
  periodLabel: string;
}

export function ScorecardModal({
  open,
  onClose,
  stats,
  grade,
  currency,
  periodLabel,
}: ScorecardModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hideBalance, setHideBalance] = useState(true);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 960;
    const H = 540;
    canvas.width = W;
    canvas.height = H;

    // Background
    ctx.fillStyle = '#07090F';
    ctx.fillRect(0, 0, W, H);

    // Subtle border frame
    ctx.strokeStyle = '#1F293B';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // Top accent line
    const grad = ctx.createLinearGradient(24, 0, W - 24, 0);
    grad.addColorStop(0, '#06B6D4');
    grad.addColorStop(1, '#10B981');
    ctx.fillStyle = grad;
    ctx.fillRect(24, 24, W - 48, 4);

    // Brand header
    ctx.fillStyle = '#E6EDF3';
    ctx.font = 'bold 28px Inter, sans-serif';
    ctx.fillText('EdgeTerminal', 56, 86);
    ctx.fillStyle = '#06B6D4';
    ctx.font = '600 14px JetBrains Mono, monospace';
    ctx.fillText(`PERFORMANCE SCORECARD · ${periodLabel.toUpperCase()}`, 56, 114);

    // Grade pill
    ctx.fillStyle = '#131926';
    ctx.fillRect(W - 220, 56, 160, 76);
    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(W - 220, 56, 160, 76);
    ctx.fillStyle = '#7D8590';
    ctx.font = '600 11px Inter, sans-serif';
    ctx.fillText('EDGE GRADE', W - 200, 80);
    ctx.fillStyle = '#06B6D4';
    ctx.font = 'bold 34px JetBrains Mono, monospace';
    ctx.fillText(grade.grade, W - 200, 118);

    // Metric grid
    const metrics = [
      {
        label: 'NET RETURN',
        value: hideBalance
          ? formatPercent(stats.netPnlPct, { signed: true })
          : formatCurrency(stats.netPnl, currency, { signed: true }),
        color: stats.netPnl >= 0 ? '#10B981' : '#F43F5E',
      },
      {
        label: 'WIN RATE',
        value: formatPercent(stats.winRate),
        color: '#E6EDF3',
      },
      {
        label: 'PROFIT FACTOR',
        value: formatProfitFactor(stats.profitFactor, stats.profitFactorInfinite),
        color: '#06B6D4',
      },
      {
        label: 'EXPECTANCY (R)',
        value: formatR(stats.expectancyR),
        color: (stats.expectancyR ?? 0) >= 0 ? '#10B981' : '#F43F5E',
      },
      {
        label: 'RULE ADHERENCE',
        value: stats.ruleAdherencePct !== null ? formatPercent(stats.ruleAdherencePct) : '—',
        color: '#F59E0B',
      },
      {
        label: 'MAX DRAWDOWN',
        value: formatPercent(stats.maxDrawdown.maxDrawdownPct),
        color: '#F43F5E',
      },
    ];

    metrics.forEach((m, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = 56 + col * 290;
      const y = 175 + row * 125;
      ctx.fillStyle = '#0D111A';
      ctx.fillRect(x, y, 266, 102);
      ctx.strokeStyle = '#1F293B';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, 266, 102);
      ctx.fillStyle = '#7D8590';
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillText(m.label, x + 22, y + 34);
      ctx.fillStyle = m.color;
      ctx.font = 'bold 30px JetBrains Mono, monospace';
      ctx.fillText(m.value, x + 22, y + 76);
    });

    // Footer
    ctx.fillStyle = '#7D8590';
    ctx.font = '500 12px JetBrains Mono, monospace';
    ctx.fillText(
      `Closed Trades: ${stats.closedTrades} (${stats.wins}W / ${stats.losses}L / ${stats.breakevens}BE)  ·  Deterministic Audit`,
      56,
      476,
    );
  }, [open, stats, grade, currency, periodLabel, hideBalance]);

  if (!open) return null;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `edgeterminal-scorecard-${new Date().toISOString().slice(0, 10)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-hairline bg-panel shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-3">
          <h2 className="text-sm font-bold text-text-primary">Shareable PNG Scorecard</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-text-muted hover:bg-elevated hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <canvas
            ref={canvasRef}
            className="h-auto w-full rounded-xl border border-hairline"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-5 py-3">
          <button
            type="button"
            onClick={() => setHideBalance((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary"
          >
            {hideBalance ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {hideBalance ? 'Privacy On (% only)' : 'Showing $ PnL'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-accent px-4 py-1.5 text-xs font-semibold text-obsidian hover:brightness-110"
          >
            <Download className="h-3.5 w-3.5" />
            Download PNG
          </button>
        </div>
      </div>
    </div>
  );
}
