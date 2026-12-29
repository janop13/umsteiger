"""VBB-GTFS -> kompaktes Fahrplannetz.  Aufruf: build_net.py <gtfs-ordner> <ausgabe> <cache aus build_graph> [YYYY-MM-DD heute]"""
import sys,csv,collections,datetime as D,heapq,pickle,numpy as np
from scipy.spatial import cKDTree
sys.path.insert(0,__file__.rsplit('/',1)[0]); from common import *
GT,OUT,CACHE=sys.argv[1:4]; today=D.date.fromisoformat(sys.argv[4]) if len(sys.argv)>4 else D.date.today()
WALK,RUN=1.35,3.0            # m/s
R=lambda f:csv.reader(open(f'{GT}/{f}',encoding='utf-8-sig',newline=''))
def DR(f):
    r=R(f);h=next(r)
    for x in r: yield dict(zip(h,x))
# --- Kalender
pd=lambda s:D.date(int(s[:4]),int(s[4:6]),int(s[6:]))
cal=[(r['service_id'],[int(r[k]) for k in('monday','tuesday','wednesday','thursday','friday','saturday','sunday')],pd(r['start_date']),pd(r['end_date'])) for r in DR('calendar.txt')]
f0,f1=min(c[2] for c in cal),max(c[3] for c in cal)
cur=f0<=today<=f1
d0,d1=(max(f0,today-D.timedelta(1)),min(f1,today+D.timedelta(40))) if cur else (f1-D.timedelta(13),f1)
days=[d0+D.timedelta(i) for i in range((d1-d0).days+1)]; di={d.strftime('%Y%m%d'):i for i,d in enumerate(days)}
act=collections.defaultdict(set)
for s,w,a,b in cal: act[s]={i for i,d in enumerate(days) if a<=d<=b and w[d.weekday()]}
for r in DR('calendar_dates.txt'):
    i=di.get(r['date'])
    if i is not None: (act[r['service_id']].add if r['exception_type']=='1' else act[r['service_id']].discard)(i)
print('Fenster',d0,d1,'aktuell' if cur else 'ABGELAUFEN – letzte 14 Tage als Muster')
masks={};smap={s:masks.setdefault(tuple(sorted(v)),len(masks)) for s,v in act.items() if v}
# --- Stopps, Linien, Fahrten
st={r['stop_id']:r for r in DR('stops.txt')}
inb={k for k,r in st.items() if r['stop_lat'] and X0<float(r['stop_lon'])<X1 and Y0<float(r['stop_lat'])<Y1}
KIND={'100':'R','106':'R','109':'S','400':'U','900':'T','700':'B','3':'B','1000':'F'}
rt={r['route_id']:(r['route_short_name'],KIND.get(r['route_type'],'B')) for r in DR('routes.txt')}
trip={r['trip_id']:(rt[r['route_id']],r['trip_headsign'],smap[r['service_id']]) for r in DR('trips.txt') if r['service_id'] in smap}
pat=collections.defaultdict(list)
def sec(t): h,m,s=t.split(':');return int(h)*3600+int(m)*60+int(s)
def flush(t,rows):
    if t not in trip: return
    rows=[r for r in sorted(rows) if r[1] in inb]
    if len(rows)<2: return
    rr,hs,sv=trip[t]; t0=rows[0][5]
    pat[rr,hs,tuple(r[1] for r in rows),tuple((r[2]!='1')*1+(r[3]!='1')*2 for r in rows)].append((t0,sv,tuple(x for r in rows for x in(r[4]-t0,r[5]-t0))))
last=None;buf=[];g=R('stop_times.txt');next(g)
for r in g:
    if r[0]!=last:
        if buf: flush(last,buf)
        last=r[0];buf=[]
    if r[1] in inb: buf.append((int(r[2]),r[1],r[3],r[4],sec(r[6]),sec(r[7])))
flush(last,buf)
used=sorted({s for k in pat for s in k[2]}); sid={s:i for i,s in enumerate(used)}
print('Halte',len(used),'Muster',len(pat),'Fahrten',sum(map(len,pat.values())))
# --- Bahnhofs-Wege (Normal-/Sprintsekunden)
FP={1:WALK/RUN,2:.6,3:.8,4:.6,5:1,6:1,7:1}; PW=collections.defaultdict(list)
for r in DR('pathways.txt'):
    a,b=r['from_stop_id'],r['to_stop_id']
    if a in inb and b in inb and r['traversal_time']:
        t=float(r['traversal_time']);m=int(r['pathway_mode']); t=t+20 if m==5 else t
        PW[a].append((b,t,t*FP[m]))
        if r['is_bidirectional']=='1': PW[b].append((a,t,t*FP[m]))
