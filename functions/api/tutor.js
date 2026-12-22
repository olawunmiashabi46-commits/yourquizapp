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
function errorJson(message, status) { return json({ error: message }, status); }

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
    if (error.message === 'SUPABASE_AUTH_CONFIG_MISSING') return errorJson('Tutor sign-in verification is not configured on the server.', 503);
    console.error('Tutor auth verification failed.');
    return errorJson('We could not verify your session. Please try again.', 502);
  }
  if (!authenticated) return errorJson('Sign in to your PrepPilot student account to use the AI tutor.', 401);
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  let premium;
  try { premium = await hasActivePremium(authenticated, token, env); }
  catch (error) {
    if (error.message === 'PREMIUM_STATUS_UNAVAILABLE') return errorJson('We could not verify your Premium subscription. Please try again shortly.', 503);
    console.error('Tutor subscription verification failed.');
    return errorJson('We could not verify your subscription right now.', 502);
  }
  if (!premium) return json({ error: 'Full academic tutoring is for active Premium subscribers. Upgrade to continue.', code: 'PREMIUM_REQUIRED', upgradeUrl: '/upgrade.html' }, 403);
  if (!env.OPENAI_API_KEY || !env.OPENAI_MODEL) {
    return errorJson('The AI tutor is not connected yet. The site owner must configure OPENAI_API_KEY and OPENAI_MODEL in the server environment.', 503);
  }

  const body = await request.json().catch(() => null);
  const messages = cleanMessages(body?.messages);
  if (!messages) return errorJson('Send a question and up to 13 recent conversation messages. Each message must be under 4,000 characters.', 400);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        instructions: SYSTEM_INSTRUCTIONS,
        input: messages.map(({ role, content }) => ({ role, content })),
        max_output_tokens: 1400,
        store: false
      })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const providerCode = String(result?.error?.code || result?.error?.type || '');
      const requestId = response.headers.get('x-request-id') || '';
      console.error('Tutor provider response', JSON.stringify({ status: response.status, code: providerCode.slice(0, 80), requestId: requestId.slice(0, 100) }));
      if (response.status === 429 && /insufficient_quota|billing|quota/i.test(providerCode + ' ' + String(result?.error?.message || ''))) {
        return json({ error: 'The AI provider account has reached its usage quota. The site owner must review provider billing/limits before tutoring can resume.', code: 'AI_QUOTA_EXCEEDED' }, 503);
      }
      if (response.status === 429) return json({ error: 'The AI provider is temporarily rate-limiting requests. Wait briefly and retry.', code: 'AI_RATE_LIMITED' }, 429);
      if (response.status === 401 || response.status === 403) return errorJson('The AI provider rejected its server credentials or model access. The site owner needs to review the server configuration.', 502);
      return errorJson('The tutor could not complete that answer just now. Please try again.', 502);
    }
    const reply = (result?.output || [])
      .filter((item) => item.type === 'message' && item.role === 'assistant')
      .flatMap((item) => item.content || [])
      .filter((item) => item.type === 'output_text' && typeof item.text === 'string')
      .map((item) => item.text)
      .join('\n\n').trim();
    if (!reply) return errorJson('The tutor returned an empty response. Please rephrase your question and try again.', 502);
    return json({ reply, model: env.OPENAI_MODEL });
  } catch (error) {
    if (error.name === 'AbortError') return errorJson('The tutor took too long to respond. Please try again.', 504);
    console.error('Tutor request failed:', error.message);
    return errorJson('The tutor is temporarily unavailable. Check your connection and try again.', 502);
  } finally {
    clearTimeout(timer);
  }
}
