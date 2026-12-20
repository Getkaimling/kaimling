#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""lehrkraft_bauen.py – baut jedes HTML für die Lehrkraft im Gerüst der LehrerApp („Rotstift“).
Einzige Quelle für Stil, Kopfzeile, Hintergrund und LehrerApp-Logik: kern/lehrkraft/geruest.html + kern/lehrkraft/lehrerapp.js.

Aufruf:
  python3 lehrkraft_bauen.py app <kern-ordner> <tag.json> <ausgabe.html>
      LehrerApp des Tages. tag.json = Objekt TAG (datum, titel, url, hinweis, bloecke, optional karten).
      Block-Feld "pdf" (optional): Schüler-PDF im Tagesordner; ohne Angabe <TT-MM>_<Klasse>_Schueler.pdf (nicht bei arbeit,
      abschalten mit "pdf": false, z. B. Projekt) – Knopf „PDF“ in der Übersicht. Feld "annahmen" (Liste {u, annahme, pruefen,
      optional geplant + geaendert}, ganze Sätze) → Karte „Annahmen – bitte prüfen“.
      Klassenarbeiten liest das Skript selbst aus lehrer/arbeiten/*/arbeit.json : Karte
      „Klassenarbeiten“ in der Übersicht ab der Übungsstunde bis zum Ferienbeginn, Knopf „Arbeit“ je Block bis zum Tag der Arbeit.
      Block-Feld "app" (optional) = URL der Klassen-App (fehlt es, nimmt das Skript die ausgelieferte Klassen-App, appStand): erscheint im Block als großer QR-Code mit Adresse darunter,
      Knopf „Vollbild (Beamer)“ und „Link kopieren“ (für Teams); der QR wird wie der Nachtrag-QR erzeugt und geprüft.
      Fehlt "qr", werden die QR-Codes je Block aus url + "#u<n>" erzeugt und mit OpenCV gegengeprüft.
      Knopf „Beamer-Fenster“: zweites Fenster mit Timer, laufender Phase, Arbeitsauftrag (sus, app), Ablaufleiste und
      Figur am Lehrerpult (Posen aus kern/assets.js; Pult, Sitzen, Laufen aus kern/lehrkraft/*.png); Phase optional "pose"
      (idle|tipp|zeigt|winkt|denkt|freut|staunt), sonst nach Phasentitel; optional "bespricht" [Phasennummern]:
      deren Lösung erscheint in dieser Phase zusätzlich (sonst automatisch: Besprechung zeigt die Arbeitsphase davor). ich, hilfen und loesung gehen nie ans Beamer-Fenster.
      Aufgaben der Lernenden: Das Skript hängt an jede Phase die Karten aus „Im Unterricht“ der Moduldatei
      (inhalte/module/<derivat>/*.js, geladen mit kern/module_laden.py) – Text, Grafik, Hilfen, Lösung, optional typische Fehler.
      Welche Karten: Phasen-Feld "karten" ("B–D", "A, C" oder Liste), sonst aus "app" („… › Im Unterricht › Karten B–D“ bzw. Gruppe).
      Welches Modul: Block-Feld "modul" (ID oder Liste), sonst das Modul des Klassen-Manifests, dessen Titel vorn in "app" steht,
      sonst das Modul mit Stunden-Datum = Tag. Nichts davon abschreiben; die LehrerApp zeigt es aufklappbar, nie am Beamer.
      Block-Feld "feedback" (optional, Rückgabestunde mit Reihen-Feedback): true → Karte „Reihen-Feedback scannen“ mit QR zur
      Feedback-Seite der Klassen-App, nur an diesem Tag offen (<App>#/seite/feedback/<datum>; ohne Feld feedback im Manifest
      direkt das Formular); eine https-Adresse statt true nimmt genau diese. Erscheint in der Phase mit „Feedback“ im Titel
      (sonst in der letzten Phase), als Knopf „Feedback-QR“ in der Übersicht und im Vollbild für den Beamer.
      Design des Beamer-Fensters = Derivat der Klasse (Block-Feld derivat, sonst aus dem Klassen-Manifest bzw. Klassenkürzel).
  python3 lehrkraft_bauen.py werkzeug <kern-ordner> <inhalt.html> <ausgabe.html> --titel "…" [--css datei.css] [--js datei.js]
      Korrekturhelfer, Übersichten, Präsentationen: Inhalt (Karten .karte, .hinweis, button, table) kommt in <main>,
      eigenes Verhalten als --js, nur ergänzende Regeln als --css (keine eigenen Farben außer den Variablen des Gerüsts).
<kern-ordner> = Ordner, in dem kern/lehrkraft/ liegt.
"""
import base64, json, os, re, sys, html as H

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qr_bauen import qr_svg  # gemeinsamer QR-Baustein (auch druck_bauen.py)
from module_laden import module_laden, karten_waehlen  # Aufgaben der Lernenden aus der Moduldatei (eine Quelle)


def lies(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


# ☰ Menü der LehrerApp – EINZIGE Quelle für Pult und Werkzeuge
#. Alle Punkte öffnen im
# selben Tab. Gruppe, dann (Schlüssel, Text, Adresse). Außer dem Pult gibt es die Punkte nur auf lehrer.schule.example (hinter
# dem QR-Login); in einer lokal geöffneten Datei blendet MENUE_JS sie aus. 
MENUE = [
    ("Unterricht", [("pult", "Pult · heute", "/"), ("material", "Material des Tages", "/tag/")]),
    ("Prüfungen", [("arbeiten", "Klassenarbeiten", "/arbeiten/"), ("abschluss", "Abschlussprüfungen", "/abschlusspruefungen/")]),
    ("Ablage", [("dokumente", "Dokumente", "/dokumente/"), ("papierkorb", "Papierkorb", "/papierkorb/")]),
]
# Pult und Material gibt es auch im Testmodus (/test/…); dort bekommen sie das Präfix.
MENUE_TEST = ("pult", "material")


def menue_html(aktiv=None, material=None):
    """Kopfknopf „☰ Menü“ mit Panel. aktiv = Schlüssel der aktuellen Seite (aria-current), material = Adresse des
    Tagesmaterials (Pult: /tag/<datum>/, sonst die Übersicht /tag/)."""
    teile = ['<div class="menue"><button id="b_menue" type="button" aria-expanded="false" aria-controls="menue-panel">☰ Menü</button>'
             '<nav id="menue-panel" class="menue-panel" aria-label="LehrerApp" hidden>']
    for gruppe, punkte in MENUE:
        srv = "" if gruppe == MENUE[0][0] else " data-server"
        teile.append(f'<p class="mg"{srv}>{H.escape(gruppe)}</p>')
        for k, text, href in punkte:
            href = material if (k == "material" and material) else href
            attr = (' aria-current="page"' if k == aktiv else "") + (" data-test" if k in MENUE_TEST else "")
            attr += "" if k == "pult" else " data-server"  # das Pult (Übersicht) geht auch in der lokal geöffneten Datei
            teile.append(f'<a class="knopf" id="m_{k}" href="{H.escape(href, quote=True)}"{attr}>{H.escape(text)}</a>')
    teile.append('<p class="mg">Ansicht</p><button id="b_voll" type="button">Vollbild</button>'
                 '<form class="abmelden" method="post" action="/login/abmelden" data-server>'
                 '<button type="submit" title="Diesen Browser von der LehrerApp abmelden">Abmelden</button></form></nav></div>')
    return "".join(teile)


# Verhalten des Menüs (auf jeder Seite gleich): öffnen/schließen (Esc, Klick daneben, nach Auswahl), Vollbild,
# Serverpunkte nur auf lehrer.schule.example, Präfix /test für Pult und Material im Testmodus.
MENUE_JS = ("<script>\n(function(){var mb=document.getElementById('b_menue'),mp=document.getElementById('menue-panel');if(!mb||!mp)return;\n"
            "  var server=location.hostname.indexOf('lehrer.')===0,test=location.pathname.indexOf('/test/')===0;\n"
            "  [].forEach.call(mp.querySelectorAll('[data-server]'),function(x){x.hidden=!server;});\n"
            "  if(test)[].forEach.call(mp.querySelectorAll('[data-test]'),function(a){a.setAttribute('href','/test'+a.getAttribute('href'));});\n"
            "  function zu(){if(mp.hidden)return;mp.hidden=true;mb.setAttribute('aria-expanded','false');}\n"
            "  mb.addEventListener('click',function(e){e.stopPropagation();mp.hidden=!mp.hidden;mb.setAttribute('aria-expanded',String(!mp.hidden));});\n"
            "  document.addEventListener('click',function(e){if(!mp.hidden&&(!mp.contains(e.target)||e.target.closest('button,a')))zu();});\n"
            "  document.addEventListener('keydown',function(e){if(e.key==='Escape')zu();});\n"
            "  var v=document.getElementById('b_voll');if(v)v.addEventListener('click',function(){try{if(document.fullscreenElement)document.exitFullscreen();"
            "else document.documentElement.requestFullscreen();}catch(e){}});\n"
            "})();\n</script>\n")


def geruest(kern):
    return lies(os.path.join(kern, "kern", "lehrkraft", "geruest.html"))


def ersetze(g, **w):
    g = g.replace("{{TITEL}}", H.escape(w["titel"])).replace("{{KOPF}}", H.escape(w["kopf"]))
    g = g.replace("<!--{{KOPFKNOEPFE}}-->", w.get("knoepfe", ""))
    g = g.replace("<!--{{INHALT}}-->", w.get("inhalt", ""))
    g = g.replace("/*{{EXTRA_CSS}}*/", w.get("css", ""))
    g = g.replace("<!--{{SKRIPT}}-->", w.get("skript", ""))
    if "{{" in g:
        sys.exit("FEHLER: Platzhalter nicht ersetzt: " + ", ".join(sorted(set(re.findall(r"\{\{[A-Z_]+\}\}", g)))))
    return g


