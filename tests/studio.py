"""Check all added Blender deliverables."""
import json,struct
from pathlib import Path
p=Path(__file__).resolve().parents[1]/"output"
results={}
for name in ("cabin","cockpit","airport"):
    b=(p/(name+".glb")).read_bytes()
    magic,v,n=struct.unpack_from("<4sII",b)
    assert (magic,v,n)==(b"glTF",2,len(b))
    size,tag=struct.unpack_from("<I4s",b,12);assert tag==b"JSON"
    g=json.loads(b[20:20+size]);assert len(g["meshes"])>30 and len(g["materials"])>=4
    assert not any("uri" in x for x in g.get("buffers",[]))
    assert (p/(name+".blend")).read_bytes()[:7]==b"BLENDER"
    results[name]={"meshes":len(g["meshes"]),"bytes":len(b)}
for name in ("exterior-rear","exterior-side","exterior-top","exterior-front","exterior-quarter","detail-engine","detail-nose","cabin","cabin-window","cockpit","airport"):
    b=(p/(name+".png")).read_bytes()
    assert b[:8]==b"\x89PNG\r\n\x1a\n"
    assert len(b)>10000
    x,y=struct.unpack_from(">II",b,16);assert x>=768 and y>=480
    results[name+"-render"]=[x,y]
# Ensure procedural PBR texture is embedded, and verify the revised engine geometry.
b=(p/"aircraft.glb").read_bytes()
n,tag=struct.unpack_from("<I4s",b,12);assert tag==b"JSON"
g=json.loads(b[20:20+n])
assert any("roughness" in x.get("name","").lower() for x in g.get("images",[])) or any("metallicRoughnessTexture" in x.get("pbrMetallicRoughness",{}) for x in g["materials"]), "PBR texture missing"
assert sum("Nacelle | hollow annular wall" in x.get("name","") for x in g["nodes"])==2
assert all("uri" not in x for x in g.get("images",[]))
assert len(g.get("images",[]))>=2, "Livery and roughness maps required"
results["aircraft_texture_count"]=len(g.get("images",[]))
results["hollow_nacelle_count"]=2
(p/"studio-checks.json").write_text(json.dumps(results,indent=2))
print(json.dumps(results))
