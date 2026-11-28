"""Check all added Blender deliverables."""
import json,struct
from pathlib import Path
p=Path(__file__).resolve().parents[1]/"output"
results={}
for name in ("cabin","cockpit"):
    b=(p/(name+".glb")).read_bytes()
    magic,v,n=struct.unpack_from("<4sII",b)
    assert (magic,v,n)==(b"glTF",2,len(b))
    size,tag=struct.unpack_from("<I4s",b,12);assert tag==b"JSON"
    g=json.loads(b[20:20+size]);assert len(g["meshes"])>30 and len(g["materials"])>=4
    assert not any("uri" in x for x in g.get("buffers",[]))
    assert (p/(name+".blend")).read_bytes()[:7]==b"BLENDER"
    results[name]={"meshes":len(g["meshes"]),"bytes":len(b)}
for name in ("exterior-rear","cabin","cockpit"):
    b=(p/(name+".png")).read_bytes()
    assert b[:8]==b"\x89PNG\r\n\x1a\n"
    assert len(b)>10000
    x,y=struct.unpack_from(">II",b,16);assert x>=768 and y>=480
    results[name+"-render"]=[x,y]
(p/"studio-checks.json").write_text(json.dumps(results,indent=2))
print(json.dumps(results))
