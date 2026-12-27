import base64,json,pathlib,re
root=pathlib.Path(__file__).resolve().parent
data=json.JSONDecoder().raw_decode((root.parent/'index.html').read_text().split('const embedded=',1)[1])[0]
out=root/'Resources'/'Posters'
out.mkdir(exist_ok=True)
for name,value in data.items():
 assert re.fullmatch('[a-z0-9-]+',name), name
 blob=base64.b64decode(value,validate=True)
 assert blob[8:12]==b'WEBP'
 (out/(name+'.webp')).write_bytes(blob)
print(len(data),'posters')

# Cache one poster per IMDb title, including when several seasons share it.
from concurrent.futures import ThreadPoolExecutor
import urllib.request, ssl, time
rows=json.JSONDecoder().raw_decode((root/'Resources'/'Library.js').read_text().split('const expansionRows=',1)[1])[0]
def poster(im):
 assert re.fullmatch(r'tt[0-9]+',im)
 for size in ('medium','small'):
  try:
   url=f'https://images.metahub.space/poster/{size}/{im}/img'
   with urllib.request.urlopen(url,timeout=7) as r:
    b=r.read(2500001)
   if 1000<len(b)<=2500000 and (b.startswith((b'\xff\xd8\xff',b'\x89PNG')) or b[8:12]==b'WEBP'):
    return b
  except (OSError,ValueError): pass
 print('Poster unavailable',im)
 return None
ids=sorted(set(f['im'] for f in rows))
with ThreadPoolExecutor(6) as executor:
 cache=dict(zip(ids,executor.map(poster,ids)))
for f in rows:
 assert re.fullmatch('[a-z0-9-]+',f['id'])
 if cache[f['im']]:
  (out/((f['id'].split('-season-')[0] if f['id'].startswith('lib-') else f['id'])+'.webp')).write_bytes(cache[f['im']])
print('Expansion posters:',sum(bool(cache[f['im']]) for f in rows),'of',len(rows))
