"""Overture (OSM) -> Straßengraph, Adressen, Kartenhintergrund.  Aufruf: build_graph.py <overture-ordner> <ausgabe> <cache>"""
import sys,collections,numpy as np,pyarrow.parquet as pq,struct,pickle,re
sys.path.insert(0,__file__.rsplit('/',1)[0]); from common import *
OV,OUT,CACHE=sys.argv[1:4]
def wkb(b):
    e='<' if b[0] else '>'; t=struct.unpack_from(e+'I',b,1)[0]&0xff; o=5
    def ring(o):
        n=struct.unpack_from(e+'I',b,o)[0]; return np.frombuffer(b,e+'f8',2*n,o+4).reshape(-1,2),o+4+16*n
    if t==1: return [np.frombuffer(b,e+'f8',2,5).reshape(1,2)]
    if t==2: return [ring(5)[0]]
    if t==3: return [ring(9)[0]]
    if t in(5,6):
        n=struct.unpack_from(e+'I',b,5)[0];o=9;res=[]
        for _ in range(n):
            o+=5
            if t==5: r,o=ring(o); res.append(r)
            else:
                k=struct.unpack_from(e+'I',b,o)[0];o+=4
                for i in range(k):
                    r,o=ring(o)
                    if i==0: res.append(r)
        return res
    return []
def dp(P,tol):
    """Douglas-Peucker in Metern, liefert Indizes."""
    keep={0,len(P)-1};st=[(0,len(P)-1)]
    while st:
        a,b=st.pop()
        if b-a<2: continue
        d=P[b]-P[a];L=np.hypot(*d);v=P[a+1:b]-P[a]
        h=np.hypot(v[:,0],v[:,1]) if L<1e-6 else np.abs(v[:,0]*d[1]-v[:,1]*d[0])/L
        i=int(h.argmax())
        if h[i]>tol: k=a+1+i;keep.add(k);st+=[(a,k),(k,b)]
    return sorted(keep)
# --- Straßen: Klasse 0 Treppe, 1 Fußweg, 2 Weg/Radweg, 3 Service, 4 Nebenstraße, 5 Hauptstraße, 6 Autobahn
C={'steps':0,'footway':1,'pedestrian':1,'path':2,'cycleway':2,'track':2,'bridleway':2,'service':3,'unknown':3,'residential':4,'living_street':4,
   'unclassified':4,'tertiary':5,'secondary':5,'primary':5,'trunk':5,'motorway':6}
t=pq.read_table(f'{OV}/seg.parquet')
geo,cl,sc,con=[t[c].to_pylist() for c in('geometry','class','subclass','connectors')]
SC=np.array([MX,MY]); nid={};N=[];E=[];dropped=[]
def node(key,p):
    if key not in nid: nid[key]=len(N);N.append(p)
    return nid[key]
skip={'sidewalk','driveway','parking_aisle','crosswalk'}
for g,c,s,k in zip(geo,cl,sc,con):
    if s in skip: continue
    P=wkb(g)[0]*SC; L=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]
    if L[-1]<=0: continue
    ks=sorted(k,key=lambda q:q['at']); prev=None
    for a in ks:
        d=a['at']*L[-1]; p=np.array([np.interp(d,L,P[:,0]),np.interp(d,L,P[:,1])]); n=node(a['connector_id'],p)
        if prev and prev[1]!=n:
            m=(L>prev[0]+.5)&(L<d-.5); Q=np.vstack([N[prev[1]],P[m],p]); I=dp(Q,7); last=prev[1]
            for j in I[1:]:
                if j==I[-1]: v=n
                else: v=len(N);N.append(Q[j])
                E.append((last,v,max(1,np.hypot(*np.diff(Q[(I[I.index(j)-1]):j+1],axis=0).T).sum()),C.get(c,3))); last=v
        prev=(d,n)
