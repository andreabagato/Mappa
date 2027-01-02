// --- ITINERARI: partenza a scelta, più tappe, stime con riserva. La navigazione resta quella di sempre, una tappa alla volta. ---
// Salvati in 'isobate_itin' come [{id,name,start:{t:'gps'|'c'|'w',id,lat,lon},stops:[...]}]; t:'c' = punto scelto sulla mappa.
// Una tappa è l’id di un waypoint, oppure un punto {id,name,lat,lon} scelto sulla mappa che resta solo nell’itinerario.
var IT_KEY='isobate_itin',IT_RIS=0.30,IT_MAX=30,itDraft=null,itRun=null;
function itProfiles(bd,m){
 var us=unitSpeed(),miss=false;
 function row(l,v){return wpH('div',{class:'npl'},[wpH('span',{text:l}),wpH('b',{text:v})]);}
 ['slow','fast'].forEach(function(id){
  var pf=CRUISE_PROFILES.filter(function(q){return q.id===id;})[0],c=cruise[id],pl=m===null?null:cruisePlan(m,id);
  if(c.kn===null||c.lh===null)miss=true;
  bd.appendChild(wpH('div',{class:'usec'},[wpH('div',{class:'ut',text:pf.name}),
   row('Velocità',c.kn===null?'Non impostata':Math.round(c.kn*KN_MS*us[2])+' '+us[3]),
   row('Tempo previsto',c.kn===null||m===null?'—':wpFmtHm(m/(c.kn*KN_MS))),
   row('Consumo previsto',pl?'≈ '+fuelAmt(pl.liters):'—'),
   row('Con riserva +'+Math.round(IT_RIS*100)+'%',pl?'≈ '+fuelAmt(pl.liters*(1+IT_RIS)):'—')]));
 });
 return miss;
}
// null = archivio presente ma illeggibile: in quel caso non si sovrascrive
function itAll(){
 var t=lsGet(IT_KEY);if(!t)return [];
 try{var a=JSON.parse(t);return Array.isArray(a)?a.filter(function(i){return i&&i.id&&i.start&&Array.isArray(i.stops);}):null;}catch(e){return null;}
}
function itWrite(a){
 if(lsSet(IT_KEY,JSON.stringify(a)))return true;
 wpToast('Non riesco a salvare l’itinerario (spazio pieno o salvataggio bloccato).');return false;
}
function itWp(s){
 if(typeof s==='string')return wpGet(s);
 if(s&&s.id&&isFinite(s.lat)&&isFinite(s.lon)){itPt[s.id]=s;return s;}
}
// scelta sulla mappa: la finestra si nasconde (il tasto indietro annulla), si sposta la mappa sotto il mirino e si conferma
var itPicking=null;
function itPick(label,done){
 itPickEnd(false,true);
 var bar=wpH('div',{id:'itpick'},[wpH('div',{text:label+': sposta la mappa sotto il mirino'}),wpH('div',{},[
  clBtn('Annulla',function(){itPickEnd(false);},'',false,'background:#6b7c85;margin-right:8px'),
  clBtn('Usa questo punto',function(){itPickEnd(true);},'')])]);
 itPicking={bar:bar,done:done,draft:itDraft,follow:gps.follow};
 gps.follow=false;gpsUI();
 wpP.style.display='none';
 document.body.className='pick';
 map.getContainer().appendChild(bar);L.DomEvent.disableClickPropagation(bar);
 map.closePopup();if(typeof segDisegna==='function')segDisegna(); // durante la scelta: restano solo porti e aree protette
 itDraw();
 if(typeof xhWake==='function')xhWake();
}
function itPickEnd(ok,quiet){
 var p=itPicking;if(!p)return;
 itPicking=null;
 map.getContainer().removeChild(p.bar);document.body.className='';
 if(typeof segDisegna==='function')segDisegna();
 gps.follow=p.follow;gpsUI();
 if(quiet)return;
 itDraft=p.draft;
 if(ok){var c=map.getCenter(),q=p.porto,nome=q&&map.project([q[1],q[2]]).distanceTo(map.project(c))<=8?q[3]:'';p.done({lat:c.lat,lng:c.lng,name:nome});}
 map.closePopup();itPlan();
}
// rimandato di un giro: prima deve finire la chiusura normale della finestra, poi si riapre la pianificazione
window.addEventListener('popstate',function(){if(itPicking)setTimeout(function(){itPickEnd(false);},0);});
// --- Percorso sulla mappa: linea, partenza «P» e arrivo su bandiera a scacchi, tappe numerate, e annullamento.
// Si vede mentre si sceglie un punto e durante la navigazione.
var itLayer=[],itR=null;
function itFlagSvg(label,mirror){
 var x0=mirror?9:5,px=mirror?39:5,sq='',i,j;
 for(i=0;i<5;i++)for(j=0;j<4;j++)if((i+j)%2===0)sq+='M'+(x0+i*6)+' '+(3+j*6)+'h6v6h-6z';
 return '<svg width="44" height="44" viewBox="0 0 44 44"><path d="M'+px+' 42V3" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M'+px+' 42V3" stroke="#000" stroke-width="2" stroke-linecap="round"/><rect x="'+x0+'" y="3" width="30" height="24" fill="#fff" stroke="#000" stroke-width="1.5"/><path d="'+sq+'" fill="#000"/><circle cx="'+(x0+15)+'" cy="15" r="7.5" fill="#dc2626" stroke="#fff" stroke-width="1.5"/><text x="'+(x0+15)+'" y="19" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">'+label+'</text></svg>';
}
function itNumSvg(n){return '<svg width="36" height="36" viewBox="0 0 36 36"><circle cx="18" cy="18" r="13" fill="#facc15" stroke="#000" stroke-width="2"/><text x="18" y="23" text-anchor="middle" font-size="15" font-weight="700" fill="#000">'+n+'</text></svg>';}
function itMark(ll,svg,at,size){
 size=size||36;
 var ic=L.divIcon({className:'wpic',iconSize:[size,size],iconAnchor:at,html:'<div class="wpi" style="width:'+size+'px;height:'+size+'px;transform-origin:'+at[0]+'px '+at[1]+'px">'+svg+'</div>'});
 itLayer.push(L.marker(ll,{pane:'wp',icon:ic,keyboard:false,interactive:false}).addTo(map));
}
// tratta da fare: rossa con bordo nero sottile; tratta percorsa: rossa trasparente, senza bordo
function itLine(a,b,passed){
 if(!itR){var p=map.createPane('itl');p.style.zIndex=640;itR=L.svg({pane:'itl'}).addTo(map);}
 function line(color,weight,opacity){itLayer.push(L.polyline([a,b],{renderer:itR,interactive:false,color:color,weight:weight,opacity:opacity,lineCap:'round'}).addTo(map));}
 if(passed)line('#dc2626',4,.35);else{line('#000',6,1);line('#dc2626',4,1);}
}
// durante la navigazione si vede il percorso che si sta seguendo; mentre si sceglie un punto, quello che si sta preparando
function itDraw(){
 itLayer.forEach(function(m){map.removeLayer(m);});itLayer=[];
 var run=itRun&&!itPicking?itRun:null,v=run?run.view:(itPicking?itDraft:null);
 if(v){
  var a=v.p0||itPoint(v.start),prev=a?[a.lat,a.lng]:null,legs=[],marks=[];
  v.stops.forEach(function(p,k){
   var w=itWp(p);if(!w)return;
   var cur=[w.lat,w.lon],last=k===v.stops.length-1,home=last&&a&&wpDist(a,{lat:w.lat,lng:w.lon})<30;
   if(prev)legs.push([prev,cur,!!run&&(k<run.i||!!run.done)]);
   // se l’arrivo coincide con la partenza la sua bandiera va dall’altra parte
   marks.push(last?[cur,itFlagSvg(k+1,home),home?[39,42]:[5,42],44]:[cur,itNumSvg(k+1),[18,18]]);
   prev=cur;
  });
  legs.sort(function(x,y){return y[2]-x[2];}).forEach(function(l){itLine(l[0],l[1],l[2]);});
  marks.forEach(function(m){itMark(m[0],m[1],m[2],m[3]);});
  if(a)itMark([a.lat,a.lng],itFlagSvg('P',false),[5,42],44);
 }
 itx.style.display=itRun&&!itPicking?'block':'none';
}
// cerchietto numerato da usare anche nel menu delle tappe
function itCircle(n){return n<=20?String.fromCharCode(0x245F+n):n<=35?String.fromCharCode(0x323C+n):'('+n+')';}
function itCopy(name,lat,lon){return {id:'pt'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:name,lat:lat,lon:lon};}
function itAddOptions(d){
 var o=[['','+ Aggiungi tappa…'],['m','Scegli su mappa']];
 if(gps.last)o.push(['me','La mia posizione (adesso)']);
 if(d.start.t!=='gps'&&itPoint(d.start))o.push(['p',String.fromCharCode(0x24C5)+' Partenza']);
 d.stops.forEach(function(p,k){var w=itWp(p);if(w)o.push(['s:'+k,itCircle(k+1)+' '+w.name]);});
 return o;
}
function itAdd(v){
 var d=itDraft,p;
 if(v==='m'){itPick('Nuova tappa',function(c){itDraft.stops.push(itNewPoint(c));});return;}
 if(v==='me')p=itCopy('Mia posizione',gps.last.lat,gps.last.lng);
 else if(v==='p'){var a=itPoint(d.start);p=d.start.t==='w'?d.start.id:itCopy('Partenza',a.lat,a.lng);}
 else if(v.indexOf('s:')===0){p=d.stops[+v.slice(2)];
  if(+v.slice(2)===d.stops.length-1){wpToast('È già l’ultima tappa.');itPlan();return;}
  if(typeof p!=='string')p=itCopy(p.name,p.lat,p.lon);}
 else p=v.slice(2);
 d.stops.push(p);itPlan();
}
// chiusura della finestra con un itinerario preparato e non avviato: si chiede che cosa farne
var itInPanel=false,itAsking=false;
function itContent(){return itDraft&&(itDraft.stops.length||itDraft.start.t!=='gps');}
function itIsRunning(){return !!(itRun&&itDraft&&JSON.stringify([itRun.view.start,itRun.view.stops])===JSON.stringify([itDraft.start,itDraft.stops]));}
function itDiscard(){itDraft=null;itDraw();wpCloseP();}
function itCloseAsk(){
 if(itAsking){itPlan();return true;}
 if(!itContent()||itIsRunning())return false;
 var d=itDraft,a=itAll()||[],saved=a.some(function(x){return x.id===d.id&&JSON.stringify([x.name,x.start,x.stops])===JSON.stringify([d.name,d.start,d.stops]);});
 var bd=wpFrame('Itinerario');itInPanel=true;itAsking=true;
 function add(t,fn,cls,dis,bg){bd.appendChild(wpH('div',{style:'margin-top:10px'},[clBtn(t,fn,cls,dis,'width:100%;min-height:46px'+(bg?';background:'+bg:''))]));}
 bd.appendChild(wpH('p',{text:'Che cosa vuoi fare con questo itinerario?'}));
 add('Salva e chiudi',function(){if(itSave(true)){vibra('corta');itDiscard();}},'',!d.stops.length);
 add('Percorri',function(){itStart(d.stops);},'',!d.stops.length);
 add('Cancella itinerario',function(){
  if(saved){itDiscard();wpToast('Chiuso. Resta salvato in Itinerari.');return;}
  askConfirm('Cancellare l’itinerario?','Non è salvato: andrà perso.','Sì, cancella',function(){vibra('lunga');itDiscard();wpToast('Itinerario cancellato.');});
 },'wpd');
 add('Torna alla pianificazione',itPlan,'',false,'#6b7c85');
 if(saved)bd.appendChild(wpH('p',{class:'uex',text:'È già salvato: «Cancella itinerario» lo chiude soltanto, resta in Itinerari.'}));
 if(!d.stops.length)bd.appendChild(wpH('p',{class:'uex',text:'Aggiungi almeno una tappa per salvarlo o percorrerlo.'}));
 return true;
}
window.addEventListener('popstate',function(){if(itInPanel&&wpOpen)setTimeout(itCloseAsk,0);});

