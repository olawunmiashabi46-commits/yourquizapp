import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pwa = readFileSync(new URL('../pwa-register.js', import.meta.url), 'utf8');
const polish = readFileSync(new URL('../style/polish.css', import.meta.url), 'utf8');
const adminShell = readFileSync(new URL('../style/admin-shell.css', import.meta.url), 'utf8');
const adminShellJs = readFileSync(new URL('../script/admin-shell.js', import.meta.url), 'utf8');
const championshipCss = readFileSync(new URL('../style/admin-championship.css', import.meta.url), 'utf8');
const subjectsCss = readFileSync(new URL('../style/admin.css', import.meta.url), 'utf8');
const questionCss = readFileSync(new URL('../style/add-question.css', import.meta.url), 'utf8');

test('admin shell is attached on both clean Cloudflare routes and .html routes', () => {
  assert.ok(pwa.includes('adminHtmlPaths.flatMap(path => [path, path.replace(/'));
  assert.ok(pwa.includes(".html$/, '')]));"));
  assert.ok(pwa.includes('if (adminPaths.has(location.pathname))'));
  assert.ok(pwa.includes("document.body.classList.add('pp-admin-page')"));
  assert.ok(pwa.includes('/style/admin-shell.css'));
});

test('admin navigation has spaced desktop links and an accessible mobile menu with sign-out retained', () => {
  assert.match(adminShell, /gap:\s*clamp\(/);
  assert.match(adminShell, /@media\s*\(max-width:\s*1120px\)/);
  assert.match(adminShell, /\.pp-admin-menu-toggle\s*\{\s*display:\s*inline-flex/);
  assert.match(adminShell, /data-menu-open="true"/);
  assert.match(adminShellJs, /aria-expanded="false"/);
  assert.match(adminShellJs, /setAttribute\('aria-expanded'/);
  assert.match(adminShellJs, /\.pp-admin-signout/);
});

test('admin pages move the install prompt into normal flow to avoid covering controls', () => {
  assert.match(adminShell, /body\.pp-admin-page #pp-install-app,[\s\S]*?position:\s*static !important/);
  assert.match(adminShell, /body\.pp-admin-page #pp-ios-install-help/);
  assert.match(pwa, /document\.body\.classList\.add\('pp-admin-page'\)/);
});

test('Championship layout uses full width, centered responsive content instead of a side-by-side flex body', () => {
  assert.match(championshipCss, /body\s*\{[\s\S]*?display:\s*block/);
  assert.match(championshipCss, /\.create-container\s*\{[\s\S]*?width:\s*min\(100%,\s*900px\)/);
  assert.match(championshipCss, /input:not\(\[type=checkbox\]\)/);
  assert.match(championshipCss, /@media\s*\(max-width:\s*600px\)/);
});

test('Add Questions and Add Question pages use consistent responsive gradient headings and bounded forms', () => {
  assert.match(subjectsCss, /\.dashboard-header\s*\{[\s\S]*?align-items:\s*center/);
  assert.match(subjectsCss, /\.subjects-grid\s*\{[\s\S]*?repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(questionCss, /\.page-header\s*\{[\s\S]*?align-items:\s*center/);
  assert.match(questionCss, /#questionForm\s*\{[\s\S]*?display:\s*grid/);
  assert.match(questionCss, /\.form-group input, \.form-group textarea, \.form-group select/);
  assert.match(subjectsCss, /@media\s*\(max-width:\s*600px\)/);
  assert.match(questionCss, /@media\s*\(max-width:\s*600px\)/);
});

test('admin page subtitle remains readable over the branded gradient header', () => {
  assert.ok(polish.includes('.page-header .subtitle,.dashboard-header .subtitle{color:rgba(255,255,255,.9)!important}'));
});
