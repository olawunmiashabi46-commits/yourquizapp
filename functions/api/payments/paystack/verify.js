import { json, requireUser, statusForError, verifyAndApplyPayment } from '../../../_lib/paystack.js';

export async function onRequestPost({ request, env }) {
  try {
    const user = await requireUser(request, env);
    const body = await request.json().catch(() => ({}));
    const reference = typeof body?.reference === 'string' ? body.reference.trim() : '';
    if (!reference) return json({ success: false, message: 'A Paystack reference is required.' }, 400);
    const result = await verifyAndApplyPayment(env, user, reference);
    return json(result);
  } catch (error) {
    return json({ success: false, message: error.message || 'Unable to verify this payment.' }, statusForError(error));
  }
}
