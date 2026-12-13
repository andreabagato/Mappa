(function(){
var DEG=Math.PI/180;
function lsGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
function lsSet(k,v){try{localStorage.setItem(k,v);return true;}catch(e){return false;}}
function lsDel(k){try{localStorage.removeItem(k);}catch(e){}}
// APK: waypoint, tracce, registrazione in corso e checklist in file privati (Directory.Data). Nel sito non cambia nulla.
// Ogni archivio ha due copie (a, b) scritte a turno: se una scrittura si interrompe resta valida l'altra.
var NAT_KEYS={isobate_wp:'waypoint',isobate_tracks:'tracce',isobate_trk_cur:'registrazione',isobate_checklists:'checklist',isobate_itin:'itinerari'},natFiles=false,natReady=function(f){f();};
function natStore(fs,warn){
 var mem={},seq={},slot={},ver={},lock={},wait={},dirty={},ok=false,q=Promise.resolve();
 function at(k,x){return {path:NAT_KEYS[k]+'.'+x+'.json',directory:'DATA',encoding:'utf8'};}
 function sum(v){var h=0,i;for(i=0;i<v.length;i++)h=(h*31+v.charCodeAt(i))|0;return h;}
 function unpack(t){try{var o=JSON.parse(t);if(typeof o.seq==='number'&&(o.d===null||(typeof o.d==='string'&&o.d.length===o.n&&sum(o.d)===o.h)))return o;}catch(e){}return null;}
 function read(k,x,n){return fs.readFile(at(k,x)).then(function(r){return {x:x,o:unpack(r.data)};},function(){return n<3?read(k,x,n+1):{x:x,err:true};});}
 function loadKey(k,names){
  return Promise.all(['a','b'].filter(function(x){return names.indexOf(NAT_KEYS[k]+'.'+x+'.json')>=0;}).map(function(x){return read(k,x,1);})).then(function(l){
   var best=null,broken=false;
   l.forEach(function(r){if(r.err)lock[k]=true;else if(!r.o)broken=true;else if(!best||r.o.seq>best.o.seq)best=r;});
   if(best){mem[k]=best.o.d;seq[k]=best.o.seq;slot[k]=best.x;}
   if(lock[k])warn('Archivio '+NAT_KEYS[k]+' non leggibile: chiudi e riapri l’app. Per sicurezza non lo sovrascrivo.');
   else if(broken)warn(best?'Archivio '+NAT_KEYS[k]+' danneggiato: ripristinata la versione precedente.':'Archivio '+NAT_KEYS[k]+' danneggiato e non recuperabile.');
  });
 }
 function write(k){
  var v=mem[k],x=slot[k]==='a'?'b':'a',n=(seq[k]||0)+1,o=at(k,x);
  o.data=JSON.stringify({seq:n,n:v===null?0:v.length,h:v===null?0:sum(v),d:v});
  return fs.writeFile(o).then(function(){slot[k]=x;seq[k]=n;dirty[k]=false;},function(){dirty[k]=true;warn('Non riesco a salvare '+NAT_KEYS[k]+' (memoria piena?). Esporta subito il file GPX.');});
 }
 function then(f){q=q.then(f).catch(function(){});}
 return {
  load:function(){
   return fs.readdir({path:'',directory:'DATA'}).then(function(r){
    var names=r.files.map(function(f){return typeof f==='string'?f:f.name;});
    return Promise.all(Object.keys(NAT_KEYS).map(function(k){return loadKey(k,names);}));
   }).then(function(){
    // registrazione già presente tra le tracce (chiusura tra le due scritture): non va duplicata
    try{var c=JSON.parse(mem.isobate_trk_cur);if(JSON.parse(mem.isobate_tracks).some(function(t){return t.id===c.id;}))mem.isobate_trk_cur=null;}catch(e){}
    ok=true;
   },function(){warn('Archivio dell’app non leggibile: chiudi e riapri. In questa sessione non salvo.');});
  },
  get:function(k){return typeof mem[k]==='string'?mem[k]:null;},
  set:function(k,v){
   if(!ok||lock[k])return false;
   mem[k]=String(v);ver[k]=(ver[k]||0)+1;
   if(!wait[k]){wait[k]=true;then(function(){wait[k]=false;return write(k);});} // una scrittura alla volta, sempre col dato più recente
   return true;
  },
  del:function(k){
   if(!ok||lock[k])return;
   var v=ver[k];
   // si accoda dopo il salvataggio delle tracce che segue; se quello fallisce, la registrazione resta
   Promise.resolve().then(function(){then(function(){
    if(ver[k]!==v||(k==='isobate_trk_cur'&&dirty.isobate_tracks))return;
    mem[k]=null;return write(k);
   });});
  },
  idle:function(){return q;}
 };
}
(function(){
 var fs=natPlugin('Filesystem');if(!fs||!window.Promise)return;
 var st=natStore(fs,function(m){wpToast('⚠ '+m,null,15000);}),g=lsGet,w=lsSet,d=lsDel,ready=st.load();
 natFiles=true;
 lsGet=function(k){return NAT_KEYS[k]?st.get(k):g(k);};
 lsSet=function(k,v){return NAT_KEYS[k]?st.set(k,v):w(k,v);};
 lsDel=function(k){if(NAT_KEYS[k])st.del(k);else d(k);};
 natReady=function(f){ready=ready.then(f).catch(function(e){if(typeof console!=='undefined')console.warn(e);});};
})();
function escHtml(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function pad2(n){return (n<10?'0':'')+n;}

var map=L.map('map').setView([40.2,12.6],7);
var OSM_CRED='<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
map.attributionControl.setPrefix(false);map.attributionControl.addAttribution(OSM_CRED);// Satellite Esri: al largo e con molto zoom Esri non ha foto e manda un segnaposto («Map data not yet available»).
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
var sat=new SatLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,keepBuffer:3,updateInterval:150,updateWhenIdle:false,updateWhenZooming:false,attribution:'Powered by <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a> | Sources: Esri, Vantor, Earthstar Geographics, and the GIS User Community'}).addTo(map);
function satRefresh(){
 if(!T||!map.hasLayer(sat))return;
 var z=map.getZoom();if(z<SAT_Z)return;
 for(var k in sat._tiles){var t=sat._tiles[k];if(t.coords.z===z)satApply(t.el,t.coords);}
}
function satSched(){if(satT)return;satT=setTimeout(function(){satT=0;satRefresh();},200);}
var osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,keepBuffer:3,updateInterval:150,updateWhenIdle:false,updateWhenZooming:false,attribution:OSM_CRED});
if(lsGet('isobate_base')==='osm'){map.removeLayer(sat);osm.addTo(map);}
map.createPane('bands').style.zIndex=350;
var bandOpSaved=lsGet('isobate_bandop');
map.getPane('bands').style.opacity=(bandOpSaved!==null&&bandOpSaved!==''&&+bandOpSaved>=0&&+bandOpSaved<=100)?(+bandOpSaved/100):0.5;
map.createPane('zone').style.zIndex=420;
map.createPane('isolines').style.zIndex=450;
var lineR=L.canvas({pane:'isolines'}),osmG=L.layerGroup().addTo(map);
var T=null,avail={},coastAvail={},store={},coastLoaded={},coastTiles={},bytes=0,N=241,errN=0,errLast='';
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
var BAND_PALS=[{n:'Standard',a:'#c9f0f2',b:'#082a5c',deep:[[500,'#0a2350'],[1000,'#1a1b55'],[2000,'#241048'],[4000,'#12082a']]},{n:'Verde mare',a:'#d9f5e3',b:'#0a4a4a',deep:[[500,'#083a40'],[1000,'#0a2a3a'],[2000,'#0a1f30'],[4000,'#06121f']]},{n:'Viola',a:'#f3e6fa',b:'#4a1a78',deep:[[500,'#3a1264'],[1000,'#2a0f50'],[2000,'#1c0a3a'],[4000,'#10061f']]},{n:'Sabbia',a:'#fff1c9',b:'#7a2e0a',deep:[[500,'#5e220a'],[1000,'#431808'],[2000,'#2d1005'],[4000,'#1a0a03']]},{n:'Grigio',a:'#f2f2f2',b:'#2b2f36',deep:[[500,'#262a30'],[1000,'#1d2025'],[2000,'#14161a'],[4000,'#0b0c0e']]}];
var bandPal=0,bandShift=0,bandK=1,bandCache={},bandT=0;
function bandLoad(){var bp=parseInt(lsGet('isobate_bandpal'),10),bs=parseInt(lsGet('isobate_bandshift'),10);bandPal=(bp>=0&&bp<BAND_PALS.length)?bp:0;bandShift=(bs>=-100&&bs<=100)?bs:0;bandK=Math.pow(2,bandShift/100);bandCache={};}
try{bandLoad();}catch(e){bandPal=0;bandShift=0;bandK=1;bandCache={};}
function bandColorFor(p,e){if(e<=250)return d3.interpolateRgb(p.a,p.b)(Math.sqrt(e/250));var st=[[250,p.b]].concat(p.deep),c=st[st.length-1][1];for(var i=1;i<st.length;i++)if(e<=st[i][0]){c=d3.interpolateRgb(st[i-1][1],st[i][1])((e-st[i-1][0])/(st[i][0]-st[i-1][0]));break;}return c;}
function bandColor(d){var k=Math.round(d*10)/10;if(bandCache[k])return bandCache[k];return (bandCache[k]=bandColorFor(BAND_PALS[bandPal],d/bandK));}
function bandSwatch(p){return 'linear-gradient(90deg,'+[0,4,16,50,120,250,700].map(function(e){return bandColorFor(p,e);}).join(',')+')';}
function bandRedraw(){if(bandT)return;bandT=setTimeout(function(){bandT=0;render();},80);}
function bandApply(pal,shift,save){pal=(pal>=0&&pal<BAND_PALS.length)?Math.floor(pal):0;shift=Math.max(-100,Math.min(100,Math.round(+shift||0)));bandPal=pal;bandShift=shift;bandK=Math.pow(2,shift/100);bandCache={};if(save){lsSet('isobate_bandpal',String(pal));lsSet('isobate_bandshift',String(shift));}bandRedraw();}
function allLevels(maxD){
 var base=parseLevels(),st=parseFloat(document.getElementById('step').value);
 if(!(st>0)||!base.length)return base;
 var out=base.slice(),cap=base.length+40;
 for(var v=base[base.length-1]+st;v<=maxD&&out.length<cap;v+=st)out.push(v);
 return out;
}
function packRing(g,pts){
 var a=new Float64Array(pts.length*2),b=[Infinity,Infinity,-Infinity,-Infinity];
 pts.forEach(function(p,i){var x=mercX(g.lon0+(p[0]-0.5)*g.d),y=mercY(g.lat0-(p[1]-0.5)*g.d);a[2*i]=x;a[2*i+1]=y;if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(x>b[2])b[2]=x;if(y>b[3])b[3]=y;});
 return {p:a,b:b};
}
function buildGeom(rec){
 var g=rec.g,gen=d3.contours().size([N,N]).smooth(true),eps=1e-6,bands=[],lines=[];
 var d=rec.fill||rec.depth,maxD=0;for(var mi=0;mi<d.length;mi++)if(d[mi]>maxD)maxD=d[mi];
 function pack(pts){return packRing(g,pts);}
 function edge(p){return p[0]<=eps||p[0]>=N-eps||p[1]<=eps||p[1]>=N-eps;}
 function same(a,b){return (a[0]<=eps&&b[0]<=eps)||(a[0]>=N-eps&&b[0]>=N-eps)||(a[1]<=eps&&b[1]<=eps)||(a[1]>=N-eps&&b[1]>=N-eps);}
 [0].concat(allLevels(maxD)).forEach(function(lv){
  var mp=gen.contour(d,lv);if(!mp.coordinates.length)return;
  var rings=[],runs=[];
  mp.coordinates.forEach(function(poly){poly.forEach(function(ring){
   rings.push(pack(ring));var cur=[];
   for(var i=0;i<ring.length-1;i++){var a=ring[i],b=ring[i+1];
    if(edge(a)&&edge(b)&&same(a,b)){if(cur.length>1)runs.push(pack(cur));cur=[];continue;}
    if(!cur.length)cur.push(a);cur.push(b);}
   if(cur.length>1)runs.push(pack(cur));
  });});
  var bo={color:bandColor(lv),rings:rings};Object.defineProperty(bo,'lv',{value:lv});bands.push(bo);
  if(lv===0&&rec.L==='F'&&coastAvail[Math.floor(rec.ti/4)+'_'+Math.floor(rec.tj/4)])return;
  lines.push({lv:lv,color:lv===0?'#fff':(lv%50===0?'#ffe08a':'#fff3c4'),w:lv===0?1.6:(lv%50===0?1.6:0.9),runs:runs});
 });
 var gaps=[];
 if(rec.fill){
  var gm=new Float32Array(N*N);for(var gi=0;gi<gm.length;gi++)gm[gi]=(rec.depth[gi]<=0&&rec.fill[gi]>0)?1:0;
  gen.contour(gm,0.5).coordinates.forEach(function(poly){poly.forEach(function(ring){gaps.push(pack(ring));});});
 }
 rec.geom={bands:bands,lines:lines,gaps:gaps};
}
var ZONE_FILL='rgba(255,138,0,.42)';
function zoneOf(r){
 var k=depthBand.min+'_'+depthBand.max;
 if(!r.zone||r.zone.k!==k){
  var d=r.fill||r.depth,gen=d3.contours().size([N,N]).smooth(true),rings=[];
  [depthBand.min,depthBand.max].forEach(function(lv){gen.contour(d,lv).coordinates.forEach(function(poly){poly.forEach(function(ring){rings.push(packRing(r.g,ring));});});});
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
// Nell'APK Android lo strumento di impacchettamento toglie «.gz» dai nomi e decomprime i file: X.bin.gz diventa X.bin (dati già decompressi).
// Si prova prima il .gz; solo se manca (404) si prova il .bin, e se funziona si ricorda la scelta per i tasselli successivi.
var BINONLY=false;
function qtile(url){
 var alt=url.replace(/\.gz$/,'');
 if(BINONLY)return qfetch(alt);
 return qfetch(url).catch(function(e){
  if(!(e&&e.message&&e.message.indexOf('HTTP 404')===0))throw e;
  return qfetch(alt).then(function(b){BINONLY=true;return b;});
 });
}
function ensure(L,ti,tj){
 var key=L+ti+'_'+tj;if(store[key])return;
 var rec=store[key]={L:L,ti:ti,tj:tj,g:geo(L,ti,tj),st:0},url='data/'+L+'/'+ti+'_'+tj+'.bin.gz',tries=0;
 function once(){
  tries++;
  qtile(url).then(function(b){rec.nb=b.byteLength;bytes+=b.byteLength;return ungzip(b);})
  .then(function(b){
   var raw=new Int16Array(b);if(raw.length!==N*N)throw new Error('dimensione '+raw.length+' invece di '+N*N);
   var d=new Float32Array(raw.length);
   for(var i=0;i<raw.length;i++)d[i]=raw[i]===-32768?-100:-raw[i]/T.scale;
   rec.depth=d;rec.fill=(L==='F')?dilate(d,N,N,10):null;rec.st=1;report();render();
  }).catch(function(e){
   var m=e&&e.message?e.message:String(e);
   if(tries<3&&m.indexOf('HTTP 404')<0){setTimeout(once,400*tries);return;}
   rec.st=-1;rec.net=m.indexOf('HTTP 404')<0;errN++;errLast=L+' '+ti+'_'+tj+': '+m+(rec.nb?' ('+rec.nb+' byte ricevuti)':'');report();
  });
 }
 once();
}
function ensureCoast(ti,tj){
 var key=ti+'_'+tj;if(coastLoaded[key])return;coastLoaded[key]=1;
 fetch('data/coast/'+key+'.json').then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);bytes+=+r.headers.get('content-length')||0;return r.json();})
 .then(function(c){
  var ct=coastTiles[key]={s:T.lat0+ti,w:T.lon0+tj,ways:[]};
  (c.ways||[]).forEach(function(a){
   var n=a.length/2,ll=new Float64Array(a.length),m=new Float64Array(a.length),line=[];
   for(var i=0;i<n;i++){ll[2*i]=a[2*i];ll[2*i+1]=a[2*i+1];m[2*i]=mercX(a[2*i+1]);m[2*i+1]=mercY(a[2*i]);line.push([a[2*i],a[2*i+1]]);}
   L.polyline(line,{renderer:lineR,color:'#fff',weight:2,interactive:false}).addTo(osmG);
   ct.ways.push({ll:ll,m:m});
  });
  (c.points||[]).forEach(function(p){
   var nm=(KIND[p.kind]||'Segnalazione')+(p.name?' – '+p.name:'');
   L.circleMarker([p.lat,p.lon],{renderer:lineR,radius:5,color:'#fff',weight:1.5,fillColor:'#e8403a',fillOpacity:1})
    .bindTooltip(escHtml(nm)+'<br>fonte: OpenStreetMap',{className:'d'}).addTo(osmG);
  });
  render();
 }).catch(function(e){
  var m=e&&e.message?e.message:String(e);
  // -1 = da riprovare quando torna la rete (non se il file non esiste o la costa è già stata letta)
  if(!coastTiles[key]&&m.indexOf('HTTP 404')<0)coastLoaded[key]=-1;
  errN++;errLast='costa '+key+': '+m;report();
 });
}
function report(){
 schedXh();
 var c={C:0,M:0,F:0};for(var k in store)if(store[k].st===1)c[store[k].L]++;
 say('Tasselli caricati – base: '+c.C+', medio: '+c.M+', fine: '+c.F+'\nScaricati finora: '+(bytes/1048576).toFixed(1)+' MB\nZoom attuale: '+map.getZoom()+
 (map.getZoom()<8?' (solo base)':map.getZoom()<10?' (base + medio)':' (base + medio + fine)')+'\nTocca la mappa per la profondità.'+(errN?'\nTasselli non letti: '+errN+' – ultimo: '+errLast:''));
}
function update(quiet){
 if(!T)return;var b=map.getBounds().pad(0.1),z=map.getZoom();
 ['C','M','F'].forEach(function(L){
  if(z<LV[L].z)return;var st=240*LV[L].s/960;
  for(var ti=Math.floor((b.getSouth()-T.lat0)/st);ti<=Math.floor((b.getNorth()-T.lat0)/st);ti++)
   for(var tj=Math.floor((b.getWest()-T.lon0)/st);tj<=Math.floor((b.getEast()-T.lon0)/st);tj++)
    if(avail[L][ti+'_'+tj])ensure(L,ti,tj);
 });
 if(z>=8){var st=240*4/960;
  for(var ti=Math.floor((b.getSouth()-T.lat0)/st);ti<=Math.floor((b.getNorth()-T.lat0)/st);ti++)
   for(var tj=Math.floor((b.getWest()-T.lon0)/st);tj<=Math.floor((b.getEast()-T.lon0)/st);tj++)
    if(coastAvail[ti+'_'+tj])ensureCoast(ti,tj);
 }
 if(!quiet)report();render();
}