POSEN = ("idle", "tipp", "zeigt", "winkt", "denkt", "freut", "staunt")


def pixel(kern):
    """Figur-Posen (kern/assets.js), Lehrerpult und Sitz-/Lauf-Frames (kern/lehrkraft/*.png) als Data-URLs."""
    a = lies(os.path.join(kern, "kern", "assets.js")) if os.path.isfile(os.path.join(kern, "kern", "assets.js")) else ""
    figur = {p: m.group(1) for p in POSEN if (m := re.search(r'"figur_%s":\s*"(data:image/png;base64,[^"]+)"' % p, a))}
    fehlt = [p for p in POSEN if p not in figur]
    if fehlt and figur:
        sys.exit("FEHLER: kern/assets.js ohne Figur-Pose(n): " + ", ".join(fehlt))
    def png(name):
        if not os.path.isfile(os.path.join(kern, "kern", "lehrkraft", name)):
            return ""
        with open(os.path.join(kern, "kern", "lehrkraft", name), "rb") as f:
            return "data:image/png;base64," + base64.b64encode(f.read()).decode()
    # Grafiken: Pult 128×64, Sitzen 12 Frames à 32×32, Laufen 4 Frames à 32×32
    return {"figur": figur, "pult": png("pult.png"), "sitzt": png("figur_sitzt.png"), "laeuft": png("figur_laeuft.png")}


