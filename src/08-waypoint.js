// --- Fase lunare: calcolo offline (mese sinodico medio da una luna nuova di riferimento), 8 fasi ---
// riferimento: luna nuova del 6/1/2000 18:14 UTC
// 0 nuova · 1 crescente · 2 primo quarto · 3 gibbosa crescente · 4 piena · 5 gibbosa calante · 6 ultimo quarto · 7 calante
var MOON_REF=947182440000,MOON_SYN=29.530588853*86400000;
var MOON_NAMES=['Luna nuova','Luna crescente','Primo quarto','Gibbosa crescente','Luna piena','Gibbosa calante','Ultimo quarto','Luna calante'];
var MOON_EMO=['\uD83C\uDF11','\uD83C\uDF12','\uD83C\uDF13','\uD83C\uDF14','\uD83C\uDF15','\uD83C\uDF16','\uD83C\uDF17','\uD83C\uDF18'];
function moonPhase(t){var a=((t-MOON_REF)%MOON_SYN+MOON_SYN)%MOON_SYN;return Math.floor(a/MOON_SYN*8+0.5)%8;}
function wpMoon(w){var m=w.moon;return (typeof m==='number'&&m>=0&&m<8&&m%1===0)?m:moonPhase(w.t||Date.now());}
function wpMoonIcon(w,sz){var i=wpMoon(w),e=wpH('span',{style:'flex:none;display:inline-block;line-height:1;font-size:'+sz+'px',role:'img','aria-label':MOON_NAMES[i]});e.textContent=MOON_EMO[i];return e;}
function wpNew(lat,lon,src,name,note,t){
 var x=wpDepthAt(lat,lon),tt=t||Date.now();
 return {id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:name||wpNextName(),note:note||'',lat:lat,lon:lon,d:x?+x.d.toFixed(1):null,est:x?x.est:false,t:tt,src:src||'map',icon:wpDefaultIcon(),moon:moonPhase(tt),tide:wpTide(lat,lon,tt)};
}

var wpT=document.createElement('div');wpT.id='wpt';map.getContainer().appendChild(wpT);L.DomEvent.disableClickPropagation(wpT);var wpTT=0;
function wpToast(html,w,ms){
 wpT.innerHTML=html;
 if(w){
  wpT.appendChild(wpH('button',{text:'Modifica',on:{click:function(){wpT.style.display='none';wpEdit(w.id);}}}));
  wpT.appendChild(wpH('button',{text:'Annulla',on:{click:function(){wpT.style.display='none';wpDelete(w.id);}}}));
 }
 wpT.style.display='block';clearTimeout(wpTT);wpTT=setTimeout(function(){wpT.style.display='none';},ms||(w?7000:5000));
}

