"""Deterministic 512x512 weathered PBR atlas for public/models/drone.glb.

Generates four PNGs with fixed zlib compression and zero timestamps:
  - drone_albedo.png (sRGB)
  - drone_mr.png (Non-Color: R=AO, G=Roughness, B=Metallic)
  - drone_normal.png (Non-Color: tangent-space Sobel normal map)
  - drone_emit.png (sRGB: glowing orange reactor lattice + subtle accents)

Atlas layout (y=0 at top of PNG, Blender UV v = 1 - y/SIZE):
  - Top-left     (0..255,   0..255): armor_light (#66727f weathered slate-gunmetal)
  - Top-right    (256..511, 0..255): armor_dark  (#444d57 dark cast-iron slate)
  - Bottom-left  (0..255, 256..511): chassis     (#262b31 dark structural steel)
  - Bottom-right (256..511, 256..511) split into four 128x128 sub-tiles:
      * steel     (256..383, 256..383): #b6bec4 brushed steel rivets/struts/hubs
      * copper    (384..511, 256..383): #cc7a42 oxidized copper fins/hoses
      * core_glow (256..383, 384..511): amber-orange glowing reactor lattice
      * dark_vent (384..511, 384..511): #0e1013 matte duct bore / exhaust slats
"""
import struct
import zlib
from pathlib import Path
import numpy as np

SIZE = 384
SEED = 2033

# (x0, y0, x1, y1) in PNG pixel coordinates (y=0 is top).
TILES = {
    'armor_light': (0, 0, 192, 192),
    'armor_dark': (192, 0, 384, 192),
    'chassis': (0, 192, 192, 384),
    'steel': (192, 192, 288, 288),
    'copper': (288, 192, 384, 288),
    'core_glow': (192, 288, 288, 384),
    'dark_vent': (288, 288, 384, 384),
}


def tile_uv_bounds(name, inset=6):
    """Return (u0, v0, u1, v1) in Blender UV space (v=0 bottom, v=1 top) with safe inset."""
    x0, y0, x1, y1 = TILES[name]
    u0 = (x0 + inset) / SIZE
    u1 = (x1 - inset) / SIZE
    v0 = 1.0 - (y1 - inset) / SIZE
    v1 = 1.0 - (y0 + inset) / SIZE
    return u0, v0, u1, v1


def _hex(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32)


def _value_noise(h, w, cell, rng):
    """Deterministic bilinear value noise in [0, 1]."""
    gh, gw = max(2, h // cell + 2), max(2, w // cell + 2)
    grid = rng.random((gh, gw), dtype=np.float32)
    ys = np.arange(h, dtype=np.float32) / cell
    xs = np.arange(w, dtype=np.float32) / cell
    y0 = np.floor(ys).astype(int)
    x0 = np.floor(xs).astype(int)
    fy = ys - y0
    fx = xs - x0
    fy = fy * fy * (3.0 - 2.0 * fy)
    fx = fx * fx * (3.0 - 2.0 * fx)
    v00 = grid[y0[:, None], x0[None, :]]
    v10 = grid[y0[:, None], x0[None, :] + 1]
    v01 = grid[y0[:, None] + 1, x0[None, :]]
    v11 = grid[y0[:, None] + 1, x0[None, :] + 1]
    top = v00 * (1.0 - fx[None, :]) + v10 * fx[None, :]
    bot = v01 * (1.0 - fx[None, :]) + v11 * fx[None, :]
    return top * (1.0 - fy[:, None]) + bot * fy[:, None]


def _fbm(h, w, cells, rng):
    out = np.zeros((h, w), dtype=np.float32)
    amp, total = 1.0, 0.0
    for c in cells:
        out += amp * _value_noise(h, w, c, rng)
        total += amp
        amp *= 0.5
    return out / total


def write_png(path, rgb_u8):
    """Write an (H, W, 3) uint8 array as a deterministic RGB PNG."""
    h, w, _ = rgb_u8.shape
    raw = b''.join(b'\x00' + rgb_u8[y].tobytes() for y in range(h))

    def chunk(kind, data):
        return (struct.pack('>I', len(data)) + kind + data
                + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff))

    data = (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9))
            + chunk(b'IEND', b''))
    Path(path).write_bytes(data)


