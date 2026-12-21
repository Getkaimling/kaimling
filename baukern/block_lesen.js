// block_lesen.js – liest einen kAImling-Block v1 fehlertolerant (Spezifikation: BLOCKFORMAT.md).
// Läuft im Browser (window.kaimlingBlockLesen) und in Node (require). Keine Abhängigkeiten.
// Rückgabe: { ok, art: 'block'|'stand', vollstaendig, klasse, reihe, stunde, phasen, aufgaben,
//             abschluss, notizen, stand, extra, fehlt: [], hinweise: [], warnungen: [], bitte_an_ki }
(function (global) {
  'use strict';

  const SCHEMATA = {
    'Klassisch': ['Einstieg', 'Neues', 'Üben', 'Abschluss'],
    'Erst probieren': ['Problem ohne Anleitung', 'Lösungen vergleichen', 'Erklärung', 'Üben', 'Abschluss'],
    'Beispiel mit Lücken': ['Vollständiges Beispiel', 'Beispiel mit Lücken', 'Eigene Aufgabe', 'Transfer'],
    'Lernschritte': ['Problem entdecken', 'Vorstellungen sammeln', 'Material bearbeiten', 'Produkt erstellen',
      'Besprechen', 'Sichern', 'Üben'],
  };

  // Abschnitts-Synonyme -> kanonischer Name
  const ABSCHNITTE = {
    stand: 'STAND', klasse: 'KLASSE', reihe: 'REIHE', unterrichtsreihe: 'REIHE', stunde: 'STUNDE',
    phasen: 'PHASEN', stundenverlauf: 'PHASEN', verlauf: 'PHASEN', ablauf: 'PHASEN',
    aufgabe: 'AUFGABE', abschluss: 'ABSCHLUSS', exitticket: 'ABSCHLUSS', notizen: 'NOTIZEN', hinweise: 'NOTIZEN',
  };

  // Feld-Synonyme je Abschnitt -> kanonischer Schlüssel
  const FELDER = {
    STAND: { version: 'version', kistufe: 'ki_stufe', stufe: 'ki_stufe', ki: 'ki' },
    KLASSE: { bildungsgang: 'bildungsgang', jahrgang: 'jahrgang', stufe: 'jahrgang', klassenstufe: 'jahrgang',
      fach: 'fach', lernfeld: 'fach', kuerzel: 'kuerzel', klasse: 'kuerzel', geraete: 'geraete' },
    REIHE: { titel: 'titel', thema: 'titel', aktuellezeile: 'aktuelle_zeile', zeile: 'aktuelle_zeile' },
    STUNDE: { thema: 'thema', titel: 'thema', lernziel: 'lernziel', ziel: 'lernziel', dauer: 'dauer',
      minuten: 'dauer', laenge: 'dauer', schema: 'schema', stundenschema: 'schema', muster: 'schema',
      module: 'module', vorwissen: 'vorwissen' },
    AUFGABE: { phase: 'phase', titel: 'titel', text: 'text', aufgabe: 'text', aufgabentext: 'text',
      auswahl: 'auswahl', antworten: 'auswahl', optionen: 'auswahl', hilfe: 'hilfe', tipp: 'hilfe',
      hinweis: 'hilfe', loesung: 'loesung', musterloesung: 'loesung',
      erwartungshorizont: 'loesung', musterantwort: 'loesung', erwartung: 'loesung',
      ergebnis: 'ergebnis', ergebnisse: 'ergebnis', zahlergebnis: 'ergebnis', reihenfolge: 'reihenfolge', ordnen: 'reihenfolge' },
    ABSCHLUSS: { exitticket: 'exit_ticket', exit: 'exit_ticket', planb: 'plan_b',
      erwartung: 'erwartung', erwartungshorizont: 'erwartung', loesung: 'erwartung', musterloesung: 'erwartung', musterantwort: 'erwartung' },
  };

  // Normalisiert einen Namen: klein, Umlaute ausgeschrieben, nur Buchstaben/Ziffern.
  function norm(s) {
    return s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]/g, '');
  }
  // Entfernt Markdown-Verzierung am Zeilenrand.
  function putz(z) {
    return z.replace(/^[\s>*_#`\[]+/, '').replace(/[\s*_#`\]:]+$/, '').trim();
  }

  const ANFANG = /kaimling[\s\-_]*(block|stand)\s*v?\s*(\d+)?/i;
  const ENDE = /ende[\s\-_]*kaimling[\s\-_]*(block|stand)/i;

  // Erkennt eine Abschnittsüberschrift. Markiert (#, [, **) zählt immer; unmarkiert nur, wenn die Zeile
  // allein aus dem Namen besteht und GROSS geschrieben ist oder mit Doppelpunkt endet.
  function abschnittVon(zeile, aktuell) {
    const t = zeile.trim();
    if (!t) return null;
    const roh = putz(t);
    const m = roh.match(/^([A-Za-zÄÖÜäöüß\- ]+?)\s*(\d+)?\s*(?:[:\-–—]\s*(.*))?$/);
    if (!m) return null;
    const key = norm(m[1]);
    if (!(key in ABSCHNITTE)) return null;
    const name = ABSCHNITTE[key];
    const nr = m[2] ? parseInt(m[2], 10) : null;
    const titel = name === 'AUFGABE' ? (m[3] || '').trim() : '';
    if (/^(#{1,6}\s|\[|\*\*|__)/.test(t)) return { name, nr, titel };
    if (nr && name === 'AUFGABE') return { name, nr, titel };
    if (m[3]) return null; // "Aufgabe: Rechne …" ist ein Feld
    if (name === aktuell && name !== 'AUFGABE') return null; // "Exit-Ticket:" im Abschnitt ABSCHLUSS
    if (m[1] === m[1].toUpperCase() || /:\s*$/.test(t) || nr) return { name, nr };
    return null;
  }

  function feldVon(zeile, abschnitt) {
    const tabelle = FELDER[abschnitt];
    if (!tabelle) return null;
    const t = zeile.replace(/^[\s>*_\-•]+/, '');
    const m = t.match(/^([A-Za-zÄÖÜäöüß\- ]{1,30}?)\s*(?:\*\*|__)?\s*:\s*(?:\*\*|__)?\s*(.*)$/);
    if (!m) return null;
    const k = norm(m[1]);
    if (!(k in tabelle)) return null;
    return { key: tabelle[k], wert: m[2].trim() };
  }

  const RICHTIG = /^\s*[-*•]?\s*(\[\s*[xX✓✔]\s*\]|\(\s*[xX✓✔]\s*\)|✅|✓|✔)\s*/;
  const FALSCH = /^\s*[-*•]?\s*(\[\s*\]|\(\s*\)|❌|☐)\s*/;

  function zahl(s, standard) {
    if (!s) return standard;
    const m = s.match(/(\d+)\s*[x×*]\s*(\d+)/);
    if (m) return parseInt(m[1], 10) * parseInt(m[2], 10);
    const n = s.match(/\d+/);
    return n ? parseInt(n[0], 10) : standard;
  }

  function trennen(s) {
    // Thema | Ich kann …   oder Thema – Ich kann …   oder Thema: Ich kann …
    let teile = s.split(/\s*\|\s*/);
    if (teile.length < 2) teile = s.split(/\s+[–—-]\s+/);
    if (teile.length < 2) {
      const i = s.search(/ich kann/i);
      if (i > 0) teile = [s.slice(0, i).replace(/[\s:–—\-,]+$/, ''), s.slice(i)];
    }
    return teile.map((x) => x.trim()).filter(Boolean);
  }

  // Erwartung oder Lösung mitten im Exit-Ticket („Exit-Ticket: … Erwartung: …“, „… (Lösung: …)“): ältere Blöcke und manche KIs
  // schreiben das so. Alles ab dort ist nur für die Lehrkraft. „Erwartung“ zählt überall außer nach Artikel und Fürwort
  // („Notiere deine Erwartung: …“), „Lösung“ nur am Satzanfang oder in Klammern („Bestimme die Lösung: …“ bleibt Aufgabe).
  const ERWARTUNG_IM_TEXT = new RegExp('(^|[\\s(\\[*_|])(?:(Erwartungshorizont|Erwartung(?:en)?|Erwartet(?:e[nrs]?)?)|(Musterlösung|Musterloesung|Musterantwort|Lösung(?:en)?|Loesung(?:en)?))'
    + '(?:[ \\t]+[A-Za-zÄÖÜäöüß\\-]+){0,3}[ \\t]*(?:\\([^()\\n]{0,40}\\))?[*_]*[ \\t]*:[*_]*[ \\t]*', 'g');
  const FUERWORT = /(^|\s)(der|die|das|den|dem|des|ein|eine|einen|einer|eines|keine|(mein|dein|sein|ihr|unser|eur)(e|en|er|es)?|jede|welche|diese)\s*$/i;
  function erwartungTrennen(s) {
    ERWARTUNG_IM_TEXT.lastIndex = 0;
    let m;
    while ((m = ERWARTUNG_IM_TEXT.exec(s))) {
      const davor = s.slice(0, m.index + m[1].length);
      const satzanfang = /(^|[.!?:;,)|–—\-(\[\n])[\s*_]*$/.test(davor);
      if (satzanfang || (m[2] && !FUERWORT.test(davor))) {
        const klammer = /[(\[][\s*_]*$/.test(davor);
        const frage = davor.replace(/[\s*_|–—(\[-]+$/, '');
        let antwort = s.slice(m.index + m[0].length).trim();
        if (klammer) antwort = antwort.replace(/[)\]]([.\s*_]*)$/, '').trim();
        return { frage, antwort };
      }
    }
    return null;
  }

  function lesen(text) {
    const r = { ok: false, art: 'block', vollstaendig: false, stand: {}, klasse: {}, reihe: { zeilen: [] },
      stunde: {}, phasen: [], aufgaben: [], abschluss: {}, notizen: '', extra: {},
      fehlt: [], hinweise: [], warnungen: [], bitte_an_ki: '' };
    if (!text || typeof text !== 'string') {
      r.fehlt.push('der ganze Block');
      r.bitte_an_ki = 'Bitte gib den kAImling-Block vollständig in einem einzigen Codeblock aus.';
      return r;
    }
    // Sicherheit: Ein Block ist fremder Text (KI, Kollegium). Damit daraus nie HTML oder Skript in den Apps wird,
    // bekommt jedes „<“ vor einem Buchstaben, „/“, „!“ oder „?“ ein unsichtbares Leerzeichen (U+200B).
    // So bleibt „x < 5“ unverändert, „<b>“ oder „</script>“ ist aber kein Tag mehr.
    text = text.replace(/<(?=[A-Za-z\/!?])/g, '<\u200B');
    const zeilen = text.replace(/\r\n?/g, '\n').split('\n');
    let start = zeilen.findIndex((z) => ANFANG.test(z) && !ENDE.test(z));
    if (start < 0) {
      // ohne Anfangszeile: ab der ersten erkennbaren Überschrift lesen
      start = zeilen.findIndex((z) => abschnittVon(z));
      if (start < 0) {
        r.fehlt.push('der ganze Block');
        r.bitte_an_ki = 'Bitte gib den kAImling-Block vollständig in einem einzigen Codeblock aus. Er beginnt mit der Zeile KAIMLING-BLOCK v1.';
        return r;
      }
      r.hinweise.push('Die Anfangszeile KAIMLING-BLOCK fehlte, gelesen wurde ab der ersten Überschrift.');
      start -= 1;
    } else if (/stand/i.test(zeilen[start].match(ANFANG)[1])) {
      r.art = 'stand';
    }

    let abschnitt = null; let aufgabe = null; let feld = null; let ziel = null;
    const setze = (obj, key, wert) => { obj[key] = wert; feld = { obj, key }; };

    for (let i = start + 1; i < zeilen.length; i++) {
      const z = zeilen[i];
      if (ENDE.test(z)) { r.vollstaendig = true; break; }
      if (/^\s*```/.test(z)) continue;
      if (ANFANG.test(z)) continue; // doppelte Anfangszeile
      const a = abschnittVon(z, abschnitt);
      if (a) {
        abschnitt = a.name; feld = null;
        if (a.name === 'AUFGABE') {
          aufgabe = { nr: r.aufgaben.length + 1, phase: '', titel: a.titel || '', text: '', auswahl: [], hilfe: '', loesung: '', ergebnis: '', reihenfolge: '' };
          r.aufgaben.push(aufgabe);
        }
        ziel = { STAND: r.stand, KLASSE: r.klasse, REIHE: r.reihe, STUNDE: r.stunde, ABSCHLUSS: r.abschluss,
          AUFGABE: aufgabe }[a.name] || null;
        continue;
      }
      if (!abschnitt) continue;
      const t = z.trim();
      if (!t) { continue; }

      if (abschnitt === 'NOTIZEN') { r.notizen += (r.notizen ? '\n' : '') + t; continue; }

      if (abschnitt === 'PHASEN') {
        const s = t.replace(/^[-*•\d.)\s]+/, '');
        let teile = s.split(/\s*\|\s*/);
        if (teile.length < 2) teile = s.split(/\s+[–—-]\s+/);
        if (teile.length < 2) teile = s.split(/\s*:\s*/);
        const mi = teile.findIndex((x, j) => j > 0 && /^\d+\s*(min|minuten|')?\.?$/i.test(x));
        let minuten = null;
        if (mi > 0) { minuten = parseInt(teile[mi], 10); teile.splice(mi, 1); } else {
          const m = s.match(/\((\d+)\s*min[^)]*\)/i); if (m) { minuten = parseInt(m[1], 10); teile[0] = teile[0].replace(m[0], '').trim(); }
        }
        if (teile[0]) r.phasen.push({ name: teile[0], minuten, was: teile.slice(1).join(' | ') });
        continue;
      }

      if (abschnitt === 'REIHE') {
        const m = t.match(/^(?:[-*•]\s*)?(?:zeile\s*|stunde\s*)?(\d+)\s*[.):]\s*(.+)$/i);
        if (m && !feldVon(t, 'REIHE')) {
          const teile = trennen(m[2].replace(/\*\*/g, ''));
          r.reihe.zeilen.push({ nr: parseInt(m[1], 10), thema: teile[0] || '', lernziel: teile.slice(1).join(' ') });
          feld = null;
          continue;
        }
      }

      if (abschnitt === 'AUFGABE' && aufgabe) {
        if (RICHTIG.test(t) || (FALSCH.test(t) && (feld && feld.key === 'auswahl' || aufgabe.auswahl.length))) {
          const richtig = RICHTIG.test(t);
          aufgabe.auswahl.push({ text: t.replace(richtig ? RICHTIG : FALSCH, '').trim(), richtig });
          feld = { obj: aufgabe, key: 'auswahl' };
          continue;
        }
      }

      const f = feldVon(t, abschnitt);
      if (f && ziel) {
        if (f.key === 'auswahl') { feld = { obj: ziel, key: 'auswahl' }; if (f.wert) ziel.auswahl.push({ text: f.wert, richtig: false }); continue; }
        setze(ziel, f.key, f.wert);
        continue;
      }
      if (!f && ziel) {
        const andere = t.match(/^[-*•\s]*([A-Za-zÄÖÜäöüß\- ]{2,25}):\s*(.+)$/);
        if (!feld && andere) { r.extra[abschnitt + '.' + andere[1].trim()] = andere[2]; continue; }
      }
      // Folgezeile des vorigen Feldes
      if (feld && feld.key !== 'auswahl') {
        // Einrückung bleibt erhalten, weil Folgezeilen oft Code sind
        feld.obj[feld.key] = (feld.obj[feld.key] ? feld.obj[feld.key] + '\n' : '') + z.replace(/\s+$/, '');
      } else if (feld && feld.key === 'auswahl') {
        aufgabe.auswahl.push({ text: t.replace(/^[-*•]\s*/, ''), richtig: false });
      }
    }

    // ---- Voreinstellungen und Prüfung ----
    if (!r.vollstaendig) r.hinweise.push('Der Block war unvollständig (Zeile ENDE KAIMLING-BLOCK fehlt). Prüf, ob die letzte Aufgabe ganz da ist.');
    r.stand.version = r.stand.version || '0.1';
    r.stand.ki_stufe = zahl(r.stand.ki_stufe, 1);
    const az = zahl(r.reihe.aktuelle_zeile, 1);
    r.reihe.aktuelle_zeile = az;
    const zeile = r.reihe.zeilen.find((x) => x.nr === az);

    if (r.art === 'stand') {
      if (!r.klasse.fach) r.fehlt.push('Fach');
      r.ok = r.fehlt.length === 0;
      return abschliessen(r, text);
    }

    if (!r.stunde.thema && zeile) r.stunde.thema = zeile.thema;
    if (!r.stunde.lernziel && zeile && zeile.lernziel) {
      r.stunde.lernziel = zeile.lernziel; r.hinweise.push('Lernziel aus der Reihenzeile übernommen.');
    }
    r.stunde.dauer = zahl(r.stunde.dauer, 90);
    const schemaRoh = r.stunde.schema || '';
    const treffer = Object.keys(SCHEMATA).filter((s) => norm(schemaRoh).includes(norm(s)));
    if (treffer.length === 1) r.stunde.schema = treffer[0];
    else { if (schemaRoh) r.hinweise.push('Schema nicht eindeutig, „Klassisch“ genommen.'); r.stunde.schema = 'Klassisch'; }
    const mods = (r.stunde.module || 'LehrerApp, LernApp, PDF');
    r.stunde.module = ['LehrerApp', 'LernApp', 'PDF'].filter((m) => norm(mods).includes(norm(m)));
    if (!r.stunde.module.length) r.stunde.module = ['LehrerApp', 'LernApp', 'PDF'];
    if (!r.phasen.length) {
      r.phasen = SCHEMATA[r.stunde.schema].map((n) => ({ name: n, minuten: null, was: '' }));
      r.hinweise.push('Keine Phasen im Block, Phasen des Schemas genommen.');
    } else {
      const summe = r.phasen.reduce((s, p) => s + (p.minuten || 0), 0);
      if (summe && Math.abs(summe - r.stunde.dauer) > 5) r.hinweise.push(`Die Phasen ergeben ${summe} Minuten, die Stunde hat ${r.stunde.dauer}.`);
    }
    r.aufgaben = r.aufgaben.filter((a) => a.text || a.titel || a.auswahl.length);
    r.aufgaben.forEach((a, i) => {
      a.nr = i + 1;
      if (!a.text && a.titel) { a.text = a.titel; }
      if (a.auswahl.length) {
        const n = a.auswahl.filter((x) => x.richtig).length;
        if (n === 0) r.hinweise.push(`Aufgabe ${a.nr}: keine Antwort als richtig markiert, die LernApp zeigt sie ohne Prüfung.`);
      }
      if (!a.loesung) r.hinweise.push(`Aufgabe ${a.nr}: keine Lösung.`);
      // Ergebnis: a) 12 | b) 3,5  →  Eingabefelder, die die App prüft (nur Zahlen)
      const erg = String(a.ergebnis || '').trim();
      a.ergebnis = [];
      if (erg && !a.auswahl.length) {
        const teile = erg.split(/\s*[|;\n]\s*/).map((x) => x.replace(/^[-*•]\s*/, '').trim()).filter(Boolean);
        const felder = teile.map(ergebnisFeld);
        if (felder.length && felder.every(Boolean)) a.ergebnis = felder;
        else r.hinweise.push(`Aufgabe ${a.nr}: Ergebnis ist keine Zahl, die Karte bleibt offen.`);
      }
      // Reihenfolge: Zeilen in der richtigen Reihenfolge  →  „in die richtige Reihenfolge tippen“
      const rf = String(a.reihenfolge || '').split('\n').map((x) => x.replace(/^\s*([-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);
      a.reihenfolge = [];
      if (rf.length >= 2 && !a.auswahl.length && !a.ergebnis.length) a.reihenfolge = rf;
      else if (rf.length) r.hinweise.push(`Aufgabe ${a.nr}: Reihenfolge braucht mindestens zwei Zeilen und keine Auswahl, die Karte bleibt offen.`);
    });

    // Die Erwartung zum Exit-Ticket ist eine Lösung: nie im Feld exit_ticket lassen, das auch die Klasse bekommt
    const getrennt = erwartungTrennen(r.abschluss.exit_ticket || '');
    if (getrennt) {
      r.abschluss.exit_ticket = getrennt.frage;
      r.abschluss.erwartung = [getrennt.antwort, r.abschluss.erwartung].filter(Boolean).join('\n');
      r.hinweise.push('Die Erwartung stand beim Exit-Ticket. Sie steht jetzt nur in LehrerApp und Stundenblatt.');
    }

    if (!r.klasse.fach) r.fehlt.push('Fach');
    if (!r.stunde.lernziel) r.fehlt.push('Lernziel als Ich-kann-Satz');
    if (!r.aufgaben.length) r.fehlt.push('mindestens eine Aufgabe mit Text');
    r.ok = r.fehlt.length === 0;
    return abschliessen(r, text);
  }

  // „a) f'(2) = 12“, „12,5 %“, „-3“ → { label, wert, einheit }; null, wenn es keine Zahl ist
  function ergebnisFeld(t) {
    const m = t.match(/^(.*?)(?:=\s*)?([-−+]?\d+(?:[.,]\d+)?)\s*(%|[A-Za-zÄÖÜäöüµ°€$²³\/]{1,8})?\.?$/);
    if (!m) return null;
    const label = m[1].replace(/=\s*$/, '').trim();
    if (/[\d/^]$/.test(label)) return null; // „1/2“, „2^3“ oder „3 4“: lieber offen lassen
    return { label: label.replace(/:$/, ''), wert: parseFloat(m[2].replace('−', '-').replace(',', '.')), einheit: m[3] || '' };
  }

  function abschliessen(r, text) {
    // Datenschutz-Warnungen: grob, lieber einmal zu oft
    if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) r.warnungen.push('Im Text steht eine E-Mail-Adresse.');
    if (/(\+49|\b0\d{2,4})[\s/-]?\d{3,}[\s-]?\d{2,}/.test(text)) r.warnungen.push('Im Text steht etwas, das wie eine Telefonnummer aussieht.');
    if (/\b(note|noten|zensur)\s*[:=]\s*[1-6]/i.test(text)) r.warnungen.push('Im Text stehen Noten.');
    const fehltTeile = r.fehlt.slice();
    if (!r.vollstaendig && r.ok) fehltTeile.push('das Ende ab der letzten Aufgabe');
    if (fehltTeile.length) {
      r.bitte_an_ki = 'Bitte gib den kAImling-Block noch einmal vollständig in einem einzigen Codeblock aus und ergänze dabei: '
        + fehltTeile.join(', ') + '.';
    }
    return r;
  }

  const api = { lesen, SCHEMATA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.kaimlingBlockLesen = api;
})(typeof window !== 'undefined' ? window : this);
