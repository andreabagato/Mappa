// Terra color sabbia: un disegno SOTTO le immagini (la cartina), quindi si vede solo dove le immagini mancano (senza rete).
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
 if(typeof notteP!=='undefined'&&notteP)x.fillStyle=notteP.terra; // di notte la terra è scura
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
var osmKo=false;
// Rete assente o debole: la cartina si toglie (resta il monocromatico, la scelta salvata non cambia) e torna da sola.
var netGiu=false,netErr=0,netT=0,netProva=0,netEl=null,netElT=0;
var NET_ICO='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M2 8.5a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16.2a5 5 0 0 1 6 0M12 20h.01M3 3l18 18"/></svg>';
function netAvviso(){
 if(!netEl){netEl=document.createElement('div');netEl.id='netavv';map.getContainer().appendChild(netEl);}
 netEl.innerHTML=NET_ICO+'<span>Segnale internet debole</span>';netEl.className='on';
 clearTimeout(netElT);netElT=setTimeout(function(){netEl.className='';},4000);
}
function netMappa(){
 var si=lsGet('isobate_base')==='osm'&&!netGiu&&!(typeof notteP!=='undefined'&&notteP);
 if(si){if(!map.hasLayer(osm))osm.addTo(map);}else if(map.hasLayer(osm))map.removeLayer(osm);
}
function netSet(giu){
 clearTimeout(netT);netErr=0;
 if(giu===netGiu)return;
 netGiu=giu;clearInterval(netProva);
 if(giu){if(lsGet('isobate_base')==='osm')netAvviso();netProva=setInterval(netControlla,20000);}
 netMappa();
}
// mentre la cartina è tolta si prova ogni tanto a leggerne un solo riquadro
function netControlla(){
 if(navigator.onLine===false)return;
 var i=new Image();i.onload=function(){netSet(false);};i.src='https://tile.openstreetmap.org/0/0/0.png?prova='+Date.now();
}
// debole: quattro riquadri di fila non arrivati, oppure nessuno entro 15 secondi
osm.on('tileerror',function(){osmKo=true;if(++netErr>=4)netSet(true);});
osm.on('tileload',function(){netErr=0;clearTimeout(netT);});
osm.on('loading',function(){clearTimeout(netT);netT=setTimeout(function(){netSet(true);},15000);});
osm.on('load',function(){clearTimeout(netT);});
window.addEventListener('offline',function(){netSet(true);});
window.addEventListener('online',function(){setTimeout(netControlla,1000);});
if(navigator.onLine===false)netSet(true);
function retryNet(){
 if(navigator.onLine===false)return;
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
var segOn={},segMeta=null,segDati=null,segStato=0,segG=L.layerGroup().addTo(map),segAperto=false;
try{segOn=JSON.parse(lsGet('isobate_layers')||'{}')||{};}catch(e){}
SEG_LIV.forEach(function(l){if(typeof segOn[l[0]]!=='boolean')segOn[l[0]]=!!l[2];});
var SEG_ICO={P:['#0b4f9e','#fff','⚓'],F:['#ffd21f','#3a2d00','✱'],B:['#f4b400','#222','◆']};
var SEG_ZONE={A:'riserva integrale',B:'riserva generale',C:'riserva parziale',D:'riserva sperimentale'};
var SEG_COL={A:'#d32f2f',B:'#f2b600',C:'#2e9d55',D:'#2b7bb9'},SEG_INCH={A:'#8e1111',B:'#6b4e00',C:'#12522b',D:'#14456b'};
// unisce i tratti di un confine in anelli chiusi (quelli che restano aperti si scartano)
function segAnelli(linee){
 var resto=linee.map(function(l){return l.slice();}),out=[],r,i,l,unito;
 function segUguale(p,q){return Math.abs(p[0]-q[0])<0.00005&&Math.abs(p[1]-q[1])<0.00005;}
 while(resto.length){
  r=resto.shift();unito=true;
  while(unito&&!segUguale(r[0],r[r.length-1])){
   unito=false;
   for(i=0;i<resto.length;i++){
    l=resto[i];
    if(!segUguale(r[r.length-1],l[0])){if(!segUguale(r[r.length-1],l[l.length-1]))continue;l.reverse();}
    r=r.concat(l.slice(1));resto.splice(i,1);unito=true;break;
   }
   if(!unito&&!r.girato){r.reverse();r.girato=true;unito=true;}
  }
  if(r.length>3&&segUguale(r[0],r[r.length-1]))out.push(r);
 }
 return out;
}
// punto per la scritta: dentro l’area e dentro lo schermo, lontano dai bordi e dal mirino; null se l’area non si vede
function segPosto(anelli,z){
 var v=map.getPixelBounds(),c=v.getCenter(),w=v.max.x-v.min.x,h=v.max.y-v.min.y,best=null,voto=-1e9;
 var P=anelli.map(function(r){return r.map(function(q){return map.project(q,z);});});
 function segDentro(x,y){var d=false;P.forEach(function(r){for(var i=0,j=r.length-1;i<r.length;j=i++)if((r[i].y>y)!==(r[j].y>y)&&x<(r[j].x-r[i].x)*(y-r[i].y)/(r[j].y-r[i].y)+r[i].x)d=!d;});return d;}
 function segDist(x,y){var m=1e9;P.forEach(function(r){for(var i=1;i<r.length;i++){var a=r[i-1],b=r[i],dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1))),ex=x-a.x-t*dx,ey=y-a.y-t*dy;m=Math.min(m,ex*ex+ey*ey);}});return Math.sqrt(m);}
 for(var i=1;i<10;i++)for(var j=1;j<14;j++){
  var x=v.min.x+w*i/10,y=v.min.y+h*j/14;
  if(!segDentro(x,y))continue;
  var s=Math.min(segDist(x,y),70)-(Math.abs(x-c.x)<90&&Math.abs(y-c.y)<80?100:0)-Math.abs(x-c.x)/1000-Math.abs(y-c.y)/1000;
  if(s>voto){voto=s;best=map.unproject([x,y],z);}
 }
 return best;
}
// colori pieni su tela in piani semitrasparenti: dove due aree si sovrappongono vince l’ultima, senza mescolarsi; sulla terraferma il colore si cancella
var segPane=null,segTele={};
function segTela(nome,z){
 if(segTele[nome])return segTele[nome];
 var p=map.createPane(nome);p.style.zIndex=z;p.style.pointerEvents='none';
 var r=L.canvas({pane:nome}),disegna=r._draw;
 if(disegna)r._draw=function(){disegna.call(this);segTogliTerra(this);};
 return segTele[nome]=r;
}
// stessa linea di costa usata per il mare (coastTiles)
function segTogliTerra(r){
 var c=r._ctx,b=r._bounds;if(!c||!b)return;
 var zp=256*Math.pow(2,map.getZoom()),o=map.getPixelOrigin(),ox=o.x+b.min.x,oy=o.y+b.min.y,W=b.max.x-b.min.x,H=b.max.y-b.min.y;
 for(var k in coastTiles){
  var ct=coastTiles[k],x0=Math.floor(mercX(ct.w)*zp-ox),x1=Math.ceil(mercX(ct.w+1)*zp-ox),y0=Math.floor(mercY(ct.s+1)*zp-oy),y1=Math.ceil(mercY(ct.s)*zp-oy);
  if(x1<0||x0>W||y1<0||y0>H)continue;
  var sp=landSpans(ct.ways,W,H,ox,oy,zp,1,x0+2);if(!sp.length)continue;
  c.save();c.beginPath();c.rect(b.min.x+x0,b.min.y+y0,x1-x0,y1-y0);c.clip();
  c.globalCompositeOperation='destination-out';c.globalAlpha=1;c.fillStyle='#000';c.beginPath();
  for(var i=0;i<sp.length;i+=3){var u=Math.max(0,sp[i+1]),v=Math.min(W,sp[i+2]);if(v>u)c.rect(b.min.x+u,b.min.y+sp[i],v-u,1);}
  c.fill();c.restore();
 }
}
// la costa arriva dopo il disegno: si ripassa
function segTerra(){for(var k in segTele)segTogliTerra(segTele[k]);}
function segPieno(g,colore,nome,z){L.polygon(g,{renderer:segTela(nome,z),stroke:false,fillColor:colore,fillOpacity:1,interactive:false}).addTo(segG);}
function segZonaPoli(g,k){segPieno(g,SEG_COL[k],'zoneD',395);segPane=map.getPane?map.getPane('zoneD'):segPane;}
// divieti (arancione) e zone non disponibili (fucsia)
var segDivPane=null;
function segDivPoli(g,colore){segPieno(g,colore||'#e65100','divieti',394);segDivPane=map.getPane?map.getPane('divieti'):segDivPane;}
// il punto cade dentro gli anelli (regola pari/dispari)?
function segInAnelli(q,an){
 var la=q.lat===undefined?q[0]:q.lat,lo=q.lng===undefined?q[1]:q.lng,d=false;
 an.forEach(function(r){for(var i=0;i<r.length-1;i++){var a=r[i],b=r[i+1];if((a[0]>la)!==(b[0]>la)&&lo<a[1]+(la-a[0])*(b[1]-a[1])/(b[0]-a[0]))d=!d;}});
 return d;
}
function segConZone(amp){return (segDati.m||[]).some(function(x){return x[0]===amp&&x[4];});}
// scritte delle aree: mai una sopra l’altra. Si prova il posto scelto, poi sotto o sopra; se non c’è spazio si tace (resta la scheda al tocco)
var segOccupati=[];
function segPostoScritta(q,testo,op){
 var fs=1;try{fs=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs'))||1;}catch(e){}
 if(!(op>0)||!map.latLngToContainerPoint)return 0;
 var p=map.latLngToContainerPoint(q),righe=testo.split('\n'),w=Math.max.apply(null,righe.map(function(r){return r.length;}))*5.8*fs,h=righe.length*13*fs;
 // la stessa scritta già presente lì vicino non si ripete
 if(segOccupati.some(function(o){return o[4]===testo&&Math.abs((o[0]+o[2])/2-p.x)<130&&Math.abs((o[1]+o[3])/2-p.y)<130;}))return null;
 var prove=[0,h+3,-h-3,2*h+6,-2*h-6];
 for(var i=0;i<prove.length;i++){
  var b=[p.x-w/2,p.y+prove[i]-h/2,p.x+w/2,p.y+prove[i]+h/2];
  if(!segOccupati.some(function(o){return b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1];})){b.push(testo);segOccupati.push(b);return prove[i];}
 }
 return null;
}
// un’area di OpenStreetMap che ricalca una zona ufficiale è un doppione: restituisce «nome|numero» della zona
function segCopia(a){
 if(a.copia!==undefined)return a.copia;
 if(!segDati.z)return ''; // zone non ancora caricate: si ricontrolla
 a.copia='';
 var r=segAnelli(a[2]);if(!r.length)return '';
 function segBox(g){var t=[90,180,-90,-180];g.forEach(function(an){an.forEach(function(p){t=[Math.min(t[0],p[0]),Math.min(t[1],p[1]),Math.max(t[2],p[0]),Math.max(t[3],p[1])];});});return t;}
 var x=segBox(r),Z=segDati.z||{};
 Object.keys(Z).some(function(nome){return Z[nome].z.some(function(zz,i){
  var g=(typeof zz[1][0][0]==='number'?[zz[1]]:zz[1]).map(function(an){return an.concat([an[0]]);}),y=segBox(g);
  var u=[Math.min(x[0],y[0]),Math.min(x[1],y[1]),Math.max(x[2],y[2]),Math.max(x[3],y[3])];
  var comune=Math.max(0,Math.min(x[2],y[2])-Math.max(x[0],y[0]))*Math.max(0,Math.min(x[3],y[3])-Math.max(x[1],y[1]));
  if(comune<0.6*(u[2]-u[0])*(u[3]-u[1]))return false;
  var due=0,una=0;
  for(var h=0;h<30;h++)for(var k=0;k<30;k++){
   var q=[u[0]+(u[2]-u[0])*(h+0.5)/30,u[1]+(u[3]-u[1])*(k+0.5)/30],s=segInAnelli(q,r),t=segInAnelli(q,g);
   if(s&&t)due++;if(s||t)una++;
  }
  if(una&&due/una>=0.7){a.copia=nome+'|'+i;return true;}
  return false;
 });});
 return a.copia;
}
function segScritta(q,testo,colore,op){
 var dy=segPostoScritta(q,testo,op);if(dy===null){testo='';dy=0;}
 return L.marker(q,{keyboard:false,opacity:op,icon:L.divIcon({className:'',iconSize:[0,0],html:'<span style="position:absolute;transform:translate(-50%,calc(-50% + '+dy+'px));white-space:pre;text-align:center;font-weight:700;font-size:calc(10px*var(--fs));color:'+colore+';text-shadow:0 0 3px #fff,0 0 3px #fff">'+escHtml(testo)+'</span>'})}).addTo(segG);
}
function segZonaTxt(nome){
 var m=/zona\s+([abcd])(?![a-zà-ù])/i.exec(nome);if(!m)return '';
 return m[1].toUpperCase()==='A'?'Riserva integrale: di norma vietati navigazione, sosta, pesca e bagni.':'Attività limitate: pesca, ancoraggio e navigazione seguono le regole di quest’area.';
}
// calamita nella scelta «sulla mappa»: se il mirino si ferma su un porto, va al suo centro e il nome compare nel riquadro
function segCalamita(){
 if(!itPicking||!segDati||!segOn.P)return;
 var t=itPicking.bar.firstChild,z=map.getZoom(),c=map.project(map.getCenter()),vicino=null,min=8;
 if(!itPicking.testo)itPicking.testo=t.textContent;
 segDati.p.forEach(function(v){
  if(v[0]!=='P'||segVela(z,v[5])<=0)return; // solo i porti che a questo ingrandimento si vedrebbero
  var d=map.project([v[1],v[2]]).distanceTo(c);
  if(d<=min){min=d;vicino=v;}
 });
 itPicking.porto=vicino;
 if(!vicino){t.textContent=itPicking.testo;return;}
 t.textContent='⚓ '+vicino[3];
 if(min>1){vibra('corta');map.panTo([vicino[1],vicino[2]]);}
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
 if(segAperto)return;segG.clearLayers();
 // mentre si sceglie un punto dell’itinerario restano solo porti e aree protette: niente boe, fari e nomi
 var scelta=!!itPicking;
 if(!segDati)return;
 var z=map.getZoom(),bb=map.getBounds().pad(0.1),n=0,presi=[],va=segVela(z,9);
 var copie={};segOccupati=[];
 var scritti=[]; // divieti già scritti: sulle aree sovrapposte con lo stesso divieto la scritta è una sola
 if(segOn.A&&va>0)segDati.a.forEach(function(a){
  var l=L.polyline(a[2],{color:a[3]===''?'#e65100':'#c2185b',weight:1.5,opacity:0.85*va,dashArray:'5 5',bubblingMouseEvents:false});
  if(!bb.intersects(l.getBounds()))return;
  // se le zone vengono dal decreto (compresa la C), i contorni di OpenStreetMap non si disegnano
  var dec=a[3]&&(segDati.z||{})[a[3]];
  // «sostituisce»: dal decreto arriva solo quella lettera, il resto resta com’è in OpenStreetMap
  if(dec&&dec.sostituisce){if(new RegExp('zona\\s+'+dec.sostituisce+'(?![a-z])','i').test(a[0]))return;}
  else if(dec&&(dec.completa||(dec.z||[]).some(function(q){return q[0]==='C';})))return;
  // doppione di una zona ufficiale: non si ridisegna; il suo divieto passa nella scritta e nella scheda della zona
  var cop=segCopia(a);
  if(cop){if(!a[3])(copie[cop]=copie[cop]||[]).push(a[1]||a[0]);return;}
  l.bindPopup(wpH('div',{},[wpH('b',{text:a[0]}),wpH('div',{text:a[1]}),wpH('div',{text:segZonaTxt(a[0])}),wpH('div',{text:'Elenco incompleto: controlla le ordinanze della Capitaneria e le regole dell’area.'})]));l.addTo(segG);
  // zona A, B o C (dal nome): colore dentro il confine e scritta in un punto interno visibile
  var m=/zona\s+([abc])(?![a-zà-ù])/i.exec(a[0]);
  if(!m){ // senza zona A, B, C: area marina di cui mancano le zone (fucsia) o zona con divieto (arancione)
   if(a[3]&&segConZone(a[3]))return; // il perimetro di un’area già colorata a zone resta solo linea
   var r=segAnelli(a[2]);if(!r.length)return;
   var dz=a[3]&&(segDati.z||{})[a[3]];
   if(dz&&dz.z.length&&!dz.sostituisce){ // le zone A e B del decreto stanno sopra; il resto del perimetro è zona C
    segZonaPoli(r,'C');var zc=Math.max(0,Math.min(1,z-11.5)),pc=zc>0&&segPosto(r,z);
    if(pc&&!dz.z.some(function(q){return q[0]==='C';}))segScritta(pc,'C · '+SEG_ZONE.C,SEG_INCH.C,zc);
    return;
   }
   segDivPoli(r,a[3]?'#c2185b':'#e65100');
   var zs=Math.max(0,Math.min(1,z-11.5)),ps=zs>0&&segPosto(r,z);
   if(ps&&!a[3]){var box=l.getBounds(),testo=a[1]||a[0];
    if(scritti.some(function(s){return s[0]===testo&&s[1].intersects(box);}))ps=null;else scritti.push([testo,box]);}
   if(ps&&!(dz&&dz.sostituisce))segScritta(ps,a[3]?a[3]+' · '+(dz?dz.nota:'zone non disponibili'):'⛔ '+(a[1]||a[0]),a[3]?'#8e0f45':'#8a3200',zs);
   return;
  }
  var k=m[1].toUpperCase(),an=segAnelli(a[2]);if(!an.length)return; // confine non chiuso: resta solo la linea
  segZonaPoli(an,k);
  var zl=Math.max(0,Math.min(1,z-11.5)),q=zl>0&&segPosto(an,z); // la scritta sfuma prima dei porti (12,5 → 11,5)
  if(q)segScritta(q,k+' · '+SEG_ZONE[k],SEG_INCH[k],zl);
 });
 // zone dai decreti e dai dati delle Regioni (data/zone.json): un anello di punti, oppure più anelli (pezzi e buchi)
 if(segOn.A&&va>0)Object.keys(segDati.z||{}).forEach(function(nome){
  var d=segDati.z[nome];d.z.forEach(function(zz,i){
   var divieti=(copie[nome+'|'+i]||[]).concat(zz[2]||[]).filter(function(x,j,t){return t.indexOf(x)===j;});
   var k=zz[0],g=typeof zz[1][0][0]==='number'?[zz[1]]:zz[1],chiusi=g.map(function(r){return r.concat([r[0]]);});
   if(!bb.intersects(L.latLngBounds([].concat.apply([],g))))return;
   segZonaPoli(g,k);
   L.polyline(chiusi,{renderer:segTela('zoneL',396),color:SEG_INCH[k],weight:1,opacity:va,interactive:false}).addTo(segG); // linea visibile, solo sul mare
   L.polygon(g,{fill:false,color:SEG_INCH[k],weight:1,opacity:0,bubblingMouseEvents:false}).bindPopup(wpH('div',{},[wpH('b',{text:nome+' · zona '+k+(zz[3]?' · '+zz[3]:'')}),wpH('div',{text:d.parco&&k!=='A'?'Parco nazionale: valgono le regole del Parco, controllale prima di navigare, ancorare o pescare.':segZonaTxt('zona '+k)}),wpH('div',{text:divieti.length?'Divieti segnalati: '+divieti.join('; '):''}),wpH('div',{text:'Dal '+d.fonte+'. Confini indicativi, soprattutto vicino a costa: verifica le norme in vigore.'})])).addTo(segG);
   // la scritta «C» non deve finire dentro una zona A o B: quelle fanno da buchi
   var anelli=chiusi.slice(),dentro=[];
   if(k==='C')d.z.forEach(function(o,j){if(j>i&&o[0]!=='C')(typeof o[1][0][0]==='number'?[o[1]]:o[1]).forEach(function(r){dentro.push(r.concat([r[0]]));});});
   if(g.length===1)anelli=anelli.concat(dentro);
   var zl=Math.max(0,Math.min(1,z-11.5)),q=zl>0&&segPosto(anelli,z);
   if(q&&g.length>1&&segInAnelli(q,dentro))q=null;
   if(q)segScritta(q,k+' · '+(zz[3]||SEG_ZONE[k])+(divieti.length?'\n⛔ '+divieti.join('; '):''),SEG_INCH[k],zl);
  });
 });
 if(segPane)segPane.style.opacity=0.28*va;
 if(segDivPane)segDivPane.style.opacity=0.25*va;
 // aree di cui non c’è il confine: un avviso nel punto approssimativo, così compaiono tutte
 if(segOn.A&&va>0)(segDati.m||[]).forEach(function(x){
  if(x[3]||((segDati.z||{})[x[0]]||{z:[]}).z.length||!bb.contains([x[1],x[2]]))return;
  segScritta([x[1],x[2]],'⚠ AMP '+x[0],'#8e0f45',va).bindPopup(wpH('div',{},[wpH('b',{text:'Area marina protetta '+x[0]}),wpH('div',{text:'Confini non disponibili: la posizione è approssimativa. Consulta il decreto o l’ente gestore prima di navigare, ancorare o pescare.'})]));
 });
 // prima i più importanti: chi finirebbe sopra un altro non si disegna (compare ingrandendo)
 segDati.p.slice().sort(function(a,b){return a[5]-b[5];}).forEach(function(v){
  var op=segVela(z,v[5]);
  if(n>=150||(scelta&&v[0]!=='P')||!(segOn[v[0]]||(v[0]==='F'&&notteP))||op<=0||!bb.contains([v[1],v[2]]))return;
  var s=SEG_ICO[v[0]],p=map.project([v[1],v[2]],z),mx=s?9:v[3].length*3.3+4,my=s?9:8;
  if(presi.some(function(q){return Math.abs(q[0]-p.x)<q[2]+mx&&Math.abs(q[1]-p.y)<q[3]+my;}))return;
  presi.push([p.x,p.y,mx,my]);n++;
  // di notte i fanali hanno il loro colore e il lampeggio scritto
  if(notteP&&v[0]==='F'){L.marker([v[1],v[2]],{opacity:op,icon:L.divIcon({className:'ntfaro',iconSize:[12,12],html:'<i style="background:'+(/rossa/.test(v[4])?'#ff3b30':/verde/.test(v[4])?'#30d158':'#ffe27a')+'"></i>'+(z>=12?'<span>'+escHtml(String(v[4]).replace(/^luce /,'').replace('ritmo ',''))+'</span>':'')})}).bindPopup(function(){return segScheda(v);}).addTo(segG);return;}
  if(!s){L.marker([v[1],v[2]],{interactive:false,keyboard:false,opacity:op,icon:L.divIcon({className:'',iconSize:[0,0],html:'<span style="position:absolute;transform:translate(-50%,-50%);white-space:nowrap;font-weight:600;font-size:calc(11px*var(--fs));color:#10262e;text-shadow:0 0 3px #fff,0 0 3px #fff">'+escHtml(v[3])+'</span>'})}).addTo(segG);return;}
  var porto=L.marker([v[1],v[2]],{title:v[3],opacity:op,icon:L.divIcon({className:'',iconSize:[28,28],iconAnchor:[14,14],html:'<span style="display:block;margin:7px;width:14px;height:14px;border-radius:50%;border:1px solid #fff;box-shadow:0 0 1px #000;background:'+s[0]+';color:'+s[1]+';font-weight:700;font-size:calc(9px*var(--fs));line-height:14px;text-align:center">'+s[2]+'</span>'})}).addTo(segG);
  // durante la scelta un tocco sul porto lo porta sotto il mirino; altrimenti apre la scheda
  if(scelta)porto.on('click',function(){map.panTo([v[1],v[2]]);});else porto.bindPopup(function(){return segScheda(v);});
 });
}
// Avviso generico di area con limiti: da 200 m prima, o se ci si è già dentro. Tutte le aree contano come una sola: si ripete
// solo dopo essersene allontanati (oltre 250 m, per non ripeterlo a ogni oscillazione del GPS).
var SEG_AVV_M=200,SEG_AVV_FUORI=250,segAvvSu=false,segAvvEl=null,segAvvT=0,segAvvC=null;
function segAvvAree(){
 if(segAvvC&&segAvvC.d===segDati&&segAvvC.z===segDati.z)return segAvvC.l;
 var l=[],Z=segDati.z||{};
 function agg(anelli,linee){
  var t=[90,180,-90,-180];
  anelli.concat(linee).forEach(function(r){r.forEach(function(p){t=[Math.min(t[0],p[0]),Math.min(t[1],p[1]),Math.max(t[2],p[0]),Math.max(t[3],p[1])];});});
  l.push({a:anelli,l:linee,b:t});
 }
 // stessa scelta del disegno: dove le zone ufficiali sostituiscono il contorno di OpenStreetMap, quello non conta
 (segDati.a||[]).forEach(function(a){
  var dec=a[3]&&Z[a[3]];
  if(dec&&dec.sostituisce){if(new RegExp('zona\\s+'+dec.sostituisce+'(?![a-z])','i').test(a[0]))return;}
  else if(dec&&(dec.completa||(dec.z||[]).some(function(q){return q[0]==='C';})))return;
  var r=segAnelli(a[2]);agg(r,r.length?[]:a[2]);
 });
 Object.keys(Z).forEach(function(n){Z[n].z.forEach(function(zz){
  var g=typeof zz[1][0][0]==='number'?[zz[1]]:zz[1];
  agg(g.map(function(r){return r.concat([r[0]]);}),[]);
 });});
 segAvvC={d:segDati,z:segDati.z,l:l};
 return l;
}
// distanza in metri dall’area più vicina (0 dentro); oltre circa 300 m dà Infinity
function segAvvDist(la,lo){
 var ky=111320,kx=ky*Math.cos(la*Math.PI/180),my=300/ky,mx=300/kx,m=Infinity,L0=segAvvAree();
 for(var i=0;i<L0.length;i++){
  var o=L0[i],b=o.b;
  if(la<b[0]-my||la>b[2]+my||lo<b[1]-mx||lo>b[3]+mx)continue;
  if(o.a.length&&segInAnelli([la,lo],o.a))return 0;
  o.a.concat(o.l).forEach(function(r){for(var j=1;j<r.length;j++){
   var ax=(r[j-1][1]-lo)*kx,ay=(r[j-1][0]-la)*ky,dx=(r[j][1]-lo)*kx-ax,dy=(r[j][0]-la)*ky-ay,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
   m=Math.min(m,Math.hypot(ax+t*dx,ay+t*dy));
  }});
 }
 return m;
}
function segAvvMostra(testo){
 if(!segAvvEl){segAvvEl=document.createElement('div');segAvvEl.id='areaavv';segAvvEl.setAttribute('role','alert');segAvvEl.addEventListener('click',function(e){e.stopPropagation();segAvvEl.className='';});map.getContainer().appendChild(segAvvEl);}
 segAvvEl.textContent=testo;segAvvEl.className='on';
 clearTimeout(segAvvT);segAvvT=setTimeout(function(){segAvvEl.className='';},8000);
}
function segAllerta(c){
 if(!c){segAvvSu=false;if(segAvvEl)segAvvEl.className='';return;}
 if(!segDati||!segDati.z)return;
 var d=segAvvDist(c.latitude,c.longitude);
 if(d<=SEG_AVV_M){
  if(!segAvvSu){segAvvSu=true;segAvvMostra(d===0?'⚠ Sei in un’area con limiti':'⚠ Stai entrando in un’area con limiti');}
 }else if(d>SEG_AVV_FUORI&&!(c.accuracy>50))segAvvSu=false; // una posizione approssimata non riarma l’avviso
}
// Modalità notte: sfondo nero, profondità sotto i 10 m in rosso tenue, fascia personalizzata accesa; dati, tasti e scritte in un colore solo.
var NOTTE_COL={rosso:{nome:'Rosso',ui:[255,59,48],basso:'#4a1808',terra:'#211600',min:'#7a5510',maj:'#d99a1e',testo:'#ffc766',fascia:'rgba(255,176,0,.28)'},
 ambra:{nome:'Ambra',ui:[255,176,0],basso:'#4a1808',terra:'#261a00',min:'#7a5510',maj:'#d99a1e',testo:'#ffc766',fascia:'rgba(255,190,40,.3)'},
 verde:{nome:'Verde',ui:[52,208,88],basso:'#4a1808',terra:'#0d1c0c',min:'#1f6b34',maj:'#3fbf62',testo:'#9af0ae',fascia:'rgba(60,220,100,.26)'}};
