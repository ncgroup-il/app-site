// התראות קופצות למערכות NC Group: מציג התראה שנשלחה מהשרת, ולחיצה עליה פותחת את המערכת (או מעבירה לחלון שכבר פתוח)
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'עדכון חדש', body: e.data ? e.data.text() : '' }; }
  var url = /^https:\/\/app\.ncgroup\.co\.il\//.test(d.url || '') ? d.url : '/';
  e.waitUntil(self.registration.showNotification(d.title || 'עדכון חדש', {
    body: d.body || '', dir: 'rtl', lang: 'he', icon: '/icons/icon-192.png', badge: '/icons/favicon.png',
    tag: d.tag || undefined, renotify: !!d.tag, requireInteraction: !!d.urgent, data: { url: url }
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (L) {
    for (var i = 0; i < L.length; i++) if (L[i].url.indexOf(url) === 0 && 'focus' in L[i]) return L[i].focus();
    return self.clients.openWindow(url);
  }));
});
