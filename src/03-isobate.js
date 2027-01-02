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
   L.polyline(line,{renderer:lineR,color:(typeof notteP!=='undefined'&&notteP)?notteP.maj:'#fff',weight:2,interactive:false}).addTo(osmG);
   ct.ways.push({ll:ll,m:m});
  });
  render();if(typeof segTerra==='function')segTerra();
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
 g.strokeStyle=(typeof notteP!=='undefined'&&notteP)?notteP.min:'rgba(255,255,255,0.9)';g.lineWidth=1.6;g.beginPath();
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
  var c;
  if(ln.x){if(!quickTools.pesca)return;c=pescaLabel(ln,z);}else c=lblClass(ln.lv);
  if(!c||z<LABEL_Z[c])return;
  ln.runs.forEach(function(g){
   if(out(g.b))return;var p=g.p,n=p.length/2;if(n<2)return;
   var xs=new Float32Array(n),ys=new Float32Array(n),cu=new Float32Array(n),i;
   for(i=0;i<n;i++){xs[i]=p[2*i]*zp-ox;ys[i]=p[2*i+1]*zp-oy;if(i)cu[i]=cu[i-1]+Math.hypot(xs[i]-xs[i-1],ys[i]-ys[i-1]);}
   var len=cu[n-1];if(len<LABEL_MIN)return;
   function pt(d){var lo=0,hi=n-1;while(hi-lo>1){var m=(lo+hi)>>1;if(cu[m]<=d)lo=m;else hi=m;}var sl=cu[hi]-cu[lo],t=sl>0?(d-cu[lo])/sl:0;return [xs[lo]+(xs[hi]-xs[lo])*t,ys[lo]+(ys[hi]-ys[lo])*t];}
   // Posizioni ancorate alla linea e non ai pixel: i punti utili sono a multipli di 30 px «di riferimento» dall'inizio della linea (u), con u→pixel = u*fz,
   // fz = 2^(zoom−intero): durante lo zoom le scritte restano sullo stesso punto della linea; a ogni zoom intero se ne aggiungono altre in mezzo, senza spostare quelle già presenti.
   // Una scritta per «fetta» di 240 u (distanza sullo schermo da 240 a 480 px, come prima circa 300).
   var fz=Math.pow(2,z-Math.floor(z)),slot=-1;
   for(var u=0;u*fz<=len-LABEL_MIN/2;u+=30){var D=u*fz;
    if(D<LABEL_MIN/2||Math.floor(u/240)===slot)continue;
    var a=pt(D-22),m=pt(D),b=pt(D+22),a1=Math.atan2(m[1]-a[1],m[0]-a[0]),a2=Math.atan2(b[1]-m[1],b[0]-m[0]),df=Math.abs(a1-a2);
    if(df>Math.PI)df=2*Math.PI-df;
    if(df>0.35)continue;
    slot=Math.floor(u/240);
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
  y.fillStyle=(typeof notteP!=='undefined'&&notteP)?notteP.testo:(c.lv%50===0)?'#ffe08a':'#fffbe6';y.fillText(c.t,0,0);y.restore();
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
 // Colori del fondale e fascia personalizzata (riempimenti, senza dettagli fini): disegnati a densità ridotta (al massimo 1,5; 1 mentre si trascina) e con meno punti (soglia 1 px; 2 px in trascinamento). Linee e scritte restano a piena risoluzione. Se i colori sembrano sgranati: alzare 1.5 e 1.
 var dprF=Math.min(dpr,lowRes?1:1.5),mF=lowRes?4:1;
 var pb=map.getPixelBounds(),ox=Math.round(pb.min.x)-px,oy=Math.round(pb.min.y)-py,zp=256*Math.pow(2,map.getZoom());
 var pos=L.point(ox,oy).subtract(map.getPixelOrigin());
 curZ=map.getZoom();curLL=map.unproject(L.point(ox,oy),curZ);
 var showZ=!!quickTools.depthBand;
 var cx=[cB,cL,cZ].map(function(c,i){var on=i<2||showZ,w=on?W:0,h=on?H:0,dd=i===1?dpr:dprF;c.width=w*dd;c.height=h*dd;c.style.width=w+'px';c.style.height=h+'px';L.DomUtil.setPosition(c,pos);var x=c.getContext('2d');x.setTransform(dd,0,0,dd,0,0);return x;});
 var showB=document.getElementById('bands').checked,showL=document.getElementById('lines').checked;
 var tiles=[],pescaOn=!!quickTools.pesca;
 for(var k in store){
  var r=store[k];if(r.st!==1)continue;
  if(!r.geom||(pescaOn&&(pescaMask(r,curZ)&~r.geom.pesca))){try{buildGeom(r);}catch(e){r.st=-1;errN++;errLast=r.L+' '+r.ti+'_'+r.tj+': disegno non riuscito ('+(e&&e.message?e.message:e)+')';report();continue;}}
  r.px=[mercX(r.g.lon0)*zp-ox,mercY(r.g.lat0)*zp-oy,mercX(r.g.lon0+240*r.g.d)*zp-ox,mercY(r.g.lat0-240*r.g.d)*zp-oy].map(function(v){return Math.round(v*dprF)/dprF;}); // bordi su pixel interi: a metà pixel, tra due tasselli restava un filo chiaro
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
 function fillRings(x,rings){x.beginPath();rings.forEach(function(g){if(out(g.b))return;trace(x,g.p,zp,ox,oy,mF);x.closePath();});x.fill('evenodd');}
 tiles.forEach(function(r){
  if(showB){
   var x=cx[0];clip(x,r);
   r.geom.bands.forEach(function(bd){x.fillStyle=bd.lv===undefined?bd.color:bandColor(bd.lv);x.beginPath();bd.rings.forEach(function(g){if(out(g.b))return;trace(x,g.p,zp,ox,oy,mF);x.closePath();});x.fill('evenodd');});
   if(r.geom.gaps.length){x.fillStyle=hatch(x);x.beginPath();r.geom.gaps.forEach(function(g){if(out(g.b))return;trace(x,g.p,zp,ox,oy,mF);x.closePath();});x.fill('evenodd');}
   x.restore();
  }
  if(showL){
   var y=cx[1];clip(y,r);y.lineJoin='round';
   r.geom.lines.forEach(function(ln){var ps=pescaStyle(ln,pescaOn,curZ);if(!ps)return;y.strokeStyle=ps.color;y.lineWidth=ps.w;y.beginPath();ln.runs.forEach(function(g){if(out(g.b))return;trace(y,g.p,zp,ox,oy,m2);});y.stroke();});
   if(r.geom.gaps.length){y.globalCompositeOperation='destination-out';y.fillStyle='#000';y.beginPath();r.geom.gaps.forEach(function(g){if(out(g.b))return;trace(y,g.p,zp,ox,oy,m2);y.closePath();});y.fill('evenodd');y.globalCompositeOperation='source-over';}
   y.restore();
  }
  if(showZ){
   var z=cx[2];clip(z,r);z.fillStyle=ZONE_FILL;fillRings(z,zoneOf(r));
   if(r.geom.gaps.length){z.globalCompositeOperation='destination-out';z.fillStyle='#000';fillRings(z,r.geom.gaps);z.globalCompositeOperation='source-over';}
   z.restore();
  }
 });
 if(document.getElementById('lbl').checked&&showL){ // le scritte restano anche mentre si trascina la mappa (a metà risoluzione): servono come riferimento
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
// Il ridisegno del gesto è sincrono: se dura troppo il dito «va a scatti». L'intervallo si adatta al telefono: almeno 120 ms e almeno 4 volte la durata dell'ultimo ridisegno (al massimo 1 s: valori standard, regolabili),
// così il disegno occupa al più un quarto del tempo e il resto resta alla gestione dei tocchi. Tra un ridisegno e l'altro i disegni seguono il gesto con la trasformazione (scala), come prima.
var zq=0,zLast=0,ZG=120,zCost=0,TMAX=1000,TMUL=4,SPLASH_MS=5000; // TMAX e TMUL: tetto e moltiplicatore dell'intervallo adattivo (regolabili da Sviluppatore → Tempi di ridisegno)
function zFrame(){zq=0;if(!gesture)return;var n=Date.now();if(n-zLast<Math.max(ZG,Math.min(TMAX,zCost*TMUL))){zq=requestAnimationFrame(zFrame);return;}zLast=n;lowRes=true;update(true);var c=Date.now()-n;zCost=Math.max(c,(zCost+c)/2);}
map.on('zoom',function(){if(!curLL||map._animatingZoom)return;xform(map.latLngToLayerPoint(curLL),map.getZoomScale(map.getZoom(),curZ));if(!zq)zq=requestAnimationFrame(zFrame);});
// Trascinamento lungo: i disegni coprono lo schermo più un margine. Quando il margine sta per finire si ridisegna
// (a mezza risoluzione, come nello zoom) senza aspettare la fine del gesto; alla fine del movimento resta il disegno completo.
var mq=0,mLast=0,MG_MIN=0.5,DG=60,mCost=0; // mCost: durata dell'ultimo ridisegno del trascinamento (intervallo adattivo come per lo zoom)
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
 var n=Date.now();if(n-mLast<Math.max(DG,Math.min(TMAX,mCost*TMUL))){mq=requestAnimationFrame(mFrame);return;}
 mLast=n;lowRes=true;update(true);var c=Date.now()-n;mCost=Math.max(c,(mCost+c)/2);
}
map.on('move',function(){if(!mq)mq=requestAnimationFrame(mFrame);});
// Tempi regolabili da Sviluppatore → «Tempi di ridisegno» (id, nome, standard, minimo, massimo, lettura, scrittura, unità). Salvati in 'isobate_tempi' solo se diversi dallo standard.
var TEMPI=[
 ['zg','Zoom a dita: intervallo minimo tra due ridisegni',120,0,2000,function(){return ZG;},function(v){ZG=v;},'ms'],
 ['dg','Trascinamento: intervallo minimo tra due ridisegni',60,0,2000,function(){return DG;},function(v){DG=v;},'ms'],
 ['tmax','Tetto massimo dell’intervallo (zoom e trascinamento)',1000,100,5000,function(){return TMAX;},function(v){TMAX=v;},'ms'],
 ['tmul','Moltiplicatore: intervallo = durata dell’ultimo ridisegno × questo numero (0 = fisso)',4,0,10,function(){return TMUL;},function(v){TMUL=v;},'×'],
 ['band','Attesa prima di ridisegnare i colori (cambio tavolozza o posizione)',80,0,1000,function(){return BAND_MS;},function(v){BAND_MS=v;},'ms'],
 ['splash','Schermata iniziale (logo e avviso di sicurezza): durata (vale dal prossimo avvio; 0 = nessuna schermata)',5000,0,15000,function(){return SPLASH_MS;},function(v){SPLASH_MS=v;},'ms'],
 ['pzp','Isobate pesca: zoom da cui si preparano le linee in più (8 = appena arrivano i tasselli; 12 = solo quando servono; vale per i tasselli nuovi)',8,6,14,function(){return PESCA_ZP;},function(v){PESCA_ZP=v;},'zoom']
];
function tempiSave(){var o={};TEMPI.forEach(function(t){if(t[5]()!==t[2])o[t[0]]=t[5]();});if(Object.keys(o).length)lsSet('isobate_tempi',JSON.stringify(o));else lsDel('isobate_tempi');}
try{var tpj=JSON.parse(lsGet('isobate_tempi')||'null');if(tpj&&typeof tpj==='object')TEMPI.forEach(function(t){var v=tpj[t[0]];if(typeof v==='number'&&isFinite(v)&&v>=t[3]&&v<=t[4])t[6](v);});}catch(e){}

function probe(la,lo){
 if(!T)return null;
 var land=isLandAt(la,lo),res=null;
 ['F','M','C'].some(function(L){
  var s=LV[L].s,st=240*s/960,ti=Math.floor((la-T.lat0)/st),tj=Math.floor((lo-T.lon0)/st),r=store[L+ti+'_'+tj];
  if(!r||r.st!==1)return false;var g=r.g,i=Math.round((lo-g.lon0)/g.d),j=Math.round((g.lat0-la)/g.d);
  if(i<0||j<0||i>=N||j>=N)return false;res={land:land,d:r.depth[j*N+i],f:r.fill?r.fill[j*N+i]:0,s:s};
  // profondità interpolata tra le 4 celle intorno al punto (come le isobate, che sono disegnate interpolando): il valore della sola cella più vicina può distare fino a mezza cella. Se una delle 4 celle non ha dato misurato, resta il valore della cella più vicina.
  var fi=(lo-g.lon0)/g.d,fj=(g.lat0-la)/g.d,i0=Math.floor(fi),j0=Math.floor(fj),dp=r.depth;
  if(i0>=0&&j0>=0&&i0+1<N&&j0+1<N){var qa=dp[j0*N+i0],qb=dp[j0*N+i0+1],qc=dp[(j0+1)*N+i0],qd=dp[(j0+1)*N+i0+1];
   if(qa>0&&qb>0&&qc>0&&qd>0){var tx=fi-i0,ty=fj-j0;res.d=(qa*(1-tx)+qb*tx)*(1-ty)+(qc*(1-tx)+qd*tx)*ty;}}
  return true;
 });
 return res||{none:true,land:land};
}
// se sono aperti il menu o un fumetto, il primo tocco sulla mappa li chiude soltanto. «preclick» arriva prima che il fumetto si chiuda.
var popOn=false,soloChiudi=false;
map.on('popupopen',function(){popOn=true;});
map.on('popupclose',function(){popOn=false;});
map.on('preclick',function(){soloChiudi=menuOpen||popOn;});
map.on('click',function(e){
 if(soloChiudi){soloChiudi=false;return;}
 if(typeof itPicking!=='undefined'&&itPicking)return; // scelta di un punto dell’itinerario: il tocco non apre nulla
 if(!T||gps.cu)return;var p=probe(e.latlng.lat,e.latlng.lng),txt='Nessun dato qui';
 if(p&&!p.none)txt=p.land===true?'Terraferma':(p.d>0?'Profondità stimata: <b>'+depthFmt(p.d)+'</b>':(p.f>0?'Nessun dato EMODnet qui.<br>Profondità <b>ipotizzata</b> dai punti vicini: circa '+depthFmt(p.f)+' (poco affidabile, zona tratteggiata)':'Terraferma o dato assente'));
 var box=document.createElement('div');box.innerHTML=txt;
 var bt=document.createElement('button');bt.textContent='📍 Nuovo waypoint qui';bt.style.cssText='display:block;margin-top:8px;padding:6px 12px;font-size:calc(13px*var(--fs))';
 bt.addEventListener('click',function(){map.closePopup();vibra('corta');wpAdd(e.latlng.lat,e.latlng.lng,'map');});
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
['bands','lines','lbl'].forEach(function(id){var e=document.getElementById(id);if(e)e.addEventListener('change',function(){vibra('media');});});
document.getElementById('redraw').onclick=function(){for(var k in store)store[k].geom=null;render();};
document.getElementById('bands').onchange=document.getElementById('lines').onchange=document.getElementById('dbg').onchange=render;

var gpsR=L.svg({pane:(function(){var p=map.createPane('gps');p.style.zIndex=660;return 'gps';})()}).addTo(map);
var gps={watch:null,follow:false,first:true,dot:null,acc:null,last:null,lock:null,rbtn:null,h:null,shaftH:null,c:null,arrow:null,shaft:null,goto:null,gline:null,arrived:false,t:null,lockPend:false};
map.createPane('gpsm').style.zIndex=670;
var gpsInfo=document.createElement('div');gpsInfo.id='gpsi';map.getContainer().appendChild(gpsInfo);
L.DomEvent.disableClickPropagation(gpsInfo);
var gpsXClick=function(ev){
 if(ev&&ev.stopPropagation)ev.stopPropagation(); // ogni tocco sul riquadro si ferma qui: il riquadro si ridisegna e la mappa non lo riconoscerebbe più
 var t=ev&&ev.target;if(t&&t.getAttribute&&t.getAttribute('data-x')){
  if(typeof itRun!=='undefined'&&itRun){askConfirm('Annullare l’itinerario?','Il percorso in corso e i punti temporanei andranno persi. Gli itinerari già salvati restano in Itinerari.','Sì, annulla',itCancel);return;}
  gps.goto=null;gps.arrived=false;wpGoUpdate();if(gps.c)gpsRender();return;}

};
L.DomEvent.on(gpsInfo,'click',gpsXClick);
var gpsNav=document.createElement('div');gpsNav.id='gpsn';map.getContainer().appendChild(gpsNav);
L.DomEvent.disableClickPropagation(gpsNav);
L.DomEvent.on(gpsNav,'click',gpsXClick);
(function(){
 var r=document.createElement('a');
 r.tabIndex=0;r.id='gpsrc';r.title='Riposiziona sul cursore';r.setAttribute('role','button');r.setAttribute('aria-label','Riposiziona la mappa sul cursore');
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
 var hd=hh===null?'—°':hn+'°<i> '+GPS_DIR[Math.round(hn/45)%8]+'</i>';
 gpsMsg('<div id="gpsv">'+vs+' <small>'+u+'</small></div><div id="gpsc">'+coordFmt(c.latitude,c.longitude)+'</div><div id="gpsh"'+(vh.h===null?' class="old"':'')+'>'+hd+'</div>');
}
function gpsLayers(){
 var c=gps.c,ll=gps.last,ac=c.accuracy||0;
 if(!gps.dot){
  gps.acc=L.circle(ll,{radius:ac,renderer:gpsR,interactive:false,color:'#1a73e8',weight:1,fillColor:'#1a73e8',fillOpacity:.12}).addTo(map);
  gps.dot=L.circleMarker(ll,{radius:8,renderer:gpsR,interactive:false,color:'#fff',weight:3,fillColor:'#1a73e8',fillOpacity:1}).addTo(map);
 }else{gps.dot.setLatLng(ll);gps.acc.setLatLng(ll);gps.acc.setRadius(ac);}
 gpsMove(ll,gpsVec(c).v,gpsF.h);wpGoUpdate();bowDraw();cuApply();trkTail();
}
function gpsAfterZoom(){gps.zooming=false;gps.pend=false;if(gps.last&&gps.c)gpsLayers();}
function gpsOk(p){
 var c=p.coords,ll=L.latLng(c.latitude,c.longitude);gps.last=ll;gps.c=c;gps.t=p.timestamp;gpsFeed(c);
 if(gps.zooming)gps.pend=true;else gpsLayers();
 trkPoint(c,p.timestamp);trkTick();
 if(gps.first){gps.first=false;if(covB&&!covB.contains(ll))wpToast('Sei fuori dall’area coperta dai dati: la mappa mostra solo la zona preparata.',null,9000);map.setView(ll,Math.max(map.getZoom(),14));}
 else if(gps.follow&&!gps.zooming&&!(map.dragging&&map.dragging.moving&&map.dragging.moving()))map.panTo(ll);
 gpsRender();
 if(typeof gpsAvvisoApx==='function')gpsAvvisoApx(c);
 if(typeof segAllerta==='function')segAllerta(c);
}
function gpsErr(e){
 if(e&&e.code===1){gpsStop();gpsMsg('Permesso di posizione negato.<small>Attivalo nelle impostazioni del sito in Chrome, poi tocca la freccia per riprovare.</small>');setTimeout(function(){if(gps.watch===null)gpsMsg('');},10000);return;}
 gpsMsg(e&&e.code===3?'Nessun segnale GPS per ora, riprovo…':'Posizione non disponibile (segnale GPS debole?)');
}