map.createPane('wp').style.zIndex=655;
var WP_ICONS=[
 ['flag','Bandiera','c','#ff6a00','#ffffff','<path d="M6 21V3" stroke="{G}" stroke-width="2.4" stroke-linecap="round"/><path d="M7 4H20L16 9L20 14H7Z" fill="{G}"/>'],
 ['star','Punto top','c','#ffd500','#12263a','<path d="M12 2.5L14.9 8.8L21.7 9.5L16.6 14.1L18.1 20.8L12 17.3L5.9 20.8L7.4 14.1L2.3 9.5L9.1 8.8Z" fill="{G}"/>'],
 ['fish','Pesca','c','#12c43b','#ffffff','<path d="M2.5 12C5.5 6 13.5 6 17.5 12C13.5 18 5.5 18 2.5 12Z" fill="{G}"/><path d="M17 12L22 7.5V16.5Z" fill="{G}"/><circle cx="7.5" cy="11" r="1.3" fill="{B}"/>'],
 ['pot','Nassa / rete','c','#a6e000','#12263a','<rect x="3.5" y="6.5" width="17" height="11" rx="3" fill="none" stroke="{G}" stroke-width="2.2"/><path d="M9 6.5V17.5M15 6.5V17.5M3.5 12H20.5" stroke="{G}" stroke-width="1.8"/>'],
 ['dive','Immersione','c','#00b7ff','#ffffff','<rect x="3.5" y="5" width="17" height="14" fill="#e11d48" stroke="#ffffff" stroke-width="1.6"/><path d="M3.5 19L20.5 5" stroke="#ffffff" stroke-width="3.2"/>'],
 ['anchor','Ancoraggio','c','#1f5cff','#ffffff','<circle cx="12" cy="5" r="2.4" fill="none" stroke="{G}" stroke-width="2.2"/><path d="M12 7.4V21M7.5 11H16.5M4 14.5C4.5 18.5 8 21 12 21C16 21 19.5 18.5 20 14.5" fill="none" stroke="{G}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'],
 ['buoy','Boa','c','#ff2d95','#ffffff','<circle cx="12" cy="4.5" r="2" fill="{G}"/><path d="M12 6V9" stroke="{G}" stroke-width="2"/><path d="M8.5 21L7.5 12.5C7.5 10.5 16.5 10.5 16.5 12.5L15.5 21Z" fill="{G}"/><path d="M7.8 15.5H16.2" stroke="{B}" stroke-width="2"/>'],
 ['mooring','Ormeggio','c','#8a2be2','#ffffff','<circle cx="12" cy="9" r="5.2" fill="none" stroke="{G}" stroke-width="2.4"/><path d="M12 14.2V21M8 21H16" stroke="{G}" stroke-width="2.6" stroke-linecap="round"/>'],
 ['port','Porto / marina','s','#00b5ad','#ffffff','<path d="M2.5 15.5H21.5L18.5 20H5.5Z" fill="{G}"/><path d="M11.2 3.5V14H4.5Z" fill="{G}"/><path d="M12.8 6V14H19Z" fill="{G}"/>'],
 ['fuel','Carburante','s','#e11d48','#ffffff','<rect x="4.5" y="3.5" width="9.5" height="17" rx="1.6" fill="{G}"/><rect x="6.5" y="6" width="5.5" height="4" fill="{B}"/><path d="M14 8H16.5C18 8 18.5 9 18.5 10V16C18.5 17.5 20.5 17.5 20.5 16V8.5L18.5 6.5" fill="none" stroke="{G}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'],
 ['ramp','Scivolo / alaggio','s','#5b6bff','#ffffff','<path d="M3 7L21 17.5H3Z" fill="{G}"/><path d="M3 21Q6 19 9 21T15 21T21 21" fill="none" stroke="{G}" stroke-width="1.8" stroke-linecap="round"/>'],
 ['lighthouse','Faro','s','#ffb000','#12263a','<path d="M9 21L10.4 9H13.6L15 21Z" fill="{G}"/><rect x="9.6" y="5.5" width="4.8" height="3.5" fill="{G}"/><path d="M12 2V4.2M5 6L7.5 7M19 6L16.5 7" stroke="{G}" stroke-width="1.8" stroke-linecap="round"/><path d="M8 21.5H16" stroke="{G}" stroke-width="2"/><path d="M9.8 14.5H14.2" stroke="{B}" stroke-width="1.6"/>'],
 ['home','Casa / base','s','#ff5a5f','#ffffff','<path d="M2.5 12L12 3.5L21.5 12H19V20H14.5V14.5H9.5V20H5V12Z" fill="{G}"/>'],
 ['water','Acqua','s','#06b6d4','#ffffff','<path d="M12 2.5C12 2.5 5.5 10 5.5 14.5C5.5 18.1 8.4 21 12 21C15.6 21 18.5 18.1 18.5 14.5C18.5 10 12 2.5 12 2.5Z" fill="{G}"/><path d="M9 15C9 16.8 10.2 18 12 18" fill="none" stroke="{B}" stroke-width="1.6" stroke-linecap="round"/>'],
 ['danger','Pericolo','d','#ff1f1f','#ffffff','<rect x="10.7" y="3.5" width="2.6" height="11" rx="1.3" fill="{G}"/><circle cx="12" cy="19" r="1.9" fill="{G}"/>'],
 ['rock','Scoglio','d','#d946ef','#ffffff','<path d="M2 20L8 8.5L11.5 14L15.5 5.5L22 20Z" fill="{G}"/>'],
 ['wreck','Relitto','d','#7c3aed','#ffffff','<path d="M3 14.5L21 10.5L18.5 19H6Z" fill="{G}"/><path d="M12.5 12.5V4M12.5 4L17 6.5" fill="none" stroke="{G}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'],
 ['shoal','Secca','d','#00e5ff','#12263a','<path d="M2.5 8.5Q5.5 4.5 8.5 8.5T14.5 8.5T20.5 8.5M2.5 15Q5.5 11 8.5 15T14.5 15T20.5 15" fill="none" stroke="{G}" stroke-width="2.2" stroke-linecap="round"/><circle cx="6" cy="20" r="1.3" fill="{G}"/><circle cx="12" cy="20" r="1.3" fill="{G}"/><circle cx="18" cy="20" r="1.3" fill="{G}"/>'],
 ['mob','Uomo in mare','h','#ffffff','#e11d48','<text x="12" y="16" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="900" font-size="10.5" fill="{G}">MOB</text>','#e11d48'],
 ['current','Corrente','c','#00d09c','#12263a','<path d="M3 8.5H17M13 4.5L17 8.5L13 12.5M21 15.5H7M11 11.5L7 15.5L11 19.5" fill="none" stroke="{G}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>']
];
var WP_ICON_MAP={};WP_ICONS.forEach(function(i){WP_ICON_MAP[i[0]]=i;});
function wpIconSvg(id,sz){
 var ic=WP_ICON_MAP[id]||WP_ICON_MAP.flag,sh=ic[2],bc=ic[3],gc=ic[4],st=ic[6]||'#ffffff',
  s=sh==='c'?'<circle cx="18" cy="18" r="15" ':sh==='s'?'<rect x="3.5" y="3.5" width="29" height="29" rx="7" ':sh==='d'?'<path d="M18 1.8L34.2 18L18 34.2L1.8 18Z" ':'<path d="M18 2L31 9.5V26.5L18 34L5 26.5V9.5Z" ',
  sc=sh==='d'?0.72:(sh==='h'?0.8:0.9),
  g=ic[5].replace(/\{G\}/g,gc).replace(/\{B\}/g,bc);
 return '<svg width="'+sz+'" height="'+sz+'" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">'+s+'fill="'+bc+'" stroke="'+st+'" stroke-width="2.6" stroke-linejoin="round"/><g transform="translate(18 18) scale('+sc+') translate(-12 -12)">'+g+'</g></svg>';
}
function wpIconFrom(s){s=String(s||'').toLowerCase().trim();return WP_ICON_MAP[s]?s:null;}
function wpDefaultIcon(){var i=lsGet('isobate_wpicon');return (i&&WP_ICON_MAP[i])?i:'flag';}
function wpIconGrid(cur,onPick){
 var g=wpH('div',{class:'wpig'}),btns={};
 WP_ICONS.forEach(function(ic){
  var b=wpH('button',{class:'wpib'+(ic[0]===cur?' sel':''),type:'button','aria-label':ic[1]});
  b.innerHTML=wpIconSvg(ic[0],34)+'<span>'+ic[1]+'</span>';
  b.addEventListener('click',function(){for(var k in btns)btns[k].className='wpib';b.className='wpib sel';vibra('media');onPick(ic[0]);});
  btns[ic[0]]=b;g.appendChild(b);
 });
 return g;
}
function wpHead(w,sz){var ic=wpH('span',{style:'flex:none;display:inline-block;line-height:0'});ic.innerHTML=wpIconSvg(w.icon,sz);return wpH('div',{style:'display:flex;align-items:center;gap:8px'},[ic,wpH('b',{text:w.name})]);}
function wpDefIconBox(){
 var box=wpH('div',{style:'margin:8px 0'}),holder=wpH('div'),prev=wpH('span',{style:'display:inline-block;vertical-align:middle;margin-right:8px;line-height:0'});
 function ref(){prev.innerHTML=wpIconSvg(wpDefaultIcon(),28);}
 var b=wpH('button',{text:'Icona dei nuovi punti',on:{click:function(){
  holder.innerHTML='';if(holder.open){holder.open=false;return;}holder.open=true;
  holder.appendChild(wpIconGrid(wpDefaultIcon(),function(i){lsSet('isobate_wpicon',i);ref();holder.innerHTML='';holder.open=false;}));
 }}});
 ref();box.appendChild(prev);box.appendChild(b);box.appendChild(holder);return box;
}
function wpIcon(w){return L.divIcon({className:'wpic',iconSize:[36,36],iconAnchor:[18,18],html:'<div class="wpi">'+wpIconSvg(w.icon,36)+'<span class="wpn">'+escHtml(w.name)+'</span></div>'});}
function wpUndraw(id){if(wpLayer[id]){map.removeLayer(wpLayer[id]);delete wpLayer[id];}}
function wpDraw(w){wpUndraw(w.id);if(!wpShow)return;var m=L.marker([w.lat,w.lon],{pane:'wp',icon:wpIcon(w),keyboard:false});m.on('click',function(){if(menuOpen){mnuClose();return;}wpPopup(w.id);});m.addTo(map);wpLayer[w.id]=m;}
function wpPopup(id){
 var w=wpGet(id);if(!w)return;
 if(gps.cu){wpToast('Con la mappa ruotata non si toccano i punti: passa a «Nord in alto» dal menu o dalla bussola.');return;}
 var d=wpH('div',{class:'wppop'},[wpHead(w,30),wpH('div',{text:wpDepthTxt(w)}),wpH('div',{style:'display:flex;align-items:center;gap:6px'},[wpFmtDate(w.t),wpMoonIcon(w,16),wpTideIcon(w,16)].filter(Boolean))]);
 if(gps.last){var a={lat:gps.last.lat,lng:gps.last.lng},b={lat:w.lat,lng:w.lon};d.appendChild(wpH('div',{text:'da te: '+wpFmtDist(wpDist(a,b))+' · '+wpDir(wpBrg(a,b))}));}
 if(w.note)d.appendChild(wpH('div',{text:w.note,style:'font-style:italic;margin-top:4px'}));
 d.appendChild(wpH('button',{text:'Vai',on:{click:function(){map.closePopup();wpGoAsk(id);}}}));
 d.appendChild(wpH('button',{text:'Modifica',style:'margin-left:6px',on:{click:function(){map.closePopup();wpEdit(id);}}}));
 L.popup({offset:[0,-26]}).setLatLng([w.lat,w.lon]).setContent(d).openOn(map);
}

