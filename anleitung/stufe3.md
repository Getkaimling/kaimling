# Stufe 3: Full Deluxe Suite für Agenten

Für Agenten, die in einem Ordner oder Repo arbeiten, Befehle ausführen und Git nutzen (z. B. Claude Code, Codex, Copilot-Agent).
Die Lehrkraft bekommt ein **eigenes privates Repo mit eigener Wissensdatenbank (WDB)** nach der Blaupause in `wdb/`: Router mit
Progressive Disclosure, Pflegeregeln, Postfächer, Reihen und Stunden, Bauskripte, Prüfungen, auf Wunsch Beiräte, geplante Läufe und eine
Klassen-App auf ihrer eigenen Webadresse. `wdb/README.md` zeigt alle Bausteine, auch die Meta-Konfiguration für die Arbeit mit KI. kAImling liefert Vorlagen, Skripte und Prüfungen; ihre Inhalte gehören
ihr und liegen nie im kAImling-Repo. Die Regeln aus `AGENTS.md` gelten, besonders Regel 4: Vor jedem Schritt mit Folgen fragst du.

## 0. Neu oder Abgleich?

Frag zuerst: „Hast du schon eine eigene Lösung (Skripte, Apps, eine Vorlagensammlung), oder fangen wir neu an?“
- **Eigene Lösung:** Mach zuerst den Abgleich nach `anleitung/abgleich.md`. Du änderst dabei nichts an ihrer Lösung. Danach übernehmt
  ihr nur die Bausteine, die ihr fehlen (Abschnitt 7), statt etwas zu ersetzen.
- **Neu:** weiter mit 1.

## 1. Einrichtungs-Interview (kurz, höchstens drei Fragen pro Nachricht)

Klassen und Fächer, für die sie planen will (nur Kürzel wie „11a“ oder „FI-1“, nie Namen); Bildungsgang (Hilfe: `katalog/index.json`);
wo das Repo liegen soll (GitHub, GitLab oder nur lokal); ob sie später eine Klassen-App im Netz will; welches Design (Terminal, Blaupause,
Atelier, Werkstatt); welche Bausteine sie will (Übersicht mit Nutzen: `wdb/README.md`). Empfiehl für den Anfang Router, Pflegeregeln, LehrerApp, LernApp
und Druck; Beiräte, Morgenaufgabe, Klassen-App und Server erst, wenn die ersten Stunden laufen, weil eine WDB mit dem Alltag wachsen soll.

## 2. Eigenes Repo anlegen (nach ihrem Ja)

```
mein-unterricht/                 privates Repo der Lehrkraft
  kaimling.yaml                  Stand der Einrichtung (Vorlage: vorlage/kaimling.yaml)
  AGENTS.md                      Router ihrer WDB (Vorlage: wdb/00_router_vorlage.md), auch als CLAUDE.md verlinkbar
  wdb/                           ihre Wissensdateien, je Thema eine, nach Bedarf aus der Blaupause übernommen
  postfach/                      arbeit/, entscheidungen/, beobachtungen/: eine Datei je Eintrag (wdb/A03_postfaecher.md)
  .gitignore                     Vorlage: vorlage/gitignore.txt (lehrer/ und ausgabe/ bleiben lokal)
  kaimling/                      Kopie des kAImling-Repos in fester Version; nie von Hand ändern
  reihen/<kuerzel>_<fach>.md     Reihenplan: je Stunde eine Zeile mit Datum, Thema und Ich-kann-Satz
  stunden/<datum>_<kuerzel>.txt  kAImling-Block je Stunde (Format: kaimling/anleitung/startnachricht.txt)
  lehrer/                        gebaute LehrerApps und Stundenblätter, mit Lösungen, nie veröffentlichen
  site/                          was veröffentlicht werden darf: LernApps ohne Lösungen
```

Hol kAImling als Kopie in fester Version (z. B. `git clone --depth 1 https://github.com/getkaimling/kaimling kaimling && rm -rf kaimling/.git`
oder als Git-Submodul), trag die Version aus `kaimling/kern/SCHNITTSTELLE.md` und das Datum in `kaimling.yaml` ein und committe.
Ein privates Repo ist richtig, weil Reihen und Lösungen darin stehen. Auf GitHub braucht eine Webseite aus einem privaten Repo einen bezahlten
Tarif; für die Klassen-App gibt es deshalb in 5 einen eigenen Weg.

## 3. Eine Stunde planen und bauen

1. Gespräch wie in `kaimling/anleitung/startnachricht.txt`, nur ohne Fragen, die `kaimling.yaml` und `reihen/` schon beantworten.
2. Block schreiben nach `stunden/<datum>_<kuerzel>.txt`, `KI-Stufe: 3`.
3. Bauen: `node kaimling/werkzeuge/stunde_bauen.js stunden/<datei>.txt --design <design> --aus lehrer/<datum>_<kuerzel>`
4. Die LernApp nach `site/<kuerzel>/` kopieren, wenn sie veröffentlicht werden soll; LehrerApp und Stundenblatt bleiben in `lehrer/`.
5. Prüfen: `python3 kaimling/werkzeuge/reste_pruefen.py site` darf nichts finden (Personendaten, Geheimnisse). Zusätzlich darf in `site/`
   kein Feld „Lösung“ stehen; der Baukern lässt es weg, prüf es trotzdem, wenn sie Dateien von Hand ändert.