var cB=document.createElement('canvas'),cL=document.createElement('canvas'),cZ=document.createElement('canvas');
[cB,cL,cZ].forEach(function(c){c.style.cssText='position:absolute;left:0;top:0;pointer-events:none';c.className='leaflet-zoom-animated';});
map.getPane('bands').appendChild(cB);map.getPane('zone').appendChild(cZ);map.getPane('isolines').appendChild(cL);
var curZ=null,curLL=null,hatchPat=null,lowRes=false,gesture=false;
function hatch(x){
 if(hatchPat)return hatchPat;
 var c=document.createElement('canvas');c.width=c.height=10;var g=c.getContext('2d');
 g.strokeStyle='rgba(255,255,255,0.9)';g.lineWidth=1.6;g.beginPath();
 g.moveTo(-2,12);g.lineTo(12,-2);g.moveTo(-2,7);g.lineTo(7,-2);g.moveTo(3,12);g.lineTo(12,3);g.stroke();
 return (hatchPat=x.createPattern(c,'repeat'));
}
var LABEL_Z=[0,7,9,11,12.5],LABEL_GAP=300,LABEL_MIN=90,lblW={};
var LF1='bold 12px "Segoe UI",Helvetica,Arial,sans-serif',LF2='bold 11px "Segoe UI",Helvetica,Arial,sans-serif';
function lblClass(lv){
 if(lv<=0)return 0;
 if(lv>=500)return lv%500===0?1:2;
 if(lv===50||lv===100||lv===200)return 1;
 if(lv===20||lv===40||lv===75||lv===150||lv===300)return 2;
 if(lv===5||lv===15)return 4;
 return 3;
}
function inRings(rings,mx,my){
 var ins=false;
 for(var k=0;k<rings.length;k++){
  var g=rings[k],b=g.b;if(mx<b[0]||mx>b[2]||my<b[1]||my>b[3])continue;
  var p=g.p,n=p.length/2;
  for(var i=0,j=n-1;i<n;j=i++){
   var xi=p[2*i],yi=p[2*i+1],xj=p[2*j],yj=p[2*j+1];
   if(((yi>my)!==(yj>my))&&(mx<(xj-xi)*(my-yi)/(yj-yi)+xi))ins=!ins;
  }
 }
 return ins;
}
function labelCands(r,zp,ox,oy,out,z,W,H,cands){
 r.geom.lines.forEach(function(ln){
  var c=lblClass(ln.lv);if(!c||z<LABEL_Z[c])return;
  ln.runs.forEach(function(g){
   if(out(g.b))return;var p=g.p,n=p.length/2;if(n<2)return;
   var xs=new Float32Array(n),ys=new Float32Array(n),cu=new Float32Array(n),i;
   for(i=0;i<n;i++){xs[i]=p[2*i]*zp-ox;ys[i]=p[2*i+1]*zp-oy;if(i)cu[i]=cu[i-1]+Math.hypot(xs[i]-xs[i-1],ys[i]-ys[i-1]);}
   var len=cu[n-1];if(len<LABEL_MIN)return;
   function pt(d){var lo=0,hi=n-1;while(hi-lo>1){var m=(lo+hi)>>1;if(cu[m]<=d)lo=m;else hi=m;}var sl=cu[hi]-cu[lo],t=sl>0?(d-cu[lo])/sl:0;return [xs[lo]+(xs[hi]-xs[lo])*t,ys[lo]+(ys[hi]-ys[lo])*t];}
   var last=-1e9;
   for(var D=LABEL_MIN/2;D<=len-LABEL_MIN/2;D+=30){
    if(D-last<LABEL_GAP)continue;
    var a=pt(D-22),m=pt(D),b=pt(D+22),a1=Math.atan2(m[1]-a[1],m[0]-a[0]),a2=Math.atan2(b[1]-m[1],b[0]-m[0]),df=Math.abs(a1-a2);
    if(df>Math.PI)df=2*Math.PI-df;
    if(df>0.35)continue;
    last=D;
    if(m[0]<10||m[0]>W-10||m[1]<10||m[1]>H-10)continue;
    cands.push({x:m[0],y:m[1],ang:Math.atan2(b[1]-a[1],b[0]-a[0]),lv:ln.lv,c:c,r:r,t:String(ln.lv)});
   }
  });
 });
}
function drawLabels(y,cands,holesOf,zp,ox,oy){
 cands.sort(function(a,b){return a.c-b.c;});
 var placed=[],hc=new Map();
 cands.forEach(function(c){
  var r=c.r,hs=hc.get(r);if(!hs){hs=holesOf(r);hc.set(r,hs);}
  for(var i=0;i<hs.length;i++){var h=hs[i].px;if(c.x>=h[0]-2&&c.x<=h[2]+2&&c.y>=h[1]-2&&c.y<=h[3]+2)return;}
  if(r.geom.gaps.length&&inRings(r.geom.gaps,(c.x+ox)/zp,(c.y+oy)/zp))return;
  var key=(c.c===1?'b':'n')+c.t,w=lblW[key];
  if(w===undefined){y.save();y.font=(c.c===1?LF1:LF2);w=lblW[key]=y.measureText(c.t).width;y.restore();}
  var rad=w/2+5;
  for(var k=0;k<placed.length;k++){var q=placed[k],dx=q.x-c.x,dy=q.y-c.y,mm=q.rad+rad;if(dx*dx+dy*dy<mm*mm)return;}
  c.rad=rad;placed.push(c);
 });
 y.save();y.textAlign='center';y.textBaseline='middle';y.lineJoin='round';
 placed.forEach(function(c){
  y.save();y.translate(c.x,c.y);var a=c.ang;if(a>Math.PI/2||a<-Math.PI/2)a+=Math.PI;y.rotate(a);
  y.font=(c.c===1?LF1:LF2);y.strokeStyle='rgba(6,27,56,.9)';y.lineWidth=3.2;y.strokeText(c.t,0,0);
  y.fillStyle=(c.lv%50===0)?'#ffe08a':'#fffbe6';y.fillText(c.t,0,0);y.restore();
 });
 y.restore();
}
function trace(c,p,zp,ox,oy,m2){
 var x=p[0]*zp-ox,y=p[1]*zp-oy,lx=x,ly=y,skipped=false;c.moveTo(x,y);
 for(var i=2;i<p.length;i+=2){x=p[i]*zp-ox;y=p[i+1]*zp-oy;var dx=x-lx,dy=y-ly;if(dx*dx+dy*dy>=m2){c.lineTo(x,y);lx=x;ly=y;skipped=false;}else skipped=true;}
 if(skipped)c.lineTo(x,y);
}
function render(){
 schedXh();
 if(map._animatingZoom)return;
 var size=map.getSize(),mg=rotBig?0.06:0.2,px=Math.round(size.x*mg),py=Math.round(size.y*mg),W=size.x+2*px,H=size.y+2*py;
 var dpr=(window.devicePixelRatio||1)*(lowRes?0.5:1),m2=lowRes?2.25:0.5;
 var pb=map.getPixelBounds(),ox=Math.round(pb.min.x)-px,oy=Math.round(pb.min.y)-py,zp=256*Math.pow(2,map.getZoom());
 var pos=L.point(ox,oy).subtract(map.getPixelOrigin());
 curZ=map.getZoom();curLL=map.unproject(L.point(ox,oy),curZ);
 var showZ=!!quickTools.depthBand;
 var cx=[cB,cL,cZ].map(function(c,i){var on=i<2||showZ,w=on?W:0,h=on?H:0;c.width=w*dpr;c.height=h*dpr;c.style.width=w+'px';c.style.height=h+'px';L.DomUtil.setPosition(c,pos);var x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);return x;});
 var showB=document.getElementById('bands').checked,showL=document.getElementById('lines').checked;
 var tiles=[];
 for(var k in store){
  var r=store[k];if(r.st!==1)continue;
  if(!r.geom){try{buildGeom(r);}catch(e){r.st=-1;errN++;errLast=r.L+' '+r.ti+'_'+r.tj+': disegno non riuscito ('+(e&&e.message?e.message:e)+')';report();continue;}}
  r.px=[mercX(r.g.lon0)*zp-ox,mercY(r.g.lat0)*zp-oy,mercX(r.g.lon0+240*r.g.d)*zp-ox,mercY(r.g.lat0-240*r.g.d)*zp-oy];
  if(r.px[2]>=0&&r.px[0]<=W&&r.px[3]>=0&&r.px[1]<=H)tiles.push(r);
 }
 tiles.sort(function(a,b){return LV[a.L].o-LV[b.L].o;});
 function holesOf(r){
  var p=r.px,all=tiles.filter(function(t){return LV[t.L].o>LV[r.L].o&&t.px[2]>p[0]&&t.px[0]<p[2]&&t.px[3]>p[1]&&t.px[1]<p[3];});
  return all.filter(function(h){return !all.some(function(o){return o!==h&&o.px[0]<=h.px[0]+0.5&&o.px[1]<=h.px[1]+0.5&&o.px[2]>=h.px[2]-0.5&&o.px[3]>=h.px[3]-0.5;});});
 }
 function clip(x,r){
  var p=r.px;x.save();x.beginPath();x.rect(p[0],p[1],p[2]-p[0],p[3]-p[1]);x.clip();
  var holes=holesOf(r);
  if(holes.length){x.beginPath();x.rect(-5,-5,W+10,H+10);holes.forEach(function(t){x.rect(t.px[0],t.px[1],t.px[2]-t.px[0],t.px[3]-t.px[1]);});x.clip('evenodd');}
 }
 function out(b){return b[2]*zp-ox<0||b[0]*zp-ox>W||b[3]*zp-oy<0||b[1]*zp-oy>H;}
 function fillRings(x,rings){x.beginPath();rings.forEach(function(g){if(out(g.b))return;trace(x,g.p,zp,ox,oy,m2);x.closePath();});x.fill('evenodd');}
 tiles.forEach(function(r){
  if(showB){
   var x=cx[0];clip(x,r);
   r.geom.bands.forEach(function(bd){x.fillStyle=bd.lv===undefined?bd.color:bandColor(bd.lv);x.beginPath();bd.rings.forEach(function(g){if(out(g.b))return;trace(x,g.p,zp,ox,oy,m2);x.closePath();});x.fill('evenodd');});
   if(r.geom.gaps.length){x.fillStyle=hatch(x);x.beginPath();r.geom.gaps.forEach(function(g){if(out(g.b))return;trace(x,g.p,zp,ox,oy,m2);x.closePath();});x.fill('evenodd');}
   x.restore();
  }
  if(showL){
   var y=cx[1];clip(y,r);y.lineJoin='round';
   r.geom.lines.forEach(function(ln){y.strokeStyle=ln.color;y.lineWidth=ln.w;y.beginPath();ln.runs.forEach(function(g){if(out(g.b))return;trace(y,g.p,zp,ox,oy,m2);});y.stroke();});
   if(r.geom.gaps.length){y.globalCompositeOperation='destination-out';y.fillStyle='#000';y.beginPath();r.geom.gaps.forEach(function(g){if(out(g.b))return;trace(y,g.p,zp,ox,oy,m2);y.closePath();});y.fill('evenodd');y.globalCompositeOperation='source-over';}
   y.restore();
  }
  if(showZ){
   var z=cx[2];clip(z,r);z.fillStyle=ZONE_FILL;fillRings(z,zoneOf(r));
   if(r.geom.gaps.length){z.globalCompositeOperation='destination-out';z.fillStyle='#000';fillRings(z,r.geom.gaps);z.globalCompositeOperation='source-over';}
   z.restore();
  }
 });
 if(document.getElementById('lbl').checked&&showL&&!lowRes){
  var cands=[],zz=map.getZoom();
  tiles.forEach(function(r){labelCands(r,zp,ox,oy,out,zz,W,H,cands);});
  drawLabels(cx[1],cands,holesOf,zp,ox,oy);
 }
 var mst=lowRes?2:1;
 for(var ck in coastTiles){
  var ct=coastTiles[ck];
  var rx0=Math.floor(mercX(ct.w)*zp-ox),rx1=Math.ceil(mercX(ct.w+1)*zp-ox),ry0=Math.floor(mercY(ct.s+1)*zp-oy),ry1=Math.ceil(mercY(ct.s)*zp-oy);
  if(rx1<0||rx0>W||ry1<0||ry0>H)continue;
  var sp=landSpans(ct.ways,W,H,ox,oy,zp,mst,rx0+2);if(!sp.length)continue;
  cx.forEach(function(x){
   x.save();x.beginPath();x.rect(rx0,ry0,rx1-rx0,ry1-ry0);x.clip();
   x.globalCompositeOperation='destination-out';x.fillStyle='#000';x.beginPath();
   for(var i=0;i<sp.length;i+=3){var a=Math.max(0,sp[i+1]),b=Math.min(W,sp[i+2]);if(b>a)x.rect(a,sp[i]*mst,b-a,mst);}
   x.fill();x.restore();
  });
 }
 if(document.getElementById('dbg').checked){
  var y2=cx[1];y2.lineWidth=2;y2.font='12px sans-serif';
  tiles.forEach(function(r){
   y2.strokeStyle=y2.fillStyle=({C:'#ff3b30',M:'#ff9500',F:'#00a650'})[r.L];
   y2.setLineDash(r.L==='F'?[]:(r.L==='M'?[8,4]:[2,6]));
   y2.strokeRect(r.px[0],r.px[1],r.px[2]-r.px[0],r.px[3]-r.px[1]);
   y2.fillText(r.L+r.ti+'_'+r.tj,Math.max(px+4,r.px[0]+4),Math.max(py+14,r.px[1]+14));
  });
  y2.setLineDash([]);
 }
}
map.on('zoomstart',function(){gesture=true;zLast=0;});
map.on('moveend zoomend resize',function(){gesture=false;lowRes=false;update();});
function xform(pt,scale){[cB,cL,cZ].forEach(function(c){L.DomUtil.setTransform(c,pt,scale);});}
map.on('zoomanim',function(e){if(!curLL)return;xform(map._latLngToNewLayerPoint(curLL,e.zoom,e.center),map.getZoomScale(e.zoom,curZ));});
var zq=0,zLast=0,ZG=120;
function zFrame(){zq=0;if(!gesture)return;var n=Date.now();if(n-zLast<ZG){zq=requestAnimationFrame(zFrame);return;}zLast=n;lowRes=true;update(true);}
map.on('zoom',function(){if(!curLL||map._animatingZoom)return;xform(map.latLngToLayerPoint(curLL),map.getZoomScale(map.getZoom(),curZ));if(!zq)zq=requestAnimationFrame(zFrame);});
// Trascinamento lungo: i disegni coprono lo schermo più un margine. Quando il margine sta per finire si ridisegna
// (a mezza risoluzione, come nello zoom) senza aspettare la fine del gesto; alla fine del movimento resta il disegno completo.
var mq=0,mLast=0,MG_MIN=0.5,DG=60;
function mMargin(){
 if(!curLL)return 1;
 var W=parseFloat(cB.style.width)||0,H=parseFloat(cB.style.height)||0,sz=map.getSize();
 if(!W||!H)return 1;
 var d=map.latLngToContainerPoint(curLL),mx=(W-sz.x)/2,my=(H-sz.y)/2,f=1;
 if(mx>0)f=Math.min(f,(-d.x)/mx,(d.x+W-sz.x)/mx);
 if(my>0)f=Math.min(f,(-d.y)/my,(d.y+H-sz.y)/my);
 return f;
}
function mFrame(){
 mq=0;
 if(gesture||map._animatingZoom||!curLL||mMargin()>MG_MIN)return;
 var n=Date.now();if(n-mLast<DG){mq=requestAnimationFrame(mFrame);return;}
 mLast=n;lowRes=true;update(true);
}
map.on('move',function(){if(!mq)mq=requestAnimationFrame(mFrame);});

