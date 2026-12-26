function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }
  });
}
function constantTimeEqual(a, b) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let difference = left.length ^ right.length;
  const size = Math.max(left.length, right.length);
  for (let i = 0; i < size; i++) difference |= (left[i] || 0) ^ (right[i] || 0);
  return difference === 0;
}
function cookieFor(token) {
  const parts = token.split('.');
  let payload;
  try { payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return null; }
  const maxAge = Math.floor(Number(payload?.exp) - Date.now() / 1000);
  if (!Number.isFinite(maxAge) || maxAge < 1) return null;
  return `pp_admin_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
async function verifyAdmin(token, env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return { error: 'Supabase authentication is not configured.', status: 503 };
  let response;
  try {
    response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  } catch { return { error: 'Could not verify your PrepPilot account right now.', status: 503 }; }
  if (!response.ok) return { error: 'Sign in with your authorized PrepPilot administrator account.', status: 401 };
  const user = await response.json().catch(() => null);
  if (!user?.id) return { error: 'Your PrepPilot session is invalid. Sign in again.', status: 401 };
  const profileUrl = new URL(`${env.SUPABASE_URL}/rest/v1/students`);
  profileUrl.searchParams.set('select', 'id');
  profileUrl.searchParams.set('id', 'eq.9');
  profileUrl.searchParams.set('auth_id', `eq.${user.id}`);
  profileUrl.searchParams.set('limit', '1');
  let profileResponse;
  try {
    profileResponse = await fetch(profileUrl, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  } catch { return { error: 'Could not verify administrator permissions right now.', status: 503 }; }
  if (!profileResponse.ok) return { error: 'Could not verify administrator permissions.', status: profileResponse.status >= 500 ? 503 : 403 };
  const rows = await profileResponse.json().catch(() => null);
  if (!Array.isArray(rows) || !rows.some(row => String(row.id) === '9')) return { error: 'This PrepPilot account is not authorized for administration.', status: 403 };
  return { user };
}

export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PASS_KEY) return json({ success: false, message: 'Admin sign-in is not configured on the server.' }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ success: false, message: 'Invalid sign-in request.' }, 400); }
  const adminKey = typeof body?.adminKey === 'string' ? body.adminKey : '';
  if (!adminKey || !constantTimeEqual(adminKey, env.ADMIN_PASS_KEY)) return json({ success: false, message: 'Admin pass key was not accepted.' }, 401);
  const token = (request.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token || token.length > 4096) return json({ success: false, message: 'Sign in with your authorized PrepPilot administrator account first.' }, 401);
  const checked = await verifyAdmin(token, env);
  if (checked.error) return json({ success: false, message: checked.error }, checked.status);
  const cookie = cookieFor(token);
  if (!cookie) return json({ success: false, message: 'Your session expired. Sign in again.' }, 401);
  return json({ success: true }, 200, { 'Set-Cookie': cookie });
}

export async function onRequestDelete() {
  return new Response(null, { status: 204, headers: {
    'Set-Cookie': 'pp_admin_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0',
    'Cache-Control': 'no-store'
  } });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { Allow: 'POST, DELETE, OPTIONS', 'Cache-Control': 'no-store' } });
}
