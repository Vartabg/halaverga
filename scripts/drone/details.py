"""Front optic collar, chin bumper, rangefinder pod, side radiators, rear exhausts, battery, antenna, skids."""
from math import cos, pi, sin
import geom


def build_details(bm, tile_layer):
    """Add all exterior industrial details to the main drone_body bmesh."""
    _front_optic_and_chin(bm, tile_layer)
    _side_radiators(bm, tile_layer)
    _rear_exhausts_and_battery(bm, tile_layer)
    _antenna_and_skids(bm, tile_layer)


def _front_optic_and_chin(bm, tile_layer):
    # Hooded circular front optic collar: outer R=0.275, inner R=0.228, stops at z=-0.64
    # so the bold convex eye dome (at z=-0.64, protruding to -0.78) is unoccluded head-on and from below.
    segs = 16
    cy = -0.01
    z_back, z_front = -0.54, -0.64
    r_out_b, r_out_f = 0.285, 0.272
    r_in = 0.228

    # Build thick ring via 4 lofted loops: back-outer -> front-outer -> front-inner -> back-inner
    def circle(r, z):
        return [(cos(2 * pi * i / segs) * r, cy + sin(2 * pi * i / segs) * r, z) for i in range(segs)]

    geom.add_loft(bm, tile_layer, [circle(r_out_b, z_back), circle(r_out_f, z_front)],
                  tile='armor_dark', cap_start=False, cap_end=False, smooth=True)
    geom.add_loft(bm, tile_layer, [circle(r_out_f, z_front), circle(r_in, z_front)],
                  tile='steel', cap_start=False, cap_end=False, smooth=False)
    geom.add_loft(bm, tile_layer, [circle(r_in, z_front), circle(r_in, z_back)],
                  tile='dark_vent', cap_start=False, cap_end=False, smooth=True)

    # 8 steel perimeter bezel bolts around optic collar
    for k in range(8):
        a = pi / 8 + k * pi / 4
        bx, by = cos(a) * 0.250, cy + sin(a) * 0.250
        geom.add_cyl(bm, tile_layer, (bx, by, z_front - 0.004), 0.009, 0.011, 0.012,
                     segs=6, axis='Z', tile='steel', smooth=False)

    # Sloped upper armored hood visor above the optic (stays above y=+0.23 so eye is never occluded)
    geom.add_bevel_box(bm, tile_layer, (0.0, 0.245, -0.60), (0.36, 0.042, 0.14),
                       bevel=0.009, rot_xyz=(0.22, 0.0, 0.0), tile='armor_light')

    # U-shaped armored chin bumper guard tucked cleanly underneath optic collar
    geom.add_tube(bm, tile_layer, [
        (-0.24, -0.17, -0.53),
        (-0.21, -0.26, -0.61),
        (-0.11, -0.285, -0.64),
        (0.11, -0.285, -0.64),
        (0.21, -0.26, -0.61),
        (0.24, -0.17, -0.53),
    ], radius=0.020, segs=8, tile='chassis')
    # Bumper center skid plate
    geom.add_bevel_box(bm, tile_layer, (0.0, -0.28, -0.62), (0.20, 0.030, 0.060),
                       bevel=0.006, tile='armor_dark')

    # Lower-right secondary rangefinder / LIDAR sensor pod
    geom.add_bevel_box(bm, tile_layer, (0.30, -0.165, -0.53), (0.115, 0.095, 0.14),
                       bevel=0.010, tile='armor_dark')
    geom.add_cyl(bm, tile_layer, (0.30, -0.165, -0.605), 0.034, 0.038, 0.022,
                 segs=10, axis='Z', tile='steel', smooth=True)
    geom.add_cyl(bm, tile_layer, (0.30, -0.165, -0.615), 0.025, 0.025, 0.010,
                 segs=10, axis='Z', tile='dark_vent', smooth=True)


def _side_radiators(bm, tile_layer):
    # Twin side 9-fin oxidized copper radiator stacks recessed in armor frames
    for sx in (-1, 1):
        # Outer dark frame top/bottom rails
        geom.add_box(bm, tile_layer, (sx * 0.425, 0.075, 0.06), (0.06, 0.024, 0.30), tile='chassis')
        geom.add_box(bm, tile_layer, (sx * 0.425, -0.095, 0.06), (0.06, 0.024, 0.30), tile='chassis')
        geom.add_box(bm, tile_layer, (sx * 0.41, -0.01, 0.06), (0.03, 0.15, 0.27), tile='dark_vent')
        # 9 vertical oxidized copper cooling fins
        for k in range(9):
            fz = -0.06 + k * 0.030
            geom.add_box(bm, tile_layer, (sx * 0.442, -0.01, fz), (0.048, 0.145, 0.011), tile='copper')


