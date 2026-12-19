#!/usr/bin/env python3
"""reste_pruefen.py – Sperre für das öffentliche kAImling-Repo.

Bevor eine Datei in das öffentliche Repo kommt, muss sie dieses Skript ohne Befund durchlaufen, weil alles,
was dort einmal liegt, als veröffentlicht gilt (auch in der Git-Historie). Geprüft wird in vier Gruppen:

  1. Reste aus dem Ursprungsprojekt: Muster aus einer privaten Musterdatei (--muster, oder Umgebungsvariable
     KAIMLING_RESTE_MUSTER mit dem Inhalt der Datei, z. B. als Actions-Secret). Die Muster selbst stehen bewusst
     nicht in diesem Skript, weil sie sonst genau die Begriffe veröffentlichen würden, die raus sollen.
  2. Personendaten: E-Mail-Adressen (außer Beispiel-Domains), Telefonnummern, IBAN, Geburtsdaten,
     Gesundheits- und Notfallangaben, Namen oder Initialen mit Noten oder Punkten.
  3. Fremdinhalte: Dokumente (pdf, docx, pptx, …) und Verweise auf Verlage, Lehrbuchkapitel und -seiten oder
     echte Prüfungsdurchgänge, weil das auf übernommene, urheberrechtlich geschützte Inhalte hindeutet.
  4. Geheimnisse und private Adressen: Schlüssel, Tokens, Passwörter, Schlüsseldateien, IP-Adressen,
     Links in private Bereiche (KI-Chats und -Artefakte, Teams, SharePoint, Stundenplan-Dienste), ein
     eingechecktes lehrer/-Verzeichnis und Lösungsdateien unter site/.

Aufruf:
    python3 werkzeuge/reste_pruefen.py [pfad …]            prüft Dateien und Ordner (Standard: .), Exitcode 1 bei Befund
    python3 werkzeuge/reste_pruefen.py --verlauf          prüft zusätzlich jede Dateiversion, jeden Pfad und jede
                                                          Commit-Nachricht samt Autor der ganzen Git-Historie
    python3 werkzeuge/reste_pruefen.py --muster <datei>   private Musterdatei (sonst KAIMLING_RESTE_MUSTER)
    python3 werkzeuge/reste_pruefen.py --still            Fundstellen ohne Ausschnitt (für öffentliche CI-Logs;
                                                          automatisch, wenn die Umgebungsvariable CI gesetzt ist)
    python3 werkzeuge/reste_pruefen.py --selbsttest

Musterdatei: eine Zeile je Muster, „Kategorie | regulärer Ausdruck“; # leitet Kommentare ein. Muster gelten ohne
Rücksicht auf Groß-/Kleinschreibung, außer die Zeile beginnt mit „gross:“ (dann exakt).
Ausnahmen: werkzeuge/reste_ausnahmen.txt, eine Zeile je Ausnahme, „Pfad-Muster | Ausdruck | Begründung“ (der Ausdruck
darf selbst | enthalten; die Begründung steht nach dem letzten |).
Eine Ausnahme ohne Begründung zählt nicht, damit jede Ausnahme nachvollziehbar bleibt.
Nur Python-Standardbibliothek.
"""
import fnmatch
import os
import re
import subprocess
import sys
import tempfile
import zlib

