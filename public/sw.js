const CACHE_NAME = 'coach-static-v1';

const STATIC_ASSET_PATTERNS = [
  /^\/_next\/static\//,
  /^\/icons\//,
  /^\/splash\//,
  /^\/manifest\.json$/,
  /\.(?:woff2?|ttf|otf|png|svg|ico|webp)$/i,
];

function isCacheableStaticRequest(request) {
  if (request.method !== 'GET') return false;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;

  // Never cache API routes, auth endpoints, or Next.js RSC payloads
  if (url.pathname.startsWith('/api/')) return false;
  if (url.searchParams.has('_rsc')) return false;
  if (request.headers.get('RSC') === '1') return false;

  return STATIC_ASSET_PATTERNS.some((pattern) => pattern.test(url.pathname));
}

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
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
  if (!isCacheableStaticRequest(request)) return;

  const url = new URL(request.url);
  const isImmutableNextAsset = url.pathname.startsWith('/_next/static/');

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);

      if (cached && isImmutableNextAsset) {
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
