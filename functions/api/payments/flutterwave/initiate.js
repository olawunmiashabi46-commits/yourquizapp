import { getAccount, initializePayment, json, requireUser } from '../../../_lib/flutterwave.js';

export async function onRequestPost({ request, env }) {
  try {
    const user = await requireUser(request, env);
    const account = await getAccount(env, user);
    const body = await request.json().catch(() => ({}));
    const payment = await initializePayment(env, account, body.planCode, request.url);
    return json({ success: true, ...payment });
  } catch (error) {
    const message = error.message || 'Unable to start payment.';
    const status = /sign in|session|verify your email/i.test(message) ? 401 :
      /already active|not available|profile|email address/i.test(message) ? 400 :
      /not configured/i.test(message) ? 503 : 502;
    return json({ success: false, message }, status);
  }
}
