// --- Posizione in background: solo dentro l'APK Capacitor con il plugin BackgroundGeolocation; nel browser/PWA non cambia nulla ---
var GPS_NAT='nativo',gpsNatN=0,gpsNatP=null,gpsNatRec=false,gpsNatQuiet=false;
function gpsNatPlug(){
 try{
  var C=window.Capacitor;
  if(!C)return null;
  var nat=typeof C.isNativePlatform==='function'?C.isNativePlatform():(typeof C.getPlatform==='function'&&C.getPlatform()!=='web');
  if(!nat)return null;
  if(typeof C.isPluginAvailable==='function'&&!C.isPluginAvailable('BackgroundGeolocation'))return null;
  var pl=C.Plugins&&C.Plugins.BackgroundGeolocation;
  if(!pl&&typeof C.registerPlugin==='function')pl=C.registerPlugin('BackgroundGeolocation');
  return (pl&&typeof pl.start==='function'&&typeof pl.stop==='function')?pl:null;
 }catch(e){return null;}
}
function gpsNatNum(v){return (typeof v==='number'&&isFinite(v))?v:null;}
function gpsNatConv(l){
 if(!l||typeof l.latitude!=='number'||typeof l.longitude!=='number'||!isFinite(l.latitude)||!isFinite(l.longitude)||Math.abs(l.latitude)>90||Math.abs(l.longitude)>180)return null;
 return {coords:{latitude:l.latitude,longitude:l.longitude,accuracy:gpsNatNum(l.accuracy),speed:gpsNatNum(l.speed),heading:gpsNatNum(l.bearing),altitude:gpsNatNum(l.altitude)},timestamp:gpsNatNum(l.time)||Date.now()};
}
// Posizione da rete (Wi-Fi, celle) quando il GPS tace: si riconosce dall’errore oltre 50 m; lo dice una scritta piccola che scompare.
var gpsApx={on:false,el:null,t:0};
function gpsAvvisoApx(c){
 var apx=!!c&&c.accuracy>50;
 if(apx===gpsApx.on)return;
 gpsApx.on=apx;clearTimeout(gpsApx.t);
 if(!gpsApx.el){gpsApx.el=document.createElement('div');gpsApx.el.id='gpsapx';map.getContainer().appendChild(gpsApx.el);}
 gpsApx.el.textContent=apx?'Posizione approssimata ±'+Math.round(c.accuracy)+' m':'';
 gpsApx.el.className=apx?'on':'';
 if(apx)gpsApx.t=setTimeout(function(){gpsApx.el.className='';},5000);
}
function gpsNatErr(e){
 if(e&&e.code==='NOT_AUTHORIZED'){
  gpsErr({code:1});
  gpsMsg('Permesso di posizione negato.<small>Attivalo nelle impostazioni del telefono (App → SEAQUEST → Autorizzazioni), poi tocca la freccia per riprovare.</small>');
  return;
 }
 gpsErr({code:2});
}
function gpsNatStop(){
 var pl=gpsNatP;gpsNatP=null;
 try{if(pl){var r=pl.stop();if(r&&typeof r.then==='function')r.then(null,function(){});}}catch(e){}
}
// Il plugin non permette di cambiare il testo della notifica mentre gira (un secondo start risponde «già avviato»):
// si ferma il servizio e lo si riavvia col testo giusto, pochi decimi di secondo senza letture. Se un riavvio è già in corso, il testo giusto si legge al momento di ripartire.
function gpsNatNotifica(){
 if(gpsNatQuiet||gps.watch!==GPS_NAT||!gpsNatP)return;
 var pl=gpsNatP,id=++gpsNatN;gpsNatP=null;
 function riparti(){if(id!==gpsNatN||gps.watch!==GPS_NAT)return;gpsNatStart(pl);}
 try{var r=pl.stop();if(r&&typeof r.then==='function')r.then(riparti,riparti);else riparti();}catch(e){riparti();}
}
function gpsWebWatch(){return navigator.geolocation.watchPosition(gpsOk,gpsErr,{enableHighAccuracy:true,maximumAge:2000,timeout:20000});}
function gpsNatFall(id){
 if(id!==gpsNatN||gps.watch!==GPS_NAT)return;
 gpsNatN++;gpsNatP=null;
 if(navigator.geolocation){gps.watch=gpsWebWatch();gpsUI();return;}
 gpsStop();gpsMsg('Posizione non disponibile su questo dispositivo.');
}
function gpsNatStart(pl){
 var id=++gpsNatN;
 gps.watch=GPS_NAT;gpsNatP=pl;
 try{
  var pr=pl.start({backgroundTitle:'SEAQUEST',backgroundMessage:gpsNatRec?'Registrazione della posizione in corso':'In funzione',requestPermissions:true,stale:false,distanceFilter:0,networkFallback:true},function(loc,err){
   if(id!==gpsNatN||gps.watch!==GPS_NAT)return;
   if(err){gpsNatErr(err);return;}
   var c=gpsNatConv(loc);
   if(c)gpsOk(c);
  });
  if(pr&&typeof pr.then==='function')pr.then(null,function(){gpsNatFall(id);});
 }catch(e){gpsNatFall(id);}
}
function gpsStart(){
 var np=gpsNatPlug();
 gps.first=true;gps.follow=true;gpsFReset();gpsMsg('Cerco la posizione…');
 if(np)gpsNatStart(np);else gps.watch=gpsWebWatch();
 gpsLock();gpsUI();
}
function gpsStop(){
 gpsNatQuiet=true;trkStop();gpsNatQuiet=false;
 if(gps.watch!==null){if(gps.watch===GPS_NAT)gpsNatStop();else navigator.geolocation.clearWatch(gps.watch);gps.watch=null;}
 ['dot','acc','arrow','shaft','shaftH','gline'].forEach(function(k){if(gps[k]){map.removeLayer(gps[k]);gps[k]=null;}});
 gps.h=null;gps.lastH=null;bowClear();
 gps.c=null;gps.t=null;gps.last=null;gps.follow=false;gpsFReset();gpsAvvisoApx(null);if(typeof segAllerta==='function')segAllerta(null);
 if(gps.lock){gps.lock.release().catch(function(){});gps.lock=null;}
 gpsMsg('');gpsUI();
}
// Segnale GPS: se per più di 10 s non arrivano posizioni nuove vibra una sola volta (due impulsi medi); quando tornano, 1 corta.
// Si guarda solo l’arrivo delle letture, non l’orologio; a schermo spento o app in secondo piano non si controlla.
var GPS_SEG_MS=10000,gpsSg={c:null,rx:0,tick:0,lost:false};
function gpsSegnale(){
 var n=Date.now();
 if(gps.watch===null||!gps.c){gpsSg.c=null;gpsSg.lost=false;gpsSg.tick=n;return;}
 // le posizioni approssimate non contano come segnale GPS: non devono nascondere che il GPS è perso, né far scattare l’avviso se non c’è mai stato
 var apx=gps.c.accuracy>50;
 if(apx&&gpsSg.c===null){gpsSg.tick=n;return;}
 if(!apx&&gpsSg.c!==gps.c){gpsSg.c=gps.c;gpsSg.rx=n;}
 if(n-gpsSg.tick>3000&&!gpsSg.lost)gpsSg.rx=n;
 gpsSg.tick=n;
 if(document.visibilityState==='hidden')return;
 if(!gpsSg.lost&&n-gpsSg.rx>GPS_SEG_MS){gpsSg.lost=true;vibra('avviso');}
 else if(gpsSg.lost&&n-gpsSg.rx<=GPS_SEG_MS){gpsSg.lost=false;vibra('corta');}
}
function gpsRecenter(){
 if(!navigator.geolocation){gpsMsg('Posizione non disponibile su questo browser.');return;}
 if(gps.watch===null){gpsStart();return;}
 gps.follow=true;
 if(gps.last)map.setView(gps.last,Math.max(map.getZoom(),14));else gpsMsg('Cerco la posizione…');
 gpsUI();
}
map.on('zoomstart',function(){gps.zooming=true;clearTimeout(gps.zt);gps.zt=setTimeout(function(){gps.zooming=false;},4000);});
map.on('zoomend',function(){clearTimeout(gps.zt);setTimeout(gpsAfterZoom,0);});
map.on('moveend',function(){setTimeout(gpsShaftRefresh,0);});
// Aggancio alla barca
var GPS_SGANCIO=10; // pixel: sotto è un tocco tremolante, non un trascinamento
// agganciati: pizzico e doppio tocco zoomano attorno al centro, cioè alla barca (l’opzione è letta da Leaflet a ogni gesto)
try{map.getContainer().addEventListener('touchstart',function(){map.options.touchZoom=map.options.doubleClickZoom=(gps.watch!==null&&gps.follow)?'center':true;},true);}catch(e){}
// si sgancia al rilascio di un trascinamento con un dito; il pizzico resta agganciato, anche se il primo dito si muove un poco prima del secondo
var gpsPizzico=false;
try{map.getContainer().addEventListener('touchstart',function(e){gpsPizzico=!!(e.touches&&e.touches.length>1);},true);}catch(e){}
map.on('dragend',function(){if(!gpsPizzico&&gps.watch!==null&&gps.follow&&(!gps.last||map.project(map.getCenter()).distanceTo(map.project(gps.last))>GPS_SGANCIO)){gps.follow=false;gpsUI();}});

