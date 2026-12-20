/* LehrerApp-Logik (einzige Quelle). Erwartet davor: const TAG = {datum, titel, url, hinweis, bloecke:[{u,start,ende,klasse,fach,raum,thema,arbeit?,app?,appStand?,pdf?,phasen:[{t,min,ich:[],sus,app?,hilfen?:[],loesung}]}], qr:{U1:'<svg…>',…}, qrApp:{U1:'<svg…>'} (nur Blöcke mit app), karten?:[{titel,html}]}, optional PIXEL = {figur:{idle,tipp,zeigt,winkt,denkt,freut,staunt}, pult} (Data-URLs, lehrkraft_bauen.py).
   Phase optional: pose (eine der Figur-Posen) für das Beamer-Fenster. */
(function(){
'use strict';
var verschiebung={}, ansicht={typ:'start'}, letztePhase={}, wake=null;
function el(id){return document.getElementById(id);}
/* Formeln wie in der Klassen-App (x^{2}, P_{A}): formelnSetzen kommt unverändert aus kern/core.js (lehrkraft_bauen.py formeln_js), eine Quelle. */
function formeln(r){if(r&&typeof formelnSetzen==='function')formelnSetzen(r);}
function jetzt(){return new Date();}
function hm(s){var p=s.split(':');var d=new Date(TAG.datum+'T00:00:00');d.setHours(+p[0],+p[1],0,0);return d;}
function fmt(ms){var s=Math.max(0,Math.round(ms/1000));var m=Math.floor(s/60);s=s%60;return (m<10?'0':'')+m+':'+(s<10?'0':'')+s;}
function uhr(d){return (d.getHours()<10?'0':'')+d.getHours()+':'+(d.getMinutes()<10?'0':'')+d.getMinutes();}
function toast(t){var x=el('toast');x.textContent=t;x.classList.add('an');setTimeout(function(){x.classList.remove('an');},3500);}
function ex(b){var e=verschiebung[b.u];return Array.isArray(e)?e:[];}
function summe(b){return ex(b).reduce(function(a,x){return a+(x||0);},0);}
function startVers(b){var v=verschiebung[b.u+'_start'];return typeof v==='number'?v:0;}
/* Hybrid-Start: im Zeitfenster des Blocks gilt die Uhr (Blockende fest). Startet der Lehrer den Block
   davor oder danach (Test, Vorbereitung), läuft er ab dem Knopfdruck mit voller Länge: verschiebung[u+'_test'] = Startzeit (ms).
   Beginnt das echte Zeitfenster, endet ein vorher gestarteter Testlauf von selbst (testEnde). */
function testStart(b){var t=verschiebung[b.u+'_test'];return typeof t==='number'?t:null;}
function basis(b){var t=testStart(b),s0=hm(b.start).getTime(),e0=hm(b.ende).getTime();
  return t!=null?{start:t,ende:t+(e0-s0),test:true}:{start:s0+startVers(b)*60000,ende:e0,test:false};}
function imFenster(b,n){return n>=hm(b.start).getTime()&&n<hm(b.ende).getTime();}
function zeiten(b){var e=ex(b),t=basis(b).start,out=[];
  b.phasen.forEach(function(p,i){var bis=t+(p.min+(e[i]||0))*60000;out.push({von:t,bis:Math.max(bis,t)});t=Math.max(bis,t);});
  return out;}
function status(b){var n=jetzt().getTime(),z=zeiten(b);
  if(n<z[0].von)return{art:'vor',rest:z[0].von-n,i:0,z:z};
  for(var i=0;i<z.length;i++){if(n<z[i].bis)return{art:'lauf',rest:z[i].bis-n,i:i,z:z};}
  return{art:'nach',i:z.length-1,z:z};}
function vorauswahl(){var n=jetzt().getTime();for(var i=0;i<TAG.bloecke.length;i++){var b=TAG.bloecke[i];var zz=zeiten(b);if(n<zz[zz.length-1].bis)return i;}return TAG.bloecke.length-1;}
/* Grafische Ablaufleiste: Breite je Phase nach Minuten, Nummer, Kurztitel, Minuten, Fortschritt der laufenden Phase.
   Reine Funktion, wird unverändert ins Beamer-Fenster übernommen (eine Quelle für Pult und Beamer). */
function kurztitel(t){return String(t).split(':')[0].trim();}
function segmente(b,z){return b.phasen.map(function(p,k){return{t:p.t,k:kurztitel(p.t),von:z[k].von,bis:z[k].bis};});}
function ablaufHtml(seg,n,gewaehlt,klickbar){  /* klickbar: false | 'sieh' (Ansicht) | 'setze' (Phase läuft ab jetzt) */
  var h='<div class="ablauf"><div class="leiste">';
  seg.forEach(function(x,k){var d=Math.max(x.bis-x.von,0),m=Math.round(d/60000),st=n>=x.bis?'fertig':(n>=x.von?'jetzt':''),pr=st==='fertig'?100:(st==='jetzt'&&d?Math.min(100,Math.round((n-x.von)/d*100)):0);
    h+='<div class="seg'+(st?' '+st:'')+(k===gewaehlt?' gewaehlt':'')+'"'+(klickbar?' data-'+klickbar+'="'+k+'"':'')+' style="flex-grow:'+Math.max(m,1)+'" title="'+(k+1)+'. '+String(x.t).replace(/"/g,'&quot;')+' ('+uhr(new Date(x.von))+'–'+uhr(new Date(x.bis))+(klickbar==='setze'?(st==='jetzt'?', läuft':', antippen = läuft ab jetzt'):(klickbar?', ansehen':''))+')"><i style="width:'+pr+'%"></i><span class="nr">'+(k+1)+'</span><span class="tt">'+x.k+'</span><span class="mm">'+m+'′</span></div>';});
  return h+'</div><div class="ablaufzeit"><span>'+uhr(new Date(seg[0].von))+'</span><span>'+uhr(new Date(seg[seg.length-1].bis))+'</span></div></div>';}
/* Klassen-App (Feld app = URL): großer QR (Blockanfang, Phasen mit app) bzw. Kurzzeile, Vollbild für den Beamer, Link für Teams */
/* Seiten der LehrerApp öffnen im selben Tab; nur fremde Produkte (Klassen-App, Spiel, Feedback, Nachtrag am Handy) im neuen Tab */
function appKnoepfe(b){return '<button type="button" class="pri" data-appqr="'+b.u+'">⛶ QR im Vollbild (Beamer)</button> <button type="button" data-kopiere="'+b.app+'">Link kopieren</button> <a href="'+b.app+'" target="_blank" rel="noopener">öffnen</a>';}
/*; App-QR nur einmal in Phase 1 und nur bei Bedarf (eingeklappt, Knopf blendet ein) */
var appOffen={};
function appStand(b){return b.appStand?'<p class="klein">Ohne neues Modul von heute.</p>':'';}
function appZeile(b){if(!b.app)return '';
  if(!TAG.qrApp||!TAG.qrApp[b.u])return '<div class="hinweis"><b>Klassen-App</b>: <span class="klein">'+b.app+'</span>'+appStand(b)+appKnoepfe(b)+'</div>';
  if(!appOffen[b.u])return '<p><button type="button" data-appein="'+b.u+'">Klassen-App-QR einblenden</button></p>';
  return '<div class="qrkarte appqr"><div class="qr gross" aria-label="QR-Code Klassen-App '+b.klasse+'">'+TAG.qrApp[b.u]+'</div><div class="qrtext"><h3 style="margin:0 0 6px;color:#c42c36">Klassen-App scannen</h3><p class="adresse">'+b.app+'</p>'+appStand(b)+'<p>'+appKnoepfe(b)+' <button type="button" data-appein="'+b.u+'">ausblenden</button></p></div></div>';}
document.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('[data-appein]');if(x){var u=x.getAttribute('data-appein');appOffen[u]=!appOffen[u];zeichne();}});
/* Reihen-Feedback (Reihen_Feedback.md 1): QR zur Feedback-Seite der Klassen-App, nur am Rückgabetag offen */
function fbPhase(b){for(var k=0;k<b.phasen.length;k++){if(/feedback/i.test(b.phasen[k].t))return k;}return b.phasen.length-1;}
function feedbackZeile(b){if(!TAG.qrFeedback||!TAG.qrFeedback[b.u])return '';
  return '<div class="qrkarte fbqr"><div class="qr gross" aria-label="QR-Code Reihen-Feedback '+b.klasse+'">'+TAG.qrFeedback[b.u]+'</div><div class="qrtext"><h3 style="margin:0 0 6px;color:#c42c36">Reihen-Feedback scannen</h3><p class="adresse">'+b.feedbackUrl+'</p><p><button type="button" class="pri" data-fbqr="'+b.u+'">⛶ QR im Vollbild (Beamer)</button> <button type="button" data-kopiere="'+b.feedbackUrl+'">Link kopieren</button> <a href="'+b.feedbackUrl+'" target="_blank" rel="noopener">öffnen</a></p></div></div>';}
function fbVoll(u){var b=null;TAG.bloecke.forEach(function(x){if(x.u===u)b=x;});if(!b||!TAG.qrFeedback||!TAG.qrFeedback[u])return;
  qrVoll('Reihen-Feedback scannen',b.klasse+' · '+b.fach+' · freiwillig und anonym',TAG.qrFeedback[u],b.feedbackUrl,'QR-Code Reihen-Feedback '+b.klasse);}
document.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('[data-fbqr]');if(x)fbVoll(x.getAttribute('data-fbqr'));});
function appVoll(u){var b=null;TAG.bloecke.forEach(function(x){if(x.u===u)b=x;});if(!b||!TAG.qrApp||!TAG.qrApp[u])return;
  qrVoll('Klassen-App scannen',b.klasse+' · '+b.fach,TAG.qrApp[u],b.app,'QR-Code Klassen-App '+b.klasse);}
function qrVoll(titel,sub,svg,adr,label){
  var o=el('appvoll');if(!o){o=document.createElement('div');o.id='appvoll';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');document.body.appendChild(o);}
  o.setAttribute('aria-label',label);
  o.innerHTML='<div class="vkopf"><b>'+titel+'</b><span>'+sub+'</span></div><div class="vqr">'+svg+'</div><div class="vadresse">'+adr+'</div><button type="button" class="kor" id="appvoll_zu">Schließen (Esc)</button>';
  o.classList.add('an');document.body.classList.add('vollqr');appVollFs=false;
  el('appvoll_zu').onclick=appVollZu;
  try{var r=o.requestFullscreen||o.webkitRequestFullscreen;if(r&&!(document.fullscreenElement||document.webkitFullscreenElement)){var pr=r.call(o);appVollFs=true;if(pr&&pr.catch)pr.catch(function(){appVollFs=false;});}}catch(e){appVollFs=false;}}
/* Spiele (inhalte/spiele.json, lehrkraft_bauen.py spiele()): Karte mit QR, Vollbild für den Beamer, Link für Teams */
function spieleKarte(){var a=TAG.spiele||[];if(!a.length)return '';
  return a.map(function(g,i){return '<div class="karte"><h2>Spiel: '+g.titel+'</h2><div class="qrkarte appqr"><div class="qr gross" aria-label="QR-Code '+g.titel+'">'+g.qr+'</div><div class="qrtext"><p>'+g.text+'</p><p class="adresse">'+g.url+'</p><p><button type="button" class="pri" data-spielqr="'+i+'">⛶ QR im Vollbild (Beamer)</button> <button type="button" data-kopiere="'+g.url+'">Link kopieren</button> <a href="'+g.url+'" target="_blank" rel="noopener">öffnen</a></p></div></div></div>';}).join('');}
document.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('[data-spielqr]');if(!x)return;var g=(TAG.spiele||[])[+x.getAttribute('data-spielqr')];if(g)qrVoll('Spiel scannen',g.titel,g.qr,g.url,'QR-Code '+g.titel);});
var appVollFs=false;
function appVollZu(){var o=el('appvoll');if(!o||!o.classList.contains('an'))return;o.classList.remove('an');document.body.classList.remove('vollqr');
  try{if(appVollFs&&(document.fullscreenElement||document.webkitFullscreenElement)){(document.exitFullscreen||document.webkitExitFullscreen).call(document);}}catch(e){}appVollFs=false;}
