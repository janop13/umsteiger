"""Verspätungen von S- und Regionalbahn aus dem Archiv der Deutschen Bahn auszählen: historie.py <ausgabe.json> <monat.parquet> ...
Quelle: huggingface.co/datasets/piebro/deutsche-bahn-data (Daten: Deutsche Bahn, CC BY 4.0), nur Bahnhöfe in Berlin.
Ausgabe wie in puenktlich.py: l = {Linie|Art: [Art, [werktags 6-20 Uhr], [sonst], Ausfälle, Halte]} je Minute von -3 bis +20."""
import sys, json, re, os
import pyarrow.parquet as pq, pyarrow.compute as pc
LO,HI=-3,20; L={}; n=0; COL=['line_number','train_type','delay_in_min','time','arrival_planned_time','arrival_is_canceled','departure_is_canceled']
for path in sys.argv[2:]:
    f=pq.ParquetFile(path)
    for g in range(f.num_row_groups):
        t=f.read_row_group(g,columns=COL+['station_name']); t=t.filter(pc.starts_with(t['station_name'],'Berlin')).drop(['station_name'])
        when=pc.coalesce(t['arrival_planned_time'],t['time']); D=pc.day_of_week(when).to_pylist(); H=pc.hour(when).to_pylist(); C=[t[c].to_pylist() for c in COL]
        for line,typ,delay,_,_,ca,cd,d,h in zip(*C,D,H):
            if not line or typ=='Bus': continue
            k='S' if re.fullmatch(r'S\d+',line) else 'R' if re.fullmatch(r'(RE|RB)\d+|FEX',line) else None
            if not k: continue
            x=L.setdefault(line+'|'+k,[k,[0]*(HI-LO+1),[0]*(HI-LO+1),0,0]); x[4]+=1
            if ca or cd: x[3]+=1; continue
            if delay is None: continue
            x[1 if d<5 and 6<=h<20 else 2][max(LO,min(HI,delay))-LO]+=1; n+=1
M=sorted(re.search(r'\d{4}-\d\d',os.path.basename(p)).group() for p in sys.argv[2:])
json.dump({'von':M[0],'bis':M[-1],'n':n,'l':{k:v for k,v in sorted(L.items()) if v[4]>200}},open(sys.argv[1],'w'),separators=(',',':'),ensure_ascii=False)
print(n,'Halte,',len(L),'Linien')
