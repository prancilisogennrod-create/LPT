import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAndValidateQuestionsJson } from './validation.ts';

const DEFAULTS = {
  subject: 'ProfEd' as const,
  tier: 'Actual LET' as const,
  language: 'English' as const,
};

test('parses fenced markdown JSON with intro/outro prose and trailing commas', () => {
  const raw = `Here are your exam items!
\`\`\`json
{
  "questions": [
    {
      "question": "Which law created the Board for Professional Teachers under PRC?",
      "options": ["RA 4670", "RA 7836", "RA 10533", "RA 9155",],
      "answer": "Option B",
      "explanation": "RA 7836 professionalizes teaching and establishes BPT.",
    },
  ],
}
\`\`\`
Good luck!`;

  const result = parseAndValidateQuestionsJson(raw, DEFAULTS);
  assert.equal(result.questions.length, 1);
  assert.equal(result.questions[0].correctKey, 'B');
  assert.equal(result.questions[0].options[1].text, 'RA 7836');
  assert.match(result.questions[0].rationaleMain, /RA 7836/);
});

test('accepts option maps {A,B,C,D} and full-text answer matching', () => {
  const raw = JSON.stringify([
    {
      stem: 'What assessment component guides immediate adjustments in tomorrow’s lesson?',
      choices: {
        A: 'Summative assessment',
        B: 'Formative assessment',
        C: 'Placement test',
        D: 'Diagnostic card',
      },
      correctAnswer: 'Formative assessment',
      reasoning: 'Formative assessment is assessment FOR learning.',
    },
  ]);

  const result = parseAndValidateQuestionsJson(raw, DEFAULTS);
  assert.equal(result.questions.length, 1);
  assert.equal(result.questions[0].correctKey, 'B');
  assert.equal(result.questions[0].options[1].text, 'Formative assessment');
  assert.equal(result.questions[0].rationaleMain, 'Formative assessment is assessment FOR learning.');
});

test('strips leading option letter prefixes in string options', () => {
  const raw = JSON.stringify({
    items: [
      {
        prompt: 'Which strategy scaffolds learners inside Vygotsky’s ZPD?',
        options: ['A. Solo silent testing', 'B. Gradual release hints', 'C. Timed memorization', 'D. Unassisted copying'],
        correct: 2,
      },
    ],
  });

  const result = parseAndValidateQuestionsJson(raw, DEFAULTS);
  assert.equal(result.questions[0].correctKey, 'B');
  assert.equal(result.questions[0].options[1].text, 'Gradual release hints');
});
