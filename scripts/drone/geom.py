"""Coordinate helpers and bmesh primitives for the Halaverga security drone.

All geometry is authored in Three.js meters (facing -Z, +Y up, +X right)
and converted to Blender axes via v3(x, y, z) -> (x, -z, y), so glTF
export_yup=True maps it back to Three.js space identically.
"""
from math import cos, pi, radians, sin
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector
import textures

TILE_INDEX = {name: i for i, name in enumerate(textures.TILES.keys())}


def v3(x, y, z):
    """Convert Three.js (x, y, z) to Blender (x, -z, y)."""
    return Vector((float(x), float(-z), float(y)))


def mat_three_to_blender(pos=(0, 0, 0), rot_xyz=(0, 0, 0)):
    """Build a Blender 4x4 transform matrix from Three.js position and XYZ Euler radians."""
    # Convert Three.js Euler XYZ to Blender space via basis change B = [[1,0,0],[0,0,-1],[0,1,0]]
    b_mat = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
    r3 = Euler(rot_xyz, 'XYZ').to_matrix()
    rb = b_mat @ r3 @ b_mat.transposed()
    m = rb.to_4x4()
    m.translation = v3(*pos)
    return m


def _tag_faces(faces, tile_layer, tile_name):
    idx = TILE_INDEX[tile_name]
    for f in faces:
        f[tile_layer] = idx


def add_box(bm, tile_layer, center, size, rot_xyz=(0, 0, 0), tile='armor_light'):
    """Add an axis-aligned or rotated box authored in Three.js coordinates."""
    sx, sy, sz = size
    # In Blender space, Three.js (sx, sy, sz) has extents (sx, sz, sy).
    scale = Matrix.Diagonal((sx, sz, sy, 1.0))
    xf = mat_three_to_blender(center, rot_xyz) @ scale
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=xf)
    verts = set(res['verts'])
    faces = [f for f in bm.faces if all(v in verts for v in f.verts)]
    _tag_faces(faces, tile_layer, tile)
    return faces


def add_bevel_box(bm, tile_layer, center, size, bevel=0.012, segments=1, rot_xyz=(0, 0, 0), tile='armor_light'):
    """Add a chamfered box with clean hard-surface bevels."""
    sx, sy, sz = size
    tmp = bmesh.new()
    scale = Matrix.Diagonal((sx, sz, sy, 1.0))
    bmesh.ops.create_cube(tmp, size=1.0, matrix=scale)
    if bevel > 0:
        bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=bevel, segments=segments,
                        profile=0.5, affect='EDGES', clamp_overlap=True)
    bmesh.ops.transform(tmp, matrix=mat_three_to_blender(center, rot_xyz), verts=tmp.verts)
    return _merge_temp(bm, tmp, tile_layer, tile)


def add_loft(bm, tile_layer, rings, tile='armor_light', cap_start=True, cap_end=True, smooth=False):
    """Loft a list of closed Three.js 3D point rings [(x,y,z), ...] with equal vertex counts."""
    n = len(rings[0])
    tmp = bmesh.new()
    vrings = []
    for ring in rings:
        vrings.append([tmp.verts.new(v3(*p)) for p in ring])
    for r0, r1 in zip(vrings, vrings[1:]):
        for i in range(n):
            j = (i + 1) % n
            f = tmp.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.smooth = smooth
    if cap_start:
        f = tmp.faces.new(list(reversed(vrings[0])))
        f.smooth = False
    if cap_end:
        f = tmp.faces.new(vrings[-1])
        f.smooth = False
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    return _merge_temp(bm, tmp, tile_layer, tile)


def add_cyl(bm, tile_layer, center, radius_top, radius_bot, height, segs=12,
            axis='Y', rot_xyz=(0, 0, 0), tile='steel', cap=True, smooth=True):
    """Add a cylinder along Three.js X, Y, or Z axis."""
    tmp = bmesh.new()
    bmesh.ops.create_cone(
        tmp, cap_ends=cap, cap_tris=False, segments=segs,
        radius1=radius_bot, radius2=radius_top, depth=height,
    )
    # create_cone aligns along Blender Z (= Three.js Y).
    ax_rot = {
        'Y': (0.0, 0.0, 0.0),
        'Z': (pi / 2, 0.0, 0.0),
        'X': (0.0, 0.0, -pi / 2),
    }[axis]
    m_ax = mat_three_to_blender((0, 0, 0), ax_rot)
    m_xf = mat_three_to_blender(center, rot_xyz) @ m_ax
    bmesh.ops.transform(tmp, matrix=m_xf, verts=tmp.verts)
    for f in tmp.faces:
        f.smooth = smooth
    return _merge_temp(bm, tmp, tile_layer, tile)


