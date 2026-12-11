# Rogue 2033 Security Drone (`public/models/drone.glb`)

Reproducible hard-surface quad-rotor security drone authored in Blender 4.0.2 (`scripts/drone/`).

## Build & Render

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/drone/build.py
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/drone/render.py
```

## Measured Asset Stats

- **File:** `public/models/drone.glb` (656,744 bytes, SHA-256 `6cc70ef7aaca...`)
- **Textures:** 4 embedded 384x384 PNG maps (albedo, AO/roughness/metallic, Sobel normal, emissive)
- **Triangles (single assembled drone):** 7,556 (`drone_body`: 5,956, `drone_plate`: 344, `drone_eye`: 440, `drone_rotor` x4: 204 each)
- **Assembled extents:** 1.97 m wide x 1.05 m high x 1.41 m long (facing `-Z`)
- **Rotor bore clearance:** blade radius 0.216 m inside 0.228 m inner duct bore
- **Eye lens radius:** 0.225 m at `eyeOffset = [0.0, -0.01, -0.64]`
