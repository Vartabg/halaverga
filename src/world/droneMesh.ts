import { AdditiveBlending, Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PlaneGeometry, RGBAFormat, type BufferGeometry, type WebGLProgramParametersWithUniforms } from 'three';

export const DRONE_URL = '/models/drone.glb';
export const DRONE_NODES = { root: 'drone', body: 'drone_body', plate: 'drone_plate', eye: 'drone_eye', rotor: 'drone_rotor' } as const;
export const DRONE_EYE_OFFSET: readonly [number, number, number] = [0, -.01, -.64];
export const DRONE_HALO_OFFSET: readonly [number, number, number] = [0, -.01, -.84];
export const ROTOR_OFFSETS: readonly (readonly [number, number, number])[] = [
  [-.72, .02, -.43], [.72, .02, -.43], [-.72, .02, .45], [.72, .02, .45],
];
export const DRONE_COLORS = {
  body: '#66727f', plate: '#444d57', eyeIdle: '#ffb347', eyeAlert: '#ff5a36', telegraph: '#ffffff', rim: '#ffb347', flash: '#ffffff',
} as const;

/** World size that covers `px` CSS pixels at distance `dist` for a vertical FOV in degrees. */
export const minWorldSize = (px: number, dist: number, fovDeg: number, heightPx: number) =>
  px * dist * 2 * Math.tan(fovDeg * Math.PI / 360) / heightPx;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function radialTexture(alpha: (r: number) => number) {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + .5) / (n / 2) - 1, v = (y + .5) / (n / 2) - 1, o = (y * n + x) * 4;
    data[o] = data[o + 1] = data[o + 2] = 255; data[o + 3] = Math.round(255 * alpha(Math.sqrt(u * u + v * v)));
  }
  const tex = new DataTexture(data, n, n, RGBAFormat);
  tex.magFilter = LinearFilter; tex.minFilter = LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  return tex;
}
function rotorBlurTexture() {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + .5) / (n / 2) - 1, v = (y + .5) / (n / 2) - 1, r = Math.hypot(u, v), o = (y * n + x) * 4;
    let a = 0;
    if (r < .98) {
      const wash = (1 - r * r) * .26;
      const blade = Math.pow(Math.abs(Math.cos(Math.atan2(v, u))), 6) * smooth(.14, .26, r) * (1 - smooth(.86, .98, r)) * .68;
      const collar = smooth(.14, .20, r) * (1 - smooth(.22, .30, r)) * .38;
      a = Math.min(1, wash + blade + collar);
    }
    data[o] = data[o + 1] = data[o + 2] = 255; data[o + 3] = Math.round(255 * a);
  }
  const tex = new DataTexture(data, n, n, RGBAFormat);
  tex.magFilter = LinearFilter; tex.minFilter = LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  return tex;
}
/** Soft glow: (1 - r)^2, zero outside the inscribed circle. */
export const haloAlpha = (r: number) => { const k = Math.max(0, 1 - r); return k * k; };
/** Thin ring: rises over .78..(.78+.07), falls over (1-.12)..1, so it peaks near r .85 and ends at the quad's inscribed edge. */
export const ringAlpha = (r: number) => smooth(.78, .85, r) * (1 - smooth(1 - .12, 1, r));

const CACHE_KEY = 'halaverga-drone-glb-flash-rim-v1';
/** Clone a GLB PBR hull material and inject instanced hit flash, damage core glow, and warm Fresnel rim lighting. */
export function patchDroneHullMaterial(source: MeshStandardMaterial, rim: number) {
  const material = source.clone();
  const uRim = { value: new Color(DRONE_COLORS.rim).multiplyScalar(rim) };
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uRim = uRim;
    shader.vertexShader = 'attribute float aFlash;\nattribute float aDamage;\nvarying float vFlash;\nvarying float vDamage;\nvarying float vLocalY;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlash = aFlash;\nvDamage = aDamage;\nvLocalY = position.y;');
    shader.fragmentShader = 'varying float vFlash;\nuniform vec3 uRim;\nvarying float vDamage;\nvarying float vLocalY;\n'
      + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(vFlash) * 1.6 + uRim * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
      totalEmissiveRadiance += vec3(1.0, 0.34, 0.08) * smoothstep(0.10, 0.32, vLocalY) * vDamage * 2.2;
    `);
  };
  material.customProgramCacheKey = () => CACHE_KEY;
  return material;
}

function findMesh(root: Object3D, name: string): Mesh {
  const obj = root.getObjectByName(name);
  if (!(obj instanceof Mesh)) throw new Error(`drone.glb missing mesh node "${name}"`);
  return obj;
}

export interface DroneParts {
  geo: { body: BufferGeometry; plate: BufferGeometry; eye: BufferGeometry; blade: BufferGeometry; rotor: BufferGeometry; halo: BufferGeometry };
  mat: {
    body: MeshStandardMaterial; plate: MeshStandardMaterial; blade: MeshStandardMaterial;
    eye: MeshBasicMaterial; halo: MeshBasicMaterial; ring: MeshBasicMaterial; rotor: MeshBasicMaterial;
    haloTexture: DataTexture; ringTexture: DataTexture; rotorTexture: DataTexture;
    dispose: () => void;
  };
}

/** Extract cloned geometries and instanced materials from a loaded public/models/drone.glb scene. */
export function extractDroneParts(scene: Object3D): DroneParts {
  const bodyMesh = findMesh(scene, DRONE_NODES.body), plateMesh = findMesh(scene, DRONE_NODES.plate);
  const eyeMesh = findMesh(scene, DRONE_NODES.eye), rotorMesh = findMesh(scene, DRONE_NODES.rotor);
  const srcHull = bodyMesh.material;
  if (!(srcHull instanceof MeshStandardMaterial)) throw new Error('drone_body must use MeshStandardMaterial');
  const geo = {
    body: bodyMesh.geometry.clone(),
    plate: plateMesh.geometry.clone(),
    eye: eyeMesh.geometry.clone(),
    blade: rotorMesh.geometry.clone(),
    rotor: new PlaneGeometry(.42, .42).rotateX(-Math.PI / 2),
    halo: new PlaneGeometry(1, 1),
  };
  const haloTexture = radialTexture(haloAlpha), ringTexture = radialTexture(ringAlpha), rotorTexture = rotorBlurTexture();
  const glow = (map: DataTexture) => new MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false });
  const mat = {
    body: patchDroneHullMaterial(srcHull, .35),
    plate: patchDroneHullMaterial(srcHull, .25),
    blade: patchDroneHullMaterial(srcHull, .20),
    eye: new MeshBasicMaterial({ toneMapped: false }),
    halo: glow(haloTexture),
    ring: glow(ringTexture),
    rotor: new MeshBasicMaterial({ map: rotorTexture, transparent: true, opacity: .44, depthWrite: false, side: DoubleSide, toneMapped: false, blending: AdditiveBlending }),
    haloTexture, ringTexture, rotorTexture,
    dispose() {
      mat.body.dispose(); mat.plate.dispose(); mat.blade.dispose();
      mat.eye.dispose(); mat.halo.dispose(); mat.ring.dispose(); mat.rotor.dispose();
      haloTexture.dispose(); ringTexture.dispose(); rotorTexture.dispose();
    },
  };
  return { geo, mat };
}
