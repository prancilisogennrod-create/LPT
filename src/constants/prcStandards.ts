import type { SubjectScope, DifficultyTier, TrackType } from '../types/models';

export const PRC_WEIGHTS: Record<'GenEd' | 'ProfEd' | 'Major', number> = {
  GenEd: 0.2,
  ProfEd: 0.4,
  Major: 0.4,
};

export const OFFICIAL_PRC_PASSING = 75;
export const OFFICIAL_PRC_FLOOR = 50;
export const DEFAULT_PERSONAL_GOAL = 80;

export const DIFFICULTY_MIX = {
  easy: 30,
  moderate: 50,
  difficult: 20,
} as const;

export const PRC_SECONDS_PER_QUESTION: Record<SubjectScope, number> = {
  GenEd: 48,   // 2 hrs for 150 items
  ProfEd: 72,  // 3 hrs for 150 items
  Major: 84,   // 3.5 hrs for 150 items
  Mixed: 68,
};

export const TIER_ORDER: DifficultyTier[] = ['Actual LET', 'Topnotcher', 'HOTS'];

export const TIER_DESCRIPTIONS: Record<
  DifficultyTier,
  { subtitle: string; detail: string; badgeClass: string }
> = {
  'Actual LET': {
    subtitle: 'Board standard level',
    detail: 'Balanced PRC Enhanced TOS competency level with clear Philippine classroom phrasing, core principles, and DepEd laws.',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/70',
  },
  Topnotcher: {
    subtitle: "Master's-level synthesis",
    detail: 'Deeper theoretical integration, nuanced distinctions between closely related concepts, and sharp plausible distractors.',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800/70',
  },
  HOTS: {
    subtitle: 'Doctorate-level analysis',
    detail: 'Multi-layered case analysis, curriculum/policy evaluation, and research-grade best-answer reasoning.',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/70',
  },
};

export const PRC_DOMAINS: Record<'GenEd' | 'ProfEd' | 'Major', string[]> = {
  GenEd: [
    'Intellectual Competencies (Purposive Communication, Malayuning Komunikasyon, Mathematics in the Modern World, Science & Technology)',
    'Personal & Civic Responsibility (Readings in Philippine History, Ethics, Life & Works of Rizal, Contemporary World)',
    'Practical Skills Development (Understanding the Self, Art Appreciation, STS Application)',
  ],
  ProfEd: [
    'The Teaching Profession (RA 7836, RA 4670, Code of Ethics)',
    'The Teacher and the School Curriculum, Methods/Strategies & EdTech (MATATAG & K-12)',
    'The Child and Adolescent Learners and Learning Principles',
    'Assessment of Learning (Formative, Summative, TOS, Item Analysis)',
    'Field Study and Teaching Internship',
  ],
  Major: [
    'English',
    'Filipino',
    'Mathematics',
    'Science',
    'Social Studies',
    'Values Education',
    'MAPEH — Physical Education',
    'MAPEH — Culture & Arts Education',
    'TLE — Agri-Fishery Arts',
    'TLE — Home Economics',
    'TLE — ICT',
    'TLE — Industrial Arts',
    'TVTEd',
    'Early Childhood Education (Elementary Specialization)',
    'Special Needs Education (Elementary Specialization)',
  ],
};

export const MAJOR_OPTIONS_BY_TRACK: Record<TrackType, string[]> = {
  Elementary: [
    'General Education (BEEd)',
    'Early Childhood Education',
    'Special Needs Education',
  ],
  Secondary: [
    'English',
    'Filipino',
    'Mathematics',
    'Science',
    'Social Studies',
    'Values Education',
    'Physical Education (MAPEH)',
    'Culture & Arts Education (MAPEH)',
    'TLE — Agri-Fishery Arts',
    'TLE — Home Economics',
    'TLE — ICT',
    'TLE — Industrial Arts',
    'TVTEd',
  ],
};

export const PRC_REFERENCE_CITATION =
  'Anchored to PRC Enhanced Table of Specifications (BPT Res. No. 11 & No. 20, s. 2025).';

export const PHILIPPINE_LAWS_REFERENCE = [
  'RA 7836 — Philippine Teachers Professionalization Act of 1994',
  'RA 4670 — Magna Carta for Public School Teachers',
  'RA 10533 — Enhanced Basic Education Act of 2013 (K-12)',
  'RA 10157 — Kindergarten Education Act',
  'DepEd Order No. 40, s. 2012 — Child Protection Policy',
  'DepEd Order No. 8, s. 2015 — Policy Guidelines on Classroom Assessment',
  'RA 11713 — Excellence in Teacher Education Act',
  'RA 10912 — Continuing Professional Development (CPD) Act of 2016',
];
