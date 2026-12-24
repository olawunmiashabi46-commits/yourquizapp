import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const globalSafety = readFileSync(new URL('../style/responsive-safety.css', import.meta.url), 'utf8');
const tutorCss = readFileSync(new URL('../style/tutor-workspace.css', import.meta.url), 'utf8');
const tutorMarkup = readFileSync(new URL('../tutor.html', import.meta.url), 'utf8');
const tutorUi = readFileSync(new URL('../script/web-assistant.js', import.meta.url), 'utf8');
const dashboardCss = readFileSync(new URL('../style/dashboard.css', import.meta.url), 'utf8');
const dashboardHtml = readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');

test('global responsive layer wraps text and constrains common layout/media without hiding overflow', () => {
  assert.match(globalSafety, /overflow-wrap:\s*anywhere/);
  assert.match(globalSafety, /max-width:\s*100%/);
  assert.match(globalSafety, /min-width:\s*0/);
  assert.match(globalSafety, /\.table-wrap, \.table-responsive/);
  assert.doesNotMatch(globalSafety, /overflow-x:\s*(?:hidden|clip)/);
});

test('dashboard separates its section header from cards and keeps floating controls in document flow', () => {
  assert.match(dashboardHtml, /class="prep-overview"[\s\S]*?class="section-heading-row"[\s\S]*?class="stat-grid"/);
  assert.match(dashboardCss, /\.prep-overview\{[^}]*row-gap:20px/);
  assert.match(dashboardCss, /\.dashboard-container ~ #pp-assistant-root \.pp-assistant-launcher\{position:static/);
  assert.match(dashboardCss, /#pp-install-app\{position:static!important/);
  assert.match(dashboardCss, /@media\(max-width:640px\)[\s\S]*?\.prep-overview\{row-gap:18px/);
});

test('Tutor route mounts dedicated workspace and provides mobile drawer, history, and fixed composer layout', () => {
  assert.match(tutorMarkup, /data-require-account="student"/);
  assert.match(tutorMarkup, /style\/tutor-workspace\.css/);
  assert.match(tutorCss, /@media \(max-width: 760px\)/);
  assert.match(tutorCss, /pp-tutor-sidebar/);
  assert.match(tutorCss, /pp-tutor-composer-wrap/);
  assert.match(tutorUi, /pp-tutor-menu-button/);
  assert.match(tutorUi, /Previous conversations/);
  assert.match(tutorUi, /New chat/);
});
