import type {
  AiProviderType,
  DetectedLanguage,
  DifficultyTier,
  Question,
  SubjectScope,
  UserSettings,
} from '../types/models';
import { buildStrictLanguageDirective } from '../utils/language';
import { parseAndValidateQuestionsJson } from '../utils/validation';
import { makeId } from '../utils/dedupe';
import { loadPracticeBankQuestions } from '../data/practice';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENROUTER_MODEL,
  formatReadableAiError,
  PROVIDER_DEFAULT_MODELS,
  resolveProviderModel,
} from '../utils/geminiProxy';

export { PROVIDER_DEFAULT_MODELS };

export interface GeminiServerStatus {
  builtinAvailable: boolean;
  source: 'builtin' | 'none';
  defaultModel: string;
}

export interface GenerationRequest {
  sourceText: string;
  imageDataUrls: string[];
  subject: SubjectScope;
  tier: DifficultyTier;
  language: DetectedLanguage;
  itemCount: number;
  settings: UserSettings;
  sourceFileIds: string[];
  onProgress?: (progress: {
    currentBatch: number;
    totalBatches: number;
    generatedCount: number;
    targetCount: number;
    statusMessage: string;
  }) => void;
}

export interface GenerationResult {
  questions: Question[];
  warnings: string[];
  usedDemoFallback: boolean;
}

const CHUNK_SIZE = 10;
const MAX_BATCH_ATTEMPTS = 3; // 1 initial + 2 automatic retries

export function getTierDirective(tier: DifficultyTier): string {
  switch (tier) {
    case 'Actual LET':
      return 'DIFFICULTY TIER: Actual LET — Standard PRC Enhanced Table of Specifications competency level; balanced board phrasing, core principles, authentic Philippine classroom scenarios, and DepEd/PRC laws.';
    case 'Topnotcher':
      return "DIFFICULTY TIER: Topnotcher — Master's-degree competency; deeper theoretical synthesis, nuanced distinctions between closely related theorists or laws, and sharp plausible distractors.";
    case 'HOTS':
      return 'DIFFICULTY TIER: Higher-Order Thinking (HOTS) — Doctorate-degree competency; multi-layered case analysis, curriculum/policy evaluation, and research-grade best-answer reasoning.';
  }
}

export function buildSystemPrompt(
  subject: SubjectScope,
  tier: DifficultyTier,
  language: DetectedLanguage,
  batchCount: number,
  avoidStems: string[]
): string {
  const avoidBlock =
    avoidStems.length > 0
      ? `\nDO NOT REPEAT or closely paraphrase these already-generated stems:\n- ${avoidStems.slice(-25).join('\n- ')}\n`
      : '';

  return [
    'You are an expert Philippine Licensure Examination for Teachers (LET/LEPT) item writer anchored to PRC Enhanced TOS (BPT Res. No. 11 & No. 20, s. 2025).',
    buildStrictLanguageDirective(language),
    getTierDirective(tier),
    `SUBJECT SCOPE: ${subject}. Generate exactly ${batchCount} unique multiple-choice questions.`,
    'QUALITY & ANTI-HALLUCINATION RULES:',
    '- Tag EVERY question with a specific competency from the uploaded source and PRC Enhanced TOS.',
    '- Write situational, Bloom’s-aligned items grounded in Philippine classroom/DepEd/MATATAG/RA 7836/RA 4670/RA 10533 contexts. Avoid pure rote trivia.',
    '- Provide 4 balanced options (A, B, C, D) with similar length and tone. No giveaway patterns ("always", "never", longest option always correct).',
    '- NEVER invent Republic Act numbers, dates, or authors. Mark uncertain items with "verifiedFlag": false.',
    '- Varied stems: never repeat "Which of the following best describes...".',
    '- For every question include: competencyTag, subject, tier, language, stem, keyClues (array of 2-4 exact clue phrases), options (array of 4 objects with key A-D, text, distractorAnalysis explaining why right/wrong), correctKey (A|B|C|D), rationaleMain, memoryHook, verifiedFlag.',
    avoidBlock,
    'OUTPUT FORMAT: Return STRICT valid JSON only (no markdown prose outside JSON): { "questions": [ ... ] }',
  ].join('\n');
}

