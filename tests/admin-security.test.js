import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest as pageMiddleware } from '../functions/_middleware.js';

const env = { SUPABASE_URL: 'https://supabase.example.test', SUPABASE_ANON_KEY: 'public-test-key' };
const page = path => new Request(`https://preppilot.test${path}`);

test('admin HTML direct request redirects to the separate admin sign-in without a session', async () => {
  const response = await pageMiddleware({ request: page('/admin.html'), env, next: () => new Response('served') });
  assert.equal(response.status, 302);
  assert.match(response.headers.get('location'), /admin-login\.html/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('admin HTML requires a valid Supabase user and the designated admin profile', async t => {
  const previous = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async input => {
    const url = String(input); calls.push(url);
    if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'admin-auth-id' });
    if (url.includes('/rest/v1/students?')) return Response.json([{ id: 9 }]);
    throw new Error(`Unexpected request: ${url}`);
  };
  t.after(() => { globalThis.fetch = previous; });
  const request = new Request('https://preppilot.test/admin-reports.html', { headers: { Cookie: 'pp_admin_session=valid-token' } });
  let served = false;
  const response = await pageMiddleware({ request, env, next: () => { served = true; return new Response('served'); } });
  assert.equal(response.status, 200);
  assert.equal(served, true);
  assert.equal(calls.length, 2);
  assert.match(calls[1], /id=eq\.9/);
  assert.match(calls[1], /auth_id=eq\.admin-auth-id/);
});

test('non-admin authenticated user is denied a direct admin page request', async t => {
  const previous = globalThis.fetch;
  globalThis.fetch = async input => String(input).endsWith('/auth/v1/user')
    ? Response.json({ id: 'student-auth-id' })
    : Response.json([{ id: 12 }]);
  t.after(() => { globalThis.fetch = previous; });
  const request = new Request('https://preppilot.test/admin.html', { headers: { Cookie: 'pp_admin_session=student-token' } });
  let served = false;
  const response = await pageMiddleware({ request, env, next: () => { served = true; return new Response('served'); } });
  assert.equal(response.status, 403);
  assert.equal(served, false);
});
