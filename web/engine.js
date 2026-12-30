/* Routing-Kern. Läuft im Web Worker (Browser) und in Node (Tests).
   Zeiten: Sekunden seit Mitternacht des Abfragetags. */
'use strict';
const INF = 1e9, KIND = ['R','S','U','T','B','F'];
const TY = {uint8:Uint8Array,uint16:Uint16Array,uint32:Uint32Array};
let N, G, AD, PO;                       // Netz, Graph, Adressen, Orte

function unpack(buf){
  const n = new DataView(buf).getUint32(0,true), o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)));
  for (const [k,[t,off,len]] of Object.entries(o.arrays)) o[k] = new TY[t](buf, 4+n+off, len);
  delete o.arrays; return o;
}
const prefix = a => { const p = new Uint32Array(a.length+1); for (let i=0;i<a.length;i++) p[i+1]=p[i]+a[i]; return p; };

function load(net, graph, addr){
  N = unpack(net); G = unpack(graph); AD = unpack(addr);
  N.S = N.sx.length; N.to_ = N.to; N.to = prefix(N.tn); N.lo = prefix(N.ln); N.po = prefix(N.pn); N.co = prefix(N.pc);
  N.tb0 = N.tb.slice();
  // Profile: Offsets je Muster ausrollen
  N.pfo = new Uint32Array(N.pn.length+1); for (let i=0;i<N.pn.length;i++) N.pfo[i+1] = N.pfo[i]+N.pp[i]*N.pn[i]*2;
  // Graph als CSR
  const m = G.el.length, n = G.n, a = new Uint32Array(m), b = new Uint32Array(m), deg = new Uint32Array(n+1);
  let c = 0; for (let i=0;i<m;i++){ c+=G.ea[i]; a[i]=c; b[i]=c+G.eb[i]; deg[a[i]+1]++; deg[b[i]+1]++; }
  for (let i=0;i<n;i++) deg[i+1]+=deg[i];
  const pos = deg.slice(), to = new Uint32Array(2*m), ed = new Uint32Array(2*m);
  for (let i=0;i<m;i++){ to[pos[a[i]]]=b[i]; ed[pos[a[i]]++]=i; to[pos[b[i]]]=a[i]; ed[pos[b[i]]++]=i; }
  Object.assign(G,{a,b,off:deg,to,ed});
  // Rasterindex für "nächster Knoten"
  const cell = 512; G.cells = new Map();
  for (let i=0;i<n;i++){ if (deg[i]===deg[i+1]) continue; const k=(G.nx[i]/cell|0)*1000+(G.ny[i]/cell|0); let l=G.cells.get(k); if(!l) G.cells.set(k,l=[]); l.push(i); }
  AD.o = prefix(AD.cnt); buildSearch();
  return {from:N.from,to:N.to_,expired:N.expired,built:N.built,areas:N.areas.filter(x=>x[1]).map(x=>x[0]).sort((x,y)=>x.localeCompare(y,'de'))};
}
const [BX0,BY0,BX1,BY1] = [13.05,52.33,13.80,52.69], KX=(BX1-BX0)*67950/65535, KY=(BY1-BY0)*111250/65535;
const qx = lon => (lon-BX0)/(BX1-BX0)*65535, qy = lat => (lat-BY0)/(BY1-BY0)*65535;
const lon = x => BX0+x/65535*(BX1-BX0), lat = y => BY0+y/65535*(BY1-BY0);
const dist = (x1,y1,x2,y2) => Math.hypot((x1-x2)*KX,(y1-y2)*KY);

function nearestNode(x,y){
  let best=-1,bd=INF; const cx=x/512|0, cy=y/512|0;
  for (let r=0;r<12;r++){
    for (let i=-r;i<=r;i++) for (let j=-r;j<=r;j++){ if (Math.max(Math.abs(i),Math.abs(j))!==r) continue;
      for (const k of G.cells.get((cx+i)*1000+cy+j)||[]){ if (G.ec[G.ed[G.off[k]]]===6) continue; const d=dist(x,y,G.nx[k],G.ny[k]); if (d<bd){bd=d;best=k;} } }
    if (best>=0 && bd < r*340) break;
  }
  return best;
}
function nearestStop(x,y){ let b=0,bd=INF; for (let i=0;i<N.S;i++){ const d=dist(x,y,N.sx[i],N.sy[i]); if(d<bd){bd=d;b=i;} } return b; }

/* ---------- Dijkstra auf dem Straßennetz ---------- */
//                Treppe Fußweg Weg  Service Neben Haupt Autobahn   (m/s; 0 = gesperrt)
const SPEED = { walk:    [.85, 1.35, 1.35, 1.35, 1.35, 1.35, 0],
                scooter: [.4,  2.6,  4.0,  3.8,  4.7,  5.0,  0],
                bike:    [.4,  2.8,  4.4,  3.9,  4.9,  5.2,  0],
                moped:   [0,   1.2,  1.3,  3.0,  5.8,  8.0,  0],
                car:     [0,   1.2,  1.2,  2.8,  5.4,  7.6, 16] };
const speedOf = m => SPEED[m==='share'||m==='own' ? 'bike' : m];
class Heap { constructor(){this.k=[];this.v=[];}
  push(k,v){ const K=this.k,V=this.v; let i=K.length; K.push(k);V.push(v); while(i){const p=(i-1)>>1; if(K[p]<=k)break; K[i]=K[p];V[i]=V[p];i=p;} K[i]=k;V[i]=v; }
  pop(){ const K=this.k,V=this.v,v=V[0]; this.top=K[0]; const k=K.pop(),w=V.pop(),n=K.length; if(n){let i=0;for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&K[c+1]<K[c])c++;if(K[c]>=k)break;K[i]=K[c];V[i]=V[c];i=c;}K[i]=k;V[i]=w;} return v; } }
/* seeds: [[node, t0]…]; max: Fahrzeit ab Start; liefert Zeit und Vorgänger je Knoten */
function dijkstra(seeds, mode, scale, max, bound=INF){
  const sp=speedOf(mode).map(v=>v?1/(v*scale):0), t=new Float32Array(G.n).fill(INF), p=new Int32Array(G.n).fill(-1), src=seeds.length>1?new Float32Array(G.n):null, h=new Heap();
  for (const [n,s] of seeds) if (s<t[n]) { t[n]=s; if(src)src[n]=s; h.push(s,n); }
  const base = seeds.length===1?seeds[0][1]:0;
  while (h.k.length){
    const u=h.pop(), d=h.top; if (d>t[u]+.01) continue; if (d>bound) break; if (d-(src?src[u]:base)>max) continue;
    for (let i=G.off[u];i<G.off[u+1];i++){ const e=G.ed[i], s=sp[G.ec[e]]; if(!s) continue; const v=G.to[i], x=d+G.el[e]*s; if (x<t[v]-.01){ t[v]=x;p[v]=u; if(src)src[v]=src[u]; h.push(x,v); } }
  }
  return {t,p};
}
function tracePath(p,node){ // Knoten → Startpunkt
  const pts=[]; let m=0, u=node;
  for (;;){ pts.push(G.nx[u],G.ny[u]); const v=p[u]; if (v<0) break; for (let i=G.off[u];i<G.off[u+1];i++) if (G.to[i]===v){ m+=G.el[G.ed[i]]; break; } u=v; }
  return {pts,m,end:u};
}
const OVER = { // Sekunden: Fahrzeug finden/freischalten, abstellen
  scooter:[120,40], share:[120,50], own:[50,70], moped:[240,75], car:[300,240] };
const cache = new Map();
/* ---------- Geschäftsgebiete je Anbieter ----------
   ZN.z: Anbieter-ID → Zonen, höchste zuerst; Punktstatus 0 außerhalb, 1 abstellen erlaubt, 2 nur an Parkstation, 3 kleines Parkverbot */
const ZN={v:0,z:new Map()}, MASK=new Map();
function polyline(s,prec){ const o=[],f=10**prec; let i=0,la=0,lo=0; while(i<s.length){ for (let q=0;q<2;q++){ let b,sh=1,v=0; do{ b=s.charCodeAt(i++)-63; v+=(b&31)*sh; sh*=32; }while(b>=32); const d=v%2?-(v+1)/2:v/2; q?lo+=d:la+=d; } o.push(qx(lo/f),qy(la/f)); } return o; }
const inRing=(R,x,y)=>{ let c=false; for (let i=0,j=R.length-2;i<R.length;j=i,i+=2) if ((R[i+1]>y)!==(R[j+1]>y)&&x<(R[j]-R[i])*(y-R[i+1])/(R[j+1]-R[i+1])+R[i]) c=!c; return c; };
function setZones(list){ // Zonen aus der Transitous-Antwort
  ZN.z=new Map(); for (const z of list){ const r=(z.rules||[])[0]; if (!r) continue; const e={z:z.z,b:[qx(z.bbox[0]),qy(z.bbox[1]),qx(z.bbox[2]),qy(z.bbox[3])],s:r.rideEndAllowed?1:r.stationParking?2:3,a:z.area.map(p=>p.map(g=>polyline(g.points,g.precision)))}; if(!ZN.z.has(z.providerId)) ZN.z.set(z.providerId,[]); ZN.z.get(z.providerId).push(e); }
  for (const l of ZN.z.values()) l.sort((a,b)=>b.z-a.z); ZN.v++; MASK.clear(); return [...ZN.z].map(([k,v])=>[k,v.length]); }
function zoneAt(id,x,y){ for (const z of ZN.z.get(id)) if (x>=z.b[0]&&x<=z.b[2]&&y>=z.b[1]&&y<=z.b[3]&&z.a.some(p=>inRing(p[0],x,y)&&!p.slice(1).some(h=>inRing(h,x,y)))) return z.s; return 0; }
const areaOf=q=>q.area||(q.area=N.areas[N.sar[nearestStop(q.x,q.y)]][0]);
const zoneOf=(p,q)=>p.feed&&ZN.z.has(p.feed)?zoneAt(p.feed,q.x,q.y):p.area&&!p.area.includes(areaOf(q))?0:1;
function stopMask(p){ // Halte im Gebiet
  const k=[p.name,p.feed||'',p.area?p.area.join():'*',ZN.v].join('|'); let m=MASK.get(k); if (!m){ m=new Uint8Array(N.S); const feed=p.feed&&ZN.z.has(p.feed), A=p.area&&!feed?new Set(p.area):null; for (let s=0;s<N.S;s++) m[s]=feed?zoneAt(p.feed,N.sx[s],N.sy[s])?1:0:!A||A.has(N.areas[N.sar[s]][0])?1:0; if (MASK.size>30) MASK.clear(); MASK.set(k,m); }
  return m; }
/* Zeit von/zu jedem Halt für einen Endpunkt und ein Verkehrsmittel */
/* Halte, an denen man schon steht: pt.dh = genau dieser Bahnsteig, sonst alle Halte der gewählten Haltestelle */
function halte(pt){ if (pt.type!=='stop') return []; const L=[]; for (let s=0;s<N.S;s++) if (N.stations[N.sst[s]]===pt.name&&dist(pt.x,pt.y,N.sx[s],N.sy[s])<700) L.push(s);
  if (pt.dh){ const G=L.filter(s=>N.dhid[s]===pt.dh).sort((a,b)=>dist(pt.x,pt.y,N.sx[a],N.sy[a])-dist(pt.x,pt.y,N.sx[b],N.sy[b])); if (G.length) return G.slice(0,1); } return L; }
/* Wer am Halt startet, braucht nur für andere Halte Fußweg und eine Minute Reserve */
const vonHalt=(o,F)=>{ if (halte(F).length){ o.need.normal.first=o.need.sprint.first=0; o.pad=o.goal==='asap'?1:60; } return o; };
function reach(pt, mode, o, back){ // back: Weg endet am Punkt (Halt → Ziel)
  const pad=!back&&o.pad||0; if (back&&pt.dh) pt={...pt,dh:undefined};
  const key=[pt.node,mode,OVER[mode],o.walkScale,o.max[mode],o.zoneKey,pad===1?o.run:0,back?1:0,pt.x,pt.y,pt.type==='stop'?pt.name:'',pt.dh||'',pad].join('|'); let r=cache.get(key); if (r) return r;
  const walk=mode==='walk', d=dijkstra([[pt.node,0]],mode,walk?o.walkScale:1,o.max[mode]), sec=new Float32Array(N.S).fill(INF), via=new Int32Array(N.S).fill(-1);
  const [a,b]=walk?[0,0]:OVER[mode], ps=walk||mode==='own'?null:o.providers.filter(p=>p.on&&p.mode===mode&&zoneOf(p,pt)).map(p=>stopMask(p));
  if (!ps || ps.length) for (let s=0;s<N.S;s++){
    if (ps && !ps.some(m=>m[s])) continue;
    for (let i=N.lo[s];i<N.lo[s+1];i++){ const x=d.t[N.lk[i]]; if (x>o.max[mode]) continue; const y=x+N.la[i]/o.walkScale+a+b+pad; if (y<sec[s]){sec[s]=y;via[s]=N.lk[i];} }
  }
  if (walk){ const H=halte(pt), ich=new Set(H); if (pt.dh&&H.length) for (let s=0;s<N.S;s++) if (N.sst[s]===N.sst[H[0]]) sec[s]=INF; // vom Bahnsteig aus gelten die echten Umsteigewege
    for (const q of H) for (let i=N.to[q];i<N.to[q+1];i++){ const s=N.tt[i], y=(pt.dh&&pad===1?Math.min(N.tb[i]*o.run,N.ta[i]/o.walkScale):N.ta[i]/o.walkScale)+pad; if (y<sec[s]&&N.ta[i]<=o.max.walk){ sec[s]=y; if (via[s]<0) via[s]=-2; } }
    for (const q of ich){ sec[q]=0; via[q]=-2; } }
  r={sec,via,p:d.p,t:d.t,mode,pad}; if (cache.size>40) cache.delete(cache.keys().next().value); cache.set(key,r); return r;
}