function probe(la,lo){
 if(!T)return null;
 var land=isLandAt(la,lo),res=null;
 ['F','M','C'].some(function(L){
  var s=LV[L].s,st=240*s/960,ti=Math.floor((la-T.lat0)/st),tj=Math.floor((lo-T.lon0)/st),r=store[L+ti+'_'+tj];
  if(!r||r.st!==1)return false;var g=r.g,i=Math.round((lo-g.lon0)/g.d),j=Math.round((g.lat0-la)/g.d);
  if(i<0||j<0||i>=N||j>=N)return false;res={land:land,d:r.depth[j*N+i],f:r.fill?r.fill[j*N+i]:0,s:s};return true;
 });
 return res||{none:true,land:land};
}
map.on('click',function(e){
 if(!T||gps.cu)return;var p=probe(e.latlng.lat,e.latlng.lng),txt='Nessun dato qui';
 if(p&&!p.none)txt=p.land===true?'Terraferma':(p.d>0?'Profondità stimata: <b>'+depthFmt(p.d)+'</b><br>cella ~'+Math.round(p.s*104)+' m, riferita a LAT':(p.f>0?'Nessun dato EMODnet qui.<br>Profondità <b>ipotizzata</b> dai punti vicini: circa '+depthFmt(p.f)+' (poco affidabile, zona tratteggiata)':'Terraferma o dato assente'));
 var box=document.createElement('div');box.innerHTML=txt;
 var bt=document.createElement('button');bt.textContent='📍 Nuovo waypoint qui';bt.style.cssText='display:block;margin-top:8px;padding:6px 12px;font-size:calc(13px*var(--fs))';
 bt.addEventListener('click',function(){map.closePopup();wpAdd(e.latlng.lat,e.latlng.lng,'map');});
 box.appendChild(bt);L.popup().setLatLng(e.latlng).setContent(box).openOn(map);
});

var xhEl=document.createElement('div');xhEl.id='xh';xhEl.style.display='block';
xhEl.innerHTML='<svg width="108" height="108" viewBox="0 0 108 108"><path d="M54 6v36M54 66v36M6 54h36M66 54h36" stroke="#000" stroke-width="2.8" stroke-linecap="round" opacity=".45" fill="none"/><path d="M54 6v36M54 66v36M6 54h36M66 54h36" stroke="#fff" stroke-width="1.2" stroke-linecap="round" fill="none"/><circle cx="54" cy="54" r="1.2" fill="#fff"/></svg><div id="xht"></div>';
map.getContainer().appendChild(xhEl);
var xht=document.getElementById('xht'),xhTimer=0;
var xhc=document.createElement('div');xhc.id='xhc';xhEl.appendChild(xhc);
function xhShort(p){
 if(!p||p.none||p.land===true)return 'N/A';
 if(p.d>0)return depthFmt(p.d);
 if(p.f>0)return estFmt(p.f);
 return 'N/A';
}
function updXh(){xhTimer=0;var c=map.getCenter();xht.textContent=xhShort(probe(c.lat,c.lng));xhc.innerHTML=coordFmt(c.lat,c.lng,'<br>');}
function schedXh(){if(!xhTimer)xhTimer=setTimeout(updXh,120);}
map.on('move zoom moveend zoomend',schedXh);
var xhHideT=0;
function xhShow(on){xhEl.style.opacity=on?'1':'0';}
function xhWake(){xhShow(true);clearTimeout(xhHideT);xhHideT=setTimeout(function(){xhShow(false);},10000);}
map.on('dragstart drag zoomstart zoomend',xhWake);
map.getContainer().addEventListener('pointerdown',xhWake,{passive:true});
xhWake();schedXh();
document.getElementById('lbl').onchange=function(){lsSet('iso_lbl',this.checked?'1':'0');render();};
if(lsGet('iso_lbl')==='0')document.getElementById('lbl').checked=false;
document.getElementById('redraw').onclick=function(){for(var k in store)store[k].geom=null;render();};
document.getElementById('bands').onchange=document.getElementById('lines').onchange=document.getElementById('dbg').onchange=render;

