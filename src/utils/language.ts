import type { DetectedLanguage, LanguageMode } from '../types/models';

const FILIPINO_MARKERS = [
  'ang', 'ng', 'mga', 'sa', 'ni', 'nina', 'kay', 'kina', 'si', 'sina',
  'ay', 'at', 'na', 'pa', 'ba', 'lang', 'lamang', 'din', 'rin', 'daw', 'raw',
  'hindi', 'walang', 'meron', 'mayroon', 'ito', 'iyan', 'iyon', 'dito', 'diyan',
  'kung', 'kapag', 'dahil', 'upang', 'para', 'tungkol', 'bilang', 'pagkatapos',
  'wika', 'panitikan', 'guro', 'mag-aaral', 'paaralan', 'kasanayan', 'balarila',
  'pagsusulit', 'talata', 'pangungusap', 'kahulugan', 'pagbasa', 'pagsulat',
  'tula', 'nobela', 'kwento', 'kultura', 'lipunan', 'kasaysayan', 'pilipinas',
  'suriin', 'tukuyin', 'ano', 'sino', 'saan', 'kailan', 'paano', 'bakit',
  'pinakamahusay', 'pinakatamang', 'wastong', 'isang', 'mula', 'hanggang',
];

const ENGLISH_MARKERS = [
  'the', 'and', 'of', 'to', 'in', 'is', 'that', 'for', 'with', 'as', 'are',
  'this', 'from', 'by', 'on', 'be', 'which', 'or', 'an', 'have', 'was',
  'students', 'teacher', 'learning', 'assessment', 'curriculum', 'school',
  'classroom', 'development', 'instruction', 'pedagogy', 'theory', 'education',
  'principle', 'strategy', 'effective', 'competency', 'objective', 'learner',
  'evaluate', 'analyze', 'identify', 'determine', 'describe', 'explain',
];

export function detectLanguage(text: string): DetectedLanguage {
  const sample = (text || '').slice(0, 6000).toLowerCase();
  if (!sample.trim()) return 'English';

  const tokens = sample.match(/[\p{L}-]+/gu) ?? [];
  if (tokens.length < 4) return 'English';

  const filSet = new Set(FILIPINO_MARKERS);
  const engSet = new Set(ENGLISH_MARKERS);

  let filHits = 0;
  let engHits = 0;
  for (const tok of tokens) {
    if (filSet.has(tok)) filHits += 1;
    if (engSet.has(tok)) engHits += 1;
  }

  const total = filHits + engHits;
  if (total === 0) return 'English';

  const filRatio = filHits / total;
  if (filRatio >= 0.62) return 'Filipino';
  if (filRatio <= 0.34) return 'English';
  return 'Taglish';
}

export function resolveExamLanguage(
  mode: LanguageMode,
  detected: DetectedLanguage
): DetectedLanguage {
  if (mode === 'Auto-match') return detected;
  return mode;
}

export function buildStrictLanguageDirective(lang: DetectedLanguage): string {
  if (lang === 'Filipino') {
    return 'LANGUAGE REQUIREMENT: Write the ENTIRE exam (every stem, options A-D, keyClues, distractorAnalysis, rationaleMain, memoryHook) in PURE, NATURAL, idiomatic FILIPINO (Wikang Filipino) suitable for Philippine LET reviewers. Avoid stiff machine translation and avoid unnecessary English code-switching.';
  }
  if (lang === 'Taglish') {
    return 'LANGUAGE REQUIREMENT: Use clear, natural Filipino-English (Taglish) explanations and phrasing appropriate for Philippine LET reviewers, keeping official DepEd/PRC technical terms precise.';
  }
  return 'LANGUAGE REQUIREMENT: Write the ENTIRE exam (every stem, options A-D, keyClues, distractorAnalysis, rationaleMain, memoryHook) strictly in clear, natural ACADEMIC ENGLISH suitable for Philippine LET reviewers.';
}
