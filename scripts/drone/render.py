"""Render studio turnaround (2x2) and overcast in-game mood stills from public/models/drone.glb.

Run after build.py:
  perl -e 'alarm 600; exec @ARGV' /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \\
    --python-exit-code 1 --python scripts/drone/render.py
"""
import sys
import tempfile
from math import radians
from pathlib import Path
import bpy
import numpy as np
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).parent))
import rotors  # noqa: E402
import textures  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
GLB = ROOT / 'public/models/drone.glb'
DOC = ROOT / 'docs/art/drone'
BRAIN = Path('/Users/vartny/.gemini/antigravity/brain/970dc37a-18ae-4169-82a3-7bb78d6c25fd')
TMP = Path(tempfile.mkdtemp(prefix='halaverga-drone-render-'))

B = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]])  # Three.js -> Blender


def lin(h):
    return [(int(h[i:i + 2], 16) / 255.0) ** 2.2 for i in (1, 3, 5)]


def to_b(p):
    return Vector(B @ np.asarray(p, float))


def setup_scene(bg_hex='#7d8287', bg_strength=0.95):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 64
    sc.eevee.use_gtao = True
    sc.eevee.gtao_distance = 0.45
    sc.view_settings.view_transform = 'Filmic'
    sc.view_settings.exposure = 0.15

    sc.world = bpy.data.worlds.new('world')
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = lin(bg_hex) + [1.0]
    bg.inputs['Strength'].default_value = bg_strength
    return sc


def add_light(sc, name, kind, energy, color_hex, pos, look=(0, 0, 0), size=2.5):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = lin(color_hex)
    if kind == 'AREA':
        ld.size = size
    elif kind == 'SUN':
        ld.angle = radians(6)
    obj = bpy.data.objects.new(name, ld)
    sc.collection.objects.link(obj)
    obj.location = to_b(pos)
    obj.rotation_euler = (to_b(look) - to_b(pos)).to_track_quat('-Z', 'Y').to_euler()
    return obj


