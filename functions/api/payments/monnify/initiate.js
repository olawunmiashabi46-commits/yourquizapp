import { getAccount, initializeTransaction, json, requireUser } from '../../../_lib/monnify.js';

export async function onRequestPost({ request, env }) {
  try {
    const user = await requireUser(request, env);
    const account = await getAccount(env, user);
    account.user = user;
    const body = await request.json().catch(() => ({}));
    const planCode = body.planCode;
    const payment = await initializeTransaction(env, account, planCode, request.url);
    return json({ success: true, ...payment });
  } catch (error) {
    const message = error.message || 'Unable to start payment.';
    const status = /sign in|session|verify your email/i.test(message) ? 401 :
      /already active|does not match|not available|profile|email address/i.test(message) ? 400 :
      /not configured/i.test(message) ? 503 : 502;
    return json({ success: false, message }, status);
  }
}