/* ---------- Tagesfahrplan inkl. Echtzeit ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addDay = (s,n) => { const d=new Date(s+'T12:00'); d.setDate(d.getDate()+n); return iso(d); };
function easter(y){ const a=y%19,b=y/100|0,c=y%100,d=(19*a+b-(b/4|0)-((b-((b+8)/25|0)+1)/3|0)+15)%30,e=(32+2*(b%4)+2*(c/4|0)-d-c%4)%7,f=d+e-7*((a+11*d+22*e)/451|0)+114; return `${y}-${String(f/31|0).padStart(2,'0')}-${String(f%31+1).padStart(2,'0')}`; }
function dayType(s){ // 0 = Sonn-/Feiertag, 1–5 werktags, 6 = Samstag
  const md=s.slice(5), E=easter(+s.slice(0,4));
  if (['01-01','03-08','05-01','10-03','12-25','12-26'].includes(md) || [-2,1,39,50].some(n=>addDay(E,n)===s)) return 0;
  const w=new Date(s+'T12:00').getDay(); return w && (md==='12-24'||md==='12-31') ? 6 : w;
}
function serviceDay(s){ // Index im Fahrplanfenster; außerhalb: letzter Tag gleichen Typs
  const i=Math.round((new Date(s+'T12:00')-new Date(N.from+'T12:00'))/864e5), n=Math.round((new Date(N.to_+'T12:00')-new Date(N.from+'T12:00'))/864e5);
  if (i>=0&&i<=n) return {i,approx:false};
  const t=dayType(s); for (let k=n;k>=0;k--) if (new Date(addDay(N.from,k)+'T12:00').getDay()===t) return {i:k,approx:true};
  return {i:n,approx:true};
}
let TT=null;
function timetable(date, live){
  const key=date+'|'+(live?live.v:0); if (TT&&TT.key===key) return TT;
  if (!N.act) N.act=new Map();
  const days=[[-1],[0],[1]].map(([o])=>{ const d=serviceDay(addDay(date,o)); let a=N.act.get(d.i); if(!a){a=new Uint8Array(N.services.length);N.services.forEach((m,i)=>{if(m.includes(d.i))a[i]=1;});N.act.set(d.i,a);} return {o:o*86400,a,approx:d.approx}; });
  const lanes=[], at=Array.from({length:N.S},()=>[]), LV=live&&live.trips;
  for (let p=0;p<N.pl.length;p++){
    const n=N.pn[p], c0=N.co[p], pf=N.pfo[p], list=[]; let t0=0; const st=new Uint32Array(N.pc[p]);
    for (let i=0;i<N.pc[p];i++){ if(i===0)t0=N.ts[c0]; else t0=(t0+N.ts[c0+i])&65535; st[i]=t0; }
    for (const D of days) for (let i=0;i<st.length;i++){
      if (!D.a[N.tv[c0+i]]) continue; const s=st[i]*6+D.o; if (s>86400+6*3600||s<-6*3600) continue;
      list.push([s,c0+i,D.o]);
    }
    if (!list.length) continue; list.sort((a,b)=>a[0]-b[0]);
    const mine=[];
    for (const [s,id,o] of list){
      const row=new Int32Array(2*n), q=pf+N.tp[id]*n*2; let x=s; for (let k=0;k<2*n;k++){ x+=N.prof[q+k]*6; row[k]=x; }
      const uid=id+'/'+o, L=LV&&LV.get(uid);
      if (L){ if (L.cancel) continue; if (L.delay.length) for (let k=0;k<n;k++){ let d=L.delay[0][1]; for (const [pos,v] of L.delay) if (pos<=k) d=v; row[2*k]+=d; row[2*k+1]+=d; } }
      let l=null; for (const m of mine){ const z=m.rows[m.rows.length-1]; let ok=true; for (let k=0;k<2*n;k++) if (row[k]<z[k]){ok=false;break;} if(ok){l=m;break;} }
      if (!l) mine.push(l={p,n,rows:[],ids:[]}); l.rows.push(row); l.ids.push(uid);
    }
    for (const l of mine){ l.stops=N.ps.subarray(N.po[p],N.po[p]+n); l.fl=N.pf.subarray(N.po[p],N.po[p]+n); l.kind=N.lines[N.pl[p]][1]; const li=lanes.push(l)-1; for (let k=0;k<n;k++) at[l.stops[k]].push(li,k); }
  }
  return TT={key,date,lanes,at,approx:days[1].approx};
}

function planRow(uid){ // Soll-Zeiten einer Fahrt ohne Live-Daten
  const [id,o]=uid.split('/').map(Number); let lo=0,hi=N.pn.length-1; while(lo<hi){ const m=(lo+hi+1)>>1; if(N.co[m]<=id)lo=m;else hi=m-1; }
  const p=lo,n=N.pn[p],c0=N.co[p]; let t=0; for (let i=c0;i<=id;i++) t=i===c0?N.ts[i]:(t+N.ts[i])&65535; let x=t*6+o; const row=[],q=N.pfo[p]+N.tp[id]*n*2; for (let k=0;k<2*n;k++){ x+=N.prof[q+k]*6; row.push(x); }
  return {p,n,row,stops:N.ps.subarray(N.po[p],N.po[p]+n),fl:N.pf.subarray(N.po[p],N.po[p]+n)};
}

/* Linien, die über weite Strecken dasselbe Gleis fahren, zählen als ein Weg */
const GR=[['Stadtbahn','S3','S5','S7','S75','S9'],['Ring','S41','S42'],['Nord-Süd','S1','S1A','S15','S2','S25','S26'],['Südost','S45','S46','S47','S8','S85']], gruppe=(l,k)=>k==='R'?'Regio':(GR.find(g=>g.includes(l))||[l])[0];
/* ---------- RAPTOR ---------- */
const mk=()=>({A:new Float64Array(N.S).fill(INF),B:new Float64Array(N.S).fill(INF),al:new Int32Array(N.S),ai:new Int32Array(N.S),ab:new Int16Array(N.S),ap:new Int16Array(N.S),bf:new Int32Array(N.S).fill(-1)});
function raptor(T, q){ // q: seeds(B0), need(tier), egress(s,t), kinds, mid, maxK
  const {need,kinds}=q, S=N.S, R=[mk()], bestA=new Float64Array(S).fill(INF), bestB=new Float64Array(S).fill(INF), out=[]; const lim=q.bound||INF; let goal=lim, soft=INF, marked=[];
  for (let s=0;s<S;s++) if (q.seeds[s]<INF){ R[0].B[s]=bestB[s]=q.seeds[s]; marked.push(s); }
  for (let k=1;k<=(q.maxK||5)&&marked.length;k++){
    const P=R[k-1], C=mk(); R.push(C); const Q=new Map();
    for (const s of marked){ const a=T.at[s]; for (let i=0;i<a.length;i+=2){ const l=a[i],x=Q.get(l); if (x===undefined||a[i+1]<x) Q.set(l,a[i+1]); } }
    const hit=[];
    for (const [li,p0] of Q){
      const L=T.lanes[li]; if (kinds && !kinds.includes(L.kind)) continue; if (q.ban && q.ban.has(L.gr??=gruppe(N.lines[N.pl[L.p]][0],L.kind))) continue;
      let tr=-1, bp=0; const n=L.n, rows=L.rows;
      for (let i=p0;i<n;i++){
        const s=L.stops[i];
        if (tr>=0 && (L.fl[i]&2)){ const a=rows[tr][2*i]; if (a<bestA[s]&&a<goal){ bestA[s]=a; if (C.A[s]===INF) hit.push(s); C.A[s]=a;C.al[s]=li;C.ai[s]=tr;C.ab[s]=bp;C.ap[s]=i; } }
        const b=P.B[s];
        if (b<INF && (L.fl[i]&1) && i<n-1 && (tr<0||b<=rows[tr][2*i+1])){
          let lo=0,hi=tr<0?rows.length:tr; while(lo<hi){const m=(lo+hi)>>1; if(rows[m][2*i+1]>=b)hi=m;else lo=m+1;}
          if (q.skip!==undefined && L.ids[lo]===q.skip) lo++; // nicht in die Bahn zurück, aus der man aussteigt
          if (lo<rows.length && (tr<0||lo<tr)){tr=lo;bp=i;}
        }
      }
    }
    // Ziel
    let bs=-1,bt=goal; for (const s of hit){ const e=q.egress(s,C.A[s]); if (C.A[s]+e<bt){bt=C.A[s]+e;bs=s;} }
    if (q.pen){ let ws=-1,wv=INF; for (const s of hit){ const e=q.egress(s,C.A[s]), v=C.A[s]+e+q.pen(s,e); if (C.A[s]+e<lim&&v<wv){wv=v;ws=s;} } // bequemerer Ausstieg, auch wenn er etwas später ankommt
      if (ws>=0&&ws!==bs&&wv<soft+300){ soft=Math.min(soft,wv); out.push({k,s:ws,arr:C.A[ws]+q.egress(ws,C.A[ws])}); } }
    if (bs>=0){ goal=bt; out.push({k,s:bs,arr:bt}); }
    // Umstiege
    const nm=new Set();
    const put=(t,v,f)=>{ if (v<bestB[t]&&v<goal){bestB[t]=v;C.B[t]=v;C.bf[t]=f;nm.add(t);} };
    for (const s of hit){ const a=C.A[s]; if (a>=goal) continue; put(s,a+need.same,s); for (let i=N.to[s];i<N.to[s+1];i++) put(N.tt[i],a+need(i),s); }
    if (q.mid && k<=2){
      const z=q.mid, seeds=[]; const from=new Map();
      for (const s of hit) if (N.sk[s]&7) if (z.ms.some(m=>m[s])) for (let i=N.lo[s];i<N.lo[s+1];i++){ const v=C.A[s]+N.la[i]/z.walk+OVER[z.mode][0]; if (v<goal&&(!from.has(N.lk[i])||v<from.get(N.lk[i])[0])) from.set(N.lk[i],[v,s]); }
      for (const [n,[v]] of from) seeds.push([n,v]);
      if (seeds.length){ if(seeds.length===1)seeds.push(seeds[0]); const d=dijkstra(seeds,z.mode,1,z.max,goal); C.mid={...d,from,via:new Map()};
        for (let t=0;t<S;t++) if (z.ms.some(m=>m[t])) for (let i=N.lo[t];i<N.lo[t+1];i++){ const x=d.t[N.lk[i]]; if (x>=INF) continue; const v=x+N.la[i]/z.walk+OVER[z.mode][1]+60; if (v<bestB[t]&&v<goal){ put(t,v,-2); C.mid.via.set(t,N.lk[i]); } } }
    }
    marked=[...nm];
  }
  out.R=R; return out;
}
function legsOf(T, res, o){ // Rückverfolgung → nur ÖPNV-Legs + Verbindungsart
  const legs=[]; let k=o.k, s=o.s;
  while (k>0){
    const C=res.R[k], li=C.al[s], L=T.lanes[li], b=C.ab[s], a=C.ap[s]; legs.unshift({li,tr:C.ai[s],b,a,from:L.stops[b],to:s});
    const bs=L.stops[b]; k--; if (k===0) break; const P=res.R[k], f=P.bf[bs];
    if (f===-2){ const n=P.mid.via.get(bs), t=tracePath(P.mid.p,n), src=P.mid.from.get(t.end)[1]; legs[0].mid={pts:t.pts,m:t.m,sec:P.mid.t[n]-P.mid.t[t.end]}; s=src; }
    else s=f;
  }
  return legs;
}
const walkBetween=(a,b)=>{ if(a===b) return {n:0,r:0}; for (let i=N.to[a];i<N.to[a+1];i++) if (N.tt[i]===b) return {n:N.ta[i],r:N.tb[i],i}; return {n:300,r:200}; };

/* ---------- Suche ---------- */
/* Reiseziele: Gewichte in "gefühlten Minuten". walk = je Gehminute, change = je Umstieg, ride = je Sharing-Fahrt, dur = je Fahrminute */
const GOALS={
  asap:    {walk:.05,change:.5, ride:.5,dur:.1, buffer:0,  sprintMin:8, sprint:true},
  fast:    {walk:.2, change:1.5,ride:1, dur:.1, buffer:30, sprintMin:8, sprint:true, nieRennen:true},
  balanced:{walk:.35,change:3,  ride:2, dur:.15,buffer:60, sprintMin:8, sprint:true},
  relaxed: {walk:.1, change:10, ride:10, dur:.1, buffer:180,sprint:false},
  stroll:  {walk:-.75,change:4, ride:14,dur:0,  buffer:120,sprint:false,maxWalk:2700} };
