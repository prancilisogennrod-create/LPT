import type { ExamAttempt } from '../types/models';

/**
 * Sort attempts strictly NEWEST FIRST by ISO timestamp.
 */
export function sortAttemptsNewestFirst(attempts: ExamAttempt[]): ExamAttempt[] {
  return [...attempts].sort((a, b) => {
    const ta = new Date(a.completedAt).getTime();
    const tb = new Date(b.completedAt).getTime();
    return tb - ta;
  });
}

export function sortByNewest<T extends { createdAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function daysUntilDate(targetIso: string): number {
  const target = new Date(targetIso);
  if (Number.isNaN(target.getTime())) return 0;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diffDays = Math.ceil((startOfTarget - startOfToday) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatShortDateNoYear(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatMonthYear(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'September 2027';
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function computeNextStreak(lastStudyDate: string | null, currentStreak: number): {
  streakDays: number;
  lastStudyDate: string;
} {
  const today = todayKey();
  if (lastStudyDate === today) {
    return { streakDays: Math.max(1, currentStreak), lastStudyDate: today };
  }
  if (!lastStudyDate) {
    return { streakDays: 1, lastStudyDate: today };
  }
  const last = new Date(lastStudyDate + 'T00:00:00');
  const now = new Date(today + 'T00:00:00');
  const diffDays = Math.round((now.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) {
    return { streakDays: Math.max(1, currentStreak + 1), lastStudyDate: today };
  }
  return { streakDays: 1, lastStudyDate: today };
}
