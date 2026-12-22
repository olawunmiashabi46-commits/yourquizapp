import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/tutor.js';
import { onRequest as pageMiddleware } from '../functions/_middleware.js';

const env = { SUPABASE_URL: 'https://supabase.example.test', SUPABASE_ANON_KEY: 'public-test-key', OPENAI_API_KEY: 'server-only-test-key', OPENAI_MODEL: 'test-model' };
function request() {
  return new Request('https://preppilot.test/api/tutor', {
    method: 'POST', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Explain photosynthesis simply.' }] })
  });
}
function mockTutor(t, upstream) {
  const previous = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'student-auth-id' });
    if (url.includes('/rest/v1/students?')) return Response.json([{ plan: 'premium', plan_expires_at: null }]);
    if (url === 'https://api.openai.com/v1/responses') return upstream();
    throw new Error(`Unexpected request ${url}`);
  };
  t.after(() => { globalThis.fetch = previous; });
}

test('tutor returns model-generated reply for authenticated Premium student', async t => {
  mockTutor(t, () => Response.json({ output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Plants use light to make food.' }] }] }));
  const response = await onRequestPost({ request: request(), env });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).reply, 'Plants use light to make food.');
});

test('tutor distinguishes provider quota exhaustion from transient rate limiting', async t => {
  mockTutor(t, () => Response.json({ error: { code: 'insufficient_quota', message: 'quota exceeded' } }, { status: 429 }));
  const response = await onRequestPost({ request: request(), env });
  const result = await response.json();
  assert.equal(response.status, 503);
  assert.equal(result.code, 'AI_QUOTA_EXCEEDED');
  assert.equal(JSON.stringify(result).includes(env.OPENAI_API_KEY), false);
});

test('tutor reports transient provider rate limiting separately', async t => {
  mockTutor(t, () => Response.json({ error: { code: 'rate_limit_exceeded' } }, { status: 429 }));
  const response = await onRequestPost({ request: request(), env });
  assert.equal(response.status, 429);
  assert.equal((await response.json()).code, 'AI_RATE_LIMITED');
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
