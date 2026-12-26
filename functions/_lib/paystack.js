const PAYSTACK_API = 'https://api.paystack.co';
const PLAN_CONFIG = {
  student_premium: { accountType: 'student', amountNgn: 5000, amountKobo: 500000 },
  educator_premium: { accountType: 'educator', amountNgn: 10000, amountKobo: 1000000 }
};
const ATTEMPT_TABLE = 'paystack_payment_attempts';

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
export function statusForError(error) {
  const message = String(error?.message || 'Payment service is temporarily unavailable.');
  if (/sign in|session|verify your email/i.test(message)) return 401;
  if (/already active|does not belong|invalid payment|plan is not available|plan does not match|account needs an email/i.test(message)) return 400;
  if (/not configured|payment history is not ready|service is unavailable/i.test(message)) return 503;
  return 502;
}
function serviceHeaders(env, extra = {}) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Supabase payment service is not configured.');
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
    ...extra
  };
}
export async function requireUser(request, env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) throw new Error('Supabase authentication is not configured.');
  const token = (request.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new Error('Sign in is required.');
  const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
  });
  const user = await response.json().catch(() => null);
  if (!response.ok || !user?.id) throw new Error('Your session is invalid. Please sign in again.');
  if (!user.email_confirmed_at) throw new Error('Verify your email before purchasing Premium.');
  return user;
}
export async function getAccount(env, user) {
  const headers = serviceHeaders(env);
  for (const [accountType, table] of [['student', 'students'], ['educator', 'educators']]) {
    const url = new URL(`${env.SUPABASE_URL}/rest/v1/${table}`);
    url.searchParams.set('auth_id', `eq.${user.id}`);
    url.searchParams.set('select', accountType === 'student' ? 'id,email,name,plan,plan_expires_at' : 'id,email,full_name,plan,plan_expires_at');
    url.searchParams.set('limit', '1');
    const response = await fetch(url, { headers });
    const rows = await response.json().catch(() => null);
    if (!response.ok) throw new Error('Could not load your account profile.');
    if (Array.isArray(rows) && rows[0]) return { accountType, profile: rows[0], user };
  }
  throw new Error('No student or educator profile is linked to this account.');
}
function requireProviderConfiguration(env) {
  const secret = env.PAYSTACK_SECRET_KEY;
  const mode = secret?.startsWith('sk_test_') ? 'test' : secret?.startsWith('sk_live_') ? 'live' : null;
  if (!mode) throw new Error('Paystack is not configured. Add the matching Paystack secret key in Cloudflare Pages settings.');
  if (env.PAYSTACK_PUBLIC_KEY) {
    const publicMode = env.PAYSTACK_PUBLIC_KEY.startsWith('pk_test_') ? 'test' : env.PAYSTACK_PUBLIC_KEY.startsWith('pk_live_') ? 'live' : null;
    if (!publicMode || publicMode !== mode) throw new Error('Paystack public and secret key modes do not match.');
  }
  return { secret, mode };
}
function activePremium(profile) {
  return profile.plan === 'premium' && (!profile.plan_expires_at || Date.parse(profile.plan_expires_at) > Date.now());
}
function planFor(code, accountType) {
  const plan = PLAN_CONFIG[code];
  if (!plan) throw new Error('This Premium plan is not available.');
  if (plan.accountType !== accountType) throw new Error('This plan does not match your account type.');
  return plan;
}
function paymentUrl(env, _path, query = '') {
  const url = new URL(`${env.SUPABASE_URL}/rest/v1/${ATTEMPT_TABLE}`);
  url.search = query;
  return url;
}
const PAYMENT_HISTORY_MIGRATION_MESSAGE = 'Paystack payment history is not ready. Ask the site administrator to apply or verify the additive payment-history migration.';
function isPaymentHistorySchemaError(status, payload) {
  const code = String(payload?.code || '').toUpperCase();
  const text = `${payload?.message || ''} ${payload?.details || ''}`;
  return status === 404 || ['PGRST204', 'PGRST205', '42P01', '42703'].includes(code) || /could not find (the )?(table|column)|relation .* does not exist|schema cache.*(table|column)|table .* not found/i.test(text);
}
function paymentHistoryError(response, fallback, payload) {
  if (isPaymentHistorySchemaError(response.status, payload)) return new Error(PAYMENT_HISTORY_MIGRATION_MESSAGE);
  if (response.status === 401 || response.status === 403) return new Error('Supabase rejected the payment service credentials. Confirm SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY use the same project.');
  return new Error(fallback);
}
async function insertAttempt(env, attempt) {
  let response;
  try {
    response = await fetch(paymentUrl(env), {
      method: 'POST', headers: serviceHeaders(env, { Prefer: 'return=minimal' }), body: JSON.stringify(attempt)
    });
  } catch { throw new Error('Payment history service is unavailable. Please try again later.'); }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw paymentHistoryError(response, 'Could not safely record this payment attempt. Please try again.', payload);
  }
}
export async function getAttempt(env, reference) {
  const url = paymentUrl(env, '', `reference=eq.${encodeURIComponent(reference)}&select=reference,auth_user_id,account_id,account_type,plan_code,customer_email,amount_kobo,currency,status,provider_transaction_id,created_at,updated_at,processing_started_at,paid_at&limit=1`);
  const response = await fetch(url, { headers: serviceHeaders(env) });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw paymentHistoryError(response, 'Could not load this payment reference.', payload);
  return Array.isArray(payload) ? payload[0] || null : null;
}
async function updateAttempt(env, reference, patch) {
  const url = paymentUrl(env, '', `reference=eq.${encodeURIComponent(reference)}`);
  const response = await fetch(url, {
    method: 'PATCH', headers: serviceHeaders(env, { Prefer: 'return=minimal' }),
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() })
  });
  if (!response.ok) throw new Error('Could not update the payment record. Please retry shortly.');
}
async function claimAttempt(env, attempt) {
  if (attempt.status === 'success') return false;
  const started = attempt.status === 'processing' ? Date.parse(attempt.processing_started_at || '') : NaN;
  if (attempt.status === 'processing' && (!Number.isFinite(started) || Date.now() - started < 5 * 60 * 1000)) return false;
  const filters = [`reference=eq.${encodeURIComponent(attempt.reference)}`, `status=eq.${encodeURIComponent(attempt.status)}`];
  if (attempt.status === 'processing') filters.push(`processing_started_at=eq.${encodeURIComponent(attempt.processing_started_at)}`);
  const url = paymentUrl(env, '', filters.join('&'));
  const now = new Date().toISOString();
  const response = await fetch(url, {
    method: 'PATCH', headers: serviceHeaders(env, { Prefer: 'return=representation' }),
    body: JSON.stringify({ status: 'processing', processing_started_at: now, updated_at: now })
  });
  const rows = await response.json().catch(() => null);
  if (!response.ok) throw new Error('Could not lock this payment for processing. Please retry.');
  return Array.isArray(rows) && rows.length > 0;
}
async function initializeWithPaystack(env, secret, payload) {
  let response;
  try {
    response = await fetch(`${PAYSTACK_API}/transaction/initialize`, {
      method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch { throw new Error('Paystack could not be reached. Check your connection and try again.'); }
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.status !== true || !result?.data?.authorization_url || result?.data?.reference !== payload.reference) {
    console.error('Paystack initialization failed with HTTP', response.status);
    throw new Error('Paystack could not start checkout. Check the Test Mode key and try again.');
  }
  return result.data;
}
export async function initializePayment(env, account, planCode, requestUrl) {
  const { secret, mode } = requireProviderConfiguration(env);
  const plan = planFor(planCode, account.accountType);
  if (activePremium(account.profile)) throw new Error('Your Premium plan is already active.');
  const email = String(account.profile.email || account.user.email || '').trim().toLowerCase();
  if (!email) throw new Error('Your account needs an email address before checkout.');

  const reference = `PREPPILOT-${crypto.randomUUID()}`;
  const attempt = {
    provider: 'paystack', reference, auth_user_id: account.user.id,
    account_id: String(account.profile.id), account_type: account.accountType,
    plan_code: planCode, customer_email: email, amount_kobo: plan.amountKobo, currency: 'NGN', status: 'initialized'
  };
  await insertAttempt(env, attempt);
  const callbackUrl = new URL('/payment-result.html', requestUrl).href;
  try {
    const data = await initializeWithPaystack(env, secret, {
      email,
      amount: String(plan.amountKobo),
      currency: 'NGN',
      reference,
      callback_url: callbackUrl,
      metadata: {
        app: 'preppilot', accountType: account.accountType,
        accountId: String(account.profile.id), planCode,
        custom_fields: [{ display_name: 'PrepPilot plan', variable_name: 'plan_code', value: planCode }]
      }
    });
    return { checkoutUrl: data.authorization_url, reference, mode };
  } catch (error) {
    await updateAttempt(env, reference, { status: 'initialization_failed' }).catch(() => {});
    throw error;
  }
}
async function verifyWithPaystack(env, secret, reference) {
  let response;
  try {
    response = await fetch(`${PAYSTACK_API}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` }
    });
  } catch { throw new Error('Paystack verification is temporarily unavailable. Please try again.'); }
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.status !== true || !payload?.data) {
    console.error('Paystack verification failed with HTTP', response.status);
    throw new Error('We could not verify the payment with Paystack yet. Please try again shortly.');
  }
  return payload.data;
}
function metadataOf(transaction) {
  if (transaction?.metadata && typeof transaction.metadata === 'object') return transaction.metadata;
  if (typeof transaction?.metadata === 'string') { try { return JSON.parse(transaction.metadata); } catch {} }
  return {};
}
function providerStatus(transaction) {
  if (transaction.status === 'success') return 'success';
  if (transaction.status === 'failed') return 'failed';
  if (transaction.status === 'abandoned') return 'abandoned';
  if (transaction.status === 'cancelled' || transaction.status === 'canceled') return 'cancelled';
  return 'pending';
}
function validateVerifiedTransaction(transaction, attempt, mode) {
  const plan = planFor(attempt.plan_code, attempt.account_type);
  const meta = metadataOf(transaction);
  const expectedDomain = mode === 'test' ? 'test' : 'live';
  if (transaction.reference !== attempt.reference) throw new Error('Paystack returned a different payment reference.');
  if (transaction.domain && transaction.domain !== expectedDomain) throw new Error('The Paystack transaction belongs to a different key mode.');
  if (String(transaction.amount) !== String(plan.amountKobo) || Number(transaction.amount) !== plan.amountKobo) throw new Error('The verified payment amount does not match this plan.');
  if (transaction.currency !== 'NGN') throw new Error('The verified payment currency does not match this plan.');
  const transactionEmail = String(transaction.customer?.email || '').trim().toLowerCase();
  if (!transactionEmail || transactionEmail !== String(attempt.customer_email || '').trim().toLowerCase()) throw new Error('The Paystack customer email does not match the recorded purchase.');
  if (meta.app !== 'preppilot' || meta.planCode !== attempt.plan_code || meta.accountType !== attempt.account_type || String(meta.accountId) !== String(attempt.account_id)) {
    throw new Error('Payment metadata does not match the recorded PrepPilot purchase.');
  }
  return plan;
}
// The attempt's account record is authoritative; metadata comes from Paystack and is cross-checked.
async function applyVerifiedSuccess(env, verified, attempt, mode) {
  if (attempt.status === 'success') {
    const current = await getAccount(env, { id: attempt.auth_user_id });
    return { success: true, alreadyApplied: true, planExpiresAt: current.profile.plan_expires_at || null };
  }
  const plan = validateVerifiedTransaction(verified, attempt, mode);
  const ownerEmail = String(verified.customer?.email || '').trim().toLowerCase();
  const owner = await getAccount(env, { id: attempt.auth_user_id, email: ownerEmail });
  if (String(owner.profile.id) !== String(attempt.account_id) || owner.accountType !== attempt.account_type) throw new Error('This payment does not belong to the recorded PrepPilot account.');
  if (ownerEmail !== String(owner.profile.email || owner.user.email || '').trim().toLowerCase()) throw new Error('The Paystack customer email does not match this PrepPilot account.');
  const meta = metadataOf(verified);
  if (meta.app !== 'preppilot' || meta.planCode !== attempt.plan_code || meta.accountType !== attempt.account_type || String(meta.accountId) !== String(attempt.account_id)) throw new Error('Payment metadata does not match the recorded PrepPilot purchase.');

  if (!await claimAttempt(env, attempt)) {
    const latest = await getAttempt(env, attempt.reference);
    if (latest?.status === 'success') return { success: true, alreadyApplied: true, planExpiresAt: latest.paid_at || null };
    return { success: false, status: 'processing', message: 'Your payment is being applied. Please check again shortly.' };
  }
  const rpc = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/apply_payment`, {
    method: 'POST', headers: serviceHeaders(env),
    body: JSON.stringify({ p_reference: attempt.reference, p_plan_code: attempt.plan_code, p_account_id: String(attempt.account_id), p_amount_kobo: plan.amountKobo, p_quiz_id: null, p_elective: null })
  });
  const applied = await rpc.json().catch(() => null);
  if (!rpc.ok || !applied) {
    console.error('Existing apply_payment RPC failed', rpc.status);
    await updateAttempt(env, attempt.reference, { status: 'pending', processing_started_at: null }).catch(() => {});
    throw new Error('Payment is verified, but Premium could not be activated. Your reference is saved; contact support if a retry does not resolve it.');
  }
  const paidAt = verified.paid_at || new Date().toISOString();
  await updateAttempt(env, attempt.reference, {
    status: 'success', provider_transaction_id: verified.id == null ? null : String(verified.id), paid_at: paidAt, processing_started_at: null
  });
  return { success: true, alreadyApplied: false, planExpiresAt: applied?.expires_at || applied?.plan_expires_at || null };
}
export async function verifyAndApplyPayment(env, user, reference) {
  if (!/^PREPPILOT-[0-9a-f-]{36}$/i.test(reference)) throw new Error('Invalid payment reference.');
  const attempt = await getAttempt(env, reference);
  if (!attempt || attempt.auth_user_id !== user.id) throw new Error('This payment reference does not belong to your signed-in account.');
  if (attempt.status === 'success') {
    const current = await getAccount(env, user);
    if (String(current.profile.id) !== String(attempt.account_id) || current.accountType !== attempt.account_type) throw new Error('This payment does not belong to your signed-in account.');
    return { success: true, alreadyApplied: true, planExpiresAt: current.profile.plan_expires_at || null, reference };
  }
  const { secret, mode } = requireProviderConfiguration(env);
  const verified = await verifyWithPaystack(env, secret, reference);
  if (providerStatus(verified) !== 'success') {
    const status = providerStatus(verified);
    await updateAttempt(env, reference, { status, provider_transaction_id: verified.id == null ? null : String(verified.id) });
    const message = status === 'failed' ? 'Paystack reports that this payment failed. No Premium access was activated.' : status === 'abandoned' ? 'Checkout was abandoned. No Premium access was activated.' : status === 'cancelled' ? 'Checkout was cancelled. No Premium access was activated.' : 'Payment is still pending. No Premium access was activated.';
    return { success: false, status, message };
  }
  // Data comes directly from the authenticated Paystack verification response.
  const result = await applyVerifiedSuccess(env, verified, attempt, mode);
  return { ...result, reference };
}
export async function listPaymentHistory(env, userId) {
  const url = paymentUrl(env, '', `auth_user_id=eq.${encodeURIComponent(userId)}&select=reference,plan_code,amount_kobo,currency,status,created_at,updated_at,paid_at&order=created_at.desc&limit=20`);
  const response = await fetch(url, { headers: serviceHeaders(env) });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw paymentHistoryError(response, 'Could not load payment history. Please try again later.', payload);
  if (!Array.isArray(payload)) throw new Error('Payment history returned an unexpected response. Please try again later.');
  return payload;
}
function equalBytesConstantTime(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function hmacSha512(secret, bytes) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes));
}
function fromHex(hex) {
  if (!/^[0-9a-f]{128}$/i.test(hex)) return null;
  const bytes = new Uint8Array(64);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}
export async function verifyPaystackWebhookSignature(rawBody, headers, env, nowSeconds = Math.floor(Date.now() / 1000)) {
  const modern = headers.get('paystack-signature');
  if (modern) {
    if (!env.PAYSTACK_WEBHOOK_SECRET) return false;
    let timestamp = null; const signatures = [];
    for (const piece of modern.split(',')) {
      const equal = piece.indexOf('='); if (equal < 0) continue;
      const name = piece.slice(0, equal).trim(), value = piece.slice(equal + 1).trim();
      if (name === 't') { if (timestamp !== null || !/^\d+$/.test(value)) return false; timestamp = Number(value); }
      else if (name === 'v1') { const colon = value.indexOf(':'); if (colon >= 0) signatures.push(value.slice(colon + 1)); }
    }
    if (timestamp === null || !signatures.length || Math.abs(nowSeconds - timestamp) > 300) return false;
    const prefix = new TextEncoder().encode(`${timestamp}.`);
    const signed = new Uint8Array(prefix.length + rawBody.length); signed.set(prefix); signed.set(rawBody, prefix.length);
    const expected = await hmacSha512(env.PAYSTACK_WEBHOOK_SECRET, signed);
    return signatures.some(hex => { const received = fromHex(hex); return received ? equalBytesConstantTime(expected, received) : false; });
  }
  const legacy = headers.get('x-paystack-signature') || '';
  if (!legacy || !env.PAYSTACK_SECRET_KEY) return false;
  const received = fromHex(legacy);
  if (!received) return false;
  const expected = await hmacSha512(env.PAYSTACK_SECRET_KEY, rawBody);
  return equalBytesConstantTime(expected, received);
}
export async function processPaystackWebhook(env, event) {
  const reference = String(event?.data?.reference || '');
  if (!/^PREPPILOT-[0-9a-f-]{36}$/i.test(reference)) return { ignored: true };
  const attempt = await getAttempt(env, reference);
  if (!attempt) return { ignored: true };
  if (attempt.status === 'success') return { duplicate: true };
  const status = String(event?.event || '');
  if (status !== 'charge.success' && status !== 'charge.failed') return { ignored: true };
  const { secret, mode } = requireProviderConfiguration(env);
  const verified = await verifyWithPaystack(env, secret, reference);
  if (providerStatus(verified) === 'success') return applyVerifiedSuccess(env, verified, attempt, mode);
  const paymentStatus = providerStatus(verified);
  await updateAttempt(env, reference, {
    status: paymentStatus,
    provider_transaction_id: verified.id == null ? null : String(verified.id)
  });
  return { updated: paymentStatus, mode };
}
export const paymentPlans = PLAN_CONFIG;