function wpAdd(lat,lon,src,acc){
 var w=wpNew(lat,lon,src);wp.push(w);wpSave();wpDraw(w);
 wpToast('<b>'+escHtml(w.name)+'</b> salvato · '+escHtml(wpDepthTxt(w))+(acc>50?'<br>precisione GPS ±'+Math.round(acc)+' m':'')+'<br>',w);return w;
}
function wpHere(){
 if(gps.watch===null||!gps.last){wpToast(gps.watch===null?'Il GPS non è attivo: concedi il permesso di posizione e tocca la freccia. Oppure tocca la mappa e scegli «Nuovo waypoint qui».':'Aspetto il segnale GPS: non ho ancora la tua posizione. Oppure tocca la mappa e scegli «Nuovo waypoint qui».');return;}
 vibra('corta');
 wpAdd(gps.last.lat,gps.last.lng,'gps',gps.c?gps.c.accuracy:0);
}
function wpDelete(id){
 vibra('lunga');
 wp=wp.filter(function(w){return w.id!==id;});wpUndraw(id);
 if(gps.goto===id){gps.goto=null;gps.arrived=false;wpGoUpdate();if(gps.c)gpsRender();}
 wpSave();
}

// vibrazione di conferma (millisecondi). Non va su iPhone, a schermo spento e con il telefono in silenzioso.
var VIB={corta:150,media:300,due:[150,120,150],tre:[150,120,150,120,150],lunga:700,avviso:[300,150,300]};
var vibOn=lsGet('isobate_vib')!=='0'; // interruttore generale in Impostazioni
function vibra(k){try{if(vibOn&&navigator.vibrate)navigator.vibrate(VIB[k]);}catch(e){}}
function wpGo(id){
 var w=wpGet(id);if(!w)return;vibra('corta');gps.goto=id;gps.arrived=false;wpCloseP();wpGoUpdate();
 if(gps.last)map.fitBounds([[gps.last.lat,gps.last.lng],[w.lat,w.lon]],{padding:[60,60],maxZoom:16});
 else{map.setView([w.lat,w.lon],Math.max(map.getZoom(),13));wpToast('Per vedere distanza e rotta serve il segnale GPS.');}
 if(gps.c)gpsRender();
}
function wpGoUpdate(){
 var w=gps.goto?wpGet(gps.goto):null;
 if(gps.goto&&!w)gps.goto=null;
 if(!w||!gps.last){if(gps.gline){map.removeLayer(gps.gline);gps.gline=null;}return;}
 var pts=[gps.last,L.latLng(w.lat,w.lon)];
 if(!gps.gline)gps.gline=L.polyline(pts,{renderer:gpsR,interactive:false,color:'#e8590c',weight:3,opacity:.95,dashArray:'2 8',lineCap:'round'}).addTo(map);
 else gps.gline.setLatLngs(pts);
}
// ETA = distanza residua / VMC, con VMC = velocità GPS × cos(rotta GPS − direzione del waypoint), mediana delle ultime 5 letture valide. Sotto 1 nodo: nessuna previsione.
var GPS_ETA_MIN=0.514444;
function wpDayN(d){return Math.floor((d.getTime()-d.getTimezoneOffset()*60000)/864e5);}
function wpArrTxt(sec){var n=new Date(),t=new Date(n.getTime()+sec*1000),k=wpDayN(t)-wpDayN(n);return pad2(t.getHours())+':'+pad2(t.getMinutes())+(k>0?' +'+k+'g':'');}
var wpEtaF={id:null,c:null,a:[]};
function wpEtaReset(){wpEtaF.id=null;wpEtaF.c=null;wpEtaF.a=[];}
function wpAngDiff(a,b){return Math.abs((((a-b+540)%360)+360)%360-180);}
function wpMedian(a){var s=a.slice().sort(function(x,y){return x-y;}),n=s.length,m=n>>1;return n%2?s[m]:(s[m-1]+s[m])/2;}
function wpEta(w,a,b,d){
 if(wpEtaF.id!==w.id){wpEtaReset();wpEtaF.id=w.id;}
 var vh=gpsFV(),o={s:null,away:false};
 if(vh.v===null||vh.v<GPS_ETA_MIN||vh.h===null)return o;
 var ang=wpAngDiff(vh.h,wpBrg(a,b));
 if(wpEtaF.c!==gps.c){wpEtaF.c=gps.c;wpEtaF.a.push(vh.v*Math.cos(ang*DEG));if(wpEtaF.a.length>5)wpEtaF.a.shift();}
 if(ang>=90){o.away=true;return o;}
 var m=wpMedian(wpEtaF.a);
 if(m>=GPS_ETA_MIN)o.s=d/m;
 return o;
}
function wpNavRender(){
 if(itRun)itStep();
 var w=gps.goto?wpGet(gps.goto):null,me=gps.last;
 if(!w||!me||!gps.c||gps.watch===null){wpEtaReset();gpsNav.style.display='none';gpsNav.innerHTML='';gpsInfo.className='';return;}
 var a={lat:me.lat,lng:me.lng},b={lat:w.lat,lng:w.lon},d=wpDist(a,b),x='<span data-x="1" class="gpsx nvx" role="button" aria-label="Annulla navigazione">✕</span>',h='',nome='→ <b>'+escHtml(w.name)+'</b>',dist='';
 if(d<25&&!(gps.c.accuracy>50)){nome='<b>Arrivato</b> · '+escHtml(w.name);if(!gps.arrived){gps.arrived=true;vibra('tre');}}
 else{
  if(d>60)gps.arrived=false;
  var r=wpEta(w,a,b,d),dir=wpDir(wpBrg(a,b)),sp=dir.indexOf(' ');
  h='<div class="nvr"><div class="nvt">'+(r.away?'<div class="nva">In allontanamento</div>':'<div><small>Arrivo</small><b>'+(r.s!==null?wpArrTxt(r.s):'--')+'</b></div><div><small>Durata</small><b>'+(r.s!==null?wpFmtHm(r.s):'--')+'</b></div>')
   +'</div><div class="nvb"><small>Da seguire</small><b>'+(sp<0?dir:dir.slice(0,sp)+'<i>'+dir.slice(sp)+'</i>')+'</b></div></div>';
  dist='<span class="nvd">'+wpFmtDist(d)+'</span>';
 }
 h+='<div class="nvf"><span class="nvn">'+nome+'</span>'+dist+(itRun?itBadge():'')+x+'</div>';
 gpsNav.innerHTML=h;gpsNav.style.display='block';gpsInfo.className='nv';
}
// Finestra informativa prima di avviare la navigazione (la navigazione parte solo da «Inizia navigazione»: wpGo non cambia)
function wpGoAsk(id,back){
 var w=wpGet(id);if(!w)return;
 if(!gps.last){itRun=null;wpGo(id);return;}
 var d=wpDist({lat:gps.last.lat,lng:gps.last.lng},{lat:w.lat,lng:w.lon}),miss;
 function row(l,v){return wpH('div',{class:'npl'},[wpH('span',{text:l}),wpH('b',{text:v})]);}
 var bd=wpFrame('Pianificazione viaggio');
 bd.appendChild(wpH('div',{class:'usec'},[row(w.seg?'Destinazione':'Waypoint',w.name),row('Distanza',wpFmtDist(d))]));
 miss=itProfiles(bd,d);
 bd.appendChild(wpH('p',{class:'uex',text:'⚠️ Stima teorica basata sui consumi e sulle velocità inseriti dall’utente.'}));
 if(miss)bd.appendChild(wpH('p',{class:'uex',style:'margin-top:2px',text:'Per completare le stime imposta velocità e consumi barca in Impostazioni.'}));
 bd.appendChild(wpH('div',{style:'margin-top:14px'},[
  wpH('button',{text:'Annulla',type:'button',style:'background:#6b7c85;margin-right:8px',on:{click:function(){if(back)back();else wpCloseP();}}}),
  wpH('button',{text:'Inizia navigazione',type:'button',on:{click:function(){itRun=null;wpGo(id);}}})
 ]));
 bd.appendChild(wpH('div',{},[clBtn('Aggiungi tappe o cambia partenza',function(){itNew([id]);},'')]));
}

