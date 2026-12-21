import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('service worker prefers network for navigation and assets and only uses Cache Storage offline', async () => {
  const sw = await read('../service-worker.js');
  assert.match(sw, /preppilot-public-v4/);
  assert.match(sw, /fetch\(request, \{ cache: 'no-store' \}\)/);
  assert.match(sw, /fetch\(request, \{ cache: 'no-cache' \}\)/);
  assert.match(sw, /return \(await caches\.match\(request\)\) \|\| Response\.error\(\)/);
  assert.doesNotMatch(sw, /caches\.match\(request\)\.then\(cached\s*=>\s*cached\s*\|\|\s*fetch/);
  assert.match(sw, /key !== CACHE_NAME/);
});

test('Pages headers prevent stale HTML and service-worker scripts; build output includes rules', async () => {
  const headers = await read('../_headers');
  const build = await read('../scripts/build-check.cjs');
  assert.match(headers, /\/\*\n\s+Cache-Control: public, max-age=0, must-revalidate/);
  assert.match(headers, /\/index\.html\n\s+Cache-Control: no-store, no-cache, must-revalidate/);
  assert.match(headers, /\/service-worker\.js\n\s+Cache-Control: no-store, no-cache, must-revalidate/);
  assert.match(build, /entry\.name === '_headers'/);
  assert.match(build, /versioned CSS references/);
});

test('service worker updates are checked without consulting the browser HTTP cache', async () => {
  const registration = await read('../pwa-register.js');
  assert.match(registration, /updateViaCache: 'none'/);
  assert.match(registration, /registration\.update\(\)/);
});
