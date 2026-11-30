"""Add a sunlit cloud layer to the editable Blender window-seat scene."""
import bpy
from pathlib import Path

scene = bpy.context.scene
out = Path(bpy.data.filepath).parent
mat = bpy.data.materials.new("Layered clouds at sunset")
mat.use_nodes = True
nodes = mat.node_tree.nodes
links = mat.node_tree.links
nodes.clear()
output = nodes.new("ShaderNodeOutputMaterial")
emission = nodes.new("ShaderNodeEmission")
coord = nodes.new("ShaderNodeTexCoord")
noise = nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = .065
noise.inputs["Detail"].default_value = 5
noise.inputs["Roughness"].default_value = .68
noise.inputs["Distortion"].default_value = .45
ramp = nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = .18
ramp.color_ramp.elements[0].color = (.17, .25, .39, 1)
ramp.color_ramp.elements[1].position = .81
ramp.color_ramp.elements[1].color = (1.12, .91, .76, 1)
ramp.color_ramp.elements.new(.49).color = (.50, .58, .70, 1)
links.new(coord.outputs["Object"], noise.inputs["Vector"])
links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
links.new(ramp.outputs["Color"], emission.inputs["Color"])
links.new(emission.outputs[0], output.inputs["Surface"])
bpy.ops.mesh.primitive_plane_add(size=2200, location=(0, 0, -19))
clouds = bpy.context.object
clouds.name = "Cloud deck below the wing"
clouds.data.materials.append(mat)
scene.cycles.samples = 48
scene.render.filepath = str(out / "cabin-window.png")
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)
bpy.ops.render.render(write_still=True)
