
var rotEl=null,cmpEl=null,rotBig=0,rotSz0=null,rotSx=0,rotSy=0;
function cuScr(){var c=map.getContainer();return (c.clientWidth&&c.clientHeight)?{x:c.clientWidth,y:c.clientHeight}:(rotSz0||map.getSize).call(map);}
function cuLayout(){
 var s=cuScr(),d=Math.ceil(Math.hypot(s.x,s.y))+2;d+=d%2;
 rotSx=s.x;rotSy=s.y;rotEl.style.left=(s.x-d)/2+'px';rotEl.style.top=(s.y-d)/2+'px';rotEl.style.width=d+'px';rotEl.style.height=d+'px';
 return d;
}
function cuBig(on){
 if(!rotEl||(!on&&!rotBig))return;
 var c=map.getCenter(),z=map.getZoom();
 if(on){
  if(!rotBig)rotSz0=map.getSize;
  rotBig=cuLayout();
  map.getSize=function(){return L.point(rotBig,rotBig);};
 }else{
  rotBig=0;if(rotSz0)map.getSize=rotSz0;rotSz0=null;
  rotEl.style.left=rotEl.style.top=rotEl.style.width=rotEl.style.height='';
 }
 map.setView(c,z,{reset:true});
}
gps.cu=false;gps.rotH=0;
function cuInit(){if(rotEl)return;var mp=map.getPane('mapPane');rotEl=document.createElement('div');rotEl.id='rot';mp.parentNode.insertBefore(rotEl,mp);rotEl.appendChild(mp);}
function cmpUI(){if(cmpEl&&cmpEl.firstChild)cmpEl.firstChild.style.transform='rotate('+(gps.cu?(-gps.rotH).toFixed(1):0)+'deg)';}
function cuApply(){
 if(!gps.cu||!rotEl)return;
 var h=(gps.lastH===null||gps.lastH===undefined)?gps.rotH:gps.lastH;
 gps.rotH+=(((h-gps.rotH+180)%360)+360)%360-180;
 var a=gps.rotH;
 rotEl.style.transform='rotate('+(-a).toFixed(2)+'deg)';
 rotEl.style.setProperty('--cr',a.toFixed(2)+'deg');rotEl.style.setProperty('--cs','1');
 cmpUI();
}
function cuEnable(){
 try{cuInit();}catch(e){gps.cu=false;wpToast('La rotazione della mappa non è disponibile su questo browser.');return;}
 try{cuBig(true);}catch(e){cuBig(false);gps.cu=false;wpToast('La rotazione della mappa non è disponibile su questo browser.');return;}
 gps.cu=true;gps.follow=true;gps.rotH=(gps.lastH===null||gps.lastH===undefined)?0:gps.lastH;
 map.dragging.disable();map.options.touchZoom=map.options.doubleClickZoom=map.options.scrollWheelZoom='center';
 map.closePopup();
 if(gps.last)map.setView(gps.last,map.getZoom());
 cuApply();gpsUI();
}
function cuDisable(){
 gps.cu=false;
 if(rotEl){rotEl.style.transform='';rotEl.style.removeProperty('--cr');rotEl.style.removeProperty('--cs');}
 cuBig(false);
 map.dragging.enable();map.options.touchZoom=map.options.doubleClickZoom=map.options.scrollWheelZoom=true;
 cmpUI();
}
function setOrient(o,silent){
 if(o==='course')cuEnable();else cuDisable();
 lsSet('isobate_orient',gps.cu?'course':'north');
 if(!silent)wpToast(gps.cu?'Rotta in alto: la mappa ruota e resta centrata su di te. Per esplorare la mappa torna a «Nord in alto».':'Nord in alto: la mappa è ferma.');
}
function baseNow(){return map.hasLayer(osm)?'osm':(sat.attivo?'sat':'sand');}
function baseSet(id){
 if(id==='osm'){if(map.hasLayer(sat))map.removeLayer(sat);if(!map.hasLayer(osm))osm.addTo(map);}
 else{if(map.hasLayer(osm))map.removeLayer(osm);if(sat.attivo&&!map.hasLayer(sat))sat.addTo(map);}
 lsSet('isobate_base',id);
}
function mapPanel(){
 var bd=wpFrame('Mappa');
 function tit(t){bd.appendChild(wpH('div',{style:'margin:10px 0 4px;font-weight:700;font-size:calc(14px*var(--fs))',text:t}));}
 tit('Orientamento');
 bd.appendChild(wpH('p',{style:'margin:0 0 6px;color:#456;font-size:calc(12px*var(--fs))',text:'Con «Rotta in alto» la mappa ruota e si blocca su di te. Puoi cambiare anche toccando la bussola in alto a destra.'}));
 bd.appendChild(stGrid([['north','Nord in alto'],['course','Rotta in alto']],gps.cu?'course':'north',2,function(){return '';},setOrient));
 tit('Sfondo');
 bd.appendChild(stGrid([sat.attivo?['sat','Satellite']:['sand','Monocromatico'],['osm','Cartina geografica']],baseNow(),2,function(){return '';},baseSet));
 tit('Trasparenza dei colori del fondale');
 var cur=Math.round((parseFloat(map.getPane('bands').style.opacity)||0)*100),lab=wpH('span',{style:'float:right;font-weight:700',text:cur+'%'});
 bd.appendChild(wpH('p',{style:'margin:0 0 4px;color:#456;font-size:calc(12px*var(--fs))'},['Verso sinistra i colori sono più trasparenti, verso destra più intensi.',lab]));
 bd.appendChild(wpH('input',{type:'range',min:'0',max:'100',value:String(cur),style:'width:100%',on:{input:function(e){var v=+e.target.value;map.getPane('bands').style.opacity=v/100;lab.textContent=v+'%';lsSet('isobate_bandop',String(v));}}}));
 tit('Linee batimetriche');stashPut(bd,'g_iso');
 tit('Colorazione');stashPut(bd,'g_bands');
 navBtn(bd,'Fascia personalizzata ('+depthBand.min+'–'+depthBand.max+' m)',bandPanel);
 tit('Personalizzazione');
 var nt='margin:0 0 6px;color:#456;font-size:calc(12px*var(--fs))';
 bd.appendChild(wpH('p',{style:nt,text:'Tavolozza dei colori: tutte vanno dal chiaro (poco profondo) allo scuro (profondo).'}));
 bd.appendChild(stGrid(BAND_PALS.map(function(q,i){return [i,q.n];}),bandPal,5,function(it){return '<i style="display:block;height:26px;border-radius:5px;margin:0 0 4px;background:'+bandSwatch(BAND_PALS[it[0]])+'"></i>';},function(i){bandApply(i,bandShift,true);}));
 bd.appendChild(wpH('p',{style:nt+';margin-top:12px',text:'Posizione delle sfumature: verso sinistra i colori scuri arrivano con meno profondità, verso destra più in basso. Al centro è l’impostazione standard.'}));
 bd.appendChild(wpH('input',{type:'range',min:'-100',max:'100',step:'5',value:String(bandShift),'aria-label':'Posizione delle sfumature',style:'width:100%',on:{input:function(e){bandApply(bandPal,+e.target.value,true);}}}));
 bd.appendChild(wpH('div',{style:'display:flex;justify-content:space-between;color:#456;font-size:calc(12px*var(--fs))'},[wpH('span',{text:'Meno profondo'}),wpH('span',{text:'Più profondo'})]));
}
// Righe numeriche regolabili di Sviluppatore. tbl: [id, nome, standard, min, max, leggi, scrivi, unità]; save salva dopo ogni modifica; extra (facoltativa) si esegue al ripristino. Restituisce i campi.
function devRows(sec,tbl,save,resetLabel,extra){
 var tin=[];
 tbl.forEach(function(t){
  var inp=wpH('input',{type:'number',inputmode:'numeric',min:String(t[3]),max:String(t[4]),step:'1','aria-label':t[1],value:String(t[5]()),style:'width:110px;min-height:44px;padding:8px;border:1px solid var(--bordo-forte);border-radius:var(--r-l);font:inherit'});
  tin.push(inp);
  inp.addEventListener('input',function(){var v=Math.round(+inp.value);if(inp.value!==''&&isFinite(v)&&v>=t[3]&&v<=t[4]){t[6](v);save();}});
  inp.addEventListener('change',function(){var v=Math.round(+inp.value);if(!isFinite(v)||inp.value==='')v=t[5]();v=Math.max(t[3],Math.min(t[4],v));t[6](v);save();inp.value=String(v);});
  sec.appendChild(wpH('div',{style:'margin:10px 0'},[wpH('div',{style:'font-size:calc(14px*var(--fs));margin-bottom:4px',text:t[1]}),inp,wpH('span',{text:' '+t[7]+'  (standard '+t[2]+'; da '+t[3]+' a '+t[4]+')',style:'color:#456;font-size:calc(12px*var(--fs))'})]));
 });
 sec.appendChild(wpH('button',{type:'button',text:resetLabel,on:{click:function(){tbl.forEach(function(t,k){t[6](t[2]);tin[k].value=String(t[2]);});if(extra)extra();save();}}}));
 return tin;
}
// Conferma a schermo intero per le azioni che fanno perdere qualcosa (annullare un itinerario, fermare la registrazione, eliminare un waypoint): due pulsanti grandi e distanziati; «indietro» = annulla.
function askConfirm(titolo,testo,okLabel,fn){
 if(document.getElementById('cnf'))return;
 var d=wpH('div',{id:'cnf',role:'dialog','aria-modal':'true','aria-label':titolo});
 function close(){if(d.parentNode)document.body.removeChild(d);}
 d.appendChild(wpH('div',{class:'avvb'},[
  wpH('h2',{text:titolo}),wpH('p',{text:testo}),
  wpH('div',{class:'cnfb'},[
   wpH('button',{type:'button',text:'Annulla',class:'cnfn',on:{click:close}}),
   wpH('button',{type:'button',text:okLabel,class:'cnfs',on:{click:function(){close();vibra('media');fn();}}})
  ])
 ]));
 document.body.appendChild(d);
}
function devPanel(){
 var bd=wpFrame('Sviluppatore');
 bd.appendChild(wpH('p',{style:'margin:0 0 6px;color:#456;font-size:calc(12px*var(--fs))',text:'Impostazioni di sviluppo: nell’app rilasciata questa scheda non sarà presente.'}));
 stashPut(bd,'g_lines');stashPut(bd,'g_dev');
 var tsec=wpH('div',{class:'usec'});
 tsec.appendChild(wpH('div',{class:'ut',text:'Tempi di ridisegno'}));
 tsec.appendChild(wpH('div',{class:'uex',style:'margin:0 0 6px',text:'Valori che valgono subito e restano salvati. Durante zoom e trascinamento il disegno si rifà dopo un intervallo: il maggiore tra il minimo e (moltiplicatore × durata dell’ultimo ridisegno), non oltre il tetto. Più basso = più fluido nel disegno ma più lavoro; più alto = meno scatti ma disegno più vecchio.'}));
 devRows(tsec,TEMPI,tempiSave,'Ripristina i valori standard');
 bd.appendChild(tsec);
 var usec=wpH('div',{class:'usec'}),cbU=wpH('input',{type:'checkbox',class:'sw'});
 usec.appendChild(wpH('div',{class:'ut',text:'Tasti e distanze'}));
 usec.appendChild(wpH('div',{class:'uex',style:'margin:0 0 6px',text:'Per usare l’app con la barca che si muove: tasti più grandi, più spazio tra loro, più lontani dai bordi (il gesto «indietro» parte dal bordo) e un’area di tocco invisibile attorno a ogni tasto. Valgono subito e restano salvati. Il testo «Piccolo» o «Grande» scelto nelle impostazioni vale anche per i tasti.'}));
 cbU.checked=uiShow;cbU.addEventListener('change',function(){uiShow=cbU.checked;tastiApply();tastiSave();});
 usec.appendChild(wpH('label',{},[cbU,' Mostra le aree di tocco (arancio)']));
 devRows(usec,TASTI,tastiSave,'Ripristina tasti e distanze',function(){uiShow=false;cbU.checked=false;});
 bd.appendChild(usec);
}
// Avviso di sicurezza richiamabile da «Informazioni e sicurezza» (con «Ho capito»). A ogni apertura compare già nella schermata iniziale (index.html, 01-base.js, 12-avvio.js). La chiave isobate_avviso ricorda solo che è stato letto.
function avvShow(){
 if(document.getElementById('avv'))return;
 var d=wpH('div',{id:'avv',role:'dialog','aria-modal':'true','aria-label':'Avviso di sicurezza'});
 d.appendChild(wpH('div',{class:'avvb'},[
  wpH('h2',{text:'SEAQUEST – avviso di sicurezza'})
 ].concat(AVV_TXT.map(function(t){return wpH('p',{text:t});}),[
  wpH('button',{text:'Ho capito',type:'button',on:{click:function(){lsSet('isobate_avviso','1');document.body.removeChild(d);}}})
 ])));
 document.body.appendChild(d);
}
function srcPanel(){
 var bd=wpFrame('Informazioni e sicurezza');
 bd.appendChild(wpH('button',{text:'Avviso di sicurezza',type:'button',style:'margin:0 0 14px',on:{click:avvShow}}));
 // 5 tocchi di fila sulla versione sbloccano «Sviluppatore» nel menu (resta per sempre, chiave isobate_dev)
 var vt=0,vn=0,vr=wpH('div',{style:'margin:0 0 14px;color:#456;font-size:calc(13px*var(--fs));user-select:none',text:'Versione '+APP_TAG.slice(1)});
 vr.addEventListener('click',function(){
  var n=Date.now();vn=(n-vt<2000)?vn+1:1;vt=n;
  if(vn<5)return;vn=0;
  if(lsGet('isobate_dev')==='1'){wpToast('La modalità sviluppatore è già attiva.');return;}
  lsSet('isobate_dev','1');if(devUnlock)devUnlock();wpToast('Modalità sviluppatore attivata: ora trovi «Sviluppatore» nel menu.');
 });
 bd.appendChild(vr);
 stashPut(bd,'g_src');
 bd.appendChild(wpH('h2',{text:'Maree'}));bd.appendChild(wpH('p',{text:TIDE_NOTE}));bd.appendChild(wpH('p',{text:TIDE_CREDIT}));
 bd.appendChild(wpH('div',{class:'copyr usec'},[wpH('div',{class:'ut',text:'Copyright'})].concat([
  'Applicazione: SEAQUEST',
  'Autore: Andrea Bagato',
  '© 2026 Andrea Bagato',
  'Licenza proprietaria. Tutti i diritti riservati.',
  'L’applicazione, il codice sorgente, la documentazione e gli elementi originali dell’interfaccia sono protetti dalle norme sul diritto d’autore.',
  'Chi riceve l’app dall’autore può usarla per scopi personali e non commerciali. Senza autorizzazione scritta non è consentito copiare, modificare, distribuire o sfruttare commercialmente l’app o il codice sorgente, salvo quanto previsto dalla legge.',
  'Mappe, immagini, dati di profondità e maree e librerie di terze parti restano dei rispettivi titolari e sono soggetti alle loro licenze.'
 ].map(function(t){return wpH('p',{text:t});}))));
}
var verEl=document.createElement('div');verEl.id='ver';verEl.textContent=APP_TAG;map.getContainer().appendChild(verEl);
cmpEl=document.createElement('div');cmpEl.id='cmp';cmpEl.title='Orientamento della mappa (tocca per cambiare)';
cmpEl.innerHTML='<svg width="30" height="30" viewBox="0 0 30 30"><path d="M15 3L21 16H9Z" fill="#e11d48"/><path d="M15 27L9 16H21Z" fill="#8a97a0"/><text x="15" y="12.8" text-anchor="middle" font-size="6.5" font-weight="800" font-family="Arial,sans-serif" fill="#ffffff">N</text></svg>';
map.getContainer().appendChild(cmpEl);L.DomEvent.disableClickPropagation(cmpEl);
cmpEl.addEventListener('click',function(){setOrient(gps.cu?'north':'course');});
map.on('resize',cuApply);window.addEventListener('resize',function(){if(gps.cu&&rotBig){var q=cuScr();if(q.x===rotSx&&q.y===rotSy)return;cuBig(true);cuApply();}});

