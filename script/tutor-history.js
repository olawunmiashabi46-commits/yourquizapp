const MAX_CONVERSATIONS = 40;
const MAX_STORED_MESSAGES = 40;

function normalizeConversation(chat) {
  if (!chat || typeof chat.id !== 'string' || typeof chat.title !== 'string' || !Array.isArray(chat.messages)) return null;
  const messages = chat.messages.filter((message) => message && ['user', 'assistant'].includes(message.role) && typeof message.content === 'string')
    .map((message) => ({
      role: message.role,
      content: message.content.slice(0, 12000),
      ...(typeof message.label === 'string' ? { label: message.label.slice(0, 80) } : {}),
      ...(typeof message.href === 'string' && /^[a-z0-9-]+\.html$/i.test(message.href) ? { href: message.href } : {})
    })).slice(-MAX_STORED_MESSAGES);
  if (!messages.some((message) => message.role === 'user')) return null;
  return { id: chat.id, title: chat.title.slice(0, 90), updatedAt: Number(chat.updatedAt) || 0, messages };
}

export function readTutorConversations(storage, key) {
  try {
    const saved = JSON.parse(storage.getItem(key) || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.map(normalizeConversation).filter(Boolean).slice(0, MAX_CONVERSATIONS);
  } catch (_) { return []; }
}

export function upsertTutorConversation(storage, key, existing, id, messages, updatedAt = Date.now()) {
  const firstUserMessage = messages.find((message) => message.role === 'user');
  if (!id || !firstUserMessage) return { conversations: existing, saved: false };
  const cleanMessages = messages.filter((message) => ['user', 'assistant'].includes(message.role) && typeof message.content === 'string')
    .map((message) => ({
      role: message.role,
      content: message.content.slice(0, 12000),
      ...(message.label ? { label: String(message.label).slice(0, 80) } : {}),
      ...(message.href && /^[a-z0-9-]+\.html$/i.test(message.href) ? { href: message.href } : {})
    })).slice(-MAX_STORED_MESSAGES);
  const cleanTitle = String(firstUserMessage.content || '').replace(/\s+/g, ' ').trim();
  const title = cleanTitle.length > 54 ? `${cleanTitle.slice(0, 51)}…` : (cleanTitle || 'New chat');
  const conversation = normalizeConversation({ id, title, updatedAt, messages: cleanMessages });
  if (!conversation) return { conversations: existing, saved: false };
  const next = [conversation, ...existing.filter((item) => item.id !== id)].slice(0, MAX_CONVERSATIONS);
  try { storage.setItem(key, JSON.stringify(next)); return { conversations: next, saved: true }; }
  catch (_) { return { conversations: next, saved: false }; }
}
