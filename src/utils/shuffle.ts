import type { OptionKey, Question, QuestionOption } from '../types/models';

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export function fisherYates<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Scramble BOTH question order and option letters (A-D) for a single question,
 * remapping `correctKey` and keeping each option's `distractorAnalysis` attached
 * to the right text.
 */
export function scrambleQuestionOptions(question: Question): Question {
  const originalCorrectText = question.options.find(
    (opt) => opt.key === question.correctKey
  )?.text;

  const shuffledOpts = fisherYates([...question.options]);
  let newCorrectKey: OptionKey = 'A';

  const remapped = shuffledOpts.map((opt, idx): QuestionOption => {
    const newKey = OPTION_KEYS[idx];
    if (opt.key === question.correctKey || (originalCorrectText && opt.text === originalCorrectText)) {
      newCorrectKey = newKey;
    }
    return {
      key: newKey,
      text: opt.text,
      distractorAnalysis: opt.distractorAnalysis,
    };
  }) as [QuestionOption, QuestionOption, QuestionOption, QuestionOption];

  // Rewrite references to old option letters inside keyClues/rationale only safely if needed;
  // keeping distractorAnalysis directly bound per option guarantees accuracy.
  return {
    ...question,
    options: remapped,
    correctKey: newCorrectKey,
  };
}

/**
 * Scramble full exam list and option letters per question.
 */
export function prepareExamQuestions(
  questions: Question[],
  shuffleOrder: boolean,
  shuffleOptions: boolean
): Question[] {
  const ordered = shuffleOrder ? fisherYates(questions) : [...questions];
  return ordered.map((q) => (shuffleOptions ? scrambleQuestionOptions(q) : { ...q }));
}