gps.bowOn=lsGet('isobate_bow')==='1';gps.bowOff=+lsGet('isobate_bowoff')||0;
gps.bowC=null;gps.bowB=[];gps.bn=0;gps.bowT=0;gps.bowEv=0;gps.bow=null;gps.bowHalo=null;gps.bowL=null;
function bowRaw(ev){
 if(typeof ev.webkitCompassHeading==='number'&&isFinite(ev.webkitCompassHeading))return ev.webkitCompassHeading;
 if(ev.absolute!==true||typeof ev.alpha!=='number')return null;
 var a=ev.alpha,b=typeof ev.beta==='number'?ev.beta:0,g=typeof ev.gamma==='number'?ev.gamma:0;
 if(Math.abs(b)<35&&Math.abs(g)<35)return (360-a)%360;
 var x=b*DEG,y=g*DEG,z=a*DEG,cY=Math.cos(y),cZ=Math.cos(z),sX=Math.sin(x),sY=Math.sin(y),sZ=Math.sin(z);
 var Vx=-cZ*sY-sZ*sX*cY,Vy=-sZ*sY+cZ*sX*cY;
 if(Math.abs(Vx)<1e-6&&Math.abs(Vy)<1e-6)return null;
 return (Math.atan2(Vx,Vy)/DEG+360)%360;
}
function bowHeading(){return gps.bowC===null?null:(gps.bowC+gps.bowOff+720)%360;}
function bowClear(){if(gps.bow){map.removeLayer(gps.bow);map.removeLayer(gps.bowHalo);gps.bow=gps.bowHalo=null;}}
function bowAutoOff(){var t=gps.bowThr;if(t==='never'||!gps.c)return false;var v=gpsVec(gps.c).v;return v!==null&&v>=(+t)/unitSpeed()[2];}
function bowDraw(){
 if(!gps.bowOn||gps.zooming)return;
 if(bowAutoOff()){bowClear();return;}
 var h=bowHeading();if(h===null||!gps.last){bowClear();return;}
 var pts=[gps.last,gpsShaftEnd(gps.last,h)],bl=bowLS();
 if(!gps.bow){
  gps.bowHalo=L.polyline(pts,{renderer:gpsR,interactive:false,color:bl[4],weight:bl[5],opacity:.55,lineCap:'butt',dashArray:bl[6]}).addTo(map);
  gps.bow=L.polyline(pts,{renderer:gpsR,interactive:false,color:bl[2],weight:bl[3],opacity:1,lineCap:'butt',dashArray:bl[6]}).addTo(map);
 }else{gps.bow.setLatLngs(pts);gps.bowHalo.setLatLngs(pts);}
}
function bowLineRefresh(){if(!gps.bow)return;var l=bowLS();gps.bow.setStyle({color:l[2],weight:l[3],dashArray:l[6]});gps.bowHalo.setStyle({color:l[4],weight:l[5],dashArray:l[6]});}
function bowEvent(ev){
 var h=bowRaw(ev);if(h===null)return;
 gps.bowEv=Date.now();
 gps.bowB.push(h);if(gps.bowB.length>GPS_MED)gps.bowB.shift();
 gps.bn++;gps.bowC=gpsCMed(gps.bowB);
 var now=Date.now();if(now-gps.bowT<100)return;gps.bowT=now;bowDraw();
}
function bowStart(){
 if(gps.bowL)return;
 gps.bowL=bowEvent;gps.bn=0;gps.bowB=[];gps.bowC=null;gps.bowEv=0;
 window.addEventListener('deviceorientationabsolute',gps.bowL,true);
 window.addEventListener('deviceorientation',gps.bowL,true);
 clearTimeout(gps.bowTT);
 gps.bowTT=setTimeout(function(){if(gps.bowOn&&!gps.bowEv)wpToast('La bussola del telefono non risponde: la linea della prua non può comparire.',null,9000);},3500);
}
function bowStop(){
 if(gps.bowL){window.removeEventListener('deviceorientationabsolute',gps.bowL,true);window.removeEventListener('deviceorientation',gps.bowL,true);gps.bowL=null;}
 clearTimeout(gps.bowTT);gps.bowC=null;gps.bowB=[];gps.bn=0;bowClear();
}
function bowSet(on){
 gps.bowOn=!!on;lsSet('isobate_bow',gps.bowOn?'1':'0');
 if(gps.bowOn){
  try{if(typeof DeviceOrientationEvent!=='undefined'&&DeviceOrientationEvent.requestPermission)DeviceOrientationEvent.requestPermission().catch(function(){});}catch(e){}
  bowStart();
 }else bowStop();
}
function bowCalibrate(){
 var vh=gps.c?gpsVec(gps.c):{v:null,h:null};
 if(!gps.bowOn||gps.bowC===null){wpToast('Prima attiva la linea della prua e controlla che la bussola risponda.',null,7000);return;}
 if(vh.v===null||vh.v<1.5||vh.h===null){wpToast('Per calibrare naviga in linea retta a più di 3 kn, con poco vento e corrente: la rotta deve coincidere con la prua.',null,10000);return;}
 gps.bowOff=(((vh.h-gps.bowC+180)%360)+360)%360-180;
 lsSet('isobate_bowoff',String(gps.bowOff));bowDraw();wpToast('Prua calibrata: correzione di '+Math.round(gps.bowOff)+'°.');
}
function bowReset(){gps.bowOff=0;lsSet('isobate_bowoff','0');bowDraw();wpToast('Calibrazione azzerata.');}

