# Stufe 2: Du baust die Dateien selbst

Für KIs, die Dateien erstellen oder Code ausführen können (z. B. eine Chat-KI mit Codeausführung oder Datei-Upload). Die Bauseite
steckt hier in dir: Du hast ihren Baukern als Code (`baukern/`), führst das Gespräch, schreibst den kAImling-Block in eine Datei, baust
daraus LehrerApp, LernApp und PDF und gibst ihr die fertigen Dateien. Die Lehrkraft muss nichts kopieren und keine Bauseite öffnen.
Weil du den Code hast, kannst du mehr individualisieren als die Bauseite (Abschnitt 4). Die Regeln aus `AGENTS.md` gelten.

## 1. Paket bereitlegen

Die Lehrkraft hat dir das Repo als ZIP angehängt (`kaimling-main.zip`) oder dir den Link gegeben. Entpacke es in deinem Arbeitsordner.
Kannst du nicht ins Netz und fehlt die ZIP, bitte sie in einem Satz, die ZIP von https://github.com/getkaimling/kaimling/archive/refs/heads/main.zip
herunterzuladen und anzuhängen. Prüf dann kurz, was du ausführen kannst:

- `node --version` klappt: Weg A (empfohlen), dasselbe Ergebnis wie die Bauseite.
- nur Python: Weg B mit den Vorlagen aus `kern/`.
- keins von beiden: Sag ihr ehrlich, dass du nichts ausführen kannst, und mach mit Stufe 1 weiter (Block ausgeben, Link zur Bauseite https://getkaimling.github.io/kaimling/bauseite.html dazu).

## 2. Gespräch führen

Führ das Gespräch genau wie in `anleitung/startnachricht.txt` (Abschnitte „SO REDEST DU MIT MIR“ bis „DIE STUNDE SCHREIBEN“): Klasse,
Reihe mit Ich-kann-Sätzen, nächste Stunde, Stundenschema, Module, Zusammenfassung mit „Passt das?“. Zusätzlich fragst du in Schritt 5
nach dem Design: Terminal (dunkel mit Grün), Blaupause (tiefes Blau), Atelier (Violett und Türkis) oder Werkstatt (Stahlgrau mit Gelb), und auf
Wunsch nach einem Farbton (Grün, Petrol, Blau, Violett, Beere, Ziegel, Senf, Schiefer oder eine eigene Farbe als #rrggbb).
Erwähn am Anfang freundlich, dass sich das kAImling-Team über eine kurze Rückmeldung nach der ersten Stunde freut.

## 3. Block schreiben und bauen

Schreib die Stunde als kAImling-Block (Format in `anleitung/startnachricht.txt`, Abschnitt „DER KAIMLING-BLOCK“) mit `KI-Stufe: 2`
in die Datei `stunde.txt`. Zeig ihr den Block nicht im Chat, außer sie will ihn sehen; sie prüft das Ergebnis in den Dateien.

**Weg A (Node):**

```
node werkzeuge/stunde_bauen.js stunde.txt --design blaupause --muster wellen --schrift lesbar --aus ausgabe
```

Wahlen wie auf der Bauseite (stehen auch in `kaimling.yaml`): `--design` (Vorlage: terminal, blaupause, atelier, werkstatt),
`--haupt #rrggbb` und `--neben #rrggbb` (eigene Farben, Helligkeit bleibt), `--muster` (lowpoly, wellen, quadrate, waben, punkte, ringe),
`--schrift` (klar, lesbar, code, buch, plakat) `--hell` (heller Grund, Karten weiß) und `--ohne-rotstift` (LehrerApp und Stundenblatt in den Farben der Klasse).

Das Skript nutzt denselben Leser und Baukern wie die Bauseite. Meldet es „Es fehlt etwas“, ergänze den Block und bau neu.
Meldet es eine WARNUNG (E-Mail, Telefonnummer, Noten), nimm das aus dem Block heraus und bau neu.

**Weg B (nur Python):** Schreib statt des Blocks die Dateien, die `kern/SCHNITTSTELLE.md` beschreibt: `tag.json` für die LehrerApp
(Muster `beispiel/tag.json`), eine Moduldatei für die LernApp (Format `kern/MODULFORMAT.md`, Muster `kern/beispiel_modules.js`) und
für das PDF eine Inhaltsdatei (Muster `kern/druck/beispiel_schueler.json`). Bau dann mit `kern/lehrkraft_bauen.py`, `kern/bauen.py` und
`kern/druck_bauen.py` (Aufrufe in `kern/SCHNITTSTELLE.md`). Ohne das Paket `qrcode` gibt es keine QR-Codes, ohne `playwright` nur
die Druckseite als HTML; beides ist kein Fehler, sag es ihr nur.

## 4. Individualisieren

Die Bauseite bietet drei Designs und acht Farben. Du kannst mehr, wenn sie es möchte, und schlägst nach der ersten Stunde zwei, drei
passende Ideen vor:
- **Ohne Code:** eigene Phasen statt der Schemata (Abschnitt `PHASEN` im Block), eigene Farbe als `#rrggbb`, Aufgaben aus dem Berufsalltag
  ihrer Klasse, Differenzierung für Schnelle als eigene Aufgaben.
- **Mit Code:** Kopier `baukern/baukern.js` nach `mein_baukern.js`, änder die Kopie (z. B. ein eigenes Design mit dem Logo ihrer Schule, das sie
  liefert, eine neue Aufgabenform wie Zuordnen oder Lückentext, ein anderer Aufbau der LehrerApp) und bau mit
  `node werkzeuge/stunde_bauen.js stunde.txt --baukern mein_baukern.js`. Das Original bleibt unverändert, damit ein Update nichts kaputt macht.
- **Was bleibt, egal was du änderst:** keine Lösung in LernApp und Arbeitsblatt, nichts lädt nach oder sendet, keine KI in den Apps,
  keine Schülerdaten. Prüf das nach jeder Änderung an der Kopie, indem du in der LernApp nach dem Text einer Lösung suchst.

Schreib ihr am Ende in zwei Sätzen auf, was du angepasst hast, und leg die geänderte Kopie mit in die Dateien, damit sie sie beim
nächsten Mal wieder anhängen kann.

## 5. Dateien übergeben

Gib ihr die Dateien zum Herunterladen und sag in je einem Satz, wofür sie sind:

| Datei | Wofür | An wen |
|---|---|---|
| `LehrerApp_<thema>.html` | Ablauf mit Uhr, Beamer-Fenster, Hilfen und Lösungen zum Aufdecken; für PC oder Laptop mit Beamer gebaut, erklärt sich beim ersten Öffnen selbst („?“ holt die Erklärung zurück) | nur für sie |
| `LernApp_<thema>.html` | Aufgaben mit Hilfen, Auswahlaufgaben mit Rückmeldung, ohne Lösungen; läuft offline und auf iPads | an die Klasse, z. B. über Teams |
| `Arbeitsblatt_<thema>.html` | zum Drucken; im Browser öffnen und „Als PDF sichern“ | an die Klasse |
| `Stundenblatt_<thema>.html` | Stundenverlauf mit Lösungen zum Drucken | nur für sie |
| `Arbeitsblatt_<thema>.docx`, `Stundenblatt_<thema>.docx` | dieselben Blätter als Word, wenn sie sie selbst weiterbearbeiten will | wie oben |
| `stand.txt` | Stand für die nächste Stunde (Klasse, Reihe, nächste Zeile) | für sie aufheben |

Sag ihr, was du getestet hast (z. B. „Das Skript lief ohne Fehler; geöffnet habe ich die Dateien nicht“). Wenn du die Dateien selbst in
einem Browser prüfen kannst, tu es und sag, was du gesehen hast.

## 6. Nächste Stunde

Für die nächste Stunde fügt sie `stand.txt` (und ggf. ihren `mein_baukern.js`) unter die Nachricht für Stufe 2. Dann fragst du nicht noch einmal nach Klasse und Reihe,
sondern nur, ob die nächste Zeile noch passt und was anders lief als geplant. Nach der ersten Stunde fragst du freundlich, wie es lief
(wie gut es geklappt hat von 1 bis 5, was am schwierigsten war, ein Satz frei), fasst es in einem Satz zum Kopieren zusammen und nennst
das Formular auf https://getkaimling.github.io/kaimling/. Sie kann das auch überspringen.
