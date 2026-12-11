"""Build public/models/drone.glb reproducibly and record docs/art/drone/asset.json + README.md.

Run:
  perl -e 'alarm 600; exec @ARGV' /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \\
    --python-exit-code 1 --python scripts/drone/build.py
"""
import hashlib
import json
import struct
import sys
import tempfile
from pathlib import Path
import bmesh
import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import details  # noqa: E402
import geom  # noqa: E402
import hull  # noqa: E402
import rotors  # noqa: E402
import textures  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/models/drone.glb'
DOC = ROOT / 'docs/art/drone'

NODES = {
    'root': 'drone',
    'body': 'drone_body',
    'plate': 'drone_plate',
    'eye': 'drone_eye',
    'rotor': 'drone_rotor',
}


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tex_dir = Path(tempfile.mkdtemp(prefix='halaverga-drone-tex-'))
    tex_paths = textures.generate_maps(tex_dir)
    hull_mat = textures.make_hull_material(tex_paths)
    eye_mat = textures.make_eye_material()

    root = bpy.data.objects.new(NODES['root'], None)
    bpy.context.scene.collection.objects.link(root)

    # 1. drone_body (hull + reactor bay + details + truss arms + octagonal ducts)
    bm_body = bmesh.new()
    tl_body = bm_body.faces.layers.int.new('tile')
    hull.build_hull(bm_body, tl_body)
    details.build_details(bm_body, tl_body)
    rotors.build_arms_and_ducts(bm_body, tl_body)
    obj_body = geom.finish_mesh(NODES['body'], bm_body, tl_body, hull_mat, uv_scale=1.35, weighted=True)
    obj_body.parent = root

    # 2. drone_plate (removable 3-panel dorsal carapace)
    bm_plate = bmesh.new()
    tl_plate = bm_plate.faces.layers.int.new('tile')
    hull.build_plate(bm_plate, tl_plate)
    obj_plate = geom.finish_mesh(NODES['plate'], bm_plate, tl_plate, hull_mat, uv_scale=1.35, weighted=True)
    obj_plate.parent = root

    # 3. drone_rotor (origin-centered 7-blade ducted fan)
    bm_rotor = bmesh.new()
    tl_rotor = bm_rotor.faces.layers.int.new('tile')
    rotors.build_rotor_mesh(bm_rotor, tl_rotor)
    obj_rotor = geom.finish_mesh(NODES['rotor'], bm_rotor, tl_rotor, hull_mat, uv_scale=2.2, weighted=False)
    obj_rotor.parent = root

    # 4. drone_eye (origin-centered domed optic lens)
    obj_eye = rotors.build_eye_mesh(eye_mat)
    obj_eye.parent = root

    OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT),
        export_format='GLB',
        use_selection=False,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials='EXPORT',
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_extras=False,
        export_cameras=False,
        export_lights=False,
        export_image_format='AUTO',
    )


