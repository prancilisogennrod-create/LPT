import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_GEMINI_MODEL,
  mapGeminiError,
  normalizeGeminiModel,
  sanitizeOptionalApiKey,
  validateGenerateRequest,
} from './src/utils/geminiProxy.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

let cachedBuiltinClient: GoogleGenAI | null = null;
let cachedBuiltinKey: string | undefined;

function getBuiltinGeminiKey(): string | undefined {
  return sanitizeOptionalApiKey(process.env.GEMINI_API_KEY) ?? sanitizeOptionalApiKey(process.env.API_KEY);
}

function resolveGeminiClient(apiKeyOverride?: unknown): { client: GoogleGenAI; source: 'custom' | 'builtin' } | null {
  const override = sanitizeOptionalApiKey(apiKeyOverride);
  if (override) {
    return {
      client: new GoogleGenAI({
        apiKey: override,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      }),
      source: 'custom',
    };
  }

  const builtinKey = getBuiltinGeminiKey();
  if (!builtinKey) return null;

  if (!cachedBuiltinClient || cachedBuiltinKey !== builtinKey) {
    cachedBuiltinClient = new GoogleGenAI({
      apiKey: builtinKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedBuiltinKey = builtinKey;
  }
  return { client: cachedBuiltinClient, source: 'builtin' };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/gemini/status', (_req: Request, res: Response) => {
    const builtinAvailable = Boolean(getBuiltinGeminiKey());
    res.json({
      builtinAvailable,
      source: builtinAvailable ? 'builtin' : 'none',
      defaultModel: DEFAULT_GEMINI_MODEL,
    });
  });

  app.post('/api/gemini/test', async (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as { model?: unknown; apiKey?: unknown }) : {};
    const resolved = resolveGeminiClient(body.apiKey);
    if (!resolved) {
      res.status(503).json({
        ok: false,
        message: 'No Gemini API key found on the server or in Settings. Add one in Settings > Secrets or paste an optional Gemini key.',
      });
      return;
    }

    const model = normalizeGeminiModel(body.model);

    try {
      const interaction = await resolved.client.interactions.create({
        model,
        input: 'Reply strictly with JSON: {"status":"ok"}',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
      });
      const text = interaction.output_text?.trim() ?? '';
      if (!text) {
        res.status(502).json({
          ok: false,
          message: `Received an empty response from Google Gemini (${model}). Double-check the model name.`,
        });
        return;
      }
      const sourceLabel =
        resolved.source === 'builtin'
          ? 'Connected via AI Studio built-in Gemini'
          : 'Connected using custom Gemini API key';
      res.json({
        ok: true,
        model,
        source: resolved.source,
        message: `${sourceLabel} (${model}). Ready for chunked generation.`,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, model);
      res.status(mapped.status).json({
        ok: false,
        message: mapped.message,
      });
    }
  });

  app.post('/api/gemini/generate', async (req: Request, res: Response) => {
    const validated = validateGenerateRequest(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const { model, prompt, images, apiKeyOverride } = validated.value;
    const resolved = resolveGeminiClient(apiKeyOverride);
    if (!resolved) {
      res.status(503).json({
        error: 'No Gemini API key found on the server or in Settings. Add one in Settings > Secrets or paste an optional Gemini key.',
      });
      return;
    }

    const input =
      images.length > 0
        ? [
            { type: 'text' as const, text: prompt },
            ...images.map((img) => ({
              type: 'image' as const,
              mime_type: img.mimeType,
              data: img.base64,
            })),
          ]
        : prompt;

    try {
      const interaction = await resolved.client.interactions.create({
        model,
        input,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
      });
      const text = interaction.output_text ?? '';
      if (!text.trim()) {
        res.status(502).json({
          error: 'Gemini returned an empty response. Please try again.',
        });
        return;
      }
      res.json({ text, model, source: resolved.source });
    } catch (err) {
      const mapped = mapGeminiError(err, model);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const status =
      typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 400;
    const message = status === 413 ? 'Uploaded request payload is too large.' : 'Invalid request payload.';
    res.status(status).json({ error: message });
  });

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

void startServer();
