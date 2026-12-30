"""Echte Verspätungen sammeln: puenktlich.py <linien.json> <statistik.json> [feed.pb]
Liest den offenen GTFS-Realtime-Feed des VBB (alle Linien, auch schon gefahrene Halte) und zählt,
wie viele Minuten jede Linie zu spät war. Ältere Zählungen verlieren langsam an Gewicht (Hälfte nach rund 60 Tagen).
Aufbau der Statistik: l = {Linie: [Art, [werktags 6-20 Uhr], [sonst], Ausfälle, Fahrten]} je Minute von -3 bis +20,
w = {Art: {Vorlauf in min: [Änderung der Verspätung von -5 bis +10 min]}}"""
import sys, json, time, urllib.request, datetime, zoneinfo, gzip, os
from google.transit import gtfs_realtime_pb2
URL='https://production.gtfsrt.vbb.de/data'; LO,HI=-3,20; WL,WH=-5,10; HOR=(5,10,20); FADE=.9995
def feed(path):
    if path: raw=open(path,'rb').read()
    else:
        r=urllib.request.urlopen(urllib.request.Request(URL,headers={'User-Agent':'berlin-transit-delay-stats/1.0','Accept-Encoding':'gzip'}),timeout=120)
        raw=r.read(); raw=gzip.decompress(raw) if r.headers.get('Content-Encoding')=='gzip' else raw
    f=gtfs_realtime_pb2.FeedMessage(); f.ParseFromString(raw); return f
def main(lines,out,path=None):
    R=json.load(open(lines)); old=json.load(open(out)) if os.path.exists(out) else None; f=feed(path); now=f.header.timestamp
    if old and now-old['bis']<600: return print('Feed ist nicht neuer, nichts zu tun')
    if old and time.time()-now>3600: return print('Feed ist veraltet, nichts gezählt')
    S=old or {'seit':time.strftime('%Y-%m-%d',time.gmtime(now)),'n':0,'l':{},'w':{}}; since=max(now-3600,old['bis']) if old else 0; n=0
    if old:
        S['n']*=FADE
        for x in S['l'].values(): x[1:]=[[round(v*FADE,2) for v in y] if isinstance(y,list) else round(y*FADE,2) for y in x[1:]]
        for k in S['w'].values():
            for h in k: k[h]=[round(v*FADE,2) for v in k[h]]
    for e in f.entity:
        t=e.trip_update; r=R.get(t.trip.route_id)
        if not r: continue
        x=S['l'].setdefault(r[0]+'|'+r[1],[r[1],[0]*(HI-LO+1),[0]*(HI-LO+1),0,0]); P=[]
        T=[(s.arrival if s.arrival.time else s.departure) for s in t.stop_time_update]; T=[s for s in T if s.time]
        if T and since<T[0].time<=now: x[4]+=1; x[3]+=t.trip.schedule_relationship==3
        if t.trip.schedule_relationship==3: continue
        P=[(s.time,s.delay) for s in T if s.time<=now and s.HasField('delay') and abs(s.delay)<7200]
        for a,d in P:
            if a<=since: continue
            z=datetime.datetime.fromtimestamp(a,zoneinfo.ZoneInfo('Europe/Berlin')); tag=z.weekday()<5 and 6<=z.hour<20
            x[1 if tag else 2][max(LO,min(HI,round(d/60)))-LO]+=1; n+=1
        w=S['w'].setdefault(r[1],{str(h):[0]*(WH-WL+1) for h in HOR})
        for h in HOR:
            for i,(a,d) in enumerate(P):
                b=next(((u,v) for u,v in P[i+1:] if u-a>=h*60),None)
                if b and b[0]>since: w[str(h)][max(WL,min(WH,round((b[1]-d)/60)))-WL]+=1
    S['n']=round(S['n']+n); S['bis']=now; S['l']={k:v for k,v in sorted(S['l'].items()) if sum(v[1])+sum(v[2])+v[4]>.5}
    json.dump(S,open(out,'w'),separators=(',',':'),ensure_ascii=False); print(f'{n} Halte neu gezählt, {S["n"]} insgesamt, {len(S["l"])} Linien')
if __name__=='__main__': main(*sys.argv[1:])
