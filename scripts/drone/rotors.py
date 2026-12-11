"""Open-frame truss arms, octagonal ducted fan shrouds, 7-blade rotor, and domed eye lens."""
from math import cos, pi, radians, sin
import bmesh
import geom

# Shared rotor hub coordinates in Three.js space (matching src/world/droneMesh.ts).
ROTOR_OFFSETS = [
    (-0.72, 0.02, -0.43),
    (0.72, 0.02, -0.43),
    (-0.72, 0.02, 0.45),
    (0.72, 0.02, 0.45),
]
EYE_OFFSET = (0.0, -0.01, -0.64)

DUCT_OUTER_R = 0.288
DUCT_INNER_R = 0.228
DUCT_HALF_H = 0.066


def build_arms_and_ducts(bm, tile_layer):
    """Add 4 twin-chord X-brace truss arms and 4 chamfered octagonal ducted shrouds to drone_body."""
    for cx, cy, cz in ROTOR_OFFSETS:
        sx = 1.0 if cx > 0 else -1.0
        sz = 1.0 if cz > 0 else -1.0
        _add_truss_arm(bm, tile_layer, sx, sz, cx, cy, cz)
        _add_octagonal_duct(bm, tile_layer, cx, cy, cz)


def _add_truss_arm(bm, tile_layer, sx, sz, cx, cy, cz):
    # Inner root anchor on hull cheek, outer anchor on inner edge of octagonal duct
    dx, dz = cx - sx * 0.34, cz - sz * 0.18
    dist = (dx * dx + dz * dz) ** 0.5
    ux, uz = dx / dist, dz / dist
    # Perpendicular horizontal offset for twin-rail open truss
    px, pz = -uz * 0.042, ux * 0.042

    p_in = (sx * 0.33, cy, sz * 0.18)
    p_out = (cx - ux * (DUCT_OUTER_R - 0.03), cy, cz - uz * (DUCT_OUTER_R - 0.03))
    p_mid = ((p_in[0] + p_out[0]) * 0.5, cy, (p_in[2] + p_out[2]) * 0.5)

    # Reinforced hull root collar
    geom.add_bevel_box(bm, tile_layer, p_in, (0.11, 0.13, 0.11), bevel=0.010, tile='armor_dark')

    # 4 longitudinal truss chords (top/bottom x left/right)
    for hy in (-0.042, 0.042):
        for side in (-1, 1):
            a = (p_in[0] + px * side, cy + hy, p_in[2] + pz * side)
            b = (p_out[0] + px * side, cy + hy, p_out[2] + pz * side)
            geom.add_strut(bm, tile_layer, a, b, 0.022, 0.022, tile='chassis')

    # Vertical stanchions and diagonal X-braces along both sides of the open truss
    for side in (-1, 1):
        ox, oz = px * side, pz * side
        in_lo = (p_in[0] + ox, cy - 0.042, p_in[2] + oz)
        in_hi = (p_in[0] + ox, cy + 0.042, p_in[2] + oz)
        mid_lo = (p_mid[0] + ox, cy - 0.042, p_mid[2] + oz)
        mid_hi = (p_mid[0] + ox, cy + 0.042, p_mid[2] + oz)
        out_lo = (p_out[0] + ox, cy - 0.042, p_out[2] + oz)
        out_hi = (p_out[0] + ox, cy + 0.042, p_out[2] + oz)
        geom.add_strut(bm, tile_layer, mid_lo, mid_hi, 0.018, 0.018, tile='steel')
        geom.add_strut(bm, tile_layer, in_lo, mid_hi, 0.015, 0.015, tile='chassis')
        geom.add_strut(bm, tile_layer, in_hi, mid_lo, 0.015, 0.015, tile='chassis')
        geom.add_strut(bm, tile_layer, mid_lo, out_hi, 0.015, 0.015, tile='chassis')
        geom.add_strut(bm, tile_layer, mid_hi, out_lo, 0.015, 0.015, tile='chassis')

    # Top and bottom cross-ties at midpoint
    for hy in (-0.042, 0.042):
        geom.add_strut(bm, tile_layer,
                       (p_mid[0] - px, cy + hy, p_mid[2] - pz),
                       (p_mid[0] + px, cy + hy, p_mid[2] + pz),
                       0.016, 0.016, tile='steel')


