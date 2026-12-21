import { json, processPaystackWebhook, verifyPaystackWebhookSignature } from '../../../_lib/paystack.js';

export async function onRequestPost({ request, env }) {
  const rawBody = new Uint8Array(await request.arrayBuffer());
  const legacyHeader = request.headers.get('x-paystack-signature');
  if (!env.PAYSTACK_WEBHOOK_SECRET && !(legacyHeader && env.PAYSTACK_SECRET_KEY)) {
    return json({ received: false, message: 'Paystack webhook signature verification is not configured.' }, 503);
  }
  let valid = false;
  try { valid = await verifyPaystackWebhookSignature(rawBody, request.headers, env); }
  catch (error) { console.error('Paystack webhook signature check failed.'); }
  if (!valid) return json({ received: false }, 401);

  let event;
  try { event = JSON.parse(new TextDecoder().decode(rawBody)); }
  catch { return json({ received: false }, 400); }
  if (!['charge.success', 'charge.failed'].includes(event?.event)) return json({ received: true, ignored: true });

  try {
    const outcome = await processPaystackWebhook(env, event);
    return json({ received: true, ...outcome });
  } catch (error) {
    console.error('Paystack webhook processing failed:', error.message);
    // Non-2xx lets Paystack retry; the stored reference and payment RPC are idempotency gates.
    return json({ received: false }, 500);
  }
}
