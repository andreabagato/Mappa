// --- Maree: modello astronomico semplificato, tutto offline ---
// Una sola onda semidiurna legata alla Luna (periodo 12 h 25 min). Per ogni porto servono solo due numeri:
// ampiezza media (cm) e stabilimento del porto (ore: ora locale media dell'alta marea nei giorni di sizigie, es. 10.5 = 10:30).
// L'ampiezza è modulata dalla fase lunare (sizigie = maree vive, quadratura = maree morte). Quote riferite al livello medio del mare.
// Se si hanno costanti armoniche: stabilimento = 12 + ((G/2 + lon) mod 180)/14.4921, con G = fase M2 di Greenwich (gradi) e lon = longitudine est del porto.
var TIDE_T=12.4206012,TIDE_SN=0.4,TIDE_MAXD=300000;
var TIDE_NOTE='Stima astronomica orientativa al decimetro, riferita al livello medio del mare (non allo zero delle carte), senza effetto di vento e pressione.';
// nome, lat, lon, ampiezza media M2 (cm), stabilimento (ore). null = dato non ancora disponibile: il porto viene ignorato finché non è compilato
var TIDE_PORTS=[
 ['Ajaccio',41.9228,8.7628,null,null],
 ['Alessandropoli',40.8333,25.8833,null,null],
 ['Algeciras',36.1167,-5.4333,null,null],
 ['Almería',36.83,-2.4783,null,null],
 ['Ancona',43.6957,13.5089,null,null],
 ['Antalya',36.49,30.52,null,null],
 ['Bakar',45.2,14.3,null,null],
 ['Barcellona',41.3417,2.1636,null,null],
 ['Bari',41.1844,16.8627,null,null],
 ['Cagliari',39.2102,9.1143,null,null],
 ['Carloforte',39.148,8.3095,null,null],
 ['Catania',37.4981,15.0938,null,null],
 ['Ceuta',35.9,-5.3167,null,null],
 ['Chio',38.3667,26.15,null,null],
 ['Civitavecchia',42.094,11.7896,null,null],
 ['Crotone',39.15,17.17,null,null],
 ['Dubrovnik',42.6583,18.0633,null,null],
 ['Gandia',39.0157,-0.1234,null,null],
 ['Genova',44.4101,8.9255,null,null],
 ['Gibilterra',36.1483,-5.365,null,null],
 ['Hadera',32.4667,34.8833,null,null],
 ['Imperia',43.8783,8.0189,null,null],
 ['Lampedusa',35.4998,12.6044,null,null],
 ['La Spezia',44.0387,9.8646,null,null],
 ['Lero',37.2037,26.9266,null,null],
 ['Livorno',43.5463,10.2993,null,null],
 ['Palma di Maiorca',39.5603,2.6375,null,null],
 ['Marsiglia',43.2788,5.3539,null,null],
 ['Melilla',35.2906,-2.9283,null,null],
 ['Messina',38.1963,15.5635,null,null],
 ['Monaco',43.7329,7.4237,null,null],
 ['Motril',36.7203,-3.5236,null,null],
 ['Napoli',40.83,14.25,null,null],
 ['Nizza',43.6956,7.2855,null,null],
 ['Ortona',42.38,14.42,null,null],
 ['Otranto',40.1471,18.51,null,null],
 ['Palermo',38.2024,13.3821,null,null],
 ['Palinuro',40.0299,15.2753,null,null],
 ['Porto Empedocle',37.2858,13.5268,null,null],
 ['Pireo',37.9347,23.6212,null,null],
 ['Porto Torres',40.9111,8.4028,null,null],
 ['Port-Vendres',42.5536,3.1565,null,null],
 ['Rafina',37.95,24.0833,null,null],
 ['Ravenna',44.5016,12.3015,null,null],
 ['Reggio Calabria',38.1217,15.6489,null,null],
 ['Rovigno',45.0833,13.6283,null,null],
 ['Sagunto',39.6339,-0.2061,null,null],
 ['Salerno',40.6766,14.7508,null,null],
 ['Sète',43.3976,3.6991,null,null],
 ['Souda',35.5975,24.0748,null,null],
 ['Spalato',43.35,16.3,null,null],
 ['Taranto',40.4756,17.2238,null,null],
 ['Tarifa',36.0064,-5.6036,null,null],
 ['Salonicco',40.6365,22.9175,null,null],
 ['Tolone',43.1229,5.9147,null,null],
 ['Trieste',45.6,13.7,null,null],
 ['Venezia',45.4182,12.4265,null,null],
 ['Vieste',41.8881,16.177,null,null],
 ['Zara',43.9917,15.05,null,null],
 ['Alicante',38.3388,-0.4796,null,null],
 ['Skikda',37.0211,6.9278,null,null],
 ['Gabès',33.9076,10.1717,null,null],
 ['Sfax',34.7103,10.8107,null,null],
 ['Zarzis',33.4562,11.1611,null,null],
 ['Pantelleria',36.78,11.99,null,null],
 ['Tripoli',32.9629,13.2043,null,null],
 ['La Valletta (Malta)',35.852,14.536,null,null],
 ['Bar',42.0,19.0,null,null],
 ['Lefkada',38.885,20.7097,null,null],
 ['Katakolo',37.6404,21.3192,null,null],
 ['Kalamata',36.9848,22.1153,null,null],
 ['Tobruk',32.0794,24.0587,null,null],
 ['Heraklion',35.388,25.1331,null,null],
 ['Bardia',31.752,25.1538,null,null],
 ['Rodi',36.4763,28.2268,null,null],
 ['Alessandria d\'Egitto',31.25,29.89,null,null],
 ['Porto Said',31.2779,32.4007,null,null],
 ['Kyrenia',35.4051,33.3175,null,null],
 ['Famagosta',35.1154,34.0059,null,null],
];
// DATI DI PROVA INVENTATI, solo per vedere l'interfaccia (si attivano da Sviluppatore): non sono dati reali
var TIDE_DEMO=[
 ['Trieste',45.6,13.7,26,10.3],
 ['Venezia',45.4182,12.4265,22,10.1],
 ['Ancona',43.6957,13.5089,12,10.6],
 ['Bari',41.1844,16.8627,9,10.9],
 ['Taranto',40.4756,17.2238,7,11.2],
 ['Genova',44.4101,8.9255,6,9.4],
 ['Napoli',40.83,14.25,7,9.9],
 ['Cagliari',39.2102,9.1143,5,9.2],
 ['Palermo',38.2024,13.3821,5,10.2],
 ['Marsiglia',43.2788,5.3539,6,9.0],
 ['Gabès',33.9076,10.1717,53,11.0],
 ['Gibilterra',36.1483,-5.365,40,2.0],
];
var tideDemo=lsGet('isobate_tide_demo')==='1',tideSel=lsGet('isobate_tide_port')||'auto',tideShown=false,tideTimer=0;
function tideCand(){return tideDemo?TIDE_DEMO:TIDE_PORTS.filter(function(q){return q[3]!=null&&q[4]!=null;});}
function tideL(st){return ((st-12)%TIDE_T+TIDE_T)%TIDE_T;}
// parametri della marea in un punto: porto scelto a mano oppure interpolazione sui 3 porti più vicini (pesi 1/distanza², ritardo come media circolare)
function tideAt(lat,lon,sel){
 var list=tideCand();if(!list.length)return null;
 var pos={lat:lat,lng:lon},ds=list.map(function(q){return {p:q,d:wpDist(pos,{lat:q[1],lng:q[2]})};}).sort(function(a,b){return a.d-b.d;});
 if(sel&&sel!=='auto'){var f=ds.filter(function(x){return x.p[0]===sel;})[0];if(f)return {name:f.p[0],d:f.d,a:f.p[3]/100,L:tideL(f.p[4]),lon:f.p[2],manual:true};}
 var near=ds[0];if(near.d>TIDE_MAXD)return {far:true,name:near.p[0],d:near.d};
 var W=0,A=0,X=0,Y=0;
 ds.slice(0,3).filter(function(x){return x.d<=TIDE_MAXD;}).forEach(function(x){var w=1/Math.pow(Math.max(x.d,2000),2),th=2*Math.PI*tideL(x.p[4])/TIDE_T;W+=w;A+=w*x.p[3]/100;X+=w*Math.cos(th);Y+=w*Math.sin(th);});
 var th2=Math.atan2(Y,X);
 return {name:near.p[0],d:near.d,a:A/W,L:((th2/(2*Math.PI)*TIDE_T)%TIDE_T+TIDE_T)%TIDE_T,lon:lon};
}
function tideEl(t){return (((t-MOON_REF)%MOON_SYN)+MOON_SYN)%MOON_SYN/MOON_SYN*360;}
// quota (m) sul livello medio all'istante t (ms)
function tideH(t,pr){
 var el=tideEl(t),H=15*((((t/3600000)%24)+24)%24-12)-el+pr.lon;
 return pr.a*(1+TIDE_SN*Math.cos(2*el*DEG))*Math.cos(2*(H-14.4921*pr.L)*DEG);
}
function tideRate(t,pr){return (tideH(t+300000,pr)-tideH(t-300000,pr))*6;}
// 1 sale, -1 scende, 0 stanca (variazione sotto 4 cm/ora)
function tideDir(t,pr){var r=tideRate(t,pr);return Math.abs(r)<0.04?0:(r>0?1:-1);}
// alte e basse tra t0 e t0+ore: [{t,h,hi}]
function tideExt(t0,pr,hours){
 var st=180000,n=Math.ceil(hours*3600000/st),h=[],out=[],i;
 for(i=-1;i<=n+1;i++)h.push(tideH(t0+i*st,pr));
 for(i=1;i<=n;i++){
  var a=h[i-1],b=h[i],c=h[i+1];
  if((b>a&&b>=c)||(b<a&&b<=c)){var den=a-2*b+c,dx=den?0.5*(a-c)/den:0;out.push({t:t0+(i-1)*st+dx*st,h:b-0.25*(a-c)*dx,hi:b>a});}
 }
 return out;
}
function tideFmt(h){var r=Math.round(h*10)/10;return r===0?'0,0 m':(r>0?'+':'−')+Math.abs(r).toFixed(1).replace('.',',')+' m';}
function tideHM(t){var d=new Date(t);return pad2(d.getHours())+':'+pad2(d.getMinutes());}
function tideDay(t,now){var a=new Date(t),b=new Date(now);return (a.getDate()===b.getDate()&&a.getMonth()===b.getMonth())?'':(a>b?' (domani)':' (ieri)');}
function tideIn(ms){var m=Math.max(0,Math.round(ms/60000));return 'tra '+(m<60?m+' min':Math.floor(m/60)+' h '+pad2(m%60)+' min');}
function tideMoon(t){var c=Math.cos(2*tideEl(t)*DEG);return {emo:MOON_EMO[moonPhase(t)],name:MOON_NAMES[moonPhase(t)],state:c>=0.6?'maree vive (sizigie)':(c<=-0.6?'maree morte (quadratura)':'maree intermedie')};}
// grafico delle 24 ore (da 6 h fa a 18 h avanti) calcolato sui valori non arrotondati
function tideChart(now,pr){
 var W=320,Hh=200,L=10,R=10,T=30,B=34,pw=W-L-R,ph=Hh-T-B,t0=now-6*3600000,t1=t0+24*3600000,pts=[],mx=0,t,i;
 for(t=t0;t<=t1+1;t+=600000){var hv=tideH(t,pr);pts.push([t,hv]);if(Math.abs(hv)>mx)mx=Math.abs(hv);}
 var half=Math.max(0.25,mx*1.2);
 function X(tt){return L+(tt-t0)/(t1-t0)*pw;}
 function Y(v){return T+(1-(v+half)/(2*half))*ph;}
 var f=function(v){return v.toFixed(1);},d=pts.map(function(q,k){return (k?'L':'M')+f(X(q[0]))+' '+f(Y(q[1]));}).join('');
 var o='<svg viewBox="0 0 '+W+' '+Hh+'" width="100%" role="img" aria-label="Grafico della marea nelle 24 ore" style="display:block;font-family:inherit">';
 var dt=new Date(t0);dt.setMinutes(0,0,0);dt.setHours(Math.ceil((dt.getHours()+1)/3)*3);
 for(t=dt.getTime();t<=t1;t+=10800000){var xx=X(t);o+='<line x1="'+f(xx)+'" y1="'+T+'" x2="'+f(xx)+'" y2="'+(Hh-B)+'" stroke="#dbe5ea" stroke-width="1"/><text x="'+f(xx)+'" y="'+(Hh-10)+'" font-size="10" fill="#5b6b75" text-anchor="middle">'+pad2(new Date(t).getHours())+'</text>';}
 o+='<path d="'+d+'L'+f(X(t1))+' '+f(Y(0))+'L'+f(X(t0))+' '+f(Y(0))+'Z" fill="rgba(11,93,115,.16)"/>';
 o+='<line x1="'+L+'" y1="'+f(Y(0))+'" x2="'+(W-R)+'" y2="'+f(Y(0))+'" stroke="#6b7f89" stroke-width="1" stroke-dasharray="4 3"/><text x="'+(L+2)+'" y="'+f(Y(0)-3)+'" font-size="9" fill="#6b7f89">0</text>';
 o+='<path d="'+d+'" fill="none" stroke="#0b5d73" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>';
 tideExt(t0,pr,24).forEach(function(e){
  var xx=Math.max(30,Math.min(W-30,X(e.t))),yy=Y(e.h),up=e.hi;
  o+='<circle cx="'+f(X(e.t))+'" cy="'+f(yy)+'" r="2.5" fill="#0b5d73"/><text x="'+f(xx)+'" y="'+f(up?yy-15:yy+13)+'" font-size="10" font-weight="700" fill="#12303a" text-anchor="middle">'+tideHM(e.t)+'</text><text x="'+f(xx)+'" y="'+f(up?yy-5:yy+23)+'" font-size="10" fill="#12303a" text-anchor="middle">'+tideFmt(e.h)+'</text>';
 });
 var xn=X(now);
 o+='<line x1="'+f(xn)+'" y1="'+(T-8)+'" x2="'+f(xn)+'" y2="'+(Hh-B)+'" stroke="#e8590c" stroke-width="1.5"/><circle cx="'+f(xn)+'" cy="'+f(Y(tideH(now,pr)))+'" r="3.8" fill="#e8590c" stroke="#fff" stroke-width="1"/><text x="'+f(Math.max(22,Math.min(W-22,xn)))+'" y="'+(T-12)+'" font-size="10" font-weight="700" fill="#e8590c" text-anchor="middle">Adesso</text>';
 return o+'</svg>';
}
// simbolo della marea sui waypoint: livello (0..1), direzione (1 sale, -1 scende, 0 stanca)
function wpTide(lat,lon,t){
 var pr=tideAt(lat,lon,'auto');if(!pr||pr.far)return null;
 var h=tideH(t,pr),mx=pr.a*(1+TIDE_SN);
 return {h:Math.round(h*100)/100,s:tideDir(t,pr),f:Math.round(Math.max(0,Math.min(1,(h/mx+1)/2))*100)/100};
}
function tideSvg(f,s,sz){
 var hw=15.6*f,arrow=s>0?'<path d="M19 5.5l3.2 5.5h-6.4z" fill="#0b5d73"/>':(s<0?'<path d="M19 18.5l3.2-5.5h-6.4z" fill="#0b5d73"/>':'<rect x="16" y="11" width="6" height="2" rx="1" fill="#0b5d73"/>');
 return '<svg width="'+sz+'" height="'+sz+'" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.2" y="'+(19.8-hw).toFixed(2)+'" width="6.6" height="'+hw.toFixed(2)+'" fill="#2a9bd6"/><rect x="5" y="3" width="9" height="18" rx="2" fill="none" stroke="#0b5d73" stroke-width="1.6"/><path d="M5 12H8" stroke="#0b5d73" stroke-width="1.2"/>'+arrow+'</svg>';
}
function wpTideIcon(w,sz){
 if(!w.tide||typeof w.tide.f!=='number')return null;
 var e=wpH('span',{style:'flex:none;display:inline-block;line-height:0',role:'img','aria-label':'Marea al momento del punto'});
 e.innerHTML=tideSvg(w.tide.f,w.tide.s,sz);return e;
}
function tidePos(){var g=gps.last,c=map.getCenter();return g?{lat:g.lat,lng:g.lng,src:'GPS'}:{lat:c.lat,lng:c.lng,src:'centro mappa'};}
function tidePanel(){
 var bd=wpFrame('Maree'),list=tideCand();tideShown=true;
 bd.appendChild(wpH('p',{style:'margin:0 0 10px;color:#456;font-size:calc(13px*var(--fs))',text:'Altezza e orari della marea nel punto dove ti trovi, calcolati sul telefono.'}));
 if(tideDemo)bd.appendChild(wpH('p',{style:'margin:0 0 10px;color:#b42318;font-weight:700;font-size:calc(13px*var(--fs))',text:'DATI DI PROVA INVENTATI: non sono valori reali.'}));
 var note=wpH('div',{class:'uex',text:TIDE_NOTE});
 if(!list.length){
  var s0=wpH('div',{class:'usec'});s0.appendChild(wpH('div',{text:'Dati di marea non ancora disponibili: la tabella dei porti è in preparazione.'}));bd.appendChild(s0);
  var s9=wpH('div',{class:'usec'});s9.appendChild(note);bd.appendChild(s9);return;
 }
 var zone=wpH('div',{class:'uex'}),selP=selectRow([['auto','Automatico (GPS o centro mappa)']].concat(list.map(function(q){return q[0];}).sort(function(a,b){return a.localeCompare(b,'it');}).map(function(n){return [n,n];})),tideSel,function(v){tideSel=v;lsSet('isobate_tide_port',v);upd();},'Porto');
 var s1=wpH('div',{class:'usec'},[wpH('div',{class:'ut',text:'Porto'}),selP,zone]);bd.appendChild(s1);
 var big=wpH('div',{style:'font-size:calc(34px*var(--fs));font-weight:800;line-height:1.1;color:#12303a'}),stat=wpH('div',{style:'font-size:calc(18px*var(--fs));font-weight:700;color:#0b5d73;margin-top:2px'}),
  nh=wpH('div',{style:'margin-top:10px'}),nl=wpH('div',{style:'margin-top:4px'}),mn=wpH('div',{style:'margin-top:10px;color:#456'});
 var s2=wpH('div',{class:'usec'},[wpH('div',{class:'ut',text:'Adesso'}),big,stat,nh,nl,mn]);bd.appendChild(s2);
 var chart=wpH('div',{}),s3=wpH('div',{class:'usec'},[wpH('div',{class:'ut',text:'Prossime 24 ore'}),chart]);bd.appendChild(s3);
 var s4=wpH('div',{class:'usec'});s4.appendChild(note);bd.appendChild(s4);
 function upd(){
  var ps=tidePos(),pr=tideAt(ps.lat,ps.lng,tideSel),t=Date.now();
  if(!pr||pr.far){zone.textContent=pr?'Nessun porto con dati nelle vicinanze: il più vicino è '+pr.name+' a '+wpFmtDist(pr.d)+'.':'';big.textContent='';stat.textContent='';nh.textContent='';nl.textContent='';mn.textContent='';chart.innerHTML='';return;}
  zone.textContent=(pr.manual?'Porto: ':'Zona: ')+pr.name+' · '+wpFmtDist(pr.d)+' · posizione: '+ps.src;
  var h=tideH(t,pr),dir=tideDir(t,pr),ex=tideExt(t,pr,26),hi=ex.filter(function(e){return e.hi;})[0],lo=ex.filter(function(e){return !e.hi;})[0],m=tideMoon(t);
  big.textContent=tideFmt(h);stat.textContent=dir>0?'▲ Sale':(dir<0?'▼ Scende':'● Stanca');
  nh.textContent=hi?'Prossima alta: '+tideHM(hi.t)+tideDay(hi.t,t)+' · '+tideFmt(hi.h)+' ('+tideIn(hi.t-t)+')':'';
  nl.textContent=lo?'Prossima bassa: '+tideHM(lo.t)+tideDay(lo.t,t)+' · '+tideFmt(lo.h)+' ('+tideIn(lo.t-t)+')':'';
  mn.textContent=m.emo+' '+m.name+' · '+m.state;
  chart.innerHTML=tideChart(t,pr);
 }
 clearTimeout(tideTimer);
 (function loop(){if(!tideShown)return;upd();tideTimer=setTimeout(loop,30000);})();
}
// --- fine Maree ---
