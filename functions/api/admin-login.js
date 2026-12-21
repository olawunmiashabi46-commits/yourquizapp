function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

export async function onRequestPost({ request, env }) {
  const expectedKey = env.ADMIN_PASS_KEY;
  if (!expectedKey) {
    return json({ success: false, message: 'Admin key is not configured on the server.' }, 500);
  }

  const body = await request.json().catch(() => null);
  const adminKey = typeof body?.adminKey === 'string' ? body.adminKey : '';
  if (!adminKey || adminKey !== expectedKey) {
    return json({ success: false, message: 'Incorrect admin pass key.' }, 401);
  }

  return json({ success: true, message: 'Admin access granted.' });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { Allow: 'POST, OPTIONS', 'Cache-Control': 'no-store' } });
}