function prepare(opt){
  const g=GOALS[opt.goal]||GOALS.balanced, o={...opt,g,buffer:Math.max(g.buffer,opt.buffer||0),sprint:opt.sprint&&g.sprint,sprintMin:Math.max(2,(opt.sprintMin||8)+(g.sprintMin||8)-8)};
  OVER.scooter[0]=OVER.share[0]=60*(opt.find||3); OVER.moped[0]=60*(opt.findMoped||4); OVER.car[0]=60*(opt.findCar||5); OVER.car[1]=60*(opt.park||4);
  if (g.maxWalk) o.max={...opt.max,walk:Math.max(opt.max.walk,g.maxWalk)};
  o.zoneKey=ZN.v+JSON.stringify([o.providers.map(p=>[p.name,p.on,p.mode,p.feed,p.area])]);
  N.tb.set(N.tb0); const ov=opt.overrides||{};
  if (Object.keys(ov).length) for (let s=0;s<N.S;s++) for (let i=N.to[s];i<N.to[s+1];i++){ const v=ov[pairKey(s,N.tt[i])]; if (v) N.tb[i]=v; }
  const run=1/(opt.runScale||1);
  if (o.goal==='asap'){ o.sprint=true; o.sprintMin=.5; } o.ruhe=o.goal==='asap'?.5:2.5; // ab wie vielen Minuten Gewinn ein Risiko lohnt
  const normal=i=>N.ta[i]/o.walkScale+o.buffer; normal.same=30; normal.first=60;
  const sprint=i=>N.ta[i]<=300?Math.max(10,Math.min(N.ta[i],N.tb[i]*run)-30):N.ta[i]/o.walkScale; sprint.same=0; sprint.first=30;
  o.need={normal,sprint}; o.run=run; return o;
}
const pairKey=(a,b)=>`${N.stationIds[N.sst[a]]}-${N.stationIds[N.sst[b]]}-${N.sk[a]}-${N.sk[b]}`;
function open(p,t){ if (!p.block) return true; const h=((t/3600)%24+24)%24,[a,b]=p.block; return a>b ? !(h>=a||h<b) : !(h>=a&&h<b); }
/* Aufwand einer Fahrt in gefühlten Minuten: Ausleihen plus Anstrengung je Fahrminute. Preise zählen nicht. */
const EFF={scooter:.25,share:.3,moped:.15,car:.1,own:.15}, NASS=[[1,0],[1.5,4],[2.5,10]], effort=(o,m,sec)=>{ const e=(m==='own'?1:o.g.ride*(m==='car'?1.5:1))+EFF[m]*sec/60, w=NASS[m!=='car'&&o.wet||0]; return e*w[0]+w[1]; }; // o.wet: 0 trocken, 1 Regen, 2 Starkregen, Schnee oder Glätte
function provider(o,mode,t,sec,m,A,B){ // erster Anbieter der Liste, der bei A starten und bei B enden kann
  if (mode==='own') return {name:'Eigenes Rad'}; const shut=[], ok=[]; for (const p of o.providers) if (p.on&&p.mode===mode){ if (A&&!zoneOf(p,A)||B&&!zoneOf(p,B)) continue; if(!open(p,t)){shut.push(p.name);continue;} ok.push({name:p.name,end:B?zoneOf(p,B):1,exact:!!(p.feed&&ZN.z.has(p.feed)),known:!!p.area}); }
  return ok.length?{...ok[0],shut}:null; }
const anyOpen=(o,mode,t)=>mode==='own'||mode==='walk'||o.providers.some(p=>p.on&&p.mode===mode&&open(p,t));

