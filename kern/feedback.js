/* feedback.js – Seite „Feedback“ der Klassen-App (Reihen-Feedback; einzige Quelle der Fragen im Code). pwa_bauen.py hängt sie vor PM.start an,
   wenn das Klassen-Manifest ein Feld „feedback“ hat. Erwartet davor:
   window.PM_FEEDBACK = { formular: '<Formular-ID>', tage: ['JJJJ-MM-TT', …], app: '<App-ID>' , felder: { F2: 'r…', …, F15: 'r…' } }.
   Die Feld-IDs des eigenen Microsoft-Forms-Formulars stehen im Manifest unter „felder“ (Schlüssel F2 … F15 wie in FRAGEN);
   eine Frage ohne Feld-ID wird nicht vorausgefüllt.
   Sichtbar nur am Feedback-Tag: Menüpunkt, wenn heute in „tage“ steht (Rückgabetage laut Reihenplan), oder nach dem
   QR-Code der LehrerApp „…/#/seite/feedback/<heute>“ (schaltet nur für dieses Datum frei). Sonst ist die Seite geschlossen.
   Datenschutz: Der Entwurf bleibt nur auf dem Gerät (eigener Schlüssel, nicht im Rucksack-Export).
   Die App sendet nichts; sie baut nur einen vorausgefüllten Forms-Link, den die Lernenden selbst öffnen
   und in Forms selbst absenden. Den Hinweis beim Verlassen der App zeigt pwa.js.
   Regeln wie im Kern: ES2020, alles in try/catch, keine Browser-Dialoge. */
