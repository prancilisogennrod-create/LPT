export type SubjectScope = 'GenEd' | 'ProfEd' | 'Major' | 'Mixed';
export type FolderSubject = 'GenEd' | 'ProfEd' | 'Major' | 'Custom';
export type DifficultyTier = 'Actual LET' | 'Topnotcher' | 'HOTS';
export type ExamMode = 'Drill' | 'Actual LET';
export type LanguageMode = 'Auto-match' | 'English' | 'Filipino' | 'Taglish';
export type DetectedLanguage = 'English' | 'Filipino' | 'Taglish';
export type MoodTheme = 'Matcha' | 'Blush' | 'Cozy';
export type AiProviderType = 'gemini' | 'openrouter' | 'openai' | 'local_demo';
export type OptionKey = 'A' | 'B' | 'C' | 'D';
export type TabId = 'home' | 'practice' | 'create' | 'hub' | 'about';
export type TrackType = 'Elementary' | 'Secondary';
export type FontSizeOption = 'sm' | 'md' | 'lg';
export type RationaleLanguage = 'match_exam' | 'Taglish';
export type RationaleDepth = 'concise' | 'detailed';

export interface StoredFile {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  blobData?: Blob;
  imagePreviewDataUrl?: string;
  imagePagesDataUrls?: string[];
  extractedText: string;
  detectedLanguage: DetectedLanguage;
  hasEmbeddedAnswerKey: boolean;
  folderId: string;
  subject: SubjectScope;
  uploaderName: string;
  createdAt: string;
  isPinned: boolean;
  source: 'upload' | 'study_hub';
}

export interface ReviewerFolder {
  id: string;
  name: string;
  subject: FolderSubject;
  colorTag: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionOption {
  key: OptionKey;
  text: string;
  distractorAnalysis: string;
}

export interface Question {
  id: string;
  competencyTag: string;
  subject: SubjectScope;
  tier: DifficultyTier;
  language: DetectedLanguage;
  stem: string;
  keyClues: string[];
  options: [QuestionOption, QuestionOption, QuestionOption, QuestionOption];
  correctKey: OptionKey;
  rationaleMain: string;
  memoryHook: string;
  sourceFileId?: string;
  sourceRef?: string;
  verifiedFlag: boolean;
  majorName?: string;
}

export interface ExamDeck {
  id: string;
  title: string;
  description?: string;
  subject: SubjectScope;
  majorName?: string;
  tier: DifficultyTier;
  language: DetectedLanguage;
  itemCount: number;
  questionIds: string[];
  sourceFileIds: string[];
  source: 'practice_builtin' | 'ai_generated' | 'imported' | 'study_hub';
  bestScorePercent: number | null;
  attemptsCount: number;
  createdAt: string;
}

export interface ExamAttempt {
  id: string;
  deckId: string;
  deckTitle: string;
  subject: SubjectScope;
  tier: DifficultyTier;
  mode: ExamMode;
  language: DetectedLanguage;
  totalItems: number;
  correctCount: number;
  scorePercent: number;
  passed: boolean;
  isRetake: boolean;
  timerEnabled: boolean;
  avgSecondsPerQuestion: number;
  durationSeconds: number;
  completedAt: string;
  wrongQuestionIds: string[];
  answersMap: Record<string, OptionKey>;
  competencyBreakdown: Record<string, { correct: number; total: number }>;
  distractorHits: Record<string, number>;
}

export interface ActiveSession {
  deckId: string;
  deckTitle: string;
  subject: SubjectScope;
  tier: DifficultyTier;
  language: DetectedLanguage;
  mode: ExamMode;
  isRetake: boolean;
  timerEnabled: boolean;
  shuffledQuestions: Question[];
  currentIndex: number;
  answersMap: Record<string, OptionKey>;
  remainingSeconds: number | null;
  startedAt: string;
  questionStartedAt: string;
  perQuestionSeconds: Record<string, number>;
  isMistakeBankRun?: boolean;
}

export interface MistakeEntry {
  questionId: string;
  consecutiveCorrect: 0 | 1 | 2;
  lastMissedAt: string;
  chosenWrongKey: OptionKey;
  distractorType: string;
  isMastered: boolean;
  subject: SubjectScope;
  competencyTag: string;
}

export interface StudyHubPayloadFile {
  name: string;
  mimeType: string;
  sizeBytes: number;
  extractedText: string;
  detectedLanguage: DetectedLanguage;
  hasEmbeddedAnswerKey: boolean;
  imagePreviewDataUrl?: string;
}

export interface StudyHubPayloadDeck {
  deck: ExamDeck;
  questions: Question[];
}

export interface StudyHubItem {
  id: string;
  fingerprint: string;
  itemType: 'source_file' | 'exam_deck';
  groupScope: 'private_circle' | 'global';
  circleCode?: string;
  title: string;
  description: string;
  subject: SubjectScope;
  tier?: DifficultyTier;
  language: DetectedLanguage;
  uploaderName: string;
  uploaderAvatar: string;
  createdAt: string;
  pageOrItemCount: number;
  groupAttemptCount: number;
  groupAvgPercent?: number;
  flaggedCount: number;
  reportedByMe?: boolean;
  payloadFile?: StudyHubPayloadFile;
  payloadDeck?: StudyHubPayloadDeck;
}

export interface UserSettings {
  displayName: string;
  avatarId: string;
  motto: string;
  targetLetDate: string;
  track: TrackType;
  majorSpecialization: string;
  moodTheme: MoodTheme;
  darkMode: boolean;
  fontSize: FontSizeOption;
  passingGoalPercent: number;
  defaultTimerOn: boolean;
  defaultShuffleFirstTry: boolean;
  rationaleLanguage: RationaleLanguage;
  rationaleDepth: RationaleDepth;
  soundHapticsOn: boolean;
  reminderEnabled: boolean;
  reminderTime: string;
  activeCircleCode: string;
  aiProvider: AiProviderType;
  aiModelName: string;
  aiApiKey: string;
}

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  settings: UserSettings;
  folders: ReviewerFolder[];
  files: Array<Omit<StoredFile, 'blobData'>>;
  decks: ExamDeck[];
  questions: Question[];
  attempts: ExamAttempt[];
  mistakes: MistakeEntry[];
  studyHubItems: StudyHubItem[];
  streakDays: number;
  lastStudyDate: string | null;
  deletedIds?: {
    studyHubIds: string[];
    fileIds: string[];
    folderIds: string[];
    deckIds: string[];
  };
}

export interface LetPackFile {
  format: 'letpack';
  version: 1;
  exportedAt: string;
  item: StudyHubItem;
}

export interface LaunchExamConfig {
  deck: ExamDeck;
  questions: Question[];
  mode: ExamMode;
  itemCount: number;
  timerEnabled: boolean;
  isRetake: boolean;
  isMistakeBankRun?: boolean;
}