export async function fetchGeminiServerStatus(): Promise<GeminiServerStatus> {
  try {
    const res = await fetch('/api/gemini/status');
    if (!res.ok) {
      return { builtinAvailable: false, source: 'none', defaultModel: DEFAULT_GEMINI_MODEL };
    }
    const data = (await res.json()) as Partial<GeminiServerStatus>;
    return {
      builtinAvailable: Boolean(data.builtinAvailable),
      source: data.source === 'builtin' ? 'builtin' : 'none',
      defaultModel: typeof data.defaultModel === 'string' ? data.defaultModel : DEFAULT_GEMINI_MODEL,
    };
  } catch {
    return { builtinAvailable: false, source: 'none', defaultModel: DEFAULT_GEMINI_MODEL };
  }
}

async function callGeminiViaServer(
  model: string,
  apiKeyOverride: string,
  prompt: string,
  imageDataUrls: string[]
): Promise<string> {
  const safeModel = resolveProviderModel('gemini', model);
  const trimmedKey = apiKeyOverride.trim();
  const payload: Record<string, unknown> = {
    model: safeModel,
    prompt,
    imageDataUrls: imageDataUrls.slice(0, 4),
  };
  if (trimmedKey) {
    payload.apiKey = trimmedKey;
  }

  let res: Response;
  try {
    res = await fetch('/api/gemini/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    throw new Error(
      formatReadableAiError(undefined, err instanceof Error ? err.message : 'Failed to fetch', 'Google Gemini', safeModel)
    );
  }

  const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!res.ok) {
    throw new Error(
      data.error || formatReadableAiError(res.status, res.statusText, 'Google Gemini', safeModel)
    );
  }
  return data.text ?? '';
}

async function testGeminiViaServer(
  model: string,
  apiKeyOverride: string
): Promise<{ ok: boolean; message: string }> {
  const safeModel = resolveProviderModel('gemini', model);
  const trimmedKey = apiKeyOverride.trim();
  const payload: Record<string, unknown> = { model: safeModel };
  if (trimmedKey) {
    payload.apiKey = trimmedKey;
  }

  let res: Response;
  try {
    res = await fetch('/api/gemini/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    return {
      ok: false,
      message: formatReadableAiError(undefined, err instanceof Error ? err.message : 'Failed to fetch', 'Google Gemini', safeModel),
    };
  }

  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };
  if (!res.ok || !data.ok) {
    return {
      ok: false,
      message:
        data.message ||
        data.error ||
        formatReadableAiError(res.status, res.statusText, 'Google Gemini', safeModel),
    };
  }
  return {
    ok: true,
    message: data.message || `Connected via AI Studio built-in Gemini (${safeModel}). Ready for chunked generation.`,
  };
}