def _paint_armor(albedo, mr, height, tile, base_hex, dark_hex, rough_base, metal_val, rng):
    x0, y0, x1, y1 = TILES[tile]
    h, w = y1 - y0, x1 - x0
    base = _hex(base_hex)
    grime = _hex(dark_hex)
    rust = _hex('#7a5338')
    edge_steel = _hex('#b2bbc4')

    macro = _fbm(h, w, (48, 24, 12), rng)
    micro = _value_noise(h, w, 8, rng)
    # Vertical rain/oil streak pattern
    streak = _value_noise(h, w, 18, rng) * 0.65 + _value_noise(h, w, 9, rng) * 0.35
    streak = np.clip((streak - 0.60) * 2.0, 0.0, 1.0)

    # Recessed panel seam grid (2x2 sub-panels inside tile)
    yy, xx = np.mgrid[0:h, 0:w]
    seam = ((np.abs(xx - w // 2) <= 1) | (np.abs(yy - h // 2) <= 1)).astype(np.float32)
    bevel = (((np.abs(xx - w // 2) == 2) | (np.abs(yy - h // 2) == 2))).astype(np.float32)

    # Edge wear chips near panel seams
    wear = np.clip((macro - 0.56) * 3.5, 0.0, 1.0) * bevel
    # Subtle rust mottling
    rust_m = np.clip((macro * 0.75 + micro * 0.25 - 0.70) * 2.8, 0.0, 0.28)

    col = base[None, None, :] * (0.93 + 0.14 * macro[..., None] + 0.04 * (micro[..., None] - 0.5))
    col = col * (1.0 - 0.18 * streak[..., None]) + grime[None, None, :] * (0.18 * streak[..., None])
    col = col * (1.0 - rust_m[..., None]) + rust[None, None, :] * rust_m[..., None]
    col = col * (1.0 - 0.55 * seam[..., None]) + grime[None, None, :] * (0.55 * seam[..., None])
    col = col * (1.0 - 0.50 * wear[..., None]) + edge_steel[None, None, :] * (0.50 * wear[..., None])

    ao = np.clip(0.96 - 0.12 * streak - 0.30 * seam - 0.08 * (1.0 - macro), 0.50, 1.0)
    rough = np.clip(rough_base + 0.10 * (1.0 - macro) + 0.10 * streak - 0.18 * wear + 0.06 * rust_m, 0.28, 0.90)
    metal = np.clip(np.full((h, w), metal_val, dtype=np.float32) + 0.25 * wear - 0.12 * rust_m, 0.0, 0.95)
    ht = 0.5 + 0.06 * (macro - 0.5) + 0.02 * (micro - 0.5) - 0.34 * seam + 0.10 * bevel

    albedo[y0:y1, x0:x1] = np.clip(col, 0, 255)
    mr[y0:y1, x0:x1, 0] = ao * 255.0
    mr[y0:y1, x0:x1, 1] = rough * 255.0
    mr[y0:y1, x0:x1, 2] = metal * 255.0
    height[y0:y1, x0:x1] = ht


def _paint_subtiles(albedo, mr, height, emit, rng):
    # 1. Brushed steel
    x0, y0, x1, y1 = TILES['steel']
    h, w = y1 - y0, x1 - x0
    brush = _value_noise(h, w, 8, rng) * 0.5 + _value_noise(h, 4, 2, rng).repeat(w // 4, axis=1) * 0.5
    col = _hex('#b6bec4')[None, None, :] * (0.85 + 0.25 * brush[..., None])
    albedo[y0:y1, x0:x1] = np.clip(col, 0, 255)
    mr[y0:y1, x0:x1, 0] = (0.90 + 0.08 * brush) * 255.0
    mr[y0:y1, x0:x1, 1] = (0.28 + 0.16 * (1.0 - brush)) * 255.0
    mr[y0:y1, x0:x1, 2] = 0.88 * 255.0
    height[y0:y1, x0:x1] = 0.5 + 0.10 * (brush - 0.5)

    # 2. Oxidized copper radiator / hoses
    x0, y0, x1, y1 = TILES['copper']
    h, w = y1 - y0, x1 - x0
    n = _fbm(h, w, (24, 10, 4), rng)
    verdigris = np.clip((n - 0.66) * 2.5, 0.0, 0.28)
    col = (_hex('#cc7a42')[None, None, :] * (0.82 + 0.30 * n[..., None]) * (1.0 - verdigris[..., None])
           + _hex('#4e7569')[None, None, :] * verdigris[..., None])
    albedo[y0:y1, x0:x1] = np.clip(col, 0, 255)
    mr[y0:y1, x0:x1, 0] = (0.86 + 0.12 * n) * 255.0
    mr[y0:y1, x0:x1, 1] = (0.34 + 0.26 * verdigris + 0.12 * (1.0 - n)) * 255.0
    mr[y0:y1, x0:x1, 2] = (0.86 - 0.40 * verdigris) * 255.0
    height[y0:y1, x0:x1] = 0.5 + 0.12 * (n - 0.5)

    # 3. Core glow reactor lattice
    x0, y0, x1, y1 = TILES['core_glow']
    h, w = y1 - y0, x1 - x0
    yy, xx = np.mgrid[0:h, 0:w]
    u = (xx - w * 0.5) / (w * 0.42)
    v = (yy - h * 0.5) / (h * 0.42)
    rad = np.sqrt(u * u + v * v)
    glow = np.clip(1.15 - rad * 0.85, 0.22, 1.0)
    grid = (((xx % 16) < 2) | ((yy % 16) < 2)).astype(np.float32)
    core = glow * (1.0 - 0.65 * grid)
    hot = _hex('#ffcf6e')
    warm = _hex('#ff6b1a')
    col = warm[None, None, :] * (1.0 - core[..., None]) + hot[None, None, :] * core[..., None]
    col = col * (1.0 - 0.65 * grid[..., None]) + _hex('#261a14')[None, None, :] * (0.65 * grid[..., None])
    albedo[y0:y1, x0:x1] = np.clip(col, 0, 255)
    emit[y0:y1, x0:x1] = np.clip(col * (0.35 + 0.85 * core[..., None]), 0, 255)
    mr[y0:y1, x0:x1, 0] = 255.0
    mr[y0:y1, x0:x1, 1] = (0.28 + 0.40 * grid) * 255.0
    mr[y0:y1, x0:x1, 2] = (0.15 + 0.55 * grid) * 255.0
    height[y0:y1, x0:x1] = 0.5 + 0.20 * grid

    # 4. Dark matte vent / duct bore
    x0, y0, x1, y1 = TILES['dark_vent']
    h, w = y1 - y0, x1 - x0
    n = _value_noise(h, w, 8, rng)
    albedo[y0:y1, x0:x1] = np.clip(_hex('#0e1013')[None, None, :] * (0.85 + 0.30 * n[..., None]), 0, 255)
    mr[y0:y1, x0:x1, 0] = 0.68 * 255.0
    mr[y0:y1, x0:x1, 1] = 0.88 * 255.0
    mr[y0:y1, x0:x1, 2] = 0.12 * 255.0
    height[y0:y1, x0:x1] = 0.48 + 0.04 * n


def _sobel_normal(height, strength=1.35):
    """Compute tangent-space RGB normal map (OpenGL +Y up) from a [0,1] height field."""
    p = np.pad(height, 1, mode='edge')
    dx = ((p[0:-2, 2:] + 2.0 * p[1:-1, 2:] + p[2:, 2:])
          - (p[0:-2, 0:-2] + 2.0 * p[1:-1, 0:-2] + p[2:, 0:-2])) * strength
    dy = ((p[2:, 0:-2] + 2.0 * p[2:, 1:-1] + p[2:, 2:])
          - (p[0:-2, 0:-2] + 2.0 * p[0:-2, 1:-1] + p[0:-2, 2:])) * strength
    nx, ny, nz = -dx, dy, np.ones_like(dx)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, nz * inv * 0.5 + 0.5], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def generate_maps(folder):
    """Generate and write all four 512x512 PNG maps into folder; return dict of Paths."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(SEED)
    albedo = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    mr = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    height = np.full((SIZE, SIZE), 0.5, dtype=np.float32)
    emit = np.zeros((SIZE, SIZE, 3), dtype=np.float32)

    _paint_armor(albedo, mr, height, 'armor_light', '#66727f', '#2c3138', 0.44, 0.56, rng)
    _paint_armor(albedo, mr, height, 'armor_dark', '#444d57', '#202429', 0.52, 0.50, rng)
    _paint_armor(albedo, mr, height, 'chassis', '#262b31', '#14171a', 0.62, 0.45, rng)
    _paint_subtiles(albedo, mr, height, emit, rng)

    normal_u8 = _sobel_normal(height)
    # Quantize slightly on albedo/mr/normal? No, keep crisp 8-bit PNG; 512x512 compresses cleanly.
    paths = {
        'albedo': folder / 'drone_albedo.png',
        'mr': folder / 'drone_mr.png',
        'normal': folder / 'drone_normal.png',
        'emit': folder / 'drone_emit.png',
    }
    write_png(paths['albedo'], np.clip(albedo, 0, 255).astype(np.uint8))
    write_png(paths['mr'], np.clip(mr, 0, 255).astype(np.uint8))
    write_png(paths['normal'], normal_u8)
    write_png(paths['emit'], np.clip(emit, 0, 255).astype(np.uint8))
    return paths


def box_uv(bm, tile_layer, scale=1.4):
    """Assign triplanar box-projected UVs clamped inside each face's assigned tile."""
    uv_layer = bm.loops.layers.uv.verify()
    tile_names = list(TILES.keys())
    bounds = [tile_uv_bounds(k) for k in tile_names]
    for f in bm.faces:
        u0, v0, u1, v1 = bounds[f[tile_layer]]
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                pu, pv = co.x * scale, co.y * scale
            elif ax >= ay:
                pu, pv = co.y * scale, co.z * scale
            else:
                pu, pv = co.x * scale, co.z * scale
            # Map to [0, 1] via triangle wave so UVs stay continuous across tile interior
            fu = abs((pu % 2.0) - 1.0)
            fv = abs((pv % 2.0) - 1.0)
            loop[uv_layer].uv = (u0 + fu * (u1 - u0), v0 + fv * (v1 - v0))


def make_hull_material(paths):
    """Build Blender 4.0.2 Principled BSDF material wired for glTF 2.0 export."""
    import bpy
    m = bpy.data.materials.new('drone_hull')
    m.use_nodes = True
    m.use_backface_culling = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']

    def img_node(key, space):
        node = nt.nodes.new('ShaderNodeTexImage')
        node.image = bpy.data.images.load(str(paths[key]))
        node.image.colorspace_settings.name = space
        return node

    albedo_n = img_node('albedo', 'sRGB')
    mr_n = img_node('mr', 'Non-Color')
    norm_n = img_node('normal', 'Non-Color')
    emit_n = img_node('emit', 'sRGB')

    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nmap = nt.nodes.new('ShaderNodeNormalMap')
    nmap.inputs['Strength'].default_value = 0.45

    # glTF AO socket via glTF Material Output node if available; otherwise standard roughness/metallic
    nt.links.new(albedo_n.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(mr_n.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    nt.links.new(norm_n.outputs['Color'], nmap.inputs['Color'])
    nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(emit_n.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = 2.2
    bsdf.inputs['IOR'].default_value = 1.5
    return m


def make_eye_material():
    """Simple emissive amber material for the domed eye lens (tinted per-instance in Three.js)."""
    import bpy
    m = bpy.data.materials.new('drone_eye_mat')
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (1.0, 0.46, 0.08, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.15
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.48, 0.10, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 1.45
    return m
