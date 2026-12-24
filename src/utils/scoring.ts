import type { ExamAttempt, MistakeEntry, SubjectScope } from '../types/models';
import { OFFICIAL_PRC_FLOOR, OFFICIAL_PRC_PASSING, PRC_WEIGHTS } from '../constants/prcStandards';

/**
 * Exact rounded percentage math. Example: 9 / 10 => 90 (never 92).
 */
export function calcPercent(correct: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const clamped = Math.max(0, Math.min(correct, total));
  return Math.round((clamped / total) * 100);
}

/**
 * Compute average percentage across attempts using exact per-attempt scores.
 */
export function calcAveragePercent(attempts: ExamAttempt[]): number {
  if (attempts.length === 0) return 0;
  const total = attempts.reduce((sum, a) => sum + calcPercent(a.correctCount, a.totalItems), 0);
  return Math.round(total / attempts.length);
}

/**
 * Compute weighted board exam average (20% GenEd + 40% ProfEd + 40% Major).
 */
export interface WeightedBoardResult {
  genEd: number;
  profEd: number;
  major: number;
  weightedAverage: number;
  meetsOverall: boolean;
  belowFloorComponents: Array<'GenEd' | 'ProfEd' | 'Major'>;
  officialPrcPass: boolean;
}

export function calcWeightedBoardScore(
  genEd: number,
  profEd: number,
  major: number
): WeightedBoardResult {
  const g = Math.max(0, Math.min(100, genEd));
  const p = Math.max(0, Math.min(100, profEd));
  const m = Math.max(0, Math.min(100, major));
  const weightedRaw = g * PRC_WEIGHTS.GenEd + p * PRC_WEIGHTS.ProfEd + m * PRC_WEIGHTS.Major;
  const weightedAverage = Math.round(weightedRaw * 10) / 10;

  const belowFloorComponents: Array<'GenEd' | 'ProfEd' | 'Major'> = [];
  if (g < OFFICIAL_PRC_FLOOR) belowFloorComponents.push('GenEd');
  if (p < OFFICIAL_PRC_FLOOR) belowFloorComponents.push('ProfEd');
  if (m < OFFICIAL_PRC_FLOOR) belowFloorComponents.push('Major');

  const meetsOverall = weightedAverage >= OFFICIAL_PRC_PASSING;
  return {
    genEd: g,
    profEd: p,
    major: m,
    weightedAverage,
    meetsOverall,
    belowFloorComponents,
    officialPrcPass: meetsOverall && belowFloorComponents.length === 0,
  };
}

/**
 * Average score for a specific subject scope across attempts.
 */
export function calcSubjectAverage(
  attempts: ExamAttempt[],
  subject: 'GenEd' | 'ProfEd' | 'Major'
): number | null {
  const matching = attempts.filter((a) => a.subject === subject);
  if (matching.length === 0) return null;
  return calcAveragePercent(matching);
}

/**
 * Count unique decks whose most recent attempt is below personal mastery goal.
 */
export function countPendingRetakes(
  attempts: ExamAttempt[],
  passingGoalPercent: number
): number {
  const latestByDeck = new Map<string, ExamAttempt>();
  const sorted = [...attempts].sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
  );
  for (const att of sorted) {
    if (!latestByDeck.has(att.deckId)) {
      latestByDeck.set(att.deckId, att);
    }
  }
  let count = 0;
  for (const att of latestByDeck.values()) {
    const exactPct = calcPercent(att.correctCount, att.totalItems);
    if (exactPct < passingGoalPercent) count += 1;
  }
  return count;
}

export type ReadinessLabel =
  | 'LPT Ready'
  | 'Almost Ready'
  | 'Getting Closer'
  | 'Building Foundation';

/**
 * Dynamic readiness status strictly honoring:
 * "LPT Ready" ONLY when average >= personal goal AND zero pending core retakes.
 */
export function getReadinessStatus(
  avgPercent: number,
  passingGoalPercent: number,
  pendingRetakes: number,
  totalAttempts: number
): { label: ReadinessLabel; message: string; levelMeter: string } {
  if (totalAttempts === 0) {
    return {
      label: 'Building Foundation',
      message: 'Start your first offline drill or upload a reviewer to establish your baseline.',
      levelMeter: 'Developing',
    };
  }
  if (avgPercent >= passingGoalPercent && pendingRetakes === 0) {
    return {
      label: 'LPT Ready',
      message: `Consistent above your ${passingGoalPercent}% personal goal with zero pending retakes.`,
      levelMeter: avgPercent >= 90 ? 'HOTS Master' : avgPercent >= 85 ? 'Topnotcher Level' : 'Actual LET Ready',
    };
  }
  if (avgPercent >= passingGoalPercent - 5) {
    return {
      label: 'Almost Ready',
      message:
        pendingRetakes > 0
          ? `Clear ${pendingRetakes} pending retake${pendingRetakes > 1 ? 's' : ''} to reach LPT Ready status.`
          : 'Just a few percentage points shy of your personal mastery goal.',
      levelMeter: 'Actual LET Ready',
    };
  }
  if (avgPercent >= 65) {
    return {
      label: 'Getting Closer',
      message: 'Steady progress. Focus on your Mistake Bank and weakest competencies next.',
      levelMeter: 'Developing',
    };
  }
  return {
    label: 'Building Foundation',
    message: 'Review rationalizations closely in Drill Mode before taking timed mocks.',
    levelMeter: 'Developing',
  };
}

export function getActiveMistakes(mistakes: MistakeEntry[]): MistakeEntry[] {
  return mistakes.filter((m) => !m.isMastered && m.consecutiveCorrect < 2);
}

export function getTopCompetencies(
  attempts: ExamAttempt[],
  limit = 6
): Array<{ tag: string; accuracy: number; correct: number; total: number }> {
  const acc: Record<string, { correct: number; total: number }> = {};
  for (const att of attempts) {
    for (const [tag, stat] of Object.entries(att.competencyBreakdown || {})) {
      if (!acc[tag]) acc[tag] = { correct: 0, total: 0 };
      acc[tag].correct += stat.correct;
      acc[tag].total += stat.total;
    }
  }
  return Object.entries(acc)
    .filter(([, s]) => s.total > 0)
    .map(([tag, s]) => ({
      tag,
      accuracy: calcPercent(s.correct, s.total),
      correct: s.correct,
      total: s.total,
    }))
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, limit);
}

export function getSubjectPacing(
  attempts: ExamAttempt[],
  subject: SubjectScope
): number | null {
  const matched = attempts.filter((a) => a.subject === subject && a.avgSecondsPerQuestion > 0);
  if (matched.length === 0) return null;
  const total = matched.reduce((s, a) => s + a.avgSecondsPerQuestion, 0);
  return Math.round(total / matched.length);
}
