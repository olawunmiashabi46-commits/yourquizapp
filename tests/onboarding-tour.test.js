import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../script/onboarding-tour.js', import.meta.url), 'utf8');
const dashboard = readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');

test('onboarding is scoped to the signed-in student and remembered per account', () => {
  assert.match(source, /pp_onboarding_v1_\$\{student\.id\}/);
  assert.match(source, /if \(!localStorage\.getItem\(storageKey\)\)/);
  assert.match(source, /closeTour\('completed'\)/);
  assert.match(source, /closeTour\('dismissed'\)/);
});

test('students can replay the tour and dashboard exposes the current Tutor entry point', () => {
  assert.match(dashboard, /id="pp-tour-replay"/);
  assert.match(dashboard, /id="tutor-button"/);
  assert.match(source, /#tutor-button/);
});

test('tour covers current quiz, progress/streak, novel, Premium and Championship experiences', () => {
  for (const selector of ['#start-quiz-button', '#progress-button', '#novel-button', '#upgrade-button']) {
    assert.ok(source.includes(selector), `missing tour target ${selector}`);
  }
  assert.match(source, /title: 'Championships'/);
  assert.match(source, /title: 'AI Tutor'/);
  assert.match(source, /#pp-notification-bell/);
  assert.match(source, /title: 'Notification Centre'/);
});
