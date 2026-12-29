import sys, pyarrow.dataset as ds, pyarrow.parquet as pq, pyarrow.compute as pc, pyarrow.fs as fs, time
R='2026-12-16.0'; X0,Y0,X1,Y1=13.05,52.33,13.80,52.69
f=fs.S3FileSystem(anonymous=True,region='us-west-2')
def pull(theme,typ,cols,out,extra=None):
    t=time.time()
    d=ds.dataset(f'overturemaps-us-west-2/release/{R}/theme={theme}/type={typ}/',filesystem=f,format='parquet')
    if out=='seg': print(d.schema)
    b=(pc.field('bbox','xmin')<X1)&(pc.field('bbox','xmax')>X0)&(pc.field('bbox','ymin')<Y1)&(pc.field('bbox','ymax')>Y0)
    if extra is not None: b=b&extra
    T=d.to_table(columns=cols,filter=b); pq.write_table(T,f'ov/{out}.parquet'); print(out,T.num_rows,T.nbytes,round(time.time()-t),flush=True)
w=sys.argv[1]
if w=='addr': pull('addresses','address',['geometry','number','street','postcode','postal_city','address_levels'],'addr')
if w=='seg': pull('transportation','segment',['geometry','subtype','class','subclass','connectors','names','access_restrictions'],'seg',pc.field('subtype')=='road')
if w=='water': pull('base','water',['geometry','subtype','class','names'],'water')
if w=='land': pull('base','land_use',['geometry','subtype','class'],'land')
if w=='place': pull('places','place',['geometry','names','basic_category','confidence','operating_status'],'place')
if w=='infra': pull('base','infrastructure',['geometry','class'],'infra',pc.field('class')=='platform')
if w=='luname': pull('base','land_use',['bbox','class','names'],'luname',pc.is_valid(pc.field('names','primary')))
