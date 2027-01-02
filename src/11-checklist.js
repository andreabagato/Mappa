// --- Checklist: elenchi riutilizzabili per preparare le uscite (solo in questo telefono, funziona senza rete) ---
// Uso normale: si vedono solo le scritte dell'utente con la casella. Con la matita (Modifica) compaiono i comandi.
var CL_KEY='isobate_checklists',CL=[],clN=0,CL_MAXN=50,CL_MAXT=100;
var CL_PEN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20L5 16L16.5 4.5A2 2 0 0 1 19.5 7.5L8 19Z"/><path d="M14.5 6.5L17.5 9.5"/></svg>';
function clId(){clN++;return 'c'+Math.random().toString(36).slice(2,8)+clN;}
function clDefault(){return [{id:clId(),name:'Uscita in mare',items:['Documenti','Chiavi imbarcazione','Carburante','Acqua','Giubbotti','Telefono carico'].map(function(t){return {id:clId(),t:t,d:false};})}];}
function clSave(){
 if(!lsSet(CL_KEY,JSON.stringify(CL))){wpToast('Non riesco a salvare le checklist (spazio pieno o salvataggio bloccato).');return false;}
 return true;
}
function clLoad(){
 var ok=false,seen={};
 function uid(x){var i=String(x||'');if(!i||seen[i])i=clId();seen[i]=1;return i;}
 try{
  var a=JSON.parse(lsGet(CL_KEY));
  if(Array.isArray(a)){
   CL=a.filter(function(c){return c&&typeof c.name==='string'&&Array.isArray(c.items);}).map(function(c){
    return {id:uid(c.id),name:c.name.slice(0,CL_MAXN),items:c.items.filter(function(i){return i&&typeof i.t==='string';}).map(function(i){return {id:uid(i.id),t:i.t.slice(0,CL_MAXT),d:i.d===true};})};
   });
   ok=true;
  }
 }catch(e){}
 if(!ok){CL=clDefault();clSave();}
}
function clGet(id){return CL.filter(function(c){return c.id===id;})[0];}
function clSummary(c){var n=c.items.length,d=c.items.filter(function(i){return i.d;}).length;return n?(d+' di '+n+' completate'+(d===n?' ✔':'')):'Nessun elemento';}
function clScroll(){var b=wpP.children&&wpP.children[1];return b&&b.scrollTop?b.scrollTop:0;}
function clMove(arr,i,dir){var j=i+dir;if(j<0||j>=arr.length)return false;var t=arr[i];arr[i]=arr[j];arr[j]=t;clSave();return true;}
function clBtn(text,fn,cls,dis,st){var b=wpH('button',{text:text,type:'button',class:cls||'',on:{click:fn}});if(dis)b.setAttribute('disabled','disabled');if(st)b.setAttribute('style',st);return b;}
function clArm(text,fn){var b=wpH('button',{text:text,type:'button',class:'wpd'}),armed=false;b.addEventListener('click',function(){if(!armed){armed=true;b.textContent='Tocca ancora per eliminare';return;}fn();});return b;}
// campo di testo con limite e contatore (es. 12/30)
function clInput(val,max,ph){
 var inp=wpH('input',{type:'text',class:'cli',maxlength:String(max),value:val||'',placeholder:ph||'',autocapitalize:'sentences'}),cnt=wpH('small',{class:'clcnt'});
 function u(){cnt.textContent=inp.value.length+'/'+max;}
 inp.addEventListener('input',u);u();
 return {input:inp,cnt:cnt};
}
// riga in alto: testo a sinistra, matita (o «Fine») a destra
function clHead(bd,txt,edit,fn){
 var pen=wpH('button',{type:'button',class:'clpen','aria-label':edit?'Fine modifica':'Modifica'}),sm=wpH('small',{style:'color:#456',text:txt});
 if(edit)pen.textContent='Fine';else{pen.innerHTML=CL_PEN;pen.appendChild(wpH('span',{text:'Modifica'}));}
 pen.addEventListener('click',fn);
 bd.appendChild(wpH('div',{class:'clhead'},[sm,pen]));
 return sm;
}
var CL_GREY='margin-left:6px;background:#6b7c85',CL_GAP='margin-right:6px';
function clList(edit){
 edit=edit===true;
 var sc=clScroll(),bd=wpFrame('Checklist ('+CL.length+')');
 clHead(bd,edit?'Modifica elenco':'Tocca una checklist per usarla',edit,function(){clList(!edit);});
 if(edit)bd.appendChild(wpH('div',null,[clBtn('Nuova checklist',function(){clNew();})]));
 if(!CL.length)bd.appendChild(wpH('p',{text:edit?'Nessuna checklist. Creane una con «Nuova checklist».':'Nessuna checklist. Tocca «Modifica» per crearne una.'}));
 CL.forEach(function(c,i){
  if(!edit){
   bd.appendChild(wpH('button',{type:'button',class:'clopen',on:{click:function(){clOpen(c.id);}}},[wpH('b',{text:c.name}),wpH('small',{text:clSummary(c)})]));
   return;
  }
  bd.appendChild(wpH('div',{class:'wprow'},[
   wpH('b',{text:c.name}),wpH('small',{text:clSummary(c)}),
   wpH('div',{class:'bt'},[
    clBtn('Rinomina',function(){clRename(c.id,'list');}),
    clBtn('↑ Su',function(){if(clMove(CL,i,-1))clList(true);},'',i===0),
    clBtn('↓ Giù',function(){if(clMove(CL,i,1))clList(true);},'',i===CL.length-1),
    clBtn('Duplica',function(){clDuplicate(c.id);}),
    clArm('Elimina',function(){clDelete(c.id);})
   ])
  ]));
 });
 if(!edit&&CL.length)bd.appendChild(wpH('small',{style:'display:block;margin:10px 0;color:#456',text:'Le checklist e le spunte restano salvate in questo telefono e funzionano anche senza rete.'}));
 bd.scrollTop=sc;
}
function clNew(){
 var bd=wpFrame('Nuova checklist'),f=clInput('',CL_MAXN,'Nome (per esempio Uscita di pesca)');
 bd.appendChild(wpH('label',{style:'display:block'},['Nome',f.input,f.cnt]));
 function go(){var n=(f.input.value||'').trim().slice(0,CL_MAXN);if(!n){wpToast('Scrivi un nome per la checklist.');return;}var c={id:clId(),name:n,items:[]};CL.push(c);clSave();clOpen(c.id,true,null,true);}
 bd.appendChild(wpH('div',null,[clBtn('Crea',go),clBtn('Annulla',function(){clList(true);},'',false,CL_GREY)]));
}
function clRename(id,from){
 var c=clGet(id);if(!c){clList();return;}
 function back(){if(from==='list')clList(true);else clOpen(id,true);}
 var bd=wpFrame('Rinomina checklist'),f=clInput(c.name,CL_MAXN);
 bd.appendChild(wpH('label',{style:'display:block'},['Nome',f.input,f.cnt]));
 bd.appendChild(wpH('div',null,[clBtn('Salva',function(){var n=(f.input.value||'').trim().slice(0,CL_MAXN);if(n){vibra('corta');c.name=n;clSave();}back();}),clBtn('Annulla',back,'',false,CL_GREY)]));
}
function clDuplicate(id){
 var i=CL.map(function(c){return c.id;}).indexOf(id),c=CL[i];if(!c)return;
 var cp={id:clId(),name:('Copia di '+c.name).slice(0,CL_MAXN),items:c.items.map(function(t){return {id:clId(),t:t.t,d:false};})};
 CL.splice(i+1,0,cp);clSave();clList(true);wpToast('Checklist duplicata (senza spunte).');
}
function clDelete(id){vibra('lunga');CL=CL.filter(function(c){return c.id!==id;});clSave();clList(true);}
function clOpen(id,edit,editId,focusAdd){
 edit=edit===true;
 var c=clGet(id);if(!c){clList();return;}
 var sc=clScroll(),bd=wpFrame(c.name);
 var sum=clHead(bd,edit?(c.items.length+(c.items.length===1?' elemento':' elementi')):clSummary(c),edit,function(){clOpen(id,!edit);});
 function upd(){sum.textContent=clSummary(c);}
 var addI=null;
 if(edit){
  addI=clInput('',CL_MAXT,'Nuovo elemento');
  var add=function(){var t=(addI.input.value||'').trim().slice(0,CL_MAXT);if(!t)return;c.items.push({id:clId(),t:t,d:false});clSave();clOpen(id,true,null,true);};
  addI.input.addEventListener('keydown',function(e){if(e&&e.key==='Enter'){if(e.preventDefault)e.preventDefault();add();}});
  bd.appendChild(wpH('div',{class:'clq'},[addI.input,clBtn('Aggiungi',add)]));bd.appendChild(addI.cnt);
 }
 if(!c.items.length)bd.appendChild(wpH('p',{text:edit?'La checklist è vuota: scrivi sopra il primo elemento.':'La checklist è vuota. Tocca «Modifica» per aggiungere gli elementi.'}));
 c.items.forEach(function(it,i){
  if(!edit){
   var cb=wpH('input',{type:'checkbox',checked:it.d}),line=wpH('div',{class:'clr'+(it.d?' d':'')},[wpH('label',null,[cb,wpH('span',{text:it.t})])]);
   cb.addEventListener('change',function(){vibra('corta');it.d=!!cb.checked;line.className='clr'+(it.d?' d':'');clSave();upd();});
   bd.appendChild(line);return;
  }
  if(it.id===editId){
   var f=clInput(it.t,CL_MAXT);
   bd.appendChild(wpH('div',{class:'wprow'},[f.input,f.cnt,wpH('div',{class:'bt'},[
    clBtn('Salva',function(){var t=(f.input.value||'').trim().slice(0,CL_MAXT);if(t){vibra('corta');it.t=t;clSave();}clOpen(id,true);}),
    clBtn('Annulla',function(){clOpen(id,true);},'',false,CL_GREY)])]));
   return;
  }
  bd.appendChild(wpH('div',{class:'wprow'},[
   wpH('div',{class:'clt',text:it.t}),
   wpH('div',{class:'clb'},[
    clBtn('Modifica',function(){clOpen(id,true,it.id);}),
    clBtn('↑',function(){if(clMove(c.items,i,-1))clOpen(id,true);},'',i===0),
    clBtn('↓',function(){if(clMove(c.items,i,1))clOpen(id,true);},'',i===c.items.length-1),
    clArm('Elimina',function(){vibra('lunga');c.items.splice(i,1);clSave();clOpen(id,true);})
   ])
  ]));
 });
 var foot=edit?[
  clBtn('Rinomina',function(){clRename(id,'open');},'',false,CL_GAP),
  clBtn('Duplica',function(){clDuplicate(id);},'',false,CL_GAP),
  clArm('Elimina checklist',function(){clDelete(id);})
 ]:[
  clBtn('Ripristina checklist',function(){c.items.forEach(function(i){i.d=false;});clSave();clOpen(id);wpToast('Tutte le voci sono state deselezionate.');},'',false,CL_GAP)
 ];
 foot.push(clBtn('Elenco checklist',function(){clList();},'',false,CL_GREY));
 bd.appendChild(wpH('div',{style:'margin-top:14px'},foot));
 bd.scrollTop=sc;
 if(focusAdd&&addI&&addI.input.focus)addI.input.focus();
}
natReady(clLoad);

