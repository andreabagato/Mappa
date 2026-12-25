// Nell'APK Android il «scarica» con un link non funziona: il file si scrive nella cartella temporanea e si apre il menu Condividi (Drive, File, e-mail…).
function natPlugin(name){
 try{
  var C=window.Capacitor;
  if(!C||typeof C.isNativePlatform!=='function'||!C.isNativePlatform())return null;
  if(typeof C.isPluginAvailable==='function'&&!C.isPluginAvailable(name))return null;
  return (C.Plugins&&C.Plugins[name])||(typeof C.registerPlugin==='function'?C.registerPlugin(name):null)||null;
 }catch(e){return null;}
}
function natSaveShare(n,text){
 var fs=natPlugin('Filesystem'),sh=natPlugin('Share');
 if(!fs||!sh||typeof fs.writeFile!=='function'||typeof sh.share!=='function')return false;
 try{
  fs.writeFile({path:n,data:text,directory:'CACHE',encoding:'utf8'}).then(function(r){
   return sh.share({title:n,dialogTitle:'Salva o condividi «'+n+'»',files:[r.uri]});
  }).then(null,function(e){
   var m=String(e&&e.message?e.message:e);
   if(/cancel/i.test(m))return;
   wpToast('Non riesco ad aprire la condivisione: '+m);
  });
 }catch(e){return false;}
 return true;
}
function natCanSave(){return !!natPlugin('Filesystem');}
// «Salva sul telefono»: scrive il file nella cartella pubblica Documenti/SEAQUEST (Android 11+: l'app può creare i propri file lì, senza permessi)
function natSaveDevice(n,text){vibra('corta');
 var fs=natPlugin('Filesystem');
 if(!fs||typeof fs.writeFile!=='function'){wpToast('Salvataggio nel telefono non disponibile in questa versione.');return false;}
 function ok(){wpToast('Salvato nel telefono: Documenti/SEAQUEST/'+escHtml(n));}
 function ko(e){wpToast('Non riesco a salvare nel telefono: '+escHtml(String(e&&e.message?e.message:e)),null,9000);}
 try{fs.writeFile({path:'SEAQUEST/'+n,data:text,directory:'DOCUMENTS',encoding:'utf8',recursive:true}).then(ok,ko);}catch(e){ko(e);return false;}
 return true;
}
function saveBlobFile(n,text,toastMsg){
 vibra('corta');
 if(natSaveShare(n,text))return;
 var b=new Blob([text],{type:'application/gpx+xml'}),u=URL.createObjectURL(b),a=document.createElement('a');
 a.href=u;a.download=n;document.body.appendChild(a);a.click();
 setTimeout(function(){document.body.removeChild(a);URL.revokeObjectURL(u);},1500);
 wpToast(toastMsg||'File «'+n+'» scaricato nella cartella Download del telefono.');
}
function wpDownload(){
 if(!wp.length){wpToast('Nessun punto da esportare.');return;}
 var d=new Date(),n='seaquest-waypoint-'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'.gpx';
 saveBlobFile(n,wpGpx());lsSet('isobate_lastexp',String(Date.now()));
}
function wpSaveDev(){
 if(!wp.length){wpToast('Nessun punto da esportare.');return;}
 var d=new Date();natSaveDevice('seaquest-waypoint-'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'.gpx',wpGpx());lsSet('isobate_lastexp',String(Date.now()));
}
function wpShare(){
 vibra('corta');
 try{var f=new File([wpGpx()],'seaquest-waypoint.gpx',{type:'application/gpx+xml'});navigator.share({files:[f],title:'Waypoint SEAQUEST'}).then(function(){lsSet('isobate_lastexp',String(Date.now()));}).catch(function(e){if(!e||e.name!=='AbortError')wpDownload();});}catch(e){wpDownload();}
}
function wpCanShare(){try{return !!(navigator.canShare&&navigator.share&&navigator.canShare({files:[new File(['x'],'x.gpx',{type:'application/gpx+xml'})]}));}catch(e){return false;}}

