"""Druckmaterial im Schul-Plakatstil bauen: HTML + PDF.
Aufruf: python3 druck_bauen.py <kern-ordner> <inhalt.json> <ausgabe-ohne-endung> [--derivat terminal|blaupause|atelier|werkstatt|kollegium]
Farbwelt: Aufbau bleibt immer Plakatstil; Low-Poly-Streifen und Akzente kommen
  - bei art "schueler" aus dem Derivat des Bildungsgangs (wie die LernApp): terminal grün, atelier violett, werkstatt gelb/stahl, blaupause blau;
    ohne Derivat die Plakatfarben (Orange/Koralle/Pink);
  - bei art "lehrkraft" IMMER aus dem Lehrkraft-Theme „Rotstift“ (Rot-Rampe + Sand, roter Rand „LEHRKRAFT“), egal welche Klasse.
  Derivat per --derivat oder Feld "derivat" in inhalt.json.
Kollegiums-Derivat – derivat "kollegium" für Material an Kolleg:innen:
  art "schueler" (Standard) mit derivat "kollegium": helles Blau aus der Palette (THEMES/VERLAUF in plakat.py), farbiges Logo
  oben rechts im Kopf (falls in bilder.json), KEINE Figur, Fußzeile „<lehrkraft> · <schule> · Seite x/y“, kein Klassen-App-QR,
  keine Halbseiten-Regel (Fließtext und Tabellen wie im Lehrkraft-PDF). Mit art "lehrkraft" oder "pruefung" = Fehler. Muster: eigenes inhalt.json mit "derivat": "kollegium".
inhalt.json:
  {"art": "schueler" | "lehrkraft", "derivat": "terminal" | "blaupause" | "atelier" | "werkstatt" (optional),
   "kopf": "Klasse 11a · U3 · Mathematik · Zählstrategien",          # erscheint über jeder Seite klein
   "seiten": [{"badge": "Karten<br>A–E", "titel": "…", "unter": "Gebrauchshinweis …", "html": "<div class='raster'>…</div>"}]}
Bausteine für "html": <div class="raster"> (2 Spalten) mit <div class="karte"><span class="k">A</span><h2>…</h2>…</div>,
  <div class="karte voll"> (volle Breite), <table>, <p class="klein">, <div class="loesung"> (nur Lehrkraft).
Klassen-App: Feld "app": {"url": "https://schule.example/2026-27/hbi1-25-mat/"} setzt auf Seite 1
  oben rechts einen QR-Code „Klassen-App“ (neben ein vorhandenes Badge; zählt nicht als Block). QR aus kern/qr_bauen.py, mit OpenCV geprüft.
Halbseiten: Unter der Kopfzeile höchstens ZWEI Blöcke je Seite (Block = oberstes Element in "html",
  z. B. eine <div class='karte'> oder ein <div class='raster'>). Bei zwei Blöcken bekommt jeder genau die halbe freie Fläche, bei einem
  die ganze – so zeigt Beamer/iPad beim Heranzoomen nur eine Aufgabe. Passt ein Block nicht in seine Hälfte, bricht das Skript ab:
  dann den Block allein auf eine eigene Seite legen oder kürzen. Mehr als zwei Blöcke auf einer Schülerseite = Fehler.
Fest eingebaut: Low-Poly-Streifen (unregelmäßig wie der LernApp-Hintergrund), Badge, Navy-Linie mit Kerbe, Schriften Antonio/Source Sans 3, Logo rechts unten (falls in bilder.json),
Fußzeile links: Figur (falls in bilder.json) + „<lehrkraft> · <schule>“ (Felder "lehrkraft" und "schule" in inhalt.json) (+ „· Nur für die Lehrkraft“) + Seitenzahl.
Prüfungsakzent – art "pruefung" für Klassenarbeiten und Klausuren:
  Aufbau und Farbwelt wie art "schueler" (Derivat der Klasse), dazu fester Akzent „Signal-Orange“ #e57028/#f7ac37 in allen Klassen:
  orangefarbenes Band „KLASSENARBEIT|KLAUSUR · Klasse · Fach · Datum“ unter dem Streifen (Folgeseiten schmal), oranges Badge mit
  Gesamtpunktzahl, Kopfzeile Name/Dauer/Hilfsmittel/Punkte/Note bzw. Notenpunkte, Punktekästen mit orangem Rahmen. Keine Halbseiten-Regel.
  Feld "pruefung": {"typ": "Klassenarbeit"|"Klausur", "klasse", "fach", "datum", "dauer", "hilfsmittel", "punkte": 40, "notenart": "note"|"notenpunkte"}
    Voreinstellungen je Design: atelier → Klausur + TI-Nspire CX II CAS, sonst Klassenarbeit + normaler Taschenrechner; notenart "note".
  Bausteine zusätzlich: <span class="punkte">8 P</span> (im <h2> der Aufgabenkarte, rechts), <div class="linien" data-n="6"></div> (Schreiblinien),
    <div class="kasten" style="height:40mm"></div> (Antwortkasten), <div class="kariert" style="height:60mm"></div> (Kästchen 5 mm, für Rechnungen
    und Koordinatensysteme), <span class="luecke"></span> (kurze Schreiblinie im Text).
  Prüfungen: Summe aller .punkte muss pruefung.punkte ergeben; eine Aufgabenkarte darf nicht in den letzten 30 mm einer Seite beginnen
    (Aufgabenkopf nie allein am Seitenende) – sonst Abbruch mit Meldung. Läuft eine Aufgabe über eine Seite, auf der nächsten Seite eine Karte
    mit <h2>Aufgabe 2 (Fortsetzung)</h2> ohne Punkte anlegen. Anrede „Sie“. Muster: kern/druck/beispiel_pruefung.json.
Schriften: einmalig per npm pack geholt. PDF mit Playwright (Chromium).
Prüft nach dem Bauen jede Seite auf Überlauf (Inhalt höher als die Seite) und bricht dann mit Meldung ab."""
import sys, os, json, subprocess, html as H
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
k, inp, aus = sys.argv[1:4]
B = json.load(open(os.path.join(k, 'druck', 'bilder.json'), encoding='utf-8'))
BILD = lambda n, alt, kl='': f'<img{kl} src="{B[n]}" alt="{alt}">' if B.get(n) else ''  # Bild nur, wenn bilder.json es hat
I = json.load(open(inp, encoding='utf-8'))
from plakat import F, schriften, VERLAUF, low_poly, THEMES  # THEMES = Farben je Design
schriften()
args = sys.argv[4:]
der = args[args.index('--derivat') + 1] if '--derivat' in args else I.get('derivat')
lk = I.get('art') == 'lehrkraft'
pr = I.get('art') == 'pruefung'
kol = der == 'kollegium'
if kol and (lk or pr): sys.exit('KOLLEGIUM: derivat "kollegium" nur mit art "schueler" (Standard), nicht mit "lehrkraft" oder "pruefung".')
OR, OR2 = '#e57028', '#f7ac37'  # Prüfungsakzent „Signal-Orange“ (Palette), in allen Klassen gleich
if pr:
    import re as _re0
    P = dict(I.get('pruefung') or {})
    P.setdefault('typ', 'Klausur' if der == 'atelier' else 'Klassenarbeit')
    P.setdefault('hilfsmittel', 'TI-Nspire CX II CAS' if der == 'atelier' else 'normaler Taschenrechner')
    P.setdefault('notenart', 'note')
    for f in ('klasse', 'fach', 'datum', 'dauer', 'punkte'):
        if not P.get(f): sys.exit(f'PRÜFUNG: Feld pruefung.{f} fehlt.')
    _summe = sum(int(x) for s in I['seiten'] for x in _re0.findall(r'class="punkte">\s*(\d+)\s*P', s['html'].replace("'", '"')))
    if _summe != int(P['punkte']): sys.exit(f'PRÜFUNG: Punktekästen ergeben {_summe} P, pruefung.punkte ist {P["punkte"]} P.')
