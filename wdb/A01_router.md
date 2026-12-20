# A01 · Router und Progressive Disclosure

**Was es leistet:** Eine kurze Startdatei (`CLAUDE.md` oder `AGENTS.md`) ist Wegweiser, kein Regelbuch: Sie nennt die Lehrkraft, ihre Klassen und eine Tabelle aller Wissensdateien mit je einer Prüffrage („Lies sie nur, wenn du …“). Jede Sitzung liest den Router ganz und jede weitere Datei nur, wenn ihre Prüffrage für die Aufgabe ja ergibt. Große Dateien werden durchsucht statt ganz gelesen. Die erste Antwort nennt, welche Dateien gelesen wurden. Ein Skript in der CI hält den Router unter einer festen Größe (bei uns 9 KB); wer etwas hinzufügt, verschiebt dafür etwas in eine Fachdatei.

**Warum es nützt:** Unnötiger Kontext kostet Tokens und lässt Wichtiges untergehen. Mit Prüffragen bleibt jede Sitzung schlank, und die Lehrkraft sieht an der ersten Antwort, ob zu viel gelesen wurde.

**Woran du merkst, dass du es schon hast:** Deine KI liest am Anfang eine kurze Datei und holt sich den Rest gezielt; es gibt eine Größengrenze, die etwas prüft.

**Status:** läuft im Ursprungsprojekt. **In kAImling:** Vorlage `00_router_vorlage.md`.
