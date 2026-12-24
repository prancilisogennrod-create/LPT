import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENROUTER_MODEL,
  formatReadableAiError,
  mapGeminiError,
  normalizeGeminiModel,
  parseImageDataUrl,
  resolveProviderModel,
  sanitizeOptionalApiKey,
  validateGenerateRequest,
} from './geminiProxy.ts';

test('normalizeGeminiModel maps empty, legacy, mismatched, and deprecated models to default', () => {
  assert.equal(normalizeGeminiModel(undefined), DEFAULT_GEMINI_MODEL);
  assert.equal(normalizeGeminiModel(''), DEFAULT_GEMINI_MODEL);
  assert.equal(normalizeGeminiModel('gemini-2.5-flash'), DEFAULT_GEMINI_MODEL);
  assert.equal(normalizeGeminiModel('openrouter/free'), DEFAULT_GEMINI_MODEL);
  assert.equal(normalizeGeminiModel('gpt-4o-mini'), DEFAULT_GEMINI_MODEL);
  assert.equal(normalizeGeminiModel('gemini-1.5-flash'), DEFAULT_GEMINI_MODEL);
  assert.equal(normalizeGeminiModel('gemini-2.0-pro'), DEFAULT_GEMINI_MODEL);
  assert.equal(normalizeGeminiModel('invalid/model name!'), DEFAULT_GEMINI_MODEL);
});

test('resolveProviderModel keeps provider and model safely matched', () => {
  assert.equal(resolveProviderModel('gemini', 'openrouter/free'), DEFAULT_GEMINI_MODEL);
  assert.equal(resolveProviderModel('gemini', '  gemini-3.5-flash-lite  '), 'gemini-3.5-flash-lite');
  assert.equal(resolveProviderModel('openrouter', 'gemini-helium'), DEFAULT_OPENROUTER_MODEL);
  assert.equal(resolveProviderModel('openrouter', 'gemini-3.5-flash-lite'), DEFAULT_OPENROUTER_MODEL);
  assert.equal(resolveProviderModel('openrouter', '  openai/gpt-4o-mini '), 'openai/gpt-4o-mini');
  assert.equal(resolveProviderModel('openai', 'gemini-helium'), 'gpt-4o-mini');
  assert.equal(resolveProviderModel('local_demo', 'gemini-helium'), 'local-demo-offline');
});

test('sanitizeOptionalApiKey trims and rejects invalid values', () => {
  assert.equal(sanitizeOptionalApiKey('   '), undefined);
  assert.equal(sanitizeOptionalApiKey('  my-key-123  '), 'my-key-123');
  assert.equal(sanitizeOptionalApiKey('bad\nkey'), undefined);
});

test('parseImageDataUrl accepts valid image data URLs and rejects invalid ones', () => {
  const valid = parseImageDataUrl('data:image/png;base64,iVBORw0KGgo=');
  assert.deepEqual(valid, { mimeType: 'image/png', base64: 'iVBORw0KGgo=' });

  assert.equal(parseImageDataUrl('data:text/html;base64,PGh0bWw+'), null);
  assert.equal(parseImageDataUrl('https://example.com/photo.png'), null);
  assert.equal(parseImageDataUrl('not-a-data-url'), null);
});

test('validateGenerateRequest enforces required prompt, caps images at 4, and extracts optional apiKey', () => {
  assert.equal(validateGenerateRequest(null).ok, false);
  assert.equal(validateGenerateRequest({ prompt: '   ' }).ok, false);

  const manyImages = Array.from({ length: 6 }, () => 'data:image/jpeg;base64,AAAA');
  const result = validateGenerateRequest({
    model: 'gemini-2.5-flash',
    prompt: 'Generate 5 questions.',
    imageDataUrls: [...manyImages, 'data:text/plain;base64,BBBB'],
    apiKey: '  user-override-key  ',
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.model, DEFAULT_GEMINI_MODEL);
    assert.equal(result.value.prompt, 'Generate 5 questions.');
    assert.equal(result.value.images.length, 4);
    assert.equal(result.value.apiKeyOverride, 'user-override-key');
  }
});

test('mapGeminiError and formatReadableAiError produce actionable messages', () => {
  const billingErr = mapGeminiError({
    status: 403,
    message: '403 The Gemini API free tier is not available for this project. Set up billing.',
  });
  assert.equal(billingErr.status, 403);
  assert.match(billingErr.message, /free tier is not available/i);

  assert.equal(mapGeminiError({ status: 401, message: 'Unauthorized' }).status, 401);
  assert.match(formatReadableAiError(404, 'Not found', 'OpenRouter', 'gemini-helium'), /openrouter\/free/i);
  assert.match(formatReadableAiError(429, 'Quota exceeded', 'Google Gemini', 'gemini-helium'), /gemini-3\.5-flash-lite/i);
  assert.match(formatReadableAiError(undefined, 'Failed to fetch', 'Google Gemini', 'gemini-helium'), /no internet/i);
});
