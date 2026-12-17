import { getAccount, json, requireUser, verifyAndApply } from '../../../_lib/flutterwave.js';

export async function onRequestPost({ request, env }) {
  try {
    const user = await requireUser(request, env);
    const account = await getAccount(env, user);
    const body = await request.json().catch(() => ({}));
    const txId = String(body.transactionId || '');
    const txRef = String(body.txRef || '');
    if (!/^\d{1,20}$/.test(txId) || !/^PREPPILOT-[0-9a-f-]{36}$/i.test(txRef)) return json({ success: false, message: 'Invalid transaction details.' }, 400);
    const { result } = await verifyAndApply(env, txId, txRef, account);
    return json({ success: true, result, planExpiresAt: result?.expires_at || null });
  } catch (error) {
    const message = error.message || 'Unable to verify payment.';
    const status = /sign in|session|verify your email/i.test(message) ? 401 :
      /does not belong|invalid transaction|not confirmed|expected plan|expected amount/i.test(message) ? 400 : 502;
    return json({ success: false, message }, status);
  }
}
