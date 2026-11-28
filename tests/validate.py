"""Validate generated assets without third-party Python dependencies."""
from pathlib import Path
import json,struct
p=Path(__file__).resolve().parents[1]/"output"
manifest=json.loads((p/"manifest.json").read_text())
glb=(p/"aircraft.glb").read_bytes()
magic,version,length=struct.unpack_from("<4sII",glb)
assert magic==b"glTF" and version==2 and length==len(glb)
n,kind=struct.unpack_from("<I4s",glb,12)
assert kind==b"JSON" and n>0 and 20+n<=len(glb)
g=json.loads(glb[20:20+n])
assert len(g["meshes"])>=10 and len(g["materials"])>=4
assert not any("Cloud" in x.get("name","") for x in g.get("nodes",[]))
assert all("uri" not in x for x in g.get("buffers",[])), "GLB must be self-contained"
assert all("uri" not in x for x in g.get("images",[])), "GLB images must be embedded"
png=(p/"exterior.png").read_bytes()
assert png[:8]==b"\x89PNG\r\n\x1a\n" and png[12:16]==b"IHDR"
w,h=struct.unpack_from(">II",png,16)
assert [w,h]==manifest["render"] and w>=768
with (p/"sky-journey.blend").open("rb") as f: assert f.read(7)==b"BLENDER"
assert manifest["vertices"]>1000
checks={"status":"pass","glb_bytes":len(glb),"mesh_count":len(g["meshes"]),"material_count":len(g["materials"]),"png_size":[w,h],"blend_bytes":(p/"sky-journey.blend").stat().st_size}
(p/"checks.json").write_text(json.dumps(checks,indent=2))
print(json.dumps(checks))
