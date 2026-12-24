import { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Calendar,
  Flame,
  Folder,
  Lock,
  Play,
  Plus,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { ExamDeck } from '../types/models';
import { useAppStore } from '../store/useAppStore';
import {
  calcAveragePercent,
  calcPercent,
  calcSubjectAverage,
  countPendingRetakes,
  getActiveMistakes,
  getReadinessStatus,
  getTopCompetencies,
} from '../utils/scoring';
import { daysUntilDate, formatShortDate, formatTimer, sortAttemptsNewestFirst } from '../utils/dates';
import { getDailyConcept } from '../data/seedData';
import { AvatarBadge } from '../components/common/AvatarBadge';
import { ReadinessRing } from '../components/common/ReadinessRing';
import { SoftPill, StatusBadge, SubjectBadge, TierBadge } from '../components/common/Badge';
import { PWAInstallButton } from '../components/common/PWAInstallButton';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { isProtectedDeck } from '../utils/deletion';

export function HomePage() {
  const settings = useAppStore((s) => s.settings);
  const attempts = useAppStore((s) => s.attempts);
  const mistakes = useAppStore((s) => s.mistakes);
  const decks = useAppStore((s) => s.decks);
  const questions = useAppStore((s) => s.questions);
  const folders = useAppStore((s) => s.folders);
  const files = useAppStore((s) => s.files);
  const activeSession = useAppStore((s) => s.activeSession);
  const streakDays = useAppStore((s) => s.streakDays);

  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const startExam = useAppStore((s) => s.startExam);
  const deleteDeck = useAppStore((s) => s.deleteDeck);
  const resumeActiveSession = useAppStore((s) => s.resumeActiveSession);
  const rehearseMistakeBank = useAppStore((s) => s.rehearseMistakeBank);
  const openCreateWithFiles = useAppStore((s) => s.openCreateWithFiles);

  const [deckToDelete, setDeckToDelete] = useState<ExamDeck | null>(null);
  const [deletingDeck, setDeletingDeck] = useState(false);

  const sortedAttempts = sortAttemptsNewestFirst(attempts);
  const avgPercent = calcAveragePercent(sortedAttempts);
  const passedCount = sortedAttempts.filter(
    (a) => calcPercent(a.correctCount, a.totalItems) >= settings.passingGoalPercent
  ).length;
  const activeMistakes = getActiveMistakes(mistakes);
  const pendingRetakes = countPendingRetakes(sortedAttempts, settings.passingGoalPercent);
  const readiness = getReadinessStatus(
    avgPercent,
    settings.passingGoalPercent,
    pendingRetakes,
    sortedAttempts.length
  );
  const weakest = getTopCompetencies(sortedAttempts, 1)[0];
  const countdownDays = daysUntilDate(settings.targetLetDate);

  const genEdAvg = calcSubjectAverage(sortedAttempts, 'GenEd') ?? 0;
  const profEdAvg = calcSubjectAverage(sortedAttempts, 'ProfEd') ?? 0;
  const majorAvg = calcSubjectAverage(sortedAttempts, 'Major') ?? 0;

  const pinnedFolders = [...folders].sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
  const recentDecks = [...decks]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 4);

  const dailyConcept = getDailyConcept();

  async function handleStartQuickDrill() {
    const preferred =
      decks.find((d) => d.id === 'practice-profed') ?? decks.find((d) => d.source === 'practice_builtin') ?? decks[0];
    if (!preferred) return;
    const qs = questions.filter((q) => preferred.questionIds.includes(q.id));
    await startExam({
      deck: preferred,
      questions: qs,
      mode: 'Drill',
      itemCount: Math.min(10, qs.length),
      timerEnabled: false,
      isRetake: false,
    });
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AvatarBadge avatarId={settings.avatarId} size="md" />
          <div className="min-w-0">
            <h1 className="font-display-serif truncate text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
              Hi, {settings.displayName}!
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-secondary)]">
              <span className="font-medium text-[var(--accent-text)]">{settings.moodTheme} mood</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[var(--text-primary)]">{readiness.label}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Calendar className="h-3 w-3 text-[var(--accent)]" />
                {countdownDays} days to LET
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Flame className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                Day {streakDays} Streak
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton compact />
          <SoftPill className="border-[var(--accent)]/30 bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]">
            <Target className="h-3.5 w-3.5" />
            {settings.passingGoalPercent}% Goal
          </SoftPill>
        </div>
      </header>

      {/* Hero Readiness Card */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-xs sm:p-6">
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <ReadinessRing
            percent={avgPercent}
            goalPercent={settings.passingGoalPercent}
            size={122}
            strokeWidth={11}
            label={`Goal ${settings.passingGoalPercent}%`}
          />
          <div className="flex-1 text-center sm:text-left">
            <p className="text-xs font-semibold text-[var(--accent-text)]">
              {readiness.label} · {readiness.levelMeter}
            </p>
            <h2 className="font-display-serif mt-1 text-lg font-bold text-[var(--text-primary)] sm:text-xl">
              {readiness.message}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Personal Mastery Goal is {settings.passingGoalPercent}%. Official PRC passing is 75% general average with no component below 50%.
            </p>

            <div className="mt-4 flex flex-wrap justify-center gap-2.5 sm:justify-start">
              <button
                type="button"
                onClick={() => void handleStartQuickDrill()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-on)] transition-colors hover:bg-[var(--accent-hover)]"
              >
                <Play className="h-4 w-4" />
                Start Quick Drill
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
              >
                <Plus className="h-4 w-4" />
                Create Review
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Continue Where You Left Off */}
      {activeSession && (
        <section className="rounded-3xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--accent-text)]">
                Continue Where You Left Off
              </p>
              <h3 className="mt-0.5 truncate text-base font-bold text-[var(--text-primary)]">
                {activeSession.deckTitle}
              </h3>
              <p className="tabular-nums mt-0.5 text-xs text-[var(--text-secondary)]">
                Item {activeSession.currentIndex + 1} of {activeSession.shuffledQuestions.length}
                {' · '}
                {Object.keys(activeSession.answersMap).length} answered
                {activeSession.timerEnabled && activeSession.remainingSeconds !== null
                  ? ` · ${formatTimer(activeSession.remainingSeconds)} left`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={resumeActiveSession}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)] hover:bg-[var(--accent-hover)]"
            >
              Resume Session
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* Today's Priority / Retake Alert */}
      {(pendingRetakes > 0 || activeMistakes.length > 0 || weakest) && (
        <section className="rounded-3xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800/70 dark:bg-amber-950/35 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Today’s Priority Focus
              </p>
              <h3 className="mt-0.5 text-sm font-bold text-[var(--text-primary)] sm:text-base">
                {pendingRetakes > 0
                  ? `${pendingRetakes} pending retake${pendingRetakes > 1 ? 's' : ''} below your ${settings.passingGoalPercent}% goal`
                  : activeMistakes.length > 0
                    ? `${activeMistakes.length} item${activeMistakes.length > 1 ? 's' : ''} waiting in Mistake Bank (2× correct rule)`
                    : `Focus on ${weakest?.tag}`}
              </h3>
              {weakest && (
                <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                  Lowest competency: {weakest.tag} ({weakest.accuracy}%)
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                activeMistakes.length > 0 ? void rehearseMistakeBank('Drill') : setActiveTab('practice')
              }
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 dark:bg-amber-600 dark:hover:bg-amber-500"
            >
              Practice This Now
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* 3 Compact Stat Tiles */}
      <section className="grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('about')}
          className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 text-left transition-colors hover:bg-[var(--surface-subtle)]"
        >
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Exams Taken</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[var(--text-primary)]">
            {sortedAttempts.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('about')}
          className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 text-left transition-colors hover:bg-[var(--surface-subtle)]"
        >
          <p className="text-[11px] font-medium text-[var(--text-muted)]">
            Passed ≥ {settings.passingGoalPercent}%
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
            {passedCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => void rehearseMistakeBank('Drill')}
          className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 text-left transition-colors hover:bg-[var(--surface-subtle)]"
        >
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Mistake Bank</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-rose-700 dark:text-rose-300">
            {activeMistakes.length}
          </p>
        </button>
      </section>

      {/* Compact 20 / 40 / 40 Snapshot */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              20 / 40 / 40 Board Weight Snapshot
            </h2>
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">PRC BPT Res. 11 & 20</span>
        </div>

        <div className="space-y-3">
          {[
            { label: 'Gen Ed (20%)', value: genEdAvg },
            { label: 'Prof Ed (40%)', value: profEdAvg },
            { label: `Major — ${settings.majorSpecialization} (40%)`, value: majorAvg },
          ].map((row) => (
            <div key={row.label}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="truncate font-medium text-[var(--text-secondary)]">{row.label}</span>
                <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                  {row.value > 0 ? `${row.value}%` : 'No run yet'}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${row.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent & Pinned Saved Folders */}
      <section>
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Recent & Pinned Folders
          </h2>
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
          >
            Open Library
          </button>
        </div>
        <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
          {pinnedFolders.map((folder) => {
            const folderFiles = files.filter((f) => f.folderId === folder.id);
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => openCreateWithFiles(folderFiles.map((f) => f.id))}
                className="flex min-w-[200px] shrink-0 items-start gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-3.5 text-left transition-colors hover:bg-[var(--surface-subtle)]"
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                  style={{ backgroundColor: folder.colorTag || 'var(--accent)' }}
                >
                  <Folder className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {folder.name}
                    </p>
                    {folder.isPinned && <Bookmark className="h-3 w-3 shrink-0 fill-[var(--accent)] text-[var(--accent)]" />}
                  </div>
                  <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                    {folderFiles.length} saved file{folderFiles.length === 1 ? '' : 's'} · {folder.subject}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent & Saved Exams */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Recent & Saved Exams</h2>
          <button
            type="button"
            onClick={() => setActiveTab('practice')}
            className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
          >
            Browse All
          </button>
        </div>

        <div className="space-y-2.5">
          {recentDecks.map((deck) => {
            const passed =
              deck.bestScorePercent !== null && deck.bestScorePercent >= settings.passingGoalPercent;
            const protectedBank = isProtectedDeck(deck);
            return (
              <div
                key={deck.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <SubjectBadge subject={deck.subject} />
                    <TierBadge tier={deck.tier} />
                    {deck.bestScorePercent !== null && (
                      <StatusBadge passed={passed} />
                    )}
                    {protectedBank && (
                      <SoftPill>
                        <Lock className="h-3 w-3" /> Core Offline
                      </SoftPill>
                    )}
                  </div>
                  <h3 className="truncate text-sm font-bold text-[var(--text-primary)] sm:text-base">
                    {deck.title}
                  </h3>
                  <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                    {deck.itemCount} items ·{' '}
                    {deck.bestScorePercent !== null ? `Best ${deck.bestScorePercent}%` : 'Not yet taken'} ·{' '}
                    {formatShortDate(deck.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const qs = questions.filter((q) => deck.questionIds.includes(q.id));
                      await startExam({
                        deck,
                        questions: qs,
                        mode: 'Drill',
                        itemCount: qs.length,
                        timerEnabled: settings.defaultTimerOn,
                        isRetake: deck.attemptsCount > 0,
                      });
                    }}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--accent)] hover:text-[var(--accent-on)] transition-colors"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    {deck.attemptsCount > 0 ? 'Retake' : 'Start'}
                  </button>
                  {!protectedBank && (
                    <button
                      type="button"
                      onClick={() => setDeckToDelete(deck)}
                      aria-label={`Delete ${deck.title}`}
                      title="Delete saved exam"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Offline LET Concept of the Day */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)]">
            <Sparkles className="h-3.5 w-3.5" />
            LET Concept of the Day · Offline Ready
          </span>
          <SubjectBadge subject={dailyConcept.subject as 'GenEd' | 'ProfEd' | 'Major'} />
        </div>
        <h3 className="font-display-serif text-base font-bold text-[var(--text-primary)]">
          {dailyConcept.title}
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
          {dailyConcept.summary}
        </p>
        <p className="mt-2.5 rounded-2xl bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]">
          Memory Hook: {dailyConcept.hook}
        </p>
      </section>

      <ConfirmDialog
        open={Boolean(deckToDelete)}
        title="Delete saved exam?"
        description={
          deckToDelete
            ? `"${deckToDelete.title}" will be permanently removed from this device.`
            : ''
        }
        note="Your completed score history stays safe. If this exam is paused in Continue Where You Left Off, that session will be cleared."
        confirmLabel="Delete Exam"
        busy={deletingDeck}
        onCancel={() => setDeckToDelete(null)}
        onConfirm={async () => {
          if (!deckToDelete) return;
          setDeletingDeck(true);
          const ok = await deleteDeck(deckToDelete.id);
          setDeletingDeck(false);
          if (ok) setDeckToDelete(null);
        }}
      />
    </div>
  );
}
