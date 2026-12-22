// consumi: velocità di crociera (nodi) e consumo a quella velocità (litri/ora); vuoti finché l'utente non li imposta
// Profili di crociera (dati canonici: nodi e litri/ora, indipendenti dalle unità mostrate).
// Salvati in 'isobate_cruise' come {v:2,fast:{kn,lh},slow:{kn,lh}}. Le funzioni di pianificazione future
// usano cruiseProfiles() (profili completi) e cruisePlan(metri,id) (tempo, litri, litri per miglio).
var KN_MS=0.514444,GAL_L=3.785411784;
var CRUISE_PROFILES=[{id:'fast',name:'Crociera veloce',short:'veloce'},{id:'slow',name:'Crociera lenta',short:'lenta'}];
var cruise={fast:{kn:null,lh:null},slow:{kn:null,lh:null}};
function cruiseClean(o,dst){if(o&&typeof o==='object'){if(typeof o.kn==='number'&&o.kn>0&&o.kn<=100)dst.kn=o.kn;if(typeof o.lh==='number'&&o.lh>0&&o.lh<=2000)dst.lh=o.lh;}}
function cruiseSave(){lsSet('isobate_cruise',JSON.stringify({v:2,fast:cruise.fast,slow:cruise.slow}));}
try{var cj=JSON.parse(lsGet('isobate_cruise')||'null');if(cj&&typeof cj==='object'){if(cj.v===2||cj.fast||cj.slow){cruiseClean(cj.fast,cruise.fast);cruiseClean(cj.slow,cruise.slow);}else{cruiseClean(cj,cruise.fast);cruiseSave();}}}catch(e){}
function cruiseOk(p){return p.kn!==null&&p.lh!==null;}
function cruiseProfiles(){return CRUISE_PROFILES.filter(function(pf){return cruiseOk(cruise[pf.id]);}).map(function(pf){var p=cruise[pf.id];return {id:pf.id,name:pf.name,short:pf.short,kn:p.kn,lh:p.lh};});}
function cruisePlan(m,id){var p=cruise[id];if(!p||!cruiseOk(p)||!(m>=0))return null;var ms=p.kn*KN_MS,sec=m/ms,h=sec/3600;return {id:id,kn:p.kn,ms:ms,lh:p.lh,sec:sec,hours:h,liters:h*p.lh,lPerNm:p.lh/p.kn};}
function fuelAmt(l){var g=units.fuel==='gal',x=g?l/GAL_L:l,r=Math.round(x*10)/10;return (r<10?r.toFixed(1):String(Math.round(x))).replace('.',',')+(g?' gal':' L');}
function cruiseLiters(m,id){var pl=cruisePlan(m,id);return pl?pl.liters:null;}
function cruiseNearest(list,x){var b=list[0],bd=Infinity;list.forEach(function(v){var dd=Math.abs(v-x);if(dd<bd){bd=dd;b=v;}});return b;}
function cruiseSpeedList(){var u=units.speed,a=[],i;if(u==='kmh'){for(i=4;i<=74;i+=2)a.push(i);}else if(u==='mph'){for(i=2;i<=46;i++)a.push(i);}else{for(i=2;i<=40;i++)a.push(i);}return a;}
function cruiseFuelList(){var a=[],i;if(units.fuel==='gal'){for(i=0.5;i<=10;i+=0.5)a.push(i);for(i=11;i<=30;i++)a.push(i);for(i=32;i<=80;i+=2)a.push(i);}else{for(i=1;i<=40;i++)a.push(i);for(i=45;i<=100;i+=5)a.push(i);for(i=110;i<=300;i+=10)a.push(i);}return a;}
function unitSpeed(){return UNITS_SPEED.filter(function(u){return u[0]===units.speed;})[0]||UNITS_SPEED[0];}
function depthFmt(d){
 var u=units.depth,k=u==='ft'?3.28084:(u==='fm'?0.546807:1),l=u==='ft'?' ft':(u==='fm'?' fm':' m');
 return d<5?('<'+Math.round(5*k)+l):(Math.round(d*k)+l);
}
function tempFmt(c){return units.temp==='f'?Math.round(c*1.8+32)+' °F':Math.round(c)+' °C';}
function coordPart(v,pos,neg,cf){
 var h=v<0?neg:pos,a=Math.abs(v),t,d,r,m;
 if(cf==='dms'){t=Math.round(a*36000);d=Math.floor(t/36000);r=t-d*36000;m=Math.floor(r/600);r-=m*600;return d+'°'+pad2(m)+'′'+pad2(Math.floor(r/10))+'.'+(r%10)+'″ '+h;}
 if(cf==='ddm'){t=Math.round(a*60000);d=Math.floor(t/60000);r=t-d*60000;m=Math.floor(r/1000);return d+'°'+pad2(m)+'.'+('00'+(r-m*1000)).slice(-3)+'′ '+h;}
 return a.toFixed(5)+'° '+h;
}
function coordFmt(lat,lon,sep){var cf=units.coord;return coordPart(lat,'N','S',cf)+(sep||' · ')+coordPart(lon,'E','W',cf);}
function windFmt(ms){var u=UNITS_SPEED.filter(function(x){return x[0]===units.wind;})[0]||UNITS_SPEED[0];return (ms*u[2]).toFixed(1).replace('.',',')+' '+u[3];}
function estFmt(d){var t=depthFmt(d);return (t.charAt(0)==='<'?'':'≈ ')+t;}
var UPANEL=[
 ['Velocità','speed',UNITS_SPEED,function(){return trkFmtSpd(5);}],
 ['Distanza','dist',UNITS_DIST,function(){return wpFmtDist(5000);}],
 ['Profondità','depth',UNITS_DEPTH,function(){return depthFmt(25);}],
 ['Velocità del vento','wind',UNITS_SPEED,function(){return windFmt(8);}],
 ['Temperatura','temp',UNITS_TEMP,function(){return tempFmt(22);}],
 ['Coordinate','coord',UNITS_COORD,function(){return coordFmt(40.2123,12.6045);}]
];
function selectRow(items,cur,pick,label,style){
 var sl=wpH('select',{'aria-label':label||'',style:style||'width:100%'},items.map(function(o){return wpH('option',{value:String(o[0]),text:o[1]});}));
 sl.value=String(cur);
 sl.addEventListener('change',function(){pick(sl.value);});
 return sl;
}
function chipRow(items,cur,pick,cls,label){
 var seg=wpH('div',{class:'chips'+(cls?' '+cls:''),role:'group','aria-label':label||''}),btns={};
 function mark(v){for(var k in btns)btns[k].className=(k===String(v))?'sel':'';}
 items.forEach(function(o){
  var b=wpH('button',{type:'button',class:String(o[0])===String(cur)?'sel':''});
  if(o[2])b.innerHTML=o[2];else b.textContent=o[1];
  b.addEventListener('click',function(){mark(o[0]);vibra('media');pick(o[0]);});
  btns[String(o[0])]=b;seg.appendChild(b);
 });
 seg.mark=mark;return seg;
}
var UEX={dist:'5 km',depth:'25 m',speed:'5 m/s',temp:'22 °C',wind:'8 m/s'};
function unitsFuelArea(bd){
 var sec=wpH('div',{class:'usec'}),box=wpH('div',null),ex=wpH('div',{class:'uex'});
 function cex(){var parts=cruiseProfiles().map(function(p){return p.short+' ≈ '+fuelAmt(cruiseLiters(18520,p.id));});ex.textContent='Esempio: '+wpFmtDist(18520)+' → '+(parts.length?parts.join(' · '):'imposta velocità e consumo');}
 function redo(){cex();if(gps.c)gpsRender();}
 function fill(){
  box.innerHTML='';
  var us=unitSpeed(),sl=cruiseSpeedList(),fl=cruiseFuelList(),gal=units.fuel==='gal',fu=gal?'gal/h':'L/h';
  CRUISE_PROFILES.forEach(function(pf){
   var c=cruise[pf.id];
   box.appendChild(wpH('div',{class:'ut',style:'margin-top:12px',text:pf.name}));
   box.appendChild(wpH('div',{class:'uex',style:'margin:4px 0 2px',text:'Velocità'}));
   box.appendChild(selectRow([['','Non impostata']].concat(sl.map(function(n){return [n,n+' '+us[3]];})),c.kn===null?'':cruiseNearest(sl,c.kn*KN_MS*us[2]),function(v){
    c.kn=(v===''||!isFinite(+v))?null:Math.round(+v/us[2]/KN_MS*1000)/1000;cruiseSave();redo();
   },pf.name+': velocità'));
   box.appendChild(wpH('div',{class:'uex',style:'margin:6px 0 2px',text:'Consumo'}));
   box.appendChild(selectRow([['','Non impostato']].concat(fl.map(function(n){return [n,String(n).replace('.',',')+' '+fu];})),c.lh===null?'':cruiseNearest(fl,gal?c.lh/GAL_L:c.lh),function(v){
    c.lh=(v===''||!isFinite(+v))?null:Math.round((gal?+v*GAL_L:+v)*1000)/1000;cruiseSave();redo();
   },pf.name+': consumo'));
  });
 }
 sec.appendChild(wpH('div',{class:'ut',text:'Consumi barca'}));
 sec.appendChild(wpH('div',{class:'uex',style:'margin:0 0 6px',text:'Serve a stimare il carburante quando usi «Vai» su un waypoint. Imposta due profili, crociera veloce e crociera lenta: per ciascuno la velocità a cui navighi e quanto consumi a quella velocità.'}));
 sec.appendChild(chipRow(UNITS_FUEL.map(function(o){return [o[0],o[1]];}),units.fuel,function(id){units.fuel=id;unitsSave();fill();redo();},'','Unità dei consumi'));
 sec.appendChild(box);sec.appendChild(ex);fill();cex();bd.appendChild(sec);
 return function(){fill();cex();};
}
function unitsPanel(){
 var bd=wpFrame('Unità di misura'),fuelRef=null;subBack(bd,settingsPanel);
 bd.appendChild(wpH('p',{style:'margin:0 0 10px;color:#456;font-size:calc(13px*var(--fs))',text:'Tocca l’unità che preferisci: vale subito in tutta l’app. Sotto ogni scelta vedi un esempio.'}));
 UPANEL.forEach(function(sp){
  var sec=wpH('div',{class:'usec'}),ex=wpH('div',{class:'uex'});
  function show(){ex.textContent='Esempio: '+(UEX[sp[1]]?UEX[sp[1]]+' → ':'')+sp[3]();}
  var seg=chipRow(sp[2].map(function(o){return [o[0],o[1]];}),units[sp[1]],function(id){units[sp[1]]=id;unitsSave();gpsRedo();if(gps.c)gpsRender();updXh();show();if(fuelRef)fuelRef();},'',sp[0]);
  sec.appendChild(wpH('div',{class:'ut',text:sp[0]}));sec.appendChild(seg);sec.appendChild(ex);show();bd.appendChild(sec);
 });
 fuelRef=unitsFuelArea(bd);
 bd.appendChild(wpH('small',{style:'display:block;margin-top:4px;color:#456',text:'Le isobate disegnate sulla mappa restano sempre in m. Temperatura e vento sono già salvati: serviranno quando arriveranno queste funzioni.'}));
}

