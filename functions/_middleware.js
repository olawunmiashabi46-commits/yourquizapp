const STUDENT_PAGES = new Set([
  '/dashboard.html','/progress.html','/result.html','/quiz.html','/join-quiz.html','/leaderboard.html',
  '/lessons.html','/learn.html','/championship.html','/chat.html','/chat-rooms.html','/novel.html',
  '/select-subjects.html','/tutor.html','/upgrade.html','/payment-result.html','/educators.html',
  '/dashboard','/progress','/result','/quiz','/join-quiz','/leaderboard','/lessons','/learn',
  '/championship','/chat','/chat-rooms','/novel','/select-subjects','/tutor','/upgrade','/payment-result','/educators'
]);
const EDUCATOR_PAGES = new Set(['/educator-dashboard.html','/create-quiz.html','/educator-dashboard','/create-quiz']);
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
function redirectToLogin(url) {
  const next = `${url.pathname}${url.search}`;
  const login = new URL('/login.html', url.origin);
  login.searchParams.set('next', next);
  return new Response(null, { status: 302, headers: { Location: login.toString(), 'Cache-Control': 'no-store' } });
}
async function hasProfile(env, token, userId, accountType) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return false;
  const table = accountType === 'educator' ? 'educators' : 'students';
  const url = new URL(`${env.SUPABASE_URL}/rest/v1/${table}`);
  url.searchParams.set('select', 'id');
  url.searchParams.set('auth_id', `eq.${userId}`);
  url.searchParams.set('limit', '1');
  try {
    const response = await fetch(url, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
    const rows = await response.json().catch(() => null);
    return response.ok && Array.isArray(rows) && Boolean(rows[0]?.id);
  } catch { return false; }
}
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const isStudentPage = STUDENT_PAGES.has(url.pathname);
  const isEducatorPage = EDUCATOR_PAGES.has(url.pathname);
  if (!isStudentPage && !isEducatorPage) return next();

  const token = cookieValue(request, 'pp_page_session');
  if (!token || token.length > 4096 || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return redirectToLogin(url);
  try {
    const authResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
    if (!authResponse.ok) return redirectToLogin(url);
    const user = await authResponse.json().catch(() => null);
    if (!user?.id) return redirectToLogin(url);
    const type = isEducatorPage ? 'educator' : 'student';
    if (!await hasProfile(env, token, user.id, type)) return redirectToLogin(url);
  } catch { return redirectToLogin(url); }
  return next();
}