var wpP=document.createElement('div');wpP.id='wpp';document.body.appendChild(wpP);
function wpOpenP(){wpP.style.display='flex';if(!wpOpen){wpOpen=true;try{if(history.state&&history.state.mn)history.replaceState({wp:1},'');else history.pushState({wp:1},'');}catch(e){}}} // se si arriva da un menu, la scheda prende il posto della sua voce nella cronologia
function wpCloseP(fromPop){itInPanel=false;itAsking=false;tideShown=false;wpP.style.display='none';if(wpOpen){wpOpen=false;if(!fromPop){try{if(history.state&&history.state.wp)history.back();}catch(e){}}}}
window.addEventListener('popstate',function(){if(wpOpen)wpCloseP(true);});
var STASH=['g_lines','g_iso','g_bands','g_dev','g_src'];
function stashBack(){var h=document.getElementById('stash');if(!h)return;STASH.forEach(function(id){var e=document.getElementById(id);if(e&&e.parentNode!==h)h.appendChild(e);});}
function stashPut(bd,id){var e=document.getElementById(id);if(e)bd.appendChild(e);}
// pulsante che apre una scheda interna e pulsante per tornare alla scheda che la contiene
function navBtn(bd,label,fn){bd.appendChild(wpH('button',{text:label+' ›',type:'button',style:'width:100%;margin:0 0 8px;text-align:left',on:{click:fn}}));}
function subBack(bd,fn){bd.appendChild(wpH('button',{text:'‹ Indietro',type:'button',style:'margin:0 0 10px;background:#6b7c85',on:{click:fn}}));}
function wpFrame(title){
 itInPanel=false;itAsking=false;tideShown=false;stashBack();wpP.innerHTML='';
 var bd=wpH('div',{class:'bd'});
 wpP.appendChild(wpH('div',{class:'bar'},[wpH('span',{text:title}),wpH('button',{text:'Chiudi',on:{click:function(){if(itInPanel&&itCloseAsk())return;wpCloseP();}}})]));
 wpP.appendChild(bd);wpOpenP();return bd;
}
function wpList(){
 var bd=wpFrame('Waypoint ('+wp.length+')'),me=gps.last?{lat:gps.last.lat,lng:gps.last.lng}:null;
 var inp=wpH('input',{type:'file',style:'display:none'});
 inp.addEventListener('change',function(){
  var f=inp.files&&inp.files[0];if(!f)return;
  if(f.size>5e6){wpToast('File troppo grande per essere un elenco di punti.');return;}
  var r=new FileReader();
  r.onload=function(){try{
   var l=wpParseAny(r.result);
   if(!l.length){wpToast('Nel file non trovo nessun punto (formati accettati: GPX).');return;}
   var x=wpImport(l);wpList();vibra('corta');
   wpToast('Importati '+x.add+' punti'+(x.skip?', '+x.skip+' già presenti':'')+(x.cap?', '+x.cap+' oltre il limite di 2000':'')+'.');
  }catch(e){wpToast('Non riesco a leggere questo file.');}};
  r.onerror=function(){wpToast('Non riesco ad aprire il file.');};
  r.readAsText(f);inp.value='';
 });
 var acts=[wpH('button',{text:'Esporta GPX',on:{click:wpDownload}})];
 if(wpCanShare())acts.push(wpH('button',{text:'Condividi',style:'margin-left:6px',on:{click:wpShare}}));
 if(natCanSave())acts.push(wpH('button',{text:'Salva sul telefono',style:'margin-left:6px',on:{click:wpSaveDev}}));
 acts.push(wpH('button',{text:'Importa',style:'margin-left:6px',on:{click:function(){inp.click();}}}));
 bd.appendChild(wpH('div',null,acts));bd.appendChild(inp);
 var last=+lsGet('isobate_lastexp')||0;
 bd.appendChild(wpH('small',{style:'display:block;margin:6px 0;color:'+((wp.length&&!last)?'#b45309':'#456'),text:last?'Ultimo file salvato: '+wpFmtDate(last):(wp.length?'Non hai ancora salvato un file: i punti stanno solo in questo telefono. Esporta ogni tanto.':'I punti restano solo in questo telefono: esporta ogni tanto per averne una copia.')}));
 bd.appendChild(wpDefIconBox());
 bd.appendChild(wpH('label',null,[wpH('input',{type:'checkbox',class:'sw',checked:wpShow,on:{change:function(e){vibra('media');wpShow=!!e.target.checked;lsSet('isobate_wpshow',wpShow?'1':'0');wp.forEach(wpDraw);}}}),' Mostra i punti sulla mappa']));
 if(!wp.length){bd.appendChild(wpH('p',{text:'Nessun punto salvato. Con il GPS acceso usa il pulsante con la bandierina e il + (Nuovo waypoint), oppure tocca la mappa e scegli «Nuovo waypoint qui» (o tieni premuto sulla mappa).'}));return;}
 var rows=wp.map(function(w){return {w:w,d:me?wpDist(me,{lat:w.lat,lng:w.lon}):null};});
 rows.sort(function(a,b){return me?a.d-b.d:(b.w.t||0)-(a.w.t||0);});
 rows.forEach(function(r){
  var w=r.w,info=[];
  if(me)info.push(wpFmtDist(r.d)+' · '+wpDir(wpBrg(me,{lat:w.lat,lng:w.lon})));
  info.push(wpDepthTxt(w));info.push(wpFmtDate(w.t));
  var row=wpH('div',{class:'wprow'},[wpHead(w,32),wpH('small',{text:info.join(' · ')})]);
  if(w.note)row.appendChild(wpH('small',{text:w.note,style:'font-style:italic'}));
  row.appendChild(wpH('div',{class:'bt'},[
   wpH('button',{text:'Centra',on:{click:function(){wpCloseP();map.setView([w.lat,w.lon],Math.max(map.getZoom(),14));}}}),
   wpH('button',{text:'Vai',on:{click:function(){wpGoAsk(w.id,wpList);}}}),
   wpH('button',{text:'Modifica',on:{click:function(){wpEdit(w.id);}}})
  ]));
  bd.appendChild(row);
 });
}
function wpEdit(id){
 var w=wpGet(id);if(!w)return;
 var bd=wpFrame('Modifica punto'),nm=wpH('input',{type:'text',maxlength:'80',value:w.name}),nt=wpH('textarea',{rows:'4',maxlength:'500',value:w.note||''});
 bd.appendChild(wpH('label',{style:'display:block'},['Nome',nm]));
 bd.appendChild(wpH('label',{style:'display:block;margin-top:8px'},['Nota',nt]));
 var icon=w.icon||'flag';bd.appendChild(wpH('div',{style:'margin-top:10px;font-size:calc(13px*var(--fs))'},['Icona']));bd.appendChild(wpIconGrid(icon,function(i){icon=i;}));
 bd.appendChild(wpH('div',{style:'margin-top:10px;font-size:calc(13px*var(--fs))'},['Fase lunare']));
 var mn=wpMoon(w),mic=wpMoonIcon({moon:mn},28),
  msel=selectRow(MOON_NAMES.map(function(n,i){return [i,MOON_EMO[i]+' '+n];}),mn,function(v){mn=+v;mic.textContent=MOON_EMO[mn];mic.setAttribute('aria-label',MOON_NAMES[mn]);},'Fase lunare','flex:1;min-width:0;margin:0');
 bd.appendChild(wpH('div',{style:'display:flex;align-items:center;gap:10px;margin-top:6px'},[mic,msel,wpTideIcon(w,26)].filter(Boolean)));
 bd.appendChild(wpH('small',{style:'display:block;margin:8px 0;color:#456',text:coordFmt(w.lat,w.lon)+' · '+wpDepthTxt(w)+' · '+wpFmtDate(w.t)}));
 var del=wpH('button',{text:'Elimina',class:'wpd',style:'margin-left:6px'});
 del.addEventListener('click',function(){askConfirm('Eliminare il waypoint?','«'+((nm.value||'').trim()||w.name||'Punto')+'» verrà eliminato.','Sì, elimina',function(){wpDelete(id);wpCloseP();});});
 bd.appendChild(wpH('div',null,[
  wpH('button',{text:'Salva',on:{click:function(){vibra('corta');w.name=(nm.value||'').trim().slice(0,80)||wpNextName();w.note=(nt.value||'').trim().slice(0,500);w.icon=icon;w.moon=mn;wpSave();wpDraw(w);if(gps.c)gpsRender();wpCloseP();}}}),
  del,wpH('button',{text:'Annulla',style:'margin-left:6px;background:#6b7c85',on:{click:function(){wpCloseP();}}})
 ]));
}

