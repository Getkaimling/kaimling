# E03 · Prüfskripte und CI

**Was es leistet:** Skripte prüfen bei jedem Push: Personendaten, Zugangsdaten, private Adressen, fremde Inhalte, Größe des Routers, Reihenpläne gegen den Kalender, ob alle Apps bauen. Was ein Skript prüfen kann, prüft ein Skript.

**Warum es nützt:** Ein Skript vergisst die Prüfung nicht, wenn es spät ist, und was einmal öffentlich in der Historie steht, bekommt man nicht zurück.

**Woran du merkst, dass du es schon hast:** Deine Veröffentlichung läuft über eine Prüfung, die abbricht.

**Status:** läuft im Ursprungsprojekt. **In kAImling:** `werkzeuge/reste_pruefen.py`, CI-Vorlage in `.github/workflows/`.
