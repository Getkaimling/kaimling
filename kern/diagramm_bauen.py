#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Diagramm-Baustein der kAImling-Vorlagen.

Baut aus einer JSON-Beschreibung Diagramme als SVG (+ PNG, + .drawio für UML),
je in zwei Fassungen: Lösung (Lehrkraft) und Lücke (Schüler:innen).
Farben nach Design (terminal/blaupause/atelier/werkstatt), "lehrkraft" (Rotstift) oder neutral.

Typen: baum · graph · aktivitaet · zustand · klasse · usecase · sequenz · erm · vierfeld · saeulen
Lücken: jeder Text, der mit "??" beginnt, ist in der Lückenfassung ein leeres
Feld (gleiche Größe, mit Kennbuchstabe a, b, c …). Die Lösungen der Lücken
stehen in <id>_luecken.json (für Aufgaben, LernApp-Felder, Erwartungshorizont).

Aufrufe:
  python3 diagramm_bauen.py bauen <diagramme.json> <ausgabeordner>
  python3 diagramm_bauen.py einsetzen <inhalt.json> <diagramme.json> <ausgabe.json>
     ersetzt in allen "html"-Feldern <diagramm id="x"/> durch das SVG inline
     (Fassung: art "schueler" -> luecke, sonst loesung; erzwingen mit
     fassung="loesung"|"luecke"; Höhe mit hoehe="70" in mm, Standard 80).
  python3 diagramm_bauen.py modul <diagramme.json> <modul.js>
     schreibt alle Diagramme als SVG-Texte in den Block // GRAFIK-ANFANG … // GRAFIK-ENDE
     eines LernApp-Moduls (const GRAFIK = {id, id_luecke}); Karten nutzen sie im Feld grafik.
