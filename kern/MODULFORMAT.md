# Modulformat – Modul-Bibliothek und Klassen-Manifeste

So sehen die Inhalte aus, die der Kern abspielt. Ablage im eigenen Repo: `inhalte/module/<design>/*.js` und `inhalte/klassen/<schuljahr>/<klasse>-<fach>.json`. Ausgeliefert wird nur `site/`, nie Lösungen für die Lehrkraft.

## module/<derivat>/*.js – Modul-Bibliothek

- Eine Datei je Tages-App bzw. Thema, 1–2 Module mit `PM.registerModule({ id: '…', … })`; **`id` ist das erste Feld**.
- Eigene Hilfsfunktionen in einer Klammer `(() => { … })();`, Abhängigkeit nur der Kern (Muster `kern/beispiel_modules.js`).
- IDs sind dauerhaft (daran hängt der Speicherstand): nie umbenennen, nie doppelt. Präfix frei, aber fest je Fach, z. B. `mathe.…`, `info.…`.
- Dateiname: `<kapitel-oder-thema>.js`, z. B. `mathe/zaehlstrategien.js`.
- Ändern einer vorhandenen Datei ist erlaubt (Fehler, bessere Aufgaben); Speicherstände bleiben, solange die IDs bleiben.

## klassen/<schuljahr>/<klasse>-<fach>.json – Klassen-Manifest

```json
{"app": "11a-mathe-2027", "klasse": "11a", "fach": "Mathe", "untertitel": "Mathematik 2026/27", "derivat": "werkstatt",
 "version": "1.0.0", "schema": 1, "module": ["mathe.zaehl1", "mathe.zaehl2"], "stunden": {"mathe.zaehl1": "2026-11-25", "mathe.zaehl2": "2026-11-25"},
 "methoden": [], "importErlaubt": ["tag-11a-*"]}
```

| Feld | Bedeutung |
|---|---|
| `app` | Speicher-ID (`kaimling.<app>.v<schema>`), nie ändern |
| `module` | Reihenfolge auf der Lernlandkarte; nur diese Module erscheinen |
| `stunden` | **Datum der Stunde** je Modul: `{"<modul-id>": "JJJJ-MM-TT"}`, das Datum der ersten Stunde, in der das Modul im Unterricht lief. Setzt das Bauskript mit `--stunde` (unten); ein vorhandenes Datum bleibt. Module ohne Datum (z. B. Material ohne eigene Stunde) erscheinen im Ausfall-Training nur, wenn der Link sie mit `module` nennt. Die Startseite zeigt ganz oben als **Tagesmodul** das Modul mit dem neuesten Datum bis heute; ohne Einträge gibt es dort keine Tagesmodul-Karte. **Datumssperre:** Liegt das Datum nach heute (vorgebaute Stunde), ist das Modul bis zu diesem Tag in der App unsichtbar (Liste, Tagesmodul, Ausfall-Training, Adresse zeigt „Kommt am TT.MM.“); nur Anzeige, kein Schutz, darum nie für Klassenarbeiten. Nur IDs aus `module`. |
| `version` | Anzeige; jeder Build mit geändertem Inhalt löst ohnehin ein Update aus (Prüfsumme im Service Worker) |
| `schema` | nur bei Umbau der Speicherdaten erhöhen (Migration in `kern/core.js`) |
| `methoden` | freigeschaltete Methoden-IDs (`M01` …) für den **Methodenkoffer** (`kern/koffer.js`). Freischalten nur mit `pwa_bauen.py … --methode <Mnn>` – beim Bau des Moduls, das die Methode einführt, oder nach der Nachtrags-Maske (Feld „Methode eingeführt“). Die Karten kommen aus `inhalte/methoden.json`, erzeugt aus dem Methodenkatalog des Projekts mit `python3 werkzeuge/methoden_uebernehmen.py /mnt/project/claude_methoden_Methodenkatalog.md`; nie von Hand ändern. IDs nie entfernen (sonst verschwindet die Karte wieder). |
| `importErlaubt` | App-IDs, deren Fortschrittsdatei übernommen wird; `*` am Ende = alle mit diesem Anfang (alte Tages-Apps) |
| `avatar` | optional; `false` = ohne Avatar-Baukasten. Ein gespeicherter Avatar bleibt im Speicherstand erhalten. |
| `feedback` | in jeder Klassen-App; `{"formular": "<Formular-ID>", "tage": ["JJJJ-MM-TT"]}` (Formular-ID = Teil nach `id=` im Forms-Link; die Feld-IDs des eigenen Formulars unter `"felder": {"F2": "r…", …}`) baut die Seite **„Feedback“** (Reihen-Feedback, `kern/feedback.js`) ein. **Nur am Feedback-Tag offen:** im Menü, wenn heute in `tage` steht (Rückgabetage), oder nach dem QR-Code der LehrerApp `<Adresse der App>#/seite/feedback/<JJJJ-MM-TT>` (gilt nur, wenn das Datum heute ist); sonst ist die Seite geschlossen. Fragen und Ablauf im Projekt. Der Entwurf bleibt auf dem Gerät (nicht im Rucksack); die App baut nur den vorausgefüllten Link, abgeschickt wird in Forms. |

