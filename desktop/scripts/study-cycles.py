"""Run from Blender in background mode on the living-room GLB, in a new scene."""
import bpy
import sys
import math
from pathlib import Path
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError("Use a new background process to protect the open document.")
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
source = Path(args[0]).resolve() if args else Path(__file__).with_name("Living-Room-02.glb")
if not source.is_file():
    raise FileNotFoundError(source)
target = source.with_name(source.stem + "-Cycles.blend")
image = source.with_name(source.stem + "-Cycles.png")
if target.exists() or image.exists():
    raise FileExistsError("Move the previous render and its .blend before rerunning.")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 128
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 8
scene.cycles.diffuse_bounces = 4
scene.cycles.sample_clamp_indirect = 6
scene.render.resolution_x = 1800
scene.render.resolution_y = 1200
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = str(image)
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = -0.3
world = bpy.data.worlds.new('Sky')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.84, 0.91, 1.0, 1.0)
bg.inputs[1].default_value = .29
scene.camera = next(o for o in scene.objects if o.type == 'CAMERA' and o.name.startswith('Fireplace'))
for camera in [o for o in scene.objects if o.type == 'CAMERA']:
    camera.data.clip_start = .025
    camera.data.clip_end = 100

def area(name, xyz, target, width, height, power, color):
    lamp = bpy.data.lights.new(name, type='AREA')
    lamp.shape = 'RECTANGLE'
    lamp.size = width
    lamp.size_y = height
    lamp.energy = power
    lamp.color = color
    obj = bpy.data.objects.new(name, lamp)
    scene.collection.objects.link(obj)
    obj.location = Vector(xyz)
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

# GLB (X,Y,Z) becomes Blender (X,-Z,Y).
area("Front window",(-5.82,-2.23,1.54),(-3.3,-2.1,1.0),1.42,1.68,195,(.84,.91,1))
for i,x in enumerate((-5.61,-2.96)):
    area("Clerestory "+str(i+1),(x,-3.48,1.83),(x,-1.6,1.25),.66,.61,48,(.94,.97,1))
area("Doorway",(-2.46,-1.32,1.49),(-5.0,-1.7,1.2),2.55,1.43,72,(1,.87,.69))
area("Pendant",(-4.285,-2.12,1.736),(-4.285,-2.12,.49),.22,.22,9,(1,.66,.36))
for obj in scene.objects:
    if obj.type=='MESH' and obj.data.uv_layers and obj.data.materials:
        for mat in obj.data.materials:
            if not mat or not mat.use_nodes or mat.get("studyFinish"):
                continue
            mat["studyFinish"]=True
            nodes=mat.node_tree.nodes
            links=mat.node_tree.links
            shader=next((n for n in nodes if n.type=='BSDF_PRINCIPLED'),None)
            if not shader or shader.inputs['Roughness'].default_value<.5:
                continue
            noise=nodes.new('ShaderNodeTexNoise')
            noise.inputs['Scale'].default_value=385
            coords=nodes.new('ShaderNodeTexCoord')
            links.new(coords.outputs['Object'],noise.inputs['Vector'])
            bump=nodes.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value=.22
            bump.inputs['Distance'].default_value=.00085
            links.new(noise.outputs['Fac'],bump.inputs['Height'])
            links.new(bump.outputs['Normal'],shader.inputs['Normal'])
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(target))
bpy.ops.render.render(write_still=True)
