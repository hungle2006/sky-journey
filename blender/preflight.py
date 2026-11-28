"""Fail early if real GLB export or Cycles CPU rendering is unavailable."""
import bpy, numpy, sys, tempfile
from pathlib import Path
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=False)
s=bpy.context.scene
s.render.engine="CYCLES"
s.cycles.device="CPU"
s.cycles.samples=2
s.cycles.use_denoising=sys.argv[-1]=="denoise"
s.render.resolution_x=64
s.render.resolution_y=64
s.render.resolution_percentage=100
s.render.image_settings.file_format="PNG"
with tempfile.TemporaryDirectory() as td:
    p=Path(td)
    bpy.ops.export_scene.gltf(filepath=str(p/"smoke.glb"), export_format="GLB",export_draco_mesh_compression_enable=False)
    assert (p/"smoke.glb").read_bytes()[:4]==b"glTF"
    s.render.filepath=str(p/"smoke.png")
    bpy.ops.render.render(write_still=True)
    assert (p/"smoke.png").read_bytes()[:8]==b"\x89PNG\r\n\x1a\n"
print("Preflight OK",bpy.app.version_string,numpy.__version__,"denoise",s.cycles.use_denoising)