var MNU_SVG={notte:'<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
 check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l2 2 3-4M4 17l2 2 3-4M13 7h7M13 17h7"/></svg>',
 route:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L10 8L15 15L19 5"/><circle cx="5" cy="19" r="2"/><circle cx="10" cy="8" r="1.5" fill="currentColor"/><circle cx="15" cy="15" r="1.5" fill="currentColor"/><circle cx="19" cy="5" r="2"/></svg>',
 list:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/></svg>',
 rec:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="currentColor"/></svg>',
 track:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20c4 0 4-6 8-6s4-8 8-10"/><circle cx="4" cy="20" r="1.5" fill="currentColor"/><circle cx="20" cy="4" r="1.5" fill="currentColor"/></svg>',
 boat:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C16.5 7 17.5 14 16 21H8C6.5 14 7.5 7 12 2Z"/></svg>',
 line:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M4 20L20 4"/></svg>',
 units:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 17H21M3 17V12M7.5 17V14M12 17V12M16.5 17V14M21 17V12"/><path d="M6 7H18M6 7L8.5 4.5M6 7L8.5 9.5M18 7L15.5 4.5M18 7L15.5 9.5"/></svg>',
 orient:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 5L15 13L12 11.5L9 13Z" fill="currentColor"/></svg>',
 bow:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 21V3" stroke-dasharray="1 4.5"/><path d="M8 7L12 3L16 7"/></svg>',
 set:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7H8M12 7H20M4 17H14M18 17H20"/><circle cx="10" cy="7" r="2"/><circle cx="16" cy="17" r="2"/></svg>',
 pesca:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5c2.5-3.5 7-3.5 10 0-3 3.5-7.5 3.5-10 0z"/><path d="M14 8.5l4.5-3v6z"/><circle cx="7.5" cy="8" r=".7" fill="currentColor"/><path d="M3 15.5c3-2.5 6 2.5 9 0s6 2.5 9 0M3 20.5c3-2.5 6 2.5 9 0s6 2.5 9 0"/></svg>',
 band:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 8c3-3 6 3 9 0s6 3 9 0"/><path d="M3 13c3-3 6 3 9 0s6 3 9 0"/><path d="M3 18c3-3 6 3 9 0s6 3 9 0"/></svg>',
 tide:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c3-3 6 3 9 0s6 3 9 0"/><path d="M12 13V4M8.5 7.5L12 4l3.5 3.5"/></svg>',
 dev:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7L3 12L8 17M16 7L21 12L16 17M14 5L10 19"/></svg>',
 info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11V17"/><circle cx="12" cy="7.5" r="0.6" fill="currentColor"/></svg>'
};
// Gesto o tasto «indietro» di Android: con un menu aperto chiude il menu (voce nella cronologia, come per le schede) invece di chiudere l’app.
// Il passo indietro della cronologia è rimandato di un attimo: se nel frattempo si apre una scheda, questa riusa la stessa voce (vedi wpOpenP).
var mnuBk=false; // passo indietro della cronologia già richiesto e non ancora eseguito: non va chiesto due volte
function mnuClose(fromPop){menuOpen=false;qkOpen=false;if(mnuD)mnuD.style.display='none';if(qkD)qkD.style.display='none';if(mnuB)mnuB.className='';quickMark();
 if(!fromPop)setTimeout(function(){if(!mnuBk&&!menuOpen&&!wpOpen&&history.state&&history.state.mn){mnuBk=true;try{history.back();}catch(e){mnuBk=false;}}},0);}
