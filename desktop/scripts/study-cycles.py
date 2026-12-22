"""Run from Blender in background mode on the living-room GLB, in a new scene."""
import bpy
import sys
import argparse
from pathlib import Path
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError("Use a new background process to protect the open document.")
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path, nargs="?", default=Path(__file__).with_name("Living-Room-02.glb"))
parser.add_argument("--all-views", action="store_true", help="Also render the Window and Console cameras")
parser.add_argument("--preview", action="store_true", help="Make separate, low-sample previews")
opts = parser.parse_args(args)
source = opts.source.resolve()
if not source.is_file():
    raise FileNotFoundError(source)
prefix = source.stem + ("-Preview" if opts.preview else "-Cycles")
target = source.with_name(prefix + ".blend")
views = ["Fireplace", "Window", "Console"] if opts.all_views else ["Fireplace"]
images = [source.with_name(prefix + ("" if i == 0 else "-" + name) + ".png") for i,name in enumerate(views)]
for path in [target, *images]:
    if path.exists():
        raise FileExistsError(f"Move the previous output before rerunning: {path}")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 6 if opts.preview else 48
scene.cycles.adaptive_threshold = .035
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 8
scene.cycles.diffuse_bounces = 4
scene.cycles.sample_clamp_indirect = 6
scene.render.resolution_x = 1800
scene.render.resolution_y = 1200
scene.render.resolution_percentage = 40 if opts.preview else 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = '//' + images[0].name
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = -.78
world = bpy.data.worlds.new('Sky')
scene.world = world
if not world.node_tree:
    world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.84, 0.91, 1.0, 1.0)
bg.inputs[1].default_value = .29
cameras = [next(o for o in scene.objects if o.type == 'CAMERA' and o.name.startswith(name)) for name in views]
scene.camera = cameras[0]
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
            if not mat or not mat.node_tree or mat.get("studyFinish"):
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
bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)
for camera, path in zip(cameras, images):
    scene.camera = camera
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