T = THEMES['lehrkraft' if lk else (der if der in THEMES else 'plakat')]
STREIFEN = low_poly(*VERLAUF['lehrkraft' if lk else (der if der in VERLAUF else 'plakat')])
MONO = "Consolas,'DejaVu Sans Mono',monospace"
CSS = f"""@font-face{{font-family:Antonio;font-weight:700;src:url(file://{F}/antonio/files/antonio-latin-700-normal.woff2)}}
@font-face{{font-family:Source;font-weight:400;src:url(file://{F}/source/files/source-sans-3-latin-400-normal.woff2)}}
@font-face{{font-family:Source;font-weight:700;src:url(file://{F}/source/files/source-sans-3-latin-700-normal.woff2)}}
@page{{size:A4;margin:0}}*{{box-sizing:border-box}}
body{{margin:0;font:11pt/1.35 Source,sans-serif;color:#1d284c}}
.seite{{background:{T['bg']}}}
.seite{{width:210mm;height:297mm;position:relative;padding:18mm 12mm 16mm;page-break-after:always;overflow:hidden}}
.inhalt{{max-height:263mm;overflow:hidden}}
.halb .inhalt{{height:263mm;max-height:263mm;display:flex;flex-direction:column}}
.halb .bloecke{{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:5mm}}
.halb .bloecke>*{{flex:1 1 0;min-height:0;overflow:hidden;margin:0!important}}
.halb .bloecke>.karte{{border-width:.6mm}}
.streifen{{position:absolute;top:0;left:0;width:210mm;height:13mm}}
.kopf{{font-size:8pt;color:#8a90a8;margin:0 0 2mm;letter-spacing:.03em}}
h1{{font:700 21pt/1 Antonio,sans-serif;text-transform:uppercase;margin:0 0 1mm;letter-spacing:.02em;max-width:160mm}}
.unter{{font-size:10pt;margin:0 0 3mm;max-width:160mm}}
h1+.linie{{margin-top:4.5mm}}
.linie{{height:0;border-top:1.2mm solid #1d284c;position:relative;margin:0 0 5mm}}
.linie:after{{content:"";position:absolute;left:30mm;top:-2.2mm;width:6mm;height:6mm;background:{T['bg']};border-left:1.2mm solid #1d284c;border-bottom:1.2mm solid #1d284c;transform:rotate(-45deg)}}
.badge{{position:absolute;right:12mm;top:15mm;width:22mm;height:22mm;border-radius:50%;background:{T['badge']};color:{T['btxt']};font:700 10pt/1.05 {MONO if T['mono'] else 'Antonio,sans-serif'};text-transform:uppercase;display:flex;align-items:center;justify-content:center;text-align:center;transform:rotate(-8deg)}}
.raster{{display:grid;grid-template-columns:1fr 1fr;gap:3mm}}
.karte{{border:.5mm dashed #1d284c;border-radius:3mm;padding:3.5mm 5mm;position:relative;font-size:10pt;margin-bottom:3mm}}
.raster .karte{{margin-bottom:0}}
.karte h2{{font:700 15pt/1 Antonio,sans-serif;text-transform:uppercase;margin:0 0 2mm;color:{T['h2']}}}
.karte .k{{float:right;margin:0 0 2mm 3mm;width:11mm;height:11mm;border-radius:50%;background:{T['kbg']};color:#fff;font:700 13pt/11mm {MONO if T['mono'] else 'Antonio'};text-align:center}}
.karte ol,.karte ul{{margin:1mm 0 0;padding-left:5mm}}.karte p{{margin:1.5mm 0}}
.loesung{{background:{T['lbg']};border-left:1.2mm solid {T['akz']};padding:2mm 3mm;margin:2mm 0}}
.klein{{font-size:9pt;color:#4a5272}}
table{{border-collapse:collapse;width:100%;margin:2mm 0}}td,th{{border:.3mm solid #1d284c;padding:1.6mm 2mm;vertical-align:top;text-align:left}}
th{{font:700 10pt Source,sans-serif;background:{T['lbg']}}}
.kopf{{font-family:{MONO if T['mono'] else 'inherit'}}}
.rand{{position:absolute;left:0;top:13mm;bottom:0;width:5mm;background:{T['akz']};color:#fff;font:700 8pt/5mm Antonio,sans-serif;letter-spacing:.3em;writing-mode:vertical-rl;transform:rotate(180deg);text-align:center}}
.logo{{position:absolute;right:12mm;bottom:3.5mm;height:9mm}}
.fuss{{position:absolute;left:12mm;bottom:4mm;display:flex;align-items:center;gap:2mm;font-size:8pt;color:#8a90a8;max-width:140mm}}
.fuss img{{height:7mm;image-rendering:pixelated}}
.appqr{{position:absolute;right:12mm;top:14mm;width:24mm;text-align:center;font:700 7.5pt/1.1 Source,sans-serif;color:#1d284c}}
.appqr svg{{display:block;width:24mm;height:24mm;margin-bottom:.8mm}}
.mitbadge .appqr{{right:37mm}}.mitbadge h1,.mitbadge .unter{{max-width:132mm}}"""
if kol:
    CSS += """
.kopflogo{position:absolute;right:12mm;top:16mm;height:15mm}
.seite.kol .badge{right:50mm}.seite.kol h1,.seite.kol .unter{max-width:128mm}
.seite.kol .fuss{left:12mm}"""
if pr:
    CSS += f"""
.band{{position:absolute;top:13mm;left:0;width:210mm;height:10mm;background:{OR};border-bottom:1.2mm solid {OR2};color:#fff;font:700 14pt/10mm Antonio,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding-left:12mm;white-space:nowrap;overflow:hidden}}
.band.schmal{{height:6.5mm;font-size:9pt;line-height:6.5mm;border-bottom-width:.8mm}}
.seite.p1{{padding-top:29mm}}.seite.p1 .inhalt{{max-height:252mm}}
.seite.pf{{padding-top:24mm}}.seite.pf .inhalt{{max-height:257mm}}
.badge.pr{{top:27mm;background:{OR};color:#fff;font:700 15pt/1 Antonio,sans-serif}}.badge.pr small{{display:block;font-size:8pt;margin-top:.6mm;letter-spacing:.08em}}
.pkopf{{width:160mm;margin:1mm 0 3mm;font-size:10pt}}.pkopf td{{border:none;border-bottom:.3mm solid #1d284c;padding:2.2mm 1.5mm 1mm}}
.pkopf b{{font-weight:700;margin-right:1.5mm}}
.karte.aufgabe,.seite.pr .karte{{border-style:solid;border-width:.5mm}}
.karte h2 .punkte{{float:right;border:.7mm solid {OR};border-radius:1.5mm;color:#1d284c;font:700 11pt/1 Antonio,sans-serif;padding:1.2mm 2.4mm;margin:-1mm 0 0 3mm;letter-spacing:.04em}}
.karte h2 .punkte:before{{content:"[ "}}.karte h2 .punkte:after{{content:" ]"}}
.linien{{background:repeating-linear-gradient(to bottom,transparent 0,transparent calc(8mm - .3mm),#1d284c calc(8mm - .3mm),#1d284c 8mm);margin:2mm 0}}
.kasten{{border:.4mm solid #1d284c;border-radius:1.5mm;margin:2mm 0}}
.kariert{{border:.3mm solid #1d284c;margin:2mm 0;background-image:linear-gradient(#c5c9d8 .15mm,transparent .15mm),linear-gradient(90deg,#c5c9d8 .15mm,transparent .15mm);background-size:5mm 5mm}}
.luecke{{display:inline-block;min-width:28mm;border-bottom:.3mm solid #1d284c;height:1em;vertical-align:baseline}}"""
n = len(I['seiten']); seiten = []
APPQR = ''
if I.get('app') and not lk and not pr and not kol:
    from qr_bauen import qr_svg
    APPQR = f'<div class="appqr">{qr_svg(I["app"]["url"])}Klassen-App<br>scannen</div>'
