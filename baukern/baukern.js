// baukern.js – baut aus einem gelesenen kAImling-Block (block_lesen.js) die LehrerApp, die LernApp und die
// Druckseiten als je EINE HTML-Datei, und zwar mit dem kAImling-Kern (werkzeuge/kaimling/neu/kern,
// im kAImling-Repo kern/). Damit sehen die Dateien aus und verhalten sich wie die Klassen-Apps, aus denen der Kern stammt:
//   LernApp   = lernapp_html() aus kern/bauen.py (core.css, Theme, core.js, ein Modul mit „Im Unterricht“),
//   LehrerApp = app() aus kern/lehrkraft_bauen.py (Gerüst „Rotstift“, lehrerapp.js, Beamer-Fenster im Klassen-Design),
//   Druck     = druck_bauen.py + plakat.py (Plakatstil, Low-Poly-Streifen, Antonio/Source Sans 3, Halbseiten-Regel).
// Läuft im Browser (window.kaimlingBaukern, Kern als window.kaimlingKernPaket davor eingebettet) und in Node
// (require; liest den Kern aus ../kern bzw. werkzeuge/kaimling/neu/kern). Keine Pakete, kein Netz, keine KI.
// Regeln: Die LernApp enthält das Feld „Lösung“ nur, wenn die Lehrkraft es ausdrücklich einschaltet (opt.loesungen);
// in LernApp und LehrerApp steckt keine KI und nichts, was nachlädt oder sendet.
(function (global) {
  'use strict';

  const VERSION = '0.3.1';

  // ---------- Kern holen ----------
  let PAKET = null;
  function paket() {
    if (PAKET) return PAKET;
    if (global && global.kaimlingKernPaket) return (PAKET = global.kaimlingKernPaket);
    if (typeof require !== 'function') throw new Error('Kern fehlt: kaimlingKernPaket nicht eingebettet');
    const fs = require('fs'), path = require('path');
    const orte = [path.join(__dirname, '..', 'kern'), path.join(__dirname, '..', '..', '..', '..', 'werkzeuge', 'kaimling', 'neu', 'kern')];
    const kern = orte.find((o) => fs.existsSync(path.join(o, 'core.js')));
    if (!kern) throw new Error('Kern nicht gefunden (gesucht: ' + orte.join(', ') + ')');
    PAKET = kernPaketAusOrdner(kern);
    return PAKET;
  }
  // Liest die Kern-Dateien, die der Baukern braucht (auch von bauen.js genutzt, um sie in die Bauseite einzubetten).
  function kernPaketAusOrdner(kern) {
    const fs = require('fs'), path = require('path');
    const lies = (n) => fs.readFileSync(path.join(kern, n), 'utf8');
    const themes = {};
    THEME_IDS.forEach((id) => { themes[id] = { css: lies('themes/' + id + '.css'), json: JSON.parse(lies('themes/' + id + '.json')) }; });
    return { coreJs: lies('core.js'), coreCss: lies('core.css'), noscript: lies('noscript.html'), assetsJs: lies('assets.js'),
      geruest: lies('lehrkraft/geruest.html'), lehrerappJs: lies('lehrkraft/lehrerapp.js'), themes };
  }

  // ---------- Designs = die vier Derivate des Kerns ----------
  const THEME_IDS = ['terminal', 'blaupause', 'atelier', 'werkstatt'];
  const DESIGNS = {
    terminal: { name: 'Terminal', kurz: 'Dunkel mit Grün, Schrift wie im Code-Editor' },
    blaupause: { name: 'Blaupause', kurz: 'Tiefes Blau wie eine technische Zeichnung' },
    atelier: { name: 'Atelier', kurz: 'Violett und Türkis, verspielter' },
    werkstatt: { name: 'Werkstatt', kurz: 'Stahlgrau mit Signalgelb' },
  };
  const STANDARD = 'terminal';
  const FARBEN = [
    { id: 'gruen', name: 'Grün', hex: '#2e7d4f' }, { id: 'petrol', name: 'Petrol', hex: '#0f7c86' },
    { id: 'blau', name: 'Blau', hex: '#1f5fbf' }, { id: 'violett', name: 'Violett', hex: '#6b3fb0' },
    { id: 'beere', name: 'Beere', hex: '#b0306a' }, { id: 'rot', name: 'Ziegel', hex: '#c0462a' },
    { id: 'senf', name: 'Senf', hex: '#c09012' }, { id: 'schiefer', name: 'Schiefer', hex: '#4a5d70' },
  ];

  // ---------- kleine Helfer ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  // Freitext aus dem Block → HTML: Absätze, eingerückte Zeilen als Code, `code` und **fett**
  function html(s) {
    const t = String(s == null ? '' : s).replace(/\r/g, '').trim();
    if (!t) return '';
    return t.split(/\n{2,}/).map((b) => {
      if (/^( {2,}|\t)/m.test(b) && b.includes('\n')) return '<pre>' + esc(b) + '</pre>';
      const z = b.split('\n');
      if (z.length > 1 && z.every((x) => /^\s*([-•*]|\d+[.)])\s+/.test(x))) {
        const ol = /^\s*\d/.test(z[0]);
        return (ol ? '<ol>' : '<ul>') + z.map((x) => '<li>' + inline(x.replace(/^\s*([-•*]|\d+[.)])\s+/, '')) + '</li>').join('') + (ol ? '</ol>' : '</ul>');
      }
      return '<p>' + z.map(inline).join('<br>') + '</p>';
    }).join('');
  }
  // Zeile → HTML: `code` bleibt roh, sonst Formelsatz, dann **fett**
  function inline(s) {
    return String(s == null ? '' : s).split(/(`[^`\n]+`)/).map((t, i) => (i % 2 ? '<code>' + esc(t.slice(1, -1)) + '</code>' : formelHtml(t)))
      .join('').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  }

  // ---------- Formelsatz ohne Bibliothek (eine Quelle für LernApp, LehrerApp, Beamer, Druck und Word) ----------
  // Einfache Schreibweise wie in der Startnachricht: x^2, x^(n-1), x_1, x_(max), sqrt(x), √x, (Zähler)/(Nenner).
  // Dazu die LaTeX-Befehle, die KIs gern von sich aus schreiben ($…$, \frac, \sqrt, \cdot, ^{…}, griechische Buchstaben).
  // formel() liefert Knoten { t: text | hoch | tief | bruch | wurzel }, formelHtml() und wFormel() zeichnen sie.
  const LATEX = { cdot: '·', times: '×', div: ':', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠', approx: '≈',
    infty: '∞', to: '→', rightarrow: '→', Rightarrow: '⇒', Leftrightarrow: '⇔', leftarrow: '←', cdots: '⋯', ldots: '…', dots: '…', degree: '°',
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ',
    phi: 'φ', varphi: 'φ', omega: 'ω', Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω', Pi: 'Π', Phi: 'Φ', in: '∈', notin: '∉', cup: '∪', cap: '∩', subset: '⊂',
    subseteq: '⊆', emptyset: '∅', mathbb: '', percent: '%', sum: 'Σ', prod: 'Π', int: '∫', sin: 'sin', cos: 'cos', tan: 'tan', ln: 'ln', log: 'log', lim: 'lim',
    ',': ' ', ';': ' ', ':': ' ', '!': '', ' ': ' ', quad: ' ', qquad: ' ', '{': '{', '}': '}', '%': '%', '$': '$', '_': '_', '&': '&', '#': '#' };
  const FORMEL_BASIS = /[A-Za-z0-9′'')\]}α-ωΑ-Ω]$/;
  function klammerEnde(s, i, auf, zu) { // s[i] === auf → Index der passenden schließenden Klammer oder -1
    for (let n = 0, j = i; j < s.length; j++) { if (s[j] === auf) n++; else if (s[j] === zu && --n === 0) return j; }
    return -1;
  }
  function formel(s, latex) {
    s = String(s == null ? '' : s);
    const out = []; let buf = '';
    const text = (x) => { buf += x; };
    const knoten = (k) => { if (buf) out.push({ t: 'text', s: buf }); buf = ''; out.push(k); };
    const gruppe = (i) => { // Argument ab i: {…}, sonst ein Zeichen; liefert [inhalt, neues i]
      while (s[i] === ' ') i++;
      if (s[i] === '{') { const j = klammerEnde(s, i, '{', '}'); if (j > 0) return [s.slice(i + 1, j), j + 1]; }
      if (s[i] === '\\') { const m = /^\\([A-Za-z]+|.)/.exec(s.slice(i)); if (m) return [m[0], i + m[0].length]; }
      return [s[i] || '', i + 1];
    };
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (!latex) { // LaTeX-Abschnitte $…$, $$…$$, \(…\)
        const m = /^(\$\$([^$]+)\$\$|\$([^$\n]+?)\$|\\\((.+?)\\\))/.exec(s.slice(i));
        if (m && /\\|\^|_|\{/.test(m[2] || m[3] || m[4])) { knoten({ t: 'liste', k: formel(m[2] || m[3] || m[4], true) }); i += m[0].length; continue; }
      }
      if (latex && c === '\\') {
        const m = /^\\([A-Za-z]+|.)/.exec(s.slice(i)); if (!m) { i++; continue; }
        const name = m[1]; i += m[0].length;
        if (/^[dt]?frac$/.test(name)) { const [a, j] = gruppe(i); const [b, k] = gruppe(j); knoten({ t: 'bruch', z: formel(a, true), n: formel(b, true) }); i = k; continue; }
        if (name === 'sqrt') {
          let wo = '';
          if (s[i] === '[') { const j = s.indexOf(']', i); if (j > 0) { wo = s.slice(i + 1, j); i = j + 1; } }
          const [a, j] = gruppe(i); knoten({ t: 'wurzel', x: formel(a, true), wo }); i = j; continue;
        }
        if (/^(text|textrm|mathrm|mathbf|mathit|operatorname|boldsymbol|mathbb)$/.test(name)) { const [a, j] = gruppe(i); knoten({ t: 'liste', k: formel(a, true) }); i = j; continue; }
        if (name === 'left' || name === 'right' || name === 'big' || name === 'Big') { if (s[i] === '.') i++; continue; }
        text(Object.prototype.hasOwnProperty.call(LATEX, name) ? LATEX[name] : name); continue;
      }
      if (latex && (c === '{' || c === '}')) { i++; continue; }
      if ((c === '^' || c === '_') && (latex || FORMEL_BASIS.test(buf) || (!buf && out.length))) {
        const t = c === '^' ? 'hoch' : 'tief'; let inhalt = null, j = i + 1;
        if (s[j] === '{') { const e = klammerEnde(s, j, '{', '}'); if (e > 0) { inhalt = s.slice(j + 1, e); j = e + 1; } }
        else if (s[j] === '(' && !latex) { const e = klammerEnde(s, j, '(', ')'); if (e > 0) { inhalt = s.slice(j + 1, e); j = e + 1; } }
        else if (latex) { const [a, e] = gruppe(j); inhalt = a; j = e; }
        else {
          const m = (t === 'hoch' ? /^[-+−]?(\d+(?:[.,]\d+)?|[A-Za-z](?![A-Za-z0-9_]))/ : /^(\d+|[A-Za-z])(?![A-Za-z0-9_])/).exec(s.slice(j));
          if (m) { inhalt = m[0]; j += m[0].length; }
        }
        if (inhalt != null && inhalt !== '') { knoten({ t, k: formel(inhalt, latex) }); i = j; continue; }
      }
      if (!latex) {
        const w = /^(sqrt|√)\(/.exec(s.slice(i));
        if (w && (w[1] === '√' || !/[A-Za-z]$/.test(buf))) {
          const a = i + w[0].length - 1, e = klammerEnde(s, a, '(', ')');
          if (e > 0) { knoten({ t: 'wurzel', x: formel(s.slice(a + 1, e)), wo: '' }); i = e + 1; continue; }
        }
        if (c === '√') { const m = /^√([A-Za-z0-9]+)/.exec(s.slice(i)); if (m) { knoten({ t: 'wurzel', x: formel(m[1]), wo: '' }); i += m[0].length; continue; } }
        if (c === '(') { // (Zähler)/(Nenner) → gestapelter Bruch
          const e = klammerEnde(s, i, '(', ')');
          if (e > 0 && s[e + 1] === '/' && s[e + 2] === '(') {
            const e2 = klammerEnde(s, e + 2, '(', ')');
            if (e2 > 0) { knoten({ t: 'bruch', z: formel(s.slice(i + 1, e)), n: formel(s.slice(e + 3, e2)) }); i = e2 + 1; continue; }
          }
        }
      }
      text(c); i++;
    }
    if (buf) out.push({ t: 'text', s: buf });
    return out;
  }
  function formelHtml(s) {
    const zeichnen = (ks) => ks.map((k) => {
      if (k.t === 'text') return esc(k.s);
      if (k.t === 'liste') return zeichnen(k.k);
      if (k.t === 'hoch') return '<sup>' + zeichnen(k.k) + '</sup>';
      if (k.t === 'tief') return '<sub>' + zeichnen(k.k) + '</sub>';
      if (k.t === 'bruch') return '<span class="kf-b"><span>' + zeichnen(k.z) + '</span><span>' + zeichnen(k.n) + '</span></span>';
      return '<span class="kf-w">' + (k.wo ? '<sup>' + esc(k.wo) + '</sup>' : '') + '√<span>' + zeichnen(k.x) + '</span></span>';
    }).join('');
    return zeichnen(formel(s));
  }
  const FORMEL_CSS = '.kf-b{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;font-size:.92em;margin:0 .12em;line-height:1.15}' +
    '.kf-b>span{display:block;padding:0 .15em}.kf-b>span:first-child{border-bottom:.08em solid currentColor}' +
    '.kf-w{white-space:nowrap}.kf-w>span{border-top:.08em solid currentColor;padding:.05em .08em 0 .1em;margin-left:-.06em}.kf-w>sup{margin-right:-.35em;font-size:.6em}';
  function norm(s) {
    return String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
  }
  function slug(s) { return (norm(s) || 'stunde').slice(0, 40); }
  const imSkript = (s) => String(s).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  const json = (o) => imSkript(JSON.stringify(o));
  const BUCHST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  // ---------- Farben ----------
  function hexRgb(h) { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&');
    const n = parseInt(h, 16); return isNaN(n) || h.length !== 6 ? null : [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgbHex(c) { return '#' + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join(''); }
  function rgbHsl([r, g, b]) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; }
  function hsl(h, s, l) { const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return rgbHex([f(0), f(8), f(4)]); }
  function lum(hex) { return hexRgb(hex).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); })
    .reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0); }
  function kontrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
  // Farbe auf einen neuen Farbton drehen und die Helligkeit so wählen, dass die Leuchtdichte gleich bleibt:
  // Dann bleiben alle Kontraste des Themes erhalten, egal welche Farbe die Lehrkraft wählt.
  function drehen(hex, ziel) {
    const rgb = hexRgb(hex); if (!rgb) return hex;
    const [, s] = rgbHsl(rgb); if (s < .12) return hex; // Grau bleibt Grau
    const L = lum(hex); let lo = 0, hi = 1, c = hex;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; c = hsl(ziel.h, ziel.satt ? ziel.s : Math.min(s, ziel.s), m); if (lum(c) < L) lo = m; else hi = m; }
    return c;
  }
  // Eigene Farbe bleibt erkennbar (wie PR 399): Die Leitfarbe nimmt die gewählte Farbe selbst, wenn ihr Kontrast
  // reicht; sonst wird sie nur so weit aufgehellt bzw. abgedunkelt wie nötig. Alle anderen Farben drehen nur den Farbton.
  function treu(farbe, gegen, min) {
    const rgb = hexRgb(farbe); if (!rgb) return farbe;
    const c0 = rgbHex(rgb); if (kontrast(c0, gegen) >= min) return c0;
    const [h, s, l] = rgbHsl(rgb), heller = lum(gegen) < .18; let c = c0;
    for (let k = .01; k <= 1; k += .01) { c = hsl(h, s, Math.max(0, Math.min(1, heller ? l + k : l - k))); if (kontrast(c, gegen) >= min) break; }
    return c;
  }
  // Leitfarbe eines Themes: die häufigste kräftige Farbe in seinem CSS (Terminal #7bcf5c, Werkstatt #f7ac37 …)
  function leitfarbe(css) {
    const n = {}; (css.match(/#[0-9a-fA-F]{6}\b/g) || []).forEach((c) => { c = c.toLowerCase(); if (rgbHsl(hexRgb(c))[1] >= .3) n[c] = (n[c] || 0) + 1; });
    return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || '';
  }
  function palette() {
    const m = /:root\{([^}]*)\}/.exec(paket().coreCss); const p = {};
    if (m) m[1].replace(/--(p-[\w-]+):\s*(#[0-9a-fA-F]{6})/g, (x, k, v) => { p[k] = v; });
    return p;
  }

  // ---------- Farben: Haupt- und Nebenfarbe; die vier Themes sind die Vorlagen ----------
  // Jede Farbe eines Themes gehört zur Haupt- oder zur Nebenfarbe seiner Vorlage (näherer Farbton). Gewählte Farben
  // drehen nur den Farbton ihrer Gruppe; die Leuchtdichte bleibt, damit alle Kontraste des Themes erhalten bleiben.
  const VORLAGEN = { terminal: { haupt: '#1a453b', neben: '#7bcf5c' }, blaupause: { haupt: '#0f4da3', neben: '#41f3fc' },
    atelier: { haupt: '#7f3b86', neben: '#41f3fc' }, werkstatt: { haupt: '#4e5371', neben: '#f7ac37' } };
  // Erlaubt: '#rrggbb' (eine Farbe für beide, wie früher „farbe“), {haupt, neben} oder ein opt mit haupt/neben/farbe
  function farbenAus(x) {
    const ok = (c) => (hexRgb(c) ? rgbHex(hexRgb(c)) : '');
    if (typeof x === 'string') return { haupt: ok(x), neben: ok(x), hell: false };
    const hell = !!(x && (x.hell === true || x.grundton === 'hell'));
    if (x && (x.haupt || x.neben)) return { haupt: ok(x.haupt), neben: ok(x.neben), hell };
    if (x && x.farbe) return { haupt: ok(x.farbe), neben: ok(x.farbe), hell };
    return { haupt: '', neben: '', hell };
  }
  function abstand(a, b) { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); }
  function gruppe(id, x) {
    const V = VORLAGEN[DESIGNS[id] ? id : STANDARD], h = rgbHsl(hexRgb(x))[0];
    return abstand(h, rgbHsl(hexRgb(V.haupt))[0]) <= abstand(h, rgbHsl(hexRgb(V.neben))[0]) ? 'haupt' : 'neben';
  }
  // -> Funktion, die eine Theme-Farbe umfärbt (unverändert, wenn für ihre Gruppe nichts gewählt ist)
  function umfaerber(id, F, leit, bg) {
    return (x) => {
      const ziel = F[gruppe(id, x)]; if (!ziel) return x;
      if (leit && x.toLowerCase() === leit) return treu(ziel, bg, Math.min(4.5, kontrast(leit, bg)));
      // Sättigung der gewählten Farbe übernehmen (so satt wie gewählt); Schwarz, Weiß und Grau ergeben Grautöne
      const [h, s] = rgbHsl(hexRgb(ziel)); return drehen(x, { h, s: s < .12 ? 0 : s, satt: true });
    };
  }

  // Theme eines Derivats, auf Wunsch umgefärbt: {css, hg, akz, funk, titel}
  function thema(id, farben) {
    const T = paket().themes[DESIGNS[id] ? id : STANDARD];
    let css = T.css; let hg = T.json.hintergrund.slice();
    const F = farbenAus(farben);
    if (F.haupt || F.neben) {
      const p = palette();
      css = css.replace(/var\(--(p-[\w-]+)\)/g, (x, k) => p[k] || x);
      const bg = (/--bg:\s*(#[0-9a-fA-F]{6})/.exec(css) || [])[1] || '#141020';
      const um = umfaerber(id, F, leitfarbe(T.css), bg);
      css = css.replace(/#[0-9a-fA-F]{6}\b/g, um);
      hg = hg.map(um);
    }
    const liste = (name) => ((new RegExp(name + ':([^;]+);').exec(css) || [])[1] || '').match(/#[0-9a-fA-F]{6}/g) || [];
    let akz = liste('--hg-akzente'), funk = liste('--hg-funken');
    if (F.hell) ({ css, hg, akz, funk } = hellMachen(css, hg, akz, funk, leitfarbe(T.css)));
    return { css, hg, akz, funk, titel: T.json.titel, hell: F.hell };
  }
  // Grundton „hell“: Hintergrund hell in den gewählten Farben (Weiß bleibt Weiß), Karten weiß (Kern: body.hell).
  // Farben auf dem hellen Grund dunkeln so weit nach, dass Text 4,5:1 und Muster-Akzente 2:1 erreichen.
  function hellMachen(css, hg, akz, funk, leit) {
    const hellTon = (c) => { const [h, s, l] = rgbHsl(hexRgb(c)); return hsl(h, Math.min(s, .55), Math.min(1, .995 - l * .3)); };
    hg = hg.map(hellTon);
    const grund = hg[hg.length - 1], dunkler = (c, min) => treu(c, grund, min);
    akz = akz.map((c) => dunkler(c, 2)); funk = funk.map((c) => dunkler(c, 2));
    const leitNeu = (/\.marke span\{color:(#[0-9a-fA-F]{6})/.exec(css) || [])[1] || leit || '#333333';
    const text = dunkler(leitNeu, 4.5);
    css = css.replace(/--hg-akzente:[^;]+;/, '--hg-akzente:' + akz.join(',') + ';').replace(/--hg-funken:[^;]+;/, '--hg-funken:' + funk.join(',') + ';') +
      '\n:root{--bg:' + grund + '}body{background:' + grund + '}' +
      '.gruppe h2,body>footer,.fuss,.lauf p,.lauf p b,.leer{color:' + text + '}';
    return { css, hg, akz, funk };
  }
  function design(id, farbe) { return Object.assign({ id: DESIGNS[id] ? id : STANDARD }, DESIGNS[id] || DESIGNS[STANDARD], { thema: thema(id, farbe) }); }

  // ---------- Block → Stunde ----------
  // Aufgaben den Phasen zuordnen (Feld „Phase“ der Aufgabe); Rest kommt in die erste Übungsphase oder ans Ende.
  function zuordnen(r) {
    const phasen = r.phasen.map((p, i) => ({ i, name: p.name, minuten: p.minuten, was: p.was, aufgaben: [] }));
    const rest = [];
    r.aufgaben.forEach((a) => {
      const n = norm(a.phase);
      let p = n && phasen.find((x) => norm(x.name) === n);
      if (!p && n) p = phasen.find((x) => norm(x.name).includes(n) || n.includes(norm(x.name)));
      if (p) p.aufgaben.push(a); else rest.push(a);
    });
    if (rest.length) {
      const ueben = phasen.find((x) => /ueb|arbeit|bearbeit|probier/.test(norm(x.name)));
      if (ueben) ueben.aufgaben.push(...rest); else phasen.push({ i: phasen.length, name: 'Aufgaben', minuten: null, was: '', aufgaben: rest });
    }
    const ohne = phasen.filter((p) => !p.minuten);
    if (ohne.length) {
      const belegt = phasen.reduce((s, p) => s + (p.minuten || 0), 0);
      const je = Math.max(5, Math.round(Math.max(0, (r.stunde.dauer || 45) - belegt) / ohne.length));
      ohne.forEach((p) => { p.minuten = je; p.geschaetzt = true; });
    }
    return phasen;
  }

  // Karten für „Im Unterricht“ (MODULFORMAT): Buchstabe, Gruppe = Phase, Text, Hilfen, Auswahl prüft die App.
  function karten(r, mitLoesung) {
    const ph = zuordnen(r); const liste = [];
    ph.forEach((p) => p.aufgaben.forEach((a) => liste.push({ a, gruppe: p.name })));
    const k = liste.map(({ a, gruppe }, i) => {
      const c = { k: BUCHST[i] || String(i + 1), gruppe: gruppe || 'Aufgaben', titel: a.titel || ('Aufgabe ' + a.nr), text: html(a.text),
        hilfen: a.hilfe ? [html(a.hilfe)] : [], pflicht: true };
      const ri = a.auswahl.map((x, j) => (x.richtig ? j : -1)).filter((j) => j >= 0);
      if (a.auswahl.length > 1 && ri.length) {
        const optionen = a.auswahl.map((x) => inline(x.text));
        c.aufgabe = ri.length > 1 ? { typ: 'mehrfach', frage: '', optionen, richtig: ri } : { typ: 'auswahl', frage: '', optionen, richtig: ri[0] };
        c.pruefbar = true;
      } else if (a.ergebnis && a.ergebnis.length) {
        c.aufgabe = { typ: 'zahl', frage: '', felder: a.ergebnis.map((f) => ({ label: (f.label ? inline(f.label) : '') + (f.einheit && f.einheit !== '%' ? ' (in ' + esc(f.einheit) + ')' : ''),
          loesung: f.wert, prozent: f.einheit === '%' ? true : undefined })) };
        c.pruefbar = true;
      } else if (a.reihenfolge && a.reihenfolge.length) {
        const zeilen = a.reihenfolge.map((z) => inline(z));
        c.aufgabe = { typ: 'ordnen', frage: '', zeilen, html: true, code: a.reihenfolge.some((z) => /`|[;{}]|^\s*(def|for|if|while|print|return|SELECT|int|var|let|const|public)\b/.test(z)) };
        c.pruefbar = true;
      }
      if (mitLoesung && a.loesung) c.loesung = html(a.loesung);
      c._nr = a.nr;
      return c;
    });
    if (r.abschluss.exit_ticket) {
      const c = { k: BUCHST[k.length] || String(k.length + 1), gruppe: 'Exit-Ticket', titel: 'Exit-Ticket', text: html(r.abschluss.exit_ticket), hilfen: [], pflicht: true };
      if (mitLoesung && r.abschluss.erwartung) c.loesung = html(r.abschluss.erwartung); // Erwartung ist eine Lösung
      k.push(c);
    }
    return k;
  }
  // Was zur prüfbaren Aufgabe gehört, für LehrerApp und Druck (die LernApp zeichnet der Kern):
  // Auswahl als Kästchen, Ergebnis nur für die Lehrkraft, Reihenfolge gemischt (Lernende) bzw. richtig (Lehrkraft).
  function aufgabeExtra(t, mitL, kasten) {
    if (!t) return '';
    if (t.typ === 'auswahl' || t.typ === 'mehrfach') {
      const r = [].concat(t.richtig);
      return kasten ? '<ul class="wahl">' + t.optionen.map((x, j) => `<li>${mitL && r.includes(j) ? '☒' : '☐'} ${x}</li>`).join('') + '</ul>'
        : '<ul>' + t.optionen.map((x, j) => '<li>' + (r.includes(j) ? '<b>' + x + ' ✓</b>' : x) + '</li>').join('') + '</ul>';
    }
    if (t.typ === 'zahl') return mitL ? '<p><b>Ergebnis:</b> ' + t.felder.map((f) => (f.label ? f.label + ' ' : '') + String(f.loesung).replace('.', ',') + (f.prozent ? ' %' : '')).join(' · ') + '</p>' : '';
    if (t.typ === 'ordnen') {
      if (mitL) return '<p><b>Richtige Reihenfolge:</b></p><ol>' + t.zeilen.map((z) => '<li>' + z + '</li>').join('') + '</ol>';
      return '<p class="klein">Nummeriere in der richtigen Reihenfolge.</p><ul class="wahl">' + gemischt(t.zeilen).map((z) => '<li>☐ ' + z + '</li>').join('') + '</ul>';
    }
    return '';
  }
  // feste Mischung (gleiches Blatt bei jedem Bau), nie die richtige Reihenfolge
  function gemischt(l) {
    const h = (x) => [...x].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
    let m = l.map((x, i) => [h(x + i), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    if (m.every((x, i) => x === l[i])) m = l.slice(1).concat(l[0]);
    return m;
  }
  const fachName = (r) => r.klasse.fach || 'Unterricht';
  const modulId = (r) => 'stunde.' + slug(r.stunde.thema);

  // ---------- Kern-Anpassungen (wie lowpoly() in lehrkraft_bauen.py: genau eine Fundstelle, sonst Abbruch) ----------
  function flicken(text, liste, wo) {
    liste.forEach(([alt, neu, warum]) => {
      const n = text.split(alt).length - 1;
      if (n !== 1) throw new Error('Kern ' + wo + ': Stelle für „' + warum + '“ ' + n + '-mal gefunden (erwartet 1). Kern geändert? Baukern anpassen.');
      text = text.replace(alt, () => neu);
    });
    return text;
  }
  const FLICKEN_CORE = [
    ["(p < n - 1 ? '' : `<a class=\"btn\" href=\"#/modul/${mod.id}/erklaerung\">Erklärung</a>`);",
      "(p < n - 1 || !mod.erklaerung ? '' : `<a class=\"btn\" href=\"#/modul/${mod.id}/erklaerung\">Erklärung</a>`);",
      'Erklärung nur verlinken, wenn es sie gibt'],
    [": `<a class=\"btn primary\" href=\"#/modul/${mod.id}/ueben\">Zu Hause weiterüben →</a>`;",
      ": mod.uebung ? `<a class=\"btn primary\" href=\"#/modul/${mod.id}/ueben\">Zu Hause weiterüben →</a>` : '';",
      'Zu Hause weiterüben nur, wenn es Übungen gibt (Stufe 1 hat keine)'],
    ["let ROUTE = (() => { try { return location.hash || '#/'; } catch (e) { return '#/'; } })();",
      "let ROUTE = (() => { try { return (location.hash && location.hash !== '#/' ? location.hash : '') || window.PM_START || '#/'; } catch (e) { return window.PM_START || '#/'; } })();",
      'Startseite = die Stunde'],
    ["const h = location.hash || '#/'; if (h === ROUTE) return;",
      "let h = location.hash || '#/'; if (window.PM_START && (h === '#/' || h === '#')) { h = window.PM_START; try { history.replaceState(null, '', h); } catch (e) { /* egal */ } } if (h === ROUTE) return;",
      'Stufe 1: eine App = eine Stunde, keine Übersicht'],
    ["const kette = ['<a href=\"#/\">Übersicht</a>'].concat(",
      "const kette = (window.PM_START ? [] : ['<a href=\"#/\">Übersicht</a>']).concat(",
      'Pfadzeile ohne Übersicht'],
    ["const tabsVon = mod => (mod.unterricht ? [['unterricht', 'Im Unterricht']].concat(TABS) : TABS);",
      "const tabsVon = mod => (mod.unterricht ? [['unterricht', 'Im Unterricht']].concat(TABS) : TABS).filter(([k]) => k === 'unterricht' || (k === 'erklaerung' ? !!mod.erklaerung : k === 'experiment' ? !!(mod.experimente || []).length : !!mod.uebung));",
      'leere Reiter ausblenden'],
    ["if (!tabs.some(x => x[0] === tab)) tab = mod.unterricht && !s.seen ? 'unterricht' : (s.seen ? 'ueben' : 'erklaerung');",
      "if (!tabs.some(x => x[0] === tab)) tab = mod.unterricht && !s.seen ? 'unterricht' : (s.seen ? 'ueben' : 'erklaerung'); if (!tabs.some(x => x[0] === tab)) tab = tabs[0][0];",
      'Reiter ohne Inhalt nie öffnen'],
    ["${icon('hilfe')} Hilfen einzeln ${icon('loesung')} Lösung jederzeit</p>",
      "${icon('hilfe')} Hilfen einzeln${(U.aufgaben || []).some(a => a.loesung) ? ` ${icon('loesung')} Lösung jederzeit` : ''}</p>",
      'Legende ohne Lösungen'],
  ];
  const FLICKEN_LEHRER = [
    ["function qrKarte(b){return '", "function qrKarte(b){if(!TAG.qr||!TAG.qr[b.u])return '';return '", 'Nachtrag-QR nur mit Server'],
    ["fetch(pdfAdresse(b),{method:'HEAD',credentials:'same-origin',cache:'no-store'})", "Promise.reject()", 'kein Netz (PDF liegt nicht auf einem Server)'],
    // Eine Stunde: Die App öffnet immer in der Stunde (die Übersicht davor versteckte die eigentliche App
    // hinter „Öffnen“). Die Übersicht heißt jetzt „Mehr zur Planung“ und ist über einen Knopf unter der Phase erreichbar.
    ["if(heute!==TAG.datum)ansicht={typ:'start'};", '', 'Start direkt in der Stunde'],
    ["ansicht={typ:'block',i:vorauswahl(),manuell:null};", "ansicht={typ:'block',i:vorauswahl(),manuell:null};\n" + hilfeJs(), 'Mini-Tutorial und Planungsseite'],
    ["el('main').innerHTML=h;formeln(el('main'));", "h=geraetHinweis()+h+planungKnopf();el('main').innerHTML=h;formeln(el('main'));", 'Knopf „Mehr zur Planung“ unter der Phase'],
    ["el('kopf').textContent='LehrerApp · Heute'", "el('kopf').textContent='Mehr zur Planung'", 'Kopfzeile der Planungsseite'],
    ["var vi=vorauswahl(),n=jetzt().getTime(),h='<div class=\"liste\">';", "var vi=vorauswahl(),n=jetzt().getTime(),h=geraetHinweis()+zurueckKnopf()+'<div class=\"liste\">';", 'Zurück zur Stunde'],
    ["data-oeffne=\"'+i+'\">Öffnen</button>", "data-oeffne=\"'+i+'\">Zur Stunde ▷</button>", 'Knopf heißt „Zur Stunde“'],
    // Liegt der Beginn weit weg (z. B. morgen früh), zeigt die Uhr die Uhrzeit statt „Beginn in 720:00“.
    ["<span class=\"klein\">Beginn in</span><span class=\"zeit\">'+fmt(s.rest)+'</span>", "'+vorZeit(s.rest,z[0].von)+'", 'Beginn als Uhrzeit, wenn er weit weg ist'],
    ["if(z&&s.art!=='nach'){z.textContent=fmt(s.rest);", "if(z&&z.getAttribute('data-fest')){if(s.rest<VOR_GRENZE)zeichne();return;}if(z&&s.art!=='nach'){z.textContent=fmt(s.rest);", 'feste Beginnzeit nicht überschreiben'],
  ];
  // Mini-Tutorial der LehrerApp (Rückmeldung: man weiß nicht, dass die Stunde mit ▶ Start oder zur Uhrzeit von selbst läuft,
  // dass oben der Balken die Phase wechselt und unten nur angesehen wird). Läuft im Kern-Skript der LehrerApp (gleicher Gültigkeitsbereich:
  // el, ansicht, zeichne, TAG, uhr, fmt, jetzt). Beim ersten Öffnen von selbst, danach über „?“ in der Kopfzeile oder das Menü.
  function hilfeKern() {
    var VOR_GRENZE = 90 * 60000;
    function vorZeit(rest, von) {
      if (rest < VOR_GRENZE) return '<span class="klein">Beginn in</span><span class="zeit">' + fmt(rest) + '</span>';
      var d = new Date(von), h = jetzt(), m = new Date(h.getFullYear(), h.getMonth(), h.getDate() + 1);
      var tag = d.toDateString() === h.toDateString() ? 'heute' : d.toDateString() === m.toDateString() ? 'morgen' : 'am ' + d.getDate() + '.' + (d.getMonth() + 1) + '.';
      return '<span class="klein">Beginn ' + tag + ' um</span><span class="zeit" data-fest="1">' + uhr(d) + '</span>';
    }
    function planungKnopf() {
      return '<div class="k-planung"><button type="button" data-planung="1">Mehr zur Planung ▸</button><span class="klein">Lernziel, Vorwissen, Plan B und Notizen</span></div>';
    }
    function geraetHinweis() {
      return '<p class="k-geraet">Die LehrerApp ist für PC oder Laptop mit Beamer gebaut. Auf Handy und Tablet läuft sie, sieht aber nicht überall gut aus.</p>';
    }
    function zurueckKnopf() {
      return '<div class="k-planung"><button type="button" class="pri" data-oeffne="0">◁ Zurück zur Stunde</button></div>';
    }
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-planung],#b_hilfe,#m_hilfe');
      if (!t) return;
      e.preventDefault();
      if (t.hasAttribute('data-planung')) { ansicht = { typ: 'start' }; zeichne(); window.scrollTo(0, 0); } else hilfe(0);
    });
    var HILFE = [
      ['', 'Deine LehrerApp: gebaut für PC und Beamer', 'Am besten läuft sie auf einem PC oder Laptop mit angeschlossenem Beamer. Auf Handy und Tablet öffnet sie sich auch, ist dafür aber nicht gemacht. In fünf kurzen Schritten siehst du, wie du dich zurechtfindest.'],
      ['.timer', 'Die Stunde läuft von selbst', 'Zur eingestellten Uhrzeit beginnt Phase 1, danach wechseln die Phasen nach Plan. Früher anfangen oder ausprobieren: <b>▶ Start</b>. Mit <b>−1</b> und <b>+1</b> machst du die laufende Phase eine Minute kürzer oder länger.'],
      ['.leiste', 'Phase wechseln: oben im Balken', 'Läuft die Stunde, tippst du hier eine Phase an: Sie läuft ab sofort, die übrigen rücken nach. Vor dem Start zeigt ein Tipp die Phase nur an.'],
      ['.blaettern', 'Unten nur ansehen', 'Mit den Pfeilen blätterst du durch die Phasen, um vorauszuschauen. Uhr und Beamer bleiben bei der laufenden Phase; <b>● läuft</b> bringt dich zurück.'],
      ['#b_beamer', 'Für die Klasse: Beamer-Fenster', 'Öffnet ein zweites Fenster für den Beamer: Uhr, Phase und Auftrag. Lösungen erscheinen dort erst, wenn du sie aufdeckst.'],
      ['.k-planung', 'Mehr zur Planung', 'Lernziel, Vorwissen, Plan B und Notizen stehen hier. Diese Erklärung holst du jederzeit mit <b>?</b> oben rechts zurück.'],
    ];
    function hilfeZu() {
      var o = el('k-hilfe'); if (o) o.remove();
      document.removeEventListener('keydown', hilfeTaste); window.removeEventListener('resize', hilfeLage);
      try { localStorage.setItem('kaimling-lehrerapp-hilfe', '1'); } catch (e) {}
    }
    function hilfeTaste(e) { if (e.key === 'Escape') hilfeZu(); }
    var hilfeN = 0;
    function hilfe(n) {
      if (ansicht.typ !== 'block') { ansicht = { typ: 'block', i: vorauswahl(), manuell: null }; zeichne(); }
      while (n < HILFE.length && HILFE[n][0] && !document.querySelector(HILFE[n][0])) n++;
      if (n >= HILFE.length) { hilfeZu(); return; }
      hilfeN = n;
      var o = el('k-hilfe');
      if (!o) {
        o = document.createElement('div'); o.id = 'k-hilfe'; document.body.appendChild(o);
        document.addEventListener('keydown', hilfeTaste); window.addEventListener('resize', hilfeLage);
      }
      var s = HILFE[n], letzte = n === HILFE.length - 1;
      o.innerHTML = '<div class="kh-dunkel"></div><div class="kh-ring"></div><div class="kh-blase" role="dialog" aria-modal="true" aria-labelledby="kh-t">' +
        '<p class="kh-schritt">So geht’s' + (n ? ' · ' + n + ' von ' + (HILFE.length - 1) : '') + '</p><h3 id="kh-t">' + s[1] + '</h3><p>' + s[2] + '</p>' +
        '<div class="kh-knoepfe"><button type="button" data-kh="zu">' + (letzte ? 'Schließen' : 'Überspringen') + '</button>' +
        (n ? '<button type="button" data-kh="zurueck">◁</button>' : '') +
        '<button type="button" class="pri" data-kh="weiter">' + (letzte ? 'Los geht’s' : n ? 'Weiter ▷' : 'Zeig’s mir ▷') + '</button></div></div>';
      o.querySelector('[data-kh="zu"]').onclick = hilfeZu;
      o.querySelector('[data-kh="weiter"]').onclick = function () { if (letzte) hilfeZu(); else hilfe(n + 1); };
      var z = o.querySelector('[data-kh="zurueck"]'); if (z) z.onclick = function () { hilfe(n - 1); };
      var ziel = s[0] && document.querySelector(s[0]);
      if (ziel) ziel.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0);
      hilfeLage();
      o.querySelector('[data-kh="weiter"]').focus();
    }
    function hilfeLage() {
      var o = el('k-hilfe'); if (!o) return;
      var ziel = HILFE[hilfeN][0] && document.querySelector(HILFE[hilfeN][0]);
      var ring = o.querySelector('.kh-ring'), b = o.querySelector('.kh-blase'), W = window.innerWidth, H = window.innerHeight, p = 6;
      var bw0 = Math.min(440, W - 24);
      if (!ziel) { ring.style.left = (W / 2) + 'px'; ring.style.top = (H / 2) + 'px'; ring.style.width = ring.style.height = '0px'; ring.style.borderWidth = '0';
        b.style.width = bw0 + 'px'; b.style.left = ((W - bw0) / 2) + 'px'; b.style.top = Math.max(8, (H - b.offsetHeight) / 2) + 'px'; return; }
      ring.style.borderWidth = ''; var r = ziel.getBoundingClientRect();
      ring.style.left = (r.left - p) + 'px'; ring.style.top = (r.top - p) + 'px'; ring.style.width = (r.width + 2 * p) + 'px'; ring.style.height = (r.height + 2 * p) + 'px';
      var bw = Math.min(400, W - 24); b.style.width = bw + 'px';
      var bh = b.offsetHeight, x = Math.max(12, Math.min(W - bw - 12, r.left + r.width / 2 - bw / 2)), y;
      if (r.bottom + p + 12 + bh <= H - 8) y = r.bottom + p + 12; else if (r.top - p - 12 - bh >= 8) y = r.top - p - 12 - bh; else y = H - bh - 12;
      b.style.left = x + 'px'; b.style.top = Math.max(8, y) + 'px';
    }
    try { if (!localStorage.getItem('kaimling-lehrerapp-hilfe')) setTimeout(function () { hilfe(0); }, 300); } catch (e) {}
  }
  // Rumpf von hilfeKern() als Text, damit er im Gültigkeitsbereich des Kern-Skripts läuft
  function hilfeJs() { const t = hilfeKern.toString(); return t.slice(t.indexOf('{') + 1, t.lastIndexOf('}')); }
  const HILFE_CSS = '<style id="k-hilfe-css">' +
    '.k-planung{display:flex;gap:.8rem;align-items:center;flex-wrap:wrap;margin:1rem 0}.k-planung .klein{color:var(--creme);text-shadow:0 1px 0 #141020}' +
    '.k-geraet{display:none;margin:0 0 1rem;padding:.55rem .8rem;border-radius:12px;background:var(--creme);color:var(--rot3);border:2px solid var(--kontur);font-size:.9rem}' +
    '@media (max-width:900px),(pointer:coarse){.k-geraet{display:block}}' +
    '#k-hilfe{position:fixed;inset:0;z-index:100}.kh-dunkel{position:fixed;inset:0}' +
    '.kh-ring{position:fixed;border:3px solid var(--creme);border-radius:18px;box-shadow:0 0 0 9999px rgba(20,16,32,.66);pointer-events:none;transition:all .2s}' +
    '.kh-blase{position:fixed;background:var(--card);color:var(--ink);border:2px solid var(--kontur);border-radius:16px;box-shadow:var(--shadow);padding:1rem 1.1rem;transition:top .2s,left .2s}' +
    '.kh-blase h3{margin:.1rem 0 .4rem;font-size:1.15rem;color:var(--rot3)}.kh-blase p{margin:0 0 .8rem}.kh-schritt{font:700 .78rem var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}' +
    '.kh-knoepfe{display:flex;gap:.5rem;justify-content:flex-end;flex-wrap:wrap}.kh-knoepfe [data-kh="zu"]{margin-right:auto}' +
    '@media (prefers-reduced-motion:reduce){.kh-ring,.kh-blase{transition:none}}</style>\n';

  // ---------- LernApp (lernapp_html aus kern/bauen.py) ----------
  function lernApp(r, designId, opt) {
    opt = opt || {};
    const P = paket(); const d = design(designId, farbenAus(opt)); const th = d.thema; const mu = musterId(opt.muster);
    const id = modulId(r);
    const k = karten(r, !!opt.loesungen).map((c) => { delete c._nr; if (!c.pruefbar) delete c.pruefbar; return c; });
    const kopf = [r.stunde.lernziel ? '<b>Heute:</b> ' + inline(r.stunde.lernziel) : '', r.stunde.vorwissen ? '<span class="small">Das brauchst du: ' + inline(r.stunde.vorwissen) + '</span>' : '']
      .filter(Boolean).join('<br>') + '<br><span class="small">Ohne KI und ohne Internet: Diese App merkt sich deinen Stand nur auf diesem Gerät.</span>';
    const modul = { id, gruppe: r.reihe.titel || fachName(r), bereich: fachName(r), titel: r.stunde.thema || 'Stunde', kurz: r.stunde.lernziel || '', voraus: [],
      unterricht: { titel: r.stunde.thema || 'Aufgaben der Stunde', text: kopf, aufgaben: k } };
    const titel = fachName(r) + ' mit kAImling';
    const kurz = r.klasse.kuerzel || fachName(r);
    const cfg = { app: 'k-' + slug(r.klasse.kuerzel || r.klasse.fach) + '-' + slug(r.stunde.thema), kurz, schema: 1, appVersion: VERSION,
      titel, untertitel: r.stunde.thema || '', hintergrund: th.hg };
    // Mit nur einer Stunde öffnet die App direkt „Im Unterricht“; die Übersicht bleibt über die Kopfzeile erreichbar.
    const ziel = '#/modul/' + id + '/unterricht';
    const kernJs = th.hell ? flicken(P.coreJs, [["const HELL = () => !!(S.st && S.st.settings && S.st.settings.hell === true);", "const HELL = () => !(S.st && S.st.settings && S.st.settings.hell === false);", 'Grundton hell: heller Modus vorgegeben']], 'core.js') : P.coreJs;
    const direkt = "window.PM_START='" + ziel + "';";
    return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${th.hg[th.hg.length - 1] || '#141020'}">
<title>${esc(titel)} – ${esc(kurz)}</title>
<style id="core-css">${P.coreCss}</style>
<style id="tag-css">${th.css}</style>
<style id="schrift-css">${schriftCss(opt.schrift, opt.fonts)}</style>
<style id="formel-css">${FORMEL_CSS}</style>
<style id="glas-css">body:not(.hell) main .card:not(.mod),body:not(.hell) main .glas{background:rgba(19,16,31,.86);background:color-mix(in srgb,var(--bg) 86%,transparent)}#pm-nav a[data-nav="start"]{display:none}</style>
</head>
<body>
${P.noscript}
<script>${imSkript(P.assetsJs)}</script>
<script>${direkt}</script>
${mu === 'lowpoly' ? '' : '<script>' + imSkript(musterJs()) + '</script>\n'}<script>${imSkript(lernMuster(flicken(kernJs, FLICKEN_CORE, 'core.js'), mu))}</script>
<script>PM.registerModule(${json(modul)});</script>
<script>PM.start(${json(cfg)});</script>
</body>
</html>
`;
  }

  // ---------- LehrerApp (app() aus kern/lehrkraft_bauen.py) ----------
  const MENUE_JS = "<script>\n(function(){var mb=document.getElementById('b_menue'),mp=document.getElementById('menue-panel');if(!mb||!mp)return;\n" +
    "  function zu(){if(mp.hidden)return;mp.hidden=true;mb.setAttribute('aria-expanded','false');}\n" +
    "  mb.addEventListener('click',function(e){e.stopPropagation();mp.hidden=!mp.hidden;mb.setAttribute('aria-expanded',String(!mp.hidden));});\n" +
    "  document.addEventListener('click',function(e){if(!mp.hidden&&(!mp.contains(e.target)||e.target.closest('button,a')))zu();});\n" +
    "  document.addEventListener('keydown',function(e){if(e.key==='Escape')zu();});\n" +
    "  var v=document.getElementById('b_voll');if(v)v.addEventListener('click',function(){try{if(document.fullscreenElement)document.exitFullscreen();" +
    "else document.documentElement.requestFullscreen();}catch(e){}});\n" +
    "})();\n</script>\n";
  // Menü ohne Server: nur die Übersicht und Vollbild (mit Server gibt es hier zusätzlich Ablage, Arbeiten und Abmelden).
  const MENUE_HTML = '<div class="menue"><button id="b_menue" type="button" aria-expanded="false" aria-controls="menue-panel">☰ Menü</button>' +
    '<nav id="menue-panel" class="menue-panel" aria-label="LehrerApp" hidden><p class="mg">Unterricht</p>' +
    '<a class="knopf" id="m_pult" href="#">Mehr zur Planung</a><button id="m_hilfe" type="button">So geht’s</button>' +
    '<p class="mg">Ansicht</p><button id="b_voll" type="button">Vollbild</button></nav></div>';

  function formelnJs(core) {
    const m = /^const FORMEL = [\s\S]*?^function formelnSetzen\(root\) \{\n[\s\S]*?^\}\n/m.exec(core);
    if (!m) throw new Error('Kern core.js: formelnSetzen nicht gefunden');
    return m[0];
  }
  function grafikDunkelCss(core) {
    const root = /:root\{([\s\S]*?)\}/.exec(core);
    const pal = (root[1].match(/--p-[\w-]+:[^;]+;/g) || []).join('');
    const plot = (core.match(/^\.plot[ {].*$/gm) || []).join('\n');
    const dunkel = /@media screen\{body:not\(\.hell\):not\(\.grafik-hell\) \.plot\{[\s\S]*?\}\}/.exec(core);
    if (!plot || !dunkel) throw new Error('Kern core.css: Plot-Stil nicht gefunden');
    const w = ':is(.ugrafik,#auf-grafik)';
    return ':root{' + pal + '}\n' + plot + '\n' + dunkel[0].replace('body:not(.hell):not(.grafik-hell) ', '') + '\n' +
      '.ugrafik,#auf-grafik{background:var(--p-nacht2);color:var(--p-nebel);border:1px solid rgba(255,255,255,.16)}\n' +
      '@media screen{' + w + ' svg:not(.plot){filter:invert(.88) hue-rotate(180deg)}}\n' +
      w + ' table{background:transparent;color:var(--p-nebel)}' + w + ' :is(th,td){border-color:rgba(255,255,255,.18)}' + w + ' th{color:var(--p-weiss)}\n' +
      '@media print{.ugrafik,#auf-grafik{background:#fff;color:#222}}';
  }
  function lowpolyJs(g) {
    const m = /<script>\n\/\* Low-Poly.*?\n\(function\(\)\{\n([\s\S]*?)\n\}\)\(\);\n<\/script>/.exec(g);
    if (!m) throw new Error('Kern geruest.html: Low-Poly-Hintergrund nicht gefunden');
    const re = /^var STOPS=\[[^\]]*\],AKZ=\[[^\]]*\],FUNK=\[[^\]]*\];/m;
    if (!re.test(m[1])) throw new Error('Kern geruest.html: Farben des Low-Poly-Hintergrunds nicht gefunden');
    return 'function lowpoly(TH){\n' + m[1].replace(re, 'var STOPS=TH.hg,AKZ=TH.akz,FUNK=TH.funk;') + '\n}';
  }
  // ---------- Schrift: fünf zur Wahl, selbst ausgeliefert (site/fonts/), eingebettet als data:-URL (opt.fonts) ----------
  // Ohne opt.fonts (z. B. lokal ohne Schriftdateien) greifen die Ersatzschriften. Word nutzt installierte Schriften.
  const SANS = "'Segoe UI',system-ui,-apple-system,Roboto,sans-serif";
  const SCHRIFTEN = [
    { id: 'klar', name: 'Klar', familie: 'Source Sans 3', text: { 400: 'source-sans-3-latin-400-normal', 700: 'source-sans-3-latin-700-normal' }, ersatz: SANS, word: ['Calibri', 'Calibri'] },
    { id: 'lesbar', name: 'Gut lesbar', familie: 'Atkinson Hyperlegible', text: { 400: 'atkinson-hyperlegible-latin-400-normal', 700: 'atkinson-hyperlegible-latin-700-normal' }, ersatz: 'Verdana,' + SANS, word: ['Verdana', 'Verdana'] },
    { id: 'code', name: 'Code', familie: 'IBM Plex Mono', text: { 400: 'ibm-plex-mono-latin-400-normal', 700: 'ibm-plex-mono-latin-500-normal' }, ersatz: "Consolas,'Cascadia Mono',Menlo,monospace", word: ['Consolas', 'Consolas'] },
    { id: 'buch', name: 'Buch', familie: 'Libre Caslon Text', text: { 400: 'libre-caslon-text-latin-400-normal', 700: 'libre-caslon-text-latin-700-normal' }, ersatz: "Georgia,'Times New Roman',serif", word: ['Georgia', 'Georgia'] },
    { id: 'plakat', name: 'Plakat', familie: 'Source Sans 3 + Antonio', text: { 400: 'source-sans-3-latin-400-normal', 700: 'source-sans-3-latin-700-normal' }, ersatz: SANS,
      kopf: { 700: 'antonio-latin-700-normal' }, kopfErsatz: "'Arial Narrow',Impact,sans-serif", word: ['Calibri', 'Arial Narrow'] },
  ];
  const SCHRIFT_STANDARD = 'plakat';
  const SCHRIFT_DATEIEN = [...new Set(SCHRIFTEN.flatMap((s) => Object.values(s.text).concat(Object.values(s.kopf || {}))))];
  function schriftWahl(id) { return SCHRIFTEN.find((s) => s.id === id) || SCHRIFTEN.find((s) => s.id === SCHRIFT_STANDARD); }
  // -> {css (@font-face), text, kopf}: Familien-Stapel für Fließtext und Überschriften
  function schriftSatz(id, fonts) {
    const S = schriftWahl(id); fonts = fonts || {};
    const face = (fam, dateien) => Object.keys(dateien).map((g) => fonts[dateien[g]] ? '@font-face{font-family:' + fam + ';font-style:normal;font-weight:' + g +
      ';font-display:swap;src:url(' + String(fonts[dateien[g]]).replace(/^data:[^;,]*/, 'data:font/woff2') + ') format("woff2")}' : '').join('');
    const text = 'kText,' + S.ersatz, kopf = S.kopf ? 'kKopf,' + S.kopfErsatz : text;
    return { css: face('kText', S.text) + (S.kopf ? face('kKopf', S.kopf) : ''), text, kopf, S };
  }
  // CSS für LernApp, LehrerApp und Beamer: Fließtext und Überschriften (Code-Elemente bleiben in Monospace)
  function schriftCss(id, fonts) {
    const x = schriftSatz(id, fonts);
    return x.css + 'body,button,input,select,textarea{font-family:' + x.text + '}h1,h2,h3,.kopf h1{font-family:' + x.kopf + '}';
  }
  // ---------- Hintergrundmuster (eine Quelle für LernApp, LehrerApp, Beamer, Druck und Word) ----------
  // musterFormen() rechnet nur Formen (Polygone mit Farbe); gemalt wird auf Canvas (Apps), als SVG (Druck) oder als
  // PNG (Word-Kopfzeile). Beide Funktionen sind in sich geschlossen, weil sie per toString() in die Apps wandern.
  // Low-Poly malen LernApp und LehrerApp mit dem Kern selbst; die übrigen Muster ersetzen dort nur die Dreiecke.
  const MUSTER = [
    { id: 'lowpoly', name: 'Low-Poly' }, { id: 'wellen', name: 'Wellen' }, { id: 'quadrate', name: 'Quadrate' },
    { id: 'waben', name: 'Waben' }, { id: 'punkte', name: 'Punkte' }, { id: 'ringe', name: 'Ringe' },
  ];
  const MUSTER_STANDARD = 'lowpoly';
  function musterId(m) { return MUSTER.some((x) => x.id === m) ? m : MUSTER_STANDARD; }
  // -> [{g: [Farbstopps]} (Grundverlauf), {d: [[[x,y],…],…], f: '#rrggbb', a: Deckkraft}, …]; Verlauf immer diagonal (0,0)→(w,h)
  function musterFormen(id, w, h, stops, akz, funk, z, seed, funken) {
    let s = seed | 0;
    const R = function () { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
    const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
    const mische = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
    const verlauf = (st, t) => { t = Math.max(0, Math.min(1, t)); const n = st.length - 1, i = Math.min(Math.floor(t * n), n - 1); return mische(st[i], st[i + 1], t * n - i); };
    const pos = (x, y) => (x * w + y * h) / (w * w + h * h);
    const wahl = (l) => l[Math.floor(R() * l.length)];
    const akzL = akz && akz.length ? akz : [stops[stops.length - 1]], funkL = funk && funk.length ? funk : akzL;
    const kreis = (x, y, r, n) => { const p = []; for (let k = 0; k < n; k++) { const a = k / n * 2 * Math.PI; p.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } return p; };
    const out = [];
    if (id === 'lowpoly') { // nur Druck und Word; gleiche Rechnung wie der Kern
      const streifen = h < 3 * z, nx = Math.floor(w / z) + 3, ny = streifen ? 4 : Math.ceil(h / z) + 2, dy = streifen ? h / (ny - 1) : z, pt = [];
      for (let j = 0; j < ny; j++) { const reihe = []; for (let i = 0; i < nx; i++) {
        const x = (i - 1 + (R() - .5) * .8) * z, y = streifen ? (j === 0 ? 0 : j === ny - 1 ? h : (j + (R() - .5) * .7) * dy) : (j - .5 + (R() - .5) * .8) * z;
        reihe.push([+x.toFixed(2), +y.toFixed(2)]); } pt.push(reihe); }
      const dreieck = (a, b, d) => { const cx = (a[0] + b[0] + d[0]) / 3, cy = (a[1] + b[1] + d[1]) / 3;
        let c = verlauf(stops, streifen ? cx / w * .85 + cy / h * .15 + (R() - .5) * .16 : pos(cx, cy) + (R() - .5) * .12);
        if (akzL.length && R() < (streifen ? .06 : .03)) c = wahl(akzL); out.push({ d: [[a, b, d]], f: c }); };
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = pt[j][i], b = pt[j][i + 1], d = pt[j + 1][i], e = pt[j + 1][i + 1];
        if ((i + j) % 2) { dreieck(a, b, e); dreieck(a, e, d); } else { dreieck(a, b, d); dreieck(b, e, d); } }
    } else if (id === 'wellen') { // geschwungene Bänder, von oben nach unten durch den Verlauf
      out.push({ g: stops });
      const n = Math.max(4, Math.round(h / (z * .8))), A = Math.min(z * .35, h / n * .5), L = z * 4.2, schritt = Math.max(w / 160, z / 8);
      for (let k = 0; k <= n; k++) {
        const y0 = k === 0 ? -2 * A : h * k / n - A * .5, ph = k * 1.7 + R() * 2, p = [];
        for (let x = -schritt; x <= w + schritt; x += schritt) p.push([x, y0 + A * Math.sin(2 * Math.PI * x / L + ph) + A * .45 * Math.sin(2 * Math.PI * x / (L * .53) + 2 * ph)]);
        p.push([w + schritt, h + 1], [-schritt, h + 1]);
        let c = verlauf(stops, (k + .5) / (n + 1) + (R() - .5) * .06); if (R() < .1) c = mische(c, wahl(akzL), .35);
        out.push({ d: [p], f: c });
      }
    } else if (id === 'quadrate' || id === 'waben') { // Kacheln im Verlauf, dazwischen dunklere Fugen
      out.push({ g: stops.map((x) => mische(x, '#000000', .3)) });
      const kachel = (p, cx, cy) => { let c = verlauf(stops, pos(cx, cy) + (R() - .5) * .12); if (R() < .025) c = wahl(akzL); out.push({ d: [p], f: c }); };
      if (id === 'quadrate') {
        const c = z * .62, nx = Math.ceil(w / c) + 1, ny = Math.ceil(h / c) + 1;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const cx = (i + .5) * c, cy = (j + .5) * c, r = c * (.38 + R() * .06), a = (R() - .5) * .22, p = [];
          for (let k = 0; k < 4; k++) { const b = a + Math.PI / 4 + k * Math.PI / 2; p.push([cx + r * Math.SQRT2 * Math.cos(b), cy + r * Math.SQRT2 * Math.sin(b)]); }
          kachel(p, cx, cy);
        }
      } else {
        const r = z * .4, dx = r * 1.5, dyw = r * Math.sqrt(3), nx = Math.ceil(w / dx) + 2, ny = Math.ceil(h / dyw) + 2;
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
          const cx = i * dx, cy = j * dyw + (i % 2 ? dyw / 2 : 0); kachel(kreis(cx, cy, r * .9, 6), cx, cy); }
      }
    } else if (id === 'punkte') { // Rasterpunkte, zur hellen Ecke hin größer
      out.push({ g: stops });
      const c = z * .32, nx = Math.ceil(w / c) + 1, ny = Math.ceil(h / c) + 1;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const cx = (i + (j % 2 ? .5 : 0)) * c, cy = j * c, t = pos(cx, cy), r = c * .44 * (.2 + .8 * (1 - Math.max(0, Math.min(1, t))));
        if (r > c * .05) out.push({ d: [kreis(cx, cy, r, 12)], f: mische(verlauf(stops, t), wahl(funkL), .3) });
      }
    } else if (id === 'ringe') { // Kreisringe aus zwei Ecken
      out.push({ g: stops });
      const maxR = Math.hypot(w, h), st = z * .45;
      [[w, h], [0, 0]].forEach(([mx, my], e) => {
        for (let k = 1; k * st < maxR * (e ? .55 : 1); k++) {
          const r = k * st, b = st * (k % 3 ? .14 : .32), n = Math.max(24, Math.min(160, Math.round(r / 3)));
          const t = e ? r / maxR * .8 : 1 - r / maxR;
          out.push({ d: [kreis(mx, my, r + b / 2, n), kreis(mx, my, r - b / 2, n).reverse()], f: mische(verlauf(stops, t), akzL[k % akzL.length], .35), a: .85 });
        }
      });
    }
    if (funken) for (let k = 0; k < 40; k++) { const x = Math.round(R() * w), y = Math.round(R() * h), g = R() < .2 ? 4 : 2;
      out.push({ d: [[[x, y], [x + g, y], [x + g, y + g], [x, y + g]]], f: wahl(funkL), a: .55 }); }
    return out;
  }
  // Canvas (LernApp, LehrerApp, Beamer)
  function musterMalen(g, formen, w, h) {
    formen.forEach((F) => {
      if (F.g) { const v = g.createLinearGradient(0, 0, w, h); F.g.forEach((c, i) => v.addColorStop(i / (F.g.length - 1), c)); g.fillStyle = v; g.fillRect(0, 0, w, h); return; }
      g.beginPath(); F.d.forEach((p) => { p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); });
      g.globalAlpha = F.a == null ? 1 : F.a; g.fillStyle = F.f; g.fill('evenodd');
      if (F.a == null) { g.strokeStyle = F.f; g.lineWidth = 1; g.stroke(); } // Nähte zwischen Flächen schließen
      g.globalAlpha = 1;
    });
  }
  // SVG (Druckstreifen, Vorschau auf der Bauseite)
  function musterSvg(formen, w, h, cls, gid) {
    gid = gid || 'mg';
    const n = (v) => +v.toFixed(2);
    let defs = '', k = '';
    formen.forEach((F) => {
      if (F.g) { defs = '<defs><linearGradient id="' + gid + '" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="' + w + '" y2="' + h + '">' +
        F.g.map((c, i) => '<stop offset="' + n(i / (F.g.length - 1)) + '" stop-color="' + c + '"/>').join('') + '</linearGradient></defs>';
        k += '<rect width="' + w + '" height="' + h + '" fill="url(#' + gid + ')"/>'; return; }
      const d = F.d.map((p) => 'M' + p.map((q) => n(q[0]) + ',' + n(q[1])).join('L') + 'Z').join('');
      k += '<path d="' + d + '" fill="' + F.f + '"' + (F.a == null ? ' stroke="' + F.f + '" stroke-width="' + n(Math.max(w, h) / 350) + '"' : ' fill-opacity="' + F.a + '" fill-rule="evenodd"') + '/>';
    });
    return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">' + defs + k + '</svg>';
  }
  // PNG ohne Bibliothek (Word-Kopfzeile): Formen zeilenweise füllen (gerade-ungerade), unkomprimiert speichern
  function musterPng(formen, w, h, pw, ph) {
    const px = new Uint8Array(pw * ph * 3), sx = pw / w, sy = ph / h;
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
    formen.forEach((F) => {
      if (F.g) { const st = F.g.map(rgb), n = st.length - 1;
        for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
          const t = Math.max(0, Math.min(1, ((x + .5) / sx * w + (y + .5) / sy * h) / (w * w + h * h))), i = Math.min(Math.floor(t * n), n - 1), u = t * n - i, o = (y * pw + x) * 3;
          for (let c = 0; c < 3; c++) px[o + c] = Math.round(st[i][c] + (st[i + 1][c] - st[i][c]) * u); }
        return; }
      const col = rgb(F.f), a = F.a == null ? 1 : F.a, kanten = [];
      let y0 = ph, y1 = 0;
      F.d.forEach((p) => p.forEach((q, i) => { const r = p[(i + 1) % p.length], A = [q[0] * sx, q[1] * sy], B = [r[0] * sx, r[1] * sy];
        if (A[1] !== B[1]) kanten.push(A[1] < B[1] ? [A, B] : [B, A]); y0 = Math.min(y0, A[1]); y1 = Math.max(y1, A[1]); }));
      const grow = a === 1 ? .5 : 0; // volle Flächen um einen halben Pixel weiten: keine hellen Nähte
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(ph, Math.ceil(y1)); y++) {
        const yy = y + .5, xs = [];
        kanten.forEach(([A, B]) => { if (yy >= A[1] && yy < B[1]) xs.push(A[0] + (yy - A[1]) * (B[0] - A[0]) / (B[1] - A[1])); });
        xs.sort((m, n) => m - n);
        for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(0, Math.round(xs[i] - grow)); x < Math.min(pw, Math.round(xs[i + 1] + grow)); x++) {
          const o = (y * pw + x) * 3; for (let c = 0; c < 3; c++) px[o + c] = Math.round(px[o + c] + (col[c] - px[o + c]) * a); }
      }
    });
    const zeilen = new Uint8Array((pw * 3 + 1) * ph); for (let y = 0; y < ph; y++) zeilen.set(px.subarray(y * pw * 3, (y + 1) * pw * 3), y * (pw * 3 + 1) + 1);
    const z = [0x78, 0x01]; let a1 = 1, a2 = 0;
    for (let i = 0; i < zeilen.length; i += 65535) { const n = Math.min(65535, zeilen.length - i);
      z.push(i + n >= zeilen.length ? 1 : 0, n & 255, n >> 8, ~n & 255, ~n >> 8 & 255); for (let k = 0; k < n; k++) { const b = zeilen[i + k]; z.push(b); a1 = (a1 + b) % 65521; a2 = (a2 + a1) % 65521; } }
    z.push(a2 >> 8, a2 & 255, a1 >> 8, a1 & 255);
    const u32 = (v) => [v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255];
    const block = (typ, daten) => { const t = [...typ].map((c) => c.charCodeAt(0)), b = Uint8Array.from(t.concat(daten)); return [...u32(daten.length), ...b, ...u32(crc32(b))]; };
    return Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, ...block('IHDR', [...u32(pw), ...u32(ph), 8, 2, 0, 0, 0]), ...block('IDAT', z), ...block('IEND', [])]);
  }
  // In die Apps: Kern malt Low-Poly selbst; für jedes andere Muster wird nur die Malstelle umgelenkt.
  function musterJs() { return 'var musterFormen=' + musterFormen.toString() + ';\nvar musterMalen=' + musterMalen.toString() + ';\n'; }
  function lernMuster(core, m) {
    if (m === 'lowpoly') return core;
    return flicken(core, [["  const zelle = Math.max(70, Math.min(w, h) / 7), nx = Math.ceil(w / zelle) + 2",
      "  if (true) { musterMalen(g, musterFormen(" + JSON.stringify(m) + ", w, h, stops, akz, funk, Math.max(70, Math.min(w, h) / 7), 20261118, true), w, h); return; }\n" +
      "  const zelle = Math.max(70, Math.min(w, h) / 7), nx = Math.ceil(w / zelle) + 2", 'Hintergrundmuster LernApp']], 'core.js');
  }
  // Ohne Rotstift (Option der Bauseite): Die LehrerApp nimmt das Theme der Klasse. Hintergrund in dessen Farben wie
  // LernApp und Beamer; die Rotstift-Farben der Oberfläche drehen auf den Farbton der Leitfarbe (Leuchtdichte bleibt, Kontraste auch).
  function geruestKlasse(g, th) {
    const leit = hexRgb(leitfarbe(th.css) || th.hg[0]); const [h, s] = rgbHsl(leit); const ziel = { h, s: Math.max(s, .35) };
    const ende = g.indexOf('</style>'); if (ende < 0) throw new Error('Kern geruest.html: <style> nicht gefunden');
    const css = g.slice(0, ende).replace(/#[0-9a-fA-F]{6}\b/g, (x) => drehen(x, ziel))
      .replace(/rgba\((\d+),(\d+),(\d+),/g, (x, r, gg, b) => { const c = hexRgb(drehen(rgbHex([+r, +gg, +b]), ziel)); return 'rgba(' + c.join(',') + ','; });
    const farben = /^var STOPS=\[[^\]]*\],AKZ=\[[^\]]*\],FUNK=\[[^\]]*\];/m.exec(g);
    if (!farben) throw new Error('Kern geruest.html: Farben des Low-Poly-Hintergrunds nicht gefunden');
    return flicken(css + g.slice(ende), [[farben[0], 'var STOPS=' + JSON.stringify(th.hg) + ',AKZ=' + JSON.stringify(th.akz) + ',FUNK=' + JSON.stringify(th.funk) + ';',
      'Hintergrund der LehrerApp im Klassen-Theme']], 'geruest.html');
  }
  function geruestMuster(g, m) {
    if (m === 'lowpoly') return g;
    const kommentar = '/* Low-Poly-Hintergrund: gleiches Verfahren wie hintergrund() im kAImling-Kern (core.js), Farben „Rotstift“ */\n(function(){\n';
    return flicken(g, [[kommentar, kommentar + musterJs(), 'Hilfsfunktionen Hintergrundmuster LehrerApp'],
      ["var g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);", "var g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);musterMalen(g,musterFormen(" +
        JSON.stringify(m) + ",w,h,STOPS,AKZ,FUNK,Math.max(70,Math.min(w,h)/7),20261118,true),w,h);return;", 'Hintergrundmuster LehrerApp']], 'geruest.html');
  }
  function uhrPlus(hhmm, min) {
    const [h, m] = String(hhmm || '08:00').split(':').map(Number); const t = (h * 60 + (m || 0) + min) % 1440;
    return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  }

  function tagAusBlock(r, designId, opt) {
    const ph = zuordnen(r); const alle = karten(r, true);
    const fach = fachName(r); const thema = r.stunde.thema || 'Stunde';
    const beginn = /^\d{1,2}:\d{2}$/.test(opt.beginn || '') ? opt.beginn.padStart(5, '0') : '08:00';
    const summe = ph.reduce((s, p) => s + (p.minuten || 0), 0);
    const exit = alle.find((c) => c.gruppe === 'Exit-Ticket');
    const phasen = ph.map((p, i) => {
      const ks = alle.filter((c) => c._nr != null && p.aufgaben.some((a) => a.nr === c._nr));
      if (exit && i === ph.length - 1) ks.push(exit);
      const ich = [];
      if (i === 0 && r.stunde.lernziel) ich.push('<b>Lernziel:</b> ' + inline(r.stunde.lernziel));
      if (p.was) ich.push(inline(p.was));
      if (ks.length) ich.push((ks.length > 1 ? 'Karten ' : 'Karte ') + ks.map((c) => c.k).join(', ') + ' in der LernApp (Reiter „Im Unterricht“).');
      if (!ich.length) ich.push(inline(p.name));
      const sus = ks.length ? 'Bearbeitet ' + (ks.length > 1 ? 'die Karten ' + ks.map((c) => c.k).join(', ') : 'Karte ' + ks[0].k) + ' in der LernApp.' : inline(p.was || p.name);
      const o = { t: p.name || ('Phase ' + (i + 1)), min: p.minuten || 5, ich, sus, loesung: '' };
      if (ks.length) o.aufgaben = { modul: thema, id: modulId(r), karten: ks.map((c) => ({ k: c.k, gruppe: c.gruppe, titel: c.titel, pflicht: true, partner: false, rechner: false,
        pruefbar: !!c.pruefbar, grafik: '', text: c.text + aufgabeExtra(c.aufgabe, true, false),
        hilfen: c.hilfen, loesung: c.loesung || '', fehler: [] })) };
      return o;
    });
    const kartenStart = [];
    const ziel = [r.stunde.lernziel ? '<p><b>Lernziel:</b> ' + inline(r.stunde.lernziel) + '</p>' : '', r.stunde.vorwissen ? '<p><b>Vorwissen:</b> ' + inline(r.stunde.vorwissen) + '</p>' : '',
      r.reihe.titel ? '<p class="klein">Reihe: ' + inline(r.reihe.titel) + (r.reihe.aktuelle_zeile ? ' · Stunde ' + r.reihe.aktuelle_zeile : '') + '</p>' : ''].join('');
    kartenStart.push({ titel: 'Worum es heute geht', html: ziel + '<p class="klein">Diese LehrerApp enthält keine KI und lädt nichts aus dem Internet. Lösungen siehst nur du; ans Beamer-Fenster gehen sie erst, wenn du sie aufdeckst.</p>' });
    if (r.abschluss.plan_b) kartenStart.push({ titel: 'Plan B', html: html(r.abschluss.plan_b) });
    if (r.notizen) kartenStart.push({ titel: 'Notizen', html: html(r.notizen) });
    const klasse = r.klasse.kuerzel || [r.klasse.bildungsgang, r.klasse.jahrgang].filter(Boolean).join(' ') || 'Klasse';
    return { datum: '', titel: 'LehrerApp · ' + thema, url: '', hinweis: '', karten: kartenStart,
      bloecke: [{ u: 'U1', start: beginn, ende: uhrPlus(beginn, summe), klasse: esc(klasse), fach: esc(fach), raum: esc(opt.raum || '–'), thema: esc(thema), derivat: design(designId).id, phasen }],
      qr: {}, qrApp: {}, qrFeedback: {}, arbeiten: [], spiele: [] };
  }

  function lehrerApp(r, designId, opt) {
    opt = opt || {};
    const P = paket(); const d = design(designId, farbenAus(opt));
    const geruest = geruestMuster(opt.rotstift === false ? geruestKlasse(P.geruest, d.thema) : P.geruest, musterId(opt.muster));
    const tag = tagAusBlock(r, designId, opt);
    const th = d.thema;
    const core = P.coreCss;
    const themen = {}; themen[d.id] = { css: /:root\{[\s\S]*?\}/.exec(core)[0] + '\n' + th.css + '\n' + schriftCss(opt.schrift, opt.fonts) + '\n' + FORMEL_CSS, hg: th.hg, akz: th.akz, funk: th.funk };
    const pixel = { figur: {}, pult: '', sitzt: '', laeuft: '', themen, lowpoly: lowpolyJs(geruest) };
    // Datum: Die Stunde liegt heute zur gewählten Uhrzeit, solange sie noch nicht vorbei ist (dann zählt die LehrerApp
    // herunter und läuft zur Stunde von selbst). Ist sie heute schon vorbei, liegt sie morgen: Die LehrerApp zeigt dann
    // die Übersicht. ▶ Start beginnt jederzeit einen Testlauf mit voller Länge.
    const ende = tag.bloecke[0].ende.split(':').map(Number);
    const heute = "(function(){var d=new Date();if(d.getHours()*60+d.getMinutes()>=" + (ende[0] * 60 + ende[1]) + ")d.setDate(d.getDate()+1);" +
      "return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');})()";
    const skript = MENUE_JS + HILFE_CSS + '<style id="grafik-dunkel">' + grafikDunkelCss(core) + '</style>\n' +
      '<script id="formeln-js">\n' + imSkript(formelnJs(P.coreJs)) + '</script>\n' +
      '<script>\nconst TAG = ' + json(tag) + ';\nTAG.datum = ' + heute + ';\nconst PIXEL = ' + json(pixel) + ';\n' +
      imSkript(flicken(P.lehrerappJs, FLICKEN_LEHRER, 'lehrerapp.js')) + '\n</script>';
    const knoepfe = '<button id="b_beamer" type="button" title="Zweites Fenster für den Beamer: Timer, Phase, Auftrag – Lösungen nur, wenn du sie aufdeckst">' +
      '<span class="bb-sym" aria-hidden="true">▣</span><span class="bb-txt">Beamer-Fenster</span></button>' +
      '<button id="b_hilfe" type="button" title="So geht’s: kurze Erklärung der LehrerApp" aria-label="So geht’s">?</button>' + MENUE_HTML;
    let g = geruest.replace('<span class="plakette">LEHRKRAFT</span>', '');
    const titel = 'LehrerApp – ' + (r.stunde.thema || 'Stunde');
    g = g.split('{{TITEL}}').join(esc(titel)).split('{{KOPF}}').join('LehrerApp')
      .replace('<!--{{KOPFKNOEPFE}}-->', () => knoepfe).replace('<!--{{INHALT}}-->', '').replace('/*{{EXTRA_CSS}}*/', () => schriftCss(opt.schrift, opt.fonts) + FORMEL_CSS).replace('<!--{{SKRIPT}}-->', () => skript);
    if (/\{\{[A-Z_]+\}\}/.test(g)) throw new Error('Gerüst: Platzhalter nicht ersetzt');
    return g;
  }

  // ---------- Druck (druck_bauen.py + plakat.py) ----------
  const DRUCK_THEMES = {
    terminal: { h2: '#2e6a42', akz: '#509b4b', badge: '#141020', btxt: '#7bcf5c', kbg: '#1a453b', bg: '#ffffff', lbg: '#eef5e8', mono: true },
    atelier: { h2: '#7f3b86', akz: '#b45eb3', badge: '#4d2352', btxt: '#ffffff', kbg: '#7f3b86', bg: '#ffffff', lbg: '#f4ecf5', mono: false },
    blaupause: { h2: '#0f4da3', akz: '#0e82ce', badge: '#0d2f6d', btxt: '#41f3fc', kbg: '#0f4da3', bg: '#ffffff', lbg: '#eaf2fb', mono: false },
    werkstatt: { h2: '#4e5371', akz: '#f7ac37', badge: '#393a56', btxt: '#fbdf6b', kbg: '#393a56', bg: '#ffffff', lbg: '#f2f2f5', mono: false },
    lehrkraft: { h2: '#c42c36', akz: '#c42c36', badge: '#781f2c', btxt: '#ffffff', kbg: '#c42c36', bg: '#fdf8f0', lbg: '#f6ead6', mono: false },
  };
  const VERLAUF = {
    terminal: [['#141020', '#0f2738', '#1a453b', '#2e6a42', '#509b4b'], ['#7bcf5c']],
    atelier: [['#26243a', '#4d2352', '#7f3b86', '#b45eb3', '#0f4da3'], ['#41f3fc', '#e38dd6']],
    werkstatt: [['#141020', '#393a56', '#4e5371', '#67708b'], ['#f7ac37', '#fbdf6b']],
    blaupause: [['#0f2738', '#0d2f6d', '#0f4da3', '#0e82ce', '#13b2f2'], ['#41f3fc', '#ffffff']],
    lehrkraft: [['#781f2c', '#c42c36', '#ed5259', '#fe979b', '#e5ae78', '#f0d2af'], ['#f0d2af', '#781f2c']],
  };
  // Druckstreifen oben (210 × 13 mm) im gewählten Muster; Low-Poly wie bisher
  function streifenFormen(muster, V) { return musterFormen(musterId(muster), 210, 13, V[0], V[1], V[1], 7.5, 20261126, false); }
  function druckFarben(id, farben, lehrer) {
    if (lehrer) return { T: DRUCK_THEMES.lehrkraft, V: VERLAUF.lehrkraft };
    const key = DESIGNS[id] ? id : STANDARD; let T = Object.assign({}, DRUCK_THEMES[key]); let V = VERLAUF[key].map((x) => x.slice());
    const F = farbenAus(farben);
    if (F.haupt || F.neben) { const um = umfaerber(key, F, '', T.bg);
      ['h2', 'badge', 'btxt', 'kbg', 'lbg'].forEach((k) => { T[k] = um(T[k]); }); V = V.map((l) => l.map(um));
      const ziel = F[gruppe(key, T.akz)]; if (ziel) T.akz = treu(ziel, T.bg, 4.5); } // Randstreifen und Lösungskante in der gewählten Farbe (weiße Schrift am Rand)
    return { T, V };
  }

  function druck(r, designId, art, opt) {
    opt = opt || {};
    const lehrer = art === 'lehrer';
    const { T, V } = druckFarben(designId, farbenAus(opt), lehrer && opt.rotstift !== false);
    const STREIFEN = musterSvg(streifenFormen(opt.muster, V), 210, 13, 'streifen');
    const MONO = "Consolas,'DejaVu Sans Mono',monospace";
    const thema = r.stunde.thema || 'Stunde';
    const klasse = r.klasse.kuerzel || [r.klasse.bildungsgang, r.klasse.jahrgang].filter(Boolean).join(' ');
    const kopfzeile = [klasse, fachName(r), r.reihe.titel].filter(Boolean).join(' · ');
    const alle = karten(r, true);
    const ph = zuordnen(r);
    const kartenHtml = (c, mitL) => {
      let h = `<div class="karte"><h2><span class="k">${esc(c.k)}</span>${esc(c.titel)}</h2>${c.text}`;
      h += aufgabeExtra(c.aufgabe, mitL, true);
      if (!mitL && (!c.aufgabe || c.aufgabe.typ === 'zahl')) h += '<div class="linien"></div>';
      if (mitL && c.hilfen.length) h += '<p class="klein"><b>Hilfe:</b> ' + c.hilfen.join(' ').replace(/<\/?p>/g, '') + '</p>';
      if (mitL && c.loesung) h += '<div class="loesung"><b>Lösung:</b>' + c.loesung + '</div>';
      return h + '</div>';
    };
    // Seiten als Blöcke; aufgeteilt wird beim Öffnen im Browser (misst die echte Höhe, wie die Prüfung in druck_bauen.py)
    let seiten;
    if (lehrer) {
      const exitK = alle.find((c) => c.gruppe === 'Exit-Ticket');
      const tab = '<table><tr><th>Phase</th><th>Min.</th><th>Was passiert</th><th>Karten</th></tr>' + ph.map((p, i) => {
        const ks = alle.filter((c) => c._nr != null && p.aufgaben.some((a) => a.nr === c._nr)).map((c) => c.k);
        if (exitK && i === ph.length - 1) ks.push(exitK.k);
        return `<tr><td>${esc(p.name)}</td><td>${p.minuten}${p.geschaetzt ? '*' : ''}</td><td>${inline(p.was)}</td><td>${ks.join(', ')}</td></tr>`; }).join('') + '</table>' +
        (ph.some((p) => p.geschaetzt) ? '<p class="klein">* Minuten geschätzt, weil der Block keine angibt.</p>' : '');
      const ziel = `<div class="karte voll"><h2>Lernziel</h2><p>${inline(r.stunde.lernziel)}</p>${r.stunde.vorwissen ? '<p class="klein"><b>Vorwissen:</b> ' + inline(r.stunde.vorwissen) + '</p>' : ''}</div>`;
      const rest = [r.abschluss.plan_b ? `<div class="karte voll"><h2>Plan B</h2>${html(r.abschluss.plan_b)}</div>` : '', r.notizen ? `<div class="karte voll"><h2>Notizen</h2>${html(r.notizen)}</div>` : ''].filter(Boolean);
      seiten = [{ badge: (r.stunde.dauer || '') + '<br>Min.', titel: thema, unter: 'Stundenverlauf mit Lösungen', bloecke: [ziel, tab].concat(rest) },
        { titel: 'Aufgaben und Lösungen', unter: 'Karten wie in der LernApp, hier mit Lösung', bloecke: alle.map((c) => kartenHtml(c, true)) }];
    } else {
      const ks = alle.map((c) => c.k);
      seiten = [{ badge: ks.length ? 'Karten<br>' + ks[0] + (ks.length > 1 ? '–' + ks[ks.length - 1] : '') : '', titel: thema, unter: r.stunde.lernziel ? inline(r.stunde.lernziel) : '',
        bloecke: alle.map((c) => kartenHtml(c, false)) }];
    }
    const SZ = schriftSatz(opt.schrift, opt.fonts), ant = (opt.fonts || {})['antonio-latin-700-normal'];
    const CSS = `${opt.schriften || ''}${SZ.css}${ant ? '@font-face{font-family:Antonio;font-weight:700;src:url(' + String(ant).replace(/^data:[^;,]*/, 'data:font/woff2') + ') format("woff2")}' : ''}
@page{size:A4;margin:0}*{box-sizing:border-box}
html{background:#d9dce4}body{margin:0;font:11pt/1.35 ${SZ.text};color:#1d284c}
.seite{background:${T.bg};width:210mm;height:297mm;position:relative;padding:18mm 12mm 16mm;page-break-after:always;break-after:page;overflow:hidden;margin:0 auto}
.inhalt{height:263mm;display:flex;flex-direction:column}
.bloecke{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:3mm}
.halb .bloecke{gap:5mm}.halb .bloecke>*{flex:1 1 0;min-height:0;overflow:hidden;margin:0!important}
.halb .bloecke>.karte{border-width:.6mm}
.lang{height:auto;min-height:297mm}.lang .inhalt{height:auto}
.streifen{position:absolute;top:0;left:0;width:210mm;height:13mm}
.kopf{font-size:8pt;color:#8a90a8;margin:0 0 2mm;letter-spacing:.03em;font-family:${T.mono ? MONO : 'inherit'}}
h1{font:700 21pt/1 ${SZ.kopf};text-transform:uppercase;margin:0 0 1mm;letter-spacing:.02em;max-width:160mm}
.unter{font-size:10pt;margin:0 0 3mm;max-width:160mm}
h1+.linie{margin-top:4.5mm}
.linie{height:0;border-top:1.2mm solid #1d284c;position:relative;margin:0 0 5mm;flex:none}
.linie:after{content:"";position:absolute;left:30mm;top:-2.2mm;width:6mm;height:6mm;background:${T.bg};border-left:1.2mm solid #1d284c;border-bottom:1.2mm solid #1d284c;transform:rotate(-45deg)}
.badge{position:absolute;right:12mm;top:15mm;width:22mm;height:22mm;border-radius:50%;background:${T.badge};color:${T.btxt};font:700 10pt/1.05 ${T.mono ? MONO : "Antonio,'Arial Narrow',sans-serif"};text-transform:uppercase;display:flex;align-items:center;justify-content:center;text-align:center;transform:rotate(-8deg)}
.karte{border:.5mm dashed #1d284c;border-radius:3mm;padding:3.5mm 5mm;position:relative;font-size:10.5pt;margin:0}
.karte h2{font:700 15pt/1 ${SZ.kopf};text-transform:uppercase;margin:0 0 2mm;color:${T.h2}}
.karte .k{float:right;margin:-1mm 0 1mm 3mm;width:11mm;height:11mm;border-radius:50%;background:${T.kbg};color:#fff;font:700 13pt/11mm ${T.mono ? MONO : "Antonio,'Arial Narrow',sans-serif"};text-align:center}
.karte ol,.karte ul{margin:1mm 0 0;padding-left:5mm}.karte p{margin:1.5mm 0}
.karte pre{font:9.5pt/1.35 ${MONO};white-space:pre-wrap;background:${T.lbg};padding:2mm 3mm;border-radius:2mm;margin:1.5mm 0}
.karte code{font-family:${MONO};font-size:.92em}
ul.wahl{list-style:none;padding-left:1mm}ul.wahl li{margin:1.2mm 0}
.linien{flex:1 1 auto;min-height:24mm;margin:3mm 0 0;background:repeating-linear-gradient(to bottom,transparent 0,transparent calc(8mm - .3mm),#b7bccb calc(8mm - .3mm),#b7bccb 8mm)}
.halb .karte:not(:has(ul.wahl)){display:flex;flex-direction:column}
.loesung{background:${T.lbg};border-left:1.2mm solid ${T.akz};padding:2mm 3mm;margin:2mm 0}.loesung p:first-of-type{margin-top:.5mm}
.klein{font-size:9pt;color:#4a5272}
table{border-collapse:collapse;width:100%;margin:0}td,th{border:.3mm solid #1d284c;padding:1.6mm 2mm;vertical-align:top;text-align:left;font-size:10pt}
th{font:700 10pt ${SZ.text};background:${T.lbg}}
.rand{position:absolute;left:0;top:13mm;bottom:0;width:5mm;background:${T.akz};color:#fff;font:700 8pt/5mm Antonio,sans-serif;letter-spacing:.3em;writing-mode:vertical-rl;transform:rotate(180deg);text-align:center}
.fuss{position:absolute;left:12mm;right:12mm;bottom:5mm;display:flex;justify-content:space-between;font-size:8pt;color:#8a90a8}
.namen{display:flex;gap:6mm;font-size:9pt;color:#4a5272;margin:0 0 3mm;max-width:160mm}.namen span{flex:1;border-bottom:.3mm solid #1d284c;padding-bottom:4mm}
.druckknopf{position:fixed;top:12px;right:12px;z-index:5;font:700 14px system-ui,sans-serif;background:#1d284c;color:#fff;border:0;border-radius:999px;padding:12px 20px;cursor:pointer;min-height:44px}
@media screen{body{padding:16px 0}.seite{margin:0 auto 16px;box-shadow:0 4px 20px rgba(0,0,0,.18)}}
@media print{html{background:none}.druckknopf{display:none}.seite{margin:0;box-shadow:none}}
${FORMEL_CSS}`;
    const daten = { lehrer, kopf: kopfzeile, fuss: [klasse, fachName(r)].filter(Boolean).join(' · ') + (lehrer ? ' · Nur für die Lehrkraft' : ''), seiten };
    // Seiten füllen: Schülerseiten höchstens zwei Blöcke, jeder bekommt die halbe Fläche (wie druck_bauen.py);
    // passt ein Block nicht in seine Hälfte, kommt er allein auf eine Seite. Lehrkraft: so viele Blöcke, wie passen.
    const LAYOUT = `(function(){var D=${json(daten)},S=${json(STREIFEN)},body=document.getElementById('seiten');
function seite(s,erste,halb){var d=document.createElement('div');d.className='seite'+(halb?' halb':'');
d.innerHTML=S+(D.lehrer?'<div class="rand">LEHRKRAFT · NICHT AUSTEILEN</div>':'')+(erste&&s.badge?'<div class="badge">'+s.badge+'</div>':'')+'<div class="inhalt"><p class="kopf">'+D.kopf+'</p>'+(erste?'<h1>'+s.titel+'</h1>'+(s.unter?'<p class="unter">'+s.unter+'</p>':'')+(D.lehrer?'':'<div class="namen"><span>Name</span><span>Datum</span></div>')+'<div class="linie"></div>':'')+'<div class="bloecke"></div></div><div class="fuss"><span>'+D.fuss+'</span><span class="sz"></span></div>';
body.appendChild(d);F(d);return d;}
function F(x){try{formelnSetzen(x);}catch(e){}}
function voll(b){return b.scrollHeight>b.clientHeight+2;}
function zuViel(p){var bl=p.querySelector('.bloecke');if(p.classList.contains('halb')){return [].some.call(bl.children,voll);}return voll(bl);}
D.seiten.forEach(function(s){var i=0,erste=true;if(!s.bloecke.length){seite(s,true,false);return;}
while(i<s.bloecke.length){var halb=!D.lehrer,p=seite(s,erste,halb),bl=p.querySelector('.bloecke'),n=0;
 while(i<s.bloecke.length&&(!halb||n<2)){var t=document.createElement('div');t.innerHTML=s.bloecke[i];var b=t.firstElementChild;bl.appendChild(b);F(b);
  if(zuViel(p)){if(n===0){if(halb){p.classList.remove('halb');}if(zuViel(p))p.classList.add('lang');i++;n++;break;}bl.removeChild(b);break;}i++;n++;}
 erste=false;}});
var alle=document.querySelectorAll('.seite');[].forEach.call(alle,function(p,k){p.querySelector('.sz').textContent='Seite '+(k+1)+'/'+alle.length;});
document.body.setAttribute('data-seiten',alle.length);})();`;
    const titel = (lehrer ? 'Stundenblatt' : 'Arbeitsblatt') + ' – ' + thema;
    return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titel)}</title><style>${CSS}</style></head><body>
<button class="druckknopf" type="button" onclick="window.print()">Drucken oder als PDF sichern</button>
<div id="seiten"></div>
<script>${imSkript(formelnJs(paket().coreJs))}</script>
<script>${LAYOUT}</script>
<script>window.addEventListener('load',function(){setTimeout(function(){try{window.print()}catch(e){}},600)});</script></body></html>`;
  }

  // ---------- Druck als Word (.docx), gleicher Inhalt wie druck(), zum Weiterbearbeiten ----------
  // Ohne Bibliothek: ein .docx ist ein ZIP mit vier XML-Dateien; gespeichert wird unkomprimiert (Word liest das).
  // Überschriften nutzen die Word-Formatvorlagen „Überschrift 1/2“, damit die Lehrkraft das Blatt normal bearbeiten kann.
  const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function utf8(s) { return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s) : Uint8Array.from(Buffer.from(s, 'utf8')); }
  function zip(dateien) { // [[name, text oder Uint8Array]] -> Uint8Array (ZIP, Methode „gespeichert“)
    const teile = [], verz = []; let pos = 0;
    const u16 = (v) => [v & 255, v >>> 8 & 255], u32 = (v) => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255];
    dateien.forEach(([name, text]) => {
      const n = utf8(name), d = typeof text === 'string' ? utf8(text) : text, c = crc32(d);
      const gemeinsam = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0)];
      const kopf = Uint8Array.from([...u32(0x04034b50), ...gemeinsam]);
      verz.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...gemeinsam, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(pos)]), n);
      teile.push(kopf, n, d); pos += kopf.length + n.length + d.length;
    });
    const vl = verz.reduce((s, x) => s + x.length, 0);
    const ende = Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(dateien.length), ...u16(dateien.length), ...u32(vl), ...u32(pos), ...u16(0)]);
    const alle = teile.concat(verz, [ende]), aus = new Uint8Array(alle.reduce((s, x) => s + x.length, 0));
    let o = 0; alle.forEach((x) => { aus.set(x, o); o += x.length; });
    return aus;
  }
  function xesc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  // Text wie txt(): Zeilen bleiben, `code` und **fett** werden hervorgehoben
  function wLaeufe(s, fett) {
    return String(s == null ? '' : s).split('\n').map((zeile, i) => (i ? '<w:r><w:br/></w:r>' : '') +
      zeile.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).filter(Boolean).map((t) => {
        let rpr = fett ? '<w:b/>' : '';
        if (/^`.*`$/.test(t)) { t = t.slice(1, -1); rpr += '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>'; }
        else if (/^\*\*.*\*\*$/.test(t)) { t = t.slice(2, -2); rpr = '<w:b/>'; }
        if (rpr.includes('Consolas')) return '<w:r><w:rPr>' + rpr + '</w:rPr><w:t xml:space="preserve">' + xesc(t) + '</w:t></w:r>';
        return wFormel(formel(t), rpr);
      }).join('')).join('');
  }
  // Formelsatz im Word: Hoch- und Tiefzahlen als normale Läufe, Brüche und Wurzeln als Word-Formel (OMML)
  function wFormel(ks, rpr) {
    const lauf = (t, extra) => '<w:r>' + (rpr || extra ? '<w:rPr>' + (rpr || '') + (extra || '') + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + xesc(t) + '</w:t></w:r>';
    const flach = (ks2) => ks2.map((k) => (k.t === 'text' ? k.s : k.t === 'liste' ? flach(k.k) : k.t === 'hoch' ? '^' + flach(k.k) : k.t === 'tief' ? '_' + flach(k.k) :
      k.t === 'bruch' ? '(' + flach(k.z) + ')/(' + flach(k.n) + ')' : '√(' + flach(k.x) + ')')).join('');
    const mr = (t) => (t ? '<m:r><m:t xml:space="preserve">' + xesc(t) + '</m:t></m:r>' : '');
    const mathe = (ks2) => { // Knotenliste → OMML; Hoch/Tief nehmen das letzte Zeichen (oder die letzte Klammer) davor als Basis
      const teile = [];
      ks2.forEach((k) => {
        if (k.t === 'text') teile.push(mr(k.s));
        else if (k.t === 'liste') teile.push(mathe(k.k));
        else if (k.t === 'bruch') teile.push('<m:f><m:num>' + mathe(k.z) + '</m:num><m:den>' + mathe(k.n) + '</m:den></m:f>');
        else if (k.t === 'wurzel') teile.push('<m:rad><m:radPr>' + (k.wo ? '' : '<m:degHide m:val="1"/>') + '</m:radPr><m:deg>' + mr(k.wo) + '</m:deg><m:e>' + mathe(k.x) + '</m:e></m:rad>');
        else {
          let basis = '';
          const letzt = teile.length ? teile[teile.length - 1] : '';
          const m = /<m:r><m:t xml:space="preserve">([\s\S]*)<\/m:t><\/m:r>$/.exec(letzt);
          if (m && m[1]) { const roh = m[1]; teile[teile.length - 1] = letzt.slice(0, letzt.length - m[0].length) + mr(roh.slice(0, -1)); basis = mr(roh.slice(-1)); }
          else if (letzt) { teile.pop(); basis = letzt; }
          const tag = k.t === 'hoch' ? 'sSup' : 'sSub', arg = k.t === 'hoch' ? 'sup' : 'sub';
          teile.push('<m:' + tag + '><m:e>' + basis + '</m:e><m:' + arg + '>' + mathe(k.k) + '</m:' + arg + '></m:' + tag + '>');
        }
      });
      return teile.join('');
    };
    return ks.map((k) => {
      if (k.t === 'text') return lauf(k.s);
      if (k.t === 'hoch' || k.t === 'tief') {
        const innen = k.k.some((x) => x.t === 'bruch' || x.t === 'wurzel');
        return innen ? lauf((k.t === 'hoch' ? '^(' : '_(') + flach(k.k) + ')') : lauf(flach(k.k), '<w:vertAlign w:val="' + (k.t === 'hoch' ? 'superscript' : 'subscript') + '"/>');
      }
      if (k.t === 'liste') return wFormel(k.k, rpr);
      return '<m:oMath>' + mathe([k]) + '</m:oMath>';
    }).join('');
  }
  function wAbs(inhalt, stil, ppr) { return '<w:p>' + (stil || ppr ? '<w:pPr>' + (stil ? '<w:pStyle w:val="' + stil + '"/>' : '') + (ppr || '') + '</w:pPr>' : '') + inhalt + '</w:p>'; }
  function wTabelle(zeilen, breiten, akz) {
    const zelle = (t, i, kopf) => '<w:tc><w:tcPr><w:tcW w:w="' + breiten[i] + '" w:type="dxa"/>' + (kopf ? '<w:shd w:val="clear" w:color="auto" w:fill="' + akz + '"/>' : '') +
      '</w:tcPr>' + wAbs(kopf ? '<w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr><w:t xml:space="preserve">' + xesc(t) + '</w:t></w:r>' : wLaeufe(t), '', '<w:spacing w:after="0"/>') + '</w:tc>';
    return '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:tblBorders>' +
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => '<w:' + k + ' w:val="single" w:sz="4" w:space="0" w:color="BBBBBB"/>').join('') +
      '</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      breiten.map((b) => '<w:gridCol w:w="' + b + '"/>').join('') + '</w:tblGrid>' +
      zeilen.map((z, j) => '<w:tr>' + (j === 0 ? '<w:trPr><w:tblHeader/></w:trPr>' : '') + z.map((t, i) => zelle(t, i, j === 0)).join('') + '</w:tr>').join('') + '</w:tbl>' + wAbs('');
  }
  function word(r, designId, art, opt) {
    opt = opt || {};
    const lehrer = art === 'lehrer';
    const { T, V } = druckFarben(designId, farbenAus(opt), lehrer && opt.rotstift !== false); // dieselben Farben wie druck(): Papier ist hell
    const streifen = musterPng(streifenFormen(opt.muster, V), 210, 13, 992, 61); // derselbe Streifen wie im Druck, als Bild in der Kopfzeile
    const hx = (c) => c.replace('#', '').toUpperCase();
    const akz = hx(T.akz), titelFarbe = hx(T.h2), mut = '5A5F6E';
    const [wText, kopfSchrift] = schriftWahl(opt.schrift).word; const schrift = wText; // installierte Schriften: die eigenen sind in Word meist nicht da
    const titel = r.stunde.thema || 'Stunde';
    const linien = (n) => Array.from({ length: n }, () => wAbs('', 'Linie')).join(''); // Schreiblinien, löschbar
    const rand = '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="' + akz + '"/></w:pBdr><w:ind w:left="200"/>';
    const wLoesung = (name, text) => wAbs('<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">' + name + '</w:t></w:r><w:r><w:br/></w:r>' + wLaeufe(text), '', rand + '<w:shd w:val="clear" w:color="auto" w:fill="' + hx(T.lbg) + '"/>');
    const k = [];
    k.push(wAbs(wLaeufe(titel), 'Title'));
    if (r.klasse.fach) k.push(wAbs('<w:r><w:rPr><w:color w:val="' + mut + '"/></w:rPr><w:t xml:space="preserve">' + xesc(r.klasse.fach) + '</w:t></w:r>'));
    if (!lehrer) k.push(wAbs('<w:r><w:t xml:space="preserve">Name: ______________________________    Datum: ______________</w:t></w:r>', '', '<w:spacing w:before="120" w:after="240"/>'));
    k.push(wAbs('<w:r><w:rPr><w:b/><w:color w:val="' + akz + '"/></w:rPr><w:t xml:space="preserve">' + (lehrer ? 'Lernziel: ' : 'Heute: ') + '</w:t></w:r>' + wLaeufe(r.stunde.lernziel), '', rand + '<w:spacing w:after="240"/>'));
    if (lehrer) {
      const zeilen = [['Phase', 'Min.', 'Was passiert']].concat(zuordnen(r).map((p) => [p.name, String(p.minuten == null ? '' : p.minuten),
        (p.was || '') + (p.aufgaben.length ? ' (Aufgabe ' + p.aufgaben.map((a) => a.nr).join(', ') + ')' : '')]));
      k.push(wTabelle(zeilen, [2100, 900, 6600], akz));
    }
    r.aufgaben.forEach((a) => {
      k.push(wAbs(wLaeufe(a.nr + '. ' + (a.titel || '')), 'Heading2'));
      if (a.text) k.push(wAbs(wLaeufe(a.text)));
      const einzug = '<w:ind w:left="300"/><w:spacing w:after="60"/>';
      if (a.auswahl.length) a.auswahl.forEach((x) => k.push(wAbs(wLaeufe((lehrer && x.richtig ? '☒ ' : '☐ ') + x.text), '', einzug)));
      else if (a.reihenfolge && a.reihenfolge.length) {
        if (!lehrer) k.push(wAbs(wLaeufe('Nummeriere in der richtigen Reihenfolge.'), '', '<w:rPr><w:color w:val="' + mut + '"/></w:rPr>'));
        (lehrer ? a.reihenfolge : gemischt(a.reihenfolge)).forEach((z, i) => k.push(wAbs(wLaeufe((lehrer ? (i + 1) + '. ' : '☐ ') + z), '', einzug)));
      } else if (!lehrer) k.push(linien(4));
      if (lehrer && a.ergebnis && a.ergebnis.length) k.push(wAbs('<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Ergebnis: </w:t></w:r>' +
        wLaeufe(a.ergebnis.map((f) => (f.label ? f.label + ' ' : '') + String(f.wert).replace('.', ',') + (f.einheit ? ' ' + f.einheit : '')).join(' · '))));
      if (lehrer && a.hilfe) k.push(wAbs('<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Hilfe: </w:t></w:r>' + wLaeufe(a.hilfe), '', '<w:rPr><w:color w:val="' + mut + '"/></w:rPr>'));
      if (lehrer && a.loesung) k.push(wLoesung('Lösung', a.loesung));
    });
    if (r.abschluss.exit_ticket) { k.push(wAbs(wLaeufe('Zum Schluss'), 'Heading2'), wAbs(wLaeufe(r.abschluss.exit_ticket))); if (!lehrer) k.push(linien(3)); }
    if (lehrer && r.abschluss.erwartung) k.push(wLoesung('Erwartung zum Exit-Ticket', r.abschluss.erwartung));
    if (lehrer && r.abschluss.plan_b) k.push(wAbs('<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Plan B: </w:t></w:r>' + wLaeufe(r.abschluss.plan_b)));
    if (lehrer && r.notizen) k.push(wAbs('<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Notizen: </w:t></w:r>' + wLaeufe(r.notizen)));
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const RN = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
    const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ' + W + ' ' + RN + '><w:body>' + k.join('') +
      '<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
    const stil = (id, name, rpr, ppr) => '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + name + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
      (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + '<w:rPr>' + rpr + '</w:rPr></w:style>';
    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles ' + W + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' + schrift + '" w:hAnsi="' + schrift + '" w:eastAsia="' + schrift + '" w:cs="' + schrift + '"/>' +
      '<w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="de-DE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      stil('Title', 'Title', '<w:rFonts w:ascii="' + kopfSchrift + '" w:hAnsi="' + kopfSchrift + '"/><w:b/><w:color w:val="' + titelFarbe + '"/><w:sz w:val="40"/>', '<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="' + akz + '"/></w:pBdr><w:spacing w:after="80"/>') +
      stil('Heading2', 'heading 2', '<w:rFonts w:ascii="' + kopfSchrift + '" w:hAnsi="' + kopfSchrift + '"/><w:b/><w:sz w:val="26"/>', '<w:keepNext/><w:spacing w:before="240" w:after="60"/><w:outlineLvl w:val="1"/>') +
      stil('Linie', 'Schreiblinie', '<w:sz w:val="24"/>', '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="BBBBBB"/><w:between w:val="single" w:sz="4" w:space="1" w:color="BBBBBB"/></w:pBdr><w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="exact"/>') +
      '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/></w:style></w:styles>';
    // Kopfzeile: Streifen über die ganze Seitenbreite am oberen Rand, hinter dem Text (lässt sich in Word anklicken und löschen)
    const cx = 7560000, cy = 468000; // 210 × 13 mm in EMU
    const kopf = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr ' + W + ' ' + RN +
      ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">' +
      '<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>' +
      '<wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="1" name="Streifen" descr="Zierstreifen"/>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="streifen.png"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>' +
      '</a:graphicData></a:graphic></wp:anchor></w:drawing></w:r></w:p></w:hdr>';
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
    return zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
        '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="' + REL + 'header" Target="header1.xml"/></Relationships>'],
      ['word/_rels/header1.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + REL + 'image" Target="media/streifen.png"/></Relationships>'],
      ['word/header1.xml', kopf],
      ['word/media/streifen.png', streifen],
      ['word/document.xml', doc],
      ['word/styles.xml', styles],
    ]);
  }

  // ---------- Stand-Block für „Nächste Stunde“ (BLOCKFORMAT.md 6) ----------
  function standBlock(r) {
    const z = ['KAIMLING-STAND v1', '## STAND', 'Version: ' + (r.stand.version || '0.1'), 'KI-Stufe: ' + (r.stand.ki_stufe || 1)];
    if (r.stand.ki) z.push('KI: ' + r.stand.ki);
    z.push('## KLASSE');
    [['Bildungsgang', 'bildungsgang'], ['Jahrgang', 'jahrgang'], ['Fach', 'fach'], ['Kürzel', 'kuerzel'], ['Geräte', 'geraete']]
      .forEach(([k, f]) => { if (r.klasse[f]) z.push(k + ': ' + r.klasse[f]); });
    z.push('## REIHE');
    if (r.reihe.titel) z.push('Titel: ' + r.reihe.titel);
    r.reihe.zeilen.forEach((x) => z.push(x.nr + '. ' + x.thema + (x.lernziel ? ' | ' + x.lernziel : '')));
    z.push('Aktuelle Zeile: ' + ((r.reihe.aktuelle_zeile || 1) + 1));
    z.push('ENDE KAIMLING-STAND');
    return z.join('\n');
  }

  const api = { VERSION, formel, formelHtml, FORMEL_CSS, DESIGNS, FARBEN, STANDARD, VORLAGEN, farbenAus, SCHRIFTEN, SCHRIFT_STANDARD, SCHRIFT_DATEIEN, schriftCss, MUSTER, MUSTER_STANDARD, musterFormen, musterSvg, musterPng, design, thema, kontrast, lum, leitfarbe, lehrerApp, lernApp, druck, word, standBlock, slug, zuordnen, karten,
    kernPaketAusOrdner, FLICKEN_CORE, FLICKEN_LEHRER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.kaimlingBaukern = api;
})(typeof window !== 'undefined' ? window : this);
