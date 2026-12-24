import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveSession, ReviewerFolder, StoredFile } from '../types/models';
import {
  addDeletedIds,
  computeFolderDeletionPlan,
  createEmptyDeletedIds,
  filterOutDeleted,
  isProtectedDeck,
  normalizeDeletedIds,
  removeDeletedIds,
  shouldClearActiveSessionForDecks,
  stripDeletedFileIds,
  UNFILED_FOLDER_ID,
} from './deletion';

function makeFolder(id: string, name: string): ReviewerFolder {
  return {
    id,
    name,
    subject: 'Custom',
    colorTag: '#5B8266',
    isPinned: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeFile(id: string, folderId: string): StoredFile {
  return {
    id,
    name: `${id}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 100,
    extractedText: 'Sample text',
    detectedLanguage: 'English',
    hasEmbeddedAnswerKey: false,
    folderId,
    subject: 'ProfEd',
    uploaderName: 'Tester',
    createdAt: '2026-01-01T00:00:00.000Z',
    isPinned: false,
    source: 'upload',
  };
}

test('deletedIds registry normalizes, adds uniquely, and removes intentionally restored IDs', () => {
  const empty = normalizeDeletedIds(null);
  assert.deepEqual(empty, createEmptyDeletedIds());

  const added = addDeletedIds(empty, 'studyHubIds', ['hub-1', 'hub-1', 'hub-2']);
  assert.deepEqual(added.studyHubIds, ['hub-1', 'hub-2']);

  const restored = removeDeletedIds(added, 'studyHubIds', ['hub-1']);
  assert.deepEqual(restored.studyHubIds, ['hub-2']);

  const normalized = normalizeDeletedIds({
    studyHubIds: ['hub-2', 123, '', 'hub-2'],
    fileIds: ['f-1'],
  });
  assert.deepEqual(normalized.studyHubIds, ['hub-2']);
  assert.deepEqual(normalized.fileIds, ['f-1']);
  assert.deepEqual(normalized.folderIds, []);
  assert.deepEqual(normalized.deckIds, []);
});

test('filterOutDeleted prevents deleted seeded items from reappearing', () => {
  const seeded = [{ id: 'hub-1' }, { id: 'hub-2' }, { id: 'hub-3' }];
  assert.deepEqual(filterOutDeleted(seeded, ['hub-1', 'hub-3']), [{ id: 'hub-2' }]);
});

test('isProtectedDeck guards built-in offline practice decks only', () => {
  assert.equal(isProtectedDeck({ source: 'practice_builtin' }), true);
  assert.equal(isProtectedDeck({ source: 'ai_generated' }), false);
  assert.equal(isProtectedDeck({ source: 'imported' }), false);
  assert.equal(isProtectedDeck({ source: 'study_hub' }), false);
  assert.equal(isProtectedDeck(null), false);
});

test('stripDeletedFileIds removes dangling selection references without mutating others', () => {
  assert.deepEqual(stripDeletedFileIds(['f1', 'f2', 'f3'], ['f2']), ['f1', 'f3']);
  assert.deepEqual(stripDeletedFileIds(['f1'], []), ['f1']);
});

test('shouldClearActiveSessionForDecks matches active session deckId only', () => {
  const session = { deckId: 'deck-user-1' } as ActiveSession;
  assert.equal(shouldClearActiveSessionForDecks(session, ['deck-user-1']), true);
  assert.equal(shouldClearActiveSessionForDecks(session, ['deck-other']), false);
  assert.equal(shouldClearActiveSessionForDecks(null, ['deck-user-1']), false);
});

test('computeFolderDeletionPlan moves files to Unfiled and creates Unfiled folder if absent', () => {
  const folders = [makeFolder('folder-a', 'Prof Ed Notes')];
  const files = [makeFile('file-1', 'folder-a'), makeFile('file-2', 'folder-b')];

  const plan = computeFolderDeletionPlan(folders, files, 'folder-a', 'move', '2026-02-01T00:00:00.000Z');
  assert.equal(plan.createdFallbackFolder?.id, UNFILED_FOLDER_ID);
  assert.equal(plan.remainingFolders.length, 1);
  assert.equal(plan.remainingFolders[0].name, 'Unfiled');
  assert.deepEqual(plan.fileIdsToDelete, []);
  assert.equal(plan.filesToUpdate.length, 1);
  assert.equal(plan.filesToUpdate[0].folderId, UNFILED_FOLDER_ID);
  assert.equal(plan.nextFiles.find((f) => f.id === 'file-2')?.folderId, 'folder-b');
});

test('computeFolderDeletionPlan reuses existing Unfiled folder when present', () => {
  const folders = [makeFolder('folder-a', 'Gen Ed'), makeFolder('my-unfiled', 'Unfiled')];
  const files = [makeFile('file-1', 'folder-a')];

  const plan = computeFolderDeletionPlan(folders, files, 'folder-a', 'move');
  assert.equal(plan.createdFallbackFolder, null);
  assert.equal(plan.filesToUpdate[0].folderId, 'my-unfiled');
});

test('computeFolderDeletionPlan delete_all removes folder and all files inside it', () => {
  const folders = [makeFolder('folder-a', 'Notes'), makeFolder('folder-b', 'Keep')];
  const files = [makeFile('file-1', 'folder-a'), makeFile('file-2', 'folder-b')];

  const plan = computeFolderDeletionPlan(folders, files, 'folder-a', 'delete_all');
  assert.equal(plan.createdFallbackFolder, null);
  assert.deepEqual(plan.fileIdsToDelete, ['file-1']);
  assert.deepEqual(plan.remainingFolders.map((f) => f.id), ['folder-b']);
  assert.deepEqual(plan.nextFiles.map((f) => f.id), ['file-2']);
});