def add_tube(bm, tile_layer, points, radius, segs=8, tile='copper', cap=True, smooth=True):
    """Sweep a circular tube along a polyline of Three.js (x, y, z) points."""
    pts = [v3(*p) for p in points]
    tmp = bmesh.new()
    rings = []
    for idx, p in enumerate(pts):
        if idx == 0:
            t = (pts[1] - pts[0]).normalized()
        elif idx == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = ((pts[idx + 1] - pts[idx]).normalized() + (pts[idx] - pts[idx - 1]).normalized()).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.92 else Vector((1, 0, 0))
        u = t.cross(up).normalized()
        v = t.cross(u).normalized()
        ring = []
        for s in range(segs):
            a = 2.0 * pi * s / segs
            ring.append(tmp.verts.new(p + (u * cos(a) + v * sin(a)) * radius))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            f = tmp.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.smooth = smooth
    if cap:
        tmp.faces.new(list(reversed(rings[0])))
        tmp.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    return _merge_temp(bm, tmp, tile_layer, tile)


def add_strut(bm, tile_layer, p0, p1, width, height=None, tile='chassis'):
    """Add a rectangular beam connecting two Three.js 3D points p0 -> p1."""
    height = width if height is None else height
    a, b = v3(*p0), v3(*p1)
    diff = b - a
    length = diff.length
    if length < 1e-5:
        return []
    mid = (a + b) * 0.5
    quat = diff.normalized().to_track_quat('Z', 'Y')
    xf = Matrix.Translation(mid) @ quat.to_matrix().to_4x4() @ Matrix.Diagonal((width, height, length, 1.0))
    tmp = bmesh.new()
    bmesh.ops.create_cube(tmp, size=1.0, matrix=xf)
    return _merge_temp(bm, tmp, tile_layer, tile)


def add_rivet_row(bm, tile_layer, p0, p1, count, radius=0.011, height=0.008, normal_axis='Y', tile='steel'):
    """Place a row of flush hexagonal rivets between p0 and p1 in Three.js space."""
    for k in range(count):
        t = 0.5 if count == 1 else k / (count - 1)
        pos = (p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t)
        add_cyl(bm, tile_layer, pos, radius * 0.85, radius, height, segs=6, axis=normal_axis, tile=tile, smooth=False)


def _merge_temp(bm, tmp, tile_layer, tile_name):
    """Copy geometry from tmp bmesh into bm and tag every new face with tile_name."""
    idx = TILE_INDEX[tile_name]
    vmap = [bm.verts.new(v.co) for v in tmp.verts]
    new_faces = []
    for f in tmp.faces:
        try:
            nf = bm.faces.new([vmap[v.index] for v in f.verts])
            nf.smooth = f.smooth
            nf[tile_layer] = idx
            new_faces.append(nf)
        except ValueError:
            pass
    tmp.free()
    return new_faces


def finish_mesh(name, bm, tile_layer, material, uv_scale=1.35, weighted=True):
    """Finalize bmesh into a Blender object with outward normals, UVs, and optional WeightedNormal."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    textures.box_uv(bm, tile_layer, scale=uv_scale)

    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material)
    me.use_auto_smooth = True
    me.auto_smooth_angle = radians(34)

    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    if weighted:
        mod = obj.modifiers.new('WeightedNormal', 'WEIGHTED_NORMAL')
        mod.mode = 'FACE_AREA'
        mod.weight = 50
        mod.keep_sharp = True
        dg = bpy.context.evaluated_depsgraph_get()
        eval_me = bpy.data.meshes.new_from_object(
            obj.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg,
        )
        obj.modifiers.remove(mod)
        old = obj.data
        obj.data = eval_me
        eval_me.name = name
        bpy.data.meshes.remove(old)
    return obj
