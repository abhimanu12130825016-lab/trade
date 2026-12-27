import type { LucideIcon } from 'lucide-react';
import { BarChart3 } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

export function EmptyState({
  icon: Icon = BarChart3,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-panel/70 px-6 py-12 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-hairline bg-elevated text-cyan-accent">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-base font-semibold text-text-primary">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-text-muted">{description}</p>
      {(actionLabel || secondaryLabel) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="rounded-lg bg-cyan-accent px-4 py-2 text-sm font-semibold text-obsidian transition hover:brightness-110"
            >
              {actionLabel}
            </button>
          )}
          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              className="rounded-lg border border-hairline bg-elevated px-4 py-2 text-sm font-medium text-text-primary transition hover:border-cyan-accent/50"
            >
              {secondaryLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