// --- Impostazioni: dimensione del testo ---
var FS_LEVELS=[['1','Piccolo',0.75,13],['2','Normale',1,18],['3','Grande',1.4,26]];
var fsLevel='2';
try{var fsq=lsGet('isobate_fs');if(fsq==='1'||fsq==='2'||fsq==='3')fsLevel=fsq;}catch(e){}
function fsApply(){var f=FS_LEVELS.filter(function(x){return x[0]===fsLevel;})[0];try{document.documentElement.style.setProperty('--fs',String(f[2]));}catch(e){}}
fsApply();
// --- Tasti e distanze (Sviluppatore → «Tasti e distanze»): variabili CSS di styles.css. La dimensione del testo scelta sopra vale anche per i tasti (--bs, mai sotto 44 px).
var uiB=48,uiG=14,uiE=25,uiH=5,uiShow=false;
var TASTI=[
 ['tb','Dimensione dei tasti (il testo «Piccolo» o «Grande» scelto nelle impostazioni li riduce o li ingrandisce, mai sotto 44)',48,40,64,function(){return uiB;},function(v){uiB=v;tastiApply();},'px'],
 ['tg','Spazio tra un tasto e l’altro',14,10,30,function(){return uiG;},function(v){uiG=v;tastiApply();},'px'],
 ['te','Distanza dai bordi dello schermo',25,10,40,function(){return uiE;},function(v){uiE=v;tastiApply();},'px'],
 ['th','Area di tocco in più attorno a ogni tasto (al massimo metà dello spazio tra i tasti)',5,0,12,function(){return uiH;},function(v){uiH=v;tastiApply();},'px']
];
function tastiApply(){try{var r=document.documentElement.style;r.setProperty('--tasto',uiB+'px');r.setProperty('--spazio',uiG+'px');r.setProperty('--margine',uiE+'px');r.setProperty('--area',uiH+'px');document.body.classList.toggle('areetocco',uiShow);}catch(e){}}
function tastiSave(){var o={};TASTI.forEach(function(t){if(t[5]()!==t[2])o[t[0]]=t[5]();});if(uiShow)o.show=1;if(Object.keys(o).length)lsSet('isobate_tasti',JSON.stringify(o));else lsDel('isobate_tasti');}
try{var uij=JSON.parse(lsGet('isobate_tasti')||'null');if(uij&&typeof uij==='object'){TASTI.forEach(function(t){var v=uij[t[0]];if(typeof v==='number'&&isFinite(v)&&v>=t[3]&&v<=t[4])t[6](v);});uiShow=uij.show===1;}}catch(e){}
tastiApply();
function settingsPanel(){
 var bd=wpFrame('Impostazioni');
 navBtn(bd,'Accessibilità',accPanel);
 navBtn(bd,'Unità di misura e consumi barca',unitsPanel);
 var sv=wpH('div',{class:'usec'}),cv=wpH('input',{type:'checkbox',class:'sw'});
 cv.checked=vibOn;
 cv.addEventListener('change',function(){vibOn=cv.checked;lsSet('isobate_vib',vibOn?'1':'0');vibra('media');});
 sv.appendChild(wpH('label',null,[cv,' Vibrazioni']));
 sv.appendChild(wpH('div',{class:'uex',text:'Spegne tutte le vibrazioni, compreso l’avviso di segnale GPS perso.'}));
 bd.appendChild(sv);
}
// Tasti + e − sullo schermo (spenti di serie): stanno nella mappa in basso a destra, sopra «Nord»
var zoomBtns=lsGet('isobate_zoombtn')==='1';
function zoomApply(){try{if(map.zoomControl&&map.zoomControl.setPosition)map.zoomControl.setPosition('bottomright');document.body.classList.toggle('zoomon',zoomBtns);
 // senza href la pressione lunga non mostra l’indirizzo «http…»; il tocco funziona lo stesso
 [].forEach.call(map.zoomControl.getContainer().querySelectorAll('a'),function(a){a.removeAttribute('href');a.setAttribute('tabindex','0');});}catch(e){}}
