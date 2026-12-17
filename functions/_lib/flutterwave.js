const PLANS = {
  student_premium: { amount: 5000, amountKobo: 500000, accountType: 'student' },
  educator_premium: { amount: 10000, amountKobo: 1000000, accountType: 'educator' }
};
const FLW_API = 'https://api.flutterwave.com/v3';

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
function sbHeaders(env, key = env.SUPABASE_SERVICE_ROLE_KEY) {
  return { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
}
export async function requireUser(request, env) {
  const token = (request.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new Error('Sign in is required.');
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  const user = await res.json().catch(() => null);
  if (!res.ok || !user?.id) throw new Error('Your session is invalid. Please sign in again.');
  if (!user.email_confirmed_at) throw new Error('Verify your email before purchasing Premium.');
  return user;
}
export async function getAccount(env, user) {
  for (const [type, table] of [['student','students'],['educator','educators']]) {
    const url = new URL(`${env.SUPABASE_URL}/rest/v1/${table}`);
    url.searchParams.set('auth_id', `eq.${user.id}`);
    url.searchParams.set('select', type === 'student' ? 'id,email,name,plan,plan_expires_at' : 'id,email,full_name,plan,plan_expires_at');
    url.searchParams.set('limit','1');
    const res = await fetch(url, { headers: sbHeaders(env) });
    const rows = await res.json().catch(() => null);
    if (!res.ok) throw new Error('Could not load your account profile.');
    if (rows?.[0]) return { type, profile: rows[0], user };
  }
  throw new Error('No student or educator profile is linked to this account.');
}
function toHex(bytes) { return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join(''); }
async function sha256(text) { return toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))); }
async function payloadHash(amount, currency, email, reference, secret) {
  const hashedSecret = await sha256(secret);
  const message = `${amount}${currency}${email}${reference}${hashedSecret}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(message));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2,'0')).join('');
}
export async function initializePayment(env, account, planCode, requestUrl) {
  const plan = PLANS[planCode];
  if (!plan || plan.accountType !== account.type) throw new Error('This plan is not available for your account.');
  if (!env.FLW_SECRET_KEY) throw new Error('Flutterwave sandbox credentials are not configured.');
  const p = account.profile;
  const active = p.plan === 'premium' && (!p.plan_expires_at || new Date(p.plan_expires_at) > new Date());
  if (active) throw new Error('Your Premium plan is already active.');
  const email = p.email || account.user.email;
  if (!email) throw new Error('Your account needs an email address before checkout.');
  const txRef = `PREPPILOT-${crypto.randomUUID()}`;
  const currency = 'NGN';
  const hash = await payloadHash(plan.amount, currency, email, txRef, env.FLW_SECRET_KEY);
  const redirectUrl = new URL('/payment-result.html', requestUrl).href;
  const response = await fetch(`${FLW_API}/payments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.FLW_SECRET_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tx_ref: txRef,
      amount: plan.amount,
      currency,
      redirect_url: redirectUrl,
      customer: { email, name: p.name || p.full_name || email },
      customizations: { title: 'PrepPilot Premium', description: 'Premium access for two months', logo: new URL('/icons/preppilot-192.png', requestUrl).href },
      meta: { app: 'preppilot', accountType: account.type, accountId: String(p.id), planCode },
      payload_hash: hash
    })
  });
  const result = await response.json().catch(() => null);
  const link = result?.data?.link;
  if (!response.ok || result?.status !== 'success' || !link) {
    console.error('Flutterwave initialization rejected', result?.message || response.status);
    throw new Error('Could not start checkout. Please try again later.');
  }
  return { checkoutUrl: link, txRef };
}
async function verifyOnFlutterwave(env, transactionId) {
  if (!env.FLW_SECRET_KEY) throw new Error('Flutterwave sandbox credentials are not configured.');
  const res = await fetch(`${FLW_API}/transactions/${encodeURIComponent(transactionId)}/verify`, { headers: { Authorization: `Bearer ${env.FLW_SECRET_KEY}` } });
  const payload = await res.json().catch(() => null);
  if (!res.ok || payload?.status !== 'success' || !payload?.data) throw new Error('Flutterwave could not verify this transaction.');
  return payload.data;
}
function validateTx(tx, expectedRef) {
  const meta = tx.meta || tx.meta_data || {};
  const plan = PLANS[meta.planCode];
  if (!plan || meta.app !== 'preppilot' || !meta.accountId || !meta.accountType || plan.accountType !== meta.accountType) throw new Error('Payment metadata is invalid.');
  if (tx.status !== 'successful' || tx.currency !== 'NGN' || tx.tx_ref !== expectedRef || Number(tx.amount) !== plan.amount) throw new Error('Payment is not confirmed for the expected plan and amount.');
  return { meta, plan };
}
export async function verifyAndApply(env, transactionId, expectedRef, account) {
  const tx = await verifyOnFlutterwave(env, transactionId);
  const { meta, plan } = validateTx(tx, expectedRef);
  if (String(meta.accountId) !== String(account.profile.id) || meta.accountType !== account.type) throw new Error('This payment does not belong to the signed-in account.');
  const result = await applyPayment(env, tx, meta, plan);
  return { transaction: tx, result };
}
export async function verifyWebhookAndApply(env, transactionId) {
  const tx = await verifyOnFlutterwave(env, transactionId);
  const { meta, plan } = validateTx(tx, tx.tx_ref);
  return applyPayment(env, tx, meta, plan);
}
async function applyPayment(env, tx, meta, plan) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/apply_payment`, {
    method: 'POST', headers: sbHeaders(env),
    body: JSON.stringify({ p_reference: tx.tx_ref, p_plan_code: meta.planCode, p_account_id: String(meta.accountId), p_amount_kobo: plan.amountKobo, p_quiz_id: null, p_elective: null })
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    console.error('apply_payment RPC failed', res.status);
    throw new Error('Payment was verified but account access could not be updated. Contact support with your payment reference.');
  }
  return data;
}
