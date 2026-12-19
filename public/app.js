(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)}, $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
var rnd=function(a,b){return a+Math.random()*(b-a)}, pick=function(a){return a[Math.floor(Math.random()*a.length)]};
var pad=function(n){return (n<10?'0':'')+n};
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var COLHEX={cyan:'#e6e6e6',red:'#fb4d6d',amber:'#8f8f8f',vio:'#c4c4c4',white:'#ffffff',darkred:'#b8142f',orange:'#ff8a3d',yellow:'#f2c94c',green:'#3ddc84',darkgreen:'#1f9a52',lightblue:'#6cc4ff',blue:'#3d7bff',darkblue:'#3a55d0',purple:'#a46bff',pink:'#ff5fae'};
var COLNAME={white:'Weiß',cyan:'Hellgrau',vio:'Silber',amber:'Mittelgrau',red:'Rot',darkred:'Dunkelrot',orange:'Orange',yellow:'Gelb',green:'Grün',darkgreen:'Dunkelgrün',lightblue:'Hellblau',blue:'Blau',darkblue:'Dunkelblau',purple:'Lila',pink:'Pink'};
(function(){var st=document.createElement('style');st.textContent=Object.keys(COLHEX).filter(function(k){return ['cyan','red','amber','vio'].indexOf(k)<0}).map(function(k){return '.chip.'+k+'{color:'+COLHEX[k]+';background:'+COLHEX[k]+'1f}'}).join('');document.head.appendChild(st)})();
var CFG={ranks:['Schatten-Meister','Schatten','Adjutant','Informant','Zielperson'],
  states:[{name:'Republik',color:'cyan',threat:false},{name:'KUS',color:'red',threat:true},{name:'Neutral',color:'amber',threat:false},{name:'Dunkle Machtpräsenz',color:'vio',threat:true}],
  rtypes:['Report','Order','Dokument']};
function stObj(n){for(var i=0;i<CFG.states.length;i++)if(CFG.states[i].name===n)return CFG.states[i];return null}
function stCol(n){var o=stObj(n);return o?COLHEX[o.color]||'#909090':'#909090'}
function stChip(n){var o=stObj(n);return o?o.color:'amber'}
function stNames(){return CFG.states.map(function(x){return x.name})}
function isThreat(n){var o=stObj(n);return !!(o&&o.threat)}
function firstThreat(){for(var i=0;i<CFG.states.length;i++)if(CFG.states[i].threat)return CFG.states[i].name;return CFG.states[0].name}
function defState(){var a=stObj('Neutral');if(a)return a.name;for(var i=0;i<CFG.states.length;i++)if(!CFG.states[i].threat)return CFG.states[i].name;return CFG.states[0].name}
function tagCls(t){return String(t).toLowerCase().replace(/[^a-z0-9]/g,'')}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function clone(o){return JSON.parse(JSON.stringify(o))}
function num(v,d){v=+v;return isFinite(v)?v:d}

/* ---------- Einzelrechte ---------- */
var PL=[['tasks','Aufgaben','Aufgaben an Konten zuweisen'],['persons','Personen','Personen anlegen, ändern, entfernen'],['files','Akten','Akten bei Personen schreiben'],['reports','Berichte','Berichte schreiben und Anhänge hinzufügen'],['opsStart','Op. starten','Operationen starten'],['opsManage','Op. steuern','Operationen vorantreiben, umbenennen, Sichtbarkeit, abbrechen, archivieren'],['map','Karte','Galaxis Karte bearbeiten'],['others','Fremde Inhalte','Fremde Berichte, Akten und Anhänge ändern, deklassifizieren'],['config','Anpassung','Ränge, Labels und Berichtsarten ändern'],['lockdown','Notfall','UMBRA auslösen/beenden; bleibt bei UMBRA freigeschaltet'],['open','Offen lesen','Berichte der Stufe Offen lesen'],['intern','Intern lesen','Berichte der Stufe Intern lesen'],['secret','Vertraulich lesen','Berichte der Stufen Vertraulich und Geheim lesen'],['logs','Logs','Protokoll sehen: wer hat wann was gemacht'],['accounts','Konten','Konten anlegen, Gruppe zuweisen, Passwort zurücksetzen, löschen (nur mit Gruppen, deren Rechte man selbst hat)'],['groups','Gruppen','Gruppen und Rechte verwalten (nur Rechte, die man selbst hat)'],['ris','RIS Kooperation','Reiter „RIS Kooperation“ sehen und Berichte für „Wachen“ schreiben'],['archive','Archiv','Im Archiv Machtfähigkeiten und Aufgaben eintragen (lesen dürfen alle)'],['mark','Beschatten / KoS','Personen auf Beschattung oder KoS setzen und aufheben, Aufträge dazu schreiben'],['guards','Wachen Register','Reiter „Wachen Register“ sehen, Prüfungen an Personalakten der Konten anhängen']];
var WRITE_P={persons:1,files:1,reports:1,opsStart:1},MANAGE_P={opsManage:1,map:1,others:1,config:1,lockdown:1};
function P(k){if(S.hosted&&H.user)return !!(H.user.perms&&H.user.perms[k]);return WRITE_P[k]?!!S.canWrite:MANAGE_P[k]?!!S.canMap:false}

/* ---------- Sichtbarkeit nach Gruppen ---------- */
var GROUPS=[];
function gLabel(k){for(var i=0;i<GROUPS.length;i++)if(GROUPS[i].key===k)return GROUPS[i].label;return k}
function visText(g){return g&&g.length?'Nur: '+g.map(gLabel).join(', '):''}
function visChip(g,extra){return g&&g.length?' <span class="chip amber" style="'+(extra||'')+'" title="Nur diese Gruppen sehen den Eintrag">'+esc(visText(g))+'</span>':''}
function visPicker(pref,g){
  if(!S.hosted||!GROUPS.length)return '';
  var lim=!!(g&&g.length);
  return '<fieldset class="vis" data-vis="'+pref+'"><legend>SICHTBAR FÜR</legend>'+
   '<label><input type="checkbox" class="visall"'+(lim?'':' checked')+'> Alle Gruppen</label>'+
   GROUPS.map(function(x){var o=x.key==='owner';return '<label><input type="checkbox" class="visg" value="'+esc(x.key)+'"'+((o||!lim||g.indexOf(x.key)>=0)?' checked':'')+((o||!lim)?' disabled':'')+'> '+esc(x.label)+(o?' (immer)':'')+'</label>'}).join('')+
   '<span class="muted" style="font-size:11px">„Alle Gruppen“ abwählen, dann die Gruppen abhaken, die diesen Eintrag nicht lesen dürfen.</span></fieldset>';
}
function readVis(pref){
  var f=document.querySelector('[data-vis="'+pref+'"]');if(!f)return undefined;
  if($('.visall',f).checked)return [];
  var g=$$('.visg',f).filter(function(i){return i.checked&&i.value!=='owner'}).map(function(i){return i.value});
  return g.length?g:['owner'];
}
document.addEventListener('change',function(e){
  if(!e.target.classList||!e.target.classList.contains('visall'))return;var f=e.target.closest('[data-vis]');
  $$('.visg',f).forEach(function(i){if(i.value==='owner')return;i.disabled=e.target.checked;if(e.target.checked)i.checked=true});
});

/* ---------- Standarddaten (Anzeige ohne Datenbank und Vorlage zum Befüllen) ---------- */
var DEF_PERSONS=[];
var DEF_NODES=[
 {k:'n0',id:"Coruscant",x:0.471,y:0.261,s:"Republik",i:"Hauptstadt der Republik mit Galaktischem Senat und Jedi-Tempel. Sitz von Kanzler Palpatine."},
 {k:'n1',id:"Corellia",x:0.445,y:0.545,s:"Republik",i:"Industriewelt der Corellianischen Werften (CEC). Wichtiger Knoten der Corellianischen Handelsroute."},
 {k:'n2',id:"Alderaan",x:0.392,y:0.377,s:"Republik",i:"Friedliche Kernwelt unter Senator Bail Organa. Loyales Mitglied der Republik."},
 {k:'n3',id:"Kuat",x:0.478,y:0.41,s:"Republik",i:"Heimat der Kuat-Triebwerkswerften. Baut Großkampfschiffe für die Republikanische Flotte."},
 {k:'n4',id:"Chandrila",x:0.3,y:0.282,s:"Republik",i:"Gründungswelt der Republik in den Kernwelten. Politisch einflussreich, kaum Kriegsschäden."},
 {k:'n5',id:"Fondor",x:0.367,y:0.644,s:"Republik",i:"Werftwelt mit großen Orbitalwerften. Liefert Raumschiffe an die Republik."},
 {k:'n6',id:"Brentaal IV",x:0.283,y:0.421,s:"Republik",i:"Handelsknoten an der Hydianischen Handelsstraße und Kreuzung wichtiger Routen."},
 {k:'n7',id:"Naboo",x:0.552,y:0.819,s:"Republik",i:"Ruhige Welt der Gungans und Menschen, Heimat von Padmé Amidala. Mitglied der Republik, schon einmal besetzt."},
 {k:'n8',id:"Eriadu",x:0.435,y:0.91,s:"Republik",i:"Handelszentrum der Äußeren Randgebiete. Mächtige Sektorverwaltung unter Gouverneur Tarkin."},
 {k:'n9',id:"Christophsis",x:0.64,y:0.809,s:"Republik",i:"Kristallstadt-Welt. Schauplatz der Schlacht von Christophsis, die die Republik gegen die Separatisten hielt."},
 {k:'n10',id:"Ryloth",x:0.738,y:0.907,s:"Republik",i:"Heimat der Twi'lek. Nach der Schlacht von Ryloth von den Separatisten befreit."},
 {k:'n11',id:"Kamino",x:0.844,y:0.646,s:"Republik",i:"Ozeanwelt in den Unbekannten Regionen. Klonfabriken der Republik. Streng geheim."},
 {k:'n12',id:"Rishi",x:0.89,y:0.766,s:"Republik",i:"Mond mit Republikanischem Funkposten. Überwachungsstation der Klonarmee."},
 {k:'n13',id:"Mon Cala",x:0.938,y:0.176,s:"Republik",i:"Heimat der Mon Calamari und Quarren. Nach dem Befreiungskampf Verbündeter der Republik."},
 {k:'n14',id:"Kashyyyk",x:0.649,y:0.316,s:"Republik",i:"Waldwelt der Wookiees und Sitz von Yoda im Kampf gegen die Separatisten. Wichtiger Verbündeter."},
 {k:'n15',id:"Felucia",x:0.75,y:0.218,s:"Republik",i:"Dschungelplanet der Machtbegabten Wesen. Republik und Separatisten kämpften hier um die Kontrolle."},
 {k:'n16',id:"Bothawui",x:0.739,y:0.575,s:"Republik",i:"Heimat der Bothaner und ihres Spionagenetzes. Wichtige Informationsquelle der Republik."},
 {k:'n17',id:"Kessel",x:0.878,y:0.406,s:"Neutral",i:"Gewürzmine und Gefängnisplanet unter Hutten-Einfluss. Wenig Interesse an der Republik."},
 {k:'n18',id:"Tatooine",x:0.687,y:0.689,s:"Neutral",i:"Wüstenwelt im Gebiet der Hutten. Keine Republikpräsenz, Sklaverei erlaubt."},
 {k:'n19',id:"Nal Hutta",x:0.818,y:0.51,s:"Neutral",i:"Hauptwelt der Hutten, Zentrum des organisierten Verbrechens. Neutral im Krieg."},
 {k:'n20',id:"Teth",x:0.938,y:0.529,s:"Neutral",i:"Hutten-Welt mit Jabbas Zuflucht. Schauplatz der Rettung von Rotta dem Hutten."},
 {k:'n21',id:"Florrum",x:0.74,y:0.07,s:"Neutral",i:"Piratenbasis von Hondo Ohnaka. Kontrolliert von Piraten, weder Republik noch Separatisten."},
 {k:'n22',id:"Ord Mantell",x:0.384,y:0.236,s:"Neutral",i:"Handelshafen mit lockerem Gesetz. Zuflucht für Kopfgeldjäger und Schmuggler."},
 {k:'n23',id:"Mandalore",x:0.575,y:0.235,s:"Neutral",i:"Heimat der Mandalorianer unter Herzogin Satine Kryze. Erklärte Neutralität im Krieg."},
 {k:'n24',id:"Ilum",x:0.062,y:0.235,s:"Neutral",i:"Eiswelt der Kristallhöhlen, auf der Jedi-Padawane ihre Lichtschwerter bauen."},
 {k:'n25',id:"Onderon",x:0.564,y:0.376,s:"Neutral",i:"Welt im Chaos. Aufstand gegen König Dendup unter Jedi-Hilfe, stark umkämpft."},
 {k:'n26',id:"Dathomir",x:0.544,y:0.103,s:"Dunkle Machtpräsenz",i:"Heimat der Nachtschwestern. Starke Verbindung zur Dunklen Seite der Macht."},
 {k:'n27',id:"Geonosis",x:0.772,y:0.728,s:"KUS",i:"Droidenfabrik-Welt. Hier fiel der erste Schuss der Klonkriege. Von den Separatisten genutzt."},
 {k:'n28',id:"Raxus",x:0.822,y:0.124,s:"KUS",i:"Hauptstadt der Separatisten und Sitz des Rats der Konföderation Unabhängiger Systeme."},
 {k:'n29',id:"Serenno",x:0.637,y:0.115,s:"KUS",i:"Heimat von Graf Dooku und der Adelsfamilie. Politisch Teil der Konföderation."},
 {k:'n30',id:"Umbara",x:0.632,y:0.468,s:"KUS",i:"Dunkle Welt der Umbaraner. Von den Separatisten unterstützt, später Schlachtfeld."},
 {k:'n31',id:"Mygeeto",x:0.246,y:0.17,s:"KUS",i:"Eisplanet und Sitz des Intergalaktischen Bankenclans. Befindet sich in separatistischer Hand."},
 {k:'n32',id:"Cato Neimoidia",x:0.536,y:0.518,s:"KUS",i:"Handelsföderationswelt der Neimoidianer mit Brückenstädten. Wichtiger Separatistenknoten."},
 {k:'n33',id:"Utapau",x:0.519,y:0.95,s:"KUS",i:"Sinkloch-Planet mit separatistischer Befehlszentrale. Versteck von General Grievous."},
 {k:'n34',id:"Sullust",x:0.444,y:0.769,s:"KUS",i:"Vulkanwelt von SoroSuub. Industrielle Macht, die sich den Separatisten angeschlossen hat."},
 {k:'n35',id:"Mustafar",x:0.349,y:0.95,s:"KUS",i:"Vulkanplanet am Rand. Sitz des Rats der Separatisten, mit Bergbau und Schmelzanlagen."},
 {k:'n36',id:"Muunilinst",x:0.292,y:0.05,s:"KUS",i:"Heimat der Muun und des Bankenclans. Finanzzentrum der Separatisten."},
 {k:'n37',id:"Skako Minor",x:0.354,y:0.505,s:"KUS",i:"Gasplanet mit der Stadt Purkoll. Heimat von Wat Tambor und Sitz der Techno-Union, auf Seiten der Separatisten."},
 {k:'n38',id:"Scipio",x:0.376,y:0.094,s:"KUS",i:"Hauptwelt des Bankenclans. Finanzielle Basis der Separatisten."},
 {k:'n39',id:"Hypori",x:0.818,y:0.849,s:"KUS",i:"Droidenfabrik-Welt der Separatisten. Schauplatz der Schlacht von Hypori."}
];
var DEF_EDGES=[["n0","n22"],["n0","n3"],["n1","n3"],["n1","n32"],["n1","n5"],["n10","n39"],["n10","n9"],["n11","n12"],["n11","n20"],["n11","n27"],["n12","n39"],["n13","n17"],["n13","n28"],["n14","n23"],["n14","n25"],["n14","n30"],["n15","n21"],["n15","n28"],["n16","n18"],["n16","n19"],["n17","n19"],["n17","n20"],["n18","n27"],["n18","n9"],["n2","n22"],["n2","n3"],["n2","n37"],["n21","n28"],["n21","n29"],["n22","n38"],["n23","n25"],["n23","n26"],["n23","n29"],["n24","n31"],["n25","n3"],["n25","n30"],["n26","n29"],["n27","n39"],["n3","n32"],["n31","n36"],["n31","n4"],["n33","n7"],["n33","n8"],["n34","n35"],["n34","n5"],["n34","n8"],["n35","n8"],["n36","n38"],["n37","n5"],["n37","n6"],["n4","n6"],["n7","n9"]];
var DEF_MAP={nodes:DEF_NODES,edges:DEF_EDGES};

var CLASSES=['Offen','Intern','Vertraulich','Geheim'];
var ops=[];
var ticks=[];

/* ---------- State ---------- */
var S={editP:null,cfgDraft:null,opDraft:null,opEdit:null,reports:[],repEdit:null,confirmRep:null,alarm:false,phase:0,view:'dashboard',selP:null,selN:null,rep:null,tab:'Alle',
  persons:DEF_PERSONS.map(function(p,i){var o=clone(p);o.id='d'+i;return o}),
  map:clone(DEF_MAP),draft:null,editing:false,tool:'select',dirty:false,linkFrom:null,hovN:null,
  add:false,db:null,canWrite:false,canMap:false,role:'Nur Lesen',who:'Schatten',confirmDel:null,confirmNode:false,confirmDisc:false,loaded:false};
function mapData(){return S.editing&&S.draft?S.draft:S.map}
function find(id){for(var i=0;i<S.persons.length;i++)if(S.persons[i].id===id)return S.persons[i];return null}

/* ---------- Toasts ---------- */
function toast(msg,kind){
  var t=document.createElement('div');t.className='toast '+(kind||'');t.textContent=msg;$('#toasts').appendChild(t);
  setTimeout(function(){t.style.transition='opacity .4s';t.style.opacity='0';setTimeout(function(){t.remove()},450)},3600);
}
function writeErr(e){
  if(e&&(e.code==='invalid_argument'||e.code==='revoked')){S.canWrite=false;S.canMap=false;if(S.editing)leaveEdit();applyRights();toast('Dir fehlen die Rechte für diese Änderung. Nichts wurde gespeichert.','red')}
  else if(e&&e.code==='quota_exceeded')toast('Speicherlimit erreicht. Entferne zuerst Einträge.','red');
  else if(e&&e.message)toast(e.message,'red');
  else if(e&&e.code==='no_api')toast('Der Server kennt diese Funktion nicht. Lade die neueste server.js ins Repo hoch und warte auf das Deployment.','red');
  else toast('Speichern fehlgeschlagen. Bitte versuche es erneut.','red');
}

/* ---------- Boot ---------- */
(function(){
  var lines=['WÄCHTER-OS 4.3 · KALTSTART','> Prüfe Tarnidentität ............ OK','> Lade Personenregister .......... OK','> Prüfe Zugriffsrechte ........... OK','> Starte Radar, Sektor 7 ......... OK','> Zugriff wird protokolliert','','Willkommen zurück, Wächter.'];
  var el=$('#bootTxt'),i=0,boot=$('#boot');
  function fin(){boot.classList.add('done')}
  boot.addEventListener('click',fin);
  var nb=false;try{nb=localStorage.getItem('wd_noboot')==='1'}catch(e){}
  if(reduce||nb){fin();return}
  (function step(){ if(i<lines.length){el.textContent+=lines[i++]+'\n';setTimeout(step,200)}else setTimeout(fin,500)})();
})();

/* ---------- Sternenfeld ---------- */
var stars=[],sc=$('#stars'),sx=sc.getContext('2d'),mx=0,my=0;
function sizeStars(){var d=Math.min(window.devicePixelRatio||1,2);sc.width=innerWidth*d;sc.height=innerHeight*d;sx.setTransform(d,0,0,d,0,0);
  stars=[];var n=Math.round(innerWidth*innerHeight/9000);for(var i=0;i<n;i++)stars.push({x:Math.random()*innerWidth,y:Math.random()*innerHeight,z:rnd(.2,1),p:rnd(0,6.28)})}
sizeStars();
addEventListener('resize',sizeStars);
addEventListener('pointermove',function(e){mx=(e.clientX/innerWidth-.5);my=(e.clientY/innerHeight-.5)});
function drawStars(t){
  sx.clearRect(0,0,innerWidth,innerHeight);
  for(var i=0;i<stars.length;i++){var s=stars[i];
    var x=s.x-mx*24*s.z,y=s.y-my*24*s.z,a=.25+.55*s.z*(.6+.4*Math.sin(t*.001*s.z*3+s.p));
    sx.fillStyle=(S.alarm&&s.z>.85)?'rgba(251,77,109,'+a+')':'rgba(226,226,226,'+a+')';
    sx.fillRect(x,y,s.z*1.8,s.z*1.8)}
}

/* ---------- Canvas-Registry ---------- */
var cv=[];
function reg(id,view,draw){var el=document.getElementById(id);var o={el:el,view:view,draw:draw,ctx:el.getContext('2d'),w:0,h:0};cv.push(o);return o}
function fit(o){
  var r=o.el.getBoundingClientRect();if(!r.width||!r.height)return false;
  var d=Math.min(window.devicePixelRatio||1,2),W=Math.round(r.width*d),H=Math.round(r.height*d);
  if(o.el.width!==W||o.el.height!==H){o.el.width=W;o.el.height=H}
  o.ctx.setTransform(d,0,0,d,0,0);o.w=r.width;o.h=r.height;return true;
}

/* Radar */
var blips=[{a:.6,d:.62,s:0},{a:2.3,d:.45,s:1},{a:3.4,d:.78,s:2},{a:4.4,d:.5,s:0},{a:5.5,d:.72,s:1}];
var extra=[{a:1.2,d:.85,s:1},{a:2.9,d:.35,s:1},{a:4.9,d:.9,s:1},{a:.1,d:.4,s:1}];
function drawRadar(o,t){
  var c=o.ctx,w=o.w,h=o.h,cx=w/2,cy=h/2,R=Math.min(w,h)/2-2;
  c.clearRect(0,0,w,h);
  var g=c.createRadialGradient(cx,cy,0,cx,cy,R);g.addColorStop(0,'#0c0c0c');g.addColorStop(1,'#000000');
  c.fillStyle=g;c.beginPath();c.arc(cx,cy,R,0,6.283);c.fill();
  var acc=S.alarm?'251,77,109':'190,190,190';
  c.strokeStyle='rgba('+acc+',.35)';c.lineWidth=1;
  for(var i=1;i<=4;i++){c.beginPath();c.arc(cx,cy,R*i/4,0,6.283);c.stroke()}
  c.beginPath();c.moveTo(cx-R,cy);c.lineTo(cx+R,cy);c.moveTo(cx,cy-R);c.lineTo(cx,cy+R);c.stroke();
  var sw=(t*.0014)%6.283;
  for(var k=0;k<40;k++){var a0=sw-k*.025;c.strokeStyle='rgba(230,230,230,'+(.5*(1-k/40))+')';c.lineWidth=2;c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+Math.cos(a0)*R,cy+Math.sin(a0)*R);c.stroke()}
  var list=S.alarm?blips.concat(extra):blips;
  list.forEach(function(b){
    var diff=((sw-b.a)%6.283+6.283)%6.283,br=Math.max(.25,1-diff/6.283*1.2);
    var x=cx+Math.cos(b.a)*R*b.d,y=cy+Math.sin(b.a)*R*b.d;
    var bc=stCol(stNames()[b.s]||stNames()[0]);c.fillStyle=bc;c.globalAlpha=br;c.shadowColor=bc;c.shadowBlur=12;c.beginPath();c.arc(x,y,4.5,0,6.283);c.fill();c.shadowBlur=0;c.globalAlpha=1});
  c.fillStyle='#fff';c.beginPath();c.arc(cx,cy,3,0,6.283);c.fill();
  c.strokeStyle='rgba('+acc+',.8)';c.lineWidth=1.5;c.beginPath();c.arc(cx,cy,R,0,6.283);c.stroke();
}
reg('radar','dashboard',drawRadar);

/* Karte */
var mapHit=[],Z={z:1,x:0,y:0};
function zClamp(w,h){Z.z=Math.min(8,Math.max(.25,Z.z));var W=w*Z.z,H2=h*Z.z;
  if(Z.z>=1){Z.x=Math.min(0,Math.max(w-W,Z.x));Z.y=Math.min(0,Math.max(h-H2,Z.y))}
  else{Z.x=Math.min(w,Math.max(-W*2.5,Z.x));Z.y=Math.min(h,Math.max(-H2*2.5,Z.y))}}
function drawMap(o,t){
  var m=mapData(),c=o.ctx,w=o.w,h=o.h;c.clearRect(0,0,w,h);
  c.strokeStyle='rgba(90,90,90,.25)';c.lineWidth=1;
  zClamp(w,h);var gs=40*Z.z;if(gs<14)gs*=4;else if(gs<24)gs*=2;var gx=((Z.x%gs)+gs)%gs,gy=((Z.y%gs)+gs)%gs;
  for(var x=gx;x<w;x+=gs){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke()}
  for(var y=gy;y<h;y+=gs){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke()}
  if(Z.z<1||Z.x!==0||Z.y!==0){c.strokeStyle='rgba(150,150,150,.35)';c.setLineDash([2,6]);c.strokeRect(Z.x,Z.y,w*Z.z,h*Z.z);c.setLineDash([])}
  var by={};m.nodes.forEach(function(n){by[n.k]=n});
  var px=function(n){return {x:(16+n.x*(w-32))*Z.z+Z.x,y:(24+n.y*(h-48))*Z.z+Z.y}};
  c.setLineDash([5,7]);c.lineDashOffset=-(t*.02)%12;c.lineWidth=1.2;
  m.edges.forEach(function(e){var A=by[e[0]],B=by[e[1]];if(!A||!B)return;var a=px(A),b=px(B);
    var hot=S.selN&&(e[0]===S.selN||e[1]===S.selN);
    c.strokeStyle=hot?'rgba(230,230,230,.9)':'rgba(190,190,190,.4)';c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke()});
  c.setLineDash([]);
  mapHit=[];
  m.nodes.forEach(function(n,i){
    var p=px(n),col=stCol(n.s)||'#909090',sel=S.selN===n.k,hov=S.hovN===n.k;
    if(p.x<-20||p.x>w+20||p.y<-20||p.y>h+20)return;
    mapHit.push({x:p.x,y:p.y,k:n.k});
    var pulse=4+2*Math.sin(t*.003+i);
    c.shadowColor=col;c.shadowBlur=sel||hov?24:12;c.fillStyle=col;c.beginPath();c.arc(p.x,p.y,sel?9:6.5,0,6.283);c.fill();c.shadowBlur=0;
    c.strokeStyle=col;c.globalAlpha=.4;c.lineWidth=1;c.beginPath();c.arc(p.x,p.y,(sel?9:6.5)+pulse,0,6.283);c.stroke();c.globalAlpha=1;
    if(sel){c.strokeStyle=S.linkFrom===n.k?'#909090':'#fff';c.lineWidth=1.5;c.beginPath();c.arc(p.x,p.y,16,0,6.283);c.stroke()}
    c.fillStyle=sel||hov?'#fff':'#d0d0d0';c.font=(sel?'600 ':'')+'12px Chakra Petch, sans-serif';
    var label=String(n.id||''),tw=c.measureText(label).width,tx=Math.min(Math.max(p.x-tw/2,4),w-tw-4);
    c.fillText(label,tx,p.y+(p.y>h-40?-16:24));
  });
  if(Math.abs(Z.z-1)>.001){c.fillStyle='#909090';c.font='10px JetBrains Mono, monospace';c.fillText('ZOOM '+Z.z.toFixed(1)+'× · Doppelklick = zurücksetzen',10,h-10)}
  if(S.editing){c.fillStyle='#909090';c.font='10px JetBrains Mono, monospace';c.fillText('BEARBEITUNGSMODUS'+(S.dirty?' · UNGESPEICHERT':''),10,16)}
}
var mapO=reg('map','karte',drawMap);