PRAEFIX = ()  # optional: (("Kürzel-Anfang", "design"), …), z. B. (("11", "terminal"),)


def derivat(kern, klasse):
    """Derivat der Klasse: aus dem Manifest der Klassen-App (inhalte/klassen/*/<klasse>-*.json), sonst das Standard-Design."""
    import glob
    for m in sorted(glob.glob(os.path.join(kern, "inhalte", "klassen", "*", klasse.lower() + "-*.json")), reverse=True):
        d = json.loads(lies(m)).get("derivat")
        if d:
            return d
    return next((d for p, d in PRAEFIX if klasse.upper().startswith(p)), "terminal")


def thema(kern, d):
    """Klassen-Design fürs Beamer-Fenster: Palette (core.css :root) + Derivat-CSS + Low-Poly-Farben – wie die Klassen-App."""
    core = lies(os.path.join(kern, "kern", "core.css"))
    css = lies(os.path.join(kern, "kern", "themes", d + ".css"))
    hg = json.loads(lies(os.path.join(kern, "kern", "themes", d + ".json")))["hintergrund"]
    farben = lambda name: re.findall(r"#[0-9a-fA-F]{6}", (re.search(name + r":([^;]+);", css) or [None, ""])[1])
    return {"css": re.search(r":root\{.*?\}", core, re.S).group(0) + "\n" + css,
            "hg": hg, "akz": farben("--hg-akzente"), "funk": farben("--hg-funken")}


