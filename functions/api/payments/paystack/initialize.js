import { getAccount, initializePayment, json, requireUser, statusForError } from '../../../_lib/paystack.js';

export async function onRequestPost({ request, env }) {
  try {
    const user = await requireUser(request, env);
    const account = await getAccount(env, user);
    const body = await request.json().catch(() => ({}));
    const payment = await initializePayment(env, account, body?.planCode || 'student_premium', request.url);
    return json({ success: true, ...payment });
  } catch (error) {
    return json({ success: false, message: error.message || 'Unable to start Paystack checkout.' }, statusForError(error));
  }
}
