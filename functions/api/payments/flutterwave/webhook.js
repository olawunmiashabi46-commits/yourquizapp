import { json, verifyWebhookAndApply } from '../../../_lib/flutterwave.js';

function constantTimeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

export async function onRequestPost({ request, env }) {
  const expected = env.FLW_SECRET_HASH;
  const received = request.headers.get('verif-hash') || '';
  if (!expected || !constantTimeEqual(received, expected)) return json({ received: false }, 401);

  const event = await request.json().catch(() => null);
  const txId = String(event?.data?.id || '');
  if (!/^\d{1,20}$/.test(txId)) return json({ received: true, ignored: true });

  try {
    await verifyWebhookAndApply(env, txId);
    return json({ received: true });
  } catch (error) {
    console.error('Flutterwave webhook processing failed:', error.message);
    // A non-200 response allows configured Flutterwave retries.
    return json({ received: false }, 500);
  }
}
