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

test('students can replay the tour and it points to the existing floating Tutor launcher', () => {
  assert.match(dashboard, /id="pp-tour-replay"/);
  assert.doesNotMatch(dashboard, /id="tutor-button"/);
  assert.doesNotMatch(dashboard, /id="admin-login-button"/);
  assert.match(source, /\.pp-assistant-launcher/);
  assert.match(source, /small floating Pilot AI Tutor/);
});

test('tour explains results, joining and creating quizzes, leaderboard, and Premium group chat', () => {
  assert.match(source, /selector: '#results-button', title: 'View Results'/);
  assert.match(source, /selector: '#join-quiz-button', title: 'Join Quiz'/);
  assert.match(source, /selector: '#create-quiz-button', title: 'Create Quiz'/);
  assert.match(source, /selector: '#leaderboard-button', title: 'Leaderboard'/);
  assert.match(source, /premiumActive \? \[\{ selector: '#group-chat-button'/);
});

test('tour covers current quiz, progress/streak, novel, Premium, Championship and notifications', () => {
  for (const selector of ['#start-quiz-button', '#progress-button', '#novel-button', '#upgrade-button']) {
    assert.ok(source.includes(selector), `missing tour target ${selector}`);
  }
  assert.match(source, /title: 'Championships'/);
  assert.match(source, /title: 'Pilot AI Tutor'/);
  assert.match(source, /#pp-notification-bell/);
  assert.match(source, /title: 'Notification Centre'/);
});
