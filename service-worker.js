self.addEventListener('install', event => {
    self.skipWaiting();
});

self.addEventListener('activate', event => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});

self.addEventListener('push', event => {
    let payload = {
        title: 'Student Dashboard',
        body: 'You have a new reminder.',
        url: '/'
    };

    if (event.data) {
        try {
            payload = {
                ...payload,
                ...event.data.json()
            };
        } catch {
            payload.body = event.data.text();
        }
    }

    event.waitUntil(
        self.registration.showNotification(payload.title, {
            body: payload.body,
            badge: 'manifest.json',
            icon: 'manifest.json',
            tag: payload.tag || 'student-dashboard-reminder',
            renotify: true,
            requireInteraction: Boolean(payload.requireInteraction),
            data: {
                url: payload.url || '/'
            }
        })
    );
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    const targetUrl = new URL(event.notification.data?.url || '/', self.location.origin).href;

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
            for (const client of clients) {
                if (client.url === targetUrl && 'focus' in client) {
                    return client.focus();
                }
            }

            return self.clients.openWindow(targetUrl);
        })
    );
});
