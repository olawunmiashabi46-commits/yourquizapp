import { json, listPaymentHistory, requireUser, statusForError } from '../../../_lib/paystack.js';

export async function onRequestGet({ request, env }) {
  try {
    const user = await requireUser(request, env);
    const transactions = await listPaymentHistory(env, user.id);
    return json({ success: true, transactions });
  } catch (error) {
    return json({ success: false, message: error.message || 'Could not load payment history.' }, statusForError(error));
  }
}