Abhängigkeiten: Graphviz (dot) für UML, rsvg-convert für PNG. Sonst nur Python.
Beispiele aller Typen mit Lücken: kern/diagramm_beispiele.json (python3 kern/diagramm_bauen.py bauen kern/diagramm_beispiele.json ausgabe).
"""
import json, math, os, re, subprocess, sys, html
import unicodedata
from fractions import Fraction

NAVY = "#1d284c"
FARBEN = {  # akzent (Überschrift/Start), toenung (Füllung), luecke (Rahmen Lücke)
    "terminal": {"akzent": "#2e6a42", "toenung": "#eaf3e2", "zweit": "#1a453b"},
    "atelier": {"akzent": "#7f3b86", "toenung": "#f1e6f3", "zweit": "#0f4da3"},
    "blaupause": {"akzent": "#0f4da3", "toenung": "#eaf2fb", "zweit": "#0d2f6d"},
    "werkstatt": {"akzent": "#4e5371", "toenung": "#eceef3", "zweit": "#e57028"},
    "lehrkraft": {"akzent": "#c42c36", "toenung": "#f6ead6", "zweit": "#781f2c"},
    None: {"akzent": "#e9466e", "toenung": "#fdeaf0", "zweit": "#1d284c"},
}
KURVEN = {"terminal": ["#2e6a42", "#0f4da3", "#e57028"], "atelier": ["#7f3b86", "#0f4da3", "#e57028"],
          "werkstatt": ["#4e5371", "#e57028", "#0f4da3"], "blaupause": ["#0f4da3", "#7f3b86", "#2e6a42"], "lehrkraft": ["#c42c36", "#1d284c", "#781f2c"],
          None: ["#e9466e", "#1d284c", "#0f4da3"]}
SCHRIFT = "'Source Sans 3', 'Source Sans Pro', Arial, sans-serif"
GV_FONT = "Helvetica"


def farben(derivat):
    return FARBEN.get(derivat, FARBEN[None])


def esc(t):
    return html.escape(str(t), quote=True)


class Luecken:
    """Sammelt Lücken in Reihenfolge und vergibt Kennbuchstaben (oder Ziffern: "kennzeichen": "ziffern"; ohne Kennung: "kennzeichen": "ohne",
    z. B. wenn die Teilaufgaben schon a), b), c) heißen)."""
    ziffern = False
    ohne = False  # "kennzeichen": "ohne" – leere Felder ohne Kennbuchstaben

    def __init__(self, aktiv):
        self.aktiv, self.liste = aktiv, []

    def text(self, t):
        """-> (anzeigetext, ist_luecke, buchstabe)"""
        t = "" if t is None else str(t)
        if t.startswith("??"):
            wert = t[2:]
            if self.aktiv:
                if Luecken.ohne:
                    b = ""
                elif Luecken.ziffern:
                    b = str(len(self.liste) + 1)
                else:
                    b = "abcdefghijklmnopqrstuvwxyz"[len(self.liste) % 26]
                    if len(self.liste) >= 26:
                        b += str(len(self.liste) // 26)
                self.liste.append({"nr": b or str(len(self.liste) + 1), "loesung": wert})
                return wert, True, b
            return wert, False, None
        return t, False, None


# ---------------------------------------------------------------- Zahlen
def zahl(s):
    """'3/5', '0,6', '60%', '1-3/5' -> Fraction"""
    s = str(s).strip().replace(",", ".").replace(" ", "")
    if s.endswith("%"):
        return Fraction(s[:-1]) / 100
    if s.startswith("1-"):
        return 1 - zahl(s[2:])
    return Fraction(s)


def zeige(fr, als_bruch):
    if als_bruch:
        return str(fr.numerator) if fr.denominator == 1 else f"{fr.numerator}/{fr.denominator}"
    v = round(float(fr), 4)
    t = f"{v:.4f}".rstrip("0").rstrip(".")
    return t.replace(".", ",")


def zahl_de(v, nach=2):
    t = f"{v:.{nach}f}".rstrip("0").rstrip(".")
    return "0" if t in ("-0", "") else t.replace(".", ",").replace("-", "−")


# ---------------------------------------------------------------- SVG-Helfer
def luecken_feld(x, y, w, h, b, f):
    """leeres Feld mit Kennbuchstabe, (x,y) = Mitte"""
    return (f'<rect x="{x-w/2:.1f}" y="{y-h/2:.1f}" width="{w:.1f}" height="{h:.1f}" rx="3" '
            f'fill="#fff" stroke="{f["akzent"]}" stroke-width="1.4" stroke-dasharray="4 2.5"/>'
            f'<text x="{x-w/2+3:.1f}" y="{y-h/2+9:.1f}" font-size="8.5" font-weight="700" '
            f'fill="{f["akzent"]}">{b}</text>')


def textbreite(t, gr=13, fett=False):
    """Geschätzte Breite für Source Sans 3 und Arial (die Apps zeigen SVGs in Arial, das breiter läuft); kombinierende
    Zeichen (M̄) zählen nicht mit. werkzeuge/lesbarkeit.py misst nach und meldet, wenn Text doch über seinen Kasten läuft."""
    n = sum(1 for c in str(t) if not unicodedata.combining(c))
    return max(1, n) * gr * (0.64 if fett else 0.6) + 6


def svg_rahmen(w, h, inhalt, titel=None):
    kopf = ""
    if titel:
        kopf = f'<title>{esc(titel)}</title>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" '
            f'width="{w:.0f}" height="{h:.0f}" font-family="{esc(SCHRIFT)}" role="img">'
            f'{kopf}<rect width="100%" height="100%" fill="#fff"/>{inhalt}</svg>')


# ---------------------------------------------------------------- Baum
def baue_baum(d, derivat, luecke):
    f, L = farben(derivat), Luecken(luecke)
    wurzel = d["wurzel"]
    stufen = d.get("stufen", [])
    tiefe = 0

    def t_tiefe(k, n):
        nonlocal tiefe
        tiefe = max(tiefe, n)
        for c in k.get("kinder", []):
            t_tiefe(c, n + 1)
    t_tiefe(wurzel, 0)
    blaetter = []

    def sammle(k, pfad):
        if not k.get("kinder"):
            blaetter.append((k, pfad))
        for c in k.get("kinder", []):
            sammle(c, pfad + [c])
    sammle(wurzel, [])
    dy = d.get("zeilenabstand", 34)
    sx = d.get("spaltenbreite", 130)
    oben = 30 if stufen else 12
    pos = {}
    zaehler = [0]

    def setze(k, n):
        if not k.get("kinder"):
            y = oben + dy / 2 + zaehler[0] * dy
            zaehler[0] += 1
        else:
            ys = [setze(c, n + 1) for c in k["kinder"]]
            y = sum(ys) / len(ys)
        pos[id(k)] = (20 + n * sx, y)
        return y
    setze(wurzel, 0)
    pfadspalte = d.get("pfadwerte", True)
    als_bruch = all("/" in str(c.get("p", "")).lstrip("?") or str(c.get("p", "")).lstrip("?") in ("0", "1")
                    for _, pf in blaetter for c in pf)
    breite = 20 + tiefe * sx + 40 + (190 if pfadspalte else 0)
    hoehe = oben + len(blaetter) * dy + 10
    teile = []
    for i, s in enumerate(stufen):
        x = 20 + (i + 0.5) * sx
        teile.append(f'<text x="{x:.0f}" y="16" text-anchor="middle" font-size="12" '
                     f'font-weight="700" fill="{f["akzent"]}">{esc(s)}</text>')
    if pfadspalte:
        x0 = 20 + tiefe * sx + 40
        teile.append(f'<text x="{x0+10:.0f}" y="16" font-size="12" font-weight="700" '
                     f'fill="{f["akzent"]}">{esc(d.get("pfadkopf", "Pfad · Wahrscheinlichkeit"))}</text>')

    linien, knoten = [], []

    def zeichne(k, n):
        x, y = pos[id(k)]
        for c in k.get("kinder", []):
            cx, cy = pos[id(c)]
            x1, x2 = x + (8 if n else 4), cx - 16
            linien.append(f'<line x1="{x1:.1f}" y1="{y:.1f}" x2="{x2:.1f}" y2="{cy:.1f}" '
                          f'stroke="{NAVY}" stroke-width="1.4"/>')
            ptxt, pl, pb = L.text(c.get("p", ""))
            if ptxt:
                mx, my = (x1 + x2) / 2, (y + cy) / 2
                oben_unten = -7 if cy < y else (13 if cy > y else -6)
                if pl:
                    ly = my - 15 if cy < y else (my + 15 if cy > y else my - 13)
                    knoten.append(luecken_feld(mx - 6, ly, max(36, textbreite(ptxt, 12)), 18, pb, f))
                else:
                    knoten.append(f'<text x="{mx:.1f}" y="{my+oben_unten:.1f}" text-anchor="middle" '
                                  f'font-size="12" fill="{NAVY}" paint-order="stroke" stroke="#fff" '
                                  f'stroke-width="3">{esc(ptxt)}</text>')
            ntxt, nl, nb = L.text(c.get("name", ""))
            if nl:
                knoten.append(luecken_feld(cx, cy, max(26, textbreite(ntxt, 13)), 20, nb, f))
            else:
                knoten.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="12" fill="{f["toenung"]}" '
                              f'stroke="{f["akzent"]}" stroke-width="1.4"/>'
                              f'<text x="{cx:.1f}" y="{cy+4.5:.1f}" text-anchor="middle" font-size="12.5" '
                              f'font-weight="700" fill="{NAVY}">{esc(ntxt)}</text>')
            zeichne(c, n + 1)
    x, y = pos[id(wurzel)]
    knoten.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4" fill="{NAVY}"/>')
    zeichne(wurzel, 0)
    if pfadspalte:
        x0 = 20 + tiefe * sx + 40
        summe = Fraction(0)
        for k, pfad in blaetter:
            _, y = pos[id(k)]
            name = "".join(str(c.get("name", "")).lstrip("?") for c in pfad)
            try:
                p = Fraction(1)
                for c in pfad:
                    p *= zahl(str(c.get("p", "1")).lstrip("?"))
                summe += p
                rechnung = " · ".join(str(c.get("p", "")).lstrip("?") for c in pfad)
                wert = f"P({name}) = {rechnung} = {zeige(p, als_bruch)}"
            except Exception:
                wert = f"P({name})"
            if d.get("pfad_luecke"):
                wert = "??" + wert
            wtxt, wl, wb = L.text(wert)
            linien.append(f'<line x1="{x0-28:.0f}" y1="{y:.1f}" x2="{x0:.0f}" y2="{y:.1f}" '
                          f'stroke="{NAVY}" stroke-width="0.8" stroke-dasharray="2 3"/>')
            if wl:
                knoten.append(luecken_feld(x0 + 92, y, 176, 20, wb, f))
            else:
                knoten.append(f'<text x="{x0+6:.0f}" y="{y+4.5:.1f}" font-size="12" fill="{NAVY}">{esc(wtxt)}</text>')
        if d.get("summe_pruefen", True) and blaetter and summe != 1:
            print(f"WARNUNG Baum {d.get('id')}: Pfadsumme = {summe} (nicht 1)", file=sys.stderr)
    # Breite an längsten Pfadtext anpassen
    if pfadspalte:
        breite = max(breite, 20 + tiefe * sx + 40 + 12 + max(
            [textbreite(f"P(xx) = {' · '.join('0000' for _ in pf)} = 00/000", 12) for _, pf in blaetter] or [0]))
    return svg_rahmen(breite, hoehe, "".join(linien + knoten + teile), d.get("titel")), L.liste


# ---------------------------------------------------------------- Funktionsgraph
ERLAUBT = {k: getattr(math, k) for k in ("sin", "cos", "tan", "exp", "log", "sqrt", "pi", "e", "fabs", "log10")}
ERLAUBT.update({"ln": math.log, "abs": abs, "wurzel": math.sqrt})


def term(s):
    s = s.replace("^", "**").replace("·", "*").replace(",", ".").replace("−", "-")
    s = re.sub(r"(\d)\s*([a-zA-Z(])", r"\1*\2", s)
    s = re.sub(r"\)\s*([a-zA-Z0-9(])", r")*\1", s)
    s = re.sub(r"\bx\s*\(", "x*(", s)
    code = compile(s, "<term>", "eval")
    for n in code.co_names:
        if n != "x" and n not in ERLAUBT:
            raise ValueError(f"Unbekannter Name im Term: {n}")
    return lambda x: eval(code, {"__builtins__": {}}, dict(ERLAUBT, x=x))


def baue_graph(d, derivat, luecke):
    f, L = farben(derivat), Luecken(luecke)
    kf = KURVEN.get(derivat, KURVEN[None])
    x0, x1 = d.get("x", [-5, 5])
    y0, y1 = d.get("y", [-5, 5])
    sx, sy = d.get("schritt", [1, 1])
    einheit = d.get("einheit_px", None)
    W = d.get("breite_px", 480)
    if einheit:
        W = (x1 - x0) * einheit
        H = (y1 - y0) * einheit
    else:
        H = d.get("hoehe_px", W * (y1 - y0) / (x1 - x0) if d.get("gleich", True) else 320)
    rand = 26
    px = lambda x: rand + (x - x0) / (x1 - x0) * W
    py = lambda y: rand + (y1 - y) / (y1 - y0) * H
    t = []
    cid = "c" + str(abs(hash(json.dumps(d, sort_keys=True))) % 10**6)
    t.append(f'<defs><clipPath id="{cid}"><rect x="{rand}" y="{rand}" width="{W:.1f}" height="{H:.1f}"/></clipPath></defs>')
    # Raster
    if d.get("raster", True):
        fein = d.get("kaestchen", False)
        st = (sx / 2, sy / 2) if fein else (sx, sy)
        k = math.ceil(x0 / st[0])
        while k * st[0] <= x1 + 1e-9:
            X = px(k * st[0]); t.append(f'<line x1="{X:.1f}" y1="{rand}" x2="{X:.1f}" y2="{rand+H:.1f}" stroke="#d8dce6" stroke-width="0.7"/>'); k += 1
        k = math.ceil(y0 / st[1])
        while k * st[1] <= y1 + 1e-9:
            Y = py(k * st[1]); t.append(f'<line x1="{rand}" y1="{Y:.1f}" x2="{rand+W:.1f}" y2="{Y:.1f}" stroke="#d8dce6" stroke-width="0.7"/>'); k += 1
    # Achsen
    ax_y = py(0) if y0 <= 0 <= y1 else py(y0)
    ax_x = px(0) if x0 <= 0 <= x1 else px(x0)
    pf = lambda x, y, r: f'<polygon points="{x:.1f},{y:.1f} {x-r[0]:.1f},{y-r[1]:.1f} {x-r[2]:.1f},{y-r[3]:.1f}" fill="{NAVY}"/>'
    t.append(f'<line x1="{rand-8}" y1="{ax_y:.1f}" x2="{rand+W+10:.1f}" y2="{ax_y:.1f}" stroke="{NAVY}" stroke-width="1.4"/>')
    t.append(pf(rand + W + 14, ax_y, (9, 4, 9, -4)))
    t.append(f'<line x1="{ax_x:.1f}" y1="{rand+H+8:.1f}" x2="{ax_x:.1f}" y2="{rand-10}" stroke="{NAVY}" stroke-width="1.4"/>')
    t.append(pf(ax_x, rand - 14, (4, -9, -4, -9)))
    t.append(f'<text x="{rand+W+12:.1f}" y="{ax_y+16:.1f}" font-size="13" font-style="italic" fill="{NAVY}">{esc(d.get("xname","x"))}</text>')
    t.append(f'<text x="{ax_x+8:.1f}" y="{rand-6}" font-size="13" font-style="italic" fill="{NAVY}">{esc(d.get("yname","y"))}</text>')
    # Beschriftung
    k = math.ceil(x0 / sx)
    while k * sx <= x1 + 1e-9:
        v = k * sx
        if abs(v) > 1e-9:
            X = px(v); t.append(f'<line x1="{X:.1f}" y1="{ax_y-3:.1f}" x2="{X:.1f}" y2="{ax_y+3:.1f}" stroke="{NAVY}"/>'
                                f'<text x="{X:.1f}" y="{ax_y+14:.1f}" text-anchor="middle" font-size="10.5" fill="{NAVY}">{zahl_de(v)}</text>')
        k += 1
    k = math.ceil(y0 / sy)
    while k * sy <= y1 + 1e-9:
        v = k * sy
        if abs(v) > 1e-9:
            Y = py(v); t.append(f'<line x1="{ax_x-3:.1f}" y1="{Y:.1f}" x2="{ax_x+3:.1f}" y2="{Y:.1f}" stroke="{NAVY}"/>'
                                f'<text x="{ax_x-6:.1f}" y="{Y+3.5:.1f}" text-anchor="end" font-size="10.5" fill="{NAVY}">{zahl_de(v)}</text>')
        k += 1
    t.append(f'<text x="{ax_x-5:.1f}" y="{ax_y+13:.1f}" text-anchor="end" font-size="10.5" fill="{NAVY}">0</text>')
    funktionen = []
    for i, kv in enumerate(d.get("kurven", [])):
        fn = term(kv["f"])
        funktionen.append(fn)
        if luecke and kv.get("luecke"):
            continue
        farbe = kv.get("farbe") or kf[i % len(kf)]
        von, bis = kv.get("von", x0), kv.get("bis", x1)
        n = 600
        stuecke, akt = [], []
        for j in range(n + 1):
            x = von + (bis - von) * j / n
            try:
                y = float(fn(x))
                if not math.isfinite(y) or abs(y) > 1e6:
                    raise ValueError
                if akt and abs(y - akt[-1][1]) > (y1 - y0) * 3:
                    stuecke.append(akt); akt = []
                akt.append((x, y))
            except Exception:
                if akt:
                    stuecke.append(akt); akt = []
        if akt:
            stuecke.append(akt)
        strich = ' stroke-dasharray="6 4"' if kv.get("gestrichelt") else ""
        for s in stuecke:
            pts = " ".join(f"{px(x):.1f},{py(y):.1f}" for x, y in s)
            t.append(f'<polyline points="{pts}" fill="none" stroke="{farbe}" stroke-width="2.2" '
                     f'stroke-linejoin="round" clip-path="url(#{cid})"{strich}/>')
        if kv.get("name"):
            xl = kv.get("name_x", von + (bis - von) * 0.85)
            try:
                yl = float(fn(xl))
                if y0 <= yl <= y1:
                    t.append(f'<text x="{px(xl)+6:.1f}" y="{py(yl)-6:.1f}" font-size="13" font-weight="700" '
                             f'font-style="italic" fill="{farbe}" paint-order="stroke" stroke="#fff" stroke-width="3">{esc(kv["name"])}</text>')
            except Exception:
                pass
    for tg in d.get("tangenten", []):
        if luecke and tg.get("luecke"):
            continue
        fn = funktionen[tg.get("kurve", 0)]
        a, h = tg["x"], 1e-5
        m = (fn(a + h) - fn(a - h)) / (2 * h)
        b = fn(a) - m * a
        t.append(f'<line x1="{px(x0):.1f}" y1="{py(m*x0+b):.1f}" x2="{px(x1):.1f}" y2="{py(m*x1+b):.1f}" '
                 f'stroke="{f["zweit"]}" stroke-width="1.5" stroke-dasharray="5 3" clip-path="url(#{cid})"/>')
    for p in d.get("punkte", []):
        x = p["x"]
        y = funktionen[p.get("kurve", 0)](x) if p.get("y", "f") == "f" else p["y"]
        txt, tl, tb = L.text(p.get("text", ""))
        if luecke and p.get("luecke"):
            continue
        X, Y = px(x), py(y)
        hohl = p.get("hohl")
        t.append(f'<circle cx="{X:.1f}" cy="{Y:.1f}" r="4" fill="{"#fff" if hohl else NAVY}" stroke="{NAVY}" stroke-width="1.4"/>')
        if txt:
            dx, dy = p.get("versatz", [7, -8])
            if tl:
                t.append(luecken_feld(X + dx + 30, Y + dy - 4, max(56, textbreite(txt, 12)), 17, tb, f))
            else:
                t.append(f'<text x="{X+dx:.1f}" y="{Y+dy:.1f}" font-size="12" fill="{NAVY}" paint-order="stroke" '
                         f'stroke="#fff" stroke-width="3">{esc(txt)}</text>')
    return svg_rahmen(W + 2 * rand + 14, H + 2 * rand + 4, "".join(t), d.get("titel")), L.liste


# ---------------------------------------------------------------- UML über Graphviz
def gv_text(t, L, platz=None, linie=False):
    """Lücke -> Kennbuchstabe + Platz gleicher Länge (in Kästen leer, an Pfeilen als Schreiblinie)."""
    txt, ist, b = L.text(t)
    if ist:
        n = max(len(txt), platz or 0, 6)
        if not b:
            return ("_" * min(14, max(8, int(n * 0.6))) if linie else " " * (n + 1)), True
        if linie:
            return f"{b}) " + "_" * min(14, max(8, int(n * 0.6))), True
        return f"{b})" + " " * (n - 1), True
    return txt, False


def gv_esc(t):
    return t.replace("\\", "\\\\").replace('"', '\\"')


def html_esc(t):
    return html.escape(t, quote=False)


def dot_kopf(d, f):
    r = d.get("richtung", "TB")
    return [f'digraph G {{ rankdir={r}; splines={d.get("linien", "ortho")}; forcelabels=true; nodesep={d.get("abstand",0.6)}; ranksep={d.get("ebenen",0.55)}; bgcolor="white"; pad=0.15;',
            f'node [fontname="{GV_FONT}", fontsize=12, color="{NAVY}", fontcolor="{NAVY}", penwidth=1.4];',
            f'edge [fontname="{GV_FONT}", fontsize=11, color="{NAVY}", fontcolor="{NAVY}", penwidth=1.3, arrowsize=0.8];']


def luecke_attr(ist, f):
    return f', style="rounded,dashed,filled", fillcolor="white", color="{f["akzent"]}"' if ist else ""


def baue_aktivitaet(d, derivat, luecke):
    f, L = farben(derivat), Luecken(luecke)
    z = dot_kopf(dict({"abstand": 1.1, "ebenen": 0.5}, **d), f)
    for k in d["knoten"]:
        art, i = k.get("art", "aktion"), k["id"]
        if art == "start":
            z.append(f'"{i}" [shape=circle, style=filled, fillcolor="{NAVY}", label="", width=0.28, fixedsize=true];')
        elif art == "ende":
            z.append(f'"{i}" [shape=doublecircle, style=filled, fillcolor="{NAVY}", label="", width=0.22, fixedsize=true, penwidth=1.2];')
        elif art == "flussende":
            z.append(f'"{i}" [shape=circle, label="✕", fontsize=14, width=0.28, fixedsize=true];')
        elif art in ("entscheidung", "merge"):
            z.append(f'"{i}" [shape=diamond, label="", width=0.38, height=0.38, fixedsize=true, style=filled, fillcolor="white"];')
        elif art in ("gabel", "sync"):
            quer = d.get("richtung", "TB") in ("TB", "BT")
            z.append(f'"{i}" [shape=box, style=filled, fillcolor="{NAVY}", label="", fixedsize=true, '
                     f'width={1.6 if quer else 0.08}, height={0.08 if quer else 1.0}];')
        elif art == "notiz":
            txt, ist = gv_text(k.get("text", ""), L)
            z.append(f'"{i}" [shape=note, label="{gv_esc(txt)}", style=filled, fillcolor="#fffbe8"];')
        else:
            txt, ist = gv_text(k.get("text", i), L)
            z.append(f'"{i}" [shape=box, style="rounded,filled", fillcolor="{f["toenung"]}", label="{gv_esc(txt)}", '
                     f'margin="0.14,0.06"{luecke_attr(ist, f)}];')
    for e in d["kanten"]:
        von, nach = e[0], e[1]
        lab = e[2] if len(e) > 2 else ""
        attr = ""
        if lab:
            txt, ist = gv_text(lab, L, 8, linie=True)
            if not ist and not txt.startswith("["):
                txt = f"[{txt}]"
            attr = f'xlabel=" {gv_esc(txt)} "'
            if ist:
                attr += f', fontcolor="{f["akzent"]}", labelfontcolor="{f["akzent"]}"'
        if len(e) > 3 and e[3]:
            attr += (", " if attr else "") + e[3]
        z.append(f'"{von}" -> "{nach}" [{attr}];')
    z.append("}")
    return "\n".join(z), L.liste


def akt_svg(dot, d, f):
    """Aktivitätsdiagramm selbst zeichnen: Positionen aus Graphviz, Linien rechtwinklig mit festen
    Andockpunkten (Verzweigung: raus an den Ecken links/rechts/unten, Zusammenführung: rein an den Ecken,
    sonst unten raus, oben rein; Rücksprünge außen rechts herum)."""
    dot2 = dot.replace("splines=ortho;", "splines=false;")
    js = json.loads(subprocess.run(["dot", "-Tjson"], input=dot2.encode(), capture_output=True, check=True).stdout)
    bb = [float(v) for v in js["bb"].split(",")]
    H0 = bb[3]
    rand = 30
    knoten, name_von = {}, {}
    for o in js.get("objects", []):
        if "pos" not in o:
            continue
        x, y = (float(v) for v in o["pos"].split(","))
        w, h = float(o["width"]) * 72, float(o["height"]) * 72
        knoten[o["name"]] = dict(x=x + rand, y=H0 - y + rand, w=w, h=h, o=o)
        name_von[o["_gvid"]] = o["name"]
    if "knoten" in d:
        art = {k["id"]: k.get("art", "aktion") for k in d["knoten"]}
    else:  # Zustandsdiagramm
        art = {n: ("start" if n == "__start" else "ende" if n.startswith("__ende_") else "zustand") for n in knoten}
    t, beschr = [], []
    gruppen_aus, gruppen_ein = {}, {}
    kanten = []
    for e in js.get("edges", []):
        a, b = name_von[e["tail"]], name_von[e["head"]]
        kanten.append((a, b, e.get("xlabel", "").strip(), e))
        gruppen_aus.setdefault(a, []).append(b)
        gruppen_ein.setdefault(b, []).append(a)
    spur = [max(k["x"] + k["w"] / 2 for k in knoten.values()) + 26]
    breite_max = [spur[0]]
    # Andockpunkte: mehrere Pfeile nach unten verlassen/erreichen einen Kasten nebeneinander
    raus, rein = {}, {}
    for a, b, lab, e in kanten:
        A, B = knoten[a], knoten[b]
        if B["y"] - B["h"] / 2 > A["y"] + A["h"] / 2 - 1:
            raus.setdefault(a, []).append((B["x"], id(e)))
            rein.setdefault(b, []).append((A["x"], id(e)))
    versatz_raus, versatz_rein = {}, {}
    for tab, ziel in ((raus, versatz_raus), (rein, versatz_rein)):
        for n, lst in tab.items():
            lst.sort()
            breite_k = knoten[n]["w"]
            schritt = min(46, breite_k / (len(lst) + 1))
            for i, (_, eid) in enumerate(lst):
                ziel[eid] = ((i - (len(lst) - 1) / 2) * schritt, i == len(lst) - 1)
    z_ebene = {}

    def pfeil(p, q):
        (x1, y1), (x2, y2) = p, q
        dx, dy = x2 - x1, y2 - y1
        n = math.hypot(dx, dy) or 1
        ux, uy = dx / n, dy / n
        return (f'<polygon points="{x2:.1f},{y2:.1f} {x2-9*ux-4.5*uy:.1f},{y2-9*uy+4.5*ux:.1f} '
                f'{x2-9*ux+4.5*uy:.1f},{y2-9*uy-4.5*ux:.1f}" fill="{NAVY}"/>')

    for a, b, lab, e in kanten:
        A, B = knoten[a], knoten[b]
        ax, ay, aw, ah = A["x"], A["y"], A["w"] / 2, A["h"] / 2
        bx, by, bw, bh = B["x"], B["y"], B["w"] / 2, B["h"] / 2
        a_raute, b_raute = art.get(a) in ("entscheidung", "merge"), art.get(b) in ("entscheidung", "merge")
        nach_unten = by - bh > ay + ah - 1
        if nach_unten:
            if a_raute and abs(bx - ax) > 2:          # Verzweigung: seitliche Ecke raus
                s = 1 if bx > ax else -1
                pts = [(ax + s * aw, ay), (bx, ay)]
                pts.append((bx, by - bh))
                lab_pos = (ax + s * (aw + 4), ay - 5, "start" if s > 0 else "end")
            elif b_raute and abs(bx - ax) > 2:        # Zusammenführung: seitlich in die Ecke
                s = 1 if ax > bx else -1
                pts = [(ax, ay + ah), (ax, by), (bx + s * bw, by)]
                lab_pos = (ax + 5, ay + ah + 14, "start")
            elif a_raute and b_raute and abs(bx - ax) <= 2 and len(gruppen_aus.get(a, [])) > 1:
                xs = ax + aw + 28                   # leerer Zweig: rechts außen herum
                pts = [(ax + aw, ay), (xs, ay), (xs, by), (bx + bw, by)]
                lab_pos = (ax + aw + 4, ay - 5, "start")
                breite_max[0] = max(breite_max[0], xs)
            else:
                oa, rechts_a = versatz_raus.get(id(e), (0, True))
                ob, _ = versatz_rein.get(id(e), (0, True))
                if a_raute:
                    oa = 0
                if b_raute:
                    ob = 0
                x1, x2 = ax + oa, bx + ob
                # Kästen überlappen waagerecht und nur je ein Pfeil: gerade Linie in der Überlappung statt Treppe
                l_, r_ = max(ax - aw, bx - bw) + 12, min(ax + aw, bx + bw) - 12
                if (not a_raute and not b_raute and r_ > l_ and len(raus.get(a, [])) == 1
                        and len(rein.get(b, [])) == 1):
                    x1 = x2 = min(max((ax + bx) / 2, l_), r_)
                if abs(x2 - x1) <= 2:
                    pts = [(x1, ay + ah), (x1, by - bh)]
                else:                                 # Z-Form, Querstücke gestaffelt
                    schluessel = (round(ay), round(by))
                    k_ = z_ebene.get(schluessel, 0)
                    z_ebene[schluessel] = k_ + 1
                    my = (ay + ah + by - bh) / 2 + (k_ - 0.5) * 10 * (k_ > 0)
                    pts = [(x1, ay + ah), (x1, my), (x2, my), (x2, by - bh)]
                # Beschriftung neben dem längsten senkrechten Stück: rechts beim rechten Pfeil, sonst links
                segs = [(pts[i], pts[i + 1]) for i in range(len(pts) - 1) if abs(pts[i][0] - pts[i + 1][0]) < 1]
                (p1, p2) = max(segs, key=lambda sg: abs(sg[1][1] - sg[0][1]))
                ym = (p1[1] + p2[1]) / 2 + 4
                lab_pos = (p1[0] + 7, ym, "start") if rechts_a else (p1[0] - 7, ym, "end")
        else:                                         # Rücksprung: rechts außen hoch
            xs = spur[0]
            spur[0] += 18
            breite_max[0] = max(breite_max[0], xs)
            pts = [(ax + aw, ay), (xs, ay), (xs, by), (bx + bw, by)]
            lab_pos = (xs + 7, (ay + by) / 2, "start")
            spur[0] += textbreite(lab, 11) if lab else 0
        strich = ' stroke-dasharray="6 4"' if "dashed" in e.get("style", "") else ""
        t.append(f'<polyline points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="none" '
                 f'stroke="{NAVY}" stroke-width="1.4"{strich}/>')
        t.append(pfeil(pts[-2], pts[-1]))
        if lab:
            farbe = e.get("fontcolor", NAVY)
            beschr.append(f'<text x="{lab_pos[0]:.1f}" y="{lab_pos[1]:.1f}" text-anchor="{lab_pos[2]}" font-size="11" '
                          f'fill="{farbe}" paint-order="stroke" stroke="#fff" stroke-width="3">{esc(lab)}</text>')
    for n, K in knoten.items():
        x, y, w, h, o = K["x"], K["y"], K["w"], K["h"], K["o"]
        a = art.get(n, "aktion")
        if a == "start":
            t.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{w/2:.1f}" fill="{NAVY}"/>')
        elif a == "ende":
            t.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{w/2+2:.1f}" fill="#fff" stroke="{NAVY}" stroke-width="1.4"/>'
                     f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{w/2-2:.1f}" fill="{NAVY}"/>')
        elif a == "flussende":
            r = w / 2
            t.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="#fff" stroke="{NAVY}" stroke-width="1.4"/>'
                     f'<path d="M{x-r*.7:.1f},{y-r*.7:.1f} L{x+r*.7:.1f},{y+r*.7:.1f} M{x+r*.7:.1f},{y-r*.7:.1f} L{x-r*.7:.1f},{y+r*.7:.1f}" stroke="{NAVY}" stroke-width="1.4"/>')
        elif a in ("entscheidung", "merge"):
            t.append(f'<polygon points="{x:.1f},{y-h/2:.1f} {x+w/2:.1f},{y:.1f} {x:.1f},{y+h/2:.1f} {x-w/2:.1f},{y:.1f}" '
                     f'fill="#fff" stroke="{NAVY}" stroke-width="1.4"/>')
        elif a in ("gabel", "sync"):
            t.append(f'<rect x="{x-w/2:.1f}" y="{y-h/2:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{NAVY}"/>')
        elif a == "zustand":
            lab = o.get("label", "")
            zeilen = [html.unescape(re.sub(r"<[^>]+>", "", z_)) for z_ in re.findall(r"<TD[^>]*>(.*?)</TD>", lab)] or [lab]
            luecke = "dashed" in o.get("style", "")
            fill = "#fff" if luecke else o.get("fillcolor", f["toenung"])
            rahmen = f'stroke="{f["akzent"]}" stroke-dasharray="4 2.5"' if luecke else f'stroke="{NAVY}"'
            t.append(f'<rect x="{x-w/2:.1f}" y="{y-h/2:.1f}" width="{w:.1f}" height="{h:.1f}" rx="10" fill="{fill}" {rahmen} stroke-width="1.4"/>')
            name = zeilen[0]
            if luecke:
                m = re.match(r"(\w+\))", name)
                t.append(f'<text x="{x-w/2+6:.1f}" y="{y-h/2+12:.1f}" font-size="9" font-weight="700" fill="{f["akzent"]}">{esc(m.group(1) if m else "")}</text>')
            else:
                t.append(f'<text x="{x:.1f}" y="{y-h/2+16:.1f}" text-anchor="middle" font-size="12.5" font-weight="700" fill="{NAVY}">{esc(name)}</text>')
            if len(zeilen) > 1:
                t.append(f'<line x1="{x-w/2:.1f}" y1="{y-h/2+23:.1f}" x2="{x+w/2:.1f}" y2="{y-h/2+23:.1f}" stroke="{NAVY}" stroke-width="1"/>')
                for i, z_ in enumerate(zeilen[1:]):
                    t.append(f'<text x="{x-w/2+8:.1f}" y="{y-h/2+37+i*14:.1f}" font-size="11" fill="{NAVY}">{esc(z_)}</text>')
        else:
            luecke = "dashed" in o.get("style", "")
            fill = "#fff" if luecke else o.get("fillcolor", f["toenung"])
            rahmen = f'stroke="{f["akzent"]}" stroke-dasharray="4 2.5"' if luecke else f'stroke="{NAVY}"'
            if a == "notiz":
                rahmen, fill = f'stroke="{NAVY}"', "#fffbe8"
            t.append(f'<rect x="{x-w/2:.1f}" y="{y-h/2:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{0 if a=="notiz" else min(14,h/2):.1f}" '
                     f'fill="{fill}" {rahmen} stroke-width="1.4"/>')
            txt = html.unescape(o.get("label", ""))
            if luecke:
                m = re.match(r"(\w+\))", txt)
                t.append(f'<text x="{x-w/2+6:.1f}" y="{y-h/2+11:.1f}" font-size="9" font-weight="700" fill="{f["akzent"]}">{esc(m.group(1) if m else "")}</text>')
            else:
                t.append(f'<text x="{x:.1f}" y="{y+4.5:.1f}" text-anchor="middle" font-size="12.5" fill="{NAVY}">{esc(txt)}</text>')
    rechts = max([k["x"] + k["w"] / 2 for k in knoten.values()] + [breite_max[0]])
    links = min(k["x"] - k["w"] / 2 for k in knoten.values())
    for b in beschr:
        m = re.search(r'x="([\d.-]+)".*?text-anchor="(\w+)".*?>([^<]*)</text>', b)
        if m:
            x0, w0 = float(m.group(1)), textbreite(html.unescape(m.group(3)), 11)
            rechts = max(rechts, x0 + w0 if m.group(2) == "start" else x0)
            links = min(links, x0 - w0 if m.group(2) == "end" else x0)
    verschieb = 12 - links
    hoehe = H0 + 2 * rand
    m = re.search(r"// HINWEIS: (.*)", dot)
    if m:
        beschr.append(f'<text x="{links:.1f}" y="{hoehe+6:.1f}" font-size="11" font-style="italic" fill="{NAVY}">{esc(m.group(1))}</text>')
        rechts = max(rechts, links + textbreite(m.group(1), 11))
        hoehe += 22
    inhalt = f'<g transform="translate({verschieb:.1f},0)">' + "".join(t + beschr) + "</g>"
    return svg_rahmen(rechts - links + 24, hoehe, inhalt, d.get("titel"))


def baue_zustand(d, derivat, luecke):
    f, L = farben(derivat), Luecken(luecke)
    ereignisse = {u.get("ereignis", "") for u in d.get("uebergaenge", [])}
    gemeinsam = ereignisse.pop() if len(ereignisse) == 1 and d.get("ereignis_zusammenfassen", True) else ""
    if gemeinsam and not gemeinsam.startswith("??"):
        d = json.loads(json.dumps(d))
        for u in d["uebergaenge"]:
            u.pop("ereignis", None)
        d["_hinweis"] = f"Alle Übergänge werden bei jedem Ereignis „{gemeinsam}“ geprüft."
    if d.get("rueckkanten_lockern", True):
        # Hin- und Rückkante zwischen zwei Zuständen (A→B und B→A): Die zuerst genannte Kante zählt nicht für die
        # Ebenen (constraint=false), sonst verlegt dot die Rückkante quer durchs Bild.
        ue = d.get("uebergaenge", [])
        paare = {(u["von"], u["nach"]) for u in ue}
        erledigt = set()
        for u in ue:
            k = frozenset((u["von"], u["nach"]))
            if u["von"] != u["nach"] and (u["nach"], u["von"]) in paare and k not in erledigt:
                erledigt.add(k)
                if not any(x.get("attr") for x in ue if frozenset((x["von"], x["nach"])) == k):
                    d = json.loads(json.dumps(d))
                    d["uebergaenge"][ue.index(u)]["attr"] = "constraint=false"
                    ue = d["uebergaenge"]
    z = dot_kopf(dict({"abstand": 1.7, "ebenen": 0.6}, **d), f)
    z.append(f'"__start" [shape=circle, style=filled, fillcolor="{NAVY}", label="", width=0.28, fixedsize=true];')
    if d.get("_hinweis"):
        z.append("// HINWEIS: " + d["_hinweis"])
    for s in d["zustaende"]:
        name, ist = gv_text(s.get("name", s["id"]), L)
        zeilen = []
        for key in ("entry", "do", "exit"):
            if s.get(key):
                t, ist2 = gv_text(s[key], L)
                zeilen.append(f"{key} / {t}" if not ist2 else t)
        if zeilen:
            rows = "".join(f'<TR><TD ALIGN="LEFT"><FONT POINT-SIZE="11">{html_esc(r)}</FONT></TD></TR>' for r in zeilen)
            lab = (f'<<TABLE BORDER="0" CELLBORDER="0" CELLSPACING="0" CELLPADDING="2">'
                   f'<TR><TD><B>{html_esc(name)}</B></TD></TR><HR/>{rows}</TABLE>>')
        else:
            lab = f'"{gv_esc(name)}"'
        z.append(f'"{s["id"]}" [shape=box, style="rounded,filled", fillcolor="{f["toenung"]}", label={lab}, margin="0.12,0.05"{luecke_attr(ist, f)}];')
    for e in d.get("ende", []):
        z.append(f'"__ende_{e}" [shape=doublecircle, style=filled, fillcolor="{NAVY}", label="", width=0.22, fixedsize=true, penwidth=1.2];')
        z.append(f'"{e}" -> "__ende_{e}";')
    t0, _ = gv_text(d.get("startaktion", ""), L, linie=True)
    z.append(f'"__start" -> "{d["start"]}" [xlabel="{(" / " + gv_esc(t0)) if t0 else ""}"];')
    for u in d.get("uebergaenge", []):
        teile = []
        for key, fmt in (("ereignis", "{}"), ("waechter", "[{}]"), ("aktion", "/ {}")):
            if u.get(key):
                t, ist = gv_text(u[key], L, 6, linie=True)
                teile.append(t if ist else fmt.format(t))
        lab = " ".join(teile)
        extra = (", " + u["attr"]) if u.get("attr") else ""
        z.append(f'"{u["von"]}" -> "{u["nach"]}" [xlabel=" {gv_esc(lab)} "{extra}];')
    z.append("}")
    return "\n".join(z), L.liste


def baue_klasse(d, derivat, luecke):
    f, L = farben(derivat), Luecken(luecke)
    z = dot_kopf(dict(d, richtung=d.get("richtung", "TB")), f)
    for k in d["klassen"]:
        name, ist = gv_text(k["name"], L)
        stereo = f'<TR><TD><FONT POINT-SIZE="10">«{html_esc(k["stereotyp"])}»</FONT></TD></TR>' if k.get("stereotyp") else ""
        kursiv = ("<I>", "</I>") if k.get("abstrakt") else ("", "")

        def block(lst):
            if not lst:
                return '<TR><TD> </TD></TR>'
            r = ""
            for a in lst:
                t, _ = gv_text(a, L, 14, linie=True)
                r += f'<TR><TD ALIGN="LEFT">{html_esc(t)}</TD></TR>'
            return r
        lab = (f'<<TABLE BORDER="0" CELLBORDER="0" CELLSPACING="0" CELLPADDING="3">{stereo}'
               f'<TR><TD BGCOLOR="{f["toenung"]}"><B>{kursiv[0]}{html_esc(name)}{kursiv[1]}</B></TD></TR><HR/>'
               f'{block(k.get("attribute", []))}<HR/>{block(k.get("methoden", []))}</TABLE>>')
        z.append(f'"{k["name"].lstrip("?")}" [shape=box, margin=0, label={lab}{", style=dashed" if ist else ""}];')
    pfeile = {"assoziation": "arrowhead=none", "gerichtet": "arrowhead=vee",
              "vererbung": "arrowhead=empty, arrowsize=1.1", "realisierung": "arrowhead=empty, style=dashed, arrowsize=1.1",
              "aggregation": "arrowhead=none, arrowtail=odiamond, dir=both, arrowsize=1.1",
              "komposition": "arrowhead=none, arrowtail=diamond, dir=both, arrowsize=1.1",
              "abhaengigkeit": "arrowhead=vee, style=dashed"}
    for b in d.get("beziehungen", []):
        art = b.get("art", "assoziation")
        if art == "unsichtbar":  # hält die Lage wie in der Lösung, ohne Linie (Beziehung selbst einzeichnen lassen)
            z.append(f'"{b["von"].lstrip("?")}" -> "{b["nach"].lstrip("?")}" [style=invis];')
            continue
        attr = [pfeile[art]]
        for key, gv in (("mult_von", "taillabel"), ("mult_nach", "headlabel"), ("text", "xlabel")):
            if b.get(key):
                t, _ = gv_text(b[key], L, 3, linie=True)
                attr.append(f'{gv}=" {gv_esc(t)} "')
        if art in ("vererbung", "realisierung"):  # Pfeil zur Oberklasse, Oberklasse oben
            z.append(f'"{b["nach"].lstrip("?")}" -> "{b["von"].lstrip("?")}" [dir=back, arrowtail=empty, arrowsize=1.1'
                     f'{", style=dashed" if art=="realisierung" else ""}];')
            continue
        z.append(f'"{b["von"].lstrip("?")}" -> "{b["nach"].lstrip("?")}" [{", ".join(attr)}, labeldistance=1.6, labelangle=35];')
    z.append("}")
    return "\n".join(z), L.liste


def dot_zu_svg(dot, f):
    svg = subprocess.run(["dot", "-Tsvg"], input=dot.encode(), capture_output=True, check=True).stdout.decode()
    svg = svg[svg.index("<svg"):]
    svg = re.sub(r"<!--.*?-->", "", svg, flags=re.S)
    svg = re.sub(r"<title>.*?</title>", "", svg)
    svg = svg.replace(f'font-family="{GV_FONT},sans-Serif"', "").replace(f'font-family="{GV_FONT}"', "")
    svg = svg.replace("<svg ", f'<svg font-family="{esc(SCHRIFT)}" ', 1)
    # pt -> px-Angaben entfernen ist nicht nötig; viewBox ist gesetzt
    return svg


# ---------------------------------------------------------------- draw.io
def dot_zu_drawio(dot, typ, f):
    """Layout aus Graphviz (-Tjson) -> draw.io-Datei mit Formen in UML-Stil."""
    js = json.loads(subprocess.run(["dot", "-Tjson"], input=dot.encode(), capture_output=True, check=True).stdout)
    bb = [float(v) for v in js["bb"].split(",")]
    H = bb[3]
    zellen, ids = [], {}
    for o in js.get("objects", []):
        if "pos" not in o:
            if o.get("name", "").startswith("cluster") and "bb" in o:
                b = [float(v) for v in o["bb"].split(",")]
                zellen.insert(0, f'<mxCell id="c{o['_gvid']}" value="{esc(o.get('label', ''))}" style="rounded=1;arcSize=4;fillColor=none;strokeColor={NAVY};verticalAlign=top;align=left;spacingLeft=8;fontStyle=1;html=0;" vertex="1" parent="1"><mxGeometry x="{b[0]:.0f}" y="{H-b[3]:.0f}" width="{b[2]-b[0]:.0f}" height="{b[3]-b[1]:.0f}" as="geometry"/></mxCell>')
            continue
        x, y = (float(v) for v in o["pos"].split(","))
        w, h = float(o.get("width", 1)) * 72, float(o.get("height", 0.5)) * 72
        X, Y = x - w / 2, H - y - h / 2
        nid = f"n{o['_gvid']}"
        ids[o["_gvid"]] = nid
        shape, label = o.get("shape", "box"), o.get("label", "")
        if label == "\\N":
            label = o["name"]
        if label.startswith("<") and "TABLE" in label:
            txt = re.sub(r"<HR/>", "\n----\n", label)
            txt = re.sub(r"</TR>", "\n", txt)
            txt = re.sub(r"<[^>]+>", "", txt).strip("<> \n")
            teile = [t.strip("\n") for t in html.unescape(txt).split("----")]
            if typ == "klasse":
                kopf = teile[0].strip()
                zellen.append(f'<mxCell id="{nid}" value="{esc(kopf)}" style="swimlane;fontStyle=1;align=center;startSize=26;html=0;fillColor={f["toenung"]};strokeColor={NAVY};" vertex="1" parent="1"><mxGeometry x="{X:.0f}" y="{Y:.0f}" width="{max(w,140):.0f}" height="{h:.0f}" as="geometry"/></mxCell>')
                yy = 26
                for j, block in enumerate(teile[1:]):
                    zeilen = [l for l in block.split("\n") if l.strip()] or [" "]
                    hh = 18 * len(zeilen) + 6
                    zellen.append(f'<mxCell id="{nid}_{j}" value="{esc(chr(10).join(zeilen))}" style="text;align=left;verticalAlign=top;spacingLeft=4;html=0;whiteSpace=wrap;" vertex="1" parent="{nid}"><mxGeometry y="{yy}" width="{max(w,140):.0f}" height="{hh}" as="geometry"/></mxCell>')
                    if j == 0:
                        zellen.append(f'<mxCell id="{nid}_l" value="" style="line;strokeWidth=1;html=0;" vertex="1" parent="{nid}"><mxGeometry y="{yy+hh}" width="{max(w,140):.0f}" height="8" as="geometry"/></mxCell>')
                        yy += 8
                    yy += hh
                continue
            label = "\n".join(t.strip() for t in teile)
        fill = o.get("fillcolor", "#ffffff")
        dashed = "dashed=1;" if "dashed" in o.get("style", "") else ""
        if str(o.get("id", "")).startswith("akteur_"):
            st = f"shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;strokeColor={NAVY};fillColor=#ffffff;"; label = o.get("xlabel", "")
        elif shape == "ellipse":
            st = f"ellipse;whiteSpace=wrap;fillColor={fill};strokeColor={NAVY};fontColor={NAVY};{dashed}"
            label = re.sub(r"<[^>]+>", "", label).strip("<>") if label.startswith("<") else label
        elif shape == "circle" and fill == NAVY:
            st = f"ellipse;fillColor={NAVY};strokeColor={NAVY};"; label = ""
        elif shape == "doublecircle":
            st = f"ellipse;shape=endState;fillColor={NAVY};strokeColor={NAVY};"; label = ""
        elif shape == "diamond":
            st = f"rhombus;whiteSpace=wrap;fillColor=#ffffff;strokeColor={NAVY};fontColor={NAVY};"
        elif shape == "box" and fill == NAVY:
            st = f"shape=line;strokeWidth=6;fillColor={NAVY};strokeColor={NAVY};" if w > h else f"shape=line;direction=south;strokeWidth=6;strokeColor={NAVY};"; label = ""
        elif shape == "note":
            st = "shape=note;size=12;fillColor=#fffbe8;strokeColor=#1d284c;whiteSpace=wrap;"
        else:
            st = f"rounded=1;arcSize=30;whiteSpace=wrap;fillColor={fill};strokeColor={NAVY};fontColor={NAVY};{dashed}"
        zellen.append(f'<mxCell id="{nid}" value="{esc(label)}" style="{st}html=0;" vertex="1" parent="1"><mxGeometry x="{X:.0f}" y="{Y:.0f}" width="{w:.0f}" height="{h:.0f}" as="geometry"/></mxCell>')
    for k, e in enumerate(js.get("edges", [])):
        lab = e.get("label", "") or e.get("xlabel", "")
        lab = lab.strip()
        st = (f"endArrow=open;endFill=0;strokeColor={NAVY};fontColor={NAVY};rounded=0;labelBackgroundColor=#ffffff;"
              + ("" if typ == "erm" else "edgeStyle=orthogonalEdgeStyle;"))
        ah, at = e.get("arrowhead", ""), e.get("arrowtail", "")
        if ah == "none":
            st = st.replace("endArrow=open;", "endArrow=none;")
        if at in ("empty",):
            st = st.replace("endArrow=open;", "endArrow=none;") + "startArrow=block;startFill=0;startSize=12;"
        if at == "odiamond":
            st += "startArrow=diamondThin;startFill=0;startSize=14;"
        if at == "diamond":
            st += "startArrow=diamondThin;startFill=1;startSize=14;"
        if "dashed" in e.get("style", ""):
            st += "dashed=1;"
        quelle, ziel = ids.get(e["tail"]), ids.get(e["head"])
        if not quelle or not ziel:
            continue
        zellen.append(f'<mxCell id="e{k}" value="{esc(lab)}" style="{st}html=0;" edge="1" parent="1" source="{quelle}" target="{ziel}"><mxGeometry relative="1" as="geometry"/></mxCell>')
        for key, rel in (("taillabel", -0.8), ("headlabel", 0.8)):
            if e.get(key, "").strip():
                zellen.append(f'<mxCell id="e{k}{key[0]}" value="{esc(e[key].strip())}" style="edgeLabel;html=0;align=center;" vertex="1" connectable="0" parent="e{k}"><mxGeometry x="{rel}" relative="1" as="geometry"><mxPoint as="offset"/></mxGeometry></mxCell>')
    return ('<mxfile host="Claude"><diagram name="Seite-1"><mxGraphModel dx="800" dy="600" grid="1" gridSize="10" '
            'page="1" pageWidth="827" pageHeight="1169"><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
            + "".join(zellen) + "</root></mxGraphModel></diagram></mxfile>")


def baue_usecase(d, derivat, luecke):
    f, L = farben(derivat), Luecken(luecke)
    z = dot_kopf(dict({"linien": "line", "abstand": 0.5, "ebenen": 1.1}, **dict(d, richtung=d.get("richtung", "LR"))), f)
    links = [a for a in d["akteure"] if a.get("seite", "links") == "links"]
    rechts = [a for a in d["akteure"] if a.get("seite") == "rechts"]
    for a in d["akteure"]:
        txt, _ = gv_text(a["name"], L, linie=True)
        z.append(f'"{a["id"]}" [id="akteur_{a["id"]}", shape=box, color="white", penwidth=0.1, width=0.5, height=0.85, fixedsize=true, '
                 f'label="", xlabel="{gv_esc(txt)}"];')
    sysname, _ = gv_text(d.get("system", "System"), L, linie=True)
    z.append(f'subgraph cluster_sys {{ label="{gv_esc(sysname)}"; labeljust=l; fontname="{GV_FONT}"; fontsize=13; '
             f'style="rounded"; color="{NAVY}"; penwidth=1.4; margin=14;')
    for u in d["faelle"]:
        txt, ist = gv_text(u["text"], L)
        st = f'style="dashed,filled", fillcolor="white", color="{f["akzent"]}"' if ist else f'style=filled, fillcolor="{f["toenung"]}"'
        z.append(f'"{u["id"]}" [shape=ellipse, label="{gv_esc(txt)}", {st}, margin="0.08,0.04"];')
    z.append("}")
    # Spalte je Fall: nur linke Akteure -> 1, beide/keiner -> 2, nur rechte Akteure -> 3
    seite = {a["id"]: (1 if a in rechts else -1) for a in d["akteure"]}
    spalte = {}
    for u in d["faelle"]:
        s_ = {seite[x] for b in d.get("beziehungen", []) if b.get("art", "assoziation") == "assoziation"
              for x in (b["von"], b["nach"]) if x in seite and u["id"] in (b["von"], b["nach"])}
        spalte[u["id"]] = 1 if s_ == {-1} else 3 if s_ == {1} else 2
    if rechts:
        z.append('"__anker" [shape=point, style=invis, width=0];')
        for a in links:
            z.append(f'"__anker" -> "{a["id"]}" [style=invis, minlen=0];')
        for u in d["faelle"]:
            z.append(f'"__anker" -> "{u["id"]}" [style=invis, minlen={spalte[u["id"]]}, weight=0];')
    for b in d.get("beziehungen", []):
        art = b.get("art", "assoziation")
        von, nach = b["von"], b["nach"]
        if art == "assoziation":
            akteur, fall = (von, nach) if any(a["id"] == von for a in d["akteure"]) else (nach, von)
            if any(a["id"] == akteur for a in rechts):
                z.append(f'"{fall}" -> "{akteur}" [arrowhead=none];')
            else:
                z.append(f'"{akteur}" -> "{fall}" [arrowhead=none];')
        elif art in ("include", "extend"):
            lab, ist = gv_text(b.get("text", f"«{art}»"), L, linie=True)
            z.append(f'"{von}" -> "{nach}" [style=dashed, arrowhead=vee, label=" {gv_esc(lab)} ", fontsize=10];')
        elif art == "generalisierung":
            z.append(f'"{von}" -> "{nach}" [arrowhead=empty, arrowsize=1.1];')
    z.append("}")
    return "\n".join(z), L.liste


def usecase_svg(d, f, luecke):
    """Use-Case selbst setzen: Spalten nach Akteursseite, include/extend-Paare auf einer Höhe,
    Akteure mittig links/rechts, gerade (auch schräge) Linien."""
    L = Luecken(luecke)
    akteure = d["akteure"]
    seite = {a["id"]: (1 if a.get("seite") == "rechts" else -1) for a in akteure}
    faelle = {u["id"]: u for u in d["faelle"]}
    bez = d.get("beziehungen", [])
    ass = [b for b in bez if b.get("art", "assoziation") == "assoziation"]
    spalte = {}
    for uid in faelle:
        s_ = {seite[x] for b in ass for x in (b["von"], b["nach"]) if x in seite and uid in (b["von"], b["nach"])}
        if s_:
            spalte[uid] = 0 if s_ == {-1} else 2 if s_ == {1} else 1
    paare = [b for b in bez if b.get("art") in ("include", "extend", "generalisierung")]
    for _ in range(3):  # Fälle ohne Akteur neben ihren Partner setzen
        for b in paare:
            v, n = b["von"], b["nach"]
            for frei, fest in ((n, v), (v, n)):
                if frei in faelle and frei not in spalte and fest in spalte:
                    c = spalte[fest]
                    belegt = lambda k: sum(1 for x in spalte.values() if x == k)
                    kand = [k for k in (c + 1, c - 1) if 0 <= k <= 2]
                    spalte[frei] = min(kand, key=lambda k: (belegt(k), abs(k - 1)))
    for uid in faelle:
        spalte.setdefault(uid, 1)
    # Zeilen: Paare auf gleiche Höhe, Rest auffüllen
    zeile, belegt_z = {}, {}
    def frei_in(k, r):
        return (k, r) not in belegt_z
    r = 0
    for b in paare:
        v, n = b["von"], b["nach"]
        if v in faelle and n in faelle and spalte[v] != spalte[n] and v not in zeile and n not in zeile:
            while not (frei_in(spalte[v], r) and frei_in(spalte[n], r)):
                r += 1
            for x in (v, n):
                zeile[x] = r
                belegt_z[(spalte[x], r)] = x
            r += 1
    for uid in faelle:
        if uid not in zeile:
            rr = 0
            while not frei_in(spalte[uid], rr):
                rr += 1
            zeile[uid] = rr
            belegt_z[(spalte[uid], rr)] = uid
    spalten_genutzt = sorted({spalte[u] for u in faelle})
    sp_index = {k: i for i, k in enumerate(spalten_genutzt)}
    n_zeilen = max(zeile.values()) + 1
    texte = {}
    for uid, u in faelle.items():
        texte[uid] = L.text(u["text"])
    breite_sp = max(150, max(textbreite(t[0], 13) + 34 for t in texte.values()))
    abst_x, abst_y = d.get("spaltenabstand", 70), d.get("zeilenabstand", 74)
    akt_w = 130
    sys_x0 = akt_w
    sys_y0 = 20
    innen_x0, innen_y0 = sys_x0 + 24, sys_y0 + 40
    sys_w = 48 + len(spalten_genutzt) * breite_sp + (len(spalten_genutzt) - 1) * abst_x
    sys_h = 56 + n_zeilen * 44 + (n_zeilen - 1) * (abst_y - 44)
    pos = {}
    for uid in faelle:
        x = innen_x0 + sp_index[spalte[uid]] * (breite_sp + abst_x) + breite_sp / 2
        y = innen_y0 + zeile[uid] * abst_y + 22
        pos[uid] = (x, y, (textbreite(texte[uid][0], 13) + 34) / 2, 22)
    W = sys_x0 + sys_w + akt_w
    H = sys_y0 + sys_h + 30
    # Akteure gleichmäßig über die Höhe je Seite
    apos = {}
    for sgn, x in ((-1, akt_w / 2), (1, sys_x0 + sys_w + akt_w / 2)):
        grp = [a for a in akteure if seite[a["id"]] == sgn]
        for i, a in enumerate(grp):
            y = sys_y0 + sys_h * (i + 1) / (len(grp) + 1)
            apos[a["id"]] = (x, y)

    def rand_ellipse(uid, zx, zy):
        x, y, rx, ry = pos[uid]
        dx, dy = zx - x, zy - y
        if dx == 0 and dy == 0:
            return x, y
        k = 1 / math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2)
        return x + dx * k, y + dy * k

    t = []
    st_name, st_ist, st_b = L.text(d.get("system", "System"))
    t.append(f'<rect x="{sys_x0}" y="{sys_y0}" width="{sys_w:.1f}" height="{sys_h:.1f}" rx="12" fill="none" stroke="{NAVY}" stroke-width="1.4"/>')
    t.append(f'<text x="{sys_x0+16}" y="{sys_y0+24}" font-size="14" fill="{NAVY}">{esc(st_name)}</text>')
    linien = []
    for b in ass:
        a_id, u_id = (b["von"], b["nach"]) if b["von"] in apos else (b["nach"], b["von"])
        ax, ay = apos[a_id]
        sx = ax + 22 * seite[a_id] * -1
        ex, ey = rand_ellipse(u_id, sx, ay - 6)
        linien.append(f'<line x1="{sx:.1f}" y1="{ay-6:.1f}" x2="{ex:.1f}" y2="{ey:.1f}" stroke="{NAVY}" stroke-width="1.3"/>')
    for b in paare:
        v, n = b["von"], b["nach"]
        if v not in pos or n not in pos:
            continue
        x1, y1 = rand_ellipse(v, pos[n][0], pos[n][1])
        x2, y2 = rand_ellipse(n, pos[v][0], pos[v][1])
        gestr = ' stroke-dasharray="6 4"' if b.get("art") != "generalisierung" else ""
        linien.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{NAVY}" stroke-width="1.3"{gestr}/>')
        lg = math.hypot(x2 - x1, y2 - y1) or 1
        ux, uy = (x2 - x1) / lg, (y2 - y1) / lg
        if b.get("art") == "generalisierung":
            linien.append(f'<polygon points="{x2:.1f},{y2:.1f} {x2-12*ux-6*uy:.1f},{y2-12*uy+6*ux:.1f} {x2-12*ux+6*uy:.1f},{y2-12*uy-6*ux:.1f}" fill="#fff" stroke="{NAVY}" stroke-width="1.3"/>')
        else:
            linien.append(f'<polyline points="{x2-10*ux-5*uy:.1f},{y2-10*uy+5*ux:.1f} {x2:.1f},{y2:.1f} {x2-10*ux+5*uy:.1f},{y2-10*uy-5*ux:.1f}" fill="none" stroke="{NAVY}" stroke-width="1.3"/>')
            lab, ist, bb_ = L.text(b.get("text", f"«{b['art']}»"))
            mx, my = (x1 + x2) / 2, (y1 + y2) / 2 - 7
            if ist:
                linien.append(luecken_feld(mx, my - 9, max(64, textbreite(lab, 11)), 16, bb_, f))
            else:
                linien.append(f'<text x="{mx:.1f}" y="{my:.1f}" text-anchor="middle" font-size="11" fill="{NAVY}" paint-order="stroke" stroke="#fff" stroke-width="3">{esc(lab)}</text>')
    t += linien
    for uid, (x, y, rx, ry) in pos.items():
        txt, ist, b_ = texte[uid]
        if ist:
            t.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx:.1f}" ry="{ry}" fill="#fff" stroke="{f["akzent"]}" stroke-width="1.4" stroke-dasharray="4 2.5"/>'
                     f'<text x="{x-rx+14:.1f}" y="{y-6:.1f}" font-size="9" font-weight="700" fill="{f["akzent"]}">{b_})</text>')
        else:
            t.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx:.1f}" ry="{ry}" fill="{f["toenung"]}" stroke="{NAVY}" stroke-width="1.4"/>'
                     f'<text x="{x:.1f}" y="{y+4.5:.1f}" text-anchor="middle" font-size="13" fill="{NAVY}">{esc(txt)}</text>')
    k = f'stroke="{NAVY}" stroke-width="1.6" fill="none"'
    for a in akteure:
        x, y = apos[a["id"]]
        name, ist, b_ = L.text(a["name"])
        t.append(f'<circle cx="{x:.1f}" cy="{y-30:.1f}" r="8" {k}/><line x1="{x:.1f}" y1="{y-22:.1f}" x2="{x:.1f}" y2="{y+6:.1f}" {k}/>'
                 f'<line x1="{x-16:.1f}" y1="{y-12:.1f}" x2="{x+16:.1f}" y2="{y-12:.1f}" {k}/>'
                 f'<polyline points="{x-13:.1f},{y+28:.1f} {x:.1f},{y+6:.1f} {x+13:.1f},{y+28:.1f}" {k}/>')
        if ist:
            t.append(luecken_feld(x, y + 44, max(90, textbreite(name, 12)), 18, b_, f))
        else:
            t.append(f'<text x="{x:.1f}" y="{y+46:.1f}" text-anchor="middle" font-size="12.5" fill="{NAVY}">{esc(name)}</text>')
    return svg_rahmen(W, max(H, max(p[1] for p in apos.values()) + 60), "".join(t), d.get("titel")), L.liste


def strichmaennchen(svg):
    """ersetzt die unsichtbaren Akteur-Kästen durch Strichmännchen (bbox aus dem Graphviz-SVG)."""
    def ersetze(m):
        g = m.group(0)
        pts = re.search(r'<polygon[^>]*points="([^"]+)"', g)
        if not pts:
            return g
        xy = [tuple(map(float, p.split(","))) for p in pts.group(1).split()]
        xs, ys = [p[0] for p in xy], [p[1] for p in xy]
        cx, y0, y1 = (min(xs) + max(xs)) / 2, min(ys), max(ys)
        h = y1 - y0
        r = h * 0.13
        k = f'stroke="{NAVY}" stroke-width="1.5" fill="none"'
        fig = (f'<circle cx="{cx:.1f}" cy="{y0+r+1:.1f}" r="{r:.1f}" {k}/>'
               f'<line x1="{cx:.1f}" y1="{y0+2*r+1:.1f}" x2="{cx:.1f}" y2="{y0+h*0.62:.1f}" {k}/>'
               f'<line x1="{cx-h*0.22:.1f}" y1="{y0+h*0.38:.1f}" x2="{cx+h*0.22:.1f}" y2="{y0+h*0.38:.1f}" {k}/>'
               f'<polyline points="{cx-h*0.18:.1f},{y1-2:.1f} {cx:.1f},{y0+h*0.62:.1f} {cx+h*0.18:.1f},{y1-2:.1f}" {k}/>')
        g = re.sub(r'<polygon[^>]*/>', fig, g, count=1)
        return g
    return re.sub(r'<g id="akteur_[^"]*".*?</g>', ersetze, svg, flags=re.S)


def baue_erm(d, derivat, luecke):
    """Chen-Notation: Entitäten (Rechteck), Beziehungen (Raute), Attribute (Ellipse, Schlüssel unterstrichen)."""
    f, L = farben(derivat), Luecken(luecke)
    d = json.loads(json.dumps(d))  # Kopie, _winkel nicht in die Vorlage schreiben
    z = dot_kopf(dict(d, richtung=d.get("richtung", "LR")), f)
    z[0] = z[0].replace("digraph G {", "graph G { layout=neato; mode=KK; overlap=true; sep=\"+12\"; splines=false; esep=\"+6\";")
    z[2] = z[2].replace("penwidth=1.3, arrowsize=0.8", "penwidth=1.3")
    z[0] = z[0].replace("splines=ortho; ", "")
    lang = d.get("kantenlaenge", 1.3)
    # Entitäten auf festem Raster (pos [spalte, zeile], Standard: alle in einer Reihe), Beziehungen genau
    # in der Mitte zwischen ihren Entitäten -> Entität–Beziehung immer waagerecht oder senkrecht.
    dx, dy = d.get("abstand_x", 2.7), d.get("abstand_y", 2.2)
    rpos = {}
    for i, e in enumerate(d["entitaeten"]):
        c, r = e.get("pos", [i, 0])
        rpos[e["name"].lstrip("?")] = (c * dx, -r * dy)
    for r in d.get("beziehungen", []):
        a, b = rpos[r["von"].lstrip("?")], rpos[r["nach"].lstrip("?")]
        if a[0] != b[0] and a[1] != b[1]:
            print(f"WARNUNG ERM {d.get('id')}: {r['von']} und {r['nach']} liegen weder in einer Zeile noch in einer Spalte "
                  f"– pos der Entitäten anpassen, sonst wird die Verbindung schräg.", file=sys.stderr)
    # belegte Richtungen je Knoten (Linien zu Beziehungen), Winkel in Grad, 0 = rechts, 90 = oben
    belegt = {}
    for r in d.get("beziehungen", []):
        a, b = rpos[r["von"].lstrip("?")], rpos[r["nach"].lstrip("?")]
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        rid = "rel_" + re.sub(r"\W", "_", r["name"])
        rpos[rid] = m
        for (nm, p_) in ((r["von"].lstrip("?"), a), (r["nach"].lstrip("?"), b)):
            w_ = round(math.degrees(math.atan2(m[1] - p_[1], m[0] - p_[0]))) % 360
            belegt.setdefault(nm, []).append(w_)
            belegt.setdefault(rid, []).append((w_ + 180) % 360)
    REIHE = [90, 270, 180, 0, 45, 135, 225, 315, 60, 120, 240, 300, 30, 150, 210, 330,
             75, 105, 255, 285, 15, 165, 195, 345]

    def winkel_fuer(nm, anzahl):
        frei, besetzt = [], list(belegt.get(nm, []))
        for w_ in REIHE:
            if len(frei) == anzahl:
                break
            stufe = 90 if w_ % 90 == 0 else 45 if w_ % 45 == 0 else 30 if w_ % 30 == 0 else 15
            if all(min(abs(w_ - b_), 360 - abs(w_ - b_)) >= stufe for b_ in besetzt):
                frei.append(w_)
                besetzt.append(w_)
        if len(frei) < anzahl:
            print(f"WARNUNG ERM {d.get('id')}: zu viele Attribute an {nm}", file=sys.stderr)
        return frei

    def attr_pos(nm, w_):
        x0, y0 = rpos[nm]
        r_ = d.get("attr_abstand", 1.35) * (1.0 if w_ % 90 == 0 else 1.15)
        return x0 + r_ * math.cos(math.radians(w_)), y0 + r_ * math.sin(math.radians(w_))

    for e in d["entitaeten"]:
        txt, ist = gv_text(e["name"], L)
        x, y = rpos[e["name"].lstrip("?")]
        e["_winkel"] = winkel_fuer(e["name"].lstrip("?"), len(e.get("attribute", [])))
        z.append(f'"{e["name"].lstrip("?")}" [pos="{x:.2f},{y:.2f}!", shape=box, style=filled, fillcolor="{f["toenung"]}", label="{gv_esc(txt)}", fontsize=13{luecke_attr(ist, f).replace("rounded,", "")}];')
        for j, a in enumerate(e.get("attribute", [])):
            schl = a.startswith("#")
            a = a.lstrip("#")
            t, ist2 = gv_text(a, L)
            lab = f"<<U>{html_esc(t)}</U>>" if schl and not ist2 else f'"{gv_esc(t)}"'
            aid = f'{e["name"].lstrip("?")}__a{j}'
            ax_, ay_ = attr_pos(e["name"].lstrip("?"), e["_winkel"][j % max(1, len(e["_winkel"]))])
            z.append(f'"{aid}" [pos="{ax_:.2f},{ay_:.2f}!", shape=ellipse, label={lab}, fontsize=11, height=0.3, margin="0.04,0.02"'
                     f'{", style=dashed, color=" + chr(34) + f["akzent"] + chr(34) if ist2 else ""}];')
            z.append(f'"{e["name"].lstrip("?")}" -- "{aid}" [len={lang*0.75}];')
    for r in d.get("beziehungen", []):
        txt, ist = gv_text(r["name"], L)
        rid = "rel_" + re.sub(r"\W", "_", r["name"])
        a, b = rpos[r["von"].lstrip("?")], rpos[r["nach"].lstrip("?")]
        z.append(f'"{rid}" [pos="{(a[0]+b[0])/2:.2f},{(a[1]+b[1])/2:.2f}!", shape=diamond, style=filled, fillcolor="white", label="{gv_esc(txt)}", fontsize=11, margin="0.02,0.02"'
                 f'{", style=dashed, color=" + chr(34) + f["akzent"] + chr(34) if ist else ""}];')
        rw = winkel_fuer(rid, len(r.get("attribute", [])))
        for j, a in enumerate(r.get("attribute", [])):
            t, _ = gv_text(a, L)
            ax_, ay_ = attr_pos(rid, rw[j % max(1, len(rw))])
            z.append(f'"{rid}__a{j}" [pos="{ax_:.2f},{ay_:.2f}!", shape=ellipse, label="{gv_esc(t)}", fontsize=11, height=0.3];')
            z.append(f'"{rid}" -- "{rid}__a{j}" [len={lang*0.7}];')
        for seite, kard in ((r["von"], r.get("kard_von", "")), (r["nach"], r.get("kard_nach", ""))):
            t, ist2 = gv_text(kard, L, 3) if kard else ("", False)
            if ist2:
                t = t.split(")")[0] + ") ___"
            p0, m0 = rpos[seite.lstrip("?")], rpos[rid]
            # waagerecht: Zahl über der Linie, senkrecht: rechts neben der Linie
            winkel = 28 if (m0[0] > p0[0] + 1e-6 or m0[1] < p0[1] - 1e-6) else -28
            z.append(f'"{seite.lstrip("?")}" -- "{rid}" [taillabel="{gv_esc(t)}", labeldistance=2.2, labelangle={winkel}, fontsize=13, '
                     f'fontcolor="{f["akzent"] if not ist2 else NAVY}", len={lang}];')
    z.append("}")
    return "\n".join(z), L.liste


def baue_sequenz(d, derivat, luecke):
    f, L = farben(derivat), Luecken(luecke)
    obj = d["objekte"]
    sp = d.get("spaltenbreite", 170)
    zh = d.get("zeilenhoehe", 34)
    x = {o["id"]: 20 + sp / 2 + i * sp for i, o in enumerate(obj)}
    kopf_h, oben = 30, 14
    n = len(d["nachrichten"])
    y_start = oben + kopf_h + 18
    y_end = y_start + n * zh + 16
    W, H = 40 + sp * len(obj), y_end + 14
    t = []
    for o in obj:
        name, ist, b = L.text(o.get("name", o["id"]))
        w = max(90, textbreite(name, 13) + 10)
        X = x[o["id"]]
        t.append(f'<line x1="{X}" y1="{oben+kopf_h}" x2="{X}" y2="{y_end}" stroke="{NAVY}" stroke-width="1.1" stroke-dasharray="5 4"/>')
        if ist:
            t.append(luecken_feld(X, oben + kopf_h / 2, w, kopf_h, b, f))
        else:
            t.append(f'<rect x="{X-w/2:.1f}" y="{oben}" width="{w:.1f}" height="{kopf_h}" fill="{f["toenung"]}" stroke="{NAVY}" stroke-width="1.4"/>'
                     f'<text x="{X}" y="{oben+kopf_h/2+4.5}" text-anchor="middle" font-size="13" text-decoration="underline" fill="{NAVY}">{esc(name)}</text>')
    yv = lambda i: y_start + i * zh + zh / 2
    for fr in d.get("fragmente", []):
        xs = [x[o] for o in fr.get("objekte", [o["id"] for o in obj])]
        x0, x1 = min(xs) - sp * 0.42, max(xs) + sp * 0.42
        y0, y1 = yv(fr["von"]) - zh * 0.62, yv(fr["bis"]) + zh * 0.45
        t.append(f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{x1-x0:.1f}" height="{y1-y0:.1f}" fill="none" stroke="{f["akzent"]}" stroke-width="1.2"/>'
                 f'<path d="M{x0:.1f},{y0+15:.1f} h34 l7,-7 v-8" fill="none" stroke="{f["akzent"]}" stroke-width="1.2"/>'
                 f'<text x="{x0+4:.1f}" y="{y0+11:.1f}" font-size="10.5" font-weight="700" fill="{f["akzent"]}">{esc(fr["art"])}</text>')
        for so in fr.get("sonst", []):  # Trennlinie im alt-Fragment: {"zeile": n, "text": "[else]"}
            ys = yv(so["zeile"]) - zh * 0.55
            t.append(f'<line x1="{x0:.1f}" y1="{ys:.1f}" x2="{x1:.1f}" y2="{ys:.1f}" stroke="{f["akzent"]}" stroke-width="1.1" stroke-dasharray="6 4"/>')
            if so.get("text"):
                st, ist2, b2 = L.text(so["text"])
                t.append(luecken_feld(x0 + 50, ys + 9, max(60, textbreite(st, 11)), 15, b2, f) if ist2 else
                         f'<text x="{x0+6:.1f}" y="{ys+12:.1f}" font-size="10.5" fill="{NAVY}">{esc(st)}</text>')
        if fr.get("text"):
            tt, ist, b = L.text(fr["text"])
            t.append(luecken_feld(x0 + 100, y0 + 9, max(70, textbreite(tt, 11)), 15, b, f) if ist else
                     f'<text x="{x0+48:.1f}" y="{y0+11:.1f}" font-size="10.5" fill="{NAVY}" paint-order="stroke" stroke="#fff" stroke-width="4">{esc(tt)}</text>')
    for a in d.get("aktiv", []):
        X = x[a[0]]
        t.append(f'<rect x="{X-5}" y="{yv(a[1])-6:.1f}" width="10" height="{yv(a[2])-yv(a[1])+12:.1f}" fill="#fff" stroke="{NAVY}" stroke-width="1.2"/>')
    for i, m in enumerate(d["nachrichten"]):
        if m.get("leer"):  # freie Zeile (z. B. Platz zum Ergänzen in Arbeiten)
            continue
        art = m.get("art", "sync")
        y = yv(i)
        x1, x2 = x[m["von"]], x[m["nach"]]
        txt, ist, b = L.text(m.get("text", ""))
        strich = ' stroke-dasharray="6 4"' if art == "antwort" else ""
        if x1 == x2:  # Selbstaufruf
            t.append(f'<polyline points="{x1+5},{y-8} {x1+45},{y-8} {x1+45},{y+6} {x1+9},{y+6}" fill="none" stroke="{NAVY}" stroke-width="1.3"/>'
                     f'<polygon points="{x1+5},{y+6} {x1+14},{y+2} {x1+14},{y+10}" fill="{NAVY}"/>')
            tx, anchor = x1 + 50, "start"
        else:
            r = 1 if x2 > x1 else -1
            xa, xe = x1 + 5 * r, x2 - 5 * r
            t.append(f'<line x1="{xa}" y1="{y}" x2="{xe}" y2="{y}" stroke="{NAVY}" stroke-width="1.3"{strich}/>')
            if art == "sync":
                t.append(f'<polygon points="{xe},{y} {xe-10*r},{y-4.5} {xe-10*r},{y+4.5}" fill="{NAVY}"/>')
            else:
                t.append(f'<polyline points="{xe-10*r},{y-5} {xe},{y} {xe-10*r},{y+5}" fill="none" stroke="{NAVY}" stroke-width="1.3"/>')
            tx, anchor = (x1 + x2) / 2, "middle"
        if ist:
            bw = max(70, textbreite(txt, 11.5))
            t.append(luecken_feld(tx + (bw / 2 if anchor == "start" else 0), y - 13, bw, 16, b, f))
        elif txt:
            t.append(f'<text x="{tx:.1f}" y="{y-5:.1f}" text-anchor="{anchor}" font-size="11.5" fill="{NAVY}" paint-order="stroke" stroke="#fff" stroke-width="3">{esc(txt)}</text>')
    return svg_rahmen(W, H, "".join(t), d.get("titel")), L.liste


def baue_vierfeld(d, derivat, luecke):
    """Vierfeldertafel: zeilen/spalten (Namen), werte [[a,b],[c,d]]; Summen automatisch; '??' = Lücke."""
    f, L = farben(derivat), Luecken(luecke)
    zn, sn = d.get("zeilen", ["A", "Ā"]), d.get("spalten", ["B", "B̄"])
    roh = d["werte"]
    def wert(v):
        return zahl(str(v).lstrip("?"))
    w = [[wert(v) for v in r] for r in roh]
    als_bruch = any("/" in str(v) for r in roh for v in r)
    fmt = lambda v: zeige(v, als_bruch) if (als_bruch or v.denominator != 1) else str(v.numerator)
    zs = [w[i][0] + w[i][1] for i in range(2)]
    ss = [w[0][j] + w[1][j] for j in range(2)]
    ges = sum(zs)
    lk = d.get("luecken_summen", {})
    gitter = [[d.get("ecke", ""), sn[0], sn[1], d.get("summe", "Summe")],
              [zn[0], roh[0][0], roh[0][1], ("??" if "z0" in lk else "") + fmt(zs[0])],
              [zn[1], roh[1][0], roh[1][1], ("??" if "z1" in lk else "") + fmt(zs[1])],
              [d.get("summe", "Summe"), ("??" if "s0" in lk else "") + fmt(ss[0]), ("??" if "s1" in lk else "") + fmt(ss[1]),
               ("??" if "g" in lk else "") + fmt(ges)]]
    # Zellbreite wächst mit dem längsten Text (fett in Kopfzeile/-spalte), damit nichts über die Zelle läuft
    cw = max(d.get("zellbreite", 92), *(textbreite(str(v).lstrip("?"), 13, i == 0 or j == 0) + 12
                                         for i, z in enumerate(gitter) for j, v in enumerate(z)))
    cw, ch = round(cw), 34
    t = []
    for i, zeile in enumerate(gitter):
        for j, v in enumerate(zeile):
            X, Y = 10 + j * cw, 10 + i * ch
            kopf = i == 0 or j == 0
            summe = i == 3 or j == 3
            fill = f["toenung"] if kopf else ("#f4f5f8" if summe else "#fff")
            t.append(f'<rect x="{X}" y="{Y}" width="{cw}" height="{ch}" fill="{fill}" stroke="{NAVY}" stroke-width="{1.6 if kopf else 1.1}"/>')
            if not kopf and not str(v).startswith("??"):
                v = fmt(wert(v)) if j < 3 and i < 3 else v
            txt, ist, b = L.text(v)
            if ist:
                t.append(luecken_feld(X + cw / 2, Y + ch / 2, cw - 12, ch - 10, b, f))
            else:
                t.append(f'<text x="{X+cw/2}" y="{Y+ch/2+4.5}" text-anchor="middle" font-size="13" '
                         f'font-weight="{700 if kopf else 400}" fill="{NAVY}">{esc(txt)}</text>')
    return svg_rahmen(20 + 4 * cw, 20 + 4 * ch, "".join(t), d.get("titel")), L.liste


def baue_saeulen(d, derivat, luecke):
    """Säulendiagramm / Histogramm (z. B. Wahrscheinlichkeitsverteilung): kategorien, werte, ymax."""
    f, L = farben(derivat), Luecken(luecke)
    kat, wer = d["kategorien"], d["werte"]
    vals = [float(zahl(str(v).lstrip("?"))) for v in wer]
    ymax = d.get("ymax", max(vals) * 1.15 or 1)
    sy = d.get("schritt", None) or (10 ** math.floor(math.log10(ymax))) / (2 if ymax / 10 ** math.floor(math.log10(ymax)) < 3 else 1)
    bw = d.get("saeulenbreite", 44)
    gap = 0 if d.get("histogramm") else 14
    H = d.get("hoehe_px", 220)
    links, unten, oben = 52, 34, 22
    W = links + len(kat) * (bw + gap) + 20
    py = lambda v: oben + H - v / ymax * H
    t = []
    k = 0
    while k * sy <= ymax + 1e-9:
        Y = py(k * sy)
        t.append(f'<line x1="{links}" y1="{Y:.1f}" x2="{W-10}" y2="{Y:.1f}" stroke="#d8dce6" stroke-width="0.7"/>'
                 f'<text x="{links-6}" y="{Y+3.5:.1f}" text-anchor="end" font-size="10.5" fill="{NAVY}">{zahl_de(k*sy, 3)}</text>')
        k += 1
    for i, (c, v, roh) in enumerate(zip(kat, vals, wer)):
        X = links + gap / 2 + i * (bw + gap)
        txt, ist, b = L.text(roh if str(roh).startswith("??") else zahl_de(v, 4))
        if ist:
            t.append(f'<rect x="{X:.1f}" y="{oben}" width="{bw}" height="{H}" fill="none" stroke="{f["akzent"]}" stroke-width="1" stroke-dasharray="3 3"/>')
            t.append(luecken_feld(X + bw / 2, oben + H - 14, bw - 4, 18, b, f))
        else:
            t.append(f'<rect x="{X:.1f}" y="{py(v):.1f}" width="{bw}" height="{oben+H-py(v):.1f}" fill="{f["toenung"]}" stroke="{f["akzent"]}" stroke-width="1.4"/>')
            if d.get("werte_zeigen", True):
                t.append(f'<text x="{X+bw/2:.1f}" y="{py(v)-4:.1f}" text-anchor="middle" font-size="10.5" fill="{NAVY}">{esc(txt)}</text>')
        t.append(f'<text x="{X+bw/2:.1f}" y="{oben+H+15}" text-anchor="middle" font-size="11.5" fill="{NAVY}">{esc(c)}</text>')
    t.append(f'<line x1="{links}" y1="{oben+H}" x2="{W-6}" y2="{oben+H}" stroke="{NAVY}" stroke-width="1.4"/>'
             f'<line x1="{links}" y1="{oben-8}" x2="{links}" y2="{oben+H}" stroke="{NAVY}" stroke-width="1.4"/>')
    if d.get("xname"):
        t.append(f'<text x="{W-8}" y="{oben+H+30}" text-anchor="end" font-size="12" font-style="italic" fill="{NAVY}">{esc(d["xname"])}</text>')
    if d.get("yname"):
        t.append(f'<text x="{links+6}" y="{oben-8}" font-size="12" font-style="italic" fill="{NAVY}">{esc(d["yname"])}</text>')
    return svg_rahmen(W, oben + H + unten + 6, "".join(t), d.get("titel")), L.liste


# ---------------------------------------------------------------- Steuerung
UML = {"aktivitaet": baue_aktivitaet, "zustand": baue_zustand, "klasse": baue_klasse,
       "usecase": baue_usecase, "erm": baue_erm}
EIGEN = {"baum": baue_baum, "graph": baue_graph, "sequenz": baue_sequenz,
         "vierfeld": baue_vierfeld, "saeulen": baue_saeulen}


def baue(d, derivat, luecke):
    """-> (svg, luecken, drawio|None)"""
    typ = d["typ"]
    Luecken.ziffern = d.get("kennzeichen") == "ziffern"
    Luecken.ohne = d.get("kennzeichen") == "ohne"
    if typ in EIGEN:
        svg, liste = EIGEN[typ](d, derivat, luecke)
        return svg, liste, None
    if typ in UML:
        dot, liste = UML[typ](d, derivat, luecke)
        f = farben(derivat)
        if typ == "usecase":
            svg = usecase_svg(d, f, luecke)[0]
        else:
            svg = akt_svg(dot, d, f) if typ in ("aktivitaet", "zustand") else dot_zu_svg(dot, f)
        return svg, liste, dot_zu_drawio(dot, typ, f)
    raise ValueError(f"Unbekannter Diagrammtyp: {typ}")


def hat_luecken(d):
    return "??" in json.dumps(d, ensure_ascii=False) or any(
        k.get("luecke") for k in d.get("kurven", []) + d.get("punkte", []) + d.get("tangenten", [])) or d.get("pfad_luecke")


def eindeutig(svg, praefix):
    ids = set(re.findall(r'id="([^"]+)"', svg))
    for i in sorted(ids, key=len, reverse=True):
        svg = svg.replace(f'id="{i}"', f'id="{praefix}{i}"').replace(f"url(#{i})", f"url(#{praefix}{i})") \
                 .replace(f'href="#{i}"', f'href="#{praefix}{i}"')
    return svg


def lade(pfad):
    with open(pfad, encoding="utf-8") as fh:
        daten = json.load(fh)
    if isinstance(daten, list):
        daten = {"diagramme": daten}
    return daten


def cmd_bauen(spec_pfad, ziel):
    daten = lade(spec_pfad)
    os.makedirs(ziel, exist_ok=True)
    derivat = daten.get("derivat")
    bericht = []
    for d in daten["diagramme"]:
        dv = d.get("derivat", derivat)
        fassungen = [("loesung", False, "lehrkraft" if d.get("loesung_rotstift", True) else dv)]
        if hat_luecken(d):
            fassungen.append(("luecke", True, dv))
        for name, luecke, farbe in fassungen:
            svg, liste, drawio = baue(d, farbe, luecke)
            basis = os.path.join(ziel, f'{d["id"]}{"_luecke" if luecke else ""}')
            open(basis + ".svg", "w", encoding="utf-8").write(svg)
            subprocess.run(["rsvg-convert", "-z", "2", "-b", "white", "-o", basis + ".png", basis + ".svg"], check=False)
            if drawio:
                open(basis + ".drawio", "w", encoding="utf-8").write(drawio)
            if luecke:
                json.dump(liste, open(basis.replace("_luecke", "") + "_luecken.json", "w", encoding="utf-8"),
                          ensure_ascii=False, indent=1)
            bericht.append(f"{os.path.basename(basis)}: svg png{' drawio' if drawio else ''}"
                           f"{f' · {len(liste)} Lücken' if luecke else ''}")
    print("\n".join(bericht))


def cmd_einsetzen(inhalt_pfad, spec_pfad, aus_pfad):
    inhalt = json.load(open(inhalt_pfad, encoding="utf-8"))
    daten = lade(spec_pfad)
    nach_id = {d["id"]: d for d in daten["diagramme"]}
    art = inhalt.get("art", "schueler")
    derivat = inhalt.get("derivat", daten.get("derivat"))
    zaehler = [0]

    def ersetze(m):
        attrs = dict(re.findall(r'(\w+)\s*=\s*["\']([^"\']*)["\']', m.group(1)))
        d = nach_id.get(attrs.get("id"))
        if not d:
            raise SystemExit(f"Diagramm '{attrs.get('id')}' nicht in {spec_pfad}")
        fassung = attrs.get("fassung") or ("luecke" if art == "schueler" and hat_luecken(d) else "loesung")
        farbe = "lehrkraft" if art == "lehrkraft" else d.get("derivat", derivat)
        svg, _, _ = baue(d, farbe, fassung == "luecke")
        zaehler[0] += 1
        svg = eindeutig(svg, f"d{zaehler[0]}_")
        svg = re.sub(r'<svg ([^>]*?)width="[^"]*"', r'<svg \1', svg, count=1)
        svg = re.sub(r'<svg ([^>]*?)height="[^"]*"', r'<svg \1', svg, count=1)
        hoehe = attrs.get("hoehe", "80")
        vb = re.search(r'viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"', svg)
        if vb:  # Schriftgröße im Druck abschätzen (Karte ca. 170 mm breit)
            W, H = float(vb.group(3)), float(vb.group(4))
            mm_je_einheit = min(float(hoehe) / H, float(attrs.get("breite", 170)) / W, 25.4 / 96 * 1.6)
            pt = 12 * mm_je_einheit / 25.4 * 72
            if pt < 8:
                print(f"WARNUNG {attrs.get('id')}: Schrift im Druck nur ca. {pt:.1f} pt – Diagramm allein auf "
                      f"eine Seite/Karte legen, hoehe erhöhen oder Diagramm verkleinern (weniger Knoten).", file=sys.stderr)
        svg = svg.replace("<svg ", f'<svg style="display:block;margin:2mm auto;max-width:100%;max-height:{hoehe}mm;width:auto;height:auto" ', 1)
        unter = attrs.get("unterschrift")
        cap = f"<figcaption style='font-size:9pt;text-align:center'>{esc(unter)}</figcaption>" if unter else ""
        return f"<figure class='diagramm' style='margin:0'>{svg}{cap}</figure>"

    def durch(o):
        if isinstance(o, dict):
            return {k: (re.sub(r"<diagramm\b([^>]*)/?>(?:</diagramm>)?", ersetze, v) if k == "html" and isinstance(v, str) else durch(v))
                    for k, v in o.items()}
        if isinstance(o, list):
            return [durch(v) for v in o]
        return o
    neu = durch(inhalt)
    json.dump(neu, open(aus_pfad, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{zaehler[0]} Diagramm(e) eingesetzt -> {aus_pfad}")


MODUL_ANFANG = "// GRAFIK-ANFANG"
MODUL_ENDE = "// GRAFIK-ENDE"


def cmd_modul(spec_pfad, modul_pfad):
    """Schreibt die Diagramme als SVG-Texte in ein LernApp-Modul (Block zwischen // GRAFIK-ANFANG und // GRAFIK-ENDE):
    const GRAFIK = { "<id>": "<svg …>", "<id>_luecke": "<svg …>" }. Beide Fassungen in den Farben des Derivats
    (die Lösung ist für Lernende, nicht Rotstift). Das SVG skaliert mit (höchstens 1,5-fache Originalbreite, damit die Schrift am großen Bildschirm lesbar bleibt)."""
    daten = lade(spec_pfad)
    derivat = daten.get("derivat")
    grafik = {}
    for d in daten["diagramme"]:
        dv = d.get("derivat", derivat)
        for luecke in ([False, True] if hat_luecken(d) else [False]):
            svg, _, _ = baue(d, dv, luecke)
            schluessel = d["id"] + ("_luecke" if luecke else "")
            svg = eindeutig(svg, schluessel + "_")
            breite = re.search(r'<svg [^>]*?width="([\d.]+)"', svg)
            svg = re.sub(r'<svg ([^>]*?)width="[^"]*"', r'<svg \1', svg, count=1)
            svg = re.sub(r'<svg ([^>]*?)height="[^"]*"', r'<svg \1', svg, count=1)
            stil = f'style="width:100%;max-width:{float(breite.group(1)) * 1.5:.0f}px;height:auto"' if breite else 'style="width:100%;height:auto"'
            svg = svg.replace("<svg ", f"<svg {stil} ", 1)
            if d.get("titel"):
                svg = svg.replace('role="img"', f'role="img" aria-label="{esc(d["titel"])}"', 1)
            grafik[schluessel] = svg
    text = open(modul_pfad, encoding="utf-8").read()
    a, e = text.find(MODUL_ANFANG), text.find(MODUL_ENDE)
    if a < 0 or e < a:
        raise SystemExit(f"{modul_pfad}: Marken {MODUL_ANFANG} … {MODUL_ENDE} fehlen")
    zeile = text.index("\n", a) + 1  # Kommentarzeile der Anfangsmarke bleibt
    block = "const GRAFIK = " + json.dumps(grafik, ensure_ascii=False, indent=1) + ";\n"
    text = text[:zeile] + block + text[e:]
    open(modul_pfad, "w", encoding="utf-8").write(text)
    print(f"{len(grafik)} Grafik(en) -> {modul_pfad}: " + ", ".join(grafik))


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) == 3 and a[0] == "bauen":
        cmd_bauen(a[1], a[2])
    elif len(a) == 4 and a[0] == "einsetzen":
        cmd_einsetzen(a[1], a[2], a[3])
    elif len(a) == 3 and a[0] == "modul":
        cmd_modul(a[1], a[2])
    else:
        print(__doc__)
        sys.exit(1)
