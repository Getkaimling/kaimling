#!/usr/bin/env python3
"""bestand_erfassen.py – Abgleich (Stufe 3): Rohdaten über eine eigene Lösung sammeln, ohne Inhalte zu lesen.

    python3 werkzeuge/bestand_erfassen.py <ordner-deiner-loesung> [--tiefe 4] > bestand.md

Liest nur Ordner- und Dateinamen, Größen und Endungen, nie den Inhalt einer Datei, und schickt nichts irgendwohin.
Die Ausgabe ist eine Markdown-Liste für die eigene KI, die damit den Abgleich mit den Fähigkeiten in faehigkeiten/ macht
(anleitung/abgleich.md). Ein Skript kann ein gewachsenes System nicht bewerten; es liefert nur die Landkarte.

Datenschutz: Dateinamen können Namen von Schülerinnen und Schülern enthalten. Das Skript markiert Dateien, die wie Listen,
Noten oder Zugangsdaten aussehen, mit [PRÜFEN] und zeigt ihren Namen nicht. Lies die Ausgabe trotzdem, bevor du sie
weitergibst, und lösch, was nicht hinein gehört. Nur Python-Standardbibliothek.
"""
import os
import re
import sys
from collections import Counter

AUSLASSEN = {".git", "node_modules", "__pycache__", ".venv", "venv", ".idea", ".vscode", "dist", "build", ".cache"}
# Namen, die auf Schülerdaten, Noten oder Geheimnisse deuten: Name wird nicht ausgegeben.
HEIKEL = re.compile(r"(schueler|schüler|sus[_-]|klassenliste|namensliste|noten|zensur|bewertung|zeugnis|passw|password|"
                    r"secret|token|credential|\.env$|\.pem$|\.key$|id_rsa|\.kdbx$)", re.I)
TABELLE = re.compile(r"\.(xlsx?|csv|ods|numbers)$", re.I)
# Hinweise auf Fähigkeiten (faehigkeiten/). Nur Namen, keine Inhalte; ein Treffer ist ein Anlass zum Nachfragen, kein Beweis.
SPUREN = [
    ("Klassen-App/PWA", re.compile(r"(manifest\.(json|webmanifest)|service-?worker|^sw\.js$|pwa)", re.I)),
    ("LehrerApp/Beamer", re.compile(r"(lehrer|beamer|praesent|präsent|slides?)", re.I)),
    ("Lösungen getrennt", re.compile(r"(loesung|lösung|solution|erwartungshorizont)", re.I)),
    ("Druck/PDF", re.compile(r"(\.pdf$|druck|arbeitsblatt|worksheet|\.tex$)", re.I)),
    ("Reihen-/Jahresplanung", re.compile(r"(reihe|sequenz|jahresplan|djp|didaktische)", re.I)),
    ("Prüfskripte/CI", re.compile(r"(^\.github$|workflows|pruef|prüf|lint|test)", re.I)),
    ("Geplante Läufe", re.compile(r"(cron|schedule|morgen|taeglich|täglich)", re.I)),
    ("Server/Hosting", re.compile(r"(dockerfile|compose|nginx|caddy|deploy|\.htaccess|netlify|vercel)", re.I)),
    ("Regeln für die KI", re.compile(r"(^agents\.md$|^claude\.md$|copilot-instructions|\.cursorrules|prompt)", re.I)),
    ("Stand/Version", re.compile(r"(changelog|version|kaimling\.ya?ml|patchlog)", re.I)),
]


def erfassen(wurzel, tiefe):
    zeilen, endungen, spuren, heikel, n_dateien, groesse = [], Counter(), Counter(), 0, 0, 0
    wurzel = os.path.abspath(wurzel)
    for ordner, unter, dateien in os.walk(wurzel):
        unter[:] = sorted(d for d in unter if d not in AUSLASSEN)
        rel = os.path.relpath(ordner, wurzel)
        stufe = 0 if rel == "." else rel.count(os.sep) + 1
        name = os.path.basename(ordner) if rel != "." else "."
        for art, muster in SPUREN:
            if rel != "." and muster.search(name):
                spuren[art] += 1
        if stufe > tiefe:
            unter[:] = []
            continue
        if rel != ".":
            zeilen.append("  " * (stufe - 1) + f"- **{name}/** ({len(dateien)} Dateien)")
        for d in sorted(dateien):
            p = os.path.join(ordner, d)
            try:
                g = os.path.getsize(p)
            except OSError:
                continue
            n_dateien += 1
            groesse += g
            endungen[os.path.splitext(d)[1].lower() or "(ohne)"] += 1
            for art, muster in SPUREN:
                if muster.search(d):
                    spuren[art] += 1
            if HEIKEL.search(d) or TABELLE.search(d):
                heikel += 1
                zeilen.append("  " * stufe + f"- [PRÜFEN] Datei mit Endung {os.path.splitext(d)[1] or '(ohne)'}, Name ausgeblendet")
            elif stufe < tiefe:
                zeilen.append("  " * stufe + f"- {d} ({max(1, g // 1024)} KB)")
    return zeilen, endungen, spuren, heikel, n_dateien, groesse


def main():
    a = sys.argv[1:]
    if not a or a[0] in ("-h", "--hilfe"):
        print(__doc__)
        sys.exit(0 if a else 1)
    tiefe = 4
    if "--tiefe" in a:
        tiefe = int(a[a.index("--tiefe") + 1])
    wurzel = a[0]
    if not os.path.isdir(wurzel):
        sys.exit(f"Kein Ordner: {wurzel}")
    zeilen, endungen, spuren, heikel, n, g = erfassen(wurzel, tiefe)
    print("# Bestand für den kAImling-Abgleich\n")
    print(f"{n} Dateien, {g // 1024 // 1024} MB. Nur Namen und Größen, keine Inhalte. Vor dem Weitergeben lesen.\n")
    if heikel:
        print(f"**{heikel} Dateien sehen nach Listen, Noten oder Zugangsdaten aus** und sind mit [PRÜFEN] markiert. "
              "Die KI öffnet sie im Abgleich nicht.\n")
    print("## Spuren (Anlass zum Nachfragen, kein Beweis)\n")
    for art, _ in SPUREN:
        print(f"- {art}: {spuren[art]} Treffer")
    print("\n## Endungen\n")
    print(", ".join(f"{e} {k}" for e, k in endungen.most_common(15)))
    print(f"\n## Ordner (bis Tiefe {tiefe})\n")
    print("\n".join(zeilen))


if __name__ == "__main__":
    main()
