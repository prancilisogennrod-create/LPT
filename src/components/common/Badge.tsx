import type { ReactNode } from 'react';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import type { DifficultyTier, SubjectScope } from '../../types/models';

export function TierBadge({ tier }: { tier: DifficultyTier }) {
  const styles: Record<DifficultyTier, string> = {
    'Actual LET':
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/70',
    Topnotcher:
      'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800/70',
    HOTS:
      'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/70',
  };
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${styles[tier]}`}>
      {tier}
    </span>
  );
}

export function SubjectBadge({ subject, label }: { subject: SubjectScope; label?: string }) {
  const styles: Record<SubjectScope, string> = {
    GenEd: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/50 dark:text-teal-200 dark:border-teal-800/70',
    ProfEd: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800/70',
    Major: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/70',
    Mixed: 'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-200 dark:border-stone-700',
  };
  const defaultLabel = subject === 'GenEd' ? 'Gen Ed' : subject === 'ProfEd' ? 'Prof Ed' : subject;
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${styles[subject]}`}>
      {label ?? defaultLabel}
    </span>
  );
}

export function StatusBadge({ passed, goalPercent }: { passed: boolean; goalPercent?: number }) {
  if (passed) {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200">
        <CheckCircle2 className="h-3 w-3" />
        {goalPercent ? `Passed ≥ ${goalPercent}%` : 'Passed'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
      <RefreshCw className="h-3 w-3" />
      Retake Needed
    </span>
  );
}

export function SoftPill({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] ${className}`}
    >
      {children}
    </span>
  );
}
