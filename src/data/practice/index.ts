import type {
  DetectedLanguage,
  DifficultyTier,
  ExamDeck,
  Question,
  SubjectScope,
} from '../../types/models';
import { parseAndValidateQuestionsJson } from '../../utils/validation';

export type PracticeBankKey = 'genEd' | 'profEd' | 'filipinoMajor' | 'englishMajor';

export interface PracticeBankMeta {
  key: PracticeBankKey;
  deckId: string;
  title: string;
  description: string;
  subject: SubjectScope;
  majorName?: string;
  language: DetectedLanguage;
  targetCapacity: number;
  tier: DifficultyTier;
  fileName: string;
}

export const PRACTICE_BANKS: PracticeBankMeta[] = [
  {
    key: 'genEd',
    deckId: 'practice-gened',
    title: 'General Education Mastery Bank',
    description: 'Purposive Communication, Malayuning Komunikasyon, Mathematics, Science & Tech, Philippine History, Rizal, Ethics & Contemporary World.',
    subject: 'GenEd',
    language: 'English',
    targetCapacity: 150,
    tier: 'Actual LET',
    fileName: 'genEd.json',
  },
  {
    key: 'profEd',
    deckId: 'practice-profed',
    title: 'Professional Education Core Bank',
    description: 'RA 7836, RA 4670, MATATAG & RA 10533, DepEd Order 40 & 8, Child Development Theorists, Assessment, TOS & Action Research.',
    subject: 'ProfEd',
    language: 'English',
    targetCapacity: 150,
    tier: 'Actual LET',
    fileName: 'profEd.json',
  },
  {
    key: 'filipinoMajor',
    deckId: 'practice-filipino',
    title: 'Filipino Major — Wika at Panitikan',
    description: 'Purong Filipino: Ponolohiya, Morpolohiya, Sintaksis, Semantika, Retorika, Panitikang Pilipino at Komunikatibong Pagtuturo.',
    subject: 'Major',
    majorName: 'Filipino',
    language: 'Filipino',
    targetCapacity: 150,
    tier: 'Actual LET',
    fileName: 'filipinoMajor.json',
  },
  {
    key: 'englishMajor',
    deckId: 'practice-english',
    title: 'English Major — Linguistics & Literature',
    description: 'Morphology, Syntax, Macro Skills, Philippine & World Literature, ESP, Stylistics, Language Assessment & SLA.',
    subject: 'Major',
    majorName: 'English',
    language: 'English',
    targetCapacity: 150,
    tier: 'Actual LET',
    fileName: 'englishMajor.json',
  },
];

export async function loadPracticeBankQuestions(key: PracticeBankKey): Promise<Question[]> {
  let raw: unknown;
  switch (key) {
    case 'genEd':
      raw = (await import('./genEd.json')).default;
      break;
    case 'profEd':
      raw = (await import('./profEd.json')).default;
      break;
    case 'filipinoMajor':
      raw = (await import('./filipinoMajor.json')).default;
      break;
    case 'englishMajor':
      raw = (await import('./englishMajor.json')).default;
      break;
  }

  const meta = PRACTICE_BANKS.find((b) => b.key === key)!;
  const arr = Array.isArray(raw) ? raw : [];
  return arr.map((item) => ({
    ...(item as Question),
    verifiedFlag: (item as Question).verifiedFlag ?? true,
    majorName: meta.majorName ?? (item as Question).majorName,
  }));
}

export async function loadAllPracticeBanks(): Promise<{
  decks: ExamDeck[];
  questions: Question[];
}> {
  const decks: ExamDeck[] = [];
  const allQuestions: Question[] = [];

  for (const meta of PRACTICE_BANKS) {
    const qs = await loadPracticeBankQuestions(meta.key);
    allQuestions.push(...qs);
    decks.push({
      id: meta.deckId,
      title: meta.title,
      description: meta.description,
      subject: meta.subject,
      majorName: meta.majorName,
      tier: meta.tier,
      language: meta.language,
      itemCount: qs.length,
      questionIds: qs.map((q) => q.id),
      sourceFileIds: [],
      source: 'practice_builtin',
      bestScorePercent: null,
      attemptsCount: 0,
      createdAt: '2026-12-01T08:00:00.000Z',
    });
  }

  return { decks, questions: allQuestions };
}

/**
 * Import a custom 1-150 item JSON pack into a Practice bank or new deck.
 */
export function parsePracticeJsonPack(
  rawJson: string,
  meta: {
    subject: SubjectScope;
    tier: DifficultyTier;
    language: DetectedLanguage;
    sourceRef?: string;
  }
): { questions: Question[]; warnings: string[] } {
  const result = parseAndValidateQuestionsJson(rawJson, meta);
  return {
    questions: result.questions.slice(0, 150),
    warnings:
      result.questions.length > 150
        ? [...result.warnings, 'Capped imported pack at 150 items per PRC exam length.']
        : result.warnings,
  };
}
