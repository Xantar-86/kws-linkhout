// De oude stabiliteitsapp (apps/kracht-app) zette deze service worker op de
// gsm's van de spelers. De nieuwe app in de clubsite heeft hem niet nodig:
// deze versie wist zijn cache en meldt zichzelf af.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((k) => Promise.all(k.filter((n) => n.startsWith('kracht-')).map((n) => caches.delete(n))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll())
      .then((clients) => clients.forEach((c) => c.navigate(c.url)))
  );
});