def formeln_js(kern):
    """Formel-Setzer der Klassen-App (x^{2} → Hochzahl, P_{A} → Index) unverändert aus kern/core.js."""
    core = lies(os.path.join(kern, "kern", "core.js"))
    m = re.search(r"^const FORMEL = .*?^function formelnSetzen\(root\) \{\n.*?^\}\n", core, re.S | re.M)
    if not m:
        sys.exit("FEHLER: formelnSetzen in kern/core.js nicht gefunden")
    return m.group(0)


def grafik_dunkel_css(kern):
    """Aufgabengrafiken und -tabellen der LehrerApp und des Beamer-Fensters dunkel wie in der Klassen-App (Designregeln gelten für alle
    Produkte). Palette und Funktionsgraphen-Stil kommen aus kern/core.css."""
    core = lies(os.path.join(kern, "kern", "core.css"))
    palette = "".join(re.findall(r"--p-[\w-]+:[^;]+;", re.search(r":root\{(.*?)\}", core, re.S).group(1)))
    plot = "\n".join(re.findall(r"^\.plot[ {].*$", core, re.M))
    dunkel = re.search(r"@media screen\{body:not\(\.hell\):not\(\.grafik-hell\) \.plot\{.*?\}\}", core, re.S)
    if not plot or not dunkel:
        sys.exit("FEHLER: Plot-Stil in kern/core.css nicht gefunden")
    w = ":is(.ugrafik,#auf-grafik)"
    return (":root{" + palette + "}\n" + plot + "\n" + dunkel.group(0).replace("body:not(.hell):not(.grafik-hell) ", "") + "\n"
            # Skizzen und Diagramme (SVG ohne .plot) wie in der Klassen-App invertiert: weißes Papier → dunkel, dunkle Schrift → hell
            ".ugrafik,#auf-grafik{background:var(--p-nacht2);color:var(--p-nebel);border:1px solid rgba(255,255,255,.16)}\n"
            f"@media screen{{{w} svg:not(.plot){{filter:invert(.88) hue-rotate(180deg)}}}}\n"
            f"{w} table{{background:transparent;color:var(--p-nebel)}}{w} :is(th,td){{border-color:rgba(255,255,255,.18)}}{w} th{{color:var(--p-weiss)}}\n"
            "@media print{.ugrafik,#auf-grafik{background:#fff;color:#222}}")


def lowpoly(kern):
    """Low-Poly-Hintergrund aus dem Gerüst als Funktion lowpoly(TH) mit den Farben eines Derivats (eine Quelle)."""
    g = geruest(kern)
    rumpf = re.search(r"<script>\n/\* Low-Poly.*?\n\(function\(\)\{\n(.*?)\n\}\)\(\);\n</script>", g, re.S).group(1)
    rumpf, n = re.subn(r"^var STOPS=\[[^\]]*\],AKZ=\[[^\]]*\],FUNK=\[[^\]]*\];", "var STOPS=TH.hg,AKZ=TH.akz,FUNK=TH.funk;", rumpf)
    if n != 1:
        sys.exit("FEHLER: Low-Poly-Hintergrund im Gerüst nicht gefunden")
    return "function lowpoly(TH){\n" + rumpf + "\n}"


def klassen_app(kern, klasse, fach):
    """Adresse der ausgelieferten Klassen-App (site/<schuljahr>/<klasse>-<fach>/), sonst None – wie pwa_bauen.py sie meldet."""
    import glob
    name = f"{klasse}-{fach}".lower()
    for m in sorted(glob.glob(os.path.join(kern, "inhalte", "klassen", "*", name + ".json")), reverse=True):
        sj = os.path.basename(os.path.dirname(m))
        if os.path.isfile(os.path.join(kern, "site", sj, name, "index.html")):
            return f"https://schule.example/{sj}/{name}/"
    return None


SATZ = re.compile(r"^[A-ZÄÖÜ0-9„].*[.!?“)]$", re.S)


