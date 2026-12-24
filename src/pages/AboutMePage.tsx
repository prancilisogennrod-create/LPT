import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  EyeOff,
  Flame,
  Pencil,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AiProviderType,
  FontSizeOption,
  MoodTheme,
  Question,
  TrackType,
} from '../types/models';
import { useAppStore } from '../store/useAppStore';
import {
  MAJOR_OPTIONS_BY_TRACK,
  OFFICIAL_PRC_FLOOR,
  OFFICIAL_PRC_PASSING,
  PRC_REFERENCE_CITATION,
  TIER_ORDER,
} from '../constants/prcStandards';
import { AVATAR_OPTIONS, MOOD_THEMES } from '../constants/themes';
import {
  calcAveragePercent,
  calcPercent,
  calcSubjectAverage,
  calcWeightedBoardScore,
  countPendingRetakes,
  getActiveMistakes,
  getReadinessStatus,
  getSubjectPacing,
  getTopCompetencies,
} from '../utils/scoring';
import {
  formatMonthYear,
  formatShortDate,
  formatShortDateNoYear,
  sortAttemptsNewestFirst,
} from '../utils/dates';
import {
  exportFullBackupJson,
  exportWeakTopicsCsv,
  exportWeakTopicsText,
  validateBackupPayload,
} from '../storage/backup';
import {
  fetchGeminiServerStatus,
  PROVIDER_DEFAULT_MODELS,
  testAiConnection,
  type GeminiServerStatus,
} from '../services/aiProvider';
import { AvatarBadge } from '../components/common/AvatarBadge';
import { SoftPill, StatusBadge, SubjectBadge, TierBadge } from '../components/common/Badge';
import { RationalizationCard } from '../components/exam/RationalizationCard';

