// ricontrolla il satellite quando arrivano nuovi dati (ogni disegno) e a fine movimento
map.on('moveend zoomend',satSched);
var _renderSat=render;render=function(){var r=_renderSat.apply(this,arguments);satSched();return r;};

// Terra color sabbia: un disegno SOTTO le immagini (satellite/OSM), quindi si vede solo dove le immagini mancano (senza rete).
// Non cambia le funzioni di disegno: le avvolge e riusa le stesse righe di terra già calcolate per la maschera.
var TERRA='#948d7c',TERRA_Z=6,TERRA_DETT=8,terraSemp=null,terraRec=null,cT=document.createElement('canvas');
cT.style.cssText='position:absolute;left:0;top:0;pointer-events:none';cT.className='leaflet-zoom-animated';
map.createPane('terra').style.zIndex=150;map.getPane('terra').appendChild(cT);
var _landTerra=landSpans;landSpans=function(ways,W,H,ox,oy,zp,st){
 var sp=_landTerra.apply(this,arguments);
 if(terraRec&&sp.length)terraRec.push({ways:ways,sp:sp,ox:ox,oy:oy,zp:zp,st:st||1});
 return sp;
};
// Terraferma semplificata (lib/terra.js): da lontano (sotto TERRA_DETT) è l’unica usata; da vicino riempie solo i riquadri di 1°
// che non hanno una linea di costa (entroterra) e le fasce dove la costa tocca solo una parte del riquadro: lì restavano i buchi.
function terraVuoti(ct,xl){ // fasce (in mercatore) del riquadro dove la sua linea di costa non decide tra terra e mare
 var iv=[],i,j,w,m,b;
 for(i=0;i<ct.ways.length;i++){
  w=ct.ways[i];
  if(!w.box){m=w.m;b=[m[0],m[1],m[0],m[1]];for(j=2;j<m.length;j+=2){if(m[j]<b[0])b[0]=m[j];if(m[j+1]<b[1])b[1]=m[j+1];if(m[j]>b[2])b[2]=m[j];if(m[j+1]>b[3])b[3]=m[j+1];}w.box=b;}
  if(w.box[0]<=xl&&w.box[2]>xl)return [];
  iv.push([w.box[1],w.box[3]]);
 }
 iv.sort(function(p,q){return p[0]-q[0];});
 var y=mercY(ct.s+1),fine=mercY(ct.s),out=[];
 iv.forEach(function(v){if(v[0]>y&&y<fine)out.push([y,Math.min(v[0],fine)]);if(v[1]>y)y=v[1];});
 if(y<fine)out.push([y,fine]);
 return out;
}
function terraLontana(x,w,h,dett){
 if(typeof TERRA_SEMPL==='undefined'||!curLL)return;
 if(!terraSemp)terraSemp=TERRA_SEMPL.map(function(r){
  var p=new Float64Array(r.length),b=[1,1,0,0];
  for(var i=0;i<r.length;i+=2){var mx=mercX(r[i]/1000),my=mercY(r[i+1]/1000);p[i]=mx;p[i+1]=my;if(mx<b[0])b[0]=mx;if(my<b[1])b[1]=my;if(mx>b[2])b[2]=mx;if(my>b[3])b[3]=my;}
  return {p:p,b:b};
 });
 var o=map.project(curLL,curZ),zp=256*Math.pow(2,curZ);
 x.save();
 if(dett){
  if(!T){x.restore();return;}
  var nw=map.unproject(o,curZ),se=map.unproject(o.add([w,h]),curZ);
  x.beginPath();
  for(var ti=Math.floor(se.lat-T.lat0);ti<=Math.floor(nw.lat-T.lat0);ti++)
   for(var tj=Math.floor(nw.lng-T.lon0);tj<=Math.floor(se.lng-T.lon0);tj++){
    var x0=Math.floor(mercX(T.lon0+tj)*zp-o.x),x1=Math.ceil(mercX(T.lon0+tj+1)*zp-o.x),y0=Math.floor(mercY(T.lat0+ti+1)*zp-o.y),y1=Math.ceil(mercY(T.lat0+ti)*zp-o.y);
    var ct=coastTiles[ti+'_'+tj];
    if(!ct){x.rect(x0,y0,x1-x0,y1-y0);continue;} // senza linea di costa, o non ancora letta
    terraVuoti(ct,(x0+2+o.x)/zp).forEach(function(v){var a=Math.floor(v[0]*zp-o.y)-1,b=Math.ceil(v[1]*zp-o.y)+1;x.rect(x0,a,x1-x0,b-a);});
   }
  x.clip();
 }
 x.beginPath();
 terraSemp.forEach(function(g){
  if(g.b[2]*zp-o.x<0||g.b[0]*zp-o.x>w||g.b[3]*zp-o.y<0||g.b[1]*zp-o.y>h)return;
  var p=g.p;x.moveTo(p[0]*zp-o.x,p[1]*zp-o.y);
  for(var i=2;i<p.length;i+=2)x.lineTo(p[i]*zp-o.x,p[i+1]*zp-o.y);
  x.closePath();
 });
 x.fill('evenodd');x.restore();
}
function terraDraw(rec){
 var w=parseFloat(cB.style.width)||0,h=parseFloat(cB.style.height)||0,on=w>0&&h>0&&map.getZoom()>=TERRA_Z;
 cT.width=on?cB.width:0;cT.height=on?cB.height:0;cT.style.width=(on?w:0)+'px';cT.style.height=(on?h:0)+'px';
 if(!on)return;
 L.DomUtil.setPosition(cT,L.DomUtil.getPosition(cB));
 var x=cT.getContext('2d');x.setTransform(cB.width/w,0,0,cB.height/h,0,0);x.fillStyle=(typeof BAND_PALS!=='undefined'&&BAND_PALS[bandPal]&&BAND_PALS[bandPal].land)||TERRA; // terraferma abbinata alla tavolozza dei fondali
 var dett=map.getZoom()>=TERRA_DETT;
 terraLontana(x,w,h,dett);
 if(dett)rec.forEach(function(r){
  for(var k in coastTiles){
   var ct=coastTiles[k];if(ct.ways!==r.ways)continue;
   var x0=Math.floor(mercX(ct.w)*r.zp-r.ox),x1=Math.ceil(mercX(ct.w+1)*r.zp-r.ox),y0=Math.floor(mercY(ct.s+1)*r.zp-r.oy),y1=Math.ceil(mercY(ct.s)*r.zp-r.oy);
   x.beginPath();
   for(var i=0;i<r.sp.length;i+=3){
    var a=Math.max(0,x0,r.sp[i+1]),b=Math.min(w,x1,r.sp[i+2]),t=Math.max(y0,r.sp[i]*r.st),u=Math.min(y1,r.sp[i]*r.st+r.st);
    if(b>a&&u>t)x.rect(a,t,b-a,u-t);
   }
   x.fill();
  }
 });
}
var _renderTerra=render;render=function(){
 var rec=terraRec=[],r;
 try{r=_renderTerra.apply(this,arguments);}finally{terraRec=null;}
 if(!map._animatingZoom){try{terraDraw(rec);}catch(e){if(typeof console!=='undefined')console.warn('terra: '+e.message);}}
 return r;
};
var _xformTerra=xform;xform=function(pt,scale){_xformTerra(pt,scale);L.DomUtil.setTransform(cT,pt,scale);};

