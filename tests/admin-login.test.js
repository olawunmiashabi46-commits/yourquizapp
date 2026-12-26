import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost, onRequestDelete } from '../functions/api/admin-login.js';

const env = { ADMIN_PASS_KEY: 'test-admin-pass-key', SUPABASE_URL: 'https://supabase.example.test', SUPABASE_ANON_KEY: 'public-test-key' };
const jwt = payload => `e30.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`;
const makeRequest = ({ key = env.ADMIN_PASS_KEY, token = jwt({ exp: Math.floor(Date.now() / 1000) + 3600 }) } = {}) => new Request('https://preppilot.test/api/admin-login', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ adminKey: key })
});

test('admin login requires the server pass key before auth handoff', async () => {
  const response = await onRequestPost({ request: makeRequest({ key: 'wrong' }), env });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('admin login issues HttpOnly cookie only after Supabase admin-profile verification', async t => {
  const previous = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async input => {
    const url = String(input); calls.push(url);
    if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'admin-auth-id' });
    if (url.includes('/rest/v1/students?')) return Response.json([{ id: 9 }]);
    throw new Error(`Unexpected request: ${url}`);
  };
  t.after(() => { globalThis.fetch = previous; });
  const response = await onRequestPost({ request: makeRequest(), env });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true });
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /pp_admin_session=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Strict/);
  assert.equal(calls.length, 2);
});

test('admin login rejects authenticated users without the designated administrator profile', async t => {
  const previous = globalThis.fetch;
  globalThis.fetch = async input => String(input).endsWith('/auth/v1/user')
    ? Response.json({ id: 'student-auth-id' })
    : Response.json([{ id: 17 }]);
  t.after(() => { globalThis.fetch = previous; });
  const response = await onRequestPost({ request: makeRequest(), env });
  assert.equal(response.status, 403);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('admin logout clears the server session cookie', async () => {
  const response = await onRequestDelete();
  assert.equal(response.status, 204);
  assert.match(response.headers.get('set-cookie'), /pp_admin_session=;/);
  assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
});
