"""Zuordnung route_id -> [Linie, Art] für die Verspätungsstatistik: linien.py <gtfs-ordner> <ausgabe.json>"""
import sys,csv,json
KIND=lambda t:{'109':'S','400':'U','900':'T','1000':'F'}.get(t) or ('R' if t[:2]=='10' else 'B')
json.dump({r['route_id']:[r['route_short_name'],KIND(r['route_type'])] for r in csv.DictReader(open(sys.argv[1]+'/routes.txt',encoding='utf-8-sig'))},open(sys.argv[2],'w'),separators=(',',':'),ensure_ascii=False)