document.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('[data-appqr]');if(x)appVoll(x.getAttribute('data-appqr'));});
document.addEventListener('keydown',function(e){if(e.key==='Escape')appVollZu();});
function fsWechsel(){if(appVollFs&&!(document.fullscreenElement||document.webkitFullscreenElement))appVollZu();}
document.addEventListener('fullscreenchange',fsWechsel);document.addEventListener('webkitfullscreenchange',fsWechsel);
function kopiere(t){function alt(){try{var a=document.createElement('textarea');a.value=t;a.setAttribute('readonly','');a.style.position='fixed';a.style.opacity='0';document.body.appendChild(a);a.select();var ok=document.execCommand('copy');a.remove();toast(ok?'Link kopiert – in Teams einfügen':'Kopieren ging nicht – Link bitte markieren');}catch(e){toast('Kopieren ging nicht – Link bitte markieren');}}
  try{if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(t).then(function(){toast('Link kopiert – in Teams einfügen');},alt);}else alt();}catch(e){alt();}}
document.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('[data-kopiere]');if(x)kopiere(x.getAttribute('data-kopiere'));});
function qrKarte(b){return '<div class="qrkarte"><div class="qr" aria-label="QR-Code Nachtrag '+b.u+'">'+TAG.qr[b.u]+'</div><div class="qrtext"><h3 style="margin:0 0 6px;color:#c42c36">Nachtrag (Handy)</h3><p><a href="'+TAG.url+'#'+b.u.toLowerCase()+'" target="_blank" rel="noopener">Nachtrag öffnen</a></p></div></div>';}
function startSeite(){
  /* Reihenfolge: Unterrichtsblöcke ganz oben, darunter der Tagesüberblick (hinweis, dann karten). */
  var vi=vorauswahl(),n=jetzt().getTime(),h='<div class="liste">';
  TAG.bloecke.forEach(function(b,i){var zz=zeiten(b),vorbei=n>zz[zz.length-1].bis;
    h+='<div class="eintrag'+(i===vi?' aktiv':'')+'"><span class="u">'+b.u+'</span><div class="info"><b>'+b.klasse+' · '+b.fach+'</b> · Raum '+b.raum+'<br><span class="klein">'+b.start+'–'+b.ende+' · '+b.thema+'</span></div><button type="button" class="'+(i===vi?'kor':'pri')+'" data-oeffne="'+i+'">Öffnen</button>'+(b.app&&TAG.qrApp&&TAG.qrApp[b.u]?'<button type="button" data-appqr="'+b.u+'">App-QR</button>':'')+(TAG.qrFeedback&&TAG.qrFeedback[b.u]?'<button type="button" data-fbqr="'+b.u+'">Feedback-QR</button>':'')+pdfKnopf(b)+arbeitKnopf(b)+(vorbei?'<button type="button" data-qr="'+i+'">Nachtrag</button>':'')+'</div>';});
  h+='</div><div id="qrplatz"></div><p class="klein">'+TAG.titel+'</p>'+hinweisHtml();
  (TAG.karten||[]).forEach(function(k){h+='<div class="karte"><h2>'+k.titel+'</h2>'+k.html+'</div>';});
  h+=spieleKarte();
  h+=arbeitenKarte();
  el('main').innerHTML=h;
  Array.prototype.forEach.call(document.querySelectorAll('[data-oeffne]'),function(x){x.onclick=function(){ansicht={typ:'block',i:+x.dataset.oeffne,manuell:null};zeichne();};});
  Array.prototype.forEach.call(document.querySelectorAll('[data-qr]'),function(x){x.onclick=function(){el('qrplatz').innerHTML=qrKarte(TAG.bloecke[+x.dataset.qr]);};});
  Array.prototype.forEach.call(document.querySelectorAll('[data-pdf]'),function(x){x.onclick=function(){location.href=pdfAdresse(TAG.bloecke[+x.dataset.pdf]);};});
  pdfPruefen();
}
/* Schüler-PDF je Stunde direkt in der Übersicht: Feld pdf = Dateiname im Tagesordner (lehrkraft_bauen.py setzt
   <TT-MM>_<Klasse>_Schueler.pdf, außer bei Arbeit oder pdf:false). Nur auf lehrer.schule.example (dort liegt der Tagesordner hinter dem Login);
   fehlt die Datei auf dem Server, zeigt der Knopf „PDF fehlt“ statt eines toten Links. */
var pdfDa={};
function aufServer(){return location.hostname.indexOf('lehrer.')===0;}
function pdfAdresse(b){return (location.pathname.indexOf('/test/')===0?'/test':'')+'/tag/'+TAG.datum+'/'+encodeURIComponent(b.pdf);}
function pdfKnopf(b){if(!b.pdf||!aufServer())return '';
  return pdfDa[b.u]===false?'<button type="button" disabled title="'+b.pdf+' liegt nicht im Tagesordner">PDF fehlt</button>':'<button type="button" data-pdf="'+TAG.bloecke.indexOf(b)+'" title="Schüler-PDF '+b.klasse+' öffnen">PDF</button>';}
function pdfPruefen(){if(!aufServer()||!window.fetch)return;
  TAG.bloecke.forEach(function(b){if(!b.pdf||b.u in pdfDa)return;pdfDa[b.u]=null;
    fetch(pdfAdresse(b),{method:'HEAD',credentials:'same-origin',cache:'no-store'}).then(function(r){pdfDa[b.u]=r.ok;if(!r.ok&&ansicht.typ==='start')zeichne();}).catch(function(){});});}
/* Klassenarbeiten hinter dem Login (nur mit eigenem Server; lehrkraft_bauen.py klassenarbeiten()):
   Karte in der Übersicht ab der Übungsstunde bis zum Ferienbeginn (Arbeit zum Drucken, Erwartungshorizont optional, Korrekturhelfer),
   Knopf „Arbeit“ in den Blöcken der Klasse bis zum Tag der Arbeit. Adressen immer /arbeiten/… (auch aus /test/), nur auf dem Server. */
function arbeitAdresse(o,d){return '/arbeiten/'+encodeURIComponent(o)+'/'+(d?encodeURIComponent(d):'');}
function arbeitKnopf(b){if(!b.arbeitOrdner||!aufServer())return '';
  return '<a class="knopf" href="'+arbeitAdresse(b.arbeitOrdner)+'" title="Klassenarbeit '+b.klasse+' zum Drucken">Arbeit</a>';}