let turn=0; const pause=typeof MessageChannel==='undefined'?()=>null:()=>new Promise(r=>setTimeout(r,0));
async function search(req){
  const me=++turn, t00=Date.now(), o=vonHalt(prepare(req.opt),req.from), T=timetable(req.date,req.live), F=req.from, Z=req.to; let t0=req.time;
  for (const p of [F,Z]){ p.node=nearestNode(p.x,p.y); if (!p.area) p.area=N.areas[N.sar[nearestStop(p.x,p.y)]][0]; }
  if (!req.arriveBy&&!req.page) F.los=t0; else F.los=undefined;
  const rides=o.modes.filter(m=>m!=='own'), own=o.modes.includes('own'), cfg=[['walk','walk']];
  for (const m of rides) cfg.push([m,'walk'],['walk',m],[m,m]);
  for (const a of rides) for (const b of rides) if (a!==b && (a==='scooter'||b==='scooter')) cfg.push([a,b]);
  if (own){ cfg.push(['own','walk']); for (const m of rides) cfg.push(['own',m]); cfg.push(['own','own','RSUT']); }
  if (rides.includes('scooter')) cfg.push(['scooter','scooter',null,'scooter']);
  const J=new Map(), base=[], ALT=new Map(); let runs=0, ban=null; // ban: Linien, um die herum gerade nach anderen Wegen gesucht wird
  const bound=t=>{ let b=INF; for (const [d,a] of base) if (d>=t&&a<b) b=a; return b<INF?b+1:INF; };
  const reachMin=(pt,m)=>{ const b=pt===Z, w=reach(pt,'walk',o,b); return m==='walk'?[w]:[reach(pt,m,o,b),w]; };
  const RIDE=m=>m!=='walk'&&m!=='own', MPS={scooter:4.3,share:4.4,moped:6.5,car:7}, extra=(m,sec)=>{ // was eine Leihfahrt der Größe sec in gefühlten Sekunden zusätzlich kostet
    return 60*effort(o,m,Math.max(60,sec-OVER[m][0]-OVER[m][1])); };
  let est=5400; const doCfg=(c,tier,start,iters,thrifty,top,bis)=>{
    const A=reachMin(F,c[0]), E=reachMin(Z,c[1]), onb=c[2], need=o.need[tier], cap=req.arriveBy?req.time+1:INF;
    const run=t=>{ // alle Wege ab t; liefert die früheste Abfahrt, INF wenn nichts (rechtzeitig) ankommt
      const seeds=new Float64Array(N.S), okA=anyOpen(o,c[0],t);
      for (let s=0;s<N.S;s++){ let x=A.length>1&&okA?A[0].sec[s]:INF; if (thrifty&&x<INF&&RIDE(c[0])) x+=extra(c[0],x); if (!onb) x=Math.min(x,A[A.length-1].sec[s]); seeds[s]=x<INF?t+x+need.first:INF; }
      const eg=(s,a)=>{ let x=E.length>1&&(!RIDE(c[1])||anyOpen(o,c[1],a))?E[0].sec[s]:INF; if(!onb)x=Math.min(x,E[E.length-1].sec[s]); return x; };
      const pen=RIDE(c[1])?(s,e)=>e<E[E.length-1].sec[s]?extra(c[1],e):0:null;
      const q={seeds,need,egress:eg,pen,bound:ban?cap:Math.min(bound(t),cap),ban,kinds:onb,mid:c[3]?{mode:c[3],ms:o.providers.filter(p=>p.on&&p.mode===c[3]).map(stopMask),max:Math.min(900,o.max[c[3]]),walk:o.walkScale}:null}, res=raptor(T,q); runs++;
      let next=INF;
      for (const x of res){ const j=build(T,o,c,tier,A,E,legsOf(T,res,x),onb,F,Z); if (!j) continue; if (j.arr<cap) next=Math.min(next,j.dep); if (ban){ ALT.set(j.id,j); continue; } if (c===cfg[0]&&tier==='normal') base.push([j.dep,j.arr]); if (j.dep>=start-1){ const old=J.get(j.id); if(!old||j.score<old.score) J.set(j.id,j); } }
      return next; };
    if (bis!==undefined){ let t=start; for (let i=0;i<14&&t<=bis;i++){ const n=run(t); if (n===INF) break; t=ban?Math.max(t+300,n+60):Math.max(t,n)+60; } return; } // Fahrplan: jede Abfahrt im Fenster
    if (req.arriveBy&&iters>1){ // späteste Abfahrt eingrenzen, die noch rechtzeitig ankommt
      let lo=start, hi=top||req.time-est*.4; const x=run(lo); if (x<INF) lo=Math.max(lo,x);
      while (hi-lo>120){ const m=(lo+hi)/2, n=run(m); if (n<INF) lo=Math.max(m,n); else hi=m; }
      if (!thrifty&&!top) run(Math.max(start,lo-660)); return lo; }
    let t=start; for (let it=0;it<iters;it++){ const next=run(t); if (next===INF) break; t=Math.max(t,next)+60; }
  };
  const direkt=t=>{ const D=[]; for (const m of ['walk',...o.modes]){ const r=reach(F,m,o); if (r.t[Z.node]<=o.max[m]){ const g=rideLeg(o,m,r,Z.node,t===null?req.time-r.t[Z.node]-600:t,F,Z); if(g){ g.pts=rev(g.pts); D.push(finish(o,[g],m+'direkt')); } } } return D; };
  let w0=t0; const kk=c=>c[0]+'|'+c[1]+(c[2]||'')+(c[3]||''), fenster=async(a,b,combos)=>{ for (const c of cfg) if (combos.includes(kk(c))){ await pause(); if (me!==turn) return false; doCfg(c,'normal',a,0,false,0,b); if (o.goal==='asap'&&!c[3]) doCfg(c,'sprint',a,0,false,0,b); if ((c[0]==='scooter'||c[1]==='scooter')&&!c[3]&&c[0]!==c[1]) doCfg(c,'normal',a,0,true,0,b); } return true; };
  /* Andere Wege: die Hauptlinien der Reihe nach sperren und schauen, was dann am besten ist. Je Weg eine Fahrt zwischen a und b */
  const andere=async(rows,a,b,spaet)=>{ const cs=cfg.filter(c=>['walk|walk','walk|scooter','scooter|walk'].includes(kk(c))), c0=j=>j.pen+(j.arr-j.dep)/60, lang=j=>{ const l=j.legs.filter(l=>l.t==='pt').sort((x,y)=>(y.arr-y.dep)-(x.arr-x.dep))[0]; return gruppe(l.line,l.kind); };
    if (!rows.length) return []; const bahn=rows.filter(j=>!j.rides).sort((x,y)=>c0(x)-c0(y))[0]||rows[0], weg=new Set(), seen=new Set(); let j=bahn;
    const suche=async B=>{ ban=B; seen.clear(); for (const id of ALT.keys()) seen.add(id); for (const c of cs){ await pause(); if (me!==turn) break; doCfg(c,'normal',a,0,false,0,Math.min(b,a+1500)); } ban=null; return [...ALT.values()].filter(j=>!seen.has(j.id)).sort((x,y)=>c0(x)-c0(y))[0]; };
    for (let i=0;i<3&&j;i++){ weg.add(lang(j)); j=await suche(new Set(weg)); }
    for (const l of bahn.legs) if (l.t==='pt'&&gruppe(l.line,l.kind)!==lang(bahn)) await suche(new Set([gruppe(l.line,l.kind)]));
    return wege([...ALT.values(),...J.values()].filter(j=>j.dep>=a-1&&j.dep<=b+1&&(!req.arriveBy||j.arr<=req.time)),rows,direkt(req.arriveBy?null:t0),spaet); };
  if (req.page){ // nächste Seite: nur Fahrten vor req.page.vor oder nach req.page.nach
    const q=req.page, d=q.nach!==undefined; let a=d?q.nach+30:q.vor-1500, b=d?q.nach+1500:q.vor+600, out=[]; for (let i=0;i<5;i++){ if (!await fenster(a,b+(d?600:0),q.combos)) return {rows:[],stale:true}; out=fahrten([...J.values(),...direkt(a)],o).filter(j=>!q.known.includes(j.id)).filter(j=>d?j.dep>q.nach+29:j.dep<q.vor-29); if (out.length>=4) break; base.length=0; if (d) a=b,b+=1800*(i+1); else b=a,a-=1800*(i+1); }
    out=d?schnitt(out,6):schnitt(out,6,true); if (out.length) out=[...out,...(await andere(out,out[0].dep,out[out.length-1].dep,!d)).filter(j=>!q.known.includes(j.id))].sort((x,y)=>x.dep-y.dep||x.arr-y.arr); for (const j of out) if (j.risk) planB(T,o,j,j.cfg,reachMin(Z,j.cfg[1])); return {rows:einmal(out),approx:T.approx,ms:Date.now()-t00,runs}; }
  if (req.arriveBy){ // Dauer schätzen, dann davor starten
    const keep=t0; w0=t0-5400; doCfg(cfg[0],'normal',w0,1); let d=5400; for (const j of J.values()) d=Math.min(d,j.arr-j.dep); J.clear(); base.length=0; est=d; w0=keep-d-1500; }
  for (const c of cfg){ await pause(); if (me!==turn) return {list:[],stale:true}; const x=c[0]!==c[1]&&c[0]!=='walk'&&c[1]!=='walk', it=c[3]||x?1:!o.modes.length?6:req.arriveBy?4:3; const lo=doCfg(c,'normal',w0,it+(x&&req.arriveBy?1:0)); if ((c[0]==='scooter'||c[0]==='share')&&!c[3]) doCfg(c,'normal',w0,req.arriveBy?2:1,true); if (o.sprint&&!c[3]&&!x) doCfg(c,'sprint',lo||w0,Math.min(2,it),false,lo&&lo+720); }
  let L=[...J.values()]; if (req.arriveBy) L=L.filter(j=>j.arr<=req.time);
  // Reine Direktwege (ohne Bahn) als Vergleich
  L.push(...direkt(req.arriveBy?null:t0));
  for (const j of L) j.score=j.pen+(req.arriveBy?(req.time-j.dep):(j.arr-t0))/60;
  const std=L.filter(j=>!j.rides&&j.risk<1&&j.legs.some(l=>l.t==='pt')).sort((a,b)=>req.arriveBy?b.dep-a.dep:a.arr-b.arr)[0];
  const list=select(L,o,req.arriveBy);
  for (const j of list){ if (std) j.save=Math.round(((j.dep-std.dep)*(req.arriveBy?1:0)+(std.arr-j.arr)*(req.arriveBy?0:1))/60);
    const C=j.cfg; if(C){ const E=reachMin(Z,C[1]); planB(T,o,j,C,E); } }
  if (std) std.std=true;
  /* Fahrplan dazu: die besten Arten zu fahren, jede Abfahrt, nach Uhrzeit */
  const combos=[kk(cfg[0])]; for (const j of list) if (j.cfg&&j.legs.some(l=>l.t==='pt')&&combos.length<5&&!combos.includes(kk(j.cfg))) combos.push(kk(j.cfg));
  const pts=list.filter(j=>j.cfg&&j.legs.some(l=>l.t==='pt')), z=req.arriveBy?(pts.length?Math.max(...pts.map(j=>j.dep)):req.time):(pts.length?Math.min(...pts.map(j=>j.dep)):t0); let rows=[];
  if (!await fenster(req.arriveBy?z-1500:t0,req.arriveBy?req.time:Math.max(z,t0)+1800,combos)) return {list:[],stale:true};
  const alle=fahrten([...J.values(),...direkt(req.arriveBy?null:t0)].filter(j=>req.arriveBy?j.arr<=req.time:j.dep>=t0-1),o); rows=schnitt(alle,7,req.arriveBy);
  if (rows.length){ const von=rows[0].dep, bis=rows[rows.length-1].dep, X=await andere(rows,req.arriveBy?von-900:t0,req.arriveBy?req.time:bis,req.arriveBy), v=Math.min(von,...X.map(j=>j.dep)), w=Math.max(bis,...X.map(j=>j.dep)); if (me!==turn) return {list:[],stale:true};
    rows=[...alle.filter(j=>j.dep>=v-1&&j.dep<=w+1),...X].sort((x,y)=>x.dep-y.dep||x.arr-y.arr); }
  for (const j of rows) if (j.risk&&!list.includes(j)) planB(T,o,j,j.cfg,reachMin(Z,j.cfg[1]));
  rows=einmal(rows);
  if (list.length&&['asap','fast','stroll'].includes(o.goal)){ const eilig=o.goal!=='stroll', A=[...list,...rows].filter(j=>j.risk<(o.goal==='asap'?3:2)||j===list[0]&&j.risk<3), z=j=>(req.arriveBy?-j.dep:j.arr)+(eilig?40*j.changes:0), f=Math.min(...A.map(z)); let b=list[0]; for (const j of A) if (eilig?z(j)<z(b)-30||b.risk>2||z(j)<z(b)+30&&j.risk<b.risk:z(j)<=f+1200&&(j.walk>b.walk||z(b)>f+1200)) b=j; if (b!==list[0]){ const i=list.indexOf(b); if (i>=0) list.splice(i,1); else if (std) b.save=Math.round((req.arriveBy?b.dep-std.dep:std.arr-b.arr)/60); list.unshift(b); } }
  for (const j of list) j.weg=wegKey(j);
  return {rows,combos,list,std:std?{dep:std.dep,arr:std.arr,id:std.id}:null,approx:T.approx,expired:N.expired,to:N.to_,ms:Date.now()-t00,runs,cand:L.length};
}
const rev=p=>{const r=[];for(let i=p.length-2;i>=0;i-=2)r.push(p[i],p[i+1]);return r;};
function rideLeg(o,mode,r,node,start,A,B){ // Weg Endpunkt↔Knoten, pts: vom Knoten zum Endpunkt
  if (node<0) return {t:'walk',dep:start,arr:start,m:0,pts:[]}; // schon am Halt, oder Umsteigeweg ohne Straße
  const t=tracePath(r.p,node), sec=r.t[node];
  if (mode==='walk') return {t:'walk',dep:start,arr:start+sec,m:t.m,pts:t.pts};
  const p=provider(o,mode,start,sec,t.m,A,B); if (!p) return null; const [a,b]=OVER[mode];
  return {t:'ride',mode,dep:start,arr:start+sec+a+b,ride:sec,a,b,m:t.m,pts:t.pts,prov:p.name,shut:p.shut,end:p.end,exact:p.exact,known:p.known};
}
const at=s=>({x:N.sx[s],y:N.sy[s],area:N.areas[N.sar[s]][0]});
function build(T,o,c,tier,A,E,legs,onb,F,Z,fixed){
  const need=o.need[tier], fa=legs[0].from, la=legs[legs.length-1].to, pickR=(R,s)=>onb||R.length===1?R[0]:(R[0].sec[s]<R[1].sec[s]?R[0]:R[1]);
  const req=[]; // nötige Zeit zwischen den Legs
  for (let i=1;i<legs.length;i++){ const x=legs[i-1],y=legs[i], w=walkBetween(x.to,y.from), slack=T.lanes[y.li].rows[y.tr][2*y.b+1]-T.lanes[x.li].rows[x.tr][2*x.a];
    w.need = y.mid ? slack : w.i===undefined ? (x.to===y.from?Math.min(slack,30):slack) : Math.min(slack, slack>=o.need.normal(w.i) ? o.need.normal(w.i) : slack>=w.n/o.walkScale ? w.n/o.walkScale : need(w.i));
    if (y.mid) w.need = y.mid.sec+OVER.scooter[0]+OVER.scooter[1]+240; req.push(w); if (y.mid&&w.need>slack) w.need=slack; }
  if (!fixed) for (let i=legs.length-2;i>=0;i--){ const l=legs[i],n=legs[i+1],L=T.lanes[l.li], lim=T.lanes[n.li].rows[n.tr][2*n.b+1]-req[i].need; while (l.tr+1<L.rows.length && L.rows[l.tr+1][2*l.a]<=lim) l.tr++; }
  const out=[], ra=pickR(A,fa), re=pickR(E,la), dep0=T.lanes[legs[0].li].rows[legs[0].tr][2*legs[0].b+1];
  const lohnt=(R,r,s)=>r.mode==='walk'||r.mode==='own'||onb||R.length<2||R[R.length-1].sec[s]-r.sec[s]>=300; if (!fixed&&(!lohnt(A,ra,fa)||!lohnt(E,re,la))) return null; // unter 5 min Gewinn gegenüber Laufen kein Leihfahrzeug
  let s0=ra.sec[fa], renn=0; if (F.dh&&ra.pad===1&&s0){ const w=walkBetween(halte(F)[0],fa), nn=w.n/o.walkScale; if (w.i!==undefined&&s0<nn&&s0>=w.r*o.run-1){ if (F.los===undefined||dep0-F.los>=nn+60) s0=nn+1; else renn=1; } }
  const start=dep0-need.first-s0, a=rideLeg(o,ra.mode,ra,ra.via[fa],start,F,at(fa)); if (!a||!(s0<INF)) return null; a.arr=start+(s0?s0-(ra.pad||0):0); a.pts=a.pts.length?rev(a.pts):[N.sx[fa],N.sy[fa]]; if (F.dh&&s0&&F.name===nm(fa)) a.steig=1; if (renn){ a.renn=1; a.slack=dep0-F.los; } a.to=nm(fa); out.push(a);
  let risk=renn?2:0;
  legs.forEach((l,i)=>{
    const L=T.lanes[l.li], r=L.rows[l.tr], ln=N.lines[N.pl[L.p]];
    if (i){ const x=legs[i-1], arr=T.lanes[x.li].rows[x.tr][2*x.a], dep=r[2*l.b+1], w=req[i-1], slack=dep-arr;
      if (l.mid){ const p=provider(o,'scooter',arr,l.mid.sec,l.mid.m,at(x.to),at(l.from)); if(!p) return risk=99; const dur=l.mid.sec+160; out.push({t:'ride',mode:'scooter',dep:arr,arr:Math.min(dep,arr+dur),ride:l.mid.sec,m:l.mid.m,pts:rev(l.mid.pts),prov:p.name,shut:p.shut,end:p.end,exact:p.exact,known:p.known,mid:true,from:nm(x.to),to:nm(l.from)}); }
      else { const nn=w.n/o.walkScale, rn=Math.min(w.r*o.run,nn), stay=x.to===l.from&&T.lanes[x.li].kind===L.kind&&N.pl[T.lanes[x.li].p]===N.pl[L.p]&&slack<=240;
        const lv=stay||x.to===l.from?0:slack>=nn+o.buffer?0:slack>=nn?1:slack>=rn?2:3; risk=Math.max(risk,lv);
        out.push({t:'change',dep:arr,arr:dep,slack,walk:Math.round(nn),run:Math.round(rn),lv,stay,at:nm(x.to),to:nm(l.from),same:N.sst[x.to]===N.sst[l.from],key:pairKey(x.to,l.from),pa:N.plat[x.to],pb:N.plat[l.from],fs:x.to,ts:l.from,bdep:dep}); } }
    const pts=[]; for (let k=l.b;k<=l.a;k++) pts.push(N.sx[L.stops[k]],N.sy[L.stops[k]]);
    out.push({t:'pt',line:ln[0],kind:ln[1],head:N.heads[N.ph[L.p]],dep:r[2*l.b+1],arr:r[2*l.a],from:nm(l.from),to:nm(l.to),plat:N.plat[l.from],n:l.a-l.b,stops:Array.from({length:l.a-l.b+1},(_,k)=>[nm(L.stops[l.b+k]),r[2*(l.b+k)+(k<l.a-l.b?1:0)],N.sx[L.stops[l.b+k]],N.sy[L.stops[l.b+k]],undefined,N.dhid[L.stops[l.b+k]]]),pts,uid:L.ids[l.tr],sid:N.stationIds[N.sst[l.from]],sidTo:N.stationIds[N.sst[l.to]],dh:N.dhid[l.from],dhTo:N.dhid[l.to],dhs:dhs(l.from),pos:l.b,plan:planRow(L.ids[l.tr]).row[2*l.b+1],
      raus:i<legs.length-1?(legs[i+1].mid?null:spotAt(L,l.a,'t',l.to,legs[i+1].from)):spotAt(L,l.a,'l',l.to,re.via[l.to])});
  });
  if (risk===99||!fixed&&o.g.nieRennen&&risk>1) return null;
  const arrL=out[out.length-1].arr, e=rideLeg(o,re.mode,re,re.via[la],arrL,at(la),Z); if (!e||re.sec[la]>=INF) return null; e.arr=arrL+re.sec[la]; if (!e.pts.length) e.pts=[N.sx[la],N.sy[la]]; e.from=nm(la); out.push(e);
  const j=finish(o,out,legs.map(l=>T.lanes[l.li].ids[l.tr]+'.'+l.b+'.'+l.a).join('_')+'|'+ra.mode+re.mode+(onb||'')); j.cfg=c; j.risk=risk; j.pen+=[0,3,10,16][risk]*(o.goal==='asap'?.1:1); j.score=j.pen+j.arr/60; return j;
}
/* Wo am Zug aussteigen? Lage der Treppe auf dem Bahnsteig gegen die Fahrtrichtung: vorne, mitte, hinten oder null */
function spotAt(L,k,kind,s,target){
  if (!N.tx||!(L.kind==='S'||L.kind==='U')) return null; const [off,id,X,Y]=kind==='t'?[N.to,N.tt,N.tx,N.ty]:[N.lo,N.lk,N.lx,N.ly]; let vx=0,vy=0,f=0;
  if (kind==='t'&&s===target) return null; for (let i=off[s];i<off[s+1];i++) if (id[i]===target&&X[i]&&!(kind==='t'&&N.ta[i]<30)){ vx=X[i]-128; vy=Y[i]-128; f=Math.hypot(vx,vy)/100; break; }
  if (!f) return null; if (f<1/3) return 'mitte'; const P=L.stops, a=P[k-1], b=P[k+1], n=(p,q)=>{ const x=(N.sx[q]-N.sx[p])*KX,y=(N.sy[q]-N.sy[p])*KY,h=Math.hypot(x,y)||1; return [x/h,y/h]; };
  let d=n(a,s); if (b!==undefined){ const e=n(s,b); if (d[0]*e[0]+d[1]*e[1]>0) d=[d[0]+e[0],d[1]+e[1]]; } const c=(d[0]*vx+d[1]*vy)/(Math.hypot(...d)*f*100); return Math.abs(c)<.35?null:c>0?'vorne':'hinten';
}
const dhs=s=>'de:'+N.dhid[s].split(':').slice(0,2).join(':');
const nm=s=>N.stations[N.sst[s]];
const TICKET={R:1,S:1,U:1,T:1,B:1,F:1};
function finish(o,legs,id){
  const j={id,legs,dep:legs[0].dep,arr:legs[legs.length-1].arr,risk:0,rides:0,walk:0,changes:0}; let pen=0;
  for (const l of legs){ if (l.t==='ride'){ j.rides++; pen+=effort(o,l.mode,l.ride); } else if (l.t==='walk') j.walk+=(l.arr-l.dep)/60; else if (l.t!=='pt') { j.walk+=l.walk/60; } }
  j.changes=legs.filter((l,i)=>l.t==='pt'&&!(legs[i-1]&&legs[i-1].stay)).length-1; if (j.changes<0) j.changes=0;
  j.pen=pen+j.changes*o.g.change+Math.min(j.walk,45)*(o.g.walk+(o.wet||0)*.15)+(j.arr-j.dep)/60*o.g.dur; j.score=j.pen+j.arr/60; return j;
}
const sig=j=>j.legs.filter(l=>l.t==='pt'||l.t==='ride').map(l=>l.t==='pt'?l.line+'>'+l.to:l.mode).join('|');
function select(L,o,arrBy){
  // Eine Route verdrängt nur, was mindestens dieselben Fahrzeuge braucht: ob gerade eine Emmy dasteht, weiß niemand
  const need=new Map(L.map(j=>[j,new Set(j.legs.filter(l=>l.t==='ride').map(l=>l.mode))])), mueh=j=>j.legs.reduce((a,l)=>a+(l.t==='ride'&&EFF[l.mode]>.2?l.ride:0),0), sub=(k,j)=>[...need.get(k)].every(m=>need.get(j).has(m))&&mueh(k)<=mueh(j)+240;
  // Rennen nur, wenn es gegenüber jeder ruhigeren, ähnlich startenden Route genug bringt
  L=L.filter(j=>{ if (!j.risk) return true; const min=(j.risk>1?o.sprintMin:o.ruhe)*60; for (const k of L) if (k.risk<j.risk && (arrBy ? j.dep-k.dep<min : k.dep>=j.dep-240&&k.arr-j.arr<min)) return false; return true; });
  L=L.filter(j=>!L.some(k=>k!==j&&sub(k,j)&&k.dep>=j.dep&&k.arr<=j.arr&&k.score<j.score-.01&&k.risk<=j.risk&&k.rides<=j.rides&&k.walk<=j.walk+4));
  // Umständliche Mischungen weg, wenn etwas Einfacheres spürbar besser ist
  const parts=j=>j.rides+j.legs.filter(l=>l.t==='pt').length, gap=(j,k)=>{ const d=parts(j)-parts(k); return d>1?0:d===1?3:7; };
  L=L.filter(j=>!j.rides||!L.some(k=>k!==j&&sub(k,j)&&k.score<j.score-gap(j,k)&&k.rides<=j.rides&&k.risk<=j.risk&&k.changes<=j.changes+1&&k.walk<=j.walk+10&&(arrBy?k.dep>=j.dep-180:k.arr<=j.arr+180)));
  L.sort((a,b)=>a.score-b.score); const seen=new Map(), out=[];
  for (const j of L){ const s=sig(j); if (seen.has(s)){ const h=seen.get(s); if (h.later.length<3&&(arrBy?Math.abs(j.dep-h.dep)>90:j.dep>h.dep)&&j.risk<=h.risk&&!h.later.includes(j.dep)) h.later.push(j.dep); continue; } j.later=[]; seen.set(s,j); out.push(j); }
  // Vielfalt: nicht achtmal dieselbe Idee
  const top=[], idea=new Map(), key=j=>j.legs.filter(l=>l.t==='ride').map(l=>l.mode).join('+')+'/'+j.legs.filter(l=>l.t==='pt'&&(l.kind!=='B'||!o.modes.length)).map(l=>l.line.replace(/^S4[12]$/,'Ring')).join();
  const best=(f)=>out.slice().sort((a,b)=>f(a)-f(b))[0];
  const must=out.length?[out[0],best(j=>arrBy?-j.dep:j.arr),best(j=>(j.rides||j.risk?1e6:0)+j.score),best(j=>Math.max(1,parts(j))*1e4+(j.risk?1e6:0)+j.score)]:[];
  for (const j of [...new Set(must),...out]){ if (top.includes(j)||top.length>=8||j===must[3]&&j.score>out[0].score+25) continue; const k=key(j), n=idea.get(k)||0; if (n>=(o.modes.length?1:2)&&!must.includes(j)) continue; if (!must.includes(j)&&j.score>out[0].score+35) continue; idea.set(k,n+1); top.push(j); }
  if (top.length){ const tag=(j,t)=>(j.tags=j.tags||[]).push(t); tag(must[1],arrBy?'Späteste Abfahrt':'Schnellste'); if(o.goal==='balanced'||!o.goal) tag(top.filter(j=>j.risk<2).sort((a,b)=>a.score-b.score)[0]||must[0],'Empfehlung'); if(!must[2].rides&&!must[2].risk) tag(must[2],'Nur ÖPNV'); if (top.includes(must[3])&&parts(must[3])<parts(top[0])) tag(must[3],'Am einfachsten'); }
  // Vorlieben sind feste Regeln: fast = früheste Ankunft, stroll = meister Fußweg, solange höchstens 20 min später; sonst nach Punkten
  const zeit=j=>arrBy?-j.dep:j.arr, first=Math.min(...top.map(zeit)), rank=o.goal==='asap'?j=>zeit(j)/60+j.changes*.67+[0,.1,.2,5][j.risk]+j.score*.001:o.goal==='fast'?j=>zeit(j)/60+j.changes*.67+(j.risk>1?5:0)+j.score*.001:o.goal==='stroll'?j=>zeit(j)<=first+1200?-j.walk:1e4+j.score:j=>j.score;
  return top.sort((a,b)=>rank(a)-rank(b));
}
/* Alle sinnvollen Fahrten nach Abfahrt. Raus fliegt nur, was gegenüber einer anderen Fahrt mit höchstens denselben Fahrzeugen nichts bringt */
function fahrten(L,o){
  const teile=j=>j.rides+j.legs.filter(l=>l.t==='pt').length, fz=j=>new Set(j.legs.filter(l=>l.t==='ride').map(l=>l.mode)), roll=j=>j.legs.reduce((a,l)=>a+(l.t==='ride'&&EFF[l.mode]>.2?l.ride:0),0);
  const A=L.map(j=>({j,c:j.pen+(j.arr-j.dep)/60,m:fz(j),r:roll(j),n:teile(j),pt:j.legs.filter(l=>l.t==='pt').map(l=>l.uid+l.from+l.to).join()})), D=A.filter(x=>!x.pt); let X=A.filter(x=>x.pt); const sub=(k,j)=>k.r<=j.r+240&&[...k.m].every(m=>j.m.has(m));
  X=X.filter(({j})=>!j.risk||!X.some(({j:k})=>k.risk<j.risk&&k.dep>=j.dep-240&&k.arr-j.arr<(j.risk>1?o.sprintMin:o.ruhe)*60));
  X=X.filter(a=>!X.some(b=>b!==a&&sub(b,a)&&b.j.risk<=a.j.risk&&(b.c<a.c||b.c===a.c&&b.j.id<a.j.id)&&(b.j.dep>=a.j.dep-45&&b.j.arr<=a.j.arr+45||Math.abs(b.j.dep-a.j.dep)<=300&&b.j.arr<=a.j.arr+180&&b.c<a.c-(a.n-b.n>1?1:a.n>b.n?3:6))));
  X=X.filter(a=>!D.some(b=>sub(b,a)&&b.j.arr-b.j.dep<=a.j.arr-a.j.dep+60&&b.c<=a.c+3)); // die ganze Strecke direkt fahren ist besser
  const art=x=>[...x.m].sort().join('+'); X=X.filter(a=>!a.m.size||!X.some(b=>b!==a&&art(b)===art(a)&&Math.abs(b.j.dep-a.j.dep)<=90&&b.j.risk<=a.j.risk&&(b.c<a.c||b.c===a.c&&b.j.id<a.j.id)));
  // Dieselben Bahnen mit anderem Fahrzeug davor oder danach: eine Zeile, die anderen als Hinweis
  const G=new Map(); for (const x of X.filter(x=>x.m.size).sort((a,b)=>a.c-b.c)){ x.j.oder=[]; const h=G.get(x.pt); if (h){ h.j.oder.push([[...new Set(x.j.legs.filter(l=>l.t==='ride').map(l=>l.prov))].join(' + '),x.j.dep,x.j.arr]); x.weg=true; } else G.set(x.pt,x); } X=X.filter(x=>!x.weg);
  if (!X.length) return []; const best=Math.min(...X.map(x=>x.c)), bahn=Math.min(...X.filter(x=>!x.m.size).map(x=>x.c),INF);
  return X.filter(x=>x.m.size?x.c<=best+15:x.c<=bahn+12).map(x=>x.j).sort((a,b)=>a.dep-b.dep||a.arr-b.arr);
}
/* Kurz in eine Bahn und dann doch ins Fahrzeug: raus, wenn es denselben Weg ohne den Schlenker gibt */
function schlicht(R){
  const W=new Map(); for (const j of R){ const p=j.legs.filter(l=>l.t==='pt'), v=j.legs.filter(l=>l.t==='ride'), x={g:p.map(l=>gruppe(l.line,l.kind)),v:v.length,n:p.length+v.length,roll:v.some(l=>l.mode==='scooter')?v.reduce((a,l)=>a+l.ride,0):0,leicht:v.some(l=>l.mode==='scooter'),bahn:p.reduce((a,l)=>a+l.arr-l.dep,0),c:j.pen+(j.arr-j.dep)/60}, o=W.get(j.weg); if (!o||x.c<o.c) W.set(j.weg,x); }
  const A=[...W.values()], weg=x=>x.v&&(x.g.length>1&&x.bahn<360||A.some(k=>k!==x&&k.v&&k.n<x.n&&k.g.every(g=>x.g.includes(g))&&k.c<=x.c+3&&!(x.leicht&&k.leicht&&k.roll-x.roll>=300)));
  return R.filter(j=>!weg(W.get(j.weg)));
}
const einmal=R=>{ R=[...new Map(R.map(j=>[j.id,j])).values()]; for (const j of R) j.weg=wegKey(j); R=schlicht(R); return R.filter((j,i)=>!R.some((k,n)=>k!==j&&k.weg===j.weg&&Math.abs(k.dep-j.dep)<=75&&(k.pen+k.arr/60<j.pen+j.arr/60-.01||Math.abs(k.pen+k.arr/60-j.pen-j.arr/60)<=.01&&n<i))); }; // derselbe Weg in derselben Minute
const wegKey=j=>j.legs.filter(l=>l.t==='pt'||l.t==='ride').map(l=>l.t==='pt'?gruppe(l.line,l.kind):l.mode).join('>');
/* Wege, die in rows noch fehlen: höchstens vier, mit allen Abfahrten, nicht bloß ein bekannter Weg mit einem Schlenker mehr */
function wege(L,rows,D,spaet){
  const info=j=>{ const p=j.legs.filter(l=>l.t==='pt'), m=[...new Set(j.legs.filter(l=>l.t==='ride').map(l=>l.mode))].sort(), g=p.map(l=>gruppe(l.line,l.kind)); return {j,m,g,key:wegKey(j),c:j.pen+(j.arr-j.dep)/60,n:p.length+j.rides,roll:j.legs.reduce((a,l)=>a+(l.t==='ride'?l.ride:0),0)}; };
  const R=rows.map(info), best=Math.min(...R.map(x=>x.c)), bahn=Math.min(...R.filter(x=>!x.m.length).map(x=>x.c),best+15), motor=x=>x.m.includes('car')||x.m.includes('moped'), klein=Math.min(...R.filter(x=>!motor(x)).map(x=>x.c),best+15), dd=D.map(info), da=[...R], out=[];
  const X=L.filter(j=>j.risk<2&&j.legs.some(l=>l.t==='pt')).map(info).filter(x=>x.c<=(!x.m.length?bahn+15:motor(x)?best+14:klein+18)&&!dd.some(d=>d.m.every(m=>x.m.includes(m))&&d.j.arr-d.j.dep<=x.j.arr-x.j.dep+60&&d.c<=x.c+3)).sort((a,b)=>Math.round(a.c-b.c)||(spaet?b.j.dep-a.j.dep:a.j.dep-b.j.dep));
  const leicht=x=>x.m.includes('scooter'), p6=x=>x.g.length>1&&x.j.legs.reduce((a,l)=>a+(l.t==='pt'?l.arr-l.dep:0),0)<360;
  for (const x of X){ if (out.length>=4) break;
    if (x.m.length&&p6(x)||da.some(k=>k.key===x.key||k.m.length&&x.m.length&&x.n>k.n&&k.g.every(g=>x.g.includes(g))&&!(leicht(x)&&leicht(k)&&k.roll-x.roll>=300)||k.m.length&&x.m.length&&k.g.join()===x.g.join()||k.m.every(m=>x.m.includes(m))&&k.g.every(g=>x.g.includes(g))&&(x.n>k.n+1||k.roll-x.roll<300&&k.j.walk-x.j.walk<5)||x.m.length&&x.m.join()===k.m.join()&&x.g[0]===k.g[0]&&x.n>=k.n&&k.c<=x.c&&k.roll-x.roll<300)) continue;
    da.push(x); out.push(x); }
  // je Weg jede Abfahrt, die nicht von einer späteren desselben Wegs eingeholt wird
  return out.flatMap(w=>{ const A=X.filter(x=>x.key===w.key&&x.c<=w.c+6); return A.filter(x=>!A.some(y=>y!==x&&(y.j.dep>=x.j.dep-45&&y.j.arr<=x.j.arr+45&&(y.c<x.c||y.c===x.c&&y.j.id<x.j.id)))).map(x=>{x.j.alt=true;return x.j;}); });
}
const schnitt=(R,n,hinten)=>{ if (R.length<=n) return R; if (hinten){ let i=R.length-n; while (i>0&&R[i].dep-R[i-1].dep<30) i--; return R.slice(i); } while (n<R.length&&R[n].dep-R[n-1].dep<30) n++; return R.slice(0,n); };
function planB(T,o,j,C,E){ // Was passiert, wenn der knappe Anschluss weg ist?
  for (const l of j.legs) if (l.t==='change'&&l.lv>0){
    const seeds=new Float64Array(N.S).fill(INF), put=(s,v)=>{ if(v<seeds[s])seeds[s]=v; }; put(l.fs,l.dep+30); for (let i=N.to[l.fs];i<N.to[l.fs+1];i++) put(N.tt[i],l.dep+N.ta[i]/o.walkScale+10); put(l.ts,l.bdep+1); if (seeds[l.ts]<=l.bdep) seeds[l.ts]=l.bdep+1;
    for (let s=0;s<N.S;s++) if (seeds[s]<INF&&N.sst[s]===N.sst[l.ts]) seeds[s]=Math.max(seeds[s],l.bdep+1);
    const res=raptor(T,{seeds,need:o.need.normal,kinds:C[2],egress:(s,a)=>{let x=E.length>1&&anyOpen(o,C[1],a)?E[0].sec[s]:INF; if(!C[2])x=Math.min(x,E[E.length-1].sec[s]); return x;}});
    if (res.length){ const x=res[res.length-1], g=legsOf(T,res,x)[0], L=T.lanes[g.li]; l.miss={arr:x.arr,line:N.lines[N.pl[L.p]][0],dep:L.rows[g.tr][2*g.b+1],from:nm(g.from)}; }
  }
}

