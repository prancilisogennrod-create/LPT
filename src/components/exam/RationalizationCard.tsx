import { CheckCircle2, KeyRound, Lightbulb, Sparkles, XCircle } from 'lucide-react';
import type { OptionKey, Question, RationaleDepth, RationaleLanguage } from '../../types/models';
import { SoftPill } from '../common/Badge';

interface RationalizationCardProps {
  question: Question;
  chosenKey?: OptionKey;
  rationaleLanguage?: RationaleLanguage;
  rationaleDepth?: RationaleDepth;
}

export function RationalizationCard({
  question,
  chosenKey,
  rationaleLanguage = 'match_exam',
  rationaleDepth = 'detailed',
}: RationalizationCardProps) {
  const isFilipino = question.language === 'Filipino';
  const useTaglish = rationaleLanguage === 'Taglish' && !isFilipino;
  const isCorrect = chosenKey ? chosenKey === question.correctKey : undefined;

  const headingWhy = isFilipino
    ? 'Bakit Ito ang Tamang Sagot'
    : useTaglish
      ? 'Bakit Ito ang Best Answer'
      : 'Why This Is Best';
  const headingClues = isFilipino ? 'Mga Pahiwatig sa Tanong' : 'Key Clues in the Stem';
  const headingElim = isFilipino
    ? 'Pagsusuri sa Bawat Pagpipilian'
    : 'Option-by-Option Distractor Elimination';
  const headingHook = isFilipino ? 'Tandaan / Gabay sa Memorya' : 'Quick Takeaway & Memory Hook';

  return (
    <div className="mt-4 space-y-3.5 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-4 sm:p-5">
      {/* 1. Competency Tag & Correct Answer Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SoftPill className="max-w-full truncate bg-[var(--surface)] text-[var(--accent-text)]">
          {question.competencyTag}
        </SoftPill>
        <div className="flex items-center gap-2">
          {isCorrect !== undefined && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                isCorrect
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-100'
                  : 'bg-rose-100 text-rose-900 dark:bg-rose-900/60 dark:text-rose-100'
              }`}
            >
              {isCorrect ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
              {isCorrect ? (isFilipino ? 'Tama!' : 'Correct') : isFilipino ? `Sagot mo: ${chosenKey}` : `You picked ${chosenKey}`}
            </span>
          )}
          <span className="inline-flex items-center rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-on)]">
            {isFilipino ? `Tamang Sagot: ${question.correctKey}` : `Best: ${question.correctKey}`}
          </span>
        </div>
      </div>

      {/* 2. Key Clues */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-3.5">
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>{headingClues}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {question.keyClues.map((clue, idx) => (
            <span
              key={idx}
              className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent-text)]"
            >
              “{clue}”
            </span>
          ))}
        </div>
      </div>

      {/* 3. Why This Is Best */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-3.5">
        <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Lightbulb className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>{headingWhy}</span>
        </div>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          {question.rationaleMain}
        </p>
        {!question.verifiedFlag && (
          <p className="mt-2 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 dark:bg-amber-950/60 dark:text-amber-100">
            Verify reference: this AI-generated item was flagged for manual double-check against official PRC/DepEd sources.
          </p>
        )}
      </div>

      {/* 4. Option-by-Option Distractor Elimination */}
      {rationaleDepth === 'detailed' && (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-3.5">
          <div className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
            {headingElim}
          </div>
          <ul className="space-y-2">
            {question.options.map((opt) => {
              const isBest = opt.key === question.correctKey;
              const wasPicked = chosenKey === opt.key && !isBest;
              return (
                <li
                  key={opt.key}
                  className={`flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-xs leading-relaxed ${
                    isBest
                      ? 'bg-emerald-50/80 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-100'
                      : wasPicked
                        ? 'bg-rose-50/80 text-rose-950 dark:bg-rose-950/40 dark:text-rose-100'
                        : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <span
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                      isBest
                        ? 'bg-emerald-600 text-white'
                        : wasPicked
                          ? 'bg-rose-600 text-white'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.key}
                  </span>
                  <div className="min-w-0">
                    <span className="font-semibold text-[var(--text-primary)]">{opt.text}: </span>
                    <span>{opt.distractorAnalysis}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* 5. Quick Takeaway / Memory Hook */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--accent)]/20 bg-[var(--accent-soft)] p-3.5">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <div className="text-xs leading-relaxed text-[var(--accent-text)]">
          <span className="font-bold">{headingHook}: </span>
          <span>{question.memoryHook}</span>
        </div>
      </div>
    </div>
  );
}
