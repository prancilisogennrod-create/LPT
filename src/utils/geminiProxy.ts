export const DEFAULT_GEMINI_MODEL = 'gemini-helium';
export const LIGHT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_OPENROUTER_MODEL = 'openrouter/free';
export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

export const PROVIDER_DEFAULT_MODELS: Record<'gemini' | 'openrouter' | 'openai' | 'local_demo', string> = {
  gemini: DEFAULT_GEMINI_MODEL,
  openrouter: DEFAULT_OPENROUTER_MODEL,
  openai: DEFAULT_OPENAI_MODEL,
  local_demo: 'local-demo-offline',
};

const DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const SAFE_MODEL_NAME_RE = /^[a-z0-9][a-z0-9._:/-]{1,100}$/i;
const MAX_PROMPT_CHARS = 60000;
const MAX_IMAGES = 4;
const MAX_IMAGE_BASE64_CHARS = 8 * 1024 * 1024;
const MAX_API_KEY_CHARS = 256;

export interface ParsedImageData {
  mimeType: string;
  base64: string;
}

export interface ValidatedGenerateRequest {
  model: string;
  prompt: string;
  images: ParsedImageData[];
  apiKeyOverride?: string;
}

export interface GeminiHttpError {
  status: number;
  message: string;
}

/**
 * Resolves a requested model name to a supported Gemini model ID.
 * Falls back to DEFAULT_GEMINI_MODEL for empty strings, non-Gemini names, or retired defaults.
 */
export function normalizeGeminiModel(rawModel?: unknown): string {
  if (typeof rawModel !== 'string') {
    return DEFAULT_GEMINI_MODEL;
  }
  const cleaned = rawModel.trim().toLowerCase();
  if (
    !cleaned ||
    cleaned === 'gemini-2.5-flash' ||
    cleaned.includes('/') ||
    cleaned.startsWith('gpt-') ||
    cleaned === 'local-demo-offline' ||
    DEPRECATED_MODELS.has(cleaned)
  ) {
    return DEFAULT_GEMINI_MODEL;
  }
  if (!/^[a-z0-9][a-z0-9._-]{1,80}$/i.test(cleaned)) {
    return DEFAULT_GEMINI_MODEL;
  }
  return cleaned;
}

/**
 * Ensures the model name matches the selected provider and trims whitespace.
 */
export function resolveProviderModel(
  provider: 'gemini' | 'openrouter' | 'openai' | 'local_demo',
  rawModel?: unknown
): string {
  const cleaned = typeof rawModel === 'string' ? rawModel.trim() : '';
  const lower = cleaned.toLowerCase();

  if (provider === 'local_demo') {
    return PROVIDER_DEFAULT_MODELS.local_demo;
  }
  if (provider === 'gemini') {
    return normalizeGeminiModel(cleaned);
  }
  if (provider === 'openrouter') {
    if (
      !cleaned ||
      !SAFE_MODEL_NAME_RE.test(cleaned) ||
      lower === 'local-demo-offline' ||
      lower === 'gemini-helium' ||
      lower === 'gemini-3.5-flash-lite' ||
      (!cleaned.includes('/') && lower.startsWith('gemini-'))
    ) {
      return DEFAULT_OPENROUTER_MODEL;
    }
    return cleaned;
  }
  // openai
  if (
    !cleaned ||
    !SAFE_MODEL_NAME_RE.test(cleaned) ||
    lower === 'local-demo-offline' ||
    lower.startsWith('gemini-') ||
    lower.startsWith('openrouter/')
  ) {
    return DEFAULT_OPENAI_MODEL;
  }
  return cleaned;
}

/**
 * Safely trims and validates an optional user-provided API key override.
 */
export function sanitizeOptionalApiKey(rawKey: unknown): string | undefined {
  if (typeof rawKey !== 'string') return undefined;
  const trimmed = rawKey.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_API_KEY_CHARS || /[\r\n\0]/.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Extracts and validates a base64 image data URL, stripping the data URL prefix.
 */
export function parseImageDataUrl(rawUrl: unknown): ParsedImageData | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  const match = trimmed.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;

  const mimeType = match[1].toLowerCase().trim();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) return null;

  const base64 = match[2].replace(/\s+/g, '');
  if (!base64 || base64.length > MAX_IMAGE_BASE64_CHARS) return null;

  return { mimeType, base64 };
}

/**
 * Validates the request body for POST /api/gemini/generate.
 */