var idxBusy=false;
function loadIndex(){
 if(idxBusy)return;idxBusy=true;
 fetch('data/tiles.json',{cache:'no-cache'})
 .then(function(r){if(!r.ok)throw 0;return r.json();})
 .then(function(t){
  idxBusy=false;T=t;
  // Il mirino (centro) può arrivare su ogni punto dell'area dei tasselli medi e fini (da tiles.json), a qualsiasi zoom, e non oltre; il confine è tratteggiato; lo zoom minimo va da 6 a 9
  var la0=90,la1=-90,lo0=180,lo1=-180;
  ['M','F'].forEach(function(lv){var st=240*LV[lv].s/960;(t.levels[lv]||[]).forEach(function(k){var p=String(k).split('_'),ti=+p[0],tj=+p[1];if(!isFinite(ti)||!isFinite(tj))return;var a=t.lat0+ti*st,o=t.lon0+tj*st;if(a<la0)la0=a;if(a+st>la1)la1=a+st;if(o<lo0)lo0=o;if(o+st>lo1)lo1=o+st;});});
  if(la1>la0&&lo1>lo0){
   try{covB=L.latLngBounds([la0,lo0],[la1,lo1]);map.options.maxBoundsViscosity=1;
    // Leaflet limita i bordi dello schermo: qui si limita il centro (1 px di tolleranza) e, per il trascinamento, l'area si allarga di mezzo schermo
    map._limitCenter=function(c,z){
     var p=map.project(c,z),a=map.project(covB.getNorthWest(),z),b=map.project(covB.getSouthEast(),z),q=L.point(Math.max(a.x,Math.min(b.x,p.x)),Math.max(a.y,Math.min(b.y,p.y)));
     return p.distanceTo(q)<=1?c:map.unproject(q,z);
    };
    var largo=function(){var z=map.getZoom(),h=map.getSize().divideBy(2);return L.latLngBounds(map.unproject(map.project(covB.getNorthWest(),z).subtract(h),z),map.unproject(map.project(covB.getSouthEast(),z).add(h),z));};
    map.setMaxBounds(largo());map.on('zoomend resize',function(){map.options.maxBounds=largo();});
    map.setMinZoom(Math.max(6,Math.min(9,map.getBoundsZoom(covB,true))));}catch(e){covB=null;}
   // confine dei dati: tratteggio bianco su filo scuro, sopra le isobate, non intercetta i tocchi
   try{
    map.createPane('limite').style.zIndex=460;map.getPane('limite').style.pointerEvents='none';
    var lr=L.svg({pane:'limite',padding:0.5});
    L.rectangle(covB,{renderer:lr,fill:false,color:'#061b38',weight:4,opacity:0.7,interactive:false}).addTo(map);
    L.rectangle(covB,{renderer:lr,fill:false,color:'#fff',weight:2,dashArray:'8 8',interactive:false}).addTo(map);
   }catch(e){}
  }
  ['C','M','F'].forEach(function(L){avail[L]={};(t.levels[L]||[]).forEach(function(k){avail[L][k]=1;});});
  (t.coast||[]).forEach(function(k){coastAvail[k]=1;});
  update();
 })
 .catch(function(){idxBusy=false;say('Non riesco a caricare i dati della mappa.\nSe manca la rete, riprovo quando torna.');});
}
// Al ritorno della rete (o tornando nell'app) si riprova solo ciò che non era stato letto.
var satKo=false,osmKo=false;
sat.on('tileerror',function(){satKo=true;});
osm.on('tileerror',function(){osmKo=true;});
function retryNet(){
 if(navigator.onLine===false)return;
 if(satKo){satKo=false;if(map.hasLayer(sat))sat.redraw();}
 if(osmKo){osmKo=false;if(map.hasLayer(osm))osm.redraw();}
 if(!T){loadIndex();return;}
 var k,again=false;
 for(k in store)if(store[k].st===-1&&store[k].net){delete store[k];errN--;again=true;}
 for(k in coastLoaded)if(coastLoaded[k]===-1){delete coastLoaded[k];errN--;again=true;}
 if(again)update();
}
window.addEventListener('online',function(){setTimeout(retryNet,1000);});
document.addEventListener('visibilitychange',function(){if(!document.hidden)retryNet();});
loadIndex();
// Se l'app passa in secondo piano o si chiude durante una registrazione, la traccia in corso viene salvata subito:
// alla riapertura risulta fermata e salvata (vedi trkLoad), con tutti i punti fino a quel momento.
function trkSafeSave(){try{if(trkCur&&trkCur.pts.length)trkSaveCur();}catch(e){}}
try{document.addEventListener('visibilitychange',function(){if(document.hidden)trkSafeSave();});window.addEventListener('pagehide',trkSafeSave);}catch(e){}
// Feedback visivo sui pulsanti: un’onda parte dal punto toccato (stile A). Non cambia dimensioni né posizione dei pulsanti:
// l’onda sta in un contenitore trasparente dentro il pulsante, che non intercetta tocchi e sparisce da solo; si annulla se il tocco diventa uno scorrimento.
var rpLast=null;
function rpClear(){if(rpLast){try{rpLast.remove();}catch(e){}rpLast=null;}}
function rpStart(e){
 try{
  var t=e&&e.target&&e.target.closest?e.target.closest('button,[role="button"]'):null;
  if(!t||t.disabled||t.getAttribute('aria-disabled')==='true')return;
  if(e.button>0||(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches))return;
  var r=t.getBoundingClientRect();if(r.width<24||r.height<24)return;
  if(getComputedStyle(t).position==='static')t.style.position='relative';
  rpClear();
  var w=document.createElement('span'),c=document.createElement('span'),d=Math.round(Math.max(r.width,r.height)*2);
  w.className='rpw';c.className='rpc';
  c.style.width=c.style.height=d+'px';c.style.left=Math.round(e.clientX-r.left-d/2)+'px';c.style.top=Math.round(e.clientY-r.top-d/2)+'px';
  w.appendChild(c);t.appendChild(w);rpLast=w;
  setTimeout(function(){try{w.remove();}catch(x){}if(rpLast===w)rpLast=null;},600);
 }catch(x){}
}
try{
 var rpS=document.createElement('style');
 rpS.textContent='.rpw{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;border-radius:inherit;pointer-events:none}.rpc{position:absolute;border-radius:50%;background:currentColor;opacity:.22;transform:scale(0);animation:rpa .5s ease-out forwards}@keyframes rpa{to{transform:scale(1);opacity:0}}';
 document.head.appendChild(rpS);
 document.addEventListener('pointerdown',rpStart,true);
 document.addEventListener('pointercancel',rpClear,true);
}catch(e){}
try{if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(function(){});}catch(e){}
// Ultima posizione: si salva 1,5 s dopo l'ultimo spostamento e quando l'app va in secondo piano; alla riapertura la mappa riparte da lì (vedi 01-base.js).
var viewT=0;
function viewSave(){clearTimeout(viewT);viewT=0;try{var c=map.getCenter();if(!isFinite(c.lat)||!isFinite(c.lng))return;lsSet('isobate_view',JSON.stringify({lat:Math.round(c.lat*1e5)/1e5,lng:Math.round(c.lng*1e5)/1e5,z:Math.round(map.getZoom()*100)/100}));}catch(e){}}
map.on('moveend',function(){if(!viewT)viewT=setTimeout(viewSave,1500);});
try{document.addEventListener('visibilitychange',function(){if(document.hidden)viewSave();});window.addEventListener('pagehide',viewSave);}catch(e){}
// Livelli di porti e segnali (data/segnali.json, da OpenStreetMap), accesi e spenti dalla pagina «Mappa».
var SEG_LIV=[['P','Porti',1],['A','Aree protette e divieti',1],['n','Nomi di città, isole e capi',1],['B','Boe e mede',0],['F','Fari e fanali',0]];
var segOn={},segMeta=null,segVisti=[],segDati=null,segStato=0,segG=L.layerGroup().addTo(map),segAperto=false;
try{segOn=JSON.parse(lsGet('isobate_layers')||'{}')||{};}catch(e){}
SEG_LIV.forEach(function(l){if(typeof segOn[l[0]]!=='boolean')segOn[l[0]]=!!l[2];});
var SEG_ICO={P:['#0b4f9e','#fff','⚓'],F:['#ffd21f','#3a2d00','✱'],B:['#f4b400','#222','◆']};
var SEG_ZONE={A:'riserva integrale',B:'riserva generale',C:'riserva parziale'};
function segZonaTxt(nome){
 var m=/zona\s+([abc])(?![a-zà-ù])/i.exec(nome);if(!m)return '';
 return m[1].toUpperCase()==='A'?'Riserva integrale: di norma vietati navigazione, sosta, pesca e bagni.':'Attività limitate: pesca, ancoraggio e navigazione seguono le regole di quest’area.';
}
// calamita nella scelta «sulla mappa»: se il mirino si ferma sopra il tondo di un porto, va al suo centro
function segCalamita(){
 if(!itPicking)return;
 var t=itPicking.bar.firstChild,c=map.project(map.getCenter()),i,d;
 if(!itPicking.testo)itPicking.testo=t.textContent;
 for(i=0;i<segVisti.length;i++){
  d=map.project([segVisti[i][1],segVisti[i][2]]).distanceTo(c);
  if(d<=8){t.textContent='⚓ '+segVisti[i][3];if(d>1){vibra('corta');map.panTo([segVisti[i][1],segVisti[i][2]]);}return;}
 }
 t.textContent=itPicking.testo;
}
var segGet=wpGet;wpGet=function(id){return id==='seg'?segMeta:segGet(id);};
function segScheda(v){
 var c=map.getCenter(),me=gps.last?{lat:gps.last.lat,lng:gps.last.lng}:c,qui={lat:v[1],lng:v[2]};
 var b=wpH('button',{type:'button',text:'Naviga qui',style:'min-height:40px;margin-top:8px'});
 b.addEventListener('click',function(){map.closePopup();segMeta={id:'seg',seg:true,name:v[3],lat:v[1],lon:v[2]};wpGoAsk('seg');}); // destinazione senza salvare un waypoint
 return wpH('div',{},[wpH('b',{text:v[3]}),wpH('div',{text:v[4]}),wpH('div',{text:wpFmtDist(wpDist(me,qui))+' · '+(Math.round(wpBrg(me,qui))%360)+'° '+(gps.last?'dalla barca':'dal mirino')}),b]);
}
// quanto si vede (0–1): compare in modo graduale in un livello di zoom, sempre da 9,5 in su
function segVela(z,zmin){return Math.max(0,Math.min(1,z-Math.max(9.5,zmin+1)));}
function segDisegna(){
 if(segAperto)return;segG.clearLayers();if(!segDati)return;
 segVisti=[];
 var z=map.getZoom(),bb=map.getBounds().pad(0.1),n=0,presi=[],va=segVela(z,9);
 if(segOn.A&&va>0)segDati.a.forEach(function(a){
  var l=L.polyline(a[2],{color:'#c2185b',weight:1.5,opacity:0.85*va,dashArray:'5 5',bubblingMouseEvents:false});
  if(!bb.intersects(l.getBounds()))return;
  l.bindPopup(wpH('div',{},[wpH('b',{text:a[0]}),wpH('div',{text:a[1]}),wpH('div',{text:segZonaTxt(a[0])}),wpH('div',{text:'Elenco incompleto: controlla le ordinanze della Capitaneria e le regole dell’area.'})]));l.addTo(segG);
  // zona A, B o C (dal nome): la scritta sta sul confine
  var m=/zona\s+([abc])(?![a-zà-ù])/i.exec(a[0]),zl=segVela(z,10);
  if(!m||zl<=0)return;
  var k=m[1].toUpperCase(),riga=a[2].reduce(function(x,y){return y.length>x.length?y:x;}),q=riga[riga.length>>1];
  L.marker(q,{interactive:false,keyboard:false,opacity:zl,icon:L.divIcon({className:'',iconSize:[0,0],html:'<span style="position:absolute;transform:translate(-50%,-50%);white-space:nowrap;font-weight:700;font-size:calc(11px*var(--fs));color:#8e0f45;background:rgba(255,255,255,.85);border-radius:4px;padding:0 4px">'+k+' · '+SEG_ZONE[k]+'</span>'})}).addTo(segG);
 });
 // prima i più importanti: chi finirebbe sopra un altro non si disegna (compare ingrandendo)
 segDati.p.slice().sort(function(a,b){return a[5]-b[5];}).forEach(function(v){
  var op=segVela(z,v[5]);
  if(n>=150||!segOn[v[0]]||op<=0||!bb.contains([v[1],v[2]]))return;
  var s=SEG_ICO[v[0]],p=map.project([v[1],v[2]],z),mx=s?9:v[3].length*3.3+4,my=s?9:8;
  if(presi.some(function(q){return Math.abs(q[0]-p.x)<q[2]+mx&&Math.abs(q[1]-p.y)<q[3]+my;}))return;
  presi.push([p.x,p.y,mx,my]);n++;
  if(v[0]==='P')segVisti.push(v);
  if(!s){L.marker([v[1],v[2]],{interactive:false,keyboard:false,opacity:op,icon:L.divIcon({className:'',iconSize:[0,0],html:'<span style="position:absolute;transform:translate(-50%,-50%);white-space:nowrap;font-weight:600;font-size:calc(11px*var(--fs));color:#10262e;text-shadow:0 0 3px #fff,0 0 3px #fff">'+escHtml(v[3])+'</span>'})}).addTo(segG);return;}
  L.marker([v[1],v[2]],{title:v[3],opacity:op,icon:L.divIcon({className:'',iconSize:[28,28],iconAnchor:[14,14],html:'<span style="display:block;margin:7px;width:14px;height:14px;border-radius:50%;border:1px solid #fff;box-shadow:0 0 1px #000;background:'+s[0]+';color:'+s[1]+';font-weight:700;font-size:calc(9px*var(--fs));line-height:14px;text-align:center">'+s[2]+'</span>'})}).bindPopup(function(){return segScheda(v);}).addTo(segG);
 });
}
function segCarica(){
 if(segStato)return;segStato=1;
 fetch('data/segnali.json').then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){segDati=d;segStato=2;segDisegna();}).catch(function(){segStato=0;});
}
function segCard(c){
 SEG_LIV.forEach(function(l){
  var i=wpH('input',{type:'checkbox',class:'sw'});i.checked=segOn[l[0]];
  i.addEventListener('change',function(){segOn[l[0]]=i.checked;lsSet('isobate_layers',JSON.stringify(segOn));segCarica();segDisegna();});
  c.appendChild(wpH('label',{style:'min-height:40px'},[i,wpH('span',{text:l[1]})]));
 });
 c.appendChild(wpH('div',{style:'color:#456;font-size:calc(12px*var(--fs))',text:segStato===2?'Dati di volontari (OpenStreetMap), incompleti: una zona vuota non significa libera.':'Dati dei porti e segnali non ancora disponibili.'}));
}
// la scheda aperta non va cancellata dal ridisegno
map.on('popupopen',function(){segAperto=true;});map.on('popupclose',function(){segAperto=false;});
map.on('moveend',segDisegna);map.on('moveend',segCalamita);segCarica();

