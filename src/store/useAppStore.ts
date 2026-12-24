import { create } from 'zustand';
import type {
  ActiveSession,
  BackupPayload,
  ExamAttempt,
  ExamDeck,
  LaunchExamConfig,
  MistakeEntry,
  OptionKey,
  Question,
  ReviewerFolder,
  StoredFile,
  StudyHubItem,
  TabId,
  UserSettings,
} from '../types/models';
import {
  db,
  KV_KEYS,
  readActiveSessionFromDb,
  readKv,
  readSettingsFromDb,
  readStreakFromDb,
  writeActiveSessionToDb,
  writeKv,
  writeSettingsToDb,
  writeStreakToDb,
} from '../storage/db';
import { loadAllPracticeBanks } from '../data/practice';
import {
  buildSeedStudyHubItems,
  DEFAULT_SETTINGS,
  SEED_ATTEMPTS,
  SEED_FILES,
  SEED_FOLDERS,
  SEED_MISTAKES,
} from '../data/seedData';
import { dedupeStudyHubItems, makeId } from '../utils/dedupe';
import { prepareExamQuestions } from '../utils/shuffle';
import { PRC_SECONDS_PER_QUESTION } from '../constants/prcStandards';
import { calcPercent } from '../utils/scoring';
import { computeNextStreak, sortAttemptsNewestFirst } from '../utils/dates';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface AppState {
  hydrated: boolean;
  activeTab: TabId;
  settings: UserSettings;
  folders: ReviewerFolder[];
  files: StoredFile[];
  decks: ExamDeck[];
  questions: Question[];
  attempts: ExamAttempt[];
  mistakes: MistakeEntry[];
  studyHubItems: StudyHubItem[];
  activeSession: ActiveSession | null;
  runningExam: boolean;
  preloadedFileIdsForCreate: string[];
  streakDays: number;
  lastStudyDate: string | null;
  banner: ToastMessage | null;

  hydrate: () => Promise<void>;
  setActiveTab: (tab: TabId) => void;
  setBanner: (text: string, tone?: ToastMessage['tone']) => void;
  clearBanner: () => void;
  updateSettings: (partial: Partial<UserSettings>) => Promise<void>;

  // Folder & File Library actions
  createFolder: (name: string, subject: ReviewerFolder['subject'], colorTag?: string) => Promise<ReviewerFolder>;
  togglePinFolder: (folderId: string) => Promise<void>;
  deleteFolder: (folderId: string) => Promise<void>;
  saveFile: (file: StoredFile) => Promise<void>;
  updateFile: (fileId: string, partial: Partial<StoredFile>) => Promise<void>;
  deleteFile: (fileId: string) => Promise<void>;
  openCreateWithFiles: (fileIds: string[]) => void;
  clearPreloadedFiles: () => void;

  // Deck & Question actions
  saveDeckWithQuestions: (deck: ExamDeck, newQuestions: Question[]) => Promise<void>;
  deleteDeck: (deckId: string) => Promise<void>;
  appendQuestionsToPracticeDeck: (deckId: string, newQuestions: Question[]) => Promise<void>;

  // Exam Engine lifecycle
  startExam: (config: LaunchExamConfig) => Promise<void>;
  resumeActiveSession: () => void;
  exitExamToBackground: () => void;
  discardActiveSession: () => Promise<void>;
  recordSessionAnswer: (questionId: string, key: OptionKey) => Promise<void>;
  setSessionIndex: (index: number) => Promise<void>;
  tickSessionTimer: (remainingSeconds: number) => Promise<void>;
  completeActiveExam: () => Promise<ExamAttempt | null>;

  // Mistake Bank
  rehearseMistakeBank: (mode?: 'Drill' | 'Actual LET') => Promise<void>;

  // Study Hub actions
  addStudyHubItem: (item: StudyHubItem) => Promise<{ added: boolean }>;
  flagStudyHubItem: (itemId: string) => Promise<void>;
  saveHubFileToLibrary: (item: StudyHubItem) => Promise<StoredFile | null>;
  saveHubDeckLocally: (item: StudyHubItem) => Promise<ExamDeck | null>;

  // Backup & SEPARATE Resets
  restoreFromBackup: (payload: BackupPayload) => Promise<void>;
  resetStatsAndMistakesOnly: () => Promise<void>;
  clearReviewerLibraryOnly: () => Promise<void>;
}

