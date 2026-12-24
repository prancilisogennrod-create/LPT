import { useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileJson,
  Lock,
  Play,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { DifficultyTier, ExamDeck, ExamMode } from '../types/models';
import { useAppStore } from '../store/useAppStore';
import { PRACTICE_BANKS, parsePracticeJsonPack } from '../data/practice';
import { SoftPill, StatusBadge, SubjectBadge, TierBadge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { isProtectedDeck } from '../utils/deletion';
import { formatShortDate } from '../utils/dates';

type SubjectFilter = 'All' | 'GenEd' | 'ProfEd' | 'Filipino Major' | 'English Major';
type TierFilter = 'All' | DifficultyTier;

export function PracticePage() {
  const decks = useAppStore((s) => s.decks);
  const questions = useAppStore((s) => s.questions);
  const settings = useAppStore((s) => s.settings);
  const startExam = useAppStore((s) => s.startExam);
  const deleteDeck = useAppStore((s) => s.deleteDeck);
  const appendQuestionsToPracticeDeck = useAppStore((s) => s.appendQuestionsToPracticeDeck);
  const setBanner = useAppStore((s) => s.setBanner);

  const [subjectFilter, setSubjectFilter] = useState<SubjectFilter>('All');
  const [tierFilter, setTierFilter] = useState<TierFilter>('All');
  const [launchDeck, setLaunchDeck] = useState<ExamDeck | null>(null);
  const [launchIsRetake, setLaunchIsRetake] = useState(false);
  const [launchMode, setLaunchMode] = useState<ExamMode>('Drill');
  const [launchTimer, setLaunchTimer] = useState(settings.defaultTimerOn);
  const [launchCount, setLaunchCount] = useState<number>(10);
  const [deckToDelete, setDeckToDelete] = useState<ExamDeck | null>(null);
  const [deletingDeck, setDeletingDeck] = useState(false);

  const importInputRef = useRef<HTMLInputElement>(null);
  const [importTargetDeckId, setImportTargetDeckId] = useState<string>('practice-gened');

  const builtInDecks = decks.filter((d) => isProtectedDeck(d));
  const savedUserDecks = [...decks]
    .filter((d) => !isProtectedDeck(d))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const filteredDecks = builtInDecks.filter((deck) => {
    if (subjectFilter === 'GenEd' && deck.subject !== 'GenEd') return false;
    if (subjectFilter === 'ProfEd' && deck.subject !== 'ProfEd') return false;
    if (subjectFilter === 'Filipino Major' && deck.majorName !== 'Filipino') return false;
    if (subjectFilter === 'English Major' && deck.majorName !== 'English') return false;

    if (tierFilter !== 'All') {
      const hasTierItems = questions.some(
        (q) => deck.questionIds.includes(q.id) && q.tier === tierFilter
      );
      if (!hasTierItems && deck.tier !== tierFilter) return false;
    }
    return true;
  });

  function openLaunchSheet(deck: ExamDeck, isRetake: boolean) {
    setLaunchDeck(deck);
    setLaunchIsRetake(isRetake);
    setLaunchMode(isRetake ? 'Actual LET' : 'Drill');
    setLaunchTimer(settings.defaultTimerOn);
    setLaunchCount(Math.min(30, deck.itemCount));
  }

  async function confirmLaunch() {
    if (!launchDeck) return;
    let pool = questions.filter((q) => launchDeck.questionIds.includes(q.id));
    if (tierFilter !== 'All') {
      const tierPool = pool.filter((q) => q.tier === tierFilter);
      if (tierPool.length > 0) pool = tierPool;
    }
    const count = Math.min(launchCount, pool.length);
    const chosenDeck = launchDeck;
    setLaunchDeck(null);
    await startExam({
      deck: chosenDeck,
      questions: pool,
      mode: launchMode,
      itemCount: count,
      timerEnabled: launchTimer,
      isRetake: launchIsRetake,
    });
  }

  async function handlePackImport(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      const targetMeta = PRACTICE_BANKS.find((b) => b.deckId === importTargetDeckId) ?? PRACTICE_BANKS[0];
      const parsed = parsePracticeJsonPack(text, {
        subject: targetMeta.subject,
        tier: targetMeta.tier,
        language: targetMeta.language,
        sourceRef: file.name,
      });
      await appendQuestionsToPracticeDeck(importTargetDeckId, parsed.questions);
      setBanner(
        `Imported ${parsed.questions.length} offline item${parsed.questions.length === 1 ? '' : 's'} into ${targetMeta.title}.`,
        'success'
      );
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Could not import JSON question pack.', 'error');
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display-serif text-2xl font-bold text-[var(--text-primary)]">
            Practice Reviewer
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            100% offline question banks from separate JSON files — zero AI or internet required.
          </p>
        </div>

        <button
          type="button"
          onClick={() => importInputRef.current?.click()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
        >
          <Upload className="h-3.5 w-3.5" />
          Import 150-Item JSON
        </button>
        <input
          ref={importInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            void handlePackImport(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </header>

      {/* Filters */}
      <section className="space-y-2.5">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {(['All', 'GenEd', 'ProfEd', 'Filipino Major', 'English Major'] as SubjectFilter[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSubjectFilter(s)}
              className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                subjectFilter === s
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-on)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              {s === 'GenEd' ? 'Gen Ed' : s === 'ProfEd' ? 'Prof Ed' : s}
            </button>
          ))}
        </div>

        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 text-xs font-medium text-[var(--text-muted)]">Tier:</span>
          {(['All', 'Actual LET', 'Topnotcher', 'HOTS'] as TierFilter[]).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setTierFilter(tier)}
              className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                tierFilter === tier
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)]'
              }`}
            >
              {tier}
            </button>
          ))}
        </div>
      </section>

      {/* Built-in Offline Deck Cards */}
      {filteredDecks.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="No practice banks match these filters"
          description="Try resetting your subject or tier filter to see all built-in offline decks."
          action={
            <button
              type="button"
              onClick={() => {
                setSubjectFilter('All');
                setTierFilter('All');
              }}
              className="rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)]"
            >
              Show All Banks
            </button>
          }
        />
      ) : (
        <section className="grid gap-3.5 sm:grid-cols-2">
          {filteredDecks.map((deck) => {
            const meta = PRACTICE_BANKS.find((b) => b.deckId === deck.id);
            const passed =
              deck.bestScorePercent !== null && deck.bestScorePercent >= settings.passingGoalPercent;
            const deckQs = questions.filter((q) => deck.questionIds.includes(q.id));
            const countActual = deckQs.filter((q) => q.tier === 'Actual LET').length;
            const countTop = deckQs.filter((q) => q.tier === 'Topnotcher').length;
            const countHots = deckQs.filter((q) => q.tier === 'HOTS').length;

            return (
              <article
                key={deck.id}
                className="flex flex-col justify-between rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-xs"
              >
                <div>
                  <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                    <SubjectBadge
                      subject={deck.subject}
                      label={deck.majorName ? `${deck.majorName} Major` : undefined}
                    />
                    <TierBadge tier={deck.tier} />
                    <SoftPill>{deck.language}</SoftPill>
                    <SoftPill>
                      <Lock className="h-3 w-3" /> Core Offline
                    </SoftPill>
                    {deck.bestScorePercent !== null && <StatusBadge passed={passed} />}
                  </div>

                  <h2 className="font-display-serif text-lg font-bold text-[var(--text-primary)]">
                    {deck.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {deck.description}
                  </p>

                  <div className="tabular-nums mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {deck.itemCount} / {meta?.targetCapacity ?? 150} items loaded
                    </span>
                    <span>·</span>
                    <span>
                      {deck.bestScorePercent !== null ? `Best ${deck.bestScorePercent}%` : 'No attempts'}
                    </span>
                    <span>·</span>
                    <span>{deck.attemptsCount} run{deck.attemptsCount === 1 ? '' : 's'}</span>
                  </div>

                  <div className="tabular-nums mt-2 flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)]">
                    <span>Actual LET: {countActual}</span>
                    <span>·</span>
                    <span>Topnotcher: {countTop}</span>
                    <span>·</span>
                    <span>HOTS: {countHots}</span>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 pt-3 border-t border-[var(--border-hairline)]">
                  <button
                    type="button"
                    onClick={() => openLaunchSheet(deck, true)}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={() => openLaunchSheet(deck, false)}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-on)] hover:bg-[var(--accent-hover)]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Start
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Saved, AI-Generated & Imported Exams (Removable) */}
      {savedUserDecks.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Saved, AI-Generated & Imported Exams
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Decks you created, imported, or saved from Study Hub can be deleted here without touching past score history.
              </p>
            </div>
          </div>
          <div className="space-y-2.5">
            {savedUserDecks.map((deck) => {
              const passed =
                deck.bestScorePercent !== null && deck.bestScorePercent >= settings.passingGoalPercent;
              const sourceLabel =
                deck.source === 'ai_generated'
                  ? 'AI Generated'
                  : deck.source === 'study_hub'
                    ? 'Study Hub Copy'
                    : 'Imported';
              return (
                <article
                  key={deck.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 shadow-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <SubjectBadge subject={deck.subject} />
                      <TierBadge tier={deck.tier} />
                      <SoftPill>{sourceLabel}</SoftPill>
                      {deck.bestScorePercent !== null && <StatusBadge passed={passed} />}
                    </div>
                    <h3 className="truncate text-sm font-bold text-[var(--text-primary)] sm:text-base">
                      {deck.title}
                    </h3>
                    <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                      {deck.itemCount} items ·{' '}
                      {deck.bestScorePercent !== null ? `Best ${deck.bestScorePercent}%` : 'No attempts'} ·{' '}
                      {formatShortDate(deck.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openLaunchSheet(deck, deck.attemptsCount > 0)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)] hover:bg-[var(--accent-hover)]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {deck.attemptsCount > 0 ? 'Retake' : 'Start'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeckToDelete(deck)}
                      aria-label={`Delete ${deck.title}`}
                      title="Delete saved exam"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Expandable 150-Item JSON Importer Notice */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <FileJson className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Expand Any Bank Up to 150 Items
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Starter banks use separate offline JSON files (`genEd.json`, `profEd.json`, `filipinoMajor.json`, `englishMajor.json`). Import verified 1–150 item JSON packs anytime.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={importTargetDeckId}
              onChange={(e) => setImportTargetDeckId(e.target.value)}
              aria-label="Target practice bank"
              className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
            >
              {PRACTICE_BANKS.map((b) => (
                <option key={b.deckId} value={b.deckId}>
                  {b.fileName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-text)]"
            >
              Add JSON
            </button>
          </div>
        </div>
      </section>

      {/* Launch Options Bottom Sheet / Modal */}
      {launchDeck && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[var(--border-hairline)] sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--accent-text)]">
                  {launchIsRetake ? 'Scrambled Retake Setup' : 'Launch Practice Session'}
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                  {launchDeck.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLaunchDeck(null)}
                className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
                aria-label="Close launch options"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Mode */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">Exam Mode</p>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { id: 'Drill', desc: 'Instant rationalization per item' },
                    { id: 'Actual LET', desc: 'Rationalization only at submit' },
                  ] as Array<{ id: ExamMode; desc: string }>).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setLaunchMode(m.id)}
                      className={`rounded-2xl border p-3 text-left transition-colors ${
                        launchMode === m.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-hairline)] bg-[var(--surface)]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[var(--text-primary)]">{m.id} Mode</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{m.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Item count */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                  Item Count (available: {launchDeck.itemCount})
                </p>
                <div className="flex flex-wrap gap-2">
                  {[10, 30, 50, 100, 150].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setLaunchCount(num)}
                      className={`tabular-nums min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                        launchCount === num
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-on)]'
                          : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-primary)]'
                      }`}
                    >
                      {num === launchDeck.itemCount ? `Full (${num})` : num}
                    </button>
                  ))}
                </div>
              </div>

              {/* Timer Toggle */}
              <div className="flex items-center justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[var(--accent)]" />
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">PRC-Paced Timer</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Auto-scaled countdown timer
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={launchTimer}
                  onClick={() => setLaunchTimer((v) => !v)}
                  className={`relative h-7 w-12 rounded-full transition-colors ${
                    launchTimer ? 'bg-[var(--accent)]' : 'bg-stone-300 dark:bg-stone-700'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      launchTimer ? 'left-6' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span>
                  Goal: {settings.passingGoalPercent}% Personal Mastery ·{' '}
                  {launchIsRetake
                    ? 'Question order and options A–D will be scrambled.'
                    : 'Auto-logs every result to About Me.'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => void confirmLaunch()}
                className="w-full min-h-[48px] rounded-full bg-[var(--accent)] py-3 text-sm font-bold text-[var(--accent-on)] hover:bg-[var(--accent-hover)]"
              >
                Begin {launchMode} Session
              </button>
            </div>
          </div>
        </div>
      )}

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
