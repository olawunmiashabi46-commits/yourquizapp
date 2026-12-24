#!/usr/bin/env node
// Validate and stage PrepPilot's existing multi-page site for Cloudflare Pages.
// No React/Vite bundler is needed: React 18 UMD is already vendored and the
// existing app is HTML/CSS/JS. Keep Pages Functions at source root, outside dist.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');
const failures = [];
const excludedWalk = new Set(['.git', 'node_modules', '.wrangler', 'dist', 'build', 'coverage']);
function walk(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (excludedWalk.has(entry.name)) continue;
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...walk(target));
    else result.push(target);
  }
  return result;
}
const files = walk(root);
const jsFiles = files.filter(file => file.endsWith('.js') && !file.includes(`${path.sep}vendor${path.sep}`));
for (const file of jsFiles) {
  const checked = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (checked.status !== 0) failures.push(`${path.relative(root, file)}: ${checked.stderr.trim()}`);
}
const manifestPath = path.join(root, 'manifest.webmanifest');
try {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.name !== 'PrepPilot' || manifest.short_name !== 'PrepPilot') failures.push('manifest.webmanifest: expected name and short_name PrepPilot');
  if (manifest.display !== 'standalone' || !manifest.start_url) failures.push('manifest.webmanifest: missing standalone display or start_url');
  for (const icon of manifest.icons || []) {
    const iconPath = path.join(root, icon.src.replace(/^\//, ''));
    if (!fs.existsSync(iconPath)) failures.push(`manifest icon missing: ${icon.src}`);
  }
} catch (error) { failures.push(`manifest.webmanifest: ${error.message}`); }
try {
  const routes = JSON.parse(fs.readFileSync(path.join(root, '_routes.json'), 'utf8'));
  if (routes.version !== 1 || !routes.include?.includes('/api/*')) failures.push('_routes.json: API route include rule is missing');
  for (const required of ['/dashboard.html','/novel.html','/tutor.html','/upgrade.html','/educator-dashboard.html','/dashboard','/novel','/tutor','/upgrade','/educator-dashboard']) {
    if (!routes.include?.includes(required)) failures.push(`_routes.json: protected page route missing ${required}`);
  }
  if (!fs.existsSync(path.join(root, 'functions', '_middleware.js'))) failures.push('Pages protected-page middleware is missing');
  if (!fs.existsSync(path.join(root, 'functions', 'api', 'session.js'))) failures.push('Pages authenticated-session endpoint is missing');
} catch (error) { failures.push(`_routes.json: ${error.message}`); }
for (const html of files.filter(file => file.endsWith('.html'))) {
  const text = fs.readFileSync(html, 'utf8');
  for (const match of text.matchAll(/(?:href|src)=["']([^"']+)["']/gi)) {
    const ref = match[1];
    if (/^(?:https?:|data:|mailto:|tel:|#|javascript:)/i.test(ref)) continue;
    const pathname = decodeURIComponent(ref.split(/[?#]/, 1)[0]);
    if (!pathname) continue;
    const target = path.resolve(path.dirname(html), pathname.replace(/^\//, ''));
    if (!fs.existsSync(target)) failures.push(`${path.relative(root, html)}: missing local reference ${ref}`);
  }
}
if (failures.length) {
  console.error('PrepPilot Cloudflare build checks failed:\n- ' + failures.join('\n- '));
  process.exit(1);
}

// Assemble only deployable static assets. Do not upload functions, dependencies,
// build tooling, database migrations, env templates, or internal documentation.
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
const staticDirs = new Set(['icons', 'script', 'style', 'vendor']);
for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (entry.isDirectory() && staticDirs.has(entry.name)) {
    fs.cpSync(path.join(root, entry.name), path.join(output, entry.name), { recursive: true });
  } else if (entry.isFile() && (/\.html$|\.js$|\.json$|\.webmanifest$/i.test(entry.name) || entry.name === '_routes.json' || entry.name === '_headers')) {
    const source = path.join(root, entry.name);
    const target = path.join(output, entry.name);
    if (/\.html$/i.test(entry.name)) {
      const buildId = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).build;
      let html = fs.readFileSync(source, 'utf8');
      // Apply shared overflow/width safety to every page, including legacy pages
      // that do not yet link the newest common design-system stylesheet.
      if (!html.includes('style/responsive-safety.css')) {
        html = html.replace(/<\/head>/i, `<link rel="stylesheet" href="style/responsive-safety.css">\n</head>`);
      }
      // Query-version local JS/CSS URLs so the browser HTTP cache and older
      // service-worker cache keys cannot confuse assets from successive commits.
      html = html.replace(/((?:src|href)=["'])([^"']+\.(?:css|js))(?:\?[^"']*)?(["'])/gi, (whole, attr, ref, quote) => {
        if (/^(?:https?:|data:|\/\/)/i.test(ref)) return whole;
        return `${attr}${ref}?v=${encodeURIComponent(buildId)}${quote}`;
      });
      fs.writeFileSync(target, html);
    } else {
      fs.copyFileSync(source, target);
    }
  }
}
for (const stagedHtml of walk(output).filter(file => file.endsWith('.html'))) {
  const stagedText = fs.readFileSync(stagedHtml, 'utf8');
  if (!stagedText.includes('style/responsive-safety.css?v=')) failures.push(`${path.relative(output, stagedHtml)}: global responsive-safety stylesheet was not injected`);
}
if (!fs.existsSync(path.join(output, 'index.html'))) failures.push('dist/index.html was not staged');
if (!fs.existsSync(path.join(output, '_routes.json'))) failures.push('dist/_routes.json was not staged');
if (!fs.existsSync(path.join(output, '_headers'))) failures.push('dist/_headers cache policy was not staged');
try {
  const buildId = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).build;
  const builtHome = fs.readFileSync(path.join(output, 'index.html'), 'utf8');
  if (!builtHome.includes(`style/preppilot.css?v=${encodeURIComponent(buildId)}`)) failures.push('dist/index.html is missing build-versioned CSS references');
  if (!builtHome.includes(`pwa-register.js?v=${encodeURIComponent(buildId)}`)) failures.push('dist/index.html is missing build-versioned JavaScript references');
} catch (error) { failures.push(`build asset versioning: ${error.message}`); }
if (!fs.existsSync(path.join(root, 'functions', 'api', 'tutor.js'))) failures.push('Pages Function source missing at functions/api/tutor.js');
if (!fs.existsSync(path.join(root, 'functions', 'api', 'admin-login.js'))) failures.push('Pages admin login Function source missing');
if (failures.length) {
  fs.rmSync(output, { recursive: true, force: true });
  console.error('PrepPilot Cloudflare build checks failed:\n- ' + failures.join('\n- '));
  process.exit(1);
}
const assetCount = walk(output).length;
console.log(`PrepPilot Cloudflare build passed: ${jsFiles.length} JS files, ${files.filter(file => file.endsWith('.html')).length} HTML pages, manifest/icons/routes validated.`);
console.log(`Static assets staged to ./dist (${assetCount} files); Pages Functions remain in ./functions.`);
