#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""pwa_bauen.py – baut die Klassen-App (installierbare PWA) einer Klasse aus Modul-Bibliothek und Klassen-Manifest.

Aufruf (im Wurzelordner eures Repos):
    python3 kern/pwa_bauen.py kern inhalte/klassen/2026-27/11a-mathe.json [--hochzaehlen] [--modul <id> ...] [--stunde JJJJ-MM-TT] [--methode <id> ...]

    --hochzaehlen   erhöht die letzte Stelle von "version" im Manifest (vor dem Bauen; Manifest wird zurückgeschrieben)
    --modul <id>    hängt die Modul-ID an "module" an, falls sie fehlt (mehrfach möglich)
    --stunde <datum>  trägt für die --modul-IDs das Datum der Stunde in "stunden" ein, falls dort noch keins steht
                    (erste Stunde zählt; Grundlage des Ausfall-Trainings #ausfall?bis=…)
    --methode <id>  schaltet eine Methode im Methodenkoffer frei (hängt die ID an "methoden" an; mehrfach möglich)

Ordner (in eurem Repo):
    kern/                                Vorlagen aus kAImling (dieser Ordner)
    inhalte/module/<design>/*.js         Modul-Bibliothek je Design: jede Datei registriert 1–2 Module mit PM.registerModule({ id: '…', … }),
                                         "id" als erstes Feld, eigene Hilfsfunktionen in einer sofort ausgeführten Funktion; IDs nie umbenennen.
                                         Format: kern/MODULFORMAT.md, Muster: kern/beispiel_modules.js.
    inhalte/klassen/<schuljahr>/<klasse>-<fach>.json   Klassen-Manifest:
        {"app": "11a-mathe-2027", "klasse": "11a", "fach": "Mathe", "untertitel": "…", "derivat": "werkstatt",
         "version": "1.0.0", "schema": 1, "module": ["mathe.potenz1", …], "methoden": [], "importErlaubt": ["11a-mathe-*"]}
        "derivat" = Design (terminal, blaupause, atelier, werkstatt oder ein eigenes unter kern/themes/);
        "module" = Reihenfolge der Lernlandkarte; "importErlaubt" = App-IDs (oder Anfang + *), deren Fortschrittsdatei übernommen wird.
        optional "avatar": false = ohne Avatar-Baukasten (kein Menüpunkt).
        optional "stunden": {"<modul-id>": "JJJJ-MM-TT"} = Datum der (ersten) Stunde je Modul; das Ausfall-Training
        (#ausfall?bis=JJJJ-MM-TT[&module=…]) mischt Übungen der Module mit Datum bis einschließlich bis.
        optional "methoden" = freigeschaltete Methoden-IDs; eingebettet werden nur diese Karten aus inhalte/methoden.json
        ({"methoden": [{"id": …, …}]}, Format in kern/koffer.js). Methodenkoffer und Lerntagebuch baut jede Klassen-App ein.
        optional "feedback" = Rückmeldeformular, siehe kern/feedback.js.
    site/impressum.html, site/datenschutz.html   Impressum und Datenschutz eurer Schule (je ein <main>); die App zeigt sie offline.
    kern/assets.js   optional eure Figur als figur_idle (PNG-Data-URL) für das App-Icon; ohne Figur bekommt das Icon ein schlichtes Zeichen.

Ausgabe: site/<schuljahr>/<klasse>-<fach>/  (diesen Ordner auf euren Webserver mit HTTPS legen)
    index.html (LernApp aus kern/bauen.py + kern/pwa.js + Impressum/Datenschutz offline), manifest.webmanifest,
    sw.js (Cache mit Version und Inhalts-Prüfsumme: jede Änderung = Update), version.json, icons/.
Der Speicherstand liegt im Browser unter kaimling.<app>.v<schema> und bleibt bei Updates erhalten (Schema nur bei Datenumbau erhöhen).
Nur Python-Standardbibliothek + Pillow."""
import base64, hashlib, io, json, os, re, sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bauen import lernapp_html  # noqa: E402

ID_MUSTER = re.compile(r"PM\.registerModule\(\{\s*id:\s*['\"]([^'\"]+)['\"]")
PFLICHT = ("app", "klasse", "fach", "untertitel", "derivat", "version", "schema", "module")


def fehler(text):
    sys.exit("FEHLER: " + text)


def lies(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def bibliothek(repo, derivat):
    """{modul-id: (datei, quelltext)} aller Bibliotheksdateien des Derivats."""
    ordner = os.path.join(repo, "inhalte", "module", derivat)
    if not os.path.isdir(ordner):
        fehler(f"Bibliothek fehlt: inhalte/module/{derivat}/")
    ids = {}
    for name in sorted(os.listdir(ordner)):
        if not name.endswith(".js"):
            continue
        text = lies(os.path.join(ordner, name))
        gefunden = ID_MUSTER.findall(text)
        if not gefunden:
            fehler(f"inhalte/module/{derivat}/{name}: kein PM.registerModule({{ id: … }}) gefunden (id muss das erste Feld sein)")
        for i in gefunden:
            if i in ids:
                fehler(f"Modul-ID {i} doppelt: {ids[i][0]} und {name}")
            ids[i] = (name, text)
    return ids


def main_inhalt(datei):
    """<main> einer Rechtsseite aus site/ ohne Kommentare, Überschriften eine Stufe tiefer (wie testapp_bauen.py)."""
    html = lies(datei)
    inhalt = re.search(r"<main>(.*)</main>", html, re.S).group(1)
    inhalt = re.sub(r"<!--.*?-->", "", inhalt, flags=re.S)
    # .karte heißt auf der Website ein Kasten, in der App eine Sammelkarte (aspect-ratio 5/7) -> App-Kasten .merke
    inhalt = inhalt.replace('class="karte"', 'class="merke"')
    return inhalt.replace("<h2>", "<h3>").replace("</h2>", "</h3>").strip()


def figur(kern):
    """Eigene Figur (figur_idle als PNG-Data-URL) aus kern/assets.js für das App-Icon, sonst None."""
    p = os.path.join(kern, "assets.js")
    m = re.search(r'["\']?figur_idle["\']?:\s*["\']data:image/png;base64,([^"\']+)', lies(p)) if os.path.isfile(p) else None
    return Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert("RGBA") if m else None


def icon(fig, groesse, farbe, rand):
    bild = Image.new("RGBA", (groesse, groesse), farbe)
    if fig is None:
        # ohne eigene Figur: schlichtes Zeichen, ein heller Ring auf der Designfarbe
        zeichnen = ImageDraw.Draw(bild)
        r, d = groesse * (0.5 - rand) * 0.62, max(2, groesse // 14)
        mitte = groesse / 2
        zeichnen.ellipse((mitte - r, mitte - r, mitte + r, mitte + r), outline=(255, 255, 255, 235), width=d)
        return bild.convert("RGB")
    faktor = max(1, int(groesse * (1 - 2 * rand)) // fig.width)
    gross = fig.resize((fig.width * faktor, fig.height * faktor), Image.NEAREST)
    bild.alpha_composite(gross, ((groesse - gross.width) // 2, (groesse - gross.height) // 2))
    return bild.convert("RGB")


def methodenkatalog(repo):
    """{Methoden-ID: Karte} aus inhalte/methoden.json (Katalog-Reihenfolge); ohne Datei leer."""
    p = os.path.join(repo, "inhalte", "methoden.json")
    if not os.path.isfile(p):
        return {}
    return {k["id"]: k for k in json.loads(lies(p))["methoden"]}


def csp_meta(html):
    """Skripte nur mit Hash statt 'unsafe-inline': Jede eingebettete <script>-Fassung bekommt ihren
    SHA-256 in eine CSP als <meta>. Sie gilt zusätzlich zur Kopfzeile von Caddy (Browser erfüllen beide), damit läuft im Browser nur
    Skript, das genau so gebaut wurde; eingeschleuste Skripte oder Inline-Handler (onclick=…) laufen nicht. Styles bleiben, wie sie sind."""
    hashes = []
    for attr, inhalt in re.findall(r"<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>", html, re.S):
        typ = re.search(r'type="([^"]+)"', attr)
        if typ and typ.group(1) not in ("text/javascript", "module"):
            continue  # Daten (application/json) werden nicht ausgeführt
        h = "'sha256-" + base64.b64encode(hashlib.sha256(inhalt.encode("utf-8")).digest()).decode() + "'"
        if h not in hashes:
            hashes.append(h)
    meta = f'<meta http-equiv="Content-Security-Policy" content="script-src \'self\' {" ".join(hashes)}; object-src \'none\'; base-uri \'none\'">'
    if '<meta charset="utf-8">' not in html:
        fehler("csp_meta: <meta charset=\"utf-8\"> fehlt")
    return html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + meta, 1)


def hochzaehlen(v):
    teile = v.split(".")
    teile[-1] = str(int(teile[-1]) + 1)
    return ".".join(teile)


DATUM = re.compile(r"\d{4}-\d{2}-\d{2}")


def bauen(kern, manifest_pfad, zaehlen=False, neue_module=(), stunde=None, neue_methoden=()):
    kern = os.path.abspath(kern)
    repo = os.path.dirname(kern)
    manifest_pfad = os.path.abspath(manifest_pfad)
    m = json.loads(lies(manifest_pfad))
    for f in PFLICHT:
        if f not in m:
            fehler(f"Feld '{f}' fehlt im Manifest {manifest_pfad}")
    teile = os.path.relpath(manifest_pfad, os.path.join(repo, "inhalte", "klassen")).split(os.sep)
    if len(teile) != 2 or teile[0].startswith(".."):
        fehler("Manifest muss unter inhalte/klassen/<schuljahr>/<klasse>-<fach>.json liegen")
    schuljahr, name = teile[0], teile[1][:-5]
    if name != f"{m['klasse']}-{m['fach']}".lower():
        fehler(f"Dateiname {name}.json passt nicht zu klasse/fach ({m['klasse']}-{m['fach']}).lower()")

    lib = bibliothek(repo, m["derivat"])
    geaendert = False
    for i in neue_module:
        if i not in m["module"]:
            m["module"].append(i)
            geaendert = True
    if stunde:
        if not DATUM.fullmatch(stunde):
            fehler("--stunde braucht ein Datum JJJJ-MM-TT")
        if not neue_module:
            fehler("--stunde nur zusammen mit --modul")
        for i in neue_module:
            if i not in m.setdefault("stunden", {}):
                m["stunden"][i] = stunde
                geaendert = True
    katalog = methodenkatalog(repo)
    if not isinstance(m.setdefault("methoden", []), list):
        fehler("'methoden' muss eine Liste von Methoden-IDs sein")
    for i in neue_methoden:
        if i not in m["methoden"]:
            m["methoden"].append(i)
            geaendert = True
    unbekannt = [i for i in m["methoden"] if i not in katalog]
    if unbekannt:
        fehler("Methoden fehlen in inhalte/methoden.json: " + ", ".join(unbekannt))
    if zaehlen:
        m["version"] = hochzaehlen(m["version"])
        geaendert = True
    fehlend = [i for i in m["module"] if i not in lib]
    if fehlend:
        fehler("Module fehlen in inhalte/module/" + m["derivat"] + "/: " + ", ".join(fehlend))
    if len(set(m["module"])) != len(m["module"]):
        fehler("Modul-ID doppelt in 'module'")
    stunden = m.get("stunden", {})
    if not isinstance(stunden, dict):
        fehler("'stunden' muss ein Objekt {modul-id: \"JJJJ-MM-TT\"} sein")
    for i, d in stunden.items():
        if i not in m["module"]:
            fehler(f"'stunden' nennt {i}, das nicht in 'module' steht")
        if not DATUM.fullmatch(str(d)):
            fehler(f"'stunden' {i}: Datum muss JJJJ-MM-TT sein, nicht {d!r}")
    if geaendert:
        with open(manifest_pfad, "w", encoding="utf-8") as f:
            f.write(json.dumps(m, ensure_ascii=False, indent=2) + "\n")

    # Bibliotheksdateien in der Reihenfolge des ersten Moduls; Module danach nach Manifest sortieren.
    # Eine Datei kann ein zweites Modul enthalten, das nicht im Manifest steht: das wird wieder entfernt.
    dateien = []
    for i in m["module"]:
        if lib[i][0] not in [d for d, _ in dateien]:
            dateien.append(lib[i])
    modules_js = "\n".join(f"/* ===== inhalte/module/{m['derivat']}/{d} ===== */\n{t}" for d, t in dateien)
    reihenfolge = json.dumps(m["module"])
    for n in ("impressum.html", "datenschutz.html"):
        if not os.path.isfile(os.path.join(repo, "site", n)):
            fehler(f"site/{n} fehlt: Eine gehostete Klassen-App braucht Impressum und Datenschutz eurer Schule")
    rechtliches = ("<h2>Impressum</h2>" + main_inhalt(os.path.join(repo, "site", "impressum.html"))
                   + "<h2>Datenschutzerklärung</h2>" + main_inhalt(os.path.join(repo, "site", "datenschutz.html")))
    ohne_avatar = "\n  window.PM_AVATAR = undefined;" if m.get("avatar", True) is False else ""
    vor_start = f"""<script id="klasse">
(function () {{
  var R = {reihenfolge}, S = PM._intern.S;{ohne_avatar}
  S.modules = S.modules.filter(function (x) {{ return R.indexOf(x.id) >= 0; }}).sort(function (a, b) {{ return R.indexOf(a.id) - R.indexOf(b.id); }});
  PM.registerSeite({{ id: 'rechtliches', titel: 'Impressum und Datenschutz', fuss: 'Impressum und Datenschutz', inhalt: function () {{ return {json.dumps('<div class="card">' + rechtliches + '</div>', ensure_ascii=False)}; }} }});
}})();
</script>
"""
    fb = m.get("feedback")
    if fb:
        # Nur die Formular-ID je Klasse; Feld-IDs stehen einmal in kern/feedback.js.
        if not re.fullmatch(r"[A-Za-z0-9_\-]+(\.[A-Za-z0-9_\-]*)*", str(fb.get("formular", ""))):
            fehler("Feld 'feedback' braucht 'formular' = Formular-ID aus dem Forms-Link (…ResponsePage.aspx?id=<ID>), nicht den ganzen Link")
        felder = fb.get("felder", {})
        if not isinstance(felder, dict) or not all(re.fullmatch(r"F\d+", str(k)) and re.fullmatch(r"r[0-9a-f]{32}", str(v)) for k, v in felder.items()):
            fehler("feedback.felder (nur als Ausnahme) muss {\"F10\": \"r<32 Hex-Zeichen>\"} sein")
        tage = fb.get("tage", [])
        if not isinstance(tage, list) or not all(re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(t)) for t in tage):
            fehler("feedback.tage muss eine Liste von Daten JJJJ-MM-TT sein")
        cfg = {"formular": fb["formular"], "tage": sorted(set(tage)), "app": m["app"]}
        if felder:
            cfg["felder"] = felder
        cfg = json.dumps(cfg, ensure_ascii=False)
        vor_start += (f'<script id="feedback-cfg">window.PM_FEEDBACK = {cfg};</script>\n'
                      f'<script id="feedback">\n{lies(os.path.join(kern, "feedback.js"))}</script>\n')
    # Methodenkoffer und Lerntagebuch: in jeder Klassen-App; Karten nur der freigeschalteten Methoden, nach Katalog sortiert.
    frei = [k for i, k in katalog.items() if i in m["methoden"]]
    koffer_cfg = json.dumps({"app": m["app"], "klasse": m["klasse"], "untertitel": m["untertitel"], "methoden": frei}, ensure_ascii=False).replace("</", "<\\/")
    vor_start += (f'<script id="koffer-cfg">window.PM_KOFFER = {koffer_cfg};</script>\n'
                  f'<script id="koffer">\n{lies(os.path.join(kern, "koffer.js"))}</script>\n')
    themen = json.loads(lies(os.path.join(kern, "themes", m["derivat"] + ".json")))
    farbe = themen["hintergrund"][1]
    titel = themen.get("titel", "Lernen mit kAImling")
    kurz = m["klasse"]
    kopf = (f'<meta name="robots" content="noindex">\n<meta name="apple-mobile-web-app-capable" content="yes">\n'
            f'<meta name="apple-mobile-web-app-title" content="{kurz}">\n<link rel="manifest" href="manifest.webmanifest">\n'
            f'<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n<link rel="icon" href="icons/icon-192.png">\n')
    nach_start = (f'<script id="pwa-cfg">window.PM_PWA = {json.dumps({"app": m["app"], "version": m["version"]})};</script>\n'
                  f'<script id="pwa">\n{lies(os.path.join(kern, "pwa.js"))}</script>\n')
    start_extra = {"importErlaubt": m.get("importErlaubt", []), "methoden": m.get("methoden", []), "stunden": stunden}
    html = lernapp_html(kern, modules_js, m["app"], kurz, m["untertitel"], der=m["derivat"], schema=m["schema"],
                        app_version=m["version"], kopf=kopf, vor_start=vor_start, nach_start=nach_start, start_extra=start_extra)
    html = html.replace('<meta name="theme-color" content="#26243a">', f'<meta name="theme-color" content="{farbe}">')
    html = csp_meta(html)

    ziel = os.path.join(repo, "site", schuljahr, name)
    os.makedirs(os.path.join(ziel, "icons"), exist_ok=True)
    with open(os.path.join(ziel, "index.html"), "w", encoding="utf-8") as f:
        f.write(html)
    fig = figur(kern)
    icons = [("icon-192.png", 192, 0.1), ("icon-512.png", 512, 0.1), ("maskable-512.png", 512, 0.2), ("apple-touch-icon.png", 180, 0.1)]
    for n, g, r in icons:
        # nur schreiben, wenn sich das Bild ändert: andere Pillow-Fassungen erzeugen sonst neue PNG-Bytes
        # für dasselbe Bild, und jeder Bau zeigt geänderte Icons. Verglichen werden die Pixel.
        bild, pfad = icon(fig, g, farbe, r), os.path.join(ziel, "icons", n)
        if os.path.exists(pfad):
            with Image.open(pfad) as alt:
                if alt.size == bild.size and alt.convert(bild.mode).tobytes() == bild.tobytes():
                    continue
        bild.save(pfad, optimize=True)
    wm = {
        "id": "./", "name": f"{titel} – {kurz}", "short_name": kurz, "lang": "de", "start_url": "./", "scope": "./",
        "display": "standalone", "background_color": themen["hintergrund"][-1], "theme_color": farbe,
        "icons": [
            {"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png"},
            {"src": "icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ],
    }
    wm_text = json.dumps(wm, ensure_ascii=False, indent=2)
    with open(os.path.join(ziel, "manifest.webmanifest"), "w", encoding="utf-8") as f:
        f.write(wm_text)
    pruef = hashlib.sha256((html + wm_text).encode("utf-8")).hexdigest()[:10]
    cache_dateien = ["./", "./index.html", "./manifest.webmanifest"] + ["./icons/" + n for n, _, _ in icons]
    app = m["app"]
    sw = f"""// Service Worker {app} {m['version']} ({pruef}) – von kern/pwa_bauen.py bei jedem Build neu geschrieben, dadurch erkennt der Browser das Update.
'use strict';
const CACHE = 'pm-{app}-{m['version']}-{pruef}';
const DATEIEN = {json.dumps(cache_dateien)};

self.addEventListener('install', function (ev) {{
  // Am Browser-Cache vorbei laden. Kein skipWaiting: Die App fragt erst (Banner „Neue Version da“).
  ev.waitUntil(caches.open(CACHE).then(function (c) {{
    return c.addAll(DATEIEN.map(function (d) {{ return new Request(d, {{ cache: 'reload' }}); }}));
  }}));
}});

self.addEventListener('activate', function (ev) {{
  // Nur eigene alte Caches löschen; andere Apps auf derselben Domain bleiben unberührt.
  ev.waitUntil(caches.keys().then(function (namen) {{
    return Promise.all(namen.filter(function (n) {{ return n.indexOf('pm-{app}-') === 0 && n !== CACHE; }})
      .map(function (n) {{ return caches.delete(n); }}));
  }}).then(function () {{ return self.clients.claim(); }}));
}});

self.addEventListener('message', function (ev) {{
  if (ev.data === 'jetzt-wechseln') {{ self.skipWaiting(); }}
}});

self.addEventListener('fetch', function (ev) {{
  const anfrage = ev.request;
  if (anfrage.method !== 'GET' || new URL(anfrage.url).origin !== self.location.origin) {{ return; }}
  if (anfrage.mode === 'navigate') {{
    ev.respondWith(caches.match('./index.html').then(function (r) {{ return r || fetch(anfrage); }}));
    return;
  }}
  ev.respondWith(caches.match(anfrage).then(function (r) {{ return r || fetch(anfrage); }}));
}});
"""
    with open(os.path.join(ziel, "sw.js"), "w", encoding="utf-8") as f:
        f.write(sw)
    with open(os.path.join(ziel, "version.json"), "w", encoding="utf-8") as f:
        f.write(json.dumps({"app": app, "version": m["version"], "schema": m["schema"], "pruefsumme": pruef, "module": m["module"]}) + "\n")
    url = f"site/{schuljahr}/{name}/"
    print(f"OK: site/{schuljahr}/{name}/ (Version {m['version']}, {len(m['module'])} Module, {len(html) // 1024} KB)")
    return url


if __name__ == "__main__":
    a = sys.argv[1:]
    zaehlen = "--hochzaehlen" in a
    neue = [a[i + 1] for i, x in enumerate(a) if x == "--modul"]
    methoden = [a[i + 1] for i, x in enumerate(a) if x == "--methode"]
    stunde = next((a[i + 1] for i, x in enumerate(a) if x == "--stunde" and i + 1 < len(a)), None)
    mit_wert = ("--modul", "--stunde", "--methode")
    rest = [x for i, x in enumerate(a) if x not in ("--hochzaehlen",) + mit_wert and (i == 0 or a[i - 1] not in mit_wert)]
    if len(rest) != 2:
        sys.exit(__doc__)
    bauen(rest[0], rest[1], zaehlen, neue, stunde, methoden)