var WP_KEY='isobate_wp',wp=[],wpShow=true,wpLayer={},wpOpen=false;
function wpH(tag,at,kids){
 var e=document.createElement(tag);
 if(at)for(var k in at){var v=at[k];
  if(k==='text')e.textContent=v;
  else if(k==='class')e.className=v;
  else if(k==='value')e.value=v;
  else if(k==='checked')e.checked=v;
  else if(k==='on'){for(var ev in v)e.addEventListener(ev,v[ev]);}
  else e.setAttribute(k,v);}
 (kids||[]).forEach(function(c){if(c)e.appendChild(typeof c==='string'?document.createTextNode(c):c);});
 return e;
}
function wpLoad(){
 try{var a=JSON.parse(lsGet(WP_KEY)||'[]');if(Array.isArray(a))wp=a.filter(function(w){return w&&isFinite(w.lat)&&isFinite(w.lon);});}catch(e){wp=[];}
 wpShow=lsGet('isobate_wpshow')!=='0';
}
function wpSave(){
 if(!lsSet(WP_KEY,JSON.stringify(wp))){wpToast('Non riesco a salvare i punti (spazio pieno o salvataggio bloccato). Esporta subito il file GPX.');return false;}
 return true;
}
var itPt={}; // punti degli itinerari che non sono waypoint
function wpGet(id){return wp.filter(function(w){return w.id===id;})[0]||itPt[id];}
function wpDist(a,b){var R=6371000,dl=(b.lat-a.lat)*DEG,dn=(b.lng-a.lng)*DEG,x=Math.sin(dl/2)*Math.sin(dl/2)+Math.cos(a.lat*DEG)*Math.cos(b.lat*DEG)*Math.sin(dn/2)*Math.sin(dn/2);return 2*R*Math.asin(Math.min(1,Math.sqrt(x)));}
function wpBrg(a,b){var f1=a.lat*DEG,f2=b.lat*DEG,dn=(b.lng-a.lng)*DEG,y=Math.sin(dn)*Math.cos(f2),x=Math.cos(f1)*Math.sin(f2)-Math.sin(f1)*Math.cos(f2)*Math.cos(dn);return (Math.atan2(y,x)/DEG+360)%360;}
function wpFmtDist(m){
 var d=units.dist,f=function(x){return x.toFixed(x<10?2:1).replace('.',',');};
 if(d==='nm')return m<926?Math.round(m)+' m':f(m/1852)+' NM';
 if(d==='km')return m<1000?Math.round(m)+' m':f(m/1000)+' km';
 return m<161?Math.round(m*3.28084)+' ft':f(m/1609.344)+' mi';
}
function wpFmtHm(s){if(!isFinite(s)||s<0)return '—';var m=Math.round(s/60),h=Math.floor(m/60);return h>0?h+'h '+pad2(m%60)+'m':m+'m';}
function wpFmtDate(t){var d=new Date(t);return d.toLocaleDateString('it-IT')+' '+d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'});}
function wpDir(b){return Math.round(b)+'° '+GPS_DIR[Math.round(b/45)%8];}
function wpDepthAt(la,lo){var p=probe(la,lo);if(!p||p.none||p.land===true)return null;if(p.d>0)return {d:p.d,est:false};if(p.f>0)return {d:p.f,est:true};return null;}
function wpDepthTxt(w){var x=wpDepthAt(w.lat,w.lon);if(!x&&w.d>0)x={d:w.d,est:!!w.est};if(!x)return 'profondità non disponibile';return (x.est?estFmt(x.d):depthFmt(x.d))+(x.est?' (ipotizzata)':'');}
function wpNextName(){var m=0;wp.forEach(function(w){var r=/^Punto (\d+)$/.exec(w.name||'');if(r)m=Math.max(m,+r[1]);});return 'Punto '+(m+1);}
