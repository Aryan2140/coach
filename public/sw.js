const CACHE_NAME = 'coach-static-v4';

const PRECACHE_ASSETS = [
  '/icons/logo-square.png',
  '/splash/app-launch-splash.jpg',
];

const IMMUTABLE_STATIC_RE = /^\/_next\/static\//;
const MEDIA_ASSET_RE = /^\/(?:icons|splash)\//;

function shouldBypassCache(request, url) {
  if (request.method !== 'GET') return true;
  if (url.origin !== self.location.origin) return true;

  // Always network-only for HTML page navigations, Next.js RSC payloads, APIs, and Supabase requests
  if (request.mode === 'navigate' || request.destination === 'document') return true;
  if ((request.headers.get('accept') || '').includes('text/html')) return true;
  if (url.pathname.startsWith('/api/')) return true;
  if (
    url.searchParams.has('_rsc') ||
    request.headers.get('RSC') === '1' ||
    request.headers.has('Next-Router-State-Tree') ||
    request.headers.has('Next-Router-Prefetch')
  ) {
    return true;
  }
  if (url.pathname === '/manifest.json' || url.pathname === '/sw.js') return true;

  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (shouldBypassCache(request, url)) {
    return;
  }

  const isImmutableNext = IMMUTABLE_STATIC_RE.test(url.pathname);
  const isMediaAsset = MEDIA_ASSET_RE.test(url.pathname);
  if (!isImmutableNext && !isMediaAsset) {
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);

      if (cached && isImmutableNext) {
        return cached;
      }

      const networkPromise = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      return networkPromise;
    })
  );
});