/* ---------- Zielführung: aus der fahrenden Bahn heraus weiterrechnen ----------
   req: date, to, opt, uid (Fahrt), pos (nächster Halt im Muster), now */
function guide(req){
  const o=prepare(req.opt), T=timetable(req.date,req.live), Z=req.to; if (Z.node==null) Z.node=nearestNode(Z.x,Z.y); if (!Z.area) Z.area=N.areas[N.sar[nearestStop(Z.x,Z.y)]][0];
  let L,tr=-1; for (const l of T.lanes){ const i=l.ids.indexOf(req.uid); if (i>=0){L=l;tr=i;break;} } if (!L) return {gone:true,exits:[]};
  let row=L.rows[tr]; const plan=row; if (req.late>0){ row=row.slice(); for (let k=2*Math.max(1,req.pos);k<row.length;k++) row[k]+=req.late; } // laut GPS später dran als gemeldet
  const W=reach(Z,'walk',o,true), rides=o.modes.filter(m=>m!=='own').map(m=>reach(Z,m,o,true)), MPS={scooter:4.3,share:4.4,moped:6.5,car:7}, pen=(m,sec,a,s)=>{ if(m==='walk')return 0; const v=Math.max(60,sec-OVER[m][0]-OVER[m][1]), p=provider(o,m,a,v,v*MPS[m],at(s),Z); pen.p=p; return p?60*effort(o,m,v):INF; };
  const pick=(s,a)=>{ let b=W.sec[s],R=W,v=b,prov=null; for (const r of rides) if (r.sec[s]<v){ const w=r.sec[s]+pen(r.mode,r.sec[s],a,s); if (w<v){ v=w;b=r.sec[s];R=r;prov=pen.p&&pen.p.name; } } return {sec:b,R,v,prov}; };
  const exits=[]; let goal=INF;
  for (let k=Math.max(req.pos,1);k<L.n;k++){
    if (!(L.fl[k]&2)) continue; const s=L.stops[k], a=row[2*k]; if (a<req.now-60) continue; if (a>goal+300) break;
    let best=null;
    const consider=(arr,score,first,e,lv,legs)=>{ if (!best||score<best.score-30) best={arr,score,first,last:e.R.mode,prov:e.prov,lv,legs}; };
    const d=pick(s,a); if (d.sec<INF) consider(a+d.sec,a+d.v,null,d,0,[]);
    for (const tier of o.sprint?['normal','sprint']:['normal']){
      const need=o.need[tier], seeds=new Float64Array(N.S).fill(INF); seeds[s]=a+need.same; for (let i=N.to[s];i<N.to[s+1];i++) seeds[N.tt[i]]=Math.min(seeds[N.tt[i]],a+need(i));
      const res=raptor(T,{seeds,need,egress:(x,t)=>pick(x,t).v,maxK:4,skip:req.uid,bound:best?best.score+1:INF});
      for (const x of res){ const g=legsOf(T,res,x), f=g[0], FL=T.lanes[f.li]; if (FL.ids[f.tr]===req.uid) continue;
        const w=walkBetween(s,f.from), dep=FL.rows[f.tr][2*f.b+1], slack=dep-a, nn=w.n/o.walkScale, lv=s===f.from?0:slack>=nn+o.buffer?0:slack>=nn?1:slack>=w.r*o.run?2:3, e=pick(x.s,x.arr), zeit=T.lanes[g[g.length-1].li].rows[g[g.length-1].tr][2*g[g.length-1].a];
        consider(zeit+pick(x.s,zeit).sec, x.arr+x.k*o.g.change*60+[0,120,o.sprintMin*60,o.sprintMin*60+240][lv], {line:N.lines[N.pl[FL.p]][0],kind:FL.kind,dep,slack,walk:Math.round(nn),run:Math.round(w.r*o.run),plat:N.plat[f.from],at:nm(f.from),head:N.heads[N.ph[FL.p]],uid:FL.ids[f.tr],pos:f.b,sid:N.stationIds[N.sst[f.from]],dhs:dhs(f.from)}, e, lv,
          g.map(y=>{const Y=T.lanes[y.li];return {line:N.lines[N.pl[Y.p]][0],kind:Y.kind,from:nm(y.from),to:nm(y.to),dep:Y.rows[y.tr][2*y.b+1],arr:Y.rows[y.tr][2*y.a],head:N.heads[N.ph[Y.p]],plat:N.plat[y.from],n:y.a-y.b,uid:Y.ids[y.tr],sid:N.stationIds[N.sst[y.from]]};})); }
    }
    if (best){ goal=Math.min(goal,best.score); exits.push({k,stop:nm(s),sid:N.stationIds[N.sst[s]],dhs:dhs(s),dh:N.dhid[s],at:a,x:N.sx[s],y:N.sy[s],...best}); }
  }
  let b=null; for (const e of exits) if (!b||e.score<b.score-60) b=e;
  const next=[]; for (let k=0;k<L.n;k++) next.push([nm(L.stops[k]),row[2*k],N.sx[L.stops[k]],N.sy[L.stops[k]],plan[2*k],N.dhid[L.stops[k]]]); // zuletzt: Zeit ohne GPS-Verspätung
  return {exits,best:b?b.k:null,line:N.lines[N.pl[L.p]][0],kind:L.kind,head:N.heads[N.ph[L.p]],stops:next};
}
/* Aktuelle Zeiten der geplanten Fahrten: [{uid,pos,n}] → Abfahrt, Ankunft, Halte; null = fällt aus */
function retime(req){ const T=timetable(req.date,req.live), M=new Map(req.legs.map(l=>[l.uid,null])); for (const L of T.lanes) for (let i=0;i<L.ids.length;i++) if (M.has(L.ids[i])) M.set(L.ids[i],[L,L.rows[i]]);
  return req.legs.map(l=>{ const m=M.get(l.uid); if (!m||l.pos+l.n>=m[0].n) return null; const [L,r]=m, S=[]; for (let k=l.pos;k<=l.pos+l.n;k++) S.push([nm(L.stops[k]),r[2*k+(k<l.pos+l.n?1:0)],N.sx[L.stops[k]],N.sy[L.stops[k]],undefined,N.dhid[L.stops[k]]]); return {dep:r[2*l.pos+1],arr:r[2*(l.pos+l.n)],stops:S}; }); }
