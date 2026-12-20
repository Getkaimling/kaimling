# kern/ – Schnittstelle für Bauseite und Bauskripte

Stand: Version 0.1.3 des Kerns (20.12.2026). Diese Datei beschreibt, wie aus den Vorlagen in `kern/` eine **LernApp**, eine **LehrerApp** und ein **PDF** werden.
Die Bauseite (im Browser) und die Python-Skripte bauen dasselbe. Was hier steht, bleibt stabil: Neue Felder kommen nur optional dazu,
vorhandene Namen werden nicht umbenannt. Ändert sich doch etwas, steht es unten unter „Änderungen“.

Grundsätze für alle drei Produkte:
- **Keine KI in LernApp und LehrerApp.** Die Apps rufen keinen KI-Dienst auf; KI hilft nur beim Planen, nie im Unterricht.
- **Keine Schülerdaten.** Lernstände bleiben im Browser des Geräts (`localStorage`), es gibt kein Login, kein Tracking und keine Anfragen an fremde Server.
- **Lösungen nie in die LernApp für alle**, wenn sie dort nicht hingehören: Die LehrerApp enthält Lösungen und Hilfen und wird nur an die Lehrkraft gegeben.
- Alles ist eine **einzelne HTML-Datei** ohne Nachladen aus dem Netz (läuft offline, über Teams, auf iPads).

## 1. LernApp (eine Datei, z. B. ein Modul oder eine kleine Reihe)

Bauen: `python3 kern/bauen.py kern <module.js> <ausgabe.html> <app-id> <kurz> <untertitel> [extra.css] [--derivat <design>]`
Beispiel: `python3 kern/bauen.py kern kern/beispiel_modules.js probe.html beispiel-11a 11a "Mathematik" --derivat terminal`

Aufbau der Datei (Reihenfolge ist wichtig; so baut sie `lernapp_html()` in `kern/bauen.py`):

| Teil | Quelle | Pflicht |
|---|---|---|
| `<style>` | `kern/core.css`, danach `kern/themes/<design>.css` und eigenes CSS | ja |
| `<noscript>` | `kern/noscript.html` | ja |
| `<script>` | `kern/assets.js` (leere Vorlage für eine eigene Figur, `window.PM_ASSETS`) | nein, ohne Figur läuft alles |
| `<script>` | `kern/core.js` (stellt `PM` bereit) | ja |
| `<script>` | Module: je Modul `PM.registerModule({ id: '…', … })`, Format in `kern/MODULFORMAT.md`, Muster `kern/beispiel_modules.js` | ja |
| `<script>` | optional `kern/koffer.js` (Methodenkoffer), `kern/feedback.js` mit `window.PM_FEEDBACK` (siehe Datei) | nein |
| `<script>` | `PM.start({...})` | ja |

`PM.start(cfg)`:

| Feld | Bedeutung |
|---|---|
| `app` | Speicher-ID, ergibt den Schlüssel `kaimling.<app>.v<schema>` im `localStorage`. Nie ändern, sonst ist der Lernstand weg. |
| `kurz` | Kurzname in Kopfzeile und Fenstertitel, z. B. die Lerngruppe |
| `titel`, `untertitel` | Titel (aus `themes/<design>.json`) und Untertitel |
| `schema` | Version der Speicherdaten, Standard 1 |
| `appVersion` | Anzeige im Fuß |
| `hintergrund` | Farben des Low-Poly-Hintergrunds (aus `themes/<design>.json`) |
| optional | `stunden` (`{"<modul-id>": "JJJJ-MM-TT"}`), `importErlaubt`, `regeln` (`rundeMin`, `rundeNoetig`, `schwelle` …) |

Öffentliche Funktionen von `PM`: `registerModule`, `registerSeite`, `registerCollection`, `registerBegriffe`, `start`, `plot`, `poly`, `fmt`, `m`, `nomen`,
`dativPl`, `rng`, `parseNum`, `zahlLesen`, `sag`, `version`. `PM._intern` ist kein Teil der Schnittstelle.

Designs (`--derivat`, Feld `derivat`): `terminal` (grün), `blaupause` (blau), `atelier` (violett), `werkstatt` (gelb/stahl). Je Design gehören
`themes/<design>.css` und `themes/<design>.json` zusammen. Ein neues Design = zwei neue Dateien mit denselben Feldern.

