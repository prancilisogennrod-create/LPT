import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

interface ErrorBannerProps {
  message: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
  onDismiss?: () => void;
}

export function ErrorBanner({ message, tone = 'info', onDismiss }: ErrorBannerProps) {
  const styles = {
    info: 'bg-[var(--accent-soft)] border-[var(--accent)]/25 text-[var(--accent-text)]',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-100',
    warning: 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/60 dark:border-amber-800 dark:text-amber-100',
    error: 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/60 dark:border-rose-800 dark:text-rose-100',
  };

  const Icon = tone === 'success' ? CheckCircle2 : tone === 'info' ? Info : AlertCircle;

  return (
    <div
      role="status"
      className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${styles[tone]}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="leading-relaxed">{message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="rounded-lg p-1 opacity-75 transition-opacity hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
