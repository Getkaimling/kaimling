#!/usr/bin/env node
// stunde_testen.js – prüft werkzeuge/stunde_bauen.js mit beispiel/stunde.txt in allen Designs (läuft in der CI):
// Dateien entstehen (auch Arbeits- und Stundenblatt als Word), keine Lösung und keine Erwartung zum Exit-Ticket in LernApp und Arbeitsblatt, nichts lädt nach oder sendet, kein KI-Dienst.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const WURZEL = path.join(__dirname, '..');
const L = require(path.join(WURZEL, 'baukern', 'block_lesen.js'));
const block = path.join(WURZEL, 'beispiel', 'stunde.txt');
const r = L.lesen(fs.readFileSync(block, 'utf8'));
const loesungen = r.aufgaben.map((a) => (a.loesung || '').trim()).filter((x) => x.length > 12);
let fehler = 0;
const fail = (t) => { console.error('FEHLER: ' + t); fehler++; };
if (!loesungen.length) fail('Beispielblock hat keine Lösungen zum Prüfen');

// Erwartung zum Exit-Ticket ist auch eine Lösung. Geprüft mit einem Prüfwort statt mit dem Beispieltext, weil der Formelsatz
// Hochzahlen und Brüche in Tags zerlegt; im eigenen Feld und in der alten Schreibweise mitten im Exit-Ticket.
const K = require(path.join(WURZEL, 'baukern', 'baukern.js'));
const roh = fs.readFileSync(block, 'utf8');
if (!r.abschluss.erwartung) fail('Beispielblock hat keine Erwartung zum Exit-Ticket');
const WORT = 'Geheimwort-Erwartung';
for (const [form, ende] of [['eigenes Feld', '\nErwartung: ' + WORT], ['in derselben Zeile', ' Erwartung: ' + WORT], ['in Klammern', ' (Lösung: ' + WORT + ')']]) {
  const b = roh.replace(/^(Exit-Ticket: .*)\nErwartung: .*$/m, (x, exit) => exit + ende);
  if (!b.includes(WORT)) { fail('Exit-Ticket (' + form + '): Prüfwort nicht eingesetzt'); continue; }
  const e = L.lesen(b);
  const hat = (x) => Buffer.from(x).includes(WORT);
  const klasse = { LernApp: K.lernApp(e, 'werkstatt', {}), Arbeitsblatt: K.druck(e, 'werkstatt', 'schueler', {}), 'Arbeitsblatt (Word)': K.word(e, 'werkstatt', 'schueler', {}) };
  const lehrkraft = { LehrerApp: K.lehrerApp(e, 'werkstatt', {}), Stundenblatt: K.druck(e, 'werkstatt', 'lehrer', {}), 'Stundenblatt (Word)': K.word(e, 'werkstatt', 'lehrer', {}) };
  for (const n in klasse) if (hat(klasse[n])) fail('Erwartung zum Exit-Ticket (' + form + ') steht in ' + n);
  for (const n in lehrkraft) if (!hat(lehrkraft[n])) fail('Erwartung zum Exit-Ticket (' + form + ') fehlt in ' + n);
}