export function AboutMePage() {
  const settings = useAppStore((s) => s.settings);
  const attempts = useAppStore((s) => s.attempts);
  const mistakes = useAppStore((s) => s.mistakes);
  const questions = useAppStore((s) => s.questions);
  const files = useAppStore((s) => s.files);
  const streakDays = useAppStore((s) => s.streakDays);

  const updateSettings = useAppStore((s) => s.updateSettings);
  const rehearseMistakeBank = useAppStore((s) => s.rehearseMistakeBank);
  const restoreFromBackup = useAppStore((s) => s.restoreFromBackup);
  const resetStatsAndMistakesOnly = useAppStore((s) => s.resetStatsAndMistakesOnly);
  const clearReviewerLibraryOnly = useAppStore((s) => s.clearReviewerLibraryOnly);
  const restoreSampleStudyHubPacks = useAppStore((s) => s.restoreSampleStudyHubPacks);
  const setBanner = useAppStore((s) => s.setBanner);

  const [subTab, setSubTab] = useState<'analytics' | 'settings'>('analytics');
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameDraft, setNameDraft] = useState(settings.displayName);
  const [mottoDraft, setMottoDraft] = useState(settings.motto);
  const [dateDraft, setDateDraft] = useState(settings.targetLetDate);
  const [avatarDraft, setAvatarDraft] = useState(settings.avatarId);

  // Mistake Bank filter & expand
  const [mistakeQuery, setMistakeQuery] = useState('');
  const [mistakeSubject, setMistakeSubject] = useState<'All' | 'GenEd' | 'ProfEd' | 'Major'>('All');
  const [expandedMistakeId, setExpandedMistakeId] = useState<string | null>(null);

  // Settings local UI states
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestFeedback, setAiTestFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [geminiStatus, setGeminiStatus] = useState<GeminiServerStatus | null>(null);
  const [resetDialog, setResetDialog] = useState<'stats' | 'library' | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void fetchGeminiServerStatus().then((status) => {
      if (active) setGeminiStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  // Derived Analytics (strictly exact math + newest-first history)
  const sortedAttempts = sortAttemptsNewestFirst(attempts);
  const avgPercent = calcAveragePercent(sortedAttempts);
  const pendingRetakes = countPendingRetakes(sortedAttempts, settings.passingGoalPercent);
  const readiness = getReadinessStatus(
    avgPercent,
    settings.passingGoalPercent,
    pendingRetakes,
    sortedAttempts.length
  );
  const activeMistakes = getActiveMistakes(mistakes);
  const questionMap: Record<string, Question> = Object.fromEntries(
    questions.map((q) => [q.id, q])
  );

  // Weighted 20/40/40 simulator
  const genEdScore = calcSubjectAverage(sortedAttempts, 'GenEd') ?? 0;
  const profEdScore = calcSubjectAverage(sortedAttempts, 'ProfEd') ?? 0;
  const majorScore = calcSubjectAverage(sortedAttempts, 'Major') ?? 0;
  const weighted = calcWeightedBoardScore(genEdScore, profEdScore, majorScore);

  // Recharts Data (oldest -> newest left-to-right for reading trend, History list strictly newest first!)
  const chartData = [...sortedAttempts]
    .reverse()
    .slice(-10)
    .map((a, idx) => ({
      name: `${formatShortDateNoYear(a.completedAt)}`,
      key: `${a.id}-${idx}`,
      percent: calcPercent(a.correctCount, a.totalItems),
      deck: a.deckTitle,
      fraction: `${a.correctCount}/${a.totalItems}`,
    }));

  // Distractor insights aggregation
  const distractorTotals: Record<string, number> = {};
  for (const att of sortedAttempts) {
    for (const [label, count] of Object.entries(att.distractorHits || {})) {
      distractorTotals[label] = (distractorTotals[label] ?? 0) + count;
    }
  }
  const topDistractors = Object.entries(distractorTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  // Weakest & Strongest competencies
  const allCompetencies = getTopCompetencies(sortedAttempts, 12);
  const priorityFocus = allCompetencies.slice(0, 3);

  // Total time & questions
  const totalQuestionsAnswered = sortedAttempts.reduce((s, a) => s + a.totalItems, 0);
  const totalSecondsSpent = sortedAttempts.reduce((s, a) => s + (a.durationSeconds || 0), 0);
  const totalHours = (totalSecondsSpent / 3600).toFixed(1);

  const filteredMistakes = activeMistakes.filter((m) => {
    if (mistakeSubject !== 'All' && m.subject !== mistakeSubject) return false;
    if (mistakeQuery.trim()) {
      const q = mistakeQuery.toLowerCase();
      const stem = questionMap[m.questionId]?.stem ?? '';
      return `${m.competencyTag} ${stem}`.toLowerCase().includes(q);
    }
    return true;
  });

  async function handleRestoreFile(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      const payload = validateBackupPayload(text);
      await restoreFromBackup(payload);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Invalid backup file.', 'error');
    }
  }

  async function handleTestAi() {
    setTestingAi(true);
    setAiTestFeedback(null);
    const res = await testAiConnection(settings);
    setAiTestFeedback(res);
    setTestingAi(false);
  }

  return (
    <div className="space-y-5">
      {/* Profile Header Card — ZERO LOGIN, ZERO SIGN OUT */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <AvatarBadge avatarId={settings.avatarId} size="lg" />
            <div className="min-w-0">
              <h1 className="font-display-serif truncate text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
                {settings.displayName}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-[var(--accent-text)]">
                Target LET: {formatMonthYear(settings.targetLetDate)} · {settings.track} ({settings.majorSpecialization})
              </p>
              <p className="mt-1 text-xs italic text-[var(--text-secondary)]">“{settings.motto}”</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setNameDraft(settings.displayName);
              setMottoDraft(settings.motto);
              setDateDraft(settings.targetLetDate);
              setAvatarDraft(settings.avatarId);
              setEditingProfile(true);
            }}
            aria-label="Edit local profile"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--accent-soft)]"
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Segmented Switcher */}
      <div className="grid grid-cols-2 gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] p-1">
        <button
          type="button"
          onClick={() => setSubTab('analytics')}
          className={`min-h-[40px] rounded-full text-xs font-bold transition-colors ${
            subTab === 'analytics'
              ? 'bg-[var(--accent)] text-[var(--accent-on)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
          }`}
        >
          Analytics
        </button>
        <button
          type="button"
          onClick={() => setSubTab('settings')}
          className={`min-h-[40px] rounded-full text-xs font-bold transition-colors ${
            subTab === 'settings'
              ? 'bg-[var(--accent)] text-[var(--accent-on)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
          }`}
        >
          Settings
        </button>
      </div>

      {/* ==================== INTERNAL TAB A: ANALYTICS ==================== */}
      {subTab === 'analytics' && (
        <div className="space-y-4">
          {/* 1. Cozy Mood Themes Quick Picker */}
          <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 sm:p-5">
            <h2 className="mb-2.5 text-sm font-bold text-[var(--text-primary)]">Cozy Mood Theme</h2>
            <div className="grid grid-cols-3 gap-2.5">
              {MOOD_THEMES.map((theme) => {
                const active = settings.moodTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => void updateSettings({ moodTheme: theme.id as MoodTheme })}
                    className={`flex flex-col items-center gap-1 rounded-2xl border p-3 transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface-subtle)]/50'
                    }`}
                  >
                    <span
                      className="h-6 w-6 rounded-full border border-black/10"
                      style={{ backgroundColor: theme.primaryHex }}
                    />
                    <span className="text-xs font-bold text-[var(--text-primary)]">{theme.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Mistake Bank (2x Correct Mastery Rule) */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Mistake Bank ({activeMistakes.length} Active)
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Answer any saved question correctly twice to mark it Mastered and remove it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void rehearseMistakeBank('Drill')}
                disabled={activeMistakes.length === 0}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)] disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5" />
                Rehearse Mistake Bank ({activeMistakes.length})
              </button>
            </div>

            {activeMistakes.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={mistakeQuery}
                  onChange={(e) => setMistakeQuery(e.target.value)}
                  placeholder="Search competency or stem..."
                  className="flex-1 min-w-[180px] rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs text-[var(--text-primary)]"
                />
                {(['All', 'GenEd', 'ProfEd', 'Major'] as const).map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setMistakeSubject(sub)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                      mistakeSubject === sub
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}

            {filteredMistakes.length === 0 ? (
              <p className="rounded-2xl bg-[var(--surface-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
                {activeMistakes.length === 0
                  ? 'No active mistakes right now! Every missed item has been mastered.'
                  : 'No mistake entries match your filter.'}
              </p>
            ) : (
              <div className="space-y-2">
                {filteredMistakes.map((m) => {
                  const q = questionMap[m.questionId];
                  const expanded = expandedMistakeId === m.questionId;
                  return (
                    <div
                      key={m.questionId}
                      className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedMistakeId(expanded ? null : m.questionId)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <SubjectBadge subject={m.subject} />
                            <SoftPill className="tabular-nums font-bold">
                              {m.consecutiveCorrect}/2 correct
                            </SoftPill>
                            <span className="text-[11px] text-rose-700 dark:text-rose-300">
                              Picked {m.chosenWrongKey}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-xs font-semibold text-[var(--text-primary)]">
                            {m.competencyTag}
                          </p>
                        </div>
                        {expanded ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                        )}
                      </button>

                      {expanded && q && (
                        <div className="border-t border-[var(--border-hairline)] bg-[var(--surface)] px-4 pb-4 pt-3">
                          <p className="text-sm font-medium text-[var(--text-primary)]">{q.stem}</p>
                          <RationalizationCard
                            question={q}
                            chosenKey={m.chosenWrongKey}
                            rationaleLanguage={settings.rationaleLanguage}
                            rationaleDepth={settings.rationaleDepth}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Distractor & Trap Insights */}
          <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Distractor & Trap Insights</h2>
            {topDistractors.length === 0 ? (
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                Complete an exam to surface recurring distractor traps.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {topDistractors.map(([label, count]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between rounded-2xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-medium text-[var(--text-primary)]">{label}</span>
                    <span className="tabular-nums font-bold text-[var(--accent-text)]">
                      {count}× hit
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Competency Mastery Tracker */}
          <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Competency Mastery Tracker</h2>
            {allCompetencies.length === 0 ? (
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                Competency accuracy bars populate automatically after each drill.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {allCompetencies.slice(0, 6).map((c) => (
                  <div key={c.tag}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-[var(--text-primary)]">{c.tag}</span>
                      <span className="tabular-nums shrink-0 font-semibold text-[var(--text-secondary)]">
                        {c.correct}/{c.total} ({c.accuracy}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        className={`h-full rounded-full ${
                          c.accuracy >= settings.passingGoalPercent
                            ? 'bg-emerald-600'
                            : c.accuracy >= 50
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                        }`}
                        style={{ width: `${c.accuracy}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 5. Level of Understanding / Readiness Indicator */}
          <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Level of Understanding Indicator
              </h2>
              <SoftPill className="bg-[var(--accent-soft)] font-bold text-[var(--accent-text)]">
                {readiness.levelMeter}
              </SoftPill>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[10px] font-semibold">
              {['Developing', 'Actual LET Ready', 'Topnotcher Level', 'HOTS Master'].map((lvl) => (
                <div
                  key={lvl}
                  className={`rounded-xl px-1.5 py-2 ${
                    readiness.levelMeter === lvl
                      ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  {lvl}
                </div>
              ))}
            </div>
          </section>

          {/* 6. Weighted Board Score Simulator (20 / 40 / 40) */}
          <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Weighted Board Score Simulator (20 / 40 / 40)
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Official PRC benchmark: ≥ {OFFICIAL_PRC_PASSING}% general average with no component below {OFFICIAL_PRC_FLOOR}%.
                </p>
              </div>
              <div className="text-right">
                <p className="tabular-nums text-2xl font-bold text-[var(--text-primary)]">
                  {weighted.weightedAverage.toFixed(1)}%
                </p>
                <p
                  className={`text-[11px] font-semibold ${
                    weighted.officialPrcPass
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {weighted.officialPrcPass
                    ? 'Passes Official PRC 75%'
                    : 'Below Official PRC Threshold'}
                </p>
              </div>
            </div>

            <div className="tabular-nums mt-3 grid grid-cols-3 gap-2 text-center">
              {[
                { label: 'Gen Ed (20%)', score: genEdScore, risk: genEdScore < OFFICIAL_PRC_FLOOR },
                { label: 'Prof Ed (40%)', score: profEdScore, risk: profEdScore < OFFICIAL_PRC_FLOOR },
                { label: 'Major (40%)', score: majorScore, risk: majorScore < OFFICIAL_PRC_FLOOR },
              ].map((c) => (
                <div
                  key={c.label}
                  className={`rounded-2xl border p-3 ${
                    c.risk && sortedAttempts.length > 0
                      ? 'border-rose-200 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/40'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-subtle)]'
                  }`}
                >
                  <p className="text-[11px] text-[var(--text-muted)]">{c.label}</p>
                  <p className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">{c.score}%</p>
                </div>
              ))}
            </div>

            {weighted.belowFloorComponents.length > 0 && sortedAttempts.length > 0 && (
              <div className="mt-2.5 flex items-center gap-2 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Floor warning: {weighted.belowFloorComponents.join(', ')} below the 50% PRC component minimum.
                </span>
              </div>
            )}
          </section>

          {/* 7. Analytics Overview Bar Chart (Recharts) */}
          <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Recent Score Overview
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-[var(--accent-text)]">
                Dashed line: Personal Mastery Goal ({settings.passingGoalPercent}%)
              </span>
            </div>

            {chartData.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                No attempts yet. Complete a quick drill to view your score chart.
              </p>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 14, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border-hairline)',
                        borderRadius: '14px',
                        fontSize: '12px',
                        color: 'var(--text-primary)',
                      }}
                      formatter={(val: unknown) => [`${val}%`, 'Exact Score']}
                    />
                    <ReferenceLine
                      y={settings.passingGoalPercent}
                      stroke="var(--accent)"
                      strokeDasharray="5 4"
                      strokeWidth={2}
                      label={{
                        value: `Personal Goal ${settings.passingGoalPercent}%`,
                        position: 'insideTopRight',
                        fill: 'var(--accent-text)',
                        fontSize: 10,
                      }}
                    />
                    <Bar dataKey="percent" radius={[10, 10, 4, 4]} maxBarSize={38}>
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.key}
                          fill={entry.percent >= settings.passingGoalPercent ? 'var(--accent)' : '#C87B7B'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* 8. AI Tier Breakdown + Top 3 Priority Focus Topics */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">AI Tier Breakdown</h2>
            <div className="grid grid-cols-3 gap-2.5">
              {TIER_ORDER.map((t) => {
                const tierAtts = sortedAttempts.filter((a) => a.tier === t);
                const tAvg = calcAveragePercent(tierAtts);
                return (
                  <div
                    key={t}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3 text-center"
                  >
                    <p className="text-[11px] font-semibold text-[var(--text-secondary)]">{t}</p>
                    <p className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)]">
                      {tierAtts.length > 0 ? `${tAvg}%` : '—'}
                    </p>
                    <p className="tabular-nums text-[10px] text-[var(--text-muted)]">
                      {tierAtts.length} run{tierAtts.length === 1 ? '' : 's'}
                    </p>
                  </div>
                );
              })}
            </div>

            {priorityFocus.length > 0 && (
              <div className="pt-1">
                <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                  Top 3 Priority Focus Topics
                </p>
                <div className="space-y-1.5">
                  {priorityFocus.map((topic, idx) => (
                    <div
                      key={topic.tag}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {idx + 1}. {topic.tag}
                      </span>
                      <span className="tabular-nums shrink-0 font-bold text-rose-700 dark:text-rose-300">
                        {topic.accuracy}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 9. Pacing & Consistency Stats */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <p className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Flame className="h-3.5 w-3.5 text-amber-600" /> Streak
              </p>
              <p className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)]">
                {streakDays}d
              </p>
            </div>
            <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <p className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Clock className="h-3.5 w-3.5 text-[var(--accent)]" /> Review Hrs
              </p>
              <p className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)]">
                {totalHours}h
              </p>
            </div>
            <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <p className="text-[11px] text-[var(--text-muted)]">Questions Done</p>
              <p className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)]">
                {totalQuestionsAnswered}
              </p>
            </div>
            <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <p className="text-[11px] text-[var(--text-muted)]">Avg Pacing</p>
              <p className="tabular-nums mt-1 text-sm font-bold text-[var(--text-primary)]">
                G:{getSubjectPacing(sortedAttempts, 'GenEd') ?? '—'}s · P:{getSubjectPacing(sortedAttempts, 'ProfEd') ?? '—'}s
              </p>
            </div>
          </section>

          {/* 10. Percentage Score History (STRICTLY NEWEST FIRST) */}
          <section className="space-y-2.5 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Percentage Score History (Newest First)
              </h2>
              <span className="tabular-nums text-xs text-[var(--text-muted)]">
                {sortedAttempts.length} run{sortedAttempts.length === 1 ? '' : 's'}
              </span>
            </div>

            {sortedAttempts.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                Completed exams appear here in exact chronological order.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {sortedAttempts.map((att) => {
                  const exactPct = calcPercent(att.correctCount, att.totalItems);
                  const passed = exactPct >= settings.passingGoalPercent;
                  return (
                    <div
                      key={att.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {att.deckTitle}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <span>{formatShortDate(att.completedAt)}</span>
                          <span>·</span>
                          <span>{att.mode}</span>
                          <TierBadge tier={att.tier} />
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="tabular-nums text-right">
                          <p className="text-sm font-bold text-[var(--text-primary)]">{exactPct}%</p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {att.correctCount}/{att.totalItems}
                          </p>
                        </div>
                        <StatusBadge passed={passed} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== INTERNAL TAB B: SETTINGS ==================== */}
      {subTab === 'settings' && (
        <div className="space-y-4">
          {/* 1. Local Profile & LET Track */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              1. Local Profile & LET Track
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Display Name
                </label>
                <input
                  type="text"
                  value={settings.displayName}
                  onChange={(e) => void updateSettings({ displayName: e.target.value })}
                  className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Target LET Date
                </label>
                <input
                  type="date"
                  value={settings.targetLetDate}
                  onChange={(e) => void updateSettings({ targetLetDate: e.target.value })}
                  className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  LET Track
                </label>
                <select
                  value={settings.track}
                  onChange={(e) => {
                    const nextTrack = e.target.value as TrackType;
                    void updateSettings({
                      track: nextTrack,
                      majorSpecialization: MAJOR_OPTIONS_BY_TRACK[nextTrack][0],
                    });
                  }}
                  className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="Elementary">Elementary (BEEd)</option>
                  <option value="Secondary">Secondary (BSEd)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Major / Specialization
                </label>
                <select
                  value={settings.majorSpecialization}
                  onChange={(e) => void updateSettings({ majorSpecialization: e.target.value })}
                  className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                >
                  {MAJOR_OPTIONS_BY_TRACK[settings.track].map((maj) => (
                    <option key={maj} value={maj}>
                      {maj}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* 2. Default Exam Rules */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">2. Default Exam Rules</h2>
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Personal Mastery Goal (App Target — NOT Official PRC 75%)
                </span>
                <span className="tabular-nums font-bold text-[var(--accent-text)]">
                  {settings.passingGoalPercent}%
                </span>
              </div>
              <input
                type="range"
                min={75}
                max={95}
                step={1}
                value={settings.passingGoalPercent}
                onChange={(e) =>
                  void updateSettings({ passingGoalPercent: Number(e.target.value) })
                }
                className="w-full accent-[var(--accent)]"
              />
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                Range: 75% – 95%. Official PRC passing remains 75% general average with 50% floor.
              </p>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-primary)]">Default Timer ON</span>
              <input
                type="checkbox"
                checked={settings.defaultTimerOn}
                onChange={(e) => void updateSettings({ defaultTimerOn: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <div>
                <p className="font-medium text-[var(--text-primary)]">Shuffle on First Try</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Retake scrambling (questions + A–D options) is always forced ON.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.defaultShuffleFirstTry}
                onChange={(e) =>
                  void updateSettings({ defaultShuffleFirstTry: e.target.checked })
                }
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </div>
          </section>

          {/* 3. Explanation Style & Language */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              3. Explanation Style & Language
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Rationalization Language
                </label>
                <select
                  value={settings.rationaleLanguage}
                  onChange={(e) =>
                    void updateSettings({
                      rationaleLanguage: e.target.value as 'match_exam' | 'Taglish',
                    })
                  }
                  className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="match_exam">Match Exam Language (default)</option>
                  <option value="Taglish">Taglish (Natural Mix)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Rationalization Depth
                </label>
                <select
                  value={settings.rationaleDepth}
                  onChange={(e) =>
                    void updateSettings({
                      rationaleDepth: e.target.value as 'concise' | 'detailed',
                    })
                  }
                  className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="detailed">Detailed with option elimination</option>
                  <option value="concise">Concise summary</option>
                </select>
              </div>
            </div>
          </section>

          {/* 4. Appearance & Reading Comfort */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              4. Appearance & Reading Comfort
            </h2>
            <div className="flex flex-wrap gap-2">
              {MOOD_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void updateSettings({ moodTheme: t.id })}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                    settings.moodTheme === t.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: t.primaryHex }} />
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-primary)]">Warm Charcoal Dark Mode</span>
              <input
                type="checkbox"
                checked={settings.darkMode}
                onChange={(e) => void updateSettings({ darkMode: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[var(--text-primary)]">Reading Font Size</span>
              <div className="flex gap-1.5">
                {(['sm', 'md', 'lg'] as FontSizeOption[]).map((fs) => (
                  <button
                    key={fs}
                    type="button"
                    onClick={() => void updateSettings({ fontSize: fs })}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase ${
                      settings.fontSize === fs
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-on)]'
                        : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {fs}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-primary)]">Drill Haptics / Feedback</span>
              <input
                type="checkbox"
                checked={settings.soundHapticsOn}
                onChange={(e) => void updateSettings({ soundHapticsOn: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </div>
          </section>

          {/* 5. Daily Review Reminders */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              5. Daily Review Reminders (Local)
            </h2>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-primary)]">
                Enable daily study reminder time
              </span>
              <input
                type="checkbox"
                checked={settings.reminderEnabled}
                onChange={(e) => void updateSettings({ reminderEnabled: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </div>
            {settings.reminderEnabled && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Reminder Time</span>
                <input
                  type="time"
                  value={settings.reminderTime}
                  onChange={(e) => void updateSettings({ reminderTime: e.target.value })}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                />
              </div>
            )}
          </section>

          {/* 6. Data Backup & STRICTLY SEPARATE Resets */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              6. Data Backup & Safe Reset
            </h2>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void exportFullBackupJson()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)]"
              >
                <Download className="h-3.5 w-3.5" />
                Export Full Backup (JSON)
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
              >
                <Upload className="h-3.5 w-3.5" />
                Import Backup (JSON)
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  void handleRestoreFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportWeakTopicsText(mistakes, questionMap, settings.displayName)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                <Download className="h-3.5 w-3.5" />
                Weak-Topics Summary (TXT)
              </button>
              <button
                type="button"
                onClick={() => exportWeakTopicsCsv(sortedAttempts, mistakes, questionMap)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                <Download className="h-3.5 w-3.5" />
                Mistake Bank CSV
              </button>
              <button
                type="button"
                onClick={() => void restoreSampleStudyHubPacks()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Restore Sample Study Hub Packs
              </button>
            </div>

            <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setResetDialog('stats')}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reset Exam Stats & Mistake Bank
              </button>
              <button
                type="button"
                onClick={() => setResetDialog('library')}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Saved Reviewer Library ({files.length})
              </button>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Resetting exam stats NEVER deletes your uploaded reviewer files or folders.
            </p>
          </section>

          {/* 7. AI Connection Slot */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                7. AI Connection Slot
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Provider
                </label>
                <select
                  value={settings.aiProvider}
                  onChange={(e) => {
                    const prov = e.target.value as AiProviderType;
                    void updateSettings({
                      aiProvider: prov,
                      aiModelName: PROVIDER_DEFAULT_MODELS[prov],
                    });
                    setAiTestFeedback(null);
                  }}
                  className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="gemini">Google Gemini (Default)</option>
                  <option value="openrouter">OpenRouter (Multi-Model Gateway)</option>
                  <option value="openai">OpenAI API</option>
                  <option value="local_demo">Local Demo (Offline, Free)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Model Name (editable)
                </label>
                <input
                  type="text"
                  value={settings.aiModelName}
                  onChange={(e) => void updateSettings({ aiModelName: e.target.value })}
                  placeholder={PROVIDER_DEFAULT_MODELS[settings.aiProvider]}
                  className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 font-mono text-xs text-[var(--text-primary)]"
                />
                {settings.aiProvider === 'gemini' && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void updateSettings({ aiModelName: 'gemini-helium' })}
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors ${
                        settings.aiModelName.trim() === 'gemini-helium'
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-muted)]'
                      }`}
                    >
                      gemini-helium
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateSettings({ aiModelName: 'gemini-3.5-flash-lite' })}
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors ${
                        settings.aiModelName.trim() === 'gemini-3.5-flash-lite'
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-muted)]'
                      }`}
                    >
                      gemini-3.5-flash-lite (lighter)
                    </button>
                  </div>
                )}
                {settings.aiProvider === 'openrouter' && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void updateSettings({ aiModelName: 'openrouter/free' })}
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors ${
                        settings.aiModelName.trim() === 'openrouter/free'
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-muted)]'
                      }`}
                    >
                      openrouter/free
                    </button>
                  </div>
                )}
              </div>
            </div>

            {settings.aiProvider === 'gemini' && (
              <div
                className={`rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${
                  settings.aiApiKey.trim() || geminiStatus?.builtinAvailable
                    ? 'border-[var(--accent)]/25 bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                }`}
              >
                {settings.aiApiKey.trim()
                  ? 'Using optional manual Gemini API key (stored locally in this browser).'
                  : geminiStatus?.builtinAvailable
                    ? 'Connected via AI Studio built-in Gemini'
                    : geminiStatus === null
                      ? 'Checking AI Studio built-in Gemini status...'
                      : 'AI Studio built-in Gemini key not detected. Enter an optional Gemini API key below or switch to OpenRouter / Local Demo.'}
              </div>
            )}

            {settings.aiProvider !== 'local_demo' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {settings.aiProvider === 'gemini'
                    ? 'Optional Override API Key (leave blank to use AI Studio built-in Gemini)'
                    : 'API Key (stored strictly in this browser only)'}
                </label>
                <div className="flex gap-2">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={settings.aiApiKey}
                    onChange={(e) => void updateSettings({ aiApiKey: e.target.value })}
                    placeholder={
                      settings.aiProvider === 'gemini'
                        ? 'Leave blank to use built-in Gemini...'
                        : 'Paste your key here...'
                    }
                    className="flex-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 font-mono text-xs text-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    aria-label="Toggle key visibility"
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 text-[var(--text-secondary)]"
                  >
                    {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {settings.aiProvider === 'gemini'
                    ? 'Optional backup only — never share screenshots or backups containing personal API keys.'
                    : 'Never share screenshots or backups containing paid API keys. Keys are sent only directly to the provider you select.'}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={testingAi}
                onClick={() => void handleTestAi()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent-text)]"
              >
                {testingAi ? 'Testing...' : 'Test AI Connection'}
              </button>
              {aiTestFeedback && (
                <span
                  className={`text-xs font-medium ${
                    aiTestFeedback.ok
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {aiTestFeedback.message}
                </span>
              )}
            </div>
          </section>

          <p className="px-2 text-center text-[11px] text-[var(--text-muted)]">
            {PRC_REFERENCE_CITATION} 100% local-first IndexedDB storage — no login or account required.
          </p>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text-primary)]">Edit Local Profile</h2>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="rounded-full p-1 text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-3">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">Avatar</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_OPTIONS.map((av) => (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => setAvatarDraft(av.id)}
                      className={`rounded-2xl p-0.5 ${
                        avatarDraft === av.id ? 'ring-2 ring-[var(--accent)]' : ''
                      }`}
                    >
                      <AvatarBadge avatarId={av.id} size="sm" />
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Display Name"
                className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                type="text"
                value={mottoDraft}
                onChange={(e) => setMottoDraft(e.target.value)}
                placeholder="Goal motto"
                className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                type="date"
                value={dateDraft}
                onChange={(e) => setDateDraft(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={async () => {
                  await updateSettings({
                    displayName: nameDraft.trim() || 'Future LPT',
                    motto: mottoDraft.trim() || 'Steady mastery, one competency at a time.',
                    targetLetDate: dateDraft,
                    avatarId: avatarDraft,
                  });
                  setEditingProfile(false);
                }}
                className="w-full rounded-full bg-[var(--accent)] py-2.5 text-sm font-bold text-[var(--accent-on)]"
              >
                Save Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Reset Confirm Modal */}
      {resetDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface)] p-6 shadow-2xl">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              {resetDialog === 'stats'
                ? 'Reset Exam Stats & Mistake Bank?'
                : 'Clear Saved Reviewer Library?'}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              {resetDialog === 'stats'
                ? 'This clears attempt history, streak, and mistakes. Your uploaded PDFs, DOCX, PPTX, images, and folders will NOT be touched.'
                : 'This removes uploaded files and custom folders from this device. Your exam history, scores, and analytics will NOT be touched.'}
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setResetDialog(null)}
                className="flex-1 rounded-full border border-[var(--border-hairline)] py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (resetDialog === 'stats') {
                    await resetStatsAndMistakesOnly();
                  } else {
                    await clearReviewerLibraryOnly();
                  }
                  setResetDialog(null);
                }}
                className="flex-1 rounded-full bg-rose-600 py-2 text-xs font-semibold text-white"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
