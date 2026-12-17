import { applyVerifiedPayment, json, verifyWebhookSignature } from '../../../_lib/monnify.js';

export async function onRequestPost({ request, env }) {
  const rawBody = await request.text();
  const signature = request.headers.get('monnify-signature') || '';
  const production = (env.MONNIFY_BASE_URL || '').includes('api.monnify.com');

  // Production webhooks must have a valid HMAC. Sandbox notifications omit the
  // signature, but are still independently verified against Monnify's API.
  if (production && !(await verifyWebhookSignature(rawBody, signature, env.MONNIFY_SECRET_KEY))) {
    return json({ received: false }, 401);
  }

  let event;
  try { event = JSON.parse(rawBody); } catch { return json({ received: false }, 400); }
  if (event?.eventType !== 'SUCCESSFUL_TRANSACTION') return json({ received: true, ignored: true });

  const eventData = event.eventData || {};
  const paymentReference = String(eventData.paymentReference || '');
  if (!/^PREPPILOT-[0-9a-f-]{36}$/i.test(paymentReference)) return json({ received: true, ignored: true });

  try {
    const base = (env.MONNIFY_BASE_URL || 'https://sandbox.monnify.com').replace(/\/$/, '');
    const basic = btoa(`${env.MONNIFY_API_KEY}:${env.MONNIFY_SECRET_KEY}`);
    const authRes = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { Authorization: `Basic ${basic}` } });
    const auth = await authRes.json().catch(() => null);
    const token = auth?.responseBody?.accessToken;
    if (!authRes.ok || !auth?.requestSuccessful || !token) throw new Error('Could not authenticate with Monnify.');
    const query = new URL(`${base}/api/v2/merchant/transactions/query`);
    query.searchParams.set('paymentReference', paymentReference);
    const verifyRes = await fetch(query, { headers: { Authorization: `Bearer ${token}` } });
    const verified = await verifyRes.json().catch(() => null);
    if (!verifyRes.ok || !verified?.requestSuccessful || !verified?.responseBody) throw new Error('Monnify verification failed.');
    const tx = verified.responseBody;
    if (tx.paymentReference !== paymentReference) throw new Error('Payment reference mismatch.');
    await applyVerifiedPayment(env, tx); // Database RPC is idempotent; webhook retries are safe.
    return json({ received: true });
  } catch (error) {
    console.error('Monnify webhook processing failed:', error.message);
    // 500 asks Monnify to retry; never acknowledge a payment we failed to apply.
    return json({ received: false }, 500);
  }
}