// Disposizione (dicembre 2026): dati in alto e cinque tasti in basso, fuori dalla mappa. Si spostano gli elementi già creati, con i loro eventi.
(function(){
 try{
  var mc=map.getContainer(),main=mc.parentNode,body=document.body;
  if(!main||!body||!body.insertBefore)return;
  var dati=document.createElement('div'),barra=document.createElement('div');dati.id='dati';barra.id='barra';
  body.insertBefore(dati,main);body.insertBefore(barra,main.nextSibling);
  dati.appendChild(gpsInfo);dati.appendChild(gpsNav);
  [mnuB.parentNode,qkBtn.parentNode.parentNode,document.getElementById('wpnew'),gps.rbtn,cmpEl].forEach(function(e){barra.appendChild(e);});
  // un tocco su un altro tasto chiude il menu aperto
  barra.addEventListener('click',function(e){var t=e.target;if(menuOpen&&t&&t.closest&&!t.closest('.mnuw,.qkw'))mnuClose();},true);
  // se cambia l'altezza delle barre la mappa si ridimensiona (mirino sempre al centro della parte visibile)
  if(window.ResizeObserver)new ResizeObserver(function(){
   if(gps.cu&&rotBig){cuBig(true);cuApply();}else map.invalidateSize({animate:false});
  }).observe(mc);
 }catch(e){if(typeof console!=='undefined')console.warn('barre: '+e.message);}
}());
// Linguetta del mirino: coordinate del centro (e distanza e direzione dalla barca) solo quando la mappa è spostata dalla posizione
(function(){
 try{
  var dati=document.getElementById('dati');if(!dati)return;
  var el=document.createElement('div');el.id='mir';dati.appendChild(el);
  var mirUpd=function(){
   try{
    var c=map.getCenter(),g=gps.c,me=g&&{lat:g.latitude,lng:g.longitude};
    var on=!gps.follow&&(!me||map.project([me.lat,me.lng]).distanceTo(map.project(c))>24);
    if(on)el.innerHTML='<div><i>✛</i> '+coordFmt(c.lat,c.lng)+'</div>'+(me?'<div class="mird">'+wpFmtDist(wpDist(me,c))+' · '+(Math.round(wpBrg(me,c))%360)+'° dalla barca</div>':'');
    el.style.display=on?'block':'none';document.body.classList.toggle('mir',on);
   }catch(e){}
  };
  var x0=updXh,u0=gpsUI,r0=gpsRender;
  updXh=function(){x0.apply(this,arguments);mirUpd();};
  gpsUI=function(){u0.apply(this,arguments);mirUpd();};
  gpsRender=function(){var r=r0.apply(this,arguments);mirUpd();return r;};
  mirUpd();
 }catch(e){if(typeof console!=='undefined')console.warn('mirino: '+e.message);}
}());
// Schermata iniziale: per SPLASH_MS (5 s) si vedono il logo e l'avviso di sicurezza, a ogni apertura, senza pulsanti; sotto proseguono i caricamenti (GPS, tasselli, disegno); poi dissolvenza. Nessun indicatore di caricamento.
(function(){
 var sp=document.getElementById('splash');if(!sp)return;
 function out(){sp.className='out';setTimeout(function(){try{sp.parentNode.removeChild(sp);}catch(e){}},700);}
 if(SPLASH_MS>0)setTimeout(out,SPLASH_MS);else try{sp.parentNode.removeChild(sp);}catch(e){}
}());
})(); // fine del blocco aperto in 01-base.js: tutto il codice sta qui dentro, così trkSafeSave vede trkCur