// annullare chiede conferma a schermo intero (pulsanti grandi e distanziati), per non perdere il percorso per sbaglio
function itArmBtn(cls,style,fn){
 var b=wpH('button',{type:'button',class:cls,text:'✕ Annulla itinerario'});
 if(style)b.setAttribute('style',style);
 b.addEventListener('click',function(){askConfirm('Annullare l’itinerario?','Il percorso in corso e i punti temporanei andranno persi. Gli itinerari già salvati restano in Itinerari.','Sì, annulla',fn);});
 return b;
}
// ferma la navigazione dell’itinerario e toglie i punti temporanei; gli itinerari salvati non si toccano
function itCancel(){
 itPickEnd(false,true);
 if(itRun&&gps.goto===itRun.ids[itRun.i]){gps.goto=null;gps.arrived=false;wpGoUpdate();}
 itRun=null;itDraft=null;itDraw();
 if(gps.c)gpsRender();
 wpToast('Itinerario annullato. Quelli salvati restano in Itinerari.');
}
var itx=itArmBtn('','',itCancel);itx.id='itx';map.getContainer().appendChild(itx);L.DomEvent.disableClickPropagation(itx);
function itNewPoint(c){
 var m=0;itDraft.stops.forEach(function(s){var r=typeof s==='object'&&/^Punto mappa (\d+)$/.exec(s.name||'');if(r)m=Math.max(m,+r[1]);});
 return {id:'pt'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:c.name||'Punto mappa '+(m+1),lat:c.lat,lon:c.lng};
}
function itPoint(st){
 if(st.t==='gps')return gps.last?{lat:gps.last.lat,lng:gps.last.lng}:null;
 if(st.t==='c')return {lat:st.lat,lng:st.lon};
 var w=wpGet(st.id);return w?{lat:w.lat,lng:w.lon}:null;
}
// distanze in linea retta: una per tratta, null se manca il punto di partenza
function itLegs(it){
 var prev=itPoint(it.start),legs=[],tot=prev?0:null;
 it.stops.forEach(function(s){
  var w=itWp(s);if(!w)return;
  var p={lat:w.lat,lng:w.lon},d=prev?wpDist(prev,p):null;
  legs.push(d);if(tot!==null)tot+=d;prev=p;
 });
 return {legs:legs,tot:tot};
}
// copia di lavoro: le modifiche restano qui finché non si tocca «Salva»
function itOpen(it){
 var stops=it.stops.filter(function(s){return !!itWp(s);}),gone=it.stops.length-stops.length,start={t:'gps'};
 if(it.start.t==='c')start={t:'c',lat:it.start.lat,lon:it.start.lon};
 else if(it.start.t==='w'){if(wpGet(it.start.id))start={t:'w',id:it.start.id};else gone++;}
 itDraft={id:it.id||null,name:it.name||'',start:start,stops:stops,gone:gone};
 itPlan();
}
function itNew(stops){itOpen({name:'',start:{t:'gps'},stops:stops||[]});}
function itSave(quiet){
 var a=itAll(),d=itDraft;
 if(!a){wpToast('Archivio itinerari non leggibile: non lo sovrascrivo.');return;}
 if(!d.stops.length){wpToast('Aggiungi almeno una tappa.');return;}
 if(!d.id)d.id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
 var name=d.name.trim()||('Itinerario '+(a.length+1)),it={id:d.id,name:name,start:d.start,stops:d.stops.slice()},i,found=false;
 for(i=0;i<a.length;i++)if(a[i].id===d.id){a[i]=it;found=true;}
 if(!found)a.push(it);
 if(!itWrite(a))return;
 d.name=name;d.gone=0;wpToast('Itinerario salvato: '+escHtml(name));
 if(quiet!==true)itPlan();
 return true;
}
function itPlan(){
 var sc=itDraft.shown?clScroll():0,d=itDraft,bd=wpFrame('Pianificazione viaggio'),r=itLegs(d),names=wp.map(function(w){return ['w:'+w.id,w.name];});
 d.shown=true;itInPanel=true;
 function row(l,v){return wpH('div',{class:'npl'},[wpH('span',{text:l}),wpH('b',{text:v})]);}
 function note(t){bd.appendChild(wpH('p',{class:'uex',text:t}));}
 if(d.gone)note('⚠️ '+d.gone+' punto/i di questo itinerario non esistono più (waypoint eliminati) e sono stati tolti.');
 var nm=wpH('input',{type:'text',maxlength:'40',value:d.name,placeholder:'Nome dell’itinerario'});
 nm.addEventListener('input',function(){d.name=nm.value;});
 bd.appendChild(nm);
 bd.appendChild(wpH('h2',{text:'Partenza'}));
 bd.appendChild(selectRow([['gps','La mia posizione (GPS)']].concat(d.start.t==='c'?[['c','Punto scelto sulla mappa']]:[],[['m','Scegli su mappa']],names),d.start.t==='w'?'w:'+d.start.id:d.start.t,function(v){
  if(v==='m'){itPick('Partenza',function(c){itDraft.start={t:'c',lat:c.lat,lon:c.lng};});return;}
  if(v.indexOf('w:')===0)d.start={t:'w',id:v.slice(2)};
  else d.start={t:'gps'};
  itPlan();
 },'Partenza'));
 bd.appendChild(wpH('h2',{text:'Tappe'}));
 d.stops.forEach(function(s,i){
  function move(dir){var j=i+dir,t=d.stops[i];d.stops[i]=d.stops[j];d.stops[j]=t;itPlan();}
  bd.appendChild(wpH('div',{class:'wprow'},[wpH('b',{text:(i+1)+'. '+itWp(s).name}),
   wpH('small',{text:'Tratta: '+(r.legs[i]===null?'—':wpFmtDist(r.legs[i]))}),
   wpH('div',{class:'bt'},[clBtn('↑ Su',function(){move(-1);},'',i===0),clBtn('↓ Giù',function(){move(1);},'',i===d.stops.length-1),
    clBtn('Togli',function(){d.stops.splice(i,1);itPlan();},'wpd')])]));
 });
 if(d.stops.length<IT_MAX)bd.appendChild(selectRow(itAddOptions(d).concat(names),'',function(v){if(v)itAdd(v);},'Aggiungi tappa'));
 if(d.stops.length){
  bd.appendChild(wpH('div',{class:'usec'},[row('Distanza totale',r.tot===null?'—':wpFmtDist(r.tot))]));
  if(r.tot===null)note('Manca il segnale GPS: scegli un’altra partenza per vedere prima tratta, totale e stime.');
  var miss=itProfiles(bd,r.tot);
  note('⚠️ Distanze in linea retta: una tratta può attraversare terra, secche o divieti. Controlla sulla carta.');
  note('Stima teorica dai consumi e dalle velocità che hai inserito: vento, mare e corrente non sono considerati.');
  if(miss)note('Per completare le stime imposta velocità e consumi barca in Impostazioni.');
  note('La navigazione parte dalla tua posizione verso la tappa 1 e passa alla successiva a meno di 25 m.');
 }
 var grey='background:#6b7c85;margin-right:8px';
 bd.appendChild(wpH('div',{style:'margin-top:14px'},[
  clBtn('Itinerari',itList,'',false,grey),
  clBtn('Salva',function(){if(itSave())vibra('corta');},'',!d.stops.length,'margin-right:8px'),
  clBtn('Inizia navigazione',function(){itStart(d.stops);},'',!d.stops.length)
 ]));
 if(d.stops.length||d.start.t==='c'||itRun)bd.appendChild(wpH('div',{},[itArmBtn('wpd','margin-top:10px',function(){itCancel();wpCloseP();})]));
 itDraw();
 bd.scrollTop=sc;
}
function itList(){
 var a=itAll(),bd=wpFrame('Itinerari'+(a?' ('+a.length+')':''));
 itInPanel=true;
 bd.appendChild(clBtn('Nuovo itinerario',function(){itNew([]);},''));
 if(itDraft&&itDraft.stops.length)bd.appendChild(clBtn('Riprendi itinerario',function(){itOpen(itDraft);},'',false,'margin-left:8px'));
 if(!a){bd.appendChild(wpH('p',{class:'uex',text:'⚠️ Archivio itinerari non leggibile.'}));return;}
 if(!a.length)bd.appendChild(wpH('p',{class:'uex',text:'Nessun itinerario salvato.'}));
 a.forEach(function(it){
  var r=itLegs(it),n=r.legs.length;
  bd.appendChild(wpH('div',{class:'wprow'},[wpH('b',{text:it.name}),
   wpH('small',{text:n+(n===1?' tappa':' tappe')+(r.tot===null||!n?'':' · '+wpFmtDist(r.tot))}),
   wpH('div',{class:'bt'},[clBtn('Apri',function(){itOpen(it);},''),
    clArm('Elimina',function(){var l=itAll();if(l&&itWrite(l.filter(function(x){return x.id!==it.id;}))){vibra('lunga');itList();}})])]));
 });
}
function itStart(stops){
 var ids=stops.map(itWp).filter(Boolean).map(function(w){return w.id;});if(!ids.length)return;
 var view={start:itDraft?itDraft.start:{t:'gps'},stops:stops.filter(function(p){return !!itWp(p);})};
 if(view.start.t==='gps'&&gps.last)view.p0={lat:gps.last.lat,lng:gps.last.lng};
 itRun=null;wpGo(ids[0]);itRun={ids:ids,i:0,view:view};
 itDraw();
 if(gps.c)gpsRender();
}
// chiamata da wpNavRender: chiude il giro se la navigazione è stata annullata; a meno di 25 m passa alla tappa successiva
function itStep(){
 if(gps.goto!==itRun.ids[itRun.i]){itRun=null;itDraw();return;}
 var w=wpGet(gps.goto);
 if(!w||!gps.last||!gps.c||gps.watch===null)return;
 var v=itRun.view,me={lat:gps.last.lat,lng:gps.last.lng};
 if(v.start.t==='gps'&&!v.p0){v.p0=me;itDraw();}
 if(wpDist(me,{lat:w.lat,lng:w.lon})>=25||gps.c.accuracy>50)return;
 if(itRun.i<itRun.ids.length-1)itNext('Arrivato a '+w.name+'. ');
 else if(!itRun.done){itRun.done=true;itDraw();}
}
function itNext(msg){
 var j=itRun.i+1;
 while(j<itRun.ids.length&&!wpGet(itRun.ids[j]))j++;
 if(j>=itRun.ids.length)return;
 itRun.i=j;gps.goto=itRun.ids[j];gps.arrived=false;wpGoUpdate();itDraw();
 if(msg)vibra('due'); // «Salta» non è un arrivo
 wpToast(escHtml(msg+'Ora verso '+wpGet(gps.goto).name+' (tappa '+(j+1)+' di '+itRun.ids.length+').'),null,8000);
}
function itBadge(){
 var n=itRun.ids.length;
 return '<span class="nvc" aria-label="Tappa '+(itRun.i+1)+' di '+n+'">'+(itRun.i+1)+'/'+n+'</span>'+(itRun.i<n-1?'<span data-n="1" class="gpsx" role="button">Salta ›</span>':'');
}
L.DomEvent.on(gpsNav,'click',function(ev){
 var t=ev&&ev.target;if(!itRun||!t||!t.getAttribute||!t.getAttribute('data-n'))return;
 if(ev.stopPropagation)ev.stopPropagation(); // «Salta» ridisegna il riquadro: il tocco non deve arrivare alla mappa
 itNext('');if(gps.c)gpsRender();
});