var gpsR=L.svg({pane:(function(){var p=map.createPane('gps');p.style.zIndex=660;return 'gps';})()}).addTo(map);
var gps={watch:null,follow:false,first:true,dot:null,acc:null,last:null,lock:null,rbtn:null,h:null,shaftH:null,c:null,arrow:null,shaft:null,goto:null,gline:null,arrived:false,t:null,lockPend:false};
map.createPane('gpsm').style.zIndex=670;
var gpsInfo=document.createElement('div');gpsInfo.id='gpsi';map.getContainer().appendChild(gpsInfo);
L.DomEvent.disableClickPropagation(gpsInfo);
var gpsXClick=function(ev){
 var t=ev&&ev.target;if(t&&t.getAttribute&&t.getAttribute('data-x')){gps.goto=null;gps.arrived=false;wpGoUpdate();if(gps.c)gpsRender();return;}

};
L.DomEvent.on(gpsInfo,'click',gpsXClick);
var gpsNav=document.createElement('div');gpsNav.id='gpsn';map.getContainer().appendChild(gpsNav);
L.DomEvent.disableClickPropagation(gpsNav);
L.DomEvent.on(gpsNav,'click',gpsXClick);
(function(){
 var r=document.createElement('a');
 r.href='#';r.id='gpsrc';r.title='Riposiziona sul cursore';r.setAttribute('role','button');r.setAttribute('aria-label','Riposiziona la mappa sul cursore');
 r.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 2V5M12 19V22M2 12H5M19 12H22"/></svg>';
 map.getContainer().appendChild(r);L.DomEvent.disableClickPropagation(r);
 L.DomEvent.on(r,'click',function(e){L.DomEvent.preventDefault(e);gpsRecenter();});
 gps.rbtn=r;
})();
function gpsUI(){if(gps.rbtn)gps.rbtn.className=(gps.watch!==null&&gps.follow)?'on':'';}
function gpsMsg(h){gpsInfo.innerHTML=h;gpsInfo.style.display=h?'block':'none';wpNavRender();}
function gpsLock(){
 // una sola richiesta alla volta e un solo blocco
 if(!navigator.wakeLock||gps.watch===null||gps.lock||gps.lockPend)return;
 gps.lockPend=true;
 function ko(){gps.lockPend=false;}
 try{navigator.wakeLock.request('screen').then(function(l){
  gps.lockPend=false;
  if(l.released)return;
  if(gps.watch===null){l.release().catch(function(){});return;} // GPS spento mentre si aspettava
  gps.lock=l;l.addEventListener('release',function(){if(gps.lock===l)gps.lock=null;});
 },ko);}catch(e){ko();}
}
document.addEventListener('pointerdown',function(){if(gps.watch!==null&&!gps.lock)gpsLock();},{passive:true});
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&gps.watch!==null&&!gps.lock)gpsLock();});
var GPS_DIR=['N','NE','E','SE','S','SO','O','NO'];
function gpsVec(c){
 var v=(typeof c.speed==='number'&&isFinite(c.speed)&&c.speed>=0)?c.speed:null;
 var h=(v!==null&&v>=GPS_MINV&&typeof c.heading==='number'&&isFinite(c.heading))?c.heading:null;
 return {v:v,h:h};
}
var GPS_MED=5;
var gpsF={rv:[],rh:[],v:null,h:null};
function gpsFReset(){gpsF.rv=[];gpsF.rh=[];gpsF.v=null;gpsF.h=null;}
function gpsCMed(a){
 var n=a.length,i,j,s,b=n-1,bs=1e9;
 if(!n)return null;
 if(n===1)return a[0];
 if(n===2)return (a[0]+((((a[1]-a[0]+540)%360)+360)%360-180)/2+360)%360;
 for(i=n-1;i>=0;i--){s=0;for(j=0;j<n;j++)s+=wpAngDiff(a[i],a[j]);if(s<bs){bs=s;b=i;}}
 return a[b];
}
function gpsFeed(c){
 var sp=(typeof c.speed==='number'&&isFinite(c.speed)&&c.speed>=0)?c.speed:null,h=gpsVec(c).h;
 if(sp!==null){gpsF.rv.push(sp);if(gpsF.rv.length>GPS_MED)gpsF.rv.shift();}
 if(h!==null){gpsF.rh.push(h);if(gpsF.rh.length>GPS_MED)gpsF.rh.shift();}
 gpsF.v=sp===null?null:wpMedian(gpsF.rv);gpsF.h=h===null?null:gpsCMed(gpsF.rh);
}
function gpsFV(){return {v:gpsF.v,h:gpsF.h};}
function gpsShaftEnd(ll,h){
 var sz=map.getSize(),p=map.latLngToContainerPoint(ll),t=h*DEG,m=0;
 [[0,0],[sz.x,0],[0,sz.y],[sz.x,sz.y]].forEach(function(c){m=Math.max(m,Math.hypot(c[0]-p.x,c[1]-p.y));});
 m+=40;return map.containerPointToLatLng(L.point(p.x+Math.sin(t)*m,p.y-Math.cos(t)*m));
}
function gpsShaftRefresh(){
 if(gps.zooming)return;
 if(gps.shaft&&gps.last&&gps.h!==null){var pts=[gps.last,gpsShaftEnd(gps.last,gps.h)];gps.shaft.setLatLngs(pts);gps.shaftH.setLatLngs(pts);}
 bowDraw();
}
function gpsMove(ll,v,h){
 var ls=gpsLS();
 if(h!==null)gps.lastH=h;
 var lh=gpsLineH(v,h);
 if(lh===null){
  if(gps.shaft){map.removeLayer(gps.shaft);map.removeLayer(gps.shaftH);gps.shaft=gps.shaftH=null;}
  gps.h=null;
 }else{
  gps.h=lh;var pts=[ll,gpsShaftEnd(ll,lh)];
  if(!gps.shaft){
   gps.shaftH=L.polyline(pts,{renderer:gpsR,interactive:false,color:ls[4],weight:ls[5],opacity:.6,lineCap:'butt'}).addTo(map);
   gps.shaft=L.polyline(pts,{renderer:gpsR,interactive:false,color:ls[2],weight:ls[3],opacity:1,lineCap:'butt',dashArray:null}).addTo(map);
  }else{gps.shaft.setLatLngs(pts);gps.shaftH.setLatLngs(pts);}
 }
 if(gps.lastH===null||gps.lastH===undefined){
  if(gps.arrow){map.removeLayer(gps.arrow);gps.arrow=null;}
  gps.dot.setStyle({opacity:1,fillOpacity:1});return;
 }
 gps.dot.setStyle({opacity:0,fillOpacity:0});
 var ah=gps.lastH,op=h===null?0.7:1,bs=BOAT_MAP[gps.boat]||BOAT_MAP.arrow,sz=bs[3];
 if(!gps.arrow){
  gps.arrow=L.marker(ll,{pane:'gpsm',interactive:false,keyboard:false,opacity:op,icon:L.divIcon({className:'gpsa',iconSize:[sz,sz],iconAnchor:[sz/2,sz/2],html:'<div class="gpsai" style="width:'+sz+'px;height:'+sz+'px;transform:rotate('+ah+'deg)">'+boatSvg(bs)+'</div>'})}).addTo(map);
 }else{
  gps.arrow.setLatLng(ll);gps.arrow.setOpacity(op);var el=gps.arrow.getElement();
  if(el&&el.firstChild)el.firstChild.style.transform='rotate('+ah+'deg)';
 }
}
function gpsRender(){
 var c=gps.c;if(!c)return;
 var vh=gpsFV(),us=unitSpeed(),u=us[3],k=us[2];
 var vs=vh.v===null?'—':(vh.v<GPS_MINV?0:vh.v*k).toFixed(1).replace('.',',');
 var hh=vh.h!==null?vh.h:((typeof gps.lastH==='number'&&isFinite(gps.lastH))?gps.lastH:null),hn=hh===null?0:Math.round(hh)%360;
 var hd=hh===null?'—°':hn+'° '+GPS_DIR[Math.round(hn/45)%8];
 gpsMsg('<div id="gpsv">'+vs+' <small>'+u+'</small></div><div id="gpsc">'+coordFmt(c.latitude,c.longitude,'<br>')+'</div><div id="gpsh"'+(vh.h===null?' class="old"':'')+'>'+hd+'</div>'+trkText());
}
function gpsLayers(){
 var c=gps.c,ll=gps.last,ac=c.accuracy||0;
 if(!gps.dot){
  gps.acc=L.circle(ll,{radius:ac,renderer:gpsR,interactive:false,color:'#1a73e8',weight:1,fillColor:'#1a73e8',fillOpacity:.12}).addTo(map);
  gps.dot=L.circleMarker(ll,{radius:8,renderer:gpsR,interactive:false,color:'#fff',weight:3,fillColor:'#1a73e8',fillOpacity:1}).addTo(map);
 }else{gps.dot.setLatLng(ll);gps.acc.setLatLng(ll);gps.acc.setRadius(ac);}
 gpsMove(ll,gpsVec(c).v,gpsF.h);wpGoUpdate();bowDraw();cuApply();
}
function gpsAfterZoom(){gps.zooming=false;gps.pend=false;if(gps.last&&gps.c)gpsLayers();}
function gpsOk(p){
 var c=p.coords,ll=L.latLng(c.latitude,c.longitude);gps.last=ll;gps.c=c;gps.t=p.timestamp;gpsFeed(c);
 if(gps.zooming)gps.pend=true;else gpsLayers();
 trkPoint(c,p.timestamp);
 if(gps.first){gps.first=false;map.setView(ll,Math.max(map.getZoom(),14));}
 else if(gps.follow&&!gps.zooming)map.panTo(ll);
 gpsRender();
}
function gpsErr(e){
 if(e&&e.code===1){gpsStop();gpsMsg('Permesso di posizione negato.<small>Attivalo nelle impostazioni del sito in Chrome, poi tocca la freccia per riprovare.</small>');setTimeout(function(){if(gps.watch===null)gpsMsg('');},10000);return;}
 gpsMsg(e&&e.code===3?'Nessun segnale GPS per ora, riprovo…':'Posizione non disponibile (segnale GPS debole?)');
}
// --- Posizione in background: solo dentro l'APK Capacitor con il plugin BackgroundGeolocation; nel browser/PWA non cambia nulla ---
var GPS_NAT='nativo',gpsNatN=0,gpsNatP=null;
function gpsNatPlug(){
 try{
  var C=window.Capacitor;
  if(!C)return null;
  var nat=typeof C.isNativePlatform==='function'?C.isNativePlatform():(typeof C.getPlatform==='function'&&C.getPlatform()!=='web');
  if(!nat)return null;
  if(typeof C.isPluginAvailable==='function'&&!C.isPluginAvailable('BackgroundGeolocation'))return null;
  var pl=C.Plugins&&C.Plugins.BackgroundGeolocation;
  if(!pl&&typeof C.registerPlugin==='function')pl=C.registerPlugin('BackgroundGeolocation');
  return (pl&&typeof pl.start==='function'&&typeof pl.stop==='function')?pl:null;
 }catch(e){return null;}
}
function gpsNatNum(v){return (typeof v==='number'&&isFinite(v))?v:null;}
function gpsNatConv(l){
 if(!l||typeof l.latitude!=='number'||typeof l.longitude!=='number'||!isFinite(l.latitude)||!isFinite(l.longitude)||Math.abs(l.latitude)>90||Math.abs(l.longitude)>180)return null;
 return {coords:{latitude:l.latitude,longitude:l.longitude,accuracy:gpsNatNum(l.accuracy),speed:gpsNatNum(l.speed),heading:gpsNatNum(l.bearing),altitude:gpsNatNum(l.altitude)},timestamp:gpsNatNum(l.time)||Date.now()};
}
function gpsNatErr(e){
 if(e&&e.code==='NOT_AUTHORIZED'){
  gpsErr({code:1});
  gpsMsg('Permesso di posizione negato.<small>Attivalo nelle impostazioni del telefono (App → Mappa isobate → Autorizzazioni), poi tocca la freccia per riprovare.</small>');
  return;
 }
 gpsErr({code:2});
}
function gpsNatStop(){
 var pl=gpsNatP;gpsNatP=null;
 try{if(pl){var r=pl.stop();if(r&&typeof r.then==='function')r.then(null,function(){});}}catch(e){}
}
function gpsWebWatch(){return navigator.geolocation.watchPosition(gpsOk,gpsErr,{enableHighAccuracy:true,maximumAge:2000,timeout:20000});}
function gpsNatFall(id){
 if(id!==gpsNatN||gps.watch!==GPS_NAT)return;
 gpsNatN++;gpsNatP=null;
 if(navigator.geolocation){gps.watch=gpsWebWatch();gpsUI();return;}
 gpsStop();gpsMsg('Posizione non disponibile su questo dispositivo.');
}
function gpsNatStart(pl){
 var id=++gpsNatN;
 gps.watch=GPS_NAT;gpsNatP=pl;
 try{
  var pr=pl.start({backgroundTitle:'Mappa isobate',backgroundMessage:'Registrazione della posizione in corso',requestPermissions:true,stale:false,distanceFilter:0},function(loc,err){
   if(id!==gpsNatN||gps.watch!==GPS_NAT)return;
   if(err){gpsNatErr(err);return;}
   var c=gpsNatConv(loc);
   if(c)gpsOk(c);
  });
  if(pr&&typeof pr.then==='function')pr.then(null,function(){gpsNatFall(id);});
 }catch(e){gpsNatFall(id);}
}
function gpsStart(){
 var np=gpsNatPlug();
 gps.first=true;gps.follow=true;gpsFReset();gpsMsg(np?'Cerco la posizione… (modalità app)':'Cerco la posizione…');
 if(np)gpsNatStart(np);else gps.watch=gpsWebWatch();
 gpsLock();gpsUI();
}
function gpsStop(){
 trkStop();
 if(gps.watch!==null){if(gps.watch===GPS_NAT)gpsNatStop();else navigator.geolocation.clearWatch(gps.watch);gps.watch=null;}
 ['dot','acc','arrow','shaft','shaftH','gline'].forEach(function(k){if(gps[k]){map.removeLayer(gps[k]);gps[k]=null;}});
 gps.h=null;gps.lastH=null;bowClear();
 gps.c=null;gps.t=null;gps.last=null;gps.follow=false;gpsFReset();
 if(gps.lock){gps.lock.release().catch(function(){});gps.lock=null;}
 gpsMsg('');gpsUI();
}
function gpsRecenter(){
 if(!navigator.geolocation){gpsMsg('Posizione non disponibile su questo browser.');return;}
 if(gps.watch===null){gpsStart();return;}
 gps.follow=true;
 if(gps.last)map.setView(gps.last,Math.max(map.getZoom(),14));else gpsMsg('Cerco la posizione…');
 gpsUI();
}
map.on('zoomstart',function(){gps.zooming=true;clearTimeout(gps.zt);gps.zt=setTimeout(function(){gps.zooming=false;},4000);});
map.on('zoomend',function(){clearTimeout(gps.zt);setTimeout(gpsAfterZoom,0);});
map.on('moveend',function(){setTimeout(gpsShaftRefresh,0);});
map.on('dragstart',function(){if(gps.watch!==null&&gps.follow){gps.follow=false;gpsUI();}});

var BS=' stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"';
var BOATS=[
 ['arrow','Freccia','<path d="M20 3L32 34L20 27L8 34Z" fill="#1a73e8"'+BS+'/>',38],
 ['canoe','Canoa','<path d="M20 2C27.5 11 28 29 20 38C12 29 12.5 11 20 2Z" fill="#ff8a00"'+BS+'/><ellipse cx="20" cy="21" rx="3.8" ry="8" fill="#7a3d00"/><path d="M15.5 14.5H24.5M15.5 27.5H24.5" stroke="#ffd2a0" stroke-width="1.6" stroke-linecap="round"/>',44],
 ['kayak','Kayak','<path d="M20 1.5C24.5 10 24.5 30 20 38.5C15.5 30 15.5 10 20 1.5Z" fill="#ffd500"'+BS+'/><ellipse cx="20" cy="21" rx="2.9" ry="5.2" fill="#12263a"/><path d="M6 12L34 29" stroke="#ffffff" stroke-width="4.6" stroke-linecap="round"/><path d="M6 12L34 29" stroke="#12263a" stroke-width="2" stroke-linecap="round"/><ellipse cx="6.8" cy="12.4" rx="3.6" ry="1.8" transform="rotate(31 6.8 12.4)" fill="#12263a" stroke="#ffffff" stroke-width="1.2"/><ellipse cx="33.2" cy="28.6" rx="3.6" ry="1.8" transform="rotate(31 33.2 28.6)" fill="#12263a" stroke="#ffffff" stroke-width="1.2"/>',44],
 ['inflatable','Gommone','<path d="M20 3C27.5 5.5 31 13 31 21V29C31 32.5 28.5 35 25 35H15C11.5 35 9 32.5 9 29V21C9 13 12.5 5.5 20 3Z" fill="#ff3b30"'+BS+'/><path d="M20 11C24 13 25.5 17 25.5 22V30H14.5V22C14.5 17 16 13 20 11Z" fill="#ffe0dc"/><rect x="17" y="35" width="6" height="4.2" rx="1.2" fill="#12263a" stroke="#ffffff" stroke-width="1.4"/>',44],
 ['rowboat','Barca a remi','<path d="M20 2.5C26.5 9 27 27 24.5 37H15.5C13 27 13.5 9 20 2.5Z" fill="#00c2ff"'+BS+'/><path d="M20 9C23.2 13 23.5 25 22.5 33H17.5C16.5 25 16.8 13 20 9Z" fill="#d4f3ff"/><path d="M17 19H23M17 27H23" stroke="#0a6f8f" stroke-width="1.6" stroke-linecap="round"/><path d="M5 12.5L17 21M35 12.5L23 21" stroke="#ffffff" stroke-width="4.6" stroke-linecap="round"/><path d="M5 12.5L17 21M35 12.5L23 21" stroke="#12263a" stroke-width="2" stroke-linecap="round"/><ellipse cx="5" cy="12.3" rx="1.7" ry="3.3" transform="rotate(-35 5 12.3)" fill="#12263a" stroke="#ffffff" stroke-width="1.2"/><ellipse cx="35" cy="12.3" rx="1.7" ry="3.3" transform="rotate(35 35 12.3)" fill="#12263a" stroke="#ffffff" stroke-width="1.2"/>',44],
 ['gozzo','Gozzo','<path d="M20 2C28 8 31 17 31 25V31C31 34 29 36 26 36H14C11 36 9 34 9 31V25C9 17 12 8 20 2Z" fill="#1f5cff"'+BS+'/><path d="M20 8.5C25 13 27 19 27 25V31.5H13V25C13 19 15 13 20 8.5Z" fill="#ffffff"/><rect x="16.5" y="18" width="7" height="7" rx="1.6" fill="#1f5cff"/><path d="M14 30H26" stroke="#1f5cff" stroke-width="1.8" stroke-linecap="round"/>',44],
 ['motorboat','Barca a motore','<path d="M20 1.5C26 8 28 17 28 26V32C28 34.5 26 36 23.5 36H16.5C14 36 12 34.5 12 32V26C12 17 14 8 20 1.5Z" fill="#ff2d95"'+BS+'/><path d="M20 8C23.5 13 24.5 19 24.5 26V31.5H15.5V26C15.5 19 16.5 13 20 8Z" fill="#ffffff"/><path d="M16.5 17.5H23.5" stroke="#ff2d95" stroke-width="2.4" stroke-linecap="round"/><rect x="17.5" y="36" width="5" height="3.8" rx="1" fill="#12263a" stroke="#ffffff" stroke-width="1.4"/>',44],
 ['sailboat','Barca a vela','<path d="M20 2.5C26 8 27.5 18 26 30C25.5 34 23 37.5 20 38.5C17 37.5 14.5 34 14 30C12.5 18 14 8 20 2.5Z" fill="#12c43b"'+BS+'/><path d="M20 13C27 18.5 27.5 28 21.5 35.5L20 35.5Z" fill="#ffffff" stroke="#0b3d17" stroke-width="1"/><path d="M20 5.5L25 14L20 15Z" fill="#ffffff" stroke="#0b3d17" stroke-width="1"/><circle cx="20" cy="14" r="1.6" fill="#0b3d17"/>',44],
 ['jetski','Moto d’acqua','<path d="M20 5C25 8.5 27 14 27 20V29C27 31.5 25 33.5 22.5 33.5H17.5C15 33.5 13 31.5 13 29V20C13 14 15 8.5 20 5Z" fill="#8a2be2"'+BS+'/><path d="M20 6.5C23 9 24 12 24 14.5H16C16 12 17 9 20 6.5Z" fill="#d2a8ff"/><rect x="16" y="20" width="8" height="11" rx="3" fill="#ffffff"/><path d="M11 15H29" stroke="#12263a" stroke-width="2.6" stroke-linecap="round"/>',40],
 ['trawler','Peschereccio','<path d="M20 1.5C27 7 30 16 30 25V33C30 36 28 38 25 38H15C12 38 10 36 10 33V25C10 16 13 7 20 1.5Z" fill="#00d09c"'+BS+'/><rect x="14.5" y="10" width="11" height="9" rx="2" fill="#ffffff"/><rect x="16" y="12" width="8" height="2.6" fill="#00d09c"/><path d="M13 25H27M13 31H27" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/><path d="M20 22L5 15M20 22L35 15" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round"/><path d="M20 22L5 15M20 22L35 15" stroke="#12263a" stroke-width="1.8" stroke-linecap="round"/>',44],
 ['yacht','Yacht','<path d="M20 1.5C27 8 29.5 17 29.5 26V33C29.5 36 27.5 38 24.5 38H15.5C12.5 38 10.5 36 10.5 33V26C10.5 17 13 8 20 1.5Z" fill="#ffffff" stroke="#12263a" stroke-width="1.8" stroke-linejoin="round"/><path d="M20 9C24.5 14 26 20 26 26V33.5H14V26C14 20 15.5 14 20 9Z" fill="#b9ecff"/><rect x="15.5" y="17" width="9" height="10" rx="2.5" fill="#ffffff" stroke="#12263a" stroke-width="1.2"/><rect x="17" y="19" width="6" height="2.6" fill="#1f5cff"/><path d="M10.7 30H29.3" stroke="#ff2a2a" stroke-width="2.2"/>',44]
];
var BOAT_MAP={};BOATS.forEach(function(b){BOAT_MAP[b[0]]=b;});
function boatSvg(b,sz){return '<svg width="'+(sz||b[3])+'" height="'+(sz||b[3])+'" viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">'+b[2]+'</svg>';}

