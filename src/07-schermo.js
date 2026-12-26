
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
// anteprima della scheda Mappa: disegno di esempio (non è la zona vera) con le scelte attuali
function mapPrevSvg(){
 var p=BAND_PALS[bandPal],carta=baseNow()==='osm',terra=carta?'#f2efe9':(p.land||'#948d7c'),mare=carta?'#aad3df':'#061720';
 var colora=document.getElementById('bands'),linee=document.getElementById('lines'),scritte=document.getElementById('lbl');
 colora=!colora||colora.checked!==false;linee=!linee||linee.checked!==false;scritte=!scritte||scritte.checked!==false;
 var op=parseFloat(map.getPane('bands').style.opacity);if(!(op>=0))op=0.5;
 var rotta=gps.cu,S='M118 -30C92 45 160 105 100 190',c=[[S,4,0,10],['M170 -30C145 50 215 105 158 190',14,10,20],['M228 -30C203 55 272 100 214 190',32,20,50],['M292 -30C268 60 330 110 280 190',70,50,100]];
 function mapArea(d){var n=d.slice(1).split(/[C ]/);return 'M'+n[0]+' -150L'+d.slice(1)+'V300H520V-150Z';}
 var o='<svg viewBox="0 0 360 160" width="100%" role="img" aria-label="Anteprima di esempio della mappa" style="display:block;border-radius:12px;background:'+mare+';font-family:inherit"><g'+(rotta?' transform="rotate(-25 180 80)"':'')+'>';
 if(colora)c.forEach(function(z){o+='<path class="mpz" d="'+mapArea(z[0])+'" fill="'+bandColor(z[1])+'" opacity="'+op+'"/>';});
 if(quickTools.depthBand)c.forEach(function(z,i){if(z[3]>depthBand.min&&z[2]<depthBand.max){var x=z[0].slice(1).split(/[C ]/),y=i<c.length-1?c[i+1][0].slice(1).split(/[C ]/):null;o+='<path class="mpf" d="M'+x[0]+' -150L'+z[0].slice(1)+'L'+x[6]+' 300'+(y?'H'+y[6]+'L'+y[6]+' '+y[7]+'C'+mapRovescia(c[i+1][0])+'L'+y[0]+' -150Z':'H520V-150Z')+'" fill="#ff9d00" opacity=".45"/>';}});
 if(linee)c.slice(1).forEach(function(z){o+='<path class="mpl" d="'+z[0]+'" fill="none" stroke="#fff" stroke-width="1.4"/>';});
 if(linee&&scritte)o+='<g class="mps" style="font-size:calc(11px*var(--fs))" font-weight="700" fill="#fff" stroke="#061b38" stroke-width="3" paint-order="stroke"><text x="148" y="45">10 m</text><text x="208" y="100">20 m</text><text x="272" y="70">50 m</text></g>';
 o+='<path d="M-160 -150H118V-30C92 45 160 105 100 190V300H-160Z" fill="'+terra+'"/></g>';
 o+='<path d="M180 66L190 92L180 86L170 92Z" fill="#c62828" stroke="#fff" stroke-width="1.5"/>';
 o+='<g transform="translate(20 20)"><circle r="14" fill="#fff"/><g'+(rotta?' transform="rotate(-25)"':'')+'><path d="M0 -11L4 0H-4Z" fill="#c62828"/><text y="10" style="font-size:calc(10px*var(--fs))" font-weight="800" text-anchor="middle" fill="#123">N</text></g></g>';
 return o+'</svg>';
}
// la stessa curva percorsa al contrario (dal basso verso l’alto), per chiudere una fascia tra due linee
function mapRovescia(d){var n=d.slice(1).split(/[C ]/).map(Number);return [n[4]+' '+n[5],n[2]+' '+n[3],n[0]+' '+n[1]].join(' ')+'';}
// riga «nome  −  valore  +»: tasti grandi, comodi con la barca che si muove
function mapStep(nome,get,set,passo,min,max,testo){
 var val=wpH('span',{style:'flex:none;min-width:74px;text-align:center;font-weight:700;font-size:calc(14px*var(--fs))',text:testo(get())});
 function mapTasto(segno,dir){return wpH('button',{type:'button',text:segno,'aria-label':(dir<0?'Meno: ':'Più: ')+nome,style:'flex:none;width:56px;min-height:48px;margin:0;padding:0;font-size:calc(24px*var(--fs))',on:{click:function(){
  var v=get(),n=dir>0?Math.floor(v/passo+1e-9)*passo+passo:Math.ceil(v/passo-1e-9)*passo-passo;
  n=Math.max(min,Math.min(max,n));if(n!==v){set(n);vibra('media');}val.textContent=testo(get());
 }}});}
 return wpH('div',{style:'display:flex;align-items:center;gap:6px;margin:8px 0'},[wpH('span',{style:'flex:1;min-width:0;font-weight:600;font-size:calc(13px*var(--fs))',text:nome}),mapTasto('−',-1),val,mapTasto('+',1)]);
}
function mapPanel(){
 var bd=wpFrame('Mappa');
 var prev=wpH('div',{style:'position:sticky;top:-12px;z-index:2;background:#f7fafb;margin:-12px 0 10px;padding:12px 0 6px'});
 function mapRidisegna(){prev.innerHTML=mapPrevSvg();}
 bd.appendChild(prev);
 function mapCard(t){
  var c=wpH('div',{style:'background:#fff;border:1px solid #dbe5ea;border-radius:12px;padding:10px;margin:0 0 10px'},[wpH('div',{style:'margin:0 0 6px;font-weight:700;font-size:calc(15px*var(--fs))',text:t})]);
  c.addEventListener('change',mapRidisegna);bd.appendChild(c);return c;
 }
 function mapSotto(c,t){c.appendChild(wpH('div',{style:'margin:8px 0 2px;font-weight:600;font-size:calc(13px*var(--fs))',text:t}));}
 var c1=mapCard('1 · Rotta');
 c1.appendChild(stGrid([['north','Nord in alto'],['course','Rotta in alto']],gps.cu?'course':'north',2,function(){return '';},function(o){setOrient(o);mapRidisegna();}));
 var c2=mapCard('2 · Cartina e colori');
 c2.appendChild(stGrid([sat.attivo?['sat','Satellite']:['sand','Monocromatico'],['osm','Cartina geografica']],baseNow(),2,function(){return '';},function(id){baseSet(id);mapRidisegna();}));
 stashPut(c2,'g_bands');
 mapSotto(c2,'Tavolozza');
 c2.appendChild(stGrid(BAND_PALS.map(function(q,i){return [i,q.n];}),bandPal,5,function(it){return '<i style="display:block;height:26px;border-radius:5px;margin:0 0 4px;background:'+bandSwatch(BAND_PALS[it[0]])+'"></i>';},function(i){bandApply(i,bandShift,true);mapRidisegna();}));
 c2.appendChild(mapStep('Intensità colori',function(){var v=parseFloat(map.getPane('bands').style.opacity);return Math.round((v>=0?v:0.5)*100);},function(v){map.getPane('bands').style.opacity=v/100;lsSet('isobate_bandop',String(v));mapRidisegna();},10,0,100,function(v){return v+'%';}));
 c2.appendChild(mapStep('Sfumature',function(){return bandShift;},function(v){bandApply(bandPal,v,true);mapRidisegna();},25,-100,100,function(v){return v?(v>0?'+':'−')+Math.abs(v):'Standard';}));
 c2.appendChild(wpH('div',{style:'color:#456;font-size:calc(12px*var(--fs))',text:'Sfumature: con − i colori scuri arrivano a meno profondità, con + più in basso.'}));
 var c3=mapCard('3 · Isobate');
 stashPut(c3,'g_iso');
 mapSotto(c3,'Fascia evidenziata · '+(quickTools.depthBand?'attiva':'spenta'));
 function mapLimite(t,v){return wpH('div',{style:'flex:1;min-width:0;border:2px solid #dbe5ea;border-radius:10px;text-align:center;padding:4px'},[wpH('div',{style:'color:#456;font-size:calc(12px*var(--fs))',text:t}),wpH('div',{style:'font-weight:800;font-size:calc(19px*var(--fs))',text:v+' m'})]);}
 c3.appendChild(wpH('div',{style:'display:flex;gap:6px;margin-top:4px'},[mapLimite('da',depthBand.min),mapLimite('a',depthBand.max),wpH('button',{type:'button',text:'Modifica ›','aria-label':'Modifica la fascia personalizzata',style:'flex:none;margin:0;min-height:48px',on:{click:bandPanel}})]));
 if(typeof segCard==='function')segCard(mapCard('4 · Porti e segnali'));
 mapRidisegna();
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
 var vt=0,vn=0,vr=wpH('div',{style:'margin:0 0 14px;color:#456;font-size:calc(13px*var(--fs));user-select:none',text:'Versione '+APP_TAG});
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
