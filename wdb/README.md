# WDB-Blaupause: alles, was das Ursprungsprojekt macht und vorhat

kAImling stammt aus einem Projekt, in dem eine Lehrkraft seit Monaten mit KI-Agenten Unterricht plant, baut und verbessert. Dieser Ordner
beschreibt dessen Wissensdatenbank (WDB) als Blaupause, anonymisiert und ohne Inhalte: jeden Baustein mit dem, was er leistet, warum er
nützt, woran du erkennst, dass du ihn schon hast, und wo er in kAImling liegt. Dazu gehört die Meta-Konfiguration für die Arbeit mit KI
(Ast A), die man an fertigen Apps nicht sieht und die den größten Unterschied macht.

**Wofür:** für den Abgleich mit einer eigenen Lösung (`anleitung/abgleich.md`) und als Bauplan für die eigene WDB in Stufe 3
(`anleitung/stufe3.md`). Eine KI mit kleinem Kontextfenster liest erst diese Übersicht, dann nur die Dateien, die sie braucht.

**Status:** „läuft im Ursprungsprojekt“ heißt, der Baustein ist im Alltag erprobt; „In kAImling“ sagt, ob es eine Vorlage, ein Skript
oder nur diese Beschreibung gibt. Was noch Idee ist, steht in `F_ideen.md`.

Start für die eigene WDB: `00_router_vorlage.md`.

## A · Arbeiten mit KI (Meta-Konfiguration)

| Datei | Baustein | In kAImling |
|---|---|---|
| `A01_router.md` | Router und Progressive Disclosure | Vorlage `00_router_vorlage.md`. |
| `A02_eine-stelle.md` | Pflegeregeln: jede Information an einer Stelle | Beschreibung; die Regeln stehen in der Router-Vorlage. |
| `A03_postfaecher.md` | Postfächer: eine Datei je Eintrag | Beschreibung. |
| `A04_planen-bauen.md` | Planen und Bauen getrennt | Beschreibung; für Einzelpersonen reicht eine Rolle. |
| `A05_modellweiche.md` | Modellweiche | Beschreibung. |
| `A06_meta-betrachtung.md` | Meta-Betrachtung und Gegenprüfung | Beschreibung. |
| `A07_change-management.md` | Bugfix sofort, Feature zum Liefertag | Beschreibung. |
| `A08_freigabe.md` | Fragekarten und Freigabe | In den Anleitungen als Regel enthalten. |
| `A09_schueler-beirat.md` | Schüler-Beirat (Abendlauf) | Beschreibung; braucht geplante Läufe. |
| `A10_expertenbeirat.md` | Expertenbeirat für große Fragen | Beschreibung; Personas legt jede Lehrkraft selbst an. |
| `A11_lauftrennung.md` | Lauftrennung bei fremden Inhalten | Regel 6 in `AGENTS.md`. |
| `A12_verbrauch.md` | Verbrauch messen | Beschreibung. |
| `A13_skills.md` | Wiederkehrende Abläufe als Skills | Beschreibung. |
| `A14_ki-regeln.md` | Regeln für die KI | `AGENTS.md` als Vorlage. |

## B · Unterricht planen

| Datei | Baustein | In kAImling |
|---|---|---|
| `B01_planungskette.md` | Planungskette: Vorgaben, Reihe, Stunde | Startnachricht, Stand-Block, `reihen/` in Stufe 3. |
| `B02_katalog.md` | Katalog der Bildungsgänge | `katalog/`. |
| `B03_reihenplan.md` | Reihenplan mit Prüfskript | Format in `anleitung/stufe3.md` 2; Prüfskript noch nicht übernommen. |
| `B04_verlauf.md` | Soll und Ist getrennt | Im Stand-Block angelegt („was lief anders?“); Datei in Stufe 3 frei gestaltbar. |
| `B05_stundenmuster.md` | Stundenmuster | Vier Schemata in der Startnachricht. |
| `B06_aufgabenbau.md` | Aufgabenbau | Teilweise in der Startnachricht; Generatoren in `kern/`. |
| `B07_methodenkoffer.md` | Methodenkoffer und Lerntagebuch | `kern/koffer.js`; Katalog legt jede Schule selbst an. |
| `B08_arbeiten.md` | Arbeiten und Prüfungen | Druck mit Punkten in `kern/druck_bauen.py`; geschützte Ablage als Rezept. |
| `B09_kalender.md` | Kalender und Sommer-Schritt | Beschreibung. |
| `B10_ausfall.md` | Ausfall und Vertretung | In der Klassen-App (`kern/core.js`, `#ausfall`). |
| `B11_reihen-feedback.md` | Feedback der Klasse | `kern/feedback.js`. |

## C · Apps und Material

| Datei | Baustein | In kAImling |
|---|---|---|
| `C01_lehrerapp.md` | LehrerApp mit Beamer-Fenster | `baukern/` und `kern/lehrkraft_bauen.py`. |
| `C02_lernapp.md` | LernApp als eine Datei | `baukern/`, `werkzeuge/stunde_bauen.js`. |
| `C03_klassen-app.md` | Klassen-App mit Speicher | `kern/`; Bauskript für die installierbare Fassung folgt. |
| `C04_druck.md` | Druck aus derselben Quelle | `baukern/`, `kern/druck_bauen.py`. |
| `C05_designs.md` | Designs je Klasse | Drei Designs im Baukern, vier in `kern/themes/`. |
| `C06_figur.md` | Figur und Belohnung | Kaimy als Standard; Sammelbuch nur als Idee, eigene Figuren gestaltet jede Schule selbst. |
| `C07_dokumente.md` | Geschützte Ablage für Lehrkraft-Dokumente | Rezept mit Datenschutz-Checkliste (`anleitung/stufe3.md` 6). |
| `C08_nachtrag.md` | Nachtrags-Maske | Beschreibung. |
| `C09_cockpit.md` | Wochen-Cockpit | Beschreibung. |

## D · Geplante Läufe

| Datei | Baustein | In kAImling |
|---|---|---|
| `D01_morgenaufgabe.md` | Morgenaufgabe | Rezept in `anleitung/stufe3.md` 4. |
| `D02_laeufe.md` | Regeln für alle Läufe | Beschreibung. |

## E · Qualität und Sicherheit

| Datei | Baustein | In kAImling |
|---|---|---|
| `E01_loesungstrennung.md` | Lösungstrennung | Im Baukern und in `kern/` eingebaut. |
| `E02_datenschutz.md` | Datenschutz ohne Schülerdaten | Grundsatz aller Bausteine. |
| `E03_pruefskripte.md` | Prüfskripte und CI | `werkzeuge/reste_pruefen.py`, CI-Vorlage in `.github/workflows/`. |
| `E04_fremdinhalte.md` | Keine Fremdinhalte | Teil von `werkzeuge/reste_pruefen.py`. |
| `E05_weg-zum-server.md` | Weg zum Server | Rezept; die Pages-Variante in `anleitung/stufe3.md` 5. |
| `E06_stand-updates.md` | Stand, Version und Updates | `vorlage/kaimling.yaml`. |
| `E07_rueckmeldung.md` | Rückmeldung an das kAImling-Team | `AGENTS.md`, Formular auf der Landing Page. |

## F · Ideen und Geplantes

`F_ideen.md`: was im Ursprungsprojekt geplant oder als Idee notiert ist, damit du siehst, wohin es geht.
