// Da zoom SAT_Z il tassello si nasconde (si vede lo sfondo blu con i colori di profondità) quando in tutti i suoi punti campione è
// mare con profondità oltre SAT_DEEP m oppure mare a più di SAT_NEAR m dalla costa. Terra, costa e basso fondale restano con la foto.
var SAT_Z=14,SAT_DEEP=500,SAT_NEAR=5000,SAT_STEP=500,satT=0;
function satTileBounds(c){
 var n=Math.pow(2,c.z);
 function lat(y){var r=Math.PI*(1-2*y/n);return 180/Math.PI*Math.atan(0.5*(Math.exp(r)-Math.exp(-r)));}
 return {n:lat(c.y),s:lat(c.y+1),w:c.x/n*360-180,e:(c.x+1)/n*360-180};
}
function depthQuick(la,lo){
 if(!T)return null;
 var Ls=['F','M','C'];
 for(var q=0;q<3;q++){
  var L=Ls[q],s=LV[L].s,st=240*s/960,ti=Math.floor((la-T.lat0)/st),tj=Math.floor((lo-T.lon0)/st),r=store[L+ti+'_'+tj];
  if(!r||r.st!==1)continue;
  var g=r.g,i=Math.round((lo-g.lon0)/g.d),j=Math.round((g.lat0-la)/g.d);
  if(i<0||j<0||i>=N||j>=N)continue;
  var d=r.depth[j*N+i];return d>0?d:null;
 }
 return null;
}
function coastPts(ct){
 if(ct.pts)return ct.pts;
 var g={},cell=0.01;
 function add(la,lo){var k=Math.floor(la/cell)+'_'+Math.floor(lo/cell),a=g[k];if(a)a.push(la,lo);else g[k]=[la,lo];}
 ct.ways.forEach(function(w){
  var p=w.ll;if(p.length<2)return;
  var cl=Math.cos(p[0]*Math.PI/180),acc=0;add(p[0],p[1]);
  for(var i=0;i+3<p.length;i+=2){
   var la1=p[i],lo1=p[i+1],la2=p[i+2],lo2=p[i+3],dy=(la2-la1)*111320,dx=(lo2-lo1)*111320*cl,len=Math.sqrt(dx*dx+dy*dy),pos=0;
   while(acc+len-pos>=SAT_STEP){pos+=SAT_STEP-acc;acc=0;var f=len>0?pos/len:0;add(la1+(la2-la1)*f,lo1+(lo2-lo1)*f);}
   acc+=len-pos;
  }
  add(p[p.length-2],p[p.length-1]);
 });
 return ct.pts={g:g,cell:cell};
}
function coastNear(la,lo,R){
 var cell=0.01,cl=Math.max(0.2,Math.cos(la*Math.PI/180)),nla=Math.ceil(R/(cell*111320)),nlo=Math.ceil(R/(cell*111320*cl)),
  ci=Math.floor(la/cell),cj=Math.floor(lo/cell),unk=false,R2=R*R;
 for(var a=ci-nla;a<=ci+nla;a++)for(var b=cj-nlo;b<=cj+nlo;b++){
  var seen={},las=[a*cell,(a+1)*cell-1e-9],los=[b*cell,(b+1)*cell-1e-9];
  for(var u=0;u<2;u++)for(var v=0;v<2;v++){
   var sk=Math.floor(las[u]-T.lat0)+'_'+Math.floor(los[v]-T.lon0);
   if(seen[sk])continue;seen[sk]=1;
   var ct=coastTiles[sk];
   if(!ct){if(coastAvail[sk])unk=true;continue;}
   var arr=coastPts(ct).g[a+'_'+b];if(!arr)continue;
   for(var i=0;i<arr.length;i+=2){var dy=(arr[i]-la)*111320,dx=(arr[i+1]-lo)*111320*cl;if(dx*dx+dy*dy<=R2)return true;}
  }
 }
 return unk?null:false;
}
function satDecide(c){
 if(!T||c.z<SAT_Z)return false;
 var b=satTileBounds(c),cy=(b.n+b.s)/2,cx=(b.w+b.e)/2,hd=Math.sqrt(Math.pow((b.n-b.s)*111320,2)+Math.pow((b.e-b.w)*111320*Math.cos(cy*Math.PI/180),2))/2,P=[],shallow=false;
 for(var i=0;i<5;i++)for(var j=0;j<5;j++){
  var la=b.s+(b.n-b.s)*i/4,lo=b.w+(b.e-b.w)*j/4,d=depthQuick(la,lo);
  if(d===null)return false;
  if(d<=SAT_DEEP){shallow=true;P.push(la,lo);}
 }
 if(shallow){
  // costa entro SAT_NEAR da un punto qualsiasi del tassello? una sola ricerca dal centro (raggio + semidiagonale) basta a escluderlo
  var any=coastNear(cy,cx,SAT_NEAR+hd+SAT_STEP/2);
  if(any===null)return false;
  if(any===true)for(var k=0;k<P.length;k+=2)if(coastNear(P[k],P[k+1],SAT_NEAR)!==false)return false;
 }
 return coastNear(cy,cx,hd+SAT_STEP/2)===false;
}
function satApply(el,c){el.style.visibility=satDecide(c)?'hidden':'';}
var SatLayer=L.TileLayer.extend({createTile:function(c,done){var t=L.TileLayer.prototype.createTile.call(this,c,done);satApply(t,c);return t;}});
// Satellite spento: serve un accordo con Esri. Il codice resta per poterlo riattivare.
var sat=new SatLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,keepBuffer:3,updateInterval:150,updateWhenIdle:false,updateWhenZooming:false,attribution:'Powered by <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a> | Sources: Esri, Vantor, Earthstar Geographics, and the GIS User Community'});
sat.attivo=false; // per riaccenderlo: true (con account e chiave Esri)
if(sat.attivo)sat.addTo(map);
function satRefresh(){
 if(!T||!map.hasLayer(sat))return;
 var z=map.getZoom();if(z<SAT_Z)return;
 for(var k in sat._tiles){var t=sat._tiles[k];if(t.coords.z===z)satApply(t.el,t.coords);}
}
function satSched(){if(satT)return;satT=setTimeout(function(){satT=0;satRefresh();},200);}
// Regole di tile.openstreetmap.org: solo online e solo le tessere che si guardano (niente scaricamento anticipato); la normale memoria temporanea
// va lasciata (è richiesta). Nell’app Android non si invia il «Referer»: l’app si identifica col nome nello User-Agent (build-apk.yml).
var apkNativa=!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());
var osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxNativeZoom:19,maxZoom:20,keepBuffer:3,updateInterval:150,updateWhenIdle:false,updateWhenZooming:false,attribution:OSM_CRED,referrerPolicy:apkNativa?'no-referrer':false});
if(lsGet('isobate_base')==='osm'){map.removeLayer(sat);osm.addTo(map);}
map.createPane('bands').style.zIndex=350;
var bandOpSaved=lsGet('isobate_bandop');
map.getPane('bands').style.opacity=(bandOpSaved!==null&&bandOpSaved!==''&&+bandOpSaved>=0&&+bandOpSaved<=100)?(+bandOpSaved/100):0.5;
map.createPane('zone').style.zIndex=420;
map.createPane('isolines').style.zIndex=450;
var lineR=L.canvas({pane:'isolines'}),osmG=L.layerGroup().addTo(map);
var T=null,covB=null,avail={},coastAvail={},store={},coastLoaded={},coastTiles={},bytes=0,N=241,errN=0,errLast='';
var LV={C:{s:16,z:0,o:0},M:{s:4,z:8,o:1},F:{s:1,z:10,o:2}};
var KIND={rock:'Scoglio',wreck:'Relitto',obstruction:'Ostacolo',reef:'Scogliera/secca',shoal:'Secca'};
var statusEl=document.getElementById('status');
function say(m){statusEl.textContent=m;}
function mercX(lon){return (lon+180)/360;}
function mercY(lat){var s=Math.sin(lat*DEG);return 0.5-Math.log((1+s)/(1-s))/(4*Math.PI);}

