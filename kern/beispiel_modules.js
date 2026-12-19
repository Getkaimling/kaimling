/* Inhaltsmodule ING – Stochastik 7.2 Zählstrategien (Beispiel-App).
   Module ohne Abhängigkeiten außer dem Kern → später in app-ing.html bzw. die Lernlandschaft übernehmbar.
   Kein CAS (Anlage C): nur normaler Taschenrechner. */
(() => {
const { m } = PM;
const GRUPPE = 'Stochastik · 7.2 Zählstrategien';
const fak = n => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
const nPr = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r *= (n - i); return r; };
const nCr = (n, k) => (k < 0 || k > n ? 0 : Math.round(nPr(n, k) / fak(k)));
const z = n => { try { return Number(n).toLocaleString('de-DE'); } catch (e) { return String(n); } };
const p4 = x => PM.fmt(x, 4);
const bin = (n, k) => m(`(${n} über ${k})`);
const PTOL = 0.0006;
const PHINWEIS = '<p class="hinweis">Als Bruch (z. B. <code>35/120</code>) oder Dezimalzahl auf 4 Nachkommastellen.</p>';

/* =====================================================================
   Modul ing.zaehl1 – Zählprinzip und Anordnungen
   ===================================================================== */
const PERSONEN = ['Azubis', 'Prüflinge', 'Teammitglieder', 'Schüler:innen'];
PM.registerModule({
  id: 'ing.zaehl1', gruppe: GRUPPE, bereich: 'Stochastik',
  titel: 'Zählprinzip und Anordnungen',
  kurz: 'Produktregel, n!, Codes mit und ohne Wiederholung – ohne alles aufzuschreiben.',
  bezug: 'Umgang mit Zufall und Wahrscheinlichkeit · Zählstrategien',
  voraus: [],
  erklaerung: () => `<h2>Wie viele Möglichkeiten gibt es?</h2>
    <p>Der Prüfstand in der Werkstatt hat einen 4-stelligen Ziffern-Code. Für jede Stelle gibt es 10 Ziffern. Statt alle Codes aufzuschreiben, multiplizierst du: ${m('10 · 10 · 10 · 10 = 10 000')}.</p>
    <div class="merke"><b>Produktregel (Zählprinzip)</b>Läuft ein Vorgang in Stufen ab und gibt es auf Stufe 1 ${m('n₁')}, auf Stufe 2 ${m('n₂')}, … Möglichkeiten, dann gibt es insgesamt ${m('n₁ · n₂ · … · n<sub>k</sub>')} Möglichkeiten.</div>
    <p>Bevor du rechnest, stell zwei Fragen:</p>
    <ol><li><b>Spielt die Reihenfolge eine Rolle?</b> (Code 1-2-3 ≠ 3-2-1?)</li><li><b>Darf sich etwas wiederholen?</b> (Ziffer zweimal? Person zweimal?)</li></ol>
    <table class="wt"><tr><th>Situation</th><th>Anzahl</th><th>Beispiel</th></tr>
    <tr><td>alle n Dinge anordnen</td><td>${m('n! = n · (n−1) · … · 1')}</td><td>5 Prüfschritte: ${m('5! = 120')}</td></tr>
    <tr><td>k Stellen, Wiederholung erlaubt</td><td>${m('nᵏ')}</td><td>8 DIP-Schalter: ${m('2⁸ = 256')}</td></tr>
    <tr><td>k Plätze, ohne Wiederholung</td><td>${m('n · (n−1) · … · (n−k+1) = n!/(n−k)!')}</td><td>3 Rollen aus 7 Azubis: ${m('7 · 6 · 5 = 210')}</td></tr></table>
    <p class="small">Taschenrechner: Taste <b>x!</b> für die Fakultät, <b>nPr</b> für ${m('n!/(n−k)!')} (z. B. 7 nPr 3 = 210). Übrigens: ${m('0! = 1')}.</p>
    <div class="achtung"><b>Typischer Fehler:</b> Bei „3 Rollen aus 7“ nicht ${m('7³')} rechnen – eine Person kann nicht zwei Rollen gleichzeitig haben. Jede Stufe hat eine Möglichkeit weniger.</div>`,
  experimente: [{
    titel: 'Zähl-Werkstatt',
    text: 'Du ziehst k Zeichen aus n Zeichen A, B, C, … Stell ein, ob sich Zeichen wiederholen dürfen und ob die Reihenfolge zählt. Bei kleinen Zahlen listet Kaimy alle Ergebnisse auf – zähl nach!',
    aufbau(el, api) {
      let n = 4, k = 2, wdh = true, rf = true;
      el.innerHTML = '<div class="regler"></div><div class="schalter"></div><div class="anzeige"></div><div class="liste"></div>';
      api.regler(api.qs('.regler', el), { label: 'n', min: 2, max: 8, step: 1, wert: n, format: v => String(v), bei: v => { n = v; zeichne(); } });
      api.regler(api.qs('.regler', el), { label: 'k', min: 1, max: 4, step: 1, wert: k, format: v => String(v), bei: v => { k = v; zeichne(); } });
      const sw = api.qs('.schalter', el);
      api.schalter(sw, { label: 'Wiederholung erlaubt', an: wdh, bei: v => { wdh = v; zeichne(); } });
      api.schalter(sw, { label: 'Reihenfolge wichtig', an: rf, bei: v => { rf = v; zeichne(); } });
      let gemeldet = false;
      function aufzaehlen() {
        const zeichen = 'ABCDEFGH'.slice(0, n).split(''), out = [];
        const rek = (pref, start) => {
          if (out.length > 400) return;
          if (pref.length === k) { out.push(pref.join('')); return; }
          for (let i = rf ? 0 : start; i < n; i++) {
            if (!wdh && pref.indexOf(zeichen[i]) >= 0) continue;
            rek(pref.concat(zeichen[i]), wdh ? i : i + 1);
          }
        };
        rek([], 0); return out;
      }
      function zeichne() {
        let anz, formel, name;
        if (rf && wdh) { anz = Math.pow(n, k); formel = `${n}<sup>${k}</sup>`; name = 'mit Wiederholung, Reihenfolge wichtig'; }
        else if (rf && !wdh) { anz = k > n ? 0 : nPr(n, k); formel = k > n ? 'unmöglich (k &gt; n)' : `${n}!/(${n}−${k})!`; name = 'ohne Wiederholung, Reihenfolge wichtig'; }
        else if (!rf && !wdh) { anz = nCr(n, k); formel = k > n ? 'unmöglich (k &gt; n)' : `(${n} über ${k}) = ${n}!/(${k}!·(${n}−${k})!)`; name = 'ohne Wiederholung, Reihenfolge egal'; }
        else { anz = nCr(n + k - 1, k); formel = `(${n + k - 1} über ${k})`; name = 'mit Wiederholung, Reihenfolge egal (Bonus, nicht prüfungsrelevant)'; }
        api.qs('.anzeige', el).innerHTML = `<p><b>${name}</b></p><p>Anzahl: ${m(formel)} = <b>${z(anz)}</b></p>`;
        const liste = aufzaehlen();
        api.qs('.liste', el).textContent = liste.length <= 400 ? liste.join(' ') : 'Zu viele zum Auflisten – genau dafür gibt es die Formeln.';
        if (!rf && !wdh && k >= 2 && k <= n && !gemeldet) { gemeldet = true; api.sag(`Vergleich mal: Mit Reihenfolge wären es ${nPr(n, k)}, also ${k}! = ${fak(k)}-mal so viele.`, 'tipp', 7000); }
      }
      zeichne();
    }
  }],
  uebung: {
    generatoren: [
      // Produktregel
      R => {
        const K = R.pick([
          { t: 'Ein Schaltschrank wird konfiguriert', s: [['Gehäuse', 2, 5], ['Netzteile', 2, 5], ['Lüfter', 2, 4]] },
          { t: 'Ein Sensormodul wird zusammengestellt', s: [['Sensortypen', 3, 6], ['Gehäusefarben', 2, 5], ['Kabellängen', 2, 4]] },
          { t: 'Ein E-Bike wird im Online-Konfigurator gewählt', s: [['Rahmengrößen', 3, 5], ['Akkus', 2, 4], ['Farben', 3, 6], ['Sättel', 2, 3]] }
        ]);
        const w = K.s.map(([nm, lo, hi]) => [nm, R.int(lo, hi)]), erg = w.reduce((a, x) => a * x[1], 1);
        return {
          frage: `${K.t}. Zur Wahl stehen ${w.map(([nm, v]) => `${v} ${nm}`).join(', ')}. Wie viele verschiedene Varianten gibt es?`,
          felder: [{ label: 'Anzahl =', loesung: erg }],
          diagnose: v => (v[0] === w.reduce((a, x) => a + x[1], 0) ? 'Du hast addiert. Jede Wahl wird mit jeder anderen kombiniert – also multiplizieren.' : null),
          hilfen: ['Zeichne gedanklich ein Baumdiagramm: Wie viele Äste hat jede Stufe?', 'Produktregel: die Anzahlen der Stufen multiplizieren.'],
          loesungsweg: `${m(w.map(x => x[1]).join(' · ') + ' = ' + z(erg))}`
        };
      },
      // n!
      R => {
        const n = R.int(4, 8), K = R.pick([`${n} Prüfschritte sollen in eine Reihenfolge gebracht werden`, `${n} Sensoren werden nacheinander an eine Messleiste mit ${n} Plätzen gesteckt`, `${n} Teams halten ihre Präsentation nacheinander`]);
        return {
          frage: `${K}. Wie viele verschiedene Reihenfolgen gibt es?`,
          felder: [{ label: 'Anzahl =', loesung: fak(n) }],
          diagnose: v => (v[0] === Math.pow(n, n) ? 'Jedes Element kommt nur einmal dran – auf dem zweiten Platz gibt es eine Möglichkeit weniger.' : v[0] === n * (n - 1) ? 'Du hast nur zwei Stufen gerechnet. Es werden alle Plätze besetzt.' : null),
          hilfen: [`Für den ersten Platz gibt es ${n} Möglichkeiten, für den zweiten noch ${n - 1}, …`, `Das ist ${m(n + '!')}. Taschenrechner: Taste x!.`],
          loesungsweg: `${m(`${n}! = ${Array.from({ length: n }, (_, i) => n - i).join(' · ')} = ${z(fak(n))}`)}`
        };
      },
      // n^k
      R => {
        const K = R.pick([
          () => { const k = R.int(4, 10); return { n: 2, k, t: `Ein Steuergerät hat ${k} DIP-Schalter, jeder ist „an“ oder „aus“. Wie viele Einstellungen gibt es?` }; },
          () => { const k = R.int(3, 6); return { n: 10, k, t: `Ein Zugangscode besteht aus ${k} Ziffern (0–9), Ziffern dürfen sich wiederholen. Wie viele Codes gibt es?` }; },
          () => { const k = R.int(2, 4); return { n: 16, k, t: `Eine Geräteadresse besteht aus ${k} Hexadezimalziffern (0–9, A–F). Wie viele Adressen gibt es?` }; },
          () => { const k = R.int(3, 6); return { n: 3, k, t: `Eine Signalleuchte zeigt ${k}-mal nacheinander Rot, Gelb oder Grün. Wie viele Signalfolgen gibt es?` }; }
        ])();
        const erg = Math.pow(K.n, K.k);
        return {
          frage: K.t,
          felder: [{ label: 'Anzahl =', loesung: erg }],
          diagnose: v => (v[0] === nPr(K.n, K.k) ? 'Hier dürfen sich Zeichen wiederholen – jede Stelle hat wieder alle Möglichkeiten.' : v[0] === K.n * K.k ? 'Nicht n · k: Bei jeder Stelle wird mit allen Möglichkeiten weitermultipliziert.' : null),
          hilfen: [`Jede der ${K.k} Stellen hat ${K.n} Möglichkeiten – unabhängig von den anderen.`, `${m(Array(K.k).fill(K.n).join(' · '))} = ${m(K.n + '<sup>' + K.k + '</sup>')}`],
          loesungsweg: `${m(`${K.n}<sup>${K.k}</sup> = ${z(erg)}`)}`
        };
      },
      // n!/(n-k)!
      R => {
        const n = R.int(5, 12), k = R.int(2, 4);
        const K = R.pick([
          { t: `Aus ${n} ${R.pick(PERSONEN)} werden ${k === 2 ? 'Leitung und Stellvertretung' : k === 3 ? 'Leitung, Stellvertretung und Protokoll' : 'Leitung, Stellvertretung, Protokoll und Zeitnahme'} besetzt. Niemand bekommt zwei Rollen.` },
          { t: `Beim Lötwettbewerb treten ${n} Azubis an. Die Plätze 1 bis ${k} werden vergeben.` },
          { t: `${k} von ${n} Prüfplätzen werden nacheinander mit den Messgeräten M1 bis M${k} belegt (je Platz höchstens ein Gerät).` }
        ]);
        const erg = nPr(n, k);
        return {
          frage: `${K.t} Wie viele Möglichkeiten gibt es?`,
          felder: [{ label: 'Anzahl =', loesung: erg }],
          diagnose: v => (v[0] === Math.pow(n, k) ? 'Ohne Wiederholung: Wer schon eine Rolle hat, fällt für die nächste weg.' : v[0] === nCr(n, k) ? 'Die Rollen/Plätze sind verschieden – die Reihenfolge zählt hier, also nicht durch k! teilen.' : null),
          hilfen: [`Erste Rolle: ${n} Möglichkeiten, zweite: ${n - 1}, …`, `Es sind ${k} Faktoren: ${m(Array.from({ length: k }, (_, i) => n - i).join(' · '))}. Taschenrechner: ${n} nPr ${k}.`],
          loesungsweg: `${m(`${Array.from({ length: k }, (_, i) => n - i).join(' · ')} = ${n}!/${n - k}! = ${z(erg)}`)}`
        };
      },
      // Modell wählen
      R => {
        const typ = R.pick(['pin', 'rollen', 'team']);
        let n, k, t;
        if (typ === 'pin') { n = R.pick([2, 10, 16]); k = R.int(3, 5); t = `Ein Code hat ${k} Stellen, jede Stelle kann eines von ${n} Zeichen sein (Wiederholung erlaubt).`; }
        else if (typ === 'rollen') { n = R.int(6, 12); k = R.int(2, 4); t = `Aus ${n} Azubis werden ${k} verschiedene Aufgaben (Messen, Protokoll, …) an je eine Person vergeben.`; }
        else { n = R.int(6, 15); k = R.int(2, 4); t = `Aus ${n} gelieferten Bauteilen werden ${k} für eine Stichprobe entnommen. Es kommt nur darauf an, welche Teile es sind.`; }
        const opts = [
          { t: `${m(`${n}<sup>${k}</sup>`)} = ${z(Math.pow(n, k))} – mit Wiederholung, Reihenfolge wichtig`, warum: 'Das passt nur, wenn sich Zeichen bzw. Personen wiederholen dürfen.' },
          { t: `${m(`${n}!/(${n}−${k})!`)} = ${z(nPr(n, k))} – ohne Wiederholung, Reihenfolge wichtig`, warum: 'Das passt, wenn jedes Element nur einmal vorkommt und die Plätze verschieden sind.' },
          { t: `${bin(n, k)} = ${z(nCr(n, k))} – ohne Wiederholung, Reihenfolge egal`, warum: 'Das passt, wenn es nur auf die Auswahl ankommt, nicht auf die Reihenfolge.' },
          { t: `${m(`${n} · ${k}`)} = ${z(n * k)} – je Stelle n Möglichkeiten, k-mal addiert`, warum: 'n · k zählt nicht alle Kombinationen. Bei Stufen wird multipliziert, nicht n mal k gerechnet.' }
        ];
        if (new Set([Math.pow(n, k), nPr(n, k), nCr(n, k), n * k]).size < 4) return null;
        return {
          typ: 'auswahl', frage: `${t}<br>Welches Modell und welche Anzahl passen?`,
          optionen: opts, richtig: { pin: 0, rollen: 1, team: 2 }[typ],
          hilfen: ['Frage 1: Spielt die Reihenfolge eine Rolle?', 'Frage 2: Darf sich etwas wiederholen?'],
          loesungsweg: { pin: 'Reihenfolge wichtig (Code), Wiederholung erlaubt ⇒ nᵏ.', rollen: 'Rollen sind verschieden (Reihenfolge wichtig), niemand doppelt ⇒ n!/(n−k)!.', team: 'Nur die Auswahl zählt, kein Teil doppelt ⇒ (n über k).' }[typ]
        };
      },
      // Durchprobieren
      R => {
        const n = R.pick([10, 16]), k = R.int(3, 5), s = R.pick([1, 2, 3, 5]);
        const h = Math.pow(n, k) * s / 3600;
        if (h > 5000) return null;
        return {
          frage: `Ein Angreifer probiert alle ${k}-stelligen Codes aus ${n === 10 ? 'Ziffern 0–9' : 'Hexadezimalziffern 0–F'} durch. Ein Versuch dauert ${s} s. Wie viele <b>Stunden</b> dauert es höchstens, bis er den Code gefunden hat?`,
          felder: [{ label: 'Zeit in h ≈', loesung: Math.round(h * 100) / 100, tol: Math.max(0.02, h * 0.005) }],
          hilfen: [`Erst zählen: ${m(`${n}<sup>${k}</sup>`)} Codes.`, `Anzahl · ${s} s ergibt Sekunden. Durch 3600 teilen.`],
          loesungsweg: `${m(`${n}<sup>${k}</sup> · ${s} s = ${z(Math.pow(n, k) * s)} s`)} ⇒ ${m(`: 3600 ≈ ${PM.fmt(h, 2)} h`)}`
        };
      }
    ]
  },
  selbsttest: { anzahl: 8 }
});

/* =====================================================================
   Modul ing.zaehl2 – Auswählen (Binomialkoeffizient) und Laplace
   ===================================================================== */
PM.registerModule({
  id: 'ing.zaehl2', gruppe: GRUPPE, bereich: 'Stochastik',
  titel: 'Auswählen und Laplace',
  kurz: 'Binomialkoeffizient „n über k“ und Wahrscheinlichkeiten durch Zählen – z. B. Stichproben mit defekten Teilen.',
  bezug: 'Umgang mit Zufall und Wahrscheinlichkeit · Zählstrategien, Vorbereitung auf die Binomialverteilung',
  voraus: ['ing.zaehl1'],
  erklaerung: () => `<h2>Wenn nur die Auswahl zählt</h2>
    <p>Aus 7 Azubis wird ein 3er-Prüfteam gelost – ohne Rollen. Mit Rollen wären es ${m('7 · 6 · 5 = 210')} Möglichkeiten. Jedes Team taucht darin aber ${m('3! = 6')}-mal auf (nur die Rollen sind vertauscht). Also gibt es ${m('210 : 6 = 35')} Teams.</p>
    <div class="merke"><b>Binomialkoeffizient</b>Die Anzahl der Möglichkeiten, k Elemente aus n auszuwählen (ohne Wiederholung, Reihenfolge egal), ist<br>${m('(n über k) = n! / (k! · (n−k)!)')}. Taschenrechner: <b>nCr</b>, z. B. 7 nCr 3 = 35.</div>
    <p>Nützlich: ${m('(n über 0) = 1')}, ${m('(n über 1) = n')}, ${m('(n über k) = (n über n−k)')} – 3 auswählen ist dasselbe wie 4 weglassen.</p>
    <h2>Laplace-Wahrscheinlichkeit durch Zählen</h2>
    <div class="merke"><b>Laplace</b>Sind alle Ergebnisse gleich wahrscheinlich, gilt ${m('P(E) = Anzahl günstige / Anzahl mögliche')}.</div>
    <p><b>Beispiel Wareneingang:</b> 20 Sensoren, davon 3 defekt; 4 werden zufällig entnommen.<br>
    Mögliche Stichproben: ${bin(20, 4)} = 4845.<br>
    Kein defekter: alle 4 aus den 17 guten ⇒ ${bin(17, 4)} = 2380 ⇒ ${m('P ≈ 0,4912')}.<br>
    Genau ein defekter: 1 aus 3 defekten <b>und</b> 3 aus 17 guten ⇒ ${m('3 · 680 = 2040')} ⇒ ${m('P ≈ 0,4211')}.</p>
    <div class="achtung"><b>Achtung:</b> Bei Stichproben ohne Zurücklegen nicht mit ${m('(3/20)')} „pro Zug“ rechnen – nach jedem Zug ändert sich der Anteil. Mit dem Zählen über ${m('(n über k)')} bist du auf der sicheren Seite.</div>`,
  experimente: [{
    titel: 'Stichproben-Labor',
    text: 'Eine Lieferung hat N Teile, davon D defekt. Du entnimmst k Teile ohne Zurücklegen. Zieh 1000 Stichproben und vergleiche die Häufigkeiten (orange) mit den berechneten Wahrscheinlichkeiten (blau).',
    aufbau(el, api) {
      let N = 20, D = 3, k = 4, sim = null;
      el.innerHTML = '<div class="regler"></div><div class="knoepfe" style="margin:.3rem 0"><button class="btn primary klein" data-a="sim">1000 Stichproben ziehen</button></div><div class="anzeige"></div>';
      const rg = api.qs('.regler', el), f = v => String(v);
      api.regler(rg, { label: 'N', min: 8, max: 40, step: 1, wert: N, format: f, bei: v => { N = v; if (D > N) D = N; sim = null; zeichne(); } });
      api.regler(rg, { label: 'D', min: 1, max: 8, step: 1, wert: D, format: f, bei: v => { D = v; sim = null; zeichne(); } });
      api.regler(rg, { label: 'k', min: 1, max: 8, step: 1, wert: k, format: f, bei: v => { k = v; sim = null; zeichne(); } });
      api.qs('[data-a="sim"]', el).onclick = () => {
        const R = api.rng(), cnt = new Array(Math.min(D, k) + 1).fill(0);
        for (let r = 0; r < 1000; r++) {
          const teile = []; for (let i = 0; i < N; i++) teile.push(i < D ? 1 : 0);
          let def = 0; for (let j = 0; j < k; j++) { const idx = R.int(0, teile.length - 1); def += teile[idx]; teile.splice(idx, 1); }
          cnt[def]++;
        }
        sim = cnt; zeichne();
        api.sag('Je mehr Stichproben, desto näher liegen Häufigkeit und Wahrscheinlichkeit beieinander.', 'tipp', 5000);
      };
      function zeichne() {
        const dd = Math.min(D, N), kk = Math.min(k, N), alle = nCr(N, kk);
        let html = `<p>Mögliche Stichproben: ${bin(N, kk)} = <b>${z(alle)}</b></p>`;
        for (let x = 0; x <= Math.min(dd, kk); x++) {
          const p = nCr(dd, x) * nCr(N - dd, kk - x) / alle, h = sim && sim[x] != null ? sim[x] / 1000 : null;
          html += `<div class="balken"><span>${m(`P(X = ${x})`)}</span><span class="b"><i style="width:${(p * 100).toFixed(1)}%;background:var(--p-blau2)"></i></span><span>${p4(p)}</span></div>`;
          if (h != null) html += `<div class="balken"><span class="small">Häufigkeit</span><span class="b"><i style="width:${(h * 100).toFixed(1)}%;background:var(--p-orange)"></i></span><span>${p4(h)}</span></div>`;
        }
        html += `<p class="small">X = Anzahl defekter Teile in der Stichprobe. Formel: ${m('P(X = x) = (D über x) · (N−D über k−x) / (N über k)')}</p>`;
        api.qs('.anzeige', el).innerHTML = html;
      }
      zeichne();
    }
  }],
  uebung: {
    generatoren: [
      // n über k
      R => {
        const n = R.int(6, 20), k = R.int(2, Math.min(5, n - 2));
        const t = R.pick([`Aus ${n} Azubis wird ein ${k}er-Team für die Messe gelost (ohne Rollen).`, `Aus ${n} gelieferten Platinen werden ${k} für einen Belastungstest ausgewählt.`, `Aus ${n} Wahlpflicht-Modulen wählst du ${k}.`]);
        return {
          frage: `${t} Wie viele Möglichkeiten gibt es?`,
          felder: [{ label: 'Anzahl =', loesung: nCr(n, k) }],
          diagnose: v => (v[0] === nPr(n, k) ? `Das wäre mit Reihenfolge. Jede Auswahl wurde ${k}! = ${fak(k)}-mal gezählt – teile noch durch ${k}!.` : null),
          hilfen: ['Reihenfolge egal, keine Wiederholung ⇒ Binomialkoeffizient.', `${bin(n, k)} = ${m(`${n}! / (${k}! · ${n - k}!)`)} – Taschenrechner: ${n} nCr ${k}.`],
          loesungsweg: `${bin(n, k)} = ${m(`${z(nPr(n, k))} : ${k}! = ${z(nCr(n, k))}`)}`
        };
      },
      // Wahr/Falsch
      R => {
        const n = R.int(5, 12), k = R.int(2, n - 2);
        const A = R.pick([
          [`(${n} über ${k}) = (${n} über ${n - k})`, true, `Beide sind ${z(nCr(n, k))}: ${k} auswählen ist dasselbe wie ${n - k} weglassen.`],
          [`(${n} über 1) = ${n}`, true, 'Aus n Elementen eines auswählen: n Möglichkeiten.'],
          [`(${n} über 0) = 0`, false, `Nichts auswählen geht auf genau eine Art: (${n} über 0) = 1.`],
          [`${n} nPr ${k} ist kleiner als ${n} nCr ${k}`, false, `Umgekehrt: nPr = nCr · k!, also ${z(nPr(n, k))} > ${z(nCr(n, k))}.`],
          [`(${n} über ${k}) = ${n}!/(${n}−${k})!`, false, `Es fehlt das k! im Nenner: (${n} über ${k}) = ${n}!/(${k}!·${n - k}!).`],
          ['Beim Lotto „6 aus 49“ spielt die Reihenfolge der gezogenen Kugeln eine Rolle.', false, 'Es zählt nur, welche Zahlen gezogen wurden ⇒ (49 über 6).'],
          ['Bei einem Zahlenschloss spielt die Reihenfolge der Ziffern eine Rolle.', true, '1-2-3 öffnet ein anderes Schloss als 3-2-1 ⇒ Reihenfolge wichtig.']
        ]);
        return {
          typ: 'auswahl', fest: true, frage: `Stimmt die Aussage?<blockquote>${A[0]}</blockquote>`,
          optionen: ['wahr', 'falsch'], richtig: A[1] ? 0 : 1,
          hilfen: ['Probier es mit kleinen Zahlen aus oder rechne mit dem Taschenrechner nach.'], loesungsweg: A[2]
        };
      },
      // P(kein defekt)
      R => {
        const N = R.int(10, 30), D = R.int(1, 4), k = R.int(2, 5), g = nCr(N - D, k), a = nCr(N, k);
        return {
          frage: `Eine Lieferung enthält ${N} Sensoren, davon sind ${D} defekt. Für die Eingangskontrolle werden ${k} Sensoren zufällig entnommen. Wie groß ist die Wahrscheinlichkeit, dass <b>kein</b> defekter dabei ist?${PHINWEIS}`,
          felder: [{ label: 'P ≈', loesung: g / a, tol: PTOL }],
          diagnose: v => (Math.abs(v[0] - Math.pow((N - D) / N, k)) < PTOL ? 'Das wäre mit Zurücklegen. Die entnommenen Sensoren kommen nicht zurück – zähle mit (n über k).' : null),
          hilfen: [`Mögliche Stichproben: ${bin(N, k)}.`, `Günstig: alle ${k} aus den ${N - D} guten ⇒ ${bin(N - D, k)}.`, 'Laplace: günstige durch mögliche.'],
          loesungsweg: `${m(`P = (${N - D} über ${k}) / (${N} über ${k}) = ${z(g)} / ${z(a)} ≈ ${p4(g / a)}`)}`
        };
      },
      // P(genau 1 defekt)
      R => {
        const N = R.int(10, 30), D = R.int(2, 5), k = R.int(2, 5), g = D * nCr(N - D, k - 1), a = nCr(N, k);
        return {
          frage: `In einer Kiste liegen ${N} Platinen, ${D} davon haben einen Lötfehler. Du ziehst zufällig ${k} Platinen. Wie wahrscheinlich ist es, dass <b>genau eine</b> fehlerhafte dabei ist?${PHINWEIS}`,
          felder: [{ label: 'P ≈', loesung: g / a, tol: PTOL }],
          diagnose: v => (Math.abs(v[0] - nCr(N - D, k - 1) / a) < PTOL ? `Du hast nur die guten gezählt. Für die fehlerhafte gibt es noch ${D} Möglichkeiten – multiplizieren.` : null),
          hilfen: [`Mögliche: ${bin(N, k)}.`, `Günstig: 1 aus ${D} fehlerhaften <b>und</b> ${k - 1} aus ${N - D} guten.`, `${bin(D, 1)} · ${bin(N - D, k - 1)} – dann durch die möglichen teilen.`],
          loesungsweg: `${m(`P = ${D} · (${N - D} über ${k - 1}) / (${N} über ${k}) = ${z(g)} / ${z(a)} ≈ ${p4(g / a)}`)}`
        };
      },
      // Code mit lauter verschiedenen Zeichen
      R => {
        const n = R.pick([10, 10, 6]), k = R.int(2, 5), g = nPr(n, k), a = Math.pow(n, k);
        const zei = n === 10 ? 'Ziffern 0–9' : 'Zahlen eines Würfels (1–6)';
        return {
          frage: `Ein Gerät erzeugt einen zufälligen ${k}-stelligen Code aus ${zei}; jede Stelle wird unabhängig gewählt. Wie wahrscheinlich ist es, dass im Code <b>keine</b> Ziffer doppelt vorkommt?${PHINWEIS}`,
          felder: [{ label: 'P ≈', loesung: g / a, tol: PTOL }],
          hilfen: [`Mögliche Codes: ${m(`${n}<sup>${k}</sup>`)} (Wiederholung erlaubt).`, `Günstige Codes: ohne Wiederholung, Reihenfolge wichtig ⇒ ${m(`${n}!/(${n}−${k})!`)}.`],
          loesungsweg: `${m(`P = ${z(g)} / ${z(a)} ≈ ${p4(g / a)}`)}`
        };
      },
      // Ein bestimmtes Teil in der Auswahl
      R => {
        const n = R.int(8, 25), k = R.int(2, 6), g = nCr(n - 1, k - 1), a = nCr(n, k);
        return {
          frage: `Aus ${n} Azubis werden ${k} zufällig für den Messestand ausgelost. Wie groß ist die Wahrscheinlichkeit, dass eine bestimmte Person (z. B. du) dabei ist?${PHINWEIS}`,
          felder: [{ label: 'P ≈', loesung: g / a, tol: PTOL }],
          hilfen: [`Mögliche Auswahlen: ${bin(n, k)}.`, `Wenn du sicher dabei bist, werden nur noch ${k - 1} aus den übrigen ${n - 1} gewählt.`, `Vergleiche dein Ergebnis mit ${m(`${k}/${n}`)} – fällt dir etwas auf?`],
          loesungsweg: `${m(`P = (${n - 1} über ${k - 1}) / (${n} über ${k}) = ${z(g)} / ${z(a)} = ${k}/${n} ≈ ${p4(g / a)}`)}`
        };
      }
    ]
  },
  selbsttest: { anzahl: 8 }
});
})();