def satz(text, wo):
    """Annahmen in ganzen Sätzen: großer Anfang, Satzzeichen am Ende, mindestens fünf Wörter."""
    t = re.sub(r"<[^>]+>", "", str(text or "")).strip()
    if len(t.split()) < 5 or not SATZ.match(t):
        sys.exit(f"FEHLER: {wo} ist kein ganzer Satz (groß anfangen, mit Punkt enden, mindestens fünf Wörter): „{t}“")
    return str(text).strip()


def annahmen_karte(tag):
    """Karte „Annahmen – bitte prüfen“ aus dem Feld annahmen (keine Satzfetzen, die voraussetzen, dass er
    die geplante Stunde kennt). Je Annahme: u (Block), annahme; bei einer Abweichung vom Plan zusätzlich geplant + geaendert;
    pruefen = was der Lehrer prüfen soll. Klasse, Fach, Zeit und Thema setzt das Skript aus dem Block davor."""
    bl = {b["u"]: b for b in tag["bloecke"]}
    zeilen = []
    for n, a in enumerate(tag["annahmen"], 1):
        wo = f"annahmen[{n}]"
        if not isinstance(a, dict):
            sys.exit(f"FEHLER: {wo} muss ein Objekt sein")
        b = bl.get(a.get("u"))
        if a.get("u") not in bl and a.get("u") != "Tag":
            sys.exit(f"FEHLER: {wo}: u muss ein Block des Tages ({', '.join(bl)}) oder „Tag“ sein")
        for feld in ("annahme", "pruefen"):
            if not a.get(feld):
                sys.exit(f"FEHLER: {wo}: Feld „{feld}“ fehlt")
        if bool(a.get("geplant")) != bool(a.get("geaendert")):
            sys.exit(f"FEHLER: {wo}: „geplant“ und „geaendert“ nur zusammen (was war geplant, was ist heute anders)")
        kopf = (f"{b['u']} · {b['klasse']} {b['fach']} · {b['start']}–{b['ende']} · {H.escape(re.sub(r'<[^>]+>', '', b['thema']))}"
                if b else "Ganzer Tag")
        h = f"<li><b>{kopf}</b><br>"
        if a.get("geplant"):
            h += f"<b>Geplant war:</b> {satz(a['geplant'], wo + '.geplant')}<br><b>Heute anders:</b> {satz(a['geaendert'], wo + '.geaendert')}<br>"
        h += f"<b>Annahme:</b> {satz(a['annahme'], wo + '.annahme')}<br><b>Bitte prüfen:</b> {satz(a['pruefen'], wo + '.pruefen')}</li>"
        zeilen.append(h)
    return {"titel": "Annahmen – bitte prüfen", "html": "<ol class=\"annahmen\">" + "".join(zeilen) + "</ol>"}


def vorbereiten(kern, tag):
    """Felder, die das Skript statt des Laufs setzt:
    - pdf: Schüler-PDF je Stunde im Tagesordner (<TT-MM>_<Klasse>_Schueler.pdf); nicht bei Arbeit oder pdf:false.
    - app: fehlt die heute gebaute Klassen-App, die ausgelieferte Klassen-App der Klasse (appStand: true), damit jeder Block den App-QR hat.
    - annahmen → Karte „Annahmen – bitte prüfen“ in ganzen Sätzen.
    - arbeiten / arbeitOrdner: Klassenarbeiten hinter dem Login (klassenarbeiten())."""
    tt = "-".join(reversed(tag["datum"].split("-")[1:]))
    tag["arbeiten"] = klassenarbeiten(kern, tag["datum"])
    tag["spiele"] = spiele(kern, tag)
    for b in tag["bloecke"]:
        offen = [m for m in tag["arbeiten"] if m["klasse"] == b["klasse"] and m["fach"] == b["fach"] and tag["datum"] <= m["arbeit"]]
        if offen:
            b["arbeitOrdner"] = offen[0]["ordner"]
        if b.get("arbeit"):
            b.pop("pdf", None)
            continue
        if b.get("pdf") is False:
            b.pop("pdf")
        elif not b.get("pdf"):
            b["pdf"] = f"{tt}_{b['klasse']}_Schueler.pdf"
        if "app" not in b:
            url = klassen_app(kern, b["klasse"], b["fach"])
            if url:
                b["app"], b["appStand"] = url, True
    if "annahmen" in tag:
        if any(str(k.get("titel", "")).startswith("Annahmen") for k in tag.get("karten", [])):
            sys.exit("FEHLER: Annahmen stehen im Feld annahmen und zusätzlich als Karte – nur das Feld annahmen nutzen")
        if tag["annahmen"]:
            tag["karten"] = [annahmen_karte(tag)] + list(tag.get("karten", []))
        del tag["annahmen"]
    elif any(str(k.get("titel", "")).startswith("Annahmen") for k in tag.get("karten", [])):
        print("WARNUNG: Annahmen als freie Karte – bitte das Feld annahmen nutzen (ganze Sätze)")