map.on('contextmenu',function(e){if(menuOpen)mnuClose();}); // la pressione lunga non crea più waypoint: col menu aperto lo chiude soltanto
natReady(function(){wpLoad();wp.forEach(wpDraw);});
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(){});}catch(e){}

var trkB=[];
var TRK_KEY='isobate_tracks',TRK_CUR='isobate_trk_cur',TRK_MAX=20000,TRK_LIM=5000000,TRK_MAXVIS=5;
var trks=[],trkShowIds=[],trkCur=null,trkLive=null,trkLayers={},menuOpen=false,mnuB=null,mnuD=null;
var trkLastT=0,TRK_GAP_MS=10000,trkRecovered=false,trkWarnP=false,trkWarnM=false,trkWarnM2=false,trkSaveFail=false;
function trkUsage(){var n=0;['isobate_tracks','isobate_trk_cur','isobate_wp','isobate_trkshow'].forEach(function(k){var v=lsGet(k);if(v)n+=k.length+v.length;});return n;}
function trkFmtSize(b){return b<1048576?Math.max(1,Math.round(b/1024))+' KB':(b/1048576).toFixed(1).replace('.',',')+' MB';}
function trkAlert(msg){if(trkCur)regUI();wpToast('⚠ '+escHtml(msg),null,15000);try{if(vibOn&&navigator.vibrate)navigator.vibrate([300,150,300]);}catch(e){}}
function trkCheckMem(){
 if(natFiles)return; // nell’APK non c’è il limite di 5 MB
 var u=trkUsage();
 if(u>=TRK_LIM*0.95&&!trkWarnM2){trkWarnM2=trkWarnM=true;trkAlert('Spazio quasi finito ('+trkFmtSize(u)+' di circa '+trkFmtSize(TRK_LIM)+'). Esporta e cancella subito le tracce vecchie.');}
 else if(u>=TRK_LIM*0.8&&!trkWarnM){trkWarnM=true;trkAlert('Spazio per le tracce all’80% ('+trkFmtSize(u)+' di circa '+trkFmtSize(TRK_LIM)+'). Esporta e cancella le tracce vecchie.');}
}
function trkSave(){
 if(!lsSet(TRK_KEY,JSON.stringify(trks))||!lsSet('isobate_trkshow',JSON.stringify(trkShowIds))){wpToast('Non riesco a salvare le tracce (spazio pieno). Esporta subito il file GPX e cancella le tracce vecchie.',null,15000);return false;}
 return true;
}
function trkSaveCur(){
 if(!trkCur)return;
 if(lsSet(TRK_CUR,JSON.stringify(trkCur)))trkSaveFail=false;
 else if(!trkSaveFail){trkSaveFail=true;trkAlert('Spazio pieno: la registrazione continua ma non è protetta se l’app si chiude. Esporta o cancella tracce vecchie.');}
}
function trkLoad(){
 try{var a=JSON.parse(lsGet(TRK_KEY)||'[]');if(Array.isArray(a))trks=a.filter(function(t){return t&&t.id&&Array.isArray(t.pts)&&isFinite(t.t0);});}catch(e){trks=[];}
 try{var s=JSON.parse(lsGet('isobate_trkshow')||'[]');if(Array.isArray(s))trkShowIds=s;}catch(e){}
 try{
  var c=JSON.parse(lsGet(TRK_CUR)||'null');
  if(c&&Array.isArray(c.pts)&&c.pts.length>1&&isFinite(c.t0)){c.name=c.name||'Traccia';c.t1=c.t0+c.pts[c.pts.length-1][2]*1000;trks.push(c);trkShowIds.push(c.id);trkSave();trkRecovered=true;}
  lsDel(TRK_CUR);
 }catch(e){}
 var before=trkShowIds.length;
 trkShowIds=trkShowIds.filter(function(id){return trks.some(function(t){return t.id===id;});});
 if(trkShowIds.length>TRK_MAXVIS)trkShowIds=trkShowIds.map(trkGet).sort(function(a,b){return a.t0-b.t0;}).slice(-TRK_MAXVIS).map(function(t){return t.id;});
 if(trkShowIds.length!==before)trkSave();
}
function trkStats(t){
 var p=t.pts,d=0,mv=0,mx=0;
 for(var i=1;i<p.length;i++){var dd=wpDist({lat:p[i-1][0],lng:p[i-1][1]},{lat:p[i][0],lng:p[i][1]}),dt=p[i][2]-p[i-1][2];d+=dd;if(dt>0&&dd/dt>=0.4)mv+=dt;}
 p.forEach(function(q){if(q[3]>mx)mx=q[3];});
 return {dist:d,dur:p.length?p[p.length-1][2]:0,avg:mv>0?d/mv:0,max:mx};
}
function trkFmtDur(s){s=Math.round(s);if(s<60)return s+' s';var m=Math.floor(s/60);return m<60?m+' min':Math.floor(m/60)+' h '+pad2(m%60)+' min';}
function trkFmtSpd(v){var us=unitSpeed();return (v*us[2]).toFixed(1).replace('.',',')+' '+us[3];}
function trkSummary(t){var s=trkStats(t);return wpFmtDist(s.dist)+' · '+trkFmtDur(s.dur)+(s.avg>0?' · media '+trkFmtSpd(s.avg):'')+(s.max>0?' · max '+trkFmtSpd(s.max):'');}
// --- registrazione in corso: coda fino alla barca, cerchietto «REG» sulla mappa e nota informativa ---
var trkTailL=null,trkTailH=null,regB=null,regN=null,regT1=0,regT2=0,REG_MS=10000;
// coda: dall’ultimo punto registrato all’icona; solo disegno, non entra nella traccia né nei conti
function trkTail(){
 var p=trkCur&&trkCur.pts;
 if(!p||!p.length||!gps.last){
  if(trkTailL){map.removeLayer(trkTailL);trkTailL=null;}
  if(trkTailH){map.removeLayer(trkTailH);trkTailH=null;}
  return;
 }
 if(gps.zooming)return; // la barca si sposta a fine zoom
 var q=p[p.length-1],ll=[[q[0],q[1]],[gps.last.lat,gps.last.lng]],st=trkStyleOf(null);
 if(!trkTailL){
  trkTailH=L.polyline(ll,{renderer:gpsR,interactive:false,color:trkHaloC(st.c),weight:st.w+2.4,opacity:.5}).addTo(map);
  trkTailL=L.polyline(ll,{renderer:gpsR,interactive:false,color:st.c,weight:st.w,opacity:1}).addTo(map);
 }else{
  trkTailH.setLatLngs(ll);trkTailH.setStyle({color:trkHaloC(st.c),weight:st.w+2.4});
  trkTailL.setLatLngs(ll);trkTailL.setStyle({color:st.c,weight:st.w});
 }
}
function regTxt(){
 var s=trkStats(trkCur);
 return [['Lunghezza',wpFmtDist(s.dist)],['Tempo',trkFmtDur((Date.now()-trkCur.t0)/1000)],['Velocità max',s.max>0?trkFmtSpd(s.max):'—']].map(function(r){return '<div class="regr"><span>'+r[0]+'</span><b>'+r[1]+'</b></div>';}).join('');
}
function regClose(){
 clearTimeout(regT1);clearTimeout(regT2);regT1=regT2=0;
 if(regN&&regN.parentNode)regN.parentNode.removeChild(regN);
 regN=null;
}
function regOpen(){
 if(!trkCur||!regB)return;
 var corpo=wpH('div',{});
 regN=wpH('div',{id:'regn',role:'status'},[wpH('div',{class:'regh'},[wpH('span',{text:'Traccia in registrazione'}),wpH('button',{type:'button',text:'×','aria-label':'Chiudi',on:{click:regClose}})]),corpo]);
 map.getContainer().appendChild(regN);regStop(regN);
 (function regAgg(){if(!regN||!trkCur)return;corpo.innerHTML=regTxt();regT2=setTimeout(regAgg,1000);}());
 regT1=setTimeout(regClose,REG_MS);
}
// un tocco su cerchietto o nota non deve arrivare alla mappa
function regStop(e){try{L.DomEvent.disableClickPropagation(e);}catch(x){}}
function regUI(){
 if(!trkCur){regClose();if(regB)regB.style.display='none';return;}
 if(!regB){
  regB=wpH('button',{id:'regb',type:'button','aria-label':'Registrazione in corso: informazioni sulla traccia',on:{click:function(){if(regN)regClose();else regOpen();}}});
  map.getContainer().appendChild(regB);regStop(regB);
 }
 var w=trkWarnP||trkWarnM||trkSaveFail;
 regB.innerHTML='<i></i><span>REG'+(w?' ⚠':'')+'</span>';regB.style.display='';
}
function trkTick(){trkTail();if(trkCur)regUI();}
// un tocco in qualsiasi altro punto (mappa, barra dei dati, barra dei tasti) chiude la nota
try{document.addEventListener('pointerdown',function(e){var t=e.target;if(!regN||(t&&(regN.contains(t)||regB.contains(t))))return;regClose();},true);}catch(e){}
// mostra una traccia: oltre il massimo si nasconde quella registrata da più tempo (non viene cancellata)
function trkShow(id){
 if(trkShowIds.indexOf(id)<0)trkShowIds.push(id);
 while(trkVisCount()>TRK_MAXVIS){
  var v=trkShowIds.filter(function(x){return x!==id&&!!trkGet(x);}).sort(function(a,b){return trkGet(a).t0-trkGet(b).t0;})[0];
  trkShowIds.splice(trkShowIds.indexOf(v),1);trkUndraw(v);
 }
}
function trkUI(){quickMark();regUI();trkTail();}
function trkLL(t){return t.pts.map(function(p){return [p[0],p[1]];});}
function trkVisCount(){return trkShowIds.filter(function(id){return !!trkGet(id);}).length;}
var TRK_COLORS=[['#000000','Nero'],['#ffffff','Bianco'],['#2b7fff','Blu'],['#ff2a2a','Rosso'],['#ffe600','Giallo'],['#ff8a00','Arancione'],['#7dff00','Verde lime'],['#ff2fb3','Magenta'],['#00e5ff','Ciano'],['#9333ea','Viola']];
var TRK_WS=[1,2,3,5],trkDef={color:'#000000',w:2},trkHalos={},trkLiveH=null;
try{var tj=JSON.parse(lsGet('isobate_trkstyle')||'null');if(tj){if(TRK_COLORS.some(function(c){return c[0]===tj.color;}))trkDef.color=tj.color;if(TRK_WS.indexOf(tj.w)>=0)trkDef.w=tj.w;}}catch(e){}
function trkDefSave(){lsSet('isobate_trkstyle',JSON.stringify(trkDef));}
function trkStyleOf(t){var c=t&&t.color,w=t&&t.w;return {c:TRK_COLORS.some(function(x){return x[0]===c;})?c:trkDef.color,w:TRK_WS.indexOf(w)>=0?w:trkDef.w};}
function trkHaloC(c){var r=parseInt(c.substr(1,2),16),g=parseInt(c.substr(3,2),16),b=parseInt(c.substr(5,2),16);return (0.299*r+0.587*g+0.114*b)<110?'#ffffff':'#0b2a3a';}
function trkUndraw(id){if(trkLayers[id]){map.removeLayer(trkLayers[id]);delete trkLayers[id];}if(trkHalos[id]){map.removeLayer(trkHalos[id]);delete trkHalos[id];}}
function trkRestyle(){trks.forEach(trkDraw);if(trkLive){var st=trkStyleOf(null);trkLive.setStyle({color:st.c,weight:st.w});if(trkLiveH)trkLiveH.setStyle({color:trkHaloC(st.c),weight:st.w+2.4});trkTail();}}
function trkDraw(t){
 trkUndraw(t.id);if(trkShowIds.indexOf(t.id)<0||t.pts.length<2)return;
 var st=trkStyleOf(t),ll=trkLL(t);
 trkHalos[t.id]=L.polyline(ll,{renderer:gpsR,interactive:false,color:trkHaloC(st.c),weight:st.w+2.4,opacity:.5}).addTo(map);
 trkLayers[t.id]=L.polyline(ll,{renderer:gpsR,interactive:false,color:st.c,weight:st.w,opacity:1}).addTo(map);
}
function trkStart(silent){
 if(trkCur)return;
 var gnew=gps.watch===null;gpsNatRec=true;
 if(gnew)gpsStart();
 var now=Date.now(),d=new Date(now);
 trkWarnP=trkWarnM=trkWarnM2=trkSaveFail=false;
 trkCur={id:now.toString(36)+Math.random().toString(36).slice(2,6),name:'Traccia '+d.toLocaleDateString('it-IT')+' '+pad2(d.getHours())+':'+pad2(d.getMinutes()),t0:now,pts:[]};
 var ls0=trkStyleOf(null);
 trkLiveH=L.polyline([],{renderer:gpsR,interactive:false,color:trkHaloC(ls0.c),weight:ls0.w+2.4,opacity:.5}).addTo(map);
 trkLive=L.polyline([],{renderer:gpsR,interactive:false,color:ls0.c,weight:ls0.w,opacity:1}).addTo(map);
 trkB=[];trkLastT=0;trkUI();trkSaveCur();
 if(gps.c){trkPoint(gps.c,gps.t);gpsRender();}
 if(!silent)wpToast(gpsNatPlug()?'Registrazione avviata.':'Registrazione avviata. Tieni l’app aperta e lo schermo acceso: a schermo spento il telefono non registra.');
 trkCheckMem();
 if(!gnew)gpsNatNotifica();
}
function trkRoll(){
 var t=trkCur;if(!t.part){t.part=1;t.base=t.name;t.name=t.base+' (parte 1)';}
 var base=t.base,part=t.part+1;
 trkStop();trkStart(true);
 trkCur.base=base;trkCur.part=part;trkCur.name=base+' (parte '+part+')';
 trkAlert('Limite di '+TRK_MAX+' punti raggiunto: traccia salvata e ne è partita un’altra ('+trkCur.name+').');
}
function trkFilt(){return [wpMedian(trkB.map(function(q){return q[0];})),wpMedian(trkB.map(function(q){return q[1];}))];}
function trkPoint(c,ts){
 if(!trkCur)return;
 var ac=c.accuracy||0;if(ac>50)return;
 if(typeof c.latitude!=='number'||typeof c.longitude!=='number'||!isFinite(c.latitude)||!isFinite(c.longitude))return;
 // ora del rilevamento GPS; l'ora di arrivo si usa solo se manca
 var tn=(typeof ts==='number'&&isFinite(ts)&&ts>0)?ts:Date.now();if(trkLastT&&tn-trkLastT>TRK_GAP_MS)trkB=[];trkLastT=tn;
 trkB.push([c.latitude,c.longitude]);if(trkB.length>5)trkB.shift();
 var p=trkCur.pts,n=p.length,f=trkFilt(),la=+f[0].toFixed(5),lo=+f[1].toFixed(5);
 if(n&&wpDist({lat:p[n-1][0],lng:p[n-1][1]},{lat:la,lng:lo})<3)return;
 if(n>=TRK_MAX){trkRoll();return;}
 var sp=(typeof c.speed==='number'&&isFinite(c.speed)&&c.speed>=0)?+c.speed.toFixed(1):null;
 p.push([la,lo,Math.max(n?p[n-1][2]:0,Math.round((tn-trkCur.t0)/1000)),sp]);
 if(trkLive){var ll1=L.latLng(la,lo);if(trkLiveH)trkLiveH.addLatLng(ll1);trkLive.addLatLng(ll1);}
 if(!trkWarnP&&p.length>=TRK_MAX*0.8){trkWarnP=true;trkAlert('La traccia è all’80% del limite ('+p.length+' di '+TRK_MAX+' punti). Al limite si chiude e ne parte un’altra in automatico.');}
 if(p.length%15===0){trkSaveCur();trkCheckMem();}
}
function trkStop(){
 if(!trkCur)return;
 var t=trkCur;trkCur=null;gpsNatRec=false;gpsNatNotifica();
 if(trkB.length&&t.pts.length&&t.pts.length<TRK_MAX){
  var r=trkB[trkB.length-1],la=+r[0].toFixed(5),lo=+r[1].toFixed(5),q=t.pts[t.pts.length-1],c=gps.c;
  if(wpDist({lat:q[0],lng:q[1]},{lat:la,lng:lo})>=3)t.pts.push([la,lo,Math.max(q[2],Math.round((trkLastT-t.t0)/1000)),(c&&typeof c.speed==='number'&&isFinite(c.speed)&&c.speed>=0)?+c.speed.toFixed(1):null]);
 }
 trkB=[];
 if(trkLive){map.removeLayer(trkLive);trkLive=null;}
 if(trkLiveH){map.removeLayer(trkLiveH);trkLiveH=null;}
 lsDel(TRK_CUR);trkUI();
 if(t.pts.length<2){wpToast('Traccia troppo corta: non salvata.');if(gps.c)gpsRender();return;}
 t.t1=t.t0+t.pts[t.pts.length-1][2]*1000;
 trks.push(t);trkShow(t.id);trkSave();trkDraw(t);
 wpToast('Traccia salvata · '+escHtml(trkSummary(t)));if(gps.c)gpsRender();
}
function trkGet(id){return trks.filter(function(t){return t.id===id;})[0];}
function trkDelete(id){vibra('lunga');trks=trks.filter(function(t){return t.id!==id;});trkShowIds=trkShowIds.filter(function(x){return x!==id;});trkUndraw(id);trkSave();}

