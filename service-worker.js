const CACHE_NAME = 'preppilot-public-v3';
const APP_SHELL = [
  '/index.html', '/offline.html', '/manifest.webmanifest', '/pwa-register.js',
  '/style/preppilot.css', '/style/aurora.css', '/style/polish.css', '/style/assistant.css',
  '/script/web-assistant.js', '/vendor/react/react.production.min.js',
  '/vendor/react/react-dom.production.min.js', '/icons/preppilot.svg',
  '/icons/preppilot-192.png', '/icons/preppilot-512.png'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('preppilot-public-') && key !== CACHE_NAME).map(key => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match(request)) || (await caches.match('/offline.html'))));
    return;
  }
  // Cache public static assets only; never persist authenticated API/data responses.
  if (/\.(?:css|js|png|svg|webmanifest|woff2?)$/i.test(url.pathname)) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(request, copy)); }
      return response;
    })));
  }
});
