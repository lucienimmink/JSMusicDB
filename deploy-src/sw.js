// Takes the place of the app's service worker from when the app lived at the
// root of www.jsmusicdb.com. That worker answers every address there with the
// app it has cached, the website's too, and a browser keeps it until another
// one is at its address: this one, which only clears up. The app's own worker
// is at /app/sw.js now.
//
// Keep this file: someone may open the app again after a long time.
const APP = '/app/';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      // Only the old app's files. The other caches (the collection, images,
      // plugins) are shared by name with the app's new worker.
      await caches.delete(`workbox-precache-v2-${self.registration.scope}`);
      await self.registration.unregister();
      for (const client of await self.clients.matchAll({ type: 'window' })) {
        const { pathname, search } = new URL(client.url);
        const path = pathname.startsWith(APP)
          ? pathname
          : APP + pathname.slice(1);
        // not awaited: a page that can't go there must not hold up the others
        client.navigate(path + search).catch(() => undefined);
      }
    })(),
  );
});
