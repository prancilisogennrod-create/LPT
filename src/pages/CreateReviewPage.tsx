import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  CheckSquare,
  ClipboardCopy,
  Clock,
  Download,
  Eye,
  FileText,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  DifficultyTier,
  ExamDeck,
  ExamMode,
  FolderSubject,
  LanguageMode,
  StoredFile,
  SubjectScope,
} from '../types/models';
import { useAppStore } from '../store/useAppStore';
import { PRC_SECONDS_PER_QUESTION, TIER_DESCRIPTIONS, TIER_ORDER } from '../constants/prcStandards';
import { detectLanguage, resolveExamLanguage } from '../utils/language';
import { formatBytes, formatShortDate, formatTimer } from '../utils/dates';
import { makeId } from '../utils/dedupe';
import { parseUploadedFile, stripEmbeddedAnswerKeys } from '../services/fileParser';
import {
  fetchGeminiServerStatus,
  generateChunkedExam,
  type GeminiServerStatus,
} from '../services/aiProvider';
import { buildCopyableAiPromptTemplate, importExamFromPasteOrFile } from '../services/examImportService';
import { downloadStoredFile } from '../storage/backup';
import { SoftPill, SubjectBadge, TierBadge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

export function CreateReviewPage() {
  const settings = useAppStore((s) => s.settings);
  const folders = useAppStore((s) => s.folders);
  const files = useAppStore((s) => s.files);
  const preloadedIds = useAppStore((s) => s.preloadedFileIdsForCreate);

  const saveFile = useAppStore((s) => s.saveFile);
  const updateFile = useAppStore((s) => s.updateFile);
  const deleteFile = useAppStore((s) => s.deleteFile);
  const deleteFiles = useAppStore((s) => s.deleteFiles);
  const createFolder = useAppStore((s) => s.createFolder);
  const togglePinFolder = useAppStore((s) => s.togglePinFolder);
  const deleteFolder = useAppStore((s) => s.deleteFolder);
  const clearPreloadedFiles = useAppStore((s) => s.clearPreloadedFiles);
  const saveDeckWithQuestions = useAppStore((s) => s.saveDeckWithQuestions);
  const startExam = useAppStore((s) => s.startExam);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const setBanner = useAppStore((s) => s.setBanner);

  const [subTab, setSubTab] = useState<'new' | 'library'>('new');

  // New AI Exam state
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [manualText, setManualText] = useState('');
  const [autoSaveUploads, setAutoSaveUploads] = useState(true);
  const [stripAnswerKeys, setStripAnswerKeys] = useState(true);
  const [isParsing, setIsParsing] = useState(false);

  const [mode, setMode] = useState<ExamMode>('Actual LET');
  const [itemCount, setItemCount] = useState<number>(10);
  const [timerOn, setTimerOn] = useState<boolean>(settings.defaultTimerOn);
  const [tier, setTier] = useState<DifficultyTier>('Actual LET');
  const [title, setTitle] = useState('');
  const [scope, setScope] = useState<SubjectScope>('ProfEd');
  const [languageMode, setLanguageMode] = useState<LanguageMode>('Auto-match');

  // Generation progress
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressState, setProgressState] = useState({
    currentBatch: 0,
    totalBatches: 1,
    generatedCount: 0,
    targetCount: 10,
    statusMessage: '',
  });

  // Paste / Import Modal
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteJson, setPasteJson] = useState('');
  const [pasteTitle, setPasteTitle] = useState('');

  // Library state
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderSubject, setNewFolderSubject] = useState<FolderSubject>('ProfEd');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [previewFile, setPreviewFile] = useState<StoredFile | null>(null);
  const [editingFile, setEditingFile] = useState<StoredFile | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [moveFolderDraft, setMoveFolderDraft] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { type: 'file'; id: string; label: string }
    | { type: 'files'; ids: string[]; label: string }
    | { type: 'folder'; id: string; label: string; fileCount: number }
    | null
  >(null);
  const [librarySelectMode, setLibrarySelectMode] = useState(false);
  const [librarySelectedIds, setLibrarySelectedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [geminiStatus, setGeminiStatus] = useState<GeminiServerStatus | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void fetchGeminiServerStatus().then((status) => {
      if (active) setGeminiStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (preloadedIds.length > 0) {
      setSelectedFileIds(preloadedIds);
      setSubTab('new');
      clearPreloadedFiles();
    }
  }, [preloadedIds, clearPreloadedFiles]);

  // Keep draft selection arrays free of dangling IDs after deletions.
  useEffect(() => {
    const validIds = new Set(files.map((f) => f.id));
    setSelectedFileIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
    setLibrarySelectedIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [files]);

  const selectedFiles = files.filter((f) => selectedFileIds.includes(f.id));
  const combinedRawText = [
    ...selectedFiles.map((f) => f.extractedText).filter(Boolean),
    manualText.trim(),
  ]
    .filter(Boolean)
    .join('\n\n---\n\n');

  const detectedKeyPresent = selectedFiles.some((f) => f.hasEmbeddedAnswerKey);
  const previewText = stripAnswerKeys ? stripEmbeddedAnswerKeys(combinedRawText) : combinedRawText;
  const detectedLang = detectLanguage(previewText);
  const effectiveLang = resolveExamLanguage(languageMode, detectedLang);
  const collectedImages = selectedFiles.flatMap((f) =>
    f.imagePagesDataUrls?.length
      ? f.imagePagesDataUrls
      : f.imagePreviewDataUrl
        ? [f.imagePreviewDataUrl]
        : []
  );

  const estimatedPacingSeconds = (PRC_SECONDS_PER_QUESTION[scope] ?? 68) * itemCount;

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setIsParsing(true);
    try {
      const targetFolder =
        folders.find((f) => f.subject === scope)?.id ?? folders[0]?.id ?? 'folder-gened';
      const newlyAddedIds: string[] = [];
      let scannedCount = 0;

      for (const rawFile of Array.from(fileList)) {
        const parsed = await parseUploadedFile(rawFile);
        if (parsed.isScannedOrImage) scannedCount += 1;

        const stored: StoredFile = {
          id: makeId('file'),
          name: parsed.name,
          mimeType: parsed.mimeType,
          sizeBytes: parsed.sizeBytes,
          blobData: autoSaveUploads ? parsed.blobData : undefined,
          imagePreviewDataUrl: parsed.imagePreviewDataUrl,
          imagePagesDataUrls: parsed.imagePagesDataUrls,
          extractedText: parsed.extractedText,
          detectedLanguage: parsed.detectedLanguage,
          hasEmbeddedAnswerKey: parsed.hasEmbeddedAnswerKey,
          folderId: targetFolder,
          subject: scope,
          uploaderName: settings.displayName,
          createdAt: new Date().toISOString(),
          isPinned: false,
          source: 'upload',
        };

        await saveFile(stored);
        newlyAddedIds.push(stored.id);
      }

      setSelectedFileIds((prev) => Array.from(new Set([...prev, ...newlyAddedIds])));
      setBanner(
        scannedCount > 0
          ? `Saved ${newlyAddedIds.length} file(s). Scanned/image file detected — will send directly to Vision AI.`
          : `Saved & extracted text from ${newlyAddedIds.length} file(s) into My Reviewer Library.`,
        'success'
      );
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Failed to parse selected file.', 'error');
    } finally {
      setIsParsing(false);
    }
  }

  async function handleCopyPromptTemplate() {
    const prompt = buildCopyableAiPromptTemplate({
      subject: scope,
      tier,
      language: effectiveLang,
      itemCount,
      sourcePreview: previewText,
    });
    try {
      await navigator.clipboard.writeText(prompt);
      setBanner('Copied strict PRC AI Prompt Template! Paste it into Gemini or ChatGPT, then import the returned JSON here.', 'success');
    } catch {
      setPasteJson('');
      setShowPasteModal(true);
      setBanner('Clipboard blocked — you can copy/paste inside the import box.', 'info');
    }
  }

  async function handlePasteImportSubmit() {
    try {
      const { questions, warnings } = importExamFromPasteOrFile(pasteJson, {
        subject: scope,
        tier,
        language: effectiveLang,
      });
      const deck: ExamDeck = {
        id: makeId('deck_imp'),
        title: pasteTitle.trim() || `Imported ${scope} Exam (${questions.length} Items)`,
        subject: scope,
        tier,
        language: effectiveLang,
        itemCount: questions.length,
        questionIds: questions.map((q) => q.id),
        sourceFileIds: selectedFileIds,
        source: 'imported',
        bestScorePercent: null,
        attemptsCount: 0,
        createdAt: new Date().toISOString(),
      };
      await saveDeckWithQuestions(deck, questions);
      setShowPasteModal(false);
      setPasteJson('');
      setPasteTitle('');
      if (warnings.length > 0) setBanner(warnings[0], 'info');
      await startExam({
        deck,
        questions,
        mode,
        itemCount: questions.length,
        timerEnabled: timerOn,
        isRetake: false,
      });
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Invalid JSON exam format.', 'error');
    }
  }

  async function handleGenerateExam() {
    setIsGenerating(true);
    setProgressState({
      currentBatch: 1,
      totalBatches: Math.max(1, Math.ceil(itemCount / 10)),
      generatedCount: 0,
      targetCount: itemCount,
      statusMessage: 'Preparing reviewer chunks...',
    });

    try {
      const result = await generateChunkedExam({
        sourceText: previewText,
        imageDataUrls: collectedImages,
        subject: scope,
        tier,
        language: effectiveLang,
        itemCount,
        settings,
        sourceFileIds: selectedFileIds,
        onProgress: (p) => setProgressState(p),
      });

      const finalTitle =
        title.trim() ||
        `${scope === 'GenEd' ? 'Gen Ed' : scope === 'ProfEd' ? 'Prof Ed' : scope} • ${tier} (${result.questions.length} Items)`;

      const deck: ExamDeck = {
        id: makeId('deck_ai'),
        title: finalTitle,
        subject: scope,
        tier,
        language: effectiveLang,
        itemCount: result.questions.length,
        questionIds: result.questions.map((q) => q.id),
        sourceFileIds: selectedFileIds,
        source: 'ai_generated',
        bestScorePercent: null,
        attemptsCount: 0,
        createdAt: new Date().toISOString(),
      };

      await saveDeckWithQuestions(deck, result.questions);
      if (result.warnings.length > 0) {
        setBanner(result.warnings[0], result.usedDemoFallback ? 'info' : 'warning');
      }

      await startExam({
        deck,
        questions: result.questions,
        mode,
        itemCount: result.questions.length,
        timerEnabled: timerOn,
        isRetake: false,
      });
    } catch (err) {
      setBanner(
        err instanceof Error
          ? err.message
          : 'Could not generate exam. Check your AI settings or use Paste / Import Exam.',
        'error'
      );
    } finally {
      setIsGenerating(false);
    }
  }

  const visibleLibraryFiles = files.filter((f) =>
    activeFolderId === 'all' ? true : f.folderId === activeFolderId
  );

  return (
    <div className="space-y-5">
      {/* Header + Top Segmented Toggle */}
      <header className="space-y-3">
        <div>
          <h1 className="font-display-serif text-2xl font-bold text-[var(--text-primary)]">
            Create Review
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Generate competency-first exams from your reviewers, paste external AI JSON, or manage saved folders.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] p-1">
          <button
            type="button"
            onClick={() => setSubTab('new')}
            className={`min-h-[40px] rounded-full text-xs font-bold transition-colors ${
              subTab === 'new'
                ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
            }`}
          >
            New AI Exam
          </button>
          <button
            type="button"
            onClick={() => setSubTab('library')}
            className={`min-h-[40px] rounded-full text-xs font-bold transition-colors ${
              subTab === 'library'
                ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
            }`}
          >
            My Reviewer Library ({files.length})
          </button>
        </div>
      </header>

      {/* ==================== NEW AI EXAM ==================== */}
      {subTab === 'new' && (
        <div className="space-y-4">
          {/* Non-blocking API Setup Helper / Connected Status Banner */}
          {settings.aiProvider === 'gemini' && (settings.aiApiKey.trim() || geminiStatus?.builtinAvailable) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] p-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[var(--accent-text)]">
                  {settings.aiApiKey.trim()
                    ? 'Connected via custom Gemini API key'
                    : 'Connected via AI Studio built-in Gemini'}
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Model: <span className="font-mono">{settings.aiModelName.trim() || 'gemini-helium'}</span> · Ready for file and image-to-exam generation in safe 10-item batches.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('about')}
                className="shrink-0 rounded-full border border-[var(--accent)]/40 bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-text)]"
              >
                AI Settings
              </button>
            </div>
          )}

          {settings.aiProvider === 'local_demo' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] p-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[var(--accent-text)]">
                  Local Demo Mode Active (Zero Key Required)
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Test the full workflow immediately offline, switch to Google Gemini in Settings (ready to use), or use Paste / Import Exam.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('about')}
                className="shrink-0 rounded-full border border-[var(--accent)]/40 bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-text)]"
              >
                Open Settings
              </button>
            </div>
          )}

          {/* STEP 1 */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Step 1 — Upload Files / Images or Pick Saved Folders
              </h2>
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                PDF, DOCX, TXT, PPTX, JPG, PNG, WEBP
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isParsing}
                className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--accent)]/45 bg-[var(--accent-soft)]/60 p-3 text-center transition-colors hover:bg-[var(--accent-soft)]"
              >
                <Upload className="h-5 w-5 text-[var(--accent)]" />
                <span className="text-xs font-bold text-[var(--accent-text)]">
                  {isParsing ? 'Reading file...' : 'Upload Documents'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                disabled={isParsing}
                className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3 text-center transition-colors hover:border-[var(--accent)]/45"
              >
                <ImageIcon className="h-5 w-5 text-[var(--accent)]" />
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  Batch Upload Images
                </span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.pptx,.txt,.md,.csv,application/pdf,text/plain"
                className="hidden"
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={imageInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {/* Pick from Saved Library */}
            {files.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                  Saved Library Files (tap to combine):
                </p>
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                  {files.map((f) => {
                    const active = selectedFileIds.includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() =>
                          setSelectedFileIds((prev) =>
                            prev.includes(f.id) ? prev.filter((id) => id !== f.id) : [...prev, f.id]
                          )
                        }
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-on)]'
                            : 'border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                        }`}
                      >
                        <FileText className="h-3 w-3" />
                        <span className="max-w-[160px] truncate">{f.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Thumbnail Strip for images/scanned pages */}
            {collectedImages.length > 0 && (
              <div className="space-y-1.5">
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                  Scanned/image file detected — will send directly to Vision AI ({collectedImages.length} image{collectedImages.length === 1 ? '' : 's'}).
                </p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {collectedImages.map((src, i) => (
                    <img
                      key={i}
                      src={src}
                      alt={`Uploaded reviewer page ${i + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-20 w-20 shrink-0 rounded-xl border border-[var(--border-hairline)] object-cover"
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Editable Extracted Text Preview */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Extracted Text Preview (editable)
                </label>
                {previewText.length > 0 && (
                  <SoftPill>Detected: {detectedLang}</SoftPill>
                )}
              </div>
              <textarea
                rows={4}
                value={manualText || (selectedFiles.length > 0 ? previewText : '')}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="Extracted text from your PDF/DOCX/PPTX/TXT appears here — or paste notes directly..."
                className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            {/* Toggles */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={autoSaveUploads}
                  onChange={(e) => setAutoSaveUploads(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                Auto-save uploads to My Reviewer Library
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={stripAnswerKeys}
                  onChange={(e) => setStripAnswerKeys(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                Hide/strip embedded answer keys{detectedKeyPresent ? ' (key detected!)' : ''}
              </label>
            </div>

            {/* Backup Import Path */}
            <div className="flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-3">
              <button
                type="button"
                onClick={() => setShowPasteModal(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--accent)]" />
                Paste / Import Exam (JSON)
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPromptTemplate()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
              >
                <ClipboardCopy className="h-3.5 w-3.5 text-[var(--accent)]" />
                Copy AI Prompt Template
              </button>
            </div>
          </section>

          {/* STEP 2 */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-xs">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Step 2 — Mode, Exam Length & Timer
            </h2>

            <div className="grid grid-cols-2 gap-2.5">
              {([
                { id: 'Actual LET', desc: 'No hints until submit + auto-isolated mistakes' },
                { id: 'Drill', desc: 'Instant rationalization after every item' },
              ] as Array<{ id: ExamMode; desc: string }>).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`rounded-2xl border p-3 text-left transition-colors ${
                    mode === m.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface)]'
                  }`}
                >
                  <p className="text-xs font-bold text-[var(--text-primary)]">{m.id} Mode</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{m.desc}</p>
                </button>
              ))}
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                Exam Length (auto-chunked in safe 10-item batches)
              </p>
              <div className="flex flex-wrap gap-2">
                {[10, 20, 30, 50, 100, 150].map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => setItemCount(len)}
                    className={`tabular-nums min-h-[38px] rounded-full border px-4 py-1.5 text-xs font-semibold ${
                      itemCount === len
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-on)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-primary)]'
                    }`}
                  >
                    {len} items
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-4 py-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--accent)]" />
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    PRC LET Timer ({formatTimer(estimatedPacingSeconds)})
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Auto-scaled to {scope} board pacing
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={timerOn}
                onClick={() => setTimerOn((v) => !v)}
                className={`relative h-7 w-12 rounded-full transition-colors ${
                  timerOn ? 'bg-[var(--accent)]' : 'bg-stone-300 dark:bg-stone-700'
                }`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    timerOn ? 'left-6' : 'left-1'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* STEP 3 — STRICT ASCENDING ORDER */}
          <section className="space-y-2.5 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-xs">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Step 3 — Select AI Analysis Tier
            </h2>

            <div className="space-y-2">
              {TIER_ORDER.map((t, idx) => {
                const meta = TIER_DESCRIPTIONS[t];
                const active = tier === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTier(t)}
                    className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]/70'
                        : 'border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-xs font-bold text-[var(--text-primary)] border border-[var(--border-hairline)]">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <TierBadge tier={t} />
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          {t === 'HOTS' ? 'Higher-Order Thinking (HOTS)' : t}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">· {meta.subtitle}</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {meta.detail}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* STEP 4 */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-xs">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Step 4 — Title, Scope & Strict Language Match
            </h2>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Exam Title (optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., DepEd Child Protection & Assessment Mock"
                className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">Subject Scope</p>
              <div className="flex flex-wrap gap-2">
                {(['GenEd', 'ProfEd', 'Major', 'Mixed'] as SubjectScope[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScope(s)}
                    className={`min-h-[38px] rounded-full border px-4 py-1.5 text-xs font-semibold ${
                      scope === s
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-on)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-primary)]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                Language Match (currently: {effectiveLang})
              </p>
              <div className="flex flex-wrap gap-2">
                {(['Auto-match', 'English', 'Filipino', 'Taglish'] as LanguageMode[]).map((lm) => (
                  <button
                    key={lm}
                    type="button"
                    onClick={() => setLanguageMode(lm)}
                    className={`min-h-[38px] rounded-full border px-4 py-1.5 text-xs font-semibold ${
                      languageMode === lm
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-primary)]'
                    }`}
                  >
                    {lm}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Progress Bar while Generating */}
          {isGenerating && (
            <div className="rounded-3xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[var(--accent-text)]">
                <span>{progressState.statusMessage}</span>
                <span className="tabular-nums">
                  {Math.round(
                    (progressState.generatedCount / Math.max(1, progressState.targetCount)) * 100
                  )}
                  %
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                  style={{
                    width: `${Math.max(
                      8,
                      Math.round(
                        (progressState.generatedCount / Math.max(1, progressState.targetCount)) * 100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Primary CTA (Safely above BottomNav because of AppShell safe-scroll-bottom) */}
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void handleGenerateExam()}
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3.5 text-base font-bold text-[var(--accent-on)] shadow-md transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            <Sparkles className="h-5 w-5" />
            {isGenerating ? 'Generating Chunked Exam...' : 'Generate AI Exam'}
          </button>
        </div>
      )}

      {/* ==================== MY REVIEWER LIBRARY ==================== */}
      {subTab === 'library' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Saved Folders</h2>
            <div className="flex items-center gap-2">
              {files.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setLibrarySelectMode((v) => {
                      if (v) setLibrarySelectedIds([]);
                      return !v;
                    });
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    librarySelectMode
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  {librarySelectMode ? 'Done' : 'Select'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNewFolder(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-text)]"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                New Folder
              </button>
            </div>
          </div>

          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActiveFolderId('all')}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                activeFolderId === 'all'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-on)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)]'
              }`}
            >
              All Files ({files.length})
            </button>
            {folders.map((folder) => {
              const count = files.filter((f) => f.folderId === folder.id).length;
              return (
                <div key={folder.id} className="inline-flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveFolderId(folder.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                      activeFolderId === folder.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Folder className="h-3.5 w-3.5" style={{ color: folder.colorTag }} />
                    {folder.name} ({count})
                  </button>
                  <button
                    type="button"
                    onClick={() => void togglePinFolder(folder.id)}
                    title="Pin folder to Home"
                    aria-label={`Pin ${folder.name}`}
                    className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${folder.isPinned ? 'fill-[var(--accent)] text-[var(--accent)]' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteConfirm({
                        type: 'folder',
                        id: folder.id,
                        label: folder.name,
                        fileCount: count,
                      })
                    }
                    title={`Delete folder ${folder.name}`}
                    aria-label={`Delete folder ${folder.name}`}
                    className="rounded-full p-1 text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {(librarySelectMode || librarySelectedIds.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-4 py-2.5">
              <span className="text-xs font-semibold text-[var(--accent-text)]">
                {librarySelectedIds.length} file{librarySelectedIds.length === 1 ? '' : 's'} selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setLibrarySelectedIds(
                      librarySelectedIds.length === visibleLibraryFiles.length
                        ? []
                        : visibleLibraryFiles.map((f) => f.id)
                    )
                  }
                  className="text-xs font-semibold text-[var(--text-secondary)] hover:underline"
                >
                  {librarySelectedIds.length === visibleLibraryFiles.length &&
                  visibleLibraryFiles.length > 0
                    ? 'Clear'
                    : 'Select Visible'}
                </button>
                <button
                  type="button"
                  disabled={librarySelectedIds.length === 0}
                  onClick={() => {
                    setSelectedFileIds(librarySelectedIds);
                    setLibrarySelectedIds([]);
                    setLibrarySelectMode(false);
                    setSubTab('new');
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-on)] disabled:opacity-50"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Combine in Create Review
                </button>
                <button
                  type="button"
                  disabled={librarySelectedIds.length === 0}
                  onClick={() =>
                    setDeleteConfirm({
                      type: 'files',
                      ids: librarySelectedIds,
                      label: `${librarySelectedIds.length} selected file${librarySelectedIds.length === 1 ? '' : 's'}`,
                    })
                  }
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete ({librarySelectedIds.length})
                </button>
              </div>
            </div>
          )}

          {visibleLibraryFiles.length === 0 ? (
            <EmptyState
              icon={<Folder className="h-6 w-6" />}
              title="This folder has no saved files yet"
              description="Upload PDFs, DOCX, PPTX, TXT, or images in New AI Exam and they stay here permanently offline."
              action={
                <button
                  type="button"
                  onClick={() => setSubTab('new')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Upload Reviewer
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {visibleLibraryFiles.map((file) => {
                const checked = librarySelectedIds.includes(file.id);
                return (
                  <article
                    key={file.id}
                    className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 shadow-xs"
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        aria-label={`Select ${file.name}`}
                        onChange={() =>
                          setLibrarySelectedIds((prev) =>
                            prev.includes(file.id)
                              ? prev.filter((id) => id !== file.id)
                              : [...prev, file.id]
                          )
                        }
                        className="mt-1 h-4 w-4 accent-[var(--accent)]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-1.5">
                          <SubjectBadge subject={file.subject} />
                          <SoftPill>{file.detectedLanguage}</SoftPill>
                          {file.hasEmbeddedAnswerKey && <SoftPill>Key detected</SoftPill>}
                        </div>
                        <h3 className="truncate text-sm font-bold text-[var(--text-primary)]">
                          {file.name}
                        </h3>
                        <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                          {formatBytes(file.sizeBytes)} · Saved {formatShortDate(file.createdAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void updateFile(file.id, { isPinned: !file.isPinned })}
                        aria-label="Pin file"
                        className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
                      >
                        <Bookmark
                          className={`h-4 w-4 ${file.isPinned ? 'fill-[var(--accent)] text-[var(--accent)]' : ''}`}
                        />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-hairline)] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFileIds([file.id]);
                          setSubTab('new');
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-on)]"
                      >
                        <Play className="h-3 w-3" />
                        Use in Exam
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        <Eye className="h-3 w-3" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => void downloadStoredFile(file)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        <Download className="h-3 w-3" />
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFile(file);
                          setRenameDraft(file.name);
                          setMoveFolderDraft(file.folderId);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteConfirm({ type: 'file', id: file.id, label: file.name })
                        }
                        aria-label={`Delete ${file.name}`}
                        title="Delete saved file"
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {activeFolderId !== 'all' && folders.some((x) => x.id === activeFolderId) && (
            <button
              type="button"
              onClick={() => {
                const f = folders.find((x) => x.id === activeFolderId);
                if (f) {
                  setDeleteConfirm({
                    type: 'folder',
                    id: f.id,
                    label: f.name,
                    fileCount: files.filter((x) => x.folderId === f.id).length,
                  });
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:underline dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete current folder
            </button>
          )}
        </div>
      )}

      {/* Paste / Import Exam Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Paste / Import Exam JSON
              </h2>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="rounded-full p-1 text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Paste the JSON returned by Gemini or ChatGPT after using Copy AI Prompt Template. Zero API key needed!
            </p>
            <input
              type="text"
              value={pasteTitle}
              onChange={(e) => setPasteTitle(e.target.value)}
              placeholder="Exam Title (optional)"
              className="mt-3 w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
            />
            <textarea
              rows={8}
              value={pasteJson}
              onChange={(e) => setPasteJson(e.target.value)}
              placeholder='Paste {"questions": [ ... ]} or a raw JSON array here...'
              className="mt-2.5 w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handlePasteImportSubmit()}
              className="mt-4 w-full min-h-[46px] rounded-full bg-[var(--accent)] py-2.5 text-sm font-bold text-[var(--accent-on)]"
            >
              Validate, Save & Start Exam
            </button>
          </div>
        </div>
      )}

      {/* New Folder Modal */}
      {showNewFolder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">New Folder</h2>
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="e.g., Assessment & TOS"
              className="mt-3 w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
            />
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(['GenEd', 'ProfEd', 'Major', 'Custom'] as FolderSubject[]).map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setNewFolderSubject(sub)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    newFolderSubject === sub
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setShowNewFolder(false)}
                className="flex-1 rounded-full border border-[var(--border-hairline)] py-2 text-xs font-semibold text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const colorMap: Record<FolderSubject, string> = {
                    GenEd: '#5B8266',
                    ProfEd: '#6A7BA2',
                    Major: '#B86B85',
                    Custom: '#7C5A46',
                  };
                  await createFolder(newFolderName, newFolderSubject, colorMap[newFolderSubject]);
                  setNewFolderName('');
                  setShowNewFolder(false);
                }}
                className="flex-1 rounded-full bg-[var(--accent)] py-2 text-xs font-semibold text-[var(--accent-on)]"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview File Modal */}
      {previewFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[82vh] w-full max-w-xl flex-col rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-2xl">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">{previewFile.name}</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {previewFile.detectedLanguage} · {formatBytes(previewFile.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="rounded-full p-1 text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3">
              {previewFile.imagePreviewDataUrl && (
                <img
                  src={previewFile.imagePreviewDataUrl}
                  alt={previewFile.name}
                  referrerPolicy="no-referrer"
                  className="max-h-64 w-full rounded-2xl border border-[var(--border-hairline)] object-contain bg-[var(--surface-subtle)]"
                />
              )}
              <pre className="whitespace-pre-wrap rounded-2xl bg-[var(--surface-subtle)] p-4 font-sans text-xs leading-relaxed text-[var(--text-secondary)]">
                {previewFile.extractedText || 'Image/scanned file — no embedded text extracted.'}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Rename / Move File Modal */}
      {editingFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-6 shadow-2xl">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Rename or Move File</h2>
            <input
              type="text"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              className="mt-3 w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
            />
            <select
              value={moveFolderDraft}
              onChange={(e) => setMoveFolderDraft(e.target.value)}
              className="mt-2.5 w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
            >
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  Move to: {f.name}
                </option>
              ))}
            </select>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setEditingFile(null)}
                className="flex-1 rounded-full border border-[var(--border-hairline)] py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await updateFile(editingFile.id, {
                    name: renameDraft.trim() || editingFile.name,
                    folderId: moveFolderDraft,
                  });
                  setEditingFile(null);
                }}
                className="flex-1 rounded-full bg-[var(--accent)] py-2 text-xs font-semibold text-[var(--accent-on)]"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Delete Confirmation Modal */}
      <ConfirmDialog
        open={Boolean(deleteConfirm)}
        title={
          deleteConfirm?.type === 'folder'
            ? `Delete folder "${deleteConfirm.label}"?`
            : deleteConfirm?.type === 'files'
              ? `Delete ${deleteConfirm.ids.length} saved files?`
              : 'Delete saved file?'
        }
        description={
          deleteConfirm?.type === 'folder'
            ? deleteConfirm.fileCount > 0
              ? `This folder contains ${deleteConfirm.fileCount} saved file${deleteConfirm.fileCount === 1 ? '' : 's'}. Choose what should happen to them.`
              : `This empty folder will be removed from this device.`
            : deleteConfirm?.type === 'files'
              ? `${deleteConfirm.ids.length} selected files will be permanently removed from this device.`
              : deleteConfirm
                ? `"${deleteConfirm.label}" will be permanently removed from this device.`
                : ''
        }
        note={
          deleteConfirm?.type === 'folder'
            ? 'Previously generated exams are not affected.'
            : 'Deleting a source file removes it from My Reviewer Library without breaking exams you already generated.'
        }
        confirmLabel={deleteConfirm?.type === 'files' ? 'Delete Selected' : 'Confirm Delete'}
        busy={deleting}
        onCancel={() => setDeleteConfirm(null)}
        onConfirm={
          deleteConfirm?.type === 'file'
            ? async () => {
                setDeleting(true);
                const ok = await deleteFile(deleteConfirm.id);
                setDeleting(false);
                if (ok) {
                  setLibrarySelectedIds((prev) => prev.filter((id) => id !== deleteConfirm.id));
                  setDeleteConfirm(null);
                }
              }
            : deleteConfirm?.type === 'files'
              ? async () => {
                  setDeleting(true);
                  const ok = await deleteFiles(deleteConfirm.ids);
                  setDeleting(false);
                  if (ok) {
                    setLibrarySelectedIds([]);
                    setLibrarySelectMode(false);
                    setDeleteConfirm(null);
                  }
                }
              : undefined
        }
        actions={
          deleteConfirm?.type === 'folder'
            ? deleteConfirm.fileCount > 0
              ? [
                  {
                    label: 'Delete folder & move files to Unfiled',
                    variant: 'primary',
                    onClick: async () => {
                      setDeleting(true);
                      const ok = await deleteFolder(deleteConfirm.id, 'move');
                      setDeleting(false);
                      if (ok) {
                        setActiveFolderId('all');
                        setDeleteConfirm(null);
                      }
                    },
                  },
                  {
                    label: 'Delete folder and all files inside',
                    variant: 'danger',
                    onClick: async () => {
                      setDeleting(true);
                      const ok = await deleteFolder(deleteConfirm.id, 'delete_all');
                      setDeleting(false);
                      if (ok) {
                        setActiveFolderId('all');
                        setDeleteConfirm(null);
                      }
                    },
                  },
                ]
              : [
                  {
                    label: 'Delete Folder',
                    variant: 'danger',
                    onClick: async () => {
                      setDeleting(true);
                      const ok = await deleteFolder(deleteConfirm.id, 'move');
                      setDeleting(false);
                      if (ok) {
                        setActiveFolderId('all');
                        setDeleteConfirm(null);
                      }
                    },
                  },
                ]
            : undefined
        }
      />
    </div>
  );
}