Figur: `window.PM_ASSETS.figur_<stimmung>` mit `idle`, `tipp`, `zeigt`, `winkt`, `denkt`, `freut`, `staunt` (Data-URL, PNG oder SVG). Fehlt eine
Stimmung, nimmt der Kern `figur_idle`; fehlt die Figur ganz, zeigt er nichts. Lernende können die Figur in „Einstellungen“ ausblenden.
Optional `figur_laeuft` (Bildstreifen 4 × 32 px) für die Fortschrittsbahn und `icon_<name>` (16 × 16) statt der eingebauten Ersatz-Icons.

## 2. LehrerApp (eine Datei je Unterrichtstag)

Bauen: `python3 kern/lehrkraft_bauen.py app . <tag.json> <ausgabe.html>` (im Wurzelordner des Repos, braucht Python-Paket `qrcode`
und für die QR-Gegenprüfung `opencv-python-headless`, `numpy`, `pillow`).
Vorlagen: `kern/lehrkraft/geruest.html` (Platzhalter `{{TITEL}}`, `{{KOPF}}`, `<!--{{KOPFKNOEPFE}}-->`, `<!--{{INHALT}}-->`, `/*{{EXTRA_CSS}}*/`,
`<!--{{SKRIPT}}-->`) und `kern/lehrkraft/lehrerapp.js`. Davor stehen im Skript `const TAG = {...}` und `const PIXEL = {...}`.

`tag.json` (Beispiel im kAImling-Repo unter `beispiel/tag.json`):

| Feld | Bedeutung |
|---|---|
| `datum` | `JJJJ-MM-TT` |
| `titel`, `hinweis` | Titel des Tages; Hinweis als Karte oben. Beginnt `titel` mit „TEST“, steht „TEST –“ im Kopf |
| `url` | Adresse, aus der die QR-Codes je Block entstehen (`url#u1`) |
| `bloecke[]` | je Stunde: `u` (`U1` …), `start`, `ende` (`HH:MM`), `klasse`, `fach`, `raum`, `thema`, optional `derivat` (Design des Beamer-Fensters), `app` (https-Adresse der LernApp → großer QR), `pdf` (`false` = kein PDF-Knopf), `modul` |
| `bloecke[].phasen[]` | `t` (Titel), `min`, `ich` (Liste, nur für die Lehrkraft), `sus` (Auftrag, erscheint am Beamer), optional `app`, `hilfen` (Liste), `loesung` (HTML), `pose`, `karten` |
| `karten[]` | optional, zusätzliche Karten `{titel, html}` in der Übersicht |

Am Beamer erscheinen nur Timer, Phase, Auftrag (`sus`) und Ablauf. **`ich`, `hilfen` und `loesung` gehen nie ans Beamer-Fenster**; eine Lösung erscheint
dort nur, wenn die Lehrkraft sie mit „▶ an Beamer“ aufdeckt. Menüpunkte für einen eigenen Server (Material, Klassenarbeiten, Dokumente, Abmelden) sind in
der lokalen Datei ausgeblendet; sie gehören zu einem späteren Rezept mit eigenem Server.

## 3. PDF mit Aufgaben

Bauen: `python3 kern/druck_bauen.py kern <inhalt.json> <ausgabe-ohne-endung> [--derivat <design>]` → HTML und PDF (PDF mit dem Python-Paket
`playwright` und Chromium; Schriften holt `kern/plakat.py` einmal per `npm pack`). Ohne Playwright entsteht nur das HTML; das lässt sich im Browser als PDF drucken.
Muster: `kern/druck/beispiel_schueler.json` (Material für Lernende), `kern/druck/beispiel_pruefung.json` (Klassenarbeit mit Punkten).
Felder für die Fußzeile: `lehrkraft`, `schule` (beide optional). Logo und Figur kommen nur aus `kern/druck/bilder.json` (`logo`, `logo_farbe`, `figur` als
Data-URL, leer = kein Bild). Das Logo einer Schule nur mit ihrer Erlaubnis eintragen.

## 4. Was bewusst fehlt

