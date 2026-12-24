import type {
  ExamAttempt,
  MistakeEntry,
  ReviewerFolder,
  StoredFile,
  StudyHubItem,
  UserSettings,
} from '../types/models';
import { DEFAULT_PERSONAL_GOAL } from '../constants/prcStandards';
import { buildStudyHubFingerprint } from '../utils/dedupe';

export const DEFAULT_SETTINGS: UserSettings = {
  displayName: 'Future LPT',
  avatarId: 'grad-sage',
  motto: 'Steady mastery, one competency at a time.',
  targetLetDate: '2027-09-26',
  track: 'Secondary',
  majorSpecialization: 'English',
  moodTheme: 'Matcha',
  darkMode: false,
  fontSize: 'md',
  passingGoalPercent: DEFAULT_PERSONAL_GOAL,
  defaultTimerOn: true,
  defaultShuffleFirstTry: false,
  rationaleLanguage: 'match_exam',
  rationaleDepth: 'detailed',
  soundHapticsOn: true,
  reminderEnabled: false,
  reminderTime: '20:00',
  activeCircleCode: 'LPT-BARKADA',
  aiProvider: 'local_demo',
  aiModelName: 'gemini-2.5-flash',
  aiApiKey: '',
};

export const SEED_FOLDERS: ReviewerFolder[] = [
  {
    id: 'folder-gened',
    name: 'Gen Ed Essentials',
    subject: 'GenEd',
    colorTag: '#5B8266',
    isPinned: true,
    createdAt: '2026-12-10T09:00:00.000Z',
    updatedAt: '2026-12-20T14:00:00.000Z',
  },
  {
    id: 'folder-profed',
    name: 'Prof Ed Laws & Theories',
    subject: 'ProfEd',
    colorTag: '#6A7BA2',
    isPinned: true,
    createdAt: '2026-12-11T09:00:00.000Z',
    updatedAt: '2026-12-22T10:30:00.000Z',
  },
  {
    id: 'folder-major',
    name: 'Major & Specialization Notes',
    subject: 'Major',
    colorTag: '#B86B85',
    isPinned: false,
    createdAt: '2026-12-12T09:00:00.000Z',
    updatedAt: '2026-12-18T16:15:00.000Z',
  },
];

export const SEED_FILES: StoredFile[] = [
  {
    id: 'file-seed-profed-laws',
    name: 'DepEd_Laws_and_Theorists_Summary.txt',
    mimeType: 'text/plain',
    sizeBytes: 1840,
    extractedText: `Philippine Teaching Laws & Child Development Quick Notes
1. RA 7836 — Philippine Teachers Professionalization Act of 1994. Created the Board for Professional Teachers (BPT) under PRC. Mandates licensure exam and Code of Ethics.
2. RA 4670 — Magna Carta for Public School Teachers. Section 19 grants Special Hardship Allowance (at least 25% of monthly salary) for hazardous or isolated assignments.
3. RA 10533 — Enhanced Basic Education Act of 2013 (K-12) and DepEd MATATAG Curriculum decongestion focusing on foundational literacy, numeracy, and GMRC/Values Education.
4. DepEd Order No. 40, s. 2012 — Child Protection Policy. Zero tolerance for bullying including cyberbullying; document confidentially and refer to Child Protection Committee (CPC).
5. DepEd Order No. 8, s. 2015 — Policy Guidelines on Classroom Assessment. Grades 1-10 components: Written Work (WW), Performance Tasks (PT), Quarterly Assessment (QA).
6. Vygotsky — Zone of Proximal Development (ZPD) and Scaffolding with gradual release of hints.
7. Piaget — Preoperational (ages 2-7, centration, lack of conservation); Concrete Operational (7-11, conservation, reversibility).
8. Kohlberg — Pre-conventional Stage 1 (fear of punishment), Conventional (approval/law), Post-conventional (universal ethical principles).`,
    detectedLanguage: 'English',
    hasEmbeddedAnswerKey: false,
    folderId: 'folder-profed',
    subject: 'ProfEd',
    uploaderName: 'Future LPT',
    createdAt: '2026-12-20T08:15:00.000Z',
    isPinned: true,
    source: 'upload',
  },
  {
    id: 'file-seed-filipino-balarila',
    name: 'Balarila_at_Panitikan_Notes.txt',
    mimeType: 'text/plain',
    sizeBytes: 1210,
    extractedText: `Mga Mahalagang Konsepto sa Filipino Major
- Ponemang Suprasegmental: diin (stress), tono/intonasyon, at antala/hinto. Halimbawa: BA-ga (uling) vs. ba-GA (bahagi ng katawan).
- Asimilasyong ganap: nagbabago ang panlapi at nawawala ang unang katinig ng salitang-ugat (pang- + tali -> panali).
- Pokus ng Pandiwa: tagaganap (aktor), layon (gol), tagatanggap (benepaktibo), kagamitan (instrumental).
- Florante at Laura ni Francisco Balagtas: paggamit ng alegorya at malayong kahariang Albanya upang maiwasan ang sensura.
- Artikulo XIV, Seksiyon 6 ng Konstitusyong 1987: Filipino bilang wikang pambansang yumayaman mula sa iba't ibang wika sa Pilipinas.`,
    detectedLanguage: 'Filipino',
    hasEmbeddedAnswerKey: false,
    folderId: 'folder-major',
    subject: 'Major',
    uploaderName: 'Future LPT',
    createdAt: '2026-12-19T13:00:00.000Z',
    isPinned: false,
    source: 'upload',
  },
];