function arbeitenKarte(){var a=TAG.arbeiten||[];if(!a.length||!aufServer())return '';
  var h='<div class="karte"><h2>Klassenarbeiten</h2>';
  a.forEach(function(m){var t=m.arbeit.split('-').reverse().join('.'),b=m.bis.split('-').reverse().slice(0,2).join('.')+'.';
    h+='<p><b>'+m.klasse+' '+m.fach+' · '+m.titel+'</b> · Arbeit am '+t+' <span class="klein">(hier bis '+b+')</span></p><p>';
    (m.dateien.kh||[]).forEach(function(d){h+='<a class="knopf" href="'+arbeitAdresse(m.ordner,d)+'">Korrekturhelfer</a> ';});
    (m.dateien.arbeit||[]).forEach(function(d){h+='<a class="knopf" href="'+arbeitAdresse(m.ordner,d)+'">'+(/\.pdf$/i.test(d)?'Arbeit (PDF)':/\.docx?$/i.test(d)?'Arbeit (Word)':d)+'</a> ';});
    (m.dateien.eh||[]).forEach(function(d){h+='<a class="knopf" href="'+arbeitAdresse(m.ordner,d)+'">Erwartungshorizont</a> ';});
    h+='</p>';});
  return h+'</div>';}
/* Tagesüberblick unter den Blöcken: die Zeilen „U<n> … · …“ der geplanten Blöcke stehen schon in der Liste darüber
   und entfallen; übrig bleiben Abweichungen, Aufsichten, nicht geplante Blöcke – als Liste, auch wenn hinweis eine Liste von Zeilen ist. */
