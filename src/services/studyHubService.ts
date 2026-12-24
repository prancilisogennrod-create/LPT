import type {
  ExamDeck,
  LetPackFile,
  Question,
  StoredFile,
  StudyHubItem,
} from '../types/models';
import { buildStudyHubFingerprint, makeId } from '../utils/dedupe';
import { triggerFileDownload } from '../storage/backup';

export function createLetPackFromFile(
  file: StoredFile,
  uploaderName: string,
  avatarId: string,
  circleCode: string,
  description: string
): StudyHubItem {
  const base: Omit<StudyHubItem, 'fingerprint'> = {
    id: makeId('hub_file'),
    itemType: 'source_file',
    groupScope: circleCode ? 'private_circle' : 'global',
    circleCode: circleCode || undefined,
    title: file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' '),
    description: description.trim() || `Shared ${file.subject} reviewer file ready for offline study and exam generation.`,
    subject: file.subject,
    language: file.detectedLanguage,
    uploaderName,
    uploaderAvatar: avatarId,
    createdAt: new Date().toISOString(),
    pageOrItemCount: Math.max(1, Math.round((file.extractedText.length || 400) / 1400)),
    groupAttemptCount: 0,
    flaggedCount: 0,
    payloadFile: {
      name: file.name,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      extractedText: file.extractedText,
      detectedLanguage: file.detectedLanguage,
      hasEmbeddedAnswerKey: file.hasEmbeddedAnswerKey,
      imagePreviewDataUrl: file.imagePreviewDataUrl,
    },
  };
  return { ...base, fingerprint: buildStudyHubFingerprint(base) };
}

export function createLetPackFromDeck(
  deck: ExamDeck,
  questions: Question[],
  uploaderName: string,
  avatarId: string,
  circleCode: string,
  description: string
): StudyHubItem {
  const base: Omit<StudyHubItem, 'fingerprint'> = {
    id: makeId('hub_deck'),
    itemType: 'exam_deck',
    groupScope: circleCode ? 'private_circle' : 'global',
    circleCode: circleCode || undefined,
    title: deck.title,
    description: description.trim() || `Shared ${deck.tier} ${deck.subject} exam (${questions.length} items) with full rationalizations.`,
    subject: deck.subject,
    tier: deck.tier,
    language: deck.language,
    uploaderName,
    uploaderAvatar: avatarId,
    createdAt: new Date().toISOString(),
    pageOrItemCount: questions.length,
    groupAttemptCount: deck.attemptsCount,
    groupAvgPercent: deck.bestScorePercent ?? undefined,
    flaggedCount: 0,
    payloadDeck: {
      deck,
      questions,
    },
  };
  return { ...base, fingerprint: buildStudyHubFingerprint(base) };
}

export async function shareOrDownloadLetPack(item: StudyHubItem): Promise<'shared' | 'downloaded'> {
  const pack: LetPackFile = {
    format: 'letpack',
    version: 1,
    exportedAt: new Date().toISOString(),
    item,
  };
  const json = JSON.stringify(pack, null, 2);
  const safeSlug = item.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'reviewer';
  const fileName = `${safeSlug}.letpack.json`;

  // Use native Web Share API on mobile when supported with files
  try {
    const file = new File([json], fileName, { type: 'application/json' });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: `LET Mastery AI: ${item.title}`,
        text: item.description,
        files: [file],
      });
      return 'shared';
    }
  } catch {
    // Fallback to direct download below
  }

  triggerFileDownload(json, fileName, 'application/json;charset=utf-8');
  return 'downloaded';
}

export function parseLetPackJson(raw: string): StudyHubItem {
  const parsed = JSON.parse(raw) as Partial<LetPackFile> & Partial<StudyHubItem>;
  const item = parsed.format === 'letpack' && parsed.item ? parsed.item : (parsed as StudyHubItem);
  if (!item || !item.title || !item.itemType) {
    throw new Error('This file is not a valid .letpack.json reviewer pack.');
  }
  const normalized: StudyHubItem = {
    id: item.id || makeId('hub_imp'),
    fingerprint: item.fingerprint || buildStudyHubFingerprint(item),
    itemType: item.itemType,
    groupScope: item.groupScope ?? 'private_circle',
    circleCode: item.circleCode,
    title: item.title,
    description: item.description || 'Imported reviewer pack.',
    subject: item.subject || 'GenEd',
    tier: item.tier,
    language: item.language || 'English',
    uploaderName: item.uploaderName || 'Study Circle Friend',
    uploaderAvatar: item.uploaderAvatar || 'grad-sage',
    createdAt: item.createdAt || new Date().toISOString(),
    pageOrItemCount: Number(item.pageOrItemCount || 1),
    groupAttemptCount: Number(item.groupAttemptCount || 0),
    groupAvgPercent: item.groupAvgPercent,
    flaggedCount: Number(item.flaggedCount || 0),
    payloadFile: item.payloadFile,
    payloadDeck: item.payloadDeck,
  };
  return normalized;
}