Adresse: `https://schule.example/<schuljahr>/<klasse>-<fach>/`, z. B. https://schule.example/2027-28/11a-mathe/

## Ausfall-Training

Fällt der Unterricht aus, bekommt die Klasse einen Link auf ein **im Menü ausgeblendetes** Modul:

```
https://schule.example/2027-28/<klasse>-<fach>/#ausfall?bis=JJJJ-MM-TT[&module=<id>,<id>]
```

- Gemischt werden Übungs- und Selbsttest-Aufgaben (nicht „Im Unterricht“) aller Module, deren Datum in `stunden` **bis einschließlich `bis`** liegt (`bis` = Vortag des ersten Ausfalltags). Neuere Stunden kommen häufiger dran (Gewicht 1 für das älteste bis 3 für das neueste Datum). Über jeder Aufgabe steht das Thema.
- Mit `module` (vor einer Arbeit: die Modul-IDs des Stoffs) nur diese Module; Module ohne Datum zählen dann mit, Module mit Datum nach `bis` nicht.
- Zwei Reiter: **Üben** (Runden wie im Modul, mit Hilfen und Fund fürs Sammelbuch) und **Selbsttest** (10 Aufgaben; erschließt kein Thema). Der Stand liegt im Speicher unter `_ausfall`, echte Module bleiben unberührt.
- Passt kein Modul (oder fehlt `bis`), erscheint ein freundlicher Hinweis mit Knopf zur Übersicht.

## Formeln und Fachbegriffe

- **Formeln:** Im Text einfach `x_W`, `x_0`, `x^2` oder mit Klammern `x_{max}`, `2^{n-1}` schreiben – der Kern stellt Index und Exponent tief bzw. hoch. Nur ein Zeichen oder `{…}`; Bezeichner wie `btn_taster` bleiben unverändert. Code (`<code>`, `<pre>`) und Elemente mit Klasse `roh` werden nie umgesetzt.
- **Fachbegriffe:** Je Bibliotheksdatei vor dem ersten Modul `PM.registerBegriffe({ 'Wendepunkt': 'Mini-Erklärung …', … })` (alternativ Feld `begriffe` im Modul). Der Kern markiert das erste Vorkommen je Abschnitt (auch mit Endung -e, -n, -en, -s, -es, -er, -ern); Antippen zeigt die Erklärung in Kaimys Sprechblase. Im Selbsttest, in Knöpfen, Links, Code und Modultiteln wird nichts markiert. Erklärungen kurz halten (1–2 Sätze, duzen).

## Aufgaben aus dem Unterricht