zoomApply();
function accPanel(){
 var bd=wpFrame('Accessibilità');subBack(bd,settingsPanel);
 navBtn(bd,'Dimensione del testo',fontPanel);
 var sc=wpH('div',{class:'usec'}),cc=wpH('input',{type:'checkbox',class:'sw',disabled:'disabled'});
 sc.appendChild(wpH('label',null,[cc,' Alto contrasto']));
 sc.appendChild(wpH('div',{class:'uex',text:'In arrivo: non ancora disponibile.'}));
 bd.appendChild(sc);
 var sz=wpH('div',{class:'usec'}),cz=wpH('input',{type:'checkbox',class:'sw'});
 cz.checked=zoomBtns;
 cz.addEventListener('change',function(){zoomBtns=cz.checked;lsSet('isobate_zoombtn',zoomBtns?'1':'0');zoomApply();vibra('media');});
 sz.appendChild(wpH('label',null,[cz,' Tasti zoom + e −']));
 sz.appendChild(wpH('div',{class:'uex',text:'Mostra i due tasti sulla mappa, sopra il tasto «Nord».'}));
 bd.appendChild(sz);
}
function fontPanel(){
 var bd=wpFrame('Dimensione del testo');subBack(bd,accPanel);
 bd.appendChild(wpH('p',{style:'margin:0 0 10px;color:#456;font-size:calc(13px*var(--fs))',text:'Tocca la misura che preferisci: cambia subito in tutta l’app.'}));
 var sec=wpH('div',{class:'usec'}),seg=chipRow(FS_LEVELS.map(function(f){return [f[0],f[1],'<span style=\"font-size:'+f[3]+'px;line-height:1.2\">Aa</span><small>'+f[1]+'</small>'];}),fsLevel,function(id){fsLevel=id;lsSet('isobate_fs',fsLevel);fsApply();},'big','Dimensione del testo');
 sec.appendChild(seg);
 sec.appendChild(wpH('div',{class:'uex',text:'«Normale» è la misura di prima: «Piccolo» è più piccolo del 25%, «Grande» più grande del 40%.'}));
 bd.appendChild(sec);
}