function dilate(src,nx,ny,K){
 var out=new Float32Array(src),seen=new Uint8Array(nx*ny),sx=new Int16Array(nx*ny),sy=new Int16Array(nx*ny),q=new Int32Array(nx*ny),h=0,t=0,i,K2=K*K;
 for(i=0;i<src.length;i++)if(src[i]>0){seen[i]=1;sx[i]=i%nx;sy[i]=(i-i%nx)/nx;q[t++]=i;}
 while(h<t){
  var c=q[h++],cx=c%nx,cy=(c-cx)/nx;
  for(var dy=-1;dy<=1;dy++)for(var dx=-1;dx<=1;dx++){
   if(!dx&&!dy)continue;var x=cx+dx,y=cy+dy;
   if(x<0||y<0||x>=nx||y>=ny)continue;var n=y*nx+x;if(seen[n])continue;
   var ex=x-sx[c],ey=y-sy[c];if(ex*ex+ey*ey>K2)continue;
   seen[n]=1;sx[n]=sx[c];sy[n]=sy[c];out[n]=out[c];q[t++]=n;
  }
 }
 return out;
}
function landSpans(ways,W,H,ox,oy,zp,st,x0){
 st=st||1;var HH=Math.ceil(H/st),rows=new Array(HH),spans=[],vc=[];
 ways.forEach(function(w){
  var p=w.m;
  for(var i=0;i<p.length-2;i+=2){
   var x1=p[i]*zp-ox,y1=(p[i+1]*zp-oy)/st,x2=p[i+2]*zp-ox,y2=(p[i+3]*zp-oy)/st;
   if(x0!==undefined&&x1!==x2&&((x1<=x0&&x2>x0)||(x2<=x0&&x1>x0)))vc.push([y1+(x0-x1)*(y2-y1)/(x2-x1),x2<x1]);
   if(y1===y2)continue;
   var a=Math.min(y1,y2),b=Math.max(y1,y2);if(b<0||a>=HH)continue;
   var r0=Math.max(0,Math.ceil(a-0.5)),r1=Math.min(HH-1,Math.ceil(b-0.5)-1),north=y2<y1;
   for(var r=r0;r<=r1;r++){var yc=r+0.5;(rows[r]||(rows[r]=[])).push([x1+(yc-y1)*(x2-x1)/(y2-y1),north?1:0]);}
  }
 });
 vc.sort(function(a,b){return a[0]-b[0];});
 var k=0;
 for(var r=0;r<HH;r++){
  var cr=rows[r];
  if(!cr){
   if(!vc.length)continue;
   while(k<vc.length&&vc[k][0]<=r+0.5)k++;
   if(k>0?vc[k-1][1]:!vc[0][1])spans.push(r,-Infinity,Infinity);
   continue;
  }
  cr.sort(function(a,b){return a[0]-b[0];});
  var ls=(cr[0][1]===1)?-Infinity:null;
  for(var q=0;q<cr.length;q++){
   if(cr[q][1]===1){if(ls!==null){spans.push(r,ls,cr[q][0]);ls=null;}}
   else if(ls===null)ls=cr[q][0];
  }
  if(ls!==null)spans.push(r,ls,Infinity);
 }
 return spans;
}
function isLandAt(lat,lon){
 var ct=coastTiles[Math.floor(lat-T.lat0)+'_'+(Math.floor(lon-T.lon0))];if(!ct)return null;
 var best=Infinity,north=null,vb=Infinity,vland=null;
 ct.ways.forEach(function(w){
  var p=w.ll;
  for(var i=0;i<p.length-2;i+=2){
   var la1=p[i],lo1=p[i+1],la2=p[i+2],lo2=p[i+3];
   if((la1<=lat&&la2>lat)||(la2<=lat&&la1>lat)){var x=lo1+(lat-la1)*(lo2-lo1)/(la2-la1);if(x>lon&&x<best){best=x;north=la2>la1;}}
   if(lo1!==lo2&&((lo1<=lon&&lo2>lon)||(lo2<=lon&&lo1>lon))){var y=la1+(lon-lo1)*(la2-la1)/(lo2-lo1),dd=Math.abs(y-lat);if(dd<vb){vb=dd;vland=(lo2>lo1)?(lat>y):(lat<y);}}
  }
 });
 return north!==null?north:vland;
}

