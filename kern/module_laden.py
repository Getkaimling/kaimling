#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""module_laden.py – lädt Moduldateien der Klassen-App (inhalte/module/<derivat>/*.js) mit dem echten Kern (kern/core.js) in node
und liefert die Karten aus `unterricht` als fertiges HTML (Grafik als SVG, Hilfen, Lösung, optional `fehler`).

Einzige Quelle für die Aufgaben der Lernenden in der LehrerApp: Die LehrerApp schreibt nichts ab,
sondern liest dieselbe Moduldatei wie die Klassen-App.

  module_laden(kern, derivat)            → {modul_id: {"id", "datei", "titel", "utitel", "text", "gruppen", "karten": [...]}} aller Module des Derivats
                                           (Karte: k, gruppe, symbol, titel, pflicht, partner, rechner, pruefbar, typ, plot, grafik, text, hilfen, loesung, fehler)
  karten_waehlen(modul, app, karten)     → Karten einer Phase (Feld `karten` der Phase, sonst aus dem Text in `app`)
Aufruf zum Ansehen: python3 kern/module_laden.py <repo> <derivat> [<modul-id>]
"""
import glob, json, os, re, subprocess, sys

LADER_JS = r"""
const vm = require('vm'), fs = require('fs');
const [core, ...dateien] = process.argv.slice(1);
const ctx = { console, Math, JSON, Date, Number, String, Array, Object, NaN, Infinity, isNaN, isFinite, parseFloat, parseInt,
  setTimeout: () => 0, clearTimeout: () => 0, navigator: {},
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] } };
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(core, 'utf8') + '\n;globalThis.PM = PM;', ctx, { filename: core });
const mods = [];
let datei = '';
ctx.PM.registerModule = m => { m.__datei = datei; mods.push(m); };
const fehler = [];
for (const d of dateien) { datei = d; try { vm.runInContext(fs.readFileSync(d, 'utf8'), ctx, { filename: d }); } catch (e) { fehler.push(d + ': ' + e.message); } }
const wert = v => (typeof v === 'function' ? (() => { try { return v(); } catch (e) { return ''; } })() : v);
const grafik = g => { g = wert(g); if (g == null || g === '') return ''; if (typeof g === 'object') { try { return ctx.PM.plot(g); } catch (e) { return ''; } } return String(g); };
/* Kurzbeschreibung eines Funktionsgraphen (Objekt für PM.plot) für Textleser */
const plotInfo = g => { g = wert(g); return g && typeof g === 'object' ? { plot: true, xmin: g.xmin, xmax: g.xmax, ymin: g.ymin, ymax: g.ymax, titel: g.titel || '',
  kurven: (g.kurven || []).length, punkte: (g.punkte || []).map(p => p.text || '').filter(Boolean), linien: (g.linien || []).length, baender: (g.baender || []).length } : null; };
const aus = {};
for (const m of mods) {
  const u = m.unterricht || null;
  aus[m.id] = { id: m.id, datei: m.__datei, titel: String(wert(m.titel) || ''), utitel: u ? String(wert(u.titel) || '') : '', text: u ? String(wert(u.text) || '') : '', gruppen: u ? (u.gruppen || {}) : {},
    karten: u ? (u.aufgaben || []).map(a => ({ k: String(a.k || ''), gruppe: String(a.gruppe || ''), symbol: String(a.symbol || ''), titel: String(wert(a.titel) || ''),
      pflicht: a.pflicht !== false, partner: !!a.partner, rechner: !!a.rechner, pruefbar: !!a.aufgabe,
      typ: a.aufgabe ? (typeof a.aufgabe === 'function' ? 'generator' : String(a.aufgabe.typ || '')) : '', plot: plotInfo(a.grafik),
      grafik: grafik(a.grafik), text: String(wert(a.text) || ''), hilfen: (a.hilfen || []).map(h => String(wert(h))),
      loesung: String(wert(a.loesung) || ''), fehler: [].concat(wert(a.fehler) || []).map(String) })) : [] };
}
process.stdout.write(JSON.stringify({ module: aus, fehler }));
"""


def module_laden(kern, derivat):
    dateien = sorted(glob.glob(os.path.join(kern, "inhalte", "module", derivat, "*.js")))
    if not dateien:
        return {}
    r = subprocess.run(["node", "-e", LADER_JS, os.path.join(kern, "kern", "core.js"), *dateien], capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f"FEHLER: Moduldateien ({derivat}) nicht ladbar: {r.stderr.strip()[-400:]}")
    d = json.loads(r.stdout)
    for f in d["fehler"]:
        print("WARNUNG: Moduldatei nicht ladbar: " + f, file=sys.stderr)
    return d["module"]


STRICH = "–—-"


def _reihe(von, bis, buchst):
    if von in buchst and bis in buchst and buchst.index(von) <= buchst.index(bis):
        return buchst[buchst.index(von):buchst.index(bis) + 1]
    return [von, bis]


def karten_waehlen(modul, app="", karten=None):
    """Karten einer Phase. `karten` (Phase) = Liste oder Text wie "B–D" bzw. "A, C"; sonst aus `app`:
    der Teil nach „Im Unterricht ›“, z. B. „Karte A“, „Karten D–E“, „Karte X (Exit-Ticket)“, „Einstieg“, „B–D“ (Gruppe).
    Leere Liste, wenn nichts passt (z. B. Phase in Erklärung oder Übung)."""
    alle = modul.get("karten") or []
    if not alle:
        return []
    buchst = [k["k"] for k in alle]
    if karten is None:
        m = re.search(r"Im Unterricht\s*›\s*(.+)$", app or "")
        if not m:
            return []
        rest = m.group(1).strip()
        gruppe = [k for k in alle if k["gruppe"] and k["gruppe"].lower() == rest.lower()]
        if gruppe:
            return gruppe
        km = re.match(r"(?:Karten?\s+)?([A-Z]\d*(?:\s*(?:[,/" + STRICH + r"]|und)\s*[A-Z]\d*)*)\b", rest)
        if km:
            karten = km.group(1)
        else:
            return [k for k in alle if k["gruppe"] and re.search(r"(?<!\w)" + re.escape(k["gruppe"]) + r"(?!\w)", rest, re.I)]
    if isinstance(karten, str):
        wahl = []
        for t in re.split(r"\s*(?:,|/|\bund\b)\s*", karten.strip()):
            r = re.match(r"^([A-Z]\d*)\s*[" + STRICH + r"]\s*([A-Z]\d*)$", t)
            wahl += _reihe(r.group(1), r.group(2), buchst) if r else ([t] if t else [])
        karten = wahl
    def passt(k, x):  # „A“ trifft auch A1, A2, … (Unterkarten), wenn es keine Karte „A“ gibt
        return k["k"] == x or (x not in buchst and re.fullmatch(re.escape(x) + r"\d+", k["k"]))
    return [k for x in karten for k in alle if passt(k, x)]


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) < 2:
        print(__doc__)
        sys.exit(1)
    for mid, m in module_laden(a[0], a[1]).items():
        if len(a) > 2 and mid != a[2]:
            continue
        print(mid, "·", m["titel"], "·", " ".join(f"{k['k']}[{k['gruppe']}]" for k in m["karten"]) or "ohne Im Unterricht")
