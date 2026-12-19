# kAImling

**Aus einem Samen wird deine Stunde.** kAImling hilft Lehrkräften an Berufskollegs, mit einer KI ihrer Wahl
Unterricht zu planen: von den Vorgaben des Bildungsplans über eine kleine Reihe bis zur fertigen Stunde mit
LehrerApp für den Beamer, LernApp für die Klasse und einem PDF zum Ausdrucken.

## Stand

Dieses Repo ist im Aufbau und noch nicht für den Einsatz gedacht. Eine erste Testphase im kleinen Kreis folgt.

## Grundsätze

- **Die KI nutzt nur die Lehrkraft.** Die LernApp für Schülerinnen und Schüler enthält keine KI-Funktionen.
- **Keine Schülerdaten.** Lerndaten bleiben auf dem Gerät; kAImling hostet keine Inhalte von Lehrkräften.
- **Lösungen sind nie öffentlich.** Die LehrerApp mit Lösungen bleibt lokal (`lehrer/` steht in `.gitignore`).
- **Keine fremden Inhalte.** Keine Lehrbuchtexte, Prüfungsaufgaben oder Bildungsplan-Dateien, nur eigene Inhalte
  und Verweise auf öffentliche Quellen.

## Prüfung

Jeder Stand durchläuft `werkzeuge/reste_pruefen.py` (Personendaten, Fremdinhalte, Geheimnisse, private Adressen),
auch über die ganze Git-Historie:

```
python3 werkzeuge/reste_pruefen.py --selbsttest
python3 werkzeuge/reste_pruefen.py --verlauf .
```