// Clean, strictly dated starter history with EXACT percentages (9/10 = 90%, 7/10 = 70%, etc.)
export const SEED_ATTEMPTS: ExamAttempt[] = [
  {
    id: 'att-seed-4',
    deckId: 'practice-gened',
    deckTitle: 'General Education Mastery Bank',
    subject: 'GenEd',
    tier: 'Actual LET',
    mode: 'Drill',
    language: 'English',
    totalItems: 10,
    correctCount: 9,
    scorePercent: 90,
    passed: true,
    isRetake: false,
    timerEnabled: true,
    avgSecondsPerQuestion: 39,
    durationSeconds: 390,
    completedAt: '2026-12-22T15:30:00.000Z',
    wrongQuestionIds: ['ge-004'],
    answersMap: {},
    competencyBreakdown: {
      'Purposive Communication — Register & Audience': { correct: 1, total: 1 },
      'Mathematics in the Modern World — Percentages': { correct: 1, total: 1 },
      'Ethics — Moral Reasoning': { correct: 0, total: 1 },
    },
    distractorHits: { 'Confusing Utilitarian vs Kantian': 1 },
  },
  {
    id: 'att-seed-3',
    deckId: 'practice-profed',
    deckTitle: 'Professional Education Core Bank',
    subject: 'ProfEd',
    tier: 'Actual LET',
    mode: 'Actual LET',
    language: 'English',
    totalItems: 10,
    correctCount: 7,
    scorePercent: 70,
    passed: false,
    isRetake: false,
    timerEnabled: true,
    avgSecondsPerQuestion: 58,
    durationSeconds: 580,
    completedAt: '2026-12-21T19:10:00.000Z',
    wrongQuestionIds: ['pe-006', 'pe-007', 'pe-011'],
    answersMap: {},
    competencyBreakdown: {
      'Assessment of Learning — Table of Specifications (TOS)': { correct: 0, total: 1 },
      'Assessment of Learning — Item Analysis': { correct: 0, total: 1 },
      'Child & Adolescent Learners — Kohlberg Moral Development': { correct: 0, total: 1 },
      'The Teaching Profession — RA 7836': { correct: 1, total: 1 },
    },
    distractorHits: { 'Confusing validity & reliability': 1, 'Ignoring negative discrimination': 1, 'Judging action instead of moral motive': 1 },
  },
  {
    id: 'att-seed-2',
    deckId: 'practice-english',
    deckTitle: 'English Major — Linguistics & Literature',
    subject: 'Major',
    tier: 'Actual LET',
    mode: 'Drill',
    language: 'English',
    totalItems: 10,
    correctCount: 8,
    scorePercent: 80,
    passed: true,
    isRetake: false,
    timerEnabled: true,
    avgSecondsPerQuestion: 46,
    durationSeconds: 460,
    completedAt: '2026-12-19T14:20:00.000Z',
    wrongQuestionIds: ['eng-002', 'eng-007'],
    answersMap: {},
    competencyBreakdown: {
      'Linguistics — Syntax & Ambiguity': { correct: 0, total: 1 },
      'English for Specific Purposes (ESP) — Needs Analysis': { correct: 0, total: 1 },
      'Philippine Literature — Theme & Symbolism': { correct: 1, total: 1 },
    },
    distractorHits: { 'Partially correct distractor': 2 },
  },
  {
    id: 'att-seed-1',
    deckId: 'practice-filipino',
    deckTitle: 'Filipino Major — Wika at Panitikan',
    subject: 'Major',
    tier: 'Actual LET',
    mode: 'Drill',
    language: 'Filipino',
    totalItems: 10,
    correctCount: 9,
    scorePercent: 90,
    passed: true,
    isRetake: false,
    timerEnabled: false,
    avgSecondsPerQuestion: 42,
    durationSeconds: 420,
    completedAt: '2026-12-18T20:05:00.000Z',
    wrongQuestionIds: ['fil-002'],
    answersMap: {},
    competencyBreakdown: {
      'Ponolohiya — Ponemang Suprasegmental': { correct: 1, total: 1 },
      'Morpolohiya — Pagbabagong Morpoponemiko': { correct: 0, total: 1 },
      'Sintaksis — Pokus ng Pandiwa': { correct: 1, total: 1 },
    },
    distractorHits: { 'Confusing similar linguistic terms': 1 },
  },
];