async function callOpenAiCompatible(
  endpoint: string,
  providerLabel: string,
  apiKey: string,
  model: string,
  prompt: string,
  imageDataUrls: string[],
  extraHeaders?: Record<string, string>
): Promise<string> {
  const trimmedKey = apiKey.trim();
  const trimmedModel = model.trim();
  const userContent: Array<Record<string, unknown>> = [{ type: 'text', text: prompt }];
  for (const imgUrl of imageDataUrls.slice(0, 4)) {
    userContent.push({ type: 'image_url', image_url: { url: imgUrl } });
  }

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${trimmedKey}`,
        ...extraHeaders,
      },
      body: JSON.stringify({
        model: trimmedModel,
        temperature: 0.45,
        messages: [
          { role: 'system', content: 'Return strict valid JSON with a top-level "questions" array only.' },
          { role: 'user', content: userContent },
        ],
      }),
    });
  } catch (err) {
    throw new Error(
      formatReadableAiError(undefined, err instanceof Error ? err.message : 'Failed to fetch', providerLabel, trimmedModel)
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      formatReadableAiError(res.status, errText || res.statusText, providerLabel, trimmedModel)
    );
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? '';
}

async function callSelectedProvider(
  provider: AiProviderType,
  apiKey: string,
  model: string,
  prompt: string,
  imageDataUrls: string[]
): Promise<string> {
  const trimmedKey = apiKey.trim();
  const safeModel = resolveProviderModel(provider, model);

  if (provider === 'gemini') {
    return callGeminiViaServer(safeModel, trimmedKey, prompt, imageDataUrls);
  }
  if (provider === 'openrouter') {
    return callOpenAiCompatible(
      'https://openrouter.ai/api/v1/chat/completions',
      'OpenRouter',
      trimmedKey,
      safeModel || DEFAULT_OPENROUTER_MODEL,
      prompt,
      imageDataUrls,
      { 'HTTP-Referer': window.location.origin, 'X-Title': 'LET Mastery AI' }
    );
  }
  if (provider === 'openai') {
    return callOpenAiCompatible(
      'https://api.openai.com/v1/chat/completions',
      'OpenAI',
      trimmedKey,
      safeModel,
      prompt,
      imageDataUrls
    );
  }
  throw new Error('Local Demo provider does not make network requests.');
}

/**
 * Local Demo generator: clearly labeled fallback that grounds items from uploaded text keywords
 * and offline verified banks so users can always test the full exam flow with zero API key.
 */
async function generateLocalDemoItems(req: GenerationRequest): Promise<Question[]> {
  const [genEd, profEd, fil, eng] = await Promise.all([
    loadPracticeBankQuestions('genEd'),
    loadPracticeBankQuestions('profEd'),
    loadPracticeBankQuestions('filipinoMajor'),
    loadPracticeBankQuestions('englishMajor'),
  ]);

  let pool: Question[];
  if (req.language === 'Filipino') {
    pool = [...fil, ...genEd.filter((q) => q.language === 'Filipino'), ...profEd];
  } else if (req.subject === 'GenEd') {
    pool = [...genEd, ...profEd];
  } else if (req.subject === 'ProfEd') {
    pool = [...profEd, ...genEd];
  } else if (req.subject === 'Major') {
    pool = req.settings.majorSpecialization.toLowerCase().includes('filipino')
      ? [...fil, ...eng, ...profEd]
      : [...eng, ...fil, ...profEd];
  } else {
    pool = [...profEd, ...genEd, ...eng, ...fil];
  }

  const keywords = (req.sourceText || '')
    .toLowerCase()
    .match(/[a-z]{5,}/g)
    ?.slice(0, 60) ?? [];
  const keywordSet = new Set(keywords);

  const scored = pool.map((q) => {
    let score = 0;
    const blob = `${q.competencyTag} ${q.stem} ${q.rationaleMain}`.toLowerCase();
    for (const kw of keywordSet) {
      if (blob.includes(kw)) score += 1;
    }
    if (q.tier === req.tier) score += 2;
    if (q.language === req.language) score += 2;
    return { q, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const selected = scored.map((s) => s.q);

  const results: Question[] = [];
  for (let i = 0; i < req.itemCount; i++) {
    const template = selected[i % selected.length];
    results.push({
      ...template,
      id: makeId('demo'),
      tier: req.tier,
      subject: req.subject === 'Mixed' ? template.subject : req.subject,
      sourceFileId: req.sourceFileIds[0],
      sourceRef: 'Local Demo Bank',
    });
  }
  return results;
}

export async function generateChunkedExam(req: GenerationRequest): Promise<GenerationResult> {
  const warnings: string[] = [];
  const canCallLive =
    req.settings.aiProvider === 'gemini' ||
    (req.settings.aiProvider !== 'local_demo' && req.settings.aiApiKey.trim().length > 8);

  if (!canCallLive) {
    const totalBatches = Math.max(1, Math.ceil(req.itemCount / CHUNK_SIZE));
    req.onProgress?.({
      currentBatch: 1,
      totalBatches,
      generatedCount: 0,
      targetCount: req.itemCount,
      statusMessage: 'Running Local Demo Mode (offline verified bank)…',
    });
    await new Promise((r) => setTimeout(r, 320));
    const questions = await generateLocalDemoItems(req);
    req.onProgress?.({
      currentBatch: totalBatches,
      totalBatches,
      generatedCount: questions.length,
      targetCount: req.itemCount,
      statusMessage: `Prepared ${questions.length}/${req.itemCount} grounded demo items.`,
    });
    return {
      questions,
      warnings: [
        'Generated in Local Demo Mode using verified offline competencies. Switch to Google Gemini in Settings—or use Paste / Import Exam—for live custom generation.',
      ],
      usedDemoFallback: true,
    };
  }

  const batchSizes: number[] = [];
  let remaining = req.itemCount;
  while (remaining > 0) {
    const size = Math.min(CHUNK_SIZE, remaining);
    batchSizes.push(size);
    remaining -= size;
  }

  const collected: Question[] = [];
  const seenStems: string[] = [];
  const sourceExcerpt = req.sourceText.slice(0, 12000);
  const safeModel = resolveProviderModel(req.settings.aiProvider, req.settings.aiModelName);

  for (let i = 0; i < batchSizes.length; i++) {
    const count = batchSizes[i];
    const prompt = [
      buildSystemPrompt(req.subject, req.tier, req.language, count, seenStems),
      sourceExcerpt ? `\nSOURCE REVIEWER MATERIAL:\n${sourceExcerpt}` : '\nSOURCE: Rely on verified Philippine PRC Enhanced TOS competencies.',
    ].join('\n');

    let success = false;
    let lastError = '';

    for (let attempt = 1; attempt <= MAX_BATCH_ATTEMPTS; attempt++) {
      req.onProgress?.({
        currentBatch: i + 1,
        totalBatches: batchSizes.length,
        generatedCount: collected.length,
        targetCount: req.itemCount,
        statusMessage:
          attempt === 1
            ? `Batch ${i + 1} of ${batchSizes.length} • ${collected.length}/${req.itemCount} items...`
            : `Retrying Batch ${i + 1} of ${batchSizes.length} (retry ${attempt - 1}/2)...`,
      });
      try {
        const raw = await callSelectedProvider(
          req.settings.aiProvider,
          req.settings.aiApiKey.trim(),
          safeModel,
          prompt,
          req.imageDataUrls
        );
        const parsed = parseAndValidateQuestionsJson(raw, {
          subject: req.subject,
          tier: req.tier,
          language: req.language,
          sourceFileId: req.sourceFileIds[0],
        });
        collected.push(...parsed.questions);
        seenStems.push(...parsed.questions.map((q) => q.stem.slice(0, 100)));
        warnings.push(...parsed.warnings);
        success = true;
        break;
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Unexpected provider error.';
        if (attempt < MAX_BATCH_ATTEMPTS) {
          await new Promise((r) => setTimeout(r, attempt * 600));
        }
      }
    }

    if (!success) {
      warnings.push(`Batch ${i + 1} failed after 2 retries: ${lastError}`);
      if (collected.length === 0) {
        throw new Error(lastError);
      }
    }
  }

  req.onProgress?.({
    currentBatch: batchSizes.length,
    totalBatches: batchSizes.length,
    generatedCount: collected.length,
    targetCount: req.itemCount,
    statusMessage: `Completed ${collected.length}/${req.itemCount} items.`,
  });

  return {
    questions: collected.slice(0, req.itemCount),
    warnings,
    usedDemoFallback: false,
  };
}

export async function testAiConnection(settings: UserSettings): Promise<{ ok: boolean; message: string }> {
  const safeModel = resolveProviderModel(settings.aiProvider, settings.aiModelName);
  const trimmedKey = settings.aiApiKey.trim();

  if (settings.aiProvider === 'local_demo') {
    return { ok: true, message: 'Local Demo mode is ready and requires no API key or internet connection.' };
  }
  if (settings.aiProvider === 'gemini') {
    try {
      return await testGeminiViaServer(safeModel, trimmedKey);
    } catch (err) {
      return {
        ok: false,
        message: formatReadableAiError(undefined, err instanceof Error ? err.message : 'Connection failed.', 'Google Gemini', safeModel),
      };
    }
  }
  if (!trimmedKey) {
    const label = settings.aiProvider === 'openrouter' ? 'OpenRouter' : 'OpenAI';
    return { ok: false, message: `Missing or invalid API key for ${label}. Paste your key above first.` };
  }
  try {
    const raw = await callSelectedProvider(
      settings.aiProvider,
      trimmedKey,
      safeModel,
      'Reply strictly with JSON: {"status":"ok"}',
      []
    );
    if (raw) {
      return {
        ok: true,
        message: `Connected to ${settings.aiProvider === 'openrouter' ? 'OpenRouter' : 'OpenAI'} (${safeModel}). Ready for chunked generation.`,
      };
    }
    return { ok: false, message: `Received an empty response from ${settings.aiProvider}. Double-check the model name.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Connection failed.',
    };
  }
}
