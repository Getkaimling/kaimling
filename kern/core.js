/* kAImling-Kern – in allen Apps identisch. Version siehe KERN_VERSION. */
const PM = (() => {
'use strict';
const KERN_VERSION = '0.1.0';
const S = { cfg: null, modules: [], byId: {}, items: [], seiten: [], begriffe: {}, st: null, memOnly: false, besucht: false };
const ASSETS = () => (window.PM_ASSETS || {});

/* ---------- Hilfen ---------- */
const qs = (s, r = document) => r.querySelector(s);
const qsa = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const m = html => `<span class="m">${html}</span>`;
function fmt(n, dig = 3) {
  if (!isFinite(n)) return '–';
  let v = Math.round(n * 10 ** dig) / 10 ** dig;
  if (Object.is(v, -0) || Math.abs(v) < 10 ** -(dig + 1)) v = 0;
  return String(v).replace('.', ',').replace('-', '−');
}
/* Artikel-Formen für Platzhalter in Aufgabentexten: Wechselt das Wort
   je Kontext, nie „die ${x}“ schreiben, sondern nomen(x, genus) mit g = 'm' | 'f' | 'n'. Felder: der, den, dem, des, ein, einen, einem,
   jeder, jeden, kein, im, am, groß geschrieben mit großem Anfang (Der, Ein, Jeder …), dazu wort und g.
   nomen('Freischaltcode', 'm').jeder → „jeder Freischaltcode“; nomen('Seriennummer', 'f').des → „der Seriennummer“. */
function nomen(wort, g = 'f') {
  const W = String(wort), mn = g === 'm' || g === 'n', gs = /(s|x|z|ß)$/.test(W) ? 'es' : 's';
  const a = (mask, neut, fem) => `${g === 'm' ? mask : g === 'n' ? neut : fem} ${W}`;
  const f = { wort: W, g, der: a('der', 'das', 'die'), den: a('den', 'das', 'die'), dem: a('dem', 'dem', 'der'), des: mn ? `des ${W}${gs}` : `der ${W}`,
    ein: a('ein', 'ein', 'eine'), einen: a('einen', 'ein', 'eine'), einem: a('einem', 'einem', 'einer'), jeder: a('jeder', 'jedes', 'jede'),
    jeden: a('jeden', 'jedes', 'jede'), kein: a('kein', 'kein', 'keine'), im: mn ? `im ${W}` : `in der ${W}`, am: mn ? `am ${W}` : `an der ${W}` };
  for (const k of Object.keys(f)) if (k !== 'wort' && k !== 'g') f[k[0].toUpperCase() + k.slice(1)] = f[k][0].toUpperCase() + f[k].slice(1);
  return f;
}
/** Dativ Plural für Platzhalter: „aus 18 Kartenleser“ → „aus 18 Kartenlesern“. Endung -n außer nach -n oder -s; bei mehreren Wörtern
    nur das erste („Rollen Siegelfolie“ bleibt). */
function dativPl(wort) {
  const [a, ...rest] = String(wort).split(' ');
  return [/[ns]$/.test(a) ? a : a + 'n', ...rest].join(' ');
}
/* Zahleingaben: liest jede gleichwertige Schreibweise.
   Komma/Punkt, Tausenderpunkt, Bruch, gemischte Zahl (1 1/2), Prozent (mit/ohne %), Einheit oder Währung dahinter,
   Terme wie 2·3, 1/10000, 10^-4, (1+2)/3. Die Prüfung rät nie: ist ein Punkt als Tausender- oder Dezimalpunkt lesbar
   (1.000), zählen beide Lesarten; „49,6 %“ zählt als 49,6 und als 0,496. */
function termWert(src, punktTausend) {
  let i = 0;
  const peek = () => src[i];
  function zahl() {
    const mt = /^\d[\d.,]*|^[.,]\d+/.exec(src.slice(i)); if (!mt) return NaN;
    i += mt[0].length; let t = mt[0];
    const pk = (t.match(/\./g) || []).length, kk = (t.match(/,/g) || []).length;
    if (pk && kk) { if (t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, ''); }
    else if (kk > 1) { if (!/^\d{1,3}(,\d{3})+$/.test(t)) return NaN; t = t.replace(/,/g, ''); }
    else if (kk) t = t.replace(',', '.');
    else if (pk > 1) { if (!/^\d{1,3}(\.\d{3})+$/.test(t)) return NaN; t = t.replace(/\./g, ''); }
    else if (pk && punktTausend && /^[1-9]\d{0,2}\.\d{3}$/.test(t)) t = t.replace('.', '');
    return /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : NaN;
  }
  function atom() {
    let v;
    if (peek() === '(') { i++; v = summe(); if (peek() !== ')') return NaN; i++; } else v = zahl();
    while (peek() === '%') { i++; v /= 100; }
    return v;
  }
  function potenz() { const b = vorz(); if (peek() === '^') { i++; return Math.pow(b, potenz()); } return b; }
  function vorz() { if (peek() === '-') { i++; return -vorz(); } if (peek() === '+') { i++; return vorz(); } return atom(); }
  function produkt() {
    let v = potenz();
    while (peek() === '*' || peek() === '/') { const o = src[i++], w = potenz(); v = o === '*' ? v * w : (w === 0 ? NaN : v / w); }
    return v;
  }
  function summe() { let v = produkt(); while (peek() === '+' || peek() === '-') { const o = src[i++], w = produkt(); v = o === '+' ? v + w : v - w; } return v; }
  const v = summe();
  return i === src.length ? v : NaN;
}
/** Liest eine Zahleingabe: { w: Lesarten (Werte, die als Eingabe gelten), prim: Hauptwert (Prozent als Anteil), pct: mit %-Zeichen }; null = nicht lesbar. */
function zahlLesen(str) {
  if (str == null) return null;
  let s = String(str).trim().replace(/[−–—‐‑‒﹣－]/g, '-').replace(/[＋﹢]/g, '+').replace(/[·⋅×]/g, '*').replace(/[:÷]/g, '/').replace(/ | | /g, ' ');
  s = s.replace(/^[a-zA-Z][\w′'’()_]*\s*[=≈]\s*/, '').replace(/^[≈=]\s*/, '').replace(/^[€$£]\s*/, '').trim();
  let pct = false;
  if (/(%|prozent)$/i.test(s)) { pct = true; s = s.replace(/\s*(%|prozent)$/i, ''); }
  else s = s.replace(/(?<=[\d)])\s*(?:[€$£]|eur(?:o)?|cent|ct|[\p{L}µ°Ω]+(?:\/\p{L}+)?[²³]?)\.?$/iu, '');
  s = s.trim();
  if (!s) return null;
  const gm = /^([-+]?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(s);
  if (gm) { const d = Number(gm[4]); if (!d) return null; const v = (gm[1] === '-' ? -1 : 1) * (Number(gm[2]) + Number(gm[3]) / d); return { w: pct ? [v / 100, v] : [v], prim: pct ? v / 100 : v, pct }; }
  s = s.replace(/\s+/g, '');
  const vals = [...new Set([termWert(s, false), termWert(s, true)])].filter(isFinite);
  if (!vals.length) return null;
  const w = pct ? vals.flatMap(v => [v / 100, v]) : vals;
  return { w, prim: pct ? vals[0] / 100 : vals[0], pct };
}
function parseNum(str) { const r = zahlLesen(str); return r ? r.prim : NaN; }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/* ---------- Zufall (seedbar) ---------- */
function makeRng(seed) {
  let a = (seed == null ? Math.floor(Math.random() * 2 ** 32) : seed) >>> 0;
  const next = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const R = {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: arr => arr[Math.floor(next() * arr.length)],
    nz: (lo, hi) => { let v; do { v = R.int(lo, hi); } while (v === 0); return v; },
    sign: () => (next() < .5 ? -1 : 1),
    chance: p => next() < p,
    shuffle: arr => { const b = arr.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
  };
  return R;
}

/* ---------- Polynome (Koeffizienten aufsteigend: c[i] gehört zu x^i) ---------- */
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const poly = {
  /** Koeffizienten von der höchsten Potenz abwärts angeben: poly.von(2,0,-3,1) = 2x³−3x+1 */
  von: (...hoch) => hoch.slice().reverse(),
  eval(c, x) { let y = 0; for (let i = c.length - 1; i >= 0; i--) y = y * x + c[i]; return y; },
  der(c, k = 1) { let r = c.slice(); for (let j = 0; j < k; j++) { r = r.slice(1).map((a, i) => a * (i + 1)); if (!r.length) r = [0]; } return r; },
  grad(c) { for (let i = c.length - 1; i > 0; i--) if (Math.abs(c[i]) > 1e-12) return i; return 0; },
  add(a, b) { const r = []; for (let i = 0; i < Math.max(a.length, b.length); i++) r[i] = (a[i] || 0) + (b[i] || 0); return r; },
  mul(a, b) { const r = new Array(a.length + b.length - 1).fill(0); a.forEach((x, i) => b.forEach((y, j) => { r[i + j] += x * y; })); return r; },
  skal(c, k) { return c.map(a => a * k); },
  /** (x − s)^n */
  potenz(s, n) { let r = [1]; for (let i = 0; i < n; i++) r = poly.mul(r, [-s, 1]); return r; },
  fn(c) { return x => poly.eval(c, x); },
  str(c) {
    const g = poly.grad(c); let out = '';
    for (let i = g; i >= 0; i--) {
      const a = c[i] || 0; if (Math.abs(a) < 1e-12) continue;
      const neg = a < 0, b = Math.abs(a);
      const zahl = (i > 0 && Math.abs(b - 1) < 1e-12) ? '' : fmt(b);
      const xt = i === 0 ? '' : i === 1 ? 'x' : 'x' + String(i).split('').map(d => SUP[d]).join('');
      out += out ? (neg ? ' − ' : ' + ') : (neg ? '−' : '');
      out += zahl + xt;
    }
    return out || '0';
  },
  ti(c) {
    const g = poly.grad(c); let out = '';
    for (let i = g; i >= 0; i--) {
      const a = c[i] || 0; if (Math.abs(a) < 1e-12) continue;
      const neg = a < 0, b = Math.abs(a);
      const zahl = (i > 0 && Math.abs(b - 1) < 1e-12) ? '' : String(+b.toFixed(6)) + (i > 0 ? '*' : '');
      const xt = i === 0 ? '' : i === 1 ? 'x' : 'x^' + i;
      out += out ? (neg ? '-' : '+') : (neg ? '-' : '');
      out += zahl + xt;
    }
    return out || '0';
  },
  /** reelle Nullstellen im Intervall (auch Berührstellen) */
  nullstellen(c, lo = -10, hi = 10) {
    const g = poly.grad(c);
    if (g === 0) return [];
    if (g === 1) { const x = -c[0] / c[1]; return x >= lo && x <= hi ? [x] : []; }
    const f = poly.fn(c), res = [], N = 1200;
    const tol = 1e-9 * (1 + Math.max(...c.map(Math.abs)));
    let xa = lo, ya = f(xa);
    if (ya === 0) res.push(xa);
    for (let i = 1; i <= N; i++) {
      const xb = lo + (hi - lo) * i / N, yb = f(xb);
      if (yb === 0) res.push(xb);
      else if (ya * yb < 0) {
        let l = xa, r = xb, fl = ya;
        for (let k = 0; k < 80; k++) { const mm = (l + r) / 2, fm = f(mm); if (fl * fm <= 0) r = mm; else { l = mm; fl = fm; } }
        res.push((l + r) / 2);
      }
      xa = xb; ya = yb;
    }
    for (const r of poly.nullstellen(poly.der(c), lo, hi)) if (Math.abs(f(r)) < tol * 50) res.push(r);
    res.sort((a, b) => a - b);
    const out = [];
    for (const r of res) if (!out.length || Math.abs(r - out[out.length - 1]) > 1e-5) out.push(Math.abs(r - Math.round(r)) < 1e-6 ? Math.round(r) : r);
    return out;
  },
  /** erste Ableitungsordnung ≥ ab, die an x0 nicht verschwindet */
  ersteNichtNull(c, x0, ab = 1) {
    const g = poly.grad(c);
    for (let k = ab; k <= g; k++) { const v = poly.eval(poly.der(c, k), x0); if (Math.abs(v) > 1e-7 * (1 + Math.max(...c.map(Math.abs)))) return { k, v }; }
    return null;
  },
  /** Art einer Stelle mit f′(x0)=0: 'hoch' | 'tief' | 'sattel' | null */
  art(c, x0) {
    const e = poly.ersteNichtNull(c, x0, 2); if (!e) return null;
    if (e.k % 2 === 0) return e.v > 0 ? 'tief' : 'hoch';
    return 'sattel';
  },
  /** Analyse: Extrem-, Sattel-, Wendepunkte im Intervall */
  analyse(c, lo = -10, hi = 10) {
    const f = poly.fn(c), d1 = poly.der(c), d2 = poly.der(c, 2);
    const krit = poly.nullstellen(d1, lo, hi).map(x => ({ x, y: f(x), art: poly.art(c, x) })).filter(p => p.art);
    const wende = poly.nullstellen(d2, lo, hi).filter(x => { const e = poly.ersteNichtNull(d2, x, 1); return e && e.k % 2 === 1; })
      .map(x => ({ x, y: f(x), sattel: Math.abs(poly.eval(d1, x)) < 1e-7 * (1 + Math.max(...c.map(Math.abs))) }));
    return { extrema: krit.filter(p => p.art !== 'sattel'), sattel: krit.filter(p => p.art === 'sattel'), wende };
  }
};

/* ---------- Funktionsplotter (liefert SVG-Text) ---------- */
let plotNr = 0;
function niceStep(range, ziel = 8) { const raw = range / ziel; const p = Math.pow(10, Math.floor(Math.log10(raw))); const f = raw / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; }
/* Automatischer y-Ausschnitt:
   alle Werte der Kurven im x-Bereich, der Flächen und Streifen in ihren Grenzen, Punkte, Marken und die x-Achse (y = 0) liegen im Bild.
   Polstellen und Ausreißer schneidet eine robuste Grenze ab (5 %- bis 95 %-Quantil plus dreifache Spannweite) statt der früheren
   festen Kappung bei ±40, die z. B. bei f(x) = 12x² − 192 die ganze Fläche unter der Achse abschnitt. yclamp kappt weiter, wenn gesetzt. */
function plotBereich(o = {}) {
  const xmin = o.xmin ?? -5, xmax = o.xmax ?? 5;
  if (o.ymin != null && o.ymax != null) return [o.ymin, o.ymax];
  const ys = [], probe = (f, a, b) => { if (typeof f !== 'function' || !(b >= a)) return; for (let i = 0; i <= 240; i++) { const y = f(a + (b - a) * i / 240); if (isFinite(y)) ys.push(y); } };
  for (const k of (o.kurven || [])) if (k.auto !== false) probe(k.f, xmin, xmax);
  for (const fl of (o.flaechen || [])) probe(fl.f, Math.max(fl.von, xmin), Math.min(fl.bis, xmax));
  for (const st of (o.streifen || [])) probe(st.f, st.von, st.bis);
  let lo, hi;
  if (ys.length) { ys.sort((a, b) => a - b); const q = p => ys[Math.round(p * (ys.length - 1))], a = q(.05), b = q(.95), sp = Math.max(b - a, 1);
    lo = Math.max(ys[0], a - 3 * sp); hi = Math.min(ys[ys.length - 1], b + 3 * sp); }
  else { lo = -5; hi = 5; }
  const fest = [0, ...(o.punkte || []).map(p => p.y), ...(o.marken || []).filter(mm => mm.y != null && !mm.gegen).map(mm => mm.y)].filter(isFinite);
  for (const v of fest) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  if (o.yclamp) { lo = Math.max(lo, -o.yclamp); hi = Math.min(hi, o.yclamp); }
  if (hi - lo < 4) { const mid = (hi + lo) / 2; lo = mid - 2; hi = mid + 2; }
  const pad = (hi - lo) * .1; lo -= pad; hi += pad;
  return [o.ymin ?? lo, o.ymax ?? hi];
}
function plot(o = {}) {
  const W = o.w || 600, H = o.h || 380;
  const xmin = o.xmin ?? -5, xmax = o.xmax ?? 5;
  const kurven = o.kurven || [];
  const [ymin, ymax] = plotBereich(o);
  /* Innenabstand: Pfeilspitzen, Beschriftung und Ursprung liegen im Rand, weil die weiße Karte runde Ecken hat und nichts angeschnitten werden darf */
  const ML = 40, MR = 26, MO = 26, MB = 30, iw = W - ML - MR, ih = H - MO - MB, re = ML + iw, un = MO + ih;
  const sx = x => ML + (x - xmin) / (xmax - xmin) * iw, sy = y => un - (y - ymin) / (ymax - ymin) * ih;
  const id = 'pmclip' + (++plotNr);
  const gx = o.schrittX || niceStep(xmax - xmin, iw / 60), gy = o.schrittY || niceStep(ymax - ymin, ih / 45);
  let g = '', t = '';
  for (let x = Math.ceil(xmin / gx) * gx; x <= xmax + 1e-9; x += gx) g += `<line class="gl" x1="${sx(x).toFixed(1)}" y1="${MO}" x2="${sx(x).toFixed(1)}" y2="${un}"/>`;
  for (let y = Math.ceil(ymin / gy) * gy; y <= ymax + 1e-9; y += gy) g += `<line class="gl" x1="${ML}" y1="${sy(y).toFixed(1)}" x2="${re}" y2="${sy(y).toFixed(1)}"/>`;
  /* Achsen schneiden sich sichtbar im Ursprung (liegt 0 außerhalb des Ausschnitts, sitzt die Achse am Rand), mit Pfeilspitzen */
  const axY = ymin <= 0 && ymax >= 0 ? sy(0) : (ymin > 0 ? un : MO), axX = xmin <= 0 && xmax >= 0 ? sx(0) : (xmin > 0 ? ML : re);
  g += `<line class="ax" x1="${ML - 10}" y1="${axY.toFixed(1)}" x2="${re + 12}" y2="${axY.toFixed(1)}"/><polygon class="axp" points="${re + 18},${axY.toFixed(1)} ${re + 8},${(axY - 4.5).toFixed(1)} ${re + 8},${(axY + 4.5).toFixed(1)}"/>`;
  g += `<line class="ax" x1="${axX.toFixed(1)}" y1="${un + 10}" x2="${axX.toFixed(1)}" y2="${MO - 12}"/><polygon class="axp" points="${axX.toFixed(1)},${MO - 18} ${(axX - 4.5).toFixed(1)},${MO - 8} ${(axX + 4.5).toFixed(1)},${MO - 8}"/>`;
  const tyx = Math.min(axY + 17, H - 6);
  for (let x = Math.ceil(xmin / gx) * gx; x <= xmax + 1e-9; x += gx) { if (Math.abs(x) < gx / 2) continue; g += `<line class="ax" x1="${sx(x).toFixed(1)}" y1="${(axY - 4).toFixed(1)}" x2="${sx(x).toFixed(1)}" y2="${(axY + 4).toFixed(1)}"/>`; t += `<text class="tk" x="${sx(x).toFixed(1)}" y="${tyx}" text-anchor="middle">${fmt(x)}</text>`; }
  const txy = axX - 8;
  for (let y = Math.ceil(ymin / gy) * gy; y <= ymax + 1e-9; y += gy) { if (Math.abs(y) < gy / 2 || Math.abs(sy(y) - axY) < 14) continue; g += `<line class="ax" x1="${(axX - 4).toFixed(1)}" y1="${sy(y).toFixed(1)}" x2="${(axX + 4).toFixed(1)}" y2="${sy(y).toFixed(1)}"/>`; t += `<text class="tk" x="${txy}" y="${(sy(y) + 5).toFixed(1)}" text-anchor="end">${fmt(y)}</text>`; }
  if (xmin <= 0 && xmax >= 0 && ymin <= 0 && ymax >= 0) t += `<text class="tk" x="${axX - 7}" y="${Math.min(axY + 17, H - 6)}" text-anchor="end">0</text>`;
  // Achsenbeschriftung an den Pfeilspitzen, bei Sachaufgaben mit Einheit
  t += `<text class="tk ax-name" x="${W - 3}" y="${axY - 9}" text-anchor="end" font-style="italic">${o.xText || 'x'}</text>`;
  t += `<text class="tk ax-name" x="${axX + 10}" y="${MO - 10}" font-style="italic">${o.yText || 'y'}</text>`;
  let inner = '';
  /* Flächen zwischen Graph und x-Achse: über der Achse `oben`, darunter `unten`; Streifen (Ober-/Untersumme) als Rechtecke */
  for (const fl of (o.flaechen || [])) {
    const N = 240; let teile = [], cur = null;
    for (let i = 0; i <= N; i++) { const x = fl.von + (fl.bis - fl.von) * i / N, y = fl.f(x), sg = y >= 0 ? 1 : -1;
      if (!cur || cur.s !== sg) { cur = { s: sg, pts: [] }; teile.push(cur); if (i > 0) cur.pts.push([fl.von + (fl.bis - fl.von) * (i - 1) / N, 0]); }
      cur.pts.push([x, y]); }
    for (const tl of teile) { const q = tl.pts; let d = `M${sx(q[0][0]).toFixed(1)} ${sy(0).toFixed(1)}`; q.forEach(([x, y]) => { d += ` L${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`; }); d += ` L${sx(q[q.length - 1][0]).toFixed(1)} ${sy(0).toFixed(1)} Z`;
      inner += `<path class="fl" d="${d}" style="fill:${tl.s > 0 ? (fl.oben || '#f4c95d') : (fl.unten || '#e58a8a')};opacity:${fl.deck ?? .75}"/>`; }
  }
  for (const st of (o.streifen || [])) { const dx = (st.bis - st.von) / st.n;
    for (let i = 0; i < st.n; i++) { const x = st.von + i * dx, y = st.f(st.rechts ? x + dx : x);
      inner += `<rect x="${sx(x).toFixed(1)}" y="${Math.min(sy(y), sy(0)).toFixed(1)}" width="${(sx(x + dx) - sx(x)).toFixed(1)}" height="${Math.abs(sy(0) - sy(y)).toFixed(1)}" style="fill:none;stroke:var(--plot-tinte, #555);stroke-width:1"/>`; } }
  for (const b of (o.baender || [])) { const x1 = Math.max(b.x1, xmin), x2 = Math.min(b.x2, xmax); if (x2 > x1) inner += `<rect x="${sx(x1)}" y="${MO}" width="${sx(x2) - sx(x1)}" height="${ih}" style="fill:${b.farbe};opacity:${b.deck ?? .12}"/>`; }
  const mitte = (ymin + ymax) / 2, weit = (ymax - ymin) * 6;
  for (const k of kurven) {
    let d = '', stift = false; const n = k.n || 420;
    for (let i = 0; i <= n; i++) {
      const x = xmin + (xmax - xmin) * i / n, y = k.f(x);
      if (!isFinite(y) || Math.abs(y - mitte) > weit) { stift = false; continue; }
      d += (stift ? 'L' : 'M') + sx(x).toFixed(2) + ' ' + sy(y).toFixed(2); stift = true;
    }
    inner += `<path d="${d}" fill="none" style="stroke:${k.farbe || 'var(--f)'};stroke-width:${k.breite || 3};${k.strich ? `stroke-dasharray:${k.strich};` : ''}stroke-linecap:round;stroke-linejoin:round"/>`;
  }
  for (const l of (o.linien || [])) inner += `<line x1="${sx(l.x1)}" y1="${sy(l.y1)}" x2="${sx(l.x2)}" y2="${sy(l.y2)}" style="stroke:${l.farbe || 'var(--plot-tinte, #555)'};stroke-width:${l.breite || 2};${l.strich ? `stroke-dasharray:${l.strich}` : ''}"/>`;
  let pk = '';
  for (const p of (o.punkte || [])) {
    if (p.x < xmin || p.x > xmax || p.y < ymin || p.y > ymax) continue;
    const X = sx(p.x), Y = sy(p.y), r = p.r || 6;
    pk += `<circle cx="${X}" cy="${Y}" r="${r}" style="fill:${p.hohl ? 'var(--plot-papier, #fff)' : (p.farbe || 'var(--plot-punkt, #26243a)')};stroke:${p.farbe || 'var(--plot-punkt, #26243a)'};stroke-width:2.5"/>`;
    if (p.text) { const links = X > re - 90; pk += `<text class="pl" x="${X + (links ? -10 : 10)}" y="${Y - 10}" text-anchor="${links ? 'end' : 'start'}" style="fill:${p.farbe || 'var(--plot-punkt, #26243a)'}">${p.text}</text>`; }
  }
  /* Kurvenbeschriftung (kurven[].text) neben der Kurve, nie auf einer Linie: Kandidaten am rechten Ende,
     dann weiter innen; gewählt wird die erste Stelle, deren Textkasten keinen Kurvenpunkt, keine Achse und keine andere Beschriftung trifft. */
  const belegt = [], frei = (b) => b.x >= ML - 2 && b.x + b.w <= W - 2 && b.y >= 2 && b.y + b.h <= H - 2
    && !belegt.some(c => b.x < c.x + c.w && c.x < b.x + b.w && b.y < c.y + c.h && c.y < b.y + b.h)
    && !(b.y < axY + 3 && axY - 3 < b.y + b.h) && !(b.x < axX + 3 && axX - 3 < b.x + b.w)
    && !kurven.some(k => { for (let i = 0; i <= 200; i++) { const x = xmin + (xmax - xmin) * i / 200, y = k.f(x); if (!isFinite(y) || y < ymin || y > ymax) continue;
      const X = sx(x), Y = sy(y); if (X > b.x - 4 && X < b.x + b.w + 4 && Y > b.y - 4 && Y < b.y + b.h + 4) return true; } return false; });
  belegt.push({ x: 0, y: axY + 4, w: W, h: 18 }, { x: axX - 44, y: 0, w: 40, h: H });   // Skalenzahlen beider Achsen
  const kasten = (txt, px) => ({ w: String(txt).replace(/<[^>]+>/g, '').length * (px * .58) + 6, h: px + 6 });
  // Marken (z. B. „??“ oder Teilflächen-Werte): fester Ort, Text mittig; zuerst gesetzt, damit die Kurvenbeschriftung ihnen ausweicht
  let mk = '';
  // `gegen: f` setzt die Marke auf die andere Seite der x-Achse als die Fläche an dieser Stelle (unter der Achse unterhalb der Skalenzahlen)
  for (const mm of (o.marken || [])) { const k = kasten(mm.text, 15), X = sx(mm.x), Y = mm.gegen ? axY + (mm.gegen(mm.x) >= 0 ? 32 : -14) : sy(mm.y ?? 0);
    belegt.push({ x: X - k.w / 2, y: Y - k.h / 2, w: k.w, h: k.h });
    mk += `<text class="pl mk" x="${X.toFixed(1)}" y="${(Y + 5).toFixed(1)}" text-anchor="middle" style="fill:${mm.farbe || 'var(--plot-punkt, #26243a)'}">${mm.text}</text>`; }
  for (const k of kurven) {
    if (!k.text) continue;
    const kb = kasten(k.text, 15), kand = [];
    for (const fr of [.97, .9, .8, .65, .5, .35]) {
      const x = xmin + (xmax - xmin) * fr, y = k.f(x); if (!isFinite(y) || y < ymin || y > ymax) continue;
      const X = sx(x), Y = sy(y);
      for (const [dx, dy, an] of [[-10, -12, 'e'], [-10, 14, 'e'], [10, -12, 's'], [10, 14, 's'], [-10, -28, 'e'], [-10, 30, 'e']])
        kand.push({ x: an === 'e' ? X + dx - kb.w : X + dx, y: Y + dy - kb.h / 2, w: kb.w, h: kb.h });
    }
    kand.push({ x: re - kb.w - 4, y: MO + 2, w: kb.w, h: kb.h }, { x: ML + 8, y: MO + 2, w: kb.w, h: kb.h }, { x: re - kb.w - 4, y: un - kb.h - 2, w: kb.w, h: kb.h }, { x: ML + 8, y: un - kb.h - 2, w: kb.w, h: kb.h });
    const b = kand.find(frei) || kand[kand.length - 4];
    belegt.push(b);
    mk += `<text class="pl kt" x="${(b.x + 3).toFixed(1)}" y="${(b.y + b.h - 6).toFixed(1)}" style="fill:${k.farbe || 'var(--f)'}">${k.text}</text>`;
  }
  pk += mk;
  let lg = '';
  (o.legende || []).forEach((e, i) => { lg += `<line x1="12" y1="${18 + i * 20}" x2="34" y2="${18 + i * 20}" style="stroke:${e.farbe};stroke-width:4;stroke-linecap:round"/><text class="lg" x="40" y="${23 + i * 20}" style="fill:${e.farbe}">${e.text}</text>`; });
  if (lg) lg = `<rect x="4" y="4" width="${o.legendeBreite || 70}" height="${(o.legende.length) * 20 + 8}" rx="6" style="fill:var(--plot-papier, #fff);opacity:.88"/>` + lg;
  return `<svg class="plot" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(o.titel || 'Funktionsgraph')}"><defs><clipPath id="${id}"><rect x="${ML}" y="${MO}" width="${iw}" height="${ih}"/></clipPath></defs>${g}<g clip-path="url(#${id})">${inner}</g>${t}${pk}${lg}</svg>`;
}
/** Zeiger-Position im SVG in x-Wert umrechnen */
function zeigerX(svg, ev, xmin, xmax) { const r = svg.getBoundingClientRect(); const cx = (ev.touches ? ev.touches[0].clientX : ev.clientX); return xmin + (cx - r.left) / r.width * (xmax - xmin); }

/* ---------- Speicher ---------- */
function speicherOK() { try { const k = '__pm_test'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; } }
const schluessel = (v = S.cfg.schema) => `kaimling.${S.cfg.app}.v${v}`;
function grundStand() { return { schema: S.cfg.schema, app: S.cfg.app, modules: {}, collection: {}, log: [], settings: {}, created: Date.now() }; }
function migriere(st) {
  if (!st || typeof st !== 'object') return grundStand();
  // Schema 1 ist der Ausgangspunkt. Spätere Schemata hier schrittweise hochziehen, nie Daten verwerfen.
  st.modules = st.modules || {}; st.collection = st.collection || {}; st.log = Array.isArray(st.log) ? st.log : []; st.settings = st.settings || {};
  st.schema = S.cfg.schema; st.app = S.cfg.app;
  return st;
}
function laden() {
  if (!speicherOK()) { S.memOnly = true; S.st = grundStand(); return; }
  let raw = null;
  for (let v = S.cfg.schema; v >= 1 && !raw; v--) { try { raw = localStorage.getItem(schluessel(v)); } catch (e) { /* weiter */ } }
  try { S.st = migriere(raw ? JSON.parse(raw) : null); S.besucht = !!raw; }
  catch (e) { try { localStorage.setItem(schluessel() + '.defekt.' + Date.now(), raw); } catch (_) { /* egal */ } S.st = grundStand(); }
  speichern();
}
function speichern() {
  S.st.saved = Date.now();
  if (S.memOnly) return;
  try { localStorage.setItem(schluessel(), JSON.stringify(S.st)); } catch (e) { S.memOnly = true; banner(); }
}
function ms(id) { return S.st.modules[id] || (S.st.modules[id] = { seen: false, rounds: 0, bestTest: 0, unlocked: false }); }
const ST_LABEL = { offen: 'offen', geuebt: 'geübt', erschlossen: 'erschlossen' };
function status(id) { const s = S.st.modules[id]; if (!s) return 'offen'; if (s.unlocked) return 'erschlossen'; if (s.rounds > 0 || s.bestTest > 0) return 'geuebt'; return 'offen'; }
/* „Neu seit dem letzten Update“: S.st.bekannt hält die Modul-IDs, die dieses Gerät schon kennt.
   Beim ersten Start (oder alter Speicherstand ohne Liste) gilt alles Vorhandene als bekannt; Module einer
   neueren App-Version fehlen in der Liste und sind farbig markiert, bis sie einmal geöffnet wurden. */
function bekanntPruefen() {
  if (Array.isArray(S.st.bekannt)) return;
  S.st.bekannt = S.modules.map(x => x.id); speichern();
}
function istNeu(id) { return Array.isArray(S.st.bekannt) && !S.st.bekannt.includes(id); }
function alsBekannt(id) { if (istNeu(id)) { S.st.bekannt.push(id); speichern(); } }
function zusammenfuehren(a, b) {
  const r = JSON.parse(JSON.stringify(a));
  for (const [id, x] of Object.entries(b.modules || {})) {
    const t = r.modules[id] || (r.modules[id] = { seen: false, rounds: 0, bestTest: 0, unlocked: false });
    t.seen = t.seen || !!x.seen; t.rounds = Math.max(t.rounds || 0, +x.rounds || 0);
    t.bestTest = Math.max(t.bestTest || 0, +x.bestTest || 0); t.unlocked = t.unlocked || !!x.unlocked;
    if (x.uaBis != null) t.uaBis = Math.max(t.uaBis || 0, +x.uaBis || 0);
    // Aufgabenvariation: Gedächtnis vereinigen, Ziehbeutel und Vorrunde nur übernehmen, wenn hier noch keine sind
    if (Array.isArray(x.gd)) t.gd = [...new Set([...(Array.isArray(t.gd) ? t.gd : []), ...x.gd])].slice(-GEDAECHTNIS);
    if (!Array.isArray(t.beutel) && Array.isArray(x.beutel)) t.beutel = x.beutel.slice();
    if (!Array.isArray(t.letzte) && Array.isArray(x.letzte)) t.letzte = x.letzte.slice();
    for (const [k, u] of Object.entries(x.ua || {})) {
      const z = (t.ua || (t.ua = {}))[k] || (t.ua[k] = { h: 0, l: false, ok: false });
      z.h = Math.max(z.h || 0, +u.h || 0); z.l = z.l || !!u.l; z.ok = z.ok || !!u.ok; if (!z.e && Array.isArray(u.e)) z.e = u.e;
    }
  }
  for (const [id, x] of Object.entries(b.collection || {})) {
    const t = r.collection[id] || (r.collection[id] = { n: 0, shiny: 0 });
    t.n = Math.max(t.n, +x.n || 0); t.shiny = Math.max(t.shiny, +x.shiny || 0);
  }
  const gesehen = new Set(r.log.map(l => l.t + '|' + l.item));
  for (const l of (b.log || [])) { const k = l.t + '|' + l.item; if (!gesehen.has(k)) { r.log.push(l); gesehen.add(k); } }
  // Lerntagebuch: Einträge über ihre ID zusammenführen, der zuletzt geänderte gewinnt;
  // gelöschte Einträge bleiben als Grabstein (x: true), damit eine alte Sicherung sie nicht zurückholt.
  if (Array.isArray(b.tagebuch)) {
    const tb = new Map((Array.isArray(r.tagebuch) ? r.tagebuch : []).map(e => [e.id, e]));
    for (const e of b.tagebuch) { if (!e || typeof e.id !== 'string') continue; const alt = tb.get(e.id); if (!alt || (+e.g || 0) > (+alt.g || 0)) tb.set(e.id, e); }
    r.tagebuch = [...tb.values()];
  }
  if (Array.isArray(b.bekannt)) r.bekannt = [...new Set([...(Array.isArray(r.bekannt) ? r.bekannt : []), ...b.bekannt])];
  if (!(r.settings && r.settings.avatar) && b.settings && b.settings.avatar) { r.settings = r.settings || {}; r.settings.avatar = b.settings.avatar; }
  if (!(r.settings && 'figur' in r.settings) && b.settings && 'figur' in b.settings) { r.settings = r.settings || {}; r.settings.figur = b.settings.figur; }
  if (!(r.settings && 'hell' in r.settings) && b.settings && 'hell' in b.settings) { r.settings = r.settings || {}; r.settings.hell = b.settings.hell; }
  if (!(r.settings && 'grafikHell' in r.settings) && b.settings && 'grafikHell' in b.settings) { r.settings = r.settings || {}; r.settings.grafikHell = b.settings.grafikHell; }
  { const sk = Math.max(+(r.settings && r.settings.sek) || 0, +(b.settings && b.settings.sek) || 0); if (sk) { r.settings = r.settings || {}; r.settings.sek = sk; } }   // Zeit in der App: der größere Wert gilt
  r.log.sort((x, y) => x.t - y.t); r.log = r.log.slice(-300);
  return r;
}
function exportText() { return JSON.stringify(Object.assign({}, S.st, { exportiert: new Date().toISOString(), kern: KERN_VERSION, appVersion: S.cfg.appVersion })); }
function exportDatei() {
  const blob = new Blob([exportText()], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `kaimling-${S.cfg.app}-fortschritt-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
}
function importText(txt) {
  let d; try { d = JSON.parse(txt); } catch (e) { return 'Die Datei konnte nicht gelesen werden.'; }
  if (!d || typeof d !== 'object' || !d.modules) return 'Das ist keine Fortschrittsdatei.';
  // importErlaubt (Klassen-App, pwa_bauen.py): weitere App-IDs, deren Stand übernommen werden darf; „tag-hbi1-25-*“ = alle mit diesem Anfang
  const erlaubt = id => id === S.cfg.app || (S.cfg.importErlaubt || []).some(m => m.slice(-1) === '*' ? id.indexOf(m.slice(0, -1)) === 0 : id === m);
  if (d.app && !erlaubt(d.app)) return `Diese Datei gehört zu einer anderen App („${esc(d.app)}“).`;
  S.st = migriere(zusammenfuehren(S.st, d)); speichern(); return null;
}
function banner() {
  const b = qs('#pm-banner'); if (!b) return;
  b.hidden = !S.memOnly;
  b.innerHTML = 'Dein Browser speichert hier gerade nichts dauerhaft. Sichere deinen Stand unter <a href="#/daten">Einstellungen</a> als Datei.';
}

/* ---------- Kaimy ---------- */
const SPRUECHE = {
  hallo: ['Hi! Ich bin Kaimy. Such dir ein Thema aus – ich komm mit.', 'Hallo! Wo fangen wir heute an?'],
  zurueck: ['Schön, dass du wieder da bist!', 'Weiter geht’s – ich hab schon gewartet.', 'Na, Lust auf eine Runde?'],
  richtig: ['Sauber!', 'Genau so.', 'Stark gerechnet.', 'Passt!', 'Richtig – weiter so.'],
  falsch: ['Fast. Schau nochmal genau hin.', 'Hm, noch nicht. Eine Hilfe könnte helfen.', 'Kein Stress – nochmal probieren.'],
  runde: ['Runde geschafft! Mal sehen, was du gefunden hast …'],
  neu: ['Ein neuer Fund fürs Sammelbuch!', 'Ooh, den hattest du noch nicht!'],
  doppelt: ['Den kennst du schon – aber doppelt hält besser.', 'Noch einer für die Sammlung!'],
  shiny: ['WOW – ein Shiny! Das ist selten!', 'Es glitzert! Ein Shiny!'],
  testGut: ['Test bestanden – Thema erschlossen!', 'Stark! Das sitzt.'],
  testNoch: ['Noch nicht ganz. Übe noch eine Runde und versuch’s nochmal.', 'Guter Anfang – mit etwas Übung klappt’s.'],
  experiment: ['Spiel ruhig mit den Reglern – kaputt machen kannst du nichts.']
};
let sagTimer = null;
/* Kaimy ausschaltbar: settings.figur === false blendet nur die Figur aus.
   Die Sprechblase bleibt für Erklärungen und Hinweise, erscheint dann neutral ohne Figur und ohne Sprüche. */
const FIGUR_AN = () => !(S.st && S.st.settings && S.st.settings.figur === false);
function figurSchalten() { document.body.classList.toggle('ohne-figur', !FIGUR_AN()); document.body.classList.toggle('hell', HELL()); document.body.classList.toggle('grafik-hell', GRAFIK_HELL()); document.body.classList.toggle('farbenblind', FARBENBLIND()); document.body.classList.toggle('ohne-anim', !ANIM_AN()); }
/* Heller Modus: Standard sind dunkle Glas-Lernflächen; wer mehr Kontrast braucht,
   schaltet unter „Einstellungen“ helle Flächen ein (settings.hell === true).
   Grafiken hell: Funktionsgraphen und Diagramme stehen im dunklen Modus auf dunklem Grund;
   wer sie besser auf Weiß liest, schaltet sie einzeln hell (settings.grafikHell === true), der Rest bleibt dunkel. */
const HELL = () => !!(S.st && S.st.settings && S.st.settings.hell === true);
const GRAFIK_HELL = () => !!(S.st && S.st.settings && S.st.settings.grafikHell === true);
/* Farbenblind: Richtig/Falsch in Blau/Orange statt Grün/Rot, dazu ✓/✗ im Feld und an Antworten
   (settings.farbenblind === true, Klasse farbenblind am body). */
const FARBENBLIND = () => !!(S.st && S.st.settings && S.st.settings.farbenblind === true);
function avatar(stimmung = 'idle') {
  const a = ASSETS(); const src = a['figur_' + stimmung] || a.figur_idle;
  if (src) return `<img class="px" src="${src}" width="32" height="32" alt="Kaimy">`;
  return `<div class="figur-ph" title="Platzhalter figur_${stimmung}"><span>PM</span><small>${stimmung}</small></div>`;
}
function sag(text, stimmung = 'idle', dauer = 5000, html = false) {
  const box = qs('#figur'); if (!box) return;
  qs('.avatar', box).innerHTML = avatar(stimmung); figurAnim(stimmung);
  const b = qs('.bubble', box); if (html) b.innerHTML = text; else b.textContent = text; b.classList.add('zeigen');
  clearTimeout(sagTimer);
  sagTimer = setTimeout(() => { b.classList.remove('zeigen'); qs('.avatar', box).innerHTML = avatar('idle'); }, dauer);
}
function spruch(text, stimmung, dauer) { if (FIGUR_AN()) sag(text, stimmung, dauer); }
function sagZufall(art, stimmung, chance = 1) { if (FIGUR_AN() && Math.random() < chance) sag(SPRUECHE[art][Math.floor(Math.random() * SPRUECHE[art].length)], stimmung); }

/* ---------- EyeCandy: Kaimy bewegt sich ----------
   winkt = Begrüßung (Bild wechselt winkt/idle wie ein Daumenkino), freut = Hüpfer, denkt = Kopf wiegen mit Denkpunkten,
   staunt = kurzer Ruck. Bei prefers-reduced-motion bleibt die Figur still (nur die Pose wechselt). */
// Aus, wenn das Gerät „Bewegung reduzieren“ meldet oder in der App unter „Einstellungen“ die Animationen aus sind
const ANIM_AN = () => !(S.st && S.st.settings && S.st.settings.animation === false);
const GERAET_STILL = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const STILL = () => !ANIM_AN() || GERAET_STILL();
let animTimer = null, reagTimer = null;
function figurAnim(stimmung) {
  const av = qs('#figur .avatar'); if (!av) return;
  clearInterval(animTimer); av.classList.remove('anim-winkt', 'anim-freut', 'anim-denkt', 'anim-staunt');
  if (STILL() || !FIGUR_AN() || !['winkt', 'freut', 'denkt', 'staunt'].includes(stimmung)) return;
  void av.offsetWidth; av.classList.add('anim-' + stimmung);
  if (stimmung === 'winkt' && ASSETS().figur_winkt && ASSETS().figur_idle) {
    let i = 0; animTimer = setInterval(() => { const img = qs('img', av); if (!img || ++i > 7) { clearInterval(animTimer); if (img) img.src = ASSETS().figur_winkt; return; } img.src = ASSETS()[i % 2 ? 'figur_idle' : 'figur_winkt']; }, 190);
  }
}
/* Reaktion ohne Sprechblase: Pose + Bewegung, danach wieder idle (eine offene Sprechblase behält ihre Pose) */
function reagiere(stimmung, dauer = 1600) {
  if (!FIGUR_AN()) return;
  const box = qs('#figur'); if (!box || qs('.bubble', box).classList.contains('zeigen')) return;
  qs('.avatar', box).innerHTML = avatar(stimmung); figurAnim(stimmung);
  clearTimeout(reagTimer); reagTimer = setTimeout(() => { if (!qs('.bubble', box).classList.contains('zeigen')) { qs('.avatar', box).innerHTML = avatar('idle'); figurAnim('idle'); } }, dauer);
}

/* ---------- Icons und Posen statt Wörtern ----------
   Kaimy-Posen als Rückmeldung: freut = richtig, denkt = Hilfe, staunt = Transfer/Zusatz, zeigt = Lösung/Merksatz.
   Kleine Pixel-Icons (8×8, Farbe = Textfarbe) für wiederkehrende Elemente. Jedes Icon hat einen Text für Screenreader. */
const POSEN = ['idle', 'tipp', 'zeigt', 'winkt', 'denkt', 'freut', 'staunt'];
const POSE_ERSATZ = { tipp: 'hilfe', denkt: 'hilfe', zeigt: 'loesung', freut: 'haken', staunt: 'stern' };
function pose(name, titel = '') {
  if (!FIGUR_AN()) return POSE_ERSATZ[name] ? icon(POSE_ERSATZ[name], titel) : '';
  const src = ASSETS()['figur_' + name];
  return src ? `<img class="px pose pose-${name}" src="${src}" width="32" height="32" alt="${esc(titel)}"${titel ? ` title="${esc(titel)}"` : ''}>` : '';
}
const ICON_RASTER = {
  pflicht: ['...##...', '...##...', '########', '.######.', '..####..', '.##..##.', '.#....#.', '........'],
  partner: ['.##..##.', '.##..##.', '........', '###..###', '###..###', '###..###', '###..###', '........'],
  rechner: ['.######.', '.#....#.', '.######.', '.#.#.#..', '.######.', '.#.#.#..', '.######.', '........'],
  hilfe: ['..####..', '.#....#.', '.#....#.', '.#....#.', '..#..#..', '...##...', '..####..', '...##...'],
  loesung: ['.###....', '#...#...', '#...####', '#...#.#.', '.###..#.', '........', '........', '........'],
  haken: ['........', '.......#', '......##', '#....##.', '##..##..', '.####...', '..##....', '........'],
  code: ['........', '.#....#.', '#..#...#', '#..#...#', '#...#..#', '.#....#.', '........', '........'],
  tafel: ['########', '#..#...#', '#..#...#', '########', '#..#...#', '#..#...#', '########', '........'],
  baum: ['......##', '.....#..', '....#...', '###.....', '....#...', '.....#..', '......##', '........'],
  lupe: ['.####...', '#....#..', '#....#..', '#....#..', '.####...', '....##..', '.....##.', '......##'],
  stern: ['...#....', '...#....', '#######.', '.#####..', '..###...', '.##.##..', '.#...#..', '........'],
  alarm: ['...##...', '..####..', '.######.', '.######.', '.######.', '########', '...##...', '........']
};
const ICON_TEXT = { pflicht: 'Pflicht', partner: 'Partnerarbeit', rechner: 'Taschenrechner erlaubt', hilfe: 'Hilfe', loesung: 'Lösung', haken: 'erledigt', code: 'Code', tafel: 'Tabelle', baum: 'Baumdiagramm', lupe: 'Prüfen', alarm: 'Alarm', stern: 'Zusatz' };
function icon(name, titel) {
  const t = titel ?? ICON_TEXT[name] ?? name;
  // gezeichnetes Icon (16×16, kern/icons/, über assets_bauen.py --icons) vor dem 8×8-Behelf
  const bild = ASSETS()['icon_' + name];
  if (bild) return `<img class="ic px" src="${bild}" width="16" height="16" alt="${esc(t)}"${t ? ` title="${esc(t)}"` : ''}>`;
  const r = ICON_RASTER[name]; if (!r) return '';
  let rects = '';
  r.forEach((zeile, y) => { for (let x = 0; x < zeile.length; x++) if (zeile[x] === '#') rects += `<rect x="${x}" y="${y}" width="1" height="1"/>`; });
  return `<svg class="ic" viewBox="0 0 8 8" role="img" aria-label="${esc(t)}"><title>${esc(t)}</title>${rects}</svg>`;
}
/* Kartensymbol: eine Kaimy-Pose oder ein Icon */
const symbol = (name, titel = '') => (POSEN.includes(name) ? pose(name, titel) : icon(name, titel));
/* Rückmeldungskasten mit Pose links */
const kasten = (klasse, poseName, html) => `<div class="${klasse} mit-pose">${pose(poseName)}<div>${html}</div></div>`;
const loesungKnopfText = () => `${icon('loesung', '')} Lösung`;

/* ---------- Sammelbuch ---------- */
const RAR = { gewoehnlich: 'gewöhnlich', selten: 'selten', sehrselten: 'sehr selten' };
const PALETTEN = [['#351428', '#b45eb3', '#e38dd6', '#7f3b86'], ['#351428', '#13b2f2', '#41f3fc', '#0f4da3'], ['#351428', '#7bcf5c', '#f0d2af', '#2e6a42'], ['#351428', '#f7ac37', '#fbdf6b', '#e57028'], ['#351428', '#fe979b', '#ffffff', '#ed5259'], ['#351428', '#a3acbe', '#dbe0e7', '#4e5371']];
const SHINY_PAL = [['#351428', '#fbdf6b', '#ffffff', '#f7ac37'], ['#351428', '#e38dd6', '#ffffff', '#41f3fc']];
const spriteCache = {};
function sprite(item, shiny = false) {
  const k = item.id + (shiny ? '_shiny' : '');
  if (spriteCache[k]) return spriteCache[k];
  const a = ASSETS()['item_' + k]; if (a) return (spriteCache[k] = a);
  const R = makeRng(hashStr(item.id));
  let pal = PALETTEN[R.int(0, PALETTEN.length - 1)];
  if (shiny) pal = SHINY_PAL[hashStr(item.id) % SHINY_PAL.length];
  const G = 10, fill = Array.from({ length: G }, () => new Array(G).fill(0));
  for (let y = 1; y < G - 1; y++) for (let x = 1; x <= 4; x++) { const v = R.chance(.58) ? R.int(1, 3) : 0; fill[y][x] = v; fill[y][G - 1 - x] = v; }
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d');
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    let col = null;
    if (fill[y][x]) col = pal[fill[y][x]];
    else if ([[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dx, dy]) => fill[y + dy] && fill[y + dy][x + dx])) col = pal[0];
    if (col) { g.fillStyle = col; g.fillRect(1 + x * 3, 1 + y * 3, 3, 3); }
  }
  return (spriteCache[k] = cv.toDataURL());
}
function ziehen() {
  const reg = S.cfg.regeln; let r = Math.random(), acc = 0, rar = 'gewoehnlich';
  for (const [k, v] of Object.entries(reg.seltenheit)) { acc += v; if (r < acc) { rar = k; break; } }
  let pool = S.items.filter(i => i.seltenheit === rar); if (!pool.length) pool = S.items;
  const item = pool[Math.floor(Math.random() * pool.length)];
  const shiny = Math.random() < reg.shiny;
  const c = S.st.collection[item.id] || (S.st.collection[item.id] = { n: 0, shiny: 0 });
  const neu = c.n === 0; c.n++; if (shiny) c.shiny++;
  S.st.log.push({ t: Date.now(), item: item.id, shiny }); if (S.st.log.length > 300) S.st.log = S.st.log.slice(-300);
  speichern();
  return { item, shiny, neu, anzahl: c.n };
}
function zeigeFund(f, zusatz = '') {
  if (!STILL() && window.requestAnimationFrame) return booster(f, zusatz);
  const it = f.item;   // ohne Animation (Schalter oder Gerät): Karte direkt mit kurzer Einblendung, Ergebnis bleibt sichtbar
  modal(`<div class="reward reward-still ${f.shiny ? 'shiny' : ''}">
    <p class="kicker">${f.neu ? 'Neuer Fund!' : 'Schon im Sammelbuch'}${f.shiny ? ' · ✨ Shiny!' : ''}</p>
    <div class="karten-gross">${karteVorne(it, f.shiny)}</div>
    <h3>${esc(it.name)}${f.shiny ? ' ✨' : ''}</h3>
    <p><span class="rar ${it.seltenheit}">${RAR[it.seltenheit]}</span>${f.neu ? '' : ` · jetzt ×${f.anzahl}`}</p>${it.vorlaeufig ? '<p><span class="badge vorl">vorläufig · Platzhalter</span></p>' : ''}
    ${zusatz ? `<p class="small">${zusatz}</p>` : ''}
    <div class="knoepfe" style="justify-content:center"><button class="btn primary" data-zu>Weiter</button><a class="btn" href="#/buch" data-zu>Zum Sammelbuch</a></div></div>`);
  if (f.shiny) sagZufall('shiny', 'staunt'); else sagZufall(f.neu ? 'neu' : 'doppelt', 'freut');
}
/* ---------- EyeCandy: Booster öffnen ----------
   Nach jeder Übungsrunde kommt der Fund als Sammelkarten-Booster mit kAImling drauf (live aus CSS und Canvas, keine Bibliothek,
   kein Video: Farben folgen dem Derivat, die App bleibt klein und offline). Ablauf: Booster schwebt → Tippen reißt die Lasche ab →
   die Karte steigt heraus → sie dreht sich um. Vor dem Umdrehen sieht jeder Booster gleich aus: kein Hinweis auf Seltenheit oder Shiny.
   Bei prefers-reduced-motion entfällt der Booster (zeigeFund zeigt die Karte direkt). Der Avatar jubelt gelegentlich mit. */
const zacken = (oben, unten) => {   // clip-path mit Crimp-Zacken oben/unten (Prozent)
  const n = 14, p = [];
  if (oben) for (let i = 0; i <= n; i++) p.push(`${(i / n * 100).toFixed(2)}% ${i % 2 ? 0 : 5}%`); else p.push('0 0', '100% 0');
  if (unten) for (let i = n; i >= 0; i--) p.push(`${(i / n * 100).toFixed(2)}% ${i % 2 ? 100 : 95}%`); else p.push('100% 100%', '0 100%');
  return `polygon(${p.join(',')})`;
};
/* Sammelkarte: eine Vorlage für Booster und Sammelbuch, damit die gezogene Karte genau so im Buch liegt.
   Vorderseite: Seltenheit, Bild, Name, Rahmen in der Seltenheitsfarbe; Rückseite: Kaimy (aus = PixelStern) im Muster des Derivats.
   Die Größe kommt vom Behälter (Containerbreite, cqw), Seitenverhältnis 5:7. */
const karteVorne = (it, shiny = false, klasse = '') => `<div class="karte karte-vorne r-${it.seltenheit}${shiny ? ' shiny' : ''}${klasse}"><span class="k-rar">${RAR[it.seltenheit]}</span><div class="k-bild"><img class="px" src="${sprite(it, shiny)}" alt=""></div><b class="k-name">${esc(it.name)}${shiny ? ' ✨' : ''}</b></div>`;
const karteRueck = (klasse = '', inhalt = '') => { const A = ASSETS(), bild = FIGUR_AN() && A.figur_idle ? A.figur_idle : (A.icon_stern || A.icon_pflicht || '');
  return `<div class="karte karte-rueck${klasse}"><img class="px" src="${bild}" alt=""><span class="k-titel">k<b>AI</b>mling</span>${inhalt}</div>`; };
function booster(f, zusatz = '') {
  const it = f.item, A = ASSETS(), figur = FIGUR_AN() && A.figur_staunt ? A.figur_staunt : (A.icon_stern || A.icon_pflicht || A.figur_idle || '');
  const zu = modal(`<div class="booster" data-phase="rein">
    <div class="bo-buehne"><canvas class="bo-strahlen" width="320" height="320" aria-hidden="true"></canvas>
      <div class="bo-karte" aria-hidden="true">${karteRueck(' bo-rueck')}${karteVorne(it, f.shiny, ' bo-vorne')}</div>
      <button type="button" class="bo-pack" aria-label="Booster öffnen">
        <span class="bo-lasche" style="clip-path:${zacken(true, false)}"></span>
        <span class="bo-koerper" style="clip-path:${zacken(false, true)}"><span class="bo-ed">Sammelbuch · ${esc(S.cfg.kurz || '')}</span><img class="px" src="${figur}" alt=""><span class="bo-titel">k<b>AI</b>mling</span><span class="bo-inhalt">1 Karte</span></span>
      </button><canvas class="px bo-av" width="32" height="32" aria-hidden="true" hidden></canvas></div>
    <p class="bo-hinweis">Tippen zum Öffnen</p>
    <div class="reward bo-info"><p class="kicker">${f.neu ? 'Neuer Fund!' : 'Schon im Sammelbuch'}${f.shiny ? ' · ✨ Shiny!' : ''}</p>
      <h3>${esc(it.name)}${f.shiny ? ' ✨' : ''}</h3><p><span class="rar ${it.seltenheit}">${RAR[it.seltenheit]}</span>${f.neu ? '' : ` · jetzt ×${f.anzahl}`}</p>${it.vorlaeufig ? '<p><span class="badge vorl">vorläufig · Platzhalter</span></p>' : ''}
      ${zusatz ? `<p class="small">${zusatz}</p>` : ''}
      <div class="knoepfe" style="justify-content:center"><button class="btn primary" data-zu>Weiter</button><a class="btn" href="#/buch" data-zu>Zum Sammelbuch</a></div></div>
    <button type="button" class="bo-skip">Überspringen</button></div>`, 'booster-box');
  const md = qs('#modal'), bo = qs('.booster', md), pack = qs('.bo-pack', bo), cv = qs('.bo-strahlen', bo), g = cv.getContext('2d');
  pack.focus({ preventScroll: true });
  const phase = p => { bo.dataset.phase = p; };
  const timer = [], spaeter = (fn, ms) => timer.push(setTimeout(() => { if (bo.isConnected) fn(); }, ms));
  // Strahlen und Pixel-Funken (Canvas): gleiche Farbe für alle Funde, damit nichts verraten wird
  const farbe = getComputedStyle(bo).getPropertyValue('--tm1').trim() || '#fbdf6b';
  const funken = Array.from({ length: 46 }, (_, i) => ({ w: (i / 46) * Math.PI * 2 + Math.random() * .3, v: 1.4 + Math.random() * 2.6, gr: 3 + (i % 3) * 2, c: ['#ffffff', farbe, '#fbdf6b'][i % 3] }));
  let t0 = 0;
  const malen = t => {
    if (!bo.isConnected) return; if (!t0) t0 = t; const q = (t - t0) / 1000;
    g.clearRect(0, 0, 320, 320); g.save(); g.translate(160, 160);
    const hell = Math.min(1, q * 2.5) * Math.max(.25, 1 - q / 3);
    g.rotate(q * .5); g.globalAlpha = .55 * hell; g.fillStyle = farbe;
    for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(-14, -170); g.lineTo(14, -170); g.closePath(); g.fill(); }
    g.restore(); g.save(); g.translate(160, 160);
    for (const p of funken) { const r = q * 60 * p.v; if (r > 170) continue; g.globalAlpha = Math.max(0, 1 - r / 170); g.fillStyle = p.c; g.fillRect(Math.round(Math.cos(p.w) * r), Math.round(Math.sin(p.w) * r), p.gr, p.gr); }
    g.restore(); if (q < 4) requestAnimationFrame(malen); else g.clearRect(0, 0, 320, 320);
  };
  const ende = () => {
    timer.forEach(clearTimeout); phase('fertig'); const w = qs('.bo-info [data-zu]', bo); if (w) w.focus({ preventScroll: true });
    if (f.shiny) sagZufall('shiny', 'staunt'); else sagZufall(f.neu ? 'neu' : 'doppelt', 'freut');
    // Avatar jubelt gelegentlich mit (nur wenn die App einen Avatar hat, Klassen-Manifest "avatar")
    if (AV() && Math.random() < .5) { const ac = qs('.bo-av', bo); ac.hidden = false; avatarMalen(ac); }
  };
  let offen = false;
  const oeffnen = () => {
    if (offen) return; offen = true; qs('.bo-hinweis', bo).textContent = '';
    phase('reissen');
    spaeter(() => phase('ziehen'), 450);
    spaeter(() => { phase('drehen'); requestAnimationFrame(malen); }, 1250);
    spaeter(ende, 2150);
  };
  pack.onclick = oeffnen;
  // Wischen über die Lasche öffnet ebenfalls
  let x0 = null; pack.onpointerdown = e => { x0 = e.clientX; }; pack.onpointerup = e => { if (x0 !== null && Math.abs(e.clientX - x0) > 30) oeffnen(); x0 = null; };
  qs('.bo-skip', bo).onclick = () => { offen = true; ende(); };
  return zu;
}

function modal(html, klasse = '') {
  const md = qs('#modal'); md.innerHTML = `<div class="modal-box ${klasse}" role="dialog" aria-modal="true">${html}</div>`; md.hidden = false;
  const zu = () => { md.hidden = true; md.innerHTML = ''; document.removeEventListener('keydown', taste); };
  const taste = e => { if (e.key === 'Escape') zu(); };
  document.addEventListener('keydown', taste);
  md.onclick = e => { if (e.target === md || e.target.closest('[data-zu]')) zu(); };
  const b = qs('[data-zu]', md); if (b) b.focus({ preventScroll: true });
  const box = qs('.modal-box', md); if (box) box.scrollTop = 0;
  return zu;
}

/* ---------- Aufgaben ---------- */
function vorbereiten(t, R) {
  t.typ = t.typ || 'zahl'; t.hilfen = t.hilfen || [];
  if (t.typ === 'ordnen') {
    // Eingabeart „ordnen“: richtige Zeilen in Reihenfolge, optional falsche Zeilen, die übrig bleiben müssen
    t.optionen = [...t.zeilen.map(z => ({ t: z })), ...(t.falsch || []).map(o => (typeof o === 'string' ? { t: o } : o))];
    t.richtig = t.zeilen.map((_, i) => i);
    const idx = t.optionen.map((_, i) => i); let r = R.shuffle(idx), v = 0;
    while (v++ < 10 && r.slice(0, t.zeilen.length).every((x, i) => x === i)) r = R.shuffle(idx);
    t.reihe = r;
    if (!t.loesungsweg) t.loesungsweg = `<pre class="code">${esc(t.zeilen.join('\n'))}</pre>`;
    return t;
  }
  if (t.typ === 'schreiben') {
    // Eingabeart „schreiben“: Selbstkontrolle am Raster, keine automatische Prüfung
    t.optionen = []; t.richtig = []; t.raster = t.raster || [];
    if (!t.loesungsweg) t.loesungsweg = `<pre class="code">${esc(t.muster || '')}</pre>`;
    return t;
  }
  if (t.typ !== 'zahl') {
    t.optionen = t.optionen.map(o => (typeof o === 'string' ? { t: o } : o));
    const idx = t.optionen.map((_, i) => i); t.reihe = t.fest ? idx : R.shuffle(idx);
  }
  return t;
}
/* ---------- Aufgabenvariation ---------- */
const ARTEN = 'BSLFREAZDTVOW';
const GEDAECHTNIS = 30;
/** Kontext für eine Runde fertig machen: Unterfall wählen (u = fester Index, sonst zufällig), daten(R, Unterfall) genau einmal aufrufen.
    Ergebnis K: { id, titel, text, unterfall: { titel, text }, d: <Daten>, material: <HTML> } – alle Aufgaben der Runde sehen dasselbe K. */
function kontextBauen(k, R, u) {
  const uf = k.unterfaelle && k.unterfaelle.length ? (u == null ? R.pick(k.unterfaelle) : k.unterfaelle[u % k.unterfaelle.length]) : null;
  const unterfall = uf == null ? null : typeof uf === 'string' ? { titel: '', text: uf } : uf;
  const K = { id: k.id, titel: k.titel, text: k.text || '', unterfall, quelle: k };
  K.d = typeof k.daten === 'function' ? (k.daten(R, unterfall, k) || {}) : {};
  K.material = typeof k.material === 'function' ? k.material(K) : (k.material || '');
  return K;
}
/** Runde wählen: n Vorlagen ohne Dopplung, höchstens 2 derselben Art, höchstens 2 aus der vorigen Runde, höchstens eine W (am Ende).
    Reicht der Pool nicht, werden die Bedingungen schrittweise gelockert (Altbestand); erst ganz zuletzt kommen Vorlagen doppelt. */
/* Abhängige Vorlagen: Ein Generator kann `wert` (Schlüssel des
   erfragten Werts, z. B. 'summe') und `nutzt` (Schlüssel, deren Wert in Rechenweg oder Frage steht) tragen. Zwei Vorlagen mit
   demselben `wert` kommen nie in dieselbe Runde; nutzt B den Wert von A, steht A vorher (Lernrichtung wie a) und b) im Schulbuch). */
function lernrichtung(gens, reihe) {
  const w = i => gens[i] && gens[i].wert, nutzt = i => (gens[i] && gens[i].nutzt) || [];
  const r = reihe.slice();
  for (let lauf = 0; lauf < r.length * r.length; lauf++) {
    let tausch = false;
    for (let a = 0; a < r.length && !tausch; a++) for (let b = a + 1; b < r.length; b++) {
      if (w(r[b]) && nutzt(r[a]).includes(w(r[b]))) { r.splice(a, 0, r.splice(b, 1)[0]); tausch = true; break; }
    }
    if (!tausch) break;
  }
  return r;
}
function rundeWaehlen(gens, n, letzte, R) {
  const idx = gens.map((_, i) => i), alt = new Set(letzte || []), art = i => (gens[i] && gens[i].art) || null;
  const stufen = [[2, 2], [2, n], [n, n]];
  for (const [maxArt, maxAlt] of stufen) {
    for (let v = 0; v < 40; v++) {
      const wahl = [], zahl = {}, werte = new Set(); let a0 = 0;
      for (const i of R.shuffle(idx)) {
        if (wahl.length >= n) break;
        const a = art(i), wt = gens[i] && gens[i].wert;
        if (a && (zahl[a] || 0) >= (a === 'W' ? 1 : maxArt)) continue;
        if (alt.has(i) && a0 >= maxAlt) continue;
        if (wt && werte.has(wt)) continue;
        wahl.push(i); if (a) zahl[a] = (zahl[a] || 0) + 1; if (alt.has(i)) a0++; if (wt) werte.add(wt);
      }
      if (wahl.length >= n) return lernrichtung(gens, wahl.filter(i => art(i) !== 'W')).concat(wahl.filter(i => art(i) === 'W'));
    }
  }
  const basis = idx.filter(i => art(i) !== 'W').length ? idx.filter(i => art(i) !== 'W') : idx;
  let reihe = []; while (reihe.length < n) reihe = reihe.concat(R.shuffle(basis));
  return reihe.slice(0, n);
}
/** Kontext einer Runde ziehen: ohne Zurücklegen je Modul (Ziehbeutel `beutel` im Modulstand, lokal); neu gemischt erst, wenn alle dran waren. */
function kontextZiehen(mod, R) {
  const pool = (mod && mod.kontexte) || [];
  if (!pool.length) return null;
  if (!S.st || mod.gemischt) return kontextBauen(R.pick(pool), R);
  const s = ms(mod.id), ids = pool.map(k => k.id);
  let beutel = (Array.isArray(s.beutel) ? s.beutel : []).filter(id => ids.includes(id));
  if (!beutel.length) beutel = R.shuffle(ids);
  const id = beutel.shift(); s.beutel = beutel; speichern();
  return kontextBauen(pool.find(k => k.id === id), R);
}
/** Kurzer Schlüssel einer Aufgabe fürs Gedächtnis: Vorlage + Lösung. */
function aufgabeSchluessel(t, gi) {
  const l = t.typ === 'zahl' ? t.felder.map(f => f.loesung) : t.typ === 'ordnen' ? t.zeilen : t.typ === 'schreiben' ? [t.frage] : [t.frage, [].concat(t.richtig).map(i => (t.optionen[i] || {}).t)];
  return gi + ':' + hashStr(JSON.stringify(l)).toString(36);
}
/** Gedächtnis gegen Wiederholung: die letzten 30 Aufgaben je Modul, nur auf dem Gerät. */
function merke(mod, t) {
  if (!mod || mod.gemischt || !t || !t._schluessel || !S.st) return;
  const s = ms(mod.id); s.gd = (Array.isArray(s.gd) ? s.gd : []).filter(k => k !== t._schluessel).concat(t._schluessel).slice(-GEDAECHTNIS); speichern();
}
/** Aufgabe erzeugen. K = Kontext der Runde (fehlt er bei einem Modul mit Kontexten, wird einer gezogen, z. B. im Kurztest);
    gd = { liste, gi }: zieht neu, solange die Lösung im Gedächtnis ist (höchstens 25 Versuche, dann die erste gültige). */
function erzeuge(gen, R, K, gd) {
  let fehler = null, erste = null;
  if (K === undefined && gen && gen._kontexte && gen._kontexte.length) K = kontextBauen(R.pick(gen._kontexte), R);
  for (let v = 0; v < 25; v++) {
    try {
      const roh = gen(R, K || undefined); if (!roh) continue;
      const t = vorbereiten(roh, R); if (K) t.kontext = K;
      if (t.material === undefined && gen._material) t.material = gen._material;
      if (!gd) return t;
      t._schluessel = aufgabeSchluessel(t, gd.gi);
      if (!gd.liste.includes(t._schluessel)) return t;
      erste = erste || t;
    } catch (e) { fehler = e; }
  }
  if (erste) return erste;
  console.error(fehler); throw new Error('Generator liefert keine gültige Aufgabe');
}
/** Kontext-Kopf (KlassenApp 9): über Aufgabe 1 offen, danach eingeklappt als Kurzzeile bei jeder Aufgabe erreichbar. */
function kontextHTML(K, offen) {
  if (!K) return '';
  const uf = K.unterfall || {};
  return `<details class="kontext"${offen ? ' open' : ''}><summary><span class="kontext-marke">Ausgangslage</span> <b>${K.titel}</b>${uf.titel ? ` · ${uf.titel}` : ''}</summary>
    <div class="kontext-text"><p>${K.text}${uf.text ? ` ${uf.text}` : ''}</p>${K.material || ''}</div></details>`;
}
/** Materialkasten: eingeklappt wie der Kontext-Kopf; t.material = { titel, html } oder Liste, false = keiner. Grafiken darin vergrößern per Antippen. */
function materialHTML(M) {
  if (!M) return '';
  return [].concat(M).filter(Boolean).map(m => `<details class="kontext material"><summary><span class="kontext-marke">Material</span> <b>${m.titel || 'Zur Aufgabe'}</b> <span class="small">(antippen)</span></summary>
    <div class="kontext-text">${m.html || ''}</div></details>`).join('');
}
function aufgabeHTML(t, modus) {
  let a;
  if (t.typ === 'ordnen') {
    a = `<div class="ordnen${t.code === false ? '' : ' code'}"><p class="hinweis">Tippe die Zeilen in der richtigen Reihenfolge an.${t.falsch && t.falsch.length ? ' Achtung: Nicht jede Zeile gehört dazu.' : ''}</p>
      <div class="ord-titel">Deine Lösung</div><ol class="ord-ziel" aria-label="Deine Lösung"></ol>
      <div class="ord-titel">Bausteine</div><div class="ord-pool">${t.reihe.map(oi => `<button type="button" class="ord-z" data-oi="${oi}"><span class="opt-t">${t.html ? t.optionen[oi].t : esc(t.optionen[oi].t)}</span></button>`).join('')}</div></div>`;
  } else if (t.typ === 'schreiben') {
    a = `<textarea class="schreib" rows="${Math.max(8, (t.vorgabe || '').split('\n').length + 6)}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="Deine Lösung">${esc(t.vorgabe || '')}</textarea>
      <p class="hinweis">Schreib die ganze Lösung.</p><div class="raster-box"></div>`;
  } else if (t.typ === 'zahl') {
    a = `<div class="felder">${t.felder.map((f, i) => `<label class="feld"><span>${f.label || ''}</span><input type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" data-i="${i}" aria-label="${esc((f.label || 'Antwort').replace(/<[^>]+>/g, ''))}"></label>`).join('')}</div>${t.menge ? '<p class="hinweis">Reihenfolge egal.</p>' : ''}`;
  } else {
    a = `<div class="optionen ${t.grafisch ? 'grafisch' : ''}">${t.reihe.map(oi => `<button type="button" class="opt" data-oi="${oi}"><span class="opt-t">${t.optionen[oi].t}</span></button>`).join('')}</div>${t.typ === 'mehrfach' ? '<p class="hinweis">Mehrere Antworten können richtig sein – wähle alle passenden.</p>' : ''}`;
  }
  const grafik = t.grafik ? `<div class="grafik">${plot(t.grafik)}</div>` : '';
  // Lösung immer erreichbar: vor dem ersten Versuch nur eine kurze Rückfrage.
  // Knopf-Anordnung: Lernhilfen links unten (Hilfe zuerst), Hauptaktion rechts unten (Prüfen → Weiter an derselben Stelle)
  const kn = modus === 'uebung'
    ? knoepfe(`${t.hilfen.length ? `<button class="btn" data-act="hilfe"></button>` : ''}<button class="btn ghost" data-act="loesung">${loesungKnopfText()}</button>${t.ti ? '<button class="btn ghost" data-act="ti">TI-Nspire</button>' : ''}`,
      `<button class="btn primary" data-act="pruefen">${t.typ === 'schreiben' ? 'Fertig' : 'Prüfen'}</button><button class="btn primary" data-act="weiter" hidden>Weiter →</button>`)
    : knoepfe('', '<button class="btn primary" data-act="speichern">Antwort speichern →</button>');
  // Grafik zuerst, Frage darunter; eine leere Frage entfällt (Karten im Unterricht tragen den Text selbst)
  return `<div class="aufgabe">${kontextHTML(t.kontextKopf, t.kontextOffen)}${materialHTML(t.material)}${grafik}${t.frage ? `<div class="frage">${t.frage}</div>` : ''}<div class="antwort">${a}</div><div class="hilfen"></div><div class="feedback" aria-live="polite"></div>${kn}</div>`;
}
/** Knopfleiste eines Aufgabenkastens (KlassenApp 7): links die Lernhilfen, rechts genau eine Hauptaktion; bricht am Handy so um, dass die Hauptaktion rechts unten bleibt. */
const knoepfe = (hilfen, haupt, klasse = 'knoepfe') => `<div class="${klasse} kn-leiste"><div class="kn-hilfen">${hilfen}</div><div class="kn-haupt">${haupt}</div></div>`;
/** Weiter-Leiste unter einer Ansicht: zurück/Nebenwege links, der Weg nach vorn rechts – an derselben Stelle wie „Weiter“ im Aufgabenkasten. */
const leiste = (links, vor, glas = true) => knoepfe(links, vor, 'weiter-leiste' + (glas ? ' glas' : ''));
/** Text des Hilfe-Knopfs: „Hilfe 1 von 3“, am Handy kurz „Hilfe 1/3“ (CSS), damit die Leiste in eine Zeile passt. */
const hilfeKnopf = (nr, n) => `${icon('hilfe', '')} <span>Hilfe ${nr}<span class="lang"> von ${n}</span><span class="kurz">/${n}</span></span>`;
function antwortLesen(el, t) {
  if (t.typ === 'ordnen') return qsa('.ord-ziel .ord-z', el).map(b => +b.dataset.oi);
  if (t.typ === 'schreiben') { const x = qs('.schreib', el); return x && x.value.trim() !== (t.vorgabe || '').trim() ? [x.value] : []; }
  return t.typ === 'zahl' ? qsa('input', el).map(i => i.value) : qsa('.opt.sel', el).map(b => +b.dataset.oi);
}
/** Prozent-Kontext einer Zahlaufgabe: Feld `prozent: true`, „%“ im Feldnamen oder das Wort „Prozent“ in der Frage (`prozent: false` schaltet aus). */
function prozentKontext(t, f) { return f.prozent === true || (f.prozent !== false && (/%/.test(f.label || '') || /Prozent/i.test(t.frage || '') || t.prozent === true)); }
function pruefe(t, ans) {
  if (t.typ === 'zahl') {
    if (ans.some(s => !String(s).trim())) return { leer: true };
    const L = ans.map(zahlLesen); if (L.some(x => !x)) return { parse: true };
    const sol = t.felder.map(f => f.loesung), tol = t.felder.map(f => f.tol ?? 0.011);
    // Lesarten je Eingabe: im Prozent-Kontext gilt auch der Anteil (0,496 für 49,6)
    const v = L.map((x, i) => (prozentKontext(t, t.felder[i]) && !x.pct && Math.abs(x.prim) <= 1 ? [...x.w, ...x.w.map(y => y * 100)] : x.w));
    if (t.menge) {
      // Teilrückmeldung: wie viele der eingegebenen Werte kommen in der Lösungsmenge vor
      const offen = [...sol], tm = Math.max(...tol), treffer = v.map(x => { const j = offen.findIndex(y => x.some(q => Math.abs(q - y) <= tm)); if (j < 0) return false; offen.splice(j, 1); return true; });
      return { ok: treffer.every(Boolean), teile: treffer, menge: true };
    }
    const teile = v.map((x, i) => x.some(q => Math.abs(q - sol[i]) <= tol[i]));
    return { ok: teile.every(Boolean), teile };
  }
  if (t.typ === 'schreiben') return { ok: true, selbst: true };
  if (!ans.length) return { leer: true };
  if (t.typ === 'ordnen') {
    // gleiche Zeilentexte sind austauschbar; richtig = genau die Zeilen der Lösung in ihrer Reihenfolge
    const txt = ans.map(i => t.optionen[i].t), vorne = txt.findIndex((z, i) => z !== t.zeilen[i]);
    return { ok: txt.length === t.zeilen.length && txt.every((z, i) => z === t.zeilen[i]), vorne: vorne < 0 ? Math.min(txt.length, t.zeilen.length) : vorne,
      falsche: ans.filter(i => i >= t.zeilen.length), fehlen: Math.max(0, t.zeilen.length - ans.filter(i => i < t.zeilen.length).length) };
  }
  if (t.typ === 'auswahl') return { ok: ans[0] === t.richtig, gewaehlt: ans[0] };
  const r = new Set([].concat(t.richtig)), treffer = ans.filter(i => r.has(i));
  return { ok: ans.length === r.size && treffer.length === r.size, treffer, zuviel: ans.length - treffer.length, fehlen: r.size - treffer.length };
}
function loesungText(t) {
  if (t.typ === 'zahl') return t.felder.map(f => `${f.label || ''} ${m(fmt(f.loesung, f.stellen ?? 4))}`).join(' &nbsp; ');
  if (t.typ === 'ordnen') return `<pre class="code">${t.html ? t.zeilen.join('\n') : esc(t.zeilen.join('\n'))}</pre>`;
  if (t.typ === 'schreiben') return `<pre class="code">${esc(t.muster || '')}</pre>`;
  return [].concat(t.richtig).map(i => t.optionen[i].t).join(' · ');
}
function antwortText(t, ans) {
  if (t.typ === 'zahl') return ans.map((a, i) => `${t.felder[i].label || ''} ${esc(a || '–')}`).join(' &nbsp; ');
  if (t.typ === 'ordnen') return ans.length ? `<pre class="code">${esc(ans.map(i => t.optionen[i].t).join('\n'))}</pre>` : '–';
  if (t.typ === 'schreiben') return ans.length ? `<pre class="code">${esc(ans[0])}</pre>` : '–';
  return ans.length ? ans.map(i => t.optionen[i].t).join(' · ') : '–';
}
function markiereOptionen(el, t, sel) {
  if (t.typ === 'ordnen') { qsa('.ord-z', el).forEach(b => { b.disabled = true; const i = +b.dataset.oi; if (i >= t.zeilen.length) b.classList.add(sel.includes(i) ? 'falsch' : 'uebrig'); }); qsa('.ord-ziel .ord-z', el).forEach((b, k) => b.classList.add(t.optionen[+b.dataset.oi].t === t.zeilen[k] ? 'richtig' : 'falsch')); return; }
  if (t.typ === 'schreiben') return;
  const r = new Set([].concat(t.richtig));
  qsa('.opt', el).forEach(b => { const i = +b.dataset.oi; b.disabled = true; if (r.has(i)) b.classList.add('richtig'); else if (sel.includes(i)) b.classList.add('falsch'); });
}
/* Teilrückmeldung: bei mehreren Feldern bzw. Mehrfachauswahl sagen, was schon stimmt,
   statt nur „falsch“. Zahlfelder werden grün/rot markiert (bis zur nächsten Eingabe); bei Mehrfachauswahl werden die richtig
   gewählten Optionen grün markiert und gezählt, was fehlt bzw. zu viel ist. */
/* Feldfarbe nach „Prüfen“: jedes Zahlfeld selbst grün (stimmt) oder rot (stimmt nicht),
   damit man ohne Lesen sieht, was stimmt; bleibt bis zur nächsten Eingabe in diesem Feld. Mit „Farbenblind“ unter
   Einstellungen Blau/Orange und zusätzlich ✓/✗ im Feld (CSS, Klasse farbenblind am body). */
function markiereFelder(el, teile) {
  qsa('.feld input', el).forEach((i, k) => { if (k >= teile.length) return; i.classList.toggle('teil-ok', !!teile[k]); i.classList.toggle('teil-falsch', !teile[k]); i.setAttribute('aria-invalid', teile[k] ? 'false' : 'true'); });
}
function teilRueckmeldung(el, t, r) {
  if (t.typ === 'ordnen') {
    const teile = [`Die ersten ${r.vorne} von ${t.zeilen.length} Zeilen stehen richtig.`];
    if (r.fehlen) teile.push(`Es fehl${r.fehlen === 1 ? 't noch eine Zeile' : `en noch ${r.fehlen} Zeilen`}.`);
    const w = r.falsche.map(i => t.optionen[i].warum).filter(Boolean);
    return `<p>${teile.join(' ')}</p>${w.map(x => `<p>${x}</p>`).join('')}`;
  }
  if (t.typ === 'zahl' && r.teile) {
    // Die Feldfarbe zeigt, was stimmt (markiereFelder); der Text zählt nur noch kurz
    markiereFelder(el, r.teile);
    if (r.teile.length < 2) return '';
    const n = r.teile.filter(Boolean).length;
    return `<p>${n} von ${r.teile.length} Feldern ${n === 1 ? 'stimmt' : 'stimmen'}.</p>`;
  }
  if (t.typ === 'mehrfach' && r.treffer) {
    qsa('.opt', el).forEach(b => b.classList.toggle('teil-ok', r.treffer.includes(+b.dataset.oi)));
    const teile = [`${r.treffer.length} richtige Antwort${r.treffer.length === 1 ? '' : 'en'} gewählt`];
    if (r.fehlen) teile.push(`${r.fehlen} fehl${r.fehlen === 1 ? 't' : 'en'} noch`);
    if (r.zuviel) teile.push(`${r.zuviel} gewählte ${r.zuviel === 1 ? 'ist' : 'sind'} falsch`);
    return `<p>${teile.join(', ')}.</p>`;
  }
  return '';
}
function montiere(el, t, modus, fertig, opt = {}) {
  el.innerHTML = aufgabeHTML(t, modus); el._pmAufgabe = t;   // für den Kurztest (Wertung, Knöpfe)
  if (opt.werte) qsa('input', el).forEach((i, n) => { if (opt.werte[n] != null) i.value = opt.werte[n]; });
  if (opt.beiEingabe) qsa('input', el).forEach(i => i.addEventListener('input', () => opt.beiEingabe(qsa('input', el).map(x => x.value))));
  const fb = qs('.feedback', el), hl = qs('.hilfen', el), knopf = a => qs(`[data-act="${a}"]`, el);
  let versuche = 0, fehlversuche = 0, hilfeNr = 0, erledigt = false, leerOk = false;
  qsa('.opt', el).forEach(b => b.addEventListener('click', () => {
    if (erledigt) return;
    if (t.typ === 'auswahl') { qsa('.opt', el).forEach(x => x.classList.remove('sel')); b.classList.add('sel'); } else b.classList.toggle('sel');
    qsa('.opt', el).forEach(x => x.classList.remove('teil-ok'));
  }));
  qsa('input', el).forEach(i => i.addEventListener('input', () => { i.classList.remove('teil-ok', 'teil-falsch'); i.removeAttribute('aria-invalid'); }));
  if (t.typ === 'ordnen') {
    // Antippen statt Ziehen, damit es auf iPhone und iPad sicher geht (Mathe-FACH Pflichtregeln)
    const ziel = qs('.ord-ziel', el), pool = qs('.ord-pool', el);
    qsa('.ord-z', el).forEach(b => b.addEventListener('click', () => {
      if (erledigt || b.disabled) return;
      if (b.parentElement === pool) { const li = document.createElement('li'); li.appendChild(b); ziel.appendChild(li); } else { const li = b.parentElement; pool.appendChild(b); li.remove(); }
      qsa('.ord-z', el).forEach(x => x.classList.remove('richtig', 'falsch'));
    }));
  }
  const ta = qs('.schreib', el);
  if (ta) ta.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.shiftKey || ta.readOnly) return;
    e.preventDefault(); const a = ta.selectionStart, b = ta.selectionEnd; ta.value = ta.value.slice(0, a) + '\t' + ta.value.slice(b); ta.selectionStart = ta.selectionEnd = a + 1;
  });
  /* Raster zur Selbstkontrolle (Art W): Musterlösung + Kriterien zum Abhaken, geschafft ab 80 % der Punkte. Text bleibt nur im Arbeitsspeicher. */
  const rasterZeigen = () => {
    const box = qs('.raster-box', el), ges = t.raster.reduce((x, r) => x + (+r.punkte || 0), 0);
    box.innerHTML = kasten('info loesung', 'zeigt', `<b>Musterlösung</b> <span class="small">(andere Lösungen sind möglich)</span><pre class="code">${esc(t.muster || '')}</pre>`)
      + `<div class="raster"><p><b>Raster:</b> Hake ab, was deine Lösung erfüllt.</p>${t.raster.map((r, i) => `<label class="raster-z"><input type="checkbox" data-r="${i}"><span>${r.t}</span><span class="rp">${r.punkte} P</span></label>`).join('')}<p class="raster-summe"></p></div>`;
    const summe = () => qsa('[data-r]', box).reduce((x, c) => x + (c.checked ? +t.raster[+c.dataset.r].punkte || 0 : 0), 0);
    const upd = () => { qs('.raster-summe', box).innerHTML = `<b>${summe()} von ${ges} Punkten</b> · geschafft ab ${Math.ceil(ges * 0.8 - 1e-9)} Punkten (80 %)`; };
    qsa('[data-r]', box).forEach(c => c.addEventListener('change', upd)); upd();
    if (ta) ta.readOnly = true;
    return () => { const p = summe(); return { p, ges, ok: ges > 0 && p >= 0.8 * ges - 1e-9 }; };
  };
  const fokus = qs('input', el); if (fokus && matchMedia('(pointer:fine)').matches) fokus.focus();
  if (modus === 'test' && t.typ === 'schreiben') {
    let wertung = null;
    knopf('speichern').onclick = () => {
      if (!wertung) {
        if (!antwortLesen(el, t).length && !leerOk) { fb.innerHTML = '<div class="warn">Noch nichts geschrieben. Nochmal tippen, um ohne Antwort weiterzugehen.</div>'; leerOk = true; return; }
        fb.innerHTML = ''; wertung = rasterZeigen(); knopf('speichern').textContent = 'Bewertung speichern →'; return;
      }
      const w = wertung(); fertig({ ok: w.ok, ans: [ta ? ta.value : ''], t, w });
    };
    return;
  }
  if (modus === 'test') {
    knopf('speichern').onclick = () => {
      const ans = antwortLesen(el, t), r = pruefe(t, ans);
      if (r.leer && !leerOk) { fb.innerHTML = '<div class="warn">Noch keine Antwort. Nochmal tippen, um ohne Antwort weiterzugehen.</div>'; leerOk = true; return; }
      if (r.parse && !leerOk) { fb.innerHTML = '<div class="warn">Das kann ich nicht als Zahl lesen (so geht es z. B.: <code>-2</code>, <code>1,5</code>, <code>3/4</code>, <code>25 %</code>). Nochmal tippen, um trotzdem weiterzugehen.</div>'; leerOk = true; return; }
      fertig({ ok: !!r.ok, ans, t });
    };
    qsa('input', el).forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') knopf('speichern').click(); }));
    return;
  }
  /* Wertung: geschafft = richtig ohne „Lösung zeigen“. Zahlaufgaben: beliebig viele Versuche;
     Auswahlaufgaben nur in der Übungsrunde (opt.runde): ein Fehlversuch erlaubt, die zweite falsche Antwort = nicht geschafft,
     dann Lösung mit Rechenweg. Karten „Im Unterricht“ ohne Begrenzung. */
  const abschluss = geschafft => {
    erledigt = true; qsa('input', el).forEach(i => (i.disabled = true));
    ['pruefen', 'hilfe', 'loesung', 'ti'].forEach(a => { const b = knopf(a); if (b) b.hidden = true; });
    const w = knopf('weiter'); w.hidden = false; w.focus({ preventScroll: true }); w.onclick = () => fertig({ ok: geschafft, geschafft, ersterVersuch: geschafft && versuche === 1 });
    if (opt.beiErledigt) opt.beiErledigt(geschafft);
  };
  // Rechenweg: ausführlich und gegliedert (Liste, Tabelle, Code) – bei Karten aus dem Unterricht die Kartenlösung
  const weg = () => (t.loesungsweg ? `<div class="weg">${t.loesungsweg}</div>` : '');
  knopf('pruefen').onclick = () => {
    const ans = antwortLesen(el, t), r = pruefe(t, ans);
    if (r.leer) { fb.innerHTML = '<div class="warn">Gib zuerst eine Antwort ein.</div>'; return; }
    if (r.parse) { fb.innerHTML = '<div class="warn">Das kann ich nicht als Zahl lesen. So geht es zum Beispiel: <code>-2</code> (negativ geht immer), <code>1,5</code>, <code>3/4</code></div>'; return; }
    versuche++;
    if (r.ok) {
      fb.innerHTML = kasten('ok', 'freut', `<b>Richtig!</b>${t.loesungsweg ? `<details><summary>Erklärung ansehen</summary>${weg()}</details>` : ''}`);
      if (t.typ !== 'zahl') markiereOptionen(el, t, ans); else markiereFelder(el, r.teile || []);
      reagiere('freut'); if (versuche === 1) sagZufall('richtig', 'freut', .3);
      if (Math.random() < .08) avatarAuftritt(1);
      abschluss(true);
    } else {
      fehlversuche++;
      if (opt.runde && t.typ !== 'zahl' && fehlversuche >= 2) {
        fb.innerHTML = `<div class="bad"><b>Leider wieder nicht.</b> Diese Aufgabe zählt nicht als geschafft – hier ist die Lösung.</div>` + kasten('info loesung', 'zeigt', `<b>Lösung:</b> ${loesungText(t)}${weg()}`);
        markiereOptionen(el, t, ans); reagiere('denkt', 1200);
        if (opt.beiLoesung) opt.beiLoesung();
        abschluss(false); return;
      }
      let extra = '';
      if (t.typ === 'auswahl') {
        const o = t.optionen[r.gewaehlt]; if (o && o.warum) extra += `<p>${o.warum}</p>`;
        const b = opt.runde && qs(`.opt[data-oi="${r.gewaehlt}"]`, el); if (b) { b.classList.remove('sel'); b.classList.add('falsch'); b.disabled = true; }
      }
      extra += teilRueckmeldung(el, t, r);
      if (t.diagnose) { const d = t.diagnose(ans.map(parseNum)); if (d) extra += `<p>${d}</p>`; }
      const rest = opt.runde && t.typ !== 'zahl' ? '<p>Du hast noch einen Versuch.</p>' : versuche >= 2 ? '<p>Hol dir eine Hilfe oder schau dir die Lösung an.</p>' : '';
      // Kopfzeile und erster Satz in einer Zeile statt „Noch nicht.“ allein darüber
      const saetze = (extra + rest).match(/<p>[\s\S]*?<\/p>/g) || [], erst = saetze.length ? saetze.shift().slice(3, -4) : '';
      fb.innerHTML = `<div class="bad"><p><b>Noch nicht.</b>${erst ? ' ' + erst : ''}</p>${saetze.join('')}</div>`;
      if (opt.runde) { const lb = knopf('loesung'); lb.disabled = false; lb.removeAttribute('title'); }
      reagiere('denkt', 1200); if (versuche === 2) sagZufall('falsch', 'denkt', .6);
    }
  };
  if (t.typ === 'schreiben') {
    let wertung = null;
    knopf('pruefen').onclick = () => {
      if (!wertung) {
        if (!antwortLesen(el, t).length) { fb.innerHTML = '<div class="warn">Schreib zuerst deine Lösung.</div>'; return; }
        versuche++; fb.innerHTML = ''; wertung = rasterZeigen(); knopf('pruefen').textContent = 'Auswerten';
        const lb = knopf('loesung'); if (lb) lb.hidden = true; return;
      }
      const w = wertung();
      fb.innerHTML = w.ok ? kasten('ok', 'freut', `<b>Stark – ${w.p} von ${w.ges} Punkten!</b>`) : `<div class="bad"><b>${w.p} von ${w.ges} Punkten.</b> Für „geschafft“ brauchst du 80 %. Vergleiche deine Lösung noch einmal mit dem Muster.</div>`;
      qsa('[data-r]', el).forEach(c => (c.disabled = true));
      reagiere(w.ok ? 'freut' : 'denkt', 1400); abschluss(w.ok);
    };
  }
  /* Gestufte Hilfen: „Hilfe 1 von 3“; der Stand kann von außen kommen (opt.hilfen) und wird gemeldet (opt.beiHilfe) */
  const hb = knopf('hilfe');
  const hilfeZeigen = () => {
    hl.innerHTML = t.hilfen.slice(0, hilfeNr).map((h, i) => kasten('hilfe', 'denkt', `<b>Hilfe ${i + 1} von ${t.hilfen.length}</b> ${h}`)).join('');
    if (hb) { const rest = t.hilfen.length - hilfeNr; hb.innerHTML = rest ? hilfeKnopf(hilfeNr + 1, t.hilfen.length) : `${icon('hilfe', '')} Alle Hilfen geholt`; hb.disabled = !rest; }
  };
  hilfeNr = Math.min(+opt.hilfen || 0, t.hilfen.length); hilfeZeigen();
  if (hb) hb.onclick = () => {
    if (hilfeNr < t.hilfen.length) { hilfeNr++; hilfeZeigen(); reagiere('denkt', 2200); if (opt.beiHilfe) opt.beiHilfe(hilfeNr); }
    if (hilfeNr === 1) spruch('Schritt für Schritt – du schaffst das.', 'denkt', 3500);
  };
  const tb = knopf('ti');
  if (tb) tb.onclick = () => { if (!qs('.ti-hilfe', hl)) hl.insertAdjacentHTML('beforeend', `<div class="ti-hilfe"><b>Mit dem TI-Nspire CAS:</b><br>${t.ti}</div>`); tb.disabled = true; };
  /* Lösung immer erreichbar: vor dem ersten Versuch (und solange Hilfen offen sind) nur eine Rückfrage */
  let gefragt = false;
  // In der Übungsrunde erst nach einem eigenen Versuch (KlassenApp 4)
  if (opt.runde) { const lb = knopf('loesung'); lb.disabled = true; lb.title = 'Erst selbst probieren – nach dem ersten Prüfen geht die Lösung.'; }
  knopf('loesung').onclick = () => {
    const lb = knopf('loesung');
    if (!gefragt && !versuche && hilfeNr < t.hilfen.length) { gefragt = true; lb.innerHTML = `${icon('loesung', '')} Selbst probiert? Nochmal tippen`; return; }
    fb.innerHTML = kasten('info loesung', 'zeigt', `<b>Lösung:</b> ${loesungText(t)}${weg()}`);
    if (t.typ !== 'zahl') markiereOptionen(el, t, antwortLesen(el, t));
    if (opt.beiLoesung) opt.beiLoesung();
    abschluss(false);
  };
  qsa('input', el).forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!erledigt) knopf('pruefen').click(); else knopf('weiter').click(); } }));
}

/* ---------- Formeln: x_W → x<sub>W</sub>, x^2 → x<sup>2</sup>, x_{max} → x<sub>max</sub> ----------
   Wirkt auf jeden sichtbaren Text außer Code (code, pre, kbd, textarea, svg, Klasse „roh“).
   Nur ein Zeichen oder {…} als Index, damit Bezeichner wie btn_taster unverändert bleiben. */
const FORMEL = /([A-Za-z0-9′')\]])([_^])(\{([^{}]+)\}|[A-Za-z0-9])(?![A-Za-z0-9_])/g;
const OHNE_FORMEL = 'code,pre,kbd,samp,textarea,script,style,svg,.roh';
function textKnoten(root, test) {
  const out = [];
  if (root.nodeType === 3) { if (test(root)) out.push(root); return out; }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (test(n)) out.push(n);
  return out;
}
function formelnSetzen(root) {
  const liste = textKnoten(root, n => { FORMEL.lastIndex = 0; return FORMEL.test(n.data) && !(n.parentElement && n.parentElement.closest(OHNE_FORMEL)); });
  for (const n of liste) {
    const frag = document.createDocumentFragment(), t = n.data; let pos = 0;
    t.replace(FORMEL, (ganz, basis, art, idx, klammer, off) => {
      frag.append(t.slice(pos, off) + basis);
      const e = document.createElement(art === '_' ? 'sub' : 'sup'); e.textContent = klammer != null ? klammer : idx; frag.append(e);
      pos = off + ganz.length; return ganz;
    });
    frag.append(t.slice(pos)); n.replaceWith(frag);
  }
}

/* ---------- Fachbegriffe: antippen → Mini-Erklärung in Kaimys Sprechblase ----------
   Quelle: Feld „begriffe“ im Modul ({ 'Wendepunkt': 'Erklärung …' }) oder PM.registerBegriffe({...}) für die ganze App.
   Markiert wird automatisch das erste Vorkommen je Begriff in jedem neu angezeigten Abschnitt (auch mit Endung: -e, -n, -en, -s, -es, -er, -ern).
   Nicht markiert: Knöpfe, Links, Eingaben, Code, Kopfleiste, Modultitel und der ganze Selbsttest (Klasse „test-modus“). */
const OHNE_BEGRIFF = 'a,button,label,input,textarea,select,code,pre,kbd,samp,script,style,svg,.fb,.roh,.test-modus,#figur,.kopf,.tabs,.tagesmodul,.alle-kopf,details.gruppe>summary';
const BEGRIFF_BLOCK = '.card,.modal-box,.tagesmodul,section,#pm-main';
let BEGRIFF_RE = null;
function registerBegriffe(obj) {
  for (const [name, text] of Object.entries(obj || {})) S.begriffe[name.toLowerCase()] = { name, text };
  BEGRIFF_RE = null;
}
function begriffRegex() {
  if (BEGRIFF_RE) return BEGRIFF_RE;
  const namen = Object.values(S.begriffe).map(b => b.name).sort((a, b) => b.length - a.length);
  if (!namen.length) return null;
  const alt = namen.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return (BEGRIFF_RE = new RegExp(`(^|[^\\p{L}\\p{N}_])(${alt})(ern|en|es|er|e|n|s)?(?=[^\\p{L}\\p{N}_]|$)`, 'giu'));
}
function begriffeMarkieren(root) {
  const re = begriffRegex(); if (!re) return;
  const schon = new Set();
  const liste = textKnoten(root, n => { re.lastIndex = 0; return re.test(n.data) && !(n.parentElement && n.parentElement.closest(OHNE_BEGRIFF)); });
  for (const n of liste) {
    const frag = document.createDocumentFragment(), t = n.data; let pos = 0, treffer = false;
    re.lastIndex = 0;
    t.replace(re, (ganz, vor, wort, endung, off) => {
      const key = wort.toLowerCase(); if (schon.has(key) || !S.begriffe[key]) return ganz;
      const block = n.parentElement && n.parentElement.closest(BEGRIFF_BLOCK);   // je Abschnitt nur einmal markieren
      if (block && block.querySelector(`.fb[data-begriff="${CSS.escape(key)}"]`)) { schon.add(key); return ganz; }
      schon.add(key); treffer = true;
      frag.append(t.slice(pos, off) + vor);
      const e = document.createElement('button'); e.type = 'button'; e.className = 'fb'; e.dataset.begriff = key;   // button: iOS meldet Taps auf span nicht zuverlässig (Mathe-FACH, iOS-Regel 6)
      e.title = 'Kurz erklärt'; e.textContent = wort + (endung || ''); frag.append(e);
      pos = off + ganz.length; return ganz;
    });
    if (!treffer) continue;
    frag.append(t.slice(pos)); n.replaceWith(frag);
  }
}
function erklaereBegriff(key) {
  const b = S.begriffe[key]; if (!b) return;
  const text = `<b>${esc(b.name)}:</b> ${b.text}`;
  sag(text, 'zeigt', Math.min(16000, 5000 + text.length * 55), true);
}
/* „Code kopieren“: nur an Blöcken mit Opt-in `<pre class="code kopierbar">` (Kopiervorlagen),
   nie an Prüf-, Ordnen- oder Lösungsblöcken vor der Freigabe, weil Kopieren dort das Lernen umgeht. Kopiert den reinen Text. */
function kopierKnoepfe(root) {
  const bloecke = root.matches && root.matches('pre.kopierbar') ? [root] : qsa('pre.kopierbar', root);
  bloecke.forEach(pre => {
    if (pre.parentElement && pre.parentElement.classList.contains('code-kopier')) return;
    const huelle = document.createElement('div'); huelle.className = 'code-kopier';
    pre.replaceWith(huelle); huelle.appendChild(pre);
    huelle.insertAdjacentHTML('afterbegin', '<button type="button" class="btn kopier-knopf" aria-label="Code kopieren">Code kopieren</button>');
  });
}
function textKopieren(text, fertig) {
  const alt = () => { try { const a = document.createElement('textarea'); a.value = text; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); fertig(ok); } catch (e) { fertig(false); } };
  try { if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => fertig(true), alt); else alt(); } catch (e) { alt(); }
}
function aufbereiten(root) { try { formelnSetzen(root); begriffeMarkieren(root); if (root.nodeType === 1) kopierKnoepfe(root); } catch (e) { console.error(e); } }
function aufbereitenBeobachten() {
  aufbereiten(document.body);
  new MutationObserver(liste => {
    for (const mu of liste) {
      if (mu.type === 'characterData') { if (mu.target.parentElement) aufbereiten(mu.target.parentElement); continue; }
      mu.addedNodes.forEach(n => { if (n.nodeType === 1) aufbereiten(n); else if (n.nodeType === 3 && n.parentNode) aufbereiten(n); });
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}

/* ---------- Werkzeuge für Experimente ---------- */
function regler(parent, o) {
  const w = document.createElement('label'); w.className = 'slider';
  w.innerHTML = `<span class="sl-l">${o.label}</span><input type="range" min="${o.min}" max="${o.max}" step="${o.step || 0.1}" value="${o.wert}"><output></output>`;
  const inp = qs('input', w), out = qs('output', w), f = o.format || fmt;
  const upd = () => { let v = +inp.value; if (o.einrasten != null && Math.abs(v - o.einrasten) < (o.step || .1) * .6) v = o.einrasten; out.textContent = f(v); return v; };
  inp.addEventListener('input', () => { const v = upd(); o.bei && o.bei(v); });
  upd(); parent.appendChild(w);
  return { el: w, get wert() { return upd(); }, setze(v) { inp.value = v; const x = upd(); o.bei && o.bei(x); } };
}
function schalter(parent, o) {
  const w = document.createElement('label');
  w.innerHTML = `<input type="checkbox" ${o.an ? 'checked' : ''}> ${o.label}`;
  const inp = qs('input', w); inp.addEventListener('change', () => o.bei && o.bei(inp.checked));
  parent.appendChild(w); return { get an() { return inp.checked; } };
}
const api = { plot, poly, fmt, m, esc, rng: makeRng, sag, regler, schalter, zeigerX, qs, qsa, buehne: o => buehne(o) };

/* ---------- Hintergrund: Low-Poly aus Palettenfarben ---------- */
const mischen = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',') + ')'; };
function verlauf(stops, t) { t = Math.max(0, Math.min(1, t)); const n = stops.length - 1, i = Math.min(Math.floor(t * n), n - 1); return mischen(stops[i], stops[i + 1], t * n - i); }
/* Handy: Blendet der Browser beim Scrollen die Adressleiste aus, ändert sich nur die Höhe.
   Das Muster wird deshalb einmal für die große Viewport-Höhe (100lvh) gezeichnet und nur neu, wenn sich die Breite ändert
   oder das Fenster höher wird als gezeichnet – sonst springt der Hintergrund. */
let hgMass = null;
function grosseHoehe() {
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:100vh;height:100lvh;visibility:hidden;pointer-events:none';
  document.body.appendChild(p); const v = p.offsetHeight; p.remove();
  return Math.max(window.innerHeight, document.documentElement.clientHeight || 0, v || 0);
}
function hintergrund() {
  let c = qs('#pm-hg');
  if (!c) { c = document.createElement('canvas'); c.id = 'pm-hg'; c.setAttribute('aria-hidden', 'true'); document.body.prepend(c); }
  const w = window.innerWidth;
  if (hgMass && hgMass.w === w && hgMass.h >= window.innerHeight) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2), h = grosseHoehe();
  hgMass = { w, h };
  c.style.height = h + 'px';
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const stops = S.cfg.hintergrund || ['#7f3b86', '#4d2352', '#0f4da3', '#0d2f6d', '#26243a'];
  const cssListe = n => { const v = getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return v ? v.split(/\s*,\s*/) : null; }; /* Derivatfarben aus themes/<d>.css */
  const akz = S.cfg.akzente || cssListe('--hg-akzente') || ['#b45eb3', '#0e82ce', '#7f3b86'], funk = S.cfg.funken || cssListe('--hg-funken') || ['#dbe0e7', '#41f3fc', '#fbdf6b', '#e38dd6'];
  const zelle = Math.max(70, Math.min(w, h) / 7), nx = Math.ceil(w / zelle) + 2, ny = Math.ceil(h / zelle) + 2, R = makeRng(20261118);
  const pt = []; for (let j = 0; j < ny; j++) { pt[j] = []; for (let i = 0; i < nx; i++) pt[j][i] = [(i - .5 + (R.next() - .5) * .8) * zelle, (j - .5 + (R.next() - .5) * .8) * zelle]; }
  const dreieck = (a, b, d) => {
    const cx = (a[0] + b[0] + d[0]) / 3, cy = (a[1] + b[1] + d[1]) / 3;
    let col = verlauf(stops, (cx / w) * .45 + (cy / h) * .55 + (R.next() - .5) * .12);
    if (R.next() < .03) col = R.pick(akz);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(d[0], d[1]); g.closePath();
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1; g.fill(); g.stroke();
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = pt[j][i], b = pt[j][i + 1], d = pt[j + 1][i], e = pt[j + 1][i + 1];
    if ((i + j) % 2) { dreieck(a, b, e); dreieck(a, e, d); } else { dreieck(a, b, d); dreieck(b, e, d); }
  }
  for (let k = 0; k < 40; k++) { const x = R.next() * w, y = R.next() * h, s = R.next() < .2 ? 2 : 1; g.fillStyle = R.pick(funk); g.globalAlpha = .55; g.fillRect(Math.round(x), Math.round(y), 2 * s, 2 * s); g.globalAlpha = 1; }
}

/* ---------- Avatar-Baukasten (Daten in window.PM_AVATAR) ---------- */
const AV = () => window.PM_AVATAR;
const bildCache = {}, pixelCache = {};
const ladeBild = src => bildCache[src] || (bildCache[src] = new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }));
async function pixel(src) {
  if (pixelCache[src]) return pixelCache[src];
  const img = await ladeBild(src), c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); if (img) g.drawImage(img, 0, 0);
  return (pixelCache[src] = g.getImageData(0, 0, 32, 32));
}
/* Bonus-Teile: Teile mit "bonus": "zeit60" gibt es nur im Autobattler (ab 60 Min. Zeit, settings.sek); in der LernApp werden sie nie gezeigt, gewählt oder gemalt */
const BONUS_SEK = 3600;
const bonusFrei = t => !t || !t.bonus;
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function avatarStand() {
  const a = AV(); if (!a) return null;
  const s = S.st.settings.avatar || {};
  const teile = Object.assign({}, a.standard.teile, s.teile);
  // Teile, die es nach einem Grafik-Update nicht mehr gibt, fallen auf den Standard zurück (Stand bleibt sonst erhalten)
  a.ebenen.forEach(e => { const id = teile[e.id]; if (id && !e.teile.some(t => t.id === id)) teile[e.id] = a.standard.teile[e.id] || null; });
  a.ebenen.forEach(e => { const t = e.teile.find(x => x.id === teile[e.id]); if (t && !bonusFrei(t)) teile[e.id] = null; });   // gesperrte Bonus-Teile nie zeigen
  return { teile, farben: Object.assign({}, a.standard.farben, s.farben) };
}
function farbKarte(e, t, wahl) {
  const a = AV(), map = {};
  const add = (von, nach) => { if (nach) von.forEach((h, i) => { if (h && nach[i]) map[h] = nach[i]; }); };
  add(a.rampen.haut.schluessel, a.rampen.haut.reihen[wahl.farben.haut]);
  if (e.farbe === 'haar') add(a.rampen.haar.schluessel, a.rampen.haar.reihen[wahl.farben.haar]);
  if (t.rollen && e.farbe !== 'haar') add(t.rollen, a.rampen.stoff.reihen[wahl.farben[e.id]]);   // Kleidung und Brillengestell
  return map;
}
async function avatarMalen(canvas, wahl, nur) {
  const a = AV(); if (!a || !canvas) return;
  wahl = wahl || avatarStand();
  const out = new ImageData(32, 32), o = out.data;
  for (const e of a.ebenen) {
    let tid = wahl.teile[e.id];
    if (nur) { if (e.id === nur.ebene) tid = nur.teil; else if (e.id !== 'koerper') continue; }
    const t = tid && e.teile.find(x => x.id === tid); if (!t) continue;
    const d = (await pixel(t.bild)).data, karte = {};
    for (const [k, v] of Object.entries(farbKarte(e, t, wahl))) karte[k] = hexRGB(v);
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const hx = '#' + [d[i], d[i + 1], d[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
      const c = karte[hx] || [d[i], d[i + 1], d[i + 2]];
      o[i] = c[0]; o[i + 1] = c[1]; o[i + 2] = c[2]; o[i + 3] = 255;
    }
  }
  canvas.width = canvas.height = 32; canvas.getContext('2d').putImageData(out, 0, 0);
}
function ansichtAvatar(el) {
  const a = AV();
  if (!a) { el.innerHTML = '<div class="card">In dieser App gibt es noch keinen Avatar-Baukasten.</div>'; return; }
  const wahl = avatarStand();
  el.innerHTML = buehne({ titel: 'Dein Avatar', unter: 'Stell dir deine Figur zusammen – alles wird automatisch gespeichert.' }) + `<div class="glas seite-glas">
    <div class="av-wrap"><div class="av-buehne"><canvas class="px" id="av-gross" width="32" height="32" role="img" aria-label="Dein Avatar"></canvas>
    <div class="knoepfe" style="justify-content:center"><button class="btn" data-act="zufall">🎲 Zufall</button><button class="btn ghost" data-act="std">Zurücksetzen</button></div></div>
    <div class="av-reihen"></div></div></div>`;
  const reihen = qs('.av-reihen', el), gross = qs('#av-gross', el);
  const sichern = () => { S.st.settings.avatar = JSON.parse(JSON.stringify(wahl)); speichern(); avatarMalen(gross, wahl); };
  const hatRollen = e => { const t = e.teile.find(x => x.id === wahl.teile[e.id]); return !!(t && t.rollen); };
  const gruppeVon = e => (e.id === 'koerper' ? ['haut', a.rampen.haut] : e.farbe === 'haar' ? ['haar', a.rampen.haar] : (e.farbe === 'stoff' || hatRollen(e)) ? [e.id, a.rampen.stoff] : [null, null]);
  const aufbauen = () => {
    reihen.innerHTML = '';
    for (const e of a.ebenen) {
      if (e.teile.every(t => t.bonus)) continue;   // Bonus-Ebene nur im Autobattler
      const box = document.createElement('section'); box.className = 'av-ebene';
      box.innerHTML = `<h3>${esc(e.name)}</h3><div class="av-teile"></div><div class="av-farben"></div>`;
      const teile = qs('.av-teile', box);
      for (const t of (e.pflicht ? [] : [{ id: null, name: 'ohne' }]).concat(e.teile)) {
        const b = document.createElement('button'); b.type = 'button';
        b.className = 'av-teil' + ((wahl.teile[e.id] || null) === t.id ? ' aktiv' : ''); b.title = t.name; b.setAttribute('aria-label', `${e.name}: ${t.name}`);
        if (t.id) { const c = document.createElement('canvas'); c.className = 'px'; b.appendChild(c); avatarMalen(c, wahl, { ebene: e.id, teil: t.id }); } else b.textContent = 'ohne';
        if (t.bonus && !bonusFrei(t)) { b.disabled = true; b.classList.add('gesperrt'); b.title = `${t.name} (noch ${Math.max(1, Math.ceil((BONUS_SEK - (+S.st.settings.sek || 0)) / 60))} Min. in der App)`; b.insertAdjacentHTML('beforeend', '<span class="schloss" aria-hidden="true">🔒</span>'); }
        b.onclick = () => { wahl.teile[e.id] = t.id; sichern(); aufbauen(); };
        teile.appendChild(b);
      }
      const [key, gruppe] = gruppeVon(e), fb = qs('.av-farben', box);
      if (gruppe && e.farbe !== 'stoff' && e.id !== 'koerper' && e.farbe !== 'haar') fb.insertAdjacentHTML('beforebegin', '<p class="small" style="margin:.4rem 0 .2rem">Gestellfarbe</p>');
      if (gruppe && wahl.teile[e.id]) for (const [name, r] of Object.entries(gruppe.reihen)) {
        const b = document.createElement('button'); b.type = 'button';
        b.className = 'av-farbe' + (r ? '' : ' orig') + (wahl.farben[key] === name ? ' aktiv' : ''); b.title = name; b.setAttribute('aria-label', `Farbe ${name}`);
        if (r) b.style.background = `linear-gradient(135deg,${r[0]} 0 34%,${r[1]} 34% 67%,${r[2]} 67%)`;
        b.onclick = () => { wahl.farben[key] = name; sichern(); aufbauen(); };
        fb.appendChild(b);
      } else fb.remove();
      reihen.appendChild(box);
    }
  };
  qs('[data-act="zufall"]', el).onclick = () => {
    const R = makeRng();
    for (const e of a.ebenen) {
      const opts = e.teile.filter(bonusFrei).map(t => t.id); if (!opts.length) { wahl.teile[e.id] = null; continue; } if (!e.pflicht && e.id !== 'gesicht' && R.chance(.15)) wahl.teile[e.id] = null; else wahl.teile[e.id] = R.pick(opts);
      const [key, gruppe] = gruppeVon(e); if (key) wahl.farben[key] = R.pick(Object.keys(gruppe.reihen));
    }
    sichern(); aufbauen(); spruch('Neuer Look! Gefällt er dir?', 'idle', 2500);
  };
  qs('[data-act="std"]', el).onclick = () => { Object.assign(wahl.teile, a.standard.teile); Object.assign(wahl.farben, a.standard.farben); sichern(); aufbauen(); };
  avatarMalen(gross, wahl); aufbauen();
}

/* ---------- Ansichten ---------- */
function registerModule(mod) {
  S.modules.push(mod); S.byId[mod.id] = mod; if (mod.begriffe) registerBegriffe(mod.begriffe);
  // Kontexte: jeder Generator kennt den Pool seines Moduls, damit Kurztest und Ausfall-Training einen Kontext ziehen können
  if (mod.kontexte && mod.kontexte.length) [...((mod.uebung || {}).generatoren || []), ...((mod.selbsttest || {}).generatoren || [])].forEach(g => { if (typeof g === 'function' && !g._kontexte) g._kontexte = mod.kontexte; });
  // Materialkasten: Modulfeld `material` ({ titel, html } oder Liste davon) steht eingeklappt über jeder Übungs- und Selbsttestaufgabe
  if (mod.material) [...((mod.uebung || {}).generatoren || []), ...((mod.selbsttest || {}).generatoren || [])].forEach(g => { if (typeof g === 'function' && g._material === undefined) g._material = mod.material; });
}
/** Zusatzseite, z. B. Hilfe: { id, titel, nav?: 'Linktext im Kopf', fuss?: 'Linktext im Footer', inhalt: api => html } */
function registerSeite(seite) { S.seiten.push(seite); }
const seite = id => S.seiten.find(x => x.id === id);
function registerCollection(items) { S.items = items; }
const prozent = x => Math.round(x * 100) + ' %';
const TABS = [['erklaerung', 'Erklärung'], ['experiment', 'Experiment'], ['ueben', 'Üben'], ['test', 'Selbsttest']];
// Module mit Feld `unterricht` (Aufgaben der Stunde mit gestuften Hilfen) bekommen vorne den Reiter „Im Unterricht“
const tabsVon = mod => (mod.unterricht ? [['unterricht', 'Im Unterricht']].concat(TABS) : TABS);
// Adresse eines Reiters; das Ausfall-Training (gemischtes Ersatz-Modul) bringt mit `pfad` eine eigene mit.
const ziel = (mod, tab) => (mod.pfad ? mod.pfad(tab) : `#/modul/${mod.id}/${tab}`);

// Navigation ohne echten Seitenwechsel: Links mit href="#/…" werden abgefangen.
// Grund: In eingebetteten Vorschauen (z. B. Teams auf dem iPad) werden Link-Navigationen blockiert.
let ROUTE = (() => { try { return location.hash || '#/'; } catch (e) { return '#/'; } })();
/* Laufende Übungsrunde oder Selbsttest schützen: Jede Aktion, die die Ansicht wechselt
   (Menü, Reiter, Fußlinks wie Impressum, Zurück-Taste), fragt vorher „Übung abbrechen?“. Neuladen und Schließen zeigen die
   Standardfrage des Browsers (eigener Text ist dort nicht erlaubt). LAUF ist eine Funktion der aktiven Runde, die sagt,
   ob gerade etwas verloren ginge; render() setzt sie zurück. */
let LAUF = null;
function laufAktiv() { try { return !!(LAUF && LAUF.aktiv()); } catch (e) { return false; } }
function abbrechenFragen(weiter) {
  if (!laufAktiv()) { weiter(); return; }
  const was = LAUF.test ? 'Selbsttest' : 'Übung';
  const zu = modal(`<h2>${was} abbrechen?</h2><p>${LAUF.test ? 'Dein Selbsttest ist noch nicht fertig. Wenn du jetzt wechselst, wird er nicht gewertet.' : 'Deine Runde ist noch nicht fertig. Wenn du jetzt wechselst, geht sie verloren und zählt nicht.'}</p>
    ${knoepfe(`<button class="btn ghost" data-act="abbruch">${was} abbrechen</button>`, `<button class="btn primary" data-zu>Weiter üben</button>`)}`);
  qs('#modal [data-act="abbruch"]').onclick = () => { LAUF = null; zu(); weiter(); };
}
function geh(ziel) {
  if (laufAktiv()) { abbrechenFragen(() => geh(ziel)); return; }
  if (ziel === ROUTE) { render(); return; }
  ROUTE = ziel;
  try { history.pushState(null, '', ziel); } catch (e) { /* Vorschau ohne History: egal */ }
  render(); try { window.scrollTo(0, 0); } catch (e) { /* egal */ }
}
function vonAdresse() {
  try {
    const h = location.hash || '#/'; if (h === ROUTE) return;
    // Zurück-Taste während einer Runde: Adresse erst zurückstellen, dann fragen
    if (laufAktiv()) { try { history.pushState(null, '', ROUTE); } catch (e) { /* egal */ } abbrechenFragen(() => { ROUTE = h; try { history.replaceState(null, '', h); } catch (e) { /* egal */ } render(); }); return; }
    ROUTE = h; render();
  } catch (e) { /* egal */ }
}

function render() {
  const [pfad, frage] = ROUTE.replace(/^#\/?/, '').split('?');
  const h = pfad.split('/');
  const main = qs('#pm-main');
  LAUF = null; menueZu();
  qsa('.nav a').forEach(a => a.classList.toggle('aktiv', a.dataset.nav === (h[0] === 'seite' ? 'seite-' + h[1] : (h[0] || 'start'))));
  const mk = qs('.leiste-mehr-knopf'); if (mk) mk.classList.toggle('aktiv', !!qs('#pm-mehr a.aktiv'));
  document.body.classList.remove('leiste-zu');
  main.innerHTML = ''; main.classList.remove('rein'); void main.offsetWidth; main.classList.add('rein');   // kleiner Übergang
  if (h[0] === 'modul' && S.byId[h[1]]) ansichtModul(main, S.byId[h[1]], h[2]);
  else if (h[0] === 'modul' && S.gesperrt && S.gesperrt[h[1]]) main.innerHTML = buehne({ titel: 'Noch nicht freigeschaltet', unter: `Kommt am ${S.gesperrt[h[1]].split('-').reverse().slice(0, 2).join('.')}.` }) + leiste('<a class="btn" href="#/">Zur Übersicht</a>', '');
  else if (h[0] === 'buch') ansichtBuch(main);
  else if (h[0] === 'daten') ansichtDaten(main);
  else if (h[0] === 'avatar') ansichtAvatar(main);
  else if (h[0] === 'ausfall') ansichtAusfall(main, h[1], frage || '');
  else if (h[0] === 'seite' && seite(h[1])) { main.innerHTML = seite(h[1]).inhalt(api); }
  else ansichtStart(main);
  window.scrollTo(0, 0);
}

/* Startseite: oben das Tagesmodul als große Karte
   mit den Knöpfen „Aufgaben der Stunde“ und „Üben“, darunter die Fortschrittsbahn (Kaimy läuft bis zum Stand),
   zwei Kacheln (Weiter üben, Selbsttest offen) und „Alle Themen“ zugeklappt mit Statusfilter. Kein Erklärtext, kein Avatar. */
function ansichtStart(el) {
  bekanntPruefen();
  const n = S.modules.length, fertig = S.modules.filter(x => status(x.id) === 'erschlossen').length;
  const neu = S.modules.filter(x => istNeu(x.id)).length;
  if (!n) { el.innerHTML = leerStart(); return; }   // App ohne Module
  const tm = tagesmodulKarte();
  let html = tm + fortschrittsbahn(n, fertig) + startKacheln(n, fertig);
  const gruppen = [];
  for (const mod of S.modules) { let g = gruppen.find(x => x.name === mod.gruppe); if (!g) gruppen.push(g = { name: mod.gruppe, mods: [] }); g.mods.push(mod); }
  // „Alle Themen“ startet offen; die Kapitel sind zugeklappt (Kapitelübersicht mit „x/y geschafft“), offen nur das Kapitel des Tagesmoduls.
  const tmIds = tagesmodule().mods.map(x => x.id);
  // „Alle Themen“ ist nicht mehr zuklappbar; zuklappbar sind nur die Kapitel.
  html += `<section class="alle glas"><div class="alle-kopf"><h2>Alle Themen${neu ? ` <span class="badge neu">${neu} neu</span>` : ''}</h2><span class="anz">${n}</span></div>
    <div class="filter" role="group" aria-label="Themen filtern">${[['alle', 'alle'], ['offen', 'offen'], ['geuebt', 'geübt'], ['erschlossen', 'geschafft']].map(([k, l], i) => `<button class="chip${i ? '' : ' an'}" data-filter="${k}">${l}</button>`).join('')}</div>`;
  for (const g of gruppen) {
    const geschafft = g.mods.filter(x => status(x.id) === 'erschlossen').length, offenG = g.mods.some(x => tmIds.includes(x.id));
    html += `<details class="gruppe"${offenG ? ' open data-start="1"' : ''}><summary><h2>${esc(g.name || '')}${g.mods.some(x => istNeu(x.id)) ? ' <span class="badge neu">neu</span>' : ''}</h2><span class="kap-stand${geschafft === g.mods.length ? ' fertig' : ''}">${geschafft}/${g.mods.length} geschafft</span></summary><div class="mods">`;
    for (const mod of g.mods) {
      const s = ms(mod.id), st = status(mod.id);
      const offen = (mod.voraus || []).filter(v => S.byId[v] && status(v) !== 'erschlossen').map(v => S.byId[v].titel);
      const neuMod = istNeu(mod.id);
      html += `<a class="card mod st-${st}${neuMod ? ' neu' : ''}" data-st="${st}" href="#/modul/${mod.id}"><div class="mod-top"><span><span class="badge st-${st}">${ST_LABEL[st]}</span>${neuMod ? ' <span class="badge neu">neu</span>' : ''}</span><span class="bereich">${esc(mod.bereich || '')}</span></div>
        <h3>${mod.titel}</h3><p class="kurz">${mod.kurz || ''}</p>
        <div class="mod-foot"><span>Runden: ${s.rounds}</span><span>Bester Test: ${s.bestTest ? prozent(s.bestTest) : '–'}</span></div>
        ${offen.length && st !== 'erschlossen' ? `<p class="empf">Empfohlen vorher: ${offen.join(', ')}</p>` : ''}</a>`;
    }
    html += '</div></details>';
  }
  el.innerHTML = html + '</section>';
  const alle = qs('section.alle', el);
  const filtern = f => {
    el.querySelectorAll('.filter .chip').forEach(c => c.classList.toggle('an', c.dataset.filter === f));
    alle.querySelectorAll('.mod').forEach(m => { m.hidden = !(f === 'alle' || (f === 'nicht' ? m.dataset.st !== 'erschlossen' : m.dataset.st === f)); });
    // Beim Filtern klappen Kapitel mit Treffern auf, Kapitel ohne Treffer verschwinden; „alle“ zeigt wieder die Kapitelübersicht.
    alle.querySelectorAll('.gruppe').forEach(g => { const treffer = [...g.querySelectorAll('.mod')].some(m => !m.hidden); g.hidden = !treffer; g.open = f === 'alle' ? g.dataset.start === '1' : treffer; });
  };
  el.querySelectorAll('.filter .chip').forEach(c => c.onclick = () => filtern(c.dataset.filter));
  const zuTests = qs('[data-zeige="nicht"]', el);
  if (zuTests) zuTests.onclick = () => { filtern('nicht'); alle.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  laufen(qs('.bahn', el));
}

/* Leerzustand: App ohne Module zeigt eine leere Bahn mit dem wartenden Kaimy statt „Alle Themen 0“. */
function leerStart() {
  const A = ASSETS(), bild = FIGUR_AN() && A.figur_idle ? A.figur_idle : (A.icon_stern || A.icon_pflicht || '');
  return `<section class="leer glas" aria-label="Noch keine Themen"><img class="px" src="${bild}" width="64" height="64" alt=""><div class="bahn leer-bahn" style="--n:1;--p:0"><div class="spur"></div><span class="ziel" aria-hidden="true"></span></div><h2>Dein erstes Thema kommt bald.</h2></section>`;
}
function fortschrittsbahn(n, fertig) {
  if (!n) return '';
  const p = fertig / n, lauf = FIGUR_AN() && ASSETS().figur_laeuft; // Kaimy aus → der PixelStern markiert den Stand
  return `<section class="lauf" aria-label="Fortschritt"><div class="bahn" style="--n:${n};--p:${p}">
    <div class="spur"></div><div class="voll"></div>${lauf ? '<canvas class="px laeufer" width="32" height="32" aria-hidden="true"></canvas>' : `<span class="stern-marke" style="--x:${p}" aria-hidden="true"><img class="px" src="${ASSETS().icon_stern || ASSETS().icon_pflicht || ASSETS().figur_idle || ''}" width="16" height="16" alt=""></span>`}<span class="ziel" aria-hidden="true"></span></div>
    <p><span><b>${fertig}</b> von ${n} ${n === 1 ? 'Thema' : 'Themen'} geschafft</span><span>${fertig === n ? 'alles geschafft!' : 'noch ' + (n - fertig)}</span></p></section>`;
}
// Kaimy läuft beim Öffnen bis zum Stand (Lauf-Frames, figur_laeuft); bei reduzierter Bewegung steht er gleich dort.
function laufen(bahn) {
  const cv = bahn && qs('.laeufer', bahn); if (!cv) return;
  const g = cv.getContext('2d'), I = new Image(), p = Number(bahn.style.getPropertyValue('--p')) || 0;
  const still = STILL();
  const mal = (f, x) => { g.imageSmoothingEnabled = false; g.clearRect(0, 0, 32, 32); g.drawImage(I, f * 32, 0, 32, 32, 0, 0, 32, 32); cv.style.setProperty('--x', x); };
  I.onload = () => {
    if (still || p === 0) { mal(0, p); return; }
    const dauer = 600 + 1600 * p, t0 = performance.now();
    const schritt = t => { const q = Math.min(1, (t - t0) / dauer); if (!cv.isConnected) return;
      mal(q < 1 ? Math.floor((t - t0) / 140) % 4 : 0, p * q); if (q < 1) requestAnimationFrame(schritt); };
    requestAnimationFrame(schritt);
  };
  I.src = ASSETS().figur_laeuft;
}
function startKacheln(n, fertig) {
  const tage = S.cfg.stunden || {}, tm = tagesmodule(), datum = d => d.split('-').reverse().slice(0, 2).join('.') + '.';
  const geuebt = S.modules.filter(x => status(x.id) === 'geuebt').sort((a, b) => (tage[b.id] || '').localeCompare(tage[a.id] || ''))[0];
  const tests = S.modules.filter(x => status(x.id) !== 'erschlossen' && x.selbsttest).length;
  // Noch offen aus dem Unterricht: neueste schon gehaltene Stunde vor dem Tagesmodul, deren Thema noch nicht geschafft ist.
  const nachholen = tm.datum ? S.modules.filter(x => tage[x.id] && tage[x.id] < tm.datum && status(x.id) !== 'erschlossen' && x !== geuebt)
    .sort((a, b) => tage[b.id].localeCompare(tage[a.id]))[0] : null;
  const k = [];
  if (geuebt) k.push(`<a class="kachel" href="#/modul/${geuebt.id}/ueben"><span class="mini">Weiter üben</span><b>${geuebt.titel}</b></a>`);
  if (tests) k.push(`<button class="kachel" data-zeige="nicht"><span class="mini">Selbsttest offen</span><span class="zahl">${tests}</span><small>${tests === 1 ? 'Thema wartet' : 'Themen warten'}</small></button>`);
  if (nachholen) k.push(`<a class="kachel" href="#/modul/${nachholen.id}"><span class="mini">Noch offen aus der Stunde</span><b>${nachholen.titel}</b><small>vom ${datum(tage[nachholen.id])}</small></a>`);
  return k.length ? `<div class="kacheln k${k.length}">${k.join('')}</div>` : '';
}

/* Tagesmodul: steht auf der Startseite immer ganz oben.
   Quelle ist das Manifest-Feld `stunden` (Datum der ersten Stunde je Modul). Tagesmodul = Modul(e) mit dem
   neuesten Datum bis einschließlich heute, also die heutige Stunde oder sonst die zuletzt gehaltene;
   liegt noch kein Datum in der Vergangenheit, das nächste kommende. Ohne `stunden` entfällt die Karte. */
function heuteISO() {
  // Testparameter ?heute=JJJJ-MM-TT für den Klassen-App-Test der Datumssperre
  try { const t = new URLSearchParams(location.search).get('heute'); if (/^\d{4}-\d{2}-\d{2}$/.test(t || '')) return t; } catch (e) { /* egal */ }
  const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/* Datumssperre: Ein Modul, dessen Datum in `stunden` nach heute liegt (vorgebaut),
   ist bis zu diesem Tag unsichtbar: Liste, Tagesmodul, Ausfall-Training, Feedback und direkte Adresse. Nur Anzeige, kein Schutz:
   der Inhalt steht öffentlich im Quelltext, eine falsche Geräteuhr zeigt ihn früher. Für Klassenarbeiten nie verwenden. */
function datumssperre() {
  const tage = S.cfg.stunden || {}, heute = heuteISO(); S.gesperrt = {};
  S.modules = S.modules.filter(m => {
    const d = tage[m.id];
    if (/^\d{4}-\d{2}-\d{2}$/.test(d || '') && d > heute) { S.gesperrt[m.id] = d; delete S.byId[m.id]; return false; }
    return true;
  });
}
function tagesmodule(heute = heuteISO()) {
  const tage = S.cfg.stunden || {};
  const mit = S.modules.filter(x => /^\d{4}-\d{2}-\d{2}$/.test(tage[x.id] || ''));
  if (!mit.length) return { datum: null, mods: [] };
  const vorbei = mit.map(x => tage[x.id]).filter(d => d <= heute).sort();
  const datum = vorbei.length ? vorbei[vorbei.length - 1] : mit.map(x => tage[x.id]).sort()[0];
  return { datum, mods: mit.filter(x => tage[x.id] === datum) };
}
function tagesmodulKarte() {
  const T = tagesmodule(), heute = heuteISO();
  if (!T.mods.length) return '';
  const wann = T.datum === heute ? 'Heute im Unterricht' : (T.datum < heute ? 'Zuletzt im Unterricht' : 'Als Nächstes im Unterricht');
  const datum = T.datum.split('-').reverse().join('.');
  return T.mods.map((mod, i) => {
    const neuMod = istNeu(mod.id), ziel = `#/modul/${mod.id}`;
    return `<section class="tagesmodul${neuMod ? ' neu' : ''}" aria-label="${wann}: ${esc(mod.titel)}">
      <p class="tm-kicker">${wann} · ${datum}${neuMod ? ' <span class="badge neu">neu</span>' : ''}</p>
      <h2>${mod.titel}</h2>${mod.gruppe ? `<p class="tm-gruppe">${esc(mod.gruppe)}</p>` : ''}
      <div class="knoepfe">${mod.unterricht ? `<a class="btn primary" href="${ziel}/unterricht">Aufgaben der Stunde →</a>` : `<a class="btn primary" href="${ziel}">Zum Thema →</a>`}${mod.uebung ? `<a class="btn" href="${ziel}/ueben">Üben</a>` : ''}</div></section>`;
  }).join('');
}

/* Seitenkopf „Bühne“: jede Seite beginnt wie die Startseite mit einer farbigen Karte im Derivat
   (gleicher Stil wie die Tageskarte). Oben eine Pfadzeile mit Link zur Übersicht statt „← Übersicht“, dann Titel, Unterzeile und
   das Wichtigste der Seite (Status, Knöpfe, Reiter) – von oben nach unten nach Wichtigkeit. */
function buehne({ pfad = [], titel, unter = '', extra = '', marke = '' }) {
  const kette = ['<a href="#/">Übersicht</a>'].concat(pfad.filter(Boolean).map(esc)).join(' <span aria-hidden="true">›</span> ');
  // Streifen für die eingeklappte Bühne (KlassenApp 8): Kurzpfad und Titel, rechts „Menü ▾“; nur sichtbar, solange eine Runde läuft
  const kurz = String(S.cfg.kurz || '').split('-')[0].replace(/\d+$/, '');
  const streifen = `<button type="button" class="buehne-streifen" aria-expanded="false"><span class="bs-titel">${kurz ? esc(kurz) + ' · ' : ''}${String(titel).replace(/<[^>]+>/g, '')}</span><span class="bs-menu">Menü ▾</span></button>`;
  return `<section class="tagesmodul buehne">${streifen}<div class="buehne-inhalt"><p class="tm-kicker">${kette}</p>${marke}<h1>${titel}</h1>${unter ? `<p class="tm-gruppe">${unter}</p>` : ''}${extra}</div></section>`;
}
/* Bühne beim Üben einklappen: Üben und Selbsttest klappen die Bühne mit jeder neuen Aufgabe zu;
   Streifen bzw. „Menü ▾“ klappt sie auf und wieder zu, ohne die Runde zu stören. Nach der Runde und beim Reiterwechsel volle Bühne. */
function buehneKlappen(el, zu) {
  const b = el && el.closest('#pm-main') ? qs('#pm-main .buehne') : null; if (!b) return;
  const st = b.querySelector('.buehne-streifen');
  document.body.classList.toggle('leiste-zu', zu === true); menueZu();   // Menüleiste unten klappt mit der Bühne (KlassenApp 11)
  if (zu === null) { b.classList.remove('klappbar', 'zu'); st.setAttribute('aria-expanded', 'true'); return; }
  b.classList.add('klappbar'); b.classList.toggle('zu', zu);
  st.setAttribute('aria-expanded', String(!zu)); qs('.bs-menu', st).textContent = zu ? 'Menü ▾' : 'Menü ▴';
  st.onclick = () => buehneKlappen(el, !b.classList.contains('zu'));
}

function ansichtModul(el, mod, tab) {
  const s = ms(mod.id);
  const tabs = tabsVon(mod);
  if (!tabs.some(x => x[0] === tab)) tab = mod.unterricht && !s.seen ? 'unterricht' : (s.seen ? 'ueben' : 'erklaerung');
  if (!s.seen) { s.seen = true; speichern(); }
  alsBekannt(mod.id);
  const st = status(mod.id);
  const offen = (mod.voraus || []).filter(v => S.byId[v] && status(v) !== 'erschlossen');
  el.innerHTML = buehne({ pfad: [mod.gruppe], titel: mod.titel, unter: mod.bezug || '',
    marke: `<span class="badge st-${st} buehne-status">${ST_LABEL[st]}</span>`,
    extra: `${offen.length && st !== 'erschlossen' ? `<p class="buehne-tipp">Tipp: Vorher hilft „${offen.map(v => `<a href="#/modul/${v}">${S.byId[v].titel}</a>`).join('“, „')}“.</p>` : ''}
    <nav class="tabs">${tabs.map(([k, l]) => `<a href="#/modul/${mod.id}/${k}" class="${k === tab ? 'aktiv' : ''}">${l}</a>`).join('')}</nav>` }) + '<div id="pm-tab"></div>';
  const box = qs('#pm-tab', el);
  const zeigt = FIGUR_AN() && ASSETS().figur_zeigt ? `<img class="px erkl-figur" src="${ASSETS().figur_zeigt}" alt="Kaimy zeigt auf die Erklärung">` : '';
  if (tab === 'erklaerung') box.innerHTML = `<div class="card erkl">${zeigt}${typeof mod.erklaerung === 'function' ? mod.erklaerung(api) : mod.erklaerung}</div>${leiste(`<a class="btn" href="#/modul/${mod.id}/ueben">Direkt üben</a>`, `<a class="btn primary" href="#/modul/${mod.id}/experiment">Zum Experiment →</a>`)}`;
  else if (tab === 'unterricht') ansichtUnterricht(box, mod);
  else if (tab === 'experiment') ansichtExperiment(box, mod);
  else if (tab === 'ueben') ansichtUeben(box, mod);
  else ansichtTest(box, mod);
}

/* Reiter „Im Unterricht“: die Aufgaben der Stunde als Karten (A, B, …), Format inhalte/README.md.
   Karte: { k, titel (Kurztitel), gruppe?, pflicht?: true, symbol?, partner?, rechner?,
     grafik? (HTML/SVG oder plot-Objekt, steht zuerst), text (Situation + Teilaufgaben), aufgabe? (automatisch geprüft),
     hilfen: [..] (einzige Quelle der Hilfen), loesung (ausführlicher Rechenweg, auch bei geprüften Karten) }.
   symbol = Kaimy-Pose (zeigt, denkt, staunt, freut, winkt, tipp) oder Icon (rechner, partner, code, tafel, baum, lupe, alarm).
   Anzeigegruppen: Karten mit gleichem Feld `gruppe` stehen zusammen auf einer Seite
   (z. B. 'Einstieg', 'A', 'B–D', 'Exit-Ticket'); ohne `gruppe` ist jede Karte eine eigene Seite. So verrät eine spätere
   Aufgabe keine Lösung einer früheren. modules[id].uaSeite = zuletzt offene Seite, uaBis = weiteste erreichte Seite.
   unterricht.gruppen = { '<gruppe>': 'Anweisung für alle Karten dieser Gruppe' } steht einmal oben auf der Seite.
   Stand je Karte lokal in modules[id].ua[k] = { h: geholte Hilfen, l: Lösung angesehen, ok: erledigt, e: Eingaben }. */
function uaGruppen(U) {
  const g = [];
  for (const a of (U.aufgaben || [])) {
    const name = a.gruppe || a.k;
    if (g.length && g[g.length - 1].name === name && a.gruppe) g[g.length - 1].karten.push(a); else g.push({ name, karten: [a] });
  }
  return g;
}
/* Der Avatar der Lernenden schaut ab und zu vorbei, wenn die App einen Avatar hat (Klassen-Manifest "avatar"; auch ungestaltet, dann die Standardfigur). Er hüpft und winkt kurz (CSS, bei reduzierter Bewegung nur ein-/ausgeblendet). */
function avatarAuftritt(chance = .35) {
  if (!AV() || Math.random() > chance) return;
  let b = qs('#ich-av');
  if (!b) { b = document.createElement('div'); b.id = 'ich-av'; b.setAttribute('aria-hidden', 'true'); b.innerHTML = '<canvas class="px" width="32" height="32"></canvas>'; document.body.appendChild(b); }
  avatarMalen(qs('canvas', b));
  b.classList.remove('zeigen'); void b.offsetWidth; b.classList.add('zeigen');
  clearTimeout(avatarAuftritt.t); avatarAuftritt.t = setTimeout(() => b.classList.remove('zeigen'), 3200);
}
function ansichtUnterricht(el, mod, seite) {
  const U = mod.unterricht, s = ms(mod.id); s.ua = s.ua || {};
  const st = k => s.ua[k] || (s.ua[k] = { h: 0, l: false, ok: false });
  const G = uaGruppen(U), n = G.length;
  let p = Math.min(Math.max(seite ?? s.uaSeite ?? 0, 0), Math.max(n - 1, 0));
  s.uaSeite = p; s.uaBis = Math.max(s.uaBis || 0, p); speichern();
  const reiter = n > 1 ? `<nav class="ua-schritte" aria-label="Abschnitte der Stunde">${G.map((g, i) => {
    const fertig = g.karten.every(a => st(a.k).ok);
    return `<button type="button" class="ua-schritt${i === p ? ' jetzt' : ''}${fertig ? ' fertig' : ''}" data-seite="${i}" ${i > s.uaBis ? 'disabled' : ''}>${esc(g.name)}${fertig ? ' ✓' : ''}</button>`;
  }).join('')}</nav>` : '';
  // Legende nur auf der ersten Seite; Anweisungen für alle Karten einer Gruppe einmal oben
  const legende = p === 0 ? `<p class="ua-legende small">${icon('pflicht')} Pflicht ${icon('stern')} Zusatz ${icon('hilfe')} Hilfen einzeln ${icon('loesung')} Lösung jederzeit</p>` : '';
  const hinweis = (U.gruppen && G[p] && U.gruppen[G[p].name]) ? `<p class="ua-hinweis">${U.gruppen[G[p].name]}</p>` : '';
  el.innerHTML = `<div class="glas ua-kopfkarte"><h2>${U.titel || 'Aufgaben aus dem Unterricht'}</h2>${U.text ? `<p>${U.text}</p>` : ''}${legende}${reiter}${hinweis}</div>`;
  qsa('[data-seite]', el).forEach(b => (b.onclick = () => { ansichtUnterricht(el, mod, +b.dataset.seite); el.scrollIntoView({ block: 'start' }); }));
  const fertigCheck = () => { if (G[p] && G[p].karten.every(a => st(a.k).ok)) { const r = qs(`[data-seite="${p}"]`, el); if (r && !r.classList.contains('fertig')) { r.classList.add('fertig'); r.textContent += ' ✓'; } avatarAuftritt(.6); } };
  for (const a of (G[p] ? G[p].karten : [])) {
    const z = st(a.k), c = document.createElement('section');
    const zusatz = a.pflicht === false;
    c.className = 'card ua' + (z.ok ? ' ua-ok' : '') + (zusatz ? ' ua-zusatz' : ''); c.id = 'ua-' + a.k;
    const marken = (zusatz ? icon('stern') : icon('pflicht')) + (a.partner ? icon('partner') : '') + (a.rechner ? icon('rechner') : '');
    const grafik = a.grafik ? `<figure class="ua-grafik">${typeof a.grafik === 'string' ? a.grafik : plot(a.grafik)}</figure>` : '';
    c.innerHTML = `<h2 class="ua-kopf"><span class="ua-k">${a.k}</span>${a.symbol ? `<span class="ua-symbol">${symbol(a.symbol)}</span>` : ''}<span class="ua-titel">${a.titel || ''}</span><span class="ua-marken">${marken}</span></h2>
      ${grafik}<div class="ua-text">${a.text || ''}</div>${a.aufgabe ? '<div class="pm-aufgabe"></div>' : `<div class="hilfen"></div>
      ${knoepfe(`${(a.hilfen || []).length ? '<button class="btn" data-ua="hilfe"></button>' : ''}<button class="btn ghost" data-ua="loesung"></button>`, '<button class="btn primary" data-ua="ok"></button>')}<div class="ua-loesung"></div>`}`;
    el.appendChild(c);
    if (a.aufgabe) {
      /* Hilfen und Lösung stehen an der Karte. Nur ein Generator darf eigene, zahlenabhängige
         Hilfen und einen eigenen Rechenweg liefern; sonst gelten die der Karte. Feste Aufgaben behalten ihre Zahlen;
         ein Generator bekommt einen festen Startwert je Karte, damit nach dem Neuladen dieselbe Aufgabe kommt. */
      const gen = typeof a.aufgabe === 'function'
        ? R => { const t = a.aufgabe(R); if (t) { if (!(t.hilfen || []).length) t.hilfen = (a.hilfen || []).slice(); if (!t.loesungsweg) t.loesungsweg = a.loesung; } return t; }
        : () => Object.assign({}, a.aufgabe, { hilfen: ((a.hilfen || []).length ? a.hilfen : (a.aufgabe.hilfen || [])).slice(), loesungsweg: a.loesung || a.aufgabe.loesungsweg });
      const t = erzeuge(gen, makeRng(hashStr(mod.id + '|' + a.k)));
      const box = qs('.pm-aufgabe', c);
      const erledigt = () => { if (!z.ok) { z.ok = true; speichern(); reagiere('freut'); sagZufall('richtig', 'freut', .3); fertigCheck(); } c.classList.add('ua-ok'); const w = qs('[data-act="weiter"]', box); if (w) w.hidden = true; };
      montiere(box, t, 'uebung', erledigt, { werte: z.e, beiEingabe: v => { z.e = v; speichern(); }, beiErledigt: erledigt,
        hilfen: z.h, beiHilfe: h => { z.h = h; speichern(); }, beiLoesung: () => { z.l = true; speichern(); } });
      if (z.ok) box.insertAdjacentHTML('afterbegin', '<p class="small">Schon erledigt.</p>');
      continue;
    }
    const hl = qs('.hilfen', c), hb = qs('[data-ua="hilfe"]', c), lb = qs('[data-ua="loesung"]', c), ob = qs('[data-ua="ok"]', c), lz = qs('.ua-loesung', c);
    const H = a.hilfen || [];
    const zeigeHilfen = () => {
      hl.innerHTML = H.slice(0, z.h).map((h, i) => kasten('hilfe', 'denkt', `<b>Hilfe ${i + 1} von ${H.length}</b> ${h}`)).join('');
      if (hb) { const rest = H.length - z.h; hb.innerHTML = rest ? hilfeKnopf(z.h + 1, H.length) : `${icon('hilfe', '')} Alle Hilfen geholt`; hb.disabled = !rest; }
    };
    const zeigeLoesung = () => { lz.innerHTML = z.l ? kasten('info loesung', 'zeigt', `<b>Lösung</b><div class="weg">${a.loesung || ''}</div>`) : ''; lb.innerHTML = loesungKnopfText(); lb.hidden = z.l || !a.loesung; };
    const zeigeOk = () => { ob.innerHTML = z.ok ? `${icon('haken', '')} Erledigt` : 'Als erledigt markieren'; c.classList.toggle('ua-ok', z.ok); };
    zeigeHilfen(); zeigeLoesung(); zeigeOk();
    if (hb) hb.onclick = () => { if (z.h < H.length) { z.h++; speichern(); zeigeHilfen(); reagiere('denkt', 2200); if (z.h === 1) spruch('Schritt für Schritt – du schaffst das.', 'denkt', 3500); } };
    let gefragt = false;
    lb.onclick = () => {
      if (!gefragt && !z.ok && z.h < H.length) { gefragt = true; lb.innerHTML = `${icon('loesung', '')} Selbst probiert? Nochmal tippen`; return; }
      z.l = true; speichern(); zeigeLoesung();
    };
    ob.onclick = () => { z.ok = !z.ok; speichern(); zeigeOk(); if (z.ok) { reagiere('freut'); sagZufall('richtig', 'freut', .3); fertigCheck(); } };
  }
  const zurueck = (p > 0 ? `<button class="btn" data-geh="${p - 1}">← ${esc(G[p - 1].name)}</button>` : '') + (p < n - 1 ? '' : `<a class="btn" href="#/modul/${mod.id}/erklaerung">Erklärung</a>`);
  const vor = p < n - 1 ? `<button class="btn primary" data-geh="${p + 1}">Weiter: ${esc(G[p + 1].name)} →</button>` : `<a class="btn primary" href="#/modul/${mod.id}/ueben">Zu Hause weiterüben →</a>`;
  el.insertAdjacentHTML('beforeend', leiste(zurueck, vor));
  qsa('[data-geh]', el).forEach(b => (b.onclick = () => { ansichtUnterricht(el, mod, +b.dataset.geh); el.scrollIntoView({ block: 'start' }); avatarAuftritt(.25); }));
}

function ansichtExperiment(el, mod) {
  for (const ex of (mod.experimente || [])) {
    const c = document.createElement('section'); c.className = 'card';
    c.innerHTML = `<h2>${ex.titel}</h2>${ex.text ? `<p>${ex.text}</p>` : ''}<div class="ex"></div>`;
    el.appendChild(c);
    try { ex.aufbau(qs('.ex', c), api); } catch (e) { console.error(e); qs('.ex', c).innerHTML = '<p class="warn">Dieses Experiment konnte nicht starten.</p>'; }
  }
  if (!(mod.experimente || []).length) el.insertAdjacentHTML('beforeend', '<div class="card"><p>Zu diesem Thema gibt es kein Experiment.</p></div>');
  el.insertAdjacentHTML('beforeend', leiste(`<a class="btn" href="#/modul/${mod.id}/erklaerung">← Zur Erklärung</a>`, `<a class="btn primary" href="#/modul/${mod.id}/ueben">Weiter zum Üben →</a>`));
}

/* Übungsrunde: 6 Aufgaben je Runde (regeln.rundeMin), Booster nur,
   wenn mindestens 5 geschafft sind (regeln.rundeNoetig). Geschafft = richtig ohne „Lösung zeigen“; keine Ersatzaufgabe. */
function ansichtUeben(el, mod) {
  const min = (mod.uebung && mod.uebung.rundeMin) || S.cfg.regeln.rundeMin;
  const noetig = Math.min(min, (mod.uebung && mod.uebung.rundeNoetig) || S.cfg.regeln.rundeNoetig);
  const gens = mod.uebung.generatoren, R = makeRng(), s0 = mod.gemischt ? null : ms(mod.id);
  // Vorlagen nach Art und Vorrunde wählen, ein Kontext je Runde (ohne Zurücklegen), Gedächtnis gegen Wiederholung
  const wahl = rundeWaehlen(gens, min, s0 && s0.letzte, R), K = kontextZiehen(mod, R);
  if (s0) { s0.letzte = wahl; speichern(); }
  let k = 0;
  const runde = { fertig: 0, geschafft: 0, wertung: [] };
  let beruehrt = false;   // erst ab der ersten Eingabe gibt es etwas zu verlieren
  LAUF = { aktiv: () => el.isConnected && runde.fertig < min && (beruehrt || runde.fertig > 0) };
  el.innerHTML = `<div class="card"><div class="runde-kopf"><div class="dots"></div><span class="rinfo"></span><span class="rstand"></span></div><div class="pm-aufgabe"></div></div>`;
  const punkte = () => {
    qs('.dots', el).innerHTML = Array.from({ length: min }, (_, i) => `<span class="dot ${i < runde.fertig ? (runde.wertung[i] ? 'voll' : 'verpasst') : ''}" title="${i < runde.fertig ? (runde.wertung[i] ? 'geschafft' : 'nicht geschafft') : 'offen'}"></span>`).join('');
    qs('.rinfo', el).textContent = runde.fertig < min ? `Aufgabe ${runde.fertig + 1} von ${min}` : 'Runde fertig';
    qs('.rstand', el).textContent = `${Math.min(runde.geschafft, noetig)} von ${noetig} nötigen geschafft`;
  };
  const naechste = () => {
    const gi = wahl[k++ % wahl.length];
    const t = erzeuge(gens[gi], R, K, s0 ? { liste: s0.gd || [], gi } : null);
    if (K) { t.kontextKopf = K; t.kontextOffen = runde.fertig === 0; }
    merke(mod, t);
    montiere(qs('.pm-aufgabe', el), t, 'uebung', res => {
      runde.wertung.push(!!res.geschafft); runde.fertig++; if (res.geschafft) runde.geschafft++; punkte();
      if (runde.fertig >= min) ende(); else naechste();
    }, { runde: true });
    punkte(); buehneKlappen(el, true);
  };
  el.addEventListener('input', () => { beruehrt = true; });
  el.addEventListener('click', e => { if (e.target.closest('.pm-aufgabe button, .pm-aufgabe .opt, .pm-aufgabe .ord-z')) beruehrt = true; });
  const ende = () => {
    const s = ms(mod.id); s.rounds++; speichern(); buehneKlappen(el, null);
    const ok = runde.geschafft >= noetig;
    qs('.pm-aufgabe', el).innerHTML = `<div class="rundenende ${ok ? 'mit-fund' : 'ohne-fund'}"><h2>${ok ? 'Runde geschafft!' : 'Runde vorbei'}</h2>
      <p><b>${runde.geschafft} von ${min}</b> Aufgaben geschafft (ohne „Lösung zeigen“). ${ok ? 'Dafür gibt es einen Booster fürs Sammelbuch.' : `Für einen Booster brauchst du ${noetig} – diesmal ${runde.geschafft} von ${noetig} nötigen geschafft. Neue Runde, neues Glück!`}</p>
      ${knoepfe(`<a class="btn ghost" href="#/buch">Sammelbuch</a><a class="btn" href="${ziel(mod, 'test')}">Zum Selbsttest</a>`, `<button class="btn primary" data-act="nochmal">${ok ? 'Noch eine Runde' : 'Neue Runde'}</button>`)}</div>`;
    qs('[data-act="nochmal"]', el).onclick = () => ansichtUeben(el, mod);
    if (ok) zeigeFund(ziehen(), `Runde in „${mod.titel.replace(/<[^>]+>/g, '')}“ abgeschlossen.`);
    else sagZufall('testNoch', 'denkt');
  };
  naechste();
}

function ansichtTest(el, mod) {
  const T = mod.selbsttest || {}, gens = T.generatoren || (mod.uebung || {}).generatoren || [];
  // Ohne Zurücklegen: keine Vorlage doppelt, der Test wird kürzer, wenn der Pool kleiner ist.
  // Gemischte Tests (Ausfall-Training) ziehen aus einem Misch-Generator und behalten ihre Länge.
  const n = mod.gemischt ? (T.anzahl || 10) : Math.max(1, Math.min(T.anzahl || 10, gens.length)), schwelle = T.schwelle ?? S.cfg.regeln.schwelle, s = ms(mod.id);
  el.innerHTML = `<div class="card"><h2>Selbsttest</h2><p>${n} Aufgaben, ohne Hilfen. Das Ergebnis siehst du erst am Ende. ${mod.gemischt ? 'Die Aufgaben kommen gemischt aus allen Themen oben.' : `Ab <b>${prozent(schwelle)}</b> gilt das Thema als <b>erschlossen</b>.`}</p>
    ${s.bestTest ? `<p>Dein bestes Ergebnis bisher: <b>${prozent(s.bestTest)}</b></p>` : ''}
    ${knoepfe('', '<button class="btn primary" data-act="start">Test starten</button>')}</div>`;
  qs('[data-act="start"]', el).onclick = () => {
    const R = makeRng(), K = kontextZiehen(mod, R), s0 = mod.gemischt ? null : s;
    let reihe = [];
    if (mod.gemischt) { while (reihe.length < n) reihe = reihe.concat(R.shuffle(gens.map((_, i) => i))); reihe = reihe.slice(0, n); }
    else {
      // ohne Zurücklegen, höchstens eine W-Aufgabe, und die steht am Ende
      // abhängige Vorlagen: je `wert` nur eine, Lernrichtung wie in der Übungsrunde
      const idx = R.shuffle(gens.map((_, i) => i)), w = idx.filter(i => gens[i].art === 'W'), werte = new Set();
      const rest = idx.filter(i => gens[i].art !== 'W' && !(gens[i].wert && (werte.has(gens[i].wert) || !werte.add(gens[i].wert))));
      reihe = lernrichtung(gens, rest.slice(0, n - (w.length ? 1 : 0))).concat(w.slice(0, 1));
    }
    const aufgaben = reihe.map((gi, i) => { const t = erzeuge(gens[gi], R, K, s0 ? { liste: s0.gd || [], gi } : null); if (K) { t.kontextKopf = K; t.kontextOffen = i === 0; } return t; }), erg = [];
    const nn = aufgaben.length;
    let fertig = false; LAUF = { test: true, aktiv: () => el.isConnected && !fertig };
    el.innerHTML = '<div class="card test-modus"><div class="runde-kopf"><span class="rinfo"></span></div><div class="pm-aufgabe"></div></div>';
    const zeige = i => {
      qs('.rinfo', el).textContent = `Aufgabe ${i + 1} von ${nn}`; buehneKlappen(el, true); merke(mod, aufgaben[i]);
      montiere(qs('.pm-aufgabe', el), aufgaben[i], 'test', r => { erg.push(r); if (i + 1 < nn) zeige(i + 1); else auswerten(); });
    };
    const auswerten = () => {
      fertig = true;
      // W-Aufgaben (Selbsteinschätzung am Raster) zählen nicht in die Quote für „erschlossen“
      const gew = erg.filter(r => r.t.typ !== 'schreiben'), ws = erg.filter(r => r.t.typ === 'schreiben');
      const richtig = gew.filter(r => r.ok).length, q = gew.length ? richtig / gew.length : 0, warVorher = s.unlocked;
      const wZeile = ws.map(r => ` Ganze Lösung: ${r.w ? `${r.w.p} von ${r.w.ges} Punkten` : 'ohne Antwort'} (deine Selbsteinschätzung, zählt nicht mit).`).join('');
      s.bestTest = Math.max(s.bestTest, q); if (q >= schwelle) s.unlocked = true; speichern();
      const bestanden = q >= schwelle; buehneKlappen(el, null);
      el.innerHTML = `<div class="card ergebnis"><p class="kicker small">Selbsttest</p><p class="prozent">${prozent(q)}</p><p>${richtig} von ${gew.length} richtig.${wZeile} ${mod.gemischt ? (bestanden ? '<b>Stark – das sitzt!</b>' : 'Schau dir die falschen Aufgaben unten an und übe weiter.') + ' Erschließen kannst du ein Thema mit seinem eigenen Selbsttest.' : bestanden ? (warVorher ? 'Bestanden – das Thema bleibt erschlossen.' : '<b>Bestanden – Thema erschlossen!</b>') : `Ab ${prozent(schwelle)} ist das Thema erschlossen.`}</p>
        ${knoepfe(`<a class="btn ghost" href="#/">Übersicht</a><button class="btn" data-act="neu">Test wiederholen</button>`, `<a class="btn primary" href="${ziel(mod, 'ueben')}">Weiter üben</a>`)}</div>
        <div class="card"><h3>Deine Antworten</h3><ul class="erg-liste">${erg.map((r, i) => `<li class="${r.ok ? 'r' : 'f'}"><details><summary>${r.ok ? '✓' : '✗'} Aufgabe ${i + 1}</summary>
          <div class="frage">${r.t.frage}</div>${r.t.grafik ? `<div class="grafik">${plot(r.t.grafik)}</div>` : ''}<p><b>Deine Antwort:</b> ${antwortText(r.t, r.ans)}</p><p><b>Lösung:</b> ${loesungText(r.t)}</p>${r.t.loesungsweg ? `<div class="weg">${r.t.loesungsweg}</div>` : ''}</details></li>`).join('')}</ul></div>`;
      qs('[data-act="neu"]', el).onclick = () => ansichtTest(el, mod);
      sagZufall(bestanden ? 'testGut' : 'testNoch', bestanden ? 'freut' : 'denkt');
    };
    zeige(0);
  };
}

/* Ausfall-Training: im Menü ausgeblendet, Aufruf über den Link
   #ausfall?bis=JJJJ-MM-TT[&module=<id>,<id>]. Mischt Übungs- und Selbsttest-Aufgaben (nicht „Im Unterricht“) aller Module,
   deren Stunde laut Manifest-Feld `stunden` bis einschließlich `bis` lag; neuere Stunden kommen häufiger dran
   (Gewicht 1 für die älteste bis 3 für die neueste). Mit `module` nur diese Module; ohne Stundendatum zählen sie dann mit. */
function ausfallAuswahl(frage) {
  let p; try { p = new URLSearchParams(frage); } catch (e) { p = { get: () => null, getAll: () => [] }; }
  const bis = /^\d{4}-\d{2}-\d{2}$/.test(p.get('bis') || '') ? p.get('bis') : null;
  const nur = p.getAll('module').join(',').split(',').map(x => x.trim()).filter(Boolean);
  const tage = S.cfg.stunden || {};
  const pool = mod => [...new Set([...((mod.uebung || {}).generatoren || []), ...((mod.selbsttest || {}).generatoren || [])])];
  const mods = !bis ? [] : S.modules.filter(x => pool(x).length && (nur.length ? nur.includes(x.id) && !(tage[x.id] > bis) : tage[x.id] && tage[x.id] <= bis));
  const daten = [...new Set(mods.map(x => tage[x.id]).filter(Boolean))].sort();
  const gewicht = mod => (daten.length > 1 && tage[mod.id] ? 1 + 2 * daten.indexOf(tage[mod.id]) / (daten.length - 1) : 1);
  return { bis, nur, tage, mods: mods.map(x => ({ mod: x, gens: pool(x), w: gewicht(x) })) };
}
// Generator für die gemischten Aufgaben: Modul nach Gewicht ziehen, dann eine seiner Aufgaben; das Thema steht über der Frage.
function ausfallMischer(A) {
  const summe = A.mods.reduce((s, x) => s + x.w, 0);
  return R => {
    let z = R.next() * summe, x = A.mods[A.mods.length - 1];
    for (const y of A.mods) { if ((z -= y.w) < 0) { x = y; break; } }
    const g = R.pick(x.gens), K = g._kontexte && g._kontexte.length ? kontextBauen(R.pick(g._kontexte), R) : undefined;
    const t = g(R, K);
    if (t && K) { t.kontextKopf = K; t.kontextOffen = true; }
    if (t) { t.frage = `<p class="small ausfall-thema">Thema: ${x.mod.titel}</p>` + t.frage; t.ausfallModul = x.mod.id; }
    return t;
  };
}
function ansichtAusfall(el, tab, frage) {
  const A = ausfallAuswahl(frage), datum = d => d.split('-').reverse().join('.');
  if (!A.mods.length) {
    el.innerHTML = buehne({ titel: 'Ausfall-Training' }) + `<div class="card ausfall">
      <p>${A.bis ? `Für die Zeit bis zum <b>${datum(A.bis)}</b> gibt es in dieser App noch keine passenden Übungen.` : 'Dieser Link ist unvollständig – es fehlt das Datum.'} Kein Problem: Schau in der Übersicht, welche Themen es gibt, und übe dort, was ihr schon im Unterricht hattet. Fragen klären wir in der nächsten Stunde.</p>
      <p><a class="btn primary" href="#/">Zur Übersicht</a></p></div>`;
    sag('Hier gibt es gerade nichts Gemischtes – schau in die Übersicht!', 'denkt', 4500);
    return;
  }
  const mix = ausfallMischer(A);
  if (tab !== 'test') tab = 'ueben';
  const mod = { id: '_ausfall', titel: 'Ausfall-Training', gemischt: true, pfad: k => `#/ausfall/${k}?${frage}`,
    uebung: { generatoren: [mix] }, selbsttest: { generatoren: [mix], anzahl: 10 } };
  el.innerHTML = buehne({ titel: 'Ausfall-Training', unter: `Heute fällt der Unterricht aus. Hier übst du gemischt, was ihr bis zum ${datum(A.bis)} im Unterricht hattet – neuere Themen kommen häufiger dran.`,
    extra: `<p class="buehne-tipp">Themen: ${A.mods.map(x => `<a href="#/modul/${x.mod.id}">${x.mod.titel}</a>${A.tage[x.mod.id] ? ` (${datum(A.tage[x.mod.id])})` : ''}`).join(' · ')}</p>
    <nav class="tabs"><a href="${mod.pfad('ueben')}" class="${tab === 'ueben' ? 'aktiv' : ''}">Üben</a><a href="${mod.pfad('test')}" class="${tab === 'test' ? 'aktiv' : ''}">Selbsttest</a></nav>` }) + '<div id="pm-tab"></div>';
  const box = qs('#pm-tab', el);
  if (tab === 'test') ansichtTest(box, mod); else ansichtUeben(box, mod);
}

/* Sammelbuch-Karten neigen sich unter Maus und Finger:
   Die Karte unter dem Zeiger kippt in 3D zur Zeigerposition (höchstens NEIG_MAX Grad je Achse), ein Glanz wandert mit,
   beim Verlassen federt sie zurück (CSS-Übergang). Mit dem Finger folgt beim Wischen jeweils die Karte unter dem Finger;
   senkrechtes Scrollen bleibt (touch-action: pan-y). Offene Plätze bleiben ruhig. Aus mit dem Schalter „Animationen“
   oder „Bewegung reduzieren“ am Gerät (STILL). Die Karte wird beim Neigen leicht verkleinert, damit nichts aus dem Feld ragt. */
const NEIG_MAX = 8;
function kartenNeigen(grid) {
  if (!grid || !window.PointerEvent) return;
  let aktiv = null, start = null;
  const ruhe = () => { if (!aktiv) return; aktiv.classList.remove('kippt'); aktiv.style.removeProperty('--rx'); aktiv.style.removeProperty('--ry'); aktiv = null; };
  const bewegen = ev => {
    try {
      if (STILL()) { ruhe(); return; }
      const ziel = document.elementFromPoint(ev.clientX, ev.clientY), slot = ziel && ziel.closest ? ziel.closest('.slot[data-id]') : null;
      if (!slot || !grid.contains(slot)) { ruhe(); return; }
      if (slot !== aktiv) { ruhe(); aktiv = slot; slot.classList.add('kippt'); }
      if (start && start[2] && ev.pointerType !== 'mouse' && Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) > 10) start[2].dataset.gewischt = '1';
      const r = slot.getBoundingClientRect(), x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
      slot.style.setProperty('--ry', ((x - .5) * 2 * NEIG_MAX).toFixed(2) + 'deg');
      slot.style.setProperty('--rx', ((.5 - y) * 2 * NEIG_MAX).toFixed(2) + 'deg');
      slot.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); slot.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
    } catch (e) { ruhe(); }
  };
  grid.addEventListener('pointerdown', ev => { start = [ev.clientX, ev.clientY, ev.target && ev.target.closest ? ev.target.closest('.slot[data-id]') : null]; qsa('.slot[data-gewischt]', grid).forEach(b => delete b.dataset.gewischt); if (ev.pointerType !== 'mouse') bewegen(ev); });
  grid.addEventListener('pointermove', bewegen);
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => grid.addEventListener(t, ev => { if (t !== 'pointerleave' || ev.pointerType === 'mouse') ruhe(); if (t !== 'pointerleave') start = null; }));
}

function ansichtBuch(el) {
  const gefunden = S.items.filter(i => (S.st.collection[i.id] || {}).n > 0).length;
  const shinies = S.items.filter(i => (S.st.collection[i.id] || {}).shiny > 0).length;
  const letzte = S.st.log.slice(-8).reverse().map(l => ({ l, it: S.items.find(i => i.id === l.item) })).filter(x => x.it);
  el.innerHTML = buehne({ titel: 'Sammelbuch', unter: `<b>${gefunden}</b> von ${S.items.length} gefunden${shinies ? ` · ${shinies} Shiny ✨` : ''} · nach jeder Übungsrunde kommt ein Fund dazu`,
    extra: `${S.items.some(i => i.vorlaeufig) ? '<div class="vorl-hinweis">Vorläufig · Platzhaltergrafiken</div>' : ''}${S.cfg.sammelbuchHinweis ? `<p class="buehne-tipp">${S.cfg.sammelbuchHinweis}</p>` : ''}` })
    + (letzte.length ? `<section class="glas zuletzt"><h2>Zuletzt gezogen</h2><ul class="funde-karten">${letzte.map(x => `<li>${karteVorne(x.it, x.l.shiny)}</li>`).join('')}</ul></section>` : '') + `
    <div class="buch-grid">${S.items.map(it => {
      const c = S.st.collection[it.id];
      if (!c || !c.n) return `<div class="slot leer" aria-label="noch nicht gezogen">${karteRueck('', '<span class="k-frage">?</span>')}</div>`;
      return `<button class="slot${c.shiny ? ' hat-shiny' : ''}" data-id="${it.id}" aria-label="${esc(it.name)}, ${RAR[it.seltenheit]}, ×${c.n}">${karteVorne(it, false)}<span class="cnt">×${c.n}</span>${c.shiny ? '<span class="shinymark" title="Shiny im Buch">✨</span>' : ''}${it.vorlaeufig ? '<span class="vt">vorläufig</span>' : ''}</button>`;
    }).join('')}</div>`;
  kartenNeigen(qs('.buch-grid', el));
  qsa('.slot[data-id]', el).forEach(b => b.onclick = () => {
    if (b.dataset.gewischt) { delete b.dataset.gewischt; return; }   // Wischen über die Karten öffnet keine Karte
    const it = S.items.find(i => i.id === b.dataset.id), c = S.st.collection[it.id];
    modal(`<div class="reward"><div class="karten-gross${c.shiny ? ' zwei' : ''}">${karteVorne(it, false)}${c.shiny ? karteVorne(it, true) : ''}</div>
      ${c.shiny ? `<p class="small">Shiny-Variante ×${c.shiny}</p>` : ''}
      <h3>${esc(it.name)}</h3>${it.text ? `<p>${esc(it.text)}</p>` : ''}${it.link ? `<p class="mehr"><a href="${esc(it.link)}" target="_blank" rel="noopener noreferrer">Mehr bei Wikipedia ↗</a></p>` : ''}<p class="small">Gefunden: ×${c.n}</p>${it.vorlaeufig ? '<p><span class="badge vorl">vorläufig · Platzhalter</span></p>' : ''}
      <div class="knoepfe" style="justify-content:center"><button class="btn primary" data-zu>Schließen</button></div></div>`);
  });
}

function ansichtDaten(el) {
  const nM = S.modules.length, fertigM = S.modules.filter(x => status(x.id) === 'erschlossen').length;
  el.innerHTML = buehne({ titel: 'Einstellungen', unter: `${nM ? `<b>${fertigM}</b> von ${nM} ${nM === 1 ? 'Thema' : 'Themen'} geschafft · ` : ''}${S.memOnly ? '<b>Achtung:</b> Dein Browser speichert gerade nichts dauerhaft – sichere deinen Stand als Datei!' : 'automatisch auf diesem Gerät gespeichert'}` })
    + `<div class="glas seite-glas"><h2>Darstellung</h2><label class="pm-schalter"><input type="checkbox" data-act="figur"${FIGUR_AN() ? ' checked' : ''}> Kaimy anzeigen</label>
    <label class="pm-schalter"><input type="checkbox" data-act="anim"${ANIM_AN() ? ' checked' : ''}> Animationen: Booster nach der Übungsrunde, Kaimy bewegt sich, Übergänge</label>
    ${GERAET_STILL() ? '<p class="small pm-geraet-still" role="note">Animationen sind durch dein Gerät ausgeschaltet (Windows: Einstellungen → Barrierefreiheit → Visuelle Effekte → Animationseffekte). Anschauungsgrafiken laufen trotzdem.</p>' : ''}
    <label class="pm-schalter"><input type="checkbox" data-act="hell"${HELL() ? ' checked' : ''}> Heller Modus: Aufgaben und Erklärungen auf weißem Grund (mehr Kontrast)</label>
    <label class="pm-schalter"><input type="checkbox" data-act="grafikhell"${GRAFIK_HELL() ? ' checked' : ''}> Grafiken hell: Funktionsgraphen und Diagramme auf weißem Grund, auch im dunklen Modus (besser lesbar)</label>
    <label class="pm-schalter"><input type="checkbox" data-act="farbenblind"${FARBENBLIND() ? ' checked' : ''}> Farbenblind: Blau und Orange statt Grün und Rot</label></div>
    <div class="glas seite-glas"><h2>Sichern und übertragen</h2>
    <p>Wenn du das Gerät wechselst oder den Browserverlauf löschst, ist dein Stand dort weg. Sichere ihn deshalb ab und zu als Datei.</p>
    <div class="knoepfe"><button class="btn primary" data-act="export">Fortschritt als Datei sichern</button><label class="btn">Datei laden<input type="file" accept=".json,application/json" hidden></label><button class="btn ghost" data-act="text">Als Text kopieren / einfügen</button></div>
    <div class="pm-meldung"></div><div class="pm-text" hidden><textarea rows="5" style="width:100%;font-family:var(--mono);font-size:.8rem"></textarea><div class="knoepfe"><button class="btn" data-act="uebernehmen">Übernehmen</button></div></div>
    <p class="small">Die Datei enthält auch dein Lerntagebuch – gib sie nicht weiter.</p></div>
    <div class="glas seite-glas"><h2>Neu anfangen</h2><p class="small">Löscht den gesamten Fortschritt dieser App auf diesem Gerät, auch dein Lerntagebuch. Zum Bestätigen <code>LÖSCHEN</code> eintippen.</p><div class="knoepfe"><input type="text" class="pm-loesch" style="font:inherit;padding:.45rem .6rem;border:2px solid #cfc8b8;border-radius:10px"><button class="btn" data-act="reset">Alles löschen</button></div></div>
    <p class="small speicherort">Speicherplatz <code>${schluessel()}</code></p>`;
  const msg = (t, art = 'ok') => { qs('.pm-meldung', el).innerHTML = `<div class="${art}" style="border-radius:10px;padding:.6rem .9rem;margin:.6rem 0">${t}</div>`; };
  qs('[data-act="export"]', el).onclick = () => { exportDatei(); msg('Datei wird heruntergeladen. Bewahre sie gut auf (z. B. in OneDrive).'); };
  qs('input[type=file]', el).onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const fe = importText(rd.result); fe ? msg(fe, 'bad') : msg('Fortschritt übernommen!'); }; rd.readAsText(f); };
  qs('[data-act="text"]', el).onclick = () => { const b = qs('.pm-text', el); b.hidden = !b.hidden; qs('textarea', b).value = exportText(); };
  qs('[data-act="uebernehmen"]', el).onclick = () => { const fe = importText(qs('textarea', el).value); fe ? msg(fe, 'bad') : msg('Fortschritt übernommen!'); };
  qs('[data-act="figur"]', el).onchange = e => { S.st.settings.figur = e.target.checked; speichern(); figurSchalten(); if (e.target.checked) sag('Da bin ich wieder!', 'winkt', 2500); else qs('#figur .bubble').classList.remove('zeigen'); };
  qs('[data-act="anim"]', el).onchange = e => { S.st.settings.animation = e.target.checked; speichern(); figurSchalten(); };
  qs('[data-act="hell"]', el).onchange = e => { S.st.settings.hell = e.target.checked; speichern(); figurSchalten(); };
  qs('[data-act="grafikhell"]', el).onchange = e => { S.st.settings.grafikHell = e.target.checked; speichern(); figurSchalten(); };
  qs('[data-act="farbenblind"]', el).onchange = e => { S.st.settings.farbenblind = e.target.checked; speichern(); figurSchalten(); };
  qs('[data-act="reset"]', el).onclick = () => {
    if (qs('.pm-loesch', el).value.trim().toUpperCase() !== 'LÖSCHEN') { msg('Zum Löschen bitte LÖSCHEN eintippen.', 'warn'); return; }
    S.st = grundStand(); speichern(); figurSchalten(); qs('[data-act="figur"]', el).checked = true; qs('[data-act="anim"]', el).checked = true; msg('Alles zurückgesetzt.');
  };
}

/* Menüleiste unten am Handy: bis 600 px blendet CSS den Kopf-Nav aus
   und zeigt die Leiste. Feste Reihenfolge Start · Tagebuch · Sammelbuch · Methoden · Mehr; „Mehr“ = Avatar (wenn die App einen hat),
   Einstellungen und alle weiteren Seiten mit `nav`. Aktiv-Markierung über `data-nav` wie im Kopf (render). */
const LEISTE_SVG = {
  start: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  tagebuch: '<path d="M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M8 8h7M8 12h7"/>',
  buch: '<rect x="3" y="5" width="8" height="12" rx="1"/><rect x="13" y="7" width="8" height="12" rx="1"/>',
  koffer: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
  mehr: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'
};
const leisteIcon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${LEISTE_SVG[n]}</svg>`;
function leisteHtml() {
  const mitNav = S.seiten.filter(x => x.nav), hat = id => mitNav.some(x => x.id === id);
  const fest = ['tagebuch', 'koffer'];
  const ziel = (href, nav, text, icon) => `<a href="${href}" data-nav="${nav}">${icon ? leisteIcon(icon) : ''}<span>${esc(text)}</span></a>`;
  const mehr = (AV() ? [ziel('#/avatar', 'avatar', 'Avatar')] : []).concat([ziel('#/daten', 'daten', 'Einstellungen')],
    mitNav.filter(x => !fest.includes(x.id)).map(x => ziel(`#/seite/${x.id}`, `seite-${x.id}`, x.nav)));
  return `<nav class="nav leiste" aria-label="Menü"><div class="leiste-mehr" id="pm-mehr" hidden>${mehr.join('')}</div><div class="leiste-in">`
    + ziel('#/', 'start', 'Start', 'start') + (hat('tagebuch') ? ziel('#/seite/tagebuch', 'seite-tagebuch', 'Tagebuch', 'tagebuch') : '')
    + ziel('#/buch', 'buch', 'Sammelbuch', 'buch') + (hat('koffer') ? ziel('#/seite/koffer', 'seite-koffer', 'Methoden', 'koffer') : '')
    + `<button type="button" class="leiste-mehr-knopf" aria-expanded="false" aria-controls="pm-mehr">${leisteIcon('mehr')}<span>Mehr</span></button></div></nav>`;
}
function menueZu() { const m = qs('#pm-mehr'); if (!m || m.hidden) return; m.hidden = true; qs('.leiste-mehr-knopf').setAttribute('aria-expanded', 'false'); }
function menueSchalten() {
  const k = qs('.leiste-mehr-knopf'), m = qs('#pm-mehr'); if (!k || !m) return;
  k.onclick = e => { e.stopPropagation(); m.hidden = !m.hidden; k.setAttribute('aria-expanded', String(!m.hidden)); qs('#figur .bubble').classList.remove('zeigen'); };
  document.addEventListener('click', e => { if (!m.hidden && !e.target.closest('#pm-mehr')) menueZu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') menueZu(); });
}

/* ---------- Start ---------- */
function start(cfg) {
  S.cfg = Object.assign({ schema: 1 }, cfg);
  S.cfg.regeln = Object.assign({ rundeMin: 6, rundeNoetig: 5, schwelle: 0.8, seltenheit: { gewoehnlich: 0.6, selten: 0.3, sehrselten: 0.1 }, shiny: 1 / 100 }, cfg.regeln || {});
  document.title = `${S.cfg.titel} – ${S.cfg.kurz || ''}`;
  laden(); datumssperre();
  document.body.insertAdjacentHTML('afterbegin', `<header class="kopf"><div class="kopf-in"><a class="marke" href="#/">${ASSETS().figur_idle ? `<img class="px" src="${ASSETS().figur_idle}" alt="">` : ''}<span>kAImling</span> · ${esc(S.cfg.kurz || '')}</a>
    <nav class="nav" id="pm-nav"><a href="#/" data-nav="start">Übersicht</a>${AV() ? '<a href="#/avatar" data-nav="avatar">Avatar</a>' : ''}${S.seiten.filter(x => x.nav).map(x => `<a href="#/seite/${x.id}" data-nav="seite-${x.id}">${esc(x.nav)}</a>`).join('')}<a href="#/buch" data-nav="buch">Sammelbuch</a><a href="#/daten" data-nav="daten">Einstellungen</a></nav></div></header>
    <div id="pm-banner" class="banner" hidden></div><main id="pm-main"></main>${leisteHtml()}
    <footer class="fuss"><p>${esc(S.cfg.titel)}${S.cfg.kurz ? ' · ' + esc(S.cfg.kurz) : ''} · App ${esc(S.cfg.appVersion || '–')} · Kern ${KERN_VERSION}</p>${S.seiten.some(x => x.fuss) ? `<p>${S.seiten.filter(x => x.fuss).map(x => `<a href="#/seite/${x.id}">${esc(x.fuss)}</a>`).join(' · ')}</p>` : ''}</footer>
    <div id="figur"><div class="bubble" role="status" aria-live="polite"></div><div class="avatar" title="Kaimy">${avatar('idle')}</div></div><div id="modal" hidden></div>`);
  figurSchalten(); menueSchalten();
  qs('#figur .avatar').onclick = () => { const b = qs('#figur .bubble'); if (b.classList.contains('zeigen')) b.classList.remove('zeigen'); else sagZufall('zurueck', 'winkt'); };
  banner();
  hintergrund(); let hgT = null; window.addEventListener('resize', () => { clearTimeout(hgT); hgT = setTimeout(hintergrund, 200); });
  window.addEventListener('hashchange', vonAdresse);
  window.addEventListener('popstate', vonAdresse);
  window.addEventListener('beforeunload', e => { if (laufAktiv()) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.closest('[data-popup]') || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); geh(a.getAttribute('href'));
  });
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-popup]'); if (!a) return;
    const sz = seite(a.dataset.popup); if (!sz) return;
    e.preventDefault();
    modal(`<div class="seite-pop">${sz.inhalt(api)}</div><div class="knoepfe" style="justify-content:center"><button class="btn primary" data-zu>Zurück zur Aufgabe</button></div>`, 'breit');
  });
  document.addEventListener('click', e => {
    const k = e.target.closest('.kopier-knopf'); if (!k) return;
    const pre = k.parentElement.querySelector('pre'); if (!pre) return;
    textKopieren(pre.innerText.replace(/\n$/, ''), ok => { k.textContent = ok ? 'Kopiert ✓' : 'Bitte markieren'; clearTimeout(k._t); k._t = setTimeout(() => { k.textContent = 'Code kopieren'; }, 2000); });
  });
  // Grafik im Materialkasten antippen = groß ansehen
  document.addEventListener('click', e => {
    const g = e.target.closest('details.material .kontext-text svg, details.material .kontext-text img'); if (!g) return;
    modal(`<div class="material-gross">${g.outerHTML}</div><div class="knoepfe" style="justify-content:center"><button class="btn primary" data-zu>Zurück zur Aufgabe</button></div>`, 'breit');
  });
  document.addEventListener('click', e => {
    const f = e.target.closest('.fb[data-begriff]');
    if (f) { e.preventDefault(); erklaereBegriff(f.dataset.begriff); return; }
    if (e.target.closest('#figur .bubble')) qs('#figur .bubble').classList.remove('zeigen');
  });
  aufbereitenBeobachten();
  window.addEventListener('error', e => { const b = qs('#pm-banner'); if (b) { b.hidden = false; b.textContent = 'Technischer Fehler: ' + e.message + ' – bitte der Lehrkraft Bescheid geben.'; } });
  render();
  if (S.modules.length) setTimeout(() => sagZufall(S.besucht ? 'zurueck' : 'hallo', 'winkt'), 400);
  setTimeout(() => avatarAuftritt(.3), 2600);
  // Zeit in der App zählen (nur sichtbarer Tab, Schritte höchstens 10 s; Sicherung alle 30 s)
  let zl = Date.now(), zs = 0;
  setInterval(() => { const n = Date.now(); if (document.visibilityState === 'visible') { S.st.settings.sek = Math.round(((+S.st.settings.sek || 0) + Math.min(10, (n - zl) / 1000)) * 10) / 10; if (n - zs > 30000) { zs = n; speichern(); } } zl = n; }, 5000);
}

return { registerModule, registerSeite, registerCollection, registerBegriffe, start, poly, plot, fmt, m, nomen, dativPl, rng: makeRng, parseNum, zahlLesen, sag, version: KERN_VERSION, _intern: { S, montiere, prozentKontext, speichern, zeigeFund, tagesmodule, ausfallAuswahl, ausfallMischer, avatarMalen, avatarStand, pruefe, erzeuge, ziehen, kontextBauen, kontextZiehen, rundeWaehlen, aufgabeSchluessel, zusammenfuehren, importText, exportText } };
})();
