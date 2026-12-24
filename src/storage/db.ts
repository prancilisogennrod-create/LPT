import Dexie, { type EntityTable } from 'dexie';
import type {
  ActiveSession,
  ExamAttempt,
  ExamDeck,
  MistakeEntry,
  Question,
  ReviewerFolder,
  StoredFile,
  StudyHubItem,
  UserSettings,
} from '../types/models';
import { normalizeDeletedIds, type DeletedIdsRegistry } from '../utils/deletion';

export interface KvRecord {
  key: string;
  value: unknown;
}

class LetMasteryDatabase extends Dexie {
  files!: EntityTable<StoredFile, 'id'>;
  folders!: EntityTable<ReviewerFolder, 'id'>;
  decks!: EntityTable<ExamDeck, 'id'>;
  questions!: EntityTable<Question, 'id'>;
  attempts!: EntityTable<ExamAttempt, 'id'>;
  mistakes!: EntityTable<MistakeEntry, 'questionId'>;
  studyHubItems!: EntityTable<StudyHubItem, 'id'>;
  kv!: EntityTable<KvRecord, 'key'>;

  constructor() {
    super('LetMasteryLocalDB');
    this.version(1).stores({
      files: 'id, folderId, subject, createdAt, isPinned, source',
      folders: 'id, subject, isPinned, updatedAt',
      decks: 'id, subject, tier, source, createdAt',
      questions: 'id, subject, tier, language, competencyTag, sourceFileId',
      attempts: 'id, deckId, subject, tier, completedAt',
      mistakes: 'questionId, subject, isMastered, lastMissedAt',
      studyHubItems: 'id, fingerprint, itemType, subject, tier, createdAt',
      kv: 'key',
    });
  }
}

export const db = new LetMasteryDatabase();

export const KV_KEYS = {
  SETTINGS: 'user_settings',
  ACTIVE_SESSION: 'active_session',
  SEEDED: 'db_seeded_v1',
  STREAK: 'study_streak',
  DELETED_IDS: 'deleted_ids_v1',
} as const;

export async function readKv<T>(key: string): Promise<T | null> {
  const row = await db.kv.get(key);
  return row ? (row.value as T) : null;
}

export async function writeKv<T>(key: string, value: T): Promise<void> {
  await db.kv.put({ key, value });
}

export async function readSettingsFromDb(): Promise<UserSettings | null> {
  return readKv<UserSettings>(KV_KEYS.SETTINGS);
}

export async function writeSettingsToDb(settings: UserSettings): Promise<void> {
  return writeKv(KV_KEYS.SETTINGS, settings);
}

export async function readActiveSessionFromDb(): Promise<ActiveSession | null> {
  return readKv<ActiveSession | null>(KV_KEYS.ACTIVE_SESSION);
}

export async function writeActiveSessionToDb(session: ActiveSession | null): Promise<void> {
  return writeKv(KV_KEYS.ACTIVE_SESSION, session);
}

export async function readStreakFromDb(): Promise<{ streakDays: number; lastStudyDate: string | null }> {
  const val = await readKv<{ streakDays: number; lastStudyDate: string | null }>(KV_KEYS.STREAK);
  return val ?? { streakDays: 0, lastStudyDate: null };
}

export async function writeStreakToDb(streak: { streakDays: number; lastStudyDate: string | null }): Promise<void> {
  return writeKv(KV_KEYS.STREAK, streak);
}

export async function readDeletedIdsFromDb(): Promise<DeletedIdsRegistry> {
  const raw = await readKv<unknown>(KV_KEYS.DELETED_IDS);
  return normalizeDeletedIds(raw);
}

export async function writeDeletedIdsToDb(deletedIds: DeletedIdsRegistry): Promise<void> {
  return writeKv(KV_KEYS.DELETED_IDS, normalizeDeletedIds(deletedIds));
}
