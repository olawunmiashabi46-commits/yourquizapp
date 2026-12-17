const PLAN_CONFIG = {
  student_premium: { amountNgn: 5000, amountKobo: 500000, table: 'students', idField: 'id' },
  educator_premium: { amountNgn: 10000, amountKobo: 1000000, table: 'educators', idField: 'id' }
};

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

function supabaseHeaders(env, token = env.SUPABASE_SERVICE_ROLE_KEY) {
  return { apikey: token, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

export async function requireUser(request, env) {
  const bearer = request.headers.get('Authorization') || '';
  const token = bearer.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new Error('Sign in is required.');
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
  });
  const user = await res.json().catch(() => null);
  if (!res.ok || !user?.id) throw new Error('Your session is invalid. Please sign in again.');
  if (!user.email_confirmed_at) throw new Error('Verify your email before purchasing Premium.');
  return user;
}

export async function getAccount(env, user) {
  for (const [type, table] of [['student', 'students'], ['educator', 'educators']]) {
    const url = new URL(`${env.SUPABASE_URL}/rest/v1/${table}`);
    url.searchParams.set('auth_id', `eq.${user.id}`);
    url.searchParams.set('select', type === 'student' ? 'id,email,name,plan,plan_expires_at' : 'id,email,full_name,plan,plan_expires_at');
    url.searchParams.set('limit', '1');
    const res = await fetch(url, { headers: supabaseHeaders(env) });
    const rows = await res.json().catch(() => null);
    if (!res.ok) throw new Error('Could not load your account profile.');
    if (Array.isArray(rows) && rows[0]) return { type, profile: rows[0] };
  }
  throw new Error('No student or educator profile is linked to this account.');
}

async function monnifyToken(env) {
  const apiKey = env.MONNIFY_API_KEY;
  const secret = env.MONNIFY_SECRET_KEY;
  if (!apiKey || !secret || !env.MONNIFY_CONTRACT_CODE) throw new Error('Monnify sandbox credentials are not configured.');
  const base = (env.MONNIFY_BASE_URL || 'https://sandbox.monnify.com').replace(/\/$/, '');
  const basic = btoa(`${apiKey}:${secret}`);
  const res = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { Authorization: `Basic ${basic}` } });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.requestSuccessful || !data?.responseBody?.accessToken) throw new Error('Could not authenticate with Monnify.');
  return { token: data.responseBody.accessToken, base };
}

export async function initializeTransaction(env, account, planCode, requestUrl) {
  const plan = PLAN_CONFIG[planCode];
  if (!plan) throw new Error('This plan is not available for checkout.');
  const { type, profile } = account;
  if ((planCode === 'student_premium') !== (type === 'student')) throw new Error('This plan does not match your account type.');
  const active = profile.plan === 'premium' && (!profile.plan_expires_at || new Date(profile.plan_expires_at) > new Date());
  if (active) throw new Error('Your Premium plan is already active.');
  const email = account.profile.email || account.user?.email;
  if (!email) throw new Error('Your account needs an email address before checkout.');
  const { token, base } = await monnifyToken(env);
  const paymentReference = `PREPPILOT-${crypto.randomUUID()}`;
  const redirectUrl = new URL('/payment-result.html', requestUrl).href;
  const accountId = String(profile.id);
  const payload = {
    amount: plan.amountNgn,
    customerEmail: email,
    customerName: profile.name || profile.full_name || email,
    paymentReference,
    paymentDescription: `PrepPilot ${planCode.replaceAll('_', ' ')} — 2 months`,
    currencyCode: 'NGN',
    contractCode: env.MONNIFY_CONTRACT_CODE,
    redirectUrl,
    paymentMethods: ['CARD', 'ACCOUNT_TRANSFER', 'USSD'],
    metadata: { app: 'preppilot', accountType: type, accountId, planCode }
  };
  const res = await fetch(`${base}/api/v1/merchant/transactions/init-transaction`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => null);
  const body = data?.responseBody;
  if (!res.ok || !data?.requestSuccessful || !body?.checkoutUrl || body.paymentReference !== paymentReference) {
    console.error('Monnify init rejected', data?.responseCode || res.status);
    throw new Error('Could not start checkout. Please try again later.');
  }
  return { checkoutUrl: body.checkoutUrl, paymentReference };
}

async function getVerifiedTransaction(env, paymentReference) {
  const { token, base } = await monnifyToken(env);
  const url = new URL(`${base}/api/v2/merchant/transactions/query`);
  url.searchParams.set('paymentReference', paymentReference);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.requestSuccessful || !data?.responseBody) throw new Error('Monnify could not verify this transaction.');
  return data.responseBody;
}

export async function applyVerifiedPayment(env, transaction) {
  const meta = transaction.metaData || transaction.metadata || {};
  if (meta.app !== 'preppilot' || !meta.planCode || !meta.accountType || !meta.accountId) throw new Error('Payment reference is not a PrepPilot plan purchase.');
  const plan = PLAN_CONFIG[meta.planCode];
  if (!plan || (meta.planCode === 'student_premium') !== (meta.accountType === 'student')) throw new Error('Payment plan metadata is invalid.');
  const paidAmount = Number(transaction.amountPaid);
  if (transaction.paymentStatus !== 'PAID' || !['NGN'].includes(transaction.currencyCode || transaction.currency) || paidAmount !== plan.amountNgn) {
    throw new Error('Payment is not confirmed for the expected amount.');
  }
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/apply_payment`, {
    method: 'POST',
    headers: supabaseHeaders(env),
    body: JSON.stringify({
      p_reference: transaction.paymentReference,
      p_plan_code: meta.planCode,
      p_account_id: String(meta.accountId),
      p_amount_kobo: Math.round(paidAmount * 100),
      p_quiz_id: null,
      p_elective: null
    })
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    console.error('apply_payment RPC failed', response.status);
    throw new Error('Payment was verified but account access could not be updated. Contact support with your payment reference.');
  }
  return result;
}

export async function verifyAndApply(env, paymentReference) {
  const transaction = await getVerifiedTransaction(env, paymentReference);
  const result = await applyVerifiedPayment(env, transaction);
  return { transaction, result };
}

export async function verifyWebhookSignature(rawBody, signature, secret) {
  if (!signature || !secret) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hex.length !== signature.length) return false;
  let mismatch = 0;
  for (let i = 0; i < hex.length; i++) mismatch |= hex.charCodeAt(i) ^ signature.toLowerCase().charCodeAt(i);
  return mismatch === 0;
}
