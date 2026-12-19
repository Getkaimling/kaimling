"""Baut eine kAImling-LernApp aus dem Kern (core.css, assets.js mit der Figur, core.js, collection.js) und eigenen Modulen.
Aufruf: python3 bauen.py <kern-ordner> <modules.js> <ausgabe.html> <app-id> <kurz> <untertitel> [tag.css] [--derivat terminal|blaupause|atelier|werkstatt]
Derivat: nimmt themes/<d>.css, themes/<d>.json und collections/<d>.js statt collection.js.
Die Funktion lernapp_html() nutzt auch pwa_bauen.py (Klassen-App), damit beide Apps dasselbe Gerüst haben."""
import sys, os, json


def lernapp_html(k, modules_js, app, kurz, unter, extra='', der=None, schema=1, app_version='0.1.0',
                 kopf='', vor_start='', nach_start='', start_extra=None):
    """HTML der LernApp. kopf = zusätzliche <head>-Zeilen, vor_start/nach_start = zusätzliche Skripte,
    start_extra = weitere Felder für PM.start (dict)."""
    r = lambda n: open(os.path.join(k, n), encoding='utf-8').read()
    cfg = json.loads(r(f'themes/{der}.json')) if der else {}
    extra = (r(f'themes/{der}.css') + '\n' if der else '') + extra
    coll = r(f'collections/{der}.js') if der and os.path.isfile(os.path.join(k, f'collections/{der}.js')) else r('collection.js')
    hg = ', hintergrund: ' + json.dumps(cfg['hintergrund']) if 'hintergrund' in cfg else ''
    titel = cfg.get('titel', 'Lernen mit kAImling')
    hinweis = cfg.get('sammelbuchHinweis', 'Gesammelt werden süße Fantasiewesen. Die Bilder sind vorläufig und werden noch ersetzt.')
    zusatz = ''.join(f', {s}: {json.dumps(w, ensure_ascii=False)}' for s, w in (start_extra or {}).items())
    return f'''<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#26243a">
<title>{titel} – {kurz}</title>
{kopf}<style id="core-css">
{r('core.css')}</style>
<style id="tag-css">
{extra}</style>
</head>
<body>
{r('noscript.html')}
<script id="assets">
{r('assets.js')}</script>
<script id="core">
{r('core.js')}</script>
<script id="collection">
{coll}</script>
<script id="modules">
{modules_js}</script>
{vor_start}<script id="start">
PM.start({{ app: '{app}', kurz: '{kurz}', schema: {int(schema)}, appVersion: '{app_version}', titel: {json.dumps(titel)}, untertitel: {json.dumps(unter)}, sammelbuchHinweis: {json.dumps(hinweis)}{hg}{zusatz} }});
</script>
{nach_start}</body>
</html>
'''


if __name__ == '__main__':
    der = None
    if '--derivat' in sys.argv:
        i = sys.argv.index('--derivat'); der = sys.argv[i + 1]; del sys.argv[i:i + 2]
    k, mod, out, app, kurz, unter = sys.argv[1:7]
    extra = open(sys.argv[7]).read() if len(sys.argv) > 7 else ''
    html = lernapp_html(k, open(mod, encoding='utf-8').read(), app, kurz, unter, extra, der)
    open(out, 'w', encoding='utf-8').write(html)
    print(out, len(html.encode()))
