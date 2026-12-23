// --- Maree: previsione astronomica per armoniche, tutto offline ---
// Somma di 8 componenti (M2 S2 N2 K2 K1 O1 P1 Q1): per ognuna ampiezza e fase di Greenwich dei mareografi italiani, argomenti astronomici calcolati dalla data
// e correzioni nodali. Provata contro il predittore @neaps/tide-predictor (stesse costanti): scarto massimo 0,6 mm su 5 porti, anni 2026–2035 (vedi prove t17).
// Rispetto alla previsione con tutte le componenti (senza il ciclo stagionale SA/SSA) lo scarto medio è circa 1 cm. Quote riferite al livello medio del mare.
var TIDE_MAXD=300000;
var TIDE_NOTE='Previsione astronomica orientativa, calcolata sul telefono con 8 componenti armoniche dei mareografi italiani e riferita al livello medio del mare (non allo zero delle carte). Non comprende vento e pressione, che nel Mediterraneo possono cambiare il livello più della marea, né il ciclo stagionale del livello del mare.';
var TIDE_CREDIT='Dati di marea: costanti armoniche TICON-4 (Hart-Davis, M., Dettmering, D., Seitz, F., 2025, «TICON-4: TIdal CONstants based on GESLA-4 sea-level records», SEANOE, https://doi.org/10.17882/109129), ricavate dai mareografi della Rete Mareografica Nazionale di ISPRA (Istituto Superiore per la Protezione e la Ricerca Ambientale) e, per Trieste, dall’UHSLC; distribuite dal database Neaps (https://github.com/openwatersio/tide-database) con licenza Creative Commons Attribution 4.0 (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/). Modifiche: sono state scelte 34 stazioni e 8 componenti, i valori sono arrotondati e usati in un calcolo semplificato. Gli autori dei dati non approvano quest’app. I dati sono forniti «così come sono», senza garanzie.';
// componenti: nome, numeri di Doodson (τ, s, h, p) e fase fissa in gradi; fattore massimo dei fattori nodali (per la scala dell'icona)
var TIDE_K=[['M2',2,0,0,0,0],['S2',2,2,-2,0,0],['N2',2,-1,0,1,0],['K2',2,2,0,0,0],['K1',1,1,0,0,-90],['O1',1,-1,0,0,90],['P1',1,1,-2,0,90],['Q1',1,-2,0,1,90]],TIDE_FM=[1.04,1,1.04,1.32,1.12,1.21,1,1.21];
// nome, lat, lon, [ampiezza (mm), fase di Greenwich (°)] per M2 S2 N2 K2 K1 O1 P1 Q1. Solo le 34 stazioni italiane con licenza CC BY 4.0 (uso commerciale ammesso); generata da tests/maree/genera.mjs
var TIDE_PORTS=[
 ['Ancona',43.6248,13.5065,[66,304,36,317.2,12,298.8,10,311.8,129,72.1,40,61.2,41,66.7,7,74.6]],
 ['Anzio',41.4469,12.6348,[113,231.8,42,252.9,24,218.6,12,249.9,27,194.8,11,106.4,9,186,2,21.9]],
 ['Bari',41.1402,16.866,[91,75.4,57,82,15,73.9,17,76.5,49,51.6,17,35.8,15,47.6,3,58.8]],
 ['Cagliari',39.2102,9.1143,[84,235.2,30,260.2,17,219.6,9,253.2,29,182.3,15,105.3,8,172.5,3,39.9]],
 ['Carloforte',39.148,8.3095,[70,230.2,28,250.8,14,217.8,8,245,38,183.8,17,107.7,12,177,2,26.9]],
 ['Catania',37.4981,15.0938,[56,57.8,31,64.1,10,56.7,8,57.4,17,38.7,8,40.6,4,36.1,2,62.6]],
 ['Civitavecchia',42.094,11.7896,[95,239.4,34,258.7,20,226.4,10,257.5,23,194.9,10,104.9,7,188.1,2,28]],
 ['Crotone',39.0836,17.1371,[62,66.3,34,70.5,11,66.1,9,67.5,19,44.4,9,33.1,7,30.3,2,70.9]],
 ['Gaeta',41.21,13.5897,[115,234.9,43,256.3,23,220.4,12,248.1,28,199.8,9,111.6,8,191.5,2,13.8]],
 ['Genova',44.4101,8.9255,[85,222.1,33,238.9,17,211.8,10,235.3,35,186,16,107.1,12,178.4,2,25.6]],
 ['Ginostra',38.7852,15.1908,[112,234.4,43,254.4,23,220.3,11,253.4,26,191.9,8,118.1,8,231.3,2,357.9]],
 ['Imperia',43.8783,8.0189,[72,233.3,27,251.3,15,222.1,7,250.3,32,191.6,15,114,11,183.7,2,42.8]],
 ['La Spezia',44.0966,9.8576,[87,228,34,245,18,217.3,10,241.4,35,190.7,15,112,11,186.5,2,15.9]],
 ['Lampedusa',35.4998,12.6044,[74,41.3,50,56.6,11,46.5,15,52,7,358.5,7,82.3,1,5.8,3,55.8]],
 ['Livorno',43.5463,10.2993,[86,226,33,243.1,18,214.9,9,239.3,33,181.7,14,104.6,11,173.8,2,28.6]],
 ['Marina di Campo',42.7426,10.2383,[105,231.3,38,251.3,22,217.9,11,246,27,180.9,15,100.3,8,176.6,3,36.1]],
 ['Messina',38.1963,15.5635,[44,352.7,24,16.9,6,339.9,9,2.2,7,283.4,8,44.8,4,24.9,3,36.5]],
 ['Napoli',40.8414,14.2692,[113,233.7,42,254.6,23,219.8,12,251.6,28,202.8,9,113.8,9,192.3,2,14.5]],
 ['Ortona',42.3559,14.4149,[67,62.6,47,71.5,10,59.5,14,68.2,88,67.5,29,56.6,28,62.5,5,73.6]],
 ['Palermo',38.1214,13.3713,[112,235.5,42,258.3,23,221,11,254.5,29,196.1,10,115.8,8,193,2,22.5]],
 ['Palinuro',40.0299,15.2753,[120,232.6,45,252.9,24,219.2,13,248.7,29,200.3,8,117.2,9,194.2,2,11.5]],
 ['Ponza',40.8952,12.9656,[113,232,42,253,23,217.7,12,249.9,28,194.7,10,105.7,9,188,3,19.9]],
 ['Porto Empedocle',37.2858,13.5268,[46,71.6,33,67.2,9,88.5,9,59.4,15,90.6,12,66.8,6,96.3,2,61.1]],
 ['Porto Torres',40.8422,8.4039,[70,245.5,28,266.7,14,234.9,8,267.1,35,197.6,16,120.3,11,190,2,42.3]],
 ['Ravenna',44.4921,12.2829,[167,273.1,98,280.5,29,271.1,29,275.9,161,67.8,50,56.9,52,63.2,9,74]],
 ['Reggio Calabria',38.1217,15.6489,[63,63.5,30,68.4,12,64.5,9,62,14,40.6,10,45.8,6,37.6,2,54.9]],
 ['Salerno',40.6766,14.7508,[118,230.9,44,251.3,24,217.5,12,246.8,28,198.7,9,112.2,9,190.2,2,12.1]],
 ['San Benedetto del Tronto',42.9551,13.8898,[56,51.5,41,62.7,9,46.7,12,59.8,94,71.9,30,60.4,30,66.3,5,77.7]],
 ['Sciacca',37.2212,13.0765,[43,91,31,81.2,9,107.5,9,74.7,20,87.1,12,67.9,7,77.2,2,61.8]],
 ['Strombolicchio',38.8175,15.2516,[116,234.1,44,255.5,25,220.7,11,249.7,28,200.2,8,120,10,190.9,3,9]],
 ['Taranto',40.4756,17.2238,[65,68.9,34,73.4,12,68.3,10,69,20,37.8,9,30.6,7,30.3,2,60.8]],
 ['Trieste',45.647,13.76,[256,252.6,153,259.7,43,251.8,47,252.3,176,58.6,52,49.5,57,55.1,10,67]],
 ['Venezia',45.4182,12.4265,[233,262.2,139,268.6,39,261.3,42,265.1,174,63,53,52.9,56,60.4,9,69.3]],
 ['Vieste',41.8881,16.177,[94,72.2,60,79.6,15,69.8,18,74,52,75.1,18,59.7,17,68.7,3,76.3]],
];
var tideSel=lsGet('isobate_tide_port')||'auto',tideShown=false,tideTimer=0;
function tideCand(){return TIDE_PORTS;}
// costanti in un punto: media (pesi 1/distanza²) dei 3 porti più vicini, componente per componente come numero complesso (ampiezza e fase insieme); oppure il porto scelto a mano
function tideMix(ps){
 var c=[],mx=0,i,j,X,Y,W,a,g;
 for(i=0;i<8;i++){X=0;Y=0;W=0;for(j=0;j<ps.length;j++){a=ps[j].p[3][2*i]/1000;g=ps[j].p[3][2*i+1]*DEG;W+=ps[j].w;X+=ps[j].w*a*Math.cos(g);Y+=ps[j].w*a*Math.sin(g);}
  X/=W;Y/=W;a=Math.sqrt(X*X+Y*Y);c.push([a,(Math.atan2(Y,X)/DEG+360)%360]);mx+=a*TIDE_FM[i];}
 return {c:c,mx:mx};
}
function tideAt(lat,lon,sel){
 var list=tideCand();if(!list.length)return null;
 var pos={lat:lat,lng:lon},ds=list.map(function(q){return {p:q,d:wpDist(pos,{lat:q[1],lng:q[2]})};}).sort(function(a,b){return a.d-b.d;}),m;
 if(sel&&sel!=='auto'){var f=ds.filter(function(x){return x.p[0]===sel;})[0];if(f){m=tideMix([{p:f.p,w:1}]);return {name:f.p[0],d:f.d,c:m.c,mx:m.mx,manual:true};}}
 var near=ds[0];if(near.d>TIDE_MAXD)return {far:true,name:near.p[0],d:near.d};
 m=tideMix(ds.slice(0,3).filter(function(x){return x.d<=TIDE_MAXD;}).map(function(x){return {p:x.p,w:1/Math.pow(Math.max(x.d,2000),2)};}));
 return {name:near.p[0],d:near.d,c:m.c,mx:m.mx};
}
function tideEl(t){return (((t-MOON_REF)%MOON_SYN)+MOON_SYN)%MOON_SYN/MOON_SYN*360;}
// quota (m) sul livello medio all'istante t (ms): somma di 8 componenti armoniche, ognuna con ampiezza, fase di Greenwich e correzioni nodali (f, u)
function tideNod(N){
 var n=N*DEG,c1=Math.cos(n),c2=Math.cos(2*n),c3=Math.cos(3*n),s1=Math.sin(n),s2=Math.sin(2*n),s3=Math.sin(3*n);
 var fm=1.0004-0.0373*c1+0.0002*c2,um=-2.14*s1,fk2=1.0241+0.2863*c1+0.0083*c2,uk2=-17.74*s1+0.68*s2-0.04*s3,fk1=1.0060+0.1150*c1-0.0088*c2+0.0006*c3,uk1=-8.86*s1+0.68*s2-0.07*s3,fo=1.0089+0.1871*c1-0.0147*c2+0.0014*c3,uo=10.80*s1-1.34*s2+0.19*s3;
 return {f:[fm,1,fm,fk2,fk1,fo,1,fo],u:[um,0,um,uk2,uk1,uo,0,uo]};
}
function tideH(t,pr){
 var d=t/86400000+2440587.5-2451545,T=d/36525,hr=((t/3600000)%24+24)%24,
  s=218.3164477+481267.88123421*T-0.0015786*T*T,h=280.46645+36000.76983*T+0.0003032*T*T,p=83.3532465+4069.0137287*T-0.01032*T*T,N=125.04452-1934.136261*T+0.0020708*T*T,
  tau=180+15*hr+h-s,nd=tideNod(N),y=0,i,k,v;
 for(i=0;i<8;i++){k=TIDE_K[i];v=k[1]*tau+k[2]*s+k[3]*h+k[4]*p+k[5]+nd.u[i];y+=nd.f[i]*pr.c[i][0]*Math.cos((v-pr.c[i][1])*DEG);}
 return y;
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
function tideCm(h){return Math.round(h*100);}
function tideFmt(h){var r=tideCm(h);return (r>0?'+':(r<0?'−':''))+Math.abs(r)+' cm';}
function tideHM(t){var d=new Date(t);return pad2(d.getHours())+':'+pad2(d.getMinutes());}
function tideDay(t,now){var a=new Date(t),b=new Date(now);return (a.getDate()===b.getDate()&&a.getMonth()===b.getMonth())?'':(a>b?' (domani)':' (ieri)');}
function tideIn(ms){var m=Math.max(0,Math.round(ms/60000));return 'tra '+(m<60?m+' min':Math.floor(m/60)+' h '+pad2(m%60)+' min');}
function tideMoon(t){var c=Math.cos(2*tideEl(t)*DEG);return {emo:MOON_EMO[moonPhase(t)],name:MOON_NAMES[moonPhase(t)],state:c>=0.6?'maree vive (sizigie)':(c<=-0.6?'maree morte (quadratura)':'maree intermedie')};}
// una giornata (k = 0 oggi … 4) a passi di 10 minuti, da mezzanotte a mezzanotte
function tideDayData(now,pr,k){
 var d=new Date(now),t0=new Date(d.getFullYear(),d.getMonth(),d.getDate()+k).getTime(),n=Math.round((new Date(d.getFullYear(),d.getMonth(),d.getDate()+k+1).getTime()-t0)/600000),v=[],i;
 for(i=0;i<=n;i++)v.push(tideH(t0+i*600000,pr));
 return {t0:t0,n:n,v:v,ex:tideExt(t0,pr,n/6).map(function(e){return {t:Math.round(e.t/600000)*600000,h:e.h,hi:e.hi};})};
}
// grafico della giornata: asta rossa sull'ora scelta (ts); solo oggi, punto blu fisso su adesso
function tideChart(day,pr,ts,now){
 var W=360,H=250,L=34,R=12,T=24,B=50,pw=W-L-R,ph=H-T-B,t1=day.t0+day.n*600000,mx=0,i,c;
 for(i=0;i<=day.n;i++)mx=Math.max(mx,Math.abs(day.v[i])*100);
 var half=Math.max(25,Math.ceil(mx*1.2/5)*5),st=half>40?20:10,f=function(x){return x.toFixed(1);};
 function X(t){return L+(t-day.t0)/(t1-day.t0)*pw;}
 function Y(m){return T+(half-m*100)/(2*half)*ph;}
 function tideTx(x,y,col,s,a,b){return '<text x="'+f(x)+'" y="'+f(y)+'" font-size="12" fill="'+col+'" text-anchor="'+(a||'middle')+'"'+(b?' font-weight="700"':'')+'>'+s+'</text>';}
 var o='<svg viewBox="0 0 '+W+' '+H+'" width="100%" role="img" aria-label="Curva di marea della giornata: scorri per scegliere l’ora" style="display:block;font-family:inherit">';
 for(c=-Math.floor(half/st*2)*st/2;c<=half;c+=st/2){
  o+='<path d="M'+L+' '+f(Y(c/100))+'H'+(W-R)+'" stroke="#c3d2d9" stroke-width="'+(c===0?1.8:0.5)+'"/>';
  if(c%st===0)o+=tideTx(L-5,Y(c/100)+4,'#506a74',(c>0?'+':(c<0?'−':''))+Math.abs(c),'end');
 }
 for(i=0;i<=day.n;i+=18){var h=new Date(day.t0+i*600000).getHours();o+='<path d="M'+f(X(day.t0+i*600000))+' '+T+'V'+(H-B)+'" stroke="#dbe5ea" stroke-width="0.8"/>'+tideTx(X(day.t0+i*600000),H-B+16,'#506a74',i&&!h?'24':pad2(h));}
 var d=day.v.map(function(v,k){return (k?'L':'M')+f(X(day.t0+k*600000))+' '+f(Y(v));}).join('');
 o+='<path d="'+d+'L'+f(X(t1))+' '+f(Y(0))+'L'+L+' '+f(Y(0))+'Z" fill="rgba(11,93,115,.16)"/>';
 var oggi=now>=day.t0&&now<t1,xn=X(now);
 if(oggi)o+='<rect x="'+L+'" y="'+T+'" width="'+f(xn-L)+'" height="'+ph+'" fill="#8aa0a8" opacity=".18"/><path d="M'+f(xn)+' '+(T-6)+'V'+(H-B)+'" stroke="#10245c" stroke-width="1.6" stroke-dasharray="5 4"/>';
 o+='<path d="'+d+'" fill="none" stroke="#0b5d73" stroke-width="2.6" stroke-linejoin="round"/>';
 day.ex.forEach(function(e){o+='<circle cx="'+f(X(e.t))+'" cy="'+f(Y(e.h))+'" r="3" fill="#0b5d73"/>'+tideTx(Math.max(L+12,Math.min(W-R-12,X(e.t))),Y(e.h)+(e.hi?-8:17),'#12303a',tideFmt(e.h).replace(' cm',''),'middle',true);});
 if(oggi){var yn=Y(tideH(now,pr));o+='<circle cx="'+f(xn)+'" cy="'+f(yn)+'" r="11" fill="#10245c" opacity=".18"/><circle class="tnow" cx="'+f(xn)+'" cy="'+f(yn)+'" r="6" fill="#10245c" stroke="#fff" stroke-width="2"/>'+tideTx(Math.max(L+22,Math.min(W-R-22,xn)),11,'#10245c','adesso','middle',true);}
 var xs=X(ts),xk=Math.max(L+2,Math.min(W-R-22,xs));
 o+='<path class="tcur" d="M'+f(xs)+' '+(T-10)+'V'+(H-22)+'" stroke="#c62828" stroke-width="2.6"/><circle cx="'+f(xs)+'" cy="'+f(Y(tideH(ts,pr)))+'" r="5" fill="#fff" stroke="#c62828" stroke-width="3"/><rect x="'+f(xk-22)+'" y="'+(H-26)+'" width="44" height="24" rx="12" fill="#c62828"/>'+tideTx(xk,H-10,'#fff','◂ ▸','middle',true);
 return o+'</svg>';
}
// simbolo della marea sui waypoint: livello (0..1), direzione (1 sale, -1 scende, 0 stanca)
function wpTide(lat,lon,t){
 var pr=tideAt(lat,lon,'auto');if(!pr||pr.far)return null;
 var h=tideH(t,pr),mx=pr.mx;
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
 var note=wpH('div',{class:'uex',text:TIDE_NOTE});
 if(!list.length){
  var s0=wpH('div',{class:'usec'});s0.appendChild(wpH('div',{text:'Dati di marea non ancora disponibili: la tabella dei porti è in preparazione.'}));bd.appendChild(s0);
  var s9=wpH('div',{class:'usec'});s9.appendChild(note);bd.appendChild(s9);return;
 }
 var zone=wpH('div',{style:'flex:1;min-width:0;font-size:calc(13px*var(--fs));color:#5b6b75'}),selP=selectRow([['auto','Automatico']].concat(list.map(function(q){return q[0];}).sort(function(a,b){return a.localeCompare(b,'it');}).map(function(n){return [n,n];})),tideSel,function(v){tideSel=v;lsSet('isobate_tide_port',v);upd();},'Porto','flex:none;width:11em;max-width:55%;min-height:40px;padding:4px 8px');
 var s1=wpH('div',{style:'display:flex;align-items:center;gap:10px;margin-bottom:8px'},[selP,zone]);bd.appendChild(s1);
 var GIORNI=['Dom','Lun','Mar','Mer','Gio','Ven','Sab'],dk=0,sel=null,day=null,pr=null,drag=false; // sel: ora scelta in minuti dalla mezzanotte (null = adesso)
 var tabs=wpH('div',{style:'display:flex;gap:6px'}),btn=[0,1,2,3,4].map(function(k){var e=wpH('button',{type:'button',style:''});e.addEventListener('click',function(){dk=k;upd();});tabs.appendChild(e);return e;});
 function tideBox(col,pieno){var t=wpH('div',{style:'font-size:calc(13px*var(--fs));font-weight:700'}),v=wpH('div',{style:'font-size:calc(34px*var(--fs));font-weight:800;line-height:1.15;white-space:nowrap'}),n=wpH('div',{style:'font-size:calc(13px*var(--fs));font-weight:700'});
  return {t:t,v:v,n:n,e:wpH('div',{style:'flex:1;min-width:0;border-radius:12px;padding:5px 4px;text-align:center;border:2px solid '+col+';background:'+(pieno?col:'#fff')+';color:'+(pieno?'#fff':col)},[t,v,n])};}
 var bn=tideBox('#10245c',true),bs=tideBox('#c62828',false),boxes=wpH('div',{style:'display:flex;gap:8px;margin-top:8px'},[bn.e,bs.e]),
  diff=wpH('div',{style:'margin-top:6px;text-align:center;font-weight:700;color:#12303a'}),chart=wpH('div',{style:'margin-top:6px;touch-action:pan-y;cursor:ew-resize;user-select:none'}),
  lista=wpH('div',{}),esc=wpH('div',{style:'margin-top:4px;font-weight:700;color:#12303a'}),mn=wpH('div',{style:'margin-top:4px;color:#456'});
 var s2=wpH('div',{style:'border-bottom:1px solid #dbe5ea;padding-bottom:6px'},[tabs,boxes,diff,chart,lista,esc,mn]);bd.appendChild(s2);
 var s4=wpH('div',{class:'usec'});s4.appendChild(note);bd.appendChild(s4);
 function tideScelta(now){if(sel===null&&dk===0)return now;var m=sel===null?Math.floor((now-new Date(now).setHours(0,0,0,0))/600000)*10:sel,d=new Date(day.t0);return new Date(d.getFullYear(),d.getMonth(),d.getDate(),0,m).getTime();}
 function tideOra(t){return tideHM(Math.round(t/600000)*600000);}
 function tideQuando(){ // parte che cambia mentre si scorre
  var now=Date.now(),ts=tideScelta(now),h=tideH(now,pr),hs=tideH(ts,pr),d=new Date(ts),c=tideCm(hs)-tideCm(h),m=Math.round((ts-now)/600000)*10,a=Math.abs(m),q=a<60?a+' min':a>=1440?Math.floor(a/1440)+' g '+Math.floor(a%1440/60)+' h':Math.floor(a/60)+' h'+(a%60?' '+pad2(a%60):'');
  bs.t.textContent=(dk?GIORNI[d.getDay()]+' '+d.getDate()+' · ':'Ore ')+(sel===null&&!dk?tideHM(ts):tideOra(ts));bs.v.textContent=tideFmt(hs);
  var dir=tideDir(ts,pr);bs.n.textContent=dir>0?'▲ Sale':(dir<0?'▼ Scende':'● Stanca');
  diff.textContent=!m?'Scorri sul grafico per vedere un’altra ora':'Rispetto ad adesso: '+(c>0?'+':(c<0?'−':''))+Math.abs(c)+' cm · '+(m>0?'tra '+q:q+' fa');
  chart.innerHTML=tideChart(day,pr,ts,now);
 }
 function tideScorri(e){
  if(!day||!pr)return;var r=chart.getBoundingClientRect();if(!r.width)return;
  var i=Math.round(((e.clientX-r.left)/r.width*360-34)/314*day.n),d=new Date(day.t0+Math.max(0,Math.min(day.n-1,i))*600000);
  sel=d.getHours()*60+d.getMinutes();tideQuando();
 }
 chart.addEventListener('pointerdown',function(e){drag=true;try{chart.setPointerCapture(e.pointerId);}catch(x){}tideScorri(e);});
 chart.addEventListener('pointermove',function(e){if(drag)tideScorri(e);});
 ['pointerup','pointercancel'].forEach(function(n){chart.addEventListener(n,function(){drag=false;});});
 function upd(){
  var ps=tidePos(),now=Date.now();pr=tideAt(ps.lat,ps.lng,tideSel);
  if(!pr||pr.far){zone.textContent=pr?'Nessun porto con dati nelle vicinanze: il più vicino è '+pr.name+' a '+wpFmtDist(pr.d)+'.':'';s2.style.display='none';return;}
  s2.style.display='';zone.textContent='Distante '+(ps.src==='GPS'?'da te ':'dal centro mappa ')+wpFmtDist(pr.d);
  selP.options&&selP.options[0]&&(selP.options[0].text=pr.manual?'Automatico':'Auto: '+pr.name);
  btn.forEach(function(e,k){var d=new Date(now);d.setDate(d.getDate()+k);e.innerHTML=(k?GIORNI[d.getDay()]:'Oggi')+'<br>'+d.getDate();e.setAttribute('aria-pressed',k===dk?'true':'false');
   e.style.cssText='flex:1;min-width:0;min-height:48px;padding:2px 0;border-radius:10px;border:1px solid #0b5d73;font-family:inherit;font-weight:700;font-size:calc(14px*var(--fs));background:'+(k===dk?'#0b5d73':'#fff')+';color:'+(k===dk?'#fff':'#12303a');});
  day=tideDayData(now,pr,dk);
  var h=tideH(now,pr),dir=tideDir(now,pr),m=tideMoon(day.t0+43200000),hh=day.ex.map(function(e){return tideCm(e.h);});
  bn.t.textContent='Adesso '+tideHM(now);bn.v.textContent=tideFmt(h);bn.n.textContent=dir>0?'▲ Sale':(dir<0?'▼ Scende':'● Stanca');
  lista.innerHTML=day.ex.map(function(e){return '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;padding:3px 0;border-top:1px solid #dde6e9;color:#12303a;font-variant-numeric:tabular-nums"><span>'+(e.hi?'▲ Alta':'▼ Bassa')+'</span><b style="text-align:center">'+tideHM(e.t)+'</b><b style="text-align:right">'+tideFmt(e.h)+'</b></div>';}).join('');
  var vv=day.v.map(tideCm);esc.textContent='Escursione del giorno: '+(Math.max.apply(null,vv)-Math.min.apply(null,vv))+' cm';
  mn.textContent=m.emo+' '+m.name+' · '+m.state;
  tideQuando();
 }
 clearTimeout(tideTimer);
 (function loop(){if(!tideShown)return;upd();tideTimer=setTimeout(loop,30000);})();
}
// --- fine Maree ---