var BS=' stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"';
var BOATS=[
 ['arrow','Freccia','<path d="M20 3L32 34L20 27L8 34Z" fill="#1a73e8"'+BS+'/>',38],
 ['canoe','Canoa','<path d="M20 2C27.5 11 28 29 20 38C12 29 12.5 11 20 2Z" fill="#ff8a00"'+BS+'/><ellipse cx="20" cy="21" rx="3.8" ry="8" fill="#7a3d00"/><path d="M15.5 14.5H24.5M15.5 27.5H24.5" stroke="#ffd2a0" stroke-width="1.6" stroke-linecap="round"/>',44],
 ['kayak','Kayak','<path d="M20 1.5C24.5 10 24.5 30 20 38.5C15.5 30 15.5 10 20 1.5Z" fill="#ffd500"'+BS+'/><ellipse cx="20" cy="21" rx="2.9" ry="5.2" fill="#12263a"/><path d="M6 12L34 29" stroke="#ffffff" stroke-width="4.6" stroke-linecap="round"/><path d="M6 12L34 29" stroke="#12263a" stroke-width="2" stroke-linecap="round"/><ellipse cx="6.8" cy="12.4" rx="3.6" ry="1.8" transform="rotate(31 6.8 12.4)" fill="#12263a" stroke="#ffffff" stroke-width="1.2"/><ellipse cx="33.2" cy="28.6" rx="3.6" ry="1.8" transform="rotate(31 33.2 28.6)" fill="#12263a" stroke="#ffffff" stroke-width="1.2"/>',44],
 ['inflatable','Gommone','<path d="M20 3C27.5 5.5 31 13 31 21V29C31 32.5 28.5 35 25 35H15C11.5 35 9 32.5 9 29V21C9 13 12.5 5.5 20 3Z" fill="#ff3b30"'+BS+'/><path d="M20 11C24 13 25.5 17 25.5 22V30H14.5V22C14.5 17 16 13 20 11Z" fill="#ffe0dc"/><rect x="17" y="35" width="6" height="4.2" rx="1.2" fill="#12263a" stroke="#ffffff" stroke-width="1.4"/>',44],
 ['rowboat','Barca a remi','<path d="M20 2.5C26.5 9 27 27 24.5 37H15.5C13 27 13.5 9 20 2.5Z" fill="#00c2ff"'+BS+'/><path d="M20 9C23.2 13 23.5 25 22.5 33H17.5C16.5 25 16.8 13 20 9Z" fill="#d4f3ff"/><path d="M17 19H23M17 27H23" stroke="#0a6f8f" stroke-width="1.6" stroke-linecap="round"/><path d="M5 12.5L17 21M35 12.5L23 21" stroke="#ffffff" stroke-width="4.6" stroke-linecap="round"/><path d="M5 12.5L17 21M35 12.5L23 21" stroke="#12263a" stroke-width="2" stroke-linecap="round"/><ellipse cx="5" cy="12.3" rx="1.7" ry="3.3" transform="rotate(-35 5 12.3)" fill="#12263a" stroke="#ffffff" stroke-width="1.2"/><ellipse cx="35" cy="12.3" rx="1.7" ry="3.3" transform="rotate(35 35 12.3)" fill="#12263a" stroke="#ffffff" stroke-width="1.2"/>',44],
 ['gozzo','Gozzo','<path d="M20 2C28 8 31 17 31 25V31C31 34 29 36 26 36H14C11 36 9 34 9 31V25C9 17 12 8 20 2Z" fill="#1f5cff"'+BS+'/><path d="M20 8.5C25 13 27 19 27 25V31.5H13V25C13 19 15 13 20 8.5Z" fill="#ffffff"/><rect x="16.5" y="18" width="7" height="7" rx="1.6" fill="#1f5cff"/><path d="M14 30H26" stroke="#1f5cff" stroke-width="1.8" stroke-linecap="round"/>',44],
 ['motorboat','Barca a motore','<path d="M20 1.5C26 8 28 17 28 26V32C28 34.5 26 36 23.5 36H16.5C14 36 12 34.5 12 32V26C12 17 14 8 20 1.5Z" fill="#ff2d95"'+BS+'/><path d="M20 8C23.5 13 24.5 19 24.5 26V31.5H15.5V26C15.5 19 16.5 13 20 8Z" fill="#ffffff"/><path d="M16.5 17.5H23.5" stroke="#ff2d95" stroke-width="2.4" stroke-linecap="round"/><rect x="17.5" y="36" width="5" height="3.8" rx="1" fill="#12263a" stroke="#ffffff" stroke-width="1.4"/>',44],
 ['sailboat','Barca a vela','<path d="M20 2.5C26 8 27.5 18 26 30C25.5 34 23 37.5 20 38.5C17 37.5 14.5 34 14 30C12.5 18 14 8 20 2.5Z" fill="#12c43b"'+BS+'/><path d="M20 13C27 18.5 27.5 28 21.5 35.5L20 35.5Z" fill="#ffffff" stroke="#0b3d17" stroke-width="1"/><path d="M20 5.5L25 14L20 15Z" fill="#ffffff" stroke="#0b3d17" stroke-width="1"/><circle cx="20" cy="14" r="1.6" fill="#0b3d17"/>',44],
 ['jetski','Moto d’acqua','<path d="M20 5C25 8.5 27 14 27 20V29C27 31.5 25 33.5 22.5 33.5H17.5C15 33.5 13 31.5 13 29V20C13 14 15 8.5 20 5Z" fill="#8a2be2"'+BS+'/><path d="M20 6.5C23 9 24 12 24 14.5H16C16 12 17 9 20 6.5Z" fill="#d2a8ff"/><rect x="16" y="20" width="8" height="11" rx="3" fill="#ffffff"/><path d="M11 15H29" stroke="#12263a" stroke-width="2.6" stroke-linecap="round"/>',40],
 ['trawler','Peschereccio','<path d="M20 1.5C27 7 30 16 30 25V33C30 36 28 38 25 38H15C12 38 10 36 10 33V25C10 16 13 7 20 1.5Z" fill="#00d09c"'+BS+'/><rect x="14.5" y="10" width="11" height="9" rx="2" fill="#ffffff"/><rect x="16" y="12" width="8" height="2.6" fill="#00d09c"/><path d="M13 25H27M13 31H27" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/><path d="M20 22L5 15M20 22L35 15" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round"/><path d="M20 22L5 15M20 22L35 15" stroke="#12263a" stroke-width="1.8" stroke-linecap="round"/>',44],
 ['yacht','Yacht','<path d="M20 1.5C27 8 29.5 17 29.5 26V33C29.5 36 27.5 38 24.5 38H15.5C12.5 38 10.5 36 10.5 33V26C10.5 17 13 8 20 1.5Z" fill="#ffffff" stroke="#12263a" stroke-width="1.8" stroke-linejoin="round"/><path d="M20 9C24.5 14 26 20 26 26V33.5H14V26C14 20 15.5 14 20 9Z" fill="#b9ecff"/><rect x="15.5" y="17" width="9" height="10" rx="2.5" fill="#ffffff" stroke="#12263a" stroke-width="1.2"/><rect x="17" y="19" width="6" height="2.6" fill="#1f5cff"/><path d="M10.7 30H29.3" stroke="#ff2a2a" stroke-width="2.2"/>',44]
];
var BOAT_MAP={};BOATS.forEach(function(b){BOAT_MAP[b[0]]=b;});
function boatSvg(b,sz){return '<svg width="'+(sz||b[3])+'" height="'+(sz||b[3])+'" viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">'+b[2]+'</svg>';}