// --- Strumenti rapidi: funzioni operative ON/OFF. Per aggiungerne una: una riga in QUICK_TOOLS e leggere quickTools.<id> dove serve ---
var QUICK_TOOLS=[['depthBand','Fascia personalizzata'],['pesca','Isobate pesca']];
var quickTools={depthBand:false,pesca:false},qkBtn=null,qkOpen=false,qkSw={};
try{var qj=JSON.parse(lsGet('isobate_quick')||'null');if(qj)QUICK_TOOLS.forEach(function(q){if(typeof qj[q[0]]==='boolean')quickTools[q[0]]=qj[q[0]];});}catch(e){}
function quickMark(){
 if(!qkBtn)return;
 var c=[];if(qkOpen||QUICK_TOOLS.some(function(q){return quickTools[q[0]];}))c.push('on');if(trkCur)c.push('rec');qkBtn.className=c.join(' ');
 for(var id in qkSw){var on=id==='rec'?!!trkCur:!!quickTools[id];qkSw[id].textContent=on?'ON':'OFF';qkSw[id].className='qksw'+(on?' on':'');}
}
function quickSet(id,on){quickTools[id]=!!on;lsSet('isobate_quick',JSON.stringify(quickTools));quickMark();render();}
function quickCheck(id,text){var cb=wpH('input',{type:'checkbox',class:'sw'});cb.checked=!!quickTools[id];cb.addEventListener('change',function(){vibra('media');quickSet(id,cb.checked);});return wpH('label',{},[cb,' '+text]);}
// --- Fascia personalizzata: evidenzia le zone tra due profondità (stesse soglie delle isobate, da 5 a 5000 m) ---
var BAND_LV=allLevels(5000).filter(function(v){return v>=5&&v<=5000;});
var depthBand={min:10,max:50};
try{var bj=JSON.parse(lsGet('isobate_band')||'null');if(bj&&BAND_LV.indexOf(bj.min)>=0&&BAND_LV.indexOf(bj.max)>=0&&bj.max>bj.min){depthBand.min=bj.min;depthBand.max=bj.max;}}catch(e){}
if(BAND_LV.indexOf(depthBand.min)<0||BAND_LV.indexOf(depthBand.max)<0){depthBand.min=BAND_LV[0];depthBand.max=BAND_LV[BAND_LV.length-1];}
function bandSet(a,b){depthBand.min=a;depthBand.max=b;lsSet('isobate_band',JSON.stringify(depthBand));render();}
function bandPick(which,v){
 var a=depthBand.min,b=depthBand.max,i=BAND_LV.indexOf(v);
 if(which==='min'){a=v;if(b<=a)b=BAND_LV[i+1];}else{b=v;if(a>=b)a=BAND_LV[i-1];}
 bandSet(a,b);
}
function bandPanel(){
 var bd=wpFrame('Fascia personalizzata'),sum=wpH('div',{class:'uex'}),sels={};
 subBack(bd,mapPanel);
 bd.appendChild(wpH('p',{style:'margin:0 0 10px;color:#456;font-size:calc(13px*var(--fs))',text:'Evidenzia le zone comprese tra due profondità. Utile per individuare rapidamente aree interessanti senza leggere tutte le isobate.'}));
 var s0=wpH('div',{class:'usec'});s0.appendChild(quickCheck('depthBand','Attiva fascia personalizzata'));bd.appendChild(s0);
 function sync(){sels.min.value=String(depthBand.min);sels.max.value=String(depthBand.max);sum.textContent='Fascia evidenziata: '+depthBand.min+' – '+depthBand.max+' m (valori in m, come le isobate sulla mappa)';}
 // nel minimo non compare l'ultima soglia, nel massimo non compare la prima: non si possono scegliere
 [['min','Profondità minima',BAND_LV.slice(0,-1)],['max','Profondità massima',BAND_LV.slice(1)]].forEach(function(w){
  var sec=wpH('div',{class:'usec'});
  sels[w[0]]=selectRow(w[2].map(function(v){return [v,v+' m'];}),depthBand[w[0]],function(v){bandPick(w[0],+v);sync();},w[1]);
  sec.appendChild(wpH('div',{class:'ut',text:w[1]}));sec.appendChild(sels[w[0]]);bd.appendChild(sec);
 });
 var s3=wpH('div',{class:'usec'});s3.appendChild(sum);bd.appendChild(s3);sync();
}