def _add_octagonal_duct(bm, tile_layer, cx, cy, cz):
    # Outer chamfered octagonal armor shroud (8 flat outer walls, rotated by pi/8 so flats align cleanly)
    n_out = 8
    y_bot, y_top = cy - DUCT_HALF_H, cy + DUCT_HALF_H
    y_c_bot, y_c_top = y_bot + 0.016, y_top - 0.016

    def oct_ring(r, y):
        return [(cx + cos(pi / 8 + 2 * pi * i / n_out) * r, y,
                 cz + sin(pi / 8 + 2 * pi * i / n_out) * r) for i in range(n_out)]

    # Outer faceted wall with top and bottom chamfers
    geom.add_loft(bm, tile_layer, [
        oct_ring(DUCT_OUTER_R - 0.018, y_bot),
        oct_ring(DUCT_OUTER_R, y_c_bot),
        oct_ring(DUCT_OUTER_R, y_c_top),
        oct_ring(DUCT_OUTER_R - 0.018, y_top),
    ], tile='armor_light', cap_start=False, cap_end=False, smooth=False)

    # Top and bottom deck rings (16 segments bridged from inner bore to octagonal rim)
    n_in = 16

    def inner_ring(r, y):
        return [(cx + cos(pi / 8 + 2 * pi * i / n_in) * r, y,
                 cz + sin(pi / 8 + 2 * pi * i / n_in) * r) for i in range(n_in)]

    def oct_ring_16(r, y):
        # 16 vertices lying exactly on the 8-sided octagon (corners + midpoints)
        pts = []
        for i in range(n_out):
            a0 = pi / 8 + 2 * pi * i / n_out
            a1 = pi / 8 + 2 * pi * ((i + 1) % n_out) / n_out
            p0 = (cx + cos(a0) * r, y, cz + sin(a0) * r)
            p1 = (cx + cos(a1) * r, y, cz + sin(a1) * r)
            pts.append(p0)
            pts.append(((p0[0] + p1[0]) * 0.5, y, (p0[2] + p1[2]) * 0.5))
        return pts

    # Top rim lip
    geom.add_loft(bm, tile_layer, [
        oct_ring_16(DUCT_OUTER_R - 0.018, y_top),
        inner_ring(DUCT_INNER_R, y_top),
    ], tile='armor_dark', cap_start=False, cap_end=False, smooth=False)

    # Bottom rim lip
    geom.add_loft(bm, tile_layer, [
        inner_ring(DUCT_INNER_R, y_bot),
        oct_ring_16(DUCT_OUTER_R - 0.018, y_bot),
    ], tile='armor_dark', cap_start=False, cap_end=False, smooth=False)

    # Smooth 16-segment dark inner bore tunnel
    geom.add_loft(bm, tile_layer, [
        inner_ring(DUCT_INNER_R, y_top),
        inner_ring(DUCT_INNER_R, y_bot),
    ], tile='dark_vent', cap_start=False, cap_end=False, smooth=True)

    # 8 top + 8 bottom flush steel corner rivets per duct
    r_riv = (DUCT_OUTER_R - 0.022 + DUCT_INNER_R) * 0.5 + 0.010
    for i in range(n_out):
        a = pi / 8 + 2 * pi * i / n_out
        rx, rz = cx + cos(a) * r_riv, cz + sin(a) * r_riv
        geom.add_cyl(bm, tile_layer, (rx, y_top + 0.004, rz), 0.008, 0.010, 0.008,
                     segs=6, axis='Y', tile='steel', smooth=False)
        geom.add_cyl(bm, tile_layer, (rx, y_bot - 0.004, rz), 0.010, 0.008, 0.008,
                     segs=6, axis='Y', tile='steel', smooth=False)

    # 4 internal stator vanes + lower motor hub
    geom.add_cyl(bm, tile_layer, (cx, cy - 0.024, cz), 0.062, 0.056, 0.064,
                 segs=12, axis='Y', tile='chassis', smooth=True)
    for k in range(4):
        a = k * pi / 2 + pi / 4
        vx, vz = cos(a) * DUCT_INNER_R, sin(a) * DUCT_INNER_R
        geom.add_strut(bm, tile_layer, (cx, cy - 0.032, cz), (cx + vx, cy - 0.032, cz + vz),
                       0.018, 0.014, tile='chassis')


def build_rotor_mesh(bm, tile_layer):
    """Build origin-centered 7-blade ducted fan rotor (drone_rotor), strictly <= 0.226 m radius."""
    # Machined central spinner hub + cap bolt
    geom.add_cyl(bm, tile_layer, (0.0, 0.0, 0.0), 0.056, 0.066, 0.044,
                 segs=12, axis='Y', tile='steel', smooth=True)
    geom.add_cyl(bm, tile_layer, (0.0, 0.026, 0.0), 0.024, 0.036, 0.014,
                 segs=6, axis='Y', tile='armor_dark', smooth=False)

    # 7 pitched wide-chord industrial fan blades (r = 0.062 .. 0.224 m < 0.238 m inner bore)
    n_blades = 7
    for k in range(n_blades):
        ang = 2.0 * pi * k / n_blades
        ca, sa = cos(ang), sin(ang)
        # Radial direction u=(ca, 0, sa), chord perpendicular t=(-sa, 0, ca)
        # Blade stations along radius with twist pitch (~26 deg at root to ~18 deg at tip)
        stations = [
            (0.056, 0.023, 0.008, radians(28)),
            (0.138, 0.040, 0.006, radians(22)),
            (0.214, 0.036, 0.004, radians(16)),
        ]
        rings = []
        for r, half_c, half_t, pitch in stations:
            cp, sp = cos(pitch), sin(pitch)
            # 4-point thin airfoil cross-section in local (chord, thick)
            prof = [(-half_c, 0.0), (0.0, half_t), (half_c, 0.0), (0.0, -half_t)]
            ring = []
            for lc, lt in prof:
                # Rotate profile by pitch around radial axis
                wc = lc * cp - lt * sp
                wy = lc * sp + lt * cp
                x = ca * r - sa * wc
                z = sa * r + ca * wc
                ring.append((x, wy, z))
            rings.append(ring)
        geom.add_loft(bm, tile_layer, rings, tile='armor_dark', cap_start=True, cap_end=True, smooth=False)


def build_eye_mesh(material):
    """Build origin-centered convex domed eye lens (drone_eye), R=0.225 m protruding along -Z."""
    bm = bmesh.new()
    # Create UV sphere in Blender space, bulge along Blender +Y (= Three.js -Z) so it reads cleanly from below and 3/4.
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=0.225)
    for v in bm.verts:
        if v.co.y >= 0:
            v.co.y *= 0.62   # 0.225 * 0.62 = 0.140 m convex protrusion toward -Z
        else:
            v.co.y *= 0.18   # shallow backing inside optic collar
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True

    me = __import__('bpy').data.meshes.new('drone_eye')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material)
    obj = __import__('bpy').data.objects.new('drone_eye', me)
    __import__('bpy').context.scene.collection.objects.link(obj)
    return obj