function applyThemeAttributes(settings: UserSettings) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', settings.moodTheme);
  root.setAttribute('data-font', settings.fontSize);
  if (settings.darkMode) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    const colorMap: Record<UserSettings['moodTheme'], string> = {
      Matcha: settings.darkMode ? '#1C1D1B' : '#5B8266',
      Blush: settings.darkMode ? '#1E1B1C' : '#B86B85',
      Cozy: settings.darkMode ? '#1D1A18' : '#7C5A46',
    };
    metaTheme.setAttribute('content', colorMap[settings.moodTheme]);
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  activeTab: 'home',
  settings: DEFAULT_SETTINGS,
  folders: [],
  files: [],
  decks: [],
  questions: [],
  attempts: [],
  mistakes: [],
  studyHubItems: [],
  activeSession: null,
  runningExam: false,
  preloadedFileIdsForCreate: [],
  streakDays: 3,
  lastStudyDate: null,
  banner: null,

  hydrate: async () => {
    try {
      const alreadySeeded = await readKv<boolean>(KV_KEYS.SEEDED);
      const { decks: practiceDecks, questions: practiceQuestions } = await loadAllPracticeBanks();

      if (!alreadySeeded) {
        await writeSettingsToDb(DEFAULT_SETTINGS);
        await db.folders.bulkPut(SEED_FOLDERS);
        await db.files.bulkPut(SEED_FILES);
        await db.questions.bulkPut(practiceQuestions);

        // Compute starter deck stats strictly from SEED_ATTEMPTS
        const seededDecks = practiceDecks.map((d) => {
          const deckAtts = SEED_ATTEMPTS.filter((a) => a.deckId === d.id);
          if (deckAtts.length === 0) return d;
          const best = Math.max(...deckAtts.map((a) => calcPercent(a.correctCount, a.totalItems)));
          return { ...d, bestScorePercent: best, attemptsCount: deckAtts.length };
        });

        await db.decks.bulkPut(seededDecks);
        await db.attempts.bulkPut(SEED_ATTEMPTS);
        await db.mistakes.bulkPut(SEED_MISTAKES);
        await db.studyHubItems.bulkPut(buildSeedStudyHubItems());
        await writeStreakToDb({ streakDays: 4, lastStudyDate: new Date().toISOString().slice(0, 10) });
        await writeKv(KV_KEYS.SEEDED, true);
      } else {
        // Ensure built-in practice questions/decks always exist even after resets
        const existingQIds = new Set((await db.questions.toArray()).map((q) => q.id));
        const missingQs = practiceQuestions.filter((q) => !existingQIds.has(q.id));
        if (missingQs.length > 0) await db.questions.bulkPut(missingQs);

        const existingDeckIds = new Set((await db.decks.toArray()).map((d) => d.id));
        const missingDecks = practiceDecks.filter((d) => !existingDeckIds.has(d.id));
        if (missingDecks.length > 0) await db.decks.bulkPut(missingDecks);
      }

      const [settings, folders, files, decks, questions, attempts, mistakes, rawHub, activeSession, streak] =
        await Promise.all([
          readSettingsFromDb(),
          db.folders.toArray(),
          db.files.toArray(),
          db.decks.toArray(),
          db.questions.toArray(),
          db.attempts.toArray(),
          db.mistakes.toArray(),
          db.studyHubItems.toArray(),
          readActiveSessionFromDb(),
          readStreakFromDb(),
        ]);

      const mergedSettings = { ...DEFAULT_SETTINGS, ...(settings ?? {}) };
      applyThemeAttributes(mergedSettings);

      set({
        hydrated: true,
        settings: mergedSettings,
        folders,
        files,
        decks,
        questions,
        attempts: sortAttemptsNewestFirst(attempts),
        mistakes,
        studyHubItems: dedupeStudyHubItems(rawHub),
        activeSession,
        streakDays: streak.streakDays || 0,
        lastStudyDate: streak.lastStudyDate,
      });
    } catch (err) {
      console.error('Failed to hydrate local IndexedDB:', err);
      applyThemeAttributes(DEFAULT_SETTINGS);
      set({ hydrated: true, banner: { id: makeId('err'), text: 'Local storage could not initialize completely. Please check browser storage permissions.', tone: 'warning' } });
    }
  },

  setActiveTab: (tab) => set({ activeTab: tab, runningExam: false }),

  setBanner: (text, tone = 'info') => set({ banner: { id: makeId('msg'), text, tone } }),
  clearBanner: () => set({ banner: null }),

  updateSettings: async (partial) => {
    const next = { ...get().settings, ...partial };
    // Clamp personal mastery goal between 75 and 95
    next.passingGoalPercent = Math.max(75, Math.min(95, Math.round(next.passingGoalPercent)));
    applyThemeAttributes(next);
    await writeSettingsToDb(next);
    set({ settings: next });
  },

  createFolder: async (name, subject, colorTag = '#5B8266') => {
    const now = new Date().toISOString();
    const folder: ReviewerFolder = {
      id: makeId('folder'),
      name: name.trim() || 'Untitled Folder',
      subject,
      colorTag,
      isPinned: false,
      createdAt: now,
      updatedAt: now,
    };
    await db.folders.put(folder);
    set((s) => ({ folders: [folder, ...s.folders] }));
    return folder;
  },

  togglePinFolder: async (folderId) => {
    const target = get().folders.find((f) => f.id === folderId);
    if (!target) return;
    const updated = { ...target, isPinned: !target.isPinned, updatedAt: new Date().toISOString() };
    await db.folders.put(updated);
    set((s) => ({ folders: s.folders.map((f) => (f.id === folderId ? updated : f)) }));
  },

  deleteFolder: async (folderId) => {
    await db.folders.delete(folderId);
    // Keep files safe by moving them to the first remaining folder or General
    const remaining = get().folders.filter((f) => f.id !== folderId);
    const fallbackFolderId = remaining[0]?.id ?? 'folder-gened';
    const affected = get().files.filter((f) => f.folderId === folderId);
    for (const f of affected) {
      await db.files.put({ ...f, folderId: fallbackFolderId });
    }
    set((s) => ({
      folders: remaining,
      files: s.files.map((f) => (f.folderId === folderId ? { ...f, folderId: fallbackFolderId } : f)),
    }));
  },

  saveFile: async (file) => {
    await db.files.put(file);
    set((s) => ({ files: [file, ...s.files.filter((f) => f.id !== file.id)] }));
  },

  updateFile: async (fileId, partial) => {
    const target = get().files.find((f) => f.id === fileId);
    if (!target) return;
    const updated = { ...target, ...partial };
    await db.files.put(updated);
    set((s) => ({ files: s.files.map((f) => (f.id === fileId ? updated : f)) }));
  },

  deleteFile: async (fileId) => {
    await db.files.delete(fileId);
    set((s) => ({ files: s.files.filter((f) => f.id !== fileId) }));
  },

  openCreateWithFiles: (fileIds) => {
    set({ activeTab: 'create', preloadedFileIdsForCreate: fileIds, runningExam: false });
  },

  clearPreloadedFiles: () => set({ preloadedFileIdsForCreate: [] }),

  saveDeckWithQuestions: async (deck, newQuestions) => {
    await db.questions.bulkPut(newQuestions);
    await db.decks.put(deck);
    set((s) => ({
      questions: [
        ...s.questions.filter((q) => !newQuestions.some((nq) => nq.id === q.id)),
        ...newQuestions,
      ],
      decks: [deck, ...s.decks.filter((d) => d.id !== deck.id)],
    }));
  },

  deleteDeck: async (deckId) => {
    await db.decks.delete(deckId);
    set((s) => ({ decks: s.decks.filter((d) => d.id !== deckId) }));
  },

  appendQuestionsToPracticeDeck: async (deckId, newQuestions) => {
    const target = get().decks.find((d) => d.id === deckId);
    if (!target) return;
    await db.questions.bulkPut(newQuestions);
    const mergedIds = Array.from(new Set([...target.questionIds, ...newQuestions.map((q) => q.id)]));
    const updated: ExamDeck = {
      ...target,
      questionIds: mergedIds,
      itemCount: mergedIds.length,
    };
    await db.decks.put(updated);
    set((s) => ({
      questions: [
        ...s.questions.filter((q) => !newQuestions.some((nq) => nq.id === q.id)),
        ...newQuestions,
      ],
      decks: s.decks.map((d) => (d.id === deckId ? updated : d)),
    }));
  },

  startExam: async (config) => {
    const { settings } = get();
    const pool = config.questions.slice(0, Math.min(config.itemCount, config.questions.length));
    if (pool.length === 0) {
      get().setBanner('No questions are available for this exam yet.', 'warning');
      return;
    }

    // Rule: Retake ALWAYS scrambles BOTH question order AND option letters (A-D)
    const shouldShuffle = Boolean(
      config.isRetake || settings.defaultShuffleFirstTry || config.isMistakeBankRun
    );
    const shuffledQuestions = prepareExamQuestions(pool, shouldShuffle, shouldShuffle);

    const pacingPerItem = PRC_SECONDS_PER_QUESTION[config.deck.subject] ?? 68;
    const remainingSeconds = config.timerEnabled ? pacingPerItem * shuffledQuestions.length : null;
    const now = new Date().toISOString();

    const session: ActiveSession = {
      deckId: config.deck.id,
      deckTitle: config.deck.title,
      subject: config.deck.subject,
      tier: config.deck.tier,
      language: config.deck.language,
      mode: config.mode,
      isRetake: config.isRetake,
      timerEnabled: config.timerEnabled,
      shuffledQuestions,
      currentIndex: 0,
      answersMap: {},
      remainingSeconds,
      startedAt: now,
      questionStartedAt: now,
      perQuestionSeconds: {},
      isMistakeBankRun: config.isMistakeBankRun,
    };

    await writeActiveSessionToDb(session);
    set({ activeSession: session, runningExam: true });
  },

  resumeActiveSession: () => {
    if (get().activeSession) {
      set({ runningExam: true });
    }
  },

  exitExamToBackground: () => set({ runningExam: false }),

  discardActiveSession: async () => {
    await writeActiveSessionToDb(null);
    set({ activeSession: null, runningExam: false });
  },

  recordSessionAnswer: async (questionId, key) => {
    const session = get().activeSession;
    if (!session) return;
    const nowMs = Date.now();
    const prevStartMs = new Date(session.questionStartedAt).getTime();
    const elapsed = Number.isFinite(prevStartMs) ? Math.max(1, Math.min(300, Math.round((nowMs - prevStartMs) / 1000))) : 15;

    const updated: ActiveSession = {
      ...session,
      answersMap: { ...session.answersMap, [questionId]: key },
      perQuestionSeconds: {
        ...session.perQuestionSeconds,
        [questionId]: (session.perQuestionSeconds[questionId] ?? 0) + elapsed,
      },
      questionStartedAt: new Date(nowMs).toISOString(),
    };
    await writeActiveSessionToDb(updated);
    set({ activeSession: updated });
  },

  setSessionIndex: async (index) => {
    const session = get().activeSession;
    if (!session) return;
    const clamped = Math.max(0, Math.min(session.shuffledQuestions.length - 1, index));
    const updated: ActiveSession = {
      ...session,
      currentIndex: clamped,
      questionStartedAt: new Date().toISOString(),
    };
    await writeActiveSessionToDb(updated);
    set({ activeSession: updated });
  },

  tickSessionTimer: async (remainingSeconds) => {
    const session = get().activeSession;
    if (!session) return;
    const updated: ActiveSession = { ...session, remainingSeconds: Math.max(0, remainingSeconds) };
    // Persist every 5 seconds in IndexedDB to stay fast
    if (remainingSeconds % 5 === 0 || remainingSeconds === 0) {
      await writeActiveSessionToDb(updated);
    }
    set({ activeSession: updated });
  },

  completeActiveExam: async () => {
    const { activeSession, settings, mistakes, decks, streakDays, lastStudyDate } = get();
    if (!activeSession) return null;

    const qs = activeSession.shuffledQuestions;
    let correctCount = 0;
    const wrongQuestionIds: string[] = [];
    const competencyBreakdown: Record<string, { correct: number; total: number }> = {};
    const distractorHits: Record<string, number> = {};
    const updatedMistakesMap = new Map<string, MistakeEntry>(mistakes.map((m) => [m.questionId, m]));

    let totalSeconds = 0;
    const nowIso = new Date().toISOString();

    for (const q of qs) {
      const chosen = activeSession.answersMap[q.id];
      const isRight = chosen === q.correctKey;
      totalSeconds += activeSession.perQuestionSeconds[q.id] ?? 32;

      if (!competencyBreakdown[q.competencyTag]) {
        competencyBreakdown[q.competencyTag] = { correct: 0, total: 0 };
      }
      competencyBreakdown[q.competencyTag].total += 1;

      if (isRight) {
        correctCount += 1;
        competencyBreakdown[q.competencyTag].correct += 1;

        // 2x Correct Mastery Rule
        const existingMistake = updatedMistakesMap.get(q.id);
        if (existingMistake && !existingMistake.isMastered) {
          const nextConsec = Math.min(2, existingMistake.consecutiveCorrect + 1) as 0 | 1 | 2;
          updatedMistakesMap.set(q.id, {
            ...existingMistake,
            consecutiveCorrect: nextConsec,
            isMastered: nextConsec >= 2,
          });
        }
      } else {
        wrongQuestionIds.push(q.id);
        const chosenOpt = q.options.find((o) => o.key === chosen);
        const patternLabel = chosenOpt
          ? chosenOpt.text.length > 60
            ? 'Long/partially correct distractor'
            : 'Confusing similar concepts'
          : 'Unanswered / timed out';
        distractorHits[patternLabel] = (distractorHits[patternLabel] ?? 0) + 1;

        updatedMistakesMap.set(q.id, {
          questionId: q.id,
          consecutiveCorrect: 0,
          lastMissedAt: nowIso,
          chosenWrongKey: chosen ?? 'A',
          distractorType: patternLabel,
          isMastered: false,
          subject: q.subject,
          competencyTag: q.competencyTag,
        });
      }
    }

    const totalItems = qs.length;
    const scorePercent = calcPercent(correctCount, totalItems);
    const passed = scorePercent >= settings.passingGoalPercent;
    const avgSecondsPerQuestion = Math.max(1, Math.round(totalSeconds / Math.max(1, totalItems)));

    const attempt: ExamAttempt = {
      id: makeId('att'),
      deckId: activeSession.deckId,
      deckTitle: activeSession.deckTitle,
      subject: activeSession.subject,
      tier: activeSession.tier,
      mode: activeSession.mode,
      language: activeSession.language,
      totalItems,
      correctCount,
      scorePercent,
      passed,
      isRetake: activeSession.isRetake,
      timerEnabled: activeSession.timerEnabled,
      avgSecondsPerQuestion,
      durationSeconds: totalSeconds,
      completedAt: nowIso,
      wrongQuestionIds,
      answersMap: { ...activeSession.answersMap },
      competencyBreakdown,
      distractorHits,
    };

    const nextMistakes = Array.from(updatedMistakesMap.values());
    await db.attempts.put(attempt);
    await db.mistakes.bulkPut(nextMistakes);
    await writeActiveSessionToDb(null);

    // Update deck stats if not a virtual mistake-bank deck
    let nextDecks = decks;
    if (!activeSession.isMistakeBankRun) {
      const targetDeck = decks.find((d) => d.id === activeSession.deckId);
      if (targetDeck) {
        const updatedDeck: ExamDeck = {
          ...targetDeck,
          bestScorePercent:
            targetDeck.bestScorePercent === null
              ? scorePercent
              : Math.max(targetDeck.bestScorePercent, scorePercent),
          attemptsCount: targetDeck.attemptsCount + 1,
        };
        await db.decks.put(updatedDeck);
        nextDecks = decks.map((d) => (d.id === targetDeck.id ? updatedDeck : d));
      }
    }

    const nextStreak = computeNextStreak(lastStudyDate, streakDays);
    await writeStreakToDb(nextStreak);

    set((s) => ({
      attempts: sortAttemptsNewestFirst([attempt, ...s.attempts]),
      mistakes: nextMistakes,
      decks: nextDecks,
      activeSession: null,
      streakDays: nextStreak.streakDays,
      lastStudyDate: nextStreak.lastStudyDate,
    }));

    return attempt;
  },

  rehearseMistakeBank: async (mode = 'Drill') => {
    const { mistakes, questions, settings } = get();
    const activeIds = mistakes
      .filter((m) => !m.isMastered && m.consecutiveCorrect < 2)
      .map((m) => m.questionId);
    const pool = questions.filter((q) => activeIds.includes(q.id));
    if (pool.length === 0) {
      get().setBanner('Your Mistake Bank is empty right now. Keep practicing!', 'success');
      return;
    }

    const virtualDeck: ExamDeck = {
      id: 'virtual-mistake-bank',
      title: 'Mistake Bank Rehearsal',
      subject: 'Mixed',
      tier: 'Actual LET',
      language: 'English',
      itemCount: pool.length,
      questionIds: pool.map((q) => q.id),
      sourceFileIds: [],
      source: 'imported',
      bestScorePercent: null,
      attemptsCount: 0,
      createdAt: new Date().toISOString(),
    };

    await get().startExam({
      deck: virtualDeck,
      questions: pool,
      mode,
      itemCount: pool.length,
      timerEnabled: settings.defaultTimerOn,
      isRetake: true,
      isMistakeBankRun: true,
    });
  },

  addStudyHubItem: async (item) => {
    const current = get().studyHubItems;
    const deduped = dedupeStudyHubItems([item, ...current]);
    if (deduped.length === current.length) {
      return { added: false };
    }
    await db.studyHubItems.put(deduped[0]);
    set({ studyHubItems: deduped });
    return { added: true };
  },

  flagStudyHubItem: async (itemId) => {
    const target = get().studyHubItems.find((i) => i.id === itemId);
    if (!target || target.reportedByMe) return;
    const updated: StudyHubItem = {
      ...target,
      flaggedCount: target.flaggedCount + 1,
      reportedByMe: true,
    };
    await db.studyHubItems.put(updated);
    set((s) => ({
      studyHubItems: s.studyHubItems.map((i) => (i.id === itemId ? updated : i)),
    }));
  },

  saveHubFileToLibrary: async (item) => {
    if (!item.payloadFile) return null;
    const targetFolder =
      get().folders.find((f) => f.subject === item.subject)?.id ??
      get().folders[0]?.id ??
      'folder-gened';

    const newFile: StoredFile = {
      id: makeId('file_hub'),
      name: item.payloadFile.name,
      mimeType: item.payloadFile.mimeType,
      sizeBytes: item.payloadFile.sizeBytes,
      extractedText: item.payloadFile.extractedText,
      detectedLanguage: item.payloadFile.detectedLanguage,
      hasEmbeddedAnswerKey: item.payloadFile.hasEmbeddedAnswerKey,
      imagePreviewDataUrl: item.payloadFile.imagePreviewDataUrl,
      folderId: targetFolder,
      subject: item.subject,
      uploaderName: item.uploaderName,
      createdAt: new Date().toISOString(),
      isPinned: false,
      source: 'study_hub',
    };
    await get().saveFile(newFile);
    get().setBanner(`Saved independent offline copy of "${item.title}" to My Reviewer Library.`, 'success');
    return newFile;
  },

  saveHubDeckLocally: async (item) => {
    if (!item.payloadDeck) return null;
    const sourceDeck = item.payloadDeck.deck;
    const newQuestions = item.payloadDeck.questions ?? [];
    const copyId = makeId('deck_hub');
    const copyDeck: ExamDeck = {
      ...sourceDeck,
      id: copyId,
      title: sourceDeck.title,
      source: 'study_hub',
      bestScorePercent: null,
      attemptsCount: 0,
      createdAt: new Date().toISOString(),
    };
    await get().saveDeckWithQuestions(copyDeck, newQuestions);
    get().setBanner(`Saved "${copyDeck.title}" to your offline exams.`, 'success');
    return copyDeck;
  },

  restoreFromBackup: async (payload) => {
    await db.transaction(
      'rw',
      [db.folders, db.files, db.decks, db.questions, db.attempts, db.mistakes, db.studyHubItems, db.kv],
      async () => {
        await db.folders.clear();
        await db.files.clear();
        await db.decks.clear();
        await db.questions.clear();
        await db.attempts.clear();
        await db.mistakes.clear();
        await db.studyHubItems.clear();

        if (payload.folders.length) await db.folders.bulkPut(payload.folders);
        if (payload.files.length) await db.files.bulkPut(payload.files);
        if (payload.decks.length) await db.decks.bulkPut(payload.decks);
        if (payload.questions.length) await db.questions.bulkPut(payload.questions);
        if (payload.attempts.length) await db.attempts.bulkPut(payload.attempts);
        if (payload.mistakes.length) await db.mistakes.bulkPut(payload.mistakes);
        if (payload.studyHubItems.length) await db.studyHubItems.bulkPut(dedupeStudyHubItems(payload.studyHubItems));
        await writeSettingsToDb(payload.settings);
        await writeStreakToDb({ streakDays: payload.streakDays, lastStudyDate: payload.lastStudyDate });
        await writeKv(KV_KEYS.SEEDED, true);
      }
    );

    applyThemeAttributes(payload.settings);
    set({
      settings: payload.settings,
      folders: payload.folders,
      files: payload.files,
      decks: payload.decks,
      questions: payload.questions,
      attempts: sortAttemptsNewestFirst(payload.attempts),
      mistakes: payload.mistakes,
      studyHubItems: dedupeStudyHubItems(payload.studyHubItems),
      streakDays: payload.streakDays,
      lastStudyDate: payload.lastStudyDate,
      activeSession: null,
      runningExam: false,
    });
    get().setBanner('Full backup restored cleanly on this device.', 'success');
  },

  // STRICTLY SEPARATE: Resets ONLY stats, attempts, mistakes, and streak — NEVER touches saved files or folders!
  resetStatsAndMistakesOnly: async () => {
    await db.attempts.clear();
    await db.mistakes.clear();
    await writeActiveSessionToDb(null);
    await writeStreakToDb({ streakDays: 0, lastStudyDate: null });

    const resetDecks = get().decks.map((d) => ({
      ...d,
      bestScorePercent: null,
      attemptsCount: 0,
    }));
    await db.decks.bulkPut(resetDecks);

    set({
      attempts: [],
      mistakes: [],
      decks: resetDecks,
      activeSession: null,
      runningExam: false,
      streakDays: 0,
      lastStudyDate: null,
    });
    get().setBanner('Exam stats and Mistake Bank reset. Your Saved Reviewer Library files were kept safe.', 'success');
  },

  // STRICTLY SEPARATE: Clears uploaded files & custom folders — NEVER touches exam stats!
  clearReviewerLibraryOnly: async () => {
    await db.files.clear();
    await db.folders.clear();
    const defaultFolder: ReviewerFolder = {
      id: 'folder-gened',
      name: 'General Reviewers',
      subject: 'Custom',
      colorTag: '#5B8266',
      isPinned: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await db.folders.put(defaultFolder);
    set({ files: [], folders: [defaultFolder] });
    get().setBanner('Saved Reviewer Library cleared. Your exam history and analytics were kept safe.', 'info');
  },
}));