def import_assembled_drone(sc, offset=(0, 0, 0), yaw_deg=0.0, plate_lift=0.0, plate_tilt=0.0, eye_hex=None):
    """Import drone.glb and assemble 4 rotors + eye under a parent empty at offset."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(GLB))
    new_objs = [o for o in bpy.data.objects if o not in before]

    by_prefix = {}
    for o in new_objs:
        base = o.name.split('.')[0]
        by_prefix[base] = o

    holder = bpy.data.objects.new('holder', None)
    sc.collection.objects.link(holder)
    holder.location = to_b(offset)
    holder.rotation_euler = Euler((0.0, 0.0, radians(yaw_deg)), 'XYZ')

    root = by_prefix['drone']
    root.parent = holder

    # Place eye at EYE_OFFSET
    eye = by_prefix['drone_eye']
    eye.location = to_b(rotors.EYE_OFFSET)
    if eye_hex is not None and eye.data.materials:
        mat = eye.data.materials[0].copy()
        bsdf = mat.node_tree.nodes['Principled BSDF']
        col = lin(eye_hex)
        bsdf.inputs['Base Color'].default_value = col + [1.0]
        bsdf.inputs['Emission Color'].default_value = col + [1.0]
        bsdf.inputs['Emission Strength'].default_value = 3.2
        eye.data.materials[0] = mat

    # Place 4 rotors at ROTOR_OFFSETS
    proto = by_prefix['drone_rotor']
    proto.location = to_b(rotors.ROTOR_OFFSETS[0])
    proto.rotation_euler = Euler((0.0, 0.0, radians(15)), 'XYZ')
    for idx, roff in enumerate(rotors.ROTOR_OFFSETS[1:], start=1):
        dup = bpy.data.objects.new(f'rotor_{idx}', proto.data)
        sc.collection.objects.link(dup)
        dup.parent = root
        dup.location = to_b(roff)
        dup.rotation_euler = Euler((0.0, 0.0, radians(15 + idx * 33)), 'XYZ')

    # Optionally lift removable plate to show reactor bay
    plate = by_prefix['drone_plate']
    if plate_lift != 0.0:
        plate.location = to_b((0.0, plate_lift, 0.08))
        plate.rotation_euler = Euler((radians(plate_tilt), 0.0, 0.0), 'XYZ')
    return holder, by_prefix


def shoot(sc, pos, look, fov_deg, size, name):
    if not sc.camera:
        sc.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        sc.collection.objects.link(sc.camera)
    cam = sc.camera
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle_y = radians(fov_deg)
    cam.data.clip_start = 0.05
    cam.location = to_b(pos)
    cam.rotation_euler = (to_b(look) - to_b(pos)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.filepath = str(TMP / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(sc.render.filepath)
    px = (np.clip(np.array(img.pixels[:]).reshape(size[1], size[0], 4)[::-1, :, :3], 0, 1) * 255).astype(np.uint8)
    bpy.data.images.remove(img)
    return px


def render_turnaround():
    """Render 1600x900 2x2 studio sheet matching the 4 concept turnaround views."""
    sc = setup_scene(bg_hex='#787c82', bg_strength=0.95)
    add_light(sc, 'key', 'AREA', 240, '#fff4e0', (2.6, 2.8, -2.6), size=2.4)
    add_light(sc, 'fill', 'AREA', 110, '#c8d8eb', (-2.8, 1.4, -2.0), size=2.8)
    add_light(sc, 'rim', 'AREA', 150, '#ffd49e', (-1.4, 2.0, 3.0), size=2.0)

    _, parts = import_assembled_drone(sc)
    tile_size = (800, 450)
    # 1. Front 3/4
    v1 = shoot(sc, (-1.85, 0.92, -2.05), (0.0, -0.02, 0.0), 34, tile_size, 'v1_front34')
    # 2. Dead-on front
    v2 = shoot(sc, (0.0, 0.06, -2.45), (0.0, -0.04, 0.0), 34, tile_size, 'v2_front')
    # 3. Rear 3/4
    v3 = shoot(sc, (1.85, 0.95, 2.15), (0.0, 0.0, 0.0), 34, tile_size, 'v3_rear34')
    # 4. Top 3/4 with carapace lifted to expose reactor core
    parts['drone_plate'].location = to_b((0.0, 0.36, 0.14))
    parts['drone_plate'].rotation_euler = Euler((radians(-18), 0.0, 0.0), 'XYZ')
    v4 = shoot(sc, (-1.55, 1.85, -1.75), (0.0, 0.12, 0.02), 36, tile_size, 'v4_top_open')

    # Assemble 1600x900 grid with thin dark divider lines
    grid = np.zeros((900, 1600, 3), dtype=np.uint8)
    grid[0:450, 0:800] = v1
    grid[0:450, 800:1600] = v2
    grid[450:900, 0:800] = v3
    grid[450:900, 800:1600] = v4
    grid[449:451, :] = 32
    grid[:, 799:801] = 32

    DOC.mkdir(parents=True, exist_ok=True)
    textures.write_png(DOC / 'review.png', grid)
    if BRAIN.exists():
        textures.write_png(BRAIN / 'drone-blender-review.png', grid)


def render_overcast():
    """Render 960x540 dim ash-overcast mood check (matching src/world/atmospherePalette.ts)."""
    sc = setup_scene(bg_hex='#504d47', bg_strength=0.65)
    sc.view_settings.exposure = 0.0
    # Match SUN_COLOR = '#c9c4b5', SUN_INTENSITY = 1.4 + dim warm rim
    add_light(sc, 'sun', 'SUN', 1.4, '#c9c4b5', (-6.0, 9.0, 7.0))
    add_light(sc, 'hemi_fill', 'AREA', 55, '#7e796b', (0.0, 4.0, -3.5), size=5.0)
    add_light(sc, 'amber_rim', 'AREA', 65, '#ffb347', (0.0, 0.8, 3.2), size=3.5)

    # Left: intact alerted drone (#ff5a36 red-orange optic); Right: damaged drone with open reactor core
    import_assembled_drone(sc, offset=(-1.15, 0.0, 0.0), yaw_deg=-24.0, eye_hex='#ff5a36')
    import_assembled_drone(sc, offset=(1.15, 0.05, 0.25), yaw_deg=26.0, plate_lift=99.0, eye_hex='#ff5a36')

    px = shoot(sc, (0.0, 0.95, -3.55), (0.0, 0.0, 0.05), 34, (960, 540), 'overcast')
    if BRAIN.exists():
        textures.write_png(BRAIN / 'drone-overcast-review.png', px)


if __name__ == '__main__':
    render_turnaround()
    render_overcast()
    print('[drone-render] wrote review stills')