function geo(L,ti,tj){var s=LV[L].s,st=240*s/960;return {lat0:T.lat0+(ti+1)*st,lon0:T.lon0+tj*st,d:s/960};}
function parseLevels(){
 var v=document.getElementById('levels').value.split(/[;,\s]+/).map(parseFloat).filter(function(x){return !isNaN(x)&&x>0;});
 return Array.from(new Set(v)).sort(function(a,b){return a-b;});
}
// Ogni tavolozza ha la sua terraferma (land): scura e di tinta diversa dal mare, così stacca dalle acque basse (dove confina davvero) e dalla linea bianca della costa.
var BAND_PALS=[{n:'Blu',land:'#6a502f',a:'#c9f0f2',b:'#082a5c',deep:[[500,'#0a2350'],[1000,'#1a1b55'],[2000,'#241048'],[4000,'#12082a']]},{n:'Verde mare',land:'#7b5132',a:'#d9f5e3',b:'#0a4a4a',deep:[[500,'#083a40'],[1000,'#0a2a3a'],[2000,'#0a1f30'],[4000,'#06121f']]},{n:'Viola',land:'#496336',a:'#f3e6fa',b:'#4a1a78',deep:[[500,'#3a1264'],[1000,'#2a0f50'],[2000,'#1c0a3a'],[4000,'#10061f']]},{n:'Sabbia',land:'#3e6237',a:'#fff1c9',b:'#7a2e0a',deep:[[500,'#5e220a'],[1000,'#431808'],[2000,'#2d1005'],[4000,'#1a0a03']]},{n:'Grigio',land:'#596534',a:'#f2f2f2',b:'#2b2f36',deep:[[500,'#262a30'],[1000,'#1d2025'],[2000,'#14161a'],[4000,'#0b0c0e']]}];
var bandPal=0,bandShift=0,bandK=1,bandCache={},bandT=0,BAND_MS=80; // BAND_MS: attesa prima di ridisegnare i colori (regolabile da Sviluppatore → Tempi di ridisegno)
function bandLoad(){var bp=parseInt(lsGet('isobate_bandpal'),10),bs=parseInt(lsGet('isobate_bandshift'),10);bandPal=(bp>=0&&bp<BAND_PALS.length)?bp:0;bandShift=(bs>=-100&&bs<=100)?bs:0;bandK=Math.pow(2,bandShift/100);bandCache={};}
try{bandLoad();}catch(e){bandPal=0;bandShift=0;bandK=1;bandCache={};}
function bandColorFor(p,e){if(e<=250)return d3.interpolateRgb(p.a,p.b)(Math.sqrt(e/250));var st=[[250,p.b]].concat(p.deep),c=st[st.length-1][1];for(var i=1;i<st.length;i++)if(e<=st[i][0]){c=d3.interpolateRgb(st[i-1][1],st[i][1])((e-st[i-1][0])/(st[i][0]-st[i-1][0]));break;}return c;}
function bandColor(d){var k=Math.round(d*10)/10;if(bandCache[k])return bandCache[k];return (bandCache[k]=bandColorFor(BAND_PALS[bandPal],d/bandK));}
function bandSwatch(p){return 'linear-gradient(90deg,'+p.land+' 0,'+p.land+' 15%,transparent 15%),linear-gradient(90deg,'+[0,4,16,50,120,250,700].map(function(e){return bandColorFor(p,e);}).join(',')+')';} // a sinistra la terraferma abbinata, poi il mare dal basso al profondo
function bandRedraw(){if(bandT)return;bandT=setTimeout(function(){bandT=0;render();},BAND_MS);}
function bandApply(pal,shift,save){pal=(pal>=0&&pal<BAND_PALS.length)?Math.floor(pal):0;shift=Math.max(-100,Math.min(100,Math.round(+shift||0)));bandPal=pal;bandShift=shift;bandK=Math.pow(2,shift/100);bandCache={};if(save){lsSet('isobate_bandpal',String(pal));lsSet('isobate_bandshift',String(shift));}bandRedraw();}
function allLevels(maxD){
 var base=parseLevels(),st=parseFloat(document.getElementById('step').value);
 if(!(st>0)||!base.length)return base;
 var out=base.slice(),cap=base.length+40;
 for(var v=base[base.length-1]+st;v<=maxD&&out.length<cap;v+=st)out.push(v);
 return out;
}
// --- Isobate pesca (strumento rapido): linee in più, solo linee (le fasce colorate restano quelle di prima) ---
// Nei primi 5 m non si aggiunge nulla. Livelli: ogni 1 m fino a 30, ogni 2 fino a 100, ogni 5 fino a 200, ogni 10 fino a 300, ogni 50 fino a 500, poi ogni 200 (più i multipli di 500).
// Marcate: solo la 25 m sotto i 50 m, poi ogni 50 m fino a 200 e ogni 500 m sempre.
// Zoom: le linee in più da 5 a 300 m (esclusi) compaiono a blocchi, per non risultare troppo fitte da lontano (pescaBlock): blocco 1 da zoom 12, blocco 2 da 13, blocco 3 da 14 (PESCA_ZB).
// Il disegno di tutte le linee in più si prepara appena arriva il tassello (da zoom 8, PESCA_ZP, quando esistono i tasselli medi e fini): al passaggio tra i blocchi e superando zoom 11 non si ricalcola niente, cambia solo ciò che si vede. Costa circa 2–3 volte il resto del tassello; si può alzare PESCA_ZP da Sviluppatore se pesa. Anche le linee in più oltre 300 m compaiono a blocchi (da zoom 6, 8 e 10); i livelli di base restano sempre visibili.
// Scritte sulle linee in più: la 25 m da PESCA_Z1; le altre da PESCA_ZL, a metà densità da 15 (1 ogni 2 livelli) e a un quarto tra 14 e 15 (1 ogni 4 livelli); le profonde come le altre isobate.
var PESCA_Z1=12,PESCA_ZL=14,PESCA_ZF=15,PESCA_ZP=8,PESCA_ZB=[12,13,14],PESCA_ZD=[6,8,10],PS_MAJ={color:'#ffe08a',w:1.6},PS_MIN={color:'#fff3c4',w:0.7};
// maschera: 1 = linee in più meno profonde di 300 m, 2 = linee profonde (300 m e oltre). Le profonde si calcolano ovunque (anche nei riquadri grossolani), le altre da PESCA_ZP e non nei riquadri grossolani.
function pescaMask(rec,z){return quickTools.pesca?(2|((z>=PESCA_ZP&&rec.L!=='C')?1:0)):0;}
function pescaExtra(maxD,base,pm){
 var set={},out=[],v;base.forEach(function(b){set[b]=1;});
 function add(a,b,s){for(v=a;v<=b&&v<=maxD;v+=s)if(!set[v])out.push(v);}
 if(pm&1){add(6,30,1);add(32,100,2);add(105,200,5);add(210,290,10);}
 if(pm&2){add(300,300,1);add(350,500,50);for(v=600;v<=maxD;v+=100)if((v%200===0||v%500===0)&&!set[v])out.push(v);}
 return out;
}
function pescaMajor(v){return v===25||(v>=50&&v<=200&&v%50===0)||(v>=500&&v%500===0);}
// Blocco (1, 2 o 3) in cui compare una linea in più sotto i 300 m. Blocco 1: la 25, le decine da 60 a 90, da 110 a 190 (tranne 150) e le centinaia pari da 220 a 280 (20 a 20).
// Blocco 2: i pari da 6 a 28 e i multipli di 4 da 32 a 96, più 210, 230, 250, 270, 290. Blocco 3: il resto (i dispari da 7 a 29, gli altri pari da 34 a 98 e i multipli di 5 dispari da 105 a 195).
// Linee in più oltre i 300 m (21): blocco 1 (da zoom 6) i multipli di 400; blocco 2 (da 8) gli altri multipli di 200; blocco 3 (da 10) 350 e 450 (PESCA_ZD).
function pescaBlock(v){
 if(v>=300)return v%400===0?1:(v%200===0?2:3);
 if(v<=30)return v===25?1:(v%2===0?2:3);
 if(v<=100)return v%10===0?1:(v%4===0?2:3);
 if(v<=200)return v%10===0?1:3;
 return v%20===0?1:2;
}
function pescaVis(ln,z){return !ln.x||z>=(ln.lv>=300?PESCA_ZD:PESCA_ZB)[pescaBlock(ln.lv)-1];}
function pescaStyle(ln,on,z){
 if(!on)return ln.x?null:ln;
 if(ln.lv===0)return ln;
 if(!pescaVis(ln,z))return null;
 return pescaMajor(ln.lv)?PS_MAJ:PS_MIN;
}
function pescaStep(v){return v<=30?1:v<=100?2:v<=200?5:10;}
// classe di etichetta di una linea in più (0 = nessuna scritta)
function pescaLabel(ln,z){
 var v=ln.lv;
 if(v>=300)return pescaVis(ln,z)?lblClass(v):0; // la scritta solo se la linea è visibile
 if(z<PESCA_Z1)return 0;
 if(v===25)return 2;
 if(z<PESCA_ZL)return 0;
 return v%(pescaStep(v)*(z>=PESCA_ZF?2:4))===0?4:0;
}
// Morbidezza delle isobate (prova): taglio degli angoli (Chaikin). Ogni punto interno diventa due punti, a 0,75 del punto e 0,25 del vicino prima e dopo.
// Restano fermi i punti sul bordo del tassello (stessa soglia di buildGeom) e gli estremi delle linee aperte: così i tasselli combaciano senza fessure.
// Lo spostamento cresce piano piano allontanandosi dal bordo (da zero sul bordo al valore pieno a SM_TAPER = 3 celle): al confine tra due tasselli, anche di risoluzione diversa, le linee restano come con «Nessuna» e non si formano scalini.
// Si applica in packRing, uguale per fasce, linee e fascia personalizzata, e non cambia le profondità: sposta solo il disegno (al massimo circa un quarto di cella).
// Valore fisso 2 = due passaggi (0 = nessuna, 1 = uno: restano possibili cambiando SMOOTH nel codice).
// Il livello C e il livello 0 (costa) non si ammorbidiscono; le linee delle isobate pesca al massimo livello 1. Lo spostamento resta entro circa un quarto di cella a qualunque numero di passaggi.
var SMOOTH=2,SM_EPS=1e-6,SM_TAPER=3; // morbidezza fissa a 2 (scelta provata sul telefono)
function smoothFor(L){return L==='C'?0:SMOOTH;}
function smoothEdge(p){return p[0]<=SM_EPS||p[0]>=N-SM_EPS||p[1]<=SM_EPS||p[1]>=N-SM_EPS;}
function smoothPass(pts){
 var n=pts.length,out=[],i,V,P,Q,d,k,a;
 if(n<3)return pts;
 if(pts[0][0]===pts[n-1][0]&&pts[0][1]===pts[n-1][1]){
  var m=n-1;
  if(m<3)return pts;
  for(i=0;i<m;i++){
   V=pts[i];
   if(smoothEdge(V)){out.push(V);continue;}
   P=pts[(i+m-1)%m];Q=pts[(i+1)%m];
   d=Math.min(V[0],N-V[0],V[1],N-V[1]);k=d>=SM_TAPER?0.25:0.25*d/SM_TAPER;a=1-k;
   out.push([a*V[0]+k*P[0],a*V[1]+k*P[1]],[a*V[0]+k*Q[0],a*V[1]+k*Q[1]]);
  }
  out.push(out[0]);
  return out;
 }
 out.push(pts[0]);
 for(i=1;i<n-1;i++){
  V=pts[i];
  if(smoothEdge(V)){out.push(V);continue;}
  P=pts[i-1];Q=pts[i+1];
  d=Math.min(V[0],N-V[0],V[1],N-V[1]);k=d>=SM_TAPER?0.25:0.25*d/SM_TAPER;a=1-k;
  out.push([a*V[0]+k*P[0],a*V[1]+k*P[1]],[a*V[0]+k*Q[0],a*V[1]+k*Q[1]]);
 }
 out.push(pts[n-1]);
 return out;
}
function smoothPts(pts,k){for(var i=0;i<k;i++)pts=smoothPass(pts);return pts;}
function packRing(g,pts,soft){
 if(soft>0)pts=smoothPts(pts,soft);
 var a=new Float64Array(pts.length*2),b=[Infinity,Infinity,-Infinity,-Infinity];
 // i punti sul bordo del tassello si portano 8 celle più in fuori (il ritaglio li nasconde): da lontano, saltando i punti vicini, restavano fili e puntini tra i tasselli
 pts.forEach(function(p,i){var u=p[0]<=SM_EPS?-8:(p[0]>=N-SM_EPS?N+8:p[0]),v=p[1]<=SM_EPS?-8:(p[1]>=N-SM_EPS?N+8:p[1]),x=mercX(g.lon0+(u-0.5)*g.d),y=mercY(g.lat0-(v-0.5)*g.d);a[2*i]=x;a[2*i+1]=y;if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(x>b[2])b[2]=x;if(y>b[3])b[3]=y;});
 return {p:a,b:b};
}
function buildGeom(rec){
 var g=rec.g,gen=d3.contours().size([N,N]).smooth(true),eps=1e-6,bands=[],lines=[];
 var d=rec.fill||rec.depth,maxD=0;for(var mi=0;mi<d.length;mi++)if(d[mi]>maxD)maxD=d[mi];
 function pack(pts,s){return packRing(g,pts,s);}
 var sm=smoothFor(rec.L);
 function edge(p){return p[0]<=eps||p[0]>=N-eps||p[1]<=eps||p[1]>=N-eps;}
 function same(a,b){return (a[0]<=eps&&b[0]<=eps)||(a[0]>=N-eps&&b[0]>=N-eps)||(a[1]<=eps&&b[1]<=eps)||(a[1]>=N-eps&&b[1]>=N-eps);}
 var base=allLevels(maxD),xt=typeof quickTools!=='undefined'?pescaMask(rec,map.getZoom()):0,ext=xt?pescaExtra(maxD,base,xt):[],xs={};
 ext.forEach(function(v){xs[v]=1;});
 [0].concat(base,ext).forEach(function(lv){
  var mp=gen.contour(d,lv);if(!mp.coordinates.length)return;
  var rings=[],runs=[],ex=!!xs[lv];
  mp.coordinates.forEach(function(poly){poly.forEach(function(ring){
   var s=lv>0?sm:0,sx=ex?Math.min(s,1):s;
   if(!ex)rings.push(pack(ring,s));var cur=[];
   for(var i=0;i<ring.length-1;i++){var a=ring[i],b=ring[i+1];
    if(edge(a)&&edge(b)&&same(a,b)){if(cur.length>1)runs.push(pack(cur,sx));cur=[];continue;}
    if(!cur.length)cur.push(a);cur.push(b);}
   if(cur.length>1)runs.push(pack(cur,sx));
  });});
  if(!ex){var bo={color:bandColor(lv),rings:rings};Object.defineProperty(bo,'lv',{value:lv});bands.push(bo);}
  if(lv===0&&rec.L==='F'&&coastAvail[Math.floor(rec.ti/4)+'_'+Math.floor(rec.tj/4)])return;
  lines.push({lv:lv,x:ex?1:0,color:lv===0?'#fff':(lv%50===0?'#ffe08a':'#fff3c4'),w:lv===0?1.6:(lv%50===0?1.6:0.9),runs:runs});
 });
 var gaps=[];
 if(rec.fill){
  var gm=new Float32Array(N*N);for(var gi=0;gi<gm.length;gi++)gm[gi]=(rec.depth[gi]<=0&&rec.fill[gi]>0)?1:0;
  gen.contour(gm,0.5).coordinates.forEach(function(poly){poly.forEach(function(ring){gaps.push(pack(ring));});});
 }
 rec.geom={bands:bands,lines:lines,gaps:gaps,pesca:xt};
}
var ZONE_FILL='rgba(255,138,0,.42)';
function zoneOf(r){
 var k=depthBand.min+'_'+depthBand.max+'_'+SMOOTH;
 if(!r.zone||r.zone.k!==k){
  var d=r.fill||r.depth,gen=d3.contours().size([N,N]).smooth(true),rings=[];
  [depthBand.min,depthBand.max].forEach(function(lv){gen.contour(d,lv).coordinates.forEach(function(poly){poly.forEach(function(ring){rings.push(packRing(r.g,ring,lv>0?smoothFor(r.L):0));});});});
  r.zone={k:k,rings:rings};
 }
 return r.zone.rings;
}
function ungzip(buf){
 var u=new Uint8Array(buf);
 if(u.length<2||u[0]!==0x1f||u[1]!==0x8b)return Promise.resolve(buf);
 var s=new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Response(s).arrayBuffer();
}
var FQ=[],FN=0,FMAX=(function(){try{var C=window.Capacitor;return(C&&typeof C.isNativePlatform==='function'&&C.isNativePlatform())?4:1e9;}catch(e){return 1e9;}})();
function fpump(){while(FN<FMAX&&FQ.length)FQ.shift()();}
function qfetch(url){
 return new Promise(function(ok,ko){
  FQ.push(function(){
   FN++;
   fetch(url).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer();})
   .then(function(b){FN--;fpump();ok(b);},function(e){FN--;fpump();ko(e);});
  });
  fpump();
 });
}