/* Welche Fahrten halten gerade hier? (für „Ich sitze in …“) */
function boardable(req){ const T=timetable(req.date,req.live), out=[]; for (let s=0;s<N.S;s++) if (nm(s)===req.stop) for (let i=0;i<T.at[s].length;i+=2){ const L=T.lanes[T.at[s][i]],k=T.at[s][i+1]; if (k===L.n-1) continue; L.rows.forEach((r,t)=>{ const d=r[2*k+1]; if (d>=req.now-420&&d<=req.now+720) out.push({uid:L.ids[t],pos:k+1,dep:d,line:N.lines[N.pl[L.p]][0],kind:L.kind,head:N.heads[N.ph[L.p]],plat:N.plat[s]}); }); } return out.sort((a,b)=>a.dep-b.dep).slice(0,30); }

/* ---------- Andere Bahnen auf derselben Strecke, gespeicherte Routen, Abfahrten ---------- */
/* Umstieg a → b mit slack Sekunden: lv 0 ruhig, 1 zügig, 2 rennen, 3 reicht nicht */
function stufe(o,a,b,slack){ if (a===b) return {lv:slack>=0?0:3,run:0}; const w=walkBetween(a,b), nn=w.n/o.walkScale, rn=Math.min(w.r*o.run,nn); return {lv:slack>=nn+o.buffer?0:slack>=nn?1:slack>=rn?2:3,run:Math.round(rn)}; }
/* Alle Fahrten von Station a nach Station b, die zwischen t0 und t1 abfahren (Live-Zeit), auch ausgefallene */
function between(T,live,a,b,t0,t1){
  const out=[], A=new Set(), hop=(stops,fl,n,k)=>{ for (let i=k+1;i<n;i++) if (N.stationIds[N.sst[stops[i]]]===b&&(fl[i]&2)) return i; return -1; };
  for (let s=0;s<N.S;s++) if (N.stationIds[N.sst[s]]===a) A.add(s);
  for (const s of A) for (let i=0;i<T.at[s].length;i+=2){ const li=T.at[s][i],k=T.at[s][i+1],L=T.lanes[li]; if (!(L.fl[k]&1)) continue; const e=hop(L.stops,L.fl,L.n,k); if (e<0) continue;
    L.rows.forEach((r,tr)=>{ const d=r[2*k+1]; if (d<t0||d>t1) return; out.push({li,tr,b:k,a:e,from:s,to:L.stops[e],uid:L.ids[tr],line:N.lines[N.pl[L.p]][0],kind:L.kind,head:N.heads[N.ph[L.p]],plat:N.plat[s],dep:d,arr:r[2*e],plan:planRow(L.ids[tr]).row[2*k+1]}); }); }
  if (live) for (const [uid,x] of live.trips) if (x.cancel){ const P=planRow(uid); for (let k=0;k<P.n-1;k++) if (A.has(P.stops[k])){ const d=P.row[2*k+1], e=hop(P.stops,P.fl,P.n,k); if (e>0&&d>=t0&&d<=t1) out.push({uid,cancel:true,line:N.lines[N.pl[P.p]][0],kind:N.lines[N.pl[P.p]][1],head:N.heads[N.ph[P.p]],plat:N.plat[P.stops[k]],dep:d,arr:P.row[2*e],plan:d}); break; } }
  const seen=new Set(); return out.sort((x,y)=>x.dep-y.dep||x.arr-y.arr).filter(x=>{ const k=x.line+x.plan+x.head; if (seen.has(k)) return false; seen.add(k); return true; });
}
function around(req){ const T=timetable(req.date,req.live), o=req.opt&&prepare(req.opt); let vor=null; return req.legs.map(l=>{ const all=between(T,req.live,l.sid,l.sidTo,l.dep-2400,l.dep+3600), me=all.find(x=>x.uid===l.uid), best=me?me.arr-me.dep:l.arr-l.dep, ok=all.filter(x=>x.uid===l.uid||x.arr-x.dep<=best*1.5+240), i=ok.findIndex(x=>x.uid===l.uid||x.dep>=l.dep), v=o&&!l.mid&&vor; vor=me&&!me.cancel?me:null;
  return ok.slice(Math.max(0,(i<0?ok.length:i)-2),(i<0?ok.length:i)+4).map(({li,tr,b,a,from,to,...x})=>v&&!x.cancel?{...x,slack:x.dep-v.arr,...stufe(o,v.to,from,x.dep-v.arr)}:x); }); }
const wide=opt=>prepare({...opt,max:{...opt.max,walk:Math.max(opt.max.walk,2700)}});
/* Womit zur ersten und ab der letzten Bahn? Je Seite [{mode,sec,prov}] */
function ends(req){ const o=wide(req.opt), MPS={scooter:4.3,share:4.4,moped:6.5,car:7,own:4.4};
  return [[req.from,req.first,false],[req.to,req.last,true]].map(([P,h,b])=>{ if (!h) return []; P.node=nearestNode(P.x,P.y); if (!P.area) P.area=N.areas[N.sar[nearestStop(P.x,P.y)]][0]; let s=-1; const w=reach(P,'walk',o,b);
    for (let i=0;i<N.S;i++) if (N.stationIds[N.sst[i]]===h.sid&&N.dhid[i]===h.dh) s=i; if (s<0) return [];
    const out=w.sec[s]<INF?[{mode:'walk',sec:w.sec[s]}]:[]; for (const m of req.modes){ const x=reach(P,m,o,b).sec[s]; if (x===INF) continue; if (m==='own'){ if(!b) out.push({mode:m,sec:x}); continue; } const v=Math.max(60,x-OVER[m][0]-OVER[m][1]), p=provider(o,m,h.t,v,v*MPS[m],b?at(s):P,b?P:at(s)); if (p) out.push({mode:m,sec:x,prov:p.name}); }
    return out.filter((x,i)=>!i||out[0].mode!=='walk'||x.sec<out[0].sec-30); }); }