var LN_COLORS=[['blue','Blu','#2b7fff','#ffffff'],['red','Rosso','#ff2a2a','#ffffff'],['yellow','Giallo','#ffe600','#0b2a3a'],['white','Bianco','#ffffff','#0b2a3a'],['orange','Arancione','#ff8a00','#ffffff'],['lime','Verde lime','#7dff00','#0b2a3a'],['magenta','Magenta','#ff2fb3','#ffffff'],['cyan','Ciano','#00e5ff','#0b2a3a']];
function lnBuild(dashed){
 var out=[];
 LN_COLORS.forEach(function(c){[['s','fine',2.4,'9 7'],['t','grossa',4.6,'13 9']].forEach(function(v){out.push([c[0]+'-'+v[0],c[1]+' '+v[1],c[2],v[2],c[3],+(v[2]+3.2).toFixed(1),dashed?v[3]:null]);});});
 return out;
}
var LINES=lnBuild(false),BOWLINES=lnBuild(true),LINE_MAP={},BOWLINE_MAP={};
LINES.forEach(function(l){LINE_MAP[l[0]]=l;});BOWLINES.forEach(function(l){BOWLINE_MAP[l[0]]=l;});
var LN_OLD={blue:'blue-s',blue2:'blue-t',red:'red-s',yellow:'yellow-s',white:'white-s',orange:'orange-t',lime:'lime-s',magenta:'magenta-t',cyand:'cyan-t',redd:'red-t'};
var LN_THR=['never','std','5','10','15'],BOW_THR=['never','2','5','10','20'];
gps.boat='arrow';gps.lineId='blue-s';gps.bowId='white-s';gps.lineOn=true;gps.lineThr='std';gps.bowThr='never';gps.lastH=null;gps.zooming=false;gps.pend=false;
var sb=lsGet('isobate_boat');if(sb&&BOAT_MAP[sb])gps.boat=sb;
var sl=lsGet('isobate_line');if(sl&&LN_OLD[sl])sl=LN_OLD[sl];if(sl&&LINE_MAP[sl])gps.lineId=sl;
var sw=lsGet('isobate_bowstyle');if(sw&&BOWLINE_MAP[sw])gps.bowId=sw;
gps.lineOn=lsGet('isobate_lineon')!=='0';
var st=lsGet('isobate_linethr');if(st&&LN_THR.indexOf(st)>=0)gps.lineThr=st;
var bt=lsGet('isobate_bowthr');if(bt&&BOW_THR.indexOf(bt)>=0)gps.bowThr=bt;
function gpsLS(){return LINE_MAP[gps.lineId]||LINES[0];}
function bowLS(){return BOWLINE_MAP[gps.bowId]||BOWLINES[0];}
function gpsLineH(v,h){
 if(!gps.lineOn)return null;
 var t=gps.lineThr;
 if(t==='never')return h!==null?h:((gps.lastH===null||gps.lastH===undefined)?null:gps.lastH);
 if(h===null)return null;
 if(t==='std')return h;
 return (v!==null&&v>=(+t)/unitSpeed()[2])?h:null;
}
function gpsRedo(){if(gps.dot&&gps.c&&gps.last){gpsMove(gps.last,gpsVec(gps.c).v,gpsF.h);}bowDraw();}
function gpsBoatRefresh(){if(gps.arrow){map.removeLayer(gps.arrow);gps.arrow=null;}gpsRedo();}
function gpsLineRefresh(){if(!gps.shaft)return;var l=gpsLS();gps.shaft.setStyle({color:l[2],weight:l[3],dashArray:l[6]||null});gps.shaftH.setStyle({color:l[4],weight:l[5]});}
function stGrid(items,cur,cols,cell,onPick){
 var g=wpH('div',{class:'wpig st'+cols}),btns={};
 items.forEach(function(it){
  var b=wpH('button',{class:'wpib'+(it[0]===cur?' sel':''),type:'button','aria-label':it[1]});
  b.innerHTML=cell(it)+'<span>'+it[1]+'</span>';
  b.addEventListener('click',function(){for(var k in btns)btns[k].className='wpib';b.className='wpib sel';onPick(it[0]);});
  btns[it[0]]=b;g.appendChild(b);
 });
 return g;
}
function boatPanel(){
 var bd=wpFrame('Stile della barca');
 bd.appendChild(wpH('p',{style:'margin:0 0 8px;color:#456;font-size:calc(13px*var(--fs))',text:'Scegli come appare il tuo cursore sulla mappa. Si orienta secondo la rotta.'}));
 bd.appendChild(stGrid(BOATS,gps.boat,3,function(b){return boatSvg(b,48);},function(id){gps.boat=id;lsSet('isobate_boat',id);gpsBoatRefresh();wpCloseP();}));
}
function lnPrev(l){
 var d=l[6]?' stroke-dasharray="'+l[6]+'"':'';
 return '<svg width="100%" height="34" viewBox="0 0 120 34" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="34" fill="#0a2250"/><rect x="60" width="60" height="34" fill="#d9d2b8"/><line x1="6" y1="17" x2="114" y2="17" stroke="'+l[4]+'" stroke-width="'+l[5]+'" stroke-opacity=".6"'+d+'/><line x1="6" y1="17" x2="114" y2="17" stroke="'+l[2]+'" stroke-width="'+l[3]+'"'+d+'/></svg>';
}
function lnPanelBase(bd,c){
 bd.appendChild(wpH('button',{text:c.name+': '+(c.on?'ON':'OFF'),style:'width:100%;margin:0 0 12px;font-size:calc(16px*var(--fs));background:'+(c.on?'#16a34a':'#6b7c85'),on:{click:c.toggle}}));
 bd.appendChild(wpH('div',{style:'margin:6px 0 2px;font-weight:700;font-size:calc(14px*var(--fs))',text:c.thrTitle}));
 bd.appendChild(wpH('p',{style:'margin:0 0 6px;color:#456;font-size:calc(12px*var(--fs))',text:c.thrNote}));
 bd.appendChild(stGrid(c.thr,c.thrCur,3,function(){return '';},c.thrPick));
 bd.appendChild(wpH('div',{style:'margin:14px 0 4px;font-weight:700;font-size:calc(14px*var(--fs))',text:'Colore e spessore'}));
 bd.appendChild(stGrid(c.styles,c.styleCur,2,lnPrev,c.stylePick));
}
function linePanel(){
 var bd=wpFrame('Linea di rotta'),u=unitSpeed()[3];
 lnPanelBase(bd,{
  name:'Linea di rotta',on:gps.lineOn,
  toggle:function(){gps.lineOn=!gps.lineOn;lsSet('isobate_lineon',gps.lineOn?'1':'0');gpsRedo();linePanel();},
  thrTitle:'Togli la linea quando la velocità scende sotto',
  thrNote:'«Mai»: la linea resta sempre, anche da fermo. I valori 5, 10 e 15 sono nell’unità di velocità scelta ('+u+'). La freccia resta comunque visibile.',
  thr:[['never','Mai'],['std','Standard 0,3 kn'],['5','5 '+u],['10','10 '+u],['15','15 '+u]],thrCur:gps.lineThr,
  thrPick:function(id){gps.lineThr=id;lsSet('isobate_linethr',id);gpsRedo();},
  styles:LINES,styleCur:gps.lineId,
  stylePick:function(id){gps.lineId=id;lsSet('isobate_line',id);gpsLineRefresh();wpCloseP();}
 });
}
function bowPanel(){
 var bd=wpFrame('Linea della prua'),u=unitSpeed()[3],h=bowHeading();
 lnPanelBase(bd,{
  name:'Linea della prua',on:gps.bowOn,
  toggle:function(){bowSet(!gps.bowOn);bowPanel();},
  thrTitle:'Spegni la linea quando la velocità sale sopra',
  thrNote:'«Mai»: la linea resta sempre accesa. Ad alta velocità prua e rotta coincidono, quindi la linea si spegne da sola e ricompare appena rallenti. I valori sono nell’unità di velocità scelta ('+u+').',
  thr:[['never','Mai'],['2','2 '+u],['5','5 '+u],['10','10 '+u],['20','20 '+u]],thrCur:gps.bowThr,
  thrPick:function(id){gps.bowThr=id;lsSet('isobate_bowthr',id);bowDraw();},
  styles:BOWLINES,styleCur:gps.bowId,
  stylePick:function(id){gps.bowId=id;lsSet('isobate_bowstyle',id);bowLineRefresh();wpCloseP();}
 });
 bd.appendChild(wpH('div',{style:'margin:18px 0 4px;font-weight:700;font-size:calc(14px*var(--fs))',text:'Bussola e calibrazione'}));
 bd.appendChild(wpH('small',{style:'display:block;margin:4px 0 10px;color:#456',text:!gps.bowOn?'Linea spenta.':(h===null?'Bussola: ancora nessun dato…':'Bussola attiva · prua '+Math.round(h)+'° · correzione '+Math.round(gps.bowOff)+'°'+(bowAutoOff()?' · linea spenta in automatico: sei sopra la soglia':''))}));
 bd.appendChild(wpH('div',null,[wpH('button',{text:'Calibra la prua adesso',on:{click:bowCalibrate}}),wpH('button',{text:'Azzera calibrazione',style:'margin-left:6px;background:#6b7c85',on:{click:function(){bowReset();bowPanel();}}})]));
 bd.appendChild(wpH('small',{style:'display:block;margin-top:12px;color:#456;line-height:1.4',text:'La linea mostra la direzione in cui punta davvero la barca, letta dalla bussola del telefono: a bassa velocità, con vento o corrente forti è diversa dalla rotta. Fissa il telefono in verticale con il retro verso la prua, oppure piatto con il bordo alto verso la prua, lontano da motori e metalli. La bussola indica il nord magnetico: per correggere l’errore e la posizione del telefono, naviga dritto a più di 3 kn e tocca «Calibra».'}));
}

