#!/usr/bin/env node
// stunde_bauen.js – Stufe 2 und 3: baut aus einem kAImling-Block dieselben Dateien wie die Bauseite, nur ohne Browser.
//   node werkzeuge/stunde_bauen.js <block.txt> [--design terminal|blaupause|atelier|werkstatt] [--farbe <Ton oder #rrggbb>] [--muster lowpoly|wellen|quadrate|waben|punkte|ringe] [--aus <ordner>]
//                                  [--baukern <eigene Kopie von baukern/baukern.js>]   (Stufe 2, Individualisieren)
// Ergebnis im Ausgabeordner (Standard: ausgabe/): LehrerApp_<thema>.html (mit Lösungen, nur für die Lehrkraft),
// LernApp_<thema>.html (ohne Lösungen, für die Klasse), Arbeitsblatt_<thema>.html und Stundenblatt_<thema>.html
// (im Browser als PDF drucken), dieselben beiden als .docx (zum Weiterbearbeiten in Word), dazu stand.txt (Stand-Block für die nächste Stunde).
// Liest den Block mit baukern/block_lesen.js und baut mit baukern/baukern.js, also genau wie die Bauseite.
// Nur Node, keine Pakete, kein Netz, keine KI. Exitcode 1, wenn Pflichtangaben fehlen; dann steht der Satz für die KI da.
'use strict';
const fs = require('fs');
const path = require('path');

const WURZEL = path.join(__dirname, '..');
const L = require(path.join(WURZEL, 'baukern', 'block_lesen.js'));

function argumente(a) {
  const o = { design: 'terminal', farbe: '', muster: 'lowpoly', aus: 'ausgabe', block: '', baukern: path.join(WURZEL, 'baukern', 'baukern.js') };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--design') o.design = a[++i];
    else if (a[i] === '--farbe') o.farbe = a[++i];
    else if (a[i] === '--muster') o.muster = a[++i];
    else if (a[i] === '--aus') o.aus = a[++i];
    else if (a[i] === '--baukern') o.baukern = path.resolve(a[++i]);
    else if (a[i] === '-h' || a[i] === '--hilfe') o.hilfe = true;
    else o.block = a[i];
  }
  return o;
}

// Druckschriften (Antonio, Source Sans 3) für Arbeitsblatt und Stundenblatt einbetten (liegen selbst ausgeliefert in site/fonts/);
// fehlen sie, nimmt der Druck Systemschriften. Die Apps selbst nutzen Systemschriften.
function schriften() {
  const teile = [['antonio-latin-700-normal', 'Antonio', 700], ['source-sans-3-latin-400-normal', 'Source', 400], ['source-sans-3-latin-700-normal', 'Source', 700]];
  return teile.map(([d, fam, gew]) => {
    const f = path.join(WURZEL, 'site', 'fonts', d + '.woff2');
    if (!fs.existsSync(f)) return '';
    return '@font-face{font-family:' + fam + ';font-style:normal;font-weight:' + gew +
      ';src:url(data:font/woff2;base64,' + fs.readFileSync(f).toString('base64') + ') format("woff2")}';
  }).join('\n');
}

function main() {
  const o = argumente(process.argv.slice(2));
  const K = require(o.baukern);
  if (o.hilfe || !o.block) {
    console.log('Aufruf: node werkzeuge/stunde_bauen.js <block.txt> [--design terminal|blaupause|atelier|werkstatt] [--farbe <Ton oder #rrggbb>] [--muster lowpoly|wellen|quadrate|waben|punkte|ringe] [--aus <ordner>] [--baukern <datei>]');
    console.log('Designs: ' + Object.keys(K.DESIGNS).join(', ') + ' · Farbtöne: ' + K.FARBEN.map((f) => f.id || f.name || f).join(', '));
    process.exit(o.hilfe ? 0 : 1);
  }
  if (o.baukern !== path.join(WURZEL, 'baukern', 'baukern.js')) console.log('Eigener Baukern: ' + o.baukern + ' (Regeln gelten weiter: keine Lösung in der LernApp, nichts nachladen oder senden).');
  if (!K.DESIGNS[o.design]) { console.error('Unbekanntes Design „' + o.design + '“. Möglich: ' + Object.keys(K.DESIGNS).join(', ')); process.exit(1); }
  const r = L.lesen(fs.readFileSync(o.block, 'utf8'));
  r.warnungen.forEach((w) => console.log('WARNUNG: ' + w + ' Bitte aus dem Block löschen, bevor du die Dateien weitergibst.'));
  if (!r.ok) {
    console.error('Es fehlt etwas: ' + r.fehlt.join(', ') + '.');
    if (r.bitte_an_ki) console.error('Satz für die KI: ' + r.bitte_an_ki);
    process.exit(1);
  }
  r.hinweise.forEach((h) => console.log('Hinweis: ' + h));
  const farbe = (K.FARBEN.find((f) => [f.id, f.name].includes(o.farbe)) || {}).hex || (/^#[0-9a-f]{3,6}$/i.test(o.farbe) ? o.farbe : '');
  if (K.MUSTER && !K.MUSTER.some((m) => m.id === o.muster)) { console.error('Unbekanntes Muster „' + o.muster + '“. Möglich: ' + K.MUSTER.map((m) => m.id).join(', ')); process.exit(1); }
  const opt = { schriften: schriften(), farbe, muster: o.muster };
  const t = K.slug(r.stunde.thema || 'Stunde');
  fs.mkdirSync(o.aus, { recursive: true });
  const dateien = [
    ['LehrerApp_' + t + '.html', K.lehrerApp(r, o.design, opt), 'nur für dich, mit Lösungen'],
    ['LernApp_' + t + '.html', K.lernApp(r, o.design, opt), 'für die Klasse, ohne Lösungen'],
    ['Arbeitsblatt_' + t + '.html', K.druck(r, o.design, 'schueler', opt), 'zum Drucken, ohne Lösungen'],
    ['Stundenblatt_' + t + '.html', K.druck(r, o.design, 'lehrer', opt), 'zum Drucken, mit Lösungen'],
    ['Arbeitsblatt_' + t + '.docx', K.word(r, o.design, 'schueler', opt), 'Arbeitsblatt als Word, zum Weiterbearbeiten'],
    ['Stundenblatt_' + t + '.docx', K.word(r, o.design, 'lehrer', opt), 'Stundenblatt als Word, zum Weiterbearbeiten'],
    ['stand.txt', K.standBlock(r) + '\n', 'für die nächste Stunde unter die Startnachricht setzen'],
  ];
  for (const [name, inhalt, wozu] of dateien) {
    fs.writeFileSync(path.join(o.aus, name), inhalt);
    console.log('OK ' + path.join(o.aus, name) + ' (' + Math.round(inhalt.length / 1024) + ' KB, ' + wozu + ')');
  }
}

if (require.main === module) main();
module.exports = { argumente };
