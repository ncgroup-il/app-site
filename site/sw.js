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
  // המערכת כבר פתוחה (באותה מערכת) — עוברים אליה ומבקשים לפתוח את הפריט; אחרת פותחים חלון חדש ישר על הפריט
  var u = new URL(url, self.location.origin), base = u.origin + u.pathname, op = u.searchParams.get('open') || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (L) {
    for (var i = 0; i < L.length; i++) if (L[i].url.indexOf(base) === 0 && 'focus' in L[i]) { var c = L[i]; if (op) c.postMessage({ ncOpen: op }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