var GPS_MINV=0.1543;
var UNITS_SPEED=[['kn','kn',1.943844,'kn'],['kmh','km/h',3.6,'km/h'],['mph','mph',2.236936,'mph']];
var UNITS_DIST=[['nm','NM'],['km','km'],['mi','mi']];
var UNITS_DEPTH=[['m','m'],['ft','ft'],['fm','fm']];
var UNITS_TEMP=[['c','°C'],['f','°F']];
var UNITS_COORD=[['dd','DD'],['ddm','DDM'],['dms','DMS']];
var UNITS_FUEL=[['l','L/h'],['gal','gal/h']];
var UNIT_SETS={speed:UNITS_SPEED,dist:UNITS_DIST,depth:UNITS_DEPTH,temp:UNITS_TEMP,wind:UNITS_SPEED,coord:UNITS_COORD,fuel:UNITS_FUEL};
var units={speed:'kn',dist:'nm',depth:'m',temp:'c',wind:'kn',coord:'dd',fuel:'l'};
try{
 var uj=JSON.parse(lsGet('isobate_units')||'null');
 if(uj)for(var uk in UNIT_SETS)if(UNIT_SETS[uk].some(function(u){return u[0]===uj[uk];}))units[uk]=uj[uk];
}catch(e){}
function unitsSave(){lsSet('isobate_units',JSON.stringify(units));}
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
  b.addEventListener('click',function(){mark(o[0]);pick(o[0]);});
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
 sec.appendChild(wpH('div',{class:'ut',text:'Consumi'}));
 sec.appendChild(wpH('div',{class:'uex',style:'margin:0 0 6px',text:'Serve a stimare il carburante quando usi «Vai» su un waypoint. Imposta due profili, crociera veloce e crociera lenta: per ciascuno la velocità a cui navighi e quanto consumi a quella velocità.'}));
 sec.appendChild(chipRow(UNITS_FUEL.map(function(o){return [o[0],o[1]];}),units.fuel,function(id){units.fuel=id;unitsSave();fill();redo();},'','Unità dei consumi'));
 sec.appendChild(box);sec.appendChild(ex);fill();cex();bd.appendChild(sec);
 return function(){fill();cex();};
}
function unitsPanel(){
 var bd=wpFrame('Unità di misura'),fuelRef=null;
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
function settingsPanel(){
 var bd=wpFrame('Impostazioni');
 var sec=wpH('div',{class:'usec'}),seg=chipRow(FS_LEVELS.map(function(f){return [f[0],f[1],'<span style="font-size:'+f[3]+'px;line-height:1.2">Aa</span><small>'+f[1]+'</small>'];}),fsLevel,function(id){fsLevel=id;lsSet('isobate_fs',fsLevel);fsApply();},'big','Dimensione del testo');
 sec.appendChild(wpH('div',{class:'ut',text:'Dimensione del testo'}));
 sec.appendChild(seg);
 sec.appendChild(wpH('div',{class:'uex',text:'Cambia subito in tutta l’app. «Normale» è la misura di prima: «Piccolo» è più piccolo del 25%, «Grande» più grande del 40%.'}));
 bd.appendChild(sec);
}

// --- Strumenti rapidi: funzioni operative ON/OFF. Per aggiungerne una: una riga in QUICK_TOOLS e leggere quickTools.<id> dove serve ---
var QUICK_TOOLS=[['depthBand','Fascia personalizzata']];
var quickTools={depthBand:false},qkBtn=null;
try{var qj=JSON.parse(lsGet('isobate_quick')||'null');if(qj)QUICK_TOOLS.forEach(function(q){if(typeof qj[q[0]]==='boolean')quickTools[q[0]]=qj[q[0]];});}catch(e){}
function quickMark(){if(qkBtn)qkBtn.className=QUICK_TOOLS.some(function(q){return quickTools[q[0]];})?'on':'';}
function quickSet(id,on){quickTools[id]=!!on;lsSet('isobate_quick',JSON.stringify(quickTools));quickMark();render();}
function quickCheck(id,text){var cb=wpH('input',{type:'checkbox'});cb.checked=!!quickTools[id];cb.addEventListener('change',function(){quickSet(id,cb.checked);});return wpH('label',{},[cb,' '+text]);}
function quickPanel(){
 var bd=wpFrame('Strumenti rapidi'),sec=wpH('div',{class:'usec'});
 var cs=wpH('div',{class:'usec'}),cb0=wpH('button',{text:'Checklist ('+CL.length+')',on:{click:function(){clList();}}});cb0.setAttribute('style','margin-top:0;width:100%;text-align:left');
 cs.appendChild(cb0);bd.appendChild(cs);
 QUICK_TOOLS.forEach(function(q){sec.appendChild(quickCheck(q[0],q[1]));});
 bd.appendChild(sec);
}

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
function baseNow(){return map.hasLayer(osm)?'osm':'sat';}
function baseSet(id){
 if(id==='osm'){if(map.hasLayer(sat))map.removeLayer(sat);if(!map.hasLayer(osm))osm.addTo(map);}
 else{if(map.hasLayer(osm))map.removeLayer(osm);if(!map.hasLayer(sat))sat.addTo(map);}
 lsSet('isobate_base',id);
}
function mapPanel(){
 var bd=wpFrame('Mappa');
 function tit(t){bd.appendChild(wpH('div',{style:'margin:10px 0 4px;font-weight:700;font-size:calc(14px*var(--fs))',text:t}));}
 tit('Orientamento');
 bd.appendChild(wpH('p',{style:'margin:0 0 6px;color:#456;font-size:calc(12px*var(--fs))',text:'Con «Rotta in alto» la mappa ruota e si blocca su di te. Puoi cambiare anche toccando la bussola in alto a destra.'}));
 bd.appendChild(stGrid([['north','Nord in alto'],['course','Rotta in alto']],gps.cu?'course':'north',2,function(){return '';},setOrient));
 tit('Sfondo');
 bd.appendChild(stGrid([['sat','Satellite'],['osm','Cartina geografica']],baseNow(),2,function(){return '';},baseSet));
 tit('Trasparenza dei colori del fondale');
 var cur=Math.round((parseFloat(map.getPane('bands').style.opacity)||0)*100),lab=wpH('span',{style:'float:right;font-weight:700',text:cur+'%'});
 bd.appendChild(wpH('p',{style:'margin:0 0 4px;color:#456;font-size:calc(12px*var(--fs))'},['Verso sinistra i colori sono più trasparenti, verso destra più intensi.',lab]));
 bd.appendChild(wpH('input',{type:'range',min:'0',max:'100',value:String(cur),style:'width:100%',on:{input:function(e){var v=+e.target.value;map.getPane('bands').style.opacity=v/100;lab.textContent=v+'%';lsSet('isobate_bandop',String(v));}}}));
 tit('Linee batimetriche');stashPut(bd,'g_iso');
 tit('Colorazione');stashPut(bd,'g_bands');
 tit('Personalizzazione');
 var nt='margin:0 0 6px;color:#456;font-size:calc(12px*var(--fs))';
 bd.appendChild(wpH('p',{style:nt,text:'Tavolozza dei colori: tutte vanno dal chiaro (poco profondo) allo scuro (profondo).'}));
 bd.appendChild(stGrid(BAND_PALS.map(function(q,i){return [i,q.n];}),bandPal,5,function(it){return '<i style="display:block;height:26px;border-radius:5px;margin:0 0 4px;background:'+bandSwatch(BAND_PALS[it[0]])+'"></i>';},function(i){bandApply(i,bandShift,true);}));
 bd.appendChild(wpH('p',{style:nt+';margin-top:12px',text:'Posizione delle sfumature: verso sinistra i colori scuri arrivano con meno profondità, verso destra più in basso. Al centro è l’impostazione standard.'}));
 bd.appendChild(wpH('input',{type:'range',min:'-100',max:'100',step:'5',value:String(bandShift),'aria-label':'Posizione delle sfumature',style:'width:100%',on:{input:function(e){bandApply(bandPal,+e.target.value,true);}}}));
 bd.appendChild(wpH('div',{style:'display:flex;justify-content:space-between;color:#456;font-size:calc(12px*var(--fs))'},[wpH('span',{text:'Meno profondo'}),wpH('span',{text:'Più profondo'})]));
}
function devPanel(){
 var bd=wpFrame('Sviluppatore');
 bd.appendChild(wpH('p',{style:'margin:0 0 6px;color:#456;font-size:calc(12px*var(--fs))',text:'Impostazioni di sviluppo: nell’app rilasciata questa scheda non sarà presente.'}));
 stashPut(bd,'g_lines');stashPut(bd,'g_dev');
 var cbT=wpH('input',{type:'checkbox'});cbT.checked=tideDemo;
 cbT.addEventListener('change',function(){tideDemo=cbT.checked;lsSet('isobate_tide_demo',tideDemo?'1':'0');});
 bd.appendChild(wpH('label',{},[cbT,' Maree: usa dati di prova (inventati, non reali)']));
}
// Avviso di sicurezza: al primo avvio e poi richiamabile da «Fonti». La chiave isobate_avviso ricorda solo che è stato letto.
function avvShow(){
 if(document.getElementById('avv'))return;
 var d=wpH('div',{id:'avv',role:'dialog','aria-modal':'true','aria-label':'Avviso di sicurezza'});
 d.appendChild(wpH('div',{class:'avvb'},[
  wpH('h2',{text:'Mappa isobate – avviso di sicurezza'}),
  wpH('p',{text:'Non è una carta nautica: non usarla per la navigazione né per la sicurezza in mare. Usa carte ufficiali aggiornate e gli strumenti di bordo.'}),
  wpH('p',{text:'Le profondità possono essere sbagliate, e secche, scogli o ostacoli possono mancare. Nelle zone tratteggiate la profondità è solo ipotizzata.'}),
  wpH('p',{text:'Posizione GPS, tracce, maree, rotte e stime dei consumi sono solo indicative.'}),
  wpH('button',{text:'Ho capito',type:'button',on:{click:function(){lsSet('isobate_avviso','1');document.body.removeChild(d);}}})
 ]));
 document.body.appendChild(d);
}
function srcPanel(){
 var bd=wpFrame('Fonti');
 bd.appendChild(wpH('button',{text:'Avviso di sicurezza',type:'button',style:'margin:0 0 14px',on:{click:avvShow}}));
 stashPut(bd,'g_src');
 bd.appendChild(wpH('h2',{text:'Maree'}));bd.appendChild(wpH('p',{text:TIDE_NOTE}));
}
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
  b.addEventListener('click',function(){for(var k in btns)btns[k].className='wpib';b.className='wpib sel';onPick(ic[0]);});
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
function wpDraw(w){wpUndraw(w.id);if(!wpShow)return;var m=L.marker([w.lat,w.lon],{pane:'wp',icon:wpIcon(w),keyboard:false});m.on('click',function(){wpPopup(w.id);});m.addTo(map);wpLayer[w.id]=m;}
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
 wpAdd(gps.last.lat,gps.last.lng,'gps',gps.c?gps.c.accuracy:0);
}
function wpDelete(id){
 wp=wp.filter(function(w){return w.id!==id;});wpUndraw(id);
 if(gps.goto===id){gps.goto=null;gps.arrived=false;wpGoUpdate();if(gps.c)gpsRender();}
 wpSave();
}

function wpGo(id){
 var w=wpGet(id);if(!w)return;gps.goto=id;gps.arrived=false;wpCloseP();wpGoUpdate();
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
 var a={lat:me.lat,lng:me.lng},b={lat:w.lat,lng:w.lon},d=wpDist(a,b),x=' <span data-x="1" class="gpsx">✕</span>',h;
 if(d<25){h='<div class="gpsnn"><b>Arrivato</b> · '+escHtml(w.name)+x+'</div>';if(!gps.arrived){gps.arrived=true;try{if(navigator.vibrate)navigator.vibrate([200,100,200]);}catch(e){}}}
 else{
  if(d>60)gps.arrived=false;
  var r=wpEta(w,a,b,d);
  h='<div class="gpsnn">→ <b>'+escHtml(w.name)+'</b>'+x+'</div><div class="gpsnd">'+wpFmtDist(d)+'</div><div class="gpsnb">'+wpDir(wpBrg(a,b))+'</div>'
   +(r.away?'<div class="gpsl">In allontanamento</div>':'<div class="gpsl">ETA '+(r.s!==null?wpFmtHm(r.s):'--')+'</div><div class="gpsl">Arrivo '+(r.s!==null?wpArrTxt(r.s):'--')+'</div>');
 }
 if(itRun)h+=itBadge();
 gpsNav.innerHTML=h;gpsNav.style.display='block';gpsInfo.className='nv';
}
// Finestra informativa prima di avviare la navigazione (la navigazione parte solo da «Inizia navigazione»: wpGo non cambia)
function wpGoAsk(id,back){
 var w=wpGet(id);if(!w)return;
 if(!gps.last){itRun=null;wpGo(id);return;}
 var d=wpDist({lat:gps.last.lat,lng:gps.last.lng},{lat:w.lat,lng:w.lon}),miss;
 function row(l,v){return wpH('div',{class:'npl'},[wpH('span',{text:l}),wpH('b',{text:v})]);}
 var bd=wpFrame('Pianificazione viaggio');
 bd.appendChild(wpH('div',{class:'usec'},[row('Waypoint',w.name),row('Distanza',wpFmtDist(d))]));
 miss=itProfiles(bd,d);
 bd.appendChild(wpH('p',{class:'uex',text:'⚠️ Stima teorica basata sui consumi e sulle velocità inseriti dall’utente.'}));
 if(miss)bd.appendChild(wpH('p',{class:'uex',style:'margin-top:2px',text:'Per completare le stime imposta velocità e consumi in Unità di misura.'}));
 bd.appendChild(wpH('div',{style:'margin-top:14px'},[
  wpH('button',{text:'Annulla',type:'button',style:'background:#6b7c85;margin-right:8px',on:{click:function(){if(back)back();else wpCloseP();}}}),
  wpH('button',{text:'Inizia navigazione',type:'button',on:{click:function(){itRun=null;wpGo(id);}}})
 ]));
 bd.appendChild(wpH('div',{},[clBtn('Aggiungi tappe o cambia partenza',function(){itNew([id]);},'')]));
}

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
 itDraw();
 if(typeof xhWake==='function')xhWake();
}
function itPickEnd(ok,quiet){
 var p=itPicking;if(!p)return;
 itPicking=null;
 map.getContainer().removeChild(p.bar);document.body.className='';
 gps.follow=p.follow;gpsUI();
 if(quiet)return;
 itDraft=p.draft;
 if(ok){var c=map.getCenter();p.done({lat:c.lat,lng:c.lng});}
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
 add('Salva e chiudi',function(){if(itSave(true))itDiscard();},'',!d.stops.length);
 add('Percorri',function(){itStart(d.stops);},'',!d.stops.length);
 add('Cancella itinerario',function(){itDiscard();wpToast(saved?'Chiuso. Resta salvato in Itinerari.':'Itinerario cancellato.');},'wpd');
 add('Torna alla pianificazione',itPlan,'',false,'#6b7c85');
 if(saved)bd.appendChild(wpH('p',{class:'uex',text:'È già salvato: «Cancella itinerario» lo chiude soltanto, resta in Itinerari.'}));
 if(!d.stops.length)bd.appendChild(wpH('p',{class:'uex',text:'Aggiungi almeno una tappa per salvarlo o percorrerlo.'}));
 return true;
}
window.addEventListener('popstate',function(){if(itInPanel&&wpOpen)setTimeout(itCloseAsk,0);});

