// Alerts only. Nothing is cached, so a stale balance is never shown as current.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))

self.addEventListener('push', e => {
  const a = e.data.json()
  e.waitUntil(Promise.all([
    self.registration.showNotification(a.title, { body: a.body, tag: a.tag, renotify: true, icon: '/icon-192.png', data: { url: a.url } }),
    fetch(`/api/alerts/${a.id}/received`, { method: 'POST' }).catch(() => {}),
  ]))
})

self.addEventListener('notificationclick', e => {
  e.notification.close()
  const url = new URL(e.notification.data.url, self.location.origin).href
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' })
    if (open) { await open.focus(); return open.navigate(url) }
    return self.clients.openWindow(url)
  })())
})