N=np.array(N);print('Knoten',len(N),'Kanten',len(E))
# --- lose Enden (Gehwege wurden weggelassen) an nächste Straße knüpfen
deg=collections.Counter()
for a,b,_,_ in E: deg[a]+=1;deg[b]+=1
grid=collections.defaultdict(list)
for i,p in enumerate(N): grid[int(p[0]//35),int(p[1]//35)].append(i)
adj=collections.defaultdict(set)
for a,b,_,_ in E: adj[a].add(b);adj[b].add(a)
add=0
for i in range(len(N)):
    if deg[i]!=1: continue
    x,y=int(N[i][0]//35),int(N[i][1]//35); best=None
    near={i}|adj[i]
    for u in adj[i]: near|=adj[u]
    for dx in(-1,0,1):
        for dy in(-1,0,1):
            for j in grid.get((x+dx,y+dy),()):
                if j in near: continue
                d=np.hypot(*(N[i]-N[j]))
                if d<30 and(best is None or d<best[0]): best=(d,j)
    if best: E.append((i,best[1],max(1,best[0]*1.2),1));add+=1
print('Anschlüsse ergänzt',add)
# --- größte Komponente (ohne Autobahn), dann Grad-2-Knoten auf fast geraden Strecken entfernen
def comp(E,n):
    p=list(range(n))
    def f(x):
        while p[x]!=x:p[x]=p[p[x]];x=p[x]
        return x
    for a,b,_,c in E:
        if c<6:p[f(a)]=f(b)
    r=np.array([f(i) for i in range(n)]); return r==collections.Counter(r.tolist()).most_common(1)[0][0]
ok=comp(E,len(N)); E=[e for e in E if ok[e[0]] and ok[e[1]] or e[3]==6]
G=collections.defaultdict(dict)
def put(a,b,l,c):
    if a==b:return
    o=G[a].get(b)
    if o is None or l<o[0]: G[a][b]=(l,c);G[b][a]=(l,c)
for a,b,l,c in E: put(a,b,l,c)
rm=0
for i in list(G):
    if len(G[i])!=2: continue
    (a,(la,ca)),(b,(lb,cb))=G[i].items()
    if ca!=cb or b in G[a] or la+lb>1500: continue
    d=N[b]-N[a];L=np.hypot(*d);v=N[i]-N[a]
    if L<1 or abs(v[0]*d[1]-v[1]*d[0])/L>7: continue
    del G[a][i],G[b][i],G[i];put(a,b,la+lb,ca);rm+=1
# Sackgassen-Service kürzen ist unnötig; Knoten räumlich sortieren (bessere Kompression)
ids=[i for i in G if G[i]]; P=N[ids]; gx=((P[:,0]-X0*MX)//400).astype(int); gy=((P[:,1]-Y0*MY)//400).astype(int)
o=np.lexsort((P[:,0],gy,gx)); ids=[ids[i] for i in o]; new={k:i for i,k in enumerate(ids)}; P=N[ids]
ED=sorted((min(new[a],new[b]),max(new[a],new[b]),l,c) for a in G for b,(l,c) in G[a].items() if a<b)
A=np.array([(a,b) for a,b,_,_ in ED]);print('final Knoten',len(ids),'Kanten',len(ED))
nx,ny=q(P[:,0]/MX,P[:,1]/MY)
# --- Karte: Wasser und Grün
polys={'w':[], 'g':[]}; 
def addp(kind,g,area,tol):
    for r in wkb(g):
        R=r*SC
        if len(R)<4: 
            continue
        ar=abs(np.dot(R[:-1,0]-R[0,0],R[1:,1]-R[0,1])-np.dot(R[1:,0]-R[0,0],R[:-1,1]-R[0,1]))/2
        if ar<area: continue
        half=len(R)//2; I=sorted(set(dp(R[:half+1],tol))|{half+j for j in dp(R[half:],tol)}); polys[kind].append(R[I])
t=pq.read_table(f'{OV}/water.parquet').to_pydict()
for g,s in zip(t['geometry'],t['subtype']):
    if s not in('human_made','stream') and (g[1] if g[0] else g[4]) in(3,6): addp('w',g,8000,12)
t=pq.read_table(f'{OV}/land.parquet').to_pydict()
for g,s,c in zip(t['geometry'],t['subtype'],t['class']):
    if s in('park','protected') or c in('forest','cemetery','allotments','airfield'): addp('g',g,40000,25)
def flat(ps):
    if not ps: return [np.zeros(0,np.uint16)]*3
    n=np.array([len(p) for p in ps],np.uint16);Q=np.vstack(ps);return [n,*q(Q[:,0]/MX,Q[:,1]/MY)]
w,g=flat(polys['w']),flat(polys['g']);print('Wasser',len(w[0]),'Grün',len(g[0]))
pack(f'{OUT}/graph.bin',{'bbox':[X0,Y0,X1,Y1],'n':len(ids)},dict(nx=nx,ny=ny,ea=np.diff(A[:,0],prepend=0).astype(np.uint16),eb=(A[:,1]-A[:,0]).astype(np.uint32),
  el=np.array([min(65535,round(e[2])) for e in ED],np.uint16),ec=np.array([e[3] for e in ED],np.uint8),wn=w[0],wx=w[1],wy=w[2],gn=g[0],gx=g[1],gy=g[2]))
# --- Adressen
t=pq.read_table(f'{OV}/addr.parquet').to_pydict(); S=collections.defaultdict(dict); APT=[];AO=[];areas={}
for ge,n,s,z,l in zip(t['geometry'],t['number'],t['street'],t['postcode'],t['address_levels']):
    if not s or not n or not l or len(l)<2: continue
    p=wkb(ge)[0][0]
    if not(X0<p[0]<X1 and Y0<p[1]<Y1): continue
    ar=(l[1]['value'] or '',1 if l[0]['value']=='BE' else 0); ai=areas.setdefault(ar,len(areas))
    S[s,z or '',ai].setdefault(re.sub(r'\s','',n).lower(),p); APT.append(p);AO.append(ai)
keys=sorted(S); num=[];pts=[];cnt=[]
for k in keys:
    it=sorted(S[k].items(),key=lambda x:(int(re.match(r'\d*',x[0])[0] or 0),x[0])); num.append(','.join(a.replace(',','/') for a,_ in it)); pts+=[p for _,p in it];cnt.append(len(it))
pts=np.array(pts);ax,ay=q(pts[:,0],pts[:,1]);print('Straßen',len(keys),'Adressen',len(pts))
pack(f'{OUT}/addr.bin',{'areas':[list(a) for a in areas],'street':[k[0] for k in keys],'zip':[k[1] for k in keys],'num':num},
  dict(area=np.array([k[2] for k in keys],np.uint16),cnt=np.array(cnt,np.uint16),x=ax,y=ay))
pickle.dump(dict(P=P,E=ED,areas=list(areas),AP=np.array(APT)*SC,AO=np.array(AO)),open(CACHE,'wb'))
