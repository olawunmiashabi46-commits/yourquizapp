import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const client = readFileSync(new URL('../script/notifications.js', import.meta.url), 'utf8');
const schema = readFileSync(new URL('../supabase/migrations/20261226153233_create_student_notifications_and_preferences.sql', import.meta.url), 'utf8');
const dashboard = readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');

test('notification centre reads only the signed-in student and supports read markers', () => {
  assert.match(client, /\.eq\('student_id', student\.id\)/);
  assert.match(client, /\.update\(\{ read_at: new Date\(\)\.toISOString\(\) \}\)/);
  assert.match(client, /Mark all read/);
  assert.match(dashboard, /id="pp-notification-bell"/);
});

test('notification text is rendered as text and links are constrained to the same origin', () => {
  assert.match(client, /title\.textContent = row\.title/);
  assert.match(client, /body\.textContent = row\.body/);
  assert.match(client, /url\.origin === location\.origin/);
});

test('preferences support Championship, study, streak, weekly summary, days, time and quiet hours', () => {
  for (const name of ['championship_enabled','study_enabled','streak_enabled','weekly_summary_enabled','study_days','preferred_time','quiet_start','quiet_end','timezone']) {
    assert.ok(client.includes(name), `missing preference ${name}`);
    assert.ok(schema.includes(name), `missing schema column ${name}`);
  }
});

test('server-only delivery tables and unique per-student dedupe keys are defined', () => {
  assert.match(schema, /unique \(student_id, dedupe_key\)/);
  assert.match(schema, /notification_delivery_log/);
  assert.match(schema, /revoke all on public\.student_notifications.*from anon, authenticated/);
  assert.match(schema, /grant all on public\.student_notifications.*to service_role/);
});

test('push preference remains off and clearly unavailable until a real push subscription is implemented', () => {
  assert.match(schema, /push_enabled boolean not null default false/);
  assert.match(client, /server-side delivery configuration/);
  assert.match(client, /push_enabled: false/);
});
