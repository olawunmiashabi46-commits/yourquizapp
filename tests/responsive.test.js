import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const globalSafety = readFileSync(new URL('../style/responsive-safety.css', import.meta.url), 'utf8');
const tutorCss = readFileSync(new URL('../style/tutor-workspace.css', import.meta.url), 'utf8');
const tutorMarkup = readFileSync(new URL('../tutor.html', import.meta.url), 'utf8');
const tutorUi = readFileSync(new URL('../script/web-assistant.js', import.meta.url), 'utf8');
const dashboardCss = readFileSync(new URL('../style/dashboard-layout.css', import.meta.url), 'utf8');
const dashboardBaseCss = readFileSync(new URL('../style/dashboard.css', import.meta.url), 'utf8');
const dashboardHtml = readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');
const appShellJs = readFileSync(new URL('../script/app-shell.js', import.meta.url), 'utf8');
const appShellCss = readFileSync(new URL('../style/app-shell.css', import.meta.url), 'utf8');
const pwaRegister = readFileSync(new URL('../pwa-register.js', import.meta.url), 'utf8');

test('global responsive layer wraps text and constrains common layout/media without hiding overflow', () => {
  assert.match(globalSafety, /overflow-wrap:\s*anywhere/);
  assert.match(globalSafety, /max-width:\s*100%/);
  assert.match(globalSafety, /min-width:\s*0/);
  assert.match(globalSafety, /\.table-wrap, \.table-responsive/);
  assert.doesNotMatch(globalSafety, /overflow-x:\s*(?:hidden|clip)/);
});

test('dashboard separates its section header from cards and keeps floating controls in document flow', () => {
  assert.match(dashboardHtml, /class="prep-overview dashboard-section"[\s\S]*?class="dashboard-section__header"[\s\S]*?class="dashboard-section__body"[\s\S]*?class="stat-grid"/);
  assert.match(dashboardHtml, /class="dashboard-section dashboard-card"[\s\S]*?class="dashboard-section__header"[\s\S]*?class="dashboard-section__body"/);
  assert.match(dashboardCss, /--pp-section-space:\s*22px/);
  assert.match(dashboardCss, /\.dashboard-section__header[\s\S]*?border-bottom/);
  assert.match(dashboardCss, /\.dashboard-container ~ #pp-assistant-root \.pp-assistant-launcher\s*\{\s*position:\s*static/);
  assert.match(dashboardCss, /#pp-install-app,[\s\S]*?position:\s*static\s*!important/);
  assert.match(dashboardBaseCss, /\.dashboard-container ~ #pp-assistant-root \.pp-assistant-launcher\{position:static/);
  assert.match(dashboardBaseCss, /\.dashboard-container ~ #pp-install-app,[\s\S]*?position:static!important/);
  assert.match(dashboardCss, /@media\s*\(max-width:\s*640px\)/);
});

test('authenticated app shell uses the repository logo and favicon across protected routes', () => {
  assert.match(appShellJs, /icons\/preppilot\.svg/);
  assert.match(appShellJs, /dataset\.requireAccount/);
  assert.match(appShellJs, /pp-appbar/);
  assert.match(appShellCss, /\.pp-appbar/);
  assert.match(pwaRegister, /rel = 'icon'/);
  assert.match(dashboardHtml, /rel="icon" type="image\/svg\+xml" href="\/icons\/preppilot\.svg"/);
  assert.match(readFileSync(new URL('../icons/preppilot.svg', import.meta.url), 'utf8'), /<svg/);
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
