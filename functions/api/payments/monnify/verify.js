import { applyVerifiedPayment, getAccount, json, requireUser } from '../../../_lib/monnify.js';

export async function onRequestPost({ request, env }) {
  try {
    const user = await requireUser(request, env);
    const account = await getAccount(env, user);
    const body = await request.json().catch(() => ({}));
    const paymentReference = String(body.paymentReference || '');
    if (!/^PREPPILOT-[0-9a-f-]{36}$/i.test(paymentReference)) return json({ success: false, message: 'Invalid payment reference.' }, 400);

    // Verify with Monnify, then make sure this signed-in account owns the order
    // before applying the verified plan through the idempotent database RPC.
    const { transaction } = await verifyAndApplyGuarded(env, paymentReference, account);
    const applied = await applyVerifiedPayment(env, transaction);
    return json({ success: true, result: applied?.result || applied, planExpiresAt: applied?.expires_at || null });
  } catch (error) {
    const message = error.message || 'Unable to verify payment.';
    const status = /sign in|session|verify your email/i.test(message) ? 401 :
      /does not belong|invalid payment reference|not confirmed|expected amount/i.test(message) ? 400 : 502;
    return json({ success: false, message }, status);
  }
}

async function verifyAndApplyGuarded(env, reference, account) {
  // Use the shared verification path but guard the Monnify metadata against the
  // currently authenticated profile before applying access.
  const base = (env.MONNIFY_BASE_URL || 'https://sandbox.monnify.com').replace(/\/$/, '');
  const basic = btoa(`${env.MONNIFY_API_KEY}:${env.MONNIFY_SECRET_KEY}`);
  const authRes = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { Authorization: `Basic ${basic}` } });
  const auth = await authRes.json().catch(() => null);
  const token = auth?.responseBody?.accessToken;
  if (!authRes.ok || !auth?.requestSuccessful || !token) throw new Error('Could not authenticate with Monnify.');
  const url = new URL(`${base}/api/v2/merchant/transactions/query`);
  url.searchParams.set('paymentReference', reference);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => null);
  const transaction = data?.responseBody;
  if (!res.ok || !data?.requestSuccessful || !transaction) throw new Error('Monnify could not verify this transaction.');
  const meta = transaction.metaData || transaction.metadata || {};
  if (meta.app !== 'preppilot' || String(meta.accountId) !== String(account.profile.id) || meta.accountType !== account.type) {
    throw new Error('This payment does not belong to the signed-in account.');
  }
  return { transaction };
}
