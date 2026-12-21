function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
}
function clearCookie() {
  return 'pp_page_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
}
export async function onRequestDelete() {
  return new Response(null, { status: 204, headers: { 'Set-Cookie': clearCookie(), 'Cache-Control': 'no-store' } });
}
export async function onRequestPost({ request, env }) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return json({ success: false, code: 'SUPABASE_CONFIG_MISSING', message: 'Supabase session protection is not configured in Cloudflare Pages.' }, 503);
  let configuredUrl;
  try {
    const parsed = new URL(env.SUPABASE_URL);
    if (parsed.protocol !== 'https:') throw new Error('https required');
    configuredUrl = parsed.origin;
  } catch { return json({ success: false, code: 'SUPABASE_CONFIG_INVALID', message: 'Cloudflare Pages has an invalid SUPABASE_URL setting.' }, 503); }
  const clientUrl = request.headers.get('X-PrepPilot-Supabase-URL');
  if (clientUrl && clientUrl !== configuredUrl) {
    return json({ success: false, code: 'SUPABASE_URL_MISMATCH', message: 'Cloudflare Pages SUPABASE_URL does not match the Supabase project used by this website.' }, 503);
  }
  const token = (request.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token || token.length > 4096) return json({ success: false, message: 'A valid signed-in session is required.' }, 401);
  let response;
  try {
    response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  } catch { return json({ success: false, message: 'Could not validate your session with Supabase.' }, 503); }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const providerMessage = String(payload?.message || payload?.msg || payload?.error_description || payload?.error || '');
    if (/invalid api key|no api key|api key.*(missing|invalid)/i.test(providerMessage)) {
      return json({ success: false, code: 'SUPABASE_ANON_KEY_REJECTED', message: 'Cloudflare Pages SUPABASE_ANON_KEY was rejected by Supabase. Check it against the active project’s publishable/anon key.' }, 503);
    }
    return json({ success: false, code: 'SUPABASE_SESSION_INVALID', message: 'Your session is not valid for the Supabase project configured in Cloudflare. Sign in again and confirm the Pages project settings match.' }, 401);
  }
  const user = payload;
  if (!user?.id) return json({ success: false, message: 'Your session is not valid. Please sign in again.' }, 401);
  // Short-lived HttpOnly cookie lets Pages middleware protect direct HTML navigation.
  // It is re-issued after every app authentication check; the actual data/API checks
  // still validate Supabase tokens and RLS permissions.
  return json({ success: true }, 200, { 'Set-Cookie': `pp_page_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=180` });
}