/* Route mit festgelegten Fahrten neu aufbauen: rides [{line,sid,sidTo,plan,uid,mid}], swap = Nummer der eben getauschten Fahrt (davor und danach passend nachziehen) */
function recheck(req){
  const o=vonHalt(wide(req.opt),req.from), T=timetable(req.date,req.live), F=req.from, Z=req.to, c=req.cfg, onb=c[2]; for (const p of [F,Z]){ p.node=nearestNode(p.x,p.y); if (!p.area) p.area=N.areas[N.sar[nearestStop(p.x,p.y)]][0]; }
  const issues=[], all=req.rides.map(w=>between(T,req.live,w.sid,w.sidTo,w.plan-5400,w.plan+5400)), need=(x,y)=>{ if (x===y) return 30; const w=walkBetween(x,y); return w.i===undefined?300:o.need.normal(w.i); };
  const pick=req.rides.map((w,i)=>{ const same=all[i].filter(x=>lname(x.line)===lname(w.line)); let h=same.find(x=>x.uid===w.uid&&Math.abs(x.plan-w.plan)<30)||same.filter(x=>Math.abs(x.plan-w.plan)<=150).sort((a,b)=>Math.abs(a.plan-w.plan)-Math.abs(b.plan-w.plan))[0]; if (!h||h.cancel){ issues.push({i,line:w.line,plan:w.plan,why:h?'cancel':'gone'}); return null; } return h; });
  if (req.swap!==undefined&&pick[req.swap]){ const run=i=>all[i].filter(x=>!x.cancel);
    for (let i=req.swap+1;i<pick.length;i++){ if (req.rides[i].mid) break; const p=pick[i-1]; const h=run(i).filter(x=>x.dep>=p.arr+need(p.to,x.from)).sort((a,b)=>a.arr-b.arr)[0]; if (h) pick[i]=h; }
    for (let i=req.swap-1;i>=0;i--){ if (req.rides[i+1].mid) break; const n=pick[i+1]; if (pick[i]&&stufe(o,pick[i].to,n.from,n.dep-pick[i].arr).lv<3) break; // davor bleibt alles, solange der Umstieg zu schaffen ist, notfalls im Sprint
      const h=run(i).filter(x=>x.dep>=(req.now||0)&&x.arr+need(x.to,n.from)<=n.dep).sort((a,b)=>b.dep-a.dep)[0]; if (h) pick[i]=h; }
    issues.splice(0,issues.length,...issues.filter(x=>!pick[x.i])); }
  if (issues.length) return {j:null,issues}; const R=(p,m,b)=>{ const w=reach(p,'walk',o,b); return m==='walk'?[w]:[reach(p,m,o,b),w]; }, A=R(F,c[0]), E=R(Z,c[1],true), sec=(Q,s)=>Math.min(...Q.map(q=>q.sec[s]));
  if (req.fit){ // erstes oder letztes Stück geändert: Bahnen nachziehen, wenn man sonst zu früh losmüsste oder zu spät ankäme
    const run=i=>all[i].filter(x=>!x.cancel), n=pick.length-1;
    if (!req.arriveBy&&pick[0].dep-sec(A,pick[0].from)-60<req.time){ for (let i=0;i<=n;i++){ const p=pick[i-1], h=run(i).filter(x=>x.dep>=(p?p.arr+need(p.to,x.from):req.time+sec(A,x.from)+60)).sort((a,b)=>a.arr-b.arr)[0]; if (!h) return {j:null,issues:[{why:'spaet'}]}; if (!p||pick[i].dep<p.arr+need(p.to,pick[i].from)) pick[i]=h; } }
    if (req.arriveBy&&pick[n].arr+sec(E,pick[n].to)>req.time) for (let i=n;i>=0;i--){ const p=pick[i+1], h=run(i).filter(x=>p?x.arr+need(x.to,p.from)<=p.dep:x.arr+sec(E,x.to)<=req.time).sort((a,b)=>b.dep-a.dep)[0]; if (!h) return {j:null,issues:[{why:'spaet'}]}; if (!p||pick[i].arr+need(pick[i].to,p.from)>p.dep) pick[i]=h; }
  }
  const legs=pick.map((x,i)=>({li:x.li,tr:x.tr,b:x.b,a:x.a,from:x.from,to:x.to,...(req.rides[i].mid?{mid:req.rides[i].mid}:{})}));
  const j=build(T,o,c,'normal',A,E,legs,onb,F,Z,true); if (!j) return {j:null,issues:[{why:'weg'}]};
  planB(T,o,j,c,E); return {j,issues:[]};
}
/* Wann losgehen? Alle sinnvollen Abfahrten mit Bahn und Bus zwischen from und until: [[los, an, Umstiege, Fußweg s]] */
async function profile(req){
  const o=vonHalt(prepare({...req.opt,modes:[]}),req.from), T=timetable(req.date,req.live), F=req.from, Z=req.to; for (const p of [F,Z]) p.node=nearestNode(p.x,p.y);
  const A=[reach(F,'walk',o,false)], E=[reach(Z,'walk',o,true)], need=o.need.normal, seeds=new Float64Array(N.S), P=[]; let t=req.start;
  for (let i=0;i<(req.max||30)&&t<req.until;i++){ if (i%6===5) await pause(); for (let s=0;s<N.S;s++) seeds[s]=A[0].sec[s]<INF?t+A[0].sec[s]+need.first:INF; const res=raptor(T,{seeds,need,egress:s=>E[0].sec[s]}); let next=INF;
    for (const x of res){ const j=build(T,o,['walk','walk'],'normal',A,E,legsOf(T,res,x),undefined,F,Z); if (!j) continue; next=Math.min(next,j.dep); P.push([j.dep,j.arr,Math.max(0,j.legs.filter(l=>l.t==='pt').length-1),j.legs.reduce((a,l)=>a+(l.t==='walk'?l.arr-l.dep:0),0)]); }
    if (next===INF) break; t=Math.max(t,next)+(req.max>99&&t<23.5*3600&&t>5*3600?420:60); }
  P.sort((a,b)=>b[0]-a[0]||a[1]-b[1]); const out=[]; let best=INF; for (const p of P) if (p[1]<best-30&&p[0]<=req.until){ best=p[1]; if (out.length&&out[out.length-1][0]-p[0]<90) out.pop(); out.push(p); } return out.reverse();
}
/* Letzte gute Fahrt der Nacht: danach dauert es deutlich länger oder es klafft eine Lücke. from: ab wann suchen (s) */
async function lastRide(req){
  const night=req.start<4.5*3600, end=(night?4.5:28.5)*3600, base=await profile({...req,start:20*3600,until:21*3600,max:4}), P=await profile({...req,start:req.start,until:end,max:170}); if (!P.length) return null;
  const D=(base.length?base:P).map(p=>p[1]-p[0]).sort((a,b)=>a-b), ref=D[D.length>>1], ok=p=>p[1]-p[0]<=ref+300+Math.min(900,ref*.25); let last=null;
  for (const p of P) if (ok(p)){ if (last&&p[0]-last[0]>2700) break; if (!last&&p[0]-req.start>5400) break; last=p; }
  return {last,all:!!last&&last[0]>end-3600,next:P.find(p=>p[0]>(last?last[0]+60:req.start-1))||null,ref};
}
/* Treffpunkt: Bahnhöfe, die alle etwa gleich schnell mit Bahn und Bus erreichen */
const MEET={essen:['Restaurant','Imbiss'],cafe:['Café','Bäckerei'],bar:['Bar','Club','Biergarten'],park:['Park']};
function meet(req){
  const o=prepare({...req.opt,modes:[]}), T=timetable(req.date,req.live), n=N.stations.length, TT_=req.people.map(p=>{ p.node=nearestNode(p.x,p.y); const w=reach(p,'walk',o,false), seeds=new Float64Array(N.S), best=new Float64Array(n).fill(INF); for (let s=0;s<N.S;s++){ seeds[s]=w.sec[s]<INF?req.time+w.sec[s]+o.need.normal.first:INF; if (w.sec[s]<best[N.sst[s]]) best[N.sst[s]]=w.sec[s]; }
    const res=raptor(T,{seeds,need:o.need.normal,egress:()=>INF,maxK:4}); for (const R of res.R) for (let s=0;s<N.S;s++) if (R.A[s]-req.time<best[N.sst[s]]) best[N.sst[s]]=R.A[s]-req.time; return best; });
  const X=new Map(); for (let s=0;s<N.S;s++) if (N.sk[s]&6&&!X.has(N.sst[s])) X.set(N.sst[s],s);
  let C=[]; for (const [k,s] of X){ const t=TT_.map(b=>b[k]), hi=Math.max(...t), lo=Math.min(...t); if (hi>=INF) continue; C.push({k,s,t,v:(hi+.35*(hi-lo)+.15*t.reduce((a,b)=>a+b,0)/t.length)/60}); }
  C.sort((a,b)=>a.v-b.v); C=C.slice(0,60); const want=PO&&(MEET[req.what]||[...MEET.essen,...MEET.cafe,...MEET.bar]).map(x=>PO.sub.indexOf(x)).filter(i=>i>=0), dx=450/KX, dy=450/KY;
  if (want) for (const c of C){ const x=N.sx[c.s],y=N.sy[c.s],L=[]; for (let i=0;i<PO.x.length;i++) if (Math.abs(PO.x[i]-x)<dx&&Math.abs(PO.y[i]-y)<dy&&want.includes(PO.c[i])&&dist(x,y,PO.x[i],PO.y[i])<450) L.push(i); c.n=L.length; c.names=L.sort((a,b)=>PO.w[b]-PO.w[a]||dist(x,y,PO.x[a],PO.y[a])-dist(x,y,PO.x[b],PO.y[b])).slice(0,3).map(i=>PO.names[i]); c.v-=Math.min(5,Math.log2(1+c.n))*(req.what?1.2:.8); if (req.what&&!c.n) c.v+=60; }
  C.sort((a,b)=>a.v-b.v); const out=[]; for (const c of C){ if (out.length>=6) break; if (out.some(q=>dist(N.sx[q.s],N.sy[q.s],N.sx[c.s],N.sy[c.s])<900)) continue; out.push(c); }
  return out.map(c=>({name:N.stations[c.k],type:'stop',sub:'Haltestelle',x:N.sx[c.s],y:N.sy[c.s],area:N.areas[N.sar[c.s]][0],t:c.t,n:c.n||0,names:c.names||[]}));
}
/* Abfahrten in der Nähe */
function nearby(req){
  const o=prepare(req.opt), T=timetable(req.date,req.live), P=req.pt; P.node=nearestNode(P.x,P.y); o.max={...o.max,walk:900}; const w=reach(P,'walk',o), st=new Map();
  for (let s=0;s<N.S;s++) if (w.sec[s]<900){ const k=N.sst[s], e=st.get(k)||{sec:INF,stops:[],k:0}; e.sec=Math.min(e.sec,w.sec[s]); e.stops.push(s); e.k|=N.sk[s]; st.set(k,e); }
  let L=[...st].sort((a,b)=>(a[1].sec-(a[1].k&6?240:0))-(b[1].sec-(b[1].k&6?240:0))).slice(0,req.n||5);
  return L.map(([k,e])=>{ const deps=[]; for (const s of e.stops) for (let i=0;i<T.at[s].length;i+=2){ const La=T.lanes[T.at[s][i]],q=T.at[s][i+1]; if (q===La.n-1||!(La.fl[q]&1)) continue; La.rows.forEach((r,t)=>{ const d=r[2*q+1]; if (d>=req.now-30&&d<=req.now+4500) deps.push({uid:La.ids[t],line:N.lines[N.pl[La.p]][0],kind:La.kind,head:N.heads[N.ph[La.p]],plat:N.plat[s],dep:d}); }); }
    if (req.live) for (const [uid,x] of req.live.trips) if (x.cancel){ const P=planRow(uid); for (let q=0;q<P.n-1;q++) if (e.stops.includes(P.stops[q])){ const d=P.row[2*q+1]; if (d>=req.now-30&&d<=req.now+4500) deps.push({uid,cancel:true,line:N.lines[N.pl[P.p]][0],kind:N.lines[N.pl[P.p]][1],head:N.heads[N.ph[P.p]],plat:N.plat[P.stops[q]],dep:d}); break; } }
    return {name:N.stations[k],sid:N.stationIds[k],dhs:dhs(e.stops[0]),sec:e.sec,kinds:e.k,deps:deps.sort((a,b)=>a.dep-b.dep)}; }).filter(x=>x.deps.length);
}