def spiele(kern, tag):
    """Spiele für die Klasse (inhalte/spiele.json: id, titel, text, url, klassen, ab, bis): Karte „Spiele“ mit großem QR und Vollbild für den Beamer,
    sichtbar an Tagen von ab bis bis, wenn ein Block der Klasse im Tag steht."""
    pfad = os.path.join(kern, "inhalte", "spiele.json")
    if not os.path.exists(pfad):
        return []
    klassen = {b["klasse"] for b in tag["bloecke"]}
    aus = []
    for sp in json.loads(lies(pfad)):
        if sp["ab"] <= tag["datum"] <= sp["bis"] and klassen & set(sp["klassen"]):
            if not sp["url"].startswith("https://"):
                sys.exit(f"FEHLER: Spiel {sp['id']}: url muss https:// sein")
            aus.append({"id": sp["id"], "titel": sp["titel"], "text": sp["text"], "url": sp["url"],
                        "klassen": sp["klassen"], "qr": qr_svg(sp["url"])})
    return aus


def klassenarbeiten(kern, datum):
    """Klassenarbeiten hinter dem Login (lehrer/arbeiten/<Klasse>_<Datum>/arbeit.json):
    sichtbar ab der Übungsstunde (ab) bis zum letzten Tag vor dem Ferienbeginn (bis) – Karte „Klassenarbeiten“ in der Übersicht
    (Arbeit, Erwartungshorizont optional, Korrekturhelfer) und Knopf „Arbeit“ in den Blöcken der Klasse bis zum Tag der Arbeit."""
    import glob
    erg = []
    for p in sorted(glob.glob(os.path.join(kern, "lehrer", "arbeiten", "*", "arbeit.json"))):
        m = json.loads(lies(p))
        if m["ab"] <= datum <= m["bis"]:
            erg.append({k: m[k] for k in ("klasse", "fach", "titel", "arbeit", "bis", "ordner", "dateien")})
    return sorted(erg, key=lambda m: (m["arbeit"], m["klasse"]))


def manifest(kern, klasse, fach):
    import glob
    for m in sorted(glob.glob(os.path.join(kern, "inhalte", "klassen", "*", f"{klasse.lower()}-{fach.lower()}.json")), reverse=True):
        return json.loads(lies(m))
    return {}


def feedback_url(kern, b, datum):
    """Reihen-Feedback: Block-Feld feedback: true → QR zur Feedback-Seite der
    Klassen-App, die nur an diesem Datum freischaltet (<App>#/seite/feedback/<JJJJ-MM-TT>). Klasse ohne Feld feedback im
    Manifest: direkt das Formular. feedback als Adresse (https://…) nimmt genau diese."""
    f = b["feedback"]
    if isinstance(f, str) and f.startswith("https://"):
        return f
    fb = manifest(kern, b["klasse"], b["fach"]).get("feedback") or {}
    if fb.get("formular") and b.get("app"):
        return b["app"].split("#")[0] + "#/seite/feedback/" + datum
    if fb.get("formular"):
        return "https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=" + fb["formular"]
    return ""


KARTEN_FELDER = ("k", "gruppe", "titel", "pflicht", "partner", "rechner", "pruefbar", "grafik", "text", "hilfen", "loesung", "fehler")