- **Grundregel: Kaimy gehört zu kAImling, nie in die gebauten Apps.** Kaimy ist die Figur der kAImling-Seiten (Startseite, Bauseite). LernApp, LehrerApp und PDF, die aus den Vorlagen oder von der Bauseite kommen, zeigen Kaimy nicht, auch nicht als Standard.
- **Figuren und Pixelgrafiken:** Es kommen keine fremden Figuren, Avatare oder gezeichneten Icons mit. Ohne eigene Figur zeigen die Apps keine. Jede Schule kann ihre Figur selbst gestalten (Schlüssel `figur_<stimmung>` und `icon_<name>` in `PM_ASSETS`); für die Icons zeichnet der Kern einfache Ersatzsymbole.
- **Sammelbuch, nur als Bonus-Idee:** Lernende könnten für geschaffte Übungsrunden kleine Sammelkarten zu einem Thema des Fachs bekommen. Der Kern kann das, wenn jemand eine eigene Sammlung mit `PM.registerCollection([{ id, name, seltenheit, text }])` einbindet. Ohne Sammlung blendet er Sammelbuch, Booster und Menüpunkt aus. Eine fertige Sammlung gibt es bewusst nicht.

- Login, Server und Speicher für Klassenarbeiten: kommen als Rezepte.
- Gezeichnete Icons: kommen später; der Kern hat für jedes Icon einen eingebauten Ersatz.

## 5. Klassen-App zum Installieren (PWA, für Stufe 3)

Bauen: `python3 kern/pwa_bauen.py kern inhalte/klassen/<schuljahr>/<klasse>-<fach>.json [--hochzaehlen] [--modul <id>] [--stunde JJJJ-MM-TT]`
→ Ordner `site/<schuljahr>/<klasse>-<fach>/` mit `index.html`, `manifest.webmanifest`, `sw.js`, `version.json` und `icons/`. Diesen Ordner legt ihr auf
einen eigenen Webserver mit HTTPS; die App lässt sich dann auf Handy, iPad und PC installieren und läuft offline. Jede Änderung ergibt eine neue
Cache-Version, die App fragt dann „Neue Version da“. Felder des Klassen-Manifests und die Ordner eures Repos stehen oben in `kern/pwa_bauen.py`.
Pflicht: `site/impressum.html` und `site/datenschutz.html` eurer Schule (je ein `<main>`), die App zeigt sie offline. Optional: Methodenkoffer
(`inhalte/methoden.json`), Rückmeldeformular (`feedback`, siehe `kern/feedback.js`), eigene Figur fürs Icon (`figur_idle` in `kern/assets.js`);
ohne Figur bekommt das Icon einen hellen Ring auf der Designfarbe. Braucht Python mit Pillow. Skripte sind per CSP-Hash abgesichert.

## 6. Diagramme

Bauen: `python3 kern/diagramm_bauen.py bauen <diagramme.json> <ordner>` → je Diagramm SVG und PNG (UML zusätzlich `.drawio`), jeweils als Lösung
und als Lückenfassung; die Lösungen der Lücken stehen in `<id>_luecken.json`. Text, der mit `??` beginnt, wird in der Lückenfassung ein leeres Feld.
Typen: `baum`, `graph`, `aktivitaet`, `zustand`, `klasse`, `usecase`, `sequenz`, `erm`, `vierfeld`, `saeulen`. Beispiele aller Typen:
`kern/diagramm_beispiele.json`. Weitere Aufrufe: `einsetzen` (setzt `<diagramm id="x"/>` in Druck-JSON ein) und `modul` (schreibt die SVGs in ein
LernApp-Modul). Braucht Graphviz (`dot`) für UML und `rsvg-convert` für PNG.

## Änderungen
- 0.1.0 (20.12.2026): erster Stand.
- 0.1.1 (20.12.2026): keine Sammlung mehr im Kern (`collection.js` entfällt), Sammelbuch nur mit eigener Sammlung; `sammelbuchHinweis` nicht mehr in den Designs.
- 0.1.2 (20.12.2026): Kaimy ist raus: `assets.js` ist eine leere Vorlage, die Apps nennen und zeigen keine Figur, solange keine eigene eingetragen ist.
- 0.1.3 (20.12.2026): neu `pwa_bauen.py` (installierbare Klassen-App, Abschnitt 5), `diagramm_bauen.py` mit `diagramm_beispiele.json` (Abschnitt 6).
