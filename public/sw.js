const CACHE_NAME = 'coach-static-v7';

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

/* ------------------------------------------------------------------ */
/* Web Push notifications (iOS 16.4+ Home Screen PWA + Android/Desktop) */
/* ------------------------------------------------------------------ */

self.addEventListener('push', (event) => {
  let payload = {
    title: 'COACH',
    body: 'Open COACH to check your plan.',
    url: '/',
    tag: 'coach-alert',
    type: 'general',
    icon: '/icons/icon-192.png?v=8',
    badge: '/icons/badge-72.png',
    renotify: false,
    requireInteraction: false,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title:
            typeof parsed.title === 'string' && parsed.title.trim()
              ? parsed.title.trim()
              : payload.title,
          body:
            typeof parsed.body === 'string' && parsed.body.trim()
              ? parsed.body.trim()
              : payload.body,
          url:
            typeof parsed.url === 'string' && parsed.url.startsWith('/')
              ? parsed.url
              : '/',
          tag:
            typeof parsed.tag === 'string' && parsed.tag.trim()
              ? parsed.tag.trim()
              : payload.tag,
          type: typeof parsed.type === 'string' ? parsed.type : payload.type,
          icon:
            typeof parsed.icon === 'string' && parsed.icon.trim()
              ? parsed.icon
              : payload.icon,
          badge:
            typeof parsed.badge === 'string' && parsed.badge.trim()
              ? parsed.badge
              : payload.badge,
          renotify: Boolean(parsed.renotify),
          requireInteraction: Boolean(parsed.requireInteraction),
        };
      }
    } catch {
      const text = event.data.text ? event.data.text() : '';
      if (text) {
        payload.body = text.slice(0, 200);
      }
    }
  }

  // Always show a visible notification for every push event (required on iOS Safari PWA)
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
      renotify: payload.renotify,
      requireInteraction: payload.requireInteraction,
      data: {
        url: payload.url,
        type: payload.type,
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawPath =
    event.notification &&
    event.notification.data &&
    typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/';

  const targetUrl = new URL(
    rawPath.startsWith('/') ? rawPath : '/',
    self.location.origin
  ).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin)) {
            try {
              if (client.url !== targetUrl && 'navigate' in client) {
                await client.navigate(targetUrl);
              }
              return await client.focus();
            } catch {
              // Fall through to opening a new window if focus/navigate fails
            }
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  const appServerKey =
    event.oldSubscription &&
    event.oldSubscription.options &&
    event.oldSubscription.options.applicationServerKey;

  if (!appServerKey) return;

  event.waitUntil(
    self.registration.pushManager
      .subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey,
      })
      .then((newSub) => {
        const json = newSub.toJSON();
        if (!json.endpoint || !json.keys || !json.keys.p256dh || !json.keys.auth) {
          return;
        }
        return fetch('/api/notifications/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpoint: json.endpoint,
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
            platform: 'web',
          }),
        });
      })
      .catch(() => {})
  );
});
