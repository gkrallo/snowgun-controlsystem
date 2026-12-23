/* Service worker för gästsidan: tar BARA emot notiser.

   Den sparar ingenting och tar inte hand om sidans hämtningar (ingen
   fetch-händelse), så sidan kan aldrig visa gamla uppgifter ur en cache.
   Notiserna kommer från molnfunktionen gastvakt (functions/index.js) när
   spåret är nyspårat, när det stängs eller när snögruppen skriver på
   anslagstavlan. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
  const titel = typeof d.titel === 'string' && d.titel ? d.titel.slice(0, 80) : 'Sparbanksspåret';
  const text = typeof d.text === 'string' ? d.text.slice(0, 240) : '';
  const tag = typeof d.tag === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(d.tag) ? d.tag : 'skidspar';
  e.waitUntil(self.registration.showNotification(titel, { body: text, tag, icon: './skidakare-192.png', badge: './skidakare-notis-96.png' }));
});

// Ett tryck på notisen öppnar sidan, eller visar den om den redan är öppen.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(lista => {
    for (const c of lista) if (new URL(c.url).origin === self.location.origin && 'focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});
