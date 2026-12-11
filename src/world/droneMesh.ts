import { AdditiveBlending, BoxGeometry, BufferGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, IcosahedronGeometry, LinearFilter,
  LinearMipmapLinearFilter, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RGBAFormat, SphereGeometry, TorusGeometry,
  type WebGLProgramParametersWithUniforms } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const DRONE_COLORS = { body: '#3a4048', plate: '#4a525c', eyeIdle: '#ffb347', eyeAlert: '#ff5a36', telegraph: '#ffffff', rim: '#ffb347', flash: '#ffffff' } as const;
/** Arm tip radius and height: the rotors sit on the shell rim (outer edge .62 + .31 = .93 m) so the arms and rings read outside the hull. */
const ARM_R = .62, ARM_Y = .05;
export const ROTOR_OFFSETS: readonly (readonly [number, number, number])[] = [0, 1, 2, 3].map(k => {
  const a = Math.PI / 4 + k * Math.PI / 2;
  return [Math.cos(a) * ARM_R, ARM_Y + .01, Math.sin(a) * ARM_R] as const;
});

function merge(parts: BufferGeometry[]) {
  const flat = parts.map(g => g.index ? g.toNonIndexed() : g), out = mergeGeometries(flat);
  parts.forEach(g => g.dispose()); flat.forEach(g => g.dispose());
  if (!out) throw new Error('drone geometry merge failed');
  return out;
}
/** Original low-poly rogue 2033 security drone, facing -Z. The eye is a separate sphere instance placed at eyeCenter(). */
export function buildDroneGeometry() {
  const parts: BufferGeometry[] = [new IcosahedronGeometry(.55, 1)];
  for (const deg of [45, 135]) parts.push(new BoxGeometry(ARM_R * 2, .08, .12).rotateY(deg * Math.PI / 180).translate(0, ARM_Y, 0));
  for (let k = 0; k < 4; k++) {
    const [cx, , cz] = ROTOR_OFFSETS[k];
    parts.push(new TorusGeometry(.28, .03, 6, 14).rotateX(Math.PI / 2).translate(cx, ARM_Y, cz));
    parts.push(new CylinderGeometry(.06, .07, .10, 6).translate(cx, ARM_Y, cz));
  }
  parts.push(new SphereGeometry(.62, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2));
  parts.push(new BoxGeometry(.44, .05, .20).rotateX(.28).translate(0, .34, -.64));
  parts.push(new BoxGeometry(.30, .045, .16).rotateX(-.25).translate(0, -.34, -.60));
  parts.push(new BoxGeometry(.34, .18, .20).translate(0, -.02, .52));
  parts.push(new BoxGeometry(.028, .28, .028).rotateX(.26).translate(.16, .66, .24));
  for (const sx of [-1, 1]) parts.push(new BoxGeometry(.045, .05, .44).translate(sx * .28, -.58, .02));
  return {
    body: merge(parts),
    plate: merge([new SphereGeometry(.64, 12, 5, 0, Math.PI * 2, 0, Math.PI * .42)]),
    eye: new SphereGeometry(.32, 12, 8),
    halo: new PlaneGeometry(1, 1),
    rotor: new PlaneGeometry(.50, .50).rotateX(-Math.PI / 2),
  };
}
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
      const wash = (1 - r * r) * .28;
      const blade = Math.pow(Math.abs(Math.cos(Math.atan2(v, u))), 6) * smooth(.12, .24, r) * (1 - smooth(.88, .98, r)) * .72;
      const collar = smooth(.12, .18, r) * (1 - smooth(.20, .28, r)) * .45;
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

const CACHE_KEY = 'halaverga-drone-flash-rim';
function flashRim(material: MeshStandardMaterial, rim: number) {
  const uRim = { value: new Color(DRONE_COLORS.rim).multiplyScalar(rim) };
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uRim = uRim;
    shader.vertexShader = 'attribute float aFlash;\nattribute float aDamage;\nvarying float vFlash;\nvarying float vDamage;\nvarying float vLocalY;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlash = aFlash;\nvDamage = aDamage;\nvLocalY = position.y;');
    shader.fragmentShader = 'varying float vFlash;\nuniform vec3 uRim;\nvarying float vDamage;\nvarying float vLocalY;\n'
      + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(vFlash) * 1.6 + uRim * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
      totalEmissiveRadiance += vec3(1.0, 0.34, 0.08) * smoothstep(0.10, 0.46, vLocalY) * vDamage * 2.4;
    `);
  };
  material.customProgramCacheKey = () => CACHE_KEY;
  return material;
}
export function createDroneMaterials() {
  const haloTexture = radialTexture(haloAlpha), ringTexture = radialTexture(ringAlpha), rotorTexture = rotorBlurTexture();
  const glow = (map: DataTexture) => new MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false });
  const m = {
    body: flashRim(new MeshStandardMaterial({ color: DRONE_COLORS.body, metalness: .6, roughness: .45 }), .35),
    plate: flashRim(new MeshStandardMaterial({ color: DRONE_COLORS.plate, metalness: .6, roughness: .45 }), .25),
    eye: new MeshBasicMaterial({ toneMapped: false }),
    halo: glow(haloTexture), ring: glow(ringTexture),
    rotor: new MeshBasicMaterial({ map: rotorTexture, transparent: true, opacity: .88, depthWrite: false, side: DoubleSide, toneMapped: false, blending: AdditiveBlending }),
    haloTexture, ringTexture, rotorTexture,
    dispose() {
      m.body.dispose(); m.plate.dispose(); m.eye.dispose(); m.halo.dispose(); m.ring.dispose(); m.rotor.dispose();
      haloTexture.dispose(); ringTexture.dispose(); rotorTexture.dispose();
    },
  };
  return m;
}