var LN_COLORS=[['blue','Blu','#2b7fff','#ffffff'],['red','Rosso','#ff2a2a','#ffffff'],['yellow','Giallo','#ffe600','#0b2a3a'],['white','Bianco','#ffffff','#0b2a3a'],['orange','Arancione','#ff8a00','#ffffff'],['lime','Verde lime','#7dff00','#0b2a3a'],['magenta','Magenta','#ff2fb3','#ffffff'],['cyan','Ciano','#00e5ff','#0b2a3a']];
function lnBuild(dashed){
 var out=[];
 LN_COLORS.forEach(function(c){[['s','fine',2.4,'9 7'],['t','grossa',4.6,'13 9']].forEach(function(v){out.push([c[0]+'-'+v[0],c[1]+' '+v[1],c[2],v[2],c[3],+(v[2]+3.2).toFixed(1),dashed?v[3]:null]);});});
 return out;
}
var LINES=lnBuild(false),BOWLINES=lnBuild(true),LINE_MAP={},BOWLINE_MAP={};
LINES.forEach(function(l){LINE_MAP[l[0]]=l;});BOWLINES.forEach(function(l){BOWLINE_MAP[l[0]]=l;});
var LN_OLD={blue:'blue-s',blue2:'blue-t',red:'red-s',yellow:'yellow-s',white:'white-s',orange:'orange-t',lime:'lime-s',magenta:'magenta-t',cyand:'cyan-t',redd:'red-t'};
var LN_THR=['never','std','5','10','15'],BOW_THR=['never','2','5','10','20'];
gps.boat='arrow';gps.lineId='blue-s';gps.bowId='white-s';gps.lineOn=true;gps.lineThr='std';gps.bowThr='never';gps.lastH=null;gps.zooming=false;gps.pend=false;
var sb=lsGet('isobate_boat');if(sb&&BOAT_MAP[sb])gps.boat=sb;
var sl=lsGet('isobate_line');if(sl&&LN_OLD[sl])sl=LN_OLD[sl];if(sl&&LINE_MAP[sl])gps.lineId=sl;
var sw=lsGet('isobate_bowstyle');if(sw&&BOWLINE_MAP[sw])gps.bowId=sw;
gps.lineOn=lsGet('isobate_lineon')!=='0';
var st=lsGet('isobate_linethr');if(st&&LN_THR.indexOf(st)>=0)gps.lineThr=st;
var bt=lsGet('isobate_bowthr');if(bt&&BOW_THR.indexOf(bt)>=0)gps.bowThr=bt;
function gpsLS(){var l=LINE_MAP[gps.lineId]||LINES[0];return (typeof notteP!=='undefined'&&notteP)?[l[0],l[1],'#ffd060',l[3],'#000',l[5]]:l;}
function bowLS(){return BOWLINE_MAP[gps.bowId]||BOWLINES[0];}
function gpsLineH(v,h){
 if(!gps.lineOn)return null;
 var t=gps.lineThr;
 if(t==='never')return h!==null?h:((gps.lastH===null||gps.lastH===undefined)?null:gps.lastH);
 if(h===null)return null;
 if(t==='std')return h;
 return (v!==null&&v>=(+t)/unitSpeed()[2])?h:null;
}
function gpsRedo(){if(gps.dot&&gps.c&&gps.last){gpsMove(gps.last,gpsVec(gps.c).v,gpsF.h);}bowDraw();}
function gpsBoatRefresh(){if(gps.arrow){map.removeLayer(gps.arrow);gps.arrow=null;}gpsRedo();}
function gpsLineRefresh(){if(!gps.shaft)return;var l=gpsLS();gps.shaft.setStyle({color:l[2],weight:l[3],dashArray:l[6]||null});gps.shaftH.setStyle({color:l[4],weight:l[5]});}
function stGrid(items,cur,cols,cell,onPick){
 var g=wpH('div',{class:'wpig st'+cols}),btns={};
 items.forEach(function(it){
  var b=wpH('button',{class:'wpib'+(it[0]===cur?' sel':''),type:'button','aria-label':it[1]});
  b.innerHTML=cell(it)+'<span>'+it[1]+'</span>';
  b.addEventListener('click',function(){for(var k in btns)btns[k].className='wpib';b.className='wpib sel';vibra('media');onPick(it[0]);});
  btns[it[0]]=b;g.appendChild(b);
 });
 return g;
}
function brPanel(){
 var bd=wpFrame('Personalizza barca e rotta');
 navBtn(bd,'Stile della barca',boatPanel);
 navBtn(bd,'Linea di rotta',linePanel);
 navBtn(bd,'Linea della prua',bowPanel);
}
function boatPanel(){
 var bd=wpFrame('Stile della barca');subBack(bd,brPanel);
 bd.appendChild(wpH('p',{style:'margin:0 0 8px;color:#456;font-size:calc(13px*var(--fs))',text:'Scegli come appare il tuo cursore sulla mappa. Si orienta secondo la rotta.'}));
 bd.appendChild(stGrid(BOATS,gps.boat,3,function(b){return boatSvg(b,48);},function(id){gps.boat=id;lsSet('isobate_boat',id);gpsBoatRefresh();wpCloseP();}));
}
function lnPrev(l){
 var d=l[6]?' stroke-dasharray="'+l[6]+'"':'';
 return '<svg width="100%" height="34" viewBox="0 0 120 34" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="34" fill="#0a2250"/><rect x="60" width="60" height="34" fill="#d9d2b8"/><line x1="6" y1="17" x2="114" y2="17" stroke="'+l[4]+'" stroke-width="'+l[5]+'" stroke-opacity=".6"'+d+'/><line x1="6" y1="17" x2="114" y2="17" stroke="'+l[2]+'" stroke-width="'+l[3]+'"'+d+'/></svg>';
}
var advOpen={line:false,bow:false}; // «Impostazioni avanzate» aperte o chiuse: il pannello si ricostruisce a ogni tocco e deve ricordarlo
function lnPanelBase(bd,c){
 bd.appendChild(wpH('button',{text:c.name+': '+(c.on?'ON':'OFF'),style:'width:100%;margin:0 0 12px;font-size:calc(16px*var(--fs));background:'+(c.on?'#16a34a':'#6b7c85'),on:{click:function(){vibra('media');c.toggle();}}}));
 if(c.status)bd.appendChild(c.status);
 bd.appendChild(wpH('div',{style:'margin:14px 0 4px;font-weight:700;font-size:calc(14px*var(--fs))',text:'Colore e spessore'}));
 bd.appendChild(stGrid(c.styles,c.styleCur,2,lnPrev,c.stylePick));
 var dt=wpH('details',{style:'margin-top:16px;border-top:1px solid #cdd8de'}),thrLab=c.thr.filter(function(t){return t[0]===c.thrCur;})[0];
 dt.appendChild(wpH('summary',{style:'padding:12px 0;font-weight:700;cursor:pointer;font-size:calc(14px*var(--fs))',text:'Impostazioni avanzate · '+c.advSum.replace('{thr}',thrLab?thrLab[1]:'')}));
 dt.appendChild(wpH('div',{style:'margin:6px 0 2px;font-weight:700;font-size:calc(14px*var(--fs))',text:c.thrTitle}));
 dt.appendChild(wpH('p',{style:'margin:0 0 6px;color:#456;font-size:calc(12px*var(--fs))',text:c.thrNote}));
 dt.appendChild(stGrid(c.thr,c.thrCur,3,function(){return '';},c.thrPick));
 if(c.extra)c.extra(dt);
 dt.open=!!advOpen[c.key];
 dt.addEventListener('toggle',function(){advOpen[c.key]=dt.open;});
 bd.appendChild(dt);
}
function linePanel(){
 var bd=wpFrame('Linea di rotta'),u=unitSpeed()[3];subBack(bd,brPanel);
 lnPanelBase(bd,{
  key:'line',name:'Linea di rotta',on:gps.lineOn,advSum:'soglia: {thr}',
  toggle:function(){gps.lineOn=!gps.lineOn;lsSet('isobate_lineon',gps.lineOn?'1':'0');gpsRedo();linePanel();},
  thrTitle:'Togli la linea quando la velocità scende sotto',
  thrNote:'«Mai»: la linea resta sempre, anche da fermo. I valori 5, 10 e 15 sono nell’unità di velocità scelta ('+u+'). La freccia resta comunque visibile.',
  thr:[['never','Mai'],['std','Standard 0,3 kn'],['5','5 '+u],['10','10 '+u],['15','15 '+u]],thrCur:gps.lineThr,
  thrPick:function(id){gps.lineThr=id;lsSet('isobate_linethr',id);gpsRedo();},
  styles:LINES,styleCur:gps.lineId,
  stylePick:function(id){gps.lineId=id;lsSet('isobate_line',id);gpsLineRefresh();wpCloseP();}
 });
}
function bowPanel(){
 var bd=wpFrame('Linea della prua'),u=unitSpeed()[3],h=bowHeading();subBack(bd,brPanel);
 var stEl=wpH('small',{style:'display:block;margin:0 0 4px;color:#456',text:!gps.bowOn?'Linea spenta.':(h===null?'Bussola: ancora nessun dato…':'Bussola attiva · prua '+Math.round(h)+'° · correzione '+Math.round(gps.bowOff)+'°'+(bowAutoOff()?' · linea spenta in automatico: sei sopra la soglia':''))});
 lnPanelBase(bd,{
  key:'bow',name:'Linea della prua',on:gps.bowOn,advSum:'soglia: {thr} · correzione '+Math.round(gps.bowOff)+'°',
  toggle:function(){bowSet(!gps.bowOn);bowPanel();},
  thrTitle:'Spegni la linea quando la velocità sale sopra',
  thrNote:'«Mai»: la linea resta sempre accesa. Ad alta velocità prua e rotta coincidono, quindi la linea si spegne da sola e ricompare appena rallenti. I valori sono nell’unità di velocità scelta ('+u+').',
  thr:[['never','Mai'],['2','2 '+u],['5','5 '+u],['10','10 '+u],['20','20 '+u]],thrCur:gps.bowThr,
  thrPick:function(id){gps.bowThr=id;lsSet('isobate_bowthr',id);bowDraw();},
  styles:BOWLINES,styleCur:gps.bowId,
  stylePick:function(id){gps.bowId=id;lsSet('isobate_bowstyle',id);bowLineRefresh();wpCloseP();},
  status:stEl,
  extra:function(dt){
   dt.appendChild(wpH('div',{style:'margin:14px 0 4px;font-weight:700;font-size:calc(14px*var(--fs))',text:'Bussola e calibrazione'}));
   dt.appendChild(wpH('div',null,[wpH('button',{text:'Calibra la prua adesso',on:{click:bowCalibrate}}),wpH('button',{text:'Azzera calibrazione',style:'margin-left:6px;background:#6b7c85',on:{click:function(){bowReset();bowPanel();}}})]));
   dt.appendChild(wpH('small',{style:'display:block;margin-top:12px;color:#456;line-height:1.4',text:'La linea mostra la direzione in cui punta davvero la barca, letta dalla bussola del telefono: a bassa velocità, con vento o corrente forti è diversa dalla rotta. Fissa il telefono in verticale con il retro verso la prua, oppure piatto con il bordo alto verso la prua, lontano da motori e metalli. La bussola indica il nord magnetico: per correggere l’errore e la posizione del telefono, naviga dritto a più di 3 kn e tocca «Calibra».'}));
  },
 });
}

