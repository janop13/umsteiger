"""Bahnsteig-Achsen aus OpenStreetMap (über Overture) -> build/bahnsteige.json.  Aufruf: build_platforms.py <ov-ordner> <ausgabe>"""
import sys,struct,json,math,pyarrow.parquet as pq
sys.path.insert(0,__file__.rsplit('/',1)[0]); from common import *
def ring(b):
    o='<' if b[0] else '>'; t=struct.unpack(o+'I',b[1:5])[0]&0xff
    if t not in (2,3): return []
    p=5 if t==2 else 9; n=struct.unpack(o+'I',b[p:p+4])[0]; v=struct.unpack(o+f'{2*n}d',b[p+4:p+4+16*n]); return list(zip(v[::2],v[1::2]))
out=[]; m=lambda p,r:math.hypot((p[0]-r[0])*MX,(p[1]-r[1])*MY)
for r in pq.read_table(f'{sys.argv[1]}/infra.parquet').to_pylist():
    if r['class']!='platform': continue
    g=ring(r['geometry'])
    if len(g)<2: continue
    a,b=max(((p,s) for i,p in enumerate(g) for s in g[i+1:]),key=lambda z:m(*z))
    if 75<m(a,b)<420: out.append([round(v,6) for v in (*a,*b)])
json.dump(sorted(out),open(sys.argv[2],'w'),separators=(',',':')); print('Bahnsteige',len(out))