lt={k:st[k]['location_type'] for k in inb}
def inside(src,wi,via=None): # via: letzter Punkt, der noch auf dem Bahnsteig src liegt (Treppe, Aufzug)
    d={src:0};h=[(0,src)]
    while h:
        x,u=heapq.heappop(h)
        if x>d[u] or x>900: continue
        if u!=src and lt[u]=='2': continue            # Ausgang = Straße, nicht hindurch
        for e in PW.get(u,()):
            y=x+e[wi]
            if y<d.get(e[0],1e9):
                d[e[0]]=y;heapq.heappush(h,(y,e[0]))
                if via is not None: via[e[0]]=e[0] if u==src or via.get(u)==u and onplat(src,e[0]) else via[u]
    return d
C=pickle.load(open(CACHE,'rb'));P=C['P'];adj=[[] for _ in P]
for a,b,l,c in C['E']:
    if c<6: adj[a].append((b,l,c));adj[b].append((a,l,c))
road=np.array([i for i in range(len(P)) if adj[i]]);T=cKDTree(P[road])
xy=lambda s:np.array([float(st[s]['stop_lon'])*MX,float(st[s]['stop_lat'])*MY])
kinds=collections.defaultdict(set)
for (rr,_,seq,_) in pat:
    for s in seq: kinds[s].add(rr[1])
import json,math
PLAT=[(a*MX,b*MY,c*MX,d*MY) for a,b,c,d in json.load(open(__file__.rsplit('/',1)[0]+'/bahnsteige.json'))]; AX={}
def axis(s): # Bahnsteig-Umriss zum Gleis: Mitte, Richtung, halbe Länge
    if s not in AX:
        x,y=xy(s); best=None
        for a,b,c,d in PLAT:
            if abs(a-x)>420 or abs(b-y)>420: continue
            L=math.hypot(c-a,d-b); u,v=(c-a)/L,(d-b)/L; t=(x-a)*u+(y-b)*v; o=abs((y-b)*u-(x-a)*v)
            if -30<t<L+30 and o<14 and (best is None or o<best[0]): best=(o,(a+c)/2,(b+d)/2,u,v,L/2)
        AX[s]=best and best[1:]
    return AX[s]
def onplat(s,e,lvl=True):
    A=axis(s)
    if not A: return False
    x,y=xy(e); t=(x-A[0])*A[2]+(y-A[1])*A[3]; o=abs((y-A[1])*A[2]-(x-A[0])*A[3]); return (not lvl or st[e]['level_id']==st[s]['level_id']) and abs(t)<A[4]+15 and o<20
def spot(s,e): # Lage auf dem Bahnsteig als Vektor in Fahrtachse, 100 = Bahnsteigende; (0,0) = unbekannt
    A=axis(s) if kinds[s]&{'S','U','R'} else None
    if not A or e is None or e==s or not onplat(s,e,False): return (0,0)
    x,y=xy(e); f=max(-1,min(1,((x-A[0])*A[2]+(y-A[1])*A[3])/A[4])); f=f if abs(f)>.02 else .02
    return (int(round(128+100*f*A[2])),int(round(128+100*f*A[3])))
links=[];tr=[];nopw=0;at=collections.defaultdict(list)
for s in used:
    via={};a,b=inside(s,1,via),inside(s,2); L=[]
    for e in a:
        if e!=s and lt[e]=='2':
            d,j=T.query(xy(e)); L.append((int(road[j]),a[e]+d/WALK,b[e]+d/RUN,spot(s,via.get(e))))
        elif e in sid and e!=s: tr.append((sid[s],sid[e],a[e],b[e],*spot(s,via.get(e))))
    if not L:
        d,j=T.query(xy(s)); x=0
        if kinds[s]&{'S','U','R'}: x=45;nopw+=1
        L=[(int(road[j]),x+d/WALK,x*.6+d/RUN,(0,0))]
    best={}
    for n,u,v,w in L:
        if n not in best or u<best[n][0]: best[n]=(u,v,w)
    L=sorted((u,n,v,w) for n,(u,v,w) in best.items())[:6]
    for u,n,v,w in L: links.append((sid[s],n,u,v,*w));at[n].append((sid[s],u,v))
print('Bahnsteige ohne VBB-Wegedaten',nopw,'Zugänge',len(links),'Wege im Bahnhof',len(tr))
ins={(x[0],x[1]) for x in tr}; by=collections.defaultdict(list)
for s,n,u,v,w,z in links: by[s].append((n,u,v,(w,z)))
MAXD=480
for s in range(len(used)):
    d={};h=[]
    for n,u,v,w in by[s]:
        if u*WALK<d.get(n,(1e9,))[0]: d[n]=(u*WALK,v*RUN,w);heapq.heappush(h,(u*WALK,v*RUN,n))
    res={}
    while h:
        x,z,u=heapq.heappop(h)
        if x>d[u][0]: continue
        for t,a,b in at.get(u,()):
            y=x/WALK+a
            if t!=s and y<480 and y<res.get(t,(1e9,))[0]: res[t]=(y,z/RUN+b,d[u][2])
        for n,l,c in adj[u]:
            y=x+l*(1.6 if c==0 else 1)
            if y<MAXD+200 and y<d.get(n,(1e9,))[0]: d[n]=(y,z+l*(1.6 if c==0 else 1),d[u][2]);heapq.heappush(h,(y,z+l*(1.6 if c==0 else 1),n))
    for t,(a,b,w) in res.items():
        if (s,t) not in ins: tr.append((s,t,a,b,*w))