/* ---------- Echtzeit zuordnen ---------- */
const lname=s=>String(s||'').toLowerCase().replace(/bus|tram|str|\s/g,'');
const words=s=>new Set(String(s||'').toLowerCase().replace(/\(.*?\)|s\+u|[^a-zäöüß0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>2&&w!=='berlin'));
/* stations: [{id, from, to, deps:[{line,dir,plan,when,cancelled,plat,rem}]}] Zeiten in s seit Mitternacht */
function applyLive(date, stations, prev){
  const T=timetable(date,null), trips=new Map(prev?prev.trips:[]), info=new Map(prev?prev.info:[]), stat={deps:0,hit:0};
  if (!N.dhx){ N.dhx=new Map(); N.dhid.forEach((d,i)=>N.dhx.set('de:'+d,i)); }
  for (const S of stations){
    const own=new Set(); for (let s=0;s<N.S;s++) if (N.stationIds[N.sst[s]]===S.id) own.add(s);
    const all=new Set(own); for (const e of S.deps) if (N.dhx.has(e.dh)) all.add(N.dhx.get(e.dh));      // Live-Dienst liefert auch Nachbarhalte
    const taken=new Set(), done=new Set(), plan=[], cand=[];
    for (const s of all) for (let i=0;i<T.at[s].length;i+=2){ const L=T.lanes[T.at[s][i]],k=T.at[s][i+1]; if(!(L.fl[k]&1)||k===L.n-1) continue; L.rows.forEach((r,ti)=>{ const d=r[2*k+1]; if (d>=S.from-240&&d<=S.to+240) plan.push({uid:L.ids[ti],k,d,own:own.has(s),line:N.lines[N.pl[L.p]][0],kind:L.kind,head:words(N.heads[N.ph[L.p]]+' '+nm(L.stops[L.n-1])),plat:N.plat[s],dh:'de:'+N.dhid[s]}); }); }
    const liveKinds={}, byLine=new Map(); for (const p of plan){ const n=lname(p.line); if(!byLine.has(n)) byLine.set(n,[]); byLine.get(n).push(p); }
    // Sollzeiten weichen ab: der Dienst rundet auf Minuten ab, bei Regionalzügen nennt er teils die Ankunft
    for (const e of S.deps){ const w=words(e.dir); for (const p of byLine.get(lname(e.line))||[]){ const dt=p.d-e.plan, x=e.dh&&e.dh===p.dh; if (x?dt<-60||dt>240:Math.abs(dt-20)>60) continue; let sc=(x?8:0)-Math.abs(dt-20)/30; for (const q of w) if (p.head.has(q)) sc+=2; if (!x&&p.plat&&e.plat&&p.plat===String(e.plat)) sc+=2; if (x||sc>0) cand.push([sc,e,p]); } }
    cand.sort((a,b)=>b[0]-a[0]);
    for (const [,e,b] of cand){ if (done.has(e)||taken.has(b)) continue; done.add(e); taken.add(b);
      const d=e.when==null?null:Math.abs(b.d-e.plan)<60?e.when-e.plan:e.when-b.d, k=liveKinds[b.kind]=liveKinds[b.kind]||[0,0]; k[0]++; if (d!==null||e.cancelled) k[1]++;
      const t=trips.get(b.uid)||{delay:[],cancel:false,off:[]}; t.off=t.off.filter(x=>x!==b.k); if (e.cancelled) t.off.push(b.k); t.cancel=t.off.length>0; // fällt sie an einem Halt aus, gilt sie als ausgefallen (Teilausfall)
      if (d!==null&&!e.cancelled){ t.delay=t.delay.filter(x=>x[0]!==b.k); t.delay.push([b.k,d]); t.delay.sort((x,y)=>x[0]-y[0]); } trips.set(b.uid,t);
      info.set(b.uid,{s:t.cancel?'cancel':d===null?'nodata':'live',delay:d,rem:e.rem||[],line:b.line,plan:b.d,at:S.id}); b.i=info.get(b.uid);
    }
    stat.deps+=S.deps.length; stat.hit+=done.size;
    // Auffälligkeiten: fehlt in der Live-Liste / hat als einzige keine Live-Daten
    if (!S.partial) for (const p of plan){ const k=liveKinds[p.kind]; if (p.i&&p.i.s==='nodata') p.i.odd=!!k&&k[0]>=3&&k[1]/k[0]>=.5; else if (S.src!=='BVG'&&p.own&&!taken.has(p)&&!info.has(p.uid)&&k&&k[0]>=2&&!T.approx&&p.d>S.from+120&&p.d<S.to-240) info.set(p.uid,{s:'missing',odd:true,line:p.line,plan:p.d,at:S.id,rem:[]}); }
  }
  return {v:(prev?prev.v:0)+1,trips,info,stat};
}

/* ---------- Suche nach Adressen, Halten, Orten ---------- */
const norm=s=>s.toLowerCase().replace(/ß/g,'ss').replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/[éè]/g,'e').replace(/str\.?(?=\s|$|\d)/g,'strasse').replace(/[^a-z0-9]+/g,' ').trim();
let SI=[], SP=[]; function loadPlaces(buf){ PO=unpack(buf); SP=PO.names.map((s,i)=>({k:'p',n:norm(s),i,w:PO.w[i]})); return SP.length; }
const LINIEN=new Map(), RANG={S:0,U:1,R:2,T:3,F:4,B:5}; // Name der Haltestelle → Linien
const linien=n=>{ let L=[...(LINIEN.get(n)||[])].sort((a,b)=>RANG[a[1]]-RANG[b[1]]||a[0].localeCompare(b[0],'de',{numeric:true})); const bahn=L.filter(l=>RANG[l[1]]<3); if (bahn.length) L=bahn; return L.length?L.slice(0,7).map(l=>l[0]).join(', ')+(L.length>7?' …':''):'Haltestelle'; };
function buildSearch(){
  SI=[]; const seen=new Map();
  AD.street.forEach((s,i)=>SI.push({k:'a',n:norm(s),i}));
  LINIEN.clear(); for (let p=0;p<N.pn.length;p++){ const [ln,kind]=N.lines[N.pl[p]]; for (let k=0;k<N.pn[p];k++){ const n=N.stations[N.sst[N.ps[N.po[p]+k]]]; let m=LINIEN.get(n); if (!m) LINIEN.set(n,m=new Map()); m.set(ln,kind); } }
  const cx=new Map(); for (let s=0;s<N.S;s++){ const t=N.sst[s]; let c=cx.get(t); if(!c)cx.set(t,c=[0,0,0,0,s]); c[0]+=N.sx[s];c[1]+=N.sy[s];c[2]++;c[3]|=N.sk[s]; }
  N.stations.forEach((s,i)=>{ const c=cx.get(i), n=norm(s.replace(/^S\+U |^[SU] /,'').replace(/ Bhf$/,'')); if (seen.has(n+c[3])) return; seen.set(n+c[3],1); SI.push({k:'s',n,i,x:c[0]/c[2],y:c[1]/c[2],kinds:c[3],stop:c[4]}); });
}
const SOFT={}; for (const g of ['aeiouy','bpvwf','dt','gkcq','szx','mn']) for (const a of g) for (const b of g) SOFT[a+b]=.45;
/* Editierabstand mit weichen Ersetzungen (Hör-/Diktierfehler); pre: Suchtext darf Anfang des Namens sein */
let e0=new Float32Array(80),e1=new Float32Array(80);
function edit(a,b,pre,max){ const n=Math.min(b.length,78); for(let j=0;j<=n;j++)e0[j]=j*.9;
  for (let i=1;i<=a.length;i++){ e1[0]=i*.9; let m=e1[0]; const c=a[i-1]; for (let j=1;j<=n;j++){ const d=b[j-1], s=c===d?0:SOFT[c+d]||1; let v=e0[j-1]+s; if(e0[j]+.9<v)v=e0[j]+.9; if(e1[j-1]+.9<v)v=e1[j-1]+.9; e1[j]=v; if(v<m)m=v; } if(m>max) return 99; const t=e0;e0=e1;e1=t; }
  if (!pre) return e0[n]; let m=99; for(let j=0;j<=n;j++) if(e0[j]+(n-j)*.02<m)m=e0[j]+(n-j)*.02; return m; }
const PA=i=>{ PO.ar=PO.ar||new Map(); let a=PO.ar.get(i); if (a===undefined) PO.ar.set(i,a=PO.areas[PO.a[i]]); return a; };
function suggest(q,near){
  const parts=q.split(/,| in (?=[A-ZÄÖÜ])/), zip=(q.match(/\b1\d{4}\b/)||[])[0], rest=norm(parts.slice(1).join(' ')); let main=parts[0].replace(/\b\d{5}\b.*/,'').trim();
  let hn=null; const h=main.match(/^(.*?\D)\s*(\d+\s?[a-zA-Z]?)$/); if (h&&!/^str(aße|asse|\.)? des$/i.test(h[1].trim())){ hn=h[2].replace(/\s/g,'').toLowerCase(); main=h[1]; }
  const a=norm(main.replace(/^\s*(S\+U|S-Bahnhof|U-Bahnhof|S-Bhf|U-Bhf|Bahnhof|[SU](?=\s))\s*/i,'')), isSt=/^\s*(S\+U|S-B|U-B|Bahnhof|[SU]\s)/i.test(main); if (a.length<2) return [];
  const R=[], max=Math.max(1,a.length*.27); let hits=0; for (const e of SI) if (e.n.startsWith(a)||e.n.includes(' '+a)) hits++;
  for (const e of SI){ let s;
    if (e.n===a) s=0; else if (e.n.startsWith(a)) s=.25+(e.n.length-a.length)*.01; else { const p=e.n.indexOf(' '+a); if (p>=0) s=.7+(e.n.length-a.length)*.01; else { if (a.length<4||hits>5) continue; const d=edit(a,e.n,true,max); if (d>max) continue; s=.9+d; } }
    if (e.k==='s') s-=(e.kinds&7?.6:.05)+(isSt?.6:0)-(hn?1.2:0); else if (e.k==='a'){ if (isSt) s+=.6; if (zip) s+=AD.zip[e.i]===zip?-.8:.5; const ar=AD.areas[AD.area[e.i]]; if (!ar[1]) s+=.4; if (rest&&rest.split(' ').some(w=>w.length>3&&w!=='berlin'&&norm(ar[0]).includes(w))) s-=.6; }
    R.push([s,e]); }
  // Orte: alle Wörter müssen vorkommen (auch im Ortsteil), Vertipper nur bei bekannten Zielen
  const full=norm(q.replace(/\b1\d{4}\b/,'')), T=full.split(' ').filter(Boolean), rel=(i,s)=>near?s+Math.min(.4,dist(near.x,near.y,PO.x[i],PO.y[i])/20000):s, best=R.length?Math.min(...R.map(x=>x[0])):9; let ph=0;
  if (T.length&&!isSt) for (const e of SP){ let s; const n=' '+e.n; if (e.n===full) s=-.1; else if (e.n.startsWith(full)) s=.2+(e.n.length-full.length)*.012; else if (n.includes(' '+full)) s=.55+(e.n.length-full.length)*.012; else if (T.length>1&&T.every(t=>n.includes(' '+t))) s=.6+(e.n.length-full.length)*.012; else if (T.length>1&&n.includes(' '+T[0])&&T.every(t=>n.includes(' '+t)||t.length>3&&norm(PA(e.i)).includes(t))) s=.7+(e.n.length-T[0].length)*.012; else continue;
    ph++; R.push([rel(e.i,s+[.95,.55,.3,0][e.w]),e]); }
  if (!ph&&best>.9&&full.length>4&&!isSt) for (const e of SP) if (e.w>1){ const m=Math.max(1,full.length*.25), d=edit(full,e.n,true,m); if (d<=m) R.push([rel(e.i,1+d+(e.w<3?.3:0)),e]); }
  R.sort((x,y)=>x[0]-y[0]||x[1].n.length-y[1].n.length); const out=[], dup=[];
  for (const [,e] of R.slice(0,40).filter(x=>x[0]<R[0][0]+1.1)){ if (out.length>=8) break;
    if (e.k==='p'){ if (dup.some(d=>d.n===e.n&&dist(PO.x[d.i],PO.y[d.i],PO.x[e.i],PO.y[e.i])<450)) continue; dup.push(e); }
    if (e.k==='s'&&out.some(x=>x.type==='stop'&&x.name===N.stations[e.i]&&dist(x.x,x.y,e.x,e.y)<700)) continue;
    if (e.k==='s') out.push({type:'stop',name:N.stations[e.i],sub:linien(N.stations[e.i])+' · '+N.areas[N.sar[e.stop]][0],kinds:KIND.filter((_,i)=>e.kinds>>i&1).join(''),x:e.x,y:e.y,area:N.areas[N.sar[e.stop]][0]});
    else if (e.k==='p') out.push({type:'poi',name:PO.names[e.i],sub:PO.sub[PO.c[e.i]]+' · '+PA(e.i),area:PA(e.i),x:PO.x[e.i],y:PO.y[e.i]});
    else { const i=e.i,o=AD.o[i],nums=AD.num[i].split(','); let k=hn?nums.indexOf(hn):-1, ex=k>=0; if (k<0&&hn){ let bd=INF; nums.forEach((z,j)=>{const d=Math.abs(parseInt(z)-parseInt(hn));if(d<bd){bd=d;k=j;}}); } if (k<0) k=nums.length>>1;
      out.push({type:'addr',name:AD.street[i]+(hn?' '+(ex?hn:nums[k]):''),sub:`${AD.zip[i]} ${AD.areas[AD.area[i]][0]}`+(hn&&!ex?` · Nr. ${hn} unbekannt, nächste genommen`:hn?'':' · Hausnummer ergänzen'),x:AD.x[o+k],y:AD.y[o+k],area:AD.areas[AD.area[i]][0],part:!hn}); } }
  return out;
}
function mapData(){ // Hintergrundkarte: Wasser, Grün, Hauptstraßen, Bahn
  const seg=[]; for (let i=0;i<G.el.length;i++) if (G.ec[i]>=5) seg.push(G.nx[G.a[i]],G.ny[G.a[i]],G.nx[G.b[i]],G.ny[G.b[i]]);
  const small=[]; for (let i=0;i<G.el.length;i++) if (G.ec[i]===4) small.push(G.nx[G.a[i]],G.ny[G.a[i]],G.nx[G.b[i]],G.ny[G.b[i]]);
  return {wn:G.wn.slice(),wx:G.wx.slice(),wy:G.wy.slice(),gn:G.gn.slice(),gx:G.gx.slice(),gy:G.gy.slice(),seg:new Uint16Array(seg),small:new Uint16Array(small)};
}
function locate(la,lo){ const x=qx(lo),y=qy(la); if (x<0||y<0||x>65535||y>65535) return null; return {type:'geo',name:'Mein Standort',sub:'',x,y,area:N.areas[N.sar[nearestStop(x,y)]][0]}; }

const API={load,loadPlaces,lastRide,meet,ends,profile,around,recheck,nearby,setZones,search,suggest,applyLive,guide,retime,boardable,mapData,locate};
if (typeof module!=='undefined'&&module.exports) module.exports={...API,_:{lon,lat,get N(){return N},timetable,serviceDay,dayType,easter,provider,open,spotAt}};
else { let LIVE=null; onmessage=async e=>{ const {id,fn,args}=e.data; try { let r;
    if (['search','guide','retime','boardable','around','recheck','nearby','profile','lastRide','meet'].includes(fn)) r=await API[fn]({...args[0],live:LIVE&&LIVE.date===args[0].date?LIVE:null});
    else if (fn==='applyLive'){ LIVE={...applyLive(args[0],args[1],LIVE&&LIVE.date===args[0]?LIVE:null),date:args[0]}; r={info:[...LIVE.info]}; }
    else if (fn==='resetLive'){ LIVE=null; r=1; }
    else r=API[fn](...args); postMessage({id,r}); } catch(x){ postMessage({id,err:String(x&&x.stack||x)}); } }; }
