// baukern.js – baut aus einem gelesenen kAImling-Block (block_lesen.js) die LehrerApp, die LernApp und die
// Druckseiten als je EINE HTML-Datei. Läuft im Browser (window.kaimlingBaukern) und in Node (require).
// Keine Abhängigkeiten, kein Netz, keine KI. Die erzeugten Dateien laden nichts nach und speichern nichts.
// Regeln: Die LernApp enthält nie das Feld „Lösung“ (sie geht als Datei an die Klasse); in LernApp und
// LehrerApp steckt keine KI und kein Formular nach außen.
(function (global) {
  'use strict';

  const VERSION = '0.1.0';

  // Designs: dieselben Bausteine, nur andere Farben und Schrift. Kontraste auf der jeweiligen Kartenfarbe
  // gerechnet (WCAG): Text ≥ 7:1, gedämpfter Text ≥ 4,5:1.
  const DESIGNS = {
    herbarium: { name: 'Herbarium', kurz: 'Papier, Kupferstich, Serifenschrift',
      bg: '#fdfcf8', karte: '#ffffff', ink: '#17261d', mut: '#56645a', akz: '#1d5a39', akzText: '#ffffff',
      akz2: '#3a8a5a', flaeche: '#eef5ef', linie: '#d9ddd0', rahmen: '#17261d', radius: '2px',
      schrift: '"Libre Caslon Text", Georgia, "Times New Roman", serif', caslon: true, schatten: 'none' },
    klar: { name: 'Klar', kurz: 'Weiß, rund, gut lesbar auf iPads',
      bg: '#f6f9f7', karte: '#ffffff', ink: '#1f2a24', mut: '#55655c', akz: '#1e5b3a', akzText: '#ffffff',
      akz2: '#3e8e5e', flaeche: '#eaf4ee', linie: '#dbe6df', rahmen: '#dbe6df', radius: '14px',
      schrift: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', caslon: false,
      schatten: '0 1px 2px rgba(30,91,58,.08), 0 8px 24px rgba(30,91,58,.08)' },
    tafel: { name: 'Tafel', kurz: 'Dunkel, stark für den Beamer',
      bg: '#183224', karte: '#21402f', ink: '#f1f7f3', mut: '#bfd4c7', akz: '#a9dbbb', akzText: '#183224',
      akz2: '#7cc49a', flaeche: '#2a5039', linie: '#3b664d', rahmen: '#3b664d', radius: '10px',
      schrift: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', caslon: false,
      schatten: 'none', dunkel: true },
  };

  // ---------- kleine Helfer ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  // Text mit erhaltenen Zeilen und Einrückung; `code` und **fett** werden hervorgehoben.
  function txt(s) {
    let h = esc(s);
    h = h.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
    return '<div class="txt">' + h + '</div>';
  }
  function norm(s) {
    return String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
  }
  function slug(s) {
    return (norm(s) || 'stunde').slice(0, 40);
  }
  // ---------- Farben: ein Farbton, daraus eine harmonische Palette mit geprüftem Kontrast ----------
  // Feste Auswahl (Farbton in Grad, Sättigung); dazu kann die Lehrkraft jede eigene Farbe wählen.
  const FARBEN = [
    { id: 'gruen', name: 'Grün', hex: '#1d5a39' }, { id: 'petrol', name: 'Petrol', hex: '#0f5c63' },
    { id: 'blau', name: 'Blau', hex: '#1f4e8c' }, { id: 'violett', name: 'Violett', hex: '#5b3a8c' },
    { id: 'beere', name: 'Beere', hex: '#8c2f5a' }, { id: 'rot', name: 'Ziegel', hex: '#9a3b26' },
    { id: 'senf', name: 'Senf', hex: '#8a6a12' }, { id: 'schiefer', name: 'Schiefer', hex: '#3d4a57' },
  ];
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
  // Helligkeit l so lange verschieben, bis der Kontrast zu `gegen` reicht
  function mitKontrast(h, s, l, gegen, ziel, richtung) {
    let c = hsl(h, s, l);
    for (let i = 0; i < 60 && kontrast(c, gegen) < ziel; i++) { l = Math.max(0, Math.min(1, l + richtung * .01)); c = hsl(h, s, l); }
    return c;
  }
  function eingefaerbt(basis, hex) {
    const rgb = hexRgb(hex); if (!rgb) return basis;
    let [h, s, l0] = rgbHsl(rgb); const s0 = s; s = Math.min(s, .75);
    // Akzent: die gewählte Farbe selbst, wenn ihr Kontrast reicht; sonst nur so weit abdunkeln bzw. aufhellen wie nötig
    const akzent = (gegen, richtung) => (kontrast(hex, gegen) >= 4.5 ? rgbHex(rgb) : mitKontrast(h, s0, l0, gegen, 4.5, richtung));
    const d = Object.assign({}, basis);
    if (basis.dunkel) {
      d.bg = hsl(h, Math.min(s, .45), .14); d.karte = hsl(h, Math.min(s, .38), .19); d.flaeche = hsl(h, Math.min(s, .35), .25);
      d.linie = d.rahmen = hsl(h, Math.min(s, .3), .33);
      d.ink = hsl(h, .25, .96); d.mut = mitKontrast(h, .2, .8, d.karte, 5, 1);
      d.akz = akzent(d.karte, 1); d.akzText = d.bg; d.akz2 = hsl(h, Math.min(s, .5), .6);
    } else {
      d.akz = akzent('#ffffff', -1); d.akzText = '#ffffff';
      d.akz2 = mitKontrast(h, Math.min(s, .5), .48, '#ffffff', 3, -1);
      d.flaeche = hsl(h, Math.min(s, .45), .94); d.ink = hsl(h, Math.min(s, .3), .12); d.mut = mitKontrast(h, .12, .4, '#ffffff', 5.5, -1);
      if (basis.caslon) { d.bg = hsl(h, Math.min(s, .3), .985); d.linie = hsl(h, .12, .84); d.rahmen = d.ink; }
      else { d.bg = hsl(h, Math.min(s, .3), .97); d.linie = d.rahmen = hsl(h, .2, .88);
        d.schatten = '0 1px 2px ' + hsl(h, s, .3) + '14, 0 8px 24px ' + hsl(h, s, .3) + '14'; }
    }
    return d;
  }
  function design(id, farbe) { const b = DESIGNS[id] || DESIGNS.herbarium; return farbe ? eingefaerbt(b, farbe) : b; }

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
    // Minuten ohne Angabe gleichmäßig aus der Restzeit verteilen
    const ohne = phasen.filter((p) => !p.minuten);
    if (ohne.length) {
      const belegt = phasen.reduce((s, p) => s + (p.minuten || 0), 0);
      const je = Math.max(5, Math.round(Math.max(0, r.stunde.dauer - belegt) / ohne.length));
      ohne.forEach((p) => { p.minuten = je; p.geschaetzt = true; });
    }
    return phasen;
  }

  function klassenzeile(r) {
    const k = r.klasse;
    return [k.bildungsgang, k.jahrgang, k.kuerzel].filter(Boolean).join(' · ');
  }

  // ---------- gemeinsames CSS ----------
  function basisCss(d, opt) {
    return (d.caslon && opt.schriften ? opt.schriften : '') + `
:root{--bg:${d.bg};--karte:${d.karte};--ink:${d.ink};--mut:${d.mut};--akz:${d.akz};--akzT:${d.akzText};--akz2:${d.akz2};
--fl:${d.flaeche};--linie:${d.linie};--rahmen:${d.rahmen};--r:${d.radius};--sch:${d.schatten}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:18px/1.6 ${d.schrift};overflow-wrap:break-word}
h1,h2,h3{font-weight:${d.caslon ? 400 : 700};line-height:1.2;margin:0 0 .4em}
h1 em,h2 em{color:var(--akz);font-style:${d.caslon ? 'italic' : 'normal'}}
.wrap{max-width:980px;margin:0 auto;padding:20px 18px 60px}
.karte{background:var(--karte);border:1px solid var(--rahmen);border-radius:var(--r);box-shadow:var(--sch);padding:18px 20px;margin:0 0 16px}
.mut{color:var(--mut)}.klein{font-size:.86rem}
.txt{white-space:pre-wrap}
code,pre{font-family:ui-monospace,"Cascadia Mono",Consolas,Menlo,monospace;font-size:.9em}
code{background:var(--fl);padding:0 .25em;border-radius:4px}
button,.knopf{font:inherit;font-size:.95rem;border:1px solid var(--rahmen);background:var(--karte);color:var(--ink);padding:10px 18px;
 border-radius:${d.radius === '2px' ? '2px' : '999px'};cursor:pointer;min-height:44px;text-decoration:none;display:inline-flex;align-items:center;gap:8px}
button:hover{border-color:var(--akz)}
button.pri{background:var(--akz);color:var(--akzT);border-color:var(--akz)}
button:focus-visible{outline:3px solid var(--akz2);outline-offset:2px}
.kopf{display:flex;align-items:center;gap:14px;border-bottom:1px solid var(--rahmen);padding:14px 18px;background:var(--karte)}
.kopf img{width:52px;height:52px;border-radius:50%;flex:none}
.kopf .t{flex:1;min-width:0}.kopf h1{font-size:1.35rem;margin:0}
.ziel{background:var(--fl);border-left:4px solid var(--akz);padding:12px 16px;border-radius:0 var(--r) var(--r) 0;margin:0 0 16px}
.ziel b{display:block;font-size:.8rem;letter-spacing:.06em;text-transform:uppercase;color:var(--akz)}
.ziel span{font-size:1.2rem;${d.caslon ? 'font-style:italic;' : ''}}
.ohneki{font-size:.82rem;color:var(--mut);text-align:center;margin-top:30px}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}`;
  }

  function kopf(r, opt, plakette) {
    return `<header class="kopf"><div class="t">
<div class="mut klein">${esc(plakette)}${klassenzeile(r) ? ' · ' + esc(klassenzeile(r)) : ''}${r.klasse.fach ? ' · ' + esc(r.klasse.fach) : ''}</div>
<h1>${esc(r.stunde.thema || r.reihe.titel || 'Meine Stunde')}</h1></div></header>`;
  }

  // ---------- LehrerApp ----------
  function lehrerApp(r, designId, opt) {
    opt = opt || {};
    const d = design(designId, opt.farbe);
    const phasen = zuordnen(r);
    const titel = r.stunde.thema || 'Stunde';
    // Daten für das Skript der App: nur, was die Lehrkraft sieht; nichts davon verlässt das Gerät.
    const daten = {
      titel, lernziel: r.stunde.lernziel, dauer: r.stunde.dauer,
      phasen: phasen.map((p) => ({ name: p.name, minuten: p.minuten, was: p.was,
        aufgaben: p.aufgaben.map((a) => a.nr) })),
      aufgaben: r.aufgaben.map((a) => ({ nr: a.nr, titel: a.titel, text: a.text, loesung: a.loesung,
        auswahl: a.auswahl.map((x) => x.text) })),
      exit: r.abschluss.exit_ticket || '',
    };
    const reihe = r.reihe.zeilen.length ? `<section class="karte"><h2>Reihe${r.reihe.titel ? ': <em>' + esc(r.reihe.titel) + '</em>' : ''}</h2>
<ol class="reihe">${r.reihe.zeilen.map((z) => `<li class="${z.nr === r.reihe.aktuelle_zeile ? 'jetzt' : ''}"><b>${esc(z.thema)}</b>${z.lernziel ? '<br><span class="mut">' + esc(z.lernziel) + '</span>' : ''}${z.nr === r.reihe.aktuelle_zeile ? ' <span class="heute">heute</span>' : ''}</li>`).join('')}</ol></section>` : '';

    const aufgabeHtml = (a) => `<article class="aufg" id="a${a.nr}"><h3><span class="nr">${a.nr}</span> ${esc(a.titel || 'Aufgabe ' + a.nr)}</h3>
${txt(a.text)}
${a.auswahl.length ? '<ul class="wahl">' + a.auswahl.map((x) => `<li class="${x.richtig ? 'ok' : ''}">${x.richtig ? '<b aria-label="richtig">✓</b> ' : '<span aria-hidden="true">○</span> '}${esc(x.text)}</li>`).join('') + '</ul>' : ''}
${a.hilfe ? `<details><summary>Hilfe</summary>${txt(a.hilfe)}</details>` : ''}
${a.loesung ? `<details class="loes"><summary>Lösung oder Erwartung</summary>${txt(a.loesung)}</details>` : ''}
<div class="zeile"><button data-beamer-aufgabe="${a.nr}">Aufgabe an den Beamer</button>${a.loesung ? `<button data-beamer-loesung="${a.nr}">Lösung an den Beamer</button>` : ''}</div></article>`;

    const ablauf = phasen.map((p, i) => `<section class="karte phase" id="p${i}" data-i="${i}">
<div class="pkopf"><span class="pnr">${i + 1}</span><h2>${esc(p.name)}</h2><span class="min">${p.minuten} min${p.geschaetzt ? '*' : ''}</span>
<button class="pri" data-start="${i}">Phase starten</button></div>
${p.was ? txt(p.was) : ''}${p.aufgaben.map(aufgabeHtml).join('')}</section>`).join('');

    const abschluss = (r.abschluss.exit_ticket || r.abschluss.plan_b) ? `<section class="karte"><h2>Abschluss</h2>
${r.abschluss.exit_ticket ? '<h3>Exit-Ticket</h3>' + txt(r.abschluss.exit_ticket) + '<div class="zeile"><button data-beamer-exit="1">Exit-Ticket an den Beamer</button></div>' : ''}
${r.abschluss.plan_b ? '<h3>Plan B</h3>' + txt(r.abschluss.plan_b) : ''}</section>` : '';
    const notizen = r.notizen ? `<section class="karte notiz"><h2>Notizen für dich</h2>${txt(r.notizen)}</section>` : '';

    const css = basisCss(d, opt) + `
.leiste{display:flex;gap:4px;margin:0 0 16px;position:sticky;top:0;z-index:5;background:var(--bg);padding:8px 0}
.leiste a{flex:1 1 0;min-width:0;display:block;text-decoration:none;color:var(--ink);background:var(--karte);border:1px solid var(--rahmen);
 border-radius:var(--r);padding:6px 8px;font-size:.8rem;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;position:relative}
.leiste a i{position:absolute;left:0;top:0;bottom:0;width:0;background:var(--fl);z-index:0}.leiste a span{position:relative}
.leiste a.jetzt{border-color:var(--akz);box-shadow:inset 0 -3px 0 var(--akz)}
.uhrbox{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.uhr{font:700 2.6rem/1 ui-monospace,Consolas,Menlo,monospace;font-variant-numeric:tabular-nums;color:var(--akz)}
.uhr.um{color:var(--mut)}
.pkopf{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.pkopf h2{flex:1;margin:0;font-size:1.3rem}
.pnr,.nr{display:inline-grid;place-items:center;min-width:30px;height:30px;border-radius:50%;background:var(--fl);color:var(--akz);font-weight:700;font-size:.9rem}
.min{color:var(--mut);font-size:.9rem}
.phase.jetzt{border-color:var(--akz);box-shadow:0 0 0 2px var(--akz)}
.aufg{border-top:1px solid var(--linie);margin-top:14px;padding-top:12px}.aufg h3{font-size:1.1rem}
.wahl{list-style:none;padding:0}.wahl li{padding:4px 0}.wahl li.ok{color:var(--akz);font-weight:600}
details{margin:8px 0;background:var(--fl);border-radius:var(--r);padding:6px 12px}summary{cursor:pointer;color:var(--akz);font-weight:600}
.zeile{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.zeile button{font-size:.85rem;min-height:38px;padding:6px 14px}
.reihe{padding-left:1.4em}.reihe li{margin:6px 0}.reihe li.jetzt b{color:var(--akz)}
.heute{font-size:.75rem;background:var(--akz);color:var(--akzT);padding:1px 8px;border-radius:999px}
.notiz{border-style:dashed}
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:10px 20px;border-radius:999px;opacity:0;transition:.3s;pointer-events:none}
.toast.an{opacity:1}
@media print{.leiste,.zeile,[data-start],.kopfknoepfe{display:none!important}details{display:block}details>*{display:block}body{background:#fff}}`;

    const skript = `(function(){var D=${JSON.stringify(daten).replace(/</g, '\\u003c')};
var B=null,lauf=-1,ende=0,tick=null,beamerInhalt={art:'start'};
function $(s){return document.querySelector(s)}function $$(s){return Array.prototype.slice.call(document.querySelectorAll(s))}
function toast(t){var e=$('.toast');e.textContent=t;e.classList.add('an');setTimeout(function(){e.classList.remove('an')},1800)}
function mmss(s){s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+('0'+s%60).slice(-2)}
function zeichne(){var rest=lauf<0?0:(ende-Date.now())/1000;var u=$('#uhr');
 if(lauf<0){u.textContent=D.dauer+' min';u.className='uhr um';}else{u.textContent=rest>0?mmss(rest):'Zeit um';u.className='uhr'+(rest>0?'':' um');}
 $('#phasename').textContent=lauf<0?'Noch nicht gestartet':(lauf+1)+'. '+D.phasen[lauf].name;
 $$('.leiste a').forEach(function(a,i){a.classList.toggle('jetzt',i===lauf);var g=i<lauf?100:(i===lauf?Math.min(100,100-rest/(D.phasen[i].minuten*60)*100):0);a.querySelector('i').style.width=g+'%'});
 $$('.phase').forEach(function(p,i){p.classList.toggle('jetzt',i===lauf)});beamerZeichnen();}
function start(i){lauf=i;ende=Date.now()+D.phasen[i].minuten*60000;if(!tick)tick=setInterval(zeichne,500);
 beamerInhalt={art:'phase'};zeichne();var el=document.getElementById('p'+i);if(el&&el.scrollIntoView)el.scrollIntoView({behavior:'smooth',block:'start'});}
function weiter(){if(lauf<D.phasen.length-1)start(lauf+1);}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function aufg(nr){for(var i=0;i<D.aufgaben.length;i++)if(D.aufgaben[i].nr===nr)return D.aufgaben[i];return null}
function beamerHtml(){var h='',c=beamerInhalt;
 if(c.art==='aufgabe'){var a=aufg(c.nr);h='<div class=k>Aufgabe '+a.nr+'</div><h2>'+esc(a.titel||'')+'</h2><div class=txt>'+esc(a.text)+'</div>'+(a.auswahl.length?'<ol type=A>'+a.auswahl.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ol>':'');}
 else if(c.art==='loesung'){var a2=aufg(c.nr);h='<div class=k>Lösung zu Aufgabe '+a2.nr+'</div><div class=txt>'+esc(a2.loesung)+'</div>';}
 else if(c.art==='exit'){h='<div class=k>Exit-Ticket</div><div class=txt>'+esc(D.exit)+'</div>';}
 else if(lauf>=0){var p=D.phasen[lauf];h='<div class=k>Jetzt</div><h2>'+esc(p.name)+'</h2>'+(p.was?'<div class=txt>'+esc(p.was)+'</div>':'');}
 else{h='<div class=k>Heute</div><h2>'+esc(D.titel)+'</h2><div class=txt>'+esc(D.lernziel)+'</div>';}
 return h;}
function beamerZeichnen(){if(!B||B.closed)return;try{var d=B.document;d.getElementById('inhalt').innerHTML=beamerHtml();
 d.getElementById('uhr').textContent=lauf<0?'':$('#uhr').textContent;
 d.getElementById('leiste').innerHTML=D.phasen.map(function(p,i){return '<span class="'+(i===lauf?'j':(i<lauf?'f':''))+'">'+esc(p.name)+'</span>'}).join('');}catch(e){}}
function beamer(){if(!B||B.closed){B=window.open('','kaimling_beamer','width=1280,height=720');if(!B){toast('Bitte Pop-ups für diese Datei erlauben.');return;}
 B.document.open();B.document.write(document.getElementById('beamervorlage').textContent);B.document.close();}
 B.focus();beamerZeichnen();}
document.addEventListener('click',function(e){var t=e.target.closest?e.target.closest('button,a'):null;if(!t)return;
 if(t.hasAttribute('data-start')){start(+t.getAttribute('data-start'));}
 else if(t.id==='weiter'){weiter();}
 else if(t.id==='beamer'){beamer();}
 else if(t.id==='drucken'){window.print();}
 else if(t.hasAttribute('data-beamer-aufgabe')){beamerInhalt={art:'aufgabe',nr:+t.getAttribute('data-beamer-aufgabe')};beamer();toast('Aufgabe ist am Beamer.');}
 else if(t.hasAttribute('data-beamer-loesung')){beamerInhalt={art:'loesung',nr:+t.getAttribute('data-beamer-loesung')};beamer();toast('Lösung ist am Beamer.');}
 else if(t.hasAttribute('data-beamer-exit')){beamerInhalt={art:'exit'};beamer();}
 else if(t.id==='beamerphase'){beamerInhalt={art:'phase'};beamer();}});
zeichne();})();`;

    const beamerVorlage = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Beamer – ${esc(titel)}</title><style>${basisCss(d, opt)}
body{display:flex;flex-direction:column;min-height:100vh;font-size:30px}
#oben{display:flex;align-items:center;gap:20px;padding:18px 30px;border-bottom:1px solid var(--rahmen)}
#oben img{width:80px;height:80px;border-radius:50%}#oben .z{flex:1;color:var(--mut);font-size:.7em}
#uhr{font:700 1.6em ui-monospace,Consolas,Menlo,monospace;color:var(--akz);font-variant-numeric:tabular-nums}
#inhalt{flex:1;padding:30px 50px;max-width:1500px}#inhalt h2{font-size:1.7em}.k{color:var(--akz);font-size:.7em;letter-spacing:.08em;text-transform:uppercase}
#leiste{display:flex;gap:6px;padding:14px 30px;font-size:.5em}#leiste span{flex:1;border-top:6px solid var(--linie);padding-top:6px;color:var(--mut)}
#leiste span.f{border-color:var(--akz2)}#leiste span.j{border-color:var(--akz);color:var(--ink);font-weight:700}
</style></head><body><div id="oben"><div class="z">${esc(r.stunde.lernziel || '')}</div><div id="uhr"></div></div><div id="inhalt"></div><div id="leiste"></div></body></html>`;

    return `<!DOCTYPE html>
<!-- Gebaut mit der kAImling-Bauseite ${VERSION}. Enthält keine KI und lädt nichts aus dem Internet. -->
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="kAImling Bauseite ${VERSION}"><title>LehrerApp – ${esc(titel)}</title>
<style>${css}</style></head><body>
${kopf(r, opt, 'LehrerApp')}
<div class="wrap">
<section class="karte"><div class="uhrbox"><div><div class="mut klein" id="phasename"></div><div class="uhr" id="uhr"></div></div>
<span style="flex:1"></span><span class="kopfknoepfe"><button id="weiter">Nächste Phase</button> <button id="beamer" class="pri">Beamer-Fenster öffnen</button> <button id="beamerphase">Phase an den Beamer</button> <button id="drucken">Drucken</button></span></div></section>
<nav class="leiste" aria-label="Ablauf">${phasen.map((p, i) => `<a href="#p${i}" style="flex-grow:${p.minuten || 1}"><i></i><span>${esc(p.name)} · ${p.minuten}</span></a>`).join('')}</nav>
<div class="ziel"><b>Lernziel</b><span>${esc(r.stunde.lernziel)}</span></div>
${r.stunde.vorwissen ? `<p class="mut klein">Vorwissen: ${esc(r.stunde.vorwissen)}</p>` : ''}
${ablauf}${abschluss}${notizen}${reihe}
<p class="ohneki">Gebaut mit kAImling · ${esc(r.stunde.schema)} · ${r.stunde.dauer} Minuten${phasen.some((p) => p.geschaetzt) ? ' · * Minuten geschätzt' : ''}<br>Diese LehrerApp enthält keine KI und schickt nichts ins Internet. Was der Beamer zeigt, bestimmst nur du.</p>
</div><div class="toast" role="status"></div>
<script type="text/plain" id="beamervorlage">${beamerVorlage.replace(/<\/script/gi, '<\\/script')}</script>
<script>${skript}</script></body></html>`;
  }

  // ---------- LernApp ----------
  function lernApp(r, designId, opt) {
    opt = opt || {};
    const d = design(designId, opt.farbe);
    const titel = r.stunde.thema || 'Stunde';
    // Nur, was die Klasse sehen darf: Text, Hilfe, Auswahl. Das Feld „Lösung“ kommt nie hinein.
    const aufgaben = r.aufgaben.map((a) => ({ nr: a.nr, titel: a.titel, text: a.text, hilfe: a.hilfe,
      auswahl: a.auswahl.map((x) => ({ t: x.text, r: !!x.richtig })),
      mehr: a.auswahl.filter((x) => x.richtig).length > 1 }));
    const karten = aufgaben.map((a, i) => `<section class="karte aufg" id="a${a.nr}" data-i="${i}">
<div class="akopf"><span class="nr">${a.nr}</span><h2>${esc(a.titel || 'Aufgabe ' + a.nr)}</h2><span class="haken" aria-hidden="true"></span></div>
${txt(a.text)}
${a.auswahl.length ? `<fieldset class="wahl"><legend class="mut klein">${a.mehr ? 'Mehrere Antworten können stimmen.' : 'Eine Antwort stimmt.'}</legend>
${a.auswahl.map((x, j) => `<label><input type="${a.mehr ? 'checkbox' : 'radio'}" name="w${a.nr}" value="${j}"> <span>${esc(x.t)}</span></label>`).join('')}</fieldset>` : ''}
${a.auswahl.length ? '' : `<label class="antwort"><span class="mut klein">Deine Antwort oder Notizen (nur hier, verschwindet beim Schließen)</span><textarea rows="4"></textarea></label>`}
${a.hilfe ? `<details><summary>Hilfe</summary>${txt(a.hilfe)}</details>` : ''}
<div class="zeile">${a.auswahl.length && a.auswahl.some((x) => x.r) ? `<button class="pri" data-pruefen="${i}">Prüfen</button>` : ''}<button data-fertig="${i}">Hab ich gemacht</button></div>
<p class="rueck" aria-live="polite"></p></section>`).join('');
    const exit = r.abschluss.exit_ticket ? `<section class="karte exit"><h2>Zum Schluss</h2>${txt(r.abschluss.exit_ticket)}</section>` : '';

    const css = basisCss(d, opt) + `
.fort{display:flex;gap:6px;margin:0 0 16px}.fort span{flex:1;height:8px;border-radius:99px;background:var(--linie)}.fort span.f{background:var(--akz2)}
.akopf{display:flex;align-items:center;gap:10px}.akopf h2{flex:1;margin:0;font-size:1.2rem}
.nr{display:inline-grid;place-items:center;min-width:32px;height:32px;border-radius:50%;background:var(--fl);color:var(--akz);font-weight:700}
.aufg.fertig .nr{background:var(--akz);color:var(--akzT)}
.wahl{border:0;padding:0;margin:10px 0}.wahl label{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;margin:6px 0;border:1px solid var(--linie);border-radius:var(--r);cursor:pointer;background:var(--karte)}
.wahl input{width:22px;height:22px;margin:2px 0 0;flex:none;accent-color:${d.akz}}
.wahl label.ok{border-color:var(--akz);background:var(--fl)}.wahl label.nein{border-style:dashed}
details{margin:10px 0;background:var(--fl);border-radius:var(--r);padding:8px 14px}summary{cursor:pointer;color:var(--akz);font-weight:600;min-height:28px}
.zeile{display:flex;gap:10px;flex-wrap:wrap;margin-top:10px}
.antwort{display:block;margin:10px 0}.antwort textarea{display:block;width:100%;margin-top:4px;font:inherit;font-size:1rem;padding:10px 12px;border:1px solid var(--linie);border-radius:var(--r);background:var(--karte);color:var(--ink)}
.rueck{margin:8px 0 0;min-height:1.4em;font-weight:600;color:var(--akz)}
.selbst{display:flex;gap:10px;flex-wrap:wrap}.selbst button.an{background:var(--akz);color:var(--akzT)}
.wrap{padding-bottom:40px}`;

    const skript = `(function(){var A=${JSON.stringify(aufgaben).replace(/</g, '\\u003c')};var fertig={};
function $(s){return document.querySelector(s)}function $$(s){return Array.prototype.slice.call(document.querySelectorAll(s))}
function fort(){$$('.fort span').forEach(function(s,i){s.className=fertig[i]?'f':''})}
function markiere(i){fertig[i]=true;var k=document.querySelector('.aufg[data-i="'+i+'"]');k.classList.add('fertig');fort()}
document.addEventListener('click',function(e){var t=e.target.closest?e.target.closest('button'):null;if(!t)return;
 if(t.hasAttribute('data-pruefen')){var i=+t.getAttribute('data-pruefen'),a=A[i],k=document.querySelector('.aufg[data-i="'+i+'"]');
  var ins=Array.prototype.slice.call(k.querySelectorAll('input'));var gew=ins.filter(function(x){return x.checked}).map(function(x){return +x.value});
  var r=k.querySelector('.rueck');if(!gew.length){r.textContent='Wähl erst eine Antwort aus.';return}
  var ok=a.auswahl.every(function(x,j){return x.r===(gew.indexOf(j)>=0)});
  ins.forEach(function(x){x.parentNode.classList.remove('ok','nein')});
  if(ok){gew.forEach(function(j){ins[j].parentNode.classList.add('ok')});r.textContent='Richtig!';markiere(i)}
  else{gew.forEach(function(j){if(!a.auswahl[j].r)ins[j].parentNode.classList.add('nein')});r.textContent=a.mehr?'Noch nicht ganz. Schau dir deine Auswahl noch einmal an.':'Noch nicht. Probier es noch einmal'+(a.hilfe?' oder öffne die Hilfe.':'.');}}
 else if(t.hasAttribute('data-fertig')){markiere(+t.getAttribute('data-fertig'))}
 else if(t.hasAttribute('data-selbst')){$$('.selbst button').forEach(function(b){b.classList.toggle('an',b===t)})}});
fort();})();`;

    return `<!DOCTYPE html>
<!-- Gebaut mit der kAImling-Bauseite ${VERSION}. Enthält keine KI, keine Lösungen, speichert nichts und lädt nichts aus dem Internet. -->
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="kAImling Bauseite ${VERSION}"><title>${esc(titel)}</title>
<style>${css}</style></head><body>
${kopf(r, opt, 'LernApp')}
<div class="wrap">
<div class="ziel"><b>Heute</b><span>${esc(r.stunde.lernziel)}</span></div>
<div class="fort" aria-hidden="true">${aufgaben.map(() => '<span></span>').join('')}</div>
${karten}${exit}
<section class="karte"><h2>Wie sicher bist du?</h2><p class="mut">${esc(r.stunde.lernziel)}</p>
<div class="selbst"><button data-selbst="1">Kann ich</button><button data-selbst="2">Fast</button><button data-selbst="3">Noch nicht</button></div></section>
<p class="ohneki">Diese LernApp enthält keine KI und speichert nichts. Wenn du sie schließt, ist alles weg.</p>
</div>

<script>${skript}</script></body></html>`;
  }

  // ---------- Druck (PDF über den Druckdialog) ----------
  function druck(r, designId, art, opt) {
    opt = opt || {};
    const d = design(designId === 'tafel' ? 'klar' : designId, opt.farbe); // dunkles Papier druckt niemand
    const lehrer = art === 'lehrer';
    const phasen = zuordnen(r);
    const titel = r.stunde.thema || 'Stunde';
    const aufg = (a) => `<div class="a"><h3>${a.nr}. ${esc(a.titel || '')}</h3>${txt(a.text)}
${a.auswahl.length ? '<ul class="w">' + a.auswahl.map((x) => `<li>${lehrer && x.richtig ? '☒' : '☐'} ${esc(x.text)}</li>`).join('') + '</ul>' : (lehrer ? '' : '<div class="linien"></div>')}
${lehrer && a.hilfe ? '<p class="h"><b>Hilfe:</b> ' + esc(a.hilfe) + '</p>' : ''}
${lehrer && a.loesung ? '<div class="l"><b>Lösung</b>' + txt(a.loesung) + '</div>' : ''}</div>`;
    const ablauf = lehrer ? `<table><tr><th>Phase</th><th>Min.</th><th>Was passiert</th></tr>${phasen.map((p) => `<tr><td>${esc(p.name)}</td><td>${p.minuten}</td><td>${esc(p.was)}${p.aufgaben.length ? ' (Aufgabe ' + p.aufgaben.map((a) => a.nr).join(', ') + ')' : ''}</td></tr>`).join('')}</table>` : '';
    return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${lehrer ? 'Stundenblatt' : 'Arbeitsblatt'} – ${esc(titel)}</title><style>${basisCss(d, opt)}
body{background:#fff;font-size:12pt;line-height:1.5}.wrap{max-width:800px;padding:24px}
.kopfd{display:flex;gap:14px;align-items:center;border-bottom:2px solid var(--akz);padding-bottom:10px;margin-bottom:14px}
.kopfd img{width:54px;height:54px}.kopfd h1{font-size:20pt;margin:0;flex:1}
.name{display:flex;gap:20px;font-size:10pt;color:var(--mut);margin:0 0 14px}.name span{flex:1;border-bottom:1px solid #999;padding-bottom:16px}
.a{break-inside:avoid;margin:0 0 18px}.a h3{font-size:13pt;margin:0 0 4px}
.w{list-style:none;padding-left:6px}.linien{height:90px;background:repeating-linear-gradient(transparent 0 28px,#bbb 28px 29px)}
.l{border-left:3px solid var(--akz);padding:4px 10px;background:var(--fl);margin-top:6px}.h{font-size:10.5pt;color:var(--mut)}
table{border-collapse:collapse;width:100%;font-size:10.5pt;margin:0 0 18px}td,th{border:1px solid #ccc;padding:4px 8px;text-align:left;vertical-align:top}
.druckknopf{position:fixed;top:12px;right:12px}
@media print{.druckknopf{display:none}.wrap{padding:0}@page{margin:16mm}}</style></head><body><div class="wrap">
<button class="druckknopf pri" onclick="window.print()">Drucken oder als PDF sichern</button>
<div class="kopfd"><h1>${esc(titel)}</h1><div class="mut">${esc(r.klasse.fach || '')}</div></div>
${lehrer ? '' : '<div class="name"><span>Name</span><span>Datum</span></div>'}
<div class="ziel"><b>${lehrer ? 'Lernziel' : 'Heute'}</b><span>${esc(r.stunde.lernziel)}</span></div>
${ablauf}${r.aufgaben.map(aufg).join('')}
${r.abschluss.exit_ticket ? `<div class="a"><h3>Zum Schluss</h3>${txt(r.abschluss.exit_ticket)}${lehrer ? '' : '<div class="linien"></div>'}</div>` : ''}
${lehrer && r.abschluss.plan_b ? `<p><b>Plan B:</b> ${esc(r.abschluss.plan_b)}</p>` : ''}
${lehrer && r.notizen ? `<p class="h"><b>Notizen:</b> ${esc(r.notizen)}</p>` : ''}
</div><script>window.addEventListener('load',function(){setTimeout(function(){try{window.print()}catch(e){}},400)});</script></body></html>`;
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

  const api = { VERSION, DESIGNS, FARBEN, design, kontrast, lehrerApp, lernApp, druck, standBlock, slug, zuordnen };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.kaimlingBaukern = api;
})(typeof window !== 'undefined' ? window : this);