AUSNAHMEN_DATEI = os.path.join("werkzeuge", "reste_ausnahmen.txt")
UEBERSPRINGEN = {".git", "node_modules", "__pycache__", ".venv", "venv"}
BILDER = (".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".svgz")
SCHRIFTEN = (".woff", ".woff2", ".ttf", ".otf")
DOKUMENTE = (".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".odt", ".odp", ".ods", ".epub", ".rtf")
SCHLUESSELDATEIEN = (".pem", ".key", ".p12", ".pfx", ".keystore", ".jks")
SCHLUESSELNAMEN = {".env", "id_rsa", "id_ed25519", "id_ecdsa", ".netrc", ".npmrc", ".pypirc", "credentials.json"}
ERLAUBTE_DOMAINS = ("example.com", "example.org", "example.net", "example.de", "beispiel.de", "beispiel.com",
                    "beispiel.org", "schule.example", "users.noreply.github.com")

PERSONENDATEN = [
    ("E-Mail-Adresse", re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")),
    ("Telefonnummer", re.compile(r"(?:\+49|0049)[\s/()-]*\d(?:[\s/()-]*\d){7,}")),
    ("Telefonnummer", re.compile(r"(?i)\b(?:tel\.?|telefon|handy|mobil(?:nummer)?|fax)\s*[:.]?\s*0\d(?:[\s/()-]*\d){5,}")),
    ("Geburtsdatum", re.compile(r"(?i)\b(?:geb\.|geboren(?:\s+am)?|geburtsdatum|geburtstag)\s*[:.]?\s*\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}")),
    ("IBAN", re.compile(r"\b[A-Z]{2}\d{2}(?:\s?\d{4}){4}\s?\d{2}\b")),
    ("Notfall-/Gesundheitsangabe", re.compile(
        r"(?i)\b(?:erziehungsberechtig[t]e[rn]?|sorgeberechtig[t]e[rn]?|notfallkonta[k]t\w*|notfallnumm[e]r\w*|"
        r"krankenkas[s]e|versichertennumm[e]r|vorerkrank[u]ng\w*|medikamenten(?:einnahme|plan)|"
        r"sonderpädagogische[rn]? förderbedarf)\b")),
    ("Name mit Note/Punkten", re.compile(
        r"(?:\b[A-ZÄÖÜ]\.\s?[A-ZÄÖÜ]\.|\b[A-ZÄÖÜ][a-zäöüß]+\s[A-ZÄÖÜ]\.(?![A-Za-zäöüß]))(?!\s*\d)"
        r"[^\n<>]{0,60}?"
        r"(?:\bNote\s*[:=]?\s*[1-6](?:[,.]\d)?[+-]?(?!\d)|\bNP\s*[:=]?\s*\d{1,2}\b|"
        r"\b\d{1,3}(?:[,.]5)?\s*(?:Punkte|Pkt\.?)(?![A-Za-zäöüß]))")),
]

_DURCHGANG = r"(?:Frühjahr|Herbst|Sommer|Winter)\s*20\d\d"
FREMDINHALTE = [
    ("Prüfungsdurchgang", re.compile(r"\bAP\s?[12]\b[^\n<]{0,25}" + _DURCHGANG, re.I)),
    ("Prüfungsdurchgang", re.compile(_DURCHGANG + r"[^\n<]{0,30}\b(?:Aufgabe|A)\s?[1-4]\b", re.I)),
    ("Prüfungsaufgaben", re.compile(r"\b(?:ZPA|AkA|PAL)\b[^\n<]{0,40}(?:Aufgabensatz|Prüfungsaufgaben?)", re.I)),
    # Verlagsnamen und Fachwörter mit Zeichenklasse geschrieben, damit dieses Skript sich nicht selbst meldet
    ("Verlag", re.compile(r"\b(?:Corn[e]lsen|Westerm[a]nn|Europa-Lehrmitt[e]l|Bildungsverlag\s+E[I]NS|Kl[e]tt\s+Verlag|"
                          r"Merk[u]r\s+Verlag|Ha[a]n\s+Verlag|Sp[r]inger\s+Vieweg|Rheinw[e]rk)\b", re.I)),
    ("Kapitel-/Seitenverweis", re.compile(r"\bLehrbuch(?:seite|kapitel)?\s*(?:S\.|Seite|Kap\.?|Kapitel)?\s*[0-9]|"
                                          r"\bBuch\s?[0-9]|\bKap\.\s?[0-9]")),
]

GEHEIMNISSE = [
    ("privater Schlüssel", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("GitHub-Token", re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})")),
    ("API-Schlüssel", re.compile(r"\b(?:sk-ant-[A-Za-z0-9_-]{20,}|sk-(?:proj-)?[A-Za-z0-9]{32,}|AIza[0-9A-Za-z_-]{35}|"
                                 r"AKIA[0-9A-Z]{16}|xox[abprs]-[A-Za-z0-9-]{10,}|glpat-[A-Za-z0-9_-]{20,})")),
    ("Zugangsdaten", re.compile(r"(?i)\b(?:passwor[dt]|passwd|secret|token|api[_-]?key|client[_-]?secret)\b\s*[:=]\s*"
                                r"[\"'][^\"'\s]{8,}[\"']")),
    ("Zugangsdaten in URL", re.compile(r"[a-z][a-z0-9+.-]*://[^/\s:@\"']+:[^/\s@\"']+@", re.I)),
    ("TOTP-Geheimnis", re.compile(r"otp[a]uth://", re.I)),
]

ADRESSEN = [
    ("IP-Adresse", re.compile(r"(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])")),
    ("privater Link", re.compile(r"(?i)\b(?:claude\.ai/(?:artifact|code|chat|project|public|share)|chatgpt\.com/(?:c|share|g)/|"
                                 r"gemini\.google\.com/(?:app|share)|g\.co/gemini|"
                                 r"teams\.microsoft\.com|[a-z0-9-]+\.sharepoint\.com|1drv\.ms|onedrive\.live\.com|"
                                 r"docs\.google\.com|drive\.google\.com|forms\.gle|webu[n]tis\.com|u[n]tis\.(?:at|de))\S*")),
]
HARMLOSE_IP = ("127.0.0.1", "0.0.0.0", "255.255.255.255")
# Dokumentationsbereiche nach RFC 5737 und private Netze sind harmlos
HARMLOSE_IP_PRAEFIX = ("192.0.2.", "198.51.100.", "203.0.113.", "10.", "192.168.")


def lies_muster(text):
    """Private Muster aus Text: Liste von (Kategorie, Regex)."""
    muster = []
    for nr, zeile in enumerate(text.splitlines(), 1):
        zeile = zeile.split(" #", 1)[0].strip() if not zeile.lstrip().startswith("#") else ""
        if not zeile:
            continue
        gross = zeile.startswith("gross:")
        if gross:
            zeile = zeile[len("gross:"):].strip()
        kat, sep, rx = zeile.partition("|")
        if not sep:
            kat, rx = "Rest", zeile
        try:
            muster.append((f"Rest ({kat.strip()}, Muster {nr})", re.compile(rx.strip(), 0 if gross else re.I)))
        except re.error as e:
            raise SystemExit(f"Musterdatei Zeile {nr}: ungültiger Ausdruck ({e})")
    return muster


def lies_ausnahmen(wurzel):
    pfad = os.path.join(wurzel, AUSNAHMEN_DATEI)
    regeln, fehler = [], []
    if not os.path.isfile(pfad):
        return regeln, fehler
    with open(pfad, encoding="utf-8") as f:
        for nr, zeile in enumerate(f, 1):
            if not zeile.strip() or zeile.lstrip().startswith("#"):
                continue
            teile = [t.strip() for t in zeile.rstrip("\n").split("|")]
            # Pfad | Ausdruck (darf selbst | enthalten) | Begründung
            teile = [teile[0], "|".join(teile[1:-1]).strip(), teile[-1]] if len(teile) >= 3 else teile
            if len(teile) < 3 or not teile[2] or not teile[1]:
                fehler.append((f"{AUSNAHMEN_DATEI}:{nr}", 0, "Ausnahme", "ohne Begründung, zählt nicht"))
                continue
            regeln.append((teile[0], re.compile(teile[1])))
    return regeln, fehler


def ip_harmlos(ip):
    if ip in HARMLOSE_IP or ip.startswith(HARMLOSE_IP_PRAEFIX):
        return True
    a, b = (int(x) for x in ip.split(".")[:2])
    return a == 172 and 16 <= b <= 31


def mail_erlaubt(adresse):
    domain = adresse.rsplit("@", 1)[1].lower()
    return any(domain == d or domain.endswith("." + d) for d in ERLAUBTE_DOMAINS) or domain.endswith(".example") \
        or domain.endswith(".invalid") or domain.endswith(".test")


def befunde_text(text, muster, mit_inhalt=True):
    """(Zeile, Kategorie, Ausschnitt) aller Befunde in text."""
    gruppen = list(muster) + list(GEHEIMNISSE) + list(ADRESSEN)
    if mit_inhalt:
        gruppen += PERSONENDATEN + FREMDINHALTE
    aus = []
    for kat, rx in gruppen:
        for m in rx.finditer(text):
            treffer = m.group(0)
            if kat == "E-Mail-Adresse" and mail_erlaubt(treffer):
                continue
            if kat == "IP-Adresse" and ip_harmlos(treffer):
                continue
            zeile = text.count("\n", 0, m.start()) + 1
            aus.append((zeile, kat, treffer))
    return aus


def metadaten(daten):
    """Lesbarer Metadaten-Text eines Bildes: PNG-Textblöcke, sonst lange druckbare Zeichenfolgen (EXIF, XMP)."""
    if daten.startswith(b"\x89PNG\r\n\x1a\n"):
        teile, i = [], 8
        while i + 8 <= len(daten):
            laenge = int.from_bytes(daten[i:i + 4], "big")
            typ, inhalt = daten[i + 4:i + 8], daten[i + 8:i + 8 + laenge]
            if typ in (b"tEXt", b"iTXt", b"eXIf"):
                teile.append(inhalt.replace(b"\x00", b"\n").decode("latin-1"))
            elif typ == b"zTXt":
                schluessel, _, rest = inhalt.partition(b"\x00")
                try:
                    teile.append(schluessel.decode("latin-1") + "\n" + zlib.decompress(rest[1:]).decode("latin-1"))
                except zlib.error:
                    teile.append(schluessel.decode("latin-1"))
            i += 12 + laenge
        return "\n".join(teile)
    return "\n".join(re.findall(r"[ -~]{12,}", daten.decode("latin-1")))


def datei_befunde(rel, daten, muster):
    """Befunde für eine Datei (Name und Inhalt als Bytes)."""
    aus = [(0, kat, t) for z, kat, t in befunde_text(rel, muster, mit_inhalt=False) if not kat.startswith("IP")]
    name = os.path.basename(rel).lower()
    endung = os.path.splitext(name)[1]
    teile = rel.replace("\\", "/").split("/")
    if endung in DOKUMENTE:
        aus.append((0, "Fremdinhalt", f"Dokumentdatei {endung} gehört nicht ins öffentliche Repo"))
        return aus
    if endung in SCHLUESSELDATEIEN or name in SCHLUESSELNAMEN or name.startswith(".env."):
        aus.append((0, "Geheimnis", "Schlüssel- oder Zugangsdatei"))
        return aus
    if teile[0] == "lehrer":
        aus.append((0, "Auslieferung", "lehrer/ enthält Lösungen und gehört nie ins Repo"))
    if teile[0] == "site" and re.search(r"l(?:oe|ö)sung", name):
        aus.append((0, "Auslieferung", "Lösungsdatei unter site/"))
    if endung in SCHRIFTEN:
        return aus
    if endung in BILDER:
        # Bilder: nur Metadaten-Text (Autor, Software, Pfade) auf Reste und Geheimnisse prüfen
        aus += [b for b in befunde_text(metadaten(daten), muster, mit_inhalt=False) if b[1] != "IP-Adresse"]
        return aus
    try:
        text = daten.decode("utf-8")
    except UnicodeDecodeError:
        aus.append((0, "Binärdatei", "unbekannte Binärdatei, nicht prüfbar"))
        return aus
    return aus + befunde_text(text, muster)


def ausgenommen(rel, treffer, ausnahmen):
    return any(fnmatch.fnmatch(rel, p) and rx.search(treffer) for p, rx in ausnahmen)


def dateien(pfade, wurzel):
    for p in pfade:
        if os.path.isfile(p):
            yield os.path.relpath(p, wurzel), p
            continue
        for ordner, dirs, namen in os.walk(p):
            dirs[:] = sorted(d for d in dirs if d not in UEBERSPRINGEN)
            for n in sorted(namen):
                voll = os.path.join(ordner, n)
                yield os.path.relpath(voll, wurzel), voll


def git(wurzel, *args, eingabe=None):
    return subprocess.run(["git", "-C", wurzel, *args], input=eingabe, capture_output=True, check=True).stdout


def verlauf(wurzel, muster):
    """Befunde in allen Dateiversionen, Pfaden, Commit-Nachrichten und Autoren der Historie."""
    aus = []
    try:
        objekte = git(wurzel, "rev-list", "--all", "--objects").decode("utf-8", "replace").splitlines()
    except subprocess.CalledProcessError:
        return [("(verlauf)", 0, "Verlauf", "kein Git-Repo oder leerer Verlauf")]
    for zeile in objekte:
        sha, _, pfad = zeile.partition(" ")
        if not pfad:
            continue
        if git(wurzel, "cat-file", "-t", sha).strip() != b"blob":
            continue
        for z, kat, t in datei_befunde(pfad, git(wurzel, "cat-file", "blob", sha), muster):
            aus.append((f"{pfad}@{sha[:7]}", z, kat, t))
    log = git(wurzel, "log", "--all", "--format=%H%x00%an <%ae>%x00%cn <%ce>%x00%B%x01").decode("utf-8", "replace")
    for eintrag in log.split("\x01"):
        if not eintrag.strip():
            continue
        sha, autor, committer, nachricht = (eintrag.strip("\n").split("\x00") + ["", "", ""])[:4]
        for z, kat, t in befunde_text(f"{autor}\n{committer}\n{nachricht}", muster):
            aus.append((f"commit {sha[:7]}", z, kat, t))
    return aus


def pruefe(pfade, wurzel, muster, mit_verlauf=False):
    ausnahmen, aus = lies_ausnahmen(wurzel)
    funde = []
    for rel, voll in dateien(pfade, wurzel):
        with open(voll, "rb") as f:
            daten = f.read()
        funde += [(rel, z, k, t) for z, k, t in datei_befunde(rel, daten, muster)]
    if mit_verlauf:
        funde += verlauf(wurzel, muster)
    for ort, z, kat, t in funde:
        if ausgenommen(ort.split("@")[0], t, ausnahmen):
            continue
        aus.append((ort, z, kat, t))
    return aus


def ausgabe(befunde, still):
    for ort, z, kat, t in befunde:
        stelle = f"{ort}:{z}" if z else ort
        zeige = not still and not kat.startswith(("Rest", "Geheimnis", "API", "GitHub", "privater Schl", "Zugangs", "TOTP"))
        print(f"{stelle}: {kat}" + (f": „{t[:80]}“" if zeige else ""))


def selbsttest():
    at = "@"
    with tempfile.TemporaryDirectory() as d:
        def schreibe(rel, inhalt):
            p = os.path.join(d, rel)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "wb") as f:
                f.write(inhalt.encode("utf-8") if isinstance(inhalt, str) else inhalt)
        schreibe("sauber.md", "Kontakt: kaimy" + at + "example.org, Server 127.0.0.1, Version 1.32.0\n")
        schreibe("rest.md", "Gebaut an der Musterschule Nirgendwo.\n")
        schreibe("mail.md", "Schreib an max.muster" + at + "gmx.de\n")
        schreibe("note.md", "M. K.: No" + "te 2,3\n")
        schreibe("buch.md", "siehe Lehr" + "buch S. 42\n")
        schreibe("geheim.js", "const token = '" + "abcd1234" * 3 + "';\n")
        schreibe("server.md", "ssh root" + at + "88.99." + "12.34\n")
        schreibe("chat.md", "https://claude" + ".ai/artifact/abc\n")
        schreibe("arbeit.pdf", b"%PDF-1.4")
        schreibe("site/loesungen.json", "{}")
        schreibe("bild.png", b"\x89PNG\r\n\x1a\n" + (19).to_bytes(4, "big") + b"tEXtAuthor\x00Musterschule" + b"\x00" * 4)
        schreibe("ok.png", b"\x89PNG\r\n\x1a\n\x00\x00\x00\x02IDAT XYZ\x00\x00\x00\x00")
        schreibe("werkzeuge/reste_ausnahmen.txt", "erlaubt.md | (?:Musterschule|XYZ) | Beispiel im Selbsttest\nohne.md | x |\n")
        schreibe("erlaubt.md", "Die Musterschule ist hier absichtlich genannt.\n")
        muster = lies_muster("# Kommentar\nSchule | Musterschule\ngross: Person | \\bXYZ\\b\n")
        befunde = pruefe([d], d, muster)
        erwartet = {"rest.md": "Rest", "mail.md": "E-Mail", "note.md": "Name mit Note", "buch.md": "Kapitel",
                    "geheim.js": "Zugangsdaten", "server.md": "IP-Adresse", "chat.md": "privater Link",
                    "arbeit.pdf": "Fremdinhalt", "site/loesungen.json": "Auslieferung", "bild.png": "Rest"}
        fehler = []
        for datei, kat in erwartet.items():
            if not any(o == datei and k.startswith(kat) for o, _, k, _ in befunde):
                fehler.append(f"{datei}: {kat} nicht erkannt")
        for datei in ("sauber.md", "ok.png", "erlaubt.md"):
            fehler += [f"{datei}: Fehlalarm {k}" for o, _, k, _ in befunde if o == datei]
        if not any(k == "Ausnahme" for _, _, k, _ in befunde):
            fehler.append("Ausnahme ohne Begründung nicht gemeldet")
        # Verlauf: Rest in gelöschter Datei und im Autor finden
        subprocess.run(["git", "init", "-q", d], check=True)
        env = dict(os.environ, GIT_AUTHOR_NAME="Musterschule", GIT_AUTHOR_EMAIL="a" + at + "example.org",
                   GIT_COMMITTER_NAME="kaimling", GIT_COMMITTER_EMAIL="a" + at + "example.org")
        subprocess.run(["git", "-C", d, "add", "rest.md"], check=True)
        subprocess.run(["git", "-C", d, "commit", "-qm", "x"], check=True, env=env)
        subprocess.run(["git", "-C", d, "rm", "-q", "rest.md"], check=True)
        subprocess.run(["git", "-C", d, "commit", "-qm", "weg"], check=True, env=env)
        vb = verlauf(d, muster)
        if not any(o.startswith("rest.md@") for o, _, _, _ in vb):
            fehler.append("Verlauf: gelöschte Datei mit Rest nicht gefunden")
        if not any(o.startswith("commit ") and k.startswith("Rest") for o, _, k, _ in vb):
            fehler.append("Verlauf: Rest im Autor nicht gefunden")
    if fehler:
        print("Selbsttest FEHLER:\n  " + "\n  ".join(fehler))
        return 1
    print("Selbsttest OK")
    return 0


def main(argv):
    if "--selbsttest" in argv:
        return selbsttest()
    still = "--still" in argv or bool(os.environ.get("CI"))
    mit_verlauf = "--verlauf" in argv
    pfade, muster_text, i = [], os.environ.get("KAIMLING_RESTE_MUSTER", ""), 0
    rest = [a for a in argv if a not in ("--still", "--verlauf")]
    while i < len(rest):
        if rest[i] == "--muster":
            with open(rest[i + 1], encoding="utf-8") as f:
                muster_text = f.read()
            i += 2
            continue
        pfade.append(rest[i])
        i += 1
    pfade = pfade or ["."]
    wurzel = os.path.abspath(pfade[0] if len(pfade) == 1 and os.path.isdir(pfade[0]) else ".")
    muster = lies_muster(muster_text)
    befunde = pruefe([os.path.abspath(p) for p in pfade], wurzel, muster, mit_verlauf)
    hinweis = f"{len(muster)} private Muster" if muster else "ohne private Muster (nur allgemeine Prüfungen)"
    if befunde:
        ausgabe(befunde, still)
        print(f"FEHLER: {len(befunde)} Befund(e), {hinweis}" + (", Verlauf geprüft" if mit_verlauf else ""))
        return 1
    print(f"OK: keine Befunde, {hinweis}" + (", Verlauf geprüft" if mit_verlauf else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
