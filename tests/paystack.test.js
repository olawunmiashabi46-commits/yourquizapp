import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, webcrypto } from 'node:crypto';
import { onRequestPost as initialize } from '../functions/api/payments/paystack/initialize.js';
import { onRequestPost as verify } from '../functions/api/payments/paystack/verify.js';
import { onRequestPost as webhook } from '../functions/api/payments/paystack/webhook.js';
import { verifyPaystackWebhookSignature } from '../functions/_lib/paystack.js';

globalThis.crypto ??= webcrypto;
const user = { id: 'auth-user-1', email: 'student@example.test', email_confirmed_at: '2026-01-01T00:00:00Z' };
const profile = { id: 'student-row-1', email: user.email, name: 'Test Student', plan: 'free', plan_expires_at: null };
const env = {
  SUPABASE_URL: 'https://supabase.example.test', SUPABASE_ANON_KEY: 'public-test-key', SUPABASE_SERVICE_ROLE_KEY: 'service-test-key',
  PAYSTACK_SECRET_KEY: 'sk_test_local_only', PAYSTACK_PUBLIC_KEY: 'pk_test_local_only', PAYSTACK_WEBHOOK_SECRET: 'whsec_local_only'
};
const authRequest = (path, data) => new Request(`https://preppilot.test${path}`, {
  method: 'POST', headers: { Authorization: 'Bearer session-test', 'Content-Type': 'application/json' }, body: JSON.stringify(data)
});
function paystackSuccess(reference, metadata) {
  return { status: true, message: 'Verification successful', data: {
    id: 987654321, domain: 'test', status: 'success', reference, amount: 500000, currency: 'NGN',
    paid_at: '2026-12-15T12:00:00.000Z', customer: { email: user.email }, metadata
  } };
}
function mockBackend(t, options = {}) {
  const previous = globalThis.fetch;
  let attempt = null, initPayload = null, rpcCalls = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input); const method = init.method || 'GET';
    if (url.endsWith('/auth/v1/user')) return Response.json(user);
    if (url.includes('/rest/v1/students?')) return Response.json([profile]);
    if (url.includes('/rest/v1/educators?')) return Response.json([]);
    if (url.includes('/rest/v1/paystack_payment_attempts')) {
      const parsed = new URL(url); const body = init.body ? JSON.parse(init.body) : null;
      if (method === 'POST') { attempt = body; return new Response(null, { status: 201 }); }
      if (method === 'GET') return Response.json(attempt ? [attempt] : []);
      if (method === 'PATCH') {
        if (parsed.searchParams.has('status')) {
          const expected = parsed.searchParams.get('status').replace(/^eq\./, '');
          if (!attempt || attempt.status !== expected) return Response.json([]);
        }
        if (body) attempt = { ...attempt, ...body };
        return init.headers?.Prefer === 'return=representation' ? Response.json(attempt ? [attempt] : []) : new Response(null, { status: 204 });
      }
    }
    if (url === 'https://api.paystack.co/transaction/initialize') {
      initPayload = JSON.parse(init.body);
      return Response.json({ status: true, data: { authorization_url: 'https://checkout.paystack.com/local-test', reference: initPayload.reference } });
    }
    if (url.includes('api.paystack.co/transaction/verify/')) return Response.json(options.verification || paystackSuccess(attempt?.reference, initPayload?.metadata));
    if (url.endsWith('/rest/v1/rpc/apply_payment')) { rpcCalls++; return Response.json({ success: true, expires_at: '2027-02-15T00:00:00Z' }); }
    throw new Error(`Unexpected mocked request ${method} ${url}`);
  };
  t.after(() => { globalThis.fetch = previous; });
  return { get attempt() { return attempt; }, get initPayload() { return initPayload; }, get rpcCalls() { return rpcCalls; } };
}

test('initialize creates a server-priced Test Mode checkout and records the attempt', async t => {
  const backend = mockBackend(t);
  const response = await initialize({ request: authRequest('/api/payments/paystack/initialize', { planCode: 'student_premium', amount: 1 }), env });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(result.mode, 'test');
  assert.match(result.checkoutUrl, /^https:\/\/checkout\.paystack\.com/);
  assert.equal(backend.attempt.amount_kobo, 500000);
  assert.equal(backend.attempt.status, 'initialized');
  assert.equal(backend.initPayload.amount, '500000');
  assert.equal(backend.initPayload.currency, 'NGN');
  assert.equal(backend.initPayload.metadata.accountId, profile.id);
  assert.equal(JSON.stringify(result).includes(env.PAYSTACK_SECRET_KEY), false);
});

test('only a matching verified successful transaction activates Premium via existing RPC', async t => {
  const backend = mockBackend(t);
  const started = await initialize({ request: authRequest('/api/payments/paystack/initialize', { planCode: 'student_premium' }), env });
  const { reference } = await started.json();
  const transaction = paystackSuccess(reference, backend.initPayload.metadata);
  const secondBackend = backend;
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    if (String(input).includes('api.paystack.co/transaction/verify/')) return Response.json(transaction);
    return original(input, init);
  };
  const response = await verify({ request: authRequest('/api/payments/paystack/verify', { reference }), env });
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.equal(result.success, true);
  assert.equal(secondBackend.rpcCalls, 1);
  assert.equal(secondBackend.attempt.status, 'success');
});

test('a failed Paystack verification never calls subscription activation RPC', async t => {
  const backend = mockBackend(t);
  const started = await initialize({ request: authRequest('/api/payments/paystack/initialize', { planCode: 'student_premium' }), env });
  const { reference } = await started.json();
  const transaction = paystackSuccess(reference, backend.initPayload.metadata);
  transaction.data.status = 'failed';
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => String(input).includes('api.paystack.co/transaction/verify/') ? Response.json(transaction) : original(input, init);
  const response = await verify({ request: authRequest('/api/payments/paystack/verify', { reference }), env });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.success, false);
  assert.equal(result.status, 'failed');
  assert.equal(backend.rpcCalls, 0);
  assert.equal(backend.attempt.status, 'failed');
});

test('webhook signature validates exact raw body, signing timestamp and key', async () => {
  const raw = new TextEncoder().encode('{"event":"charge.success"}');
  const now = 1900000000;
  const hex = createHmac('sha512', env.PAYSTACK_WEBHOOK_SECRET).update(`${now}.`).update(raw).digest('hex');
  const headers = new Headers({ 'Paystack-Signature': `t=${now},v1=whk_test:${hex}` });
  assert.equal(await verifyPaystackWebhookSignature(raw, headers, env, now), true);
  assert.equal(await verifyPaystackWebhookSignature(new TextEncoder().encode('{}'), headers, env, now), false);
  assert.equal(await verifyPaystackWebhookSignature(raw, headers, env, now + 301), false);
});

test('webhook rejects unsigned requests before processing event data', async t => {
  const previous = globalThis.fetch; let called = false;
  globalThis.fetch = async () => { called = true; throw new Error('should not call backend without a signature'); };
  t.after(() => { globalThis.fetch = previous; });
  const request = new Request('https://preppilot.test/api/payments/paystack/webhook', { method: 'POST', body: '{"event":"charge.success"}' });
  const response = await webhook({ request, env: { ...env, PAYSTACK_WEBHOOK_SECRET: undefined, PAYSTACK_SECRET_KEY: undefined } });
  assert.equal(response.status, 503);
  assert.equal(called, false);
});