var last=0;
function loop(t){
  if(!reduce||t-last>500){drawStars(t);cv.forEach(function(o){if(S.view===o.view&&fit(o))o.draw(o,t)});last=t}
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/* ---------- Rechte ---------- */
function applyRights(){
  $('#whoPill').textContent=S.hosted?(S.whoName||S.who)+(S.sid?' · '+S.sid:''):'Schatten '+S.who;
  $('#rolePill').textContent='Zugriff: '+S.role;
  var risOnly=!!(S.hosted&&H.user&&H.user.ris);
  $('#navRis').hidden=!(S.hosted&&H.user&&(risOnly||P('ris')));if(S.view==='ris'&&$('#navRis').hidden)go('dashboard');
  $$('#nav button').forEach(function(b){if(risOnly&&b.dataset.nav!=='ris'&&b.id!=='navKonto'&&b.id!=='navPref')b.hidden=true});
  $('#navGuards').hidden=!(S.hosted&&H.user&&!risOnly&&H.user.perms&&H.user.perms.guards);$('#navRec').hidden=!(S.hosted&&H.user&&!risOnly&&H.user.rc);if(S.view==='rekrut'&&$('#navRec').hidden)go('dashboard');$('#searchBtn').hidden=!(S.hosted&&H.user&&!risOnly);$('#quickBtn').hidden=$('#searchBtn').hidden;if(S.view==='wachen'&&$('#navGuards').hidden)go('dashboard');
  $('#navTasks').hidden=!(S.hosted&&H.user&&!risOnly);if(S.view==='aufgaben'&&$('#navTasks').hidden)go('dashboard');
  $('#navInv').hidden=!(S.hosted&&H.user&&H.user.inv);if(S.view==='ermittler'&&$('#navInv').hidden)go('dashboard');
  $('#navLogs').hidden=!(S.hosted&&P('logs'));if(S.view==='logs'&&!(S.hosted&&P('logs')))go('dashboard');
  $('#addP').hidden=!P('persons');$('#rNew').hidden=!P('reports');
  syncMap();renderCards();renderRegister();renderReports();renderDash();
}

function fillSelects(){
  var fs=$('#fs'),v=fs.value;
  fs.innerHTML='<option value="">Alle</option>'+stNames().map(function(n){return '<option>'+esc(n)+'</option>'}).join('');
  if(stNames().indexOf(v)>=0)fs.value=v;
  $('#legend').innerHTML=CFG.states.map(function(x){return '<span><i style="background:'+COLHEX[x.color]+'"></i>'+esc(x.name).toUpperCase()+'</span>'}).join('');
}
function applyConfig(c){
  if(!c||!c.states||!c.ranks||!c.rtypes)return;
  CFG={ranks:c.ranks.slice(),states:c.states.map(function(x){return {name:x.name,color:x.color,threat:!!x.threat}}),rtypes:c.rtypes.slice()};
  fillSelects();
}
/* ---------- Dashboard ---------- */
function renderGauges(){
  var P=S.persons,N=S.map.nodes,pc=function(a,b){return b?Math.round(a*100/b):0};
  var dark=P.filter(function(p){return isThreat(p.s)}).length,dn=N.filter(function(n){return isThreat(n.s)}).length;
  var avg=P.length?Math.round(P.reduce(function(a,p){return a+num(p.p,0)},0)/P.length):0;
  var act=ops.filter(function(o){return o.p<100}),prog=act.length?Math.round(act.reduce(function(a,o){return a+o.p},0)/act.length):0;
  var g=[
   {l:'Bedrohungen im Register',v:pc(dark,P.length),c:'#fb4d6d',c2:'#7f1d3a',txt:dark+' von '+P.length},
   {l:'Bedrohte Systeme auf der Karte',v:pc(dn,N.length),c:'#b0b0b0',c2:'#454545',txt:dn+' von '+N.length},
   {l:'Ø Gefahrenlevel im Register',v:avg,c:'#c2c2c2',c2:'#595959',txt:P.length?String(avg):'keine Daten'},
   {l:'Ø Fortschritt laufender Operationen',v:prog,c:'#909090',c2:'#4a4a4a',txt:act.length?prog+' %':'keine Operation'}];
  $('#gauges').innerHTML=g.map(function(x){return '<div class="gauge"><div class="l"><span>'+x.l+'</span><b style="color:'+x.c+'">'+(x.txt||x.v+' %')+'</b></div><div class="bar"><i style="width:'+x.v+'%;background:linear-gradient(90deg,'+x.c2+','+x.c+');box-shadow:0 0 14px '+x.c+'"></i></div></div>'}).join('');
}
function renderCards(){
  if(typeof renderTick==='function')renderTick();renderGauges();
  var active=ops.filter(function(o){return o.p<100}).length;
  var cs=[
   {t:'PERSONENREGISTER',c:'SR-PR-01',n:[[String(S.persons.length),'Akten im Register']],d:'Personen- und Machtsensitiven-Datenbank',g:'Register öffnen',v:'register'},
   {t:'BERICHTE',c:'SR-BE-02',n:CFG.rtypes.slice(0,3).map(function(t){return [String(S.reports.filter(function(r){return r.t===t}).length),t]}),d:CFG.rtypes.join(' · '),g:'Berichte lesen',v:'berichte'},
   {t:'OPERATIONEN',c:'SR-OP-03',n:[[String(active),'aktive Operationen']],d:'Laufende und archivierte Operationen',g:'Operationen verwalten',v:'ops'},
   {t:'SCHATTENKARTE',c:'SR-KA-04',n:[[String(S.map.nodes.length),'Systeme im Blick']],d:'Bekannte Systeme der Klonkriege',g:'Karte öffnen',v:'karte'},
   {t:'BESCHATTUNG',c:'SR-BS-05',n:[[String(S.persons.filter(function(p){return p.watch}).length),'beschattete Personen'],[String(S.persons.filter(function(p){return p.kos}).length),'KoS-Personen']],d:'Personen unter Beobachtung',g:'Register öffnen',v:'register'},
   {t:'ZUGRIFF',c:'SR-ZG-06',n:[[S.role,'deine Rolle']],d:'Personen: '+(P('persons')?'bearbeiten':'nur lesen')+' · Karte: '+(P('map')?'bearbeiten':'nur lesen'),g:S.hosted?'Rechte vergibt die Schatten Leitung unter Konto':'Rechte vergibt der Owner über Teilen',v:null}];
  $('#cards').innerHTML=cs.map(function(c){
    var tag=c.v?'button':'div',attr=c.v?' data-go="'+c.v+'"':'',cls=c.v?'card':'card static';
    return '<'+tag+' class="'+cls+'"'+attr+'><div class="top"><b>'+c.t+'</b><span>'+c.c+'</span></div><div style="display:flex;flex-wrap:wrap;gap:4px 22px">'+
      c.n.map(function(n){return '<div><div class="n">'+esc(n[0])+'</div><div class="muted" style="font-size:12px">'+n[1]+'</div></div>'}).join('')+
      '</div><div class="d">'+c.d+'</div><div class="go"><span>'+c.g+'</span><span>'+(c.v?'›':'')+'</span></div></'+tag+'>'}).join('');
}
function renderDash(){
  $('#dashDocs').innerHTML=S.reports.length?S.reports.slice(0,5).map(function(d){return docItem(d,d.id)}).join(''):'<p class="muted" style="padding:14px">Noch keine Berichte vorhanden.</p>';
  renderOpsMini();
}
var OPH=['Planung','Mitglieder Sammlung','Briefing','Durchführung','Abgeschlossen'];
function opPh(o){return Math.max(0,Math.min(4,Math.floor((Number(o.p)||0)/25)))}
function renderOpsMini(){
  $('#dashOps').innerHTML=ops.map(function(o){var col=o.p>=100?'#a4a4a4':(o.p>80?'#b0b0b0':(o.p>50?'#c2c2c2':'#909090'));
    return '<div class="item"><div class="r1"><span class="ti">'+esc(o.n)+'</span><span class="mono" style="font-size:11px;color:'+col+'">'+Math.min(o.p,100)+'%</span></div><div class="bar" style="height:6px"><i style="width:'+Math.min(o.p,100)+'%;background:'+col+';box-shadow:0 0 12px '+col+'"></i></div><div class="by">'+esc(OPH[opPh(o)])+' · '+esc(o.c)+' · '+esc(o.loc)+'</div></div>'}).join('')||'<div class="muted">Keine Operationen aktiv.</div>';
}

/* ---------- Einstellungen (pro Konto) ---------- */
var NAVK=[['dashboard','Dashboard'],['register','Personenregister'],['berichte','Berichte'],['karte','Galaxis Karte'],['ops','Operationen'],['auftraege','Aktive Aufträge'],['archiv','Archiv'],['wachen','Wachen Register'],['rekrut','Rekrutierung'],['ris','RIS Kooperation'],['ermittler','Jedi Ermittler'],['logs','Logs'],['konto','Konto'],['aufgaben','Aufgaben']];
var ACC=[['#c4c4c4','Grau (Standard)'],['#5aa0ff','Blau'],['#4dd6e6','Türkis'],['#5fd38d','Grün'],['#e0b84a','Gold'],['#ff8a3d','Orange'],['#b57cff','Violett'],['#ff6f9f','Rosa']];
var PREF={};
function prefDefault(){return {accent:'',density:'normal',nav:[],hide:[],theme:'dark',bg:'',font:'display',radius:'normal',scale:100,contrast:'normal',stars:true,ticker:true,scan:true,calm:false,noboot:false,wide:false,start:''}}
PREF=prefDefault();
function applyPrefs(p){
  PREF=Object.assign(prefDefault(),p||{});if(!Array.isArray(PREF.nav))PREF.nav=[];if(!Array.isArray(PREF.hide))PREF.hide=[];
  var st=$('#prefStyle');if(!st){st=document.createElement('style');st.id='prefStyle';document.head.appendChild(st)}
  var c=/^#[0-9a-f]{6}$/i.test(PREF.accent)?PREF.accent:'',bgc=/^#[0-9a-f]{6}$/i.test(PREF.bg)?PREF.bg:'',css='';
  if(c){var r=parseInt(c.slice(1,3),16),g=parseInt(c.slice(3,5),16),b=parseInt(c.slice(5,7),16);
    css+=':root:not(.alarm){--acc:'+c+';--acc-d:rgb('+Math.round(r*.45)+','+Math.round(g*.45)+','+Math.round(b*.45)+');--acc-glow:rgba('+r+','+g+','+b+',.28);--cyan:color-mix(in srgb,'+c+' 55%,#fff);--line:color-mix(in srgb,'+c+' 16%,#1a1a1a);--line2:color-mix(in srgb,'+c+' 38%,#2a2a2a)}'+
     'html{accent-color:'+c+'}.eyebrow,.cls{color:'+c+'}.nav button:hover,.nav button[aria-current=page]{background:rgba('+r+','+g+','+b+',.16)}'+
     '.btn:not(.danger):not(.ghost){background:rgba('+r+','+g+','+b+',.16);border-color:rgba('+r+','+g+','+b+',.55)}.btn:not(.danger):hover{background:rgba('+r+','+g+','+b+',.32)}'+
     '.panel{border-color:rgba('+r+','+g+','+b+',.22)}h1,h2,h3{text-shadow:0 0 18px rgba('+r+','+g+','+b+',.25)}'}
  if(bgc){var br=parseInt(bgc.slice(1,3),16),bg2=parseInt(bgc.slice(3,5),16),bb=parseInt(bgc.slice(5,7),16),lum=(br*299+bg2*587+bb*114)/1000;
    css+='html{--bg:'+bgc+';--bg2:color-mix(in srgb,'+bgc+' 94%,#fff);--panel:color-mix(in srgb,'+bgc+' 90%,#fff);--panel2:color-mix(in srgb,'+bgc+' 84%,#fff)}html body{background:'+bgc+'}.panel,.status,.loginbox{background:color-mix(in srgb,var(--panel) 90%,transparent)}.side{background:linear-gradient(180deg,color-mix(in srgb,var(--panel2) 92%,transparent),color-mix(in srgb,var(--bg2) 92%,transparent))}.ticker{background:color-mix(in srgb,var(--bg2) 70%,transparent)}.item,.op,.spec{background:color-mix(in srgb,var(--bg) 70%,transparent)}input,select,textarea,.cred code{background:var(--bg)}';
    if(lum>150)css+='html{--fg:#101010;--mute:#444;--dim:#666}';}
  st.textContent=css;
  var hc=document.documentElement.classList,de=document.documentElement;hc.toggle('ui-min',PREF.density==='min');hc.toggle('ui-big',PREF.density==='big');
  if(PREF.theme!=='dark')de.dataset.th=PREF.theme;else delete de.dataset.th;
  if(PREF.font!=='display')de.dataset.ft=PREF.font;else delete de.dataset.ft;
  if(PREF.radius!=='normal')de.dataset.rd=PREF.radius;else delete de.dataset.rd;
  if(PREF.contrast==='high')de.dataset.ct='high';else delete de.dataset.ct;
  hc.toggle('fx-nostars',PREF.stars===false);hc.toggle('fx-noticker',PREF.ticker===false);hc.toggle('fx-noscan',PREF.scan===false);hc.toggle('fx-calm',!!PREF.calm);hc.toggle('fx-wide',!!PREF.wide);
  var zb=(PREF.density==='min'?.92:(PREF.density==='big'?1.15:1))*((+PREF.scale||100)/100);document.body.style.zoom=(Math.abs(zb-1)<.001?'':String(zb));
  if(p){try{if(PREF.noboot)localStorage.setItem('wd_noboot','1');else localStorage.removeItem('wd_noboot')}catch(e){}}
  var nav=$('#nav'),def=NAVK.map(function(k){return k[0]}),order=PREF.nav.filter(function(k){return def.indexOf(k)>=0});
  def.forEach(function(k){if(order.indexOf(k)<0)order.push(k)});
  order.forEach(function(k){var b=nav.querySelector('[data-nav="'+k+'"]');if(b){nav.appendChild(b);b.classList.toggle('navoff',PREF.hide.indexOf(k)>=0&&k!=='konto')}});
  nav.appendChild($('#navPref'));
}
function savePrefs(){
  if(S.hosted&&H.user){api('POST','/api/prefs',PREF).then(function(j){H.user.prefs=j.prefs}).catch(apiErr)}
  else{try{localStorage.setItem('wd_prefs',JSON.stringify(PREF))}catch(e){}}
}
function renderMore(){
  function sel(id,opts,cur){return '<select id="'+id+'">'+opts.map(function(o){return '<option value="'+o[0]+'"'+(cur===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select>'}
  function chk(k,l,inv){return '<label class="prchk"><input type="checkbox" data-pk="'+k+'"'+((inv?!PREF[k]:PREF[k]!==false&&PREF[k])?' checked':'')+'> '+l+'</label>'}
  var starts=[['','Dashboard (Standard)']].concat(NAVK.filter(function(k){var b=$('#nav [data-nav="'+k[0]+'"]');return k[0]!=='dashboard'&&b&&!b.hidden}));
  $('#prMore').innerHTML=
   '<div><h3 style="margin:0 0 8px;font-size:14px">Hintergrundfarbe (frei wählbar)</h3><div class="prrow"><input type="color" id="prBg" value="'+(PREF.bg||'#000000')+'" style="width:56px;height:38px;padding:0"><input type="text" id="prBgHex" maxlength="7" placeholder="#000000" value="'+(PREF.bg||'')+'" style="width:110px;min-height:38px"><button class="btn sm ghost" id="prBgReset">Zurücksetzen</button></div><p class="muted" style="margin:6px 0 0;font-size:12px">Überschreibt die Farbwelt. Alle Flächen, Rahmen und Karten leiten sich davon ab.</p></div>'+
   '<div><h3 style="margin:0 0 8px;font-size:14px">Farbwelt</h3><div class="prrow">'+sel('prTheme',[['dark','Schwarz (Standard)'],['graphite','Graphit'],['navy','Nachtblau']],PREF.theme)+'<label class="prchk" style="border:0;padding:0"><input type="checkbox" data-pk="contrast"'+(PREF.contrast==='high'?' checked':'')+'> Hoher Kontrast</label></div></div>'+
   '<div><h3 style="margin:0 0 8px;font-size:14px">Schrift und Größe</h3><div class="prrow">'+sel('prFont',[['display','Chakra Petch (Standard)'],['system','Systemschrift'],['mono','Monospace']],PREF.font)+'<label class="muted" style="display:flex;gap:8px;align-items:center;font-size:12px">Größe <input type="range" id="prScale" min="80" max="140" step="5" value="'+(PREF.scale||100)+'"> <b id="prScaleV">'+(PREF.scale||100)+'%</b></label></div></div>'+
   '<div><h3 style="margin:0 0 8px;font-size:14px">Ecken</h3><div class="prrow">'+sel('prRadius',[['square','Eckig'],['normal','Normal'],['round','Rund']],PREF.radius)+'</div></div>'+
   '<div><h3 style="margin:0 0 8px;font-size:14px">Effekte und Layout</h3><div style="display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(230px,1fr))">'+chk('stars','Sternenhimmel')+chk('ticker','Laufband oben')+chk('scan','Scanlinien')+chk('calm','Animationen reduzieren')+chk('wide','Volle Breite nutzen')+chk('noboot','Start-Animation überspringen')+'</div></div>'+
   '<div><h3 style="margin:0 0 8px;font-size:14px">Startseite nach der Anmeldung</h3><div class="prrow">'+sel('prStart',starts.map(function(k){return [k[0],k[1]]}),PREF.start||'')+'<button class="btn sm ghost" id="prAllReset">Alle Einstellungen zurücksetzen</button></div></div>';
}
function renderPrefs(){renderMore();
  $('#prCol').innerHTML=ACC.map(function(a){return '<button class="prsw" data-pc="'+a[0]+'" title="'+a[1]+'" aria-label="'+a[1]+'" aria-pressed="'+((PREF.accent||'#c4c4c4')===a[0])+'" style="background:'+a[0]+'"></button>'}).join('')+
    '<span style="flex-basis:100%;height:0"></span><label class="muted" style="display:flex;gap:8px;align-items:center;font-size:12px">Eigene Farbe frei wählen <input type="color" id="prCustom" value="'+(PREF.accent||'#c4c4c4')+'" style="width:56px;height:38px;padding:0"></label><input type="text" id="prAccHex" maxlength="7" placeholder="#c4c4c4" value="'+(PREF.accent||'')+'" style="width:110px;min-height:38px" aria-label="Farbe als Hex-Wert">';
  var DEN=[['min','Minimalistisch','Ruhig und kompakt: kleiner, ohne Sternenhimmel, Laufband, Kürzel und Zierrat.'],['normal','Normal','Die gewohnte Darstellung.'],['big','Groß','Größere Schrift und größere Bedienflächen.']];
  $('#prDen').innerHTML=DEN.map(function(d){return '<label class="prden"><input type="radio" name="prden" value="'+d[0]+'"'+(PREF.density===d[0]?' checked':'')+'><span><b>'+d[1]+'</b><br><span class="muted" style="font-size:12px">'+d[2]+'</span></span></label>'}).join('');
  var def=NAVK.map(function(k){return k[0]}),order=PREF.nav.filter(function(k){return def.indexOf(k)>=0});def.forEach(function(k){if(order.indexOf(k)<0)order.push(k)});
  var lab={};NAVK.forEach(function(k){lab[k[0]]=k[1]});
  var vis=order.filter(function(k){var b=$('#nav [data-nav="'+k+'"]');return b&&!b.hidden});
  $('#prNav').innerHTML=vis.map(function(k,i){return '<div class="prnav" data-k="'+k+'"><label style="display:flex;gap:8px;align-items:center;flex:1"><input type="checkbox" class="prshow"'+(PREF.hide.indexOf(k)<0||k==='konto'?' checked':'')+(k==='konto'?' disabled':'')+'> '+lab[k]+'</label><button class="btn sm ghost" data-pm="up"'+(i===0?' disabled':'')+' aria-label="'+lab[k]+' nach oben">↑</button><button class="btn sm ghost" data-pm="down"'+(i===vis.length-1?' disabled':'')+' aria-label="'+lab[k]+' nach unten">↓</button></div>'}).join('')+'<div class="prnav muted"><span style="flex:1">Einstellungen</span><span style="font-size:12px">immer ganz unten</span></div>';
}
$('#prMore').addEventListener('change',function(e){var t=e.target;
  if(t.id==='prTheme')PREF.theme=t.value;else if(t.id==='prFont')PREF.font=t.value;else if(t.id==='prRadius')PREF.radius=t.value;else if(t.id==='prStart')PREF.start=t.value;
  else if(t.id==='prScale')PREF.scale=+t.value;
  else if(t.dataset&&t.dataset.pk){var k=t.dataset.pk;PREF[k]=k==='contrast'?(t.checked?'high':'normal'):t.checked}
  else return;applyPrefs(PREF);savePrefs()});
$('#prMore').addEventListener('input',function(e){if(e.target.id==='prScale'){$('#prScaleV').textContent=e.target.value+'%';PREF.scale=+e.target.value;applyPrefs(PREF)}});
$('#prMore').addEventListener('input',function(e){if(e.target.id==='prBg'){PREF.bg=e.target.value;applyPrefs(PREF);$('#prBgHex').value=PREF.bg}});
$('#prMore').addEventListener('change',function(e){var t=e.target;if(t.id==='prBg'){PREF.bg=t.value;applyPrefs(PREF);savePrefs();renderPrefs()}
  if(t.id==='prBgHex'){var x=t.value.trim();if(x&&x[0]!=='#')x='#'+x;if(/^#[0-9a-f]{6}$/i.test(x)){PREF.bg=x.toLowerCase();applyPrefs(PREF);savePrefs();renderPrefs()}else toast('Bitte einen Hex-Wert wie #0a0a14 eingeben.','red')}});
$('#prMore').addEventListener('click',function(e){if(e.target.id==='prBgReset'){PREF.bg='';applyPrefs(PREF);savePrefs();renderPrefs();return}if(e.target.id==='prAllReset'){PREF=prefDefault();applyPrefs(PREF);savePrefs();renderPrefs()}});
$('#prCol').addEventListener('click',function(e){var b=e.target.closest('[data-pc]');if(!b)return;PREF.accent=b.dataset.pc==='#c4c4c4'?'':b.dataset.pc;applyPrefs(PREF);savePrefs();renderPrefs()});
$('#prCol').addEventListener('change',function(e){if(e.target.id==='prCustom'){PREF.accent=e.target.value;applyPrefs(PREF);savePrefs();renderPrefs()}
  if(e.target.id==='prAccHex'){var x=e.target.value.trim();if(x&&x[0]!=='#')x='#'+x;if(/^#[0-9a-f]{6}$/i.test(x)){PREF.accent=x.toLowerCase();applyPrefs(PREF);savePrefs();renderPrefs()}else toast('Bitte einen Hex-Wert wie #5aa0ff eingeben.','red')}});
$('#prCol').addEventListener('input',function(e){if(e.target.id==='prCustom'){PREF.accent=e.target.value;applyPrefs(PREF)}});
$('#prDen').addEventListener('change',function(e){if(e.target.name==='prden'){PREF.density=e.target.value;applyPrefs(PREF);savePrefs();renderPrefs()}});
$('#prNav').addEventListener('click',function(e){
  var b=e.target.closest('[data-pm]');if(!b)return;var k=b.closest('[data-k]').dataset.k;
  var def=NAVK.map(function(x){return x[0]}),order=PREF.nav.filter(function(x){return def.indexOf(x)>=0});def.forEach(function(x){if(order.indexOf(x)<0)order.push(x)});
  var vis=order.filter(function(x){var bt=$('#nav [data-nav="'+x+'"]');return bt&&!bt.hidden}),i=vis.indexOf(k),j=b.dataset.pm==='up'?i-1:i+1;if(j<0||j>=vis.length)return;
  var o1=order.indexOf(vis[i]),o2=order.indexOf(vis[j]);var t=order[o1];order[o1]=order[o2];order[o2]=t;PREF.nav=order;applyPrefs(PREF);savePrefs();renderPrefs();
});
$('#prNav').addEventListener('change',function(e){
  if(!e.target.classList.contains('prshow'))return;var k=e.target.closest('[data-k]').dataset.k;
  PREF.hide=PREF.hide.filter(function(x){return x!==k});if(!e.target.checked)PREF.hide.push(k);applyPrefs(PREF);savePrefs();
});
$('#prNavReset').addEventListener('click',function(){PREF.nav=[];PREF.hide=[];applyPrefs(PREF);savePrefs();renderPrefs()});
try{var lp=localStorage.getItem('wd_prefs');if(lp)applyPrefs(JSON.parse(lp))}catch(e){}
/* ---------- Aktive Aufträge ---------- */
var AU={tab:'watch',edit:null};S.orders=[];
var AUT={watch:{t:'Beschattungen',why:'watchWhy',ph:'Auftrag und Begründung der Beschattung: Warum wird die Person beschattet, was soll beobachtet werden, wer führt aus, was ist das Ziel?',end:'Beschattung beenden'},
         kos:{t:'KoS',why:'kosWhy',ph:'Auftrag und Begründung des KoS (Kill on Sight): Warum gilt der Befehl, unter welchen Umständen, wer hat ihn erteilt, wann endet er?',end:'KoS aufheben'}};
var DOCT={'Gespräch':'cyan','Protokoll':'vio','Eliminierung':'red'};
function docsHtml(o,kind){
  if(!o.docs||!o.docs[kind])return '';
  var l=o.docs[kind],lead=!!(o.wia&&o.wia.lead&&o.wia.lead[kind]),ro=!!(o.docs.ro&&o.docs.ro[kind]);
  return '<div style="display:grid;gap:8px;padding:10px;border:1px solid var(--line2)"><div class="muted" style="font-size:11px;letter-spacing:.1em">DOKUMENTATION DES AUFTRAGS ('+l.length+') · '+(ro?'ÜBERWACHER: NUR LESEN':'NUR MITGLIEDER')+'</div>'+
   (ro?'':'<div style="display:grid;gap:8px"><div style="display:flex;gap:8px;flex-wrap:wrap"><div class="field" style="margin:0"><label>ART</label><select class="dTy"><option>Gespräch</option><option>Protokoll</option><option>Eliminierung</option></select></div><div class="field" style="margin:0;flex:1;min-width:180px"><label>TITEL (OPTIONAL)</label><input class="dTi" type="text" maxlength="120"></div></div>'+
   '<div class="field" style="margin:0"><label>EINTRAG</label><textarea class="dTx" rows="4" maxlength="4000" placeholder="Was wurde besprochen, festgehalten oder erledigt?"></textarea></div><div><button class="btn sm" data-auact="dadd">Eintragen</button></div></div>')+
   l.map(function(d){return '<div class="fl" style="padding:10px;display:grid;gap:4px"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><span><span class="chip '+(DOCT[d.type]||'vio')+'">'+esc(d.type)+'</span> <b>'+esc(d.title)+'</b></span><span class="muted" style="font-size:12px">'+esc(fDate(d.ts))+' · '+esc(d.by)+(d.edited?' · bearbeitet':'')+'</span></div><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(d.text)+'</div>'+((!ro&&(d.mine||lead))?'<div><button class="btn sm ghost" data-auact="ddel" data-did="'+esc(d.id)+'">Löschen</button></div>':'')+'</div>'}).join('')+'</div>'}
function wiaLine(p){
  var o=[];['kos','watch'].forEach(function(k){((p.wia&&p.wia[k])||[]).filter(function(x){return x.st==='ok'}).forEach(function(x){o.push('<span class="chip '+(x.mine?'cyan':'vio')+'" title="'+(k==='kos'?'KoS':'Beschattung')+'">WiA '+esc(x.sid)+(x.lead?' · AL':'')+'</span>')})});
  return o.length?'<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:8px 0"><span class="muted" style="font-size:11px">WÄCHTER IM AUFTRAG</span>'+o.join('')+'</div>':''}
function wiaHtml(p,kind){
  var all=(p.wia&&p.wia[kind])||[],ok=all.filter(function(x){return x.st==='ok'}),req=all.filter(function(x){return x.st!=='ok'}),lead=!!(p.wia&&p.wia.lead&&p.wia.lead[kind]),mineE=all.filter(function(x){return x.mine})[0],owner=!!(H.user&&H.user.role==='owner');
  var chips=ok.length?ok.map(function(x){return '<span class="chip '+(x.mine?'cyan':'vio')+'" title="'+(x.lead?'Auftragsleitung':'Wächter im Auftrag')+'">WiA '+esc(x.sid)+(x.lead?' · AL':'')+'</span>'+((lead&&!x.mine&&(!x.lead||owner))?'<button class="btn sm ghost" data-auact="reject" data-sid="'+esc(x.sid)+'" title="Vom Auftrag entfernen" aria-label="'+esc(x.sid)+' entfernen">×</button>':'')}).join(''):'<span class="muted" style="font-size:12px">Noch niemand zugeteilt oder akzeptiert.</span>';
  var ovs=(p.wia&&p.wia.over&&p.wia.over[kind])||[],ovMine=ovs.some(function(x){return x.mine}),canOv=!!(S.hosted&&H.user&&(H.user.role==='owner'||H.user.role==='editor'));
  var h2='<div style="display:grid;gap:6px"><div class="muted" style="font-size:11px;letter-spacing:.1em">WiA · WÄCHTER IM AUFTRAG ('+ok.length+') · AL = AUFTRAGSLEITUNG</div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">'+chips+
    (S.hosted&&!mineE?'<button class="btn sm" data-auact="take">'+(owner?'Auftrag übernehmen':'Übernahme anfragen')+'</button>':'')+
    (mineE&&mineE.st!=='ok'?'<span class="chip amber">Deine Anfrage ist offen</span><button class="btn sm ghost" data-auact="drop">Anfrage zurückziehen</button>':'')+
    (mineE&&mineE.st==='ok'?'<button class="btn sm ghost" data-auact="drop">Übernahme zurückziehen</button>':'')+'</div>';
  if(ovs.length||canOv)h2+='<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span class="muted" style="font-size:11px;letter-spacing:.1em">ÜBERWACHER ('+ovs.length+')</span>'+ovs.map(function(x){return '<span class="chip amber" title="Überwacher: sieht Ergebnisse und Protokolle">'+esc(x.sid)+'</span>'+(owner&&!x.mine?'<button class="btn sm ghost" data-auact="reject" data-sid="'+esc(x.sid)+'" aria-label="'+esc(x.sid)+' entfernen">×</button>':'')}).join('')+(canOv&&!mineE?'<button class="btn sm'+(ovMine?' ghost':'')+'" data-auact="'+(ovMine?'overoff':'overon')+'">'+(ovMine?'Überwachung beenden':'Auftrag überwachen')+'</button>':'')+'</div>';
  if(lead&&req.length)h2+='<div style="display:grid;gap:6px;padding:8px 10px;border:1px dashed var(--line2)"><div class="muted" style="font-size:11px;letter-spacing:.1em">OFFENE ANFRAGEN ('+req.length+')</div>'+req.map(function(x){return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="chip amber">'+esc(x.sid)+'</span><button class="btn sm" data-auact="accept" data-sid="'+esc(x.sid)+'">Akzeptieren</button><button class="btn sm danger" data-auact="reject" data-sid="'+esc(x.sid)+'">Ablehnen</button></div>'}).join('')+'</div>';
  if(owner&&S.hosted){var us=(AU.users||[]).filter(function(u){return !u.ris&&!u.blocked&&!all.some(function(x){return x.sid===u.sid&&x.lead})});
    h2+='<div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap"><div class="field" style="margin:0"><label for="auAs_'+esc(p.id)+'">KONTO ZUTEILEN (WIRD AUFTRAGSLEITUNG)</label><select id="auAs_'+esc(p.id)+'" class="auAs">'+(us.length?us.map(function(u){return '<option value="'+esc(u.sid||u.name)+'">'+esc((u.display||u.name)+' · '+(u.sid||''))+'</option>'}).join(''):'<option value="">'+(AU.users?'keine Konten':'lädt …')+'</option>')+'</select></div><button class="btn sm" data-auact="assign">Zuteilen</button></div>';
    var uo=(AU.users||[]).filter(function(u){return !u.ris&&!u.blocked&&!ovs.some(function(x){return x.sid===u.sid})&&!all.some(function(x){return x.sid===u.sid})});
    h2+='<div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap"><div class="field" style="margin:0"><label for="auOv_'+esc(p.id)+'">ÜBERWACHER ZUWEISEN</label><select id="auOv_'+esc(p.id)+'" class="auOv">'+(uo.length?uo.map(function(u){return '<option value="'+esc(u.sid||u.name)+'">'+esc((u.display||u.name)+' · '+(u.sid||''))+'</option>'}).join(''):'<option value="">'+(AU.users?'keine Konten':'lädt …')+'</option>')+'</select></div><button class="btn sm" data-auact="assignov">Zuweisen</button></div>'}
  return h2+'</div>'}
function orderForm(o){return '<form class="fl" id="orForm" style="padding:12px;display:grid;gap:8px"><h3 style="margin:0;font-size:14px">'+(o?'Auftrag bearbeiten':'Neuer sonstiger Auftrag')+'</h3>'+
  '<div class="field"><label for="orTi">TITEL *</label><input id="orTi" type="text" maxlength="120" required value="'+esc(o?o.ti:'')+'"></div>'+
  '<div class="field"><label for="orTg">ZIELPERSON / ZIELOBJEKT *</label><input id="orTg" type="text" maxlength="120" required value="'+esc(o?o.target:'')+'"></div>'+
  '<div class="field"><label for="orWy">GRUND</label><textarea id="orWy" rows="3" maxlength="1000">'+esc(o?o.why:'')+'</textarea></div>'+
  '<div class="field"><label for="orDs">BESCHREIBUNG DES AUFTRAGS *</label><textarea id="orDs" rows="6" maxlength="4000" required>'+esc(o?o.desc:'')+'</textarea></div>'+
  '<div style="display:flex;gap:8px"><button class="btn sm" type="submit">Speichern</button><button class="btn sm ghost" type="button" data-auact="ocancel">Abbrechen</button></div></form>'}
function renderOther(){
  var w=P('opsStart'),h2='';
  h2+=AU.edit==='new'?orderForm(null):(w?'<div><button class="btn sm" data-auact="onew">+ Auftrag erstellen</button></div>':'');
  h2+=S.orders.map(function(o){
    if(AU.edit===o.id)return orderForm(o);
    var can=w&&(o.mine||P('others'));
    var row=function(l,t){return t?'<div><div class="muted" style="font-size:11px;letter-spacing:.1em">'+l+'</div><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(t)+'</div></div>':''};
    return '<article class="fl" style="padding:12px;display:grid;gap:10px" data-oid="'+esc(o.id)+'"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><b>'+esc(o.ti)+'</b><span class="muted">'+esc(fDate(o.ts))+' · '+esc(o.by||'')+(o.edited?' · bearbeitet '+esc(fDate(o.edited)):'')+'</span></div>'+
      row('ZIELPERSON / ZIELOBJEKT',o.target)+row('GRUND',o.why)+row('BESCHREIBUNG DES AUFTRAGS',o.desc)+wiaHtml(o,'order')+docsHtml(o,'order')+
      (can?'<div style="display:flex;gap:8px"><button class="btn sm ghost" data-auact="oedit">Bearbeiten</button><button class="btn sm danger" data-auact="odel">Auftrag beenden</button></div>':'')+'</article>'}).join('');
  if(!S.orders.length&&AU.edit!=='new')h2+='<p class="muted" style="margin:0">Noch keine sonstigen Aufträge.'+(w?' Mit „Auftrag erstellen“ legst du den ersten an.':'')+'</p>';
  $('#auBody').innerHTML=h2;
}
$('#auBody').addEventListener('submit',function(e){
  if(e.target.id!=='orForm')return;e.preventDefault();
  var d={ti:$('#orTi').value.trim(),target:$('#orTg').value.trim(),why:$('#orWy').value.trim(),desc:$('#orDs').value.trim()};
  if(!d.ti||!d.target||!d.desc){toast('Titel, Ziel und Beschreibung müssen ausgefüllt sein.','red');return}
  var isNew=AU.edit==='new';
  api(isNew?'POST':'PATCH',isNew?'/api/orders':'/api/orders/'+encodeURIComponent(AU.edit),d).then(function(){AU.edit=null;toast('Auftrag gespeichert.','cyan');return loadData(true)}).then(function(){renderOrders()}).catch(apiErr);
});
function renderOrders(){
  var tabs=$('#auTabs');if(!tabs)return;
  if(S.hosted&&H.user&&H.user.role==='owner'&&!AU.users&&!AU.loading){AU.loading=true;api('GET','/api/users').then(function(j){AU.users=j.users||[];AU.loading=false;if(S.view==='auftraege')renderOrders()}).catch(function(){AU.loading=false;AU.users=[]})}
  tabs.innerHTML=Object.keys(AUT).map(function(k){var n=S.persons.filter(function(p){return !!p[k]}).length;return '<button data-autab="'+k+'" aria-pressed="'+(AU.tab===k)+'">'+AUT[k].t+' ('+n+')</button>'}).join('')+'<button data-autab="other" aria-pressed="'+(AU.tab==='other')+'">Sonstige Aufträge ('+S.orders.length+')</button>';
  if(AU.tab==='other'){renderOther();return}
  var T=AUT[AU.tab],list=S.persons.filter(function(p){return !!p[AU.tab]}),w=P('persons')||P('mark');
  $('#auBody').innerHTML=list.length?list.map(function(p){
    var why=p[T.why]||'';
    return '<article class="fl" style="padding:12px;display:grid;gap:8px" data-pid="'+esc(p.id)+'"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><span><b>'+esc(p.n)+'</b> '+(p.kos?'<span class="chip kos">☠ KoS</span> ':'')+(p.watch?'<span class="chip amber">Beschattet</span>':'')+'</span><span class="muted">'+esc(p.r)+' · '+esc(p.s)+' · Gefahrenlevel '+esc(p.p)+' · '+esc(p.l)+'</span></div>'+
      (w?'<div class="field"><label for="auT_'+esc(p.id)+'">AUFTRAG / BEGRÜNDUNG</label><textarea id="auT_'+esc(p.id)+'" rows="5" maxlength="2000" placeholder="'+esc(T.ph)+'">'+esc(why)+'</textarea></div>'+wiaHtml(p,AU.tab)+docsHtml(p,AU.tab)+'<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-auact="save">Speichern</button><button class="btn sm ghost" data-auact="open">Zur Person</button><button class="btn sm danger" data-auact="end">'+T.end+'</button></div>'
        :'<div><div class="muted" style="font-size:11px;letter-spacing:.1em">AUFTRAG / BEGRÜNDUNG</div><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+(why?esc(why):'<span class="muted">Noch keine Begründung eingetragen.</span>')+'</div></div>'+wiaHtml(p,AU.tab)+docsHtml(p,AU.tab)+'<div><button class="btn sm ghost" data-auact="open">Zur Person</button></div>')+'</article>'}).join('')
    :'<p class="muted" style="margin:0">Aktuell '+(AU.tab==='watch'?'wird niemand beschattet':'ist niemand KoS')+'. Im Personenregister lässt sich das bei der Person setzen.</p>';
}
$('#auTabs').addEventListener('click',function(e){var b=e.target.closest('[data-autab]');if(b){AU.tab=b.dataset.autab;renderOrders()}});
$('#auBody').addEventListener('click',function(e){
  var b=e.target.closest('[data-auact]');if(!b)return;var a=b.dataset.auact;
  if(a==='dadd'||a==='ddel'){
    var cd=b.closest('[data-oid],[data-pid]');if(!cd)return;var isO=!!cd.dataset.oid,base='/api/'+(isO?'orders':'persons')+'/'+encodeURIComponent(isO?cd.dataset.oid:cd.dataset.pid)+'/docs',kd=isO?'order':AU.tab;
    if(a==='dadd'){var d={kind:kd,type:cd.querySelector('.dTy').value,title:cd.querySelector('.dTi').value.trim(),text:cd.querySelector('.dTx').value.trim()};if(!d.text){toast('Der Eintrag ist leer.','red');return}
      api('POST',base,d).then(function(){toast('Eintrag dokumentiert.','cyan');return loadData(true)}).then(function(){renderOrders()}).catch(apiErr)}
    else{if(!confirm('Diesen Eintrag löschen?'))return;api('DELETE',base+'/'+encodeURIComponent(b.dataset.did)+'?kind='+kd).then(function(){toast('Eintrag gelöscht.','red');return loadData(true)}).then(function(){renderOrders()}).catch(apiErr)}
    return}
  if(a==='onew'){AU.edit='new';renderOrders();var f=$('#orTi');if(f)f.focus();return}
  if(a==='ocancel'){AU.edit=null;renderOrders();return}
  var ocard=b.closest('[data-oid]');
  if(ocard){var oid=ocard.dataset.oid,oo=S.orders.filter(function(x){return x.id===oid})[0];if(!oo)return;
    if(a==='oedit'){AU.edit=oid;renderOrders();return}
    if(a==='odel'){if(!confirm('Auftrag „'+oo.ti+'“ beenden und löschen?'))return;api('DELETE','/api/orders/'+encodeURIComponent(oid)).then(function(){toast('Auftrag beendet.','red');return loadData(true)}).then(function(){renderOrders()}).catch(apiErr);return}
    var body={},msg='';
    if(a==='take'){body.take=true;msg=H.user.role==='owner'?'Auftrag übernommen. Du erscheinst als WiA.':'Anfrage gesendet. Die Auftragsleitung entscheidet.'}
    else if(a==='drop'){body.take=false;msg='Zurückgezogen.'}
    else if(a==='accept'){body.accept=b.dataset.sid;body.yes=true;msg='Akzeptiert. '+b.dataset.sid+' erscheint als WiA.'}
    else if(a==='reject'){body.accept=b.dataset.sid;body.yes=false;msg=b.dataset.sid+' entfernt.'}
    else if(a==='assignov'){var s3=ocard.querySelector('.auOv');if(!s3||!s3.value){toast('Kein Konto ausgewählt.','red');return}body.assignOver=s3.value;msg='Überwacher zugewiesen.'}
    else if(a==='overon'){body.oversee=true;msg='Du überwachst den Auftrag und siehst die Dokumentation.'}
    else if(a==='overoff'){body.oversee=false;msg='Überwachung beendet.'}
    else if(a==='assign'){var s2=ocard.querySelector('.auAs');if(!s2||!s2.value){toast('Kein Konto ausgewählt.','red');return}body.assign=s2.value;msg='Konto zugeteilt (Auftragsleitung).'}
    else return;
    api('POST','/api/orders/'+encodeURIComponent(oid)+'/wia',body).then(function(){toast(msg,'cyan');return loadData(true)}).then(function(){renderOrders()}).catch(apiErr);return}
  var card=b.closest('[data-pid]'),p=card&&find(card.dataset.pid);if(!p)return;var T=AUT[AU.tab];
  if(a==='open'){S.selP=p.id;S.add=false;go('register');renderRegister();return}
  if(a==='take'||a==='drop'||a==='accept'||a==='reject'||a==='assign'||a==='overon'||a==='overoff'||a==='assignov'){
    var body={kind:AU.tab},msg='';
    if(a==='take'){body.take=true;msg=H.user.role==='owner'?'Auftrag übernommen. Du erscheinst als WiA.':'Anfrage gesendet. Die Auftragsleitung entscheidet.'}
    else if(a==='drop'){body.take=false;msg='Zurückgezogen.'}
    else if(a==='accept'){body.accept=b.dataset.sid;body.yes=true;msg='Akzeptiert. '+b.dataset.sid+' erscheint als WiA.'}
    else if(a==='reject'){body.accept=b.dataset.sid;body.yes=false;msg=b.dataset.sid+' entfernt.'}
    else if(a==='assignov'){var s3=card.querySelector('.auOv');if(!s3||!s3.value){toast('Kein Konto ausgewählt.','red');return}body.assignOver=s3.value;msg='Überwacher zugewiesen.'}
    else if(a==='overon'){body.oversee=true;msg='Du überwachst den Auftrag und siehst die Dokumentation.'}
    else if(a==='overoff'){body.oversee=false;msg='Überwachung beendet.'}
    else{var sel=card.querySelector('.auAs');if(!sel||!sel.value){toast('Kein Konto ausgewählt.','red');return}body.assign=sel.value;msg='Konto zugeteilt (Auftragsleitung).'}
    api('POST','/api/persons/'+encodeURIComponent(p.id)+'/wia',body).then(function(){toast(msg,'cyan');return loadData(true)}).then(function(){renderOrders()}).catch(apiErr);return}
  if(!S.db||!(P('persons')||P('mark')))return;var ref=S.db.collection('persons').doc(p.id);
  if(a==='save'){var d={};d[T.why]=$('#auT_'+p.id).value.trim();ref.update(d).then(function(){toast('Auftrag gespeichert.','cyan');renderOrders()}).catch(writeErr);return}
  if(a==='end'){if(!confirm(T.end+' für '+p.n+'?'))return;var d2={};d2[AU.tab]=false;ref.update(d2).then(function(){toast(T.end+': '+p.n+'.','cyan');renderOrders()}).catch(writeErr)}
});
/* ---------- Register ---------- */
function filtered(){
  var q=$('#q').value.trim().toLowerCase(),fs=$('#fs').value,so=$('#so').value;
  var l=S.persons.filter(function(p){
    return (!fs||p.s===fs)&&(!q||((p.n||'')+' '+(p.l||'')+' '+(p.r||'')+' '+(p.sp||'')).toLowerCase().indexOf(q)>-1)});
  var key=function(p){return String(p.seen||'').split('.').reverse().join('')};
  var ri=function(p){var i=CFG.ranks.indexOf(p.r);return i<0?999:i};
  l.sort(function(a,b){return so==='rank'?(ri(a)-ri(b)||(a.ts||0)-(b.ts||0)):so==='power'?num(b.p,0)-num(a.p,0):(so==='last'?(key(b)>key(a)?1:-1):String(a.n).localeCompare(String(b.n)))});
  return l;
}
function renderLocs(){$('#locs').innerHTML=S.map.nodes.map(function(n){return '<option value="'+esc(n.id)+'">'}).join('')}
function renderRegister(){
  var l=filtered();
  if(!S.add&&(S.selP===null||!find(S.selP)))S.selP=l.length?l[0].id:null;
  $('#pBody').innerHTML=l.map(function(p){var c=stCol(p.s)||'#909090',pw=Math.max(0,Math.min(100,num(p.p,0)));
    return '<tr data-p="'+esc(p.id)+'" class="'+(S.selP===p.id&&!S.add?'sel':'')+(p.watch?' watched':'')+(p.kos?' kosrow':'')+'" tabindex="0"><td><b>'+esc(p.n)+'</b>'+(p.kos?' <span class="chip kos" title="Kill on Sight">KoS</span>':'')+(p.watch?' <span class="chip red" title="Wird beschattet">● Beschattet</span>':'')+(p.groups&&p.groups.length?' <span class="muted" style="font-size:11px" title="'+esc(visText(p.groups))+'">eingeschränkt</span>':'')+'</td><td>'+esc(p.r)+'</td><td><span class="chip '+(stChip(p.s)||'amber')+'">'+esc(p.s)+'</span></td><td><span class="mini"><i style="width:'+pw+'%;background:'+c+'"></i></span><span class="mono" style="font-size:11px">'+pw+'</span></td><td>'+esc(p.l)+'</td></tr>'}).join('')||'<tr><td colspan="5" class="muted">Keine Akten gefunden.</td></tr>';
  $('#pCount').textContent=l.length+' von '+S.persons.length+' Akten';
  $('#regLead').textContent=P('persons')?'Du kannst Akten hinzufügen, ändern und entfernen. Änderungen sehen alle sofort.':'Du hast Lesezugriff. Akten ändern dürfen nur Gruppen mit dem Recht „Personen“.';
  renderDetail();
}
function fDate(t){return new Date(t).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}
function filesHtml(p){
  if(!S.hosted)return '';
  var fl=(p.files||[]).slice().sort(function(a,b){return (b.ts||0)-(a.ts||0)});
  var form=function(f){return '<div class="fl" style="padding:12px;display:grid;gap:8px"><div class="field"><label for="fTi">TITEL</label><input id="fTi" type="text" maxlength="120" value="'+esc(f?f.title:'')+'"></div><div class="field"><label for="fTx">AKTE (FREI SCHREIBBAR)</label><textarea id="fTx" rows="6" maxlength="8000">'+esc(f?f.text:'')+'</textarea></div>'+visPicker('fv',f?f.groups:[])+'<div style="display:flex;gap:8px"><button class="btn sm" type="button" data-act="fsave">Speichern</button><button class="btn sm ghost" type="button" data-act="fcancel">Abbrechen</button></div></div>'};
  return '<div style="display:grid;gap:8px"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;font-size:14px">Akten ('+fl.length+')</h3>'+(P('files')&&S.fileEdit!=='new'?'<button class="btn sm" type="button" data-act="fnew">Neue Akte</button>':'')+'</div>'+
   (S.fileEdit==='new'?form(null):'')+
   (fl.length?fl.map(function(f){
     if(S.fileEdit===f.id)return form(f);
     return '<details class="fl"'+(S.fdc===f.id?' open':'')+'><summary><span><b>'+esc(f.title)+'</b>'+visChip(f.groups)+'</span><span class="muted">'+esc(fDate(f.ts))+' · '+esc(f.byName||f.by||'')+'</span></summary><div class="fb">'+fdos(f,'AKTE','Personenakte',['Person',p.n])+(f.edited?'<span class="muted" style="font-size:11px">Bearbeitet am '+esc(fDate(f.edited))+'</span>':'')+fdcBtn(f,'persons',p.id)+fdcBox(f,'persons',p.id)+(P('files')&&(f.by===S.who||P('others'))?'<div style="display:flex;gap:8px"><button class="btn sm ghost" type="button" data-act="fedit" data-f="'+esc(f.id)+'">Bearbeiten</button><button class="btn sm danger" type="button" data-act="fdel" data-f="'+esc(f.id)+'">Löschen</button></div>':'')+'</div></details>'}).join(''):'<p class="muted" style="margin:0;font-size:12px">Noch keine Akten.</p>')+'</div>'}
function fileAct(a,b){
  var p=find(S.selP);if(!p)return;var base='/api/persons/'+encodeURIComponent(p.id)+'/files';
  if(a==='fnew'){S.fileEdit='new'}else if(a==='fedit'){S.fileEdit=b.dataset.f}else if(a==='fcancel'){S.fileEdit=null}
  else if(a==='fsave'){var d={title:$('#fTi').value.trim(),text:$('#fTx').value.trim()},fgv=readVis('fv');if(fgv!==undefined)d.groups=fgv;if(!d.text){toast('Der Text der Akte fehlt.','red');return}
    api(S.fileEdit==='new'?'POST':'PATCH',S.fileEdit==='new'?base:base+'/'+encodeURIComponent(S.fileEdit),d).then(function(){S.fileEdit=null;return loadData(true)}).then(function(){renderRegister();toast('Akte gespeichert.','cyan')}).catch(apiErr);return}
  else if(a==='fdel'){if(!confirm('Diese Akte wirklich löschen?'))return;api('DELETE',base+'/'+encodeURIComponent(b.dataset.f)).then(function(){return loadData(true)}).then(function(){renderRegister();toast('Akte gelöscht.','red')}).catch(apiErr);return}
  renderRegister();var t=$('#fTi');if(t)t.focus()}
function xRow(x){x=x||{k:'',v:''};return '<div class="xrow" style="display:grid;gap:6px;border:1px solid var(--line2);border-radius:8px;padding:8px"><input type="text" class="xk" maxlength="40" placeholder="Bezeichnung" aria-label="Bezeichnung des Feldes" value="'+esc(x.k)+'"><textarea class="xv" rows="2" maxlength="1000" placeholder="Beschreibung" aria-label="Beschreibung des Feldes">'+esc(x.v)+'</textarea><div><button class="btn sm danger" type="button" data-act="xdel">Feld entfernen</button></div></div>'}
function readExtra(){return [].slice.call(document.querySelectorAll('#xList .xrow')).map(function(r){return {k:r.querySelector('.xk').value.trim(),v:r.querySelector('.xv').value.trim()}}).filter(function(x){return x.k||x.v})}
function renderDetail(){
  var el=$('#pDetail');
  if((S.add||S.editP)&&P('persons')){
    var e=S.editP?find(S.editP):null;if(S.editP&&!e){S.editP=null}
    var pv=e||{n:'',r:CFG.ranks[0],s:defState(),p:50,l:'',note:''};
    el.innerHTML='<h2>'+(e?'Akte bearbeiten':'Neue Akte')+'</h2><form id="addForm" class="addf" autocomplete="off">'+
     '<div class="field"><label for="nName">NAME</label><input id="nName" type="text" maxlength="40" required value="'+esc(pv.n)+'"></div>'+
     '<div class="field"><label for="nRank">RANG</label><select id="nRank">'+CFG.ranks.map(function(r){return '<option'+(r===pv.r?' selected':'')+'>'+esc(r)+'</option>'}).join('')+'</select></div>'+
     '<div class="field"><label for="nState">ZUGEHÖRIGKEIT</label><select id="nState">'+stNames().map(function(r){return '<option'+(r===pv.s?' selected':'')+'>'+esc(r)+'</option>'}).join('')+'</select></div>'+
     '<div class="field"><label for="nPow">GEFAHRENLEVEL <b id="nPowV" class="mono" style="color:var(--cyan)">'+num(pv.p,50)+'</b></label><input id="nPow" type="range" min="0" max="100" value="'+num(pv.p,50)+'"></div>'+
     '<div class="field"><label for="nLoc">ORT</label><input id="nLoc" type="text" maxlength="40" list="locs" placeholder="System wählen oder eintippen" value="'+esc(e?pv.l:'')+'"></div>'+
     '<div class="field"><label for="nSp">SPEZIES</label><input id="nSp" type="text" maxlength="60" placeholder="z. B. Mensch, Twi\'lek, Zabrak" value="'+esc(e?(pv.sp||''):'')+'"></div>'+
     '<div class="field"><label for="nLook">AUSSEHEN</label><textarea id="nLook" rows="3" maxlength="2000" placeholder="Größe, Haare, Augen, Kleidung, auffällige Merkmale ...">'+esc(e?(pv.look||''):'')+'</textarea></div>'+
     '<div class="field"><label>WEITERE FELDER (FREI WÄHLBAR)</label><div id="xList" style="display:grid;gap:8px">'+(e&&pv.extra?pv.extra:[]).map(xRow).join('')+'</div><div><button class="btn sm ghost" type="button" data-act="xadd">+ Feld hinzufügen</button></div><span class="muted" style="font-size:12px">Eigene Felder mit Bezeichnung und Beschreibung, z. B. Herkunft, Waffen, Fähigkeiten, Familie.</span></div>'+
     '<div class="field"><label class="cft"><input type="checkbox" id="nKos"'+(e&&pv.kos?' checked':'')+'> KoS (Kill on Sight)</label></div>'+
     '<div class="field"><label for="nNote">NOTIZ</label><textarea id="nNote" rows="3" maxlength="300">'+esc(e?pv.note:'')+'</textarea></div>'+
     visPicker('pv',e?e.groups:[])+'<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" type="submit">'+(e?'Änderungen speichern':'Akte anlegen')+'</button><button class="btn ghost" type="button" data-act="cancelAdd">Abbrechen</button></div></form>';
    return;
  }
  var p=find(S.selP);
  if(!p){
    el.innerHTML='<h2>Keine Akte gewählt</h2><p class="muted" style="margin:0">'+(S.persons.length?'Wähle links eine Akte.':'Das Register ist leer.')+'</p>'+
      (!S.persons.length&&P('persons')&&DEF_PERSONS.length?'<div><button class="btn sm" data-act="seed">Standarddaten laden</button></div>':'');
    return;
  }
  var ini=String(p.n||'?').replace('Dr. ','').split(' ').map(function(x){return x[0]||''}).join('').slice(0,3),col=stCol(p.s)||'#909090',pw=Math.max(0,Math.min(100,num(p.p,0)));
  el.innerHTML='<div style="display:flex;gap:14px;align-items:center"><div class="avatar" aria-hidden="true">'+esc(ini)+'</div><div style="min-width:0"><h2 style="overflow-wrap:anywhere">'+esc(p.n)+'</h2><span class="chip '+(stChip(p.s)||'amber')+'" style="margin-top:6px">'+esc(p.s)+'</span>'+(p.kos?' <span class="chip kos" style="margin-top:6px">KoS</span>':'')+(p.watch?' <span class="chip vio" style="margin-top:6px">Überwacht</span>':'')+visChip(p.groups,'margin-top:6px')+'</div></div>'+
   ''+(p.kos?'<div class="kosbar" role="alert">☠ KoS · Kill on Sight</div>':'')+(p.watch?'<div class="watchbar" role="status"><span class="dot"></span> Diese Person wird beschattet</div>':'')+wiaLine(p)+'<dl class="kv"><dt>Rang</dt><dd>'+esc(p.r)+'</dd>'+(p.sp?'<dt>Spezies</dt><dd style="overflow-wrap:anywhere">'+esc(p.sp)+'</dd>':'')+(p.look?'<dt>Aussehen</dt><dd style="overflow-wrap:anywhere;white-space:pre-wrap">'+esc(p.look)+'</dd>':'')+(p.extra||[]).map(function(x){return '<dt>'+esc(x.k)+'</dt><dd style="overflow-wrap:anywhere;white-space:pre-wrap">'+esc(x.v)+'</dd>'}).join('')+'<dt>Ort</dt><dd>'+esc(p.l)+'</dd><dt>Zuletzt</dt><dd>'+esc(p.seen)+new Date().getFullYear()+'</dd><dt>Notiz</dt><dd style="overflow-wrap:anywhere">'+esc(p.note)+'</dd></dl>'+
   '<div class="gauge"><div class="l"><span>Gefahrenlevel</span><b style="color:'+col+'">'+pw+'</b></div><div class="bar"><i style="width:'+pw+'%;background:'+col+';box-shadow:0 0 12px '+col+'"></i></div></div>'+
   (P('persons')||P('mark')?'<div style="display:flex;flex-wrap:wrap;gap:8px">'+(P('persons')?'<button class="btn sm" data-act="edit">Bearbeiten</button>':'')+(H.user&&H.user.decl?'<button class="btn sm" data-act="pdcOpen">'+(p.dc?'Deklassifizierung verwalten':'Deklassifizieren')+'</button>':'')+'<button class="btn sm" data-act="watch">'+(p.watch?'Beschattung beenden':'Beschatten')+'</button><button class="btn sm danger" data-act="kos">'+(p.kos?'KoS aufheben':'KoS setzen')+'</button>'+(P('persons')?'<button class="btn sm danger" data-act="flag">Als Gefahr markieren</button><button class="btn sm ghost" data-act="remove" style="margin-left:auto">'+(S.confirmDel===p.id?'Wirklich entfernen?':'Akte entfernen')+'</button>':'')+'</div>':
   '<p class="muted" style="margin:0;font-size:12px">Nur Lesen: Dir fehlt das Recht „Personen“.</p>')+filesHtml(p)+pdcBox(p);
}


/* ---------- Einzelne Akten / Anhänge deklassifizieren ---------- */
function fdcBtn(f,coll,pid){return (H.user&&H.user.decl)?'<div><button class="btn sm" type="button" data-act="fdcOpen" data-f="'+esc(f.id)+'" data-fc="'+coll+'" data-fp="'+esc(pid)+'">'+(f.dc?'Deklassifizierung verwalten':'Deklassifizieren')+'</button></div>':''}
function fdcBox(f,coll,pid){var h2=f.dc?'<div><span class="chip cyan">Deklassifiziert durch Wächter ID '+esc(f.dc.by)+'</span></div>':'';
  if(S.fdc!==f.id||!(H.user&&H.user.decl))return h2;
  return h2+dcFormHtml({id:f.id,pk:'file',fk:f.id,fc:coll,fp:pid,body:f.text,extra:[],dc:f.dc})}
function fdcFile(coll,pid,fid){var par=coll==='persons'?find(pid):repById(pid),l=(par&&par.files)||[];for(var i=0;i<l.length;i++)if(l[i].id===fid)return l[i];return null}
function fdcRender(){try{renderDetail()}catch(e){}try{renderReports()}catch(e){}}
function fdcClick(e){
  var b=e.target.closest('[data-act]');if(!b)return;var a=b.dataset.act,stop=function(){e.stopImmediatePropagation()};
  if(a==='fdcOpen'){S.fdc=S.fdc===b.dataset.f?null:b.dataset.f;fdcRender();stop();return}
  var rf=b.closest('.rform[data-fk]');if(!rf)return;var D=rf.dataset,f=fdcFile(D.fc,D.fp,D.fk),url='/api/'+D.fc+'/'+encodeURIComponent(D.fp)+'/files/'+encodeURIComponent(D.fk)+'/declassify',nm=D.fc==='persons'?'Akte':'Anhang';
  if(a==='dcBlack'||a==='dcUnblack'){dcBlackAct(a,rf);stop();return}
  if(a==='dcClose'){S.fdc=null;fdcRender();stop();return}
  if(a==='dcCopy'){var lk=f&&f.dc&&f.dc.token?location.origin+'/d/'+f.dc.token:'';if(navigator.clipboard&&lk)navigator.clipboard.writeText(lk).then(function(){toast('Link kopiert.','cyan')},function(){toast('Kopieren nicht möglich.','red')});stop();return}
  if(a==='dcSave'){dcSaveAct(D.fc,{id:D.fk},rf,fdcRender,url,nm);stop();return}
  if(a==='dcRevoke'){api('DELETE',url).then(function(){toast('Deklassifizierung widerrufen. Der Link ist ungültig.','red');S.fdc=null;return loadData(true)}).then(fdcRender).catch(apiErr);stop();return}
}
$('#pDetail').addEventListener('click',fdcClick,true);
$('#reader').addEventListener('click',fdcClick,true);
/* ---------- Akten deklassifizieren (gleiches System wie Berichte) ---------- */
function pdcBox(p){
  var h2=p.dc?'<div class="chip cyan" style="margin-top:10px">Deklassifiziert durch Wächter ID '+esc(p.dc.by)+'</div>':'';
  if(S.pdc!==p.id||!(H.user&&H.user.decl))return h2;
  if(!S.pdcData||S.pdcData.id!==p.id)return h2+'<p class="muted">Lade …</p>';
  return h2+dcFormHtml({id:p.id,pk:true,body:S.pdcData.body,extra:S.pdcData.extra,dc:p.dc})}
function pdcLoad(id){S.pdcData=null;api('GET','/api/persons/'+encodeURIComponent(id)+'/declassify').then(function(j){S.pdcData={id:id,body:j.body,extra:j.extra||[]};if(S.pdc===id)renderDetail()}).catch(apiErr)}
$('#pDetail').addEventListener('focusin',function(e){if(e.target.classList&&e.target.classList.contains('dcT'))S.dcLast=e.target});
$('#pDetail').addEventListener('mousedown',function(e){var b=e.target.closest('[data-act=dcBlack],[data-act=dcUnblack]');if(b)e.preventDefault()});
$('#pDetail').addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;if(b.closest('.rform[data-fk]'))return;var a=b.dataset.act,p=S.selP?find(S.selP):null;if(!p)return;
  if(a==='pdcOpen'){if(S.pdc===p.id){S.pdc=null;renderDetail()}else{S.pdc=p.id;renderDetail();pdcLoad(p.id)}e.stopImmediatePropagation();return}
  if(a==='dcBlack'||a==='dcUnblack'){dcBlackAct(a,$('#pDetail'));e.stopImmediatePropagation();return}
  if(a==='dcClose'){S.pdc=null;renderDetail();e.stopImmediatePropagation();return}
  if(a==='dcCopy'){var lk=p.dc&&p.dc.token?location.origin+'/d/'+p.dc.token:'';if(navigator.clipboard&&lk)navigator.clipboard.writeText(lk).then(function(){toast('Link kopiert.','cyan')},function(){toast('Kopieren nicht möglich.','red')});e.stopImmediatePropagation();return}
  if(a==='dcSave'){dcSaveAct('persons',{id:p.id},$('#pDetail'),function(){S.pdcData=null;renderDetail();pdcLoad(p.id)});e.stopImmediatePropagation();return}
  if(a==='dcRevoke'){api('DELETE','/api/persons/'+encodeURIComponent(p.id)+'/declassify').then(function(){toast('Deklassifizierung widerrufen. Der Link ist ungültig.','red');S.pdc=null;return loadData(true)}).then(function(){renderDetail()}).catch(apiErr);e.stopImmediatePropagation();return}
},true);
['q','fs','so'].forEach(function(id){$('#'+id).addEventListener('input',renderRegister)});
$('#pBody').addEventListener('click',function(e){var tr=e.target.closest('tr[data-p]');if(tr){var rp=find(tr.dataset.p);if(rp)recent('person',rp.id,rp.n);S.selP=tr.dataset.p;S.fileEdit=null;S.add=false;S.editP=null;S.confirmDel=null;renderRegister()}});
$('#pBody').addEventListener('keydown',function(e){if(e.key==='Enter'){var tr=e.target.closest('tr[data-p]');if(tr){S.selP=tr.dataset.p;S.add=false;S.editP=null;renderRegister()}}});
$('#addP').addEventListener('click',function(){S.add=true;S.editP=null;renderRegister();var n=$('#nName');if(n)n.focus()});
function today(){var d=new Date();return pad(d.getDate())+'.'+pad(d.getMonth()+1)+'.'}
$('#pDetail').addEventListener('input',function(e){if(e.target.id==='nPow')$('#nPowV').textContent=e.target.value});
$('#pDetail').addEventListener('submit',function(e){
  e.preventDefault();if(!S.db||!P('persons'))return;
  var n=$('#nName').value.trim();if(!n)return;
  var data={n:n,r:$('#nRank').value,s:$('#nState').value,p:num($('#nPow').value,50),l:$('#nLoc').value.trim()||'Unbekannt',seen:today(),note:$('#nNote').value.trim()||'Keine Notiz.',sp:$('#nSp').value.trim(),look:$('#nLook').value.trim(),extra:readExtra(),kos:$('#nKos').checked,watch:false,ts:Date.now()};
  var gv=readVis('pv');if(gv!==undefined)data.groups=gv;
  if(S.editP){var eid=S.editP;delete data.watch;delete data.ts;delete data.seen;
    S.db.collection('persons').doc(eid).update(data).then(function(){S.editP=null;toast('Akte von '+n+' gespeichert.','cyan');renderRegister()}).catch(writeErr);return}
  S.db.collection('persons').add(data).then(function(ref){S.add=false;S.selP=ref.id;toast(n+' wurde ins Register aufgenommen.','cyan');renderRegister()}).catch(writeErr);
});
$('#pDetail').addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;var a=b.dataset.act;
  if(/^f(new|edit|cancel|save|del)$/.test(a)){fileAct(a,b);return}
  if(a==='xadd'){var xl=$('#xList');if(xl.children.length>=20){toast('Höchstens 20 weitere Felder.','red');return}xl.insertAdjacentHTML('beforeend',xRow());var ks=xl.querySelectorAll('.xk');ks[ks.length-1].focus();return}
  if(a==='xdel'){var xr=b.closest('.xrow');if(xr)xr.remove();return}
  if(a==='cancelAdd'){S.add=false;S.editP=null;renderRegister();return}
  if(a==='edit'){S.editP=S.selP;S.add=false;renderRegister();var nn=$('#nName');if(nn)nn.focus();return}
  if(a==='seed'){seedDefaults();return}
  var p=find(S.selP);if(!p||!S.db||!(P('persons')||(P('mark')&&(a==='kos'||a==='watch'))))return;var ref=S.db.collection('persons').doc(p.id);
  if(a==='kos'){var nk=!p.kos;if(nk&&!confirm('KoS (Kill on Sight) für '+p.n+' setzen?'))return;ref.update({kos:nk}).then(function(){toast(nk?p.n+' ist jetzt KoS (Kill on Sight).':'KoS für '+p.n+' aufgehoben.',nk?'red':'cyan')}).catch(writeErr);return}
  if(a==='watch')ref.update({watch:!p.watch}).then(function(){toast(!p.watch?p.n+' wird beschattet.':'Beschattung von '+p.n+' beendet.','cyan')}).catch(writeErr);
  if(a==='flag')ref.update({s:firstThreat()}).then(function(){toast(p.n+' als Gefahr markiert ('+firstThreat()+').','red')}).catch(writeErr);
  if(a==='remove'){
    if(S.confirmDel!==p.id){S.confirmDel=p.id;renderDetail();setTimeout(function(){if(S.confirmDel===p.id){S.confirmDel=null;renderDetail()}},4000);return}
    S.confirmDel=null;ref.delete().then(function(){S.selP=null;toast(p.n+' wurde aus dem Register entfernt.','red')}).catch(writeErr);
  }
});
function seedDefaults(){
  if(!S.db||!S.canWrite)return;toast('Standarddaten werden geladen.');
  DEF_PERSONS.reduce(function(pr,p){return pr.then(function(){var o=clone(p);o.watch=false;o.ts=Date.now();return S.db.collection('persons').add(o)})},Promise.resolve()).catch(writeErr);
}

/* ---------- Berichte ---------- */
function rx(s){return esc(s).replace(/\[\[(.+?)\]\]/g,'<span class="rx">$1</span>')}
function clsTag(c){return '<span class="tag '+String(c).toLowerCase()+'">'+esc(c)+'</span>'}
function docItem(d,i){return '<button class="item" data-doc="'+i+'"><div class="r1"><span><span class="tag '+tagCls(d.t)+'">'+esc(d.t)+'</span> '+clsTag(d.cls)+'</span><span class="dt">'+esc(d.d)+'</span></div><div class="ti">'+esc(d.ti)+'</div><div class="by">'+esc(d.byName||d.by)+(d.files&&d.files.length?' · '+d.files.length+(d.files.length===1?' Anhang':' Anhänge'):'')+'</div></button>'}
function repById(id){for(var i=0;i<S.reports.length;i++)if(S.reports[i].id===id)return S.reports[i];return null}
function canEditRep(d){return P('reports')&&(d.by===S.who||P('others'))}
function repFilesHtml(d){
  if(!S.hosted)return '';
  var fl=(d.files||[]).slice().sort(function(a,b){return (b.ts||0)-(a.ts||0)});
  var form=function(f){return '<div class="fl" style="padding:12px;display:grid;gap:8px"><div class="field"><label for="raTi">TITEL DES ANHANGS</label><input id="raTi" type="text" maxlength="120" value="'+esc(f?f.title:'')+'"></div><div class="field"><label for="raTx">INHALT (FREI SCHREIBBAR)</label><textarea id="raTx" rows="6" maxlength="8000">'+esc(f?f.text:'')+'</textarea></div>'+visPicker('rav',f?f.groups:[])+'<div style="display:flex;gap:8px"><button class="btn sm" type="button" data-act="rfsave">Speichern</button><button class="btn sm ghost" type="button" data-act="rfcancel">Abbrechen</button></div></div>'};
  return '<div style="display:grid;gap:8px;margin-top:14px"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;font-size:14px">Anhänge ('+fl.length+')</h3>'+(P('reports')&&S.rfEdit!=='new'?'<button class="btn sm" type="button" data-act="rfnew">+ Anhang</button>':'')+'</div>'+
   (S.rfEdit==='new'?form(null):'')+
   (fl.length?fl.map(function(f){
     if(S.rfEdit===f.id)return form(f);
     return '<details class="fl"'+(S.fdc===f.id?' open':'')+'><summary><span><b>'+esc(f.title)+'</b>'+visChip(f.groups)+'</span><span class="muted">'+esc(fDate(f.ts))+' · '+esc(f.byName||f.by||'')+'</span></summary><div class="fb">'+fdos(f,'ANHANG','Bericht',['Zu Bericht',d.ti],true)+(f.edited?'<span class="muted" style="font-size:11px">Bearbeitet am '+esc(fDate(f.edited))+'</span>':'')+fdcBtn(f,'reports',d.id)+fdcBox(f,'reports',d.id)+(P('reports')&&(f.by===S.who||P('others'))?'<div style="display:flex;gap:8px"><button class="btn sm ghost" type="button" data-act="rfedit" data-f="'+esc(f.id)+'">Bearbeiten</button><button class="btn sm danger" type="button" data-act="rfdel" data-f="'+esc(f.id)+'">Löschen</button></div>':'')+'</div></details>'}).join(''):'<p class="muted" style="margin:0;font-size:12px">Noch keine Anhänge.</p>')+'</div>'}
function repFileAct(a,b,d){
  var base='/api/reports/'+encodeURIComponent(d.id)+'/files';
  if(a==='rfnew'){S.rfEdit='new'}else if(a==='rfedit'){S.rfEdit=b.dataset.f}else if(a==='rfcancel'){S.rfEdit=null}
  else if(a==='rfsave'){var x={title:$('#raTi').value.trim(),text:$('#raTx').value.trim()},gv=readVis('rav');if(gv!==undefined)x.groups=gv;if(!x.text){toast('Der Inhalt des Anhangs fehlt.','red');return}
    api(S.rfEdit==='new'?'POST':'PATCH',S.rfEdit==='new'?base:base+'/'+encodeURIComponent(S.rfEdit),x).then(function(){S.rfEdit=null;return loadData(true)}).then(function(){renderReports();toast('Anhang gespeichert.','cyan')}).catch(apiErr);return}
  else if(a==='rfdel'){if(!confirm('Diesen Anhang wirklich löschen?'))return;api('DELETE',base+'/'+encodeURIComponent(b.dataset.f)).then(function(){return loadData(true)}).then(function(){renderReports();toast('Anhang gelöscht.','red')}).catch(apiErr);return}
  renderReports();var t=$('#raTi');if(t)t.focus()}
function renderReports(){
  var tabs=['Alle'].concat(CFG.rtypes);
  $('#rTabs').innerHTML=tabs.map(function(t){return '<button data-tab="'+t+'" aria-pressed="'+(S.tab===t)+'">'+t+'</button>'}).join('');
  var list=S.reports.filter(function(d){return S.tab==='Alle'||d.t===S.tab});
  $('#rList').innerHTML=list.length?list.map(function(d){
    return docItem(d,d.id).replace('class="item"','class="item'+(S.rep===d.id?' sel':'')+'"').replace('data-doc','data-rep')}).join('')
    :'<p class="muted" style="padding:18px">Noch keine Berichte'+(S.tab==='Alle'?'':' dieser Art')+'.'+(P('reports')?' Mit „Neuer Bericht“ legst du den ersten an.':'')+'</p>';
  var rd=$('#reader');
  if(S.repEdit){
    var e=S.repEdit,d=e.id?repById(e.id):null,CLSP={'Offen':'open','Intern':'intern','Vertraulich':'secret','Geheim':'secret'};
    rd.innerHTML='<form class="rform" id="rForm"><h3>'+(d?'Bericht bearbeiten':'Neuer Bericht')+'</h3>'+
     '<div class="field"><label for="rTi">TITEL</label><input id="rTi" type="text" maxlength="120" required value="'+esc(d?d.ti:'')+'"></div>'+
     '<div class="field"><label for="rT">ART</label><select id="rT">'+CFG.rtypes.map(function(t){return '<option'+(d&&d.t===t?' selected':'')+'>'+esc(t)+'</option>'}).join('')+'</select></div>'+
     '<div class="field"><label for="rC">GEHEIMHALTUNGSSTUFE</label><select id="rC">'+CLASSES.filter(function(c){return !S.hosted||P(CLSP[c])}).map(function(c){return '<option'+((d?d.cls:'Intern')===c?' selected':'')+'>'+c+'</option>'}).join('')+'</select>'+
       '<span class="muted" style="font-size:12px">Wer welche Stufe lesen darf, legt die Schatten Leitung unter Konto → Gruppen und Rechte fest (Offen lesen, Intern lesen, Vertraulich lesen).</span></div>'+
     '<div class="field"><label for="rB">TEXT</label><textarea id="rB" maxlength="8000" required>'+esc(d?d.body:'')+'</textarea>'+
       '<span class="muted" style="font-size:12px">Leerzeile = neuer Absatz. Stellen in [[doppelten Klammern]] werden geschwärzt. Mit @[ verknüpfst du Personen, Berichte und Operationen.</span></div>'+
     '<div class="field"><label>ZUSATZFELDER (EIGENER TITEL)</label><div id="xList" style="display:grid;gap:8px">'+((d&&d.extra)||[]).map(xRow).join('')+'</div><div><button class="btn sm ghost" type="button" data-act="xadd">+ Zusatzfeld hinzufügen</button></div><span class="muted" style="font-size:12px">Eigene Felder mit selbst gewähltem Titel, z. B. Einsatzort, Zeugen, Beteiligte, Ergebnis. Stellen in [[doppelten Klammern]] werden auch hier geschwärzt.</span></div>'+
     '<div class="rtools"><button class="btn" type="submit">Speichern</button><button class="btn ghost" type="button" data-act="rCancel">Abbrechen</button></div></form>';
    return;
  }
  var d2=S.rep?repById(S.rep):null;
  if(!d2){rd.innerHTML='<p class="muted">'+(S.reports.length?'Wähle links einen Bericht.':'Hier erscheint der Bericht, den du auswählst.')+'</p>';return}
  var open=rd.classList.contains('open'),tools='';
  if(d2.body.indexOf('[[')>=0&&P('others'))tools+='<button class="btn sm" data-act="declass">'+(open?'Wieder schwärzen':'Schwärzungen aufheben')+'</button>';
  if(H.user&&H.user.decl)tools+='<button class="btn sm" data-act="dcOpen">'+(d2.dc?'Deklassifizierung verwalten':'Deklassifizieren')+'</button>';
  if(canEditRep(d2))tools+='<button class="btn sm" data-act="rEdit">Bearbeiten</button><button class="btn sm danger" data-act="rDel">'+(S.confirmRep===d2.id?'Wirklich löschen?':'Löschen')+'</button>';
  rd.innerHTML=wdos({kick:'BERICHT · '+String(d2.t).toUpperCase(),tag:d2.cls,title:d2.ti,no:wno(d2.id),ts:d2.ts,meta:[['Autor',d2.byName||d2.by],['Art',d2.t]].concat(d2.edited?[['Bearbeitet',d2.edited]]:[]),rows:(d2.extra||[]).map(function(x){return [x.k,x.v,true]}),text:d2.body,rx:true})+(tools?'<div class="rtools">'+tools+'</div>':'')+dcBox(d2)+repFilesHtml(d2);
}
function dcLink(d){return d.dc&&d.dc.token?location.origin+'/d/'+d.dc.token:''}
function dcBlackAct(a,root){var ta=S.dcLast&&document.body.contains(S.dcLast)?S.dcLast:$('#dcBody',root);var s0=ta.selectionStart,e0=ta.selectionEnd;if(s0===e0){toast('Erst Text im Feld markieren.','red');return}var sel=ta.value.slice(s0,e0);var ns=a==='dcBlack'?'[['+sel.replace(/\[\[|\]\]/g,'')+']]':sel.replace(/\[\[|\]\]/g,'');var before=ta.value.slice(0,s0),after=ta.value.slice(e0);if(a==='dcUnblack'){var ob=before.lastIndexOf('[['),cb=before.lastIndexOf(']]');if(ob>cb&&after.indexOf(']]')>=0&&(after.indexOf('[[')<0||after.indexOf(']]')<after.indexOf('[['))){before=before.slice(0,ob)+before.slice(ob+2);after=after.replace(']]','')}}ta.value=before+ns+after;ta.focus();ta.setSelectionRange(before.length,before.length+ns.length);}
function dcSaveAct(coll,d,root,after,urlO,nmO){
  var pw=$('#dcPw',root).value;if(pw.length<8){toast('Das Passwort braucht mindestens 8 Zeichen.','red');return}
  var db2=$('#dcBody',root).value;if(H.user.role!=='owner'&&db2.indexOf('[[')<0){toast('Bitte zuerst eigenhändig schwärzen: mindestens eine Stelle in [[Klammern]] setzen.','red');return}
  var exs=[];$$('#dcEx>div',root).forEach(function(r){exs.push({k:r.querySelector('.dcExK').value,v:r.querySelector('.dcExV').value})});
  var nm=nmO||(coll==='persons'?'Akte':'Bericht'),snd=$('#dcSend',root);
  api('POST',urlO||('/api/'+coll+'/'+encodeURIComponent(d.id)+'/declassify'),{password:pw,body:db2,extra:exs,sendRis:!!(snd&&snd.checked)}).then(function(j){toast(j&&j.sent?nm+' deklassifiziert und an das RIS gesendet.':nm+' deklassifiziert. Link und Passwort einzeln weitergeben.','cyan');return loadData(true)}).then(after).catch(apiErr)}
function dcBox(d){
  var h2='';
  if(d.dc)h2+='<div class="chip cyan" style="margin-top:10px">Deklassifiziert durch Wächter ID '+esc(d.dc.by)+'</div>';
  if(S.dcForm!==d.id||!(H.user&&H.user.decl))return h2;
  return h2+dcFormHtml(d)}
function dcFormHtml(d){
  var lk=dcLink(d);
  return '<div class="rform"'+(d.fk?' data-fk="'+esc(d.fk)+'" data-fc="'+esc(d.fc)+'" data-fp="'+esc(d.fp)+'"':'')+' style="margin-top:12px;padding:12px;border:1px solid var(--line2);display:grid;gap:8px"><b>Deklassifizierung</b>'+
   '<span class="muted" style="font-size:12px">Der Bericht wird (ohne Anhänge) unter einem Link bereitgestellt. Abrufbar nur mit Link UND dem Passwort, das du jetzt festlegst. Der Stand wird beim Deklassifizieren eingefroren.'+(d.pk===true?' Veröffentlicht werden die Stammdaten, Aussehen, Notiz und die weiteren Felder. Beschattung, KoS, Aufträge und Dateien der Akte bleiben außen vor.':'')+'</span>'+
   '<div class="rtools"><button class="btn sm" type="button" data-act="dcBlack">▮ Schwärzen</button><button class="btn sm ghost" type="button" data-act="dcUnblack">Schwärzung aufheben</button><span class="muted" style="font-size:12px">Text im Feld mit der Maus markieren (Linksklick und ziehen), dann „Schwärzen“ klicken.</span></div>'+
   '<div class="field"><label for="dcBody">'+(d.pk==='file'?'TEXT':(d.pk?'AKTENTEXT':'BERICHTSTEXT'))+'</label><textarea id="dcBody" class="dcT" maxlength="8000" rows="8">'+esc(d.body)+'</textarea><span class="muted" style="font-size:12px">'+(H.user.role==='owner'?'Optional für die Schatten Leitung: Stellen in [[doppelten Klammern]] werden im öffentlichen Bericht geschwärzt, ohne Klammern bleibt alles lesbar.':'Pflicht: Jeder Bericht, der nicht von der Schatten Leitung deklassifiziert wird, muss eigenhändig geschwärzt werden. Setze die zu schwärzenden Stellen in [[doppelte Klammern]] (mindestens eine). Der Text selbst darf nicht verändert werden.')+'</span></div>'+
   ((d.extra||[]).length?'<div class="field"><label>ZUSATZFELDER</label><div id="dcEx" style="display:grid;gap:8px">'+d.extra.map(function(x,i){return '<div><input type="text" class="dcT dcExK" maxlength="60" value="'+esc(x.k)+'"><textarea class="dcT dcExV" maxlength="2000" rows="2">'+esc(x.v)+'</textarea></div>'}).join('')+'</div></div>':'')+
   (lk?'<div class="field"><label>LINK</label><input type="text" readonly id="dcLink" value="'+esc(lk)+'"></div>':'')+
   '<div class="field"><label for="dcPw">PASSWORT (8–100 Zeichen, legst du fest)</label><input type="text" id="dcPw" minlength="8" maxlength="100" autocomplete="off" placeholder="neues Passwort für diesen Bericht"></div>'+
   ((H.user&&H.user.perms&&H.user.perms.ris&&!H.user.ris)?'<label class="prchk"><input type="checkbox" id="dcSend"> Zusätzlich an das RIS senden (Link und Passwort erscheinen im Reiter „RIS Kooperation“)</label>':'')+
   '<div class="rtools"><button class="btn sm" data-act="dcSave">'+(d.dc?'Neues Passwort setzen / Stand erneuern':'Deklassifizieren')+'</button>'+(lk?'<button class="btn sm ghost" data-act="dcCopy">Link kopieren</button>':'')+(d.dc?'<button class="btn sm danger" data-act="dcRevoke">Widerrufen</button>':'')+'<button class="btn sm ghost" data-act="dcClose">Schließen</button></div></div>';
}
$('#rTabs').addEventListener('click',function(e){var b=e.target.closest('[data-tab]');if(b){S.tab=b.dataset.tab;renderReports()}});
$('#rList').addEventListener('click',function(e){var b=e.target.closest('[data-rep]');if(b){S.rep=b.dataset.rep;S.repEdit=null;S.rfEdit=null;S.confirmRep=null;$('#reader').classList.remove('open');renderReports()}});
$('#rNew').addEventListener('click',function(){if(!P('reports'))return;S.repEdit={id:null};renderReports();var t=$('#rTi');if(t)t.focus()});
$('#reader').addEventListener('focusin',function(e){if(e.target.classList&&e.target.classList.contains('dcT'))S.dcLast=e.target});
$('#reader').addEventListener('mousedown',function(e){var b=e.target.closest('[data-act=dcBlack],[data-act=dcUnblack]');if(b)e.preventDefault()});
$('#reader').addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;var a=b.dataset.act,d=S.rep?repById(S.rep):null;
  if(a==='declass'){var r=$('#reader');r.classList.toggle('open');toast(r.classList.contains('open')?'Freigabe erteilt: Schwärzungen aufgehoben.':'Schwärzungen wiederhergestellt.',r.classList.contains('open')?'cyan':'');renderReports();return}
  if(a==='xadd'){var xl=$('#xList');if(xl.children.length>=20){toast('Höchstens 20 Zusatzfelder.','red');return}xl.insertAdjacentHTML('beforeend',xRow());var ks=xl.querySelectorAll('.xk');ks[ks.length-1].focus();return}
  if(a==='xdel'){var xr=b.closest('.xrow');if(xr)xr.remove();return}
  if(a==='dcOpen'){S.dcForm=S.dcForm===(d&&d.id)?null:(d&&d.id);renderReports();return}
  if(a==='dcBlack'||a==='dcUnblack'){dcBlackAct(a,$('#reader'));return}
  if(a==='dcClose'){S.dcForm=null;renderReports();return}
  if(a==='dcCopy'){var lk=dcLink(d);if(navigator.clipboard)navigator.clipboard.writeText(lk).then(function(){toast('Link kopiert.','cyan')},function(){toast('Kopieren nicht möglich.','red')});return}
  if(a==='dcSave'&&d){dcSaveAct('reports',d,$('#reader'),function(){S.dcForm=d.id;renderReports()});return}
  if(a==='dcRevoke'&&d){api('DELETE','/api/reports/'+encodeURIComponent(d.id)+'/declassify').then(function(){toast('Deklassifizierung widerrufen. Der Link ist ungültig.','red');S.dcForm=null;return loadData(true)}).then(function(){renderReports()}).catch(apiErr);return}
  if(a==='rCancel'){S.repEdit=null;renderReports();return}
  if(!d)return;
  if(/^rf(new|edit|cancel|save|del)$/.test(a)){repFileAct(a,b,d);return}
  if(a==='rEdit'){S.repEdit={id:d.id};renderReports();return}
  if(a==='rDel'){
    if(S.confirmRep!==d.id){S.confirmRep=d.id;renderReports();return}
    S.confirmRep=null;
    S.db.collection('reports').doc(d.id).delete().then(function(){S.rep=null;toast('Bericht gelöscht.','');renderReports();renderDash()}).catch(writeErr);
  }
});
$('#reader').addEventListener('submit',function(e){
  if(e.target.id!=='rForm')return;e.preventDefault();if(!S.db||!P('reports'))return;
  var data={ti:$('#rTi').value.trim(),t:$('#rT').value,cls:$('#rC').value,body:$('#rB').value.trim(),extra:readExtra()};
  if(!data.ti||!data.body)return;
  var id=S.repEdit&&S.repEdit.id,col=S.db.collection('reports');
  var p=id?col.doc(id).update(data).then(function(){return {id:id}}):col.add(data);
  p.then(function(ref){S.rep=ref.id;S.repEdit=null;toast(id?'Bericht gespeichert.':'Bericht angelegt.','cyan');renderReports();renderDash()}).catch(writeErr);
});
$('#dashDocs').addEventListener('click',function(e){var b=e.target.closest('[data-doc]');if(b){var rd=S.reports.filter(function(x){return x.id===b.dataset.doc})[0];if(rd)recent('report',rd.id,rd.ti);S.rep=b.dataset.doc;S.repEdit=null;$('#reader').classList.remove('open');go('berichte')}});

/* ---------- Karte: Anzeige ---------- */
function nodeAt(e){var r=mapO.el.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,best=null,bd=22;
  mapHit.forEach(function(h){var d=Math.hypot(h.x-x,h.y-y);if(d<bd){bd=d;best=h.k}});return best}
function nodeByKey(k){var n=mapData().nodes;for(var i=0;i<n.length;i++)if(n[i].k===k)return n[i];return null}
function renderNode(){
  var el=$('#nodeInfo'),m=mapData(),n=S.selN?nodeByKey(S.selN):null;
  if(S.selN&&!n)S.selN=null;
  if(S.editing){
    if(!n){el.innerHTML='<h2>Bearbeitungsmodus</h2><p class="muted" style="margin:0">Wähle ein System zum Ändern, ziehe es an eine neue Position oder setze mit „System setzen“ ein neues.</p>';return}
    el.innerHTML='<h2>System bearbeiten</h2>'+
     '<div class="field"><label for="eName">NAME</label><input id="eName" type="text" maxlength="40" value="'+esc(n.id)+'"></div>'+
     '<div class="field"><label for="eState">STATUS</label><select id="eState">'+stNames().map(function(s){return '<option'+(s===n.s?' selected':'')+'>'+esc(s)+'</option>'}).join('')+'</select></div>'+
     '<div class="field"><label for="eInfo">LAGE</label><textarea id="eInfo" rows="4" maxlength="300">'+esc(n.i)+'</textarea></div>'+
     '<div><button class="btn sm danger" data-act="delNode">'+(S.confirmNode?'Wirklich löschen?':'System löschen')+'</button></div>';
    return;
  }
  if(!n){el.innerHTML='<h2>Kein System gewählt</h2><p class="muted" style="margin:0">Klicke auf einen Punkt der Karte. Verbindungen des Systems leuchten auf.</p>';return}
  var links=m.edges.filter(function(e){return e[0]===n.k||e[1]===n.k}).map(function(e){var o=nodeByKey(e[0]===n.k?e[1]:e[0]);return o?esc(o.id):''}).filter(Boolean);
  el.innerHTML='<div class="ph"><h2 style="overflow-wrap:anywhere">'+esc(n.id)+'</h2><span class="chip '+(stChip(n.s)||'amber')+'">'+esc(n.s)+'</span></div><p style="margin:0;color:#e0e0e0;overflow-wrap:anywhere">'+esc(n.i)+'</p><dl class="kv"><dt>Routen</dt><dd>'+(links.join(', ')||'keine')+'</dd></dl>'+nodePersons(n)+nodeActs(n);
}
function nodePersons(n){
  var lc=String(n.id).toLowerCase(),L=S.persons.filter(function(p){return String(p.l||'').toLowerCase()===lc});
  if(!L.length)return '';
  return '<div><h4 style="margin:6px 0">PERSONEN VOR ORT ('+L.length+')</h4><div style="display:flex;flex-wrap:wrap;gap:6px">'+L.slice(0,20).map(function(p){return '<a class="chip xl" href="#" data-xl="person|'+esc(p.id)+'">'+esc(p.n)+'</a>'}).join('')+(L.length>20?'<span class="muted" style="font-size:12px">… und '+(L.length-20)+' weitere</span>':'')+'</div></div>';
}
$('#nodeInfo').addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;var a=b.dataset.act,n=S.selN?nodeByKey(S.selN):null;if(!n)return;
  if(a==='delNode'){
    if(!S.confirmNode){S.confirmNode=true;renderNode();setTimeout(function(){if(S.confirmNode){S.confirmNode=false;if(S.editing)renderNode()}},4000);return}
    S.draft.nodes=S.draft.nodes.filter(function(x){return x.k!==n.k});
    S.draft.edges=S.draft.edges.filter(function(x){return x[0]!==n.k&&x[1]!==n.k});
    S.selN=null;S.confirmNode=false;markDirty();renderNode();return;
  }
  if(a==='send'){S.opDraft=n.k;renderNode();var f=$('#opName');if(f)f.focus();return}
  if(a==='opCancel'){S.opDraft=null;renderNode();return}
});
$('#nodeInfo').addEventListener('submit',function(e){
  if(e.target.id!=='opForm')return;e.preventDefault();
  var n=S.selN?nodeByKey(S.selN):null,nm=$('#opName').value.trim(),c=$('#opCell').value.trim();
  if(!n||!nm||!c)return;newOp(n,nm,c,readVis('ov'));
});
$('#nodeInfo').addEventListener('input',function(e){
  if(!S.editing)return;var n=nodeByKey(S.selN);if(!n)return;
  if(e.target.id==='eName')n.id=e.target.value;
  if(e.target.id==='eState')n.s=e.target.value;
  if(e.target.id==='eInfo')n.i=e.target.value;
  markDirty();
});

/* ---------- Karte: Editor (nur mit Editor-Recht) ---------- */
function syncMap(){
  var ed=S.editing;
  $('#mEdit').hidden=ed||!P('map');
  $('#mapBar').hidden=!ed;
  mapO.el.classList.toggle('editing',ed);
  $('#mAdd').setAttribute('aria-pressed',String(S.tool==='add'));
  $('#mLink').setAttribute('aria-pressed',String(S.tool==='link'));
  $('#mSave').disabled=!S.dirty;
  $('#mDiscard').textContent=S.confirmDisc?'Wirklich verwerfen?':(S.dirty?'Verwerfen':'Abbrechen');
  $('#mHint').textContent=S.tool==='add'?'Klicke auf die Karte, um ein neues System zu setzen.':(S.tool==='link'?(S.linkFrom?'Wähle das zweite System. Besteht die Route schon, wird sie entfernt.':'Wähle das erste System der Route.'):'Ziehe Systeme an eine neue Position oder wähle eines zum Bearbeiten.');
  $('#mapLead').textContent=P('map')?'Wähle ein System. Mit „Karte bearbeiten“ passt du Systeme und Routen an.':'Wähle ein System, um Lage und Einsatzoptionen zu sehen. Bearbeiten dürfen nur Spektral Rat und Schatten Leitung.';
}
$('#mPreset').addEventListener('click',function(){
  if(!S.editing)return;if(mapData().nodes.length&&!confirm('Den Entwurf durch die Klonkriege-Karte ersetzen? Gespeichert wird erst mit „Speichern“.'))return;
  S.draft=clone(DEF_MAP);S.selN=null;S.linkFrom=null;markDirty();renderNode();toast('Klonkriege-Karte geladen. Zum Übernehmen „Speichern“.','cyan');
});
function markDirty(){S.dirty=true;S.confirmDisc=false;syncMap()}
function enterEdit(){
  if(!P('map'))return;S.editing=true;S.draft=clone(S.map);S.tool='select';S.dirty=false;S.linkFrom=null;S.confirmNode=false;S.confirmDisc=false;syncMap();renderNode();
}
function leaveEdit(){S.editing=false;S.draft=null;S.tool='select';S.dirty=false;S.linkFrom=null;S.confirmNode=false;S.confirmDisc=false;syncMap();renderNode();renderLocs()}
function setTool(t){S.tool=S.tool===t?'select':t;S.linkFrom=null;syncMap()}
function newKey(){return 'n'+Date.now().toString(36)+Math.floor(Math.random()*1000).toString(36)}
function toggleEdge(a,b){
  var ed=S.draft.edges,i=-1;
  for(var j=0;j<ed.length;j++)if((ed[j][0]===a&&ed[j][1]===b)||(ed[j][0]===b&&ed[j][1]===a))i=j;
  if(i>-1){ed.splice(i,1);toast('Route entfernt.')}else{ed.push([a,b]);toast('Route gezogen.','cyan')}
  markDirty();
}
function saveMap(){
  if(!S.editing||!S.dirty||!S.db||!P('map'))return;
  var d=S.draft;
  if(d.nodes.some(function(n){return !String(n.id).trim()})){toast('Jedes System braucht einen Namen.','red');return}
  if(d.nodes.length>60){toast('Maximal 60 Systeme.','red');return}
  S.db.doc('map/layout').set({nodes:d.nodes.map(function(n){return {k:n.k,id:String(n.id).trim(),x:+n.x,y:+n.y,s:n.s,i:String(n.i||'')}}),edges:d.edges,rev:Date.now()}).then(function(){
    S.map=clone(d);leaveEdit();toast('Karte gespeichert. Alle sehen die neue Lage.','cyan');renderCards();
  }).catch(writeErr);
}
$('#mEdit').addEventListener('click',enterEdit);
$('#mAdd').addEventListener('click',function(){setTool('add')});
$('#mLink').addEventListener('click',function(){setTool('link')});
$('#mSave').addEventListener('click',saveMap);
$('#mDiscard').addEventListener('click',function(){
  if(S.dirty&&!S.confirmDisc){S.confirmDisc=true;syncMap();setTimeout(function(){if(S.confirmDisc){S.confirmDisc=false;syncMap()}},4000);return}
  leaveEdit();toast('Änderungen verworfen.');
});
var drag=null;
var pan=null;
mapO.el.addEventListener('wheel',function(e){
  if(e.deltaY>0&&Z.z<=.2501)return;
  e.preventDefault();var r=mapO.el.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,oz=Z.z;
  Z.z=Math.min(8,Math.max(.25,Z.z*(e.deltaY<0?1.2:1/1.2)));var f=Z.z/oz;Z.x=mx-(mx-Z.x)*f;Z.y=my-(my-Z.y)*f;zClamp(mapO.w,mapO.h);
},{passive:false});
mapO.el.addEventListener('dblclick',function(){Z.z=1;Z.x=0;Z.y=0});
mapO.el.addEventListener('pointerdown',function(e){
  if(nodeAt(e)!==null||(S.editing&&S.tool!=='select'))return;
  pan={sx:e.clientX,sy:e.clientY,zx:Z.x,zy:Z.y,moved:false};try{mapO.el.setPointerCapture(e.pointerId)}catch(x){}
},true);
mapO.el.addEventListener('pointermove',function(e){
  if(!pan)return;var dx=e.clientX-pan.sx,dy=e.clientY-pan.sy;
  if(Math.abs(dx)+Math.abs(dy)>4)pan.moved=true;
  if(pan.moved){Z.x=pan.zx+dx;Z.y=pan.zy+dy;zClamp(mapO.w,mapO.h);e.stopImmediatePropagation()}
},true);
mapO.el.addEventListener('pointerup',function(){setTimeout(function(){pan=null},0)},true);
mapO.el.addEventListener('click',function(e){if(pan&&pan.moved){e.stopImmediatePropagation();e.preventDefault()}},true);
mapO.el.addEventListener('pointerdown',function(e){
  if(!S.editing)return;
  var k=nodeAt(e);
  if(S.tool==='add'){
    if(k!==null)return;
    var r=mapO.el.getBoundingClientRect(),w=mapO.w,h=mapO.h;
    var x=Math.min(2.4,Math.max(-1.4,((e.clientX-r.left-Z.x)/Z.z-16)/(w-32))),y=Math.min(2.4,Math.max(-1.4,((e.clientY-r.top-Z.y)/Z.z-24)/(h-48)));
    if(S.draft.nodes.length>=60){toast('Maximal 60 Systeme.','red');return}
    var n={k:newKey(),id:'Neues System',x:x,y:y,s:defState(),i:'Noch keine Lage bekannt.'};
    S.draft.nodes.push(n);S.selN=n.k;S.tool='select';markDirty();renderNode();
    var inp=$('#eName');if(inp){inp.focus();inp.select()}
    return;
  }
  if(S.tool==='link'){
    if(k===null){S.linkFrom=null;syncMap();return}
    if(!S.linkFrom){S.linkFrom=k;S.selN=k}
    else if(S.linkFrom!==k){toggleEdge(S.linkFrom,k);S.linkFrom=null;S.selN=k}
    else S.linkFrom=null;
    syncMap();renderNode();return;
  }
  S.selN=k;S.confirmNode=false;
  if(k!==null){drag={k:k};try{mapO.el.setPointerCapture(e.pointerId)}catch(x){}}
  renderNode();
});
mapO.el.addEventListener('pointermove',function(e){
  if(drag&&S.editing){
    var n=nodeByKey(drag.k);if(!n)return;
    var r=mapO.el.getBoundingClientRect(),w=mapO.w,h=mapO.h;
    n.x=Math.min(2.4,Math.max(-1.4,((e.clientX-r.left-Z.x)/Z.z-16)/(w-32)));n.y=Math.min(2.4,Math.max(-1.4,((e.clientY-r.top-Z.y)/Z.z-24)/(h-48)));
    if(!S.dirty)markDirty();else S.dirty=true;
    return;
  }
  S.hovN=nodeAt(e);this.style.cursor=S.hovN!==null?(S.editing?'grab':'pointer'):'crosshair';
});
function endDrag(){drag=null}
mapO.el.addEventListener('pointerup',endDrag);mapO.el.addEventListener('pointercancel',endDrag);
mapO.el.addEventListener('click',function(e){if(S.editing)return;S.selN=nodeAt(e);renderNode()});

/* ---------- Operationen ---------- */
var cells=['Einsatzgebiet Eins','Einsatzgebiet Zwei','Einsatzgebiet Drei','Einsatzgebiet Vier','Einsatzgebiet Fünf'],opNames=['Falkenauge','Aschenwind','Schwarzglas','Morgenrot','Stummer Ruf','Nebelpfad'];
function newOp(n,name,cell,groups){
  if(ops.some(function(o){return o.loc===n.id&&o.p<100})){toast('In '+n.id+' läuft bereits eine Operation.','red');return}
  var o={n:name,c:cell||cells[0],loc:n.id,p:0,ph:0,risk:isThreat(n.s)?'hoch':'mittel'};if(groups!==undefined)o.groups=groups;
  var done=function(){S.opDraft=null;renderNode();toast('„'+name+'“ gestartet. Einsatz in '+n.id+' angeordnet.','cyan')};
  if(S.hosted){
    if(!P('opsStart')){toast('Dir fehlt das Recht „Operationen starten“.','red');return}
    api('POST','/api/ops',o).then(function(){return loadData(true)}).then(done).catch(writeErr);return}
  ops.push(o);done();renderOps();renderOpsMini();renderCards();
}
function nodeActs(n){
  if(S.opDraft===n.k)return '<form id="opForm" class="rform"><div class="field"><label for="opName">NAME DER OPERATION</label><input id="opName" type="text" maxlength="60" required placeholder="z. B. Operation Nachtfalter"></div>'+
    '<div class="field"><label for="opCell">EINSATZGEBIET</label><input id="opCell" type="text" maxlength="40" list="cellList" value="'+esc(cells[0])+'" required><datalist id="cellList">'+cells.map(function(c){return '<option value="'+esc(c)+'">'}).join('')+'</datalist></div>'+
    visPicker('ov',[])+'<div class="rtools"><button class="btn sm" type="submit">Operation starten</button><button class="btn sm ghost" type="button" data-act="opCancel">Abbrechen</button></div></form>';
  return '<div style="display:flex;gap:8px;flex-wrap:wrap">'+((!S.hosted||P('opsStart'))?'<button class="btn sm" data-act="send">Operation starten</button>':'')+'</div>';
}
function opKey(o,i){return o.id!==undefined?o.id:i}
function renderOps(){
  if(S.opEdit!==null&&document.activeElement&&document.activeElement.id==='opRen')return;
  if(S.opVis!=null&&document.querySelector('[data-vis="opv"]'))return;
  $('#opsGrid').innerHTML=ops.map(function(o,i){
    var done=o.p>=100,col=done?'#a4a4a4':(o.risk==='hoch'?'#fb4d6d':'#c2c2c2');
    return '<div class="op"><div class="ph"><span class="nm">'+(S.opEdit===opKey(o,i)?'<input id="opRen" type="text" maxlength="60" value="'+esc(o.n)+'" aria-label="Neuer Name der Operation">':esc(o.n))+'</span><span class="chip '+(done?'cyan':(o.risk==='hoch'?'red':'vio'))+'">'+(done?'Abgeschlossen':'Risiko '+o.risk)+'</span></div>'+
     '<div class="meta">'+esc(o.c)+' · '+esc(o.loc)+visChip(o.groups)+'</div><div class="phases" aria-hidden="true">'+[0,1,2,3,4].map(function(k){return '<i class="'+(k<=opPh(o)?'on':'')+'" title="'+OPH[k]+' ('+k*25+' %)"></i>'}).join('')+'</div>'+
     '<div class="gauge"><div class="l"><span>Phase: '+OPH[opPh(o)]+'</span><b style="color:'+col+'">'+Math.min(o.p,100)+'%</b></div><div class="bar"><i style="width:'+Math.min(o.p,100)+'%;background:'+col+';box-shadow:0 0 12px '+col+'"></i></div></div>'+
     (S.opVis===opKey(o,i)?visPicker('opv',o.groups)+'<div class="acts"><button class="btn sm" data-op="'+i+'" data-a="vissave">Sichtbarkeit speichern</button><button class="btn sm ghost" data-op="'+i+'" data-a="viscancel">Abbrechen</button></div>':'')+'<div class="acts">'+((S.hosted&&!P('opsManage'))?'':S.opEdit===opKey(o,i)?'<button class="btn sm" data-op="'+i+'" data-a="rensave">Name speichern</button><button class="btn sm ghost" data-op="'+i+'" data-a="rencancel">Abbrechen</button>':'<button class="btn sm ghost" data-op="'+i+'" data-a="ren">Umbenennen</button>'+(S.hosted?'<button class="btn sm ghost" data-op="'+i+'" data-a="vis">Sichtbarkeit</button>':'')+(done?'<button class="btn sm ghost" data-op="'+i+'" data-a="archive">Archivieren</button>':'<button class="btn sm" data-op="'+i+'" data-a="adv">Weiter: '+OPH[Math.min(4,opPh(o)+1)]+'</button><button class="btn sm danger" data-op="'+i+'" data-a="abort">Abbrechen</button>'))+'</div></div>'}).join('')||'<div class="panel muted">Keine Operationen aktiv. Wähle auf der Galaxis Karte ein System.</div>';
}
function saveRen(o){
  var f=$('#opRen'),nm=f?f.value.trim():'';if(!nm)return;
  S.opEdit=null;
  if(S.hosted)api('PATCH','/api/ops/'+encodeURIComponent(o.id),{n:nm}).then(function(){return loadData(true)}).then(function(){toast('Operation umbenannt.','cyan')}).catch(writeErr);
  else{o.n=nm;toast('Operation umbenannt.','cyan');renderOps();renderOpsMini();renderCards()}
}
$('#opsGrid').addEventListener('keydown',function(e){
  if(e.target.id!=='opRen')return;
  if(e.key==='Enter'){e.preventDefault();var o=null;ops.forEach(function(x,i){if(opKey(x,i)===S.opEdit)o=x});if(o)saveRen(o)}
  if(e.key==='Escape'){S.opEdit=null;renderOps()}
});
$('#opsGrid').addEventListener('click',function(e){
  var b=e.target.closest('[data-op]');if(!b)return;var i=+b.dataset.op,o=ops[i];
  if(o&&(!S.hosted||P('opsManage'))){
    var ra=b.dataset.a;
    if(ra==='ren'){S.opEdit=opKey(o,i);renderOps();var f=$('#opRen');if(f){f.focus();f.select()}return}
    if(ra==='rencancel'){S.opEdit=null;renderOps();return}
    if(ra==='vis'){S.opVis=opKey(o,i);renderOps();return}
    if(ra==='viscancel'){S.opVis=null;renderOps();return}
    if(ra==='vissave'){var ogv=readVis('opv');S.opVis=null;api('PATCH','/api/ops/'+encodeURIComponent(o.id),{groups:ogv||[]}).then(function(){return loadData(true)}).then(function(){renderOps();toast('Sichtbarkeit von '+o.n+' gespeichert.','cyan')}).catch(writeErr);return}
    if(ra==='rensave'){saveRen(o);return}
  }
  if(S.hosted){
    if(!P('opsManage')||!o)return;var a=b.dataset.a,u='/api/ops/'+encodeURIComponent(o.id),pr;
    if(a==='adv'){var np=Math.min(100,(opPh(o)+1)*25);pr=api('PATCH',u,{p:np,ph:np/25}).then(function(){if(np>=100)toast(o.n+' erfolgreich abgeschlossen.','cyan')})}
    else if(a==='abort')pr=api('DELETE',u).then(function(){toast(o.n+' abgebrochen. Einsatzkräfte zurückbeordert.','red')});
    else if(a==='archive')pr=api('DELETE',u).then(function(){toast(o.n+' archiviert.')});
    else return;
    pr.then(function(){return loadData(true)}).catch(writeErr);return}
  if(b.dataset.a==='adv'){o.p=Math.min(100,(opPh(o)+1)*25);o.ph=o.p/25;if(o.p>=100)toast(o.n+' erfolgreich abgeschlossen.','cyan')}
  else if(b.dataset.a==='abort'){ops.splice(i,1);toast(o.n+' abgebrochen. Einsatzkräfte zurückbeordert.','red')}
  else if(b.dataset.a==='archive'){ops.splice(i,1);toast(o.n+' archiviert.')}
  renderOps();renderOpsMini();renderCards();
});

/* ---------- UMBRA ---------- */
var umText=['Sperrt die Seite für alle Konten ohne Notfall-Recht und versiegelt die Archive.','Letzte Warnung: Alle Konten ohne Notfall-Recht verlieren sofort den Zugriff. Erneut drücken zum Auslösen.','Notfall aktiv. Konten ohne Notfall-Recht sind gesperrt.'];
function setPhase(p){
  S.phase=p;var chip=$('#umChip'),btn=$('#umBtn');
  chip.className='chip '+['cyan','amber','red'][p];chip.querySelector('span').textContent=['Bereit','Bestätigung erforderlich','UMBRA ausgelöst'][p];
  btn.textContent=['→ Notfall vorbereiten','⚠ Jetzt auslösen','■ Protokoll beenden'][p];
  $('#umCancel').hidden=p!==1;$('#umHint').textContent=umText[p];
  var alarm=p===2;
  if(alarm!==S.alarm){S.alarm=alarm;document.documentElement.classList.toggle('alarm',alarm);
    $('#stTxt').textContent=alarm?'UMBRA aktiv':'Einsatzbereit';$('.status .ok').style.color=alarm?'var(--red)':'';
    $('#radTxt').textContent=alarm?'UMBRA aktiv: erhöhte Aktivität im Radius. Aktualisierung alle 4,5 Sekunden.':'Radar im Normalbetrieb. Aktualisierung alle 4,5 Sekunden.';
    toast(alarm?'UMBRA ausgelöst. Alle Konten ohne Notfall-Recht sind gesperrt.':'UMBRA beendet. Lage normalisiert.',alarm?'red':'cyan');renderGauges()}
}
function dlg(html,btns){
  var ov=document.createElement('div');ov.className='dlgov';
  ov.innerHTML='<div class="dlgbox" role="dialog" aria-modal="true"><div class="dlgtx">'+html+'</div><div class="rtools"></div></div>';
  var bx=ov.querySelector('.rtools');
  function close(){ov.remove();document.removeEventListener('keydown',esc2)}
  function esc2(e){if(e.key==='Escape')close()}
  btns.forEach(function(b){var x=document.createElement('button');x.type='button';x.className='btn'+(b.cls?' '+b.cls:'');x.textContent=b.t;x.addEventListener('click',function(){close();if(b.f)b.f()});bx.appendChild(x)});
  document.addEventListener('keydown',esc2);document.body.appendChild(ov);bx.firstChild.focus();
}
function umbraFlow(){
  if(S.hosted&&!P('lockdown')){toast('Dir fehlt das Recht „Notfall“.','red');return}
  var sid=esc(S.sid||S.whoName||S.who||'Unbekannt');
  dlg('<h3>Achtung</h3><p>Achtung: Um den Notfall RP-gerecht zu benutzen, sind GITs nötig!</p>',[
    {t:'Einleiten',cls:'danger',f:function(){
      dlg('<h3>Bestätigung</h3><p>Sind Sie <b>'+sid+'</b> sicher, dass Sie das Notfallprotokoll autorisieren wollen?</p>',[
        {t:'Sicher',cls:'danger',f:function(){
          var show=function(){dlg('<p class="mono" style="line-height:1.7">/git '+sid+' autorisiert <span style="color:#b57cff;font-weight:700">Notfallprotokoll Umbra</span> und <span style="color:var(--red);font-weight:700">sperrt</span> die Wächter Datenbank für jegliches Konto unter Verschluss Level 4.</p>',[{t:'Verstanden'}])};
          if(S.hosted)api('POST','/api/lockdown',{active:true}).then(function(){setPhase(2);show()}).catch(writeErr);
          else{setPhase(2);show()}
        }},
        {t:'Abbrechen',cls:'ghost'}]);
    }},
    {t:'Abbrechen',cls:'ghost'}]);
}
$('#umBtn').addEventListener('click',function(){if(S.phase===2)umbraTo(0);else umbraFlow()});
$('#umCancel').addEventListener('click',function(){setPhase(0)});

var VIEWS={aufgaben:1,einstellungen:1,auftraege:1,dashboard:1,register:1,berichte:1,karte:1,ops:1,konto:1,logs:1,ermittler:1,ris:1,archiv:1,wachen:1,rekrut:1};
/* ---------- RIS Kooperation ---------- */
var RIS={data:{wachen:[],ris:[],write:{},side:'',others:false},edit:null,att:[]};
var RISB=[['wachen','Berichts Austausch Wachen','Berichte der Wachen an das RIS'],['ris','Berichts Austausch RIS','Berichte des RIS an die Wachen']];
function risForm(board,it){return '<form class="fl risForm" data-board="'+board+'" style="padding:12px;display:grid;gap:8px"><h3 style="margin:0;font-size:14px">'+(it?'Bericht bearbeiten':'Neuer Bericht')+'</h3><div class="field"><label>TITEL *</label><input class="rti" type="text" maxlength="120" value="'+esc(it?it.ti:'')+'"></div><div class="field"><label>REFERENZ / AKTENZEICHEN</label><input class="rrf" type="text" maxlength="60" value="'+esc(it?it.ref||'':'')+'"></div>'+(board==='ris'?'<div class="field"><label>KLASSIFIZIERUNG (Zahl, z. B. 1 für „1-RIS“)</label><input class="rlv" type="text" inputmode="numeric" maxlength="3" pattern="[0-9]{1,3}" value="'+esc(it?it.lvl||'1':'1')+'"></div><div class="field"><label>RANG</label><input class="rrk" type="text" maxlength="40" value="'+esc(it?it.rank||'':'')+'"></div><div class="field"><label>PLANET / ORT</label><input class="rpl" type="text" maxlength="60" value="'+esc(it?it.place||'':'')+'"></div><div class="field"><label>BETEILIGTES PERSONAL</label><input class="rst" type="text" maxlength="300" value="'+esc(it?it.staff||'':'')+'"></div><div class="field"><label>EINHEITEN</label><input class="run" type="text" maxlength="200" value="'+esc(it?it.units||'':'')+'"></div>':'')+(board==='wachen'?'<div class="field"><label for="risSel">AKTEN &amp; BERICHTE AUS DER WEBSITE ANHÄNGEN</label><div class="ratt" style="display:flex;gap:6px;flex-wrap:wrap;min-height:26px;align-items:center"></div><select class="rsel" id="risSel"></select><span class="muted" style="font-size:11px">Die Auswahl wird als Kopie in den Austausch übernommen, damit das RIS sie lesen kann. Spätere Änderungen auf der Website erscheinen dort nicht.</span></div>':'')+'<div class="field"><label>BERICHT'+(board==='wachen'?' (leer lassen, wenn Anhänge reichen)':' *')+'</label><textarea class="rtx" rows="8" maxlength="8000">'+esc(it?it.text:'')+'</textarea>'+(board==='ris'?'<span class="muted" style="font-size:11px">Abschnitte mit einer Zeile „## Überschrift“ beginnen (z. B. „## Analysebericht“, „## Ergebnis / Auswertung“). Leerzeile = neuer Absatz.</span>':'')+'</div><div style="display:flex;gap:8px"><button class="btn sm" type="submit">Speichern</button><button class="btn sm ghost" type="button" data-risact="cancel">Abbrechen</button></div></form>'}
var ROM=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX'];
function dosSecs(t){var out=[],cur=null;String(t||'').split('\n').forEach(function(l){var m=/^##\s*(.+)$/.exec(l);if(m){cur={h:m[1].trim(),b:[]};out.push(cur)}else{if(!cur){if(!l.trim())return;cur={h:'Bericht',b:[]};out.push(cur)}cur.b.push(l)}});return out}
function dosSecHtml(text,redact){
  return dosSecs(text).map(function(s,i){return '<section class="dosSec"><span class="dosNr">'+(ROM[i]||i+1)+'</span><div><h4>'+esc(s.h.toUpperCase())+'</h4>'+s.b.join('\n').split(/\n{2,}/).filter(function(p){return p.trim()}).map(function(p){var t=p.trim();return '<p>'+(redact?rx(t):esc(t)).replace(/\n/g,'<br>')+'</p>'}).join('')+'</div></section>'}).join('')}
function wdos(o){
  var dt=o.ts?new Date(o.ts):null,meta=(o.meta||[]).slice();
  if(dt){meta.push(['Datum',dt.toLocaleDateString('de-DE')]);meta.push(['Uhrzeit',dt.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})])}
  return '<article class="dos w"><div class="dosTop"><span>'+esc((o.tag||'INTERN').toUpperCase())+'</span><span>✦ WÄCHTER ✦</span><span>'+esc(o.kick)+'</span></div>'+
   '<header class="dosHd"><svg role="img" aria-label="Emblem" viewBox="0 0 64 64"><use href="#emb"/></svg><div><b>WÄCHTER DATENBANK</b><small>INTERNES DOKUMENT · NUR FÜR BERECHTIGTE</small></div><div class="dosNo"><small>AKTEN-NR.</small><b>'+esc(o.no||'')+'</b><em>'+esc((o.tag||'INTERN').toUpperCase())+'</em></div></header>'+
   '<div class="dosKick">'+esc(o.kick)+'</div><h3 class="dosTi">'+esc(o.title)+'</h3>'+
   (meta.length?'<div class="dosMeta">'+meta.map(function(m){return '<div><small>'+esc(String(m[0]).toUpperCase())+'</small><b>'+esc(m[1]||'–')+'</b></div>'}).join('')+'</div>':'')+
   (o.rows&&o.rows.length?'<div class="dosPers">'+o.rows.map(function(r){return '<div><small>'+esc(r[0].toUpperCase())+'</small><span style="white-space:pre-wrap;overflow-wrap:anywhere;text-align:left;justify-self:start">'+(r[2]?rx(r[1]):esc(r[1]))+'</span></div>'}).join('')+'</div>':'')+
   dosSecHtml(o.text,o.rx)+'</article>';
}
function wno(id){var s=String(id||'x'),a=2166136261,b=5381,o='';
  for(var r=0;r<9;r++){for(var i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i)^r,16777619)>>>0;b=(Math.imul(b,33)^s.charCodeAt(i)+a)>>>0}o+=(a^b).toString(36).slice(-1)}
  return 'WA-'+o.toUpperCase()}
function fdos(f,kick,tag,ctx,redact){
  var rows=[];if(ctx)rows.push([ctx[0],ctx[1]]);if(f.groups&&f.groups.length)rows.push(['Sichtbar für',visText(f.groups)]);
  return wdos({kick:kick,tag:tag,title:f.title,no:wno(f.id),ts:f.ts,meta:[['Autor',f.byName||f.by||'–']],rows:rows,text:f.text,rx:redact})}
function dosHtml(it){
  var lv=esc(it.lvl||'1'),dt=new Date(it.ts),no=it.ref||('R-'+lv+'-RIS-'+String(it.id||'').slice(0,8));
  var meta=[['Autor',it.by||'–'],['Rang',it.rank||'–'],['Datum',dt.toLocaleDateString('de-DE')],['Uhrzeit',dt.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})],['Planet / Ort',it.place||'–']];
  return '<article class="dos"><div class="dosTop"><span>CLASSIFIED</span><span>✦ '+lv+'-RIS ✦</span><span>REPORT</span></div>'+
   '<header class="dosHd"><svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="22" cy="22" r="12" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M22 2v40M2 22h40" stroke="currentColor" stroke-width="1"/></svg>'+
   '<div><b>REPUBLIC INTELLIGENCE SERVICE</b><small>INTERNES DOKUMENT · NUR FÜR BERECHTIGTE</small></div><div class="dosNo"><small>FILE NO.</small><b>'+esc(no)+'</b><em>CLASSIFIED '+lv+'-RIS</em></div></header>'+
   '<div class="dosKick">INTELLIGENCE REPORT</div><h3 class="dosTi">'+esc(it.ti)+'</h3>'+
   '<div class="dosMeta">'+meta.map(function(m){return '<div><small>'+m[0].toUpperCase()+'</small><b>'+esc(m[1])+'</b></div>'}).join('')+'</div>'+
   ((it.staff||it.units)?'<div class="dosPers">'+(it.staff?'<div><small>BETEILIGTES PERSONAL</small><span>'+esc(it.staff)+'</span></div>':'')+(it.units?'<div><small>EINHEITEN</small><span>'+esc(it.units)+'</span></div>':'')+'</div>':'')+
   dosSecs(it.text).map(function(s,i){return '<section class="dosSec"><span class="dosNr">'+(ROM[i]||i+1)+'</span><div><h4>'+esc(s.h.toUpperCase())+'</h4>'+s.b.join('\n').split(/\n{2,}/).filter(function(p){return p.trim()}).map(function(p){return '<p>'+esc(p.trim()).replace(/\n/g,'<br>')+'</p>'}).join('')+'</div></section>'}).join('')+'</article>';
}
function risAttDraw(f){
  var box=$('.ratt',f),sel=$('.rsel',f);if(!box||!sel)return;
  box.innerHTML=RIS.att.length?RIS.att.map(function(a,i){return '<span class="chip vio">'+esc(a.ti)+' <button type="button" data-risact="unatt" data-i="'+i+'" aria-label="'+esc(a.ti)+' entfernen" style="background:none;border:0;color:inherit;cursor:pointer;padding:0 0 0 4px">×</button></span>'}).join(''):'<span class="muted" style="font-size:12px">Nichts angehängt.</span>';
  RIS.att.forEach(function(a,i){if(a.id)return;var c0=RIS.data.src||{persons:[],reports:[]},it=(a.k==='person'?c0.persons:c0.reports).filter(function(y){return y.id===a.src})[0];
    if(!it||!(it.files||[]).length)return;a.skip=a.skip||[];
    box.insertAdjacentHTML('beforeend','<div style="flex-basis:100%;margin:6px 0 2px;font-size:12px"><span class="muted">Einträge von „'+esc(a.k==='person'?'Akte':it.n)+'“ mitsenden (Haken entfernen = abhängen):</span>'+it.files.map(function(f){return '<label class="prchk" style="display:block"><input type="checkbox" data-risfile="'+i+'" value="'+esc(f.id)+'"'+(a.skip.indexOf(f.id)<0?' checked':'')+'> '+esc(f.t)+'</label>'}).join('')+'</div>')});
  var c=RIS.data.src||{persons:[],reports:[]},has=function(k,id){return RIS.att.some(function(a){return a.k===k&&a.src===id})};
  sel.innerHTML='<option value="">+ Akte oder Bericht hinzufügen …</option><optgroup label="Akten (Personen)">'+c.persons.filter(function(x){return !has('person',x.id)}).map(function(x){return '<option value="person|'+esc(x.id)+'">'+esc(x.n)+'</option>'}).join('')+'</optgroup><optgroup label="Berichte">'+c.reports.filter(function(x){return !has('report',x.id)}).map(function(x){return '<option value="report|'+esc(x.id)+'">'+esc(x.n)+' ('+esc(x.t)+')</option>'}).join('')+'</optgroup>';
}

/* ---------- RIS Anfragen (Akten / Informationen), für beide Seiten ---------- */
var RQS={open:['Offen','amber'],answered:['Beantwortet','cyan'],declined:['Abgelehnt','red'],closed:['Geschlossen','vio']};
function rqSide(s){return s==='ris'?'RIS':'Wächter'}
function attDos(a){
  var t=String(a.text||''),ix=t.indexOf('\n\n— EINTRÄGE —\n'),main=ix>=0?t.slice(0,ix):t,ent=ix>=0?t.slice(ix+14):'',isP=a.k==='person',meta=[],rows=[],text='';
  if(isP){var cur=null;main.split('\n').forEach(function(l){var m=/^([^:\n]{1,40}): ?(.*)$/.exec(l);if(m){cur=[m[1],m[2]];rows.push(cur)}else if(cur&&l.trim())cur[1]+='\n'+l.trim()});
    ['Rang','Status','Gefahrenlevel'].forEach(function(k){var i=rows.findIndex(function(r){return r[0]===k});if(i>=0){meta.push([k,rows[i][1]]);rows.splice(i,1)}})}
  else{var sp=String(a.sub||'').split(' · ');if(sp[0])meta.push(['Art',sp[0]]);if(sp[1])meta.push(['Stufe',sp[1]]);text=main}
  var parts=ent.split(/\n\[([^\]\n]*)\] ([^\n]*)\n/);
  for(var i=1;i<parts.length;i+=3)text+='\n\n## '+(parts[i]||'Eintrag')+(parts[i+1]?' · Wächter ID '+parts[i+1]:'')+'\n'+(parts[i+2]||'').trim();
  var ti=String(a.ti||'').replace(/^(Akte|Bericht): /,'');
  return wdos({tag:isP?'Akte':'Bericht',kick:isP?'AKTE · GETEILT':'BERICHT · GETEILT',title:isP?'Akte '+ti:ti,no:isP?ti:wno(a.src||a.id),ts:a.ts,meta:meta,rows:rows,text:text.trim()})}
function attHtml(list){return (list||[]).map(function(a){return '<details class="fl" style="margin:0"><summary><span><span class="chip '+(a.k==='person'?'cyan':'amber')+'">'+(a.k==='person'?'Akte':'Bericht')+'</span> <b>'+esc(String(a.ti||'').replace(/^(Akte|Bericht): /,''))+'</b></span><span class="muted">'+esc(a.sub||'')+'</span></summary><div class="fb">'+attDos(a)+'</div></details>'}).join('')}
function rqAttHtml(list){return attHtml(list)}
function rqAttHtmlOld(list){return (list||[]).map(function(a){return '<details class="fl" style="margin:0"><summary><span><span class="chip '+(a.k==='person'?'cyan':'amber')+'">'+(a.k==='person'?'Akte':'Bericht')+'</span> <b>'+esc(String(a.ti||'').replace(/^(Akte|Bericht): /,''))+'</b></span><span class="muted">'+esc(a.sub||'')+'</span></summary><div class="fb"><pre>'+esc(a.text||'')+'</pre></div></details>'}).join('')}
function rqNewForm(){return '<form class="fl risForm rqForm" data-rq="new" style="padding:12px;display:grid;gap:8px"><h3 style="margin:0;font-size:14px">Neue Anfrage an '+(RIS.data.side==='ris'?'die Wächter':'das RIS')+'</h3>'+
  '<div class="field"><label>ART DER ANFRAGE</label><select class="rqkind"><option value="akte">Akte anfordern</option><option value="info">Information anfragen</option></select></div>'+
  '<div class="field"><label>BETREFF *</label><input class="rqti" type="text" maxlength="120" placeholder="z. B. Akte zu Person XY / Informationen zu Sektor 7"></div>'+
  '<div class="field"><label>BESCHREIBUNG *</label><textarea class="rqtx" rows="5" maxlength="4000" placeholder="Was wird benötigt, wofür und bis wann?"></textarea></div>'+
  '<div style="display:flex;gap:8px"><button class="btn sm" type="submit">Anfrage senden</button><button class="btn sm ghost" type="button" data-risact="cancel">Abbrechen</button></div></form>'}
function rqReplyForm(r){var me=RIS.data.side,isReq=r.side===me,att=!!(RIS.data.write&&RIS.data.write.wachen);
  var opts=isReq?'<option value="">Nur Nachricht</option><option value="closed">Anfrage schließen (erledigt)</option>':'<option value="answered">Beantwortet</option><option value="declined">Anfrage ablehnen</option><option value="">Status nicht ändern</option>';
  return '<form class="fl risForm rqForm" data-rq="'+esc(r.id)+'" style="padding:12px;display:grid;gap:8px"><h3 style="margin:0;font-size:14px">'+(isReq?'Nachricht zur Anfrage':'Antwort auf die Anfrage')+'</h3>'+
  '<div class="field"><label>'+(isReq?'NACHRICHT':'ANTWORT')+'</label><textarea class="rqtx" rows="5" maxlength="4000"></textarea></div>'+
  (att?'<div class="field"><label>ANHÄNGE (AKTEN / BERICHTE)</label><div class="ratt" style="display:flex;flex-wrap:wrap;gap:6px"></div><select class="rsel"></select></div>':'')+
  '<div class="field"><label>STATUS</label><select class="rqst">'+opts+'</select></div>'+
  '<div style="display:flex;gap:8px"><button class="btn sm" type="submit">Senden</button><button class="btn sm ghost" type="button" data-risact="cancel">Abbrechen</button></div></form>'}
function rqHtml(){
  var list=RIS.data.req||[],me=RIS.data.side,openN=list.filter(function(x){return x.st==='open'}).length;
  var h='<section class="panel" data-board="req"><div class="ph"><h2>Anfragen <span class="muted" style="font-size:12px">('+list.length+(openN?', '+openN+' offen':'')+')</span></h2>'+(RIS.edit!=='rq:new'?'<button class="btn sm" data-risact="rqnew">+ Anfrage stellen</button>':'')+'</div>'+
   '<p class="muted" style="margin:0;font-size:12px">Akten oder Informationen beim jeweils anderen Bereich anfragen. Die Gegenseite antwortet hier, kann Akten und Berichte anhängen oder die Anfrage ablehnen.</p>'+(RIS.edit==='rq:new'?rqNewForm():'');
  h+=list.map(function(r){
    var st=RQS[r.st]||RQS.open,isReq=r.side===me,openEdit=RIS.edit==='rq:'+r.id;
    var th=(r.replies||[]).map(function(p){var pst=p.st&&RQS[p.st];return '<div class="fl" style="padding:10px;display:grid;gap:6px"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span class="chip '+(p.side==='ris'?'vio':'cyan')+'">'+rqSide(p.side)+'</span><span class="muted" style="font-size:12px">Wächter ID '+esc(p.by)+' · '+esc(fDate(p.ts))+'</span>'+(pst?'<span class="chip '+pst[1]+'">'+pst[0]+'</span>':'')+'</div>'+(p.text?'<div style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(p.text)+'</div>':'')+rqAttHtml(p.att)+'</div>'}).join('');
    var acts='';
    if(openEdit)acts=rqReplyForm(r);
    else if(r.st==='closed'){if(isReq)acts='<div><button class="btn sm ghost" data-risact="rqreopen" data-id="'+esc(r.id)+'">Anfrage wieder öffnen</button></div>'}
    else acts='<div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn sm" data-risact="rqreply" data-id="'+esc(r.id)+'">'+(isReq?'Nachricht schreiben':'Antworten')+'</button></div>';
    if(r.mine||(H.user&&H.user.role==='owner'))acts+=(openEdit?'':'')+'<div><button class="btn sm danger" data-risact="rqdel" data-id="'+esc(r.id)+'">Löschen</button></div>';
    return '<details class="fl" data-rq="'+esc(r.id)+'"'+(openEdit?' open':'')+'><summary><span><span class="chip '+(r.kind==='info'?'amber':'cyan')+'">'+(r.kind==='info'?'Information':'Akte')+'</span> <b>'+esc(r.ti)+'</b> <span class="chip '+st[1]+'">'+st[0]+'</span> <span class="chip '+(r.side==='ris'?'vio':'cyan')+'">von '+rqSide(r.side)+'</span></span><span class="muted">'+esc(fDate(r.ts))+' · '+esc(r.by||'')+'</span></summary><div class="fb" style="display:grid;gap:10px"><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(r.text)+'</div>'+th+acts+'</div></details>'}).join('');
  if(!list.length)h+='<p class="muted" style="margin:0">Noch keine Anfragen.</p>';
  return h+'</section>'}
function rqSend(f){
  var id=f.dataset.rq,txt=$('.rqtx',f).value.trim();
  if(id==='new'){var ti=$('.rqti',f).value.trim();if(!ti||!txt){toast('Betreff und Beschreibung müssen ausgefüllt sein.','red');return}
    api('POST','/api/ris/req',{ti:ti,kind:$('.rqkind',f).value,text:txt}).then(function(){RIS.edit=null;toast('Anfrage gesendet.','cyan');loadRis()}).catch(apiErr);return}
  var st=$('.rqst',f).value,body={text:txt};if(st)body.st=st;
  if(RIS.data.write&&RIS.data.write.wachen)body.att=RIS.att.map(function(a){return a.id?{id:a.id}:{k:a.k,src:a.src,skip:a.skip||[]}});
  if(!txt&&!st&&!(body.att&&body.att.length)){toast('Bitte eine Nachricht schreiben.','red');return}
  api('POST','/api/ris/req/'+encodeURIComponent(id)+'/reply',body).then(function(){RIS.edit=null;RIS.att=[];toast('Gesendet.','cyan');loadRis()}).catch(apiErr)}

/* ---------- RIS: gesendete Deklassifizierungen (Link + Passwort immer sichtbar) ---------- */
function dcsHtml(){
  var list=RIS.data.decl||[],canSend=!!(RIS.data.write&&RIS.data.write.wachen&&H.user&&H.user.decl);
  var st={ok:['Gültig','cyan'],changed:['Passwort wurde geändert – bitte neu senden','amber'],revoked:['Widerrufen – Link ist ungültig','red']};
  var h='<section class="panel" data-board="decl"><div class="ph"><h2>Deklassifizierte Berichte und Akten <span class="muted" style="font-size:12px">('+list.length+')</span></h2>'+(canSend&&RIS.edit!=='dcs:new'?'<button class="btn sm" data-risact="dcsnew">+ Deklassifiziertes senden</button>':'')+'</div>'+
   '<p class="muted" style="margin:0;font-size:12px">Deklassifizierte Berichte, die an das RIS gesendet wurden. Link und Passwort bleiben hier für beide Seiten sichtbar.</p>';
  if(RIS.edit==='dcs:new'){
    var opts=S.reports.filter(function(r){return r.dc&&r.dc.token}).map(function(r){return '<option value="'+esc(r.dc.token)+'">Bericht: '+esc(r.ti)+'</option>'}).join('')+S.persons.filter(function(r){return r.dc&&r.dc.token}).map(function(r){return '<option value="'+esc(r.dc.token)+'">Akte: '+esc(r.n)+'</option>'}).join('')+
      S.persons.map(function(p){return (p.files||[]).filter(function(f){return f.dc&&f.dc.token}).map(function(f){return '<option value="'+esc(f.dc.token)+'">Akte von '+esc(p.n)+': '+esc(f.title)+'</option>'}).join('')}).join('')+
      S.reports.map(function(r){return (r.files||[]).filter(function(f){return f.dc&&f.dc.token}).map(function(f){return '<option value="'+esc(f.dc.token)+'">Anhang von „'+esc(r.ti)+'“: '+esc(f.title)+'</option>'}).join('')}).join('');
    h+='<form class="fl risForm dcsForm" style="padding:12px;display:grid;gap:8px"><h3 style="margin:0;font-size:14px">Deklassifizierten Bericht an das RIS senden</h3>'+
     (opts?'<div class="field"><label>DEKLASSIFIZIERTES (BERICHT, AKTE ODER ANHANG) *</label><select class="dsTok">'+opts+'</select></div><div class="field"><label>PASSWORT DER DEKLASSIFIZIERUNG *</label><input class="dsPw" type="text" autocomplete="off" maxlength="100" placeholder="das Passwort, das beim Deklassifizieren festgelegt wurde"></div><div class="field"><label>NOTIZ (OPTIONAL)</label><textarea class="dsNote" rows="3" maxlength="500"></textarea></div><div style="display:flex;gap:8px"><button class="btn sm" type="submit">An das RIS senden</button><button class="btn sm ghost" type="button" data-risact="cancel">Abbrechen</button></div>'
     :'<p class="muted" style="margin:0">Es gibt noch nichts Deklassifiziertes. Deklassifiziere zuerst einen Bericht oder Anhang (Reiter „Berichte“) oder eine Akte (Reiter „Personenregister“). Dort kannst du auch direkt an das RIS senden.</p><div><button class="btn sm ghost" type="button" data-risact="cancel">Schließen</button></div>')+'</form>'}
  h+=list.map(function(x){var s=st[x.st]||st.ok;
    return '<div class="fl" style="padding:12px;display:grid;gap:8px"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><b>'+esc(x.ti)+'</b><span class="chip '+s[1]+'">'+s[0]+'</span><span class="muted" style="font-size:12px">gesendet von Wächter ID '+esc(x.by)+' · '+esc(fDate(x.ts))+'</span></div>'+(x.note?'<div style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(x.note)+'</div>':'')+
     '<div class="field"><label>LINK</label><div class="prrow"><input type="text" readonly value="'+esc(x.link)+'" style="flex:1;min-width:220px"><button class="btn sm ghost" data-risact="cp" data-v="'+esc(x.link)+'">Link kopieren</button></div></div>'+
     '<div class="field"><label>PASSWORT</label><div class="prrow"><input type="text" readonly value="'+esc(x.pw)+'" style="flex:1;min-width:220px"><button class="btn sm ghost" data-risact="cp" data-v="'+esc(x.pw)+'">Passwort kopieren</button></div></div>'+
     ((x.mine||(H.user&&H.user.role==='owner'))?'<div><button class="btn sm danger" data-risact="dcsdel" data-id="'+esc(x.id)+'">Eintrag entfernen</button></div>':'')+'</div>'}).join('');
  if(!list.length&&RIS.edit!=='dcs:new')h+='<p class="muted" style="margin:0">Noch nichts gesendet.</p>';
  return h+'</section>'}
function renderRis(){
  var wasOpen={};$$('#risBody details[data-rq]').forEach(function(d){if(d.open)wasOpen[d.dataset.rq]=1});
  $('#risBody').innerHTML=rqHtml()+dcsHtml()+RISB.map(function(b){var k=b[0],list=RIS.data[k]||[],w=RIS.data.write&&RIS.data.write[k];
    return '<section class="panel" data-board="'+k+'"><div class="ph"><h2>'+esc(b[1])+' <span class="muted" style="font-size:12px">('+list.length+')</span></h2>'+(w&&RIS.edit!==k+':new'?'<button class="btn sm" data-risact="new" data-board="'+k+'">+ Bericht eintragen</button>':'')+'</div><p class="muted" style="margin:0;font-size:12px">'+esc(b[2])+(w?'':' · nur lesen')+'</p>'+
     (RIS.edit===k+':new'?risForm(k,null):'')+
     (list.map(function(it){
       if(RIS.edit===k+':'+it.id)return risForm(k,it);
       var mine=it.bk===(H.user&&H.user.name);
       return '<details class="fl"><summary><span><b>'+esc(it.ti)+'</b>'+(it.ref?' <span class="chip vio">'+esc(it.ref)+'</span>':'')+'</span><span class="muted">'+esc(fDate(it.ts))+' · '+esc(it.by||'')+'</span></summary><div class="fb">'+(k==='ris'?dosHtml(it):(it.text?wdos({kick:'AUSTAUSCH · WÄCHTER',tag:'Austausch',title:it.ti,no:wno(it.id),ts:it.ts,meta:[['Autor',it.by]],rows:it.ref?[['Referenz',it.ref]]:[],text:it.text}):''))+attHtml(it.att)+(it.edited?'<span class="muted" style="font-size:11px">Bearbeitet am '+esc(fDate(it.edited))+'</span>':'')+(w?'<div style="display:flex;gap:8px"><button class="btn sm ghost" data-risact="edit" data-board="'+k+'" data-id="'+esc(it.id)+'">Bearbeiten</button><button class="btn sm danger" data-risact="del" data-board="'+k+'" data-id="'+esc(it.id)+'">Löschen</button></div>':'')+'</div></details>'}).join('')||'<p class="muted" style="margin:0">Noch keine Berichte.</p>')+'</section>'}).join('');
  $$('#risBody .risForm').forEach(risAttDraw);
  $$('#risBody details[data-rq]').forEach(function(d){if(wasOpen[d.dataset.rq])d.open=true});
}
function loadRis(){api('GET','/api/ris').then(function(j){RIS.data=j;var a=document.activeElement;if(!RIS.edit||!a||!a.closest||!a.closest('.risForm'))renderRis()}).catch(function(err){if(!(err&&err.code==='lockdown'))apiErr(err)})}
$('#risRefresh').addEventListener('click',loadRis);
$('#risBody').addEventListener('change',function(e){
  if(e.target.dataset&&e.target.dataset.risfile!==undefined){var at=RIS.att[+e.target.dataset.risfile];if(at){at.skip=at.skip||[];var ix=at.skip.indexOf(e.target.value);if(e.target.checked){if(ix>=0)at.skip.splice(ix,1)}else if(ix<0)at.skip.push(e.target.value)}return}
  if(!e.target.classList.contains('rsel'))return;var v=e.target.value.split('|'),k=v.shift(),id=v.join('|'),c=RIS.data.src||{persons:[],reports:[]},x=(k==='person'?c.persons:c.reports).filter(function(y){return y.id===id})[0];
  if(x&&RIS.att.length<10&&!RIS.att.some(function(a){return a.k===k&&a.src===id}))RIS.att.push({k:k,src:id,skip:[],ti:(k==='person'?'Akte (Name wird nicht gesendet)':'Bericht: '+x.n)});else if(RIS.att.length>=10)toast('Höchstens 10 Anhänge.','red');
  risAttDraw(e.target.closest('.risForm'));
});
$('#risBody').addEventListener('click',function(e){
  var b=e.target.closest('[data-risact]');if(!b)return;var a=b.dataset.risact,k=b.dataset.board;
  if(a==='dcsnew'){RIS.edit='dcs:new';renderRis();return}
  if(a==='cp'){var v=b.dataset.v||'';if(navigator.clipboard)navigator.clipboard.writeText(v).then(function(){toast('Kopiert.','cyan')},function(){toast('Kopieren nicht möglich.','red')});return}
  if(a==='dcsdel'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Wirklich entfernen?';setTimeout(function(){if(b.isConnected){b.dataset.sure='';b.textContent='Eintrag entfernen'}},4000);return}
    api('DELETE','/api/ris/decl/'+encodeURIComponent(b.dataset.id)).then(function(){toast('Eintrag entfernt.','red');loadRis()}).catch(apiErr);return}
  if(a==='rqnew'){RIS.edit='rq:new';renderRis();return}
  if(a==='rqreply'){RIS.edit='rq:'+b.dataset.id;RIS.att=[];renderRis();return}
  if(a==='rqreopen'){api('POST','/api/ris/req/'+encodeURIComponent(b.dataset.id)+'/reply',{st:'open'}).then(function(){toast('Anfrage wieder geöffnet.','cyan');loadRis()}).catch(apiErr);return}
  if(a==='rqdel'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Wirklich löschen?';setTimeout(function(){if(b.isConnected){b.dataset.sure='';b.textContent='Löschen'}},4000);return}
    api('DELETE','/api/ris/req/'+encodeURIComponent(b.dataset.id)).then(function(){toast('Anfrage gelöscht.','red');loadRis()}).catch(apiErr);return}
  if(a==='new'){RIS.edit=k+':new';RIS.att=[];renderRis();return}
  if(a==='unatt'){RIS.att.splice(+b.dataset.i,1);risAttDraw(b.closest('.risForm'));return}
  if(a==='cancel'){RIS.edit=null;renderRis();return}
  if(a==='edit'){RIS.edit=k+':'+b.dataset.id;var cu=(RIS.data[k]||[]).filter(function(x){return x.id===b.dataset.id})[0];RIS.att=((cu&&cu.att)||[]).map(function(x){return {id:x.id,k:x.k,src:x.src,ti:x.ti}});renderRis();return}
  if(a==='del'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Wirklich löschen?';setTimeout(function(){if(b.isConnected){b.dataset.sure='';b.textContent='Löschen'}},4000);return}
    api('DELETE','/api/ris/'+k+'/'+encodeURIComponent(b.dataset.id)).then(function(){toast('Bericht gelöscht.','red');loadRis()}).catch(apiErr)}
});
$('#risBody').addEventListener('submit',function(e){
  var f=e.target.closest('.risForm');if(!f)return;e.preventDefault();
  if(f.classList.contains('rqForm')){rqSend(f);return}
  if(f.classList.contains('dcsForm')){var tk=$('.dsTok',f).value,pw=$('.dsPw',f).value;if(!pw){toast('Bitte das Passwort der Deklassifizierung eingeben.','red');return}
    api('POST','/api/ris/decl',{token:tk,password:pw,note:$('.dsNote',f).value.trim()}).then(function(){RIS.edit=null;toast('An das RIS gesendet.','cyan');loadRis()}).catch(apiErr);return}
  var k=f.dataset.board,d={ti:$('.rti',f).value.trim(),ref:$('.rrf',f).value.trim(),text:$('.rtx',f).value.trim()};
  if(k==='ris'){d.lvl=($('.rlv',f).value.replace(/\D/g,'')||'1');d.rank=$('.rrk',f).value.trim();d.place=$('.rpl',f).value.trim();d.staff=$('.rst',f).value.trim();d.units=$('.run',f).value.trim()}
  if(k==='wachen')d.att=RIS.att.map(function(a){return a.id?{id:a.id}:{k:a.k,src:a.src,skip:a.skip||[]}});
  if(!d.ti||(!d.text&&!(d.att&&d.att.length))){toast(k==='wachen'?'Titel und Bericht (oder ein Anhang) müssen ausgefüllt sein.':'Titel und Bericht müssen ausgefüllt sein.','red');return}
  var isNew=RIS.edit===k+':new';
  api(isNew?'POST':'PATCH',isNew?'/api/ris/'+k:'/api/ris/'+k+'/'+encodeURIComponent(RIS.edit.split(':')[1]),d).then(function(){RIS.edit=null;toast('Bericht gespeichert.','cyan');loadRis()}).catch(apiErr);
});
/* ---------- Jedi Ermittler ---------- */
var INV={tab:'covers',data:{covers:[],informants:[],talks:[]},edit:null};
var INVK={
 covers:{t:'Tarnidentitäten',one:'Tarnidentität',f:[['n','Tarnname','text',60,1],['st','Status','sel',['Aktiv','Ruhend','Verbrannt']],['loc','Einsatzort','text',60],['bg','Legende (Hintergrundgeschichte)','area',2000],['note','Notiz','area',1000]]},
 informants:{t:'Informanten',one:'Informant',f:[['n','Name oder Deckname','text',60,1],['rel','Zuverlässigkeit','sel',['Unbekannt','Gering','Mittel','Hoch']],['st','Status','sel',['Aktiv','Inaktiv','Abgeschaltet']],['src','Zugang / Quelle','text',120],['contact','Kontaktweg','text',120],['loc','Ort','text',60],['note','Notiz','area',1000]]},
 talks:{t:'Gespräche',one:'Gespräch',f:[['ti','Betreff','text',120,1],['when','Zeitpunkt','dt',30],['with','Gesprächspartner','text',80],['cov','Tarnidentität','selc'],['inf','Informant','seli'],['loc','Ort','text',60],['text','Gesprächsprotokoll','area',8000,1]]}
};
function invOpts(kind,cur){var l=(INV.data[kind]||[]).map(function(x){return x.n});if(cur&&l.indexOf(cur)<0)l.push(cur);return '<option value="">–</option>'+l.map(function(n){return '<option'+(n===cur?' selected':'')+'>'+esc(n)+'</option>'}).join('')}
function invField(f,val){
  var id='iv_'+f[0],lab='<label for="'+id+'">'+esc(f[1]).toUpperCase()+(f[4]?' *':'')+'</label>',v=val||'';
  if(f[2]==='text')return '<div class="field">'+lab+'<input id="'+id+'" type="text" maxlength="'+f[3]+'" value="'+esc(v)+'"></div>';
  if(f[2]==='area')return '<div class="field">'+lab+'<textarea id="'+id+'" rows="'+(f[3]>2000?8:3)+'" maxlength="'+f[3]+'">'+esc(v)+'</textarea></div>';
  if(f[2]==='dt')return '<div class="field">'+lab+'<input id="'+id+'" type="datetime-local" value="'+esc(v)+'"></div>';
  if(f[2]==='sel')return '<div class="field">'+lab+'<select id="'+id+'">'+f[3].map(function(o){return '<option'+((v||f[3][0])===o?' selected':'')+'>'+esc(o)+'</option>'}).join('')+'</select></div>';
  return '<div class="field">'+lab+'<select id="'+id+'">'+invOpts(f[2]==='selc'?'covers':'informants',v)+'</select></div>';
}
function invCanEdit(it){return it.bk===S.who||P('others')||(H.user&&H.user.key===it.bk)}
function invDos(K,it,title){
  var meta=[['Autor',it.by||'–']],secs=[];
  K.f.forEach(function(f){if(f[0]==='n'||f[0]==='ti'||!it[f[0]])return;var v=f[2]==='dt'?String(it[f[0]]).replace('T',' '):it[f[0]];if(f[2]==='area')secs.push('## '+f[1]+'\n'+v);else meta.push([f[1],v])});
  return wdos({kick:'ERMITTLER · '+K.one.toUpperCase(),tag:'Ermittler',title:title,no:wno(it.id),ts:it.ts,meta:meta,text:secs.join('\n\n')})}
function renderInv(){
  $('#invTabs').innerHTML=Object.keys(INVK).map(function(k){return '<button data-invtab="'+k+'" aria-pressed="'+(INV.tab===k)+'">'+INVK[k].t+' ('+(INV.data[k]||[]).length+')</button>'}).join('');
  var K=INVK[INV.tab],list=INV.data[INV.tab]||[],h='';
  var form=function(it){return '<form class="fl" id="invForm" style="padding:12px;display:grid;gap:8px"><h3 style="margin:0;font-size:14px">'+(it?K.one+' bearbeiten':'Neue/r '+K.one)+'</h3>'+K.f.map(function(f){return invField(f,it?it[f[0]]:'')}).join('')+'<div style="display:flex;gap:8px"><button class="btn sm" type="submit">Speichern</button><button class="btn sm ghost" type="button" data-invact="cancel">Abbrechen</button></div></form>'};
  h+=INV.edit==='new'?form(null):'<div><button class="btn sm" data-invact="new">+ '+esc(K.one)+' eintragen</button></div>';
  h+=list.map(function(it){
    if(INV.edit===it.id)return form(it);
    var title=INV.tab==='talks'?it.ti:it.n,chips=INV.tab==='talks'?'':'<span class="chip vio">'+esc(it.st||'')+'</span>'+(it.rel?' <span class="chip amber">Zuverlässigkeit: '+esc(it.rel)+'</span>':'');
    return '<details class="fl"><summary><span><b>'+esc(title)+'</b> '+chips+'</span><span class="muted">'+esc(fDate(it.ts))+' · '+esc(it.by||'')+'</span></summary><div class="fb">'+invDos(K,it,title)+(it.edited?'<span class="muted" style="font-size:11px">Bearbeitet am '+esc(fDate(it.edited))+'</span>':'')+(invCanEdit(it)?'<div style="display:flex;gap:8px"><button class="btn sm ghost" data-invact="edit" data-id="'+esc(it.id)+'">Bearbeiten</button><button class="btn sm danger" data-invact="del" data-id="'+esc(it.id)+'">Löschen</button></div>':'')+'</div></details>'}).join('');
  if(!list.length)h+='<p class="muted" style="margin:0">Noch keine Einträge.</p>';
  $('#invBody').innerHTML=h;
}
function loadInv(){api('GET','/api/inv').then(function(j){INV.data=j;if(!INV.edit)renderInv();else{var a=document.activeElement;if(!a||!a.closest||!a.closest('#invForm'))renderInv()}}).catch(function(err){apiErr(err);if(err&&err.status===403)go('dashboard')})}
$('#invTabs').addEventListener('click',function(e){var b=e.target.closest('[data-invtab]');if(b){INV.tab=b.dataset.invtab;INV.edit=null;renderInv()}});
$('#invRefresh').addEventListener('click',loadInv);
$('#invBody').addEventListener('click',function(e){
  var b=e.target.closest('[data-invact]');if(!b)return;var a=b.dataset.invact,base='/api/inv/'+INV.tab;
  if(a==='new'){INV.edit='new';renderInv();return}
  if(a==='cancel'){INV.edit=null;renderInv();return}
  if(a==='edit'){INV.edit=b.dataset.id;renderInv();return}
  if(a==='del'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Wirklich löschen?';setTimeout(function(){if(b.isConnected){b.dataset.sure='';b.textContent='Löschen'}},4000);return}
    api('DELETE',base+'/'+encodeURIComponent(b.dataset.id)).then(function(){toast('Eintrag gelöscht.','red');loadInv()}).catch(apiErr)}
});
$('#invBody').addEventListener('submit',function(e){
  if(e.target.id!=='invForm')return;e.preventDefault();
  var K=INVK[INV.tab],d={};K.f.forEach(function(f){d[f[0]]=$('#iv_'+f[0]).value.trim()});
  var req=K.f.filter(function(f){return f[4]&&!d[f[0]]})[0];if(req){toast('„'+req[1]+'“ fehlt.','red');return}
  var isNew=INV.edit==='new';
  api(isNew?'POST':'PATCH',isNew?'/api/inv/'+INV.tab:'/api/inv/'+INV.tab+'/'+encodeURIComponent(INV.edit),d).then(function(){INV.edit=null;toast('Gespeichert.','cyan');loadInv()}).catch(apiErr);
});


/* ---------- Wachen Register: Personalakten der Konten mit Prüfungen, Beförderungen/Verwarnungen und Ausbildern ---------- */
var G={data:{list:[],exams:[],trainers:[],kinds:[]},q:'',open:{},form:null,loaded:false};
var G_KC={'Beförderung':'cyan','Lob':'cyan','Verwarnung':'amber','Suspendierung':'red','Degradierung':'red','Sonstiges':''};
function gDay(d){var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||'');return m?m[3]+'.'+m[2]+'.'+m[1]:esc(d||'')}
function gSeen(t){
  if(!t)return {txt:'Aktivität unbekannt (noch keine Anmeldung seit dem Update)',cls:'',days:-1};
  var d=Math.floor((Date.now()-t)/864e5);
  return {txt:'Zuletzt aktiv: '+fDate(t)+(d>=1?' (vor '+d+' Tag'+(d===1?'':'en')+')':' (heute)'),cls:d>=14?'red':d>=7?'amber':'',days:d};
}
function gTrName(e){return e.trainer?esc(e.trainer.display)+' · '+esc(e.trainer.sid):''}
function gForm(g,e,kind){
  if(kind==='events'){
    var ko=G.data.kinds.map(function(x){return '<option'+(e&&e.kind===x?' selected':'')+'>'+esc(x)+'</option>'}).join('');
    return '<form class="fl" data-gform="'+esc(g.key)+'" data-col="events" data-eid="'+esc(e?e.id:'')+'" style="padding:12px;display:grid;gap:8px;margin:8px 0">'+
     '<h4 style="margin:0;font-size:13px">'+(e?'Eintrag bearbeiten':'Beförderung / Verwarnung eintragen')+'</h4>'+
     '<div class="field"><label>ART</label><select data-gf="kind">'+ko+'</select></div>'+
     '<div class="field"><label>TITEL / ANLASS</label><input data-gf="ti" type="text" maxlength="120" value="'+esc(e?e.ti||'':'')+'"></div>'+
     '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div class="field"><label>VON (RANG)</label><input data-gf="from" type="text" maxlength="60" value="'+esc(e?e.from||'':'')+'"></div><div class="field"><label>NACH (RANG)</label><input data-gf="to" type="text" maxlength="60" value="'+esc(e?e.to||'':'')+'"></div></div>'+
     '<div class="field"><label>DATUM</label><input data-gf="date" type="date" value="'+esc(e?e.date:new Date().toISOString().slice(0,10))+'"></div>'+
     '<div class="field"><label>BEGRÜNDUNG / BEMERKUNG</label><textarea data-gf="note" rows="3" maxlength="1000">'+esc(e?e.note||'':'')+'</textarea></div>'+
     '<div style="display:flex;gap:8px"><button class="btn sm" type="submit">Speichern</button><button class="btn sm ghost" type="button" data-gact="cancel">Abbrechen</button></div></form>';
  }
  var opts='<option value="">Eigene Prüfung (Name eingeben)</option>'+G.data.exams.map(function(x){return '<option value="'+esc(x.id)+'"'+(e&&e.ex===x.id?' selected':'')+'>'+esc(x.ti)+'</option>'}).join('');
  var tro='<option value="">— kein Ausbilder —</option>'+G.data.trainers.map(function(x){return '<option value="'+esc(x.key)+'"'+(e&&e.tr===x.key?' selected':'')+'>'+esc(x.display)+' · '+esc(x.label)+' · '+esc(x.sid)+'</option>'}).join('');
  return '<form class="fl" data-gform="'+esc(g.key)+'" data-col="exams" data-eid="'+esc(e?e.id:'')+'" style="padding:12px;display:grid;gap:8px;margin:8px 0">'+
   '<h4 style="margin:0;font-size:13px">'+(e?'Prüfung bearbeiten':'Prüfung anhängen')+'</h4>'+
   '<div class="field"><label>PRÜFUNG (AUS DEM ARCHIV)</label><select data-gf="ex">'+opts+'</select></div>'+
   '<div class="field"><label>NAME (NUR BEI EIGENER PRÜFUNG)</label><input data-gf="ti" type="text" maxlength="120" value="'+esc(e&&!e.ex?e.ti:'')+'"></div>'+
   '<div class="field"><label>AUSBILDER (HAT DIE PRÜFUNG ABGENOMMEN)</label><select data-gf="tr">'+tro+'</select></div>'+
   '<div class="field"><label>ABSOLVIERT AM</label><input data-gf="date" type="date" value="'+esc(e?e.date:new Date().toISOString().slice(0,10))+'"></div>'+
   '<div class="field"><label>BEMERKUNG / ERGEBNIS</label><textarea data-gf="note" rows="3" maxlength="1000">'+esc(e?e.note||'':'')+'</textarea></div>'+
   '<div style="display:flex;gap:8px"><button class="btn sm" type="submit">Speichern</button><button class="btn sm ghost" type="button" data-gact="cancel">Abbrechen</button></div></form>';
}
function gProg(g){
  var req=G.data.exams||[];if(!req.length)return '';
  var have={};g.exams.forEach(function(e){if(e.ex)have[e.ex]=1;have['t:'+String(e.ti).toLowerCase()]=1});
  var done=req.filter(function(x){return have[x.id]||have['t:'+String(x.ti).toLowerCase()]}),miss=req.filter(function(x){return done.indexOf(x)<0}),pc=Math.round(done.length/req.length*100);
  return '<div style="margin:8px 0 2px" title="'+(miss.length?'Fehlt noch: '+esc(miss.map(function(x){return x.ti}).join(', ')):'Alle Prüfungen abgelegt')+'"><div style="display:flex;justify-content:space-between;font-size:12px"><span class="muted">Prüfungen</span><b>'+done.length+' von '+req.length+'</b></div><div class="bar" style="height:6px"><i style="width:'+pc+'%"></i></div></div>';
}
function gCard(g){
  var ex=g.exams.slice().sort(function(a,b){return String(b.date).localeCompare(String(a.date))});
  var ev=g.events.slice().sort(function(a,b){return String(b.date).localeCompare(String(a.date))});
  var sn=gSeen(g.seen);
  var chips='<span class="chip vio">'+esc(g.label)+'</span> '+(g.trainer?'<span class="chip cyan">Ausbilder</span> ':'')+(g.inv?'<span class="chip">Jedi Ermittler</span> ':'')+(g.blocked?'<span class="chip red">gesperrt</span> ':'')+(g.expires?'<span class="chip">temporär</span> ':'')+(sn.days>=14?'<span class="chip red">inaktiv seit '+sn.days+' T</span> ':'');
  var list=ex.length?ex.map(function(e){return '<div class="fl" style="padding:10px 12px;margin:6px 0"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>'+esc(e.ti)+'</b><span class="muted" style="font-size:12px">'+gDay(e.date)+'</span></div>'+
     (e.trainer?'<div class="muted" style="font-size:12px;margin-top:2px">Ausbilder: '+gTrName(e)+'</div>':'')+
     (e.note?'<div style="font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;margin-top:4px">'+esc(e.note)+'</div>':'')+
     '<div class="muted" style="font-size:11px;margin-top:4px">eingetragen von '+esc(e.by||'')+' · '+esc(fDate(e.ts))+(e.edited?' · bearbeitet '+esc(fDate(e.edited)):'')+'</div>'+
     '<div style="display:flex;gap:8px;margin-top:6px"><button class="btn sm ghost" data-gact="eedit" data-col="exams" data-k="'+esc(g.key)+'" data-id="'+esc(e.id)+'">Bearbeiten</button><button class="btn sm danger" data-gact="edel" data-col="exams" data-k="'+esc(g.key)+'" data-id="'+esc(e.id)+'">Entfernen</button></div></div>'}).join(''):'<p class="muted" style="font-size:13px;margin:6px 0">Noch keine Prüfung absolviert.</p>';
  var elist=ev.length?ev.map(function(e){return '<div class="fl" style="padding:10px 12px;margin:6px 0"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span><span class="chip '+(G_KC[e.kind]||'')+'">'+esc(e.kind)+'</span> <b>'+esc(e.ti||'')+'</b></span><span class="muted" style="font-size:12px">'+gDay(e.date)+'</span></div>'+
     ((e.from||e.to)?'<div style="font-size:13px;margin-top:4px">'+esc(e.from||'?')+' → '+esc(e.to||'?')+'</div>':'')+
     (e.note?'<div style="font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;margin-top:4px">'+esc(e.note)+'</div>':'')+
     '<div class="muted" style="font-size:11px;margin-top:4px">eingetragen von '+esc(e.by||'')+' · '+esc(fDate(e.ts))+(e.edited?' · bearbeitet '+esc(fDate(e.edited)):'')+'</div>'+
     '<div style="display:flex;gap:8px;margin-top:6px"><button class="btn sm ghost" data-gact="eedit" data-col="events" data-k="'+esc(g.key)+'" data-id="'+esc(e.id)+'">Bearbeiten</button><button class="btn sm danger" data-gact="edel" data-col="events" data-k="'+esc(g.key)+'" data-id="'+esc(e.id)+'">Entfernen</button></div></div>'}).join(''):'<p class="muted" style="font-size:13px;margin:6px 0">Keine Einträge.</p>';
  var fx=G.form&&G.form.k===g.key&&G.form.col==='exams'?gForm(g,G.form.e?g.exams.filter(function(x){return x.id===G.form.e})[0]:null,'exams'):'';
  var fv=G.form&&G.form.k===g.key&&G.form.col==='events'?gForm(g,G.form.e?g.events.filter(function(x){return x.id===G.form.e})[0]:null,'events'):'';
  var nProm=g.events.filter(function(e){return e.kind==='Beförderung'}).length,nWarn=g.events.filter(function(e){return e.kind==='Verwarnung'||e.kind==='Suspendierung'}).length;
  return '<details class="fl" data-gk="'+esc(g.key)+'"'+(G.open[g.key]?' open':'')+' style="padding:0"><summary style="padding:12px 14px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;cursor:pointer"><span><b>'+esc(g.display)+'</b> <span class="muted" style="font-size:12px">· Wächter ID '+esc(g.sid)+'</span></span><span>'+chips+'<span class="chip">'+g.exams.length+' Prüfung'+(g.exams.length===1?'':'en')+'</span></span></summary><div style="padding:0 14px">'+gProg(g)+'</div>'+
   '<div style="padding:0 14px 14px;border-top:1px solid var(--line)">'+
   '<div class="muted" style="font-size:12px;margin:10px 0">Konto angelegt: '+(g.created?esc(fDate(g.created)):'unbekannt')+(g.expires?' · läuft ab: '+esc(fDate(g.expires)):'')+'<br><span class="'+(sn.cls==='red'?'rd':'')+'" style="'+(sn.cls==='red'?'color:#ff6b81':sn.cls==='amber'?'color:#e0b050':'')+'">'+esc(sn.txt)+'</span></div>'+
   '<label class="prchk" style="display:block;margin:6px 0"><input type="checkbox" data-gtrainer="'+esc(g.key)+'"'+(g.trainer?' checked':'')+'> Ausbilder: darf Prüfungen abnehmen</label>'+
   '<h4 style="margin:12px 0 2px;font-size:13px">Beförderungen und Verwarnungen'+(nProm||nWarn?' <span class="muted" style="font-weight:400">('+nProm+' Beförderung'+(nProm===1?'':'en')+', '+nWarn+' Verwarnung'+(nWarn===1?'':'en')+')</span>':'')+'</h4>'+elist+fv+(fv?'':'<button class="btn sm" data-gact="eadd" data-col="events" data-k="'+esc(g.key)+'">+ Beförderung / Verwarnung</button>')+
   '<h4 style="margin:16px 0 2px;font-size:13px">Absolvierte Prüfungen</h4>'+list+fx+(fx?'':'<button class="btn sm" data-gact="eadd" data-col="exams" data-k="'+esc(g.key)+'">+ Prüfung anhängen</button>')+
   '<div class="field" style="margin-top:12px"><label>NOTIZ ZUR AKTE</label><textarea data-gnote="'+esc(g.key)+'" rows="3" maxlength="4000">'+esc(g.note||'')+'</textarea></div><button class="btn sm ghost" data-gact="note" data-k="'+esc(g.key)+'">Notiz speichern</button></div></details>';
}
function gTrainersHtml(){
  var t=G.data.trainers;if(!t.length)return '';
  return '<div class="fl" style="padding:10px 14px;font-size:13px"><b>Ausbilder</b> <span class="muted">(abgenommene Prüfungen)</span><div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px">'+t.map(function(x){return '<span class="chip" title="'+esc(x.label)+'">'+esc(x.display)+' · '+esc(x.label)+' · '+x.n+'</span>'}).join('')+'</div></div>';
}
function renderG(){
  var q=G.q.toLowerCase(),L=G.data.list.filter(function(g){return !q||(g.display+' '+g.sid+' '+g.label+' '+g.exams.map(function(e){return e.ti}).join(' ')+' '+g.events.map(function(e){return e.kind+' '+e.ti}).join(' ')).toLowerCase().indexOf(q)>=0});
  $('#gBody').innerHTML=(G.loaded&&!q?gTrainersHtml():'')+(L.length?L.map(gCard).join(''):'<p class="muted">'+(G.loaded?(G.data.list.length?'Keine Treffer.':'Es gibt noch keine Konten, die hier erscheinen.'):'Lade …')+'</p>');
}
function loadG(){api('GET','/api/guards').then(function(j){G.data=j;G.loaded=true;if(!G.form)renderG();if(G.focus){var d=$('#gBody').querySelector('[data-gk="'+G.focus.replace(/"/g,'\\"')+'"]');if(d){d.open=true;G.open[G.focus]=true;d.scrollIntoView({block:'center'})}G.focus=null}}).catch(function(err){if(!(err&&err.code==='lockdown'))apiErr(err)})}
$('#gRefresh').addEventListener('click',function(){G.form=null;loadG()});
$('#gQ').addEventListener('input',function(){G.q=this.value.trim();renderG()});
$('#gBody').addEventListener('toggle',function(e){var d=e.target;if(d&&d.dataset&&d.dataset.gk)G.open[d.dataset.gk]=d.open},true);
$('#gBody').addEventListener('change',function(e){var c=e.target.closest('[data-gtrainer]');if(!c)return;var k=c.dataset.gtrainer;api('PATCH','/api/guards/'+encodeURIComponent(k),{trainer:c.checked}).then(function(){toast(c.checked?'Als Ausbilder eingetragen.':'Ausbilder-Recht entzogen.','cyan');loadG()}).catch(apiErr)});
$('#gBody').addEventListener('click',function(e){
  var b=e.target.closest('[data-gact]');if(!b)return;var a=b.dataset.gact,k=b.dataset.k,col=b.dataset.col;
  if(a==='eadd'){G.open[k]=true;G.form={k:k,col:col,e:null};renderG()}
  else if(a==='eedit'){G.open[k]=true;G.form={k:k,col:col,e:b.dataset.id};renderG()}
  else if(a==='cancel'){G.form=null;renderG()}
  else if(a==='edel'){if(!confirm('Diesen Eintrag von der Akte entfernen?'))return;api('DELETE','/api/guards/'+encodeURIComponent(k)+'/'+col+'/'+encodeURIComponent(b.dataset.id)).then(function(){toast('Eintrag entfernt.','red');loadG()}).catch(apiErr)}
  else if(a==='note'){var ta=$('#gBody').querySelector('[data-gnote="'+k.replace(/"/g,'\\"')+'"]');api('PATCH','/api/guards/'+encodeURIComponent(k),{note:ta?ta.value:''}).then(function(){toast('Notiz gespeichert.','cyan');loadG()}).catch(apiErr)}
});
$('#gBody').addEventListener('submit',function(e){
  var f=e.target.closest('[data-gform]');if(!f)return;e.preventDefault();
  var d={},k=f.dataset.gform,id=f.dataset.eid,col=f.dataset.col||'exams';f.querySelectorAll('[data-gf]').forEach(function(x){d[x.dataset.gf]=x.value});
  api(id?'PATCH':'POST','/api/guards/'+encodeURIComponent(k)+'/'+col+(id?'/'+encodeURIComponent(id):''),d).then(function(j){G.form=null;toast('Gespeichert.','cyan');loadG();if(!id)showForum(j&&j.forum)}).catch(apiErr);
});

/* ---------- Verknüpfungen (@[Name]), Erwähnt in, Versionsverlauf, Sprung aus der Suche ---------- */
function xlFind(name){
  var lc=String(name||'').trim().toLowerCase(),i;if(!lc)return null;
  for(i=0;i<S.persons.length;i++)if(String(S.persons[i].n).toLowerCase()===lc)return {k:'person',id:S.persons[i].id};
  for(i=0;i<S.reports.length;i++)if(String(S.reports[i].ti).toLowerCase()===lc)return {k:'report',id:S.reports[i].id};
  for(i=0;i<ops.length;i++)if(String(ops[i].n).toLowerCase()===lc)return {k:'op',id:ops[i].id};
  return null;
}
function xlGo(k,id){
  if(k==='person'){S.add=false;S.editP=null;S.selP=id;go('register')}
  else if(k==='report'){S.tab='Alle';S.rep=id;S.repEdit=null;S.rfEdit=null;go('berichte')}
  else if(k==='op')go('ops');
  else if(k==='order')go('auftraege');
  else if(k==='archive')go('archiv');
  else if(k==='guard'){G.focus=id;go('wachen')}
}
var XL_RE=/@\[([^\]\n]{1,80})\]/g;
function linkify(root){
  if(!root)return;
  var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:function(n){
    if(n.nodeValue.indexOf('@[')<0)return NodeFilter.FILTER_REJECT;
    var e=n.parentNode;while(e&&e!==root){if(/^(TEXTAREA|INPUT|SCRIPT|STYLE|A|BUTTON|SELECT)$/.test(e.nodeName))return NodeFilter.FILTER_REJECT;e=e.parentNode}
    return NodeFilter.FILTER_ACCEPT}}),list=[],n;
  while((n=w.nextNode()))list.push(n);
  list.forEach(function(t){
    var txt=t.nodeValue,last=0,m,frag=document.createDocumentFragment();XL_RE.lastIndex=0;
    while((m=XL_RE.exec(txt))){
      var f=xlFind(m[1]);if(!f)continue;
      if(m.index>last)frag.appendChild(document.createTextNode(txt.slice(last,m.index)));
      var a=document.createElement('a');a.className='xl';a.href='#';a.dataset.xl=f.k+'|'+f.id;a.textContent=m[1];a.title='Zur Verknüpfung springen';frag.appendChild(a);last=m.index+m[0].length;
    }
    if(!last)return;
    if(last<txt.length)frag.appendChild(document.createTextNode(txt.slice(last)));
    t.parentNode.replaceChild(frag,t);
  });
}
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a.xl[data-xl]');if(!a)return;e.preventDefault();var d=a.dataset.xl.split('|');xlGo(d[0],d.slice(1).join('|'))});
function xlTexts(){ // alle sichtbaren Texte, in denen Verknüpfungen stehen können
  var o=[];
  S.reports.forEach(function(r){var t=[r.body].concat((r.extra||[]).map(function(x){return x.v}),(r.files||[]).map(function(f){return f.text}));o.push({k:'report',id:r.id,t:r.ti,s:t.join('\n')})});
  S.persons.forEach(function(p){var t=[p.note,p.look].concat((p.extra||[]).map(function(x){return x.v}),(p.files||[]).map(function(f){return f.text}));o.push({k:'person',id:p.id,t:'Akte: '+p.n,s:t.join('\n')})});
  (S.orders||[]).forEach(function(a){o.push({k:'order',id:a.id,t:'Auftrag: '+a.ti,s:[a.desc,a.why].join('\n')})});
  return o;
}
function backlinks(kind,id,name){
  var lc=String(name).toLowerCase(),out=[];
  xlTexts().forEach(function(x){
    if(x.k===kind&&x.id===id)return;var re=/@\[([^\]\n]{1,80})\]/g,m,hit=false;
    while((m=re.exec(x.s)))if(m[1].trim().toLowerCase()===lc){hit=true;break}
    if(hit)out.push(x);
  });
  return out;
}
function setBlk(root,id,html,sig){
  var ex=root.querySelector('[data-blk="'+id+'"]');
  if(!html){if(ex)ex.remove();return}
  if(ex&&ex.dataset.sig===sig)return;
  if(ex)ex.remove();
  var d=document.createElement('div');d.className='blk';d.dataset.blk=id;d.dataset.sig=sig;d.innerHTML=html;root.appendChild(d);
}
function timelineHtml(p){
  var ev=[];if(p.ts)ev.push({t:p.ts,l:'Akte angelegt'});
  (p.files||[]).forEach(function(f){if(f.ts)ev.push({t:f.ts,l:'Eintrag: '+f.title+(f.byName?' ('+f.byName+')':'')})});
  if(p.edited&&typeof p.edited==='number')ev.push({t:p.edited,l:'Akte geändert'});
  if(ev.length<2)return '';
  ev.sort(function(x,y){return y.t-x.t});
  return '<details style="margin-bottom:8px"><summary style="cursor:pointer;font-family:var(--mono);font-size:11px;letter-spacing:.14em;color:var(--mute)">ZEITLEISTE ('+ev.length+')</summary><ol style="list-style:none;margin:8px 0 0;padding:0 0 0 10px;border-left:1px solid var(--line2);display:grid;gap:8px">'+
    ev.slice(0,30).map(function(x){return '<li style="font-size:12px"><span class="mono dim" style="color:var(--dim)">'+new Date(x.t).toLocaleDateString('de-DE')+'</span><br>'+esc(x.l)+'</li>'}).join('')+'</ol></details>';
}
function blkHtml(kind,id,name,hn,canHist,p){
  var bl=backlinks(kind,id,name),h=p?timelineHtml(p):'';
  if(bl.length)h+='<h4>ERWÄHNT IN</h4><div style="display:flex;flex-wrap:wrap;gap:6px">'+bl.map(function(x){return '<a class="chip xl" href="#" data-xl="'+esc(x.k+'|'+x.id)+'">'+esc(x.t)+'</a>'}).join('')+'</div>';
  if(canHist&&hn>0)h+='<div style="margin-top:8px"><button class="btn sm ghost" type="button" data-hist="'+esc(kind+'|'+id)+'">Versionsverlauf ('+hn+')</button></div>';
  return {html:h,sig:h};
}
function decorate(){
  var pd=$('#pDetail'),rd=$('#reader');
  if(pd){var p=!S.add&&!S.editP&&S.selP?find(S.selP):null;
    if(p){var b=blkHtml('person',p.id,p.n,p.hn||0,P('persons'),p);setBlk(pd,'x',b.html,b.sig)}else setBlk(pd,'x','','')}
  if(rd){var d=!S.repEdit&&S.rep?repById(S.rep):null;
    if(d){var b2=blkHtml('report',d.id,d.ti,d.hn||0,P('reports'));setBlk(rd,'x',b2.html,b2.sig)}else setBlk(rd,'x','','')}
  ['#pDetail','#reader','#v-auftraege','#v-ops','#v-wachen','#v-ris','#v-archiv'].forEach(function(q){linkify($(q))});
}
var decBusy=false,decObs=null;
function runDecorate(){if(decBusy)return;decBusy=true;try{decorate()}catch(e){}finally{if(decObs)decObs.takeRecords();decBusy=false}}
decObs=new MutationObserver(function(){runDecorate()});
['#pDetail','#reader','#v-auftraege','#v-ops','#v-wachen','#v-ris','#v-archiv'].forEach(function(q){var e=$(q);if(e)decObs.observe(e,{childList:true,subtree:true,characterData:true})});
/* Versionsverlauf */
function openHist(kind,id){
  var isP=kind==='person',base='/api/'+(isP?'persons':'reports')+'/'+encodeURIComponent(id);
  api('GET',base+'/history').then(function(j){
    var box=$('#hist .box');
    box.innerHTML='<div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><h3 style="margin:0">Versionsverlauf</h3><button class="btn sm ghost" type="button" data-hclose="1">Schließen</button></div>'+
     '<p class="muted" style="margin:0;font-size:12px">Die letzten Änderungen mit dem jeweils vorherigen Stand. Beim Wiederherstellen wird der heutige Stand selbst als neue Version gesichert.</p>'+
     (j.list.length?j.list.map(function(h){return '<div class="hv"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>'+esc(fDate(h.ts))+'</b><span class="muted" style="font-size:12px">von Wächter ID '+esc(h.by)+'</span></div>'+
        h.ch.map(function(c){return '<div class="muted" style="font-size:11px;letter-spacing:.1em;margin-top:6px">'+esc(c.l.toUpperCase())+'</div><div style="font-size:11px;opacity:.7">Vorher</div><pre class="alt">'+(c.old?esc(c.old):'<i>(leer)</i>')+'</pre><div style="font-size:11px;opacity:.7">Aktuell</div><pre class="neu">'+(c.now?esc(c.now):'<i>(leer)</i>')+'</pre>'}).join('')+
        '<button class="btn sm" type="button" data-hrest="'+esc(h.id)+'" data-hk="'+esc(kind+'|'+id)+'">Stand vor dieser Änderung wiederherstellen</button></div>'}).join(''):'<p class="muted">Noch keine Änderungen gespeichert.</p>');
    $('#hist').hidden=false;
  }).catch(apiErr);
}
$('#hist').addEventListener('click',function(e){
  if(e.target===this||e.target.closest('[data-hclose]')){this.hidden=true;return}
  var b=e.target.closest('[data-hrest]');if(!b)return;
  if(!confirm('Diesen früheren Stand wiederherstellen?'))return;
  var d=b.dataset.hk.split('|'),isP=d[0]==='person';
  api('POST','/api/'+(isP?'persons':'reports')+'/'+encodeURIComponent(d[1])+'/restore',{id:b.dataset.hrest}).then(function(){$('#hist').hidden=true;return loadData(true)}).then(function(){if(isP)renderRegister();else renderReports();toast('Stand wiederhergestellt.','cyan')}).catch(apiErr);
});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-hist]');if(!b)return;var d=b.dataset.hist.split('|');openHist(d[0],d.slice(1).join('|'))});
addEventListener('keydown',function(e){if(e.key==='Escape'){$('#hist').hidden=true;$('#xlAc').hidden=true}});
/* Autovervollständigung für @[ in Textfeldern */
var xlAcSel=0,xlAcTa=null,xlAcItems=[],xlAcPart='';
function xlAcHide(){$('#xlAc').hidden=true;xlAcTa=null}
function xlAcShow(ta,part){
  if(part===null)part=xlAcPart;else xlAcPart=part;
  var q=part.toLowerCase(),c=[];
  S.persons.forEach(function(p){c.push({n:p.n,k:'Person'})});S.reports.forEach(function(r){c.push({n:r.ti,k:'Bericht'})});ops.forEach(function(o){c.push({n:o.n,k:'Operation'})});
  xlAcItems=c.filter(function(x){return !q||String(x.n).toLowerCase().indexOf(q)>=0}).sort(function(a,b){var ap=String(a.n).toLowerCase().indexOf(q)===0?0:1,bp=String(b.n).toLowerCase().indexOf(q)===0?0:1;return ap-bp||String(a.n).localeCompare(String(b.n),'de')}).slice(0,8);
  if(!xlAcItems.length){xlAcHide();return}
  xlAcTa=ta;xlAcSel=Math.min(xlAcSel,xlAcItems.length-1);
  var r=ta.getBoundingClientRect(),el=$('#xlAc');
  el.innerHTML=xlAcItems.map(function(x,i){return '<button type="button" class="'+(i===xlAcSel?'on':'')+'" data-xi="'+i+'"><span>'+esc(x.n)+'</span><span class="mono muted" style="font-size:10px">'+x.k+'</span></button>'}).join('');
  el.style.left=Math.max(8,Math.min(r.left,innerWidth-350))+'px';el.style.top=Math.min(r.bottom+4,innerHeight-260)+'px';el.hidden=false;
}
function xlAcPick(i){
  var ta=xlAcTa,x=xlAcItems[i];if(!ta||!x)return;
  var pos=ta.selectionStart,before=ta.value.slice(0,pos),m=/@\[([^\]\n]{0,40})$/.exec(before);if(!m)return;
  var ins='@['+x.n+']',nv=before.slice(0,m.index)+ins+ta.value.slice(pos);
  ta.value=nv;var np=m.index+ins.length;ta.setSelectionRange(np,np);ta.dispatchEvent(new Event('input',{bubbles:true}));xlAcHide();ta.focus();
}
document.addEventListener('input',function(e){
  var ta=e.target;if(!ta||ta.tagName!=='TEXTAREA'||!(S.hosted&&H.user))return;
  var before=ta.value.slice(0,ta.selectionStart),m=/@\[([^\]\n]{0,40})$/.exec(before);
  if(!m){xlAcHide();return}xlAcSel=0;xlAcShow(ta,m[1]);
});
document.addEventListener('keydown',function(e){
  if($('#xlAc').hidden)return;
  if(e.key==='ArrowDown'){xlAcSel=Math.min(xlAcItems.length-1,xlAcSel+1);xlAcShow(xlAcTa,null);e.preventDefault()}
  else if(e.key==='ArrowUp'){xlAcSel=Math.max(0,xlAcSel-1);xlAcShow(xlAcTa,null);e.preventDefault()}
  else if(e.key==='Tab'||e.key==='Enter'){xlAcPick(xlAcSel);e.preventDefault();e.stopPropagation()}
},true);
$('#xlAc').addEventListener('mousedown',function(e){var b=e.target.closest('[data-xi]');if(b){e.preventDefault();xlAcPick(+b.dataset.xi)}});


/* ---------- Forenbeiträge ---------- */
var FP={list:[],open:{}};
var RC={list:[],review:false};
var RC_ST=['offen','in Prüfung','angenommen','abgelehnt'],RC_C={'offen':'amber','in Prüfung':'vio','angenommen':'cyan','abgelehnt':'red'};
function renderRc(){
  var el=$('#rcBody');if(!el)return;
  $('#rcListT').textContent=RC.review?'Alle Vorschläge':'Meine Vorschläge';
  el.innerHTML=RC.list.length?RC.list.map(function(x){
    var rv=RC.review,own=x.mine&&x.st==='offen';
    return '<div class="fl" style="padding:10px 12px"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><span><b>'+esc(x.name)+'</b>'+(x.rank?' <span class="muted">· '+esc(x.rank)+'</span>':'')+'</span><span><span class="chip '+(RC_C[x.st]||'')+'">'+esc(x.st.toUpperCase())+'</span> <span class="muted" style="font-size:12px">'+esc(fDate(x.ts))+' · '+esc(x.by)+'</span></span></div>'+
    '<div style="white-space:pre-wrap;margin-top:6px;font-size:14px">'+esc(x.why)+'</div>'+
    (x.note?'<div class="muted" style="margin-top:6px;font-size:13px">Anmerkung'+(x.dec?' ('+esc(x.dec)+')':'')+': '+esc(x.note)+'</div>':'')+
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:center">'+
    (rv?'<select data-rcst="'+esc(x.id)+'">'+RC_ST.map(function(t){return '<option'+(t===x.st?' selected':'')+'>'+esc(t)+'</option>'}).join('')+'</select><button class="btn sm ghost" data-rcact="note" data-id="'+esc(x.id)+'">Anmerkung</button>':'')+
    (rv||own?'<button class="btn sm ghost" data-rcact="del" data-id="'+esc(x.id)+'">Löschen</button>':'')+'</div></div>'}).join(''):'<p class="muted" style="margin:0">Noch keine Vorschläge.</p>';
}
function loadRc(){api('GET','/api/recruits').then(function(j){RC.list=j.list||[];RC.review=!!j.review;$('#rcLead').textContent=RC.review?'Vorschläge der Ratsmitglieder: prüfen, Status setzen und kommentieren.':'Jedi vorschlagen, die man sich ansehen sollte oder die Wächter werden sollten. Das Wachen Register prüft deine Vorschläge.';renderRc()}).catch(function(err){if(!(err&&err.code==='lockdown'))apiErr(err)})}
$('#rcForm').addEventListener('submit',function(e){e.preventDefault();var f=this;api('POST','/api/recruits',{name:$('#rcName').value,rank:$('#rcRank').value,why:$('#rcWhy').value}).then(function(){f.reset();toast('Vorschlag abgegeben.','cyan');loadRc()}).catch(apiErr)});
$('#rcBody').addEventListener('change',function(e){var c=e.target.closest('[data-rcst]');if(!c)return;api('PATCH','/api/recruits/'+c.dataset.rcst,{st:c.value}).then(function(){toast('Status gesetzt.','cyan');loadRc()}).catch(apiErr)});
$('#rcBody').addEventListener('click',function(e){var b=e.target.closest('[data-rcact]');if(!b)return;var id=b.dataset.id,x=RC.list.filter(function(y){return y.id===id})[0];if(!x)return;
  if(b.dataset.rcact==='note'){var n=prompt('Anmerkung zum Vorschlag:',x.note||'');if(n===null)return;api('PATCH','/api/recruits/'+id,{note:n}).then(function(){toast('Anmerkung gespeichert.','cyan');loadRc()}).catch(apiErr)}
  else if(b.dataset.rcact==='del'){if(!confirm('Diesen Vorschlag löschen?'))return;api('DELETE','/api/recruits/'+id).then(function(){toast('Gelöscht.','red');loadRc()}).catch(apiErr)}});
var FP_K={join:'cyan',leave:'red',exam:'amber',promo:'cyan',warn:'red'},FP_L={join:'AUFNAHME',leave:'RAUSWURF',exam:'FORTBILDUNG',promo:'BEFÖRDERUNG',warn:'VERWARNUNG'};
function renderFP(){
  var el=$('#fBody');if(!el)return;
  el.innerHTML=FP.list.length?FP.list.map(function(x){return '<div class="fl" style="padding:10px 12px"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><span><span class="chip '+(FP_K[x.kind]||'')+'">'+esc(FP_L[x.kind]||'BEITRAG')+'</span> <b>'+esc(x.ti)+'</b></span><span><span class="chip '+(x.status==='gepostet'?'cyan':'amber')+'">'+esc(x.status==='gepostet'?'gepostet':x.status==='bearbeitung'?'in Arbeit':'offen')+'</span> <span class="muted" style="font-size:12px">'+esc(fDate(x.ts))+' · '+esc(x.by)+'</span></span></div>'+
   (FP.open[x.id]?'<textarea readonly rows="10" style="width:100%;margin-top:8px;font-family:var(--mono);font-size:12px" data-fpsrc="'+esc(x.id)+'">'+esc(x.html)+'</textarea>':'')+
   (x.url?'<div style="margin-top:8px"><a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none" href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">Zum Forenbeitrag</a></div>':'')+
   '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn sm" data-fpact="copy" data-id="'+esc(x.id)+'">Quelltext kopieren</button><button class="btn sm ghost" data-fpact="show" data-id="'+esc(x.id)+'">'+(FP.open[x.id]?'Quelltext ausblenden':'Quelltext anzeigen')+'</button>'+
   (x.status==='gepostet'?'<button class="btn sm ghost" data-fpact="reopen" data-id="'+esc(x.id)+'">Wieder auf offen</button>':'<button class="btn sm ghost" data-fpact="done" data-id="'+esc(x.id)+'">Als gepostet markieren</button>')+
   '<button class="btn sm danger" data-fpact="del" data-id="'+esc(x.id)+'">Verwerfen</button></div></div>'}).join(''):'<p class="muted" style="font-size:13px;margin:0">Noch keine Forenbeiträge.</p>';
}
function loadFP(){var fpn=$('#fPanel');if(fpn)fpn.hidden=!(H.user&&H.user.fx);if(!(H.user&&H.user.fx))return;api('GET','/api/forum').then(function(j){FP.list=j.list||[];FP.thread=j.thread||'';var tl=$('#fThread');if(tl&&/^https?:\/\//.test(FP.thread)){tl.href=FP.thread;tl.hidden=false}renderFP()}).catch(function(){})}
$('#fBody').addEventListener('click',function(e){
  var b=e.target.closest('[data-fpact]');if(!b)return;var id=b.dataset.id,a=b.dataset.fpact,x=FP.list.filter(function(y){return y.id===id})[0];if(!x)return;
  if(a==='show'){FP.open[id]=!FP.open[id];renderFP()}
  else if(a==='copy'){var done=function(){toast('Quelltext kopiert. Im Forum im Quellcode-Modus einfügen.','cyan');if(x.status!=='gepostet'&&x.status!=='bearbeitung')api('PATCH','/api/forum/'+id,{status:'bearbeitung'}).then(loadFP).catch(function(){})};
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(x.html).then(done).catch(function(){FP.open[id]=true;renderFP();toast('Kopieren nicht erlaubt: Text unten markieren und mit Strg C kopieren.','amber')});
    else{FP.open[id]=true;renderFP();toast('Text unten markieren und mit Strg C kopieren.','amber')}}
  else if(a==='done'){var u=prompt('Link zum Forenbeitrag (optional):','');if(u===null)return;api('PATCH','/api/forum/'+id,{status:'gepostet',url:u}).then(function(){toast('Als gepostet markiert.','cyan');loadFP()}).catch(apiErr)}
  else if(a==='reopen'){api('PATCH','/api/forum/'+id,{status:'offen'}).then(loadFP).catch(apiErr)}
  else if(a==='del'){if(!confirm('Diesen Forenbeitrag verwerfen?'))return;api('DELETE','/api/forum/'+id).then(function(){toast('Verworfen.','red');loadFP()}).catch(apiErr)}
});
/* ---------- Archiv: Machtfähigkeiten und Prüfungen ---------- */
var AR={tab:'powers',data:{powers:[],tasks:[],write:false,others:false},edit:null,q:'',icon:'',iconDirty:false,leaders:[]};
var ARK={
 powers:{t:'Machtfähigkeiten',one:'Machtfähigkeit',tk:'n',nl:'Name'},
 tasks:{t:'Prüfungen',one:'Prüfung',tk:'ti',nl:'Prüfungsname'}
};
function arCanEdit(it){return !!AR.data.write&&(it.bk===(H.user&&H.user.name)||!!AR.data.others)}
function arIconBox(src){return src?'<img src="'+esc(src)+'" alt="" style="width:96px;height:96px;object-fit:contain">':'<span class="muted" style="font-size:34px;line-height:1" aria-hidden="true">✦</span>'}
function arForm(it){
  var K=ARK[AR.tab],isP=AR.tab==='powers';
  return '<form class="fl arCard" id="arForm" style="padding:12px;display:grid;gap:8px;'+(isP?'':'grid-column:1/-1;')+'">'+
   '<h3 style="margin:0;font-size:14px">'+(it?K.one+' bearbeiten':'Neue '+K.one)+'</h3>'+
   (isP?'<div class="field"><label for="ar_file">ICON (BILD HOCHLADEN)</label><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div id="arPrev" style="width:96px;height:96px;display:flex;align-items:center;justify-content:center;border:1px dashed var(--line2);border-radius:8px">'+arIconBox(AR.icon)+'</div><div style="display:grid;gap:6px"><input id="ar_file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"><button class="btn sm ghost" type="button" data-aract="noicon">Icon entfernen</button></div></div></div>':'')+
   '<div class="field"><label for="ar_n">'+esc(K.nl).toUpperCase()+' *</label><input id="ar_n" type="text" maxlength="'+(isP?80:120)+'" value="'+esc(it?it[K.tk]:'')+'"></div>'+
   (isP?'':'<div class="field"><label for="ar_lead">PRÜFUNGS LEITER</label><div id="arLeaders" style="display:flex;gap:6px;flex-wrap:wrap;min-height:26px;align-items:center"></div><select id="ar_lead"></select></div>')+
   '<div class="field"><label for="ar_desc">'+(isP?'BESCHREIBUNG DER FÄHIGKEIT':'PRÜFUNGSBESCHREIBUNG')+'</label><textarea id="ar_desc" rows="'+(isP?6:8)+'" maxlength="4000">'+esc(it?it.desc||'':'')+'</textarea></div>'+
   '<div style="display:flex;gap:8px"><button class="btn sm" type="submit">Speichern</button><button class="btn sm ghost" type="button" data-aract="cancel">Abbrechen</button></div></form>';
}
function arCard(it){
  var isP=AR.tab==='powers',K=ARK[AR.tab];
  var acts=arCanEdit(it)?'<div style="display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--line)"><button class="btn sm ghost" data-aract="edit" data-id="'+esc(it.id)+'">Bearbeiten</button><button class="btn sm danger" data-aract="del" data-id="'+esc(it.id)+'">Löschen</button></div>':'';
  var lead=!isP?'<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:8px 14px;border-bottom:1px solid var(--line);font-size:12px"><span class="muted">Prüfungs Leiter:</span>'+((it.leaders||[]).length?it.leaders.map(function(l){return '<span class="chip vio" title="'+(l.t==='p'?'Person':'Konto')+(l.gone?' (nicht mehr vorhanden)':'')+'">'+esc(l.n)+'</span>'}).join(''):'<span class="muted">keine</span>')+'</div>':'';
  var meta='<div class="muted" style="font-size:11px;padding:0 12px 10px">'+esc(fDate(it.ts))+' · '+esc(it.by||'')+(it.edited?' · bearbeitet '+esc(fDate(it.edited)):'')+'</div>';
  if(isP)return '<article class="arCard" style="border:2px solid var(--line2);border-radius:10px;display:flex;flex-direction:column;background:var(--panel);overflow:hidden">'+
    '<div style="height:130px;display:flex;align-items:center;justify-content:center;border-bottom:2px solid var(--line2)">'+arIconBox(it.icon)+'</div>'+
    '<h3 style="margin:0;padding:10px 12px;text-align:center;font-size:16px;border-bottom:2px solid var(--line2);overflow-wrap:anywhere">'+esc(it.n)+'</h3>'+
    '<div style="padding:12px;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;flex:1;min-height:80px">'+esc(it.desc||'')+'</div>'+meta+acts+'</article>';
  return '<article class="arCard" style="border:2px solid var(--line2);border-radius:10px;display:flex;flex-direction:column;background:var(--panel);overflow:hidden">'+
    '<h3 style="margin:0;padding:10px 14px;font-size:15px;border-bottom:2px solid var(--line2);overflow-wrap:anywhere">'+esc(it.ti)+'</h3>'+lead+
    '<div style="padding:14px;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;flex:1;min-height:90px">'+esc(it.desc||'')+'</div>'+meta+acts+'</article>';
}
function renderAr(){
  var D=AR.data,K=ARK[AR.tab],isP=AR.tab==='powers';
  $('#arTabs').innerHTML=Object.keys(ARK).map(function(k){return '<button data-artab="'+k+'" aria-pressed="'+(AR.tab===k)+'">'+ARK[k].t+' ('+(D[k]||[]).length+')</button>'}).join('');
  var q=AR.q.toLowerCase(),all=D[AR.tab]||[];
  var list=q?all.filter(function(it){return (String(it[K.tk]||'')+' '+String(it.desc||'')).toLowerCase().indexOf(q)>=0}):all;
  var h='';
  if(D.write)h+=AR.edit==='new'?'':'<div><button class="btn sm" data-aract="new">+ '+esc(K.one)+' eintragen</button></div>';
  else h+='<p class="muted" style="margin:0;font-size:12px">Nur lesen: Dir fehlt das Recht „Archiv“.</p>';
  var cards=(AR.edit==='new'?arForm(null):'')+list.map(function(it){return AR.edit===it.id?arForm(it):arCard(it)}).join('');
  if(!list.length&&AR.edit!=='new')cards='<p class="muted" style="margin:0">'+(all.length?'Keine Treffer.':'Noch keine Einträge.')+'</p>';
  h+='<div style="display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax('+(isP?'220px':'min(100%,340px)')+',1fr));align-items:stretch">'+cards+'</div>';
  $('#arBody').innerHTML=h;
  if(AR.tab==='tasks')arLeadDraw();
}
function arLeadDraw(){
  var box=$('#arLeaders'),sel=$('#ar_lead');if(!box||!sel)return;
  box.innerHTML=AR.leaders.length?AR.leaders.map(function(l,i){return '<span class="chip vio">'+esc(l.n)+' <button type="button" data-aract="unlead" data-i="'+i+'" aria-label="'+esc(l.n)+' entfernen" style="background:none;border:0;color:inherit;cursor:pointer;padding:0 0 0 4px">×</button></span>'}).join(''):'<span class="muted" style="font-size:12px">Noch keine gewählt.</span>';
  var c=AR.data.cand||{persons:[],users:[]},has=function(x){return AR.leaders.some(function(l){return l.t===x.t&&l.id===x.id})};
  var opt=function(x){return '<option value="'+esc(x.t+'|'+x.id)+'">'+esc(x.n)+'</option>'};
  sel.innerHTML='<option value="">+ Person oder Konto hinzufügen …</option><optgroup label="Konten">'+c.users.filter(function(x){return !has(x)}).map(opt).join('')+'</optgroup><optgroup label="Personen">'+c.persons.filter(function(x){return !has(x)}).map(opt).join('')+'</optgroup>';
}
function arResize(file){
  return new Promise(function(res,rej){
    if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type))return rej(new Error('Bitte ein Bild (PNG, JPEG, WebP oder GIF) wählen.'));
    var fr=new FileReader();fr.onerror=function(){rej(new Error('Das Bild konnte nicht gelesen werden.'))};
    fr.onload=function(){var im=new Image();im.onerror=function(){rej(new Error('Das Bild konnte nicht gelesen werden.'))};
      im.onload=function(){
        var sizes=[128,96,64],types=[['image/png'],['image/webp',.85],['image/jpeg',.8]];
        for(var i=0;i<sizes.length;i++){
          var n=sizes[i],c=document.createElement('canvas');c.width=n;c.height=n;var x=c.getContext('2d');
          var sc=Math.max(n/im.width,n/im.height),w=im.width*sc,h=im.height*sc;x.drawImage(im,(n-w)/2,(n-h)/2,w,h);
          for(var j=0;j<types.length;j++){var d=c.toDataURL(types[j][0],types[j][1]);if(d.indexOf('data:'+types[j][0])===0&&d.length<=55000)return res(d)}
        }
        rej(new Error('Das Bild ist nach dem Verkleinern noch zu groß. Bitte ein einfacheres Bild wählen.'));
      };im.src=fr.result};
    fr.readAsDataURL(file);
  });
}
function loadAr(){api('GET','/api/archive').then(function(j){AR.data=j;var a=document.activeElement;if(!AR.edit||!a||!a.closest||!a.closest('#arForm'))renderAr()}).catch(function(err){if(!(err&&err.code==='lockdown'))apiErr(err)})}
$('#arTabs').addEventListener('click',function(e){var b=e.target.closest('[data-artab]');if(b){AR.tab=b.dataset.artab;AR.edit=null;renderAr()}});
$('#arRefresh').addEventListener('click',loadAr);
$('#arQ').addEventListener('input',function(){AR.q=this.value.trim();AR.edit=null;renderAr()});
$('#arBody').addEventListener('change',function(e){
  if(e.target.id==='ar_lead'){var v=e.target.value.split('|'),t=v.shift(),id=v.join('|'),c=AR.data.cand||{persons:[],users:[]},x=(t==='p'?c.persons:c.users).filter(function(y){return y.id===id})[0];if(x&&!AR.leaders.some(function(l){return l.t===t&&l.id===id}))AR.leaders.push({t:t,id:id,n:x.n});arLeadDraw();return}
  if(e.target.id!=='ar_file'||!e.target.files[0])return;
  arResize(e.target.files[0]).then(function(d){AR.icon=d;AR.iconDirty=true;$('#arPrev').innerHTML=arIconBox(d)}).catch(function(err){toast(err.message,'red');e.target.value=''});
});
$('#arBody').addEventListener('click',function(e){
  var b=e.target.closest('[data-aract]');if(!b)return;var a=b.dataset.aract,base='/api/archive/'+AR.tab;
  if(a==='new'){AR.edit='new';AR.icon='';AR.iconDirty=false;AR.leaders=[];renderAr();return}
  if(a==='unlead'){AR.leaders.splice(+b.dataset.i,1);arLeadDraw();return}
  if(a==='cancel'){AR.edit=null;renderAr();return}
  if(a==='edit'){var cur=(AR.data[AR.tab]||[]).filter(function(x){return x.id===b.dataset.id})[0];AR.edit=b.dataset.id;AR.icon=cur&&cur.icon||'';AR.iconDirty=false;AR.leaders=((cur&&cur.leaders)||[]).map(function(l){return {t:l.t,id:l.id,n:l.n}});renderAr();return}
  if(a==='noicon'){AR.icon='';AR.iconDirty=true;var f=$('#ar_file');if(f)f.value='';$('#arPrev').innerHTML=arIconBox('');return}
  if(a==='del'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Wirklich löschen?';setTimeout(function(){if(b.isConnected){b.dataset.sure='';b.textContent='Löschen'}},4000);return}
    api('DELETE',base+'/'+encodeURIComponent(b.dataset.id)).then(function(){toast('Eintrag gelöscht.','red');loadAr()}).catch(apiErr)}
});
$('#arBody').addEventListener('submit',function(e){
  if(e.target.id!=='arForm')return;e.preventDefault();
  var K=ARK[AR.tab],d={};d[K.tk]=$('#ar_n').value.trim();d.desc=$('#ar_desc').value.trim();
  if(AR.tab==='powers'&&(AR.iconDirty||AR.edit==='new'))d.icon=AR.icon||'';
  if(AR.tab==='tasks')d.leaders=AR.leaders.map(function(l){return {t:l.t,id:l.id}});
  if(!d[K.tk]){toast('„'+K.nl+'“ fehlt.','red');return}
  var isNew=AR.edit==='new';
  api(isNew?'POST':'PATCH',isNew?'/api/archive/'+AR.tab:'/api/archive/'+AR.tab+'/'+encodeURIComponent(AR.edit),d).then(function(){AR.edit=null;toast('Gespeichert.','cyan');loadAr()}).catch(apiErr);
});

/* ---------- Palette ---------- */
function acts(){
  var a=[
   {l:'Dashboard',k:'Ansicht',f:function(){go('dashboard')}},{l:'Personenregister',k:'Ansicht',f:function(){go('register')}},
   {l:'Berichte',k:'Ansicht',f:function(){go('berichte')}},{l:'Galaxis Karte',k:'Ansicht',f:function(){go('karte')}},
   {l:'Archiv',k:'Ansicht',f:function(){go('archiv')}},{l:'Wachen Register',k:'Ansicht',f:function(){go('wachen')}},{l:'Aktive Aufträge',k:'Ansicht',f:function(){go('auftraege')}},{l:'Aufgaben',k:'Ansicht',f:function(){go('aufgaben')}},{l:'Einstellungen',k:'Ansicht',f:function(){go('einstellungen')}},{l:'RIS Kooperation',k:'Ansicht',f:function(){go('ris')}},{l:'Jedi Ermittler',k:'Ansicht',f:function(){if(S.hosted&&H.user&&H.user.inv)go('ermittler');else toast('Dafür fehlt die Freigabe „Jedi Ermittler“.','red')}},{l:'Operationen',k:'Ansicht',f:function(){go('ops')}},{l:'Logs',k:'Ansicht',f:function(){if(S.hosted&&P('logs'))go('logs');else toast('Dir fehlt das Recht „Logs“.','red')}},
   {l:'UMBRA auslösen',k:'Aktion',f:function(){umbraFlow()}},{l:'UMBRA beenden',k:'Aktion',f:function(){umbraTo(0)}}];
  if(P('persons'))a.push({l:'Person hinzufügen',k:'Aktion',f:function(){go('register');$('#addP').click()}});
  if(P('map'))a.push({l:'Karte bearbeiten',k:'Aktion',f:function(){go('karte');enterEdit()}});
  return a;
}
var palSel=0,palItems=[],palRes=[],palTimer=0,palBusy=false;
var XL_KIND={person:'Person',report:'Bericht',op:'Operation',order:'Auftrag',archive:'Archiv',guard:'Wachen Register'};
function renderPal(){
  var q=$('#palIn').value.toLowerCase();palItems=acts().filter(function(a){return a.l.toLowerCase().indexOf(q)>-1}).concat(q.length>=2?palRes.map(function(r){return {l:r.ti,k:XL_KIND[r.k]||r.k,sn:String(r.sn||r.sub).replace(/@\[([^\]]*)\]/g,'$1'),f:function(){xlGo(r.k,r.id)}}}):[]);palSel=Math.min(palSel,Math.max(palItems.length-1,0));
  $('#palList').innerHTML=palItems.map(function(a,i){return '<li><button class="'+(i===palSel?'on':'')+'" data-i="'+i+'"><span>'+esc(a.l)+(a.sn?'<small>'+esc(a.sn)+'</small>':'')+'</span><span class="mono muted" style="font-size:10px">'+esc(a.k)+'</span></button></li>'}).join('')||'<li class="muted" style="padding:10px 12px">'+(palBusy?'Suche …':'Nichts gefunden.')+'</li>';
}
function openPal(){$('#pal').hidden=false;$('#palIn').value='';palSel=0;palRes=[];renderPal();$('#palIn').focus()}
function closePal(){$('#pal').hidden=true}
function runPal(i){var a=palItems[i];if(a){closePal();a.f()}}
$('#palIn').addEventListener('input',function(){palSel=0;renderPal();clearTimeout(palTimer);var q=this.value.trim();
  if(q.length<2||!(S.hosted&&H.user)){palRes=[];palBusy=false;return}
  palBusy=true;palTimer=setTimeout(function(){api('GET','/api/search?q='+encodeURIComponent(q)).then(function(j){if($('#palIn').value.trim()!==q)return;palRes=j.list||[];palBusy=false;renderPal()}).catch(function(){palBusy=false})},250)});
$('#searchBtn').addEventListener('click',function(){openPal()});
$('#palIn').addEventListener('keydown',function(e){
  if(e.key==='ArrowDown'){palSel=Math.min(palItems.length-1,palSel+1);renderPal();e.preventDefault()}
  if(e.key==='ArrowUp'){palSel=Math.max(0,palSel-1);renderPal();e.preventDefault()}
  if(e.key==='Enter')runPal(palSel);
});
$('#palList').addEventListener('click',function(e){var b=e.target.closest('[data-i]');if(b)runPal(+b.dataset.i)});
$('#pal').addEventListener('click',function(e){if(e.target===this)closePal()});
addEventListener('keydown',function(e){
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#pal').hidden?openPal():closePal()}
  if(e.key==='Escape')closePal();
});

/* ---------- Navigation ---------- */
function go(v){
  if(!VIEWS[v])v='dashboard';
  if(S.hosted&&H.user&&H.user.ris&&v!=='ris'&&v!=='konto'&&v!=='einstellungen')v='ris';S.view=v;
  $$('.view').forEach(function(s){s.hidden=s.id!=='v-'+v});
  $$('#nav button').forEach(function(b){b.setAttribute('aria-current',b.dataset.nav===v?'page':'false')});
  if(v==='register')renderRegister();if(v==='berichte')renderReports();if(v==='karte'){syncMap();renderNode()}if(v==='ops')renderOps();if(v==='konto')renderKonto();if(v==='aufgaben')renderTasks();if(v==='logs'){if(!(S.hosted&&P('logs'))){go('dashboard');return}loadLogs()}if(v==='ris'){if(!(S.hosted&&H.user&&(H.user.ris||P('ris')))){go('dashboard');return}RIS.edit=null;renderRis();loadRis()}if(v==='auftraege')renderOrders();if(v==='einstellungen')renderPrefs();if(v==='archiv'){if(!(S.hosted&&H.user&&!H.user.ris)){go('dashboard');return}AR.edit=null;renderAr();loadAr()}if(v==='wachen'){if(!(S.hosted&&H.user&&H.user.perms&&H.user.perms.guards)){go('dashboard');return}G.form=null;renderG();loadG();loadFP()}if(v==='rekrut'){if(!(S.hosted&&H.user&&H.user.rc)){go('dashboard');return}loadRc()}if(v==='ermittler'){if(!(S.hosted&&H.user&&H.user.inv)){go('dashboard');return}INV.edit=null;renderInv();loadInv()}
  if(v==='dashboard'){renderDash();renderCards()}
  if(location.hash!=='#'+v){try{location.hash=v}catch(e){}}
  window.scrollTo(0,0);
}
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-nav],[data-go]');if(b)go(b.dataset.nav||b.dataset.go);
});
addEventListener('hashchange',function(){var v=location.hash.replace('#','');if(v&&v!==S.view)go(v)});

/* ---------- Uhr, Ticker ---------- */
function tickClock(){var d=new Date();$('#clock').textContent=pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds())}
tickClock();setInterval(tickClock,1000);
function renderTick(){
  var act=ops.filter(function(o){return o.p<100}).length;
  var t=['LAGE: '+(S.alarm?'UMBRA AKTIV':'BEREIT'),'AKTEN IM REGISTER: '+S.persons.length,'AKTIVE OPERATIONEN: '+act,'BERICHTE: '+S.reports.length,'SYSTEME AUF DER KARTE: '+S.map.nodes.length];
  $('#tick').innerHTML=t.concat(t).map(function(x){return '<span>'+x+'</span>'}).join('');
}
renderTick();

/* ---------- Zugriff und gemeinsame Daten ---------- */
async function initAccess(){
  var c=window.claude;if(!c||!c.use){initHosted();return}
  var user=null,db=null;
  try{user=await c.use('user')}catch(e){}
  try{db=await c.use('db')}catch(e){}
  S.db=db;
  var owner=false,edit=false,dw=null,me=null;
  if(user){
    try{owner=await user.isOwner();edit=await user.canEdit();dw=await user.can('data.write');me=await user.me()}catch(e){}
  }
  S.who=(me&&me.name)||'Nyx Varen';
  if(!db){S.role='Nur Lesen';S.canWrite=false;S.canMap=false}
  else{
    S.canMap=!!edit;
    S.canWrite=!!edit||dw===true||(dw===null&&!!user);
    S.role=owner?'Owner':(edit?'Editor':(dw===true?'Contributor':(dw===false?'Viewer':'Gast')));
  }
  applyRights();
  if(!db)return;
  db.collection('persons').onSnapshot(function(snap){
    S.persons=snap.docs.map(function(d){var o=Object.assign({},d.data());o.id=d.id;return o});S.loaded=true;
    if(S.selP&&!find(S.selP))S.selP=null;
    renderRegister();renderCards();
  },function(){toast('Das Personenregister konnte nicht live geladen werden.','red')});
  db.doc('map/layout').onSnapshot(function(snap){
    if(snap.exists){var d=snap.data();S.map={nodes:clone(d.nodes||[]),edges:clone(d.edges||[])}}
    else S.map=clone(DEF_MAP);
    if(!S.editing){if(S.selN&&!nodeByKey(S.selN))S.selN=null;if(S.view==='karte')renderNode()}
    renderLocs();renderCards();
  },function(){toast('Die Karte konnte nicht live geladen werden.','red')});
}

var ROLE_NAMES={viewer:'Schatten',agent:'Phantom',editor:'Spektral Rat',owner:'Schatten Leitung'};
function RN(k){var r=(H.roles||[]).filter(function(x){return x.key===k})[0];return r?r.label:(ROLE_NAMES[k]||k)}
function applyUser(u){S.whoName=u.display||u.name;S.sid=u.sid||'';var ai=$('#agentId');if(ai&&S.sid)ai.value=S.sid;S.canWrite=!!(u.perms&&(u.perms.persons||u.perms.files||u.perms.reports||u.perms.opsStart));S.canMap=!!(u.perms&&u.perms.map);S.role=u.label||RN(u.role)}
function myRank(){var r=(H.roles||[]).filter(function(x){return x.key===(H.user&&H.user.role)})[0];return r?r.rank:(H.user&&H.user.rank)||1}
function subsetMine(pm){var m=(H.user&&H.user.perms)||{};return PL.every(function(x){return !pm||!pm[x[0]]||!!m[x[0]]})}
function canAssignC(key){var r=(H.roles||[]).filter(function(x){return x.key===key})[0];if(!r)return false;if(key==='owner')return !!H.user.main;return H.user.role==='owner'||(r.rank<myRank()&&subsetMine(r.perms))}
function renderRoles(){
  var pan=$('#rolesPanel');pan.hidden=!P('groups');if(pan.hidden)return;
  $('#rHead').innerHTML='<th>Gruppe</th><th title="Rang 1 bis 10: Gruppen verwalten nur Gruppen und Konten mit niedrigerem Rang">Rang</th>'+PL.map(function(x){return '<th title="'+esc(x[2])+'">'+esc(x[1])+'</th>'}).join('')+'<th></th>';
  if(!H.roles||!H.roles.length){$('#rBody').innerHTML='<tr><td colspan="6" class="muted">Gruppen werden geladen …</td></tr>';return}
  if(!H.rdraft||!H.rdraft.length)H.rdraft=clone(H.roles);
  var meOwner=H.user.role==='owner';
  $('#rBody').innerHTML=H.rdraft.map(function(r,i){var o=r.key==='owner';var lock=!meOwner&&!o&&r.key&&(!subsetMine(r.perms)||(r.rank||1)>=myRank());
    return '<tr data-i="'+i+'"><td><input type="text" class="rl" maxlength="30" value="'+esc(r.label)+'" aria-label="Gruppenname"></td><td>'+(o?'<span class="muted" title="Die Schatten Leitung steht über allen Rängen">Leitung</span>':'<input type="number" class="rk" min="1" max="10" step="1" style="width:64px" value="'+(r.rank||1)+'" aria-label="Rang"'+(lock?' disabled':'')+'>')+'</td>'+PL.map(function(x){return '<td><input type="checkbox" class="rp" data-p="'+x[0]+'"'+((o||r.perms[x[0]])?' checked':'')+((o||lock||(!meOwner&&!P(x[0])))?' disabled':'')+' aria-label="'+x[1]+'"></td>'}).join('')+'<td>'+(lock?'<span class="muted">höhere Rechte</span>':r.builtin?'<span class="muted">Grundgruppe</span>':'<button type="button" class="btn sm danger rdel">Entfernen</button>')+'</td></tr>'}).join('')}
$('#rBody').addEventListener('input',function(e){var tr=e.target.closest('tr');if(!tr||!H.rdraft)return;var r=H.rdraft[+tr.dataset.i];if(e.target.classList.contains('rl'))r.label=e.target.value;if(e.target.classList.contains('rk'))r.rank=Math.max(1,Math.min(10,Math.round(+e.target.value)||1))});
$('#rBody').addEventListener('change',function(e){var tr=e.target.closest('tr');if(!tr||!H.rdraft||!e.target.classList.contains('rp'))return;H.rdraft[+tr.dataset.i].perms[e.target.dataset.p]=e.target.checked});
$('#rBody').addEventListener('click',function(e){var b=e.target.closest('.rdel');if(!b)return;H.rdraft.splice(+b.closest('tr').dataset.i,1);renderRoles()});
$('#rAdd').addEventListener('click',function(){if(!H.rdraft)return;H.rdraft.push({key:null,label:'',builtin:false,rank:1,perms:{open:true}});renderRoles();var i=$$('#rBody .rl');if(i.length)i[i.length-1].focus()});
$('#rReset').addEventListener('click',function(){H.rdraft=null;renderRoles()});
$('#rSave').addEventListener('click',function(){if(!H.rdraft)return;
  api('PUT','/api/roles',{roles:H.rdraft.map(function(r){return {key:r.key,label:r.label.trim(),perms:r.perms,rank:r.rank||1}})}).then(function(j){H.roles=j.roles;H.rdraft=null;renderRoles();renderKonto();toast('Gruppen und Rechte gespeichert.','cyan')}).catch(apiErr)});
/* ---------- Eigenes Hosting: Anmeldung über den Server ---------- */
var H={user:null,rev:0,timer:null};
/* Doppelklick-Schutz: zuletzt geklickter Knopf wird während einer Schreibanfrage gesperrt,
   identische gleichzeitige Schreibanfragen werden zusammengelegt. */
var lastBtn=null,lastBtnT=0,inflight={};
document.addEventListener('click',function(e){var b=e.target&&e.target.closest?e.target.closest('button'):null;if(b){lastBtn=b;lastBtnT=Date.now()}},true);
function undoToast(label,id){
  var t=document.createElement('div');t.className='toast cyan';
  var sp=document.createElement('span');sp.textContent=(label||'Gelöscht')+' ';t.appendChild(sp);
  var b=document.createElement('button');b.type='button';b.className='btn sm ghost';b.textContent='Rückgängig';t.appendChild(b);
  b.addEventListener('click',function(){b.disabled=true;
    api('POST','/api/undo/'+id).then(function(){t.remove();toast('Wiederhergestellt.','cyan');setTimeout(function(){location.reload()},700)}).catch(function(err){t.remove();apiErr(err)})});
  $('#toasts').appendChild(t);
  setTimeout(function(){t.style.transition='opacity .4s';t.style.opacity='0';setTimeout(function(){t.remove()},450)},9000);
}
function api(method,url,body){
  var write=method!=='GET',key=write?method+' '+url+' '+JSON.stringify(body===undefined?{}:body):'';
  if(write&&inflight[key])return inflight[key];
  var btn=write&&lastBtn&&Date.now()-lastBtnT<800&&!lastBtn.disabled&&document.body.contains(lastBtn)?lastBtn:null;
  if(btn)btn.disabled=true;
  var o={method:method,credentials:'same-origin',headers:{'X-Requested-With':'shadow-net'}};
  if(body!==undefined||method!=='GET'){o.headers['Content-Type']='application/json';o.body=JSON.stringify(body===undefined?{}:body)}
  var pr=fetch(url,o).then(function(r){
    return r.text().then(function(t){
      var j=null;try{j=JSON.parse(t)}catch(e){}
      if(j===null)throw {code:'no_api',status:r.status};
      if(!r.ok){
        if(j.code==='must_change'){showForce()}
        if(j.code==='lockdown'){showLock()}
        if(r.status===401&&H.user){H.user=null;showLogin()}
        throw {status:r.status,code:(j.code==='must_change'||j.code==='lockdown')?j.code:(r.status===403?'invalid_argument':'error'),message:j.error||''};
      }
      if(method==='DELETE'&&j.undo)undoToast('Gelöscht.',j.undo);
      return j;
    });
  });
  if(write){inflight[key]=pr;var done=function(){delete inflight[key];if(btn)btn.disabled=false};pr.then(done,done)}
  return pr;
}
function loadData(force){
  return api('GET','/api/data?since='+(force?0:H.rev)).then(function(j){
    if(j.same)return;
    if(j.me&&H.user){H.user=j.me;applyUser(j.me);applyRights()}
    H.rev=j.rev;if(j.groups)GROUPS=j.groups;applyConfig(j.config);if(typeof j.lockdown==='boolean')syncAlarm(j.lockdown);S.persons=j.persons||[];S.orders=j.orders||[];S.reports=j.reports||[];if(j.ops)ops=j.ops;S.loaded=true;
    if(S.rep&&!repById(S.rep))S.rep=null;
    if(S.selP&&!find(S.selP))S.selP=null;
    if(j.map)S.map={nodes:clone(j.map.nodes||[]),edges:clone(j.map.edges||[])};
    if(!S.editing){if(S.selN&&!nodeByKey(S.selN))S.selN=null;if(S.view==='karte')renderNode()}
    if(S.view==='auftraege'&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#auBody')))renderOrders();
    renderLocs();renderRegister();renderCards();renderDash();if(!S.repEdit&&!S.rfEdit)renderReports();renderOps();if(S.view==='konto'&&!S.cfgDraft)renderCfg();
  }).catch(function(){});
}
var hostedDb={
  collection:function(name){var base='/api/'+(name==='reports'?'reports':name==='ops'?'ops':'persons');return {
    add:function(d){return api('POST',base,d).then(function(j){return loadData(true).then(function(){return {id:j.id}})})},
    doc:function(id){var u=base+'/'+encodeURIComponent(id);return {
      update:function(d){return api('PATCH',u,d).then(function(){return loadData(true)})},
      delete:function(){return api('DELETE',u).then(function(){return loadData(true)})}}}
  }},
  doc:function(){return {set:function(d){return api('PUT','/api/map',d).then(function(){return loadData(true)})}}}
};
function pwPolicy(p){return p.length>=5&&/[A-Za-zÄÖÜäöüß]/.test(p)&&/[0-9]/.test(p)}
function showForce(){
  H.user=null;clearInterval(H.timer);$('#login').hidden=true;$('#force').hidden=false;$('#fErr').textContent='';
  if(H.tmpPw){$('#fCur').value=H.tmpPw;H.tmpPw='';$('#fNew').focus()}else $('#fCur').focus();
}
$('#forceForm').addEventListener('submit',function(e){
  e.preventDefault();var b=$('button[type=submit]',this),n=$('#fNew').value;
  if(n!==$('#fNew2').value){$('#fErr').textContent='Die neuen Passwörter stimmen nicht überein.';return}
  if(!pwPolicy(n)){$('#fErr').textContent='Mindestens 5 Zeichen mit Buchstaben und Zahlen.';return}
  b.disabled=true;$('#fErr').textContent='';
  api('POST','/api/password',{current:$('#fCur').value,next:n}).then(function(j){
    $('#forceForm').reset();$('#force').hidden=true;startHosted(j.user);toast('Passwort gespeichert. Willkommen.','cyan');
  }).catch(function(err){$('#fErr').textContent=(err&&err.message)||'Das hat nicht geklappt.'}).then(function(){b.disabled=false});
});
$('#forceOut').addEventListener('click',function(){api('POST','/api/logout').catch(function(){}).then(function(){$('#force').hidden=true;$('#forceForm').reset();H.user=null;showLogin()})});
function showLock(){H.locked=true;$('#login').hidden=true;$('#force').hidden=true;$('#lock').hidden=false}
function hideLock(){H.locked=false;$('#lock').hidden=true}
function syncAlarm(active){if(active!==S.alarm)setPhase(active?2:0)}
function umbraTo(next){
  if(S.hosted&&!P('lockdown')){toast('Dir fehlt das Recht „Notfall“.','red');return}
  if(S.hosted&&(next===2||(next===0&&S.phase===2))){
    api('POST','/api/lockdown',{active:next===2}).then(function(){setPhase(next)}).catch(writeErr);return}
  setPhase(next)
}
$('#lockOut').addEventListener('click',function(){api('POST','/api/logout').catch(function(){}).then(function(){hideLock();H.user=null;showLogin()})});
function startHosted(u){
  if(u.mustChange){showForce();return}
  H.user=u;S.hosted=true;S.db=hostedDb;S.who=u.name;
  applyUser(u);applyPrefs(u.prefs);
  $('#login').hidden=true;$('#logoutBtn').hidden=false;$('#navKonto').hidden=false;
  applyRights();
  if(u.ris){$$('#nav button').forEach(function(b){b.hidden=b.dataset.nav!=='ris'&&b.id!=='navKonto'&&b.id!=='navPref'});go('ris');clearInterval(H.timer);H.timer=setInterval(function(){if(!document.hidden&&S.view==='ris')loadRis()},15000);return}
  loadData(true);
  if(PREF.start&&!S.startDone){var sb=$('#nav [data-nav="'+PREF.start+'"]');if(sb&&!sb.hidden)go(PREF.start)}S.startDone=true;
  tkStart();
  clearInterval(H.timer);H.timer=setInterval(function(){
    if(document.hidden)return;
    if(H.locked)api('GET','/api/session').then(function(j){if(j.user&&!j.lockdown){hideLock();loadData(true)}}).catch(function(){});
    else loadData(false)},5000);
}
function showLogin(){tkStop();S.startDone=false;applyPrefs(null);
  clearInterval(H.timer);hideLock();
  S.canWrite=false;S.canMap=false;S.role='Nur Lesen';S.persons=[];S.reports=[];ops=[];S.rep=null;S.repEdit=null;S.selP=null;H.rev=0;
  if(S.editing)leaveEdit();
  $('#login').hidden=false;$('#logoutBtn').hidden=true;$('#searchBtn').hidden=true;$('#quickBtn').hidden=true;$('#navInv').hidden=true;$('#navRis').hidden=true;$('#navGuards').hidden=true;$('#navRec').hidden=true;$$('#nav button').forEach(function(b){if(b.dataset.nav==='dashboard'||b.dataset.nav==='register'||b.dataset.nav==='berichte'||b.dataset.nav==='karte'||b.dataset.nav==='ops'||b.dataset.nav==='archiv')b.hidden=false});INV.data={covers:[],informants:[],talks:[]};$('#navKonto').hidden=true;$('#navLogs').hidden=true;
  if(S.view==='konto')go('dashboard');
  applyRights();
}

/* ---------- Aufgaben ---------- */
var TK={mine:[],given:[],people:[],can:false,notes:[],seen:{},seenN:{},key:'',timer:null};
function tkLeft(due){if(!due)return 'ohne Frist';var d=due-Date.now();if(d<=0)return 'abgelaufen';var m=Math.round(d/60000);if(m<60)return 'noch '+m+' Min.';var h=Math.round(m/60);if(h<48)return 'noch '+h+' Std.';return 'noch '+Math.round(h/24)+' Tage'}
function tkLoad(){return api('GET','/api/tasks').then(function(j){TK.mine=j.mine||[];TK.given=j.given||[];TK.people=j.people||[];TK.can=!!j.can;TK.notes=j.notes||[];
  var n=TK.mine.filter(function(t){return t.st==='open'}).length;var sp=$('#navTasks span');if(sp)sp.textContent=n?'Aufgaben ('+n+')':'Aufgaben';
  if(S.view==='aufgaben'&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#v-aufgaben')))renderTasks();tkPopup()}).catch(function(){})}
function tkStart(){TK.seen={};TK.seenN={};TK.key='';clearInterval(TK.timer);tkLoad();TK.timer=setInterval(function(){if(!document.hidden&&H.user&&!H.user.ris)tkLoad()},15000)}
function tkStop(){clearInterval(TK.timer);TK.mine=[];TK.given=[];TK.notes=[];TK.key='';$('#tkPop').hidden=true}
function tkPopup(){
  var open=TK.mine.filter(function(t){return t.st==='open'&&!TK.seen[t.id]}),notes=TK.notes.filter(function(x){return !TK.seenN[x.id]});
  var key=open.map(function(t){return t.id}).join(',')+'|'+notes.map(function(x){return x.id}).join(',');
  if(!open.length&&!notes.length){$('#tkPop').hidden=true;TK.key='';return}
  if(key===TK.key&&!$('#tkPop').hidden)return;TK.key=key;
  var html='';
  notes.forEach(function(x){var late=x.kind==='late';html+='<div class="tkit'+(late?' late':'')+'"><h3 style="margin:0;font-size:14px">'+(late?'Aufgabe nicht erfüllt':'Aufgabe erledigt')+'</h3><div><b>'+esc(x.ti)+'</b></div><div class="muted">'+(late?esc(x.toName||x.to)+' hat die Aufgabe bis '+esc(fDate(x.due))+' nicht erledigt.':esc(x.toName||x.to)+' hat die Aufgabe erledigt'+(x.late?' (nach Ablauf der Frist)':'')+'.'+(x.reply?' Rückmeldung: „'+esc(x.reply)+'“':''))+'</div></div>'});
  open.forEach(function(t){html+='<div class="tkit'+(t.late?' late':'')+'"><h3 style="margin:0;font-size:14px">Neue Aufgabe</h3><div><b>'+esc(t.ti)+'</b></div>'+(t.text?'<div style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(t.text)+'</div>':'')+'<div class="muted" style="font-size:12px">Zugewiesen von Wächter ID '+esc(t.by)+' · Frist: '+(t.due?esc(fDate(t.due))+' ('+tkLeft(t.due)+')':'keine')+'</div><div class="row"><input type="text" class="tkRe" data-id="'+t.id+'" maxlength="500" placeholder="Rückmeldung (optional)" style="flex:1;min-width:160px"><button class="btn sm" data-tkdone="'+t.id+'">Erledigt melden</button></div></div>'});
  $('#tkPopBody').innerHTML=html;
  $('#tkPopAct').innerHTML='<button class="btn ghost" data-tkclose="1">'+(notes.length&&!open.length?'Verstanden':'Später erledigen')+'</button>'+(open.length?'<button class="btn ghost" data-tkview="1">Zu den Aufgaben</button>':'');
  $('#tkPop').hidden=false}
function tkClose(){var open=TK.mine.filter(function(t){return t.st==='open'}),ids=[];open.forEach(function(t){TK.seen[t.id]=1});TK.notes.forEach(function(x){TK.seenN[x.id]=1;ids.push(x.id)});$('#tkPop').hidden=true;TK.key='';if(ids.length)api('POST','/api/notes/ack',{ids:ids}).then(function(){TK.notes=TK.notes.filter(function(x){return ids.indexOf(x.id)<0})}).catch(function(){})}
function tkDone(id,re){api('POST','/api/tasks/'+id+'/done',{reply:re||''}).then(function(){toast('Aufgabe als erledigt gemeldet.','cyan');TK.key='';return tkLoad()}).catch(apiErr)}
function renderTasks(){
  if(!S.hosted||!H.user)return;
  $('#tkMine').innerHTML=TK.mine.length?TK.mine.map(function(t){var od=t.st==='open'&&t.due&&t.due<=Date.now();
    return '<div class="tkit'+(od?' late':'')+'"><div class="row"><b>'+esc(t.ti)+'</b>'+(t.st==='done'?'<span class="chip cyan">Erledigt</span>':(od?'<span class="chip red">Überfällig</span>':'<span class="chip amber">Offen</span>'))+'</div>'+(t.text?'<div style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(t.text)+'</div>':'')+'<div class="muted" style="font-size:12px">Von Wächter ID '+esc(t.by)+' · Frist: '+(t.due?esc(fDate(t.due))+(t.st==='open'?' ('+tkLeft(t.due)+')':''):'keine')+(t.st==='done'?' · erledigt '+esc(fDate(t.doneTs)):'')+'</div>'+
     (t.st==='open'?'<div class="row"><input type="text" class="tkRe" data-id="'+t.id+'" maxlength="500" placeholder="Rückmeldung (optional)" style="flex:1;min-width:160px"><button class="btn sm" data-tkdone="'+t.id+'">Erledigt melden</button></div>':'')+'</div>'}).join(''):'<p class="muted" style="margin:0">Keine Aufgaben.</p>';
  $('#tkNewPanel').hidden=!TK.can;$('#tkGivenPanel').hidden=!TK.can;
  if(TK.can){
    if(!$('#tkPeople').children.length||$('#tkPeople').dataset.n!==String(TK.people.length)){var sel={};$$('#tkPeople input:checked').forEach(function(c){sel[c.value]=1});$('#tkPeople').dataset.n=String(TK.people.length);$('#tkPeople').innerHTML=TK.people.map(function(p){return '<label class="prchk"><input type="checkbox" value="'+esc(p.name)+'"'+(sel[p.name]?' checked':'')+'> '+esc(p.display)+(p.sid?' <span class="muted mono" style="font-size:11px">'+esc(p.sid)+'</span>':'')+'</label>'}).join('')}
    $('#tkGiven').innerHTML=TK.given.length?TK.given.map(function(t){var od=t.st==='open'&&t.due&&t.due<=Date.now(),st=t.st==='done'?'<span class="chip cyan">Erledigt'+(t.late?' (verspätet)':'')+'</span>':(t.late||od?'<span class="chip red">Nicht erfüllt</span>':'<span class="chip amber">Offen</span>');
      return '<div class="tkit'+(t.late&&t.st==='open'?' late':'')+'"><div class="row"><b>'+esc(t.ti)+'</b>'+st+'<span class="muted" style="font-size:12px">an '+esc(t.toName)+(t.toSid?' ('+esc(t.toSid)+')':'')+(t.byFull&&t.byFull!==(H.user.display||H.user.name)?' · von '+esc(t.byFull):'')+'</span></div>'+(t.text?'<div class="muted" style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(t.text)+'</div>':'')+'<div class="muted" style="font-size:12px">Frist: '+(t.due?esc(fDate(t.due)):'keine')+(t.st==='done'?' · erledigt '+esc(fDate(t.doneTs)):'')+(t.reply?' · Rückmeldung: „'+esc(t.reply)+'“':'')+'</div><div class="row"><button class="btn sm danger" data-tkdel="'+t.id+'">Löschen</button></div></div>'}).join(''):'<p class="muted" style="margin:0">Noch keine Aufgaben zugewiesen.</p>'}
}
document.addEventListener('click',function(e){var b=e.target.closest('[data-tkdone],[data-tkclose],[data-tkview],[data-tkdel]');if(!b)return;
  if(b.dataset.tkclose){tkClose();return}
  if(b.dataset.tkview){tkClose();go('aufgaben');return}
  if(b.dataset.tkdone){var root=b.closest('.tkit'),re=root&&root.querySelector('.tkRe');tkDone(b.dataset.tkdone,re?re.value:'');return}
  if(b.dataset.tkdel){if(!confirm('Aufgabe wirklich löschen?'))return;api('DELETE','/api/tasks/'+b.dataset.tkdel,{}).then(function(){toast('Aufgabe gelöscht.','red');tkLoad()}).catch(apiErr)}});
$('#tkDue').addEventListener('change',function(){$('#tkOwn').hidden=this.value!=='own'});
$('#tkForm').addEventListener('submit',function(e){e.preventDefault();
  var to=$$('#tkPeople input:checked').map(function(c){return c.value});if(!to.length){toast('Bitte mindestens ein Konto auswählen.','red');return}
  var dv=$('#tkDue').value,due=0;if(dv==='own'){due=$('#tkOwn').value?new Date($('#tkOwn').value).getTime():0;if(!due){toast('Bitte eine Zeit wählen.','red');return}}else if(dv!=='0')due=Date.now()+(+dv)*3600000;
  api('POST','/api/tasks',{to:to,ti:$('#tkTi').value.trim(),text:$('#tkTx').value.trim(),due:due}).then(function(j){toast(j.n>1?j.n+' Aufgaben zugewiesen.':'Aufgabe zugewiesen.','cyan');$('#tkTi').value='';$('#tkTx').value='';$$('#tkPeople input').forEach(function(c){c.checked=false});tkLoad()}).catch(apiErr)});
function dcNotice(){var m=/[?&]dc=([a-z]+)/.exec(location.search);if(!m)return;try{history.replaceState(null,'',location.pathname+location.hash)}catch(e){}
  var T={linked:['Discord wurde mit deinem Konto verbunden.','cyan'],ok:['Über Discord angemeldet.','cyan'],unlinked:['Dieses Discord-Konto ist mit keinem Konto verbunden. Melde dich normal an und verbinde es im Reiter „Konto“.','red'],used:['Dieses Discord-Konto ist bereits mit einem anderen Konto verbunden.','red'],denied:['Die Discord-Anmeldung wurde abgebrochen.','red'],state:['Der Discord-Vorgang ist abgelaufen. Bitte erneut versuchen.','red'],error:['Discord antwortet nicht oder lehnt ab. Bitte später erneut versuchen.','red'],limit:['Zu viele Versuche. Bitte warte etwas.','red'],blocked:['Dieses Konto ist gesperrt.','red'],expired:['Dieses temporäre Konto ist abgelaufen.','red']}[m[1]];
  if(T)setTimeout(function(){toast(T[0],T[1])},600);if(m[1]==='linked')setTimeout(function(){if(H.user)go('konto')},900)}
function initHosted(){
  dcNotice();
  api('GET','/api/session').then(function(j){S.dcOn=!!j.discord;$('#dcLogin').hidden=!S.dcOn;if(j.user)startHosted(j.user);else showLogin()})
    .catch(function(){/* Kein Server erreichbar (z. B. GitHub Pages): Gastansicht mit Standarddaten */});
}
$('#dcLogin').addEventListener('click',function(){dcGo('login')});
$('#dcConnect').addEventListener('click',function(){dcGo('link')});
$('#dcUnlink').addEventListener('click',function(){api('POST','/api/discord/unlink',{}).then(function(){H.user.dc=null;renderDc();toast('Discord-Verbindung getrennt.','red')}).catch(apiErr)});
$('#loginForm').addEventListener('submit',function(e){
  e.preventDefault();var b=$('button',this);b.disabled=true;$('#lErr').textContent='';
  api('POST','/api/login',{username:$('#lUser').value.trim(),password:$('#lPass').value}).then(function(j){
    H.tmpPw=j.user.mustChange?$('#lPass').value:'';$('#lPass').value='';startHosted(j.user);
  }).catch(function(err){
    $('#lErr').textContent=err&&err.status===429?'Zu viele Versuche. Bitte warte 15 Minuten.':(err&&err.status?(err.message||'Benutzername oder Passwort stimmt nicht.'):'Der Server ist nicht erreichbar.');
  }).then(function(){b.disabled=false});
});
$('#logoutBtn').addEventListener('click',function(){
  api('POST','/api/logout').catch(function(){}).then(function(){H.user=null;showLogin()});
});
function apiErr(err){toast(err&&err.message?err.message:'Das hat nicht geklappt. Bitte versuche es erneut.','red')}

var LG={rows:[]};
function loadLogs(){
  api('GET','/api/logs?limit=3000').then(function(j){LG.rows=j.logs||[];LG.total=j.total||0;
    var fillSel=function(id,vals){var el=$(id),v=el.value;el.innerHTML='<option value="">Alle</option>'+vals.map(function(x){return '<option value="'+esc(x[0])+'">'+esc(x[1])+'</option>'}).join('');el.value=v};
    var us={},as={};LG.rows.forEach(function(r){var k=r.u||'';if(!us[k])us[k]=r.n||(r.u?r.u:'(unbekannt)');as[r.a]=1});
    fillSel('#lgU',Object.keys(us).sort(function(a,b){return String(us[a]).localeCompare(String(us[b]))}).map(function(k){return [k,us[k]]}));
    fillSel('#lgA',Object.keys(as).sort().map(function(a){return [a,a]}));
    renderLogs()}).catch(apiErr);
}
var LGCAT=[[/Anmeldung|Abmeldung|Passwort/,'Anmeldung und Passwort'],[/Person/,'Personen'],[/^Akte/,'Akten'],[/Anhang/,'Anhänge'],[/Bericht/,'Berichte'],[/Operation/,'Operationen'],[/Karte/,'Karte'],[/Notfall/,'Notfall'],[/Gruppen|Rechte/,'Gruppen und Rechte'],[/Konto/,'Konten'],[/Anpassung/,'Anpassung']];
function lgCat(a){for(var i=0;i<LGCAT.length;i++)if(LGCAT[i][0].test(a))return LGCAT[i][1];return 'Sonstiges'}
function lgBadA(a){return /fehlgeschlagen|gelöscht|entfernt|abgebrochen|Notfall/.test(a)}
function dayStart(v){if(!v)return null;var p=v.split('-');return new Date(+p[0],+p[1]-1,+p[2]).getTime()}
function renderLogs(){
  var cs=$('#lgC'),cv=cs.value;cs.innerHTML='<option value="">Alle</option>'+LGCAT.map(function(x){return x[1]}).concat(['Sonstiges']).filter(function(c){return LG.rows.some(function(r){return lgCat(r.a)===c})}).map(function(c){return '<option>'+esc(c)+'</option>'}).join('');cs.value=cv;
  var q=$('#lgQ').value.trim().toLowerCase(),fu=$('#lgU').value,fa=$('#lgA').value,fc=$('#lgC').value,bad=$('#lgBad').checked,
    from=dayStart($('#lgFrom').value),to=dayStart($('#lgTo').value);if(to!==null)to+=86400000;
  var l=LG.rows.filter(function(r){return (!fu||(r.u||'')===fu)&&(!fa||r.a===fa)&&(!fc||lgCat(r.a)===fc)&&(!bad||lgBadA(r.a))&&(from===null||r.ts>=from)&&(to===null||r.ts<to)&&(!q||((r.n||'')+' '+(r.sid||'')+' '+r.a+' '+(r.t||'')).toLowerCase().indexOf(q)>-1)});
  $('#lgBody').innerHTML=l.slice(0,1500).map(function(r){var b=lgBadA(r.a);
    return '<tr><td class="mono" style="white-space:nowrap;font-size:12px">'+esc(fDate(r.ts))+'</td><td><b>'+esc(r.n||'(unbekannt)')+'</b></td><td class="mono" style="font-size:12px">'+esc(r.sid||'')+'</td><td'+(b?' style="color:var(--red)"':'')+'>'+esc(r.a)+'</td><td style="overflow-wrap:anywhere;font-size:13px">'+esc(r.t||'')+'</td></tr>'}).join('')||'<tr><td colspan="5" class="muted">Keine Einträge für diese Filter.</td></tr>';
  $('#lgCount').textContent=l.length+' von '+LG.rows.length+' Einträgen'+(l.length>1500?' (die ersten 1500 angezeigt)':'')+' · gespeichert werden die letzten 3000 Aktionen';
}
function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
document.addEventListener('click',function(e){var b=e.target.closest('[data-lgr]');if(!b)return;
  if(b.dataset.lgr===''){$('#lgFrom').value='';$('#lgTo').value=''}else{var d=new Date();d.setDate(d.getDate()-(+b.dataset.lgr));$('#lgFrom').value=iso(d);$('#lgTo').value=iso(new Date())}renderLogs()});
$('#lgReset').addEventListener('click',function(){['lgQ','lgFrom','lgTo'].forEach(function(id){$('#'+id).value=''});['lgU','lgA','lgC'].forEach(function(id){$('#'+id).value=''});$('#lgBad').checked=false;renderLogs()});
['lgQ','lgU','lgA','lgC','lgFrom','lgTo','lgBad'].forEach(function(id){$('#'+id).addEventListener('input',renderLogs);$('#'+id).addEventListener('change',renderLogs)});
$('#lgRefresh').addEventListener('click',loadLogs);
/* ---------- Forum-Vorlagen (Einstellungen) ---------- */
var FT=null;
function renderFtpl(force){
  var pan=$('#ftPanel');pan.hidden=!(S.hosted&&P('config'));if(pan.hidden)return;
  if(FT&&!force)return;
  api('GET','/api/forum-tpl').then(function(d){FT=d;drawFtpl()}).catch(function(){pan.hidden=true});
}
function drawFtpl(){
  var ph=Object.keys(FT.placeholders).map(function(k){return '<code title="'+esc(FT.placeholders[k])+'">{'+k+'}</code>'}).join(' ');
  $('#ftBody').innerHTML='<div class="muted" style="font-size:12px">Platzhalter (Maus darüber für die Bedeutung): '+ph+'</div>'+FT.kinds.map(function(k){
    return '<div class="field" data-k="'+k.kind+'"><label for="ft_'+k.kind+'">'+esc(k.label.toUpperCase())+(k.custom?' · ANGEPASST':' · STANDARD')+'</label><textarea id="ft_'+k.kind+'" rows="8" spellcheck="false" style="font-family:monospace;font-size:12px;width:100%">'+esc(k.tpl)+'</textarea>'+
     '<div class="acts" style="margin-top:6px"><button class="btn sm" type="button" data-fa="save">Speichern</button><button class="btn sm ghost" type="button" data-fa="prev">Vorschau</button><button class="btn sm ghost" type="button" data-fa="reset">Zurücksetzen</button></div><div class="ftprev" hidden style="margin-top:8px;padding:10px;border:1px solid var(--line,#444);border-radius:6px;overflow:auto"></div></div>';
  }).join('');
}
$('#ftBody').addEventListener('click',function(e){
  var b=e.target.closest('[data-fa]');if(!b||b.disabled)return;
  var box=b.closest('[data-k]'),kind=box.dataset.k,ta=box.querySelector('textarea'),act=b.dataset.fa;
  b.disabled=true;
  var rq;
  if(act==='prev')rq=api('POST','/api/forum-tpl/'+kind+'/preview',{tpl:ta.value}).then(function(r){var p=box.querySelector('.ftprev');p.hidden=false;p.innerHTML='<iframe sandbox style="width:100%;height:340px;border:0;background:#2b2b2b;border-radius:6px"></iframe>';
    var h=r.html.replace(/<woltlab-spoiler[^>]*data-label="([^"]*)"[^>]*>/g,'<details class="sp" open><summary>$1</summary>').replace(/<\/woltlab-spoiler>/g,'</details>');
    var leg=/\[legend=[^\]]*\]/.test(h);h=h.replace(/<p>\s*\[legend=[^\]]*\]\s*<\/p>/g,'').replace(/<p>\s*\[\/legend\]\s*<\/p>/g,'');
    p.firstChild.srcdoc='<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#2b2b2b;color:#c4c4c4;font:14px/1.5 Roboto,Arial,sans-serif}body{padding:14px}.box{'+(leg?'border:1px solid #CFA63D;padding:18px;':'')+'}.text-center{text-align:center}p{margin:0 0 6px}img{max-width:100%;height:auto}a{color:#8ab4f8}.sp{max-width:640px;margin:8px auto;border:1px solid #444;border-radius:4px;background:#333;text-align:left}.sp summary{cursor:pointer;padding:6px 10px;font-weight:600}.sp p{padding:4px 10px 8px}</style><div class="box">'+h+'</div>'});
  else if(act==='reset')rq=api('PUT','/api/forum-tpl/'+kind,{tpl:''}).then(function(){toast('Vorlage zurückgesetzt.','cyan');renderFtpl(true)});
  else rq=api('PUT','/api/forum-tpl/'+kind,{tpl:ta.value}).then(function(){toast('Vorlage gespeichert.','cyan');renderFtpl(true)});
  rq.catch(apiErr).then(function(){b.disabled=false});
});
function renderCfg(){
  var pan=$('#cfgPanel');pan.hidden=!(S.hosted&&P('config'));renderFtpl();if(pan.hidden)return;
  if(!S.cfgDraft)S.cfgDraft={ranks:CFG.ranks.map(function(n){return {o:n,n:n}}),states:CFG.states.map(function(x){return {o:x.name,n:x.name,color:x.color,threat:x.threat}}),rtypes:CFG.rtypes.map(function(n){return {o:n,n:n}})};
  var D=S.cfgDraft;
  function col(k,title,ws){
    return '<div class="cfgcol" data-k="'+k+'"><h3 style="margin:0;font-size:14px">'+title+'</h3>'+D[k].map(function(it,i){
      return '<div class="cfgrow" data-k="'+k+'" data-i="'+i+'"><input type="text" class="cfn" maxlength="30" value="'+esc(it.n)+'" aria-label="'+title+' Name">'+
        (ws?'<select class="cfc" aria-label="Farbe" style="color:'+(COLHEX[it.color]||'#ccc')+'">'+Object.keys(COLNAME).map(function(c){return '<option value="'+c+'"'+(it.color===c?' selected':'')+'>'+COLNAME[c]+'</option>'}).join('')+'</select><label class="cft"><input type="checkbox" class="cft"'+(it.threat?' checked':'')+'> Bedrohung</label>':'')+
        '<button type="button" class="btn sm ghost" data-cfg="up" title="Nach oben" aria-label="Nach oben">▲</button><button type="button" class="btn sm ghost" data-cfg="down" title="Nach unten" aria-label="Nach unten">▼</button><button type="button" class="btn sm danger" data-cfg="del">Entfernen</button></div>'}).join('')+
      '<div><button type="button" class="btn sm" data-cfg="add" data-k="'+k+'">+ Hinzufügen</button></div></div>';
  }
  $('#cfgBody').innerHTML=col('ranks','Ränge',false)+col('states','Labels (Zugehörigkeit)',true)+col('rtypes','Berichtsarten',false);
}
function cfgRow(e){var r=e.target.closest('.cfgrow');return r?{k:r.dataset.k,i:+r.dataset.i}:null}
$('#cfgBody').addEventListener('input',function(e){var r=cfgRow(e);if(!r||!S.cfgDraft)return;if(e.target.classList.contains('cfn'))S.cfgDraft[r.k][r.i].n=e.target.value});
$('#cfgBody').addEventListener('change',function(e){var r=cfgRow(e);if(!r||!S.cfgDraft)return;
  if(e.target.classList.contains('cfc')){S.cfgDraft[r.k][r.i].color=e.target.value;e.target.style.color=COLHEX[e.target.value]||'#ccc'}
  if(e.target.classList.contains('cft'))S.cfgDraft[r.k][r.i].threat=e.target.checked});
$('#cfgBody').addEventListener('click',function(e){
  var b=e.target.closest('[data-cfg]');if(!b||!S.cfgDraft)return;var D=S.cfgDraft;
  if(b.dataset.cfg==='add'){var k=b.dataset.k;if(D[k].length>=(k==='rtypes'?8:k==='states'?12:30)){toast('Mehr Einträge sind hier nicht möglich.','red');return}
    D[k].push(k==='states'?{o:null,n:'',color:'amber',threat:false}:{o:null,n:''});renderCfg();var ins=$$('#cfgBody [data-k="'+k+'"] .cfn');if(ins.length)ins[ins.length-1].focus();return}
  if(b.dataset.cfg==='up'||b.dataset.cfg==='down'){var q=cfgRow(e),j=q.i+(b.dataset.cfg==='up'?-1:1),A=D[q.k];if(j<0||j>=A.length)return;var t=A[q.i];A[q.i]=A[j];A[j]=t;renderCfg();return}
  if(b.dataset.cfg==='del'){var r=cfgRow(e);if(D[r.k].length<=1){toast('Mindestens ein Eintrag muss bleiben.','red');return}D[r.k].splice(r.i,1);renderCfg()}
});
$('#cfgReset').addEventListener('click',function(){S.cfgDraft=null;renderCfg()});
$('#cfgSave').addEventListener('click',function(){
  var D=S.cfgDraft;if(!D||!P('config'))return;
  var strip=function(a,ws){return a.map(function(x){var o={o:x.o,n:x.n.trim()};if(ws){o.color=x.color;o.threat=!!x.threat}return o})};
  var body={ranks:strip(D.ranks),states:strip(D.states,true),rtypes:strip(D.rtypes)};
  api('PUT','/api/config',body).then(function(){S.cfgDraft=null;return loadData(true)}).then(function(){renderCfg();renderRegister();renderReports();toast('Anpassungen gespeichert.','cyan')}).catch(apiErr);
});
function renderDc(){var on=!!S.dcOn,u=H.user&&H.user.dc;$('#dcPanel').hidden=!(on||u);if($('#dcPanel').hidden)return;
  $('#dcInfo').textContent=u?'Verbunden mit Discord als „'+u.name+'“. Du kannst dich jetzt auch über Discord anmelden, ohne Name und Passwort einzugeben.':'Verbinde dein Konto mit Discord, dann kannst du dich damit anmelden, falls du deine Anmeldedaten vergisst. Es wird nur dein Discord-Name gelesen, kein Passwort und keine Nachrichten.';
  $('#dcConnect').hidden=!!u;$('#dcUnlink').hidden=!u}
function dcGo(mode){api('POST','/api/discord/start',{mode:mode}).then(function(j){location.href=j.url}).catch(apiErr)}
function renderKonto(){
  if(!H.user)return;
  renderDc();
  renderCfg();
  var own=P('accounts'),grp=P('groups');$('#nuInvF').hidden=H.user.role!=='owner';
  $('#ktLead').textContent='Angemeldet als '+(H.user.display||H.user.name)+(H.user.sid?' (Wächter ID '+H.user.sid+')':'')+' mit der Rolle '+S.role+'.'+(H.user.expires?' Dein Konto ist befristet bis '+expTxt(H.user.expires)+'.':'');
  renderRoles();$('#usersPanel').hidden=!own;
  if(!own&&!grp)return;
  api('GET','/api/users').then(function(j){
    var st=j.storage==='remote'?'Speicher: dauerhaft (Änderungen bleiben nach Neustarts erhalten).':j.storage==='remote-error'?'Speicher: Dauerspeicher antwortet gerade nicht, Änderungen werden nachgeholt.':'Speicher: FLÜCHTIG. Bei jedem Neustart gehen Konten, Personen und Berichte verloren (siehe README, Dauerspeicher).';
    $('#ktLead').textContent='Angemeldet als '+(H.user.display||H.user.name)+(H.user.sid?' (Wächter ID '+H.user.sid+')':'')+' mit der Rolle '+S.role+'. '+st;
    var isMain=!!H.user.main,roles=(H.roles=j.roles||[],renderRoles(),H.roles).map(function(x){return x.key}).filter(function(k){return canAssignC(k)});
    if(!own)return;
    var cur=$('#nuRole').value||'agent';
    $('#nuRole').innerHTML=roles.map(function(r){return '<option value="'+r+'"'+(r===cur?' selected':'')+'>'+RN(r)+'</option>'}).join('');
    $('#uBody').innerHTML=j.users.map(function(u){
      var dn=u.display||u.name,
        nm='<input type="text" class="udisp" maxlength="40" value="'+esc(dn)+'" aria-label="Name von '+esc(dn)+'" title="Nur Groß- und Kleinschreibung änderbar">',
        sid='<input type="text" class="usid mono" maxlength="20" value="'+esc(u.sid||'')+'" aria-label="Wächter ID von '+esc(dn)+'">',
        sv='<button class="btn sm" data-uact="save">Speichern</button>';
      if(u.untouchable)return '<tr><td><b>'+esc(dn)+'</b></td><td class="mono">'+esc(u.sid||'')+'</td><td><span class="chip vio">'+esc(u.groupLabel||RN('owner'))+'</span> <span class="chip cyan">Unantastbar</span></td><td class="muted">–</td><td class="muted">nur das Konto selbst (Passwort ändern)</td><td class="muted">unantastbar</td></tr>';
      if(u.main)return '<tr data-u="'+esc(u.name)+'" data-i="'+(u.inv?'1':'')+'">'+(isMain?'<td>'+nm+'</td><td>'+sid+'</td>':'<td><b>'+esc(dn)+'</b></td><td class="mono">'+esc(u.sid||'')+'</td>')+'<td><span class="chip vio">Haupt-Owner</span></td><td class="muted">–</td><td class="muted">über „Passwort ändern“</td><td>'+(isMain?'<div class="acts">'+sv+'<button class="btn sm ghost" data-uact="inv">'+(u.inv?'Ermittler entziehen':'Jedi Ermittler')+'</button></div>':'<span class="muted">nicht änderbar</span>')+'</td></tr>';
      if(u.name===H.user.name&&H.user.role!=='owner')return '<tr><td><b>'+esc(dn)+'</b></td><td class="mono">'+esc(u.sid||'')+'</td><td>'+esc(RN(u.role))+'</td><td class="muted">–</td><td class="muted">dein Konto</td><td class="muted">nicht änderbar</td></tr>';
      if(H.user.role!=='owner'&&u.role!=='owner'&&!canAssignC(u.role))return '<tr><td><b>'+esc(dn)+'</b></td><td class="mono">'+esc(u.sid||'')+'</td><td>'+esc(RN(u.role))+'</td><td class="muted">–</td><td class="muted">höhere Rechte</td><td class="muted">nur Schatten Leitung</td></tr>';
      if(u.role==='owner'&&!isMain)return '<tr><td><b>'+esc(dn)+'</b></td><td class="mono">'+esc(u.sid||'')+'</td><td><span class="chip vio">'+RN('owner')+'</span></td><td class="muted">–</td><td class="muted">nur Haupt-Owner</td><td class="muted">nur Haupt-Owner</td></tr>';
      var opts=roles.map(function(r){return '<option value="'+r+'"'+(u.role===r?' selected':'')+'>'+RN(r)+'</option>'}).join('');
      return '<tr data-u="'+esc(u.name)+'" data-b="'+(u.blocked?'1':'')+'" data-i="'+(u.inv?'1':'')+'" data-d="'+(u.decl?'1':'')+'" data-x="'+(u.risx?'1':'')+'" data-t="'+(u.taskx?'1':'')+'"><td>'+nm+'</td><td>'+sid+'</td>'+
       '<td><select class="urole" aria-label="Rolle von '+esc(dn)+'">'+opts+'</select></td>'+
       '<td class="muted"><div class="chips">'+(u.inv?'<span class="chip cyan">Jedi Ermittler</span>':'')+(u.decl?'<span class="chip vio">Deklassifizierer</span>':'')+(u.risx?'<span class="chip amber">RIS-Zugriff (einzeln)</span>':'')+(u.taskx?'<span class="chip vio">Darf Aufgaben verteilen</span>':'')+'</div></td><td class="muted"><div class="ustat"><div class="ustx">'+(u.mustChange?'wartet auf erste Anmeldung':'Passwort selbst gewählt')+'</div><div class="chips">'+(u.dc?'<span class="chip cyan">Discord verbunden</span>':'')+(u.ris?'<span class="chip amber">RIS-Konto</span>':'')+(u.blocked?'<span class="chip red">Gesperrt</span>':'')+(u.expires?'<span class="chip '+(u.expires<=Date.now()?'red':'vio')+'">'+(u.expires<=Date.now()?'abgelaufen seit ':'Temporär bis ')+esc(expTxt(u.expires))+'</span>':'')+'</div><select class="uexp" aria-label="Gültigkeit ändern"><option value="">Gültigkeit ändern …</option><option value="none">Unbefristet</option><option value="1h">1 Stunde ab jetzt</option><option value="24h">24 Stunden ab jetzt</option><option value="7d">7 Tage ab jetzt</option><option value="30d">30 Tage ab jetzt</option></select></div></td>'+
       '<td><div class="acts">'+sv+''+(H.user.role==='owner'?'<button class="btn sm ghost" data-uact="inv">'+(u.inv?'Ermittler entziehen':'Jedi Ermittler')+'</button>'+(u.ris?'':'<button class="btn sm ghost" data-uact="decl">'+(u.decl?'Deklassifizieren entziehen':'Deklassifizieren erlauben')+'</button><button class="btn sm ghost" data-uact="risx">'+(u.risx?'RIS-Zugriff entziehen':'RIS-Zugriff erteilen')+'</button><button class="btn sm ghost" data-uact="taskx">'+(u.taskx?'Aufgaben-Recht entziehen':'Aufgaben verteilen erlauben')+'</button>'+(u.dc?'<button class="btn sm ghost" data-uact="dcun">Discord trennen</button>':'')):'')+'<button class="btn sm ghost" data-uact="block">'+(u.blocked?'Entsperren':'Sperren')+'</button><button class="btn sm" data-uact="pw">Neues Passwort erzeugen</button><button class="btn sm danger" data-uact="del">Löschen</button></div></td></tr>';
    }).join('');
  }).catch(apiErr);
}
$('#uBody').addEventListener('change',function(e){
  var ex=e.target.closest('.uexp');
  if(ex){if(!ex.value)return;var trx=ex.closest('tr');api('PATCH','/api/users/'+encodeURIComponent(trx.dataset.u),{until:ex.value==='none'?null:Date.now()+DUR[ex.value]}).then(function(){toast('Gültigkeit geändert.','cyan');renderKonto()}).catch(function(err){apiErr(err);renderKonto()});return}
  var sel=e.target.closest('.urole');if(!sel)return;var tr=sel.closest('tr');
  api('PATCH','/api/users/'+encodeURIComponent(tr.dataset.u),{role:sel.value}).then(function(){toast('Rolle von '+tr.dataset.u+' geändert.','cyan')}).catch(function(err){apiErr(err);renderKonto()});
});
$('#uBody').addEventListener('click',function(e){
  var b=e.target.closest('[data-uact]');if(!b)return;var tr=b.closest('tr'),name=tr.dataset.u,a=b.dataset.uact;
  if(a==='save'){
    api('PATCH','/api/users/'+encodeURIComponent(name),{display:$('.udisp',tr).value.trim(),sid:$('.usid',tr).value.trim()}).then(function(){toast('Konto gespeichert.','cyan');renderKonto();if(H.user&&H.user.name===name)loadData(true)}).catch(apiErr);
    return;
  }
  if(a==='inv'){var ni=tr.dataset.i!=='1';api('PATCH','/api/users/'+encodeURIComponent(name),{inv:ni}).then(function(){toast(ni?'Ermittler-Freigabe erteilt.':'Ermittler-Freigabe entzogen.',ni?'cyan':'red');renderKonto();if(H.user&&H.user.name===name)loadData(true)}).catch(apiErr);return}
  if(a==='dcun'){api('PATCH','/api/users/'+encodeURIComponent(name),{dcUnlink:true}).then(function(){toast('Discord-Verknüpfung getrennt.','red');renderKonto()}).catch(apiErr);return}
  if(a==='taskx'){var nt=tr.dataset.t!=='1';api('PATCH','/api/users/'+encodeURIComponent(name),{taskx:nt}).then(function(){toast(nt?'Darf jetzt Aufgaben verteilen.':'Aufgaben-Recht entzogen.',nt?'cyan':'red');renderKonto();if(H.user&&H.user.name===name)loadData(true)}).catch(apiErr);return}
  if(a==='risx'){var nx=tr.dataset.x!=='1';api('PATCH','/api/users/'+encodeURIComponent(name),{risx:nx}).then(function(){toast(nx?'RIS Kooperation für dieses Konto freigegeben.':'RIS-Zugriff entzogen.',nx?'cyan':'red');renderKonto();if(H.user&&H.user.name===name)loadData(true)}).catch(apiErr);return}
  if(a==='decl'){var nd=tr.dataset.d!=='1';api('PATCH','/api/users/'+encodeURIComponent(name),{decl:nd}).then(function(){toast(nd?'Darf jetzt Berichte deklassifizieren.':'Deklassifizierungs-Recht entzogen.',nd?'cyan':'red');renderKonto()}).catch(apiErr);return}
  if(a==='block'){var nb=tr.dataset.b!=='1';api('PATCH','/api/users/'+encodeURIComponent(name),{blocked:nb}).then(function(){toast(nb?'Konto gesperrt. Aktive Sitzungen sind beendet.':'Konto entsperrt.',nb?'red':'cyan');renderKonto()}).catch(apiErr);return}
  if(a==='pw'){
    api('PATCH','/api/users/'+encodeURIComponent(name),{reset:true}).then(function(j){showCred(j.username,j.password,'Neues Passwort erzeugt');renderKonto()}).catch(apiErr);
  }
  if(a==='del'){
    if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Wirklich löschen?';setTimeout(function(){if(b.isConnected){b.dataset.sure='';b.textContent='Löschen'}},4000);return}
    var why=b.dataset.rec==='1'?'':prompt('Grund / Sonstiges für den Forenbeitrag „Rauswurf“ (optional):','');if(why===null)return;api('DELETE','/api/users/'+encodeURIComponent(name)+(why?'?reason='+encodeURIComponent(why):'')).then(function(j){toast('Konto '+name+' gelöscht.','red');renderKonto();showForum(j&&j.forum)}).catch(apiErr);
  }
});
function showForum(p){
  if(!p||!p.html)return;
  var old=document.getElementById('fpop');if(old)old.remove();
  var ov=document.createElement('div');ov.id='fpop';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
  ov.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:16px';
  var bx=document.createElement('div');bx.className='panel';bx.style.cssText='max-width:720px;width:100%;max-height:90vh;overflow:auto;padding:18px;display:flex;flex-direction:column;gap:10px;background:var(--panel);border:1px solid var(--line2);border-radius:12px';
  var h=document.createElement('h2');h.style.margin='0';h.textContent='Forenbeitrag';bx.appendChild(h);
  var d=document.createElement('p');d.className='muted';d.style.margin='0';d.textContent=p.ti+' – Quelltext kopieren und im Forum im Quellcode-Modus in einen neuen Beitrag einfügen.';bx.appendChild(d);
  var ta=document.createElement('textarea');ta.readOnly=true;ta.rows=12;ta.value=p.html;ta.style.cssText='width:100%;font-family:var(--mono);font-size:12px';bx.appendChild(ta);
  var row=document.createElement('div');row.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
  var lk=document.createElement('a');lk.className='btn ghost';lk.style.cssText='display:inline-flex;align-items:center;text-decoration:none';lk.textContent='Zum Forum öffnen';lk.target='_blank';lk.rel='noopener noreferrer';if(p.thread&&/^https?:\/\//.test(p.thread))lk.href=p.thread;
  var cp=document.createElement('button');cp.type='button';cp.className='btn';cp.textContent='Quelltext kopieren';
  cp.addEventListener('click',function(){var fb=function(){ta.focus();ta.select();toast('Text markiert: mit Strg C kopieren.','amber')};
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(p.html).then(function(){toast('Forenbeitrag kopiert.','cyan')}).catch(fb);else fb()});
  var dn=document.createElement('button');dn.type='button';dn.className='btn ghost';dn.textContent='Als gepostet markieren';
  dn.addEventListener('click',function(){var u=prompt('Link zum Forenbeitrag (optional):','');if(u===null)return;api('PATCH','/api/forum/'+encodeURIComponent(p.id),{status:'gepostet',url:u}).then(function(){toast('Als gepostet markiert.','cyan');ov.remove();if(typeof loadFP==='function')loadFP()}).catch(apiErr)});
  var cl=document.createElement('button');cl.type='button';cl.className='btn ghost';cl.textContent='Schließen';cl.addEventListener('click',function(){ov.remove();if(typeof loadFP==='function'&&S.hosted&&H.user&&H.user.perms&&H.user.perms.guards)loadFP()});
  row.appendChild(cp);if(lk.href)row.appendChild(lk);row.appendChild(dn);row.appendChild(cl);bx.appendChild(row);
  var n=document.createElement('p');n.className='muted';n.style.cssText='margin:0;font-size:12px';n.textContent='Der Beitrag bleibt auch im Wachen Register unter „Forenbeiträge“ gespeichert.';bx.appendChild(n);
  ov.appendChild(bx);ov.addEventListener('click',function(e){if(e.target===ov)cl.click()});document.body.appendChild(ov);ta.focus();ta.select();
}
function showCred(user,pw,title,sid){
  var box=$('#credBox');box.textContent='';
  var h=document.createElement('h2');h.textContent=title;box.appendChild(h);
  var p=document.createElement('p');p.className='muted';p.style.margin='0';p.textContent='Gib diese Zugangsdaten sicher weiter. Das Passwort ist nur jetzt sichtbar. Bei der ersten Anmeldung muss '+user+' ein eigenes Passwort wählen.';box.appendChild(p);
  var u=document.createElement('div');u.className='muted';u.textContent='Name (Anmeldung, Schreibweise egal)';box.appendChild(u);
  var cu=document.createElement('code');cu.textContent=user;box.appendChild(cu);
  if(sid){var sl0=document.createElement('div');sl0.className='muted';sl0.textContent='Wächter ID';box.appendChild(sl0);var sc0=document.createElement('code');sc0.textContent=sid;box.appendChild(sc0)}
  var l=document.createElement('div');l.className='muted';l.textContent='Erzeugtes Passwort';box.appendChild(l);
  var c=document.createElement('code');c.textContent=pw;box.appendChild(c);
  var bt=document.createElement('button');bt.className='btn sm';bt.type='button';bt.textContent='Zugangsdaten kopieren';
  bt.addEventListener('click',function(){var t='Name: '+user+(sid?'\nWächter ID: '+sid:'')+'\nPasswort: '+pw;
    (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){toast('Zugangsdaten kopiert.','cyan')}).catch(function(){var r=document.createRange();r.selectNodeContents(c);var sl=getSelection();sl.removeAllRanges();sl.addRange(r);toast('Passwort markiert. Mit Strg+C kopieren.','')})});
  box.appendChild(bt);box.hidden=false;
}
var DUR={'1h':3600e3,'6h':6*3600e3,'24h':86400e3,'3d':3*86400e3,'7d':7*86400e3,'30d':30*86400e3};
function untilFrom(sel,custom){if(!sel)return 0;if(sel==='custom'){var t=custom?new Date(custom).getTime():NaN;return isFinite(t)?t:false}return Date.now()+DUR[sel]}
function expTxt(t){return new Date(t).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}
$('#nuDur').addEventListener('change',function(){$('#nuUntil').hidden=this.value!=='custom'});
$('#newUserForm').addEventListener('submit',function(e){
  e.preventDefault();var f=this;
  var nb={username:$('#nuName').value.trim(),role:$('#nuRole').value||'viewer',reason:($('#nuReason')?$('#nuReason').value.trim():'')};if($('#nuType').value==='ris'){nb.ris=true;nb.role='viewer'}if($('#nuInv').value&&!nb.ris)nb.inv=true;var ut=untilFrom($('#nuDur').value,$('#nuUntil').value);if(ut===false){toast('Bitte ein Ablaufdatum wählen.','red');return}if(ut)nb.until=ut;if($('#nuSid').value.trim())nb.sid=$('#nuSid').value.trim();
  api('POST','/api/users',nb).then(function(j){
    f.reset();$('#nuUntil').hidden=true;showCred(j.username,j.password,'Konto angelegt',j.sid);renderKonto();showForum(j.forum);
  }).catch(apiErr);
});
$('#pwForm').addEventListener('submit',function(e){
  e.preventDefault();var f=this;
  if($('#pwNew').value!==$('#pwNew2').value){toast('Die neuen Passwörter stimmen nicht überein.','red');return}
  api('POST','/api/password',{current:$('#pwCur').value,next:$('#pwNew').value}).then(function(){f.reset();toast('Passwort geändert.','cyan')}).catch(apiErr);
});


/* ---------- Heute, Schnellmenü, Zuletzt angesehen, Konten-Filter, Kürzel ---------- */
var RECENT=[];try{RECENT=JSON.parse(localStorage.getItem('sh_recent')||'[]')}catch(e){}if(!Array.isArray(RECENT))RECENT=[];
function recent(k,id,label){if(!id||!label)return;RECENT=RECENT.filter(function(x){return !(x.k===k&&x.id===id)});RECENT.unshift({k:k,id:id,l:String(label).slice(0,40)});RECENT=RECENT.slice(0,6);try{localStorage.setItem('sh_recent',JSON.stringify(RECENT))}catch(e){}}
function navCount(id,label,n){var sp=$('#'+id+' span');if(sp)sp.textContent=n?label+' ('+n+')':label}
function renderToday(){
  var pan=$('#todayPanel');if(!pan)return;
  var on=!!(S.hosted&&H.user&&!H.user.ris);pan.hidden=!on;if(!on)return;
  var tasks=(TK.mine||[]).filter(function(t){return t.st==='open'}),late=tasks.filter(function(t){return t.due&&t.due<=Date.now()}).length,
      rc=RC.review?(RC.list||[]).filter(function(x){return x.st==='offen'}).length:0,
      fp=H.user.fx?(FP.list||[]).filter(function(x){return x.status!=='gepostet'}).length:0,
      op=ops.filter(function(o){return o.p<100}).length;
  var t=[['aufgaben','Offene Aufgaben',tasks.length,late?late+' überfällig':'',late>0],['ops','Laufende Operationen',op,'',false]];
  if(H.user.rc&&RC.review)t.push(['rekrut','Neue Vorschläge',rc,'warten auf Prüfung',rc>0]);
  if(H.user.fx)t.push(['wachen','Forenbeiträge offen',fp,'noch nicht gepostet',fp>0]);
  $('#todayBody').innerHTML=t.map(function(x){return '<button type="button" class="tile'+(x[2]?'':' zero')+(x[4]?' hot':'')+'" data-go="'+x[0]+'"><b>'+x[2]+'</b><span>'+esc(x[1])+(x[3]?' · '+esc(x[3]):'')+'</span></button>'}).join('');
  var rb=$('#recentBox');rb.hidden=!RECENT.length;
  $('#recentList').innerHTML=RECENT.map(function(x,i){return '<button type="button" data-rc="'+i+'">'+(x.k==='person'?'Person: ':'Bericht: ')+esc(x.l)+'</button>'}).join('');
  navCount('navTasks','Aufgaben',tasks.length);if(H.user.rc&&RC.review)navCount('navRec','Rekrutierung',rc);if(H.user.fx)navCount('navGuards','Wachen Register',fp);
}
$('#recentList').addEventListener('click',function(e){var b=e.target.closest('[data-rc]');if(!b)return;var x=RECENT[+b.dataset.rc];if(!x)return;
  if(x.k==='person'){if(!find(x.id)){toast('Diese Person gibt es nicht mehr.','red');return}S.add=false;S.editP=null;S.selP=x.id;go('register')}
  else{S.rep=x.id;S.repEdit=null;go('berichte')}});
var _rdash=renderDash;renderDash=function(){_rdash();renderToday();if(S.hosted&&H.user&&!H.user.ris){if(H.user.rc)loadRc();if(H.user.fx)loadFP()}};
var _rrc=renderRc;renderRc=function(){_rrc.apply(this,arguments);renderToday()};
var _rfp=renderFP;renderFP=function(){_rfp.apply(this,arguments);renderToday()};
var _tkl=tkLoad;tkLoad=function(){return _tkl().then(function(r){renderToday();return r})};
/* Schnellmenü */
var QK=[['Person anlegen','register',function(){if(P('persons')){S.add=true;S.editP=null;renderRegister()}}],['Bericht schreiben','berichte',function(){var b=$('#newRepBtn,#repNew,#addRep');if(b)b.click()}],['Aufgabe vergeben','aufgaben',function(){var e=$('#tkTi');if(e)e.focus()}],['Rekrutierungs-Vorschlag','rekrut',function(){var e=$('#rcName');if(e)e.focus()}]];
function quickItems(){return QK.filter(function(q){if(q[1]==='register')return P('persons');if(q[1]==='berichte')return P('reports');if(q[1]==='aufgaben')return TK.can;if(q[1]==='rekrut')return !!(H.user&&H.user.rc);return true})}
function quickClose(){$('#quickMenu').hidden=true;$('#quickBtn').setAttribute('aria-expanded','false')}
function quickToggle(){var m=$('#quickMenu');if(!m.hidden){quickClose();return}var it=quickItems();if(!it.length){toast('Dir fehlen die Rechte zum Anlegen.','red');return}
  m.innerHTML=it.map(function(q,i){return '<button type="button" role="menuitem" data-q="'+QK.indexOf(q)+'">'+esc(q[0])+'</button>'}).join('');m.hidden=false;$('#quickBtn').setAttribute('aria-expanded','true');m.firstChild.focus()}
$('#quickBtn').addEventListener('click',function(e){e.stopPropagation();quickToggle()});
$('#quickMenu').addEventListener('click',function(e){var b=e.target.closest('[data-q]');if(!b)return;var q=QK[+b.dataset.q];quickClose();go(q[1]);setTimeout(q[2],60)});
document.addEventListener('click',function(e){if(!e.target.closest('#quickMenu'))quickClose()});
/* Konten-Filter */
var UF='alle',UFS=[['alle','Alle'],['b','Gesperrt'],['i','Ermittler'],['d','Deklassifizierer'],['x','RIS-Zugriff'],['t','Aufgaben-Recht']];
function applyUF(){
  var bar=$('#ufBar');bar.innerHTML=UFS.map(function(f){return '<button type="button" data-uf="'+f[0]+'" aria-pressed="'+(UF===f[0])+'">'+f[1]+'</button>'}).join('');
  var n=0;$$('#uBody tr').forEach(function(tr){var show=UF==='alle'||tr.dataset[UF]==='1';tr.hidden=!show;if(show)n++});
}
$('#ufBar').addEventListener('click',function(e){var b=e.target.closest('[data-uf]');if(!b)return;UF=b.dataset.uf;applyUF()});
var _rk=renderKonto;renderKonto=function(){_rk();setTimeout(applyUF,400)};
new MutationObserver(function(){applyUF()}).observe($('#uBody'),{childList:true});
/* Kürzel */
function kbOpen(){$('#kbHelp').hidden=false;$('#kbClose').focus()}function kbShut(){$('#kbHelp').hidden=true}
$('#kbClose').addEventListener('click',kbShut);
var gKey=0;
addEventListener('keydown',function(e){
  if(e.key==='Escape'){kbShut();quickClose();return}
  var t=e.target,typing=t&&(/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)||t.isContentEditable);
  if(typing||e.ctrlKey||e.metaKey||e.altKey||!(S.hosted&&H.user))return;
  if(e.key==='?'){e.preventDefault();kbOpen()}
  else if(e.key==='n'&&!$('#quickBtn').hidden){e.preventDefault();quickToggle()}
  else if(e.key==='g'){gKey=Date.now()}
  else if(e.key==='h'&&Date.now()-gKey<1200){go('dashboard')}
});

/* ---------- Start ---------- */
fillSelects();renderGauges();renderCards();renderDash();renderRegister();renderReports();renderNode();renderOps();renderLocs();syncMap();
var start=location.hash.replace('#','');go(VIEWS[start]?start:'dashboard');
initAccess();
})();