// annullare richiede due tocchi, per non perdere il percorso per sbaglio
function itArmBtn(cls,style,fn){
 var label='✕ Annulla itinerario',armed=0;
 var b=wpH('button',{type:'button',class:cls,text:label});
 if(style)b.setAttribute('style',style);
 b.addEventListener('click',function(){
  if(armed){clearTimeout(armed);armed=0;b.textContent=label;fn();return;}
  b.textContent='Tocca ancora per annullare';
  armed=setTimeout(function(){armed=0;b.textContent=label;},4000);
 });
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
 return {id:'pt'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:'Punto mappa '+(m+1),lat:c.lat,lon:c.lng};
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
  if(miss)note('Per completare le stime imposta velocità e consumi in Unità di misura.');
  note('La navigazione parte dalla tua posizione verso la tappa 1 e passa alla successiva a meno di 25 m.');
 }
 var grey='background:#6b7c85;margin-right:8px';
 bd.appendChild(wpH('div',{style:'margin-top:14px'},[
  clBtn('Itinerari',itList,'',false,grey),
  clBtn('Salva',function(){itSave();},'',!d.stops.length,'margin-right:8px'),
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
    clArm('Elimina',function(){var l=itAll();if(l&&itWrite(l.filter(function(x){return x.id!==it.id;})))itList();})])]));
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
 if(wpDist(me,{lat:w.lat,lng:w.lon})>=25)return;
 if(itRun.i<itRun.ids.length-1)itNext('Arrivato a '+w.name+'. ');
 else if(!itRun.done){itRun.done=true;itDraw();}
}
function itNext(msg){
 var j=itRun.i+1;
 while(j<itRun.ids.length&&!wpGet(itRun.ids[j]))j++;
 if(j>=itRun.ids.length)return;
 itRun.i=j;gps.goto=itRun.ids[j];gps.arrived=false;wpGoUpdate();itDraw();
 try{if(navigator.vibrate)navigator.vibrate([200,100,200]);}catch(e){}
 wpToast(escHtml(msg+'Ora verso '+wpGet(gps.goto).name+' (tappa '+(j+1)+' di '+itRun.ids.length+').'),null,8000);
}
function itBadge(){
 var n=itRun.ids.length;
 return '<div class="gpsl">Tappa '+(itRun.i+1)+'/'+n+(itRun.i<n-1?' <span data-n="1" class="gpsx">Salta ›</span>':'')+'</div>';
}
L.DomEvent.on(gpsNav,'click',function(ev){
 var t=ev&&ev.target;if(!itRun||!t||!t.getAttribute||!t.getAttribute('data-n'))return;
 itNext('');if(gps.c)gpsRender();
});

function wpXe(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c];});}
function wpGpx(){
 var x='<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Mappa isobate" xmlns="http://www.topografix.com/GPX/1/1">\n';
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
// «Salva sul telefono»: scrive il file nella cartella pubblica Documenti/Isobate (Android 11+: l'app può creare i propri file lì, senza permessi)
function natSaveDevice(n,text){
 var fs=natPlugin('Filesystem');
 if(!fs||typeof fs.writeFile!=='function'){wpToast('Salvataggio nel telefono non disponibile in questa versione.');return false;}
 function ok(){wpToast('Salvato nel telefono: Documenti/Isobate/'+escHtml(n));}
 function ko(e){wpToast('Non riesco a salvare nel telefono: '+escHtml(String(e&&e.message?e.message:e)),null,9000);}
 try{fs.writeFile({path:'Isobate/'+n,data:text,directory:'DOCUMENTS',encoding:'utf8',recursive:true}).then(ok,ko);}catch(e){ko(e);return false;}
 return true;
}
function saveBlobFile(n,text,toastMsg){
 if(natSaveShare(n,text))return;
 var b=new Blob([text],{type:'application/gpx+xml'}),u=URL.createObjectURL(b),a=document.createElement('a');
 a.href=u;a.download=n;document.body.appendChild(a);a.click();
 setTimeout(function(){document.body.removeChild(a);URL.revokeObjectURL(u);},1500);
 wpToast(toastMsg||'File «'+n+'» scaricato nella cartella Download del telefono.');
}
function wpDownload(){
 if(!wp.length){wpToast('Nessun punto da esportare.');return;}
 var d=new Date(),n='mappa-isobate-waypoint-'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'.gpx';
 saveBlobFile(n,wpGpx());lsSet('isobate_lastexp',String(Date.now()));
}
function wpSaveDev(){
 if(!wp.length){wpToast('Nessun punto da esportare.');return;}
 var d=new Date();natSaveDevice('mappa-isobate-waypoint-'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'.gpx',wpGpx());lsSet('isobate_lastexp',String(Date.now()));
}
function wpShare(){
 try{var f=new File([wpGpx()],'mappa-isobate-waypoint.gpx',{type:'application/gpx+xml'});navigator.share({files:[f],title:'Waypoint Mappa isobate'}).then(function(){lsSet('isobate_lastexp',String(Date.now()));}).catch(function(e){if(!e||e.name!=='AbortError')wpDownload();});}catch(e){wpDownload();}
}
function wpCanShare(){try{return !!(navigator.canShare&&navigator.share&&navigator.canShare({files:[new File(['x'],'x.gpx',{type:'application/gpx+xml'})]}));}catch(e){return false;}}

var wpP=document.createElement('div');wpP.id='wpp';document.body.appendChild(wpP);
function wpOpenP(){wpP.style.display='flex';if(!wpOpen){wpOpen=true;try{history.pushState({wp:1},'');}catch(e){}}}
function wpCloseP(fromPop){itInPanel=false;itAsking=false;tideShown=false;wpP.style.display='none';if(wpOpen){wpOpen=false;if(!fromPop){try{if(history.state&&history.state.wp)history.back();}catch(e){}}}}
window.addEventListener('popstate',function(){if(wpOpen)wpCloseP(true);});
var STASH=['g_lines','g_iso','g_bands','g_dev','g_src'];
function stashBack(){var h=document.getElementById('stash');if(!h)return;STASH.forEach(function(id){var e=document.getElementById(id);if(e&&e.parentNode!==h)h.appendChild(e);});}
function stashPut(bd,id){var e=document.getElementById(id);if(e)bd.appendChild(e);}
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
   var x=wpImport(l);wpList();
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
 bd.appendChild(wpH('label',null,[wpH('input',{type:'checkbox',checked:wpShow,on:{change:function(e){wpShow=!!e.target.checked;lsSet('isobate_wpshow',wpShow?'1':'0');wp.forEach(wpDraw);}}}),' Mostra i punti sulla mappa']));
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
 var del=wpH('button',{text:'Elimina',class:'wpd',style:'margin-left:6px'}),armed=false;
 del.addEventListener('click',function(){if(!armed){armed=true;del.textContent='Tocca ancora per eliminare';return;}wpDelete(id);wpCloseP();});
 bd.appendChild(wpH('div',null,[
  wpH('button',{text:'Salva',on:{click:function(){w.name=(nm.value||'').trim().slice(0,80)||wpNextName();w.note=(nt.value||'').trim().slice(0,500);w.icon=icon;w.moon=mn;wpSave();wpDraw(w);if(gps.c)gpsRender();wpCloseP();}}}),
  del,wpH('button',{text:'Annulla',style:'margin-left:6px;background:#6b7c85',on:{click:function(){wpCloseP();}}})
 ]));
}

map.on('contextmenu',function(e){if(!gps.cu)wpAdd(e.latlng.lat,e.latlng.lng,'map');});
natReady(function(){wpLoad();wp.forEach(wpDraw);});
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(){});}catch(e){}

var trkB=[];
var TRK_KEY='isobate_tracks',TRK_CUR='isobate_trk_cur',TRK_MAX=20000,TRK_LIM=5000000,TRK_MAXVIS=3;
var trks=[],trkShowIds=[],trkCur=null,trkLive=null,trkLayers={},trkBtn=null,menuOpen=false,mnuB=null,mnuD=null;
var trkLastT=0,TRK_GAP_MS=10000,trkRecovered=false,trkWarnP=false,trkWarnM=false,trkWarnM2=false,trkSaveFail=false;
function trkUsage(){var n=0;['isobate_tracks','isobate_trk_cur','isobate_wp','isobate_trkshow'].forEach(function(k){var v=lsGet(k);if(v)n+=k.length+v.length;});return n;}
function trkFmtSize(b){return b<1048576?Math.max(1,Math.round(b/1024))+' KB':(b/1048576).toFixed(1).replace('.',',')+' MB';}
function trkAlert(msg){wpToast('⚠ '+escHtml(msg),null,15000);try{if(navigator.vibrate)navigator.vibrate([300,150,300]);}catch(e){}}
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
 if(trkShowIds.length>TRK_MAXVIS)trkShowIds=trkShowIds.slice(-TRK_MAXVIS);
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
function trkText(){
 if(!trkCur)return '';
 var s=trkStats(trkCur);
 return '<div class="gpsr">● REC '+wpFmtDist(s.dist)+' · '+trkFmtDur((Date.now()-trkCur.t0)/1000)+((trkWarnP||trkWarnM||trkSaveFail)?' ⚠':'')+'</div>';
}
function trkUI(){if(trkBtn){trkBtn.className='mnui'+(trkCur?' rec':'');if(trkBtn._lab)trkBtn._lab.textContent=trkCur?'Ferma registrazione':'Registra traccia';}if(mnuB&&!menuOpen)mnuB.className=trkCur?'rec':'';}
function trkLL(t){return t.pts.map(function(p){return [p[0],p[1]];});}
function trkVisCount(){return trkShowIds.filter(function(id){return !!trkGet(id);}).length;}
var TRK_COLORS=[['#000000','Nero'],['#ffffff','Bianco'],['#2b7fff','Blu'],['#ff2a2a','Rosso'],['#ffe600','Giallo'],['#ff8a00','Arancione'],['#7dff00','Verde lime'],['#ff2fb3','Magenta'],['#00e5ff','Ciano'],['#9333ea','Viola']];
var TRK_WS=[1,2,3,5],trkDef={color:'#000000',w:2},trkHalos={},trkLiveH=null;
try{var tj=JSON.parse(lsGet('isobate_trkstyle')||'null');if(tj){if(TRK_COLORS.some(function(c){return c[0]===tj.color;}))trkDef.color=tj.color;if(TRK_WS.indexOf(tj.w)>=0)trkDef.w=tj.w;}}catch(e){}
function trkDefSave(){lsSet('isobate_trkstyle',JSON.stringify(trkDef));}
function trkStyleOf(t){var c=t&&t.color,w=t&&t.w;return {c:TRK_COLORS.some(function(x){return x[0]===c;})?c:trkDef.color,w:TRK_WS.indexOf(w)>=0?w:trkDef.w};}
function trkHaloC(c){var r=parseInt(c.substr(1,2),16),g=parseInt(c.substr(3,2),16),b=parseInt(c.substr(5,2),16);return (0.299*r+0.587*g+0.114*b)<110?'#ffffff':'#0b2a3a';}
function trkUndraw(id){if(trkLayers[id]){map.removeLayer(trkLayers[id]);delete trkLayers[id];}if(trkHalos[id]){map.removeLayer(trkHalos[id]);delete trkHalos[id];}}
function trkRestyle(){trks.forEach(trkDraw);if(trkLive){var st=trkStyleOf(null);trkLive.setStyle({color:st.c,weight:st.w});if(trkLiveH)trkLiveH.setStyle({color:trkHaloC(st.c),weight:st.w+2.4});}}
function trkDraw(t){
 trkUndraw(t.id);if(trkShowIds.indexOf(t.id)<0||t.pts.length<2)return;
 var st=trkStyleOf(t),ll=trkLL(t);
 trkHalos[t.id]=L.polyline(ll,{renderer:gpsR,interactive:false,color:trkHaloC(st.c),weight:st.w+2.4,opacity:.5}).addTo(map);
 trkLayers[t.id]=L.polyline(ll,{renderer:gpsR,interactive:false,color:st.c,weight:st.w,opacity:1}).addTo(map);
}
function trkStart(silent){
 if(trkCur)return;
 if(gps.watch===null)gpsStart();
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
 var t=trkCur;trkCur=null;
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
 var room=trkVisCount()<TRK_MAXVIS;if(room)trkShowIds.push(t.id);
 trks.push(t);trkSave();trkDraw(t);
 wpToast('Traccia salvata · '+escHtml(trkSummary(t))+(room?'':' · non visibile: massimo '+TRK_MAXVIS+' tracce visibili insieme'));if(gps.c)gpsRender();
}
function trkGet(id){return trks.filter(function(t){return t.id===id;})[0];}
function trkDelete(id){trks=trks.filter(function(t){return t.id!==id;});trkShowIds=trkShowIds.filter(function(x){return x!==id;});trkUndraw(id);trkSave();}

