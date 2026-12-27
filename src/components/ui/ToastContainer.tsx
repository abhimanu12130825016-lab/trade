import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useApp } from '../../state/appStore';

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-3 bottom-20 z-[80] flex max-w-sm flex-col gap-2 sm:right-5 sm:bottom-5">
      {toasts.map((t) => {
        const Icon =
          t.tone === 'success' ? CheckCircle2 : t.tone === 'error' ? XCircle : Info;
        const borderClass =
          t.tone === 'success'
            ? 'border-profit/40 text-profit'
            : t.tone === 'error'
              ? 'border-loss/40 text-loss'
              : 'border-cyan-accent/40 text-cyan-accent';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-lg border bg-elevated px-3.5 py-2.5 text-xs text-text-primary shadow-xl ${borderClass}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1 text-text-primary">{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded p-0.5 text-text-muted hover:text-text-primary"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