export function validateGenerateRequest(body: unknown):
  | { ok: true; value: ValidatedGenerateRequest }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const obj = body as Record<string, unknown>;
  if (typeof obj.prompt !== 'string' || obj.prompt.trim().length === 0) {
    return { ok: false, error: 'A non-empty prompt is required.' };
  }
  if (obj.prompt.length > MAX_PROMPT_CHARS) {
    return { ok: false, error: `Prompt exceeds maximum length of ${MAX_PROMPT_CHARS} characters.` };
  }

  const images: ParsedImageData[] = [];
  if (obj.imageDataUrls !== undefined) {
    if (!Array.isArray(obj.imageDataUrls)) {
      return { ok: false, error: 'imageDataUrls must be an array.' };
    }
    for (const candidate of obj.imageDataUrls.slice(0, MAX_IMAGES)) {
      const parsed = parseImageDataUrl(candidate);
      if (parsed) {
        images.push(parsed);
      }
    }
  }

  return {
    ok: true,
    value: {
      model: normalizeGeminiModel(obj.model),
      prompt: obj.prompt.trim(),
      images,
      apiKeyOverride: sanitizeOptionalApiKey(obj.apiKey),
    },
  };
}

/**
 * Formats a provider HTTP/API error into a clean, readable user message without stack traces or keys.
 */
export function formatReadableAiError(
  status: number | undefined,
  rawMessage: string,
  providerLabel: string,
  modelName: string
): string {
  const cleanMsg = String(rawMessage || '').replace(/\s+/g, ' ').trim();
  const upper = cleanMsg.toUpperCase();

  if (
    (status === 403 || upper.includes('403')) &&
    (upper.includes('FREE TIER IS NOT AVAILABLE') || upper.includes('BILLING'))
  ) {
    return 'Free tier is not available for the attached AI Studio project. Enter your own Gemini API key in Settings, enable billing in Settings > Secrets, or switch to OpenRouter (openrouter/free).';
  }
  if (
    status === 401 ||
    status === 403 ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('INVALID API KEY') ||
    upper.includes('UNAUTHORIZED')
  ) {
    return `Missing or invalid API key for ${providerLabel} (wait ~1 minute if you just created the key).`;
  }
  if (status === 404 || upper.includes('NOT_FOUND')) {
    const suggestion =
      providerLabel.toLowerCase().includes('openrouter')
        ? DEFAULT_OPENROUTER_MODEL
        : providerLabel.toLowerCase().includes('gemini')
          ? DEFAULT_GEMINI_MODEL
          : DEFAULT_OPENAI_MODEL;
    return `Model "${modelName}" is invalid for ${providerLabel}. Try "${suggestion}".`;
  }
  if (status === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('RATE LIMIT') || upper.includes('QUOTA')) {
    const lighterHint = providerLabel.toLowerCase().includes('gemini')
      ? ` or switch to "${LIGHT_GEMINI_MODEL}"`
      : providerLabel.toLowerCase().includes('openrouter')
        ? ` or switch to "${DEFAULT_OPENROUTER_MODEL}"`
        : '';
    return `Free-tier rate/daily limit reached for ${providerLabel} — wait, retry${lighterHint}.`;
  }
  if (
    upper.includes('FAILED TO FETCH') ||
    upper.includes('NETWORKERROR') ||
    upper.includes('ECONNREFUSED') ||
    upper.includes('ENOTFOUND') ||
    upper.includes('FETCH FAILED')
  ) {
    return 'Connection blocked or no internet. Check your network and try again.';
  }
  return cleanMsg.slice(0, 220) || `${providerLabel} request failed.`;
}

/**
 * Maps upstream Gemini SDK errors into clear HTTP statuses and messages without exposing secrets.
 */
export function mapGeminiError(err: unknown, modelName = DEFAULT_GEMINI_MODEL): GeminiHttpError {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'object' &&
          err !== null &&
          'message' in err &&
          typeof (err as { message?: unknown }).message === 'string'
        ? (err as { message: string }).message
        : String(err ?? 'Unexpected Gemini API error.');
  const statusCandidate =
    typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;

  const upper = rawMessage.toUpperCase();
  const formatted = formatReadableAiError(statusCandidate, rawMessage, 'Google Gemini', modelName);

  if (statusCandidate === 401 || statusCandidate === 403 || upper.includes('PERMISSION_DENIED') || upper.includes('API_KEY_INVALID')) {
    return { status: statusCandidate === 401 ? 401 : 403, message: formatted };
  }
  if (statusCandidate === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
    return { status: 429, message: formatted };
  }
  if (statusCandidate === 404 || upper.includes('NOT_FOUND')) {
    return { status: 404, message: formatted };
  }
  if (statusCandidate && statusCandidate >= 400 && statusCandidate < 500) {
    return { status: statusCandidate, message: formatted };
  }

  return { status: 502, message: formatted };
}