function trkGpxHead(){return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Mappa isobate" xmlns="http://www.topografix.com/GPX/1/1">\n';}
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
function trkFileName(t){var d=new Date(t.t0);return 'mappa-isobate-traccia-'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'-'+pad2(d.getHours())+pad2(d.getMinutes())+'.gpx';}
function trkDownload(t){saveBlobFile(trkFileName(t),trkGpx(t));}
function trkSaveDev(t){natSaveDevice(trkFileName(t),trkGpx(t));}
function trkSaveDevAll(){
 if(!trks.length){wpToast('Nessuna traccia da esportare.');return;}
 var d=new Date();natSaveDevice('mappa-isobate-tracce-'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'.gpx',trkGpxAll(trks.slice().sort(function(a,b){return a.t0-b.t0;})));
}
function trkDownloadAll(){
 if(!trks.length){wpToast('Nessuna traccia da esportare.');return;}
 var d=new Date();saveBlobFile('mappa-isobate-tracce-'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'.gpx',trkGpxAll(trks.slice().sort(function(a,b){return a.t0-b.t0;})));
}
function trkShare(t){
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
 if(trkCur){bd.appendChild(wpH('div',{class:'wprow'},[wpH('b',{text:'● In registrazione'}),wpH('small',{text:trkSummary(trkCur)+' · '+trkCur.pts.length+' punti'}),wpH('div',{class:'bt'},[wpH('button',{text:'Ferma e salva',on:{click:function(){trkStop();trkList();}}})])]));}
 var inp=wpH('input',{type:'file',style:'display:none'});
 inp.addEventListener('change',function(){
  var f=inp.files&&inp.files[0];if(!f)return;
  if(f.size>30e6){wpToast('File troppo grande.');return;}
  var r=new FileReader();
  r.onload=function(){try{var l=trkParseGpx(String(r.result));if(!l.length){wpToast('Nel file non trovo tracce (formato accettato: GPX).');return;}var x=trkImport(l);trkList();wpToast('Importate '+x.add+' tracce'+(x.skip?', '+x.skip+' già presenti':'')+'.');}catch(e){wpToast('Non riesco a leggere questo file.');}};
  r.onerror=function(){wpToast('Non riesco ad aprire il file.');};
  r.readAsText(f);inp.value='';
 });
 bd.appendChild(wpH('div',null,[wpH('button',{text:'Esporta tutte (GPX)',on:{click:trkDownloadAll}})].concat(natCanSave()?[wpH('button',{text:'Salva tutte sul telefono',style:'margin-left:6px',on:{click:trkSaveDevAll}})]:[]).concat([wpH('button',{text:'Importa GPX',style:'margin-left:6px',on:{click:function(){inp.click();}}})])));
 bd.appendChild(inp);
 bd.appendChild(wpH('small',{style:'display:block;margin:8px 0;color:#456',text:'Le tracce stanno nei dati del browser di questo telefono: se cancelli i dati del sito vanno perse. Esporta il GPX per averne una copia. '+(gpsNatPlug()?'La registrazione continua anche a schermo spento.':'Registra solo con l’app aperta e lo schermo acceso.')}));
 var visNote=wpH('small',{style:'display:block;margin:6px 0'});
 function visUpdate(warn){
  var n=trkVisCount();
  visNote.textContent=warn?'Massimo '+TRK_MAXVIS+' tracce visibili insieme: nascondine una per mostrarne un’altra.':'Tracce visibili: '+n+' di '+TRK_MAXVIS+' (massimo '+TRK_MAXVIS+' insieme).';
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
    wpH('button',{text:shown?'Nascondi':'Mostra',on:{click:function(){var i=trkShowIds.indexOf(t.id);if(i>=0)trkShowIds.splice(i,1);else{if(trkVisCount()>=TRK_MAXVIS){visUpdate(true);return;}trkShowIds.push(t.id);}trkSave();trkDraw(t);paint();}}}),
    wpH('button',{text:'Centra',on:{click:function(){if(trkShowIds.indexOf(t.id)<0){if(trkVisCount()>=TRK_MAXVIS){visUpdate(true);return;}trkShowIds.push(t.id);trkSave();trkDraw(t);}wpCloseP();map.fitBounds(trkLL(t),{padding:[40,40]});}}}),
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
  wpH('button',{text:'Salva',on:{click:function(){t.name=(nm.value||'').trim().slice(0,80)||t.name;trkSave();trkList();}}}),
  del,wpH('button',{text:'Annulla',style:'margin-left:6px;background:#6b7c85',on:{click:trkList}})
 ]));
}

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
 bd.appendChild(wpH('div',null,[clBtn('Salva',function(){var n=(f.input.value||'').trim().slice(0,CL_MAXN);if(n){c.name=n;clSave();}back();}),clBtn('Annulla',back,'',false,CL_GREY)]));
}
function clDuplicate(id){
 var i=CL.map(function(c){return c.id;}).indexOf(id),c=CL[i];if(!c)return;
 var cp={id:clId(),name:('Copia di '+c.name).slice(0,CL_MAXN),items:c.items.map(function(t){return {id:clId(),t:t.t,d:false};})};
 CL.splice(i+1,0,cp);clSave();clList(true);wpToast('Checklist duplicata (senza spunte).');
}
function clDelete(id){CL=CL.filter(function(c){return c.id!==id;});clSave();clList(true);}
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
   cb.addEventListener('change',function(){it.d=!!cb.checked;line.className='clr'+(it.d?' d':'');clSave();upd();});
   bd.appendChild(line);return;
  }
  if(it.id===editId){
   var f=clInput(it.t,CL_MAXT);
   bd.appendChild(wpH('div',{class:'wprow'},[f.input,f.cnt,wpH('div',{class:'bt'},[
    clBtn('Salva',function(){var t=(f.input.value||'').trim().slice(0,CL_MAXT);if(t){it.t=t;clSave();}clOpen(id,true);}),
    clBtn('Annulla',function(){clOpen(id,true);},'',false,CL_GREY)])]));
   return;
  }
  bd.appendChild(wpH('div',{class:'wprow'},[
   wpH('div',{class:'clt',text:it.t}),
   wpH('div',{class:'clb'},[
    clBtn('Modifica',function(){clOpen(id,true,it.id);}),
    clBtn('↑',function(){if(clMove(c.items,i,-1))clOpen(id,true);},'',i===0),
    clBtn('↓',function(){if(clMove(c.items,i,1))clOpen(id,true);},'',i===c.items.length-1),
    clArm('Elimina',function(){c.items.splice(i,1);clSave();clOpen(id,true);})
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

var MNU_SVG={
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
 band:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 8c3-3 6 3 9 0s6 3 9 0"/><path d="M3 13c3-3 6 3 9 0s6 3 9 0"/><path d="M3 18c3-3 6 3 9 0s6 3 9 0"/></svg>',
 tide:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c3-3 6 3 9 0s6 3 9 0"/><path d="M12 13V4M8.5 7.5L12 4l3.5 3.5"/></svg>',
 dev:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7L3 12L8 17M16 7L21 12L16 17M14 5L10 19"/></svg>',
 info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11V17"/><circle cx="12" cy="7.5" r="0.6" fill="currentColor"/></svg>'
};
function mnuClose(){menuOpen=false;if(mnuD)mnuD.style.display='none';if(mnuB)mnuB.className=trkCur?'rec':'';}
function mnuToggle(){
 if(menuOpen){mnuClose();return;}
 menuOpen=true;
 var mc=map.getContainer(),mh0=mc.clientHeight||map.getSize().y,mtop=0;
 try{mtop=mnuB.getBoundingClientRect().bottom-mc.getBoundingClientRect().top+6;}catch(e){}
 if(!(mtop>0))mtop=250;
 mnuD.style.maxHeight=Math.max(120,Math.round(mh0-mtop-Math.max(90,mh0*0.14)))+'px';mnuD.style.display='block';mnuB.className=(trkCur?'rec ':'')+'open';
}
var MenuCtl=L.Control.extend({options:{position:'topleft'},onAdd:function(){
 var w=L.DomUtil.create('div','mnuw');
 mnuB=wpH('a',{href:'#',id:'mnub',title:'Menu','aria-label':'Menu',role:'button'});
 mnuB.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7H20M4 12H20M4 17H20"/></svg>';
 mnuD=wpH('div',{id:'mnud'});
 function item(label,svg,fn){
  var a=wpH('a',{href:'#',class:'mnui',role:'button'}),lab=wpH('span',{text:label});
  a.innerHTML=svg;a.appendChild(lab);a._lab=lab;
  a.addEventListener('click',function(e){if(e&&e.preventDefault)e.preventDefault();mnuClose();fn();});
  mnuD.appendChild(a);return a;
 }
 item('Waypoint',MNU_SVG.list,wpList);
 trkBtn=item('Registra traccia',MNU_SVG.rec,function(){if(trkCur)trkStop();else trkStart();});
 item('Tracce',MNU_SVG.track,trkList);
 item('Itinerari',MNU_SVG.route,itList);
 item('Unità di misura',MNU_SVG.units,unitsPanel);
 item('Mappa',MNU_SVG.orient,mapPanel);
 item('Fascia personalizzata',MNU_SVG.band,bandPanel);
 item('Maree',MNU_SVG.tide,tidePanel);
 item('Stile della barca',MNU_SVG.boat,boatPanel);
 item('Linea di rotta',MNU_SVG.line,linePanel);
 item('Linea della prua',MNU_SVG.bow,bowPanel);
 item('Impostazioni',MNU_SVG.set,settingsPanel);
 item('Sviluppatore',MNU_SVG.dev,devPanel);
 item('Fonti',MNU_SVG.info,srcPanel);
 mnuB.addEventListener('click',function(e){if(e&&e.preventDefault)e.preventDefault();mnuToggle();});
 w.appendChild(mnuB);w.appendChild(mnuD);
 L.DomEvent.disableClickPropagation(w);return w;
}});
function mapBtn(id,title,svg,fn,ref){
 return L.Control.extend({options:{position:'topleft'},onAdd:function(){
  var d=L.DomUtil.create('div','leaflet-bar'),a=L.DomUtil.create('a','',d);
  a.href='#';a.id=id;a.title=title;a.setAttribute('role','button');a.setAttribute('aria-label',title);a.innerHTML=svg;
  L.DomEvent.disableClickPropagation(d);
  L.DomEvent.on(a,'click',function(e){L.DomEvent.preventDefault(e);fn();});
  if(ref)ref(a);return d;
 }});
}
var WpBtnCtl=mapBtn('wpnew','Nuovo waypoint','<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 22V3"/><path d="M5 4H16L13 8L16 12H5" fill="currentColor"/><path d="M17 17v6M14 20h6"/></svg>',wpHere);
var QuickCtl=mapBtn('qkb','Strumenti rapidi','<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"><path d="M13 2L4.5 13.5H11L10 22L19.5 10H13L13 2Z"/></svg>',quickPanel,function(a){qkBtn=a;quickMark();});
map.addControl(new WpBtnCtl());
map.addControl(new QuickCtl());
map.addControl(new MenuCtl());
map.on('click',mnuClose);
natReady(function(){
trkLoad();trks.forEach(trkDraw);
if(trkRecovered)wpToast('La registrazione in corso alla chiusura dell’app è stata fermata e salvata: la trovi nell’elenco tracce.');
});

if(navigator.geolocation)gpsStart();
if(lsGet('isobate_orient')==='course')setOrient('course',true);
if(gps.bowOn)bowStart();
if(lsGet('isobate_avviso')!=='1')avvShow();

// ricontrolla il satellite quando arrivano nuovi dati (ogni disegno) e a fine movimento
map.on('moveend zoomend',satSched);
var _renderSat=render;render=function(){var r=_renderSat.apply(this,arguments);satSched();return r;};

// Terra color sabbia: un disegno SOTTO le immagini (satellite/OSM), quindi si vede solo dove le immagini mancano (senza rete).
// Non cambia le funzioni di disegno: le avvolge e riusa le stesse righe di terra già calcolate per la maschera.
var TERRA='#948d7c',TERRA_Z=8,terraRec=null,cT=document.createElement('canvas');
cT.style.cssText='position:absolute;left:0;top:0;pointer-events:none';cT.className='leaflet-zoom-animated';
map.createPane('terra').style.zIndex=150;map.getPane('terra').appendChild(cT);
var _landTerra=landSpans;landSpans=function(ways,W,H,ox,oy,zp,st){
 var sp=_landTerra.apply(this,arguments);
 if(terraRec&&sp.length)terraRec.push({ways:ways,sp:sp,ox:ox,oy:oy,zp:zp,st:st||1});
 return sp;
};
function terraDraw(rec){
 var w=parseFloat(cB.style.width)||0,h=parseFloat(cB.style.height)||0,on=w>0&&h>0&&map.getZoom()>=TERRA_Z;
 cT.width=on?cB.width:0;cT.height=on?cB.height:0;cT.style.width=(on?w:0)+'px';cT.style.height=(on?h:0)+'px';
 if(!on)return;
 L.DomUtil.setPosition(cT,L.DomUtil.getPosition(cB));
 var x=cT.getContext('2d');x.setTransform(cB.width/w,0,0,cB.height/h,0,0);x.fillStyle=TERRA;
 rec.forEach(function(r){
  for(var k in coastTiles){
   var ct=coastTiles[k];if(ct.ways!==r.ways)continue;
   var x0=Math.floor(mercX(ct.w)*r.zp-r.ox),x1=Math.ceil(mercX(ct.w+1)*r.zp-r.ox),y0=Math.floor(mercY(ct.s+1)*r.zp-r.oy),y1=Math.ceil(mercY(ct.s)*r.zp-r.oy);
   x.beginPath();
   for(var i=0;i<r.sp.length;i+=3){
    var a=Math.max(0,x0,r.sp[i+1]),b=Math.min(w,x1,r.sp[i+2]),t=Math.max(y0,r.sp[i]*r.st),u=Math.min(y1,r.sp[i]*r.st+r.st);
    if(b>a&&u>t)x.rect(a,t,b-a,u-t);
   }
   x.fill();
  }
 });
}
var _renderTerra=render;render=function(){
 var rec=terraRec=[],r;
 try{r=_renderTerra.apply(this,arguments);}finally{terraRec=null;}
 if(!map._animatingZoom){try{terraDraw(rec);}catch(e){if(typeof console!=='undefined')console.warn('terra: '+e.message);}}
 return r;
};
var _xformTerra=xform;xform=function(pt,scale){_xformTerra(pt,scale);L.DomUtil.setTransform(cT,pt,scale);};

var idxBusy=false;
function loadIndex(){
 if(idxBusy)return;idxBusy=true;
 fetch('data/tiles.json',{cache:'no-cache'})
 .then(function(r){if(!r.ok)throw 0;return r.json();})
 .then(function(t){
  idxBusy=false;T=t;
  ['C','M','F'].forEach(function(L){avail[L]={};(t.levels[L]||[]).forEach(function(k){avail[L][k]=1;});});
  (t.coast||[]).forEach(function(k){coastAvail[k]=1;});
  update();
 })
 .catch(function(){idxBusy=false;say('Dati dei tasselli non ancora preparati. Avvia il procedimento con "Prepara tasselli" (vedi istruzioni).\nSe manca la rete, riprovo quando torna.');});
}
// Al ritorno della rete (o tornando nell'app) si riprova solo ciò che non era stato letto.
var satKo=false,osmKo=false;
sat.on('tileerror',function(){satKo=true;});
osm.on('tileerror',function(){osmKo=true;});
function retryNet(){
 if(navigator.onLine===false)return;
 if(satKo){satKo=false;if(map.hasLayer(sat))sat.redraw();}
 if(osmKo){osmKo=false;if(map.hasLayer(osm))osm.redraw();}
 if(!T){loadIndex();return;}
 var k,again=false;
 for(k in store)if(store[k].st===-1&&store[k].net){delete store[k];errN--;again=true;}
 for(k in coastLoaded)if(coastLoaded[k]===-1){delete coastLoaded[k];errN--;again=true;}
 if(again)update();
}
window.addEventListener('online',function(){setTimeout(retryNet,1000);});
document.addEventListener('visibilitychange',function(){if(!document.hidden)retryNet();});
loadIndex();
})();
// Se l'app passa in secondo piano o si chiude durante una registrazione, la traccia in corso viene salvata subito:
// alla riapertura risulta fermata e salvata (vedi trkLoad), con tutti i punti fino a quel momento.
function trkSafeSave(){try{if(trkCur&&trkCur.pts.length)trkSaveCur();}catch(e){}}
try{document.addEventListener('visibilitychange',function(){if(document.hidden)trkSafeSave();});window.addEventListener('pagehide',trkSafeSave);}catch(e){}
try{if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(function(){});}catch(e){}
