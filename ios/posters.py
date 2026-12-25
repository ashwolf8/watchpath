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