export const SEED_MISTAKES: MistakeEntry[] = [
  {
    questionId: 'pe-006',
    consecutiveCorrect: 0,
    lastMissedAt: '2026-12-21T19:10:00.000Z',
    chosenWrongKey: 'C',
    distractorType: 'Confusing validity & reliability',
    isMastered: false,
    subject: 'ProfEd',
    competencyTag: 'Assessment of Learning — Table of Specifications (TOS)',
  },
  {
    questionId: 'pe-007',
    consecutiveCorrect: 1,
    lastMissedAt: '2026-12-21T19:10:00.000Z',
    chosenWrongKey: 'B',
    distractorType: 'Ignoring negative discrimination',
    isMastered: false,
    subject: 'ProfEd',
    competencyTag: 'Assessment of Learning — Item Analysis',
  },
  {
    questionId: 'ge-004',
    consecutiveCorrect: 0,
    lastMissedAt: '2026-12-22T15:30:00.000Z',
    chosenWrongKey: 'C',
    distractorType: 'Confusing Utilitarian vs Kantian',
    isMastered: false,
    subject: 'GenEd',
    competencyTag: 'Ethics — Moral Reasoning',
  },
];

export function buildSeedStudyHubItems(): StudyHubItem[] {
  const base: Array<Omit<StudyHubItem, 'fingerprint'>> = [
    {
      id: 'hub-file-matatag',
      itemType: 'source_file',
      groupScope: 'private_circle',
      circleCode: 'LPT-BARKADA',
      title: 'MATATAG Curriculum & DepEd Orders Cheat Sheet',
      description: 'Concise summary of RA 7836, RA 4670, RA 10533, DO 40 (Child Protection), and DO 8 (WW/PT/QA) compiled by our review circle.',
      subject: 'ProfEd',
      language: 'English',
      uploaderName: 'Teacher Camille',
      uploaderAvatar: 'grad-rose',
      createdAt: '2026-12-22T11:20:00.000Z',
      pageOrItemCount: 3,
      groupAttemptCount: 14,
      flaggedCount: 0,
      payloadFile: {
        name: 'MATATAG_and_DepEd_Orders_Digest.txt',
        mimeType: 'text/plain',
        sizeBytes: 1520,
        detectedLanguage: 'English',
        hasEmbeddedAnswerKey: false,
        extractedText: `MATATAG Curriculum & Key DepEd Orders Digest
- MATATAG focuses on decongested competencies so learners master foundational literacy, numeracy, and GMRC/Values Education.
- RA 7836: PRC & Board for Professional Teachers; licensure & Code of Ethics.
- RA 4670: Magna Carta for Public School Teachers; Special Hardship Allowance ≥ 25%.
- DO 40, s. 2012: Child Protection Policy — zero tolerance for bullying & cyberbullying; protect, document confidentially, refer to CPC.
- DO 8, s. 2015: Classroom Assessment — Written Work, Performance Tasks, Quarterly Assessment.
- Formative assessment (FOR learning) guides immediate lesson adjustments; summative (OF learning) certifies mastery at end of term.`,
      },
    },
    {
      id: 'hub-file-filipino',
      itemType: 'source_file',
      groupScope: 'global',
      title: 'Buod ng Ponolohiya at Tayutay (Purong Filipino)',
      description: 'Maikling gabay sa diin, antala, asimilasyong ganap vs di-ganap, at karaniwang tayutay na lumalabas sa Filipino Major.',
      subject: 'Major',
      language: 'Filipino',
      uploaderName: 'G. Marco Reyes',
      uploaderAvatar: 'grad-oat',
      createdAt: '2026-12-21T08:40:00.000Z',
      pageOrItemCount: 2,
      groupAttemptCount: 9,
      flaggedCount: 0,
      payloadFile: {
        name: 'Buod_Ponolohiya_at_Tayutay.txt',
        mimeType: 'text/plain',
        sizeBytes: 980,
        detectedLanguage: 'Filipino',
        hasEmbeddedAnswerKey: false,
        extractedText: `Ponolohiya at Tayutay — Mabilisang Balik-Aral
1. Diin: lakas ng bigkas sa pantig na nagpapabago ng kahulugan (BA-ga vs ba-GA, BU-kas vs bu-KAS).
2. Asimilasyong di-ganap: pang- + bayan -> pambayan (nananatili ang ugat).
3. Asimilasyong ganap: pang- + tali -> panali (nawawala ang unang katinig ng ugat).
4. Pagsasatao: pagbibigay ng katangiang pantao sa walang buhay.
5. Konotasyon: pahiwatig o simbolikong kahulugan; Denotasyon: literal na kahulugan sa diksyunaryo.`,
      },
    },
    {
      id: 'hub-deck-profed-hots',
      itemType: 'exam_deck',
      groupScope: 'private_circle',
      circleCode: 'LPT-BARKADA',
      title: 'Prof Ed HOTS Classroom Scenarios (Top 6)',
      description: 'High-difficulty situational set focused on TOS validity, negative item discrimination, differentiated instruction, and action research.',
      subject: 'ProfEd',
      tier: 'HOTS',
      language: 'English',
      uploaderName: 'Ate Jessa, LPT',
      uploaderAvatar: 'grad-sage',
      createdAt: '2026-12-20T17:45:00.000Z',
      pageOrItemCount: 6,
      groupAttemptCount: 19,
      groupAvgPercent: 78,
      flaggedCount: 0,
      payloadDeck: {
        deck: {
          id: 'deck-hub-profed-hots',
          title: 'Prof Ed HOTS Classroom Scenarios (Top 6)',
          subject: 'ProfEd',
          tier: 'HOTS',
          language: 'English',
          itemCount: 6,
          questionIds: ['pe-006', 'pe-007', 'pe-010', 'pe-011', 'pe-012', 'pe-014'],
          sourceFileIds: [],
          source: 'study_hub',
          bestScorePercent: null,
          attemptsCount: 0,
          createdAt: '2026-12-20T17:45:00.000Z',
        },
        questions: [],
      },
    },
    {
      id: 'hub-deck-gened-mix',
      itemType: 'exam_deck',
      groupScope: 'global',
      title: 'Gen Ed Topnotcher Warm-Up (5 Items)',
      description: 'Quick board-level drill on Kantian ethics, outliers/median, glocalization, and media literacy.',
      subject: 'GenEd',
      tier: 'Topnotcher',
      language: 'English',
      uploaderName: 'Kuya Paolo',
      uploaderAvatar: 'grad-sky',
      createdAt: '2026-12-19T12:15:00.000Z',
      pageOrItemCount: 5,
      groupAttemptCount: 27,
      groupAvgPercent: 82,
      flaggedCount: 0,
      payloadDeck: {
        deck: {
          id: 'deck-hub-gened-top',
          title: 'Gen Ed Topnotcher Warm-Up (5 Items)',
          subject: 'GenEd',
          tier: 'Topnotcher',
          language: 'English',
          itemCount: 5,
          questionIds: ['ge-002', 'ge-004', 'ge-007', 'ge-008', 'ge-011'],
          sourceFileIds: [],
          source: 'study_hub',
          bestScorePercent: null,
          attemptsCount: 0,
          createdAt: '2026-12-19T12:15:00.000Z',
        },
        questions: [],
      },
    },
  ];

  return base.map((item) => ({
    ...item,
    fingerprint: buildStudyHubFingerprint(item),
  }));
}

