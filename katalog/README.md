# kAImling-Katalog der Bildungsgänge

Stand: 2026-12-20 · erster Drop: technische Bildungsgänge an Berufskollegs in NRW

Der Katalog sagt einer KI und der Bauseite, welche Fächer und Lernfelder es in einem Bildungsgang gibt, damit
Themenvorschläge aus festen Daten kommen statt aus dem Gedächtnis eines Sprachmodells. Er ist nach Bildungsgängen
geordnet und nicht nach Schulen, weil die Bildungspläne in NRW an allen Berufskollegs gleich gelten und für die
dualen Berufe die KMK-Rahmenlehrpläne bundesweit gelten; je Schule verschieden sind nur das Angebot und die
didaktische Jahresplanung.

**Nur Struktur, kein Plantext.** Jede Datei enthält Namen, Nummern, Stunden und die Quelle, nie Abschnitte oder
Formulierungen aus den Plänen. Wer Inhalte einer Anforderungssituation oder eines Lernfelds braucht, liest den Plan
über den Quell-Link selbst. `pruefen.py` lehnt zu lange Titel und Hinweise ab, damit kein Plantext hineinrutscht.

## Dateien

| Datei | Inhalt |
|---|---|
| `index.json` | Liste aller Bildungsgänge mit Datei, Anlage und Stand (wird von `pruefen.py --index` erzeugt) |
| `<id>.json` | ein Bildungsgang, z. B. `fachinformatiker.json`, `it-assistenz-c1.json` |
| `pruefen.py` | prüft Format, Titellängen, Fach- und Fachrichtungsbezüge und ob `index.json` passt |

Enthalten sind: Informationstechnische Assistent:in mit Fachhochschulreife (Anlage C 1) und mit Abitur (Anlage D 3a);
Fachinformatiker:in; Metallbauer:in, Konstruktionsmechaniker:in, Kraftfahrzeugmechatroniker:in,
Land- und Baumaschinenmechatroniker:in; Anlagenmechaniker:in SHK; Elektroniker:in Energie- und Gebäudetechnik;
Maurer:in; Maler:in und Lackierer:in.

## Format einer Bildungsgang-Datei

- `id`, `name`, `art`, `anlage` (APO-BK), `land`, `dauer_jahre`, `abschluesse`, `stand` (Tag der letzten Prüfung).
- `planart` sagt, wie der Plan gegliedert ist: Lernfelder (duale Berufe), Anforderungssituationen (Anlage C) oder
  Kursthemen (Anlage D). In jedem Fall stehen die Einheiten in `einheiten`.
- `faecher`: **alle** Fächer des Bildungsgangs mit `bereich` (berufsbezogen, berufsuebergreifend, differenzierung)
  und, wo bekannt, Stunden. Deutsch, Englisch, Politik, Religion und Sport gehören dazu, weil kAImling für alle
  Kolleg:innen eines Bildungsgangs gedacht ist und nicht nur für die Fachpraxis.
- `einheiten`: je Lernfeld bzw. Anforderungssituation `nr`, `titel`, `stunden` (Zeitrichtwert), `jahr`,
  `fach` (bei dualen Berufen das NRW-Bündelungsfach) und, wenn sie nur für eine Fachrichtung gilt, `fachrichtung`
  (Kürzel aus `fachrichtungen`, mehrere mit `/` getrennt). Einheiten ohne `fachrichtung` gelten für alle.
- `quellen` (Titel und https-Link), `hinweise` (kurze eigene Sätze zu Lücken und Unsicherheiten).

## So nutzen Startnachricht und Bauseite den Katalog

1. Die Kollegin nennt ihren Bildungsgang; die KI oder die Bauseite sucht ihn in `index.json` und lädt nur diese
   eine Datei, damit auch kleine Kontextfenster reichen.
2. Sie nennt ihr Fach; vorgeschlagen werden die Einheiten mit diesem `fach` (bei dualen Berufen das Bündelungsfach,
   bei Anlage C das Profilfach), gefiltert nach Jahr und Fachrichtung.
3. Für Fächer ohne erfasste Einheiten (zum Beispiel Deutsch oder Politik) fällt der Vorschlag auf freie Eingabe
   zurück; der Katalog kennt dann nur Fachname und Stunden.
4. Die gewählte Einheit landet als Reihentitel bzw. erste Zeile im Block (`KLASSE` → `Bildungsgang`, `Fach`).

## Aktualisieren (Rezept)

Pläne ändern sich, deshalb trägt jede Datei ein `stand`. Zum Aktualisieren liest der Recherche-Agent den neuen Plan
über den Quell-Link und liefert nur Nummern, Titel, Stunden und Bündelungsfächer; der Thread trägt sie ein, setzt
`stand`, führt `python3 pruefen.py --index` aus und nimmt die Datei über die Whitelist in das öffentliche Repo.
Bekannte nächste Änderungen: neue Stundentafeln der Anlage A ab 2027/28 und neue Basis-Bildungsgänge der Anlage D
(8. Änderungsverordnung zur APO-BK, Stand Dezember 2026 als Entwurf).