def aufgaben_anhaengen(kern, tag):
    """Hängt an jede Phase mit Karten aus „Im Unterricht“ das Feld aufgaben = {modul, karten} (Text, Grafik, Hilfen, Lösung, Fehler).
    Gibt die Zahl der Phasen mit Karten zurück; Hinweise, wenn eine Phase Karten nennt, die es im Modul nicht gibt."""
    cache, n = {}, 0
    for b in tag["bloecke"]:
        bezug = [p for p in b["phasen"] if "karten" in p or "Im Unterricht" in str(p.get("app", ""))]
        if not bezug:
            continue
        if b["derivat"] not in cache:
            cache[b["derivat"]] = module_laden(kern, b["derivat"])
        mods = cache[b["derivat"]]
        ids = b.get("modul")
        ids = [ids] if isinstance(ids, str) else list(ids or [])
        for i in ids:
            if i not in mods:
                sys.exit(f"FEHLER: Block {b['u']}: Modul '{i}' gibt es in inhalte/module/{b['derivat']}/ nicht")
        mf = manifest(kern, b["klasse"], b["fach"])
        kandidaten = [mods[i] for i in (ids or mf.get("module", [])) if i in mods and mods[i]["karten"]]
        heute = [m for m in kandidaten if mf.get("stunden", {}).get(m["id"]) == tag["datum"]]
        for p in bezug:
            app_ = str(p.get("app", ""))
            vorn = app_.split("›")[0].strip().lower()
            m = (kandidaten[0] if len(kandidaten) == 1 else None) \
                or next((x for x in kandidaten if vorn and x["titel"].lower() == vorn), None) \
                or (heute[-1] if heute else None)
            karten = karten_waehlen(m, app_, p.get("karten")) if m else []
            if not karten:
                print(f"HINWEIS: Block {b['u']}, Phase '{p['t']}': keine Karten aus „Im Unterricht“ gefunden "
                      f"({'Modul unklar – Block-Feld modul setzen' if not m else 'Karten/Gruppe passt nicht zu ' + m['id']})")
                continue
            p["aufgaben"] = {"modul": m["titel"], "id": m["id"], "karten": [{f: k[f] for f in KARTEN_FELDER} for k in karten]}
            n += 1
    return n


