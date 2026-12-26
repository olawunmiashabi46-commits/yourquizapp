const STUDENT_PAGES = new Set([
  '/dashboard.html','/progress.html','/result.html','/quiz.html','/join-quiz.html','/leaderboard.html',
  '/lessons.html','/learn.html','/championship.html','/chat.html','/chat-rooms.html','/novel.html',
  '/select-subjects.html','/tutor.html','/upgrade.html','/payment-result.html','/educators.html',
  '/dashboard','/progress','/result','/quiz','/join-quiz','/leaderboard','/lessons','/learn',
  '/championship','/chat','/chat-rooms','/novel','/select-subjects','/tutor','/upgrade','/payment-result','/educators'
]);
const EDUCATOR_PAGES = new Set(['/educator-dashboard.html','/create-quiz.html','/educator-dashboard','/create-quiz']);
const ADMIN_PAGES = new Set([
  '/admin.html','/admin-questions.html','/admin-bulk.html','/admin-championship.html','/admin-lessons.html',
  '/admin-question-counts.html','/admin-question-review.html','/admin-reports.html','/add-question.html','/add-championship-question.html',
  '/admin','/admin-questions','/admin-bulk','/admin-championship','/admin-lessons',
  '/admin-question-counts','/admin-question-review','/admin-reports','/add-question','/add-championship-question'
]);

function cookieValue(request, name) {
  const cookie = request.headers.get('Cookie') || '';
  for (const part of cookie.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return null; }
    }
  }
  return null;
}
function clearPageSessionCookie() {
  return 'pp_page_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
}
function redirectToLogin(url, clearCookie = false) {
  const next = `${url.pathname}${url.search}`;
  const login = new URL('/login.html', url.origin);
  login.searchParams.set('next', next);
  const headers = new Headers({ Location: login.toString(), 'Cache-Control': 'no-store' });
  if (clearCookie) headers.set('Set-Cookie', clearPageSessionCookie());
  return new Response(null, { status: 302, headers });
}
function accessCheckPage(status) {
  const temporary = status === 503;
  const title = temporary ? 'We could not verify your session' : 'This account cannot open this workspace';
  const message = temporary
    ? 'PrepPilot could not reach its account service just now. Your data is still protected. Please retry in a moment.'
    : 'We could not confirm the required account profile for this page. Sign in with the account that has access, or return to PrepPilot.';
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#4358e8"><title>${title} · PrepPilot</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:linear-gradient(135deg,#edf0ff,#eef8f5);font:15px/1.6 system-ui,-apple-system,'Segoe UI',sans-serif;color:#192344"><main style="width:min(100%,520px);padding:clamp(22px,5vw,38px);border:1px solid #e1e5f0;border-radius:20px;background:#fff;box-shadow:0 18px 50px #222b6418"><p style="margin:0;color:#5d56c9;font-size:11px;font-weight:800;letter-spacing:.12em">PREPPILOT · SECURE WORKSPACE</p><h1 style="font-size:clamp(23px,5vw,30px);line-height:1.2;margin:12px 0">${title}</h1><p>${message}</p><button onclick="location.reload()" style="padding:11px 16px;border:0;border-radius:10px;color:#fff;background:linear-gradient(110deg,#4055df,#7650d8);font:700 14px system-ui;cursor:pointer">Retry</button> <a href="/login.html" style="margin-left:12px;color:#4855c8;font-weight:700">Go to sign in</a></main></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
async function checkProfile(env, token, userId, accountType) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return { state: 'unavailable' };
  const table = accountType === 'educator' ? 'educators' : 'students';
  const url = new URL(`${env.SUPABASE_URL}/rest/v1/${table}`);
  url.searchParams.set('select', 'id');
  url.searchParams.set('auth_id', `eq.${userId}`);
  url.searchParams.set('limit', '1');
  let response;
  try {
    response = await fetch(url, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  } catch { return { state: 'unavailable' }; }
  if (response.status === 401) return { state: 'invalid' };
  if (response.status === 403) return { state: 'forbidden' };
  if (response.status === 429 || response.status >= 500 || !response.ok) return { state: 'unavailable' };
  const rows = await response.json().catch(() => null);
  if (!Array.isArray(rows)) return { state: 'unavailable' };
  return rows[0]?.id ? { state: 'valid' } : { state: 'missing' };
}

async function adminPageResponse(request, env, url) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return accessCheckPage(503);
  const token = cookieValue(request, 'pp_admin_session');
  if (!token || token.length > 4096) {
    const login = new URL('/admin-login.html', url.origin);
    login.searchParams.set('next', `${url.pathname}${url.search}`);
    return new Response(null, { status: 302, headers: { Location: login.toString(), 'Cache-Control': 'no-store' } });
  }
  let authResponse;
  try {
    authResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  } catch { return accessCheckPage(503); }
  if (!authResponse.ok) {
    const login = new URL('/admin-login.html', url.origin);
    login.searchParams.set('next', `${url.pathname}${url.search}`);
    return new Response(null, { status: 302, headers: { Location: login.toString(), 'Cache-Control': 'no-store', 'Set-Cookie': 'pp_admin_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0' } });
  }
  const user = await authResponse.json().catch(() => null);
  if (!user?.id) return accessCheckPage(503);
  const profileUrl = new URL(`${env.SUPABASE_URL}/rest/v1/students`);
  profileUrl.searchParams.set('select', 'id');
  profileUrl.searchParams.set('id', 'eq.9');
  profileUrl.searchParams.set('auth_id', `eq.${user.id}`);
  profileUrl.searchParams.set('limit', '1');
  let profileResponse;
  try {
    profileResponse = await fetch(profileUrl, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  } catch { return accessCheckPage(503); }
  if (!profileResponse.ok) return accessCheckPage(profileResponse.status >= 500 ? 503 : 403);
  const rows = await profileResponse.json().catch(() => null);
  if (!Array.isArray(rows) || !rows.some(row => String(row.id) === '9')) {
    return new Response('Admin access denied.', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  return null;
}

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (ADMIN_PAGES.has(url.pathname)) {
    const denied = await adminPageResponse(request, env, url);
    if (denied) return denied;
    return next();
  }
  const isStudentPage = STUDENT_PAGES.has(url.pathname);
  const isEducatorPage = EDUCATOR_PAGES.has(url.pathname);
  if (!isStudentPage && !isEducatorPage) return next();

  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return accessCheckPage(503);
  const token = cookieValue(request, 'pp_page_session');
  if (!token || token.length > 4096) return redirectToLogin(url);

  let authResponse;
  try {
    authResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  } catch { return accessCheckPage(503); }
  if (authResponse.status === 401 || authResponse.status === 403) return redirectToLogin(url, true);
  if (authResponse.status === 429 || authResponse.status >= 500 || !authResponse.ok) return accessCheckPage(503);
  const user = await authResponse.json().catch(() => null);
  if (!user?.id) return redirectToLogin(url, true);

  const accountType = isEducatorPage ? 'educator' : 'student';
  const profile = await checkProfile(env, token, user.id, accountType);
  if (profile.state === 'invalid') return redirectToLogin(url, true);
  if (profile.state === 'unavailable') return accessCheckPage(503);
  if (profile.state !== 'valid') return accessCheckPage(403);
  return next();
}