function hinweisHtml(){var h=TAG.hinweis,us={};if(!h||(Array.isArray(h)&&!h.length))return '';
  TAG.bloecke.forEach(function(b){us[b.u]=1;});
  if(!Array.isArray(h)){
    var rest=String(h).replace(/<b>\s*(U[1-4])\b[^<]*<\/b>\s*(<br\s*\/?>)?/g,function(m,u){return us[u]?'':m;}).replace(/^\s*(<br\s*\/?>\s*)+/,'').trim();
    return rest?'<div class="hinweis"><b>Hinweise zum Tag</b>'+(/^<(ul|ol)/.test(rest)?'':'<br>')+rest+'</div>':'';}
  var z=[];h.forEach(function(x){String(x).split(/\s·\s(?=U[1-4]\s)/).forEach(function(t){t=t.trim();var m=/^(U[1-4])\s/.exec(t);if(t&&!(m&&us[m[1]]&&t.indexOf(' · ')>0))z.push(t);});});
  /* Listenzeilen sind reiner Text (auch aus fremden Quellen): immer escapen. */
  return z.length?'<div class="hinweis"><b>Hinweise zum Tag</b><ul>'+z.map(function(t){return '<li>'+t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</li>';}).join('')+'</ul></div>':'';}
/* Besprechung zeigt die Lösungen der Arbeitsphase(n) direkt davor. Gespeichert bleibt die Lösung nur an der Arbeitsphase.
   Feld bespricht (Phasennummern, z. B. [2]) legt es fest; sonst: Besprechungsphase (Pose zeigt) nimmt die Arbeitsphasen (Pose denkt) unmittelbar davor. */
function phasenArt(p){if(p.pose)return p.pose;var t=String(p.t).toLowerCase();for(var k=0;k<POSEN.length;k++){if(POSEN[k][0].test(t))return POSEN[k][1];}return 'idle';}
function kartenLoesungen(p){return p.aufgaben&&p.aufgaben.karten?p.aufgaben.karten.filter(function(k){return k.loesung;}):[];}
function besprochen(b,i){var p=b.phasen[i],r=[];
  if(Array.isArray(p.bespricht))p.bespricht.forEach(function(n){if(n-1!==i&&b.phasen[n-1]&&b.phasen[n-1].loesung)r.push(n-1);});
  else if(phasenArt(p)==='zeigt')for(var j=i-1;j>=0&&phasenArt(b.phasen[j])==='denkt';j--){if(b.phasen[j].loesung)r.unshift(j);}
  return r;}
function phasenKarte(b,i,z){var p=b.phasen[i],nx=b.phasen[i+1];
  var h='<div class="karte"><h2>'+(i+1)+'. '+p.t+'</h2><p class="klein">'+uhr(new Date(z[i].von))+'–'+uhr(new Date(z[i].bis))+' · '+p.min+' min</p><div class="spalten"><div><h3>Ich mache</h3><ul>'+p.ich.map(function(x){return '<li>'+x+'</li>';}).join('')+'</ul></div><div><h3>Schüler:innen</h3><p>'+p.sus+'</p></div></div>';
  if(p.app)h+='<p class="inapp">In der Klassen-App: <b>'+p.app+'</b></p>';
  h+=aufgabenHtml(p,i);
  if(p.hilfen&&p.hilfen.length)h+='<details><summary>Hilfen</summary><ol class="hilfenliste">'+p.hilfen.map(function(x){return '<li>'+x+'</li>';}).join('')+'</ol></details>';
  var anB=function(j){return '<button type="button" class="anb" data-zeige="p:'+j+'" title="Lösung im Beamer-Fenster Schritt für Schritt aufdecken">▶ Lösung'+(j!==i?' zu Phase '+(j+1):'')+' an Beamer</button>';};
  /* Lösung nur einmal: Haben die Aufgabenkarten der Phase Lösungen, stehen sie nur dort (Tabellen-Darstellung);
     der Block mit der Phasenlösung entfällt. Die Besprechung zeigt dann die Kartenlösungen der besprochenen Phase. */
  if(p.loesung&&!kartenLoesungen(p).length)h+='<details><summary>Lösung</summary><div class="loesung">'+p.loesung+'</div></details>'+anB(i);
  besprochen(b,i).forEach(function(j){var q=b.phasen[j],kl=kartenLoesungen(q);
    if(kl.length){h+='<details class="besprochen"><summary>Lösungen zu Phase '+(j+1)+': '+kurztitel(q.t)+' (nicht am Beamer aufklappen)</summary>'+kl.map(function(k){
      return '<div class="ukarte'+(k.pflicht?'':' zusatz')+'"><div class="ukopf"><span class="ubst">'+k.k+'</span><b>'+(k.titel||'')+'</b><button type="button" class="anb" data-zeige="k:'+j+':'+q.aufgaben.karten.indexOf(k)+'" title="Karte groß ins Beamer-Fenster, Lösung erst beim Aufdecken">▶ an Beamer</button></div><div class="loesung">'+k.loesung+'</div></div>';}).join('')+'</details>';return;}
    h+='<details class="besprochen"><summary>Lösung zu Phase '+(j+1)+': '+kurztitel(q.t)+' (nicht am Beamer aufklappen)</summary><div class="loesung">'+q.loesung+'</div></details>'+anB(j);});
  return h+blaettern(b,i)+'</div>';}
/* Aufgaben der Lernenden: Karten aus „Im Unterricht“ der Moduldatei, von lehrkraft_bauen.py als p.aufgaben angehängt
   (eine Quelle, nichts abgeschrieben). Aufklappbar, Hilfen/Lösung/typische Fehler je Karte noch einmal eingeklappt; geht nie ans Beamer-Fenster. */
function aufgabenHtml(p,pi){var a=p.aufgaben;if(!a||!a.karten||!a.karten.length)return '';
  var ks=a.karten.map(function(k){return k.k;}),bez=ks.length>1?'Karten '+ks[0]+'–'+ks[ks.length-1]:'Karte '+ks[0];
  var h='<details class="aufgaben"><summary>Aufgaben der Lernenden: '+bez+' <span class="klein">('+a.modul+' › Im Unterricht)</span></summary>';
  a.karten.forEach(function(k){
    var tags=[k.pflicht?'Pflicht':'Zusatz'];if(k.partner)tags.push('Partner');if(k.rechner)tags.push('Rechner');tags.push(k.pruefbar?'prüft die App':'offen');
    h+='<div class="ukarte'+(k.pflicht?'':' zusatz')+'"><div class="ukopf"><span class="ubst">'+k.k+'</span><b>'+(k.titel||'')+'</b><span class="klein">'+tags.join(' · ')+'</span>'+(pi!=null?'<button type="button" class="anb" data-zeige="k:'+pi+':'+a.karten.indexOf(k)+'" title="Karte groß ins Beamer-Fenster, Lösung erst beim Aufdecken">▶ an Beamer</button>':'')+'</div>'+
      (k.grafik?'<figure class="ugrafik">'+k.grafik+'</figure>':'')+'<div class="utext">'+(k.text||'')+'</div>'+
      (k.hilfen&&k.hilfen.length?'<details><summary>Hilfen ('+k.hilfen.length+')</summary><ol class="hilfenliste">'+k.hilfen.map(function(x){return '<li>'+x+'</li>';}).join('')+'</ol></details>':'')+
      (k.loesung?'<details><summary>Lösung</summary><div class="loesung">'+k.loesung+'</div></details>':'')+
      (k.fehler&&k.fehler.length?'<details><summary>Typische Fehler</summary><ul class="hilfenliste">'+k.fehler.map(function(x){return '<li>'+x+'</li>';}).join('')+'</ul></details>':'')+'</div>';});
  return h+'</details>';}
(function(){var st=document.createElement('style');st.textContent=
  'details.aufgaben{border-style:solid}details.aufgaben>summary{font-size:1.05rem}'+
  '.ukarte{background:rgba(255,255,255,.05);border:2px solid rgba(255,255,255,.18);border-radius:12px;padding:.7rem .9rem;margin:.7rem 0}.ukarte.zusatz{border-style:dashed}'+
  '.ukopf{display:flex;gap:.6rem;align-items:baseline;flex-wrap:wrap;margin-bottom:.4rem}.ubst{display:inline-block;min-width:1.8em;text-align:center;font-weight:800;color:#fff;background:var(--rot2);border-radius:8px;padding:0 .35em}'+
  '.ugrafik{margin:.3rem 0 .5rem;border-radius:10px;padding:.5rem;max-width:560px}.ugrafik svg{display:block;max-width:100%;height:auto;max-height:340px}.utext>*:first-child{margin-top:0}.utext pre{font:.88em/1.45 var(--mono);white-space:pre-wrap;background:rgba(255,255,255,.06);border-radius:8px;padding:.5rem .7rem}.utext table{display:block;max-width:100%;overflow-x:auto}'+
  '.ukarte details{margin-top:.5rem}'+
  '.utext .m{font-style:italic}'+
  /* Skizzen in Lösungen wie die Aufgabengrafiken dunkel (grafik-dunkel aus lehrkraft_bauen.py; hier, weil das Beamer-Fenster keine Lösungs-Selektoren bekommen darf) */
  '@media screen{.loesung svg:not(.plot){filter:invert(.88) hue-rotate(180deg)}}'+
  '.ukopf .anb{margin-left:auto}details+.anb{display:block;margin:.4rem 0 .2rem}.anb{min-height:40px;padding:.3rem .8rem;font-size:.9rem}'+
  '#zeige-steuer{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:40;display:flex;flex-wrap:wrap;align-items:center;gap:.45rem;max-width:calc(100vw - 24px);'+
  'background:rgba(40,18,22,.97);border:2px solid var(--creme);border-radius:14px;padding:.5rem .7rem;box-shadow:0 10px 30px rgba(0,0,0,.45);color:#fff}'+
  '#zeige-steuer[hidden]{display:none}#zeige-steuer .zs-t{font:700 .9rem var(--mono);color:var(--creme);margin-right:.3rem;max-width:22rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '#zeige-steuer button{min-height:44px;padding:.3rem .8rem;font-size:.92rem}';
  document.head.appendChild(st);})();
/* Blättern in der Ansicht: ändert nie die Zeiten; die laufende Phase stellt die Leiste ein */
function blaettern(b,i){var s=status(b),v=b.phasen[i-1],nx=b.phasen[i+1],L=b.phasen.length;
  return '<div class="blaettern"><button type="button" data-sieh="'+(i-1)+'"'+(v?'':' disabled')+'>◁ '+(v?'<b>'+i+'</b> '+kurztitel(v.t):'Anfang')+'</button>'+
    (s.art==='lauf'&&i!==s.i?'<button type="button" class="kor" data-sieh="'+s.i+'">● läuft: '+(s.i+1)+'</button>':'<span class="seite">'+(i+1)+' / '+L+'</span>')+
    '<button type="button" data-sieh="'+(i+1)+'"'+(nx?'':' disabled')+'>'+(nx?'<b>'+(i+2)+'</b> '+kurztitel(nx.t)+' · '+nx.min+'′':'Blockende')+' ▷</button></div>';}
function feinKnoepfe(b,s){var v=ex(b).some(function(x){return Math.abs(x)>0.01;})||startVers(b)||testStart(b)!=null;
  return '<span class="fein">'+(s.art!=='lauf'?'<button type="button" data-k="start" class="start" title="'+(imFenster(b,jetzt().getTime())?'Block beginnt jetzt, Blockende bleibt':'Testlauf ab jetzt mit voller Länge')+'">▶ Start</button>':'')+(s.art!=='nach'?'<button type="button" data-k="minus1" title="1 Minute weniger">−1</button>':'')+'<button type="button" data-k="plus1" title="1 Minute mehr">+1</button>'+
    (v?'<button type="button" data-k="plan" class="kor" title="alle Verschiebungen zurücknehmen">↺ Plan</button>':'')+'</span>';}
function blockSeite(){
  var b=TAG.bloecke[ansicht.i],s=status(b),i=(ansicht.manuell!=null)?ansicht.manuell:s.i,z=s.z,h='',v=ueberzug(b);
  var tst=testStart(b);
  el('kopf').textContent=b.u+' · '+b.klasse+' · '+b.fach+(tst!=null?' · Testlauf':'');
  if(s.art==='vor')h+='<div class="timer"><span class="klein">Beginn in</span><span class="zeit">'+fmt(s.rest)+'</span><span class="klein">'+uhr(new Date(z[0].von))+' Uhr, Raum '+b.raum+(startVers(b)?' · verschoben um '+(startVers(b)>0?'+':'')+startVers(b)+' min':'')+'</span>'+feinKnoepfe(b,s)+'</div>';
  else if(s.art==='lauf')h+='<div class="timer"><span class="klein">'+(tst!=null?'<b class="testlauf">Testlauf ab '+uhr(new Date(tst))+'</b> · ':'')+'Phasenwechsel in</span><span class="zeit'+(s.rest<=120000?' warn':'')+'">'+fmt(s.rest)+'</span><span class="klein">Phase '+(s.i+1)+' von '+b.phasen.length+(v?' · Blockende '+(v>0?'+':'')+v+' min':'')+'</span>'+feinKnoepfe(b,s)+'</div>';
  else h+='<div class="timer"><span class="zeit">Ende</span><span class="klein">'+(tst!=null?'<b class="testlauf">Testlauf ab '+uhr(new Date(tst))+'</b> · ':'')+'Block vorbei ('+uhr(new Date(z[z.length-1].bis))+')</span>'+feinKnoepfe(b,s)+'</div>';
  h+=ablaufHtml(segmente(b,z),jetzt().getTime(),i,s.art==='vor'?'sieh':'setze');
  if(s.art==='vor'||i===0)h+=appZeile(b);
  if(b.arbeit&&s.art!=='nach'){h+='<div class="hinweis"><b>Arbeit</b> – Timer läuft bis zum Ende ('+uhr(new Date(z[z.length-1].bis))+').</div>';}
  if(s.art!=='nach'||ansicht.manuell!=null)h+=phasenKarte(b,i,z);
  if(i===fbPhase(b)&&s.art!=='nach')h+=feedbackZeile(b);
  if(i===b.phasen.length-1||s.art==='nach')h+=qrKarte(b);
  el('main').innerHTML=h;formeln(el('main'));
  Array.prototype.forEach.call(document.querySelectorAll('[data-k]'),function(x){x.onclick=function(){korrektur(b,x.dataset.k);};});
  /* Ansehen ändert keine Zeiten: nur die Anzeige wechselt, der Timer bleibt bei der laufenden Phase */
  Array.prototype.forEach.call(document.querySelectorAll('[data-sieh]'),function(x){x.onclick=function(){var k=+x.dataset.sieh,st=status(b);if(k<0||k>=b.phasen.length)return;ansicht.manuell=(st.art==='lauf'&&k===st.i)?null:k;zeichne();};});
  Array.prototype.forEach.call(document.querySelectorAll('[data-setze]'),function(x){x.onclick=function(){setzePhase(b,+x.dataset.setze);};});
  Array.prototype.forEach.call(document.querySelectorAll('[data-zeige]'),function(x){x.onclick=function(e){e.preventDefault();zeigeAnBeamer(b,x.dataset.zeige);};});
  if(s.art==='lauf'){var key=b.u;if(letztePhase[key]!=null&&letztePhase[key]!==s.i&&ansicht.manuell==null)toast('Nächste Phase: '+b.phasen[s.i].t);letztePhase[key]=s.i;}
}
/* ===== Beamer-Fenster =====
   Knopf „Beamer“ öffnet ein zweites Fenster (window.open), das groß Timer, laufende Phase, Arbeitsauftrag (Feld sus, Feld app)
   und Figur am Lehrerpult zeigt. Das Pult-Fenster steuert; das Beamer-Fenster bekommt nur einen Zustand ohne ich, hilfen
   und loesung (BroadcastChannel und postMessage, doppelte Nachrichten über seq verworfen) – von Lösungen erscheint dort nur, was der Lehrer
   mit „▶ an Beamer“ aufgedeckt hat, nie Hilfen, typische Fehler oder ich.
   Angezeigt wird immer die laufende Phase, nie die Vorschau („ansehen“) des Pults. */
var beamer=null,kanal=null,seqB=0,SITZUNG=String(Math.random()).slice(2,10);
var POSEN=[[/einstieg|start|begrü|impuls|ankommen|warm/,'winkt'],[/exit|abschluss|reflex|feedback|blitzlicht|fazit|ausblick/,'freut'],[/check|kontroll|quiz|test/,'tipp'],
  [/sicher|besprech|präsent|vorstell|vergleich|rückgabe|input|erklär|demo|vortrag|einführ|auswert/,'zeigt'],[/erarbeit|erkund|(^|[^a-zäöüß])üb(en|ung)|arbeit|gruppe|partner|rallye|berichtig|projekt|recherch|programm/,'denkt']];
function pose(b,s,p){if(s.art==='vor')return 'winkt';if(s.art==='nach')return 'freut';var g=p?phasenArt(p):'idle';
  return (s.rest<=120000&&g!=='denkt')?'staunt':g;}  /* denkt = sitzt am Pult und klickt; in den letzten 2 min staunt er nur im Stehen */
function kanalName(){return 'lehrerapp-beamer-'+TAG.datum;}
/* Aufgabe an den Beamer, Lösung schrittweise aufdecken: „▶ an Beamer“ an jeder Aufgabenkarte und jeder Phasenlösung.
   Das Beamer-Fenster zeigt die Karte groß (Buchstabe, Titel, Grafik dunkel wie in der Klassen-App, Text) und von der Lösung NUR die aufgedeckten Schritte –
   die übrigen Schritte, Hilfen und typischen Fehler verlassen das Pult nie. Schritte: Teile zwischen <!--schritt--> haben Vorrang;
   sonst jedes Listenelement einer obersten Liste, sonst jedes oberste Blockelement. Dieselbe Mechanik soll die Code-Bühne übernehmen. */
var zeigeB=null;
function loesungsSchritte(h){h=String(h||'');
  if(h.indexOf('<!--schritt-->')>=0)return h.split('<!--schritt-->').map(function(s){return s.trim();}).filter(Boolean);
  var d=document.createElement('div'),r=[];d.innerHTML=h;
  Array.prototype.forEach.call(d.childNodes,function(n){
    if(n.nodeType===3){if(n.textContent.trim())r.push('<p>'+n.textContent.trim().replace(/</g,'&lt;')+'</p>');return;}
    if(n.nodeType!==1)return;var tag=n.tagName.toLowerCase();
    if((tag==='ol'||tag==='ul')&&n.children.length>1){var nr=+(n.getAttribute('start')||1),typ=n.getAttribute('type');
      Array.prototype.forEach.call(n.children,function(li,k){r.push(tag==='ol'?'<ol start="'+(nr+k)+'"'+(typ?' type="'+typ+'"':'')+'>'+li.outerHTML+'</ol>':'<ul>'+li.outerHTML+'</ul>');});}
    else r.push(n.outerHTML);});
  return r.length?r:(h.trim()?[h]:[]);}
function zeigeAnBeamer(b,was){var t=was.split(':'),z;
  if(t[0]==='k'){var a=b.phasen[+t[1]].aufgaben,k=a.karten[+t[2]];
    z={k:k.k,titel:k.titel||'',grafik:k.grafik||'',text:k.text||'',schritte:loesungsSchritte(k.loesung)};}
  else{var q=b.phasen[+t[1]];z={k:'',titel:'Lösung zu Phase '+(+t[1]+1)+': '+kurztitel(q.t),grafik:'',text:'',schritte:loesungsSchritte(q.loesung)};}
  z.u=b.u;z.n=0;zeigeB=z;
  if(!beamerOffen())beamerOeffnen();
  steuerZeichnen();senden();}
function zeigeSchritt(d){if(!zeigeB)return;var n=d==='alle'?zeigeB.schritte.length:d==='keine'?0:zeigeB.n+d;
  zeigeB.n=Math.max(0,Math.min(zeigeB.schritte.length,n));steuerZeichnen();senden();}
function zeigeEnde(){zeigeB=null;steuerZeichnen();senden();}
function steuerZeichnen(){var s=el('zeige-steuer');
  if(!s){s=document.createElement('div');s.id='zeige-steuer';s.setAttribute('role','toolbar');s.setAttribute('aria-label','Aufgabe am Beamer');document.body.appendChild(s);
    s.addEventListener('click',function(e){var x=e.target.closest('[data-zs]');if(!x)return;var v=x.dataset.zs;
      if(v==='ende')zeigeEnde();else zeigeSchritt(v==='alle'||v==='keine'?v:+v);});}
  s.zeige=zeigeB;s.hidden=!zeigeB;if(!zeigeB)return;   /* .zeige: Zustand fürs Prüfskript (nur im Pult) */var z=zeigeB,L=z.schritte.length;
  s.innerHTML='<span class="zs-t" title="'+(z.k?'Karte '+z.k+': ':'')+z.titel.replace(/"/g,'&quot;').replace(/<[^>]*>/g,'')+'">▶ Beamer: '+(z.k?'Karte '+z.k:'Lösung')+' · Schritt '+z.n+' / '+L+'</span>'+
    '<button type="button" data-zs="-1"'+(z.n>0?'':' disabled')+'>◁ Schritt zurück</button>'+
    '<button type="button" class="pri" data-zs="1"'+(z.n<L?'':' disabled')+'>Nächster Schritt ▷</button>'+
    '<button type="button" data-zs="alle"'+(z.n<L?'':' disabled')+'>Alles zeigen</button>'+
    '<button type="button" data-zs="keine"'+(z.n>0?'':' disabled')+'>Lösung verbergen</button>'+
    '<button type="button" class="kor" data-zs="ende">Zurück zur Phase</button>';}
document.addEventListener('keydown',function(e){if(!zeigeB||e.altKey||e.ctrlKey||e.metaKey)return;var tg=e.target&&e.target.tagName;if(tg==='INPUT'||tg==='TEXTAREA')return;
  if(e.key==='ArrowRight'){zeigeSchritt(1);e.preventDefault();}else if(e.key==='ArrowLeft'){zeigeSchritt(-1);e.preventDefault();}});
function beamerZustand(){
  var b=TAG.bloecke[ansicht.typ==='block'?ansicht.i:vorauswahl()],s=status(b),z=s.z,p=s.art==='lauf'?b.phasen[s.i]:null,nx=b.phasen[s.i+1];
  return{typ:'lehrerapp-beamer',sitzung:SITZUNG,seq:++seqB,jetzt:jetzt().getTime(),u:b.u,klasse:b.klasse,fach:b.fach,derivat:b.derivat||'',raum:b.raum,thema:b.thema,arbeit:!!b.arbeit,art:s.art,
    ziel:s.art==='vor'?z[0].von:(s.art==='lauf'?z[s.i].bis:null),start:z[0].von,ende:z[z.length-1].bis,nr:s.i+1,anzahl:b.phasen.length,
    phase:p?{t:p.t,sus:p.sus||'',app:p.app||''}:null,gleich:kurztitel(b.phasen[0].t),danach:s.art==='lauf'?(nx?nx.t:'Blockende'):'',
    ablauf:segmente(b,z),pose:pose(b,s,p),
    aufgabe:zeigeB&&zeigeB.u===b.u?{k:zeigeB.k,titel:zeigeB.titel,grafik:zeigeB.grafik,text:zeigeB.text,schritte:zeigeB.schritte.slice(0,zeigeB.n),gesamt:zeigeB.schritte.length}:null};}
function beamerOffen(){try{return !!(beamer&&!beamer.closed);}catch(e){return false;}}
function senden(){var d=null;
  if(kanal){d=beamerZustand();try{kanal.postMessage(d);}catch(e){}}
  if(beamerOffen()){try{if(!beamer.document.getElementById('bm'))beamerSchreiben();}catch(e){}
    d=d||beamerZustand();try{beamer.postMessage(d,'*');}catch(e){}}
  var k=el('b_beamer');if(k){var bt=k.querySelector('.bb-txt')||k;bt.textContent=beamerOffen()?'Beamer ✓':'Beamer-Fenster';k.classList.toggle('an',beamerOffen());}}
function beamerLogik(){
  /* läuft NUR im Beamer-Fenster (als Text dorthin übertragen); NAME, PIX, uhr, fmt, ablaufHtml stehen dort global */
  var Z=null,off=0,seq=-1,sitzung='',zuletzt=0,alt={};
  function $(id){return document.getElementById(id);}
  function setze(id,wert,html){if(alt[id]===wert)return;alt[id]=wert;if(html){$(id).innerHTML=wert;if(typeof formelnSetzen==='function')formelnSetzen($(id));}else $(id).textContent=wert;}
  function an(d){if(!d||d.typ!=='lehrerapp-beamer')return;if(d.sitzung!==sitzung){sitzung=d.sitzung;seq=-1;}if(d.seq<=seq)return;
    seq=d.seq;Z=d;off=d.jetzt-Date.now();zuletzt=Date.now();zeichne();}
  try{var k=new BroadcastChannel(NAME);k.onmessage=function(e){an(e.data);};}catch(e){}
  window.addEventListener('message',function(e){if(e.source===window.opener)an(e.data);});
  function zeichne(){var n=Date.now()+off;$('uhr').textContent=uhr(new Date(n));$('verbindung').hidden=!!Z&&Date.now()-zuletzt<5000;
    if(!Z)return;
    var rest=Z.ziel!=null?Z.ziel-n:0,lauf=Z.art==='lauf'&&Z.phase;
    setze('kopf',Z.u+' · '+Z.klasse+' · '+Z.fach+' · Raum '+Z.raum);setze('thema',Z.thema);
    setze('label',Z.art==='vor'?'Beginn in':(lauf?(Z.arbeit?'Arbeit – noch':'noch'):'Block vorbei'));
    $('zeit').textContent=Z.art==='nach'?'Ende':fmt(rest);$('zeit').classList.toggle('warn',!!lauf&&rest<=120000);
    setze('stand',lauf?'Phase '+Z.nr+' von '+Z.anzahl+' · bis '+uhr(new Date(Z.ziel))+' Uhr':(Z.art==='vor'?'Beginn um '+uhr(new Date(Z.start))+' Uhr':'Blockende '+uhr(new Date(Z.ende))+' Uhr'));
    setze('titel',lauf?Z.phase.t:(Z.art==='vor'?'Gleich: '+Z.gleich:'Geschafft – danke!'));
    setze('auftrag',lauf&&Z.phase.sus?Z.phase.sus:'',true);$('auftrag').hidden=!(lauf&&Z.phase.sus);
    setze('inapp',lauf&&Z.phase.app?'In der Klassen-App: <b>'+Z.phase.app+'</b>':'',true);$('inapp').hidden=!(lauf&&Z.phase.app);
    setze('danach',Z.danach?'Danach: <b>'+Z.danach.replace(/</g,'&lt;')+'</b>':'',true);
    if(Z.derivat&&Z.derivat!==alt.derivat){alt.derivat=Z.derivat;var th=PIX.themen[Z.derivat];if(th){$('thema-css').textContent=th.css;document.body.className=(document.body.className.replace(/\bd-\w+/g,'')+' d-'+Z.derivat).trim();lowpoly(th);}}
    szene.ziel(Z.pose);
    var A=Z.aufgabe;document.body.classList.toggle('mit-aufgabe',!!A);$('aufgabe').hidden=!A;
    if(A){setze('auf-kopf',(A.k?'<span class="ubst">'+A.k+'</span>':'')+'<b>'+A.titel+'</b>',true);
      setze('auf-grafik',A.grafik,true);$('auf-grafik').hidden=!A.grafik;setze('auf-text',A.text,true);$('auf-text').hidden=!A.text;
      setze('auf-schritte',A.schritte.length?'<div class="los-kopf">Lösung'+(A.gesamt>1?' · Schritt '+A.schritte.length+' von '+A.gesamt:'')+'</div>'+A.schritte.map(function(s){return '<div class="schritt">'+s+'</div>';}).join(''):'',true);
      $('auf-schritte').hidden=!A.schritte.length;
      var neu=A.schritte.length;if(alt.schritte!==neu){if(neu>(alt.schritte||0)){var l=$('auf-schritte').lastElementChild,c=$('aufgabe');if(l){var r=l.getBoundingClientRect(),cr=c.getBoundingClientRect();if(r.bottom>cr.bottom)c.scrollTop+=Math.min(r.bottom-cr.bottom+8,r.top-cr.top-8);}}alt.schritte=neu;}}
    $('ablauf').innerHTML=ablaufHtml(Z.ablauf,n,-1,false);}
  /* Figur am Lehrerpult. Pult 128×64; Sitz-Sheet 12 Frames: 1–2 hinsetzen, 3–5 klicken
     (Sprite bei (35,24): Handpixel (10,20) liegt unter der Maus (45,44), die Maus wird über die Hand gezeichnet; Fingerspitze Zeile 19 liegt oben auf),
     6–10 umschauen (langsam, darf lange verharren), 11–12 aufstehen. Grundzustand: sitzt am Pult. Bei einem Phasenwechsel mit anderer Pose
     steht er auf, läuft nach rechts, zeigt die Pose ein paar Sekunden und setzt sich wieder. Takt 100 ms, n = Takte je Bild. */
  var szene=(function(){
    var cv=$('szene'),g=cv.getContext('2d'),BX=14,BY=22,SX=35,SY=24,STX=92,STY=24,GESTE=60,img={},A={art:null,x:SX,y:SY,bild:'sitzt',f:2,flip:false,pose:'denkt',n:1},folge=[],ziel0=null;
    function lade(n,src){var i=new Image();i.onload=zeichne;i.src=src;img[n]=i;}
    if(!PIX.pult)cv.hidden=true;lade('pult',PIX.pult);lade('sitzt',PIX.sitzt);lade('laeuft',PIX.laeuft);Object.keys(PIX.figur).forEach(function(k){lade('p_'+k,PIX.figur[k]);});
    function zz(a,b){return a+Math.floor(Math.random()*(b-a+1));}
    function sitzF(f,n){return{bild:'sitzt',f:f,x:SX,y:SY,n:n||2};}
    function gehen(von,bis){var r=[],d=bis>von?2:-2,k=0;for(var x=von;d>0?x<bis:x>bis;x+=d)r.push({bild:'laeuft',f:(k++)%4,x:x,y:STY,flip:d<0,n:1});return r;}
    function ruhe(){/* sitzt: lange halten, klicken (3–5) oder langsam umschauen (6–10) mit langer Pause */
      var z=Math.random();
      if(z<0.4)return [sitzF(2,zz(20,80))];
      if(z<0.7){var k=[sitzF(2,3),sitzF(3,2),sitzF(4,2),sitzF(2,2)];return Math.random()<0.3?k.concat([sitzF(3,2),sitzF(4,2),sitzF(2,4)]):k;}
      var halt=zz(6,8),r=[];for(var f=5;f<=9;f++)r.push(sitzF(f,f===halt?zz(30,200):zz(5,7)));return r.concat([sitzF(2,zz(10,30))]);}
    function zeichne(){if(!img.pult||!img.pult.complete)return;g.clearRect(0,0,cv.width,cv.height);g.imageSmoothingEnabled=false;
      g.drawImage(img.pult,BX,BY,cv.width,cv.height,0,0,cv.width,cv.height);
      var q=A.bild==='pose'?img['p_'+A.pose]||img.p_idle:img[A.bild],sx=A.bild==='pose'?0:A.f*32;
      if(q&&q.complete){g.save();if(A.flip){g.translate(A.x-BX+32,A.y-BY);g.scale(-1,1);g.drawImage(q,sx,0,32,32,0,0,32,32);}else g.drawImage(q,sx,0,32,32,A.x-BX,A.y-BY,32,32);g.restore();}
      g.drawImage(img.pult,BX,46,cv.width,64-46,0,46-BY,cv.width,64-46);   /* Tischplatte und Front vor ihm */
      g.drawImage(img.pult,44,44,3,2,44-BX,44-BY,3,2);                       /* Maus über der Hand */
      cv.setAttribute('data-zustand',A.art);cv.setAttribute('data-pose',A.art==='steht'?A.pose:(A.art==='sitzt'?'denkt':'geht'));
      cv.setAttribute('data-ziel',ziel0||'');cv.setAttribute('data-frame',A.bild+':'+(A.f+1));}
    function setze(s){A.bild=s.bild;A.f=s.f||0;A.x=s.x;A.y=s.y;A.flip=!!s.flip;A.n=s.n||1;if(s.pose)A.pose=s.pose;}
    function zurueck(){return gehen(STX,SX).concat([sitzF(0),sitzF(1),'sitzt',sitzF(2,10)]);}
    function ziel(p){if(p===ziel0)return;ziel0=p;
      if(A.art===null){if(p==='denkt'){A.art='sitzt';setze(sitzF(2));folge=[];}
        else{A.art='steht';setze({bild:'pose',pose:p,x:STX,y:STY,n:GESTE});folge=['geht'].concat(zurueck());}zeichne();return;}
      if(p==='denkt'){zeichne();return;}         /* Arbeitsphase: er setzt sich ohnehin wieder bzw. sitzt schon */
      var weg=A.art==='sitzt'?[sitzF(10),sitzF(11)]:[];
      folge=['geht'].concat(weg,gehen(A.art==='sitzt'?SX:A.x,STX),['steht',{bild:'pose',pose:p,x:STX,y:STY,n:GESTE},'geht'],zurueck());
      A.n=0;takt();}
    function takt(){if(--A.n>0)return;
      if(!folge.length&&A.art==='sitzt')folge=ruhe();
      var s=folge.shift();while(typeof s==='string'){A.art=s;s=folge.shift();}if(s)setze(s);else A.n=1;zeichne();}
    setInterval(takt,100);
    return{ziel:ziel};})();
  function vollbild(){try{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen();}catch(e){}}
  document.addEventListener('dblclick',vollbild);$('b_voll').onclick=vollbild;
  document.addEventListener('fullscreenchange',function(){document.body.classList.toggle('voll',!!document.fullscreenElement);});
  setInterval(zeichne,250);zeichne();
  try{var h=new BroadcastChannel(NAME);h.postMessage({typ:'lehrerapp-beamer-hallo'});h.close();}catch(e){}
  try{if(window.opener)window.opener.postMessage({typ:'lehrerapp-beamer-hallo'},'*');}catch(e){}
}
/* Beamer im Design der Klasse: Palette und Derivat-CSS der Klassen-App (PIX.themen), Karten wie .card, Low-Poly-Hintergrund */
var BEAMER_CSS="*{box-sizing:border-box}html,body{height:100%}body{margin:0;background:var(--bg);color:var(--ink);font:2.6vh/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;display:grid;grid-template-rows:auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr);overflow:hidden}"+
  "#pm-hg{position:fixed;top:0;left:0;width:100%;height:100%;z-index:-1;display:block}"+
  ".kopf{background:var(--p-schwarz);border-bottom:2px solid var(--p-kontur)}.kopf-in{display:flex;align-items:center;gap:2vw;padding:1.1vh 2.5vw;color:var(--p-weiss);font:700 3vh var(--mono)}"+
  ".marke{display:flex;align-items:center;gap:.6vw;font:700 2.6vh var(--mono)}.marke span{color:var(--p-gelb1)}#kopf{flex:1}#uhr{font-variant-numeric:tabular-nums;opacity:.9}"+
  ".kopf button{font:inherit;font-size:2vh;background:transparent;color:inherit;border:2px solid currentColor;border-radius:1vh;padding:.3vh 1vw;cursor:pointer}body.voll .kopf button{display:none}"+
  ".bmain{display:grid;grid-template-columns:minmax(0,1fr) min(40vw,110vh);gap:2.5vw;padding:2.5vh 3vw 1vh;min-height:0}.links{display:flex;flex-direction:column;gap:1.3vh;min-height:0;min-width:0}"+
  ".karte{background:var(--card);color:var(--ink);border:.3vh solid var(--p-kontur);border-radius:var(--radius);box-shadow:var(--shadow)}"+
  ".uhrkarte{display:flex;align-items:center;gap:2.5vw;padding:1vh 2vw;border-top:1vh solid var(--accent)}.uhrkarte>div{display:flex;flex-direction:column;gap:.6vh}"+
  "#label{font:700 2.8vh var(--mono);color:var(--accent);text-transform:uppercase;letter-spacing:.08em}"+
  "#zeit{font:800 19vh/1 var(--mono);font-variant-numeric:tabular-nums;color:var(--ink)}#zeit.warn{color:var(--bad)}"+
  "#stand{font:700 2.6vh var(--mono);color:var(--muted)}#titel{margin:.4vh 0 0;font-size:5.2vh;line-height:1.15;color:var(--p-weiss);text-shadow:0 .3vh 0 var(--p-schwarz)}"+
  "#auftrag{padding:1.4vh 1.6vw;font-size:3.3vh;overflow:auto;min-height:0;border-top:1vh solid var(--accent-2)}"+
  "#auftrag ul,#auftrag ol{margin:.3em 0;padding-left:1.3em}#inapp,#danach{margin:0;font-size:2.8vh;color:var(--p-nebel);text-shadow:0 .2vh 0 var(--p-schwarz)}#inapp b,#danach b{color:var(--p-weiss)}"+
  ".rechts{display:flex;flex-direction:column;justify-content:flex-end;gap:1.2vh;min-width:0;overflow-wrap:anywhere}"+
  ".szenekarte{padding:1.4vh 1vw .8vh;background:var(--soft)}#szene{width:100%;aspect-ratio:110/36;display:block;image-rendering:pixelated;image-rendering:crisp-edges}"+
  "#thema{font-weight:700;text-align:center;font-size:2.3vh;color:var(--muted);margin-top:.6vh}#titel,#auftrag{overflow-wrap:anywhere}"+
  "footer{padding:0 3vw 2vh;min-width:0}.leiste{display:flex;gap:.5vw}.seg{position:relative;flex:1 1 0;min-width:4vw;height:6.5vh;background:var(--card);color:var(--ink);border:.3vh solid var(--p-kontur);border-radius:min(var(--radius),1.2vh);overflow:hidden;display:flex;align-items:center;gap:.6vw;padding:0 .8vw;font:700 2.4vh/1 var(--mono)}"+
  ".seg i{position:absolute;left:0;top:0;bottom:0;background:var(--p-nebel)}.seg span{position:relative}.seg .tt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:system-ui,sans-serif}.seg .mm{font-weight:400;color:var(--muted)}"+
  ".seg.fertig{color:var(--muted);background:var(--p-nebel)}.seg.jetzt{border-color:var(--accent);box-shadow:0 0 0 .4vh var(--accent-2)}.seg.jetzt i{background:color-mix(in srgb,var(--accent-2) 45%,white)}"+
  ".ablaufzeit{display:flex;justify-content:space-between;font:700 2vh var(--mono);color:var(--p-nebel);text-shadow:0 .2vh 0 var(--p-schwarz);margin-top:.6vh}"+
  "#verbindung{position:fixed;right:1vw;bottom:1vh;background:var(--p-kontur);color:#fff;padding:.4vh .8vw;border-radius:.8vh;font-size:1.8vh}[hidden]{display:none!important}"+
  ":root{--mono:ui-monospace,'Cascadia Mono',Consolas,Menlo,monospace;--card:#fff;--ink:#26243a;--muted:#67708b;--soft:#eff1f4;--bad:#c42c36;--radius:12px;--shadow:0 .4vh 0 #141020;--bg:#26243a}"+
  /* Neuer Look: Uhr als farbige Bühne im Derivat (--tm1/--tm2 aus dem Klassen-Theme), Auftrag, Szene und Leiste als dunkles Glas */
  ".uhrkarte{background:linear-gradient(135deg,var(--tm1,#fbdf6b),var(--tm2,#f7ac37));border:.3vh solid var(--p-kontur);border-top:.3vh solid var(--p-kontur)}#zeit{color:#141020}#label{color:#141020;opacity:.75}#stand{color:#26243a}"+
  "#auftrag,.szenekarte,.seg{background:rgba(19,16,31,.62);-webkit-backdrop-filter:blur(1.2vh);backdrop-filter:blur(1.2vh);border:.3vh solid rgba(255,255,255,.18);color:#dbe0e7}#auftrag{border-top:.3vh solid rgba(255,255,255,.18)}"+
  "#thema,.seg .mm,.seg.fertig{color:#a3acbe}.seg.fertig{background:rgba(19,16,31,.45)}.seg i{background:rgba(255,255,255,.14)}.seg.jetzt{border-color:var(--tm1,#fbdf6b);box-shadow:0 0 0 .4vh var(--tm2,#f7ac37)}.seg.jetzt i{background:color-mix(in srgb,var(--tm2,#f7ac37) 45%,transparent)}"+
  /* Aufgabe am Beamer: Karte groß, Timer bleibt oben sichtbar, Phasentext tritt zurück */
  "body.mit-aufgabe #titel,body.mit-aufgabe #auftrag,body.mit-aufgabe #inapp,body.mit-aufgabe #danach{display:none}body.mit-aufgabe .bmain{grid-template-columns:minmax(0,1fr) min(24vw,60vh)}"+
  "body.mit-aufgabe #zeit{font-size:11vh}"+
  "#aufgabe{flex:1;min-height:0;overflow:auto;padding:1.6vh 1.8vw;font-size:3vh;background:rgba(19,16,31,.72);-webkit-backdrop-filter:blur(1.2vh);backdrop-filter:blur(1.2vh);border:.3vh solid rgba(255,255,255,.18);color:#dbe0e7}"+
  "#auf-kopf{display:flex;gap:1vw;align-items:baseline;font-size:4vh;color:#fff;margin-bottom:1vh}#auf-kopf .ubst{display:inline-block;min-width:1.6em;text-align:center;font-weight:800;color:#141020;background:var(--tm1,#fbdf6b);border-radius:1vh;padding:0 .35em}"+
  ".auf-in{display:flex;gap:2vw;align-items:flex-start;flex-wrap:wrap}#auf-grafik{margin:0;border-radius:1.2vh;padding:1vh;flex:0 1 46%;min-width:30%}#auf-grafik svg,#auf-grafik img{display:block;width:100%;height:auto;max-height:46vh}"+
  
  "#auf-text{flex:1 1 40%;min-width:0;overflow-wrap:anywhere}#auf-text>*:first-child{margin-top:0}#aufgabe pre{font:.85em/1.4 var(--mono);white-space:pre-wrap;background:rgba(255,255,255,.07);border-radius:1vh;padding:1vh 1vw}#aufgabe table{border-collapse:collapse}#aufgabe td,#aufgabe th{border:1px solid rgba(255,255,255,.3);padding:.2em .5em}#aufgabe .m{font-style:italic}"+
  "#auf-schritte{margin-top:1.6vh;border-top:.4vh solid var(--tm1,#fbdf6b);padding-top:1vh}.los-kopf{font:700 2.4vh var(--mono);text-transform:uppercase;letter-spacing:.08em;color:var(--tm1,#fbdf6b);margin-bottom:.6vh}"+
  ".schritt{animation:schritt .35s ease-out}.schritt>*:first-child{margin-top:.3em}.schritt ol,.schritt ul{margin:.2em 0;padding-left:1.4em}@keyframes schritt{from{opacity:0;transform:translateY(1vh)}to{opacity:1;transform:none}}";
function beamerSchreiben(){
  var pix=(typeof PIXEL!=='undefined'&&PIXEL)?PIXEL:{figur:{},pult:'',sitzt:'',laeuft:''};
  var fj=el('formeln-js'),gd=el('grafik-dunkel');
  var js='var NAME='+JSON.stringify(kanalName())+',PIX='+JSON.stringify(pix)+';\n'+(fj?fj.textContent:'')+'\n'+(pix.lowpoly||'function lowpoly(){}')+'\n'+uhr.toString()+'\n'+fmt.toString()+'\n'+ablaufHtml.toString()+'\n('+beamerLogik.toString()+')();';
  var html='<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Beamer · LehrerApp</title><style>'+BEAMER_CSS+(gd?gd.textContent:'')+'<\/style><style id="thema-css"><\/style></head><body id="bm">'+
    '<header class="kopf"><div class="kopf-in"><span class="marke"><span>kAImling</span></span><span id="kopf">Beamer</span><span id="uhr">--:--</span><button type="button" id="b_voll" title="oder Doppelklick">Vollbild</button></div></header>'+
    '<div class="bmain"><div class="links"><div class="karte card uhrkarte"><div><span id="label"></span><span id="zeit">--:--</span><span id="stand">Warte auf die LehrerApp …</span></div></div><h1 id="titel"></h1><div id="auftrag" class="karte card" hidden></div><p id="inapp" hidden></p><p id="danach"></p>'+
    '<div id="aufgabe" class="karte card" hidden><div id="auf-kopf"></div><div class="auf-in"><figure id="auf-grafik" hidden></figure><div id="auf-text"></div></div><div id="auf-schritte" hidden></div></div></div>'+
    '<div class="rechts"><div class="karte card szenekarte"><canvas id="szene" width="110" height="36" aria-hidden="true"></canvas><div id="thema"></div></div></div></div>'+
    '<footer id="ablauf"></footer><div id="verbindung">keine Verbindung zur LehrerApp</div><script>'+js+'<\/script></body></html>';
  beamer.document.open();beamer.document.write(html);beamer.document.close();}
function beamerOeffnen(){
  if(beamerOffen()){try{beamer.focus();}catch(e){}senden();return;}
  try{beamer=window.open('','lehrerapp-beamer-'+TAG.datum,'popup=yes,width=1280,height=720');}catch(e){beamer=null;}
  if(!beamer){toast('Fenster wurde blockiert – Pop-ups für diese Datei erlauben');return;}
  try{if(!beamer.document.getElementById('bm'))beamerSchreiben();}catch(e){}
  try{beamer.focus();}catch(e){}
  senden();toast('Beamer-Fenster auf den Beamer ziehen, dort Doppelklick = Vollbild');}
try{kanal=new BroadcastChannel(kanalName());kanal.onmessage=function(e){if(e.data&&e.data.typ==='lehrerapp-beamer-hallo')senden();};}catch(e){kanal=null;}
window.addEventListener('message',function(e){if(e.data&&e.data.typ==='lehrerapp-beamer-hallo')senden();});
var DELTA={plus1:1,minus1:-1};   /* ±1 min direkt an der Uhr */
/* Blockende bleibt fest: jede Verschiebung wird mit der nächsten noch kommenden Übungsphase verrechnet
   (Titel mit „Üb…“, sonst die längste kommende Arbeitsphase). Reicht sie nicht, rutscht das Ende und die Uhr zeigt es. */
var UEBEN=/(^|[^a-zäöüß])üb(en|ung)/;   /* Wort „Üben“/„Übung“, nicht „Übersetzung“ */
function puffer(b,ab){var best=-1;for(var j=ab+1;j<b.phasen.length;j++){if(UEBEN.test(b.phasen[j].t.toLowerCase()))return j;}
  for(var k=ab+1;k<b.phasen.length;k++){if(phasenArt(b.phasen[k])==='denkt'&&(best<0||b.phasen[k].min>b.phasen[best].min))best=k;}return best;}
function ausgleich(b,e,ab){var alt=verschiebung[b.u];verschiebung[b.u]=e;var z=zeiten(b);verschiebung[b.u]=alt;
  var diff=(z[z.length-1].bis-basis(b).ende)/60000,p=puffer(b,ab);
  if(Math.abs(diff)<0.01||p<0)return e;
  e[p]=Math.max(e[p]-diff,-b.phasen[p].min);return e;}
function ueberzug(b){var z=zeiten(b);return Math.round((z[z.length-1].bis-basis(b).ende)/60000);}
function merken(b,e){verschiebung[b.u]=e;try{localStorage.setItem('lehrerapp-'+TAG.datum,JSON.stringify(verschiebung));}catch(x){}}
function korrektur(b,k){var s=status(b),e=ex(b).slice(),n=jetzt().getTime(),i=s.i,dv=DELTA[k]||0,L=b.phasen.length-1;
  while(e.length<b.phasen.length)e.push(0);
  if(k==='start'){starten(b);return;}
  if(k==='plan'){e=[];delete verschiebung[b.u+'_start'];delete verschiebung[b.u+'_test'];ansicht.manuell=null;toast('Zurück zum Plan');}
  else if(s.art==='vor'){if(!dv)return;verschiebung[b.u+'_start']=startVers(b)+dv;e=ausgleich(b,e,-1);toast('Beginn '+(dv>0?dv+' min später':(-dv)+' min früher'));}
  else if(s.art==='lauf'){if(dv>0)e[i]+=dv;else if(dv<0){if(s.rest<=60000)toast('Kürzer geht nicht – nächste Phase in der Leiste antippen');else e[i]+=dv;}e=ausgleich(b,e,i);}
  else if(s.art==='nach'&&dv>0){e[L]+=(n+dv*60000-s.z[L].bis)/60000;ansicht.manuell=null;}
  merken(b,e);zeichne();}
/* Knopf „▶ Start“ (nur vor und nach dem Block): im Zeitfenster beginnt der echte Block jetzt (Blockende bleibt),
   außerhalb startet ein Testlauf mit voller Länge und geplanten Phasenlängen */
function starten(b){var n=jetzt().getTime();delete verschiebung[b.u+'_test'];delete verschiebung[b.u+'_start'];
  if(imFenster(b,n)){verschiebung[b.u+'_start']=(n-hm(b.start).getTime())/60000;merken(b,ausgleich(b,b.phasen.map(function(){return 0;}),-1));toast('Block beginnt jetzt – Ende bleibt '+b.ende);}
  else{verschiebung[b.u+'_test']=n;merken(b,[]);toast('Testlauf ab '+uhr(new Date(n)));}
  ansicht.manuell=null;zeichne();}
function testEnde(){var n=jetzt().getTime(),neu=false;
  TAG.bloecke.forEach(function(b){var t=testStart(b);if(t!=null&&t<hm(b.start).getTime()&&imFenster(b,n)){delete verschiebung[b.u+'_test'];verschiebung[b.u]=[];neu=true;toast(b.u+': Testlauf beendet – jetzt gilt die Uhr');}});
  if(neu)merken(TAG.bloecke[0],verschiebung[TAG.bloecke[0].u]||[]);}
/* Leiste antippen: diese Phase läuft ab jetzt (vorwärts: übersprungene Phasen fallen weg; rückwärts oder nach Blockende: Phase startet neu mit voller Länge) */
function setzePhase(b,k){var s=status(b),e=ex(b).slice(),n=jetzt().getTime();
  while(e.length<b.phasen.length)e.push(0);
  if(s.art==='vor'||(s.art==='lauf'&&k===s.i)){if(ansicht.manuell!=null){ansicht.manuell=null;zeichne();}return;}
  if(s.art==='lauf'&&k>s.i){e[s.i]+=(n-s.z[s.i].bis)/60000;for(var j=s.i+1;j<k;j++)e[j]=-b.phasen[j].min;e[k]=0;}
  else{e[k]+=(n+b.phasen[k].min*60000-s.z[k].bis)/60000;for(var m=k+1;m<e.length;m++)e[m]=0;}
  e=ausgleich(b,e,(s.art==='lauf'&&k>s.i)?k-1:k);ansicht.manuell=null;merken(b,e);   /* vorwärts darf die angesprungene Übung selbst die frei gewordene Zeit bekommen */toast('Jetzt: '+b.phasen[k].t);zeichne();}
var sigAlt='';
function signatur(){var n=jetzt().getTime(),t=[ansicht.typ,ansicht.i,ansicht.manuell,JSON.stringify(verschiebung),JSON.stringify(appOffen)];
  if(ansicht.typ==='start'){TAG.bloecke.forEach(function(b){var zz=zeiten(b);t.push(n>zz[zz.length-1].bis?1:0);});t.push(vorauswahl());}
  else{var s=status(TAG.bloecke[ansicht.i]);t.push(s.art,s.i);}
  return t.join('|');}
function zeichne(){el('uhr').textContent=uhr(jetzt());if(ansicht.typ==='start'){el('kopf').textContent='LehrerApp · Heute';startSeite();}else blockSeite();sigAlt=signatur();senden();}
function auffrischen(){/* nur Timer und Fortschritt der Leiste, ohne DOM-Neuaufbau */
  var b=TAG.bloecke[ansicht.i],s=status(b),z=el('main').querySelector('.zeit'),n=jetzt().getTime();
  if(z&&s.art!=='nach'){z.textContent=fmt(s.rest);z.classList.toggle('warn',s.art==='lauf'&&s.rest<=120000);}
  segmente(b,s.z).forEach(function(x,k){var g=el('main').querySelector('.leiste .seg:nth-child('+(k+1)+')');if(!g)return;var d=x.bis-x.von,
    st=n>=x.bis?'fertig':(n>=x.von?'jetzt':'');g.classList.toggle('fertig',st==='fertig');g.classList.toggle('jetzt',st==='jetzt');
    var f=g.querySelector('i');if(f)f.style.width=(st==='fertig'?100:(st==='jetzt'&&d?Math.min(100,Math.round((n-x.von)/d*100)):0))+'%';});}

try{var g=localStorage.getItem('lehrerapp-'+TAG.datum);if(g)verschiebung=JSON.parse(g)||{};}catch(e){}
testEnde();
/* ☰ Menü kommt aus kern/lehrkraft_bauen.py (menue_html, MENUE_JS – gleich auf allen Seiten); hier nur: „Pult · heute“ zeigt die Übersicht ohne Neuladen */
el('m_pult').onclick=function(e){e.preventDefault();ansicht={typ:'start'};zeichne();};
if(el('b_beamer'))el('b_beamer').onclick=beamerOeffnen;
function wach(){try{if(navigator.wakeLock&&!wake)navigator.wakeLock.request('screen').then(function(w){wake=w;w.addEventListener('release',function(){wake=null;});}).catch(function(){});}catch(e){}}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')wach();});
document.addEventListener('click',wach,{once:true});wach();
ansicht={typ:'block',i:vorauswahl(),manuell:null};
var heute=(function(){var d=jetzt();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');})();
if(heute!==TAG.datum)ansicht={typ:'start'};
zeichne();
/* Takt: Neuaufbau nur bei Änderung (Phase, Status, Verschiebung, Ansicht) – sonst bleiben Knöpfe, offene Hilfen und QR stehen */
setInterval(function(){el('uhr').textContent=uhr(jetzt());testEnde();if(signatur()!==sigAlt)zeichne();else{if(ansicht.typ==='block')auffrischen();senden();}},1000);
})();
