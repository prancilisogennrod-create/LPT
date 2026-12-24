import type { DetectedLanguage, DifficultyTier, Question, SubjectScope } from '../types/models';
import { buildStrictLanguageDirective } from '../utils/language';
import { parseAndValidateQuestionsJson } from '../utils/validation';
import { getTierDirective } from './aiProvider';

export function buildCopyableAiPromptTemplate(opts: {
  subject: SubjectScope;
  tier: DifficultyTier;
  language: DetectedLanguage;
  itemCount: number;
  sourcePreview?: string;
}): string {
  return [
    'Act as an expert Philippine Licensure Examination for Teachers (LET/LEPT) exam writer aligned with PRC Enhanced TOS (BPT Res. No. 11 & No. 20, s. 2025).',
    buildStrictLanguageDirective(opts.language),
    getTierDirective(opts.tier),
    `Create ${opts.itemCount} unique, situational multiple-choice questions for ${opts.subject}.`,
    'Rules: Balance 4 options (A-D), avoid giveaway phrasing, never invent Republic Act numbers/dates, tag exact competencies, and provide complete rationalizations.',
    'Return ONLY a valid JSON object matching this exact schema:',
    JSON.stringify(
      {
        questions: [
          {
            competencyTag: 'Exact competency name',
            subject: opts.subject,
            tier: opts.tier,
            language: opts.language,
            stem: 'Situational classroom scenario question stem...',
            keyClues: ['clue phrase 1', 'clue phrase 2'],
            options: [
              { key: 'A', text: 'Option A text', distractorAnalysis: 'Why A is correct or incorrect' },
              { key: 'B', text: 'Option B text', distractorAnalysis: 'Why B is correct or incorrect' },
              { key: 'C', text: 'Option C text', distractorAnalysis: 'Why C is correct or incorrect' },
              { key: 'D', text: 'Option D text', distractorAnalysis: 'Why D is correct or incorrect' },
            ],
            correctKey: 'A',
            rationaleMain: 'Thorough explanation grounded in the source.',
            memoryHook: 'Short memorable takeaway.',
            verifiedFlag: true,
          },
        ],
      },
      null,
      2
    ),
    opts.sourcePreview
      ? `\n--- PASTE OR ATTACH YOUR REVIEWER BELOW ---\n${opts.sourcePreview.slice(0, 3500)}`
      : '\n--- PASTE OR ATTACH YOUR REVIEWER BELOW ---',
  ].join('\n\n');
}

export function importExamFromPasteOrFile(
  rawText: string,
  defaults: { subject: SubjectScope; tier: DifficultyTier; language: DetectedLanguage }
): { questions: Question[]; warnings: string[] } {
  return parseAndValidateQuestionsJson(rawText, defaults);
}
