#!/usr/bin/env python3
"""pruefen.py – prüft den kAImling-Bildungsgangkatalog und hält index.json aktuell.

Der Katalog enthält nur Struktur (Fächer, Lernfelder bzw. Anforderungssituationen, Stunden, Quelle), nie Plantext,
weil Bildungs- und Rahmenlehrpläne fremde Texte sind. Deshalb prüft das Skript neben dem Format auch, dass kein
Textfeld länger als eine Überschrift ist.

Neben den Bildungsgängen liegen unter faecher/ die Fachpläne der allgemeinen Fächer (Deutsch, Englisch, Politik,
Religion, Sport, Mathematik, Wirtschaftslehre), je Anlage und Fachbereich eine Datei. Ein Fach in einem Bildungsgang
verweist mit "plaene" auf diese Dateien (ids ohne .json); das Skript prüft, dass jeder Verweis existiert.

Aufruf:
    python3 pruefen.py            prüft alle Bildungsgang-Dateien und ob index.json passt (Exitcode 1 bei Befund)
    python3 pruefen.py --index    schreibt index.json neu und prüft danach
Nur Python-Standardbibliothek.
"""
import json, os, re, sys

ORDNER = os.path.dirname(os.path.abspath(__file__))
PFLICHT = ["id", "name", "art", "anlage", "land", "dauer_jahre", "abschluesse", "planart", "faecher", "einheiten", "quellen", "stand"]
PFLICHT_FACH = ["id", "name", "art", "anlage", "land", "fachbereich", "plan", "planart", "einheiten", "quellen", "stand"]
FAECHER = os.path.join(ORDNER, "faecher")
BEREICHE = ("berufsbezogen", "berufsuebergreifend", "differenzierung")
MAX_TITEL = 120   # länger = vermutlich Plantext statt Überschrift
MAX_HINWEIS = 240


def dateien():
    return sorted(n for n in os.listdir(ORDNER) if n.endswith(".json") and n != "index.json")


def fachplaene():
    return sorted(n for n in os.listdir(FAECHER) if n.endswith(".json")) if os.path.isdir(FAECHER) else []


def pruefe(name, d, fehler, pflicht=PFLICHT, plan_ids=None):
    def f(msg):
        fehler.append(f"{name}: {msg}")
    for k in pflicht:
        if k not in d:
            f(f"Feld '{k}' fehlt")
    if d.get("id") + ".json" != name:
        f("id passt nicht zum Dateinamen")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(d.get("stand", ""))):
        f("stand muss JJJJ-MM-TT sein")
    faecher = {x.get("name") for x in d.get("faecher", [])}
    for x in d.get("faecher", []):
        if not str(x.get("bereich", "")).startswith(BEREICHE):
            f(f"Fach '{x.get('name')}': bereich muss mit {BEREICHE} beginnen")
        for pid in x.get("plaene", []):
            if plan_ids is not None and pid not in plan_ids:
                f(f"Fach '{x.get('name')}': Fachplan '{pid}' fehlt in faecher/")
    fr = d.get("fachrichtungen", {})
    gesehen = set()
    for e in d.get("einheiten", []):
        t = e.get("titel", "")
        if not e.get("nr") or not t:
            f(f"Einheit ohne nr oder titel: {e}")
        if len(t) > MAX_TITEL:
            f(f"Titel zu lang ({len(t)} Zeichen), nur Überschriften erlaubt: {e.get('nr')}")
        if e.get("fach") and e["fach"] not in faecher:
            f(f"Einheit {e.get('nr')}: Fach '{e['fach']}' steht nicht in faecher")
        for teil in str(e.get("fachrichtung", "")).split("/"):
            if teil and teil not in fr:
                f(f"Einheit {e.get('nr')}: Fachrichtung '{teil}' fehlt in fachrichtungen")
        schluessel = (e.get("fach"), e.get("nr"))
        if schluessel in gesehen:
            f(f"Einheit {e.get('nr')} doppelt im Fach {e.get('fach')}")
        gesehen.add(schluessel)
    for q in d.get("quellen", []):
        if not str(q.get("url", "")).startswith("https://"):
            f(f"Quelle ohne https-Link: {q.get('titel')}")
    for h in d.get("hinweise", []):
        if len(h) > MAX_HINWEIS:
            f("Hinweis zu lang (eigene kurze Sätze, kein Plantext)")


def index_aus(alle, plaene):
    return {"beschreibung": "kAImling-Katalog: Bildungsgänge an Berufskollegs (NRW), nur Struktur. Eine Datei je Bildungsgang, Fachpläne der allgemeinen Fächer unter faecher/.",
            "bildungsgaenge": [{"id": d["id"], "name": d["name"], "anlage": d["anlage"], "art": d["art"],
                                "datei": d["id"] + ".json", "stand": d["stand"]} for d in alle],
            "fachplaene": [{"id": d["id"], "name": d["name"], "anlage": d["anlage"], "fachbereich": d["fachbereich"],
                            "datei": "faecher/" + d["id"] + ".json", "stand": d["stand"]} for d in plaene]}


def laden(pfad, n, fehler):
    with open(pfad, encoding="utf-8") as fh:
        try:
            return json.load(fh)
        except json.JSONDecodeError as e:
            fehler.append(f"{n}: kein gültiges JSON ({e})")


def main():
    fehler, alle, plaene = [], [], []
    for n in fachplaene():
        d = laden(os.path.join(FAECHER, n), "faecher/" + n, fehler)
        if d is None:
            continue
        pruefe(n, d, fehler, PFLICHT_FACH); plaene.append(d)
    plan_ids = {d.get("id") for d in plaene}
    for n in dateien():
        d = laden(os.path.join(ORDNER, n), n, fehler)
        if d is None:
            continue
        pruefe(n, d, fehler, PFLICHT, plan_ids); alle.append(d)
    alle.sort(key=lambda d: (d.get("anlage", ""), d.get("name", "")))
    plaene.sort(key=lambda d: (d.get("anlage", ""), d.get("id", "")))
    soll = index_aus(alle, plaene)
    pfad = os.path.join(ORDNER, "index.json")
    if "--index" in sys.argv:
        with open(pfad, "w", encoding="utf-8") as fh:
            json.dump(soll, fh, ensure_ascii=False, indent=1); fh.write("\n")
    try:
        with open(pfad, encoding="utf-8") as fh:
            if json.load(fh) != soll:
                fehler.append("index.json passt nicht zu den Dateien (python3 pruefen.py --index)")
    except FileNotFoundError:
        fehler.append("index.json fehlt (python3 pruefen.py --index)")
    for x in fehler:
        print("FEHLER", x)
    print("OK" if not fehler else f"{len(fehler)} Befund(e)", f"– {len(alle)} Bildungsgänge, {len(plaene)} Fachpläne")
    return 1 if fehler else 0


if __name__ == "__main__":
    sys.exit(main())
