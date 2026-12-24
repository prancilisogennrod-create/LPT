import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { ExamAttempt, OptionKey, Question } from '../../types/models';
import { useAppStore } from '../../store/useAppStore';
import { formatTimer } from '../../utils/dates';
import { calcPercent } from '../../utils/scoring';
import { SoftPill, StatusBadge, SubjectBadge, TierBadge } from '../common/Badge';
import { ReadinessRing } from '../common/ReadinessRing';
import { RationalizationCard } from './RationalizationCard';

export function ExamRunner() {
  const session = useAppStore((s) => s.activeSession);
  const settings = useAppStore((s) => s.settings);
  const exitExamToBackground = useAppStore((s) => s.exitExamToBackground);
  const discardActiveSession = useAppStore((s) => s.discardActiveSession);
  const recordSessionAnswer = useAppStore((s) => s.recordSessionAnswer);
  const setSessionIndex = useAppStore((s) => s.setSessionIndex);
  const tickSessionTimer = useAppStore((s) => s.tickSessionTimer);
  const completeActiveExam = useAppStore((s) => s.completeActiveExam);
  const startExam = useAppStore((s) => s.startExam);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const [completedAttempt, setCompletedAttempt] = useState<ExamAttempt | null>(null);
  const [completedQuestions, setCompletedQuestions] = useState<Question[]>([]);
  const [reviewFilter, setReviewFilter] = useState<'wrong' | 'all'>('wrong');
  const [confirmExit, setConfirmExit] = useState(false);

  // Subtle haptic feedback helper
  const triggerHaptic = (isRight?: boolean) => {
    if (!settings.soundHapticsOn || typeof navigator === 'undefined') return;
    if ('vibrate' in navigator) {
      try {
        navigator.vibrate(isRight === false ? [25, 40, 25] : 12);
      } catch {
        // ignore unsupported browsers
      }
    }
  };

  // Timer tick when running & timer enabled
  useEffect(() => {
    if (completedAttempt || !session || !session.timerEnabled || session.remainingSeconds === null) {
      return;
    }
    if (session.remainingSeconds <= 0) {
      void handleFinish();
      return;
    }
    const id = window.setInterval(() => {
      const current = useAppStore.getState().activeSession;
      if (!current || current.remainingSeconds === null) return;
      const next = Math.max(0, current.remainingSeconds - 1);
      void tickSessionTimer(next);
    }, 1000);
    return () => window.clearInterval(id);
  }, [completedAttempt, session?.timerEnabled, session?.startedAt]);

  async function handleFinish() {
    if (!session) return;
    const qsSnapshot = [...session.shuffledQuestions];
    const att = await completeActiveExam();
    if (att) {
      setCompletedQuestions(qsSnapshot);
      setCompletedAttempt(att);
      setReviewFilter(att.wrongQuestionIds.length > 0 ? 'wrong' : 'all');
    }
  }

  async function handleRetake(onlyWrong: boolean) {
    if (!completedAttempt) return;
    const pool = onlyWrong
      ? completedQuestions.filter((q) => completedAttempt.wrongQuestionIds.includes(q.id))
      : completedQuestions;

    if (pool.length === 0) return;
    setCompletedAttempt(null);

    await startExam({
      deck: {
        id: completedAttempt.deckId,
        title: onlyWrong
          ? `${completedAttempt.deckTitle} — Missed Items`
          : completedAttempt.deckTitle,
        subject: completedAttempt.subject,
        tier: completedAttempt.tier,
        language: completedAttempt.language,
        itemCount: pool.length,
        questionIds: pool.map((q) => q.id),
        sourceFileIds: [],
        source: 'imported',
        bestScorePercent: null,
        attemptsCount: 0,
        createdAt: new Date().toISOString(),
      },
      questions: pool,
      mode: completedAttempt.mode,
      itemCount: pool.length,
      timerEnabled: completedAttempt.timerEnabled,
      isRetake: true,
    });
  }

  // COMPLETED RESULTS VIEW
  if (completedAttempt) {
    const exactPct = calcPercent(completedAttempt.correctCount, completedAttempt.totalItems);
    const wrongCount = completedAttempt.wrongQuestionIds.length;
    const displayQs =
      reviewFilter === 'wrong'
        ? completedQuestions.filter((q) => completedAttempt.wrongQuestionIds.includes(q.id))
        : completedQuestions;

    return (
      <div className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setCompletedAttempt(null);
              exitExamToBackground();
              setActiveTab('home');
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </button>
          <SoftPill>{completedAttempt.mode} Mode</SoftPill>
        </div>

        {/* Score Summary Hero */}
        <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-xs sm:p-6">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <ReadinessRing
              percent={exactPct}
              goalPercent={settings.passingGoalPercent}
              size={126}
              strokeWidth={11}
              label={`Target ${settings.passingGoalPercent}%`}
            />
            <div className="flex-1 text-center sm:text-left">
              <div className="mb-2 flex flex-wrap justify-center gap-1.5 sm:justify-start">
                <SubjectBadge subject={completedAttempt.subject} />
                <TierBadge tier={completedAttempt.tier} />
                <StatusBadge passed={completedAttempt.passed} goalPercent={settings.passingGoalPercent} />
              </div>
              <h1 className="font-display-serif text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
                {completedAttempt.passed
                  ? 'Strong work! Goal reached.'
                  : 'Keep going — review and retake.'}
              </h1>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Exact score:{' '}
                <strong className="tabular-nums text-[var(--text-primary)]">
                  {completedAttempt.correctCount}/{completedAttempt.totalItems} ({exactPct}%)
                </strong>
                {' · '}
                Personal Mastery Goal: {settings.passingGoalPercent}%
                {' · '}
                Avg {completedAttempt.avgSecondsPerQuestion}s/item
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Official PRC passing benchmark is 75% general average with no component below 50%.
              </p>

              <div className="mt-4 flex flex-wrap justify-center gap-2.5 sm:justify-start">
                {wrongCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleRetake(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-on)] transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Re-Answer Missed ({wrongCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleRetake(false)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                >
                  <RotateCcw className="h-4 w-4" />
                  Retake Full (Scrambled)
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Auto-isolated Wrong Answers / Full Rationalization */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Detailed Board Rationalizations
            </h2>
            <div className="flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] p-1">
              <button
                type="button"
                onClick={() => setReviewFilter('wrong')}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  reviewFilter === 'wrong'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Mistakes to Review ({wrongCount})
              </button>
              <button
                type="button"
                onClick={() => setReviewFilter('all')}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  reviewFilter === 'all'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                All Items ({completedQuestions.length})
              </button>
            </div>
          </div>

          {displayQs.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--text-secondary)]">
              No missed items in this session! Every question is locked in.
            </div>
          ) : (
            displayQs.map((q) => {
              const qIdx = completedQuestions.findIndex((x) => x.id === q.id);
              const chosen = completedAttempt.answersMap[q.id];
              return (
                <article
                  key={q.id}
                  className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 sm:p-5"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="tabular-nums text-xs font-semibold text-[var(--text-muted)]">
                      Item {qIdx + 1} of {completedQuestions.length}
                    </span>
                    {chosen === q.correctKey ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
                        <XCircle className="h-3.5 w-3.5" /> Saved to Mistake Bank
                      </span>
                    )}
                  </div>
                  <p className="text-[15px] font-medium leading-relaxed text-[var(--text-primary)]">
                    {q.stem}
                  </p>
                  <RationalizationCard
                    question={q}
                    chosenKey={chosen}
                    rationaleLanguage={settings.rationaleLanguage}
                    rationaleDepth={settings.rationaleDepth}
                  />
                </article>
              );
            })
          )}
        </section>
      </div>
    );
  }

  if (!session) return null;

  const currentQ = session.shuffledQuestions[session.currentIndex];
  const total = session.shuffledQuestions.length;
  const chosenKey = session.answersMap[currentQ.id];
  const answeredCount = Object.keys(session.answersMap).length;
  const isDrill = session.mode === 'Drill';
  const showInstantRationale = isDrill && Boolean(chosenKey);
  const progressPct = Math.round(((session.currentIndex + 1) / total) * 100);

  return (
    <div className="space-y-4 pb-10">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setConfirmExit(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Pause & Save
        </button>

        <div className="flex items-center gap-2">
          {session.timerEnabled && session.remainingSeconds !== null && (
            <span
              className={`tabular-nums inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                session.remainingSeconds < 120
                  ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                  : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-primary)]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {formatTimer(session.remainingSeconds)}
            </span>
          )}
          <SoftPill>{session.mode}</SoftPill>
        </div>
      </div>

      {/* Progress Track */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] px-4 py-3">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
          <span className="truncate font-semibold text-[var(--text-primary)]">
            {session.deckTitle}
            {session.isRetake ? ' • Scrambled Retake' : ''}
          </span>
          <span className="tabular-nums shrink-0 font-semibold text-[var(--accent-text)]">
            {session.currentIndex + 1} / {total}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-transform duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Question Card */}
      <article className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-xs sm:p-6">
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <SubjectBadge subject={currentQ.subject} />
          <TierBadge tier={currentQ.tier} />
          <SoftPill>{currentQ.language}</SoftPill>
        </div>

        <p className="text-base font-medium leading-relaxed text-[var(--text-primary)] sm:text-[17px]">
          {currentQ.stem}
        </p>

        <div className="mt-5 space-y-2.5">
          {currentQ.options.map((opt) => {
            const isSelected = chosenKey === opt.key;
            const isCorrectOpt = opt.key === currentQ.correctKey;

            let optionClass =
              'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]';
            if (showInstantRationale) {
              if (isCorrectOpt) {
                optionClass =
                  'border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-100';
              } else if (isSelected && !isCorrectOpt) {
                optionClass =
                  'border-rose-400 bg-rose-50 text-rose-950 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-100';
              } else {
                optionClass = 'border-[var(--border-hairline)] bg-[var(--surface)] opacity-70';
              }
            } else if (isSelected) {
              optionClass =
                'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent)]';
            }

            return (
              <button
                key={opt.key}
                type="button"
                disabled={showInstantRationale}
                onClick={() => {
                  triggerHaptic(opt.key === currentQ.correctKey);
                  void recordSessionAnswer(currentQ.id, opt.key as OptionKey);
                }}
                className={`flex min-h-[52px] w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left text-sm leading-relaxed transition-colors ${optionClass}`}
              >
                <span
                  className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    showInstantRationale && isCorrectOpt
                      ? 'bg-emerald-600 text-white'
                      : showInstantRationale && isSelected && !isCorrectOpt
                        ? 'bg-rose-600 text-white'
                        : isSelected
                          ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  {opt.key}
                </span>
                <span className="flex-1 pt-0.5">{opt.text}</span>
              </button>
            );
          })}
        </div>

        {showInstantRationale && (
          <RationalizationCard
            question={currentQ}
            chosenKey={chosenKey}
            rationaleLanguage={settings.rationaleLanguage}
            rationaleDepth={settings.rationaleDepth}
          />
        )}
      </article>

      {/* Navigation Footer */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={session.currentIndex === 0}
          onClick={() => void setSessionIndex(session.currentIndex - 1)}
          className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-40"
        >
          <ArrowLeft className="h-4 w-4" />
          Previous
        </button>

        {session.currentIndex < total - 1 ? (
          <button
            type="button"
            onClick={() => void setSessionIndex(session.currentIndex + 1)}
            className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-[var(--accent-on)] hover:bg-[var(--accent-hover)]"
          >
            Next Item
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleFinish()}
            className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-[var(--accent-on)] hover:bg-[var(--accent-hover)]"
          >
            <Flag className="h-4 w-4" />
            Submit Exam ({answeredCount}/{total})
          </button>
        )}
      </div>

      {/* Quick Item Jump Strip */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-3">
        <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
          <span>Quick item jump</span>
          <span className="tabular-nums">{answeredCount} answered</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {session.shuffledQuestions.map((q, idx) => {
            const ans = session.answersMap[q.id];
            const active = idx === session.currentIndex;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => void setSessionIndex(idx)}
                className={`tabular-nums flex h-8 w-8 items-center justify-center rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                    : ans
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Exit Modal */}
      {confirmExit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[var(--text-primary)]">Pause this exam?</h3>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              Your exact item position, answers, and timer are saved automatically so you can continue later from Home.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmExit(false);
                  exitExamToBackground();
                }}
                className="w-full rounded-full bg-[var(--accent)] py-2.5 text-sm font-semibold text-[var(--accent-on)]"
              >
                Save & Continue Later
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExit(false);
                  void handleFinish();
                }}
                className="w-full rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] py-2.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                Finish & Score Now
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExit(false);
                  void discardActiveSession();
                }}
                className="w-full rounded-full py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
              >
                Discard Session
              </button>
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="w-full rounded-full py-1.5 text-xs font-medium text-[var(--text-muted)]"
              >
                Keep Answering
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