6. Reihenplan-Zeile als „gebaut“ markieren, committen (Branch und Pull Request, wenn ihr Repo das so will), ihr sagen, was entstanden
   ist und was du getestet hast.

Wer die volle Klassen-App mit Speicher, Methodenkoffer und Fortschritt will, baut die LernApp statt mit dem Baukern mit `kaimling/kern/`
(Format `kaimling/kern/MODULFORMAT.md`, Aufrufe in `kaimling/kern/SCHNITTSTELLE.md`). Das ist mehr Arbeit, lohnt sich aber, sobald eine
Klasse über Wochen in derselben App arbeitet.

## 4. Morgenaufgabe (Rezept, nur auf Wunsch)

Wenn dein Werkzeug geplante Läufe kann (geplante Agenten-Sitzung oder eine CI mit Zeitplan und KI-Zugang), richte nach ihrem Ja einen Lauf
an Unterrichtstagen früh morgens ein. Er liest `kaimling.yaml` und `reihen/`, findet die heutigen Stunden, baut fehlende Stunden aus dem
Block oder schreibt einen Entwurf, prüft wie in 3.5 und legt das Ergebnis **als Pull Request oder Entwurf** ab, nie direkt veröffentlicht.
Er gleicht jede Aufgabe gegen den Ich-kann-Satz der Reihenzeile ab und schreibt in die Beschreibung, was er nicht sicher weiß. Die Lehrkraft
schaut drüber und gibt frei. So bleibt sie verantwortlich, und ein Fehler des Laufs landet nie ungeprüft vor der Klasse.

## 5. Klassen-App im Netz (Rezept)

Veröffentlicht wird nur `site/`: LernApps ohne Lösungen, ohne Schülerdaten, ohne Nachladen von fremden Servern.
- **Einfachster Weg:** ein zweites, öffentliches Repo nur für `site/` mit GitHub Pages, oder Netlify bzw. Cloudflare Pages mit Anbindung
  an ihr privates Repo, die nur `site/` ausliefern. Eine Übersichtsseite `site/<kuerzel>/index.html` mit Links zu den LernApps schreibst du selbst.
- **Installierbare Klassen-App** (PWA mit Offline-Speicher und Update-Hinweis): Die Bausteine liegen in `kaimling/kern/` (`pwa.js`),
  das Bauskript dafür folgt in einer späteren kAImling-Version. Bis dahin reicht der einfache Weg; sag ihr das ehrlich.
- **Datenschutz vor dem Start:** Beim Aufruf landen die IP-Adressen der Schülerinnen und Schüler beim Hoster. Bevor die Klasse den Link
  bekommt, klärt sie das mit der oder dem Datenschutzbeauftragten der Schule. Sag ihr das, bevor du etwas veröffentlichst.

## 6. Server, Login, Speicher (Rezepte mit Datenschutz-Checkliste)

Alles, was Schülerdaten berührt (Login, gespeicherte Abgaben, Klassenarbeiten auf einem Server), kommt nur mit abgehakter Checkliste:
Datenschutzbeauftragte gefragt, Verzeichnis der Verarbeitungstätigkeiten ergänzt, Auftragsverarbeitung mit dem Hoster, Löschfristen
festgelegt. Ohne diese vier Haken richtest du nichts davon ein, auch nicht auf Wunsch, und sagst ihr, warum. Server-Zugangsdaten schreibst
du nie in Dateien oder in den Chat; sie gehören in die Secrets ihres Repos.

## 7. Bausteine einzeln übernehmen (nach einem Abgleich)

Fehlt ihr ein Baustein, übernimm nur ihn: die passende Datei aus `wdb/` mit ihr lesen, Nutzen und Aufwand in zwei Sätzen nennen,
nach ihrem Ja einbauen. Bausteine, die sie selbst gelöst hat, trägst du in `kaimling.yaml` unter `module` als `eigen` ein; die fasst du bei
Updates nicht an. Hat sie etwas besser gelöst als kAImling, frag, ob du ihr eine kurze Beschreibung für das kAImling-Team schreiben sollst
(ohne Code aus ihrem Repo, ohne Schülerdaten); abschicken tut sie sie selbst über das Formular.

## 8. Die WDB wachsen lassen

Jeder Baustein aus `wdb/` ist eine Ausgestaltungsidee, kein Pflichtteil. Schlag ihr einen neuen Baustein vor, wenn ein Anlass da ist (z. B.
nach der zweiten gleichen Korrektur die Meta-Betrachtung `A06`, vor einer großen Entscheidung den Expertenbeirat `A10`, bei steigenden
Kosten die Verbrauchsmessung `A12`), mit Nutzen und Aufwand in je einem Satz, und bau ihn erst nach ihrem Ja. Neue Regeln schreibst du
mit Grund in die zuständige Wissensdatei, nie in den Router.

## 9. Updates

Neue kAImling-Versionen stehen in `kaimling/kern/SCHNITTSTELLE.md` unter „Änderungen“. Lies bei einem Update nur die Einträge seit
der Version in `kaimling.yaml`, sag ihr, was sich ändert und ob es sie betrifft, und tausch die Kopie erst nach ihrem Ja aus. Bausteine
mit `eigen` bleiben, wie sie sind.