tr.sort(); print('Umstiege gesamt',len(tr))
# --- Ausgabe
station={};SN=[];SI=[];stat=[];plat=[]
def stn(s):
    p=st[s]['parent_station'] or s; h=p.split(':')
    return h[2] if len(h)>2 else p
for s in used:
    k=stn(s)
    if k not in station: station[k]=len(SN);SN.append(st[s]['stop_name'].replace(' (Berlin)',''));SI.append(k)
    stat.append(station[k]);plat.append(st[s]['platform_code'])
AT=cKDTree(C['AP']);_,ai=AT.query(np.array([xy(s) for s in used]));areas=C['areas'];KB={k:1<<i for i,k in enumerate('RSUTBF')}
lines={};heads={};sets={};pl=[];ph=[];pn=[];ps=[];pf=[];pc=[];pp=[];prof=[];ts=[];tv=[];tp=[]
for (rr,hs,seq,fl),v in sorted(pat.items(),key=lambda x:(x[0][0],x[0][1],x[0][2])):
    pl.append(lines.setdefault(rr,len(lines)));ph.append(heads.setdefault(hs.replace(' (Berlin)',''),len(heads)));pn.append(len(seq));ps+=[sid[s] for s in seq];pf+=fl
    pr={}
    v=sorted(set(v)); pc.append(len(v)); q0=0
    for t0,sv,p in v: ts.append(t0//6-q0);q0=t0//6;tv.append(sv);tp.append(pr.setdefault(p,len(pr)))
    pp.append(len(pr))
    for p in pr:
        x=0
        for k in p: prof.append(min(65535,max(0,(k-x)//6)));x=k
xs=np.array([xy(s) for s in used]);sx,sy=q(xs[:,0]/MX,xs[:,1]/MY); tr=np.array(tr);links=np.array(links)
u16=lambda a:np.array(a,np.uint16)
pack(f'{OUT}/net.bin',{'built':str(today),'from':str(d0),'to':str(d1),'expired':not cur,'services':[list(m) for m in masks],'stations':SN,'stationIds':SI,'plat':plat,'dhid':[s.replace('de:','',1) for s in used],
  'lines':[list(l) for l in lines],'heads':list(heads),'areas':[list(a) for a in areas]},
 dict(sx=sx,sy=sy,sst=u16(stat),sar=u16([C['AO'][i] for i in ai]),sk=np.array([sum(KB[k] for k in kinds[s]) for s in used],np.uint8),
  pl=u16(pl),ph=u16(ph),pn=np.array(pn,np.uint8 if max(pn)<256 else np.uint16),ps=u16(ps),pf=np.array(pf,np.uint8),pc=u16(pc),pp=u16(pp),prof=u16(prof),
  ts=u16(ts),tv=u16(tv),tp=u16(tp),
  tn=u16(np.bincount(tr[:,0].astype(int),minlength=len(used))),tt=u16(tr[:,1]),ta=u16(tr[:,2].round()),tb=u16(tr[:,3].round()),
  ln=np.array(np.bincount(links[:,0].astype(int),minlength=len(used)),np.uint8),lk=links[:,1].astype(np.uint32),la=u16(links[:,2].round()),lb=u16(links[:,3].round()),
  tx=tr[:,4].astype(np.uint8),ty=tr[:,5].astype(np.uint8),lx=links[:,4].astype(np.uint8),ly=links[:,5].astype(np.uint8)))
R3=[i for i,s in enumerate(used) if kinds[s]&{'S','U','R'}];print('Bahnsteige mit Umriss',sum(1 for i in R3 if axis(used[i])),'von',len(R3),'| Wege mit Position',int((tr[:,4]>0).sum()),'Ausgänge',int((links[:,4]>0).sum()),'von',sum(1 for l in links if kinds[used[int(l[0])]]&{'S','U'}))
for a,b in(('de:11000:900001201::1','de:11000:900001201:1:50'),('de:11000:900001201::2','de:11000:900001201:1:51')):
    print('U9->Ring Westhafen',[(round(x[2]),round(x[3])) for x in tr if x[0]==sid.get(a) and x[1]==sid.get(b)])
