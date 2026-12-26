import test from 'node:test';
import assert from 'node:assert/strict';
import { generateNotifications, runNotificationCycle } from '../notification-worker/src/index.js';

const now = new Date('2026-05-10T12:00:00.000Z'); // 13:00 Africa/Lagos on Sunday
const student = { id: 7, plan: 'free', plan_expires_at: null };
const prefs = { student_id: 7, timezone: 'Africa/Lagos', preferred_time: '12:00', study_days: [1,2,3,4,5,6,7], in_app_enabled: true, study_enabled: true, streak_enabled: true, weekly_summary_enabled: true, championship_enabled: true };
const soloAttempt = (iso, id = 7) => ({ student_id: id, completed_at: iso });
const championship = (overrides = {}) => ({
  id: 31, title: 'Spring Challenge', is_championship: true, status: 'scheduled', eligible_plan: 'premium',
  created_at: '2026-05-09T10:00:00.000Z', scheduled_at: '2026-05-12T12:00:00.000Z',
  registration_opens_at: '2026-05-09T10:00:00.000Z', registration_closes_at: '2026-05-11T11:00:00.000Z', ...overrides
});

test('daily study reminder is suppressed after a real solo attempt that local day', () => {
  const rows = generateNotifications({ now, students: [student], preferences: [prefs], attempts: [soloAttempt('2026-05-10T09:00:00.000Z')] });
  assert.equal(rows.some(row => row.category === 'study_reminder' || row.category === 'streak'), false);
});

test('streak-at-risk message takes priority and routine reminder is unique per student-day', () => {
  const rows = generateNotifications({ now, students: [student], preferences: [prefs], attempts: [soloAttempt('2026-05-09T09:00:00.000Z')] });
  assert.equal(rows.filter(row => row.category === 'streak').length, 1);
  assert.equal(rows.some(row => row.category === 'study_reminder'), false);
  assert.equal(new Set(rows.filter(row => row.dedupe_key.startsWith('routine:')).map(row => row.dedupe_key)).size, 1);
});

test('daily study reminders respect selected weekdays, preferred time, and quiet hours', () => {
  const futureTime = generateNotifications({ now, students: [student], preferences: [{ ...prefs, preferred_time: '14:00' }] });
  const quiet = generateNotifications({ now, students: [student], preferences: [{ ...prefs, quiet_start: '12:30', quiet_end: '07:00' }] });
  const wrongDay = generateNotifications({ now, students: [student], preferences: [{ ...prefs, study_days: [1,2,3,4,5] }] });
  for (const rows of [futureTime, quiet, wrongDay]) assert.equal(rows.some(row => row.category === 'study_reminder' || row.category === 'streak'), false);
});

test('Premium Championship reminders stop for registered students; free entry does not get a false register prompt', () => {
  const premium = { id: 9, plan: 'premium', plan_expires_at: null };
  const premiumPrefs = { ...prefs, student_id: 9 };
  const event = championship();
  const unregistered = generateNotifications({ now, students: [premium], preferences: [premiumPrefs], championships: [event] });
  assert.ok(unregistered.some(row => row.category === 'announcement'));
  assert.ok(unregistered.some(row => row.category === 'championship_reminder'));

  const registered = generateNotifications({ now, students: [premium], preferences: [premiumPrefs], championships: [event], registrations: [{ quiz_id: 31, student_id: 9, registered_at: '2026-05-01T10:00:00Z' }] });
  assert.equal(registered.some(row => row.category === 'championship_reminder'), false);

  const freeEvent = championship({ eligible_plan: 'free' });
  const freeRows = generateNotifications({ now, students: [student], preferences: [prefs], championships: [freeEvent] });
  assert.ok(freeRows.some(row => row.category === 'announcement'));
  assert.equal(freeRows.some(row => row.category === 'championship_reminder'), false);
});

test('daily routine is fully suppressed when in-app notifications are disabled', () => {
  const rows = generateNotifications({ now, students: [student], preferences: [{ ...prefs, in_app_enabled: false }] });
  assert.deepEqual(rows, []);
});

test('weekly summary is based on actual activity from the prior week', () => {
  const monday = new Date('2026-05-11T19:00:00.000Z'); // Monday 20:00 Lagos
  const rows = generateNotifications({ now: monday, students: [student], preferences: [prefs], attempts: [soloAttempt('2026-05-06T09:00:00.000Z')] });
  const summary = rows.find(row => row.category === 'weekly_summary');
  assert.ok(summary);
  assert.match(summary.body, /1 solo practice session/);
  assert.equal(summary.metadata.sessions, 1);
});

test('scheduled Worker reads existing activity and submits only generated notifications through the service role', async t => {
  const prior = globalThis.fetch;
  const captured = [];
  const env = { SUPABASE_URL: 'https://supabase.example.test', SUPABASE_SERVICE_ROLE_KEY: 'test-service-role' };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    captured.push({ url, init });
    assert.equal(init.headers.apikey, env.SUPABASE_SERVICE_ROLE_KEY);
    assert.equal(init.headers.Authorization, `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`);
    if (url.pathname.endsWith('/students')) return Response.json([student]);
    if (url.pathname.endsWith('/notification_preferences')) return Response.json([prefs]);
    if (url.pathname.endsWith('/solo_attempts')) return Response.json([]);
    if (url.pathname.endsWith('/quizzes')) return Response.json([]);
    if (url.pathname.endsWith('/championship_registrations')) return Response.json([]);
    if (url.pathname.endsWith('/student_notifications')) return Response.json(JSON.parse(init.body));
    throw new Error(`Unexpected Worker request ${url.pathname}`);
  };
  t.after(() => { globalThis.fetch = prior; });
  const result = await runNotificationCycle(env, now);
  assert.equal(result.candidates, 1);
  assert.equal(result.inserted, 1);
  const write = captured.find(item => item.url.pathname.endsWith('/student_notifications'));
  assert.equal(write.init.method, 'POST');
  assert.equal(write.url.searchParams.get('on_conflict'), 'student_id,dedupe_key');
  assert.match(write.init.headers.Prefer, /ignore-duplicates/);
  const payload = JSON.parse(write.init.body);
  assert.equal(payload[0].category, 'study_reminder');
  assert.equal(String(payload[0].student_id), '7');
});
