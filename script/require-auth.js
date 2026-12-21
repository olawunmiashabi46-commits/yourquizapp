import { supabase, SUPABASE_URL } from './supabase.js';

// UI/page guard for signed-in workspaces. Supabase RLS and authenticated Functions
// remain the authorization boundary for records/actions; static source is never secret.
const lastSegment = location.pathname.split('/').filter(Boolean).pop() || 'dashboard.html';
const pageName = lastSegment.includes('.') ? lastSegment : `${lastSegment}.html`;
const next = `${pageName}${location.search}${location.hash}`;
const expected = document.body.dataset.requireAccount || 'student';
const safeNext = /^[a-z0-9-]+\.html(?:\?[^#]*)?(?:#.*)?$/i.test(next) ? next : 'dashboard.html';
const login = `login.html?next=${encodeURIComponent(safeNext)}`;

document.documentElement.classList.add('pp-auth-checking');
try {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('sign-in required');
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user?.id) throw new Error('session invalid');
  const pageSession = await fetch('/api/session', { method: 'POST', headers: {
    Authorization: `Bearer ${session.access_token}`,
    'X-PrepPilot-Supabase-URL': SUPABASE_URL
  } });
  if (!pageSession.ok) throw new Error('secure page session unavailable');

  let profile;
  if (expected === 'educator') {
    const { data, error } = await supabase.from('educators').select('id,auth_id').eq('auth_id', user.id).maybeSingle();
    if (error || !data) throw new Error('educator profile required');
    profile = data;
  } else {
    const { data, error } = await supabase.from('students').select('id,auth_id').eq('auth_id', user.id).maybeSingle();
    if (error || !data) throw new Error('student profile required');
    profile = data;
  }
  if (!profile?.id) throw new Error('profile unavailable');
  document.documentElement.classList.remove('pp-auth-checking');
} catch {
  location.replace(login);
}
