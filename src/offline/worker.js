// Offline support. The build fills in the two lists and the version. Nothing here talks to another site.
const VERSION = '__VERSION__';
const CORE = __CORE__; // needed to train: page, code, font, body
const REST = __REST__; // pictures, fetched quietly afterwards
const CACHE = 'flexplain-' + VERSION;
const home = new URL('./', self.registration.scope).href;

const fetchAll = async (list) => {
  const cache = await caches.open(CACHE);
  // 'reload' skips the browser's own cache, so a new version never keeps an old file
  await Promise.all(list.map(async (path) => {
    const url = new URL(path, home);
    if (await cache.match(url, { ignoreVary: true })) return;
    const answer = await fetch(new Request(url, { cache: 'reload' }));
    if (!answer.ok) throw new Error(path + ' ' + answer.status);
    await cache.put(url, answer);
  }));
};

self.addEventListener('install', (event) => event.waitUntil(fetchAll(CORE)));
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('flexplain-') && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('message', (event) => {
  // the app sends this only when no workout is running
  if (event.data === 'use-new-version') self.skipWaiting();
  if (event.data === 'fetch-pictures') event.waitUntil(fetchAll(REST).catch(() => {}));
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Hosts may add `Vary: Origin`; without ignoreVary the saved script, style and font would not match and the app stays blank
    const saved = await cache.match(request.mode === 'navigate' ? home : request, { ignoreSearch: true, ignoreVary: true });
    return saved ?? fetch(request).catch(() => new Response(null, { status: 504, statusText: 'Offline' })); // not saved yet
  })());
});