const MUSTER = ['wellen', 'quadrate', 'punkte', 'ringe'];
const SCHRIFT = ['lesbar', 'code', 'buch', 'klar'];
// Farben: einmal die alte Einzelfarbe, einmal Haupt und Neben, einmal nur Haupt, einmal die Vorlage
const FARBEN = [['--farbe', 'petrol'], ['--haupt', '#1f5fbf', '--neben', '#d4a017'], ['--haupt', '#8a1c4a'], []];
for (const design of ['terminal', 'blaupause', 'atelier', 'werkstatt']) {
  const nr = ['terminal', 'blaupause', 'atelier', 'werkstatt'].indexOf(design);
  const aus = fs.mkdtempSync(path.join(os.tmpdir(), 'stunde-'));
  execFileSync(process.execPath, [path.join(__dirname, 'stunde_bauen.js'), block, '--design', design, '--muster', MUSTER[nr], '--schrift', SCHRIFT[nr]].concat(FARBEN[nr], design === 'atelier' ? ['--ohne-rotstift'] : [], design === 'blaupause' ? ['--hell'] : [], ['--aus', aus]));
  const dateien = fs.readdirSync(aus);
  for (const anfang of ['LehrerApp_', 'LernApp_', 'Arbeitsblatt_', 'Stundenblatt_']) {
    if (!dateien.some((d) => d.startsWith(anfang))) fail(design + ': ' + anfang + '… fehlt');
  }
  for (const anfang of ['Arbeitsblatt_', 'Stundenblatt_']) {
    if (!dateien.some((d) => d.startsWith(anfang) && d.endsWith('.docx'))) fail(design + ': ' + anfang + '….docx fehlt');
  }
  if (!dateien.includes('stand.txt')) fail(design + ': stand.txt fehlt');
  const lies = (anfang, endung) => fs.readFileSync(path.join(aus, dateien.find((d) => d.startsWith(anfang) && d.endsWith(endung || '.html'))), 'utf8');
  const html = (s) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  for (const anfang of ['LernApp_', 'Arbeitsblatt_']) {
    const t = html(lies(anfang));
    for (const l of loesungen) if (t.includes(l.slice(0, 40))) fail(design + ': Lösung in ' + anfang + '… gefunden');
  }
  if (!loesungen.some((l) => html(lies('LehrerApp_')).includes(l.slice(0, 40)))) fail(design + ': LehrerApp ohne Lösungen');
  // Word: ein .docx ist ein ZIP; der Baukern speichert unkomprimiert, der Text steht also lesbar darin
  const wort = (anfang) => { const x = lies(anfang, '.docx'); if (!x.startsWith('PK') || !x.includes('word/document.xml')) fail(design + ': ' + anfang + '….docx ist kein Word-Dokument');
    return html(x.replace(/<[^>]+>/g, '')); };
  const wBlatt = wort('Arbeitsblatt_'), wStunde = wort('Stundenblatt_');
  for (const l of loesungen) if (wBlatt.includes(l.replace(/\n/g, '').replace(/\*\*|`/g, '').slice(0, 40))) fail(design + ': Lösung im Arbeitsblatt (Word) gefunden');
  if (!loesungen.some((l) => wStunde.includes(l.replace(/\n/g, '').replace(/\*\*|`/g, '').slice(0, 40)))) fail(design + ': Stundenblatt (Word) ohne Lösungen');
  for (const anfang of ['LehrerApp_', 'LernApp_', 'Arbeitsblatt_']) {
    const t = lies(anfang);
    if (/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket)\s*\(/.test(t) || /<(script|link|img)[^>]+(src|href)=["']https?:/i.test(t)) fail(design + ': ' + anfang + '… lädt nach oder sendet');
    if (/api\.(openai|anthropic)|generativelanguage|chatgpt\.com/i.test(t)) fail(design + ': ' + anfang + '… ruft einen KI-Dienst');
  }
  // gewählte Schrift steckt eingebettet in Apps und Blatt (selbst ausgeliefert, nichts von außen)
  for (const anfang of ['LehrerApp_', 'LernApp_', 'Arbeitsblatt_']) {
    const t = html(lies(anfang));
    if (!/font-family:kText;[^}]*src:url\(data:font\/woff2/.test(t)) fail(design + ': ' + anfang + '… ohne eingebettete Schrift ' + SCHRIFT[nr]);
  }
  fs.rmSync(aus, { recursive: true, force: true });
}
if (fehler) process.exit(1);
console.log('OK stunde_bauen.js: vier Designs mit Muster, Schrift und Farben, sechs Dateien (zwei davon Word) und Stand, keine Lösung und keine Erwartung bei der Klasse, nichts nach außen');