var notteP=null,notteCfg={col:'rosso',auto:false,su:false,forz:null,base:null},notteOp=null,notteGiorno=ZONE_FILL;
try{var ntS=JSON.parse(lsGet('isobate_notte')||'{}');for(var ntK in ntS)notteCfg[ntK]=ntS[ntK];}catch(e){}
if(!NOTTE_COL[notteCfg.col])notteCfg.col='rosso';
// è buio? altezza del sole sull’orizzonte nel punto dato (formula approssimata, errore di pochi minuti)
function notteBuio(ms,la,lo){
 var r=Math.PI/180,d=ms/86400000-10957.5,g=(357.529+0.98560028*d)*r,L=(280.459+0.98564736*d)*r+(1.915*Math.sin(g)+0.02*Math.sin(2*g))*r,e=(23.439-3.6e-7*d)*r;
 var ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),dec=Math.asin(Math.sin(e)*Math.sin(L)),H=((18.697374558+24.06570982441908*d)*15+lo)*r-ra;
 return Math.asin(Math.sin(la*r)*Math.sin(dec)+Math.cos(la*r)*Math.cos(dec)*Math.cos(H))<-0.833*r;
}
function notteSole(){var p=gps.last||map.getCenter();return notteBuio(Date.now(),p.lat,p.lng);}
// con l’automatico un tocco a mano vale fino al tramonto o all’alba successivi
function notteVuole(){
 if(!notteCfg.auto)return !!notteCfg.su;
 var s=notteSole();
 if(notteCfg.forz!==null&&notteCfg.base!==s)notteCfg.forz=null;
 return notteCfg.forz!==null?notteCfg.forz:s;
}
function notteSalva(){lsSet('isobate_notte',JSON.stringify(notteCfg));}
function notteImposta(su){
 if(notteCfg.auto){notteCfg.forz=su;notteCfg.base=notteSole();}else notteCfg.su=su;
 notteSalva();notteApplica();
}
function notteTocco(){notteImposta(!notteP);}
// due filtri colore: uno per le parti già scure, uno che rovescia quelle bianche
function notteFiltri(u){
 var el=document.getElementById('ntsvg');
 if(!el){el=document.createElement('div');el.id='ntsvg';document.body.appendChild(el);}
 function f(id,inv){
  var m=u.map(function(v){var k=(v/255)*(inv?-1:1);return [k*0.3,k*0.59,k*0.11,0,inv?v/255:0].join(' ');}).join(' ');
  return '<filter id="'+id+'" x="-20%" y="-50%" width="140%" height="250%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="'+m+' 0 0 0 1 0"/></filter>';
 }
 el.innerHTML='<svg width="0" height="0">'+f('ntS',false)+f('ntC',true)+'</svg>';
}
function notteApplica(forza){
 var su=notteVuole(),P=su?NOTTE_COL[notteCfg.col]:null;
 if(P===notteP&&!forza)return;
 var prima=notteP;notteP=P;
 var b=document.body,op=map.getPane('bands').style;
 b.classList.toggle('notte',!!P);
 if(P){
  notteFiltri(P.ui);b.style.setProperty('--ntc','rgb('+P.ui+')');
  if(!prima)notteOp=op.opacity;op.opacity=1;ZONE_FILL=P.fascia;
 }else if(prima){op.opacity=notteOp;ZONE_FILL=notteGiorno;}
 netMappa();
 hatchPat=null;if(osmG.eachLayer)osmG.eachLayer(function(l){if(l.setStyle)l.setStyle({color:P?P.maj:'#fff'});}); // tratteggio e costa
 if(gps.shaft){var ls=gpsLS();gps.shaft.setStyle({color:ls[2]});gps.shaftH.setStyle({color:ls[4]});}
 if(gps.gline)gps.gline.setStyle({color:P?'#fff':'#e8590c'});
 if(P||prima){bandApply(bandPal,bandShift,false);segDisegna();}
}
function notteEtichetta(d){
 [].forEach.call(d.querySelectorAll?d.querySelectorAll('.mnui span'):[],function(s){if(/^Modalità notte/.test(s.textContent))s.textContent='Modalità notte · '+(notteP?'accesa':'spenta');});
}
// riquadro nella scheda «Mappa»
function notteScheda(card){
 card.appendChild(stGrid([['no','Spenta'],['si','Accesa']],notteP?'si':'no',2,function(){return '';},function(id){notteImposta(id==='si');mapPanel();}));
 card.appendChild(stGrid(Object.keys(NOTTE_COL).map(function(k){return [k,NOTTE_COL[k].nome];}),notteCfg.col,3,function(){return '';},function(id){notteCfg.col=id;notteSalva();notteApplica(true);mapPanel();}));
 var cb=wpH('input',{type:'checkbox',class:'sw'});cb.checked=!!notteCfg.auto;
 cb.addEventListener('change',function(){notteCfg.auto=cb.checked;notteCfg.forz=null;if(!cb.checked)notteCfg.su=!!notteP;notteSalva();notteApplica();mapPanel();});
 card.appendChild(wpH('label',{style:'display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px'},[wpH('span',{text:'Automatica dal tramonto all’alba'}),cb]));
 return card;
}
function notteAvvia(){try{notteApplica();}catch(e){if(typeof console!=='undefined')console.warn(e);}}
setTimeout(notteAvvia,0);setInterval(notteAvvia,60000);
function segCarica(){
 if(segStato)return;segStato=1;
 fetch('data/segnali.json').then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){segDati=d;segStato=2;segDisegna();
  fetch('data/zone.json').then(function(r){return r.json();}).then(function(z){segDati.z=z;segDisegna();}).catch(function(){});}).catch(function(){segStato=0;});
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
