import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/tutor.js';
import { onRequest as pageMiddleware } from '../functions/_middleware.js';

const baseEnv = {
  SUPABASE_URL: 'https://supabase.example.test', SUPABASE_ANON_KEY: 'public-test-key',
  AI_PROVIDER: 'gemini', GEMINI_MODEL: 'gemini-3.5-flash-lite', GEMINI_API_KEY: 'server-only-test-key'
};
function request(messages = [{ role: 'user', content: 'Explain photosynthesis simply.' }]) {
  return new Request('https://preppilot.test/api/tutor', {
    method: 'POST', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages })
  });
}
function mockBackend(t, { plan = 'premium', premiumResponse, upstream } = {}) {
  const previous = globalThis.fetch;
  let providerCalls = 0;
  let captured = null;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'student-auth-id' });
    if (url.includes('/rest/v1/students?')) return premiumResponse || Response.json([{ plan, plan_expires_at: null }]);
    if (url.includes('generativelanguage.googleapis.com')) {
      providerCalls++;
      captured = { url, init, body: JSON.parse(init.body) };
      return upstream ? upstream() : Response.json({ candidates: [{ content: { parts: [{ text: 'Plants use light to make food.' }] } }] });
    }
    if (url.includes('api.openai.com')) throw new Error('OpenAI must never be called by the Gemini configuration');
    throw new Error(`Unexpected request ${init.method || 'GET'} ${url}`);
  };
  t.after(() => { globalThis.fetch = previous; });
  return { get providerCalls() { return providerCalls; }, get captured() { return captured; } };
}

test('active Premium tutor sends Gemini GenerateContent request and returns a generated answer', async t => {
  const backend = mockBackend(t);
  const response = await onRequestPost({ request: request([
    { role: 'assistant', content: 'Local welcome; do not send this.' },
    { role: 'user', content: 'Explain photosynthesis simply.' }
  ]), env: baseEnv });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.reply, 'Plants use light to make food.');
  assert.equal(result.provider, 'gemini');
  assert.equal(result.model, 'gemini-3.5-flash-lite');
  assert.match(backend.captured.url, /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.5-flash-lite:generateContent/);
  assert.equal(new URL(backend.captured.url).search, '');
  assert.equal(backend.captured.init.headers['x-goog-api-key'], baseEnv.GEMINI_API_KEY);
  assert.equal(backend.captured.body.contents[0].role, 'user');
  assert.equal(backend.captured.body.contents[0].parts[0].text, 'Explain photosynthesis simply.');
  assert.equal(JSON.stringify(result).includes(baseEnv.GEMINI_API_KEY), false);
});

test('non-Premium students are rejected server-side before the AI provider is called', async t => {
  const backend = mockBackend(t, { plan: 'free' });
  const response = await onRequestPost({ request: request(), env: baseEnv });
  const result = await response.json();
  assert.equal(response.status, 403);
  assert.equal(result.code, 'PREMIUM_REQUIRED');
  assert.equal(backend.providerCalls, 0);
});

test('Gemini rate limit or free-tier project quota returns a specific non-billing error', async t => {
  const backend = mockBackend(t, { upstream: () => Response.json({ error: { status: 'RESOURCE_EXHAUSTED' } }, { status: 429 }) });
  const response = await onRequestPost({ request: request(), env: baseEnv });
  const result = await response.json();
  assert.equal(response.status, 429);
  assert.equal(result.code, 'AI_RATE_LIMITED');
  assert.match(result.error, /Google AI Studio/);
  assert.equal(backend.providerCalls, 1);
});

test('invalid Gemini key is reported safely and never leaks provider credentials', async t => {
  mockBackend(t, { upstream: () => Response.json({ error: { status: 'PERMISSION_DENIED' } }, { status: 403 }) });
  const response = await onRequestPost({ request: request(), env: baseEnv });
  const result = await response.json();
  assert.equal(response.status, 503);
  assert.equal(result.code, 'AI_PROVIDER_AUTH');
  assert.equal(JSON.stringify(result).includes(baseEnv.GEMINI_API_KEY), false);
});

test('Gemini upstream outage is surfaced as a temporary provider outage', async t => {
  mockBackend(t, { upstream: () => Response.json({ error: { status: 'UNAVAILABLE' } }, { status: 503 }) });
  const response = await onRequestPost({ request: request(), env: baseEnv });
  const result = await response.json();
  assert.equal(response.status, 502);
  assert.equal(result.code, 'AI_PROVIDER_UNAVAILABLE');
});

test('provider can be changed only by explicit server config; no implicit OpenAI fallback', async t => {
  const backend = mockBackend(t);
  const response = await onRequestPost({ request: request(), env: { ...baseEnv, AI_PROVIDER: 'openai', OPENAI_API_KEY: 'must-not-be-used' } });
  const result = await response.json();
  assert.equal(response.status, 503);
  assert.equal(result.code, 'AI_PROVIDER_UNSUPPORTED');
  assert.equal(backend.providerCalls, 0);
});

test('dedicated tutor workspace is protected as a student page and preserves its Cloudflare return path', async () => {
  const response = await pageMiddleware({
    request: new Request('https://preppilot.test/tutor.html?subject=biology'),
    env: { SUPABASE_URL: 'https://supabase.example.test', SUPABASE_ANON_KEY: 'public-test-key' },
    next: async () => new Response('ok')
  });
  assert.equal(response.status, 302);
  assert.match(response.headers.get('Location'), /login\.html\?next=%2Ftutor\.html%3Fsubject%3Dbiology/);
});
