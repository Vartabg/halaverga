"""Faceted hexagonal hull, recessed top reactor bay, and removable dorsal plate."""
import geom


def _hex_ring(z, half_w, y_bot, y_mid_lo, y_mid_hi, y_top, top_w_ratio=0.72, bot_w_ratio=0.68):
    """8-point faceted octagonal/hexagonal cross-section ring in Three.js space."""
    tw = half_w * top_w_ratio
    bw = half_w * bot_w_ratio
    return [
        (-tw, y_top, z),
        (tw, y_top, z),
        (half_w, y_mid_hi, z),
        (half_w, y_mid_lo, z),
        (bw, y_bot, z),
        (-bw, y_bot, z),
        (-half_w, y_mid_lo, z),
        (-half_w, y_mid_hi, z),
    ]


def build_hull(bm, tile_layer):
    """Add main faceted hexagonal hull body and recessed exposed reactor bay to bm."""
    # Main fuselage loft (nose at z=-0.62 to tail at z=+0.56).
    # Top sits at y=+0.175 in the midsection so the recessed reactor bay and removable plate seat cleanly.
    rings = [
        _hex_ring(-0.62, 0.25, -0.17, -0.09, 0.10, 0.15, 0.68, 0.65),
        _hex_ring(-0.46, 0.36, -0.23, -0.12, 0.12, 0.18, 0.72, 0.66),
        _hex_ring(-0.24, 0.42, -0.27, -0.13, 0.12, 0.175, 0.78, 0.68),
        _hex_ring(0.18, 0.42, -0.27, -0.13, 0.12, 0.175, 0.78, 0.68),
        _hex_ring(0.42, 0.36, -0.23, -0.11, 0.11, 0.18, 0.74, 0.66),
        _hex_ring(0.56, 0.27, -0.16, -0.08, 0.09, 0.15, 0.70, 0.64),
    ]
    geom.add_loft(bm, tile_layer, rings, tile='armor_light', cap_start=True, cap_end=True, smooth=False)

    # Lower armored belly keel pan (dark cast-iron slate)
    belly_rings = [
        _hex_ring(-0.46, 0.24, -0.275, -0.245, -0.21, -0.19, 0.88, 0.76),
        _hex_ring(-0.18, 0.30, -0.31, -0.275, -0.23, -0.21, 0.88, 0.76),
        _hex_ring(0.22, 0.30, -0.31, -0.275, -0.23, -0.21, 0.88, 0.76),
        _hex_ring(0.44, 0.23, -0.265, -0.235, -0.20, -0.18, 0.88, 0.76),
    ]
    geom.add_loft(bm, tile_layer, belly_rings, tile='armor_dark', cap_start=True, cap_end=True, smooth=False)

    # Side armor cheek strakes (give strong faceted industrial silhouette)
    for sx in (-1, 1):
        geom.add_bevel_box(bm, tile_layer, (sx * 0.405, 0.01, -0.18), (0.06, 0.16, 0.34),
                           bevel=0.012, rot_xyz=(0.0, sx * 0.12, sx * -0.14), tile='armor_dark')
        geom.add_bevel_box(bm, tile_layer, (sx * 0.395, 0.01, 0.22), (0.06, 0.15, 0.30),
                           bevel=0.012, rot_xyz=(0.0, sx * -0.14, sx * -0.14), tile='armor_dark')
        # Recessed chassis frame band along lower cheek
        geom.add_box(bm, tile_layer, (sx * 0.37, -0.16, 0.02), (0.05, 0.07, 0.62), tile='chassis')

    # Forward dorsal brow cowl (stays attached to body ahead of removable plate)
    geom.add_bevel_box(bm, tile_layer, (0.0, 0.195, -0.46), (0.44, 0.075, 0.22),
                       bevel=0.014, rot_xyz=(0.24, 0.0, 0.0), tile='armor_dark')
    # Aft dorsal bulkhead collar (behind removable plate)
    geom.add_bevel_box(bm, tile_layer, (0.0, 0.185, 0.45), (0.46, 0.075, 0.16),
                       bevel=0.012, rot_xyz=(-0.18, 0.0, 0.0), tile='armor_dark')

    # --- Recessed Top Reactor Bay (revealed when drone_plate blows off) ---
    # Raised perimeter coaming frame around bay (x: +-0.26, z: -0.26..+0.30)
    geom.add_box(bm, tile_layer, (0.0, 0.185, -0.28), (0.56, 0.045, 0.05), tile='chassis')
    geom.add_box(bm, tile_layer, (0.0, 0.185, 0.32), (0.56, 0.045, 0.05), tile='chassis')
    for sx in (-1, 1):
        geom.add_box(bm, tile_layer, (sx * 0.275, 0.185, 0.02), (0.055, 0.045, 0.62), tile='chassis')
        geom.add_rivet_row(bm, tile_layer, (sx * 0.28, 0.212, -0.24), (sx * 0.28, 0.212, 0.28),
                           count=5, radius=0.010, height=0.008, normal_axis='Y', tile='steel')

    # Dark recessed bay floor
    geom.add_box(bm, tile_layer, (0.0, 0.165, 0.02), (0.50, 0.02, 0.54), tile='dark_vent')

    # Glowing amber-orange central reactor core window
    geom.add_bevel_box(bm, tile_layer, (0.0, 0.188, 0.02), (0.24, 0.036, 0.30),
                       bevel=0.008, tile='core_glow')
    # Steel containment cage ribs across the glowing reactor core
    for iz in (-0.09, -0.03, 0.03, 0.09):
        geom.add_box(bm, tile_layer, (0.0, 0.209, iz + 0.02), (0.255, 0.010, 0.014), tile='steel')
    for sx in (-1, 1):
        geom.add_box(bm, tile_layer, (sx * 0.125, 0.202, 0.02), (0.016, 0.022, 0.31), tile='steel')

    # Flanking capacitor blocks & copper bus bars inside bay
    for sx in (-1, 1):
        geom.add_bevel_box(bm, tile_layer, (sx * 0.195, 0.188, -0.11), (0.075, 0.038, 0.14),
                           bevel=0.006, tile='armor_dark')
        geom.add_bevel_box(bm, tile_layer, (sx * 0.195, 0.188, 0.15), (0.075, 0.038, 0.14),
                           bevel=0.006, tile='armor_dark')
        # Two curved copper coolant pipes per side
        geom.add_tube(bm, tile_layer, [
            (sx * 0.13, 0.195, -0.12),
            (sx * 0.17, 0.212, -0.04),
            (sx * 0.17, 0.212, 0.08),
            (sx * 0.13, 0.195, 0.16),
        ], radius=0.012, segs=6, tile='copper')
        # Forward/aft graphite conduit jumper
        geom.add_tube(bm, tile_layer, [
            (sx * 0.22, 0.190, -0.22),
            (sx * 0.22, 0.210, -0.17),
            (sx * 0.14, 0.210, -0.15),
        ], radius=0.010, segs=6, tile='chassis')
        geom.add_tube(bm, tile_layer, [
            (sx * 0.22, 0.190, 0.26),
            (sx * 0.22, 0.210, 0.21),
            (sx * 0.14, 0.210, 0.19),
        ], radius=0.010, segs=6, tile='chassis')


