"""Gemeinsame Plakat-Bausteine für Druck (druck_bauen.py) und Word-Arbeiten:
Schriften (Antonio 700, Source Sans 3; per npm pack in den Cache F) und der Low-Poly-Streifen je Derivat."""
import os, subprocess
F = os.path.join(os.path.expanduser('~'), '.cache', 'kaimling-schriften')
def schriften():
    if os.path.exists(F + '/antonio/files/antonio-latin-700-normal.woff2'): return
    os.makedirs(F, exist_ok=True)
    for pkg, ziel in (('@fontsource/antonio', 'antonio'), ('@fontsource/source-sans-3', 'source')):
        t = subprocess.run(['npm', 'pack', pkg, '--silent'], cwd=F, capture_output=True, text=True, check=True).stdout.strip().splitlines()[-1]
        os.makedirs(f'{F}/{ziel}', exist_ok=True); subprocess.run(['tar', 'xzf', t, '-C', f'{F}/{ziel}', '--strip-components=1'], cwd=F, check=True)
# Farben je Derivat (Druck und Word-Arbeiten)
THEMES = {  # nur Farben der 37er-Palette (avatar-farben.json), außer „plakat“ (Farben des Plakats)
    'plakat': dict(f=None, h2='#e9466e', akz='#e9466e', badge='#1d284c', btxt='#ffffff', kbg='#1d284c', bg='#ffffff', lbg='#f3f4f8', mono=False),
    'terminal': dict(f=['#141020', '#1a453b', '#7bcf5c', '#0f2738', '#2e6a42', '#509b4b'], h2='#2e6a42', akz='#509b4b', badge='#141020', btxt='#7bcf5c', kbg='#1a453b', bg='#ffffff', lbg='#eef5e8', mono=True),
    'atelier': dict(f=['#26243a', '#7f3b86', '#41f3fc', '#4d2352', '#b45eb3', '#0f4da3', '#e38dd6'], h2='#7f3b86', akz='#b45eb3', badge='#4d2352', btxt='#ffffff', kbg='#7f3b86', bg='#ffffff', lbg='#f4ecf5', mono=False),
    'blaupause': dict(f=['#0f2738', '#0d2f6d', '#0f4da3', '#0e82ce', '#13b2f2', '#41f3fc'], h2='#0f4da3', akz='#0e82ce', badge='#0d2f6d', btxt='#41f3fc', kbg='#0f4da3', bg='#ffffff', lbg='#eaf2fb', mono=False),
    'werkstatt': dict(f=['#f7ac37', '#141020', '#4e5371', '#fbdf6b', '#393a56', '#67708b'], h2='#4e5371', akz='#f7ac37', badge='#393a56', btxt='#fbdf6b', kbg='#393a56', bg='#ffffff', lbg='#f2f2f5', mono=False),
    # Kollegium: helles Blau, deutlich anders als terminal (Grün) und blaupause (dunkle Blaupause); Blautöne der aktuellen Palette
    'kollegium': dict(f=['#0f4da3', '#0e82ce', '#13b2f2', '#41f3fc', '#dbe0e7'], h2='#0f4da3', akz='#0e82ce', badge='#0f4da3', btxt='#ffffff', kbg='#0f4da3', bg='#ffffff', lbg='#e6f3fb', mono=False),
    'lehrkraft': dict(f=['#781f2c', '#ed5259', '#f0d2af', '#c42c36', '#fe979b', '#e5ae78'], h2='#c42c36', akz='#c42c36', badge='#781f2c', btxt='#ffffff', kbg='#c42c36', bg='#fdf8f0', lbg='#f6ead6', mono=False),
}
# Low-Poly-Streifen wie der LernApp-Hintergrund:
# verrücktes Punktraster, Dreiecke mit Farbverlauf von links nach rechts + Zufallsstreuung, wenige Akzent-Dreiecke.
VERLAUF = {
    'plakat': (['#b0358f', '#d63d86', '#e9466e', '#ef7a4e', '#f29a3f', '#f5b04a'], []),
    'terminal': (['#141020', '#0f2738', '#1a453b', '#2e6a42', '#509b4b'], ['#7bcf5c']),
    'atelier': (['#26243a', '#4d2352', '#7f3b86', '#b45eb3', '#0f4da3'], ['#41f3fc', '#e38dd6']),
    'werkstatt': (['#141020', '#393a56', '#4e5371', '#67708b'], ['#f7ac37', '#fbdf6b']),
    'blaupause': (['#0f2738', '#0d2f6d', '#0f4da3', '#0e82ce', '#13b2f2'], ['#41f3fc', '#ffffff']),
    'kollegium': (['#0f4da3', '#0e82ce', '#13b2f2', '#41f3fc'], ['#ffffff', '#dbe0e7']),
    'lehrkraft': (['#781f2c', '#c42c36', '#ed5259', '#fe979b', '#e5ae78', '#f0d2af'], ['#f0d2af', '#781f2c']),
}
def _mische(a, b, t):
    x = [int(a[k:k + 2], 16) for k in (1, 3, 5)]; y = [int(b[k:k + 2], 16) for k in (1, 3, 5)]
    return '#' + ''.join(f'{round(u + (v - u) * t):02x}' for u, v in zip(x, y))
def _verlauf(st, t):
    t = max(0.0, min(1.0, t)); n = len(st) - 1; i = min(int(t * n), n - 1); return _mische(st[i], st[i + 1], t * n - i)
def low_poly(stops, akz, w=210.0, h=13.0, zelle=7.5, seed=20261126):
    import random
    R = random.Random(seed); nx = int(w / zelle) + 3; ny = 4; dy = h / (ny - 1); pt = []
    for j in range(ny):
        reihe = []
        for i in range(nx):
            x = (i - 1 + (R.random() - .5) * .8) * zelle
            y = 0.0 if j == 0 else h if j == ny - 1 else (j + (R.random() - .5) * .7) * dy
            reihe.append((round(x, 2), round(y, 2)))
        pt.append(reihe)
    out = []
    def dreieck(a, b, d):
        cx = (a[0] + b[0] + d[0]) / 3; cy = (a[1] + b[1] + d[1]) / 3
        col = _verlauf(stops, cx / w * .85 + cy / h * .15 + (R.random() - .5) * .16)
        if akz and R.random() < .06: col = R.choice(akz)
        out.append(f'<polygon points="{a[0]},{a[1]} {b[0]},{b[1]} {d[0]},{d[1]}" fill="{col}" stroke="{col}" stroke-width=".15"/>')
    for j in range(ny - 1):
        for i in range(nx - 1):
            a, b, d, e = pt[j][i], pt[j][i + 1], pt[j + 1][i], pt[j + 1][i + 1]
            if (i + j) % 2: dreieck(a, b, e); dreieck(a, e, d)
            else: dreieck(a, b, d); dreieck(b, e, d)
    return f'<svg class="streifen" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}" preserveAspectRatio="none">' + ''.join(out) + '</svg>'