for i, s in enumerate(I['seiten'], 1):
    fuss = ' · '.join(x for x in (I.get('lehrkraft', ''), I.get('schule', ''), 'Nur für die Lehrkraft' if lk else '', f'Seite {i}/{n}') if x)
    halb = not lk and not pr and not kol
    if pr:
        import re as _re1
        s = dict(s)
        s['html'] = _re1.sub(r'<div class=["\']linien["\'] data-n=["\'](\d+)["\']\s*>', lambda m: f'<div class="linien" style="height:{int(m.group(1)) * 8}mm">', s['html'])
        typ = H.escape(P['typ']).upper(); kl = H.escape(P['klasse'])
        if i == 1:
            band = f'<div class="band">{typ} · {kl} · {H.escape(P["fach"])} · {H.escape(P["datum"])}</div>'
            badge = f'<div class="badge pr"><span>{P["punkte"]}<small>PUNKTE</small></span></div>'
            np = P['notenart'] == 'notenpunkte'
            pkopf = (f'<table class="pkopf"><tr><td colspan="2"><b>Name:</b></td><td><b>Datum:</b> {H.escape(P["datum"])}</td></tr>'
                     f'<tr><td><b>Dauer:</b> {H.escape(P["dauer"])}</td><td colspan="2"><b>Hilfsmittel:</b> {H.escape(P["hilfsmittel"])}</td></tr>'
                     f'<tr><td colspan="2"><b>Erreichte Punkte:</b> ______ / {P["punkte"]} P</td><td><b>{"Notenpunkte" if np else "Note"}:</b></td></tr></table>')
            seiten.append(f'''<div class="seite pr p1">{STREIFEN}{band}{badge}<div class="inhalt">
<h1>{s['titel']}</h1>{f'<p class="unter">{s["unter"]}</p>' if s.get('unter') else ''}{pkopf}<div class="linie"></div>
{s['html']}</div>
<div class="fuss">{BILD('figur', 'Figur')}<span>{fuss}</span></div>{BILD('logo', 'Logo', ' class="logo"')}</div>''')
        else:
            band = f'<div class="band schmal">{kl} · {H.escape(P["typ"]).upper()} · {H.escape(P["fach"])}</div>'
            kopf = (f'<h1>{s["titel"]}</h1>' + (f'<p class="unter">{s["unter"]}</p>' if s.get('unter') else '') + '<div class="linie"></div>') if s.get('titel') else ''
            seiten.append(f'''<div class="seite pr pf">{STREIFEN}{band}<div class="inhalt">
{kopf}{s['html']}</div>
<div class="fuss">{BILD('figur', 'Figur')}<span>{fuss}</span></div>{BILD('logo', 'Logo', ' class="logo"')}</div>''')
        continue
    if halb:
        import re as _re
        from html.parser import HTMLParser
        class _Z(HTMLParser):
            def __init__(z): super().__init__(); z.t = 0; z.n = 0
            def handle_starttag(z, tag, at):
                if tag in ('br', 'img', 'hr', 'input', 'meta'): return
                if z.t == 0: z.n += 1
                z.t += 1
            def handle_endtag(z, tag):
                if tag in ('br', 'img', 'hr', 'input', 'meta'): return
                z.t -= 1
        _z = _Z(); _z.feed(s['html'])
        if _z.n > 2: sys.exit(f'HALBSEITEN-REGEL: Schülerseite {i} hat {_z.n} Blöcke, höchstens 2 erlaubt. Auf mehr Seiten verteilen.')
    qr1 = APPQR if i == 1 else ''
    if kol:
        seiten.append(f'''<div class="seite kol">{STREIFEN}{BILD('logo_farbe', 'Logo', ' class="kopflogo"')}{f'<div class="badge">{s["badge"]}</div>' if s.get('badge') else ''}<div class="inhalt">
<p class="kopf">{H.escape(I.get('kopf', ''))}</p><h1>{s['titel']}</h1>{f'<p class="unter">{s["unter"]}</p>' if s.get('unter') else ''}<div class="linie"></div>
{s['html']}</div>
<div class="fuss"><span>{fuss}</span></div></div>''')
        continue
    seiten.append(f'''<div class="seite{' halb' if halb else ''}{' mitbadge' if qr1 and s.get('badge') else ''}">{STREIFEN}{qr1}{'<div class="rand">LEHRKRAFT · NICHT AUSTEILEN</div>' if lk else ''}{f'<div class="badge">{s["badge"]}</div>' if s.get('badge') else ''}<div class="inhalt">
<p class="kopf">{H.escape(I.get('kopf', ''))}</p><h1>{s['titel']}</h1>{f'<p class="unter">{s["unter"]}</p>' if s.get('unter') else ''}<div class="linie"></div>
{('<div class="bloecke">' + s['html'] + '</div>') if halb else s['html']}</div>
<div class="fuss">{BILD('figur', 'Figur')}<span>{fuss}</span></div>{BILD('logo', 'Logo', ' class="logo"')}</div>''')
doc = f'<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><style>{CSS}</style></head><body>{"".join(seiten)}</body></html>'
open(aus + '.html', 'w', encoding='utf-8').write(doc)
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.goto('file://' + os.path.abspath(aus + '.html')); pg.wait_for_timeout(300)
    zu_lang = pg.evaluate("[...document.querySelectorAll('.inhalt')].map((e,i)=>e.scrollHeight>e.clientHeight+2?i+1:0).filter(x=>x)")
    zu_lang_block = pg.evaluate("[...document.querySelectorAll('.seite')].flatMap((p,i)=>[...p.querySelectorAll('.bloecke>*')].map((b,k)=>b.scrollHeight>b.clientHeight+2?`Seite ${i+1} Block ${k+1}`:'')).filter(x=>x)")
    kopf_allein = pg.evaluate("""[...document.querySelectorAll('.seite.pr')].flatMap((p,i)=>{const r=p.getBoundingClientRect(), mm=r.width/210, unten=r.bottom-16*mm;
      return [...p.querySelectorAll('.inhalt > .karte')].map(k=>unten-k.getBoundingClientRect().top<30*mm?`Seite ${i+1}: Aufgabe „${((k.querySelector('h2')||{}).firstChild||{}).textContent||'?'}“`:'')}).filter(x=>x)""") if pr else []
    pg.pdf(path=aus + '.pdf', format='A4', print_background=True, prefer_css_page_size=True)
    for i in range(n):
        pg.set_viewport_size({'width': 794, 'height': 1123}); pg.evaluate(f"document.querySelectorAll('.seite')[{i}].scrollIntoView()")
        pg.locator('.seite').nth(i).screenshot(path=f'{aus}_S{i+1}.png')
    b.close()
if zu_lang_block: sys.exit('HALBSEITEN-ÜBERLAUF: ' + ', '.join(zu_lang_block) + ' passt nicht in seine Hälfte: Block allein auf eine eigene Seite legen oder kürzen.')
if kopf_allein: sys.exit('AUFGABENKOPF AM SEITENENDE: ' + ', '.join(kopf_allein) + ' beginnt in den letzten 30 mm. Aufgabe auf die nächste Seite legen.')
if zu_lang: sys.exit(f'ÜBERLAUF auf Seite {zu_lang}: Inhalt kürzen oder auf eine neue Seite verteilen.')
print(aus + '.pdf', n, 'Seiten; Screenshots', aus + '_S*.png')