Die Klassen-App ist Unterrichts- und Übungsmedium zugleich: Die Aufgaben der Stunde stehen im Modul des Themas im optionalen Feld `unterricht`. **Folgestunde = eigenes Modul „Teil N“**: Setzt eine weitere Stunde das Thema fort, bekommt sie ein neues Modul (z. B. `info.garagentor2`, Titel „… – Teil 2“, Karten ab A, eigenes Datum in `stunden`), nie eine Kartengruppe im alten Modul. Dann erscheint vorne der Reiter **„Im Unterricht“**, und beim ersten Öffnen des Moduls ist er ausgewählt.

```js
unterricht: {
  titel: 'Mi 02.12.: Vierfeldertafeln', text: 'Anweisung für die ganze Stunde (steht auf jeder Seite).',
  gruppen: { 'B–D': 'Anweisung für alle Karten dieser Gruppe (einmal oben).' },
  aufgaben: [
    { k: 'A', gruppe: 'A', symbol: 'alarm', titel: 'Schnelltest am Prüfstand',             // Kartenkopf: Kurztitel statt Einleitungssatz
      grafik: GRAFIK.vft_a_luecke,                                                         // steht zuerst (HTML/SVG oder plot-Objekt)
      text: '<p>Situation …</p><ol type="a"><li>…</li></ol>',                             // Situation + Teilaufgaben a), b), c)
      aufgabe: { typ: 'zahl', frage: '', felder: [{ label: 'a) Feld 1 =', loesung: 76 }] },  // optional: automatisch geprüft
      hilfen: ['…', '…', '…'],                                                             // einzige Quelle der Hilfen
      loesung: '<ol type="a">…</ol>' },                                                    // ausführlicher Rechenweg, auch bei geprüften Karten
      fehler: ['Die Lernenden verwechseln … mit …', …],                                    // 1–3 typische Fehler (Pflicht seit 13.12.2026), nur LehrerApp-Aufgabenkarte
    { k: 'D', gruppe: 'B–D', pflicht: false, titel: 'Zusatz …', text: '…', hilfen: […], loesung: '…' }
  ]
}
```

**Karten:**
- **Kartenkopf:** Buchstabe, `symbol` (Kaimy-Pose `zeigt`, `denkt`, `staunt`, `freut`, `winkt`, `tipp` oder Icon `tafel`, `baum`, `lupe`, `alarm`, `rechner`, `partner`, `code`), Kurztitel; Pflicht = Stern, Zusatz = staunender Kaimy und gestrichelter Rahmen; `partner: true`, `rechner: true` setzen Icons. Kein Einleitungssatz, keine Anweisung, die auf jeder Karte gleich ist (→ `text` bzw. `gruppen`).
- **Grafik zuerst:** Feld `grafik`; der Text wiederholt nicht, was die Grafik zeigt. Diagramme kommen aus dem Diagramm-Baustein: Beschreibung in `<modul>.diagramme.json` neben dem Modul, dann `python3 kern/diagramm_bauen.py modul <modul>.diagramme.json <modul>.js` – schreibt `const GRAFIK = {id, id_luecke}` in den Block `// GRAFIK-ANFANG … // GRAFIK-ENDE`. Heißen die Teilaufgaben schon a), b), dann `"kennzeichen": "ziffern"` (Lücken 1, 2, …).
- **Hilfen und Lösung nur an der Karte:** `hilfen` und `loesung` der Karte gelten auch für automatisch geprüfte Karten; `aufgabe.hilfen`/`aufgabe.loesungsweg` nur noch bei Generatoren mit zahlenabhängigen Hilfen. `aufgabe.frage` darf leer sein. Rückmeldungen mit Posen: richtig = freut, Hilfe = denkt, Lösung = zeigt.
- **Lösung immer erreichbar:** in Karten und in der Übung von Anfang an; vor dem ersten Versuch nur eine Rückfrage („Selbst probiert? Nochmal tippen“).
- Rechenweg als Tabelle Schritt · Rechnung · Ergebnis: `<table class="wt rw">`; Zwischenschritte als `<span class="schritt">`.

