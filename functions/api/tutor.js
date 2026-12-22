import { AiProviderError, generateTutorReply } from '../_lib/ai-provider.js';

const SYSTEM_INSTRUCTIONS = `You are PrepPilot Tutor, a patient, accurate study tutor for Nigerian secondary-school learners preparing for UTME/JAMB. Answer academic questions across Mathematics, Use of English, Biology, Chemistry, Physics, Economics, Government, Literature, Commerce, Accounting and related subjects.

Teaching requirements:
- Teach, do not merely give an answer. For mathematics, identify the method or formula, show each algebra/calculation step, explain why it is valid, clearly state the answer, and check it when practical.
- Explain at a beginner-friendly level when the learner is confused. Use short sections, simple language and relevant examples; invite a follow-up without being patronising.
- Maintain and use the conversation context. If a question refers to an unspecified “option B”, missing passage, diagram or question, ask the learner to provide it instead of guessing.
- For multiple-choice problems, explain why the selected option fits and, when enough context is available, why the alternatives do not.
- Create original UTME-style practice questions when requested. Never claim generated questions are official JAMB questions or past questions. Do not reproduce copyrighted novel passages.
- Be honest about uncertainty, syllabus currency and missing information. Do not fabricate official syllabus citations or pretend to have seen an attachment that was not provided.
- Format clearly in readable Markdown. Put important equations on their own lines using plain-text/Unicode notation (for example, 2x² + 5x − 3 = 0).`;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
function errorJson(message, status, code) { return json({ error: message, ...(code ? { code } : {}) }, status); }

async function authenticate(request, env) {
  const token = (request.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return false;
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) throw new Error('SUPABASE_AUTH_CONFIG_MISSING');
  const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
  });
  if (!response.ok) return false;
  const user = await response.json().catch(() => null);
  return user?.id ? user : false;
}

async function hasActivePremium(user, token, env) {
  const url = `${env.SUPABASE_URL}/rest/v1/students?select=plan,plan_expires_at&auth_id=eq.${encodeURIComponent(user.id)}&limit=1`;
  const response = await fetch(url, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error('PREMIUM_STATUS_UNAVAILABLE');
  const rows = await response.json().catch(() => []);
  const student = rows?.[0];
  return Boolean(student && student.plan === 'premium' && (!student.plan_expires_at || Date.parse(student.plan_expires_at) > Date.now()));
}

function cleanMessages(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 14) return null;
  const messages = [];
  for (const item of value) {
    if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string') return null;
    const content = item.content.trim();
    if (!content || content.length > 4000) return null;
    messages.push({ role: item.role, content });
  }
  if (messages.at(-1)?.role !== 'user') return null;
  return messages;
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { 'Allow': 'POST, OPTIONS', 'Cache-Control': 'no-store' } });
}

export async function onRequestPost({ request, env }) {
  let authenticated;
  try {
    authenticated = await authenticate(request, env);
  } catch (error) {
    if (error.message === 'SUPABASE_AUTH_CONFIG_MISSING') return errorJson('Tutor sign-in verification is not configured on the server.', 503, 'SUPABASE_CONFIG_MISSING');
    console.error('Tutor auth verification failed.');
    return errorJson('We could not verify your session. Please try again.', 502, 'SUPABASE_AUTH_UNAVAILABLE');
  }
  if (!authenticated) return errorJson('Sign in to your PrepPilot student account to use the AI tutor.', 401, 'AUTH_REQUIRED');
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  let premium;
  try { premium = await hasActivePremium(authenticated, token, env); }
  catch (error) {
    if (error.message === 'PREMIUM_STATUS_UNAVAILABLE') return errorJson('We could not verify your Premium subscription. Please try again shortly.', 503, 'PREMIUM_CHECK_UNAVAILABLE');
    console.error('Tutor subscription verification failed.');
    return errorJson('We could not verify your subscription right now.', 502, 'PREMIUM_CHECK_FAILED');
  }
  // Keep the existing active-Premium-only academic tutoring policy. This server
  // check remains authoritative; localStorage is never used for access control.
  if (!premium) return json({ error: 'Full academic tutoring is for active Premium subscribers. Upgrade to continue.', code: 'PREMIUM_REQUIRED', upgradeUrl: '/upgrade.html' }, 403);

  const body = await request.json().catch(() => null);
  const messages = cleanMessages(body?.messages);
  if (!messages) return errorJson('Send a question and up to 13 recent conversation messages. Each message must be under 4,000 characters.', 400, 'INVALID_MESSAGES');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const result = await generateTutorReply({ env, systemInstructions: SYSTEM_INSTRUCTIONS, messages, signal: controller.signal });
    return json(result);
  } catch (error) {
    if (error instanceof AiProviderError) return errorJson(error.message, error.status, error.code);
    if (error.name === 'AbortError') return errorJson('Gemini took too long to respond. Please try again.', 504, 'AI_TIMEOUT');
    console.error('Gemini Tutor request failed:', error.message);
    return errorJson('Gemini is temporarily unavailable. Check your connection and try again.', 502, 'AI_PROVIDER_UNAVAILABLE');
  } finally {
    clearTimeout(timer);
  }
}
