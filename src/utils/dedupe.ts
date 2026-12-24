import type { StudyHubItem } from '../types/models';

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function buildStudyHubFingerprint(
  item: Pick<StudyHubItem, 'itemType' | 'title' | 'subject' | 'uploaderName' | 'pageOrItemCount'>
): string {
  return [
    item.itemType,
    item.subject,
    item.title.trim().toLowerCase().replace(/\s+/g, ' '),
    item.uploaderName.trim().toLowerCase(),
    item.pageOrItemCount,
  ].join('|');
}

/**
 * Strictly deduplicate Study Hub feed items by unique ID or content fingerprint.
 */
export function dedupeStudyHubItems(items: StudyHubItem[]): StudyHubItem[] {
  const seenIds = new Set<string>();
  const seenFingerprints = new Set<string>();
  const result: StudyHubItem[] = [];

  for (const item of items) {
    const fp = item.fingerprint || buildStudyHubFingerprint(item);
    if (seenIds.has(item.id) || seenFingerprints.has(fp)) {
      continue;
    }
    seenIds.add(item.id);
    seenFingerprints.add(fp);
    result.push({ ...item, fingerprint: fp });
  }
  return result;
}