- Je Karte holt sich jede:r die **gestuften Hilfen einzeln** („Hilfe 1 von 3“). Die Lösung kommt nach einer Rückfrage, solange noch Hilfen offen sind. „Als erledigt markieren“ setzt einen Haken. Der Stand je Karte (`ua` im Modul-Speicher: geholte Hilfen, Lösung angesehen, erledigt) bleibt auf dem Gerät und wird beim Rucksack-Import zusammengeführt.
- **Anzeigegruppen:** Feld `gruppe` je Karte = Abschnitt der Stunde wie in der Verlaufstabelle, z. B. `'Einstieg'`, `'A'`, `'B–D'`, `'Exit-Ticket'`. Aufeinanderfolgende Karten mit gleicher `gruppe` stehen auf einer Seite; die Lernenden gehen mit „Weiter“ zur nächsten (Reiter oben nur für schon erreichte Abschnitte). Ohne `gruppe` ist jede Karte eine eigene Seite. So verrät eine spätere Aufgabe keine Lösung einer früheren. Einstieg und Exit-Ticket sind eigene Karten mit eigener Gruppe.
- Gespeichert werden je Karte Hilfen (seit 1.12.0 auch bei geprüften Karten), Lösung angesehen, erledigt und die **Eingaben** (`e`) sowie die zuletzt offene Seite. Eine automatisch geprüfte Karte gilt als erledigt, sobald sie richtig gelöst oder die Lösung gezeigt wurde; ein Generator bekommt je Karte einen festen Startwert, damit nach dem Neuladen dieselben Zahlen kommen.
- **Zahlenfelder:** Die angezeigte Lösung hat bis zu 4 Nachkommastellen (Feld `stellen` ändert das). Prozent zählt gleichwertig: `65 %` = `0,65`.
- `aufgabe` (Aufgabenobjekt oder Generator wie in `uebung`) macht die Karte automatisch prüfbar. Ohne `aufgabe` ist sie eine offene Karte, etwa für SQL, Code, Begründungen oder Diagramme.
- Lösungen gegliedert schreiben, nicht als Fließtext: Teilaufgaben als `<ol>`, Rechnungen als `<table>`, Code als `<pre>`.
- Das Modul behält Erklärung, Experiment, Üben und Selbsttest zum Weiterüben zu Hause.
- **Aufgabenkarte in der LehrerApp:** `kern/lehrkraft_bauen.py` liest diese Karten über `kern/module_laden.py` (mit dem echten Kern, Grafiken als SVG) und zeigt je Phase die Karten ihrer Gruppe aufklappbar mit Hilfen, Lösung und `fehler`. Die Moduldatei ist die einzige Quelle; ändert sich eine Karte, zeigt die nächste gebaute LehrerApp sie automatisch.

## Ablauf (Klassen-App bauen, Stufe 3; pwa_bauen.py folgt später)

```
# neue Bibliotheksdatei inhalte/module/werkstatt/bedingte.js schreiben, dann:
python3 kern/pwa_bauen.py kern inhalte/klassen/2027-28/11a-mathe.json --modul mathe.bed1 --modul mathe.bed2 --stunde 2026-12-02 --hochzaehlen
```

`--stunde` trägt das Datum der Stunde für die `--modul`-IDs in `stunden` ein (nur, wenn dort noch keins steht).

## Materialkasten und Kopiervorlagen
- **`material`** im Modul (`{ titel, html }` oder Liste davon): steht eingeklappt als Kasten „Material“ über jeder Übungs- und Selbsttestaufgabe des Moduls, z. B. das Zustandsdiagramm, auf das sich die Fragen beziehen. Ein Generator kann je Aufgabe ein eigenes `material` zurückgeben oder mit `material: false` keins zeigen. Grafiken im Kasten öffnen sich per Antippen groß. Regel: „Materialkasten“.
- **`<pre class="code kopierbar">`**: Codeblock bekommt oben rechts den Knopf „Code kopieren“ (Rückmeldung „Kopiert ✓“, iPad-Fallback, im Druck aus). Nur für Kopiervorlagen (Rahmenprogramm, Beispielcode, freigegebene Musterlösung), nie an Lücken-, Ordnen- oder Prüfaufgaben, weil Kopieren dort das Lernen umgeht. Standard: kein Knopf.
