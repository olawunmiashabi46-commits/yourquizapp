import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pwa = readFileSync(new URL('../pwa-register.js', import.meta.url), 'utf8');
const polish = readFileSync(new URL('../style/polish.css', import.meta.url), 'utf8');
const adminShell = readFileSync(new URL('../style/admin-shell.css', import.meta.url), 'utf8');

test('admin shell is attached on both clean Cloudflare routes and .html routes', () => {
  assert.ok(pwa.includes('adminHtmlPaths.flatMap(path => [path, path.replace(/'));
  assert.ok(pwa.includes(".html$/, '')]));"));
  assert.ok(pwa.includes('if (adminPaths.has(location.pathname))'));
  assert.ok(pwa.includes('/style/admin-shell.css'));
});

test('admin page subtitle remains readable over the gradient header', () => {
  assert.ok(polish.includes('.page-header .subtitle,.dashboard-header .subtitle{color:rgba(255,255,255,.9)!important}'));
});

test('admin navigation has a mobile horizontal-scroll layout', () => {
  assert.ok(adminShell.includes('@media(max-width:800px)'));
  assert.ok(adminShell.includes('overflow-x:auto'));
});
