"""Import the exact runtime art sources into individual, editable .blend archives."""

import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'art' / 'actors'
SHEETS = ROOT / 'public' / 'art' / 'actors'


def add_view(scene, direction, distance, height):
    pitch = math.radians(35)
    turn = direction * math.pi / 4
    horizontal = Vector((-math.sin(turn), -math.cos(turn), 0))
    up = Vector((0, 0, 1))
    eye = horizontal * math.cos(pitch) + up * math.sin(pitch)
    target = (up * math.cos(pitch) - horizontal * math.sin(pitch)) * height
    camera = bpy.data.cameras.new(f'Octant {direction}')
    camera.type = 'ORTHO'
    camera.ortho_scale = distance
    camera.clip_start = 0.01
    obj = bpy.data.objects.new(camera.name, camera)
    obj.location = target + eye * 5
    obj.rotation_euler = (-eye).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(obj)
    if direction == 0:
        scene.camera = obj


def add_light(scene, label, origin, color, energy):
    lamp = bpy.data.lights.new(label, type='AREA')
    lamp.color = color
    lamp.energy = energy
    lamp.shape = 'DISK'
    lamp.size = 2.3
    obj = bpy.data.objects.new(label, lamp)
    obj.location = Vector(origin)
    obj.rotation_euler = (Vector((0, 0, 1)) - obj.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(obj)


def archive(name, descriptor, sheet, output):
    # The script is restricted to a fresh headless process.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source = ART / f'{name}.glb'
    finished = bpy.ops.import_scene.gltf(filepath=str(source))
    if 'FINISHED' not in finished:
        raise ValueError(f'Import did not finish for {source.name}')
    scene = bpy.context.scene
    rig, = [obj for obj in scene.objects if obj.type == 'ARMATURE']
    if len(rig.data.bones) < 16:
        raise ValueError(f'{name} has an incomplete rig')
    clips = set(descriptor['clips'])
    tracks = set()
    for obj in scene.objects:
        if obj.animation_data:
            tracks.update(track.name for track in obj.animation_data.nla_tracks)
    if not set(clips) <= tracks:
        raise ValueError(f'{name} missing NLA tracks {sorted(clips - tracks)}')
    meshes = [obj for obj in scene.objects if obj.type == 'MESH']
    if not any(any(m.type == 'ARMATURE' for m in obj.modifiers) for obj in meshes):
        raise ValueError(f'{name} has no skinned mesh')
    rig.name = f'{name} rig'
    rig.show_in_front = True
    scene.render.resolution_x = scene.render.resolution_y = sheet['tile']
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.frame_start = 0
    scene.frame_end = max(1, max(round(action.frame_range.y) for action in bpy.data.actions))
    scene.frame_set(0)
    distance = sheet['tile'] / sheet['pixelsPerMeter']
    offset = (sheet['pivot'][1] - sheet['tile'] / 2) / sheet['pixelsPerMeter']
    for direction in range(8):
        add_view(scene, direction, distance, offset)
    add_light(scene, 'Cloud cover', (-2, -3, 5), (.8, .94, 1), 520)
    add_light(scene, 'Sodium rim', (-2, 2.5, 3), (1, .32, .12), 430)
    add_light(scene, 'Wet street', (2, 1, 2), (.31, .65, 1), 160)
    scene['atlas_anchor'] = sheet['pivot']
    scene['glb_sha256'] = hashlib.sha256(source.read_bytes()).hexdigest()
    target = output / f'{name}.blend'
    if target.exists():
        raise FileExistsError(f'{target} already exists. Use a new archive directory or --verify-only.')
    bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)
    if not target.is_file() or target.stat().st_size < 4096:
        raise ValueError(f'Missing Blender file {target.name}')
    print(f'ARCHIVE {name}: {len(rig.data.bones)} bones, {len(clips)} clips, {len(meshes)} meshes, 8 views')


def reopen(name, descriptor, output):
    path = output / f'{name}.blend'
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    original_hash = hashlib.sha256((ART / f'{name}.glb').read_bytes()).hexdigest()
    if scene.get('glb_sha256') != original_hash:
        raise ValueError(f'{name} does not match the source GLB')
    armature, = [obj for obj in scene.objects if obj.type == 'ARMATURE']
    cameras = [obj for obj in scene.objects if obj.type == 'CAMERA']
    if len(armature.data.bones) != 17 or len(cameras) != 8:
        raise ValueError(f'{name} missing joints or cameras')
    actions = {track.name for obj in scene.objects if obj.animation_data
               for track in obj.animation_data.nla_tracks}
    if not set(descriptor['clips']) <= actions:
        raise ValueError(f'{name} missing stored motion')
    print(f'REOPENED {name}  {original_hash}')


if __name__ == '__main__':
    if not bpy.app.background or '--factory-startup' not in sys.argv:
        raise RuntimeError('Use --background --factory-startup in a separate Blender process.')
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path)
    parser.add_argument('--sample', action='store_true')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--verify-only', action='store_true')
    mode.add_argument('--resume', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    if not args.verify_only:
        args.output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((SHEETS / 'manifest.json').read_text(encoding='utf-8'))
    for actor, layout in manifest['actors'].items():
        if not args.sample or actor in {'survivor', 'infected'}:
            if not args.verify_only and not (args.resume and (args.output / f'{actor}.blend').is_file()):
                archive(actor, layout, manifest, args.output)
            reopen(actor, layout, args.output)
