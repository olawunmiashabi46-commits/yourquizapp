// Server-side provider adapter. Active free-tier target: Google Gemini API.
// Select provider/model through Pages runtime variables; secrets never enter URLs or clients.
const DEFAULT_PROVIDER = 'gemini';
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export class AiProviderError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = 'AiProviderError';
    this.status = status;
    this.code = code;
  }
}

function readConfiguration(env) {
  const provider = String(env.AI_PROVIDER || DEFAULT_PROVIDER).trim().toLowerCase();
  if (provider !== 'gemini') {
    throw new AiProviderError('The configured AI provider is not supported by this deployment.', 503, 'AI_PROVIDER_UNSUPPORTED');
  }
  const model = String(env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  if (!/^gemini-[a-zA-Z0-9.-]+$/.test(model)) {
    throw new AiProviderError('The Gemini model setting is invalid. The site owner should review GEMINI_MODEL.', 503, 'AI_MODEL_CONFIG');
  }
  if (!env.GEMINI_API_KEY) {
    throw new AiProviderError('Gemini is not configured. The site owner should set GEMINI_API_KEY as a Cloudflare Production Secret.', 503, 'AI_PROVIDER_CONFIG');
  }
  return { provider, model };
}

function geminiContents(messages) {
  // Gemini uses `model` where the existing UI uses `assistant`. The welcome
  // message is local UI copy, not conversation context; omit leading model turns.
  const contents = [];
  for (const message of messages) {
    const role = message.role === 'assistant' ? 'model' : 'user';
    if (!contents.length && role === 'model') continue;
    const previous = contents.at(-1);
    if (previous?.role === role) previous.parts[0].text += `\n\n${message.content}`;
    else contents.push({ role, parts: [{ text: message.content }] });
  }
  return contents;
}

function mapProviderError(response, payload) {
  const upstreamCode = String(payload?.error?.status || payload?.error?.code || '');
  const upstreamMessage = String(payload?.error?.message || '');
  // Log only status and provider's diagnostic code; never log prompts, keys, or body.
  console.error('Gemini Tutor provider response', JSON.stringify({ status: response.status, code: upstreamCode.slice(0, 80) }));
  if (response.status === 429 || /RESOURCE_EXHAUSTED|QUOTA_EXCEEDED/i.test(upstreamCode)) {
    return new AiProviderError('Gemini free-tier usage is currently rate-limited or its project quota has been reached. Check this project’s current limits in Google AI Studio and retry after the quota resets.', 429, 'AI_RATE_LIMITED');
  }
  if (response.status === 401 || response.status === 403) {
    return new AiProviderError('Gemini rejected the server API key or project access. The site owner should check the Gemini key and Free Tier project status in Cloudflare and Google AI Studio.', 503, 'AI_PROVIDER_AUTH');
  }
  if (response.status === 404 || /NOT_FOUND|model.*not found/i.test(upstreamCode + ' ' + upstreamMessage)) {
    return new AiProviderError('The configured Gemini model is unavailable to this project. The site owner should review GEMINI_MODEL and model access.', 503, 'AI_MODEL_CONFIG');
  }
  if (response.status >= 500) {
    return new AiProviderError('Gemini is temporarily unavailable. Please try again shortly.', 502, 'AI_PROVIDER_UNAVAILABLE');
  }
  return new AiProviderError('Gemini could not process this request. Please rephrase it and try again.', 502, 'AI_PROVIDER_REQUEST_FAILED');
}

export async function generateTutorReply({ env, systemInstructions, messages, signal }) {
  const { provider, model } = readConfiguration(env);
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstructions }] },
      contents: geminiContents(messages),
      generationConfig: { maxOutputTokens: 1400, temperature: 0.55 }
    })
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw mapProviderError(response, result);

  const candidate = result?.candidates?.[0];
  const reply = (candidate?.content?.parts || [])
    .filter((part) => typeof part.text === 'string')
    .map((part) => part.text)
    .join('\n\n').trim();
  if (!reply) {
    if (candidate?.finishReason === 'SAFETY' || result?.promptFeedback?.blockReason) {
      throw new AiProviderError('Gemini could not answer that request. Please rephrase it as a study question.', 422, 'AI_CONTENT_BLOCKED');
    }
    throw new AiProviderError('Gemini returned an empty response. Please rephrase your question and try again.', 502, 'AI_EMPTY_RESPONSE');
  }
  return { reply, provider, model };
}
