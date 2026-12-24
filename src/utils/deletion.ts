import type { ActiveSession, ExamDeck, ReviewerFolder, StoredFile } from '../types/models';

export const UNFILED_FOLDER_ID = 'folder-unfiled';

export interface DeletedIdsRegistry {
  studyHubIds: string[];
  fileIds: string[];
  folderIds: string[];
  deckIds: string[];
}

export type FolderDeleteMode = 'move' | 'delete_all';

export function createEmptyDeletedIds(): DeletedIdsRegistry {
  return {
    studyHubIds: [],
    fileIds: [],
    folderIds: [],
    deckIds: [],
  };
}

function uniqueStrings(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item === 'string' && item.trim() && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

export function normalizeDeletedIds(raw: unknown): DeletedIdsRegistry {
  if (!raw || typeof raw !== 'object') {
    return createEmptyDeletedIds();
  }
  const obj = raw as Partial<Record<keyof DeletedIdsRegistry, unknown>>;
  return {
    studyHubIds: uniqueStrings(obj.studyHubIds),
    fileIds: uniqueStrings(obj.fileIds),
    folderIds: uniqueStrings(obj.folderIds),
    deckIds: uniqueStrings(obj.deckIds),
  };
}

export function addDeletedIds(
  registry: DeletedIdsRegistry,
  bucket: keyof DeletedIdsRegistry,
  ids: string[]
): DeletedIdsRegistry {
  const merged = uniqueStrings([...registry[bucket], ...ids]);
  return {
    ...registry,
    [bucket]: merged,
  };
}

export function removeDeletedIds(
  registry: DeletedIdsRegistry,
  bucket: keyof DeletedIdsRegistry,
  ids: string[]
): DeletedIdsRegistry {
  const toRemove = new Set(ids);
  return {
    ...registry,
    [bucket]: registry[bucket].filter((id) => !toRemove.has(id)),
  };
}

export function isProtectedDeck(deck: Pick<ExamDeck, 'source'> | undefined | null): boolean {
  return deck?.source === 'practice_builtin';
}

export function filterOutDeleted<T extends { id: string }>(
  items: T[],
  deletedIds: string[]
): T[] {
  if (deletedIds.length === 0) return items;
  const blocked = new Set(deletedIds);
  return items.filter((item) => !blocked.has(item.id));
}

export function stripDeletedFileIds(selectedIds: string[], removedIds: string[]): string[] {
  if (removedIds.length === 0 || selectedIds.length === 0) return selectedIds;
  const blocked = new Set(removedIds);
  return selectedIds.filter((id) => !blocked.has(id));
}

export function shouldClearActiveSessionForDecks(
  activeSession: ActiveSession | null,
  deletedDeckIds: string[]
): boolean {
  if (!activeSession || deletedDeckIds.length === 0) return false;
  return deletedDeckIds.includes(activeSession.deckId);
}

export function createUnfiledFolder(nowIso = new Date().toISOString()): ReviewerFolder {
  return {
    id: UNFILED_FOLDER_ID,
    name: 'Unfiled',
    subject: 'Custom',
    colorTag: '#768077',
    isPinned: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export interface FolderDeletionPlan {
  remainingFolders: ReviewerFolder[];
  createdFallbackFolder: ReviewerFolder | null;
  filesToUpdate: StoredFile[];
  fileIdsToDelete: string[];
  nextFiles: StoredFile[];
}

export function computeFolderDeletionPlan(
  folders: ReviewerFolder[],
  files: StoredFile[],
  folderId: string,
  mode: FolderDeleteMode,
  nowIso = new Date().toISOString()
): FolderDeletionPlan {
  const remainingFolders = folders.filter((f) => f.id !== folderId);
  const affectedFiles = files.filter((f) => f.folderId === folderId);

  if (mode === 'delete_all') {
    const fileIdsToDelete = affectedFiles.map((f) => f.id);
    const removedSet = new Set(fileIdsToDelete);
    return {
      remainingFolders,
      createdFallbackFolder: null,
      filesToUpdate: [],
      fileIdsToDelete,
      nextFiles: files.filter((f) => !removedSet.has(f.id)),
    };
  }

  // Move affected files safely to an existing "Unfiled" folder or create one.
  if (affectedFiles.length === 0) {
    return {
      remainingFolders,
      createdFallbackFolder: null,
      filesToUpdate: [],
      fileIdsToDelete: [],
      nextFiles: files,
    };
  }

  const existingUnfiled = remainingFolders.find(
    (f) => f.id === UNFILED_FOLDER_ID || f.name.trim().toLowerCase() === 'unfiled'
  );
  const createdFallbackFolder = existingUnfiled ? null : createUnfiledFolder(nowIso);
  const targetFolderId = existingUnfiled?.id ?? createdFallbackFolder!.id;
  const nextFolders = createdFallbackFolder
    ? [...remainingFolders, createdFallbackFolder]
    : remainingFolders;

  const filesToUpdate = affectedFiles.map((f) => ({ ...f, folderId: targetFolderId }));
  const updatedById = new Map(filesToUpdate.map((f) => [f.id, f]));

  return {
    remainingFolders: nextFolders,
    createdFallbackFolder,
    filesToUpdate,
    fileIdsToDelete: [],
    nextFiles: files.map((f) => updatedById.get(f.id) ?? f),
  };
}
