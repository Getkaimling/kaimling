/* pwa.js – PWA-Schicht der Klassen-App (einzige Quelle; pwa_bauen.py hängt sie nach PM.start an).
   Aufgaben: Service Worker anmelden, Update erkennen (Banner, Wechsel erst nach Tippen, Speicherstand bleibt),
   beim Zurückkehren nach Updates fragen, Speicher schützen (persist), Installations-Hinweis,
   Hinweis beim ersten Verlassen der App (z. B. Wikipedia). Erwartet davor: window.PM_PWA = { app, version }.
   Regeln wie im Kern: ES2020, alles in try/catch, keine Browser-Dialoge, keine Navigation außer dem Neuladen nach dem Update. */
(function () {
  'use strict';
  var C = window.PM_PWA || {};
  var SCHLUESSEL = 'kaimling.' + C.app + '.pwa';
  function el(id) { return document.getElementById(id); }
  function merker() { try { return JSON.parse(localStorage.getItem(SCHLUESSEL) || '{}') || {}; } catch (e) { return {}; } }
  function merke(k, v) { try { var m = merker(); m[k] = v; localStorage.setItem(SCHLUESSEL, JSON.stringify(m)); } catch (e) { /* egal */ } }

  var css = '#pwa-banner,#pwa-install{padding:.7rem 1rem;font-size:.95rem;border-color:var(--p-kontur);border-style:solid;border-width:0}' +
    '#pwa-banner{position:fixed;left:0;right:0;z-index:60;bottom:0;background:var(--p-gelb2);color:var(--p-schwarz);border-top-width:3px;padding-bottom:calc(.7rem + env(safe-area-inset-bottom))}' +
    '#pwa-install{top:0;background:var(--warn-bg);color:var(--p-schwarz);border-bottom-width:3px;padding-top:calc(.7rem + env(safe-area-inset-top))}' +
    '#pwa-banner .btn,#pwa-install .btn{margin:.3rem .4rem 0 0}' +
    '#pwa-extern{position:fixed;top:0;right:0;bottom:0;left:0;background:rgba(19,16,31,.6);z-index:70;display:flex;align-items:center;justify-content:center;padding:1rem}' +
    '#pwa-extern .card{max-width:28rem}';
  try { var st = document.createElement('style'); st.id = 'pwa-css'; st.textContent = css; document.head.appendChild(st); } catch (e) { /* egal */ }

  /* ---------- Installiert? ---------- */
  function istInstalliert() {
    try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch (e) { return false; }
  }
  function istIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function installHinweis() {
    if (istInstalliert() || merker().installSpaeter === new Date().toISOString().slice(0, 10)) { return; }
    var mobil = /android|mobile/i.test(navigator.userAgent);
    var wie = istIOS()
      ? 'In Safari auf das Teilen-Symbol tippen, dann „Zum Home-Bildschirm“.'
      : mobil ? 'In Chrome oben rechts auf ⋮ tippen, dann „App installieren“.'
        : 'In Chrome oder Edge rechts in der Adressleiste auf das Installieren-Symbol klicken.';
    var d = document.createElement('div'); d.id = 'pwa-install'; d.setAttribute('role', 'status');
    d.innerHTML = '<b>Tipp: Installiere die App.</b> ' + wie + ' Danach nur noch über das Symbol öffnen – nur dort bleibt dein Fortschritt sicher gespeichert.' +
      '<br><button class="btn klein" type="button" id="pwa-spaeter">Später</button>';
    document.body.insertBefore(d, document.body.firstChild);  /* über der Kopfzeile, scrollt mit weg */
    el('pwa-spaeter').onclick = function () { merke('installSpaeter', new Date().toISOString().slice(0, 10)); d.remove(); };
  }

  /* ---------- Speicher schützen ---------- */
  function schuetzen() {
    try { if (navigator.storage && navigator.storage.persist) { navigator.storage.persist().catch(function () { /* egal */ }); } } catch (e) { /* egal */ }
  }

  /* ---------- Service Worker und Update ---------- */
  function bannerZeigen(reg) {
    if (el('pwa-banner')) { return; }
    var d = document.createElement('div'); d.id = 'pwa-banner'; d.setAttribute('role', 'status');
    d.innerHTML = '<b>Neue Version da.</b> Dein Fortschritt bleibt erhalten.<br><button class="btn primary klein" type="button" id="pwa-update">Jetzt aktualisieren</button>';
    document.body.appendChild(d);
    el('pwa-update').onclick = function () {
      try { if (reg.waiting) { reg.waiting.postMessage('jetzt-wechseln'); } else { location.reload(); } } catch (e) { location.reload(); }
    };
  }
  function anmelden() {
    try {
      if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) { return; }
      var neuGeladen = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () { if (!neuGeladen) { neuGeladen = true; location.reload(); } });
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        if (reg.waiting && navigator.serviceWorker.controller) { bannerZeigen(reg); }
        reg.addEventListener('updatefound', function () {
          var neu = reg.installing; if (!neu) { return; }
          neu.addEventListener('statechange', function () {
            if (neu.state === 'installed' && navigator.serviceWorker.controller) { bannerZeigen(reg); }
          });
        });
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') { try { reg.update(); } catch (e) { /* egal */ } }
        });
      }).catch(function () { /* offline ohne SW: App läuft trotzdem */ });
    } catch (e) { /* egal */ }
  }

  /* ---------- Hinweis beim ersten Verlassen der App ---------- */
  document.addEventListener('click', function (ev) {
    try {
      var a = ev.target.closest('a[href]'); if (!a || a.closest('#pwa-extern')) { return; }
      var url = new URL(a.href, location.href);
      if (!/^https?:$/.test(url.protocol) || url.origin === location.origin || merker().hinweisExtern) { return; }
      ev.preventDefault(); ev.stopPropagation();
      var d = document.createElement('div'); d.id = 'pwa-extern'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
      d.innerHTML = '<div class="card"><h2>Du verlässt die Lern-App</h2><p>' + url.hostname.replace(/[<>&"]/g, '') + ' ist ein anderes Angebot. Wenn du weitergehst, sieht diese Seite deine IP-Adresse; es gilt dann ihre Datenschutzerklärung.</p>' +
        '<div class="knoepfe"><a class="btn primary" id="pwa-weiter" target="_blank" rel="noopener noreferrer">Weiter</a><button class="btn" type="button" id="pwa-hier">Hierbleiben</button></div></div>';
      document.body.appendChild(d);
      el('pwa-weiter').href = url.href;
      el('pwa-weiter').onclick = function () { merke('hinweisExtern', true); d.remove(); };
      el('pwa-hier').onclick = function () { d.remove(); };
    } catch (e) { /* egal */ }
  }, true);

  schuetzen();
  anmelden();
  installHinweis();
})();
