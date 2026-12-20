/* koffer.js – Methodenkoffer und Lerntagebuch der Klassen-App.
   pwa_bauen.py hängt die Datei in jede Klassen-App vor PM.start an. Erwartet davor:
   window.PM_KOFFER = { app, klasse, untertitel, methoden: [Karten der freigeschalteten Methoden aus inhalte/methoden.json] }.
   Methodenkoffer: zeigt nur freigeschaltete Methoden (Manifest „methoden“, freigeschaltet mit pwa_bauen.py --methode).
   Lerntagebuch: privat, liegt im Speicherstand (S.st.tagebuch) und damit in der Sicherungsdatei (Rucksack);
   Export als PDF (ohne Bibliothek, Schrift Helvetica) zum Herunterladen oder Teilen – nur angehakte Einträge.
   Vorlagen für Methoden, die das Lerntagebuch nutzen (M02 Brief an mich, M13 Fehlerlog, M27 Lernvertrag), erscheinen,
   sobald die Methode freigeschaltet ist. Regeln wie im Kern: ES2020, try/catch, keine Browser-Dialoge. */
(() => {
  'use strict';
  const C = window.PM_KOFFER;
  if (!C || typeof PM === 'undefined' || !PM._intern) { return; }
  const S = PM._intern.S, speichern = PM._intern.speichern;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const METHODEN = Array.isArray(C.methoden) ? C.methoden : [];
  const frei = id => METHODEN.some(x => x.id === id);
  const heute = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const datumDe = d => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d.split('-').reverse().join('.') : '');
  const MAX = 4000;

  /* ---------- Methodenkoffer ---------- */
  // Gezeichnetes Symbol (falls vorhanden);
  // fehlt es, Platzhalter-Kachel mit ID, Farbe je Niveau.
  const symbol = k => {
    const bild = (window.PM_ASSETS || {})['methode_' + k.id], niv = k.niveau === 'anspruchsvoll' ? 'a' : 'l';
    return bild ? `<span class="mk-sym mk-bild" aria-hidden="true"><img class="px" src="${bild}" width="32" height="32" alt=""></span>`
      : `<span class="mk-sym mk-${niv}" aria-hidden="true">${esc(k.id.slice(1))}</span>`;
  };
  function ablauf(t) {
    const teile = String(t).split(/\s*\(\d\)\s*/).filter(Boolean);
    return teile.length > 1 ? `<ol>${teile.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : `<p>${esc(t)}</p>`;
  }
  function methodeKarte(k, offen) {
    const zeile = (l, w) => (w ? `<p><b>${l}:</b> ${esc(w)}</p>` : '');
    const vorlage = VORLAGEN[k.id] ? `<div class="knoepfe"><a class="btn primary" href="#/seite/tagebuch" data-tb-vorlage="${k.id}">Im Lerntagebuch nutzen →</a></div>` : '';
    return `<details class="card mk-karte" id="mk-${k.id}"${offen ? ' open' : ''}><summary>${symbol(k)}<span class="mk-titel"><b>${esc(k.name)}</b><small>${esc(k.id)} · ${esc(k.niveau)} · ${esc(k.zeit)}</small></span></summary>
      <div class="mk-inhalt">${zeile('Wofür', k.wofuer)}${zeile('Sozialform', k.sozialform)}<h3>Ablauf</h3>${ablauf(k.ablauf)}
      <h3>Warum es hilft</h3><p>${esc(k.warum)}</p>${zeile('Material', k.material)}${zeile('Beispiel' + (k.fach ? ' (' + k.fach + ')' : ''), k.beispiel)}${zeile('Hinweis', k.hinweis)}${vorlage}</div></details>`;
  }
  function kofferInhalt(api) {
    const n = METHODEN.length;
    const kopf = api.buehne({ titel: 'Methodenkoffer', unter: n ? `${n} ${n === 1 ? 'Methode' : 'Methoden'} im Koffer – zum Nachschlagen und für dein eigenes Lernen` : 'Noch leer' });
    if (!n) {
      return kopf + '<div class="card"><p>Noch keine Methodenkarte.</p></div>';
    }
    const gruppen = [['leicht', 'Leicht – läuft im normalen Unterricht mit'], ['anspruchsvoll', 'Anspruchsvoll – mit Rollen, Runden oder Umbau']];
    return kopf + gruppen.map(([niv, titel]) => {
      const ks = METHODEN.filter(k => k.niveau === niv);
      return ks.length ? `<h2 class="mk-gruppe">${titel}</h2>` + ks.map(k => methodeKarte(k, n === 1)).join('') : '';
    }).join('');
  }

  /* ---------- Lerntagebuch: Daten ---------- */
  const VORLAGEN = {
    M02: { felder: [['gelernt', 'Was habe ich gelernt?', 4], ['vorhaben', 'Was will ich bis wann anwenden oder üben?', 3]] },
    M13: { felder: [['was', 'Was ist passiert?', 2], ['warum', 'Warum?', 2], ['erkennen', 'Woran erkenne ich den Fehler nächstes Mal?', 2]] },
    M27: { felder: [['ziel', 'Ziel', 2], ['weg', 'Weg (Module, Methoden)', 2], ['nachweis', 'Nachweis (z. B. Selbsttest erschlossen)', 2], ['termin', 'Bis wann?', 0, 'date'], ['rueckblick', 'Rückblick: Was habe ich erreicht – und warum?', 3]] }
  };
  const FREI = { felder: [['text', 'Was nehme ich mit? Was war schwer, was hat geholfen?', 6]] };
  const vorlage = art => (VORLAGEN[art] || FREI);
  const artName = art => { const k = METHODEN.find(x => x.id === art); return k ? `${k.name} (${k.id})` : (VORLAGEN[art] ? art : 'Eintrag'); };
  const eintraege = () => (Array.isArray(S.st.tagebuch) ? S.st.tagebuch : (S.st.tagebuch = [])).filter(e => e && !e.x)
    .sort((a, b) => (b.d || '').localeCompare(a.d || '') || (+b.t || 0) - (+a.t || 0));
  const neueId = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function ablegen(e) {
    const liste = Array.isArray(S.st.tagebuch) ? S.st.tagebuch : (S.st.tagebuch = []);
    const i = liste.findIndex(x => x.id === e.id);
    e.g = Date.now(); if (i >= 0) { liste[i] = e; } else { liste.push(e); }
    speichern();
  }

  /* ---------- Lerntagebuch: Ansicht ---------- */
  let bearb = null;            // { id, art, d, f, neu } – geöffnetes Formular
  let loeschFrage = null;      // ID, bei der „Wirklich löschen?“ steht
  const ausPdf = new Set();    // IDs, die NICHT ins PDF sollen (nur für diese Sitzung)
  let pdfName = '';            // Name nur fürs PDF, wird nicht gespeichert

  function formular() {
    const v = vorlage(bearb.art);
    const felder = v.felder.map(([k, label, zeilen, typ]) => {
      const w = bearb.f[k] || '';
      const feld = typ === 'date' ? `<input type="date" data-tb-feld="${k}" value="${esc(w)}">`
        : `<textarea data-tb-feld="${k}" rows="${zeilen}" maxlength="${MAX}">${esc(w)}</textarea>`;
      return `<label class="tb-feld"><span>${esc(label)}</span>${feld}</label>`;
    }).join('');
    return `<div class="card tb-form" id="tb-form"><h2>${bearb.neu ? 'Neuer Eintrag' : 'Eintrag bearbeiten'} · ${esc(artName(bearb.art))}</h2>
      <label class="tb-feld tb-datum"><span>Datum</span><input type="date" data-tb-feld="_d" value="${esc(bearb.d)}"></label>${felder}
      <div class="knoepfe"><button class="btn primary" type="button" data-tb="speichern">Speichern</button><button class="btn" type="button" data-tb="abbrechen">Abbrechen</button></div></div>`;
  }
  function eintragKarte(e) {
    const v = vorlage(e.art);
    const teile = v.felder.filter(([k]) => e.f && String(e.f[k] || '').trim()).map(([k, label, , typ]) =>
      `<p class="tb-wert"><b>${esc(label)}</b><br>${typ === 'date' ? esc(datumDe(e.f[k])) : esc(e.f[k]).replace(/\n/g, '<br>')}</p>`).join('') || '<p class="small">(leer)</p>';
    const fragt = loeschFrage === e.id;
    return `<article class="card tb-eintrag" data-id="${esc(e.id)}"><p class="tb-kopf"><span>${esc(datumDe(e.d))} · ${esc(artName(e.art))}</span>
      <label class="tb-pdf"><input type="checkbox" data-tb="pdf"${ausPdf.has(e.id) ? '' : ' checked'}> ins PDF</label></p>${teile}
      <div class="knoepfe"><button class="btn" type="button" data-tb="bearbeiten">Bearbeiten</button>${fragt
        ? '<button class="btn primary" type="button" data-tb="loeschen-ja">Wirklich löschen</button><button class="btn" type="button" data-tb="loeschen-nein">Behalten</button>'
        : '<button class="btn ghost" type="button" data-tb="loeschen">Löschen</button>'}</div></article>`;
  }
  function tbKnoepfe() {
    return `<div class="knoepfe" id="tb-knoepfe"><button class="btn primary" type="button" data-tb="neu" data-art="frei">Neuer Eintrag</button>${Object.keys(VORLAGEN).filter(frei)
      .map(id => `<button class="btn" type="button" data-tb="neu" data-art="${id}">${esc(METHODEN.find(x => x.id === id).name)}</button>`).join('')}</div>`;
  }
  function tbKoerper() {
    const liste = eintraege(), imPdf = liste.filter(e => !ausPdf.has(e.id)).length;
    const leer = '<div class="card"><p>Noch keine Einträge.</p></div>';
    const pdf = liste.length ? `<div class="card tb-export"><h2>Als PDF zeigen (freiwillig)</h2>
      <p>Im PDF: ${imPdf} von ${liste.length}</p>
      <label class="tb-feld"><span>Name auf dem PDF (freiwillig, wird nicht gespeichert)</span><input type="text" data-tb-feld="_name" maxlength="60" value="${esc(pdfName)}"></label>
      <div class="knoepfe"><button class="btn primary" type="button" data-tb="pdf-laden"${imPdf ? '' : ' disabled'}>Als PDF speichern</button>${teilenMoeglich() ? `<button class="btn" type="button" data-tb="pdf-teilen"${imPdf ? '' : ' disabled'}>PDF teilen</button>` : ''}</div>
      <div class="tb-meldung" role="status"></div></div>` : '';
    return (bearb ? formular() : '') + (liste.length ? liste.map(eintragKarte).join('') : (bearb ? '' : leer)) + pdf;
  }
  // Knöpfe für neue Einträge oben in der Bühne (wie „Aufgaben der Stunde“ auf der Tageskarte), Einträge darunter.
  function tagebuchInhalt(api) {
    return `<div id="tb-seite">${api.buehne({ titel: 'Lerntagebuch', unter: 'Privat: bleibt auf diesem Gerät und in deiner Sicherungsdatei (Einstellungen). Zeigen kannst du es freiwillig als PDF.', extra: tbKnoepfe() })}`
      + `<div id="tb">${tbKoerper()}</div></div>`;
  }
  function neuZeichnen() { const b = document.getElementById('tb'); if (b) { b.innerHTML = tbKoerper(); } }
  function formularLesen() {
    const box = document.getElementById('tb-form'); if (!box || !bearb) { return; }
    box.querySelectorAll('[data-tb-feld]').forEach(el => {
      const k = el.getAttribute('data-tb-feld'), w = String(el.value || '').slice(0, MAX);
      if (k === '_d') { bearb.d = /^\d{4}-\d{2}-\d{2}$/.test(w) ? w : bearb.d; } else { bearb.f[k] = w; }
    });
  }
  function oeffnen(art) {
    if (art !== 'frei' && !(VORLAGEN[art] && frei(art))) { art = 'frei'; }
    bearb = { id: neueId(), art, d: heute(), f: {}, neu: true }; loeschFrage = null;
  }

  // Ereignisse am Dokument (der Kern setzt die Seite als HTML ein). Vor PM.start angemeldet → läuft vor dem Kern-Klick.
  document.addEventListener('click', ev => {
    try {
      const t = ev.target && ev.target.closest ? ev.target : null; if (!t) { return; }
      const link = t.closest('[data-tb-vorlage]');
      if (link) { oeffnen(link.getAttribute('data-tb-vorlage')); return; }   // Navigation macht der Kern
      const b = t.closest('#tb-seite [data-tb]'); if (!b) { return; }
      const act = b.getAttribute('data-tb'), karte = b.closest('.tb-eintrag'), id = karte && karte.getAttribute('data-id');
      if (act === 'pdf') { if (b.checked) { ausPdf.delete(id); } else { ausPdf.add(id); } neuZeichnen(); return; }
      if (act === 'neu') { oeffnen(b.getAttribute('data-art')); }
      else if (act === 'abbrechen') { bearb = null; }
      else if (act === 'speichern') {
        formularLesen();
        const leer = !Object.values(bearb.f).some(w => String(w).trim());
        if (leer) { PM.sag('Schreib erst etwas hinein – leere Einträge speichere ich nicht.', 'denkt', 3500); return; }
        ablegen({ id: bearb.id, art: bearb.art, d: bearb.d, f: bearb.f, t: bearb.t || Date.now() });
        bearb = null; PM.sag('Gespeichert – nur auf diesem Gerät.', 'freut', 2500);
      } else if (act === 'bearbeiten') {
        const e = eintraege().find(x => x.id === id); if (!e) { return; }
        bearb = { id: e.id, art: e.art, d: e.d, f: Object.assign({}, e.f), t: e.t, neu: false }; loeschFrage = null;
      } else if (act === 'loeschen') { loeschFrage = id; }
      else if (act === 'loeschen-nein') { loeschFrage = null; }
      else if (act === 'loeschen-ja') { ablegen({ id, x: true, t: Date.now() }); ausPdf.delete(id); loeschFrage = null; if (bearb && bearb.id === id) { bearb = null; } }
      else if (act === 'pdf-laden' || act === 'pdf-teilen') { pdfAusgeben(act === 'pdf-teilen'); return; }
      neuZeichnen();
      if (bearb) { const f = document.querySelector('#tb-form textarea, #tb-form input'); if (f && f.scrollIntoView) { f.scrollIntoView({ block: 'center' }); } }
    } catch (e) { /* egal */ }
  });
  document.addEventListener('input', ev => {
    try {
      if (!ev.target || !ev.target.closest) { return; }
      if (ev.target.closest('#tb-form')) { formularLesen(); }
      else if (ev.target.getAttribute('data-tb-feld') === '_name') { pdfName = String(ev.target.value || '').slice(0, 60); }
    } catch (e) { /* egal */ }
  });

  /* ---------- PDF ohne Bibliothek (PDF 1.4, Helvetica, WinAnsi) ---------- */
  // Breiten (1/1000 em) für ASCII 32–126 aus den Standard-AFM; Umlaute nehmen die Breite des Grundbuchstabens.
  const BR = {
    n: '278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584',
    b: '278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584'
  };
  const BREITE = { n: BR.n.split(',').map(Number), b: BR.b.split(',').map(Number) };
  const SONDER = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };
  const ERSATZ = { '→': '->', '←': '<-', '≤': '<=', '≥': '>=', '≠': '!=', '✓': 'x', '✔': 'x', ' ': ' ', '\t': '  ' };
  // Unicode → WinAnsi-Bytes (als Zeichenkette mit Codes < 256); nicht darstellbare Zeichen werden „?“.
  function ansi(t) {
    let r = '';
    for (const ch of String(t).normalize('NFC')) {
      if (ERSATZ[ch]) { r += ERSATZ[ch]; continue; }
      const c = ch.codePointAt(0);
      if (c >= 32 && c < 127) { r += ch; } else if (c >= 160 && c <= 255) { r += ch; } else if (SONDER[ch]) { r += String.fromCharCode(SONDER[ch]); } else if (c === 10) { r += '\n'; } else if (c !== 13) { r += '?'; }
    }
    return r;
  }
  const GRUND = { 0xc0: 'A', 0xc1: 'A', 0xc2: 'A', 0xc4: 'A', 0xc9: 'E', 0xd6: 'O', 0xdc: 'U', 0xe0: 'a', 0xe1: 'a', 0xe2: 'a', 0xe4: 'a', 0xe8: 'e', 0xe9: 'e', 0xea: 'e', 0xf6: 'o', 0xfc: 'u', 0xe7: 'c', 0xf1: 'n' };
  function zeichenBreite(c, f) {
    if (c >= 32 && c <= 126) { return BREITE[f][c - 32]; }
    if (c === 0xdf) { return 611; }
    if (GRUND[c]) { return BREITE[f][GRUND[c].charCodeAt(0) - 32]; }
    if (c === 0x84 || c === 0x93 || c === 0x94) { return f === 'b' ? 500 : 333; }
    if (c === 0x82 || c === 0x91 || c === 0x92) { return f === 'b' ? 278 : 222; }
    if (c === 0x96) { return 556; }
    if (c === 0x85 || c === 0x97) { return 1000; }
    if (c === 0x95) { return 350; }
    if (c === 0xb7) { return 278; }
    return 556;
  }
  const breite = (t, f, g) => { let w = 0; for (let i = 0; i < t.length; i++) { w += zeichenBreite(t.charCodeAt(i), f); } return w * g / 1000; };
  function umbrechen(t, f, g, max) {
    const zeilen = [];
    ansi(t).replace(/\r/g, '').split('\n').forEach(abs => {
      let z = '';
      abs.split(' ').forEach(wort => {
        while (breite(wort, f, g) > max) {           // überlanges Wort hart trennen
          let i = 1; while (i < wort.length && breite(wort.slice(0, i + 1), f, g) <= max) { i++; }
          if (z) { zeilen.push(z); z = ''; }
          zeilen.push(wort.slice(0, i)); wort = wort.slice(i);
        }
        const probe = z ? z + ' ' + wort : wort;
        if (breite(probe, f, g) <= max) { z = probe; } else { zeilen.push(z); z = wort; }
      });
      zeilen.push(z);
    });
    return zeilen;
  }
  const pdfText = t => '(' + t.replace(/[\\()]/g, m => '\\' + m).replace(/[\x80-\xff]/g, c => '\\' + c.charCodeAt(0).toString(8).padStart(3, '0')) + ')';
  const zahl = x => (Math.round(x * 100) / 100).toString();
  function akzentRgb() {
    try {
      const v = getComputedStyle(document.body).getPropertyValue('--tm2').trim() || getComputedStyle(document.documentElement).getPropertyValue('--p-blau3').trim();
      const h = (v.match(/^#([0-9a-f]{6})$/i) || [])[1];
      if (h) { return [0, 2, 4].map(i => zahl(parseInt(h.slice(i, i + 2), 16) / 255)).join(' '); }
    } catch (e) { /* Standard */ }
    return '0.16 0.3 0.63';
  }

  function pdfBauen(liste, name) {
    const W = 595.28, H = 841.89, RAND = 56, BREIT = W - 2 * RAND, UNTEN = 64;
    const seiten = []; let ops = [], y = H - RAND;
    const neueSeite = () => { if (ops.length) { seiten.push(ops); } ops = []; y = H - RAND; };
    const text = (t, f, g, x, yy, farbe) => ops.push(`BT ${farbe || '0.1 0.1 0.12'} rg /${f === 'b' ? 'F2' : 'F1'} ${g} Tf ${zahl(x)} ${zahl(yy)} Td ${pdfText(t)} Tj ET`);
    const platz = h => { if (y - h < UNTEN) { neueSeite(); } };
    const absatz = (t, f, g, abstand, farbe) => {
      umbrechen(t, f, g, BREIT).forEach(z => { platz(g * 1.35); y -= g * 1.35; text(z, f, g, RAND, y, farbe); });
      y -= abstand;
    };
    const akzent = akzentRgb();
    // Kopf
    absatz('Lerntagebuch', 'b', 20, 2, akzent);
    absatz([C.klasse, C.untertitel, name].filter(Boolean).join(' · '), 'n', 11, 2);
    absatz('Erstellt am ' + datumDe(heute()) + ' · ' + liste.length + (liste.length === 1 ? ' Eintrag' : ' Einträge'), 'n', 9, 6, '0.4 0.4 0.45');
    ops.push(`${akzent} RG 1.5 w ${zahl(RAND)} ${zahl(y)} m ${zahl(W - RAND)} ${zahl(y)} l S`); y -= 14;
    liste.forEach((e, i) => {
      platz(60);
      absatz(datumDe(e.d) + ' · ' + artName(e.art), 'b', 13, 4, akzent);
      vorlage(e.art).felder.forEach(([k, label, , typ]) => {
        const w = e.f && String(e.f[k] || '').trim(); if (!w) { return; }
        platz(36);
        absatz(label, 'b', 10, 1);
        absatz(typ === 'date' ? datumDe(w) : w, 'n', 11, 6);
      });
      if (i < liste.length - 1) { platz(20); y -= 4; ops.push(`0.75 0.75 0.78 RG 0.5 w ${zahl(RAND)} ${zahl(y)} m ${zahl(W - RAND)} ${zahl(y)} l S`); y -= 12; }
    });
    neueSeite();
    // Objekte: 1 Katalog, 2 Seitenbaum, 3/4 Schriften, dann je Seite Inhalt + Seite
    const obj = [];
    obj[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    obj[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    obj[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    const kids = [];
    seiten.forEach((o, i) => {
      const fuss = `BT 0.45 0.45 0.5 rg /F1 8 Tf ${zahl(RAND)} 36 Td ${pdfText(ansi('kAImling-LernApp · privat, freiwillig gezeigt'))} Tj ET `
        + `BT 0.45 0.45 0.5 rg /F1 8 Tf ${zahl(W - RAND - 60)} 36 Td ${pdfText('Seite ' + (i + 1) + ' von ' + seiten.length)} Tj ET`;
      const inhalt = o.join('\n') + '\n' + fuss;
      const n = 5 + i * 2;
      obj[n] = `<< /Length ${inhalt.length} >>\nstream\n${inhalt}\nendstream`;
      obj[n + 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${n} 0 R >>`;
      kids.push(`${n + 1} 0 R`);
    });
    obj[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
    let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const xref = [];
    for (let i = 1; i < obj.length; i++) { xref[i] = out.length; out += `${i} 0 obj\n${obj[i]}\nendobj\n`; }
    const start = out.length;
    out += `xref\n0 ${obj.length}\n0000000000 65535 f \n` + xref.slice(1).map(x => String(x).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${obj.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) { bytes[i] = out.charCodeAt(i) & 0xff; }
    return bytes;
  }
  const dateiName = () => `lerntagebuch-${String(C.klasse || 'klasse').toLowerCase()}-${heute()}.pdf`;
  function teilenMoeglich() {
    try { return !!(navigator.share && navigator.canShare && window.File && navigator.canShare({ files: [new File(['x'], 'probe.pdf', { type: 'application/pdf' })] })); } catch (e) { return false; }
  }
  function meldung(t) { const m = document.querySelector('#tb .tb-meldung'); if (m) { m.innerHTML = `<p class="small">${esc(t)}</p>`; } }
  function pdfAusgeben(teilen) {
    const liste = eintraege().filter(e => !ausPdf.has(e.id)).reverse();   // im PDF von alt nach neu
    if (!liste.length) { return; }
    let bytes;
    try { bytes = pdfBauen(liste, pdfName.trim()); } catch (e) { meldung('Das PDF konnte nicht erstellt werden.'); return; }
    if (teilen) {
      try {
        const datei = new File([bytes], dateiName(), { type: 'application/pdf' });
        navigator.share({ files: [datei], title: 'Lerntagebuch' }).then(() => meldung('Geteilt.')).catch(() => meldung('Teilen abgebrochen.'));
      } catch (e) { meldung('Teilen geht auf diesem Gerät nicht – nimm „Als PDF speichern“.'); }
      return;
    }
    try {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      a.download = dateiName(); document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      meldung('Das PDF wird gespeichert (' + dateiName() + ').');
    } catch (e) { meldung('Das PDF konnte nicht gespeichert werden.'); }
  }

  /* ---------- Seiten und Aussehen ---------- */
  // Menüpunkt nur mit Inhalt: ohne freigeschaltete Methode kein „Methoden“ im Menü; die Adresse zeigt weiter „Noch leer“.
  PM.registerSeite({ id: 'koffer', titel: 'Methodenkoffer', get nav() { return METHODEN.length ? 'Methoden' : ''; }, inhalt: kofferInhalt });
  PM.registerSeite({ id: 'tagebuch', titel: 'Lerntagebuch', nav: 'Tagebuch', inhalt: tagebuchInhalt });
  PM._intern.koffer = { pdfBauen, ansi, umbrechen };   // für Tests
  try {
    const st = document.createElement('style'); st.id = 'koffer-css';
    st.textContent = [
      'h2.mk-gruppe{margin:1.2rem 0 .6rem;color:var(--p-weiss);text-shadow:0 2px 0 rgba(0,0,0,.35)}',
      '.mk-karte>summary{list-style:none;display:flex;align-items:center;gap:.8rem}',
      '.mk-karte>summary::-webkit-details-marker{display:none}',
      '.mk-titel{display:flex;flex-direction:column;gap:.1rem}.mk-titel small{font-weight:400;opacity:.8}',
      '.mk-sym{flex:0 0 auto;width:40px;height:40px;display:grid;place-items:center;font-family:var(--mono);font-weight:700;font-size:.95rem;border:2px solid var(--p-kontur);border-radius:6px;color:var(--p-kontur);box-shadow:0 3px 0 rgba(0,0,0,.35)}',
      '.mk-l{background:var(--p-blau1)}.mk-a{background:var(--p-lila2)}',
      '.mk-sym.mk-bild{border:0;box-shadow:none;background:none}.mk-bild img{width:32px;height:32px;image-rendering:pixelated;filter:drop-shadow(0 2px 0 rgba(0,0,0,.35))}',
      '.mk-inhalt{padding-top:.6rem}.mk-inhalt h3{margin:.8rem 0 .3rem;font-size:1rem}.mk-inhalt ol{margin:.2rem 0 .6rem 1.2rem;padding:0}',
      '.tb-feld{display:flex;flex-direction:column;gap:.3rem;margin:.7rem 0}.tb-feld span{font-weight:600}',
      '.tb-feld textarea,.tb-feld input[type=text],.tb-feld input[type=date]{font:inherit;width:100%;box-sizing:border-box;padding:.5rem .6rem;border:2px solid #cfc8b8;border-radius:10px}',
      '.tb-datum{max-width:14rem}',
      '.tb-kopf{display:flex;justify-content:space-between;align-items:center;gap:.6rem;flex-wrap:wrap;margin:0 0 .4rem;font-family:var(--mono);font-size:.85rem}',
      'body:not(.hell) .tb-kopf{color:var(--tm1,var(--p-gelb1))}',
      '.tb-pdf{display:inline-flex;align-items:center;gap:.35rem;font-family:inherit;cursor:pointer}',
      '.tb-wert{margin:.4rem 0;overflow-wrap:anywhere}.tb-wert b{font-size:.9rem}',
      '#tb-knoepfe{margin-top:.8rem}'
    ].join('');
    document.head.appendChild(st);
  } catch (e) { /* egal */ }
})();