def inspect_glb(path):
    """Parse the exported GLB directly to measure exact triangles, bounds, textures, and clearances."""
    raw = path.read_bytes()
    magic, version, length = struct.unpack_from('<4sII', raw, 0)
    assert magic == b'glTF' and version == 2 and length == len(raw), 'invalid GLB header'
    jlen, jtype = struct.unpack_from('<II', raw, 12)
    assert jtype == 0x4E4F534A, 'missing JSON chunk'
    gltf = json.loads(raw[20:20 + jlen].decode('utf-8'))
    boff = 20 + jlen
    blen, btype = struct.unpack_from('<II', raw, boff)
    assert btype == 0x004E4942, 'missing BIN chunk'
    buf = raw[boff + 8:boff + 8 + blen]

    comp_dtype = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    type_count = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

    def read_acc(idx):
        acc = gltf['accessors'][idx]
        bv = gltf['bufferViews'][acc['bufferView']]
        dt = comp_dtype[acc['componentType']]
        cnt = type_count[acc['type']]
        off = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
        arr = np.frombuffer(buf, dtype=dt, count=acc['count'] * cnt, offset=off)
        return arr.reshape(acc['count'], cnt) if cnt > 1 else arr

    tris = {}
    bounds = {}
    for node in gltf['nodes']:
        if 'mesh' not in node:
            continue
        name = node['name']
        mesh = gltf['meshes'][node['mesh']]
        prim = mesh['primitives'][0]
        pos = read_acc(prim['attributes']['POSITION'])
        idx = read_acc(prim['indices'])
        tris[name] = int(len(idx) // 3)
        bmin = [round(float(x), 4) for x in pos.min(axis=0)]
        bmax = [round(float(x), 4) for x in pos.max(axis=0)]
        bounds[name] = {'min': bmin, 'max': bmax}

    # Assembled single-instance drone triangle count (1 body + 1 plate + 1 eye + 4 rotors)
    assembled_tris = tris['drone_body'] + tris['drone_plate'] + tris['drone_eye'] + 4 * tris['drone_rotor']
    body_b = bounds['drone_body']
    width_x = round(body_b['max'][0] - body_b['min'][0], 4)
    height_y = round(max(body_b['max'][1], bounds['drone_plate']['max'][1]) - body_b['min'][1], 4)
    length_z = round(body_b['max'][2] - body_b['min'][2], 4)

    rotor_b = bounds['drone_rotor']
    rotor_radius = round(float(max(abs(rotor_b['min'][0]), abs(rotor_b['max'][0]),
                                   abs(rotor_b['min'][2]), abs(rotor_b['max'][2]))), 4)
    eye_b = bounds['drone_eye']
    eye_radius = round(float(max(abs(eye_b['min'][0]), abs(eye_b['max'][0]),
                                 abs(eye_b['min'][1]), abs(eye_b['max'][1]))), 4)

    return {
        'asset': str(path.relative_to(ROOT)),
        'blender': bpy.app.version_string,
        'sha256': hashlib.sha256(raw).hexdigest(),
        'bytes': len(raw),
        'textures': len(gltf.get('images', [])),
        'nodes': NODES,
        'triangles': tris,
        'triangles_assembled': assembled_tris,
        'bounds_m': bounds,
        'assembled_extents_m': {'width_x': width_x, 'height_y': height_y, 'length_z': length_z},
        'rotor_radius_m': rotor_radius,
        'duct_inner_radius_m': rotors.DUCT_INNER_R,
        'eye_radius_m': eye_radius,
        'rotorOffsets': [list(o) for o in rotors.ROTOR_OFFSETS],
        'eyeOffset': list(rotors.EYE_OFFSET),
    }


def write_docs(meta):
    DOC.mkdir(parents=True, exist_ok=True)
    prior_path = DOC / 'asset.json'
    prior = json.loads(prior_path.read_text()) if prior_path.exists() else {}
    meta['consecutive_builds_identical'] = prior.get('sha256') == meta['sha256']
    prior_path.write_text(json.dumps(meta, indent=2) + '\n')

    ext = meta['assembled_extents_m']
    readme = f"""# Rogue 2033 Security Drone (`public/models/drone.glb`)

Reproducible hard-surface quad-rotor security drone authored in Blender {meta['blender']} (`scripts/drone/`).

## Build & Render

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/drone/build.py
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/drone/render.py
```

## Measured Asset Stats

- **File:** `{meta['asset']}` ({meta['bytes']:,} bytes, SHA-256 `{meta['sha256'][:12]}...`)
- **Textures:** {meta['textures']} embedded {textures.SIZE}x{textures.SIZE} PNG maps (albedo, AO/roughness/metallic, Sobel normal, emissive)
- **Triangles (single assembled drone):** {meta['triangles_assembled']:,} (`drone_body`: {meta['triangles']['drone_body']:,}, `drone_plate`: {meta['triangles']['drone_plate']:,}, `drone_eye`: {meta['triangles']['drone_eye']:,}, `drone_rotor` x4: {meta['triangles']['drone_rotor']:,} each)
- **Assembled extents:** {ext['width_x']:.2f} m wide x {ext['height_y']:.2f} m high x {ext['length_z']:.2f} m long (facing `-Z`)
- **Rotor bore clearance:** blade radius {meta['rotor_radius_m']:.3f} m inside {meta['duct_inner_radius_m']:.3f} m inner duct bore
- **Eye lens radius:** {meta['eye_radius_m']:.3f} m at `eyeOffset = {meta['eyeOffset']}`
"""
    (DOC / 'README.md').write_text(readme)


if __name__ == '__main__':
    build()
    meta = inspect_glb(OUT)
    write_docs(meta)
    print('[drone]', json.dumps(meta))