def build_plate(bm, tile_layer):
    """Build removable 3-panel faceted dorsal carapace (drone_plate)."""
    # Center raised spine carapace panel (covers reactor core cleanly at y=0.22..0.30)
    spine_rings = [
        [(-0.14, 0.215, -0.35), (0.14, 0.215, -0.35), (0.18, 0.240, -0.35), (-0.18, 0.240, -0.35)],
        [(-0.18, 0.220, -0.16), (0.18, 0.220, -0.16), (0.16, 0.295, -0.16), (-0.16, 0.295, -0.16)],
        [(-0.18, 0.220, 0.18), (0.18, 0.220, 0.18), (0.16, 0.295, 0.18), (-0.16, 0.295, 0.18)],
        [(-0.14, 0.215, 0.38), (0.14, 0.215, 0.38), (0.12, 0.255, 0.38), (-0.12, 0.255, 0.38)],
    ]
    geom.add_loft(bm, tile_layer, spine_rings, tile='armor_light', cap_start=True, cap_end=True, smooth=False)

    # Twin angled flank armor plates hugging the center spine
    for sx in (-1, 1):
        flank_rings = [
            [(sx * 0.15, 0.215, -0.30), (sx * 0.28, 0.195, -0.30),
             (sx * 0.28, 0.218, -0.30), (sx * 0.16, 0.245, -0.30)],
            [(sx * 0.16, 0.218, -0.12), (sx * 0.33, 0.195, -0.12),
             (sx * 0.32, 0.230, -0.12), (sx * 0.16, 0.278, -0.12)],
            [(sx * 0.16, 0.218, 0.18), (sx * 0.33, 0.195, 0.18),
             (sx * 0.32, 0.230, 0.18), (sx * 0.16, 0.278, 0.18)],
            [(sx * 0.14, 0.215, 0.34), (sx * 0.27, 0.195, 0.34),
             (sx * 0.26, 0.218, 0.34), (sx * 0.14, 0.245, 0.34)],
        ]
        if sx < 0:
            flank_rings = [list(reversed(r)) for r in flank_rings]
        geom.add_loft(bm, tile_layer, flank_rings, tile='armor_dark', cap_start=True, cap_end=True, smooth=False)

        # Recessed seam rib between spine and flank
        geom.add_box(bm, tile_layer, (sx * 0.165, 0.265, 0.02), (0.018, 0.022, 0.56), tile='chassis')

        # Twin aft oxidized copper dorsal vent strips
        for k in range(3):
            vz = 0.18 + k * 0.048
            geom.add_box(bm, tile_layer, (sx * 0.22, 0.242 - k * 0.005, vz),
                         (0.085, 0.016, 0.026), rot_xyz=(-0.15, 0.0, sx * -0.22), tile='copper')

        # Steel latch rivets on the removable carapace
        geom.add_rivet_row(bm, tile_layer, (sx * 0.12, 0.298, -0.14), (sx * 0.12, 0.298, 0.16),
                           count=3, radius=0.010, height=0.009, normal_axis='Y', tile='steel')

    # Forward armored visor ridge cap on top of spine
    geom.add_bevel_box(bm, tile_layer, (0.0, 0.298, -0.02), (0.14, 0.026, 0.22),
                       bevel=0.007, tile='armor_dark')
