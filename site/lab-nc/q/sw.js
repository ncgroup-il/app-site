// 📲 קליטה מהירה (NC Office): הדף נשמר בטלפון, כך שהוא נפתח גם בלי אינטרנט.
// בכל פתיחה עם חיבור — הגרסה העדכנית נמשכת ברקע ונשמרת לפעם הבאה. פניות לשרת לא עוברות כאן (רק קבצי הדף מאותו אתר).
var C = 'ncq-v2', FILES = ['/lab-nc/q/', '/lab-nc/q/manifest.json', '/icons/q-192.png', '/icons/q-512.png', '/icons/q-apple.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(C).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (K) { return Promise.all(K.filter(function (k) { return k.indexOf('ncq-') === 0 && k !== C; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  var key = r.mode === 'navigate' ? '/lab-nc/q/' : u.pathname;
  if (r.mode !== 'navigate' && FILES.indexOf(key) < 0) return;
  e.respondWith(caches.open(C).then(function (c) {
    return c.match(key).then(function (hit) {
      var net = fetch(r, { cache: 'no-store' }).then(function (res) { if (res && res.ok && !res.redirected) c.put(key, res.clone()); return res; });
      if (hit) { e.waitUntil(net.catch(function () { })); return hit; }
      return net;
    });
  }));
});
