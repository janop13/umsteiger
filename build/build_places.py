"""Orte (Hallen, Museen, Lokale, Läden, Parks) aus Overture Maps -> places.bin.  Aufruf: build_places.py <ov-ordner> <ausgabe> <cache aus build_graph>"""
import sys,struct,re,collections,numpy as np,pyarrow.parquet as pq
sys.path.insert(0,__file__.rsplit('/',1)[0]); from common import *
OV,OUT,CACHE=sys.argv[1:4]
# Bezeichnung: Rang (3 = bekanntes Ziel, 2 = öffentlich, 1 = Alltag), Overture-Kategorien
CAT={'Halle und Stadion':(3,'stadium_arena fairgrounds festival_venue'),'Veranstaltungsort':(3,'music_venue event_venue performing_arts_venue civic_center'),'Theater':(3,'theatre_venue comedy_club'),
 'Museum':(3,'museum planetarium aquarium'),'Zoo':(3,'zoo'),'Einkaufszentrum':(3,'shopping_mall department_store'),'Krankenhaus':(3,'hospital general_hospital specialty_hospital emergency_department emergency_or_urgent_care_facility'),
 'Flughafen':(3,'airport'),'Sehenswürdigkeit':(3,'monument castle historic_site amusement_attraction amusement_park memorial_site'),'Kino':(2,'movie_theater'),'Club':(2,'dance_club nightlife_venue'),'Bibliothek':(2,'library'),
 'Hochschule':(2,'college_university campus_building'),'Schule':(1,'high_school elementary_school middle_school'),'Kulturort':(2,'cultural_center community_center'),'Schwimmbad':(2,'swimming_pool'),'Park':(2,'park nature_reserve garden beach'),
 'Platz':(2,'public_plaza'),'Botschaft':(1,'embassy'),'Behörde':(2,'government_office government_department courthouse police_station'),'Eventlocation':(2,'event_or_party_service'),'Casino':(1,'casino'),'Spielhalle':(1,'arcade gaming_venue'),
 'Sport':(1,'sport_or_fitness_facility gym fitness_studio sports_complex sport_field sport_court skate_park skating_rink golf_course sports_and_recreation sport_or_recreation_club'),'Galerie':(1,'art_gallery arts_and_entertainment'),
 'Hotel':(1,'hotel lodging resort inn bed_and_breakfast'),'Restaurant':(1,'restaurant fast_food_restaurant casual_eatery food_court food_service'),'Bar':(1,'bar lounge brewery alcoholic_beverage_venue'),'Café':(1,'cafe coffee_shop'),
 'Supermarkt':(1,'food_and_beverage_store convenience_store superstore warehouse_club_store discount_store'),'Laden':(1,'fashion_and_apparel_store electronics_store hardware_home_and_garden_store books_music_and_video_store sporting_goods_store shopping specialty_store second_hand_store toys_and_games_store market farmers_market'),
 'Apotheke':(1,'pharmacy_and_drug_store'),'Bank':(1,'bank_or_credit_union'),'Gotteshaus':(1,'christian_place_of_worship muslim_place_of_worship jewish_place_of_worship buddhist_place_of_worship hindu_place_of_worship place_of_worship'),'Friedhof':(2,'cemetery')}
LU={'park':'Park','hospital':'Krankenhaus','university':'Hochschule','college':'Hochschule','school':'Schule','stadium':'Halle und Stadion','zoo':'Zoo','cemetery':'Friedhof','plaza':'Platz','retail':'Einkaufszentrum','recreation_ground':'Park'}
K={c:(l,w) for l,(w,cs) in CAT.items() for c in cs.split()}; L=[]
bad=re.compile(r'gmbh|e\.k\.|\bug\b|mbh|anlieferung|snackpoint|vermietung|montageservice|^\W*$',re.I)
def fein(n): # „Max-schmeling-halle Berlin“ -> „Max-Schmeling-Halle“
    n=re.sub(r'\s+',' ',n).strip(); n=re.sub(r'(?<=\w\w\w)[ ,-]+(in )?Berlin$','',n) if len(n)>14 else n
    return re.sub(r'-(?!(?:am|an|im|in|der|die|das|und|zu|zum|zur|of|the|et|de|à)\b)([a-zäöü])(?=\w\w)',lambda m:'-'+m[1].upper(),n) if n[:1].isupper() else n
nn=lambda s:re.sub(r'[^a-z0-9]+',' ',s.lower().translate(str.maketrans({'ä':'ae','ö':'oe','ü':'ue','ß':'ss'}))).strip()
for r in pq.read_table(f'{OV}/luname.parquet').to_pylist(): # Flächen aus OpenStreetMap: verlässliche Namen
    l=LU.get(r['class']); b=r['bbox']
    if l and len(r['names']['primary'])>3: L.append((fein(r['names']['primary']),l,max(2,CAT[l][0]) if l!='Schule' else 1,(b['xmin']+b['xmax'])/2,(b['ymin']+b['ymax'])/2,1.1))
for r in pq.read_table(f'{OV}/place.parquet').to_pylist():
    k=K.get(r['basic_category']); n=(r['names'] or {}).get('primary')
    if not k or not n or 'closed' in (r['operating_status'] or '') or len(n)>60 or bad.search(n) or n=='Mercedes-Benz Arena': continue
    c=r['confidence'] or 0
    if c<(.6 if k[1]<3 else .3): continue
    o='<' if r['geometry'][0] else '>'; x,y=struct.unpack(o+'2d',r['geometry'][5:21])
    # Rang 3 nur mit guter Datenlage: viele Kleinbetriebe tragen sich als „Veranstaltungsort“ ein
    L.append((fein(n),k[0],k[1]-(c<.9) if k[1]>1 else int(c>=.8),x,y,c+(.3 if '- ' not in n and '|' not in n else 0)))
L.sort(key=lambda r:(-r[5],len(r[0]))); keep=[];seen=collections.defaultdict(list)
for r in L:
    if not(X0<r[3]<X1 and Y0<r[4]<Y1): continue
    k=nn(r[0]); x,y=r[3]*MX,r[4]*MY
    if not k or any((x-a)**2+(y-b)**2<250**2 for a,b in seen[k]): continue
    seen[k].append((x,y)); keep.append(r)
keep.append(('Reichstag','Sehenswürdigkeit',3,13.37595,52.51862,1)); keep.append(('Mercedes-Benz Arena (heute Uber Arena)','Halle und Stadion',3,*next(r[3:5] for r in keep if r[0]=='Uber Arena'),1))
keep.sort(key=lambda r:(-r[2],nn(r[0]))); sub=list(CAT); X,Y=q(np.array([r[3] for r in keep]),np.array([r[4] for r in keep]))
import pickle; from scipy.spatial import cKDTree
C=pickle.load(open(CACHE,'rb')); _,ai=cKDTree(C['AP']).query(np.array([(r[3]*MX,r[4]*MY) for r in keep])); area=[C['AO'][i] for i in ai]
print('Orte',len(keep),collections.Counter(r[2] for r in keep),collections.Counter(r[1] for r in keep).most_common(12))
pack(f'{OUT}/places.bin',{'names':[r[0] for r in keep],'sub':sub,'areas':[a[0] for a in C['areas']]},dict(c=np.array([sub.index(r[1]) for r in keep],np.uint8),w=np.array([r[2] for r in keep],np.uint8),x=X,y=Y,a=np.array(area,np.uint16)))
