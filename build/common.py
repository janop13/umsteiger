import json, gzip, struct, numpy as np
X0,Y0,X1,Y1 = 13.05,52.33,13.80,52.69          # Berlin AB + Umland
MX,MY = 67950.0,111250.0                        # Meter je Grad bei 52,5° N
def q(lon,lat):
    """Koordinaten auf 16 Bit (ca. 0,8 m Raster)."""
    x=np.clip((np.asarray(lon)-X0)/(X1-X0)*65535,0,65535).round().astype(np.uint16)
    y=np.clip((np.asarray(lat)-Y0)/(Y1-Y0)*65535,0,65535).round().astype(np.uint16)
    return x,y
def pack(path,meta,arrays):
    """Container: u32 Headerlänge, JSON-Header, 4-Byte-ausgerichtete Arrays; das Ganze gzip."""
    blobs=[];off=0;idx={}
    for k,a in arrays.items():
        a=np.ascontiguousarray(a); b=a.tobytes(); idx[k]=[a.dtype.name,off,len(a)]
        b+=b'\0'*(-len(b)%4); blobs.append(b); off+=len(b)
    h=json.dumps({**meta,'arrays':idx},ensure_ascii=False,separators=(',',':')).encode()
    h+=b' '*(-len(h)%4)
    raw=struct.pack('<I',len(h))+h+b''.join(blobs)
    z=gzip.compress(raw,9,mtime=0); open(path,'wb').write(z)
    print(f'{path}: {len(raw)/1e6:.1f} MB roh, {len(z)/1e6:.2f} MB gzip')
