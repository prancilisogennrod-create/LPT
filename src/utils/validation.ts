import type {
  DetectedLanguage,
  DifficultyTier,
  OptionKey,
  Question,
  QuestionOption,
  SubjectScope,
} from '../types/models';
import { makeId } from './dedupe';

const VALID_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export function extractJsonFromText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstArr = trimmed.indexOf('[');
  const lastArr = trimmed.lastIndexOf(']');
  const firstObj = trimmed.indexOf('{');
  const lastObj = trimmed.lastIndexOf('}');

  if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr) && lastObj > firstObj) {
    return trimmed.slice(firstObj, lastObj + 1);
  }
  if (firstArr !== -1 && lastArr > firstArr) {
    return trimmed.slice(firstArr, lastArr + 1);
  }
  return trimmed;
}

export function repairJsonString(raw: string): string {
  let s = extractJsonFromText(raw);
  // Remove trailing commas before closing brackets/braces
  s = s.replace(/,\s*([}\]])/g, '$1');
  // Replace smart quotes with standard quotes
  s = s.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");
  return s;
}

function normalizeKey(value: unknown): OptionKey {
  const str = String(value ?? '').trim().toUpperCase();
  const ch = str.charAt(0) as OptionKey;
  return VALID_KEYS.includes(ch) ? ch : 'A';
}

function normalizeOptions(rawOpts: unknown, correctKey: OptionKey): [QuestionOption, QuestionOption, QuestionOption, QuestionOption] {
  const list = Array.isArray(rawOpts) ? rawOpts : [];
  const normalized: QuestionOption[] = VALID_KEYS.map((key, idx) => {
    const found =
      list.find((o: Record<string, unknown>) => o && normalizeKey(o.key ?? o.letter ?? o.label) === key) ??
      list[idx];

    if (typeof found === 'string') {
      return {
        key,
        text: found.trim() || `Option ${key}`,
        distractorAnalysis:
          key === correctKey
            ? 'Best answer aligned with the core competency in the stem.'
            : 'Less accurate or incomplete compared to the best answer.',
      };
    }

    const obj = (found && typeof found === 'object' ? found : {}) as Record<string, unknown>;
    return {
      key,
      text: String(obj.text ?? obj.value ?? obj.option ?? `Option ${key}`).trim(),
      distractorAnalysis: String(
        obj.distractorAnalysis ??
          obj.analysis ??
          obj.explanation ??
          (key === correctKey
            ? 'Best answer aligned with the core competency in the stem.'
            : 'Distractor that misses a key clue in the question stem.')
      ).trim(),
    };
  });

  return normalized as [QuestionOption, QuestionOption, QuestionOption, QuestionOption];
}

export function normalizeQuestionRecord(
  raw: unknown,
  defaults: {
    subject: SubjectScope;
    tier: DifficultyTier;
    language: DetectedLanguage;
    sourceFileId?: string;
    sourceRef?: string;
  }
): Question | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const stem = String(r.stem ?? r.question ?? r.prompt ?? '').trim();
  if (stem.length < 8) return null;

  const correctKey = normalizeKey(r.correctKey ?? r.answer ?? r.correctAnswer ?? r.correct ?? 'A');
  const options = normalizeOptions(r.options ?? r.choices, correctKey);

  const rawClues = r.keyClues ?? r.clues ?? r.keywords;
  const keyClues = Array.isArray(rawClues)
    ? rawClues.map((c) => String(c).trim()).filter(Boolean).slice(0, 5)
    : typeof rawClues === 'string' && rawClues.trim()
      ? rawClues.split(/[,;]/).map((c) => c.trim()).filter(Boolean).slice(0, 5)
      : [stem.split(/\s+/).slice(0, 4).join(' ')];

  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : makeId('q'),
    competencyTag: String(r.competencyTag ?? r.competency ?? r.topic ?? `${defaults.subject} Core Competency`).trim(),
    subject: (['GenEd', 'ProfEd', 'Major', 'Mixed'].includes(String(r.subject))
      ? String(r.subject)
      : defaults.subject) as SubjectScope,
    tier: (['Actual LET', 'Topnotcher', 'HOTS'].includes(String(r.tier))
      ? String(r.tier)
      : defaults.tier) as DifficultyTier,
    language: (['English', 'Filipino', 'Taglish'].includes(String(r.language))
      ? String(r.language)
      : defaults.language) as DetectedLanguage,
    stem,
    keyClues: keyClues.length > 0 ? keyClues : ['core scenario clue'],
    options,
    correctKey,
    rationaleMain: String(
      r.rationaleMain ?? r.rationale ?? r.explanation ?? 'Select the option that directly satisfies the competency and classroom context in the stem.'
    ).trim(),
    memoryHook: String(
      r.memoryHook ?? r.takeaway ?? r.mnemonic ?? 'Match the key scenario verb with the core teaching principle.'
    ).trim(),
    sourceFileId: defaults.sourceFileId ?? (typeof r.sourceFileId === 'string' ? r.sourceFileId : undefined),
    sourceRef: defaults.sourceRef ?? (typeof r.sourceRef === 'string' ? r.sourceRef : undefined),
    verifiedFlag: typeof r.verifiedFlag === 'boolean' ? r.verifiedFlag : true,
  };
}

export function parseAndValidateQuestionsJson(
  rawText: string,
  defaults: {
    subject: SubjectScope;
    tier: DifficultyTier;
    language: DetectedLanguage;
    sourceFileId?: string;
    sourceRef?: string;
  }
): { questions: Question[]; warnings: string[] } {
  const warnings: string[] = [];
  const repaired = repairJsonString(rawText);

  let parsed: unknown;
  try {
    parsed = JSON.parse(repaired);
  } catch {
    throw new Error('Could not parse JSON. Ensure the AI response contains a valid JSON array or object with a "questions" field.');
  }

  let rawList: unknown[] = [];
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.questions)) {
      rawList = obj.questions;
    } else if (Array.isArray(obj.items)) {
      rawList = obj.items;
    } else if (obj.stem || obj.question) {
      rawList = [obj];
    }
  }

  if (rawList.length === 0) {
    throw new Error('No question items were found in the provided JSON.');
  }

  const questions: Question[] = [];
  let skipped = 0;
  for (const item of rawList) {
    const q = normalizeQuestionRecord(item, defaults);
    if (q) {
      questions.push(q);
    } else {
      skipped += 1;
    }
  }

  if (skipped > 0) {
    warnings.push(`Skipped ${skipped} incomplete item${skipped > 1 ? 's' : ''} missing a valid stem.`);
  }
  if (questions.length === 0) {
    throw new Error('Parsed items were missing required question stems.');
  }

  return { questions, warnings };
}