(() => {
  'use strict';
  const C0 = window.PM_FEEDBACK;
  if (!C0 || !C0.formular) { return; }
  /* Feld-IDs kommen aus PM_FEEDBACK.felder (eigenes Formular). */
  const FELD_IDS = {};
  const FORMS = 'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=';
  const C = Object.assign({}, C0, {
    formular: FORMS + encodeURIComponent(C0.formular),
    felder: Object.assign({}, FELD_IDS, C0.felder || {})
  });
  const S = PM._intern.S;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* Optionstexte zeichengenau wie im Formular (Vorausfüllung klappt nur bei exakt gleichem Text). */
  const S4 = ['Trifft nicht zu', 'Trifft eher nicht zu', 'Trifft eher zu', 'Trifft zu'];
  const FRAGEN = [
    { k: 'F2', typ: 'wahl', text: 'Das Tempo der Reihe war …', opt: ['Zu langsam', 'Passte', 'Zu schnell'] },
    { k: 'F3', typ: 'wahl', text: 'Mir war klar, wofür ich das Thema im Beruf oder in der Prüfung brauche.', opt: S4 },
    { k: 'F4', typ: 'wahl', text: 'Die Aufträge waren klar formuliert.', opt: S4 },
    { k: 'F5', typ: 'wahl', text: 'Wenn ich feststeckte, kam ich weiter (Hilfekarten, Team, Lehrkraft).', opt: S4 },
    { k: 'F6', typ: 'wahl', text: 'Die Arbeit hat zum Unterricht gepasst.', opt: S4 },
    { k: 'F7', typ: 'wahl', text: 'Die LernApp hat mir beim Lernen geholfen.', opt: S4.concat('Nicht genutzt') },
    { k: 'F8', typ: 'wahl', text: 'Die LernApp lief auf meinem Gerät …', opt: ['Ohne Probleme', 'Mit kleinen Problemen', 'Gar nicht', 'Nicht genutzt'] },
    { k: 'F9', typ: 'wahl', text: 'Ich benutze hauptsächlich …', opt: ['Android Handy', 'iPhone', 'Tablet oder iPad', 'Laptop oder PC', 'Keine Angabe'] },
    { k: 'F10', typ: 'module', text: 'Diese Module haben mir am meisten geholfen (höchstens 2).' },
    { k: 'F11', typ: 'module', text: 'Dieses Modul war verwirrend oder überflüssig (höchstens 2).' },
    { k: 'F13', typ: 'text', text: 'Das soll bleiben:' },
    { k: 'F14', typ: 'text', text: 'Das würde ich ändern:' },
    { k: 'F15', typ: 'text', text: 'Mein Wunsch an die LernApp:' }
  ];
  const MAX_MODULE = 2;

  /* ---------- Feedback-Tag ---------- */
  const heute = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const FREIGABE = () => 'kaimling.' + C.app + '.feedbackTag';
  function freigabeAusAdresse() {
    try {
      const t = (location.hash.match(/^#\/seite\/feedback\/(\d{4}-\d{2}-\d{2})$/) || [])[1];
      if (t && t === heute()) { localStorage.setItem(FREIGABE(), t); }
    } catch (e) { /* egal */ }
  }
  function aktiv() {
    const h = heute();
    if (Array.isArray(C.tage) && C.tage.indexOf(h) >= 0) { return true; }
    try { return localStorage.getItem(FREIGABE()) === h; } catch (e) { return false; }
  }
  // Der Kern baut das Menü nur einmal beim Start; nach dem QR in der laufenden App den Punkt nachtragen.
  function menue() {
    try {
      const nav = document.querySelector('nav.nav'); if (!nav || !aktiv() || nav.querySelector('[data-nav="seite-feedback"]')) { return; }
      const a = document.createElement('a'); a.href = '#/seite/feedback'; a.setAttribute('data-nav', 'seite-feedback'); a.textContent = 'Feedback';
      nav.insertBefore(a, nav.querySelector('[data-nav="buch"]'));
    } catch (e) { /* egal */ }
  }
  freigabeAusAdresse();
  // Vor dem Kern angemeldet (popstate kommt vor hashchange), läuft also vor dessen Neuzeichnen.
  ['popstate', 'hashchange'].forEach(t => window.addEventListener(t, () => { freigabeAusAdresse(); setTimeout(menue, 0); }));

  /* ---------- Entwurf (nur auf dem Gerät) ---------- */
  const SCHLUESSEL = () => 'kaimling.' + C.app + '.feedback';
  const leer = () => ({ a: {}, t: 0 });
  function lesen() { try { return JSON.parse(localStorage.getItem(SCHLUESSEL()) || 'null') || leer(); } catch (e) { return leer(); } }
  function schreiben(d) { try { d.t = Date.now(); localStorage.setItem(SCHLUESSEL(), JSON.stringify(d)); } catch (e) { /* nur im Speicher */ } }
  function loeschen() { try { localStorage.removeItem(SCHLUESSEL()); } catch (e) { /* egal */ } }

  /* ---------- Vorausgefüllter Link ---------- */
  // Auswahl: JSON-Zeichenkette in Anführungszeichen, Text: roh; beides URL-kodiert (Format: Reihen_Feedback.md 1).
  function link(a) {
    const teile = [];
    FRAGEN.forEach(f => {
      const id = C.felder[f.k]; const v = a[f.k];
      if (!id || v === undefined || v === null) { return; }
      let wert;
      if (f.typ === 'wahl') { if (f.opt.indexOf(v) < 0) { return; } wert = JSON.stringify(v); }
      else if (f.typ === 'module') { if (!Array.isArray(v) || !v.length) { return; } wert = v.join('; '); }
      else { wert = String(v).trim(); if (!wert) { return; } }
      teile.push(encodeURIComponent(id) + '=' + encodeURIComponent(wert));
    });
    return C.formular + (teile.length ? (C.formular.indexOf('?') >= 0 ? '&' : '?') + teile.join('&') : '');
  }
  const beantwortet = a => FRAGEN.filter(f => { const v = a[f.k]; return Array.isArray(v) ? v.length > 0 : (v !== undefined && String(v).trim() !== ''); }).length;

  /* ---------- Darstellung ---------- */
  function frageHtml(f, a) {
    const v = a[f.k];
    if (f.typ === 'wahl') {
      return f.opt.map(o => `<label class="fb-opt"><input type="radio" name="fb-${f.k}" value="${esc(o)}"${v === o ? ' checked' : ''}> ${esc(o)}</label>`).join('');
    }
    if (f.typ === 'module') {
      const gew = Array.isArray(v) ? v : [];
      return S.modules.map(mod => `<label class="fb-opt"><input type="checkbox" name="fb-${f.k}" value="${esc(mod.titel)}"${gew.indexOf(mod.titel) >= 0 ? ' checked' : ''}${gew.length >= MAX_MODULE && gew.indexOf(mod.titel) < 0 ? ' disabled' : ''}> ${esc(mod.titel)}</label>`).join('')
        || '<p class="small">Noch keine Module in dieser App.</p>';
    }
    return `<textarea name="fb-${f.k}" rows="3" maxlength="1000">${esc(v || '')}</textarea>`;
  }
  function inhalt() {
    if (!aktiv()) {
      return `<div class="card" id="fb-zu"><h2>Feedback</h2><p>Die Feedback-Runde ist gerade geschlossen. Sie öffnet am Tag der Rückgabe – über das Menü oder den QR-Code deiner Lehrkraft.</p></div>`;
    }
    const d = lesen();
    return `<div class="card" id="fb">
      <h2>Feedback zur Reihe</h2>
      <p><b>Freiwillig und anonym.</b> Deine Antworten bleiben auf diesem Gerät, bis du selbst auf „Weiter zu Forms“ tippst. Dort siehst du alles noch einmal und schickst es selbst ab – ohne deinen Namen. Schreib nichts, woran man dich erkennt. Alle Fragen kannst du auslassen.</p>
      ${FRAGEN.map((f, i) => `<fieldset class="fb-frage"><legend><b>${i + 1}.</b> ${esc(f.text)}</legend>${frageHtml(f, d.a)}</fieldset>`).join('')}
      <p class="small" id="fb-stand">${beantwortet(d.a)} von ${FRAGEN.length} Fragen beantwortet.</p>
      <div class="knoepfe"><a class="btn primary" id="fb-weiter" href="${esc(link(d.a))}" target="_blank" rel="noopener noreferrer">Weiter zu Forms ↗</a>
      <button class="btn" type="button" id="fb-loeschen">Entwurf löschen</button></div>
      <p class="small">Nach dem Absenden in Forms kannst du hier den Entwurf löschen. Gesendet wird nur, was du in Forms abschickst.</p>
    </div>`;
  }

  /* ---------- Bedienung (Ereignisse am Dokument, weil der Kern die Seite als HTML einsetzt) ---------- */
  function erfassen() {
    const box = document.getElementById('fb'); if (!box) { return; }
    const a = {};
    FRAGEN.forEach(f => {
      const els = Array.prototype.slice.call(box.querySelectorAll(`[name="fb-${f.k}"]`));
      if (f.typ === 'wahl') { const c = els.find(x => x.checked); if (c) { a[f.k] = c.value; } }
      else if (f.typ === 'module') {
        const gew = els.filter(x => x.checked).map(x => x.value);
        if (gew.length) { a[f.k] = gew; }
        els.forEach(x => { x.disabled = !x.checked && gew.length >= MAX_MODULE; });
      } else if (els[0] && els[0].value.trim()) { a[f.k] = els[0].value; }
    });
    schreiben({ a });
    const w = document.getElementById('fb-weiter'); if (w) { w.href = link(a); }
    const s = document.getElementById('fb-stand'); if (s) { s.textContent = `${beantwortet(a)} von ${FRAGEN.length} Fragen beantwortet.`; }
  }
  ['change', 'input'].forEach(t => document.addEventListener(t, ev => {
    try { if (ev.target && ev.target.closest && ev.target.closest('#fb')) { erfassen(); } } catch (e) { /* egal */ }
  }));
  document.addEventListener('click', ev => {
    try {
      if (!ev.target || !ev.target.closest || !ev.target.closest('#fb-loeschen')) { return; }
      loeschen();
      const box = document.getElementById('fb'); if (!box) { return; }
      box.querySelectorAll('input').forEach(x => { x.checked = false; x.disabled = false; });
      box.querySelectorAll('textarea').forEach(x => { x.value = ''; });
      erfassen(); loeschen();
      PM.sag('Entwurf gelöscht.', 'tipp', 3000);
    } catch (e) { /* egal */ }
  });

  try {
    const st = document.createElement('style'); st.id = 'fb-css';
    st.textContent = '#fb fieldset.fb-frage{border:0;border-top:1px solid var(--p-silber);margin:0;padding:.7rem 0}' +
      '#fb legend{float:left;width:100%;padding:0;margin-bottom:.4rem;font-weight:normal}#fb legend+*{clear:both}' +
      '#fb .fb-opt{display:block;padding:.3rem 0;cursor:pointer}#fb .fb-opt input{margin-right:.4rem}' +
      '#fb textarea{width:100%;box-sizing:border-box;font:inherit;padding:.4rem;border:2px solid var(--p-kontur);border-radius:8px}';
    document.head.appendChild(st);
  } catch (e) { /* egal */ }

  PM.registerSeite({ id: 'feedback', titel: 'Feedback', get nav() { return aktiv() ? 'Feedback' : ''; }, inhalt });
  PM._feedbackLink = link;  // für Tests
})();
