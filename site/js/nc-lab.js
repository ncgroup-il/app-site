// NC Group — דף עוטף לסביבת הניסוי (lab): הכול עובר לשרת בתל אביב, ו-Firestore הוא המקור. אין מנוע ואין Google Sheets בדרך.
// (עותק של nc-fast.js. כשהגרסה הזו תחליף את ההדגמה — שני הקבצים יתאחדו.)
// כל דף לקוח מגדיר רק: window.NCF = { client: '<מפתח לקוח>', codeKey: '<איפה המערכת שומרת את הקוד בדפדפן>' } וטוען את הקובץ הזה.
// ערוץ ישיר: המערכת נטענת ישירות בדף הזה (בלי מסגרת של גוגל), וכל פנייה לשרת היא בקשת fetch למנוע.
// לכל פנייה יש זמן המתנה מוגדר. פנייה שרק קוראת נתונים ונתקעה — נשלחת שוב לבד. פעולה שכותבת לא נשלחת פעמיים.
(function () {
  var APP = ''; // אין מנוע בסביבת הניסוי — כל פנייה הולכת לכתובת שבהגדרות (fast)
  var CFG = window.NCF || {}, CLIENT = String(CFG.client || ''), CODE_KEY = String(CFG.codeKey || 'mk_code');
  // אחסון נפרד בדפדפן: אותו דומיין כמו ההדגמה, ולכן כל מפתח מקבל קידומת של הלקוח — הנתונים השמורים לא מתערבבים
  (function () {
    try {
      var real = window.localStorage, P = CLIENT + ':';
      var fake = { getItem: function (k) { return real.getItem(P + k); }, setItem: function (k, v) { real.setItem(P + k, String(v)); }, removeItem: function (k) { real.removeItem(P + k); },
        clear: function () { Object.keys(real).forEach(function (k) { if (k.indexOf(P) === 0) real.removeItem(k); }); }, key: function (i) { return Object.keys(real).filter(function (k) { return k.indexOf(P) === 0; }).map(function (k) { return k.slice(P.length); })[i] || null; } };
      Object.defineProperty(fake, 'length', { get: function () { return Object.keys(real).filter(function (k) { return k.indexOf(P) === 0; }).length; } });
      Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return fake; } });
    } catch (e) { }
  })();
  var K = new URLSearchParams(location.search).get('k') || '';
  if (!/^[A-Za-z0-9_-]{0,64}$/.test(K)) K = '';
  // טעינת המסך — מהשרת המהיר ב-Firebase (תל אביב). אם הוא לא עונה או לא מכיר את המשתמש — אותה בקשה למנוע, אוטומטית.
  var FAST = String(CFG.fast || ''), FASTN = /^/; // הכול לשרת בתל אביב
  // תשובות סופיות של השרת המהיר (לא מנסים אותן שוב במנוע): כניסה לא תקפה, קוד שגוי, חסימה, אין הרשאה. כל השאר — תקלה, והמנוע מנסה
  function net(e) { return !/SESSION|הקוד לא מוכר|יותר מדי|הפעולה שמורה|המשתמש לא נמצא|המשתמש לא פעיל|הכניסה לא הצליחה|ההגדרה לא הצליחה|הזמן להגדרה עבר/.test(String(e && e.message || e)); }
  var READ = /^(page|asset|load|load2|loginLoad|login|asLogin|perf|getDoc|getPhoto|thumbs|getAgreement)$/;
  var ld = document.getElementById('ld');

  function post(n, a, ms, url) {
    return new Promise(function (res, rej) {
      var done = false, ctl = window.AbortController ? new AbortController() : null;
      var t = setTimeout(function () { if (done) return; done = true; if (ctl) ctl.abort(); rej(new Error('TIMEOUT')); }, ms);
      fetch(url || FAST, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ c: CLIENT, n: n, a: a || [] }), redirect: 'follow', credentials: 'omit', signal: ctl ? ctl.signal : undefined })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (done) return; done = true; clearTimeout(t); if (j.ok) res(j.r); else rej(new Error(j.e)); })
        .catch(function (e) { if (done) return; done = true; clearTimeout(t); rej(e); });
    });
  }
  // מדידה: כל פנייה נרשמת ב-window.NCT — שם, איזה שרת ענה, כמה זמן. לאבחון בלבד, בלי תוכן.
  window.NCT = [];
  function timed(n, via, p) { var t = Date.now(); return p.then(function (r) { NCT.push({ n: n, via: via, ms: Date.now() - t, at: new Date().toTimeString().slice(0, 8) }); return r; }, function (e) { NCT.push({ n: n, via: via, ms: Date.now() - t, err: String(e && e.message || e).slice(0, 60), at: new Date().toTimeString().slice(0, 8) }); throw e; }); }
  function call(n, a) {
    var tries = 0;
    // כניסה: הקוד נבדק בתל אביב (login), והנתונים נטענים מתל אביב (load2) — במקום loginLoad שכולו במנוע
    // ברענון: אם יש כניסה פעילה שמורה בדפדפן, הנתונים נטענים ישר מתל אביב בלי לעבור במנוע.
    // רק אם אין, פגה, המשתמש הושבת או שהקוד הוחלף — בדיקת הקוד מחדש, כמו בכניסה ראשונה.
    // plain: מערכת שהכניסה בה כולה בקוד המערכת (למשל בקשות פרסום) — בלי פיצול כניסה ובלי טביעת אצבע (בינתיים)
    if (n === 'loginLoad' && !CFG.plain) {
      var TK = 'ncf_tok_' + CLIENT, fresh = function () {
        return (isPk(a) ? pkLogin() : call('login', a)).then(function (r1) {
          var L = JSON.parse(r1); hc.then(function (c) { try { localStorage.setItem(TK, JSON.stringify({ c: c, t: L.token })); } catch (e) { } });
          return call('load2', [L.token]).then(function (r2) { var d = JSON.parse(r2); d._tok = L.token; if (!isPk(a)) setTimeout(function () { pkOffer(L.token); }, 3000); return JSON.stringify(d); });
        });
      };
      // בדפדפן נשמר רק תקציר של הקוד (לא הקוד עצמו) — לבדיקה שהכניסה השמורה שייכת לאותו קוד
      var hc = crypto.subtle.digest('SHA-256', new TextEncoder().encode('nc:' + String((a || [])[0] || ''))).then(function (b) { return Array.from(new Uint8Array(b)).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
      return hc.then(function (c) {
      var old = ''; try { var O = JSON.parse(localStorage.getItem(TK) || 'null'); old = O && O.c === c && (String((a || [])[0]) !== PKM || isPk(a)) ? O.t : ''; } catch (e) { }
      if (!old) return fresh();
      return timed('load2', 'firebase', post('load2', [old], 8000, FAST)).then(function (r2) { var d = JSON.parse(r2); d._tok = old; return JSON.stringify(d); })
        .catch(function () { try { localStorage.removeItem(TK); } catch (e) { } return fresh(); });
      });
    }
    // בדיקת הקוד: בשרת המהיר. קוד שגוי או חסימה — התשובה שלו סופית (לא מנסים שוב במנוע, כדי שלא יהיה מעקף להגבלה).
    // תקלה אחרת (רשת, שרת לא עונה) — אותה בקשה למנוע. אחרי כניסה מוצלחת: רישום הכניסה במנוע ברקע.
    if (n === 'login' && !CFG.plain && isPk(a)) return pkLogin();
    if (n === 'login' && !CFG.plain) return timed('login', 'firebase', post('login', a, 8000, FAST)).then(function (r) {
      try { var L = JSON.parse(r); timed('seen', 'firebase', post('seen', [L.token], 15000, FAST)).catch(function () { }); } catch (e) { }
      return r;
    }, function (e) { throw e; });
    // מדידת מהירות: נשלחת ברקע, בלי לחכות לה
    if (n === 'perf') { post(n, a, 15000, FAST).catch(function () { }); return Promise.resolve(JSON.stringify({ ok: true })); }
    // תשובה מהשרת המהיר (כניסה לא תקפה, אין הרשאה) — סופית. רק תקלה בדרך (רשת, אין תשובה, פעולה שלא קיימת שם) — אותה בקשה למנוע
    // אין מנוע: פעולה שקוראת ונתקעה ברשת — נשלחת שוב פעם אחת; פעולה שכותבת לא נשלחת פעמיים (הטרנזקציה בשרת מונעת כפילות רק בתוך שליחה אחת)
    if (FASTN.test(n)) return timed(n, 'firebase', post(n, a, 20000, FAST)).catch(function (e) { if (READ.test(n) && /TIMEOUT|fetch|Network|Load failed|abort/i.test(String(e && e.message || e))) return timed(n, 'firebase', post(n, a, 20000, FAST)); throw e; });
    return slow();
    function slow() { return timed(n, 'engine', once()); }
    function once() {
      return post(n, a, n === 'page' || n === 'asset' ? 15000 : 40000).catch(function (e) {
        var m = String(e && e.message || e);
        if (READ.test(n) && ++tries < 3 && /TIMEOUT|fetch|Network|Load failed|abort/i.test(m)) return once();
        if (/TIMEOUT/.test(m)) throw new Error('השרת לא ענה. נסו שוב בעוד רגע.');
        throw e;
      });
    }
    return once();
  }

  // ================= טביעת אצבע / זיהוי פנים (Passkey) =================
  // אחרי כניסה בקוד: הצעה (פעם אחת, אפשר לדחות ל-30 יום) להיכנס בפעם הבאה בטביעת אצבע / זיהוי פנים.
  // מי שהפעיל: במקום הקוד נשמר בדפדפן סימן (PKM) — הקוד עצמו כבר לא שמור במכשיר. כשהכניסה השמורה פגה (6 שעות),
  // מופיע מסך "כניסה עם טביעת אצבע / זיהוי פנים", ואפשר תמיד לבחור "כניסה עם קוד".
  var PKM = '§pk', PKF = 'ncpk_' + CLIENT, PKNO = 'ncpk_no_' + CLIENT;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function bu(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; }
  function ub(b) { var u = new Uint8Array(b), s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function hashOf(c) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode('nc:' + String(c || ''))).then(function (b) { return Array.from(new Uint8Array(b)).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }); }
  function pkCan() { return !!(window.PublicKeyCredential && navigator.credentials && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) ? PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; }) : Promise.resolve(false); }
  function remember(tok) { return hashOf(PKM).then(function (c) { ls(CODE_KEY, PKM); ls(TK0, JSON.stringify({ c: c, t: tok })); ls(PKF, '1'); }); }
  var TK0 = 'ncf_tok_' + CLIENT;
  // הסימן תקף רק כשהוא באמת שמור בדפדפן (מי שמקליד אותו בשדה הקוד — כמו קוד שגוי)
  function isPk(a) { return String((a || [])[0]) === PKM && String(ls(CODE_KEY)) === PKM; }
  // יציאה מהמערכת (הקוד נמחק מהדפדפן) — מוחקים גם את הכניסה השמורה, כדי שמי שבא אחרי לא ייכנס בה
  var prevCode = null;
  setInterval(function () { var c = ls(CODE_KEY); if (prevCode && !c) ls(TK0, null); prevCode = c; }, 500);
  var CSS = 'position:fixed;z-index:2147483000;font-family:Heebo,Arial,sans-serif;direction:rtl;';
  function el(html, style) { var d = document.createElement('div'); d.setAttribute('style', CSS + style); d.innerHTML = html; document.body.appendChild(d); return d; }
  var BTN = 'display:block;width:100%;min-height:48px;border:0;border-radius:12px;font-size:17px;font-weight:700;cursor:pointer;margin-top:10px;font-family:inherit;';
  function toast_(t) { var d = el(t, 'bottom:24px;left:50%;transform:translateX(-50%);background:#1f1f1f;color:#fff;padding:12px 18px;border-radius:12px;font-size:15px;max-width:90vw;text-align:center'); setTimeout(function () { d.remove(); }, 4200); }

  // הצעה להפעלה — אחרי כניסה בקוד
  function pkOffer(tok) {
    if (ls(PKF) === '1') return; // במכשיר הזה כבר מוגדר — יש כפתור טביעת אצבע במסך הקוד
    var no = +ls(PKNO) || 0; if (no > Date.now()) return;
    pkCan().then(function (ok) {
      if (!ok || !document.body) return;
      // מכינים את האתגר מראש — כך הלחיצה פותחת מיד את טביעת האצבע (בלי זה ספארי חוסם)
      var opts = post('pkRegOpts', [tok], 8000, FAST).then(JSON.parse);
      opts.then(function () {
        var d = el('<div style="font-size:18px;font-weight:800;margin-bottom:6px">👆 להיכנס בפעם הבאה עם טביעת אצבע או זיהוי פנים?</div>' +
          '<div style="font-size:15px;color:#444;line-height:1.5">בלי להקליד קוד. טביעת האצבע או הפנים לא יוצאות מהמכשיר שלך — המערכת מקבלת רק אישור שזו את/ה.</div>' +
          '<button id="ncpky" style="' + BTN + 'background:#1e6b4f;color:#fff">כן, להפעיל</button><button id="ncpkn" style="' + BTN + 'background:#eee;color:#222">לא עכשיו</button>',
          'left:0;right:0;bottom:0;background:#fff;padding:20px 18px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -6px 24px rgba(0,0,0,.18);border-radius:18px 18px 0 0;max-width:560px;margin:0 auto');
        d.querySelector('#ncpkn').onclick = function () { ls(PKNO, String(Date.now() + 30 * 864e5)); d.remove(); };
        d.querySelector('#ncpky').onclick = function () {
          var y = d.querySelector('#ncpky'); if (y.disabled) return; y.disabled = true; y.textContent = '⏳ פותח… אשר/י בחלון שנפתח';
          opts.then(function (o) {
            o.challenge = bu(o.challenge); o.user.id = bu(o.user.id);
            (o.excludeCredentials || []).forEach(function (c) { c.id = bu(c.id); });
            return navigator.credentials.create({ publicKey: o });
          }).then(function (cr) {
            var r = cr.response, j = { id: cr.id, rawId: ub(cr.rawId), type: cr.type, clientExtensionResults: cr.getClientExtensionResults ? cr.getClientExtensionResults() : {}, authenticatorAttachment: cr.authenticatorAttachment || undefined,
              response: { clientDataJSON: ub(r.clientDataJSON), attestationObject: ub(r.attestationObject), transports: r.getTransports ? r.getTransports() : [] } };
            return post('pkReg', [tok, j, navigator.userAgent], 15000, FAST);
          }).then(function () { return remember(tok); }).then(function () { d.remove(); toast_('✅ מהפעם הבאה — כניסה בטביעת אצבע או בזיהוי פנים'); },
            function (e) { d.remove(); var m = String(e && e.name || '') + ' ' + String(e && e.message || e); if (/InvalidState/.test(m)) { remember(tok); toast_('✅ טביעת האצבע כבר מוגדרת במכשיר הזה'); return; } toast_(/NotAllowed|AbortError|cancel/i.test(m) ? 'ההפעלה בוטלה. אפשר להפעיל בכניסה הבאה.' : '❌ ' + m); });
        };
      }, function () { });
    });
  }

  // חתימה במכשיר על אתגר מהשרת → כניסה. מחזיר את תשובת השרת (token + user), כמו כניסה בקוד
  function pkGet(optsP) {
    return optsP.then(function (o) {
      o.challenge = bu(o.challenge); (o.allowCredentials || []).forEach(function (c) { c.id = bu(c.id); });
      return navigator.credentials.get({ publicKey: o });
    }).then(function (cr) {
      var r = cr.response, j = { id: cr.id, rawId: ub(cr.rawId), type: cr.type, clientExtensionResults: cr.getClientExtensionResults ? cr.getClientExtensionResults() : {}, authenticatorAttachment: cr.authenticatorAttachment || undefined,
        response: { clientDataJSON: ub(r.clientDataJSON), authenticatorData: ub(r.authenticatorData), signature: ub(r.signature), userHandle: r.userHandle ? ub(r.userHandle) : undefined } };
      return timed('pkAuth', 'firebase', post('pkAuth', [j], 15000, FAST));
    }).then(function (raw) {
      var L = JSON.parse(raw); timed('seen', 'firebase', post('seen', [L.token], 15000, FAST)).catch(function () { });
      return remember(L.token).then(function () { return raw; });
    });
  }
  function authOpts() { return post('pkAuthOpts', [], 8000, FAST).then(JSON.parse); }

  // מסך כניסה בטביעת אצבע — כשהמערכת מבקשת כניסה והקוד לא שמור (רק הסימן)
  function pkLogin() {
    return new Promise(function (res, rej) {
      if (ld) ld.style.display = 'none';
      var optsP = authOpts(), d = el('<div style="max-width:380px;margin:0 auto;padding:22vh 20px 0;text-align:center"><div style="font-size:44px">👆</div>' +
        '<div style="font-size:21px;font-weight:800;margin:10px 0 6px">כניסה למערכת</div><div style="font-size:15px;color:#555">עם טביעת אצבע או זיהוי פנים</div>' +
        '<button id="ncpkgo" style="' + BTN + 'background:#1e6b4f;color:#fff;margin-top:22px">👆 כניסה</button>' +
        '<button id="ncpkcd" style="' + BTN + 'background:transparent;color:#2d6a9f;font-weight:600;text-decoration:underline">כניסה עם קוד</button><div id="ncpke" style="color:#c0392b;font-size:14px;min-height:20px;margin-top:8px"></div></div>',
        'inset:0;background:#f7f5f0;overflow:auto');
      var go = d.querySelector('#ncpkgo'), ready = function () { go.disabled = true; go.style.opacity = '.5'; optsP.then(function () { go.disabled = false; go.style.opacity = '1'; }, function () { go.disabled = false; go.style.opacity = '1'; }); };
      ready(); var tm = setInterval(function () { if (!document.body.contains(d)) return clearInterval(tm); optsP = authOpts(); ready(); }, 240000);
      d.querySelector('#ncpkcd').onclick = function () {
        clearInterval(tm); ls(CODE_KEY, null); ls(TK0, null); d.remove(); rej(new Error('SESSION'));
        // חזרה למסך הקוד של המערכת
        setTimeout(function () { try { if (typeof window.logout0 === 'function') window.logout0(); else location.reload(); } catch (e) { location.reload(); } }, 0);
      };
      go.onclick = function () {
        if (go.disabled) return; go.disabled = true; go.textContent = '⏳ פותח…';
        d.querySelector('#ncpke').textContent = '';
        pkGet(optsP).then(function (raw) { clearInterval(tm); d.remove(); res(raw); }, function (e) {
          go.textContent = '👆 כניסה'; optsP = authOpts(); ready(); var m = String(e && e.message || e);
          if (/הקוד שלך הוחלף/.test(m)) ls(PKF, null);
          d.querySelector('#ncpke').textContent = /NotAllowed|AbortError|cancel/i.test(m) ? 'לא אושר. נסו שוב, או היכנסו עם הקוד.' : m;
        });
      };
    });
  }

  // במסך הקוד של המערכת: כפתור "כניסה עם טביעת אצבע" — במכשיר שכבר הופעלה בו
  setInterval(function () {
    if (CFG.plain || ls(PKF) !== '1' || !document.body) return;
    var c = document.getElementById('code'); if (!c || document.getElementById('ncpkb')) return;
    var b = document.createElement('button'); b.id = 'ncpkb'; b.type = 'button'; b.textContent = '👆 כניסה עם טביעת אצבע / זיהוי פנים';
    b.setAttribute('style', BTN + 'background:#1e6b4f;color:#fff;margin:12px 0');
    var optsP = authOpts(), tm = setInterval(function () { if (!document.body.contains(b)) clearInterval(tm); else optsP = authOpts(); }, 240000);
    b.onclick = function () { b.disabled = true; pkGet(optsP).then(function () { location.reload(); }, function (e) { b.disabled = false; optsP = authOpts(); var m = String(e && e.message || e); if (/הקוד שלך הוחלף/.test(m)) { ls(PKF, null); b.remove(); } if (!/NotAllowed|AbortError|cancel/i.test(m)) alert(m); }); };
    (c.parentNode || document.body).insertBefore(b, c);
  }, 700);

  function runner(s, f) {
    return {
      withSuccessHandler: function (x) { return runner(x, f); },
      withFailureHandler: function (x) { return runner(s, x); },
      withUserObject: function () { return runner(s, f); },
      api: function (c, n, a) { call(n, a).then(function (r) { if (s) s(r); }, function (e) { if (f) f(e); }); }
    };
  }
  function url_(h) { return location.pathname + location.search + (h ? '#' + h : ''); }
  window.google = { script: {
    run: runner(),
    history: {
      push: function (st, p, h) { history.pushState(st, '', url_(h)); },
      replace: function (st, p, h) { history.replaceState(st, '', url_(h)); },
      setChangeHandler: function (cb) { window.addEventListener('popstate', function (e) { cb({ state: e.state, location: {} }); }); }
    },
    url: { getLocation: function (cb) { var p = {}; new URLSearchParams(location.search).forEach(function (v, k) { p[k] = v; }); cb({ parameter: p, parameters: {}, hash: location.hash.slice(1) }); } },
    host: { close: function () {}, setHeight: function () {}, setWidth: function () {} }
  } };

  var ck = 'ncp_' + CLIENT, old = null;
  try { old = JSON.parse(localStorage.getItem(ck) || 'null'); } catch (e) { }
  call('page', [old && old.v || '']).then(function (r) {
    var x = JSON.parse(r), h;
    if (typeof x === 'string') h = x;
    else if (x.same && old) h = old.h;
    else { h = x.h; if (x.v) try { localStorage.setItem(ck, JSON.stringify({ v: x.v, h: h })); } catch (e) { } }
    h = h.replace('<head>', '<head><script>window.NC_K=' + JSON.stringify(K).replace(/</g, '\\u003c') + ';<\/script>');
    // הסמל, שם האפליקציה וקובץ ההגדרה של הדף העוטף נשמרים גם בדף של המערכת — אחרת "הוסף למסך הבית" מקבל סמל ריק (אות על רקע שחור)
    var keep = ''; try { keep = Array.prototype.map.call(document.head.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"],link[rel="manifest"],meta[name^="apple-"],meta[name="mobile-web-app-capable"],meta[name="theme-color"]'), function (e) { return e.outerHTML; }).join(''); } catch (e) { }
    if (keep) h = h.replace(/<link[^>]+rel="(?:icon|apple-touch-icon|manifest)"[^>]*>/gi, '').replace('<head>', '<head>' + keep);
    document.open(); document.write(h); document.close();
  }, function (e) { ld.textContent = 'לא הצלחנו לפתוח את המערכת (' + (e && e.message || e) + '). נסו לרענן.'; });
})();