export const DAILY_CONCEPT_CARDS = [
  {
    id: 'daily-1',
    subject: 'ProfEd',
    title: 'RA 7836 vs. RA 4670',
    summary: 'RA 7836 governs teacher licensure, the Board for Professional Teachers (BPT), and the Code of Ethics. RA 4670 is the Magna Carta protecting public school teacher welfare, including hardship allowances.',
    hook: '7836 = License & Ethics | 4670 = Welfare & Magna Carta',
  },
  {
    id: 'daily-2',
    subject: 'ProfEd',
    title: 'Formative vs. Summative Assessment',
    summary: 'If the teacher uses exit tickets or quick checks to adjust tomorrow’s lesson, it is Formative (assessment FOR learning). If used to certify final mastery at quarter’s end, it is Summative (OF learning).',
    hook: 'Adjust instruction = Formative | Final grade = Summative',
  },
  {
    id: 'daily-3',
    subject: 'GenEd',
    title: 'Median Beats Mean With Outliers',
    summary: 'When one extreme value skews a dataset (e.g., ₱1,200 among ₱100–₱150 donations), the median remains representative of a typical observation.',
    hook: 'Outlier present? Reach for the Median.',
  },
  {
    id: 'daily-4',
    subject: 'Major',
    title: 'Asimilasyong Ganap vs. Di-Ganap',
    summary: 'Sa di-ganap, nagbabago lamang ang tunog ng panlapi (pang- + bayan → pambayan). Sa ganap, nawawala rin ang unang katinig ng salitang-ugat (pang- + tali → panali).',
    hook: 'Ganap = nagbago ang panlapi AT nawala ang unang katinig.',
  },
  {
    id: 'daily-5',
    subject: 'ProfEd',
    title: 'Negative Discrimination Index (-D)',
    summary: 'When more lower-group students get an item right than upper-group students, suspect a wrong answer key or misleading wording. Always inspect or reject.',
    hook: 'Negative D = Red Flag — Check Key!',
  },
];

export function getDailyConcept() {
  const dayOfYear = Math.floor(
    (Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24)
  );
  return DAILY_CONCEPT_CARDS[dayOfYear % DAILY_CONCEPT_CARDS.length];
}
