import { useEffect } from 'react';
import { Trash2, X } from 'lucide-react';

export interface ConfirmDialogAction {
  label: string;
  onClick: () => void | Promise<void>;
  variant?: 'danger' | 'secondary' | 'primary';
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  note?: string;
  cancelLabel?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm?: () => void | Promise<void>;
  actions?: ConfirmDialogAction[];
  busy?: boolean;
}

export function ConfirmDialog({
  open,
  title,
  description,
  note,
  cancelLabel = 'Cancel',
  confirmLabel = 'Delete',
  onCancel,
  onConfirm,
  actions,
  busy = false,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const isMultiAction = Array.isArray(actions) && actions.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="w-full max-w-sm rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              <Trash2 className="h-4 w-4" />
            </div>
            <h2
              id="confirm-dialog-title"
              className="text-base font-bold text-[var(--text-primary)] leading-snug"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="shrink-0 rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          {description}
        </p>
        {note && (
          <p className="mt-2 rounded-2xl bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-muted)]">
            {note}
          </p>
        )}

        {isMultiAction ? (
          <div className="mt-5 flex flex-col gap-2">
            {actions.map((action) => {
              const cls =
                action.variant === 'danger'
                  ? 'bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
                  : action.variant === 'primary'
                    ? 'bg-[var(--accent)] text-[var(--accent-on)] hover:bg-[var(--accent-hover)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface)]';
              return (
                <button
                  key={action.label}
                  type="button"
                  disabled={busy}
                  onClick={() => void action.onClick()}
                  className={`min-h-[42px] w-full rounded-full px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-60 ${cls}`}
                >
                  {action.label}
                </button>
              );
            })}
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="min-h-[40px] w-full rounded-full border border-[var(--border-hairline)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-60"
            >
              {cancelLabel}
            </button>
          </div>
        ) : (
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="min-h-[42px] flex-1 rounded-full border border-[var(--border-hairline)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-60"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onConfirm?.()}
              className="min-h-[42px] flex-1 rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {confirmLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