window.addEventListener('popstate',function(){mnuBk=false;if(menuOpen)mnuClose(true);});
function mnuToggle(){
 var era=menuOpen&&!qkOpen;mnuClose();if(era)return;
 menuOpen=true;
 try{if(!(history.state&&(history.state.mn||history.state.wp)))history.pushState({mn:1},'');}catch(e){}
 var mc=map.getContainer(),mh0=mc.clientHeight||map.getSize().y;
 mnuD.style.maxHeight=Math.max(120,Math.round(mh0*0.9))+'px';mnuD.style.display='block';mnuD.scrollTop=0;mnuB.className='open';
 if(typeof mnuScorri==='function')mnuScorri(mnuD);
}
// le voci più lunghe del menu oscillano a destra e sinistra, così si leggono per intero
function mnuScorri(d){
 if(!d||!d.querySelectorAll)return;
 [].forEach.call(d.querySelectorAll('.mnul'),function(l){
  var t=l.firstChild;if(!t||!t.style)return;
  t.className='';
  var di=l.scrollWidth-l.clientWidth;
  if(di>1){t.style.setProperty('--d',-di+'px');t.className='mnumv';}
 });
}
var devUnlock=null; // aggiunge la voce «Sviluppatore» al menu (si sblocca con 5 tocchi sulla versione, vedi srcPanel)
var MenuCtl=L.Control.extend({options:{position:'topleft'},onAdd:function(){
 var w=L.DomUtil.create('div','mnuw');
 mnuB=wpH('a',{tabindex:'0',id:'mnub',title:'Menu','aria-label':'Menu',role:'button'});
 mnuB.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7H20M4 12H20M4 17H20"/></svg>';
 mnuD=wpH('div',{id:'mnud'});
 function item(label,svg,fn){
  var a=wpH('a',{tabindex:'0',class:'mnui',role:'button'}),lab=wpH('span',{class:'mnul'});lab.appendChild(wpH('span',{text:label}));
  a.innerHTML=svg;a.appendChild(lab);a._lab=lab;
  a.addEventListener('click',function(e){if(e&&e.preventDefault)e.preventDefault();mnuClose();fn();});
  mnuD.appendChild(a);return a;
 }
 // voci in ordine d’uso; «mnus» disegna la riga più spessa alla fine di un gruppo
 function fine(a){a.className+=' mnus';}
 item('Waypoint',MNU_SVG.list,wpList);
 item('Itinerari',MNU_SVG.route,itList);
 fine(item('Tracce',MNU_SVG.track,trkList));
 item('Mappa',MNU_SVG.orient,mapPanel);
 item('Maree',MNU_SVG.tide,tidePanel);
 fine(item('Checklist',MNU_SVG.check,clList));
 item('Personalizza barca e rotta',MNU_SVG.boat,brPanel);
 fine(item('Impostazioni',MNU_SVG.set,settingsPanel));
 item('Info e sicurezza',MNU_SVG.info,srcPanel);
 devUnlock=function(){if(devUnlock.done)return;devUnlock.done=true;item('Sviluppatore',MNU_SVG.dev,devPanel);};
 if(lsGet('isobate_dev')==='1')devUnlock();
 mnuB.addEventListener('click',function(e){if(e&&e.preventDefault)e.preventDefault();mnuToggle();});
 w.appendChild(mnuB);w.appendChild(mnuD);
 L.DomEvent.disableClickPropagation(w);return w;
}});
function mapBtn(id,title,svg,fn,ref){
 return L.Control.extend({options:{position:'topleft'},onAdd:function(){
  var d=L.DomUtil.create('div','leaflet-bar'),a=L.DomUtil.create('a','',d);
  a.tabIndex=0;a.id=id;a.title=title;a.setAttribute('role','button');a.setAttribute('aria-label',title);a.innerHTML=svg;
  L.DomEvent.disableClickPropagation(d);
  L.DomEvent.on(a,'click',function(e){L.DomEvent.preventDefault(e);fn();});
  if(ref)ref(a);return d;
 }});
}
var WpBtnCtl=mapBtn('wpnew','Nuovo waypoint','<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 22V3"/><path d="M5 4H16L13 8L16 12H5" fill="currentColor"/><path d="M17 17v6M14 20h6"/></svg>',wpHere);
// menu rapido: riquadro piccolo sotto il fulmine; i tasti ON/OFF lo lasciano aperto. «menuOpen» vale per entrambi i menu.
var qkD=null,qkCl=null;
function qkToggle(){
 var era=qkOpen;mnuClose();if(era)return;
 menuOpen=true;qkOpen=true;
 try{if(!(history.state&&(history.state.mn||history.state.wp)))history.pushState({mn:1},'');}catch(e){}
 qkCl.textContent='Checklist ('+CL.length+')';qkD.style.display='block';quickMark();
 if(typeof notteEtichetta==='function')notteEtichetta(qkD);
}
var QuickCtl=L.Control.extend({options:{position:'topleft'},onAdd:function(){
 var w=L.DomUtil.create('div','qkw'),bar=L.DomUtil.create('div','leaflet-bar',w);
 qkBtn=wpH('a',{tabindex:'0',id:'qkb',title:'Strumenti rapidi','aria-label':'Strumenti rapidi',role:'button'});
 qkBtn.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"><path d="M13 2L4.5 13.5H11L10 22L19.5 10H13L13 2Z"/></svg>';
 qkD=wpH('div',{id:'qkd'});
 function riga(label,svg,fn,id){
  var a=wpH('a',{tabindex:'0',class:'mnui',role:'button'}),lab=wpH('span',{text:label});
  a.innerHTML=svg;a.appendChild(lab);
  if(id){qkSw[id]=wpH('b',{class:'qksw'});a.appendChild(qkSw[id]);}
  a.addEventListener('click',function(e){if(e&&e.preventDefault)e.preventDefault();if(id)vibra('corta');fn();});
  qkD.appendChild(a);return lab;
 }
 riga('Registra traccia',MNU_SVG.rec,function(){if(trkCur)askConfirm('Fermare la registrazione?','La traccia verrà salvata fin qui.','Ferma e salva',trkStop);else trkStart();},'rec');
 QUICK_TOOLS.forEach(function(q){riga(q[1],MNU_SVG[q[0]]||MNU_SVG.band,function(){quickSet(q[0],!quickTools[q[0]]);},q[0]);});
 qkCl=riga('Checklist',MNU_SVG.check,function(){mnuClose();clList();});
 var ntL=riga('Modalità notte',MNU_SVG.notte,function(){if(typeof notteTocco==='function'){notteTocco();ntL.textContent='Modalità notte · '+(notteP?'accesa':'spenta');}});
 qkBtn.addEventListener('click',function(e){if(e&&e.preventDefault)e.preventDefault();qkToggle();});
 bar.appendChild(qkBtn);w.appendChild(qkD);quickMark();
 L.DomEvent.disableClickPropagation(w);return w;
}});
map.addControl(new WpBtnCtl());
map.addControl(new QuickCtl());
map.addControl(new MenuCtl());
map.on('click',function(){mnuClose();}); // senza argomento: Leaflet passerebbe l’evento e il passo indietro della cronologia verrebbe saltato

