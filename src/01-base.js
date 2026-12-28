(function(){
// Versione mostrata in basso sulla mappa e in «Informazioni e sicurezza». APP_VER: terzo numero per le piccole modifiche, secondo per quelle grandi, primo solo su richiesta; il segnaposto di APP_BUILD lo sostituisce il workflow con data e ora.
var APP_VER='0.3.11',APP_BUILD='__BUILD__',APP_TAG='ALFA '+APP_VER+(APP_BUILD.charAt(0)==='_'?'':' · '+APP_BUILD);
// Testo dell'avviso di sicurezza: unico per la schermata iniziale (a ogni apertura) e per la scheda «Informazioni e sicurezza» (avvShow in 07-schermo.js).
var AVV_TXT=['Non è una carta nautica: non usarla per la navigazione né per la sicurezza in mare. Usa carte ufficiali aggiornate e gli strumenti di bordo.','Le profondità possono essere sbagliate, e secche, scogli o ostacoli possono mancare. Nelle zone tratteggiate la profondità è solo ipotizzata.','Posizione GPS, tracce, maree, rotte e stime dei consumi sono solo indicative.'];
// il testo si scrive nella schermata iniziale subito, prima del resto dell'avvio
(function(){var b=document.getElementById('splashtxt');if(!b)return;var h=document.createElement('h2');h.textContent='Avviso di sicurezza';b.appendChild(h);AVV_TXT.forEach(function(t){var p=document.createElement('p');p.textContent=t;b.appendChild(p);});b.className='on';}());
// copyright in fondo alla schermata iniziale
(function(){try{var s=document.getElementById('splash');if(!s)return;var p=document.createElement('p');p.id='splashcr';['© 2026 Andrea Bagato. Tutti i diritti riservati.','Vietata la diffusione non autorizzata.'].forEach(function(t){var r=document.createElement('span');r.textContent=t;p.appendChild(r);});s.appendChild(p);}catch(e){}}());
var DEG=Math.PI/180;
function lsGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
function lsSet(k,v){try{localStorage.setItem(k,v);return true;}catch(e){return false;}}
function lsDel(k){try{localStorage.removeItem(k);}catch(e){}}
// APK: waypoint, tracce, registrazione in corso e checklist in file privati (Directory.Data). Nel sito non cambia nulla.
// Ogni archivio ha due copie (a, b) scritte a turno: se una scrittura si interrompe resta valida l'altra.
var NAT_KEYS={isobate_wp:'waypoint',isobate_tracks:'tracce',isobate_trk_cur:'registrazione',isobate_checklists:'checklist',isobate_itin:'itinerari'},natFiles=false,natReady=function(f){f();};
function natStore(fs,warn){
 var mem={},seq={},slot={},ver={},lock={},wait={},dirty={},ok=false,q=Promise.resolve();
 function at(k,x){return {path:NAT_KEYS[k]+'.'+x+'.json',directory:'DATA',encoding:'utf8'};}
 function sum(v){var h=0,i;for(i=0;i<v.length;i++)h=(h*31+v.charCodeAt(i))|0;return h;}
 function unpack(t){try{var o=JSON.parse(t);if(typeof o.seq==='number'&&(o.d===null||(typeof o.d==='string'&&o.d.length===o.n&&sum(o.d)===o.h)))return o;}catch(e){}return null;}
 function read(k,x,n){return fs.readFile(at(k,x)).then(function(r){return {x:x,o:unpack(r.data)};},function(){return n<3?read(k,x,n+1):{x:x,err:true};});}
 function loadKey(k,names){
  return Promise.all(['a','b'].filter(function(x){return names.indexOf(NAT_KEYS[k]+'.'+x+'.json')>=0;}).map(function(x){return read(k,x,1);})).then(function(l){
   var best=null,broken=false;
   l.forEach(function(r){if(r.err)lock[k]=true;else if(!r.o)broken=true;else if(!best||r.o.seq>best.o.seq)best=r;});
   if(best){mem[k]=best.o.d;seq[k]=best.o.seq;slot[k]=best.x;}
   if(lock[k])warn('Archivio '+NAT_KEYS[k]+' non leggibile: chiudi e riapri l’app. Per sicurezza non lo sovrascrivo.');
   else if(broken)warn(best?'Archivio '+NAT_KEYS[k]+' danneggiato: ripristinata la versione precedente.':'Archivio '+NAT_KEYS[k]+' danneggiato e non recuperabile.');
  });
 }
 function write(k){
  var v=mem[k],x=slot[k]==='a'?'b':'a',n=(seq[k]||0)+1,o=at(k,x);
  o.data=JSON.stringify({seq:n,n:v===null?0:v.length,h:v===null?0:sum(v),d:v});
  return fs.writeFile(o).then(function(){slot[k]=x;seq[k]=n;dirty[k]=false;},function(){dirty[k]=true;warn('Non riesco a salvare '+NAT_KEYS[k]+' (memoria piena?). Esporta subito il file GPX.');});
 }
 function then(f){q=q.then(f).catch(function(){});}
 return {
  load:function(){
   return fs.readdir({path:'',directory:'DATA'}).then(function(r){
    var names=r.files.map(function(f){return typeof f==='string'?f:f.name;});
    return Promise.all(Object.keys(NAT_KEYS).map(function(k){return loadKey(k,names);}));
   }).then(function(){
    // registrazione già presente tra le tracce (chiusura tra le due scritture): non va duplicata
    try{var c=JSON.parse(mem.isobate_trk_cur);if(JSON.parse(mem.isobate_tracks).some(function(t){return t.id===c.id;}))mem.isobate_trk_cur=null;}catch(e){}
    ok=true;
   },function(){warn('Archivio dell’app non leggibile: chiudi e riapri. In questa sessione non salvo.');});
  },
  get:function(k){return typeof mem[k]==='string'?mem[k]:null;},
  set:function(k,v){
   if(!ok||lock[k])return false;
   mem[k]=String(v);ver[k]=(ver[k]||0)+1;
   if(!wait[k]){wait[k]=true;then(function(){wait[k]=false;return write(k);});} // una scrittura alla volta, sempre col dato più recente
   return true;
  },
  del:function(k){
   if(!ok||lock[k])return;
   var v=ver[k];
   // si accoda dopo il salvataggio delle tracce che segue; se quello fallisce, la registrazione resta
   Promise.resolve().then(function(){then(function(){
    if(ver[k]!==v||(k==='isobate_trk_cur'&&dirty.isobate_tracks))return;
    mem[k]=null;return write(k);
   });});
  },
  idle:function(){return q;}
 };
}
(function(){
 var fs=natPlugin('Filesystem');if(!fs||!window.Promise)return;
 var st=natStore(fs,function(m){wpToast('⚠ '+m,null,15000);}),g=lsGet,w=lsSet,d=lsDel,ready=st.load();
 natFiles=true;
 lsGet=function(k){return NAT_KEYS[k]?st.get(k):g(k);};
 lsSet=function(k,v){return NAT_KEYS[k]?st.set(k,v):w(k,v);};
 lsDel=function(k){if(NAT_KEYS[k])st.del(k);else d(k);};
 natReady=function(f){ready=ready.then(f).catch(function(e){if(typeof console!=='undefined')console.warn(e);});};
})();
function escHtml(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function pad2(n){return (n<10?'0':'')+n;}

// Ultima posizione: all'apertura la mappa parte da dove era stata lasciata (salvata da 12-avvio.js), così i tasselli di quella zona si caricano subito, anche se il GPS non aggancia.
var viewSaved=null;
try{viewSaved=JSON.parse(lsGet('isobate_view')||'null');}catch(e){}
if(!(viewSaved&&typeof viewSaved.lat==='number'&&typeof viewSaved.lng==='number'&&typeof viewSaved.z==='number'&&Math.abs(viewSaved.lat)<=85&&Math.abs(viewSaved.lng)<=180&&viewSaved.z>=6&&viewSaved.z<=20))viewSaved=null;
var map=L.map('map',{minZoom:6,maxZoom:20,zoomSnap:0}).setView(viewSaved?[viewSaved.lat,viewSaved.lng]:[40.2,12.6],viewSaved?viewSaved.z:7);
// Con le dita lo zoom è libero (zoomSnap:0); i tasti + e − vanno al mezzo livello successivo (8, 8.5, 9…)
map.zoomIn=function(){return map.setZoom(Math.floor(map.getZoom()*2+0.01)/2+0.5);};
map.zoomOut=function(){return map.setZoom(Math.ceil(map.getZoom()*2-0.01)/2-0.5);};
var OSM_CRED='<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
if(map.zoomControl&&map.zoomControl.setPosition)map.zoomControl.setPosition('bottomleft'); // zoom in basso a sinistra, in un riquadro (vedi styles.css)
map.attributionControl.setPrefix(false);map.attributionControl.addAttribution(OSM_CRED);// Satellite Esri: al largo e con molto zoom Esri non ha foto e manda un segnaposto («Map data not yet available»).