def app(kern, tag_json, aus):
    tag = json.loads(lies(tag_json))
    for feld in ("datum", "titel", "url", "bloecke"):
        if feld not in tag:
            sys.exit(f"FEHLER: Feld '{feld}' fehlt in {tag_json}")
    for b in tag["bloecke"]:
        for feld in ("u", "start", "ende", "klasse", "fach", "raum", "thema", "phasen"):
            if feld not in b:
                sys.exit(f"FEHLER: Block {b.get('u', '?')}: Feld '{feld}' fehlt")
        if not b["phasen"]:
            sys.exit(f"FEHLER: Block {b['u']} hat keine Phasen")
        for p in b["phasen"]:
            for feld in ("t", "min", "ich", "sus", "loesung"):
                if feld not in p:
                    sys.exit(f"FEHLER: Block {b['u']}, Phase '{p.get('t', '?')}': Feld '{feld}' fehlt")
            if "pose" in p and p["pose"] not in POSEN:
                sys.exit(f"FEHLER: Block {b['u']}, Phase '{p['t']}': pose muss eine von {', '.join(POSEN)} sein")
    vorbereiten(kern, tag)
    qr = tag.get("qr") or {}
    for b in tag["bloecke"]:
        if b["u"] not in qr:
            qr[b["u"]] = qr_svg(tag["url"] + "#" + b["u"].lower())
    tag["qr"] = qr
    qr_app = tag.get("qrApp") or {}
    for b in tag["bloecke"]:
        if "app" in b:
            if not isinstance(b["app"], str) or not b["app"].startswith(("https://", "http://")):
                sys.exit(f"FEHLER: Block {b['u']}: Feld 'app' muss eine Adresse (https://…) sein")
            if b["u"] not in qr_app:
                qr_app[b["u"]] = qr_svg(b["app"])  # gleicher Baustein wie Nachtrag-QR und Schüler-PDF
    tag["qrApp"] = qr_app
    qr_fb = tag.get("qrFeedback") or {}
    for b in tag["bloecke"]:
        if b.get("feedback"):
            url = feedback_url(kern, b, tag["datum"])
            if not url:
                sys.exit(f"FEHLER: Block {b['u']}: feedback gesetzt, aber weder Klassen-App mit Feld feedback im Manifest noch Formular-Adresse")
            b["feedbackUrl"] = url
            if b["u"] not in qr_fb:
                qr_fb[b["u"]] = qr_svg(url)
    tag["qrFeedback"] = qr_fb
    themen = {}
    for b in tag["bloecke"]:
        b["derivat"] = b.get("derivat") or derivat(kern, b["klasse"])
        themen.setdefault(b["derivat"], thema(kern, b["derivat"]))
    mit_karten = aufgaben_anhaengen(kern, tag)
    logik = lies(os.path.join(kern, "kern", "lehrkraft", "lehrerapp.js"))
    t = json.dumps(tag, ensure_ascii=False, indent=1).replace("</", "<\\/")
    pixel_ = pixel(kern)
    pixel_["themen"], pixel_["lowpoly"] = themen, lowpoly(kern)
    pix = json.dumps(pixel_, ensure_ascii=False).replace("</", "<\\/")
    skript = ('<style id="grafik-dunkel">' + grafik_dunkel_css(kern) + "</style>\n"
              '<script id="formeln-js">\n' + formeln_js(kern) + "</script>\n"
              "<script>\nconst TAG = " + t + ";\nconst PIXEL = " + pix + ";\n" + logik + "\n</script>")
    # Kopfzeile einzeilig: Hauptknopf Beamer-Fenster + „☰ Menü“ aus der
    # gemeinsamen Quelle menue_html(); Material = Ordner des Tages.
    knoepfe = ('<button id="b_beamer" type="button" title="Zweites Fenster für den Beamer: Timer, Phase, Auftrag – Lösungen nur, wenn du sie aufdeckst">'
               '<span class="bb-sym" aria-hidden="true">▣</span><span class="bb-txt">Beamer-Fenster</span></button>'
               + menue_html(aktiv="pult", material=f"/tag/{tag['datum']}/"))
    skript = MENUE_JS + skript
    datum = ".".join(reversed(tag["datum"].split("-")))
    # Testmodus : beginnt TAG.titel mit „TEST“, beginnen auch <title> und Kopf mit „TEST –“
    test = "TEST – " if tag["titel"].lstrip().upper().startswith("TEST") else ""
    # Plakette „LEHRKRAFT“ entfällt in der Pultansicht (die Seite heißt LehrerApp); Werkzeugseiten behalten sie
    out = ersetze(geruest(kern).replace('<span class="plakette">LEHRKRAFT</span>', ''), titel=f"{test}LehrerApp – {datum}", kopf=f"{test}LehrerApp", knoepfe=knoepfe, skript=skript)
    with open(aus, "w", encoding="utf-8") as f:
        f.write(out)
    print(f"OK: {aus} ({len(out) // 1024} KB, {len(tag['bloecke'])} Blöcke, QR erzeugt: {sum(1 for b in tag['bloecke'] if b['u'] in qr)}, App-QR: {len(qr_app)}, Phasen mit Aufgabenkarte: {mit_karten})")


def werkzeug(kern, inhalt, aus, argv):
    def opt(name):
        return argv[argv.index(name) + 1] if name in argv else None
    titel = opt("--titel") or sys.exit("FEHLER: --titel fehlt")
    css = lies(opt("--css")) if opt("--css") else ""
    if re.search(r"#[0-9a-fA-F]{3,6}\b", css):
        print("WARNUNG: --css enthält feste Farben – bitte nur var(--rot1|rot2|rot3|sand|creme|soft|line|kontur|ink|muted) nutzen")
    skript = "<script>\n" + lies(opt("--js")) + "\n</script>" if opt("--js") else ""
    out = ersetze(geruest(kern), titel=titel, kopf=titel, knoepfe=menue_html(), inhalt=lies(inhalt), css=css, skript=MENUE_JS + skript)
    with open(aus, "w", encoding="utf-8") as f:
        f.write(out)
    print(f"OK: {aus} ({len(out) // 1024} KB)")


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) >= 4 and a[0] == "app":
        app(a[1], a[2], a[3])
    elif len(a) >= 4 and a[0] == "werkzeug":
        werkzeug(a[1], a[2], a[3], a)
    else:
        print(__doc__)
        sys.exit(1)
