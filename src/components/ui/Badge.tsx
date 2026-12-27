import type { ReactNode } from 'react';

type BadgeTone = 'profit' | 'loss' | 'cyan' | 'amber' | 'neutral';

const TONE_CLASSES: Record<BadgeTone, string> = {
  profit: 'border-profit/30 bg-profit/10 text-profit',
  loss: 'border-loss/30 bg-loss/10 text-loss',
  cyan: 'border-cyan-accent/30 bg-cyan-accent/10 text-cyan-accent',
  amber: 'border-amber-warn/30 bg-amber-warn/10 text-amber-warn',
  neutral: 'border-hairline bg-elevated text-text-muted',
};

export function Badge({
  children,
  tone = 'neutral',
  mono = false,
  className = '',
}: {
  children: ReactNode;
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${TONE_CLASSES[tone]} ${mono ? 'tabular-nums-mono' : ''} ${className}`}
    >
      {children}
    </span>
  );
}
