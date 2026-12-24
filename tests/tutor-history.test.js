import test from 'node:test';
import assert from 'node:assert/strict';
import { readTutorConversations, upsertTutorConversation } from '../script/tutor-history.js';

function memoryStorage(initial = null) {
  const data = new Map(initial ? [['history', JSON.stringify(initial)]] : []);
  return { getItem: (key) => data.get(key) || null, setItem: (key, value) => data.set(key, value) };
}

test('empty history is genuinely empty; no sample/fake chats are inserted', () => {
  assert.deepEqual(readTutorConversations(memoryStorage(), 'history'), []);
});

test('a real user chat is persisted under its first question and can be restored', () => {
  const storage = memoryStorage();
  const first = upsertTutorConversation(storage, 'history', [], 'chat-1', [
    { role: 'assistant', content: 'Welcome prompt' },
    { role: 'user', content: 'Explain photosynthesis.' },
    { role: 'assistant', content: 'Plants use light to make food.' }
  ], 1234);
  assert.equal(first.saved, true);
  assert.equal(first.conversations.length, 1);
  assert.equal(first.conversations[0].title, 'Explain photosynthesis.');
  const restored = readTutorConversations(storage, 'history');
  assert.equal(restored[0].updatedAt, 1234);
  assert.equal(restored[0].messages.length, 3);
  assert.equal(restored[0].messages[2].content, 'Plants use light to make food.');
});

test('history persistence ignores assistant-only placeholders and unsafe action URLs', () => {
  const storage = memoryStorage();
  const empty = upsertTutorConversation(storage, 'history', [], 'placeholder', [{ role: 'assistant', content: 'Welcome' }], 1);
  assert.equal(empty.saved, false);
  assert.deepEqual(readTutorConversations(storage, 'history'), []);
  const result = upsertTutorConversation(storage, 'history', [], 'real-chat', [
    { role: 'user', content: 'Where are my results?' },
    { role: 'assistant', content: 'See the dashboard.', href: 'https://evil.example' }
  ], 2);
  assert.equal(result.saved, true);
  assert.equal(readTutorConversations(storage, 'history')[0].messages[1].href, undefined);
});

test('corrupt history is safely ignored', () => {
  const storage = { getItem: () => '{not json' };
  assert.deepEqual(readTutorConversations(storage, 'history'), []);
});