var GPS_MINV=0.1543;
var UNITS_SPEED=[['kn','kn',1.943844,'kn'],['kmh','km/h',3.6,'km/h'],['mph','mph',2.236936,'mph']];
var UNITS_DIST=[['nm','NM'],['km','km'],['mi','mi']];
var UNITS_DEPTH=[['m','m'],['ft','ft'],['fm','fm']];
var UNITS_TEMP=[['c','°C'],['f','°F']];
var UNITS_COORD=[['dd','DD'],['ddm','DDM'],['dms','DMS']];
var UNITS_FUEL=[['l','L/h'],['gal','gal/h']];
var UNIT_SETS={speed:UNITS_SPEED,dist:UNITS_DIST,depth:UNITS_DEPTH,temp:UNITS_TEMP,wind:UNITS_SPEED,coord:UNITS_COORD,fuel:UNITS_FUEL};
var units={speed:'kn',dist:'nm',depth:'m',temp:'c',wind:'kn',coord:'dd',fuel:'l'};
try{
 var uj=JSON.parse(lsGet('isobate_units')||'null');
 if(uj)for(var uk in UNIT_SETS)if(UNIT_SETS[uk].some(function(u){return u[0]===uj[uk];}))units[uk]=uj[uk];
}catch(e){}
function unitsSave(){lsSet('isobate_units',JSON.stringify(units));}
