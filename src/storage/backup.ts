import type {
  BackupPayload,
  ExamAttempt,
  MistakeEntry,
  Question,
  StoredFile,
} from '../types/models';
import { db, readDeletedIdsFromDb, readSettingsFromDb, readStreakFromDb } from './db';
import { DEFAULT_SETTINGS } from '../data/seedData';
import { dedupeStudyHubItems } from '../utils/dedupe';
import { formatShortDate } from '../utils/dates';
import { calcPercent } from '../utils/scoring';
import { normalizeDeletedIds } from '../utils/deletion';

export function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadStoredFile(file: StoredFile): Promise<void> {
  if (file.blobData) {
    const url = URL.createObjectURL(file.blobData);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  if (file.imagePreviewDataUrl) {
    const a = document.createElement('a');
    a.href = file.imagePreviewDataUrl;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }
  const safeName = file.name.endsWith('.txt') ? file.name : `${file.name}.txt`;
  triggerFileDownload(file.extractedText || 'No extracted text available.', safeName, 'text/plain;charset=utf-8');
}

export async function buildBackupPayload(): Promise<BackupPayload> {
  const [settings, streak, deletedIds, folders, rawFiles, decks, questions, attempts, mistakes, studyHubItems] =
    await Promise.all([
      readSettingsFromDb(),
      readStreakFromDb(),
      readDeletedIdsFromDb(),
      db.folders.toArray(),
      db.files.toArray(),
      db.decks.toArray(),
      db.questions.toArray(),
      db.attempts.toArray(),
      db.mistakes.toArray(),
      db.studyHubItems.toArray(),
    ]);

  // Strip Blob objects for clean JSON serialization while preserving extractedText and image previews
  const files = rawFiles.map(({ blobData: _blob, ...rest }) => rest);

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings: settings ?? DEFAULT_SETTINGS,
    folders,
    files,
    decks,
    questions,
    attempts,
    mistakes,
    studyHubItems,
    streakDays: streak.streakDays,
    lastStudyDate: streak.lastStudyDate,
    deletedIds,
  };
}

export async function exportFullBackupJson(): Promise<void> {
  const payload = await buildBackupPayload();
  const stamp = new Date().toISOString().slice(0, 10);
  triggerFileDownload(
    JSON.stringify(payload, null, 2),
    `let-mastery-backup-${stamp}.json`,
    'application/json;charset=utf-8'
  );
}

export function validateBackupPayload(raw: string): BackupPayload {
  const parsed = JSON.parse(raw) as Partial<BackupPayload>;
  if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
    throw new Error('Invalid backup file: missing settings block.');
  }
  return {
    schemaVersion: Number(parsed.schemaVersion ?? 1),
    exportedAt: String(parsed.exportedAt ?? new Date().toISOString()),
    settings: { ...DEFAULT_SETTINGS, ...parsed.settings },
    folders: Array.isArray(parsed.folders) ? parsed.folders : [],
    files: Array.isArray(parsed.files) ? parsed.files : [],
    decks: Array.isArray(parsed.decks) ? parsed.decks : [],
    questions: Array.isArray(parsed.questions) ? parsed.questions : [],
    attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
    mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
    studyHubItems: Array.isArray(parsed.studyHubItems) ? dedupeStudyHubItems(parsed.studyHubItems) : [],
    streakDays: Number(parsed.streakDays ?? 0),
    lastStudyDate: parsed.lastStudyDate ?? null,
    deletedIds: normalizeDeletedIds(parsed.deletedIds),
  };
}

export function exportWeakTopicsCsv(
  attempts: ExamAttempt[],
  mistakes: MistakeEntry[],
  questionMap: Record<string, Question>
): void {
  const header = ['Competency Tag', 'Subject', 'Status', 'Consecutive Correct', 'Chosen Wrong', 'Correct Key', 'Question Stem', 'Memory Hook'];
  const rows: string[][] = [];

  for (const m of mistakes.filter((x) => !x.isMastered)) {
    const q = questionMap[m.questionId];
    rows.push([
      m.competencyTag,
      m.subject,
      'Needs Mastery',
      `${m.consecutiveCorrect}/2`,
      m.chosenWrongKey,
      q?.correctKey ?? '',
      (q?.stem ?? 'Saved question').replace(/\r?\n/g, ' '),
      (q?.memoryHook ?? '').replace(/\r?\n/g, ' '),
    ]);
  }

  // Also include recent attempts summary
  if (rows.length === 0) {
    for (const att of attempts.slice(0, 10)) {
      rows.push([
        att.deckTitle,
        att.subject,
        `${calcPercent(att.correctCount, att.totalItems)}%`,
        att.passed ? 'Passed Goal' : 'Retake Needed',
        '',
        '',
        `Completed ${formatShortDate(att.completedAt)}`,
        '',
      ]);
    }
  }

  const escapeCsv = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [header.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  const stamp = new Date().toISOString().slice(0, 10);
  triggerFileDownload(csv, `let-mastery-weak-topics-${stamp}.csv`, 'text/csv;charset=utf-8');
}

export function exportWeakTopicsText(
  mistakes: MistakeEntry[],
  questionMap: Record<string, Question>,
  displayName: string
): void {
  const active = mistakes.filter((m) => !m.isMastered);
  const lines: string[] = [
    `LET Mastery AI — Mistake Bank & Weak-Topics Summary`,
    `Reviewer: ${displayName}`,
    `Generated: ${formatShortDate(new Date().toISOString())}`,
    `Active Unmastered Items: ${active.length} (Answer correctly 2x to master)`,
    `----------------------------------------------------------------`,
    '',
  ];

  active.forEach((m, idx) => {
    const q = questionMap[m.questionId];
    lines.push(`${idx + 1}. [${m.subject}] ${m.competencyTag} (${m.consecutiveCorrect}/2 correct)`);
    if (q) {
      lines.push(`   Q: ${q.stem}`);
      const correctOpt = q.options.find((o) => o.key === q.correctKey);
      lines.push(`   Correct (${q.correctKey}): ${correctOpt?.text ?? ''}`);
      lines.push(`   Your Last Wrong Choice: ${m.chosenWrongKey}`);
      lines.push(`   Key Clues: ${q.keyClues.join(', ')}`);
      lines.push(`   Why Best: ${q.rationaleMain}`);
      lines.push(`   Memory Hook: ${q.memoryHook}`);
    }
    lines.push('');
  });

  if (active.length === 0) {
    lines.push('Great job! Your Mistake Bank is currently clear.');
  }

  const stamp = new Date().toISOString().slice(0, 10);
  triggerFileDownload(lines.join('\n'), `let-mastery-mistake-summary-${stamp}.txt`, 'text/plain;charset=utf-8');
}