def _rear_exhausts_and_battery(bm, tile_layer):
    # Twin rear louvered exhaust nacelles (left & right upper-aft)
    for sx in (-1, 1):
        geom.add_bevel_box(bm, tile_layer, (sx * 0.22, 0.055, 0.54), (0.17, 0.14, 0.13),
                           bevel=0.012, tile='armor_dark')
        geom.add_box(bm, tile_layer, (sx * 0.22, 0.055, 0.595), (0.13, 0.10, 0.03), tile='dark_vent')
        # 4 angled exhaust louver slats
        for k in range(4):
            ly = 0.018 + k * 0.025
            geom.add_box(bm, tile_layer, (sx * 0.22, ly, 0.608), (0.125, 0.011, 0.022),
                         rot_xyz=(0.35, 0.0, 0.0), tile='steel')

    # Central rear armored battery cartridge
    geom.add_bevel_box(bm, tile_layer, (0.0, -0.065, 0.575), (0.24, 0.175, 0.14),
                       bevel=0.014, tile='armor_light')
    geom.add_box(bm, tile_layer, (0.0, -0.065, 0.642), (0.18, 0.045, 0.02), tile='chassis')
    geom.add_rivet_row(bm, tile_layer, (-0.08, -0.005, 0.646), (0.08, -0.005, 0.646),
                       count=3, radius=0.009, height=0.008, normal_axis='Z', tile='steel')

    # Twin curved copper jumper hoses from battery cartridge into rear hull
    for sx in (-1, 1):
        geom.add_tube(bm, tile_layer, [
            (sx * 0.11, -0.03, 0.59),
            (sx * 0.16, -0.04, 0.61),
            (sx * 0.18, -0.09, 0.56),
            (sx * 0.14, -0.11, 0.49),
        ], radius=0.014, segs=6, tile='copper')


def _antenna_and_skids(bm, tile_layer):
    # Rear-left raked comms antenna with machined base mount
    geom.add_cyl(bm, tile_layer, (-0.23, 0.20, 0.37), 0.022, 0.028, 0.045,
                 segs=8, axis='Y', tile='steel', smooth=True)
    geom.add_tube(bm, tile_layer, [
        (-0.23, 0.22, 0.37),
        (-0.26, 0.40, 0.43),
        (-0.29, 0.58, 0.49),
    ], radius=0.009, segs=6, tile='chassis')
    geom.add_cyl(bm, tile_layer, (-0.29, 0.59, 0.493), 0.013, 0.013, 0.025,
                 segs=6, axis='Y', tile='steel', smooth=False)

    # Twin angled ventral landing skids with 4 hydraulic struts
    for sx in (-1, 1):
        # Main skid runner rail with upturned front toe and rear foot
        geom.add_tube(bm, tile_layer, [
            (sx * 0.29, -0.37, -0.35),
            (sx * 0.29, -0.42, -0.25),
            (sx * 0.29, -0.42, 0.28),
            (sx * 0.29, -0.39, 0.34),
        ], radius=0.020, segs=8, tile='chassis')
        # Skid wear pads
        geom.add_box(bm, tile_layer, (sx * 0.29, -0.435, -0.14), (0.042, 0.018, 0.11), tile='steel')
        geom.add_box(bm, tile_layer, (sx * 0.29, -0.435, 0.16), (0.042, 0.018, 0.11), tile='steel')
        # Forward and aft angled hydraulic struts
        geom.add_strut(bm, tile_layer, (sx * 0.20, -0.25, -0.18), (sx * 0.29, -0.42, -0.16),
                       0.024, 0.024, tile='steel')
        geom.add_strut(bm, tile_layer, (sx * 0.20, -0.25, 0.18), (sx * 0.29, -0.42, 0.16),
                       0.024, 0.024, tile='steel')
        # Upper hydraulic damper sleeves
        geom.add_strut(bm, tile_layer, (sx * 0.20, -0.25, -0.18), (sx * 0.245, -0.335, -0.17),
                       0.036, 0.036, tile='armor_dark')
        geom.add_strut(bm, tile_layer, (sx * 0.20, -0.25, 0.18), (sx * 0.245, -0.335, 0.17),
                       0.036, 0.036, tile='armor_dark')
