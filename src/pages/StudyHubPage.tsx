import { useRef, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  Download,
  FileText,
  Flag,
  Play,
  Search,
  Share2,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { DifficultyTier, StudyHubItem, SubjectScope } from '../types/models';
import { useAppStore } from '../store/useAppStore';
import {
  createLetPackFromDeck,
  createLetPackFromFile,
  parseLetPackJson,
  shareOrDownloadLetPack,
} from '../services/studyHubService';
import { formatShortDate, sortByNewest } from '../utils/dates';
import { AvatarBadge } from '../components/common/AvatarBadge';
import { SoftPill, SubjectBadge, TierBadge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

export function StudyHubPage() {
  const settings = useAppStore((s) => s.settings);
  const studyHubItems = useAppStore((s) => s.studyHubItems);
  const files = useAppStore((s) => s.files);
  const decks = useAppStore((s) => s.decks);
  const questions = useAppStore((s) => s.questions);

  const addStudyHubItem = useAppStore((s) => s.addStudyHubItem);
  const deleteStudyHubItem = useAppStore((s) => s.deleteStudyHubItem);
  const deleteStudyHubItems = useAppStore((s) => s.deleteStudyHubItems);
  const flagStudyHubItem = useAppStore((s) => s.flagStudyHubItem);
  const saveHubFileToLibrary = useAppStore((s) => s.saveHubFileToLibrary);
  const saveHubDeckLocally = useAppStore((s) => s.saveHubDeckLocally);
  const openCreateWithFiles = useAppStore((s) => s.openCreateWithFiles);
  const startExam = useAppStore((s) => s.startExam);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setBanner = useAppStore((s) => s.setBanner);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'source_file' | 'exam_deck'>('all');
  const [subjectFilter, setSubjectFilter] = useState<'All' | SubjectScope>('All');
  const [tierFilter, setTierFilter] = useState<'All' | DifficultyTier>('All');

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteDialog, setDeleteDialog] = useState<{ ids: string[]; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [showShareModal, setShowShareModal] = useState(false);
  const [shareSourceType, setShareSourceType] = useState<'file' | 'deck'>('file');
  const [selectedShareId, setSelectedShareId] = useState<string>('');
  const [shareDescription, setShareDescription] = useState('');
  const [editingCircle, setEditingCircle] = useState(false);
  const [circleDraft, setCircleDraft] = useState(settings.activeCircleCode);

  const packInputRef = useRef<HTMLInputElement>(null);

  const filtered = sortByNewest(studyHubItems).filter((item) => {
    if (typeFilter !== 'all' && item.itemType !== typeFilter) return false;
    if (subjectFilter !== 'All' && item.subject !== subjectFilter) return false;
    if (tierFilter !== 'All' && item.tier !== tierFilter) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      const hay = `${item.title} ${item.description} ${item.uploaderName} ${item.subject}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  async function handleImportPack(file: File | undefined) {
    if (!file) return;
    try {
      const raw = await file.text();
      const item = parseLetPackJson(raw);
      const { added } = await addStudyHubItem(item);
      if (added) {
        setBanner(`Imported "${item.title}" into Study Hub feed.`, 'success');
      } else {
        setBanner(`"${item.title}" is already in your Study Hub feed (duplicate skipped).`, 'info');
      }
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Could not read .letpack.json file.', 'error');
    }
  }

  async function handleCreateSharePack() {
    let created: StudyHubItem | null = null;
    if (shareSourceType === 'file') {
      const file = files.find((f) => f.id === selectedShareId) ?? files[0];
      if (!file) {
        setBanner('Save a file in Create Review -> My Reviewer Library first.', 'warning');
        return;
      }
      created = createLetPackFromFile(
        file,
        settings.displayName,
        settings.avatarId,
        settings.activeCircleCode,
        shareDescription
      );
    } else {
      const deck = decks.find((d) => d.id === selectedShareId) ?? decks[0];
      if (!deck) return;
      const deckQs = questions.filter((q) => deck.questionIds.includes(q.id));
      created = createLetPackFromDeck(
        deck,
        deckQs,
        settings.displayName,
        settings.avatarId,
        settings.activeCircleCode,
        shareDescription
      );
    }

    await addStudyHubItem(created);
    const outcome = await shareOrDownloadLetPack(created);
    setShowShareModal(false);
    setShareDescription('');
    setBanner(
      outcome === 'shared'
        ? `Shared "${created.title}" via your device share sheet.`
        : `Downloaded "${created.title}" as a portable .letpack.json file — send it to your review group chat!`,
      'success'
    );
  }

  async function handleAnswerNow(item: StudyHubItem) {
    if (!item.payloadDeck) return;
    const d = item.payloadDeck.deck;
    const embeddedQs = item.payloadDeck.questions ?? [];
    const pool =
      embeddedQs.length > 0
        ? embeddedQs
        : questions.filter((q) => d.questionIds.includes(q.id));
    if (pool.length === 0) {
      setBanner('This pack does not include question data yet.', 'warning');
      return;
    }
    await startExam({
      deck: d,
      questions: pool,
      mode: 'Drill',
      itemCount: pool.length,
      timerEnabled: settings.defaultTimerOn,
      isRetake: false,
    });
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display-serif text-2xl font-bold text-[var(--text-primary)]">
              Study Hub
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Zero-login peer sharing via portable <span className="font-mono text-xs">.letpack.json</span> packs.
            </p>
          </div>

          {editingCircle ? (
            <div className="flex items-center gap-1.5">
              <input
                value={circleDraft}
                onChange={(e) => setCircleDraft(e.target.value.toUpperCase())}
                placeholder="LPT-BARKADA"
                className="w-32 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={() => {
                  void updateSettings({ activeCircleCode: circleDraft.trim() || 'LPT-BARKADA' });
                  setEditingCircle(false);
                }}
                className="rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-on)]"
              >
                Save
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCircleDraft(settings.activeCircleCode);
                setEditingCircle(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-text)]"
            >
              <Users className="h-3.5 w-3.5" />
              Circle: {settings.activeCircleCode}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedShareId(shareSourceType === 'file' ? files[0]?.id ?? '' : decks[0]?.id ?? '');
              setShowShareModal(true);
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-on)] hover:bg-[var(--accent-hover)] sm:px-4"
          >
            <Share2 className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Share</span>
            <span className="hidden sm:inline">Share File / Exam</span>
          </button>
          <button
            type="button"
            onClick={() => packInputRef.current?.click()}
            className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] sm:px-4"
          >
            <Upload className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Import Pack</span>
            <span className="hidden sm:inline">Import Friend's Pack</span>
          </button>
          {studyHubItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectMode((v) => {
                  if (v) setSelectedIds([]);
                  return !v;
                });
              }}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                selectMode
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              {selectMode ? 'Done' : 'Select'}
            </button>
          )}
          <input
            ref={packInputRef}
            type="file"
            accept=".json,.letpack.json,application/json"
            className="hidden"
            onChange={(e) => {
              void handleImportPack(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {/* Search & Filters */}
      <section className="space-y-2.5">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, topic, or uploader..."
            className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {([
            { id: 'all', label: 'All Types' },
            { id: 'source_file', label: 'Source Files' },
            { id: 'exam_deck', label: 'Ready Exams' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${
                typeFilter === t.id
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-on)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
          {(['All', 'GenEd', 'ProfEd', 'Major'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSubjectFilter(s)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${
                subjectFilter === s
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)]'
              }`}
            >
              {s === 'All' ? 'All Subjects' : s === 'GenEd' ? 'Gen Ed' : s === 'ProfEd' ? 'Prof Ed' : s}
            </button>
          ))}
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="shrink-0 text-xs text-[var(--text-muted)]">Tier:</span>
          {(['All', 'Actual LET', 'Topnotcher', 'HOTS'] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setTierFilter(tier)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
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

      {/* Multi-select bulk action bar */}
      {selectMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-4 py-2.5">
          <span className="text-xs font-semibold text-[var(--accent-text)]">
            {selectedIds.length} pack{selectedIds.length === 1 ? '' : 's'} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === filtered.length ? [] : filtered.map((i) => i.id)
                )
              }
              className="text-xs font-semibold text-[var(--text-secondary)] hover:underline"
            >
              {selectedIds.length === filtered.length && filtered.length > 0
                ? 'Clear All'
                : 'Select Visible'}
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() =>
                setDeleteDialog({
                  ids: selectedIds,
                  label: `${selectedIds.length} selected Study Hub pack${selectedIds.length === 1 ? '' : 's'}`,
                })
              }
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Selected ({selectedIds.length})
            </button>
          </div>
        </div>
      )}

      {/* Deduplicated Study Hub Feed */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No reviewer packs found"
          description="Try clearing filters, import a friend's .letpack.json file, or restore sample packs in Settings -> Data Backup."
        />
      ) : (
        <section className="space-y-3.5">
          {filtered.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            return (
              <article
                key={item.id}
                className={`rounded-3xl border bg-[var(--surface)] p-4 shadow-xs sm:p-5 ${
                  selectMode && isSelected
                    ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/30'
                    : 'border-[var(--border-hairline)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {selectMode && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        aria-label={`Select ${item.title}`}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(item.id)
                              ? prev.filter((id) => id !== item.id)
                              : [...prev, item.id]
                          )
                        }
                        className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                      />
                    )}
                    <AvatarBadge avatarId={item.uploaderAvatar} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                        {item.uploaderName}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {formatShortDate(item.createdAt)} ·{' '}
                        {item.groupScope === 'private_circle' && item.circleCode
                          ? `Circle: ${item.circleCode}`
                          : 'Global Pack'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void flagStudyHubItem(item.id)}
                    disabled={item.reportedByMe}
                    className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      item.reportedByMe
                        ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                        : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]'
                    }`}
                    title="Flag suspected wrong answer key locally"
                  >
                    <Flag className="h-3 w-3 shrink-0" />
                    {item.reportedByMe ? 'Flagged' : 'Needs Check'}
                    {item.flaggedCount > 0 ? ` (${item.flaggedCount})` : ''}
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <SoftPill className="font-semibold">
                    {item.itemType === 'source_file' ? (
                      <>
                        <FileText className="h-3 w-3" /> Source File
                      </>
                    ) : (
                      <>
                        <BookOpen className="h-3 w-3" /> Ready Exam
                      </>
                    )}
                  </SoftPill>
                  <SubjectBadge subject={item.subject} />
                  {item.tier && <TierBadge tier={item.tier} />}
                  <SoftPill>{item.language}</SoftPill>
                </div>

                <h2 className="font-display-serif mt-2.5 text-lg font-bold text-[var(--text-primary)]">
                  {item.title}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {item.description}
                </p>

                <p className="tabular-nums mt-2.5 text-xs text-[var(--text-muted)]">
                  {item.itemType === 'source_file'
                    ? `${item.pageOrItemCount} page${item.pageOrItemCount === 1 ? '' : 's'} est.`
                    : `${item.pageOrItemCount} items`}
                  {item.groupAttemptCount > 0 ? ` · ${item.groupAttemptCount} group runs` : ''}
                  {item.groupAvgPercent !== undefined ? ` · Avg ${item.groupAvgPercent}%` : ''}
                </p>

                <div className="mt-4 flex items-center gap-1.5 border-t border-[var(--border-hairline)] pt-3 sm:gap-2">
                  {item.itemType === 'source_file' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void saveHubFileToLibrary(item)}
                        className="inline-flex min-h-[40px] min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] sm:gap-1.5 sm:px-3.5"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate sm:hidden">Save</span>
                        <span className="hidden truncate sm:inline">Save to Library</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const saved = await saveHubFileToLibrary(item);
                          if (saved) openCreateWithFiles([saved.id]);
                        }}
                        className="inline-flex min-h-[40px] min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-2.5 py-2 text-xs font-semibold text-[var(--accent-on)] hover:bg-[var(--accent-hover)] sm:gap-1.5 sm:px-3.5"
                      >
                        <span className="truncate">Make Exam</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void saveHubDeckLocally(item)}
                        className="inline-flex min-h-[40px] min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] sm:gap-1.5 sm:px-3.5"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate sm:hidden">Save</span>
                        <span className="hidden truncate sm:inline">Save Offline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAnswerNow(item)}
                        className="inline-flex min-h-[40px] min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-2.5 py-2 text-xs font-semibold text-[var(--accent-on)] hover:bg-[var(--accent-hover)] sm:gap-1.5 sm:px-3.5"
                      >
                        <Play className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Answer Now</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await shareOrDownloadLetPack(item);
                    }}
                    aria-label="Export pack"
                    title="Export .letpack.json"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteDialog({ ids: [item.id], label: item.title })}
                    aria-label={`Delete ${item.title}`}
                    title="Remove from Study Hub"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Share File / Exam Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Export Portable .letpack.json
              </h2>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Packages your reviewer with zero server required. Share straight to Messenger, GC, or Drive!
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-full bg-[var(--surface-subtle)] p-1">
              <button
                type="button"
                onClick={() => {
                  setShareSourceType('file');
                  setSelectedShareId(files[0]?.id ?? '');
                }}
                className={`rounded-full py-1.5 text-xs font-semibold ${
                  shareSourceType === 'file'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Source File
              </button>
              <button
                type="button"
                onClick={() => {
                  setShareSourceType('deck');
                  setSelectedShareId(decks[0]?.id ?? '');
                }}
                className={`rounded-full py-1.5 text-xs font-semibold ${
                  shareSourceType === 'deck'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Exam Deck
              </button>
            </div>

            <div className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Select Item
                </label>
                <select
                  value={selectedShareId}
                  onChange={(e) => setSelectedShareId(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
                >
                  {shareSourceType === 'file'
                    ? files.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} ({f.subject})
                        </option>
                      ))
                    : decks.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.title} ({d.itemCount} items)
                        </option>
                      ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Short Note for Friends (Optional)
                </label>
                <textarea
                  rows={2}
                  value={shareDescription}
                  onChange={(e) => setShareDescription(e.target.value)}
                  placeholder="High-yield notes on DepEd laws and item analysis..."
                  className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => void handleCreateSharePack()}
                className="w-full min-h-[46px] rounded-full bg-[var(--accent)] py-2.5 text-sm font-bold text-[var(--accent-on)] hover:bg-[var(--accent-hover)]"
              >
                Share / Download .letpack.json
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteDialog)}
        title={
          deleteDialog && deleteDialog.ids.length > 1
            ? `Remove ${deleteDialog.ids.length} Study Hub packs?`
            : 'Remove from Study Hub?'
        }
        description={
          deleteDialog
            ? deleteDialog.ids.length > 1
              ? `These ${deleteDialog.ids.length} packs will be permanently removed from your Study Hub feed and will not return when you reload.`
              : `"${deleteDialog.label}" will be permanently removed from your Study Hub feed and will not come back on reload.`
            : ''
        }
        note="Any independent offline copy you already saved to My Reviewer Library or Practice will stay safe. You can restore starter sample packs anytime in Settings -> Data Backup."
        confirmLabel={deleteDialog && deleteDialog.ids.length > 1 ? 'Delete Selected' : 'Remove Pack'}
        busy={deleting}
        onCancel={() => setDeleteDialog(null)}
        onConfirm={async () => {
          if (!deleteDialog) return;
          setDeleting(true);
          const ok =
            deleteDialog.ids.length === 1
              ? await deleteStudyHubItem(deleteDialog.ids[0])
              : await deleteStudyHubItems(deleteDialog.ids);
          setDeleting(false);
          if (ok) {
            const removed = new Set(deleteDialog.ids);
            setSelectedIds((prev) => prev.filter((id) => !removed.has(id)));
            if (deleteDialog.ids.length > 1) setSelectMode(false);
            setDeleteDialog(null);
          }
        }}
      />
    </div>
  );
}
