"""Sky Journey window insert matching the existing pressure-cabin aperture."""
import bpy
import math
import os
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
out = Path(os.environ.get("SKY_WINDOW_OUTPUT", "output"))

out.mkdir(parents=True,exist_ok=True)

def material(name, rgb, roughness, alpha=1):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Alpha"].default_value = alpha
    if alpha < 1:
        mat.surface_render_method = "DITHERED"
    return mat

def point(angle, rx, rz, depth):
    return (rx*math.copysign(abs(math.cos(angle))**.76, math.cos(angle)),
            depth, 1.24+rz*math.copysign(abs(math.sin(angle))**.76, math.sin(angle)))

def mesh(name, points, faces, mat):
    geometry = bpy.data.meshes.new(name)
    geometry.from_pydata(points, [], faces)
    geometry.update()
    obj = bpy.data.objects.new(name, geometry)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj

angles = [math.tau*i/48 for i in range(48)]
reveal = material("Warm polymer shade track", (.57,.51,.44), .43)
pane = material("Glazing · low density clear coat", (.62,.76,.87), .18,.085)
tracks = [point(t,.178,.210,1.938) for t in angles]+[point(t,.174,.206,1.933) for t in angles]
mesh("Recessed shade track", tracks, [(i,(i+1)%48,(i+1)%48+48,i+48) for i in range(48)], reveal)
mesh("Inner optical pane", [point(t,.176,.207,1.954) for t in angles], [tuple(range(48))], pane)
mesh("Outer optical pane", [point(t,.176,.207,1.967) for t in angles], [tuple(range(48))], pane)
bpy.ops.wm.save_as_mainfile(filepath=str(out.resolve()/"window-kit.blend"),compress=True)
bpy.ops.export_scene.gltf(filepath=str(out.resolve()/"window-kit.glb"),export_format="GLB")