function trkGpxHead(){return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="SEAQUEST" xmlns="http://www.topografix.com/GPX/1/1">\n';}
function trkGpxTrk(t){
 var x='<trk>\n <name>'+wpXe(t.name)+'</name>\n <trkseg>\n';
 t.pts.forEach(function(p){x+='  <trkpt lat="'+p[0].toFixed(5)+'" lon="'+p[1].toFixed(5)+'"><time>'+new Date(t.t0+p[2]*1000).toISOString()+'</time></trkpt>\n';});
 return x+' </trkseg>\n</trk>\n';
}
function trkGpx(t){return trkGpxHead()+trkGpxTrk(t)+'</gpx>\n';}
function trkGpxAll(l){return trkGpxHead()+l.map(trkGpxTrk).join('')+'</gpx>\n';}
function trkParseGpx(txt){
 var out=[],re=/<trk\b[^>]*>([\s\S]*?)<\/trk>/gi,m;
 while((m=re.exec(txt))){
  var body=m[1],name=wpXtag(body.replace(/<trkseg[\s\S]*$/i,''),'name'),raw=[],pr=/<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/gi,q;
  while((q=pr.exec(body))){
   var la=/\blat\s*=\s*["']([^"']+)["']/i.exec(q[1]),lo=/\blon\s*=\s*["']([^"']+)["']/i.exec(q[1]);if(!la||!lo)continue;
   var lat=parseFloat(la[1]),lon=parseFloat(lo[1]);if(!isFinite(lat)||!isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)continue;
   var tm=wpXtag(q[2]||'','time'),ts=tm?Date.parse(tm):NaN;raw.push([lat,lon,isFinite(ts)?ts:null]);
  }
  if(raw.length<2)continue;
  var step=Math.ceil(raw.length/TRK_MAX);if(step>1)raw=raw.filter(function(r,i){return i%step===0;});
  var t0=null;raw.forEach(function(r){if(t0===null&&r[2]!==null)t0=r[2];});if(t0===null)t0=Date.now();
  var prev=0,pts=raw.map(function(r,i){var s=r[2]===null?prev+1:Math.round((r[2]-t0)/1000);if(i===0)s=0;prev=s;return [+r[0].toFixed(5),+r[1].toFixed(5),s,null];});
  out.push({name:(name||'Traccia importata').slice(0,80),t0:t0,t1:t0+prev*1000,pts:pts});
 }
 return out;
}
function trkImport(list){
 var add=0,skip=0;
 list.forEach(function(n){
  var dup=trks.some(function(t){return Math.abs(t.t0-n.t0)<1500&&t.pts.length===n.pts.length;});
  if(dup){skip++;return;}
  n.id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);trks.push(n);add++;
 });
 trkSave();return {add:add,skip:skip};
}
function trkFileName(t){var d=new Date(t.t0);return 'seaquest-traccia-'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'-'+pad2(d.getHours())+pad2(d.getMinutes())+'.gpx';}
function trkDownload(t){saveBlobFile(trkFileName(t),trkGpx(t));}
function trkSaveDev(t){natSaveDevice(trkFileName(t),trkGpx(t));}
function trkSaveDevAll(){
 if(!trks.length){wpToast('Nessuna traccia da esportare.');return;}
 var d=new Date();natSaveDevice('seaquest-tracce-'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'.gpx',trkGpxAll(trks.slice().sort(function(a,b){return a.t0-b.t0;})));
}
function trkDownloadAll(){
 if(!trks.length){wpToast('Nessuna traccia da esportare.');return;}
 var d=new Date();saveBlobFile('seaquest-tracce-'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'.gpx',trkGpxAll(trks.slice().sort(function(a,b){return a.t0-b.t0;})));
}
function trkShare(t){
 vibra('corta');
 try{var f=new File([trkGpx(t)],trkFileName(t),{type:'application/gpx+xml'});navigator.share({files:[f],title:t.name}).catch(function(e){if(!e||e.name!=='AbortError')trkDownload(t);});}catch(e){trkDownload(t);}
}
function trkSwatch(hex){return '<svg width="30" height="30" viewBox="0 0 30 30"><circle cx="15" cy="15" r="12" fill="'+hex+'" stroke="#ffffff" stroke-width="2"/><circle cx="15" cy="15" r="13.6" fill="none" stroke="#7a8a93" stroke-width="1"/></svg>';}
function trkWCell(n){return '<svg width="46" height="22" viewBox="0 0 46 22"><line x1="5" y1="11" x2="41" y2="11" stroke="#12263a" stroke-width="'+n+'" stroke-linecap="round"/></svg>';}
function trkColorGrid(cur,pick){return stGrid(TRK_COLORS,cur,5,function(it){return trkSwatch(it[0]);},pick);}
function trkWGrid(cur,pick){return stGrid(TRK_WS.map(function(n){return [String(n),n+' px'];}),String(cur),4,function(it){return trkWCell(+it[0]);},function(id){pick(+id);});}
function trkStylePanel(id){
 var t=trkGet(id);if(!t)return;
 var bd=wpFrame('Stile della traccia');
 function tit(x){bd.appendChild(wpH('div',{style:'margin:12px 0 4px;font-weight:700;font-size:calc(14px*var(--fs))',text:x}));}
 bd.appendChild(wpH('b',{text:t.name}));
 tit('Colore');bd.appendChild(trkColorGrid(trkStyleOf(t).c,function(c){t.color=c;trkSave();trkDraw(t);}));
 tit('Spessore');bd.appendChild(trkWGrid(trkStyleOf(t).w,function(n){t.w=n;trkSave();trkDraw(t);}));
 bd.appendChild(wpH('div',{style:'margin-top:14px'},[
  wpH('button',{text:'Usa lo stile predefinito',style:'background:#6b7c85',on:{click:function(){delete t.color;delete t.w;trkSave();trkDraw(t);trkStylePanel(id);}}}),
  wpH('button',{text:'Torna alle tracce',style:'margin-left:6px',on:{click:trkList}})
 ]));
}
function trkList(){
 var bd=wpFrame('Tracce ('+trks.length+')'),u=trkUsage(),pc=natFiles?0:Math.min(100,Math.round(u/TRK_LIM*100));
 bd.appendChild(wpH('div',{class:'trkbar'},[wpH('div',{class:'trkfill'+(pc>=95?' r':(pc>=80?' o':'')),style:'width:'+pc+'%'})]));
 bd.appendChild(wpH('small',{style:'display:block;margin:4px 0 8px;color:'+(pc>=80?'#b45309':'#456'),text:natFiles?'Spazio usato: '+trkFmtSize(u):'Spazio usato: '+trkFmtSize(u)+' di circa '+trkFmtSize(TRK_LIM)+' ('+pc+'%)'+(pc>=80?' – esporta e cancella le tracce vecchie':'')}));
 if(trkCur){bd.appendChild(wpH('div',{class:'wprow'},[wpH('b',{text:'● In registrazione'}),wpH('small',{text:trkSummary(trkCur)+' · '+trkCur.pts.length+' punti'}),wpH('div',{class:'bt'},[wpH('button',{text:'Ferma e salva',on:{click:function(){askConfirm('Fermare la registrazione?','La traccia verrà salvata fin qui.','Ferma e salva',function(){vibra('corta');trkStop();trkList();});}}})])]));}
 var inp=wpH('input',{type:'file',style:'display:none'});
 inp.addEventListener('change',function(){
  var f=inp.files&&inp.files[0];if(!f)return;
  if(f.size>30e6){wpToast('File troppo grande.');return;}
  var r=new FileReader();
  r.onload=function(){try{var l=trkParseGpx(String(r.result));if(!l.length){wpToast('Nel file non trovo tracce (formato accettato: GPX).');return;}var x=trkImport(l);trkList();vibra('corta');wpToast('Importate '+x.add+' tracce'+(x.skip?', '+x.skip+' già presenti':'')+'.');}catch(e){wpToast('Non riesco a leggere questo file.');}};
  r.onerror=function(){wpToast('Non riesco ad aprire il file.');};
  r.readAsText(f);inp.value='';
 });
 bd.appendChild(wpH('div',null,[wpH('button',{text:'Esporta tutte (GPX)',on:{click:trkDownloadAll}})].concat(natCanSave()?[wpH('button',{text:'Salva tutte sul telefono',style:'margin-left:6px',on:{click:trkSaveDevAll}})]:[]).concat([wpH('button',{text:'Importa GPX',style:'margin-left:6px',on:{click:function(){inp.click();}}})])));
 bd.appendChild(inp);
 bd.appendChild(wpH('small',{style:'display:block;margin:8px 0;color:#456',text:'Le tracce stanno nei dati del browser di questo telefono: se cancelli i dati del sito vanno perse. Esporta il GPX per averne una copia. '+(gpsNatPlug()?'La registrazione continua anche a schermo spento.':'Registra solo con l’app aperta e lo schermo acceso.')}));
 var visNote=wpH('small',{style:'display:block;margin:6px 0'});
 function visUpdate(warn){
  var n=trkVisCount();
  visNote.textContent='Tracce visibili: '+n+' di '+TRK_MAXVIS+'. Oltre '+TRK_MAXVIS+' si nasconde la più vecchia.';
  visNote.setAttribute('style','display:block;margin:6px 0;font-weight:'+(warn?'700':'400')+';color:'+(warn||n>=TRK_MAXVIS?'#b45309':'#456'));
 }
 bd.appendChild(visNote);
 bd.appendChild(wpH('div',{style:'margin:12px 0 4px;font-weight:700;font-size:calc(14px*var(--fs))',text:'Stile predefinito delle tracce (nero 2 px di base)'}));
 bd.appendChild(trkColorGrid(trkDef.color,function(id){trkDef.color=id;trkDefSave();trkRestyle();paint();}));
 bd.appendChild(trkWGrid(trkDef.w,function(n){trkDef.w=n;trkDefSave();trkRestyle();paint();}));
 var q=wpH('input',{type:'text',placeholder:'Cerca per nome',style:'margin:6px 0'}),box=wpH('div');
 if(trks.length)bd.appendChild(q);
 bd.appendChild(box);
 function paint(){
  visUpdate(false);box.innerHTML='';var f=(q.value||'').toLowerCase();
  var l=trks.slice().sort(function(a,b){return b.t0-a.t0;}).filter(function(t){return !f||String(t.name).toLowerCase().indexOf(f)>=0;});
  if(!l.length){box.appendChild(wpH('p',{text:f?'Nessuna traccia con questo nome.':'Nessuna traccia. Premi il pulsante con il pallino per iniziare a registrare.'}));return;}
  l.forEach(function(t){
   var shown=trkShowIds.indexOf(t.id)>=0,sty=trkStyleOf(t);
   var dot=wpH('span',{style:'flex:none;width:28px;height:'+sty.w+'px;background:'+sty.c+';outline:1px solid #7a8a93'});
   var row=wpH('div',{class:'wprow'},[wpH('div',{style:'display:flex;align-items:center;gap:8px'},[dot,wpH('b',{text:t.name})]),wpH('small',{text:wpFmtDate(t.t0)+' · '+trkSummary(t)+' · '+t.pts.length+' punti · '+trkFmtSize(t.pts.length*29)})]);
   var bt=[
    wpH('button',{text:shown?'Nascondi':'Mostra',on:{click:function(){var i=trkShowIds.indexOf(t.id);if(i>=0)trkShowIds.splice(i,1);else trkShow(t.id);trkSave();trkDraw(t);paint();}}}),
    wpH('button',{text:'Centra',on:{click:function(){if(trkShowIds.indexOf(t.id)<0){trkShow(t.id);trkSave();trkDraw(t);}wpCloseP();map.fitBounds(trkLL(t),{padding:[40,40]});}}}),
    wpH('button',{text:'Stile',on:{click:function(){trkStylePanel(t.id);}}}),
    wpH('button',{text:'Rinomina',on:{click:function(){trkEdit(t.id);}}}),
    wpH('button',{text:'Esporta GPX',on:{click:function(){trkDownload(t);}}})
   ];
   if(natCanSave())bt.push(wpH('button',{text:'Salva sul telefono',on:{click:function(){trkSaveDev(t);}}}));
   if(wpCanShare())bt.push(wpH('button',{text:'Condividi',on:{click:function(){trkShare(t);}}}));
   row.appendChild(wpH('div',{class:'bt'},bt));box.appendChild(row);
  });
 }
 q.addEventListener('input',paint);paint();
}
function trkEdit(id){
 var t=trkGet(id);if(!t)return;
 var bd=wpFrame('Rinomina traccia'),nm=wpH('input',{type:'text',maxlength:'80',value:t.name});
 bd.appendChild(wpH('label',{style:'display:block'},['Nome',nm]));
 bd.appendChild(wpH('small',{style:'display:block;margin:8px 0;color:#456',text:wpFmtDate(t.t0)+' · '+trkSummary(t)+' · '+t.pts.length+' punti'}));
 var del=wpH('button',{text:'Elimina',class:'wpd',style:'margin-left:6px'}),armed=false;
 del.addEventListener('click',function(){if(!armed){armed=true;del.textContent='Tocca ancora per eliminare';return;}trkDelete(id);trkList();});
 bd.appendChild(wpH('div',null,[
  wpH('button',{text:'Salva',on:{click:function(){vibra('corta');t.name=(nm.value||'').trim().slice(0,80)||t.name;trkSave();trkList();}}}),
  del,wpH('button',{text:'Annulla',style:'margin-left:6px;background:#6b7c85',on:{click:trkList}})
 ]));
}