function wpXe(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c];});}
function wpGpx(){
 var x='<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="SEAQUEST" xmlns="http://www.topografix.com/GPX/1/1">\n';
 wp.forEach(function(w){x+='<wpt lat="'+w.lat.toFixed(6)+'" lon="'+w.lon.toFixed(6)+'">\n <time>'+new Date(w.t||Date.now()).toISOString()+'</time>\n <name>'+wpXe(w.name)+'</name>\n'+(w.note?' <desc>'+wpXe(w.note)+'</desc>\n':'')+' <sym>'+wpXe(w.icon||'flag')+'</sym>\n</wpt>\n';});
 return x+'</gpx>\n';
}
function wpXtag(b,t){
 var m=new RegExp('<'+t+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+t+'>','i').exec(b);if(!m)return '';
 var c=/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(m[1]);if(c)return c[1].trim();
 return m[1].replace(/<[^>]*>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&').trim();
}
function wpParseGpx(txt){
 var out=[],re=/<wpt\b([^>]*?)(\/>|>([\s\S]*?)<\/wpt>)/gi,m;
 while((m=re.exec(txt))){
  var la=/\blat\s*=\s*["']([^"']+)["']/i.exec(m[1]),lo=/\blon\s*=\s*["']([^"']+)["']/i.exec(m[1]);if(!la||!lo)continue;
  var lat=parseFloat(la[1]),lon=parseFloat(lo[1]);if(!isFinite(lat)||!isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)continue;
  var b=m[3]||'',tm=wpXtag(b,'time'),t=tm?Date.parse(tm):NaN;
  out.push({name:wpXtag(b,'name'),note:wpXtag(b,'desc')||wpXtag(b,'cmt'),lat:lat,lon:lon,t:isFinite(t)?t:Date.now(),icon:wpIconFrom(wpXtag(b,'sym'))});
 }
 return out;
}
function wpParseAny(txt){
 var s=String(txt).replace(/^\uFEFF/,'').trim();
 if(s.charAt(0)==='<')return wpParseGpx(s);
 if(s.charAt(0)==='['||s.charAt(0)==='{'){
  var j=JSON.parse(s);if(!Array.isArray(j))j=j.waypoints||j.points||[];
  return j.filter(function(n){return n&&isFinite(n.lat)&&isFinite(n.lon)&&Math.abs(n.lat)<=90&&Math.abs(n.lon)<=180;}).map(function(n){return {name:String(n.name||''),note:String(n.note||n.desc||''),lat:+n.lat,lon:+n.lon,t:isFinite(n.t)?+n.t:Date.now(),icon:wpIconFrom(n.icon)};});
 }
 return [];
}
function wpImport(list){
 var add=0,skip=0,cap=0;
 list.forEach(function(n){
  var nm=String(n.name||'').slice(0,80),dup=wp.some(function(w){return Math.abs(w.lat-n.lat)<1e-5&&Math.abs(w.lon-n.lon)<1e-5&&(!nm||nm===w.name);});
  if(dup){skip++;return;}
  if(wp.length>=2000){cap++;return;}
  var w=wpNew(n.lat,n.lon,'import',nm,String(n.note||'').slice(0,500),n.t);w.icon=n.icon||'flag';wp.push(w);wpDraw(w);add++;
 });
 wpSave();return {add:add,skip:skip,cap:cap};
}