// Tasto o gesto «indietro» nell’APK (plugin @capacitor/app): chiude un livello alla volta (avviso, scelta su mappa, fumetto, scheda interna, scheda, menu)
// e, a mappa libera, chiede se uscire. Senza il plugin (sito, APK vecchio) resta la gestione con la cronologia di prima, senza domanda di uscita.
var natApp=null;
function backPress(){
 var e=document.getElementById('esc'),a=document.getElementById('avv'),b,i;
 if(document.getElementById('splash'))return;
 if(document.getElementById('cnf')){document.body.removeChild(document.getElementById('cnf'));return;}
 if(e){document.body.removeChild(e);return;}
 if(a){document.body.removeChild(a);return;}
 if(itPicking){itPickEnd(false);return;}
 if(popOn){map.closePopup();return;}
 if(wpOpen){
  if(itInPanel&&itCloseAsk())return;
  b=wpP.getElementsByTagName('button');
  for(i=0;i<b.length;i++)if(b[i].textContent==='‹ Indietro'){b[i].click();return;}
  wpCloseP();return;
 }
 if(menuOpen){mnuClose();return;}
 var d=wpH('div',{id:'esc',role:'dialog','aria-modal':'true','aria-label':'Uscire dall’app?'});
 d.appendChild(wpH('div',{class:'avvb'},[
  wpH('h2',{text:'Uscire dall’app?'}),
  wpH('p',{text:trkCur?'C’è una registrazione in corso: uscendo viene fermata e salvata. Il GPS si ferma e l’app si chiude.':'Il GPS si ferma e l’app si chiude.'}),
  wpH('button',{type:'button',text:'Resta nell’app',on:{click:function(){if(d.parentNode)document.body.removeChild(d);}}}),
  wpH('button',{type:'button',text:'Esci',style:'background:#6b7c85',on:{click:function(){
   try{gpsStop();}catch(x){}
   setTimeout(function(){try{natApp.exitApp();}catch(x){}},600); // il tempo di finire il salvataggio dei file
  }}})
 ]));
 document.body.appendChild(d);
}
(function(){
 var ap=natPlugin('App');
 if(!ap||typeof ap.addListener!=='function'||typeof ap.exitApp!=='function')return;
 natApp=ap;
 try{ap.addListener('backButton',function(){try{backPress();}catch(x){try{ap.exitApp();}catch(y){}}});}catch(x){natApp=null;}
})();
natReady(function(){
trkLoad();trks.forEach(trkDraw);
if(trkRecovered)wpToast('La registrazione in corso alla chiusura dell’app è stata fermata e salvata: la trovi nell’elenco tracce.');
});

if(navigator.geolocation)gpsStart();
setInterval(gpsSegnale,1000); // controllo del segnale GPS (vibrazione dopo 10 s senza letture)
if(lsGet('isobate_orient')==='course')setOrient('course',true);
if(gps.bowOn)bowStart();
// l'avviso di sicurezza compare a ogni apertura nella schermata iniziale (index.html, 01-base.js, 12-avvio.js)

